# Project Overview --- Figtree FC Volunteer Hub

## 1. Purpose

Figtree FC Volunteer Hub is a web application that helps the club
coordinate volunteer work. Coordinators publish jobs and match-day
duties; volunteers browse available opportunities and claim the ones
that suit their interests and availability.

The primary outcome is practical: make it easier to fill match-day
roles, especially marshalling and other sideline duties, while reducing
the coordination effort required from club volunteers.

## 2. Problem

Community sports clubs depend on volunteers, but coordinating them can
involve scattered messages, unclear responsibilities, repeated
follow-ups and poor visibility of unfilled positions. Volunteers may not
know: - What help is needed. - When and where they are needed. - How
much time a task will take. - Whether a shift still has places
available. - Whether they have successfully signed up.

Coordinators may not know which roles remain understaffed or whether a
volunteer has already committed to an overlapping shift.

## 3. Target users

### Volunteers

Parents, players, former players and community supporters. They may have
limited technical experience and may primarily use a phone. They need a
quick way to discover and claim opportunities.

### Coordinators

Club volunteers responsible for creating opportunities, organising
match-day rosters and identifying staffing gaps.

### Administrators

Trusted club users responsible for coordinator access and club-wide
configuration such as locations and seasons.

## 4. Product principles

1.  Volunteer-first: make the next useful action obvious.
2.  Mobile-first: the main volunteer journey must work comfortably on a
    phone.
3.  Clear commitments: show dates, times, locations, capacity and claim
    status.
4.  Coordinator visibility: show staffing gaps before vanity metrics.
5.  Minimal data: collect only what is needed to coordinate
    volunteering.
6.  Reliable rules: prevent overbooking and overlapping commitments.
7.  Maintainable ownership: use a conventional stack and document how
    the club can run or hand over the application.

## 5. Main capabilities

-   Email-based sign-in.
-   Opportunity discovery, search and filtering.
-   Fixed Jobs and time-window Duties.
-   Claim and unclaim.
-   My Shifts view.
-   Coordinator dashboard with understaffed opportunities.
-   Opportunity creation and editing.
-   Match-day roster management.
-   Volunteer skills and interests (self-declared preferences only).
-   Locations, seasons and recurring opportunity templates.
-   Basic roster export.
-   Responsive mobile interface.

## 6. Explicit exclusions

Do not build: - Full club membership management. - Payments, fees or
donations. - Fixtures, team selection or competition management. - A
replacement for Majestri, Dribl or PlayFootball. - Verified
qualification badges or a qualification approval workflow. - Uploading
of qualification, medical, police-check or identity documents. - Complex
gamification, points, leaderboards or social feeds. - Unnecessary chat
or messaging systems.

## 7. Success criteria

The product should allow: - A first-time volunteer to sign in and claim
a suitable opportunity without assistance. - A volunteer to see their
upcoming commitments and cancel a claim when permitted. - A coordinator
to identify understaffed duties quickly. - A coordinator to create a
duty and see its roster. - The system to prevent over-capacity claims
and overlapping active duties. - The interface to remain usable on
common mobile screen sizes. - The club to understand how to configure,
host, export and hand over the application.

## 8. Demo scenario

Use clearly fictional/sample data: - Saturday morning marshalling duty,
8:00--10:00, requiring 3 volunteers. - Saturday canteen assistance,
9:00--12:00, requiring 2 volunteers. - Ground preparation job due Friday
afternoon. Show how the dashboard highlights staffing gaps and how a
volunteer claims a marshalling position. Do not use real volunteer
personal information in demo data.
