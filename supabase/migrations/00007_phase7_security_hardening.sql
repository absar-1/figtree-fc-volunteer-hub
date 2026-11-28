-- ============================================================================
-- Migration: 00007_phase7_security_hardening.sql
-- Description: Close RLS-bypass and over-grant issues found in the Phase 7 audit.
--   1. my_shifts_view leaked ALL volunteers' claims to any client (view owned by
--      postgres runs with definer privileges, bypassing RLS, and had no WHERE).
--      Constrain it to the caller's own claims via auth.uid() and add the
--      capacity columns P3-5 intended (required/maximum volunteers).
--   2. leaderboard_view is coordinator-facing; revoke public (anon) SELECT so
--      opted-in names are not exposed to the unauthenticated internet.
--   3. Views are read-only by design; revoke INSERT/UPDATE/DELETE/TRUNCATE from
--      anon/authenticated on every public view (defence in depth).
-- ============================================================================

-- 1. Rebuild my_shifts_view: own-claims only + capacity columns.
--    DROP+CREATE (not REPLACE) because the column set changes.
DROP VIEW IF EXISTS public.my_shifts_view;
CREATE VIEW public.my_shifts_view AS
SELECT
    c.id AS claim_id,
    c.volunteer_id,
    c.status AS claim_status,
    c.claimed_at,
    c.cancelled_at,
    o.id AS opportunity_id,
    o.title,
    o.description,
    o.type,
    o.category,
    o.location_id,
    l.name AS location_name,
    o.start_time,
    o.end_time,
    o.due_date,
    o.estimated_minutes,
    o.required_volunteers,
    o.maximum_volunteers,
    o.status AS opportunity_status
FROM public.claims c
JOIN public.opportunities o ON o.id = c.opportunity_id
LEFT JOIN public.locations l ON l.id = o.location_id
WHERE c.volunteer_id = auth.uid();

-- 2. Coordinator-facing views: not for the unauthenticated internet.
REVOKE SELECT ON public.leaderboard_view FROM anon;
REVOKE SELECT ON public.coverage_heatmap FROM anon;
REVOKE SELECT ON public.coverage_summary FROM anon;
REVOKE SELECT ON public.my_shifts_view FROM anon;

-- 3. Views are read-only: strip write privileges from client roles.
DO $$
DECLARE
    v_view TEXT;
BEGIN
    FOREACH v_view IN ARRAY ARRAY[
        'opportunity_with_counts',
        'coverage_summary',
        'coverage_heatmap',
        'leaderboard_view',
        'my_shifts_view'
    ]
    LOOP
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.%I FROM anon, authenticated', v_view);
    END LOOP;
END $$;

-- 4. Ensure the client roles keep SELECT where intended.
GRANT SELECT ON public.opportunity_with_counts TO anon, authenticated;
GRANT SELECT ON public.coverage_summary TO authenticated;
GRANT SELECT ON public.coverage_heatmap TO authenticated;
GRANT SELECT ON public.leaderboard_view TO authenticated;
GRANT SELECT ON public.my_shifts_view TO authenticated;