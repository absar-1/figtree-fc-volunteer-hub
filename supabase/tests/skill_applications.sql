-- Run on a disposable database. All fixtures and outbox notices roll back.
BEGIN;
DO $$
DECLARE
    v_volunteer uuid := gen_random_uuid();
    v_other uuid := gen_random_uuid();
    v_staff uuid := gen_random_uuid();
    v_admin uuid := gen_random_uuid();
    v_badge_request uuid;
    v_duty_request uuid;
    v_other_request uuid;
    v_opportunity uuid;
    v_result jsonb;
    v_claim uuid;
BEGIN
    INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
        (v_volunteer, 'skill-volunteer@example.test','{}'), (v_other, 'skill-other@example.test','{}'),
        (v_staff, 'skill-staff@example.test','{}'), (v_admin, 'skill-admin@example.test','{}');
    UPDATE public.profiles SET role = 'coordinator' WHERE id = v_staff;
    UPDATE public.profiles SET role = 'admin' WHERE id = v_admin;
    INSERT INTO public.opportunities (title,type,category,due_date,requires_approval,required_badge,maximum_volunteers)
    VALUES ('Mowing test','job','Ground Preparation',now() + interval '10 days',true,'mowing badge',1)
    RETURNING id INTO v_opportunity;

    PERFORM set_config('request.jwt.claim.sub', v_volunteer::text, true);
    PERFORM public.submit_volunteer_request('mowing badge', NULL, 'Groundskeeper induction completed.');
    PERFORM public.submit_volunteer_request('mowing badge', NULL, 'Duplicate.');
    PERFORM public.submit_volunteer_request(NULL, v_opportunity, '');
    SELECT id INTO STRICT v_badge_request FROM public.volunteer_requests WHERE volunteer_id = v_volunteer AND badge_key = 'mowing badge';
    SELECT id INTO STRICT v_duty_request FROM public.volunteer_requests WHERE volunteer_id = v_volunteer AND opportunity_id = v_opportunity;
    IF EXISTS (SELECT FROM public.coordinator_volunteer_requests) THEN
        RAISE EXCEPTION 'Volunteer could read the staff queue';
    END IF;
    BEGIN
        PERFORM public.review_volunteer_request(v_badge_request, true, '');
        RAISE EXCEPTION 'Volunteer could review a request';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    v_result := public.claim_opportunity(v_opportunity);
    IF (v_result->>'success')::boolean THEN RAISE EXCEPTION 'Pending application could book'; END IF;

    PERFORM set_config('request.jwt.claim.sub', v_other::text, true);
    PERFORM public.submit_volunteer_request(NULL, v_opportunity, 'Can help with supervision.');
    SELECT id INTO STRICT v_other_request FROM public.volunteer_requests WHERE volunteer_id = v_other AND opportunity_id = v_opportunity;
    PERFORM public.withdraw_volunteer_request(v_other_request);
    PERFORM public.submit_volunteer_request(NULL, v_opportunity, '');

    PERFORM set_config('request.jwt.claim.sub', v_staff::text, true);
    IF NOT EXISTS (SELECT FROM public.coordinator_volunteer_requests WHERE id = v_other_request
        AND status = 'pending' AND NOT holds_required_badge AND can_approve) THEN
        RAISE EXCEPTION 'Application without badge did not reach the queue';
    END IF;
    PERFORM public.review_volunteer_request(v_badge_request, true, 'Training checked.');
    IF NOT EXISTS (SELECT FROM public.coordinator_volunteer_requests WHERE id = v_duty_request AND holds_required_badge)
       OR EXISTS (SELECT FROM public.duty_eligibility WHERE volunteer_id = v_volunteer AND opportunity_id = v_opportunity) THEN
        RAISE EXCEPTION 'Badge evidence did not update or granted opportunity approval';
    END IF;
    PERFORM public.review_volunteer_request(v_duty_request, false, 'Please apply for a later date.');
    PERFORM public.review_volunteer_request(v_other_request, true, 'Approved as an individual exception.');
    BEGIN
        PERFORM public.remove_skill_badge('mowing badge');
        RAISE EXCEPTION 'Coordinator could remove a badge';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    SELECT id INTO STRICT v_claim FROM public.claims
    WHERE opportunity_id = v_opportunity AND volunteer_id = v_other AND status = 'active';
    IF (SELECT count(*) FROM public.email_outbox WHERE idempotency_key = 'claim:' || v_claim || ':confirmation'
        AND to_email = 'skill-other@example.test') <> 1 THEN
        RAISE EXCEPTION 'Approved booking did not queue exactly one confirmation';
    END IF;

    PERFORM set_config('request.jwt.claim.sub', v_volunteer::text, true);
    v_result := public.claim_opportunity(v_opportunity);
    IF (v_result->>'success')::boolean THEN RAISE EXCEPTION 'Badge bypassed a declined application'; END IF;
    PERFORM public.submit_volunteer_request(NULL, v_opportunity, '');

    PERFORM set_config('request.jwt.claim.sub', v_staff::text, true);
    BEGIN
        PERFORM public.review_volunteer_request(v_duty_request, true, 'This decision must roll back.');
        RAISE EXCEPTION 'Approval unexpectedly booked a full opportunity';
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM NOT LIKE 'This opportunity is full.%' THEN RAISE; END IF;
    END;
    IF NOT EXISTS (SELECT FROM public.volunteer_requests WHERE id = v_duty_request AND status = 'pending'
        AND reviewed_at IS NULL AND decision_note IS NULL)
        OR EXISTS (SELECT FROM public.duty_eligibility WHERE opportunity_id = v_opportunity AND volunteer_id = v_volunteer)
        OR EXISTS (SELECT FROM public.claims WHERE opportunity_id = v_opportunity AND volunteer_id = v_volunteer) THEN
        RAISE EXCEPTION 'Approval for a full opportunity left partial changes';
    END IF;

    PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
    IF public.remove_skill_badge('mowing badge') <> 'archived'
       OR NOT EXISTS (SELECT FROM public.volunteer_training_badges WHERE volunteer_id = v_volunteer AND badge_key = 'mowing badge')
       OR (SELECT count(*) FROM public.email_outbox WHERE idempotency_key LIKE 'volunteer_request:%'
           AND to_email IN ('skill-volunteer@example.test', 'skill-other@example.test')) <> 2 THEN
        RAISE EXCEPTION 'Removal did not preserve badge history or decision notices were missing';
    END IF;
    INSERT INTO public.skill_badges (badge_key,name) VALUES ('unused fixture','Unused fixture');
    IF public.remove_skill_badge('unused fixture') <> 'deleted' THEN
        RAISE EXCEPTION 'Unused badge was not deleted';
    END IF;
END;
$$;
ROLLBACK;
