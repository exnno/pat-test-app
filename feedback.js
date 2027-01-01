/*!
 * PATGo PWA
 * v22 (June 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== PATGo PWA — v22 — Feedback ==============
// Toast + haptic / visual flash / sound feedback. Self-contained.
// V120: the screen-reader announcer. V123: where focus lands after a redraw.

// ---------- V120: screen-reader announcements (1A) ----------
// One permanent live region, #sr-announcer in index.html, outside #app so
// render() never rebuilds it. ⚠ WHY NOT role="status" ON EACH TOAST (the
// pre-V120 way): a live region created at the same moment as its text is
// often not read by VoiceOver on iPhone — it has to exist BEFORE the text
// changes. So every spoken message comes through here instead.
// The text is cleared, then set a moment later, so the same message twice in a
// row ("Up to 4 photos per item") is still spoken the second time. Newest wins:
// a pending message is dropped if another arrives first.
// Invisible: the element is .sr-only, so nothing changes for sighted use.
// Built here if missing (an old cached index.html with new scripts) — fail soft.
let _announceTimer = null;
function announce(message) {
  const text = String(message ?? '').trim();
  if (!text) return;
  let el = document.getElementById('sr-announcer');
  if (!el) {
    try {
      el = document.createElement('div');
      el.id = 'sr-announcer';
      el.className = 'sr-only';
      el.setAttribute('aria-live', 'polite');
      el.setAttribute('aria-atomic', 'true');
      document.body.appendChild(el);
    } catch { return; }
  }
  if (_announceTimer) { clearTimeout(_announceTimer); _announceTimer = null; }
  el.textContent = '';
  _announceTimer = setTimeout(() => { el.textContent = text; _announceTimer = null; }, 60);
}

// ---------- V123: where VoiceOver lands after a redraw (1A 2A 3A) ----------
// render() rebuilds #app wholesale (MAP rule 2), so whatever VoiceOver was on is
// destroyed by nearly every tap and its cursor falls back to the top of the
// page. This puts it somewhere sensible again, at the end of every redraw:
//   • a tap that redraws the same screen  → back on the control that was tapped
//     (found again by id, else by data-action + data-arg + position);
//   • a move to another screen            → that screen's heading (#screen-title);
//   • a sheet that has just opened        → the sheet's title;
//   • a sheet that has just closed        → the control that opened it (3A);
//   • anything that LOGGED an item        → the screen heading (2A), never the
//     button — see FOCUS_LOG_ACTIONS;
//   • a control that has gone             → the screen heading.
// 1A: on for everyone. It is invisible because nothing scrolls (preventScroll)
// and a heading shows no ring ([tabindex="-1"]:focus in styles.css); a button
// focused after a TAP gets no ring either (that is :focus-visible's job).
//
// ⚠ NEVER A TEXT FIELD. Focusing one raises the keyboard. _focusIsTextField()
// refuses them as targets; a field that already holds the cursor (paired
// scanner mode, the name sheet, Other fail reason) is left alone.
// ⚠ WHY LOGGING BUTTONS NEVER HOLD FOCUS (2A): a hardware scanner in keyboard
// mode types into whatever has focus. Its Enter is swallowed only when the burst
// passes as a scan, and a SPACE inside a barcode is never swallowed (scanner.js:
// character keys are never preventDefaulted) — either one on a focused PASS
// button presses it, and logs a second item nobody tested. A heading cannot be
// pressed. This holds for the FAIL button after a cancelled fail sheet too.
// ⚠ ORDER at the end of render(): this runs BEFORE focusAssetForScan(), so
// paired scanner mode still wins and puts the cursor in the asset box.
const FOCUS_LOG_ACTIONS = ['log-pass', 'log-fail', 'copy-last', 'multipick-fire'];
// A tap whose action did not redraw (Quick Pick repaints in place) must not
// steer a LATER redraw it had nothing to do with (a sync, a photo landing).
const FOCUS_TAP_MS = 2000;
// V129 (1A): a control whose own action swaps it for something else. + New job
// opens the form in its place, and the form's Cancel puts the button back; the
// tapped control has gone, so focus would fall to the screen heading and leave
// VoiceOver one swipe away. Tapped action → the id of what took its place.
// Only when the tapped control is truly gone, on the same screen, never a log
// action, never a text field (a heading or a button: no keyboard).
const FOCUS_STAND_INS = { 'new-session': 'nf-title', 'nf-cancel': 'new-session-btn' };
let _focusTap = null;            // the control the last tap / change landed on
let _focusBefore = null;         // what held focus when the current redraw began
let _focusOpener = null;         // what opened the sheet now showing
let _focusSheetWasOpen = false;  // a sheet was showing at the end of the last pass
let _focusLastView = null;
let _focusLogged = false;        // an item was logged since the last pass (2A)

function _focusIsTextField(el) {
  if (!el || !el.tagName) return false;
  const tag = String(el.tagName).toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (el.isContentEditable === true) return true;
  if (tag !== 'INPUT') return false;
  const type = String((el.getAttribute && el.getAttribute('type')) || el.type || 'text').toLowerCase();
  return ['checkbox', 'radio', 'button', 'submit', 'reset', 'range'].indexOf(type) === -1;
}

function _focusInSheet(el) {
  // One selector per call: the harness's stub DOM does not take selector lists.
  return !!(el && typeof el.closest === 'function' && (el.closest('.bulk-sheet') || el.closest('.fail-sheet')));
}

// What a control IS, in terms that survive the redraw. null for nothing useful.
function focusDescribe(el) {
  if (!el || el === document.body || el.nodeType !== 1) return null;
  const get = (k) => (el.getAttribute ? el.getAttribute(k) : null);
  const id = el.id || '';
  let kind = '', action = '';
  if (get('data-action')) { kind = 'data-action'; action = get('data-action'); }
  else if (get('data-change-action')) { kind = 'data-change-action'; action = get('data-change-action'); }
  if (!id && !kind) return null;
  const arg = get('data-arg') || '';
  let index = 0;
  if (!id && kind) {
    const same = _focusAll(kind).filter(x => x.getAttribute(kind) === action && (x.getAttribute('data-arg') || '') === arg);
    index = Math.max(0, same.indexOf(el));
  }
  return { id, kind, action, arg, index, inSheet: _focusInSheet(el), view: (typeof state === 'object' && state) ? state.view : '' };
}

function _focusAll(kind) {
  try { return Array.from(document.querySelectorAll('[' + kind + ']')); } catch (e) { return []; }
}

// Find a described control in the NEW markup. Never a text field (keyboard).
function focusFind(d) {
  if (!d) return null;
  let el = null;
  if (d.id) el = document.getElementById(d.id);
  if (!el && d.kind) {
    const same = _focusAll(d.kind).filter(x => x.getAttribute(d.kind) === d.action && (x.getAttribute('data-arg') || '') === d.arg);
    el = same[d.index] || null;
  }
  if (!el || _focusIsTextField(el)) return null;
  return el;
}

// Focus without scrolling (rule: a redraw keeps its place — render() decides
// scroll). A heading is not focusable until it has tabindex="-1"; the screen
// titles carry it in their markup, a sheet title gets it here. True if it took.
function _focusEl(el) {
  if (!el || typeof el.focus !== 'function' || el.disabled) return false;
  // Not natively focusable (a heading, a title span) → tabindex="-1": focusable
  // by script, never by Tab. styles.css drops the ring for exactly that.
  if (!el.hasAttribute('tabindex') && !/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/i.test(String(el.tagName || ''))) el.setAttribute('tabindex', '-1');
  try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { return false; } }
  return document.activeElement === el;
}

function focusScreenHeading() {
  return _focusEl(document.getElementById('screen-title'));
}

// V129 (1A): what took the tapped control's place (FOCUS_STAND_INS), or null.
function focusStandIn(d) {
  if (!d || d.kind !== 'data-action' || !Object.prototype.hasOwnProperty.call(FOCUS_STAND_INS, d.action)) return null;
  const el = document.getElementById(FOCUS_STAND_INS[d.action]);
  if (!el || _focusIsTextField(el)) return null;
  return el;
}

// V129 (2A): for markup rebuilt OUTSIDE render() — the certificate preview's
// quick-adjust chips (report.js rebuild). Puts focus back on the control just
// redrawn. Same rules as a redraw: no scroll, never a text field.
function focusControl(el) {
  if (!el || _focusIsTextField(el)) return false;
  return _focusEl(el);
}

// The sheet on top. A .bulk-sheet beats a .fail-sheet: the only time both show,
// the bulk one (a confirm, a photo strip) was opened over the fail sheet. The
// certificate preview (report.js) is full-screen but counts as a sheet here.
function _focusOpenSheet() {
  for (const cls of ['.bulk-sheet', '.fail-sheet', '.report-preview-sheet']) {
    let all = [];
    try { all = Array.from(document.querySelectorAll(cls)); } catch (e) {}
    if (all.length) return all[all.length - 1];
  }
  return null;
}

function _focusSheetTitle(sheet) {
  if (!sheet || typeof sheet.querySelector !== 'function') return false;
  for (const sel of ['.bulk-sheet-title', '.fail-sheet-title', '.report-preview-title', 'h3', 'h2']) {
    const t = sheet.querySelector(sel);
    if (t) return _focusEl(t);
  }
  return false;
}

// A field that already holds the cursor, and is still on the page, keeps it.
function _focusFieldHeld() {
  const ae = document.activeElement;
  if (!ae || ae === document.body || !_focusIsTextField(ae)) return false;
  if (ae.isConnected === false) return false;
  if (ae.id && document.getElementById(ae.id) !== ae) return false;
  return true;
}

// dispatch.js: the control a tap (or a change) landed on, before its action runs.
function focusNoteTap(el) { _focusTap = focusDescribe(el); if (_focusTap) _focusTap.at = Date.now(); }
// session.js noteLastLog(): every path that logs one item or a batch (2A).
function focusMarkLogged() { _focusLogged = true; }
// render() / refreshEntryAfterLog(): BEFORE #app is replaced, while the old
// control still exists. Lets a redraw nobody tapped for (sync, a timer, a body
// sheet's own button) put VoiceOver back where it was.
function focusBeforeRender() {
  const ae = document.activeElement;
  _focusBefore = (ae && ae !== document.body && !_focusIsTextField(ae)) ? focusDescribe(ae) : null;
}

// The decision, after the new markup is in. mode 'logged' = refreshEntryAfterLog.
// Returns what it did, for the harness: 'kept' | 'sheet' | 'control' | 'stand-in' | 'heading' | 'none'.
function focusAfterRender(mode) {
  const tap = (_focusTap && !(Date.now() - (_focusTap.at || 0) > FOCUS_TAP_MS)) ? _focusTap : null;
  const before = _focusBefore;
  const logged = _focusLogged || mode === 'logged';
  _focusTap = null; _focusBefore = null; _focusLogged = false;
  const view = (typeof state === 'object' && state) ? state.view : '';
  const viewChanged = _focusLastView !== null && view !== _focusLastView;
  _focusLastView = view;
  const isLog = (d) => !!(d && FOCUS_LOG_ACTIONS.indexOf(d.action) !== -1);

  const sheet = _focusOpenSheet();
  if (sheet) {
    const wasOpen = _focusSheetWasOpen;
    _focusSheetWasOpen = true;
    if (_focusFieldHeld()) return 'kept';
    if (!wasOpen) {
      _focusOpener = tap || before;
      return _focusSheetTitle(sheet) ? 'sheet' : 'none';
    }
    // The same sheet, repainted (a read-only sheet may render — MAP rule 3).
    const want = tap || before;
    if (want && want.inSheet && !isLog(want) && _focusEl(focusFind(want))) return 'control';
    return _focusSheetTitle(sheet) ? 'sheet' : 'none';
  }

  const closed = _focusSheetWasOpen;
  _focusSheetWasOpen = false;
  const opener = _focusOpener;
  if (closed) _focusOpener = null;
  if (_focusFieldHeld()) return 'kept';
  if (logged || viewChanged) return focusScreenHeading() ? 'heading' : 'none';
  const want = closed ? (opener || tap) : (tap || before);
  if (!want) {
    // A redraw nobody asked for, with nothing focused before it: leave
    // VoiceOver alone unless a sheet just went (its focus went with it).
    return closed && focusScreenHeading() ? 'heading' : 'none';
  }
  if (!isLog(want) && want.view === view && _focusEl(focusFind(want))) return 'control';
  // V129 (1A): gone because it was swapped for something — land on that.
  if (!isLog(want) && want.view === view && _focusEl(focusStandIn(want))) return 'stand-in';
  return focusScreenHeading() ? 'heading' : 'none';
}

// The sheets built OUTSIDE render() (this file's four, and a few elsewhere) are
// appended to <body> and removed by their own cleanup, so no redraw sees them
// come or go. Their builders call these two. Opened: after the caller's own
// focusInSheet(), so a sheet that put the cursor in a box keeps it.
function focusSheetOpened(sheet) {
  const tap = (_focusTap && !(Date.now() - (_focusTap.at || 0) > FOCUS_TAP_MS)) ? _focusTap : null;
  if (!_focusSheetWasOpen) _focusOpener = tap || focusDescribe(document.activeElement);
  _focusTap = null;
  _focusSheetWasOpen = true;
  if (_focusFieldHeld()) return 'kept';
  return _focusSheetTitle(sheet) ? 'sheet' : 'none';
}
function focusSheetClosed() {
  sheetForget();   // V216 (events.js)
  const next = _focusOpenSheet();
  if (next) return _focusSheetTitle(next) ? 'sheet' : 'none';
  _focusSheetWasOpen = false;
  const opener = _focusOpener;
  _focusOpener = null;
  if (opener && opener.view === ((typeof state === 'object' && state) ? state.view : '') && FOCUS_LOG_ACTIONS.indexOf(opener.action) === -1 && _focusEl(focusFind(opener))) return 'control';
  return focusScreenHeading() ? 'heading' : 'none';
}

let _toastTimer = null;
// V147: what to run when an action toast goes — timed out OR pushed off by the
// next toast — so an offer like Undo never outlives its button.
let _toastGone = null;
function _toastClearGone() {
  const g = _toastGone;
  _toastGone = null;
  if (typeof g === 'function') { try { g(); } catch (e) { /* the toast still goes */ } }
}
// V226 (t1): on the testing screen a message sits just above the Asset number box, over the "Item 41"
// line, not over Prev / New / Next. Measured, as that box is somewhere else in each layout; near the
// top of the screen if the page is scrolled past it. Nothing on the screen moves. Asked again after
// every redraw (render-core.js overlaysCarryOn), as a message can outlive the screen it was said on.
// Goes by the box being there, not state.view: the practice job draws the same screen from a state of its own.
// A pop-up's own rule (styles.css @@ V207) still wins, and so does a tutorial's card.
let _toastEl = null;
function toastPlace() {
  const el = _toastEl;
  if (!el) return;
  el.classList.remove('toast-item');
  const box = document.getElementById('f-asset');
  if (!box) return;
  const r = box.getBoundingClientRect();
  if (!r.width) return;
  el.style.setProperty('--toast-x', Math.round(r.left + r.width / 2) + 'px');
  el.style.setProperty('--toast-w', Math.round(r.width) + 'px');
  el.classList.add('toast-item');
  const h = el.offsetHeight, seen = (window.visualViewport && window.visualViewport.offsetTop) || 0;
  const top = Math.round(Math.max(seen + 8, r.top - 3 - h));
  el.style.setProperty('--toast-y', top + 'px');
  const card = document.getElementById('tut-card'), c = card && card.getBoundingClientRect();
  if (c && c.top < top + h && c.bottom > top) el.classList.remove('toast-item');
}
function showToast(message) {
  _toastClearGone();
  document.querySelectorAll('body > .toast').forEach(el => el.remove());
  if (_toastTimer) { clearTimeout(_toastTimer); _toastTimer = null; }
  const el = document.createElement('div');
  el.className = 'toast';
  // V120: spoken through the announcer, so the visible pop-up is hidden from
  // VoiceOver — otherwise a phone that DID catch it would say it twice.
  el.setAttribute('aria-hidden', 'true');
  announce(message);
  el.textContent = message;
  document.body.appendChild(el);
  _toastEl = el;
  toastPlace();
  // Force a reflow so the transition runs, then reveal.
  void el.offsetWidth;
  el.classList.add('toast-show');
  _toastTimer = setTimeout(() => {
    el.classList.remove('toast-show');
    setTimeout(() => { el.remove(); if (_toastEl === el) _toastEl = null; }, 250);   // wait out the fade-out transition
    _toastTimer = null;
  }, 1900);
}

