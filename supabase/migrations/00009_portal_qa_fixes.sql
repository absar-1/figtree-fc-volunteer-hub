-- Enforce role boundaries, serialize roster changes and repair notification scheduling.

BEGIN;

ALTER TABLE public.opportunities ADD COLUMN requires_approval BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.opportunities ADD CONSTRAINT approval_only_for_duties CHECK (type = 'duty' OR NOT requires_approval);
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
    l.name AS location_name, s.name AS season_name, o.requires_approval
FROM public.opportunities o
LEFT JOIN (
    SELECT opportunity_id, COUNT(*) AS active_claims_count
    FROM public.claims WHERE status = 'active' GROUP BY opportunity_id
) c ON c.opportunity_id = o.id
LEFT JOIN public.locations l ON l.id = o.location_id
LEFT JOIN public.seasons s ON s.id = o.season_id;
CREATE TABLE public.duty_eligibility (
    opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
    volunteer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    PRIMARY KEY (opportunity_id, volunteer_id)
);
ALTER TABLE public.duty_eligibility ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.duty_eligibility FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.duty_eligibility TO authenticated;
CREATE POLICY duty_eligibility_read ON public.duty_eligibility FOR SELECT
USING (volunteer_id = auth.uid() OR public.is_coordinator_or_admin());
DROP POLICY claims_coordinator_manage ON public.claims;
DROP POLICY waitlist_coordinator_manage ON public.waitlist_entries;

