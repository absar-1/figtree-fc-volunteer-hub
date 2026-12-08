-- Admin-controlled staff access for existing, verified accounts.
BEGIN;

CREATE TABLE public.staff_role_audit (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id uuid NOT NULL,
    target_id uuid NOT NULL,
    previous_role text NOT NULL,
    new_role text NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.staff_role_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_role_audit FROM PUBLIC, anon, authenticated;

-- Keep privileged changes on the audited RPC for browser sessions. The project
-- owner can still bootstrap or recover access directly through the database.
CREATE FUNCTION public.guard_profile_role_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF NEW.role IS DISTINCT FROM OLD.role AND current_user IN ('anon', 'authenticated') THEN
        RAISE EXCEPTION 'Role changes must be made through Staff Access.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER guard_profile_role_change
    BEFORE UPDATE OF role ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.guard_profile_role_change();

CREATE OR REPLACE FUNCTION public.assign_role(p_target_user_id uuid, p_new_role text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_actor_id uuid := auth.uid();
    v_previous_role text;
    v_email_verified boolean;
BEGIN
    IF NOT public.is_admin() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only administrators can assign elevated roles.');
    END IF;
    IF p_new_role IS NULL OR p_new_role NOT IN ('volunteer', 'coordinator', 'admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid role requested.');
    END IF;

    -- Recheck after locking in case another administrator just demoted the caller.
    PERFORM pg_advisory_xact_lock(173080, 13);
    IF NOT public.is_admin() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only administrators can assign elevated roles.');
    END IF;

    SELECT p.role, u.email_confirmed_at IS NOT NULL
      INTO v_previous_role, v_email_verified
    FROM public.profiles p JOIN auth.users u ON u.id = p.id
    WHERE p.id = p_target_user_id
    FOR UPDATE OF p;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Account not found.');
    END IF;
    IF v_previous_role = p_new_role THEN
        RETURN jsonb_build_object('success', true, 'changed', false, 'message', 'This account already has that role.');
    END IF;
    IF p_new_role <> 'volunteer' AND NOT v_email_verified THEN
        RETURN jsonb_build_object('success', false, 'error', 'The user must verify their email before receiving staff access.');
    END IF;
    IF v_previous_role = 'admin' AND NOT EXISTS (
        SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id = p.id
        WHERE p.role = 'admin' AND p.id <> p_target_user_id AND u.email_confirmed_at IS NOT NULL
    ) THEN
        RETURN jsonb_build_object('success', false, 'error', 'At least one verified administrator must retain access.');
    END IF;

    UPDATE public.profiles SET role = p_new_role, updated_at = now() WHERE id = p_target_user_id;
    INSERT INTO public.staff_role_audit (actor_id, target_id, previous_role, new_role)
    VALUES (v_actor_id, p_target_user_id, v_previous_role, p_new_role);
    RETURN jsonb_build_object('success', true, 'changed', true, 'message', 'Role updated.');
END;
$$;

CREATE FUNCTION public.list_staff_access(p_search text DEFAULT '', p_offset integer DEFAULT 0)
RETURNS TABLE (id uuid, full_name text, email text, role text, email_verified boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_search text := lower(btrim(COALESCE(p_search, '')));
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Administrator access required.' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY
    SELECT p.id, p.full_name, u.email::text, p.role, u.email_confirmed_at IS NOT NULL
    FROM public.profiles p JOIN auth.users u ON u.id = p.id
    WHERE (v_search = '' AND p.role IN ('coordinator', 'admin'))
       OR (v_search <> '' AND (strpos(lower(u.email), v_search) > 0 OR strpos(lower(p.full_name), v_search) > 0))
    ORDER BY CASE p.role WHEN 'admin' THEN 0 WHEN 'coordinator' THEN 1 ELSE 2 END,
             lower(p.full_name), p.id
    LIMIT 26 OFFSET GREATEST(0, COALESCE(p_offset, 0));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.list_staff_access(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_staff_access(text, integer) TO authenticated;

COMMIT;
