-- ============================================================================
-- Migration: 00002_views.sql
-- Description: Derived views for opportunities, coverage, leaderboard, shifts
-- ============================================================================

-- 1. OPPORTUNITIES WITH LIVE COUNTS
-- Computes real-time active claim counts, remaining capacity, and understaffed flags
CREATE OR REPLACE VIEW public.opportunity_with_counts AS
SELECT 
    o.*,
    COALESCE(c.active_claims_count, 0) AS filled_count,
    GREATEST(0, o.maximum_volunteers - COALESCE(c.active_claims_count, 0)) AS remaining_places,
    (COALESCE(c.active_claims_count, 0) < o.required_volunteers) AS is_understaffed,
    (COALESCE(c.active_claims_count, 0) >= o.maximum_volunteers) AS is_full,
    l.name AS location_name,
    s.name AS season_name
FROM public.opportunities o
LEFT JOIN (
    SELECT 
        opportunity_id, 
        COUNT(*) AS active_claims_count
    FROM public.claims
    WHERE status = 'active'
    GROUP BY opportunity_id
) c ON c.opportunity_id = o.id
LEFT JOIN public.locations l ON l.id = o.location_id
LEFT JOIN public.seasons s ON s.id = o.season_id;

-- 2. COVERAGE SUMMARY (Aggregated for Coordinator Coverage Heatmap)
CREATE OR REPLACE VIEW public.coverage_summary AS
SELECT 
    DATE(o.start_time) AS duty_date,
    EXTRACT(HOUR FROM o.start_time) AS hour_slot,
    o.location_id,
    l.name AS location_name,
    COUNT(*) AS total_duties,
    SUM(CASE WHEN COALESCE(c.active_claims_count, 0) < o.required_volunteers THEN 1 ELSE 0 END) AS understaffed_duties,
    SUM(GREATEST(0, o.required_volunteers - COALESCE(c.active_claims_count, 0))) AS total_gaps,
    SUM(COALESCE(c.active_claims_count, 0)) AS total_volunteers_rostered
FROM public.opportunities o
LEFT JOIN (
    SELECT opportunity_id, COUNT(*) AS active_claims_count
    FROM public.claims
    WHERE status = 'active'
    GROUP BY opportunity_id
) c ON c.opportunity_id = o.id
LEFT JOIN public.locations l ON l.id = o.location_id
WHERE o.type = 'duty' AND o.status != 'cancelled'
GROUP BY DATE(o.start_time), EXTRACT(HOUR FROM o.start_time), o.location_id, l.name;

-- 3. VOLUNTEER RECOGNITION (Opt-in non-competitive leaderboard)
CREATE OR REPLACE VIEW public.leaderboard_view AS
SELECT 
    p.id AS volunteer_id,
    p.full_name,
    COUNT(c.id) AS completed_shifts_count,
    MAX(c.claimed_at) AS last_active_at
FROM public.profiles p
INNER JOIN public.claims c ON c.volunteer_id = p.id
WHERE p.show_on_leaderboard = TRUE
  AND c.status = 'completed'
GROUP BY p.id, p.full_name
ORDER BY completed_shifts_count DESC, p.full_name ASC;

-- 4. MY SHIFTS VIEW (Convenience view for volunteer commitments)
CREATE OR REPLACE VIEW public.my_shifts_view AS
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
INNER JOIN public.opportunities o ON o.id = c.opportunity_id
LEFT JOIN public.locations l ON l.id = o.location_id;
