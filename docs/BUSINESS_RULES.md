# Business rules

## Opportunities and booking

| Rule | What happens in the portal |
| --- | --- |
| Fixed job | A task such as mowing has a due date and time. |
| Match-day duty | A shift such as marshalling has a start and end time. Flexible coverage divides a duty window into one-hour slots. |
| Capacity | Required headcount determines the staffing gap. Maximum headcount limits bookings. The database checks capacity, duplicates and overlapping duties. |
| Multi-hour coverage | Consecutive slots are booked together. If one selected slot fails validation, the entire booking fails. Volunteers can withdraw an individual slot from My Shifts where allowed. |
| Waitlist | Eligible fixed opportunities can offer a newly available place to the next eligible volunteer. Offers expire and can be accepted or declined. |
| Time | The portal shows Sydney club time, including daylight saving. Booking and completion checks use stored timestamps. |

## Restricted opportunities and skills

1. A volunteer applies from the opportunity page. They can apply while missing the named badge.
2. Staff review the application in **Skills & Approvals**. They can see badge evidence and approve an exception.
3. Approval creates the booking and queues its confirmation in the same transaction. A full opportunity or another booking conflict leaves the application pending.
4. Skill badge requests are reviewed independently. Approval awards a badge that appears on the volunteer’s profile. Admins manage the catalogue. Badges linked to awards, requests or opportunities are archived when removed.

## Completion and attendance

- Staff can mark an open or full duty complete after its end time. A job uses its due time. A dialog explains an early attempt. The hourly database sweep completes eligible opportunities automatically.
- Coordinators can mark active bookings **Attended** or **No show** from one hour before a duty starts or a job is due. They can review bookings after completion as well. **Previously credited** preserves completion credit from before attendance recording and does not establish that the volunteer attended.
- A cancellation closes active bookings, queues notices for affected volunteers and excludes the cancelled bookings from attendance. Qualifying edits to booked opportunities queue an update notice.
- Credited sessions unlock Silver at one, Gold at five and Platinum at ten. Recognition counts one session per volunteer per flexible coverage window and excludes no-shows and unreviewed new bookings. Volunteer of the Month is evaluated on the first day in Sydney for the previous month, includes ties and queues recipient emails.

See the [migration history](../supabase/migrations) for the versioned rules and role checks.
