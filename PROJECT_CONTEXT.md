# Antigravity Project Context --- Figtree FC Volunteer Hub

## How to use this file

Read this file and every Markdown file in `docs/` before making
architectural or implementation decisions. Treat these documents as the
project source of truth. If two documents conflict, stop and report the
conflict rather than silently choosing an interpretation.

## Project objective

Build a reliable, welcoming, mobile-first volunteer portal for Figtree
Football Club (Figtree FC). Coordinators publish volunteer opportunities
and manage staffing; volunteers find suitable opportunities and claim or
unclaim shifts with minimal friction.

The product should help get more people onto the sideline on match day.
Usability for a non-technical volunteer is more important than a large
feature list.

## Non-negotiable decisions

-   Frontend: React, TypeScript and Vite.
-   Styling: Tailwind CSS with shadcn/ui components and Lucide icons.
-   Backend: Supabase (PostgreSQL, Auth and Row Level Security).
-   Use the Figtree FC navy identity, especially `#263169`.
-   Design separate, coherent experiences for volunteers and
    coordinators.
-   Mobile-first, accessible and responsive.
-   Support both fixed Jobs and time-window Duties.
-   Treat volunteer skills/interests as self-declared preferences, not
    verified qualifications.
-   Do not build a qualification badge approval system.
-   Do not collect sensitive identity, medical, police-check or
    qualification documents.
-   Do not expose Supabase service-role keys or other secrets in browser
    code.
-   Enforce critical roster rules on the server/database, not only in
    React.
-   Use migrations and seed data. Do not rely on manual dashboard-only
    database changes.
-   Reuse components and design tokens. Avoid inconsistent one-off
    styling.
-   Do not add dependencies or features without a clear need.

## User roles

1.  Volunteer: browse opportunities, manage own claims, set interests
    and view own profile.
2.  Coordinator: manage opportunities, roster coverage and volunteer
    claims within the club.
3.  Admin: manage coordinator access, club configuration, seasons and
    locations.

Parents, players, former players and community supporters all use the
same Volunteer role. Do not create separate account roles for these
groups.

## Product boundaries

This is not a membership register, payment system, fixture management
system or replacement for Majestri, Dribl or PlayFootball. Do not build
those capabilities.

## Required working style

1.  Inspect the existing repository before changing it.
2.  Read all project documentation.
3.  Propose a phase plan and identify assumptions before major
    implementation.
4.  Implement one phase at a time.
5.  Keep the application runnable after each phase.
6.  Run type checks, linting and relevant tests after changes.
7.  Do not claim a feature is complete unless it has been implemented
    and tested.
8.  Never overwrite existing user work without inspecting it first.
9.  Use realistic demo data clearly labelled as sample data.
10. Keep README and setup instructions current.

## Definition of done

A phase is complete only when its acceptance criteria are met, the
application builds, relevant tests pass, and the documentation is
updated. Prioritise a small number of dependable end-to-end workflows
over a large collection of incomplete features.
