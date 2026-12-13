BEGIN;

-- Retire team scheduling while retaining previously entered data.
ALTER TABLE public.opportunities DROP CONSTRAINT opportunity_team_schedule;

CREATE VIEW public.coordinator_opportunity_attendance AS
SELECT opportunity_id,
       count(*) FILTER (WHERE attendance = 'attended')::integer AS attended,
       count(*) FILTER (WHERE attendance = 'no_show')::integer AS no_show,
       count(*) FILTER (WHERE attendance IS NULL)::integer AS pending,
       count(*) FILTER (WHERE attendance = 'legacy_credit')::integer AS previously_credited
FROM public.claims
WHERE status = 'completed' AND public.is_coordinator_or_admin()
GROUP BY opportunity_id;

CREATE VIEW public.coordinator_volunteer_attendance AS
SELECT c.volunteer_id,
       count(*) FILTER (WHERE c.attendance = 'attended')::integer AS attended,
       count(*) FILTER (WHERE c.attendance = 'no_show')::integer AS no_show
FROM public.claims c
JOIN public.opportunities o ON o.id = c.opportunity_id
WHERE c.status = 'completed' AND c.attendance IN ('attended', 'no_show')
  AND o.status = 'completed'
  AND coalesce(o.end_time, c.completed_at, o.due_date) >= now() - interval '90 days'
  AND coalesce(o.end_time, c.completed_at, o.due_date) <= now()
  AND public.is_coordinator_or_admin()
GROUP BY c.volunteer_id;

REVOKE ALL ON public.coordinator_opportunity_attendance, public.coordinator_volunteer_attendance
    FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.coordinator_opportunity_attendance, public.coordinator_volunteer_attendance
    TO authenticated;

COMMIT;
