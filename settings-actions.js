/*!
 * PATGo PWA
 * v70 (August 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== PATGo PWA — v70 — Settings actions ==============
// Extracted from session.js in V70. Every top-level function here is BYTE
// IDENTICAL to its V69 form — the release is a move, not a rewrite.
//
// What lives here: the save/reset handlers behind the Settings screens.
// Per-page saves, Report Settings (text, logo, signature, cert filename tokens),
// CSV column ordering, the Export/Import Setup UI handlers, the editable list
// settings (item types, fail reasons, descriptions) and the appearance/feedback
// toggles (theme, haptics, sound, timestamps). Job notes, certificate-number
// override and report templates sit here too: they are saved from the same
// screens and share the same shape.
//
// What does NOT live here: how those screens are DRAWN (render-settings.js),
// what the defaults ARE (config.js), and the session/item lifecycle the values
// are eventually applied to (session.js). This file is the write half only.
//
// Load position: immediately after session.js. Cross-file calls resolve at call
// time, so the position is readability, not a constraint — but keeping it
// adjacent to its parent file is the point of the split.

// ---------- Settings: per-page saves (v7) ----------
function saveUserSettings() {
  state.engineer = document.getElementById('settings-engineer').value.trim();
  state.newForm.engineer = state.engineer;
  // v66: the tester make/model and calibration inputs are GONE from this page —
  // they moved to the per-instrument editor (renderSettingsInstrument in
  // instruments.js), which saves itself. The five flat state fields are now a
  // mirror of the active instrument and must never be written from here, or the
  // next syncActiveInstrumentMirror() would overwrite the write anyway.
  save();
  settingsBackNav();   // V112 (3A): Save lands where Back would
}

// ---------- V112 (1A 2A 3A): Back asks before it throws changes away ----------
//
// Seven Settings pages, and Edit session, keep what you type in the page itself
// until you tap Save — and Save sits at the bottom of a long page while the Back
// arrow is at the top. Before V112, Back simply left: everything typed, and on
// Report Settings every switch flipped, was gone (the switches half-stuck in
// memory until the app restarted). Now Back asks — Save / Discard changes /
// Keep editing — but ONLY when something actually changed; an untouched page
// leaves exactly as before, with no question.
//
// HOW "CHANGED" IS DECIDED, and why there are three ways:
//
//   • fields — the inputs Save reads. Read straight after every paint of the
//     page (unsavedAfterRender, called from the render tail) and again on Back.
//     After every paint, not just the first: a repaint draws from STATE, so the
//     baseline is always "what the page showed" — a preset switched on Quick Pick
//     Items (saved instantly) re-baselines instead of reading as an edit.
//   • slice — for pages where an edit lives in STATE before Save (a CSV column
//     moved up or down; the Edit session draft, which every keystroke mirrors).
//     Those survive a repaint, so the per-paint field baseline cannot see them;
//     the slice is compared with a copy taken when the page was FIRST opened, and
//     that copy is what Discard puts back.
//   • report — Report Settings mixes switches that wait for Save with ones that
//     save instantly (Enable reports, the logo, templates). Compared with what is
//     SAVED (loadReportSettings), so an instant save is never "unsaved"; and also
//     with the page as opened, so a phone whose memory already differed from disk
//     is not asked about changes nobody made. Discard re-reads what is saved.
//
// ⚠ Fields are looked up through `document`, one selector at a time — not a
// comma list on #app. Same result on the phone, and it is the shape the harness
// stub can answer (it registers ids, it does not parse markup).
// ⚠ The question is a choice SHEET (feedback.js), built without render(): the
// page underneath still holds the unsaved typing, and a repaint would wipe it —
// the very thing this guard exists to stop (MAP rule 3).
// ⚠ If the check itself throws, it counts as CHANGED: being asked once too often
// is an annoyance; losing someone's typing is not recoverable.
const UNSAVED_PAGES = {
  settingsUser:         { fields: ['#settings-engineer'], save: () => saveUserSettings() },
  settingsItems:        { fields: ['#settings-types'], save: () => saveItemTypesSettings() },
  settingsFails:        { fields: ['#settings-reasons'], save: () => saveFailReasonsSettings() },
  settingsDescriptions: { fields: ['#settings-descriptions'], save: () => saveDescriptionsSettings() },
  settingsCsv: {
    fields: ['.csv-col-row', '.csv-col-visible', '.csv-col-header'],
    slice: () => state.csvColumns,
    revert: (copy) => { state.csvColumns = copy; },
    save: () => saveCsvColumnsSettings(),
  },
  settingsMultiPick: {
    fields: ['#mp-name', '#mp-items', '#mp-qp'],   // V224: one at a time; the list itself has nothing to save
    save: () => saveMultiPickSettings(),
  },
  settingsReport: { report: true, save: () => saveReportSettingsForm() },
  settingsReportContent: { report: true, save: () => saveReportSettingsForm() },   // V117 (1A): same object, same Save
  editSession: {
    fields: ['#ef-client', '#ef-site', '#ef-engineer', '#ef-name', '#ef-date', '#ef-prefix', '#ef-locked', '#ef-cert', '#ef-instrument'],
    capture: () => captureEditSessionForm(),
    slice: () => state.editForm,
    save: () => { captureEditSessionForm(); saveSessionEdits(); },
  },
};

let _unsaved = null;   // { view, dom, slice, report } for the page on screen

// Key order fixed, so two equal objects always compare equal as text.
function _unsavedText(v) {
  const norm = (x) => {
    if (Array.isArray(x)) return x.map(norm);
    if (x && typeof x === 'object') {
      const o = {};
      Object.keys(x).sort().forEach(k => { o[k] = norm(x[k]); });
      return o;
    }
    return x;
  };
  return JSON.stringify(norm(v === undefined ? null : v));
}

function unsavedFieldSnapshot(selectors) {
  const out = [];
  (selectors || []).forEach(sel => {
    document.querySelectorAll(sel).forEach(el => {
      if (el.type === 'checkbox' || el.type === 'radio') out.push(sel + '=' + (el.checked ? '1' : '0'));
      else if (el.dataset && el.dataset.colId && !('value' in el && el.value)) out.push(sel + '@' + el.dataset.colId);
      else out.push(sel + '=' + String(el.value == null ? '' : el.value));
    });
  });
  return JSON.stringify(out);
}

function _unsavedReportNow() {
  return _unsavedText(normaliseReportSettings(state.reportSettings));
}

// Render tail (render-core.js). Opening a guarded page takes the slice/report
// copies; every paint of it re-reads the fields. Any other page clears the guard.
function unsavedAfterRender() {
  const page = UNSAVED_PAGES[state.view];
  if (!page) { _unsaved = null; return; }
  if (!_unsaved || _unsaved.view !== state.view) {
    _unsaved = {
      view: state.view,
      slice: page.slice ? _unsavedText(page.slice()) : null,
      sliceCopy: page.slice ? JSON.parse(_unsavedText(page.slice())) : null,
      report: page.report ? _unsavedReportNow() : null,
    };
  }
  _unsaved.dom = unsavedFieldSnapshot(page.fields);
}

function unsavedChanges() {
  const page = UNSAVED_PAGES[state.view];
  if (!page) return false;
  // A guarded page with no baseline means the paint-time read failed: ask.
  if (!_unsaved || _unsaved.view !== state.view) return true;
  if (page.report) {
    captureReportTextInputs();   // the page's typing, into state, as Save would
    const now = _unsavedReportNow();
    return now !== _unsaved.report && now !== _unsavedText(savedReportSettings());
  }
  if (page.capture) page.capture();
  if (page.slice && _unsavedText(page.slice()) !== _unsaved.slice) return true;
  return unsavedFieldSnapshot(page.fields) !== _unsaved.dom;
}

// Put memory back to what is saved — the half of Discard that is not "leave".
function unsavedRevert() {
  const page = UNSAVED_PAGES[state.view];
  if (!page || !_unsaved) return;
  if (page.report) state.reportSettings = savedReportSettings();
  if (page.revert && _unsaved.sliceCopy) page.revert(_unsaved.sliceCopy);
  if (state.view === 'settingsDescriptions') state.descTextMode = false;   // as Save leaves it
}

// Every guarded Back goes through here. `nav` is what Back did before V112.
// V137 (3A): `then`, when given, is where Save leads instead of where Back
// would — "Show me how ›" saves and then opens the page's tutorial, through the
// same question as Back. Without it, Save behaves exactly as before.
function unsavedLeave(nav, then) {
  let changed;
  try { changed = unsavedChanges(); } catch (e) { changed = true; }
  if (!changed) { nav(); return; }
  const page = UNSAVED_PAGES[state.view];
  openChoiceSheet({
    title: 'Save your changes?',
    message: 'You changed something on this page and haven’t saved it yet.',
    choices: [
      { label: 'Save', style: 'primary', onPick: () => (then ? unsavedSaveThen(page, then) : page.save()) },
      { label: 'Discard changes', style: 'danger', onPick: () => { unsavedRevert(); nav(); } },
    ],
    cancelLabel: 'Keep editing',
  });
}

// V137 (3A): run a page's own Save, then `then` in place of where Save would
// land. Every guarded Save ends in settingsBackNav(), which takes `_unsavedThen`
// first. Report Settings' Save leaves for the certificate preview before it
// reaches settingsBackNav when it was opened from the preview, so that marker is
// held back for the save and put back after (4A: Back from the page still
// returns to the preview). A save that stops early (nothing navigated) leaves
// the marker as it was and the page where it is.
let _unsavedThen = null;
function unsavedSaveThen(page, then) {
  const rp = state.reportPreviewReturnSessionId;
  state.reportPreviewReturnSessionId = null;
  let went = false;
  _unsavedThen = () => { went = true; state.reportPreviewReturnSessionId = rp; then(); };
  try { page.save(); }
  finally {
    _unsavedThen = null;
    if (!went) state.reportPreviewReturnSessionId = rp;
  }
}

// What a Settings page's Back arrow does (moved here from dispatch.js in V112 so
// the Save handlers can land in the same place — 3A). Unchanged behaviour.
function settingsBackNav() {
  // V137: a Save asked for by "Show me how ›" goes on into the tutorial, the
  // page's return markers untouched (unsavedSaveThen).
  if (_unsavedThen) { const go = _unsavedThen; _unsavedThen = null; go(); return; }
  if (state.view === 'settingsMultiPick' && state.multiPickEdit != null) { state.multiPickEdit = null; render(); return; }   // V224: one of them → the list
  // v35: if we arrived at Report Settings via the preview's "Edit settings"
  // deep-link, going back returns straight to a freshly-rebuilt preview.
  if (state.reportPreviewReturnSessionId && state.view === 'settingsReport') {
    const sid = state.reportPreviewReturnSessionId;
    state.reportPreviewReturnSessionId = null;
    setView('reports');   // a sensible underlay behind the preview overlay
    // v64: async now (it may need to read photos before rebuilding the preview).
    reopenReportPreview(sid).catch(() => {});
    return;
  }
  // v77: if we arrived at Quick Pick Items from the entry screen's preset
  // switcher ("⚙ Edit presets"), Back returns there rather than climbing into
  // the Settings hierarchy the user never walked down. Consume the marker
  // BEFORE setView, exactly as the report-preview branch above does — setView
  // would clear it on the way out anyway, but reading it first is what makes
  // the two branches the same shape.
  if (state.presetEditReturnView && state.view === 'settingsItems') {
    const back = state.presetEditReturnView;
    state.presetEditReturnView = null;
    setView(back);
    return;
  }
  if (state.certsReturn && REPORT_SETTINGS_VIEWS.indexOf(state.view) !== -1) { setView('certificates'); certsLoad(false); return; }   // V205
  if (typeof officeSetupCert === 'function' && officeSetupCert()) { render(); return; }   // V195: saved on Rules and setup's own tab: it stays there
  if (state.view === 'businessKit' && typeof kitBack === 'function') { kitBack(); return; }   // V177
  if (state.view === 'businessWords' && typeof wordsBack === 'function') { wordsBack(); return; }   // V178
  if (state.view === 'businessRules' && typeof rulesBack === 'function') { rulesBack(); return; }   // V179
  if (state.view === 'businessTesters' && typeof testersBack === 'function') { testersBack(); return; }   // V203
  // V224: a page opened from another goes back to it. Account & Sync is the group's own page on a phone,
  // and the pane beside the groups on a computer.
  const beside = typeof settingsWideOn === 'function' && settingsWideOn();
  const up = { cloudSync: 'cloudAccount', cloudDevices: 'cloudAccount', cloudBusiness: 'cloudAccount', cloudSubscription: 'cloudAccount', settingsNews: 'settingsAbout', settingsPrivacy: 'settingsAbout', diagnostics: 'settingsAbout' }[state.view];
  if (beside && (up === 'cloudAccount' || state.view === 'cloudAccount')) { state.settingsCategory = 'catCloud'; setView('settingsCategory'); return; }
  if (up) { setView(up); return; }
  if (state.view === 'cloudAccount') state.settingsCategory = null;
  if (state.view === 'settingsCategory') {
    state.settingsCategory = null;
    setView('settings');
  } else if (state.settingsCategory) {
    setView('settingsCategory');
  } else {
    setView('settings');
  }
}

// ---------- v30: Report Settings ----------

// Read the report-settings text inputs currently in the DOM into state. Used
// before any toggle-driven re-render so unsaved text isn't lost, and as the
// first half of the Save handler. Guards each lookup so it's safe to call when
// some fields aren't present.
// V207 (l6): what the next certificate number will look like, from settings or from what is being typed.
function certNextPreview(rs) {
  const prefix = String(rs.certPrefix || '').replace(/\{year\}/gi, String(new Date().getFullYear()));
  const pad = Number.isFinite(rs.certPadding) ? rs.certPadding : 4;
  const n = Number.isFinite(rs.certNextNumber) ? rs.certNextNumber : 1;
  return prefix + String(n).padStart(pad, '0');
}
// In place, and nothing is changed: Save and the page's other buttons read the boxes themselves.
function certNextLive() {
  const el = document.getElementById('report-cert-looks'), box = (id) => { const b = document.getElementById(id); return b ? String(b.value == null ? '' : b.value) : ''; };
  if (!el) return;
  const pad = parseInt(box('report-cert-padding'), 10), next = parseInt(box('report-cert-next'), 10), was = state.reportSettings;
  el.textContent = certNextPreview({ certPrefix: box('report-cert-prefix'), certPadding: pad >= 0 && pad <= 10 ? pad : was.certPadding, certNextNumber: next >= 1 ? next : was.certNextNumber });
}
function captureReportTextInputs() {
  const rs = state.reportSettings;
  const name = document.getElementById('report-company-name');
  const addr = document.getElementById('report-company-address');
  const title = document.getElementById('report-title');
  const decl = document.getElementById('report-declaration-text');
  const months = document.getElementById('report-retest-months');
  const fnpat = document.getElementById('report-filename-pattern');
  const certPrefix = document.getElementById('report-cert-prefix');
  const certPad = document.getElementById('report-cert-padding');
  const certNext = document.getElementById('report-cert-next');
  if (name) rs.companyName = name.value.trim();
  if (addr) rs.companyAddress = addr.value.replace(/\s+$/, '');
  if (title) rs.reportTitle = title.value.trim() || 'Portable Appliance Test Report';
  if (decl) rs.declarationText = decl.value.trim();
  // V95 (5B): the remedial action wording; blank goes back to the default.
  const remAct = document.getElementById('report-remedial-text');
  if (remAct) rs.remedialActionText = remAct.value.trim() || REPORT_REMEDIAL_ACTION_DEFAULT;
  if (fnpat) rs.reportFilenamePattern = fnpat.value.trim() || REPORT_FILENAME_DEFAULT;
  // v36: certificate-number fields.
  if (certPrefix) rs.certPrefix = certPrefix.value;
  if (certPad) {
    const p = parseInt(certPad.value, 10);
    rs.certPadding = (Number.isFinite(p) && p >= 0 && p <= 10) ? p : rs.certPadding;
  }
  if (certNext) {
    const nx = parseInt(certNext.value, 10);
    const was = rs.certNextNumber;
    rs.certNextNumber = (Number.isFinite(nx) && nx >= 1) ? nx : rs.certNextNumber;
    // v84: a number typed in by hand is deliberate — it beats "highest wins"
    // on your other devices (Q2A). Only a real change stamps it: this runs
    // before every toggle re-render too, and those must not count as a set.
    if (rs.certNextNumber !== was) rs.certSetAt = new Date().toISOString();
  }
  if (months) {
    const m = parseInt(months.value, 10);
    rs.retestMonths = (Number.isFinite(m) && m >= 1 && m <= 120) ? m : null;
  }
}

// Save handler for the Report Settings page. Captures the text inputs (toggles
// are already live in state) and persists. If retest is on but no valid month
// value was entered, we turn retest off rather than print a meaningless date.
// V206: a next number that would repeat one already given out is refused, and the lowest allowed
// said. This device's own list is asked first; then, for anybody signed in, the cloud, which knows
// the certificates everybody made. No signal: a number may go up, never down.
function saveReportSettingsForm() {
  captureReportTextInputs();
  const rs = state.reportSettings, was = savedReportSettings(), org = state.certFor ? state.certFor.org : typeof businessCertSeries === 'function' ? businessCertSeries() : '';
  state.reportCertBad = '';
  const pre = certPrefixOf(rs, { date: todayISO() }), same = pre === certPrefixOf(was, { date: todayISO() });
  if (!rs.certEnabled || (same && rs.certNextNumber >= was.certNextNumber)) { _saveReportSettingsForm(); return; }
  const low = certNextLowest(rs, org), no = (n) => { state.reportCertBad = `Certificate ${pre}${String(n - 1).padStart(rs.certPadding, '0')} has been given out, so the lowest next number is ${n}.`; render(); const el = document.getElementById('report-cert-next'); if (el && typeof el.focus === 'function') el.focus(); };
  if (rs.certNextNumber < low) { no(low); return; }
  if (!org) { _saveReportSettingsForm(); return; }
  const btn = document.getElementById('settings-report-save'), then = _unsavedThen, view = state.view;
  if (btn) { btn.disabled = true; btn.textContent = 'Checking the number…'; }
  return certNextAsk(org, pre).then((a) => {
    if (state.view !== view || state.reportSettings !== rs) return;
    if (a.offline || a.error) { state.reportCertBad = a.offline ? 'You need a signal to lower the number: the cloud checks it hasn’t been given out.' : 'The cloud couldn’t check that number. Try again.'; render(); return; }
    if (rs.certNextNumber < a.low) { no(a.low); return; }
    _unsavedThen = then;
    try { _saveReportSettingsForm(); } finally { _unsavedThen = null; }
  });
}
function _saveReportSettingsForm() {
  const rs = state.reportSettings;
  if (rs.retestEnabled && rs.retestMonths == null) {
    rs.retestEnabled = false;
    showToast('Retest needs a period in months (1–120) — left off for now');
  }
  saveReportSettings();
  // v35: if we came from the report preview's "Edit settings" deep-link, Save
  // returns straight to a freshly-rebuilt preview instead of the settings hub.
  if (state.reportPreviewReturnSessionId) {
    const sid = state.reportPreviewReturnSessionId;
    state.reportPreviewReturnSessionId = null;
    setView('reports');
    reopenReportPreview(sid);
    return;
  }
  settingsBackNav();   // V112 (3A): Save lands where Back would
}

// Logo upload: read the chosen image, downscale its longest edge to
// REPORT_LOGO_MAX_PX via a canvas, and store the result as a base64 data URL on
// reportSettings.logo. Runs entirely in the browser (no network). Errors surface
// inline via state.reportSettingsError. Capture text inputs first so an in-
// progress edit survives the post-load re-render.
function handleReportLogoFile(file) {
  state.reportSettingsError = '';
  if (!file) return;
  if (!/^image\/(png|jpeg)$/.test(file.type)) {
    state.reportSettingsError = 'Please choose a PNG or JPEG image.';
    render();
    return;
  }
  captureReportTextInputs();
  // v42: if the logo is being added during first-run onboarding, also capture the
  // wizard's own company-name field so it survives this handler's render().
  if (!state.onboardedV33Seen && typeof captureWizardStep === 'function') captureWizardStep();
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxPx = (typeof REPORT_LOGO_MAX_PX === 'number') ? REPORT_LOGO_MAX_PX : 600;
        let { width, height } = img;
        if (width > maxPx || height > maxPx) {
          const scale = maxPx / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        const cx = canvas.getContext('2d');
        cx.drawImage(img, 0, 0, width, height);
        // PNG preserves logo transparency; JPEG sources still export fine as PNG.
        state.reportSettings.logo = canvas.toDataURL('image/png');
        state.reportSettingsError = '';
        saveReportSettings();
      } catch (err) {
        state.reportSettingsError = 'Could not process that image. Try a different file.';
      }
      render();
    };
    img.onerror = () => { state.reportSettingsError = 'Could not read that image.'; render(); };
    img.src = e.target.result;
  };
  reader.onerror = () => { state.reportSettingsError = 'Could not read that file.'; render(); };
  reader.readAsDataURL(file);
}

// ---------- v34: report signature (draw OR upload) ----------
// Shared store path. Takes a source <img> or <canvas>, downscales the longest
// edge to REPORT_SIGNATURE_MAX_PX, and stores a PNG data URL on
// reportSettings.signature. Both the upload handler and the draw-pad save call
// this so a drawn and an uploaded signature obey the same size cap and end up
// as the identical string shape (which is what makes backup/setup round-trip
// "for free"). Returns true on success.
function storeSignatureFromSource(src, srcW, srcH) {
  try {
    const maxPx = (typeof REPORT_SIGNATURE_MAX_PX === 'number') ? REPORT_SIGNATURE_MAX_PX : 400;
    let width = srcW, height = srcH;
    if (width > maxPx || height > maxPx) {
      const scale = maxPx / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const cx = canvas.getContext('2d');
    cx.drawImage(src, 0, 0, width, height);
    state.reportSettings.signature = canvas.toDataURL('image/png');
    state.reportSettingsError = '';
    saveReportSettings();
    return true;
  } catch (err) {
    state.reportSettingsError = 'Could not process that signature. Try again.';
    return false;
  }
}

// Upload path — mirrors handleReportLogoFile exactly.
function handleReportSignatureFile(file) {
  state.reportSettingsError = '';
  if (!file) return;
  if (!/^image\/(png|jpeg)$/.test(file.type)) {
    state.reportSettingsError = 'Please choose a PNG or JPEG image.';
    render();
    return;
  }
  captureReportTextInputs();
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => { storeSignatureFromSource(img, img.width, img.height); render(); };
    img.onerror = () => { state.reportSettingsError = 'Could not read that image.'; render(); };
    img.src = e.target.result;
  };
  reader.onerror = () => { state.reportSettingsError = 'Could not read that file.'; render(); };
  reader.readAsDataURL(file);
}

// Remove the stored signature.
function removeReportSignature() {
  captureReportTextInputs();
  state.reportSettings.signature = '';
  saveReportSettings();
  render();
}

// Position toggle ('left' | 'right').
function setSignaturePosition(pos) {
  captureReportTextInputs();
  state.reportSettings.signaturePosition = (pos === 'right') ? 'right' : 'left';
  saveReportSettings();
  render();
}

// ----- Draw pad -----
// Open/close the bottom-sheet pad. Opening captures any in-progress text edits
// first (the pad triggers a re-render) and resets the ink flag.
function openSignaturePad() {
  captureReportTextInputs();
  state.signaturePadFor = '';   // V182: the business's
  state.signaturePadOpen = true;
  state.signaturePadHasInk = false;
  render();
}
function closeSignaturePad() {
  if (state.signaturePadFor === 'mine' && typeof signPadCancel === 'function') { signPadCancel(); return; }   // V182
  state.signaturePadOpen = false;
  state.signaturePadHasInk = false;
  render();
}

// Save whatever has been drawn. Reads the live pad canvas, trims nothing (keeps
// it simple + reliable), stores via the shared path, then closes the sheet.
// Guarded by signaturePadHasInk in the UI so this is only reachable with strokes.
function saveDrawnSignature() {
  const canvas = document.getElementById('sig-pad-canvas');
  if (!canvas) { closeSignaturePad(); return; }
  if (state.signaturePadFor === 'mine' && typeof signPadSave === 'function') { signPadSave(canvas); return; }   // V182
  // The canvas backing store may be DPR-scaled; storeSignatureFromSource copies
  // it through its own downscale so the saved PNG respects REPORT_SIGNATURE_MAX_PX.
  const ok = storeSignatureFromSource(canvas, canvas.width, canvas.height);
  state.signaturePadOpen = false;
  state.signaturePadHasInk = false;
  if (!ok) { render(); return; }
  render();
}
// user's ordering, visibility checks, and renamed headers are all picked up
// in one pass.
//
// Validation:
//   • At least one column must be visible. Otherwise we'd produce CSVs with
//     just a blank line, which is useless.
//   • Empty / whitespace-only header text falls back to the default header
//     for that column id rather than erroring out — a one-character typo
//     shouldn't block the save.
function saveCsvColumnsSettings() {
  const rows = document.querySelectorAll('.csv-col-row');
  if (!rows.length) { settingsBackNav(); return; }
  const next = [];
  rows.forEach(row => {
    const id = row.dataset.colId;
    if (!id) return;
    const visEl = row.querySelector('.csv-col-visible');
    const hdrEl = row.querySelector('.csv-col-header');
    const visible = visEl ? !!visEl.checked : true;
    let header = hdrEl ? String(hdrEl.value || '').trim() : '';
    if (!header) header = defaultHeaderFor(id);
    next.push({ id, header, visible });
  });
  if (!next.some(c => c.visible)) {
    showToast('Tick at least one column before saving');
    return;
  }
  state.csvColumns = next;
  ensureAllCsvColumns();
  save();
  settingsBackNav();   // V112 (3A)
}

function resetCsvColumnsSettings() {
  openConfirmSheet({
    title: 'Reset CSV columns?',
    message: 'This restores the original 8-column order, default header names, and shows all columns. Cannot be undone.',
    confirmLabel: 'Reset',
    onConfirm: () => {
      state.csvColumns = DEFAULT_CSV_COLUMNS.map(c => ({ ...c }));
      save();
      render();
      showToast('CSV columns reset');
    }
  });
}

// v11: move a CSV column up or down in the list and re-render the settings
// page. We re-read the live DOM values first so any unsaved edits to header
// text or visibility don't get clobbered by the re-render.
function moveCsvColumn(id, delta) {
  // Snapshot pending edits from the DOM before mutating state, otherwise the
  // re-render below would revert anything the user has typed but not saved.
  const rows = document.querySelectorAll('.csv-col-row');
  if (rows.length) {
    const pending = [];
    rows.forEach(row => {
      const rid = row.dataset.colId;
      if (!rid) return;
      const visEl = row.querySelector('.csv-col-visible');
      const hdrEl = row.querySelector('.csv-col-header');
      pending.push({
        id: rid,
        header: hdrEl ? String(hdrEl.value || '') : '',
        visible: visEl ? !!visEl.checked : true
      });
    });
    if (pending.length === state.csvColumns.length) {
      state.csvColumns = pending;
    }
  }
  const idx = state.csvColumns.findIndex(c => c.id === id);
  if (idx === -1) return;
  const newIdx = idx + delta;
  if (newIdx < 0 || newIdx >= state.csvColumns.length) return;
  const arr = state.csvColumns;
  [arr[idx], arr[newIdx]] = [arr[newIdx], arr[idx]];
  render();
}

// ---------- v36: job notes, certificate override, report templates ----------

// Save the per-session job note (from the Overview text area). Persists and
// re-renders. Empty is fine (clears the note).
function saveSessionNotes(sessionId, text) {
  const s = state.sessions.find(x => x.id === sessionId);
  if (!s) return;
  s.notes = String(text || '').trim();
  save();
}

// Manual certificate-number override (A3). Sets the session's certNo to a
// user-supplied value; warns (but allows) if it duplicates another session's.
// Empty clears it (so the next report re-stamps from the counter).
function setSessionCertNo(sessionId, value) {
  const s = state.sessions.find(x => x.id === sessionId);
  if (!s) return;
  const v = String(value || '').trim();
  if (v && v !== s.certNo && typeof businessCertHidden === 'function' && businessCertHidden(s)) {   // V219: the office's to give
    showToast('The office gives this job its certificate number.');
    render();
    return;
  }
  const commit = () => { s.certNo = v; save(); render(); };
  if (v) {
    const dupe = state.sessions.some(x => x.id !== sessionId && x.certNo === v);
    if (dupe) {
      openConfirmSheet({
        title: 'Duplicate certificate number',
        message: `Certificate number "${v}" is already used by another job. Use it anyway?`,
        confirmLabel: 'Use it',
        danger: false,
        onConfirm: commit
      });
      return;
    }
  }
  commit();
}

// Apply a saved template (C1=B: a full reportSettings snapshot). Overwrites the
// live reportSettings — including branding — so we confirm first, naming the
// template. The applied snapshot is re-normalised defensively.
function applyReportTemplate(templateId) {
  const tpl = (state.reportTemplates || []).find(t => t.id === templateId);
  if (!tpl) return;
  openConfirmSheet({
    title: 'Apply template?',
    message: `Apply the "${tpl.name}" template? This replaces your current report settings (including logo, signature, colours and look).`,
    confirmLabel: 'Apply',
    danger: false,
    onConfirm: () => {
      // v84 (Q3A): a template never carries the certificate counter. Before
      // V84 applying one rewound the counter to wherever it stood when the
      // template was saved ("Standard": to 1), so the next certificates reused
      // numbers already issued. The live counter and its set-time stay put.
      const keep = normaliseReportSettings(state.reportSettings);
      state.reportSettings = keepLook(keepSignBy(normaliseReportSettings(tpl.settings), keep), keep);   // V182, V204
      if (state.reportSettings.enabled && typeof certLookFirst === 'function') certLookFirst(state.reportSettings, keep.enabled);
      state.reportSettings.certNextNumber = keep.certNextNumber;
      state.reportSettings.certSetAt = keep.certSetAt;
      saveReportSettings();
      render();
      showToast(`Applied "${tpl.name}"`);
    }
  });
}

// Save the CURRENT live reportSettings as a new named template, or overwrite an
// existing one of the same name. Prompts for a name via a bottom-sheet-free
// simple prompt fallback is avoided — name is passed in from the UI handler.
function saveCurrentAsTemplate(name) {
  const nm = String(name || '').trim();
  if (!nm) return;
  captureReportTextInputs();   // V207: what is on the screen, saved or not; the page is drawn again below
  const snapshot = keepSignBy(normaliseReportSettings(state.reportSettings), null);   // V182
  if (!snapshot.style) snapshot.style = 'classic';   // V204: this template says which look it is
  const existing = (state.reportTemplates || []).find(t => t.name.toLowerCase() === nm.toLowerCase());
  if (existing) {
    existing.settings = snapshot;
  } else {
    state.reportTemplates.push({
      id: 'tpl_' + newId(),     // v84: synced, so a real id (was Math.random)
      name: nm,
      settings: snapshot
    });
  }
  saveReportTemplates();
  render();
  showToast(existing ? `Updated "${nm}"` : `Saved "${nm}"`);
}

function renameReportTemplate(templateId, name) {
  const tpl = (state.reportTemplates || []).find(t => t.id === templateId);
  const nm = String(name || '').trim();
  if (!tpl || !nm) return;
  captureReportTextInputs();   // V207: the page is drawn again below
  tpl.name = nm;
  saveReportTemplates();
  render();
  showToast('Template renamed');
}

// v40: delete the template (no native confirm here — the confirm sheet in
// dispatch.js gates this; this is the data operation only).
function deleteReportTemplate(templateId) {
  const tpl = (state.reportTemplates || []).find(t => t.id === templateId);
  if (!tpl) return;
  captureReportTextInputs();   // V207: the page is drawn again below
  // v84: ledger first (MAP rule 5), so the delete travels to your other devices.
  recordTombstone('template', templateId);
  state.reportTemplates = state.reportTemplates.filter(t => t.id !== templateId);
  saveReportTemplates();
  save();                  // v84: the ledger is written by save() (rule 1), which also reaches the sync trigger
  render();
  showToast('Template deleted');
}

// ---------- v31: Export/Import Setup UI handlers ----------

// Toggle the "Choose what to include" disclosure on the Backup page.
function toggleSetupIncludeOpen() {
  state.setupIncludeOpen = !state.setupIncludeOpen;
  state.setupError = '';
  render();
}

// Tick/untick one include section. `on` comes from the checkbox.
function setSetupInclude(sectionId, on) {
  if (!state.setupInclude) state.setupInclude = {};
  state.setupInclude[sectionId] = !!on;
  state.setupError = '';
  // No full re-render needed (the checkbox reflects itself), but keep state and
  // the disclosure open. A light re-render keeps the markup authoritative.
}

// Insert a filename token into the report filename pattern field at the caret
// (falls back to appending). Updates state so a subsequent render keeps it.
function insertReportFilenameToken(token) {
  const inp = document.getElementById('report-filename-pattern');
  if (!inp) return;
  const start = (typeof inp.selectionStart === 'number') ? inp.selectionStart : inp.value.length;
  const end = (typeof inp.selectionEnd === 'number') ? inp.selectionEnd : inp.value.length;
  const v = inp.value;
  inp.value = v.slice(0, start) + token + v.slice(end);
  // Keep the field's settings in step so Save (which reads the DOM) is correct.
  state.reportSettings.reportFilenamePattern = inp.value.trim() || REPORT_FILENAME_DEFAULT;
  // Restore caret just after the inserted token.
  const pos = start + token.length;
  // v75: focus without the document scroll; the caret restore stays separate so
  // a browser that rejects the focus options object still gets its selection set.
  focusInSheet(inp);
  try { inp.setSelectionRange(pos, pos); } catch (e) {}
}

// Share setup. Builds a default name from the company name (if set) and opens a
// small bottom sheet to confirm/edit it, then shares. At least one section must
// be ticked. Built directly in the DOM (like the report preview) so it overlays
// without a view change and works reliably in the iOS PWA.
function startShareSetup() {
  const inc = state.setupInclude || {};
  const anyOn = SETUP_SECTIONS.some(s => inc[s.id]);
  if (!anyOn) {
    state.setupError = 'Pick at least one thing to include before sharing.';
    state.setupIncludeOpen = true;
    render();
    return;
  }
  state.setupError = '';
  const company = (state.reportSettings && state.reportSettings.companyName || '').trim();
  const defaultName = company ? `${company} setup` : 'PAT setup';

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.style.zIndex = '300';
  const sheet = document.createElement('div');
  sheet.className = 'bulk-sheet';
  sheet.style.zIndex = '301';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', 'Name this setup');
  const included = SETUP_SECTIONS.filter(s => inc[s.id]).map(s => s.label);
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">Name this setup</h3>
      <button class="fail-close-btn" id="setup-name-cancel" aria-label="Cancel">×</button>
    </div>
    <p style="margin:0 0 12px;font-size:0.8125rem;line-height:1.5;color:var(--text-muted)">Give this setup a name so it's easy to recognise when importing it later.</p>
    <input aria-label="Setup name" class="input" id="setup-name-input" value="${escapeHTML(defaultName)}" autocapitalize="on" autocomplete="off" maxlength="60">
    <p style="margin:12px 0 4px;font-size:0.75rem;color:var(--text-muted)">Includes: ${escapeHTML(included.join(', '))}</p>
    <button class="btn-primary" id="setup-name-share" style="margin-top:12px">Share</button>
  `;

  function cleanup() {
    backdrop.remove(); sheet.remove();
    if (typeof focusSheetClosed === 'function') focusSheetClosed();   // V123 (3A)
  }
  backdrop.addEventListener('click', cleanup);
  document.getElementById && document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  const cancelBtn = document.getElementById('setup-name-cancel');
  if (cancelBtn) cancelBtn.addEventListener('click', cleanup);
  const shareBtn = document.getElementById('setup-name-share');
  if (shareBtn) shareBtn.addEventListener('click', async () => {
    const inp = document.getElementById('setup-name-input');
    const label = inp ? inp.value.trim() : defaultName;
    cleanup();
    await shareSetup(label || defaultName, state.setupInclude);
  });
  const nameInput = document.getElementById('setup-name-input');
  if (nameInput) { focusInSheet(nameInput); try { nameInput.select(); } catch (e) {} }
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);   // V123 (3A) — the box keeps the cursor
}

function saveItemTypesSettings() {
  const types = document.getElementById('settings-types').value
    .split('\n').map(s => s.trim()).filter(Boolean);
  if (types.length > 9) {   // V207 (c15): the rest used to go without a word
    openInfoSheet({ title: 'Only nine fit', message: `Quick Pick has nine buttons and this list has ${types.length} items. Take ${types.length - 9} off, then save.` });
    return;
  }
  // v9: writes to the currently active preset, not a global itemTypes array.
  const p = activePreset();
  if (p) {
    p.items = types.length ? types : DEFAULT_ITEM_TYPES.slice();
    syncItemTypesFromActivePreset();
  }
  save();
  settingsBackNav();   // V112 (3A)
}

function saveFailReasonsSettings() {
  const reasons = document.getElementById('settings-reasons').value
    .split('\n').map(s => s.trim()).filter(Boolean).slice(0, 6);
  state.failReasons = reasons.length ? reasons : DEFAULT_FAIL_REASONS.slice();
  save();
  settingsBackNav();   // V112 (3A)
}

function saveDescriptionsSettings() {
  const rawDescs = document.getElementById('settings-descriptions').value
    .split('\n').map(s => s.trim()).filter(Boolean);
  const seen = new Set();
  state.descriptions = rawDescs.filter(d => {
    const l = d.toLowerCase();
    if (seen.has(l)) return false;
    seen.add(l);
    return true;
  });
  state.descTextMode = false;   // V95
  save();
  settingsBackNav();   // V112 (3A)
}

// ---------- V95 (3A, 4A): fix a description's spelling ----------
// The list rename is a delete plus an add as far as sync is concerned — the V86
// three-way merge carries both. Items are only ever changed in UNLOCKED jobs on
// this phone (a locked job is a finished certificate); jobs only in the cloud
// are not touched. Smart Quick Pick history keeps the old spelling on purpose:
// renaming its keys would fight the highest-count merge between phones, and an
// unused key simply stops being picked.

function descFilter(v) {
  const q = String(v || '').trim().toLowerCase();
  document.querySelectorAll('.desc-row').forEach(el => {
    el.style.display = (!q || (el.dataset.desc || '').includes(q)) ? '' : 'none';
  });
}

// Every place the old spelling is used: { items, jobs, buttons, locked }.
function descMatches(oldVal) {
  const k = String(oldVal || '').trim().toLowerCase();
  const out = { items: 0, jobs: 0, buttons: 0, locked: 0 };
  if (!k) return out;
  (state.sessions || []).forEach(s => {
    if (!s || !Array.isArray(s.items)) return;
    const n = s.items.filter(it => it && String(it.itemType || '').trim().toLowerCase() === k).length;
    if (!n) return;
    if (s.locked) { out.locked += n; return; }
    out.items += n; out.jobs++;
  });
  (state.itemPresets || []).forEach(p => {
    (p.items || []).forEach(t => { if (String(t || '').trim().toLowerCase() === k) out.buttons++; });
  });
  return out;
}

function descEditOpen(arg) {
  const idx = parseInt(arg, 10);
  const oldVal = state.descriptions[idx];
  if (typeof oldVal !== 'string') return;
  openNameSheet({
    title: 'Fix description',
    blurb: 'Correct the spelling. You can also change items already logged.',
    value: oldVal,
    maxlength: 100,
    confirmLabel: 'Save',
    onConfirm: (v) => descRenameAsk(oldVal, v),
    deleteLabel: 'Delete from the list',
    onDelete: () => descDeleteAsk(oldVal)
  });
}

// V95.1: delete from the list only — autocomplete stops offering it. Items
// already logged keep their description (they're records, not list entries),
// and Quick Pick buttons are a preset's own list. Sync: a removal is what the
// V86 three-way merge already carries (in the agreed base, gone here).
function descDeleteAsk(oldVal) {
  openConfirmSheet({
    title: `Delete "${oldVal}"?`,
    message: 'It comes off the description list, so it is no longer suggested. Items already logged keep it.',
    confirmLabel: 'Delete',
    onConfirm: () => {
      const k = String(oldVal).toLowerCase();
      state.descriptions = state.descriptions.filter(d => d.toLowerCase() !== k);
      save();
      render();
      showToast('Description deleted');
    }
  });
}

function descRenameAsk(oldVal, newVal) {
  const nv = String(newVal || '').trim();
  if (!nv || nv === oldVal) return;
  const m = descMatches(oldVal);
  if (!m.items && !m.buttons) { descRenameApply(oldVal, nv, false); return; }
  const bits = [];
  if (m.items) bits.push(`${m.items} item${m.items === 1 ? '' : 's'} in ${m.jobs} unfinished job${m.jobs === 1 ? '' : 's'}`);
  if (m.buttons) bits.push(`${m.buttons} Quick Pick button${m.buttons === 1 ? '' : 's'}`);
  openChoiceSheet({
    title: `Change to "${nv}"?`,
    message: `"${oldVal}" is also used on ${bits.join(' and ')}.`
      + (m.locked ? ` ${m.locked} item${m.locked === 1 ? '' : 's'} in finished jobs stay as they are.` : ''),
    choices: [
      { label: 'Change them too', style: 'primary', onPick: () => descRenameApply(oldVal, nv, true) },
      { label: 'Only fix the list', style: 'secondary', onPick: () => descRenameApply(oldVal, nv, false) }
    ]
  });
}

function descRenameApply(oldVal, newVal, alsoUsed) {
  const k = String(oldVal).trim().toLowerCase();
  const nk = newVal.toLowerCase();
  // The list: replace in place; if the new spelling is already there (a merge
  // of two entries), the old one just goes.
  const at = state.descriptions.findIndex(d => d.toLowerCase() === k);
  const dupe = state.descriptions.findIndex(d => d.toLowerCase() === nk);
  if (at !== -1) {
    if (dupe !== -1 && dupe !== at) state.descriptions.splice(at, 1);
    else state.descriptions[at] = newVal;
  } else if (dupe === -1) state.descriptions.push(newVal);
  let changed = 0;
  if (alsoUsed) {
    (state.sessions || []).forEach(s => {
      if (!s || s.locked || !Array.isArray(s.items)) return;
      let hit = false;
      s.items.forEach(it => {
        if (it && String(it.itemType || '').trim().toLowerCase() === k) { it.itemType = newVal; hit = true; changed++; }
      });
      if (hit) {
        markSessionDirty(s);
        // ⚠ In-place string edits: the encoding cache keys on item COUNT, so
        // without this a non-open job writes its OLD encoding back and the fix
        // silently un-happens on reload (sync spec section 6, the v69 trap).
        if (typeof _invalidateSessionEncoding === 'function') _invalidateSessionEncoding(s);
      }
    });
    (state.itemPresets || []).forEach(p => {
      if (!Array.isArray(p.items)) return;
      const seen = new Set();
      p.items = p.items.map(t => String(t || '').trim().toLowerCase() === k ? newVal : t)
        .filter(t => { const l = String(t).toLowerCase(); if (seen.has(l)) return false; seen.add(l); return true; });
    });
    syncItemTypesFromActivePreset();
  }
  save();
  render();
  showToast(changed ? `Fixed — ${changed} item${changed === 1 ? '' : 's'} changed` : 'Description fixed');
}

// v9: Reset-to-defaults helpers — overwrite the current list with the built-in
// defaults. Each prompts to confirm because they're destructive.
// Items: resets the *current preset* only, not all presets.
function resetItemsToDefaults() {
  const p = activePreset();
  if (!p) return;
  openConfirmSheet({
    title: 'Reset preset?',
    message: `Reset preset "${p.name}" to default items? This replaces the current list with the 9 built-in defaults. Other presets are not affected.`,
    confirmLabel: 'Reset',
    onConfirm: () => {
      p.items = DEFAULT_ITEM_TYPES.slice();
      syncItemTypesFromActivePreset();
      save();
      render();
      showToast('Preset reset to defaults');
    }
  });
}

function resetFailReasonsToDefaults() {
  openConfirmSheet({
    title: 'Reset fail reasons?',
    message: 'Reset Fail Reasons to the built-in default reasons? This replaces the current list.',
    confirmLabel: 'Reset',
    onConfirm: () => {
      state.failReasons = DEFAULT_FAIL_REASONS.slice();
      save();
      render();
      showToast('Fail reasons reset');
    }
  });
}

function resetDescriptionsToDefaults() {
  openConfirmSheet({
    title: 'Reset descriptions?',
    message: 'Reset Descriptions to the built-in defaults? This replaces the current list. Items already saved in past jobs are unaffected.',
    confirmLabel: 'Reset',
    onConfirm: () => {
      state.descriptions = DEFAULT_DESCRIPTIONS.slice();
      save();
      render();
      showToast('Descriptions reset');
    }
  });
}

function setTheme(theme) {
  state.theme = theme;
  applyTheme(theme);
  save();
  render();   // re-render to update radio button highlights
}

// V121: Settings → Theme & Sound → Text size. Same shape as setTheme: the page
// has no open sheet, so a full render is safe (MAP rule 3).
function setTextSize(size) {
  state.textSize = normaliseTextSize(size);
  applyTextSize(state.textSize);
  save();
  render();
}

function setHaptics(enabled) {
  state.hapticsEnabled = !!enabled;
  save();
  // No re-render needed — toggle visual handled by checkbox state
}

// v17: opt-in sound feedback. Flipping it on plays a sample pass tone so the
// user immediately hears what they've enabled (and it doubles as the first
// user-gesture that unlocks the AudioContext on iOS). Flipping off is silent.
// V94 (15A): the Undo button, per phone. Turning it off forgets any pending
// undo. (Logging still notes itself while it is off — it costs nothing, and
// undoAvailable() checks the record against the job at the tap anyway.)
function setUndo(enabled) {
  state.undoEnabled = !!enabled;
  if (!state.undoEnabled) state.lastLog = null;
  save();
}

// V99 (8A): map pins, per phone. Off hides only the ways of adding one — the 📍
// button on a fail and the offer after logging one (9A).
function setMapPinEnabled(enabled) {
  state.mapPinEnabled = !!enabled;
  if (!state.mapPinEnabled && typeof mapPinOfferHide === 'function') mapPinOfferHide();
  save();
}

// V100 (7A, 8A): one of the three reminder timings, per phone. field =
// 'exportAfter' | 'unlockedAt' | 'backupDays'; anything not on that field's list
// falls back through normaliseReminders. Switching the not-exported reminder
// off also leaves its Jobs-list filter.
function setReminder(field, value) {
  const r = normaliseReminders(state.reminders);
  if (Object.prototype.hasOwnProperty.call(r, field)) r[field] = String(value);
  state.reminders = normaliseReminders(r);
  if (state.reminders.exportAfter === 'off' && state.sessionFilter === 'remindexport') state.sessionFilter = 'all';
  save();
}

function setSound(enabled) {
  state.soundEnabled = !!enabled;
  save();
  if (state.soundEnabled) playSound('pass');
}

// v17: item timestamps on/off.
// v61: this NO LONGER GATES CAPTURE. `ts` is now stamped on every item's first
// log regardless of this flag (see saveItem and the note in config.js); the flag
// gates EXPOSURE only — the Time line under an item in the Overview, and the
// Time column in the CSV. Existing items are untouched either way: turning it on
// doesn't backfill anything, turning it off doesn't strip stamps already
// recorded. Nothing here needed to change for v61 — this comment did, because
// the old one now describes behaviour the app no longer has.
function setTimestamps(enabled) {
  state.timestampsEnabled = !!enabled;
  save();
}

// ============== V90 (R18) — the photo manager ==============
// Settings → Backup → Manage photos. See what's on this phone and what's in the
// cloud, and decide what stays where — iMessage "review attachments" style.
// Markup: renderPhotoManager() in render-review.js. State: state.photoMgr
// (state.js), all transient. Actions: pm-* in dispatch.js.
//
// It READS only what the phone already knows (state.photoMeta — this phone's
// photos; state.photoCloud — photos known in the cloud, V89) until the engineer
// taps "Look in the cloud" (3A), which reads rows only (sync.js syncPhotoBrowse)
// and keeps them in memory. Every action goes through a path that already
// existed:
//   remove from phone = photosRemoveQuiet (known-in-cloud only, notes nothing)
//   download          = syncPhotoDownload (cloud-only photos of jobs HERE — 4A)
//   delete            = photoDelete / photoDeleteCloudOnly (the V89 ledger path);
//                       a photo found by the look is made known first
//                       (syncPhotoKnowForDelete), then the same ledger path.
// ⚠ 8A: nothing on a LOCKED job is deleted here, signed in or out. Removing it
// from the phone is fine — the cloud keeps it.
//
// The screen has no text inputs (two selects only), so it may render() freely;
// previews arriving are painted in place, not by a render.

function _pmVisible() {
  return typeof _photoCloudVisible === 'function' && _photoCloudVisible();
}

function _pmReset(keepView) {
  const old = state.photoMgr || {};
  state.photoMgr = {
    filter: keepView ? (old.filter || 'all') : 'all',
    sort: keepView ? (old.sort || 'newest') : 'newest',
    selecting: false,
    selected: {},
    shown: 0,
    busy: '',
    cloud: null,
    names: null,   // V146 (1A): the names of jobs not on this device (_pmNameJobs)
    preview: null,
    thumbGen: (old.thumbGen || 0) + 1,   // stops a preview round still going
  };
}

// V96 (Stage 7): opening a Settings group. A group with one visible page opens
// that page straight away (Engineer & Tester, Phone & Display): a list with one
// row is a wasted tap. settingsCategory is left null, so Back from the page
// returns to the hub — the place the user actually was. Account & Sync always
// shows its list (or the access-code box while locked), even if it shrinks.
function settingsOpenCategory(id) {
  state.cloudCodeMessage = '';
  const cat = SETTINGS_CATEGORIES.find(c => c.id === id);
  const pages = (cat && cat.id !== 'catCloud' && typeof settingsCategoryPages === 'function')
    ? settingsCategoryPages(cat) : [];
  // V224: the account, syncing and the plan are one page (render-help.js renderCloudAccount).
  if (cat && cat.id === 'catCloud' && typeof cloudPagesUnlocked === 'function' && cloudPagesUnlocked() && !(typeof settingsWideOn === 'function' && settingsWideOn())) {
    state.settingsCategory = null;
    setView('cloudAccount');
    return;
  }
  if (pages.length === 1 && !(SETTINGS_PAGE_META[pages[0]] || {}).action) {
    state.settingsCategory = null;
    setView(pages[0]);
    return;
  }
  state.settingsCategory = id;
  setView('settingsCategory');
}

// V96: Manage photos and Jobs on this phone are reached from the Backup page,
// from their own rows in Data, from search, and (jobs) from the Jobs screen's
// tidy offer. Back used to go to the Backup page from all of them. Now each
// opener notes where it was, and Back goes there. V97: their buttons moved to
// Phone Storage, which is also the fallback. V130 (3A): the Backup page left
// the list — it has opened none of them since V97.
const _MGR_RETURN_VIEWS = ['settingsStorage', 'settingsCategory', 'settings', 'sessions', 'cloudStorage'];   // V108: + Cloud Storage
function mgrNoteReturn() {
  state.mgrReturnView = _MGR_RETURN_VIEWS.indexOf(state.view) !== -1 ? state.view : 'settingsStorage';
}
function mgrGoBack() {
  const v = state.mgrReturnView || 'settingsStorage';
  state.mgrReturnView = null;
  setView(v);
  // V108: back on Cloud Storage from Manage Photos — photos may have gone.
  if (v === 'cloudStorage' && typeof cloudStoreLoad === 'function') cloudStoreLoad();
}

function photoMgrOpen() {
  _pmReset(false);
  setView('photoManager');
  photoMgrLoadThumbs();
  _pmNameJobs();   // V146 (1A)
}

// V146 (1A): the manager opens with photos the phone already knows are in the
// cloud for jobs no longer on it. Their headings used to say only "A job not on
// this phone" until "Look in the cloud" was tapped. Now their names are read
// once, quietly, as the manager opens (sync.js syncJobNames — five fields a
// job, never a photo). No signal, or signed out: the heading stays unnamed and
// says its name shows when connected. Nothing is kept after the manager closes.
function _pmNameJobs() {
  const pm = state.photoMgr;
  if (!pm || !_pmVisible() || typeof syncJobNames !== 'function') return;
  if (typeof _syncOffline === 'function' && _syncOffline()) return;
  const onPhone = new Set((state.sessions || []).map(x => String(x && x.id)));
  const meta = state.photoMeta || {};
  const known = state.photoCloud || {};
  const ids = new Set();
  for (const id of Object.keys(meta)) { const s = String((meta[id] || {}).s || ''); if (s && !onPhone.has(s)) ids.add(s); }
  for (const id of Object.keys(known)) { const s = String((known[id] || {}).s || ''); if (s && !onPhone.has(s)) ids.add(s); }
  if (!ids.size) return;
  pm.names = { loading: true, ok: false, jobs: {}, asked: [] };
  syncJobNames(Array.from(ids)).then((res) => {
    if (state.photoMgr !== pm) return;             // left the screen meanwhile
    pm.names = res && res.ok
      ? { loading: false, ok: true, jobs: res.jobs || {}, asked: res.asked || [] }
      : { loading: false, ok: false, jobs: {}, asked: [] };
    if (state.view === 'photoManager') _pmPaint(false);
  });
}

// Called by setView() on every navigation away. Cheap when there is nothing to do.
function photoMgrLeave() {
  const pm = state.photoMgr;
  if (!pm) return;
  if (pm.preview && pm.preview.own && typeof photoReleaseObjectUrls === 'function') photoReleaseObjectUrls();
  // A fresh object: anything still running for the old screen sees it has gone
  // (state.photoMgr !== pm) and stops. The cloud look is not kept (3A: re-read).
  _pmReset(false);
}

function _pmJobInfo(e, sessById, pm) {
  const sess = sessById.get(e.s);
  if (sess) {
    return {
      onPhone: true, locked: !!sess.locked, orphan: false,
      title: sess.site || sess.name || 'Untitled job',
      client: (typeof clientNameForSession === 'function') ? clientNameForSession(sess) : '',
      date: sess.date || '',
    };
  }
  const cl = pm.cloud;
  const nm = pm.names;   // V146 (1A): read as the manager opened
  const asks = (x) => !!(x && x.ok && Array.isArray(x.asked) && x.asked.indexOf(e.s) !== -1);
  const from = (x) => (x && x.ok && x.jobs && x.jobs[e.s]) || null;
  const j = from(cl) || from(nm);
  // No job (5A) only when the look (or the names read) ASKED about it and the
  // cloud had none, or a deleted one. A job never asked about is just unnamed.
  const asked = asks(cl) || asks(nm);
  if (asked && (!j || j.deleted)) {
    return { onPhone: false, locked: false, orphan: true, title: 'Photos with no job', client: '', date: '' };
  }
  if (j) {
    const c = (j.clientId && typeof clientById === 'function') ? clientById(j.clientId) : null;
    return { onPhone: false, locked: !!j.locked, orphan: false,
      title: j.site || j.name || 'Untitled job', client: c ? c.name : '', date: j.date || '' };
  }
  return { onPhone: false, locked: false, orphan: false, title: 'A job not on this device', client: '', date: '', unnamed: true };
}

// Everything the manager knows, as one list, plus the groups on screen.
// Synchronous — render() calls it (MAP rule 2).
function photoMgrModel() {
  if (!state.photoMgr) _pmReset(false);
  const pm = state.photoMgr;
  const vis = _pmVisible();
  const meta = state.photoMeta || {};
  const known = vis ? (state.photoCloud || {}) : {};
  const gone = new Set();
  for (const t of (state.tombstones || [])) if (t && t.kind === 'photo') gone.add(String(t.id));
  const sessById = new Map();
  for (const s of (state.sessions || [])) if (s && s.id != null) sessById.set(String(s.id), s);

  const all = [];
  for (const id of Object.keys(meta)) {
    const m = meta[id] || {};
    all.push({ id, s: String(m.s || ''), i: String(m.i || ''), b: m.b || 0, a: m.at || '',
      local: true, cloud: !!known[id], src: 'phone', t: !!(known[id] && known[id].t) });
  }
  if (vis) {
    for (const id of Object.keys(known)) {
      if (meta[id] || gone.has(id)) continue;
      const e = known[id];
      if (!e || !e.s || !e.i) continue;
      all.push({ id, s: e.s, i: e.i, b: e.b || 0, a: e.a || '', local: false, cloud: true, src: 'known', t: !!e.t });
    }
    const cl = pm.cloud;
    if (cl && cl.ok && Array.isArray(cl.rows)) {
      for (const r of cl.rows) {
        if (meta[r.id] || known[r.id] || gone.has(r.id)) continue;
        // A job on this phone learns its own rows through the pull (rule 24).
        if (sessById.has(r.s)) continue;
        all.push({ id: r.id, s: r.s, i: r.i, b: r.b || 0, a: r.a || '', local: false, cloud: true, src: 'browse', t: !!r.t });
      }
    }
  }
  const byId = new Map();
  for (const e of all) { Object.assign(e, _pmJobInfo(e, sessById, pm)); byId.set(e.id, e); }

  // Totals (6A). The cloud line says what it covers: before a look, only what
  // this phone knows; after, everything the account holds.
  const totals = { phoneN: 0, phoneB: 0, cloudN: 0, cloudB: 0, cloudAll: false,
    awayN: 0, awayJobs: 0, orphanN: 0 };
  for (const e of all) if (e.local) { totals.phoneN++; totals.phoneB += e.b || 0; }
  // V90.1: what lies beyond this phone's jobs — the look's result line says it,
  // so a look that finds nothing new says so instead of looking like a sync.
  const awayJobs = new Set();
  for (const e of all) {
    if (e.onPhone) continue;
    if (e.orphan) totals.orphanN++;
    else { totals.awayN++; awayJobs.add(e.s); }
  }
  totals.awayJobs = awayJobs.size;
  if (vis) {
    const cl = pm.cloud;
    if (cl && cl.ok && Array.isArray(cl.rows)) {
      totals.cloudAll = !cl.capped;
      for (const r of cl.rows) if (!gone.has(r.id)) { totals.cloudN++; totals.cloudB += r.b || 0; }
    } else {
      for (const id of Object.keys(known)) if (!gone.has(id)) { totals.cloudN++; totals.cloudB += (known[id] && known[id].b) || 0; }
    }
  }

  const f = vis ? (pm.filter || 'all') : 'all';
  const keep = (e) => f === 'all' || (f === 'phone' && e.local) || (f === 'cloud' && !e.local)
    || (f === 'notup' && e.local && !e.cloud);

  const groups = new Map();
  for (const e of all) {
    if (!keep(e)) continue;
    const key = e.orphan ? '~orphan' : e.s;
    let g = groups.get(key);
    if (!g) {
      g = { key, title: e.title, client: e.client, date: e.date, onPhone: e.onPhone, locked: e.locked,
            orphan: e.orphan, unnamed: !!e.unnamed, photos: [], bytes: 0, last: '' };
      groups.set(key, g);
    }
    g.photos.push(e);
    g.bytes += e.b || 0;
    if (String(e.a) > g.last) g.last = String(e.a);
  }
  const list = Array.from(groups.values());
  list.forEach((g) => g.photos.sort((a, b) => String(a.a).localeCompare(String(b.a)) || a.id.localeCompare(b.id)));
  const when = (g) => g.date || String(g.last).slice(0, 10);
  const sort = pm.sort || 'newest';
  list.sort((a, b) => {
    if (a.orphan !== b.orphan) return a.orphan ? 1 : -1;          // no job: always last
    if (sort === 'space' && a.bytes !== b.bytes) return b.bytes - a.bytes;
    const d = when(a).localeCompare(when(b));
    if (d) return sort === 'oldest' ? d : -d;
    return String(a.title).localeCompare(String(b.title)) || a.key.localeCompare(b.key);
  });

  // One page at a time (11A): a grid of hundreds never builds at once.
  const page = (typeof PHOTO_MGR_PAGE === 'number') ? PHOTO_MGR_PAGE : 48;
  const limit = pm.shown > 0 ? pm.shown : page;
  let total = 0;
  for (const g of list) total += g.photos.length;
  let left = limit;
  const shownGroups = [];
  for (const g of list) {
    if (left <= 0) break;
    const take = g.photos.slice(0, left);
    left -= take.length;
    shownGroups.push(Object.assign({}, g, { shown: take }));
  }
  return { vis, filter: f, groups: shownGroups, allGroups: list, total,
    more: Math.max(0, total - limit), byId, totals };
}

function _pmSelected(ids) {
  const model = photoMgrModel();
  const want = Array.isArray(ids) ? ids : Object.keys(state.photoMgr.selected || {});
  return want.map((id) => model.byId.get(String(id))).filter(Boolean);
}

function _pmPaint(thumbs) {
  render();
  if (thumbs) photoMgrLoadThumbs();
}

// ---- previews (11A) ----
// Tiles show small previews: a cloud photo's comes down (about 10 KB, only for
// tiles on screen); this phone's own is made here from the photo (a full
// 1280px picture per tile would fill a phone's memory). Kept for the session
// (photos.js), so scrolling back or reopening costs nothing. One at a time.
function _pmWithin(p, ms) {
  let timer = null;
  return Promise.race([p, new Promise((res) => { timer = setTimeout(() => res(null), ms); })])
    .then((v) => { if (timer) clearTimeout(timer); return v; });
}

function _pmThumbFor(e) {
  if (e.local) {
    if (typeof photoThumbBlob !== 'function') return Promise.resolve(null);
    return photoBlob(e.id).then((b) => b ? _pmWithin(photoThumbBlob(b), 8000) : null);
  }
  if (!e.t || typeof syncPhotoThumb !== 'function') return Promise.resolve(null);
  return syncPhotoThumb(e.id, e.src === 'browse' ? { t: 1 } : undefined);
}

function _pmPaintThumb(id, url) {
  try {
    const el = document.getElementById('pm-t-' + id);
    if (el && url) el.innerHTML = `<img src="${escapeHTML(url)}" alt="" loading="lazy">`;
  } catch { /* the next render shows it */ }
}

