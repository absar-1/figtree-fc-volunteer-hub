-- Publish hourly flexible coverage while keeping existing slots and commitments valid.
BEGIN;

ALTER TABLE public.opportunities
    DROP CONSTRAINT coverage_slot_shape,
    ADD CONSTRAINT coverage_slot_shape CHECK (
        coverage_group_id IS NULL OR (
            type = 'duty' AND start_time IS NOT NULL AND end_time IS NOT NULL
            AND NOT enable_waitlist AND (
                (end_time = start_time + interval '1 hour'
                    AND mod(extract(epoch FROM start_time), 3600) = 0)
                OR (end_time = start_time + interval '30 minutes'
                    AND mod(extract(epoch FROM start_time), 1800) = 0)
            )
        )
    );

CREATE FUNCTION public.require_hourly_coverage_slot()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF NEW.coverage_group_id IS NOT NULL AND (
        NEW.end_time IS DISTINCT FROM NEW.start_time + interval '1 hour'
        OR mod(extract(epoch FROM NEW.start_time), 3600) <> 0
    ) THEN
        RAISE EXCEPTION 'New flexible coverage slots must start on the hour and last one hour.'
            USING ERRCODE = '23514', CONSTRAINT = 'new_coverage_slot_hour';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER require_hourly_coverage_slot
    BEFORE INSERT ON public.opportunities
    FOR EACH ROW EXECUTE FUNCTION public.require_hourly_coverage_slot();

-- Existing templates can be edited to hourly boundaries or changed to fixed duties.
ALTER TABLE public.recurring_templates
    ADD CONSTRAINT recurring_coverage_whole_hours CHECK (
        NOT flexible_coverage OR (
            mod(extract(epoch FROM start_time), 3600) = 0
            AND mod(extract(epoch FROM end_time), 3600) = 0
        )
    ) NOT VALID;

