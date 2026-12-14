# Email Infrastructure Setup --- Figtree FC Volunteer Hub

All system notifications are delivered by email. There is **no** SMS, push, or
in-app notification centre. Core volunteer workflows (browse, claim, unclaim)
never depend on email delivery succeeding.

## 1. Architecture

```
DB event (claim/unclaim/cancel/new opportunity/complete)
        │  (security-definer functions & triggers)
        ▼
public.email_outbox  ──► Edge Function: process-email-outbox ──► SMTP
        ▲                        (idempotency, retry, dev mode)
        │
Edge Functions: process-waitlist-offers, enqueue-daily-duties
```

- **Auth emails** (magic link) are sent by Supabase Auth directly.
- **Application emails** are queued in `public.email_outbox` and delivered by
  the `process-email-outbox` Edge Function using a transactional provider.
- Provider credentials live **only** in Edge Function secrets — never in the
  browser or `VITE_` variables.

## 2. Email events & idempotency keys

| Event | Trigger | Idempotency key |
| --- | --- | --- |
| Claim confirmation | `claim_opportunity()` | `claim:{claim_id}:confirmation` |
| Unclaim confirmation | `unclaim_opportunity()` | `claim:{claim_id}:cancellation` |
| Opportunity cancellation | `on_opportunity_cancelled` trigger | `opportunity_cancelled:{opp}:{claim}` |
| Booked opportunity updated | `on_booked_opportunity_changed` trigger | `opportunity_updated:{opp}:{edit}:{claim}` |
| Skill badge decision or declined restricted application | `review_volunteer_request()` | `volunteer_request:{decision-id}` |
| Approved restricted application | Booking helper called by `review_volunteer_request()` | `claim:{claim_id}:confirmation` |
| Waitlist offer | `unclaim_opportunity()` / expiry advance | `waitlist_offer:{entry_id}` |
| Waitlist offer expired | `process_waitlist_expiry()` | `waitlist_expired:{entry_id}` |
| Open-shift alert | `on_new_opportunity_notify` trigger | `alert:{opp}:{md5(email)}` |
| Coordinator gap alert | `on_new_opportunity_notify` trigger | `coverage:{opp}:{md5(email)}` |
| Duty reminder (24h) | `enqueue_duty_reminders()` | `reminder:{claim_id}` |
| Magic link | Supabase Auth | (managed by Supabase) |

`idempotency_key` is `UNIQUE`; duplicate inserts are no-ops (`ON CONFLICT DO
NOTHING`), preventing duplicate queue entries for those keys.

## 3. Reliability

- **Delivery status**: `pending → sending → sent | failed → dead_letter`.
- **Retry**: failed sends increment `attempts`; retried until `max_attempts`
  (default 3), then `dead_letter` for manual review.
- **Concurrency**: workers claim rows with a conditional update
  (`.in('status',['pending','failed'])`), so two workers never send the same row.
- **Sanitised logging**: emails/PII are redacted in logs.
- **Decoupling**: email enqueue happens inside the same DB transaction as the
  claim/unclaim; a delivery failure never rolls back the DB operation.
- **Dev/test mode**: set `EMAIL_DEV_MODE=true` to leave queued messages pending. The scheduler header is required in every mode.

## 4. Provider configuration (SMTP)

1. Use a club-authorized SMTP account and sender. The worker defaults to Gmail SMTP over TLS on port 465.
2. Set Edge Function secrets (Supabase project → Edge Functions → Secrets, or
   `supabase secrets set`):
   ```
   SMTP_USER=<smtp-account>
   SMTP_PASS=<smtp-password>
   EMAIL_FROM=Figtree FC <authorized-sender@your-domain>
   EMAIL_DEV_MODE=false
   ```
   Optional: set `SMTP_HOST` and `SMTP_PORT` for a compatible provider and set `APP_URL` to the portal origin for staging. The worker returns HTTP 503 when SMTP credentials are missing and leaves queued messages untouched.
   Required for function auth: `CRON_SECRET` — a long random string. The cron
   scheduler must send it as the `x-cron-secret` header (see step 4). Without
   it the functions fail closed (HTTP 401).
3. Deploy functions:
   ```
   supabase functions deploy process-email-outbox --no-verify-jwt
   supabase functions deploy process-waitlist-offers --no-verify-jwt
   supabase functions deploy enqueue-daily-duties --no-verify-jwt
   ```
4. Schedule crons (Supabase Dashboard → Cron, or `pg_cron` + `pg_net`). Each
   scheduled POST MUST include the shared secret header so the function's
   auth check passes:
   - `process-email-outbox` — every 2 minutes
   - `process-waitlist-offers` — every 15 minutes
   - `enqueue-daily-duties` — hourly

   Example `pg_cron` job (repeat per function/schedule), with
   `x-cron-secret` matching the `CRON_SECRET` Edge secret:
   ```sql
   SELECT cron.schedule('email-outbox', '*/2 * * * *', $$
     SELECT net.http_post(
       url := 'https://<project-ref>.supabase.co/functions/v1/process-email-outbox',
       headers := jsonb_build_object(
         'x-cron-secret', '<CRON_SECRET>',
         'Content-Type', 'application/json'
       ),
       body := '{}'::jsonb
     );
   $$);
   ```

## 5. Email preferences & unsubscribe

- Volunteers manage optional categories on the Profile page
  (`open_shift_alerts`, `duty_reminders`, `coordinator_gap_alerts`) plus a
  master toggle (`profiles.email_notifications_enabled`).
- Essential/transactional emails (auth, claim, unclaim, cancellation, waitlist
  offers) are **never** suppressed by preferences.
- The email preferences link uses `/auth/unsubscribe?token=<uuid>` and calls
  `unsubscribe_by_token()`, disabling optional emails for that profile.

## 6. Testing checklist

- Successful SMTP delivery. Confirm that dev mode leaves outbox rows pending.
- Provider error → row goes `failed`, retries, then `dead_letter`.
- Duplicate event → second insert is a no-op (no duplicate send).
- Invalid recipient → provider error captured (sanitised), retried.
- Preference off → optional email skipped; essential still sent.
- Claim/unclaim succeeds even if email delivery fails.

> Do not claim production email is configured until a real send has been
> verified with the chosen provider and domain.
