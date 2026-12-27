// ============== PATGo PWA — V203 — A business's testers ==============
// (c) 2026 Peter Birchley. All rights reserved.
//
// testers.js (Teams v2; R109 — Peter, 24 Dec: 1A 2A 3A 4A "but optional field" 5A 6A 7A 8A).
//
// OPTIONAL subsystem (MAP rule 6): every caller is typeof-guarded and nothing here can
// stop the app starting. Without it everyone uses their own testers — V202.
//
//   1A  a business keeps one list: each tester, its calibration, who has it.
//   2A  the Owner, a Team leader and the Office change it. 3A: anyone who tests there taps
//       "I have this one": no approval, it moves off whoever had it, signal or not.
//   5A  a new job for the business names the one the person has, else their own; Job
//       settings offers the business's first, then their own.
//   6A  calibration due within 30 days, or past: whoever has it, and those who run the business.
//   7A  past its date as a job is started: asked once, never in the way.
//   8A  the Owner is shown the testers their people had saved, and ticks the business's.
//
// ⚠ A JOB AND ITS TESTER. sess.instrumentId is the tester's id here exactly as it is for the
//   person's own (instruments.js). A business's tester ALSO leaves a copy in
//   sess.instrumentSnapshot as it is chosen (testerSnap): tier 2 of instrumentForSession, so
//   the job still knows it after it is taken off the list, on a phone that has left the
//   business, or on an older PATGo. Live details win while it is on the list; a LOCKED job
//   prints its own copy (V170), whatever happens here.
// ⚠ A person may have several: the one they took last is the one new jobs name.
//
// Kept on the phone (TESTERS_KEY): the lists as last read, with the cloud's stamp, and q:
// what was said with no signal. Never in a backup or a setup file.

const TESTERS_UPDATE_WORDS = 'The cloud needs updating before shared testers work (the V203 database update).';
const _TESTERS_MANAGE = ['owner', 'team_leader', 'office'];
const _TESTERS_NEED = 'You need a signal to change the testers.';

let _testersCache = { raw: undefined, rec: null };
let _testersBusy = false;
let _testersSetup = null;    // { org, uid, people, found, at } — read when the page of someone who may change it opens
let _testerForm = null;      // the open sheet: { org, id, rev, busy, close }

const _testerText = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const _testerDay = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

// A row from the cloud or the store, every field in its own shape (R64).
function _testerRow(r) {
  if (!r || typeof r !== 'object' || !businessValidId(r.o) || !businessValidId(r.id)) return null;
  const out = { o: r.o, id: r.id, mk: _testerText(r.mk, 80), md: _testerText(r.md, 80), sn: _testerText(r.sn, 60), cd: _testerDay(r.cd), cc: _testerText(r.cc, 80), du: _testerDay(r.du),
    h: businessValidId(r.h) ? r.h : '', hn: _testerText(r.hn, 80), ha: _bizIso(r.ha) || '', s: _testerText(r.s, 80), r: Number.isInteger(r.r) ? r.r : 0, b: _testerText(r.b, 80), a: _bizIso(r.a) || '' };
  return out.mk || out.md ? out : null;
}
function testersLoad() {
  let raw = null;
  try { raw = localStorage.getItem(TESTERS_KEY); } catch (e) { raw = null; }
  if (_testersCache.rec && _testersCache.raw === raw) return _testersCache.rec;
  let v = null;
  try { v = JSON.parse(raw || 'null'); } catch (e) { v = null; }
  const rec = { u: '', stamp: '', rows: [], q: [] };
  if (v && typeof v === 'object' && !Array.isArray(v) && typeof businessValidId === 'function') {
    rec.u = _testerText(v.u, 80);
    rec.stamp = _testerText(v.stamp, 80);
    rec.rows = (Array.isArray(v.rows) ? v.rows : []).map(_testerRow).filter(Boolean);
    rec.q = (Array.isArray(v.q) ? v.q : []).filter(x => x && businessValidId(x.o) && businessValidId(x.id) && x.at > 0).map(x => ({ o: x.o, id: x.id, on: x.on === true, at: x.at }));
  }
  _testersCache = { raw, rec };
  return rec;
}
function _testersSave(rec) {
  try { localStorage.setItem(TESTERS_KEY, JSON.stringify({ u: rec.u, stamp: rec.stamp, rows: rec.rows, q: rec.q })); return true; }
  catch (e) { return false; }
  finally { _testersCache = { raw: undefined, rec: null }; }
}
function _testersMine() {
  if (typeof businessList !== 'function') return null;
  const rec = testersLoad();
  return rec.u && rec.u === businessLoad().u ? rec : null;
}
function _testersBiz(org) { return businessList().find(b => b.id === org) || null; }

