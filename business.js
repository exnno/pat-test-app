// ============== PATGo PWA — V160 — Join rechecks the business's phones ===
// (c) 2026 Peter Birchley. All rights reserved.
//
// business.js (Stage 16 / Teams v1).
//
// OPTIONAL subsystem (MAP rule 6): every caller is typeof-guarded and this file
// never stops the app starting. Without it a job simply names no business and the
// database files it under the person's default — exactly as V148 did.
//
// V168: also each business's own plan (businessPlansApply / businessPlansRead) — the
// per-business lock (plan.js planStatusFor) and New job's greyed For: (5A).
//
// What it does (Peter, 2 and 5 Nov — 1A 3A 4A; 0A split the move into V150):
//   • Knows the signed-in person's businesses (the cloud's my_businesses), kept
//     on the phone (BUSINESSES_KEY) so New job's choice works with no signal.
//     Read on a reading sync run at most every BUSINESS_READ_MS, and on every
//     open of the Business page.
//   • 1A "For: [business]" on New job — ONLY for someone in two or more,
//     starting on the last one used on this phone (LAST_BUSINESS_KEY), else the
//     default. The job records `businessId`; sync.js sends it as the row's
//     business on the FIRST upload. The database keeps it only if the person
//     belongs to that business (supabase/v149-business-per-job.sql).
//   • 3A the Business page (Settings → Account & Sync → Business): each
//     business, your role, which is the default; the Owner names it, the box
//     pre-filled from Company & Branding's company name.
//   • 1A (Claude's rule, from the round): a job made FROM a job (split,
//     duplicate) keeps that job's business, and items only move between jobs of
//     the SAME business — jobBusinessKey() is what session.js compares.
//
// ⚠ A job with no businessId is the DEFAULT business's (every job before V149,
// every job of someone in one business). jobBusinessKey() folds the default's id
// and "none" into one key, so a job that names the default and one that names
// nothing compare equal.
//
// V180 (R90 — 8C 9A 10A): THE PAID SEAT RULE. You can only start work for a business
// that's paying. An Engineer or Team leader whose own business is just them, and isn't
// paid for (a free trial doesn't count), has it PUT ASIDE — businessAside(). It is
// worked out from the stored list alone (role, people, plan), so it needs no signal and
// no read of its own; the database holds the same rule (supabase/v180-paid-seat.sql).
// Put aside: never offered for a new job, a copy or a move, and not on the Business
// page. Its jobs already here stay its own: opened, finished, exported, moved out.
// ⚠ No plan known for it (b.p — a database before V168, or not read yet) → not aside.
//
// ⚠ The list is the phone OWNER's: sync only runs as the owner (V145), and a
// takeover clears BUSINESSES_KEY (reset.js) — so it is read whatever the sign-in.
//
// V150 (Peter, 5–6 Nov — 0A 1A 2A 3A 4A):
//   • The list is read on every app start and every return to the front
//     (_bizReadOwed), not only every BUSINESS_READ_MS — an invite shows at once.
//   • Change… on Job settings (2A): move_job in the cloud. Out of a business you
//     own it moves at once; out of a team business it waits for someone ELSE to
//     approve. A job the cloud hasn't got simply changes here (nothing to move).
//   • 1A the record: my_job_moves → JOB_MOVES_KEY → the Job settings line.
//   • 3A the cloud's column is the truth: sync.js hands over each listed job's
//     org_id and businessReconcileJobs() quietly puts the job right.
//
// V159 (the second audit, finding 2 — R68 3A, R69; round 1A–4A): Office never
// HOLDS a job. New job's For:, Change…'s list and Make main skip a business where
// you're Office (businessHoldable); a job made from a job there goes to your main
// (businessForCopy, 2A); its card says where your jobs go (3A); Join as Office
// asks nothing about main; changing someone to Office says what happens (4A). The
// database enforces all of it (supabase/v159-office.sql). A job already in an
// Office business (started before the change) carries on as before (R68 3A).

const BUSINESS_ROLE_WORDS = { owner: 'Owner', team_leader: 'Team leader', engineer: 'Engineer', office: 'Office' };
const _BUSINESS_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function businessValidId(id) { return typeof id === 'string' && _BUSINESS_ID_RE.test(id); }

// ---- the stored list ----------------------------------------------------------
// Garbage collapses to an empty list (never a throw).
function businessLoad() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(BUSINESSES_KEY) || 'null'); } catch (e) { raw = null; }
  const out = { u: '', at: 0, list: [] };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  out.u = typeof raw.u === 'string' ? raw.u : '';
  out.at = (typeof raw.at === 'number' && isFinite(raw.at)) ? raw.at : 0;
  const seen = new Set();
  for (const b of (Array.isArray(raw.list) ? raw.list : [])) {
    if (!b || !businessValidId(b.id) || seen.has(b.id)) continue;
    seen.add(b.id);
    out.list.push({
      id: b.id,
      name: typeof b.name === 'string' ? b.name.slice(0, 80) : '',
      role: BUSINESS_ROLE_WORDS[b.role] ? b.role : 'engineer',
      def: b.def === true,
      n: (typeof b.n === 'number' && b.n > 0) ? Math.floor(b.n) : 1,
      oj: b.oj === true,   // V165: the business holds someone else's jobs (businessOthersApply)
    });
    // V168: the business's own plan (businessPlansApply) — only a plan PATGo
    // knows, and dates as text; anything else is "not known" (the account's
    // plan then decides — plan.js planStatusFor).
    const last = out.list[out.list.length - 1];
    if (BUSINESS_PLANS.indexOf(b.p) !== -1) {
      last.p = b.p;
      last.te = _bizIso(b.te);
      last.la = _bizIso(b.la);
    }
  }
  return out;
}

const BUSINESS_PLANS = ['trial', 'active', 'comped', 'lapsed'];
function _bizIso(v) { return (typeof v === 'string' && v.length <= 40 && isFinite(Date.parse(v.replace(/(\.\d{3})\d+/, '$1')))) ? v : null; }

function businessSave(rec) {
  try { localStorage.setItem(BUSINESSES_KEY, JSON.stringify(rec)); return true; } catch (e) { return false; }
}

function businessList() { return businessLoad().list; }

function businessDefault() {
  const list = businessList();
  return list.find(b => b.def) || null;
}

// ---- V180: the business put aside, and the one the seat is in -------------------
const _BIZ_PAID_FOR = ['active', 'comped'];
// The business you have a paid seat in: the main one if it is one, else the first.
function businessSeatIn() {
  const seats = businessList().filter(b => businessPaidRole(b.role));
  return seats.find(b => b.def) || seats[0] || null;
}
function businessIsAside(b) {
  return !!b && b.role === 'owner' && !(b.n >= 2) && !!b.p && _BIZ_PAID_FOR.indexOf(b.p) === -1 && !!businessSeatIn();
}
// Your own business, while it's put aside. null: nothing is.
function businessAside() { return businessList().find(businessIsAside) || null; }
function businessJobAside(sess) {
  const a = sess ? businessAside() : null;
  return !!a && businessOfJob(sess) === a.id;
}

// What subscribing for your own work costs, in words.
function businessOwnPriceWords() {
  return typeof PLAN_PRICES === 'object' ? `${PLAN_PRICES.month} or ${PLAN_PRICES.year}` : '';
}

// A new job made FROM one of the business put aside (duplicate, move items to a new
// job): said, and not made. true = stopped.
function businessAsideStop(sess) {
  if (!businessJobAside(sess)) return false;
  const seat = businessLabel(businessSeatIn());
  openChoiceSheet({
    title: 'New jobs are for ' + seat,
    message: `This job belongs to your own business. You can still open, finish and export it, but a new job for your own business needs its own PATGo plan (${businessOwnPriceWords()}).`,
    choices: [{ label: 'See plans', style: 'primary', onPick: () => setView('cloudSubscription') }],
    cancelLabel: 'Close',
  });
  return true;
}

// The main business has changed: a job here that names none was made for the OLD one.
// Named now, or it would go up as the new one's — a person's own job handed to the firm.
// (Left that business altogether: businessDeparturesFromRows has already seen to them.)
function _bizMainMoved(old, list) {
  const was = old.find(b => b.def), now = list.find(b => b.def);
  if (!was || !now || was.id === now.id || !list.some(b => b.id === was.id)) return 0;
  const flag = (typeof DEMO_SESSION_FLAG !== 'undefined') ? DEMO_SESSION_FLAG : 'isExample';
  let n = 0;
  for (const s of (state.sessions || [])) {
    if (s && s.id != null && !s[flag] && !businessValidId(s.businessId)) { s.businessId = was.id; n++; }
  }
  return n;
}

// What a business is called on screen (3A): its name; an unnamed one you own is
// "Your business", anyone else's "Unnamed business".
function businessLabel(b) {
  if (!b) return '';
  const n = String(b.name || '').trim();
  if (n) return n;
  return b.role === 'owner' ? 'Your business' : 'Unnamed business';
}

// The key two jobs are compared by (1A). '' = the default business.
function jobBusinessKey(sess) {
  const id = sess && businessValidId(sess.businessId) ? sess.businessId : '';
  if (!id) return '';
  const d = businessDefault();
  return (d && d.id === id) ? '' : id;
}

// ---- New job: "For:" (1A) -----------------------------------------------------
// Shown only for someone in two or more businesses.
function businessChoices() {
  const list = businessList();
  return list.length >= 2 ? list : [];
}

// V159 (R68 3A, R69): Office never HOLDS a job. The businesses a job of yours can
// be in — every one but those where you're Office — and the New job choice, only
// when there are two or more of them. (The database files a new job named for an
// Office business in your main one anyway: supabase/v159-office.sql org_stamp.)
function businessHoldable() { return businessList().filter(b => b.role !== 'office' && !businessIsAside(b)); }   // V180: nor the one put aside
function businessIsOffice(id) { return businessValidId(id) && businessList().some(b => b.id === id && b.role === 'office'); }
function businessNewJobChoices() {
  const list = businessHoldable();
  return list.length >= 2 ? list : [];
}

// V180: one business left to choose, and it isn't the main one on this phone yet (the
// cloud moves it; this phone may not have heard) — the job names it, or it would be the
// put-aside one's. '' otherwise: no name = the main business, as ever.
function _bizOnlyNew() {
  const list = businessHoldable();
  return (list.length === 1 && !list[0].def && businessAside()) ? list[0].id : '';
}

// A job made from a job (a retest copy, items moved to a new job) is the same
// business's — unless that's one where you're Office: then your main (2A).
function businessForCopy(id) {
  if (!businessValidId(id)) return '';
  return businessIsOffice(id) ? '' : id;
}

function businessLastUsed() {
  try { const v = localStorage.getItem(LAST_BUSINESS_KEY); return businessValidId(v) ? v : ''; } catch (e) { return ''; }
}

// The business the form starts on: the last used on this phone if still one of
// yours, else the default, else the first.
// V168 (5A): never one whose plan has ended (locked) while another is open.
function businessForInitial() {
  const all = businessNewJobChoices();
  if (!all.length) return _bizOnlyNew();   // V180
  const open = all.filter(b => !businessLockedForNew(b.id));
  const list = open.length ? open : all;
  const last = businessLastUsed();
  if (last && list.some(b => b.id === last)) return last;
  const d = list.find(b => b.def);
  return d ? d.id : list[0].id;
}

// V168 (5A): a business whose plan has ended — locked — can't take a new job.
function businessLockedForNew(id) {
  try { return typeof planLockedFor === 'function' && planLockedFor(id); } catch (e) { return false; }
}

// V168: the business a new job would be made for, without recording it (the gate
// on New job and Start asks this one's plan). '' = no choice (the main one).
function businessNewJobTarget() {
  const list = businessNewJobChoices();
  if (!list.length) return _bizOnlyNew();   // V180
  const v = state.newForm ? state.newForm.businessId : '';
  return (businessValidId(v) && list.some(b => b.id === v)) ? v : businessForInitial();
}

// V197 (R103 5A): a button for each business with none pressed — starting on the last one used is how
// a job landed in the wrong one unnoticed. With one left to choose (the others' plans have ended) it
// is pressed already. The choice as it stands: '' = none made.
function businessNewJobPicked() {
  const list = businessNewJobChoices(), v = state.newForm ? state.newForm.businessId : '';
  const open = list.filter(b => !businessLockedForNew(b.id)), can = open.length ? open : list;
  if (businessValidId(v) && can.some(b => b.id === v)) return v;
  return can.length === 1 ? can[0].id : (open.length || !list.length ? '' : businessForInitial());
}
// A choice is there to make and hasn't been. Never in a tutorial (its New job shows no For).
function businessNewJobAsk() {
  return !(typeof _tut !== 'undefined' && _tut) && businessNewJobChoices().length > 0 && !businessNewJobPicked();
}
function _bizForInner() {
  const list = businessNewJobChoices(), pick = businessNewJobPicked(), now = businessColours();
  // V168 (5A): a business whose plan has ended is greyed out, with one line
  // saying why — unless every one has ended (then Start says so: plan.js).
  const shut = new Set(list.filter(b => businessLockedForNew(b.id)).map(b => b.id));
  const grey = shut.size < list.length ? shut : new Set();
  const why = list.filter(b => grey.has(b.id)).map(b => businessTagName(b));
  return `<div class="nf-biz-list">${list.map(b => `<button type="button" class="nf-biz biz-c-${escapeHTML(now[b.id])}" id="nf-biz-${escapeHTML(b.id)}" data-action="nf-business" data-arg="${escapeHTML(b.id)}" aria-pressed="${b.id === pick ? 'true' : 'false'}"${grey.has(b.id) ? ' disabled' : ''}>${escapeHTML(businessTagName(b))}${grey.has(b.id) ? ' — plan ended' : ''}</button>`).join('')}</div>${why.length ? `
      <p class="muted nf-business-shut" id="nf-business-shut">${escapeHTML(why.join(', '))} — ${why.length > 1 ? 'their plans have' : 'its plan has'} ended, so new jobs can’t start there until ${why.length > 1 ? 'they’re' : 'it’s'} renewed.</p>` : ''}${state.newFormError === NF_BIZ_ASK ? `
      <p class="nf-error" role="alert">${escapeHTML(NF_BIZ_ASK)}</p>` : ''}`;
}
function businessForHTML() {
  if ((typeof _tut !== 'undefined' && _tut) || !businessNewJobChoices().length) return '';
  return `
      <span class="label" id="nf-business-label">For</span>
      <div id="nf-business" role="group" aria-labelledby="nf-business-label">${_bizForInner()}</div>`;
}
// A tap: painted in place, never render() (MAP rule 3 — the form is half typed).
function businessForTap(id) {
  if (!businessNewJobChoices().some(b => b.id === id) || !state.newForm) return;
  state.newForm.businessId = id;
  if (state.newFormError === NF_BIZ_ASK) state.newFormError = '';
  const box = document.getElementById('nf-business');
  if (box) box.innerHTML = _bizForInner();
  const btn = document.getElementById('nf-biz-' + id);
  if (btn && btn.focus) btn.focus({ preventScroll: true });
  // V176 (4A): the suggestions and site notes follow the business — in place.
  state.nfSuggestions = []; state.showNfSuggestions = false;
  if (typeof placesFormRefresh === 'function') placesFormRefresh();
}

// On Start: the business picked (or '' when there was no choice). Remembered as
// the last used. An id that isn't one of yours is never recorded.
function businessNewJobPick(value) {
  const list = businessNewJobChoices();
  if (!list.length) return _bizOnlyNew();   // V180
  const v = businessValidId(value) && list.some(b => b.id === value) ? value : businessForInitial();
  if (v) { try { localStorage.setItem(LAST_BUSINESS_KEY, v); } catch (e) { /* the choice still stands */ } }
  return v;
}

// ---- V197 (R103): which business a job is for ------------------------------------
// A coloured tag with the business's own name, wherever a job is listed or opened — not on the
// testing screen (2B, Peter: it mustn't be affected), a certificate or a CSV. Only for someone in
// two or more businesses (3A).
const NF_BIZ_ASK = 'Choose which business this job is for.';
// 1A, Peter: always the business's name, never "Your business".
function businessTagName(b) { return (b && String(b.name || '').trim()) || 'Unnamed business'; }

// { id: colour } for every business here: what was given or picked, then the first one nobody has.
function businessColours() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(BIZ_COLOUR_KEY) || 'null'); } catch (e) { raw = null; }
  const kept = _storePlainObject(raw) ? raw : {}, out = {}, list = businessList();
  for (const b of list) if (Object.prototype.hasOwnProperty.call(kept, b.id) && BIZ_COLOURS.indexOf(kept[b.id]) !== -1) out[b.id] = kept[b.id];
  list.forEach((b, i) => {
    if (out[b.id]) return;
    const used = Object.keys(out).map(id => out[id]);
    out[b.id] = BIZ_COLOURS.find(c => used.indexOf(c) === -1) || BIZ_COLOURS[i % BIZ_COLOURS.length];
  });
  return out;
}
function _bizColoursKeep(map) {
  try { localStorage.setItem(BIZ_COLOUR_KEY, JSON.stringify(map)); return true; } catch (e) { return false; }
}
// Written down when the list is read, so joining or leaving one never changes another's.
function businessColoursSettle() { if (businessList().length >= 2) _bizColoursKeep(businessColours()); }
function businessColourPick(arg) {
  const [id, colour] = String(arg || '').split('|');
  if (BIZ_COLOURS.indexOf(colour) === -1 || !businessList().some(b => b.id === id)) return;
  if (!_bizColoursKeep(Object.assign(businessColours(), { [id]: colour }))) showToast('The colour couldn’t be saved. This device’s storage is full.');
  render();
}

// '' for nothing to show. V180: purely a firm's engineer, their own business put aside — only a job
// of that own one is marked; everything else is the firm's.
function businessTagHTML(id) {
  const list = businessList(), b = list.find(x => x.id === id);
  if (!b || list.length < 2) return '';
  if (businessAside() && businessHoldable().length < 2 && !businessIsAside(b)) return '';
  return `<span class="biz-tag biz-c-${escapeHTML(businessColours()[b.id])}">${escapeHTML(businessTagName(b))}</span>`;
}
function businessJobTagHTML(sess) {
  return (!sess || sess[DEMO_SESSION_FLAG] || (typeof _tut !== 'undefined' && _tut)) ? '' : businessTagHTML(businessOfJob(sess));
}
function businessJobLineHTML(sess) {
  const tag = businessJobTagHTML(sess);
  return tag ? `<p class="biz-for" id="job-biz">For ${tag}</p>` : '';
}

// 7A: the Jobs list by business. '' = every one: not offered, or the one picked has gone.
function businessJobFilter() {
  const list = businessNewJobChoices();
  return list.some(b => b.id === state.bizFilter) ? state.bizFilter : '';
}
function businessJobFilterHTML() {
  const list = businessNewJobChoices(), on = businessJobFilter();
  if (!list.length) return '';
  return `
      <label class="control-field biz-filter">
        <span class="control-label">For</span>
        <select id="biz-filter" class="sort-select" data-change-action="biz-filter">
          <option value="all"${on ? '' : ' selected'}>All businesses</option>
          ${list.map(b => `<option value="${escapeHTML(b.id)}"${b.id === on ? ' selected' : ''}>${escapeHTML(businessTagName(b))}</option>`).join('')}
        </select>
      </label>`;
}

