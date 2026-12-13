BEGIN;

CREATE OR REPLACE FUNCTION public.review_volunteer_request(p_request_id uuid, p_approve boolean, p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_request public.volunteer_requests%ROWTYPE;
    v_label text;
    v_email text;
    v_name text;
    v_path text;
    v_opportunity public.opportunities%ROWTYPE;
    v_booking jsonb;
BEGIN
    IF NOT public.is_coordinator_or_admin() THEN
        RAISE EXCEPTION 'Coordinator access required.' USING ERRCODE = '42501';
    END IF;
    IF p_approve IS NULL OR length(coalesce(p_note, '')) > 500 THEN
        RAISE EXCEPTION 'Choose a decision and limit your note to 500 characters.';
    END IF;
    SELECT * INTO v_request FROM public.volunteer_requests WHERE id = p_request_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Request not found.'; END IF;

    -- Lock the catalogue or opportunity first, as submissions do.
    IF v_request.badge_key IS NOT NULL THEN
        SELECT name INTO v_label FROM public.skill_badges
        WHERE badge_key = v_request.badge_key AND (is_active OR NOT p_approve) FOR SHARE;
        v_path := '/volunteer/skill-badges';
    ELSE
        IF p_approve THEN
            -- Match claim_for_volunteer's lock order before taking the opportunity lock.
            PERFORM pg_advisory_xact_lock(hashtextextended(v_request.volunteer_id::text, 0));
        END IF;
        SELECT * INTO v_opportunity FROM public.opportunities
        WHERE id = v_request.opportunity_id FOR UPDATE;
        IF p_approve AND (
            NOT v_opportunity.requires_approval OR v_opportunity.status NOT IN ('open', 'full')
            OR coalesce(v_opportunity.start_time, v_opportunity.due_date) <= now()
        ) THEN
            RAISE EXCEPTION 'This opportunity is no longer open for approval.';
        END IF;
        v_label := v_opportunity.title;
        v_path := '/volunteer/opportunity/' || v_request.opportunity_id;
    END IF;
    IF v_label IS NULL THEN RAISE EXCEPTION 'This badge or opportunity is no longer open for approval.'; END IF;

    UPDATE public.volunteer_requests
    SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
        decision_note = nullif(btrim(p_note), ''), reviewed_at = now(), reviewed_by = auth.uid()
    WHERE id = p_request_id AND status = 'pending';
    IF NOT FOUND THEN RAISE EXCEPTION 'This request has already been reviewed or withdrawn. Refresh the queue.'; END IF;

    IF p_approve THEN
        SELECT email, full_name INTO v_email, v_name FROM public.profiles
        WHERE id = v_request.volunteer_id AND role = 'volunteer';
        IF NOT FOUND THEN RAISE EXCEPTION 'This account is no longer a volunteer.'; END IF;
        IF v_request.badge_key IS NOT NULL THEN
            INSERT INTO public.volunteer_training_badges(volunteer_id, badge, verified_by)
            VALUES (v_request.volunteer_id, v_request.badge_key, auth.uid())
            ON CONFLICT (volunteer_id, badge_key) DO NOTHING;
        ELSE
            IF v_opportunity.status = 'full' OR (
                SELECT count(*) FROM public.claims
                WHERE opportunity_id = v_request.opportunity_id AND status = 'active'
            ) >= v_opportunity.maximum_volunteers THEN
                RAISE EXCEPTION 'This opportunity is full. No booking was made. The application is still pending.';
            END IF;
            INSERT INTO public.duty_eligibility_approvals(opportunity_id, volunteer_id, approved_by)
            VALUES (v_request.opportunity_id, v_request.volunteer_id, auth.uid())
            ON CONFLICT (opportunity_id, volunteer_id) DO NOTHING;
            v_booking := public.claim_for_volunteer(v_request.opportunity_id, v_request.volunteer_id);
            IF NOT (v_booking->>'success')::boolean THEN
                RAISE EXCEPTION 'Could not book this volunteer. %', v_booking->>'error';
            END IF;
            -- The booking queues the standard confirmation email in this transaction.
            RETURN;
        END IF;
    ELSE
        SELECT email, full_name INTO v_email, v_name FROM public.profiles WHERE id = v_request.volunteer_id;
    END IF;

    IF v_email IS NOT NULL THEN
        PERFORM public.enqueue_email('volunteer_request:' || gen_random_uuid(), v_email, v_name,
            (CASE WHEN p_approve THEN 'Request approved: ' ELSE 'Request declined: ' END) || v_label,
            format('<p>Your volunteer request has been reviewed.</p><p><a href="%s">View the decision in the Volunteer Hub</a></p>', v_path));
    END IF;
END;
$$;

COMMIT;