// V147 (3A): a toast with one button — the Undo after a renumber. Stays for `ms`
// (long enough to read and reach); a tap runs `onTap` once and closes it; `onGone`
// runs when it goes WITHOUT the tap (timed out, or replaced by another toast).
// The toast lives on <body>, outside #app, so a render() never touches it — and
// the button carries its own listener (the app's delegation is on #app only).
// Unlike the plain toast it is NOT hidden from VoiceOver: the button must be
// reachable. The message is still spoken through the announcer.
// V227: `title`, if given, goes in front of the message in bold.
function showActionToast(message, label, onTap, ms, onGone, title) {
  _toastClearGone();
  document.querySelectorAll('body > .toast').forEach(el => el.remove());
  if (_toastTimer) { clearTimeout(_toastTimer); _toastTimer = null; }
  const el = document.createElement('div');
  el.className = 'toast toast-action' + (title ? ' toast-titled' : '');
  announce(title ? title + ' ' + message : message);
  const text = document.createElement('span');
  text.className = 'toast-text';
  text.setAttribute('aria-hidden', 'true');
  text.textContent = message;
  if (title) { const b = document.createElement('strong'); b.className = 'toast-title'; b.textContent = title; text.insertBefore(b, text.firstChild); }
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'toast-btn';
  btn.textContent = label;
  el.appendChild(text);
  el.appendChild(btn);
  document.body.appendChild(el);
  _toastEl = el;
  toastPlace();
  const close = () => {
    if (_toastTimer) { clearTimeout(_toastTimer); _toastTimer = null; }
    el.classList.remove('toast-show');
    setTimeout(() => { el.remove(); if (_toastEl === el) _toastEl = null; }, 250);
  };
  _toastGone = onGone || null;
  btn.addEventListener('click', () => {
    _toastGone = null;            // tapped — so not "gone without the tap"
    close();
    if (typeof onTap === 'function') onTap();
  });
  void el.offsetWidth;
  el.classList.add('toast-show');
  _toastTimer = setTimeout(() => {
    _toastTimer = null;
    _toastClearGone();
    close();
  }, (typeof ms === 'number' && ms > 0) ? ms : 6000);
}

