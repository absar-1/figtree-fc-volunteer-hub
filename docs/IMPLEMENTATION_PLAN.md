# Implementation Plan — Figtree FC Volunteer Hub

## Document status

| Field           | Value                     |
| --------------- | ------------------------- |
| Version         | 0.1 (Phase 0 draft)      |
| Author          | Lead Architect / AI Agent |
| Status          | Awaiting owner approval   |
| Last updated    | 2026-11-28                |

> [!IMPORTANT]
> This plan is the output of Phase 0. No application code will be written until the project owner approves the plan or requests changes. Sections marked **Decision required** need explicit confirmation.

---

## 1. Application architecture

### 1.1 High-level overview

```
┌──────────────────────────────────────────────────────────┐
│                     Browser (SPA)                        │
│  React + TypeScript + Vite                               │
│  Tailwind CSS + shadcn/ui + Lucide                       │
│  React Router (role-aware routing)                       │
├──────────────────────────────────────────────────────────┤
│            Supabase JS Client (anon key only)            │
├──────────┬──────────────┬────────────────────────────────┤
│ Supabase │  Supabase    │  Supabase Edge Functions       │
│ Auth     │  PostgreSQL  │  (server-side trusted tasks)   │
│ (email   │  + RLS       │  • Email outbox processor      │
│  magic   │  + DB funcs  │  • Recurring-template gen      │
│  link)   │              │  • Open-shift alert dispatch    │
│          │              │  • Waitlist offer processor     │
└──────────┴──────────────┴────────────────────────────────┘
```

### 1.2 Architectural decisions

| Decision | Rationale |
| --- | --- |
| Single PostgreSQL table `opportunities` for both Jobs and Duties | Documented in DATABASE_SCHEMA.md; avoids polymorphic joins while check constraints enforce type-specific fields. |
| Database functions for claim/unclaim/waitlist | Atomicity, row-level locking, and RLS bypass only inside trusted functions. |
| Supabase Edge Functions for email, recurring generation, waitlist offers | These require the service-role key and must never run in the browser. |
| Email-only notifications (no SMS, no push, no in-app centre) | Per the user's notification policy. All alerts, confirmations, reminders, open-shift offers, and waitlist offers are delivered via email. |
| Email outbox pattern with idempotency keys | Guarantees at-most-once delivery and survives transient SMTP failures. |
| `status` column on `opportunities` is `open` or `cancelled`; `full` and `understaffed` are derived views | Prevents status drift; `completed` is set explicitly by coordinator. |
| Interest-based suggestions are a soft-match UI filter, not an access control | Interests are preferences, never gatekeepers. |
| Leaderboard is opt-in via `profiles.show_on_leaderboard` | Volunteers hidden by default; must explicitly opt in. |
| Coverage heatmap is a coordinator-only read view | Computed from opportunity/claim aggregates; no new tables needed. |
| FIFO waitlist is a new `waitlist_entries` table with position ordering | Time-limited email offers driven by an Edge Function cron. |

### 1.3 Conflict resolution log

The existing documentation contains the following conflicts and ambiguities. Each is resolved below.

| # | Conflict | Resolution |
| --- | --- | --- |
| C-1 | `REQUIREMENTS.md` FR-14 says "Clear in-app success/error feedback … Email confirmation may be added if reliable email delivery is configured" and treats email as optional. The user's task instructions say **all system notifications must be delivered through email** and explicitly excludes an in-app notification centre. | **Resolution:** Adopt the user's instruction as authoritative. All persistent notifications (confirmations, reminders, open-shift alerts, waitlist offers) are delivered by email. Transient in-app toasts for immediate action feedback (claim success/failure) remain because they are UX feedback, not a notification system. No in-app notification centre or bell icon will be built. |
| C-2 | `PROJECT_OVERVIEW.md` §6 says "Do not build … complex gamification, points, leaderboards or social feeds." The user's task instructions require "an opt-in, non-competitive volunteer recognition leaderboard." | **Resolution:** The overview exclusion targets competitive gamification with points and social feeds. The required leaderboard is explicitly non-competitive, opt-in, and limited to completed-shift counts. It is a simple recognition list, not a gamification system. We build it as specified. |
| C-3 | `REQUIREMENTS.md` FR-14 says "Do not make core functionality dependent on an unconfigured third-party email service." The user requires email as the sole notification channel. | **Resolution:** Core volunteer workflows (claim, unclaim, browse) remain fully functional without email delivery. Email notifications enhance the experience but their failure does not block claiming. If SMTP is unconfigured, the outbox accumulates and a warning is shown on the admin settings page. |
| C-4 | The database schema does not include tables for: waitlist, email outbox, leaderboard opt-in, or the six differentiating features. | **Resolution:** We extend the schema with the necessary tables (see §3). The existing documented tables are preserved. |

---

## 2. Frontend and backend structure

### 2.1 Frontend source structure

```text
src/
├── app/
│   ├── routes/
│   │   ├── volunteer/           # Volunteer-facing pages
│   │   ├── coordinator/         # Coordinator-facing pages
│   │   ├── admin/               # Admin-facing pages
│   │   └── auth/                # Sign-in, callback, error
│   └── providers/
│       ├── AuthProvider.tsx
│       ├── ThemeProvider.tsx
│       └── QueryProvider.tsx
├── components/
│   ├── ui/                      # shadcn/ui primitives (Button, Dialog, etc.)
│   ├── layout/
│   │   ├── VolunteerShell.tsx   # Top bar + bottom nav
│   │   ├── CoordinatorShell.tsx # Sidebar + top bar
│   │   └── AdminShell.tsx       # Sidebar (extends coordinator)
│   ├── opportunities/
│   │   ├── OpportunityCard.tsx
│   │   ├── OpportunityDetail.tsx
│   │   ├── OpportunityForm.tsx
│   │   ├── CapacityIndicator.tsx
│   │   └── StatusBadge.tsx
│   ├── roster/
│   │   ├── RosterList.tsx
│   │   └── RosterExportButton.tsx
│   ├── claims/
│   │   ├── ClaimButton.tsx
│   │   ├── UnclaimButton.tsx
│   │   └── ClaimConfirmDialog.tsx
│   ├── interests/
│   │   ├── InterestSelector.tsx
│   │   └── InterestBadge.tsx
│   ├── leaderboard/
│   │   ├── LeaderboardTable.tsx
│   │   └── LeaderboardOptIn.tsx
│   ├── heatmap/
│   │   └── CoverageHeatmap.tsx
│   └── waitlist/
│       ├── WaitlistBadge.tsx
│       └── WaitlistPosition.tsx
├── features/
│   ├── auth/
│   │   ├── useAuth.ts
│   │   ├── useSession.ts
│   │   └── RoleGuard.tsx
│   ├── volunteer/
│   │   ├── useMyShifts.ts
│   │   ├── useInterests.ts
│   │   └── useSuggestedOpportunities.ts
│   ├── coordinator/
│   │   ├── useDashboard.ts
│   │   ├── useCoverageData.ts
│   │   ├── useRoster.ts
│   │   └── useRecurringTemplates.ts
│   └── opportunities/
│       ├── useOpportunities.ts
│       ├── useClaim.ts
│       ├── useUnclaim.ts
│       └── useWaitlist.ts
├── hooks/
│   ├── useDebounce.ts
│   └── useMediaQuery.ts
├── lib/
│   ├── supabase.ts              # Single shared client
│   ├── utils.ts
│   ├── date.ts                  # Timezone-aware formatting
│   └── constants.ts             # Interest categories, statuses, etc.
├── types/
│   ├── database.ts              # Generated/manual Supabase types
│   ├── opportunity.ts
│   ├── claim.ts
│   └── profile.ts
├── styles/
│   └── globals.css              # Tailwind directives + design tokens
└── main.tsx
```