// A business's testers as this person knows them: what they said with no signal is laid over.
function testersOf(org) {
  const rec = _testersMine();
  if (!rec || !_testersBiz(org)) return [];
  return rec.rows.filter(r => r.o === org).map((r) => {
    const q = rec.q.find(x => x.id === r.id);
    if (!q) return r;
    return Object.assign({}, r, q.on ? { h: rec.u, hn: '', ha: new Date(q.at).toISOString() } : { h: '', hn: '', ha: '' });
  });
}
function testersOn(org) { return testersOf(org).length > 0; }
function testersMayManage(org) { const b = _testersBiz(org); return !!b && _TESTERS_MANAGE.indexOf(b.role) !== -1; }
function _testerTests(org) { const b = _testersBiz(org); return !!b && b.role !== 'office'; }

// In the shape instruments.js uses, so everything that takes one of the person's own takes this.
function _testerAsInst(r) {
  return Object.assign({ id: r.id, make: r.mk, model: r.md, calDate: r.cd, calCertNo: r.cc, calDue: r.du }, r.sn ? { serial: r.sn } : {});
}
// Any business's tester by its id, or null.
function testerFind(id) {
  const rec = id ? _testersMine() : null, r = rec ? rec.rows.find(x => x.id === id) : null;
  return r ? _testerAsInst(r) : null;
}
// The one this person has: the last they took. Null when they have none of the business's.
function testerHeld(org) {
  const rec = _testersMine();
  if (!rec) return null;
  const mine = testersOf(org).filter(r => r.h === rec.u).sort((a, b) => (Date.parse(b.ha) || 0) - (Date.parse(a.ha) || 0));
  return mine.length ? _testerAsInst(mine[0]) : null;
}
// One of the person's own that the business has taken a copy of (8A): not offered or warned about twice.
function testerCovers(id, org) {
  const rec = id ? _testersMine() : null;
  return !!rec && rec.rows.some(r => r.s === id && (!org || r.o === org) && _testersBiz(r.o));
}

// ---- a job and its tester ----------------------------------------------------------------
function testerJobOrg(sess) {
  if (!sess || sess[DEMO_SESSION_FLAG] || (typeof _tut !== 'undefined' && _tut) || typeof businessList !== 'function') return '';   // the example and the tutorials: never
  if (businessValidId(sess.businessId)) return sess.businessId;
  const d = businessDefault();
  return d ? d.id : '';
}
// The tester a job with none of its own named goes by (5A).
function testerForJob(sess) { const org = testerJobOrg(sess); return org ? testerHeld(org) : null; }
// The copy a job keeps of a business's tester. Anything else is left alone.
function testerSnap(sess) {
  const inst = sess && sess.instrumentId ? testerFind(sess.instrumentId) : null;
  if (inst && !findInstrument(sess.instrumentId)) sess.instrumentSnapshot = instrumentSnapshotOf(inst);
  return sess;
}
// A job just made: the business's tester this person has, in place of their own.
function testerStamp(sess) {
  const inst = testerForJob(sess);
  if (inst) { sess.instrumentId = inst.id; testerSnap(sess); }
  return sess;
}
// For the pickers: { name, list } of the job's business, those this person has first. Null: none.
function testersForPicker(sess) {
  const org = testerJobOrg(sess), rec = org ? _testersMine() : null, rows = rec ? testersOf(org) : [];
  if (!rows.length) return null;
  const mine = (r) => (r.h === rec.u ? 0 : 1);
  return { org, name: businessLabel(_testersBiz(org)), list: rows.slice().sort((a, b) => mine(a) - mine(b)).map(r => Object.assign(_testerAsInst(r), { mine: r.h === rec.u })) };
}
// 7A: the tester a new job for `org` would name is past its calibration date: the words, or null.
function testerStartGap(org) {
  if (!_testersMine()) return null;   // business.js is optional: nothing of it is asked for first
  const id = businessValidId(org) ? org : (typeof businessDefault === 'function' && businessDefault() || {}).id;
  if (!id || !testersOn(id)) return null;
  const inst = testerHeld(id) || activeInstrument(), st = calibrationStatusFor(inst);
  if (!st || st.status !== 'overdue') return null;
  return { title: 'Tester out of calibration', message: `${instrumentLongName(inst)} was due calibration on ${formatDate(inst.calDue)}. Its dates print on the certificate. To use another one, go to Settings → Engineer & Tester.` };
}

