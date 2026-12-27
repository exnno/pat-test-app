// ============== PATGo PWA — V127 — The plan: trial end, grace, the lock (V142: + paying; V143: + enforcement; V168: each business on its own plan; V169: seats in the prices, monthly ↔ yearly in PATGo; V180: your own plan beside a seat) ==============
// (c) 2026 Peter Birchley. All rights reserved.
//
// WHAT THIS FILE OWNS. What the signed-in account's plan means on this phone:
// when the free trial ends, the 7 days' grace after it (3A), the lock after that,
// the four nudges towards paying (6) and Renew now (10A). Optional subsystem
// (MAP rule 6): every caller is typeof-guarded and everything here fails OPEN —
// a broken plan.js must never stop an engineer logging. The lock is not the
// thing protecting anyone's data, so when in doubt it lets the work through.
//
// THE RULES (locked 14 Oct, Peter):
//   2A  a trial counts as ended once trial_ends_at has passed — the phone
//       decides, because no server job sets `lapsed` yet. A `lapsed` from the
//       database is honoured too (Stage 13's billing will set it).
//   3A  PLAN_GRACE_DAYS after the end, everything still works.
//   4A  from PLAN_WARN_DAYS before the end, a line on the Jobs list.
//   5B  what is sold is the workflow, not the cloud: after the grace the
//       account is LOCKED on this phone — no new jobs, no logging, no new
//       certificates (8B), a job in progress included (9A).
//   6   four touches, each with Renew now: the line before the end, one sheet
//       when it ends, the countdown line, one more sheet on the last day.
//   10A Renew now opens PLAN_RENEW_URL, or an email until there is one.
//
// ⚠ WHAT THE LOCK IS NOT. Never a lock on the engineer's own records: every job
// still opens to view, and Export everything, the backup, CSV export, deleting
// and the cloud all keep working (8B, and V125 exists so a customer can always
// leave with everything). The sync keeps running too (Claude's call in the V127
// spec): nothing new can be logged anyway, and the cloud copy staying current is
// the customer-first side of the 7-year promise.
//
// ⚠ WHAT THE LOCK DOES NOT STOP YET. It belongs to the signed-in account, so a
// phone signed out has no plan and no lock — and today anyone can use PATGo
// without an account. Peter's launch plan closes that: the product site needs
// an account and a plan, and the free site goes (roadmap). Until then this is
// the mechanism, built and tested, not yet the fence.
//
// TIME. "Now" is the later of the phone's clock and the latest SERVER time this
// phone has seen (the issue time of the stored sign-in, kept in the record), so
// winding the phone's clock back does not move the end. The phone's own clock
// never ratchets the record forward: a phone whose clock was once wrong in the
// future must not stay locked after it is put right.
//
// V143 — ENFORCEMENT (Peter, 21 Oct: 1A 2A 3A 4A 5A).
//   3A  A paid plan that stops counts its grace from the date the SERVER says it
//       lapsed (lapsed_at, kept on the business and copied to each profile), so
//       every phone and the server agree. Without it (a database before V143)
//       the old rule stands. ⚠ The old rule counted from the trial's end when
//       that was earlier — weeks earlier for a plan that had been paid — so a
//       cancelled subscription locked at once with no grace. lapsed_at wins.
//   4A  A phone that hasn't read its plan for PLAN_CHECK_DAYS is held as if
//       locked ("unchecked"), until it reads it once — airplane mode is not a
//       way to keep logging. Comped never. A phone that has never read a plan
//       has no record and so no hold (V127, unchanged).
//   1A/2A  The SERVER refuses a locked business's uploads from 7 days after the
//       phone lock (supabase/v143-enforcement.sql). The phone hears it from
//       sync.js (5A: its own line, no more tries until the plan changes — see
//       syncPlanChecked, called from planNote below).

const PLAN_DAY_MS = 24 * 60 * 60 * 1000;
let _planRefreshing = false;
let _planHooked = false;

// ---- the record ------------------------------------------------------------
function _planRead() {
  try {
    const raw = localStorage.getItem(PLAN_KEY);
    if (!raw) return null;
    const r = JSON.parse(raw);
    return (r && typeof r === 'object' && typeof r.uid === 'string' && r.uid) ? r : null;
  } catch (e) { return null; }
}

function _planWrite(rec) {
  try { localStorage.setItem(PLAN_KEY, JSON.stringify(rec)); } catch (e) { /* private mode: read again next start */ }
}

// The signed-in account's id, '' when nobody is (or cloud.js is missing).
function _planUid() {
  try { return (typeof cloudUserId === 'function') ? (cloudUserId() || '') : ''; } catch (e) { return ''; }
}

// The record for the account signed in now — another login's is ignored.
// V148 (4A): where an account is required, a phone whose owner is signed out
// keeps the owner's plan — so signing out gets round no lock and no 30-day
// check. Elsewhere (the test site today) nothing changes: signed out, no plan.
function _planOwnerUid() {
  try {
    if (typeof cloudSignedOutOwner !== 'function' || !cloudSignedOutOwner()) return '';
    const o = (typeof cloudOwner === 'function') ? cloudOwner() : null;
    return (o && o.id) || '';
  } catch (e) { return ''; }
}
function _planSignedOut() { return !_planUid() && !!_planOwnerUid(); }

function planRecord() {
  const uid = _planUid() || _planOwnerUid();
  if (!uid) return null;
  const r = _planRead();
  return (r && r.uid === uid) ? r : null;
}

// The server's time as last seen: the stored sign-in's issue time (cloud.js).
function _planServerSeen() {
  try {
    const s = (typeof _cloudReadStoredSession === 'function') ? _cloudReadStoredSession() : null;
    const t = s ? Number(s.issuedAt) : 0;
    return isFinite(t) && t > 0 ? t : 0;
  } catch (e) { return 0; }
}

function planNow(rec) {
  const seen = Math.max(Number(rec && rec.serverAt) || 0, _planServerSeen());
  return Math.max(Date.now(), seen);
}

// The profile row just read (cloud.js's check, or planRefresh) becomes the
// record. Keeps which nudges were shown, so a re-read never repeats one.
function planNote(row) {
  const uid = _planUid();
  if (!uid || !row || typeof row !== 'object') return null;
  const old = planRecord() || {};
  const plan = typeof row.plan === 'string' ? row.plan : null;
  const rec = {
    uid,
    plan,
    trialEndsAt: typeof row.trial_ends_at === 'string' ? row.trial_ends_at : null,
    lapsedAt: typeof row.lapsed_at === 'string' ? row.lapsed_at : null,     // V143 (3A): the server's date
    lapsedSeenAt: null,
    serverAt: Math.max(Number(old.serverAt) || 0, _planServerSeen()),
    checkedAt: Date.now(),
    shownEnded: old.shownEnded || '',
    shownLastDay: old.shownLastDay || '',
  };
  if (old.thanksDue) rec.thanksDue = true;   // V144 (8A): a thank-you still owed survives a re-read
  // A `lapsed` with no trial end behind it (a paid plan that stopped) counts its
  // grace from the first time this phone heard about it. Back to anything else
  // and that is forgotten.
  if (plan === 'lapsed') rec.lapsedSeenAt = Number(old.lapsedSeenAt) || planNow(rec);
  _planWrite(rec);
  _planHook();
  // V143 (5A): a fresh read that says this business may work again lets the
  // cloud try again (sync.js stopped after the server refused). Still locked:
  // it stays stopped — trying again would only be refused again.
  try { if (typeof syncPlanChecked === 'function') syncPlanChecked(!planLocked()); } catch (e) { /* optional — rule 6 */ }
  return rec;
}

// ---- the rules -------------------------------------------------------------
// The database sends microseconds ("2026-10-14T09:00:00.123456+00:00"). V8 reads
// that; older Safari / WebKit has refused fractions longer than milliseconds,
// and a refused date reads as "no end" — a trial that never ends. Cut to three.
function _planIsoForSafari(s) {
  return String(s || '').replace(/(\.\d{3})\d+/, '$1');
}
function _planTime(s) {
  return Date.parse(_planIsoForSafari(s));
}

