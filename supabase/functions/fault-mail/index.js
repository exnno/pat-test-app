// PATGo cloud — V227 — fault-mail: Peter told about a fault nobody has reported before
// (c) 2026 Peter Birchley. All rights reserved.
//
// Deployed with "Verify JWT" OFF: it takes no orders from the caller. It asks the database what is new
// (fault_mail_due, the service key only), sends one email, and says it went (fault_mail_done). The
// database asks for it (faults_tick, hourly, only when there is something) and gives an answer once an
// hour at most, so calling it at any other time does nothing.
// ⚠ A report is anonymous (faults.js). Never log or send anything about whoever called.
// One file, no imports: paste it as it is into the dashboard's editor.

function keys(env) {
  const pick = (name) => {
    try { const o = JSON.parse(env(name) || '{}'); return o && o.default ? o.default : ''; } catch { return ''; }
  };
  return {
    url: String(env('SUPABASE_URL') || '').replace(/\/+$/, ''),
    secret: pick('SUPABASE_SECRET_KEYS') || env('SUPABASE_SERVICE_ROLE_KEY') || '',
  };
}
// A new-style key (sb_…) goes on apikey only; an old JWT key on both headers.
function keyHeaders(key) {
  return key.startsWith('sb_') ? { apikey: key } : { apikey: key, authorization: 'Bearer ' + key };
}
async function rpc(deps, name, args) {
  const k = keys(deps.env);
  const res = await deps.fetch(`${k.url}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, keyHeaders(k.secret)),
    body: JSON.stringify(args),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`database ${name}: ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

// The same as ../_shared/billing.js (V169.1): a pasted address with quotes round it still works.
const DEFAULT_FROM = 'PATGo <hello@mail.patgo.co.uk>';
function fromAddress(raw) {
  const v = String(raw || '').trim().replace(/^["'\u2018\u2019\u201c\u201d]+|["'\u2018\u2019\u201c\u201d]+$/g, '').trim();
  const ok = /^[^<>@\s]+@[^<>@\s]+\.[^<>@\s]+$/.test(v) || /^[^<>]*<[^<>@\s]+@[^<>@\s]+\.[^<>@\s]+>$/.test(v);
  return ok ? v : DEFAULT_FROM;
}

const KINDS = { tap: 'A tap that failed', start: 'PATGo didn’t start', error: 'A failure while it was open', promise: 'A failure while it was open', save: 'Something wasn’t saved',
  read: 'Saved data couldn’t be read', report: 'A certificate or report wasn’t made', export: 'An export wasn’t made' };

export function faultEmail(faults) {
  const n = faults.length, list = (a) => (Array.isArray(a) ? a : []).slice(0, 6).join(', ');
  const one = (f) => [KINDS[f.kind] || 'A failure', f.words, '',
    f.pages && f.pages.length ? `Page: ${list(f.pages)}` : '', f.place ? `Where in the code: ${f.place}` : '', `Version: ${f.v || 'not known'}`,
    `Device: ${list(f.devices) || 'not said'}`, `Reported: ${f.n === 1 ? 'once' : f.n + ' times'}`].filter((x, i) => x || i === 2).join('\n');
  return {
    subject: n === 1 ? 'PATGo: a new error' : `PATGo: ${n} new errors`,
    text: `${n === 1 ? 'PATGo has gone wrong in a way it hasn’t before.' : `PATGo has gone wrong in ${n} ways it hasn’t before.`}\n\n${faults.map(one).join('\n\n----\n\n')}\n\n`
      + 'The reports don’t say whose device it was. The same error won’t be emailed again; how often it happens is counted.\nTo have it looked into, ask Claude in the PAT App project: “read the error reports”.\n',
  };
}

export async function faultMailRun(deps) {
  const due = await rpc(deps, 'fault_mail_due', {});
  if (!due || !Array.isArray(due.faults) || !due.faults.length) return 'nothing new';
  const key = deps.env('RESEND_API_KEY');
  let ok = false, why = 'no email key';
  if (key) {
    try {
      const res = await deps.fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
        body: JSON.stringify(Object.assign({ from: fromAddress(deps.env('EMAIL_FROM')), to: [due.to] }, faultEmail(due.faults))),
      });
      ok = res.ok; why = ok ? 'sent' : 'email ' + res.status;
    } catch { why = 'email failed'; }
  }
  await rpc(deps, 'fault_mail_done', { sigs: due.faults.map((f) => f.sig), ok, why });
  return why;
}

export function makeFaultMail(deps) {
  return async (req) => {
    const out = (b, s) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
    if (req.method !== 'POST') return out({ error: 'POST only' }, 405);
    try { await faultMailRun(deps); return out({ ok: true }, 200); }
    catch (e) { console.error('fault-mail', e && e.message); return out({ error: 'try again' }, 500); }
  };
}

if (typeof Deno !== 'undefined') {
  Deno.serve(makeFaultMail({ env: (k) => Deno.env.get(k), fetch: (...a) => fetch(...a) }));
}