// ---- calibration due (6A) ------------------------------------------------------------------
function _testerHolder(r) { const rec = _testersMine(); return !r.h ? '' : (rec && r.h === rec.u ? 'you' : (r.hn || 'someone')); }
// What this person should hear about: { inst, st, name, org } — theirs, and all of a business they run.
function testersFlagged() {
  const rec = _testersMine(), out = [];
  if (!rec) return out;
  businessList().forEach((b) => testersOf(b.id).forEach((r) => {
    const boss = testersMayManage(b.id), mine = r.h === rec.u, inst = _testerAsInst(r), st = calibrationStatusFor(inst);
    if ((!boss && !mine) || !st || st.status === 'ok') return;
    const who = _testerHolder(r);
    out.push({ inst, st, org: b.id, name: instrumentDisplayName(inst) + (!mine && who ? ` (${who} has it)` : '') });
  }));
  return out;
}
function testersDue(org) { return testersMayManage(org) ? testersFlagged().filter(f => f.org === org).length : 0; }

// ---- "I have this one" (3A): signal or not ----------------------------------------------------
function testersHave(id, on) {
  const org = _testersUI().org, rec = _testersMine(), r = rec && testersOf(org).find(x => x.id === id);
  if (!r || !_testerTests(org)) return Promise.resolve(false);
  if (!on && r.h !== rec.u) return Promise.resolve(false);
  _testersSave({ u: rec.u, stamp: rec.stamp, rows: rec.rows, q: rec.q.filter(x => x.id !== id).concat({ o: org, id, on, at: Date.now() }) });
  render();
  if (_bizOffline()) { showToast('Saved. It’s sent when there’s a signal.'); return Promise.resolve(true); }
  return _bizClient().then((c) => testersSend(c, _bizUid(), true)).catch(() => false);
}
function testersOwed() { const rec = _testersMine(); return !!rec && rec.q.length > 0; }
function _testersCode(err) {
  const m = /patgo_tester_([a-z_]+)/.exec([err && err.message, err && err.hint, err && err.details].map(x => String(x || '')).join(' '));
  return m ? m[1] : '';
}
// The cloud's own row in place of the one held; no row: it is gone. ⚠ The stamp goes with it.
function _testersPut(id, row, sent) {
  const rec = testersLoad(), got = row ? _testerRow(row) : null;
  const rows = got ? (rec.rows.some(x => x.id === id) ? rec.rows.map(x => (x.id === id ? got : x)) : rec.rows.concat(got)) : rec.rows.filter(x => x.id !== id);
  return _testersSave({ u: rec.u, stamp: '', rows, q: sent ? rec.q.filter(x => !(x.id === id && x.at === sent.at)) : rec.q });
}
// Everything said, one at a time. `say`: they are looking at it. Never rejects.
function testersSend(c, uid, say) {
  if (_testersBusy) return Promise.resolve(false);
  _testersBusy = true;
  const skip = new Set();
  let left = 60;
  const step = () => {
    const rec = _testersMine();
    if (!rec || rec.u !== uid || left-- <= 0) return Promise.resolve(true);
    const x = rec.q.find(y => !skip.has(y.id + y.at));
    if (!x) return Promise.resolve(true);
    return Promise.resolve(c.rpc('tester_hold', { o: x.o, entry: x.id, who: x.on ? uid : null, ago: Math.max(0, Math.round((Date.now() - x.at) / 1000)) })).then((res) => {
      if (!res || res.error) {
        const code = _testersCode(res && res.error);
        if (!code || code === 'signed_out') { if (say && res && res.error) showToast(testersErrorWords(_testersErrText(res.error)) || 'Saved. It’s sent when there’s a signal.'); return false; }   // it waits
        if (code === 'plan') { skip.add(x.id + x.at); return step(); }   // that business's waits; the others go
        const held = rec.rows.find(r => r.id === x.id);
        _testersPut(x.id, code === 'gone' ? null : held, x);
        if (code === 'gone') showToast('That tester has been taken off the list.');
        return step();
      }
      const d = res.data && typeof res.data === 'object' ? res.data : {}, row = _testerRow(d.row);
      _testersPut(x.id, row || rec.rows.find(r => r.id === x.id), x);
      if (d.changed === true && row && row.h && row.h !== uid) showToast(`${row.hn || 'Someone else'} has ${instrumentDisplayName(_testerAsInst(row))} now.`);
      return step();
    });
  };
  return Promise.resolve().then(step).catch(() => false).then((ok) => { _testersBusy = false; _testersRepaint(); return ok; });
}