CREATE OR REPLACE FUNCTION public.enqueue_email(
    p_idempotency_key TEXT, p_to_email TEXT, p_to_name TEXT, p_subject TEXT,
    p_body_html TEXT, p_optional_category TEXT DEFAULT NULL
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    IF p_optional_category IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.profiles p
        LEFT JOIN public.email_preferences ep ON ep.volunteer_id = p.id
        WHERE p.email = p_to_email AND p.email_notifications_enabled
          AND CASE p_optional_category
              WHEN 'open_shift_alerts' THEN COALESCE(ep.open_shift_alerts, TRUE)
              WHEN 'duty_reminders' THEN COALESCE(ep.duty_reminders, TRUE)
              WHEN 'coordinator_gap_alerts' THEN COALESCE(ep.coordinator_gap_alerts, TRUE)
              ELSE FALSE
          END
    ) THEN
        RETURN;
    END IF;
    INSERT INTO public.email_outbox (idempotency_key, to_email, to_name, subject, body_html)
    VALUES (p_idempotency_key, p_to_email, p_to_name, p_subject, p_body_html)
    ON CONFLICT (idempotency_key) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_role(p_target_user_id UUID, p_new_role TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_role TEXT;
BEGIN
    SELECT role INTO v_caller_role FROM public.profiles WHERE id = auth.uid();
    IF v_caller_role IS DISTINCT FROM 'admin' THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Only administrators can assign elevated roles.');
    END IF;

    IF p_new_role NOT IN ('volunteer', 'coordinator', 'admin') THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid role requested.');
    END IF;

    UPDATE public.profiles
    SET role = p_new_role, updated_at = NOW()
    WHERE id = p_target_user_id;

    RETURN jsonb_build_object('success', TRUE, 'message', 'Role successfully assigned.');
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_opportunity(p_opportunity_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_role TEXT;
    v_opp RECORD;
BEGIN
    SELECT role INTO v_caller_role FROM public.profiles WHERE id = auth.uid();
    IF COALESCE(v_caller_role, '') NOT IN ('coordinator', 'admin') THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Only coordinators can complete opportunities.');
    END IF;

    SELECT * INTO v_opp FROM public.opportunities WHERE id = p_opportunity_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Opportunity not found.');
    END IF;

    UPDATE public.claims
    SET status = 'completed'
    WHERE opportunity_id = p_opportunity_id AND status = 'active';

    UPDATE public.opportunities
    SET status = 'completed', updated_at = NOW()
    WHERE id = p_opportunity_id;

    RETURN jsonb_build_object('success', TRUE, 'message', 'Opportunity marked completed.');
END;
$$;

CREATE OR REPLACE FUNCTION public.preview_template_generation(
    p_template_id UUID,
    p_start_date DATE,
    p_end_date DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_role TEXT;
    v_tpl RECORD;
    v_cur_date DATE;
    v_instances JSONB := '[]'::jsonb;
    v_start_tz TIMESTAMPTZ;
    v_end_tz TIMESTAMPTZ;
    v_due_tz TIMESTAMPTZ;
    v_exists BOOLEAN;
BEGIN
    SELECT role INTO v_user_role FROM public.profiles WHERE id = auth.uid();
    IF COALESCE(v_user_role, '') NOT IN ('coordinator', 'admin') THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Only coordinators can preview generation.');
    END IF;

    SELECT * INTO v_tpl FROM public.recurring_templates WHERE id = p_template_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Template not found.');
    END IF;

    v_cur_date := GREATEST(p_start_date, v_tpl.valid_from);
    WHILE v_cur_date <= LEAST(p_end_date, v_tpl.valid_until) LOOP
        IF EXTRACT(DOW FROM v_cur_date) = v_tpl.weekday THEN
            SELECT EXISTS (
                SELECT 1 FROM public.opportunities
                WHERE template_id = p_template_id AND template_date = v_cur_date
            ) INTO v_exists;

            IF v_tpl.type = 'duty' THEN
                v_start_tz := (v_cur_date || ' ' || v_tpl.start_time)::timestamp AT TIME ZONE 'Australia/Sydney';
                v_end_tz   := (v_cur_date || ' ' || v_tpl.end_time)::timestamp AT TIME ZONE 'Australia/Sydney';
                v_due_tz   := NULL;
            ELSE
                v_start_tz := NULL;
                v_end_tz   := NULL;
                v_due_tz   := (v_cur_date || ' ' || COALESCE(v_tpl.due_time, '17:00:00'))::timestamp AT TIME ZONE 'Australia/Sydney';
            END IF;

            v_instances := v_instances || jsonb_build_object(
                'date', v_cur_date,
                'start_time', v_start_tz,
                'end_time', v_end_tz,
                'due_date', v_due_tz,
                'already_exists', v_exists
            );
        END IF;
        v_cur_date := v_cur_date + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'success', TRUE,
        'weekday', v_tpl.weekday,
        'instances', v_instances,
        'to_generate', (SELECT COUNT(*) FROM jsonb_array_elements(v_instances) e WHERE NOT (e->>'already_exists')::boolean),
        'already_exists', (SELECT COUNT(*) FROM jsonb_array_elements(v_instances) e WHERE (e->>'already_exists')::boolean)
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_from_template(
    p_template_id UUID,
    p_start_date DATE,
    p_end_date DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_user_role TEXT;
    v_tpl RECORD;
    v_cur_date DATE;
    v_generated_count INTEGER := 0;
    v_skipped_count INTEGER := 0;
    v_start_tz TIMESTAMPTZ;
    v_end_tz TIMESTAMPTZ;
BEGIN
    v_user_id := auth.uid();
    SELECT role INTO v_user_role FROM public.profiles WHERE id = v_user_id;
    IF COALESCE(v_user_role, '') NOT IN ('coordinator', 'admin') THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Only coordinators can generate opportunities from templates.');
    END IF;

    SELECT * INTO v_tpl FROM public.recurring_templates WHERE id = p_template_id FOR SHARE;
    IF NOT FOUND OR NOT v_tpl.is_active THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Template not found.');
    END IF;

    v_cur_date := GREATEST(p_start_date, v_tpl.valid_from);
    WHILE v_cur_date <= LEAST(p_end_date, v_tpl.valid_until) LOOP
        -- Check if day of week matches (PostgreSQL EXTRACT(DOW) 0=Sunday..6=Saturday)
        IF EXTRACT(DOW FROM v_cur_date) = v_tpl.weekday THEN
            -- Check if opportunity already exists for this template and date (idempotent)
            IF NOT EXISTS (
                SELECT 1 FROM public.opportunities
                WHERE template_id = p_template_id AND template_date = v_cur_date
            ) THEN
                IF v_tpl.type = 'duty' THEN
                    v_start_tz := (v_cur_date || ' ' || v_tpl.start_time)::timestamp AT TIME ZONE 'Australia/Sydney';
                    v_end_tz   := (v_cur_date || ' ' || v_tpl.end_time)::timestamp AT TIME ZONE 'Australia/Sydney';
                ELSE
                    v_start_tz := NULL;
                    v_end_tz   := NULL;
                END IF;

                INSERT INTO public.opportunities (
                    title,
                    description,
                    type,
                    category,
                    location_id,
                    season_id,
                    required_volunteers,
                    maximum_volunteers,
                    due_date,
                    start_time,
                    end_time,
                    estimated_minutes,
                    status,
                    enable_waitlist,
                    template_id,
                    template_date,
                    created_by
                )
                VALUES (
                    v_tpl.title,
                    v_tpl.description,
                    v_tpl.type,
                    v_tpl.category,
                    v_tpl.location_id,
                    v_tpl.season_id,
                    v_tpl.required_volunteers,
                    v_tpl.maximum_volunteers,
                    CASE WHEN v_tpl.type = 'job' THEN (v_cur_date || ' ' || COALESCE(v_tpl.due_time, '17:00:00'))::timestamp AT TIME ZONE 'Australia/Sydney' ELSE NULL END,
                    v_start_tz,
                    v_end_tz,
                    v_tpl.estimated_minutes,
                    'open',
                    TRUE,
                    p_template_id,
                    v_cur_date,
                    v_user_id
                ) ON CONFLICT (template_id, template_date) DO NOTHING;

                IF FOUND THEN
                    v_generated_count := v_generated_count + 1;
                ELSE
                    v_skipped_count := v_skipped_count + 1;
                END IF;
            ELSE
                v_skipped_count := v_skipped_count + 1;
            END IF;
        END IF;

        v_cur_date := v_cur_date + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'success', TRUE,
        'generated_count', v_generated_count,
        'skipped_count', v_skipped_count
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_waitlist(p_opportunity_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_candidate RECORD;
    v_opp public.opportunities%ROWTYPE;
    v_found BOOLEAN := FALSE;
BEGIN
    SELECT * INTO v_opp FROM public.opportunities WHERE id = p_opportunity_id FOR UPDATE;
    IF NOT FOUND OR v_opp.status <> 'open' OR COALESCE(v_opp.start_time, v_opp.due_date) <= NOW()
       OR (SELECT COUNT(*) FROM public.claims WHERE opportunity_id = p_opportunity_id AND status = 'active') >= v_opp.maximum_volunteers
       OR EXISTS (SELECT 1 FROM public.waitlist_entries WHERE opportunity_id = p_opportunity_id AND status = 'offered') THEN
        RETURN;
    END IF;

    -- Walk the FIFO queue, skipping ineligible volunteers
    FOR v_candidate IN
        SELECT w.*, p.email, p.full_name
        FROM public.waitlist_entries w
        JOIN public.profiles p ON p.id = w.volunteer_id
        WHERE v_opp.enable_waitlist AND v_opp.type = 'duty'
          AND w.opportunity_id = p_opportunity_id AND w.status = 'waiting'
          AND (NOT v_opp.requires_approval OR EXISTS (
              SELECT 1 FROM public.duty_eligibility e
              WHERE e.opportunity_id = p_opportunity_id AND e.volunteer_id = w.volunteer_id
          ))
        ORDER BY w.position ASC, w.created_at ASC, w.id
        FOR UPDATE OF w
    LOOP
        -- Skip if already holds an active claim (shouldn't happen, defensive)
        IF EXISTS (
            SELECT 1 FROM public.claims c
            WHERE c.opportunity_id = p_opportunity_id AND c.volunteer_id = v_candidate.volunteer_id AND c.status = 'active'
        ) THEN
            CONTINUE;
        END IF;

        -- Skip Duty conflicts
        IF EXISTS (
            SELECT 1
            FROM public.claims c
            JOIN public.opportunities o ON o.id = c.opportunity_id
            JOIN public.opportunities target ON target.id = p_opportunity_id
            WHERE c.volunteer_id = v_candidate.volunteer_id
              AND c.status = 'active'
              AND o.type = 'duty' AND o.status <> 'cancelled'
              AND target.type = 'duty'
              AND target.start_time IS NOT NULL AND target.end_time IS NOT NULL
              AND o.start_time < target.end_time
              AND o.end_time > target.start_time
        ) THEN
            CONTINUE;
        END IF;

        -- Eligible: create the time-limited offer (reservation is realised on accept)
        UPDATE public.waitlist_entries
        SET status = 'offered', offered_at = NOW(), offer_expires_at = NOW() + INTERVAL '24 hours'
        WHERE id = v_candidate.id;

        PERFORM public.enqueue_email(
            'waitlist_offer:' || v_candidate.id,
            v_candidate.email,
            v_candidate.full_name,
            'A spot opened up — Figtree FC',
            '<p>Hi ' || v_candidate.full_name || ',</p><p>A place is now available. Please log into the Figtree FC Volunteer Hub within 24 hours to accept this offer.</p>',
            NULL
        );
        v_found := TRUE;
        EXIT;
    END LOOP;

    -- No eligible volunteer remained: make the vacancy generally available
    IF NOT v_found THEN
        PERFORM public.broadcast_vacancy(p_opportunity_id);
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_for_volunteer(p_opportunity_id UUID, p_volunteer_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_opp RECORD;
    v_active_claims_count INTEGER;
    v_overlapping_count INTEGER;
    v_claim_id UUID;
BEGIN
    v_user_id := p_volunteer_id;
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required.');
    END IF;

    -- Serialize claims by volunteer before locking the target opportunity.
    PERFORM pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

    SELECT * INTO v_opp
    FROM public.opportunities
    WHERE id = p_opportunity_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Opportunity not found.');
    END IF;

    IF v_opp.requires_approval AND NOT EXISTS (
        SELECT 1 FROM public.duty_eligibility
        WHERE opportunity_id = p_opportunity_id AND volunteer_id = v_user_id
    ) THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'A coordinator must approve you for this duty.');
    END IF;

    IF v_opp.status != 'open' THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'This opportunity is no longer open for commitments.');
    END IF;

    -- Reject opportunities whose date/time has already passed.
    IF (v_opp.type = 'duty' AND v_opp.start_time IS NOT NULL AND v_opp.start_time < NOW())
       OR (v_opp.type = 'job' AND v_opp.due_date IS NOT NULL AND v_opp.due_date < NOW()) THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'This opportunity has already passed and is no longer available to claim.');
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.claims
        WHERE opportunity_id = p_opportunity_id
          AND volunteer_id = v_user_id
          AND status = 'active'
    ) THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'You have already claimed this opportunity.');
    END IF;

    SELECT COUNT(*) INTO v_active_claims_count
    FROM public.claims
    WHERE opportunity_id = p_opportunity_id AND status = 'active';

    IF v_active_claims_count >= v_opp.maximum_volunteers THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'This opportunity has reached maximum capacity.');
    END IF;

    IF v_opp.type = 'duty' AND v_opp.start_time IS NOT NULL AND v_opp.end_time IS NOT NULL THEN
        SELECT COUNT(*) INTO v_overlapping_count
        FROM public.claims c
        JOIN public.opportunities other_opp ON other_opp.id = c.opportunity_id
        WHERE c.volunteer_id = v_user_id
          AND c.status = 'active'
          AND other_opp.type = 'duty'
          AND other_opp.status <> 'cancelled'
          AND other_opp.id != p_opportunity_id
          AND other_opp.start_time < v_opp.end_time
          AND other_opp.end_time > v_opp.start_time;

        IF v_overlapping_count > 0 THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'You already have an active duty commitment during this time.');
        END IF;
    END IF;

    INSERT INTO public.claims (opportunity_id, volunteer_id, status, claimed_at)
    VALUES (p_opportunity_id, v_user_id, 'active', NOW())
    RETURNING id INTO v_claim_id;

    INSERT INTO public.email_outbox (
        idempotency_key, to_email, to_name, subject, body_html
    )
    SELECT
        'claim:' || v_claim_id || ':confirmation',
        p.email,
        p.full_name,
        'Shift Confirmed: ' || v_opp.title || ' — Figtree FC',
        '<p>Hi ' || p.full_name || ',</p><p>Thank you for volunteering! Your commitment to <strong>' || v_opp.title || '</strong> has been confirmed.</p><p>Check the Figtree FC Volunteer Hub anytime to review your rostered commitments.</p>'
    FROM public.profiles p
    WHERE p.id = v_user_id
    ON CONFLICT (idempotency_key) DO NOTHING;

    -- If this claim filled the opportunity, reflect it in the status.
    IF v_active_claims_count + 1 >= v_opp.maximum_volunteers THEN
        UPDATE public.opportunities SET status = 'full', updated_at = NOW() WHERE id = p_opportunity_id;
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'claim_id', v_claim_id,
        'message', 'Commitment confirmed successfully.'
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_opportunity(p_opportunity_id UUID)
RETURNS JSONB LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    SELECT public.claim_for_volunteer(p_opportunity_id, auth.uid());
$$;

