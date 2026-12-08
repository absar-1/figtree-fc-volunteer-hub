-- Source: Figtree FC Fields directory, 2026 training timetable and pitch layout.
-- Retain the catalog IDs already referenced by opportunities and templates.
BEGIN;

UPDATE public.locations
SET name = 'Harry Graham Park', updated_at = now()
WHERE id = 'b3c10000-0000-0000-0000-000000000001'
  AND name = 'Figtree Oval'
  AND description = 'Main game-day ground at Thomas Gibson Park'
  AND NOT EXISTS (SELECT 1 FROM public.locations WHERE name = 'Harry Graham Park');

-- Fred Finch Park is retained for historical rosters. The club's directory
-- does not list it as a current Figtree FC field.
UPDATE public.locations
SET is_active = false, description = 'Legacy location retained for historical rosters.', updated_at = now()
WHERE id = 'b3c10000-0000-0000-0000-000000000002' AND name = 'Fred Finch Park';

INSERT INTO public.locations (id, name, description, is_active) VALUES
    ('b3c10000-0000-0000-0000-000000000001', 'Harry Graham Park', 'Figtree FC home ground on Wallawa Street, Figtree NSW 2525. Use for park-wide match-day duties.', true),
    ('b3c10000-0000-0000-0000-000000000003', 'Figtree Clubhouse & Canteen', 'Match-day clubhouse and canteen at Harry Graham Park, beside the Wallawa Street car park.', true),
    ('b3c10000-0000-0000-0000-000000000004', 'Harry Graham Park 1', 'Field 1 beside the Wallawa Street car park at Harry Graham Park. The pitch map shows halves 1A and 1B.', true),
    ('b3c10000-0000-0000-0000-000000000005', 'Harry Graham Park 2', 'Field 2 east of Field 1 at Harry Graham Park. The pitch map shows halves 2A and 2B.', true),
    ('b3c10000-0000-0000-0000-000000000006', 'Harry Graham Park 6/7s', 'Combined MiniRoos area for U6 and U7 at Harry Graham Park. Use the age-specific locations for individual zone assignments.', true),
    ('b3c10000-0000-0000-0000-000000000007', 'Harry Graham Park 8/9s', 'Combined MiniRoos area across the footbridge at Harry Graham Park. Use the age-specific locations for individual zone assignments.', true),
    ('b3c10000-0000-0000-0000-000000000008', 'Mt Kembla Oval', 'Training-only venue for Figtree FC. The club timetable identifies east and west training areas.', true),
    ('b3c10000-0000-0000-0000-000000000009', 'Roy Johanson Park 1', 'Field 1 at Roy Johanson Park, Euroka Street, Figtree.', true),
    ('b3c10000-0000-0000-0000-000000000010', 'Roy Johanson Park 8/9s', 'MiniRoos 8/9s area at Roy Johanson Park, Euroka Street, Figtree.', true),
    ('b3c10000-0000-0000-0000-000000000011', 'Harry Graham Park U6', 'MiniRoos U6 zone at Harry Graham Park, pitches 6A and 6B near Risley Road.', true),
    ('b3c10000-0000-0000-0000-000000000012', 'Harry Graham Park U7', 'MiniRoos U7 zone at Harry Graham Park, pitches 7A and 7B beside Field 2.', true),
    ('b3c10000-0000-0000-0000-000000000013', 'Harry Graham Park U8', 'MiniRoos U8 pitch across the footbridge at Harry Graham Park.', true),
    ('b3c10000-0000-0000-0000-000000000014', 'Harry Graham Park U9', 'MiniRoos U9 pitch across the footbridge at Harry Graham Park.', true)
ON CONFLICT (name) DO UPDATE
SET description = EXCLUDED.description, is_active = true, updated_at = now();

COMMIT;