CREATE OR REPLACE FUNCTION public.generate_from_template(
    p_template_id uuid, p_start_date date, p_end_date date
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_template public.recurring_templates%ROWTYPE;
    v_date date;
    v_generated integer := 0;
    v_skipped integer := 0;
    v_start timestamptz;
    v_end timestamptz;
    v_group uuid;
BEGIN
    IF NOT public.is_coordinator_or_admin() THEN
        RETURN jsonb_build_object('success', false, 'error', 'Only coordinators can generate opportunities from templates.');
    END IF;
    IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date < p_start_date THEN
        RETURN jsonb_build_object('success', false, 'error', 'Choose a valid date range.');
    END IF;

    -- Serialize generation of one template so a retry cannot create duplicate slots.
    SELECT * INTO v_template FROM public.recurring_templates WHERE id = p_template_id FOR UPDATE;
    IF NOT FOUND OR NOT v_template.is_active THEN
        RETURN jsonb_build_object('success', false, 'error', 'Template not found.');
    END IF;

    IF v_template.flexible_coverage AND (
        mod(extract(epoch FROM v_template.start_time), 3600) <> 0
        OR mod(extract(epoch FROM v_template.end_time), 3600) <> 0
    ) THEN
        RETURN jsonb_build_object('success', false, 'error',
            'Edit this template so its start and end times are on the hour before generating duties.');
    END IF;

    v_date := GREATEST(p_start_date, v_template.valid_from);
    v_date := v_date + (v_template.weekday - extract(dow FROM v_date)::int + 7) % 7;
    WHILE v_date <= LEAST(p_end_date, v_template.valid_until) LOOP
        IF EXISTS (
            SELECT 1 FROM public.opportunities WHERE template_id = p_template_id AND template_date = v_date
        ) THEN
            v_skipped := v_skipped + 1;
        ELSE
            v_start := (v_date + v_template.start_time) AT TIME ZONE 'Australia/Sydney';
            v_end := (v_date + v_template.end_time) AT TIME ZONE 'Australia/Sydney';
            IF v_template.flexible_coverage THEN
                IF v_end <= v_start
                   OR (v_start AT TIME ZONE 'Australia/Sydney') <> v_date + v_template.start_time
                   OR (v_end AT TIME ZONE 'Australia/Sydney') <> v_date + v_template.end_time THEN
                    RAISE EXCEPTION 'Template has a nonexistent Sydney time on %. Change the window or exclude this date.', v_date;
                END IF;
                v_group := gen_random_uuid();
                INSERT INTO public.opportunities (
                    title, description, type, category, location_id, season_id,
                    required_volunteers, maximum_volunteers, start_time, end_time,
                    enable_waitlist, coverage_group_id, template_id, template_date, created_by
                )
                SELECT v_template.title, v_template.description, 'duty', v_template.category,
                       v_template.location_id, v_template.season_id,
                       v_template.required_volunteers, v_template.maximum_volunteers,
                       slot_at, slot_at + interval '1 hour', false, v_group,
                       CASE WHEN slot_at = v_start THEN p_template_id END,
                       CASE WHEN slot_at = v_start THEN v_date END,
                       v_user_id
                FROM generate_series(v_start, v_end - interval '1 hour', interval '1 hour') AS slots(slot_at);
            ELSE
                INSERT INTO public.opportunities (
                    title, description, type, category, location_id, season_id,
                    required_volunteers, maximum_volunteers, due_date, start_time, end_time,
                    estimated_minutes, enable_waitlist, template_id, template_date, created_by
                )
                VALUES (
                    v_template.title, v_template.description, v_template.type, v_template.category,
                    v_template.location_id, v_template.season_id, v_template.required_volunteers,
                    v_template.maximum_volunteers,
                    CASE WHEN v_template.type = 'job' THEN
                        (v_date + COALESCE(v_template.due_time, time '17:00')) AT TIME ZONE 'Australia/Sydney'
                    END,
                    CASE WHEN v_template.type = 'duty' THEN v_start END,
                    CASE WHEN v_template.type = 'duty' THEN v_end END,
                    v_template.estimated_minutes, true, p_template_id, v_date, v_user_id
                );
            END IF;
            v_generated := v_generated + 1;
        END IF;
        v_date := v_date + 7;
    END LOOP;

    RETURN jsonb_build_object('success', true, 'generated_count', v_generated, 'skipped_count', v_skipped);
END;
$$;

CREATE VIEW public.coverage_hour_slots AS
SELECT
    (b.slot_at AT TIME ZONE 'Australia/Sydney')::date AS duty_date,
    to_char(b.slot_at AT TIME ZONE 'Australia/Sydney', 'HH24:MI') AS slot_time,
    b.slot_at,
    o.category,
    o.location_id,
    o.season_id,
    SUM(o.required_volunteers) AS required_count,
    SUM(COALESCE(c.staffing_count, 0)) AS staffing_count,
    SUM(GREATEST(0, o.required_volunteers - COALESCE(c.staffing_count, 0))) AS remaining_gap,
    b.slot_at >= now() AS is_upcoming
FROM public.opportunities o
CROSS JOIN LATERAL generate_series(
    date_bin(interval '1 hour', o.start_time, '2000-01-01 00:00+00'::timestamptz),
    o.end_time - interval '1 microsecond',
    interval '1 hour'
) b(slot_at)
LEFT JOIN (
    SELECT opportunity_id, COUNT(*) FILTER (WHERE status = 'active') AS active_count,
           COUNT(*) FILTER (WHERE status = 'completed') AS completed_count
    FROM public.claims
    GROUP BY opportunity_id
) counts ON counts.opportunity_id = o.id
CROSS JOIN LATERAL (
    SELECT CASE WHEN o.status = 'completed' THEN counts.completed_count ELSE counts.active_count END AS staffing_count
) c
WHERE public.is_coordinator_or_admin()
  AND o.type = 'duty' AND o.status IN ('open', 'full', 'completed')
GROUP BY b.slot_at, o.category, o.location_id, o.season_id;

REVOKE ALL ON public.coverage_hour_slots FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.coverage_hour_slots TO authenticated;

COMMIT;
