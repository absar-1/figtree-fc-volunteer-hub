-- ============================================================================
-- Figtree FC Volunteer Hub: Seed Data (Sample Development Data)
-- ============================================================================

-- 1. LOCATIONS
INSERT INTO public.locations (id, name, description, is_active) VALUES
('b3c10000-0000-0000-0000-000000000001', 'Figtree Oval', 'Main game-day ground at Thomas Gibson Park', true),
('b3c10000-0000-0000-0000-000000000002', 'Fred Finch Park', 'Auxiliary match ground and training facility', true),
('b3c10000-0000-0000-0000-000000000003', 'Figtree Clubhouse & Canteen', 'Central match-day canteen, kitchen and equipment shed', true)
ON CONFLICT (id) DO NOTHING;

-- 2. SEASONS
INSERT INTO public.seasons (id, name, start_date, end_date, status) VALUES
('c4d20000-0000-0000-0000-000000000001', 'Winter 2026', '2026-04-01', '2026-09-30', 'active'),
('c4d20000-0000-0000-0000-000000000002', 'Summer 2026-27', '2026-10-01', '2027-03-31', 'upcoming')
ON CONFLICT (id) DO NOTHING;

-- 3. CATEGORIES
INSERT INTO public.categories (id, name, description, is_active, sort_order) VALUES
('d5e30000-0000-0000-0000-000000000001', 'Marshalling', 'Sideline supervision and game-day assistance', true, 1),
('d5e30000-0000-0000-0000-000000000002', 'Canteen Assistance', 'Serving food, drinks, and snacks', true, 2),
('d5e30000-0000-0000-0000-000000000003', 'Ground Preparation', 'Pitch marking, corner flags, and goal nets', true, 3),
('d5e30000-0000-0000-0000-000000000004', 'Equipment Setup', 'Moving and configuring cones, goals and balls', true, 4),
('d5e30000-0000-0000-0000-000000000005', 'Event Support', 'Gala days and awards ceremonies', true, 5),
('d5e30000-0000-0000-0000-000000000006', 'General Volunteering', 'Flexible club support', true, 6)
ON CONFLICT (id) DO NOTHING;

-- 4. SAMPLE RECURRING TEMPLATES
INSERT INTO public.recurring_templates (
    id, title, description, type, category, location_id, season_id, weekday,
    start_time, end_time, required_volunteers, maximum_volunteers, valid_from, valid_until, is_active
) VALUES
(
    'e6f40000-0000-0000-0000-000000000001',
    'Saturday Morning Ground Marshalling',
    'Sideline marshalling for junior fixtures',
    'duty',
    'Marshalling',
    'b3c10000-0000-0000-0000-000000000001',
    'c4d20000-0000-0000-0000-000000000001',
    6, -- Saturday
    '08:00:00',
    '10:00:00',
    3,
    4,
    '2026-04-01',
    '2026-09-30',
    true
),
(
    'e6f40000-0000-0000-0000-000000000002',
    'Saturday Canteen Service',
    'Operating match-day canteen and BBQ',
    'duty',
    'Canteen Assistance',
    'b3c10000-0000-0000-0000-000000000003',
    'c4d20000-0000-0000-0000-000000000001',
    6, -- Saturday
    '09:00:00',
    '12:00:00',
    2,
    3,
    '2026-04-01',
    '2026-09-30',
    true
)
ON CONFLICT (id) DO NOTHING;

-- 5. SAMPLE OPPORTUNITIES (Jobs & Duties)
INSERT INTO public.opportunities (
    id, title, description, type, category, location_id, season_id,
    required_volunteers, maximum_volunteers, start_time, end_time, due_date, estimated_minutes,
    status, enable_waitlist
) VALUES
(
    'a1b10000-0000-0000-0000-000000000001',
    'Saturday Morning Marshalling',
    'Help keep junior games running smoothly on Field 1 and 2. High-vis vest provided on site.',
    'duty',
    'Marshalling',
    'b3c10000-0000-0000-0000-000000000001',
    'c4d20000-0000-0000-0000-000000000001',
    3,
    4,
    '2026-11-29 08:00:00+11',
    '2026-11-29 10:00:00+11',
    NULL,
    NULL,
    'open',
    true
),
(
    'a1b10000-0000-0000-0000-000000000002',
    'Canteen Duty — Saturday',
    'Serve drinks, pies, and snacks during senior morning fixtures.',
    'duty',
    'Canteen Assistance',
    'b3c10000-0000-0000-0000-000000000003',
    'c4d20000-0000-0000-0000-000000000001',
    2,
    3,
    '2026-11-29 09:00:00+11',
    '2026-11-29 12:00:00+11',
    NULL,
    NULL,
    'open',
    false
),
(
    'a1b10000-0000-0000-0000-000000000003',
    'Ground Preparation',
    'Prepare pitch for weekend fixtures: line marking and net securing.',
    'job',
    'Ground Preparation',
    'b3c10000-0000-0000-0000-000000000001',
    'c4d20000-0000-0000-0000-000000000001',
    2,
    3,
    NULL,
    NULL,
    '2026-11-28 16:00:00+11',
    60,
    'open',
    false
),
(
    'a1b10000-0000-0000-0000-000000000004',
    'Equipment Setup — Fred Finch Park',
    'Arrange goal cones and warm-up equipment.',
    'job',
    'Equipment Setup',
    'b3c10000-0000-0000-0000-000000000002',
    'c4d20000-0000-0000-0000-000000000001',
    1,
    2,
    NULL,
    NULL,
    '2026-12-01 17:00:00+11',
    45,
    'open',
    false
)
ON CONFLICT (id) DO NOTHING;
