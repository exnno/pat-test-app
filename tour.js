// tour.js — V134 tutorials: the practice job (V134.1: photos, presets, a still
// screen, a clean finish and free practice). V135: the Settings tutorials.
// V136: your jobs & the cloud — the Jobs list, the "In the cloud" tab, Sync.
// V209: painted in place so nothing blinks (tutPaint), laid out as the device lays out
// the real pages, Back, and only the ones a person has a page for (tutorialMay).
// V210: seven more, for the business pages: tourbiz.js (optional) — here only `biz` and `also` on a TUTORIALS entry, and the hooks.
// (c) 2026 Peter Birchley. All rights reserved.
//
// The practice job walks a new engineer through a job on the REAL screens:
// the Jobs list, the New job form, the testing screen, the fail sheet, the
// preset sheet and the Overview are drawn by the app's own render functions
// (renderSessions, renderEntry, renderOverview), so what they practise on is
// the screen they will use — identical by construction, never a hand-made copy
// that drifts (Peter, V134 2A: "it has to be identical to our current testing
// screen"). A blue box glides from control to control (3B); a card at the far
// end says what to look at or what to tap (4A). After the last step the
// engineer can carry on alone in free practice (V134.1 4A).
//
// ⚠ HOW THE PRACTICE STAYS APART FROM REAL WORK. Those render functions read
// the global `state`. _tutDraw() swaps the practice's own state into `state`,
// calls the render function, and puts every real value back in a `finally` —
// all in one synchronous run, so no timer, sync, save or tap can run in
// between and see the practice (JavaScript runs one thing at a time). While
// swapped, storage writes are refused (counted in _tutRefused), so even a
// render function that records something can't write it to the phone. The
// practice's own taps never reach the app's actions: in the practice markup
// every data-action becomes data-tut-action, and during the guided steps the
// only control that can be touched is the highlighted one (.tut-live;
// everything else has no pointer events). Logging in the practice is done
// here, on the practice state only — never by the real saveItem(), which
// saves, syncs, learns and stamps photos. Nothing from the practice is kept: no
// job, no item, no client, no learning, no photo, no certificate number (the
// sample certificate is built without stamping).
//
// V135: the same engine runs five SETTINGS tutorials (TUTORIALS below) on the
// real Settings pages — renderSettingsHub, renderSettingsUser, the instrument
// editor, Company & Branding, Certificate Content, Quick Pick Items, Backup &
// Restore — drawn from a practice that starts as a new phone (4A). There is
// no typing: tapping a box fills in an example (4A); the logo and signature
// pickers open for real and the picture stays in the practice (5A); Backup &
// Restore is look-only — a practice backup file could one day be restored by
// mistake over real work (6A). Every Save is the practice's: it never calls
// the page's real save handler (those write storage and sync — R37). Each one
// ends on what the change does — the testing screen's new buttons, or the
// sample certificate (7A) — then Finish or the next tutorial (8A).
//
// The old five picture slides (V42) are retired (7A); `openTour()` and
// state.tourOpen / state.tourStep keep their names — setup, the update's safe
// moment (boot.js) and the plan prompt (plan.js) all ask "is the tutorial open?"

// ---------- the practice state ----------

// A new phone's state, taken when this file loads — before boot's load() puts
// this phone's data in. The practice starts from it every time, so every
// engineer sees the same screens with the app's starting settings (Smart Quick
// Pick, readings, Undo, Multi Pick and map pins all off). The VALUES are
// copied, never shared.
const TUT_FRESH = (() => { try { return JSON.stringify(state); } catch (e) { return '{}'; } })();

// Taken from THIS phone instead: who you are and how your certificate looks, so
// the sample certificate is your own (rule 7: the instrument comes from the
// list, not the mirror — both are copied so either reads the same).
const TUT_FROM_PHONE = ['engineer', 'reportSettings', 'instruments', 'activeInstrumentId',
  'testerMake', 'testerModel', 'testerSerial', 'calDate', 'calCertNo', 'calDue'];

const TUT_CLIENT = 'Practice Ltd';
const TUT_SITE = 'Head Office';
const TUT_LOCATION = 'Office';

// V134.1 (2A): three example presets, so holding the item buttons has something
// to switch to. Office is the app's starting list (the steps tap Monitor and
// Lead on it). The ids say what they are; none ever reaches the phone's presets.
const TUT_PRESETS = [
  { id: 'tutorial-office', name: 'Office', items: null },   // null → DEFAULT_ITEM_TYPES
  { id: 'tutorial-kitchen', name: 'Kitchen', items: ['Kettle', 'Toaster', 'Microwave', 'Fridge', 'Dishwasher', 'Coffee Machine', 'Mixer', 'Extension', 'Lead'] },
  { id: 'tutorial-workshop', name: 'Workshop', items: ['Drill', 'Grinder', 'Saw', 'Sander', 'Charger', 'Heater', 'Fan', 'Extension', 'Lead'] }
];

// V209.1 (Peter, on his iPhone: "clipping and white boxes"): NOTHING FLIES. The dimmed surround used
// to be one 9999px shadow round the box, drawn again at every size the box passed through, and the
// card crossed the screen with its words not yet faded in. Now the dim is a flat sheet the size of
// the screen with a hole in it; the old hole closes as the new one opens; the card changes its words
// where it is, or goes out at one end and comes in at the other. Only see-throughness ever changes.
const TUT_FADE_MS = 220;     // a hole closing / opening, the card coming in
const TUT_TEXT_MS = 140;
const TUT_GLIDE_MS = 320;    // the page moving to a control that is off the screen (the dim is closed meanwhile)
const TUT_EASE = [0.4, 0, 0.2, 1];
const TUT_PAD = 6;           // the box stands this far off its control
const TUT_GAP = 12;
const TUT_WIDE_W = 900;      // from here the card may also sit to one side of the control
const TUT_PAUSE_MS = 650;

// _tut while open: { id, st, from, cert, certNodes, said, sheet, screen, free, photoUrls }
let _tut = null;
let _tutRefused = 0;      // storage writes refused during a practice draw (harness reads it)
let _tutScrolling = 0;    // a smooth scroll in flight — the ring is already heading there
let _tutTimer = null;     // the short pause after a log, so the flash is seen

function _tutCopy(v) { return (v === undefined) ? undefined : JSON.parse(JSON.stringify(v)); }

function _tutNewState() {
  let st;
  try { st = JSON.parse(TUT_FRESH); } catch (e) { st = {}; }
  TUT_FROM_PHONE.forEach((k) => { if (k in state) st[k] = _tutCopy(state[k]); });
  // The practice always offers the certificate, whatever this phone's switch
  // says — making one is the last thing a job does. Only the practice's copy.
  st.reportSettings = Object.assign({}, st.reportSettings || {}, { enabled: true });
  st.itemPresets = TUT_PRESETS.map((p) => ({ id: p.id, name: p.name, items: (p.items || DEFAULT_ITEM_TYPES).slice() }));
  st.activePresetId = TUT_PRESETS[0].id;
  st.itemTypes = st.itemPresets[0].items.slice();
  st.sessions = [];
  st.activeId = null;
  st.cursor = 0;
  st.view = 'sessions';
  st.welcomeSeen = true;
  st.onboardedV33Seen = true;
  st.tourOpen = false;
  st.pendingPhotos = [];
  st.newForm = Object.assign({}, st.newForm || {}, { show: false, clientId: '', site: '', name: '', prefix: '', startNo: '1', engineer: st.engineer || '' });
  return st;
}

// V135 (4A): a Settings tutorial starts as a NEW phone — blank name, no
// instruments, no company, the starting Quick Pick list — so the examples it
// fills in are the only values on the page, and every engineer sees the same.
// Nothing is copied from this phone. `init` (per tutorial) adds what that
// tutorial's result needs and isn't its subject (a company name on the sample
// certificate of the Engineer tutorial, say).
function _tutSettingsState(def) {
  let st;
  try { st = JSON.parse(TUT_FRESH); } catch (e) { st = {}; }
  st.sessions = [];
  st.activeId = null;
  st.cursor = 0;
  st.view = 'settings';
  st.settingsCategory = null;
  st.settingsSearchQuery = '';
  st.welcomeSeen = true;
  st.onboardedV33Seen = true;
  st.tourOpen = false;
  st.pendingPhotos = [];
  st.instruments = [];
  st.activeInstrumentId = '';
  st.instrumentEditorId = '';
  st.presetDialog = { mode: null, name: '', editingId: null };
  st.reportSettingsError = '';
  st.reportPreviewReturnSessionId = null;
  // A new phone's one starting preset — load() makes it on a real phone, and
  // the state taken before load() has none (found in the browser check: the
  // Quick Pick page showed an empty preset box and 'Items in ""').
  st.itemPresets = [{ id: 'tutorial-default', name: 'Default', items: DEFAULT_ITEM_TYPES.slice() }];
  st.activePresetId = 'tutorial-default';
  st.itemTypes = DEFAULT_ITEM_TYPES.slice();
  if (def && typeof def.init === 'function') def.init(st);
  return st;
}

function _tutBlank(from, id) {
  const def = _tutDef(id);
  const made = (def && def.biz) ? tutBizBlank(def) : null;   // V210
  const st = made ? made.st : (def && def.cloud) ? _tutCloudState(def)   // V136
    : ((def && def.settings) ? _tutSettingsState(def) : _tutNewState());
  // V209 (2A): the practice is laid out as this device lays out the real thing.
  st.tablet = _tutCopy(state.tablet);
  st.textSize = state.textSize;
  return { id: def ? def.id : 'practice', st, trail: [], from: from || 'sessions', cert: null, certNodes: null, said: null, sheet: '', screen: '', free: false, photoUrls: [],
    sync: (def && (def.cloud || def.biz)) ? _tutSyncBlank() : null, held: [], biz: made ? made.biz : null, level: '', steps: null };
}

// Where storage writes are refused: the object that really holds setItem — the
// page's Storage prototype on a phone (assigning to localStorage itself would
// STORE an item called "setItem"), the stand-in's own methods in the harness.
function _tutStorageHolder() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null;
    if (Object.prototype.hasOwnProperty.call(localStorage, 'setItem')) return localStorage;
    return Object.getPrototypeOf(localStorage);
  } catch (e) { return null; }
}

// Run fn with the practice's state in place of this phone's. Synchronous only.
function _tutDraw(fn, framing) {   // framing (V209): the office layout may show
  if (!_tut) return '';
  _tut.framing = !!framing && !((_tutDef() || {}).cloud && _tut.st.view === 'sessions');
  const real = {};
  const realKeys = Object.keys(state);
  realKeys.forEach((k) => { real[k] = state[k]; });
  const holder = _tutStorageHolder();
  const kept = holder ? { setItem: holder.setItem, removeItem: holder.removeItem, clear: holder.clear } : null;
  if (holder) {
    holder.setItem = function () { _tutRefused++; };
    holder.removeItem = function () { _tutRefused++; };
    holder.clear = function () { _tutRefused++; };
  }
  let out;
  // V136: the cloud tutorials' stand-ins for what the phone's own sync records
  // say (TUT_CLOUD_STUBS). [name, was it there, the real one].
  const swapped = [];
  let unswap = null;   // V210: the business pages' own memory (tourbiz.js tutBizSwap)
  try {
    const stubs = _tutStubs();
    if (stubs) {
      Object.keys(stubs).forEach((n) => {
        swapped.push([n, Object.prototype.hasOwnProperty.call(globalThis, n), globalThis[n]]);
        globalThis[n] = stubs[n];
      });
    }
    if (_tut.biz) unswap = tutBizSwap();
    realKeys.forEach((k) => { if (!(k in _tut.st)) delete state[k]; });
    Object.keys(_tut.st).forEach((k) => { state[k] = _tut.st[k]; });
    out = fn();
  } finally {
    _tut.framing = false;
    if (unswap) { try { unswap(); } catch (e) { console.error('The practice’s pages weren’t all put back.', e); } }
    // Put back even when the render throws (72c) — a half-drawn practice
    // screen must never leave the practice's data standing in for real work.
    // Whatever the render changed belongs to the practice — keep it there.
    Object.keys(state).forEach((k) => { _tut.st[k] = state[k]; });
    Object.keys(state).forEach((k) => { if (!(k in real)) delete state[k]; });
    realKeys.forEach((k) => { state[k] = real[k]; });
    if (holder && kept) {
      holder.setItem = kept.setItem;
      holder.removeItem = kept.removeItem;
      holder.clear = kept.clear;
    }
    swapped.forEach(([n, had, fn]) => { if (had) globalThis[n] = fn; else delete globalThis[n]; });
  }
  return out;
}

