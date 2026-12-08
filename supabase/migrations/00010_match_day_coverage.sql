-- Group adjacent Duty opportunities into one selectable coverage window.
BEGIN;

ALTER TABLE public.opportunities ADD COLUMN coverage_group_id uuid;
ALTER TABLE public.opportunities ADD CONSTRAINT coverage_slot_shape CHECK (
    coverage_group_id IS NULL OR (
        type = 'duty' AND start_time IS NOT NULL AND end_time IS NOT NULL
        AND end_time = start_time + interval '30 minutes'
        AND mod(extract(epoch FROM start_time), 1800) = 0
        AND NOT enable_waitlist
    )
);
CREATE UNIQUE INDEX opportunities_coverage_slot
    ON public.opportunities (coverage_group_id, start_time) WHERE coverage_group_id IS NOT NULL;

CREATE FUNCTION public.keep_coverage_slot_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF NEW.coverage_group_id IS DISTINCT FROM OLD.coverage_group_id
       OR (OLD.coverage_group_id IS NOT NULL
           AND (NEW.start_time, NEW.end_time) IS DISTINCT FROM (OLD.start_time, OLD.end_time)) THEN
        RAISE EXCEPTION 'Coverage slots cannot be moved. Cancel the slot and publish a new window.';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER keep_coverage_slot_identity
    BEFORE UPDATE ON public.opportunities
    FOR EACH ROW EXECUTE FUNCTION public.keep_coverage_slot_identity();

CREATE OR REPLACE VIEW public.opportunity_with_counts AS
SELECT
    o.id, o.title, o.description, o.type, o.category, o.location_id, o.season_id,
    o.required_volunteers, o.maximum_volunteers, o.due_date, o.start_time, o.end_time,
    o.estimated_minutes, o.status, o.cancellation_deadline, o.enable_waitlist,
    o.template_id, o.template_date, o.created_by, o.created_at, o.updated_at,
    COALESCE(c.active_claims_count, 0) AS filled_count,
    GREATEST(0, o.maximum_volunteers - COALESCE(c.active_claims_count, 0)) AS remaining_places,
    (COALESCE(c.active_claims_count, 0) < o.required_volunteers) AS is_understaffed,
    (COALESCE(c.active_claims_count, 0) >= o.maximum_volunteers) AS is_full,
    l.name AS location_name, s.name AS season_name, o.requires_approval, o.coverage_group_id
FROM public.opportunities o
LEFT JOIN (
    SELECT opportunity_id, COUNT(*) AS active_claims_count
    FROM public.claims WHERE status = 'active' GROUP BY opportunity_id
) c ON c.opportunity_id = o.id
LEFT JOIN public.locations l ON l.id = o.location_id
LEFT JOIN public.seasons s ON s.id = o.season_id;

