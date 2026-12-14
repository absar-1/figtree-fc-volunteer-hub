# Deployment and Handover --- Figtree FC Volunteer Hub

## Prepare Supabase

1. Create separate staging and production projects. For a new club-owned deployment, select the specific Sydney region if the club wants its primary project data hosted in Australia. Enable `pg_cron` and `pg_net`. The [Supabase region guide](https://supabase.com/docs/guides/platform/regions) explains what this choice covers.
2. Apply the ordered migrations through `00023_early_roster_attendance.sql`. With the Supabase CLI authenticated, confirm the target and run `npx supabase link --project-ref <project-ref>`, followed by `npx supabase db push`.
3. Configure Supabase Auth with the deployed Site URL and allowed `/auth/callback` redirects for production and staging. For local sign-in, add the callback for the exact Vite origin.
4. In staging only, prepare fictional volunteers and opportunities. Have the designated administrator sign up and verify their account. The project owner can bootstrap the first admin by changing the verified profile’s role using its exact user UUID. Subsequent role changes use **Club Setup → Staff Access**.
5. Copy `.env.example` for local development or set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the frontend host. Use the publishable/anon key. Store privileged and SMTP credentials in server-side secrets.

## Frontend hosting

Production runs on Vercel. Import the club’s GitHub repository into a
club-owned Vercel project, set the build command to `npm run build` and
the output directory to `dist`. Set both public Supabase variables in the
production environment and use staging Supabase values for preview builds.
Use the checked-in `vercel.json` for direct links. Push the default branch
and verify the deployment on [the production portal](https://figtree-fc-volunteerhub.vercel.app/).
The Vite output can also be served by another static host with an SPA fallback.

## Email delivery

Supabase email settings and limits may vary by plan and configuration.
For reliable production delivery, configure an appropriate SMTP/email
provider and document its cost, sending limits and ownership. If email
delivery is not configured, the core demo must still explain sign-in
limitations clearly. See [email setup](EMAIL_SETUP.md) for worker deployment, secrets and schedules.

## Release checks and costs

Apply migrations before releasing the matching frontend. Verify the production URL, sign-in routes, booking and deadline checks, and mail delivery with approved staging addresses. Migration `00014` schedules the monthly award and the attendance workflow determines who receives credit. Use the [testing checklist](TESTING_CHECKLIST.md) to record results.

See the [README hosting estimate](../README.md#expected-hosting-cost) for free-demo assumptions and the club operating budget.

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
6. Within one hour of a staging Duty’s start, mark one active booking attended
   and another no show. Check that the marks appear while the Duty is open.
   For a Job, use one hour before its due time. After completion, check the
   attendance totals and 90-day history. Confirm that early attendance earns
   credit only after completion.
7. Edit the venue or description of a booked staging Duty. Confirm the booked
   volunteer receives an update email and their booking stays active. Cancel
   the Duty before it begins and check that the cancellation email arrives
   and the booking moves to Cancelled in My Shifts. Confirm that any early
   attendance mark is cleared and the booking is excluded from attendance.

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

See the [README hosting estimate](../README.md#expected-hosting-cost) for the demo and operating budget.