// v40: in-app bottom-sheet dialogs replacing native prompt()/confirm() — those
// are unreliable in iOS PWAs (can fail to show, appear behind the app, or be
// suppressed), and on a destructive confirm a silent failure is a data-loss
// risk. These reuse the proven .bulk-sheet pattern ("Name this setup" was the
// template): a backdrop + bottom sheet, focus on open, backdrop/× to dismiss.
// Self-contained, no state, no re-render — purely transient overlay UI.

// Shared low-level builder. Returns { sheet, backdrop, cleanup }.
//
// v76: all three sheets built on this — confirm, name, info — now mark their
// message paragraph `.sheet-scroll` and pin whatever sits below it. ⚠ THE REASON
// IS NOT THAT ANY CURRENT CALLER OVERFLOWS. None does. The message is supplied by
// the CALLER, so its length is not a property of this file and cannot be checked
// here; the info sheet in particular is the app's error reporter, where a long
// message is the normal case rather than the odd one. This is the v11 welcome-list
// lesson applied before it bites: that list was safe when written and became
// unsafe when someone added a bullet.
// Note the flex-grow in .sheet-scroll cannot stretch a short message — the sheet
// is sized by its content up to the cap, so there is no free space to distribute.
function _openSheet(ariaLabel) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.style.zIndex = '300';
  const sheet = document.createElement('div');
  sheet.className = 'bulk-sheet';
  sheet.style.zIndex = '301';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', ariaLabel || 'Dialog');
  let done = false;
  function cleanup() {
    if (done) return;
    done = true;
    backdrop.remove();
    sheet.remove();
    focusSheetClosed();   // V123 (3A): back to the control that opened it
  }
  backdrop.addEventListener('click', cleanup);
  return { sheet, backdrop, cleanup };
}