// ---- reading --------------------------------------------------------------------------------------
// With the businesses (business.js businessRead): what this phone owes, then the lists. A
// project without the V203 SQL, or a failed read, changes nothing.
function testersRead(c, uid) {
  if (!uid || uid !== businessLoad().u) return Promise.resolve(false);
  return testersSend(c, uid).then(() => {
    const old = testersLoad();
    return c.rpc('business_testers', { have: old.u === uid ? old.stamp : '' });
  }).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (!d || typeof d !== 'object' || d.same === true || !Array.isArray(d.rows)) return false;
    const now = testersLoad();
    _testersSave({ u: uid, stamp: _testerText(d.stamp, 80), rows: d.rows.map(_testerRow).filter(Boolean), q: now.u === uid ? now.q : [] });
    _testersRepaint();
    return true;
  });
}
// Only the businesses I'm in, as rulesKeep. ⚠ The stamp goes with a row taken off.
function testersKeep() {
  const rec = testersLoad();
  if (!rec.u) return false;
  const mine = rec.u === businessLoad().u ? new Set(businessList().map(b => b.id)) : new Set();
  const rows = rec.rows.filter(r => mine.has(r.o)), q = rec.q.filter(x => mine.has(x.o));
  if (rows.length === rec.rows.length && q.length === rec.q.length) return false;
  _testersSave({ u: rec.u, stamp: '', rows, q });
  return true;
}
function _testersRepaint() {
  if (['businessTesters', 'cloudBusiness'].indexOf(state.view) === -1) return;
  if (typeof _syncRepaintApp === 'function') _syncRepaintApp(); else render();
}
function testersRefresh() {
  const uid = _bizUid();
  if (!uid || _bizOffline()) return Promise.resolve(false);
  return _bizClient().then((c) => testersRead(c, uid)).catch(() => false);
}
// Who can be given one, and the testers people had saved: only for those who may change the list.
function _testersSetupOf(org) { return _testersSetup && _testersSetup.org === org && _testersSetup.uid === _bizUid() ? _testersSetup : null; }
function testersSetupRead(org) {
  const uid = _bizUid();
  if (!uid || !testersMayManage(org) || _bizOffline()) return Promise.resolve(false);
  return _bizClient().then((c) => c.rpc('testers_setup', { o: org })).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (!d || !Array.isArray(d.people) || !Array.isArray(d.found)) { if (res && res.error) _testersUI().error = testersErrorWords(_testersErrText(res.error)); _testersRepaint(); return false; }
    _testersUI().error = '';
    _testersSetup = { org, uid, people: d.people.filter(p => p && businessValidId(p.u)).map(p => ({ u: p.u, n: _testerText(p.n, 80) || 'No name yet' })),
      found: d.found.filter(f => f && businessValidId(f.u) && typeof f.id === 'string' && f.id).map(f => ({ u: f.u, n: _testerText(f.n, 80) || 'No name yet', id: f.id, use: f.use === true, mk: _testerText(f.mk, 80), md: _testerText(f.md, 80), sn: _testerText(f.sn, 60), du: _testerDay(f.du) })) };
    _testersRepaint();
    return true;
  }).catch(() => false);
}

