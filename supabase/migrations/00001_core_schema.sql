-- ============================================================================
-- Migration: 00001_core_schema.sql
-- Description: Core tables, enums, check constraints, indexes, and triggers
-- ============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PROFILES
-- Extends Supabase auth.users with club profile metadata
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'volunteer' CHECK (role IN ('volunteer', 'coordinator', 'admin')),
    phone TEXT,
    show_on_leaderboard BOOLEAN NOT NULL DEFAULT FALSE,
    email_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger to create public.profile on auth.users insert
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (
        id,
        full_name,
        email,
        role,
        show_on_leaderboard,
        email_notifications_enabled
    )
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        NEW.email,
        'volunteer', -- Strict enforcement: all registrations default to volunteer
        FALSE,       -- Opt-in leaderboard defaults to private
        TRUE
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. LOCATIONS (Venues, grounds, canteens)
CREATE TABLE IF NOT EXISTS public.locations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. SEASONS (Competition windows)
CREATE TABLE IF NOT EXISTS public.seasons (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL UNIQUE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'active', 'archived')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT season_dates_valid CHECK (end_date >= start_date)
);

-- 4. CATEGORIES (Standardized duty/job categories)
CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. RECURRING TEMPLATES (Weekly opportunity generation blueprints)
CREATE TABLE IF NOT EXISTS public.recurring_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title TEXT NOT NULL,
    description TEXT,
    type TEXT NOT NULL CHECK (type IN ('job', 'duty')),
    category TEXT NOT NULL,
    location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL,
    season_id UUID REFERENCES public.seasons(id) ON DELETE SET NULL,
    weekday INTEGER NOT NULL CHECK (weekday >= 0 AND weekday <= 6), -- 0=Sunday, 6=Saturday
    start_time TIME,
    end_time TIME,
    due_time TIME,
    estimated_minutes INTEGER,
    required_volunteers INTEGER NOT NULL DEFAULT 1 CHECK (required_volunteers >= 1),
    maximum_volunteers INTEGER NOT NULL CHECK (maximum_volunteers >= 1),
    valid_from DATE NOT NULL,
    valid_until DATE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT template_capacity_valid CHECK (maximum_volunteers >= required_volunteers),
    CONSTRAINT template_validity_valid CHECK (valid_until >= valid_from),
    CONSTRAINT template_duty_times CHECK (
        type != 'duty' OR (start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time)
    )
);

-- 6. OPPORTUNITIES (Jobs & Match-Day Duties)
CREATE TABLE IF NOT EXISTS public.opportunities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title TEXT NOT NULL,
    description TEXT,
    type TEXT NOT NULL CHECK (type IN ('job', 'duty')),
    category TEXT NOT NULL,
    location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL,
    season_id UUID REFERENCES public.seasons(id) ON DELETE SET NULL,
    required_volunteers INTEGER NOT NULL DEFAULT 1 CHECK (required_volunteers >= 1),
    maximum_volunteers INTEGER NOT NULL CHECK (maximum_volunteers >= 1),
    due_date TIMESTAMPTZ,
    start_time TIMESTAMPTZ,
    end_time TIMESTAMPTZ,
    estimated_minutes INTEGER,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'full', 'cancelled', 'completed')),
    cancellation_deadline TIMESTAMPTZ,
    enable_waitlist BOOLEAN NOT NULL DEFAULT FALSE,
    template_id UUID REFERENCES public.recurring_templates(id) ON DELETE SET NULL,
    template_date DATE,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT opportunity_capacity_valid CHECK (maximum_volunteers >= required_volunteers),
    CONSTRAINT opportunity_duty_times CHECK (
        type != 'duty' OR (start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time)
    ),
    CONSTRAINT opportunity_job_date CHECK (
        type != 'job' OR (due_date IS NOT NULL)
    ),
    -- Idempotent generation guarantee: one generated opportunity per template per date
    CONSTRAINT opportunity_template_unique_date UNIQUE(template_id, template_date)
);

-- 7. CLAIMS (Volunteer commitments to duties/jobs)
CREATE TABLE IF NOT EXISTS public.claims (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
    volunteer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'completed')),
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cancelled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Partial Unique Index: prevents duplicate active commitments by the same volunteer for the same opportunity
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_claim 
ON public.claims (opportunity_id, volunteer_id) 
WHERE status = 'active';

-- 8. VOLUNTEER INTERESTS (Self-declared preference tags, not verified credentials)
CREATE TABLE IF NOT EXISTS public.volunteer_interests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    volunteer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    interest TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_volunteer_interest UNIQUE(volunteer_id, interest)
);

-- 9. WAITLIST ENTRIES (FIFO queue for full opportunities)
CREATE TABLE IF NOT EXISTS public.waitlist_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
    volunteer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (position >= 1),
    status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'offered', 'accepted', 'expired', 'declined')),
    offered_at TIMESTAMPTZ,
    offer_expires_at TIMESTAMPTZ,
    responded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_volunteer_opportunity_waitlist UNIQUE(opportunity_id, volunteer_id)
);

CREATE INDEX IF NOT EXISTS idx_waitlist_queue 
ON public.waitlist_entries (opportunity_id, position) 
WHERE status = 'waiting';

-- 10. EMAIL OUTBOX (Transactional notifications with idempotency and retry)
CREATE TABLE IF NOT EXISTS public.email_outbox (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    idempotency_key TEXT NOT NULL UNIQUE,
    to_email TEXT NOT NULL,
    to_name TEXT,
    subject TEXT NOT NULL,
    body_html TEXT NOT NULL,
    body_text TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'dead_letter')),
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    last_attempt_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_outbox_pending 
ON public.email_outbox (status, attempts) 
WHERE status IN ('pending', 'failed');

-- 11. INDEXES FOR OPERATIONAL PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_opportunities_status_start ON public.opportunities (status, start_time);
CREATE INDEX IF NOT EXISTS idx_opportunities_type_category ON public.opportunities (type, category);
CREATE INDEX IF NOT EXISTS idx_opportunities_location ON public.opportunities (location_id);
CREATE INDEX IF NOT EXISTS idx_claims_opportunity_status ON public.claims (opportunity_id, status);
CREATE INDEX IF NOT EXISTS idx_claims_volunteer_status ON public.claims (volunteer_id, status);
CREATE INDEX IF NOT EXISTS idx_volunteer_interests_lookup ON public.volunteer_interests (interest);
