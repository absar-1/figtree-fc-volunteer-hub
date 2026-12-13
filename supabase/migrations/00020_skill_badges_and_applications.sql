BEGIN;

CREATE TABLE public.skill_badges (
    badge_key text PRIMARY KEY CHECK (length(badge_key) BETWEEN 1 AND 80 AND badge_key = lower(btrim(badge_key))),
    name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
    description text NOT NULL DEFAULT '' CHECK (length(description) <= 1000),
    is_active boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX skill_badges_name_unique ON public.skill_badges (lower(btrim(name)));
ALTER TABLE public.skill_badges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.skill_badges FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON public.skill_badges TO authenticated;
CREATE POLICY skill_badges_read ON public.skill_badges FOR SELECT TO authenticated USING (true);
CREATE POLICY skill_badges_admin_update ON public.skill_badges FOR UPDATE TO authenticated
    USING (public.is_admin()) WITH CHECK (public.is_admin());
REVOKE UPDATE ON public.skill_badges FROM authenticated;
GRANT UPDATE (name, description, is_active) ON public.skill_badges TO authenticated;
ALTER TABLE public.skill_badges ALTER COLUMN badge_key SET DEFAULT gen_random_uuid()::text;
GRANT INSERT (name, description) ON public.skill_badges TO authenticated;
CREATE POLICY skill_badges_admin_create ON public.skill_badges FOR INSERT TO authenticated WITH CHECK (public.is_admin());

INSERT INTO public.skill_badges (badge_key, name)
SELECT key, min(label)
FROM (
    SELECT lower(btrim(required_badge)) AS key, btrim(required_badge) AS label
    FROM public.opportunities WHERE required_badge IS NOT NULL
    UNION ALL
    SELECT badge_key, btrim(badge) FROM public.volunteer_training_badges
) legacy GROUP BY key;

INSERT INTO public.skill_badges (badge_key, name, description) VALUES
    ('mowing badge', 'Mowing Badge', 'Club approval to use its mowing equipment after a groundskeeper induction.'),
    ('pitch line marking', 'Pitch Line Marking', 'Club induction on field layouts, marking equipment and where to obtain supplies.'),
    ('field equipment setup', 'Field Equipment Setup', 'Club induction for setting up, checking and packing away field equipment.'),
    ('team marshal induction', 'Team Marshal Induction', 'Club briefing on sideline conduct, reporting and when to escalate to the match day official.'),
    ('match day supervisor induction', 'Match Day Supervisor Induction', 'Club verification of the induction and any current checks for supervising match day operations.'),
    ('canteen induction', 'Canteen Induction', 'Club briefing on canteen operations, hygiene and allergen procedures.'),
    ('bbq induction', 'BBQ Induction', 'Club briefing on BBQ operation, hygiene and pack-down.'),
    ('first aid verification', 'First Aid Verification', 'Club confirmation of current first-aid evidence. This badge does not issue a qualification.')
ON CONFLICT DO NOTHING;

-- A verified badge is evidence for the reviewer. Keep existing commitments
-- and waitlist places made under the previous badge-based eligibility rule.
INSERT INTO public.duty_eligibility_approvals (opportunity_id, volunteer_id, approved_by)
SELECT DISTINCT e.opportunity_id, e.volunteer_id, e.approved_by
FROM public.duty_eligibility e
WHERE EXISTS (SELECT FROM public.claims c WHERE c.opportunity_id = e.opportunity_id AND c.volunteer_id = e.volunteer_id AND c.status = 'active')
   OR EXISTS (SELECT FROM public.waitlist_entries w WHERE w.opportunity_id = e.opportunity_id AND w.volunteer_id = e.volunteer_id AND w.status IN ('waiting', 'offered'))
ON CONFLICT (opportunity_id, volunteer_id) DO NOTHING;

CREATE OR REPLACE VIEW public.duty_eligibility WITH (security_invoker = true) AS
SELECT opportunity_id, volunteer_id, approved_by FROM public.duty_eligibility_approvals;

-- Mowing and similar jobs can also use the same approval workflow.
ALTER TABLE public.opportunities DROP CONSTRAINT approval_only_for_duties;
ALTER TABLE public.opportunities ADD CONSTRAINT approval_only_for_fixed_opportunities
    CHECK (NOT requires_approval OR coverage_group_id IS NULL);

CREATE FUNCTION public.check_opportunity_catalogue_badge()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    IF NEW.required_badge IS NULL OR (TG_OP = 'UPDATE' AND NEW.required_badge IS NOT DISTINCT FROM OLD.required_badge) THEN
        RETURN NEW;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.skill_badges WHERE badge_key = lower(btrim(NEW.required_badge)) AND is_active FOR SHARE) THEN
        RAISE EXCEPTION 'Select an active badge from the skill badge catalogue.' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER check_opportunity_catalogue_badge BEFORE INSERT OR UPDATE OF required_badge ON public.opportunities
