-- Replace the opt-in leaderboard with completion badges and monthly awards.
BEGIN;

DROP VIEW public.leaderboard_view;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, email)
    VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)), NEW.email);
    RETURN NEW;
END;
$$;

ALTER TABLE public.profiles DROP COLUMN show_on_leaderboard;
ALTER TABLE public.claims ADD COLUMN completed_at timestamptz;

CREATE FUNCTION public.record_claim_completion()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF NEW.status = 'completed' THEN
        IF TG_OP = 'INSERT' THEN
            NEW.completed_at := COALESCE(NEW.completed_at, now());
        ELSIF OLD.status IS DISTINCT FROM 'completed' THEN
            NEW.completed_at := now();
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER record_claim_completion
    BEFORE INSERT OR UPDATE OF status ON public.claims
    FOR EACH ROW EXECUTE FUNCTION public.record_claim_completion();

-- A flexible window is one session per volunteer, even if it spans several
-- claims or crosses the month boundary. Credit it when the window ends.
CREATE VIEW public.recognition_sessions AS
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
WHERE c.status = 'completed' AND o.status <> 'cancelled'
GROUP BY c.volunteer_id, COALESCE(o.coverage_group_id, o.id);

CREATE TABLE public.volunteer_award_runs (
    award_month date PRIMARY KEY,
    processed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.volunteer_monthly_awards (
    award_month date NOT NULL REFERENCES public.volunteer_award_runs(award_month),
    volunteer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    completed_sessions integer NOT NULL CHECK (completed_sessions > 0),
    PRIMARY KEY (award_month, volunteer_id)
);
ALTER TABLE public.volunteer_award_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_monthly_awards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.recognition_sessions, public.volunteer_award_runs, public.volunteer_monthly_awards
    FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.my_volunteer_recognition()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT jsonb_build_object(
        'completed_sessions', (SELECT count(*) FROM public.recognition_sessions
          WHERE volunteer_id = auth.uid() AND finished_at <= now()),
        'latest_award_month', (SELECT max(award_month) FROM public.volunteer_monthly_awards
          WHERE volunteer_id = auth.uid())
    );
$$;

CREATE FUNCTION public.list_monthly_volunteers()
RETURNS TABLE (award_month date, volunteer_id uuid, full_name text, completed_sessions integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
    IF NOT public.is_coordinator_or_admin() THEN
        RAISE EXCEPTION 'Coordinator access required.' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY
    SELECT a.award_month, a.volunteer_id, p.full_name, a.completed_sessions
    FROM public.volunteer_monthly_awards a JOIN public.profiles p ON p.id = a.volunteer_id
    ORDER BY a.award_month DESC, p.full_name, a.volunteer_id;
END;
$$;

CREATE FUNCTION public.award_volunteers_of_month(p_now timestamptz DEFAULT now())
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_local timestamp := p_now AT TIME ZONE 'Australia/Sydney';
    v_cutoff date := date_trunc('month', v_local)::date;
    v_award_month date := (v_cutoff - interval '1 month')::date;
    v_recipient record;
    v_award_count integer := 0;
BEGIN
    -- The UTC hourly schedule observes Sydney midnight and daylight saving.
    -- Start at 02:00 to give the existing shift-completion job time to run.
    IF EXTRACT(day FROM v_local) <> 1 OR EXTRACT(hour FROM v_local) < 2 THEN
        RETURN 0;
    END IF;

    INSERT INTO public.volunteer_award_runs (award_month)
    VALUES (v_award_month)
    ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN 0; END IF;

    PERFORM public.auto_complete_past_opportunities();
    FOR v_recipient IN
        WITH totals AS (
            SELECT r.volunteer_id, count(*)::int AS completed_sessions
            FROM public.recognition_sessions r
            WHERE r.finished_at >= v_award_month::timestamp AT TIME ZONE 'Australia/Sydney'
              AND r.finished_at < v_cutoff::timestamp AT TIME ZONE 'Australia/Sydney'
            GROUP BY r.volunteer_id
        )
        SELECT t.*, p.full_name, COALESCE(u.email, p.email) AS email
        FROM totals t JOIN public.profiles p ON p.id = t.volunteer_id
        JOIN auth.users u ON u.id = t.volunteer_id
        WHERE t.completed_sessions = (SELECT max(completed_sessions) FROM totals)
    LOOP
        INSERT INTO public.volunteer_monthly_awards (award_month, volunteer_id, completed_sessions)
        VALUES (v_award_month, v_recipient.volunteer_id, v_recipient.completed_sessions);
        PERFORM public.enqueue_email(
            'volunteer-of-the-month:' || v_award_month || ':' || v_recipient.volunteer_id,
            v_recipient.email,
            v_recipient.full_name,
            'Figtree FC Volunteer of the Month: ' || to_char(v_award_month, 'FMMonth YYYY'),
            '<p>Congratulations! You earned Figtree FC Volunteer of the Month for ' ||
              to_char(v_award_month, 'FMMonth YYYY') || ' with ' || v_recipient.completed_sessions ||
              CASE WHEN v_recipient.completed_sessions = 1 THEN ' completed session.' ELSE ' completed sessions.' END ||
              '</p><p>Thank you for giving your time to Figtree FC.</p>'
        );
        v_award_count := v_award_count + 1;
    END LOOP;
    RETURN v_award_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.my_volunteer_recognition(), public.list_monthly_volunteers(),
    public.award_volunteers_of_month(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_volunteer_recognition(), public.list_monthly_volunteers() TO authenticated;
GRANT EXECUTE ON FUNCTION public.award_volunteers_of_month(timestamptz) TO service_role;

SELECT cron.schedule('volunteer-of-the-month', '15 * * * *', 'SELECT public.award_volunteers_of_month()');
COMMIT;
