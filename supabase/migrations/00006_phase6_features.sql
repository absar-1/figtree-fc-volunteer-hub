-- ============================================================================
-- Migration: 00006_phase6_features.sql
-- Description: Phase 6 refinements — open-shift alert view links + vacancy
--              broadcast guard (no broadcast while an eligible waitlist offer
--              is active), and a helper to broadcast a vacancy to matching
--              volunteers when the waitlist is exhausted.
-- ============================================================================

-- 1. IMPROVED OPEN-SHIFT / GAP ALERT TRIGGER (adds a "View & Claim" link)
CREATE OR REPLACE FUNCTION public.notify_new_opportunity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_pref RECORD;
    v_when TEXT;
    v_link TEXT;
BEGIN
    IF NEW.status != 'open' THEN
        RETURN NEW;
    END IF;

    v_when := COALESCE(
        to_char(NEW.start_time AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY, HH12:MI AM'),
        CASE WHEN NEW.due_date IS NOT NULL
             THEN 'Due ' || to_char(NEW.due_date AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY, HH12:MI AM')
             ELSE 'Flexible' END
    );
    v_link := '/volunteer/opportunity/' || NEW.id;

    FOR v_pref IN
        SELECT p.email, p.full_name
        FROM public.volunteer_interests vi
        JOIN public.profiles p ON p.id = vi.volunteer_id
        WHERE vi.interest = NEW.category
    LOOP
        PERFORM public.enqueue_email(
            'alert:' || NEW.id || ':' || md5(v_pref.email),
            v_pref.email,
            v_pref.full_name,
            'New opportunity: ' || NEW.title || ' — Figtree FC',
            '<p>Hi ' || v_pref.full_name || ',</p><p>A new <strong>' || NEW.type || '</strong> matching your interests is available: <strong>' || NEW.title || '</strong> (' || v_when || ').</p><p><a href="' || v_link || '">View &amp; Claim</a> in the Figtree FC Volunteer Hub.</p>',
            'open_shift_alerts'
        );
    END LOOP;

    FOR v_pref IN
        SELECT p.email, p.full_name
        FROM public.profiles p
        WHERE p.role IN ('coordinator', 'admin')
    LOOP
        PERFORM public.enqueue_email(
            'coverage:' || NEW.id || ':' || md5(v_pref.email),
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

DROP TRIGGER IF EXISTS on_new_opportunity_notify ON public.opportunities;
CREATE TRIGGER on_new_opportunity_notify
    AFTER INSERT ON public.opportunities
    FOR EACH ROW EXECUTE FUNCTION public.notify_new_opportunity();

-- 2. BROADCAST A VACANCY (used when a waitlist offer is declined/expired and no
-- eligible waitlisted volunteer remains). Respects open_shift_alerts preference
-- and dedupes per (opportunity, volunteer). Does NOT reserve the place.
CREATE OR REPLACE FUNCTION public.broadcast_vacancy(p_opportunity_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_opp RECORD;
    v_pref RECORD;
    v_link TEXT;
    v_when TEXT;
BEGIN
    SELECT * INTO v_opp FROM public.opportunities WHERE id = p_opportunity_id;
    IF NOT FOUND OR v_opp.status != 'open' THEN
        RETURN;
    END IF;

    v_link := '/volunteer/opportunity/' || v_opp.id;
    v_when := COALESCE(
        to_char(v_opp.start_time AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY, HH12:MI AM'),
        CASE WHEN v_opp.due_date IS NOT NULL
             THEN 'Due ' || to_char(v_opp.due_date AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY, HH12:MI AM')
             ELSE 'Flexible' END
    );

    FOR v_pref IN
        SELECT p.email, p.full_name
        FROM public.volunteer_interests vi
        JOIN public.profiles p ON p.id = vi.volunteer_id
        WHERE vi.interest = v_opp.category
          AND NOT EXISTS (
              SELECT 1 FROM public.claims c
              WHERE c.opportunity_id = v_opp.id AND c.volunteer_id = p.id AND c.status = 'active'
          )
    LOOP
        PERFORM public.enqueue_email(
            'vacancy:' || v_opp.id || ':' || md5(v_pref.email),
            v_pref.email,
            v_pref.full_name,
            'A spot opened up: ' || v_opp.title || ' — Figtree FC',
            '<p>Hi ' || v_pref.full_name || ',</p><p>A place is now available for <strong>' || v_opp.title || '</strong> (' || v_when || '). It is first-come, first-served.</p><p><a href="' || v_link || '">View &amp; Claim</a>.</p>',
            'open_shift_alerts'
        );
    END LOOP;
END;
$$;

-- ============================================================================
-- FEATURE 4: COORDINATOR COVERAGE HEATMAP (aggregated, category-aware)
-- One row per (date, time bucket, category, location). Exposes required,
-- rostered and gap counts plus an is_upcoming flag. NEVER exposes volunteer
-- personal details — counts only.
-- ============================================================================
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
    SUM(COALESCE(c.active_claims_count, 0)) AS staffing_count,
    GREATEST(0, SUM(o.required_volunteers) - SUM(COALESCE(c.active_claims_count, 0))) AS remaining_gap,
    (o.start_time IS NOT NULL AND o.start_time >= NOW()) AS is_upcoming
FROM public.opportunities o
LEFT JOIN (
    SELECT opportunity_id, COUNT(*) AS active_claims_count
    FROM public.claims
    WHERE status = 'active'
    GROUP BY opportunity_id
) c ON c.opportunity_id = o.id
LEFT JOIN public.locations l ON l.id = o.location_id
WHERE o.type = 'duty' AND o.status IN ('open', 'full')
GROUP BY
    (o.start_time AT TIME ZONE 'Australia/Sydney')::date,
    EXTRACT(HOUR FROM o.start_time AT TIME ZONE 'Australia/Sydney'),
    o.category, o.location_id, l.name, o.season_id, o.start_time;

-- ============================================================================
-- FEATURE 5: PREVIEW TEMPLATE GENERATION (no writes)
-- Returns the dated instances that WOULD be generated for a date range, so the
-- coordinator can review before committing. Mirrors generate_from_template's
-- weekday + validity logic, respecting the club timezone (Australia/Sydney).
-- ============================================================================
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
    IF v_user_role NOT IN ('coordinator', 'admin') THEN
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

GRANT EXECUTE ON FUNCTION public.preview_template_generation(UUID, DATE, DATE) TO authenticated;

-- ============================================================================
-- FEATURE 6: WAITLIST ADVANCE (shared by decline + expiry)
-- Offers the spot to the next ELIGIBLE waiting volunteer (FIFO), skipping any
-- with a Duty conflict or existing active claim. If none remain eligible,
-- broadcasts the vacancy as generally available (open-shift alerts).
-- The actual place is only reserved atomically when the offer is accepted via
-- claim_opportunity (which re-validates capacity under row lock).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.advance_waitlist(p_opportunity_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_candidate RECORD;
    v_found BOOLEAN := FALSE;
BEGIN
    -- Walk the FIFO queue, skipping ineligible volunteers
    FOR v_candidate IN
        SELECT w.*, p.email, p.full_name
        FROM public.waitlist_entries w
        JOIN public.profiles p ON p.id = w.volunteer_id
        WHERE w.opportunity_id = p_opportunity_id AND w.status = 'waiting'
        ORDER BY w.position ASC
        FOR UPDATE OF w SKIP LOCKED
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
              AND o.type = 'duty'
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

-- Rewire DECLINE to advance the queue (was a dead-end before)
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

    SELECT * INTO v_entry FROM public.waitlist_entries WHERE id = p_entry_id FOR UPDATE;
    IF NOT FOUND OR v_entry.volunteer_id != v_user_id THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Waitlist entry not found.');
    END IF;

    UPDATE public.waitlist_entries SET status = 'declined', responded_at = NOW() WHERE id = p_entry_id;
    PERFORM public.advance_waitlist(v_entry.opportunity_id);
    RETURN jsonb_build_object('success', TRUE, 'message', 'Offer declined.');
END;
$$;

-- Rewire EXPIRY to use the shared advance (eligibility-aware + vacancy broadcast)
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
        FOR UPDATE
    LOOP
        UPDATE public.waitlist_entries SET status = 'expired', responded_at = NOW()
        WHERE id = v_expired.id;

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

-- Accepting an offer should also advance the queue if the opportunity is now
-- over-offered (defensive): handled by claim capacity checks; no extra work.

-- Index to support heatmap scans
CREATE INDEX IF NOT EXISTS idx_opportunities_duty_start
ON public.opportunities (start_time)
WHERE type = 'duty';