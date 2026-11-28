# Business Rules --- Figtree FC Volunteer Hub

## 1. Opportunity types

### Job

A task that needs to be completed by a due date. Examples: - Prepare
equipment. - Clean or organise a storage area. - Complete a
ground-preparation task.

A Job has a due date and may have an estimated duration. It does not
need a fixed start/end shift.

### Duty

A time-based role with a defined start and end. Examples: - Marshalling,
8:00--10:00. - Canteen assistance, 9:00--12:00. - Match-day setup,
7:00--8:00.

A Duty must have a start and end time, and its end must be after its
start.

## 2. Capacity

-   `required_volunteers` is the target staffing level.
-   `maximum_volunteers` is the hard capacity limit.
-   Active claims count toward capacity.
-   A Duty is understaffed when active claims are below required
    volunteers.
-   A Duty is full when active claims reach maximum volunteers.
-   Never accept a claim that would exceed maximum capacity.
-   Remaining places must never be negative.

## 3. Claim rules

A claim is accepted only when: 1. The user is authenticated. 2. The
opportunity exists and is open. 3. The opportunity has not been
cancelled or completed. 4. Capacity remains. 5. The volunteer has no
existing active claim for that opportunity. 6. The volunteer has no
overlapping active Duty. 7. Any restricted requirement has been
confirmed by an authorised coordinator.

The database/server must validate these conditions. Frontend checks are
only for user experience and are not security controls.

## 4. Overlap rules

-   Apply overlap prevention to Duties with actual start/end timestamps.
-   Two Duties overlap when
    `new_start < existing_end AND new_end > existing_start`.
-   Adjacent shifts are allowed when one ends exactly when the next
    begins.
-   A Job with only a due date is not automatically treated as an
    overlapping Duty.
-   If Jobs later gain scheduled time windows, define their conflict
    behaviour before implementation.

## 5. Unclaim rules

-   A volunteer may cancel their own active claim before the
    opportunity's cancellation deadline.
-   If no cancellation deadline is set, allow unclaiming until the Duty
    starts or, for a Job, until its due date.
-   A coordinator may remove a claim when operationally necessary.
-   Preserve a cancelled claim record for basic history.
-   Recalculate staffing status after cancellation.
-   Show the volunteer a clear confirmation before unclaiming.

## 6. Status rules

Opportunity statuses: - `open`: accepting claims. - `full`: at maximum
capacity; no additional claims. - `cancelled`: no new claims; notify or
clearly inform existing volunteers. - `completed`: work has finished; no
new claims.

Staffing state (understaffed/full) should preferably be derived from
claim counts rather than treated as a competing manual status. If `full`
is persisted, ensure it is recalculated transactionally when claims
change.

## 7. Coordinator actions

-   Coordinators can create, edit, cancel and complete opportunities.
-   Coordinators can inspect rosters and manage claims.
-   Coordinators cannot promote themselves to Admin.
-   Admin-only actions include role assignment and club-wide
    configuration if configured that way.
-   Record who created or changed an opportunity where practical.

## 8. Restricted duties

-   A coordinator may mark a duty as requiring a qualification or
    special permission.
-   Volunteer interest selections are not proof of qualification.
-   Do not auto-approve volunteers based on self-declared skills.
-   The coordinator confirms eligibility manually and manages
    assignment.
-   Do not build document uploads or a qualification badge system for
    the MVP.

## 9. Recurring opportunities

-   Templates generate dated instances for a defined date range/season.
-   Generation must be idempotent: running it again must not create
    duplicates.
-   Generated instances can be edited or cancelled individually.
-   Editing a template must not silently overwrite already claimed
    instances.
-   Use the club's configured timezone when generating local dates and
    times.

## 10. Race conditions

Two volunteers may attempt to claim the last available place at the same
time. The claim operation must use a database transaction and row-level
lock or another safe concurrency strategy. The final result must never
exceed capacity.

## 11. Error messages

Use plain language: - "This opportunity is already full." - "You already
have a commitment at this time." - "This opportunity is no longer
accepting volunteers." - "You can no longer cancel this shift online.
Please contact the coordinator." Avoid exposing SQL errors or internal
implementation details.

## 10. Phase 6 business rules

### Open-shift alerts (Feature 1)
- Sent only to volunteers with the matching interest AND `open_shift_alerts`
  preference enabled (and master email toggle on).
- Deduplicated per (opportunity, volunteer) via idempotency key; essential
  emails are never gated by preferences.
- Alerts never reserve a place; the atomic claim decides the winner.
- If an eligible waitlist offer is active, the vacancy is NOT broadcast as
  generally available (broadcast only happens when the waitlist is exhausted).

### Interest-based suggestions (Feature 2)
- A suggestion requires: open status, remaining capacity, not already claimed,
  future date/time, interest match, and no overlapping active Duty.
- Clearly labelled as preference-based recommendations, not verified
  qualifications. Full browsing page remains available.

### Volunteer recognition (Feature 3)
- Opt-in only; hidden by default. Counts completed commitments only.
- Uses display name, never email. Volunteers may opt out anytime.
- Non-competitive: no points/prizes/streaks; ties share a tier.

### Coverage heatmap (Feature 4)
- Coordinator/admin only. Aggregated counts; no volunteer personal details.
- Distinguishes upcoming gaps (`is_upcoming`) from historical coverage.
- Cells are selectable to view the underlying opportunities.

### Recurring templates (Feature 5)
- Generation is idempotent (unique template_id+template_date).
- Template edits never rewrite previously generated instances; instances are
  independently editable.
- Respects Australia/Sydney timezone and date boundaries / DST (timestamps
  built with `AT TIME ZONE 'Australia/Sydney'`).
- A preview is shown before generation.

### Waitlist (Feature 6)
- Full Duty with waitlist enabled shows "Join Waitlist"; duplicate active
  entries are prevented (unique constraint + checks).
- FIFO offers are time-limited (24h) and reserve the place only on acceptance
  via the atomic claim.
- Decline/expire advances to the next eligible volunteer (FIFO, skipping Duty
  conflicts); if none remain, the vacancy is broadcast via open-shift alerts.
- All state transitions use transactions and row locking to prevent overbooking.
