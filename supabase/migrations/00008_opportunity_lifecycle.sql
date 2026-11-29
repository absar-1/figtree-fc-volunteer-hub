-- ============================================================================
-- Migration: 00008_opportunity_lifecycle.sql
-- - Block claiming opportunities whose date/time has already passed.
-- - Auto-complete opportunities once their date has passed (status + claims).
-- - Schedule the auto-complete sweep hourly via pg_cron.
-- ============================================================================

-- 1. CLAIM OPPORTUNITY (recreated with a past-date guard)
CREATE OR REPLACE FUNCTION public.claim_opportunity(p_opportunity_id UUID)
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
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required.');
    END IF;

    SELECT * INTO v_opp
    FROM public.opportunities
    WHERE id = p_opportunity_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Opportunity not found.');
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

-- 2. AUTO-COMPLETE opportunities whose date has passed
CREATE OR REPLACE FUNCTION public.auto_complete_past_opportunities()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER := 0;
    r RECORD;
BEGIN
    FOR r IN
        UPDATE public.opportunities
        SET status = 'completed', updated_at = NOW()
        WHERE status IN ('open', 'full')
          AND (
                (type = 'duty' AND end_time IS NOT NULL AND end_time < NOW())
             OR (type = 'job'  AND due_date IS NOT NULL AND due_date < NOW())
          )
        RETURNING id
    LOOP
        UPDATE public.claims
        SET status = 'completed'
        WHERE opportunity_id = r.id AND status = 'active';
        v_count := v_count + 1;
    END LOOP;
    RETURN v_count;
END;
$$;

-- 4. Keep opportunity status in sync with active claim counts.
--    open <-> full as volunteers claim / withdraw (never overrides completed/cancelled).
CREATE OR REPLACE FUNCTION public.sync_opportunity_full_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $sync$
DECLARE
    v_opp UUID;
    v_active INTEGER;
    v_max INTEGER;
    v_status TEXT;
BEGIN
    v_opp := COALESCE(NEW.opportunity_id, OLD.opportunity_id);
    SELECT maximum_volunteers, status INTO v_max, v_status FROM public.opportunities WHERE id = v_opp;
    IF v_opp IS NULL OR v_max IS NULL THEN
        RETURN NULL;
    END IF;
    SELECT COUNT(*) INTO v_active FROM public.claims WHERE opportunity_id = v_opp AND status = 'active';
    IF v_status IN ('open', 'full') THEN
        IF v_active >= v_max THEN
            UPDATE public.opportunities SET status = 'full', updated_at = NOW() WHERE id = v_opp AND status <> 'full';
        ELSE
            UPDATE public.opportunities SET status = 'open', updated_at = NOW() WHERE id = v_opp AND status = 'full';
        END IF;
    END IF;
    RETURN NULL;
END $sync$;

DROP TRIGGER IF EXISTS trg_sync_opportunity_full ON public.claims;
CREATE TRIGGER trg_sync_opportunity_full
    AFTER INSERT OR UPDATE OF status OR DELETE ON public.claims
    FOR EACH ROW EXECUTE FUNCTION public.sync_opportunity_full_status();

-- 3. Schedule hourly sweep (idempotent)
DO $do$
BEGIN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'auto-complete-past-opportunities') THEN
        PERFORM cron.unschedule('auto-complete-past-opportunities');
    END IF;
    PERFORM cron.schedule(
        'auto-complete-past-opportunities',
        '15 * * * *',
        $cron$SELECT public.auto_complete_past_opportunities();$cron$
    );
END $do$;