function photoMgrLoadThumbs() {
  const pm = state.photoMgr;
  if (!pm || state.view !== 'photoManager') return Promise.resolve();
  const gen = pm.thumbGen = (pm.thumbGen || 0) + 1;
  const model = photoMgrModel();
  const want = [];
  for (const g of model.groups) for (const e of g.shown) if (!photoThumbCached(e.id)) want.push(e);
  return want.reduce((chain, e) => chain.then(() => {
    // A newer round (or leaving the screen) stops this one starting more…
    if (state.photoMgr !== pm || pm.thumbGen !== gen || state.view !== 'photoManager') return null;
    return _pmThumbFor(e).then((blob) => {
      // …but a preview already on its way is kept: it was paid for.
      if (!blob) return;
      const url = photoThumbRemember(e.id, blob);
      if (state.view === 'photoManager') _pmPaintThumb(e.id, url);
      if (pm.preview && pm.preview.id === e.id && !pm.preview.url) { pm.preview.url = url; pm.preview.loading = false; render(); }
    }, () => null);
  }), Promise.resolve()).catch(() => { /* a missing preview stays a placeholder */ });
}

// ---- controls ----
function photoMgrSetFilter(v) {
  const ok = ['all', 'phone', 'cloud', 'notup'];
  state.photoMgr.filter = ok.indexOf(v) === -1 ? 'all' : v;
  state.photoMgr.shown = 0;
  _pmPaint(true);
}

