// Supabase Edge Function: process-email-outbox
// Sends pending/failed emails from public.email_outbox via a transactional
// SMTP provider. Provider credentials are read from Edge
// Function secrets ONLY — never exposed to the browser.
//
// Required secrets (set via `supabase secrets set`):
//   SMTP_USER, SMTP_PASS  - Credentials for the configured SMTP account
//   EMAIL_FROM            - Sender authorized by that SMTP account
// Optional secrets:
//   EMAIL_DEV_MODE        - "true" to log emails instead of sending (safe dev/test)
//   SMTP_HOST, SMTP_PORT  - Defaults to Gmail over TLS on port 465
//
// Schedule: run every 2 minutes via Supabase Cron (see docs/EMAIL_SETUP.md).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
// Gmail SMTP (app password) — all email now routes through Gmail.
const SMTP_HOST = Deno.env.get('SMTP_HOST') ?? 'smtp.gmail.com';
const SMTP_PORT = Number(Deno.env.get('SMTP_PORT') ?? '465');
const SMTP_USER = Deno.env.get('SMTP_USER') ?? '';
const SMTP_PASS = Deno.env.get('SMTP_PASS') ?? '';
const EMAIL_FROM = Deno.env.get('EMAIL_FROM') ?? `Figtree FC <${SMTP_USER}>`;
const DEV_MODE = (Deno.env.get('EMAIL_DEV_MODE') ?? 'false').toLowerCase() === 'true';
const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';

// Shared-secret gate: cron/scheduler invocations must present the secret.
function authorised(req: Request): boolean {
  if (!CRON_SECRET) return false; // fail closed if secret is not configured
  return req.headers.get('x-cron-secret') === CRON_SECRET;
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false },
});

// Public, hosted logo (served from the app's public/ directory).
const CLUB_SITE = new URL(Deno.env.get('APP_URL') ?? 'https://figtree-fc-volunteerhub.vercel.app').origin;
const LOGO_URL = `${CLUB_SITE}/figtree_fc_logo.png`;

// Wrap body content in a professional, responsive branded template with a
// consistent header (logo) and signature footer. Styles are inline for email
// client compatibility.
function renderEmail(bodyHtml: string, unsubscribeUrl: string, preheader = ''): { html: string; text: string } {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="x-apple-disable-message-reformatting" />
<title>Figtree FC</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F5F8;font-family:Arial,Helvetica,sans-serif;color:#2B3136;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F4F5F8;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #D5D9E4;">
          <tr>
            <td style="background-color:#0A0F3D;padding:20px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:14px;">
                    <img src="${LOGO_URL}" alt="Figtree FC" width="48" height="48" style="display:block;width:48px;height:48px;object-fit:contain;border-radius:8px;background-color:#FFFFFF;" />
                  </td>
                  <td style="vertical-align:middle;">
                    <div style="color:#FFFFFF;font-size:18px;font-weight:700;letter-spacing:1px;">FIGTREE FOOTBALL CLUB</div>
                    <div style="color:#8B92B3;font-size:11px;font-weight:600;letter-spacing:2px;text-transform:uppercase;padding-top:2px;">Volunteer Coordination Hub</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <div style="font-size:15px;line-height:1.6;color:#2B3136;">
                ${bodyHtml}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px;background-color:#F8F9FB;border-top:1px solid #E5E7EB;">
              <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#263169;">Figtree Football Club</p>
              <p style="margin:0 0 2px;font-size:12px;line-height:1.5;color:#6B7280;">Volunteer Coordination Hub</p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#6B7280;">
                <a href="${CLUB_SITE}" style="color:#263169;text-decoration:none;font-weight:600;">Visit the Volunteer Hub</a>
              </p>
              <p style="margin:10px 0 0;font-size:11px;color:#9CA3AF;">You are receiving this email because you are part of the Figtree FC volunteer community.</p>
              <p style="margin:10px 0 0;font-size:11px;color:#9CA3AF;">
                <a href="${unsubscribeUrl}" style="color:#9CA3AF;text-decoration:underline;">Email preferences</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  // Plain-text fallback (required for good deliverability)
  const text = `${preheader}\n\n${bodyHtml.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()}\n\n---\nFigtree Football Club\nVolunteer Coordination Hub\n${CLUB_SITE}\n\nEmail preferences: ${unsubscribeUrl}\nYou are receiving this email because you are part of the Figtree FC volunteer community.`;

  return { html, text };
}

