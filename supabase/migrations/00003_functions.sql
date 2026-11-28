-- ============================================================================
-- Migration: 00003_functions.sql
-- Description: Transactional database functions for claiming, unclaiming,
--              waitlist, template generation, and role assignment.
-- ============================================================================

-- 1. CLAIM OPPORTUNITY (Row-locked, concurrent-safe, overlap-preventing)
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
    -- Authenticate caller
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required.');
    END IF;

    -- Lock the target opportunity row to serialize concurrent claims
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

    -- Check if volunteer already has an active claim on this opportunity
    IF EXISTS (
        SELECT 1 FROM public.claims 
        WHERE opportunity_id = p_opportunity_id 
          AND volunteer_id = v_user_id 
          AND status = 'active'
    ) THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'You have already claimed this opportunity.');
    END IF;

    -- Verify capacity
    SELECT COUNT(*) INTO v_active_claims_count
    FROM public.claims
    WHERE opportunity_id = p_opportunity_id AND status = 'active';

    IF v_active_claims_count >= v_opp.maximum_volunteers THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'This opportunity has reached maximum capacity.');
    END IF;

    -- Check for overlapping active Duties (applies only to type = 'duty')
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

    -- Insert active claim
    INSERT INTO public.claims (opportunity_id, volunteer_id, status, claimed_at)
    VALUES (p_opportunity_id, v_user_id, 'active', NOW())
    RETURNING id INTO v_claim_id;

    -- Queue confirmation email in email_outbox with idempotency protection
    INSERT INTO public.email_outbox (
        idempotency_key,
        to_email,
        to_name,
        subject,
        body_html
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

    RETURN jsonb_build_object(
        'success', TRUE,
        'claim_id', v_claim_id,
        'message', 'Commitment confirmed successfully.'
    );
END;
$$;

-- 2. UNCLAIM OPPORTUNITY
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
    v_next_waitlist RECORD;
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

    IF v_claim.status != 'active' THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Claim is not currently active.');
    END IF;

    -- Only the claiming volunteer or a coordinator/admin can cancel
    IF v_claim.volunteer_id != v_user_id AND v_user_role NOT IN ('coordinator', 'admin') THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized to withdraw this claim.');
    END IF;

    SELECT * INTO v_opp FROM public.opportunities WHERE id = v_claim.opportunity_id;

    -- Enforce cancellation deadline if set
    IF v_opp.cancellation_deadline IS NOT NULL AND NOW() > v_opp.cancellation_deadline AND v_user_role NOT IN ('coordinator', 'admin') THEN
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

    -- If waitlist enabled, trigger offer to next in queue
    IF v_opp.enable_waitlist THEN
        SELECT * INTO v_next_waitlist
        FROM public.waitlist_entries
        WHERE opportunity_id = v_opp.id AND status = 'waiting'
        ORDER BY position ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED;

        IF FOUND THEN
            UPDATE public.waitlist_entries
            SET status = 'offered',
                offered_at = NOW(),
                offer_expires_at = NOW() + INTERVAL '24 hours'
            WHERE id = v_next_waitlist.id;

            -- Queue waitlist offer email
            INSERT INTO public.email_outbox (
                idempotency_key,
                to_email,
                subject,
                body_html
            )
            SELECT
                'waitlist_offer:' || v_next_waitlist.id,
                p.email,
                'A spot opened up: ' || v_opp.title || ' — Claim within 24 hours!',
                '<p>Hi ' || p.full_name || ',</p><p>A spot is now available for <strong>' || v_opp.title || '</strong>. Please log into the Figtree FC Volunteer Hub within 24 hours to accept this offer.</p>'
            FROM public.profiles p
            WHERE p.id = v_next_waitlist.volunteer_id
            ON CONFLICT (idempotency_key) DO NOTHING;
        END IF;
    END IF;

    RETURN jsonb_build_object('success', TRUE, 'message', 'Commitment cancelled successfully.');
END;
$$;

-- 3. JOIN WAITLIST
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

    SELECT * INTO v_opp FROM public.opportunities WHERE id = p_opportunity_id;
    IF NOT FOUND OR NOT v_opp.enable_waitlist THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Waitlist is not enabled for this opportunity.');
    END IF;

    -- Check if volunteer already claimed or on waitlist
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

-- 4. BATCH GENERATE FROM RECURRING TEMPLATE (Idempotent)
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
    IF v_user_role NOT IN ('coordinator', 'admin') THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Only coordinators can generate opportunities from templates.');
    END IF;

    SELECT * INTO v_tpl FROM public.recurring_templates WHERE id = p_template_id;
    IF NOT FOUND THEN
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
                );

                v_generated_count := v_generated_count + 1;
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

-- 5. ASSIGN ROLE (Admin only)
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
    IF v_caller_role != 'admin' THEN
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