function photoMgrSetSort(v) {
  const ok = ['newest', 'oldest', 'space'];
  state.photoMgr.sort = ok.indexOf(v) === -1 ? 'newest' : v;
  state.photoMgr.shown = 0;
  _pmPaint(true);
}

function photoMgrShowMore() {
  const page = (typeof PHOTO_MGR_PAGE === 'number') ? PHOTO_MGR_PAGE : 48;
  const pm = state.photoMgr;
  pm.shown = (pm.shown > 0 ? pm.shown : page) + page;
  _pmPaint(true);
}

// 7A: Select → tap tiles; a job heading's tick takes the whole job.
function photoMgrToggleSelecting() {
  const pm = state.photoMgr;
  if (pm.busy) return;
  pm.selecting = !pm.selecting;
  if (!pm.selecting) pm.selected = {};
  _pmPaint(false);
}

function photoMgrTile(id) {
  const pm = state.photoMgr;
  if (!id || pm.busy) return;
  if (!pm.selecting) { photoMgrPreview(id); return; }
  if (pm.selected[id]) delete pm.selected[id]; else pm.selected[id] = true;
  _pmPaint(false);
}

function photoMgrSelectJob(key) {
  const pm = state.photoMgr;
  if (!pm.selecting || pm.busy) return;
  const g = photoMgrModel().allGroups.find((x) => x.key === key);
  if (!g) return;
  const all = g.photos.every((e) => pm.selected[e.id]);
  g.photos.forEach((e) => { if (all) delete pm.selected[e.id]; else pm.selected[e.id] = true; });
  _pmPaint(false);
}

function _pmForget(ids) {
  const pm = state.photoMgr;
  (ids || []).forEach((id) => { delete pm.selected[id]; });
  if (pm.preview && (ids || []).indexOf(pm.preview.id) !== -1) photoMgrPreviewClose(true);
}

// ---- 3A: Look in the cloud ----
function photoMgrLook() {
  const pm = state.photoMgr;
  if (!_pmVisible() || typeof syncPhotoBrowse !== 'function') return;
  if (pm.cloud && pm.cloud.loading) return;
  if (typeof _syncOffline === 'function' && _syncOffline()) {
    showToast('No signal \u2014 try again when you\u2019re connected');
    return;
  }
  const prev = pm.cloud;
  pm.cloud = Object.assign({}, prev || {}, { loading: true, error: '' });
  _pmPaint(false);
  syncPhotoBrowse().then((res) => {
    if (state.photoMgr !== pm) return;             // left the screen meanwhile
    if (res.ok) {
      pm.cloud = { ok: true, loading: false, error: '', at: new Date().toISOString(),
        rows: res.rows, jobs: res.jobs, asked: res.asked, capped: !!res.capped };
    } else {
      pm.cloud = Object.assign({}, prev && prev.ok ? prev : { ok: false, rows: [], jobs: {}, asked: [] }, {
        loading: false,
        error: res.offline ? 'No signal \u2014 try again when you\u2019re connected.' : (res.error || 'Couldn\u2019t reach the cloud. Try again.'),
      });
    }
    pm.shown = 0;
    if (state.view === 'photoManager') _pmPaint(true);
  });
}