// A destructive/confirm dialog. opts: { title, message, confirmLabel='Delete',
// cancelLabel='Cancel', danger=true, onConfirm }. onConfirm runs only on the
// confirm tap; dismissing (× / backdrop / Cancel) just closes and does nothing.
function openConfirmSheet(opts) {
  opts = opts || {};
  const title = opts.title || 'Are you sure?';
  const message = opts.message || '';
  const confirmLabel = opts.confirmLabel || 'Delete';
  const cancelLabel = opts.cancelLabel || 'Cancel';
  const danger = opts.danger !== false;
  const { sheet, backdrop, cleanup } = _openSheet(title);
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
      <button class="fail-close-btn" id="confirm-sheet-cancel" aria-label="Cancel">&times;</button>
    </div>
    ${message ? `<p class="sheet-scroll" style="margin:0 0 16px;font-size:0.875rem;line-height:1.5;color:var(--text-muted)">${escapeHTML(message)}</p>` : ''}
    <div class="sheet-pin" style="display:flex;gap:10px;margin-top:4px">
      <button class="btn-secondary" id="confirm-sheet-no">${escapeHTML(cancelLabel)}</button>
      <button class="${danger ? 'btn-danger' : 'btn-primary'}" id="confirm-sheet-yes" style="flex:1">${escapeHTML(confirmLabel)}</button>
    </div>
  `;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  const xBtn = document.getElementById('confirm-sheet-cancel');
  const noBtn = document.getElementById('confirm-sheet-no');
  const yesBtn = document.getElementById('confirm-sheet-yes');
  if (xBtn) xBtn.addEventListener('click', cleanup);
  if (noBtn) noBtn.addEventListener('click', cleanup);
  if (yesBtn) yesBtn.addEventListener('click', () => {
    cleanup();
    if (typeof opts.onConfirm === 'function') opts.onConfirm();
  });
  focusSheetOpened(sheet);   // V123 (3A)
}

// V91: a sheet of two or more choices plus Cancel — the confirm sheet's shape
// with a button per choice, stacked full width. opts: { title, message,
// choices: [{ label, style: 'primary'|'secondary'|'danger', onPick }],
// cancelLabel='Cancel', noCancel }. A pick closes the sheet first, then runs its
// onPick. V145: noCancel drops the Cancel button when a choice already says it
// (× and the backdrop still close, doing nothing).
function openChoiceSheet(opts) {
  opts = opts || {};
  const title = opts.title || 'Choose';
  const message = opts.message || '';
  const choices = Array.isArray(opts.choices) ? opts.choices : [];
  // V156: opts.lines — short lines shown one per row under the message (the
  // devices holding up an invite). Text only, escaped like the message.
  const lines = Array.isArray(opts.lines) ? opts.lines.filter(l => typeof l === 'string' && l) : [];
  const cls = (st) => st === 'danger' ? 'btn-danger' : (st === 'primary' ? 'btn-primary' : 'btn-secondary');
  const { sheet, backdrop, cleanup } = _openSheet(title);
  if (opts.over) { backdrop.style.zIndex = String(opts.over); sheet.style.zIndex = String(opts.over + 1); }   // V219: asked from a pop-up that is itself above the rest
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
      <button class="fail-close-btn" id="choice-sheet-cancel" aria-label="Cancel">&times;</button>
    </div>
    ${opts.pic && typeof moPicHTML === 'function' ? moPicHTML(opts.pic, 'mo-pic-sheet', 3300) : ''}
    ${message ? `<p class="sheet-scroll" style="margin:0 0 16px;font-size:0.875rem;line-height:1.5;color:var(--text-muted)">${escapeHTML(message)}</p>` : ''}
    ${lines.length ? `<ul class="sheet-scroll choice-sheet-lines" id="choice-sheet-lines">${lines.map(l => `<li>${escapeHTML(l)}</li>`).join('')}</ul>` : ''}
    <div class="sheet-pin" style="display:flex;flex-direction:column;gap:10px;margin-top:4px">
      ${choices.map((c, i) => `<button class="${cls(c.style)}" id="choice-sheet-${i}" style="width:100%">${escapeHTML(c.label || '')}</button>`).join('')}
      ${opts.noCancel ? '' : `<button class="btn-secondary" id="choice-sheet-no" style="width:100%">${escapeHTML(opts.cancelLabel || 'Cancel')}</button>`}
    </div>
  `;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  const x = document.getElementById('choice-sheet-cancel');
  const no = document.getElementById('choice-sheet-no');
  if (x) x.addEventListener('click', cleanup);
  if (no) no.addEventListener('click', cleanup);
  choices.forEach((c, i) => {
    const b = document.getElementById('choice-sheet-' + i);
    if (b) b.addEventListener('click', () => {
      cleanup();
      if (typeof c.onPick === 'function') c.onPick();
    });
  });
  focusSheetOpened(sheet);   // V123 (3A)
}

