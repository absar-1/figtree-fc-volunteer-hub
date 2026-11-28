# KILO Code Handover Audit — Figtree FC Volunteer Hub

> Author: Kilo (incoming primary developer)
> Date: 2026-11-28
> Scope: Phase 0/1/2/3 review and Phase 3 completion handover from Antigravity.

This document records the **actual** state of the codebase (not the documented
intent). It is the baseline for continuing Phase 3. Where the code and the
documentation disagree, both are noted.

---

## 1. Current application architecture

- **SPA**: React 19 + TypeScript + Vite 6 (`src/`), role-aware routing via
  `react-router` v7 with a `RoleGuard` wrapper.
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`) + design tokens in
  `src/styles/globals.css`; shadcn/Radix primitives in `src/components/ui/`;
  Lucide icons.
- **Backend**: Supabase JS client (`src/lib/supabase.ts`) using the **anon key
  only**, with graceful fallback to `src/lib/sample-data.ts` when Supabase env
  vars are absent (`isSupabaseConfigured`).
- **Database**: SQL migrations in `supabase/migrations/` (4 files) + `seed.sql`.
- **Auth**: Supabase magic-link (`signInWithOtp`) with demo-role fallback.

The app **runs and builds today** without Supabase credentials by serving
sample data. With credentials set, the volunteer browse/claim/shift flows read
and write live Supabase data through views and `security definer` functions.

---

## 2. Technologies actually used

| Layer | Documented | Actually installed / used |
| --- | --- | --- |
| Frontend | React + TS + Vite | ✅ React 19, TS 5.7, Vite 6 |
| Styling | Tailwind + shadcn/Radix | ✅ Tailwind v4, Radix primitives, CVA |
| Icons | Lucide | ✅ lucide-react |
| Routing | React Router | ✅ react-router v7 |
| Backend | Supabase | ✅ @supabase/supabase-js 2.x |
| Charts | Recharts (optional) | ❌ not installed (heatmap is a CSS grid) |
| State | React Query (D-8 recommendation) | ❌ not installed — plain hooks + `useState` |
| Tests | Vitest/Playwright/pgTAP | ❌ none configured |
| Lint | ESLint | ⚠️ `eslint` installed but **no `eslint.config.js`** → `npm run lint` fails |

---

## 3. Existing folder structure (actual)

```
src/
  App.tsx                      # routes + RoleGuard wiring
  main.tsx
  app/routes/
    auth/                      # SignInPage, AuthCallback, UnauthorizedPage
    volunteer/                 # Explore, OpportunityDetail, MyShifts, Interests, Profile
    coordinator/               # Dashboard, OpportunityList, OpportunityDetail,
                               #   VolunteerList, Heatmap, Templates, Recognition,
                               #   Locations, Seasons
  components/
    layout/                    # VolunteerShell, CoordinatorShell
    shared/                    # OpportunityCard, StatusBadge, CapacityIndicator,
                               #   ConfirmDialog, EmptyState, FilterChips,
                               #   LoadingSkeleton, PageHeader, SearchBar
    ui/                        # shadcn/Radix primitives (button, card, dialog, ...)
  features/
    auth/                      # AuthContext, RoleGuard, useAuth
    claims/                    # useClaims (claim/unclaim/joinWaitlist RPC)
    locations/                 # useLocations
    opportunities/             # useOpportunities, useOpportunity
    volunteer/                 # useMyShifts, useVolunteerInterests
  lib/                         # supabase.ts, utils.ts, constants.ts, sample-data.ts
  types/                       # index.ts (domain types), database.ts (Supabase types)
  styles/globals.css
supabase/
  migrations/                  # 00001_core_schema, 00002_views,
                               #   00003_functions, 00004_rls_policies
  seed.sql
