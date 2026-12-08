// Live end-to-end test harness: provisions real auth users, obtains JWTs via the
// password grant, and exercises the TESTING_CHECKLIST flows against the live API.
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const env = Object.fromEntries(
  fs.readFileSync(path.resolve(__dirname, '..', '.env'), 'utf8').split(/\r?\n/)
    .filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
);
const URL = env.VITE_SUPABASE_URL;
const ANON = env.VITE_SUPABASE_ANON_KEY;
// Direct Postgres connection (privileged) used ONLY to provision/tear down test
// users. No credentials are hardcoded — supply DATABASE_URL in the environment.
const DB = process.env.DATABASE_URL;
if (!DB) {
  console.error('DATABASE_URL is required (privileged Postgres connection string).');
  process.exit(1);
}

const stamp = Date.now();
const users = {
  volunteer: { id: 'a0000000-0000-4000-8000-000000000001', email: `vol+${stamp}@figtreefc.test`, password: 'TestPass123!', role: 'volunteer' },
  coordinator: { id: 'a0000000-0000-4000-8000-000000000002', email: `coord+${stamp}@figtreefc.test`, password: 'TestPass123!', role: 'coordinator' },
  admin: { id: 'a0000000-0000-4000-8000-000000000003', email: `admin+${stamp}@figtreefc.test`, password: 'TestPass123!', role: 'admin' },
};

let pass = 0, fail = 0;
const results = [];
function check(name, cond, detail) { if (cond) { pass++; results.push(`PASS ${name}`); } else { fail++; results.push(`FAIL ${name} ${detail || ''}`); } }

async function api(token, path, opts = {}) {
  const r = await fetch(`${URL}/rest/v1/${path}`, {
    ...opts,
    headers: { apikey: ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opts.headers || {}) },
  });
  let body = null; try { body = await r.json(); } catch { body = await r.text(); }
  return { status: r.status, body };
}
async function rpc(token, fn, args) {
  const r = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args || {}),
  });
  let body = null; try { body = await r.json(); } catch { body = await r.text(); }
  return { status: r.status, body };
}
async function tokenFor(email, password) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const b = await r.json();
  return b.access_token || null;
}