FOR EACH ROW EXECUTE FUNCTION public.check_opportunity_catalogue_badge();

CREATE TABLE public.volunteer_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    volunteer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    badge_key text REFERENCES public.skill_badges(badge_key),
    opportunity_id uuid REFERENCES public.opportunities(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
    note text NOT NULL DEFAULT '' CHECK (length(note) <= 500),
    decision_note text CHECK (length(decision_note) <= 500),
    submitted_at timestamptz NOT NULL DEFAULT now(),
    reviewed_at timestamptz,
    reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    CHECK ((badge_key IS NULL) <> (opportunity_id IS NULL)),
    UNIQUE (volunteer_id, badge_key),
    UNIQUE (volunteer_id, opportunity_id)
);
CREATE INDEX volunteer_requests_review_queue ON public.volunteer_requests (status, submitted_at);
ALTER TABLE public.volunteer_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.volunteer_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.volunteer_requests TO authenticated;
CREATE POLICY volunteer_requests_read ON public.volunteer_requests FOR SELECT TO authenticated
    USING (volunteer_id = auth.uid() OR public.is_coordinator_or_admin());

CREATE FUNCTION public.remove_skill_badge(p_badge_key text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Administrator access required.' USING ERRCODE = '42501';
    END IF;
    PERFORM 1 FROM public.skill_badges WHERE badge_key = p_badge_key FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Skill badge not found.'; END IF;
    IF EXISTS (SELECT FROM public.volunteer_requests WHERE badge_key = p_badge_key)
       OR EXISTS (SELECT FROM public.volunteer_training_badges WHERE badge_key = p_badge_key)
       OR EXISTS (SELECT FROM public.opportunities WHERE lower(btrim(required_badge)) = p_badge_key) THEN
        UPDATE public.skill_badges SET is_active = false WHERE badge_key = p_badge_key;
        RETURN 'archived';
    END IF;
    DELETE FROM public.skill_badges WHERE badge_key = p_badge_key;
    RETURN 'deleted';
END;
$$;

CREATE FUNCTION public.submit_volunteer_request(p_badge_key text, p_opportunity_id uuid, p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_user uuid := auth.uid();
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user AND role = 'volunteer') THEN
        RAISE EXCEPTION 'Sign in as a volunteer to apply.';
    END IF;
    IF (p_badge_key IS NULL) = (p_opportunity_id IS NULL) OR length(coalesce(p_note, '')) > 500 THEN
        RAISE EXCEPTION 'Choose a request and limit your note to 500 characters.';
    END IF;

    IF p_badge_key IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM public.skill_badges WHERE badge_key = p_badge_key AND is_active FOR SHARE) THEN
            RAISE EXCEPTION 'This badge is no longer accepting requests.';
        END IF;
        IF EXISTS (SELECT 1 FROM public.volunteer_training_badges WHERE volunteer_id = v_user AND badge_key = p_badge_key) THEN
            RAISE EXCEPTION 'You already hold this badge.';
        END IF;
        INSERT INTO public.volunteer_requests (volunteer_id, badge_key, note)
        VALUES (v_user, p_badge_key, btrim(coalesce(p_note, '')))
        ON CONFLICT (volunteer_id, badge_key) DO UPDATE SET status = 'pending', note = excluded.note,
            submitted_at = now(), reviewed_at = NULL, reviewed_by = NULL, decision_note = NULL
        WHERE volunteer_requests.status IN ('rejected', 'withdrawn', 'approved');
    ELSE
        IF NOT EXISTS (
            SELECT 1 FROM public.opportunities WHERE id = p_opportunity_id AND requires_approval
              AND status IN ('open', 'full') AND coalesce(start_time, due_date) > now() FOR SHARE
        ) THEN RAISE EXCEPTION 'This opportunity is no longer accepting applications.'; END IF;
        IF EXISTS (SELECT 1 FROM public.duty_eligibility_approvals WHERE opportunity_id = p_opportunity_id AND volunteer_id = v_user) THEN
            RAISE EXCEPTION 'You are already approved for this opportunity.';
        END IF;
        INSERT INTO public.volunteer_requests (volunteer_id, opportunity_id, note)
        VALUES (v_user, p_opportunity_id, btrim(coalesce(p_note, '')))
        ON CONFLICT (volunteer_id, opportunity_id) DO UPDATE SET status = 'pending', note = excluded.note,
            submitted_at = now(), reviewed_at = NULL, reviewed_by = NULL, decision_note = NULL
        WHERE volunteer_requests.status IN ('rejected', 'withdrawn', 'approved');
    END IF;