### 2.2 Backend structure (Supabase)

```text
supabase/
├── migrations/
│   ├── 00001_profiles.sql
│   ├── 00002_locations.sql
│   ├── 00003_seasons.sql
│   ├── 00004_opportunities.sql
│   ├── 00005_claims.sql
│   ├── 00006_volunteer_interests.sql
│   ├── 00007_recurring_templates.sql
│   ├── 00008_opportunity_requirements.sql
│   ├── 00009_waitlist.sql
│   ├── 00010_email_outbox.sql
│   ├── 00011_leaderboard_optin.sql
│   ├── 00012_rls_policies.sql
│   ├── 00013_claim_function.sql
│   ├── 00014_unclaim_function.sql
│   ├── 00015_generate_recurring.sql
│   ├── 00016_indexes.sql
│   └── 00017_views.sql
├── functions/
│   ├── process-email-outbox/     # Edge Function: sends queued emails
│   ├── send-open-shift-alerts/   # Edge Function: interest-matched alerts
│   ├── process-waitlist-offers/  # Edge Function: FIFO time-limited offers
│   └── generate-recurring/       # Edge Function: template → opportunities
└── seed.sql
```

---

## 3. Database tables and relationships

### 3.1 Existing tables (as documented, with minor extensions)

All tables from `DATABASE_SCHEMA.md` are retained. The following columns are **added** to existing tables:

#### `profiles` — additions

| Column | Type | Purpose |
| --- | --- | --- |
| `show_on_leaderboard` | `BOOLEAN NOT NULL DEFAULT FALSE` | Opt-in for recognition leaderboard |
| `email_notifications_enabled` | `BOOLEAN NOT NULL DEFAULT TRUE` | Master email opt-out |
| `phone` | `TEXT NULL` | Optional contact number (display only, not for SMS) |

#### `opportunities` — additions

| Column | Type | Purpose |
| --- | --- | --- |
| `enable_waitlist` | `BOOLEAN NOT NULL DEFAULT FALSE` | Whether a waitlist activates when full |
| `template_id` | `UUID NULL REFERENCES recurring_templates(id)` | Link back to generating template (for idempotent generation) |
| `template_date` | `DATE NULL` | The specific date this instance was generated for |

**Idempotent generation constraint:** `UNIQUE(template_id, template_date)` — prevents duplicate generation.

### 3.2 New tables

#### `waitlist_entries`

Tracks FIFO queue position for full opportunities.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `UUID PRIMARY KEY` | |
| `opportunity_id` | `UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE` | |
| `volunteer_id` | `UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE` | |
| `position` | `INTEGER NOT NULL` | FIFO order (1 = first in queue) |
| `status` | `TEXT NOT NULL DEFAULT 'waiting'` | `waiting`, `offered`, `accepted`, `expired`, `declined` |
| `offered_at` | `TIMESTAMPTZ NULL` | When the email offer was sent |
| `offer_expires_at` | `TIMESTAMPTZ NULL` | Deadline to accept (e.g. +24 hours) |
| `responded_at` | `TIMESTAMPTZ NULL` | When volunteer accepted/declined |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | |

**Constraints:**
- `UNIQUE(opportunity_id, volunteer_id)` — one waitlist entry per person per opportunity.
- `CHECK(position >= 1)`
- Partial unique index on `(opportunity_id, position) WHERE status = 'waiting'` — no duplicate positions.

#### `email_outbox`

Queued emails with retry and idempotency support.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `UUID PRIMARY KEY` | |
| `idempotency_key` | `TEXT NOT NULL UNIQUE` | Prevents duplicate sends (e.g. `claim:{claim_id}:confirmation`) |
| `to_email` | `TEXT NOT NULL` | |
| `to_name` | `TEXT NULL` | |
| `subject` | `TEXT NOT NULL` | |
| `body_html` | `TEXT NOT NULL` | |
| `body_text` | `TEXT NULL` | Plain text fallback |
| `status` | `TEXT NOT NULL DEFAULT 'pending'` | `pending`, `sending`, `sent`, `failed`, `dead_letter` |
| `attempts` | `INTEGER NOT NULL DEFAULT 0` | |
| `max_attempts` | `INTEGER NOT NULL DEFAULT 3` | |
| `last_attempt_at` | `TIMESTAMPTZ NULL` | |
| `sent_at` | `TIMESTAMPTZ NULL` | |
| `error_message` | `TEXT NULL` | Last error for debugging |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | |

**Processing rules:**
- Edge Function runs on a cron schedule (every 2 minutes).
- Picks up rows where `status = 'pending'` or (`status = 'failed'` AND `attempts < max_attempts`).
- Sets `status = 'sending'` with `SELECT … FOR UPDATE SKIP LOCKED` to allow concurrent processors.
- On success → `status = 'sent'`, `sent_at = NOW()`.
- On failure → `status = 'failed'`, increment `attempts`, record `error_message`.
- After `max_attempts` → `status = 'dead_letter'` for manual review.

#### `categories` (new lookup table)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `UUID PRIMARY KEY` | |
| `name` | `TEXT NOT NULL UNIQUE` | e.g. Marshalling, Canteen, Ground Prep |
| `is_active` | `BOOLEAN NOT NULL DEFAULT TRUE` | |
| `sort_order` | `INTEGER NOT NULL DEFAULT 0` | |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | |

> [!NOTE]
> **Decision required:** The existing schema uses a free-text `category` column on `opportunities`. A lookup table provides consistency and enables interest-to-category matching for suggestions. The `opportunities.category` column would become `opportunities.category_id UUID REFERENCES categories(id)`. Alternatively, we can keep the free-text column and maintain a parallel `interest_categories` constant in code. I recommend the lookup table for data integrity.

