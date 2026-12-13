BEGIN;
ALTER TABLE public.opportunities
    ADD COLUMN priority_team text,
    ADD COLUMN team_match_start timestamptz,
    ADD COLUMN team_match_end timestamptz,
    ADD CONSTRAINT opportunity_team_schedule CHECK (
        (priority_team IS NULL OR (type = 'duty' AND length(btrim(priority_team)) BETWEEN 1 AND 80))
        AND (
            (team_match_start IS NULL AND team_match_end IS NULL)
            OR (
                priority_team IS NOT NULL AND team_match_start IS NOT NULL AND team_match_end IS NOT NULL
                AND team_match_end > team_match_start
                AND (end_time <= team_match_start OR start_time >= team_match_end)
            )
        )
    );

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
    o.priority_team, o.team_match_start, o.team_match_end
FROM public.opportunities o
LEFT JOIN (
    SELECT opportunity_id, COUNT(*) AS active_claims_count
    FROM public.claims WHERE status = 'active' GROUP BY opportunity_id
) c ON c.opportunity_id = o.id
LEFT JOIN public.locations l ON l.id = o.location_id
LEFT JOIN public.seasons s ON s.id = o.season_id;
COMMIT;
