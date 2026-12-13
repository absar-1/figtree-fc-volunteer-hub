-- Run on a disposable database. All fixtures and outbox rows are rolled back.
BEGIN;
DO $$
DECLARE
    v_first uuid := gen_random_uuid();
    v_second uuid := gen_random_uuid();
    v_third uuid := gen_random_uuid();
    v_staff uuid := gen_random_uuid();
    v_group uuid := gen_random_uuid();
    v_slot uuid;
    v_job uuid;
    v_claim uuid;
    v_outcome jsonb;
    v_awarded integer;
BEGIN
    INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES
        (v_first,'award-first@example.test','{}'), (v_second,'award-second@example.test','{}'),
        (v_third,'award-third@example.test','{}'), (v_staff,'award-staff@example.test','{}');
    UPDATE public.profiles SET role = 'coordinator' WHERE id = v_staff;
    UPDATE public.profiles SET email_notifications_enabled = false WHERE id = v_second;

    FOR i IN 0..1 LOOP
        INSERT INTO public.opportunities (title, type, category, start_time, end_time,
            status, required_volunteers, maximum_volunteers, coverage_group_id)
        VALUES ('Coverage fixture', 'duty', 'Marshalling',
            '2020-01-20 08:00+11'::timestamptz + i * interval '1 hour',
            '2020-01-20 09:00+11'::timestamptz + i * interval '1 hour',
            'completed', 2, 2, v_group) RETURNING id INTO v_slot;
        INSERT INTO public.claims (opportunity_id, volunteer_id, status) VALUES
            (v_slot, v_first, 'completed'), (v_slot, v_second, 'completed'), (v_slot, v_third, 'cancelled');
    END LOOP;

    INSERT INTO public.opportunities(title,type,category,due_date,status,required_volunteers,maximum_volunteers)
    VALUES ('Job fixture','job','Ground Preparation','2020-01-30 09:00+11','completed',1,1)
    RETURNING id INTO v_job;
    -- The UTC date is still January, but the completion falls in February in Sydney.
    INSERT INTO public.claims(opportunity_id,volunteer_id,status,completed_at)
    VALUES(v_job,v_third,'completed','2020-02-01 00:05+11');

    SELECT id INTO v_claim FROM public.claims WHERE opportunity_id = v_slot AND volunteer_id = v_first;
    PERFORM set_config('request.jwt.claim.sub', v_first::text, true);
    IF (public.my_volunteer_recognition()->>'completed_sessions')::int <> 0 THEN
        RAISE EXCEPTION 'Unverified attendance counted towards recognition';
    END IF;
    BEGIN
        PERFORM public.record_roster_attendance(v_claim, 'attended');
        RAISE EXCEPTION 'Volunteer could verify their own attendance';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    PERFORM set_config('request.jwt.claim.sub', v_staff::text, true);
    v_outcome := public.record_roster_attendance(v_claim, 'no_show');
    IF NOT (v_outcome->>'success')::boolean OR EXISTS (
        SELECT 1 FROM public.recognition_sessions WHERE volunteer_id = v_first
    ) THEN RAISE EXCEPTION 'No-show handling failed: %', v_outcome; END IF;
    v_outcome := public.record_roster_attendance(v_claim, 'attended');
    IF NOT (v_outcome->>'success')::boolean THEN RAISE EXCEPTION 'Attendance correction failed: %', v_outcome; END IF;
    UPDATE public.claims SET attendance = 'attended'
    WHERE status = 'completed' AND volunteer_id IN (v_first, v_second, v_third);

    PERFORM set_config('request.jwt.claim.sub', v_first::text, true);
    IF (public.my_volunteer_recognition()->>'completed_sessions')::int <> 1 THEN
        RAISE EXCEPTION 'Two slots in a single coverage window must count as one session';
    END IF;
    BEGIN
        PERFORM * FROM public.list_monthly_volunteers();
        RAISE EXCEPTION 'Volunteer could read other recipients';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    IF public.award_volunteers_of_month('2020-02-01 01:59+11') <> 0 OR
       public.award_volunteers_of_month('2020-02-02 03:15+11') <> 0 THEN
        RAISE EXCEPTION 'Award ran outside the first-day window';
    END IF;
    IF public.award_volunteers_of_month('2020-02-01 02:15+11') <> 2 THEN
        RAISE EXCEPTION 'All and only January leaders should be awarded';
    END IF;
    IF public.award_volunteers_of_month('2020-02-01 03:15+11') <> 0 THEN
        RAISE EXCEPTION 'Monthly rerun duplicated awards';
    END IF;
    IF (SELECT count(*) FROM public.volunteer_monthly_awards
        WHERE award_month = '2020-01-01' AND volunteer_id IN (v_first,v_second) AND completed_sessions = 1) <> 2 THEN
        RAISE EXCEPTION 'Unexpected January award recipients or counts';
    END IF;
    IF (SELECT count(*) FROM public.email_outbox WHERE idempotency_key LIKE 'volunteer-of-the-month:2020-01-01:%'
        AND to_email IN ('award-first@example.test','award-second@example.test')) <> 2 THEN
        RAISE EXCEPTION 'Expected one award email per recipient';
    END IF;
    v_awarded := public.award_volunteers_of_month('2020-03-01 02:15+11');
    IF v_awarded <> 1
       OR NOT EXISTS (SELECT 1 FROM public.volunteer_monthly_awards WHERE award_month = '2020-02-01' AND volunteer_id = v_third) THEN
        RAISE EXCEPTION 'Sydney month boundary did not classify the completed Job (awards: %)', v_awarded;
    END IF;
    IF (public.my_volunteer_recognition()->>'latest_award_month') <> '2020-01-01' THEN
        RAISE EXCEPTION 'The volunteer did not receive their own award summary';
    END IF;
    PERFORM set_config('request.jwt.claim.sub', v_staff::text, true);
    IF (SELECT count(*) FROM public.list_monthly_volunteers()) <> 3 THEN
        RAISE EXCEPTION 'Coordinator did not see all persisted winners';
    END IF;
    IF has_function_privilege('authenticated', 'public.award_volunteers_of_month(timestamptz)', 'EXECUTE') THEN
        RAISE EXCEPTION 'A client can trigger award processing';
    END IF;

    INSERT INTO public.opportunities(title,type,category,due_date,status,required_volunteers,maximum_volunteers)
    VALUES ('Recent roster fixture','job','Ground Preparation',now() - interval '1 day','completed',3,3)
    RETURNING id INTO v_job;
    INSERT INTO public.claims(opportunity_id, volunteer_id, status, attendance)
    VALUES (v_job, v_first, 'completed', 'attended'),
           (v_job, v_second, 'completed', 'no_show'),
           (v_job, v_third, 'completed', NULL);
    IF NOT EXISTS (SELECT 1 FROM public.coordinator_opportunity_attendance
                   WHERE opportunity_id = v_job AND attended = 1 AND no_show = 1 AND pending = 1)
       OR NOT EXISTS (SELECT 1 FROM public.coordinator_volunteer_attendance
                      WHERE volunteer_id = v_second AND attended = 0 AND no_show = 1)
       OR EXISTS (SELECT 1 FROM public.coordinator_volunteer_attendance WHERE volunteer_id = v_third) THEN
        RAISE EXCEPTION 'Attendance summaries did not distinguish reviewed bookings from pending and past records';
    END IF;
    PERFORM set_config('request.jwt.claim.sub', v_first::text, true);
    IF EXISTS (SELECT 1 FROM public.coordinator_opportunity_attendance)
       OR EXISTS (SELECT 1 FROM public.coordinator_volunteer_attendance)
       OR has_table_privilege('anon', 'public.coordinator_volunteer_attendance', 'SELECT') THEN
        RAISE EXCEPTION 'Attendance history visible outside staff roles';
    END IF;
END;
$$;
ROLLBACK;
