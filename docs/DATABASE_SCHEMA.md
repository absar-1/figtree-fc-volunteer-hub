# Database schema

## Current schema at a glance

The [ordered SQL migrations](../supabase/migrations) are authoritative through `00022`. The database uses timestamps for deadlines and stores separate records for a booking, an approval decision and volunteer attendance.

| Data | Purpose |
| --- | --- |
| `profiles`, `locations`, `seasons`, `categories` | User roles and club settings. |
| `opportunities`, `recurring_templates`, `claims`, `waitlist_entries` | Published needs, schedule generation, bookings and waitlist offers. Flexible coverage groups hourly opportunity rows. |
| `skill_badges`, `volunteer_training_badges`, `volunteer_requests` | Skill catalogue, earned skills and applications. `duty_eligibility` exposes approved eligibility records. |
| `recognition_sessions`, `volunteer_monthly_awards` | Session credit and monthly recognition. |
| `email_outbox`, `email_preferences`, `staff_role_audit` | Pending mail, notification preferences and a record of role changes. |

`claim_for_volunteer` applies booking rules, `review_volunteer_request` books approved restricted applicants, and `complete_opportunity` checks the end or due time. Each runs under database role or access checks. The former leaderboard and Team Priority are retired.

## Original schema reference

The detailed reference below documents earlier schema phases. Consult the migrations for the exact current definitions and grants.

## 1. Design principles

-   Use PostgreSQL UUID primary keys.
-   Add `created_at` and `updated_at` where appropriate.
-   Use foreign keys and database constraints.
-   Store timestamps consistently; display them in the club's configured
    local timezone.
-   Keep volunteer data minimal.
-   Enable Row Level Security on user-facing tables.
-   Use migrations as the source of truth.
-   Do not store sensitive qualification or identity documents.

## 2. Core tables

### profiles

Extends the authenticated Supabase user. -
`id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` -
`full_name TEXT NOT NULL` - `email TEXT` -
`role TEXT NOT NULL DEFAULT 'volunteer'` --- allowed values:
`volunteer`, `coordinator`, `admin` - `created_at TIMESTAMPTZ` -
`updated_at TIMESTAMPTZ`

A public user must never be able to set their own role to
coordinator/admin.

### locations

-   `id UUID PRIMARY KEY`
-   `name TEXT NOT NULL`
-   `description TEXT`
-   `is_active BOOLEAN NOT NULL DEFAULT TRUE`
-   `created_at TIMESTAMPTZ`
-   `updated_at TIMESTAMPTZ`

### seasons

-   `id UUID PRIMARY KEY`
-   `name TEXT NOT NULL`
-   `start_date DATE NOT NULL`
-   `end_date DATE NOT NULL`
-   `status TEXT NOT NULL` --- e.g. `upcoming`, `active`, `archived`
-   `created_at TIMESTAMPTZ`
-   `updated_at TIMESTAMPTZ`

Add a check that `end_date >= start_date`.

### opportunities

One table supports both Jobs and Duties, with type-specific fields. -
`id UUID PRIMARY KEY` - `title TEXT NOT NULL` - `description TEXT` -
`type TEXT NOT NULL` --- `job` or `duty` - `category TEXT NOT NULL` -
`location_id UUID REFERENCES locations(id)` -
`season_id UUID REFERENCES seasons(id)` -
`required_volunteers INTEGER NOT NULL DEFAULT 1` -
`maximum_volunteers INTEGER NOT NULL` - `due_date TIMESTAMPTZ NULL` ---
primarily for Jobs - `start_time TIMESTAMPTZ NULL` --- required for
Duties - `end_time TIMESTAMPTZ NULL` --- required for Duties -
`estimated_minutes INTEGER NULL` --- useful for Jobs -
`status TEXT NOT NULL DEFAULT 'open'` --- `open`, `full`, `cancelled`,
`completed` - `cancellation_deadline TIMESTAMPTZ NULL` -
`created_by UUID REFERENCES profiles(id)` - `created_at TIMESTAMPTZ` -
`updated_at TIMESTAMPTZ`