// A single-line name/text input dialog. opts: { title, blurb, value='',
// placeholder='', confirmLabel='Save', maxlength=60, onConfirm(value) }.
// V155: inputType: 'email' — the email keyboard, no capitals or corrections.
// onConfirm receives the trimmed value and is only called on the confirm tap
// (or Enter) with a non-empty value; an empty value shakes/keeps the sheet open.
function openNameSheet(opts) {
  opts = opts || {};
  const title = opts.title || 'Name';
  const blurb = opts.blurb || '';
  const value = opts.value || '';
  const placeholder = opts.placeholder || '';
  const confirmLabel = opts.confirmLabel || 'Save';
  const maxlength = opts.maxlength || 60;
  const { sheet, backdrop, cleanup } = _openSheet(title);
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
      <button class="fail-close-btn" id="name-sheet-cancel" aria-label="Cancel">&times;</button>
    </div>
    ${blurb ? `<p class="sheet-scroll" style="margin:0 0 12px;font-size:0.8125rem;line-height:1.5;color:var(--text-muted)">${escapeHTML(blurb)}</p>` : ''}
    <input aria-label="${escapeHTML(title)}" class="input sheet-pin" id="name-sheet-input" value="${escapeHTML(value)}" placeholder="${escapeHTML(placeholder)}" ${opts.inputType === 'email' ? 'type="email" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false"' : 'autocapitalize="on"'} autocomplete="off" maxlength="${maxlength}">
    <button class="btn-primary sheet-pin" id="name-sheet-save" style="margin-top:12px">${escapeHTML(confirmLabel)}</button>
    ${typeof opts.onDelete === 'function' ? `<button class="btn-secondary sheet-pin" id="name-sheet-delete" style="margin-top:10px;color:var(--fail-word)">${escapeHTML(opts.deleteLabel || 'Delete')}</button>` : ''}
  `;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  const cancelBtn = document.getElementById('name-sheet-cancel');
  const saveBtn = document.getElementById('name-sheet-save');
  const inp = document.getElementById('name-sheet-input');
  if (cancelBtn) cancelBtn.addEventListener('click', cleanup);
  function commit() {
    const v = inp ? inp.value.trim() : '';
    if (!v) { if (inp) focusInSheet(inp); return; }
    cleanup();
    if (typeof opts.onConfirm === 'function') opts.onConfirm(v);
  }
  if (saveBtn) saveBtn.addEventListener('click', commit);
  // V95.1: optional Delete under Save (the description list's fix sheet). The
  // sheet closes first; the caller asks for confirmation itself.
  const delBtn = document.getElementById('name-sheet-delete');
  if (delBtn) delBtn.addEventListener('click', () => { cleanup(); opts.onDelete(); });
  if (inp) {
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
    // v75: the worst case of the five — this focuses AND selects on open, so a
    // bare focus() here scrolled the document the instant the sheet appeared.
    focusInSheet(inp);
    try { inp.select(); } catch (e) {}
  }
  focusSheetOpened(sheet);   // V123 (3A) — after focusInSheet, so the box keeps the cursor
}

// v41: a stays-until-tapped info/error sheet, replacing the last native alert()s
// (import / restore / report errors). Unlike showToast (auto-fades in ~2s), an
// error MUST stay on screen until the user acknowledges it — so this is a sheet
// with a single button and NO timer. opts: { title, message, buttonLabel='OK',
// onClose }. Dismissing (button / × / backdrop) closes; onClose (if given) runs
// once on any dismissal.
function openInfoSheet(opts) {
  opts = opts || {};
  const title = opts.title || 'Notice';
  const message = opts.message || '';
  const buttonLabel = opts.buttonLabel || 'OK';
  const { sheet, backdrop, cleanup } = _openSheet(title);
  function close() {
    cleanup();
    if (typeof opts.onClose === 'function') opts.onClose();
  }
  // Backdrop tap should also fire onClose — _openSheet wired cleanup only, so
  // override it here for this sheet.
  backdrop.addEventListener('click', () => { if (typeof opts.onClose === 'function') opts.onClose(); });
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
      <button class="fail-close-btn" id="info-sheet-close" aria-label="Close">&times;</button>
    </div>
    ${message ? `<p class="sheet-scroll" style="margin:0 0 16px;font-size:0.875rem;line-height:1.5;color:var(--text-muted)">${escapeHTML(message)}</p>` : ''}
    <button class="btn-primary sheet-pin" id="info-sheet-ok">${escapeHTML(buttonLabel)}</button>
  `;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  const xBtn = document.getElementById('info-sheet-close');
  const okBtn = document.getElementById('info-sheet-ok');
  if (xBtn) xBtn.addEventListener('click', close);
  if (okBtn) okBtn.addEventListener('click', close);
  focusSheetOpened(sheet);   // V123 (3A)
}