// Pure: the record and a time in, the phase out.
//   none    no account, no record, or a plan this version does not know (open)
//   paid    active or comped
//   trial   a trial, more than PLAN_WARN_DAYS from its end (or no end at all)
//   ending  a trial within PLAN_WARN_DAYS of its end              (4A)
//   grace   ended, inside PLAN_GRACE_DAYS — everything still works (3A)
//   locked  after the grace                                         (5B)
// V143 (4A): any phase but locked (and never comped) also carries
// unchecked: true once the plan was last read PLAN_CHECK_DAYS ago or more.
function planStatus(rec, now) {
  if (!rec || typeof rec !== 'object') return { phase: 'none' };
  const st = _planPhase(rec, now);
  if (st.phase !== 'locked' && st.phase !== 'none' && rec.plan !== 'comped') {
    const checked = Number(rec.checkedAt) || 0;
    if (checked > 0 && now >= checked + PLAN_CHECK_DAYS * PLAN_DAY_MS) st.unchecked = true;
  }
  return st;
}

function _planPhase(rec, now) {
  const p = rec.plan;
  if (p === 'active' || p === 'comped') return { phase: 'paid' };
  const lapsed = p === 'lapsed';
  let start;
  if (p === 'trial') {
    start = _planTime(rec.trialEndsAt);
    if (!isFinite(start)) return { phase: 'trial' };          // no end date: never ends
  } else if (lapsed) {
    const la = _planTime(rec.lapsedAt);
    if (isFinite(la)) {
      start = la;                                             // V143 (3A): the server's date
    } else {
      const te = _planTime(rec.trialEndsAt);
      const seen = Number(rec.lapsedSeenAt) || now;
      start = (isFinite(te) && te <= seen) ? te : seen;
    }
  } else {
    return { phase: 'none' };                                 // unknown: fail open
  }
  const lockAt = start + PLAN_GRACE_DAYS * PLAN_DAY_MS;
  const base = { endsAt: start, lockAt, lapsed };
  if (!lapsed && now < start) {
    return Object.assign({ phase: now >= start - PLAN_WARN_DAYS * PLAN_DAY_MS ? 'ending' : 'trial' }, base);
  }
  if (now < lockAt) {
    return Object.assign({ phase: 'grace', daysLeft: Math.max(1, Math.ceil((lockAt - now) / PLAN_DAY_MS)) }, base);
  }
  return Object.assign({ phase: 'locked' }, base);
}

function planCurrent() {
  try {
    const rec = planRecord();
    return planStatus(rec, planNow(rec));
  } catch (e) { return { phase: 'none' }; }
}

// V143 (4A): held until the plan is checked counts as locked for every gate.
function planLocked() {
  const st = planCurrent();
  return st.phase === 'locked' || !!st.unchecked;
}

// The one gate. Every place that starts a job, logs a test or makes a
// certificate asks this first: true = carry on; false = locked, and the Renew
// (or V143: Check now) sheet is already up. Fails open.
// V168: given the job (or { businessId } for a job about to be made), the JOB'S
// business decides — planStatusFor. Given nothing (null), the account, as before.
function planGate(job) {
  if (job !== undefined && job !== null && _planMulti()) return _planGateFor(job);
  let st = null;
  try { st = planCurrent(); } catch (e) { st = null; }
  if (!st || (st.phase !== 'locked' && !st.unchecked)) return true;
  try { if (st.phase === 'locked') planShowLocked(); else planShowUnchecked(); } catch (e) { /* the refusal stands without its sheet */ }
  return false;
}

// ---- V168: each business on its own plan (Peter, 11 Nov; round 14 Nov 0B 5A 6A) --
// A job follows ITS business's plan: a member's own lapsed business locks only its
// own jobs, and a paid team's jobs carry on ("a paid seat anywhere" no longer
// unlocks a lapsed business's jobs — Peter, 11 Nov). The phone learns each
// business's plan from my_business_plans (business.js businessPlansApply → each
// stored business's p / te / la).
// ⚠ ONLY for someone in two or more businesses (_planMulti). Someone in one
// business goes by the account's record exactly as before — the record is what a
// payment updates first (billingRead), so a lone business never waits on a second
// read to unlock. And the account record still decides the 30-day hold (V143 4A)
// for every business: checkedAt is the account's.
function _planMulti() {
  try { return typeof businessList === 'function' && businessList().length >= 2; } catch (e) { return false; }
}

// The business of a job, of { businessId }, or of a business id ('' = the main
// one) — the stored record, or null.
function planBusinessOf(x) {
  try {
    if (typeof businessList !== 'function') return null;
    const id = (typeof x === 'string') ? x : (x && typeof x === 'object' ? x.businessId : '');
    const list = businessList();
    const b = (typeof businessValidId === 'function' && businessValidId(id)) ? list.find(y => y.id === id) : null;
    return b || (typeof businessDefault === 'function' ? businessDefault() : null);
  } catch (e) { return null; }
}

// The plan status of a job's business. Falls back to the account's (planCurrent)
// when the phone doesn't know that business's plan (a database before V168, or
// not read yet) — the cover, as V155 did.
function planStatusFor(x) {
  try {
    const acc = planRecord();
    if (!acc || !_planMulti()) return planCurrent();
    const b = planBusinessOf(x);
    if (!b || !b.p) return planCurrent();
    const rec = { plan: b.p, trialEndsAt: b.te || null, lapsedAt: b.la || null, lapsedSeenAt: null, checkedAt: acc.checkedAt };
    return planStatus(rec, planNow(acc));
  } catch (e) { return { phase: 'none' }; }
}

function planLockedFor(x) {
  const st = planStatusFor(x);
  return st.phase === 'locked' || st.unchecked === true;
}

function _planGateFor(job) {
  let st = null;
  try { st = planStatusFor(job); } catch (e) { st = null; }
  if (!st || (st.phase !== 'locked' && st.unchecked !== true)) return true;
  try {
    const b = planBusinessOf(job);
    if (st.phase === 'locked' && b) planShowLockedFor(b); else if (st.phase === 'locked') planShowLocked(); else planShowUnchecked();
  } catch (e) { /* the refusal stands without its sheet */ }
  return false;
}

// V180: is this business put aside (business.js)? Their own, unpaid, with a seat elsewhere.
function _planAside(b) {
  try { return typeof businessIsAside === 'function' && businessIsAside(b); } catch (e) { return false; }
}

function _planBizName(b) {
  return (typeof businessLabel === 'function') ? businessLabel(b) : 'This business';
}

// The refusal for one business (someone in two or more). The Owner renews — on
// the Subscription page, which looks after the MAIN business; an Owner whose own
// business isn't main makes it main first (the Business page). Anyone else: the
// owner looks after it (V155 8A's words).
function planShowLockedFor(b) {
  const name = _planBizName(b);
  const owner = b.role === 'owner';
  const choices = [];
  if (_planSignedOut()) choices.push(_planSignInChoice());
  else if (owner && b.def) choices.push({ label: 'Renew now', style: 'primary', onPick: () => planRenew() });
  else if (_planAside(b)) choices.push({ label: 'See plans', style: 'primary', onPick: () => setView('cloudSubscription') });   // V180
  else if (owner) choices.push({ label: 'Business page', style: 'primary', onPick: () => setView('cloudBusiness') });
  else choices.push({ label: 'Check now', style: 'primary', onPick: () => planCheckNow() });
  if (typeof exportAllOpen === 'function') choices.push({ label: 'Export everything', style: 'secondary', onPick: () => exportAllOpen() });
  const how = owner
    ? (b.def ? 'until you renew' : _planAside(b) ? 'until you subscribe for your own work' : 'until it’s renewed — make it your main business on the Business page, then renew it on the Subscription page')
    : `— ${PLAN_MEMBER_WORDS}`;
  openChoiceSheet({
    title: owner ? 'Renew to carry on' : `${name}’s plan has ended`,
    message: `${name}’s PATGo plan has ended, so ${PLAN_LOCKED_WORDS} for its jobs are paused ${how}. Jobs for your other businesses carry on as normal. ${PLAN_SAFE_WORDS}`,
    choices,
    cancelLabel: 'Close',
  });
}

// 6A — which business the Jobs list line and the sheets are about (someone in two
// or more): only one you OWN that matters here — it has jobs on this phone, or
// other people in it — and the one in the worst state (locked, then the grace,
// then a trial ending). A business that doesn't matter here (an engineer's own
// business left idle after joining a team) gets nothing; every business's jobs
// carry their own quiet line (planJobLineHTML). Returns { b, st } or null.
const _PLAN_WORST = { locked: 3, grace: 2, ending: 1 };
function _planJobsIn(b) {
  try {
    const key = (typeof jobBusinessKey === 'function') ? (b.def ? '' : b.id) : '';
    return (state.sessions || []).some(s => s && jobBusinessKey(s) === key);
  } catch (e) { return false; }
}
function planNagBusiness() {
  if (!_planMulti()) return null;
  let best = null;
  for (const b of businessList()) {
    if (b.role !== 'owner') continue;
    if (_planAside(b)) continue;   // V180: put aside — its jobs say so themselves; nothing to nag about
    if (!(b.n >= 2) && !_planJobsIn(b)) continue;
    const st = planStatusFor(b.id);
    const paused = _planCloudPausedFor(b);
    const w = (_PLAN_WORST[st.phase] || 0) + (paused ? 4 : 0);
    if (!w) continue;
    if (!best || w > best.w) best = { b, st, w, paused };
  }
  return best;
}

