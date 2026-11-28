// Supabase Edge Function: process-email-outbox
// Sends pending/failed emails from public.email_outbox via a transactional
// provider (Resend by default). Provider credentials are read from Edge
// Function secrets ONLY — never exposed to the browser.
//
// Required secrets (set via `supabase secrets set`):
//   RESEND_API_KEY        - Resend API key (or compatible provider)
//   EMAIL_FROM            - Verified sender, e.g. "Figtree FC <noreply@figtreefc.com.au>"
// Optional secrets:
//   EMAIL_DEV_MODE        - "true" to log emails instead of sending (safe dev/test)
//   EMAIL_PROVIDER_URL    - Override provider endpoint (default Resend)
//
// Schedule: run every 2 minutes via Supabase Cron (see docs/EMAIL_SETUP.md).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const EMAIL_FROM = Deno.env.get('EMAIL_FROM') ?? 'Figtree FC <noreply@figtreefc.com.au>';
const DEV_MODE = (Deno.env.get('EMAIL_DEV_MODE') ?? 'false').toLowerCase() === 'true';
const PROVIDER_URL = Deno.env.get('EMAIL_PROVIDER_URL') ?? 'https://api.resend.com/emails';
const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';

// Shared-secret gate: cron/scheduler invocations must present the secret.
// In DEV_MODE (no provider) we allow unauthenticated calls for local testing.
function authorised(req: Request): boolean {
  if (DEV_MODE && !CRON_SECRET) return true;
  if (!CRON_SECRET) return false; // fail closed if secret is not configured
  return req.headers.get('x-cron-secret') === CRON_SECRET;
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false },
});

// Sanitise error messages: never log recipient content or raw provider bodies.
function sanitise(msg: string): string {
  return msg.replace(/[\w.+-]+@[\w.-]+/g, '[email]').slice(0, 300);
}

async function deliver(id: string, to: string, subject: string, html: string): Promise<void> {
  if (DEV_MODE || !RESEND_API_KEY) {
    // Safe development/test mode: do not perform network I/O.
    console.log(`[email-dev] to=[email] subject="${sanitise(subject)}" (not sent)`);
    return;
  }
  const resp = await fetch(PROVIDER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      // ASCII-safe idempotency key (row UUID) — header values must be ByteStrings.
      'Idempotency-Key': id,
    },
    body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, html }),
  });
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`provider ${resp.status}: ${sanitise(body)}`);
  }
}

Deno.serve(async (req) => {
  if (!authorised(req)) {
    return new Response(JSON.stringify({ error: 'unauthorised' }), { status: 401 });
  }
  try {
    // Claim a batch of pending/retryable rows.
    const { data: rows, error } = await supabase
      .from('email_outbox')
      .select('id, to_email, subject, body_html, attempts, max_attempts')
      .in('status', ['pending', 'failed'])
      .lt('attempts', 5) // hard cap safety
      .order('created_at', { ascending: true })
      .limit(20);

    if (error) throw error;
    if (!rows || rows.length === 0) {
      return new Response(JSON.stringify({ processed: 0 }), { status: 200 });
    }

    let sent = 0;
    let failed = 0;

    for (const row of rows) {
      // Mark 'sending' (skip if another worker already took it).
      const { data: claimed } = await supabase
        .from('email_outbox')
        .update({ status: 'sending', attempts: row.attempts + 1, last_attempt_at: new Date().toISOString() })
        .eq('id', row.id)
        .in('status', ['pending', 'failed'])
        .select('id');

      if (!claimed || claimed.length === 0) continue; // taken by another worker

      try {
        await deliver(row.id, row.to_email, row.subject, row.body_html);
        await supabase
          .from('email_outbox')
          .update({ status: 'sent', sent_at: new Date().toISOString(), error_message: null })
          .eq('id', row.id);
        sent++;
      } catch (e) {
        const attempts = row.attempts + 1;
        const status = attempts >= row.max_attempts ? 'dead_letter' : 'failed';
        await supabase
          .from('email_outbox')
          .update({ status, error_message: sanitise(String(e)) })
          .eq('id', row.id);
        failed++;
      }
    }

    return new Response(JSON.stringify({ processed: rows.length, sent, failed }), { status: 200 });
  } catch (e) {
    console.error('[email-outbox] fatal:', sanitise(String(e)));
    return new Response(JSON.stringify({ error: 'processing_failed' }), { status: 500 });
  }
});