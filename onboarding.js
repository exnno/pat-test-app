/*!
 * PATGo PWA
 * v70 (August 2026); V225 (December 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== PATGo PWA — First-time setup ==============
// V225 (R125, r6c): two short pages in place of the six-step sheet (V33, V42, V45):
//   1 what goes on your certificates (name, company, logo)
//   2 your tester (make, model, when it was calibrated), then the first job or the practice one
// The first page of all (sign in, create an account) is cloud.js startShows + render-help.js
// renderAccountWall. Somebody who already has an account never comes here: theirs is in the cloud
// (cloud.js startLanded). Importing a setup file is in Settings → Data → Export / Import Setup.
//
// ⚠ captureWizardStep() is the last legacy writer of the instrument flat mirror (MAP rule 7) and must
//   keep calling adoptMirrorIntoInstruments().
// ⚠ The pages have boxes in them. render() keeps what is typed when it redraws one (render-core.js
//   _firstPageDraw), so a sync or a plan arriving never empties them.
//
// ONBOARD_KEY is unchanged since V33, so nobody already past setup sees it again.
const WIZARD_LAST_STEP = 2;

// Is the first page of all due (sign in, create an account)? What it is: cloud.js, "the first page".
function startShows() {
  try {
    if (cloudWallShows()) return true;
    const c = state.cloud || {};
    if (c.status === 'signed-in') return !!(state.startPw && c.pwOpen);   // a forgotten password still being chosen
    if (!cloudAvailable() || state.onboardedV33Seen || state.startSkipped) return false;
    return !(state.migrationPrompt && state.migrationPrompt.show) && !cloudOwner() && !cloudOwnerHeld();
  } catch (e) { return false; }   // no cloud.js (it is optional): straight to setup
}

// Setup is the page on show: a blank device past the first page, signed in or not.
function setupShows() {
  return !state.onboardedV33Seen && !(state.migrationPrompt && state.migrationPrompt.show) && !startShows();
}

// What this page's boxes hold, into state: before moving either way, and before a logo is added.
// Each lookup is guarded, so it is safe on either page.
function captureWizardStep() {
  const val = (id) => { const el = document.getElementById(id); return el && typeof el.value === 'string' ? el.value.trim() : null; };
  const name = val('wizard-engineer'), co = val('wizard-company');
  if (name !== null) { state.engineer = name; state.newForm.engineer = name; }
  if (co !== null && state.reportSettings) state.reportSettings.companyName = co;
  const make = val('wizard-make'), model = val('wizard-model'), cal = val('wizard-caldate');
  if (make === null && model === null && cal === null) return;
  if (make !== null) state.testerMake = make;
  if (model !== null) state.testerModel = model;
  if (cal !== null) state.calDate = cal;
  adoptMirrorIntoInstruments();   // v66: or the next sync of the mirror discards it
}

// V112 (5A): someone who has just set the phone up has no "previous version" —
// the What's new sheet straight after setup describes changes to an app they
// have never used. Finishing, skipping or signing in counts as having seen this
// version's. (It also frees the barcode scanner, which stays off while that
// sheet is unseen — scanner.js.) typeof-guarded like storage.js.
function markWelcomeSeenAtSetup() {
  state.welcomeSeen = true;
  try { if (typeof WELCOME_KEY === 'string') localStorage.setItem(WELCOME_KEY, '1'); } catch (e) {}
}

// Setup is behind them, on this device, for good. No save() and no draw: see startLanded's ⚠.
function onboardingDone() {
  state.onboardedV33Seen = true;
  try { localStorage.setItem(ONBOARD_KEY, '1'); } catch (e) { /* asked again next time */ }
  state.wizardStep = 1;
  state.startSkipped = '';
  state.wizardReportsOn = true;   // V112: the default for the next new setup
  markWelcomeSeenAtSetup();       // V112 (5A)
}

// Finished or skipped: into the app. A new account's welcome (its trial, V144) comes after, or after
// the practice (tour.js closeTour).
function finishOnboarding(withTour) {
  onboardingDone();
  state.view = 'sessions';
  render();
  if (withTour) openTour();
  else if (typeof cloudMaybeWelcome === 'function') cloudMaybeWelcome();
}

// Skip leaves setup there and then. What an earlier page took is already saved.
function skipOnboarding() {
  finishOnboarding(false);
}

// Page 1's Next. It is about certificates, so it switches them on (V112 4A) in the newest look
// (V204 4A), unless setup is being run again by somebody who has them off.
function wizardNextStep() {
  captureWizardStep();
  if (state.wizardStep === 1 && state.reportSettings) {
    if (state.wizardReportsOn && typeof certLookFirst === 'function') certLookFirst(state.reportSettings, state.reportSettings.enabled);
    state.reportSettings.enabled = !!state.wizardReportsOn;
    saveReportSettings();   // ⚠ as well as save(): this is what tells the cloud, and so the next device
  }
  save();   // the lot: closing PATGo on page 2 loses nothing
  if (state.wizardStep < WIZARD_LAST_STEP) state.wizardStep += 1;
  render();
}

