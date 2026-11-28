-- ============================================================================
-- Migration: 00004_rls_policies.sql
-- Description: Complete Row Level Security policies enforcing role isolation
-- ============================================================================

-- Enable RLS on all user-facing tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_interests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waitlist_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_outbox ENABLE ROW LEVEL SECURITY;

-- Helper functions for RLS checks
CREATE OR REPLACE FUNCTION public.is_coordinator_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role IN ('coordinator', 'admin')
    );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin'
    );
$$;

-- 1. PROFILES POLICIES
-- Users can read their own profile
CREATE POLICY "profiles_select_own"
ON public.profiles FOR SELECT
USING (
    auth.uid() = id OR public.is_coordinator_or_admin()
);

-- Users can update their own profile fields, but NEVER change their own role!
CREATE POLICY "profiles_update_own"
ON public.profiles FOR UPDATE
USING (auth.uid() = id)
WITH CHECK (
    auth.uid() = id AND
    -- Prevent self-elevation: existing role must match updated role unless caller is admin
    (role = (SELECT role FROM public.profiles WHERE id = auth.uid()) OR public.is_admin())
);

-- 2. OPPORTUNITIES POLICIES
-- Any authenticated user can browse opportunities
CREATE POLICY "opportunities_select"
ON public.opportunities FOR SELECT
USING (auth.role() = 'authenticated');

-- Only coordinators and admins can create/update opportunities
CREATE POLICY "opportunities_coordinator_insert"
ON public.opportunities FOR INSERT
WITH CHECK (public.is_coordinator_or_admin());

CREATE POLICY "opportunities_coordinator_update"
ON public.opportunities FOR UPDATE
USING (public.is_coordinator_or_admin());

-- 3. CLAIMS POLICIES
-- Volunteers can view their own claims; coordinators can view all roster claims
CREATE POLICY "claims_select"
ON public.claims FOR SELECT
USING (
    auth.uid() = volunteer_id OR public.is_coordinator_or_admin()
);

-- Direct client inserts/updates are restricted to ensure claims go through claim_opportunity()
CREATE POLICY "claims_coordinator_manage"
ON public.claims FOR ALL
USING (public.is_coordinator_or_admin());

-- 4. VOLUNTEER INTERESTS POLICIES
-- Volunteers manage their own interest tags; coordinators have read access for roster matching
CREATE POLICY "interests_select"
ON public.volunteer_interests FOR SELECT
USING (
    auth.uid() = volunteer_id OR public.is_coordinator_or_admin()
);

CREATE POLICY "interests_manage_own"
ON public.volunteer_interests FOR ALL
USING (auth.uid() = volunteer_id)
WITH CHECK (auth.uid() = volunteer_id);

-- 5. WAITLIST POLICIES
CREATE POLICY "waitlist_select"
ON public.waitlist_entries FOR SELECT
USING (
    auth.uid() = volunteer_id OR public.is_coordinator_or_admin()
);

CREATE POLICY "waitlist_coordinator_manage"
ON public.waitlist_entries FOR ALL
USING (public.is_coordinator_or_admin());

-- 6. CLUB CONFIGURATION (Locations, Seasons, Categories, Templates)
CREATE POLICY "locations_select" ON public.locations FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "locations_admin_manage" ON public.locations FOR ALL USING (public.is_admin());

CREATE POLICY "seasons_select" ON public.seasons FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "seasons_admin_manage" ON public.seasons FOR ALL USING (public.is_admin());

CREATE POLICY "categories_select" ON public.categories FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "categories_admin_manage" ON public.categories FOR ALL USING (public.is_admin());

CREATE POLICY "templates_select" ON public.recurring_templates FOR SELECT USING (public.is_coordinator_or_admin());
CREATE POLICY "templates_coordinator_manage" ON public.recurring_templates FOR ALL USING (public.is_coordinator_or_admin());

-- 7. EMAIL OUTBOX POLICIES
-- Block browser access to email outbox; only accessible server-side via service_role
CREATE POLICY "outbox_service_role_only"
ON public.email_outbox FOR ALL
USING (auth.jwt()->>'role' = 'service_role');