// 6A: the same client and site already has a job under another business, and none under this one —
// from what this device knows (its jobs, the cloud list if read, the last 30 days, Jobs for you).
// { org, site } or null. Once there is a job there under both, nobody is asked again.
function _bizPlaceOf(line) {
  const p = splitSiteSnapshot(line || ''), k = (v) => String(v || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return { c: k(p.client), s: k(p.site) };
}
function businessSamePlace(line, target) {
  if (!businessNewJobChoices().length) return null;
  const want = _bizPlaceOf(line), rows = [];
  if (!want.s) return null;
  for (const s of (state.sessions || [])) if (s && !s[DEMO_SESSION_FLAG]) rows.push([businessOfJob(s), s.site]);
  const cj = state.cloudJobs;
  if (cj && cj.ok && cj.uid && cj.uid === _bizUid()) for (const j of cj.jobs) rows.push([j.org, j.site]);
  if (typeof driftShown === 'function') for (const j of driftShown()) rows.push([j.b, j.t]);
  if (typeof assignMine === 'function') for (const r of assignMine()) rows.push([r.o, composeSiteSnapshot(r.c, r.s)]);
  let hit = null;
  for (const [org, site] of rows) {
    const p = _bizPlaceOf(site);
    if (p.s !== want.s || (p.c && want.c && p.c !== want.c)) continue;
    if (org === target) return null;
    if (!hit && businessList().some(b => b.id === org)) hit = { org, site: String(site) };
  }
  return hit;
}

// Settings → Theme & Sound: each business's colour, this device only.
function businessColoursHTML() {
  // V207 (c25): not a business that is out of sight for this person (V180), nor one never used.
  const all = businessList(), now = businessColours();
  const list = all.filter(b => !businessIsAside(b) && !(typeof _officeOwnIdle === 'function' && _officeOwnIdle(b, all)));
  if (list.length < 2) return '';
  return `
      <div class="settings-section" id="biz-colours">
        <h2 class="h2">Business colours</h2>
        <p class="muted">Each job shows which business it’s for, in that business’s colour. This device only.</p>
        ${list.map(b => `<div class="biz-colour-row"><span class="biz-tag biz-c-${escapeHTML(now[b.id])}">${escapeHTML(businessTagName(b))}</span>
          <div class="biz-swatches" role="group" aria-label="Colour for ${escapeHTML(businessTagName(b))}">${BIZ_COLOURS.map(c =>
    `<button class="biz-swatch biz-c-${c}" data-action="biz-colour" data-arg="${escapeHTML(b.id)}|${c}" aria-label="${c.charAt(0).toUpperCase() + c.slice(1)}" aria-pressed="${now[b.id] === c ? 'true' : 'false'}"></button>`).join('')}</div></div>`).join('')}
      </div>`;
}

// ---- reading the cloud --------------------------------------------------------
function _biz() {
  if (!state.business || typeof state.business !== 'object') state.business = { reading: false, error: '' };
  return state.business;
}

// V151: through sync.js's gate, so a phone below the minimum app version reads
// and writes no businesses or moves (sync.js syncDataClient). business.js loads
// after sync.js; the typeof is for a copy whose sync.js failed to load.
function _bizClient() {
  return (typeof syncDataClient === 'function') ? syncDataClient() : cloudClient();
}

function _bizOffline() {
  try { return navigator.onLine === false; } catch (e) { return false; }
}

// Rows from my_businesses → the stored shape. Returns the record, or null.
function businessFromRows(uid, rows) {
  if (!Array.isArray(rows)) return null;
  const list = [];
  const old = businessLoad();
  const was = new Map(old.u === uid ? old.list.map(b => [b.id, b]) : []);   // never another account's
  for (const r of rows) {
    if (!r || !businessValidId(r.id)) continue;
    const w = was.get(r.id) || {};
    list.push({ id: r.id, name: typeof r.name === 'string' ? r.name : '', role: r.role, def: r.is_default === true, n: r.members,
      oj: w.oj === true,   // V165: kept until the cloud says otherwise
      p: w.p, te: w.te, la: w.la });   // V168: likewise the plan (businessPlansApply)
  }
  const moved = old.u === uid ? _bizMainMoved(old.list, list) : 0;   // V180
  businessSave({ u: uid, at: Date.now(), list });
  businessColoursSettle();   // V197
  if (moved && typeof saveSessions === 'function') saveSessions();
  return businessLoad();
}

// V165 (1A): which of my businesses hold someone else's jobs — the cloud's yes
// or no per business I may read whole (rpc business_others_jobs; an Engineer
// gets no row). The Cloud tab offers such a business even with one member left
// (settings-actions.js cloudScopeChoices). A business with no row is a no. A
// project without the V165 SQL, or a failed read, changes nothing.
function businessOthersApply(uid, rows) {
  if (!Array.isArray(rows)) return false;
  const rec = businessLoad();
  if (!uid || rec.u !== uid) return false;
  const yes = new Set(rows.filter(r => r && businessValidId(r.business_id) && r.others === true).map(r => r.business_id));
  let changed = false;
  for (const b of rec.list) {
    const v = yes.has(b.id);
    if (b.oj !== v) { b.oj = v; changed = true; }
  }
  if (changed) businessSave(rec);
  return changed;
}

// V168: each of my businesses' own plan — the cloud's my_business_plans (one row
// per business I'm in). A business with no row loses its plan (the account's plan
// then decides for its jobs). A project without the V168 SQL, or a failed read,
// changes nothing. Returns whether anything changed.
function businessPlansApply(uid, rows) {
  if (!Array.isArray(rows)) return false;
  const rec = businessLoad();
  if (!uid || rec.u !== uid) return false;
  const by = new Map();
  for (const r of rows) if (r && businessValidId(r.id) && BUSINESS_PLANS.indexOf(r.plan) !== -1) by.set(r.id, r);
  let changed = false;
  for (const b of rec.list) {
    const r = by.get(b.id);
    const p = r ? r.plan : undefined, te = r ? _bizIso(r.trial_ends_at) : null, la = r ? _bizIso(r.lapsed_at) : null;
    if (b.p !== p || (b.te || null) !== te || (b.la || null) !== la) {
      if (r) { b.p = p; b.te = te; b.la = la; } else { delete b.p; delete b.te; delete b.la; }
      changed = true;
    }
  }
  if (changed) businessSave(rec);
  return changed;
}

function businessPlansRead(c, uid) {
  return Promise.resolve().then(() => c.rpc('my_business_plans')).then((res) => {
    if (!res || res.error) return false;
    const changed = businessPlansApply(uid, res.data);
    if (changed) {
      // A business that may work again lets the cloud try its jobs again (sync.js).
      try { if (typeof syncPlanChecked === 'function' && typeof planLocked === 'function') syncPlanChecked(!planLocked()); } catch (e) { /* optional */ }
      try { if (typeof _planRepaint === 'function') _planRepaint(); } catch (e) { /* the next paint */ }
    }
    return changed;
  });
}

function businessOthersRead(c, uid) {
  return Promise.resolve(c.rpc('business_others_jobs')).then((res) => {
    if (!res || res.error) return false;
    const changed = businessOthersApply(uid, res.data);
    if (changed && state.view === 'sessions' && state.jobsTab === 'cloud' && typeof render === 'function') render();
    return changed;
  });
}

function businessRead(c, uid) {
  return Promise.resolve()
    // V163: the businesses left FIRST — while the stored list still names the
    // old main business, whose unmarked jobs were that business's.
    .then(() => (typeof businessDeparturesRead === 'function' ? businessDeparturesRead(c, uid).catch(() => false) : false))
    .then(() => c.rpc('my_businesses'))
    .then((res) => {
      if (!res || res.error) throw (res && res.error) || new Error('no answer');
      const ok = !!businessFromRows(uid, res.data);
      if (ok) _bizReadOwed = false;
      if (ok && typeof placesKeep === 'function') placesKeep();   // V176 (6A): a business left — its list off this device, whatever follows
      if (ok && typeof kitKeep === 'function') kitKeep();         // V177: and its shared setup
      if (ok && typeof wordsKeep === 'function') wordsKeep();     // V178: and its shared descriptions
      if (ok && typeof rulesKeep === 'function') rulesKeep();     // V179: and its rules
      if (ok && typeof testersKeep === 'function') testersKeep(); // V203: and its testers
      // V150: the moves too — on their own, so a project without the V150 SQL
      // (or a failed read) never stops the list. V155: and the invites to me.
      return businessMovesRead(c, uid).then(() => ok, () => ok)
        .then(() => businessMyInvitesRead(c, uid).then(() => ok, () => ok))
        .then(() => businessWaitingRead(c, uid).then(() => ok, () => ok))   // V157 (1A): moves for me to decide
        .then(() => businessOthersRead(c, uid).then(() => ok, () => ok))     // V165 (1A): others' jobs held
        .then(() => businessPlansRead(c, uid).then(() => ok, () => ok))      // V168: each business's plan
        .then(() => businessSeatsRead(c, uid).then(() => ok, () => ok))      // V169: the seats (3A, 4B)
        .then(() => businessCertRead(c, uid).then(() => ok, () => ok))       // V170: the business's certificate
        .then(() => businessDelRead(c, uid).then(() => ok, () => ok))        // V173: delete requests (1A, 5A)
        .then(() => (typeof placesRead === 'function' ? placesRead(c, uid).then(() => ok, () => ok) : ok))   // V176: the shared lists
        .then(() => (typeof kitRead === 'function' ? kitRead(c, uid).then(() => ok, () => ok) : ok))   // V177: the shared setup
        .then(() => (typeof wordsRead === 'function' ? wordsRead(c, uid).then(() => ok, () => ok) : ok))   // V178: the shared descriptions
        .then(() => (typeof rulesRead === 'function' ? rulesRead(c, uid).then(() => ok, () => ok) : ok))   // V179: the rules
        .then(() => (typeof testersRead === 'function' ? testersRead(c, uid).then(() => ok, () => ok) : ok))   // V203: the testers
        .then(() => (typeof signRead === 'function' ? signRead(c, uid).then(() => ok, () => ok) : ok))   // V182: who signs
        .then(() => (typeof signOffRead === 'function' ? signOffRead(c, uid).then(() => ok, () => ok) : ok))   // V217: who makes no certificates
        .then(() => (typeof assignRead === 'function' ? assignRead(c, uid).then(() => ok, () => ok) : ok))   // V185: jobs given to me (after the presets they may name)
        .then(() => (typeof retestsDaily === 'function' ? retestsDaily().then(() => ok, () => ok) : ok));   // V191: marks waiting; the Retests list, once a day
    });
}

// sync.js, on a reading run: when the stored list is another account's, older
// than BUSINESS_READ_MS, or dated in the future (a clock wound back) — or owed
// (V150: app start / back to the front — businessMaybeRead).
function businessReadDue(rec, uid, now) {
  if (!rec || rec.u !== uid) return true;
  if (!(rec.at > 0) || now < rec.at) return true;
  return now - rec.at >= BUSINESS_READ_MS;
}

// V150: owed on every app start (true at load) and every return to the front
// (businessReadOwe, from sync.js's resume listener) — whatever the 6 hours say.
let _bizReadOwed = true;

function businessReadOwe() { _bizReadOwed = true; _bizDepOwed = true; }   // V163: the departures too

function businessMaybeRead(c, uid) {
  if (!uid) return Promise.resolve(false);
  if (!_bizReadOwed && !businessReadDue(businessLoad(), uid, Date.now())) {
    // V176: places and notes added with no signal go with the first run that has one.
    const places = (typeof placesOwed === 'function' && placesOwed()) ? placesSend(c, uid) : Promise.resolve(false);
    return places.then((sent) => ((typeof wordsOwed === 'function' && wordsOwed()) ? wordsSend(c, uid) : sent))   // V178: and new descriptions
      .then((sent) => ((typeof testersOwed === 'function' && testersOwed()) ? testersSend(c, uid) : sent))   // V203: who has which tester
      .then((sent) => ((typeof retestsOwed === 'function' && retestsOwed()) ? retestsSend() : sent));   // V191: and retest marks
  }
  return businessRead(c, uid).catch((e) => {
    console.error('Business: list not read this time (non-fatal).', e);
    return false;
  });
}

function _bizRepaint() {
  if (state.view === 'people' && typeof peoplePaint === 'function') { peoplePaint(); return; }   // V198
  if (state.view !== 'cloudBusiness') return;
  if (document.getElementById('name-sheet-input')) return;   // the name sheet is open: never under it
  render();
}

// The Business page, on every open and on Check again.
function businessRefresh() {
  const b = _biz();
  const uid = typeof cloudUserId === 'function' ? cloudUserId() : '';
  if (!uid || b.reading) return Promise.resolve(false);
  if (_bizOffline()) { b.error = 'offline'; _bizRepaint(); return Promise.resolve(false); }
  b.reading = true; b.error = '';
  _bizRepaint();
  return _bizClient()
    .then((c) => businessRead(c, uid)
      .then((ok) => businessTeamRead(c, uid).then(() => ok, () => ok)))   // V155: the people and invites
    .then((ok) => { if (!ok) b.error = 'read'; return ok; })
    .catch(() => { b.error = 'read'; return false; })
    .then((ok) => { b.reading = false; _bizRepaint(); return ok; });
}

// ---- naming (3A) --------------------------------------------------------------
function businessRename(id) {
  const rec = businessLoad();
  const biz = rec.list.find(x => x.id === id);
  if (!biz || biz.role !== 'owner') return false;
  const company = state.reportSettings && typeof state.reportSettings.companyName === 'string'
    ? state.reportSettings.companyName.trim() : '';
  openNameSheet({
    title: biz.name ? 'Rename your business' : 'Name your business',
    blurb: 'Shown to everyone in the business, and on New job for anyone who works for more than one.',
    value: (biz.name || company).slice(0, 80),
    placeholder: 'e.g. Birchley PAT Services',
    confirmLabel: 'Save',
    maxlength: 80,
    onConfirm: (v) => { businessSaveName(id, v); },
  });
  return true;
}

function businessSaveName(id, name) {
  const v = String(name || '').trim().slice(0, 80);
  if (!v) return Promise.resolve(false);
  if (_bizOffline()) { showToast('You need a signal to name your business.'); return Promise.resolve(false); }
  const uid = typeof cloudUserId === 'function' ? cloudUserId() : '';
  if (!uid) { showToast('Sign in first.'); return Promise.resolve(false); }
  return _bizClient()
    .then((c) => c.rpc('set_business_name', { o: id, n: v }))
    .then((res) => {
      if (!res || res.error) throw (res && res.error) || new Error('no answer');
      const rec = businessLoad();
      const biz = rec.list.find(x => x.id === id);
      if (biz) { biz.name = typeof res.data === 'string' ? res.data : v; businessSave(rec); }
      showToast('Business name saved');
      _bizRepaint();
      return true;
    })
    .catch(() => { showToast('The name wasn’t saved — try again with a signal.'); return false; });
}

// ---- the Business page (3A) ---------------------------------------------------
function businessRowStatus() {
  const d = businessDefault();
  const n = businessList().filter(b => !businessIsAside(b)).length;   // V180
  if (!d) return 'Your business';
  return n > 1 ? `${businessLabel(d)} + ${n - 1} more` : businessLabel(d);
}

// V159 (3A of the round): what someone who's Office in a business is told on its card.
function businessOfficeLine() {
  const d = businessHoldable().find(b => b.def) || businessHoldable().find(b => b.role === 'owner');
  return `As Office you see and approve here. Jobs you test go to ${d ? businessLabel(d) : 'your own business'}.`;
}

// V224 (R125, r3): one business as rows that say how each thing is set. The name first, then who is in it
// and what it costs, how everyone works, and the record of changes. `many`: more than one to choose from.
function businessPageHTML(x, i, many) {
  const who = BUSINESS_ROLE_WORDS[x.role] || 'Member', id = escapeHTML(x.id);
  const ppl = typeof peopleMay === 'function' && peopleMay(x.id);   // V198: who is here, and what waits, are on the People page
  const main = !x.def ? '' : businessAside() && businessHoldable().length < 2 ? 'Every new job you start is theirs.'
    : businessNewJobChoices().length ? 'Your main business. New job asks which business each job is for.' : many ? 'Your main business.' : '';
  const cells = (list) => { const h = list.filter(Boolean).join(''); return h ? `<div class="set-list">${h}</div>` : ''; };
  const works = cells([typeof placesBizHTML === 'function' ? placesBizHTML(x, i) : '', typeof rulesBizHTML === 'function' ? rulesBizHTML(x, i) : '',
    typeof kitBizHTML === 'function' ? kitBizHTML(x, i) : '', typeof wordsBizHTML === 'function' ? wordsBizHTML(x, i) : '', typeof testersBizHTML === 'function' ? testersBizHTML(x, i) : '']);
  const team = cells([ppl ? setRowHTML({ id: 'biz-people-open-' + i, title: 'People', sub: escapeHTML(businessPeopleWords(x)), value: String(x.n), action: 'people-open', arg: x.id }) : '', businessSeatsHTML(x, i)]);
  const others = ppl ? '' : businessWaitingHTML(x, i) + businessPeopleHTML(x, i);
  return `
      <section class="biz-page" id="biz-card-${i}" aria-labelledby="biz-name-${i}">
        <div class="set-list"><div class="set-row biz-head"><div class="set-row-text"><h2 class="biz-title" id="biz-name-${i}">${escapeHTML(businessLabel(x))}</h2>
            <p class="set-row-sub" id="biz-role-${i}">${x.role === 'owner' ? 'You’re the Owner' : `You: ${escapeHTML(who)}`}${x.n < 2 ? ' · Just you' : ppl ? '' : ` · ${x.n} people`}</p></div>
          ${x.role === 'owner' ? `<button class="btn-secondary biz-rename" id="biz-rename-${i}" data-action="biz-rename" data-arg="${id}">${x.name ? 'Rename' : 'Name it'}</button>` : ''}</div>
          ${main ? `<p class="set-row biz-says" id="biz-default-${i}">${main}</p>` : ''}
          ${x.role === 'office' ? `<p class="set-row biz-says" id="biz-office-${i}">${escapeHTML(businessOfficeLine())}</p>` : ''}
          ${!x.def && x.role !== 'office' ? setRowHTML({ id: 'biz-main-' + i, title: 'Make this my main business', action: 'biz-main', arg: x.id }) : ''}</div>
        ${team}
        ${others.trim() ? `<div class="info-card biz-others">${others}</div>` : ''}
        ${works ? `<h3 class="set-h">How everyone works</h3>${works}` : ''}
        ${typeof historyMay === 'function' && historyMay(x.id) ? `<h3 class="set-h">Records</h3>${cells([setRowHTML({ id: 'biz-history-' + i, title: 'History', sub: 'Who changed what, kept 7 years', action: 'history-open', arg: x.id })])}` : ''}
        ${x.role !== 'owner' ? `<button class="link-btn danger set-reset biz-leave" id="biz-leave-${i}" data-action="biz-leave" data-arg="${id}">Leave ${escapeHTML(businessLabel(x))}</button>` : ''}
      </section>`;
}
// "2 engineers, 1 team leader, 1 office": the others in it. Before they've been read, nothing.
function businessPeopleWords(b) {
  const list = businessTeam().people.filter(p => p.org === b.id && !p.you), n = (r) => list.filter(p => p.role === r).length;
  const each = (k, one, many) => k ? `${k} ${k === 1 ? one : many}` : '';
  return [each(n('owner'), 'owner', 'owners'), each(n('engineer'), 'engineer', 'engineers'), each(n('team_leader'), 'team leader', 'team leaders'), each(n('office'), 'office', 'office')].filter(Boolean).join(', ')
    || 'See them, or invite someone';
}

function renderCloudBusiness() {
  if (typeof officeWide === 'function' && officeWide() && typeof peopleMay === 'function' && peopleMay(officeOrg())) return renderBusinessDetails();   // V198
  const signedIn = !!(state.cloud && state.cloud.status === 'signed-in');
  const b = _biz();
  let body;
  if (!signedIn) {
    body = `
      <div class="info-card">
        <p class="muted">Sign in to see your business.</p>
        <button class="backup-action-btn" id="biz-account" data-action="settings-page" data-arg="cloudAccount" style="margin-top:8px">Account &amp; Sync</button>
      </div>`;
  } else {
    const rec = businessLoad();
    const uid = typeof cloudUserId === 'function' ? cloudUserId() : '';
    const list = rec.u === uid ? rec.list.filter(x => !businessIsAside(x)) : [];   // V180: not the one put aside
    const status = b.reading ? 'Checking your businesses…'
      : b.error === 'offline' ? `No signal — showing what this device last knew.`
      : b.error ? `Couldn’t check just now — showing what this device last knew.` : '';
    const cards = list.map((x, i) => businessPageHTML(x, i, list.length > 1)).join('');
    body = `
      ${status ? `<p class="muted cloud-msg" id="biz-status" role="status">${escapeHTML(status)}</p>` : ''}
      ${businessMyInvitesHTML()}
      ${cards || (b.reading ? '' : '<div class="info-card"><p class="muted" id="biz-none">Nothing read yet.</p></div>')}`;
  }
  return `
    <div class="screen" id="cloud-business-page">
      ${renderSettingsSubHeader('Business', undefined, signedIn ? pageAgainHTML('biz-refresh', b.reading) : '')}
      ${body}
    </div>
  `;
}

// ============================================================================
// V150 — moving a job to another business (Change…)
// ============================================================================
// Locked 5–6 Nov (Peter): 1A recorded in the cloud (job_moves, never edited or
// deleted) and a line on Job settings · 2A out of a team business it waits for
// approval, the job carries on where it is, the asker can Cancel request; locked
// or certified meanwhile → the request is dropped · 3A the cloud's column wins,
// quietly · 4A the test aid approves by hand (supabase/v150-test-decide-move.sql).
// Claude's calls: needs a signal; a job the cloud hasn't got changes here only
// (the cloud answers patgo_move_gone — nothing there to move or approve);
// photos move with the job in the same database step.
//
// ⚠ businessId changes IN PLACE here and in businessReconcileJobs, usually on a
// job that is not the open one — storage.js _sessionSig carries businessId, so
// the saved copy is re-written (without it the change silently never saved).

const BUSINESS_MOVE_WORDS = { waiting: 'waiting', moved: 'moved', refused: 'refused', cancelled: 'cancelled', dropped: 'dropped' };

// ---- the stored record (JOB_MOVES_KEY) ------------------------------------------
function businessMovesLoad() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(JOB_MOVES_KEY) || 'null'); } catch (e) { raw = null; }
  const out = { u: '', at: 0, list: [] };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  out.u = typeof raw.u === 'string' ? raw.u : '';
  out.at = (typeof raw.at === 'number' && isFinite(raw.at)) ? raw.at : 0;
  const seen = new Set();
  for (const m of (Array.isArray(raw.list) ? raw.list : [])) {
    if (!m || !businessValidId(m.id) || typeof m.job !== 'string' || !m.job || seen.has(m.job)) continue;
    if (!businessValidId(m.from) || !businessValidId(m.to) || !BUSINESS_MOVE_WORDS[m.st]) continue;
    seen.add(m.job);
    out.list.push({
      id: m.id, job: m.job, from: m.from, to: m.to, st: m.st,
      fromName: typeof m.fromName === 'string' ? m.fromName.slice(0, 80) : '',
      toName: typeof m.toName === 'string' ? m.toName.slice(0, 80) : '',
      at: typeof m.at === 'string' ? m.at : '',
      by: typeof m.by === 'string' ? m.by.slice(0, 60) : '',                          // V157 (4A): who decided
      tell: m.tell === true && (m.st === 'moved' || m.st === 'refused'),             // V157 (4A): not yet told
    });
  }
  return out;
}

function businessMovesSave(rec) {
  try { localStorage.setItem(JOB_MOVES_KEY, JSON.stringify(rec)); return true; } catch (e) { return false; }
}

// Rows from my_job_moves (one per job, the latest) → the stored shape.
// V157 (4A): a request this phone last knew as WAITING that comes back moved or
// refused is to be told once on the Jobs list (tell) — carried until OK. Only
// this account's previous record counts (another account's waits say nothing).
function businessMovesFromRows(uid, rows) {
  if (!Array.isArray(rows)) return null;
  const prev = businessMovesLoad();
  const was = new Map(prev.u === uid ? prev.list.map(m => [m.id, m]) : []);
  const list = [];
  for (const r of rows) {
    if (!r || !businessValidId(r.id) || typeof r.session_id !== 'string') continue;
    const before = was.get(r.id);
    const decided = r.status === 'moved' || r.status === 'refused';
    list.push({ id: r.id, job: r.session_id, from: r.from_org, to: r.to_org, st: r.status,
      fromName: typeof r.from_name === 'string' ? r.from_name : '',
      toName: typeof r.to_name === 'string' ? r.to_name : '',
      at: typeof (r.decided_at || r.requested_at) === 'string' ? (r.decided_at || r.requested_at) : '',
      by: typeof r.decided_name === 'string' ? r.decided_name : '',
      tell: !!(decided && before && (before.st === 'waiting' || (before.tell && before.st === r.status))) });
  }
  businessMovesSave({ u: uid, at: Date.now(), list });
  return businessMovesLoad();
}

// The latest move or request for a job — this account's record only.
function businessMoveFor(jobId) {
  const rec = businessMovesLoad();
  const uid = typeof cloudUserId === 'function' ? cloudUserId() : '';
  if (!uid || rec.u !== uid) return null;
  return rec.list.find(m => m.job === String(jobId)) || null;
}

function businessMovesRead(c, uid) {
  return Promise.resolve()
    .then(() => c.rpc('my_job_moves'))
    .then((res) => {
      if (!res || res.error) throw (res && res.error) || new Error('no answer');
      if (!businessMovesFromRows(uid, res.data)) return false;
      return businessMovesSweep(c).then(() => true, () => true);
    })
    .catch((e) => { console.error('Business: moves not read this time (non-fatal).', e); return false; });
}

// 2A: a request whose job has since been locked or certified here is dropped
// (the database drops it too if it is approved after the lock reaches the cloud).
function businessMovesSweep(c) {
  const rec = businessMovesLoad();
  const jobs = new Map((state.sessions || []).map(s => [String(s && s.id), s]));
  let chain = Promise.resolve();
  for (const m of rec.list) {
    if (m.st !== 'waiting') continue;
    const s = jobs.get(m.job);
    if (!s || !(s.locked || (typeof s.certNo === 'string' && s.certNo.trim()))) continue;
    chain = chain.then(() => c.rpc('cancel_job_move', { move: m.id, dropped: true }))
      .then((res) => {
        if (!res || res.error) return;
        const now = businessMovesLoad();
        const e = now.list.find(x => x.id === m.id);
        if (e) { e.st = BUSINESS_MOVE_WORDS[res.data] ? res.data : 'dropped'; businessMovesSave(now); }
      }, () => { /* next read tries again */ });
  }
  return chain;
}