CREATE FUNCTION public.claim_coverage_window(
    p_group_id uuid, p_start_time timestamptz, p_end_time timestamptz
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_volunteer uuid := auth.uid();
    v_slot record;
    v_result jsonb;
    v_expected timestamptz := p_start_time;
    v_claims uuid[] := ARRAY[]::uuid[];
    v_confirmation text;
BEGIN
    IF v_volunteer IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
    END IF;
    IF p_group_id IS NULL OR p_start_time IS NULL OR p_end_time IS NULL
       OR NOT isfinite(p_start_time) OR NOT isfinite(p_end_time)
       OR p_start_time <= now() OR p_end_time <= p_start_time
       OR p_end_time - p_start_time > interval '24 hours'
       OR mod(extract(epoch FROM p_start_time), 1800) <> 0
       OR mod(extract(epoch FROM p_end_time), 1800) <> 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Choose a valid future coverage window.');
    END IF;

    -- Use the same lock order as a single claim. Reserve slots in chronological order.
    PERFORM pg_advisory_xact_lock(hashtextextended(v_volunteer::text, 0));
    FOR v_slot IN
        SELECT id, start_time, end_time FROM public.opportunities
        WHERE coverage_group_id = p_group_id
          AND start_time >= p_start_time AND end_time <= p_end_time
        ORDER BY start_time FOR UPDATE
    LOOP
        IF v_slot.start_time <> v_expected THEN
            RAISE EXCEPTION USING ERRCODE = 'FH001', MESSAGE = 'The selected window has a gap.';
        END IF;
        v_result := public.claim_for_volunteer(v_slot.id, v_volunteer);
        IF NOT (v_result->>'success')::boolean THEN
            RAISE EXCEPTION USING ERRCODE = 'FH001', MESSAGE = v_result->>'error';
        END IF;
        v_claims := array_append(v_claims, (v_result->>'claim_id')::uuid);
        v_expected := v_slot.end_time;
    END LOOP;
    IF v_expected <> p_end_time THEN
        RAISE EXCEPTION USING ERRCODE = 'FH001', MESSAGE = 'The selected window has a gap.';
    END IF;

    -- Send one confirmation for this booking. Keep each slot independently withdrawable.
    v_confirmation := format(
        '<p>Your coverage commitment is confirmed for %s to %s (Sydney time).</p><p>Open My Shifts to review your commitments.</p>',
        to_char(p_start_time AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY HH24:MI'),
        to_char(p_end_time AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY HH24:MI')
    );
    DELETE FROM public.email_outbox
    WHERE idempotency_key IN (
        SELECT 'claim:' || claim_id || ':confirmation' FROM unnest(v_claims[2:]) AS booking(claim_id)
    );
    UPDATE public.email_outbox
    SET body_html = v_confirmation
    WHERE idempotency_key = 'claim:' || v_claims[1] || ':confirmation';

    RETURN jsonb_build_object('success', true);
EXCEPTION WHEN SQLSTATE 'FH001' THEN
    -- Roll back all claims, slot status transitions and queued emails in the block.
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.claim_coverage_window(uuid, timestamptz, timestamptz)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_coverage_window(uuid, timestamptz, timestamptz) TO authenticated;

ALTER TABLE public.recurring_templates
    ADD COLUMN flexible_coverage boolean NOT NULL DEFAULT false,
    ADD CONSTRAINT recurring_coverage_half_hours CHECK (
        NOT flexible_coverage OR (
            type = 'duty' AND start_time IS NOT NULL AND end_time IS NOT NULL
            AND start_time < end_time AND end_time < time '24:00'
            AND mod(extract(epoch FROM start_time), 1800) = 0
            AND mod(extract(epoch FROM end_time), 1800) = 0
        )
    );

CREATE OR REPLACE FUNCTION public.generate_from_template(
    p_template_id uuid, p_start_date date, p_end_date date
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_template public.recurring_templates%ROWTYPE;
    v_date date;
    v_generated integer := 0;
    v_skipped integer := 0;
    v_start timestamptz;
    v_end timestamptz;
    v_group uuid;
BEGIN
    IF NOT public.is_coordinator_or_admin() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only coordinators can generate opportunities from templates.');
    END IF;
    IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date < p_start_date THEN
        RETURN jsonb_build_object('success', false, 'error', 'Choose a valid date range.');
    END IF;

    -- Serialize generation of one template so a retry cannot create duplicate slots.
    SELECT * INTO v_template FROM public.recurring_templates WHERE id = p_template_id FOR UPDATE;
    IF NOT FOUND OR NOT v_template.is_active THEN
        RETURN jsonb_build_object('success', false, 'error', 'Template not found.');
    END IF;

    v_date := GREATEST(p_start_date, v_template.valid_from);
    v_date := v_date + (v_template.weekday - extract(dow FROM v_date)::int + 7) % 7;
    WHILE v_date <= LEAST(p_end_date, v_template.valid_until) LOOP
        IF EXISTS (
            SELECT 1 FROM public.opportunities WHERE template_id = p_template_id AND template_date = v_date
        ) THEN
            v_skipped := v_skipped + 1;
        ELSE
            v_start := (v_date + v_template.start_time) AT TIME ZONE 'Australia/Sydney';
            v_end := (v_date + v_template.end_time) AT TIME ZONE 'Australia/Sydney';
            IF v_template.flexible_coverage THEN
                IF v_end <= v_start
                   OR (v_start AT TIME ZONE 'Australia/Sydney') <> v_date + v_template.start_time
                   OR (v_end AT TIME ZONE 'Australia/Sydney') <> v_date + v_template.end_time THEN
                    RAISE EXCEPTION 'Template has a nonexistent Sydney time on %. Change the window or exclude this date.', v_date;
                END IF;
                v_group := gen_random_uuid();
                INSERT INTO public.opportunities (
                    title, description, type, category, location_id, season_id,
                    required_volunteers, maximum_volunteers, start_time, end_time,
                    enable_waitlist, coverage_group_id, template_id, template_date, created_by
                )
                SELECT v_template.title, v_template.description, 'duty', v_template.category,
                       v_template.location_id, v_template.season_id,
                       v_template.required_volunteers, v_template.maximum_volunteers,
                       slot_at, slot_at + interval '30 minutes', false, v_group,
                       CASE WHEN slot_at = v_start THEN p_template_id END,
                       CASE WHEN slot_at = v_start THEN v_date END,
                       v_user_id
                FROM generate_series(v_start, v_end - interval '30 minutes', interval '30 minutes') AS slots(slot_at);
            ELSE
                INSERT INTO public.opportunities (
                    title, description, type, category, location_id, season_id,
                    required_volunteers, maximum_volunteers, due_date, start_time, end_time,
                    estimated_minutes, enable_waitlist, template_id, template_date, created_by
                )
                VALUES (
                    v_template.title, v_template.description, v_template.type, v_template.category,
                    v_template.location_id, v_template.season_id, v_template.required_volunteers,
                    v_template.maximum_volunteers,
                    CASE WHEN v_template.type = 'job' THEN
                        (v_date + COALESCE(v_template.due_time, time '17:00')) AT TIME ZONE 'Australia/Sydney'
                    END,
                    CASE WHEN v_template.type = 'duty' THEN v_start END,
                    CASE WHEN v_template.type = 'duty' THEN v_end END,
                    v_template.estimated_minutes, true, p_template_id, v_date, v_user_id
                );
            END IF;
            v_generated := v_generated + 1;
        END IF;
        v_date := v_date + 7;
    END LOOP;

    RETURN jsonb_build_object('success', true, 'generated_count', v_generated, 'skipped_count', v_skipped);
END;
$$;

-- Preserve the existing hourly view for existing callers.
CREATE VIEW public.coverage_half_hours AS
SELECT
    (b.slot_at AT TIME ZONE 'Australia/Sydney')::date AS duty_date,
    to_char(b.slot_at AT TIME ZONE 'Australia/Sydney', 'HH24:MI') AS slot_time,
    b.slot_at,
    o.category,
    o.location_id,
    o.season_id,
    SUM(o.required_volunteers) AS required_count,
    SUM(COALESCE(c.staffing_count, 0)) AS staffing_count,
    SUM(GREATEST(0, o.required_volunteers - COALESCE(c.staffing_count, 0))) AS remaining_gap,
    b.slot_at >= now() AS is_upcoming
FROM public.opportunities o
CROSS JOIN LATERAL generate_series(
    date_bin(interval '30 minutes', o.start_time, '2000-01-01 00:00+00'::timestamptz),
    o.end_time - interval '1 microsecond',
    interval '30 minutes'
) b(slot_at)
LEFT JOIN (
    SELECT opportunity_id, COUNT(*) FILTER (WHERE status = 'active') AS active_count,
           COUNT(*) FILTER (WHERE status = 'completed') AS completed_count
    FROM public.claims
    GROUP BY opportunity_id
) counts ON counts.opportunity_id = o.id
CROSS JOIN LATERAL (
    SELECT CASE WHEN o.status = 'completed' THEN counts.completed_count ELSE counts.active_count END AS staffing_count
) c
WHERE public.is_coordinator_or_admin()
  AND o.type = 'duty' AND o.status IN ('open', 'full', 'completed')
GROUP BY b.slot_at, o.category, o.location_id, o.season_id;

CREATE OR REPLACE FUNCTION public.notify_new_opportunity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_pref RECORD;
    v_when TEXT;
    v_last_end timestamptz;
    v_notice_id uuid := COALESCE(NEW.coverage_group_id, NEW.id);
BEGIN
    IF NEW.status != 'open' THEN
        RETURN NEW;
    END IF;

    IF NEW.coverage_group_id IS NOT NULL THEN
        -- All slots are inserted together. Alert once using the first slot and full window.
        IF EXISTS (SELECT 1 FROM public.opportunities
                   WHERE coverage_group_id = NEW.coverage_group_id AND start_time < NEW.start_time) THEN
            RETURN NEW;
        END IF;
        SELECT max(end_time) INTO v_last_end FROM public.opportunities
        WHERE coverage_group_id = NEW.coverage_group_id;
    END IF;

    v_when := COALESCE(
        to_char(NEW.start_time AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY, HH12:MI AM'),
        CASE WHEN NEW.due_date IS NOT NULL
             THEN 'Due ' || to_char(NEW.due_date AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY, HH12:MI AM')
             ELSE 'Flexible' END
    );

    IF v_last_end IS NOT NULL THEN
        v_when := v_when || ' to ' || to_char(v_last_end AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY, HH12:MI AM');
    END IF;

    -- Interest-matched volunteers (optional: open_shift_alerts)
    FOR v_pref IN
        SELECT p.email, p.full_name
        FROM public.volunteer_interests vi
        JOIN public.profiles p ON p.id = vi.volunteer_id
        WHERE vi.interest = NEW.category
    LOOP
        PERFORM public.enqueue_email(
            'alert:' || v_notice_id || ':' || md5(v_pref.email),
            v_pref.email,
            v_pref.full_name,
            'New opportunity: ' || NEW.title || ' — Figtree FC',
            '<p>Hi ' || v_pref.full_name || ',</p><p>A new <strong>' || NEW.type || '</strong> matching your interests is available: <strong>' || NEW.title || '</strong> (' || v_when || '). View and claim it in the Figtree FC Volunteer Hub.</p>',
            'open_shift_alerts'
        );
    END LOOP;

    -- Coordinator staffing-gap alert (optional: coordinator_gap_alerts)
    FOR v_pref IN
        SELECT p.email, p.full_name
        FROM public.profiles p
        WHERE p.role IN ('coordinator', 'admin')
    LOOP
        PERFORM public.enqueue_email(
            'coverage:' || v_notice_id || ':' || md5(v_pref.email),
            v_pref.email,
            v_pref.full_name,
            'Staffing needed: ' || NEW.title || ' — Figtree FC',
            '<p>Hi ' || v_pref.full_name || ',</p><p>A new opportunity <strong>' || NEW.title || '</strong> needs <strong>' || NEW.required_volunteers || '</strong> volunteers (' || v_when || '). Manage it in the coordinator console.</p>',
            'coordinator_gap_alerts'
        );
    END LOOP;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_duty_reminders()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_count integer := 0;
    v_row record;
BEGIN
    FOR v_row IN
        SELECT DISTINCT ON (
            c.volunteer_id, COALESCE(o.coverage_group_id, c.id)
        ) c.id, o.coverage_group_id, c.volunteer_id, o.title, o.start_time, p.email, p.full_name
        FROM public.claims c
        JOIN public.opportunities o ON o.id = c.opportunity_id
        JOIN public.profiles p ON p.id = c.volunteer_id
        WHERE c.status = 'active' AND o.type = 'duty' AND o.status IN ('open', 'full')
          AND o.start_time > now() AND o.start_time <= now() + interval '24 hours'
        ORDER BY c.volunteer_id, COALESCE(o.coverage_group_id, c.id), o.start_time
    LOOP
        PERFORM public.enqueue_email(
            CASE WHEN v_row.coverage_group_id IS NOT NULL
                 THEN 'reminder:coverage:' || v_row.coverage_group_id || ':' || v_row.volunteer_id
                 ELSE 'reminder:' || v_row.id END,
            v_row.email, v_row.full_name, 'Reminder: ' || v_row.title || ' — Figtree FC',
            '<p>A friendly reminder that you have a commitment for <strong>' || v_row.title ||
            '</strong> starting at ' || to_char(v_row.start_time AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY, HH12:MI AM') ||
            ' (Sydney time). Open My Shifts for your commitments.</p>',
            'duty_reminders'
        );
        v_count := v_count + 1;
    END LOOP;
    RETURN v_count;
END;
$$;

CREATE OR REPLACE VIEW public.leaderboard_view AS
SELECT p.id AS volunteer_id, p.full_name,
       COUNT(DISTINCT COALESCE(o.coverage_group_id, c.id)) AS completed_shifts_count,
       MAX(c.claimed_at) AS last_active_at
FROM public.profiles p
JOIN public.claims c ON c.volunteer_id = p.id
JOIN public.opportunities o ON o.id = c.opportunity_id
WHERE public.is_coordinator_or_admin() AND p.show_on_leaderboard = true AND c.status = 'completed'
GROUP BY p.id, p.full_name
ORDER BY completed_shifts_count DESC, p.full_name ASC;

REVOKE ALL ON public.coverage_half_hours FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.coverage_half_hours TO authenticated;
COMMIT;
