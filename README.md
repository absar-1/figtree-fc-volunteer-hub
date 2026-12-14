# Figtree FC Volunteer Hub

Figtree FC needs to fill match-day roles such as marshalling and canteen duty, as well as club jobs such as mowing. The Volunteer Hub gives volunteers one place to find and book work on a phone, and gives coordinators a way to publish needs, see staffing gaps and follow up on attendance.

**[Live portal](https://figtree-fc-volunteerhub.vercel.app/)** · **[Source code](https://github.com/absar-1/figtree-fc-volunteer-hub)** · **[Evaluator walkthrough and scoring criteria](docs/EVALUATOR_GUIDE.md)**

The public portal opens at sign-in. A volunteer can use their own account. Evaluators need a privately arranged staff account and an isolated demo environment for coordinator actions that change rosters or send email. The local UI preview below is available without an account.

## What the portal does

| Role | Main actions |
| --- | --- |
| Volunteer | Sign in with a password or email link. Search and filter by venue, category, availability, schedule, dates or required skill badge. Claim or withdraw, choose consecutive one-hour coverage slots, or join an eligible waitlist. View bookings, decisions and badges. |
| Coordinator | Publish fixed jobs and match-day duties, generate dates from recurring templates, and use Coverage Heatmap to find gaps by opportunity, time and venue. Review applications, manage bookings, mark eligible opportunities complete and record attendance. Export the roster to CSV. |
| Administrator | Manage staff access, locations, seasons, categories and the skill badge catalogue. Admins can also do coordinator work. |

For a restricted opportunity, volunteers apply first. The reviewer can see whether each person holds the required badge and can make an exception. **Approve and book** reserves a place and queues the confirmation email. If the opportunity is full, the application stays pending. A separate badge request awards the badge after review.

Duties have a start and end time. Fixed jobs have a due time. Both use Sydney time, including daylight saving. Manual completion checks the deadline in the browser and in PostgreSQL. The automatic completion check runs hourly. Staff can record attendance from one hour before a duty starts or a job is due. Cancelled bookings are excluded, and recognition credit still requires completion. Recognition includes Silver, Gold and Platinum badges and a monthly award that includes everyone tied for the most credited sessions.

## Run locally

Install Node.js 22 and clone the repository. From its root, run:

```bash
npm ci
npm run dev
```

Open the URL printed by Vite. With the Supabase environment variables unset, the app uses fictional data and a demo role selector for UI review. For real sign-in, shared bookings, approvals and email, use a separate Supabase project and follow the [deployment guide](docs/DEPLOYMENT.md). Apply migrations through `00023_early_roster_attendance.sql` before deploying the matching frontend.

## Architecture and major dependencies

| Layer | How it works |
| --- | --- |
| Browser | React 19 and TypeScript, built with Vite 6. React Router handles navigation. Tailwind CSS v4, Radix UI and Lucide support the interface. Vercel serves the production static build. |
| Backend | Supabase Auth handles sign-in. PostgreSQL stores opportunities, bookings, requests and attendance. Row Level Security scopes access by role, and database transactions enforce capacity, booking conflicts and approval rules. |
| Notifications | Supabase Auth sends sign-in messages. Application events queue messages in PostgreSQL, and scheduled Supabase Edge Functions deliver them through configurable SMTP. |
| Verification | Vitest covers business rules. Four SQL regression scripts cover coverage, approvals, staff access and recognition. An opt-in staging API harness and manual checklist cover further workflows. |

Run `npm test` and `npm run build` for the local checks. See the [testing checklist](docs/TESTING_CHECKLIST.md) for database and demo verification.

## Expected hosting cost

| Setup | Provider costs | Australian budget |
| --- | --- | --- |
| Short evaluation demo | US$0 on eligible free plans, using provider subdomains and an existing SMTP sender. Vercel Hobby is limited to personal, non-commercial use, and Supabase Free can pause after inactivity. | **A$0/month** if those conditions are met. |
| Club-operated portal | Vercel Pro from US$20/month and one Supabase Pro project from US$25/month. | **About A$69/month before GST**, or **A$76/month if 10% GST applies to both charges**. |

The estimate uses the RBA’s 14 December 2026 reference rate of **A$1 = US$0.6515**. At the same rate and assuming 10% GST on both charges, six paid months are **about A$456** and twelve paid months are **about A$912**. Six months is a budgeting example. If sign-in, records and recognition need to remain available throughout the year, use the annual figure. Providers and card issuers may use different exchange rates or add fees. [RBA exchange rates](https://www.rba.gov.au/statistics/frequency/exchange-rates.html) · [ATO GST guidance](https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst/how-gst-works)

**Club costs to confirm.** The base estimate assumes one project, one included hosting seat and an existing authorised SMTP sender. Confirm whether Figtree FC can reuse a sender and domain, and budget separately for any new mail service, domain renewal, extra seats, usage above plan allowances or additional environments. The frontend can move to suitable club-provided static hosting if available. A new Supabase project can use the Sydney region for its primary data. [Vercel pricing and terms](https://vercel.com/pricing) · [Supabase pricing](https://supabase.com/pricing) · [Supabase regions](https://supabase.com/docs/guides/platform/regions) · [Deployment and handover](docs/DEPLOYMENT.md)

## Assumptions and known limits

- Marshalling targets, venues, time windows and training checks are club configuration. Demo headcounts illustrate the workflow. Staff should confirm the required coverage and qualifications before publishing real duties.
- Flexible coverage uses one-hour slots that volunteers can combine. Restricted applications apply to fixed opportunities. Weekly team rotations and fixture coordination stay outside the portal.
- Skill badges record club verification. They do not issue credentials or verify them with external bodies. Staff decide whether an exception is appropriate for the specific opportunity.
- Core bookings use a database transaction. Email delivery depends on the configured sender, and a queued message does not prove inbox delivery.
- The portal covers volunteering. Membership, payments, fixtures and replacement of Majestri, Dribl or PlayFootball are outside its scope.

For current workflow rules and supporting documents, start with the [documentation index](docs/README.md).