// ---- where it shows -----------------------------------------------------------------------------------
// The businesses with a page: one with people that I can set up, or any that has a list.
function testersBusinesses() {
  if (typeof businessList !== 'function') return [];
  return businessList().filter(b => testersOn(b.id) || (b.n > 1 && testersMayManage(b.id)));
}
function _testersUI() {
  if (!state.testersUI || typeof state.testersUI !== 'object') state.testersUI = { org: '', from: '', error: '' };
  return state.testersUI;
}
function _testersCount(n) { return n === 1 ? '1 tester' : `${n} testers`; }
function testersBizHTML(b, i) {
  if (!b || !testersBusinesses().some(x => x.id === b.id)) return '';
  const n = testersOf(b.id).length, due = testersDue(b.id);
  return `
        <div class="places-biz" id="biz-testers-${i}">
          <p class="muted">${n ? `${_testersCount(n)} on the shared list${due ? `, ${due} due calibration` : ''}` : 'No shared testers yet. Keep one list of the business’s testers, their calibration and who has each one.'}</p>
          <button class="backup-action-btn" data-action="testers-open" data-arg="${escapeHTML(b.id)}">Testers ›</button>
        </div>`;
}
// On the person's own Engineer & Tester page.
function testersNoteHTML() {
  if (typeof _tut !== 'undefined' && _tut) return '';
  return testersBusinesses().map((b) => {
    const on = testersOn(b.id), name = escapeHTML(businessLabel(b)), held = testerHeld(b.id);
    if (!on || !_testerTests(b.id)) return '';
    return `
      <div class="info-card kit-note" id="testers-note">
        <p class="muted">${held ? `New jobs for ${name} use <strong>${escapeHTML(instrumentLongName(held))}</strong>, one of its testers.` : `${name} has a list of its own testers. Tap the one you have, and new jobs for ${name} use it. Until then they use yours.`}</p>
        <button class="link-btn" data-action="testers-open" data-arg="${escapeHTML(b.id)}">${held ? 'Change tester' : 'See its testers'} ›</button>
      </div>`;
  }).join('');
}

function testersOpen(org) {
  const ui = _testersUI();
  if (typeof businessValidId !== 'function' || !businessValidId(org)) return;
  if (state.view !== 'businessTesters') ui.from = state.view;
  ui.org = org; ui.error = '';
  setView('businessTesters');
  testersRefresh();
  testersSetupRead(org);
}
function testersBack() { const from = _testersUI().from; setView(['settingsUser', 'sessions', 'today'].indexOf(from) !== -1 ? from : 'cloudBusiness'); }