Validation: - `required_volunteers >= 1` -
`maximum_volunteers >= required_volunteers` - For Duties: start and end
must exist and end must be after start. - For Jobs: due date must exist;
start/end may be null. - Do not derive a Duty's date from the browser's
locale.

### claims

Represents a volunteer's commitment to an opportunity. -
`id UUID PRIMARY KEY` -
`opportunity_id UUID NOT NULL REFERENCES opportunities(id)` -
`volunteer_id UUID NOT NULL REFERENCES profiles(id)` -
`status TEXT NOT NULL DEFAULT 'active'` --- `active`, `cancelled`,
`completed` - `claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()` -
`cancelled_at TIMESTAMPTZ NULL` - `created_at TIMESTAMPTZ`

Use a partial unique index to prevent more than one active claim for the
same volunteer and opportunity. Cancelled claims may remain for history.

### volunteer_interests

Stores preferences only; it does not prove competence. -
`id UUID PRIMARY KEY` -
`volunteer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE` -
`interest TEXT NOT NULL` - `created_at TIMESTAMPTZ`

Suggested interests: Marshalling, Canteen Assistance, Ground
Preparation, Equipment Setup, Event Support, General Volunteering.

Add a unique constraint on `(volunteer_id, interest)`.

### recurring_templates

-   `id UUID PRIMARY KEY`
-   `title TEXT NOT NULL`
-   `description TEXT`
-   `type TEXT NOT NULL`
-   `category TEXT NOT NULL`
-   `location_id UUID REFERENCES locations(id)`
-   `season_id UUID REFERENCES seasons(id)`
-   `weekday INTEGER NOT NULL` --- define 0--6 consistently
-   `start_time TIME NULL`
-   `end_time TIME NULL`
-   `due_time TIME NULL`
-   `required_volunteers INTEGER NOT NULL`
-   `maximum_volunteers INTEGER NOT NULL`
-   `valid_from DATE NOT NULL`
-   `valid_until DATE NOT NULL`
-   `is_active BOOLEAN NOT NULL DEFAULT TRUE`
-   `created_by UUID REFERENCES profiles(id)`
-   `created_at TIMESTAMPTZ`
-   `updated_at TIMESTAMPTZ`

Add type-specific validation similar to opportunities.

### opportunity_requirements (optional)

Use only if structured coordinator-managed restrictions are needed. -
`id UUID PRIMARY KEY` -
`opportunity_id UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE` -
`requirement_text TEXT NOT NULL` -
`is_restricted BOOLEAN NOT NULL DEFAULT FALSE`

This table is descriptive and coordinator-managed. It is not a volunteer
badge or qualification-verification system. Eligibility for restricted
duties must be confirmed manually by an authorised coordinator.

## 3. Relationships

-   `profiles` 1-to-many `claims`
-   `opportunities` 1-to-many `claims`
-   `locations` 1-to-many `opportunities`
-   `seasons` 1-to-many `opportunities`
-   `locations` 1-to-many `recurring_templates`
-   `seasons` 1-to-many `recurring_templates`
-   `profiles` 1-to-many `volunteer_interests`
-   `opportunities` 1-to-many `opportunity_requirements`

## 4. Derived roster values

Do not store a manually editable `filled_count` as the source of truth.
Calculate active claims: -
`filled_count = count(claims where status = 'active')` -
`remaining_places = maximum_volunteers - filled_count` - Understaffed
when `filled_count < required_volunteers`. - Full when
`filled_count >= maximum_volunteers`.

If a cached count is introduced for performance, keep it transactionally
consistent and document it.

## 5. Row Level Security outline

Implement and test actual policies; this section is a design
requirement, not a substitute for SQL migrations.

### profiles

-   Authenticated users can read/update permitted fields of their own
    profile.