// V168: the cloud has refused this business's changes (sync.js, per business).
function _planCloudPausedFor(b) {
  try {
    if (typeof syncPlanRefusedFor !== 'function') return _planCloudPaused();
    return syncPlanRefusedFor(b.def ? '' : b.id);
  } catch (e) { return false; }
}

function _planNagText(n) {
  const name = _planBizName(n.b), st = n.st;
  if (st.phase === 'locked') {
    return n.paused
      ? `${name}’s plan has ended, so ${PLAN_LOCKED_WORDS} for its jobs are locked and its cloud syncing is paused. Renew to carry on.`
      : `${name}’s plan has ended, so ${PLAN_LOCKED_WORDS} for its jobs are locked. Renew to carry on.`;
  }
  if (n.paused) return `Cloud syncing is paused for ${name}’s jobs because its plan has ended. Renew to resume — your work remains safe on this device.`;
  if (st.phase === 'ending') return `${name}’s free trial ends on ${_planDate(st.endsAt)}.`;
  if (st.phase === 'grace') return `${name}’s plan has ended. ${_planCountdownWords(st).replace('Logging locks', 'Logging on its jobs locks')}`;
  return '';
}

function _planNagButton(n, id) {
  if (_planSignedOut()) return '<button class="backup-banner-action primary" id="' + id + '" data-action="settings-page" data-arg="cloudAccount">Sign in</button>';
  return n.b.def
    ? `<button class="backup-banner-action primary" id="${id}" data-action="plan-renew">Renew now</button>`
    : `<button class="backup-banner-action primary" id="${id}" data-action="settings-page" data-arg="cloudBusiness">Business page</button>`;
}

// The quiet line on a job of a business whose plan has ended (6A) — every
// business, owned or not; someone in two or more only (one business: the Jobs
// list line says it). '' otherwise.
function planJobLineText(sess) {
  if (!_planMulti() || !sess) return '';
  const b = planBusinessOf(sess);
  if (!b || !b.p) return '';
  const st = planStatusFor(sess);
  const paused = _planCloudPausedFor(b);
  if (st.phase !== 'locked' && st.phase !== 'grace' && !paused) return '';
  const name = _planBizName(b);
  const who = _planAside(b) ? 'your own work needs its own plan (Account & Sync → Subscription)'   // V180
    : b.role === 'owner' ? 'renew it to carry on' : PLAN_MEMBER_WORDS;
  if (st.phase === 'locked') return `${name}’s plan has ended, so this job is locked for logging and certificates — ${who}.`;
  if (paused) return `${name}’s plan has ended, so this job isn’t syncing — ${who}. It’s safe on this device.`;
  return `${name}’s plan has ended — ${who}. ${_planCountdownWords(st).replace('Logging locks', 'Logging on this job locks')}`;
}

function planJobLineHTML(sess) {
  const text = planJobLineText(sess);
  return text ? `<p class="plan-job-line" id="plan-job-line">${escapeHTML(text)}</p>` : '';
}

// ---- words -----------------------------------------------------------------
function _planDate(ms) {
  const d = new Date(ms);
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return (typeof formatDate === 'function') ? formatDate(iso) : iso;
}

// V144 (7A): whole days left of a trial — 0 once it has ended, null when there
// is no date. Pure. "26 days left" counts a part day as a day (as the countdown).
function planTrialDaysLeft(endsIso, now) {
  const t = _planTime(endsIso);
  if (!isFinite(t)) return null;
  return Math.max(0, Math.ceil((t - now) / PLAN_DAY_MS));
}

// The Account page's words after "Plan: Free trial" — "26 days left (ends
// 20/11/2026)", or "ended 20/11/2026". '' with no date.
function planTrialWords(endsIso) {
  const rec = planRecord();
  const n = planTrialDaysLeft(endsIso, planNow(rec));
  if (n === null) return '';
  const d = _planDate(_planTime(endsIso));
  if (n === 0) return `ended ${d}`;
  return `${n} day${n === 1 ? '' : 's'} left (ends ${d})`;
}

