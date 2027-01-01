/*!
 * PATGo PWA — the automatic error report (V227)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== When PATGo goes wrong, PATGo is told ==============
// Agreed 26 Dec 2026 (1A 2A 3B 4A 5A 6A): signed in only; real failures only; ANONYMOUS; on to start,
// with a switch (Settings → About → Privacy); Peter is emailed about one that hasn't been seen before.
// bugreport.js recordBugError hands every failure it keeps to faultNote(). It is held here, sent by
// faultSend(), and counted by the cloud (supabase/v227-fault-report.sql).
// OPTIONAL SUBSYSTEM (MAP rule 6): every call into it is typeof-guarded; without it nothing is sent, and
// a problem is still kept for Report a problem, as before.
//
// ⚠ IT SAYS WHAT BROKE AND ON WHAT KIND OF DEVICE, NEVER WHO. No account, business, name, job, site or
//   asset number, no id for the device, and the day, never the time. A new thing in faultDevice() or in
//   what is sent goes in the SQL's own list too (it drops anything it doesn't know), in the words on the
//   Privacy page, and in the privacy policy.
// ⚠ IT CAN NEVER STOP, SLOW OR BREAK ANYTHING. Everything is inside a try; nothing waits for it; a fault
//   in here is dropped, never reported; and it stops listening after FAULT_MAX_NOTES in one opening.
// ⚠ This is one of the few things kept from an error path (bugreport.js says why that is careful): it
//   writes its own small key and no other, never a job.

const FAULT_KEEP = 10;             // problems remembered on this device, for Diagnostics
const FAULT_MAX_NOTES = 50;        // in one opening: one that repeats on a timer mustn't write for ever
const FAULT_HOLD_DAYS = 30;        // one that couldn't be sent is let go after this
const FAULT_BOOT_MS = 20 * 1000;   // well clear of the start and the first sync
let _faults = null, _faultNotes = 0, _faultBusy = null, _faultTimer = null, _faultUpAt = 0;

// { list: [{ s, k, m, w, v, at, n, tk, r }], q: [what is still to go], sent: { signature: day } }
// r: '' only kept here, 'wait' still to go, 'sent'.
function _faultStore() {
  if (_faults) return _faults;
  let v = null;
  try { v = JSON.parse(localStorage.getItem(FAULTS_KEY) || 'null'); } catch (e) { v = null; }
  const rows = (a) => (Array.isArray(a) ? a : []).filter((x) => x && typeof x === 'object' && typeof x.s === 'string' && typeof x.m === 'string');
  const sent = {}, raw = v && v.sent && typeof v.sent === 'object' ? v.sent : {};
  for (const s of Object.keys(raw)) if (raw[s] === todayISO()) sent[s] = raw[s];   // yesterday's may be said again
  _faults = { list: rows(v && v.list).slice(0, FAULT_KEEP), q: rows(v && v.q).slice(0, FAULT_KEEP), sent };
  return _faults;
}
function _faultKeep() {
  try { localStorage.setItem(FAULTS_KEY, JSON.stringify(_faults)); } catch (e) { /* storage full: held in memory */ }
}

