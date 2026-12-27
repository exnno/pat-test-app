// PATGo cloud — V142: paying — the shared part of the three server functions
// (c) 2026 Peter Birchley. All rights reserved.
//
// Runs on Supabase (Edge Functions, Deno). Plain JavaScript, no packages and no
// build step: Stripe and the database are reached with fetch, so every line
// that runs on the server is here to read. The app's harness (Node) imports
// this file and tests it with a pretend Stripe and a pretend database — nothing
// in it may touch Deno until a handler is actually called.
//
// THE FIVE FUNCTIONS (each folder's index.js is one line that serves one of these):
//   billing-checkout  the app's Subscribe → a Stripe payment page for the business
//   billing-portal    the app's Manage billing / Update card → Stripe's billing page
//   stripe-webhook    Stripe telling us something changed → the business's plan
//   billing-seats     V169: the seat count → Stripe, and the Owner emailed (4B)
//   billing-switch    V169: the app's Switch to yearly / monthly (3A)
//
// SECRETS (Supabase → Edge Functions → Secrets — never in this file or the repo):
//   STRIPE_SECRET_KEY      sk_test_… now, sk_live_… at launch
//   STRIPE_WEBHOOK_SECRET  whsec_… from the webhook's page in Stripe
//   STRIPE_PRICE_MONTH     price_… for £6 a month
//   STRIPE_PRICE_YEAR      price_… for £60 a year
//   STRIPE_PRICE_SEAT_MONTH price_… for £3 a month — a team seat (V169)
//   STRIPE_PRICE_SEAT_YEAR  price_… for £30 a year — a team seat (V169)
//   RESEND_API_KEY         re_… — the Owner's seat emails (V169; Resend already
//                          sends PATGo's sign-in codes). Unset = no email yet;
//                          each one waits and goes once it is set (7 days).
//   EMAIL_FROM             optional: who the seat emails are from
//                          (default: PATGo <hello@mail.patgo.co.uk>; a value
//                          that isn't an address is ignored)
//   APP_ORIGINS            optional: where the app may be, comma-separated
//                          (default: the test site, https://exnno.github.io)
// Supabase provides SUPABASE_URL and the project's own keys by itself.
//
// ⚠ Stripe is always asked for the subscription's CURRENT state before
// anything is changed (webhook): its messages can arrive late, twice or out of
// order, and acting on the message itself would let an old one undo a new one.

export const DEFAULT_ORIGINS = ['https://exnno.github.io'];
export const RETURN_PAGE = 'billing-done.html';
export const LIVE = ['trialing', 'active', 'past_due'];
// Stripe won't start a subscription with a trial ending in under 48 hours.
export const TRIAL_MIN_SECONDS = 48 * 3600 + 600;
export const SIGNATURE_TOLERANCE_SECONDS = 300;
// V169 — what a seat costs, for the Owner's email only. The PRICE charged is the
// Stripe price (STRIPE_PRICE_SEAT_*): change both together, and the app's
// config.js PLAN_PENCE.
export const PENCE = { base: { month: 600, year: 6000 }, seat: { month: 300, year: 3000 } };
// V169.1: Resend's verified sending domain is mail.patgo.co.uk (Peter, 18 Nov) — a
// plain patgo.co.uk address is refused (403).
export const DEFAULT_FROM = 'PATGo <hello@mail.patgo.co.uk>';

// EMAIL_FROM as typed into the dashboard: stray quotes or spaces taken off; anything
// that still isn't "a@b.c" or "Name <a@b.c>" is ignored (the default is used) —
// a mistyped secret must never stop the Owner's email (Resend 422).
export function fromAddress(raw) {
  const v = String(raw || '').trim().replace(/^["'\u2018\u2019\u201c\u201d]+|["'\u2018\u2019\u201c\u201d]+$/g, '').trim();
  const ok = /^[^<>@\s]+@[^<>@\s]+\.[^<>@\s]+$/.test(v) || /^[^<>]*<[^<>@\s]+@[^<>@\s]+\.[^<>@\s]+>$/.test(v);
  return ok ? v : DEFAULT_FROM;
}
export const ROLE_WORDS = { owner: 'Owner', team_leader: 'Team leader', engineer: 'Engineer', office: 'Office' };

// ---------------------------------------------------------------- small helpers
export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: Object.assign({ 'content-type': 'application/json' }, headers),
  });
}

export function allowedOrigins(env) {
  const raw = env('APP_ORIGINS');
  const list = raw ? String(raw).split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_ORIGINS;
  return list.map((o) => o.replace(/\/+$/, ''));
}

