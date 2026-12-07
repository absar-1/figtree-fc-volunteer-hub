# Figtree FC Volunteer Hub

A mobile-first volunteer coordination portal for Figtree Football Club (Figtree FC).
Coordinators publish volunteer **Jobs** (fixed tasks with a due date) and match-day
**Duties** (time-window shifts); volunteers browse opportunities, receive matched
suggestions, and claim or join a waitlist with minimal friction. The goal is to get
more people onto the sideline on match day.

> Status: Portal QA fixes are available locally. Apply the latest migration and
> deploy the matching frontend and email worker to an isolated environment
> before repeating the live acceptance checks.

---

## Features

**Volunteer portal**
- Browse, search and filter opportunities (type, category, location, availability, date range).
- Job vs Duty presentation with correct due-date / time-window display.
- Atomic claim / unclaim with server-enforced capacity, duplicate and Duty-overlap rules.
- "Suggested For You" — preference-based recommendations (not verified qualifications).
- My Shifts (upcoming / completed / withdrawn) and self-declared interests.
- Profile with email-notification preferences and opt-in Volunteer Recognition.
- Waitlist: join, leave, and accept/decline time-limited offers.

**Coordinator console**
- Dashboard with understaffed gaps and recent activity.
- Create / edit / cancel / complete opportunities with full validation.
- Roster view and server-validated claim removal.
- Coverage heatmap (season/date/location/category filters, upcoming-gap flag, cell drilldown).
- Recurring duty templates with preview and idempotent generation.
- Volunteer Recognition board (opt-in, non-competitive, ties grouped).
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
  migrations/00001..00009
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

- **Database**: Supabase project; apply migrations 00001–00009 in order; load demo
  seed only in demo/staging.
- **Auth**: set the production Site URL and redirect URLs (e.g.
  `https://your-domain/auth/callback`) in Supabase Auth settings and verify an emailed link containing the `next` query parameter preserves the requested portal.
- **Frontend hosting**: Cloudflare Pages, Netlify or Vercel.
  - Build command `npm run build`, output dir `dist`.
  - SPA fallback is provided: `public/_redirects` (Netlify/Cloudflare) and
    `vercel.json` (Vercel) so deep links/refresh resolve to `index.html`.
  - Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as host env vars.
- **First admin**: create via Supabase Auth, then promote with `assign_role()` (admin
  only) or a one-off `UPDATE profiles SET role='admin'` run by the project owner.

### Hosting costs & limitations
Costs depend on the current Supabase and hosting plans and on email volume — **check
current provider pricing at deployment time**. Free tiers have limits (database size,
egress, Edge Function invocations, SMTP delivery quotas) that may require upgrading.
No costs are asserted here because no production plan has been purchased/configured.

---

## Club Administration

- **Roles**: Volunteer (default), Coordinator, Admin. Elevated roles are granted only
  via `assign_role()` (admin) — public sign-up can never self-elevate.
- **Configuration**: Admins manage locations, seasons and categories; coordinators view.
- **Recognition**: volunteers opt in on their Profile; hidden by default; opt out anytime.

## Data Export & Handover

- Coordinators can export opportunities/rosters to CSV from the console (necessary
  fields only, injection-safe).
- Database backup/export uses Supabase's tooling (`pg_dump` or Dashboard export).
- Keep source in a club-controlled repository; the club should own the Supabase,
  hosting and domain accounts. Rotate credentials and remove former admins' access on
  handover.

---

## Known Limitations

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
- **Bundle size**: single ~840 kB JS chunk (no code-splitting) — non-blocking.
- **Demo mode** uses fictional data and a client-side role switch; it is for UI review
  only and must not be used as a security boundary (production uses RLS).
