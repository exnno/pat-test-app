/*!
 * PATGo PWA
 * V211 (December 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== PATGo PWA — V211 — The cloud ==============
// One small cloud at the top of the Jobs screen (and in the office's menu) that says how this
// device stands with the cloud, a short card in the middle of the screen when the signal goes or
// comes back, and a sheet when the cloud is tapped. In place of the TEST banner and of the shield
// each job card had (Peter, 25 Dec: "That was confusing").
//
// Optional (MAP rule 6): every call into it is typeof-guarded; without it there is no cloud, and
// nothing else changes. No storage key: all of it is worked out from sync.js's own records.
//
// ⚠ A tick means the cloud has TAKEN everything on this device (the push's own answer), never
//   just that there is signal.
// ⚠ Working it out reads every job's fingerprint, so it is never done while a page is being
//   drawn: cloudMarkHTML draws the last answer and cloudMarkSoon works out the next one after.
// ⚠ Never on the testing screen (R115 3A), and never a card over a form, a sheet or the keyboard.

const CLOUD_MARK_DELAY_MS = 120;        // after a draw or a sync, before it is worked out again
const CLOUD_NOTE_MS = 4000;             // how long the card stays
const CLOUD_NOTE_GAP_MS = 20 * 1000;    // signal that comes and goes: "No signal" at most this often
const CLOUD_TICK_MS = 2000;             // V211.1: how often an owed card is tried again
const CLOUD_OFF_WAIT_MS = 2500;         // a blink of the signal says nothing
const CLOUD_NET_FAILS = 2;              // this many syncs in a row that never got through = no signal

// kind → [icon, what VoiceOver says, the sheet's heading]
const CLOUD_MARKS = {
  look: ['cloud',       'checking',                       'Checking the cloud'],
  ok:   ['cloud-check', 'everything is safe',             'Everything is safe'],
  send: ['cloud-up',    'some work is still to be sent',  'Still to send'],
  off:  ['cloud-off',   'no signal',                      'No signal'],
  ask:  ['cloud-alert', 'something needs you',            'Something needs you'],
};

let _cmark = { kind: '', n: 0 };   // the last answer
let _cmTimer = null;
let _cmOffAt = 0;                  // when the signal was first seen to be gone
let _cmNoteAt = 0;                 // when a card about the signal last showed
let _cmOwed = false;               // said "sending": say so when it has all gone
let _cmToldOff = false;            // V211.1: the last thing said about the signal was "No signal"
let _cmAskDue = false;             // "Something needs you" not said yet
let _cmWasOff = false;             // the signal as last looked at (cloudMarkTick)
let _cmAway = false;               // something is over PATGo: Control Centre, another window
let _cmSheet = null;               // the open sheet's own redraw
let _cmSentHere = false;           // V220: Send now / Sync now tapped on this sheet: the tick when it is all safe

function _cloudMarkUid() { return typeof _syncCurrentUserId === 'function' ? _syncCurrentUserId() : ''; }

// { kind, n }, or null when there is no cloud here to speak of (signed out, another account's phone).
function cloudMarkState() {
  if (typeof syncActive !== 'function' || !syncActive()) return null;
  const sy = state.sync || {};
  // A practice (tour.js) has its own sample jobs and its own idea of what has been sent.
  if (typeof _tut !== 'undefined' && _tut) {
    const s = _tut.biz ? null : syncJobsSafety(false), n = s ? s.total - s.safe : 0;
    return { kind: n ? 'send' : 'ok', n };
  }
  const w = syncOwnerPending(_cloudMarkUid(), true);
  if (_syncOffline() || (sy.netFails || 0) >= CLOUD_NET_FAILS) return { kind: 'off', n: w.jobs };
  if (cloudMarkAsks().length) return { kind: 'ask', n: w.jobs };
  if (w.total) return { kind: w.unread && w.total === 1 ? 'look' : 'send', n: w.jobs };
  return { kind: 'ok', n: 0 };
}

// What only the person can settle, one line each.
function cloudMarkAsks() {
  const out = [], sy = state.sync || {};
  if (syncTooOld()) out.push('This PATGo is too old to sync. Update it to carry on.');
  if (sy.authFail) out.push('Your sign-in has lapsed. Sign out and back in.');
  if (syncPlanRefused()) out.push(syncPlanPausedWords());
  const held = syncHeldList().length, bad = syncUnsafeHereCount();
  if (held) out.push(held === 1 ? 'One thing changed in two places. Choose which to keep.' : `${held} things changed in two places. Choose which to keep.`);
  if (bad) out.push(bad === 1 ? 'One job can’t be sent.' : `${bad} jobs can’t be sent.`);
  return out;
}

// The jobs this device still has to send, by name, for the sheet.
function cloudMarkWaiting() {
  const s = syncJobsSafety(false);
  if (!s) return [];
  return (state.sessions || []).filter(x => { const r = s.map.get(String(x.id)); return r && /^(unsent|photos)$/.test(r.why); })
    .map(x => x.site || x.name || 'Untitled job');
}

// When this device last heard from the cloud, or got something to it. '' = never.
function cloudMarkLastAt() {
  const st = (typeof _tut !== 'undefined' && _tut) ? syncStatusSummary() : _syncStateFor(_cloudMarkUid());
  const at = [st.lastPullAt, st.lastPushAt].filter(Boolean).sort().pop() || '';
  return at;
}
// "Last synced now" / "at 10:42" / "yesterday at 16:05" / "on 23 Dec at 09:10" (Peter, 25 Dec: "if its now just say now").
function cloudMarkLastWords(now) {
  const at = cloudMarkLastAt(), t = at ? Date.parse(at) : NaN;
  if (!Number.isFinite(t)) return 'Not synced yet';
  const n = now || Date.now();
  if (n - t < 60 * 1000) return 'Last synced now';
  const d = new Date(t), time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(new Date(n)) - day(d)) / 86400000);
  if (days <= 0) return `Last synced at ${time}`;
  if (days === 1) return `Last synced yesterday at ${time}`;
  return `Last synced on ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} at ${time}`;
}

// ---- the cloud itself -------------------------------------------------------------------------
// where: '' the round button at the top of a page; 'menu' the line at the foot of the side menu.
function cloudMarkHTML(where) {
  if (typeof syncActive !== 'function' || !syncActive()) return '';
  let kind = _cmark.kind || (_syncOffline() ? 'off' : 'look');
  if (typeof _tut !== 'undefined' && _tut) kind = (cloudMarkState() || {}).kind || 'ok';
  const m = CLOUD_MARKS[kind];
  return where === 'menu'
    ? `<button class="office-link cloud-mark cloud-mark-line is-${kind}" id="cloud-mark" data-action="cloud-mark" data-kind="${kind}" aria-label="Cloud: ${m[1]}">${_cloudLinePic(kind)}<span>${m[2]}</span></button>`
    : `<button class="icon-btn cloud-mark is-${kind}" id="cloud-mark" data-action="cloud-mark" data-kind="${kind}" aria-label="Cloud: ${m[1]}">${icon(m[0])}</button>`;
}
// V220: the GO arrow in place of the cloud while there is something to send (motion.js, optional).
function _cloudPic(kind, as) { return (typeof moPicHTML === 'function' && as && moPicHTML(as)) || icon(CLOUD_MARKS[kind][0]); }
function _cloudLinePic(kind) { return _cloudPic(kind, kind === 'send' ? 'send' : ''); }
// Only the picture changes: the button stays, so a finger or VoiceOver on it isn't lost.
function _cloudMarkPaint() {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('cloud-mark');
  if (!el || (typeof _tut !== 'undefined' && _tut) || el.getAttribute('data-kind') === _cmark.kind) return;
  const m = CLOUD_MARKS[_cmark.kind], line = el.classList.contains('cloud-mark-line');
  Object.keys(CLOUD_MARKS).forEach(k => el.classList.remove('is-' + k));
  el.classList.add('is-' + _cmark.kind);
  el.setAttribute('data-kind', _cmark.kind);
  el.setAttribute('aria-label', 'Cloud: ' + m[1]);
  el.innerHTML = line ? _cloudLinePic(_cmark.kind) + `<span>${m[2]}</span>` : icon(m[0]);
}

function cloudMarkSoon() {
  if (_cmTimer) return;
  _cmTimer = setTimeout(() => { _cmTimer = null; cloudMarkCheck(); }, CLOUD_MARK_DELAY_MS);
}
function cloudMarkCheck() {
  try {
    if (typeof _tut !== 'undefined' && _tut) return;
    const s = cloudMarkState();
    if (!s) { _cmark = { kind: '', n: 0 }; _cmOffAt = 0; _cmOwed = _cmToldOff = _cmAskDue = false; return; }
    if (s.kind === 'off' && _cmark.kind && _cmark.kind !== 'off') {   // is it really gone, or a blink?
      const now = Date.now();
      if (!_cmOffAt) _cmOffAt = now;
      if (now - _cmOffAt < CLOUD_OFF_WAIT_MS) { setTimeout(cloudMarkCheck, CLOUD_OFF_WAIT_MS); return; }
    } else if (s.kind !== 'off') _cmOffAt = 0;
    const was = _cmark;
    _cmark = s;
    _cloudMarkPaint();
    if (_cmSheet) _cmSheet();
    _cloudMarkSay(was, s);
  } catch (e) { console.error('The cloud at the top couldn’t be worked out (non-fatal).', e); }
}

// ---- the card ---------------------------------------------------------------------------------
// Only what a person would want to know: the signal gone (when it goes, and on opening with none),
// the signal back, all of it sent after that, and something new that needs them. Logging an item
// and its sync a few seconds later say nothing: the cloud itself shows it.
// ⚠ V211.1 (Peter: "i cant actually recreate the middle popup even"): a card that couldn't be shown
//   there and then (Control Centre or Settings over PATGo, a sheet, typing, the testing screen) is
//   still OWED, and shows at the first chance if it is still true. It goes by what the person was
//   last TOLD, never by the moment it changed. "Back online" only follows a "No signal" they saw.
function _cloudMarkSay(was, s) {
  if (!s.kind || s.kind === 'look') return;
  const jobs = (n) => n === 1 ? '1 job' : `${n} jobs`;
  if (s.kind === 'off') { _cmOwed = false; if (!_cmToldOff) _cmToldOff = _cloudNoteSignal('off', 'No signal', 'Carry on. Work is saved on this device.'); return; }
  if (s.kind === 'ask') {
    if (was.kind && was.kind !== 'look' && was.kind !== 'ask') _cmAskDue = true;   // the first answer isn't news
    _cmOwed = false; _cmToldOff = false;
    if (_cmAskDue && cloudNoteShow('ask', 'Something needs you', 'Tap the cloud to see what.')) _cmAskDue = false;
    return;
  }
  _cmAskDue = false;
  if (_cmToldOff) {
    const sending = s.kind === 'send', words = !sending ? 'Everything is safe in the cloud.' : s.n ? `Sending ${jobs(s.n)} to the cloud.` : 'Sending your changes to the cloud.';
    if (cloudNoteShow(s.kind, 'Back online', words)) { _cmToldOff = false; _cmOwed = sending; }
    return;
  }
  if (s.kind === 'ok' && _cmOwed && cloudNoteShow('ok', 'All safe', 'Everything is in the cloud.')) _cmOwed = false;
}
function _cloudNoteSignal(kind, title, words) {
  const now = Date.now();
  if (_cmNoteAt && now - _cmNoteAt < CLOUD_NOTE_GAP_MS) return false;
  if (!cloudNoteShow(kind, title, words)) return false;
  _cmNoteAt = now;
  return true;
}
// Every couple of seconds while PATGo is on screen: has the signal changed without the phone saying
// so, and is a card owed? Nothing is counted here, so it costs nothing.
function cloudMarkTick() {
  if (document.visibilityState === 'hidden') return;
  const off = _syncOffline();
  if (off !== _cmWasOff) { _cmWasOff = off; cloudMarkSoon(); return; }
  _cloudMarkSay(_cmark, _cmark);
}
// A card is only shown on a page that has the cloud on it, with nothing open and nobody typing.
function cloudNoteMay() {
  if (typeof document === 'undefined' || document.visibilityState === 'hidden' || _cmAway || (typeof windowGone === 'function' && windowGone())) return false;
  if (typeof _tut !== 'undefined' && _tut) return false;
  if (typeof moOpeningOn === 'function' && moOpeningOn()) return false;   // V220: owed until the opening is over
  if (!document.getElementById('cloud-mark') || state.view === 'entry' || (state.newForm && state.newForm.show)) return false;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName || '')) return false;
  return !document.querySelector('.bulk-sheet, .fail-sheet, .modal-backdrop');
}
function cloudNoteShow(kind, title, words) {
  if (!cloudNoteMay()) return false;
  const last = cloudMarkLastWords();
  document.querySelectorAll('body > .cloud-note').forEach(el => el.remove());
  const el = document.createElement('div');
  el.className = 'cloud-note is-' + kind;
  el.setAttribute('aria-hidden', 'true');   // spoken through the announcer, as every toast is (V120)
  el.innerHTML = `${_cloudPic(kind, kind === 'send' ? 'send' : '')}<b>${escapeHTML(title)}</b><span>${escapeHTML(words)}</span><small>${escapeHTML(last)}</small>`;
  announce(`${title}. ${words} ${last}.`);
  document.body.appendChild(el);
  void el.offsetWidth;
  el.classList.add('is-on');
  setTimeout(() => { el.classList.remove('is-on'); setTimeout(() => el.remove(), 300); }, CLOUD_NOTE_MS);
  return true;
}

// ---- the sheet --------------------------------------------------------------------------------
function cloudMarkOpen() {
  if (typeof syncActive !== 'function' || !syncActive()) return;
  document.querySelectorAll('body > .cloud-note').forEach(el => el.remove());
  const { sheet, backdrop, cleanup } = _openSheet('The cloud');
  _cmSentHere = false;
  const shut = () => { _cmSheet = null; cleanup(); };
  sheet.id = 'cloud-sheet';
  let said = '';
  const draw = () => {
    if (_cmSheet && !document.body.contains(sheet)) { _cmSheet = null; return; }
    const html = cloudSheetHTML();
    if (html === said) return;
    said = html;
    sheet.innerHTML = html;
    const on = (id, fn) => { const b = document.getElementById(id); if (b) b.addEventListener('click', fn); };
    on('cloud-sheet-x', shut);
    on('cloud-sheet-go', () => { _cmSentHere = true; syncPush({ manual: true, pull: true }); draw(); });
    on('cloud-sheet-page', () => { shut(); state.settingsCategory = 'catCloud'; setView('cloudAccount'); });
  };
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  backdrop.addEventListener('click', () => { _cmSheet = null; });
  draw();
  _cmSheet = draw;
  focusSheetOpened(sheet);
  cloudMarkSoon();
}
function cloudSheetHTML() {
  const s = cloudMarkState() || { kind: 'look', n: 0 }, m = CLOUD_MARKS[s.kind], sy = state.sync || {}, busy = !!sy.busy;
  const names = cloudMarkWaiting(), asks = s.kind === 'ask' ? cloudMarkAsks() : [];
  const title = s.kind === 'send' && names.length ? `${names.length} job${names.length === 1 ? '' : 's'} still to send` : m[2];
  const words = { ok: 'Every job, photo and setting on this device is in the cloud.', look: 'One moment.',
    send: 'It goes by itself. You don’t need to wait.', off: 'Carry on testing. Your work is saved on this device and goes by itself when there’s signal.', ask: '' }[s.kind];
  const list = (names.length && s.kind !== 'ok') ? `${s.kind === 'send' ? '' : '<h4 class="cloud-sheet-h">Still to send</h4>'}<ul class="cloud-sheet-jobs">${names.slice(0, 5).map(x => `<li>${escapeHTML(x)}</li>`).join('')}${names.length > 5 ? `<li class="muted">and ${names.length - 5} more</li>` : ''}</ul>` : '';
  const go = s.kind === 'off' && _syncOffline() ? '' : `<button class="${s.kind === 'ask' ? 'btn-secondary' : 'btn-primary'}" id="cloud-sheet-go"${busy ? ' disabled' : ''}>${busy ? 'Syncing…' : (s.kind === 'send' ? 'Send now' : 'Sync now')}</button>`;
  const page = `<button class="${s.kind === 'ask' ? 'btn-primary' : 'btn-secondary'}" id="cloud-sheet-page">${s.kind === 'ask' ? 'See what it needs' : 'Sync settings'}</button>`;
  return `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header"><span class="fail-close-spacer"></span><h3 class="bulk-sheet-title">${escapeHTML(title)}</h3><button class="fail-close-btn" id="cloud-sheet-x" aria-label="Close">&times;</button></div>
    <div class="sheet-scroll cloud-sheet-body is-${s.kind}">
      ${_cloudPic(s.kind, busy ? 'send' : (_cmSentHere && s.kind === 'ok' ? 'tick' : ''))}
      ${words ? `<p>${words}</p>` : ''}${asks.map(a => `<p>${escapeHTML(a)}</p>`).join('')}
      ${list}
      ${sy.message && !busy && s.kind !== 'ok' ? `<p class="muted" role="status">${escapeHTML(sy.message)}</p>` : ''}
      <p class="cloud-sheet-last" id="cloud-sheet-last">${escapeHTML(cloudMarkLastWords())}</p>
    </div>
    <div class="sheet-pin cloud-sheet-btns">${s.kind === 'ask' ? page + go : go + page}</div>`;
}

// Called once by boot.js. The signal itself: sync.js runs on 'online'; going offline runs nothing.
function cloudMarkBoot() {
  if (typeof cloudAvailable !== 'function' || !cloudAvailable()) return;
  try {
    window.addEventListener('offline', cloudMarkSoon);
    window.addEventListener('online', cloudMarkSoon);
    const back = () => { _cmAway = false; cloudMarkSoon(); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden') { _cmAway = false; cloudMarkSoon(); } });
    window.addEventListener('blur', () => { _cmAway = true; });
    window.addEventListener('focus', back);
    window.addEventListener('pointerdown', () => { if (_cmAway) back(); }, { passive: true, capture: true });   // in case 'focus' never comes
    setInterval(cloudMarkTick, CLOUD_TICK_MS);
  } catch (e) { /* no window events: each sync and each page still asks */ }
}