// v9: confirm the migration prompt — sets the chosen name on the interim preset
// created during load(). If name is blank we keep the placeholder 'My items'.
function confirmMigrationPrompt() {
  const name = (state.migrationPrompt.name || '').trim();
  if (name) {
    const p = activePreset();
    if (p) p.name = name;
  }
  state.migrationPrompt = { show: false, name: '', items: [] };
  save();
  render();
}
// ---------- Feedback: haptics + visual flash + sound (v17) ----------
//
// Background: the app's only way to fire a haptic in an iOS PWA was the
// <input type="checkbox" switch> trick below (programmatically clicking a
// hidden switch's label, which WebKit rewarded with a selection haptic). iOS
// 26.5 patched that exact behaviour — a programmatic label click no longer
// produces a haptic; only a real user tap on the switch does. WebKit has never
// exposed navigator.vibrate, so on iOS 26.5+ there is NO programmatic haptic
// path left, and there's no version-sniff that would bring one back.
//
// v17's answer is to confirm actions through THREE channels instead of one:
//   1. Haptic — unchanged. navigator.vibrate on Android; the switch trick on
//      iOS (still works ≤26.4, a harmless no-op on 26.5+). Gated by the
//      existing Haptics setting.
//   2. Visual flash — ALWAYS on, every device. A brief colour pulse on the
//      button that was tapped (green for pass, neutral for copy/multi-pick;
//      fail keeps its own modal flow). This is the real replacement for the
//      lost iOS buzz — it needs no API, no permission, no sound.
//   3. Sound — OPT-IN, default off. A short Web Audio tone, a different one per
//      action (pass / fail / copy) so they're distinguishable on a noisy site.
//
// Call sites use feedback(kind, elId): kind is 'pass' | 'fail' | 'copy', elId
// is the id of the button to flash (optional). The old haptic(count) is kept as
// a thin shim so nothing else has to change, mapping 1→pass, 2→copy, 3→fail.

