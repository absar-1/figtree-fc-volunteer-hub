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

The app can be deployed to Cloudflare Pages or Vercel: - Connect the Git
repository. - Set the build command (`npm run build`). - Set the output
directory (`dist` for Vite). - Configure environment variables. -
Configure SPA route fallback if required by the host. - Deploy and test
the production URL.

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
  Service-role key and Resend key live ONLY in Supabase Edge secrets.
- Migrations 00001-00007 applied to the live project; apply in order on a fresh
  project. Edge functions: process-email-outbox, process-waitlist-offers,
  enqueue-daily-duties (deploy --no-verify-jwt); cron via pg_cron+pg_net.
- Production checklist: set Auth redirect URLs to the production origin, verify
  Resend domain, create first admin via secure process, remove sample accounts.

## Portal QA rollout

Apply migrations through `00009_portal_qa_fixes.sql` to staging before rolling out
the matching frontend. Deploy the current outbox worker with the SMTP and cron
settings in [EMAIL_SETUP.md](EMAIL_SETUP.md). Verify both sign-in entry points and
email callbacks, signed-in database access, waitlist acceptance and expiry, and
delivery of a test message with an absolute opportunity link and a working
email preferences link. Repeat the checks after production rollout.
