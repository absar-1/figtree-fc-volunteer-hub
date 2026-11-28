# Product Requirements --- Figtree FC Volunteer Hub

## 1. Functional requirements

### FR-01: Sign-in

-   Volunteers can sign in using email-based authentication (magic link
    or Supabase-supported passwordless flow).
-   Keep registration short. Collect only full name and email, with any
    additional fields justified by a clear operational need.
-   A user must not be able to choose their own Coordinator or Admin
    role during public registration.
-   Provide clear sign-out and authentication error states.

### FR-02: Opportunity discovery

-   Volunteers can browse open opportunities.
-   Search by title or description.
-   Filter by opportunity type, category, date, location and
    availability.
-   Show title, short description, date/time or due date, location,
    remaining places and status.
-   Provide an accessible detail view before claiming.

### FR-03: Opportunity types

Support two distinct types: - **Job:** a fixed task with a due date and
estimated duration, e.g. prepare equipment or clean a storage area. -
**Duty:** a time-window role with a start and end time, e.g. marshalling
from 8:00--10:00.

Do not force Jobs to display a shift time if they only have a due date.
Do not represent a Duty as a generic task without start/end times.

### FR-04: Claiming

-   An authenticated volunteer can claim an eligible open opportunity.
-   Show a clear confirmation after a successful claim.
-   Prevent duplicate active claims by the same volunteer for the same
    opportunity.
-   Prevent claims after capacity is reached.
-   Prevent overlapping active Duties for the same volunteer.
-   Enforce any configured opportunity requirements.
-   A successful claim must update the remaining capacity and roster
    immediately or after a clear refresh.

### FR-05: Unclaiming

-   Volunteers can unclaim their own active claim when the opportunity's
    cancellation rules permit it.
-   Ask for confirmation before unclaiming.
-   Show the position as available again after a successful unclaim.
-   Coordinators can cancel or remove claims according to their
    permissions, with an audit trail where practical.

### FR-06: My Shifts / My Commitments

-   Show a volunteer's upcoming active Duties and Jobs.
-   Clearly distinguish upcoming, completed and cancelled commitments.
-   Provide links to details and permitted unclaim actions.
-   Avoid showing another volunteer's private information.

### FR-07: Coordinator dashboard

Prioritise operational information: - Understaffed and unfilled
opportunities. - Required volunteer count versus active claims. - Date,
time and location. - Upcoming match-day roster. - Recently created or
changed opportunities. - Filters for date, location, category and
status.

Avoid filling the dashboard with decorative charts or vanity metrics.
Any chart must answer a real coordination question.

### FR-08: Opportunity management

Coordinators can: - Create, view, edit and cancel opportunities. -
Choose Job or Duty. - Set category, description, location and staffing
requirements. - Set a maximum capacity. - Set a due date for Jobs or
start/end times for Duties. - View and manage the roster. - See open,
understaffed, full, cancelled and completed states.

### FR-09: Volunteer interests

-   Volunteers can select areas they are interested in, such as
    Marshalling, Canteen Assistance, Ground Preparation, Equipment Setup
    and Event Support.
-   These selections are preferences only.
-   Clearly label them as self-declared interests, not verified training
    or qualifications.
-   Coordinators may use them to understand volunteer preferences.
-   Do not automatically treat an interest as proof that a volunteer is
    qualified for a restricted duty.

### FR-10: Restricted duties

-   An opportunity may include a coordinator-managed requirement or
    note.
-   If a duty genuinely requires a qualification, a coordinator must
    confirm eligibility and assign the volunteer manually outside any
    automated self-declaration.
-   Do not create qualification badges, document uploads or an automated
    qualification verification feature.

### FR-11: Locations and seasons

-   Admins can manage club locations and seasons.
-   Coordinators can select from configured locations and applicable
    seasons.
-   Prevent deletion of a location or season that is still referenced
    without a safe reassignment/archive process.

### FR-12: Recurring templates

-   Admins/coordinators with permission can define recurring opportunity
    templates, such as a weekly Saturday morning duty.
-   A template generates dated opportunity instances for a chosen
    season/date range.
-   Generated opportunities must be editable individually.
-   Avoid generating duplicate instances if the generation action is run
    more than once.

### FR-13: Roster export

-   Coordinators can export a roster in CSV format.
-   Include only necessary operational fields: opportunity, date/time,
    location, volunteer name and status.
-   Do not include authentication identifiers or unnecessary profile
    data.

### FR-14: Notifications

Minimum viable version: - Clear in-app success/error feedback for claims
and cancellations. - Email confirmation may be added if reliable email
delivery is configured. Optional later: - Reminder emails. - Coordinator
alert for understaffed duties. Do not make core functionality dependent
on an unconfigured third-party email service.

## 2. Roles and access

-   Volunteer: browse opportunities, manage own claims and profile
    preferences.
-   Coordinator: manage opportunities and rosters within the club.
-   Admin: manage user roles and club configuration. Role assignment
    must be performed by an authorised admin or trusted server-side
    process.

## 3. Non-functional requirements

-   Responsive from small mobile screens to desktop.
-   Accessible semantic controls, keyboard navigation and visible focus
    states.
-   Readable contrast and touch targets.
-   Secure authentication and database access.
-   Row Level Security enabled for user-facing tables.
-   Server/database validation for capacity and scheduling rules.
-   Useful loading, empty, success and error states.
-   Reasonable performance on typical mobile connections.
-   Clear setup, deployment and handover documentation.

## 4. Acceptance criteria

The project is ready for a demo when: 1. A volunteer can sign in and
browse open opportunities. 2. A volunteer can claim an available Duty.
3. The same volunteer cannot claim the same opportunity twice. 4. Two
volunteers cannot take the final position simultaneously and exceed
capacity. 5. A volunteer cannot claim overlapping active Duties. 6. A
volunteer can see their own upcoming commitments. 7. A coordinator can
create and edit an opportunity. 8. A coordinator can identify
understaffed duties and inspect the roster. 9. A coordinator can cancel
an opportunity. 10. The core volunteer flow works on a phone. 11.
Database access is protected by appropriate RLS policies. 12. A fresh
developer can follow the README to run the project.