function _hapticOnce() {
  try {
    const labelEl = document.createElement('label');
    labelEl.setAttribute('aria-hidden', 'true');
    labelEl.style.display = 'none';
    const inputEl = document.createElement('input');
    inputEl.type = 'checkbox';
    inputEl.setAttribute('switch', '');
    labelEl.appendChild(inputEl);
    document.head.appendChild(labelEl);
    labelEl.click();
    document.head.removeChild(labelEl);
  } catch {}
}

// Channel 1: haptic. Unchanged behaviour, still gated by the Haptics setting.
// count: 1 = single, 2 = double, 3 = triple.
function haptic(count) {
  if (!state.hapticsEnabled) return;        // v7: respect user setting
  if (navigator.vibrate) {
    if (count === 1) navigator.vibrate(50);
    else if (count === 2) navigator.vibrate([50, 70, 50]);
    else if (count === 3) navigator.vibrate([50, 70, 50, 70, 50]);
    return;
  }
  // iOS path: works ≤26.4; a harmless no-op on 26.5+ (Apple patched it).
  _hapticOnce();
  if (count >= 2) setTimeout(_hapticOnce, 120);
  if (count >= 3) setTimeout(_hapticOnce, 240);
}

// Channel 2: visual flash. v17.1 spawned a body-level overlay (so the #app
// re-render can't destroy it — see below), but on iOS Safari the animation
// often didn't start: (a) an animation declared on a freshly-inserted node
// doesn't reliably fire without a forced reflow, and (b) relying on a CSS
// custom property resolving inside the keyframe is fragile. v17.1b fixes both:
//   - the tint colour is baked in as an inline background (no var() timing risk)
//   - the element is inserted, layout is flushed (reflow), THEN the animating
//     class is added on the next frame, which guarantees the keyframe runs
//   - the animation is a simple opacity + scale fade of a solid tinted box,
//     which WebKit renders reliably on a freshly inserted fixed element (far
//     more dependable than animating box-shadow spread).
// Still mirrors the toast pattern: appended to <body>, outside #app, so the
// immediate re-render (saveItem/render) leaves it alone.
const FLASH_MS = 340;
// Solid tint colours, baked inline so there's no CSS-variable resolution timing
// to depend on. Pass = green, everything else = neutral grey.
const FLASH_TINT = {
  pass:    'rgba(22, 163, 74, 0.55)',
  neutral: 'rgba(107, 114, 128, 0.45)'
};
function flashEl(elId, kind) {
  if (!elId) return;
  const el = document.getElementById(elId);
  if (!el) return;
  let rect;
  try { rect = el.getBoundingClientRect(); } catch { return; }
  if (!rect || rect.width < 1 || rect.height < 1) return;

  // Corner radius to trace the button shape.
  let radius = '12px';
  try {
    const cs = window.getComputedStyle(el);
    if (cs && cs.borderTopLeftRadius) radius = cs.borderTopLeftRadius;
  } catch {}

  const overlay = document.createElement('div');
  overlay.className = 'flash-overlay';
  const tint = (kind === 'pass') ? FLASH_TINT.pass : FLASH_TINT.neutral;
  // All positioning + colour inline so nothing depends on the stylesheet having
  // loaded a variable or a keyframe colour. The .flash-overlay class only needs
  // to provide position:fixed, pointer-events:none, and the animation hook.
  overlay.style.cssText =
    'position:fixed;' +
    'left:' + rect.left + 'px;' +
    'top:' + rect.top + 'px;' +
    'width:' + rect.width + 'px;' +
    'height:' + rect.height + 'px;' +
    'border-radius:' + radius + ';' +
    'background:' + tint + ';' +
    'z-index:400;' +
    'pointer-events:none;' +
    'opacity:1;' +
    'transform:scale(1);' +
    'transition:opacity 0.34s ease-out, transform 0.34s ease-out;' +
    'will-change:opacity,transform;';
  document.body.appendChild(overlay);

  // Force a reflow so iOS Safari registers the element's initial (opacity:1)
  // state, THEN flip to the end state on the next frame so the transition runs.
  // We drive opacity/transform via INLINE styles (not a class) because the
  // initial state above is also inline — an inline value beats a class rule, so
  // a class-based end state would be ignored and nothing would animate.
  void overlay.offsetWidth;
  const runFade = () => {
    overlay.style.opacity = '0';
    overlay.style.transform = 'scale(1.06)';
  };
  // rAF gives the cleanest next-frame flip; fall back to a short timeout in any
  // environment where it's unavailable.
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(runFade);
  } else {
    setTimeout(runFade, 16);
  }

  setTimeout(() => { overlay.remove(); }, FLASH_MS + 120);
}