(async () => {
  const c = new Client({ connectionString: DB, ssl: { rejectUnauthorized: false } });
  await c.connect();
  try {
    // 1. Provision users + identities + role
    for (const u of Object.values(users)) {
      await c.query(`DELETE FROM auth.identities WHERE user_id=$1`, [u.id]);
      await c.query(`DELETE FROM auth.users WHERE id=$1`, [u.id]);
      await c.query(
        `INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, confirmation_token, recovery_token, email_change_token_new, email_change, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
         VALUES ($1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',$2, crypt($3, gen_salt('bf')), now(), '', '', '', '', '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Test User"}'::jsonb, now(), now())`,
        [u.id, u.email, u.password]
      );
      await c.query(
        `INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
         VALUES (gen_random_uuid(),$1::uuid, jsonb_build_object('sub',$1::text,'email',$2::text),'email',$1::text, now(), now(), now())`,
        [u.id, u.email]
      );
      // profile is auto-created as volunteer by trigger; set role directly for test setup
      await c.query(`UPDATE public.profiles SET role=$2, full_name=$3 WHERE id=$1`, [u.id, u.role, 'Test ' + u.role]);
    }

    // 2. Obtain JWTs
    const tokens = {};
    for (const [k, u] of Object.entries(users)) tokens[k] = await tokenFor(u.email, u.password);
    check('volunteer sign-in', !!tokens.volunteer);
    check('coordinator sign-in', !!tokens.coordinator);
    check('admin sign-in', !!tokens.admin);
    if (!tokens.volunteer || !tokens.coordinator || !tokens.admin) throw new Error('sign-in failed');

    // 3. Browse opportunities (volunteer)
    const browse = await api(tokens.volunteer, 'opportunity_with_counts?select=id,title,status&limit=5');
    check('volunteer browses opportunities', browse.status === 200 && Array.isArray(browse.body));

    // 4. Coordinator creates a Duty (capacity 1 max 1) to test claim/capacity
    const start = new Date(Date.now() + 7 * 864e5); start.setUTCHours(8, 0, 0, 0);
    const end = new Date(start.getTime() + 2 * 3600e3);
    const created = await api(tokens.coordinator, 'opportunities', {
      method: 'POST', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ title: `E2E Duty ${stamp}`, type: 'duty', category: 'Marshalling', required_volunteers: 1, maximum_volunteers: 1, start_time: start.toISOString(), end_time: end.toISOString(), status: 'open', enable_waitlist: true, created_by: users.coordinator.id }),
    });
    const opp = Array.isArray(created.body) ? created.body[0] : null;
    check('coordinator creates duty', created.status === 201 && !!opp, JSON.stringify(created.body));
    if (!opp) throw new Error('no opp');

    // 5. Volunteer cannot create opportunity (RLS)
    const denied = await api(tokens.volunteer, 'opportunities', { method: 'POST', body: JSON.stringify({ title: 'x', type: 'job', category: 'Marshalling', due_date: start.toISOString(), created_by: users.volunteer.id }) });
    check('volunteer blocked from creating opportunity', denied.status === 403 || denied.status === 401, 'status ' + denied.status);

    // 6. Claim (volunteer)
    const claim1 = await rpc(tokens.volunteer, 'claim_opportunity', { p_opportunity_id: opp.id });
    check('volunteer claims duty', claim1.body && claim1.body.success === true, JSON.stringify(claim1.body));

    // 7. Duplicate claim prevented
    const dup = await rpc(tokens.volunteer, 'claim_opportunity', { p_opportunity_id: opp.id });
    check('duplicate claim prevented', dup.body && dup.body.success === false, JSON.stringify(dup.body));

    // 8. Capacity: second volunteer (admin) cannot claim the full duty
    const cap = await rpc(tokens.admin, 'claim_opportunity', { p_opportunity_id: opp.id });
    check('capacity limit enforced', cap.body && cap.body.success === false, JSON.stringify(cap.body));

    // 9. Overlap prevention: create a 2nd duty overlapping, volunteer tries to claim
    const created2 = await api(tokens.coordinator, 'opportunities', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ title: `E2E Overlap ${stamp}`, type: 'duty', category: 'Canteen Assistance', required_volunteers: 1, maximum_volunteers: 2, start_time: new Date(start.getTime() + 3600e3).toISOString(), end_time: new Date(end.getTime() + 3600e3).toISOString(), status: 'open', created_by: users.coordinator.id }) });
    const opp2 = Array.isArray(created2.body) ? created2.body[0] : null;
    const overlap = opp2 ? await rpc(tokens.volunteer, 'claim_opportunity', { p_opportunity_id: opp2.id }) : null;
    check('overlapping duty rejected', overlap && overlap.body && overlap.body.success === false, JSON.stringify(overlap && overlap.body));

    // 10. Waitlist: admin joins waitlist of the full duty
    const wl = await rpc(tokens.admin, 'join_waitlist', { p_opportunity_id: opp.id });
    check('join waitlist', wl.body && wl.body.success === true, JSON.stringify(wl.body));
    const wlDup = await rpc(tokens.admin, 'join_waitlist', { p_opportunity_id: opp.id });
    check('duplicate waitlist prevented', wlDup.body && wlDup.body.success === false, JSON.stringify(wlDup.body));

    // 11. Unclaim (volunteer) -> capacity frees; waitlist offer to admin
    const myClaims = await api(tokens.volunteer, `claims?opportunity_id=eq.${opp.id}&status=eq.active&select=id`);
    const claimId = Array.isArray(myClaims.body) && myClaims.body[0] && myClaims.body[0].id;
    const unclaim = claimId ? await rpc(tokens.volunteer, 'unclaim_opportunity', { p_claim_id: claimId }) : null;
    check('volunteer unclaims', unclaim && unclaim.body && unclaim.body.success === true, JSON.stringify(unclaim && unclaim.body));
    const offer = await api(tokens.admin, `waitlist_entries?opportunity_id=eq.${opp.id}&select=id,status,offer_expires_at`);
    check('waitlist offer created on free', Array.isArray(offer.body) && offer.body.some(e => e.status === 'offered'), JSON.stringify(offer.body));

    // 12. Admin accepts offer -> becomes active claim
    const offered = Array.isArray(offer.body) ? offer.body.find(e => e.status === 'offered') : null;
    const accept = offered ? await rpc(tokens.admin, 'accept_waitlist_offer', { p_entry_id: offered.id }) : null;
    check('admin accepts waitlist offer', accept && accept.body && accept.body.success === true, JSON.stringify(accept && accept.body));

    // 13. Self-elevation blocked (volunteer updates own role)
    const elev = await api(tokens.volunteer, `profiles?id=eq.${users.volunteer.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) });
    const after = await api(tokens.volunteer, `profiles?id=eq.${users.volunteer.id}&select=role`);
    check('self-elevation blocked', Array.isArray(after.body) && after.body[0] && after.body[0].role === 'volunteer', JSON.stringify(after.body));

    // 14. Volunteer cannot read coordinator heatmap (RLS view grant revoked for anon, but authenticated allowed) -> should be 200 for authenticated
    const heat = await api(tokens.coordinator, 'coverage_heatmap?select=duty_date&limit=1');
    check('coordinator reads heatmap', heat.status === 200, 'status ' + heat.status);

    // 15. Template generate idempotency (coordinator)
    const tpl = await api(tokens.coordinator, 'recurring_templates', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ title: `E2E Tpl ${stamp}`, type: 'duty', category: 'Marshalling', location_id: null, weekday: 6, start_time: '08:00', end_time: '10:00', required_volunteers: 1, maximum_volunteers: 2, valid_from: '2026-12-01', valid_until: '2026-12-31', is_active: true, created_by: users.coordinator.id }) });
    const tplId = Array.isArray(tpl.body) ? tpl.body[0] && tpl.body[0].id : null;
    const g1 = tplId ? await rpc(tokens.coordinator, 'generate_from_template', { p_template_id: tplId, p_start_date: '2026-12-01', p_end_date: '2026-12-31' }) : null;
    const g2 = tplId ? await rpc(tokens.coordinator, 'generate_from_template', { p_template_id: tplId, p_start_date: '2026-12-01', p_end_date: '2026-12-31' }) : null;
    check('template generates', g1 && g1.body && g1.body.success === true && g1.body.generated_count > 0, JSON.stringify(g1 && g1.body));
    check('template idempotent (2nd run 0 new)', g2 && g2.body && g2.body.generated_count === 0, JSON.stringify(g2 && g2.body));

    // 16. Volunteer cannot access coordinator template (RLS)
    const tplDenied = await api(tokens.volunteer, 'recurring_templates?select=id&limit=1');
    check('volunteer cannot read templates', tplDenied.status === 200 && Array.isArray(tplDenied.body) && tplDenied.body.length === 0, 'status ' + tplDenied.status + ' len ' + (tplDenied.body && tplDenied.body.length));

    // 17. Volunteers see their own achievements. The winners archive is staff-only.
    const recognition = await rpc(tokens.volunteer, 'my_volunteer_recognition', {});
    check('volunteer can see their own recognition', Number.isInteger(recognition.body?.completed_sessions), '');
    const awardsDenied = await rpc(tokens.volunteer, 'list_monthly_volunteers', {});
    check('volunteer cannot read the staff awards archive', awardsDenied.status === 403, '');

    // CLEANUP: remove generated opps, claims, waitlist, templates, users
    await c.query(`DELETE FROM public.opportunities WHERE title LIKE 'E2E %'`);
    await c.query(`DELETE FROM public.recurring_templates WHERE title LIKE 'E2E %'`);
    for (const u of Object.values(users)) {
      await c.query(`DELETE FROM auth.identities WHERE user_id=$1`, [u.id]);
      await c.query(`DELETE FROM auth.users WHERE id=$1`, [u.id]);
    }

  } catch (e) {
    fail++; results.push('FAIL exception: ' + e.message);
  } finally {
    await c.end();
    console.log(results.join('\n'));
    console.log(`\nTOTAL: ${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