// ---- the preview (tap a tile outside Select) ----
function photoMgrPreview(id) {
  const pm = state.photoMgr;
  const e = photoMgrModel().byId.get(String(id));
  if (!e) return;
  pm.preview = { id: e.id, url: photoThumbCached(e.id) || '', loading: true, own: false };
  _pmPaint(false);
  if (e.local) {
    photoBlob(e.id).then((blob) => {
      if (state.photoMgr !== pm || !pm.preview || pm.preview.id !== e.id) return;
      const url = blob ? photoObjectUrl(blob) : '';
      if (url) { pm.preview.url = url; pm.preview.own = true; }
      pm.preview.loading = false;
      render();
    });
    return;
  }
  if (pm.preview.url || !e.t) { pm.preview.loading = false; render(); return; }
  _pmThumbFor(e).then((blob) => {
    if (state.photoMgr !== pm || !pm.preview || pm.preview.id !== e.id) return;
    if (blob) pm.preview.url = photoThumbRemember(e.id, blob);
    pm.preview.loading = false;
    render();
  });
}

function photoMgrPreviewClose(quiet) {
  const pm = state.photoMgr;
  if (pm.preview && pm.preview.own && typeof photoReleaseObjectUrls === 'function') photoReleaseObjectUrls();
  pm.preview = null;
  if (!quiet) _pmPaint(false);
}

function _pmIdsOrSelected(arg) {
  return arg ? [String(arg)] : Object.keys(state.photoMgr.selected || {});
}

const _pmPlural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---- remove from phone (known in the cloud only) ----
function photoMgrRemove(arg) {
  const pm = state.photoMgr;
  if (pm.busy || typeof syncPhotosUploadedIds !== 'function') return;
  const sel = _pmSelected(_pmIdsOrSelected(arg));
  const up = syncPhotosUploadedIds();
  const go = sel.filter((e) => e.local && up.has(e.id));
  const kept = sel.filter((e) => e.local && !up.has(e.id)).length;
  if (!go.length) {
    showToast(kept
      ? 'Those photos haven\u2019t reached the cloud yet, so they stay on this device'
      : 'Those photos aren\u2019t on this device');
    return;
  }
  const bytes = go.reduce((n, e) => n + (e.b || 0), 0);
  openConfirmSheet({
    title: `Remove ${_pmPlural(go.length, 'photo')} from this device?`,
    message: `This frees about ${formatBytes(bytes)} on this device. Your cloud copy keeps them, and you can download them again at any time. ` +
      (kept ? `${_pmPlural(kept, 'photo')} not in the cloud yet ${kept === 1 ? 'is' : 'are'} kept. ` : '') +
      'Your jobs and results are not affected.',
    confirmLabel: 'Remove',
    danger: false,
    onConfirm: () => {
      // Ask again at the moment of removing: only what is known in the cloud NOW.
      const now = syncPhotosUploadedIds();
      const ids = go.map((e) => e.id).filter((id) => now.has(id));
      pm.busy = 'Removing\u2026';
      _pmPaint(false);
      photosRemoveQuiet(ids, true).then((n) => {
        pm.busy = '';
        if (n < 0) { showToast('Couldn\u2019t remove the photos. Try again.'); _pmPaint(false); return; }
        _pmForget(ids);
        showToast(`Removed ${_pmPlural(n, 'photo')} from this device`);
        _pmPaint(true);
      });
    },
  });
}

// ---- download (cloud-only photos of jobs on this phone — 4A) ----
function _pmPaintBusy() {
  try {
    const el = document.getElementById('pm-busy');
    if (el) el.textContent = state.photoMgr.busy || '';
  } catch { /* shown on the next render */ }
}

function photoMgrDownload(arg) {
  const pm = state.photoMgr;
  if (pm.busy || typeof syncPhotoDownload !== 'function') return;
  const sel = _pmSelected(_pmIdsOrSelected(arg));
  const go = sel.filter((e) => !e.local && e.src === 'known' && e.onPhone);
  const away = sel.filter((e) => !e.local && !(e.src === 'known' && e.onPhone)).length;
  if (!go.length) {
    showToast(away
      ? 'Those photos\u2019 jobs aren\u2019t on this device. You can see and delete them here, but not download them yet'
      : 'Those photos are already on this device');
    return;
  }
  const ids = go.map((e) => e.id);
  pm.busy = `Downloading 0 of ${ids.length}\u2026`;
  _pmPaint(false);
  syncPhotoDownload(ids, (done, total) => { pm.busy = `Downloading ${done} of ${total}\u2026`; _pmPaintBusy(); }).then((res) => {
    pm.busy = '';
    if (res.offline) showToast('No signal \u2014 the photos are safe in the cloud. Try again when you\u2019re connected.');
    else if (res.notReady) showToast('Photos are still loading \u2014 try again in a moment');
    else if (res.failed) showToast(`Downloaded ${res.got}. Couldn\u2019t download ${res.failed} \u2014 try again later.`);
    else showToast(`Downloaded ${_pmPlural(res.got, 'photo')}` + (away ? ` \u00b7 ${away} left: their jobs aren\u2019t on this device` : ''));
    const here = ids.filter((id) => state.photoMeta && state.photoMeta[id]);
    here.forEach((id) => { delete pm.selected[id]; });
    if (state.photoMgr === pm && state.view === 'photoManager') _pmPaint(true);
  });
}

// ---- delete (everywhere when signed in — 9A; never on a locked job — 8A) ----
function photoMgrDelete(arg) {
  const pm = state.photoMgr;
  if (pm.busy) return;
  const vis = _pmVisible();
  const sel = _pmSelected(_pmIdsOrSelected(arg));
  const locked = sel.filter((e) => e.locked).length;
  const go = sel.filter((e) => !e.locked && (e.local || vis));
  if (!go.length) {
    showToast(locked
      ? 'Those photos are on a finished job. Reopen the job first to delete them.'
      : 'Nothing to delete');
    return;
  }
  const n = go.length;
  const bytes = go.reduce((t, e) => t + (e.b || 0), 0);
  const lockedNote = locked
    ? ` ${_pmPlural(locked, 'photo')} on finished jobs ${locked === 1 ? 'is' : 'are'} left alone \u2014 reopen the job first to delete ${locked === 1 ? 'it' : 'them'}.`
    : '';
  openConfirmSheet({
    title: vis ? `Delete ${_pmPlural(n, 'photo')} everywhere?` : `Delete ${_pmPlural(n, 'photo')}?`,
    message: vis
      ? `This deletes ${_pmPlural(n, 'photo')} (${formatBytes(bytes)}) from this device and from your cloud copy, so they go from every phone too. It can\u2019t be undone.${lockedNote}`
      : `This permanently deletes ${_pmPlural(n, 'photo')} (${formatBytes(bytes)}) from this device. If you haven\u2019t exported them, they can\u2019t be recovered.${lockedNote}`,
    confirmLabel: `Delete ${_pmPlural(n, 'photo')}`,
    onConfirm: () => {
      const locals = go.filter((e) => e.local);
      const knownOnly = go.filter((e) => !e.local && e.src === 'known');
      const found = go.filter((e) => e.src === 'browse');
      pm.busy = 'Deleting\u2026';
      _pmPaint(false);
      let gone = 0;
      locals.reduce((chain, e) => chain.then(() => photoDelete(e.id).then((ok) => { if (ok) gone++; })), Promise.resolve())
        .then(() => {
          knownOnly.forEach((e) => { if (photoDeleteCloudOnly(e.id)) gone++; });
          // A photo the look found becomes known FIRST, then takes the same path.
          return (found.length && typeof syncPhotoKnowForDelete === 'function')
            ? syncPhotoKnowForDelete(found).then(() => { found.forEach((e) => { if (photoDeleteCloudOnly(e.id)) gone++; }); })
            : null;
        })
        .catch((err) => { console.error('Photo manager delete (non-fatal).', err); })
        .then(() => {
          pm.busy = '';
          locals.forEach((e) => { if (typeof photoThumbForget === 'function') photoThumbForget(e.id); });
          _pmForget(go.map((e) => e.id));
          showToast(gone === n ? `Deleted ${_pmPlural(n, 'photo')}` : `Deleted ${gone} of ${n} photos \u2014 try the rest again`);
          if (state.photoMgr === pm && state.view === 'photoManager') _pmPaint(true);
        });
    },
  });
}

// ============== V91 (roadmap Stage 4) — safe in the cloud ==============
//
// Settings → Backup → Jobs on this phone (5A), the tidy-up offer (8A, 9A — O4)
// and every path that takes jobs off this phone. Signed in only: signed out
// there is no cloud to keep anything, and the V14 clear-old-sessions is
// unchanged.
//
// ⚠ One rule for every removal: sync first when there is signal, then check
// (3A), then check AGAIN at the moment of removing (syncPruneFilter, fresh).
// A job comes off this phone only if it is safe in the cloud (sync.js
// syncJobsSafety). What is removed is recorded as cleared (the pull leaves it in
// the cloud) and can be brought back from the Jobs screen's "In the cloud" tab
// (V93 7A — the V91 Cleared section became a link there; one path).
//
// The screen has no text inputs, so it may render() freely.

function _jmReset() {
  const old = state.jobMgr || {};
  state.jobMgr = { filter: 'all', selecting: false, selected: {}, busy: '',
    gen: (old.gen || 0) + 1 };
}

function jobMgrOpen() {
  _jmReset();
  setView('jobManager');
}

// Called by setView() on every navigation away: a fresh object, so anything
// still running for the old screen sees it has gone (state.jobMgr !== jm).
function jobMgrLeave() {
  if (!state.jobMgr) return;
  _jmReset();
}

const _jmPlural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function _jmCutoff(months) {
  const d = new Date();
  d.setMonth(d.getMonth() - (months || 12));
  return reminderLocalDay(d.getTime());
}

// What the tidy-up offer would take off this phone (8A, 9A). Not signed in →
// { active: false }. Old jobs: older than the clear-old age, safe in the cloud.
// Old photos: taken more than the photo age ago, known in the cloud, of jobs
// on this phone that are NOT already in the old-jobs list (those go with their
// job). fresh as syncJobsSafety.
function tidyModel(fresh) {
  const out = { active: false, jobs: [], jobItems: 0, photos: [], photoBytes: 0,
    jobAge: state.pruneAgeMonths || PRUNE_AGE_DEFAULT, photoAge: state.photoAgeMonths || PHOTO_AGE_DEFAULT };
  const safety = (typeof syncJobsSafety === 'function') ? syncJobsSafety(fresh) : null;
  if (!safety) return out;
  out.active = true;
  const jobCut = _jmCutoff(out.jobAge);
  const onScreen = (state.view === 'entry') ? state.activeId : null;
  const going = new Set();
  // V174 (7A): with jobs drifting to the cloud by themselves, the offer is for
  // photos only — Jobs on this phone still removes any job by hand.
  out.drift = (typeof driftActive === 'function') && driftActive();
  for (const s of (out.drift ? [] : (state.sessions || []))) {
    if (!s || s.id === onScreen) continue;
    const r = safety.map.get(String(s.id));
    if (!r || !r.safe || !s.date || !(s.date < jobCut)) continue;
    out.jobs.push(s);
    out.jobItems += (s.items || []).length;
    going.add(String(s.id));
  }
  const vis = typeof _photoCloudVisible === 'function' && _photoCloudVisible();
  if (vis && state.photoMetaReady) {
    const photoCut = _jmCutoff(out.photoAge);
    const known = state.photoCloud || {};
    const jobDate = new Map();
    for (const s of (state.sessions || [])) if (s && s.id != null) jobDate.set(String(s.id), s.date || '');
    const meta = state.photoMeta || {};
    for (const id of Object.keys(meta)) {
      const m = meta[id] || {};
      const job = String(m.s || '');
      if (!known[id] || !jobDate.has(job) || going.has(job) || job === String(onScreen)) continue;
      const when = String(m.at || jobDate.get(job) || '');
      if (!when || !(when < photoCut)) continue;
      out.photos.push(id);
      out.photoBytes += (m.b || 0);
    }
  }
  return out;
}

// ---- the offer (8A): Jobs screen, at most once every TIDY_OFFER_DAYS ----
function tidyOfferDue() {
  if (typeof syncActive !== 'function' || !syncActive()) return null;
  let day = null;
  try { day = localStorage.getItem(TIDY_OFFER_KEY); } catch (e) {}
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
    const next = new Date(day + 'T00:00:00Z');
    next.setUTCDate(next.getUTCDate() + TIDY_OFFER_DAYS);
    if (todayISO() < next.toISOString().slice(0, 10)) return null;
  }
  const m = tidyModel(false);
  return (m.active && (m.jobs.length || m.photos.length)) ? m : null;
}

function tidyOfferAnswered() {
  try { localStorage.setItem(TIDY_OFFER_KEY, todayISO()); } catch (e) {}
}

// ---- the removal flow (every path) ----
// ids: job ids chosen. Syncs first when there's signal (3A), then asks, then
// re-checks at the moment of removing. Works from any screen.
function jobsRemoveAsk(ids, onDone) {
  const want = new Set((ids || []).map(String));
  if (!want.size || typeof syncPruneFilter !== 'function') return;
  const jm = (state.view === 'jobManager') ? state.jobMgr : null;
  const here = () => !jm || (state.jobMgr === jm && state.view === 'jobManager');
  const busy = (text) => { if (jm && here()) { jm.busy = text; render(); } };
  // V92 (3B): `verified` = the cloud's real contents, hashed, read just before
  // asking. With signal every removal needs it; with none the last sync stands.
  let verified = null;
  const pick = () => syncPruneFilter((state.sessions || []).filter(s => s && want.has(String(s.id))), verified || undefined);
  const online = typeof syncActive === 'function' && syncActive() && !(typeof _syncOffline === 'function' && _syncOffline());
  if (online) { if (jm) busy('Checking with the cloud\u2026'); else showToast('Checking with the cloud\u2026'); }
  const first = (online && typeof syncPull === 'function') ? syncPull({ manual: false }).catch(() => false) : Promise.resolve(false);
  const check = () => {
    if (!online || typeof syncVerifyJobs !== 'function') return true;
    const safe = pick().clear.map(s => s.id);
    if (!safe.length) return true;
    return syncVerifyJobs(safe).then((m) => { verified = m; return true; }, () => false);
  };
  return first.then(check).then((ok) => {
    if (!here()) return;
    busy('');
    if (!ok) { showToast('Couldn\u2019t check with the cloud \u2014 try again when the signal is better'); return; }
    const g = pick();
    if (!g.clear.length) {
      const one = g.kept.length === 1 ? g.kept[0] : null;
      showToast(one && typeof syncSafetyText === 'function'
        ? `Can\u2019t take it off this device yet \u2014 ${syncSafetyText(one.r || { why: one.why }).toLowerCase()}`
        : 'None of those can come off this device yet \u2014 they\u2019re not all safe in the cloud');
      return;
    }
    const items = g.clear.reduce((n, s) => n + ((s.items || []).length), 0);
    const kept = g.kept.length;
    openConfirmSheet({
      title: `Remove ${_jmPlural(g.clear.length, 'job')} from this device?`,
      message: `${g.clear.length === 1 ? 'It stays' : 'They stay'} in the cloud and on your other phones, with ${g.clear.length === 1 ? 'its' : 'their'} photos (${_jmPlural(items, 'item')}). ` +
        `You can bring ${g.clear.length === 1 ? 'it' : 'them'} back from ${jobsTabNames().cloud} on the Jobs screen.` +
        (kept ? ` ${_jmPlural(kept, 'job')} not safe in the cloud yet ${kept === 1 ? 'stays' : 'stay'} on this device.` : '') +
        (online ? '' : ' No signal right now: checked against the last sync.'),
      confirmLabel: 'Remove',
      danger: false,
      onConfirm: () => {
        syncWhenIdle(() => {
          // ⚠ The check AT the moment of removing — the cloud may have moved
          // while the sheet was open (a run finished, another phone deleted it).
          const g2 = pick();
          const n = removeJobsFromPhone(g2.clear.map(s => s.id));
          if (jm && here()) {
            g2.clear.forEach(s => { delete jm.selected[String(s.id)]; });
            if (!Object.keys(jm.selected).length) jm.selecting = false;
          }
          render();
          showToast(n ? `Removed ${_jmPlural(n, 'job')} from this device`
            : 'Nothing removed \u2014 they changed while you were deciding');
          if (typeof onDone === 'function') onDone(n);
        });
      },
    });
  });
}

// ---- the tidy-up actions (the offer, the Backup page, the manager's top) ----
function tidyJobsRemove() {
  const m = tidyModel(true);
  tidyOfferAnswered();
  if (!m.jobs.length) { showToast('No old jobs are ready to come off this device'); render(); return; }
  jobsRemoveAsk(m.jobs.map(s => s.id));
}

function tidyPhotosRemove() {
  const m = tidyModel(false);
  tidyOfferAnswered();
  if (!m.photos.length) { showToast('No old photos are ready to come off this device'); render(); return; }
  openConfirmSheet({
    title: `Remove ${_jmPlural(m.photos.length, 'photo')} from this device?`,
    message: `Photos taken more than ${_jmPlural(m.photoAge, 'month')} ago. This frees about ${formatBytes(m.photoBytes)} on this device. ` +
      'Your cloud copy keeps them, and a tap brings any of them back. Your jobs and results are not affected.',
    confirmLabel: 'Remove',
    danger: false,
    onConfirm: () => {
      // Only what is known in the cloud NOW.
      const now = (typeof syncPhotosUploadedIds === 'function') ? syncPhotosUploadedIds() : new Set();
      const ids = m.photos.filter(id => now.has(id));
      photosRemoveQuiet(ids, false).then((n) => {
        if (n < 0) { showToast('Couldn\u2019t remove the photos. Try again.'); return; }
        showToast(`Removed ${_jmPlural(n, 'photo')} from this device`);
        render();
      });
    },
  });
}

function tidyOfferDismiss() {
  tidyOfferAnswered();
  render();
}

function tidyOfferReview() {
  tidyOfferAnswered();
  jobMgrOpen();
}

// ---- Jobs on this phone: the list ----
// Synchronous — render() calls it. Every job that syncs (the example job
// never does), newest first, each with its safety and whether it can come off.
function jobMgrModel() {
  if (!state.jobMgr) _jmReset();
  const jm = state.jobMgr;
  const safety = (typeof syncJobsSafety === 'function') ? syncJobsSafety(false) : null;
  const out = { active: !!safety, rows: [], counts: { all: 0, safe: 0, notyet: 0 }, filter: jm.filter, byId: new Map() };
  if (!safety) return out;
  const onScreen = (state.view === 'entry') ? state.activeId : null;
  const all = [];
  for (const s of (state.sessions || [])) {
    if (!s || !safety.map.has(String(s.id))) continue;
    const r = safety.map.get(String(s.id));
    const pc = (typeof photoCountsForSession === 'function') ? photoCountsForSession(s) : { total: 0, cloud: 0 };
    const row = {
      id: String(s.id), s, r,
      title: s.site || s.name || 'Untitled job',
      client: (typeof clientNameForSession === 'function') ? clientNameForSession(s) : '',
      date: s.date || '', items: (s.items || []).length, photos: pc.total, locked: !!s.locked,
      removable: !!r.safe && s.id !== onScreen,
    };
    all.push(row);
    out.byId.set(row.id, row);
    out.counts.all++;
    if (r.safe) out.counts.safe++; else out.counts.notyet++;
  }
  all.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  out.rows = all.filter(x => jm.filter === 'safe' ? x.r.safe : (jm.filter === 'notyet' ? !x.r.safe : true));
  return out;
}

function jobMgrSetFilter(v) {
  const jm = state.jobMgr;
  jm.filter = (v === 'safe' || v === 'notyet') ? v : 'all';
  render();
}

function jobMgrToggleSelecting() {
  const jm = state.jobMgr;
  if (jm.busy) return;
  jm.selecting = !jm.selecting;
  if (!jm.selecting) jm.selected = {};
  render();
}

function jobMgrTap(id) {
  const jm = state.jobMgr;
  if (!id || jm.busy || !jm.selecting) return;
  const row = jobMgrModel().byId.get(String(id));
  if (!row || !row.removable) {
    if (row && typeof syncSafetyText === 'function') showToast(row.r.safe ? 'That job is open' : syncSafetyText(row.r));
    return;
  }
  if (jm.selected[row.id]) delete jm.selected[row.id]; else jm.selected[row.id] = true;
  render();
}

function jobMgrRemoveSelected() {
  const jm = state.jobMgr;
  if (jm.busy) return;
  const ids = Object.keys(jm.selected || {});
  if (!ids.length) return;
  jobsRemoveAsk(ids);
}

// V93 (7A): the Cleared section is now a way to the cloud tab — one path.
function jobMgrCloudLink() {
  // V199: these are your own jobs, whatever was last looked at there (a look, not a pick: not kept).
  if (!state.cloudJobs) _cloudReset();
  if (!state.cloudJobs.busy) Object.assign(state.cloudJobs, { scope: 'mine', person: '', fails: false, lockf: '' });
  state.jobsTab = 'cloud';
  setView('sessions');
  cloudJobsLoad(false);
}

// V91 (9A): the photo age, from the Backup page (signed in).
function savePhotoAge() {
  const el = document.getElementById('photo-age-input');
  if (!el) return;
  const n = parseInt(el.value, 10);
  if (!Number.isFinite(n) || n < 1 || n > 120) {
    showToast('Enter a whole number of months (1\u2013120)');
    return;
  }
  state.photoAgeMonths = n;
  save();
  render();
}

// ============== V93 (roadmap Stage 5 part 2) — the "In the cloud" tab ==============
//
// The Jobs screen gains two tabs when signed in (4A): On this phone | ☁ In the
// cloud. The cloud tab lists every job the account holds that is NOT on this
// phone — old jobs a fresh phone never brought down (1A), jobs cleared from it
// (3A) — from one LIST read (8A, sync.js syncCloudList: names and counts, never
// a job's contents). The list is kept in memory for the app session
// (state.cloudJobs) with a ⟳ to read it again; it is re-read when this phone
// removes jobs (stale) or a different account is signed in. Search and the
// month groups are worked out on the phone.
//
// Tap a job → it comes down onto this phone and opens (5A, syncBringBack: one
// download; a locked job stays locked). Select → Bring onto this phone for
// several. V107: Select → Delete… deletes from the cloud (below, cloudDeleteOverview).
//
// ⚠ The search box is an input: typing refreshes only #cloud-list-area (as the
// Jobs search does), never render(), or iOS drops the keyboard (MAP rule 3).