-   Coordinators may read the minimum volunteer profile fields needed to
    manage rosters.
-   Only admins or trusted server-side operations can assign elevated
    roles.
-   Users cannot update their own role.

### opportunities

-   Authenticated users can read published/open opportunities and
    appropriate public status information.
-   Coordinators/admins can create and manage opportunities.
-   Restrict sensitive administrative operations.

### claims

-   Volunteers can read their own claims and create/cancel their own
    claims only through validated operations.
-   Coordinators can read claims for opportunities they manage.
-   Do not allow arbitrary volunteer IDs to be supplied to claim another
    person's place.

### locations, seasons and templates

-   Authenticated users can read active configuration needed by the
    portal.
-   Only authorised coordinators/admins can modify configuration,
    according to the chosen role policy.

### volunteer_interests

-   Volunteers can manage their own interests.
-   Coordinators can read interests only where useful for volunteer
    coordination.

## 6. Transactional operations

Implement secure database functions (or equivalent server-side
transactions) for: - Claiming an opportunity. - Unclaiming an
opportunity. - Generating recurring instances.

Claim operation must lock or otherwise safely serialize access to the
opportunity row, then validate status, capacity, duplicate claim, time
conflict and any restricted eligibility rule before inserting an active
claim. This prevents two users claiming the last place concurrently.

## 7. Indexes

Consider indexes on: - `opportunities(status, start_time)` -
`opportunities(type, category)` - `opportunities(location_id)` -
`claims(opportunity_id, status)` - `claims(volunteer_id, status)` -
`recurring_templates(season_id, is_active)`

Add indexes based on actual query patterns, not speculatively.

## 8. Privacy and retention

-   Do not collect date of birth, home address, medical data, police
    checks or identity documents for the MVP.
-   Use fictional seed data.
-   Provide a documented process for exporting and deleting volunteer
    data when requested by the club.
-   Restrict roster exports to authorised coordinators.

## 9. Phase 6 — Differentiating features (migration 00006)

### New / changed database objects
- `coverage_heatmap` (view): aggregated per (duty_date, hour_slot, category,
  location, season). Columns: `required_count`, `staffing_count`,
  `remaining_gap`, `is_upcoming`. Counts only — never exposes volunteer
  personal details. Backs the coordinator heatmap.
- `broadcast_vacancy(opportunity_id)` (function): enqueues open-shift alert
  emails to interest-matched volunteers (preference `open_shift_alerts`,
  deduped per opportunity+volunteer via idempotency key). Does NOT reserve the
  place — the normal atomic `claim_opportunity` decides who gets it.
- `notify_new_opportunity` (trigger, replaced): now includes a "View & Claim"
  deep link in alert emails.
- `preview_template_generation(template_id, start, end)` (function): returns the
  dated instances that WOULD be generated (with `already_exists` flags) without
  writing. Respects weekday, validity window and Australia/Sydney timezone.
- `advance_waitlist(opportunity_id)` (function): FIFO walk that offers the spot
  to the next ELIGIBLE waiting volunteer (skips Duty conflicts / existing
  claims); if none remain, calls `broadcast_vacancy`.
- `decline_waitlist_offer` / `process_waitlist_expiry` (replaced): now call
  `advance_waitlist` so a declined/expired offer flows to the next volunteer or
  broadcasts the vacancy.

### Idempotency & capacity guarantees (unchanged, relied upon)
- `opportunities(template_id, template_date)` UNIQUE constraint makes template
  generation idempotent; re-running never duplicates.
- `claim_opportunity` row-locks the opportunity and re-validates capacity,
  duplicate claim and Duty overlap, preventing overbooking when offers convert
  to claims.

### Leaderboard
- `leaderboard_view` (existing): opt-in (`profiles.show_on_leaderboard` default
  FALSE), completed claims only, display name only. Ties are presented as a
  shared tier (no ordinal ranking) in the UI.
