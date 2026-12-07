# Figtree FC Volunteer Hub — Portal QA

Tested 7 December 2026 against local `main` at `40014d1`. **Release assessment:** address the authorization, email delivery and roster integrity failures before inviting real volunteers.

## Automated checks

- **Build and type checks passed.** Vite warned that the main JavaScript chunk is 851.90 kB minified and 236.81 kB gzip.
- **Lint passed** with zero errors and three Fast Refresh warnings.
- **Unit tests passed, 20/20.** Coverage includes recommendations, adjacent versus overlapping duty windows, recognition tiers, staffing gaps, recurrence date helpers and CSV escaping. [Unit suite](../src/lib/business-rules.test.ts)

## Database checks

**52 passed and 9 failed** across 61 assertions. Applied all eight checked-in migrations to an isolated PostgreSQL 16 instance. Fixtures supplied Supabase-style Auth roles and claim context plus a stand-in for cron registration. The tests executed the real schema, RLS policies, triggers and SQL functions. Supabase’s managed API grants and cron execution still need verification against the hosted project.

## Browser checks

**22 passed and 3 failed** across 25 interaction assertions in headless Chrome backed by a loopback-only fixture API. Separate route, dialog and viewport smoke checks covered the offline demo and configured anonymous views. The fixture API returned synthetic responses. Database assertions above independently exercised persistence and permissions.

## Hosted and email checks