### 3.3 Complete entity-relationship diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "extends"
    PROFILES ||--o{ CLAIMS : "makes"
    PROFILES ||--o{ VOLUNTEER_INTERESTS : "declares"
    PROFILES ||--o{ WAITLIST_ENTRIES : "joins"
    PROFILES ||--o{ OPPORTUNITIES : "created_by"
    PROFILES ||--o{ RECURRING_TEMPLATES : "created_by"

    OPPORTUNITIES ||--o{ CLAIMS : "has"
    OPPORTUNITIES ||--o{ WAITLIST_ENTRIES : "has"
    OPPORTUNITIES ||--o{ OPPORTUNITY_REQUIREMENTS : "has"
    OPPORTUNITIES }o--|| LOCATIONS : "at"
    OPPORTUNITIES }o--|| SEASONS : "during"
    OPPORTUNITIES }o--o| RECURRING_TEMPLATES : "generated_from"
    OPPORTUNITIES }o--o| CATEGORIES : "categorised_as"

    RECURRING_TEMPLATES }o--|| LOCATIONS : "at"
    RECURRING_TEMPLATES }o--|| SEASONS : "during"
    RECURRING_TEMPLATES }o--o| CATEGORIES : "categorised_as"

    CATEGORIES ||--o{ VOLUNTEER_INTERESTS : "maps_to"

    PROFILES {
        uuid id PK
        text full_name
        text email
        text role
        boolean show_on_leaderboard
        boolean email_notifications_enabled
    }
    OPPORTUNITIES {
        uuid id PK
        text title
        text type
        uuid category_id FK
        uuid location_id FK
        uuid season_id FK
        int required_volunteers
        int maximum_volunteers
        timestamptz due_date
        timestamptz start_time
        timestamptz end_time
        text status
        boolean enable_waitlist
        uuid template_id FK
        date template_date
    }
    CLAIMS {
        uuid id PK
        uuid opportunity_id FK
        uuid volunteer_id FK
        text status
        timestamptz claimed_at
        timestamptz cancelled_at
    }
    WAITLIST_ENTRIES {
        uuid id PK
        uuid opportunity_id FK
        uuid volunteer_id FK
        int position
        text status
        timestamptz offer_expires_at
    }
    EMAIL_OUTBOX {
        uuid id PK
        text idempotency_key
        text to_email
        text subject
        text body_html
        text status
        int attempts
    }
    LOCATIONS {
        uuid id PK
        text name
        boolean is_active
    }
    SEASONS {
        uuid id PK
        text name
        date start_date
        date end_date
        text status
    }
    VOLUNTEER_INTERESTS {
        uuid id PK
        uuid volunteer_id FK
        uuid category_id FK
    }
    RECURRING_TEMPLATES {
        uuid id PK
        text title
        text type
        int weekday
        time start_time
        time end_time
        boolean is_active
    }
    OPPORTUNITY_REQUIREMENTS {
        uuid id PK
        uuid opportunity_id FK
        text requirement_text
        boolean is_restricted
    }
    CATEGORIES {
        uuid id PK
        text name
        boolean is_active
    }
```

---

## 4. Authentication and authorisation

### 4.1 Authentication flow

1. **Sign-in method:** Supabase Auth magic link (email-based passwordless).
2. **Registration:** Minimal — full name and email only. Role defaults to `volunteer`. No self-service role elevation.
3. **Session:** Supabase JWT stored in browser. Refresh handled by `supabase-js`.
4. **Sign-out:** Clears local session via `supabase.auth.signOut()`.
5. **Callback:** `/auth/callback` route handles magic-link token exchange.

### 4.2 Role management

| Role | Assigned by | Stored in |
| --- | --- | --- |
| `volunteer` | Auto on registration | `profiles.role` |
| `coordinator` | Admin via admin panel | `profiles.role` (server-side function) |
| `admin` | Admin via admin panel or initial seed | `profiles.role` (server-side function) |

**Critical rule:** The `profiles.role` column is **never writable by the user's own RLS policy**. Role changes go through a Postgres function that checks `auth.uid()` has role = `admin`.

### 4.3 Route protection

```text
/                        → Redirect based on role
/auth/sign-in            → Public
/auth/callback           → Public
/volunteer/*             → Requires auth + role ∈ {volunteer, coordinator, admin}
/coordinator/*           → Requires auth + role ∈ {coordinator, admin}
/admin/*                 → Requires auth + role = admin
```

A `<RoleGuard>` component wraps protected route groups:
- Checks `useAuth()` for session.
- Fetches `profiles.role` for the signed-in user.
- Redirects unauthenticated users to `/auth/sign-in`.
- Redirects unauthorised users to their appropriate home.

### 4.4 Row Level Security summary

| Table | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| `profiles` | Own row (all); coordinators read name/email of volunteers | Own row on registration | Own row (name, interests, leaderboard opt-in — **not role**) | — |
| `opportunities` | All authenticated (open/full/completed) | Coordinators and admins | Coordinators and admins (own or admin override) | — (use cancel status) |
| `claims` | Own claims (volunteers); all claims for managed opportunities (coordinators) | Via `claim_opportunity()` function only | Via `unclaim_opportunity()` function only | — |
| `waitlist_entries` | Own entries (volunteers); all entries for managed opportunities (coordinators) | Via `join_waitlist()` function only | Via function only | — |
| `volunteer_interests` | Own (volunteers); all (coordinators, read-only) | Own | Own | Own |
| `locations` | All authenticated | Admins | Admins | Soft delete via `is_active` |
| `seasons` | All authenticated | Admins | Admins | Soft delete via `status` |
| `recurring_templates` | Coordinators and admins | Coordinators and admins | Coordinators and admins | — |
| `categories` | All authenticated | Admins | Admins | Soft delete via `is_active` |
| `email_outbox` | — (server-side only) | Via DB function/trigger | Edge Function only | — |

> [!CAUTION]
> Claims and waitlist operations MUST go through database functions (`security definer`) that internally validate all business rules. Direct `INSERT` on `claims` is blocked by RLS for the anon/authenticated role.

---

## 5. Email architecture

### 5.1 Design principles

- **All notifications via email.** No SMS, push, or in-app notification centre.
- **Outbox pattern.** Application logic inserts into `email_outbox`; a background processor sends them.
- **Idempotency.** Each email has a unique `idempotency_key` preventing duplicate sends.
- **Retry with back-off.** Failed sends are retried up to 3 times; then moved to dead-letter status.
- **Graceful degradation.** If SMTP is unconfigured, the outbox accumulates silently. Core workflows are unaffected.

### 5.2 Email provider

**Decision required:** Choose one of:

| Option | Cost (free tier) | Notes |
| --- | --- | --- |
| **Resend** | 3,000 emails/month free | Modern API, good DX, easy Supabase Edge Function integration |
| **Supabase built-in (Inbucket dev / limited prod)** | Included but rate-limited | Only suitable for auth emails; not recommended for transactional volume |
| **SendGrid** | 100 emails/day free | Established but heavier setup |

**Recommendation:** Resend. Simple HTTP API, generous free tier, clean templates.

### 5.3 Email types

| Email type | Trigger | Idempotency key pattern |
| --- | --- | --- |
| Claim confirmation | Successful `claim_opportunity()` | `claim:{claim_id}:confirmed` |
| Unclaim confirmation | Successful `unclaim_opportunity()` | `unclaim:{claim_id}:cancelled` |
| Open-shift alert | New opportunity matches volunteer interests | `alert:{opportunity_id}:{volunteer_id}` |
| Waitlist offer | Spot opens, next-in-queue gets time-limited offer | `waitlist_offer:{waitlist_entry_id}` |
| Waitlist offer expired | Offer window passed, moving to next person | `waitlist_expired:{waitlist_entry_id}` |
| Coordinator coverage alert | Opportunity is understaffed within N days | `coverage:{opportunity_id}:{date}` |
| Reminder (optional) | 24 hours before a Duty start | `reminder:{claim_id}` |

### 5.4 Outbox processing flow

```mermaid
flowchart TD
    A["Trigger event (claim, new opportunity, etc.)"] --> B["DB function inserts row into email_outbox"]
    B --> C["Edge Function cron (every 2 min)"]
    C --> D{"Pending or retryable rows?"}
    D -->|Yes| E["SELECT ... FOR UPDATE SKIP LOCKED"]
    E --> F["Set status = 'sending'"]
    F --> G["Call email provider API"]
    G -->|Success| H["Set status = 'sent', record sent_at"]
    G -->|Failure| I{"attempts < max_attempts?"}
    I -->|Yes| J["Set status = 'failed', increment attempts"]
    I -->|No| K["Set status = 'dead_letter'"]
    D -->|No| L["Sleep until next cron tick"]
```

### 5.5 Duplicate-send protection

1. `idempotency_key` has a `UNIQUE` constraint. Attempting to insert a duplicate is a no-op (using `ON CONFLICT DO NOTHING`).
2. The email provider is called only when `status = 'sending'`. If the Edge Function crashes after the provider accepts but before the DB update, the next run sees `status = 'sending'` and checks `sent_at`. If `sent_at` is null and the row is older than 5 minutes, it retries — the provider's own idempotency or the outbox key prevents a true duplicate.

---

## 6. Six differentiating features — detailed design

### 6.1 Feature 1: Open-shift alerts via email

**What:** When a coordinator publishes a new opportunity (or re-opens a cancelled one), volunteers whose interests match the opportunity's category receive an email alert.

**How:**
1. After an opportunity is inserted/updated to `status = 'open'`, a Postgres trigger (or the Edge Function) queries `volunteer_interests` matching the opportunity's `category_id`.
2. For each matched volunteer (where `email_notifications_enabled = TRUE`), insert a row into `email_outbox` with key `alert:{opportunity_id}:{volunteer_id}`.
3. The outbox processor sends the emails.
4. Volunteers without matching interests are not emailed (reduces noise).
5. The email contains: opportunity title, type (Job/Duty), date/time, location, a "View & Claim" link.

**Edge case:** If a coordinator creates and immediately cancels, no alert fires (trigger checks final status).

### 6.2 Feature 2: Volunteer interests and interest-based suggestions

**What:** Volunteers self-declare categories they're interested in. The Explore page highlights matching opportunities.

**How:**
1. `volunteer_interests` stores `(volunteer_id, category_id)` pairs.
2. Interest selector on the volunteer profile page shows all active categories with toggle chips.
3. The Explore page has a "Suggested for you" section at the top, filtered by the volunteer's interests.
4. All other open opportunities remain visible below.
5. Labels clearly state "Based on your interests" — never "You are qualified for."
6. Coordinators can view a volunteer's declared interests in the roster detail (read-only).

**UI treatment:**
- Suggested opportunities get a subtle "Matches your interests" badge.
- If the volunteer has no interests set, show a prompt: "Set your interests to see personalised suggestions."

### 6.3 Feature 3: Opt-in, non-competitive recognition leaderboard

**What:** A page showing volunteers ranked by completed shifts, visible only if the volunteer opts in.

**How:**
1. `profiles.show_on_leaderboard` defaults to `FALSE`. Volunteers opt in from their profile page.
2. Leaderboard query:
   ```sql
   SELECT p.full_name, COUNT(c.id) AS completed_shifts
   FROM profiles p
   JOIN claims c ON c.volunteer_id = p.id
   WHERE p.show_on_leaderboard = TRUE
     AND c.status = 'completed'
   GROUP BY p.id, p.full_name
   ORDER BY completed_shifts DESC;
   ```
3. The page title is "Volunteer Recognition" — no gamification language.
4. No points, badges, or competitive tiers.
5. Display: simple ranked list with name and shift count.
6. A volunteer can opt out at any time; they disappear from the list immediately.
7. The leaderboard is visible to all authenticated users (volunteers, coordinators, admins).

**Non-competitive framing:**
- "Thank you to our volunteers" heading.
- No terms like "winner," "top performer," or "streak."

### 6.4 Feature 4: Coordinator coverage heatmap

**What:** A visual grid showing staffing levels across dates and time slots, highlighting gaps.

**How:**
1. A database view `coverage_summary` aggregates opportunities by date, time-slot bucket, and location:
   ```sql
   SELECT
     DATE(start_time) AS duty_date,
     EXTRACT(HOUR FROM start_time) AS hour_slot,
     location_id,
     COUNT(*) AS total_opportunities,
     SUM(CASE WHEN filled < required_volunteers THEN 1 ELSE 0 END) AS understaffed_count,
     SUM(required_volunteers - filled) AS total_gaps
   FROM opportunity_coverage_view
   WHERE type = 'duty' AND status = 'open'
   GROUP BY duty_date, hour_slot, location_id;
   ```
2. Frontend renders a date × time-slot grid (e.g., rows = dates over the next 4 weeks, columns = morning/afternoon/evening slots, or hourly buckets).
3. Cell colour intensity indicates gap severity:
   - Green: fully staffed.
   - Amber: partially staffed (some gaps).
   - Red: critically understaffed.
   - Grey: no opportunities scheduled.
4. Clicking a cell navigates to filtered opportunity list for that date/time.
5. Location filter allows viewing one venue at a time or all.

**Responsive:** On mobile, the heatmap becomes a scrollable list grouped by date with colour-coded summary bars.

### 6.5 Feature 5: Recurring duty templates for weekly generation

**What:** Coordinators create templates (e.g., "Saturday Marshalling 8:00–10:00 every week") that generate concrete opportunity instances.

**How:**
1. `recurring_templates` table stores the template definition.
2. Generation is triggered manually by a coordinator pressing "Generate" for a template, or by an Edge Function on a schedule (e.g., weekly).
3. The generation function:
   - Accepts `template_id` and an optional date range (defaults to the template's `valid_from`/`valid_until`).
   - For each matching weekday in the range, checks `UNIQUE(template_id, template_date)` on `opportunities`.
   - If no row exists for that date, inserts a new opportunity with `template_id` and `template_date` set.
   - Skips dates where an opportunity already exists (idempotent).
4. Generated opportunities are fully independent — editable, cancellable, claimable.
5. Editing a template does **not** retroactively modify already-generated opportunities (especially those with existing claims).
6. A coordinator can regenerate to fill in newly added dates without affecting existing ones.

**Timezone:** Generation uses the club's configured timezone (stored as a constant, e.g., `Australia/Sydney`) to calculate local weekday matches and produce correct `TIMESTAMPTZ` values.

### 6.6 Feature 6: FIFO waitlist with time-limited email offers

**What:** When an opportunity is full and has `enable_waitlist = TRUE`, volunteers can join a queue. When a spot opens, the first-in-queue gets a time-limited email offer.

**How:**

#### Joining the waitlist
1. When a volunteer tries to claim a full, waitlist-enabled opportunity, the UI shows "This opportunity is full. Join the waitlist?" instead of a plain rejection.
2. `join_waitlist()` DB function:
   - Validates: opportunity is full, volunteer has no active claim, volunteer is not already on the waitlist.
   - Inserts a `waitlist_entries` row with `position = MAX(position) + 1` for that opportunity.
   - Returns the queue position.

#### Spot opens
3. When a claim is cancelled (`unclaim_opportunity()`), and the opportunity has `enable_waitlist = TRUE`:
   - The function checks for waiting waitlist entries.
   - Sets the first entry (lowest position, `status = 'waiting'`) to `status = 'offered'`.
   - Sets `offered_at = NOW()` and `offer_expires_at = NOW() + INTERVAL '24 hours'`.
   - Inserts an email into the outbox with a "Claim your spot" link.

#### Accepting an offer
4. The volunteer clicks the link, which routes to the opportunity detail page with a `?waitlist_offer=<entry_id>` parameter.
5. The `accept_waitlist_offer()` function:
   - Validates the entry belongs to the authenticated volunteer.
   - Validates `offer_expires_at > NOW()`.
   - Creates a claim via `claim_opportunity()` (which re-validates capacity — the spot was held, but we still check).
   - Sets waitlist entry `status = 'accepted'`, `responded_at = NOW()`.

#### Offer expires
6. An Edge Function cron (every 15 minutes) finds entries where `status = 'offered'` and `offer_expires_at < NOW()`:
   - Sets `status = 'expired'`.
   - Advances to the next `waiting` entry (same process as step 3).
   - Sends a notification to the expired volunteer: "Your offer has expired."

#### Declining
7. The volunteer can explicitly decline from the opportunity page → `status = 'declined'`, advance to next.

**Concurrency:** The `FOR UPDATE` lock on the waitlist row and the capacity check in `claim_opportunity()` prevent double-granting.

---

## 7. Complete page and component inventory

### 7.1 Volunteer pages

| Route | Page | Key components |
| --- | --- | --- |
| `/volunteer` | Explore (home) | Search bar, filter chips (type, category, location, date, availability), "Suggested for you" section, `OpportunityCard` list, empty state |
| `/volunteer/opportunity/:id` | Opportunity detail | Full description, date/time/location, capacity indicator, `ClaimButton` or `WaitlistJoinButton`, requirements list, `UnclaimButton` if claimed, waitlist position if queued |
| `/volunteer/my-shifts` | My Shifts | Tabs: Upcoming / Past / Cancelled, `OpportunityCard` (compact), unclaim action |
| `/volunteer/interests` | My Interests | Category toggle chips (`InterestSelector`), save button, explanation text |
| `/volunteer/profile` | Profile | Name, email (read-only), leaderboard opt-in toggle, email notification toggle |
| `/volunteer/leaderboard` | Volunteer Recognition | `LeaderboardTable`, opt-in prompt if not opted in |
| `/auth/sign-in` | Sign In | Email input, magic link send, branded header |
| `/auth/callback` | Auth Callback | Token exchange, redirect to home |

### 7.2 Coordinator pages

| Route | Page | Key components |
| --- | --- | --- |
| `/coordinator` | Dashboard | Summary stats (understaffed count, upcoming duties, open jobs), understaffed opportunity list, quick-create button, date/location filters |
| `/coordinator/opportunities` | Opportunity list | Searchable/filterable table/cards, status filters, bulk actions |
| `/coordinator/opportunities/new` | Create opportunity | `OpportunityForm` (Job/Duty toggle, fields adapt), category selector, location selector, capacity fields, waitlist toggle, requirements |
| `/coordinator/opportunities/:id` | Opportunity detail | Full detail, roster list, claim management, waitlist queue (if enabled), edit/cancel actions |
| `/coordinator/opportunities/:id/edit` | Edit opportunity | Pre-filled `OpportunityForm` |
| `/coordinator/roster/:id` | Roster view | Volunteer list with status, contact info, remove-claim action, CSV export |
| `/coordinator/heatmap` | Coverage heatmap | `CoverageHeatmap`, date range picker, location filter |
| `/coordinator/templates` | Recurring templates | Template list, create/edit, generate button, generation status |
| `/coordinator/templates/new` | Create template | Template form (similar to opportunity form + recurrence fields) |
| `/coordinator/templates/:id` | Template detail | View, edit, generate instances |
| `/coordinator/volunteers` | Volunteer list | Searchable list, interests column, shift count |

### 7.3 Admin pages

| Route | Page | Key components |
| --- | --- | --- |
| `/admin` | Admin dashboard | Quick links, system status (email outbox health, dead letters) |
| `/admin/users` | User management | User list, role assignment dropdown, search |
| `/admin/locations` | Location management | CRUD list, active/inactive toggle |
| `/admin/seasons` | Season management | CRUD list, date validation, status management |
| `/admin/categories` | Category management | CRUD list, sort order |
| `/admin/settings` | Club settings | Timezone, email provider status, default waitlist offer duration |

### 7.4 Reusable components

| Component | Purpose |
| --- | --- |
| `VolunteerShell` | App shell with top bar and mobile bottom nav |
| `CoordinatorShell` | App shell with collapsible sidebar |
| `AdminShell` | Extends coordinator shell with admin nav items |
| `OpportunityCard` | Card for opportunity lists (volunteer and coordinator variants) |
| `OpportunityForm` | Create/edit form with Job/Duty field switching |
| `CapacityIndicator` | Visual bar/badge: "2 of 3 filled" |
| `StatusBadge` | Coloured pill: Open, Understaffed, Full, Cancelled, Completed |
| `ClaimButton` | Claim with loading/disabled/success states |
| `UnclaimButton` | Unclaim with confirmation dialog |
| `WaitlistJoinButton` | Join waitlist when opportunity is full |
| `WaitlistPosition` | Shows "You are #3 in the queue" |
| `InterestSelector` | Multi-select chips for categories |
| `InterestBadge` | Small category tag |
| `CoverageHeatmap` | Date × time grid with colour-coded cells |
| `LeaderboardTable` | Ranked volunteer list |
| `LeaderboardOptIn` | Toggle + explanation |
| `RosterList` | Volunteer table for a specific opportunity |
| `RosterExportButton` | CSV download trigger |
| `SearchBar` | Debounced search input |
| `FilterChips` | Horizontal scrollable filter pills |
| `EmptyState` | Illustration + message + action prompt |
| `LoadingSkeleton` | Shimmer placeholder matching component shapes |
| `ConfirmDialog` | Modal confirmation (unclaim, cancel, etc.) |
| `RoleGuard` | Route protection by role |
| `PageHeader` | Consistent page title + breadcrumbs |

---

## 8. API / database function requirements

### 8.1 Database functions (Postgres, `security definer`)

| Function | Input | Output | Rules enforced |
| --- | --- | --- | --- |
| `claim_opportunity(p_opportunity_id UUID)` | Opportunity ID (volunteer from `auth.uid()`) | `{success, claim_id, message}` | Auth check, opportunity exists and open, capacity not exceeded, no duplicate active claim, no overlapping Duty, not restricted (or coordinator-assigned). Locks opportunity row `FOR UPDATE`. Inserts claim. Queues confirmation email. |
| `unclaim_opportunity(p_claim_id UUID)` | Claim ID | `{success, message}` | Auth check (own claim or coordinator), claim is active, cancellation deadline not passed. Sets claim `status = 'cancelled'`. If opportunity has waitlist, triggers next offer. Queues unclaim email. |
| `join_waitlist(p_opportunity_id UUID)` | Opportunity ID | `{success, position, message}` | Auth check, opportunity is full, waitlist enabled, no active claim, not already on waitlist, no overlapping Duty. Inserts waitlist entry. |
| `accept_waitlist_offer(p_entry_id UUID)` | Waitlist entry ID | `{success, claim_id, message}` | Auth check (own entry), offer not expired, calls `claim_opportunity` internally. Updates entry status. |
| `decline_waitlist_offer(p_entry_id UUID)` | Waitlist entry ID | `{success, message}` | Auth check, sets entry `status = 'declined'`, advances to next in queue. |
| `leave_waitlist(p_entry_id UUID)` | Waitlist entry ID | `{success, message}` | Auth check (own entry, status = 'waiting'). Removes from queue, reorders positions. |
| `generate_from_template(p_template_id UUID, p_from DATE, p_to DATE)` | Template ID, date range | `{success, generated_count, skipped_count}` | Auth check (coordinator/admin), template exists and active, generates opportunities for matching weekdays, skips existing `(template_id, template_date)` pairs. |
| `assign_role(p_user_id UUID, p_new_role TEXT)` | Target user, new role | `{success, message}` | Auth check (`auth.uid()` must be admin), valid role value. |
| `complete_opportunity(p_opportunity_id UUID)` | Opportunity ID | `{success, message}` | Coordinator/admin check, sets status to `completed`, bulk-updates active claims to `completed`. |

### 8.2 Database views

| View | Purpose | Used by |
| --- | --- | --- |
| `opportunity_with_counts` | Joins opportunities with `COUNT(active claims)` to compute `filled_count`, `remaining_places`, `is_understaffed`, `is_full` | All opportunity lists |
| `coverage_summary` | Aggregates opportunities by date, time slot, and location with gap counts | Heatmap |
| `leaderboard_view` | Aggregates completed claims per volunteer where `show_on_leaderboard = TRUE` | Leaderboard page |
| `my_shifts_view` | Volunteer's own claims joined with opportunity details | My Shifts page |

### 8.3 Edge Functions

| Function | Trigger | Purpose |
| --- | --- | --- |
| `process-email-outbox` | Cron every 2 minutes | Sends pending/retryable emails from outbox |
| `send-open-shift-alerts` | Called by DB trigger (or cron) after opportunity INSERT/UPDATE | Matches interests → queues alert emails |
| `process-waitlist-offers` | Cron every 15 minutes | Expires overdue offers, advances to next in queue |
| `generate-recurring` | Manual trigger or optional weekly cron | Runs `generate_from_template` for active templates |

---

## 9. Implementation phases and dependencies

### Phase 1: Project foundation and design system
**Duration estimate:** 2–3 days
**Dependencies:** None (Phase 0 approval)

| Task | Details |
| --- | --- |
| Scaffold Vite + React + TypeScript | `npm create vite@latest`, configure `tsconfig.json` |
| Install and configure Tailwind CSS | `tailwind.config.ts` with design tokens |
| Install and configure shadcn/ui | Init, add Button, Card, Dialog, Input, Select, Badge, Table, Tabs, Toast, Sheet, DropdownMenu |
| Set up Lucide React | Icon imports |
| Install Inter and Teko fonts | Google Fonts or self-hosted |
| Create design token CSS variables | Colour, typography, spacing, radii per DESIGN_SYSTEM.md |
| Build `VolunteerShell` layout | Top bar + mobile bottom nav (Explore, My Shifts, Interests, Profile) |
| Build `CoordinatorShell` layout | Collapsible sidebar + mobile nav |
| Build core shared components | `PageHeader`, `StatusBadge`, `CapacityIndicator`, `EmptyState`, `LoadingSkeleton`, `ConfirmDialog` |
| Build `OpportunityCard` with static data | Job and Duty variants |
| Prototype volunteer Explore page | Static data, responsive at all breakpoints |
| Prototype coordinator Dashboard page | Static data, understaffed list |
| Set up React Router | Route structure, `RoleGuard` placeholder |

**Acceptance:** Both shells render, navigation works, opportunity cards show static data, responsive at 320px–1280px+. No generic template look.

### Phase 2: Supabase, database, and authentication
**Duration estimate:** 2–3 days
**Dependencies:** Phase 1

| Task | Details |
| --- | --- |
| Create Supabase project | Configure `.env.example` |
| Write all SQL migrations | Tables, constraints, check constraints, indexes, partial unique indexes |
| Write RLS policies | Per §4.4 matrix |
| Write database functions | `claim_opportunity`, `unclaim_opportunity`, `join_waitlist`, `accept_waitlist_offer`, `decline_waitlist_offer`, `leave_waitlist`, `generate_from_template`, `assign_role`, `complete_opportunity` |
| Create database views | `opportunity_with_counts`, `coverage_summary`, `leaderboard_view`, `my_shifts_view` |
| Configure Supabase Auth | Magic link, redirect URLs |
| Build auth UI | Sign-in page, callback handler, sign-out |
| Build `AuthProvider` | Context with session, profile, role |
| Build `RoleGuard` | Route protection with redirects |
| Write `seed.sql` | Fictional demo data: locations, seasons, categories, sample opportunities, sample volunteers |
| Test RLS policies | Query as volunteer, coordinator, admin; verify isolation |

**Acceptance:** Sign-in works, role routing works, RLS enforced, seed data visible, no service-role key in browser.

### Phase 3: Opportunity browsing and details
**Duration estimate:** 2 days
**Dependencies:** Phase 2

| Task | Details |
| --- | --- |
| Connect Explore page to live data | Fetch from `opportunity_with_counts` view |
| Implement search | Debounced text search on title/description |
| Implement filters | Type, category, location, date range, availability |
| Build Opportunity Detail page | Full detail view, Job vs Duty presentation |
| Interest-based suggestions | "Suggested for you" section at top of Explore |
| Loading, empty, and error states | Skeletons, "No opportunities match your filters", error toast |

**Acceptance:** Volunteer browses real data, filters work, suggestions appear based on interests, responsive on mobile.

### Phase 4: Claiming, unclaiming, and My Shifts
**Duration estimate:** 2–3 days
**Dependencies:** Phase 3

| Task | Details |
| --- | --- |
| Build `ClaimButton` | Loading state, optimistic disable, success/error toast |
| Integrate `claim_opportunity()` | Call DB function, handle all error codes |
| Build `UnclaimButton` + `ConfirmDialog` | Confirmation before unclaim |
| Integrate `unclaim_opportunity()` | Deadline enforcement, capacity recalculation |
| Build My Shifts page | Upcoming / Past / Cancelled tabs |
| Test capacity enforcement | Two users, last-place race condition |
| Test overlap detection | Adjacent allowed, overlapping rejected |
| Test duplicate claim prevention | Same user, same opportunity |

**Acceptance:** All claim rules enforced server-side, My Shifts shows own data only, concurrent claims cannot exceed capacity.

### Phase 5: Coordinator management
**Duration estimate:** 2–3 days
**Dependencies:** Phase 4

| Task | Details |
| --- | --- |
| Build `OpportunityForm` | Job/Duty toggle, dynamic fields, validation |
| Create opportunity flow | Form → DB insert → redirect to detail |
| Edit opportunity flow | Pre-filled form → DB update |
| Cancel and complete flows | Status transitions with confirmation |
| Build Roster view | Volunteer list, claim status, remove-claim action |
| Build Coordinator Dashboard (live) | Understaffed list, summary stats, filters |
| Build Volunteer list (coordinator) | Searchable, with interests |
| CSV Roster Export | Generate and download CSV |

**Acceptance:** Full CRUD for opportunities, roster visible, dashboard shows real gaps, volunteer cannot access coordinator pages.

### Phase 6: Email system and notifications
**Duration estimate:** 2 days
**Dependencies:** Phase 4 (claims exist to trigger emails)

| Task | Details |
| --- | --- |
| Create `email_outbox` table | Migration |
| Build email templates | HTML templates for each email type |
| Wire claim/unclaim functions to insert outbox rows | Trigger-based or inline in DB functions |
| Build `process-email-outbox` Edge Function | Cron, `FOR UPDATE SKIP LOCKED`, retry logic |
| Configure email provider (Resend) | API key in Supabase secrets |
| Build open-shift alert trigger | Interest matching → outbox insertion |
| Test idempotency | Duplicate insert rejected, no duplicate send |
| Test retry | Simulate failure, verify retry and dead-letter |

**Acceptance:** Claim confirmation emails sent, open-shift alerts delivered to matched volunteers, failed emails retry, no duplicates.

### Phase 7: Waitlist system
**Duration estimate:** 2 days
**Dependencies:** Phase 6 (email offers)

| Task | Details |
| --- | --- |
| Create `waitlist_entries` table | Migration |
| Build `join_waitlist()` DB function | FIFO ordering, validation |
| Build `accept_waitlist_offer()` and `decline_waitlist_offer()` | With email trigger |
| Build `leave_waitlist()` | Queue exit |
| Wire unclaim → waitlist advancement | In `unclaim_opportunity()` |
| Build `process-waitlist-offers` Edge Function | Expire overdue offers, advance queue |
| Build waitlist UI components | `WaitlistJoinButton`, `WaitlistPosition`, offer acceptance page |
| Test full waitlist cycle | Join → spot opens → offer sent → accept/expire → advance |

**Acceptance:** FIFO order maintained, time-limited offers work, expired offers advance to next, concurrent acceptance safe.

### Phase 8: Recurring templates, heatmap, and leaderboard
**Duration estimate:** 2–3 days
**Dependencies:** Phase 5 (opportunity management)

| Task | Details |
| --- | --- |
| Build recurring template CRUD | Form, list, detail |
| Build `generate_from_template()` function | Idempotent, timezone-aware |
| Build generation UI | Generate button, date range picker, result summary |
| Build Coverage Heatmap component | Date × time grid, colour coding, responsive fallback |
| Build heatmap data hook | Fetch from `coverage_summary` view |
| Build Leaderboard page | `LeaderboardTable`, opt-in prompt |
| Build profile opt-in toggle | `show_on_leaderboard` update |
| Test idempotent generation | Re-run does not duplicate |
| Test leaderboard privacy | Opted-out volunteers hidden |

**Acceptance:** Templates generate correct dates, heatmap shows real gaps, leaderboard shows only opted-in volunteers.

### Phase 9: Admin features and club configuration
**Duration estimate:** 1–2 days
**Dependencies:** Phase 2 (base auth/roles)

| Task | Details |
| --- | --- |
| Build Admin shell and routing | Nav items, role guard |
| Build User Management page | List, search, role assignment |
| Build Location Management | CRUD, soft delete |
| Build Season Management | CRUD, date validation |
| Build Category Management | CRUD, sort order |
| Build Settings page | Timezone display, email health, waitlist defaults |

**Acceptance:** Admin can assign roles, manage config, cannot be accessed by non-admins.

### Phase 10: Testing, security, polish, and deployment
**Duration estimate:** 2–3 days
**Dependencies:** All previous phases

| Task | Details |
| --- | --- |
| Run full testing checklist | Per `TESTING_CHECKLIST.md` |
| Test RLS with all three roles | Verify isolation |
| Test concurrency | Claim race, waitlist race |
| Test responsive layouts | 320px → 1280px+ |
| Accessibility audit | Keyboard nav, focus, contrast, screen reader basics |
| Remove debug code, unused deps | Clean build |
| Configure production Supabase | Migrations, auth URLs, email provider |
| Deploy frontend | Cloudflare Pages or Vercel |
| Prepare demo data | Fictional, clearly labelled |
| Update README and docs | Setup, deployment, handover |
| Document costs | Per `DEPLOYMENT.md` requirements |

**Acceptance:** All testing checklist items pass, live demo works, fresh developer can run the project.

### Phase dependency graph

```mermaid
flowchart TD
    P1["Phase 1: Foundation & Design"] --> P2["Phase 2: Supabase & Auth"]
    P2 --> P3["Phase 3: Browsing & Details"]
    P2 --> P9["Phase 9: Admin & Config"]
    P3 --> P4["Phase 4: Claiming & My Shifts"]
    P4 --> P5["Phase 5: Coordinator Management"]
    P4 --> P6["Phase 6: Email System"]
    P5 --> P8["Phase 8: Templates, Heatmap, Leaderboard"]
    P6 --> P7["Phase 7: Waitlist System"]
    P1 --> P10["Phase 10: Testing & Deployment"]
    P2 --> P10
    P3 --> P10
    P4 --> P10
    P5 --> P10
    P6 --> P10
    P7 --> P10
    P8 --> P10
    P9 --> P10
```

---

## 10. Testing strategy

### 10.1 Test levels

| Level | Tool | Scope |
| --- | --- | --- |
| **Database unit tests** | pgTAP or plain SQL scripts | DB functions (claim, unclaim, waitlist, generate), RLS policies, constraint enforcement, concurrency |
| **API integration tests** | Supabase client + test accounts | End-to-end DB function calls with different roles, verify returned data and error codes |
| **Component unit tests** | Vitest + React Testing Library | Isolated component rendering, state changes, user interactions |
| **E2E tests** | Playwright or Cypress | Critical user journeys: sign in → browse → claim → my shifts; coordinator create → roster; waitlist cycle |
| **Manual testing** | Testing checklist | Responsive layouts, accessibility, edge cases |

### 10.2 Critical test scenarios

| Scenario | Type | Expected result |
| --- | --- | --- |
| Two users claim last spot simultaneously | DB / E2E | Exactly one succeeds, other gets "opportunity is full" |
| Volunteer claims overlapping Duty | DB | Rejected with "you have a commitment at this time" |
| Volunteer claims same opportunity twice | DB | Rejected with "you already claimed this" |
| Claim after cancellation deadline | DB | Unclaim rejected |
| Role self-elevation attempt | DB / RLS | Update blocked |
| Waitlist offer expires, next person gets offer | DB / E2E | First entry → expired, second → offered |
| Template re-generation | DB | Zero new rows, idempotent |
| Email duplicate prevention | DB | Second insert with same idempotency_key is no-op |
| Coordinator cannot access admin routes | E2E | Redirect to coordinator home |
| Volunteer cannot access coordinator routes | E2E | Redirect to volunteer home |

### 10.3 Accessibility testing

- Keyboard-only navigation through all critical flows.
- axe-core or Lighthouse accessibility audit.
- Colour contrast verification for all status badges and text.
- Screen reader test of claim flow (VoiceOver or NVDA).

---

## 11. Potential technical risks and mitigations

| # | Risk | Impact | Likelihood | Mitigation |
| --- | --- | --- | --- | --- |
| R-1 | Supabase free-tier email rate limits block magic links and notifications | Users cannot sign in or receive alerts | Medium | Use separate SMTP provider (Resend) for transactional emails. Supabase Auth emails are low-volume and within limits for a club-sized user base. |
| R-2 | Race condition on concurrent claims exceeds capacity | Data integrity violation | High (if not addressed) | `SELECT ... FOR UPDATE` row lock in `claim_opportunity()` function. Tested with concurrent requests. |
| R-3 | Timezone errors in recurring template generation | Duties appear on wrong day, especially around DST transitions | Medium | Pin club timezone as a constant. Use `AT TIME ZONE` in generation queries. Document DST behaviour. Test around known transition dates. |
| R-4 | Email provider outage causes lost notifications | Volunteers miss offers and alerts | Low-Medium | Outbox pattern with retries. Dead-letter queue for manual review. Admin dashboard shows outbox health. |
| R-5 | Waitlist concurrent acceptance — two people accept at the same moment | Over-capacity | Low | `accept_waitlist_offer()` calls `claim_opportunity()` which locks the opportunity row. Only one can succeed. |
| R-6 | Large number of open-shift alerts for a popular category floods outbox | Slow delivery, possible rate limiting | Low (small club) | Batch inserts, rate-limit sends per minute. For a club of <500 volunteers, this is unlikely to be an issue. |
| R-7 | Service-role key accidentally exposed in frontend | Full database access to attacker | Critical | Never use `VITE_` prefix for secret keys. ESLint rule to flag `service_role`. CI check for key patterns in bundle. |
| R-8 | Offline or poor mobile connectivity during claim | Confused user, potential duplicate submission | Medium | Disable claim button on click, show loading state, re-enable only on confirmed failure. Idempotent claim function. |
| R-9 | shadcn/ui or Radix version incompatibility with Vite | Build failures | Low | Pin dependency versions. Test build after each shadcn component addition. |
| R-10 | Edge Function cold start delays email processing | Emails delayed by 10–30 seconds on first invocation | Low | Acceptable for a 2-minute cron. Not user-facing latency. |

---

## 12. Decisions requiring owner approval

> [!IMPORTANT]
> The following decisions need your explicit approval or input before Phase 1 begins.

| # | Decision | Recommendation | Alternatives |
| --- | --- | --- | --- |
| D-1 | **Email provider** | Resend (3,000 emails/month free) | SendGrid (100/day free), Postmark, Mailgun |
| D-2 | **Categories as a lookup table vs. free-text** | Lookup table (`categories`) for data integrity and interest matching | Keep free-text `category` column + code-side constants |
| D-3 | **Waitlist offer duration** | 24 hours (configurable by admin) | 12 hours, 48 hours, fixed |
| D-4 | **Hosting provider** | Cloudflare Pages (free tier, generous) | Vercel (free tier, slightly lower limits) |
| D-5 | **Club timezone storage** | Single constant `Australia/Sydney` in app config (or admin-editable setting) | Per-opportunity timezone (over-engineering for a single-club app) |
| D-6 | **Leaderboard visibility** | Visible to all authenticated users | Visible only to volunteers, or only to those who opted in |
| D-7 | **React Router version** | v7 (latest stable) with file-based or programmatic routes | v6 if stability concerns |
| D-8 | **State management** | React Query (TanStack Query) for server state + React context for auth | Zustand, Jotai, or plain context for everything |

---

## Appendix A: Document inventory

| Document | Status after analysis |
| --- | --- |
| `PROJECT_CONTEXT.md` | No changes needed |
| `README.md` | Will be updated during Phase 1 (setup instructions) |
| `docs/PROJECT_OVERVIEW.md` | Conflict C-2 noted; no edit needed (leaderboard is non-competitive) |
| `docs/REQUIREMENTS.md` | Conflict C-1 and C-3 noted; FR-14 superseded by user instructions |
| `docs/TECH_STACK.md` | No changes needed |
| `docs/DATABASE_SCHEMA.md` | Extended with new tables in this plan; original preserved |
| `docs/BUSINESS_RULES.md` | No changes needed; waitlist rules are additive |
| `docs/UI_UX_GUIDELINES.md` | No changes needed |
| `docs/DESIGN_SYSTEM.md` | No changes needed |
| `docs/DEVELOPMENT_PLAN.md` | Superseded by this implementation plan's phase breakdown |
| `docs/TESTING_CHECKLIST.md` | Will be extended with waitlist, email, leaderboard, heatmap tests |
| `docs/DEPLOYMENT.md` | Will be updated during Phase 10 |