// Channel 3: sound. A short Web Audio tone, opt-in (state.soundEnabled). One
// shared AudioContext, created lazily on first use (and resumed if the browser
// suspended it — common on iOS until the first user gesture, which a Pass/Fail
// tap satisfies). Distinct tone per action:
//   pass — a single bright, short, pleasant tick (high, quick decay)
//   copy — a mid double-tick (echoes the double-buzz of copy/multi-pick)
//   fail — a lower, longer, buzzier tone (clearly "not a pass")
// Tones are deliberately tiny (≤120ms total) so they never get in the way of
// fast entry. All wrapped in try/catch — audio must never break logging.
let _audioCtx = null;
function _getAudioCtx() {
  try {
    if (!_audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      _audioCtx = new AC();
    }
    if (_audioCtx.state === 'suspended' && _audioCtx.resume) {
      _audioCtx.resume();
    }
    return _audioCtx;
  } catch {
    return null;
  }
}

// Play one beep: frequency (Hz), duration (s), type, and peak gain.
function _beep(ctx, startAt, freq, dur, type, peak) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  // Quick attack, exponential decay — gives a clean "tick" rather than a click.
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(peak, startAt + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + dur + 0.02);
}

function playSound(kind) {
  if (!state.soundEnabled) return;
  try {
    const ctx = _getAudioCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (kind === 'pass') {
      // Single bright tick.
      _beep(ctx, t, 880, 0.09, 'sine', 0.18);
    } else if (kind === 'copy') {
      // Mid double-tick.
      _beep(ctx, t,         660, 0.06, 'sine', 0.16);
      _beep(ctx, t + 0.085, 660, 0.06, 'sine', 0.16);
    } else if (kind === 'fail') {
      // Lower, longer, buzzier tone.
      _beep(ctx, t, 220, 0.18, 'sawtooth', 0.14);
    }
  } catch {}
}

// Unified entry point: fire all three channels for an action. kind is
// 'pass' | 'fail' | 'copy'; elId (optional) is the button to flash.
const FEEDBACK_HAPTIC_COUNT = { pass: 1, copy: 2, fail: 3 };
function feedback(kind, elId) {
  haptic(FEEDBACK_HAPTIC_COUNT[kind] || 1);   // channel 1 (respects Haptics setting)
  flashEl(elId, kind);                         // channel 2 (always on)
  playSound(kind);                             // channel 3 (opt-in)
}



// v11: resolve the value for a single CSV cell, given the column id, the
// session, and the item. Kept as a flat switch so adding new columns later
// (e.g. tester type, calibration cert) is a single-place edit.
// v12: tester / calDate / calCertNo / calDue cases added. These read from
// state.* (current engineer-global values at export time) rather than from
// the session, so the values that appear in the CSV always reflect what's
// configured in User Settings right now — same engineer, same calibration
// cert, whichever session they're exporting. If the user wants per-session
// snapshots we'd need to start stamping these onto each session at creation
// time; deferring that until there's a real need.