// V164 — the one Cloud tab (Teams v1, the business view; round 1A 2A 3A 4A 5A).
//   1A "Showing ▾": Your jobs, then each business this account may read whole
//      (Owner / Team leader / Office of a business of two or more). Picking a
//      business adds person chips (Everyone + each person with jobs there). Solo,
//      or an Engineer: no picker — the tab is exactly Your jobs.
//   2A every job in the cloud is listed — those also on this phone too, marked
//      "On this phone" (a ticked cloud delete never includes one) — and a tap
//      opens it LOOK-ONLY, any job, yours or the business's (cloudLookOpen).
//      Bring onto this phone is a button in that sheet, for your own jobs only.
//   3A by month, newest first, the person on each row in a business, search,
//      and a Fails only switch.
// The business list is sync.js syncBusinessList — a LOOK, held here in memory
// (cj.biz), never stored, never handed to the pull (rule 45; harness 48a / 103).
function _cloudReset() {
  const old = state.cloudJobs || {};
  state.cloudJobs = { loading: false, ok: false, error: '', at: '', uid: '', jobs: [],
    capped: false, photos: false, stale: false, q: old.q || '',
    selecting: false, selected: {}, busy: '',
    scope: '', person: '', fails: !!old.fails, biz: null,   // V164; V199: '' = what was last picked on this device
    lockf: old.lockf === 'cert' || old.lockf === 'open' ? old.lockf : '',   // V171 (6B 8C)
    store: null, storeAsk: null };   // V166 (1A): the Cloud Storage line's figures
}

let _cloudFilter = null;   // V199: the open Filter sheet { sheet, close } (render-review.js)

// V199 (7): the Jobs screen's two tabs. Testing: the work on this phone. Business: everything
// in the cloud and the pages for running it — "All Jobs" for somebody who runs none (an Engineer).
// A tutorial's practice phone has no business, so it says All Jobs.
function cloudRunsBusiness() {
  return (typeof officeOrgs === 'function' ? officeOrgs() : cloudScopeChoices()).length > 0;
}
function jobsTabNames() {
  const runs = cloudRunsBusiness();
  return { runs, phone: 'Testing', cloud: runs ? 'Business' : 'All Jobs' };
}

function cloudTabActive() {
  return state.jobsTab === 'cloud' && typeof syncActive === 'function' && syncActive();
}

// The tab switch. Opening the cloud tab reads the list unless this session
// already has a good one for this account.
function jobsTabSet(tab) {
  const t = tab === 'cloud' ? 'cloud' : 'phone';
  if (state.jobsTab === t) return;
  state.jobsTab = t;
  if (state.cloudJobs) state.cloudJobs.lockMine = false;   // V193
  if (t === 'cloud') cloudJobsLoad(false);
  else if (state.cloudJobs) { state.cloudJobs.selecting = false; state.cloudJobs.selected = {}; }
  render();
}

// V175 (R86 5A): "Search the cloud for …" under the phone search's results — the
// same words, in the Cloud tab's own search box. Signed in only (the link is not
// drawn signed out); a phone search that is empty does nothing.
function searchCloudFromPhone() {
  const q = String(state.sessionsSearchQuery || '').trim();
  if (!q) return;
  if (typeof syncActive !== 'function' || !syncActive()) return;
  if (!state.cloudJobs) _cloudReset();
  state.cloudJobs.q = q;
  if (state.jobsTab === 'cloud') { render(); return; }
  jobsTabSet('cloud');
}

// V164 (1A): the businesses this phone's account may look at whole. The business
// list (business.js) says the role and the head count; the database's
// can_read_org is the real decision. Never inside a tutorial: the practice phone
// must never show the real phone's businesses.
const CLOUD_SCOPE_ROLES = ['owner', 'team_leader', 'office'];
function cloudScopeChoices() {
  if (typeof _tut !== 'undefined' && _tut) return [];
  if (typeof businessList !== 'function') return [];
  let list = [];
  try { list = businessList(); } catch (e) { list = []; }
  // V165 (1A): …or one member left but someone else's jobs still held (a person
  // removed, their jobs kept) — the cloud says so (business.js businessOthersApply).
  return list.filter(b => b && CLOUD_SCOPE_ROLES.includes(b.role) && (Number(b.n) >= 2 || b.oj === true))
    .map(b => ({ id: b.id, label: (typeof businessLabel === 'function' ? businessLabel(b) : (b.name || 'Your business')) }));
}

// The scope in force: a business only while it is still one of the choices (a
// role changed to Engineer, or removed, falls back to Your jobs at once).
function cloudScope() {
  const cj = state.cloudJobs || {};
  const s = String(cj.scope || _cloudScopeKept());
  if (s === 'mine') return 'mine';
  return cloudScopeChoices().some(c => c.id === s) ? s : 'mine';
}

// V199 (4A): the tab opens on whichever was last picked on this device. Kept beside the
// office layout's business (OFFICE_KEY: { u, org, s }), so it goes when that does.
function officeKeyKeep(uid, patch) {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(OFFICE_KEY) || 'null'); } catch (e) { v = null; }
  const rec = (v && typeof v === 'object' && v.u === uid) ? v : { u: uid };
  try { localStorage.setItem(OFFICE_KEY, JSON.stringify(Object.assign(rec, patch))); } catch (e) { /* no room: this visit only */ }
}
// V222 (s1): never picked on this device, it opens on the business, not on "Your jobs".
function _cloudScopeFirst() {
  const list = cloudScopeChoices(), d = list.length > 1 && typeof businessDefault === 'function' ? businessDefault() : null;
  const hit = (d && list.find(b => b.id === d.id)) || list[0];
  return hit ? hit.id : 'mine';
}
function _cloudScopeKept() {
  const uid = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  try {
    const v = JSON.parse(localStorage.getItem(OFFICE_KEY) || 'null');
    return (v && uid && v.u === uid && typeof v.s === 'string' && v.s) ? v.s : _cloudScopeFirst();
  } catch (e) { return _cloudScopeFirst(); }
}
function _cloudScopeKeep(s) {
  const uid = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  if (uid && !(typeof officeLevel === 'function' && officeLevel())) officeKeyKeep(uid, { s });
}

function cloudScopeSet(v) {
  if (!state.cloudJobs) _cloudReset();
  const cj = state.cloudJobs;
  const want = String(v || 'mine');
  const next = (want !== 'mine' && cloudScopeChoices().some(c => c.id === want)) ? want : 'mine';
  if (cj.busy) return;
  cj.scope = next;
  _cloudScopeKeep(next);   // V199 (4A)
  cj.lockMine = false;   // V193
  cj.person = '';
  cj.selecting = false;
  cj.selected = {};
  cloudJobsLoad(false);
  render();
}

function cloudPersonSet(u) {
  const cj = state.cloudJobs;
  if (!cj) return;
  cj.person = String(u || '');
  render();
}

function cloudFailsToggle() {
  if (!state.cloudJobs) _cloudReset();
  state.cloudJobs.fails = !state.cloudJobs.fails;
  render();
}

// V171 (6B 8C): in a business's view, "Needs certificate" (locked, no number yet)
// and "Not locked yet" — one at a time (they can't both be true of a job); a
// second tap on the same one turns it off.
function cloudLockFilter(v) {
  if (!state.cloudJobs) _cloudReset();
  const want = (v === 'cert' || v === 'open') ? v : '';
  state.cloudJobs.lockf = (state.cloudJobs.lockf === want) ? '' : want;
  if (!state.cloudJobs.lockf) state.cloudJobs.lockMine = false;   // V193
  render();
}

function _cloudOfflineWords() { return 'No signal — the cloud list needs a connection.'; }

// V184: the list is drawn on two screens — the Cloud tab, and the Certificates page, which
// paints in place (its search box may have the keyboard).
function _cloudListPaint() {
  if (typeof cloudFilterPaint === 'function') cloudFilterPaint();   // V199: the sheet's count, if it is up
  if (state.view === 'sessions') render();
  else if (state.view === 'certificates' && typeof certsPaint === 'function') certsPaint();
}

function cloudJobsLoad(force) {
  if (!state.cloudJobs) _cloudReset();
  const scope = cloudScope();
  if (scope !== 'mine') return _cloudBizLoad(scope, force);
  const cj = state.cloudJobs;
  if (cj.loading) return;
  const uid = (typeof _syncCurrentUserId === 'function') ? _syncCurrentUserId() : '';
  if (!force && cj.ok && !cj.stale && cj.uid === uid) return;
  if (typeof syncCloudList !== 'function') return;
  if (typeof _syncOffline === 'function' && _syncOffline()) {
    cj.error = _cloudOfflineWords();
    _cloudListPaint();
    return;
  }
  cj.loading = true;
  cj.error = '';
  _cloudLineLoad(cj, '');   // V166 (1A): the line's figures, read with the list
  binCountLoad(!!force);   // V172: Recently Deleted's count, with the list
  _cloudListPaint();
  syncCloudList().then((res) => {
    if (state.cloudJobs !== cj) return;
    cj.loading = false;
    if (res.ok) {
      Object.assign(cj, { ok: true, stale: false, error: '', at: new Date().toISOString(), uid: res.uid,
        jobs: res.jobs, capped: res.capped, photos: res.photos });
    } else {
      cj.error = res.offline ? _cloudOfflineWords() : (res.error || 'Couldn’t reach the cloud. Try again.');
    }
    _cloudListPaint();
  });
}

// V164: a business's list — read when the business is picked, again with ⟳.
// One business at a time; another pick starts a fresh read (an answer for a
// business no longer picked is dropped).
function _cloudBizLoad(org, force) {
  const cj = state.cloudJobs;
  const uid = (typeof _syncCurrentUserId === 'function') ? _syncCurrentUserId() : '';
  const b = cj.biz;
  if (b && b.org === org && b.loading) return;
  if (!force && b && b.org === org && b.ok && b.uid === uid) return;
  if (typeof syncBusinessList !== 'function') return;
  const nb = { org, loading: false, ok: false, error: '', at: '', uid, jobs: [], people: [], capped: false, photos: false };
  cj.biz = nb;
  if (typeof _syncOffline === 'function' && _syncOffline()) {
    nb.error = _cloudOfflineWords();
    _cloudListPaint();
    return;
  }
  nb.loading = true;
  nb.store = null; nb.storeAsk = null;
  _cloudLineLoad(nb, org);   // V166 (1A): the business's figures, read with its list
  _cloudListPaint();
  syncBusinessList(org).then((res) => {
    if (state.cloudJobs !== cj || cj.biz !== nb) return;
    nb.loading = false;
    if (res.ok) {
      Object.assign(nb, { ok: true, error: '', at: new Date().toISOString(), uid: res.uid,
        jobs: res.jobs, people: res.people, capped: res.capped, photos: res.photos });
    } else {
      nb.error = res.offline ? _cloudOfflineWords() : (res.error || 'Couldn’t reach the cloud. Try again.');
    }
    _cloudListPaint();
  });
}

// The state the tab draws from for the scope in force: { loading, ok, error,
// at, capped } — Your jobs' own, or the picked business's.
function cloudScopeStatus() {
  const cj = state.cloudJobs || {};
  const scope = cloudScope();
  if (scope === 'mine') return { scope, loading: !!cj.loading, ok: !!cj.ok, error: cj.error || '', at: cj.at || '', capped: !!cj.capped };
  const b = (cj.biz && cj.biz.org === scope) ? cj.biz : null;
  if (!b) return { scope, loading: false, ok: false, error: '', at: '', capped: false };
  return { scope, loading: !!b.loading, ok: !!b.ok, error: b.error || '', at: b.at || '', capped: !!b.capped };
}

// ---- V166 (1A): the Cloud Storage line ----------------------------------------------
// The Cloud tab's link to Cloud Storage shows the figures — "214 jobs · 1,930
// photos · about 1.2 GB" — for the scope in force: Your jobs (my_storage), or the
// picked business (business_storage — 5A, only offered to those who may read it
// whole). Read WITH the list (cloudJobsLoad / _cloudBizLoad), never at start.
// `holder` is the list's own state (state.cloudJobs, or its .biz), so a read for
// a business no longer picked, or another account, is never shown. Memory only.
// Until it lands, or without the V166 SQL, or when it fails: the plain link.
// It lands in place (#cloud-storage-line) — never render(): the search box may
// have the keyboard (MAP rule 3).
function _cloudLineLoad(holder, org) {
  const fn = org
    ? (typeof syncBusinessStorage === 'function' ? () => syncBusinessStorage(org, false) : null)
    : (typeof syncMyStorage === 'function' ? syncMyStorage : null);
  if (!holder || !fn) return;
  const ask = {};
  holder.storeAsk = ask;
  fn().then((res) => {
    if (holder.storeAsk !== ask) return;
    holder.storeAsk = null;
    // A failed read keeps what this account last had; no SQL means no figures.
    if (res.ok) holder.store = { uid: res.uid, jobs: res.jobs, photos: res.photos };
    else if (res.needsUpdate) holder.store = null;
    _cloudLinePaint();
  });
}

// What the line shows for the scope in force: { jobs, photos, bytes } or null.
function cloudStorageLine() {
  const cj = state.cloudJobs || {};
  const scope = cloudScope();
  const me = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  const holder = scope === 'mine' ? cj : ((cj.biz && cj.biz.org === scope) ? cj.biz : null);
  const st = holder && holder.store;
  if (!st || !me || st.uid !== me) return null;
  return { scope, jobs: st.jobs.n || 0, photos: st.photos.n || 0, bytes: (st.jobs.bytes || 0) + (st.photos.bytes || 0) };
}

function _cloudLinePaint() {
  if (typeof document === 'undefined' || state.view !== 'sessions') return;
  const el = document.getElementById('cloud-storage-line');
  if (!el || typeof renderCloudStorageLineInner !== 'function') return;
  const f = cloudStorageLine();
  el.innerHTML = renderCloudStorageLineInner(f);
  if (typeof cloudStorageLineLabel === 'function') el.setAttribute('aria-label', cloudStorageLineLabel(f));
}

// V184: jobs just certificated — [{ u, id, doc }], the jobs as the cloud answered. The lists
// held here are put right from that, instead of reading every job again (V171 and V183 did,
// twice for a combined one). A job not on a list is left alone.
function cloudRowsTake(list) {
  const cj = state.cloudJobs;
  if (typeof _syncCertBits !== 'function') return;
  const me = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  for (const j of (list || [])) {
    if (!j || !j.doc) continue;
    const bits = _syncCertBits(_syncCertPicks(j.doc)), u = String(j.u || '').toLowerCase(), id = String(j.id);
    if (typeof peopleJobTake === 'function') peopleJobTake(u, id, bits);   // V198
    if (!cj) continue;   // V198: a person's job, with the Jobs page never opened
    if (u === me.toLowerCase()) for (const r of (cj.jobs || [])) if (String(r.id) === id) Object.assign(r, bits);
    for (const r of ((cj.biz && cj.biz.jobs) || [])) if (String(r.id) === id && String(r.user).toLowerCase() === u) Object.assign(r, bits);
  }
  _cloudListPaint();
}

// A row's key: the id for Your jobs (ids are unique within one account); the
// person and id in a business (ids are unique per person only).
function cloudRowKey(j, scope) { return scope === 'mine' ? String(j.id) : String(j.user) + '|' + String(j.id); }

// V193: a list row whose certificate has been made since it was locked. With certificate
// numbers switched off a made one has no number, and used to read as "Needs certificate" for
// ever. supabase today_counts goes by the same rule.
function jobRowCertDone(r) {
  const rp = Date.parse((r && r.rep) || ''), lk = Date.parse((r && r.lk) || '');
  return Number.isFinite(rp) && !(lk > rp);
}

// V200 (5A): the one thing a locked job's card says about its certificate, when there is no
// number to show. `r` a list's row (noCert worked out); `office`: the certificate is the
// office's to make, not this person's, so it isn't put to them as something to do.
const JOB_NEEDS_CERT = 'Finished, needs certificate';   // V222: "Finished" is what a person reads for `locked`
function jobCertWords(r, office) {
  if (!r || r.locked !== true || r.certNo) return '';
  if (r.redo || r.combRedo || r.combDone || r.comb) return 'Finished';
  if (jobRowCertDone(r)) return 'Finished, certificate made';
  if (r.noCert) return r.noCert === 'off' ? 'Finished' : 'Finished, no certificate';
  return office ? 'Finished' : JOB_NEEDS_CERT;
}
function jobCertTagHTML(r, office) {
  const w = jobCertWords(r, office);
  return w ? `<span class="cloud-cert${w === JOB_NEEDS_CERT ? ' is-need' : ''} session-lock-tag">${icon('check')} ${w}</span>` : '';
}

// What the tab shows — pure; render-review draws it, tour draws the practice's.
// Every job in the scope (2A: those on this phone too, `onPhone`), filtered by
// the person (business), Fails only and the search, newest first, by month.
function cloudJobsModel() {
  const cj = state.cloudJobs || {};
  const scope = cloudScope();
  const me = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  const local = new Set((state.sessions || []).map(s => String(s && s.id)));
  const biz = scope !== 'mine' && cj.biz && cj.biz.org === scope ? cj.biz : null;
  const source = scope === 'mine' ? (typeof officeMine === 'function' ? officeMine(cj.jobs || []) : (cj.jobs || [])) : (biz ? (biz.jobs || []) : []);
  const names = new Map(((biz && biz.people) || []).map(p => [p.user, p]));
  const personOf = (j) => {
    if (scope === 'mine') return null;
    const p = names.get(j.user);
    if (p) return { user: j.user, name: p.name || j.engineer || 'No name yet', left: false, you: !!p.you || j.user === me };
    return { user: j.user, name: j.engineer || 'Someone', left: true, you: j.user === me };
  };
  const clientName = (j, split) => {
    if (scope === 'mine' || j.user === me) {
      const c = (j.clientId && typeof clientById === 'function') ? clientById(j.clientId) : null;
      if (c && c.name) return c.name;
    }
    return split.client || '';
  };
  // The people with jobs here, for the chips — in the order of the business's
  // own list (Owner first), then anyone who has left.
  const people = [];
  if (biz) {
    const withJobs = new Set(source.map(j => j.user));
    for (const p of (biz.people || [])) if (withJobs.has(p.user)) people.push({ user: p.user, name: p.name || 'No name yet', left: false, you: !!p.you });
    const seen = new Set(people.map(p => p.user));
    for (const j of source) if (!seen.has(j.user)) { seen.add(j.user); people.push({ user: j.user, name: j.engineer || 'Someone', left: true, you: j.user === me }); }
  }
  const person = (biz && cj.person && people.some(p => p.user === cj.person)) ? cj.person : '';
  const inScope = source.filter(j => !person || j.user === person);
  const need = certNeedFinder();   // V200
  // V206: one job changed puts the whole combined certificate out of date, so every job on it says so.
  const oldComb = new Set(source.filter(j => j.combRedo && j.comb).map(j => j.comb));
  const q = String(cj.q || '').trim().toLowerCase();
  const rows = [];
  const lockf = (scope !== 'mine' || cj.lockMine || cloudRunsBusiness() || (typeof officeFiltersOn === 'function' && officeFiltersOn())) ? (cj.lockf || '') : '';   // V171 (6B 8C): a business's view only — V192: and the office table, a sole trader's too; V193: and from Today on a phone (lockMine), until it's tapped off
  for (const j0 of inScope) {
    const j = j0.combDone && oldComb.has(j0.comb) ? Object.assign({}, j0, { combDone: false, combRedo: true }) : j0;
    if (cj.fails && !(j.fails > 0)) continue;
    const noCert = need(biz ? Object.assign({}, j, { org: scope }) : j).none;   // V200: this job needs none
    if (lockf === 'cert' && !(j.locked === true && ((!noCert && !j.certNo && !j.combDone && !j.comb && !jobRowCertDone(j)) || j.redo || j.combRedo))) continue;   // never made, or corrected since (V167 4A)
    if (lockf === 'open' && j.locked === true) continue;
    const split = (typeof splitSiteSnapshot === 'function') ? splitSiteSnapshot(j.site) : { client: '', site: j.site || '' };
    const client = clientName(j, split);
    const title = split.site || j.name || j.site || 'Untitled job';
    const who = personOf(j);
    const onPhone = (scope === 'mine' || j.user === me) && local.has(String(j.id));
    if (q) {
      const hay = [j.site, j.name, client, j.certNo, j.comb, j.date, (typeof formatDate === 'function' ? formatDate(j.date) : ''),
        who ? who.name : ''].join(' ').toLowerCase();
      if (hay.indexOf(q) === -1) continue;
    }
    rows.push(Object.assign({}, j, { noCert, client, title, who, onPhone, key: cloudRowKey(j, scope), mine: scope === 'mine' || j.user === me }));
  }
  const groups = [];
  let last = null;
  for (const r of rows) {
    const key = /^\d{4}-\d{2}/.test(r.date) ? r.date.slice(0, 7) : '';
    if (!last || last.key !== key) {
      let label = 'No date';
      if (key) {
        const idx = parseInt(key.slice(0, 4), 10) * 12 + parseInt(key.slice(5, 7), 10) - 1;
        label = (typeof formatMonthIndex === 'function') ? formatMonthIndex(idx) : key;
      }
      last = { key, label, rows: [] };
      groups.push(last);
    }
    last.rows.push(r);
  }
  const cloudOnly = scope === 'mine' ? inScope.filter(j => !local.has(String(j.id))).length : 0;
  return { scope, total: inScope.length, cloudOnly, shown: rows.length, groups, people, person, lockf,
    byId: new Map(rows.map(r => [r.key, r])) };
}

function cloudJobsSearch(v) {
  if (!state.cloudJobs) _cloudReset();
  state.cloudJobs.q = String(v || '');
  if (typeof refreshCloudListAreaOnly === 'function') refreshCloudListAreaOnly();
}

// Select is Your jobs only (Bring onto this phone, Delete…) — a business's jobs
// are looked at, never ticked.
function cloudJobsToggleSelecting() {
  const cj = state.cloudJobs;
  if (!cj || cj.busy || cloudScope() !== 'mine') return;
  cj.selecting = !cj.selecting;
  cj.selected = {};
  render();
}

// A tap: in select mode, tick it (never a job already on this phone — 2A);
// otherwise open it look-only (2A, every job).
function cloudJobsTap(id) {
  const cj = state.cloudJobs;
  if (!cj || !id || cj.busy) return;
  const key = String(id);
  if (cj.selecting && cloudScope() === 'mine') {
    const row = cloudJobsModel().byId.get(key);
    if (!row || row.onPhone) {
      if (row && row.onPhone) showToast('It’s on this device — delete it from your Testing list');
      return;
    }
    if (cj.selected[key]) delete cj.selected[key]; else cj.selected[key] = true;
    render();
    return;
  }
  cloudLookOpen(key);
}