// ---- V144: the welcome (6A) and the thank-you (8A) --------------------------
// A sheet of a few short paragraphs (HTML the caller has escaped) and one or two
// buttons — the bulk-sheet pattern, as every sheet (no dialogs).
function _planHappySheet(opts) {
  if (typeof _openSheet !== 'function') return null;
  const { sheet, backdrop, cleanup } = _openSheet(opts.title);
  sheet.id = opts.id;
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">${escapeHTML(opts.title)}</h3>
      <button class="fail-close-btn" id="${opts.id}-x" aria-label="Close">&times;</button>
    </div>
    <div class="sheet-scroll plan-happy-body">
      ${opts.paras.map((p) => `<p>${p}</p>`).join('')}
    </div>
    <div class="sheet-pin" style="display:flex;flex-direction:column;gap:10px;margin-top:4px">
      <button class="btn-primary" id="${opts.id}-ok" style="width:100%">${escapeHTML(opts.okLabel)}</button>
      ${opts.second ? `<button class="btn-secondary" id="${opts.id}-second" style="width:100%">${escapeHTML(opts.second.label)}</button>` : ''}
    </div>`;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  const x = document.getElementById(opts.id + '-x');
  const ok = document.getElementById(opts.id + '-ok');
  const two = document.getElementById(opts.id + '-second');
  if (x) x.addEventListener('click', cleanup);
  if (ok) ok.addEventListener('click', cleanup);
  if (two) two.addEventListener('click', () => { cleanup(); opts.second.onPick(); });
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
  return sheet;
}

// 6A: straight after an account is made (cloud.js cloudMaybeWelcome). The end
// date is the server's, read at sign-in; PLAN_TRIAL_DAYS from now only if that
// read failed (offline at the very moment — rare).
function planShowWelcome() {
  const rec = planRecord();
  let end = _planTime(rec && rec.trialEndsAt);
  if (!isFinite(end) && state.cloud && state.cloud.trialEndsAt) end = _planTime(state.cloud.trialEndsAt);
  if (!isFinite(end)) end = Date.now() + PLAN_TRIAL_DAYS * PLAN_DAY_MS;
  const days = Math.max(1, Math.round((end - planNow(rec)) / PLAN_DAY_MS));
  return _planHappySheet({
    id: 'plan-welcome',
    title: 'Welcome to PATGo',
    paras: [
      '<strong>Thanks for joining!</strong>',
      `Your free trial runs for <strong>${days} days, until ${escapeHTML(_planDate(end))}</strong>. Everything works during the trial, and no card is needed.`,
      `Subscribe any time from Settings \u2192 Account &amp; Sync \u2192 Subscription (${escapeHTML(PLAN_PRICES.month)} or ${escapeHTML(PLAN_PRICES.year)}). Subscribing early keeps the rest of your trial.`,
    ],
    okLabel: 'Start using PATGo',
    second: { label: 'See plans', onPick: () => { if (typeof setView === 'function') setView('cloudSubscription'); } },
  });
}

// 8A: once Stripe confirms the payment. interval: 'month' | 'year' | other.
function planShowThanks(interval) {
  const which = interval === 'month' ? `PATGo monthly \u2014 ${escapeHTML(PLAN_PRICES.month)}`
    : interval === 'year' ? `PATGo yearly \u2014 ${escapeHTML(PLAN_PRICES.year)}` : '';
  return _planHappySheet({
    id: 'plan-thanks',
    title: 'Thank you for subscribing!',
    paras: [
      which ? `You\u2019re on <strong>${which}</strong>.` : 'You\u2019re subscribed to PATGo.',
      'Everything carries on as before \u2014 your jobs, certificates and cloud backup.',
      'Manage your plan, card and invoices any time from Settings \u2192 Account &amp; Sync \u2192 Subscription.',
    ],
    okLabel: 'Done',
  });
}

// 8A: a thank-you is owed from the moment Stripe sends the person back paid
// (billingReturned) until this phone sees the plan as paid — on the Subscription
// page then and there, or (if Stripe took longer than the wait) the next time a
// read says paid, on the Jobs list. Kept in the plan record, so closing the app
// in between doesn't lose it; once shown, never again.
function _planOweThanks(owed) {
  const rec = planRecord();
  if (!rec) return;
  if (owed) rec.thanksDue = true; else delete rec.thanksDue;
  _planWrite(rec);
}
function planMaybeThank(here) {
  try {
    const rec = planRecord();
    if (!rec || !rec.thanksDue) return '';
    if (rec.plan !== 'active' && rec.plan !== 'comped') return '';
    if (here) {
      if (document.querySelector('body > .bulk-sheet, body > .fail-sheet, body > .modal-backdrop')) return '';
    } else if (!_planCanPrompt()) return '';
    _planOweThanks(false);
    const info = (typeof _bill === 'function' && _bill().info) || null;
    planShowThanks(info && info.interval);
    return 'thanks';
  } catch (e) { return ''; }
}

function _planEndedWords(st) {
  return st.lapsed ? 'Your PATGo plan has ended.' : 'Your free trial has ended.';
}

function _planCountdownWords(st) {
  return st.daysLeft > 1
    ? `Logging locks in ${st.daysLeft} days, on ${_planDate(st.lockAt)}.`
    : 'Logging locks within a day.';
}

const PLAN_LOCKED_WORDS = 'logging tests, starting jobs and making certificates';
const PLAN_SAFE_WORDS = 'Nothing is deleted: your jobs stay safe on this device and in the cloud, and you can export everything at any time.';

// V143 (5A): the cloud has refused this business's changes (sync.js).
function _planCloudPaused() {
  try { return typeof syncPlanRefused === 'function' && syncPlanRefused(); } catch (e) { return false; }
}

// V155 (8A): someone whose MAIN business is another person's (they joined a
// team and made it main) doesn't renew — its Owner does. The lock itself goes by
// the best plan of all their businesses (the database's cover): it only
// reaches here when none of them covers them.
function planIsMember() {
  try {
    const d = (typeof businessDefault === 'function') ? businessDefault() : null;
    return !!(d && d.role !== 'owner');
  } catch (e) { return false; }
}
const PLAN_MEMBER_WORDS = 'the business owner looks after it';

// The line itself, or '' — shared by the Jobs list and the Account page.
function planLineText(st) {
  if (!st) return '';
  const paused = _planCloudPaused();
  if (planIsMember() && !st.unchecked) {
    if (st.phase === 'locked') return `Your business’s plan has ended, so ${PLAN_LOCKED_WORDS} are locked — ${PLAN_MEMBER_WORDS}.`;
    if (paused) return `Cloud syncing is paused because your business’s plan has ended — ${PLAN_MEMBER_WORDS}. Your work remains safe on this device.`;
    if (st.phase === 'ending') return `Your business’s free trial ends on ${_planDate(st.endsAt)} — ${PLAN_MEMBER_WORDS}.`;
    if (st.phase === 'grace') return `Your business’s plan has ended — ${PLAN_MEMBER_WORDS}. ${_planCountdownWords(st)}`;
    return '';
  }
  if (st.phase === 'locked') {
    return paused
      ? `Your account is locked and cloud syncing is paused. Renew to carry on ${PLAN_LOCKED_WORDS}.`
      : `Your account is locked. Renew to carry on ${PLAN_LOCKED_WORDS}.`;
  }
  if (st.unchecked) return `PATGo hasn’t been able to confirm your plan for ${PLAN_CHECK_DAYS} days. ${_planSignedOut() ? 'Sign in' : 'Connect to the internet'} to carry on ${PLAN_LOCKED_WORDS}.`;
  if (paused) return 'Cloud syncing is paused because your PATGo subscription has ended. Renew to resume — your work remains safe on this device.';
  if (st.phase === 'ending') return `Your free trial ends on ${_planDate(st.endsAt)}.`;
  if (st.phase === 'grace') return `${_planEndedWords(st)} ${_planCountdownWords(st)}`;
  return '';
}

// V143 (4A): the button beside the line — Check now while held, else Renew now.
function _planLineButton(st, id) {
  // V148 (4A): signed out, the way on is signing in (renewing and checking both need it).
  if (_planSignedOut()) return `<button class="backup-banner-action primary" id="${id}" data-action="settings-page" data-arg="cloudAccount">Sign in</button>`;
  return ((st && st.unchecked && st.phase !== 'locked') || planIsMember())   // V155 (8A): a member checks, the Owner renews
    ? `<button class="backup-banner-action primary" id="${id}" data-action="plan-check">Check now</button>`
    : `<button class="backup-banner-action primary" id="${id}" data-action="plan-renew">Renew now</button>`;
}

// The Jobs list line (4A, 6b). Not dismissible — it is the countdown.
// V168 (6A): someone in two or more businesses — the line is about one they own
// that matters here (planNagBusiness), by name; the 30-day hold stays the
// account's.
function planBannerHTML() {
  if (_planMulti() && !planCurrent().unchecked) {
    const n = planNagBusiness();
    const text = n ? _planNagText(n) : '';
    if (!text) return '';
    return `
    <div class="backup-banner plan-banner${n.st.phase === 'locked' ? ' plan-banner-locked' : ''}" id="plan-banner">
      <div class="backup-banner-body">
        <div class="backup-banner-text" id="plan-banner-text">${escapeHTML(text)}</div>
        <div class="backup-banner-actions">
          ${_planNagButton(n, 'plan-banner-renew')}
        </div>
      </div>
    </div>
  `;
  }
  const st = planCurrent();
  const text = planLineText(st);
  if (!text) return '';
  const cls = (st.phase === 'locked' || st.unchecked) ? ' plan-banner-locked' : '';
  return `
    <div class="backup-banner plan-banner${cls}" id="plan-banner">
      <div class="backup-banner-body">
        <div class="backup-banner-text" id="plan-banner-text">${escapeHTML(text)}</div>
        <div class="backup-banner-actions">
          ${_planLineButton(st, 'plan-banner-renew')}
        </div>
      </div>
    </div>
  `;
}

// The Account page (Settings → Cloud): the same line and button.
function planAccountHTML() {
  if (_planMulti() && !planCurrent().unchecked) {   // V168 (6A): as the Jobs list line
    const n = planNagBusiness();
    const t = n ? _planNagText(n) : '';
    if (!t) return '';
    if (_planSignedOut()) return `
        <p class="muted" id="cloud-plan-status">${escapeHTML(t)}</p>`;
    return `
        <p class="muted" id="cloud-plan-status">${escapeHTML(t)}</p>
        ${n.b.def
          ? '<button class="btn-primary" id="cloud-plan-renew" data-action="plan-renew" style="margin-top:6px">Renew now</button>'
          : '<button class="btn-primary" id="cloud-plan-renew" data-action="settings-page" data-arg="cloudBusiness" style="margin-top:6px">Business page</button>'}`;
  }
  const st = planCurrent();
  const text = planLineText(st);
  if (!text) return '';
  const check = (st.unchecked && st.phase !== 'locked') || planIsMember();   // V155 (8A)
  if (_planSignedOut()) return `
        <p class="muted" id="cloud-plan-status">${escapeHTML(text)}</p>`;   // V148: the sign-in card is right below
  return `
        <p class="muted" id="cloud-plan-status">${escapeHTML(text)}</p>
        <button class="btn-primary" id="cloud-plan-renew" data-action="${check ? 'plan-check' : 'plan-renew'}" style="margin-top:6px">${check ? 'Check now' : 'Renew now'}</button>`;
}

// ---- Renew now (10A) -------------------------------------------------------
function planRenewHref() {
  const email = (state.cloud && state.cloud.email) || '';
  if (PLAN_RENEW_URL) {
    return PLAN_RENEW_URL + (PLAN_RENEW_URL.indexOf('?') === -1 ? '?' : '&') + 'email=' + encodeURIComponent(email);
  }
  const subject = encodeURIComponent('Renew my PATGo account');
  const body = encodeURIComponent(`Please renew my PATGo account.\n\nAccount: ${email || '(not shown)'}`);
  return `mailto:${PLAN_RENEW_EMAIL}?subject=${subject}&body=${body}`;
}

function planRenew() {
  // V142 (2A): with paying on, Renew now is the same choice as Subscribe — or
  // the billing page when there is a plan to look after (a card to update).
  if (typeof billingAvailable === 'function' && billingAvailable()) {
    const b = _bill();
    if (b.info && b.info.has_subscription && ['trialing', 'active', 'past_due'].indexOf(b.info.status) !== -1) {
      return billingManage(b.info.status === 'past_due' ? 'card' : '');
    }
    return billingSubscribe();
  }
  const href = planRenewHref();
  try {
    if (PLAN_RENEW_URL) {
      const w = window.open(href, '_blank', 'noopener');
      if (!w) window.location.href = href;
    } else {
      window.location.href = href;
      showToast('Opening your email app');
    }
  } catch (e) {
    showToast('Couldn’t open that. Email ' + PLAN_RENEW_EMAIL + ' to renew.');
  }
  return href;
}

// ---- the sheets ------------------------------------------------------------
// V148 (4A): signed out, the sheets' first button signs in instead.
function _planSignInChoice() {
  return { label: 'Sign in', style: 'primary', onPick: () => setView('cloudAccount') };
}
function _planChoices() {
  const out = [_planSignedOut() ? _planSignInChoice() : { label: 'Renew now', style: 'primary', onPick: () => planRenew() }];
  if (typeof exportAllOpen === 'function') out.push({ label: 'Export everything', style: 'secondary', onPick: () => exportAllOpen() });
  return out;
}

// The refusal (planGate). 9A: the same for a job in progress.
function planShowLocked() {
  openChoiceSheet({
    title: 'Renew to carry on',
    message: `Your PATGo account is locked, so ${PLAN_LOCKED_WORDS} are paused until you renew. ${PLAN_SAFE_WORDS}`,
    choices: _planChoices(),
    cancelLabel: 'Close',
  });
}

// V143 (4A): held because the plan hasn't been read for PLAN_CHECK_DAYS.
function planShowUnchecked() {
  const out = [_planSignedOut() ? _planSignInChoice() : { label: 'Check now', style: 'primary', onPick: () => planCheckNow() }];
  if (typeof exportAllOpen === 'function') out.push({ label: 'Export everything', style: 'secondary', onPick: () => exportAllOpen() });
  openChoiceSheet({
    title: 'Plan check needed',
    message: `This device hasn’t been able to confirm your PATGo plan for ${PLAN_CHECK_DAYS} days, so ${PLAN_LOCKED_WORDS} are paused. ${_planSignedOut() ? 'Sign in to confirm it' : 'Connect to the internet and tap Check now'} — it only takes a moment. ${PLAN_SAFE_WORDS}`,
    choices: out,
    cancelLabel: 'Close',
  });
}

// V143 (4A): Check now — read the plan, and say what came of it.
function planCheckNow() {
  try { if (navigator.onLine === false) { showToast('No internet connection. Connect and try again.'); return Promise.resolve(false); } } catch (e) { /* assume online */ }
  if (!_planUid()) { showToast('Sign in to check your plan.'); return Promise.resolve(false); }
  showToast('Checking your plan…');
  return planRefresh().then((ok) => {
    if (!ok) { showToast('Couldn’t reach PATGo. Check your connection and try again.'); return false; }
    showToast(planLocked() ? 'Plan checked — your account needs renewing.' : 'Plan confirmed. You can carry on.');
    return true;
  });
}

function _planShowEnded(st) {
  openChoiceSheet({
    title: st.lapsed ? 'Your plan has ended' : 'Your free trial has ended',
    message: `Everything keeps working for ${PLAN_GRACE_DAYS} more days, until ${_planDate(st.lockAt)}. After that, ${PLAN_LOCKED_WORDS} are locked until you renew. ${PLAN_SAFE_WORDS}`,
    choices: _planChoices(),
    cancelLabel: 'Not now',
  });
}

function _planShowLastDay() {
  openChoiceSheet({
    title: 'Last day before the lock',
    message: `Within a day, ${PLAN_LOCKED_WORDS} lock until you renew. ${PLAN_SAFE_WORDS}`,
    choices: _planChoices(),
    cancelLabel: 'Not now',
  });
}

// A sheet only on the Jobs list with nothing else going on — the same quiet
// moment the self-update waits for, minus the idle wait (boot.js helpers).
function _planCanPrompt() {
  if (HOME_VIEWS.indexOf(state.view) === -1) return false;
  try { if (document.visibilityState === 'hidden') return false; } catch (e) { /* showing */ }
  if (state.newForm && state.newForm.show) return false;
  if (state.tourOpen || setupShows() || startShows()) return false;   // V225
  if (state.saveFailure && !state.saveFailureDismissed) return false;
  if (typeof _updateSheetOpen === 'function' && _updateSheetOpen()) return false;
  if (typeof _updateFieldHeld === 'function' && _updateFieldHeld()) return false;
  try { if (document.querySelector('.modal-backdrop, .bulk-sheet, .fail-sheet')) return false; } catch (e) { /* no DOM */ }
  return true;
}

// 6a and the last-day sheet: each once per ending (keyed by the lock time, so
// a new trial or a later lapse asks again). Returns which sheet it showed.
function planMaybePrompt() {
  if (planMaybeThank(false)) return 'thanks';   // V144 (8A): owed from a payment
  if (_planMulti()) return _planMaybePromptFor();   // V168 (6A)
  try {
    const rec = planRecord();
    const st = planStatus(rec, planNow(rec));
    if (st.phase !== 'grace' || !_planCanPrompt()) return '';
    if (planIsMember()) return '';   // V155 (8A): the sheets say Renew now — the Owner's to do; the line still counts down
    const key = String(st.lockAt);
    if (rec.shownEnded !== key) {
      rec.shownEnded = key;
      if (st.daysLeft <= 1) rec.shownLastDay = key;   // heard about it on the last day: one sheet, not two
      _planWrite(rec);
      if (st.daysLeft <= 1) { _planShowLastDay(); return 'last'; }
      _planShowEnded(st);
      return 'ended';
    }
    if (st.daysLeft <= 1 && rec.shownLastDay !== key) {
      rec.shownLastDay = key;
      _planWrite(rec);
      _planShowLastDay();
      return 'last';
    }
  } catch (e) { /* fail open */ }
  return '';
}

// V168 (6A): someone in two or more — the ended / last-day sheets only for a
// business they own that matters here (planNagBusiness), by name, each once per
// ending of THAT business (keyed by its id and lock time).
function _planMaybePromptFor() {
  try {
    const rec = planRecord();
    if (!rec) return '';
    const n = planNagBusiness();
    if (!n || n.st.phase !== 'grace' || !_planCanPrompt()) return '';
    const st = n.st;
    const key = n.b.id + ':' + String(st.lockAt);
    const name = _planBizName(n.b);
    const choices = _planSignedOut() ? [_planSignInChoice()]
      : [n.b.def ? { label: 'Renew now', style: 'primary', onPick: () => planRenew() }
                 : { label: 'Business page', style: 'primary', onPick: () => setView('cloudBusiness') }];
    if (typeof exportAllOpen === 'function') choices.push({ label: 'Export everything', style: 'secondary', onPick: () => exportAllOpen() });
    const last = st.daysLeft <= 1;
    if (rec.shownEnded !== key || (last && rec.shownLastDay !== key)) {
      const first = rec.shownEnded !== key;
      rec.shownEnded = key;
      if (last) rec.shownLastDay = key;
      _planWrite(rec);
      openChoiceSheet(last
        ? { title: 'Last day before the lock',
            message: `Within a day, ${PLAN_LOCKED_WORDS} for ${name}’s jobs lock until it’s renewed. ${PLAN_SAFE_WORDS}`,
            choices, cancelLabel: 'Not now' }
        : { title: `${name}’s plan has ended`,
            message: `Everything keeps working for ${PLAN_GRACE_DAYS} more days, until ${_planDate(st.lockAt)}. After that, ${PLAN_LOCKED_WORDS} for its jobs are locked until it’s renewed. Jobs for your other businesses carry on. ${PLAN_SAFE_WORDS}`,
            choices, cancelLabel: 'Not now' });
      return last ? 'last' : (first ? 'ended' : '');
    }
  } catch (e) { /* fail open */ }
  return '';
}

// ---- reading the plan ------------------------------------------------------
// Redraw the Jobs list or the Account page with the new line — never under a
// sheet or the cursor (MAP rules 2/3, as _cloudRepaint).
function _planRepaint() {
  if (HOME_VIEWS.indexOf(state.view) === -1 && state.view !== 'cloudAccount' && state.view !== 'cloudSubscription') return;   // V142: + Subscription
  try {
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;
    if (document.querySelector('body > .bulk-sheet, body > .fail-sheet, body > .modal-backdrop')) return;
  } catch (e) { /* no DOM to inspect */ }
  render();
}

// Quietly read this account's profile row (its own, by id) and keep it.
// Signed in and online only; one at a time; never rejects.
function planRefresh() {
  const uid = _planUid();
  if (!uid || _planRefreshing || typeof cloudClient !== 'function') return Promise.resolve(false);
  try { if (navigator.onLine === false) return Promise.resolve(false); } catch (e) { /* assume online */ }
  _planRefreshing = true;
  let client = null;
  return cloudClient()
    .then((c) => { client = c; return c.from('profiles').select('*').eq('id', uid).maybeSingle(); })   // V143: * — lapsed_at when the database has it, nothing breaks when it doesn't
    .then((res) => {
      const row = res && !res.error ? res.data : null;
      if (!row || _planUid() !== uid) return false;   // signed out (or switched) meanwhile
      planNote(row);
      return true;
    })
    // V168: each business's own plan with it (someone in two or more goes by it).
    .then((ok) => (ok && client && typeof businessPlansRead === 'function'
      ? Promise.resolve().then(() => businessPlansRead(client, uid)).then(() => ok, () => ok) : ok))
    .catch(() => false)
    .then((ok) => {
      _planRefreshing = false;
      if (ok) { _planRepaint(); planMaybePrompt(); }
      return ok;
    });
}

function _planOnVisible() {
  try { if (document.visibilityState !== 'visible') return; } catch (e) { return; }
  // V142: back from Stripe's window without word from it (closed by hand, or the
  // message lost) — stop waiting and read the plan as it now stands.
  try { _billOnBack(); } catch (e) { /* nothing waiting */ }   // V169.1: closed or not, back in front = done
  const rec = planRecord();
  if (rec && Date.now() - (Number(rec.checkedAt) || 0) < PLAN_REFRESH_MS) {
    _planRepaint();          // the countdown may have moved a day
    planMaybePrompt();
    return;
  }
  planRefresh().then((ok) => { if (!ok) { _planRepaint(); planMaybePrompt(); } });
}

// Boot entry point (boot.js, after the first render, good load only). What the
// phone already knows applies at once, offline included; then a fresh read.
function _planHook() {
  if (!_planHooked && typeof document !== 'undefined' && document && typeof document.addEventListener === 'function') {
    _planHooked = true;
    document.addEventListener('visibilitychange', _planOnVisible);
  }
}

// Nobody signed in = nothing to do, not even a listener (16a counts them).
// A later sign-in hooks it through planNote().
function planBoot() {
  if (!_planUid()) return Promise.resolve(false);
  _planHook();
  planMaybePrompt();
  return planRefresh();
}

// ============================================================================
// V142 — paying (Stage 13). Locked 21 Oct (Peter): 1A the app's own small
// choice — £60 a year first, or £6 a month — then STRIPE'S page (5A, round 5:
// Stripe-hosted, no card code in the app); 2A the Subscription page (Settings →
// Account & Sync) always shows the plan, and Renew now opens the same choice;
// 3A paying during the trial keeps the rest of it (the server sets Stripe's
// trial end); 4A a failed payment: "Update card", the plan stays while Stripe
// retries; 5A monthly ↔ yearly on Stripe's billing page (V169 3A: in PATGo — billingSwitch); 6A Stripe test mode
// on the test site first; 7A the server functions in supabase/functions.
//
// HOW IT FLOWS. A tap opens a window AT ONCE (iOS only allows a window inside
// the tap — the V140 rule), then asks our server function for a Stripe page and
// points the window at it. Stripe comes back to billing-done.html in that
// window, which tells the app (postMessage + BroadcastChannel) and closes. The
// app then re-reads the plan until Stripe's message has reached the database
// (the webhook — usually a second or two). The PLAN is never taken from the
// window: only the database, written by the server after Stripe, says paid.
//
// ⚠ Nothing here holds a card, a Stripe id or a key. The server functions
// refuse anyone but the business's owner, and refuse to send Stripe back to
// anything but this copy's own billing-done.html.

// In memory only, for the account signed in now (another login starts afresh).
function _bill() {
  const uid = _planUid();
  if (!state.billing || state.billing.uid !== uid) {
    state.billing = { uid, info: null, reading: false, readAt: 0, error: '', message: '',
                      pending: '', confirming: false };
  }
  return state.billing;
}

function billingAvailable() {
  try {
    return typeof cloudAvailable === 'function' && cloudAvailable()
      && !!state.cloud && state.cloud.status === 'signed-in' && !!_planUid();
  } catch (e) { return false; }
}

function billingReturnUrl() {
  try { return location.origin + location.pathname.replace(/[^/]*$/, '') + BILLING_RETURN_PAGE; }
  catch (e) { return ''; }
}

function _billOffline() {
  try { return navigator.onLine === false; } catch (e) { return false; }
}

function _billRepaint() {
  if (state.view === 'cloudSubscription' || state.view === 'cloudAccount' || HOME_VIEWS.indexOf(state.view) !== -1) _planRepaint();
}

// Read the business's plan (my_billing — the signed-in person's own default
// business). Also refreshes the plan record, so paying lifts a lock at once.
// V180: someone whose main business is another person's, and who has one of their own:
// the Subscription page is about THEIRS (the database's _billing_org — the same choice
// the payment functions make), so an engineer can subscribe without changing anything.
function billingOwn() {
  try {
    const d = businessDefault();
    if (!d || d.role === 'owner') return null;
    return businessList().find(b => b.role === 'owner') || null;
  } catch (e) { return null; }
}

function billingRead() {
  if (!billingAvailable()) return Promise.resolve(false);
  const b = _bill();
  if (b.reading) return Promise.resolve(false);
  if (_billOffline()) { b.error = 'offline'; _billRepaint(); return Promise.resolve(false); }
  const uid = b.uid;
  b.reading = true; b.error = '';
  _billRepaint();
  return cloudClient()
    .then((c) => (billingOwn()
      // V180: no V180 SQL, or nothing of their own → the main business's, as before.
      ? Promise.resolve(c.rpc('my_own_billing')).then((r) => (r && !r.error && r.data ? r : c.rpc('my_billing')))
      : c.rpc('my_billing')))
    .then((res) => {
      if (_planUid() !== uid) return false;          // signed out (or switched) meanwhile
      const info = res && !res.error ? res.data : null;
      if (!info || typeof info !== 'object') { b.error = 'read'; return false; }
      b.info = info; b.readAt = Date.now();
      // V155: the lock goes by the cover — the best plan of every business the
      // person is in ("a paid seat anywhere"); the page shows the main one's.
      const cov = (info.cover && typeof info.cover === 'object') ? info.cover : info;
      try { planNote({ plan: cov.plan, trial_ends_at: cov.trial_ends_at, lapsed_at: cov.lapsed_at }); } catch (e) { /* record only */ }
      // V180: the Account page's plan is what covers the person — never their own business's put aside.
      const acc = info.own_business ? cov : info;
      if (state.cloud) { state.cloud.plan = acc.plan || null; state.cloud.trialEndsAt = acc.trial_ends_at || null; }
      // V168: and each business's own plan — a payment unlocks its jobs at once.
      if (typeof businessPlansRead === 'function') {
        return cloudClient().then((c) => businessPlansRead(c, uid)
          // V169: and the seats — the page's prices carry them.
          .then(() => (typeof businessSeatsRead === 'function' ? businessSeatsRead(c, uid) : false), () => false))
          .then(() => true, () => true);
      }
      return true;
    })
    .catch(() => { b.error = 'read'; return false; })
    .then((ok) => {
      b.reading = false; _billRepaint();
      if (ok && state.view === 'cloudSubscription') planMaybeThank(true);   // V144 (8A): owed, and now paid
      return ok;
    });
}

// 1A: the choice. £60 a year first (two months free), then £6 a month.
function billingSubscribe() {
  if (!billingAvailable()) return false;
  if (_billOffline()) { showToast('You need a signal to subscribe.'); return false; }
  // 3A: still in the trial → the first payment is the day it ends. The
  // business's own record if read (the page), else this phone's plan record.
  const b = _bill();
  let endMs = NaN;
  if (b.info) {
    if (b.info.plan === 'trial') endMs = _planTime(b.info.trial_ends_at);
  } else {
    const st = planCurrent();
    if (st.phase === 'trial' || st.phase === 'ending') endMs = Number(st.endsAt);
  }
  const first = isFinite(endMs) && endMs > planNow(planRecord()) ? _planDate(endMs) : '';
  // V169 (4A): the paid seats on the day go on the plan — said in the prices.
  const seats = billingSeats();
  openChoiceSheet({
    title: 'Choose your plan',
    message: (first
      ? `Your free trial carries on — the first payment is taken on ${first}. `
      : '')
      + (seats ? `With your ${seats === 1 ? 'paid seat' : seats + ' paid seats'} (Engineers and Team leaders). ` : '')
      + 'Payments are handled by Stripe; PATGo never sees your card. Cancel any time.',
    choices: [
      { label: billingPriceWords('year', seats) + ' — two months free', style: 'primary', onPick: () => billingCheckout('year') },
      { label: billingPriceWords('month', seats), style: 'secondary', onPick: () => billingCheckout('month') },
    ],
    cancelLabel: 'Not now',
  });
  return true;
}

// V169: the main business's paid seats (the plan the Subscription page pays for —
// billing is the main business's, V142). 0 when not read or not the Owner.
function billingSeats() {
  try {
    if (typeof businessDefault !== 'function' || typeof businessSeatsFor !== 'function') return 0;
    const b = billingOwn() || businessDefault();   // V180: the one the page pays for
    const s = b ? businessSeatsFor(b.id) : null;
    return s && s.owner ? s.seats : 0;
  } catch (e) { return 0; }
}

// "£6 a month", or with seats "£12 a month (£6 + 2 seats × £3)".
function billingPriceWords(every, seats) {
  const e = every === 'year' ? 'year' : 'month';
  const n = Math.max(0, Math.floor(Number(seats) || 0));
  if (!n || typeof PLAN_PENCE !== 'object') return PLAN_PRICES[e];
  const pd = (p) => '£' + (p % 100 === 0 ? String(p / 100) : (p / 100).toFixed(2));
  const base = PLAN_PENCE.base[e], each = PLAN_PENCE.seat[e];
  return `${pd(base + n * each)} a ${e} (${pd(base)} + ${n} ${n === 1 ? 'seat' : 'seats'} × ${pd(each)})`;
}

// ---- V169 (3A): monthly ↔ yearly from inside PATGo ---------------------------
// Stripe's own billing page can't change a plan with two lines (the base and
// the seats), so PATGo does it: the server function billing-switch moves both
// at once, the unused time credited. No Stripe window — nothing to pay on a
// page; Stripe charges the card it has and emails its receipt.
function billingSwitchStart() {
  if (!billingAvailable()) return false;
  const b = _bill();
  const info = b.info;
  if (!info || !info.can_manage || !info.has_subscription || info.cancel_at_period_end) return false;
  const to = info.interval === 'year' ? 'month' : 'year';
  if (_billOffline()) { showToast('You need a signal to change your plan.'); return false; }
  const seats = billingSeats();
  const price = billingPriceWords(to, seats);
  const trialing = info.status === 'trialing';
  const end = _planTime(info.period_end);
  const first = isFinite(end) ? _planDate(end) : '';
  let message;
  if (trialing) message = `Your plan becomes ${price}. Nothing is charged until your first payment${first ? ' on ' + first : ''}.`;
  else if (to === 'year') message = `Your plan becomes ${price}, from today — two months free. Stripe takes the year now, less what’s left of this month, which is credited.`;
  else message = `Your plan becomes ${price}, from today. What’s left of your year is kept as credit and pays your monthly bills until it runs out — nothing is lost.`;
  openConfirmSheet({
    title: to === 'year' ? 'Switch to yearly?' : 'Switch to monthly?',
    message,
    confirmLabel: to === 'year' ? 'Switch to yearly' : 'Switch to monthly', cancelLabel: 'Not now', danger: false,
    onConfirm: () => { billingSwitch(to); },
  });
  return true;
}

function billingSwitch(every) {
  if (!billingAvailable()) return Promise.resolve(false);
  const b = _bill();
  if (b.pending) return Promise.resolve(false);
  b.pending = 'switch'; b.message = '';
  _billRepaint();
  return cloudClient()
    .then((c) => c.functions.invoke('billing-switch', { body: { every: every === 'month' ? 'month' : 'year' } }))
    .then((res) => {
      if (res && res.error) {
        return _billRefusal(res.error).then((said) => {
          b.message = (said && said.error) || 'Couldn’t change your plan. Try again in a moment — nothing has changed.';
          return false;
        });
      }
      b.message = every === 'month' ? 'Switched to monthly.' : 'Switched to yearly. Thank you!';
      return true;
    })
    .catch(() => { b.message = 'Couldn’t change your plan. Try again in a moment — nothing has changed.'; return false; })
    .then((ok) => { b.pending = ''; _billRepaint(); return billingRead().then(() => ok, () => ok); });
}

function _billOpenWindow() {
  let w = null;
  try { w = window.open('about:blank', '_blank'); } catch (e) { w = null; }
  if (w) {
    try {
      w.document.title = 'PATGo';
      w.document.body.innerHTML = '<p style="font:16px -apple-system,system-ui,sans-serif;padding:24px">Opening Stripe…</p>';
    } catch (e) { /* not ours to write to — fine */ }
  }
  return w;
}

let _billWindow = null;
let _billListening = false;
// V169.1 (Peter, 18 Nov: the page stuck on "Your billing page is open in the
// Stripe window" after he'd closed it — he had to swap pages). Three ways back,
// whichever the phone or computer gives us: the window seen closed (checked every
// second), PATGo coming back to the front (focus / pageshow / visible — after a
// moment, so the tap that opened Stripe doesn't count), and a Done button.
let _billSince = 0;
let _billTimer = null;
const BILL_BACK_MS = 3000;

function _billWatch() {
  if (_billTimer) return;
  try {
    _billTimer = setInterval(() => {
      const b = state.billing;
      if (!b || !b.pending || b.pending === 'switch') { clearInterval(_billTimer); _billTimer = null; return; }
      let shut = false;
      try { shut = !!(_billWindow && _billWindow.closed); } catch (e) { shut = false; }
      if (shut) billingCancelWait();
    }, 1000);
  } catch (e) { _billTimer = null; }
}

// PATGo is in front again: if a Stripe window was waited on, stop waiting and read
// the plan as it now stands (Stripe's own message, when it comes, got here first).
function _billOnBack() {
  const b = state.billing;
  if (!b || !b.pending || b.pending === 'switch') return false;
  let shut = false;
  try { shut = !_billWindow || _billWindow.closed; } catch (e) { shut = true; }
  if (!shut && Date.now() - _billSince < BILL_BACK_MS) return false;
  billingCancelWait();
  return true;
}

function _billCloseWindow() {
  const w = _billWindow;
  _billWindow = null;
  try { if (w && !w.closed) w.close(); } catch (e) { /* gone */ }
}

function _billFinish(message) {
  const b = _bill();
  _billCloseWindow();
  b.pending = '';
  b.message = message || '';
  _billRepaint();
}

// What the server function said when it refused: { error, manage }.
function _billRefusal(err) {
  try {
    const ctx = err && err.context;
    if (ctx && typeof ctx.json === 'function') return ctx.json().catch(() => ({}));
  } catch (e) { /* fall through */ }
  return Promise.resolve({});
}

// Ask a server function for a Stripe page, in the window opened by the tap.
function _billGo(fn, body, w) {
  const b = _bill();
  return cloudClient()
    .then((c) => c.functions.invoke(fn, { body }))
    .then((res) => {
      if (res && res.error) {
        return _billRefusal(res.error).then((said) => {
          // Already subscribed (another phone, or a tap that just landed): the
          // billing page instead, in the same window.
          if (said && said.manage && fn !== 'billing-portal') {
            return _billGo('billing-portal', { returnTo: billingReturnUrl() }, w);
          }
          _billFinish((said && said.error) || 'Couldn’t reach Stripe. Try again in a moment.');
          return false;
        });
      }
      const url = res && res.data && res.data.url;
      if (!url || !/^https:\/\/(checkout|billing)\.stripe\.com\//.test(url)) {
        _billFinish('Couldn’t reach Stripe. Try again in a moment.');
        return false;
      }
      if (!b.pending) return false;                 // Cancelled while we waited
      w.location.href = url;
      return true;
    })
    .catch(() => { _billFinish('Couldn’t reach Stripe. Try again in a moment.'); return false; });
}

function _billStart(kind, fn, body) {
  if (!billingAvailable()) return Promise.resolve(false);
  const b = _bill();
  if (b.pending) return Promise.resolve(false);
  if (_billOffline()) { b.message = 'You need a signal for this.'; _billRepaint(); return Promise.resolve(false); }
  const w = _billOpenWindow();   // ⚠ synchronously, inside the tap
  if (!w) {
    b.message = 'Your device blocked the Stripe window. Try again.';
    _billRepaint();
    return Promise.resolve(false);
  }
  _billWindow = w;
  _billListen();
  b.pending = kind; b.message = '';
  _billSince = Date.now();
  _billWatch();
  _billRepaint();
  return _billGo(fn, body, w);
}

function billingCheckout(every) {
  return _billStart('checkout', 'billing-checkout', { every: every === 'month' ? 'month' : 'year', returnTo: billingReturnUrl() });
}

// Manage billing; flow 'card' opens Stripe's card form directly (4A).
function billingManage(flow) {
  const body = { returnTo: billingReturnUrl() };
  if (flow === 'card') body.flow = 'card';
  return _billStart('portal', 'billing-portal', body);
}

function billingCancelWait() {
  _billFinish('');
  return billingRead();
}

function _billListen() {
  if (_billListening) return;
  _billListening = true;
  try { window.addEventListener('message', _billOnMessage); } catch (e) { /* no window */ }
  try { window.addEventListener('focus', _billOnBack); window.addEventListener('pageshow', _billOnBack); } catch (e) { /* no window */ }   // V169.1
  try {
    if (typeof BroadcastChannel === 'function') {
      const ch = new BroadcastChannel(BILLING_MSG);
      ch.onmessage = (e) => _billOnMessage({ data: e && e.data, origin: location.origin });
    }
  } catch (e) { /* the window message is enough */ }
}

function _billOnMessage(e) {
  if (!e || !e.data || e.data.type !== BILLING_MSG) return;
  try { if (e.origin !== location.origin) return; } catch (x) { return; }
  billingReturned(e.data.result);
}

// billing-done.html said how it went. Only a waiting tap takes it, once.
function billingReturned(result) {
  const b = _bill();
  if (!b.pending) return false;
  const kind = b.pending;
  _billCloseWindow();
  b.pending = '';
  if (result === 'paid' && kind === 'checkout') {
    _planOweThanks(true);   // V144 (8A): shown once the plan reads as paid
    b.message = 'Payment done — confirming with Stripe…';
    b.confirming = true;
    _billRepaint();
    _billConfirm(0);
    return true;
  }
  b.message = result === 'cancelled' ? 'No payment was taken.' : '';
  _billRepaint();
  billingRead();
  return true;
}

// Stripe tells our server a moment after it sends the person back. Read until
// the business shows as paid, then say so; after the last try, say it's on its way.
function _billConfirm(i) {
  const b = _bill();
  billingRead().then(() => {
    if (!b.confirming) return;
    const paid = b.info && (b.info.plan === 'active' || b.info.plan === 'comped');
    if (paid) {
      b.confirming = false;
      b.message = 'You’re subscribed. Thank you!';
      _billRepaint();
      planMaybeThank(true);   // V144 (8A): the sheet, here on the Subscription page
      return;
    }
    if (i + 1 >= BILLING_CONFIRM_DELAYS.length) {
      b.confirming = false;
      b.message = 'Stripe has your payment; it can take a minute to show here. Pull down or reopen this page to check.';
      _billRepaint();
      return;
    }
    setTimeout(() => _billConfirm(i + 1), BILLING_CONFIRM_DELAYS[i + 1]);
  });
}

// ---- the Subscription page's words (markup: render-help.js) -----------------
// Pure: what the page says for an account and its billing record.
//   kind: off | signedOut | checking | comped | member | subscribed | trial | own | ended
function billingView() {
  const out = { kind: 'off', title: '', lines: [], actions: [], note: '' };
  try {
    if (!(typeof cloudAvailable === 'function' && cloudAvailable())) return out;
    if (!billingAvailable()) { out.kind = 'signedOut'; return out; }
    const b = _bill();
    const st = planCurrent();
    const info = b.info;
    if (!info) {
      out.kind = 'checking';
      out.title = 'Your plan';
      out.lines.push(b.error === 'offline' ? 'No signal right now — your plan will show when you’re back online.'
        : b.error ? 'Couldn’t check your plan just now.' : 'Checking your plan…');
      const line = planLineText(st);
      if (line) out.lines.push(line);
      return out;
    }
    const date = (iso) => { const ms = _planTime(iso); return isFinite(ms) ? _planDate(ms) : ''; };
    if (info.plan === 'comped') {
      out.kind = 'comped';
      out.title = 'Free';
      out.lines.push('Your account doesn’t need a plan — nothing is charged.');
      return out;
    }
    if (!info.can_manage) {
      out.kind = 'member';
      out.title = info.plan === 'active' ? 'Paid' : info.plan === 'trial' ? 'Free trial' : 'Plan ended';
      out.lines.push('Your business’s owner looks after its plan.');
      return out;
    }
    // V180: their own business while they have a seat in somebody else's.
    const own = info.own_business ? billingOwn() : null;
    const seat = own && typeof businessSeatIn === 'function' ? businessSeatIn() : null;
    if (seat) out.lines.push(`This is for your own work. Your jobs for ${businessLabel(seat)} are covered by your seat there.`);
    const live = info.has_subscription && ['trialing', 'active', 'past_due'].indexOf(info.status) !== -1;
    if (live) {
      out.kind = 'subscribed';
      const seats = billingSeats();   // V169: the plan with its seats
      out.title = info.interval === 'month' ? 'Monthly — ' + billingPriceWords('month', seats) : 'Yearly — ' + billingPriceWords('year', seats);
      const end = date(info.period_end);
      if (info.status === 'past_due') {
        out.lines.push('Your last payment didn’t go through. Stripe will try again over the next few days — update your card to keep things running.');
        out.actions.push('card');
      } else if (info.cancel_at_period_end) {
        out.lines.push(end ? `Cancelled — your plan runs until ${end}.` : 'Cancelled — your plan runs to the end of what you’ve paid for.');
      } else if (info.status === 'trialing') {
        out.lines.push(end ? `Free until ${end}, when the first payment is taken.` : 'Your free trial carries on until it ends, then the first payment is taken.');
      } else if (end) {
        out.lines.push(`Renews on ${end}.`);
      }
      // V169 (3A): monthly ↔ yearly here — not while a payment is failing or the
      // plan is set to end (turn it back on in Manage billing first).
      if (info.status !== 'past_due' && !info.cancel_at_period_end) out.actions.push(info.interval === 'year' ? 'toMonth' : 'toYear');
      out.actions.push('manage');
      return out;
    }
    if (seat && info.plan !== 'active') {
      out.kind = 'own';
      out.title = 'PATGo for your own work';
      const left = info.plan === 'trial' ? _planTime(info.trial_ends_at) : NaN;
      out.lines.push(`Subscribe to start jobs for your own business as well: ${PLAN_PRICES.month} or ${PLAN_PRICES.year}.`
        + (isFinite(left) && left > planNow(planRecord()) ? ` You keep the rest of your free days — nothing is taken until ${_planDate(left)}.` : ''));
      out.actions.push('subscribe');
      if (info.has_customer) out.actions.push('manage');
      return out;
    }
    if (info.plan === 'trial') {
      out.kind = 'trial';
      const end = date(info.trial_ends_at), days = planTrialDaysLeft(info.trial_ends_at, planNow(planRecord()));
      out.title = days > 0 ? `${days} day${days === 1 ? '' : 's'} left of your free trial` : 'Free trial';
      if (st.phase === 'grace' || st.phase === 'locked') out.lines.push(planLineText(st));
      else if (end) out.lines.push(`Choose now and you still keep every free day. The first payment is on ${end}.`);
      out.actions.push('subscribe');
      return out;
    }
    out.kind = 'ended';
    out.title = 'Plan ended';
    const line = planLineText(st);
    out.lines.push(line || 'Your PATGo plan has ended. Subscribe to carry on.');
    out.actions.push('subscribe');
    if (info.has_customer) out.actions.push('manage');   // past invoices
    return out;
  } catch (e) { return out; }
}

// The Settings list's line for the Subscription row.
function billingRowStatus() {
  try {
    if (!billingAvailable()) return '';
    const st = planCurrent();
    const b = _bill();
    if (st.phase === 'locked') return 'Locked — renew';
    if (st.unchecked) return 'Check needed';     // V143 (4A)
    if (st.phase === 'grace') return 'Ended — renew';
    const rec = planRecord();
    if (rec && rec.plan === 'comped') return 'Free';
    if (st.phase === 'paid') return b.info && b.info.interval === 'month' ? 'Monthly' : b.info && b.info.interval === 'year' ? 'Yearly' : 'Paid';
    if (st.phase === 'trial' || st.phase === 'ending') return 'Free trial';
  } catch (e) { /* nothing */ }
  return '';
}

// (c) 2026 Peter Birchley. All rights reserved.
