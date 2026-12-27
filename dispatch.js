/*!
 * PATGo PWA
 * v28 (June 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== PATGo PWA — v25 — Delegated dispatch (E3) ==============
//
// WHY THIS EXISTS
// Pre-v25, bindEvents() re-attached ~160 per-element handlers on EVERY render
// (getElementById(...).onclick = ...). That repeats work that scales with screen
// complexity, and it's the part of the codebase most prone to a quiet "this
// button stopped working" bug (miss one rebind and a control goes dead).
//
// E3 replaces the CLICK half of that with delegation: ONE click listener on #app,
// attached ONCE at boot. Every clickable control carries a `data-action` label
// (and optional `data-arg`); the listener walks up from whatever was tapped to
// the nearest [data-action], looks the name up in ACTIONS, and runs it. Buttons
// can't lose their wiring on render because there's nothing to re-wire.
//
// SCOPE (v25, decided Q2=A): CLICK actions only. The stateful field handlers
// (oninput / onchange / onblur / onfocus on live text inputs, checkboxes, radios)
// stay as direct bindings in bindEvents() for now — collapsing those is a clean
// follow-on. So bindEvents() doesn't disappear in v25; it SHRINKS as each screen's
// click handlers migrate here.
//
// MIGRATION (Q1=A): screen by screen, infrastructure added ALONGSIDE the old
// bindings so the app is fully working at every step. As a screen's clicks move
// here, their lines leave bindEvents(). Order: (1) Sessions list ← this step,
// then Entry, Overview+selection, Edit-session, Settings, modals/sheets.
//
// HOW AN ACTION IS WRITTEN
//   markup:  <button data-action="open-session" data-arg="s_123">…</button>
//   here:    'open-session': (arg, el, e) => requestOpenSession(arg)
// `arg` is the data-arg string (or ''); `el` is the [data-action] element; `e` is
// the raw event (use e.stopPropagation() where a parent also has an action).

// The action registry. Filled in screen-by-screen across the v25 migration.
const ACTIONS = {};

// Register a batch of actions. Later registrations override earlier ones for the
// same key (we never rely on that, but it keeps registration order-independent).
function registerActions(map) {
  Object.keys(map).forEach(k => { ACTIONS[k] = map[k]; });
}

// The single delegated click handler. Attached once to #app by initDelegation().
function handleDelegatedClick(e) {
  // Find the nearest ancestor (including the target) that carries data-action.
  // v25 hotfix: start from e.target, but it can be a TEXT NODE (a tap landing on
  // the button's label text). Text nodes have no .dataset and, in some engines,
  // no .parentElement — only .parentNode. Walk via parentNode and skip any node
  // that isn't an element (nodeType 1) so the search reaches the real button.
  let el = e.target;
  while (el && el !== document.body) {
    if (el.nodeType === 1 && el.dataset && el.dataset.action) break;
    el = el.parentNode;
  }
  if (!el || el.nodeType !== 1 || !el.dataset || !el.dataset.action) return;
  const name = el.dataset.action;
  const fn = ACTIONS[name];
  if (!fn) return;            // unknown action → ignore (old direct binding, if any, still ran)
  const arg = el.dataset.arg !== undefined ? el.dataset.arg : '';
  // v69 (D4): the post-boot half of the v16.1 safety net.
  //
  // v16.1 wraps the FIRST render only. Every render after that happens inside an
  // action called from here, and this call used to be bare — so a throw in a view
  // renderer escaped to the browser with nothing to catch it.
  //
  // What that actually looked like, which is milder than it sounds and is why it
  // went unreported: render() builds the entire HTML string and assigns
  // #app.innerHTML in ONE statement at the end, so a throw while building leaves
  // the previous screen intact. The tap simply did nothing.
  //
  // The real damage is the mismatch. The action has usually already written
  // state.view before calling render(), so state now says 'overview' while the
  // screen still shows the entry form — and the NEXT tap runs overview actions
  // against entry-screen markup. Recovering to the Sessions list is the same
  // move v16.1 makes: a known-good screen that always renders, so state and
  // screen agree again.
  // v81.2 (decision 2D): reading the cloud is driven by what the engineer does.
  // Captured BEFORE the action so only a real screen change counts — tapping a
  // quick-pick button or a toggle is not navigation, and should not read.
  const viewBefore = state.view;
  // V123: remember the tapped control, so the redraw its action causes can put
  // VoiceOver back on it (feedback.js). Before the action — it may destroy it.
  if (typeof focusNoteTap === 'function') { try { focusNoteTap(el); } catch (e4) {} }
  try {
    fn(arg, el, e);
    if (state.view !== viewBefore && typeof syncNoteNav === 'function') {
      try { syncNoteNav(); } catch (e3) { console.error('syncNoteNav failed (non-fatal).', e3); }
    }
  } catch (err) {
    // V87 (4A): storage refused a write that isn't behind one of the guarded
    // savers (there are ~40 direct writes across the app). Before V87 this fell
    // through to the recovery below: the engineer was dropped on the Jobs list
    // with "Something went wrong" while the unsaved item sat in memory — and was
    // lost on reopen. The screen is fine here; only the disk is not. So: keep the
    // screen, and show the "not saved" sheet instead.
    if (typeof _isQuotaError === 'function' && _isQuotaError(err) && typeof _noteSaveFailure === 'function') {
      _noteSaveFailure(err);
      return;
    }
    console.error('Action "' + name + '" threw; recovering to the Sessions list.', err);
    // V222 (R125 5A): caught here, so the window never hears of it: kept for Report a problem.
    if (typeof recordBugError === 'function') recordBugError('tap', name + ': ' + ((err && err.message) || err), bugErrorWhere(err), 0);
    try {
      state.multiPickSheetOpen = false;
      state.failModalOpen = false;
      state.view = 'sessions';
      render();
      if (typeof showToast === 'function') showToast('Something went wrong — back to your jobs');
    } catch (e2) {
      console.error('Recovery render also failed.', e2);
    }
  }
}

// ---------------------------------------------------------------------------
// v28 (E3-tail): the INPUT and CHANGE half of delegation.
//
// v25 delegated CLICK. v28 finishes the job by delegating the stateful field
// handlers too — the oninput / onchange writes that used to be re-attached on
// every render by bindEvents(). Same idea, two more listeners on #app:
//   • `input`  events → INPUT_ACTIONS, routed by data-input-action
//   • `change` events → CHANGE_ACTIONS, routed by data-change-action
// Both bubble, so one listener each on #app catches every field, and (like the
// click system) controls can't lose their wiring on render.
//
// Handlers receive (value, el, e): `value` is el.value for text/select, or
// el.checked for checkboxes — resolved here so handlers don't each repeat it.
//
// NOT migrated (deliberately, Q2=A): the four focus-sensitive fields
// (f-location, f-type, nf-client, nf-site). Their oninput/onfocus/onblur use
// focus-clears-field, casing-on-blur, SQP-row rebuild, and the
// onmousedown→preventDefault suggestion-tap trick — timing that focus/blur
// delegation would put at risk. Those stay as direct binds in bindFocusFields()
// (events.js). Pure value-writes and side-effecting toggles/selects live here.

const INPUT_ACTIONS = {};
const CHANGE_ACTIONS = {};

function registerInputActions(map) {
  Object.keys(map).forEach(k => { INPUT_ACTIONS[k] = map[k]; });
}
function registerChangeActions(map) {
  Object.keys(map).forEach(k => { CHANGE_ACTIONS[k] = map[k]; });
}

// Resolve the value a handler cares about: checkbox/radio → checked, else value.
function _fieldValue(el) {
  if (el.type === 'checkbox' || el.type === 'radio') return el.checked;
  return el.value;
}

function handleDelegatedInput(e) {
  const el = e.target;
  if (typeof certPanelTyped === 'function') certPanelTyped();   // V204: the Preview beside the certificate settings
  if (!el || el.nodeType !== 1 || !el.dataset || !el.dataset.inputAction) return;
  const fn = INPUT_ACTIONS[el.dataset.inputAction];
  if (!fn) return;
  fn(_fieldValue(el), el, e);
}

function handleDelegatedChange(e) {
  const el = e.target;
  if (!el || el.nodeType !== 1 || !el.dataset || !el.dataset.changeAction) return;
  const fn = CHANGE_ACTIONS[el.dataset.changeAction];
  if (!fn) return;
  if (typeof focusNoteTap === 'function') { try { focusNoteTap(el); } catch (e4) {} }   // V123: a switch or a list
  fn(_fieldValue(el), el, e);
}

// V139: a <form> never navigates. The cloud sign-in boxes sit in real forms so the
// iPhone treats them as a sign-in (offers to save / fill from Passwords) and its
// Go key works: implicit submission clicks the form's submit button, whose
// data-action runs through handleDelegatedClick like any tap. The submit that
// follows that click is cancelled here — left alone it would reload the app.
function handleDelegatedSubmit(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
}

let _delegationInited = false;
function initDelegation() {
  if (_delegationInited) return;       // idempotent — attach exactly once
  const app = document.getElementById('app');
  if (!app) return;
  app.addEventListener('click', handleDelegatedClick);
  app.addEventListener('input', handleDelegatedInput);    // v28 (E3-tail)
  app.addEventListener('change', handleDelegatedChange);  // v28 (E3-tail)
  app.addEventListener('submit', handleDelegatedSubmit);  // V139
  _delegationInited = true;
}

// ---------------------------------------------------------------------------
// STEP 1 — Sessions list (the Sessions screen + its list area)
// Migrated from bindEvents() and bindSessionsListAreaEvents(). These are all
// pure click actions; the sort/status/lock <select> onchange handlers stay in
// bindSessionsListAreaEvents() (they're change events, out of v25 scope).
// ---------------------------------------------------------------------------
registerActions({
  // Sessions screen header / new-session form (click parts only).
  'open-settings': () => { state.settingsCategory = null; state.settingsSearchQuery = ''; setView('settings'); },
  'new-session': () => {
    // V168: someone in two or more businesses can start one while any of theirs is open (5A).
    if (typeof planGate === 'function' && !planGate({ businessId: typeof businessForInitial === 'function' ? businessForInitial() : '' })) return;   // V127: before the form, not after it
    state.newForm.show = true;
    state.newFormError = '';
    if (!state.newForm.engineer && state.engineer) state.newForm.engineer = state.engineer;
    state.nfSuggestions = []; state.showNfSuggestions = false; state.nfActiveField = null;
    render();
  },

  // Import flow buttons.
  'import-session': () => { const inp = document.getElementById('import-session-file'); if (inp) inp.click(); },

  // Sessions list area — row open / per-card export / per-card delete.
  // v61: cross-session asset history. The sheet is read-only, so open/close can
  // render() freely — there is no focused field to tear down (contrast the v60.1
  // bug sheet rule, which exists because that sheet contains a textarea).
  'asset-history-open':  (arg) => openAssetHistory(arg),
  'asset-history-close': () => closeAssetHistory(),
  'asset-history-row':   (arg) => openAssetHistoryRow(arg),

  // v62: photo evidence. The two *-pick actions just click the hidden file
  // input (same pattern as report-logo-pick); the file itself arrives through
  // the change registry below.
  'fail-photo-pick':    () => { const inp = document.getElementById('fail-photo-file'); if (inp) inp.click(); },
  'fail-photo-remove':  (arg) => removePendingPhoto(parseInt(arg, 10)),
  'photo-strip-open':   (arg) => openPhotoStrip(arg),
  // V99: map pins (session.js). The 📍 button and the offer both name an item of
  // the job on screen; everything else works on the open sheet's own ids.
  'map-pin-open':   (arg) => { const s = activeSession(); if (s) openMapPinSheet(s.id, arg); },
  'map-pin-offer':  (arg) => { const s = activeSession(); if (s) openMapPinSheet(s.id, arg); },
  'map-pin-cancel': () => closeMapPinSheet(),
  'map-pin-save':   () => saveMapPinSheet(),
  'map-pin-remove': () => removeMapPinFromSheet(),
  'map-pin-w3w':    () => mapPinOpenW3w(),
  'map-pin-w3w-web': () => mapPinOpenW3wWeb(),   // V99.1: only offered when the app didn't open
  'map-pin-paste':  () => mapPinPaste(),
  'photo-strip-close':  () => closePhotoStrip(),
  'photo-strip-add':    () => { const inp = document.getElementById('photo-strip-file'); if (inp) inp.click(); },
  'photo-delete':       (arg) => deletePhotoFromStrip(arg),
  'photo-download':     (arg) => downloadStripPhotos([arg]),     // v89 (2A)
  'photo-download-all': () => downloadStripPhotosAll(),
  'photo-export':       () => downloadPhotoBundle(),
  // V90 (R18): the photo manager (logic in settings-actions.js).
  'pm-open':            () => { mgrNoteReturn(); photoMgrOpen(); },   // V96: Back returns where you came from
  'pm-back':            () => mgrGoBack(),
  'pm-select-toggle':   () => photoMgrToggleSelecting(),
  'pm-tile':            (arg) => photoMgrTile(arg),
  'pm-select-job':      (arg) => photoMgrSelectJob(arg),
  'pm-more':            () => photoMgrShowMore(),
  'pm-look':            () => photoMgrLook(),
  'pm-preview-close':   () => photoMgrPreviewClose(),
  'pm-remove':          (arg) => photoMgrRemove(arg),
  'pm-download':        (arg) => photoMgrDownload(arg),
  'pm-delete':          (arg) => photoMgrDelete(arg),
  // V91 (Stage 4): Jobs on this phone and the tidy-up offer (settings-actions.js).
  'jm-open':            () => { mgrNoteReturn(); jobMgrOpen(); },
  'jm-back':            () => mgrGoBack(),
  'jm-select-toggle':   () => jobMgrToggleSelecting(),
  'jm-tap':             (arg) => jobMgrTap(arg),
  'jm-filter':          (arg) => jobMgrSetFilter(arg),         // V91 (a row of choices since V223)
  'jm-remove':          () => jobMgrRemoveSelected(),
  'jm-cloud-link':      () => jobMgrCloudLink(),              // V93 (7A)
  // V93 (Stage 5 part 2): the Jobs screen's tabs and the cloud tab.
  'jobs-tab':           (arg) => jobsTabSet(arg),
  'cloud-mark':         () => { if (typeof cloudMarkOpen === 'function') cloudMarkOpen(); },   // V211
  'search-cloud':       () => searchCloudFromPhone(),            // V175 (R86 5A): the phone search, carried to the Cloud tab
  'cloud-refresh':      () => cloudJobsLoad(true),
  'cloud-tap':          (arg) => cloudJobsTap(arg),
  'cloud-select-toggle': () => cloudJobsToggleSelecting(),
  'cloud-bring':        () => cloudJobsBringSelected(),
  'cloud-delete':       () => cloudJobsDeleteSelected(),        // V107 (Stage 5 pt 3)
  'cloud-person':       (arg) => cloudPersonSet(arg),            // V164 (1A): a business's person chips
  'cloud-filter':       () => openCloudFilterSheet(),            // V199 (2A)
  'cloud-fails':        () => cloudFailsToggle(),                // V164 (3A): Fails only
  'cloud-lockf':        (arg) => cloudLockFilter(arg),           // V171 (6B 8C): Needs certificate / Not locked yet
  // V108 (Stage 5 pt 3, second half): Settings → Data → Cloud Storage.
  'cs-open':            (arg) => cloudStoreOpen(arg),   // V166: a business's id from the Cloud tab's line
  'cs-look':            (arg) => cloudStoreLook(arg),   // V166 (3A): a business's biggest job, look-only
  'corrections-open':   () => openCorrectionsSheet(),   // V167 (5A): the job's trail, read-only
  'cs-back':            () => cloudStoreBack(),
  'bin-open':           () => binOpen(),                        // V172 (12): Recently Deleted
  'bin-back':           () => binBack(),
  'bin-refresh':        () => binLoad(),
  'bin-restore':        (arg) => binRestore(arg),               // V172 (10A)
  'bin-forget':         (arg) => binForgetAsk(arg),             // V172 (11A)
  // V184: the Certificates page (certs.js; drawn only by it)
  'certs-open':         () => certsOpen(),
  'certs-back':         () => certsBack(),
  'certs-settings':     () => certsSettingsOpen(),   // V205
  'certs-refresh':      () => certsLoad(true),
  'certs-filter':       () => certsFilterOpen(),               // V223
  'certs-only':         (arg) => certsOnly(arg),               // V223: a filter's tag taken off
  'certs-tap':          (arg) => certsTap(arg),
  'certs-more':         () => certsMore(),
  // V185: giving out jobs (assign.js; drawn only by it)
  'assign-open':        () => assignOpen(),
  'assign-back':        () => assignBack(),
  'assign-refresh':     () => assignListRead(),
  'assign-edit':        (arg) => assignEdit(arg),
  'assign-filter':      (arg) => assignFilter(arg),   // V194
  'assign-look':        (arg) => assignLook(arg),
  'also-open':          (arg) => { if (typeof alsoOpen === 'function') alsoOpen(arg); },   // V187
  'assign-job':         (arg) => assignJobLook(arg),   // V185.2
  'cs-refresh':         () => cloudStoreLoad(),
  'cs-select-toggle':   () => cloudStoreToggleSelecting(),
  'cs-tap':             (arg) => cloudStoreTap(arg),
  'cs-delete':          () => cloudStoreDeleteSelected(),
  'cs-photos':          () => { if (state.cloudStore) { state.cloudStore.selecting = false; state.cloudStore.selected = {}; } mgrNoteReturn(); photoMgrOpen(); },
  'tidy-jobs':          () => tidyJobsRemove(),
  'tidy-photos':        () => tidyPhotosRemove(),
  'tidy-review':        () => tidyOfferReview(),
  'tidy-dismiss':       () => tidyOfferDismiss(),
  'photo-age-save':     () => savePhotoAge(),
  'photo-import':       () => { const inp = document.getElementById('photo-import-file'); if (inp) inp.click(); },
  'photo-wipe':         () => {
    const n = photoStatsSync().count;
    // v88 (decision 5A). Signed in, this frees space on the phone and nothing
    // else: only photos already in the cloud go, and the cloud keeps them.
    if (typeof syncActive === 'function' && syncActive()
        && typeof syncPhotosUploadedIds === 'function' && typeof photosClearUploaded === 'function') {
      const safe = syncPhotosUploadedIds();
      const up = Object.keys(state.photoMeta || {}).filter((id) => safe.has(id)).length;
      const notYet = Math.max(0, n - up);
      if (!up) {
        showToast('None of your photos have reached the cloud yet, so nothing was cleared');
        return;
      }
      openConfirmSheet({
        title: 'Clear photos from this device?',
        message:
          `This removes the ${up} photo${up === 1 ? '' : 's'} already in your cloud copy from this device, to free up space. ` +
          `The cloud keeps them. ` +
          (notYet ? `${notYet} photo${notYet === 1 ? ' hasn\u2019t' : 's haven\u2019t'} reached the cloud yet and ${notYet === 1 ? 'is' : 'are'} kept. ` : '') +
          `Your jobs, items and results are not affected.`,
        confirmLabel: 'Clear',
        onConfirm: () => {
          photosClearUploaded((id) => safe.has(id)).then((r) => {
            render();
            showToast(`Cleared ${r.removed} photo${r.removed === 1 ? '' : 's'} from this device`);
          });
        }
      });
      return;
    }
    openConfirmSheet({
      title: 'Delete all photos?',
      message:
        `This permanently deletes all ${n} photo${n === 1 ? '' : 's'} from this device. ` +
        `Your jobs, items and results are not affected. ` +
        `If you haven't exported them, they can't be recovered.`,
      confirmLabel: 'Delete all',
      onConfirm: () => {
        photosDeleteAll().then((removed) => {
          render();
          showToast(`Deleted ${removed} photo${removed === 1 ? '' : 's'}`);
        });
      }
    });
  },

  'open-session': (arg, el) => {
    if (el.dataset.openAt !== undefined && el.dataset.openAt !== '') {
      requestOpenSession(arg, { cursor: parseInt(el.dataset.openAt, 10) });
    } else {
      requestOpenSession(arg);
    }
  },
  'export-session': (arg, el, e) => {
    e.stopPropagation();
    const s = state.sessions.find(x => x.id === arg);
    if (s) shareOrDownloadCSV(s);
  },
  'copy-session': (arg, el, e) => {   // v37.1
    e.stopPropagation();
    const s = state.sessions.find(x => x.id === arg);
    if (s) copyCSV(s);
  },
  'delete-session': (arg, el, e) => {
    e.stopPropagation();
    deleteSessionAsk(arg);   // V91 (6A): signed in, remove from phone or delete everywhere (two steps)
  },
  'clear-session-filters': () => {
    state.sessionFilter = 'all';
    state.lockFilter = 'all';
    state.bizFilter = 'all';   // V197
    save();
    refreshSessionsListAreaOnly();
  },
  // V131 (2A): the "N jobs not yet exported" line shows those jobs (it bulk-
  // exported CSVs until V130 — retired with bulkExportUnexported).
  'review-unexported': () => { reviewUnexported(); save(); render(); }
});

// ---------------------------------------------------------------------------
// STEP 2 — Entry screen (nav, log buttons, quick-pick, notes toggle, the fail
// sheet, the Multi Pick sheet, and the New Session form's Cancel/Start). All
// click actions. The form's text-field oninput/focus/blur handlers stay in
// bindEvents() (change/input — out of v25 scope).
// ---------------------------------------------------------------------------
registerActions({
  // Top-nav
  'go-sessions': () => setView('sessions'),
  'go-overview': () => setView('overview'),

  // New Session form (click parts). Start reads the field values at click time,
  // exactly as the old #nf-submit handler did.
  'nf-cancel': () => {
    state.newForm = { name: '', site: '', engineer: state.engineer, prefix: '', startNo: '1', show: false, clientId: '', siteId: '' };
    state.newFormError = '';
    state.nfSuggestions = []; state.showNfSuggestions = false; state.nfActiveField = null;
    render();
  },
  'nf-submit': () => {
    const $ = id => document.getElementById(id);
    state.newForm.clientId = $('nf-client') ? $('nf-client').value : '';
    state.newForm.site = $('nf-site') ? $('nf-site').value : '';
    state.newForm.engineer = $('nf-engineer').value;
    state.newForm.name = $('nf-name').value;
    state.newForm.prefix = $('nf-prefix').value;
    state.newForm.startNo = $('nf-start').value;
    createSession();
  },

  // V197 (5A): New job's For.
  'nf-business': (arg) => { if (typeof businessForTap === 'function') businessForTap(arg); },

  // Quick-pick item-type buttons. data-arg carries the type.
  'quick-pick': (arg, el) => {
    if (typeof qpTileClear === 'function') qpTileClear();   // V94: a type replaces a tile
    state.form.itemType = arg;
    const inp = document.getElementById('f-type');
    if (inp) inp.value = arg;
    // V123 (4A): aria-pressed follows the colour, so VoiceOver says "selected".
    document.querySelectorAll('.quick-btn').forEach(x => { x.classList.toggle('active', x === el); x.setAttribute('aria-pressed', x === el ? 'true' : 'false'); });
    state.showSuggestions = false;
    renderSuggestionsOnly();
  },

  // Notes toggle
  'show-notes': () => { state.form.showNotes = true; state.form.noteOpen = true; render(); document.getElementById('f-notes')?.focus(); },

  // Log actions
  'log-pass': () => passClicked(),
  'log-fail': () => failClicked(),
  'copy-last': () => copyLastResult(),
  // V94: Multi Pick tile in the Quick Pick grid (12A) and Undo (8, 14A).
  'qp-tile': (arg) => qpTileSelect(parseInt(arg, 10)),
  'undo-last': () => undoAsk(),
  'cursor-prev': () => moveCursor(-1),
  'cursor-next': () => moveCursor(1),
  'skip-new': () => skipToNew(),
  'delete-current-item': () => openConfirmSheet({
    title: 'Delete item?',
    message: 'Are you sure you want to delete this item? This cannot be undone.',
    confirmLabel: 'Delete',
    onConfirm: () => deleteItem(state.cursor)
  }),

  // Lock banner shortcut
  'unlock-session': () => unlockActiveSession(),

  // Fail sheet
  'fail-reason': (arg) => pickFailReason(arg),
  // v75: focusInSheet, not a bare focus() — this field lives in the fail sheet.
  // (The 'show-notes' handler above is deliberately NOT converted: f-notes is on
  // the entry screen, not inside a sheet, so it has no fixed overlay to drag.)
  'fail-other': () => { state.failModalStage = 'other'; render(); focusInSheet(document.getElementById('fail-other-input')); },
  'fail-other-back': () => { state.failModalStage = 'reasons'; state.failOtherText = ''; render(); },
  'fail-other-save': () => { const reason = state.failOtherText.trim(); pickFailReason(reason || null); },
  'fail-cancel': () => cancelFailModal(),

  // v53: Test Readings sheet (opened from passClicked / pickFailReason when the
  // feature is on). Class selector, commit, and cancel.
  'readings-set-class': (arg) => setReadingsClass(arg),
  'readings-toggle-polarity': () => toggleReadingsPolarity(),
  'readings-commit': () => commitReadingsSheet(),
  'readings-cancel': () => cancelReadingsSheet(),
  // V104 (S10): the confirm step for a reading outside its usual limit.
  'readings-pass-anyway': () => commitReadingsSheet(true),
  'readings-change-to-fail': () => readingsChangeToFail(),
  'readings-confirm-back': () => readingsConfirmBack(),

  // Multi Pick sheet
  'multipick-open': () => { const sess = activeSession(); if (sess && sess.locked) return; state.multiPickSheetOpen = true; render(); },
  'multipick-fire': (arg) => multiPickFire(parseInt(arg, 10)),
  'multipick-close': () => { state.multiPickSheetOpen = false; render(); },

  // v47: quick-pick preset switcher sheet (opened by long-press on the grid;
  // the open is in events.js via openPresetSheet, not a click action).
  'preset-sheet-close': () => closePresetSheet(),
  // v57: the list scrolls now, so a drag that scrolls it can still end in a click
  // on a row. If the gesture drifted (sheetDragMoved, events.js) it was a scroll,
  // not a tap — ignore it rather than silently switching the preset. A real tap
  // never drifts, so this is invisible in normal use.
  'preset-sheet-pick': (arg) => { if (sheetDragMoved) return; switchPresetFromSheet(arg); },
  // Shortcut to the Settings preset page. Close the sheet, then navigate to the
  // Quick Pick Items settings page (which hosts the preset dropdown/editor).
  // v77: leave a return marker first. Without it, Back on that page fell through
  // to the ordinary Settings hierarchy and climbed to the hub or the category —
  // a place the user had never been, since they arrived from the entry screen by
  // a shortcut. Same mechanism as the report-preview deep link in
  // 'back-to-settings' below. ⚠ Order matters: setView() clears this marker for
  // any target that is not settingsItems, so it must be set BEFORE the call, and
  // the call must be to settingsItems.
  'preset-sheet-edit': () => {
    const org = jobPresets(activeSession()).org;   // V177: the business's are edited on its own page
    state.presetSheetOpen = false;
    if (org) { kitOpen(org); return; }
    state.presetEditReturnView = 'entry';
    setView('settingsItems');
  },

  // v77: "Log again ×N" sheet (opened by holding Copy-last; the gesture lives in
  // events.js, not here — a hold is not a click).
  'repeat-close': () => { state.repeatSheetOpen = false; render(); },
  'repeat-fire': (arg) => repeatLastResult(parseInt(arg, 10)),
  // The custom box is read from the DOM, not from state: this sheet holds an
  // input, so it must not re-render while open (MAP rule 3) and therefore has no
  // oninput mirroring its value anywhere. An empty or junk box is a no-op rather
  // than an error — the four preset buttons are right there.
  'repeat-fire-custom': () => {
    const el = document.getElementById('repeat-custom');
    const n = el ? parseInt(el.value, 10) : NaN;
    if (!isFinite(n) || n < 1) { showToast(`Enter a number between 1 and ${REPEAT_MAX_N}`); return; }
    repeatLastResult(n);
  }
});

// ---------------------------------------------------------------------------
// STEP 3 — Overview screen: header, selection mode, the bulk-edit menu and its
// four sub-dialogs (location / type / notes / delete), and the overview body
// rows (jump / delete-item / row-toggle / checkbox). All clicks. The dialogs'
// text inputs + the notes-mode radios stay as direct binds (input/change).
//
// Note on row resolution: the 🗑 delete cell and the checkbox both sit INSIDE
// the row's [data-action="row-toggle"]. Nearest-ancestor resolution means a tap
// on 🗑 fires delete-item (not row-toggle), so the old stopPropagation is no
// longer needed. The checkbox's own state change is handled by its direct
// onchange (out of scope); but a CLICK on it would bubble to row-toggle and
// double-toggle — so row-toggle ignores clicks whose original target is an INPUT,
// exactly as the old handler did.
// ---------------------------------------------------------------------------
registerActions({
  // Header. #back-btn is shared with the Settings hub — disambiguate by view,
  // exactly as the old handler did.
  'overview-back': () => {
    if (state.view === 'overview') setView('entry');
    else if (state.view === 'settings') setView('sessions');
  },
  'export-current': () => { const s = activeSession(); if (s) shareOrDownloadCSV(s); },
  'copy-current': () => { const s = activeSession(); if (s) copyCSV(s); },   // v37.1
  'edit-session': () => {
    startEditSession();
    // V150: a waiting move's line is re-read (business.js, optional).
    if (typeof businessJobSettingsOpened === 'function') businessJobSettingsOpened();
  },
  'enter-selection': () => enterSelectionMode(),
  'cancel-selection': () => { exitSelectionMode(); render(); },
  'select-all-visible': () => selectAllVisible(),
  'clear-selection': () => clearSelection(),

  // Bulk-edit menu
  'bulk-menu-open': () => openBulkEditMenu(),
  'bulk-menu-close': () => closeBulkEditMenu(),
  'bulk-edit-mode': (arg) => {
    if (arg === 'delete') {
      state.bulkEdit.menuOpen = false;
      applyBulkDelete();
    } else {
      openBulkEditDialog(arg);
    }
  },

  // Bulk Location / Type / Notes dialogs (click parts)
  'bulk-cancel': () => cancelBulkEditDialog(),
  'bulk-location-apply': () => applyBulkLocation(),
  'bulk-type-apply': () => applyBulkType(),
  'bulk-type-quick': (arg) => {
    state.bulkEdit.typeValue = arg;
    const inp = document.getElementById('bulk-type-input');
    if (inp) inp.value = arg;
  },
  'bulk-notes-apply': () => applyBulkNotes(),

  // V147: Renumber (session.js; the sheet in render-review.js). Two ways in —
  // Edit selected → Renumber… and "Renumber from here" on the entry screen.
  'renumber-selected': () => openRenumberSelected(),
  'renumber-from': () => openRenumberFrom(),
  'renumber-close': () => closeRenumber(),
  'renumber-check': () => renumberCheck(),
  'renumber-back': () => renumberBack(),
  'renumber-apply': () => applyRenumber(),

  // V101 (Stage 9, split): Move to a new job (session.js).
  'move-job-open': () => openMoveJob(),
  'move-job-close': () => closeMoveJob(),
  'move-job-continue': () => moveJobContinue(),
  'move-job-back': () => moveJobBack(),
  'move-job-go': () => moveItemsToNewJob(),
  'move-open-new': (arg) => openMovedJob(arg),

  // V103 (Stage 9B): Move to another job — an existing one (session.js).
  'move-to-open': () => openMoveTo(),
  'move-to-close': () => closeMoveTo(),
  'move-to-pick': (arg) => pickMoveTo(arg),
  'move-to-all': (arg) => setMoveToAll(arg),
  'move-to-continue': () => moveToContinue(),
  'move-to-back': () => moveToBack(),
  'move-to-go': () => moveItemsToExistingJob(),

  // V102 (Stage 9, duplicate): Session settings → Duplicate this job (session.js).
  'dup-job-open': () => openDupJob(),
  'dup-job-close': () => closeDupJob(),
  'dup-job-continue': () => dupJobContinue(),
  'dup-job-back': () => dupJobBack(),
  'dup-job-go': () => { duplicateJob(false); },
  'dup-job-without': () => { duplicateJob(true); },

  // Overview body rows
  'jump-to-item': (arg) => jumpTo(parseInt(arg, 10)),
  'delete-item': (arg) => openConfirmSheet({
    title: 'Delete item?',
    message: 'Are you sure you want to delete this item? This cannot be undone.',
    confirmLabel: 'Delete',
    onConfirm: () => deleteItem(parseInt(arg, 10))
  }),
  'row-toggle': (arg, el, e) => {
    if (e.target && e.target.tagName === 'INPUT') return;   // checkbox handles itself
    toggleSelected(parseInt(arg, 10));
    refreshOverviewSelection();
  }
});

// ---------------------------------------------------------------------------
// STEP 4 — Edit-session screen. Cancel (×2) and Save. Save reads the form field
// values at click time, exactly as the old #ef-save handler did. The ef-* field
// oninput/onchange handlers stay in bindEvents().
// ---------------------------------------------------------------------------
registerActions({
  'edit-cancel': () => setView('overview'),
  // V112 (2A): the header arrow asks first if the draft changed. The Cancel
  // button beside Save stays a plain discard — it says what it does.
  'edit-back': () => unsavedLeave(() => setView('overview')),
  'edit-save': () => {
    captureEditSessionForm();   // V112: shared with the Back guard (session.js)
    saveSessionEdits();
  }
});

// ---------------------------------------------------------------------------
// STEP 5+6 — Settings pages, cross-cutting modals/banners, and the Clients &
// Sites page. All remaining CLICK handlers. Stateful inputs/toggles/selects
// (oninput/onchange) and the focus-sensitive suggestion dropdowns
// (data-suggest / data-loc-suggest / data-nf-*-suggest, which rely on
// onmousedown→preventDefault to beat input blur) stay as direct binds.
// ---------------------------------------------------------------------------
registerActions({
  // Update banner (present on any view)
  'update-refresh': () => applyUpdate(),
  // V151 (2A): the Update PATGo line's button (sync.js).
  'version-update': () => { if (typeof syncVersionUpdate === 'function') syncVersionUpdate(); },
  'update-dismiss': () => dismissUpdateBanner(),

  // Settings hub + sub-page nav. data-page carries the target view.
  'settings-page': (arg) => setView(arg),
  // v32: open a category sub-list from the hub.
  // v85: opening any group clears a stale "That code isn't right." from the
  // Cloud access-code box, so it never greets a later visit.
  'settings-category': (arg) => settingsOpenCategory(arg),   // V96: one-page groups open the page
  // v32: back from a setting page returns to its category (if opened from one),
  // back from a category returns to the hub. setView is also used directly when
  // jumping to a page from a flat search result (settingsCategory stays null →
  // back goes to the hub, which is correct: there's no category context).
  // V112 (1A 2A): Back asks first when the page holds unsaved changes. The
  // navigation itself moved to settingsBackNav() (settings-actions.js) so the
  // Save handlers can land in the same place (3A).
  'back-to-settings': () => unsavedLeave(settingsBackNav),

  // v30: Reports hub nav + actions. open-reports is defence-checked against the
  // master switch (the button is already hidden when off, this is a backstop).
  'certs-make': () => { state.reportsBack = 'certs-open'; setView('reports'); },   // V211: the Jobs screen's certificates button, for whoever has this page
  'open-reports': () => { if (state.reportSettings.enabled) setView('reports'); else setView('settings'); },
  'settings-report-save': () => saveReportSettingsForm(),
  'report-logo-pick': () => { const inp = document.getElementById('report-logo-file'); if (inp) inp.click(); },
  'report-logo-remove': () => {
    // v42: preserve the wizard's company-name field across this re-render when
    // logo removal happens during first-run onboarding.
    if (!state.onboardedV33Seen && typeof captureWizardStep === 'function') captureWizardStep();
    state.reportSettings.logo = '';
    state.reportSettingsError = '';
    saveReportSettings();
    render();
  },
  'produce-report': (arg) => { produceReport(arg).catch(() => {}); },
  // V222 (finish.js): finishing a job, its certificate asked about, a card's icons on the Business tab.
  'finish-job': (arg) => finishOpen(arg),
  'finish-need': (arg) => { const s = state.sessions.find(x => x.id === arg); if (s) jobNeedSet(arg, !certNeedFinder()(s).need); },
  'card-cert': (arg) => cardCertAsk(arg),
  'cloud-card': (arg) => { const i = String(arg).indexOf('|'); cloudCardGo(String(arg).slice(0, i), String(arg).slice(i + 1)); },
  'cloud-card-ask': (arg) => cloudCardAsk(arg),
  'notices-more': () => { state.noticesOpen = !state.noticesOpen; render(); },
  'jobs-filter': () => { state.jobsFilterOpen = true; refreshSessionsListAreaOnly(); },
  'jobs-filter-close': () => { state.jobsFilterOpen = false; refreshSessionsListAreaOnly(); },

  // v56: Retest reminders nav + chase-list actions. open-retest-reminders is
  // defence-checked against the master switch (entry points are already hidden
  // when off). The action sheet sets/clears a transient session id and re-renders.
  'open-retest-reminders': () => { if (!retestsByJob()) { if (typeof retestsOpen === 'function' && retestsMay()) retestsOpen('phone'); return; }   // V191
    if (state.retestRemindersEnabled) setView('retestReminders'); else setView('settings'); },
  'retest-action-open': (arg) => { state.retestActionSessionId = arg; render(); },
  'retest-action-close': () => { state.retestActionSessionId = null; render(); },
  'retest-mark-booked': (arg) => { retestSetContact(arg, 'booked'); state.retestActionSessionId = null; render(); },
  'retest-mark-declined': (arg) => { retestSetContact(arg, 'declined'); state.retestActionSessionId = null; render(); },
  'retest-untrack': (arg) => { retestUnflag(arg); state.retestActionSessionId = null; render(); },

  // v36: report templates (apply/rename/delete/save-new). v40: rename and
  // save-new use the in-app name sheet (openNameSheet); delete uses the confirm
  // sheet — native prompt()/confirm() are unreliable in iOS PWAs.
  'report-template-apply': (arg) => applyReportTemplate(arg),
  'report-template-rename': (arg) => {
    const tpl = (state.reportTemplates || []).find(t => t.id === arg);
    if (!tpl) return;
    openNameSheet({
      title: 'Rename template',
      blurb: 'Give this report template a name.',
      value: tpl.name,
      confirmLabel: 'Rename',
      onConfirm: (name) => {
        const clash = (state.reportTemplates || []).find(
          t => t.id !== arg && t.name.toLowerCase() === name.toLowerCase()
        );
        if (clash) {
          openConfirmSheet({
            title: 'Name already used',
            message: `Another template is already called "${clash.name}". Use this name anyway? Both will share the name.`,
            confirmLabel: 'Use it',
            danger: false,
            onConfirm: () => renameReportTemplate(arg, name)
          });
          return;
        }
        renameReportTemplate(arg, name);
      }
    });
  },
  'report-template-delete': (arg) => {
    const tpl = (state.reportTemplates || []).find(t => t.id === arg);
    if (!tpl) return;
    openConfirmSheet({
      title: 'Delete template?',
      message: `Delete the "${tpl.name}" template? This can't be undone.`,
      confirmLabel: 'Delete',
      onConfirm: () => deleteReportTemplate(arg)
    });
  },
  'report-template-save-new': () => {
    openNameSheet({
      title: 'Save as template',
      blurb: 'Save your current report settings as a named template you can re-apply later.',
      placeholder: 'e.g. Standard certificate',
      confirmLabel: 'Save',
      onConfirm: (name) => {
        const clash = (state.reportTemplates || []).find(
          t => t.name.toLowerCase() === name.toLowerCase()
        );
        if (clash) {
          openConfirmSheet({
            title: 'Overwrite template?',
            message: `A template called "${clash.name}" already exists. Overwrite it with your current report settings?`,
            confirmLabel: 'Overwrite',
            onConfirm: () => saveCurrentAsTemplate(name)
          });
          return;
        }
        saveCurrentAsTemplate(name);
      }
    });
  },

  // v35: report colour theme (preset). Sets both header + accent, persists, and
  // re-renders so the swatches + colour inputs reflect the choice. Captures text
  // inputs first so an unsaved company name/title survives the re-render.
  'report-theme': (arg) => {
    const theme = REPORT_COLOR_THEMES.find(t => t.id === arg);
    if (!theme) return;
    captureReportTextInputs();
    state.reportSettings.headerColor = theme.header;
    state.reportSettings.accentColor = theme.accent;
    saveReportSettings();
    render();
  },

  // V204: the look, and the Preview (certlook.js, optional)
  'cert-look': (arg) => { if (typeof certLookPick === 'function') certLookPick(arg); },
  'cert-preview': () => { if (typeof certPreviewOpen === 'function') certPreviewOpen(); },

  // v34: report signature (draw or upload) + position + remove + pad controls.
  'signature-upload': () => { const inp = document.getElementById('report-signature-file'); if (inp) inp.click(); },
  'signature-remove': () => removeReportSignature(),
  'signature-position': (arg) => setSignaturePosition(arg),
  'signature-draw': () => openSignaturePad(),
  // V182: the person's own signature (sign.js), on Engineer & Tester.
  'sign-draw': () => { if (typeof signPadOpen === 'function') signPadOpen(); },
  'sign-upload': () => { const inp = document.getElementById('my-signature-file'); if (inp) inp.click(); },
  'sign-remove': () => { if (typeof signRemove === 'function') signRemove(); },
  'signature-pad-cancel': () => closeSignaturePad(),
  'signature-pad-clear': () => clearSignaturePad(),
  'signature-pad-save': () => saveDrawnSignature(),

  // v31: PDF filename token chip — inserts {site}/{client}/{date}/{engineer}.
  'report-filename-token': (arg) => insertReportFilenameToken(arg),

  // v31: Export/Import Setup (on the Backup page).
  'setup-share': () => startShareSetup(),
  'setup-include-toggle-open': () => toggleSetupIncludeOpen(),
  'setup-import': () => { const f = document.getElementById('setup-import-file'); if (f) f.click(); },

  // Sub-page Save / Reset buttons
  'settings-user-save': () => saveUserSettings(),

  // v66: test instruments. All CRUD lives in instruments.js; these are pure
  // routing. `instrument-clear-date` is the ONLY one that does not re-render —
  // it is a targeted DOM write, because re-rendering the editor would throw away
  // every other unsaved field on the screen (the v60.1 rule).
  'instrument-add': () => addInstrument(),
  'instrument-open': (arg) => openInstrumentEditor(arg),
  'instrument-editor-close': () => closeInstrumentEditor(),
  'instrument-save': () => saveInstrumentFromEditor(),
  'instrument-delete': (arg) => deleteInstrument(arg),
  'instrument-make-active': (arg) => setActiveInstrument(arg),
  'instrument-clear-date': (arg) => clearInstrumentDateField(arg),
  'settings-items-save': () => saveItemTypesSettings(),
  'settings-fails-save': () => saveFailReasonsSettings(),
  'settings-descriptions-save': () => saveDescriptionsSettings(),
  'desc-edit': (arg) => descEditOpen(arg),                               // V95
  'desc-text-mode': () => { state.descTextMode = true; render(); },      // V95
  'desc-list-mode': () => { state.descTextMode = false; render(); },     // V95
  'settings-multipick-save': () => saveMultiPickSettings(),
  'mp-edit': (arg) => multiPickEditOpen(arg),   // V224
  'mp-remove': () => multiPickRemoveAsk(),
  'settings-items-reset': () => resetItemsToDefaults(),
  'settings-fails-reset': () => resetFailReasonsToDefaults(),
  'settings-descriptions-reset': () => resetDescriptionsToDefaults(),
  'settings-csv-save': () => saveCsvColumnsSettings(),
  'settings-csv-reset': () => resetCsvColumnsSettings(),

  // Smart Quick Pick buttons (confirm before acting)
  'sqp-rebuild': () => openConfirmSheet({
    title: 'Rebuild history?',
    message: 'Rebuild Smart Quick Pick history from all your current jobs? This replaces the learned history with a fresh scan of your data.',
    confirmLabel: 'Rebuild',
    danger: false,
    onConfirm: () => rebuildSqpHistory()
  }),
  'sqp-clear': () => openConfirmSheet({
    title: 'Clear history?',
    message: 'Clear all Smart Quick Pick history? The buttons go back to their normal order until it learns again. Re-enabling the feature rebuilds the history from your data.',
    confirmLabel: 'Clear',
    onConfirm: () => clearSqpHistory()
  }),

  // Preset management
  'preset-new': () => { state.presetDialog = { mode: 'new', name: '', editingId: null }; render(); },
  'preset-rename': () => { const p = activePreset(); if (!p) return; state.presetDialog = { mode: 'rename', name: p.name, editingId: p.id }; render(); },
  'preset-delete': () => {
    const p = activePreset();
    if (!p) return;
    if (state.itemPresets.length <= 1) { showToast('You must keep at least one preset'); return; }
    openConfirmSheet({
      title: 'Delete preset?',
      message: `Delete preset "${p.name}"? The items in this preset will be lost. Other presets are not affected.`,
      confirmLabel: 'Delete',
      onConfirm: () => { deletePreset(p.id); render(); }
    });
  },
  'preset-dialog-cancel': () => { state.presetDialog = { mode: null, name: '', editingId: null }; render(); },
  'preset-dialog-confirm': () => {
    const name = (state.presetDialog.name || '').trim();
    if (!name) { showToast('Name cannot be empty'); return; }
    if (state.presetDialog.mode === 'new') createPreset(name);
    else if (state.presetDialog.mode === 'rename' && state.presetDialog.editingId) renamePreset(state.presetDialog.editingId, name);
    state.presetDialog = { mode: null, name: '', editingId: null };
    render();
  },

  // First-launch migration prompt
  'migration-confirm': () => confirmMigrationPrompt(),

  // Theme (data-set-theme carries the value)
  'set-theme': (arg) => setTheme(arg),
  'set-text-size': (arg) => setTextSize(arg),   // V121
  'biz-colour': (arg) => { if (typeof businessColourPick === 'function') businessColourPick(arg); },   // V197 (4A)
  'tablet-layout': (arg) => setTablet({ lay: arg }),   // V196

  // Backup & Restore + prune + about
  'backup-export': () => downloadBackup(),
  // V125: Export everything (exportall.js, optional — MAP rule 6).
  'export-all': () => { if (typeof exportAllOpen === 'function') exportAllOpen(); },
  // V127: Renew now (plan.js, optional — MAP rule 6).
  'plan-renew': () => { if (typeof planRenew === 'function') planRenew(); },
  'plan-check': () => { if (typeof planCheckNow === 'function') planCheckNow(); },   // V143 (4A)
  // V142: paying (plan.js, optional). Each opens Stripe's window inside the tap.
  'billing-choose':      (arg) => { if (typeof billingCheckout === 'function') billingCheckout(arg === 'month' ? 'month' : 'year'); },   // V224: straight from the price
  // V149 (3A): the Business page (business.js, optional).
  'biz-refresh': () => { if (typeof businessRefresh === 'function') businessRefresh(); },
  'biz-rename': (arg) => { if (typeof businessRename === 'function') businessRename(arg); },
  // V150: Job settings → Business → Change… (business.js, optional).
  'biz-move-open': () => { if (typeof businessMoveOpen === 'function') businessMoveOpen(); },
  'biz-move-close': () => { if (typeof businessMoveClose === 'function') businessMoveClose(); },
  'biz-move-pick': (arg) => { if (typeof businessMovePick === 'function') businessMovePick(arg); },
  'biz-move-back': () => { if (typeof businessMoveBack === 'function') businessMoveBack(); },
  'biz-move-go': () => { if (typeof businessMoveGo === 'function') businessMoveGo(); },
  'biz-move-cancel': (arg) => { if (typeof businessMoveCancel === 'function') businessMoveCancel(arg); },
  // V156: Your devices and Sign it out (business.js, optional).
  'dev-refresh': () => { if (typeof businessDevicesRefresh === 'function') businessDevicesRefresh(); },
  'dev-signout': (arg) => { if (typeof businessDeviceSignOut === 'function') businessDeviceSignOut(arg); },
  // V155: invites, roles, names, main business (business.js, optional).
  'biz-invite': (arg) => { if (typeof businessInviteStart === 'function') businessInviteStart(arg); },
  'biz-invite-share': (arg) => { if (typeof businessInviteShareId === 'function') businessInviteShareId(arg); },
  'biz-invite-cancel': (arg) => { if (typeof businessInviteCancel === 'function') businessInviteCancel(arg); },
  'biz-join': (arg) => { if (typeof businessJoinStart === 'function') businessJoinStart(arg); },
  'biz-decline': (arg) => { if (typeof businessDecline === 'function') businessDecline(arg); },
  // V157 — the Approve / Refuse screen (business.js, optional): asked first, then the cloud decides.
  'biz-approve': (arg) => { if (typeof businessDecideStart === 'function') businessDecideStart(arg, true); },
  'biz-refuse': (arg) => { if (typeof businessDecideStart === 'function') businessDecideStart(arg, false); },
  'biz-del-approve': (arg) => { if (typeof businessDelApprove === 'function') businessDelApprove(arg); },   // V173 (1A 6A)
  'drift-open': (arg) => { if (typeof driftOpen === 'function') driftOpen(arg); },   // V174 (10A)
  'drift-note-dismiss': () => { if (typeof driftNoteDismiss === 'function') driftNoteDismiss(); },   // V174 (6A)
  'biz-del-refuse': (arg) => { if (typeof businessDelRefuse === 'function') businessDelRefuse(arg); },     // V173 (2A)
  'biz-told': () => { if (typeof businessMovesTold === 'function') businessMovesTold(); },
  'biz-seats-seen': () => { if (typeof businessSeatsSeen === 'function') businessSeatsSeen(); },   // V169 (4B)
  'biz-seats-open': (arg) => { if (typeof businessSeatsOpen === 'function') businessSeatsOpen(arg); },   // V224
  'biz-role': (arg) => { if (typeof businessRoleStart === 'function') businessRoleStart(arg); },
  'biz-remove': (arg) => { if (typeof businessRemoveStart === 'function') businessRemoveStart(arg); },   // V163
  'biz-leave': (arg) => { if (typeof businessLeaveStart === 'function') businessLeaveStart(arg); },      // V163
  'biz-left-see': (arg) => { if (typeof businessDepartedSee === 'function') businessDepartedSee(arg); }, // V163
  'biz-myname': (arg) => { if (typeof businessMyNameStart === 'function') businessMyNameStart(arg); },
  'biz-main': (arg) => { if (typeof businessMakeMain === 'function') businessMakeMain(arg); },
  'billing-manage':      () => { if (typeof billingManage === 'function') billingManage(''); },
  'billing-card':        () => { if (typeof billingManage === 'function') billingManage('card'); },
  'billing-switch':      () => { if (typeof billingSwitchStart === 'function') billingSwitchStart(); },   // V169 (3A)
  'billing-cancel-wait': () => { if (typeof billingCancelWait === 'function') billingCancelWait(); },
  // V106: a level on Reset This Phone opens its confirm (reset.js, optional).
  'reset-open': (arg) => { if (typeof resetOpen === 'function') resetOpen(arg); },
  // V105 (S14, 5B): a snapshot's two buttons. Both typeof-guarded — snapshots.js
  // is optional (MAP rule 6).
  'snapshot-restore': (arg) => { if (typeof snapshotRestoreAsk === 'function') snapshotRestoreAsk(arg); },
  'snapshot-save': (arg) => { if (typeof snapshotSaveFile === 'function') snapshotSaveFile(arg); },
  // V87 (4A): the "not saved" sheet. Backing up leaves the sheet up (the item is
  // still not in storage); Clear goes to Phone Storage (V97), where clearing lives.
  'save-fail-backup': () => downloadBackup(),
  'save-fail-clear': () => { state.saveFailureDismissed = true; setView('settingsStorage'); },
  'save-fail-close': () => { state.saveFailureDismissed = true; render(); },
  // V87 (S13): the Jobs-screen storage banner.
  'storage-banner-open': () => setView('settingsStorage'),   // V97
  'storage-banner-dismiss': () => { dismissStorageBanner(); render(); },
  // V152 (audit finding 1): data that couldn't be read, kept safe at start.
  'unreadable-open': () => setView('settingsBackup'),
  'unreadable-dismiss': () => { storeUnreadableSeen(); render(); },
  'unreadable-save': () => { storeUnreadableDownload(storeUnreadableKept()); },
  'unreadable-delete': () => {
    const n = storeUnreadableKept().length;
    if (!n) return;
    openConfirmSheet({
      title: 'Delete the kept copy?',
      message: 'This deletes the data PATGo couldn\u2019t read. It can\u2019t be undone \u2014 save a copy first if you might need it.',
      confirmLabel: 'Delete',
      onConfirm: () => { storeUnreadableDelete(); render(); showToast('Kept copy deleted'); }
    });
  },
  // V100 (6A): the reminder banners. Review filters the Jobs list to what the
  // banner counted; × hides it for the rest of the day.
  'remind-export-review': () => { reviewReminder('exp'); save(); render(); },
  'remind-export-dismiss': () => { quietReminder('exp'); render(); },
  'remind-unlocked-review': () => { reviewReminder('unl'); save(); render(); },
  'remind-unlocked-dismiss': () => { quietReminder('unl'); render(); },
  // V100 (9A, 10A): the 100 moment again, and "PATGo tests itself".
  'about-title-tap': () => aboutTitleTapped(),
  'about-new-tap': () => aboutNewTapped(),   // V219
  'party-close': () => { state.partyOpen = false; render(); },
  'egg-close': () => eggClose(),
  'diagnostics-open': () => { if (typeof diagnosticsOpen === 'function') diagnosticsOpen(); },   // V224 (w2b): hidden on purpose
  'diagnostics-copy': () => { if (typeof diagnosticsCopy === 'function') diagnosticsCopy(); },
  'diagnostics-send': () => { setView('settingsContact'); openBugSheet(); },
  'egg-again': () => eggOpen(),
  // V87 (S12): a tap is a user gesture, which some browsers weigh when deciding.
  'storage-protect': () => { checkStorageProtection(true).catch(() => {}); },
  // v69 (D5): put the pre-repair spellings back. Confirmed first — it rewrites
  // saved data, same as the repair did, and the user is choosing to reintroduce
  // strings the app considers wrong. render() runs inside undoApostropheRepair's
  // caller here rather than in the function itself, keeping storage.js free of
  // UI calls.
  'repair-undo': () => {
    const n = apostropheRepairUndoCount();
    if (!n) return;
    openConfirmSheet({
      title: 'Undo the correction?',
      message: `This puts back the original spelling of ${n} location${n === 1 ? '' : 's'} and item type${n === 1 ? '' : 's'}, including the stray capitals after apostrophes. This cannot be reversed afterwards.`,
      confirmLabel: 'Put them back',
      onConfirm: () => {
        const restored = undoApostropheRepair();
        render();
        showToast(`Restored ${restored} original spelling${restored === 1 ? '' : 's'}`);
      }
    });
  },
  'prune-review': () => pruneOldSessions(),
  'prune-age-save': () => savePruneAge(),
  'backup-import': () => { const f = document.getElementById('backup-import-file'); if (f) f.click(); },
  'about-reload': () => openConfirmSheet({
    title: 'Reload the app?',
    message: 'Your data is safe — only the app itself reloads.',
    confirmLabel: 'Reload',
    danger: false,
    onConfirm: () => window.location.reload()
  }),

  'wizard-next': () => wizardNextStep(),
  'wizard-back': () => wizardBack(),
  'wizard-skip': () => skipOnboarding(),
  'wizard-fresh': () => wizardChoosePath('fresh'),
  'wizard-import': () => { const f = document.getElementById('wizard-import-file'); if (f) f.click(); },
  'wizard-theme': (arg) => wizardPickTheme(arg),
  'wizard-finish': () => wizardFinishFresh(false),
  'wizard-finish-tour': () => wizardFinishFresh(true),
  'restart-onboarding': () => restartOnboarding(),

  // v42: feature walkthrough (full-screen tour). V134: the practice job (tour.js) —
  // Next on a "look" step, Skip on a "do" step, Quit, and a tap inside the
  // practice screen (only the highlighted control counts).
  'tut-next': () => tourNext(),
  'tut-skip': () => tourSkip(),
  'tut-back': () => tourBack(),   // V209 (3A)
  'tut-quit': () => closeTour(),
  'tut-tap': (arg, el, e) => tutTap(arg, el, e),
  'tut-free': () => tutFree(),   // V134.1 (4A): free practice after the last step
  'open-practice': () => openPractice(state.view),
  'open-tutorial': (arg) => openTutorial(arg, state.view),   // V135: a Settings tutorial, by its id
  'tut-next-tutorial': () => tutNextTutorial(),   // V135 (8A): the last step's Next tutorial
  'tut-show-me-how': (arg) => tutShowMeHow(arg),   // V137: a page's own "Show me how ›"

  // v85: the cloud pages are ordinary Settings rows now (Settings → Cloud), so
  // the V43 'open-cloud-page' action is gone. The access-code box's one button:
  'cloud-unlock':     () => { if (typeof cloudUnlock === 'function') cloudUnlock(); },
  // v79: real sign-in (cloud.js). The V43 mock actions are gone — its "Sync now"
  // stamped lastBackupAt, which silently quietened the backup reminder without
  // any backup being made. Every handler here is typeof-guarded: cloud.js is an
  // optional subsystem (MAP rule 6) and a missing one must be a no-op, not a
  // ReferenceError on a tap.
  'cloud-send-code':  () => { if (typeof cloudSendCode === 'function') cloudSendCode(); },
  'cloud-verify-code':() => { if (typeof cloudVerifyCode === 'function') cloudVerifyCode(); },
  'cloud-change-email':() => { if (typeof cloudChangeEmail === 'function') cloudChangeEmail(); },
  // V139: password sign-in, same guarding (MAP rule 6).
  'cloud-password-sign-in': () => { if (typeof cloudPasswordSignIn === 'function') cloudPasswordSignIn(); },
  'cloud-forgot':     () => { if (typeof cloudForgotPassword === 'function') cloudForgotPassword(); },
  'cloud-use-code':   () => { if (typeof cloudUseCode === 'function') cloudUseCode(); },
  'cloud-use-password':() => { if (typeof cloudUsePassword === 'function') cloudUsePassword(); },
  'cloud-password-open':  () => { if (typeof cloudPasswordOpen === 'function') cloudPasswordOpen(); },
  'cloud-password-cancel':() => { if (typeof cloudPasswordCancel === 'function') cloudPasswordCancel(); },
  'cloud-password-save':  () => { if (typeof cloudPasswordSave === 'function') cloudPasswordSave(); },
  'cloud-password-toggle':(arg, el) => { if (typeof cloudPasswordToggle === 'function') cloudPasswordToggle(el); },
  // V140: Google. cloud-google / cloud-google-connect open the Google window
  // inside this tap — it must stay a direct, synchronous call (iOS blocks a
  // window opened after any wait).
  'cloud-google':          () => { if (typeof cloudGoogleSignIn === 'function') cloudGoogleSignIn(); },
  'cloud-google-connect':  () => { if (typeof cloudGoogleConnect === 'function') cloudGoogleConnect(); },
  'cloud-google-cancel':   () => { if (typeof cloudGoogleCancel === 'function') cloudGoogleCancel(); },
  'cloud-google-off':      () => { if (typeof cloudGoogleDisconnectAsk === 'function') cloudGoogleDisconnectAsk(); },
  'cloud-google-keep':     () => { if (typeof cloudGoogleDisconnectKeep === 'function') cloudGoogleDisconnectKeep(); },
  'cloud-google-disconnect':() => { if (typeof cloudGoogleDisconnect === 'function') cloudGoogleDisconnect(); },
  // V144: Create an account (cloud.js), same guarding.
  'cloud-signup-open':  () => { if (typeof cloudSignupOpen === 'function') cloudSignupOpen(); },
  'cloud-signup-close': () => { if (typeof cloudSignupClose === 'function') cloudSignupClose(); },
  'cloud-signup-send':  () => { if (typeof cloudSignupSend === 'function') cloudSignupSend(); },
  // V148 (2A): the launch wall's start buttons and Back (cloud.js), same guarding.
  'wall-create':  () => { if (typeof cloudWallCreate === 'function') cloudWallCreate(); },
  'wall-sign-in': () => { if (typeof cloudWallSignIn === 'function') cloudWallSignIn(); },
  'wall-back':    () => { if (typeof cloudWallBack === 'function') cloudWallBack(); },
  'cloud-check':      () => { if (typeof cloudCheckConnection === 'function') cloudCheckConnection(); },
  // V145 (4A): the button asks — one last sync, then the warning if anything is unsent.
  'cloud-sign-out':   () => { if (typeof cloudSignOutAsk === 'function') cloudSignOutAsk(); else if (typeof cloudSignOut === 'function') cloudSignOut(); },
  // V145 (2A): another account taking this phone over (cloud.js), same guarding.
  'cloud-handover-go':     () => { if (typeof cloudHandoverGo === 'function') cloudHandoverGo(); },
  'cloud-handover-cancel': () => { if (typeof cloudHandoverCancel === 'function') cloudHandoverCancel(); },
  // v80: sync (sync.js), same guarding. "Re-send all" ignores the fingerprints
  // and sends every job again — the fix for a cloud copy that looks wrong.
  'sync-push':        () => { if (typeof syncPush === 'function') syncPush({ manual: true, pull: true }); },
  'sync-resend-ask':  () => { if (typeof syncPush === 'function') openConfirmSheet({ title: 'Send everything again?', message: 'Every job on this device goes to the cloud again. Nothing is lost or doubled. You only need this if something looks missing on another device.',
    confirmLabel: 'Send everything', danger: false, onConfirm: () => ACTIONS['sync-resend-all']() }); },   // V224: asked first
  'sync-resend-all':  () => { if (typeof syncPush === 'function') syncPush({ manual: true, force: true }); },
  // v81: pull. "Check for updates" is the same run as Push now — the button
  // exists because "send" and "check" are different questions to the engineer,
  // not because they are different operations underneath.
  // arg is the job id: which copy of a held job wins (decision 2A).
  'sync-keep-phone':  (arg) => { if (typeof syncHeldResolve === 'function') syncHeldResolve(arg, 'phone'); },
  'sync-held-go':     (arg) => { setView(arg); const el = document.querySelector('.sync-held-row'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' }); },   // V206: the question, not the top of a long page
  'sync-keep-both':   (arg) => { if (typeof syncHeldResolve === 'function') syncHeldResolve(arg, 'both'); },   // V206
  'sync-keep-undo':   (arg) => { if (typeof syncHeldUndoAsk === 'function') syncHeldUndoAsk(arg); },
  'sync-keep-cloud':  (arg) => { if (typeof syncHeldResolve === 'function') syncHeldResolve(arg, 'cloud'); },
  // v82 (decision 6A): fetch the cloud copy of a held job and show what differs.
  'sync-held-diff':   (arg) => { if (typeof syncHeldDiff === 'function') syncHeldDiff(arg); },
  // v81.4: "Update now" on the entry screen's waiting line.
  'sync-apply-waiting': () => { if (typeof syncApplyWaiting === 'function') syncApplyWaiting(); },

  // v43: calibration reminder (Update button on the Sessions-screen cal banner)
  'edit-cal-date': () => {
    state.view = 'settingsUser';
    render();
  },
  'backup-banner-export': () => { downloadBackup(); render(); },
  'backup-banner-later': () => { snoozeBackupReminder(); render(); },
  'backup-banner-dismiss': () => { snoozeBackupReminder(); render(); },

  // Welcome + reopen-warning modals
  // v63: both arguments are now permanent — the fixed flag name and the derived
  // key from config.js. This line no longer changes when a welcome is rolled.
  'welcome-dismiss': () => dismissWelcome('welcomeSeen', WELCOME_KEY),

  // v60: bug report sheet (Settings -> Contact). The three setters re-render
  // (taps, no caret to lose); the two textareas are input actions below.
  'bug-open': () => openBugSheet(),
  'bug-close': () => closeBugSheet(),
  'bug-set-type': (arg) => setBugType(arg),
  'bug-set-severity': (arg) => setBugSeverity(arg),
  'bug-set-repro': (arg) => setBugRepro(arg),
  'bug-send': () => sendBugReport(),
  'bug-copy': () => copyBugReport(),
  'reopen-continue': () => confirmReopenWarning(),
  'reopen-cancel': () => cancelReopenWarning(),
  'reopen-unmark': () => unmarkFromReopenWarning(),   // V131 (6B)
  'reopen-lock': () => lockFromReopenWarning(),     // V146 (2A)

  // Import conflict / summary dialogs
  'import-conflict-cancel': () => cancelImportConflict(),
  'import-conflict-duplicate': () => {
    const pending = state.importDialog.pendingSession;
    const skipped = (state.importDialog.summary && state.importDialog.summary.skipped) || [];
    if (pending) commitImportedSession(pending, 'duplicate', skipped);
  },
  'import-conflict-merge': () => {
    const pending = state.importDialog.pendingSession;
    const skipped = (state.importDialog.summary && state.importDialog.summary.skipped) || [];
    if (pending) commitImportedSession(pending, 'merge', skipped);
  },
  'import-conflict-twice': () => { state.importDialog.addTwice = true; ACTIONS['import-conflict-merge'](); },
  'import-summary-done': () => closeImportSummary(),

  // CSV column reorder (data-arg carries the column id)
  'csv-up': (arg) => moveCsvColumn(arg, -1),
  'csv-down': (arg) => moveCsvColumn(arg, +1),

  // Clients & Sites page
  'client-add': () => {
    state.clientsPage.clientDialog = { mode: 'add', name: '', editingId: null };
    state.clientsPage.siteDialog = { mode: null, name: '', editingId: null, clientId: null };
    render();
  },
  'clients-rebuild': () => openConfirmSheet({
    title: 'Add from jobs?',
    message: 'Scan all your jobs and add any clients and sites that aren\'t already listed? Nothing already here will be changed or removed.',
    confirmLabel: 'Scan & add',
    danger: false,
    onConfirm: () => {
      const added = rebuildClientsFromSessions();
      render();
      showToast(added === 0
        ? 'Nothing new — all already listed'
        : `Added ${added} new ${added === 1 ? 'entry' : 'entries'}`);
    }
  }),
  'client-toggle': (arg) => {
    state.clientsPage.expandedClientId = state.clientsPage.expandedClientId === arg ? null : arg;
    render();
  },
  'client-rename': (arg) => {
    const c = clientById(arg);
    if (!c) return;
    state.clientsPage.clientDialog = { mode: 'rename', name: c.name, editingId: c.id, det: placeDetailsOf(c) };   // V188: + contact
    state.clientsPage.siteDialog = { mode: null, name: '', editingId: null, clientId: null };
    render();
  },
  'client-delete': (arg) => deleteClient(arg),
  'site-add': (arg) => {
    state.clientsPage.siteDialog = { mode: 'add', name: '', editingId: null, clientId: arg, notes: '' };
    state.clientsPage.clientDialog = { mode: null, name: '', editingId: null };
    render();
  },
  'site-rename': (arg) => {
    const s = siteById(arg);
    if (!s) return;
    state.clientsPage.siteDialog = { mode: 'rename', name: s.name, editingId: s.id, clientId: s.clientId, notes: siteNotesOf(s), det: placeDetailsOf(s) };   // V98: Edit = name + notes; V188: + details
    state.clientsPage.clientDialog = { mode: null, name: '', editingId: null };
    render();
  },
  'site-delete': (arg) => deleteSite(arg),
  // v26 (Q3=B): assign/move a site to a client.
  'site-assign': (arg) => openSiteAssignDialog(arg),
  'site-assign-confirm': () => {
    const inp = document.getElementById('assign-dialog-input');
    state.clientsPage.assignDialog.name = inp ? inp.value : '';
    commitSiteAssign();
  },
  'site-assign-merge': () => resolveAssignMerge(),
  'site-assign-keepboth': () => resolveAssignKeepBoth(),
  'site-assign-cancel': () => cancelSiteAssignDialog(),
  'client-dialog-confirm': () => {
    if (state.clientsPage.clientDialog.mode === 'add') addClientFromDialog();
    else renameClientFromDialog();
  },
  'client-dialog-cancel': () => { state.clientsPage.clientDialog = { mode: null, name: '', editingId: null }; render(); },
  'site-dialog-confirm': () => {
    if (state.clientsPage.siteDialog.mode === 'add') addSiteFromDialog();
    else renameSiteFromDialog();
  },
  'site-dialog-cancel': () => { state.clientsPage.siteDialog = { mode: null, name: '', editingId: null, clientId: null }; render(); },

  // V178: a business's shared descriptions, and likely typos (words.js, optional)
  'words-open': (arg) => { if (typeof wordsOpen === 'function') unsavedLeave(() => wordsOpen(arg), () => wordsOpen(arg)); },
  'words-edit': (arg) => { if (typeof wordsEdit === 'function') wordsEdit(arg); },
  'words-add': () => { if (typeof wordsAdd === 'function') wordsAdd(); },
  'words-share': () => { if (typeof wordsShare === 'function') wordsShare(); },
  'words-stop': () => { if (typeof wordsStop === 'function') wordsStop(); },
  'typo-fix': (arg) => { if (typeof typoFix === 'function') typoFix(arg); },
  'typo-ok': (arg) => { if (typeof typoOk === 'function') typoOk(arg); },

  // V177: a business's shared setup (kit.js, optional)
  'kit-open': (arg) => { if (typeof kitOpen === 'function') unsavedLeave(() => kitOpen(arg), () => kitOpen(arg)); },
  'kit-add': (arg) => { if (typeof kitAdd === 'function') kitAdd(arg); },
  'kit-edit': (arg) => { if (typeof kitEdit === 'function') kitEdit(arg); },
  'kit-usual': (arg) => { if (typeof kitUsual === 'function') kitUsual(arg); },
  'kit-remove': (arg) => { if (typeof kitRemove === 'function') kitRemove(arg); },
  'kit-save': () => { if (typeof kitSave === 'function') kitSave(); },
  'kit-theirs': () => { if (typeof kitUseTheirs === 'function') kitUseTheirs(); },
  'kit-cancel': () => { if (typeof kitEditClose === 'function') kitEditClose(); },
  'kit-share': () => { if (typeof kitShareOpen === 'function') kitShareOpen(); },
  'kit-share-go': () => { if (typeof kitShareGo === 'function') kitShareGo(); },
  'kit-share-cancel': () => { if (typeof kitShareClose === 'function') kitShareClose(); },

  // V203: a business's testers (testers.js, optional)
  'testers-open': (arg) => { if (typeof testersOpen === 'function') unsavedLeave(() => testersOpen(arg), () => testersOpen(arg)); },
  'tester-take': (arg) => { if (typeof testersHave === 'function') testersHave(arg, true); },
  'tester-drop': (arg) => { if (typeof testersHave === 'function') testersHave(arg, false); },
  'tester-edit': (arg) => { if (typeof testerEdit === 'function') testerEdit(arg); },
  'tester-add': () => { if (typeof testerEdit === 'function') testerEdit(''); },
  'testers-share': () => { if (typeof testersShare === 'function') testersShare(); },
  // V179: a business's rules (rules.js, optional)
  'rules-open': (arg) => { if (typeof rulesOpen === 'function') unsavedLeave(() => rulesOpen(arg), () => rulesOpen(arg)); },
  'rules-filter': () => { state.showMissingOnly = !state.showMissingOnly; render(); },
  'rules-fail-back': () => { if (typeof rulesFailBack === 'function') rulesFailBack(); },
  'rules-fail-save': () => { if (typeof rulesFailSave === 'function') rulesFailSave(); },
  'readings-without': () => commitReadingsSheet('without'),

  // V176: the shared lists (places.js, optional)
  'places-open': (arg) => { if (typeof placesOpenList === 'function') placesOpenList(arg); },
  'places-add': (arg) => { if (typeof placesAdd === 'function') placesAdd(arg); },
  'places-edit': (arg) => { if (typeof placesEdit === 'function') placesEdit(arg); },
  // V189: Tidy your sites (tidy.js, optional). arg: '' (my own list) or the business.
  'tidy-open': (arg) => { if (typeof tidyOpen === 'function') tidyOpen(arg || ''); },
  'tidy-close': () => { if (typeof tidyClose === 'function') tidyClose(); },
  'tidy-merge': (arg) => { if (typeof tidyMergeStart === 'function') tidyMergeStart(arg); },
  'tidy-apart': (arg) => { if (typeof tidyApart === 'function') tidyApart(arg); },
  'tidy-name': (arg) => { if (typeof tidyPickName === 'function') tidyPickName(arg); },
  'tidy-take': (arg) => { if (typeof tidyPickTake === 'function') tidyPickTake(arg); },
  'tidy-go': () => { if (typeof tidyMergeGo === 'function') tidyMergeGo(); },
  'tidy-back': () => { if (typeof tidyBack === 'function') tidyBack(); },
  // V190: the Retests page (retests.js, optional).
  // V192: the office layout (office.js, optional)
  'office-go': (arg) => { if (typeof officeGo === 'function') officeGo(arg); },
  'office-choose': () => { if (typeof officeChoose === 'function') officeChoose(); },
  'office-pick': (arg) => { if (typeof officeOrgPick === 'function') officeOrgPick(arg); },
  'office-setup': (arg) => { if (typeof officeSetupGo === 'function') officeSetupGo(arg); },
  'office-sort': (arg) => { if (typeof officeSort === 'function') officeSort(arg); },
  'office-filter': (arg) => { if (typeof officeFilter === 'function') officeFilter(arg); },
  'office-mine': () => { if (typeof officeMineToggle === 'function') officeMineToggle(); },
  'office-settings-group': (arg) => settingsWideGroup(arg),   // V195
  'office-settings-page': (arg) => { state.settingsCategory = 'catCloud'; setView(arg); },
  // The Account page says how signing out is going, and what it asks, so it is the one on show.
  'office-sign-out': () => { state.settingsCategory = 'catCloud'; setView('cloudAccount'); ACTIONS['cloud-sign-out'](); },
  'office-dock-close': () => { if (typeof officeDockClose === 'function') officeDockClose(); },   // V194
  'bin-others': () => { if (typeof officeBinToggle === 'function') officeBinToggle(); },   // V194
  'office-look-close': () => { if (typeof officeLookClose === 'function') officeLookClose(); },
  'office-look-bring': () => { if (typeof officeLookBring === 'function') officeLookBring(); },
  // V198: the People page (people.js, optional)
  'tested-open': () => { if (typeof testedOpen === 'function') testedOpen(); },   // V208
  'people-open': (arg) => { if (typeof peopleOpen === 'function') peopleOpen(arg); },
  'people-back': () => { if (typeof peopleBack === 'function') peopleBack(); },
  'people-refresh': () => { if (typeof peopleRefresh === 'function') peopleRefresh(); },
  'people-pick': (arg) => { if (typeof peoplePick === 'function') peoplePick(arg); },
  'people-close': () => { if (typeof peopleClose === 'function') peopleClose(); },
  'people-job': (arg) => { if (typeof peopleJob === 'function') peopleJob(arg); },
  'people-all': (arg) => { if (typeof peopleAll === 'function') peopleAll(arg); },
  'people-plan': (arg) => { if (typeof peoplePlan === 'function') peoplePlan(arg); },
  'people-planned': (arg) => { if (typeof peoplePlanned === 'function') peoplePlanned(arg); },
  // V202: History (history.js, optional)
  'history-open': (arg) => { if (typeof historyOpen === 'function') historyOpen(arg); },
  'history-back': () => { if (typeof historyBack === 'function') historyBack(); },
  'history-refresh': () => { if (typeof historyRead === 'function') historyRead(true); },
  'history-more': () => { if (typeof historyRead === 'function') historyRead(true, true); },
  'history-lines': (arg) => { if (typeof historyLines === 'function') historyLines(arg); },
  'history-job-open': (arg) => { if (typeof historyJobOpen === 'function') historyJobOpen(arg); },
  'history-overview': () => { if (typeof historyOverviewOpen === 'function') historyOverviewOpen(); },
  // V193: the Today page (today.js, optional)
  'today-open': () => { if (typeof todayOpen === 'function') todayOpen(); },
  'today-back': () => { if (typeof todayBack === 'function') todayBack(); },
  'today-refresh': () => { if (typeof todayRefresh === 'function') todayRefresh(); },
  'today-wait': (arg) => { if (typeof todayWait === 'function') todayWait(arg); },
  'today-row': (arg) => { if (typeof todayRow === 'function') todayRow(arg); },
  'today-site': (arg) => { if (typeof todaySite === 'function') todaySite(arg); },
  'today-plan': () => { if (typeof todayPlan === 'function') todayPlan(); },
  'today-new': () => { if (typeof todayNew === 'function') todayNew(); },
  'retests-open': (arg) => { if (typeof retestsOpen === 'function' && retestsMay()) retestsOpen(arg); },
  'retests-told-ok': () => { if (typeof retestsToldOK === 'function') retestsToldOK(); },   // V191
  'retests-off-open': (arg) => { if (typeof retestsOffOpen === 'function') retestsOffOpen(arg); },   // V191
  'retests-off-drop': (arg) => { if (typeof retestsOffDrop === 'function') retestsOffDrop(arg); },   // V191
  'retests-back': () => { if (typeof retestsBack === 'function') retestsBack(); },
  'retests-refresh': () => { if (typeof retestsRefresh === 'function') retestsRefresh(); },
  'retests-filter': (arg) => { if (typeof retestsFilter === 'function') retestsFilter(arg); },
  'retests-filter-open': () => { if (typeof retestsFilterOpen === 'function') retestsFilterOpen(); },   // V223
  'retests-eng-off': () => { if (typeof retestsEng === 'function') retestsEng(''); },   // V223
  'retests-toggle': (arg) => { if (typeof retestsToggle === 'function') retestsToggle(arg); },
  'retests-more': (arg) => { if (typeof retestsMore === 'function') retestsMore(arg); },
  'retests-site': (arg) => { if (typeof retestsSite === 'function') retestsSite(arg); },
  'retests-site-close': () => { if (typeof retestsSiteClose === 'function') retestsSiteClose(); },
  'retests-site-again': () => { if (typeof retestsSiteAgain === 'function') retestsSiteAgain(); },
  'retests-mark': (arg) => { if (typeof retestsMarkOpen === 'function') retestsMarkOpen(arg); },
  'retests-unmark': () => { if (typeof retestsUnmark === 'function') retestsUnmark(); },
  'retests-plan': (arg) => { if (typeof retestsPlan === 'function') retestsPlan(arg); },
  'retests-open-plan': () => { if (typeof retestsOpenPlan === 'function') retestsOpenPlan(); },
  'retests-job': (arg) => { if (typeof retestsJob === 'function') retestsJob(arg); },
  'retests-edit': (arg) => { if (typeof retestsEdit === 'function') retestsEdit(arg); },
  'places-remove': (arg) => { if (typeof placesRemove === 'function') placesRemove(arg); },
  'places-save': () => { if (typeof placesSave === 'function') placesSave(); },
  'places-cancel': () => { if (typeof placesDialogClose === 'function') placesDialogClose(); },
  'places-share': () => { if (typeof placesShareOpen === 'function') placesShareOpen(); },
  'places-share-all': () => { if (typeof placesShareAll === 'function') placesShareAll(); },
  'places-share-go': () => { if (typeof placesShareGo === 'function') placesShareGo(); },
  'places-share-cancel': () => { if (typeof placesShareClose === 'function') placesShareClose(); },

  // V98: the Overview's site-notes sheet. Saved by site id at the moment of
  // saving (a pull may have replaced the list while it was open — V82's rule for
  // every records dialog). The text is the sheet's state, kept by the
  // site-notes-text input action — the same single source the Clients site
  // sheet uses for its name.
  'site-notes-open': () => {
    const site = siteForSession(activeSession());
    if (!site) return;
    state.siteNotesSheet = { siteId: site.id, text: siteNotesOf(site) };
    if (site.shared) state.siteNotesSheet.org = site.shared;   // V176 (5A): the business's note
    render();
  },
  'site-notes-cancel': () => { state.siteNotesSheet = null; render(); },
  'site-notes-save': () => {
    const sh = state.siteNotesSheet;
    if (!sh) return;
    const text = sh.text;
    state.siteNotesSheet = null;
    if (sh.org) {   // V176 (5A)
      const there = typeof placesOf === 'function' && placesOf(sh.org).sites.some(x => x.id === sh.siteId);
      const saved = there && placesSetNotes(sh.org, sh.siteId, text);
      render();
      if (!there) showToast('That site is no longer on the shared list'); else if (saved) showToast('Site notes saved');
      return;
    }
    if (!siteById(sh.siteId)) { render(); showToast('That site is no longer in your list'); return; }
    const changed = setSiteNotes(sh.siteId, text);
    if (changed) save();
    render();
    if (changed) showToast('Site notes saved');
  }
});

// ===========================================================================
// v28 (E3-tail) — INPUT actions (oninput → data-input-action)
// All migrated verbatim from bindEvents(). These are simple value-writes plus a
// handful that refresh a partial area. The four focus-sensitive fields are NOT
// here (see bindFocusFields() in events.js).
// ===========================================================================
registerInputActions({
  // New Session form — plain field writes
  'nf-name': (v) => { state.newForm.name = v; },
  'nf-prefix': (v) => { state.newForm.prefix = v; },
  'nf-start': (v) => { state.newForm.startNo = v; },
  'report-cert-live': () => certNextLive(),   // V207 (l6)

  // Migration prompt (first launch)
  'migration-name': (v) => { state.migrationPrompt.name = v; },

  // Sessions list search — partial refresh so focus is preserved
  'sessions-search': (v) => {
    state.sessionsSearchQuery = v;
    refreshSessionsListAreaOnly();
  },
  // V93: the cloud tab's search — partial refresh so focus is preserved
  'cloud-search': (v) => cloudJobsSearch(v),
  'certs-search': (v) => certsSearch(v),   // V184
  'retests-search': (v) => { if (typeof retestsSearch === 'function') retestsSearch(v); },   // V190

  // v32: Settings hub search — partial refresh so the search box keeps focus
  'settings-search': (v) => {
    if (typeof settingsWideSearch === 'function' && settingsWideSearch(v)) return;   // V195: from a page beside the groups
    state.settingsSearchQuery = v;
    refreshSettingsHubBodyOnly();
  },

  // Entry screen
  'f-asset': (v) => { state.form.assetNo = v; },
  'f-notes': (v) => { state.form.notes = v; },
  'places-search': (v) => { if (typeof placesSearch === 'function') placesSearch(v); },   // V195
  'words-filter': (v) => { if (typeof wordsFilter === 'function') wordsFilter(v); },   // V178
  'desc-filter': (v) => descFilter(v),   // V95: DOM-only, never renders (keyboard stays up)

  // Fail sheet — "other" reason free text
  'fail-other': (v) => { state.failOtherText = v; },

  // v53: Test Readings sheet — measurement fields (stored as-typed; no render on
  // each keystroke so the input keeps focus, same as fail-other).
  'f-reading-earth': (v) => setReadingsField('earth', v),
  'f-reading-insulation': (v) => setReadingsField('insulation', v),
  'f-reading-leakage': (v) => setReadingsField('leakage', v),

  // v60: bug report free text. No render on keystroke (same reason as the
  // readings fields and fail-other -- the textarea would lose the caret).
  // setBugField syncs the Send button's disabled state directly instead.
  'bug-desc': (v) => setBugField('description', v),
  'bug-context': (v) => setBugField('context', v),

  // Overview search — partial refresh
  'overview-search': (v) => {
    state.searchQuery = v;
    refreshOverviewBody();
  },

  // Bulk-edit dialogs
  'bulk-location': (v) => { state.bulkLocationValue = v; },
  'bulk-type': (v) => { state.bulkEdit.typeValue = v; },
  'bulk-notes': (v) => { state.bulkEdit.notesValue = v; },
  'move-job-field': (v, el) => setMoveJobField(el && el.dataset ? el.dataset.arg : '', v),   // V101
  'dup-job-field': (v, el) => setDupJobField(el && el.dataset ? el.dataset.arg : '', v),     // V102
  'move-to-filter': (v) => setMoveToFilter(v),                                              // V103
  'move-to-newno': (v, el) => setMoveToNewNo(el && el.dataset ? el.dataset.arg : '', v),    // V103
  // V147: the Renumber sheet's First new number — kept in state, no render (MAP
  // rule 3); a fresh keystroke clears a refused Check's reason in place.
  'renumber-first': (v) => {
    state.renumber.first = v;
    if (state.renumber.error && typeof _renumberShowError === 'function') _renumberShowError('');
  },

  // Edit-session form
  // V146 (3A): the client box — its site suggestions follow it, in place.
  'ef-client': (v) => {
    state.editForm.client = v;
    const dl = document.getElementById('ef-site-list');
    if (dl && typeof efSiteOptionsHTML === 'function') dl.innerHTML = efSiteOptionsHTML(v);
  },
  'ef-site': (v) => { state.editForm.site = v; },
  'ef-engineer': (v) => { state.editForm.engineer = v; },
  'ef-name': (v) => { state.editForm.name = v; },
  'ef-date': (v) => { state.editForm.date = v; },
  'ef-prefix': (v) => { state.editForm.prefix = v; },
  // v56: per-session retest interval. Instant-apply (not editForm draft); persists
  // via retestSetMonths which clamps 1–120 and ignores partial/invalid input, so
  // mid-typing keystrokes are safe. No re-render — that would lose focus on iOS.
  'ef-retest-months': (v) => {
    const sess = activeSession();
    if (sess) retestSetMonths(sess.id, v);
  },

  // Settings dialogs
  'preset-name': (v) => { state.presetDialog.name = v; },
  'client-name': (v) => { state.clientsPage.clientDialog.name = v; },
  'kit-name': (v) => { if (typeof kitField === 'function') kitField('name', v); },     // V177
  'kit-items': (v) => { if (typeof kitField === 'function') kitField('items', v); },
  'kit-reason': (v, el) => { if (typeof kitReasonField === 'function') kitReasonField(el.dataset.arg, 'r', v); },
  'places-name': (v) => { if (typeof placesField === 'function') placesField('name', v); },     // V176
  'places-notes': (v) => { if (typeof placesField === 'function') placesField('notes', v); },
  'site-name': (v) => { state.clientsPage.siteDialog.name = v; },
  'site-dialog-notes': (v) => { state.clientsPage.siteDialog.notes = v; },   // V98
  'pd-cn': (v) => placeDetailSet('cn', v),   // V188: contact, either list (clients.js)
  'pd-cp': (v) => placeDetailSet('cp', v),
  'pd-ce': (v) => placeDetailSet('ce', v),
  'site-notes-text': (v) => { if (state.siteNotesSheet) state.siteNotesSheet.text = v; },   // V98
  // V99: the map pin box. Typing clears a "that isn't three words" message.
  'map-pin-text': (v) => {
    if (state.mapPinSheet) state.mapPinSheet.text = v;
    const m = document.getElementById('map-pin-error');
    if (m && m.textContent) m.textContent = '';
  }
});

// ===========================================================================
// v28 (E3-tail) — CHANGE actions (onchange → data-change-action)
// Toggles, selects and radios. Several re-render to refresh sub-text or the
// affected area, exactly as the old direct handlers did. Includes the three
// sessions-list <select>s and the overview checkbox that previously lived in
// render-core.js (bindSessionsListAreaEvents / bindOverviewBodyEvents).
// ===========================================================================
registerChangeActions({
  'office-person': (v) => cloudPersonSet(v),   // V192
  'people-scope': (v) => { if (typeof peopleOrgSet === 'function') peopleOrgSet(v); },   // V198
  'history-scope': (v) => { if (typeof historyFilter === 'function') historyFilter('org', v); },   // V202
  'history-who': (v) => { if (typeof historyFilter === 'function') historyFilter('who', v); },
  'history-kind': (v) => { if (typeof historyFilter === 'function') historyFilter('kind', v); },
  'today-scope': (v) => { if (typeof todayOrgSet === 'function') todayOrgSet(v); },   // V193
  'assign-scope': (v) => assignScopeSet(v),   // V185
  'retests-scope': (v) => { if (typeof retestsOrgSet === 'function') retestsOrgSet(v); },   // V190
  'retests-tick': (checked) => { if (typeof retestsTickSet === 'function') retestsTickSet(checked === true); },   // V191 (3A)
  'retests-tick-every': (v) => { if (typeof retestsTickSet === 'function') retestsTickSet(true, v); },   // V191
  'retests-eng': (v) => { if (typeof retestsEng === 'function') retestsEng(v); },   // V190
  'kit-qp': (v) => { if (typeof kitField === 'function') kitField('qp', v); },     // V177
  'kit-reason-tag': (v, el) => { if (typeof kitReasonField === 'function') kitReasonField(el.dataset.arg, 't', v); },
  'kit-share-tick': (checked, el) => { if (typeof kitShareTick === 'function') kitShareTick(el.dataset.arg, checked); },
  'rules-set': (checked, el) => { if (typeof rulesSet === 'function') rulesSet(el.dataset.arg, checked); },   // V179
  'rules-need': (checked, el) => { if (typeof rulesNeed === 'function') rulesNeed(el.dataset.arg, checked); },
  'simple-hide': (checked, el) => { if (typeof simpleHide === 'function') simpleHide(el.dataset.arg, checked); },   // V181
  'rules-earth': (v) => { if (typeof rulesEarth === 'function') rulesEarth(v); },
  'places-scope': (v) => { if (typeof placesOpenList === 'function') placesOpenList(v); },   // V176
  'places-share-tick': (checked, el) => { if (typeof placesShareTick === 'function') placesShareTick(el.dataset.arg, checked); },
  'places-client': (v) => { if (typeof placesField === 'function') placesField('client', v); },
  'pd-r': (checked) => placeDetailSet('r', checked),   // V188: Repeat site and its period
  'pd-e': (v) => placeDetailSet('e', v),
  'pd-x': (v) => placeDetailSet('x', v),   // V200: certificates here
  'pd-x-client': (checked) => placeDetailSet('x', checked ? 'no' : ''),
  'ef-cert': (checked) => { state.editForm.cert = checked === true; },
  'move-job-field': (v, el) => setMoveJobField(el && el.dataset ? el.dataset.arg : '', v),   // V101 (the tester picker)
  'dup-job-field': (v, el) => setDupJobField(el && el.dataset ? el.dataset.arg : '', v),     // V102 (the tester picker)
  'move-to-choice': (v, el) => setMoveToChoice(el && el.dataset ? el.dataset.arg : '', v),   // V103 (a clash card's radios)
  // Sessions list area — sort / status / lock filters (were in render-core.js).
  // Each persists and refreshes just the list area.
  'sessions-sort': (v) => { state.sort = v; save(); refreshSessionsListAreaOnly(); },
  'status-filter': (v) => { state.sessionFilter = v; save(); refreshSessionsListAreaOnly(); },
  'biz-filter': (v) => { state.bizFilter = v; refreshSessionsListAreaOnly(); },   // V197 (7A): not saved
  'lock-filter': (v) => { state.lockFilter = v; save(); refreshSessionsListAreaOnly(); },
  'pm-filter': (v) => photoMgrSetFilter(v),   // V90
  'pm-sort': (v) => photoMgrSetSort(v),

  // Import / backup file pickers (the change fires when a file is chosen)
  'import-file': (v, el) => {
    const file = el.files && el.files[0];
    handleImportFile(file);
    el.value = '';   // reset so re-picking the same file fires again
  },
  'backup-import-file': (v, el) => {
    const file = el.files && el.files[0];
    restoreBackupFromFile(file);
    el.value = '';
  },

  // v31: Export/Import Setup. The include toggles update in-memory (no full
  // re-render needed — the checkbox shows its own state). The import file picker
  // reads a setup bundle and applies config-only sections.
  'setup-include-toggle': (checked, el) => { setSetupInclude(el.dataset.arg, checked); },
  'setup-import-file': (v, el) => {
    const file = el.files && el.files[0];
    importSetupFromFile(file);
    el.value = '';
  },
  // v33: setup import launched from the first-run wizard. Marks onboarding
  // complete then reuses importSetupFromFile (via onboardSetupImport).
  'wizard-import-file': (v, el) => {
    const file = el.files && el.files[0];
    onboardSetupImport(file);
    el.value = '';
  },
  // v42: step-5 example-session opt-in (decision 9A). In-memory only; consumed at
  // finish on the fresh path. No re-render needed (the checkbox holds its own
  // visual state), so just record the value.
  'wizard-seed-demo': (checked) => { wizardToggleDemo(checked); },
  // V112 (4A): the step-4 reports switch. Recorded only — no re-render (the
  // switch shows its own state, and step 4 holds a typed company name).
  'wizard-reports': (checked) => { state.wizardReportsOn = !!checked; },

  // Overview — fails-only toggle + the per-row selection checkbox
  // (checkbox was in render-core.js bindOverviewBodyEvents).
  'fails-only': (checked) => { state.showFailsOnly = checked; refreshOverviewBody(); },
  'row-select': (checked, el) => {
    toggleSelected(parseInt(el.dataset.arg, 10));
    refreshOverviewSelection();
  },

  // Bulk-notes mode radios — update the textarea placeholder live
  'bulk-notes-mode': (v, el) => {
    state.bulkEdit.notesMode = el.value === 'append' ? 'append' : 'replace';
    const ta = document.getElementById('bulk-notes-input');
    if (ta) ta.placeholder = state.bulkEdit.notesMode === 'append'
      ? 'Text to append'
      : 'New notes (leave empty to clear)';
  },

  // V147: the Renumber sheet's Up to list (a position in the job) — no render.
  'renumber-to': (v) => {
    const n = parseInt(v, 10);
    if (Number.isFinite(n)) state.renumber.toIdx = n;
    if (state.renumber.error && typeof _renumberShowError === 'function') _renumberShowError('');
  },

  // Edit-session locked checkbox
  'ef-locked': (checked) => { state.editForm.locked = checked; },

  // v56: per-session retest flag (instant-apply). Flagging captures the interval
  // from the global default; unflagging clears all retest fields. Re-render so the
  // interval input + due date (or the plain toggle) appear/disappear immediately.
  // v66: the per-session instrument stamp. Draft-only — it writes editForm and
  // is committed by saveSessionEdits(), exactly like the other ef-* fields. No
  // render: it is a <select>, so the browser already shows the new choice.
  'ef-instrument': (v) => { state.editForm.instrumentId = String(v || ''); },

  'ef-retest-toggle': (checked) => {
    const sess = activeSession();
    if (!sess) return;
    if (checked) retestFlag(sess.id); else retestUnflag(sess.id);
    render();
  },

  // v56: master switch for the whole retest-reminders feature. Persists instantly.
  // When turning OFF, also reset the Sessions "Retest due" filter back to 'all' so
  // the now-hidden filter can't leave the list stuck showing nothing. Re-render so
  // the banner, filter option, per-session control and help text all update.
  'retest-reminders-toggle': (checked) => {
    state.retestRemindersEnabled = checked;
    if (!checked && state.sessionFilter === 'retestdue') state.sessionFilter = 'all';
    save();
    render();
  },

  // Display settings toggles — each re-renders to refresh its On/Off sub-text
  'haptics': (checked) => { setHaptics(checked); render(); },
  'motion': (checked) => setMotion(checked),   // V220
  'tablet-on': (checked) => setTablet({ on: !!checked }),   // V196
  'tablet-left': (checked) => setTablet({ left: !!checked }),
  'sound': (checked) => { setSound(checked); render(); },
  'undo': (checked) => { setUndo(checked); render(); },   // V94
  'map-pin-enabled': (checked) => { setMapPinEnabled(checked); render(); },   // V99
  // V100: the Reminders page (Phone & Display).
  'remind-export': (v) => { setReminder('exportAfter', v); render(); },
  'remind-unlocked': (v) => { setReminder('unlockedAt', v); render(); },
  'remind-backup': (v) => { setReminder('backupDays', v); render(); },
  'timestamps': (checked) => { setTimestamps(checked); render(); },

  // Multi Pick on the testing screen. V224: saved there and then, as every other switch.
  'multipick-enabled': (checked) => { state.multiPick.enabled = !!checked; save(); render(); },

  // Smart Quick Pick on/off
  'sqp-toggle': (checked) => setSqp(checked),

  // V174 (4A): jobs drift to the cloud — this phone only (drift.js, optional)
  'drift-toggle': (checked) => { if (typeof driftSetOn === 'function') driftSetOn(checked); },

  // v53: Test Readings master toggle. Persists instantly (like sqp-toggle) and
  // re-renders so the on-only help text and the Fails-page tag selectors appear/
  // disappear immediately. Off = the entry screen reverts to the one-tap flow.
  'readings-toggle': (checked) => {
    state.readingsEnabled = !!checked;
    localStorage.setItem(READINGS_KEY, state.readingsEnabled ? '1' : '0');
    // v86: the switch syncs (settings_work) — arm the trigger, as save() would.
    if (typeof syncNoteSave === 'function') { try { syncNoteSave(); } catch (e) { console.error(e); } }
    render();
  },

  // V104 (S10): the readings check switch (default ON) and the earth ceiling.
  // Same instant-persist pattern as readings-toggle; both sync (settings_work).
  // V105 (S14, 7A): the daily-snapshots switch. Not synced — it is about this
  // phone's storage. render() is safe: the Backup page holds no text box.
  'snapshots-toggle': (checked) => {
    if (typeof setSnapshotsEnabled === 'function') setSnapshotsEnabled(checked);
    else { state.snapshotsEnabled = !!checked; localStorage.setItem(SNAPSHOTS_KEY, state.snapshotsEnabled ? '1' : '0'); }
    render();
  },
  'readings-check-toggle': (checked) => {
    state.readingsCheckEnabled = !!checked;
    localStorage.setItem(READINGS_CHECK_KEY, state.readingsCheckEnabled ? '1' : '0');
    if (typeof syncNoteSave === 'function') { try { syncNoteSave(); } catch (e) { console.error(e); } }
    render();
  },
  // A change event (fires on leaving the box), so the render can't drop a
  // keyboard mid-typing. Out of range is refused with a toast and the box put
  // back — never silently swapped for the default.
  'readings-earth-limit': (v, el) => {
    const n = Number(String(v == null ? '' : v).trim());
    // Empty reads as 0, which is below the range, so it is refused too.
    if (!isFinite(n) || n < READING_EARTH_LIMIT_MIN || n > READING_EARTH_LIMIT_MAX) {
      showToast('Enter an earth limit from 0.10 to 0.50 \u03A9');
      if (el) el.value = normaliseEarthLimit(state.readingsEarthLimit).toFixed(2);
      return;
    }
    state.readingsEarthLimit = normaliseEarthLimit(n);
    localStorage.setItem(READINGS_EARTH_LIMIT_KEY, String(state.readingsEarthLimit));
    if (typeof syncNoteSave === 'function') { try { syncNoteSave(); } catch (e) { console.error(e); } }
    render();
  },

  // v65: barcode scanner master toggle. Persists instantly (same pattern as
  // sqp-toggle / readings-toggle) and re-renders so the test box and the
  // troubleshooting notes appear or disappear straight away. Turning it off also
  // drops the "Scan or type" placeholder from the entry screen's asset box.
  'scanner-toggle': (checked) => {
    state.scannerEnabled = !!checked;
    localStorage.setItem(SCANNER_KEY, state.scannerEnabled ? '1' : '0');
    render();
  },

  // v67: scanner paired mode. Persists instantly, same pattern as above, and
  // re-renders so the speed picker and the explanation appear or disappear.
  // Turning it ON is what makes the entry screen focus the asset box by itself,
  // so it also changes a screen the engineer is not currently looking at — the
  // settings copy is explicit about that.
  'scanner-paired-toggle': (checked) => {
    state.scannerPaired = !!checked;
    localStorage.setItem(SCANNER_PAIRED_KEY, state.scannerPaired ? '1' : '0');
    render();
  },

  // v67: burst speed preset. Validated against the whitelist before it is
  // stored — a value outside SCAN_GAP_PRESETS would resolve to an undefined
  // threshold and reject every scan, which is the exact silent failure this
  // release exists to remove. No re-render: the <select> already shows the new
  // value, the threshold is read fresh on the next burst, and re-rendering would
  // only cost the page its scroll position.
  'scan-speed': (value) => {
    if (!Object.prototype.hasOwnProperty.call(SCAN_GAP_PRESETS, value)) return;
    state.scanSpeed = value;
    localStorage.setItem(SCAN_SPEED_KEY, value);
    showToast('Scan speed set to ' + value + ' (' + SCAN_GAP_PRESETS[value] + 'ms)');
  },

  // v53: per-fail-reason tag selector (Quick Pick Fail page, shown only when
  // readings are on). Reads the reason text off the element's data-reason and
  // the chosen tag off its value; writes the map and persists. No re-render — the
  // <select> already shows the new value, and nothing else on the page depends
  // on it until the next fail.
  'fail-reason-tag': (value, el) => {
    const reason = el && el.dataset ? el.dataset.reason : '';
    if (!reason) return;
    if (READING_FAIL_TAGS.indexOf(value) === -1) return;
    if (!state.failReasonTags || typeof state.failReasonTags !== 'object') state.failReasonTags = {};
    state.failReasonTags[reason] = value;
    saveFailReasonTags();
    // v86: tags travel with the fail reasons (settings_fails).
    if (typeof syncNoteSave === 'function') { try { syncNoteSave(); } catch (e) { console.error(e); } }
  },

  // v30: Report Settings toggles. The master switch and logo persist instantly
  // (the master gates other screens; logo is a discrete pick). The rest update
  // in-memory and re-render so dependent UI (retest-months enable, "Passes only"
  // sub-text) reflects immediately; they commit to storage on Save. Re-rendering
  // preserves unsaved text inputs because saveReportSettingsForm reads the DOM —
  // but a toggle re-render would DISCARD unsaved text fields, so for the
  // non-instant toggles we capture the current text inputs into state first.
  'report-enabled': (checked) => {
    captureReportTextInputs();
    // V204 (4A): new to certificates starts on Modern; switched off by somebody on Classic, it is Classic they come back to.
    if (checked) { if (typeof certLookFirst === 'function') certLookFirst(state.reportSettings, state.reportSettings.enabled); }
    else if (!state.reportSettings.style) state.reportSettings.style = 'classic';
    state.reportSettings.enabled = checked;
    saveReportSettings();   // instant — gates Reports button on other screens
    render();
  },
  'report-show-engineer':    (checked) => { captureReportTextInputs(); state.reportSettings.showEngineer = checked; render(); },
  'report-show-instrument':  (checked) => { captureReportTextInputs(); state.reportSettings.showInstrument = checked; render(); },
  'report-show-calibration': (checked) => { captureReportTextInputs(); state.reportSettings.showCalibration = checked; render(); },
  'report-show-fails':       (checked) => { captureReportTextInputs(); state.reportSettings.showFails = checked; render(); },
  'report-show-readings':    (checked) => { captureReportTextInputs(); state.reportSettings.showReadings = checked; render(); },
  'report-declaration':      (checked) => { captureReportTextInputs(); state.reportSettings.declaration = checked; render(); },
  'report-show-appcredit':   (checked) => { captureReportTextInputs(); state.reportSettings.showAppCredit = checked; render(); },
  'report-show-footerlogo':  (checked) => { captureReportTextInputs(); state.reportSettings.showFooterLogo = checked; render(); },
  // v61: testing time on the certificate. Opt-in — defaults off (decision Q11B).
  'report-show-duration':    (checked) => { captureReportTextInputs(); state.reportSettings.showDuration = checked; render(); },
  // v64: photographic evidence appendix. Opt-in — defaults off (decision Q6A),
  // for the same reason as showDuration: it changes a client-facing certificate.
  'report-show-photos':      (checked) => { captureReportTextInputs(); state.reportSettings.showPhotos = checked; render(); },
  // V95 (S7): remedial actions section + its optional action line. Opt-in, off
  // by default — the same posture as photos (a client-facing change).
  'report-show-remedial':    (checked) => { captureReportTextInputs(); state.reportSettings.showRemedial = checked; render(); },
  'report-remedial-action':  (checked) => { captureReportTextInputs(); state.reportSettings.remedialActionOn = checked; render(); },
  'report-retest-enabled':   (checked) => { captureReportTextInputs(); state.reportSettings.retestEnabled = checked; render(); },
  // v36: certificate-numbers master toggle. Capture cert text inputs first so an
  // unsaved prefix/counter survives the re-render that enables/disables the
  // fields. Persists instantly so the Overview cert field appears/hides too.
  'report-cert-enabled': (checked) => {
    captureReportTextInputs();
    state.reportSettings.certEnabled = checked;
    saveReportSettings();
    render();
  },
  // v36: session-level fields edited on the Overview (fire on blur via change).
  'session-notes': (v, el) => { saveSessionNotes(el.dataset.arg, v); },
  'session-cert-no': (v, el) => { setSessionCertNo(el.dataset.arg, v); },
  'report-logo-file': (v, el) => {
    const file = el.files && el.files[0];
    el.value = '';
    handleReportLogoFile(file);
  },
  // v62: photo evidence. el.value is cleared immediately in both, so choosing
  // the SAME file twice in a row still fires a change event — without it, a
  // retaken photo with an identical filename would silently do nothing.
  'fail-photo-file': (v, el) => {
    const file = el.files && el.files[0];
    el.value = '';
    addPendingPhotoFromFile(file);
  },
  'photo-strip-file': (v, el) => {
    const file = el.files && el.files[0];
    el.value = '';
    addPhotoToItemFromFile(file);
  },
  'photo-import-file': (v, el) => {
    const file = el.files && el.files[0];
    el.value = '';
    importPhotosFromFile(file);
  },
  // v35: custom colour pickers. The value is the chosen hex; persist instantly
  // and re-render so the theme-chip "active" highlight updates. Capture text
  // inputs first so unsaved company name/title survive.
  'report-header-color': (v) => {
    captureReportTextInputs();
    state.reportSettings.headerColor = safeHexColor(v, REPORT_DEFAULT_HEADER_COLOR);
    saveReportSettings();
    render();
  },
  'report-accent-color': (v) => {
    captureReportTextInputs();
    state.reportSettings.accentColor = safeHexColor(v, REPORT_DEFAULT_ACCENT_COLOR);
    saveReportSettings();
    render();
  },
  'sign-by': (checked) => { if (typeof signSetBy === 'function') signSetBy(checked); },   // V182 (1A)
  'my-signature-file': (v, el) => {   // V182
    const file = el.files && el.files[0];
    el.value = '';
    if (typeof signUpload === 'function') signUpload(file);
  },
  'report-signature-file': (v, el) => {   // v34
    const file = el.files && el.files[0];
    el.value = '';
    handleReportSignatureFile(file);
  },

  // Resistance calculator selects — re-render to update the result/formula
  'calc-csa': (v) => { state.calcCsa = v; render(); },
  'calc-length': (v) => { state.calcLength = Number(v); render(); },

  // Quick Pick preset switcher — confirm-on-switch guard (was the big handler).
  // v41: native confirm() replaced with the in-app confirm sheet. The async
  // sheet can't revert the <select> on cancel the way the synchronous native
  // confirm did, so we revert the dropdown to the still-active preset FIRST
  // (synchronously, so it never visibly jumps), then ask. On confirm we run the
  // real switch; on cancel the dropdown is already back where it belongs.
  'preset-switch': (v, el) => {
    const newId = v;
    const currentP = activePreset();
    const ta = document.getElementById('settings-types');
    if (ta && currentP) {
      const storedItems = (currentP.items || []).join('\n');
      const taValueNorm = ta.value.replace(/\s+$/, '');
      const storedNorm = storedItems.replace(/\s+$/, '');
      if (taValueNorm !== storedNorm) {
        el.value = state.activePresetId;   // revert immediately — no visible flip
        openConfirmSheet({
          title: 'Discard unsaved changes?',
          message: `You have unsaved changes to \u201c${currentP.name}\u201d. Switch presets and discard the changes?`,
          confirmLabel: 'Discard & switch',
          onConfirm: () => switchPreset(newId)
        });
        return;
      }
    }
    switchPreset(newId);
  }
});