// ---- V164 (2A): the look-only job ------------------------------------------------
// state.cloudLook = { key, scope, user, id, org, row, loading, error, doc } —
// memory only, gone when the sheet closes. The sheet (render-review.js
// openCloudLookSheet) has no inputs, so a repaint underneath is harmless; it is
// filled in place when the read lands (renderCloudLookBody).
function cloudLookOpen(key) {
  const m = cloudJobsModel();
  const row = m.byId.get(String(key));
  if (!row) return;
  _cloudLookStart(row, m.scope, '');
}

// V166 (3A): a look opened from a business's Biggest jobs on Cloud Storage
// (`from` 'store') is the same look — the row carries the same fields.
function _cloudLookStart(row, scope, from) {
  const me = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  const look = { key: String(row.key), scope, user: scope === 'mine' ? me : row.user, id: String(row.id),
    org: scope === 'mine' ? '' : scope, row, from: from || '', loading: true, error: '', doc: null };
  if (state.cloudLook) _cloudLookDropPhotos(state.cloudLook);   // V165: a look left open
  state.cloudLook = look;
  if (typeof openCloudLookSheet === 'function') openCloudLookSheet(look);
  _cloudLookRead(look);
}

// The look's read — on opening, and again after a correction (V167) that found
// the job changed under it. Painted in place when it lands.
function _cloudLookRead(look) {
  look.loading = true;
  look.error = '';
  look.doc = null;
  if (typeof _syncOffline === 'function' && _syncOffline()) {
    look.loading = false;
    look.error = 'No signal — opening a job from the cloud needs a connection.';
    if (typeof renderCloudLookBody === 'function') renderCloudLookBody(look);
    return;
  }
  // V187 (2A): a teammate's job from "Also here" is read through also.js (site_also_job).
  // V190: a past job from the Retests page's site page — through retests.js (retest_job).
  const read = look.from === 'also'
    ? (typeof alsoReadJob === 'function' ? alsoReadJob : null)
    : (look.from === 'retest' ? (typeof retestsReadJob === 'function' ? retestsReadJob : null)
      : (typeof syncCloudJob === 'function' ? (l) => syncCloudJob(l.user, l.id, l.org) : null));
  if (!read) return;
  read(look).then((res) => {
    if (state.cloudLook !== look) return;
    look.loading = false;
    if (res.ok) { look.doc = res.doc; look.jobOrg = res.org || ''; }   // V167.1
    else if (res.offline) look.error = 'No signal — opening a job from the cloud needs a connection.';
    else if (res.moved) look.error = 'This job has moved to another business since the list was read.';
    else if (res.gone) look.error = 'This job isn’t in the cloud any more.';
    else look.error = res.error || 'Couldn’t reach the cloud. Try again.';
    if (typeof renderCloudLookBody === 'function') renderCloudLookBody(look);
    if (typeof cloudLookThen === 'function') cloudLookThen(look);   // V222: what was tapped on its card
    if ((res.moved || res.gone) && state.cloudJobs && look.from !== 'also' && look.from !== 'retest') cloudJobsLoad(true);
    if ((res.moved || res.gone) && look.from === 'store' && state.view === 'cloudStorage') cloudStoreLoad();   // V166
    // V174: a drifted job the cloud no longer has for you leaves the Jobs list's group.
    if ((res.moved || res.gone) && look.from === 'drift' && typeof driftForget === 'function') {
      driftForget(look.id);
      if (state.view === 'sessions') render();
    }
  });
}

// ---- V167 (1A 2C 3A 5A 6A 7A): correcting someone else's job ----------------------
// From the look-only job (V164), the Owner, a Team leader or the Office of a
// business corrects a teammate's — or a leaver's — LOCKED job: its site and name,
// and on each item the asset number, description, location, result, readings and
// notes (2C). A result or reading needs a reason (7A). Save goes straight to the
// cloud (6A — supabase correct_job checks it all again and keeps the trail, 5A);
// the person's phone takes it at its next sync. Your own jobs are edited on your
// phone, as always. state.cloudFix = { look, item, from, busy, error } — memory
// only. The sheet has inputs: never render() while it is open (MAP rule 3).
const CLOUD_FIX_JOB_FIELDS = ['site', 'name'];
const CLOUD_FIX_ITEM_FIELDS = ['assetNo', 'itemType', 'location', 'result', 'notes',
  'readings.class', 'readings.earth', 'readings.insulation', 'readings.leakage', 'readings.polarity'];
const CLOUD_FIX_LABELS = { site: 'Site', name: 'Job name', assetNo: 'Asset number', itemType: 'Description',
  location: 'Location', result: 'Result', notes: 'Notes', 'readings.class': 'Class',
  'readings.earth': 'Earth continuity', 'readings.insulation': 'Insulation', 'readings.leakage': 'Leakage',
  'readings.polarity': 'Polarity' };
// The cloud's own limits (correct_job): the same here, so a long value is said
// before Save rather than refused after it.
const CLOUD_FIX_MAX = { notes: 1000, reading: 40, text: 200, reason: 300 };
const _cloudFixIsReading = (f) => f.indexOf('readings.') === 0;

// Whether this look can be corrected: { show, can, why }. Someone else's job: in a
// business this account may read whole (1A — the picker's own rule,
// cloudScopeChoices). V167.1 (Peter, 14 Nov — 1A 2A 3A): your OWN job too, from Your
// jobs or the business view, when you are Owner / Team leader / Office of the
// business the cloud says it is in (solo owners included — a business of one is
// never a picker choice, so this is the stored list's role); on this phone as well
// (it takes the correction at its next sync). Can only once it is locked (3A).
function cloudFixOwnOk(org) {
  if (typeof _tut !== 'undefined' && _tut) return false;
  if (!org || typeof businessList !== 'function') return false;
  let list = [];
  try { list = businessList(); } catch (e) { list = []; }
  return list.some(b => b && b.id === org && CLOUD_SCOPE_ROLES.includes(b.role));
}
function cloudLookFixOrg(look) {
  if (!look || !look.row) return '';
  return look.row.mine ? String(look.jobOrg || '') : String(look.org || '');
}
function cloudLookFixState(look) {
  const no = { show: false, can: false, why: '' };
  if (!look || !look.doc || !look.row) return no;
  if (look.row.mine) {
    // (row.mine is the list's own "yours": Your jobs, or your row in a business.)
    // (A job that moved since is the cloud's to refuse: patgo_correct_moved.)
    if (!look.jobOrg || !cloudFixOwnOk(look.jobOrg)) return no;
    if (look.doc.locked !== true) return { show: true, can: false, why: 'Finish this job before correcting it here, or change it on the device that has it.' };
    return { show: true, can: true, why: '' };
  }
  if (!look.org) return no;
  if (!cloudScopeChoices().some(c => c.id === look.org)) return no;
  if (look.doc.locked !== true) {
    const who = (look.row.who && look.row.who.name) ? look.row.who.name : 'Whoever is testing it';
    return { show: true, can: false,
      why: (look.row.who && look.row.who.left)
        ? 'This job was never finished, so it can’t be corrected.'
        : `${who} is still working on this job. It can be corrected once it’s finished.` };
  }
  return { show: true, can: true, why: '' };
}

// V200 (3A): "No certificate needed" on a locked job in the look. Nothing to say once a
// certificate has been made, or where no job needs one anyway (PDF reports off).
function cloudLookNeed(look) {
  if (!look || !look.doc || look.doc.locked !== true) return null;
  const org = cloudLookFixOrg(look) || look.jobOrg || look.org || '', x = Object.assign({}, look.doc, { org }), a = certNeedFinder()(x);
  const b = typeof _syncCertBits === 'function' ? _syncCertBits(_syncCertPicks(look.doc)) : null;
  if (!b || b.certNo || b.comb || b.combDone || b.combRedo || b.redo || jobRowCertDone(b)) return null;
  return { org, x, need: a.need, none: a.none, set: !a.off || !!a.own || !!a.place };
}
function cloudLookNeedTap() {
  const look = state.cloudLook, n = cloudLookNeed(look);
  if (!n || !n.set || look.needBusy || !cloudLookFixState(look).can) return Promise.resolve(false);
  look.needBusy = true;
  _cloudLookPaint(look);
  return syncCertNeed(look.user, look.id, n.org, certNeedToKeep(n.x, !n.need)).then((res) => {
    look.needBusy = false;
    if (res.ok) {
      if (res.doc) {
        if (state.cloudLook === look) look.doc = res.doc;
        cloudRowsTake([{ u: look.user, id: look.id, doc: res.doc }]);
      }
      if (look.row && look.row.mine && look.row.onPhone && typeof syncPushSoon === 'function') { try { syncPushSoon(0, { pull: true }); } catch (e) { /* the next sync takes it */ } }
    }
    if (state.cloudLook === look) { if (res.ok && !res.doc) _cloudLookRead(look); else _cloudLookPaint(look); }
    showToast(res.ok ? (n.need ? 'No certificate needed for this job' : 'This job needs a certificate')
      : res.offline ? 'You need a signal to change this.'
      : res.needsUpdate ? 'The cloud needs updating first (supabase/v200-no-certificate.sql).'
      : { unlocked: 'This job has been reopened since you opened it.', gone: 'This job isn’t in the cloud any more.', moved: 'This job has moved to another business.',
        not_allowed: 'Only the Owner, a Team leader or the Office can change this.', plan: 'This business’s PATGo plan has ended, so the cloud isn’t taking changes.' }[res.code]
      || res.error || 'That couldn’t be saved. Try again.');
    return res.ok;
  });
}

// The values a correction starts from: the job's, or one item's. Text as text
// ('' for nothing — a number asset reads as its digits); polarity a tick.
function cloudFixCurrent(doc, itemId) {
  const txt = (v) => (typeof v === 'string' || typeof v === 'number') ? String(v) : '';
  if (!itemId) return { site: txt(doc && doc.site), name: txt(doc && doc.name) };   // the sheet shows site as Client and Site (V206)
  const items = (doc && Array.isArray(doc.items)) ? doc.items : [];
  const it = items.find(x => x && typeof x === 'object' && String(x.id) === String(itemId));
  if (!it) return null;
  const rd = (it.readings && typeof it.readings === 'object') ? it.readings : {};
  return { assetNo: txt(it.assetNo), itemType: txt(it.itemType), location: txt(it.location),
    result: txt(it.result), notes: txt(it.notes), 'readings.class': txt(rd.class),
    'readings.earth': txt(rd.earth), 'readings.insulation': txt(rd.insulation),
    'readings.leakage': txt(rd.leakage), 'readings.polarity': rd.polarity === true };
}

// What the sheet's boxes say, made consistent: trimmed text; readings that don't
// belong to the class are emptied, and polarity is Class I only (as the phone's
// readings sheet does — session.js).
function cloudFixNormalise(values, itemId) {
  const v = Object.assign({}, values || {});
  const fields = itemId ? CLOUD_FIX_ITEM_FIELDS : CLOUD_FIX_JOB_FIELDS;
  for (const f of fields) {
    if (f === 'readings.polarity') v[f] = v[f] === true;
    else v[f] = String(v[f] == null ? '' : v[f]).trim();
  }
  if (itemId) {
    const cls = v['readings.class'];
    const keep = (typeof READING_FIELDS_BY_CLASS === 'object' && READING_FIELDS_BY_CLASS[cls]) || [];
    for (const k of ['earth', 'insulation', 'leakage']) if (cls && keep.indexOf(k) === -1) v['readings.' + k] = '';
    const pol = (typeof READING_POLARITY_CLASSES !== 'undefined') ? READING_POLARITY_CLASSES : ['I'];
    if (pol.indexOf(cls) === -1) v['readings.polarity'] = false;
  }
  return v;
}

// The changes to send: only the fields that differ, each with what it was.
function cloudFixChanges(from, values, itemId) {
  const out = [];
  if (!from) return out;
  const v = cloudFixNormalise(values, itemId);
  for (const f of (itemId ? CLOUD_FIX_ITEM_FIELDS : CLOUD_FIX_JOB_FIELDS)) {
    if (v[f] === from[f]) continue;
    const c = { field: f, from: from[f], to: v[f] };
    if (itemId) c.item = String(itemId);
    out.push(c);
  }
  return out;
}

const CLOUD_FIX_WHY = 'Add a reason — a result or a reading can only be changed with one.';
// '' when the correction may be sent, else what to say in the sheet.
function cloudFixCheck(changes, values, reason, itemId) {
  if (!changes.length) return 'Nothing has changed yet.';
  const v = cloudFixNormalise(values, itemId);
  if (!itemId && values && values.clientOnly === true) return 'Add the site as well as the client.';   // V206
  for (const c of changes) {
    const lim = c.field === 'notes' ? CLOUD_FIX_MAX.notes : (_cloudFixIsReading(c.field) ? CLOUD_FIX_MAX.reading : CLOUD_FIX_MAX.text);
    if (typeof c.to === 'string' && c.to.length > lim) return `${CLOUD_FIX_LABELS[c.field]} is too long — ${lim} characters at most.`;
  }
  const why = String(reason == null ? '' : reason).trim();
  if (changes.some(c => c.field === 'result' || _cloudFixIsReading(c.field)) && !why) {
    return CLOUD_FIX_WHY;
  }
  if (why.length > CLOUD_FIX_MAX.reason) return `The reason is too long — ${CLOUD_FIX_MAX.reason} characters at most.`;
  if (itemId && v.result === 'fail' && !v.notes && changes.some(c => c.field === 'result' || c.field === 'notes')) {
    return 'A fail needs its reason — add it in Notes.';
  }
  return '';
}

// V206: the test screen's own rule, in its own words: a number is used once in a job.
function cloudFixTwice(doc, changes, itemId) {
  const c = itemId ? changes.find(x => x.field === 'assetNo') : null, items = doc && Array.isArray(doc.items) ? doc.items.filter(x => x && typeof x === 'object') : [];
  if (!c || !c.to) return '';
  const at = findDuplicateAssetIndex({ items }, c.to, items.findIndex(x => String(x.id) === String(itemId)));
  return at === -1 ? '' : `Asset number ${c.to} already used on item ${at + 1}.`;
}

function cloudFixOpen(itemId) {
  const look = state.cloudLook;
  if (!look || state.cloudFix) return;
  if (!cloudLookFixState(look).can) return;
  const id = itemId ? String(itemId) : '';
  const from = cloudFixCurrent(look.doc, id);
  if (!from) return;
  state.cloudFix = { look, item: id, from, busy: false, error: '' };
  if (typeof openCloudFixSheet === 'function') openCloudFixSheet(state.cloudFix);
}

function cloudFixClose() {
  state.cloudFix = null;
}

function _cloudFixPaint(fix) {
  if (state.cloudFix === fix && typeof paintCloudFixState === 'function') paintCloudFixState(fix);
}

// After a correction: the look's own row and the list's (fails, "make the
// certificate again") follow the job as the cloud now holds it.
function _cloudFixFollow(look, doc) {
  const items = Array.isArray(doc.items) ? doc.items.filter(it => it && typeof it === 'object') : [];
  const fails = items.filter(it => it.result === 'fail').length;
  const bits = _syncCertBits(_syncCertPicks(doc));   // V206: all of it, a combined certificate's too
  // A Your jobs row carries no person: it is yours (V167.1).
  const me = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  const same = (j) => j && String(j.id) === look.id && (j.user || me) === (look.user || '');
  const lists = [];
  const cj = state.cloudJobs;
  if (cj && cj.biz && Array.isArray(cj.biz.jobs)) lists.push(cj.biz.jobs);
  if (cj && Array.isArray(cj.jobs)) lists.push(cj.jobs);   // V167.1: Your jobs
  const cs = state.cloudStore;
  if (cs && Array.isArray(cs.top)) lists.push(cs.top);
  for (const r of [look.row].concat(...lists.map(l => l.filter(same)))) {
    if (!r) continue;
    Object.assign(r, bits, { fails, items: items.length });
    if (typeof doc.site === 'string') r.site = doc.site;
    if (typeof doc.name === 'string') r.name = doc.name;
  }
  // V207: the heading of the open job is made from these when it is opened, so it is made again.
  const at = splitSiteSnapshot(doc.site || '');
  if (look.row) Object.assign(look.row, { title: at.site || doc.name || doc.site || 'Untitled job', client: at.client || '' });
  if (typeof cloudLookTitlePaint === 'function') cloudLookTitlePaint(look);
  if (state.view === 'sessions' && state.jobsTab === 'cloud' && typeof refreshCloudListAreaOnly === 'function') refreshCloudListAreaOnly();
}

// Save: checked here first (the sheet says what's wrong), then the cloud.
// Resolves when the answer has landed (the harness waits on it).
// V219 (R122 1A): a fail corrected to a pass, its notes left as they were — asked, as the engineer is on
// their own phone (V95, session.js failToPassAsk). They print beside the result. True: it has asked;
// the answer goes in the notes box and saves again. Notes changed in the same correction aren't asked about.
function cloudFixNotesAsk(fix, values, reason) {
  const notes = String(fix.from.notes || '').trim();
  if (!fix.item || fix.notesAsked || fix.from.result !== 'fail' || values.result !== 'pass' || !notes || String(values.notes || '').trim() !== notes) return false;
  const strip = stripFailReasons(notes, Object.assign({}, fix.look.doc, { businessId: cloudLookFixOrg(fix.look) }));
  const go = (text) => {
    if (state.cloudFix !== fix) return;
    fix.notesAsked = true;
    const box = document.getElementById('cfx-notes');
    if (box) box.value = text;
    cloudFixSave(Object.assign({}, values, { notes: text }), reason).then((ok) => { if (!ok) fix.notesAsked = false; });
  };
  openChoiceSheet({
    title: 'Change to PASS?', over: 304,
    message: `This item’s notes say “${notes}”. The certificate will print them beside a PASS.`,
    choices: [{ label: strip.found ? (strip.text ? 'Remove the fail reason' : 'Remove the fail reason (clears the notes)') : 'Clear the notes', style: 'primary', onPick: () => go(strip.found ? strip.text : '') },
      { label: 'Keep the notes as they are', style: 'secondary', onPick: () => go(notes) }],
  });
  return true;
}
function cloudFixSave(values, reason) {
  const fix = state.cloudFix;
  if (!fix || fix.busy) return Promise.resolve(false);
  const look = fix.look;
  if (state.cloudLook !== look || !cloudLookFixState(look).can) {
    if (typeof closeCloudFixSheet === 'function') closeCloudFixSheet();
    state.cloudFix = null;
    return Promise.resolve(false);
  }
  const changes = cloudFixChanges(fix.from, values, fix.item);
  const msg = cloudFixCheck(changes, values, reason, fix.item) || cloudFixTwice(look.doc, changes, fix.item);
  if (msg) {
    fix.error = msg; _cloudFixPaint(fix);
    if (msg === CLOUD_FIX_WHY && typeof cloudFixReasonShow === 'function') cloudFixReasonShow();   // V207 (c9)
    return Promise.resolve(false);
  }
  if (typeof syncCorrectJob !== 'function') return Promise.resolve(false);
  if (cloudFixNotesAsk(fix, values, reason)) return Promise.resolve(false);   // V219
  fix.busy = true; fix.error = '';
  _cloudFixPaint(fix);
  return syncCorrectJob(look.user, look.id, cloudLookFixOrg(look), changes, reason).then((res) => {
    if (state.cloudFix !== fix) return false;
    fix.busy = false;
    const own = !!(look.row && look.row.mine);
    const who = (!own && look.row && look.row.who && look.row.who.name && !look.row.who.left) ? look.row.who.name : '';
    const done = () => { if (typeof closeCloudFixSheet === 'function') closeCloudFixSheet(); state.cloudFix = null; };
    if (res.ok) {
      done();
      if (state.cloudLook === look) {
        if (res.doc) { look.doc = res.doc; _cloudFixFollow(look, res.doc); _cloudLookPaint(look); }
        else _cloudLookRead(look);
      }
      // V167.1: your own job on this phone — it comes down at the next sync; start one.
      if (own && look.row.onPhone && typeof syncPushSoon === 'function') {
        try { syncPushSoon(0, { pull: true }); } catch (e) { /* the next sync takes it */ }
      }
      showToast(own ? (look.row.onPhone ? 'Corrected. This device takes it at its next sync.' : 'Corrected in the cloud.')
        : (who ? `Corrected. ${who}’s phone gets it the next time it syncs.` : 'Corrected in the cloud.'));
      return true;
    }
    // The job moved on under the sheet: close it and read the job again.
    const reread = { changed: 'Someone changed this job since you opened it — it’s been read again. Check it and try once more.',
      unlocked: 'This job has been reopened since you opened it, so it can’t be corrected now.',
      gone: 'This job isn’t in the cloud any more.',
      moved: 'This job has moved to another business.',
      not_allowed: 'You can’t correct jobs in this business any more.' };
    if (reread[res.code]) {
      done();
      if (state.cloudLook === look) _cloudLookRead(look);
      showToast(reread[res.code]);
      return false;
    }
    fix.error = res.offline ? 'No signal — a correction needs a connection.'
      : res.needsUpdate ? 'The cloud needs a small update before jobs can be corrected (the V167 database update).'
      // V167.1: a cloud still on V167's function refuses your own job — run the file again.
      : res.code === 'own' ? 'The cloud needs a small update before you can correct your own jobs (run the V167 database update again).'
      : res.code === 'reason' ? CLOUD_FIX_WHY
      : res.code === 'nothing' ? 'Nothing has changed yet.'
      : res.code === 'plan' ? 'This business’s PATGo plan has ended, so the cloud isn’t taking changes.'
      : res.code ? 'The cloud didn’t accept that correction. Check the values and try again.'
      : (res.error || 'Couldn’t reach the cloud. Try again.');
    _cloudFixPaint(fix);
    return false;
  });
}

// Closing forgets everything read for the look — the pictures too (V165).
function cloudLookClose() {
  const look = state.cloudLook;
  state.cloudLook = null;
  if (state.cloudFix && typeof closeCloudFixSheet === 'function') closeCloudFixSheet();   // V167
  state.cloudFix = null;
  if (look) _cloudLookDropPhotos(look);
}