CREATE FUNCTION public.set_duty_eligibility(p_opportunity_id UUID, p_volunteer_id UUID, p_approved BOOLEAN)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    IF NOT public.is_coordinator_or_admin() OR auth.uid() IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Coordinator access required.');
    END IF;
    PERFORM 1 FROM public.opportunities WHERE id = p_opportunity_id AND requires_approval AND status IN ('open', 'full') FOR UPDATE;
    IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_volunteer_id AND role = 'volunteer') THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Select a volunteer and an active restricted duty.');
    END IF;
    IF p_approved THEN
        INSERT INTO public.duty_eligibility VALUES (p_opportunity_id, p_volunteer_id, auth.uid())
        ON CONFLICT (opportunity_id, volunteer_id) DO NOTHING;
    ELSE
        IF EXISTS (SELECT 1 FROM public.claims WHERE opportunity_id = p_opportunity_id AND volunteer_id = p_volunteer_id AND status = 'active') THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Withdraw the active claim before revoking approval.');
        END IF;
        DELETE FROM public.duty_eligibility WHERE opportunity_id = p_opportunity_id AND volunteer_id = p_volunteer_id;
    END IF;
    RETURN jsonb_build_object('success', TRUE);
END;
$$;

CREATE FUNCTION public.assign_restricted_duty(p_opportunity_id UUID, p_volunteer_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    IF NOT public.is_coordinator_or_admin() OR auth.uid() IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Coordinator access required.');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.opportunities WHERE id = p_opportunity_id AND requires_approval) THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Select a restricted duty.');
    END IF;
    RETURN public.claim_for_volunteer(p_opportunity_id, p_volunteer_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.unclaim_opportunity(p_claim_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_user_role TEXT;
    v_claim RECORD;
    v_opp RECORD;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required.');
    END IF;

    SELECT role INTO v_user_role FROM public.profiles WHERE id = v_user_id;

    SELECT * INTO v_claim FROM public.claims WHERE id = p_claim_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Claim record not found.');
    END IF;

    SELECT * INTO v_opp FROM public.opportunities WHERE id = v_claim.opportunity_id FOR UPDATE;
    SELECT * INTO v_claim FROM public.claims WHERE id = p_claim_id FOR UPDATE;

    IF v_claim.status != 'active' THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Claim is not currently active.');
    END IF;

    -- Only the claiming volunteer or a coordinator/admin can cancel
    IF v_claim.volunteer_id != v_user_id AND COALESCE(v_user_role, '') NOT IN ('coordinator', 'admin') THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized to withdraw this claim.');
    END IF;

    IF NOW() >= COALESCE(v_opp.cancellation_deadline, v_opp.start_time, v_opp.due_date)
       AND COALESCE(v_user_role, '') NOT IN ('coordinator', 'admin') THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'The online cancellation deadline for this shift has passed. Please contact the coordinator.');
    END IF;

    -- Mark claim cancelled
    UPDATE public.claims
    SET status = 'cancelled', cancelled_at = NOW()
    WHERE id = p_claim_id;

    -- Queue cancellation email
    INSERT INTO public.email_outbox (
        idempotency_key,
        to_email,
        to_name,
        subject,
        body_html
    )
    SELECT
        'claim:' || p_claim_id || ':cancellation',
        p.email,
        p.full_name,
        'Shift Cancellation Notice: ' || v_opp.title,
        '<p>Hi ' || p.full_name || ',</p><p>Your commitment to <strong>' || v_opp.title || '</strong> has been cancelled.</p>'
    FROM public.profiles p
    WHERE p.id = v_claim.volunteer_id
    ON CONFLICT (idempotency_key) DO NOTHING;

    PERFORM public.advance_waitlist(v_opp.id);

    RETURN jsonb_build_object('success', TRUE, 'message', 'Commitment cancelled successfully.');
END;
$$;

CREATE OR REPLACE FUNCTION public.join_waitlist(p_opportunity_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_opp RECORD;
    v_next_pos INTEGER;
    v_entry_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required.');
    END IF;

    SELECT * INTO v_opp FROM public.opportunities WHERE id = p_opportunity_id FOR UPDATE;
    IF NOT FOUND OR NOT v_opp.enable_waitlist OR v_opp.type <> 'duty'
       OR v_opp.status NOT IN ('open', 'full') OR v_opp.start_time <= NOW()
       OR (SELECT COUNT(*) FROM public.claims WHERE opportunity_id = p_opportunity_id
           AND status = 'active') < v_opp.maximum_volunteers THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Waitlist is not enabled for this opportunity.');
    END IF;

    -- Check if volunteer already claimed or on waitlist
    IF v_opp.requires_approval AND NOT EXISTS (
        SELECT 1 FROM public.duty_eligibility WHERE opportunity_id = p_opportunity_id AND volunteer_id = v_user_id
    ) THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'A coordinator must approve you for this duty.');
    END IF;

    IF EXISTS (SELECT 1 FROM public.claims WHERE opportunity_id = p_opportunity_id AND volunteer_id = v_user_id AND status = 'active') THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'You already have an active claim.');
    END IF;

    IF EXISTS (SELECT 1 FROM public.waitlist_entries WHERE opportunity_id = p_opportunity_id AND volunteer_id = v_user_id AND status IN ('waiting', 'offered')) THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'You are already on the waitlist for this duty.');
    END IF;

    SELECT COALESCE(MAX(position), 0) + 1 INTO v_next_pos
    FROM public.waitlist_entries
    WHERE opportunity_id = p_opportunity_id;

    INSERT INTO public.waitlist_entries (opportunity_id, volunteer_id, position, status)
    VALUES (p_opportunity_id, v_user_id, v_next_pos, 'waiting')
    RETURNING id INTO v_entry_id;

    RETURN jsonb_build_object('success', TRUE, 'position', v_next_pos, 'entry_id', v_entry_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_waitlist_offer(p_entry_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_entry RECORD;
    v_claim_id UUID;
    v_result JSONB;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required.');
    END IF;

    PERFORM pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));
    PERFORM 1 FROM public.opportunities
    WHERE id = (SELECT opportunity_id FROM public.waitlist_entries WHERE id = p_entry_id)
    FOR UPDATE;

    SELECT * INTO v_entry FROM public.waitlist_entries WHERE id = p_entry_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Waitlist entry not found.');
    END IF;
    IF v_entry.volunteer_id != v_user_id THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'This offer does not belong to you.');
    END IF;
    IF v_entry.status != 'offered' THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'This offer is no longer active.');
    END IF;
    IF v_entry.offer_expires_at IS NOT NULL AND NOW() > v_entry.offer_expires_at THEN
        UPDATE public.waitlist_entries SET status = 'expired', responded_at = NOW() WHERE id = p_entry_id;
        PERFORM public.enqueue_email(
            'waitlist_expired:' || v_entry.id, p.email, p.full_name,
            'Waitlist offer expired — Figtree FC',
            '<p>Your waitlist offer has expired. Visit the portal to browse other opportunities.</p>'
        ) FROM public.profiles p WHERE p.id = v_entry.volunteer_id;
        PERFORM public.advance_waitlist(v_entry.opportunity_id);
        RETURN jsonb_build_object('success', FALSE, 'error', 'This offer has expired.');
    END IF;

    -- Attempt the claim (re-validates capacity, overlap, duplicates)
    v_result := public.claim_opportunity(v_entry.opportunity_id);
    IF (v_result->>'success')::boolean IS NOT TRUE THEN
        RETURN jsonb_build_object('success', FALSE, 'error', COALESCE(v_result->>'error', 'Unable to claim the offered spot.'));
    END IF;

    v_claim_id := (v_result->>'claim_id')::uuid;
    UPDATE public.waitlist_entries
    SET status = 'accepted', responded_at = NOW()
    WHERE id = p_entry_id;

    PERFORM public.advance_waitlist(v_entry.opportunity_id);

    RETURN jsonb_build_object('success', TRUE, 'claim_id', v_claim_id, 'message', 'Spot claimed.');