function _testerCardHTML(r, manage, tests) {
  const inst = _testerAsInst(r), rec = _testersMine(), mine = r.h === rec.u, who = _testerHolder(r), day = r.h && r.ha ? _bizDay(r.ha) : '', wait = rec.q.some(x => x.id === r.id);
  const text = `<span class="instrument-head-text">
            <span class="instrument-head-name">${escapeHTML(instrumentDisplayName(inst))}${mine ? ' <span class="instrument-badge">You have it</span>' : ''}</span>
            ${r.sn ? `<span class="instrument-head-sub">Serial number ${escapeHTML(r.sn)}</span>` : ''}
            <span class="instrument-head-sub">${r.du ? `Calibration due ${escapeHTML(formatDate(r.du))}` : 'No calibration date'}${_calChipHTML(calibrationStatusFor(inst))}</span>
            <span class="instrument-head-sub">${mine ? `Yours${day ? ` since ${escapeHTML(day)}` : ''}` : who ? `${escapeHTML(who)} has it${day ? `, since ${escapeHTML(day)}` : ''}` : 'Nobody has it'}${wait ? ' · waiting for a signal' : ''}</span>
          </span>`;
  return `
      <div class="instrument-card${mine ? ' active' : ''}" id="tester-${escapeHTML(r.id)}">
        ${manage ? `<button class="instrument-head" data-action="tester-edit" data-arg="${escapeHTML(r.id)}">${text}<span class="instrument-head-chevron">${icon('chevron-right')}</span></button>` : `<div class="instrument-head tester-look">${text}</div>`}
        ${tests ? `<div class="instrument-head-actions"><button class="link-btn" data-action="${mine ? 'tester-drop' : 'tester-take'}" data-arg="${escapeHTML(r.id)}">${mine ? 'I haven’t got it any more' : 'I have this one'}</button></div>` : ''}
      </div>`;
}
function renderBusinessTesters() {
  const ui = _testersUI(), org = ui.org, b = typeof businessList === 'function' ? _testersBiz(org) : null;
  if (!b) {
    return `
    <div class="screen" id="testers-page">
      ${renderSettingsSubHeader('Testers')}
      ${emptyStateHTML('briefcase', 'Nothing to show', 'You’re not in that business on this device any more.')}
    </div>`;
  }
  const rows = testersOf(org), manage = testersMayManage(org), tests = _testerTests(org), name = escapeHTML(businessLabel(b)), rec = _testersMine();
  const mine = rec ? rows.filter(r => r.h === rec.u) : [], rest = rows.filter(r => mine.indexOf(r) === -1), set = _testersSetupOf(org), found = manage && set ? set.found.length : 0;
  const card = (r) => _testerCardHTML(r, manage, tests);
  return `
    <div class="screen" id="testers-page">
      ${renderSettingsSubHeader('Testers')}
      <div class="settings-section">
        <p class="muted" style="margin-top:0" id="testers-intro">${rows.length ? `The testers ${name} owns.${tests ? ' Tap “I have this one” when you pick one up: new jobs for the business then name it. It moves off whoever had it.' : ''}${manage ? ' Tap one to change its details or who has it.' : ''}`
    : manage ? `Keep one list of the testers ${name} owns: their calibration, and who has each one. Whoever has a tester is warned 30 days before it’s due, and so are you.` : `${name} has no shared testers. New jobs use your own.`}</p>
        ${ui.error ? `<p class="muted" id="testers-error" role="status">${escapeHTML(ui.error)}</p>` : ''}
      </div>
      ${found ? `<div class="info-card kit-note" id="testers-found"><p class="muted">Your people have saved ${_testersCount(found)} of their own. Tick the ones ${name} owns to put them on this list.</p><button class="btn-secondary" id="testers-share" data-action="testers-share">Choose testers…</button></div>` : ''}
      ${rows.length || manage ? `<div class="settings-section" id="testers-list">
        ${rows.length ? `<h2 class="h2">${_testersCount(rows.length)}</h2>` : ''}
        ${mine.concat(rest).map(card).join('')}
        ${manage ? '<button class="btn-secondary kit-add" id="tester-add" data-action="tester-add">+ Add tester</button>' : ''}
      </div>` : ''}
      ${tests && rows.length ? '<p class="muted" id="testers-own">You can still use your own: choose it in a job’s settings.</p>' : ''}
    </div>`;
}

