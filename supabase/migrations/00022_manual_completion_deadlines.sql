BEGIN;

CREATE OR REPLACE FUNCTION public.complete_opportunity(p_opportunity_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_opp public.opportunities%ROWTYPE;
    v_deadline timestamptz;
BEGIN
    IF NOT public.is_coordinator_or_admin() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only coordinators can complete opportunities.');
    END IF;
    SELECT * INTO v_opp FROM public.opportunities WHERE id = p_opportunity_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Opportunity not found.');
    END IF;
    IF v_opp.status NOT IN ('open', 'full') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only open or full opportunities can be completed.');
    END IF;
    v_deadline := CASE WHEN v_opp.type = 'duty' THEN v_opp.end_time ELSE v_opp.due_date END;
    IF v_deadline IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Set the end or due time before marking this opportunity complete.');
    END IF;
    IF v_deadline > now() THEN
        RETURN jsonb_build_object('success', false, 'error', 'You can mark this opportunity complete after its scheduled end or due time.');
    END IF;
    UPDATE public.opportunities SET status = 'completed', updated_at = now() WHERE id = p_opportunity_id;
    UPDATE public.claims SET status = 'completed' WHERE opportunity_id = p_opportunity_id AND status = 'active';
    RETURN jsonb_build_object('success', true, 'message', 'Opportunity marked completed.');
END;
$$;

COMMIT;