// The browser asks first (OPTIONS) whether the app's page may call us.
export function corsHeaders(req, env) {
  const origin = req.headers.get('origin') || '';
  if (!allowedOrigins(env).includes(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    'vary': 'origin',
  };
}

// Where Stripe sends the person back: only the app's own billing-done.html,
// on an address in APP_ORIGINS — never anywhere a caller names.
export function safeReturn(returnTo, env) {
  let u;
  try { u = new URL(String(returnTo || '')); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  if (!allowedOrigins(env).includes(u.origin)) return null;
  if (!u.pathname.endsWith('/' + RETURN_PAGE)) return null;
  return u.origin + u.pathname;
}

// Stripe takes form fields: {a: {b: 1}, c: [{d: 2}]} → a[b]=1&c[0][d]=2
export function formEncode(obj, prefix = '', out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') formEncode(v, key, out);
    else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  }
  return out.join('&');
}

// ---------------------------------------------------------------- the database
function supabaseKeys(env) {
  const pick = (name) => {
    try { const o = JSON.parse(env(name) || '{}'); return o && o.default ? o.default : ''; } catch { return ''; }
  };
  return {
    url: String(env('SUPABASE_URL') || '').replace(/\/+$/, ''),
    secret: pick('SUPABASE_SECRET_KEYS') || env('SUPABASE_SERVICE_ROLE_KEY') || '',
    publishable: pick('SUPABASE_PUBLISHABLE_KEYS') || env('SUPABASE_ANON_KEY') || '',
  };
}

// A new-style key (sb_…) goes on apikey only; an old JWT key on both headers.
function keyHeaders(key) {
  return key.startsWith('sb_') ? { apikey: key } : { apikey: key, authorization: 'Bearer ' + key };
}

// One of the database's billing functions, with the secret key (service_role).
export async function rpc(deps, name, args) {
  const k = supabaseKeys(deps.env);
  const res = await deps.fetch(`${k.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: Object.assign({ 'content-type': 'application/json' }, keyHeaders(k.secret)),
    body: JSON.stringify(args),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`database ${name}: ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

// Who is calling: Supabase checks the person's own sign-in token for us.
export async function callerUser(req, deps) {
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+/.test(auth)) return null;
  const k = supabaseKeys(deps.env);
  const res = await deps.fetch(`${k.url}/auth/v1/user`, {
    headers: { apikey: k.publishable, authorization: auth },
  });
  if (!res.ok) return null;
  const u = await res.json().catch(() => null);
  return u && u.id ? { id: u.id, email: u.email || '' } : null;
}

// ---------------------------------------------------------------- Stripe
export async function stripe(deps, method, path, params, idempotencyKey) {
  const headers = { authorization: 'Bearer ' + (deps.env('STRIPE_SECRET_KEY') || '') };
  let url = 'https://api.stripe.com/v1/' + path;
  let body;
  if (params && method === 'GET') url += '?' + formEncode(params);
  else if (params) { body = formEncode(params); headers['content-type'] = 'application/x-www-form-urlencoded'; }
  if (idempotencyKey) headers['idempotency-key'] = idempotencyKey;
  const res = await deps.fetch(url, { method, headers, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data && data.error && data.error.message ? data.error.message : String(res.status);
    throw new Error('stripe ' + path + ': ' + msg);
  }
  return data;
}

// The Stripe-Signature header: t=…,v1=…[,v1=…]. HMAC-SHA256 of "t.payload".
export async function verifySignature(payload, header, secret, nowSeconds) {
  if (!header || !secret) return false;
  const parts = String(header).split(',').map((p) => p.trim().split('='));
  const t = (parts.find((p) => p[0] === 't') || [])[1];
  const sigs = parts.filter((p) => p[0] === 'v1').map((p) => p[1]);
  if (!t || !/^\d+$/.test(t) || sigs.length === 0) return false;
  if (Math.abs(nowSeconds - Number(t)) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(t + '.' + payload)));
  const hex = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
  return sigs.some((s) => timingSafeEqual(s, hex));
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// What a Stripe subscription says, in the shape the database takes. Reads both
// the older (subscription.current_period_end) and newer (on the item) places,
// and Stripe's two ways of saying "cancelled at the end".
//
// V169: a subscription has the base price and, for a team, a seat line. The
// interval and period are the BASE line's; seats = the seat line's quantity
// (0 = none). seatIds: the two seat price ids (seatPriceIds(env)).
export function subscriptionFacts(sub, seatIds = []) {
  const items = (sub && sub.items && Array.isArray(sub.items.data)) ? sub.items.data : [];
  const isSeat = (it) => !!(it && it.price && seatIds.includes(it.price.id));
  const item = items.find((it) => !isSeat(it)) || items[0] || {};
  const seats = items.filter(isSeat).reduce((n, it) => n + (Number(it.quantity) || 0), 0);
  const every = (item.price && item.price.recurring && item.price.recurring.interval)
    || (item.plan && item.plan.interval) || null;
  const periodEnd = sub.current_period_end || item.current_period_end || null;
  const cancelAt = sub.cancel_at || null;
  const ends = cancelAt || periodEnd;
  return {
    status: String(sub.status || ''),
    every: every === 'month' || every === 'year' ? every : null,
    ends: ends ? new Date(ends * 1000).toISOString() : null,
    cancelling: !!(sub.cancel_at_period_end || cancelAt),
    seats,
  };
}

// ---------------------------------------------------------------- V169: seats
export function seatPriceIds(env) {
  return [env('STRIPE_PRICE_SEAT_MONTH'), env('STRIPE_PRICE_SEAT_YEAR')].filter(Boolean);
}
export function seatPriceFor(env, every) {
  return env(every === 'year' ? 'STRIPE_PRICE_SEAT_YEAR' : 'STRIPE_PRICE_SEAT_MONTH') || '';
}

// 1A / 2A: how Stripe charges a change of seats. Monthly → the part-month goes
// on the next bill (and a credit when one is freed). Yearly → the part-year is
// charged that day ("if they join in month 10 it's pro rata for the 2 months"),
// a freed one credited. In a trial nothing is owed yet: the first bill counts
// the seats on the day.
export function seatProration(every, status) {
  if (status === 'trialing') return 'none';
  return every === 'year' ? 'always_invoice' : 'create_prorations';
}

// What to do to make Stripe's subscription carry `want` seats, at the seat
// price matching its base line's interval. Pure — tested with pretend data.
//   { act: 'none' } | { act: 'add', price, quantity } | { act: 'update', item, price?, quantity }
//   | { act: 'remove', item } — plus proration (seatProration).
export function seatPlan(sub, want, env) {
  const ids = seatPriceIds(env);
  const f = subscriptionFacts(sub, ids);
  const every = f.every || 'month';
  const price = seatPriceFor(env, every);
  const items = (sub && sub.items && Array.isArray(sub.items.data)) ? sub.items.data : [];
  const seat = items.find((it) => it && it.price && ids.includes(it.price.id));
  const n = Math.max(0, Math.floor(Number(want) || 0));
  const proration = seatProration(every, String(sub && sub.status || ''));
  if (!seat) {
    if (n === 0) return { act: 'none', every, proration };
    if (!price) return { act: 'unset', every, proration };
    return { act: 'add', price, quantity: n, every, proration };
  }
  if (n === 0) return { act: 'remove', item: seat.id, every, proration };
  const wrongPrice = !!price && seat.price.id !== price;   // the base switched interval without it
  if (!wrongPrice && Number(seat.quantity) === n) return { act: 'none', every, proration };
  const out = { act: 'update', item: seat.id, quantity: n, every, proration };
  if (wrongPrice) out.price = price;
  return out;
}

const _pounds = (p) => '£' + (p % 100 === 0 ? String(p / 100) : (p / 100).toFixed(2));

// The bill in words: "£6 + 3 × £3 = £15 a month".
export function seatBillWords(seats, every) {
  const e = every === 'year' ? 'year' : 'month';
  const n = Math.max(0, Number(seats) || 0);
  const base = PENCE.base[e], each = PENCE.seat[e];
  if (n === 0) return `${_pounds(base)} a ${e} (no paid seats)`;
  return `${_pounds(base)} + ${n} × ${_pounds(each)} = ${_pounds(base + n * each)} a ${e}`;
}

function _day(iso) {
  const ms = Date.parse(String(iso || '').replace(/(\.\d{3})\d+/, '$1'));
  if (!isFinite(ms)) return '';
  try { return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/London' }); }
  catch { return new Date(ms).toISOString().slice(0, 10); }
}

// One change in words, e.g. "Sam added Jo as Engineer (+1 paid seat)".
export function seatChangeWords(c) {
  const who = String(c.person || '').trim() || 'Someone';
  const by = String(c.by_name || '').trim();
  const paid = (r) => r === 'engineer' || r === 'team_leader';
  const role = (r) => ROLE_WORDS[r] || 'member';
  const self = !!c.by_user && c.by_user === c.user_id;
  if (!paid(c.role_from) && paid(c.role_to)) {
    if (!c.role_from) return (self || !by ? `${who} joined as ${role(c.role_to)}` : `${by} added ${who} as ${role(c.role_to)}`) + ' (+1 paid seat)';
    return (by ? `${by} made ${who} ${role(c.role_to)}` : `${who} was made ${role(c.role_to)}`) + ' (+1 paid seat)';
  }
  if (!c.role_to) {
    if (self) return `${who} left (−1 paid seat)`;
    return (by ? `${by} removed ${who}` : `${who}’s account was closed`) + ' (−1 paid seat)';
  }
  return (by ? `${by} made ${who} ${role(c.role_to)}` : `${who} was made ${role(c.role_to)}`) + ' — Office is free (−1 paid seat)';
}

// 4B: the Owner's email about a run's changes. d: one row of billing_seats_due.
export function seatEmail(d, every, status) {
  const biz = String(d.name || '').trim() || 'your business';
  const e = every === 'year' ? 'year' : 'month';
  const changes = Array.isArray(d.changes) ? d.changes : [];
  const lines = changes.map((c) => `• ${_day(c.at)} — ${seatChangeWords(c)}`);
  const how = status === 'trialing'
    ? `You’re in your free trial: your first payment${_day(d.period_end) ? ' on ' + _day(d.period_end) : ''} counts the paid seats you have that day.`
    : e === 'year'
      ? 'You pay yearly: for a seat added, the rest of this year is charged today; for a seat freed, the unused part is credited to your next bill.'
      : 'You pay monthly: the part of this month for a seat added or freed is added to (or taken off) your next bill.';
  const hello = String(d.owner_name || '').trim();
  const text = [
    `Hello${hello ? ' ' + hello.split(/\s+/)[0] : ''},`,
    '',
    `The paid seats in ${biz} on PATGo have changed:`,
    '',
    ...lines,
    '',
    `Paid seats now: ${d.seats}. Engineers and Team leaders are ${_pounds(PENCE.seat[e])} a ${e} each; the Owner and Office are free.`,
    `Your PATGo plan: ${seatBillWords(d.seats, e)}.`,
    how,
    '',
    'You can see your seats any time in PATGo: Settings → Account & Sync → Business. Stripe’s receipts show every charge.',
    '',
    'If you didn’t expect this, check who’s in your business on that page — your Team leaders and Office can invite Engineers too.',
    '',
    '— PATGo',
  ].join('\n');
  return { subject: `PATGo: paid seats changed in ${biz}`, text, html: seatEmailHTML(d, e, status, changes), attachments: [EMAIL_LOGO] };
}

// V226 (p3): the same news laid out: the logo, the change, the new total. An email reader without
// HTML gets `text` above, so a fact that changes here changes there. Tables and styles on each tag:
// it is what email readers understand. ⚠ Names are typed by people: every one goes through _esc.
const _esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function _seatHow(changes, e, status, end) {
  if (status === 'trialing') return `You’re in your free trial. Your first payment${end ? ', on ' + end + ',' : ''} counts the seats you have that day.`;
  const paid = (r) => r === 'engineer' || r === 'team_leader';
  const more = changes.filter((c) => !paid(c.role_from) && paid(c.role_to)).length, less = changes.length - more;
  if (more && less) return e === 'year' ? 'The rest of this year for a new seat is charged today. The unused part of a freed one is taken off your next bill.'
    : 'The part of this month for a new seat is added to your next bill. The unused part of a freed one is taken off it.';
  const seat = (n) => n > 1 ? 'seats' : 'seat';
  if (less) return `The unused part of this ${e} for the freed ${seat(less)} is taken off your next bill.`;
  return e === 'year' ? `The rest of this year for the new ${seat(more)} is charged today.` : `The part of this month for the new ${seat(more)} is added to your next bill.`;
}

export function seatEmailHTML(d, e, status, changes) {
  const n = Math.max(0, Number(d.seats) || 0), INK = '#111827', DIM = '#4b5563';
  const font = "font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;";
  const day = (iso) => { const ms = Date.parse(String(iso || '').replace(/(\.\d{3})\d+/, '$1')); return isFinite(ms) ? new Date(ms).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/London' }) : ''; };
  // The person in bold: their name goes in after the sentence is made safe, so it can't be mistaken for another's.
  const rows = changes.map((c) => {
    const who = String(c.person || '').trim() || 'Someone';
    const m = /^(.*?)(?: \(([+−])1 paid seat\))?$/s.exec(seatChangeWords(Object.assign({}, c, { person: '\u0001' })).replace(' — Office is free', ''));   // said once, below
    const when = [day(c.at), m[2] ? (m[2] === '+' ? '1 seat added' : '1 seat freed') : ''].filter(Boolean).join(', ');
    return `<p style="margin:0 0 12px;${font}font-size:16px;line-height:23px;color:${INK}">${_esc(m[1]).replace('\u0001', () => `<strong>${_esc(who)}</strong>`)}<br><span style="color:${DIM}">${when}</span></p>`;
  }).join('');
  const line = (a, b, big) => `<tr><td style="padding:${big ? '10px 0 0' : '4px 0'};${big ? 'border-top:1px solid #d9dee7;font-weight:700;font-size:19px;' : 'font-size:16px;'}${font}line-height:24px;color:${INK}">${a}</td>`
    + `<td align="right" style="padding:${big ? '10px 0 0' : '4px 0'};${big ? 'border-top:1px solid #d9dee7;font-weight:700;font-size:19px;' : 'font-size:16px;'}${font}line-height:24px;color:${INK}">${b}</td></tr>`;
  const p = (words) => `<p style="margin:0 0 14px;${font}font-size:16px;line-height:23px;color:${INK}">${words}</p>`;
  const head = n === 0 ? 'You have no paid seats now' : n === 1 ? 'You now have 1 paid seat' : `Your paid seats are now ${n}`;
  const total = _pounds(PENCE.base[e] + n * PENCE.seat[e]);
  return `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>PATGo</title></head>`
    + `<body style="margin:0;padding:0;background:#ffffff"><div style="display:none;max-height:0;overflow:hidden">Your plan is ${total} a ${e} now.</div>`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:24px 16px">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px"><tr><td align="center" style="padding:0 0 26px"><img src="cid:patgo-logo" width="124" height="90" alt="PATGo" style="display:block;border:0"></td></tr>`
    + `<tr><td><h1 style="margin:0 0 18px;${font}font-size:25px;line-height:31px;color:${INK}">${head}</h1></td></tr>`
    + `<tr><td style="background:#eef5ff;border-radius:12px;padding:16px 18px 4px">${rows}</td></tr><tr><td style="height:14px;line-height:14px;font-size:0">&nbsp;</td></tr>`
    + `<tr><td style="border:1px solid #d9dee7;border-radius:12px;padding:12px 18px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">`
    + line('You', _pounds(PENCE.base[e])) + (n ? line(n === 1 ? '1 engineer or team leader' : `${n} engineers and team leaders`, _pounds(n * PENCE.seat[e])) : '') + line(`Each ${e}`, total, true)
    + `</table></td></tr><tr><td style="padding:16px 0 0">` + p(`${_seatHow(changes, e, status, _day(d.period_end))} People in the Office are free.`)
    + p(`Didn’t expect this? See who’s in ${_esc(String(d.name || '').trim() || 'your business')} in PATGo, under Settings, Account &amp; Sync, Business. Or reply to this email.`)
    + `</td></tr></table></td></tr></table></body></html>`;
}

export async function sendEmail(deps, to, msg) {
  const key = deps.env('RESEND_API_KEY');
  if (!key) return { ok: false, why: 'no email key' };
  if (!to) return { ok: false, why: 'no address', final: true };
  const send = (more) => deps.fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify(Object.assign({ from: fromAddress(deps.env('EMAIL_FROM')), to: [to], subject: msg.subject, text: msg.text,
                           reply_to: 'hello@patgo.co.uk' }, more)),
  });
  let res = await send(msg.html ? { html: msg.html, attachments: msg.attachments } : {});
  // V226: Resend not liking the look must never cost the Owner the news: the plain words go instead.
  if (msg.html && (res.status === 400 || res.status === 422)) res = await send({});
  if (!res.ok) {
    // V169.1: Resend's own reason kept (seat_changes.email_result) — "email 403" alone
    // didn't say whether the key, the sending domain or the address was the trouble.
    let m = '';
    try { const j = await res.json(); m = (j && (j.message || (j.error && j.error.message) || j.name)) || ''; } catch { /* no body */ }
    return { ok: false, why: ('email ' + res.status + (m ? ': ' + String(m) : '')).slice(0, 200) };
  }
  return { ok: true };
}

// ---------------------------------------------------------------- the rules
// Why a business can't start a subscription now, or null if it can.
export function checkoutRefusal(ctx) {
  if (!ctx || !ctx.org_id) return { status: 404, error: 'No business found for this account.' };
  if (ctx.role !== 'owner') return { status: 403, error: 'Only your business’s owner can subscribe.' };
  if (ctx.plan === 'comped') return { status: 409, error: 'Your account is free — there’s nothing to pay.' };
  if (ctx.stripe_subscription && LIVE.includes(ctx.status)) {
    return { status: 409, error: 'You already have a plan. Use Manage billing to change it.', manage: true };
  }
  return null;
}

// The Stripe payment page's settings. 3A: subscribing during the trial keeps
// the rest of it — the first payment is taken the day the trial would end.
// V169 (4A): the seats on the day of subscribing go on as a second line.
export function checkoutParams(ctx, every, price, back, nowSeconds, seatPrice) {
  const seats = Math.max(0, Math.floor(Number(ctx.seats) || 0));
  const p = {
    mode: 'subscription',
    customer: ctx.stripe_customer,
    client_reference_id: ctx.org_id,
    line_items: seats > 0 && seatPrice ? [{ price, quantity: 1 }, { price: seatPrice, quantity: seats }] : [{ price, quantity: 1 }],
    allow_promotion_codes: 'true',            // founders' codes (V142 round, 2)
    locale: 'en-GB',
    success_url: back + '?result=paid',
    cancel_url: back + '?result=cancelled',
    metadata: { org_id: ctx.org_id, every },
    subscription_data: { metadata: { org_id: ctx.org_id } },
  };
  if (ctx.plan === 'trial' && ctx.trial_ends_at) {
    const end = Math.floor(Date.parse(String(ctx.trial_ends_at).replace(/(\.\d{3})\d+/, '$1')) / 1000);
    if (isFinite(end) && end - nowSeconds >= TRIAL_MIN_SECONDS) p.subscription_data.trial_end = end;
  }
  return p;
}

// The subscription a Stripe message is about, and the business if it says.
export function eventTarget(event) {
  const o = event && event.data && event.data.object || {};
  if (o.object === 'subscription') return { sub: o.id, org: (o.metadata && o.metadata.org_id) || null };
  if (o.object === 'checkout.session') {
    return { sub: typeof o.subscription === 'string' ? o.subscription : (o.subscription && o.subscription.id) || null,
             org: o.client_reference_id || (o.metadata && o.metadata.org_id) || null };
  }
  if (o.object === 'invoice') {
    const s = o.subscription || (o.parent && o.parent.subscription_details && o.parent.subscription_details.subscription);
    return { sub: typeof s === 'string' ? s : (s && s.id) || null, org: null };
  }
  return { sub: null, org: null };
}

// ---------------------------------------------------------------- the handlers
// deps: { env: (name) => string, fetch, now: () => ms }

async function readBody(req) {
  try { return await req.json(); } catch { return {}; }
}

export function makeCheckout(deps) {
  return async (req) => {
    const cors = corsHeaders(req, deps.env);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'POST only' }, 405, cors);
    try {
      const user = await callerUser(req, deps);
      if (!user) return json({ error: 'Please sign in again.' }, 401, cors);
      const body = await readBody(req);
      const every = body.every === 'month' ? 'month' : body.every === 'year' ? 'year' : null;
      if (!every) return json({ error: 'Choose monthly or yearly.' }, 400, cors);
      const back = safeReturn(body.returnTo, deps.env);
      if (!back) return json({ error: 'This copy of the app can’t take payments.' }, 400, cors);
      const price = deps.env(every === 'year' ? 'STRIPE_PRICE_YEAR' : 'STRIPE_PRICE_MONTH');
      if (!price) return json({ error: 'Payments aren’t set up yet.' }, 503, cors);

      const ctx = await rpc(deps, 'billing_context', { u: user.id });
      const no = checkoutRefusal(ctx);
      if (no) return json({ error: no.error, manage: !!no.manage }, no.status, cors);
      const seatPrice = seatPriceFor(deps.env, every);
      if (Number(ctx.seats) > 0 && !seatPrice) return json({ error: 'Team seats aren’t set up yet.' }, 503, cors);

      if (!ctx.stripe_customer) {
        const made = await stripe(deps, 'POST', 'customers', {
          email: user.email || undefined,
          metadata: { org_id: ctx.org_id, user_id: user.id },
          preferred_locales: ['en-GB'],
        }, 'patgo-customer-' + ctx.org_id);
        ctx.stripe_customer = await rpc(deps, 'billing_set_customer', { o: ctx.org_id, cus: made.id }) || made.id;
      }
      const session = await stripe(deps, 'POST', 'checkout/sessions',
        checkoutParams(ctx, every, price, back, Math.floor(deps.now() / 1000), seatPrice));
      return json({ url: session.url }, 200, cors);
    } catch (e) {
      console.error('billing-checkout', e && e.message);
      return json({ error: 'Couldn’t reach the payment page. Try again in a moment.' }, 502, cors);
    }
  };
}

export function makePortal(deps) {
  return async (req) => {
    const cors = corsHeaders(req, deps.env);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'POST only' }, 405, cors);
    try {
      const user = await callerUser(req, deps);
      if (!user) return json({ error: 'Please sign in again.' }, 401, cors);
      const body = await readBody(req);
      const back = safeReturn(body.returnTo, deps.env);
      if (!back) return json({ error: 'This copy of the app can’t take payments.' }, 400, cors);
      const ctx = await rpc(deps, 'billing_context', { u: user.id });
      if (!ctx || !ctx.org_id) return json({ error: 'No business found for this account.' }, 404, cors);
      if (ctx.role !== 'owner') return json({ error: 'Only your business’s owner can manage billing.' }, 403, cors);
      if (!ctx.stripe_customer) return json({ error: 'There’s no billing yet — subscribe first.' }, 409, cors);
      const params = { customer: ctx.stripe_customer, return_url: back + '?result=portal', locale: 'en-GB' };
      // 4A: "Update card" goes straight to the card form.
      if (body.flow === 'card') params.flow_data = { type: 'payment_method_update' };
      const session = await stripe(deps, 'POST', 'billing_portal/sessions', params);
      return json({ url: session.url }, 200, cors);
    } catch (e) {
      console.error('billing-portal', e && e.message);
      return json({ error: 'Couldn’t open the billing page. Try again in a moment.' }, 502, cors);
    }
  };
}

export function makeWebhook(deps) {
  return async (req) => {
    if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
    const payload = await req.text();
    const ok = await verifySignature(payload, req.headers.get('stripe-signature'),
      deps.env('STRIPE_WEBHOOK_SECRET'), Math.floor(deps.now() / 1000));
    if (!ok) return json({ error: 'bad signature' }, 400);
    let event;
    try { event = JSON.parse(payload); } catch { return json({ error: 'bad payload' }, 400); }
    const target = eventTarget(event);
    if (!target.sub) return json({ received: true, result: 'ignored' });
    try {
      const sub = await stripe(deps, 'GET', 'subscriptions/' + encodeURIComponent(target.sub));
      const f = subscriptionFacts(sub, seatPriceIds(deps.env));
      const org = (sub.metadata && sub.metadata.org_id) || target.org || null;
      const cus = typeof sub.customer === 'string' ? sub.customer : (sub.customer && sub.customer.id) || null;
      const result = await rpc(deps, 'billing_apply', {
        o: org, cus, sub: sub.id, status: f.status, every: f.every, ends: f.ends, cancelling: f.cancelling,
      });
      // V169: what Stripe's subscription now carries — the seats function puts it
      // right if it isn't the database's count (a change made on Stripe's own site).
      if (/^plan /.test(String(result))) {
        await rpc(deps, 'billing_seats_record', { o: org, cus, n: LIVE.includes(f.status) ? f.seats : null });
      }
      await rpc(deps, 'billing_event_log', { eid: event.id, etype: event.type, o: org, outcome: String(result) });
      return json({ received: true, result });
    } catch (e) {
      console.error('stripe-webhook', event.id, e && e.message);
      return json({ error: 'try again' }, 500);   // Stripe retries
    }
  };
}

// V169 — billing-seats. Started by the phone that changed a seat (straight away)
// and by the database every 10 minutes while anything is owed (seats_nudge). It
// takes no orders from the caller: it only ever makes Stripe match the
// DATABASE's count and tells the Owner what the database wrote down, so being
// called too often, or by anyone, changes nothing (Deployed with "Verify JWT"
// OFF, like the webhook). Each business on its own: one that fails waits for the
// next run and never stops the others.
export async function seatsRun(deps) {
  const due = await rpc(deps, 'billing_seats_due', {});
  const out = [];
  for (const d of Array.isArray(due) ? due : []) {
    const r = { org: d.org_id, stripe: 'not billed', email: '' };
    try {
      let live = false, every = d.every, status = d.status;
      if (d.billable && d.subscription) {
        const sub = await stripe(deps, 'GET', 'subscriptions/' + encodeURIComponent(d.subscription));
        live = LIVE.includes(sub.status);
        status = sub.status;
        if (live) {
          const plan = seatPlan(sub, d.seats, deps.env);
          every = plan.every;
          const last = (d.changes || []).reduce((m, c) => Math.max(m, Number(c.id) || 0), 0);
          const key = `patgo-seats-${d.org_id}-${plan.act}-${d.seats}-${last}`;
          if (plan.act === 'unset') throw new Error('seat price not set');
          if (plan.act === 'add') {
            await stripe(deps, 'POST', 'subscription_items', { subscription: sub.id, price: plan.price,
              quantity: plan.quantity, proration_behavior: plan.proration }, key);
          } else if (plan.act === 'update') {
            await stripe(deps, 'POST', 'subscription_items/' + encodeURIComponent(plan.item),
              { quantity: plan.quantity, price: plan.price, proration_behavior: plan.proration }, key);
          } else if (plan.act === 'remove') {
            await stripe(deps, 'DELETE', 'subscription_items/' + encodeURIComponent(plan.item),
              { proration_behavior: plan.proration }, key);
          }
          r.stripe = plan.act === 'none' ? 'in step' : plan.act + ' ' + d.seats;
        }
        await rpc(deps, 'billing_seats_record', { o: d.org_id, cus: null, n: live ? d.seats : null });
      }
      const ids = (d.changes || []).map((c) => c.id);
      if (ids.length) {
        if (!live) {
          // 4A: free in the trial (and comped never pays) — nothing on a bill to tell.
          await rpc(deps, 'billing_seats_told', { o: d.org_id, ids, outcome: 'no bill' });
          r.email = 'no bill';
        } else {
          const claimed = await rpc(deps, 'billing_seats_told', { o: d.org_id, ids, outcome: 'sending' });
          const mine = Array.isArray(claimed) ? claimed.map(Number) : [];
          if (mine.length) {
            const msg = seatEmail(Object.assign({}, d, { changes: d.changes.filter((c) => mine.includes(Number(c.id))) }), every, status);
            let sent;
            try { sent = await sendEmail(deps, d.owner_email, msg); } catch (e) { sent = { ok: false, why: 'email failed' }; }
            await rpc(deps, 'billing_seats_result', { o: d.org_id, ids: mine,
              outcome: sent.ok ? 'sent' : sent.why, retry: !sent.ok && !sent.final });
            r.email = sent.ok ? 'sent' : sent.why;
          }
        }
      }
    } catch (e) {
      console.error('billing-seats', d.org_id, e && e.message);
      r.error = 'try again';
    }
    out.push(r);
  }
  return out;
}

export function makeSeats(deps) {
  return async (req) => {
    const cors = corsHeaders(req, deps.env);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'POST only' }, 405, cors);
    try {
      const done = await seatsRun(deps);
      return json({ done: done.length, results: done.map((r) => ({ stripe: r.stripe, email: r.email, error: r.error })) }, 200, cors);
    } catch (e) {
      console.error('billing-seats', e && e.message);
      return json({ error: 'try again' }, 500, cors);
    }
  };
}

// V169 (3A) — billing-switch: monthly ↔ yearly from the app, the base and the
// seats together (Stripe's own billing page can't change a plan with two lines).
// At once, the unused time credited (always_invoice); in the trial nothing is
// owed yet, so nothing is charged. Only the Owner; never a cancelled plan
// (turn it back on first) — Stripe would carry the cancellation over anyway.
export function switchRefusal(ctx, every) {
  if (!ctx || !ctx.org_id) return { status: 404, error: 'No business found for this account.' };
  if (ctx.role !== 'owner') return { status: 403, error: 'Only your business’s owner can change the plan.' };
  if (ctx.plan === 'comped') return { status: 409, error: 'Your account is free — there’s nothing to change.' };
  if (!ctx.stripe_subscription || !LIVE.includes(ctx.status)) return { status: 409, error: 'There’s no plan to change — subscribe first.' };
  if (ctx.cancelling) return { status: 409, error: 'Your plan is set to end. Turn it back on in Manage billing first, then switch.' };
  if (ctx.every === every) return { status: 409, error: every === 'year' ? 'You’re already on yearly.' : 'You’re already on monthly.' };
  return null;
}

export function switchParams(sub, every, env) {
  const ids = seatPriceIds(env);
  const items = (sub && sub.items && Array.isArray(sub.items.data)) ? sub.items.data : [];
  const base = env(every === 'year' ? 'STRIPE_PRICE_YEAR' : 'STRIPE_PRICE_MONTH');
  const seat = seatPriceFor(env, every);
  return {
    items: items.map((it) => ({ id: it.id, price: it.price && ids.includes(it.price.id) ? seat : base })),
    proration_behavior: sub.status === 'trialing' ? 'none' : 'always_invoice',
    metadata: { org_id: (sub.metadata && sub.metadata.org_id) || undefined, switched_to: every },
  };
}

export function makeSwitch(deps) {
  return async (req) => {
    const cors = corsHeaders(req, deps.env);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'POST only' }, 405, cors);
    try {
      const user = await callerUser(req, deps);
      if (!user) return json({ error: 'Please sign in again.' }, 401, cors);
      const body = await readBody(req);
      const every = body.every === 'month' ? 'month' : body.every === 'year' ? 'year' : null;
      if (!every) return json({ error: 'Choose monthly or yearly.' }, 400, cors);
      if (!deps.env(every === 'year' ? 'STRIPE_PRICE_YEAR' : 'STRIPE_PRICE_MONTH') || !seatPriceFor(deps.env, every)) {
        return json({ error: 'Payments aren’t set up yet.' }, 503, cors);
      }
      const ctx = await rpc(deps, 'billing_context', { u: user.id });
      const no = switchRefusal(ctx, every);
      if (no) return json({ error: no.error }, no.status, cors);
      const sub = await stripe(deps, 'GET', 'subscriptions/' + encodeURIComponent(ctx.stripe_subscription));
      if (!LIVE.includes(sub.status)) return json({ error: 'There’s no plan to change — subscribe first.' }, 409, cors);
      const now = await stripe(deps, 'POST', 'subscriptions/' + encodeURIComponent(sub.id), switchParams(sub, every, deps.env),
        `patgo-switch-${ctx.org_id}-${every}-${sub.items && sub.items.data && sub.items.data.map((i) => i.id + ':' + (i.price && i.price.id)).join(',')}`);
      // Stripe's answer is its latest word on the subscription — recorded now, so
      // the page shows it at once (the webhook says the same a moment later).
      const f = subscriptionFacts(now, seatPriceIds(deps.env));
      const cus = typeof now.customer === 'string' ? now.customer : (now.customer && now.customer.id) || null;
      await rpc(deps, 'billing_apply', { o: ctx.org_id, cus, sub: now.id, status: f.status, every: f.every,
        ends: f.ends, cancelling: f.cancelling });
      await rpc(deps, 'billing_seats_record', { o: ctx.org_id, cus: null, n: f.seats });
      return json({ ok: true, every: f.every }, 200, cors);
    } catch (e) {
      console.error('billing-switch', e && e.message);
      return json({ error: 'Couldn’t change your plan. Try again in a moment — nothing has changed.' }, 502, cors);
    }
  };
}

// The real thing, on Supabase.
export function denoDeps() {
  return { env: (k) => Deno.env.get(k), fetch: (...a) => fetch(...a), now: () => Date.now() };
}

// V226: PATGo's logo for the emails (288 x 209, drawn from icons.js patgoLogoHTML). It travels inside the
// email (content_id), so it needs no web address and shows without "load pictures".
export const EMAIL_LOGO = { filename: 'patgo.png', content_id: 'patgo-logo', content_type: 'image/png', content: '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' };

// (c) 2026 Peter Birchley. All rights reserved.