// ---- the cloud's answer wins (3A) -------------------------------------------------
// sync.js (the pull) hands over { jobId: org_id } for the job rows it listed.
// A job whose business says otherwise is put right — quietly. Only with this
// account's list read (the default must be known: a job filed under the default
// names none, exactly as before). Returns how many changed.
function businessReconcileJobs(orgs, uid) {
  if (!orgs || typeof orgs !== 'object') return 0;
  const rec = businessLoad();
  if (!uid || rec.u !== uid) return 0;
  const d = rec.list.find(b => b.def);
  if (!d) return 0;
  let n = 0;
  for (const s of (state.sessions || [])) {
    if (!s || !Object.prototype.hasOwnProperty.call(orgs, String(s.id))) continue;
    const org = orgs[String(s.id)];
    if (!businessValidId(org)) continue;
    const want = org === d.id ? '' : org;
    const have = (businessValidId(s.businessId) && s.businessId !== d.id) ? s.businessId : '';
    if (want === have) continue;
    if (want) s.businessId = want; else delete s.businessId;
    n++;
  }
  return n;
}

// ---- Job settings: the Business card ----------------------------------------------
// A business's name as this phone knows it: from the list if you're still in it
// (its current name, 3A's words for an unnamed one), else the name the record
// carried, else "another business".
function _bizNameFor(id, carried) {
  const b = businessList().find(x => x.id === id);
  if (b) return businessLabel(b);
  const n = String(carried || '').trim();
  return n || 'another business';
}

