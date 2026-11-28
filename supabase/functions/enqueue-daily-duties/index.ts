// Supabase Edge Function: enqueue-daily-duties
// Enqueues 24h duty reminders by calling the enqueue_duty_reminders() DB
// function. Delivery is handled by process-email-outbox.
//
// Schedule: run hourly via Supabase Cron (see docs/EMAIL_SETUP.md).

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
    const { data, error } = await supabase.rpc('enqueue_duty_reminders');
    if (error) throw error;
    return new Response(JSON.stringify({ enqueued: data ?? 0 }), { status: 200 });
  } catch (e) {
    console.error('[reminders] fatal:', String(e).slice(0, 300));
    return new Response(JSON.stringify({ error: 'processing_failed' }), { status: 500 });
  }
});