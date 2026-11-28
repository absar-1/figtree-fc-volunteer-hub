// Supabase Edge Function: process-waitlist-offers
// Expires overdue waitlist offers and advances the FIFO queue. Enqueues the
// next offer email into the outbox (delivered by process-email-outbox).
//
// Schedule: run every 15 minutes via Supabase Cron (see docs/EMAIL_SETUP.md).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false },
});

const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';
function authorised(req: Request): boolean {
  if (!CRON_SECRET) return false; // fail closed
  return req.headers.get('x-cron-secret') === CRON_SECRET;
}

Deno.serve(async (req) => {
  if (!authorised(req)) {
    return new Response(JSON.stringify({ error: 'unauthorised' }), { status: 401 });
  }
  try {
    const { data, error } = await supabase.rpc('process_waitlist_expiry');
    if (error) throw error;
    return new Response(JSON.stringify({ expired: data ?? 0 }), { status: 200 });
  } catch (e) {
    console.error('[waitlist] fatal:', String(e).slice(0, 300));
    return new Response(JSON.stringify({ error: 'processing_failed' }), { status: 500 });
  }
});