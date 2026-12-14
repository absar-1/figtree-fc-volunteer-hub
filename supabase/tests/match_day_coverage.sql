-- Run with psql -v ON_ERROR_STOP=1 on a disposable database with migrations applied.
BEGIN;

CREATE TEMP TABLE coverage_fixture AS
SELECT gen_random_uuid() AS first_volunteer, gen_random_uuid() AS second_volunteer,
       gen_random_uuid() AS coordinator, gen_random_uuid() AS group_id,
       gen_random_uuid() AS legacy_group_id, gen_random_uuid() AS venue_id, gen_random_uuid() AS fixed_id,
       date_bin(interval '1 hour', now() + interval '7 days', '2000-01-01 00:00+00'::timestamptz) AS start_at;

INSERT INTO auth.users(id, email, raw_user_meta_data)
SELECT first_volunteer, first_volunteer || '@example.test', '{"full_name":"First volunteer"}'::jsonb FROM coverage_fixture
UNION ALL
SELECT second_volunteer, second_volunteer || '@example.test', '{"full_name":"Second volunteer"}'::jsonb FROM coverage_fixture
UNION ALL
SELECT coordinator, coordinator || '@example.test', '{"full_name":"Coordinator"}'::jsonb FROM coverage_fixture;

UPDATE public.profiles SET role = 'coordinator' WHERE id = (SELECT coordinator FROM coverage_fixture);
INSERT INTO public.locations(id, name) SELECT venue_id, 'Coverage fixture' FROM coverage_fixture;
INSERT INTO public.opportunities
    (title, type, category, location_id, coverage_group_id, start_time, end_time, required_volunteers, maximum_volunteers)
SELECT 'Club Marshal', 'duty', 'Marshalling', venue_id, group_id,
       start_at + n * interval '1 hour', start_at + (n+1) * interval '1 hour', 1, 1
FROM coverage_fixture CROSS JOIN generate_series(0, 2) n;

INSERT INTO public.opportunities
    (id, title, type, category, location_id, start_time, end_time, required_volunteers, maximum_volunteers)
SELECT fixed_id, 'Fixed Duty', 'duty', 'Marshalling', venue_id, start_at + interval '15 minutes',
       start_at + interval '90 minutes', 2, 2 FROM coverage_fixture;

-- Simulate a half-hour slot that was published before 00015.
ALTER TABLE public.opportunities DISABLE TRIGGER require_hourly_coverage_slot;
INSERT INTO public.opportunities
    (title, type, category, location_id, coverage_group_id, start_time, end_time, required_volunteers, maximum_volunteers)
SELECT 'Legacy Marshal', 'duty', 'Marshalling', venue_id, legacy_group_id,
       start_at + interval '8 hours 30 minutes', start_at + interval '9 hours', 1, 1
FROM coverage_fixture;
ALTER TABLE public.opportunities ENABLE TRIGGER require_hourly_coverage_slot;

DO $$
DECLARE
    f coverage_fixture%ROWTYPE;
    outcome jsonb;
    first_slot uuid;
    recurring_id uuid;
    club_date date;
    training_duty uuid;
    second_training_duty uuid;
    third_training_duty uuid;
    deadline_job uuid;
    deadline_job_claim uuid;
    attendance_duty uuid;
    attendance_claim uuid;
