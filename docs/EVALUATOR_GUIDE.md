# Evaluator guide

Figtree FC Volunteer Hub helps the club fill time-sensitive volunteer roles, especially match-day marshalling, and gives volunteers a straightforward mobile booking flow.

## What to submit

The WhatsApp brief lists **Thursday 17 December 2026, end of day** as the submission deadline. It requires three items.

| Required item | Where to find it |
| --- | --- |
| Live demo URL or a packaged demo with run instructions | [Live portal](https://figtree-fc-volunteerhub.vercel.app/). For a local fallback, follow the [README run instructions](../README.md#run-locally). |
| Full source code access | [Public GitHub repository](https://github.com/absar-1/figtree-fc-volunteer-hub). Includes the frontend, SQL migrations, Edge Functions and tests. |
| Short write-up | [README](../README.md). Covers aims, setup, architecture, dependencies, expected hosting cost and known limits. |

The supplied WhatsApp text does not specify a mandatory slide deck, video, separate PDF or final submission address. Confirm the submission channel with the organiser. For a live coordinator demonstration, supply the isolated demo URL and staff sign-in details privately. Keep credentials and volunteer records out of the public submission.

The [Australian hosting budget](../README.md#expected-hosting-cost) shows the monthly, six-month and annual estimates and the assumptions Figtree FC needs to confirm.

## Five-minute walkthrough

Use an isolated project with fictional records. Prepare an open Club Marshal window at Harry Graham Park, a fixed restricted job such as mowing, and an open duty with a booking that starts within the next hour. Keep one volunteer and one staff account ready.

| Step | What to show | Expected result |
| --- | --- | --- |
| 1. Volunteer on a phone | Sign in, open **Explore**, and find the marshal duty by venue or category. Open **View coverage times** and book 9–11 am. | Two consecutive one-hour bookings appear in **My Shifts**. Note how long sign-in through booking takes. |
| 2. Coordinator | Open **Coverage Heatmap**. Find the time and opportunity behind a staffing gap. Withdraw one slot from **My Shifts**, then refresh Coverage. | The withdrawn hour reopens while the other hour remains booked. Open the roster to see who is booked. |
| 3. Restricted opportunity | Filter by **Required skill badge**, apply for the mowing job and open **Skills & Approvals** as staff. | The pending count appears. Staff see the applicant’s badge status. **Approve and book** creates the booking and queues confirmation. A full opportunity leaves a second application pending and shows a capacity message. |
| 4. Attendance | Open the upcoming duty within an hour of its start. On the active roster, select **Mark attended** or **Mark no show**. | The attendance status appears while the opportunity remains open. For jobs, the window opens one hour before the due time. Cancelled bookings are excluded, and recognition credit requires a completed booking. |
| 5. Club setup | Open **Recurring Templates** and preview future dates. As admin, show locations, seasons and **Staff Access**. | Staff can configure future needs, and admins can manage roles without editing code. |

## Verified production booking test

1. A test volunteer applied for **Saturday Morning Ground Marshalling** at Harry Graham Park. The volunteer view showed **Awaiting review**.
2. An admin selected **Approve and book** in **Skills & Approvals**. The volunteer view showed **Your booking is confirmed**, and the duty went from one to two active bookings.
3. The production mail worker marked **“Shift Confirmed: Saturday Morning Ground Marshalling — Figtree FC”** as sent on its first attempt. The test recipient confirmed it arrived in their inbox.
4. After verification, the test application, booking, approval record and email log were deleted. A production query confirmed zero marked test requests remained and the duty was back to its original one active booking.

## How the submission addresses the scoring

The weights below come from the challenge WhatsApp brief. They are the judging weights, and no points have been awarded in this guide.

| Criterion | Weight | Evidence to demonstrate | Limit or follow-up to verify |
| --- | ---: | --- | --- |
| Fit for Figtree FC volunteering | 25 | Match-day marshal coverage, fixed jobs, Harry Graham Park venues, configurable targets and club skill verification. | Confirm actual zone headcounts and role requirements with the club. Team rotation remains manual. |
| Usability on a phone | 20 | Phone-first search, filters, hourly booking, My Shifts and application status. | Time the journey on a real phone, including sign-in, rather than quoting an unmeasured completion time. |
| Coordinator value | 15 | Coverage gaps with roster drill-down, recurring templates, pending application count, attendance history and CSV export. | Use realistic fictional data so the reviewer sees a genuine staffing gap and the result of filling it. |
| Core rules work | 15 | Database checks for capacity, overlapping duties, atomic slot booking, approval and completion deadlines. | Show one failure path for over-capacity booking or approval. See the [test checklist](TESTING_CHECKLIST.md). |
| Ownership path | 15 | Public source, ordered migrations, static frontend, configurable SMTP, documented costs and an export/restore procedure. | Club-managed accounts and restore rehearsal still need confirmation before a formal handover. |
| Presentation | 10 | Live link, public source, short README and this guided walkthrough. | Verify evaluator sign-in and email delivery on the demo environment before sending the entry. |

The repository and live landing page were verified as reachable. Evaluator account access and a club-controlled restore are still pending verification.