// ---- the words ------------------------------------------------------------------------------------
// _scrubCustomerData takes out every name and number PATGo knows. Then whatever a browser may have quoted
// from the saved data itself: anything in double quotes; anything in single quotes that isn't a name out
// of our own code; an email address; any run of three figures or more.
function faultClean(text) {
  let s = _scrubCustomerData(String(text == null ? '' : text).slice(0, 400));
  s = s.replace(/["“][^"”]*(?:["”]|$)/g, '"…"')
    .replace(/(evaluating )?'([^']*)(?:'|$)/g, (all, ev, w) => (ev || /^(?:[a-z$_][\w$]*|pat:[a-z]+|)$/.test(w) ? (ev || '') + `'${w}'` : "'…'"))
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '…')
    .replace(/\d{3,}/g, '#');
  return s.replace(/\s+/g, ' ').trim().slice(0, 200);
}
// The same fault, whichever line it has moved to in another version.
function _faultSig(k, m, w) { return [k, m, String(w || '').split(':')[0]].join('|'); }

// A failure that isn't PATGo's: no signal, somebody's browser add-on, a request given up on purpose.
function _faultNotOurs(k, m, more) {
  if (k !== 'error' && k !== 'promise') return false;
  if (!(more && more.own)) return true;
  return /failed to fetch|load failed|networkerror|network ?connection|internet connection|timed? ?out|abort|script error/i.test(m);
}

// ---- noting one -----------------------------------------------------------------------------------
// e: { kind, message, where } as bugreport.js keeps it. more: { took: ms, own: thrown by PATGo's own file,
// plain: the words are our own, so there is nothing to take out }.
function faultNote(e, more) {
  try {
    if (_faultNotes >= FAULT_MAX_NOTES || !e || _faultNotOurs(e.kind, e.message, more)) return false;
    _faultNotes++;
    const st = _faultStore(), day = todayISO();
    const k = String(e.kind).slice(0, 12), m = more && more.plain ? String(e.message).slice(0, 200) : faultClean(e.message), w = String(e.where || '').slice(0, 60);
    const s = _faultSig(k, m, w), tk = more && more.took >= 0 ? Math.round(more.took / 100) / 10 : null;
    const i = st.list.findIndex((x) => x.s === s), had = i >= 0 ? st.list.splice(i, 1)[0] : null;
    const row = { s, k, m, w, v: APP_VERSION, at: new Date().toISOString(), n: had && had.v === APP_VERSION ? (had.n || 1) + 1 : 1, tk, r: had && had.v === APP_VERSION ? had.r : '' };
    st.list.unshift(row); st.list.length = Math.min(st.list.length, FAULT_KEEP);
    if (_faultMay(k) && st.sent[s] !== day && !st.q.some((x) => x.s === s && x.day === day) && st.q.length < FAULT_KEEP) {
      let p = ''; try { p = String(state.view || ''); } catch (e2) { /* before there is one */ }
      st.q.push({ s, k, m, w, v: APP_VERSION, p, tk, day });
      row.r = 'wait';
      faultSendSoon(2000);
    }
    _faultKeep();
    return true;
  } catch (e2) { return false; }
}
function _faultOn() { try { return state.faultsOn !== false && localStorage.getItem(FAULTS_ON_KEY) !== '0'; } catch (e) { return false; } }
function _faultUid() { try { return typeof cloudUserId === 'function' ? cloudUserId() : ''; } catch (e) { return ''; } }
// While PATGo is still opening nobody can say yet whether this device is signed in, so one of those is
// held, and dropped by faultBoot if it turns out not to be (1A).
function _faultMay(k) { return _faultOn() && (!!_faultUid() || k === 'start' || k === 'read'); }

// ---- the device -----------------------------------------------------------------------------------
// What bears on a fault and no more. An iPhone never says which model, and no longer which iOS; Android's
// Chrome and Edge give both when asked.
async function faultDevice() {
  const d = { dev: diagnosticsDevice(false), scr: '', mode: /^Installed/.test(_bugDisplayMode()) ? 'Home Screen' : 'Browser', text: normaliseTextSize(state.textSize), sig: navigator.onLine === false ? 'none' : 'yes' };
  try { d.scr = `${screen.width} × ${screen.height}`; } catch (e) { /* not said */ }
  try { d.mb = String(Math.round(getStorageStats().bytes / 1048576)); } catch (e) { /* not said */ }
  try {
    const u = navigator.userAgentData;
    if (u && u.platform === 'Android') { const h = await u.getHighEntropyValues(['model', 'platformVersion']); d.model = String(h.model || '').slice(0, 60); d.os = 'Android ' + String(h.platformVersion || '').split('.')[0]; }
  } catch (e) { /* not said */ }
  return d;
}

// ---- sending -------------------------------------------------------------------------------------
function faultSendSoon(ms) {
  try { if (_faultTimer) clearTimeout(_faultTimer); _faultTimer = setTimeout(() => { _faultTimer = null; faultSend(); }, ms); } catch (e) { /* the next opening */ }
}
function faultSend() {
  if (!_faultBusy) _faultBusy = _faultSendAll().catch(() => 0).then((n) => { _faultBusy = null; return n; });
  return _faultBusy;
}
async function _faultSendAll() {
  const st = _faultStore();
  if (!st.q.length || !_faultOn() || !_faultUid() || navigator.onLine === false) return 0;
  const c = await (typeof syncDataClient === 'function' ? syncDataClient() : cloudClient()), d = await faultDevice(), old = new Date(Date.now() - FAULT_HOLD_DAYS * 86400000).toISOString().slice(0, 10);
  let n = 0;
  for (const x of st.q.slice()) {
    if (!_faultOn()) break;   // switched off while it was going
    if (!(x.day < old)) {
      // ⚠ Cleaned again: one from a start that failed was noted before PATGo knew any names to take out.
      const res = await c.rpc('fault_report', { r: { k: x.k, m: x.k === 'start' || x.k === 'read' ? faultClean(x.m) : x.m, w: x.w, v: x.v, p: x.p, tk: x.tk, day: x.day, d } });
      if (!res || res.error) break;   // no signal, or no V227 SQL: kept for next time
      n++;
      if (x.day === todayISO()) st.sent[x.s] = x.day;
      for (const y of st.list) if (y.s === x.s) y.r = 'sent';
    }
    st.q = st.q.filter((y) => y !== x);
    _faultKeep();
  }
  return n;
}
// Called once by boot.js, last of all.
function faultBoot() {
  if (typeof cloudAvailable !== 'function' || !cloudAvailable()) return;
  setTimeout(() => { if (_faultStore().q.length && !_faultUid()) { _faults.q = []; for (const y of _faults.list) if (y.r === 'wait') y.r = ''; _faultKeep(); } else faultSend(); }, FAULT_BOOT_MS);
  try { window.addEventListener('online', () => faultSendSoon(3000)); } catch (e) { /* the next opening */ }
}

// ---- what the person sees ---------------------------------------------------------------------------
// 6A: on the message already shown. '' when nothing has been, or will be, sent.
function faultTold() {
  if (!_faultOn() || !_faultUid()) return '';
  const st = _faultStore();
  if (!st.list.length || !st.list[0].r) return '';
  return navigator.onLine === false && st.list[0].r === 'wait' ? 'PATGo will be told when there’s signal.' : 'PATGo has been told.';
}
// A failure caught where there is a message of its own: kept, sent, and the words to add to it.
function faultCaught(kind, err, name) {
  if (typeof recordBugError !== 'function') return '';
  recordBugError(kind, (name ? name + ': ' : '') + ((err && err.message) || err), bugErrorWhere(err), 0);
  const w = faultTold();
  return w ? ' ' + w : '';
}
// A tap that failed. Nobody can be written back to, as it doesn't say who, so it offers a way to.
function faultSay() {
  const told = faultTold();
  showActionToast([told, state.saveFailure ? '' : 'Your work is safe.'].filter(Boolean).join(' '), told ? 'Tell us more' : 'Tell us', () => { setView('settingsContact'); openBugSheet(); }, 8000, null, 'Something went wrong.');
}

// ---- the switch, and Diagnostics --------------------------------------------------------------------
function setFaults(on) {
  state.faultsOn = !!on;
  save();
  if (!on) { const st = _faultStore(); st.q = []; for (const y of st.list) if (y.r === 'wait') y.r = ''; _faultKeep(); }
  render();
}
// The last few on this device, newest first, whichever opening they were in.
function faultList() { return _faultStore().list; }