END;
$$;

CREATE FUNCTION public.withdraw_volunteer_request(p_request_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    UPDATE public.volunteer_requests SET status = 'withdrawn'
    WHERE id = p_request_id AND volunteer_id = auth.uid() AND status = 'pending';
    IF NOT FOUND THEN RAISE EXCEPTION 'Only a pending request can be withdrawn.'; END IF;
END;
$$;

CREATE FUNCTION public.review_volunteer_request(p_request_id uuid, p_approve boolean, p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_request public.volunteer_requests%ROWTYPE;
    v_label text;
    v_email text;
    v_name text;
    v_path text;
BEGIN
    IF NOT public.is_coordinator_or_admin() THEN
        RAISE EXCEPTION 'Coordinator access required.' USING ERRCODE = '42501';
    END IF;
    IF p_approve IS NULL OR length(coalesce(p_note, '')) > 500 THEN
        RAISE EXCEPTION 'Choose a decision and limit your note to 500 characters.';
    END IF;
    SELECT * INTO v_request FROM public.volunteer_requests WHERE id = p_request_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Request not found.'; END IF;

    -- Lock the catalogue or opportunity first, as submissions do.
    IF v_request.badge_key IS NOT NULL THEN
        SELECT name INTO v_label FROM public.skill_badges
        WHERE badge_key = v_request.badge_key AND (is_active OR NOT p_approve) FOR SHARE;
        v_path := '/volunteer/skill-badges';
    ELSE
        SELECT title INTO v_label FROM public.opportunities
        WHERE id = v_request.opportunity_id AND (
            NOT p_approve OR (requires_approval AND status IN ('open', 'full') AND coalesce(start_time, due_date) > now())
        ) FOR UPDATE;
        v_path := '/volunteer/opportunity/' || v_request.opportunity_id;
    END IF;
    IF v_label IS NULL THEN RAISE EXCEPTION 'This badge or opportunity is no longer open for approval.'; END IF;

    UPDATE public.volunteer_requests
    SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
        decision_note = nullif(btrim(p_note), ''), reviewed_at = now(), reviewed_by = auth.uid()
    WHERE id = p_request_id AND status = 'pending';
    IF NOT FOUND THEN RAISE EXCEPTION 'This request has already been reviewed or withdrawn. Refresh the queue.'; END IF;

    IF p_approve THEN
        SELECT email, full_name INTO v_email, v_name FROM public.profiles
        WHERE id = v_request.volunteer_id AND role = 'volunteer';
        IF NOT FOUND THEN RAISE EXCEPTION 'This account is no longer a volunteer.'; END IF;
        IF v_request.badge_key IS NOT NULL THEN
            INSERT INTO public.volunteer_training_badges(volunteer_id, badge, verified_by)
            VALUES (v_request.volunteer_id, v_request.badge_key, auth.uid())
            ON CONFLICT (volunteer_id, badge_key) DO NOTHING;
        ELSE
            INSERT INTO public.duty_eligibility_approvals(opportunity_id, volunteer_id, approved_by)
            VALUES (v_request.opportunity_id, v_request.volunteer_id, auth.uid())
            ON CONFLICT (opportunity_id, volunteer_id) DO NOTHING;
        END IF;
    ELSE
        SELECT email, full_name INTO v_email, v_name FROM public.profiles WHERE id = v_request.volunteer_id;
    END IF;

    IF v_email IS NOT NULL THEN
        PERFORM public.enqueue_email('volunteer_request:' || gen_random_uuid(), v_email, v_name,
            (CASE WHEN p_approve THEN 'Request approved: ' ELSE 'Request declined: ' END) || v_label,
            format('<p>Your volunteer request has been reviewed.</p><p><a href="%s">View the decision in the Volunteer Hub</a></p>', v_path));
    END IF;
END;
$$;

-- Manual staff decisions stay in sync with any pending or previously approved
-- application. The guard on the existing RPC still protects active claims.
CREATE FUNCTION public.sync_duty_application()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE public.volunteer_requests SET status = 'approved', reviewed_at = now(),
            reviewed_by = NEW.approved_by, decision_note = NULL
        WHERE opportunity_id = NEW.opportunity_id AND volunteer_id = NEW.volunteer_id AND status = 'pending';
        RETURN NEW;
    END IF;
    UPDATE public.volunteer_requests SET status = 'rejected', reviewed_at = now(),
        reviewed_by = auth.uid(), decision_note = 'Your approval for this opportunity was withdrawn.'
    WHERE opportunity_id = OLD.opportunity_id AND volunteer_id = OLD.volunteer_id AND status = 'approved';
    RETURN OLD;
END;
$$;
CREATE TRIGGER sync_duty_application AFTER INSERT OR DELETE ON public.duty_eligibility_approvals
FOR EACH ROW EXECUTE FUNCTION public.sync_duty_application();

REVOKE EXECUTE ON FUNCTION public.submit_volunteer_request(text, uuid, text),
    public.withdraw_volunteer_request(uuid), public.review_volunteer_request(uuid, boolean, text), public.remove_skill_badge(text)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_volunteer_request(text, uuid, text),
    public.withdraw_volunteer_request(uuid), public.review_volunteer_request(uuid, boolean, text), public.remove_skill_badge(text) TO authenticated;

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
    l.name AS location_name, s.name AS season_name, o.requires_approval, o.coverage_group_id, o.required_badge,
    o.priority_team, o.team_match_start, o.team_match_end, badge.name AS required_badge_name
FROM public.opportunities o
LEFT JOIN (
    SELECT opportunity_id, COUNT(*) AS active_claims_count
    FROM public.claims WHERE status = 'active' GROUP BY opportunity_id
) c ON c.opportunity_id = o.id
LEFT JOIN public.locations l ON l.id = o.location_id
LEFT JOIN public.seasons s ON s.id = o.season_id
LEFT JOIN public.skill_badges badge ON badge.badge_key = lower(btrim(o.required_badge));

CREATE VIEW public.coordinator_volunteer_requests AS
SELECT r.*, p.full_name AS volunteer_name, o.title AS opportunity_title,
    coalesce(o.start_time, o.due_date) AS starts_at,
    coalesce(b.name, o.required_badge) AS badge_name,
    o.required_badge AS duty_badge_key,
    CASE WHEN o.required_badge IS NOT NULL THEN EXISTS (
        SELECT 1 FROM public.volunteer_training_badges issued
        WHERE issued.volunteer_id = r.volunteer_id AND issued.badge_key = lower(btrim(o.required_badge))
    ) END AS holds_required_badge,
    CASE WHEN r.badge_key IS NOT NULL THEN b.is_active
         ELSE o.requires_approval AND o.status IN ('open', 'full') AND coalesce(o.start_time, o.due_date) > now()
    END AS can_approve
FROM public.volunteer_requests r
JOIN public.profiles p ON p.id = r.volunteer_id
LEFT JOIN public.opportunities o ON o.id = r.opportunity_id
LEFT JOIN public.skill_badges b ON b.badge_key = coalesce(r.badge_key, lower(btrim(o.required_badge)))
WHERE public.is_coordinator_or_admin();
REVOKE ALL ON public.coordinator_volunteer_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.coordinator_volunteer_requests TO authenticated;

COMMIT;
