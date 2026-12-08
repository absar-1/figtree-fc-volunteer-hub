-- Let staff verify reusable training or induction for a named restricted Duty.
BEGIN;

ALTER TABLE public.opportunities ADD COLUMN required_badge text;
ALTER TABLE public.opportunities ADD CONSTRAINT opportunity_badge_requires_approval CHECK (
    required_badge IS NULL OR (
        requires_approval AND coverage_group_id IS NULL
        AND length(btrim(required_badge)) BETWEEN 1 AND 80
    )
);

CREATE TABLE public.volunteer_training_badges (
    volunteer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    badge text NOT NULL CHECK (length(btrim(badge)) BETWEEN 1 AND 80),
    badge_key text GENERATED ALWAYS AS (lower(btrim(badge))) STORED,
    verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    verified_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (volunteer_id, badge_key)
);
ALTER TABLE public.volunteer_training_badges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.volunteer_training_badges FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.volunteer_training_badges TO authenticated;
CREATE POLICY training_badges_read ON public.volunteer_training_badges FOR SELECT
USING (volunteer_id = auth.uid() OR public.is_coordinator_or_admin());

-- Claim, assignment and waitlist checks already read this relation. Retain the
-- per-Duty approvals and expose both sources through the same eligibility lookup.
ALTER TABLE public.duty_eligibility RENAME TO duty_eligibility_approvals;
CREATE VIEW public.duty_eligibility WITH (security_invoker = true) AS
SELECT opportunity_id, volunteer_id, approved_by FROM public.duty_eligibility_approvals
UNION ALL
SELECT o.id, b.volunteer_id, b.verified_by
FROM public.opportunities o
JOIN public.volunteer_training_badges b ON b.badge_key = lower(btrim(o.required_badge))
WHERE o.requires_approval;
REVOKE ALL ON public.duty_eligibility FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.duty_eligibility TO authenticated;

CREATE OR REPLACE FUNCTION public.set_duty_eligibility(p_opportunity_id UUID, p_volunteer_id UUID, p_approved BOOLEAN)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    IF NOT public.is_coordinator_or_admin() OR auth.uid() IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Coordinator access required.');
    END IF;
    PERFORM 1 FROM public.opportunities WHERE id = p_opportunity_id AND requires_approval AND status IN ('open', 'full') FOR UPDATE;
    IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_volunteer_id AND role = 'volunteer') THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Select a volunteer and an active restricted duty.');
    END IF;
    IF p_approved THEN
        INSERT INTO public.duty_eligibility_approvals VALUES (p_opportunity_id, p_volunteer_id, auth.uid())
        ON CONFLICT (opportunity_id, volunteer_id) DO NOTHING;
    ELSE
        IF EXISTS (SELECT 1 FROM public.claims WHERE opportunity_id = p_opportunity_id AND volunteer_id = p_volunteer_id AND status = 'active') THEN
            RETURN jsonb_build_object('success', FALSE, 'error', 'Withdraw the active claim before revoking approval.');
        END IF;
        DELETE FROM public.duty_eligibility_approvals WHERE opportunity_id = p_opportunity_id AND volunteer_id = p_volunteer_id;
    END IF;
    RETURN jsonb_build_object('success', TRUE);
END;
$$;

CREATE FUNCTION public.set_volunteer_training_badge(
    p_opportunity_id uuid, p_volunteer_id uuid, p_verified boolean
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_badge text;
BEGIN
    IF NOT public.is_coordinator_or_admin() OR auth.uid() IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Coordinator access required.');
    END IF;
    IF p_volunteer_id IS NULL OR p_verified IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Select a volunteer.');
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(p_volunteer_id::text, 0));
    SELECT btrim(required_badge) INTO v_badge FROM public.opportunities
    WHERE id = p_opportunity_id AND requires_approval FOR SHARE;
    IF v_badge IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'This Duty has no training badge.');
    END IF;

    IF p_verified THEN
        INSERT INTO public.volunteer_training_badges(volunteer_id, badge, verified_by)
        SELECT id, v_badge, auth.uid() FROM public.profiles WHERE id = p_volunteer_id AND role = 'volunteer'
        ON CONFLICT (volunteer_id, badge_key) DO UPDATE
        SET verified_by = EXCLUDED.verified_by, verified_at = now();
        IF NOT FOUND THEN
            RETURN jsonb_build_object('success', false, 'error', 'Volunteer not found.');
        END IF;
    ELSE
        DELETE FROM public.volunteer_training_badges
        WHERE volunteer_id = p_volunteer_id AND badge_key = lower(v_badge);
    END IF;
    RETURN jsonb_build_object('success', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_volunteer_training_badge(uuid, uuid, boolean)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_volunteer_training_badge(uuid, uuid, boolean) TO authenticated;

-- PostgreSQL only permits appending columns when replacing an existing view.
CREATE OR REPLACE VIEW public.opportunity_with_counts AS
SELECT
    o.id, o.title, o.description, o.type, o.category, o.location_id, o.season_id,
    o.required_volunteers, o.maximum_volunteers, o.due_date, o.start_time, o.end_time,
    o.estimated_minutes, o.status, o.cancellation_deadline, o.enable_waitlist,
    o.template_id, o.template_date, o.created_by, o.created_at, o.updated_at,
    COALESCE(c.active_claims_count, 0) AS filled_count,
    GREATEST(0, o.maximum_volunteers - COALESCE(c.active_claims_count, 0)) AS remaining_places,
    (COALESCE(c.active_claims_count, 0) < o.required_volunteers) AS is_understaffed,
    (COALESCE(c.active_claims_count, 0) >= o.maximum_volunteers) AS is_full,
    l.name AS location_name, s.name AS season_name, o.requires_approval, o.coverage_group_id, o.required_badge
FROM public.opportunities o
LEFT JOIN (
    SELECT opportunity_id, COUNT(*) AS active_claims_count
    FROM public.claims WHERE status = 'active' GROUP BY opportunity_id
) c ON c.opportunity_id = o.id
LEFT JOIN public.locations l ON l.id = o.location_id
LEFT JOIN public.seasons s ON s.id = o.season_id;
COMMIT;
