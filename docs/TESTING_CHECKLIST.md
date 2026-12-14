# Release and demo testing checklist

Use a separate Supabase project with fictional records for tests that write data or send email. The checks below describe expected outcomes. Record the date, commit and environment when you run them.

## Automated checks

```bash
npm ci
npm test
npm run build
```

Apply all migrations through `00023` to a disposable Supabase database. Run the following tests using its connection string and psql’s `-v ON_ERROR_STOP=1` option. The fixtures roll back.

| Script | Coverage |
| --- | --- |
| [match_day_coverage.sql](../supabase/tests/match_day_coverage.sql) | Atomic slot booking, withdrawal, recurring generation, edited and cancelled bookings, and manual completion deadlines. |
| [skill_applications.sql](../supabase/tests/skill_applications.sql) | Badge requests, restricted approvals, automatic booking, capacity rollback and confirmation queueing. |
| [staff_access.sql](../supabase/tests/staff_access.sql) | Staff role controls, account verification and last-admin protection. |
| [volunteer_recognition.sql](../supabase/tests/volunteer_recognition.sql) | Attendance-based credit, monthly awards and tied recipients. |

The staging API harness runs with `npm run test:e2e` after configuring test-project environment variables. It creates and removes test accounts and records. Review [the harness](../scripts/e2e-live.cjs) for its environment requirements and use it only on an isolated project.

## Manual verification

| Flow | Expected result |
| --- | --- |
| Volunteer and coordinator sign-in | Password and email-link sign-in land in the intended portal. Expired sessions return to sign-in. |
| Phone and tablet | Navigation, filters, dates, status labels and action buttons fit. Keyboard focus remains visible and usable. |
| Required skill badge filter | All active catalogue badges appear even when no upcoming opportunity uses them. Choosing a badge narrows results and clearing it restores them. |
| Applications | Pending count appears on **Skills & Approvals** and updates after review. Approval books the applicant and queues one confirmation. When full, the opportunity rejects the booking and keeps the request pending. |
| Coverage and attendance | Coverage links a gap to the underlying opportunity. Manual completion before the end or due time opens a dialog. Attendance becomes available one hour before the duty starts or job is due. Check that cancellation clears attendance and early marks earn credit only after completion. |
| Email | Check inbox receipt for a sign-in link and booking confirmation, and test an opportunity edit and cancellation with approved staging recipients. Queue records alone do not verify inbox delivery. |
| Access and handover | Try a staff URL as a volunteer. Test private staff access with a separate account. Rehearse exporting and restoring into a club-controlled test project. |

## Verified production booking

A test volunteer applied for a restricted duty. An administrator approved it, the booking appeared in the volunteer portal, and the recipient confirmed the booking email arrived. After cleanup, no marked test requests remained and the duty returned to its original booking count.
