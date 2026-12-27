// PATGo — (c) 2026 Peter Birchley. All rights reserved.
// Proprietary and confidential. See LICENSE.txt.
//
// assign.js — V185 (roadmap Stage 17; R94 — Peter, 20 Dec: 1A 2A 3B 4A 5B 6A 7A 8A).
// The office gives out jobs. Two halves:
//   Planned Jobs (opened from the Cloud tab) — the Owner, a Team leader or the Office plan a
//     job for an engineer, or leave it under To assign, change it, take it back or cancel it.
//   Jobs for you (top of the Jobs list) — what an engineer has been given and not started.
//
// OPTIONAL SUBSYSTEM (MAP rule 6): every call into it is typeof-guarded. Without it nobody
// can give a job out or start one given to them, and nothing else changes.
//
// ⚠ A planned job is NOT a job. It is a row in the cloud until its engineer taps Start, which
//   makes an ordinary job on their own phone under the id the row gave it. So nobody writes
//   into anyone else's jobs, and sync's rules stand as they were.
// ⚠ sess.given = { id, v, o, by, n, d, s? } marks a job that came this way:
//     id the planned row · v its version · o the date it was opened on · by who gave it ·
//     n the note (7A: never printed — report.js reads sess.notes only) · d the planned date ·
//     s when the first item was logged (4A: what "started" means).
//   Until then it is assignWaiting(): not sent (sync.js _syncSessions), follows the office's
//   changes, comes off if it is cancelled or taken back, and deleting it only puts it back.
//
// V186 (R95 — Peter, 20 Dec: 1A 2A; "start from last time" dropped): a new plan can tick several
//   engineers — one planned job each, made in one go, each with its own first asset number — and
//   Planned Jobs groups the jobs at one client, site and day under that site. No SQL: each is
//   V185's assign_save, one call per person.
//
// DATA: the phone's read carries the stamp of what it holds; nothing changed = 14 bytes. The
// office's list is memory only. After a change the answer is put in place, never read again.

const ASSIGN_NOTE_MAX = 1000;     // as the database's
const ASSIGN_NAME_MAX = 120;
const ASSIGN_FIRST_MAX = 40;
const ASSIGN_UPDATE_WORDS = 'The cloud hasn’t been set up for giving out jobs yet (supabase/v185-give-out-jobs.sql).';

let _assignCache = { raw: undefined, rec: null };
let _assign = null;        // the office's page: { uid, org, by: { org: { ok, loading, error, stamp, rows, people } } }
let _assignSheet = null;   // the one that is open (either half)

// ---- rows ---------------------------------------------------------------------------------
function _assignText(v, max) { return (typeof v === 'string' ? v : '').slice(0, max); }
// One row as the cloud or the store has it. Anything PATGo couldn't have made is dropped (R64).
function _assignRow(r) {
  if (!r || typeof r !== 'object' || !businessValidId(r.id) || !businessValidId(r.o) || typeof r.j !== 'string' || !safeId(r.j)) return null;
  const c = _assignText(r.c, ASSIGN_NAME_MAX).trim(), s = _assignText(r.s, ASSIGN_NAME_MAX).trim();
  if (!c || !s || !Number.isInteger(r.v)) return null;
  return { id: r.id, o: r.o, j: r.j, u: businessValidId(r.u) ? r.u : '', c, s, d: /^\d{4}-\d{2}-\d{2}$/.test(r.d || '') ? r.d : '',
    p: businessValidId(r.p) ? r.p : '', f: _assignText(r.f, ASSIGN_FIRST_MAX), n: _assignText(r.n, ASSIGN_NOTE_MAX), b: _assignText(r.b, 80), v: r.v, st: _bizIso(r.st) || '' };
}

// ---- the engineer's phone: what is kept ------------------------------------------------------
// ASSIGN_KEY { u, stamp, rows, seen: { id: version looked at } }
function assignLoad() {
  let raw = null;
  try { raw = localStorage.getItem(ASSIGN_KEY); } catch (e) { raw = null; }
  if (_assignCache.rec && _assignCache.raw === raw) return _assignCache.rec;
  let v = null;
  try { v = JSON.parse(raw || 'null'); } catch (e) { v = null; }
  const rec = { u: '', stamp: '', rows: [], seen: {} };
  if (v && typeof v === 'object' && !Array.isArray(v) && typeof businessValidId === 'function') {
    rec.u = typeof v.u === 'string' ? v.u : '';
    rec.stamp = typeof v.stamp === 'string' ? v.stamp : '';
    rec.rows = (Array.isArray(v.rows) ? v.rows : []).map(_assignRow).filter(Boolean);
    for (const r of rec.rows) if (v.seen && Number.isInteger(v.seen[r.id])) rec.seen[r.id] = v.seen[r.id];
  }
  _assignCache = { raw, rec };
  return rec;
}
function _assignKeep(rec) {
  const seen = {};
  for (const r of rec.rows) if (rec.seen[r.id]) seen[r.id] = rec.seen[r.id];   // only what is still here
  try { localStorage.setItem(ASSIGN_KEY, JSON.stringify({ u: rec.u, stamp: rec.stamp, rows: rec.rows, seen })); return true; }
  catch (e) { return false; }
  finally { _assignCache = { raw: undefined, rec: null }; }
}
// Given to this phone's owner, in a business they're still in, and not on this phone already.
function assignMine() {
  if (typeof businessList !== 'function' || (typeof _tut !== 'undefined' && _tut)) return [];
  const rec = assignLoad();
  if (!rec.u || rec.u !== businessLoad().u) return [];
  const orgs = new Set(businessList().map(b => b.id)), here = new Set((state.sessions || []).map(s => String(s && s.id)));
  return rec.rows.filter(r => orgs.has(r.o) && !here.has(r.j));
}

// With the businesses (business.js businessRead): start, return to the front, every 6 hours.
// No V185 SQL, or a failed read: nothing changes. Resolves whether anything did.
function assignRead(c, uid) {
  if (!uid || uid !== businessLoad().u) return Promise.resolve(false);
  const old = assignLoad(), mine = old.u === uid;
  return Promise.resolve(c.rpc('assigned_mine', { have: mine ? old.stamp : '' })).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (!d || typeof d !== 'object') return false;
    let news = false;
    if (d.same !== true) {
      if (!Array.isArray(d.rows)) return false;
      const now = assignLoad();
      _assignKeep({ u: uid, stamp: typeof d.stamp === 'string' ? d.stamp : '', rows: d.rows.map(_assignRow).filter(Boolean), seen: now.u === uid ? now.seen : {} });
      news = true;
    }
    const moved = assignSettle();
    if (news || moved) _bizJobsRepaint();
    return news || moved;
  });
}

// ---- a job that came this way, on this phone ---------------------------------------------------
function assignGiven(sess) { return !!(sess && sess.given && typeof sess.given === 'object' && !Array.isArray(sess.given)); }
// Opened, nothing logged yet (4A).
function assignWaiting(sess) { return assignGiven(sess) && !sess.given.s && !(sess.items || []).length; }

