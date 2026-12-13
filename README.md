# Figtree FC Volunteer Hub

A mobile-first volunteer coordination portal for Figtree Football Club (Figtree FC).
Coordinators publish volunteer **Jobs** (fixed tasks with a due date) and match-day
**Duties** (time-window shifts); volunteers browse opportunities, receive matched
suggestions, and claim or join a waitlist with minimal friction. The goal is to get
more people onto the sideline on match day.

> Release status: Apply migrations through `00014_volunteer_recognition.sql` to an
> isolated staging project before deploying this frontend. Follow the
> [deployment and judging walkthrough](docs/DEPLOYMENT.md#match-day-demo).

---

## Features

**Volunteer portal**
- Browse, search and filter opportunities (type, category, location, availability, date range).
- Job vs Duty presentation with correct due-date / time-window display.
- Atomic claim / unclaim with server-enforced capacity, duplicate and Duty-overlap rules.
- Flexible match-day coverage. Book one or more consecutive one-hour slots, with capacity enforced for each slot.
- "Suggested For You" — preference-based recommendations (not verified qualifications).
- My Shifts (upcoming / completed / withdrawn) and self-declared interests.
- Profile and account-menu badges for completed volunteering sessions.
- Skill badge catalogue, volunteer badge requests and individual approvals for restricted Jobs and Duties.
- Waitlist: join, leave, and accept/decline time-limited offers.

**Coordinator console**
- Dashboard with understaffed gaps and recent activity.
- Create / edit / cancel / complete opportunities with full validation.
- Roster view and server-validated claim removal.
- Hourly coverage heatmap with staffing counts, gaps, filters and roster drilldown.
- Recurring Duty templates with preview and idempotent generation, including flexible coverage.
- Volunteer of the Month award history, including joint recipients when counts tie.
- CSV export (quote-escaped, formula-injection safe).
- Admin configuration for locations, seasons and categories.

**Notifications (email-only)**
- Claim/unclaim confirmations, cancellations, waitlist offers/expiry, open-shift
  alerts, coordinator gap alerts, and 24h duty reminders — all via an idempotent
  outbox delivered by an SMTP-backed Edge Function.

---

## Technology Stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19 + TypeScript + Vite 6 |
| Styling | Tailwind CSS v4 + Figtree FC design tokens (`#263169` navy) |
| UI primitives | shadcn/Radix-style accessible components + Lucide icons |
| Routing | React Router v7 with `RoleGuard` |
| Backend | Supabase (PostgreSQL, Auth, Row Level Security, Edge Functions) |
| Email | SMTP (server-side only) via Edge Function + `pg_cron` |
| Tests | Vitest (business-rule unit tests) |

---

## Architecture

- **SPA** with role-aware routing (`/volunteer/*`, `/coordinator/*`, `/auth/*`).
- **Supabase** is the only backend. The browser uses the **anon/publishable key only**;
  all privileged secrets (service-role and SMTP credentials) live in Edge Function secrets.
- **Database-enforced rules**: capacity, overlap, duplicate-claim, waitlist FIFO and
  template idempotency are enforced by `SECURITY DEFINER` functions and constraints,
  not just the UI.
- **Email** is transactional and asynchronous: DB triggers/functions enqueue rows into
  `email_outbox` (with UNIQUE idempotency keys); an Edge Function delivers them.

```
src/
  app/routes/{auth,volunteer,coordinator}/   # pages
  components/{layout,shared,ui,opportunities}/
  features/{auth,claims,opportunities,volunteer,coordinator,recognition,locations}/
  lib/{supabase,constants,utils,business-rules,sample-data}
supabase/
  migrations/00001..00014
  functions/{process-email-outbox,process-waitlist-offers,enqueue-daily-duties}
  seed.sql
```

---

## Installation & Local Development

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment
```bash
cp .env.example .env
```
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-publishable-key
```
> Never put the `service_role` secret in `.env` or any `VITE_` variable. The browser
> uses the anon key only, protected by RLS.

Without Supabase env vars the app runs in **demo mode** with fictional sample data
(`src/lib/sample-data.ts`) and a demo role switcher — useful for offline UI review.

### 3. Apply database migrations & seed
Migrations live in `supabase/migrations/` and MUST be applied in order:
1. `00001_core_schema.sql` — tables, constraints, indexes, profile trigger.
2. `00002_views.sql` — `opportunity_with_counts`, `coverage_summary`, `leaderboard_view`, `my_shifts_view`.
3. `00003_functions.sql` — `claim_opportunity`, `unclaim_opportunity`, `join_waitlist`, `generate_from_template`, `assign_role`.
4. `00004_rls_policies.sql` — RLS policies for all tables.
5. `00005_email_infrastructure.sql` — `email_preferences`, outbox helper, waitlist accept/decline/leave, triggers.
6. `00006_phase6_features.sql` — open-shift alerts, `coverage_heatmap`, template preview, eligibility-aware `advance_waitlist`.
7. `00007_phase7_security_hardening.sql` — `my_shifts_view` scoped to `auth.uid()` + capacity columns; anon revoked on coordinator/private views; view write-grants stripped.
8. `00008_opportunity_lifecycle.sql` — past-date checks, lifecycle sync and the automated completion sweep. Enable `pg_cron` first.
9. `00009_portal_qa_fixes.sql` — RPC grants, concurrent claims, waitlist transitions, restricted Duty eligibility, coverage and reminder fixes.
10. `00010_match_day_coverage.sql` — flexible one-off and recurring coverage, atomic multi-slot booking, half-hour reporting and grouped notifications.
11. `00011_training_badges.sql` — verified reusable training badges and eligibility across Duties that accept the same badge.
12. `00012_club_locations.sql` — club fields, Harry Graham Park marshalling zones and corrected venue labels.
13. `00013_staff_access.sql` — admin-only account search, audited role changes and last-admin protection.
14. `00014_volunteer_recognition.sql` — replaces the leaderboard with session-based badges and scheduled monthly awards.
15. `00015_hourly_coverage.sql` — switches new flexible coverage and reporting to one-hour slots and preserves existing half-hour bookings.
16. `00016_roster_attendance.sql` — records verified attendance and excludes new no-shows and unreviewed bookings from recognition.
17. `00017_duty_team_priority.sql` — adds optional Duty team allocation and checks for overlap with the team’s match window.
18. `00018_coordinator_attendance.sql` — retires Team Priority and adds staff-only attendance summaries.
19. `00019_opportunity_change_notices.sql` — queues notices for edited bookings, cancels bookings when the opportunity is cancelled, and blocks early Duty completion.
20. `00020_skill_badges_and_applications.sql` — adds the catalogue and review queues while preserving existing skills, bookings and waitlist places.
21. `00021_book_on_application_approval.sql` — books approved applicants and queues confirmation in the same transaction.

```bash
npx supabase db push        # apply migrations to the linked project
# Optional fictional demo data (demo/staging only):
psql "$DATABASE_URL" -f supabase/seed.sql
```

### 4. Run
```bash
npm run dev        # dev server
npm run build      # production build (tsc + vite)
npm run preview    # preview the build
npm run lint       # ESLint
npm test           # Vitest unit tests
```

---

## Email Configuration

Email is **email-only** (no SMS/push). Provider credentials are server-side only.

1. Set Edge secrets:
   ```bash
   npx supabase secrets set \
     SMTP_USER=<smtp-account> \
     SMTP_PASS=<smtp-password> \
     EMAIL_FROM="Figtree FC <authorized-sender@your-domain>" \
     CRON_SECRET=<long-random-string>
   ```
   Defaults are Gmail SMTP on TLS port 465. Set `SMTP_HOST` and `SMTP_PORT` for a compatible SMTP service. Set `EMAIL_DEV_MODE=true` to pause outbox delivery while keeping queued messages. Supabase Auth email has its own SMTP configuration.
2. Deploy functions (the CRON_SECRET header is the auth gate; functions fail closed without it):
   ```bash
   npx supabase functions deploy process-email-outbox --no-verify-jwt
   npx supabase functions deploy process-waitlist-offers --no-verify-jwt
   npx supabase functions deploy enqueue-daily-duties --no-verify-jwt
   ```
3. Schedule `pg_cron` jobs that POST with header `x-cron-secret: <CRON_SECRET>`:
   - `process-email-outbox` every 2 min, `process-waitlist-offers` every 15 min,
     `enqueue-daily-duties` hourly. See `docs/EMAIL_SETUP.md` for exact SQL.

Idempotency keys prevent duplicate sends; a failed send never rolls back a claim.

---

## Deployment

- **Database**: Supabase project. Apply migrations 00001–00014 in order. Load demo
  seed only in demo/staging.
- **Auth**: set the production Site URL and redirect URLs (e.g.
  `https://your-domain/auth/callback`) in Supabase Auth settings and verify an emailed link containing the `next` query parameter preserves the requested portal.
- **Frontend hosting**: Cloudflare Pages, Netlify or Vercel.
  - Build command `npm run build`, output dir `dist`.
  - SPA fallback is provided: `public/_redirects` (Netlify/Cloudflare) and
    `vercel.json` (Vercel) so deep links/refresh resolve to `index.html`.
  - Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as host env vars.
- **First admin**: have the designated administrator sign up and verify their email.
  The Supabase project owner then promotes exactly that profile by account UUID in
  the SQL Editor. After this bootstrap, manage roles in the app.

### Hosting costs & limitations
The live frontend uses Vercel, with one Supabase project and a configurable SMTP
sender. For a short personal judging demo that meets the Vercel Hobby terms,
the provider subdomain, free plans and an existing SMTP account can cost
**US$0/month** within their limits. For a club-operated deployment, budget
**US$45/month before extras** for Vercel Pro and Supabase Pro at their starting
prices. This assumes one Vercel team, one Supabase project and an existing SMTP
account. Check additional seats, usage, taxes, domain renewal and SMTP charges
before moving the service to club accounts. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Vercel Pro](https://vercel.com/docs/plans/pro-plan) · [Supabase pricing](https://supabase.com/pricing)

---

## Club Administration

- **Staff Access**: An administrator opens **Club Setup → Staff Access**. The
  initial list shows staff. Search by email or name to find a volunteer, then
  select and confirm **Coordinator**, **Administrator** or **Volunteer**. Staff
  use the coordinator sign-in page with their existing account.
- Role changes require a verified account for staff access, preserve at least one
  verified administrator and record the actor, target, old role, new role and time
  in `staff_role_audit`. Database permissions follow the new role immediately.
  An open app refreshes its displayed role on focus or within 30 seconds while visible.
- **Configuration**: Admins manage locations, seasons and categories; coordinators view.
- **Recognition**: Silver at 1 completed session, Gold at 5, Platinum at 10.
  Staff record attendance on completed Jobs and Duties before they earn credit.
  No-shows and unreviewed bookings are excluded. Existing completion credits
  are preserved. Review the prior month’s attendance before the first-day award
  run. The opportunity list shows attendance beside completed statuses, and
  rosters show each volunteer’s reviewed bookings over the last 90 days. Slots within the same
  flexible coverage window count once per volunteer. On the first day of the
  month after 2 am Sydney time, the scheduled job awards the previous month’s
  leaders, records every tie and queues one email per recipient.

## Data Export & Handover

- Coordinators can export opportunities/rosters to CSV from the console (necessary
  fields only, injection-safe).
- Database backup/export uses Supabase's tooling (`pg_dump` or Dashboard export).
- Keep source in a club-controlled repository; the club should own the Supabase,
  hosting and domain accounts. Rotate credentials and remove former admins' access on
  handover.

---

## Known Limitations

- Flexible coverage uses open sign-up and individual slot withdrawals in My Shifts.
  Existing half-hour slots remain bookable. Recurring templates with half-hour
  start or end times must be edited to whole hours before generating new dates.
  Restricted approval and waitlists are available on ordinary fixed Duties.
- Coordinators can use separate configurable categories and locations for Club Marshal,
  Team Marshal and Match Day Supervisor Duties. Weekly team rotation remains manual.
  For a restricted fixed Job or Duty, choose a skill badge from the catalogue
  or leave the badge blank. Volunteers can apply either way. The coordinator reviews each
  application, sees whether the badge is held, and can approve or decline with a note.
  Approval books an available place and queues a confirmation email. If booking fails,
  the application remains pending.
  Skill badges appear on profiles. Admins can remove unused badges or archive a badge
  with requests, links, or awards so those records are preserved.

The starting catalogue includes Mowing Badge, Pitch Line Marking, Field Equipment
Setup, Team Marshal Induction, Match Day Supervisor Induction, Canteen Induction,
BBQ Induction, and First Aid Verification. These are club verification labels with
requirements staff can edit. [Figtree FC procedures](https://figtreefc.majestri.com.au/resources) · [Figtree FC roles](https://www.figtreefc.com.au/committee) · [Football Australia volunteer onboarding](https://footballaustralia.com.au/sites/ffa/files/2023-12/FA%20National%20Focus%20Group%20club%20presentation%20recruitment%20%26%20on-boarding.pdf#page=23)
- **Live end-to-end flows are now covered by `npm run test:e2e`.** The harness
  provisions temporary Volunteer/Coordinator/Admin auth users, obtains real JWTs via
  the password grant, and exercises sign-in, browse, create, claim, duplicate-claim,
  capacity, overlap, waitlist join/offer/accept, unclaim, self-elevation block, RLS
  denials, heatmap, and idempotent template generation against the live API — then
  tears everything down. It requires a direct `DATABASE_URL` (Postgres) to provision
  users; set it in the environment. The manual `docs/TESTING_CHECKLIST.md` remains
  useful for UI-level checks.
- **Email** uses the configured SMTP service. Verify the sender, credentials,
  delivery quota and inbox delivery before release.
- **Bundle size**: routes load on demand. Vite still flags the shared entry chunk
  (~653 kB minified, ~195 kB gzip).
- **Demo mode** uses fictional data and a client-side role switch; it is for UI review
  only and must not be used as a security boundary (production uses RLS).