// ---- V165 (2A): photos inside the look-only job ----------------------------------
// "Show photos (N)" — nothing comes down until it's tapped (the cloud download
// principle). look.ph = { loading, error, list: [{ id, item, thumb, url }],
// open: { id, loading, url, error } | null } — memory only. Previews come one at
// a time (a phone, mobile data); a tap opens that photo full size. Every picture
// is a browser object URL made from the download and revoked when the sheet
// closes: nothing is written to this phone's photo store, state.photoCloud or
// storage, for your own job or anyone's.
function _cloudLookUrl(blob) {
  try { return (blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') ? URL.createObjectURL(blob) : ''; }
  catch (e) { return ''; }
}
function _cloudLookRevoke(url) {
  if (!url) return;
  try { if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url); } catch (e) { /* gone already */ }
}
function _cloudLookDropPhotos(look) {
  const ph = look && look.ph;
  if (!ph) return;
  for (const p of (ph.list || [])) { _cloudLookRevoke(p.url); p.url = ''; }
  if (ph.open) { _cloudLookRevoke(ph.open.url); ph.open = null; }
  look.ph = null;
}
function _cloudLookPaint(look) {
  if (state.cloudLook === look && typeof renderCloudLookBody === 'function') renderCloudLookBody(look);
}

function cloudLookPhotosShow() {
  const look = state.cloudLook;
  if (!look || !look.doc || look.ph) return;
  if (typeof syncCloudJobPhotos !== 'function') return;
  if (typeof _syncOffline === 'function' && _syncOffline()) {
    look.phError = 'No signal \u2014 photos need a connection.';
    _cloudLookPaint(look);
    return;
  }
  const ph = { loading: true, error: '', list: [], open: null };
  look.ph = ph;
  look.phError = '';
  _cloudLookPaint(look);
  syncCloudJobPhotos(look.user, look.id).then((res) => {
    if (state.cloudLook !== look || look.ph !== ph) return;
    if (!res.ok) {
      look.ph = null;
      look.phError = res.offline ? 'No signal \u2014 photos need a connection.' : (res.error || 'Couldn\u2019t read the photos. Try again.');
      _cloudLookPaint(look);
      return;
    }
    ph.list = res.photos.map(p => ({ id: p.id, item: p.item, thumb: p.thumb, url: '', tried: !p.thumb }));
    ph.loading = false;
    _cloudLookPaint(look);
    // The previews, one at a time; each paints as it lands.
    let chain = Promise.resolve();
    for (const p of ph.list) {
      if (!p.thumb) continue;
      chain = chain.then(() => {
        if (state.cloudLook !== look || look.ph !== ph) return null;
        return syncCloudLookPhoto(look.user, p.id, false).then((blob) => {
          const url = _cloudLookUrl(blob);
          if (state.cloudLook !== look || look.ph !== ph) { _cloudLookRevoke(url); return; }
          p.url = url; p.tried = true;
          if (!ph.open) _cloudLookPaint(look);
        });
      });
    }
  });
}

// A tap on a preview: that photo, full size, in the sheet. Back returns to the job.
function cloudLookPhotoOpen(photoId) {
  const look = state.cloudLook;
  const ph = look && look.ph;
  const id = String(photoId || '');
  if (!ph || ph.loading || !ph.list.some(p => p.id === id)) return;
  if (ph.open) _cloudLookRevoke(ph.open.url);
  const open = { id, loading: true, url: '', error: '' };
  ph.open = open;
  _cloudLookPaint(look);
  syncCloudLookPhoto(look.user, id, true).then((blob) => {
    const url = _cloudLookUrl(blob);
    if (state.cloudLook !== look || look.ph !== ph || ph.open !== open) { _cloudLookRevoke(url); return; }
    open.loading = false;
    if (url) open.url = url; else open.error = 'Couldn\u2019t open this photo. Check your signal and try again.';
    _cloudLookPaint(look);
  });
}

function cloudLookPhotoBack() {
  const look = state.cloudLook;
  const ph = look && look.ph;
  if (!ph || !ph.open) return;
  _cloudLookRevoke(ph.open.url);
  ph.open = null;
  _cloudLookPaint(look);
}

// V171 (1A 2A): "Make certificate" in the look-only job — the people and the
// locked jobs Correct is for (cloudLookFixState). Your own job that is on this
// phone too: made from the phone's copy, as always. Otherwise from the cloud's
// (report.js produceCloudReport). One at a time.
function cloudLookCert() {
  const look = state.cloudLook;
  if (!look || !look.doc || look.loading || look.certBusy) return Promise.resolve(false);
  if (!cloudLookFixState(look).can) return Promise.resolve(false);
  const local = (look.row && look.row.mine) ? (state.sessions || []).find(s => s && String(s.id) === String(look.id)) : null;
  if (local && typeof produceReport === 'function') return produceReport(local.id).then(() => true, () => false);
  if (typeof produceCloudReport !== 'function') return Promise.resolve(false);
  look.certBusy = true;
  const btn = (typeof document !== 'undefined') ? document.getElementById('cloud-cert-btn') : null;
  if (btn) { btn.disabled = true; btn.textContent = 'Making the certificate\u2026'; }
  return produceCloudReport(look).then(() => true, () => false).then((r) => {
    look.certBusy = false;
    if (state.cloudLook === look && typeof renderCloudLookBody === 'function') renderCloudLookBody(look);
    return r;
  });
}

// ---- V172 (R83 — 2C 3B 6A 7A, 8A): Delete, from the look-only job -----------------
// Someone else's job: the Owner of the business the list is showing (V172 — a Team
// leader's or the Office's delete becomes a request the Owner approves, V173).
// Your own job, held only in the cloud: whoever the cloud's delete rule allows
// (can_wipe — Owner / Team leader / Office of its business, or a business of one),
// through V107's own delete (syncCloudDelete — this phone's bookkeeping too). A
// job of yours that is ON this phone is deleted from the phone tab, as always.
// Locked or not (3B — an open job gets the stronger warning). Either way it goes
// to Recently Deleted for 30 days (6B). { show, can, own, why }.
function _cloudBizEntry(org) {
  if (!org || typeof businessList !== 'function') return null;
  let list = [];
  try { list = businessList(); } catch (e) { list = []; }
  return list.find(b => b && b.id === org) || null;
}
function cloudLookBinState(look) {
  const no = { show: false, can: false, own: false, why: '' };
  if (typeof _tut !== 'undefined' && _tut) return no;
  if (!look || !look.doc || !look.row) return no;
  if (look.row.mine) {
    if (look.row.onPhone) return { show: true, can: false, own: true, why: 'It’s on this device — delete it from your Testing list.' };
    const b = _cloudBizEntry(String(look.jobOrg || ''));
    if (!b) return no;
    if (CLOUD_SCOPE_ROLES.includes(b.role) || !(Number(b.n) >= 2)) return { show: true, can: true, own: true, why: '' };
    // V182.1 (F1 A): an Engineer's own job, held only in the cloud — asked, unless the
    // business has put deleting away (V181).
    if (b.role === 'engineer' && typeof businessDelAsk === 'function'
        && !(typeof simpleHidesOnJob === 'function' && simpleHidesOnJob({ businessId: b.id }, 'delete'))) {
      return { show: true, can: true, own: true, why: '', ask: true };
    }
    return no;
  }
  if (!look.org || !cloudScopeChoices().some(c => c.id === look.org)) return no;
  const b = _cloudBizEntry(String(look.org));
  if (b && b.role === 'owner') return { show: true, can: true, own: false, why: '' };
  // V173 (R84): a Team leader or the Office asks the Owner instead.
  if (b && (b.role === 'team_leader' || b.role === 'office') && typeof businessDelAsk === 'function') {
    return { show: true, can: true, own: false, why: '', ask: true };
  }
  return no;
}

// 6A: the confirm sheet names the job, the engineer, its items and photos and
// whether it has a certificate; an unlocked job says so plainly (3B).
function cloudLookBinOverview(look) {
  const r = look.row || {};
  const doc = look.doc || {};
  const items = Array.isArray(doc.items) ? doc.items.filter(it => it && typeof it === 'object') : [];
  const photos = (typeof r.photos === 'number' && r.photos > 0) ? r.photos : 0;
  const certNo = (typeof doc.certNo === 'string' && doc.certNo) ? doc.certNo : '';
  const locked = doc.locked === true;
  const who = (!r.mine && r.who) ? String(r.who.name || '') : '';
  const job = { id: String(look.id), title: r.title, client: r.client, date: r.date, items: items.length, photos, certNo, locked, who };
  const at = (typeof CLOUD_DELETE_TYPE_AT === 'number') ? CLOUD_DELETE_TYPE_AT : 5;
  // V207 (c5): certJobs only when there is one. DELETE is still typed for any locked job.
  return { ids: [job.id], jobs: [job], n: 1, items: items.length, photos, photosKnown: true,
    certs: certNo ? [certNo] : [], certJobs: (certNo || doc.reportAt || doc.combined) ? 1 : 0, needWord: 1 >= at || !!(certNo || locked),
    open: !locked, who, own: !!r.mine };
}

function cloudLookDelete() {
  const look = state.cloudLook;
  if (!look || look.binBusy) return;
  const bs = cloudLookBinState(look);
  if (!bs.can) { if (bs.why) showToast(bs.why); return; }
  if (typeof _syncOffline === 'function' && _syncOffline()) { showToast('No signal — try again when you’re connected'); return; }
  if (typeof openCloudDeleteSheet !== 'function') return;
  if (bs.ask) {   // V173: a request — while one waits, never a second
    const r = businessDelFor(look.user, look.id);
    if (look.askBusy || (r.mine && r.mine.status === 'waiting')) return;
    businessDelAsk(look);
    return;
  }
  const o = cloudLookBinOverview(look);
  // V173 (1A): the Owner approving from the job — the sheet names who asked and why.
  const rq = (typeof businessDelFor === 'function') ? businessDelFor(look.user, look.id).decide : null;
  if (rq) o.request = { who: rq.who + _bizDelRole(rq.role), reason: rq.reason };
  openCloudDeleteSheet(o, (typed) => {
    if (o.needWord && !cloudDeleteConfirmMatches(typed)) return false;   // checked here too: the button is a hint
    _cloudLookBinGo(look, bs.own);
    return true;
  });
}

function _cloudLookBinGo(look, own) {
  if (state.cloudLook !== look) return;
  look.binBusy = true;
  const btn = (typeof document !== 'undefined') ? document.getElementById('cloud-bin-btn') : null;
  if (btn) { btn.disabled = true; btn.textContent = 'Deleting…'; }
  const ask = own
    ? syncCloudDelete([look.id]).then((r) => ({ ok: !!r.deleted, code: r.missing ? 'gone' : '', offline: r.offline,
        needsUpdate: !!r.needsUpdate, error: r.deleted ? '' : (r.skipped ? 'It’s on this device now — delete it from your Testing list.' : r.error) }))
    : syncBinJob(look.user, look.id, look.org);
  return ask.then((res) => {
    look.binBusy = false;
    if (res.ok) {
      _cloudBinDrop(look.user, look.id);
      if (state.cloudLook === look) {
        const sh = (typeof document !== 'undefined') ? document.getElementById('cloud-look-sheet') : null;
        if (sh) { const b = sh.previousElementSibling; sh.remove(); if (b && b.classList && b.classList.contains('modal-backdrop')) b.remove(); }
        cloudLookClose();
      }
      showToast('Deleted — it’s in Recently Deleted for 30 days');
      binCountLoad(true);
      if (typeof businessDelRefresh === 'function') businessDelRefresh();   // V173: a request it answered
      if (state.view === 'sessions' || state.view === 'people' || state.view === 'history') render();   // V198: a person's job
      return true;
    }
    let msg;
    if (res.offline) msg = 'No signal — nothing was deleted';
    else if (res.needsUpdate) msg = (typeof SYNC_BIN_UPDATE_WORDS === 'string') ? SYNC_BIN_UPDATE_WORDS : 'The cloud needs updating.';
    else if (res.code === 'gone') msg = 'This job isn’t in the cloud any more.';
    else if (res.code === 'moved') msg = 'This job has moved to another business since the list was read.';
    else if (res.code === 'not_allowed') msg = 'Only the business owner can delete this job.';
    else if (res.code === 'plan') msg = 'This business’s plan has ended, so the cloud isn’t taking changes.';
    else msg = 'Nothing was deleted: ' + String(res.error || 'couldn’t reach the cloud.').replace(/^./, (c) => c.toLowerCase());
    showToast(msg);
    if (state.cloudLook === look && typeof renderCloudLookBody === 'function') renderCloudLookBody(look);
    if ((res.code === 'gone' || res.code === 'moved') && state.cloudJobs) cloudJobsLoad(true);
    return false;
  });
}

// V173: from the look-only job — the asker takes a request back (3A); the Owner refuses (2A).
function cloudLookAskCancel() {
  const look = state.cloudLook;
  if (!look || typeof businessDelFor !== 'function') return false;
  const r = businessDelFor(look.user, look.id).mine;
  return (r && r.status === 'waiting') ? businessDelCancel(r.id) : false;
}
function cloudLookDelRefuse() {
  const look = state.cloudLook;
  if (!look || typeof businessDelFor !== 'function') return false;
  const r = businessDelFor(look.user, look.id).decide;
  return r ? businessDelRefuse(r.id) : false;
}

// A job gone to Recently Deleted leaves every list this phone holds in memory.
function _cloudBinDrop(user, id) {
  if (typeof peopleJobGone === 'function') peopleJobGone(String(user || ''), id);   // V198
  const cj = state.cloudJobs;
  const sid = String(id);
  if (cj) {
    cj.jobs = (cj.jobs || []).filter(j => String(j.id) !== sid);
    if (cj.biz) cj.biz.jobs = (cj.biz.jobs || []).filter(j => !(String(j.id) === sid && String(j.user) === String(user)));
    delete cj.selected[sid];
  }
  const cs = state.cloudStore;
  if (cs) cs.top = (cs.top || []).filter(j => !(String(j.id) === sid && (!j.user || String(j.user) === String(user))));
}

// From the sheet: your own job, onto this phone (V93's bring, one job, opened);
// or, already here, opened on the phone.
function cloudLookBring() {
  const look = state.cloudLook;
  if (!look || !look.row || !look.row.mine) return;   // your own jobs only
  const id = look.id;
  cloudLookClose();
  // V174 (10A): from the Jobs list's "Last 30 days — in the cloud" — the bring
  // below works on the Cloud tab's state, which may never have been opened.
  if (look.from === 'drift' && !state.cloudJobs) _cloudReset();
  // V166: from Cloud Storage, back to the Jobs screen first — Back from the job
  // then lands on the Jobs list, as it does from the Cloud tab.
  if (look.from === 'store' || look.from === 'people' || look.from === 'history') {   // V198: and from a person; V202: from History
    if (!state.cloudJobs) _cloudReset();
    state.jobsTab = 'cloud';
    setView('sessions');
  }
  if ((state.sessions || []).some(s => String(s.id) === id)) {
    state.jobsTab = 'phone';
    requestOpenSession(id);
    return;
  }
  _cloudBring([id], true);
}

function cloudJobsBringSelected() {
  const cj = state.cloudJobs;
  if (!cj || cj.busy) return;
  const ids = Object.keys(cj.selected || {});
  if (!ids.length) return;
  _cloudBring(ids, false);
}

function _cloudBring(ids, open) {
  const cj = state.cloudJobs;
  if (typeof syncBringBack !== 'function') return;
  if (typeof _syncOffline === 'function' && _syncOffline()) {
    showToast('No signal \u2014 try again when you\u2019re connected');
    return;
  }
  cj.busy = ids.length === 1 ? `Bringing it onto this device\u2026` : `Bringing ${ids.length} jobs onto this device\u2026`;
  render();
  syncBringBack(ids).then((res) => {
    if (state.cloudJobs === cj) {
      cj.busy = '';
      if (res.got) { cj.selecting = false; cj.selected = {}; }
    }
    if (res.got && open && ids.length === 1 && state.sessions.some(s => String(s.id) === ids[0])) {
      // On the phone tab underneath, so Back from the job lands on the phone
      // list where it now is. requestOpenSession keeps V10's reopen warning.
      state.jobsTab = 'phone';
      showToast(`On this device now \u2014 its photos download when you tap them`);
      requestOpenSession(ids[0]);
      return;
    }
    if (res.got) {
      showToast(`${res.got} job${res.got === 1 ? '' : 's'} brought onto this device` +
        (res.missing ? ` \u00b7 ${res.missing} no longer in the cloud` : ''));
    } else if (res.offline) showToast('No signal \u2014 try again when you\u2019re connected');
    else if (res.error) showToast(res.error);
    else showToast(ids.length === 1 ? 'That job isn\u2019t in the cloud any more' : 'Those jobs aren\u2019t in the cloud any more');
    // Deleted elsewhere since the list was read: read it again.
    if (res.missing && state.cloudJobs === cj) cloudJobsLoad(true);
    if (state.view === 'sessions') render();
  });
}

// ---- V107 (Stage 5 part 3): delete jobs from the cloud ----------------------------
// Select → tick jobs → Delete… (2A, 7A one at a time) → the review sheet
// (render-review.js openCloudDeleteSheet): every job named with its counts and
// certificate, what goes, that other phones lose it too, no copy kept (5A) →
// "Yes, delete N jobs for good" (R20: the second step names it). At
// CLOUD_DELETE_TYPE_AT or more, or when any has a certificate, DELETE must be
// typed too (4B). Jobs with a certificate may be deleted (3A). Always on (6A).
// The work is sync.js syncCloudDelete; nothing here touches the cloud.

// What the sheet says, worked out from the list already read (never a doc).
// Pure. Ids not in the list (gone since) are left out.
// V108: `pool` — the jobs to name them from when the caller isn't the cloud tab
// (Cloud Storage passes its biggest jobs, already named). Omitted: the cloud tab.
function cloudDeleteOverview(ids, pool) {
  const m = pool ? null : cloudJobsModel();
  const all = new Map((pool || (state.cloudJobs && state.cloudJobs.jobs) || []).map(j => [j.id, j]));
  const jobs = [];
  for (const raw of (ids || [])) {
    const id = String(raw);
    const j = (m && m.byId.get(id)) || all.get(id);
    // V165: a ticked job that has since landed on this phone is left out — the
    // delete would skip it anyway (sync.js syncCloudDelete), so the sheet doesn't name it.
    if (m && j && j.onPhone) continue;
    if (j && !jobs.some(x => x.id === id)) jobs.push(j);
  }
  const num = (v) => (typeof v === 'number' && isFinite(v) && v > 0) ? v : 0;
  const certs = jobs.filter(j => j.certNo || j.rep || j.comb);   // V207: being locked isn't having one
  const items = jobs.reduce((n, j) => n + num(j.items), 0);
  const photos = jobs.reduce((n, j) => n + num(j.photos), 0);
  const at = (typeof CLOUD_DELETE_TYPE_AT === 'number') ? CLOUD_DELETE_TYPE_AT : 5;
  return {
    ids: jobs.map(j => j.id), jobs, n: jobs.length, items, photos,
    photosKnown: pool ? true : !!(state.cloudJobs && state.cloudJobs.photos),
    certs: certs.map(j => j.certNo).filter(Boolean),
    certJobs: certs.length,
    needWord: jobs.length >= at || certs.length > 0 || jobs.some(j => j.locked),
  };
}

function cloudDeleteConfirmMatches(v) {
  const word = (typeof CLOUD_DELETE_WORD === 'string') ? CLOUD_DELETE_WORD : 'DELETE';
  return String(v == null ? '' : v).trim().toUpperCase() === word;
}

function cloudJobsDeleteSelected() {
  const cj = state.cloudJobs;
  if (!cj || cj.busy) return;
  const o = cloudDeleteOverview(Object.keys(cj.selected || {}));
  if (!o.n) return;
  if (typeof _syncOffline === 'function' && _syncOffline()) {
    showToast('No signal — try again when you’re connected');
    return;
  }
  if (typeof openCloudDeleteSheet !== 'function') return;
  openCloudDeleteSheet(o, (typed) => {
    // Checked again here: a disabled button is a hint, not a guard.
    if (o.needWord && !cloudDeleteConfirmMatches(typed)) return false;
    _cloudDelete(o.ids);
    return true;
  });
}

function _cloudDelete(ids) {
  const cj = state.cloudJobs;
  if (!cj || typeof syncCloudDelete !== 'function') return;
  cj.busy = ids.length === 1 ? 'Deleting it from the cloud…' : `Deleting ${ids.length} jobs from the cloud…`;
  render();
  syncCloudDelete(ids).then((res) => {
    const gone = new Set(res.ids || []);
    if (state.cloudJobs === cj) {
      cj.busy = '';
      cj.jobs = (cj.jobs || []).filter(j => !gone.has(j.id));
      for (const id of gone) delete cj.selected[id];
      if (res.ok) { cj.selecting = false; cj.selected = {}; }
    }
    const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    const bits = [];
    if (res.deleted) bits.push(`Deleted ${pl(res.deleted, 'job')} — in Recently Deleted for 30 days`);   // V172
    if (res.missing) bits.push(`${res.missing} ${res.missing === 1 ? 'was' : 'were'} already gone`);
    if (res.skipped) bits.push(`${res.skipped} ${res.skipped === 1 ? 'is' : 'are'} on this device now — delete ${res.skipped === 1 ? 'it' : 'them'} from your Testing list`);
    if (res.offline) showToast('No signal — nothing was deleted');
    else if (res.error) {
      const e = String(res.error);
      showToast((res.deleted ? bits[0] + ', then ' : 'Nothing was deleted: ') + e.charAt(0).toLowerCase() + e.slice(1));
    }
    else if (bits.length) showToast(bits.join(' · '));
    // Something changed that the list didn't know: read it again.
    if ((res.missing || res.error) && state.cloudJobs === cj) cloudJobsLoad(true);
    if (res.deleted) binCountLoad(true);   // V172: Recently Deleted's count
    // V166: the line's figures, again — after the run that removes the photo
    // rows (as Cloud Storage's own delete waits for it).
    if (res.deleted) {
      const again = () => { if (state.cloudJobs === cj) _cloudLineLoad(cj, ''); };
      if (typeof syncWhenIdle === 'function') { syncWhenIdle(again); } else { again(); }
    }
    if (state.view === 'sessions') render();
  });
}

// ---- V108 (Stage 5 part 3, second half): Cloud Storage --------------------------
// Settings → Data → Cloud Storage (1A), signed in only. What the account holds in
// the cloud — jobs, photos, the total; figures only, no limit (2A) — and its
// CLOUD_STORAGE_TOP biggest jobs (3A, jobs on this phone included and marked).
// Select → Delete… deletes biggest jobs that are NOT on this phone, through
// V107's own review, word and sync (4A) — no second delete path. A job on this
// phone can't be ticked: it keeps 🗑 → Delete everywhere on the phone's list.
// Photos: a line and the Manage Photos button (5A). Read every time the page is
// opened, with ⟳ (6A); the last figures stay on screen while it reads. Memory
// only (state.cloudStore), never saved.
// The read is sync.js syncCloudStorage; nothing here touches the cloud.
//
// V166 (2A 3A 4A 5A): the same page for a BUSINESS — opened from the Cloud tab's
// line while "[Business] · everyone" is showing (cs.org). The business's total,
// a line per person (leavers marked), and its biggest jobs with the person on
// each; a tap opens the job look-only (V164's sheet, Show photos and all). Look
// only (4A): no Select, no Delete, no Manage Photos (that is this phone's own).
// Only while the business is one this account may read whole (cloudScopeChoices
// — 5A); the database's own rule decides the read (business_storage). The read
// is sync.js syncBusinessStorage. Memory only, as the account's own.

function _cloudStoreReset(ret, org) {
  const old = state.cloudStore || {};
  const o = org || '';
  // Figures are carried between visits only for the same account and scope.
  const same = (old.org || '') === o;
  state.cloudStore = { loading: false, ok: same && !!old.ok, error: '', needsUpdate: false, at: same ? (old.at || '') : '',
    uid: same ? (old.uid || '') : '', org: o,
    jobs: (same && old.jobs) || { n: 0, bytes: 0 }, photos: (same && old.photos) || { n: 0, bytes: 0 },
    top: (same && old.top) || [], people: (same && old.people) || [], named: same && !!old.named,
    capped: same && !!old.capped, selecting: false, selected: {}, busy: '', ret: ret || old.ret || 'settingsStorage',
    gen: (old.gen || 0) + 1 };
}

// `arg`: a business id from the Cloud tab's line (V166), else the account's own.
function cloudStoreOpen(arg) {
  const want = String(arg || '');
  const org = (want && want !== 'mine' && cloudScopeChoices().some(c => c.id === want)) ? want : '';
  _cloudStoreReset(_MGR_RETURN_VIEWS.indexOf(state.view) !== -1 && state.view !== 'cloudStorage' ? state.view : 'settingsStorage', org);
  // Another account's figures are never shown, not even while reading.
  const uid = (typeof _syncCurrentUserId === 'function') ? _syncCurrentUserId() : '';
  if (state.cloudStore.uid && state.cloudStore.uid !== uid) _cloudStoreForget();
  setView('cloudStorage');
  cloudStoreLoad();
}

function _cloudStoreForget() {
  Object.assign(state.cloudStore, { ok: false, at: '', uid: '', jobs: { n: 0, bytes: 0 }, photos: { n: 0, bytes: 0 }, top: [],
    people: [], named: false, capped: false });
}

// V166 (5A): a business's page only while this account may still read it whole —
// a role changed to Engineer, or a removal, ends it at once.
function cloudStoreScopeOk() {
  const cs = state.cloudStore || {};
  return !cs.org || cloudScopeChoices().some(c => c.id === cs.org);
}

function cloudStoreBack() {
  const cs = state.cloudStore || {};
  const v = cs.ret || 'settingsStorage';
  cs.selecting = false; cs.selected = {};
  setView(v);
}

function cloudStoreLoad() {
  if (!state.cloudStore) _cloudStoreReset();
  const cs = state.cloudStore;
  const org = cs.org || '';
  const read = org ? (typeof syncBusinessStorage === 'function' ? () => syncBusinessStorage(org, true) : null)
    : (typeof syncCloudStorage === 'function' ? syncCloudStorage : null);
  if (cs.loading || !read) return;
  if (!cloudStoreScopeOk()) {
    _cloudStoreForget();
    cs.error = 'You can’t see this business’s figures any more.';
    if (state.view === 'cloudStorage') render();
    return;
  }
  if (typeof _syncOffline === 'function' && _syncOffline()) {
    cs.error = 'No signal — Cloud Storage needs a connection.';
    if (state.view === 'cloudStorage') render();
    return;
  }
  cs.loading = true;
  cs.error = '';
  if (state.view === 'cloudStorage') render();
  read().then((res) => {
    if (state.cloudStore !== cs) return;
    cs.loading = false;
    if (res.ok) {
      Object.assign(cs, { ok: true, error: '', needsUpdate: false, at: new Date().toISOString(), uid: res.uid,
        jobs: res.jobs, photos: res.photos, top: res.top, capped: !!res.capped,
        people: res.people || [], named: !!res.named });
      _cloudStoreToLine(cs);
      // A ticked job that has left the list can't stay ticked.
      const ids = new Set(res.top.map(j => j.id));
      for (const id of Object.keys(cs.selected)) if (!ids.has(id)) delete cs.selected[id];
    } else {
      cs.needsUpdate = !!res.needsUpdate;
      cs.error = res.offline ? 'No signal — Cloud Storage needs a connection.' : (res.error || 'Couldn’t reach the cloud. Try again.');
    }
    if (state.view === 'cloudStorage') render();
  });
}

// V166: the page's own read is the newest word on the same figures — the Cloud
// tab's line takes them too (not when capped: the page's totals are then "at
// least", the line's are whole).
function _cloudStoreToLine(cs) {
  const cj = state.cloudJobs;
  if (!cj || !cs || !cs.ok) return;
  const st = { uid: cs.uid, jobs: cs.jobs, photos: cs.photos };
  if (!cs.org) { if (!cs.capped) cj.store = st; }
  else if (cj.biz && cj.biz.org === cs.org) cj.biz.store = st;
}

// What the page shows. Pure. A job is "on this phone" by the phone's own list,
// at draw time — a job brought down since the read moves across by itself.
function cloudStoreModel() {
  const cs = state.cloudStore || {};
  const local = new Set((state.sessions || []).map(s => String(s && s.id)));
  const clientName = (id) => {
    const c = (id && typeof clientById === 'function') ? clientById(id) : null;
    return c && c.name ? c.name : '';
  };
  if (cs.org) return _cloudStoreBizModel(cs, local, clientName);
  const rows = (cs.top || []).map(j => Object.assign({}, j, {
    client: clientName(j.clientId), title: j.site || j.name || 'Untitled job', onPhone: local.has(j.id),
  }));
  const jobs = cs.jobs || { n: 0, bytes: 0 };
  const photos = cs.photos || { n: 0, bytes: 0 };
  const sel = Object.keys(cs.selected || {}).filter(id => rows.some(r => r.id === id && !r.onPhone));
  return { rows, jobs, photos, total: (jobs.bytes || 0) + (photos.bytes || 0), selected: sel,
    selectable: rows.filter(r => !r.onPhone).length };
}

// V166 (2A 3A): a business's page. People biggest first (then by name); each
// biggest job named by its person, its row shaped as the Cloud tab's business
// rows so the same look-only sheet opens it. Nothing selectable (4A).
function _cloudStoreBizModel(cs, local, clientName) {
  const me = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  const choice = cloudScopeChoices().find(c => c.id === cs.org);
  const people = (cs.people || []).map((p) => {
    // Named by the business's member list; someone not on it has left — named by
    // the job they logged. If the names couldn't be read, nobody is called a leaver.
    const left = !!cs.named && !p.member;
    const you = !!p.you || p.user === me;
    return { user: p.user, name: (p.member && p.name) || p.engineer || (you ? 'You' : 'Someone'), left, you,
      jobs: p.jobs || 0, photos: p.photos || 0, total: p.total || 0 };
  });
  people.sort((a, b) => (b.total - a.total) || a.name.localeCompare(b.name) || (a.user < b.user ? -1 : 1));
  const byUser = new Map(people.map(p => [p.user, p]));
  const rows = (cs.top || []).map((j) => {
    const split = (typeof splitSiteSnapshot === 'function') ? splitSiteSnapshot(j.site) : { client: '', site: j.site || '' };
    const mine = j.user === me;
    const p = byUser.get(j.user);
    const who = p ? { user: j.user, name: p.name, left: p.left, you: p.you }
      : { user: j.user, name: j.engineer || 'Someone', left: !!cs.named, you: mine };
    return Object.assign({}, j, { key: j.user + '|' + j.id, mine, who, onPhone: mine && local.has(String(j.id)),
      client: (mine && clientName(j.clientId)) || split.client || '', title: split.site || j.name || j.site || 'Untitled job' });
  });
  const jobs = cs.jobs || { n: 0, bytes: 0 };
  const photos = cs.photos || { n: 0, bytes: 0 };
  return { org: cs.org, label: choice ? choice.label : '', rows, people, jobs, photos,
    total: (jobs.bytes || 0) + (photos.bytes || 0), selected: [], selectable: 0, byKey: new Map(rows.map(r => [r.key, r])) };
}

// V166 (3A): a business's biggest job, opened look-only.
function cloudStoreLook(key) {
  const cs = state.cloudStore;
  if (!cs || !cs.org || cs.busy || !cloudStoreScopeOk()) return;
  const row = cloudStoreModel().byKey.get(String(key || ''));
  if (!row) return;
  _cloudLookStart(row, cs.org, 'store');
}

function cloudStoreToggleSelecting() {
  const cs = state.cloudStore;
  if (!cs || cs.busy || cs.org) return;   // V166 (4A): a business's page is look only
  cs.selecting = !cs.selecting;
  cs.selected = {};
  render();
}

// Only in Select. A job on this phone is never ticked (4A).
function cloudStoreTap(id) {
  const cs = state.cloudStore;
  if (!cs || !id || cs.busy || !cs.selecting || cs.org) return;
  const key = String(id);
  const row = cloudStoreModel().rows.find(r => r.id === key);
  if (!row) return;
  if (row.onPhone) {
    showToast('That job is on this device — delete it from your Testing list');
    return;
  }
  if (cs.selected[key]) delete cs.selected[key]; else cs.selected[key] = true;
  render();
}

function cloudStoreDeleteSelected() {
  const cs = state.cloudStore;
  if (!cs || cs.busy || cs.org) return;   // V166 (4A): never a business's jobs
  const m = cloudStoreModel();
  // m.selected never holds a job on this phone (cloudStoreModel) — the one guard.
  const o = cloudDeleteOverview(m.selected, m.rows);
  if (!o.n) return;
  if (typeof _syncOffline === 'function' && _syncOffline()) {
    showToast('No signal — try again when you’re connected');
    return;
  }
  if (typeof openCloudDeleteSheet !== 'function') return;
  openCloudDeleteSheet(o, (typed) => {
    // Checked again here, as V107's own action does: the button is a hint.
    if (o.needWord && !cloudDeleteConfirmMatches(typed)) return false;   // V108
    _cloudStoreDelete(o.ids);
    return true;
  });
}

function _cloudStoreDelete(ids) {
  const cs = state.cloudStore;
  if (!cs || typeof syncCloudDelete !== 'function') return;
  cs.busy = ids.length === 1 ? 'Deleting it from the cloud…' : `Deleting ${ids.length} jobs from the cloud…`;
  render();
  syncCloudDelete(ids).then((res) => {
    const gone = new Set(res.ids || []);
    // The cloud tab's list, if read, loses them too.
    if (state.cloudJobs && state.cloudJobs.jobs) state.cloudJobs.jobs = state.cloudJobs.jobs.filter(j => !gone.has(j.id));
    if (state.cloudStore === cs) {
      cs.busy = '';
      cs.top = (cs.top || []).filter(j => !gone.has(j.id));
      for (const id of gone) delete cs.selected[id];
      if (res.ok) { cs.selecting = false; cs.selected = {}; }
    }
    const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    const bits = [];
    if (res.deleted) bits.push(`Deleted ${pl(res.deleted, 'job')} — in Recently Deleted for 30 days`);   // V172
    if (res.missing) bits.push(`${res.missing} ${res.missing === 1 ? 'was' : 'were'} already gone`);
    if (res.skipped) bits.push(`${res.skipped} ${res.skipped === 1 ? 'is' : 'are'} on this device now`);
    if (res.offline) showToast('No signal — nothing was deleted');
    else if (res.error) {
      const e = String(res.error);
      showToast((res.deleted ? bits[0] + ', then ' : 'Nothing was deleted: ') + e.charAt(0).toLowerCase() + e.slice(1));
    }
    else if (bits.length) showToast(bits.join(' · '));
    // The totals and the biggest jobs have changed: read them again — AFTER the
    // run syncCloudDelete starts, which is the one that removes the photo rows
    // (V107); read before it and the photos are still counted.
    if (res.deleted) binCountLoad(true);   // V172: Recently Deleted's count
    if (state.view === 'cloudStorage') render();
    const again = () => { if (state.cloudStore === cs && state.view === 'cloudStorage') cloudStoreLoad(); };
    if (typeof syncWhenIdle === 'function') syncWhenIdle(again); else again();
  });
}

// ---- V172 (R83 — 6B 10A 11A 12 both): Recently Deleted ----------------------------
// The page, reached from the Cloud tab and from Cloud Storage (12 — both). What
// the cloud says this account may restore — the Owner of each business; a business
// of one is its own Owner. Each job: Put back (10A) or Delete now (11A — a confirm,
// then gone for good with its photos). Read every time the page opens, with ⟳.
// Memory only (state.binList), never saved; the read is sync.js syncBinList.
// state.binCount = { n, ok, uid, at, loading, missing } — the count beside the
// links, read with the Cloud tab's list (binCountLoad); `missing` = the cloud has no
// V172 SQL yet, so the links hide.
const BIN_RETURN_VIEWS = ['sessions', 'cloudStorage', 'settingsStorage'];
function binCountLoad(force) {
  if (typeof syncBinList !== 'function' || typeof syncActive !== 'function' || !syncActive()) return;
  if (typeof _tut !== 'undefined' && _tut) return;
  const uid = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  const bc = state.binCount || (state.binCount = { n: 0, ok: false, uid: '', at: 0, loading: false, missing: false });
  if (bc.loading) return;
  if (!force && bc.ok && bc.uid === uid) return;
  if (typeof _syncOffline === 'function' && _syncOffline()) return;
  bc.loading = true;
  syncBinList().then((res) => {
    bc.loading = false;
    if (state.binCount !== bc) return;
    if (res.ok) Object.assign(bc, { n: res.rows.length, ok: true, uid, at: Date.now(), missing: false });
    else if (res.needsUpdate) Object.assign(bc, { ok: false, missing: true });
    if (typeof _binLinePaint === 'function') _binLinePaint();
  });
}
function binCountFor() {
  const bc = state.binCount;
  const uid = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  if (!bc || bc.missing) return { show: !(bc && bc.missing), n: null };
  return { show: true, n: (bc.ok && bc.uid === uid) ? bc.n : null };
}

function binOpen() {
  if (typeof syncActive !== 'function' || !syncActive()) return;
  const ret = BIN_RETURN_VIEWS.includes(state.view) ? state.view : 'settingsStorage';
  state.binList = { loading: false, ok: false, error: '', needsUpdate: false, uid: '', rows: [], busy: {}, ret, at: '' };
  setView('recentlyDeleted');
  binLoad();
}

function binBack() {
  const bl = state.binList || {};
  setView(bl.ret || 'settingsStorage');
}

function binLoad() {
  const bl = state.binList || (state.binList = { loading: false, ok: false, error: '', needsUpdate: false, uid: '', rows: [], busy: {}, ret: 'settingsStorage', at: '' });
  if (bl.loading || typeof syncBinList !== 'function') return;
  if (typeof _syncOffline === 'function' && _syncOffline()) {
    bl.error = 'No signal — Recently Deleted needs a connection.';
    if (state.view === 'recentlyDeleted') render();
    return;
  }
  bl.loading = true;
  bl.error = '';
  if (state.view === 'recentlyDeleted') render();
  syncBinList().then((res) => {
    if (state.binList !== bl) return;
    bl.loading = false;
    const uid = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
    if (res.ok) {
      Object.assign(bl, { ok: true, error: '', needsUpdate: false, uid, rows: res.rows, at: new Date().toISOString() });
      state.binCount = { n: res.rows.length, ok: true, uid, at: Date.now(), loading: false, missing: false };
    } else {
      bl.needsUpdate = !!res.needsUpdate;
      bl.error = res.offline ? 'No signal — Recently Deleted needs a connection.'
        : res.needsUpdate ? ((typeof SYNC_BIN_UPDATE_WORDS === 'string') ? SYNC_BIN_UPDATE_WORDS : 'The cloud needs updating.')
        : (res.error || 'Couldn’t reach the cloud. Try again.');
    }
    if (state.view === 'recentlyDeleted') render();
  });
}

// Days left before it goes by itself — whole days, never below 0. Pure.
function binDaysLeft(purgeAt, now) {
  const t = Date.parse(purgeAt || '');
  if (isNaN(t)) return null;
  const ms = t - (typeof now === 'number' ? now : Date.now());
  return Math.max(0, Math.ceil(ms / 86400000));
}

// V206 (Peter, 24 Dec): the Office sees its business's deleted jobs too; putting back and deleting for
// good stay the Owner's. The cloud decides both again (supabase bin_list, _bin_mine).
function binMayRestore(org) {
  const b = typeof businessList === 'function' ? businessList().find(x => x.id === org) : null;
  return !b || b.role === 'owner';
}
// An empty page, for somebody whose business may have some they can't see.
function binEmptyHTML() {
  const b = typeof businessList === 'function' ? businessList().find(x => x.role === 'team_leader') : null;
  return b ? emptyStateHTML('trash-2', 'Nothing of yours is here', `Only ${businessLabel(b)}${/s$/i.test(businessLabel(b)) ? '’' : '’s'} Owner and Office see its deleted jobs.`, '', '', 'bin-empty')
    : emptyStateHTML('trash-2', 'Nothing deleted', 'A job you delete waits here for 30 days, photos and all, in case you want it back.', '', '', 'bin-empty');
}

// What the page shows — pure. Another account's rows are never shown.
function binModel() {
  const bl = state.binList || {};
  const uid = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  const rows = (bl.ok && bl.uid === uid) ? (bl.rows || []) : [];
  const orgs = new Set(rows.map(r => r.org));
  const now = Date.now();
  return {
    rows: rows.map((r) => {
      const split = (typeof splitSiteSnapshot === 'function') ? splitSiteSnapshot(r.site) : { client: '', site: r.site };
      return Object.assign({}, r, {
        title: split.site || r.name || r.site || 'Untitled job', client: split.client || '',
        can: binMayRestore(r.org), you: r.user === uid, days: binDaysLeft(r.purgeAt, now), busy: (bl.busy || {})[r.n] || '' });
    }),
    several: orgs.size > 1,
  };
}

function _binRow(n) {
  const bl = state.binList;
  if (!bl || !bl.ok) return null;
  return (bl.rows || []).find(r => String(r.n) === String(n)) || null;
}

// 10A: put it back. No question — nothing is lost by it.
function binRestore(n) {
  const bl = state.binList;
  const row = _binRow(n);
  if (!bl || !row || bl.busy[row.n] || !binMayRestore(row.org)) return Promise.resolve(false);
  if (typeof _syncOffline === 'function' && _syncOffline()) { showToast('No signal — try again when you’re connected'); return Promise.resolve(false); }
  bl.busy[row.n] = 'Putting it back…';
  if (state.view === 'recentlyDeleted') render();
  return syncBinRestore(row.n).then((res) => _binAfter(bl, row, res, 'restore'));
}

// 11A: delete it for good now — asked first.
function binForgetAsk(n) {
  const bl = state.binList;
  const row = _binRow(n);
  if (!bl || !row || bl.busy[row.n] || !binMayRestore(row.org) || typeof openConfirmSheet !== 'function') return;
  const name = binModel().rows.find(r => r.n === row.n);
  const pl = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  const bits = [pl(row.items, 'item')];
  if (row.photos) bits.push(pl(row.photos, 'photo'));
  openConfirmSheet({
    title: 'Delete for good?',
    message: `“${name ? name.title : 'This job'}” (${bits.join(', ')}${row.certNo ? ', certificate ' + row.certNo : ''}) is deleted for good now, with its photos. It can’t be put back.`,
    confirmLabel: 'Delete for good',
    onConfirm: () => binForget(row.n),
  });
}

function binForget(n) {
  const bl = state.binList;
  const row = _binRow(n);
  if (!bl || !row || bl.busy[row.n]) return Promise.resolve(false);
  if (typeof _syncOffline === 'function' && _syncOffline()) { showToast('No signal — try again when you’re connected'); return Promise.resolve(false); }
  bl.busy[row.n] = 'Deleting for good…';
  if (state.view === 'recentlyDeleted') render();
  return syncBinForget(row.n).then((res) => _binAfter(bl, row, res, 'forget'));
}

function _binAfter(bl, row, res, what) {
  delete bl.busy[row.n];
  if (state.binList !== bl) return !!res.ok;
  if (res.ok || res.code === 'gone') {
    bl.rows = (bl.rows || []).filter(r => r.n !== row.n);
    if (state.binCount && state.binCount.ok) state.binCount.n = bl.rows.length;
  }
  if (res.ok) {
    if (what === 'restore') {
      showToast(row.user === ((typeof _syncCurrentUserId === 'function') ? _syncCurrentUserId() : '')
        ? 'Put back — it’s in the cloud again'
        : `Put back — it’s in the cloud again. ${row.engineer ? row.engineer + '’s' : 'Their'} phone takes it back at its next sync if it’s a recent job`);
      // V207 (c11): read now, not when somebody presses Refresh: it is there by the time they are.
      if (state.cloudJobs) { state.cloudJobs.stale = true; if (state.cloudJobs.biz) state.cloudJobs.biz.ok = false; cloudJobsLoad(false); }
    } else {
      showToast('Deleted for good');
    }
  } else if (res.code === 'gone') {
    showToast(what === 'restore' ? 'It isn’t in Recently Deleted any more.' : 'It was already gone.');
  } else if (res.offline) {
    showToast('No signal — nothing changed');
  } else if (res.needsUpdate) {
    showToast((typeof SYNC_BIN_UPDATE_WORDS === 'string') ? SYNC_BIN_UPDATE_WORDS : 'The cloud needs updating.');
  } else if (res.code === 'not_allowed') {
    showToast(what === 'restore' ? 'Only the business owner can put it back.' : 'Only the business owner can delete it for good.');
  } else if (res.code === 'plan') {
    showToast('This business’s plan has ended, so the cloud isn’t taking changes.');
  } else {
    showToast('Nothing changed: ' + String(res.error || 'couldn’t reach the cloud.').replace(/^./, (c) => c.toLowerCase()));
  }
  if (state.view === 'recentlyDeleted') render();
  return !!res.ok;
}
