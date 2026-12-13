# Deployment and Handover --- Figtree FC Volunteer Hub

## 1. Before deployment

-   Confirm the production Supabase project.
-   Confirm the frontend hosting provider.
-   Review current provider pricing and limits.
-   Configure email authentication and redirect URLs.
-   Apply all committed database migrations.
-   Review RLS policies and role assignment process.
-   Remove sample accounts and data that should not exist in production.
-   Prepare a separate demo dataset if required.

## 2. Environment variables

Maintain `.env.example` with placeholders. The frontend may use only
public Supabase URL and anon/publishable key.

Example:

``` env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Never put the service-role key in a `VITE_` variable or frontend source.
Store privileged secrets only in the provider's secure server-side
secret store.

## 3. Supabase setup

Document: 1. Create or access the club's Supabase project. 2. Configure
authentication provider and email settings. 3. Set allowed site and
redirect URLs. 4. Apply SQL migrations in order. 5. Load fictional demo
data only in demo/staging. 6. Create the first Admin using a secure,
documented process. 7. Verify RLS policies using Volunteer, Coordinator
and Admin test accounts. 8. Configure backups/export according to the
chosen plan.

Do not assume free-tier projects provide production-grade backup or
availability guarantees. Verify current plan details.

## 4. Frontend hosting

Production runs on Vercel. Import the club’s GitHub repository into a
club-owned Vercel project, set the build command to `npm run build` and
the output directory to `dist`. Set both public Supabase variables in the
production environment and use staging Supabase values for preview builds.
Use the checked-in `vercel.json` for direct links. Push the default branch
and verify the deployment on [the production portal](https://figtree-fc-volunteerhub.vercel.app/).
The Vite output can also be served by another static host with an SPA fallback.

## 5. Email delivery

Supabase email settings and limits may vary by plan and configuration.
For reliable production delivery, configure an appropriate SMTP/email
provider and document its cost, sending limits and ownership. If email
delivery is not configured, the core demo must still explain sign-in
limitations clearly.

## 6. Data export and club handover

Provide a documented process for: - Exporting opportunities and roster
data. - Exporting volunteer profiles/interests where authorised. -
Backing up the database. - Restoring to a new Supabase/PostgreSQL
environment. - Rotating credentials and transferring provider
ownership. - Removing access for former administrators.

Keep source code in a club-controlled GitHub organisation/repository
where possible. The club should own hosting, database and domain
accounts used for production.

## 7. Expected cost documentation

In the final submission, list: - Frontend hosting plan and expected
monthly cost. - Database/authentication plan and expected monthly
cost. - Email provider and expected monthly cost. - Domain registration
cost, if any. - Any paid third-party service. - Important free-tier
limits and upgrade triggers.

Check current prices at the time of submission. Do not rely on
hard-coded pricing copied from old documentation.

## 8. Production verification

-   Sign in as a volunteer.
-   Claim and unclaim a test opportunity.
-   Sign in as a coordinator.
-   Create an opportunity and inspect its roster.
-   Verify capacity and overlap rules.
-   Test mobile layout.
-   Verify no privileged key is exposed.
-   Verify production logs contain no unnecessary personal information.

## Phase 7 deployment notes (2026-11-28)

- SPA fallback added: `public/_redirects` (Netlify/Cloudflare Pages) and
  `vercel.json` (Vercel) so deep links and refresh resolve to index.html.
- Frontend env: only VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY (public/anon).
  Service-role and SMTP credentials belong in Supabase Edge secrets.
- Apply migrations in order on a fresh project. Edge functions: process-email-outbox, process-waitlist-offers,
  enqueue-daily-duties (deploy --no-verify-jwt); cron via pg_cron+pg_net.
- Production checklist: set Auth redirect URLs to the production origin, verify
  the SMTP sender, create the first admin via the documented bootstrap, and remove sample accounts.

## Portal QA rollout

Apply migrations through `00021_book_on_application_approval.sql` to staging before rolling out
the matching frontend. Deploy the current outbox worker with the SMTP and cron
settings in [EMAIL_SETUP.md](EMAIL_SETUP.md). Verify both sign-in entry points and
email callbacks, signed-in database access, waitlist acceptance and expiry, and
delivery of a test message with an absolute opportunity link and a working
email preferences link. Repeat the checks after production rollout.

The `volunteer-of-the-month` job is registered by migration 00014. It evaluates
Sydney time and runs once per award month. The existing outbox worker delivers
award emails. Verify the schedule and use an approved staging inbox to verify
delivery. For database-only verification, run `supabase/tests/volunteer_recognition.sql`
on a disposable database. It rolls back the awards and queued emails.

## Match-day demo

Use fictional data and approved test inboxes in an isolated staging project.
Provide judges with the staged URL, source access and distinct Volunteer and
Coordinator sign-in details through the submission channel.

1. Sign in as a Coordinator and create a Duty named **Club Marshal** at Harry
   Graham Park. Turn on **Flexible match-day coverage**. Set the next available
   Saturday, 8 am–1 pm Sydney time, with 6 required and 6 maximum per hour.
   These numbers are illustrative. Configure the target for the club’s actual
   needs. A recurring template can publish the same window on future Saturdays.
2. On a phone, open Explore as a Volunteer and select **View coverage times**.
   Book 9–11 am. Check that both hourly slots appear in My Shifts and that one
   confirmation arrives. Verify the sign-in journey separately using an emailed
   link and record the time needed to complete the booking.
3. Check Coverage as a Coordinator. The 9 and 10 am cells each show one booked
   place. With a fully staffed test hour, verify that a booking across it
   fails and leaves the other hour untouched.
4. Withdraw from the 10–11 am slot in My Shifts. Refresh Coverage and confirm
   that only that slot reopens. Open its roster and export the CSV.
5. Create a restricted Job or Duty with a skill badge. In **Skill Badges**, submit
   a request as a volunteer. Approve it in **Skills & Approvals** and check the badge
   on the volunteer profile. Apply for the opportunity with and without the badge
   using test volunteers. Verify the queue distinguishes them and approval books
   a place and queues a confirmation email. When all places are filled, verify
   the reviewer sees a capacity message and the application stays pending.
6. For a finished staging Duty, mark one volunteer attended and another a
   no-show. Check the totals beside **Completed** in Opportunities and the
   90-day history on each volunteer’s roster row. Confirm that only attended
   bookings count towards recognition.
7. Edit the venue or description of a booked staging Duty. Confirm the booked
   volunteer receives an update email and their booking stays active. Cancel
   the Duty before it begins and check that the cancellation email arrives
   and the booking moves to Cancelled in My Shifts, with no attendance impact.

The [database regression script](../supabase/tests/match_day_coverage.sql) runs
inside a transaction on a disposable PostgreSQL project with all migrations applied.
It checks booking rollback, exact withdrawal, recurring generation and badge
eligibility. Run it with `psql -v ON_ERROR_STOP=1 -f supabase/tests/match_day_coverage.sql`.

## Club handover rehearsal

Have a club administrator verify access to the repository, hosting dashboard,
Supabase project and SMTP account. Record the site origin, Auth redirects,
environment variable names, scheduled jobs and credential owners in the club's
password manager.

Take a database backup using the club-controlled account. Rehearse restoration
into a disposable project using the provider's restore process, including Auth
records and their user IDs. Reconfigure the hostname, Auth redirects, SMTP, Edge
secrets and schedules on the target. Verify account sign-in, roster counts and
CSV export before opening access or retiring the old project.

For acceptance, have a club administrator sign into each provider with their own
account, record the tested restore date and target, and confirm an Auth email
and a booking confirmation arrived at approved staging addresses. Record sender,
arrival time and outcome without copying credentials or message contents.

See [the README cost estimate](../README.md#hosting-costs--limitations) for the
demo and ongoing club budget assumptions.
