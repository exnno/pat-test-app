/*!
 * PATGo PWA
 * v22 (June 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== PATGo PWA — v22 — Render: core screens ==============
// render() dispatcher + Sessions and Entry screens and their partial refreshes,
// plus the top-level modals render() emits (migration prompt, welcome, first-run
// wizard, signature pad, reopen warning). Owns: const app = #app.
//
// v72: Overview, Edit Session, Retest Reminders, the Reports hub and the shared
// photo-evidence markup moved OUT to render-review.js — byte identical, render()
// untouched. render() still calls all of them; they resolve at call time.
// renderEntry() calls renderFailPhotoStripInner() / renderPhotoStripSheet()
// which now live there too.

// ---------- Rendering ----------
const app = document.getElementById('app');

// v24 (E4): the orphaned-backdrop sweep below used to run on EVERY render. It's a
// defensive guard against the old "taps do nothing" bug, where a modal backdrop
// left sitting as a direct child of <body> (z-index 90+) silently swallows every
// tap. In the current architecture modals are only ever emitted as HTML strings
// inside #app (never appended to <body> directly), and an innerHTML rewrite of
// #app removes all of its old children — so an orphan can only ever arise from a
// render that ACTUALLY emitted a modal/sheet. We therefore track whether the
// previous render contained any modal/sheet markup and run the (whole-document)
// querySelectorAll sweep only then. On the overwhelmingly common modal-free
// renders (entry logging, sessions list, settings pages) the sweep is skipped
// entirely. The safety net is unchanged for every render that could need it.
let _lastRenderHadModal = false;
// v46: the view drawn by the previous render() call, used to detect genuine
// page changes for scroll-on-navigation (see render()). null until first render.
let _lastRenderedView = null;

// v70: MOVED HERE FROM session.js, byte identical. MAP rule 8 says rolling a
// welcome touches config.js (WELCOME_VERSION) and render-core.js (the copy) and
// nothing else. That was true of the modal but not of its dismiss handler, which
// sat 2,400 lines into session.js between the CSV-column reordering and the job
// notes — findable only by grep, and nowhere near anything it related to. It now
// sits beside the markup whose button calls it.
// v50: ONE parameterised welcome-dismiss, replacing the 17 near-identical
// dismissVNNWelcome functions that had accumulated since v12. Sets the seen
// flag in state and persists the matching key so the modal never reappears,
// then re-renders to clear it from view. Feature releases pass their own
// (flag, key) pair and reuse this function.
// v71: this comment used to name a specific version ("the current welcome is
// V49"), which went stale within one release and stayed stale for twenty-two.
// The live answer is WELCOME_VERSION in config.js — a derived, self-rolling
// name since v63. Do not write a version number back into this comment.
function dismissWelcome(seenFlag, key) {
  state[seenFlag] = true;
  localStorage.setItem(key, '1');
  render();
}

// The update banner (V124 3A): it names the version the waiting worker reported
// (boot.js updateAskVersion); an older worker never says, so plain words.
// × hides it (updateDismissed) — the update still goes in at the next safe
// moment on the Jobs list (boot.js updateSafeMoment, 2A). V148: its own
// function so the wall shows it too — a phone on the wall must still update.
function updateBannerHTML() {
  const updateWords = state.updateVersion
    ? `PATGo ${escapeHTML(state.updateVersion)} is ready`
    : 'New version ready';   // short: one line at 320px wide, Larger text
  return (state.updateAvailable && !state.updateDismissed && !state.updateNaming) ? `
    <div class="update-banner" role="status">
      <span class="update-banner-text">${icon('refresh-cw')} ${updateWords}</span>
      <div class="update-banner-actions">
        <button class="update-refresh-btn" id="update-refresh" data-action="update-refresh">Refresh</button>
        <button class="update-dismiss-btn" id="update-dismiss" data-action="update-dismiss" aria-label="Dismiss">×</button>
      </div>
    </div>
  ` : '';
}

// V195.1: every redraw rebuilds #app, so a banner or a sheet that was already showing came
// back as a new element and slid in all over again (a background sync was enough). Each
// one keeps the moment it first appeared; a rebuilt one starts its animation that far
// along, so it carries on where it was, and one long since in place doesn't move at all.
// Closed and opened again → not in the last redraw → it slides in as it should.
// ⚠ A backdrop goes by its place, not its id: one sheet giving way to another keeps the
// same darkness behind it. Cosmetic — never allowed to break a redraw.
let _overlayShown = {};
function overlaysCarryOn(root) {
  try {
    const now = Date.now(), seen = {};
    let backs = 0;
    root.querySelectorAll('.update-banner, .modal-backdrop, .fail-sheet, .bulk-sheet').forEach((el) => {
      const cls = String(el.className || '');
      const key = cls.indexOf('modal-backdrop') !== -1 ? 'back' + (backs++)
        : (cls.indexOf('update-banner') !== -1 ? 'banner' : 'sheet ' + (el.id || el.getAttribute('aria-label') || cls));
      const at = _overlayShown[key];
      seen[key] = at === undefined ? now : at;
      if (at !== undefined) el.style.animationDelay = Math.min(0, at - now) + 'ms';
    });
    _overlayShown = seen;
    sheetForget();   // V216
  } catch (e) { _overlayShown = {}; }
}

function render() {
  if (windowGone()) return;   // V206: PATGo is open in another window, and the notice stays up
  // V123: note what holds focus BEFORE anything is torn down — the modal sweep
  // below and the innerHTML rewrite both destroy it (feedback.js).
  if (typeof focusBeforeRender === 'function') { try { focusBeforeRender(); } catch (e) {} }
  if (_lastRenderHadModal) {
    document.querySelectorAll(
      'body > .modal-backdrop, body > .fail-sheet, body > .bulk-sheet'
    ).forEach(el => el.remove());
  }

  // V192: the office layout (office.js, optional) — its business and tab, before the view is read.
  if (typeof officeBeforeRender === 'function') { try { officeBeforeRender(); } catch (e) { console.error('officeBeforeRender failed (non-fatal).', e); } }
  const v = state.view;

  // v46 (fix): scroll-on-navigation lives HERE, not in setView. The app changes
  // state.view from ~14 places (setView is only one — openSession/createSession/
  // jumpTo/editSession/etc. set it directly), but every one of them ends by
  // calling render(). So render() is the only reliable funnel. We compare the
  // view about to be drawn (v) against the one drawn last render
  // (_lastRenderedView):
  //   • leaving Sessions → entry: remember the live list offset (read NOW, before
  //     app.innerHTML is overwritten below, while the old list is still scrolled)
  //     so returning can restore it. (decision 2A: Sessions only.)
  //   • returning entry → Sessions: flag a restore, applied after the new HTML is
  //     in the DOM (the scroll target must exist first).
  //   • any other genuine view change: scroll to top.
  //   • same view (an in-place re-render: logging an item, toggling a setting,
  //     opening a dialog, paging the wizard/tour): do nothing — keep scroll pos.
  // _pendingScrollTop is the deferred action for this render, applied at the end.
  let _pendingScrollTop = 'none';   // 'none' | 'top' | 'restore'
  // The "inside a session" views you reach from the Sessions list and return
  // from. Treating them as a group means a detour (list → entry → overview →
  // back to list) still restores your place, and only a move to a genuinely
  // different area (Settings, Reports, the tour) tops out.
  const inSession = (vw) => vw === 'entry' || vw === 'overview' || vw === 'editSession';
  const _wasY = (document.scrollingElement || document.documentElement || {}).scrollTop || 0, _way = trailMove(_wasY);   // V224.1
  if (v !== _lastRenderedView) {
    if (_way && _way.y && v !== 'sessions') _pendingScrollTop = _way.y;
    else if (_way && v === 'sessions' && !inSession(_lastRenderedView)) { state.sessionsScrollTop = _way.y; _pendingScrollTop = 'restore'; }
    else if (_lastRenderedView === 'sessions' && inSession(v)) {
      const sc = document.scrollingElement || document.documentElement;
      state.sessionsScrollTop = sc ? sc.scrollTop : 0;
      // The view we're opening (entry/overview) is a fresh page — start it at the
      // top, same as any other navigation. (Capturing the list offset above is
      // only so we can restore it when the user comes BACK to the list.)
      _pendingScrollTop = 'top';
    } else if (v === 'sessions' && inSession(_lastRenderedView)) {
      _pendingScrollTop = 'restore';
    } else {
      if (v === 'sessions') { state.sessionsScrollTop = 0; listForget(); }   // V215: opened afresh, from the top
      _pendingScrollTop = 'top';
    }
  }


  // v56: the retest action sheet is bound to the reminders view only — clear its
  // transient target on any other view so it can't resurface elsewhere.
  if (state.retestActionSessionId && v !== 'retestReminders') {
    state.retestActionSessionId = null;
  }

  // v42: the feature walkthrough is a full-screen view that owns #app entirely —
  // no banner, no stacked modals. Short-circuit before the normal screen build.
  // V134: it is the practice job now (tour.js), drawn with the real screens.
  if (v === 'tour' && state.tourOpen) {
    applyEntryFill();   // V196: takes the testing screen's classes off
    tutPaint(app);   // V209: only what changed; it puts the practice's own layout on first
    _lastRenderHadModal = false;
    _lastRenderedView = v;   // v46: keep the view tracker honest across the early return
    if (typeof focusAfterRender === 'function') { try { focusAfterRender(); } catch (e) {} }   // V123
    // V134: the moving box and the card, placed on the new markup (tour.js).
    if (typeof tutAfterRender === 'function') { try { tutAfterRender(); } catch (e) { console.error('tutAfterRender failed (non-fatal).', e); } }
    return;
  }

  // V148 (2A): the launch wall — where an account is required and this phone
  // has no owner yet (cloud.js cloudWallShows, decided from what the phone
  // holds, never the network). It owns #app like the tutorial; the update
  // banner stays, so a walled phone can still take an update. Fails open: any
  // throw draws the app as normal.
  let wallHTML = '';
  try {
    if (typeof cloudWallShows === 'function' && cloudWallShows() && typeof renderAccountWall === 'function') {
      wallHTML = updateBannerHTML() + renderAccountWall();
    }
  } catch (e) { console.error('The account wall failed to draw (non-fatal).', e); wallHTML = ''; }
  if (wallHTML) {
    applyEntryFill();   // V196: takes the testing screen's classes off
    app.innerHTML = wallHTML;
    overlaysCarryOn(app);   // V195.1
    _lastRenderHadModal = false;
    trailForget();   // V224.1
    _lastRenderedView = 'wall';   // leaving the wall is a new screen: the app starts at the top
    if (typeof focusAfterRender === 'function') { try { focusAfterRender(); } catch (e) {} }   // V123
    return;
  }

  let html = '';
  if (v === 'sessions') html = renderSessions();
  else if (v === 'entry') html = renderEntry();
  else if (v === 'overview') html = renderOverview();
  else if (v === 'editSession') html = renderEditSession();
  else if (v === 'settings') html = renderSettingsHub();
  else if (v === 'settingsCategory') html = renderSettingsCategory();   // v32
  else if (v === 'settingsUser') html = renderSettingsUser();
  else if (v === 'settingsInstrument') html = renderSettingsInstrument();   // v66
  else if (v === 'settingsItems') html = renderSettingsItems();
  else if (v === 'settingsFails') html = renderSettingsFails();
  else if (v === 'settingsReadings') html = renderSettingsReadings();   // v53
  else if (v === 'settingsScanner') html = renderSettingsScanner();   // v65
  else if (v === 'settingsMultiPick') html = renderSettingsMultiPick();   // v16
  else if (v === 'settingsDescriptions') html = renderSettingsDescriptions();
  else if (v === 'settingsDisplay') html = renderSettingsDisplay();
  else if (v === 'settingsBackup') html = renderSettingsBackup();
  else if (v === 'settingsStorage') html = renderSettingsStorage();   // V97 (1A)
  else if (v === 'settingsLogging') html = renderSettingsLogging();   // V97 (3A)
  else if (v === 'settingsReminders') html = renderSettingsReminders();   // V100 (7A)
  // V90 (R18): the photo manager, reached from Phone Storage (V97). Falls back
  // to Phone Storage if its markup is missing (never a blank screen).
  else if (v === 'photoManager') html = (typeof renderPhotoManager === 'function') ? renderPhotoManager() : renderSettingsStorage();
  // V91 (Stage 4, 5A): Jobs on this phone — same fallback.
  else if (v === 'jobManager') html = (typeof renderJobManager === 'function') ? renderJobManager() : renderSettingsStorage();
  // V108 (Stage 5 part 3): Cloud Storage — signed in only; signed out (or its
  // markup missing) it falls back to Phone Storage, never a blank screen.
  else if (v === 'cloudStorage') html = (typeof renderCloudStorage === 'function' && typeof syncActive === 'function' && syncActive()) ? renderCloudStorage() : renderSettingsStorage();
  // V172 (12): Recently Deleted — signed in only, the same fallback.
  else if (v === 'recentlyDeleted') html = (typeof renderRecentlyDeleted === 'function' && typeof syncActive === 'function' && syncActive()) ? renderRecentlyDeleted() : renderSettingsStorage();
  // V184: the Certificates page (certs.js, optional) — else the Jobs screen, where it opens from.
  else if (v === 'certificates') html = (typeof renderCertificates === 'function' && certsMay(cloudScope())) ? renderCertificates() : renderSessions();
  // V185: Planned Jobs (assign.js, optional) — the same fallback.
  else if (v === 'retests') html = (typeof renderRetests === 'function' && retestsMay()) ? renderRetests() : renderSessions();   // V190
  else if (v === 'today') html = (typeof renderToday === 'function' && todayMay()) ? renderToday() : renderSessions();   // V193
  else if (v === 'history') html = (typeof renderHistory === 'function' && historyMay(historyOrg())) ? renderHistory() : renderSessions();   // V202
  else if (v === 'people') html = (typeof renderPeople === 'function' && peopleMay(peopleOrg())) ? renderPeople() : renderSessions();   // V198
  else if (v === 'officeMore') html = (typeof renderOfficeMore === 'function' && officeLevel()) ? renderOfficeMore() : renderSessions();   // V193
  else if (v === 'plannedJobs') html = (typeof renderPlannedJobs === 'function' && assignChoices().length) ? renderPlannedJobs() : renderSessions();
  else if (v === 'settingsSetup') html = renderSettingsSetup();   // v33
  // V106 (Stage 10 part 2): Reset This Phone — reset.js is optional, so a stale
  // view without it falls back to Backup & Restore, never a blank screen.
  else if (v === 'settingsReset') html = (typeof renderSettingsReset === 'function') ? renderSettingsReset() : renderSettingsBackup();
  else if (v === 'settingsCsv') html = renderSettingsCsv();   // v11
  else if (v === 'settingsClients') html = renderSettingsClients();   // v19
  else if (v === 'settingsRetest') html = renderSettingsRetest();   // v56
  else if (v === 'settingsReport') html = renderSettingsReport();   // v30 — V117: Company & Branding
  else if (v === 'settingsReportContent') html = renderSettingsReportContent();   // V117 (1A)
  else if (v === 'reports') html = renderReports();   // v30
  else if (v === 'retestReminders') html = renderRetestReminders();   // v56
  else if (v === 'settingsCalculator') html = renderSettingsCalculator();
  else if (v === 'settingsAbout') html = renderSettingsAbout();
  else if (v === 'settingsNews') html = renderSettingsNews();   // V224: About's own pages
  else if (v === 'settingsPrivacy') html = renderSettingsPrivacy();
  else if (v === 'diagnostics') html = typeof renderDiagnostics === 'function' ? renderDiagnostics() : renderSettingsAbout();
  else if (v === 'settingsGlossary') html = renderSettingsGlossary();   // v58
  else if (v === 'settingsTutorials') html = renderSettingsTutorials();   // V134 (6A)
  else if (v === 'settingsContact') html = renderSettingsContact();
  // v85: the cloud pages live in Settings → Cloud. While this phone is not
  // unlocked they are never painted — any route in (a stale view) gets the
  // Cloud group's access-code box instead. Without cloud.js that is every time.
  else if (v === 'cloudAccount' || v === 'cloudSync' || v === 'cloudSubscription' || v === 'cloudBusiness' || v === 'cloudDevices' || v === 'businessKit' || v === 'businessWords' || v === 'businessRules' || v === 'businessTesters') {
    if (typeof cloudPagesUnlocked === 'function' && cloudPagesUnlocked()) {
      html = v === 'cloudAccount' ? renderCloudAccount()
           : v === 'cloudSync'    ? renderCloudSync()
           : v === 'cloudBusiness'   // V149 (3A): business.js, optional
             ? (typeof renderCloudBusiness === 'function' ? renderCloudBusiness() : renderCloudAccount())
           : v === 'businessKit'     // V177: a business's shared setup (kit.js, optional)
             ? (typeof renderBusinessKit === 'function' ? renderBusinessKit() : renderCloudAccount())
           : v === 'businessWords'   // V178: a business's shared descriptions (words.js, optional)
             ? (typeof renderBusinessWords === 'function' ? renderBusinessWords() : renderCloudAccount())
           : v === 'businessTesters'   // V203: a business's testers (testers.js, optional)
             ? (typeof renderBusinessTesters === 'function' ? renderBusinessTesters() : renderCloudAccount())
           : v === 'businessRules'   // V179: a business's rules (rules.js, optional)
             ? (typeof renderBusinessRules === 'function' ? renderBusinessRules() : renderCloudAccount())
           : v === 'cloudDevices'    // V156 (3A): Account → Your devices (business.js, optional)
             ? (typeof renderCloudDevices === 'function' ? renderCloudDevices() : renderCloudAccount())
           : renderCloudSubscription();
    } else {
      html = renderCloudLocked();
    }
  }

  // Update banner sits above the screen
  // V124 (3A): the banner names the version the waiting worker reported
  // (boot.js updateAskVersion); an older worker never says, so plain words.
  // × hides it (updateDismissed) — the update still goes in at the next safe
  // moment on the Jobs list (boot.js updateSafeMoment, 2A).
  const banner = updateBannerHTML();   // V148: shared with the wall

  // v9: first-launch migration prompt — shown above everything when the user is
  // upgrading from v8 (or earlier) with a non-empty itemTypes list. Asks them to
  // name the preset their existing list will become. Uses the bulk-sheet pattern
  // (bottom sheet) like other dialogs. No close button — user must commit.
  const migrationModal = state.migrationPrompt.show ? `
    <div class="modal-backdrop" style="z-index:300"></div>
    <div class="bulk-sheet" style="z-index:301" role="dialog" aria-label="Welcome to V9">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">Welcome to V9</h3>
        <span class="fail-close-spacer"></span>
      </div>
      <p style="margin:0 0 12px;font-size:0.875rem;line-height:1.5;color:var(--text)">
        You can now save multiple Quick Pick lists as <strong>presets</strong> and switch between them.
      </p>
      <p style="margin:0 0 12px;font-size:0.875rem;line-height:1.5;color:var(--text)">
        Your current Quick Pick items have become your first preset. What would you like to call it?
      </p>
      <label class="label">Preset name</label>
      <input aria-label="Preset name" class="input" id="migration-prompt-input" data-input-action="migration-name" value="${escapeHTML(state.migrationPrompt.name)}" placeholder="e.g. Default, My items, Office" autofocus>
      <p class="muted" style="margin:8px 0 14px;font-size:0.75rem">You can rename or add more presets later in Settings → Logging → Quick Pick Items.</p>
      <button class="btn-primary" id="migration-prompt-confirm" data-action="migration-confirm">Continue</button>
    </div>
  ` : '';

  // One-time "what's new" modal, shown once after an update until dismissed.
  // Suppressed while the v9 migration prompt is up (it needs a name commit first)
  // or while the first-run wizard is showing — so an UPGRADING user sees this
  // modal and a genuinely-new install sees the wizard instead. Dismissed via the
  // shared dismissWelcome() (v50), wired in dispatch.js.
  //
  // v63: gates on the FIXED flag `state.welcomeSeen`, and the heading derives from
  // WELCOME_VERSION (config.js). This file was the sixth — and quietest — member
  // of the old version-named coupling: it read `state.v62WelcomeSeen`, so a stale
  // copy never crashed, it just read undefined, which is falsy, and showed the
  // modal on every render forever. Silent failures are why it was never counted
  // among the coupled files. Neither the flag name nor the heading needs editing
  // when a welcome is rolled now — only WELCOME_VERSION and the copy below.
  const wizardShowing = !state.onboardedV33Seen && !state.migrationPrompt.show;
  // Escape the INTERPOLATED value only — the static English is ours, and running
  // it through escapeHTML would turn the apostrophe in "What's" into &#39;.
  // Renders the same either way, but there is no reason to mangle our own copy.
  const welcomeTitle = `What's new in ${escapeHTML(typeof WELCOME_VERSION === 'string' ? WELCOME_VERSION : '')}`.trim();
  const welcomeModal = (state.welcomeSeen || state.migrationPrompt.show || wizardShowing) ? '' : `
    <div class="modal-backdrop" data-action="welcome-dismiss" style="z-index:300"></div>
    <div class="bulk-sheet" style="z-index:301" role="dialog" aria-label="${welcomeTitle}">
      <div class="bulk-sheet-handle"></div>
      <div class="welcome-logo-wrap"><img class="welcome-logo" src="icon-192.png" alt="PATGo" width="64" height="64"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">${welcomeTitle}</h3>
        <span class="fail-close-spacer"></span>
      </div>
      <ul class="welcome-list sheet-scroll">
        <li><strong>Shorter settings.</strong> One line under each switch, with the rest a tap away. Your account and syncing are one page, and it opens with whether everything is safe.</li>
      </ul>
      <button class="btn-primary welcome-continue" data-action="welcome-dismiss">Continue</button>
    </div>
  `;

  // v33: first-run wizard — replaces the welcome modal for a genuinely-new
  // install. v42: rebuilt as a guided commercial setup. Fresh path steps:
  //   1 intro → 2 choose path → 3 details → 4 branding → 5 example session?
  //   → 6 all set (offer the walkthrough). Skippable throughout. Built on the
  //   bottom-sheet pattern (the reliable iOS PWA modal). Step state is transient
  //   (wizardStep / wizardPath / wizardSeedDemo). The step counter shows "of 6"
  //   only on the fresh path (steps 3+); steps 1–2 are shared with import and
  //   read as "Step N".
  let wizardModal = '';
  if (wizardShowing) {
    const step = state.wizardStep || 1;
    const rs = state.reportSettings || {};
    const skipBtn = `<button class="wizard-skip" data-action="wizard-skip">Skip for now</button>`;
    const backBtn = `<button class="wizard-back" data-action="wizard-back">${icon('chevron-left')} Back</button>`;
    let bodyHTML = '';
    let footHTML = '';

    // v45: the step indicator. Steps 1–2 are shared with the import path so they
    // read as a simple "Step N"; the fresh path (steps 3–6) shows progress DOTS
    // (decision 1A/8A). The dots are non-interactive — setup is forward-only so a
    // tap can't skip past a step that still needs to capture input. They reuse the
    // tour's dot styling (.wizard-dot / -on) for a consistent, finished feel.
    let stepIndicator;
    if (step >= 3) {
      const FRESH_STEPS = 4; // steps 3,4,5,6 → four dots
      const dotIndex = step - 3; // 0-based within the fresh path
      const dots = Array.from({ length: FRESH_STEPS }, (_, i) =>
        `<span class="wizard-dot${i === dotIndex ? ' wizard-dot-on' : ''}"></span>`
      ).join('');
      stepIndicator = `<div class="wizard-dots" aria-label="Step ${dotIndex + 1} of ${FRESH_STEPS}">${dots}</div>`;
    } else {
      stepIndicator = `<div class="wizard-steps">Step ${step}</div>`;
    }

    if (step === 1) {
      bodyHTML = `
        <div class="wizard-logo-wrap"><img class="wizard-logo" src="icon-192.png" alt="PATGo" width="72" height="72"></div>
        <h3 class="bulk-sheet-title">Welcome to PATGo</h3>
        <p class="wizard-lead">${(typeof cloudWallOn === 'function' && cloudWallOn())
          ? 'A fast way to log portable appliance tests on site. It works with or without signal, and your jobs are kept safe in your account.'   /* V148: where an account is required */
          : 'A fast, fully-offline way to log portable appliance tests on site. Everything stays on this device — no account, no signal needed.'}</p>
        <p class="wizard-lead">Let's get this device ready. It takes a couple of minutes, and nothing here is final — you can change any of it later.</p>
      `;
      footHTML = `
        <button class="btn-primary" data-action="wizard-next">Get started</button>
        ${skipBtn}
      `;
    } else if (step === 2) {
      bodyHTML = `
        <div class="wizard-icon">${icon('smartphone')}</div>
        <h3 class="bulk-sheet-title">Set up this device</h3>
        <p class="wizard-lead">Already got another phone set up how you like it? Bring its settings straight across. Starting from scratch? We'll walk you through it.</p>
        <input type="file" id="wizard-import-file" data-change-action="wizard-import-file" accept="application/json,.json" style="display:none">
      `;
      footHTML = `
        <button class="btn-primary" data-action="wizard-import">${icon('download')} Import a setup file</button>
        <button class="btn-secondary" data-action="wizard-fresh">Start fresh</button>
        ${backBtn}
        ${skipBtn}
      `;
    } else if (step === 3) {
      bodyHTML = `
        <div class="wizard-icon">${icon('user')}</div>
        <h3 class="bulk-sheet-title">Your details</h3>
        <p class="wizard-lead">These show up on your reports. Both are optional, and you can add or change them any time in Settings.</p>
        <label class="label">Your name (the engineer)</label>
        <input aria-label="Your name (the engineer)" class="input" id="wizard-engineer" type="text" value="${escapeHTML(state.engineer || '')}" placeholder="e.g. Sam Taylor" autocomplete="name">
        <label class="label" style="margin-top:12px">Calibration date of your tester</label>
        <input aria-label="Calibration date of your tester" class="input" id="wizard-caldate" type="date" value="${escapeHTML(state.calDate || '')}">
      `;
      footHTML = `
        <button class="btn-primary" data-action="wizard-next">Continue</button>
        ${backBtn}
        ${skipBtn}
      `;
    } else if (step === 4) {
      const logoPreview = rs.logo
        ? `<img class="wizard-logo-preview" src="${escapeHTML(rs.logo)}" alt="Company logo">
           <button class="btn-secondary" data-action="report-logo-remove">Remove logo</button>`
        : `<button class="btn-secondary" data-action="report-logo-pick">${icon('upload')} Add a logo (optional)</button>`;
      const themes = (typeof REPORT_COLOR_THEMES !== 'undefined' ? REPORT_COLOR_THEMES : [])
        .map(t => {
          const on = (rs.headerColor === t.header && rs.accentColor === t.accent) ? ' is-on' : '';
          return `<button class="wizard-theme${on}" data-action="wizard-theme" data-arg="${t.id}">
                    <span class="wizard-theme-swatch" style="background:${t.header}"></span>${escapeHTML(t.label)}
                  </button>`;
        }).join('');
      bodyHTML = `
        <div class="wizard-icon">${icon('palette')}</div>
        <h3 class="bulk-sheet-title">Your report branding</h3>
        <p class="wizard-lead">This is what your clients see on every PDF report. All optional — leave it for now and set it up later if you'd rather.</p>
        <label class="label">Company name</label>
        <input aria-label="Company name" class="input" id="wizard-company" type="text" value="${escapeHTML(rs.companyName || '')}" placeholder="e.g. Birchley PAT Services">
        <input type="file" id="report-logo-file" data-change-action="report-logo-file" accept="image/png,image/jpeg" style="display:none">
        <label class="label" style="margin-top:12px">Logo</label>
        ${logoPreview}
        <label class="label" style="margin-top:12px">Report colour</label>
        <div class="wizard-theme-row">${themes}</div>
        <!-- V112 (4A): reports start OFF (Settings says why); a phone being set up
             is the moment to choose. ON for a new phone, current value on a re-run. -->
        <div class="lock-toggle-row" style="margin-top:14px">
          <div class="lock-toggle-text">
            <div class="lock-toggle-title">Make PDF reports</div>
            <div class="lock-toggle-sub">Lets you make a certificate from any job. You can turn it off in Settings → Reports &amp; Exports.</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="wizard-reports" data-change-action="wizard-reports" ${state.wizardReportsOn ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      `;
      footHTML = `
        <button class="btn-primary" data-action="wizard-next">Continue</button>
        ${backBtn}
        ${skipBtn}
      `;
    } else if (step === 5) {
      const checked = state.wizardSeedDemo ? 'checked' : '';
      bodyHTML = `
        <div class="wizard-icon">${icon('clipboard-list')}</div>
        <h3 class="bulk-sheet-title">Add an example job?</h3>
        <p class="wizard-lead">Want to see how it all hangs together first? We can drop in one example job with a few test results, so you can explore Jobs, the Overview and a report straight away. It's clearly labelled, and you can delete it whenever you like.</p>
        <label class="label" style="display:flex;align-items:center;gap:10px;text-transform:none;font-size:0.9375rem;font-weight:600">
          <input type="checkbox" id="wizard-seed-demo" data-change-action="wizard-seed-demo" ${checked} style="width:auto">
          Add an example job
        </label>
      `;
      footHTML = `
        <button class="btn-primary" data-action="wizard-next">Continue</button>
        ${backBtn}
        ${skipBtn}
      `;
    } else {
      // v45: finish step restyled (decision 9A+B). The walkthrough is the clear
      // primary action with a one-line "what you'll see", "Go to the app" is a
      // clean secondary, and a muted line reassures you can replay it later.
      bodyHTML = `
        <div class="wizard-icon">${icon('party-popper')}</div>
        <h3 class="bulk-sheet-title">You're all set</h3>
        <p class="wizard-lead">You're ready to go. Start a new job whenever you're on site — pick a location, tap an item type, then tap PASS or FAIL.</p>
        <div class="wizard-finish-tour">
          <p class="wizard-finish-tour-title">New here? Try the practice job.</p>
          <p class="wizard-finish-tour-sub">A few minutes on the real testing screen, step by step. Nothing you do in it is saved.</p>
          <button class="btn-primary" data-action="wizard-finish-tour">Start the practice job</button>
        </div>
      `;
      footHTML = `
        <button class="btn-secondary" data-action="wizard-finish">Go straight to the app</button>
        <p class="wizard-replay-note">You can do it again any time from Settings → Help → Tutorials.</p>
        ${backBtn}
      `;
    }
    wizardModal = `
      <div class="modal-backdrop wizard-backdrop" style="z-index:300"></div>
      <div class="bulk-sheet wizard-sheet" style="z-index:301" role="dialog" aria-label="First-time setup">
        <div class="bulk-sheet-handle"></div>
        ${stepIndicator}
        <div class="wizard-body sheet-scroll">${bodyHTML}</div>
        <div class="wizard-foot">${footHTML}</div>
      </div>
    `;
  }

  // v14: reopen warning modal — shown when the user taps an exported (clean or
  // modified) unlocked session on the Sessions list. Warns that editing means
  // re-exporting. Continue proceeds to open; Cancel stays on the list.
  let reopenWarnModal = '';
  if (state.exportWarnSessionId) {
    const ws = state.sessions.find(x => x.id === state.exportWarnSessionId);
    if (ws) {
      const wasModified = exportStatus(ws) === 'modified';
      const line = wasModified
        ? "You've already exported this job, and it's been edited since. If you make further changes you'll need to export it again."
        : "You've already exported this job. If you make changes you'll need to export it again.";
      reopenWarnModal = `
        <div class="modal-backdrop" data-action="reopen-cancel" style="z-index:300"></div>
        <div class="bulk-sheet" style="z-index:301" role="dialog" aria-label="Already exported">
          <div class="bulk-sheet-handle"></div>
          <div class="bulk-sheet-header">
            <span class="fail-close-spacer"></span>
            <h3 class="bulk-sheet-title">Already exported</h3>
            <button class="fail-close-btn" id="reopen-warn-cancel" data-action="reopen-cancel" aria-label="Cancel">×</button>
          </div>
          <p style="margin:0 0 16px;font-size:0.875rem;line-height:1.5;color:var(--text)">${escapeHTML(line)}</p>
          <div class="btn-row">
            <button class="btn-secondary" id="reopen-warn-cancel2" data-action="reopen-cancel">Cancel</button>
            <button class="btn-primary" id="reopen-warn-continue" data-action="reopen-continue">Open anyway</button>
          </div>
          <!-- V131 (6B): exported by mistake (a stray Copy) — clear the mark and open. -->
          <!-- V146 (2A): a finished job can be locked from here without opening it. -->
          <button class="btn-secondary reopen-unmark reopen-lock" id="reopen-warn-lock" data-action="reopen-lock">${icon('check')} Mark as finished</button>
          <button class="btn-secondary reopen-unmark" id="reopen-warn-unmark" data-action="reopen-unmark">Mark as not exported</button>
        </div>
      `;
    }
  }

  // v34: signature draw-pad bottom-sheet. Shown when state.signaturePadOpen.
  // The canvas pointer wiring is attached after innerHTML is set (see below) —
  // the markup just lays out the pad, a Clear and a Save (Save disabled until a
  // stroke is made), and a Cancel.
  let signaturePadModal = '';
  if (state.signaturePadOpen) {
    const saveDisabled = state.signaturePadHasInk ? '' : 'disabled';
    signaturePadModal = `
      <div class="modal-backdrop" data-action="signature-pad-cancel" style="z-index:300"></div>
      <div class="bulk-sheet" style="z-index:301" role="dialog" aria-label="Draw signature">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">Draw your signature</h3>
          <button class="fail-close-btn" data-action="signature-pad-cancel" aria-label="Cancel">×</button>
        </div>
        <p style="margin:0 0 10px;font-size:0.8125rem;color:var(--neutral-text)">Sign in the box below with your finger or a stylus.</p>
        <div class="sig-pad-wrap">
          <canvas id="sig-pad-canvas" class="sig-pad-canvas"></canvas>
          <span class="sig-pad-baseline"></span>
        </div>
        <div class="btn-row" style="margin-top:14px">
          <button class="btn-secondary" data-action="signature-pad-clear">Clear</button>
          <button class="btn-primary" data-action="signature-pad-save" ${saveDisabled}>Save signature</button>
        </div>
      </div>
    `;
  }

  // V87 (4A): a save just failed. Painted LAST and above everything (z 400), on
  // every screen, because the thing on screen is not on disk. Not dismissible by
  // the backdrop — only by a button — so a stray tap can't hide it.
  const saveFailModal = renderSaveFailSheet();
  // V100 (9A, 10A): the replayed 100 moment and "PATGo tests itself" (render-help.js).
  const partyModal = (typeof renderPartyModal === 'function') ? renderPartyModal() : '';
  const eggModal = (typeof renderEggSheet === 'function') ? renderEggSheet() : '';
  // V147: the Renumber sheet (render-review.js) — opened from the entry screen
  // ("Renumber from here") or the Overview (Edit selected), so it is joined here
  // rather than inside either screen. It belongs to ONE job on those two screens:
  // anywhere else, or another job open, it is shut (not left waiting to reappear).
  let renumberModal = '';
  if (state.renumber && state.renumber.open) {
    const here = (state.view === 'entry' || state.view === 'overview') && state.renumber.sid === state.activeId;
    if (here && typeof renderRenumberSheet === 'function') renumberModal = renderRenumberSheet();
    else if (typeof renumberClosed === 'function') state.renumber = renumberClosed();
  }
  // V192: the menu down the left, for whoever runs a business, on a screen with room (office.js).
  if (typeof officeFrameHTML === 'function') { try { html = officeFrameHTML(html); } catch (e) { console.error('The office menu failed to draw (non-fatal).', e); } }
  const finalHTML = banner + html + migrationModal + welcomeModal + wizardModal + signaturePadModal + reopenWarnModal + partyModal + eggModal + renumberModal + saveFailModal;
  applyEntryFill();   // V196: before the paint, so the testing screen never shows small first
  app.innerHTML = finalHTML;
  overlaysCarryOn(app);   // V195.1
  // v24 (E4): record whether THIS render put any modal/sheet into the DOM, so the
  // next render knows whether the orphan-sweep above could find anything. Cheap
  // substring checks against the same classes the sweep targets — far cheaper
  // than a whole-document querySelectorAll, and only the screen HTML (`html`) plus
  // the three top-level modal strings can contain these.
  _lastRenderHadModal =
    finalHTML.indexOf('modal-backdrop') !== -1 ||
    finalHTML.indexOf('fail-sheet') !== -1 ||
    finalHTML.indexOf('bulk-sheet') !== -1;
  // Toggle body class for selection bar spacing
  if ((state.view === 'overview' && state.selectionMode)
      || (state.view === 'photoManager' && state.photoMgr && state.photoMgr.selecting)
      || (state.view === 'jobManager' && state.jobMgr && state.jobMgr.selecting)
      || (state.view === 'cloudStorage' && state.cloudStore && state.cloudStore.selecting)) {   // V108
    document.body.classList.add('has-selection-bar');
  } else {
    document.body.classList.remove('has-selection-bar');
  }
  // v12: previously toggled body.view-entry here for no-scroll layout.
  // v12.1: rolled back — the 100dvh + overflow:hidden approach caused issues
  // on some devices (notes textarea + keyboard pushing the PASS/FAIL row
  // off-screen, plus inconsistent dvh support). Defensive cleanup: strip the
  // class if it lingered from a previous v12 render, in case a hot-swap
  // mid-session leaves a stale body class.
  document.body.classList.remove('view-entry');
  // v46 (fix): apply the scroll decision made at the top of render(), now that
  // the new view's HTML is in #app (so a restore target exists). Use state.view
  // (not the captured v) because a guard at 935/1216 may have bounced the view
  // to 'sessions' during the build — in that case we want top-of-list, which the
  // 'top'/'restore' handling below still does correctly.
  if (_pendingScrollTop === 'restore' && state.view === 'sessions') {
    const top = state.sessionsScrollTop || 0;
    const sc = document.scrollingElement || document.documentElement;
    if (sc) sc.scrollTop = top;
    window.scrollTo(0, top);
  } else if (typeof _pendingScrollTop === 'number' && state.view === v) {   // V224.1: back where you were on the page
    const sc = document.scrollingElement || document.documentElement;
    if (sc) sc.scrollTop = _pendingScrollTop;
    window.scrollTo(0, _pendingScrollTop);
  } else if (_pendingScrollTop !== 'none') {
    const sc = document.scrollingElement || document.documentElement;
    if (sc) sc.scrollTop = 0;
    window.scrollTo(0, 0);
  }
  // Record the view actually committed this render, for next render's comparison.
  _lastRenderedView = state.view;
  trailSettle();   // V224.1
  bindFocusFields();
  try { listWatch(); } catch (e) { console.error('listWatch failed (non-fatal).', e); }   // V215: after the scroll above
  try { ovBarWatch(); } catch (e) { console.error('ovBarWatch failed (non-fatal).', e); }   // V222
  entryPlaceAfterRender();   // V221
  if (typeof cloudMarkSoon === 'function') cloudMarkSoon();   // V211: worked out after the page is up, never while it is drawn
  if (typeof officeAfterRender === 'function') { try { officeAfterRender(); } catch (e) { console.error('officeAfterRender failed (non-fatal).', e); } }   // V192: fills the open job's panel
  // V112: the unsaved-changes guard reads what this paint put on the page
  // (settings-actions.js). After the DOM is in, before anything focuses.
  if (typeof unsavedAfterRender === 'function') { try { unsavedAfterRender(); } catch (e) {} }
  if (typeof certPanelAfterRender === 'function') { try { certPanelAfterRender(); } catch (e) { console.error('certPanelAfterRender failed (non-fatal).', e); } }   // V204
  if (state.signaturePadOpen) initSignaturePad();   // v34
  // V100: fire the 100 moment's sparks once (render-help.js). Cosmetic — never
  // allowed to break a render.
  if (typeof partyAfterRender === 'function') { try { partyAfterRender(); } catch (e) {} }
  // V123 (1A 3A): put VoiceOver back where it was — the tapped control, the
  // new screen's heading, or a sheet's title (feedback.js). After the scroll
  // decision above (it never scrolls) and BEFORE focusAssetForScan() below, so
  // paired scanner mode still ends with the cursor in the asset box.
  if (typeof focusAfterRender === 'function') { try { focusAfterRender(); } catch (e) {} }
  // v67: paired mode puts the cursor in the asset box so a scan lands with no
  // tap. Last in the render tail on purpose — it must run after the scroll
  // restore above, or focusing would fight it. The function itself bails on
  // every view but 'entry', and on every state where a scan would be refused
  // anyway. typeof-guarded (rule 6).
  if (typeof focusAssetForScan === 'function') { try { focusAssetForScan(); } catch (e) {} }
  // V124 (2A): with an update waiting, every redraw — arriving on the Jobs list,
  // a sheet closing — looks for the safe moment again (boot.js; it waits for the
  // screen to go untouched, so it never reloads under the tap that drew this).
  if (state.updateAvailable && typeof updateTryLater === 'function') { try { updateTryLater(); } catch (e) {} }
}

// v34: attach pointer drawing to the live signature-pad canvas. Created fresh on
// every render the pad is open, so this rebinds each time. Uses Pointer Events
// (one path for finger/stylus/mouse) and touch-action:none (set in CSS) so
// signing never scrolls the page — the key iOS PWA gotchas. Backing store is
// sized to the element's CSS box × devicePixelRatio (capped) for a crisp line;
// the exported PNG is downscaled again by storeSignatureFromSource.
function initSignaturePad() {
  const canvas = document.getElementById('sig-pad-canvas');
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);   // cap at 2 to keep PNG small
  const cssW = Math.max(1, Math.round(rect.width));
  const cssH = Math.max(1, Math.round(rect.height || 160));
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const cx = canvas.getContext('2d');
  cx.scale(dpr, dpr);
  cx.lineWidth = 2.2;
  cx.lineCap = 'round';
  cx.lineJoin = 'round';
  cx.strokeStyle = '#111';

  let drawing = false;
  let lastX = 0, lastY = 0;
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const start = (e) => {
    e.preventDefault();
    drawing = true;
    const p = pos(e);
    lastX = p.x; lastY = p.y;
    // dot for a tap
    cx.beginPath();
    cx.arc(lastX, lastY, 1.1, 0, Math.PI * 2);
    cx.fillStyle = '#111';
    cx.fill();
    if (!state.signaturePadHasInk) {
      state.signaturePadHasInk = true;
      // enable the Save button without a full re-render (which would wipe the canvas)
      const saveBtn = document.querySelector('[data-action="signature-pad-save"]');
      if (saveBtn) saveBtn.removeAttribute('disabled');
    }
  };
  const move = (e) => {
    if (!drawing) return;
    e.preventDefault();
    const p = pos(e);
    cx.beginPath();
    cx.moveTo(lastX, lastY);
    cx.lineTo(p.x, p.y);
    cx.stroke();
    lastX = p.x; lastY = p.y;
  };
  const end = (e) => { if (drawing) { e.preventDefault(); drawing = false; } };

  canvas.addEventListener('pointerdown', start);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', end);
}

// v34: clear the pad canvas in place (no re-render, so the bound handlers + sized
// backing store survive). Resets the ink flag and re-disables Save.
function clearSignaturePad() {
  const canvas = document.getElementById('sig-pad-canvas');
  if (canvas && typeof canvas.getContext === 'function') {
    const cx = canvas.getContext('2d');
    cx.clearRect(0, 0, canvas.width, canvas.height);
  }
  state.signaturePadHasInk = false;
  const saveBtn = document.querySelector('[data-action="signature-pad-save"]');
  if (saveBtn) saveBtn.setAttribute('disabled', '');
}

// v19 (efficiency item 4): fast path for logging on the entry screen.
//
// After a PASS or a Copy-last, the cursor advances to a fresh "new" item and the
// form is reset — but we're still on the entry screen, the header is unchanged,
// and crucially NO modal is open (neither saveItem nor copyLastResult opens one;
// only the FAIL flow does, and that still calls full render()). So instead of
// the full render() — which rebuilds five modal strings that are always empty
// here, runs a whole-document querySelectorAll body-sweep, and re-evaluates the
// update banner — we rebuild ONLY the entry screen's HTML into #app and rebind.
//
// This is behaviour-identical to render() for this specific transition:
//   • The flash overlay lives on <body> (position:fixed), untouched by replacing
//     #app's contents, so visual feedback is unaffected.
//   • renderEntry() already recomputes the progress row, asset/location/type
//     fields, quick-pick grid (incl. Smart Quick Pick ordering), notes block,
//     copy-last label + disabled state, and nav-row disabled states — i.e. every
//     part of the screen that changes after a log.
//   • bindFocusFields() is the same binding pass render() uses.
// If we are NOT on the entry screen for any reason, fall back to a full render()
// so there is never a path where this does something unexpected.
function refreshEntryAfterLog() {
  if (state.view !== 'entry') { render(); return; }
  const sess = activeSession();
  if (!sess) { render(); return; }
  // Defensive: keep the same body-class hygiene render() guarantees, minus the
  // overview selection bar (never relevant on the entry screen).
  document.body.classList.remove('has-selection-bar');
  document.body.classList.remove('view-entry');
  if (typeof focusBeforeRender === 'function') { try { focusBeforeRender(); } catch (e) {} }   // V123
  // V195.1: the update banner stays put — it was dropped after every item logged, and
  // slid back in at the next full redraw.
  app.innerHTML = updateBannerHTML() + renderEntry();
  overlaysCarryOn(app);
  // v24 (E4): the entry screen used to contain no modal/sheet at all, so this
  // was hard-coded false. v62 put the photo strip sheet on this screen, so the
  // flag must now tell the truth or a subsequent render() won't sweep it.
  _lastRenderHadModal = !!state.photoStripOpen;
  bindFocusFields();
  // V123 (2A): an item was just logged — VoiceOver goes to the screen heading,
  // never back onto PASS / FAIL / Copy last (feedback.js says why).
  if (typeof focusAfterRender === 'function') { try { focusAfterRender('logged'); } catch (e) {} }
  // v67: this innerHTML rewrite is what dropped the cursor after every PASS or
  // FAIL, which presented as "the next scan goes nowhere". Paired mode puts it
  // back. typeof-guarded — scanner.js is an optional subsystem (rule 6) and a
  // missing one must never break logging an item.
  if (typeof focusAssetForScan === 'function') { try { focusAssetForScan(); } catch (e) {} }
}
// v20: New Session Client / Site autocomplete. These replace the v19 native
// <datalist> pickers, which were unreliable in iOS PWA mode (frequently showed
// no options at all). They mirror the entry-screen location autocomplete: a
// tappable .suggestions list, filtered live by the typed text.
//
// Client suggestions: all saved client names, optionally filtered by the typed
// substring. An empty field shows the full list (so a tap reveals everything).
// Case-insensitive sort and filter. Capped at 6 to keep the list compact.
function computeNfClientSuggestions(query) {
  const q = suggestKey(query);   // V146 (4A)
  const org = (typeof placesOrgForNew === 'function') ? placesOrgForNew() : '';   // V176 (4A): that business's list only
  const names = org ? placesClientNames(org) : sortedClients().map(c => c.name);
  const matches = q ? names.filter(n => suggestKey(n).includes(q)) : names;
  return matches.slice(0, 6);
}

// Site suggestions: if the typed Client matches a saved client, only that
// client's sites; otherwise every site (so the picker stays useful before a
// client is chosen — the v19 quirk, kept deliberately). De-duped by visible
// name, then filtered by the typed Site substring. Case-insensitive throughout.
function computeNfSiteSuggestions(query) {
  const typedClient = String(state.newForm.clientId || '').trim();
  const org = (typeof placesOrgForNew === 'function') ? placesOrgForNew() : '';   // V176 (4A)
  if (org) {
    const sq = suggestKey(query);
    return placesSiteNames(org, typedClient).filter(n => !sq || suggestKey(n).includes(sq)).slice(0, 6);
  }
  const match = findClientByName(typedClient);
  const list = match ? sitesForClient(match.id) : state.sites.slice();
  const seen = new Set();
  const names = [];
  list.forEach(s => {
    const key = s.name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    names.push(s.name);
  });
  names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  const q = suggestKey(query);   // V146 (4A)
  const matches = q ? names.filter(n => suggestKey(n).includes(q)) : names;
  return matches.slice(0, 6);
}

// v20: the suggestions list HTML for the New Session form. `field` is 'client'
// or 'site'; only renders when that field is the active one and has matches.
// Uses field-specific data-* attributes so the two click handlers never collide.
function nfSuggestionsHTML(field) {
  if (state.nfActiveField !== field || !state.showNfSuggestions) return '';
  if (!state.nfSuggestions.length) return '';
  const attr = field === 'client' ? 'data-nf-client-suggest' : 'data-nf-site-suggest';
  return `<div class="suggestions" id="nf-${field}-suggestions">
    ${state.nfSuggestions.map(s => `<button class="suggestion-item" ${attr}="${escapeHTML(s)}">${escapeHTML(s)}</button>`).join('')}
  </div>`;
}

// V98 (2A): the picked site's notes on the New Job form — read on arrival, before
// the job starts. Resolved read-only, as starting the job will resolve it
// (siteForNames). The form holds inputs, so this is repainted IN PLACE by
// refreshNfSiteNotesOnly() (events.js, as the client or site changes) — never by
// render() (MAP rule 3).
function nfSiteNotesHTML() {
  const org = (typeof placesOrgForNew === 'function') ? placesOrgForNew() : '';   // V176
  const site = (org ? placesFind(org, state.newForm.clientId, state.newForm.site).site : null)
    || ((typeof siteForNames === 'function') ? siteForNames(state.newForm.clientId, state.newForm.site) : null);
  const text = siteNotesOf(site);
  if (!text) return '';
  return `<div class="site-notes-card site-notes-card-static">
      <span class="site-notes-head">${icon('list')} Site notes &middot; ${escapeHTML(site.name)}</span>
      <span class="site-notes-text site-notes-text-full">${escapeHTML(text)}</span>
    </div>`;
}

function refreshNfSiteNotesOnly() {
  const box = document.getElementById('nf-site-notes');
  if (!box) return;
  const html = nfSiteNotesHTML();
  if (box.innerHTML !== html) box.innerHTML = html;
}

// ---- V223 (R125 c1 c2 c3 c6): the top of a page, reading it again, an empty page -------------
// One top for every page but the testing screen, the Overview and the two tabs of Jobs: Back, the
// title large on the left, a blue ? when a tutorial teaches the page, then the page's own buttons.
// `o`: { title, back, backArg, backId, right }: back '' = no way back to press (a menu beside it).
// `how: false`: the page is standing in for another (the access code). ⚠ `right` is HTML already escaped. The ? asks the page on show (tour.js), never the title.
function pageTopHTML(o) {
  const arg = o.backArg ? ` data-arg="${escapeHTML(o.backArg)}"` : '';
  return `<header class="header-row page-top">
      ${o.back ? `<button class="icon-btn"${o.backId ? ` id="${o.backId}"` : ''} data-action="${o.back}"${arg} aria-label="Back">${icon('chevron-left')}</button>` : ''}
      <div class="pt-name"><div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">${escapeHTML(o.title)}</div>${o.how === false ? '' : pageHowHTML()}</div>
      ${o.right || ''}
    </header>`;
}
function pageHowHTML() { return typeof tutShowMeHowHTML === 'function' ? tutShowMeHowHTML(state.view) : ''; }
// The round arrow. It turns while the page is being read, and says when it last was. The page
// under it is repainted in place, so the arrow is told too (pageAgainPaint).
function _pageAgainWords(at) {
  const d = at ? new Date(at) : null;
  return `Read again${d && !isNaN(d) ? ` (last read ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })})` : ''}`;
}
function pageAgainHTML(action, busy, at) {
  const w = _pageAgainWords(at);
  return `<button class="icon-btn page-again${busy ? ' is-busy' : ''}" id="page-again" data-action="${action}" aria-label="${w}" title="${w}">${icon('refresh-cw')}</button>`;
}
function pageAgainPaint(busy, at) {
  const el = typeof document !== 'undefined' ? document.getElementById('page-again') : null;
  if (!el) return;
  el.classList.toggle('is-busy', !!busy);
  const w = _pageAgainWords(at);
  el.setAttribute('aria-label', w);
  el.setAttribute('title', w);
}
// v32: nothing here yet: an icon, a line, what comes next, and a button when there is something
// to do about it. V115: iconName is a Lucide name (icons.js). ⚠ Never for a search or a filter
// that found nothing: that is one grey line, as the page isn't empty.
function emptyStateHTML(iconName, title, body, actionLabel, actionName, id) {
  const btn = (actionLabel && actionName)
    ? `<button class="btn-primary empty-state-action" data-action="${actionName}">${escapeHTML(actionLabel)}</button>`
    : '';
  return `
    <div class="empty-state"${id ? ` id="${id}"` : ''}>
      <div class="empty-state-icon" aria-hidden="true">${icon(iconName)}</div>
      <div class="empty-state-title">${escapeHTML(title)}</div>
      <p class="empty-state-body">${escapeHTML(body)}</p>
      ${btn}
    </div>`;
}

// v43: calibration warning banner for the Sessions screen. Shows ONLY when a
// tester calibration falls due within CAL_DUE_SOON_DAYS (30 days) or is already
// overdue. Otherwise returns '' (no banner) so a healthy cal date adds nothing
// to the screen. Tappable to jump to Settings -> User to update the date.
//
// v66 (decision 5B): checks EVERY saved instrument, not just the one in use, and
// names the offender. ⚠ ONE banner only — worst first, with "+N more" when
// several are due. Two stacked banners on the Sessions screen would be worse than
// the problem they warn about. The ranking lives in worstCalibrationStatus()
// (instruments.js): overdue always beats due-soon, most-overdue first.
function renderCalWarningBanner() {
  const worst = (typeof worstCalibrationStatus === 'function') ? worstCalibrationStatus() : null;
  if (!worst) return '';

  const more = worst.others > 0 ? ` (+${worst.others} more)` : '';
  let cls, label;
  if (worst.status === 'overdue') {
    cls = 'cal-overdue';
    label = `${worst.name} calibration overdue (${worst.days} day${worst.days === 1 ? '' : 's'} ago)${more}`;
  } else if (worst.days === 0) {
    cls = 'cal-due-soon';
    label = `${worst.name} calibration due today${more}`;
  } else {
    cls = 'cal-due-soon';
    label = `${worst.name} calibration due in ${worst.days} day${worst.days === 1 ? '' : 's'}${more}`;
  }
  return `
    <div class="cal-banner ${cls}" role="status">
      <span class="cal-banner-text">${icon('triangle-alert')} ${escapeHTML(label)}</span>
      ${worst.org ? `<button class="cal-banner-action" data-action="testers-open" data-arg="${escapeHTML(worst.org)}">Look</button>` : '<button class="cal-banner-action" data-action="edit-cal-date">Update</button>'}
    </div>
  `;
}

// v56: retest-reminders banner for the Sessions screen. Shows ONLY when the
// feature is on AND at least one tracked job is on the active chase list (overdue
// / due-soon / upcoming, unresolved). Otherwise returns '' so the daily testing
// flow stays clean. Tapping "View" opens the dedicated reminders view. Mirrors
// the calibration banner styling/pattern. The count separates overdue from the
// rest so the urgency reads at a glance.
function renderRetestBanner() {
  // V191 (4A): signed in, the banner is the Retests page's (retests.js) — never an Engineer's.
  if (!retestsByJob()) return typeof retestsBannerHTML === 'function' ? retestsBannerHTML() : '';
  if (!retestShown()) return '';
  const due = activeRetestReminders();
  if (due.length === 0) return '';
  const overdue = due.filter(s => retestStatus(s) === 'overdue').length;
  const cls = overdue > 0 ? 'cal-overdue' : 'cal-due-soon';
  let label;
  if (overdue > 0) {
    label = `${overdue} retest${overdue === 1 ? '' : 's'} overdue` +
      (due.length > overdue ? ` · ${due.length - overdue} due` : '');
  } else {
    label = `${due.length} client${due.length === 1 ? '' : 's'} due for retest`;
  }
  return `
    <div class="cal-banner ${cls}" role="status">
      <span class="cal-banner-text">${icon('bell')} ${escapeHTML(label)}</span>
      <button class="cal-banner-action" data-action="open-retest-reminders">View</button>
    </div>
  `;
}

// The Reports list (every job on this device, to make a certificate from): switched on, and this person's to make.
function jobsReportsMay() {
  return state.reportSettings.enabled && !(typeof businessReportsHidden === 'function' && businessReportsHidden()) && !(typeof simpleHides === 'function' && simpleHides('reports'));
}
// V131's line, with the other notices since V222.
function jobsUnsentHTML() {
  const n = unexportedSessionCount();
  if (!state.sessions.length || !n || state.sessionFilter === 'notdone' || state.sessionsSearchQuery.trim()) return '';
  return `<button type="button" class="export-nudge" id="review-unexported-btn" data-action="review-unexported" aria-label="Show the ${n} job${n === 1 ? '' : 's'} not yet exported">
        <span class="export-nudge-text">${n} job${n === 1 ? '' : 's'} not sent yet</span>
        <span class="export-nudge-cta">Show</span>
      </button>`;
}
// V222 (c5): Sort and the filters, in a sheet drawn with the page (its boxes work the list behind it).
function jobsFilterSheetHTML(boxes, shown) {
  const on = state.sessionFilter !== 'all' || state.lockFilter !== 'all' || !!(typeof businessJobFilter === 'function' && businessJobFilter());
  return `<div class="modal-backdrop" id="jobs-filter-backdrop" data-action="jobs-filter-close" style="z-index:300"></div>
    <div class="bulk-sheet jobs-filter-sheet" style="z-index:301" role="dialog" aria-label="Filter">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header"><button class="cf-clear" data-action="clear-session-filters"${on ? '' : ' disabled'}>Clear</button><h3 class="bulk-sheet-title">Filter</h3><button class="fail-close-btn" data-action="jobs-filter-close" aria-label="Close">&times;</button></div>
      <div class="sheet-scroll">${boxes}</div>
      <button class="btn-primary" id="jobs-filter-done" data-action="jobs-filter-close">Show ${shown} job${shown === 1 ? '' : 's'}</button>
    </div>`;
}
function renderSessions() {
  const nfError = state.newFormError && !(typeof NF_BIZ_ASK === 'string' && state.newFormError === NF_BIZ_ASK) ? `
      <p class="nf-error" role="alert">${escapeHTML(state.newFormError)}</p>
  ` : '';
  const newForm = state.newForm.show ? `
    <div class="card nf-card">
      <h2 class="h2" id="nf-title" tabindex="-1">New job</h2>
      <div class="nf-cols"><div class="nf-where">
      ${typeof businessForHTML === 'function' ? businessForHTML() : ''}
      <label class="label">Client <span class="hint">(optional)</span></label>
      <div class="nf-input-wrap" id="nf-client-wrap">
        <input aria-label="Client (optional)" class="input" id="nf-client" value="${escapeHTML(state.newForm.clientId)}" placeholder="e.g. Acme Ltd" autocomplete="off">
        ${nfSuggestionsHTML('client')}
      </div>
      <label class="label">Site <span class="hint">(optional)</span></label>
      <div class="nf-input-wrap" id="nf-site-wrap">
        <input aria-label="Site (optional)" class="input" id="nf-site" value="${escapeHTML(state.newForm.site)}" placeholder="e.g. Unit 4, Head Office" autocomplete="off">
        ${nfSuggestionsHTML('site')}
      </div>
      <div id="nf-site-notes">${nfSiteNotesHTML()}</div>
      <p class="muted nf-hint" id="nf-place-hint">${typeof placesFormHint === 'function' ? escapeHTML(placesFormHint()) : 'Enter a client, a site, or both — at least one. Type new ones to save them for next time, or pick from your saved list.' + (settingsPageVisible('settingsClients') ? ` Manage them under ${clientsPath()}.` : '')}</p>
      ${nfError}
      </div><div class="nf-what">
      <label class="label">Engineer</label>
      <input aria-label="Engineer" class="input" id="nf-engineer" value="${escapeHTML(state.newForm.engineer || state.engineer)}" placeholder="Your name">
      <label class="label">Job name <span class="hint">(optional)</span></label>
      <input aria-label="Job name (optional)" class="input" id="nf-name" data-input-action="nf-name" value="${escapeHTML(state.newForm.name)}" placeholder="e.g. Annual test 2026">
      <label class="label">Asset number prefix <span class="hint">(optional, e.g. BT)</span></label>
      <input aria-label="Asset number prefix (optional)" class="input" id="nf-prefix" data-input-action="nf-prefix" value="${escapeHTML(state.newForm.prefix)}" placeholder="Leave blank for none">
      <label class="label">Starting asset number <span class="hint">(type 001 to keep leading zeros)</span></label>
      <!-- v60: type="number" REMOVED. A numeric input normalises its own value,
           so '001' was silently rewritten to '1' before the app ever saw it —
           leading zeros could not survive no matter what the code did with them.
           text + inputmode="numeric" keeps the numeric keypad on mobile while
           leaving the typed string intact; pattern="[0-9]*" keeps it numeric. -->
      <input aria-label="Starting asset number" class="input" id="nf-start" data-input-action="nf-start" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" value="${escapeHTML(state.newForm.startNo)}">
      <div class="btn-row">
        <button class="btn-secondary" id="nf-cancel" data-action="nf-cancel">Cancel</button>
        <button class="btn-primary" id="nf-submit" data-action="nf-submit">Start</button>
      </div>
      </div></div>
    </div>
  ` : `
    <div class="sessions-actions-row">
      <button class="btn-primary" id="new-session-btn" data-action="new-session">New job</button>
      ${typeof simpleHides === 'function' && simpleHides('import') ? '' : `<button class="btn-secondary" id="import-session-btn" data-action="import-session">Import CSV</button>`}
    </div>
    <input type="file" id="import-session-file" data-change-action="import-file" accept=".csv,text/csv" style="display:none">
  `;

  // v10: search bar above the sort row. Hidden when there are no sessions OR
  // when the new-session form is open (which dominates the screen anyway).
  // The result-count subtitle gives the user feedback when their query thins
  // out the list — important because the empty-state message otherwise looks
  // like a bug if you don't realise the search is filtering. The dynamic
  // portion (count + sort + list) is wrapped in #sessions-list-area so we can
  // refresh it on every keystroke without re-rendering the input itself,
  // which would lose focus on iOS mid-typing.
  const hasSessions = state.sessions.length > 0;
  const showSearch = hasSessions && !state.newForm.show;
  const searchRow = showSearch ? `
    <div class="sessions-search-row cloud-search-row">
      <input aria-label="Search jobs and items" type="search" class="search-input" id="sessions-search" data-input-action="sessions-search" placeholder="Search jobs and items" value="${escapeHTML(state.sessionsSearchQuery)}" autocomplete="off">
      ${state.sessions.length > 1 ? `<button class="cloud-filter-btn" id="jobs-filter-btn" data-action="jobs-filter" aria-haspopup="dialog">${icon('list-filter')} Filter</button>` : ''}
    </div>
  ` : '';
  const sessionsListArea = `<div id="sessions-list-area">${renderSessionsListAreaHTML()}</div>`;

  // v10: Import conflict dialog — shown when the user picks a CSV whose
  // Site+Date matches an existing session. Three options stacked vertically
  // because the consequences of each differ enough that horizontal grouping
  // would invite mis-tap.
  const importConflict = state.importDialog.conflictOpen ? renderImportConflictModal() : '';
  // v10: Import summary dialog — shown after commit, lists skipped rows (if any)
  // and confirms what happened.
  const importSummary = state.importDialog.summaryOpen ? renderImportSummaryModal() : '';

  // v11: backup reminder banner — sits inline at the top of the Sessions screen
  // when no JSON backup has been exported in the last BACKUP_REMINDER_DAYS
  // days. Two actions: "Export now" runs downloadBackup() (which also stamps
  // lastBackupAt so the banner clears), and "Remind me later" snoozes for 24h.
  // The × control is equivalent to the snooze. Hidden when the new-session
  // form is open or the sessions list is empty.
  const backupBanner = shouldShowBackupReminder() ? renderBackupReminderBanner() : '';

  // v43: tester calibration warning — only present when due within 30 days or overdue.
  const calWarning = renderCalWarningBanner();

  // v56: retest reminders chase banner — only present when the feature is on and
  // a tracked job is due. Sits below the calibration warning.
  const retestBanner = renderRetestBanner();
  if (state.sessionFilter === 'retestdue' && !retestShown()) state.sessionFilter = 'all';   // V191: that filter isn't offered any more

  // V91 (Stage 4, 8A): the tidy-up offer — signed in, once a month at most.
  const tidyBanner = renderTidyBanner();
  // V174 (6A): how many older jobs drifted to the cloud, until × (drift.js, optional).
  let driftBanner = '';
  try { driftBanner = (typeof driftNoteHTML === 'function') ? driftNoteHTML() : ''; } catch (e) { driftBanner = ''; }
  // V100 (Stage 8 part 3): the two in-app reminders — not exported, unlocked.
  const reminderBanners = renderReminderBanners();
  // The lines the Today page shows as well (V193): jobsBanners, below.
  const { version: versionBanner, plan: planBanner, invite: inviteBanner, wait: waitBanner, decided: decidedBanner, left: leftBanner, seat: seatBanner, unreadable: unreadableBanner, storage: storageBanner, held: heldBanner } = jobsBanners();

  let givenGroup = '';   // V185: what this person has been given and not started, above New job (assign.js)
  try { givenGroup = (typeof assignGroupHTML === 'function') ? assignGroupHTML() : ''; } catch (e) { givenGroup = ''; }

  // V93 (4A — O9): signed in, the Jobs screen has two tabs. "In the cloud" is
  // how old jobs are reached once a phone only brings down recent ones (R21):
  // a paid product's everyday screen, so it lives where jobs live, not in
  // Settings. Signed out there is no tab and nothing here changes.
  const signedIn = typeof syncActive === 'function' && syncActive();
  const cloudTab = signedIn && state.jobsTab === 'cloud' && typeof renderCloudJobsHTML === 'function';
  // V192 (office.js): not '' — its menu (the side menu, or V193's bar) has Jobs and My Testing, so no tabs.
  const office = (typeof officeLevel === 'function') ? officeLevel() : '';
  const side = typeof officeMenuSide === 'function' && officeMenuSide(), plain = side && !office;   // V221: the menu has the lists, Settings and the cloud
  const tabNames = jobsTabNames();   // V199 (7): Testing / Business
  // V211 (R115 1A): with two tabs, the tabs ARE the title: two big words, the one showing underlined.
  // The heading itself stays for VoiceOver (V123). Signed out, one list, one title: Jobs.
  const tabbed = signedIn && !office && !side;
  const showing = tabbed || (plain && signedIn) ? (cloudTab ? tabNames.cloud : tabNames.phone) : (office && !cloudTab ? 'My Testing' : 'Jobs');
  const tab = (key, on, words) => `<button class="jobs-tab${on ? ' is-on' : ''}" role="tab" aria-selected="${on ? 'true' : 'false'}" data-action="jobs-tab" data-arg="${key}">${words}</button>`;
  const title = tabbed ? `<h1 class="sr-only" id="screen-title" tabindex="-1">${showing}</h1>
        <div class="jobs-tabs" role="tablist" aria-label="Jobs">${tab('phone', !cloudTab, tabNames.phone)}${tab('cloud', cloudTab, tabNames.cloud)}</div>`
    : `<h1 class="h1" id="screen-title" tabindex="-1">${showing}</h1>`;
  // The certificates button: not where the Business tab has Certificates (certs.js has the way on to this list).
  const reports = jobsReportsMay() && !plain && !(tabbed && tabNames.runs && typeof certsOpen === 'function');
  // The menu down the side has the cloud at its foot (office.js); everywhere else it is up here.
  const mark = (!side && typeof cloudMarkHTML === 'function') ? cloudMarkHTML('') : '';
  const header = `
      <header class="header${tabbed ? ' jobs-head' : ''}">
        ${title}
        <div class="jobs-tools">${reports ? '<button class="icon-btn" id="reports-btn" data-action="open-reports" aria-label="Reports">' + icon('file-text') + '</button>' : ''}${mark}${office || side ? '' : `<button class="icon-btn" id="settings-btn" data-action="open-settings" aria-label="Settings">${icon('settings')}</button>`}</div>
      </header>`;
  if (cloudTab && office && !(state.cloudJobs && state.cloudJobs.selecting)) {
    return officeJobsHTML(versionBanner + planBanner + heldBanner + inviteBanner + waitBanner + decidedBanner + leftBanner + seatBanner + unreadableBanner + storageBanner);
  }
  if (cloudTab) {
    return `
    <div class="screen${office ? ' screen-wide' : ''}${side ? ' jobs-room' : ''}">
      ${header}
      ${versionBanner}
      ${planBanner}
      ${heldBanner}
      ${office === 'mid' ? officeSplitHTML(renderCloudJobsHTML()) : renderCloudJobsHTML()}
    </div>
  `;
  }

  return `
    <div class="screen${side ? ' jobs-room' : ''}">
      ${header}
      ${noticesHTML([versionBanner, planBanner, heldBanner, inviteBanner, waitBanner, decidedBanner, leftBanner, seatBanner, unreadableBanner, storageBanner, calWarning, retestBanner, reminderBanners, backupBanner, tidyBanner, driftBanner, state.newForm.show ? '' : jobsUnsentHTML()])}
      ${givenGroup}
      ${newForm}
      ${searchRow}
      ${sessionsListArea}
      ${renderAssetHistorySheet()}
      ${importConflict}
      ${importSummary}
    </div>
  `;
}

// V193: the lines above the jobs that must be seen wherever PATGo opens — the Jobs screen, and
// the Today page (today.js), which a computer opens on. Moved out of renderSessions unchanged.
function jobsBanners() {
  // V87 (S13): storage getting full — at STORAGE_BANNER_PCT, once a day.
  const storageBanner = renderStorageBanner();
  const unreadableBanner = renderUnreadableBanner();   // V152
  // V127: the plan line — the trial ending (4A), the countdown, the lock (6b).
  // Above the tabs, so it shows on both. plan.js is optional (MAP rule 6).
  let planBanner = '';
  try { planBanner = (typeof planBannerHTML === 'function') ? planBannerHTML() : ''; } catch (e) { planBanner = ''; }
  // V148 (4A): signed out on a phone that has an owner, where an account is
  // required — it keeps working, and says so. The plan line, when there is one,
  // speaks first and carries Sign in itself (plan.js).
  if (!planBanner) {
    try { planBanner = (typeof cloudSignedOutBannerHTML === 'function') ? cloudSignedOutBannerHTML() : ''; } catch (e) { planBanner = ''; }
  }
  // V151 (2A 3A): this PATGo is older than the cloud now needs — syncing has
  // stopped until it is updated. First, above the plan line (sync.js, optional).
  let versionBanner = '';
  try { versionBanner = (typeof syncVersionBannerHTML === 'function') ? syncVersionBannerHTML('jobs') : ''; } catch (e) { versionBanner = ''; }
  // V155 (1A): an invite waiting for this account (business.js, optional).
  let inviteBanner = '';
  try { inviteBanner = (typeof businessInviteBannerHTML === 'function') ? businessInviteBannerHTML() : ''; } catch (e) { inviteBanner = ''; }
  // V157 (1A 4A): moves waiting for this approver; the asker's decided request, once.
  let waitBanner = '', decidedBanner = '';
  try { waitBanner = (typeof businessWaitingBannerHTML === 'function') ? businessWaitingBannerHTML() : ''; } catch (e) { waitBanner = ''; }
  try { decidedBanner = (typeof businessDecidedBannerHTML === 'function') ? businessDecidedBannerHTML() : ''; } catch (e) { decidedBanner = ''; }
  let leftBanner = '';   // V163 (5B): removed from / left a business
  try { leftBanner = (typeof businessDepartedBannerHTML === 'function') ? businessDepartedBannerHTML() : ''; } catch (e) { leftBanner = ''; }
  let seatBanner = '';   // V169 (4B): a paid seat changed by someone else, until Got it
  try { seatBanner = (typeof businessSeatNewsBannerHTML === 'function') ? businessSeatNewsBannerHTML() : ''; } catch (e) { seatBanner = ''; }
  return { version: versionBanner, plan: planBanner, invite: inviteBanner, wait: waitBanner, decided: decidedBanner, left: leftBanner, seat: seatBanner, unreadable: unreadableBanner, storage: storageBanner, held: heldJobsBannerHTML() };
}

// ============== PATGo PWA — v61 — Asset history sheet ==============
// Every job one asset number has appeared in, newest first, in one place.
// Read-only: no inputs, no typing, nothing focusable — so unlike the v60.1 bug
// sheet it is safe for this to be built by a normal render(). There is no caret
// and no keyboard for a re-render to drop.
//
// Rows are tappable and jump to that exact item in that job (decision Q5C).
function renderAssetHistorySheet() {
  if (!state.assetHistorySheetOpen || !state.assetHistoryAsset) return '';
  const asset = state.assetHistoryAsset;
  const { rows, total } = assetHistoryFor(asset);

  // Defensive: the sheet can only be opened from a card that found 2+ jobs, but
  // a session deleted underneath it would leave nothing to show.
  const body = rows.length ? rows.map(r => {
    const it = r.item;
    const isFail = it.result === 'fail';
    const resultChip = `<span class="asset-history-result ${isFail ? 'fail' : 'pass'}">${isFail ? icon('x') + ' FAIL' : icon('check') + ' PASS'}</span>`;
    // A fail reason is stored in the item's notes (that's where pickFailReason
    // puts it), so notes carry it for free — no special case needed.
    const metaBits = [];
    if (it.location) metaBits.push(escapeHTML(it.location));
    if (it.itemType) metaBits.push(escapeHTML(it.itemType));
    const metaLine = metaBits.length
      ? `<div class="asset-history-meta">${metaBits.join(' · ')}</div>` : '';

    // Readings, gated exactly as the CSV and PDF gate them: only when the
    // feature is on AND this item actually carries them. A user who has never
    // touched readings sees a sheet with no trace of the feature.
    let readingsLine = '';
    if (it.readings && jobReadingsOn(state.sessions.find(s => s.id === r.sessionId))) {
      const rd = it.readings;
      const bits = [];
      if (rd.class) bits.push(`Class ${escapeHTML(String(rd.class))}`);
      if (rd.earth) bits.push(`${escapeHTML(String(rd.earth))} Ω`);
      if (rd.insulation) bits.push(`${escapeHTML(String(rd.insulation))} MΩ`);
      if (rd.leakage) bits.push(`${escapeHTML(String(rd.leakage))} mA`);
      if (rd.polarity) bits.push('Polarity ' + icon('check'));
      if (bits.length) {
        readingsLine = `<div class="asset-history-readings">${bits.join(' · ')}</div>`;
      }
    }
    const notesLine = it.notes
      ? `<div class="asset-history-notes">${escapeHTML(it.notes)}</div>` : '';

    return `
      <button type="button" class="asset-history-row" data-action="asset-history-row" data-arg="${escapeHTML(r.sessionId)}|${r.index}">
        <div class="asset-history-row-top">
          <span class="asset-history-date">${escapeHTML(r.date ? formatDate(r.date) : 'No date')}</span>
          ${resultChip}
        </div>
        <div class="asset-history-job">${escapeHTML(r.sessionTitle)}</div>
        ${metaLine}
        ${readingsLine}
        ${notesLine}
      </button>
    `;
  }).join('') : `<p class="multipick-empty">Nothing recorded for this asset number.</p>`;

  const trimmedNote = total > rows.length
    ? `<p class="asset-history-trimmed">Showing the ${rows.length} most recent of ${total} records.</p>`
    : '';

  return `
    <div class="modal-backdrop" id="asset-history-backdrop" data-action="asset-history-close"></div>
    <div class="fail-sheet asset-history-sheet" role="dialog" aria-label="Asset history">
      <div class="fail-sheet-handle"></div>
      <div class="fail-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="fail-sheet-title">Asset ${escapeHTML(asset)}</h3>
        <button class="fail-close-btn" id="asset-history-close" data-action="asset-history-close" aria-label="Close">×</button>
      </div>
      <p class="multipick-sheet-hint">Every time this asset number has been tested. Tap one to open that job.</p>
      ${trimmedNote}
      <div class="asset-history-list sheet-scroll">${body}</div>
    </div>
  `;
}

// v11: the backup-reminder banner body. Shown by renderSessions() above when
// shouldShowBackupReminder() returns true. The message adapts based on
// whether the user has ever backed up:
//   • Never → "You haven't backed up yet. Export a copy to keep your data safe."
//   • Stale → "It's been N days since your last backup."
// V87 (S13, 3A): the phone's storage for this app is 80%+ full. Top of the Jobs
// screen, above calibration, because running out loses work. "Back up" opens the
// Backup page, where the storage meter and "clear old sessions" live; × hides it
// until tomorrow (storageBannerDue / dismissStorageBanner, storage.js).
// V87 (4A): the "not saved" sheet. `full` decides the wording only; either way
// the last change is on screen but not in storage. The backup is built from what
// is in memory (buildBackup, backup.js), so "Back up now" DOES include it.
function renderSaveFailSheet() {
  const f = state.saveFailure;
  if (!f || state.saveFailureDismissed) return '';
  const title = f.full ? 'Storage full \u2014 not saved' : 'Couldn\u2019t save';
  const why = f.full
    ? 'This device has run out of room for PATGo\u2019s data.'
    : 'Something stopped PATGo writing to this device\u2019s storage.';
  return `
    <div class="modal-backdrop" style="z-index:400"></div>
    <div class="bulk-sheet save-fail-sheet" style="z-index:401" role="alertdialog" aria-label="${escapeHTML(title)}">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
        <span class="fail-close-spacer"></span>
      </div>
      <div class="sheet-scroll">
        <p style="margin:0 0 10px">${escapeHTML(why)} <strong>Your last change is on screen but is NOT saved</strong> &mdash; if you close the app now, it will be lost.</p>
        <p class="muted" style="margin:0 0 14px">Back up now: the backup includes what's on screen. Then clear old jobs to make room, and carry on.</p>
      </div>
      <button class="btn-primary" style="width:100%" data-action="save-fail-backup">Back up now</button>
      <div class="btn-row" style="margin-top:10px">
        <button class="btn-secondary" data-action="save-fail-clear">Clear old jobs</button>
        <button class="btn-secondary" data-action="save-fail-close">Close</button>
      </div>
    </div>
  `;
}

// V152 (audit finding 1, 2B): saved data that couldn't be read was set aside
// when PATGo opened (storeGuardBoot, storage.js). First of the phone tab's
// banners — it can mean the jobs list is missing work. "Show me" opens the
// Backup page (the kept copy, snapshots, restore); × hides it until the next
// time something is set aside. Never under the cloud tab: it is this phone's.
function renderUnreadableBanner() {
  let kept = [];
  try { kept = (typeof storeUnreadableBannerDue === 'function' && storeUnreadableBannerDue()) ? storeUnreadableKept() : []; } catch (e) { kept = []; }
  if (!kept.length) return '';
  const work = storeUnreadableHasWork(kept);
  return `
    <div class="backup-banner unreadable-banner" role="alert">
      <div class="backup-banner-body">
        <div class="backup-banner-text">PATGo couldn\u2019t read ${escapeHTML(storeUnreadableWords(kept))} when it opened. ${work ? 'It\u2019s kept safe on this device, untouched \u2014 you can get your work back from a daily snapshot or a backup.' : 'It\u2019s kept safe on this device, untouched, and PATGo went back to its standard setup for it.'}</div>
        <div class="backup-banner-actions">
          <button class="backup-banner-action primary" id="unreadable-open" data-action="unreadable-open">Show me</button>
        </div>
      </div>
      <button class="backup-banner-dismiss" id="unreadable-dismiss" data-action="unreadable-dismiss" aria-label="Hide">\u00d7</button>
    </div>
  `;
}

function renderStorageBanner() {
  if (typeof storageBannerDue !== 'function' || !storageBannerDue()) return '';
  const pct = getStorageStats().pct;
  return `
    <div class="backup-banner storage-banner" role="status">
      <div class="backup-banner-body">
        <div class="backup-banner-text">This device's storage for PATGo is ${pct}% full. Back up, then clear old jobs to make room.</div>
        <div class="backup-banner-actions">
          <button class="backup-banner-action primary" id="storage-banner-open" data-action="storage-banner-open">Back up &amp; clear</button>
        </div>
      </div>
      <button class="backup-banner-dismiss" id="storage-banner-dismiss" data-action="storage-banner-dismiss" aria-label="Dismiss until tomorrow">×</button>
    </div>
  `;
}

// V91 (Stage 4, 8A/9A — O4): one offer, jobs and photos together. Shown on the
// Jobs screen when signed in, something is safe in the cloud and old enough, and
// it hasn't been answered in TIDY_OFFER_DAYS. Review opens Jobs on this phone;
// × waits another month. Either answer stamps TIDY_OFFER_KEY.
function renderTidyBanner() {
  let m = null;
  try { m = (typeof tidyOfferDue === 'function') ? tidyOfferDue() : null; } catch (e) { m = null; }
  if (!m) return '';
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const parts = [];
  if (m.jobs.length) parts.push(`${pl(m.jobs.length, 'old job')}`);
  if (m.photos.length) parts.push(`${pl(m.photos.length, 'old photo')} (${formatBytes(m.photoBytes)})`);
  return `
    <div class="backup-banner tidy-banner" role="status">
      <div class="backup-banner-body">
        <div class="backup-banner-text">Tidy up this device? ${escapeHTML(parts.join(' and '))} ${m.jobs.length + m.photos.length === 1 ? 'is' : 'are'} safe in the cloud and can come off this device.</div>
        <div class="backup-banner-actions">
          <button class="backup-banner-action primary" id="tidy-review-btn" data-action="tidy-review">Review</button>
        </div>
      </div>
      <button class="backup-banner-dismiss" id="tidy-dismiss-btn" data-action="tidy-dismiss" aria-label="Not now">×</button>
    </div>
  `;
}

// V100 (6A): the reminder banners, in the backup banner's shape. Worked out from
// the clock at render (session.js) — nothing is scheduled. Hidden while the New
// Job form is open, like the backup banner.
function renderReminderBanners() {
  if (state.newForm && state.newForm.show) return '';
  let exp = [], unl = [];
  try { exp = (typeof exportReminderDue === 'function') ? exportReminderDue() : []; } catch (e) { exp = []; }
  try { unl = (typeof unlockedReminderDue === 'function') ? unlockedReminderDue() : []; } catch (e) { unl = []; }
  // V115 (1A): the alarm-clock icon sits outside the escaped text — never inside it.
  const one = (cls, text, review, dismiss) => `
    <div class="backup-banner reminder-banner ${cls}" role="status">
      <div class="backup-banner-body">
        <div class="backup-banner-text">${icon('alarm-clock')} ${escapeHTML(text)}</div>
        <div class="backup-banner-actions">
          <button class="backup-banner-action primary" data-action="${review}">Review</button>
        </div>
      </div>
      <button class="backup-banner-dismiss" data-action="${dismiss}" aria-label="Hide until tomorrow">×</button>
    </div>`;
  let out = '';
  if (exp.length) {
    const n = exp.length;
    out += one('reminder-export', `${n} finished job${n === 1 ? ' has' : 's have'} no certificate or CSV yet`, 'remind-export-review', 'remind-export-dismiss');
  }
  if (unl.length) {
    const n = unl.length;
    out += one('reminder-unlocked', `${n} job${n === 1 ? ' isn’t' : 's aren’t'} marked as finished`, 'remind-unlocked-review', 'remind-unlocked-dismiss');
  }
  return out;
}

function renderBackupReminderBanner() {
  let msg;
  if (!state.lastBackupAt) {
    msg = 'No backup saved yet';
  } else {
    const lastMs = Date.parse(state.lastBackupAt);
    const days = Math.floor((Date.now() - lastMs) / (1000 * 3600 * 24));
    msg = `Last backup ${days} day${days === 1 ? '' : 's'} ago`;
  }
  return `
    <div class="backup-banner" role="status">
      <div class="backup-banner-body">
        <div class="backup-banner-text">${escapeHTML(msg)}</div>
        <div class="backup-banner-actions">
          <button class="backup-banner-action primary" id="backup-banner-export" data-action="backup-banner-export">Save one</button>
        </div>
      </div>
      <button class="backup-banner-dismiss" id="backup-banner-dismiss" data-action="backup-banner-dismiss" aria-label="Remind me later">×</button>
    </div>
  `;
}

// V175 (R86 3A): the phone list in month groups, as the Cloud tab does — a
// heading with the month and how many jobs. sortedSessions() keeps unlocked jobs
// above locked ones (v13), so a month can come twice: when both kinds are on the
// list, the locked run's heading says "locked" so the repeat reads clearly.
// V215: { the place in the list: the heading above it }. Each counts its whole month, drawn yet or not.
function phoneListHeads(rows) {
  const heads = {};
  const both = rows.some(r => r.session.locked) && rows.some(r => !r.session.locked);
  const keyOf = (s) => (/^\d{4}-\d{2}/.test(s.date || '') ? s.date.slice(0, 7) : '') + '|' + (s.locked ? 'L' : 'U');
  let at = 0;
  while (at < rows.length) {
    const first = rows[at].session, key = keyOf(first), ym = key.split('|')[0];
    let end = at + 1;
    while (end < rows.length && keyOf(rows[end].session) === key) end++;
    const n = end - at;
    const label = ym ? formatMonthIndex(parseInt(ym.slice(0, 4), 10) * 12 + parseInt(ym.slice(5, 7), 10) - 1) : 'No date';
    heads[at] = `<h3 class="cloud-month phone-month">${escapeHTML(label)} <span class="cloud-month-n">${(both && first.locked) ? '&middot; finished ' : ''}&middot; ${n} job${n === 1 ? '' : 's'}</span></h3>`;
    at = end;
  }
  return heads;
}

// ---- V215 (R119 1A 2A): long lists, drawn as they are reached ------------------------------------
// The Testing list, the Business list and the computer's Jobs table drew every job each time, however
// far below the screen: 0.3 s with 300 jobs on a slow phone, 0.03 s with only what can be seen.
// A list now starts with more than the screen can show (a taller screen starts with more) and the rest
// is added well before it is scrolled to. Nothing to tap.
// ⚠ Only the DRAWING is short. Counts, search, filters, sort, Select and headings are worked out from
//   every job, as before: never read a list back from the page.
// ⚠ A redraw keeps what was already drawn, or the page would jump: how far each list has got is kept
//   here until its key changes (another search, sort or filter) or the Jobs screen is opened afresh.
// ⚠ No IntersectionObserver (an old browser, the test harness): the whole list, as before V215.
const LIST_MIN = 20;          // never fewer than this to start with
const LIST_STEP = 30;         // added at a time
const LIST_AHEAD = '1500px';  // this far before the end comes into view
let _lists = {};              // name: { key, n (drawn), total, piece (place → its markup) }
let _listEye = null;
function listStart() { return Math.max(LIST_MIN, Math.ceil((Number(window.innerHeight) || 0) / 50) + 6); }
function listDraw(name, key, total, piece) {
  const was = _lists[name];
  const n = typeof IntersectionObserver !== 'function' ? total
    : Math.min(total, Math.max(listStart(), was && was.key === key ? was.n : 0));
  _lists[name] = { key, n, total, piece };
  let out = '';
  for (let i = 0; i < n; i++) out += piece(i);
  return out;
}
// Goes right after the last thing drawn; coming near the screen, it brings the next ones.
function listTailHTML(name) {
  const l = _lists[name];
  return l && l.n < l.total ? `<div class="list-more" id="list-more-${name}" data-list="${name}" aria-hidden="true"></div>` : '';
}
function listGrow(name) {
  const l = _lists[name], tail = document.getElementById('list-more-' + name);
  if (!l || !tail) return;
  const to = Math.min(l.total, l.n + LIST_STEP);
  let out = '';
  for (let i = l.n; i < to; i++) out += l.piece(i);
  l.n = to;
  const body = name === 'table' ? document.querySelector('#office-jobs tbody') : null;
  if (body) body.insertAdjacentHTML('beforeend', out); else tail.insertAdjacentHTML('beforebegin', out);
  if (_listEye) _listEye.unobserve(tail);
  if (l.n >= l.total) tail.remove();
  else if (_listEye) _listEye.observe(tail);   // looked at afresh: still near the screen → the next ones too
}
// After every redraw of a list: the old markers are gone with the old markup.
function listWatch() {
  if (_listEye) { _listEye.disconnect(); _listEye = null; }
  if (typeof IntersectionObserver !== 'function') return;
  const tails = document.querySelectorAll('.list-more');
  if (!tails.length) return;
  _listEye = new IntersectionObserver((seen) => {
    seen.forEach((e) => { if (e.isIntersecting) { try { listGrow(e.target.dataset.list); } catch (err) { console.error('More of the list could not be drawn.', err); } } });
  }, { rootMargin: LIST_AHEAD + ' 0px' });
  tails.forEach((el) => _listEye.observe(el));
}
function listForget() { _lists = {}; }

// One job on this device, as the one card (finish.js jobCardHTML). `o`: { certFind (clients.js
// certNeedFinder(), one for the whole list), at, matches: found by a search } and, for another
// page's list, what differs there: { open, lead, extra, btns, cls }.
function phoneJobCardHTML(s, o) {
  const matchedItemIndex = o.at === undefined ? -1 : o.at, itemMatchCount = o.matches || 0;
  const passes = s.items.filter(i => i.result === 'pass').length;
  const fails = s.items.filter(i => i.result === 'fail').length;
  // v89 (Peter, V89 round): photos after pass/fail, with how many are only in
  // the cloud. Nothing at all for a job with no photos.
  const pc = (typeof photoCountsForSession === 'function') ? photoCountsForSession(s) : { total: 0, cloud: 0 };
  const photoMeta = pc.total
    ? `<span class="photo-text">${icon('camera')} ${pc.total}${pc.cloud ? ` (${pc.cloud} in cloud)` : ''}</span>`
    : '';
  // v14: export-status badge in the meta row. V131 (3A 4A): certificates
  // count — jobDoneStatus(). 'exported' → ✓ Exported; 'certificate' →
  // ✓ Certificate; 'modified' → ✓✎ Modified since export; 'reopened' →
  // ✓✎ Reopened since certificate; 'none' → no badge.
  const xStatus = jobDoneStatus(s);
  // V222: the card says what the job has got to; this line only what is worth adding to that.
  const xWords = { exported: 'CSV sent', modified: 'Changed since its CSV was sent', reopened: 'Reopened since its certificate' }[xStatus] || '';
  // v10: when the query only hit item-level fields, show how many items matched
  // and (via data-open-at) jump straight to the first match.
  const itemBadge = matchedItemIndex !== -1
    ? `<div><span class="session-match-badge">${itemMatchCount} match${itemMatchCount === 1 ? '' : 'es'} in items</span></div>`
    : '';
  // v56: retest chase chip — only when the feature is on and this session is
  // on the active chase list. Quiet for everything else so it never clutters.
  const rStatus = retestShown(s) ? retestStatus(s) : null;
  let retestChip = '';
  if (rStatus === 'overdue' || rStatus === 'duesoon' || rStatus === 'upcoming') {
    // V87: month wording, not day counts — a retest is due for a whole month.
    const rCls = rStatus === 'overdue' ? 'retest-chip-overdue'
      : (rStatus === 'duesoon' ? 'retest-chip-soon' : 'retest-chip-upcoming');
    const rLabel = retestChipLabel(rStatus);
    retestChip = `<div class="session-export-row"><span class="retest-chip ${rCls}">${icon('bell')} ${escapeHTML(rLabel)}</span></div>`;
  }
  const openAttr = matchedItemIndex !== -1
    ? `data-action="open-session" data-arg="${escapeHTML(s.id)}" data-open="${escapeHTML(s.id)}" data-open-at="${matchedItemIndex}"`
    : `data-action="open-session" data-arg="${escapeHTML(s.id)}" data-open="${escapeHTML(s.id)}"`;
  // V175 (R86 1B): the Cloud tab's row shape — title and date on one line;
  // items · pass · fail · photos; then the tags (lock / certificate, export
  // status, retest chip). The title is the site alone (the client is the first
  // thing on line 2, as on a cloud row). The pass count stays (1B).
  const split = (typeof splitSiteSnapshot === 'function') ? splitSiteSnapshot(s.site) : { client: '', site: s.site || '' };
  const title = split.site || s.name || s.site || 'Untitled job';
  let clientName = '';
  try { clientName = (typeof clientNameForSession === 'function' ? clientNameForSession(s) : '') || split.client || ''; } catch (e) { clientName = split.client || ''; }
  // V175.2: shown even when it is the same as the title (a job made for a client
  // alone) — as the Cloud tab does. V175 hid it here, so the same job lost its
  // business name on the phone and kept it in the cloud.
  const office = typeof businessCertHidden === 'function' && businessCertHidden(s), reports = !!state.reportSettings.enabled && !office;
  const bits = typeof _syncCertBits === 'function' ? _syncCertBits(_syncCertPicks(s)) : { locked: !!s.locked, certNo: s.certNo || '' };
  if (jobCorrectedSinceCertificate(s) || jobRelockedSinceCertificate(s)) bits.redo = true;
  bits.locked = !!s.locked; bits.noCert = o.certFind(s).none;
  const id = escapeHTML(s.id), noCsv = typeof simpleHidesOnJob === 'function' && simpleHidesOnJob(s, 'csv');   // V181
  const noBin = typeof simpleKeepsJob === 'function' && simpleKeepsJob(s);
  return jobCardHTML({
    cls: `phone-card${s.locked ? ' locked' : ''}${o.cls ? ' ' + o.cls : ''}`, open: o.open || openAttr, lead: o.lead || '', title, date: s.date, client: clientName,
    biz: typeof businessJobTagHTML === 'function' ? businessJobTagHTML(s) : '',   // V197
    counts: jobCountsHTML(s.items.length, passes, fails, photoMeta),
    state: jobStateHTML(bits, office, reports && !o.btns ? { action: 'card-cert', arg: s.id } : null),
    extra: o.extra !== undefined ? o.extra : (xWords ? `<div class="jc-note">${xWords}</div>` : '') + retestChip + itemBadge,
    // The certificate, or the CSV copied where this person makes none.
    btns: o.btns || [reports ? `<button class="icon-btn-sm" data-action="produce-report" data-arg="${id}" aria-label="Certificate" title="Certificate">${icon('file-text')}</button>`
      : noCsv ? '' : `<button class="icon-btn-sm" data-action="copy-session" data-arg="${id}" aria-label="Copy CSV" title="Copy CSV">${icon('clipboard-list')}</button>`,
    noCsv ? '' : `<button class="icon-btn-sm" data-action="export-session" data-arg="${id}" data-export="${id}" aria-label="Share CSV">${icon('share', 'share-icon')}</button>`,
    noBin ? '' : `<button class="icon-btn-sm" data-action="delete-session" data-arg="${id}" data-delete-session="${id}" aria-label="Delete">${icon('trash-2')}</button>`],
  });
}

// v10: The dynamic portion of the Sessions screen — count + sort + list. Built
// as a separate function so we can refresh just this region on every keystroke
// in the search input without re-rendering the input itself (which would lose
// focus + keyboard on iOS).
function renderSessionsListAreaHTML() {
  const sortedAll = sortedSessions();
  const queryTrimmed = state.sessionsSearchQuery.trim();

  // v15: control filters (Status + Lock) apply ONLY when not searching — an
  // active search dominates the list, and the sort/filter controls are hidden
  // in that mode anyway. When searching, the search runs over the full set.
  const filtersActive = !queryTrimmed && (state.sessionFilter !== 'all' || state.lockFilter !== 'all' || !!(typeof businessJobFilter === 'function' && businessJobFilter()));
  const controlFiltered = queryTrimmed
    ? sortedAll
    : sortedAll.filter(sessionMatchesControlFilters);
  const filtered = filteredSessions(controlFiltered, state.sessionsSearchQuery);

  const countHTML = queryTrimmed
    ? `<span class="sessions-search-count">${filtered.length} of ${sortedAll.length} job${sortedAll.length === 1 ? '' : 's'} match</span>`
    : '';

  // v61: cross-session asset history offer. Appears ONLY when what was typed is
  // an exact asset number found in two or more different jobs (decision Q3A) —
  // so searching "kettle" or "Office 1" never offers a "history", because those
  // aren't assets. Sits directly under the match count, above the list, so it
  // reads as an answer to the search rather than as another result.
  const historyOffer = queryTrimmed ? assetHistoryCandidate(queryTrimmed) : null;
  const historyCardHTML = historyOffer ? `
    <button type="button" class="asset-history-card" data-action="asset-history-open" data-arg="${escapeHTML(historyOffer.assetNo)}">
      <span class="asset-history-card-text">
        <span class="asset-history-card-title">${icon('history')} Asset ${escapeHTML(historyOffer.assetNo)}</span>
        <span class="asset-history-card-sub">Tested in ${historyOffer.jobCount} jobs — see the full history</span>
      </span>
      <span class="asset-history-card-cta">View →</span>
    </button>` : '';

  // v15: when a control filter is narrowing the list (and we're not searching),
  // show an "X of Y shown" line so a filtered list never looks like data loss.
  const filterCountHTML = (filtersActive && sortedAll.length > 0)
    ? `<span class="sessions-search-count">${controlFiltered.length} of ${sortedAll.length} job${sortedAll.length === 1 ? '' : 's'} shown <button type="button" class="link-btn" data-action="clear-session-filters">Show all</button></span>`
    : '';

  // v14/v15: "N jobs not yet exported" nudge. V131: a certificate counts
  // (jobIsDone — 1A), and tapping it shows those jobs (2A) — it no longer
  // bulk-exports CSVs. Count is global (independent of the active filter
  // view). Hidden when there are none, the list is empty, while searching (the
  // search count takes the slot), or while it is already the list shown.
  // Sort + filters: only show when there's >1 session AND no active search
  // (the search-result subtitle becomes the more useful contextual cue there).
  // V222 (c5): in the Filter sheet, as on the Business tab. The boxes and what they do are as they were.
  const controls = state.jobsFilterOpen ? jobsFilterSheetHTML(`
    <div class="list-controls">
      <label class="control-field">
        <span class="control-label">Sort</span>
        <select id="sort-select" class="sort-select" data-change-action="sessions-sort">
          <option value="date_desc"${state.sort === 'date_desc' ? ' selected' : ''}>Newest</option>
          <option value="date_asc"${state.sort === 'date_asc' ? ' selected' : ''}>Oldest</option>
          <option value="name_asc"${state.sort === 'name_asc' ? ' selected' : ''}>Name A–Z</option>
          <option value="name_desc"${state.sort === 'name_desc' ? ' selected' : ''}>Name Z–A</option>
        </select>
      </label>
      <label class="control-field">
        <span class="control-label">Status</span>
        <select id="status-filter" class="sort-select" data-change-action="status-filter">
          <option value="all"${state.sessionFilter === 'all' ? ' selected' : ''}>All</option>
          <option value="unexported"${state.sessionFilter === 'unexported' ? ' selected' : ''}>Not exported</option>
          <option value="exported"${state.sessionFilter === 'exported' ? ' selected' : ''}>Exported</option>
          <option value="modified"${state.sessionFilter === 'modified' ? ' selected' : ''}>Modified since</option>
          ${state.sessionFilter === 'notdone' ? `<option value="notdone" selected>Still to export</option>` : ''}
          ${retestShown() ? `<option value="retestdue"${state.sessionFilter === 'retestdue' ? ' selected' : ''}>Retest due</option>` : ''}
          ${(state.sessionFilter === 'remindexport' || (state.reminders && state.reminders.exportAfter && state.reminders.exportAfter !== 'off')) ? `<option value="remindexport"${state.sessionFilter === 'remindexport' ? ' selected' : ''}>Finished, nothing sent</option>` : ''}
        </select>
      </label>
      <label class="control-field">
        <span class="control-label">Finished</span>
        <select id="lock-filter" class="sort-select" data-change-action="lock-filter">
          <option value="all"${state.lockFilter === 'all' ? ' selected' : ''}>All</option>
          <option value="unlocked"${state.lockFilter === 'unlocked' ? ' selected' : ''}>Not finished</option>
          <option value="locked"${state.lockFilter === 'locked' ? ' selected' : ''}>Finished</option>
        </select>
      </label>${typeof businessJobFilterHTML === 'function' ? businessJobFilterHTML() : ''}
    </div>`, controlFiltered.length) : '';

  // V174 (10A): the last 30 days of jobs that drifted to the cloud, under the
  // phone's own — not while searching (the search is this phone's; the Cloud
  // tab searches the cloud). drift.js is optional (MAP rule 6).
  let driftGroup = '';
  if (!queryTrimmed) {
    try { driftGroup = (typeof driftGroupHTML === 'function') ? driftGroupHTML() : ''; } catch (e) { driftGroup = ''; }
  }
  // V185: nor when the office has given this person a job (drawn above New job).
  const given = typeof assignMine === 'function' && assignMine().length > 0;
  let list;
  if (sortedAll.length === 0 && (driftGroup || given)) {
    list = '';   // everything here has drifted: the group below is the list, not "No jobs yet"
  } else if (sortedAll.length === 0 && !state.newForm.show) {
    list = emptyStateHTML('clipboard-list', 'No jobs yet',
      'Start logging appliance tests and they\'ll appear here.',
      'Start your first job', 'new-session');
  } else if (queryTrimmed && filtered.length === 0) {
    list = `<p class="muted">No jobs or items match "${escapeHTML(queryTrimmed)}".</p>`;
  } else if (!queryTrimmed && sortedAll.length > 0 && filtered.length === 0) {
    // v15: there ARE sessions, but the active filters hid them all.
    list = `<p class="muted">No jobs match the current filters.</p>
      <button type="button" class="btn-tertiary" id="clear-filters-btn" data-action="clear-session-filters">Show all jobs</button>`;
  } else {
    // V211: no mark on each job (V91's shield: "That was confusing", Peter). The cloud at the top
    // speaks for all of them, and a tap on it names the ones still to go (cloudmark.js).
    const certFind = certNeedFinder();   // V200
    const card = ({ session, matchedItemIndex, itemMatchCount }) => phoneJobCardHTML(session, { certFind, at: matchedItemIndex, matches: itemMatchCount });
    // V175 (R86 3A): months with counts when sorted by date, not while searching.
    const heads = !queryTrimmed && state.sort !== 'name_asc' && state.sort !== 'name_desc' ? phoneListHeads(filtered) : {};
    const key = JSON.stringify([queryTrimmed, state.sort, state.sessionFilter, state.lockFilter, state.bizFilter || '']);
    list = listDraw('phone', key, filtered.length, (i) => (heads[i] || '') + card(filtered[i])) + listTailHTML('phone');
  }

  // V175 (R86 5A): the search is this phone's; the cloud is one tap away with
  // the same words. Signed in only — signed out there is no cloud tab.
  const cloudSearchLink = (queryTrimmed && typeof syncActive === 'function' && syncActive() && typeof renderCloudJobsHTML === 'function')
    ? `<button type="button" class="cloud-search-link" id="search-cloud-btn" data-action="search-cloud">${icon('cloud')} Search the cloud for &ldquo;${escapeHTML(queryTrimmed)}&rdquo; ${icon('chevron-right', 'share-icon')}</button>`
    : '';

  return `${countHTML}${historyCardHTML}${filterCountHTML}${controls}<div class="sessions-list">${list}</div>${cloudSearchLink}${driftGroup}`;
}

// v10: Partial refresh used by the sessions-search oninput. Replaces only
// #sessions-list-area, leaves the search input intact. v29: row/select events are
// fully delegated (dispatch.js) so there is nothing to rebind after the swap.
function refreshSessionsListAreaOnly() {
  const wrap = document.getElementById('sessions-list-area');
  if (!wrap) return;
  wrap.innerHTML = renderSessionsListAreaHTML();
  listWatch();   // V215
}

// v32: re-render only the settings hub body (search results / category list) so
// the search box keeps focus while typing.
function refreshSettingsHubBodyOnly() {
  const wrap = document.getElementById('settings-hub-body');
  if (!wrap) return;
  wrap.innerHTML = renderSettingsHubBodyHTML();
}

// v10: Conflict dialog body. Sits above the sessions list in a bulk-sheet.
function renderImportConflictModal() {
  const incoming = state.importDialog.pendingSession;
  if (!incoming) return '';
  const existing = state.sessions.find(s => s.id === state.importDialog.conflictExistingId);
  const existingItemCount = existing && Array.isArray(existing.items) ? existing.items.length : 0;
  // V206: a locked job is finished: the file can only be a new one. In an open one, numbers already there are named.
  const shut = !!(existing && existing.locked), twice = shut ? [] : importRepeats(existing, incoming), all = twice.length === incoming.items.length;
  const names = twice.slice(0, 12).map(it => escapeHTML(String(it.assetNo))).join(', ') + (twice.length > 12 ? ` and ${twice.length - 12} more` : '');
  const fresh = incoming.items.length - twice.length;
  return `
    <div class="modal-backdrop" id="import-conflict-backdrop" data-action="import-conflict-cancel" style="z-index:300"></div>
    <div class="bulk-sheet" style="z-index:301" role="dialog" aria-label="Job already exists">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">Job already exists</h3>
        <button class="fail-close-btn" id="import-conflict-cancel" data-action="import-conflict-cancel" aria-label="Cancel">×</button>
      </div>
      <p style="margin:0 0 12px;font-size:0.875rem;line-height:1.5;color:var(--text)">
        A job for <strong>${escapeHTML(incoming.site)}</strong> on <strong>${escapeHTML(formatDate(incoming.date))}</strong> already exists with ${existingItemCount} item${existingItemCount === 1 ? '' : 's'}.${shut ? ' <strong>It&rsquo;s finished</strong>, so nothing can be added to it.' : ''}
      </p>
      ${twice.length ? `<p id="import-repeats" style="margin:0 0 12px;font-size:0.875rem;line-height:1.5;color:var(--text)"><strong>${all ? 'Every asset number in the file is' : `${twice.length} of its asset numbers ${twice.length === 1 ? 'is' : 'are'}`} already in that job:</strong> ${names}.</p>` : ''}
      <p style="margin:0 0 12px;font-size:0.875rem;line-height:1.5;color:var(--text)">
        The imported file has ${incoming.items.length} item${incoming.items.length === 1 ? '' : 's'}. How would you like to import them?
      </p>
      <div class="import-conflict-actions">
        <button class="btn-primary" id="import-conflict-duplicate" data-action="import-conflict-duplicate">${shut ? 'Import as a new job' : 'Import as duplicate (new job)'}</button>
        ${shut || all ? '' : `<button class="btn-secondary" id="import-conflict-merge" data-action="import-conflict-merge">${twice.length ? `Add the other ${fresh} to that job` : 'Merge into existing job'}</button>`}
        ${twice.length ? '<button class="btn-tertiary" id="import-conflict-twice" data-action="import-conflict-twice">Add them all, repeats too</button>' : ''}
        <button class="btn-tertiary" id="import-conflict-cancel2" data-action="import-conflict-cancel">Cancel import</button>
      </div>
    </div>
  `;
}

// v10: Summary dialog body. Confirms what was imported and lists any rows that
// were skipped due to validation errors. Doubles as the success confirmation
// when nothing was skipped (skipped.length === 0).
function renderImportSummaryModal() {
  const sum = state.importDialog.summary;
  if (!sum) return '';
  const modeText = sum.mode === 'merge'
    ? `Merged ${sum.itemCount} item${sum.itemCount === 1 ? '' : 's'} into <strong>${escapeHTML(sum.sessionName)}</strong>.`
    : (sum.mode === 'duplicate'
        ? `Imported ${sum.itemCount} item${sum.itemCount === 1 ? '' : 's'} as a new duplicate of <strong>${escapeHTML(sum.sessionName)}</strong>.`
        : `Imported ${sum.itemCount} item${sum.itemCount === 1 ? '' : 's'} into new job <strong>${escapeHTML(sum.sessionName)}</strong>.`);
  const skippedBlock = (sum.skipped && sum.skipped.length > 0) ? `
    <p style="margin:12px 0 4px;font-size:0.875rem;font-weight:600;color:var(--text)">
      ${sum.skipped.length} row${sum.skipped.length === 1 ? '' : 's'} skipped:
    </p>
    <div class="import-summary-list">
      <ul>
        ${sum.skipped.map(s => `<li>${s.row ? `Row ${s.row}: ${escapeHTML(s.reason)}` : capitalise(escapeHTML(s.reason))}</li>`).join('')}
      </ul>
    </div>
  ` : '';
  return `
    <div class="modal-backdrop" id="import-summary-backdrop" data-action="import-summary-done" style="z-index:300"></div>
    <div class="bulk-sheet" style="z-index:301" role="dialog" aria-label="Import summary">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">Import complete</h3>
        <button class="fail-close-btn" id="import-summary-close" data-action="import-summary-done" aria-label="Close">×</button>
      </div>
      <p style="margin:0;font-size:0.875rem;line-height:1.5;color:var(--text)">${modeText}</p>
      ${skippedBlock}
      <button class="btn-primary" id="import-summary-done" data-action="import-summary-done" style="margin-top:14px">Done</button>
    </div>
  `;
}

// v67: the asset box, extracted from renderEntry() because paired mode gives it
// three moving parts instead of one.
//
// inputmode="none" tells the browser this field is filled by something other
// than the on-screen keyboard. It is what lets paired mode focus the box without
// a keyboard sliding up over the PASS/FAIL buttons — and it works on a phone
// with no scanner attached too, which is what makes the setting safe to leave on
// if the scanner's battery dies mid-job.
//
// v68: THE ⌨ ESCAPE-HATCH BUTTON WAS REMOVED, and the reasoning matters because
// the obvious instinct is to add it back. It removed our own suppression so the
// phone's keyboard could appear — but iOS hides the on-screen keyboard
// system-wide whenever a hardware keyboard is paired, and no web API overrides
// that, so in the case people actually hit (scanner connected, want to type) the
// button could not work and never did. It only helped when the scanner was off
// or out of range, and there is already a better answer for that: turn "Scanner
// paired" off in Settings, which clears the suppression at its source.
//
// The two real answers, both documented on the settings page:
//   scanner connected    → double-click the scanner's own trigger (NETUM C750)
//   scanner off/no signal → Settings → Testing Setup → Barcode Scanner → paired off
//
// ⚠ Do not reintroduce a per-item keyboard toggle without new evidence that iOS
// has changed. `state.scanKeyboardOn` was removed with the button; a toggle that
// cannot work in its main case is worse than no toggle, because it teaches the
// engineer the app is broken rather than the platform is.
function assetFieldHTML() {
  const paired = !!(state.scannerEnabled && state.scannerPaired);
  return `<input aria-label="Asset number" class="input-big" id="f-asset" data-input-action="f-asset"` +
    ` value="${escapeHTML(state.form.assetNo)}"` +
    `${state.scannerEnabled ? ' placeholder="Scan or type"' : ''}` +
    `${paired ? ' inputmode="none"' : ''}>`;
}

// V94 (6): " · 15 at this location" for the item readout — '' while the
// location box is blank. Shared by renderEntry and the in-place refresh below.
function locationCountText() {
  const n = (typeof locationCountInJob === 'function')
    ? locationCountInJob(activeSession(), state.form.location) : null;
  return (n === null) ? '' : ` · ${n} at this location`;
}

// The location is confirmed (blur, a suggestion) without a render — repaint
// just the count, so the keyboard and the rest of the form are untouched.
function refreshLocationCountOnly() {
  const el = (typeof document !== 'undefined') ? document.getElementById('loc-count') : null;
  if (el) el.textContent = locationCountText();
}

// v81.1, decision 3A. A change arrived from the other device for the job that
// is open right now, and was deliberately held back rather than applied under
// the engineer's thumb. Without this line the job simply changes — or vanishes —
// the moment they leave it, which is what Peter hit in testing: a job deleted on
// the other phone sat there looking alive, then disappeared on the way out.
// Says nothing at all unless something really is waiting for THIS job.
function syncWaitingBanner() {
  const w = (state.sync && state.sync.waiting) || null;
  const id = state.activeId;
  if (!id) return '';

  // A clash needing an answer outranks a waiting change: one is a question,
  // the other is just a delay.
  if (typeof syncHeldList === 'function') {
    const held = syncHeldList().find(h => String(h.id) === String(id)), stuck = !!held;
    if (stuck && held.fix) {   // V206: a correction from the office, never "your other device"
      return `<div class="sync-waiting-banner">${syncFixWho(held.fix)} corrected this job. ${held.fix.wait ? 'Your own changes are kept too: they go together when you leave this job.' : 'It clashes with a change you made here. <button class="link-btn" data-action="sync-held-go" data-arg="cloudAccount" style="margin-left:4px;font-weight:600">Choose which to keep</button>'}</div>`;
    }
    if (stuck) {
      return '<div class="sync-waiting-banner">This job was changed on your other device too. '
           + 'Nothing here has changed \u2014 pick which copy to keep. '
           + '<button class="link-btn" data-action="sync-held-go" data-arg="cloudAccount" style="margin-left:4px;font-weight:600">Choose</button></div>';
    }
  }

  if (!w || String(w.id) !== String(id)) return '';
  if (w.kind === 'delete') {
    return '<div class="sync-waiting-banner">Deleted on your other device. '
         + 'It will be removed when you leave this job.</div>';
  }
  // v81.4: the button. Updates only — see syncApplyWaiting(). Disabled while a
  // run is in flight, so a double tap cannot queue a second allowance.
  const busy = !!(state.sync && state.sync.busy);
  return '<div class="sync-waiting-banner">Changes from your other device are waiting. '
       + 'They will apply when you leave this job. '
       + '<button class="link-btn" data-action="sync-apply-waiting"' + (busy ? ' disabled' : '')
       + ' style="margin-left:4px;font-weight:600">' + (busy ? 'Updating\u2026' : 'Update now') + '</button></div>';
}

// V207 (b6): a job changed in two places waits for its person, and only its test screen and a page
// deep in Settings said so. One line on the Jobs list (and Today), and one on the job's Overview,
// each opening the question. A correction that will join by itself (fix.wait) asks nothing.
function heldJobs() {
  if (typeof syncHeldList !== 'function') return [];
  try { return syncHeldList().filter(h => h && (!h.kind || h.kind === 'session') && !(h.fix && h.fix.wait)); } catch (e) { return []; }
}
function _heldName(h) { return h.name || 'One job'; }
function heldJobsBannerHTML() {
  const list = heldJobs();
  if (!list.length) return '';
  const what = list.length === 1 ? `${_heldName(list[0])} was changed in two places. Choose what to keep.` : `${list.length} jobs were changed in two places. Choose what to keep.`;
  return `<div class="cal-banner cal-due-soon" id="held-banner" role="status">
      <span class="cal-banner-text">${icon('triangle-alert')} ${escapeHTML(what)}</span>
      <button class="cal-banner-action" data-action="sync-held-go" data-arg="cloudAccount">Choose</button>
    </div>`;
}
function heldOverviewHTML(sess) {
  return heldJobs().some(h => String(h.id) === String(sess.id)) ? syncWaitingBanner() : '';
}

// V104 (S10): the plain-words note for one over-limit reading (an entry from
// readingsOverLimit, session.js). Earth names the real rule, because the app's
// figure is the engineer's own ceiling, not the CoP limit (2A).
function readingLimitNoteText(o) {
  if (!o) return '';
  if (o.field === 'earth') {
    return 'Over your earth limit of ' + o.limit.toFixed(2) + ' \u03A9. The usual limit is 0.1 \u03A9 plus the lead\u2019s own resistance \u2014 check it before passing.';
  }
  if (o.field === 'insulation') {
    return 'Below the usual minimum of ' + o.limit.toFixed(1) + ' M\u03A9 for Class ' + o.cls + ' \u2014 consider a fail.';
  }
  if (o.field === 'leakage') {
    return 'Over the usual maximum of ' + String(o.limit) + ' mA \u2014 consider a fail.';
  }
  return '';
}

// V104 (S10): update ONE box's limit note in place while typing. The readings
// sheet has inputs, so it must not render (MAP rule 3) — the note element is
// always present (hidden when fine) so this only flips it.
function refreshReadingNote(field) {
  const el = document.getElementById('reading-note-' + field);
  if (!el) return;
  const mode = state.readingsSheetMode === 'fail' ? 'fail' : 'pass';
  const hit = readingsOverLimit(state.readingsDraft, mode).filter(o => o.field === field)[0];
  el.textContent = hit ? readingLimitNoteText(hit) : '';
  el.hidden = !hit;
}

function renderEntry() {
  const sess = activeSession();
  if (!sess) { state.view = 'sessions'; return renderSessions(); }
  if (typeof rulesForJob === 'function') rulesForJob(sess);   // V179: what the job asks for is held from here until the screen is left
  const isExisting = state.cursor < sess.items.length;
  const existing = isExisting ? sess.items[state.cursor] : null;
  const hasLast = sess.items.length > 0;

  // v12: capture and immediately clear the search-jump cursor. The CSS
  // keyframe animation runs once on mount, so we only want to emit the
  // data-search-jump attribute on this single render — subsequent renders
  // (typing, prev/next, etc.) must not re-trigger the flash. Clearing in
  // render rather than bindEvents keeps the timing tight: the attribute
  // is present in the very HTML the browser paints, the animation fires,
  // and state is already cleared by the time the user can interact.
  const flashSearchJump = (state.searchJumpCursor !== null && state.searchJumpCursor === state.cursor);
  state.searchJumpCursor = null;

  // v18: Smart Quick Pick reorders the buttons so the types most often logged at
  // the current Location come first. When the feature is off (default), the
  // location is blank, or nothing matches, this returns state.itemTypes
  // unchanged — same buttons, same order, same count as before. It only ever
  // permutes; it never adds, removes, or hides a button.
  // v20: read the FROZEN row (cached per location). It only recomputes when the
  // confirmed location changes — logging a PASS no longer reshuffles buttons.
  const orderedTypes = sqpRowForLocation(jobItemTypes(sess), state.form.location)   // V177 (2A): the job's preset;
  // V94 (7): Multi Pick tiles on the bottom row (slot 1 right, 2 middle, 3 left).
  // Each takes one of the nine cells, so the preset fills the rest as usual and
  // its LAST types (after Smart Quick Pick's ordering) are the ones that drop
  // off. No tiles assigned → this is V93's grid exactly. The tiles are placed by
  // CSS (.qp-tile-N), so the types flow around them however few there are.
  // ⚠ sess.locked, not isLocked: that const is declared further down (TDZ).
  const tiles = (typeof qpTiles === 'function') ? qpTiles() : [];
  const shownTypes = tiles.length ? orderedTypes.slice(0, Math.max(0, 9 - tiles.length)) : orderedTypes;
  const tileOff = (!!sess.locked || isExisting) ? ' disabled' : '';
  // V123 (4A): every button here carries aria-pressed, so VoiceOver says which
  // type (or tile) is chosen — before, only the colour said so. The in-place
  // repaints keep it in step: dispatch.js 'quick-pick', events.js f-type input,
  // multipick.js qpTileSelect / qpTileSyncDom.
  const quickButtons = shownTypes.map(t => `
    <button class="quick-btn ${state.form.itemType === t ? 'active' : ''}" aria-pressed="${state.form.itemType === t ? 'true' : 'false'}" data-action="quick-pick" data-arg="${escapeHTML(t)}" data-type="${escapeHTML(t)}">${escapeHTML(t)}</button>
  `).join('') + tiles.map(tl => `
    <button class="quick-btn qp-tile qp-tile-${tl.qp} ${state.form.qpTile === tl.qp ? 'active' : ''}" aria-pressed="${state.form.qpTile === tl.qp ? 'true' : 'false'}" data-action="qp-tile" data-arg="${tl.qp}"${tileOff}><span class="qp-tile-plus">${icon('plus')}</span>${escapeHTML(qpTileLabel(tl.slot))}</button>
  `).join('');

  // V213 (2A): on a phone a saved note is ONE line where Add note sits, cut short if it's long;
  // a tap opens the whole of it. form.noteOpen is that tap ('show-notes'); a new form is without it.
  const still = entryStill();
  const noteText = String(state.form.notes || '').replace(/\s+/g, ' ').trim();
  const noteShut = still && !!noteText && !state.form.noteOpen;
  const noteRows = still ? Math.min(6, Math.max(2, String(state.form.notes || '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 38)), 0))) : 2;
  const notesBlock = (extras) => (state.form.showNotes && !noteShut)
    ? `<label class="label">Notes</label>${extras}
       <textarea aria-label="Notes" class="textarea" id="f-notes" data-input-action="f-notes" rows="${noteRows}" placeholder="Optional">${escapeHTML(state.form.notes)}</textarea>`
    : `<button class="notes-toggle" id="show-notes-btn" data-action="show-notes"${noteShut ? ` aria-label="Note: ${escapeHTML(noteText)}. Tap to change it"` : ''}>${icon('pencil')} ${noteShut ? escapeHTML(noteText) : 'Add note'}</button>${extras}`;

  const resultBadge = isExisting && existing.result
    ? `<span class="result-badge ${escapeHTML(existing.result)}">· ${escapeHTML(capitalise(String(existing.result)).toUpperCase())}</span>`
    : '';

  const suggestionsBlock = (state.showSuggestions && state.suggestions.length > 0)
    ? `<div class="suggestions">
        ${state.suggestions.map(s => `<button class="suggestion-item" data-suggest="${escapeHTML(s)}">${escapeHTML(s)}</button>`).join('')}
      </div>`
    : '';

  // v10: location autocomplete — same .suggestions block as item-type, but the
  // entries come from the current session's existing item locations only and
  // use a distinct data-* attribute so the click handler doesn't collide with
  // the item-type one.
  const locationSuggestionsBlock = (state.showLocationSuggestions && state.locationSuggestions.length > 0)
    ? `<div class="suggestions" id="location-suggestions">
        ${state.locationSuggestions.map(s => `<button class="suggestion-item" data-loc-suggest="${escapeHTML(s)}">${escapeHTML(s)}</button>`).join('')}
      </div>`
    : '';

  const lastInfo = hasLast
    ? ` <span class="cl-in">(<span class="cl-name">${escapeHTML(sess.items[sess.items.length - 1].itemType)}</span> · ${escapeHTML(capitalise(String(sess.items[sess.items.length - 1].result || '')))})</span>`
    : '';

  // v62.1: decision 13A said photos must be reachable from the entry form when
  // you tap back into an existing fail. v62.0 shipped the strip sheet on this
  // screen but never gave it a trigger, so there was no way in — the photos were
  // there and unreachable. This is that trigger.
  //
  // Shown ONLY on an existing item whose result is a fail (decision 15A). It
  // also appears at a count of zero, so tapping back into a fail you logged
  // without a photo still lets you add one — the strip's own Add button handles
  // it from there.
  const entryItem = isExisting ? sess.items[state.cursor] : null;
  // v89 (3A): cloud-only photos count too; ☁ when any aren't on this phone.
  const entryPhotoCount = (entryItem && entryItem.result === 'fail' && entryItem.id)
    ? ((typeof photoCountForItemAll === 'function') ? photoCountForItemAll(entryItem.id) : photoCountForItem(entryItem.id)) : 0;
  const entryPhotoCloud = (entryPhotoCount && typeof photoCloudOnlyCountForItem === 'function')
    ? photoCloudOnlyCountForItem(entryItem.id) : 0;
  const showEntryPhotoRow = !!(entryItem && entryItem.result === 'fail' && entryItem.id
    && (typeof photosSupported !== 'function' || photosSupported()));
  const entryPhotoBtn = showEntryPhotoRow ? `
      <button class="entry-photo-btn" id="entry-photo-btn" data-action="photo-strip-open" data-arg="${escapeHTML(entryItem.id)}">
        ${icon('camera')} ${entryPhotoCount ? `Photos (${entryPhotoCount})${entryPhotoCloud ? ' ' + icon('cloud') : ''}` : 'Add a photo'}
      </button>
  ` : '';
  // V99 (4A, 9A): the map pin button, on a SAVED item only — never the fail
  // sheet (the iOS reload trap). Shown on a fail while the switch is on, and on
  // any item that already has a pin whatever the switch says (9A: a pin is part
  // of the job's record — it can always be seen, and so removed). Shares the
  // photo button's row, half width each, so it takes no new space.
  const entryPin = entryItem ? mapPinOf(entryItem) : '';
  const showEntryPin = !!(entryItem && entryItem.id
    && (entryPin || (state.mapPinEnabled && entryItem.result === 'fail')));
  const entryPinBtn = showEntryPin ? `
      <button class="entry-photo-btn entry-pin-btn${entryPin ? ' has-pin' : ''}" id="entry-pin-btn" data-action="map-pin-open" data-arg="${escapeHTML(entryItem.id)}">${icon('map-pin')} ${entryPin ? '///' + escapeHTML(entryPin) : 'Add map pin'}</button>
  ` : '';
  const entryPhotoRow = (entryPhotoBtn && entryPinBtn)
    ? `<div class="entry-aux-row">${entryPhotoBtn}${entryPinBtn}</div>`
    : (entryPhotoBtn || entryPinBtn);
  // V213 (2A): on a phone they are links at the right of the note's line, not a row under PASS.
  // The same ids and actions; "Photos (2)" keeps its count, and a pin says it is there.
  const noteExtras = (still && entryPhotoRow) ? `<div class="note-extras">${showEntryPhotoRow ? `
      <button class="note-link" id="entry-photo-btn" data-action="photo-strip-open" data-arg="${escapeHTML(entryItem.id)}">${icon('camera')} ${entryPhotoCount ? `Photos (${entryPhotoCount})${entryPhotoCloud ? ' ' + icon('cloud') : ''}` : 'Add a photo'}</button>` : ''}${showEntryPin ? `
      <button class="note-link" id="entry-pin-btn" data-action="map-pin-open" data-arg="${escapeHTML(entryItem.id)}" aria-label="${entryPin ? 'Map pin: ' + escapeHTML(entryPin) : 'Add map pin'}">${icon('map-pin')}<span class="nl-word"> ${entryPin ? 'Pinned' : 'Map pin'}</span></button>` : ''}</div>` : '';

  let failSheetInner = '';
  if (state.failModalStage === 'reasons') {
    // v76: the grid scrolls and the "Other…" button is pinned below it. The reason
    // list is USER-EDITABLE (Settings → Fail Reasons), so this grid's height is
    // set by data, not by us — at two columns and 18px of padding a button, a
    // long list runs past the shell's cap and everything after it is lost.
    // ⚠ WHY THE BOUNDARY IS HERE and not around the grid AND the button: "Other…"
    // is the escape hatch for a fail that matches none of the listed reasons, so
    // it is exactly the control a user with a long custom list still needs to
    // reach. Scrolling it away would make a long reason list actively worse than
    // a short one.
    failSheetInner = `
      <div class="fail-reasons-grid sheet-scroll">
        ${jobFailReasons(sess).map(r => `
          <button class="fail-reason-btn" data-action="fail-reason" data-arg="${escapeHTML(r)}" data-reason="${escapeHTML(r)}">${escapeHTML(r)}</button>
        `).join('')}
      </div>
      <button class="fail-other-btn sheet-pin" id="fail-other-btn" data-action="fail-other">Other…</button>
    `;
  } else if (state.failModalStage === 'missing' && typeof rulesFailStepHTML === 'function') {
    failSheetInner = rulesFailStepHTML(sess);   // V179: what the business asks for on a fail
  } else {
    failSheetInner = `
      <button class="fail-other-back" id="fail-other-back" data-action="fail-other-back">${icon('chevron-left')} Back to reasons</button>
      <textarea aria-label="Fail reason, in your own words" class="fail-other-input" id="fail-other-input" data-input-action="fail-other" placeholder="Type reason…" rows="3">${escapeHTML(state.failOtherText)}</textarea>
      <button class="fail-other-save" id="fail-other-save" data-action="fail-other-save">Save fail</button>
    `;
  }

  // v62: the photo row sits BELOW the reason controls and is present on BOTH
  // stages — an "Other…" fail is exactly the unusual kind worth photographing,
  // so losing the button on that stage would be the wrong trade. The strip's
  // container id is what session.js's refreshFailPhotoStrip() targets for its
  // DOM-only update, which is what keeps the "Other…" textarea and its keyboard
  // alive when a photo lands (the v60.1 rule).
  // v76: pinned. This row is the LAST child of the fail sheet on both stages, so
  // it is the first thing a flex column gives up when the grid above it grows.
  // On the "Other…" stage there is nothing above it that can grow, and the pin is
  // harmless there — flex-shrink:0 on a child that was never being shrunk.
  const failPhotoRow = `
    <div class="fail-photo-row sheet-pin">
      <div class="fail-photo-strip" id="fail-photo-strip">${renderFailPhotoStripInner()}</div>
      <input type="file" id="fail-photo-file" data-change-action="fail-photo-file" accept="image/*" style="display:none">
    </div>
  `;

  const failModal = state.failModalOpen ? `
    <div class="modal-backdrop" id="fail-backdrop" data-action="fail-cancel"></div>
    <div class="fail-sheet" role="dialog" aria-label="Why did it fail?">
      <div class="fail-sheet-handle"></div>
      <div class="fail-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="fail-sheet-title">Why did it fail?</h3>
        <button class="fail-close-btn" id="fail-close" data-action="fail-cancel" aria-label="Cancel">×</button>
      </div>
      ${failSheetInner}
      ${failPhotoRow}
    </div>
  ` : '';

  const carriedHint = (!isExisting && state.form.location)
    ? '<span class="hint">(carried from last)</span>'
    : '';

  const progressRow = `
    <div class="progress-row"${flashSearchJump ? ' data-search-jump="1"' : ''}>
      <div class="progress">Item ${state.cursor + 1} ${isExisting ? `of ${sess.items.length}` : '(new)'}${resultBadge}<span class="loc-count" id="loc-count">${locationCountText()}</span></div>
      ${isExisting ? `<button class="del-icon-top" id="del-item-btn" data-action="delete-current-item" aria-label="Delete item" title="Delete item">${icon('trash-2')}</button>` : ''}
    </div>
  `;

  // v8: lock banner sits between the header and the form. When locked, save actions
  // (Pass / Fail / Copy last) are disabled. Editing existing items via the overview
  // is still possible — the lock is a soft guard against accidental new entries.
  const isLocked = !!sess.locked;
  // V147 (2A): "Renumber from here" — only on a logged item (the entry screen
  // parked on it from the Overview), never on a locked job. Opens the Renumber
  // sheet (render-review.js) from this item up to the last (1A).
  const renumberLink = (isExisting && !isLocked && !(typeof simpleHidesOnJob === 'function' && simpleHidesOnJob(sess, 'renumber'))) ? `
      <button type="button" class="renumber-link" id="renumber-from-btn" data-action="renumber-from" aria-label="Renumber from here">Renumber<span class="rn-rest"> from here</span></button>` : '';

  const lockBanner = isLocked ? `
    <div class="lock-banner" role="status">
      <span class="lock-banner-text">${icon('check')} Job finished, no more items</span>
      <button class="lock-banner-action" id="lock-unlock-btn" data-action="unlock-session">Reopen</button>
    </div>
  ` : '';

  const passFailDisabled = isLocked ? 'disabled' : '';
  // V94 (12A): a selected Multi Pick tile greys FAIL — a multi-pick is passes only.
  const failDisabled = (isLocked || state.form.qpTile) ? 'disabled' : '';
  const copyDisabled = (!hasLast || isLocked) ? 'disabled' : '';

  // V94 (8, 16B): with Undo switched on, Copy last shares its row with ↶ Undo
  // (about 70/30), and its label shortens so the item it copies still shows.
  // Undo is ALWAYS drawn while switched on — greyed when there is nothing to
  // undo — so nothing moves under the thumb. Off: the row is V93's exactly.
  // V213 (3A): on a phone Multi Pick is on this row too, and Undo then shows its arrow alone.
  const mpEnabled = jobMultiPick(sess).enabled;   // V177 (7B): the business's, on its jobs
  const multiHere = still && mpEnabled;
  const copyLabel = icon('copy') + (state.undoEnabled || multiHere ? ' Copy last' : ' Copy last result');
  const copyBtnHTML = `<button class="copy-last-btn" id="copy-last-btn" data-action="copy-last" ${copyDisabled}>
        ${copyLabel}${lastInfo}
      </button>`;

  // v16: Multi Pick. Full-width button at the very bottom of the entry screen,
  // shown only when the feature is enabled in Settings. Disabled (like Pass/Fail)
  // when the session is locked. Tapping opens a bottom sheet listing the
  // configured multi-picks; each logs its sequence as PASS in one go.
  // NOTE: must be built AFTER `isLocked` is declared above — the enabled branch
  // references it, and a `const` read before its declaration is a TDZ error.
  const multiPickButton = mpEnabled ? `
    <button class="multipick-btn" id="multipick-btn" data-action="multipick-open" ${isLocked ? 'disabled' : ''}>
      ${icon('plus')} Multi Pick
    </button>
  ` : '';

  const copyUndoRow = (state.undoEnabled || multiHere)
    ? `<div class="copy-undo-row${multiHere ? ' has-multi' : ''}">
        ${copyBtnHTML}
        ${state.undoEnabled ? `<button class="undo-btn" id="undo-btn" data-action="undo-last" aria-label="Undo the last item logged" ${(typeof undoAvailable === 'function' && undoAvailable()) ? '' : 'disabled'}>${icon('undo-2')} <span class="undo-word">Undo</span></button>` : ''}${multiHere ? multiPickButton : ''}
      </div>`
    : copyBtnHTML;

  let multiPickSheet = '';
  if (state.multiPickSheetOpen) {
    const slots = jobMultiPickSlots();
    // v76: scroller. One two-line row per configured multi-pick, and the count is
    // the user's — nothing below it in this sheet, so an overlong list does not
    // hide a button, it just makes the later options unreachable, which is the
    // same bug wearing a quieter face.
    const body = slots.length ? `
      <div class="multipick-list sheet-scroll">
        ${slots.map((s, i) => {
          const seqText = s.items.join(' · ');
          const hasName = !!s.name;
          const main = hasName ? s.name : seqText;
          const sub = hasName ? seqText : `${s.items.length} item${s.items.length === 1 ? '' : 's'}`;
          return `
            <button class="multipick-option" data-action="multipick-fire" data-arg="${i}" data-mp-index="${i}">
              <span class="multipick-option-name">${escapeHTML(main)}</span>
              <span class="multipick-option-seq">${escapeHTML(sub)}</span>
            </button>
          `;
        }).join('')}
      </div>
    ` : `
      <p class="multipick-empty">No multi-picks set up yet. Add them in Settings → Logging → Multi Pick.</p>
    `;
    multiPickSheet = `
      <div class="modal-backdrop" id="multipick-backdrop" data-action="multipick-close"></div>
      <div class="fail-sheet multipick-sheet" role="dialog" aria-label="Multi Pick">
        <div class="fail-sheet-handle"></div>
        <div class="fail-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="fail-sheet-title">Multi Pick</h3>
          <button class="fail-close-btn" id="multipick-close" data-action="multipick-close" aria-label="Cancel">×</button>
        </div>
        <p class="multipick-sheet-hint">Each adds its items as a PASS, in order, using the current location.</p>
        ${body}
      </div>
    `;
  }

  // v47: quick-pick preset switcher. Opened by a long-press on the quick-pick
  // grid (gesture bound in events.js). Lists every item-type preset; tapping one
  // switches the active preset (which 9 buttons show) and closes. Switch only —
  // it never logs. The current preset is ticked. A shortcut at the foot jumps to
  // the Settings preset page to add/edit presets. Built on the same bottom-sheet
  // pattern as Multi Pick.
  let presetSheet = '';
  if (state.presetSheetOpen) {
    const jp = jobPresets(sess), presets = jp.list;   // V177 (2A)
    const presetBody = presets.length ? `
      <div class="preset-switch-list sheet-scroll">
        ${presets.map(p => {
          const isActive = p.id === jp.active;
          const items = Array.isArray(p.items) ? p.items : [];
          const preview = items.slice(0, 4).join(' · ');
          const more = items.length > 4 ? ` +${items.length - 4} more` : '';
          const sub = items.length
            ? `${preview}${more}`
            : 'No items yet';
          return `
            <button class="preset-switch-option${isActive ? ' active' : ''}" aria-pressed="${isActive ? 'true' : 'false'}" data-action="preset-sheet-pick" data-arg="${escapeHTML(p.id)}">
              <span class="preset-switch-tick">${isActive ? icon('check') : ''}</span>
              <span class="preset-switch-text">
                <span class="preset-switch-name">${escapeHTML(p.name || 'Untitled preset')}</span>
                <span class="preset-switch-sub">${escapeHTML(sub)}</span>
              </span>
            </button>
          `;
        }).join('')}
      </div>
      ${(jp.org && !kitMayManage(jp.org)) || (!jp.org && !settingsPageVisible('settingsItems')) ? '' : `<button class="preset-switch-edit sheet-pin" data-action="preset-sheet-edit">${icon('settings')} Edit presets</button>`}
    ` : `
      <p class="multipick-empty">No presets set up yet. Add them in Settings.</p>
    `;
    presetSheet = `
      <div class="modal-backdrop" id="preset-sheet-backdrop" data-action="preset-sheet-close"></div>
      <div class="fail-sheet preset-switch-sheet" role="dialog" aria-label="Switch preset">
        <div class="fail-sheet-handle"></div>
        <div class="fail-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="fail-sheet-title">Switch preset</h3>
          <button class="fail-close-btn" id="preset-sheet-close" data-action="preset-sheet-close" aria-label="Cancel">×</button>
        </div>
        <p class="multipick-sheet-hint">Changes which quick-pick buttons show. It won’t log anything.${jp.org ? ` These are ${escapeHTML(businessLabel(businessList().find(b => b.id === jp.org)))}’s shared presets.` : ''}</p>
        ${presetBody}
      </div>
    `;
  }

  // v77: "Log again ×N". Opened by HOLDING the Copy-last button (gesture in
  // events.js). Adds more copies of the item just logged, for a run of genuinely
  // identical items. Same bottom-sheet pattern as Multi Pick and the preset
  // switcher.
  //
  // V110: the notes preview is the one part that grows from user data — an
  // item's notes have no length limit — so IT is the .sheet-scroll, and the three
  // controls under it are .sheet-pin (MAP rule 14: a sibling below a scroller
  // compresses unless pinned, and the custom box + Add is what a long note would
  // otherwise push off the screen). Until V110 this note said nothing here grows;
  // the buttons, label and input are fixed, but the preview never was. The sheet
  // guard (harness 47) found it. It raises the keyboard for the custom box, so it
  // still inherits the v75 keyboard vars from .fail-sheet without opting out.
  //
  // The preview line is load-bearing, not decoration. This sheet duplicates the
  // source item's notes, which is right for a fail (the reason lives there) and
  // can be wrong for an item-specific pass note — so it shows exactly what is
  // about to be copied and lets the user back out, rather than encoding a rule
  // about which case they are in.
  let repeatSheet = '';
  if (state.repeatSheetOpen && hasLast) {
    const src = sess.items[sess.items.length - 1];
    const srcNotes = String(src.notes || '').trim();
    const notesLine = srcNotes
      ? `<p class="repeat-preview-notes sheet-scroll">Notes copied too: “${escapeHTML(srcNotes)}”</p>`
      : '';
    repeatSheet = `
      <div class="modal-backdrop" id="repeat-backdrop" data-action="repeat-close"></div>
      <div class="fail-sheet repeat-sheet" role="dialog" aria-label="Log again">
        <div class="fail-sheet-handle"></div>
        <div class="fail-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="fail-sheet-title">Log again</h3>
          <button class="fail-close-btn" id="repeat-close" data-action="repeat-close" aria-label="Cancel">×</button>
        </div>
        <p class="multipick-sheet-hint">Adds more copies of <strong>${escapeHTML(src.itemType)} · ${escapeHTML(capitalise(src.result))}</strong>, numbered on from the last one and using the location on the form.</p>
        ${notesLine}
        <div class="repeat-count-grid sheet-pin">
          ${REPEAT_PRESET_COUNTS.map(n => `
            <button class="repeat-count-btn" data-action="repeat-fire" data-arg="${n}">+${n}</button>
          `).join('')}
        </div>
        <label class="label sheet-pin" for="repeat-custom">Or a number (1–${REPEAT_MAX_N})</label>
        <div class="repeat-custom-row sheet-pin">
          <input class="input" id="repeat-custom" type="number" inputmode="numeric" min="1" max="${REPEAT_MAX_N}" placeholder="e.g. 12">
          <button class="btn-primary repeat-custom-add" id="repeat-custom-add" data-action="repeat-fire-custom">Add</button>
        </div>
      </div>
    `;
  }

  // v53: Test Readings sheet. Shown (when the feature is on) after PASS or after
  // a fail reason is picked — see openReadingsSheet(). Class selector at the top
  // drives which measurement rows render. PASS mode shows every applicable field
  // pre-filled (greyed editable placeholders via the value); FAIL mode shows only
  // the box the chosen reason's tag points at (blank), or none for a visual/Other
  // reason. Reuses the .fail-sheet bottom-sheet pattern (reliable on iOS PWA).
  let readingsSheet = '';
  if (state.readingsSheetOpen) {
    const draft = state.readingsDraft || { class: READING_CLASS_DEFAULT, earth: '', insulation: '', leakage: '' };
    const cls = (READING_CLASSES.indexOf(draft.class) !== -1) ? draft.class : READING_CLASS_DEFAULT;
    const mode = state.readingsSheetMode === 'fail' ? 'fail' : 'pass';

    // Which fields to show:
    //   pass → all fields applicable to the class.
    //   fail → only the field the reason's tag points at, IF it's applicable to
    //          the class; a visual/Other reason (tag 'visual') shows none.
    const fields = readingsSheetFields();   // session.js (V179: shared with the check)
    const gapList = state.readingsSheetStage === 'missing' ? readingsSheetGaps() : [];

    const classButtons = READING_CLASSES.map(c => `
      <button class="reading-class-btn ${c === cls ? 'active' : ''}" aria-pressed="${c === cls ? 'true' : 'false'}" data-action="readings-set-class" data-arg="${c}">Class ${c}</button>
    `).join('');

    // V104 (S10): readings definitely outside their usual limit (PASS only).
    const overList = readingsOverLimit(draft, mode);
    const fieldRows = fields.map(k => {
      const meta = READING_FIELD_META[k];
      if (!meta) return '';
      const val = (typeof draft[k] === 'string') ? draft[k] : '';
      const over = overList.filter(o => o.field === k)[0];
      // The note is always in the DOM (hidden when fine) so typing can flip it
      // in place — refreshReadingNote.
      return `
        <label class="reading-field-label">${escapeHTML(meta.label)} <span class="reading-unit">(${escapeHTML(meta.unit)})</span></label>
        <input aria-label="${escapeHTML(meta.label)} (${escapeHTML(meta.unit)})" class="input reading-input" id="f-reading-${k}" data-input-action="f-reading-${k}" value="${escapeHTML(val)}" inputmode="text" autocomplete="off" placeholder="${escapeHTML(meta.passPlaceholder)}">
        <div class="reading-limit-note" id="reading-note-${k}" role="status"${over ? '' : ' hidden'}>${over ? escapeHTML(readingLimitNoteText(over)) : ''}</div>
      `;
    }).join('');

    const noFieldsNote = (fields.length === 0)
      ? `<p class="multipick-sheet-hint">No electrical reading needed for this — just confirm the class and tap ${mode === 'fail' ? 'Save fail' : 'OK'}.</p>`
      : '';

    // v54: polarity checkbox — Class I only (READING_POLARITY_CLASSES). A simple
    // pass/fail tick (correct line/neutral/earth wiring), not a typed value.
    // Toggled via data-action (a tap, full re-render — no input focus to lose).
    // Rendered as a tappable row so the whole label is the hit target on mobile.
    const polarityOn = draft.polarity === true;
    const polarityRow = (READING_POLARITY_CLASSES.indexOf(cls) !== -1)
      ? `<button class="reading-polarity-row${polarityOn ? ' checked' : ''}" data-action="readings-toggle-polarity" role="checkbox" aria-checked="${polarityOn ? 'true' : 'false'}">
          <span class="reading-polarity-box">${polarityOn ? icon('check') : ''}</span>
          <span class="reading-polarity-label">Polarity correct</span>
        </button>`
      : '';

    const title = mode === 'fail' ? 'Fail readings' : 'Readings';
    const okLabel = mode === 'fail' ? 'Save fail' : 'OK';
    const hint = mode === 'pass'
      ? (jobReadingsBlank(activeSession()) ? 'Type in each reading, then tap OK.' : 'Pre-filled with typical pass values — edit if needed, or just tap OK.')
      : 'Record the reading for this failure, then save.';

    readingsSheet = gapList.length ? `
      <div class="modal-backdrop" id="readings-backdrop" data-action="readings-confirm-back"></div>
      <div class="fail-sheet readings-sheet readings-confirm" role="dialog" aria-label="Readings missing">
        <div class="fail-sheet-handle"></div>
        <div class="fail-sheet-header">
          <button class="fail-close-btn" id="readings-confirm-back" data-action="readings-confirm-back" aria-label="Back to readings">${icon('chevron-left')}</button>
          <h3 class="fail-sheet-title">${gapList.length === 1 ? 'One reading missing' : gapList.length + ' readings missing'}</h3>
          <span class="fail-close-spacer"></span>
        </div>
        <p class="rules-ask" id="readings-missing"><strong>${gapList.map(k => k === 'polarity' ? 'Polarity isn’t ticked' : escapeHTML(READING_FIELD_META[k].label) + ' is blank').join('. ')}.</strong> The business asks for ${gapList.length === 1 ? 'it' : 'them'} on this job. Nothing has been saved yet.</p>
        <button class="btn-primary" id="readings-missing-back" data-action="readings-confirm-back">Go back and add ${gapList.length === 1 ? 'it' : 'them'}</button>
        <button class="btn-secondary rules-without" id="readings-without" data-action="readings-without">Save without</button>
      </div>
    ` : (mode === 'pass' && state.readingsSheetStage === 'confirm' && overList.length) ? `
      <div class="modal-backdrop" id="readings-backdrop" data-action="readings-confirm-back"></div>
      <div class="fail-sheet readings-sheet readings-confirm" role="dialog" aria-label="Reading outside the usual limit">
        <div class="fail-sheet-handle"></div>
        <div class="fail-sheet-header">
          <button class="fail-close-btn" id="readings-confirm-back" data-action="readings-confirm-back" aria-label="Back to readings">${icon('chevron-left')}</button>
          <h3 class="fail-sheet-title">${overList.length === 1 ? 'Check this reading' : 'Check these readings'}</h3>
          <span class="fail-close-spacer"></span>
        </div>
        <p class="multipick-sheet-hint">Class ${escapeHTML(cls)} \u2014 ${overList.length === 1 ? 'this reading is' : 'these readings are'} outside the usual limit. Nothing has been saved yet.</p>
        ${overList.map(o => `
          <div class="reading-confirm-row">
            <div class="reading-confirm-head"><span>${escapeHTML((READING_FIELD_META[o.field] || {}).label || o.field)}</span><strong>${escapeHTML(o.value)} ${escapeHTML((READING_FIELD_META[o.field] || {}).unit || '')}</strong></div>
            <div class="reading-confirm-note">${escapeHTML(readingLimitNoteText(o))}</div>
          </div>`).join('')}
        ${(state.form && state.form.qpTile) ? '' : `<button class="btn-danger reading-change-fail-btn" id="readings-change-to-fail" data-action="readings-change-to-fail">Change to FAIL</button>`}
        <button class="reading-ok-btn reading-pass-anyway-btn" id="readings-pass-anyway" data-action="readings-pass-anyway">Save as PASS anyway</button>
      </div>
    ` : `
      <div class="modal-backdrop" id="readings-backdrop" data-action="readings-cancel"></div>
      <div class="fail-sheet readings-sheet" role="dialog" aria-label="Test readings">
        <div class="fail-sheet-handle"></div>
        <div class="fail-sheet-header">
          <button class="fail-close-btn" id="readings-cancel" data-action="readings-cancel" aria-label="Cancel">${icon('chevron-left')}</button>
          <h3 class="fail-sheet-title">${title}</h3>
          <span class="fail-close-spacer"></span>
        </div>
        <p class="multipick-sheet-hint">${hint}</p>
        <label class="reading-field-label">Equipment class</label>
        <div class="reading-class-row">${classButtons}</div>
        ${fieldRows}
        ${polarityRow}
        ${noFieldsNote}
        <button class="reading-ok-btn" id="readings-ok" data-action="readings-commit">${okLabel}</button>
      </div>
    `;
  }

  // V196: .en-* only group what was already here, in the order it was in; with no en-fill on
  // <body> they do nothing at all (session.js applyEntryFill, styles.css).
  return `
    <div class="screen entry-screen">
      <header class="header-row">
        <button class="icon-btn" id="sessions-btn" data-action="go-sessions" aria-label="Back">${icon('chevron-left')}</button>
        <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">${escapeHTML(sess.site || sess.name)}</div>
        <button class="icon-btn" id="overview-btn" data-action="go-overview" aria-label="Overview">${icon('layout-grid')}</button>
      </header>

      ${lockBanner}
      ${syncWaitingBanner()}
      ${progressRow}
      ${(isExisting && typeof rulesEntryHTML === 'function') ? rulesEntryHTML(sess, existing) : ''}

      <div class="en-cols"><div class="en-form"><div class="en-det">
      <label class="label">Asset number</label>
      ${assetFieldHTML()}${renumberLink}

      <label class="label">Location ${carriedHint}</label>
      <div class="location-input-wrap">
        <input aria-label="Location" class="input-big" id="f-location" value="${escapeHTML(state.form.location)}" placeholder="e.g. Office 1">
        ${locationSuggestionsBlock}
      </div>
      </div><div class="en-type">
      <label class="label">Item type</label>
      <div class="quick-grid" id="quick-grid">${quickButtons}</div>
      </div><div class="en-more">
      <div class="custom-type-wrap">
        <input aria-label="Item type, or type your own" class="input" id="f-type" value="${escapeHTML(state.form.itemType)}" placeholder="…or type custom" autocomplete="off" style="margin-top:8px">
        ${suggestionsBlock}
      </div>

      ${still ? `<div class="note-line">${notesBlock(noteExtras)}</div>` : notesBlock('')}
      </div></div><div class="en-act">
      ${entryLastHTML(sess)}
      <div class="pass-fail-row">
        <button class="pass-btn" id="pass-btn" data-action="log-pass" ${passFailDisabled}><span class="icon">${icon('check')}</span>PASS</button>
        <button class="fail-btn" id="fail-btn" data-action="log-fail" ${failDisabled}><span class="icon">${icon('x')}</span>FAIL</button>
      </div>

      ${still ? '' : entryPhotoRow}

      ${copyUndoRow}

      <div class="nav-row">
        <button class="nav-btn" id="prev-btn" data-action="cursor-prev" ${state.cursor === 0 ? 'disabled' : ''}>${icon('chevron-left')} Prev</button>
        <button class="nav-btn" id="skip-new-btn" data-action="skip-new" ${!isExisting ? 'disabled' : ''}>${icon('skip-forward')} New</button>
        <button class="nav-btn" id="next-btn" data-action="cursor-next" ${state.cursor >= sess.items.length ? 'disabled' : ''}>Next ${icon('chevron-right')}</button>
      </div>

      ${multiHere ? '' : multiPickButton}
      </div></div>

      ${failModal}
      ${multiPickSheet}
      ${presetSheet}
      ${repeatSheet}
      ${readingsSheet}
      ${renderPhotoStripSheet()}
      ${renderMapPinSheet()}
    </div>
  `;
}

// V99.1: shown in the pin sheet when the what3words app didn't open.
function mapPinNoAppHTML() {
  return `<p class="muted map-pin-noapp-text">Didn\u2019t open? The what3words app may not be on this device. Get it from the App Store, or use the website &mdash; it opens in a panel: tap <strong>Done</strong> to come back.</p>
        <button class="link-btn map-pin-web" id="map-pin-web" data-action="map-pin-w3w-web">Use the what3words website</button>`;
}

// V99: the map pin sheet (entry screen). Has an input → never re-rendered while
// open except from state (MAP rule 3): the typing lives in state.mapPinSheet.text.
// Item named from the open sheet's own ids, so a pull that replaced the job
// object meanwhile still finds it.
function renderMapPinSheet() {
  const sh = state.mapPinSheet;
  if (!sh) return '';
  const sess = state.sessions.find(s => s && s.id === sh.sessionId);
  const it = (sess && Array.isArray(sess.items)) ? sess.items.find(x => x && x.id === sh.itemId) : null;
  const had = it ? mapPinOf(it) : '';
  const label = it ? [it.assetNo, it.itemType].filter(Boolean).join(' \u00b7 ') : '';
  return `
      <div class="modal-backdrop" id="map-pin-backdrop" data-action="map-pin-cancel" style="z-index:300"></div>
      <div class="bulk-sheet map-pin-sheet" style="z-index:301" role="dialog" aria-label="Map pin">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">${icon('map-pin')} Map pin</h3>
          <button class="fail-close-btn" id="map-pin-cancel" data-action="map-pin-cancel" aria-label="Cancel">×</button>
        </div>
        <p class="muted" style="margin:0 0 10px">${label ? escapeHTML(label) + '. ' : ''}Open what3words, copy the three words for where this item is, then come back and paste them here.</p>
        <button class="btn-secondary map-pin-w3w" id="map-pin-w3w" data-action="map-pin-w3w">Open the what3words app</button>
        <div id="map-pin-noapp">${sh.noApp ? mapPinNoAppHTML() : ''}</div>
        <div class="map-pin-input-row">
          <input aria-label="what3words address" class="input map-pin-input" id="map-pin-input" data-input-action="map-pin-text" value="${escapeHTML(sh.text || '')}" placeholder="///filled.count.soap" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" maxlength="200">
          <button class="btn-secondary map-pin-paste" id="map-pin-paste" data-action="map-pin-paste">Paste</button>
        </div>
        <div class="map-pin-error" id="map-pin-error" role="alert"></div>
        <p class="muted map-pin-where">Shows on the Overview, prints with this fail under Remedial actions, and goes in the Map pin CSV column.</p>
        <button class="btn-primary" id="map-pin-save" data-action="map-pin-save" style="margin-top:12px">Save</button>
        ${had ? '<button class="link-btn danger map-pin-remove" id="map-pin-remove" data-action="map-pin-remove">Remove map pin</button>' : ''}
      </div>`;
}

