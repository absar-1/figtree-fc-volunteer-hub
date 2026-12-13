BEGIN;

ALTER TABLE public.claims
    ADD COLUMN attendance text CHECK (attendance IN ('attended', 'no_show', 'legacy_credit'));

-- Preserve credits already recorded before attendance tracking was available.
UPDATE public.claims SET attendance = 'legacy_credit' WHERE status = 'completed';

CREATE FUNCTION public.record_roster_attendance(p_claim_id uuid, p_attendance text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_opportunity public.opportunities%ROWTYPE;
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
    IF NOT FOUND OR v_opportunity.status <> 'completed'
       OR (v_opportunity.type = 'duty' AND v_opportunity.end_time > now()) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Attendance can be recorded after the opportunity is completed.');
    END IF;

    UPDATE public.claims SET attendance = p_attendance
    WHERE id = p_claim_id AND status = 'completed';
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'This booking is not eligible for attendance recording.');
    END IF;
    RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_roster_attendance(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_roster_attendance(uuid, text) TO authenticated;

CREATE OR REPLACE VIEW public.recognition_sessions AS
WITH coverage_ends AS (
    SELECT coverage_group_id, max(end_time) AS finished_at
    FROM public.opportunities
    WHERE coverage_group_id IS NOT NULL AND status <> 'cancelled'
    GROUP BY coverage_group_id
)
SELECT c.volunteer_id, COALESCE(o.coverage_group_id, o.id) AS session_id,
       max(COALESCE(ce.finished_at,
           CASE WHEN o.type = 'duty' THEN o.end_time ELSE COALESCE(c.completed_at, o.due_date) END,
           c.completed_at, c.claimed_at)) AS finished_at
FROM public.claims c
JOIN public.opportunities o ON o.id = c.opportunity_id
LEFT JOIN coverage_ends ce ON ce.coverage_group_id = o.coverage_group_id
WHERE c.status = 'completed' AND c.attendance IN ('attended', 'legacy_credit')
  AND o.status <> 'cancelled'
GROUP BY c.volunteer_id, COALESCE(o.coverage_group_id, o.id);

COMMIT;
