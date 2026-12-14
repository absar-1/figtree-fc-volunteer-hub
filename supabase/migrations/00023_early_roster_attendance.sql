BEGIN;

CREATE OR REPLACE FUNCTION public.record_roster_attendance(p_claim_id uuid, p_attendance text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_opportunity public.opportunities%ROWTYPE;
    v_scheduled_time timestamptz;
BEGIN
    IF NOT public.is_coordinator_or_admin() THEN
        RAISE EXCEPTION 'Coordinator access required.' USING ERRCODE = '42501';
    END IF;
    IF p_attendance IS NULL OR p_attendance NOT IN ('attended', 'no_show') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Choose Attended or No show.');
    END IF;

    SELECT o.* INTO v_opportunity
    FROM public.opportunities o JOIN public.claims c ON c.opportunity_id = o.id
    WHERE c.id = p_claim_id FOR UPDATE OF o;
    IF NOT FOUND OR v_opportunity.status NOT IN ('open', 'full', 'completed') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Attendance cannot be recorded for this opportunity.');
    END IF;

    IF v_opportunity.status = 'completed' THEN
        IF v_opportunity.type = 'duty' AND v_opportunity.end_time > now() THEN
            RETURN jsonb_build_object('success', false, 'error', 'Attendance cannot be recorded for a duty marked complete before its end time.');
        END IF;
    ELSE
        v_scheduled_time := CASE WHEN v_opportunity.type = 'duty' THEN v_opportunity.start_time ELSE v_opportunity.due_date END;
        IF v_scheduled_time IS NULL OR now() < v_scheduled_time - interval '1 hour' THEN
            RETURN jsonb_build_object('success', false, 'error', 'Attendance opens one hour before the duty starts or the job is due.');
        END IF;
    END IF;

    UPDATE public.claims SET attendance = p_attendance
    WHERE id = p_claim_id
        AND status = CASE WHEN v_opportunity.status = 'completed' THEN 'completed' ELSE 'active' END;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'This booking is not eligible for attendance recording.');
    END IF;
    RETURN jsonb_build_object('success', true);
END;
$$;

-- Discard early attendance when a booking is cancelled or withdrawn.
CREATE OR REPLACE FUNCTION public.record_claim_completion()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF NEW.status = 'cancelled' THEN
        NEW.attendance := NULL;
    ELSIF NEW.status = 'completed' THEN
        IF TG_OP = 'INSERT' THEN
            NEW.completed_at := COALESCE(NEW.completed_at, now());
        ELSIF OLD.status IS DISTINCT FROM 'completed' THEN
            NEW.completed_at := now();
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

COMMIT;
