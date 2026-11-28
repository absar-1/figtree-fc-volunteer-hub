# Technology Stack --- Figtree FC Volunteer Hub

## 1. Approved stack

  -----------------------------------------------------------------------
  Layer                   Technology              Purpose
  ----------------------- ----------------------- -----------------------
  Frontend                React + TypeScript      Component-based UI and
                                                  type safety

  Build tool              Vite                    Local development and
                                                  production builds

  Styling                 Tailwind CSS            Consistent responsive
                                                  styling

  UI components           shadcn/ui + Radix UI    Accessible reusable
                                                  components

  Icons                   Lucide React            Consistent interface
                                                  icons

  Routing                 React Router            Volunteer and
                                                  coordinator routes

  Backend                 Supabase                Managed backend
                                                  services

  Database                PostgreSQL (Supabase)   Relational data and
                                                  transactional rules

  Authentication          Supabase Auth           Email sign-in

  Data fetching           Supabase JS client      Database access through
                                                  RLS

  Charts                  Recharts (optional)     Only meaningful
                                                  coordinator reporting

  Hosting                 Cloudflare Pages or     Frontend hosting
                          Vercel                  

  Source control          GitHub                  Source and version
                                                  history
  -----------------------------------------------------------------------

## 2. Architecture

Use a conventional client application backed by Supabase: - React
renders the volunteer and coordinator interfaces. - Supabase Auth
manages sessions. - PostgreSQL stores users, opportunities, claims,
locations and templates. - Row Level Security protects data access. -
Critical claim/unclaim operations use database functions or
transactions. - Optional Edge Functions may be used for trusted
server-side tasks such as notifications or scheduled generation.

Do not place privileged logic or the Supabase service-role key in
frontend code.

## 3. Frontend conventions

-   Use TypeScript for all new application code.
-   Prefer functional React components and hooks.
-   Keep components small and focused.
-   Separate page components, shared components, hooks, services and
    types.
-   Use React Router for route-level navigation.
-   Use a single shared Supabase client module.
-   Validate forms with clear user-facing messages.
-   Keep design tokens centralised.
-   Avoid unnecessary global state libraries until a real need exists.

Suggested source structure:

``` text
src/
  app/
    routes/
    providers/
  components/
    ui/
    layout/
    opportunities/
    roster/
  features/
    auth/
    volunteer/
    coordinator/
    opportunities/
  hooks/
  lib/
    supabase.ts
    utils.ts
  types/
  styles/
  main.tsx
supabase/
  migrations/
  seed.sql
```

## 4. Supabase conventions

-   Use SQL migrations committed to the repository.
-   Keep seed data fictional and clearly labelled.
-   Enable RLS on tables exposed through the client.
-   Use least-privilege policies.
-   Never trust a role value supplied by the browser.
-   Keep role changes restricted to admins or trusted server-side
    functions.
-   Use database constraints for uniqueness and referential integrity.
-   Use transactions/locking for capacity-sensitive operations.

## 5. Environment variables

Use `.env.example` with placeholders, for example:

``` env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Only public/anon credentials belong in the browser. Never prefix a
secret or service-role key with `VITE_`.

## 6. Dependency policy

Before adding a dependency: 1. Check whether the existing stack already
provides the capability. 2. Confirm the dependency supports Vite and the
current React version. 3. Check maintenance status and licensing. 4.
Prefer a small, well-supported package. 5. Document why it is needed.

Do not copy a full Next.js starter into this Vite project. If a
reference repository uses Next.js, borrow visual ideas or compatible
components rather than replacing the agreed architecture.

## 7. Hosting and cost

Use free tiers for the competition demo where practical, but verify
current provider limits and pricing before submission. Do not promise
that a free tier is sufficient for permanent club production use.
Document: - Hosting provider and plan. - Database provider and plan. -
Email delivery provider and any cost. - Domain cost if a custom domain
is used. - Backup and recovery limitations. - What happens if free-tier
limits are exceeded.

## 8. Portability

Keep business logic documented and database schema in SQL migrations.
Avoid unnecessary provider-specific coupling. Document how the club
could export its data and migrate the PostgreSQL database if it later
chooses another host.