// Every path that puts an item on a job ends here (session.js _markMissing, an import, a
// move). The test date is the day the first item was logged, not the planned one (6A) —
// unless the engineer has set another, or the items brought their own (`keepDate`).
function assignStarted(sess, keepDate) {
  if (!assignGiven(sess) || sess.given.s) return;
  sess.given.s = new Date().toISOString();
  if (!keepDate && sess.date === sess.given.o) sess.date = todayISO();
  if (typeof _invalidateSessionEncoding === 'function') _invalidateSessionEncoding(sess);
}

// What was read against the jobs opened and not started: the office's changes go in; one
// cancelled, taken back, or started on this person's other phone comes off. Never the one on
// the test screen: it is left until they leave it, and logging an item keeps it for good.
function assignSettle() {
  const rec = assignLoad();
  if (!rec.u || rec.u !== businessLoad().u) return false;
  const off = [];
  let changed = false;
  for (const s of (state.sessions || [])) {
    if (!assignWaiting(s) || (s.id === state.activeId && state.view !== 'sessions')) continue;
    const r = rec.rows.find(x => x.id === s.given.id && x.j === String(s.id));
    if (!r) { off.push(s); continue; }
    if (r.v === s.given.v) continue;
    _assignInto(s, r);
    changed = true;
  }
  if (off.length) {
    const gone = new Set(off);
    state.sessions = state.sessions.filter(s => !gone.has(s));
    if (off.some(s => s.id === state.activeId)) state.activeId = null;
    showToast(off.length === 1 ? `“${splitSiteSnapshot(off[0].site).site || 'A job'}” is no longer yours to do.` : `${off.length} jobs are no longer yours to do.`);
  }
  if (off.length || changed) save();
  return off.length > 0 || changed;
}
function _assignInto(s, r) {
  const refs = jobPlaceRefs(r.o, r.c, r.s);
  s.site = composeSiteSnapshot(r.c, r.s);
  s.clientId = refs.clientId; s.siteId = refs.siteId;
  if (r.f) Object.assign(s, _assignNumber(r.f));
  s.given = Object.assign({}, s.given, { v: r.v, by: r.b, n: r.n, d: r.d });
  if (typeof _invalidateSessionEncoding === 'function') _invalidateSessionEncoding(s);
}
// sync.js, the pull: this person's other phone has started the same job. The cloud's copy
// stands; the empty one here goes, with no question asked.
function assignYield(id) {
  const s = (state.sessions || []).find(x => x && String(x.id) === String(id));
  if (!assignWaiting(s)) return false;
  state.sessions = state.sessions.filter(x => x !== s);
  return true;
}
// "BT-0100" → what New job's two boxes would have stored.
function _assignNumber(text) {
  const p = splitAssetNo(String(text || '').trim());
  const digits = p.number === null ? '' : String(text).trim().slice(p.prefix.length);
  return { prefix: p.prefix, startNumber: p.number || 1, startPad: assetPadFromInput(digits) };
}
function _assignNumberBad(text) { return /\d{13,}$/.test(String(text || '').trim()); }

// Deleting one that hasn't been started puts it back on the list: nothing to lose, and the
// office still has it down as theirs (3B: they ring, and the office cancels or takes it back).
function assignDeleteStop(sess) {
  if (!assignWaiting(sess)) return false;
  openConfirmSheet({
    title: 'Put it back?',
    message: `${sess.given.by || 'The office'} gave you this job and nothing has been logged. It goes back to Jobs for you. If you can’t do it, ring the office: they can cancel it or give it to someone else.`,
    confirmLabel: 'Put it back', danger: false,
    onConfirm: () => {
      assignYield(sess.id);
      if (state.activeId === sess.id) { state.activeId = null; state.view = 'sessions'; }
      save(); render();
    },
  });
  return true;
}

// ---- Jobs for you (the top of the Jobs list) ------------------------------------------------------
function _assignWhen(r) {
  if (!r.d) return 'Any day';
  const t = todayISO();
  return r.d === t ? 'Today' : (r.d < t ? `Was planned for ${formatDate(r.d)}` : formatDate(r.d));
}
// A planned job's note, whole, in the Overview's blue: on the engineer's card and on Planned Jobs.
function _assignNoteHTML(n) {
  return n ? `<div class="note-box plan-note">${icon('clipboard-list')}<div class="note-parts"><div class="note-part"><b>Note</b>${escapeHTML(n)}</div></div></div>` : '';
}
function assignGroupHTML() {
  const rows = assignMine();
  if (!rows.length) return '';
  const seen = assignLoad().seen;
  return `
    <div class="assign-group" id="assign-group">
      <h2 class="drift-head">Jobs for you</h2>
      ${rows.map((r) => {
    const tag = !seen[r.id] ? 'New' : (seen[r.id] !== r.v ? 'Changed' : ''), biz = businessTagHTML(r.o);   // V197
    // V223: the one card's shape, with the note itself (Peter, on c1: "make the fact its got notes more clear").
    const late = r.d && r.d < todayISO();
    return `<button class="session-card cloud-card job-card plan-card assign-card" data-action="assign-look" data-arg="${escapeHTML(r.id)}"><div class="session-info">
          <div class="jc-top">
            <div class="jc-name"><div class="session-title cloud-title"><span class="cloud-title-text">${escapeHTML(r.s)}</span></div><div class="jc-client">${escapeHTML(r.c)}${r.b ? ` · from ${escapeHTML(r.b)}` : ''}</div></div>
            <div class="jc-right"><span class="cloud-date">${escapeHTML(r.d ? formatDate(r.d) : '')}</span>${biz}</div>
          </div>
          ${tag || late ? `<div class="jc-low"><div class="plan-says">${tag ? `<span class="assign-tag">${tag}</span>` : ''}${late ? '<span class="job-state is-need">Planned date has passed</span>' : ''}</div></div>` : ''}
          ${_assignNoteHTML(r.n)}
        </div></button>`;
  }).join('')}
    </div>`;
}