// The real screen's markup, made touch-proof for the practice: no control can
// reach the app's actions, no box can take the keyboard, and the screen's own
// title is not the page's title (the card's words are — rule 61a).
function _tutInert(html) {
  return String(html || '')
    .replace(/\sdata-action="/g, ' data-tut-action="')
    .replace(/\sdata-input-action="/g, ' data-tut-input="')
    .replace(/\sdata-change-action="/g, ' data-tut-change="')
    .replace(/\sid="screen-title"/g, ' id="tut-screen-title"')
    // V135: Backup & Restore's snapshot list is painted in later, by id, from
    // the phone's own database (snapshots.js) — with live Restore buttons. The
    // practice's copy of the box has another id, so nothing is painted into it.
    .replace(/\sid="snapshots-block"/g, ' id="tut-snapshots-block"')
    .replace(/\sautofocus\b/g, '')
    .replace(/<(input|textarea|select)\b/g, '<$1 readonly tabindex="-1"')
    .replace(/<button\b/g, '<button tabindex="-1"');
}

// V135: the Settings screens a tutorial can show, each drawn by its own real
// render function (render-core.js routes the same views to the same functions).
const TUT_SETTINGS_VIEWS = {
  settings: () => renderSettingsHub(),
  settingsCategory: () => renderSettingsCategory(),
  settingsUser: () => renderSettingsUser(),
  settingsInstrument: () => renderSettingsInstrument(),
  settingsItems: () => renderSettingsItems(),
  settingsReport: () => renderSettingsReport(),
  settingsReportContent: () => renderSettingsReportContent(),
  settingsBackup: () => renderSettingsBackup(),
  cloudAccount: () => renderCloudAccount()   // V136; V224: the one page
};

// One screen of the practice, drawn by the app's own render function.
function _tutScreenHTML() {
  return _tutDraw(() => {
    if (_tut.biz) return tutBizScreenHTML();   // V210
    const v = state.view;
    if (v === 'entry') return renderEntry();
    if (v === 'overview') return renderOverview();
    const html = Object.prototype.hasOwnProperty.call(TUT_SETTINGS_VIEWS, v) ? TUT_SETTINGS_VIEWS[v]() : renderSessions();
    return _tutFramed() ? officeInsideHTML(html) : html;
  }, true);
}
// The menu round it is this device's own: drawn from the real state, standing on the practice's page.
function _tutShell(html) {
  if (!_tut || _tut.biz || !(_tut.orgs || []).length) return html;   // V210: a business one has the practice's menu, already round it
  const view = state.view, tab = state.jobsTab;
  try {
    _tut.framing = true;
    state.view = _tut.st.view; state.jobsTab = 'phone';
    return _tutFramed() ? officeShellHTML(html) : html;
  } catch (e) { console.error('The practice’s menu failed to draw (non-fatal).', e); return html; }
  finally { state.view = view; state.jobsTab = tab; _tut.framing = false; }
}
// V209 (2A): whoever has the office menu (office.js, optional) sees it round the practice too,
// where the real page has it. Called with the practice's state in place. The "All Jobs" lessons
// teach the list a phone and an engineer have, so they stay without it.
function _tutFramed() {
  try {
    const d = _tutDef();
    if (_tut.biz) { _officeState().level = _tut.level = officeLevel(); return _officeOn(); }   // V210
    if (!(_tut.orgs || []).length || (d && d.cloud && state.view === 'sessions')) return false;
    _officeState().level = officeLevel();
    return _officeOn();
  } catch (e) { return false; }
}
// The classes render() and office.js would put on <body> for the page being practised on.
// Before the paint, so nothing is drawn one size and then another.
function _tutBody() {
  const cl = document.body.classList;
  let full = false, bar = false, wide = false;
  _tutDraw(() => {
    applyEntryFill();
    if (_tutFramed()) { full = _officeFramed(); bar = !full; wide = officeWide(); }
  }, true);
  cl.toggle('office-on', full);
  cl.toggle('office-rail-on', full && officeRail());   // V221
  cl.toggle('office-bar-on', bar);
  cl.toggle('office-wide-on', wide);
}

// ---------- the practice's own actions (practice state only) ----------

function _tutSession() { return _tut ? (_tut.st.sessions || [])[0] : null; }

function _tutOpenForm() {
  const nf = _tut.st.newForm;
  nf.show = true;
  nf.clientId = TUT_CLIENT;
  nf.site = TUT_SITE;
  nf.engineer = _tut.st.engineer || '';
}

// The job createSession() would make from that form (session.js) — same shape,
// so every screen reads it as a real job. Its id says what it is.
function _tutStartJob() {
  const st = _tut.st;
  const now = new Date().toISOString();
  const s = {
    id: 'tutorial-' + newId(),
    name: 'Job 1',
    site: composeSiteSnapshot(TUT_CLIENT, TUT_SITE),
    clientId: '', siteId: '',
    engineer: String(st.engineer || '').trim(),
    prefix: '',
    date: todayISO(),
    startNumber: 1,
    startPad: 0,
    instrumentId: st.activeInstrumentId || '',
    items: [],
    locked: false,
    notes: '',
    certNo: '',
    userId: null,
    lastModified: now,
    syncedAt: null
  };
  st.sessions = [s];
  st.activeId = s.id;
  st.cursor = 0;
  st.view = 'entry';
  st.newForm = Object.assign({}, st.newForm, { show: false, clientId: '', site: '' });
  _tutDraw(() => loadFormForCursor());
}

function _tutTypeLocation() { _tut.st.form.location = TUT_LOCATION; }
function _tutPick(type) { _tut.st.form.itemType = type; }

// Log the form as saveItem() would (session.js): a new item at the end, or —
// free practice, after Prev — the item on screen overwritten, keeping its id
// and first-logged time; then the cursor moves on and the form is rebuilt.
// Nothing else (no save, no sync, no learning, no photo store).
function _tutLog(result, typeOverride) {
  _tutDropPhotos();   // ⚠ BEFORE loadFormForCursor — see _tutDropPhotos
  _tutDraw(() => {
    const sess = activeSession();
    if (!sess) return;
    const item = {
      assetNo: String(state.form.assetNo || '').trim() || nextAssetNo(sess),
      location: normaliseLocation(state.form.location),
      itemType: typeOverride || normaliseItemType(state.form.itemType),
      notes: String(state.form.notes || '').trim(),
      result
    };
    if (state.cursor < sess.items.length) {
      sess.items[state.cursor] = Object.assign({}, sess.items[state.cursor], item);
      state.cursor += 1;
    } else {
      sess.items.push(Object.assign({ id: 'tutorial-' + newId() }, item, { ts: new Date().toISOString() }));
      state.cursor = sess.items.length;
    }
    loadFormForCursor();
  });
}

function _tutCopyLast() {
  const sess = _tutSession();
  const last = sess && sess.items[sess.items.length - 1];
  if (!last) return;
  _tut.st.form.notes = '';
  _tutLog(last.result, last.itemType);
}

function _tutOpenFail() {
  _tut.st.failModalOpen = true;
  _tut.st.failModalStage = 'reasons';
}

function _tutFailReason(reason) {
  const f = _tut.st.form;
  f.notes = f.notes ? f.notes + ' — ' + reason : reason;
  _tut.st.failModalOpen = false;
  _tutLog('fail');
}

function _tutGoOverview() { _tut.st.view = 'overview'; }

// ---------- practice photos (V134.1 1A) ----------
// Add photo opens the phone's camera / library as the real one does, from a
// file box of the practice's own (on <body>, so a redraw while the camera is
// open can't lose it). The picture is shown from an object URL in the fail
// sheet — the real strip, drawn from the practice's pendingPhotos — and is
// never stored: the URLs are kept in _tut.photoUrls and let go at the end.
function _tutPhotoPick() { _tutPickImage('photo'); }

// V135 (5A): the same file box serves the logo and the signature on Company &
// Branding — PNG or JPEG, as the real pickers take. Whatever is chosen goes to
// the practice only (_tutAddPhoto / _tutAddPicture).
function _tutPickImage(kind) {
  if (!_tut || typeof document === 'undefined') return;
  let inp = document.getElementById('tut-photo-file');
  if (!inp) {
    inp = document.createElement('input');
    inp.type = 'file';
    inp.id = 'tut-photo-file';
    inp.style.display = 'none';
    inp.setAttribute('aria-hidden', 'true');
    document.body.appendChild(inp);
  }
  inp.accept = (kind === 'photo') ? 'image/*' : 'image/png,image/jpeg';
  inp.value = '';
  inp.onchange = () => {
    const f = inp.files && inp.files[0];
    if (!f || !_tut || !state.tourOpen) return;
    if (kind === 'photo') _tutAddPhoto(f); else _tutAddPicture(kind, f);
  };
  inp.click();
}

// The guided step that asked for this picture moves on once it is in.
function _tutPicked(kind) {
  const s = _tutSteps()[state.tourStep];
  const wants = s ? (s.pick || (s.key === 'photo' ? 'photo' : '')) : '';
  if (!_tut.free && wants === kind && !_tutTimer) {
    _tutTimer = setTimeout(() => { _tutTimer = null; _tutAdvance(); }, TUT_PAUSE_MS);
  }
}

// V135 (5A): a logo or signature for the practice — scaled down and turned into
// a PNG data URL exactly as the real pickers do (settings-actions.js
// handleReportLogoFile, storeSignatureFromSource), because the sample
// certificate's PDF code needs a data URL, not a link. It lives only in the
// practice's reportSettings — gone with the practice; never saved.
function _tutAddPicture(kind, file) {
  if (!/^image\/(png|jpeg)$/.test(file.type || '')) {
    if (typeof showToast === 'function') showToast('Please choose a PNG or JPEG image.');
    return;
  }
  const maxPx = (kind === 'signature')
    ? ((typeof REPORT_SIGNATURE_MAX_PX === 'number') ? REPORT_SIGNATURE_MAX_PX : 400)
    : ((typeof REPORT_LOGO_MAX_PX === 'number') ? REPORT_LOGO_MAX_PX : 600);
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      if (!_tut || !state.tourOpen) return;
      try {
        let { width, height } = img;
        if (width > maxPx || height > maxPx) {
          const scale = maxPx / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        _tut.st.reportSettings[kind] = canvas.toDataURL('image/png');
      } catch (err) { if (typeof showToast === 'function') showToast('Could not use that picture.'); return; }
      render();
      _tutPicked(kind);
    };
    img.onerror = () => { if (typeof showToast === 'function') showToast('Could not read that picture.'); };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function _tutAddPhoto(file) {
  let url = '';
  try { url = URL.createObjectURL(file); } catch (e) { return; }
  _tut.photoUrls.push(url);
  const st = _tut.st;
  const cap = (typeof PHOTO_MAX_PER_ITEM === 'number') ? PHOTO_MAX_PER_ITEM : 3;
  if ((st.pendingPhotos || []).length >= cap) return;
  st.pendingPhotos = (st.pendingPhotos || []).concat([{ url, tutorial: true }]);
  render();
  // The guided photo step moves on once the photo is in, after a moment.
  _tutPicked('photo');
}

// ⚠ Empty the practice's staged photos BEFORE anything calls loadFormForCursor:
// it runs discardPendingPhotos(), which — when there are staged photos — calls
// photos.js photoReleaseObjectUrls(), and that lets go of the PHONE's own photo
// previews, not just the practice's. With nothing staged it returns early.
function _tutDropPhotos() {
  if (_tut && _tut.st) _tut.st.pendingPhotos = [];
}

function _tutLetGoPhotos(t) {
  (t && t.photoUrls || []).forEach((u) => { try { URL.revokeObjectURL(u); } catch (e) {} });
  const inp = (typeof document !== 'undefined') ? document.getElementById('tut-photo-file') : null;
  if (inp && inp.parentNode) inp.parentNode.removeChild(inp);
}

// ---------- practice presets (V134.1 2A) ----------
function _tutOpenPresets() { _tut.st.presetSheetOpen = true; }

// switchPreset() (session.js) on the practice: the buttons follow the preset.
function _tutSwitchPreset(id) {
  const st = _tut.st;
  st.presetSheetOpen = false;
  const p = (st.itemPresets || []).find((x) => x.id === id);
  if (!p) return;
  st.activePresetId = id;
  st.itemTypes = p.items.slice();
}

// The sample certificate: the real certificate code, the practice job, this
// phone's company and branding. buildReportDoc is synchronous (report.js) and
// runs inside _tutDraw; stampCertNumber is never called, so no number is used.
function _tutMakeCert() {
  _tut.cert = 'making';
  _tut.certShown = false;
  const done = (nodes, err) => {
    if (!_tut) return;
    _tut.cert = err ? 'failed' : 'ready';
    _tut.certNodes = nodes || null;
    if (state.tourOpen) render();
  };
  const engine = (typeof loadReportEngine === 'function') ? loadReportEngine() : Promise.reject(new Error('no report engine'));
  engine.then(() => {
    const sess = _tutSession();
    const doc = _tutDraw(() => buildReportDoc(activeSession(), _emptyPhotoData(sess && sess.id)));
    const blob = doc.output('blob');
    return ((typeof loadPdfJsEngine === 'function') ? loadPdfJsEngine() : Promise.reject(new Error('no PDF viewer')))
      .then(() => {
        const box = document.createElement('div');
        box.className = 'tut-cert-pages';
        // It isn't on the page yet, so has no width of its own to be drawn at (V209.1: sharp when enlarged).
        try { Object.defineProperty(box, 'clientWidth', { value: 560 }); } catch (e) {}
        return renderPdfPagesToContainer(blob, box).then(() => box);
      });
  }).then((box) => done(box, null), (e) => { console.error('Sample certificate failed (non-fatal).', e); done(null, e); });
}

// ---------- the steps (5A) ----------
// Each: the words; `target` — a selector inside the practice screen (none =
// no box at all); `go` — a "do" step (4A): only the target works and Skip does
// it; `run` — what the tap or Skip does; `tap` — a tap that differs from Skip
// (the camera opens; the step moves on when a photo arrives); `hold` — the
// target takes a press-and-hold, not a tap; `pause` — wait a moment after a
// log so the flash is seen before the box moves on; `when` — a step that shows
// only if its target is on the screen (a phone that can't take photos has no
// photo row).
const TUT_STEPS = [
  { key: 'jobs', target: '#new-session-btn', go: true,
    text: 'This is your Jobs list. Each visit to a client or site is a job. Tap <strong>+ New job</strong>.',
    run: () => _tutOpenForm() },
  { key: 'form', target: '#nf-client-wrap',
    text: 'A job needs a client, a site or both — we’ve filled them in for you. Everything below them is optional.' },
  { key: 'start', target: '#nf-submit', go: true,
    text: 'Tap <strong>Start</strong> to begin testing.',
    run: () => _tutStartJob() },
  { key: 'screen', target: '.progress-row',
    text: 'This is the testing screen. You log one item at a time, and this line shows which item you’re on.' },
  { key: 'asset', target: '#f-asset',
    text: 'The asset number on the item’s label. It goes up by one after every item — or scan the label with a barcode scanner.',
    run: () => _tutTypeLocation() },
  { key: 'location', target: '.location-input-wrap',
    text: 'Type where you are once. It stays for the next item until you change it — we’ve typed <strong>Office</strong>.' },
  { key: 'pick', target: '.quick-btn[data-type="Monitor"]', go: true,
    text: 'Choose what the item is. Tap <strong>Monitor</strong>.',
    run: () => _tutPick('Monitor') },
  { key: 'pass', target: '#pass-btn', go: true, pause: true, flash: ['pass', 'pass-btn'],
    text: 'It passed. Tap <strong>PASS</strong> — the item is saved and the screen is ready for the next one.',
    run: () => _tutLog('pass') },
  { key: 'copy', target: '#copy-last-btn', go: true, pause: true, flash: ['copy', 'copy-last-btn'],
    text: 'Another monitor that passed? Tap <strong>Copy last result</strong> and it’s logged in one tap.',
    run: () => _tutCopyLast() },
  { key: 'pick-fail', target: '.quick-btn[data-type="Lead"]', go: true,
    text: 'Now a lead. Tap <strong>Lead</strong>.',
    run: () => _tutPick('Lead') },
  { key: 'fail', target: '#fail-btn', go: true,
    text: 'This one failed. Tap <strong>FAIL</strong>.',
    run: () => _tutOpenFail() },
  { key: 'photo', target: '#fail-photo-pick-btn', when: true, go: true,
    tap: () => _tutPhotoPick(),
    text: 'You can photograph the damage. Tap <strong>Add photo</strong> to try it — the photo stays in the practice and is thrown away at the end. Or Skip.' },
  { key: 'reason', target: '.fail-reason-btn[data-reason="Damaged Plug"]', go: true, pause: true, flash: ['fail', ''],
    text: 'Say why it failed. Tap <strong>Damaged Plug</strong>.',
    run: () => _tutFailReason('Damaged Plug') },
  { key: 'presets', target: '#quick-grid', go: true, hold: true,
    text: 'Working somewhere else? Switch to another set of items — a preset. <strong>Press and hold</strong> the item buttons for a second.',
    run: () => _tutOpenPresets() },
  { key: 'preset-pick', target: '.preset-switch-option[data-arg="tutorial-kitchen"]', go: true,
    text: 'These are your presets. Tap <strong>Kitchen</strong>.',
    run: () => _tutSwitchPreset('tutorial-kitchen') },
  { key: 'preset-done', target: '#quick-grid',
    text: 'The buttons are now the kitchen items. You make your own presets in Settings → Logging → Quick Pick Items.' },
  { key: 'overview', target: '#overview-btn', go: true,
    text: 'Tap the <strong>Overview</strong> button to see the whole job.',
    run: () => _tutGoOverview() },
  { key: 'list', target: '.table-wrap',
    text: 'Every item in the job, fails picked out in red. Tap any item to go back and change it.' },
  { key: 'report', target: '#produce-report-btn', go: true,
    text: 'Job done? Make the certificate: tap <strong>Certificate</strong>.',
    run: () => _tutMakeCert() },
  { key: 'cert', target: '.tut-cert', cert: true,
    text: () => (_tut && _tut.cert === 'failed')
      ? 'The sample certificate couldn’t be drawn just now — it needs the report files, which come down the first time the app is online. Your real certificates aren’t affected.'
      : 'Your certificate, with your company details. On a real job you share or save it from here. This is only a sample — no certificate number was used.' },
  { key: 'done', target: '',
    text: 'That’s the practice job — nothing from it was saved. Have a go on your own in <strong>free practice</strong>, or finish. It’s in Settings → Help → Tutorials any time.' }
];

// ---------- V135: the Settings tutorials ----------
// The practice's own versions of what each page's controls do — on the
// practice state only. A Save here is never the page's real save handler.

// Settings hub → a group. A group with one page opens that page straight away,
// as the real hub does (settings-actions.js settingsOpenCategory).
function _tutOpenGroup(id) {
  const st = _tut.st;
  const cat = SETTINGS_CATEGORIES.find((c) => c.id === id);
  const pages = (cat && typeof settingsCategoryPages === 'function') ? _tutDraw(() => settingsCategoryPages(cat)) : [];
  if (pages && pages.length === 1) { st.settingsCategory = null; st.view = pages[0]; return; }
  st.settingsCategory = id;
  st.view = 'settingsCategory';
}
function _tutOpenPage(id) { _tut.st.view = id; }

function _tutIsoDay(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// Engineer & Tester
function _tutAddInstrument() {
  const st = _tut.st;
  const inst = makeInstrument({ id: 'tutorial-' + newId() });
  st.instruments = (st.instruments || []).concat([inst]);
  if (!st.activeInstrumentId) st.activeInstrumentId = inst.id;
  st.instrumentEditorId = inst.id;
  st.view = 'settingsInstrument';
}
function _tutInstrument() {
  const st = _tut.st;
  return (st.instruments || []).find((x) => x.id === st.instrumentEditorId) || (st.instruments || [])[0] || null;
}
function _tutFillInstrument() {
  const inst = _tutInstrument();
  if (inst) { inst.make = 'Seaward'; inst.model = 'PrimeTest 250+'; }
}
function _tutFillCalibration() {
  const inst = _tutInstrument();
  if (!inst) return;
  inst.calDate = _tutIsoDay(-30);
  inst.calDue = _tutIsoDay(335);
  inst.calCertNo = 'CAL-' + new Date().getFullYear() + '-0142';
}
function _tutCloseInstrument() {
  _tut.st.instrumentEditorId = '';
  _tut.st.view = 'settingsUser';
}

// Company & Branding / Certificate Content
function _tutRs() { return _tut.st.reportSettings; }
function _tutTheme(id) {
  const t = (typeof REPORT_COLOR_THEMES !== 'undefined' ? REPORT_COLOR_THEMES : []).find((x) => x.id === id);
  if (t) { _tutRs().headerColor = t.header; _tutRs().accentColor = t.accent; }
}
// What the page's "Next certificate will look like" line shows (render-settings.js).
function _tutCertPreview() {
  const rs = _tutRs();
  const year = String(new Date().getFullYear());
  const prefix = String(rs.certPrefix || '').replace(/\{year\}/gi, year);
  const pad = Number.isFinite(rs.certPadding) ? rs.certPadding : 4;
  const n = Number.isFinite(rs.certNextNumber) ? rs.certNextNumber : 1;
  return prefix + String(n).padStart(pad, '0');
}

// A small finished job — two passes and a fail — for the sample certificate,
// made the practice job's way (_tutStartJob). The screen stays where it was:
// the certificate slides up over the page that was just saved. The number is
// only the practice's — the phone's counter is never touched (stampCertNumber
// is never called).
function _tutSampleJob() {
  const st = _tut.st;
  const view = st.view;
  _tutStartJob();
  const sess = _tutSession();
  const ts = new Date().toISOString();
  [['1', 'Monitor', 'pass', ''], ['2', 'Kettle', 'pass', ''], ['3', 'Lead', 'fail', 'Damaged Plug']].forEach(([a, type, result, notes]) => {
    sess.items.push({ id: 'tutorial-' + newId(), assetNo: a, location: TUT_LOCATION, itemType: type, notes, result, ts });
  });
  if (st.reportSettings && st.reportSettings.certEnabled) sess.certNo = _tutCertPreview();
  st.view = view;
}
function _tutSaveToCert() { _tutSampleJob(); _tutMakeCert(); }

// Quick Pick Items — the practice's createPreset (session.js), unsaved.
function _tutNewPreset() { _tut.st.presetDialog = { mode: 'new', name: '', editingId: null }; }
function _tutCreatePreset() {
  const st = _tut.st;
  const name = String(st.presetDialog.name || '').trim() || 'Kitchen';
  const p = { id: 'tutorial-' + newId(), name, items: DEFAULT_ITEM_TYPES.slice() };
  st.itemPresets = (st.itemPresets || []).concat([p]);
  st.activePresetId = p.id;
  st.itemTypes = p.items.slice();
  st.presetDialog = { mode: null, name: '', editingId: null };
}
function _tutFillItems() {
  const st = _tut.st;
  const p = (st.itemPresets || []).find((x) => x.id === st.activePresetId);
  if (!p) return;
  p.items = TUT_PRESETS[1].items.slice();   // the Kitchen list
  st.itemTypes = p.items.slice();
}

const TUT_CERT_FAILED = 'The sample certificate couldn’t be drawn just now — it needs the report files, which come down the first time the app is online. Your real certificates aren’t affected.';
function _tutCertSays(ok) { return () => (_tut && _tut.cert === 'failed') ? TUT_CERT_FAILED : ok; }

// Each starts on the real Settings list (3A): the box goes to the group, then
// the page — from Tutorials. From its own page it starts there (V138 1A:
// TUT_WALK_KEYS), and its last card uses `fromPage` words (2A). Targets are simple selectors on the practice markup (data-action
// is data-tut-action there). `box: 'row'` / `'section'` puts the box round the
// target's toggle row or page section instead (a tap anywhere in it counts);
// `pick` — a step that moves on when that picture arrives (5A).
const TUT_STEPS_ENGINEER = [
  { key: 'group', target: '.settings-row[data-arg="catUser"]', wide: '#set-nav-catUser', go: true,
    text: 'This is Settings. Your name and your PAT testers are under <strong>Engineer &amp; Tester</strong>. Tap it.',
    run: () => _tutOpenGroup('catUser') },
  { key: 'name', target: '#settings-engineer', go: true, pause: true,
    text: 'Your name goes on every new job and certificate. Tap the box — we’ll type an example.',
    run: () => { _tut.st.engineer = 'Alex Smith'; } },
  { key: 'add', target: '[data-tut-action="instrument-add"]', go: true,
    text: 'Now your PAT tester. Tap <strong>+ Add instrument</strong>.',
    run: () => _tutAddInstrument() },
  { key: 'make', target: '#inst-make', go: true, pause: true,
    text: 'The make and model, as on its label. Tap the box — we’ll fill in an example.',
    run: () => _tutFillInstrument() },
  { key: 'calibration', target: '#inst-cal-cert', go: true, pause: true,
    text: 'From the tester’s calibration certificate: the date, the certificate number and when it’s next due. Tap the box to fill them in.',
    run: () => _tutFillCalibration() },
  { key: 'inst-save', target: '[data-tut-action="instrument-save"]', go: true,
    text: 'Tap <strong>Save</strong>.',
    run: () => _tutCloseInstrument() },
  { key: 'in-use', target: '.instrument-card',
    text: 'Your tester, marked <strong>In use</strong> — it’s recorded against every new job. PATGo warns you when its calibration is nearly due. Got more than one? Add them all and pick the one you’re using.' },
  { key: 'save', target: '#settings-user-save', go: true,
    text: 'Tap <strong>Save</strong>.',
    run: () => _tutSaveToCert() },
  { key: 'cert', target: '.tut-cert', cert: true,
    text: _tutCertSays('Your name, your tester and its calibration, on the certificate. This is only a sample — nothing was saved.') },
  { key: 'done', target: '',
    text: 'That’s Engineer &amp; Tester. To set yours for real: Settings → Engineer &amp; Tester. Next up: your company and logo.',
    fromPage: 'That’s Engineer &amp; Tester. To set yours for real, tap <strong>Finish</strong> — it brings you back to this page.' }
];

const TUT_STEPS_BRANDING = [
  { key: 'group', target: '.settings-row[data-arg="catReports"]', wide: '#set-nav-catReports', go: true,
    text: 'This is Settings. How your certificate looks is under <strong>Reports &amp; Exports</strong>. Tap it.',
    run: () => _tutOpenGroup('catReports') },
  { key: 'page', target: '.settings-row[data-page="settingsReport"]', go: true,
    text: 'Tap <strong>Company &amp; Branding</strong>.',
    run: () => _tutOpenPage('settingsReport') },
  { key: 'enable', target: '#report-enabled', box: 'row', go: true, pause: true,
    text: 'Certificates are off on a new phone, so nobody makes one before it’s set up. Tap <strong>Enable reports</strong> to switch them on.',
    run: () => { _tutRs().enabled = true; } },
  { key: 'company', target: '#report-company-name', go: true, pause: true,
    text: 'Your company name and address go at the top of every certificate. Tap the box — we’ll fill in an example.',
    run: () => { _tutRs().companyName = 'Practice PAT Services'; _tutRs().companyAddress = '1 High Street\nAnytown\nAB1 2CD'; } },
  { key: 'logo', target: '#report-logo-pick-btn', go: true, pick: 'logo',
    tap: () => _tutPickImage('logo'),
    text: 'Add your logo. Tap <strong>Upload logo</strong> and choose a picture to see it on the sample — it stays in the practice. Or Skip.' },
  { key: 'colours', target: '.report-theme-chip[data-arg="navy"]', go: true, pause: true,
    text: 'The colour of the certificate’s headings. Tap <strong>Navy</strong>.',
    run: () => _tutTheme('navy') },
  { key: 'signature', target: '[data-tut-action="signature-upload"]', go: true, pick: 'signature',
    tap: () => _tutPickImage('signature'),
    text: 'Your signature prints on the declaration. On the real page you can draw it with your finger, or upload a picture. Tap <strong>Upload image</strong> to try one — or Skip.' },
  { key: 'save', target: '#settings-report-save', go: true,
    text: 'Tap <strong>Save</strong>.',
    run: () => _tutSaveToCert() },
  { key: 'cert', target: '.tut-cert', cert: true,
    text: _tutCertSays('Your company, logo, colours and signature on the certificate. This is only a sample — nothing was saved.') },
  { key: 'done', target: '',
    text: 'That’s Company &amp; Branding. To set yours for real: Settings → Reports &amp; Exports → Company &amp; Branding. Next up: what the certificate includes.',
    fromPage: 'That’s Company &amp; Branding. To set yours for real, tap <strong>Finish</strong> — it brings you back to this page.' }
];

const TUT_STEPS_CONTENT = [
  { key: 'group', target: '.settings-row[data-arg="catReports"]', wide: '#set-nav-catReports', go: true,
    text: 'This is Settings. What goes on the certificate is under <strong>Reports &amp; Exports</strong>. Tap it.',
    run: () => _tutOpenGroup('catReports') },
  { key: 'page', target: '.settings-row[data-page="settingsReportContent"]', go: true,
    text: 'Tap <strong>Certificate Content</strong>.',
    run: () => _tutOpenPage('settingsReportContent') },
  { key: 'include', target: '#report-show-engineer', box: 'row',
    text: 'Each switch here puts a part of the certificate on or off — your name, the tester, calibration, the failed items, photos, remedial actions and more.' },
  { key: 'declaration', target: '#report-declaration-text',
    text: 'The declaration printed above the signature line. Change it to your own wording if you like.' },
  { key: 'numbers', target: '#report-cert-enabled', box: 'row', go: true, pause: true,
    text: 'Want each certificate numbered? Tap <strong>Use certificate numbers</strong>.',
    run: () => { _tutRs().certEnabled = true; } },
  { key: 'prefix', target: '#report-cert-prefix', go: true, pause: true,
    text: 'The number starts with your prefix. Tap the box — we’ll use one with the year in it.',
    run: () => { _tutRs().certPrefix = 'PAT-{year}-'; } },
  { key: 'preview', target: '#report-cert-prefix', box: 'section',
    text: 'Then a counter that goes up by one for each job. The line at the bottom shows what your next number will be.' },
  { key: 'save', target: '#settings-report-save', go: true,
    text: 'Tap <strong>Save</strong>.',
    run: () => _tutSaveToCert() },
  { key: 'cert', target: '.tut-cert', cert: true,
    text: _tutCertSays('The certificate with its number. A real number is only used when you make a real certificate — this sample used none.') },
  { key: 'done', target: '',
    text: 'That’s Certificate Content. To set yours for real: Settings → Reports &amp; Exports → Certificate Content. Next up: your Quick Pick buttons.',
    fromPage: 'That’s Certificate Content. To set yours for real, tap <strong>Finish</strong> — it brings you back to this page.' }
];

const TUT_STEPS_ITEMS = [
  { key: 'group', target: '.settings-row[data-arg="catTesting"]', wide: '#set-nav-catTesting', go: true,
    text: 'This is Settings. The item buttons on the testing screen are under <strong>Logging</strong>. Tap it.',
    run: () => _tutOpenGroup('catTesting') },
  { key: 'page', target: '.settings-row[data-page="settingsItems"]', go: true,
    text: 'Tap <strong>Quick Pick Items</strong>.',
    run: () => _tutOpenPage('settingsItems') },
  { key: 'preset', target: '#settings-preset-select',
    text: 'A <strong>preset</strong> is a set of up to nine item buttons. Make one for each kind of site — office, kitchen, workshop — and switch between them on a job.' },
  { key: 'new', target: '#preset-new-btn', go: true,
    text: 'Tap <strong>+ New</strong> to make one.',
    run: () => _tutNewPreset() },
  { key: 'name', target: '#preset-dialog-input', go: true, pause: true,
    text: 'Give it a name. Tap the box — we’ll call it Kitchen.',
    run: () => { _tut.st.presetDialog.name = 'Kitchen'; } },
  { key: 'create', target: '#preset-dialog-confirm', go: true,
    text: 'Tap <strong>Create</strong>.',
    run: () => _tutCreatePreset() },
  { key: 'items', target: '#settings-types', go: true, pause: true,
    text: 'The buttons, one per line, in the order they show. Tap the box — we’ll fill in kitchen items.',
    run: () => _tutFillItems() },
  { key: 'smart', target: '#sqp-toggle', box: 'row',
    text: '<strong>Smart Quick Pick</strong> swaps in the items you most often test at each location. It’s off until you want it.' },
  { key: 'save', target: '#settings-items-save', go: true,
    text: 'Tap <strong>Save</strong>.',
    run: () => _tutStartJob() },
  { key: 'result', target: '#quick-grid',
    text: 'Your Kitchen buttons on the testing screen. On a job, press and hold the buttons to switch preset.' },
  { key: 'done', target: '',
    text: 'That’s Quick Pick Items. To make yours for real: Settings → Logging → Quick Pick Items. Next up: keeping your work safe.',
    fromPage: 'That’s Quick Pick Items. To make yours for real, tap <strong>Finish</strong> — it brings you back to this page.' }
];

// Look-only (6A): no practice backup file is ever made.
const TUT_STEPS_BACKUP = [
  { key: 'group', target: '.settings-row[data-arg="catData"]', wide: '#set-nav-catData', go: true,
    text: 'This is Settings. Backups are under <strong>Data</strong>. Tap it.',
    run: () => _tutOpenGroup('catData') },
  { key: 'page', target: '.settings-row[data-page="settingsBackup"]', go: true,
    text: 'Tap <strong>Backup &amp; Restore</strong>.',
    run: () => _tutOpenPage('settingsBackup') },
  { key: 'backup', target: '#backup-export-btn',
    text: 'A backup is one file holding all your jobs and settings. On iPhone choose <strong>Save to Files</strong> and pick iCloud Drive — or email it to yourself. Make one at the end of every testing day.' },
  // V136 (1A): Export everything is taught here, with a fuller card, rather
  // than as a tutorial of its own.
  { key: 'everything', target: '#export-all-btn', when: true,
    text: '<strong>Export everything</strong> makes one zip of everything on this device: the backup, a spreadsheet for every job, every certificate you’ve made (no new numbers used), and your photos if you tick them. Handy for keeping your records, or moving to a new phone. Jobs kept only in the cloud aren’t in it.' },
  { key: 'restore', target: '#backup-import-btn',
    text: '<strong>Restore</strong> puts a backup back — on a new phone, or if this one’s been cleared. It replaces everything on the device, so you’re asked first.' },
  { key: 'snapshots', target: '#tut-snapshots-block', box: 'section', when: true,
    text: 'PATGo also keeps a copy on this device each day you change something, so you can step back a day. It’s not a backup — if the device is lost, these go with it.' },
  { key: 'done', target: '',
    text: 'That’s Backup &amp; Restore — try it for real in Settings → Data → Backup &amp; Restore. Nothing in this tutorial made a file.',
    fromPage: 'That’s Backup &amp; Restore. To try it for real, tap <strong>Finish</strong> — it brings you back to this page. Nothing in this tutorial made a file.' }
];

// ---------- V136: your jobs & the cloud ----------
// Three tutorials on the Jobs list, the "In the cloud" tab and the Sync page
// (1A), for everyone, signed in or not (3A): the practice is a PRETEND
// signed-in phone with sample jobs on it and a few more only in the cloud
// (4A). Nothing reaches the internet and the phone's own account is never
// read or changed.
//
// ⚠ Those screens don't read everything from `state`. Whether the cloud is
// there, the Sync page's counts, the jobs waiting for an answer and what
// has been sent come from the PHONE's own sync records (localStorage, through
// sync.js / cloud.js / plan.js) — so the practice would show this phone's real
// numbers and real held jobs. For these three tutorials _tutDraw also swaps
// those few functions for the practice's own (TUT_CLOUD_STUBS), inside the
// same synchronous run, and puts the real ones back in its `finally`.

const TUT_ACCOUNT = 'alex@example.com';

// yyyy-mm-dd, `months` back and `days` back from today (the phone's own day).
function _tutAgo(months, days) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  if (months) d.setMonth(d.getMonth() - months);
  if (days) d.setDate(d.getDate() - days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

const TUT_SAMPLE_TYPES = ['Monitor', 'PC', 'Kettle', 'Lead', 'Extension', 'Printer', 'Laptop Charger', 'Desk Fan', 'Microwave', 'Heater'];

// `n` sample items numbered from `first`, the `fails` ones failed.
function _tutItems(first, n, fails, date) {
  const ts = date + 'T10:00:00.000Z';
  const out = [];
  for (let i = 0; i < n; i++) {
    const fail = i >= n - fails;
    out.push({ id: 'tutorial-' + newId(), assetNo: String(first + i), location: i < n / 2 ? 'Office' : 'Kitchen',
      // The type follows the asset number, so one asset is the same item every
      // year (found in the browser check: 1042's history said Kettle, then Extension).
      itemType: TUT_SAMPLE_TYPES[(first + i) % TUT_SAMPLE_TYPES.length], notes: fail ? 'Damaged Cable' : '',
      result: fail ? 'fail' : 'pass', ts });
  }
  return out;
}

// A sample job in the shape createSession() makes (as _tutStartJob).
// done: locked, with a certificate made after (it counts as done — V131).
function _tutJob(id, site, date, items, extra) {
  const at = date + 'T16:00:00.000Z';
  return Object.assign({
    id, name: '', site, clientId: '', siteId: '', engineer: 'Alex Smith', prefix: '', date,
    startNumber: 1, startPad: 0, instrumentId: '', items, locked: false, notes: '', certNo: '',
    userId: null, lastModified: at, syncedAt: null
  }, extra || {});
}
function _tutDone(certNo, date) {
  return { locked: true, lockedAt: date + 'T16:00:00.000Z', reportAt: date + 'T16:05:00.000Z', certNo };
}

// Three jobs on the phone. Asset 1042 is in two of them (the asset history);
// last year's is due for its retest this month (the retest banner); the newest
// isn't in the cloud yet ("waiting" on the Sync page, an arrow in the cloud at the top).
function _tutPhoneJobs() {
  const y = (d) => d.slice(0, 4);
  const a = _tutAgo(0, 2), b = _tutAgo(0, 9), c = _tutAgo(12, 0);
  return [
    _tutJob('tutorial-job-new', 'Riverside Dental — Main Surgery', a, _tutItems(1101, 8, 1, a)),
    _tutJob('tutorial-job-office', 'Practice Ltd — Head Office', b, _tutItems(1040, 12, 1, b), _tutDone('PAT-' + y(b) + '-0057', b)),
    _tutJob('tutorial-job-last-year', 'Practice Ltd — Head Office', c, _tutItems(1038, 10, 0, c),
      Object.assign(_tutDone('PAT-' + y(c) + '-0012', c), { retestTrack: true, retestMonths: 12, retestContact: null }))
  ];
}

// Five jobs only in the cloud, newest first (as the cloud list comes), in the
// shape syncCloudList() gives the "In the cloud" tab.
function _tutCloudOnlyJobs() {
  const row = (n, site, months, items, fails, cert, photos) => {
    const date = _tutAgo(months, 0);
    return { id: 'tutorial-cloud-' + n, site, name: '', clientId: '', date, items, fails, photos: photos || 0,
      certNo: cert ? 'PAT-' + date.slice(0, 4) + '-' + cert : '', locked: !!cert };
  };
  return [
    row(1, 'Riverside Dental — Branch Surgery', 13, 18, 1, '0031'),
    row(2, 'Riverside Dental — Main Surgery', 14, 41, 2, '0024'),
    row(3, 'Oak Tree Nursery', 16, 25, 0, '0011'),
    row(4, 'Practice Ltd — Warehouse', 20, 60, 3, '0040', 4),
    row(5, 'Hilltop Café', 23, 14, 1, '')
  ];
}

// The practice phone for the three: a new phone's settings (nothing copied
// from this phone, as V135 4A), signed in to a pretend account.
function _tutCloudState(def) {
  let st;
  try { st = JSON.parse(TUT_FRESH); } catch (e) { st = {}; }
  st.sessions = _tutPhoneJobs();
  st.activeId = null;
  st.cursor = 0;
  st.view = (def && def.start) || 'sessions';
  st.settingsCategory = null;
  st.settingsSearchQuery = '';
  st.welcomeSeen = true;
  st.onboardedV33Seen = true;
  st.tourOpen = false;
  st.pendingPhotos = [];
  st.engineer = 'Alex Smith';
  st.instruments = [];
  st.activeInstrumentId = '';
  st.itemPresets = [{ id: 'tutorial-default', name: 'Default', items: DEFAULT_ITEM_TYPES.slice() }];
  st.activePresetId = 'tutorial-default';
  st.itemTypes = DEFAULT_ITEM_TYPES.slice();
  st.newForm = Object.assign({}, st.newForm || {}, { show: false, clientId: '', site: '', name: '', prefix: '', startNo: '1' });
  st.sessionsSearchQuery = '';
  st.sessionFilter = 'all';
  st.lockFilter = 'all';
  st.sort = 'date_desc';
  st.assetHistorySheetOpen = false;
  st.assetHistoryAsset = '';
  // The reminders a phone like this would show: a backup 12 days ago (the
  // starting reminder is every 7 days) and retests switched on.
  st.lastBackupAt = new Date(Date.now() - 12 * 86400000).toISOString();
  st.backupSnoozedUntil = null;
  st.reminders = { exportAfter: 'off', unlockedAt: 'off', backupDays: '7' };
  st.retestRemindersEnabled = true;
  st.cloud = { status: 'signed-in', busy: false, email: TUT_ACCOUNT, plan: null, trialEndsAt: null, checkedAt: null, message: '' };
  st.sync = { busy: false, message: '', resolving: null, waiting: null, diffing: null };
  st.jobsTab = 'phone';
  st.cloudJobs = { loading: false, ok: false, error: '', at: '', uid: 'tutorial', jobs: [], capped: false, photos: false,
    stale: false, q: '', selecting: false, selected: {}, busy: '' };
  return st;
}

// What the practice's sync records say (on _tut, never in storage).
function _tutSyncBlank() {
  const hourAgo = new Date(Date.now() - 3600000).toISOString();
  return { lastPushAt: hourAgo, lastPullAt: hourAgo, sent: { 'tutorial-job-office': true, 'tutorial-job-last-year': true } };
}

// The practice's versions of what the phone's sync records would say.
function _tutSyncSummary() {
  const sy = (_tut && _tut.sync) || _tutSyncBlank();
  const jobs = (_tut && _tut.st.sessions) || [];
  const up = jobs.filter((s) => sy.sent[String(s.id)]).length;
  return {
    total: jobs.length, upToDate: up, waiting: jobs.length - up,
    recTotal: 0, recUpToDate: 0, listTotal: 1, listUpToDate: 1, rpTotal: 1, rpUpToDate: 1, gsTotal: 0, gsUpToDate: 0,
    phReady: false, phTotal: 0, phUp: 0, phCloudOnly: 0,
    lastPushAt: sy.lastPushAt, lastPullAt: sy.lastPullAt,
    held: ((_tut && _tut.held) || []).length
  };
}
function _tutSafety() {
  const sy = (_tut && _tut.sync) || _tutSyncBlank();
  const map = new Map();
  let safe = 0;
  ((_tut && _tut.st.sessions) || []).forEach((s) => {
    const ok = !!sy.sent[String(s.id)];
    if (ok) safe++;
    map.set(String(s.id), ok ? { safe: true, why: 'safe' } : { safe: false, why: 'unsent' });
  });
  return { map, safe, total: map.size };
}

// Swapped in by _tutDraw for the cloud tutorials only (def.cloud).
const TUT_CLOUD_STUBS = {
  cloudAvailable: () => true,
  cloudPagesUnlocked: () => true,
  cloudOwnerAllows: () => true,   // V145: the sample account owns the drawn phone (no stored login to judge by)
  syncStatusSummary: () => _tutSyncSummary(),
  syncHeldList: () => ((_tut && _tut.held) || []).slice(),
  syncJobsSafety: () => _tutSafety(),
  // V224: the account page says whose it is, so the practice answers for itself.
  businessAside: () => null, businessRowStatus: () => 'Practice PAT Services', businessDevices: () => [{}, {}],
  syncVersionBannerHTML: () => '', planAccountHTML: () => '',
  planBannerHTML: () => ''
};
function _tutStubs() {
  const d = _tut ? _tutDef() : null;
  if (_tut && _tut.biz) return tutBizStubs();   // V210
  return (d && d.cloud) ? TUT_CLOUD_STUBS : null;
}

// The real sync's own wording for a result (sync.js _syncOutcome), or ours.
function _tutOutcome(r, fallback) {
  try { if (typeof _syncOutcome === 'function') return _syncOutcome(r) || fallback; } catch (e) {}
  return fallback;
}

// Jobs list
function _tutSearch(q) { _tut.st.sessionsSearchQuery = q; }
function _tutOpenHistory(asset) { _tut.st.assetHistorySheetOpen = true; _tut.st.assetHistoryAsset = asset; }
function _tutCloseHistory() { _tut.st.assetHistorySheetOpen = false; _tut.st.assetHistoryAsset = ''; _tut.st.sessionsSearchQuery = ''; }
function _tutJobsTab(tab) { _tut.st.jobsTab = tab; }

// In the cloud — the practice's cloudJobsLoad / select / tick / bring.
// V164 (2A): the Cloud tab lists every job in the cloud — the practice phone's
// own three too (they're in its pretend cloud), marked On this phone.
function _tutCloudShow() {
  const onPhone = (_tut.st.sessions || []).map((s) => {
    const items = Array.isArray(s.items) ? s.items : [];
    return { id: String(s.id), site: s.site || '', name: s.name || '', clientId: '', date: s.date || '',
      items: items.length, fails: items.filter((it) => it && it.result === 'fail').length, photos: 0,
      certNo: s.certNo || '', locked: !!s.locked };
  });
  Object.assign(_tut.st.cloudJobs, { ok: true, loading: false, error: '', at: new Date().toISOString(),
    jobs: _tutCloudOnlyJobs().concat(onPhone).sort((a, b) => (a.date < b.date ? 1 : (a.date > b.date ? -1 : 0))) });   // V209: newest first, as the cloud's list comes
}
function _tutCloudSearch(q) { _tut.st.cloudJobs.q = q; }
function _tutCloudSelect() { const cj = _tut.st.cloudJobs; cj.selecting = true; cj.selected = {}; }
function _tutCloudTickFirst() {
  const m = _tutDraw(() => cloudJobsModel());
  // V164: the first job NOT on this phone — one on the phone can't be ticked.
  const rows = (m && m.groups) ? [].concat(...m.groups.map((g) => g.rows)) : [];
  const first = rows.find((r) => !r.onPhone);
  if (first) _tut.st.cloudJobs.selected[first.key] = true;
}
// The ticked jobs come down as whole jobs (their items made up here — the
// list only knows the counts), then the phone tab shows them (5A).
function _tutCloudBring() {
  const st = _tut.st, cj = st.cloudJobs;
  const ids = Object.keys(cj.selected || {});
  const have = new Set(st.sessions.map((s) => String(s.id)));
  ids.forEach((id) => {
    const j = (cj.jobs || []).find((x) => x.id === id);
    if (!j || have.has(id)) return;
    st.sessions.push(_tutJob(j.id, j.site, j.date, _tutItems(2001, j.items || 1, j.fails || 0, j.date),
      j.certNo ? _tutDone(j.certNo, j.date) : {}));
    if (_tut.sync) _tut.sync.sent[j.id] = true;   // it came from the cloud: safe there already
  });
  Object.assign(cj, { selecting: false, selected: {}, q: '' });
  st.jobsTab = 'phone';
}

// Sync
function _tutSyncPush() {
  const sy = _tut.sync;
  const waiting = _tut.st.sessions.filter((s) => !sy.sent[String(s.id)]);
  waiting.forEach((s) => { sy.sent[String(s.id)] = true; });
  sy.lastPushAt = new Date().toISOString();
  _tut.st.sync.message = _tutOutcome({ sent: waiting.length, pulled: { applied: 0, added: 0, removed: 0, held: 0 }, records: null },
    'Sent ' + waiting.length + ' job' + (waiting.length === 1 ? '' : 's') + '.');
}
// A check that finds a job changed on both phones — held, as the real pull
// holds one (sync.js), so the question is seen before it happens for real (6A).
function _tutSyncPull() {
  const sy = _tut.sync;
  sy.lastPullAt = new Date().toISOString();
  const job = _tut.st.sessions.find((s) => s.id === 'tutorial-job-office');
  _tut.held = job ? [{ kind: 'session', id: job.id, name: job.site, reason: 'both-changed',
    localItems: job.items.length, cloudItems: job.items.length + 1, at: sy.lastPullAt }] : [];
  _tut.st.sync.message = _tutOutcome({ pulled: { applied: 0, added: 0, removed: 0, held: _tut.held.length }, records: null },
    'One job needs your answer — see below.');
}

const TUT_STEPS_JOBS = [
  { key: 'list', target: '.session-card',
    text: 'This is your Jobs list — every job on this device, newest first. Tap one to open it. The card says its items, passes and fails.' },
  { key: 'backup', target: '.backup-banner', when: true,
    text: 'Reminders sit at the top. This one says it’s time for a backup — <strong>Save one</strong> makes one. Choose how often in Settings → Device &amp; Display → Reminders.' },
  { key: 'retests', target: '.cal-banner', when: true,
    text: 'A job done a year ago is due for its retest. <strong>View</strong> lists the clients to rebook. Switch these on in Settings → Clients &amp; Retests.' },
  { key: 'search', target: '#sessions-search', go: true, pause: true,
    text: 'Search finds jobs and items — a client, a site, an item or an asset number. Tap the box — we’ll search for asset 1042.',
    run: () => _tutSearch('1042') },
  { key: 'history', target: '.asset-history-card', go: true,
    text: 'Asset 1042 was tested in two jobs. Tap the card to see its history.',
    run: () => _tutOpenHistory('1042') },
  { key: 'history-sheet', target: '.asset-history-sheet',
    text: 'Every time that asset was tested, newest first, with its result. Tap one to open that job.',
    run: () => _tutCloseHistory() },
  { key: 'import', target: '#import-session-btn',
    text: '<strong>Import CSV</strong> brings in a job from a PATGo spreadsheet — one you exported earlier, or sent from another phone.' },
  { key: 'tabs', target: '.jobs-tabs',
    text: 'Signed in to your account, there are two lists at the top. <strong>Testing</strong> is the jobs on this device.' },
  { key: 'mark', target: '#cloud-mark', when: true,
    text: 'The cloud says how this device stands. A tick: everything is safe in the cloud. An arrow: some work is still to go. A line through it: no signal, so carry on, it’s all saved here. Tap it any time for the details.' },
  { key: 'cloud-tab', target: '.jobs-tab[data-arg="cloud"]', go: true,
    text: 'Jobs you clear off this device are still kept in the cloud. Tap <strong>All Jobs</strong> (it says <strong>Business</strong> if you run one).',
    run: () => _tutJobsTab('cloud') },
  { key: 'done', target: '',
    text: 'That’s the Jobs list. Next up: finding a job in the cloud and bringing it back.' }
];

const TUT_STEPS_CLOUD = [
  { key: 'tab', target: '.jobs-tab[data-arg="cloud"]', go: true,
    text: 'This is your Jobs list. Every job you’ve saved is kept in the cloud too — even ones cleared off this device. Tap <strong>All Jobs</strong> (it says <strong>Business</strong> if you run one).',
    run: () => _tutJobsTab('cloud') },
  { key: 'show', target: '.cloud-tab .pm-note [data-tut-action="cloud-refresh"]', go: true,
    text: 'Old jobs aren’t downloaded until you ask, so a phone isn’t filled up with them. Tap <strong>Show them</strong>.',
    run: () => _tutCloudShow() },
  { key: 'list', target: '.cloud-card',
    text: 'Every job in the cloud, by month: the site, the client, the date, what was found and whether it’s finished. They take no space on this device. Tap any job to look at it.' },
  { key: 'storage', target: '.cloud-storage-link', when: true,
    text: '<strong>Cloud Storage</strong> shows how much room your jobs and photos take in the cloud.' },
  { key: 'search', target: '#cloud-search', go: true, pause: true,
    text: 'Looking for one? Search by client, site or certificate number. Tap the box — we’ll search for Riverside.',
    run: () => _tutCloudSearch('Riverside') },
  { key: 'select', target: '.cloud-filter-btn', go: true,
    text: 'To bring a job back onto this device, tap <strong>Filter</strong>, then <strong>Select jobs</strong> at the bottom. Tap it now and the practice does both.',
    run: () => _tutCloudSelect() },
  { key: 'tick', target: '.cloud-card:not(.is-on-phone) .session-info', go: true,
    text: 'Tap the first job to tick it.',
    run: () => _tutCloudTickFirst() },
  { key: 'delete', target: '[data-tut-action="cloud-delete"]',
    text: '<strong>Delete…</strong> takes jobs off the cloud and every device. You’re shown exactly what goes and asked first, and they wait in <strong>Recently Deleted</strong> for 30 days in case you change your mind. It’s not in the practice.' },
  { key: 'bring', target: '[data-tut-action="cloud-bring"]', go: true,
    text: 'Tap <strong>Bring onto this device</strong>.',
    run: () => _tutCloudBring() },
  { key: 'arrived', target: '.session-info[data-arg="tutorial-cloud-1"]', box: 'card',
    text: 'It’s on this device now, with its items and certificate. Open it, add to it or make its certificate again. Clear it off later in Settings → Data → Jobs on This Device — the cloud keeps it.' },
  { key: 'done', target: '',
    text: 'That’s jobs in the cloud. Next up: how your phones keep in step.' }
];

const TUT_STEPS_SYNC = [
  { key: 'group', target: '.settings-row[data-arg="catCloud"]', wide: '#set-nav-catCloud', go: true,
    text: 'This is Settings. Your account and syncing are under <strong>Account &amp; Sync</strong>. Tap it.',
    run: () => { if (document.body.classList.contains('office-wide-on')) _tutOpenGroup('catCloud'); else { _tut.st.settingsCategory = null; _tutOpenPage('cloudAccount'); } } },
  { key: 'counts', target: '#sync-status',
    text: 'It opens with how things stand. Your jobs, clients, testers and presets are copied between your devices and the cloud by themselves: a few seconds after you stop logging, and whenever you open PATGo or get signal back.' },
  { key: 'push', target: '#sync-push', go: true, pause: true,
    text: 'One job is still waiting to go. You don’t have to wait: tap <strong>Sync now</strong>.',
    run: () => _tutSyncPush() },
  { key: 'pull', target: '#sync-push', go: true, pause: true,
    text: 'The same button brings in what you did on another device. Tap it again.',
    run: () => _tutSyncPull() },
  { key: 'held', target: '.sync-held-row',
    text: 'Now and then the same job changes on both phones. PATGo never guesses which is right — it holds that job and asks you. Nothing is overwritten until you answer.' },
  { key: 'diff', target: '[data-tut-action="sync-held-diff"]',
    text: '<strong>What’s different?</strong> shows the two copies side by side, so you can see what changed before you choose.' },
  { key: 'answer', target: '[data-tut-action="sync-keep-phone"]',
    text: 'Then keep this device’s copy, or use the cloud copy. Until you choose, both are kept.' },
  { key: 'done', target: '',
    text: 'That’s syncing. Find it for real in Settings → Account &amp; Sync. Nothing in this tutorial was sent, checked or changed.',
    fromPage: 'That’s syncing. To use it for real, tap <strong>Finish</strong> — it brings you back to this page. Nothing in this tutorial was sent, checked or changed.' }
];

// The tutorials, in the order the Tutorials page lists them and "Next
// tutorial" walks them (8A). `page` — the Settings page each one teaches (its
// icon on the Tutorials page). The practice job keeps its free practice.
const TUTORIALS = [
  { id: 'practice', title: 'Practice job', steps: TUT_STEPS, free: true },
  { id: 'engineer', title: 'Engineer & Tester', page: 'settingsUser', settings: true, steps: TUT_STEPS_ENGINEER,
    blurb: 'Your name and your PAT tester',
    init: (st) => { st.reportSettings.companyName = 'Practice PAT Services'; } },
  { id: 'branding', title: 'Company & Branding', page: 'settingsReport', settings: true, steps: TUT_STEPS_BRANDING,
    blurb: 'Company, logo, colours, signature' },
  { id: 'content', title: 'Certificate Content', page: 'settingsReportContent', settings: true, steps: TUT_STEPS_CONTENT,
    blurb: 'What it shows, and its numbers',
    init: (st) => { st.reportSettings.companyName = 'Practice PAT Services'; } },
  { id: 'items', title: 'Quick Pick Items', page: 'settingsItems', settings: true, steps: TUT_STEPS_ITEMS,
    blurb: 'Your item buttons and presets' },
  { id: 'backup', title: 'Backup & Restore', page: 'settingsBackup', settings: true, steps: TUT_STEPS_BACKUP,
    blurb: 'Keeping your work safe' },
  // V136 (2A): the second heading on the Tutorials page. `cloud` — a pretend
  // signed-in phone (_tutCloudState, TUT_CLOUD_STUBS); `icon` — its row's icon.
  { id: 'jobs', title: 'Your Jobs list', group: 'cloud', cloud: true, icon: 'clipboard-list', steps: TUT_STEPS_JOBS,
    blurb: 'Tabs, search, reminders' },
  { id: 'cloud', title: 'Jobs in the cloud', group: 'cloud', cloud: true, icon: 'cloud', steps: TUT_STEPS_CLOUD,
    blurb: 'Find a job, bring it back' },
  { id: 'sync', title: 'Syncing between phones', group: 'cloud', cloud: true, icon: 'refresh-cw', start: 'settings', page: 'cloudAccount', steps: TUT_STEPS_SYNC,
    blurb: 'Is it safe, and jobs held for you' }
];

// Which heading a tutorial sits under on the Tutorials page (V136 2A):
// 'setup' — the Settings ones (V135); 'cloud' — your jobs & the cloud.
function _tutGroup(d) { return d ? (d.group || (d.settings ? 'setup' : '')) : ''; }

function _tutDef(id) {
  const want = id || (_tut && _tut.id) || 'practice';
  return TUTORIALS.find((d) => d.id === want) || null;
}
// V138 (1A): opened from its own page ("Show me how ›"), a tutorial starts on
// that page — the steps that walk there from the Settings list (TUT_WALK_KEYS)
// are left out; openTutorial has already taken the practice there by running
// them. From Settings → Help → Tutorials it still walks there (the walk is part
// of what it teaches). Every reader of the steps goes through here, so the step
// count, the box and Next all agree.
const TUT_WALK_KEYS = ['group', 'page'];
function _tutSteps() {
  const d = _tutDef();
  if (_tut && _tut.steps) return _tut.steps;   // V210: settled as it opens, or turning a tablet round would renumber them
  let steps = d ? d.steps : TUT_STEPS;
  if (_tut && _tut.biz) steps = steps.filter((s) => !s.has || s.has());
  // V210: opened from another page it teaches: it starts at that page's part.
  if (_tut && _tut.fromPage && _tut.startAt) return steps.slice(Math.max(0, steps.findIndex((s) => s.key === _tut.startAt)));
  return (_tut && _tut.fromPage) ? steps.filter((s) => TUT_WALK_KEYS.indexOf(s.key) < 0) : steps;
}
// The next tutorial under the same heading, or null (8A) — so Backup &
// Restore, the last of "Setting up", still ends with Finish alone, and so does
// Sync, the last of "Your jobs & the cloud" (V136). The practice job has none.
function _tutNextDef() {
  if (_tut && _tut.fromPage) return null;   // V137 (4A): opened from its page — Finish only
  const i = TUTORIALS.findIndex((d) => d.id === (_tut && _tut.id));
  const g = _tutGroup(_tutDef());
  if (i < 0 || !g) return null;
  // V209 (5A): the next one this person has.
  return TUTORIALS.slice(i + 1).find((d) => _tutGroup(d) === g && (!_tut.may || _tut.may.indexOf(d.id) >= 0)) || null;
}

// V138 (2A): a step's `fromPage` words replace its own when the tutorial was
// opened from its page — the last card there has Finish alone, so it must not
// promise "Next up…", and Finish brings you back to the page itself.
function _tutStepText(s) {
  if (_tut && _tut.fromPage && s.fromPage) return s.fromPage;
  return (typeof s.text === 'function') ? s.text() : s.text;
}

// ---------- control ----------

// Open a tutorial (V135: by its TUTORIALS id). `from` is the screen Quit and
// Finish return to. An unknown id opens nothing. V137: `fromPage` — opened by
// the page's own "Show me how ›", so it ends with Finish alone (4A); V138 —
// and starts on that page (1A).
function openTutorial(id, from, fromPage) {
  const want = _tutDef(id || 'practice');
  if (!want) return;
  if (_tutTimer) { clearTimeout(_tutTimer); _tutTimer = null; }
  if (_tut) _tutLetGoPhotos(_tut);
  if (typeof tutBizAsk === 'function') tutBizAsk(!_tut);   // V210: who they are, while it can still be asked
  // Who runs what, asked while the state is still this device's (V209); the next tutorial keeps it.
  let orgs = (_tut && _tut.orgs) || null;
  const may = (_tut && _tut.may) || TUTORIALS.filter(tutorialMay).map((d) => d.id);
  if (!orgs) { try { orgs = typeof officeOrgs === 'function' ? officeOrgs() : []; } catch (e) { orgs = []; } }
  _tut = _tutBlank(from, id || 'practice');
  _tut.orgs = orgs;
  _tut.may = may;
  _tut.fromPage = !!fromPage;
  // V138 (1A): from its page, start where the walk would have left the
  // practice — by running the walk's own steps, so the practice is in exactly
  // the state the Settings list → group → page taps leave it (category and all).
  if (_tut.fromPage) {
    const d = _tutDef();
    if (_tut.biz) tutBizArrive(d, want.also && want.also[from]);   // V210
    else ((d && d.steps) || []).forEach((s) => {
      if (TUT_WALK_KEYS.indexOf(s.key) >= 0 && typeof s.run === 'function') s.run();
    });
  } else if (_tut.biz) tutBizArrive(_tutDef());
  if (_tut.biz) _tut.steps = _tutSteps();
  state.tourOpen = true;
  state.tourStep = 0;
  state.view = 'tour';
  // A tutorial starts at the top, as a newly opened page does (found in the
  // browser check: one opened low on the Tutorials list started scrolled).
  try { window.scrollTo(0, 0); } catch (e) {}
  render();
}

// Open the practice job.
function openPractice(from) { openTutorial('practice', from); }

// The last step's "Next tutorial" (8A): straight into the next one, which
// starts fresh and still returns to where the first was opened from.
function tutNextTutorial() {
  if (!state.tourOpen || !_tut) return;
  const next = _tutNextDef();
  if (!next) { closeTour(); return; }
  _tutRingRemove();
  openTutorial(next.id, _tut.from);
}

// ---------- V137: "Show me how" on the pages the tutorials cover ----------
// V223 (c2): a blue ? beside the title, on every page the same (render-core.js pageTopHTML).
// `page` on a TUTORIALS entry is the page that tutorial teaches; that page draws
// tutShowMeHowHTML(its view) beside its title (1A 2A). No switch (5A) — it does
// nothing until tapped.
// V209 (5A): is this tutorial for something this person has? Not one for a page their business
// hides from its engineers (simple.js), nor the testing ones for somebody who only does office
// work (office.js) — both optional. Asked outside a practice only: inside, everything shows.
function tutorialMay(d) {
  if (!d) return false;
  try {
    if (typeof officeOnly === 'function' && officeOnly() && (d.free || d.id === 'jobs' || d.id === 'engineer')) return false;   // V219: no tester, no Engineer & Tester
    if (d.biz) return tutBizMay(d);   // V210
    if (!d.page) return true;
    if (typeof officePageHidden === 'function' && officePageHidden(d.page)) return false;
    if (typeof simplePageHidden === 'function' && simplePageHidden(d.page)) return false;
  } catch (e) { /* offered, as before */ }
  return true;
}
function tutorialForPage(view) {
  return TUTORIALS.find((d) => (d.page && d.page === view) || (d.also && d.also[view])) || null;
}
// Never drawn while a tutorial is open: a tutorial draws these same pages from
// its practice copy (_tutDraw), and a link to itself inside it would only
// confuse — the one way a practice page differs from the real one (76a).
function tutShowMeHowHTML(view) {
  if (_tut || state.tourOpen) return '';
  const d = tutorialForPage(view);
  if (!d || ((d.biz || d.id === 'engineer') && !tutorialMay(d))) return '';
  return `<button class="tut-howto" id="tut-howto" data-action="tut-show-me-how" data-arg="${escapeHTML(d.id)}" aria-label="Show me how this page works" title="Show me how">?</button>`;
}
// The tap. Only from the page the tutorial covers (a stale tap elsewhere does
// nothing). Typing the page still holds goes through the same question as Back
// (3A, settings-actions.js unsavedLeave): Save then the tutorial, Discard then
// the tutorial, or Keep editing. Quit and Finish come back to this page; its
// return markers (the certificate preview, Edit presets) are left alone, so
// Back from it still goes where it did (4A).
function tutShowMeHow(id) {
  const d = _tutDef(id);
  if (!d || !id || tutorialForPage(state.view) !== d || state.tourOpen) return;
  const from = state.view;
  const go = () => openTutorial(d.id, from, true);
  if (typeof unsavedLeave === 'function') unsavedLeave(go, go);
  else go();
}

// Kept for setup's "Show me around" hand-off (onboarding.js) and any old link.
function openTour() { openPractice('sessions'); }

function _tutAdvance() {
  if (!_tut) return;
  if (_tutTimer) { clearTimeout(_tutTimer); _tutTimer = null; }
  if (state.tourStep >= _tutSteps().length - 1) { closeTour(); return; }
  if (_tut.mark) { _tut.trail.push(_tut.mark); _tut.mark = null; }
  state.tourStep += 1;
  render();
}

// Do the current step — by its tap (viaSkip false) or by Skip. A step with its
// own `tap` (the camera) does only that when tapped; Skip moves on without it.
// A log pauses first so its flash is seen in the box; then the box moves on.
function _tutDo(viaSkip) {
  if (!_tut || _tutTimer) return;
  const s = _tutSteps()[state.tourStep];
  if (!s) return;
  if (!viaSkip && typeof s.tap === 'function') { s.tap(); return; }
  if (typeof s.run === 'function') s.run();
  if (s.pause) {
    render();   // the same step, its result on screen (the next asset number…)
    if (s.flash && typeof feedback === 'function') { try { feedback(s.flash[0], s.flash[1]); } catch (e) {} }
    _tutTimer = setTimeout(() => { _tutTimer = null; _tutAdvance(); }, TUT_PAUSE_MS);
    return;
  }
  _tutAdvance();
}

// V209 (3A): Back. Each step that was SHOWN leaves a mark of the practice as it stood when
// it came up (tutAfterRender), so Back puts the practice itself back — the item just logged
// is unlogged, the sheet is open again — and a step that was passed over stays passed over.
// Plain data is copied; anything else (a drawn page, a picture) is kept as it is.
function _tutKeep(v) {
  if (Array.isArray(v)) return v.map(_tutKeep);
  if (v && typeof v === 'object' && Object.prototype.toString.call(v) === '[object Object]') {
    const o = {};
    Object.keys(v).forEach((k) => { o[k] = _tutKeep(v[k]); });
    return o;
  }
  return v;
}
function _tutMark() {
  if (!_tut || _tut.free || (_tut.mark && _tut.mark.step === state.tourStep)) return;
  _tut.mark = { step: state.tourStep, st: _tutKeep(_tut.st), sync: _tutKeep(_tut.sync), held: _tutKeep(_tut.held), biz: _tutKeep(_tut.biz), cert: _tut.cert, certNodes: _tut.certNodes };
}
function tourBack() {
  if (!state.tourOpen || !_tut || _tut.free || _tutTimer || !_tut.trail.length) return;
  const m = _tut.trail.pop();
  // A practice photo is let go once its fail is logged, so its picture can't come back.
  _tutLetGoPhotos(_tut);
  _tut.st = m.st;
  _tut.st.pendingPhotos = [];
  _tut.sync = m.sync;
  _tut.held = m.held;
  _tut.biz = m.biz;
  if (m.cert !== 'making') _tut.cert = m.cert;   // it may have been drawn since
  if (m.cert === 'ready') _tut.certNodes = m.certNodes;
  _tut.mark = null;
  state.tourStep = m.step;
  render();
}

function tourNext() {   // Next on a "look" step
  if (!state.tourOpen || !_tut || _tut.free) return;
  const s = _tutSteps()[state.tourStep];
  if (s && s.go) return;   // a "do" step moves on only by its tap or Skip
  if (s && typeof s.run === 'function') s.run();
  _tutAdvance();
}

function tourSkip() {   // Skip on a "do" step: does it for you
  if (!state.tourOpen || !_tut || _tut.free) return;
  const s = _tutSteps()[state.tourStep];
  if (s && s.go) _tutDo(true);
}

// A tap inside the practice screen. Guided: only the highlighted control of a
// "do" step counts (anything else can't be reached anyway — .tut-live), and a
// hold step takes a hold, not a tap. Free practice: tutFreeTap.
function tutTap(arg, el, e) {
  if (!state.tourOpen || !_tut) return;
  if (_tut.free) { tutFreeTap(e); return; }
  // V135: no tap in the guided practice does what the browser would do with
  // it — a switch must not flip by itself, a box must not take the keyboard.
  // The step's own run changes the practice, and the redraw shows it.
  if (e && typeof e.preventDefault === 'function') { try { e.preventDefault(); } catch (e2) {} }
  const s = _tutSteps()[state.tourStep];
  if (!s || !s.go || !s.target || s.hold) return;
  const hit = e && e.target && typeof e.target.closest === 'function' ? e.target : null;
  const want = _tutTarget(s);
  if (!hit || !want || !(want === hit || want.contains(hit))) return;
  _tutDo(false);
}

// The hold on the item buttons (events.js attachHoldGesture — the app's own
// hold, same time, same finger-drift rule). Guided: the presets step's tap.
// Free practice: opens the preset sheet, as on a real job.
function _tutHold() {
  if (!state.tourOpen || !_tut) return;
  if (_tut.free) {
    if (_tut.st.view !== 'entry') return;
    _tutOpenPresets();
    render();
    return;
  }
  const s = _tutSteps()[state.tourStep];
  if (s && s.hold) _tutDo(false);
}

// ---------- free practice (V134.1 4A) ----------
// After the last step: the testing screen to use alone. The box and card go;
// a bar at the bottom says nothing is saved and has Finish. The practice's own
// versions of the everyday taps work — item buttons, PASS, FAIL and its
// reasons and photos, Copy last result, Prev / Next / New, hold for presets,
// Overview and back, the Jobs list and back. Anything that needs typing, or
// does more than a practice can (Other…, notes, settings, sharing) just says
// so. Every tap is the practice's — the app's actions never run.
function tutFree() {
  if (!state.tourOpen || !_tut) return;
  if (_tutTimer) { clearTimeout(_tutTimer); _tutTimer = null; }
  const st = _tut.st;
  _tut.free = true;
  _tut.trail = []; _tut.mark = null;
  _tut.cert = null;
  st.failModalOpen = false;
  st.presetSheetOpen = false;
  if (_tutSession()) {
    st.view = 'entry';
    st.cursor = _tutSession().items.length;
    _tutDropPhotos();
    _tutDraw(() => loadFormForCursor());
  } else {
    st.view = 'sessions';
  }
  render();
}

const TUT_FREE_SAY = 'Not in the practice — try the item buttons, PASS, FAIL or Copy last result.';

function _tutFreeCheck() {
  // There is no typing in the practice, so a blank location could never be
  // filled in — it carries the practice's own instead.
  if (!String(_tut.st.form.location || '').trim()) _tut.st.form.location = TUT_LOCATION;
  const err = _tutDraw(() => validateBeforeSave());
  if (err) { if (typeof showToast === 'function') showToast(err); return false; }
  return true;
}

function _tutMoveTo(cursor) {
  const st = _tut.st;
  const sess = _tutSession();
  if (!sess) return;
  st.cursor = Math.max(0, Math.min(cursor, sess.items.length));
  _tutDropPhotos();
  _tutDraw(() => loadFormForCursor());
}

function tutFreeTap(e) {
  const hit = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-tut-action]') : null;
  if (!hit || !_tut) return;
  const act = hit.getAttribute('data-tut-action') || '';
  const arg = hit.getAttribute('data-arg') || '';
  const st = _tut.st;
  let flash = null;
  switch (act) {
    case 'quick-pick': st.form.itemType = arg; break;
    case 'log-pass': if (!_tutFreeCheck()) return; _tutLog('pass'); flash = ['pass', 'pass-btn']; break;
    case 'log-fail': if (!_tutFreeCheck()) return; _tutOpenFail(); break;
    case 'fail-reason': _tutFailReason(arg); flash = ['fail', '']; break;
    case 'fail-cancel': st.failModalOpen = false; _tutDropPhotos(); break;
    case 'fail-photo-pick': _tutPhotoPick(); return;
    case 'fail-photo-remove': st.pendingPhotos = (st.pendingPhotos || []).filter((p, i) => i !== parseInt(arg, 10)); break;
    case 'copy-last': if (!_tutSession() || !_tutSession().items.length) return; _tutCopyLast(); flash = ['copy', 'copy-last-btn']; break;
    case 'cursor-prev': _tutMoveTo(st.cursor - 1); break;
    case 'cursor-next': _tutMoveTo(st.cursor + 1); break;
    case 'skip-new': _tutMoveTo(_tutSession() ? _tutSession().items.length : 0); break;
    case 'preset-sheet-pick':   // a drag that scrolled the list is not a pick (events.js)
      if (typeof sheetDragMoved !== 'undefined' && sheetDragMoved) return;
      _tutSwitchPreset(arg); break;
    case 'preset-sheet-close': st.presetSheetOpen = false; break;
    case 'go-overview': st.view = 'overview'; break;
    case 'overview-back': st.view = 'entry'; break;
    case 'jump-to-item': st.view = 'entry'; _tutMoveTo(parseInt(arg, 10) || 0); break;
    case 'go-sessions': st.view = 'sessions'; break;
    case 'open-session': st.view = 'entry'; _tutMoveTo(_tutSession() ? _tutSession().items.length : 0); break;
    default:
      if (typeof showToast === 'function') showToast(TUT_FREE_SAY);
      return;
  }
  render();
  if (flash && typeof feedback === 'function') { try { feedback(flash[0], flash[1]); } catch (e2) {} }
}

// Quit, Finish, or the last step's button. Back to where it was opened from.
function closeTour() {
  if (_tutTimer) { clearTimeout(_tutTimer); _tutTimer = null; }
  const from = (_tut && _tut.from) || 'sessions';
  _tutLetGoPhotos(_tut);
  ['office-on', 'office-rail-on', 'office-plain-on', 'office-bar-on', 'office-wide-on'].forEach((c) => document.body.classList.remove(c));   // V209: the page it goes back to puts on its own
  _tut = null;
  state.tourOpen = false;
  state.tourStep = 0;
  _tutRingRemove();
  setView(from);
  if (typeof cloudMaybeWelcome === 'function') cloudMaybeWelcome();   // V225: a new account that chose the practice first
}

// ---------- render ----------
// render() hands the whole of #app to this while state.tourOpen (render-core.js).

function renderTour() {
  if (!_tut) _tut = _tutBlank('sessions');
  const total = _tutSteps().length;
  let step = state.tourStep || 0;
  if (step < 0) step = 0;
  if (step > total - 1) step = total - 1;
  const s = _tutSteps()[step];
  const isLast = step === total - 1;
  const free = !!_tut.free;
  const def = _tutDef() || TUTORIALS[0];
  const cert = (!free && s.cert)
    ? `<div class="tut-cert" role="img" aria-label="Sample certificate">
         <div class="tut-cert-title">Sample certificate</div>
         <div class="tut-cert-box" id="tut-cert-box">${_tut.cert === 'failed'
           ? `<p class="muted">Couldn’t draw the sample here.</p>`
           : `<div class="tut-page-wait"><span>${_tut.cert === 'ready' ? '' : 'Making the sample…'}</span></div>`}</div>
       </div>` : '';
  // A sheet slides up when it opens — once. A later redraw of the same open
  // sheet must not slide it in again under the box.
  const pd = _tut.st.presetDialog;
  const sheet = _tut.st.failModalOpen ? 'fail' : (_tut.st.presetSheetOpen ? 'preset'
    : ((pd && (pd.mode === 'new' || pd.mode === 'rename')) ? 'preset-dialog'   // V135
      : (_tut.st.assetHistorySheetOpen ? 'history' : (_tut.biz && _tut.biz.sheet) || (cert ? 'cert' : ''))));   // V136; V209: + the sample certificate
  const still = !!(sheet && sheet === _tut.sheet);
  _tut.sheet = sheet;
  const screen = _tutInert(_tutShell(_tutScreenHTML()));
  if (free) {
    // Free practice: the screen is the engineer's; VoiceOver reads it too.
    return `
    <div class="tut-wrap" role="dialog" aria-label="Free practice">
      <div class="tut-practice tut-free${still ? ' tut-still' : ''}" id="tut-practice" data-action="tut-tap">
        ${screen}
      </div>
      <div class="tut-bar" id="tut-card">
        <h2 class="tut-bar-text" id="screen-title" tabindex="-1">Free practice — nothing is saved</h2>
        <button class="btn-primary tut-bar-done" data-action="tut-quit">Finish</button>
      </div>
    </div>
  `;
  }
  // The last step: the practice job offers free practice; a Settings tutorial
  // offers the next one, or Finish alone after the last (V135 8A).
  const next = isLast ? _tutNextDef() : null;
  const back = _tut.trail.length ? `<button class="btn-secondary tut-back" data-action="tut-back">${icon('chevron-left')} Back</button>` : '';
  const btns = isLast
    ? (def.free
      ? `<button class="btn-secondary tut-quit" data-action="tut-quit">Finish</button>
          <button class="btn-primary tut-go" data-action="tut-free">Free practice</button>`
      : (next
        ? `<button class="btn-secondary tut-quit" data-action="tut-quit">Finish</button>
          <button class="btn-primary tut-go" data-action="tut-next-tutorial">Next tutorial</button>`
        : `<button class="btn-primary tut-go" data-action="tut-quit">Finish</button>`))
    : `${back}
          ${s.go
            ? `<button class="btn-secondary tut-go" data-action="tut-skip">Skip</button>`
            : `<button class="btn-primary tut-go" data-action="tut-next">Next</button>`}`;
  // V209: one row over the words — where you are, and the way out (Back, on the last card, whose
  // own buttons say Finish).
  const top = `<div class="tut-top">
          <span class="tut-count">${escapeHTML(def.title)} <span class="tut-of">${step + 1} of ${total}</span></span>
          ${isLast ? (_tut.trail.length ? `<button class="tut-link tut-back" data-action="tut-back">Back</button>` : '')
            : `<button class="tut-link tut-quit" data-action="tut-quit">Quit</button>`}
        </div>
        <div class="tut-track" aria-hidden="true"><i style="width:${Math.round((step + 1) / total * 100)}%"></i></div>`;
  return `
    <div class="tut-wrap" role="dialog" aria-label="${def.free ? 'Practice job' : escapeHTML(def.title + ' tutorial')}">
      <div class="tut-practice${still ? ' tut-still' : ''}" id="tut-practice" data-action="tut-tap" aria-hidden="true">
        ${screen}
        ${cert}
      </div>
      <div class="tut-card tut-card-bottom" id="tut-card">
        ${top}
        <h2 class="tut-text" id="screen-title" tabindex="-1">${_tutStepText(s)}</h2>
        <div class="tut-btns">
          ${btns}
        </div>
      </div>
    </div>
  `;
}

// ---------- V209: painting a step ----------
// render() hands over here. The first card is put on the page whole; after that only what
// changed is: the practice's screen inside #tut-practice (left alone when it is the same), and
// what the card says. The card and the box are never rebuilt, so they can't blink. A new screen
// simply takes the old one's place, as in the real app, under a dim that doesn't change.
function tutPaint(root) {
  _tutBody();
  const html = renderTour();
  const P = document.getElementById('tut-practice'), C = document.getElementById('tut-card');
  const tpl = document.createElement('template');
  const wrap = root.firstElementChild;
  let np = null, nc = null;
  if (wrap && P && C && tpl.content && !_tut.free && !C.classList.contains('tut-bar')) {
    tpl.innerHTML = html;
    np = tpl.content.querySelector('#tut-practice');
    nc = tpl.content.querySelector('#tut-card');
  }
  if (!np || !nc) {
    root.innerHTML = html;
    _tut.drawn = '';
    return;
  }
  const drawn = np.innerHTML;
  if (drawn !== _tut.drawn) {
    P.textContent = '';
    P.appendChild(_tutNodes(np));
    _tut.drawn = drawn;
  }
  P.className = np.className;
  C.textContent = '';
  C.appendChild(_tutNodes(nc));
}
function _tutNodes(el) {
  const f = document.createDocumentFragment();
  while (el.firstChild) f.appendChild(el.firstChild);
  return f;
}
// ---------- the box and the dim (3B) ----------
// Both on <body>, outside #app, so they survive every redraw. #tut-dim: the flat dim, a path with
// a hole (or two, while one closes and the other opens) and the patches that fade over them.
// #tut-ring: the blue line round the hole. Placed after every tutorial render (tutAfterRender).

function _tutRing() {
  let r = document.getElementById('tut-ring');
  if (!r) {
    const d = document.createElement('div');
    d.id = 'tut-dim';
    d.className = 'tut-dim tut-dim-off';
    d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<svg width="100%" height="100%">' + tutFadeHTML() + '<path fill-rule="evenodd" d=""></path></svg>';
    document.body.appendChild(d);
    r = document.createElement('div');
    r.id = 'tut-ring';
    r.className = 'tut-ring tut-ring-off';
    r.setAttribute('aria-hidden', 'true');
    document.body.appendChild(r);
    _tutListen(true);
  }
  return r;
}

function _tutRingRemove() {
  ['tut-ring', 'tut-dim'].forEach((id) => { const r = document.getElementById(id); if (r && r.parentNode) r.parentNode.removeChild(r); });
  _tutListen(false);
}

// The dim's outline for these holes, in screen pixels. Pure, for the harness. The sheet reaches
// TUT_BLEED past every edge, so nothing shows at the side of it when the page is pulled about.
const TUT_BLEED = 60;
function tutDimPath(vw, vh, holes) {
  const n = Math.round, b = TUT_BLEED;
  return 'M0 0H' + n(vw + b * 2) + 'V' + n(vh + b * 2) + 'H0Z' + holes.map((h) => {
    const r = Math.max(0, Math.min(h.r, h.w / 2, h.h / 2)), x = h.x + b, y = h.y + b, a = 'A' + r + ' ' + r + ' 0 0 1 ';
    return 'M' + n(x + r) + ' ' + n(y) + 'H' + n(x + h.w - r) + a + n(x + h.w) + ' ' + n(y + r) + 'V' + n(y + h.h - r) + a + n(x + h.w - r) + ' ' + n(y + h.h)
      + 'H' + n(x + r) + a + n(x) + ' ' + n(y + h.h - r) + 'V' + n(y + r) + a + n(x + r) + ' ' + n(y) + 'Z';
  }).join('');
}
// V215.1: under an iPhone's clock the dim fades in from the top (styles.css @@ V215.1 has why, and
// the same steps for the patches). A colour that changes down the sheet, not a mask: a phone draws it
// once, like the flat one. The url is set here, not in styles.css: Safari looks for it in that file.
const TUT_FADE_H = 120;   // --dim-h of .tut-patch
function tutFadeHTML() {
  const y = TUT_BLEED + 12;
  return '<defs><linearGradient id="tut-fade" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="' + y + '" y2="' + (y + TUT_FADE_H) + '">'
    + [0, 0.074, 0.259, 0.5, 0.741, 0.926, 1].map((o, i) => '<stop offset="' + Math.round(i / 6 * 1000) / 1000 + '" style="stop-color:var(--tut-dim);stop-opacity:' + o + '"></stop>').join('') + '</linearGradient></defs>';
}
function _tutDimSet(holes) {
  const d = document.getElementById('tut-dim'), p = d && d.querySelector('path');
  if (p) p.style.fill = document.body.classList.contains('top-solid') ? 'url(#tut-fade)' : '';
  if (p) p.setAttribute('d', tutDimPath(window.innerWidth || 390, window.innerHeight || 844, holes));
}
function _tutPatch(h, from, to) {
  const d = document.getElementById('tut-dim');
  if (!d) return;
  const p = document.createElement('div');
  p.className = 'tut-patch';
  p.style.cssText = 'left:' + (h.x + TUT_BLEED) + 'px;top:' + (h.y + TUT_BLEED) + 'px;width:' + h.w + 'px;height:' + h.h + 'px;border-radius:' + h.r + 'px;--dim-y:' + h.y + 'px;opacity:' + from;
  d.appendChild(p);
  void p.offsetHeight;
  p.style.transition = 'opacity ' + TUT_FADE_MS + 'ms ease';
  p.style.opacity = String(to);
}
// The hole goes to h ({x, y, w, h, r}, whole pixels; null = closed, all dim). now = at once.
// line = the blue box round it shows.
function _tutHole(h, now, line) {
  const ring = _tutRing(), d = document.getElementById('tut-dim'), was = _tut.hole || null;
  const off = !!d && d.classList.contains('tut-dim-off');
  if (d) d.classList.remove('tut-dim-off');
  const same = !!was && !!h && was.x === h.x && was.y === h.y && was.w === h.w && was.h === h.h;
  _tut.hole = h;
  ring.classList.toggle('tut-ring-off', !h || !line);
  if (h) {
    ring.style.left = h.x + 'px'; ring.style.top = h.y + 'px';
    ring.style.width = h.w + 'px'; ring.style.height = h.h + 'px';
  }
  if (same && !off) return;
  const at = _tut.holeAt = (_tut.holeAt || 0) + 1, mine = _tut;
  if (d) d.querySelectorAll('.tut-patch').forEach((p) => { if (p.parentNode) p.parentNode.removeChild(p); });
  if (now || _tutReducedMotion()) { _tutDimSet(h ? [h] : []); return; }
  // Two holes that touch would cancel out where they cross: then only the new one shows.
  const cross = !!was && !!h && was.x < h.x + h.w && h.x < was.x + was.w && was.y < h.y + h.h && h.y < was.y + was.h;
  const old = was && !cross ? was : null;
  _tutDimSet([h, old].filter(Boolean));
  if (old) _tutPatch(old, 0, 1);
  if (h) { _tutPatch(h, 1, 0); _tutFadeIn(ring, 'none', 'none', TUT_FADE_MS); }
  setTimeout(() => {
    if (_tut !== mine || _tut.holeAt !== at) return;
    _tutDimSet(h ? [h] : []);
    if (d) d.querySelectorAll('.tut-patch').forEach((p) => { if (p.parentNode) p.parentNode.removeChild(p); });
  }, TUT_FADE_MS + 60);
}
// No hole and no dim: the last step, and free practice.
function _tutDimOff() {
  const d = document.getElementById('tut-dim');
  _tutRing().classList.add('tut-ring-off');
  if (d) { d.classList.add('tut-dim-off'); d.querySelectorAll('.tut-patch').forEach((p) => { if (p.parentNode) p.parentNode.removeChild(p); }); }
  _tut.hole = null;
  _tut.holeAt = (_tut.holeAt || 0) + 1;
}

let _tutListening = false;
// The page was moved by the reader: the box follows its control, and nothing else happens —
// PATGo doesn't pull the page back or move the card (V209). A resize places everything again.
function _tutOnScroll() { if (!_tutScrolling) tutPlace(true, true); }
function _tutOnMove() {
  if (_tut && state.tourOpen) {
    try {
      const was = document.body.className;
      _tutBody();
      if (/\boffice-/.test(was + document.body.className) && was !== document.body.className) { render(); return; }   // the menu comes or goes
    } catch (e) {}
  }
  tutPlace(true);
}
function _tutListen(on) {
  if (typeof window === 'undefined' || !window.addEventListener) return;
  if (on && !_tutListening) {
    window.addEventListener('scroll', _tutOnScroll, { passive: true });
    window.addEventListener('resize', _tutOnMove);
    _tutListening = true;
  } else if (!on && _tutListening) {
    window.removeEventListener('scroll', _tutOnScroll);
    window.removeEventListener('resize', _tutOnMove);
    _tutListening = false;
  }
}

function _tutReducedMotion() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
}

// The step's target on screen, or null. A `when` step with no target is passed
// by the caller.
function _tutTarget(s) {
  const root = document.getElementById('tut-practice');
  if (!root || !s || !s.target) return null;
  let el = null;
  try { el = root.querySelector(s.target); } catch (e) { return null; }
  // V209: Settings with its groups down the side (V195) has other buttons for the same places.
  if (!el && s.wide) el = root.querySelector(s.wide);
  // V135: the box round a whole toggle row or page section, not just the
  // control inside it.
  if (el && s.box === 'row') el = el.closest('.toggle-row') || el;
  else if (el && s.box === 'section') el = el.closest('.settings-section') || el;
  else if (el && s.box === 'card') el = el.closest('.session-card') || el;   // V136
  else if (el && s.box === 'note') el = el.closest('.site-notes-card') || el;   // V210
  return el;
}

// Which end the card goes to (V134.1 3A — the screen stays still, like the real
// testing screen; the CARD moves instead). Pure, for the harness: given the
// target's top and bottom, the card's height and the screen's height, the end
// that leaves the target clear — the end farther from it first — and how far
// the page must scroll when neither end does (0 almost always: only a target
// off the screen, or too tall to fit beside the card, moves the page).
// V209: `now` is the end it is at. It stays there while the target is clear of it, so the card
// moves only when it has to.
// V209.1: `ins` = how far from each edge the card really stands { top, bottom }: on an iPhone that
// is past the clock and the home bar, which used to be left out, so the card could cover a control.
function tutCardEnd(top, bottom, cardH, vh, now, ins) {
  const gap = TUT_GAP, at = ins || { top: gap, bottom: gap };
  const clearBottom = bottom <= vh - at.bottom - cardH - gap && top >= gap;
  const clearTop = top >= at.top + cardH + gap && bottom <= vh - gap;
  const centre = (top + bottom) / 2;
  const prefer = centre < vh / 2 ? 'bottom' : 'top';
  if (now === 'bottom' && clearBottom) return { end: 'bottom', dy: 0 };
  if (now === 'top' && clearTop) return { end: 'top', dy: 0 };
  if (prefer === 'bottom' && clearBottom) return { end: 'bottom', dy: 0 };
  if (prefer === 'top' && clearTop) return { end: 'top', dy: 0 };
  if (clearBottom) return { end: 'bottom', dy: 0 };
  if (clearTop) return { end: 'top', dy: 0 };
  // Neither: card at the bottom and the page scrolled the least that clears it
  // (or, for a very tall target, brings its top to the top of the screen).
  const foot = vh - at.bottom - cardH - gap;
  const dy = (bottom - top <= foot - gap) ? bottom - foot : top - gap;
  return { end: 'bottom', dy: Math.round(dy) };
}

// V209: on a wide screen the card may also stand to the left or right, so a control that
// reaches from top to bottom still isn't covered. Pure, for the harness. t = the target's
// { top, bottom, left, right }; c = the card's { w, h }; now = the spot it is in. Answers
// { end, side ('' = the middle), dy }.
const TUT_SPOTS = [['bottom', ''], ['top', ''], ['bottom', 'r'], ['bottom', 'l'], ['top', 'r'], ['top', 'l']];
function tutCardSpot(t, c, vw, vh, now, ins) {
  const at = now || {}, edge = ins || { top: TUT_GAP, bottom: TUT_GAP };
  if (vw >= TUT_WIDE_W && t.top >= TUT_GAP && t.bottom <= vh - TUT_GAP) {
    const clear = ([end, side]) => {
      const x = side === 'l' ? TUT_GAP * 2 : (side === 'r' ? vw - c.w - TUT_GAP * 2 : (vw - c.w) / 2);
      const y = end === 'top' ? edge.top : vh - c.h - edge.bottom;
      return x > t.right + TUT_GAP || x + c.w < t.left - TUT_GAP || y > t.bottom + TUT_GAP || y + c.h < t.top - TUT_GAP;
    };
    const spots = (at.end && at.end !== 'side' ? [[at.end, at.side || '']] : []).concat(TUT_SPOTS);
    const s = spots.find(clear);
    if (s) return { end: s[0], side: s[1], dy: 0 };
  }
  return Object.assign({ side: '' }, tutCardEnd(t.top, t.bottom, c.h, vh, at.end, ins));
}

// V209: a page that is a narrow column in the middle of a wide screen leaves room beside it: the
// card stands there, at one height, and has no need to move at all. null = no room.
function _tutBeside(root, w, vw) {
  const page = (vw >= TUT_WIDE_W && root) ? root.querySelector('.screen') : null;
  if (!page) return null;
  const right = page.getBoundingClientRect().right;
  return vw - right >= w + 40 ? { end: 'side', side: '', left: Math.round(right + 20), dy: 0 } : null;
}

// How far from the top and the bottom of the screen the card stands (styles.css, the phone's own
// safe areas included). Asked of the page itself, so the two can't disagree.
function _tutInsets(card) {
  const out = { top: TUT_GAP, bottom: TUT_GAP };
  if (!card || typeof getComputedStyle !== 'function') return out;
  const was = card.className, left = card.style.left;
  ['top', 'bottom'].forEach((end) => {
    card.className = 'tut-card tut-card-' + end;
    const v = parseFloat(getComputedStyle(card)[end]);
    if (v >= 0) out[end] = v;
  });
  card.className = was;
  card.style.left = left;
  return out;
}
// The sample certificate's sheet: from under the card to the foot of the screen (or beside the
// card), one size from the first moment. The page is as wide as the sheet, so it can be read, and
// runs off the foot of it (the sample is three items: the rest of the page is blank).
function _tutCertSize(sheet, top, vh) {
  sheet.style.height = Math.max(200, Math.round(vh - top)) + 'px';
}

// Put the hole round the target and the card where it leaves it clear.
// snap = at once (a resize, the first placing). follow = the reader moved the page: the hole
// only. fresh = a new screen: the page is put where it needs to be before it is seen.
// V210.1: how far below its place a sheet still is as it slides up.
function _tutToRise(sheet) {
  try { const y = new DOMMatrixReadOnly(getComputedStyle(sheet).transform).m42; return y > 0 ? y : 0; } catch (e) { return 0; }
}
// Which end of the screen the card goes to for something over the page: by the control, not the sheet.
function _tutOverSpot(top, bottom, c, vw, vh, ins) {
  const p = tutCardSpot({ top, bottom }, c, vw, vh, _tut.spot, ins);
  return p.dy ? { end: (top + bottom) / 2 > vh / 2 ? 'top' : 'bottom', side: '', dy: 0 } : Object.assign(p, { dy: 0 });
}
function tutPlace(snap, follow, fresh) {
  if (!state.tourOpen || !_tut) return;
  const ring = _tutRing();
  const card = document.getElementById('tut-card');
  const root = document.getElementById('tut-practice');
  if (root && !follow) root.querySelectorAll('.tut-live').forEach((x) => x.classList.remove('tut-live'));
  const vw = window.innerWidth || 390, vh = window.innerHeight || 844;
  const s = _tutSteps()[state.tourStep];
  // Free practice and the last step: no box and no dim at all (V134.1 4A).
  const el = _tut.free ? null : _tutTarget(s);
  // The control isn't there for the moment (a sheet has shut, and the log's pause isn't over): all
  // dim, and the card stays where it is. The whole screen used to light up and go dim again.
  if (!el && !_tut.free && s && s.target && _tut.spot) {
    if (!follow) _tutHole(null, snap);
    return;
  }
  if (!el) {
    _tutDimOff();
    if (card && !_tut.free && !follow) _tutCardAt(card, _tutBeside(root, card.offsetWidth || 0, vw) || { end: 'bottom', side: '' }, snap);
    return;
  }
  ring.classList.toggle('tut-ring-do', !!s.go);
  el.classList.add('tut-live');
  const c = card ? { w: card.offsetWidth || 0, h: card.offsetHeight || 0 } : { w: 0, h: 0 };
  const ins = follow ? null : _tutInsets(card);
  const beside = follow ? null : _tutBeside(root, c.w, vw);
  if (s.cert) {
    if (follow) return;
    // The whole sheet is lit and there is no blue line: it is all there is to look at.
    const side = !beside && (vw - 560) / 2 >= c.w + TUT_GAP * 3;
    const pick = beside || (side ? { end: 'bottom', side: 'r' } : { end: 'top', side: '' });
    if (card) _tutCardAt(card, pick, snap);
    _tutCertSize(el, pick.end === 'top' ? ins.top + c.h + TUT_GAP : TUT_GAP * 2, vh);
    const q = el.getBoundingClientRect();
    _tutHole({ x: Math.round(q.left), y: Math.round(q.top), w: Math.round(q.width), h: Math.round(vh - q.top) + TUT_PAD, r: 18 }, snap, false);
    return;
  }
  // A sheet slides up as it opens: measured now, its controls are still below the screen (found
  // in the browser check). All dim until it has arrived.
  const sheet = el.closest('.fail-sheet, .bulk-sheet');   // V135: + the New preset sheet
  // V210: a business page's sheet or side panel is longer than the screen: the part it is in is
  // rolled, not the page, and the card goes by the control, not the sheet.
  const moving = (sheet && typeof sheet.getAnimations === 'function')
    ? sheet.getAnimations().filter((a) => a.playState === 'running') : [];
  const rise = moving.length && _tut.biz ? _tutToRise(sheet) : 0;
  const over = _tut.biz ? _tutRoll(el, sheet, !follow, rise) : false;
  if (moving.length) {
    if (follow) return;
    // V210.1: straight to the end it will be at. It went to the top, then down to the bottom as the sheet stopped.
    const to = over && !beside ? el.getBoundingClientRect() : null;
    if (card) _tutCardAt(card, beside || (to && _tutOverSpot(to.top - rise, to.bottom - rise, c, vw, vh, ins)) || (vw >= TUT_WIDE_W && _tut.spot) || { end: 'top', side: '' }, snap);
    _tutHole(null, snap);
    const at = state.tourStep, mine = _tut;
    Promise.all(moving.map((a) => a.finished.catch(() => null)))
      .then(() => { if (_tut === mine && state.tourOpen && state.tourStep === at) tutPlace(false); });
    return;
  }
  const holeOf = (b) => ({ x: Math.round(b.left - TUT_PAD), y: Math.round(b.top - TUT_PAD), w: Math.round(b.width + TUT_PAD * 2), h: Math.round(b.height + TUT_PAD * 2), r: 14 });
  let r = el.getBoundingClientRect();
  if (follow) { _tutHole(holeOf(r), true, true); return; }
  // A control in a bottom sheet (the fail sheet, the preset sheet): the card goes to the top —
  // the sheet can't scroll from under it.
  let pick;
  if (beside) {
    pick = beside;
    // Only a control that is off the screen moves the page: to the middle, or its top in view.
    if (!sheet && !over && (r.top < TUT_GAP * 5 || r.bottom > vh - TUT_GAP * 2)) pick.dy = Math.round(Math.min((r.top + r.bottom - vh) / 2, r.top - TUT_GAP * 6));
  } else if (over) {
    pick = _tutOverSpot(r.top, r.bottom, c, vw, vh, ins);
  } else if (sheet) {
    const q = sheet.getBoundingClientRect();
    pick = vw >= TUT_WIDE_W ? tutCardSpot(q, c, vw, vh, _tut.spot, ins) : { end: 'top', side: '' };
    if (pick.dy) pick = { end: 'top', side: '' };
    pick.dy = 0;
  } else pick = tutCardSpot(r, c, vw, vh, _tut.spot, ins);
  if (pick.dy) {
    // Never further than the page goes; where that leaves it under the card, the card moves.
    const sc = document.scrollingElement || document.documentElement;
    const most = Math.max(0, (sc.scrollHeight || 0) - vh), y = window.scrollY || 0;
    // At the foot of the page there is nothing left to scroll: room is made, out of sight below.
    if (sc.scrollHeight && !beside && root && pick.dy > most - y && r.bottom - (most - y) > vh - c.h - ins.bottom) {
      // (Twice, because a page shorter than the screen takes some of it up.)
      let room = pick.dy - (most - y);
      root.style.paddingBottom = Math.ceil(room) + 'px';
      const short = pick.dy - (sc.scrollHeight - vh - y);
      if (short > 0) { room += short; root.style.paddingBottom = Math.ceil(room) + 'px'; }
    } else if (sc.scrollHeight) pick.dy = Math.max(-y, Math.min(most - y, pick.dy));
    const top = r.top - pick.dy, bottom = r.bottom - pick.dy;
    if (!beside && bottom > vh - c.h - ins.bottom && top >= c.h + ins.top + TUT_GAP) pick.end = 'top';
  }
  if (card) _tutCardAt(card, pick, snap);
  if (pick.dy) {
    // The same screen: closed, the page glides, and it opens where the control comes to rest.
    if (!snap && !fresh && !_tutReducedMotion()) { _tutHole(null); _tutGlide(pick.dy); return; }
    _tutScrollBy(pick.dy);
    r = el.getBoundingClientRect();
  }
  _tutHole(holeOf(r), snap, true);
}

// How far. Pure, for the harness: the middle of what shows (t to foot), unless the card, at either end of
// the screen, would then cover it: the middle of the bigger space the card leaves.
function tutRollBy(top, bottom, t, foot, cardH, vh) {
  const h = bottom - top, edge = cardH + TUT_GAP * 2 + TUT_PAD, mid = (t + foot) / 2, clear = (a) => a - h / 2 >= edge || a + h / 2 <= vh - edge;
  const above = [t, Math.min(foot, vh - edge)], below = [Math.max(t, edge), foot];
  const best = above[1] - above[0] > below[1] - below[0] ? above : below, at = clear(mid) ? mid : (best[0] + best[1]) / 2;
  return h > foot - t - TUT_GAP * 2 ? top - t - TUT_GAP : (top + bottom) / 2 - at;
}
// V210: roll what the control is inside (a sheet's middle, a panel beside the list) so that it is in the
// middle of it. Answers whether that is something over the page, which the page's own scroll won't move.
// (`up`: how far a sheet still has to rise, so it is rolled for where it will stop.)
function _tutRoll(el, sheet, move, up) {
  if (el.closest('.office-bar')) return true;   // the menu along the bottom doesn't move with the page either
  // (Beside a list the sheet's middle isn't a scroller: the panel is, and the sheet's buttons stay at its foot.)
  const box = el.closest(el.closest('.office-dock') ? '.oj-side' : '.sheet-scroll, .oj-side, .ret-site'), pin = box && box.querySelector('.sheet-pin');
  if (box && move && !(pin && pin.contains(el)) && box.scrollHeight > box.clientHeight + 1) {
    const y = up || 0, b = box.getBoundingClientRect(), r = el.getBoundingClientRect(), t = Math.max(b.top - y, 0), foot = Math.min(b.bottom - y, window.innerHeight || 844) - (pin ? pin.offsetHeight : 0);
    box.scrollTop += tutRollBy(r.top - y, r.bottom - y, t, foot, (document.getElementById('tut-card') || {}).offsetHeight || 0, window.innerHeight || 844);
  }
  if (sheet) return true;
  try { return !!box && getComputedStyle(box).position === 'fixed'; } catch (e) { return false; }
}

// V209: the page moved by the tutorial. _tutScrolling is up until its scroll events have been
// heard (they come a frame later), so they aren't taken for the reader's own.
function _tutQuiet(ms) { _tutScrolling++; setTimeout(() => { _tutScrolling = Math.max(0, _tutScrolling - 1); }, ms); }
function _tutScrollBy(dy) { _tutQuiet(80); window.scrollBy(0, dy); }
function _tutScrollTop() { _tutQuiet(80); try { window.scrollTo(0, 0); } catch (e) {} }
function _tutEase(p) {
  if (p <= 0 || p >= 1) return p <= 0 ? 0 : 1;
  const [x1, y1, x2, y2] = TUT_EASE;
  const at = (a, b, k) => 3 * a * k * (1 - k) * (1 - k) + 3 * b * k * k * (1 - k) + k * k * k;
  let lo = 0, hi = 1, k = p;
  for (let i = 0; i < 18; i++) { k = (lo + hi) / 2; if (at(x1, x2, k) < p) lo = k; else hi = k; }
  return at(y1, y2, k);
}
// After a glide: the hole opens round the control, nothing else moves.
function tutOpenHere() {
  const el = _tutTarget(_tutSteps()[state.tourStep]);
  if (!el) return;
  const b = el.getBoundingClientRect();
  _tutHole({ x: Math.round(b.left - TUT_PAD), y: Math.round(b.top - TUT_PAD), w: Math.round(b.width + TUT_PAD * 2), h: Math.round(b.height + TUT_PAD * 2), r: 14 }, false, true);
}
function _tutGlide(dy) {
  const from = window.scrollY || 0, step = state.tourStep, mine = _tut;
  if (typeof requestAnimationFrame !== 'function') { _tutScrollBy(dy); return; }
  _tutScrolling++;
  let t0 = null;
  const end = () => {
    setTimeout(() => {
      _tutScrolling = Math.max(0, _tutScrolling - 1);
      if (_tut === mine && state.tourOpen && state.tourStep === step) tutOpenHere();
    }, 40);
  };
  const go = (t) => {
    if (_tut !== mine || !state.tourOpen || state.tourStep !== step) { end(); return; }
    if (t0 === null) t0 = t;
    const p = Math.min(1, (t - t0) / TUT_GLIDE_MS);
    window.scrollTo(0, from + dy * _tutEase(p));
    if (p < 1) requestAnimationFrame(go); else end();
  };
  requestAnimationFrame(go);
}

// The card goes to a spot. The same spot: it doesn't stir (its height may change; the edge it
// stands on doesn't). Another: it is simply there, and fades in WHOLE, words and all.
function _tutCardAt(card, spot, snap) {
  const was = _tut.spot;
  _tut.spot = Object.assign({}, spot, { dy: 0 });
  card.classList.toggle('tut-card-side', spot.end === 'side');
  card.style.left = spot.end === 'side' ? spot.left + 'px' : '';
  card.classList.toggle('tut-card-top', spot.end === 'top');
  card.classList.toggle('tut-card-bottom', spot.end === 'bottom');
  card.classList.toggle('tut-card-l', spot.side === 'l');
  card.classList.toggle('tut-card-r', spot.side === 'r');
  const moved = !was || was.end !== spot.end || (was.side || '') !== (spot.side || '');
  if (moved && (!snap || !was)) { _tut.cardIn = state.tourStep; _tutFadeIn(card, 'none', 'none', TUT_FADE_MS); }
}

// One element fades (and slides) in. The skill's iOS rule for a node just
// put on the page: inline styles, a forced reflow, then the change on the next
// frame (setTimeout when there is no frame to wait for) — @keyframes on a fresh
// fixed node can silently not run. Reduced motion: nothing moves.
function _tutFadeIn(el, from, to, ms, low) {   // low: how see-through it starts
  if (!el || _tutReducedMotion()) return;
  el.style.transition = 'none';
  el.style.opacity = String(low || 0);
  el.style.transform = from;
  void el.offsetHeight;   // the start is drawn before the change
  const go = () => {
    el.style.transition = 'opacity ' + ms + 'ms ease, transform ' + ms + 'ms cubic-bezier(0.22, 1, 0.36, 1)';
    el.style.opacity = '1';
    el.style.transform = to;
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); else setTimeout(go, 16);
}

// After every tutorial render: pass a `when` step that has nothing to show;
// start a new screen at the top (as the real app does); put the sample
// certificate's pages back (render replaced the box they sat in); wire the
// hold on the item buttons; place the ring; hand VoiceOver the card's words.
function tutAfterRender() {
  if (!state.tourOpen || !_tut) return;
  const s = _tutSteps()[state.tourStep];
  if (!_tut.free && s && s.when && !_tutTarget(s)) { state.tourStep += 1; render(); return; }
  const screen = _tut.st.view;
  const newScreen = !!(_tut.screen && _tut.screen !== screen);
  if (newScreen) {
    const root = document.getElementById('tut-practice');
    if (root && root.style) root.style.paddingBottom = '';
    _tutScrollTop();
  }
  _tut.screen = screen;
  _tutMark();   // V209: where Back comes to
  const box = document.getElementById('tut-cert-box');
  if (box && _tut.certNodes && _tut.certNodes.parentNode !== box) {
    box.innerHTML = '';
    box.appendChild(_tut.certNodes);
    if (!_tut.certShown) { _tut.certShown = true; _tutFadeIn(_tut.certNodes, 'none', 'none', TUT_FADE_MS); }
  }
  const grid = document.getElementById('quick-grid');
  if (grid && typeof attachHoldGesture === 'function' && (_tut.free || (s && s.hold)) && !grid._tutHeld) {
    grid._tutHeld = true;   // V209: the same buttons may stay on the page for the next step
    try { attachHoldGesture(grid, QUICK_PICK_LONGPRESS_MS, _tutHold); } catch (e) {}
  }
  const first = !document.getElementById('tut-ring');
  try { tutPlace(first, false, newScreen); } catch (e) { console.error('Tutorial box not placed (non-fatal).', e); }
  // A new step's words come up where they are, never from nothing, and not on top of the card's
  // own coming in. A log's pause repaints the same step: nothing changes for that.
  if (!_tut.free && _tut.shownStep !== state.tourStep) {
    if (_tut.shownStep != null && _tut.cardIn !== state.tourStep) {
      const card = document.getElementById('tut-card');
      _tutFadeIn(card && card.querySelector('.tut-text'), 'none', 'none', TUT_TEXT_MS, 0.35);
    }
    _tut.shownStep = state.tourStep;
  }
  // The card's words, once per step (a log's pause repaints the same step).
  const said = _tut.free ? 'free' : state.tourStep;
  if (_tut.said !== said) {
    _tut.said = said;
    const h = document.getElementById('screen-title');
    if (h && typeof h.focus === 'function') { try { h.focus({ preventScroll: true }); } catch (e) {} }
  }
}