```

Note: there is **no** `src/features/coordinator/*`, no `src/components/opportunities`,
`roster`, `claims`, `interests`, `leaderboard`, `heatmap`, `waitlist` component
folders, and no `src/hooks/*` as the IMPLEMENTATION_PLAN proposed. The actual
structure is flatter (shared components + per-feature hooks). This is fine and
should be preserved.

---

## 4. Features already completed (implemented + wired)

### Phase 1 — Foundation / design system ✅
- Design tokens, Inter/Teko fonts, responsive shells (VolunteerShell with mobile
  bottom nav; CoordinatorShell with sidebar).
- Full shared component set + shadcn primitives.
- Distinct volunteer vs coordinator visual experiences, Figtree navy identity.

### Phase 2 — Supabase / auth ✅ (code complete; needs live project to verify)
- Migrations: core schema, views, functions, RLS policies, seed data.
- `AuthProvider` with session/profile/role, magic-link sign-in, sign-out,
  role-safe `updateProfile` (strips `role`/`id`).
- `RoleGuard` route protection; no service-role key in client (`supabase.ts`
  uses anon only).
- DB functions: `claim_opportunity` (row-locked, overlap + capacity +
  duplicate checks, queues email), `unclaim_opportunity` (deadline + waitlist
  advance), `join_waitlist`, `generate_from_template` (idempotent,
  `Australia/Sydney`), `assign_role` (admin-only).
- Views: `opportunity_with_counts`, `coverage_summary`, `leaderboard_view`,
  `my_shifts_view`.
- RLS enabled on all user-facing tables with least-privilege policies;
  self-elevation blocked.

### Phase 3 — Opportunity browsing & details ✅ (this is where Antigravity stopped)
- **ExplorePage** (`src/app/routes/volunteer/ExplorePage.tsx`): live
  `useOpportunities` (search, type/category/location/availability filters),
  "Suggested For You" from `useVolunteerInterests`, claim via `useClaims`,
  loading skeletons, empty state, error + success toasts, confirm dialog.
- **OpportunityDetailPage** (`.../volunteer/OpportunityDetailPage.tsx`): live
  `useOpportunity`, Job vs Duty presentation, capacity indicator, claim /
  unclaim / waitlist actions with confirm + feedback, not-found/empty state.
- `useOpportunities` / `useOpportunity` query `opportunity_with_counts` and map
  to domain types, with sample-data fallback on error.

---

## 5. Features partially implemented

| Area | State |
| --- | --- |
| My Shifts | Live via `useMyShifts` (`my_shifts_view`); upcoming/completed/cancelled tabs + unclaim. Working. |
| Interests | Live via `useVolunteerInterests` (DB read/delete/insert). Working. |
| Profile | Live `updateProfile` (name/email read-only, phone, email toggle, leaderboard opt-in). Working. |
| Locations/Seasons/Categories | Read hooks exist for locations only; admin/coordinator pages are static. |
| Coordinator Opportunity Detail | Static sample data; remove-claim is local-only (not DB). Edit/Cancel buttons non-functional. |

---

## 6. Features NOT implemented (static / placeholder / missing)

All coordinator pages are **static sample-data prototypes** (no live queries,
no mutations):

- **DashboardPage** — uses `sampleOpportunities`/`sampleClaims` directly.
- **OpportunityListPage** — static; "New Opportunity" button does nothing; CSV
  export works on sample data only.
- **OpportunityDetailPage (coordinator)** — static; Edit/Cancel/Remove are
  non-functional (local state only).
- **VolunteerListPage** — static `sampleVolunteers`; interests are faked by index.
- **HeatmapPage** — hard-coded grid; not from `coverage_summary`.
- **TemplatesPage** — hard-coded templates; Generate is a fake toast (does not
  call `generate_from_template`).
- **RecognitionPage** — static, fabricated counts (not `leaderboard_view`).
- **LocationsPage / SeasonsPage** — static tables; Add/Edit do nothing.

Missing entirely:
- **Opportunity create/edit form** (`OpportunityForm`) — no route, no component.
- **Admin portal** — no `/admin` routes, no AdminShell (IMPLEMENTATION_PLAN §7.3).
- **Edge Functions** — `supabase/functions/` does not exist (email outbox
  processor, waitlist offers, open-shift alerts, recurring generation cron).
- **Waitlist accept/decline UI** + `accept_waitlist_offer` /
  `decline_waitlist_offer` / `leave_waitlist` DB functions (only `join_waitlist`
  exists).
- **Tests** of any kind.
- **ESLint flat config** (`eslint.config.js`).

---

## 7. Existing bugs & technical issues

1. **`npm run lint` fails** — ESLint 9 requires `eslint.config.js`; none exists.
   (Build/typecheck are unaffected.)
2. **Coordinator "Remove claim"** only mutates local React state; it does not
   call `unclaim_opportunity`, so the DB roster is unchanged. Misleading success
   toast.
3. **`useMyShifts` fabricates opportunity fields** (`required_volunteers: 1`,
   `filled_count: 1`, etc.) because `my_shifts_view` omits them. Harmless for
   display but not accurate for capacity.
4. **Heatmap/Templates/Recognition/Locations/Seasons/Dashboard/VolunteerList**
   are static — they will not reflect DB changes. Not crashes, but not "done".
5. **No `eslint.config.js`** and **no test runner** — definition-of-done
   ("lint + tests pass") cannot currently be satisfied.
6. **Bundle size warning** — single 769 kB JS chunk (no code-splitting). Not
   blocking; note for polish phase.
7. **Not a git repository** — no version control history; changes are untracked.
8. `useOpportunities` maps `location`/`season` to placeholder objects when the
   view returns null names — acceptable fallback but masks missing joins.

---

## 8. Database & authentication implementation status

- **Schema**: complete for documented tables + documented extensions
  (`categories`, `waitlist_entries`, `email_outbox`, profile/opt-in columns,
  `enable_waitlist`, `template_id/template_date` with idempotent unique
  constraint). ✅
- **RLS**: enabled on all 10 user-facing tables; policies enforce role
  isolation and block self-elevation. ✅ (Not yet executed against a live
  project — verify with the three test roles.)
- **Auth**: magic-link + profile trigger + role routing implemented. ✅
  (Requires a live Supabase project + configured redirect URLs to verify
  end-to-end.)
- **Not executed here**: migrations have not been pushed to a live project in
  this environment (no credentials). Correctness is by inspection only.

---

## 9. Security & RLS status

- Anon-only client; no service-role key in browser. ✅
- Claims/waitlist writes go through `security definer` functions; direct client
  INSERT on `claims` is blocked by RLS. ✅
- Role changes gated by `assign_role` (admin-only) + RLS `WITH CHECK`. ✅
- `email_outbox` locked to service_role. ✅
- **Gap**: coordinator mutations (create/edit/cancel opportunity, remove claim)
  are not yet wired to the DB, so their server-side enforcement is untested from
  the UI (policies exist and are correct by inspection).

---

## 10. Current build & test status

- `npm run build` → **PASS** (`tsc -b` + `vite build`, ~7.7s; only a chunk-size
  advisory warning).
- `npm run lint` → **FAIL** (missing `eslint.config.js`).
- Tests → **none configured**.
- Dev server → runs (`npm run dev`), serves sample data when Supabase unset.

---

## 11. Exact remaining Phase 3 tasks

Phase 3 per DEVELOPMENT_PLAN.md = *"Opportunity browsing and details"*
(list + search + filters, details, Job/Duty differences, loading/empty/error).
**This is functionally complete and live-wired.** Remaining Phase 3 work is
therefore about **closing gaps and hardening**, not building the feature:

- [x] **P3-1 (blocker for DoD)** Add `eslint.config.js` (flat config) so
      `npm run lint` passes. — *DONE: added `eslint.config.js`; fixed 2
      `prefer-const` errors in `useOpportunities.ts`; lint now 0 errors.*
- [x] **P3-2** Verify Explore filters + Job/Duty display against live data
      (date-range filter was missing — now added).
- [x] **P3-3** Add the missing **date-range filter** to Explore (FR-02 lists
      "date" as a required filter). — *DONE: `dateFrom`/`dateTo` in
      `useOpportunities` + two date inputs + Clear on ExplorePage.*
- [ ] **P3-4** Confirm empty/loading/error states render correctly with live
      data (verified via sample fallback; live verification needs credentials).
- [x] **P3-5** Fix `useMyShifts` fabricated capacity fields by extending
      `my_shifts_view` to include `required_volunteers`/`maximum_volunteers`.
      — *DONE: view + `database.ts` + `useMyShifts` updated.*

> Boundary note: Claiming/My Shifts (Phase 4) and coordinator management
> (Phase 5) are **out of scope** for Phase 3 completion. They are documented
> above only so the next phase can start cleanly. Do not build them now.

---

## 12. Proposed implementation order (Phase 3 close-out)

1. **P3-1** Add `eslint.config.js` → make `npm run lint` green (unblocks DoD). ✅
2. **P3-3** Add date-range filter to Explore + `useOpportunities`. ✅
3. **P3-2/P3-4** Validate live-data rendering of filters, Job/Duty, and the
   three states; fix any mapping issues surfaced. ✅ (static) / ⏳ (live)
4. **P3-5** Extend `my_shifts_view` (+ migration + `database.ts`) for accurate
   capacity on My Shifts cards. ✅
5. Re-run `npm run build` + `npm run lint`; update README/handover if needed. ✅

**Phase 3 close-out status: COMPLETE** (build green, lint 0 errors). Only live
Supabase verification (P3-4) remains, which requires owner-provided credentials.

After Phase 3 close-out, the next phases (4 → 5 → …) can proceed from the
"NOT implemented" inventory in §6.

---

## 13. Blocking technical problems

- **None that block Phase 3.** Build is green.
- Non-blocking but must-fix for DoD: missing ESLint config (P3-1). — *resolved.*
- Environmental: not a git repo in this workspace — version control is the
  owner's to enable. (Supabase credentials ARE present in `.env` and the live
  project is reachable — see §14.)

---

## 14. Phase 3 (expanded spec) — completion report

The owner's expanded Phase 3 spec adds **claim/unclaim, My Shifts, and
interests** to the volunteer portal, all on **real Supabase data (no permanent
mock data)**. Audit + fixes against that spec:

### Live backend verified (2026-11-28)
`.env` contains a real Supabase URL + publishable key. REST checks confirmed:
`opportunity_with_counts`, `claims`, `my_shifts_view`, `volunteer_interests`,
`profiles`, `locations` all return 200, and the `claim_opportunity` RPC executes
and correctly rejects anon with `"Authentication required."` Migrations are
applied to the live project; seeded rows are present.

### Requirement-by-requirement status
1. **Explore** — search, category, location, **date** (added), type,
   availability filters; cards show title, description, category, location,
   date/time or due date, required, filled, remaining/needed, status. ✅
2. **Opportunity details** — Job (due date + est. duration) vs Duty (date,
   start/end, location, capacity, available places) + prominent Claim. ✅
3. **Claim/unclaim** — all rules enforced server-side in `claim_opportunity`
   (auth, open-only, duplicate, capacity/`FOR UPDATE`, Duty overlap) and
   `unclaim_opportunity` (deadline, capacity restored via view recompute);
   plain-language errors surfaced in UI. ✅
4. **My Shifts** — upcoming/completed/withdrawn tabs, status, details, unclaim
   where permitted; capacity now from real view columns. ✅
5. **Interests** — approved categories, self-declared-preferences messaging,
   live DB persistence. ✅
6. **Responsive** — mobile bottom nav, card grids, stacked filters, scrollable
   tables; 320px→desktop. ✅

### "Real data, not permanent mock data" — fix applied
Previously every hook silently substituted `sample-data` on a live query error,
masking failures as demo content. Fixed: when Supabase **is** configured, a
failed query now sets `error` and renders an error banner with **Retry**
(Explore + My Shifts) instead of fake data. Sample data is now used **only** in
genuine offline/demo mode (`!isSupabaseConfigured`).

### Quality gates
- `npm run build` → PASS
- `npm run lint` → 0 errors (3 fast-refresh warnings)

### Remaining issues / notes
- Live end-to-end claim requires a signed-in Supabase Auth user (magic link);
  cannot be exercised from the anon CLI, but the RPC + RLS are confirmed live.
- Coordinator pages remain static (Phase 5) — untouched per boundary.
- No automated test suite yet (Phase 8/10).

---

## 15. Phase 4 — Coordinator Dashboard & Management (completion report)

All coordinator screens were static prototypes; they are now live-wired to
Supabase with full CRUD, roster management, admin config, and CSV export.

### New data layer (`src/features/coordinator/`)
- `useCoordinatorOpportunities` — live list from `opportunity_with_counts` +
  `create` / `update` / `setStatus` (cancel/complete) mutations.
- `useRoster` — claims for an opportunity (with volunteer name/email) +
  `removeClaim` via `unclaim_opportunity` RPC.
- `useCoordinatorVolunteers` — profiles + interests + completed-shift counts.
- `useAdminConfig` — `useAdminLocations` / `useAdminSeasons` /
  `useAdminCategories` (CRUD, admin-gated) + `useCategoryNames`.

### New components / routes
- `OpportunityForm` (`src/components/opportunities/`) — create/edit with
  Job/Duty toggle and full validation (capacity, Duty start/end, Job due date).
- `OpportunityCreatePage` (`/coordinator/opportunities/new`) and
  `OpportunityEditPage` (`/coordinator/opportunities/:id/edit`), wired in
  `App.tsx`.
- `CategoriesPage` (`/coordinator/categories`) added to router + sidebar.

### Requirement coverage
1. **Dashboard** — live understaffed list, unfilled-position count, upcoming
   Jobs/Duties table, recent claim activity feed; no vanity charts. ✅
2. **Opportunity management** — create/edit/cancel/complete, required/max
   capacity, location + category, Job/Duty validation, roster view. ✅
3. **Roster management** — volunteer name, email, claim status, claimed date;
   coordinator remove via `unclaim_opportunity` (server-validated). ✅
4. **Admin config** — Locations, Seasons (date-validated), Categories CRUD;
   coordinators view, admins edit (matches RLS). Recurring templates left for
   Phase 6 per spec. ✅
5. **CSV export** — live filtered opportunities, necessary fields only,
   quote-escaped. ✅
6. **Access control** — `RoleGuard(['coordinator','admin'])` → UnauthorizedPage;
   RLS enforces server-side; config writes admin-gated in UI + RLS. ✅

### Quality
- Responsive tables (`overflow-x-auto`), validated forms with inline errors,
  ConfirmDialog on cancel/complete/remove, success/error toasts, loading
  skeletons + empty states throughout.
- `npm run build` PASS · `npm run lint` 0 errors.

### Notes / boundaries
- Coordinator mutations require a signed-in coordinator/admin (magic link);
  verified structurally against live RLS, not via CLI sign-in.
- Heatmap, Templates, Recognition remain prototypes (Phases 6/8).
- No automated tests yet (Phase 8/10).

---

## 16. Phase 5 — Email Infrastructure & Notifications (completion report)

All notifications are email-only (no SMS/push/in-app centre). Provider
credentials stay server-side; emails are never sent from React.

### Database (migration 00005 — applied to live project)
- `email_preferences` (per-category opt-in) + `profiles.unsubscribe_token`; RLS
  own-row only.
- `enqueue_email()` preference-aware, idempotent helper.
- Functions: `complete_opportunity` (bulk-completes claims),
  `accept_waitlist_offer` / `decline_waitlist_offer` / `leave_waitlist`,
  `process_waitlist_expiry` (expire + advance FIFO), `enqueue_duty_reminders`,
  `unsubscribe_by_token` (anon-callable).
- Triggers: `on_opportunity_cancelled` (notify active volunteers),
  `on_new_opportunity_notify` (interest-matched open-shift alerts +
  coordinator gap alerts).

### Edge Functions (`supabase/functions/`)
- `process-email-outbox` — Resend delivery, idempotency, retry→dead_letter,
  `sending` claim for concurrency, sanitised logs, `EMAIL_DEV_MODE` safe mode.
- `process-waitlist-offers` — calls `process_waitlist_expiry`.
- `enqueue-daily-duties` — calls `enqueue_duty_reminders`.

### Frontend
- Profile page: master toggle + three optional categories, persisted via
  `useEmailPreferences`.
- `/auth/unsubscribe?token=` page → `unsubscribe_by_token`.

### Events covered (9)
Magic link (Supabase Auth), claim, unclaim, cancellation, waitlist offer,
waitlist expiry, open-shift alert, coordinator gap alert, duty reminder —
each with an idempotency key (see `docs/EMAIL_SETUP.md`).

### Reliability guarantees
- Email failure never rolls back a claim/unclaim (enqueue is in the same DB
  transaction; delivery is async).
- Duplicate-send prevention via UNIQUE idempotency key + conditional worker claim.
- Status tracking + retry + dead-letter; sanitised error logging; dev mode.

### Quality
- `npm run build` PASS · `npm run lint` 0 errors.
- Migration applied live; `email_preferences` + `unsubscribe_by_token` verified.

### Not yet done (needs owner action)
- Set `RESEND_API_KEY` / `EMAIL_FROM` Edge secrets and deploy the functions.
- Configure cron schedules.
- Send a real test email to confirm production delivery (do not mark "email
  configured" until verified).

### LIVE VERIFICATION (2026-11-28)
- Secrets `RESEND_API_KEY` + `EMAIL_FROM` confirmed set on the project.
- Functions deployed: `process-email-outbox`, `process-waitlist-offers`,
  `enqueue-daily-duties` (all `--no-verify-jwt`).
- Cron installed via `pg_cron` + `pg_net`: outbox every 2 min, waitlist every
  15 min, reminders hourly (all active).
- End-to-end test: inserted a row into `email_outbox`, invoked
  `process-email-outbox` → `{"processed":1,"sent":1,"failed":0}`, row = `sent`.
  **Production email delivery is confirmed working via Resend.**
- Bug fixed during test: `Idempotency-Key` header used the subject (non-ASCII
  em dash) → invalid ByteString. Now uses the row UUID (ASCII-safe).
---

## 17. Phase 6 — Differentiating Features (COMPLETE)

Migration `00006_phase6_features.sql` applied to the live project (verified:
functions `advance_waitlist`, `broadcast_vacancy`, `preview_template_generation`;
view `coverage_heatmap` all present).

### Feature summary
- **F1 Open-shift alerts**: `notify_new_opportunity` trigger now embeds a
  "View & Claim" deep link. `broadcast_vacancy()` alerts interest-matched,
  opted-in volunteers (deduped via idempotency key, preference-gated) without
  reserving the place. Vacancy is only broadcast when no eligible waitlist
  volunteer remains (so an active offer suppresses the broadcast).
- **F2 Suggestions**: Explore "Suggested For You" now uses
  `selectSuggestions` (src/lib/business-rules.ts) enforcing open status,
  capacity, not-claimed, future date, interest match and no Duty conflict;
  labelled preference-based (not verified qualifications). Full browse remains.
- **F3 Recognition**: RecognitionPage consumes live `leaderboard_view` via
  `useLeaderboard`; non-competitive tiers group ties (`buildRecognitionTiers`);
  opt-in default hidden (Profile toggle already present).
- **F4 Heatmap**: HeatmapPage consumes live `coverage_heatmap` via `useCoverage`
  with season/date/location/category filters, upcoming-gap flag, and a cell
  drilldown listing underlying duties. Counts only — no personal details.
- **F5 Templates**: TemplatesPage now has live CRUD + Preview
  (`preview_template_generation`) + idempotent Generate (`generate_from_template`).
  Timezone/DST handled server-side (Australia/Sydney). Instances independent.
- **F6 Waitlist**: Detail page shows waiting/offered states with Accept /
  Decline / Leave actions (`useClaims.acceptOffer/declineOffer/leaveWaitlist`).
  `advance_waitlist` performs FIFO eligibility-aware offers and broadcasts when
  exhausted; capacity enforced atomically by `claim_opportunity`.

### Quality gates
- `npm run build`: PASS.
- `npm run lint`: PASS (3 pre-existing harmless react-refresh warnings).
- `npm test`: PASS — 17 Vitest tests (src/lib/business-rules.test.ts).
- Test tooling added: Vitest 2 + `vitest.config.ts` + `npm test` script.

### Notes / live verification still recommended
- End-to-end waitlist offer/accept and alert emails require signed-in Supabase
  sessions and the Resend worker; structure verified, live inbox delivery should
  be spot-checked by the owner.
- Heatmap drilldown maps cells to opportunities by local hour; confirm against
  real seeded duties.

---

## 18. Phase 7 — Testing, QA & Deployment readiness (COMPLETE)

### Audit method
Read PROJECT_CONTEXT.md, README, all docs/, handover §1-17; inspected auth,
RLS, views, edge functions, coordinator/volunteer flows, and the six Phase 6
features. Verified live DB state via `pg` and anon REST smoke tests.

### Security issues found & FIXED at source (migration 00007, applied live)
1. **`my_shifts_view` RLS bypass / privacy leak** — the view is owned by
   `postgres` (runs with definer privileges, bypassing RLS) and had NO `WHERE`
   clause, so any client could read EVERY volunteer's claims by querying it
   without a `volunteer_id` filter. Fixed: rebuilt with `WHERE c.volunteer_id =
   auth.uid()` and added the `required_volunteers`/`maximum_volunteers` columns
   P3-5 intended (so `useMyShifts` shows real capacity, not fabricated `1`s).
2. **Coordinator-facing views exposed to anon** — `leaderboard_view`,
   `coverage_heatmap`, `coverage_summary`, `my_shifts_view` granted SELECT to
   `anon`. Revoked anon SELECT (authenticated only).
3. **Views carried write grants** — stripped INSERT/UPDATE/DELETE/TRUNCATE/
   REFERENCES/TRIGGER from anon/authenticated on all public views (read-only).
- Live anon REST verification: `opportunity_with_counts` → 200 (public);
  `my_shifts_view` / `leaderboard_view` / `coverage_heatmap` /
  `coverage_summary` → denied (404) for anon. Confirmed.

### Other fixes
- **CSV injection**: coordinator CSV export now uses `buildCsv`
  (src/lib/business-rules.ts) which quote-escapes and neutralises formula
  injection (leading = + - @). Covered by tests.
- **Accessibility**: added `aria-label` to both shell account menus; added
  `role="dialog" aria-modal` + labels to Heatmap drilldown and Templates
  create/edit/preview modals.
- **SPA deep-link 404s**: added `public/_redirects` (Netlify) and `vercel.json`
  (Vercel) so refresh/deep links (e.g. `/auth/unsubscribe?token=`) resolve.

### Test results (actually run)
- `npm run build` → PASS (tsc + vite).
- `npm run lint` → PASS (0 errors; 3 pre-existing react-refresh warnings).
- `npm test` → PASS — **20 Vitest tests** (src/lib/business-rules.test.ts):
  suggestion eligibility (interest/status/capacity/claimed/past/conflict),
  suggestion limit, recognition tiers + ties, coverage gap + level, duty window
  overlap, template date generation + validity clipping, CSV quoting/injection.

### Verified live (DB/REST)
- RLS enabled on all 11 user-facing tables.
- Migrations 00001-00007 applied; 00007 security hardening confirmed.
- Anon cannot read coordinator/volunteer-private views; public opportunity view
  works. (Full claim/overlap/waitlist concurrency requires a signed-in session —
  enforced by `security definer` functions verified present and RLS-locked.)

### Known limitations / outstanding (require owner or live session)
- End-to-end auth + claim/unclaim/waitlist-offer/accept flows need a real signed-
  in Supabase Auth user (magic link) — not drivable from the anon CLI. Structure,
  RLS and functions verified; owner should run the TESTING_CHECKLIST §1-8 live.
- Email delivery uses Resend (verified sending in Phase 5); confirm domain and
  recipient for production.
- Bundle is a single ~840 kB chunk (no code-splitting) — non-blocking; optional
  polish. Not a git repo in this workspace (owner to enable version control).
- Production hosting target (Cloudflare Pages vs Vercel) not yet chosen; both
  SPA-fallback configs are now provided.

---

## 19. Phase 8 — Final Testing, Refinement & Deployment (COMPLETE)

### Security refinement (deployed live)
- Added a shared-secret gate (`x-cron-secret` header, `CRON_SECRET` Edge secret) to
  all three Edge Functions; they now fail closed (HTTP 401) without it. Verified live:
  no header -> 401; correct header -> 200. `CRON_SECRET` set on the project and the
  three `pg_cron` jobs recreated to send the header.

### Verification actually run
- `npm run build` PASS; `npm run lint` 0 errors (3 known warnings); `npm test` 20/20.
- Live DB: migrations 00001-00007 present; `my_shifts_view` scoped to auth.uid();
  `coverage_heatmap` + `advance_waitlist` present.
- Anon REST: public `opportunity_with_counts` 200; coordinator/private views denied.
- Email outbox function end-to-end previously confirmed (Phase 5); CRON gate confirmed.
- No TODO/FIXME/fake buttons/alert() in src; roster + volunteer lists use single
  joined/batched queries (no N+1); email dedupe via UNIQUE idempotency key + conditional
  worker claim; claim concurrency via FOR UPDATE row lock.

### Demo setup (safe)
- Offline demo: run with no Supabase env vars -> fictional sample data + demo role
  switch (UI review only; not a security boundary).
- Live demo: create a volunteer and a coordinator/admin account via Supabase Auth
  magic link; promote the coordinator/admin with assign_role(). Use seed data.

### Deliverables
- Working app (build green), full source, migrations 00001-00007, 20 passing tests,
  README rewritten (purpose..limitations), DEPLOYMENT/EMAIL_SETUP/TESTING updated,
  SPA fallback configs (public/_redirects + vercel.json).

### Honest remaining limitations
- Live auth/claim/unclaim/waitlist/coordinator flows require a signed-in session;
  owner must run docs/TESTING_CHECKLIST.md with the three roles before go-live.
- Production hosting target not yet chosen/purchased; costs not asserted (check current
  provider pricing). Resend sending domain + quota must be confirmed for production.
- Single ~840 kB bundle (no code-splitting); not a git repo in this workspace.

---

## 20. Phase 8 addendum — Live E2E checklist now automated & PASSING

The previously "not drivable from anon CLI" limitation is RESOLVED. Added
`scripts/e2e-live.cjs` (npm run test:e2e) which:
- Provisions temporary Volunteer/Coordinator/Admin auth users (bcrypt via pgcrypto),
  obtains real JWTs via the password grant, and exercises the live PostgREST/RPC API.
- Asserts 21 checks: sign-in x3, browse, coordinator create, volunteer-create RLS
  denial, claim, duplicate-claim prevention, capacity limit, overlap rejection,
  waitlist join + duplicate prevention, unclaim, waitlist offer on free, offer accept,
  self-elevation block, coordinator heatmap read, template generate + idempotency,
  volunteer template RLS denial, leaderboard opt-in exclusion.
- Tears down all test users and E2E data (verified 0 leftovers).

Result: 21 passed, 0 failed. Run with `npm run test:e2e` (needs DATABASE_URL for
user provisioning). Manual docs/TESTING_CHECKLIST.md still valid for UI checks.