END;
$$;

CREATE OR REPLACE FUNCTION public.decline_waitlist_offer(p_entry_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_entry RECORD;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required.');
    END IF;

    PERFORM 1 FROM public.opportunities
    WHERE id = (SELECT opportunity_id FROM public.waitlist_entries WHERE id = p_entry_id)
    FOR UPDATE;

    SELECT * INTO v_entry FROM public.waitlist_entries WHERE id = p_entry_id FOR UPDATE;
    IF NOT FOUND OR v_entry.volunteer_id != v_user_id OR v_entry.status <> 'offered' THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Waitlist entry not found.');
    END IF;

    UPDATE public.waitlist_entries SET status = 'declined', responded_at = NOW() WHERE id = p_entry_id;
    PERFORM public.advance_waitlist(v_entry.opportunity_id);
    RETURN jsonb_build_object('success', TRUE, 'message', 'Offer declined.');
END;
$$;

CREATE OR REPLACE FUNCTION public.process_waitlist_expiry()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_expired RECORD;
    v_count INTEGER := 0;
BEGIN
    FOR v_expired IN
        SELECT * FROM public.waitlist_entries
        WHERE status = 'offered' AND offer_expires_at IS NOT NULL AND offer_expires_at < NOW()
        ORDER BY opportunity_id, id
    LOOP
        PERFORM 1 FROM public.opportunities WHERE id = v_expired.opportunity_id FOR UPDATE;
        UPDATE public.waitlist_entries SET status = 'expired', responded_at = NOW()
        WHERE id = v_expired.id AND status = 'offered';
        IF NOT FOUND THEN
            CONTINUE;
        END IF;

        PERFORM public.enqueue_email(
            'waitlist_expired:' || v_expired.id,
            (SELECT email FROM public.profiles WHERE id = v_expired.volunteer_id),
            (SELECT full_name FROM public.profiles WHERE id = v_expired.volunteer_id),
            'Waitlist offer expired — Figtree FC',
            '<p>Your time-limited offer has expired. You remain welcome to browse other opportunities in the hub.</p>',
            NULL
        );

        PERFORM public.advance_waitlist(v_expired.opportunity_id);
        v_count := v_count + 1;
    END LOOP;
    RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_duty_reminders()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER := 0;
    v_row RECORD;
BEGIN
    FOR v_row IN
        SELECT c.id AS claim_id, o.title, o.start_time, p.email, p.full_name
        FROM public.claims c
        JOIN public.opportunities o ON o.id = c.opportunity_id
        JOIN public.profiles p ON p.id = c.volunteer_id
        WHERE c.status = 'active'
          AND o.type = 'duty'
          AND o.status IN ('open', 'full')
          AND o.start_time > NOW()
          AND o.start_time <= NOW() + INTERVAL '24 hours'
    LOOP
        PERFORM public.enqueue_email(
            'reminder:' || v_row.claim_id,
            v_row.email,
            v_row.full_name,
            'Reminder: ' || v_row.title || ' tomorrow — Figtree FC',
            '<p>Hi ' || v_row.full_name || ',</p><p>A friendly reminder that you are rostered for <strong>' || v_row.title || '</strong> at ' || to_char(v_row.start_time AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY, HH12:MI AM') || '. Thank you for volunteering!</p>',
            'duty_reminders'
        );
        v_count := v_count + 1;
    END LOOP;
    RETURN v_count;
END;
$$;

CREATE OR REPLACE VIEW public.coverage_heatmap AS
SELECT
    (o.start_time AT TIME ZONE 'Australia/Sydney')::date AS duty_date,
    EXTRACT(HOUR FROM o.start_time AT TIME ZONE 'Australia/Sydney')::int AS hour_slot,
    o.category,
    o.location_id,
    l.name AS location_name,
    o.season_id,
    COUNT(*) AS total_duties,
    SUM(o.required_volunteers) AS required_count,
    SUM(COALESCE(c.staffing_count, 0)) AS staffing_count,
    SUM(GREATEST(0, o.required_volunteers - COALESCE(c.staffing_count, 0))) AS remaining_gap,
    (o.start_time IS NOT NULL AND o.start_time >= NOW()) AS is_upcoming
FROM public.opportunities o
LEFT JOIN (
    SELECT c.opportunity_id, COUNT(*) AS staffing_count
    FROM public.claims c
    JOIN public.opportunities o ON o.id = c.opportunity_id
    WHERE c.status = CASE WHEN o.status = 'completed' THEN 'completed' ELSE 'active' END
    GROUP BY c.opportunity_id
) c ON c.opportunity_id = o.id
LEFT JOIN public.locations l ON l.id = o.location_id
WHERE public.is_coordinator_or_admin() AND o.type = 'duty' AND o.status IN ('open', 'full', 'completed')
GROUP BY
    (o.start_time AT TIME ZONE 'Australia/Sydney')::date,
    EXTRACT(HOUR FROM o.start_time AT TIME ZONE 'Australia/Sydney'),
    o.category, o.location_id, l.name, o.season_id, o.start_time;

CREATE OR REPLACE VIEW public.coverage_summary AS
SELECT
    DATE(o.start_time) AS duty_date,
    EXTRACT(HOUR FROM o.start_time) AS hour_slot,
    o.location_id,
    l.name AS location_name,
    COUNT(*) AS total_duties,
    SUM(CASE WHEN COALESCE(c.active_claims_count, 0) < o.required_volunteers THEN 1 ELSE 0 END) AS understaffed_duties,
    SUM(GREATEST(0, o.required_volunteers - COALESCE(c.active_claims_count, 0))) AS total_gaps,
    SUM(COALESCE(c.active_claims_count, 0)) AS total_volunteers_rostered
FROM public.opportunities o
LEFT JOIN (
    SELECT opportunity_id, COUNT(*) AS active_claims_count
    FROM public.claims
    WHERE status = 'active'
    GROUP BY opportunity_id
) c ON c.opportunity_id = o.id
LEFT JOIN public.locations l ON l.id = o.location_id
WHERE public.is_coordinator_or_admin() AND o.type = 'duty' AND o.status != 'cancelled'
GROUP BY DATE(o.start_time), EXTRACT(HOUR FROM o.start_time), o.location_id, l.name;

CREATE OR REPLACE VIEW public.leaderboard_view AS
SELECT
    p.id AS volunteer_id,
    p.full_name,
    COUNT(c.id) AS completed_shifts_count,
    MAX(c.claimed_at) AS last_active_at
FROM public.profiles p
INNER JOIN public.claims c ON c.volunteer_id = p.id
WHERE public.is_coordinator_or_admin() AND p.show_on_leaderboard = TRUE
  AND c.status = 'completed'
GROUP BY p.id, p.full_name
ORDER BY completed_shifts_count DESC, p.full_name ASC;

-- SECURITY DEFINER helpers are reached through guarded RPCs, triggers or Edge jobs.

REVOKE EXECUTE ON FUNCTION public.assign_role(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_role(UUID, TEXT) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.complete_opportunity(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_opportunity(UUID) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.preview_template_generation(UUID, DATE, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.preview_template_generation(UUID, DATE, DATE) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.generate_from_template(UUID, DATE, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_from_template(UUID, DATE, DATE) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.claim_opportunity(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_opportunity(UUID) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.unclaim_opportunity(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unclaim_opportunity(UUID) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.join_waitlist(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_waitlist(UUID) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.accept_waitlist_offer(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_waitlist_offer(UUID) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.decline_waitlist_offer(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decline_waitlist_offer(UUID) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.leave_waitlist(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leave_waitlist(UUID) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.advance_waitlist(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_waitlist(UUID) TO service_role;
REVOKE EXECUTE ON FUNCTION public.broadcast_vacancy(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.broadcast_vacancy(UUID) TO service_role;
REVOKE EXECUTE ON FUNCTION public.process_waitlist_expiry() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_waitlist_expiry() TO service_role;
REVOKE EXECUTE ON FUNCTION public.enqueue_duty_reminders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_duty_reminders() TO service_role;
REVOKE EXECUTE ON FUNCTION public.auto_complete_past_opportunities() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_complete_past_opportunities() TO service_role;
REVOKE EXECUTE ON FUNCTION public.enqueue_email(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_email(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;

REVOKE EXECUTE ON FUNCTION public.claim_for_volunteer(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_duty_eligibility(UUID, UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.assign_restricted_duty(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_duty_eligibility(UUID, UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assign_restricted_duty(UUID, UUID) TO authenticated;
COMMIT;