BEGIN
    SELECT * INTO f FROM coverage_fixture;
    IF has_function_privilege('anon', 'public.claim_coverage_window(uuid,timestamptz,timestamptz)', 'EXECUTE')
       OR has_table_privilege('anon', 'public.coverage_hour_slots', 'SELECT') THEN
        RAISE EXCEPTION 'Unexpected anonymous access';
    END IF;

    BEGIN
        INSERT INTO public.opportunities
            (title, type, category, location_id, coverage_group_id, start_time, end_time, required_volunteers, maximum_volunteers)
        VALUES ('Invalid new half-hour', 'duty', 'Marshalling', f.venue_id, gen_random_uuid(),
                f.start_at, f.start_at + interval '30 minutes', 1, 1);
        RAISE EXCEPTION 'A new half-hour slot was accepted';
    EXCEPTION WHEN check_violation THEN
        NULL;
    END;

    PERFORM set_config('request.jwt.claim.sub', f.first_volunteer::text, true);
    IF EXISTS (SELECT 1 FROM public.coverage_hour_slots WHERE location_id = f.venue_id) THEN
        RAISE EXCEPTION 'Volunteer can see staff coverage view';
    END IF;
    outcome := public.claim_coverage_window(f.group_id, f.start_at + interval '1 hour', f.start_at + interval '3 hours');
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Booking failed: %', outcome; END IF;
    IF (SELECT count(*) FROM public.claims WHERE volunteer_id = f.first_volunteer AND status = 'active') <> 2 THEN
        RAISE EXCEPTION 'Expected two reserved slots';
    END IF;
    IF (SELECT count(*) FROM public.email_outbox WHERE to_email = f.first_volunteer || '@example.test' AND idempotency_key LIKE 'claim:%:confirmation') <> 1 THEN
        RAISE EXCEPTION 'Expected one booking confirmation';
    END IF;
    outcome := public.claim_opportunity(f.fixed_id);
    IF (outcome->>'success')::boolean THEN RAISE EXCEPTION 'An overlapping fixed Duty was accepted'; END IF;

    PERFORM set_config('request.jwt.claim.sub', f.second_volunteer::text, true);
    outcome := public.claim_coverage_window(f.group_id, f.start_at, f.start_at + interval '2 hours');
    IF (outcome->>'success')::boolean OR EXISTS (SELECT 1 FROM public.claims WHERE volunteer_id = f.second_volunteer) THEN
        RAISE EXCEPTION 'A booking was partially accepted across a full slot';
    END IF;
    outcome := public.claim_coverage_window(f.group_id, f.start_at, f.start_at + interval '1 hour');
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'An adjacent window was rejected: %', outcome; END IF;
    SELECT c.id INTO first_slot FROM public.claims c WHERE c.volunteer_id = f.second_volunteer AND c.status = 'active';
    outcome := public.unclaim_opportunity(first_slot);
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Slot withdrawal failed: %', outcome; END IF;

    PERFORM set_config('request.jwt.claim.sub', f.coordinator::text, true);
    IF (SELECT count(*) FROM public.coverage_hour_slots WHERE location_id = f.venue_id AND slot_at < f.start_at + interval '3 hours') <> 3
       OR (SELECT staffing_count FROM public.coverage_hour_slots WHERE location_id = f.venue_id AND slot_at = f.start_at) <> 0
       OR (SELECT staffing_count FROM public.coverage_hour_slots WHERE location_id = f.venue_id AND slot_at = f.start_at + interval '1 hour') <> 1
       OR (SELECT staffing_count FROM public.coverage_hour_slots WHERE location_id = f.venue_id AND slot_at = f.start_at + interval '2 hours') <> 1 THEN
        RAISE EXCEPTION 'Coverage did not reflect the exact withdrawn slot';
    END IF;

    PERFORM set_config('request.jwt.claim.sub', f.second_volunteer::text, true);
    outcome := public.claim_coverage_window(f.legacy_group_id,
        f.start_at + interval '8 hours 30 minutes', f.start_at + interval '9 hours');
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Legacy booking failed: %', outcome; END IF;

    PERFORM set_config('request.jwt.claim.sub', f.coordinator::text, true);
    club_date := (f.start_at AT TIME ZONE 'Australia/Sydney')::date + 7;
    INSERT INTO public.recurring_templates (
        title, type, category, location_id, weekday, start_time, end_time, flexible_coverage,
        required_volunteers, maximum_volunteers, valid_from, valid_until
    ) VALUES (
        'Saturday coverage', 'duty', 'Marshalling', f.venue_id, extract(dow FROM club_date),
        '08:00', '13:00', true, 6, 6, club_date, club_date
    ) RETURNING id INTO recurring_id;
    outcome := public.generate_from_template(recurring_id, club_date, club_date);
    IF (outcome->>'generated_count')::int IS DISTINCT FROM 1 OR (
        SELECT count(*) FROM public.opportunities WHERE coverage_group_id = (
            SELECT coverage_group_id FROM public.opportunities WHERE template_id = recurring_id
        )
    ) <> 5 THEN RAISE EXCEPTION 'Expected five one-hour slots for the recurring date: %', outcome; END IF;
    outcome := public.generate_from_template(recurring_id, club_date, club_date);
    IF (outcome->>'skipped_count')::int IS DISTINCT FROM 1 THEN
        RAISE EXCEPTION 'Recurring coverage duplicated a previously published date: %', outcome;
    END IF;

    INSERT INTO public.skill_badges (badge_key, name) VALUES ('supervisor induction', 'Supervisor induction');
    INSERT INTO public.opportunities (
        title, type, category, location_id, start_time, end_time, required_volunteers,
        maximum_volunteers, requires_approval, required_badge
    ) VALUES (
        'Match Day Supervisor 1', 'duty', 'Marshalling', f.venue_id, f.start_at + interval '3 hours',
        f.start_at + interval '4 hours', 1, 1, true, 'Supervisor induction'
    ) RETURNING id INTO training_duty;
    INSERT INTO public.opportunities (
        title, type, category, location_id, start_time, end_time, required_volunteers,
        maximum_volunteers, requires_approval, required_badge
    ) VALUES (
        'Match Day Supervisor 2', 'duty', 'Marshalling', f.venue_id, f.start_at + interval '4 hours',
        f.start_at + interval '5 hours', 1, 1, true, 'supervisor induction'
    ) RETURNING id INTO second_training_duty;
    INSERT INTO public.opportunities (
        title, type, category, location_id, start_time, end_time, required_volunteers,
        maximum_volunteers, requires_approval, required_badge, enable_waitlist
    ) VALUES (
        'Match Day Supervisor 3', 'duty', 'Marshalling', f.venue_id, f.start_at + interval '5 hours',
        f.start_at + interval '6 hours', 1, 1, true, 'Supervisor induction', true
    ) RETURNING id INTO third_training_duty;

    PERFORM set_config('request.jwt.claim.sub', f.first_volunteer::text, true);
    outcome := public.claim_opportunity(training_duty);
    IF (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Unapproved volunteer claimed a restricted Duty'; END IF;
    outcome := public.set_volunteer_training_badge(training_duty, f.first_volunteer, true);
    IF (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Volunteer could verify their own badge'; END IF;

    PERFORM set_config('request.jwt.claim.sub', f.coordinator::text, true);
    outcome := public.set_volunteer_training_badge(training_duty, f.first_volunteer, true);
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Staff could not verify badge: %', outcome; END IF;
    outcome := public.assign_restricted_duty(second_training_duty, f.first_volunteer);
    IF (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Badge bypassed individual approval'; END IF;
    outcome := public.set_duty_eligibility(second_training_duty, f.first_volunteer, true);
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Staff could not approve the Duty: %', outcome; END IF;
    outcome := public.assign_restricted_duty(second_training_duty, f.first_volunteer);
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Approved volunteer could not be assigned: %', outcome; END IF;
    outcome := public.set_duty_eligibility(third_training_duty, f.second_volunteer, true);
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Individual approval no longer works: %', outcome; END IF;
    outcome := public.assign_restricted_duty(third_training_duty, f.second_volunteer);
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Individual assignment no longer works: %', outcome; END IF;
    outcome := public.set_duty_eligibility(third_training_duty, f.first_volunteer, true);
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Staff could not approve waitlist eligibility: %', outcome; END IF;

    PERFORM set_config('request.jwt.claim.sub', f.first_volunteer::text, true);
    outcome := public.join_waitlist(third_training_duty);
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Approved volunteer could not join waitlist: %', outcome; END IF;

    PERFORM set_config('request.jwt.claim.sub', f.coordinator::text, true);
    outcome := public.set_volunteer_training_badge(second_training_duty, f.first_volunteer, false);
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Badge revocation failed: %', outcome; END IF;
    PERFORM set_config('request.jwt.claim.sub', f.first_volunteer::text, true);
    outcome := public.claim_opportunity(training_duty);
    IF (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Revoked badge allowed a future claim'; END IF;

    PERFORM set_config('request.jwt.claim.sub', f.coordinator::text, true);
    outcome := public.complete_opportunity(second_training_duty);
    IF (outcome->>'success')::boolean THEN RAISE EXCEPTION 'An upcoming Duty was completed early'; END IF;

    INSERT INTO public.opportunities (title, type, category, due_date, maximum_volunteers)
    VALUES ('Job completion deadline test', 'job', 'Marshalling', now() + interval '1 hour', 1)
    RETURNING id INTO deadline_job;
    INSERT INTO public.claims (opportunity_id, volunteer_id, status)
    VALUES (deadline_job, f.first_volunteer, 'active') RETURNING id INTO deadline_job_claim;
    outcome := public.complete_opportunity(deadline_job);
    IF (outcome->>'success')::boolean OR NOT EXISTS (
        SELECT FROM public.claims WHERE opportunity_id = deadline_job AND status = 'active'
    ) THEN RAISE EXCEPTION 'A Job was completed before its due time'; END IF;

    outcome := public.record_roster_attendance(deadline_job_claim, 'attended');
    IF NOT (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Job attendance did not open one hour before the due time: %', outcome; END IF;

    UPDATE public.opportunities SET due_date = now() - interval '1 minute' WHERE id = deadline_job;
    outcome := public.complete_opportunity(deadline_job);
    IF NOT (outcome->>'success')::boolean OR NOT EXISTS (
        SELECT FROM public.claims WHERE id = deadline_job_claim AND status = 'completed' AND attendance = 'attended'
    ) THEN RAISE EXCEPTION 'A past-due Job did not complete with its recorded attendance: %', outcome; END IF;

    UPDATE public.opportunities SET description = 'Updated meeting instructions' WHERE id = second_training_duty;
    UPDATE public.opportunities SET description = 'Updated meeting instructions', updated_at = now()
    WHERE id = second_training_duty;
    IF (SELECT count(*) FROM public.email_outbox
        WHERE idempotency_key LIKE 'opportunity_updated:' || second_training_duty || ':%') <> 1
       OR NOT EXISTS (SELECT 1 FROM public.email_outbox
          WHERE idempotency_key LIKE 'opportunity_updated:' || second_training_duty || ':%'
            AND to_email = f.first_volunteer || '@example.test' AND body_html LIKE '%/volunteer/opportunity/%')
       OR NOT EXISTS (SELECT 1 FROM public.claims
          WHERE opportunity_id = second_training_duty AND status = 'active') THEN
        RAISE EXCEPTION 'An edited booking did not queue exactly one update for its active volunteer';
    END IF;

    UPDATE public.opportunities SET status = 'cancelled' WHERE id = second_training_duty;
    IF NOT EXISTS (SELECT 1 FROM public.email_outbox
          WHERE idempotency_key LIKE 'opportunity_cancelled:' || second_training_duty || ':%'
            AND to_email = f.first_volunteer || '@example.test')
       OR NOT EXISTS (SELECT 1 FROM public.claims WHERE opportunity_id = second_training_duty
          AND status = 'cancelled' AND attendance IS NULL AND cancelled_at IS NOT NULL)
       OR EXISTS (SELECT 1 FROM public.coordinator_opportunity_attendance WHERE opportunity_id = second_training_duty) THEN
        RAISE EXCEPTION 'Cancellation did not notify the volunteer and exclude the booking from attendance';
    END IF;

    INSERT INTO public.opportunities (title, type, category, start_time, end_time, maximum_volunteers)
    VALUES ('Early attendance test', 'duty', 'Marshalling', now() + interval '61 minutes', now() + interval '2 hours', 2)
    RETURNING id INTO attendance_duty;
    INSERT INTO public.claims (opportunity_id, volunteer_id, status)
    VALUES (attendance_duty, f.first_volunteer, 'active') RETURNING id INTO attendance_claim;

    outcome := public.record_roster_attendance(attendance_claim, 'attended');
    IF (outcome->>'success')::boolean THEN RAISE EXCEPTION 'Attendance opened more than one hour early'; END IF;

    UPDATE public.opportunities SET start_time = now() + interval '1 hour' WHERE id = attendance_duty;
    outcome := public.record_roster_attendance(attendance_claim, 'attended');
    IF NOT (outcome->>'success')::boolean OR NOT EXISTS (
        SELECT FROM public.claims WHERE id = attendance_claim AND status = 'active' AND attendance = 'attended'
    ) OR NOT EXISTS (SELECT FROM public.opportunities WHERE id = attendance_duty AND status = 'open')
    OR EXISTS (SELECT FROM public.recognition_sessions WHERE session_id = attendance_duty) THEN
        RAISE EXCEPTION 'Early attendance did not save on the open roster without recognition credit: %', outcome;
    END IF;

    UPDATE public.opportunities SET status = 'cancelled' WHERE id = attendance_duty;
    outcome := public.record_roster_attendance(attendance_claim, 'no_show');
    IF (outcome->>'success')::boolean OR NOT EXISTS (
        SELECT FROM public.claims WHERE id = attendance_claim AND status = 'cancelled' AND attendance IS NULL
    ) THEN RAISE EXCEPTION 'Cancelled booking retained or accepted attendance: %', outcome; END IF;
END;
$$;
ROLLBACK;