// ---- changing it (2A) ----------------------------------------------------------------------------------
function _testerSheet(title, body, foot) {
  const { sheet, backdrop, cleanup } = _openSheet(title);
  const me = { busy: false };
  me.close = () => { if (_testerForm === me) _testerForm = null; cleanup(); };
  backdrop.addEventListener('click', () => { if (_testerForm === me) _testerForm = null; });
  _testerForm = me;
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
      <button class="fail-close-btn" id="tester-close" aria-label="Close">&times;</button>
    </div>
    <div class="sheet-scroll" id="tester-body">${body}</div>
    <div class="sheet-pin" id="tester-foot"><p class="pm-note pm-error" id="tester-error" role="status" hidden></p>${foot}</div>`;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  document.getElementById('tester-close').addEventListener('click', me.close);
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
  return me;
}
function _testerSay(w) { const el = document.getElementById('tester-error'); if (el) { el.textContent = w; el.hidden = !w; } return false; }
function _testerBusy(me, on) { me.busy = on; const b = document.getElementById('tester-save'); if (b) b.disabled = on; }

// `id` '' = a new one.
function testerEdit(id) {
  const org = _testersUI().org, r = id ? testersOf(org).find(x => x.id === id) : null;
  if (!testersMayManage(org) || _testerForm || (id && !r)) return;
  const v = r || { mk: '', md: '', sn: '', cd: '', cc: '', du: '', h: '', r: null }, set = _testersSetupOf(org), people = set ? set.people.slice() : [];
  if (v.h && !people.some(p => p.u === v.h)) people.unshift({ u: v.h, n: _testerHolder(v) === 'you' ? 'You' : _testerHolder(v) });
  const field = (k, label, extra) => `
      <label class="label" for="tester-${k}">${label}</label>
      <input class="input${extra && extra.indexOf('date') !== -1 ? ' input-date' : ''}" id="tester-${k}" value="${escapeHTML(v[k])}" autocomplete="off" ${extra || ''}>`;
  const me = _testerSheet(r ? 'Tester' : 'Add tester', `
      ${field('mk', 'Manufacturer', 'maxlength="80" placeholder="e.g. Megger, Seaward, Kewtech"')}
      ${field('md', 'Model', 'maxlength="80" placeholder="e.g. PAT250, Apollo 600, KT77"')}
      ${field('sn', 'Serial number (optional)', 'maxlength="60" autocapitalize="characters"')}
      <p class="muted pm-note">Tells two the same apart, and prints on certificates when it’s filled in.</p>
      ${field('cd', 'Last calibration date', 'type="date"')}
      ${field('cc', 'Calibration certificate number', 'maxlength="80"')}
      ${field('du', 'Next calibration due', 'type="date"')}
      <label class="label" for="tester-h">Who has it</label>
      <select class="input" id="tester-h"><option value="">Nobody</option>${people.map(p => `<option value="${escapeHTML(p.u)}"${p.u === v.h ? ' selected' : ''}>${escapeHTML(p.n)}</option>`).join('')}</select>
      ${r && r.b ? `<p class="muted pm-note" id="tester-by">Last changed by ${escapeHTML(r.b)}${_bizDay(r.a) ? ' · ' + escapeHTML(_bizDay(r.a)) : ''}</p>` : ''}
      <p class="muted pm-note">Finished jobs keep the calibration they were tested with.</p>
      ${r ? '<button class="link-btn danger" id="tester-remove">Take off the list…</button>' : ''}`,
  '<button class="btn-primary" id="tester-save">Save</button>');
  Object.assign(me, { org, id: r ? r.id : newTesterId(), rev: r ? r.r : null, was: v.h });
  document.getElementById('tester-save').addEventListener('click', () => testerSaveGo(me));
  if (r) document.getElementById('tester-remove').addEventListener('click', () => testerRemove(me, r));
}
// The phone's own id for a new one, so a second try after a lost answer is the same tester.
function newTesterId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}
function testerSaveGo(me) {
  if (!me || me.busy || _testerForm !== me) return Promise.resolve(false);
  const g = (k) => { const el = document.getElementById('tester-' + k); return el ? String(el.value || '').trim() : ''; };
  const d = { mk: g('mk'), md: g('md'), sn: g('sn'), cd: g('cd'), cc: g('cc'), du: g('du') }, h = g('h');
  if (!d.mk && !d.md) return Promise.resolve(_testerSay('Add a manufacturer or model first.'));
  if (d.cd && d.du && d.du < d.cd) return Promise.resolve(_testerSay('The next calibration is before the last one. Check the dates.'));
  if (h !== me.was) d.h = h;   // ⚠ only when it was changed here: somebody may have picked it up meanwhile
  _testerSay('');
  _testerBusy(me, true);
  return _bizCall('tester_save', { o: me.org, entry: me.id, d, was: me.rev }, _TESTERS_NEED).then((r) => {
    _testerBusy(me, false);
    if (!r || typeof r !== 'object') return false;
    const row = _testerRow(r.row);
    if (row) _testersPut(row.id, row);
    if (r.changed === true) { me.close(); render(); showToast(`${row && row.b ? row.b : 'Someone'} changed this tester just before you. Here it is now.`); return false; }
    me.close(); render(); showToast(me.rev === null ? 'Tester added' : 'Tester saved');
    return true;
  }, () => { _testerBusy(me, false); return false; });
}
function testerRemove(me, r) {
  openConfirmSheet({
    title: 'Take it off the list?',
    message: `${instrumentLongName(_testerAsInst(r))} goes for everyone in ${businessLabel(_testersBiz(me.org))}. Jobs that used it keep their own copy of its details, so their certificates stay right.`,
    confirmLabel: 'Take off',
    onConfirm: () => _bizCall('tester_remove', { o: me.org, entry: r.id }, _TESTERS_NEED).then((ok) => {
      if (ok === null) return false;
      _testersPut(r.id, null);
      me.close(); render(); showToast('Taken off the list');
      return true;
    }),
  });
}

// 8A: nothing ticked to start: the Owner says which are the business's.
function testersShare() {
  const org = _testersUI().org, b = _testersBiz(org), set = _testersSetupOf(org);
  if (!b || b.role !== 'owner' || !set || !set.found.length || _testerForm) return;
  const me = _testerSheet('Choose testers', `
      <p class="muted pm-note">Tick the ones ${escapeHTML(businessLabel(b))} owns. A copy goes on the list, and whoever uses one now is shown as having it. Leave out any that belong to the engineer.</p>
      ${set.found.map((f, i) => `<label class="rules-tick" id="tester-found-${i}"><input type="checkbox" id="tester-tick-${i}"> <span>${escapeHTML([f.mk, f.md].filter(Boolean).join(' '))}${f.sn ? ` <span class="muted">(${escapeHTML(f.sn)})</span>` : ''}<br><span class="muted">${escapeHTML(f.n)}${f.use ? ' uses this one' : ''}${f.du ? ` · due ${escapeHTML(formatDate(f.du))}` : ''}</span></span></label>`).join('')}`,
  '<button class="btn-primary" id="tester-save">Add to the list</button>');
  me.org = org;
  document.getElementById('tester-save').addEventListener('click', () => testersShareGo(me, set.found));
}
function testersShareGo(me, found) {
  if (me.busy || _testerForm !== me) return Promise.resolve(false);
  const list = found.filter((f, i) => { const el = document.getElementById('tester-tick-' + i); return el && el.checked; }).map(f => ({ u: f.u, id: f.id }));
  if (!list.length) return Promise.resolve(_testerSay('Tick at least one.'));
  _testerBusy(me, true);
  return _bizCall('testers_share', { o: me.org, list }, _TESTERS_NEED).then((r) => {
    _testerBusy(me, false);
    if (!r || typeof r !== 'object') return false;
    me.close();
    return Promise.all([testersRefresh(), testersSetupRead(me.org)]).then(() => { render(); showToast(`${_testersCount(Number(r.added) || 0)} added`); return true; });
  }, () => { _testerBusy(me, false); return false; });
}

function _testersErrText(e) { return [e && e.message, e && e.code, e && e.hint, e && e.details].map(x => String(x || '')).join(' '); }
// The database's refusals in plain words (business.js businessTeamError). '' = not ours.
function testersErrorWords(t) {
  const s = String(t || '');
  if (/(tester_save|tester_hold|tester_remove|testers_setup|testers_share|business_testers)/.test(s) && /PGRST202|Could not find the function|does not exist/i.test(s)) return TESTERS_UPDATE_WORDS;
  if (/patgo_tester_gone/.test(s)) return 'That tester has been taken off the list.';
  if (/patgo_tester_same/.test(s)) return 'That one is already on the list: the same make, model and serial number.';
  if (/patgo_tester_full/.test(s)) return 'The list is full (200 testers). Take some off first.';
  if (/patgo_tester_who/.test(s)) return 'They don’t test for this business any more. Choose somebody else.';
  if (/patgo_tester_role/.test(s)) return 'Only the Owner, a Team leader or the Office can change the testers.';
  if (/patgo_tester_plan/.test(s)) return 'This business’s PATGo plan has ended, so its testers can’t be changed.';
  if (/patgo_tester_/.test(s)) return 'That didn’t go through. Check it and try again.';
  return '';
}
