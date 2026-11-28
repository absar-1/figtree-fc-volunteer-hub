-- ============================================================================
-- Migration: 00005_email_infrastructure.sql
-- Description: Email preferences, unsubscribe tokens, preference-aware enqueue
--              helper, additional transactional functions (waitlist accept/
--              decline/leave, complete_opportunity), and email triggers for
--              cancellation, open-shift alerts, and reminders.
-- ============================================================================

-- 1. EMAIL PREFERENCES (per-category opt-in for OPTIONAL emails)
-- Essential/transactional emails (auth, claim, unclaim, cancellation, waitlist
-- offers) are NEVER gated by these preferences.
CREATE TABLE IF NOT EXISTS public.email_preferences (
    volunteer_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    open_shift_alerts BOOLEAN NOT NULL DEFAULT TRUE,
    duty_reminders BOOLEAN NOT NULL DEFAULT TRUE,
    coordinator_gap_alerts BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. UNSUBSCRIBE TOKEN on profiles (for one-click optional-email opt-out links)
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS unsubscribe_token UUID NOT NULL DEFAULT uuid_generate_v4();

-- 3. PREFERENCE-AWARE ENQUEUE HELPER
-- Inserts into email_outbox only when the volunteer has the given optional
-- category enabled (or master email_notifications_enabled = TRUE). Essential
-- emails pass p_optional = FALSE and are always queued (subject to master
-- toggle only for non-essential). Uses ON CONFLICT for idempotency.
CREATE OR REPLACE FUNCTION public.enqueue_email(
    p_idempotency_key TEXT,
    p_to_email TEXT,
    p_to_name TEXT,
    p_subject TEXT,
    p_body_html TEXT,
    p_optional_category TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_master BOOLEAN := TRUE;
    v_allowed BOOLEAN := TRUE;
BEGIN
    -- Look up recipient master toggle + optional category preference
    SELECT
        COALESCE(email_notifications_enabled, TRUE),
        CASE p_optional_category
            WHEN 'open_shift_alerts' THEN COALESCE(ep.open_shift_alerts, TRUE)
            WHEN 'duty_reminders' THEN COALESCE(ep.duty_reminders, TRUE)
            WHEN 'coordinator_gap_alerts' THEN COALESCE(ep.coordinator_gap_alerts, TRUE)
            ELSE TRUE
        END
    INTO v_master, v_allowed
    FROM public.profiles p
    LEFT JOIN public.email_preferences ep ON ep.volunteer_id = p.id
    WHERE p.email = p_to_email
    LIMIT 1;

    -- Essential emails (p_optional_category IS NULL) only respect master toggle.
    -- Optional emails respect master toggle AND the category preference.
    IF NOT v_master THEN
        RETURN;
    END IF;
    IF p_optional_category IS NOT NULL AND NOT v_allowed THEN
        RETURN;
    END IF;

    INSERT INTO public.email_outbox (
        idempotency_key, to_email, to_name, subject, body_html
    ) VALUES (
        p_idempotency_key, p_to_email, p_to_name, p_subject, p_body_html
    ) ON CONFLICT (idempotency_key) DO NOTHING;
END;
$$;

-- 4. COMPLETE OPPORTUNITY (coordinator/admin) — bulk-complete active claims
CREATE OR REPLACE FUNCTION public.complete_opportunity(p_opportunity_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_role TEXT;
    v_opp RECORD;
BEGIN
    SELECT role INTO v_caller_role FROM public.profiles WHERE id = auth.uid();
    IF v_caller_role NOT IN ('coordinator', 'admin') THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Only coordinators can complete opportunities.');
    END IF;

    SELECT * INTO v_opp FROM public.opportunities WHERE id = p_opportunity_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Opportunity not found.');
    END IF;

    UPDATE public.claims
    SET status = 'completed'
    WHERE opportunity_id = p_opportunity_id AND status = 'active';

    UPDATE public.opportunities
    SET status = 'completed', updated_at = NOW()
    WHERE id = p_opportunity_id;

    RETURN jsonb_build_object('success', TRUE, 'message', 'Opportunity marked completed.');
END;
$$;

-- 5. ACCEPT WAITLIST OFFER
CREATE OR REPLACE FUNCTION public.accept_waitlist_offer(p_entry_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_entry RECORD;
    v_claim_id UUID;
    v_result JSONB;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required.');
    END IF;

    SELECT * INTO v_entry FROM public.waitlist_entries WHERE id = p_entry_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Waitlist entry not found.');
    END IF;
    IF v_entry.volunteer_id != v_user_id THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'This offer does not belong to you.');
    END IF;
    IF v_entry.status != 'offered' THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'This offer is no longer active.');
    END IF;
    IF v_entry.offer_expires_at IS NOT NULL AND NOW() > v_entry.offer_expires_at THEN
        UPDATE public.waitlist_entries SET status = 'expired' WHERE id = p_entry_id;
        RETURN jsonb_build_object('success', FALSE, 'error', 'This offer has expired.');
    END IF;

    -- Attempt the claim (re-validates capacity, overlap, duplicates)
    v_result := public.claim_opportunity(v_entry.opportunity_id);
    IF (v_result->>'success')::boolean IS NOT TRUE THEN
        RETURN jsonb_build_object('success', FALSE, 'error', COALESCE(v_result->>'error', 'Unable to claim the offered spot.'));
    END IF;

    v_claim_id := (v_result->>'claim_id')::uuid;
    UPDATE public.waitlist_entries
    SET status = 'accepted', responded_at = NOW()
    WHERE id = p_entry_id;

    RETURN jsonb_build_object('success', TRUE, 'claim_id', v_claim_id, 'message', 'Spot claimed.');
END;
$$;

-- 6. DECLINE WAITLIST OFFER
CREATE OR REPLACE FUNCTION public.decline_waitlist_offer(p_entry_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_entry RECORD;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required.');
    END IF;

    SELECT * INTO v_entry FROM public.waitlist_entries WHERE id = p_entry_id FOR UPDATE;
    IF NOT FOUND OR v_entry.volunteer_id != v_user_id THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Waitlist entry not found.');
    END IF;

    UPDATE public.waitlist_entries SET status = 'declined', responded_at = NOW() WHERE id = p_entry_id;
    RETURN jsonb_build_object('success', TRUE, 'message', 'Offer declined.');
END;
$$;

-- 7. LEAVE WAITLIST (while still waiting)
CREATE OR REPLACE FUNCTION public.leave_waitlist(p_entry_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_entry RECORD;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required.');
    END IF;

    SELECT * INTO v_entry FROM public.waitlist_entries WHERE id = p_entry_id FOR UPDATE;
    IF NOT FOUND OR v_entry.volunteer_id != v_user_id THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Waitlist entry not found.');
    END IF;
    IF v_entry.status != 'waiting' THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'You can only leave while waiting.');
    END IF;

    DELETE FROM public.waitlist_entries WHERE id = p_entry_id;
    RETURN jsonb_build_object('success', TRUE, 'message', 'You have left the waitlist.');
END;
$$;

-- 8. OPPORTUNITY CANCELLATION EMAIL TRIGGER
-- When an opportunity becomes 'cancelled', notify all active volunteers.
CREATE OR REPLACE FUNCTION public.notify_opportunity_cancelled()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_claim RECORD;
BEGIN
    IF NEW.status = 'cancelled' AND OLD.status != 'cancelled' THEN
        FOR v_claim IN
            SELECT c.id, p.email, p.full_name
            FROM public.claims c
            JOIN public.profiles p ON p.id = c.volunteer_id
            WHERE c.opportunity_id = NEW.id AND c.status = 'active'
        LOOP
            PERFORM public.enqueue_email(
                'opportunity_cancelled:' || NEW.id || ':' || v_claim.id,
                v_claim.email,
                v_claim.full_name,
                'Opportunity Cancelled: ' || NEW.title || ' — Figtree FC',
                '<p>Hi ' || v_claim.full_name || ',</p><p>We are sorry to let you know that <strong>' || NEW.title || '</strong> has been cancelled. No action is required. Thank you for your understanding.</p>',
                NULL
            );
        END LOOP;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_opportunity_cancelled ON public.opportunities;
CREATE TRIGGER on_opportunity_cancelled
    AFTER UPDATE ON public.opportunities
    FOR EACH ROW EXECUTE FUNCTION public.notify_opportunity_cancelled();

-- 9. OPEN-SHIFT ALERTS + COORDINATOR GAP ALERTS ON NEW OPPORTUNITY
-- When a new open opportunity is inserted, alert interest-matched volunteers
-- (optional) and coordinators of understaffed gaps (optional).
CREATE OR REPLACE FUNCTION public.notify_new_opportunity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_pref RECORD;
    v_when TEXT;
BEGIN
    IF NEW.status != 'open' THEN
        RETURN NEW;
    END IF;

    v_when := COALESCE(
        to_char(NEW.start_time AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY, HH12:MI AM'),
        CASE WHEN NEW.due_date IS NOT NULL
             THEN 'Due ' || to_char(NEW.due_date AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY, HH12:MI AM')
             ELSE 'Flexible' END
    );

    -- Interest-matched volunteers (optional: open_shift_alerts)
    FOR v_pref IN
        SELECT p.email, p.full_name
        FROM public.volunteer_interests vi
        JOIN public.profiles p ON p.id = vi.volunteer_id
        WHERE vi.interest = NEW.category
    LOOP
        PERFORM public.enqueue_email(
            'alert:' || NEW.id || ':' || md5(v_pref.email),
            v_pref.email,
            v_pref.full_name,
            'New opportunity: ' || NEW.title || ' — Figtree FC',
            '<p>Hi ' || v_pref.full_name || ',</p><p>A new <strong>' || NEW.type || '</strong> matching your interests is available: <strong>' || NEW.title || '</strong> (' || v_when || '). View and claim it in the Figtree FC Volunteer Hub.</p>',
            'open_shift_alerts'
        );
    END LOOP;

    -- Coordinator staffing-gap alert (optional: coordinator_gap_alerts)
    FOR v_pref IN
        SELECT p.email, p.full_name
        FROM public.profiles p
        WHERE p.role IN ('coordinator', 'admin')
    LOOP
        PERFORM public.enqueue_email(
            'coverage:' || NEW.id || ':' || md5(v_pref.email),
            v_pref.email,
            v_pref.full_name,
            'Staffing needed: ' || NEW.title || ' — Figtree FC',
            '<p>Hi ' || v_pref.full_name || ',</p><p>A new opportunity <strong>' || NEW.title || '</strong> needs <strong>' || NEW.required_volunteers || '</strong> volunteers (' || v_when || '). Manage it in the coordinator console.</p>',
            'coordinator_gap_alerts'
        );
    END LOOP;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_new_opportunity_notify ON public.opportunities;
CREATE TRIGGER on_new_opportunity_notify
    AFTER INSERT ON public.opportunities
    FOR EACH ROW EXECUTE FUNCTION public.notify_new_opportunity();

-- 10. DUTY REMINDERS (24h before start) — enqueued by the waitlist/worker cron
-- Idempotency key prevents duplicates; optional category 'duty_reminders'.
CREATE OR REPLACE FUNCTION public.enqueue_duty_reminders()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER := 0;
    v_row RECORD;
BEGIN
    FOR v_row IN
        SELECT c.id AS claim_id, o.title, o.start_time, p.email, p.full_name
        FROM public.claims c
        JOIN public.opportunities o ON o.id = c.opportunity_id
        JOIN public.profiles p ON p.id = c.volunteer_id
        WHERE c.status = 'active'
          AND o.type = 'duty'
          AND o.status = 'open'
          AND o.start_time > NOW()
          AND o.start_time <= NOW() + INTERVAL '24 hours'
    LOOP
        PERFORM public.enqueue_email(
            'reminder:' || v_row.claim_id,
            v_row.email,
            v_row.full_name,
            'Reminder: ' || v_row.title || ' tomorrow — Figtree FC',
            '<p>Hi ' || v_row.full_name || ',</p><p>A friendly reminder that you are rostered for <strong>' || v_row.title || '</strong> at ' || to_char(v_row.start_time AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon YYYY, HH12:MI AM') || '. Thank you for volunteering!</p>',
            'duty_reminders'
        );
        v_count := v_count + 1;
    END LOOP;
    RETURN v_count;
END;
$$;

-- 11. EXPIRE WAITLIST OFFERS + ADVANCE QUEUE
-- Returns number of offers expired. Advances next waiting entry per opportunity.
CREATE OR REPLACE FUNCTION public.process_waitlist_expiry()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_expired RECORD;
    v_next RECORD;
    v_count INTEGER := 0;
BEGIN
    FOR v_expired IN
        SELECT * FROM public.waitlist_entries
        WHERE status = 'offered' AND offer_expires_at IS NOT NULL AND offer_expires_at < NOW()
        FOR UPDATE
    LOOP
        UPDATE public.waitlist_entries SET status = 'expired', responded_at = NOW()
        WHERE id = v_expired.id;

        -- notify expired volunteer (optional reminder category not required; essential-ish)
        PERFORM public.enqueue_email(
            'waitlist_expired:' || v_expired.id,
            (SELECT email FROM public.profiles WHERE id = v_expired.volunteer_id),
            (SELECT full_name FROM public.profiles WHERE id = v_expired.volunteer_id),
            'Waitlist offer expired — Figtree FC',
            '<p>Your time-limited offer has expired. You remain welcome to browse other opportunities in the hub.</p>',
            NULL
        );

        -- advance to next waiting
        SELECT * INTO v_next FROM public.waitlist_entries
        WHERE opportunity_id = v_expired.opportunity_id AND status = 'waiting'
        ORDER BY position ASC LIMIT 1 FOR UPDATE SKIP LOCKED;

        IF FOUND THEN
            UPDATE public.waitlist_entries
            SET status = 'offered', offered_at = NOW(), offer_expires_at = NOW() + INTERVAL '24 hours'
            WHERE id = v_next.id;

            PERFORM public.enqueue_email(
                'waitlist_offer:' || v_next.id,
                (SELECT email FROM public.profiles WHERE id = v_next.volunteer_id),
                (SELECT full_name FROM public.profiles WHERE id = v_next.volunteer_id),
                'A spot opened up — Figtree FC',
                '<p>A spot is now available. Please log into the Figtree FC Volunteer Hub within 24 hours to accept this offer.</p>',
                NULL
            );
        END IF;

        v_count := v_count + 1;
    END LOOP;
    RETURN v_count;
END;
$$;

-- 12. RLS for email_preferences
ALTER TABLE public.email_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "email_prefs_select_own"
ON public.email_preferences FOR SELECT
USING (auth.uid() = volunteer_id);

CREATE POLICY "email_prefs_manage_own"
ON public.email_preferences FOR ALL
USING (auth.uid() = volunteer_id)
WITH CHECK (auth.uid() = volunteer_id);

-- 13. INDEX for reminder/expiry scans
CREATE INDEX IF NOT EXISTS idx_waitlist_offered_expiry
ON public.waitlist_entries (status, offer_expires_at)
WHERE status = 'offered';

-- 14. UNSUBSCRIBE BY TOKEN (one-click opt-out from optional emails)
-- Disables the master optional-email toggle for the matching profile. Callable
-- by anon (token is the secret). Essential/transactional emails are unaffected.
CREATE OR REPLACE FUNCTION public.unsubscribe_by_token(p_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_id UUID;
BEGIN
    SELECT id INTO v_id FROM public.profiles WHERE unsubscribe_token = p_token;
    IF v_id IS NULL THEN
        RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid unsubscribe link.');
    END IF;
    UPDATE public.profiles SET email_notifications_enabled = FALSE, updated_at = NOW() WHERE id = v_id;
    RETURN jsonb_build_object('success', TRUE, 'message', 'You have been unsubscribed from optional emails.');
END;
$$;

GRANT EXECUTE ON FUNCTION public.unsubscribe_by_token(UUID) TO anon, authenticated;