- **Hosted frontend passed a public HTTP smoke check.** The Vercel root and direct `/auth/sign-in` both returned HTTP 200. The deployed commit and authenticated production workflows were unverified. [Hosted portal](https://figtree-fc-volunteerhub.vercel.app/)
- **Edge handler checks used local stubs.** Outbox, waitlist-expiry and reminder handlers rejected a missing scheduler secret with normal configuration. Authorized waitlist and reminder jobs called the expected RPCs and returned HTTP 500 on simulated RPC errors. The checked-in outbox worker failed before SMTP with credentials present and recorded a false success without SMTP credentials. No real emails were sent.

## Release blockers reproduced

1. **P0 — Role assignment fails open for anonymous callers under the tested grants.** The isolated permission assertion failed with no authenticated administrator. The database denied direct self-promotion and role-assignment requests from a signed-in Volunteer. Verify deployed RPC grants and require a valid Admin role in the function. Audit the other privileged RPCs for the same nullable-role guard. [Role assignment](../supabase/migrations/00003_functions.sql) · [RLS policies](../supabase/migrations/00004_rls_policies.sql)
2. **P0 — Configured application email fails before SMTP.** The checked-in function threw `ReferenceError: Cannot access 'html' before initialization` while preparing the message. The SMTP stub was never called. Attempt one became retryable and attempt three became dead-letter. Removing the shadowed binding in a transient in-memory diagnostic confirmed that the subsequent send path was reachable. With missing SMTP credentials and a Resend key present, the checked-in worker made zero send calls and marked the row sent. These results apply to the checked-in worker. Its deployed version is unverified. [Outbox worker](../supabase/functions/process-email-outbox/index.ts)
3. **P0 — A volunteer can concurrently claim overlapping Duties.** Both requests succeeded when they targeted different opportunities and the first claim was still uncommitted. Sequential overlap was correctly rejected. In a separate two-volunteer race for a single Duty’s final place, exactly one claim succeeded. [Claim function](../supabase/migrations/00008_opportunity_lifecycle.sql)
4. **P0 — Reopened waitlist offers disappear from the volunteer UI.** With a valid offered entry and an available place, the browser showed the general claim action instead of Accept or Decline. PostgreSQL successfully accepted a valid offer directly. A separate expiry test found that clicking accept on an expired offer rejected it but left the next eligible volunteer waiting even after the expiry function ran. [Volunteer opportunity detail](../src/app/routes/volunteer/OpportunityDetailPage.tsx) · [Offer acceptance](../supabase/migrations/00005_email_infrastructure.sql) · [Expiry and advancement](../supabase/migrations/00006_phase6_features.sql)

## Additional issues

- **P1 — Staff coverage access and history.** An authenticated Volunteer could query the coordinator heatmap in the isolated database. Completed Duties dropped out of historical coverage. The browser reproduced horizontal page overflow at 320 and 1280 px and confirmed Escape leaves the drilldown open. [Coverage SQL](../supabase/migrations/00006_phase6_features.sql) · [View grants](../supabase/migrations/00007_phase7_security_hardening.sql) · [Heatmap UI](../src/app/routes/coordinator/HeatmapPage.tsx)
- **P1 — Withdrawal and queue eligibility.** A volunteer could withdraw after a Duty started when there was no explicit cancellation deadline. The waitlist RPC accepted a join for a Duty that still had space. Explicit withdrawal deadlines and coordinator overrides passed. [Claim and waitlist functions](../supabase/migrations/00003_functions.sql)
- **P1 — Reminder and vacancy email gaps.** The reminder function queued no email for a fully staffed Duty starting within 24 hours. An ordinary withdrawal with an empty queue queued no vacancy alert. New interest-matched opportunities and opportunity cancellations did queue emails. The worker’s HTML uses relative opportunity URLs and an untokenized unsubscribe path. Isolating the render path in memory confirmed both link issues. The tokenized application route and SQL unsubscribe operation passed independently. With dev mode enabled and the cron secret absent, the outbox handler processed a request with no header. [Email infrastructure](../supabase/migrations/00005_email_infrastructure.sql) · [Vacancy broadcast](../supabase/migrations/00006_phase6_features.sql) · [Outbox worker](../supabase/functions/process-email-outbox/index.ts)
- **P1 — Auth callback waits indefinitely without a session.** The browser remained on “Validating your session…” with no recovery prompt when no session arrived. The single sign-in screen also leaves the required separate Volunteer and Coordinator entry experiences unimplemented. Actual emailed links, expiry and role redirects require hosted Auth tests. [Auth callback](../src/app/routes/auth/AuthCallback.tsx) · [Sign-in screen](../src/app/routes/auth/SignInPage.tsx)
- **P1 — Profile save shows success after a rejected write.** A controlled failed profile update produced “Profile preferences saved successfully.” The UI ignores the error returned by its profile update call. [Profile page](../src/app/routes/volunteer/ProfilePage.tsx)
- **P1 — Required roster CSV and restricted Duty approval are missing.** The browser downloaded an opportunity summary containing aggregate staffing counts. The CSV omits volunteer names and per-claim statuses required by FR-13. FR-10’s coordinator-approved eligibility and assignment workflow is absent in the checked-in UI and SQL. [Opportunity export](../src/app/routes/coordinator/OpportunityListPage.tsx) · [Requirements](REQUIREMENTS.md)
- **P2 — Offline demo data has aged out.** Explore showed zero opportunities on the test date, while My Shifts and the coordinator’s upcoming list showed November commitments. A fabricated opportunity ID opened the first sample Duty instead of showing a missing item. [Sample data](../src/lib/sample-data.ts) · [Detail hook](../src/features/opportunities/useOpportunity.ts)

## Coverage by feature

- **Auth and role routing.** Browser checks covered anonymous access to a protected page, Volunteer denial at the staff route, password sign-in with a fixture session, the magic-link request, signup submission and mismatched password validation. PostgreSQL verified Volunteer defaults even with elevated signup metadata, profile isolation, self-role update denial, normal Admin role assignment and Coordinator exclusion from an admin write. Anonymous role-assignment failure is listed above. Real sessions, signup confirmation, sign-out, refresh/expiry and inbox redirects remain open.
- **Opportunity discovery and My Shifts.** Browser checks loaded Job and Duty fixtures, filtered the results by search, rendered date/duration/location, and displayed a successful fixture claim in My Shifts. Separate demo checks opened the filter controls and primary volunteer routes at widths from 320 to 1280 px. All filter combinations, live data and a complete mobile accessibility pass remain open.
- **Claims, withdrawal and lifecycle.** Browser confirmation sent claim and withdrawal RPCs. PostgreSQL passed duplicate, capacity, sequential overlap, adjacent Duty, started Duty claim denial, cancelled/completed denial, own claim withdrawal, withdrawal history, reopening, another volunteer’s claim denial, explicit deadline and automated completion function checks. Concurrent overlap and implicit deadlines failed as described above. The real cron schedule was outside the local SQL test.
- **Coordinator and Admin operations.** Browser smoke opened the dashboard, list, create form, volunteer directory, heatmap, templates, recognition and all configuration routes. Staff dashboard also rendered fixture staffing counts. PostgreSQL passed Job create/edit, Duty create, roster read, coordinator removal, completion, cancellation, minimum staffing and invalid capacity, plus Admin location create/edit, category creation, season creation and invalid season dates. Full browser mutation journeys for coordinator and admin forms, all directory search cases and deployment permissions remain open.
- **Open-shift alerts, reminders and preferences.** SQL passed interest persistence, matching new-opportunity queueing, cancellation queueing, token unsubscribe and suppression of subsequent matching alerts after opt-out. Browser checks submitted interests and a profile update. Fully staffed reminders, normal vacancy broadcasts, transport and unsubscribe link defects are listed above. Inbox delivery and production preference settings remain open.
- **Recommendations and recognition.** The unit suite passed eligibility, overlap, capacity, date and tie-grouping checks. Browser fixtures rendered recognition together for two names with the same count. SQL verified the default hidden state, opt-in completed count and removal on opt-out. Full browser recommendation filtering and deployed role visibility remain open.
- **Coverage heatmap.** Browser fixtures rendered an upcoming gap and opened drilldown. PostgreSQL returned the view for staff. Role visibility, historical coverage, layout and keyboard dismissal failed as described above. All combinations of venue, category, season and date filters remain open.
- **Recurring templates.** The browser loaded a template, showed preview data and submitted generation. PostgreSQL generated dated instances, skipped duplicates on a repeated run, and preserved an independently edited instance after template edits and regeneration. Concurrent generation and Sydney daylight-saving transitions remain open.
- **Waitlist.** The browser sent join and leave requests. SQL verified join for full Duties, duplicate denial, creation of an offer after withdrawal, offer acceptance, decline advancing to the next volunteer, rejection of expired offers and voluntary leave while waiting. The reopened offer screen, joining an available Duty and advancement after an expired accept failed. Live notice delivery and time-based scheduling remain open.

Production testing still needs designated Volunteer, Coordinator and Admin test accounts, approved recipients and a disposable Supabase target for write and concurrency tests. The hosted checks in this run were read-only. Testing made no application-code, migration or production-data changes.

## Local fix verification

The above sections record the original findings. The fix revision adds
[`00009_portal_qa_fixes.sql`](../supabase/migrations/00009_portal_qa_fixes.sql)
and corresponding portal changes. The isolated database retest applied all nine
migrations and passed 71 assertions, including denial of anonymous role assignment,
both claim races, waitlist advancement, reminder and vacancy queueing, staff heatmap
access, and restricted Duty approval and assignment. Browser fixture retests passed
the reopened offer, rejected profile write, auth recovery, coordinator sign-in,
heatmap layout and Escape dismissal, and roster CSV checks. The outbox worker passed
12 checks with a simulated SMTP transport. Use the rollout section in
[DEPLOYMENT.md](DEPLOYMENT.md) to verify the hosted revision, real Auth and inbox
delivery after applying the changes to staging.