// `row` (V194): the planned job it is for, 'new' for a new one; none for the engineer's own look.
function _assignOpen(label, row) {
  const { sheet, backdrop, cleanup } = _openSheet(label);
  const me = { busy: false };
  me.close = () => { const d = me.dock; if (_assignSheet === me) _assignSheet = null; if (d) officeDockShut(d); cleanup(); };
  _assignSheet = me;
  backdrop.addEventListener('click', () => { if (_assignSheet === me) _assignSheet = null; });
  sheet.classList.add('assign-sheet');
  me.show = (title, body, foot) => {
    sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
      <button class="fail-close-btn" id="assign-close" aria-label="Close">&times;</button>
    </div>
    <div class="sheet-scroll" id="assign-body">${body}</div>
    <div class="sheet-pin" id="assign-foot">${foot}</div>`;
    // V194: on the office's wide page it sits beside the table (office.js).
    if (row && typeof officeDocks === 'function' && officeDocks('plannedJobs')) {
      me.dock = { view: 'plannedJobs', key: row, label, el: sheet, backdrop, me, drop: () => me.close(), dirty: () => !me.busy && !!me.typed && me.typed() };
      officeDockOpen(me.dock);
    } else {
      document.body.appendChild(backdrop);
      document.body.appendChild(sheet);
    }
    document.getElementById('assign-close').addEventListener('click', () => { if (me.dock) officeDockClose(); else me.close(); });
    if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
  };
  return me;
}
function _assignFact(k, v) { return v ? `<div class="certs-fact"><dt>${k}</dt><dd>${escapeHTML(v)}</dd></div>` : ''; }

// Looking at one doesn't start it, or stop the office changing it (4A).
function assignLook(id) {
  const r = assignMine().find(x => x.id === id);
  if (!r || _assignSheet) return;
  const rec = assignLoad();
  if (rec.seen[r.id] !== r.v) { _assignKeep(Object.assign({}, rec, { seen: Object.assign({}, rec.seen, { [r.id]: r.v }) })); _bizJobsRepaint(); }
  const biz = businessTagHTML(r.o);   // V197: a line of its own, in its colour
  const kit = typeof kitOf === 'function' ? kitOf(r.o) : null, preset = kit && r.p ? kit.presets.find(p => p.id === r.p) : null;
  const me = _assignOpen('Job for you');
  me.show(r.s, `
      <dl class="certs-facts">${_assignFact('Client', r.c)}${_assignFact('Site', r.s)}${_assignFact('When', _assignWhen(r))}${biz ? `<div class="certs-fact"><dt>For</dt><dd>${biz}</dd></div>` : ''}${_assignFact('From', r.b)}${_assignFact('Preset', preset ? preset.n : '')}</dl>
      ${r.n ? `<div class="site-notes-card site-notes-card-static"><span class="site-notes-head">${icon('list')} Note from the office</span><span class="site-notes-text site-notes-text-full" id="assign-note-text">${escapeHTML(r.n)}</span></div>` : ''}
      <label class="label" for="assign-first">First asset number</label>
      <input class="input" id="assign-first" value="${escapeHTML(r.f)}" maxlength="${ASSIGN_FIRST_MAX}" placeholder="1" autocomplete="off" autocapitalize="characters">
      <p class="muted pm-note" id="assign-ring">Can’t do this one? Ring the office: they can change it, cancel it or give it to someone else.</p>`,
  `<p class="pm-note pm-error" id="assign-error" role="status" hidden></p><button class="btn-primary" id="assign-start">Start job</button>`);
  document.getElementById('assign-start').addEventListener('click', () => assignStart(r.id, document.getElementById('assign-first').value));
}
function _assignSay(w) {
  const el = document.getElementById('assign-error');
  if (el) { el.textContent = w; el.hidden = !w; }
  return false;
}

// The same job New job would have made (harness 130c holds the two to the same fields), with
// the id the office's row gave it. Needs no signal.
function assignStart(id, first, cal) {
  const r = assignMine().find(x => x.id === id);
  if (!r) return _assignSay('This job is no longer yours to do.');
  if (_assignNumberBad(first)) return _assignSay('That number is too long.');
  if (typeof planGate === 'function' && !planGate({ businessId: r.o })) return false;
  if (_assignSheet) _assignSheet.close();
  // V203 (7A): a tester past its calibration date, asked once.
  const calGap = (cal !== true && typeof testerStartGap === 'function') ? testerStartGap(r.o) : null;
  if (calGap) {
    openConfirmSheet({ title: calGap.title, message: calGap.message, confirmLabel: 'Start anyway', cancelLabel: 'Go back', danger: false, onConfirm: () => assignStart(id, first, true) });
    return false;
  }
  const refs = jobPlaceRefs(r.o, r.c, r.s), now = new Date().toISOString(), today = todayISO(), def = businessDefault();
  const s = Object.assign({
    id: r.j, name: `Job ${state.sessions.length + 1}`, site: composeSiteSnapshot(r.c, r.s), clientId: refs.clientId, siteId: refs.siteId,
    engineer: String(state.engineer || '').trim(), date: today,
  }, _assignNumber(first), {
    instrumentId: state.activeInstrumentId || '', items: [], locked: false, notes: '', certNo: '', userId: null, lastModified: now, syncedAt: null,
    given: { id: r.id, v: r.v, o: today, by: r.b, n: r.n, d: r.d },
  });
  if (!def || def.id !== r.o) s.businessId = r.o;
  if (typeof testerStamp === 'function') testerStamp(s);   // V203
  const kit = typeof kitOf === 'function' ? kitOf(r.o) : null;
  if (kit && r.p) kitPick(kit, r.p);   // the preset asked for, when the business still shares it
  if (typeof kitThaw === 'function') kitThaw();
  if (typeof rulesThaw === 'function') rulesThaw();
  state.sessions.unshift(s);
  state.activeId = s.id; state.cursor = 0; state.view = 'entry';
  state.lastLog = null;
  loadFormForCursor();
  save(); render();
  return true;
}

// The job's own screen: who gave it and the note. Never on the certificate (7A).
function assignOverviewHTML(sess) {
  if (!assignGiven(sess)) return '';
  const g = sess.given, by = _assignText(g.by, 80), n = _assignText(g.n, ASSIGN_NOTE_MAX);
  if (!by && !n) return '';
  return `
      <div class="note-part" id="assign-card"><b>Given to you${by ? ` by ${escapeHTML(by)}` : ''}</b>${n ? `<span class="site-notes-text site-notes-text-full">${escapeHTML(n)}</span>` : ''}
      </div>`;
}
// The office's look-only sheet: the same note, as it was when the job was started.
function assignLookLine(doc) {
  if (!assignGiven(doc)) return '';
  const by = _assignText(doc.given.by, 80), n = _assignText(doc.given.n, ASSIGN_NOTE_MAX);
  const day = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? formatDate(v) : '', on = day(doc.date), plan = day(doc.given.d);
  return (on ? `<li>Test date ${escapeHTML(on)}${plan && plan !== on ? ` (planned for ${escapeHTML(plan)})` : ''}</li>` : '') + (by ? `<li>Given out by ${escapeHTML(by)}</li>` : '') + (n ? `<li>Note to the engineer: ${escapeHTML(n)}</li>` : '');
}

// ============================================================================
// Planned Jobs — the office's page
// ============================================================================
function assignChoices() { return (typeof syncActive === 'function' && syncActive() && typeof cloudScopeChoices === 'function') ? cloudScopeChoices() : []; }
function _assignState() {
  const uid = _bizUid();
  if (!_assign || _assign.uid !== uid) _assign = { uid, org: '', by: {} };
  return _assign;
}
function assignOrg() {
  const list = assignChoices(), st = _assignState();
  if (list.some(b => b.id === st.org)) return st.org;
  const scope = cloudScope(), d = businessDefault();
  const hit = list.find(b => b.id === scope) || (d && list.find(b => b.id === d.id)) || list[0];
  return hit ? hit.id : '';
}
function _assignOf(org) {
  const st = _assignState();
  return st.by[org] || (st.by[org] = { ok: false, loading: false, error: '', stamp: '', rows: [], people: [], at: 0 });
}
function assignLineHTML() {
  return assignChoices().length ? `<button class="pm-look-link bin-line certs-line" id="assign-line" data-action="assign-open">${icon('clipboard-list')} Planned<span class="pg-more"> Jobs</span> ${icon('chevron-right', 'ic-trail')}</button>` : '';
}
function assignOpen() { const st = _assignState(); st.org = ''; st.f = ''; setView('plannedJobs'); return assignListRead(); }
function assignBack() { goBack(() => { state.jobsTab = 'cloud'; setView('sessions'); }); }   // V224.1
function assignScopeSet(v) { _assignState().org = v; render(); return assignListRead(); }

function assignListRead() {
  const org = assignOrg(), x = _assignOf(org);
  if (!org || x.loading) return Promise.resolve(false);
  if (_bizOffline()) { x.error = 'No signal, so this can’t be read just now.'; assignPaint(); return Promise.resolve(false); }
  x.loading = true; x.error = ''; assignPaint();
  const held = x.stamp;
  return _bizClient().then((c) => c.rpc('assigned_list', { o: org, have: held })).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (d && d.same === true && held && x.stamp === held) x.ok = true;
    else if (d && Array.isArray(d.rows)) {
      Object.assign(x, { ok: true, stamp: typeof d.stamp === 'string' ? d.stamp : '', rows: d.rows.map(_assignRow).filter(Boolean),
        people: (Array.isArray(d.people) ? d.people : []).filter(p => p && businessValidId(p.u)).map(p => ({ u: p.u, n: _assignText(p.n, 80) || 'Someone', r: _assignText(p.r, 20) })) });
    } else if (d) x.stamp = '';   // changed here while it was being read: what is held is right
    else x.error = assignErrorWords(_assignErr(res && res.error)) || 'Couldn’t read the planned jobs.';
  }, () => { x.error = 'Couldn’t read the planned jobs.'; }).then(() => { x.loading = false; if (!x.error) x.at = Date.now(); assignPaint(); return !x.error; });
}
function _assignErr(e) { return [e && e.message, e && e.code, e && e.hint, e && e.details].map(v => String(v || '')).join(' '); }
// The database's refusals in plain words (business.js businessTeamError). '' = not ours.
function assignErrorWords(t) {
  const s = String(t || '');
  if (/(assign_save|assign_cancel|assigned_list|assigned_mine)/.test(s) && /PGRST202|Could not find the function|does not exist/i.test(s)) return ASSIGN_UPDATE_WORDS;
  const m = /patgo_assign_([a-z_]+)/.exec(s);
  if (!m) return '';
  return { role: 'Only the Owner, a Team leader or the Office can give out jobs.',
    plan: 'This business’s plan has ended, so jobs can’t be given out until it’s renewed.',
    who: 'They can’t be given jobs here any more. Choose someone else.',
    started: 'It’s been started, so it can’t be changed here. You can correct it from the list of jobs.',
    gone: 'This planned job has been cancelled.',
    stale: 'Someone changed this job while you had it open. Close it to see theirs, then make your change again.',
    full: 'There are already 500 jobs waiting. Cancel some first.',
    bad: 'Something in it can’t be saved. Check the client, site and date.' }[m[1]] || 'That didn’t go through — try again with a signal.';
}

// V194: the office's wide page — the counts beside the title, the table, and a plan beside it.
function _assignSumText(org) {
  const x = _assignOf(org), n = (k) => x.rows.filter(r => _assignKind(r) === k).length;
  if (!x.ok) return '';
  const none = n('none'), wait = n('wait'), done = n('done');
  return x.rows.length ? `${none ? `${none} with nobody on ${none === 1 ? 'it' : 'them'}, ` : ''}${wait} not started, ${done} started` : '';
}
function _assignKind(r) { return r.st ? 'done' : (r.u ? 'wait' : 'none'); }
function assignFilter(k) {
  const st = _assignState();
  st.f = (st.f === k || ['none', 'wait', 'done'].indexOf(k) === -1) ? '' : k;
  assignPaint();
}
// Nobody on it first, then what isn't started, soonest first, one site's jobs together; then
// what has been started, latest first.
function assignTableRows(rows, f) {
  const rank = { none: 0, wait: 1, done: 2 }, place = (r) => (r.s + ' ' + r.c).toLowerCase();
  return rows.filter(r => !f || _assignKind(r) === f).map((r, i) => [r, i]).sort(([a, i], [b, j]) => rank[_assignKind(a)] - rank[_assignKind(b)]
    || (a.st ? b.st.localeCompare(a.st) : (a.d || '9').localeCompare(b.d || '9') || place(a).localeCompare(place(b))) || i - j).map(v => v[0]);
}
function _assignTableHTML(org, x) {
  const f = _assignState().f || '', today = todayISO(), open = officeDockKey('plannedJobs'), look = state.cloudLook;
  const pill = (k, words) => `<button class="cloud-chip${f === k ? ' is-on' : ''}" data-action="assign-filter" data-arg="${k}" aria-pressed="${f === k ? 'true' : 'false'}">${words}</button>`;
  const rows = assignTableRows(x.rows, f);
  const line = (r) => {
    const late = !r.st && r.d && r.d < today, who = r.u ? _assignName(x, r.u) + (r.u === _bizUid() ? ' (you)' : '') : 'Nobody yet';
    const sel = r.st ? !!(look && look.panel && look.id === r.j) : open === r.id, id = escapeHTML(r.id), act = r.st ? 'assign-job' : 'assign-edit';
    return `<tr class="oj-row${sel ? ' is-sel' : ''}" data-action="${act}" data-arg="${id}">
        <td class="oj-date">${escapeHTML(r.d ? formatDate(r.d) : 'Any day')}</td>
        <td class="oj-site"><button class="oj-open" data-action="${act}" data-arg="${id}">${escapeHTML(r.s)}</button><div class="oj-sub">${escapeHTML(r.c)}</div><div class="oj-sub oj-fold">${escapeHTML(who)}</div>${r.f ? `<div class="oj-sub">From ${escapeHTML(r.f)}</div>` : ''}${r.n ? `<div class="oj-sub plan-said">${icon('clipboard-list')} ${escapeHTML(r.n)}</div>` : ''}</td>
        <td class="oj-who">${r.u ? escapeHTML(who) : `<b class="fail-text">${who}</b>`}</td>
        <td class="oj-status"><span class="office-chip ${r.st ? 'is-good' : (r.u ? (late ? 'is-warn' : '') : 'is-bad')}">${r.st ? 'Started' : (r.u ? 'Not started' : 'To assign')}</span>${r.st ? `<div class="oj-sub">${escapeHTML(_bizDay(r.st))}</div>` : ''}${late ? '<div class="oj-sub">Date has passed</div>' : ''}</td>
      </tr>`;
  };
  return `<div class="cloud-chips office-pills" role="group" aria-label="Show">${pill('', 'All')}${pill('none', 'To assign')}${pill('wait', 'Not started')}${pill('done', 'Started')}</div>
    ${rows.length ? `<table class="oj-table" id="assign-table">${officeThHTML([['oj-date', 'Planned for'], ['oj-site', 'Site'], ['oj-who', 'Engineer'], ['oj-status', 'Status']])}<tbody>${rows.map(line).join('')}</tbody></table>`
      : `<p class="muted pm-note" id="assign-none">None like that just now.</p>`}
    <p class="muted pm-note">An engineer sees a job the next time PATGo opens with a signal. There’s no alert yet. Started ones stay here for 30 days.</p>`;
}

function renderPlannedJobs() {
  const list = assignChoices(), org = assignOrg(), x = _assignOf(org);
  if (typeof officeWide === 'function' && officeWide()) {
    return `<div class="screen screen-wide assign-screen">
      ${officeHeadHTML('Planned Jobs', `<p class="muted" id="assign-sum">${escapeHTML(_assignSumText(org))}</p>`, pageAgainHTML('assign-refresh', x.loading, x.at) + '<button class="btn-primary office-head-btn" id="assign-new" data-action="assign-edit" data-arg="">Plan a job</button>')}
      ${officeSplitHTML(`<div id="assign-area">${_assignAreaHTML(org)}</div>`)}
    </div>`;
  }
  return `<div class="screen certs-screen assign-screen">
    ${pageTopHTML({ title: 'Planned Jobs', back: 'assign-back', right: pageAgainHTML('assign-refresh', x.loading, x.at) })}
    ${list.length > 1 ? `
      <label class="cloud-scope" for="assign-scope">
        <span class="cloud-scope-label">Business</span>
        <select class="cloud-scope-select" id="assign-scope" data-change-action="assign-scope">${list.map(b => `<option value="${escapeHTML(b.id)}"${b.id === org ? ' selected' : ''}>${escapeHTML(b.label)}</option>`).join('')}</select>
      </label>` : ''}
    <button class="btn-primary" id="assign-new" data-action="assign-edit" data-arg="">Plan a job</button>
    <div id="assign-area">${_assignAreaHTML(org)}</div>
  </div>`;
}
function assignPaint() {
  if (typeof officeCountsPaint === 'function') officeCountsPaint();   // V192: the office menu's
  if (state.view === 'retests' && typeof retestsAfterPlan === 'function') retestsAfterPlan();   // V190: the row now says "Planned"
  if (state.view === 'people' && typeof peoplePaint === 'function') peoplePaint();   // V198: what is planned for them
  if (typeof document === 'undefined' || state.view !== 'plannedJobs') return;
  const el = document.getElementById('assign-area');
  pageAgainPaint(_assignOf(assignOrg()).loading, _assignOf(assignOrg()).at);
  if (el) el.innerHTML = _assignAreaHTML(assignOrg());
  const sum = document.getElementById('assign-sum');
  if (sum) sum.textContent = _assignSumText(assignOrg());
}
// V207: the cloud names here only those who can be GIVEN a job, so somebody moved to the Office isn't
// among them; the business's own list of people (business.js) still has them.
function _assignPerson(x, u) {
  const p = x.people.find(q => q.u === u);
  if (p) return p;
  const st = _assignState(), org = Object.keys(st.by).find(k => st.by[k] === x);
  const m = typeof businessTeam === 'function' ? businessTeam().people.find(q => q.org === org && q.user === u) : null;
  return m ? { u, n: m.name || m.email || 'Someone' } : null;
}
function _assignName(x, u) { const p = _assignPerson(x, u); return p ? p.n : 'Someone who has left'; }
function _assignAreaHTML(org) {
  const x = _assignOf(org), out = [];
  if (x.loading && !x.ok) return waitHTML('<p class="muted pm-note" role="status">Reading the cloud…</p>');
  if (x.error) out.push(`<p class="pm-note pm-error" id="assign-list-error" role="status">${escapeHTML(x.error)}</p><button class="btn-secondary cloud-retry" data-action="assign-refresh">Try again</button>`);
  if (!x.ok) return out.join('');
  const today = todayISO();
  if (!x.rows.length) return out.concat(emptyStateHTML('clipboard-list', 'Nothing planned', 'Plan a job and it goes to the engineer’s phone. Or keep it here until you know who’s doing it.', '', '', 'assign-empty')).join('');
  if (typeof officeWide === 'function' && officeWide()) { out.push(_assignTableHTML(org, x)); return out.join(''); }   // V194
  // V223 (c1): the one card's shape (finish.js jobCardHTML), the whole of it a button: site and client,
  // the day on the right, who has it, and the note itself in the Overview's blue.
  const act = (r) => `data-action="${r.st ? 'assign-job' : 'assign-edit'}" data-arg="${escapeHTML(r.id)}"`;
  const day = (r) => escapeHTML(r.d ? formatDate(r.d) : 'Any day');
  const top = (r) => `<div class="jc-top">
        <div class="jc-name"><div class="session-title cloud-title"><span class="cloud-title-text">${escapeHTML(r.s)}</span></div><div class="jc-client">${escapeHTML(r.c)}</div></div>
        <div class="jc-right"><span class="cloud-date">${day(r)}</span></div>
      </div>`;
  const who = (r) => r.u ? jobWhoHTML(_assignName(x, r.u), r.u === _bizUid(), false) : '<div class="plan-none">Nobody yet</div>';
  // What it has got to, when that needs saying. V185.2 (Peter): a started one says so, and opens the job itself.
  const says = (r) => {
    const bits = [r.st ? `<span class="job-state is-done">${icon('check')} Started ${escapeHTML(_bizDay(r.st))}</span>` : '',
      !r.st && r.d && r.d < today ? '<span class="job-state is-need">Planned date has passed</span>' : '', r.f && !r.st ? `<span class="jc-note">Asset numbers from ${escapeHTML(r.f)}</span>` : ''].filter(Boolean);
    return bits.length ? `<div class="plan-says">${bits.join('')}</div>` : '';
  };
  const card = (r) => `<button class="session-card cloud-card job-card plan-card certs-card${r.st ? ' assign-done' : ''}" ${act(r)}><div class="session-info">${top(r)}<div class="jc-low">${who(r)}${says(r)}</div>${_assignNoteHTML(r.n)}</div></button>`;
  // One site, one day, several people (V186 2A): one card, a line for each. The same note is said once.
  const site = (g) => {
    const same = g.every(r => r.n === g[0].n);
    return `<div class="session-card cloud-card job-card plan-card assign-site"><div class="session-info">${top(g[0])}</div>
      ${g.map(r => `<button class="plan-row${r.st ? ' assign-done' : ''}" ${act(r)}><div class="plan-row-in">${who(r)}${says(r)}${same ? '' : _assignNoteHTML(r.n)}</div>${icon('chevron-right', 'ic-trail')}</button>`).join('')}
      ${same && g[0].n ? `<div class="plan-foot">${_assignNoteHTML(g[0].n)}</div>` : ''}</div>`;
  };
  const part = (id, title, cards, note) => cards.length ? `<h3 class="cloud-month" id="assign-${id}">${title}, ${cards.length}</h3>${note ? `<p class="muted pm-note">${note}</p>` : ''}${cards.join('')}` : '';
  const { groups, alone } = assignGroups(x.rows);
  out.push(part('none', 'To assign', alone.filter(r => !r.st && !r.u).map(card)));
  out.push(part('sites', 'Several engineers at one site', groups.map(site)));
  out.push(part('wait', 'Not started', alone.filter(r => !r.st && r.u).map(card)));
  out.push(part('done', 'Started in the last 30 days', alone.filter(r => r.st).sort((a, b) => b.st.localeCompare(a.st)).map(card), 'The engineer has these now. Tap one to see the job so far.'));
  if (x.rows.some(r => r.u && !r.st)) out.push('<p class="muted pm-note plan-end">An engineer sees a job the next time PATGo opens with a signal. There’s no alert yet.</p>');
  return out.join('');
}

// V186 (2A): jobs at the same client and site on the same day (or both any day) are one site's
// group: two or more. However they were planned, together or one at a time. Each keeps its own
// card, its own changes and its own cancel. In the order the list already has (soonest first).
function assignGroups(rows) {
  const key = (r) => [r.c, r.s].map(v => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase()).concat([r.d || '']).join('\u0001');
  const by = new Map();
  for (const r of rows) { const k = key(r); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  const groups = [], alone = [];
  for (const g of by.values()) { if (g.length > 1) groups.push(g); else alone.push(g[0]); }
  return { groups, alone: rows.filter(r => alone.includes(r)) };
}

// V185.2: a started one is a job now: the Cloud tab's look-only sheet, read on the tap. Its photos
// are counted by their ids alone, as the job list that usually says how many may not be held.
function assignJobLook(id) {
  if (_assignSheet && _assignSheet.dock) { officeDockLeave(() => assignJobLook(id)); return; }   // V194: in the place of the plan beside the table
  const org = assignOrg(), x = _assignOf(org), r = x.rows.find(v => v.id === id && v.st);
  if (!r || typeof _cloudLookStart !== 'function') return;
  const me = _bizUid(), row = { key: cloudRowKey({ user: r.u, id: r.j }, org), user: r.u, id: r.j, title: r.s, client: r.c, date: '', photos: 0,   // the test date is the job's to say (below), never the planned one
    mine: r.u === me,
    onPhone: r.u === me && (state.sessions || []).some(s => String(s && s.id) === r.j), who: { user: r.u, name: _assignName(x, r.u), left: !_assignPerson(x, r.u), you: r.u === me } };
  _cloudLookStart(row, org, 'planned');
  const look = state.cloudLook;
  return syncCloudJobPhotos(r.u, r.j).then((res) => {
    if (state.cloudLook !== look || !res.ok || !res.photos.length) return;
    look.row.photos = res.photos.length;
    renderCloudLookBody(look);
  });
}

// ---- planning or changing one -------------------------------------------------------------------
function _assignSites(org, client) {
  if (typeof placesOn === 'function' && placesOn(org)) return placesSiteNames(org, client);
  const c = (state.clients || []).find(k => String(k.name).trim().toLowerCase() === String(client || '').trim().toLowerCase());
  return (c ? sitesForClient(c.id) : (state.sites || [])).map(s => s.name);
}
function _assignOptions(names) { return Array.from(new Set(names)).slice(0, 500).map(n => `<option value="${escapeHTML(n)}"></option>`).join(''); }

// V190: `pre` — { c, s, d } from the Retests page's Plan this (a new plan only).
function assignEdit(id, pre) {
  const org = assignOrg(), x = _assignOf(org);
  const r = id ? x.rows.find(v => v.id === id && !v.st) : null;
  if (_assignSheet && _assignSheet.dock && !(id && !r)) {   // V194: another row, with one open beside the table
    if (_assignSheet.busy || (id && officeDockKey('plannedJobs') === id)) return;
    officeDockLeave(() => assignEdit(id, pre));
    return;
  }
  if (_assignSheet || (id && !r)) return;
  if (!x.ok) { showToast(x.loading ? 'Still reading the cloud.' : 'The planned jobs haven’t been read yet.'); return; }
  const shared = typeof placesOn === 'function' && placesOn(org), clients = shared ? placesClientNames(org) : sortedClients().map(c => c.name);
  const kit = typeof kitOf === 'function' ? kitOf(org) : null, presets = kit ? kit.presets : [];
  const p0 = (!r && pre && typeof pre === 'object') ? pre : {};
  const v = r || { id: _placesNewId(), o: org, v: 0, u: '', c: String(p0.c || ''), s: String(p0.s || ''), d: /^\d{4}-\d{2}-\d{2}$/.test(String(p0.d || '')) ? p0.d : '', p: '', f: '', n: '' };
  const opt = (val, label, on) => `<option value="${escapeHTML(val)}"${on ? ' selected' : ''}>${escapeHTML(label)}</option>`;
  const me = _assignOpen(r ? 'Change planned job' : 'Plan a job', r ? r.id : 'new');
  me.row = v;
  me.new = !r;
  me.people = x.people.map(p => p.u);   // V186: the ticks, by id (no class lookups: MAP rule 3's in-place edits find them so)
  const pname = (p) => p.n + (p.u === _bizUid() ? ' (you)' : '');
  // V186 (1A): a new one ticks any number of people, each with their own first asset number;
  // one already planned is one person's, so it keeps the single choice.
  const who = r ? `<label class="label" for="as-who">Who</label>
      <select class="input" id="as-who">${opt('', 'Nobody yet (To assign)', !v.u)}${x.people.map(p => opt(p.u, pname(p), p.u === v.u)).join('')}</select>`
    : `<p class="label" id="as-who-head">Who</p>
      <p class="muted pm-note">Tick one or more. Each gets their own job. Tick nobody to keep it under To assign.</p>
      <div class="assign-picks" id="as-who-list">${x.people.map(p => `<div class="assign-pick">
        <label class="assign-pick-row"><input type="checkbox" class="as-pick" id="as-who-${escapeHTML(p.u)}" value="${escapeHTML(p.u)}"><span class="assign-pick-name">${escapeHTML(pname(p))}</span><span class="assign-saved" id="as-saved-${escapeHTML(p.u)}" hidden>${icon('check')} Saved</span></label>
        <input class="input assign-pick-first" id="as-first-${escapeHTML(p.u)}" maxlength="${ASSIGN_FIRST_MAX}" placeholder="First asset number (optional)" aria-label="First asset number for ${escapeHTML(p.n)}" autocomplete="off" autocapitalize="characters" hidden>
      </div>`).join('')}</div>`;
  me.show(r ? 'Planned job' : 'Plan a job', `
      ${who}
      <label class="label" for="as-client">Client</label>
      <input class="input" id="as-client" list="as-clients" maxlength="${ASSIGN_NAME_MAX}" value="${escapeHTML(v.c)}" placeholder="e.g. Acme Ltd" autocomplete="off">
      <datalist id="as-clients">${_assignOptions(clients)}</datalist>
      <label class="label" for="as-site">Site</label>
      <input class="input" id="as-site" list="as-sites" maxlength="${ASSIGN_NAME_MAX}" value="${escapeHTML(v.s)}" placeholder="e.g. Unit 4, Head Office" autocomplete="off">
      <datalist id="as-sites">${_assignOptions(_assignSites(org, v.c))}</datalist>
      <label class="label" for="as-date">Planned for <span class="hint">(optional)</span></label>
      <input class="input input-date" id="as-date" type="date" value="${escapeHTML(v.d)}">
      <p class="muted pm-note">The certificate shows the day testing starts, not this date.</p>
      ${presets.length ? `<label class="label" for="as-preset">Quick Pick preset <span class="hint">(optional)</span></label>
      <select class="input" id="as-preset">${opt('', 'Leave it to the engineer', !v.p)}${presets.map(p => opt(p.id, p.n, p.id === v.p)).join('')}</select>` : ''}
      <label class="label" for="as-first" id="as-first-label">First asset number <span class="hint">(optional)</span></label>
      <input class="input" id="as-first" maxlength="${ASSIGN_FIRST_MAX}" value="${escapeHTML(v.f)}" placeholder="Leave blank for the engineer to fill in" autocomplete="off" autocapitalize="characters">
      <label class="label" for="as-note">Note to the engineer <span class="hint">(never printed)</span></label>
      <textarea class="textarea" id="as-note" rows="3" maxlength="${ASSIGN_NOTE_MAX}" placeholder="e.g. Ask for Dave, gate code">${escapeHTML(v.n)}</textarea>
      ${r ? `<button class="link-btn danger" id="as-cancel" style="margin-top:12px">${icon('trash-2')} Cancel this job…</button>` : ''}`,
  '<p class="pm-note pm-error" id="assign-error" role="status" hidden></p><button class="btn-primary" id="as-save"></button>');
  const el = (k) => document.getElementById(k);
  const label = () => {
    const n = r ? (el('as-who').value ? 1 : 0) : _assignPicked(me).length;
    el('as-save').textContent = me.busy ? 'Saving…' : (r && el('as-who').value === v.u ? 'Save' : (n > 1 ? `Give one to each (${n})` : (n ? 'Give it to them' : (r ? 'Take it back' : 'Save to To assign'))));
    el('as-save').disabled = me.busy;
  };
  me.label = label;
  label();
  // V194: what is in the boxes, to tell whether anything was typed.
  const boxes = ['as-client', 'as-site', 'as-date', 'as-preset', 'as-first', 'as-note', 'as-who'].concat(r ? [] : me.people.map(u => 'as-first-' + u));
  const now = () => JSON.stringify([boxes.map(k => (el(k) ? String(el(k).value || '') : '')), r ? [] : _assignPicked(me)]), was = now();
  me.typed = () => now() !== was;
  // V198: opened from a person — their box is ticked, and can be unticked like any other.
  if (!r && p0.u && el('as-who-' + p0.u)) { el('as-who-' + p0.u).checked = true; _assignPickChanged(p0.u); }
  if (r) el('as-who').addEventListener('change', label);
  else for (const u of me.people) { const b = el('as-who-' + u); if (b) b.addEventListener('change', () => _assignPickChanged(u)); }
  el('as-client').addEventListener('input', () => { el('as-sites').innerHTML = _assignOptions(_assignSites(org, el('as-client').value)); });
  el('as-save').addEventListener('click', () => assignSave());
  if (r) el('as-cancel').addEventListener('click', () => assignCancelAsk());
}

// ⚠ The sheet stays, with what was typed, until the cloud has answered. `me.row.id` is the
// same on every try, so one saved twice (an answer lost on the way) is still one job.
function assignSave() {
  const me = _assignSheet, v = me && me.row;
  if (!v || me.busy) return Promise.resolve(false);
  const el = (k) => document.getElementById(k), clean = (k) => String(el(k).value || '').replace(/\s+/g, ' ').trim();
  if (me.new) return _assignSaveNew(me, v);
  const d = { u: el('as-who').value, c: clean('as-client'), s: clean('as-site'), d: el('as-date').value, p: el('as-preset') ? el('as-preset').value : v.p, f: clean('as-first'), n: String(el('as-note').value || '').trim() };
  if (!d.c || !d.s) return Promise.resolve(_assignSay(!d.c && !d.s ? 'Enter a client and a site.' : (d.c ? 'Enter a site.' : 'Enter a client.')));
  if (_assignNumberBad(d.f)) return Promise.resolve(_assignSay('That asset number is too long.'));
  const twice = _assignSameFirst(v, d, [{ u: d.u, f: d.f }]);
  if (twice && me.sameOk !== twice.key) return _assignSameAsk(me, twice);
  return _assignCall(me, 'assign_save', { o: v.o, entry: v.id, seen: v.v, d }, (data) => {
    const row = _assignRow(data), x = _assignOf(v.o);
    if (!row) return;
    x.rows = x.rows.filter(q => q.id !== row.id).concat([row]).sort((a, b) => (a.d || '9').localeCompare(b.d || '9'));
    x.stamp = '';
    if (typeof placesOn === 'function' && placesOn(v.o)) placesLearn(v.o, row.c, row.s);   // somewhere new: on the shared list, as New job does
    const name = row.u ? _assignName(x, row.u) : '';
    const gave = `Given to ${row.u === _bizUid() ? 'you' : name}`;
    if (row.u && row.u !== v.u) sayCard('send', gave, row.s, gave);   // V220
    else showToast(!row.u ? 'Saved under To assign' : 'Saved');
    if (row.u === _bizUid() || v.u === _bizUid()) _bizClient().then((c) => assignRead(c, _bizUid())).catch(() => false);   // one of my own: on (or off) this device now
  });
}

// ---- V186: a new plan, for nobody, one person or several -----------------------------------------
// Ticked, in the list's order (each is one planned job). Done ones count: they are on the page now.
function _assignPicked(me) { return (me.people || []).filter((u) => { const b = document.getElementById('as-who-' + u); return !!(b && b.checked); }); }
// A tick shows that person's own first number box. Going from nobody to one person carries
// what was typed in the To assign box across, and back; the box itself shows only for nobody.
function _assignPickChanged(u) {
  const me = _assignSheet;
  if (!me || !me.new) return;
  const el = (k) => document.getElementById(k), b = el('as-who-' + u), box = el('as-first-' + u), all = el('as-first');
  if (!b) return;
  const picked = _assignPicked(me);
  if (box) box.hidden = !b.checked;
  if (b.checked && picked.length === 1 && box && !box.value && all.value) { box.value = all.value; all.value = ''; }
  if (!b.checked && !picked.length && box && box.value && !all.value) { all.value = box.value; box.value = ''; }
  all.hidden = el('as-first-label').hidden = picked.length > 0;
  me.label();
}
// ⚠ One id per choice, kept for the sheet's life: a try again after a lost answer sends the same
//   planned job, never a second. The first choice keeps the id the sheet opened with (V185).
function _assignIdFor(me, key) {
  me.ids = me.ids || {};
  if (!me.ids[key]) { me.ids[key] = me.rowUsed ? _placesNewId() : me.row.id; me.rowUsed = true; }
  return me.ids[key];
}
// V219 (R122 3A): two people starting from one number at one site. Their numbers would clash, and a repeated
// number blocks the combined certificate. Asked once, never refused. Counted: the ones on this sheet and any
// planned there and not started, whichever day. `key` remembers what was said yes to: another number asks again.
function _assignSameFirst(v, at, jobs) {
  const same = (a, b) => String(a || '').replace(/\s+/g, ' ').trim().toLowerCase() === String(b || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const x = _assignOf(v.o), own = new Set(jobs.map(j => j.u)), all = jobs.filter(j => j.f);
  if (!all.length) return null;
  const there = x.rows.filter(r => r.id !== v.id && !r.st && r.f && !own.has(r.u) && same(r.c, at.c) && same(r.s, at.s)).map(r => ({ u: r.u, f: r.f, was: true }));
  for (const j of all) {
    const who = all.concat(there).filter(q => same(q.f, j.f));
    if (who.length > 1) return { f: j.f, who: who.map(q => !q.u ? 'a job still to assign' : (q.u === _bizUid() ? 'you' : _assignName(x, q.u))), key: JSON.stringify([j.f.toLowerCase(), who.map(q => q.u)]) };
  }
  return null;
}
function _assignSameAsk(me, twice) {
  const n = twice.who, list = n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0];
  openConfirmSheet({
    title: 'The same first number?',
    message: `${list.charAt(0).toUpperCase() + list.slice(1)} would start from ${twice.f} at this site, so their asset numbers will clash. A combined certificate can’t be made while a number is there twice.`,
    confirmLabel: 'Use it anyway', cancelLabel: 'Go back', danger: false,
    onConfirm: () => { if (_assignSheet !== me) return; me.sameOk = twice.key; assignSave(); },
  });
  return Promise.resolve(false);
}
function _assignSaveNew(me, v) {
  const el = (k) => document.getElementById(k), clean = (k) => String((el(k) && el(k).value) || '').replace(/\s+/g, ' ').trim();
  const base = { c: clean('as-client'), s: clean('as-site'), d: el('as-date').value, p: (el('as-preset') || { value: v.p }).value, n: String(el('as-note').value || '').trim() };
  if (!base.c || !base.s) return Promise.resolve(_assignSay(!base.c && !base.s ? 'Enter a client and a site.' : (base.c ? 'Enter a site.' : 'Enter a client.')));
  me.done = me.done || {};
  const picked = _assignPicked(me), keys = picked.length ? picked : [''];
  const jobs = keys.map(u => ({ u, f: clean(u ? 'as-first-' + u : 'as-first') }));
  if (jobs.some(j => _assignNumberBad(j.f))) return Promise.resolve(_assignSay('That asset number is too long.'));
  const todo = jobs.filter(j => !me.done[j.u]);
  const twice = _assignSameFirst(v, base, jobs);
  if (twice && me.sameOk !== twice.key) return _assignSameAsk(me, twice);
  if (!todo.length) { me.close(); assignPaint(); return Promise.resolve(true); }
  const offline = _bizOffline();
  if (offline) return Promise.resolve(_assignSay('You need a signal for this. Nothing has been saved.'));
  me.busy = true; _assignSay(''); me.label();
  const x = _assignOf(v.o), mine = _bizUid();
  let fault = null;
  // One at a time, so a refusal stops the rest and says exactly who has one and who hasn't.
  const step = (i) => i >= todo.length || fault ? Promise.resolve() : _bizClient()
    .then((c) => c.rpc('assign_save', { o: v.o, entry: _assignIdFor(me, todo[i].u), seen: 0, d: { u: todo[i].u, c: base.c, s: base.s, d: base.d, p: base.p, f: todo[i].f, n: base.n } }))   // V185's shape, key for key
    .then((res) => {
      if (!res || res.error) throw (res && res.error) || new Error('no answer');
      const row = _assignRow(res.data);
      if (!row) throw new Error('no answer');
      x.rows = [row].concat(x.rows.filter(q => q.id !== row.id)).sort((a, b) => (a.d || '9').localeCompare(b.d || '9'));
      x.stamp = '';
      me.done[todo[i].u] = row.id;
    }).catch((e) => { fault = e; }).then(() => step(i + 1));
  return step(0).then(() => {
    me.busy = false;
    const got = jobs.filter(j => me.done[j.u]);
    if (got.length && typeof placesOn === 'function' && placesOn(v.o)) placesLearn(v.o, base.c, base.s);   // somewhere new: on the shared list, as New job does
    if (got.some(j => j.u === mine)) _bizClient().then((c) => assignRead(c, mine)).catch(() => false);   // one of my own: on this device now
    assignPaint();
    if (!fault) {
      me.close();
      const one = jobs.length === 1 ? jobs[0].u : null;
      const gave = jobs.length > 1 ? `Given to ${jobs.length} engineers` : (one ? `Given to ${one === mine ? 'you' : _assignName(x, one)}` : '');
      if (gave) sayCard('send', gave, base.s, gave);   // V220
      else showToast('Saved under To assign');
      return true;
    }
    if (_assignSheet !== me) { showToast('Not every planned job was saved. Check Planned Jobs.'); return false; }
    // Saved ones are fixed in place (the sheet has inputs: no render, MAP rule 3).
    for (const j of got) {
      const b = j.u && document.getElementById('as-who-' + j.u);
      if (!b) continue;
      b.disabled = true;
      const f = document.getElementById('as-first-' + j.u); if (f) f.disabled = true;
      const tag = document.getElementById('as-saved-' + j.u); if (tag) tag.hidden = false;
    }
    me.label();
    if (/patgo_assign_(started|gone|stale|who)/.test(_assignErr(fault))) assignListRead();   // theirs, under the sheet
    const names = (list) => list.map(j => j.u === mine ? 'you' : _assignName(x, j.u));
    const words = businessTeamError(fault);
    if (!got.length) return _assignSay(words);
    return _assignSay(`Saved for ${names(got).join(', ')}. Not yet for ${names(jobs.filter(j => !me.done[j.u])).join(', ')}: ${words} Try again to send the rest. Changes here won’t alter the ones already saved.`);
  });
}

function _assignCall(me, name, args, done) {
  if (_bizOffline()) return Promise.resolve(_assignSay('You need a signal for this. Nothing has been saved.'));
  me.busy = true; _assignSay(''); me.label();
  return _bizClient().then((c) => c.rpc(name, args)).then((res) => {
    if (!res || res.error) throw (res && res.error) || new Error('no answer');
    me.busy = false;
    me.close();
    done(res.data);
    assignPaint();
    return true;
  }).catch((e) => {
    me.busy = false;
    if (_assignSheet !== me) { showToast('That planned job wasn’t saved.'); return false; }
    me.label();
    const t = _assignErr(e);
    if (/patgo_assign_(started|gone|stale|who)/.test(t)) assignListRead();   // theirs, under the sheet
    return _assignSay(businessTeamError(e));
  });
}
function assignCancelAsk() {
  const me = _assignSheet, v = me && me.row;
  if (!v || me.busy) return;
  const x = _assignOf(v.o);
  if (!me.dock) me.close();   // V194: beside the table it stays, in case they keep the job
  openConfirmSheet({
    title: 'Cancel this job?',
    message: `“${v.s}” comes off Planned Jobs${v.u ? ` and ${v.u === _bizUid() ? 'your' : _assignName(x, v.u) + '’s'} phone` : ''}. If it’s already been started with no signal, the work is kept and it comes back here as started.`,
    confirmLabel: 'Cancel the job', cancelLabel: 'Keep it',
    onConfirm: () => _bizCall('assign_cancel', { o: v.o, entry: v.id }, 'You need a signal to cancel a job.').then((r) => {
      if (r === null) return assignListRead().then(() => false);
      x.rows = x.rows.filter(q => q.id !== v.id); x.stamp = '';
      if (me.dock) me.close();
      assignPaint();
      showToast('Job cancelled');
      if (v.u === _bizUid()) _bizClient().then((c) => assignRead(c, _bizUid())).catch(() => false);
      return true;
    }),
  });
}