// Back from page 2 to page 1; from page 1 to the first page, for somebody not signed in who came
// from there ("Use it without an account").
function wizardBack() {
  captureWizardStep();
  if (state.wizardStep > 1) state.wizardStep -= 1;
  else if (state.startSkipped === true) state.startSkipped = '';
  render();
}

// Page 2's two buttons: "Start your first job", or the practice.
function wizardFinishFresh(withTour) {
  captureWizardStep();
  save();
  finishOnboarding(!!withTour);
}

// "Run first-time setup again" (Settings → Data → Export / Import Setup). The two pages only: whoever
// taps it is already past the first page.
function restartOnboarding() {
  state.onboardedV33Seen = false;
  localStorage.removeItem(ONBOARD_KEY);
  state.wizardStep = 1;
  state.startSkipped = 'again';
  // V112 (4A): certificates stay as this device has them.
  state.wizardReportsOn = !!(state.reportSettings && state.reportSettings.enabled);
  render();
}

// ---------- The two pages ----------
// Whole pages like the first one (.start-page, styles.css), drawn by render() in place of everything
// else. ids wizard-…: captureWizardStep reads them.
function renderSetup() {
  const two = state.wizardStep >= 2, rs = state.reportSettings || {};
  const back = two || state.startSkipped === true
    ? `<button class="icon-btn" id="wizard-back" data-action="wizard-back" aria-label="Back">${icon('chevron-left')}</button>` : '';
  const again = state.startSkipped === 'again';
  const box = (id, label, value, more) => `
        <label class="label" for="${id}">${label}</label>
        <input class="input" id="${id}" value="${escapeHTML(value || '')}" ${more}>`;
  const body = !two ? `
        <h1 class="start-title" id="screen-title" tabindex="-1">What goes on your certificates?</h1>
        <p class="start-lead">You can change all of this later.</p>
        ${box('wizard-engineer', 'Your name', state.engineer, 'type="text" autocomplete="name" placeholder="e.g. Sam Taylor"')}
        ${box('wizard-company', 'Company name', rs.companyName, 'type="text" autocomplete="organization" placeholder="e.g. Taylor Electrical"')}
        <p class="label" id="wizard-logo-label">Logo</p>
        <input type="file" id="report-logo-file" data-change-action="report-logo-file" accept="image/png,image/jpeg" style="display:none">
        ${rs.logo ? `<div class="setup-logo"><img src="${escapeHTML(rs.logo)}" alt="Your logo"><button class="link-btn" id="wizard-logo-off" data-action="report-logo-remove">Remove logo</button></div>`
          : `<button class="btn-secondary setup-logo-add" id="wizard-logo-add" data-action="report-logo-pick">Add your logo</button>`}` : `
        <h1 class="start-title" id="screen-title" tabindex="-1">Which tester do you use?</h1>
        <p class="start-lead">It goes on your certificates with its calibration date. If you have more than one, add the rest in Settings.</p>
        ${box('wizard-make', 'Make', state.testerMake, 'type="text" autocomplete="off" placeholder="e.g. Seaward"')}
        ${box('wizard-model', 'Model', state.testerModel, 'type="text" autocomplete="off" placeholder="e.g. Apollo 600"')}
        ${box('wizard-caldate', 'Last calibrated', state.calDate, 'type="date"')}`;
  const foot = !two ? `
        <p class="start-note">Next: your tester and its calibration date.${again ? '' : ' Then your first job, or the practice one.'}</p>
        <button class="btn-primary" id="wizard-next" data-action="wizard-next">Next</button>` : again ? `
        <button class="btn-primary" id="wizard-finish" data-action="wizard-finish">Done</button>` : `
        <button class="btn-primary" id="wizard-finish" data-action="wizard-finish">Start your first job</button>
        <button class="btn-secondary" id="wizard-finish-tour" data-action="wizard-finish-tour">Try the practice job</button>
        <p class="start-note">The practice job takes a few minutes on the real testing screen. Nothing in it is saved.</p>`;
  return `
    <div class="screen start-page" id="setup-page">
      <div class="setup-top">${back}<span class="setup-step">${two ? 2 : 1} of 2</span><button class="link-btn" id="wizard-skip" data-action="wizard-skip">Skip</button></div>
      <div class="start-body">${body}
      </div>
      <div class="start-foot">${foot}
      </div>
    </div>`;
}