function _bizDay(ts) {
  const d = new Date(ts);
  if (!ts || isNaN(d.getTime())) return '';
  const p = (k) => String(k).padStart(2, '0');
  return formatDate(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`);
}

// The business a job is in, as this phone knows it ('' = not known yet).
function businessOfJob(sess) {
  const k = jobBusinessKey(sess);
  if (k) return k;
  const d = businessDefault();
  return d ? d.id : '';
}

// What the record says under the business name — '' for nothing to say.
function businessMoveLine(m) {
  if (!m) return '';
  if (m.st === 'waiting') return `Move to ${_bizNameFor(m.to, m.toName)} waiting for approval`;
  const day = _bizDay(m.at);
  const by = m.by ? ` by ${m.by}` : '';   // V157 (4A): who decided, when someone else did
  if (m.st === 'moved') return `Moved from ${_bizNameFor(m.from, m.fromName)} to ${_bizNameFor(m.to, m.toName)}${m.by ? ' · approved' + by : ''}${day ? ' · ' + day : ''}`;
  if (m.st === 'refused') return `Move to ${_bizNameFor(m.to, m.toName)} refused${by}${day ? ' · ' + day : ''}`;
  return '';   // cancelled / dropped: nothing to tell
}

// Shown for someone in two or more businesses, or for a job with a move on
// record. Nothing at all for everyone else (solo users: Job settings as before).
function businessJobCardHTML(sess) {
  if (!sess) return '';
  // V163: a job of a business you've left — said, and nothing offered.
  const left = (typeof businessJobLeftLine === 'function') ? businessJobLeftLine(sess) : '';
  if (left) {
    return `
      <div class="card biz-job-card" id="ef-biz-card">
        <label class="label">Business</label>
        <p class="muted biz-job-line" id="ef-biz-left">${escapeHTML(left)}</p>
      </div>`;
  }
  // V180: with your own put aside there's one to speak of — unless the job is that one's.
  const several = businessHoldable().length >= 2 || (businessAside() ? businessJobAside(sess) : businessChoices().length >= 2);
  const m = businessMoveFor(sess.id);
  if (!several && !m) return '';
  const cur = businessOfJob(sess);
  const canMove = businessMoveTargets(cur).length > 0;   // V159: never into an Office business
  const name = cur ? _bizNameFor(cur, '') : 'Your business';
  const line = businessMoveLine(m);
  const waiting = !!(m && m.st === 'waiting');
  return `
      <div class="card biz-job-card" id="ef-biz-card">
        <label class="label">Business</label>
        <p class="biz-job-name" id="ef-biz-name">${escapeHTML(name)}</p>
        ${line ? `<p class="muted biz-job-line" id="ef-biz-line">${escapeHTML(line)}</p>` : ''}
        ${waiting
          ? `<button class="btn-secondary" id="ef-biz-cancel" data-action="biz-move-cancel" data-arg="${escapeHTML(m.id)}">Cancel request</button>`
          : (several && canMove ? `<button class="btn-secondary" id="ef-biz-change" data-action="biz-move-open">Change…</button>` : '')}
      </div>`;
}

// Opening Job settings: a waiting request is re-read so its line is current.
function businessJobSettingsOpened() {
  const sess = (state.sessions || []).find(s => s && String(s.id) === String(state.activeId));
  const m = sess ? businessMoveFor(sess.id) : null;
  if (!m || m.st !== 'waiting' || _bizOffline()) return Promise.resolve(false);
  const uid = typeof cloudUserId === 'function' ? cloudUserId() : '';
  if (!uid || typeof cloudClient !== 'function') return Promise.resolve(false);
  return _bizClient()
    .then((c) => businessMovesRead(c, uid))
    .then((ok) => { if (ok) _bizMoveRepaint(); return ok; }, () => false);
}

// ---- the sheet -------------------------------------------------------------------
// state.bizMove = { job, step: 'pick' | 'confirm' | 'working' | 'blocked', to, why }.
// Buttons only (no typing), so it may repaint itself (MAP rule 3).
function _bizMoveJob() {
  const m = state.bizMove;
  if (!m) return null;
  return (state.sessions || []).find(s => s && String(s.id) === String(m.job)) || null;
}

function _bizMoveRepaint() {
  if (state.view !== 'editSession') return;
  if (typeof _syncRepaintApp === 'function') _syncRepaintApp(); else render();
}

// Why this job can't be moved now ('' = it can).
function businessMoveBlockReason(sess) {
  if (!sess) return 'This job isn’t here any more.';
  if (typeof businessJobLeftLine === 'function' && businessJobLeftLine(sess)) return businessJobLeftLine(sess);   // V163
  if (!(state.cloud && state.cloud.status === 'signed-in') || (typeof syncActive === 'function' && !syncActive())) {
    return 'Sign in to move a job to another business.';
  }
  if (sess.locked) return 'This job is finished. Reopen it in Job settings first, then change its business.';
  if (typeof sess.certNo === 'string' && sess.certNo.trim()) {
    return 'This job has a certificate number, so it stays with the business it was certified for.';
  }
  if (_bizOffline()) return 'You need a signal to move a job to another business.';
  return '';
}

function businessMoveOpen() {
  const sess = (state.sessions || []).find(s => s && String(s.id) === String(state.activeId));
  if (!sess) return false;
  const why = businessMoveBlockReason(sess);
  state.bizMove = why ? { job: String(sess.id), step: 'blocked', why } : { job: String(sess.id), step: 'pick' };
  render();
  return true;
}

function businessMoveClose() {
  if (state.bizMove && state.bizMove.step === 'working') return false;
  state.bizMove = null;
  render();
  return true;
}

// V159: where a job can be moved — your businesses but the one it's in and any
// where you're Office (the database refuses those: patgo_move_office).
function businessMoveTargets(curId) { return businessHoldable().filter(b => b.id !== curId); }

function businessMovePick(id) {
  const m = state.bizMove;
  const sess = _bizMoveJob();
  if (!m || !sess || m.step !== 'pick') return false;
  if (!businessMoveTargets(businessOfJob(sess)).some(b => b.id === id)) return false;
  m.to = id; m.step = 'confirm';
  render();
  return true;
}

function businessMoveBack() {
  if (!state.bizMove || state.bizMove.step !== 'confirm') return false;
  state.bizMove.step = 'pick'; state.bizMove.to = '';
  render();
  return true;
}

// Does leaving this job's business need someone else's approval? (2A — the
// Owner of the business it is leaving moves freely.) The database decides; this
// is only what the sheet says beforehand.
function businessMoveNeedsApproval(sess) {
  const cur = businessList().find(b => b.id === businessOfJob(sess));
  return !!(cur && cur.role !== 'owner');
}

// The job's business on the phone: the default is "none" (as since V149).
function businessSetJob(sess, id) {
  const d = businessDefault();
  if (!businessValidId(id) || (d && d.id === id)) delete sess.businessId; else sess.businessId = id;
  saveSessions();
}

function businessMoveError(e) {
  const msg = String((e && (e.message || e.msg)) || '');
  if (msg.indexOf('patgo_move_locked') !== -1) return 'A finished or certified job stays with its business.';
  if (msg.indexOf('patgo_move_waiting') !== -1) return 'This job already has a move waiting for approval.';
  if (msg.indexOf('patgo_move_both') !== -1) return 'You need to belong to both businesses — check Settings → Account & Sync → Business.';
  if (msg.indexOf('patgo_move_same') !== -1) return 'The job is already in that business.';
  if (msg.indexOf('patgo_move_office') !== -1) return 'You’re Office in that business, so your jobs can’t go there.';   // V159
  if (msg.indexOf('patgo_plan_locked') !== -1) return 'That business’s PATGo plan has ended, so it can’t take jobs just now.';
  return 'The job wasn’t moved — try again with a signal.';
}

function businessMoveGo() {
  const m = state.bizMove;
  const sess = _bizMoveJob();
  if (!m || !sess || m.step !== 'confirm' || !businessValidId(m.to)) return Promise.resolve(false);
  const why = businessMoveBlockReason(sess);
  if (why) { state.bizMove = { job: m.job, step: 'blocked', why }; render(); return Promise.resolve(false); }
  const uid = typeof cloudUserId === 'function' ? cloudUserId() : '';
  const to = m.to;
  const toName = _bizNameFor(to, '');
  m.step = 'working';
  render();
  let client = null;
  return _bizClient()
    .then((c) => { client = c; return c.rpc('move_job', { job: String(sess.id), target: to }); })
    .then((res) => {
      const err = res && res.error;
      // Not in the cloud (never uploaded, or deleted there): nothing to move or
      // approve — the job simply starts life in the new business when it goes up.
      if (err && String(err.message || '').indexOf('patgo_move_gone') !== -1) {
        businessSetJob(sess, to);
        return 'local';
      }
      if (!res || err) throw err || new Error('no answer');
      if (res.data === 'moved') businessSetJob(sess, to);
      return res.data === 'moved' ? 'moved' : 'waiting';
    })
    .then((out) => (out === 'local' ? out
      : businessMovesRead(client, uid).then(() => out, () => out)))
    .then((out) => {
      state.bizMove = null;
      showToast(out === 'waiting' ? `Move to ${toName} is waiting for approval` : `Moved to ${toName}`);
      if (typeof syncPushSoon === 'function' && out !== 'waiting') syncPushSoon(0);
      render();
      return out;
    })
    .catch((e) => {
      state.bizMove = { job: m.job, step: 'blocked', why: businessMoveError(e) };
      render();
      return false;
    });
}

function businessMoveCancel(id) {
  if (!businessValidId(id)) return Promise.resolve(false);
  if (_bizOffline()) { showToast('You need a signal to cancel the request.'); return Promise.resolve(false); }
  const uid = typeof cloudUserId === 'function' ? cloudUserId() : '';
  if (!uid) { showToast('Sign in first.'); return Promise.resolve(false); }
  let client = null;
  return _bizClient()
    .then((c) => { client = c; return c.rpc('cancel_job_move', { move: id }); })
    .then((res) => {
      if (!res || res.error) throw (res && res.error) || new Error('no answer');
      return businessMovesRead(client, uid).then(() => res.data, () => res.data);
    })
    .then((st) => {
      showToast(st === 'cancelled' ? 'Request cancelled' : st === 'moved' ? 'Already approved — the job has moved' : 'That request had already been decided');
      _bizMoveRepaint();
      return true;
    })
    .catch(() => { showToast('The request wasn’t cancelled — try again with a signal.'); return false; });
}

function renderBusinessMoveSheet(sess) {
  const m = state.bizMove;
  if (!m || !sess || String(m.job) !== String(sess.id)) return '';
  const working = m.step === 'working';
  const head = (title) => `
      <div class="modal-backdrop" id="biz-move-backdrop" ${working ? '' : 'data-action="biz-move-close"'}></div>
      <div class="bulk-sheet move-job-sheet biz-move-sheet" role="dialog" aria-label="${escapeHTML(title)}">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
          ${working ? '<span class="fail-close-spacer"></span>' : '<button class="fail-close-btn" id="biz-move-close" data-action="biz-move-close" aria-label="Cancel">×</button>'}
        </div>`;
  if (m.step === 'blocked') {
    return head('Can’t move this job') + `
        <p class="move-job-why" id="biz-move-why">${escapeHTML(m.why || '')}</p>
        <button class="btn-primary" id="biz-move-ok" data-action="biz-move-close">OK</button>
      </div>`;
  }
  if (working) {
    return head('Moving…') + `
        <p class="move-job-msg" id="biz-move-progress" role="status">Moving the job…</p>
      </div>`;
  }
  const curId = businessOfJob(sess);
  const curName = _bizNameFor(curId, '');
  if (m.step === 'confirm') {
    const toName = _bizNameFor(m.to, '');
    const ask = businessMoveNeedsApproval(sess);
    const cur = businessList().find(b => b.id === curId);
    const role = cur ? (BUSINESS_ROLE_WORDS[cur.role] || 'member') : 'member';
    const say = ask
      ? `You’re ${/^[aeiou]/i.test(role) ? 'an' : 'a'} ${role} in ${curName}, so someone else there — the Owner, a Team leader or the Office — has to approve it. Until then the job stays in ${curName} and you can carry on with it.`
      : `It moves straight away, with its photos. The move is recorded.`;
    return head(`Move to ${toName}?`) + `
        <p class="move-job-msg" id="biz-move-say">${escapeHTML(say)}</p>
        <button class="btn-primary" id="biz-move-go" data-action="biz-move-go">${ask ? 'Ask to move it' : 'Move it'}</button>
        <button class="btn-secondary move-job-back" id="biz-move-back" data-action="biz-move-back">Back</button>
      </div>`;
  }
  const rows = businessMoveTargets(curId).map((b) => `
          <li class="move-to-job">
            <button type="button" class="move-to-job-btn" data-action="biz-move-pick" data-arg="${escapeHTML(b.id)}">
              <span class="move-to-job-title">${escapeHTML(businessLabel(b))}</span>
              <span class="muted move-to-job-sub">You: ${escapeHTML(BUSINESS_ROLE_WORDS[b.role] || 'Member')}</span>
            </button></li>`).join('');
  return head('Move this job to…') + `
        <p class="muted move-job-note" id="biz-move-from">Now in ${escapeHTML(curName)}.</p>
        <div class="sheet-scroll move-job-scroll">
          <ul class="move-to-list" id="biz-move-list">${rows}</ul>
        </div>
      </div>`;
}

// ============================================================================
// V155 — invites, roles and the people in a business
// ============================================================================
// Locked 11 Nov (Peter): 1A an invite goes to an email address and waits there
// until that address signs in; Share sends a ready-written message · 2A Owner
// offers Team leader / Engineer / Office, Team leader and Office offer Engineer
// only, only the Owner changes a role · 3A refused while a phone in the business
// (or one of the joiner's) is below the minimum app version — the database
// decides, the phone puts it into words · 4A joining moves nothing; "make it my
// main business?" is asked at Join, Make main later · 5A 14 days, one waiting
// per address · 6A everyone sees names and roles, only Owner / Team leader /
// Office see addresses and invites · names typed at invite, each person changes
// their own. supabase/v155-invites.sql holds every rule.
//
// Nothing here is stored on the phone: invites and people are read on every
// start / return (my invites — the Jobs list line) and on every open of the
// Business page (people and the business's invites). Each read is the
// signed-in account's (u), so a sign-out or a takeover shows nothing stale.
// ⚠ A project without the V155 SQL answers "no such function": every read here
// fails soft and the page shows what it did before V155.

const BUSINESS_OFFER = { owner: ['engineer', 'team_leader', 'office'], team_leader: ['engineer'], office: ['engineer'] };
const BUSINESS_ROLE_ABOUT = {
  engineer: 'Engineer — logs their own jobs',
  team_leader: 'Team leader — logs jobs and sees the whole team’s',
  office: 'Office — sees the whole team’s jobs, doesn’t log',
};
const BUSINESS_INVITE_WORDS = { waiting: 'Waiting', joined: 'Joined', declined: 'Declined', cancelled: 'Cancelled', expired: 'Expired' };
const _BIZ_EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const BUSINESS_INVITE_DAYS = 14;   // supabase/v155-invites.sql: expires_at default — said in the words

let _bizMine = { u: '', list: [] };                // invites to me
let _bizTeam = { u: '', people: [], invites: [] }; // the Business page

function _bizUid() { return typeof cloudUserId === 'function' ? (cloudUserId() || '') : ''; }
function _bizStr(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }

// Rows from my_invites → the list. A bad row is dropped.
function businessMyInvitesFromRows(uid, rows) {
  const list = [];
  for (const r of (Array.isArray(rows) ? rows : [])) {
    if (!r || !businessValidId(r.id) || !businessValidId(r.business_id) || !BUSINESS_OFFER.owner.includes(r.role)) continue;
    list.push({ id: r.id, org: r.business_id, orgName: _bizStr(r.business_name, 80), role: r.role, by: _bizStr(r.invited_by_name, 60), until: _bizStr(r.expires_at, 40) });
  }
  _bizMine = { u: uid, list };
  return list;
}

function businessMyInvites() {
  const uid = _bizUid();
  return uid && _bizMine.u === uid ? _bizMine.list : [];
}

function businessMyInvitesRead(c, uid) {
  return Promise.resolve()
    .then(() => c.rpc('my_invites'))
    .then((res) => {
      if (!res || res.error) throw (res && res.error) || new Error('no answer');
      const was = businessMyInvites().map(v => v.id).join(',');
      businessMyInvitesFromRows(uid, res.data);
      if (businessMyInvites().map(v => v.id).join(',') !== was) _bizJobsRepaint();
      return true;
    });
}

// The Jobs list line appears (or goes) when the read finishes — never under a
// sheet or the cursor (MAP rules 2/3; the new job form has boxes).
function _bizJobsRepaint() {
  if (HOME_VIEWS.indexOf(state.view) === -1) return;
  try {
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;
    if (document.querySelector('body > .bulk-sheet, body > .fail-sheet, body > .modal-backdrop')) return;
  } catch (e) { /* no DOM to inspect */ }
  render();
}

// Rows from business_people / business_invites → the page's record.
function businessTeamFromRows(uid, people, invites) {
  const p = [], v = [];
  for (const r of (Array.isArray(people) ? people : [])) {
    if (!r || !businessValidId(r.business_id) || !businessValidId(r.user_id) || !BUSINESS_ROLE_WORDS[r.role]) continue;
    p.push({ org: r.business_id, user: r.user_id, name: _bizStr(r.name, 60), role: r.role, you: r.is_you === true, email: _bizStr(r.email, 254) });
  }
  for (const r of (Array.isArray(invites) ? invites : [])) {
    if (!r || !businessValidId(r.id) || !businessValidId(r.business_id) || !BUSINESS_OFFER.owner.includes(r.role) || !BUSINESS_INVITE_WORDS[r.status]) continue;
    v.push({ id: r.id, org: r.business_id, email: _bizStr(r.email, 254), name: _bizStr(r.name, 60), role: r.role, st: r.status,
      until: _bizStr(r.expires_at, 40), at: _bizStr(r.decided_at, 40), cancel: r.can_cancel === true });
  }
  _bizTeam = { u: uid, people: p, invites: v };
  return _bizTeam;
}

function businessTeam() {
  const uid = _bizUid();
  return uid && _bizTeam.u === uid ? _bizTeam : { u: '', people: [], invites: [] };
}

// Both reads on their own: an Engineer's business_invites is simply empty, and
// a project without the V155 SQL leaves the page as V154 drew it.
function businessTeamRead(c, uid) {
  const one = (name) => Promise.resolve().then(() => c.rpc(name))
    .then((res) => (res && !res.error && Array.isArray(res.data)) ? res.data : null, () => null);
  return Promise.all([one('business_people'), one('business_invites')]).then(([people, invites]) => {
    if (people === null && invites === null) return false;
    businessTeamFromRows(uid, people || [], invites || []);
    return true;
  });
}

function businessMayInvite(b) { return !!(b && BUSINESS_OFFER[b.role]); }

function _bizOrg(id) { return businessList().find(x => x.id === id) || null; }

// The cloud's refusals in plain words.
function businessTeamError(err) {
  const t = [err && err.message, err && err.hint, err && err.details].map(x => String(x || '')).join(' ');
  if (/patgo_signed_out/.test(t)) return CLOUD_SIGNED_OUT_ELSEWHERE_WORDS;   // V161: cloud.js signs this device out
  if (/patgo_phones_behind/.test(t)) return 'A phone in this business has an older PATGo. Everyone in the business needs to open PATGo with a signal so it updates — then try again.';
  if (/patgo_team_phones_behind/.test(t)) return 'A phone in that business has an older PATGo, so you can’t join just yet. Ask them to open PATGo with a signal so it updates, then tap Join again. Your invite is still waiting.';   // V160
  if (/patgo_your_phones_behind/.test(t)) return 'A phone you’ve signed in on has an older PATGo, or hasn’t synced since you signed in. Open PATGo on each of your phones with a signal so it updates, wait a minute, then tap Join again.';
  if (/patgo_invite_member/.test(t)) return 'They’re already in this business.';
  if (/patgo_invite_waiting/.test(t)) return 'They already have an invite waiting — share it again, or cancel it first.';
  if (/patgo_invite_many/.test(t)) return 'This business has 50 invites waiting — cancel some first.';
  if (/patgo_invite_email/.test(t)) return 'That doesn’t look like an email address.';
  if (/patgo_invite_name/.test(t)) return 'Add a name — up to 60 letters.';
  if (/patgo_invite_gone/.test(t)) return 'This invite has ended — it was cancelled, answered or is more than 14 days old. Ask for a new one.';
  if (/patgo_main_office/.test(t)) return 'You’re Office in that business, so it can’t be your main one — your jobs go to a business you test for.';   // V159
  if (/patgo_main_aside/.test(t)) return 'Your own business needs its own PATGo plan before it can be your main one — see Settings → Account & Sync → Subscription.';   // V180
  if (/patgo_member_gone/.test(t)) return 'They’re not in this business any more.';                      // V163
  if (/patgo_owner_leave/.test(t)) return 'You own this business, so you can’t leave it.';                   // V163
  if (/patgo_not_allowed/.test(t)) return 'That isn’t something your role in this business can do.';
  if (/patgo_move_stale/.test(t)) return businessStaleWords(err);                                  // V157
  if (/patgo_move_self/.test(t)) return 'You asked for this move — someone else in the business has to decide it.';
  if (/patgo_move_role/.test(t)) return 'Only the Owner, a Team leader or the Office can decide this.';
  // V173: delete requests
  if (/patgo_delreq_waiting/.test(t)) return 'Someone has already asked to delete this job — the owner hasn’t decided yet.';
  if (/patgo_delreq_role/.test(t)) return 'Only a Team leader or the Office can ask to delete someone’s job.';
  if (/patgo_delreq_own\b/.test(t)) return 'It’s your own job — you can delete it yourself.';
  if (/patgo_delreq_gone/.test(t)) return 'This job isn’t in the cloud any more.';
  if (/patgo_delreq_moved/.test(t)) return 'This job has moved to another business since the list was read.';
  if (/patgo_delreq_owner/.test(t)) return 'Only the business owner can decide this.';
  if (/patgo_delreq_not_yours/.test(t)) return 'Only the person who asked can take it back.';
  if (/patgo_delreq_/.test(t)) return 'That didn’t go through — try again with a signal.';
  if (/(Could not find the function|PGRST202).*(ask_job_delete|cancel_job_delete|refuse_job_delete)|(ask_job_delete|cancel_job_delete|refuse_job_delete).*(Could not find|does not exist)/i.test(t)) {
    return BUSINESS_DEL_UPDATE_WORDS;
  }
  const given = (typeof assignErrorWords === 'function') ? assignErrorWords(t) : '';   // V185
  if (given) return given;
  const tst = (typeof testersErrorWords === 'function') ? testersErrorWords(t) : '';   // V203
  if (tst) return tst;
  const rule = (typeof rulesErrorWords === 'function') ? rulesErrorWords(t) : '';   // V179
  if (rule) return rule;
  const word = (typeof wordsErrorWords === 'function') ? wordsErrorWords(t) : '';   // V178
  if (word) return word;
  const kit = (typeof kitErrorWords === 'function') ? kitErrorWords(t) : '';   // V177
  if (kit) return kit;
  const place = (typeof placesErrorWords === 'function') ? placesErrorWords(t) : '';   // V176
  if (place) return place;
  return 'That didn’t go through — try again with a signal.';
}

// One cloud step from a tap: signal and sign-in first, then the rpc, then the
// page read again. Resolves the rpc's data, or null (already said why).
function _bizCall(name, args, needSignal) {
  if (_bizOffline()) { showToast(needSignal || 'You need a signal for that.'); return Promise.resolve(null); }
  const uid = _bizUid();
  if (!uid) { showToast('Sign in first.'); return Promise.resolve(null); }
  return _bizClient()
    .then((c) => c.rpc(name, args).then((res) => {
      if (!res || res.error) throw (res && res.error) || new Error('no answer');
      // V169: a step that can change a seat → the server puts Stripe right now.
      if (BUSINESS_SEAT_CALLS.indexOf(name) !== -1) businessSeatsNudge();
      return res.data === undefined ? true : (res.data === null ? true : res.data);
    }))
    .catch((e) => {
      // V160 (2A): Join refused for the business's phones — the business named,
      // never its devices or people (the joiner isn't in it yet). Invite waits.
      if (name === 'accept_invite' && _bizTeamBehind(e)) {
        openInfoSheet({ title: 'Not joined yet', message: businessJoinTeamBehindWords(args && args.i) });
        return null;
      }
      // V156 (2A): an older device holding it up — name it, with Sign it out.
      if (_bizHeldUp(e) && typeof businessHeldUp === 'function') {
        return businessHeldUp(e, name === 'invite_member' && args ? args.o : '').then(() => null, () => null);
      }
      openInfoSheet({ title: 'Not done', message: businessTeamError(e) });
      return null;
    });
}

// After a change: the businesses, my invites and the page, read again.
function businessAfterChange() {
  const uid = _bizUid();
  if (!uid) return Promise.resolve(false);
  return _bizClient()
    .then((c) => businessRead(c, uid).catch(() => false)
      .then(() => businessTeamRead(c, uid)))
    .catch(() => false)
    .then((ok) => { _bizRepaint(); try { if (state.view === 'sessions') render(); } catch (e) { /* next paint */ } return ok; });
}

// ---- inviting (1A 2A 5A) ------------------------------------------------------
function businessInviteStart(orgId) {
  const b = _bizOrg(orgId);
  if (!businessMayInvite(b)) return false;
  const roles = BUSINESS_OFFER[b.role];
  if (roles.length === 1) { _bizInviteName(orgId, roles[0], ''); return true; }
  openChoiceSheet({
    title: 'Invite someone',
    message: `What will they do in ${businessLabel(b)}?`,
    choices: roles.map((r) => ({ label: BUSINESS_ROLE_ABOUT[r] + businessRoleCostTag(orgId, r), style: r === 'engineer' ? 'primary' : 'secondary', onPick: () => _bizInviteName(orgId, r, '') })),
  });
  return true;
}

// V169 (3A): " · +£3 a month" on a paid role, " · free" on Office ('' when comped).
function businessRoleCostTag(orgId, r) {
  const cost = businessSeatCostWords(orgId);
  if (!cost) return '';
  return businessPaidRole(r) ? ` · ${cost}` : ' · free';
}

// V169.1 (Peter, 18 Nov: "make it clear that on acceptance this adds a cost as you
// go through no new checkout"): the paid seat is added to the plan by itself the
// moment they accept — no payment page, nothing to confirm. Said plainly on the
// name sheet and again on "Invite sent". Yearly: the rest of the year (about £X)
// is charged that day (2A).
function businessSeatPartYear(s) {
  const end = s && s.end ? Date.parse(s.end) : NaN;
  if (!isFinite(end)) return '';
  const left = Math.max(0, Math.min(1, (end - Date.now()) / (365 * 86400000)));
  const p = Math.round(PLAN_PENCE.seat.year * left);
  return p > 0 ? _bizPounds(p) : '';
}

function businessInviteCostLine(orgId, role) {
  if (!businessPaidRole(role)) return '';
  const s = businessSeatsFor(orgId);
  if (s && s.plan === 'comped') return '';
  const b = _bizOrg(orgId);
  const mine = !b || b.role === 'owner';
  const plan = mine ? 'your plan' : `${businessLabel(b)}’s plan`;
  if (s && s.billed) {
    const head = ` When they accept, a ${businessSeatPrice(s.every)} seat is added to ${plan} straight away — there’s no checkout or payment page.`;
    const how = s.every === 'year'
      ? (businessSeatPartYear(s) ? ` The rest of this year (about ${businessSeatPartYear(s)}) is charged to the card on file that day.` : ' The rest of this year is charged to the card on file that day.')
      : ' Stripe adds it to the next bill.';
    return head + how + (mine ? ' You’re emailed about it.' : ' The owner is emailed about it.');
  }
  if (s && s.plan === 'trial') return ` A paid seat: free during the trial, then ${businessSeatPrice('month')} on ${plan} — added by itself, no checkout.`;
  if (s) return ` A paid seat: ${businessSeatPrice('month')} on ${plan} once it’s subscribed.`;
  return ` A paid seat: +${businessSeatPrice('month')} on ${plan} when they accept — added by itself, no checkout.`;
}

function _bizInviteName(orgId, role, value) {
  openNameSheet({
    title: 'Their name',
    blurb: `Shown to everyone in the business. Invited as ${BUSINESS_ROLE_WORDS[role]}.${businessInviteCostLine(orgId, role)}`
      + (businessPaidRole(role) ? ' Their new jobs will all be yours, unless they pay for their own PATGo too.' : ''),   // V180
    value, placeholder: 'e.g. Dave Smith', confirmLabel: 'Next', maxlength: 60,
    onConfirm: (v) => _bizInviteEmail(orgId, role, v, ''),
  });
}

function _bizInviteEmail(orgId, role, name, value) {
  openNameSheet({
    title: 'Their email address',
    blurb: `${name} joins by signing in to PATGo with this exact address. The invite waits ${BUSINESS_INVITE_DAYS} days.`,
    value, placeholder: 'name@example.co.uk', confirmLabel: 'Send invite', maxlength: 254, inputType: 'email',
    onConfirm: (v) => {
      const e = String(v).trim().toLowerCase();
      if (!_BIZ_EMAIL_RE.test(e)) { showToast('That doesn’t look like an email address.'); _bizInviteEmail(orgId, role, name, v); return; }
      businessInviteSend(orgId, role, name, e);
    },
  });
}

function businessInviteSend(orgId, role, name, email) {
  return _bizCall('invite_member', { o: orgId, e: email, n: name, r: role }, 'You need a signal to send an invite.')
    .then((id) => {
      if (id === null) return false;
      const b = _bizOrg(orgId);
      openChoiceSheet({
        title: 'Invite sent', pic: 'send',   // V220: this sheet is the card: it has the cost and Share the invite on it
        message: `${name} can join ${businessLabel(b)} by signing in to PATGo with ${email}. Let them know — the invite waits ${BUSINESS_INVITE_DAYS} days.`
          + businessInviteCostLine(orgId, role),   // V169.1: the cost again, at the moment it's real
        choices: [{ label: 'Share the invite', style: 'primary', onPick: () => businessInviteShare({ org: orgId, email, role }) }],
        cancelLabel: 'Done',
      });
      businessAfterChange();
      return true;
    });
}

// The message Share sends (1A): who, as what, where to go, which address.
function businessInviteText(inv) {
  const b = _bizOrg(inv.org);
  let url = '';
  try { url = String(location.href).split('#')[0].split('?')[0]; } catch (e) { url = ''; }
  return `${b ? businessLabel(b) : 'A business'} has invited you to join them on PATGo as ${BUSINESS_ROLE_WORDS[inv.role] || 'a member'}. `
    + `Open PATGo${url ? ' (' + url + ')' : ''} and sign in with ${inv.email} — the invite waits on the Business page for ${BUSINESS_INVITE_DAYS} days.`;
}

function businessInviteShare(inv) {
  if (!inv) return false;
  const text = businessInviteText(inv);
  try {
    if (navigator.share) {
      navigator.share({ title: 'PATGo invite', text }).catch(() => { /* closed — nothing to say */ });
      return true;
    }
  } catch (e) { /* fall through to copying */ }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast('Invite copied — paste it into a message.'),
        () => openInfoSheet({ title: 'Send them this', message: text }));
      return true;
    }
  } catch (e) { /* the sheet below */ }
  openInfoSheet({ title: 'Send them this', message: text });
  return true;
}

function businessInviteShareId(id) {
  return businessInviteShare(businessTeam().invites.find(v => v.id === id) || null);
}

function businessInviteCancel(id) {
  const v = businessTeam().invites.find(x => x.id === id);
  if (!v || !v.cancel) return false;
  openConfirmSheet({
    title: 'Cancel this invite?',
    message: `${v.name} (${v.email}) won’t be able to join with it. You can invite them again later.`,
    confirmLabel: 'Cancel invite', cancelLabel: 'Keep it',
    onConfirm: () => { _bizCall('cancel_invite', { i: id }).then((r) => { if (r !== null) { showToast('Invite cancelled'); businessAfterChange(); } }); },
  });
  return true;
}

// ---- answering (1A 3A 4A) -----------------------------------------------------
function _bizInviteOrgLabel(v) { return v.orgName ? v.orgName : 'A PATGo business'; }

function businessJoinStart(id) {
  const v = businessMyInvites().find(x => x.id === id);
  if (!v) return false;
  const org = _bizInviteOrgLabel(v);
  if (v.role === 'office') {
    // V159: Office never holds a job, so there's no "make it main" to ask.
    openConfirmSheet({
      title: `Join ${org}?`,
      message: `You’ll join as Office: you see and approve their jobs. Your own jobs and your main business stay as they are.`,
      confirmLabel: 'Join', cancelLabel: 'Not now', danger: false,
      onConfirm: () => { businessJoin(id, false); },
    });
    return true;
  }
  // V180 (8C): no paid plan of their own → no main-business question: new work is the
  // firm's. Said before they join, with what stays theirs and how to have both.
  const own = businessList().find(b => b.role === 'owner' && !(b.n >= 2));
  if (own && own.p && _BIZ_PAID_FOR.indexOf(own.p) === -1) {
    openConfirmSheet({
      title: `Join ${org}?`,
      message: `You’ll join as ${BUSINESS_ROLE_WORDS[v.role]} on a paid seat — ${v.orgName || 'the business'} pays, not you. `
        + `Every new job you start will be ${org}’s, and its Owner, Team leaders and Office can see those jobs. `
        + `Jobs you already have stay yours: only you can see them, and you can still open, finish and export them. `
        + `To start jobs for yourself too, you’d need your own PATGo plan (${businessOwnPriceWords()}).`,
      confirmLabel: 'Join', cancelLabel: 'Not now', danger: false,
      onConfirm: () => { businessJoin(id, true); },
    });
    return true;
  }
  openChoiceSheet({
    title: `Join ${org}?`,
    // V169.1: the joiner hears who pays — the business, never them.
    message: (businessPaidRole(v.role) ? `Joining as ${BUSINESS_ROLE_WORDS[v.role]} adds a paid seat to ${v.orgName ? v.orgName + '’s' : 'the business’s'} PATGo plan — ${v.orgName || 'the business'} pays for it; there’s nothing for you to pay. ` : '')
      + `Make ${org} your main business? Choose Yes if you work for them: new jobs go to ${org} unless you choose another. `
      + `Choose No if you run your own PATGo business and only do some work for them. Your own jobs stay where they are either way, and you can change this later.`,
    choices: [
      { label: 'Yes — make it my main business', style: 'primary', onPick: () => businessJoin(id, true) },
      { label: 'No — keep my own as main', style: 'secondary', onPick: () => businessJoin(id, false) },
    ],
  });
  return true;
}

// V160 (1A 2A): the database checks the joiner's own phones first (the V156
// sheet), then every phone in the business — this refusal. Said with the
// business's name only; the invite stays waiting, so Join can be tapped again.
function _bizTeamBehind(err) {
  const t = [err && err.message, err && err.hint, err && err.details].map(x => String(x || '')).join(' ');
  return /patgo_team_phones_behind/.test(t);
}

function businessJoinTeamBehindWords(id) {
  const v = businessMyInvites().find(x => x.id === id);
  const org = v && v.orgName ? v.orgName : 'that business';
  return `A phone in ${org} has an older PATGo, so you can’t join just yet. `
    + 'Ask them to open PATGo with a signal so it updates, then tap Join again. Your invite is still waiting.';
}

function businessJoin(id, main) {
  const v = businessMyInvites().find(x => x.id === id);
  return _bizCall('accept_invite', { i: id, make_main: main === true }, 'You need a signal to join.')
    .then((r) => {
      if (r === null) return false;
      showToast(`You’ve joined ${v ? _bizInviteOrgLabel(v) : 'the business'}`);
      return businessAfterChange().then(() => true);
    });
}

function businessDecline(id) {
  const v = businessMyInvites().find(x => x.id === id);
  if (!v) return false;
  openConfirmSheet({
    title: 'Decline this invite?',
    message: `You won’t join ${_bizInviteOrgLabel(v)}. They can invite you again if you change your mind.`,
    confirmLabel: 'Decline', cancelLabel: 'Not now',
    onConfirm: () => { _bizCall('decline_invite', { i: id }).then((r) => { if (r !== null) { showToast('Invite declined'); businessAfterChange(); } }); },
  });
  return true;
}

// ---- roles, names, main (2A, names, 4A) ---------------------------------------
function businessRoleStart(arg) {
  const [orgId, user] = String(arg || '').split(':');
  const b = _bizOrg(orgId);
  const p = businessTeam().people.find(x => x.org === orgId && x.user === user);
  if (!b || b.role !== 'owner' || !p || p.you || p.role === 'owner') return false;
  openChoiceSheet({
    title: `${p.name || 'Their'} role`,
    message: `Now: ${BUSINESS_ROLE_WORDS[p.role]}. Choose their new role in ${businessLabel(b)}.`,
    choices: BUSINESS_OFFER.owner.filter(r => r !== p.role).map((r) => ({ label: BUSINESS_ROLE_ABOUT[r] + businessRoleChangeTag(orgId, p.role, r), style: 'secondary',
      onPick: () => (r === 'office' ? businessRoleOfficeAsk(orgId, user, p.name) : businessRoleSet(orgId, user, r)) })),
  });
  return true;
}

// V169 (2A): a role change that adds or frees a paid seat says so.
function businessRoleChangeTag(orgId, from, to) {
  if (businessPaidRole(from) === businessPaidRole(to)) return '';
  const s = businessSeatsFor(orgId);
  if (s && s.plan === 'comped') return '';
  if (businessPaidRole(to)) return ` · ${businessSeatCostWords(orgId)}`;
  return s && s.billed ? ` · frees a seat (−${businessSeatPrice(s.every)})` : ' · frees a seat';
}

function businessRoleSet(orgId, user, r) {
  return _bizCall('set_member_role', { o: orgId, u: user, r }).then((x) => { if (x !== null) { showToast('Role changed'); businessAfterChange(); } });
}

// V159 (4A): Office never holds a job — said before the change.
function businessRoleOfficeAsk(orgId, user, name) {
  openConfirmSheet({
    title: `Make ${name || 'them'} Office?`,
    message: 'They can finish jobs they’ve already started here. New jobs go to their own business. Any job planned for them and not started goes back to To assign, and a tester they have from your list is free for somebody else. Changing them back later doesn’t undo that.',   // V207 (c13)
    confirmLabel: 'Make Office', cancelLabel: 'Cancel', danger: false,
    onConfirm: () => { businessRoleSet(orgId, user, 'office'); },
  });
  return true;
}

function businessMyNameStart(orgId) {
  const p = businessTeam().people.find(x => x.org === orgId && x.you);
  if (!p) return false;
  openNameSheet({
    title: 'Your name', blurb: 'How everyone in this business sees you.', value: p.name, placeholder: 'e.g. Peter Birchley',
    confirmLabel: 'Save', maxlength: 60,
    onConfirm: (v) => { _bizCall('set_my_member_name', { o: orgId, n: v }).then((x) => { if (x !== null) { showToast('Name saved'); businessAfterChange(); } }); },
  });
  return true;
}

function businessMakeMain(orgId) {
  const b = _bizOrg(orgId);
  if (!b || b.def || b.role === 'office') return false;   // V159: never an Office business
  openConfirmSheet({
    title: `Make ${businessLabel(b)} your main business?`,
    message: 'New jobs go there unless you choose another on New job. Nothing already made moves.',
    confirmLabel: 'Make main', cancelLabel: 'Cancel', danger: false,
    onConfirm: () => { _bizCall('set_main_business', { o: orgId }).then((x) => { if (x !== null) { showToast('Main business changed'); businessAfterChange(); } }); },
  });
  return true;
}

// ---- on screen ----------------------------------------------------------------
function _bizUntil(iso) { const ms = Date.parse(String(iso || '').replace(/(\.\d{3})\d+/, '$1')); return isFinite(ms) ? _bizDay(ms) : ''; }

// The Jobs list line (1A): an invite waiting for me.
function businessInviteBannerHTML() {
  const list = businessMyInvites();
  if (!list.length) return '';
  const text = list.length === 1
    ? `${_bizInviteOrgLabel(list[0])} has invited you to join them on PATGo as ${BUSINESS_ROLE_WORDS[list[0].role]}.`
    : `You have ${list.length} invites to join a business on PATGo.`;
  return `
    <div class="backup-banner plan-banner" id="invite-banner" role="status">
      <div class="backup-banner-body">
        <div class="backup-banner-text" id="invite-banner-text">${escapeHTML(text)}</div>
        <div class="backup-banner-actions">
          <button class="backup-banner-action primary" id="invite-banner-open" data-action="settings-page" data-arg="cloudBusiness">See invite</button>
        </div>
      </div>
    </div>
  `;
}

// The Business page's invites to me.
// ---- V195 (R101), V198: when somebody last used PATGo, on their own page (people.js) ------
// member_devices (V163) — the same people Remove is offered for, so nothing new is said to
// anyone. One small call when that person is opened, held 5 minutes, memory only.
const PEOPLE_FRESH_MS = 5 * 60 * 1000;
let _bizHeard = { u: '', by: {} };   // { 'org:user': { at, busy, ms } }
function _bizHeardOf(b, p) {
  const uid = _bizUid();
  if (_bizHeard.u !== uid) _bizHeard = { u: uid, by: {} };
  const k = b.id + ':' + p.user, x = _bizHeard.by[k];
  if (!x || (!x.busy && Date.now() - x.at > PEOPLE_FRESH_MS)) {
    const was = x || { ms: null }, me = _bizHeard.by[k] = { at: Date.now(), busy: true, ms: was.ms };
    setTimeout(() => {
      if (_bizOffline()) { me.busy = false; return; }
      Promise.resolve().then(() => _bizClient()).then((c) => c.rpc('member_devices', { o: b.id, u: p.user })).then((res) => {
        if (!res || res.error || !Array.isArray(res.data)) return;
        me.ms = res.data.reduce((n, d) => Math.max(n, Date.parse(String((d && d.last_used) || '').replace(/(\.\d{3})\d+/, '$1')) || 0), 0);
      }).catch(() => null).then(() => { me.busy = false; _bizHeardPaint(); });
    }, 0);
  }
  return _bizHeard.by[k];
}
// Only the cells: an answer landing never redraws the page under anybody.
function _bizHeardPaint() {
  if (state.view !== 'people' || typeof document === 'undefined') return;
  for (const k of Object.keys(_bizHeard.by)) {
    const el = document.getElementById('people-used-' + k.replace(':', '-'));
    if (el) el.textContent = businessUsedWords(_bizHeard.by[k]);
  }
}
function businessUsedWords(x) {
  if (!x || x.ms === null) return x && x.busy ? '…' : '–';
  if (!x.ms) return 'Not signed in';
  const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const n = Math.round((day(new Date()) - day(new Date(x.ms))) / 86400000);
  return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : _bizDay(x.ms);
}

// ---- V198 (R104): the business's own details, on a computer ----------------------------------
// Cards in Settings: at the top of Account & Sync, and by themselves on the Business page. The
// people are on a page of their own (people.js); a business of one, or a phone, keeps the cards
// of renderCloudBusiness.
function businessSeatsLine(b) {
  const s = businessSeatsFor(b.id);
  if (!s || !s.owner) return '';
  const paid = businessTeam().people.filter(p => p.org === b.id && businessPaidRole(p.role)), n = (r) => paid.filter(p => p.role === r).length;
  const words = [[n('engineer'), 'Engineer'], [n('team_leader'), 'Team leader']].filter(x => x[0]).map(([k, w]) => `${k} ${w}${k === 1 ? '' : 's'}`).join(', ');
  return `${s.seats}${words && paid.length === s.seats ? ` (${words})` : ''}`;   // the two reads can be a moment apart: then the number alone
}
function businessDetailsHTML(b) {
  if (!b) return '';
  const id = escapeHTML(b.id), others = businessList().filter(x => x.id !== b.id && !businessIsAside(x)), s = businessSeatsFor(b.id);
  const btn = (act, words, el, arg) => `<button class="btn-secondary" id="${el}" data-action="${act}" data-arg="${escapeHTML(arg)}">${words}</button>`;
  const main = (x, el) => !x.def && x.role !== 'office' ? btn('biz-main', 'Make this my main business', el, x.id) : '';
  const leave = (x, el) => x.role !== 'owner' ? `<button class="link-btn danger set-leave" id="${el}" data-action="biz-leave" data-arg="${escapeHTML(x.id)}">Leave ${escapeHTML(businessLabel(x))}</button>` : '';
  const ppl = typeof peopleMay === 'function' && peopleMay(b.id);
  const changes = s && s.owner ? s.changes.slice(0, 5) : [];
  // Billed: the price is on the Subscription card. Before that, what it will be.
  const seats = s && s.owner ? (s.billed ? '' : `<p class="muted set-note" id="biz-seats-plan-0">${escapeHTML(businessSeatsPlanWords(s))}</p>`) + (changes.length
    ? `<ul class="biz-seat-changes set-note" id="biz-seat-changes-0">${changes.map(c => `<li class="biz-seat-change">${escapeHTML((_bizUntil(c.at) ? _bizUntil(c.at) + ': ' : '') + businessSeatChangeWords(c))}</li>`).join('')}</ul>` : '') : '';
  return _settingsCardHTML('Your Business', [['Name', businessLabel(b)], ['Your role', BUSINESS_ROLE_WORDS[b.role]], ['People', String(b.n)], ['Paid seats', businessSeatsLine(b)],
      ['Your main business', others.length ? (b.def ? 'Yes' : 'No') : '']],
    [b.role === 'owner' ? btn('biz-rename', b.name ? 'Rename' : 'Name your business', 'biz-rename-0', b.id) : '', ppl ? btn('people-open', 'See People', 'set-open-people', b.id) : '', main(b, 'biz-main-0'), leave(b, 'biz-leave-0')], seats)
    + (others.length ? `
      <section class="td-card set-card" id="set-others"><h2 class="set-card-h">Your Other Businesses</h2>
        ${others.map((x, k) => { const go = main(x, 'biz-main-' + (k + 1)) + leave(x, 'biz-leave-' + (k + 1));
          return `<div class="set-line"><span>${escapeHTML(businessLabel(x))}${x.def ? ' <span class="muted">Your main business</span>' : ''}</span><span>${escapeHTML(BUSINESS_ROLE_WORDS[x.role])}</span></div>${go ? `<div class="set-btns">${go}</div>` : ''}`; }).join('')}
      </section>` : '');
}
// The Business page beside Settings' groups: the links that name it land here.
function renderBusinessDetails() {
  const st = _biz(), b = _bizOrg(officeOrg());
  const status = st.reading ? 'Checking…' : st.error === 'offline' ? `No signal — showing what this device last knew.` : st.error ? `Couldn’t check just now — showing what this device last knew.` : '';
  return `
    <div class="screen" id="cloud-business-page">
      ${renderSettingsSubHeader('Business', undefined, pageAgainHTML('biz-refresh', st.reading))}
      ${status ? `<p class="muted cloud-msg" id="biz-status" role="status">${escapeHTML(status)}</p>` : ''}
      ${businessMyInvitesHTML()}${businessDetailsHTML(b)}
    </div>`;
}

function businessMyInvitesHTML() {
  return businessMyInvites().map((v, i) => `
      <div class="info-card biz-invite" id="biz-invite-${i}">
        <h3 id="biz-invite-title-${i}">${escapeHTML(_bizInviteOrgLabel(v))} has invited you</h3>
        <p class="muted" id="biz-invite-role-${i}">To join as ${escapeHTML(BUSINESS_ROLE_WORDS[v.role])}${v.by ? ' · from ' + escapeHTML(v.by) : ''}${_bizUntil(v.until) ? ' · until ' + escapeHTML(_bizUntil(v.until)) : ''}</p>
        <div style="display:flex;gap:8px;margin-top:8px">
          <button class="btn-primary" id="biz-join-${i}" data-action="biz-join" data-arg="${escapeHTML(v.id)}" style="flex:1">Join</button>
          <button class="btn-secondary" id="biz-decline-${i}" data-action="biz-decline" data-arg="${escapeHTML(v.id)}" style="flex:1">Decline</button>
        </div>
      </div>`).join('');
}

// One business's people and invites (6A), inside its card.
function businessPeopleHTML(b, i) {
  const team = businessTeam();
  const people = team.people.filter(p => p.org === b.id);
  const invites = team.invites.filter(v => v.org === b.id && v.st !== 'joined');   // V207
  const invite = businessMayInvite(b);
  if (!people.length && !invite) return '';
  const rows = people.map((p, k) => {
    const nm = p.name || (p.you ? 'You — add your name' : 'No name yet');
    const btn = p.you
      ? `<button class="link-btn" id="biz-myname-${i}" data-action="biz-myname" data-arg="${escapeHTML(b.id)}">${p.name ? 'Change your name' : 'Add your name'}</button>`
      : (b.role === 'owner' && p.role !== 'owner'
        ? `<button class="link-btn" id="biz-role-${i}-${k}" data-action="biz-role" data-arg="${escapeHTML(b.id + ':' + p.user)}">Change role</button>` : '')
        // V163 (1A): whoever may invite their role may remove them.
        + (typeof businessMayRemove === 'function' && businessMayRemove(b, p)
          ? ` <button class="link-btn" id="biz-remove-${i}-${k}" data-action="biz-remove" data-arg="${escapeHTML(b.id + ':' + p.user)}">Remove</button>` : '');
    return `
          <li class="biz-person" id="biz-person-${i}-${k}">
            <span class="biz-person-name">${escapeHTML(nm)}${p.you && p.name ? ' (you)' : ''}</span>
            <span class="muted"> · ${escapeHTML(BUSINESS_ROLE_WORDS[p.role])}</span>
            ${p.email ? `<div class="muted biz-person-email">${escapeHTML(p.email)}</div>` : ''}
            ${btn}
          </li>`;
  }).join('');
  const inv = invites.map((v, k) => {
    const when = v.st === 'waiting' ? (_bizUntil(v.until) ? ' until ' + _bizUntil(v.until) : '') : (_bizUntil(v.at) ? ' · ' + _bizUntil(v.at) : '');
    const acts = v.st === 'waiting' && v.cancel ? `
            <button class="link-btn" id="biz-inv-share-${i}-${k}" data-action="biz-invite-share" data-arg="${escapeHTML(v.id)}">Share</button>
            <button class="link-btn" id="biz-inv-cancel-${i}-${k}" data-action="biz-invite-cancel" data-arg="${escapeHTML(v.id)}">Cancel invite</button>` : '';
    return `
          <li class="biz-person" id="biz-inv-${i}-${k}">
            <span class="biz-person-name">${escapeHTML(v.name)}</span><span class="muted"> · ${escapeHTML(BUSINESS_ROLE_WORDS[v.role])}</span>
            <div class="muted biz-person-email">${escapeHTML(v.email)} · ${escapeHTML(BUSINESS_INVITE_WORDS[v.st] + when)}</div>
            ${acts}
          </li>`;
  }).join('');
  return `
        <h4 class="biz-sub" id="biz-people-head-${i}">People</h4>
        ${rows ? `<ul class="biz-people" id="biz-people-${i}">${rows}</ul>` : ''}
        ${inv ? `<h4 class="biz-sub" id="biz-invites-head-${i}">Invites</h4><ul class="biz-people" id="biz-invites-${i}">${inv}</ul>` : ''}
        ${invite ? `<button class="backup-action-btn" id="biz-invite-${i}" data-action="biz-invite" data-arg="${escapeHTML(b.id)}" style="margin-top:8px">Invite someone</button>` : ''}`;
}

// ============================================================================
// V156 — devices that hold up invites (Teams v1)
// ============================================================================
// Locked 11 Nov (Peter, "defaults"; found running v155-invites.sql: his own
// second device, last used 6 Nov on V150 and still signed in, blocked every
// invite): 1A only devices STILL SIGNED IN count (the database's own list,
// supabase/v156-devices.sql _signed_in_devices) · 2A a refused invite or Join
// names the devices holding it up — your own with Sign it out, a teammate's
// named only · 3A Account → Your devices: every device signed in, Sign it out.
// Signing out only ever on a tap, never the device you're using (that's the
// Account page's own Sign out). Nothing stored on the phone: memory only, read
// on every open of Your devices and at each refusal.
//
// ⚠ Your devices reads with cloudClient(), NOT _bizClient(): it is account-level
// like signing in, so a phone below the minimum version can still sign an old
// device out (R61: sign-in, the plan and paying still work below the minimum).

const BUSINESS_DEVICE_KINDS = {   // supabase/v156-devices.sql _device_kind — same words
  iPhone: 'iPhone', iPad: 'iPad', 'Android phone': 'Android phone', Mac: 'Mac',
  'Windows computer': 'Windows computer', Computer: 'computer', Device: 'device',
};
const _BIZ_VERSION_RE = /^V\d{1,6}(\.\d{1,3})?$/;

let _bizDev = { u: '', list: [], reading: false, error: '' };

// At the start of a line: "Computer", "Device" — but "iPhone", "iPad" as they are.
function _bizKindHead(kind) { return /^(computer|device)$/.test(kind) ? kind.charAt(0).toUpperCase() + kind.slice(1) : kind; }

function _bizDevClient() { return cloudClient(); }

// Rows from my_devices / business_devices_behind → one shape. A bad row is dropped.
function businessDevicesFromRows(rows) {
  const out = [];
  for (const r of (Array.isArray(rows) ? rows : [])) {
    if (!r || typeof r !== 'object') continue;
    const sid = businessValidId(r.session_id) ? r.session_id : '';
    out.push({
      session: sid,
      kind: Object.prototype.hasOwnProperty.call(BUSINESS_DEVICE_KINDS, r.kind) ? r.kind : 'Device',
      version: typeof r.app_version === 'string' && _BIZ_VERSION_RE.test(r.app_version) ? r.app_version : '',
      used: _bizStr(r.last_used, 40),
      reported: r.reported === true,
      behind: r.behind === true,
      here: r.this_device === true,
      you: r.is_you !== false,           // my_devices has no is_you: all mine
      who: _bizStr(r.name, 254),
    });
  }
  return out;
}

function businessDevices() {
  const uid = _bizUid();
  return uid && _bizDev.u === uid ? _bizDev.list : [];
}

// "iPhone · V150 · last used 6 Nov" — the device in words. who: '' (mine, no
// owner words), 'your' or a teammate's name.
function businessDeviceWords(d, who) {
  const kind = BUSINESS_DEVICE_KINDS[d.kind] || 'device';
  const head = who === 'your' ? `Your ${kind}` : who ? `${who}’s ${kind}` : _bizKindHead(kind);
  const ver = d.reported ? (d.version || 'an older PATGo') : 'signed in, never synced';
  const day = _bizUntil(d.used);
  return `${head} · ${ver}${day ? ' · last used ' + day : ''}`;
}

// ---- Your devices (3A) ----------------------------------------------------------
function businessDevicesRefresh() {
  const uid = _bizUid();
  if (!uid || _bizDev.reading) return Promise.resolve(false);
  if (_bizDev.u !== uid) _bizDev = { u: uid, list: [], reading: false, error: '' };
  if (_bizOffline()) { _bizDev.error = 'offline'; _bizDevRepaint(); return Promise.resolve(false); }
  _bizDev.reading = true; _bizDev.error = '';
  _bizDevRepaint();
  return _bizDevClient()
    .then((c) => c.rpc('my_devices'))
    .then((res) => {
      if (!res || res.error || !Array.isArray(res.data)) throw (res && res.error) || new Error('no answer');
      if (_bizUid() === uid) _bizDev.list = businessDevicesFromRows(res.data);
      return true;
    })
    .catch(() => { _bizDev.error = 'read'; return false; })
    .then((ok) => { _bizDev.reading = false; _bizDevRepaint(); return ok; });
}

function _bizDevRepaint() {
  if (state.view !== 'cloudDevices' && !(state.view === 'cloudAccount' && _syncSafeToRepaint())) return;   // V224: the account page says how many
  try { if (document.querySelector('body > .bulk-sheet, body > .modal-backdrop')) return; } catch (e) { /* no DOM */ }
  render();
}

// Sign it out (2A, 3A): asked first; never this device (the button isn't there,
// and the database refuses it anyway — patgo_this_device).
function businessDeviceSignOut(sessionId) {
  const d = businessDevices().find(x => x.session === sessionId) || _bizHeldMine.find(x => x.session === sessionId);
  if (!d || d.here || !businessValidId(sessionId)) return false;
  const kind = BUSINESS_DEVICE_KINDS[d.kind] || 'device';
  openConfirmSheet({
    title: `Sign out this ${kind}?`,
    message: `${businessDeviceWords(d, 'your')}. It’s signed out within the hour, and asks you to sign in next time it’s used. `
      + 'Everything on it stays on it — any jobs it hasn’t sent wait there until you sign in on it again.',
    confirmLabel: 'Sign it out', cancelLabel: 'Keep it',
    onConfirm: () => { businessDeviceSignOutGo(sessionId); },
  });
  return true;
}

function businessDeviceSignOutGo(sessionId) {
  if (_bizOffline()) { showToast('You need a signal to sign a device out.'); return Promise.resolve(false); }
  if (!_bizUid()) { showToast('Sign in first.'); return Promise.resolve(false); }
  return _bizDevClient()
    .then((c) => c.rpc('sign_out_device', { s: sessionId }))
    .then((res) => {
      if (!res || res.error) throw (res && res.error) || new Error('no answer');
      _bizHeldMine = _bizHeldMine.filter(x => x.session !== sessionId);
      showToast(res.data === false ? 'That device was already signed out' : 'Signed out — it no longer holds anything up');
      return true;
    })
    .catch((e) => {
      const t = [e && e.message, e && e.details].map(x => String(x || '')).join(' ');
      openInfoSheet({ title: 'Not done', message: /patgo_this_device/.test(t)
        ? 'That’s the device you’re using — sign out from Account & Sync instead.'
        : 'That didn’t go through — try again with a signal.' });
      return false;
    })
    .then((ok) => { if (state.view === 'cloudDevices') businessDevicesRefresh(); return ok; });
}

function renderCloudDevices() {
  const signedIn = !!(state.cloud && state.cloud.status === 'signed-in');
  let body;
  if (!signedIn) {
    body = `
      <div class="info-card">
        <p class="muted">Sign in to see your devices.</p>
        <button class="backup-action-btn" id="dev-account" data-action="settings-page" data-arg="cloudAccount" style="margin-top:8px">Account &amp; Sync</button>
      </div>`;
  } else {
    const list = businessDevices();
    const status = _bizDev.reading ? 'Checking your devices…'
      : _bizDev.error === 'offline' ? 'No signal — connect to see your devices.'
      : _bizDev.error ? 'Couldn’t check just now — try again with a signal.' : '';
    const rows = list.map((d, i) => {
      const kind = BUSINESS_DEVICE_KINDS[d.kind] || 'device';
      const name = d.here ? `This ${kind} (the one you’re using)` : _bizKindHead(kind);
      const ver = d.reported ? (d.version ? `PATGo ${d.version}` : 'PATGo') : 'Signed in, never synced';
      const day = _bizUntil(d.used);
      const old = d.behind ? `<div class="dev-old" id="dev-old-${i}">${d.reported
        ? 'An older PATGo — holds up invites until it updates or is signed out.'
        : 'Hasn’t synced since it signed in — holds up invites until it does or is signed out.'}</div>` : '';
      const btn = d.here ? '' : `<button class="link-btn" id="dev-signout-${i}" data-action="dev-signout" data-arg="${escapeHTML(d.session)}">Sign it out</button>`;
      return `
          <li class="dev-row" id="dev-row-${i}">
            <div class="dev-name" id="dev-name-${i}">${escapeHTML(name)}</div>
            <div class="muted" id="dev-detail-${i}">${escapeHTML(ver)}${day ? ' · last used ' + escapeHTML(day) : ''}</div>
            ${old}
            ${btn}
          </li>`;
    }).join('');
    body = `
      ${status ? `<p class="muted cloud-msg" id="dev-status" role="status">${escapeHTML(status)}</p>` : ''}
      ${rows ? `<div class="info-card"><ul class="dev-list" id="dev-list">${rows}</ul></div>` : ''}`;
  }
  return `
    <div class="screen" id="cloud-devices-page">
      ${pageTopHTML({ title: 'Your Devices', back: 'settings-page', backArg: 'cloudAccount', backId: 'dev-back', right: pageAgainHTML('dev-refresh', _bizDev.reading) })}
      <div class="info-card">
        <p class="muted" id="dev-intro">Every phone, tablet or computer signed in to your PATGo account. Sign out one you don’t use any more — an old one left signed in can hold up inviting people to a business.</p>
      </div>
      ${body}
    </div>
  `;
}

// ---- the refusal, naming the devices (2A) --------------------------------------
// _bizCall hands a phones-behind refusal here. orgId: the business an invite was
// for ('' = Join: my own devices). If the list can't be read, the V155 words.
let _bizHeldMine = [];   // my devices named on the open refusal sheet (Sign it out)

function _bizHeldUp(err) {
  const t = [err && err.message, err && err.hint, err && err.details].map(x => String(x || '')).join(' ');
  return /patgo_(your_)?phones_behind/.test(t);
}

function businessHeldUp(err, orgId) {
  const plain = () => openInfoSheet({ title: 'Not done', message: businessTeamError(err) });
  const read = orgId
    ? _bizClient().then((c) => c.rpc('business_devices_behind', { o: orgId }))
    : _bizDevClient().then((c) => c.rpc('my_devices'));
  return read
    .then((res) => {
      if (!res || res.error || !Array.isArray(res.data)) throw new Error('no list');
      const list = businessDevicesFromRows(res.data).filter(d => orgId ? true : d.behind);
      if (!list.length) { plain(); return false; }
      _bizHeldMine = list.filter(d => d.you && d.session && !d.here);
      const mineCount = list.filter(d => d.you).length;
      const theirs = list.length - mineCount;
      const message = orgId
        ? `Not sent yet: ${list.length === 1 ? 'a device' : list.length + ' devices'} in this business ${list.length === 1 ? 'has' : 'have'} an older PATGo signed in. `
          + (mineCount ? 'Open PATGo on yours with a signal so it updates, or sign it out if you don’t use it any more. ' : '')
          + (theirs ? 'Ask the others to open PATGo with a signal, or sign out a device they don’t use (Account & Sync → Your devices). ' : '')
          + 'Then try again.'
        : `Not joined yet: ${list.length === 1 ? 'a device' : list.length + ' devices'} signed in to your account ${list.length === 1 ? 'has' : 'have'} an older PATGo, or ${list.length === 1 ? 'hasn’t' : 'haven’t'} synced since signing in. `
          + 'Open PATGo on it with a signal so it updates, or sign it out if you don’t use it any more. Then tap Join again.';
      openChoiceSheet({
        title: 'Not done',
        message,
        lines: list.map(d => businessDeviceWords(d, d.you ? 'your' : (d.who || 'A teammate'))),
        choices: _bizHeldMine.slice(0, 4).map((d) => ({
          label: `Sign out your ${BUSINESS_DEVICE_KINDS[d.kind] || 'device'} (${d.reported ? (d.version || 'older') : 'never synced'})`,
          style: 'secondary',
          onPick: () => businessDeviceSignOut(d.session),
        })),
        cancelLabel: 'Close',
      });
      return true;
    })
    .catch(() => { plain(); return false; });
}

// ============================================================================
// V157 — the Approve / Refuse screen (Teams v1)
// ============================================================================
// Locked 11 Nov (Peter, R67 — 1A 2A 3A 4A 5A, the defaults):
//   1A the Business page: each business card where I'm Owner / Team leader /
//      Office has "Waiting for your approval"; the Jobs list says how many wait,
//      with See. Read on every start / return with the businesses (businessRead).
//   2A each request: who asked, the job (site / name), items, from → to, the day
//      asked; Approve / Refuse. No look inside the job (a later Teams release).
//   3A Refuse: asked first, no reason.
//   4A the asker: Job settings names who decided (businessMoveLine), and the
//      Jobs list says once that a waiting request was decided (tell, OK).
//   5A nothing expires.
// Claude's calls: every approver sees the same list and the first decision wins
// — a later tap hears how it ended and who (supabase/v157-approvals.sql gives it
// in the error's detail) and the list is read again; never your own request
// (the database lists none and refuses it); approval answered 'dropped' → "the
// job was finished first"; deciding needs a signal and goes through _bizClient
// (the V151 / V153 minimum-version gate), like every other cloud action.
// Memory only (_bizWait): the list is the cloud's, read again each start.

let _bizWait = { u: '', list: [] };

// Rows from business_waiting_moves → the phone's shape; bad values made safe.
function businessWaitingFromRows(uid, rows) {
  const list = [];
  for (const r of (Array.isArray(rows) ? rows : [])) {
    if (!r || !businessValidId(r.id) || !businessValidId(r.business_id) || !businessValidId(r.to_org)) continue;
    const items = Number(r.items);
    list.push({ id: r.id, org: r.business_id, to: r.to_org,
      fromName: _bizStr(r.from_name, 80), toName: _bizStr(r.to_name, 80),
      who: _bizStr(r.asker, 60), job: _bizStr(r.job, 120),
      items: Number.isInteger(items) && items >= 0 && items < 100000 ? items : 0,
      at: _bizStr(r.requested_at, 40) });
  }
  _bizWait = { u: uid, list };
  return _bizWait;
}

function businessWaiting() {
  const uid = _bizUid();
  return uid && _bizWait.u === uid ? _bizWait.list : [];
}

// A failed read keeps what was known (a project without the V157 SQL: nothing).
function businessWaitingRead(c, uid) {
  return Promise.resolve()
    .then(() => c.rpc('business_waiting_moves'))
    .then((res) => {
      if (!res || res.error || !Array.isArray(res.data)) throw (res && res.error) || new Error('no answer');
      const was = businessWaiting().map(w => w.id).join(',');
      businessWaitingFromRows(uid, res.data);
      if (businessWaiting().map(w => w.id).join(',') !== was) { _bizJobsRepaint(); _bizRepaint(); }
      return true;
    });
}

function _bizWaitDay(iso) { const ms = Date.parse(String(iso || '').replace(/(\.\d{3})\d+/, '$1')); return isFinite(ms) ? _bizDay(ms) : ''; }
function _bizWaitJob(w) { return w.job ? `“${w.job}”` : 'a job'; }

// What a request says (2A): "Dave Smith wants to move “Tesco – Lincoln” to Smith Electrical".
function businessWaitingWords(w) {
  return `${w.who || 'Someone'} wants to move ${_bizWaitJob(w)} to ${_bizNameFor(w.to, w.toName)}`;
}
function businessWaitingDetail(w) {
  const day = _bizWaitDay(w.at);
  return `${w.items === 1 ? '1 item' : w.items + ' items'}${day ? ' · asked ' + day : ''}`;
}

// The section inside a business's card (1A) — approvers only, and only when waiting.
function businessWaitingHTML(b, i) {
  if (!b || !/^(owner|team_leader|office)$/.test(b.role)) return '';
  const list = businessWaiting().filter(w => w.org === b.id);
  const dels = (typeof businessDelWaitingRowsHTML === 'function') ? businessDelWaitingRowsHTML(b, i) : '';   // V173 (1A)
  if (!list.length && !dels) return '';
  return `
        <div class="biz-wait" id="biz-wait-${i}">
          <h4 class="biz-wait-title" id="biz-wait-title-${i}">Waiting for your approval</h4>
          ${list.map((w, k) => `
          <div class="biz-wait-row" id="biz-wait-${i}-${k}">
            <p class="biz-wait-words" id="biz-wait-words-${i}-${k}">${escapeHTML(businessWaitingWords(w))}</p>
            <p class="muted biz-wait-detail" id="biz-wait-detail-${i}-${k}">${escapeHTML(businessWaitingDetail(w))}</p>
            <div style="display:flex;gap:8px;margin-top:6px">
              <button class="btn-primary" id="biz-approve-${i}-${k}" data-action="biz-approve" data-arg="${escapeHTML(w.id)}" style="flex:1">Approve</button>
              <button class="btn-secondary" id="biz-refuse-${i}-${k}" data-action="biz-refuse" data-arg="${escapeHTML(w.id)}" style="flex:1">Refuse</button>
            </div>
          </div>`).join('')}${dels}
        </div>`;
}

// The Jobs list line for an approver (1A). V173: delete requests counted too.
function businessWaitingBannerHTML() {
  const m = businessWaiting().length;
  const d = (typeof businessDelDecide === 'function') ? businessDelDecide().length : 0;
  const n = m + d;
  if (!n) return '';
  const text = !d ? (n === 1 ? 'A job move is waiting for your approval.' : `${n} job moves are waiting for your approval.`)
    : !m ? (n === 1 ? 'A request to delete a job is waiting for your approval.' : `${n} requests to delete jobs are waiting for your approval.`)
    : `${n} requests are waiting for your approval.`;
  return `
    <div class="backup-banner plan-banner" id="wait-banner" role="status">
      <div class="backup-banner-body">
        <div class="backup-banner-text" id="wait-banner-text">${escapeHTML(text)}</div>
        <div class="backup-banner-actions">
          <button class="backup-banner-action primary" id="wait-banner-open" ${typeof peopleChoices === 'function' && peopleChoices().length ? `data-action="people-open" data-arg="${escapeHTML(businessWaitingOrg())}"` : 'data-action="settings-page" data-arg="cloudBusiness"'}>See</button>
        </div>
      </div>
    </div>
  `;
}
// V198: the business the first of them is in, for the People page to open on.
function businessWaitingOrg() {
  const w = businessWaiting()[0] || ((typeof businessDelDecide === 'function') ? businessDelDecide()[0] : null);
  return w ? w.org : '';
}

// Approve / Refuse: asked first (3A for Refuse; Approve too — a job leaves the business).
function businessDecideStart(id, approve) {
  const w = businessWaiting().find(x => x.id === id);
  if (!w || !businessValidId(id)) return false;
  const from = _bizNameFor(w.org, w.fromName), to = _bizNameFor(w.to, w.toName);
  const who = w.who || 'The person who asked';
  openConfirmSheet(approve ? {
    title: 'Approve this move?',
    message: `${_bizWaitJob(w).replace(/^a /, 'A ')} moves from ${from} to ${to}, with its photos. ${who} carries on with it there.`,
    confirmLabel: 'Approve', cancelLabel: 'Not now', danger: false,
    onConfirm: () => { businessDecideGo(id, true); },
  } : {
    title: 'Refuse this move?',
    message: `${_bizWaitJob(w).replace(/^a /, 'A ')} stays in ${from}. ${who} sees that it was refused.`,
    confirmLabel: 'Refuse', cancelLabel: 'Not now',
    onConfirm: () => { businessDecideGo(id, false); },
  });
  return true;
}

function businessDecideGo(id, approve) {
  const w = businessWaiting().find(x => x.id === id) || null;
  return _bizCall('decide_job_move', { move: id, approve: !!approve }, 'You need a signal to decide a move.')
    .then((out) => {
      if (out === 'moved') showToast(`Approved — the job has moved to ${w ? _bizNameFor(w.to, w.toName) : 'the other business'}`);
      else if (out === 'refused') showToast('Refused — the job stays where it is');
      else if (out === 'dropped') openInfoSheet({ title: 'Not moved', message: 'The job was finished first, so it stays put. Nothing more to do.' });
      return out;
    })
    .then((out) => businessWaitingRefresh().then(() => out, () => out));
}

// The list read again (after a decision, or a refusal that it was already decided).
function businessWaitingRefresh() {
  const uid = _bizUid();
  if (!uid || _bizOffline()) return Promise.resolve(false);
  return _bizClient()
    .then((c) => businessWaitingRead(c, uid))
    .catch(() => false)
    .then((ok) => { _bizRepaint(); return ok; });
}

// A second approver (Claude's call): "Already refused by Sarah" — the detail is
// 'status|name|you' (supabase/v157-approvals.sql); two at once: no detail.
function businessStaleWords(err) {
  const d = String((err && err.details) || '').split('|');
  const st = d[0], name = (d[1] || '').trim(), you = d[2] === 'you';
  const by = you ? ' by you' : (name ? ` by ${name}` : '');
  if (st === 'moved') return `Already approved${by} — the job has moved.`;
  if (st === 'refused') return `Already refused${by}.`;
  if (st === 'cancelled') return `${name || 'The person who asked'} took the request back.`;
  if (st === 'dropped') return 'The job was finished first, so it stays put.';
  return 'Someone has already decided this one.';
}

// The asker's line, once (4A): a waiting request of mine was decided.
function businessDecidedBannerHTML() {
  const uid = _bizUid();
  const rec = businessMovesLoad();
  if (!uid || rec.u !== uid) return '';
  const list = rec.list.filter(m => m.tell);
  if (!list.length) return '';
  let text;
  if (list.length === 1) {
    const m = list[0];
    const s = (state.sessions || []).find(x => x && String(x.id) === m.job);
    const title = s ? String(s.site || s.name || '').trim() : '';
    const what = title ? `Your move of “${title}”` : 'Your job move';
    text = m.st === 'moved'
      ? `${what} to ${_bizNameFor(m.to, m.toName)} was approved${m.by ? ' by ' + m.by : ''}.`
      : `${what} to ${_bizNameFor(m.to, m.toName)} was refused${m.by ? ' by ' + m.by : ''} — it stays in ${_bizNameFor(m.from, m.fromName)}.`;
  } else {
    text = `${list.length} of your job moves have been decided — Job settings on each job says how.`;
  }
  return `
    <div class="backup-banner plan-banner" id="decided-banner" role="status">
      <div class="backup-banner-body">
        <div class="backup-banner-text" id="decided-banner-text">${escapeHTML(text)}</div>
        <div class="backup-banner-actions">
          <button class="backup-banner-action primary" id="decided-banner-ok" data-action="biz-told">OK</button>
        </div>
      </div>
    </div>
  `;
}

function businessMovesTold() {
  const rec = businessMovesLoad();
  let any = false;
  for (const m of rec.list) if (m.tell) { m.tell = false; any = true; }
  if (any) businessMovesSave(rec);
  render();
  return any;
}

// ============================================================================
// V163 — leaving and removing a member (R5; locked 13 Nov: 1A 2A 3B 4C 5B 6A)
// ============================================================================
// 1A who removes whom = who may invite whom (BUSINESS_OFFER / the SQL's
// _may_offer) · 2A anyone but the Owner may leave · 3B the leaver's phone takes
// off the business's jobs the cloud holds in full (the shield), keeps unsent
// ones read-only · 4C the remover sees the person's devices and when each was
// last used — warned, never blocked · 5B the leaver is told on a sheet · 6A the
// last delivery: their phone sends its own unsent jobs and photos for that
// business first, then tells the cloud it's finished (7 days at most); "Cut off
// now" skips it. The database: supabase/v163-leaving.sql.
//
// DEPARTED_KEY {u, list:[{id, name, kind, by, at, until, deliver, phase, jobs,
// removed, kept, told}]} — the businesses this phone's account has left. phase:
// 'deliver' (sending its last work) → 'settle' (to be cleared) → 'done'. jobs:
// the job ids that were the business's — the cloud's own list (my_departures)
// plus this phone's (businessId, or the main business before it changed).
// ⚠ sync.js leaves a job out of _syncSessions while it's held (businessDepartedHeldIds:
// every phase but an open delivery) — the cloud refuses it, and one refused row
// fails its whole batch. Its deletes are never sent (businessDepartedAnyIds).

const BUSINESS_DELIVER_DAYS = 7;   // supabase/v163-leaving.sql: the last delivery's limit — said in the words
const _BIZ_DEP_PHASES = ['deliver', 'settle', 'done'];
let _bizDepMemo = null;            // held first (a full phone still knows), then stored
let _bizDepOwed = true;            // a start owes a read; so does a refusal by the row rules

function _bizDepNorm(raw) {
  const out = { u: '', list: [] };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  out.u = typeof raw.u === 'string' ? raw.u : '';
  const seen = new Set();
  for (const d of (Array.isArray(raw.list) ? raw.list : [])) {
    if (!d || !businessValidId(d.id) || seen.has(d.id)) continue;
    seen.add(d.id);
    const jobs = Array.from(new Set((Array.isArray(d.jobs) ? d.jobs : []).map(String)
      .filter(j => typeof safeId !== 'function' || safeId(j))));
    out.list.push({
      id: d.id,
      name: _bizStr(d.name, 80),
      kind: d.kind === 'left' ? 'left' : 'removed',
      by: _bizStr(d.by, 60),
      at: _bizStr(d.at, 40),
      until: _bizStr(d.until, 40),
      deliver: d.deliver === true,
      phase: _BIZ_DEP_PHASES.indexOf(d.phase) !== -1 ? d.phase : 'settle',
      jobs,
      removed: Number.isInteger(d.removed) && d.removed > 0 ? d.removed : 0,
      kept: Number.isInteger(d.kept) && d.kept > 0 ? d.kept : 0,
      told: d.told === true,
    });
  }
  return out;
}

function businessDeparturesLoad() {
  if (_bizDepMemo) return _bizDepMemo;
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(DEPARTED_KEY) || 'null'); } catch (e) { raw = null; }
  _bizDepMemo = _bizDepNorm(raw);
  return _bizDepMemo;
}

function businessDeparturesSave(rec) {
  _bizDepMemo = _bizDepNorm(rec);
  try {
    if (_bizDepMemo.list.length) localStorage.setItem(DEPARTED_KEY, JSON.stringify(_bizDepMemo));
    else localStorage.removeItem(DEPARTED_KEY);
    return true;
  } catch (e) { return false; }   // a full phone: held in memory; the cloud says it again next start
}

function businessDepartures() { return businessDeparturesLoad().list; }

// The delivery's own limit, by this phone's clock — past it the cloud refuses.
function _bizDepExpired(d) {
  const ms = Date.parse(String(d && d.until || '').replace(/(\.\d{3})\d+/, '$1'));
  return !isFinite(ms) || ms <= Date.now();
}

// sync.js: never sent — every job of a business left, but during an open delivery.
function businessDepartedHeldIds() {
  const out = new Set();
  for (const d of businessDepartures()) {
    if (d.phase === 'deliver' && !_bizDepExpired(d)) continue;
    for (const j of d.jobs) out.add(j);
  }
  return out;
}

// sync.js: no delete is ever sent for these (a leaver delivers, never wipes).
function businessDepartedAnyIds() {
  const out = new Set();
  for (const d of businessDepartures()) for (const j of d.jobs) out.add(j);
  return out;
}

// The departure a job belongs to, or null — the job is then read-only here.
function businessJobLeft(sess) {
  if (!sess || sess.id == null) return null;
  const id = String(sess.id);
  return businessDepartures().find(d => d.jobs.indexOf(id) !== -1) || null;
}

function businessDepartedName(d) { return (d && d.name) ? d.name : 'that business'; }

function businessDeparturesOwe() { _bizDepOwed = true; }

// Rows from my_departures → the stored record. `def` is the main business as
// this phone knew it BEFORE the list is read again: a job with no businessId was
// the main one's, so if that's the business left, those jobs were its.
function businessDeparturesFromRows(uid, rows) {
  if (!uid || !Array.isArray(rows)) return null;
  const rec = businessDeparturesLoad();
  const prev = rec.u === uid ? rec.list : [];
  const def = businessDefault();
  const flag = (typeof DEMO_SESSION_FLAG !== 'undefined') ? DEMO_SESSION_FLAG : 'isExample';
  const out = [];
  let stamped = 0;
  for (const r of rows) {
    if (!r || !businessValidId(r.business_id)) continue;
    const id = r.business_id;
    const was = prev.find(d => d.id === id) || null;
    const jobs = new Set(was ? was.jobs : []);
    for (const j of (Array.isArray(r.jobs) ? r.jobs : [])) jobs.add(String(j));
    if (!was) {
      for (const s of (state.sessions || [])) {
        if (!s || s.id == null || s[flag]) continue;
        const b = businessValidId(s.businessId) ? s.businessId : '';
        if (b === id || (!b && def && def.id === id)) jobs.add(String(s.id));
      }
    }
    // A job the cloud never had now names the business it was made for, so its
    // last delivery lands there, never in the leaver's own. One the cloud has is
    // left as it is: the cloud knows its business, and changing it here would
    // change its fingerprint and lose its shield (3B).
    const inCloud = new Set((Array.isArray(r.jobs) ? r.jobs : []).map(String));
    for (const s of (state.sessions || [])) {
      if (s && s.id != null && !s[flag] && jobs.has(String(s.id)) && !inCloud.has(String(s.id)) && s.businessId !== id) { s.businessId = id; stamped++; }
    }
    const deliver = r.deliver === true;
    out.push({
      id, name: _bizStr(r.business_name, 80), kind: r.kind === 'left' ? 'left' : 'removed', by: _bizStr(r.by_name, 60),
      at: _bizStr(r.at, 40), until: _bizStr(r.deliver_until, 40), deliver, jobs: Array.from(jobs),
      phase: (was && was.phase === 'done') ? 'done' : (deliver ? 'deliver' : 'settle'),
      removed: was ? was.removed : 0, kept: was ? was.kept : 0, told: was ? was.told : false,
    });
  }
  // A business that isn't in the answer any more: invited back. Its jobs are
  // this account's to change and send again (a kept one stays locked until unlocked).
  businessDeparturesSave({ u: uid, list: out });
  if (stamped && typeof save === 'function') save();
  return out;
}

function businessDeparturesRead(c, uid) {
  return Promise.resolve()
    .then(() => c.rpc('my_departures'))
    .then((res) => {
      if (!res || res.error) throw (res && res.error) || new Error('no answer');
      const out = businessDeparturesFromRows(uid, res.data);
      if (out) _bizDepOwed = false;
      _bizJobsRepaint();
      return !!out;
    });
}

// sync.js, BEFORE anything is read or sent: on every start and return to the
// front (owed), after a refusal by the row rules (owed), while a departure is
// still being settled, and otherwise with the business list (BUSINESS_READ_MS).
// Never rejects; a project without the V163 SQL simply has none.
function businessDeparturesMaybeRead(c, uid) {
  if (!uid) return Promise.resolve(false);
  const rec = businessDeparturesLoad();
  const open = rec.u === uid && rec.list.some(d => d.phase !== 'done');
  if (!_bizDepOwed && !open && !businessReadDue(businessLoad(), uid, Date.now())) return Promise.resolve(false);
  return businessDeparturesRead(c, uid).catch((e) => {
    console.error('Business: departures not read this time (non-fatal).', e);
    return false;
  });
}

// 3B: take off the jobs the cloud holds in full; keep the rest here, read-only
// (locked — kept off the cloud, so the lock never goes up). `safety` is
// sync.js's shield judged over just these jobs.
function _bizDepSettle(d, safety) {
  const here = (state.sessions || []).filter(s => s && d.jobs.indexOf(String(s.id)) !== -1);
  const safe = here.filter(s => { const r = safety && safety.map.get(String(s.id)); return !!(r && r.safe); }).map(s => s.id);
  const n = (safe.length && typeof removeJobsFromPhone === 'function') ? removeJobsFromPhone(safe) : 0;
  const kept = (state.sessions || []).filter(s => s && d.jobs.indexOf(String(s.id)) !== -1);
  const now = new Date().toISOString();
  for (const s of kept) {
    if (!s.locked) { s.locked = true; s.lockedAt = now; if (typeof testerFreeze === 'function') testerFreeze(s, now); if (typeof _invalidateSessionEncoding === 'function') _invalidateSessionEncoding(s); }
  }
  d.phase = 'done'; d.removed = (d.removed || 0) + n; d.kept = kept.length; d.told = false;
  if (kept.length || n) save();
}

// sync.js, after a run's photos: a delivery with nothing left to send is
// finished (the cloud told), and every departure not yet settled is settled.
// An open delivery waits while any of its jobs could still go — unsent, photos
// to send, or not yet read back — until its 7 days are up. Never rejects.
function businessDeliveryFinish(c, uid) {
  const rec = businessDeparturesLoad();
  if (!uid || rec.u !== uid || !rec.list.some(d => d.phase !== 'done')) return Promise.resolve(false);
  if (!state.photoMetaReady || typeof syncJobsSafety !== 'function') return Promise.resolve(false);
  let chain = Promise.resolve();
  let changed = false;
  for (const d of rec.list) {
    if (d.phase === 'done') continue;
    const here = (state.sessions || []).filter(s => s && d.jobs.indexOf(String(s.id)) !== -1);
    const safety = syncJobsSafety(true, here);
    if (!safety) continue;
    if (d.phase === 'deliver') {
      const going = here.some((s) => {
        const r = safety.map.get(String(s.id));
        return r && !r.safe && r.why !== 'held' && (typeof jobIdsSafe !== 'function' || jobIdsSafe(s));
      });
      if (going && !_bizDepExpired(d)) continue;
      chain = chain.then(() => c.rpc('finish_delivery', { o: d.id }).then(() => {}, () => {}));   // best effort: the 7 days close it anyway
    }
    chain = chain.then(() => { _bizDepSettle(d, safety); changed = true; });
  }
  return chain.then(() => {
    if (!changed) return false;
    businessDeparturesSave(rec);
    _bizDepTellSoon();
    _bizJobsRepaint();
    return true;
  }).catch((e) => { console.error('Business: last delivery not finished this time (non-fatal).', e); return false; });
}

// ---- 5B: telling the person ---------------------------------------------------
function businessDepartedWords(d) {
  const nm = businessDepartedName(d);
  const head = d.kind === 'left' ? `You’ve left ${nm}.` : `You’ve been removed from ${nm}${d.by ? ' by ' + d.by : ''}.`;
  const jobs = (n) => `${n} ${n === 1 ? 'job' : 'jobs'}`;
  let body;
  if (!d.removed && !d.kept) body = ' None of its jobs were on this device.';
  else if (!d.kept) body = ` All your work for ${nm} was sent and has been taken off this device (${jobs(d.removed)}). It’s safe with the business.`;
  else {
    body = (d.removed ? ` ${jobs(d.removed)} ${d.removed === 1 ? 'was' : 'were'} safe in the cloud and ${d.removed === 1 ? 'has' : 'have'} been taken off this device.` : '') +
      ` ${jobs(d.kept)} couldn’t be sent to ${nm}, so ${d.kept === 1 ? 'it stays' : 'they stay'} on this device, read-only. You can still make a certificate or CSV from ${d.kept === 1 ? 'it' : 'them'}, or remove ${d.kept === 1 ? 'it' : 'them'} from this device.`;
  }
  return head + body + ' Your sign-in and your own business are unchanged.';
}

function _bizDepUntold() { return businessDepartures().filter(d => d.phase === 'done' && !d.told); }

function businessDepartedTold(id) {
  const rec = businessDeparturesLoad();
  let n = 0;
  for (const d of rec.list) if (d.phase === 'done' && !d.told && (!id || d.id === id)) { d.told = true; n++; }
  if (n) businessDeparturesSave(rec);
  return n;
}

function businessDepartedSee(id) {
  const d = _bizDepUntold().find(x => !id || x.id === id) || businessDepartures().find(x => x.id === id);
  if (!d) return false;
  openInfoSheet({
    title: d.kind === 'left' ? `Left ${businessDepartedName(d)}` : `Removed from ${businessDepartedName(d)}`,
    message: businessDepartedWords(d),
    onClose: () => { businessDepartedTold(d.id); try { render(); } catch (e) { /* next paint */ } },
  });
  return true;
}

// 5B: the sheet opens itself on the Jobs list at a calm moment (no sheet open,
// nothing being typed); otherwise the Jobs list line (below) waits with See.
function _bizDepTellSoon() {
  try {
    if (!_bizDepUntold().length || HOME_VIEWS.indexOf(state.view) === -1) return;
    if (typeof _syncSafeToRepaint === 'function' && !_syncSafeToRepaint()) return;
    businessDepartedSee('');
  } catch (e) { /* the line says it instead */ }
}

// The Jobs list: while delivering, and until told.
function businessDepartedBannerHTML() {
  const list = businessDepartures();
  const sending = list.find(d => d.phase === 'deliver' && !_bizDepExpired(d));
  const untold = list.find(d => d.phase === 'done' && !d.told);
  if (untold) {
    return `
      <div class="info-card biz-left-line" id="biz-left-line" role="status">
        <p>${escapeHTML(untold.kind === 'left' ? `You’ve left ${businessDepartedName(untold)}.` : `You’ve been removed from ${businessDepartedName(untold)}.`)}</p>
        <button class="backup-action-btn" id="biz-left-see" data-action="biz-left-see" data-arg="${escapeHTML(untold.id)}">See what happened</button>
      </div>`;
  }
  if (sending) {
    return `
      <div class="info-card biz-left-line" id="biz-left-sending" role="status">
        <p>${escapeHTML(`You’re no longer in ${businessDepartedName(sending)} — sending your last work for them…`)}</p>
      </div>`;
  }
  return '';
}

// Job settings: the line, and the reason Change… isn't offered.
function businessJobLeftLine(sess) {
  const d = businessJobLeft(sess);
  if (!d) return '';
  return `No longer in ${businessDepartedName(d)} — this job stays with the business. It can’t be changed on this device.`;
}

// ---- removing someone (1A, 4C, 6A) --------------------------------------------
function businessMayRemove(b, p) {
  return !!(b && p && !p.you && p.role !== 'owner' && (BUSINESS_OFFER[b.role] || []).indexOf(p.role) !== -1);
}

function _bizDevLine(d) {
  const kind = _bizKindHead(BUSINESS_DEVICE_KINDS[d.kind] || 'device');
  const v = _BIZ_VERSION_RE.test(String(d.app_version || '')) ? d.app_version : '';
  const ms = Date.parse(String(d.last_used || '').replace(/(\.\d{3})\d+/, '$1'));
  let when = 'not used yet';
  if (isFinite(ms)) {
    const t = new Date(ms);
    const p = (k) => String(k).padStart(2, '0');
    when = 'last used ' + _bizDay(ms) + ' ' + p(t.getHours()) + ':' + p(t.getMinutes());
  }
  return [kind, v, when].filter(Boolean).join(' · ');
}

function businessRemoveStart(arg) {
  const [orgId, user] = String(arg || '').split(':');
  const b = _bizOrg(orgId);
  const p = businessTeam().people.find(x => x.org === orgId && x.user === user);
  if (!businessMayRemove(b, p)) return false;
  const who = p.name || 'this person';
  const biz = businessLabel(b);
  _bizCall('member_devices', { o: orgId, u: user }, 'You need a signal to remove someone.').then((rows) => {
    if (rows === null) return;
    const devs = (Array.isArray(rows) ? rows : []).slice(0, 6).map(_bizDevLine);
    openChoiceSheet({
      title: `Remove ${who} from ${biz}?`,
      message: `${who} loses access to ${biz}’s jobs straight away. Their jobs stay with ${biz}; their sign-in and own business don’t change. ` +
        businessRemoveSeatLine(orgId, p.role) +
        (devs.length
          ? `Anything not yet sent from ${devs.length === 1 ? 'this device' : 'these devices'} won’t reach ${biz} unless their phone can send it — ask them to Sync first if you can:`
          : `They have no devices signed in, so nothing more can come from them.`),
      lines: devs,
      choices: [
        { label: `Remove — let their phone send what it’s still holding (up to ${BUSINESS_DELIVER_DAYS} days)`, style: 'primary',
          onPick: () => businessRemoveGo(orgId, user, true, who) },
        { label: 'Remove — cut off now', style: 'danger',
          onPick: () => businessRemoveGo(orgId, user, false, who) },
      ],
    });
  });
  return true;
}

// V169 (1A): removing a paid seat frees it — what's paid for and unused is credited.
function businessRemoveSeatLine(orgId, role) {
  if (!businessPaidRole(role)) return '';
  const s = businessSeatsFor(orgId);
  if (s && s.plan === 'comped') return '';
  return s && s.billed
    ? `It frees a paid seat (−${businessSeatPrice(s.every)}); the unused part is credited to your next bill. `
    : 'It frees a paid seat. ';
}

function businessRemoveGo(orgId, user, deliver, who) {
  return _bizCall('remove_member', { o: orgId, u: user, deliver: !!deliver }).then((x) => {
    if (x === null) return false;
    showToast(`${who || 'They'} removed`);
    businessAfterChange();
    return true;
  });
}

// ---- leaving (2A) ---------------------------------------------------------------
function businessLeaveStart(orgId) {
  const b = _bizOrg(orgId);
  if (!b || b.role === 'owner') return false;
  const biz = businessLabel(b);
  openConfirmSheet({
    title: `Leave ${biz}?`,
    message: `Your jobs for ${biz} stay with the business. This device first sends anything you haven’t sent yet, then takes ${biz}’s jobs off. ` +
      `To come back, someone in ${biz} would have to invite you again.`,
    confirmLabel: 'Leave', cancelLabel: 'Cancel', danger: true,
    onConfirm: () => {
      _bizCall('leave_business', { o: orgId }).then((x) => {
        if (x === null) return;
        showToast(`You’ve left ${biz}`);
        businessDeparturesOwe();
        businessAfterChange().then(() => {
          // the last delivery starts now, not at the next sync
          if (typeof syncPull === 'function') syncPull({ manual: false }).catch(() => false);
        });
      });
    },
  });
  return true;
}

// ============================================================================
// V169 — seat billing (Teams v1; R65 7C; 14 Nov 1A–4A; 18 Nov R80 1A 2A 3A 4B 5A)
// ============================================================================
// A PAID SEAT is an Engineer or Team leader: £3 a month (£30 a year) each, on
// top of the £6 base that includes the Owner; Office is free. 2A: a seat costs
// from joining or being made Engineer / Team leader, and Office frees it. 3A:
// whoever may invite sees what a seat costs on the invite sheet; the Owner sees
// the count and the total on the Business page. 4A: free in the trial — the
// count on the day of subscribing. 4B: the Owner is emailed about every change
// (the server — supabase/functions billing-seats) and, for a change someone
// ELSE made, a line on the Jobs list until Got it.
//
// The DATABASE decides who has a seat (supabase/v169-seats.sql — a trigger on
// memberships writes every change down); the phone only reads the figures
// (business_seats) and nudges the server after a change it made. Nothing here
// is stored: memory only, read with the businesses (businessRead).

const BUSINESS_PAID_ROLES = ['engineer', 'team_leader'];
// The cloud steps that can change a seat — after each, the server is nudged.
const BUSINESS_SEAT_CALLS = ['accept_invite', 'set_member_role', 'remove_member', 'leave_business'];
let _bizSeats = { u: '', list: [] };

function businessPaidRole(r) { return BUSINESS_PAID_ROLES.indexOf(r) !== -1; }

function _bizInt(v, max) { return (typeof v === 'number' && isFinite(v) && v >= 0 && v <= max) ? Math.floor(v) : 0; }

function businessSeatsFromRows(uid, rows) {
  const list = [];
  const role = (r) => (r === null || r === undefined) ? null : (BUSINESS_ROLE_WORDS[r] ? r : undefined);
  for (const r of (Array.isArray(rows) ? rows : []).slice(0, 50)) {
    if (!r || !businessValidId(r.business_id)) continue;
    const changes = [];
    for (const c of (Array.isArray(r.changes) ? r.changes : []).slice(0, 20)) {
      if (!c || typeof c !== 'object') continue;
      const rf = role(c.role_from), rt = role(c.role_to);
      if (rf === undefined || rt === undefined) continue;
      changes.push({ id: _bizInt(c.id, 9e15), at: _bizIso(c.at), person: _bizStr(c.person, 80), from: rf, to: rt,
        by: _bizStr(c.by_name, 80), byYou: c.by_you === true, self: c.self === true, after: _bizInt(c.seats_after, 100000) });
    }
    list.push({
      id: r.business_id,
      seats: _bizInt(r.seats, 100000),
      plan: BUSINESS_PLANS.indexOf(r.plan) !== -1 ? r.plan : '',
      every: r.every === 'year' ? 'year' : r.every === 'month' ? 'month' : '',
      billed: r.billed === true,
      end: _bizIso(r.period_end),   // V169.1: the yearly part-year in words
      owner: r.is_owner === true,
      changes,
      unseen: r.is_owner === true ? _bizInt(r.unseen, 100000) : 0,
    });
  }
  _bizSeats = { u: uid, list };
  return _bizSeats;
}

// Read with the businesses. A project without the V169 SQL simply has none.
function businessSeatsRead(c, uid) {
  return Promise.resolve().then(() => c.rpc('business_seats')).then((res) => {
    if (!res || res.error || !Array.isArray(res.data)) return false;
    businessSeatsFromRows(uid, res.data);
    return true;
  });
}

function businessSeatsFor(orgId) {
  const uid = _bizUid();
  if (!uid || _bizSeats.u !== uid) return null;
  return _bizSeats.list.find(x => x.id === orgId) || null;
}

function _bizPounds(p) { return '£' + (p % 100 === 0 ? String(p / 100) : (p / 100).toFixed(2)); }

// What one seat costs this business, in words: "£3 a month" (or a year).
function businessSeatPrice(every) {
  const e = every === 'year' ? 'year' : 'month';
  return `${_bizPounds(PLAN_PENCE.seat[e])} a ${e}`;
}

// The plan in words: "£6 + 2 × £3 = £12 a month".
function businessBillWords(seats, every) {
  const e = every === 'year' ? 'year' : 'month';
  const n = Math.max(0, Math.floor(Number(seats) || 0));
  const base = PLAN_PENCE.base[e], each = PLAN_PENCE.seat[e];
  if (!n) return `${_bizPounds(base)} a ${e}`;
  return `${_bizPounds(base)} + ${n} × ${_bizPounds(each)} = ${_bizPounds(base + n * each)} a ${e}`;
}

// 3A: what a NEW paid seat costs here, said where people are invited or made
// Engineer / Team leader. '' when it costs nothing (comped).
//   paying → "+£3 a month"   ·   not paying yet → "free in your trial, then £3 a month"
function businessSeatCostWords(orgId) {
  const s = businessSeatsFor(orgId);
  if (s && s.plan === 'comped') return '';
  if (s && s.billed) return '+' + businessSeatPrice(s.every);
  if (s && s.plan === 'trial') return 'free in the trial, then ' + businessSeatPrice('month');
  if (s) return businessSeatPrice('month') + ' once subscribed';
  return '+' + businessSeatPrice('month');   // not read (an older project, no signal): the usual price
}

// One change in words — the same as the Owner's email (billing.js seatChangeWords).
function businessSeatChangeWords(c) {
  const who = c.person || 'Someone';
  const by = c.byYou ? 'You' : (c.by || '');
  const role = (r) => BUSINESS_ROLE_WORDS[r] || 'member';
  if (!businessPaidRole(c.from) && businessPaidRole(c.to)) {
    if (!c.from) return (c.self || !by ? `${who} joined as ${role(c.to)}` : `${by} added ${who} as ${role(c.to)}`) + ' (+1 paid seat)';
    return (by ? `${by} made ${who} ${role(c.to)}` : `${who} was made ${role(c.to)}`) + ' (+1 paid seat)';
  }
  if (!c.to) {
    if (c.self) return `${who} left (−1 paid seat)`;
    return (by ? `${by} removed ${who}` : `${who}’s account was closed`) + ' (−1 paid seat)';
  }
  return (by ? `${by} made ${who} ${role(c.to)}` : `${who} was made ${role(c.to)}`) + ' — Office is free (−1 paid seat)';
}

// The Owner's block on the Business page (3A): count, the plan, the changes.
// What the seats cost, in words (V198: said on two pages).
function businessSeatsPlanWords(s) {
  const e = s.every || 'month', n = s.seats;
  let plan;
  if (s.plan === 'comped') plan = 'Free — seats included.';
  else if (s.billed) plan = `Your plan: ${businessBillWords(n, e)}.`;
  else if (s.plan === 'trial') plan = `Seats are free in your trial. When you subscribe: ${businessBillWords(n, 'month')} (or ${businessBillWords(n, 'year')}).`;
  else plan = `When you subscribe: ${businessBillWords(n, 'month')} (or ${businessBillWords(n, 'year')}).`;
  return plan;
}
// The whole plan, seats and all: "£15 a month".
function businessPlanTotal(s) { const e = s.every || 'month'; return `${_bizPounds(PLAN_PENCE.base[e] + s.seats * PLAN_PENCE.seat[e])} a ${e}`; }
function businessSeatsHTML(b, i) {
  const s = businessSeatsFor(b.id);
  if (!s || !s.owner) return '';
  const n = s.seats, total = businessPlanTotal(s);
  const cost = s.plan === 'comped' ? 'Free, seats included' : !n ? `${businessSeatPrice(s.every || 'month')} for each Engineer or Team leader` : s.billed ? total : `${total} once you subscribe`;
  return setRowHTML({ id: 'biz-seats-' + i, title: 'Paid seats', sub: escapeHTML(cost), value: String(n), action: 'biz-seats-open', arg: b.id });
}
// What a seat is, what it comes to, and the last changes.
function businessSeatsOpen(id) {
  const s = businessSeatsFor(id);
  if (!s || !s.owner) return false;
  const n = s.seats, rows = s.changes.slice(0, 5).map(c => (_bizUntil(c.at) ? _bizUntil(c.at) + ': ' : '') + businessSeatChangeWords(c));
  const plan = typeof settingsPageVisible === 'function' && settingsPageVisible('cloudSubscription') && (businessDefault() || {}).id === id;
  openChoiceSheet({
    title: `Paid seats: ${n}`,
    message: `${n === 1 ? 'One Engineer or Team leader' : 'Engineers and Team leaders'} at ${businessSeatPrice(s.every || 'month')} each. You and Office are free. ${businessSeatsPlanWords(s)}`
      + (rows.length ? (s.plan === 'comped' ? ' The latest changes:' : ' Each change is emailed to you. The latest:') : ''),
    lines: rows,
    choices: plan ? [{ label: 'See your subscription', style: 'secondary', onPick: () => setView('cloudSubscription') }] : [],
    cancelLabel: 'Close',
  });
  return true;
}

// 4B: the Jobs list line — a seat changed by someone ELSE, until Got it.
function businessSeatNews() {
  const out = [];
  const uid = _bizUid();
  if (!uid || _bizSeats.u !== uid) return out;
  for (const s of _bizSeats.list) {
    if (!s.owner || !s.unseen) continue;
    const theirs = s.changes.filter(c => !c.byYou).slice(0, s.unseen);
    if (theirs.length) out.push({ s, theirs });
  }
  return out;
}

function businessSeatNewsBannerHTML() {
  const news = businessSeatNews();
  if (!news.length) return '';
  let text;
  if (news.length === 1 && news[0].theirs.length === 1) {
    const { s, theirs } = news[0];
    const b = _bizOrg(s.id);
    const cost = s.plan === 'comped' ? '' : s.billed
      ? ` Your plan is now ${businessBillWords(s.seats, s.every)}.`
      : ' Seats are free until you subscribe.';
    text = `${b ? businessLabel(b) : 'Your business'}: ${businessSeatChangeWords(theirs[0])}.${cost}`;
  } else {
    const n = news.reduce((k, x) => k + x.theirs.length, 0);
    text = news.length === 1
      ? `${_bizOrg(news[0].s.id) ? businessLabel(_bizOrg(news[0].s.id)) : 'Your business'}: ${n} changes to paid seats. The Business page has them.`
      : `${n} changes to paid seats in your businesses. The Business page has them.`;
  }
  return `
    <div class="backup-banner plan-banner" id="seat-banner" role="status">
      <div class="backup-banner-body">
        <div class="backup-banner-text" id="seat-banner-text">${escapeHTML(text)}</div>
        <div class="backup-banner-actions">
          <button class="backup-banner-action" id="seat-banner-see" data-action="settings-page" data-arg="cloudBusiness">See</button>
          <button class="backup-banner-action primary" id="seat-banner-ok" data-action="biz-seats-seen">Got it</button>
        </div>
      </div>
    </div>
  `;
}

// Got it: gone from this phone at once; the cloud remembers it for every phone.
function businessSeatsSeen() {
  const news = businessSeatNews();
  if (!news.length) return false;
  for (const x of news) x.s.unseen = 0;
  try { render(); } catch (e) { /* the next paint */ }
  _bizClient().then((c) => Promise.all(news.map((x) => Promise.resolve(c.rpc('seats_seen', { o: x.s.id })).catch(() => null))))
    .catch(() => null);
  return true;
}

// After a change this phone made: ask the server to put Stripe right and tell
// the Owner now. Fire and forget — if it doesn't get through, the database asks
// again within 10 minutes (seats_nudge). Never holds anything up.
function businessSeatsNudge() {
  try {
    if (typeof cloudClient !== 'function') return Promise.resolve(false);
    return cloudClient()
      .then((c) => c.functions.invoke('billing-seats', { body: { from: 'app' } }))
      .then(() => true, () => false);
  } catch (e) { return Promise.resolve(false); }
}

// ==== V170 (R81): the business's certificate =====================================
// Every certificate setting is the business's (1A); its Owner and Office change
// them (2B); the cloud gives out each number when the Owner, a Team leader or
// Office makes the certificate — a connection is needed (3, 5C); a business of one
// keeps the phone's own counter, offline as now, and tells the cloud how far it
// got (8A). supabase/v170-certificates.sql: business_cert, cert_settings_save,
// cert_take, cert_seen.
//
// THE PHONE'S reportSettings ARE THE MAIN BUSINESS'S. Owner / Office edit them as
// before; each save is owed to the cloud (businessCertNoteSave, from storage.js
// saveReportSettings) and sent on the next read. Everyone else takes the cloud's
// when it changes (businessCertRead, with the businesses). ⚠ Send BEFORE taking:
// an unsent edit must never be overwritten by the cloud's older copy. ⚠ Applying
// the cloud's writes through _writeReportSettings, never saveReportSettings —
// that would owe the business its own settings back, for ever.
// A certificate for a job of ANOTHER business (someone in two) reads that
// business's settings at the moment it is made (businessCertFetch — report.js).

function businessCertLoad() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(CERT_BIZ_KEY) || 'null'); } catch (e) { raw = null; }
  const ok = raw && typeof raw === 'object' && !Array.isArray(raw);
  return {
    u: ok && typeof raw.u === 'string' ? raw.u : '',
    o: ok && businessValidId(raw.o) ? raw.o : '',
    at: ok && typeof raw.at === 'string' ? raw.at.slice(0, 40) : '',
    owe: ok && raw.owe === true,
    set: ok && typeof raw.set === 'string' ? raw.set.slice(0, 40) : '',
  };
}

function businessCertSave(rec) {
  try { localStorage.setItem(CERT_BIZ_KEY, JSON.stringify(rec)); return true; } catch (e) { return false; }
}

function _bizCertEditor(b) { return !!b && (b.role === 'owner' || b.role === 'office'); }

// The settings screen (2B): the main business's name when it has more than one
// person and you're its Engineer or Team leader — they see why, and no form.
function businessCertReadOnly() {
  if (state.certFor) return '';   // V206: another business's, open to be changed
  const b = businessDefault();
  if (!b || !_bizUid() || !(b.n > 1) || _bizCertEditor(b)) return '';
  return businessLabel(b);
}

// How a certificate for this job is made (report.js produceReport):
//   'phone'  — no business known here (not signed in, an old list): as before
//   'solo'   — its business is you alone (8A): the phone's counter, offline
//   'cloud'  — Owner / Team leader / Office of a team: the cloud's settings and number
//   'refuse' — an Engineer in a team (5C)
function businessCertMode(sess) {
  if (!_bizUid()) return { kind: 'phone', org: '', name: '' };
  return businessCertModeOrg(businessOfJob(sess));
}
// V171: the same for a business by its id — a job read from the cloud (report.js
// produceCloudReport) names its business as the cloud says.
function businessCertModeOrg(id) {
  if (!_bizUid()) return { kind: 'phone', org: '', name: '' };
  const b = id ? businessList().find(x => x.id === id) : null;
  if (!b) return { kind: 'phone', org: '', name: '' };
  const name = businessLabel(b);
  if (b.role === 'owner' && !(b.n > 1)) return { kind: 'solo', org: b.id, name };
  if (b.role === 'engineer') return { kind: 'refuse', org: b.id, name };
  return { kind: 'cloud', org: b.id, name };
}

function _bizCertCode(e) {
  const m = /patgo_cert_([a-z_]+)/.exec(String((e && (e.message || e.details || e.hint)) || ''));
  return m ? m[1] : '';
}

// The business's settings, read as the certificate is made. Never rejects:
// { ok, offline, refused, settings, canMake, next, error }.
function businessCertFetch(org) {
  const out = { ok: false, offline: false, refused: false, settings: null, canMake: false, next: 0, error: '' };
  if (!businessValidId(org)) { out.error = 'bad'; return Promise.resolve(out); }
  if (_bizOffline()) { out.offline = true; return Promise.resolve(out); }
  return _bizClient().then((c) => c.rpc('business_cert', { o: org })).then((res) => {
    if (!res || res.error) throw (res && res.error) || new Error('no answer');
    const row = Array.isArray(res.data) ? res.data[0] : res.data;
    if (!row || typeof row !== 'object') throw new Error('no answer');
    out.settings = (row.settings && typeof row.settings === 'object' && !Array.isArray(row.settings)) ? row.settings : {};
    out.canMake = row.can_make === true;
    out.next = _bizInt(row.next_no, 999999999);
    out.ok = true;
    return out;
  }).catch((e) => {
    if (_bizCertCode(e) === 'not_allowed') out.refused = true;
    out.error = (typeof syncErrorMessage === 'function') ? syncErrorMessage(e) : 'Couldn’t reach the cloud.';
    return out;
  });
}

// The next number (3): one call, never the same number twice. Never rejects:
// { ok, n, offline, refused, error }.
// V206: `pre` is what prints in front of it, so a number already used is stepped over.
function businessCertTake(org, pre) {
  const out = { ok: false, n: 0, offline: false, refused: false, error: '' };
  if (!businessValidId(org)) { out.error = 'bad'; return Promise.resolve(out); }
  if (_bizOffline()) { out.offline = true; return Promise.resolve(out); }
  const asked = typeof pre === 'string';
  return _bizClient().then((c) => c.rpc('cert_take', asked ? { o: org, pre } : { o: org })
    .then((res) => (asked && res && res.error && _certOldCloud(res.error)) ? c.rpc('cert_take', { o: org }) : res)).then((res) => {
    if (!res || res.error) throw (res && res.error) || new Error('no answer');
    const n = _bizInt(res.data, 999999999);
    if (!(n >= 1)) throw new Error('no number');
    out.n = n; out.ok = true;
    return out;
  }).catch((e) => {
    if (_bizCertCode(e) === 'not_allowed') out.refused = true;
    out.error = (typeof syncErrorMessage === 'function') ? syncErrorMessage(e) : 'Couldn’t reach the cloud.';
    return out;
  });
}

// ---- V206: another business's certificate settings, and the lowest next number ----------------------
// ⚠ While state.certFor is set, state.reportSettings is ANOTHER business's, so the two settings pages,
//   the templates and the Preview work on it as they are. This device's own are in certFor.own;
//   whatever keeps, sends or compares those asks storage.js ownReportSettings. It is set only on those
//   pages: session.js setView puts this device's own back on the way to any other. Memory only.
function _certOldCloud(e) { return (e.code === 'PGRST202' || e.code === '42883') && !/patgo_/.test(String(e.message || '')); }
function businessCertOpen(org, go) {
  const main = businessDefault();
  if (state.certFor && state.certFor.org === org) { go(); return Promise.resolve(true); }
  if (!org || (main && main.id === org)) { if (state.certFor) businessCertLeave(); go(); return Promise.resolve(true); }
  const b = businessList().find(x => x.id === org), from = state.view, uid = _bizUid();
  if (!_bizCertEditor(b)) return Promise.resolve(false);
  if (_bizOffline()) { showToast('You need a signal to open these: they’re kept in the cloud.'); return Promise.resolve(false); }
  return businessCertFetch(org).then((got) => {
    if (state.view !== from || _bizUid() !== uid) return false;   // gone elsewhere meanwhile
    if (!got.ok) { showToast(got.refused ? 'Only the Owner or the Office can change these.' : 'The certificate settings couldn’t be read. Try again.'); return false; }
    if (state.certFor) businessCertLeave();
    const rs = normaliseReportSettings(got.settings);
    rs.certNextNumber = got.next >= 1 ? got.next : 1;
    delete rs.certSetAt;
    state.certFor = { org, name: businessLabel(b), own: state.reportSettings, saved: JSON.parse(JSON.stringify(rs)) };
    state.reportSettings = rs;
    go();
    return true;
  });
}
function businessCertLeave() {
  const f = state.certFor;
  if (!f) return;
  state.certFor = null;
  state.reportSettings = f.own;
}
// Sent as they are at the save, one save at a time and the newest last. Nothing is kept here to send
// later, so one that didn't go is said, never left looking saved.
let _certOtherQ = Promise.resolve(true);
function businessCertOtherSave() {
  const f = state.certFor;
  if (!f) return Promise.resolve(false);
  const rs = JSON.parse(JSON.stringify(normaliseReportSettings(state.reportSettings))), n = rs.certNextNumber !== f.saved.certNextNumber ? rs.certNextNumber : null, was = f.saved;
  const s = Object.assign({}, rs); delete s.certNextNumber; delete s.certSetAt;
  f.saved = rs;
  _certOtherQ = _certOtherQ.then(() => {
    if (_bizOffline()) throw new Error('offline');
    return _bizClient().then((c) => c.rpc('cert_settings_save', { o: f.org, s, n }));
  }).then((res) => { if (!res || res.error) throw (res && res.error) || new Error('no answer'); return true; })
    .catch((e) => {
      if (f.saved === rs) f.saved = was;
      showToast(_bizCertCode(e) === 'not_allowed' ? `Not saved. You can’t change ${f.name}’s certificates any more.` : `Not saved for ${f.name}. Check your signal and save again.`);
      return false;
    });
  return _certOtherQ;
}
// Whose series this device's own counter is, when the cloud keeps count of it too ('' = nobody's).
function businessCertSeries() {
  const b = _bizUid() ? businessDefault() : null;
  return b && _bizCertEditor(b) ? b.id : '';
}
// The lowest next number the cloud would take: { low, offline, error }. A cloud without it (before
// supabase/v206-full-test.sql) has nothing to add to what this device knows.
function certNextAsk(org, pre) {
  if (_bizOffline()) return Promise.resolve({ low: 0, offline: true, error: '' });
  return _bizClient().then((c) => c.rpc('cert_lowest', { o: org, pre })).then((res) => {
    if (res && res.error) { if (_certOldCloud(res.error)) return { low: 0, offline: false, error: '' }; throw res.error; }
    return { low: _bizInt(res && res.data, 999999999), offline: false, error: '' };
  }).catch(() => ({ low: 0, offline: false, error: 'read' }));
}
// Whose they are, said on the page itself. Nothing to say to somebody working on their own.
function businessCertWhoseHTML() {
  const b = state.certFor ? null : businessDefault(), name = state.certFor ? state.certFor.name : b && b.n > 1 && _bizCertEditor(b) ? businessLabel(b) : '';
  return name ? `<p class="muted cert-whose" id="cert-whose">These are <strong>${escapeHTML(name)}</strong>&rsquo;s. Every certificate it makes uses them.</p>` : '';
}

// ---- V171 (7B 8A 8B): an Engineer in a team doesn't make certificates -----------
// So nothing offers them one (7B — no button that only says no): no Produce report
// on the job, the job off the Reports list, and no Reports at all when every
// business you're in is a team where you're an Engineer. In its place, Finish &
// lock (8A — session.js lockJobFinish), and the unlocked reminder always on (8B —
// session.js unlockedReminderDue). The office makes the certificate (report.js
// produceCloudReport).
function businessCertHidden(sess) {
  return !!sess && businessCertMode(sess).kind === 'refuse';
}
function businessReportsHidden() {
  if (!_bizUid()) return false;
  const list = businessList();
  return list.length > 0 && list.every(b => b && b.role === 'engineer' && b.n > 1);
}
// The team where you're an Engineer (8B), its name — '' for none. The main one first.
function businessTeamEngineer() {
  if (!_bizUid()) return '';
  const list = businessList().filter(b => b && b.role === 'engineer' && b.n > 1);
  if (!list.length) return '';
  const def = list.find(b => b.def) || list[0];
  return businessLabel(def);
}

// The settings as the business keeps them: everything but the phone's counter.
function _bizCertSettings() {
  const rs = normaliseReportSettings(ownReportSettings());
  delete rs.certNextNumber; delete rs.certSetAt;
  return rs;
}

let _bizCertTimer = null;

// A read a few seconds from now (an edit to send, a number to report) — one at a time.
function businessCertSoon() {
  const uid = _bizUid();
  if (!uid) return;
  try { clearTimeout(_bizCertTimer); } catch (e) { /* none */ }
  _bizCertTimer = setTimeout(() => {
    _bizCertTimer = null;
    Promise.resolve().then(() => _bizClient()).then((c) => businessCertRead(c, uid)).catch(() => false);
  }, 3000);
}

// storage.js saveReportSettings: an Owner's or Office's edit is owed to the business.
function businessCertNoteSave() {
  const uid = _bizUid();
  const b = businessDefault();
  if (!uid || !_bizCertEditor(b)) return;
  const rec = businessCertLoad();
  const same = rec.u === uid && rec.o === b.id;
  businessCertSave({ u: uid, o: b.id, at: same ? rec.at : '', owe: true, set: same ? rec.set : '' });
  businessCertSoon();
}

// With the businesses (businessRead), and after an edit or a number. Send what's
// owed, report a business of one's counter (8A), then take the cloud's settings
// if they changed. Resolves true when something was applied.
function businessCertRead(c, uid) {
  const b = businessDefault();
  if (!uid || !b || _bizOffline()) return Promise.resolve(false);
  let rec = businessCertLoad();
  if (rec.u !== uid || rec.o !== b.id) rec = { u: uid, o: b.id, at: '', owe: false, set: '' };
  const rs = ownReportSettings() || {};
  const team = b.n > 1;
  const send = (rec.owe && _bizCertEditor(b))
    ? Promise.resolve().then(() => c.rpc('cert_settings_save', {
        o: b.id, s: _bizCertSettings(),
        // 4A: a counter typed in by hand (certSetAt) is the business's next number — once.
        n: (team && rs.certSetAt && rs.certSetAt !== rec.set && rs.certNextNumber >= 1) ? rs.certNextNumber : null,
      })).then((res) => {
        // Refused (no longer Owner / Office here): nothing to send — take the cloud's.
        if (res && res.error && _bizCertCode(res.error) === 'not_allowed') { rec.owe = false; businessCertSave(rec); return; }
        if (!res || res.error) return;
        rec.at = String(res.data || ''); rec.owe = false; rec.set = String(rs.certSetAt || '');
        businessCertSave(rec);
      })
    : Promise.resolve();
  return send
    .then(() => ((b.role === 'owner' && !team && rs.certNextNumber >= 1)
      ? Promise.resolve(c.rpc('cert_seen', { o: b.id, n: rs.certNextNumber })).catch(() => null) : null))
    .then(() => c.rpc('business_cert', { o: b.id }))
    .then((res) => {
      if (!res || res.error) return false;
      const row = Array.isArray(res.data) ? res.data[0] : res.data;
      if (!row || typeof row !== 'object') return false;
      if (rec.owe) return false;                                      // an edit not yet sent wins
      if (REPORT_SETTINGS_VIEWS.indexOf(state.view) !== -1) return false;   // a form open: next time (MAP rule 3)
      const at = String(row.updated_at || '');
      const settings = (row.settings && typeof row.settings === 'object' && !Array.isArray(row.settings)) ? row.settings : null;
      const next = _bizInt(row.next_no, 999999999);
      const cur = state.reportSettings || {};
      let changed = false;
      if (at && at !== rec.at && settings && Object.keys(settings).length) {
        const n2 = normaliseReportSettings(settings);
        n2.certNextNumber = cur.certNextNumber; n2.certSetAt = cur.certSetAt;
        state.reportSettings = n2;
        changed = true;
      } else if (at && at !== rec.at && _bizCertEditor(b)) {
        // An empty business row: this phone's settings become the business's.
        rec.owe = true; businessCertSave(rec); businessCertSoon();
        return false;
      }
      // A team's next number is the cloud's — shown on the settings screen.
      if (team && next >= 1 && state.reportSettings.certNextNumber !== next) {
        state.reportSettings = Object.assign({}, state.reportSettings, { certNextNumber: next });
        changed = true;
      }
      // ⚠ _writeReportSettings, NOT saveReportSettings: the latter owes the
      // business its own settings back (businessCertNoteSave) — a loop.
      if (changed) _writeReportSettings();
      rec.at = at || rec.at;
      businessCertSave(rec);
      return changed;
    })
    .catch(() => false);
}

// ============================================================================
// V173 — a Team leader's or the Office's delete, as a request the Owner approves
// ============================================================================
// Locked 21 Nov (Peter, R84 — 1A 2A 3A 4A 5A 6A 7A 8A, the defaults):
//   1A the Owner sees each request in the business card's "Waiting for your
//      approval" (with V157's moves; the Jobs list line counts both) and on the
//      look-only job, with Approve / Refuse.
//   2A only the Owner decides. 3A the asker may take a waiting one back.
//   4A the engineer's phone shows nothing. 5A refused → the asker is told once
//      (a toast, on whichever phone reads it first — told_at) and the look-only
//      job says who refused and when. 6A Approve IS V172's delete — the same
//      confirm sheet, names everything, the DELETE word for a certificate.
//   7A an optional one-line reason. 8A in app only, no email.
// Claude's calls: one read for both sides (delete_requests — 'decide' rows for
// the Owner, 'mine' for the asker), with the businesses (businessRead); memory
// only (_bizDel), read again each start and after every step. Approve calls
// bin_job (syncBinJob), which closes the request as 'deleted' itself — so the
// Owner deleting a job someone asked about from anywhere answers it too.

let _bizDel = { u: '', decide: [], mine: [], told: {} };
const BUSINESS_DEL_REASON_MAX = 120;
const BUSINESS_DEL_UPDATE_WORDS = 'The cloud needs updating before delete requests work (the V173 database update).';

function _bizDelRole(r) {
  const w = (typeof BUSINESS_ROLE_WORDS === 'object' && BUSINESS_ROLE_WORDS) ? BUSINESS_ROLE_WORDS[r] : '';
  return w ? ` (${w})` : '';
}

// Rows from delete_requests → the phone's shape; anything odd left out.
function businessDelFromRows(uid, rows) {
  const decide = [], mine = [];
  for (const r of (Array.isArray(rows) ? rows : [])) {
    if (!r || !businessValidId(r.id) || !businessValidId(r.business_id) || !businessValidId(r.holder)) continue;
    if (typeof r.job_id !== 'string' || !r.job_id || r.job_id.length > 200) continue;
    const n = (v) => { const k = Number(v); return Number.isInteger(k) && k >= 0 && k < 100000 ? k : 0; };
    const row = { id: r.id, org: r.business_id, user: r.holder, job: r.job_id,
      title: _bizStr(r.job, 120), client: _bizStr(r.client, 120), date: _bizStr(r.job_date, 10),
      items: n(r.items), photos: n(r.photos), cert: _bizStr(r.cert, 40), locked: r.locked === true,
      engineer: _bizStr(r.engineer, 80), who: _bizStr(r.asker, 80), role: _bizStr(r.asker_role, 20),
      reason: _bizStr(r.reason, BUSINESS_DEL_REASON_MAX), at: _bizStr(r.requested_at, 40),
      status: _bizStr(r.status, 20), byName: _bizStr(r.decided_name, 80), byRole: _bizStr(r.decided_role, 20),
      decidedAt: _bizStr(r.decided_at, 40), told: r.told === true };
    if (r.kind === 'decide' && row.status === 'waiting') decide.push(row);
    else if (r.kind === 'mine' && (row.status === 'waiting' || row.status === 'refused')) mine.push(row);
  }
  const told = (_bizDel.u === uid) ? _bizDel.told : {};
  _bizDel = { u: uid, decide, mine, told };
  return _bizDel;
}

function businessDelDecide() {
  const uid = _bizUid();
  return uid && _bizDel.u === uid ? _bizDel.decide : [];
}
function businessDelMine() {
  const uid = _bizUid();
  return uid && _bizDel.u === uid ? _bizDel.mine : [];
}
// The requests about one job: { decide, mine } (either may be null).
function businessDelFor(user, job) {
  const u = String(user || ''), j = String(job == null ? '' : job);
  return { decide: businessDelDecide().find(w => w.user === u && w.job === j) || null,
           mine: businessDelMine().find(w => w.user === u && w.job === j) || null };
}

// A failed read keeps what was known (a project without the V173 SQL: nothing).
function businessDelRead(c, uid) {
  return Promise.resolve()
    .then(() => c.rpc('delete_requests'))
    .then((res) => {
      if (!res || res.error || !Array.isArray(res.data)) throw (res && res.error) || new Error('no answer');
      const key = () => businessDelDecide().map(w => w.id).join(',') + '|' + businessDelMine().map(w => w.id + w.status).join(',');
      const was = key();
      businessDelFromRows(uid, res.data);
      if (key() !== was) { _bizJobsRepaint(); _bizRepaint(); _bizDelLookRepaint(); }
      businessDelTell(c);
      return true;
    });
}

// 5A: each refusal said once — then the cloud is told, so no other phone says it again.
function businessDelTellWords(w) {
  return `${w.byName || 'The owner'}${_bizDelRole(w.byRole)} refused your request to delete ${w.title ? '“' + w.title + '”' : 'a job'}`;
}
function businessDelTell(c) {
  const fresh = businessDelMine().filter(w => w.status === 'refused' && !w.told && !_bizDel.told[w.id]);
  if (!fresh.length) return false;
  for (const w of fresh) _bizDel.told[w.id] = true;
  showToast(fresh.length === 1 ? businessDelTellWords(fresh[0]) : `The owner refused ${fresh.length} of your delete requests — the jobs stay as they are`);
  Promise.resolve(c.rpc('delete_requests_told', { ids: fresh.map(w => w.id) })).catch(() => null);
  return true;
}

function businessDelRefresh() {
  const uid = _bizUid();
  if (!uid || _bizOffline()) return Promise.resolve(false);
  return _bizClient()
    .then((c) => businessDelRead(c, uid))
    .catch(() => false)
    .then((ok) => { _bizRepaint(); _bizDelLookRepaint(); return ok; });
}

// The look-only job, if open, repainted in place (it has no inputs).
function _bizDelLookRepaint() {
  try {
    const look = (typeof state === 'object' && state) ? state.cloudLook : null;
    if (look && look.doc && typeof renderCloudLookBody === 'function') renderCloudLookBody(look);
  } catch (e) { /* the next paint */ }
}

// What a request says (1A): "Tina (Team leader) asks to delete “Job one”".
function businessDelWords(w) {
  return `${w.who || 'Someone'}${_bizDelRole(w.role)} asks to delete ${w.title ? '“' + w.title + '”' : 'a job'}`;
}
function businessDelDetail(w) {
  const day = _bizWaitDay(w.at);
  const bits = [w.items === 1 ? '1 item' : w.items + ' items'];
  if (w.engineer) bits.push('Engineer: ' + w.engineer);
  if (day) bits.push('asked ' + day);
  return bits.join(' · ');
}

// 6A: V172's confirm sheet, from the request's own details (no need to open the job).
function businessDelOverview(w) {
  const job = { id: w.job, title: w.title, client: w.client, date: w.date, items: w.items, photos: w.photos,
    certNo: w.cert, locked: w.locked, who: w.engineer };
  const at = (typeof CLOUD_DELETE_TYPE_AT === 'number') ? CLOUD_DELETE_TYPE_AT : 5;
  return { ids: [w.job], jobs: [job], n: 1, items: w.items, photos: w.photos, photosKnown: true,
    certs: w.cert ? [w.cert] : [], certJobs: w.cert ? 1 : 0, needWord: 1 >= at || !!(w.cert || w.locked),
    open: !w.locked, who: w.engineer, own: false, request: { who: w.who + _bizDelRole(w.role), reason: w.reason } };
}

// Approve (from the Business page): the confirm sheet, then V172's delete.
function businessDelApprove(id) {
  const w = businessDelDecide().find(x => x.id === id);
  if (!w || typeof openCloudDeleteSheet !== 'function') return false;
  if (_bizOffline()) { showToast('You need a signal to delete a job.'); return false; }
  const o = businessDelOverview(w);
  openCloudDeleteSheet(o, (typed) => {
    if (o.needWord && !cloudDeleteConfirmMatches(typed)) return false;
    businessDelApproveGo(w);
    return true;
  });
  return true;
}
function businessDelApproveGo(w) {
  return syncBinJob(w.user, w.job, w.org).then((res) => {
    if (res.ok) {
      if (typeof _cloudBinDrop === 'function') _cloudBinDrop(w.user, w.job);
      showToast('Deleted — it’s in Recently Deleted for 30 days');
      if (typeof binCountLoad === 'function') binCountLoad(true);
    } else if (res.offline) showToast('No signal — nothing was deleted');
    else if (res.needsUpdate) showToast((typeof SYNC_BIN_UPDATE_WORDS === 'string') ? SYNC_BIN_UPDATE_WORDS : 'The cloud needs updating.');
    else if (res.code === 'gone' || res.code === 'moved') showToast('That job isn’t in this business any more — nothing to delete.');
    else if (res.code === 'plan') showToast('This business’s plan has ended, so the cloud isn’t taking changes.');
    else showToast('Nothing was deleted — try again with a signal.');
    return businessDelRefresh().then(() => res.ok, () => res.ok);
  });
}

// Refuse (2A, 5A): asked first; the asker is told.
function businessDelRefuse(id) {
  const w = businessDelDecide().find(x => x.id === id);
  if (!w) return false;
  openConfirmSheet({
    title: 'Refuse this request?',
    message: `${w.title ? '“' + w.title + '”' : 'The job'} stays as it is. ${w.who || 'The person who asked'} is told you refused.`,
    confirmLabel: 'Refuse', cancelLabel: 'Not now',
    onConfirm: () => { businessDelRefuseGo(id); },
  });
  return true;
}
function businessDelRefuseGo(id) {
  return _bizCall('refuse_job_delete', { req: id }, 'You need a signal to refuse a request.')
    .then((out) => {
      if (out === 'refused') showToast('Refused — the job stays as it is');
      else if (out === 'deleted') showToast('Already deleted');
      else if (out === 'cancelled') showToast('They took the request back — nothing to do');
      else if (out === 'dropped') showToast('The job has gone or moved — nothing to do');
      return out;
    })
    .then((out) => businessDelRefresh().then(() => out, () => out));
}

// Ask (Team leader / Office, someone else's job): V172's sheet in its asking form,
// with the optional reason (7A). Nothing changes until the Owner decides.
function businessDelAsk(look) {
  if (!look || !look.doc || !look.row || typeof openCloudDeleteSheet !== 'function') return false;
  if (_bizOffline()) { showToast('No signal — try again when you’re connected'); return false; }
  const o = (typeof cloudLookBinOverview === 'function') ? cloudLookBinOverview(look) : null;
  if (!o) return false;
  o.ask = true; o.needWord = false;
  openCloudDeleteSheet(o, (typed, reason) => { businessDelAskGo(look, reason); return true; });
  return true;
}
function businessDelAskGo(look, reason) {
  const r = String(reason == null ? '' : reason).replace(/\s+/g, ' ').trim().slice(0, BUSINESS_DEL_REASON_MAX);
  look.askBusy = true;
  _bizDelLookRepaint();
  return _bizCall('ask_job_delete', { holder: look.user, job: String(look.id), org: look.org || look.jobOrg, reason: r },
      'No signal — try again when you’re connected')
    .then((out) => {
      look.askBusy = false;
      if (out) showToast('Asked — the business owner decides. Until then nothing changes.');
      return businessDelRefresh().then(() => !!out, () => !!out);
    });
}

// ---- V182.1 (F1 A) — an Engineer asks about their OWN job ---------------------------
// In a business of two or more the cloud keeps an Engineer's job (V113 12A). One that
// never reached the cloud, or is empty and unlocked, is simply deleted, as always.
function businessDelAsksOwner(sess) {
  if (!sess || typeof syncJobInCloud !== 'function' || !syncJobInCloud(sess.id)) return false;
  if (!sess.locked && !(sess.items || []).length) return false;
  const b = businessList().find(x => x.id === businessOfJob(sess));
  return !!b && b.role === 'engineer' && Number(b.n) >= 2;
}
function businessDelOwnWaiting(sess) {
  const w = businessDelFor(_bizUid(), sess && sess.id).mine;
  return w && w.status === 'waiting' ? w : null;
}
// The same sheet, from the job on this phone.
function businessDelAskOwn(sess) {
  const org = businessOfJob(sess), uid = _bizUid();
  if (!org || !uid) return false;
  const pc = (typeof photoCountsForSession === 'function') ? photoCountsForSession(sess) : { total: 0 };
  const parts = splitSiteSnapshot(sess.site);
  return businessDelAsk({ user: uid, id: sess.id, org, doc: sess,
    row: { mine: true, title: parts.site || sess.site || sess.name || 'Untitled job', client: parts.client, date: sess.date, photos: pc.total } });
}

// Take it back (3A).
function businessDelCancel(id) {
  const w = businessDelMine().find(x => x.id === id && x.status === 'waiting');
  if (!w) return false;
  return _bizCall('cancel_job_delete', { req: id }, 'You need a signal to take it back.')
    .then((out) => {
      if (out === 'cancelled') showToast('Request taken back — the job stays as it is');
      else if (out === 'deleted') showToast('Too late — the owner has already deleted it');
      else if (out === 'refused') showToast('The owner had already refused it');
      return businessDelRefresh().then(() => out, () => out);
    });
}

// The rows inside a business card's "Waiting for your approval" (1A) — the Owner only.
function businessDelWaitingRowsHTML(b, i) {
  if (!b || b.role !== 'owner') return '';
  return businessDelDecide().filter(w => w.org === b.id).map((w, k) => `
          <div class="biz-wait-row biz-del-row" id="biz-del-${i}-${k}">
            <p class="biz-wait-words" id="biz-del-words-${i}-${k}">${escapeHTML(businessDelWords(w))}</p>
            <p class="muted biz-wait-detail" id="biz-del-detail-${i}-${k}">${escapeHTML(businessDelDetail(w))}</p>
            ${w.reason ? `<p class="muted biz-del-reason" id="biz-del-reason-${i}-${k}">“${escapeHTML(w.reason)}”</p>` : ''}
            <div style="display:flex;gap:8px;margin-top:6px">
              <button class="btn-danger" id="biz-del-approve-${i}-${k}" data-action="biz-del-approve" data-arg="${escapeHTML(w.id)}" style="flex:1">Approve…</button>
              <button class="btn-secondary" id="biz-del-refuse-${i}-${k}" data-action="biz-del-refuse" data-arg="${escapeHTML(w.id)}" style="flex:1">Refuse</button>
            </div>
          </div>`).join('');
}

// (c) 2026 Peter Birchley. All rights reserved.