// Sanitise error messages: never log recipient content or raw provider bodies.
function sanitise(msg: string): string {
  return msg.replace(/[\w.+-]+@[\w.-]+/g, '[email]').slice(0, 300);
}

async function deliver(id: string, to: string, subject: string, html: string): Promise<void> {
  const { data: profile, error } = await supabase.from('profiles')
    .select('unsubscribe_token').eq('email', to).limit(1).maybeSingle();
  if (error) throw error;
  const unsubscribeUrl = profile?.unsubscribe_token
    ? `${CLUB_SITE}/auth/unsubscribe?token=${encodeURIComponent(profile.unsubscribe_token)}`
    : `${CLUB_SITE}/volunteer/profile`;
  const client = new SMTPClient({
    connection: {
      hostname: SMTP_HOST,
      port: SMTP_PORT,
      tls: true,
      auth: { username: SMTP_USER, password: SMTP_PASS },
    },
  });
  try {
    const email = renderEmail(html.replaceAll('href="/volunteer/', `href="${CLUB_SITE}/volunteer/`), unsubscribeUrl);
    await client.send({
      from: EMAIL_FROM,
      to,
      subject,
      html: email.html,
      text: email.text,
      headers: {
        'X-Entity-Ref-ID': id,
      },
    });
  } finally {
    try {
      await client.close();
    } catch (error) {
      console.error('[email-outbox] SMTP close failed:', sanitise(String(error)));
    }
  }
}

Deno.serve(async (req) => {
  if (!authorised(req)) {
    return new Response(JSON.stringify({ error: 'unauthorised' }), { status: 401 });
  }
  if (DEV_MODE) {
    return new Response(JSON.stringify({ processed: 0, sent: 0, mode: 'development' }));
  }
  if (!SMTP_USER || !SMTP_PASS) {
    return new Response(JSON.stringify({ error: 'smtp_not_configured' }), { status: 503 });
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
      const { data: claimed, error: claimError } = await supabase
        .from('email_outbox')
        .update({ status: 'sending', attempts: row.attempts + 1, last_attempt_at: new Date().toISOString() })
        .eq('id', row.id)
        .eq('attempts', row.attempts)
        .in('status', ['pending', 'failed'])
        .select('id');

      if (claimError) throw claimError;
      if (!claimed || claimed.length === 0) continue; // taken by another worker

      try {
        await deliver(row.id, row.to_email, row.subject, row.body_html);
      } catch (e) {
        const attempts = row.attempts + 1;
        const status = attempts >= row.max_attempts ? 'dead_letter' : 'failed';
        const { error: updateError } = await supabase
          .from('email_outbox')
          .update({ status, error_message: sanitise(String(e)) })
          .eq('id', row.id);
        if (updateError) throw updateError;
        failed++;
        continue;
      }

      const { error: updateError } = await supabase
        .from('email_outbox')
        .update({ status: 'sent', sent_at: new Date().toISOString(), error_message: null })
        .eq('id', row.id);
      if (updateError) throw updateError;
      sent++;
    }

    return new Response(JSON.stringify({ processed: rows.length, sent, failed }), { status: 200 });
  } catch (e) {
    console.error('[email-outbox] fatal:', sanitise(String(e)));
    return new Response(JSON.stringify({ error: 'processing_failed' }), { status: 500 });
  }
});
