BEGIN;

CREATE OR REPLACE FUNCTION public.complete_opportunity(p_opportunity_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_opp public.opportunities%ROWTYPE;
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
    IF v_opp.type = 'duty' AND v_opp.end_time > now() THEN
        RETURN jsonb_build_object('success', false, 'error', 'This Duty has not ended. Cancel it if it will not go ahead.');
    END IF;
    UPDATE public.opportunities SET status = 'completed', updated_at = now() WHERE id = p_opportunity_id;
    UPDATE public.claims SET status = 'completed' WHERE opportunity_id = p_opportunity_id AND status = 'active';
    RETURN jsonb_build_object('success', true, 'message', 'Opportunity marked completed.');
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_opportunity_cancelled()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_claim record;
BEGIN
    IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
        FOR v_claim IN
            SELECT c.id, p.email, p.full_name FROM public.claims c
            JOIN public.profiles p ON p.id = c.volunteer_id
            WHERE c.opportunity_id = NEW.id AND c.status = 'active'
        LOOP
            PERFORM public.enqueue_email(
                'opportunity_cancelled:' || NEW.id || ':' || v_claim.id,
                v_claim.email, v_claim.full_name, 'Opportunity cancelled: ' || NEW.title || ' — Figtree FC',
                '<p>A volunteering opportunity you booked was cancelled. You do not need to attend.</p>'
                || '<p><a href="/volunteer/my-shifts">View My Shifts</a></p>'
            );
        END LOOP;

        UPDATE public.claims SET status = 'cancelled', cancelled_at = now()
        WHERE opportunity_id = NEW.id AND status = 'active';
    END IF;
    RETURN NEW;
END;
$$;

-- Reconcile earlier cancellations without sending a second notice.
UPDATE public.claims c SET status = 'cancelled', cancelled_at = o.updated_at
FROM public.opportunities o
WHERE c.opportunity_id = o.id AND o.status = 'cancelled' AND c.status = 'active';

CREATE FUNCTION public.notify_booked_opportunity_changed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_claim record;
    v_edit_id uuid;
    v_when text;
    v_venue text;
BEGIN
    IF NEW.status NOT IN ('open', 'full') OR OLD.status NOT IN ('open', 'full')
       OR (NEW.title, NEW.description, NEW.type, NEW.category, NEW.location_id,
           NEW.start_time, NEW.end_time, NEW.due_date, NEW.estimated_minutes,
           NEW.cancellation_deadline, NEW.requires_approval, NEW.required_badge)
          IS NOT DISTINCT FROM
          (OLD.title, OLD.description, OLD.type, OLD.category, OLD.location_id,
           OLD.start_time, OLD.end_time, OLD.due_date, OLD.estimated_minutes,
           OLD.cancellation_deadline, OLD.requires_approval, OLD.required_badge) THEN
        RETURN NEW;
    END IF;

    v_edit_id := gen_random_uuid();
    v_when := CASE WHEN NEW.type = 'duty' THEN
        to_char(NEW.start_time AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY HH24:MI')
        || ' to ' || to_char(NEW.end_time AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY HH24:MI')
        ELSE 'Due ' || to_char(NEW.due_date AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY HH24:MI') END;
    SELECT replace(replace(replace(name, '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
    INTO v_venue FROM public.locations WHERE id = NEW.location_id;

    FOR v_claim IN
        SELECT c.id, p.email, p.full_name FROM public.claims c
        JOIN public.profiles p ON p.id = c.volunteer_id
        WHERE c.opportunity_id = NEW.id AND c.status = 'active'
    LOOP
        PERFORM public.enqueue_email(
            'opportunity_updated:' || NEW.id || ':' || v_edit_id || ':' || v_claim.id,
            v_claim.email, v_claim.full_name, 'Opportunity updated: ' || NEW.title || ' — Figtree FC',
            format('<p>A volunteering opportunity you booked was updated. Your booking is still active.</p><p><strong>Current schedule:</strong> %s (Sydney time)<br><strong>Venue:</strong> %s</p><p><a href="/volunteer/opportunity/%s">Review the updated opportunity</a></p>',
                v_when, coalesce(v_venue, 'To be confirmed'), NEW.id)
        );
    END LOOP;
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_booked_opportunity_changed
    AFTER UPDATE ON public.opportunities
    FOR EACH ROW EXECUTE FUNCTION public.notify_booked_opportunity_changed();

COMMIT;
