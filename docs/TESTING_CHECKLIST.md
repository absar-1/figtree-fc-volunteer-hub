# Testing Checklist --- Figtree FC Volunteer Hub

Use this checklist throughout development. Record failures and fix
critical issues before marking the project complete.

## 1. Authentication

-   [ ] Volunteer can sign in using the configured email flow.
-   [ ] Invalid or expired sign-in link displays a helpful message.
-   [ ] User can sign out.
-   [ ] Session persists and expires appropriately.
-   [ ] Public registration cannot set Coordinator or Admin role.
-   [ ] Unauthenticated user cannot access protected pages.

## 2. Opportunity discovery

-   [ ] Open opportunities load.
-   [ ] Search works.
-   [ ] Category, date, type, location and availability filters work.
-   [ ] Job displays due date and estimated duration correctly.
-   [ ] Duty displays start/end time and location correctly.
-   [ ] Cancelled/completed opportunities cannot be claimed.
-   [ ] Empty and loading states are useful.

## 3. Claiming

-   [ ] Volunteer can claim an available opportunity.
-   [ ] Successful claim is confirmed only after server/database
    success.
-   [ ] Duplicate active claim is prevented.
-   [ ] Full opportunity rejects additional claims.
-   [ ] Concurrent attempt for final place never exceeds capacity.
-   [ ] Overlapping active Duties are rejected.
-   [ ] Adjacent non-overlapping Duties are allowed.
-   [ ] Cancelled or completed opportunity rejects claims.
-   [ ] Restricted opportunity follows coordinator-confirmed eligibility
    rules.

## 4. Unclaiming

-   [ ] Volunteer can unclaim own claim when allowed.
-   [ ] Confirmation is shown before cancellation.
-   [ ] Volunteer cannot unclaim another person's claim.
-   [ ] Cancellation deadline is enforced.
-   [ ] Capacity becomes available again.
-   [ ] Cancelled claim history remains consistent.

## 5. My Shifts

-   [ ] Only the signed-in volunteer's commitments are shown.
-   [ ] Upcoming and past commitments are distinguishable.
-   [ ] Cancelled/completed states display correctly.
-   [ ] Unclaim action follows business rules.

## 6. Coordinator features

-   [ ] Coordinator can create a Job.
-   [ ] Coordinator can create a Duty.
-   [ ] Required and maximum volunteer counts are validated.
-   [ ] Coordinator can edit and cancel an opportunity.
-   [ ] Coordinator can inspect roster and staffing gaps.
-   [ ] Understaffed count is accurate.
-   [ ] Coordinator can manage claims within permissions.
-   [ ] Volunteer cannot access coordinator management.
-   [ ] Admin-only actions are blocked for coordinators where
    applicable.

## 7. Recurring templates and configuration

-   [ ] Location can be created/edited by authorised user.
-   [ ] Season date range is validated.
-   [ ] Recurring template generates correct dates.
-   [ ] Repeated generation does not create duplicates.
-   [ ] Generated instances can be individually edited.
-   [ ] Existing claims are not silently removed by template changes.
-   [ ] Timezone and daylight-saving behaviour is tested/documented for
    the club's timezone.

## 8. Privacy and security

-   [ ] RLS is enabled on exposed tables.
-   [ ] Users cannot read or alter another volunteer's private profile
    fields.
-   [ ] Users cannot create claims for another volunteer.
-   [ ] Users cannot change their own role.
-   [ ] Service-role key is not in frontend bundle or repository.
-   [ ] Coordinator-only operations are protected server-side.
-   [ ] Roster export is coordinator-restricted.
-   [ ] Demo data contains no real personal information.

## 9. Responsive and accessibility

-   [ ] 320--375px mobile layout works.
-   [ ] 390--430px mobile layout works.
-   [ ] Tablet layout works.
-   [ ] Desktop layout works.
-   [ ] No unintended horizontal overflow.
-   [ ] Touch targets are comfortable.
-   [ ] Keyboard navigation works.
-   [ ] Focus indicators are visible.
-   [ ] Form fields have labels.
-   [ ] Colour is not the only way status is conveyed.
-   [ ] Reduced-motion preference is respected.

## 10. Release

-   [ ] Production build succeeds.
-   [ ] Type checking succeeds.
-   [ ] Linting succeeds.
-   [ ] Automated tests pass.
-   [ ] Production environment variables are configured.
-   [ ] Authentication redirect URLs are correct.
-   [ ] Live demo tested from a fresh browser session.
-   [ ] README setup steps verified.
-   [ ] Deployment and handover instructions are complete.

## Phase 6 — Differentiating features

Automated (Vitest — `npm test`, 17 tests in `src/lib/business-rules.test.ts`):
- Suggestion eligibility: interest match, open status, capacity, not-claimed,
  future date, Duty conflict / no-conflict.
- Suggestion limit capping.
- Recognition tier grouping with ties + zero-count exclusion.
- Coverage gap + gap-level classification.
- Duty window overlap detection.
- Template date generation within validity + weekday filtering.

Manual / live (require signed-in Supabase session):
- F1: create an interest-matched opportunity; confirm alert email queued with
  view link; confirm no broadcast while a waitlist offer is active.
- F2: Suggested For You excludes conflicting/full/past duties; labelled as
  preference-based.
- F3: mark completed roster bookings attended or no-show. Verify only attended
  bookings earn new recognition credit, two slots in one window count once,
  and the first-day Sydney award preserves ties.
- F4: heatmap filters (season/date/location/category); upcoming gaps flagged;
  click a cell to see underlying duties.
- F5: create template; Preview shows dated instances + already-exists flags;
  Generate twice — second run creates 0, skips existing; edit a generated
  instance and confirm template edits do not rewrite it.
- F6: fill a Duty; Join Waitlist; coordinator frees a place; offer email sent;
  Accept converts to claim; Decline/expire advances to next eligible or
  broadcasts vacancy; Leave Waitlist works while waiting.
- F7: publish a flexible Duty with one-hour slots, book two consecutive
  hours on a phone, withdraw one, and verify the other remains booked.
  Confirm that the approved staging inbox receives one booking confirmation.
- F8: confirm the completed opportunity status shows attended, no-show, and
  pending-review counts. Verify the roster’s 90-day history includes reviewed
  bookings from other opportunities and stays hidden from volunteers.

## Phase 7 — QA results (2026-11-28)

Automated: `npm test` → 20/20 Vitest tests pass (src/lib/business-rules.test.ts).
Build: `npm run build` PASS. Lint: `npm run lint` 0 errors (3 warnings).

Live DB/REST verified:
- RLS enabled on all 11 user-facing tables.
- Migration 00007 applied: my_shifts_view constrained to auth.uid() + capacity
  columns; anon SELECT revoked on leaderboard/coverage/my_shifts views; view
  write grants stripped.
- Anon REST: opportunity_with_counts 200; my_shifts_view / leaderboard_view /
  coverage_heatmap / coverage_summary denied (404).

Still requires a signed-in session to exercise live (owner):
- §1 Authentication, §3 Claiming (capacity/overlap/concurrency), §4 Unclaiming,
  §6 Coordinator mutations, §7 template generation, waitlist offer/accept.
  These are enforced by security-definer functions + RLS (verified present);
  run the checklist live with Volunteer/Coordinator/Admin accounts.
