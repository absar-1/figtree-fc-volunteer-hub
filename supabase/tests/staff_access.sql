-- Run on a disposable Supabase database with all migrations applied.
BEGIN;

DO $$
DECLARE
    v_admin uuid := gen_random_uuid();
    v_user uuid := gen_random_uuid();
    v_pending uuid := gen_random_uuid();
    v_result jsonb;
    v_initial_admins integer;
BEGIN
    SELECT count(*) INTO v_initial_admins FROM public.profiles WHERE role = 'admin';
    IF v_initial_admins <> 0 THEN RAISE EXCEPTION 'Use a disposable database without existing staff.'; END IF;

    INSERT INTO auth.users(id, email, email_confirmed_at, raw_user_meta_data)
    VALUES (v_admin, 'staff-test-admin@example.test', now(), '{}'),
           (v_user, 'staff-test-volunteer@example.test', now(), '{}'),
           (v_pending, 'staff-test-pending@example.test', NULL, '{}');
    UPDATE public.profiles SET role = 'admin' WHERE id = v_admin;

    PERFORM set_config('request.jwt.claim.sub', v_user::text, true);
    v_result := public.assign_role(v_user, 'admin');
    IF v_result->>'success' <> 'false' THEN RAISE EXCEPTION 'Volunteer could grant a role: %', v_result; END IF;
    BEGIN
        PERFORM * FROM public.list_staff_access('', 0);
        RAISE EXCEPTION 'Volunteer could access the staff directory';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
    IF (SELECT count(*) FROM public.list_staff_access('', 0)) <> 1 OR
       (SELECT count(*) FROM public.list_staff_access('STAFF-TEST-VOLUNTEER', 0)) <> 1 THEN
        RAISE EXCEPTION 'Staff list or account search returned the wrong users';
    END IF;
    v_result := public.assign_role(v_pending, 'coordinator');
    IF v_result->>'success' <> 'false' THEN RAISE EXCEPTION 'Unverified account received staff access: %', v_result; END IF;
    v_result := public.assign_role(gen_random_uuid(), 'coordinator');
    IF v_result->>'error' <> 'Account not found.' THEN RAISE EXCEPTION 'Missing account returned an unexpected result: %', v_result; END IF;
    v_result := public.assign_role(v_user, NULL);
    IF v_result->>'success' <> 'false' THEN RAISE EXCEPTION 'Null role was accepted: %', v_result; END IF;
    v_result := public.assign_role(v_admin, 'coordinator');
    IF v_result->>'success' <> 'false' THEN RAISE EXCEPTION 'Last administrator was demoted: %', v_result; END IF;
    v_result := public.assign_role(v_user, 'coordinator');
    IF v_result->>'changed' <> 'true' THEN RAISE EXCEPTION 'Coordinator promotion failed: %', v_result; END IF;

    PERFORM set_config('request.jwt.claim.sub', v_user::text, true);
    IF NOT public.is_coordinator_or_admin() OR public.is_admin() THEN RAISE EXCEPTION 'Coordinator access is incorrect'; END IF;
    v_result := public.assign_role(v_user, 'admin');
    IF v_result->>'success' <> 'false' THEN RAISE EXCEPTION 'Coordinator could grant admin access: %', v_result; END IF;
    BEGIN
        PERFORM * FROM public.list_staff_access('', 0);
        RAISE EXCEPTION 'Coordinator could access the staff directory';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
    v_result := public.assign_role(v_user, 'admin');
    IF v_result->>'changed' <> 'true' THEN RAISE EXCEPTION 'Admin promotion failed: %', v_result; END IF;
    v_result := public.assign_role(v_user, 'admin');
    IF v_result->>'changed' <> 'false' THEN RAISE EXCEPTION 'Repeated assignment was not a no-op: %', v_result; END IF;
    v_result := public.assign_role(v_admin, 'volunteer');
    IF v_result->>'changed' <> 'true' OR public.is_coordinator_or_admin() THEN
        RAISE EXCEPTION 'Self-demotion failed to remove staff access: %', v_result;
    END IF;

    IF (SELECT count(*) FROM public.staff_role_audit WHERE actor_id = v_admin) <> 3 OR NOT EXISTS (
        SELECT 1 FROM public.staff_role_audit WHERE actor_id = v_admin AND target_id = v_user
        AND previous_role = 'volunteer' AND new_role = 'coordinator'
    ) THEN RAISE EXCEPTION 'The audit log did not record the actual changes'; END IF;

    IF has_function_privilege('anon', 'public.list_staff_access(text,integer)', 'EXECUTE') OR
       has_table_privilege('authenticated', 'public.staff_role_audit', 'INSERT') THEN
        RAISE EXCEPTION 'Anonymous directory access or client audit writes are available';
    END IF;
END;
$$;

ROLLBACK;
