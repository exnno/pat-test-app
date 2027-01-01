/*!
 * PATGo PWA
 * v86 (September 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== PATGo PWA — v73 — Render: help, about & cloud-prep ==============
// Split out of render-settings.js in v73. Byte identical to the v72 source at
// extraction time, proved by reassembly; the only deliberate content change made
// after that proof was rolling the About changelog forward to V73.
//
// What lives here: the About page (and its rolling changelog), the Glossary
// (page + GLOSSARY_GROUPS data), the Contact page, the bug-report sheet markup,
// and the three cloud pages (v85: reached from Settings → Cloud, behind an
// access code — renderCloudLocked below; the V43 About long-press is gone).
//
// WHY THIS SEAM. These are the read-only reference and help screens: they show
// text, they own no settings, and none of them writes anything. That is what
// makes them separable from the rest of Settings, where every page is bound to a
// write handler in settings-actions.js.
//
// COUPLING TO KNOW ABOUT — reads BOTH ways across the split:
//   - every page here calls renderSettingsSubHeader(), which STAYED in
//     render-settings.js (same one-way shape as v72's photo helpers);
//   - the Settings hub in render-settings.js links to these pages through
//     SETTINGS_PAGE_META (data.js), not through direct calls.
//
// ⚠ Reached only through render()'s dispatcher in render-core.js — NOT through
// the dispatch.js ACTIONS table. The harness's generic action guard (09d) is
// therefore blind to a page lost from here; 09r–09v drive render() per view and
// look for a marker string instead. Never smoke-test one of these with a
// `html.length` check: the first-run wizard paints ~1.5 KB over the top of any
// screen, so a length check goes green on a view that never rendered.
//
// Declares ONE top-level binding, `GLOSSARY_GROUPS`, read only inside a function
// body — so this file's load position is free. It sits after render-settings.js
// purely for readability.

// V224 (w2): what PATGo is and who's behind it. What's new and Privacy have pages of their own; setting up
// again is with Export / Import Setup, Reload with Contact. How long it takes to open is on Diagnostics.
// ⚠ Seven taps on the logo open the hidden self-test, and its end has the way to Diagnostics (w2b). Hidden on
//   purpose: never in Help, About or What's new.
function renderSettingsAbout() {
  const tag = typeof cloudVersionTag === 'function' ? cloudVersionTag() : '';
  return `
    <div class="screen" id="about-page">
      ${renderSettingsSubHeader('About')}
      <div class="about-hero">
        <div id="about-title" class="about-title-tap about-logo" data-action="about-title-tap">${patgoLogoHTML()}</div>
        <p class="about-say">The fast way to log PAT tests on site, with or without signal, and hand over the certificate before you leave.</p>
        <p class="muted">Made in the UK by a working PAT engineer.</p>
      </div>
      <div class="set-list">
        ${setRowHTML({ title: 'What’s new', sub: `${APP_VERSION}, December 2026`, id: 'about-news', action: 'settings-page', arg: 'settingsNews' })}
        ${setRowHTML({ title: 'Privacy', sub: 'Where your work is kept, and who sees it', id: 'about-privacy', action: 'settings-page', arg: 'settingsPrivacy' })}
        ${setRowHTML({ title: 'Contact', sub: 'hello@patgo.co.uk', id: 'about-contact', action: 'settings-page', arg: 'settingsContact' })}
      </div>
      <p class="settings-footer">PATGo ${APP_VERSION}${tag} · © 2026 Peter Birchley</p>
    </div>
  `;
}

// v8: rolling 3-version changelog, on a page of its own since V224. V227: V227 on top, V224 dropped.
function renderSettingsNews() {
  return `
    <div class="screen">
      ${renderSettingsSubHeader('What’s New')}
      <div class="info-card set-prose">
        <h3 class="about-title-tap" data-action="about-new-tap">The latest versions</h3>

        <p><strong>V227</strong> &middot; December 2026</p>
        <p class="muted">If PATGo goes wrong while you&rsquo;re signed in, it tells us by itself, without saying who you are, so faults get fixed sooner. The message says so, and offers a way to tell us more. What&rsquo;s sent, and the switch to turn it off, are in Settings &rarr; Help &rarr; About &rarr; Privacy.</p>

        <p><strong>V226</strong> &middot; December 2026</p>
        <p class="muted">The words in a certificate&rsquo;s tables are darker, so they print clearly, and the foot no longer carries PATGo&rsquo;s version number. Nothing else on a certificate has moved. On the testing screen, messages show above the Asset number box in place of over Prev, New and Next. The email a business&rsquo;s owner gets when the paid seats change is laid out clearly, with the new total.</p>

        <p><strong>V225</strong> &middot; December 2026</p>
        <p class="muted">Opening PATGo for the first time starts with creating an account or signing in. Sign in has a page of its own, and if you already have an account your name, testers, certificate settings and recent jobs come down by themselves. Setting up a new account is two short pages. A setup file is imported from Settings &rarr; Data &rarr; Export / Import Setup.</p>
      </div>
    </div>
  `;
}

// V141 (Stage 12, C — 3A): a short summary of the privacy policy, which lives on the website (PRIVACY_URL,
// config.js) and opens in the browser. Keep the two saying the same thing: change the policy, change this.
function renderSettingsPrivacy() {
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Privacy')}
      <div class="info-card set-prose">
        <p id="about-privacy-summary">Your jobs, photos and settings are kept on this device. If you sign in, a copy is kept in PATGo's cloud, in London, so you can get it back on another phone &mdash; along with your email address, your plan, and which version of the app each of your devices runs. If you test for a business on PATGo, the people who run it can see the jobs you do for them. If you&rsquo;re signed in and PATGo goes wrong, it sends us a short report that doesn&rsquo;t say who you are. Nothing is sold or shared, and there are no adverts or tracking. The app goes online to check for updates. Backups are saved only where you choose to save them.</p>
        <a class="backup-action-btn" id="about-privacy-link" href="${escapeHTML(PRIVACY_URL)}" target="_blank" rel="noopener noreferrer" style="margin-top:8px">${icon('shield-check')} Read the full privacy policy</a>
      </div>
      ${typeof setFaults !== 'function' ? '' : `
      <h2 class="set-h">When something goes wrong</h2>
      <div class="set-list">
        ${setSwitchHTML({ id: 'faults-toggle', action: 'faults', title: 'Tell PATGo about errors', sub: 'Without saying who you are. Only when you’re signed in', on: state.faultsOn })}
        ${setMoreHTML('What’s sent', `<p><strong>Sent:</strong> what broke and on which page, the version of PATGo, the day, and the kind of device: its make and model if it says, browser, screen size, text size, whether there was signal, how full PATGo’s storage is, and whether PATGo was opened from the Home Screen.</p>
          <p><strong>Never sent:</strong> your name, your account or business, or anything from a job. Names and numbers are taken out of the error’s words first.</p>
          <p>It’s only used to find and fix faults, and is deleted after 90 days. We can’t tell whose report it is, so we can’t reply. If you’d like an answer, use Settings &rarr; Help &rarr; Contact &rarr; Report a problem.</p>`)}
      </div>`}
    </div>
  `;
}

// v58: Glossary. A static, read-only reference page — no state, no actions, no
// storage. Grouped by area rather than A–Z because you look a term up in the
// context you met it in ("what's that thing on the test screen?"), not by letter.
// Terms are DATA (GLOSSARY_GROUPS below) rather than hand-written HTML so adding
// one is a single line and the markup can never drift between entries.
//
// Definitions are deliberately plain-language per the app-wide copy rule: no
// jargon explained with more jargon. Where a term has a regulatory meaning
// (Class I/II, the readings) the wording describes what the APP does with it and
// avoids stating anything that could read as a compliance instruction.
const GLOSSARY_GROUPS = [
  {
    title: 'Testing',
    terms: [
      ['Quick Pick', 'The row of buttons on the testing screen that fill in the item type with one tap, so you rarely have to type it. What sits on those buttons is your active preset.'],
      ['Smart Quick Pick', 'An option that reorders the Quick Pick buttons based on the location you are in. If you usually test extension leads in the office, they drift to the front when you type that location. Turn it off and the order stays exactly as you set it.'],
      ['Preset', 'A named set of Quick Pick buttons. You might have one for offices, one for a workshop, one for a kitchen. Press and hold the Quick Pick row to switch between them.'],
      ['Multi Pick', 'Logs a set of items in one go, each with its own asset number: a desk’s PC, monitor and leads, say. You make the sets yourself, and each can sit on a Quick Pick button.'],
      ['Item type', 'What the appliance is: kettle, extension lead, monitor. Either tap a Quick Pick button or type it, and the app suggests item types you have used before.'],
      ['Location', 'Where in the building the item is. It sticks between items, so you set it once per room and it carries down the list.'],
      ['Asset number', 'The number identifying the item. The app fills in the next one automatically, and you can set a prefix so they come out as OFF-001, OFF-002 and so on.'],
      ['Copy last', 'Repeats the item you just logged — same type, same location — so a run of identical items is one tap each.'],
      ['Barcode scanner', 'A Bluetooth scanner that pairs with your phone as a keyboard — often sold as a "wedge" or HID scanner. Scan an asset label on the testing screen and the number goes into the asset box without you touching the phone; scan on the Jobs screen and it searches for that asset. There is no button to press: it works because the scanner types. See Settings → Logging → Barcode Scanner.'],
      ['Fail reason', 'The reason an item failed, chosen from your own list when you tap FAIL.'],
      ['Fail tag', 'Only relevant when Test Readings is on. Each fail reason is tagged with the kind of test it relates to, so failing an item shows you the one measurement box that matters instead of all of them.']
    ]
  },
  {
    title: 'Test Readings',
    terms: [
      ['Test Readings', 'An optional feature, off by default. Turn it on to record the actual measured values against each item as well as the pass or fail.'],
      ['Class', 'How the appliance is protected — Class I, II or III. Which measurement boxes you see depends on which one you pick.'],
      ['Earth continuity', 'A measured resistance value, in ohms (Ω).'],
      ['Insulation resistance', 'A measured resistance value, in megohms (MΩ).'],
      ['Leakage', 'A measured current value, in milliamps (mA).'],
      ['Polarity', 'A yes/no tick, shown for Class I items only.']
    ]
  },
  {
    title: 'Jobs, clients & sites',
    terms: [
      ['Business', 'Who a job is done for. Everyone has their own business; someone who also works for a team belongs to that business too, and New job asks which one each job is for; Job settings \u2192 Change\u2026 moves a job later. See Settings \u2192 Account & Sync \u2192 Business.'],
      ['Job', 'One visit to one site. Everything you test on that visit sits inside it. A job is the thing you export, report on and back up. Its own settings are under Job settings. Earlier versions called this a session.'],
      ['Client', 'The company you are working for. One client can have several sites.'],
      ['Site', 'The building or address you are testing at. A site can sit under a client, or stand on its own if you have not assigned it to one.'],
      ['Overview', 'The list of everything logged in the current job, where you can review, edit, select and bulk-edit items.'],
      ['Finished job', 'A job marked as done, with Finish job on its Overview. No more items can be added unless you reopen it. One already there can still be corrected.'],
      ['Repeat site', 'A site you go back to. Tick it and it stays on the Retests list, due a set number of months after its latest finished job, until you book it or say otherwise.'],
      ['Retest reminder', 'An optional feature, off by default. Shows what’s due for a retest on the Jobs list. Signed in it goes by the site (see Repeat site); signed out, you tick each job you want to chase.'],
      ['Calibration', 'Your tester\'s calibration due date. Set it and the app warns you when it is close or overdue. The warning covers every instrument you have saved, and names the one that is due.'],
      ['Test instrument', 'The PAT tester itself. You can save up to five of your own under Settings → Engineer & Tester, each with its own calibration details, and mark one as In use. A business can keep a shared list as well. Every job you start is recorded against the instrument in use at that moment, so its certificate keeps naming that tester even after you recalibrate or switch to another one. Change it for a single job under Job settings.']
    ]
  },
  {
    title: 'Output',
    terms: [
      ['Report', 'The PDF certificate for a job — your details, the client\'s, and the full list of items tested. Preview it before you send it.'],
      ['Report template', 'A saved set of report settings — logo, colours, declaration wording — so you can switch between looks without setting it all up again.'],
      ['Certificate number', 'An optional reference stamped onto a job the first time you produce its report. Once assigned it does not change.'],
      ['CSV export', 'A spreadsheet file of a job, for sending on or opening in Excel. You choose which columns it contains.'],
      ['Exported', 'Marks whether a job has been sent out yet. If you change a job after exporting it, it goes back to needing export, so nothing quietly goes stale.']
    ]
  },
  {
    title: 'Working as a business',
    terms: [
      ['Owner, Team leader, Engineer, Office', 'What someone does in a business. Engineers test. A Team leader tests and sees everyone’s jobs. The Office does the paperwork and doesn’t test. The Owner can do all of it, and decides who’s in.'],
      ['Planned job', 'A job the office has set up, for an engineer or waiting for one. The engineer finds it under Jobs for you, and it becomes an ordinary job when they start it.'],
      ['Combined certificate', 'One certificate for several finished jobs at the same site, when more than one engineer tested there.'],
      ['Recently Deleted', 'Where a job deleted from the cloud waits for 30 days, so it can be put back.']
    ]
  },
  {
    title: 'Data',
    terms: [
      ['Backup', 'A file holding every job on this device, with your clients, sites and settings. Photos are a separate file, and jobs kept only in the cloud aren’t in it. Restoring it replaces what’s on the device.'],
      ['Setup file', 'A file containing only your configuration — presets, lists, report settings, columns. No job data. Use it to set up a second phone or hand your setup to someone else.'],
      ['Clearing old jobs', 'Taking older jobs off this device to make room. Signed in, finished jobs move to the cloud by themselves once they’re safe there, and one tap brings one back. Signed out, only jobs you’ve exported can be cleared, and they’re gone for good.'],
      ['Offline', 'PATGo works with no signal: everything you log is saved on this device first. Signed in, it’s copied to the cloud when there’s a signal. Signed out, this device has the only copy, so keep backups.']
    ]
  }
];

function renderSettingsGlossary() {
  const groups = GLOSSARY_GROUPS.map(g => `
      <div class="info-card glossary-group">
        <h3>${escapeHTML(g.title)}</h3>
        <dl class="glossary-list">
          ${g.terms.map(([term, def]) => `
            <dt>${escapeHTML(term)}</dt>
            <dd>${escapeHTML(def)}</dd>`).join('')}
        </dl>
      </div>`).join('');

  return `
    <div class="screen">
      ${renderSettingsSubHeader('Glossary')}
      <div class="info-card">
        <h2>What the terms mean</h2>
        <p class="muted">Plain-English explanations of the words used around the app.</p>
      </div>
      ${groups}
    </div>
  `;
}

// V134 (6A): Settings → Help → Tutorials. The practice job (tour.js), then
// (V135, 2A) one short tutorial per Settings page, listed from tour.js
// TUTORIALS so the list and the tutorials can't disagree; V136 adds the
// getting-around ones under a heading of their own. Opening one remembers this page, so Quit and
// Finish come back to it.
function renderSettingsTutorials() {
  // V209 (5A): only the ones for what this person has (tour.js tutorialMay).
  const all = (typeof TUTORIALS !== 'undefined' ? TUTORIALS : []).filter((d) => typeof tutorialMay !== 'function' || tutorialMay(d));
  const may = (id) => all.some((d) => d.id === id);
  // V136 (2A): two headings — "Setting up" (the Settings ones) and "Your jobs
  // & the cloud" (group 'cloud'). Each row's icon is its page's, or its own.
  const rowsFor = (list) => list.map((d) => {
    const meta = SETTINGS_PAGE_META[d.page] || {};
    return `
      <button class="settings-row" data-action="open-tutorial" data-arg="${escapeHTML(d.id)}">
        <span class="settings-row-icon">${icon(d.icon || meta.icon || 'compass')}</span>
        <div class="settings-row-text">
          <div class="settings-row-title">${escapeHTML(d.title)}</div>
          <div class="settings-row-sub">${escapeHTML(d.blurb || '')}</div>
        </div>
        <span class="settings-row-chevron">${icon('chevron-right')}</span>
      </button>`;
  }).join('');
  const rows = rowsFor(all.filter((d) => d.settings));
  const cloudRows = rowsFor(all.filter((d) => d.group === 'cloud'));
  const bizRows = rowsFor(all.filter((d) => d.group === 'biz')), forBizRows = rowsFor(all.filter((d) => d.group === 'forbiz'));   // V210 (tourbiz.js)
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Tutorials')}
      ${!may('practice') ? '' : `<div class="info-card">
        <h2>The practice job</h2>
        <p class="muted">A job from start to finish on the real testing screen: start a job, log a pass, copy it, log a fail with its reason, check the Overview and see a sample of your certificate. A box shows what to look at and what to tap. About three minutes.</p>
        <p class="muted">Nothing you do in it is saved — no job, no items, no certificate number.</p>
        <button class="btn-primary" id="tutorials-practice-btn" data-action="open-practice" style="margin-top:8px">${icon('compass')} Start the practice job</button>
      </div>`}
      ${rows ? `
      <div class="settings-section">
        <h2 class="h2">Setting up</h2>
        <p class="muted">The Settings you’ll want first, on the real pages. About a minute each. Nothing you do in them is saved — your own settings aren’t touched.</p>
      </div>
      <div class="settings-list" id="tutorials-settings-list">${rows}</div>` : ''}
      ${cloudRows ? `
      <div class="settings-section">
        <h2 class="h2">Your jobs &amp; the cloud</h2>
        <p class="muted">Getting around your Jobs list, finding jobs kept in the cloud, and how your phones keep in step — on a pretend account, so you can try them before you sign in. Nothing is sent and your own jobs aren’t touched.</p>
      </div>
      <div class="settings-list" id="tutorials-cloud-list">${cloudRows}</div>` : ''}
      ${forBizRows ? `
      <div class="settings-section">
        <h2 class="h2">Testing for a business</h2>
        <p class="muted">Jobs the office gives you, and the business&rsquo;s testers. It&rsquo;s a made-up business, so nothing is started or taken.</p>
      </div>
      <div class="settings-list" id="tutorials-forbiz-list">${forBizRows}</div>` : ''}
      ${bizRows ? `
      <div class="settings-section">
        <h2 class="h2">Running your business</h2>
        <p class="muted">The office pages, on a made-up business. About a minute or two each. Nothing is sent, and your own jobs, people and customers aren&rsquo;t touched.</p>
      </div>
      <div class="settings-list" id="tutorials-biz-list">${bizRows}</div>` : ''}
    </div>
  `;
}

function renderSettingsContact() {
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Contact')}
      <div class="info-card">
        <h2>Get in touch</h2>
        <p>Feedback, bug reports, and feature requests are all welcome. Tell us what you're testing, where the app slowed you down, and what would have made it faster.</p>

        <h3>Email</h3>
        <p><a class="contact-link" href="mailto:hello@patgo.co.uk">hello@patgo.co.uk</a></p>

        <h3>Web</h3>
        <p><a class="contact-link" href="https://www.patgo.co.uk" target="_blank" rel="noopener noreferrer">patgo.co.uk</a></p>
      </div>
      <div class="info-card">
        <h3>Report a problem</h3>
        <p>Found a bug, or got an idea? Tap below. The app fills in your version, phone and settings automatically — you just describe what happened.</p>
        <button class="bug-report-btn" id="bug-open" data-action="bug-open">${icon('bug')} Report a problem</button>
        <p class="muted" style="font-size:0.75rem;margin-top:10px">Reports carry counts and settings only — never client names, sites or asset numbers.</p>
      </div>
      <!-- v8: a reload clears anything stuck in memory without losing data. V224: from About. -->
      <div class="info-card">
        <h3>If PATGo stops responding</h3>
        <p>If taps stop doing anything, reload it. Your jobs and settings aren’t affected.</p>
        <button class="backup-action-btn" id="about-reload-btn" data-action="about-reload" style="margin-top:8px">${icon('refresh-cw')} Reload PATGo</button>
      </div>
      ${renderBugSheet()}
    </div>
  `;
}

// v60: the report sheet. Markup lives here (render files own markup); all the
// logic — diagnostics, composing, sending — lives in bugreport.js.
//
// v60.1 — THE RULE FOR THIS SHEET: once it is open, NOTHING inside it triggers a
// re-render. This function paints the sheet ONCE when it opens; every subsequent
// change (chip taps, showing/hiding the bug-only blocks, rewording the two
// questions, enabling Send) is applied straight to the DOM by _applyBugSheetDOM()
// in bugreport.js. That is why the severity and repeatable blocks are ALWAYS
// rendered here and merely hidden with `.bug-hidden` rather than being left out
// of the markup — there is then nothing to rebuild, so a tap can never tear down
// a focused textarea and drop the keyboard. Adding a control? Wire it the same
// way. Do not reintroduce render() into this sheet.
function renderBugSheet() {
  if (!state.bugSheetOpen) return '';
  const d = state.bugDraft || makeEmptyBugDraft();
  const isBug = d.type === 'bug';

  const typeRow = BUG_REPORT_TYPES.map(t => `
    <button class="bug-chip ${t.id === d.type ? 'active' : ''}" aria-pressed="${t.id === d.type ? 'true' : 'false'}" data-action="bug-set-type" data-arg="${t.id}">${escapeHTML(t.label)}</button>
  `).join('');

  const severityRows = BUG_REPORT_SEVERITIES.map(s => `
    <button class="bug-option ${s.id === d.severity ? 'active' : ''}" aria-pressed="${s.id === d.severity ? 'true' : 'false'}" data-action="bug-set-severity" data-arg="${s.id}">
      <span class="bug-option-dot" aria-hidden="true">${s.id === d.severity ? '●' : '○'}</span>
      <span class="bug-option-label">${escapeHTML(s.label)}</span>
    </button>
  `).join('');

  const reproRow = `
    <div id="bug-repro-block" class="${isBug ? '' : 'bug-hidden'}">
      <label class="label">Can you make it happen again?</label>
      <div class="bug-chip-row">
        ${BUG_REPORT_REPRO.map(r => `
          <button class="bug-chip ${r.id === d.repro ? 'active' : ''}" aria-pressed="${r.id === d.repro ? 'true' : 'false'}" data-action="bug-set-repro" data-arg="${r.id}">${escapeHTML(r.label)}</button>
        `).join('')}
      </div>
    </div>
  `;

  const severityBlock = `
    <div id="bug-severity-block" class="${isBug ? '' : 'bug-hidden'}">
      <label class="label">How bad is it?</label>
      <div class="bug-option-list">${severityRows}</div>
    </div>
  `;

  const q1 = isBug ? 'What went wrong?' : 'What would you like?';
  const q2 = isBug ? 'What were you doing at the time?' : 'Why would that help?';
  const ready = bugDescriptionReady();

  return `
    <div class="modal-backdrop" id="bug-backdrop" data-action="bug-close"></div>
    <div class="fail-sheet bug-sheet" role="dialog" aria-label="Report a problem">
      <div class="fail-sheet-handle"></div>
      <div class="fail-sheet-header">
        <button class="fail-close-btn" id="bug-cancel" data-action="bug-close" aria-label="Cancel">${icon('chevron-left')}</button>
        <h3 class="fail-sheet-title">Report a problem</h3>
        <span class="fail-close-spacer"></span>
      </div>

      <div class="bug-sheet-body sheet-scroll">
        <label class="label">What kind of report is this?</label>
        <div class="bug-chip-row">${typeRow}</div>

        ${severityBlock}
        ${reproRow}

        <label class="label"><span id="bug-q1">${q1}</span></label>
        <textarea aria-labelledby="bug-q1" class="input bug-textarea" id="bug-desc" data-input-action="bug-desc" rows="3" placeholder="Describe it in your own words">${escapeHTML(d.description)}</textarea>

        <label class="label"><span id="bug-q2">${q2}</span> <span class="hint">(optional)</span></label>
        <textarea aria-labelledby="bug-q2" class="input bug-textarea" id="bug-context" data-input-action="bug-context" rows="2" placeholder="e.g. logging item 14 on a big job">${escapeHTML(d.context)}</textarea>

        <details class="bug-diag">
          <summary>What gets sent with this (tap to check)</summary>
          <pre class="bug-diag-pre">${escapeHTML(diagnosticsText())}</pre>
          <p class="muted" style="font-size:0.75rem">Counts and settings only. No client names, sites, locations, asset numbers or notes.</p>
        </details>
      </div>

      <button class="bug-send-btn" id="bug-send" data-action="bug-send" ${ready ? '' : 'disabled'}>Send report</button>
      <button class="bug-copy-btn" id="bug-copy" data-action="bug-copy">Copy instead</button>
      <p class="muted bug-offline-note">No signal? Send it anyway — your email app will hold it and send when you're back online.</p>
    </div>
  `;
}

// v43: cloud pages. v85: they live in Settings → Cloud (catCloud, data.js),
// behind an access code (renderCloudLocked above). v79: the Account page is REAL — email-code sign-in via
// cloud.js. v80: so is Sync (push only, sync.js). Subscription is still an
// honest placeholder.
//
// ⚠ This page has inputs. Async results reach it only through _cloudRepaint()
// (cloud.js), which will not render while a field is focused — MAP rule 3.

// V224 (R125, r4 w1): the account, syncing and the plan on ONE page, opening with whether everything is safe.
// "How Syncing Works" (view cloudSync, renderCloudSync) holds the counts and the long words.
// ⚠ On a computer the same parts are the pane beside Settings' groups (render-settings.js
//   _settingsAccountPaneHTML): accountOnScreen() is the one question "can it be seen?".
function accountOnScreen() {
  if (state.view === 'cloudAccount' || state.view === 'cloudSync') return true;
  return (state.view === 'settings' || state.view === 'settingsCategory') && settingsWideOn() && (settingsWideCategory() || {}).id === 'catCloud';
}
function _accountMsgHTML(c) { return c.message ? `<p class="muted cloud-msg" id="cloud-msg" role="status">${escapeHTML(c.message)}</p>` : ''; }

// How things stand, in the words the cloud at the top of Jobs uses (cloudmark.js, optional).
function accountStatusHTML() {
  const sy = state.sync || {}, busy = !!sy.busy;
  if (typeof syncStatusSummary !== 'function') {
    return `<div class="set-list set-pad" id="sync-status"><p class="muted" id="sync-missing">Sync didn’t load on this device. Your jobs are safe here as always. Close the app fully and reopen it to pick up the update.</p></div>`;
  }
  const sum = syncStatusSummary();
  let mark = null, asks = [];
  try { if (typeof cloudMarkState === 'function') { mark = cloudMarkState(); asks = mark && mark.kind === 'ask' ? cloudMarkAsks() : []; } } catch (e) { mark = null; }
  // ⚠ The mark was worked out a moment ago; a job held since then must never read "safe".
  const kind = sum.held && (!mark || mark.kind === 'ok') ? 'ask' : mark ? mark.kind : sum.waiting ? 'send' : 'ok';
  const pics = { ok: ['cloud-check', 'Everything is safe'], send: ['cloud-up', 'Still to send'], off: ['cloud-off', 'No signal'], ask: ['cloud-alert', 'Something needs you'], look: ['cloud', 'Checking the cloud'] };
  const n = sum.total, up = sum.upToDate, left = sum.phReady ? sum.phTotal - sum.phUp : 0;
  const jobs = !n ? 'No jobs on this device yet.' : up === n ? (n === 1 ? 'Your job is in the cloud.' : `All ${n} jobs are in the cloud.`)
    : `<strong>${up}</strong> of ${n} job${n === 1 ? ' is' : 's are'} in the cloud.`;
  const more = [left > 0 ? `${left} photo${left === 1 ? '' : 's'} still to go.` : '', kind === 'send' && up === n && !left ? 'A few changes are still to go.' : '',
    kind === 'off' ? 'Carry on. Work is saved here and goes when you’re back.' : ''].filter(Boolean).join(' ');
  const last = typeof cloudMarkLastWords === 'function' ? cloudMarkLastWords() + '.' : '';
  const it = (k, one, many) => k === 1 ? one : many;
  return `
      <div class="set-list set-pad" id="sync-status" data-kind="${kind}">
        <div class="acct-now"><span class="acct-pic is-${kind}">${icon(pics[kind][0])}</span>
          <div class="acct-words"><h2 class="acct-h" id="sync-heading">${pics[kind][1]}</h2>
            <p id="sync-now-words">${[jobs, more, last].filter(Boolean).join(' ')}</p></div></div>
        ${asks.map(a => `<p class="acct-ask">${escapeHTML(a)}</p>`).join('')}
        ${sum.badHere ? `<p class="acct-ask" id="sync-bad-here" role="status">${it(sum.badHere, '1 job on this device isn’t sent to the cloud. It has', `${sum.badHere} jobs on this device aren’t sent to the cloud. They have`)} details PATGo didn’t make, from a changed backup file. ${it(sum.badHere, 'It stays', 'They stay')} safe on this device.</p>` : ''}
        ${sum.badCloud ? `<p class="acct-ask" id="sync-bad-cloud" role="status">${it(sum.badCloud, '1 job in the cloud couldn’t be brought down safely. It has', `${sum.badCloud} jobs in the cloud couldn’t be brought down safely. They have`)} details PATGo didn’t make. Nothing on this device has been changed.</p>` : ''}
        ${sy.message && !(kind === 'ok' && /already up to date/.test(sy.message)) ? `<p class="muted cloud-msg" id="sync-msg" role="status">${escapeHTML(sy.message)}</p>` : ''}
        <button class="btn-secondary set-wide-btn" id="sync-push" data-action="sync-push" ${busy ? 'disabled' : ''}>${busy ? 'Working…' : 'Sync now'}</button>
      </div>
      ${renderSyncHeld(sy)}`;
}

// The plan in one line.
// What the account said last, else what this device has kept (plan.js), so it is there with no signal.
function _accountPlanWords(c) {
  const kept = (typeof planRecord === 'function' && !(typeof _tut !== 'undefined' && _tut) && planRecord()) || {};
  const plan = c.plan || kept.plan || '', ends = c.plan ? c.trialEndsAt : kept.trialEndsAt;
  const words = { trial: 'Free trial', active: 'Paid', lapsed: 'Ended', comped: 'Free' }[plan] || plan;
  let left = '';
  if (plan === 'trial' && ends) left = typeof planTrialWords === 'function' ? planTrialWords(ends) : 'ends ' + new Date(ends).toLocaleDateString('en-GB');
  // Paying: what it comes to, seats and all, where that has been read.
  const b = plan === 'active' && typeof businessDefault === 'function' ? businessDefault() : null, s = b && typeof businessSeatsFor === 'function' ? businessSeatsFor(b.id) : null;
  if (s && s.owner && s.billed) left = businessPlanTotal(s);
  return words ? `<span id="cloud-plan">${escapeHTML(words)}</span>${left ? `, <span id="cloud-trial-left">${escapeHTML(left)}</span>` : ''}` : '';
}

// Everything under the title. `pane`: beside Settings' groups, where the business has its own card already.
function accountBodyHTML(pane) {
  const c = state.cloud || {};
  const busy = !!c.busy, dis = busy ? 'disabled' : '', msg = _accountMsgHTML(c);
  if (c.status === 'off') return `<div class="info-card"><p class="muted">Cloud isn't available on this copy of the app.</p></div>`;
  if (c.status !== 'signed-in') return cloudSignedOutCardsHTML(c, msg, dis, busy);
  // V145 (2A): a different account asking to take over this phone. Nothing of
  // the owner's is shown or sent meanwhile; Cancel signs this account out.
  const h = c.handover;
  if (h) {
    const from = h.from || (typeof cloudOwnerName === 'function' ? cloudOwnerName() : 'another account');
    const to = h.email || c.email || 'this account';
    return `
      <div class="info-card" id="cloud-handover">
        <h3>Take over this device?</h3>
        <p id="cloud-handover-words">This device has ${escapeHTML(from)}&rsquo;s jobs and setup &mdash; all safe in ${escapeHTML(from)}&rsquo;s cloud.
          To use ${escapeHTML(to)} here they come off this device; ${escapeHTML(from)} gets them back by signing in again.</p>
        ${msg}
        <button class="btn-primary" id="cloud-handover-go" data-action="cloud-handover-go" ${dis} style="margin-top:10px;width:100%">${busy ? 'Setting up…' : 'Use ' + escapeHTML(to) + ' here'}</button>
        <button class="backup-action-btn" id="cloud-handover-cancel" data-action="cloud-handover-cancel" ${dis} style="margin-top:6px">Cancel</button>
      </div>`;
  }
  // V139 (3A): the password form has the page to itself while it's open. The hidden username box is how
  // the iPhone knows which account a new password belongs to when it offers to save it.
  if (c.pwOpen) return `<div class="info-card">${cloudPasswordFormHTML(c, msg, dis, busy)}</div>`;
  // V180: covered by a seat in somebody else's business, their own put aside.
  const aside = (typeof businessAside === 'function') ? businessAside() : null;
  const firm = aside ? escapeHTML(businessLabel(businessSeatIn())) : '';
  // V140 (4→A): the Google login connected to this account; Disconnect is asked in place. While the
  // Google window is open, only Cancel.
  const google = c.googlePending === 'link' ? `
          <div class="set-row set-ask"><p id="cloud-google-wait">${busy ? 'Connecting Google…' : 'Continue in the Google window, then come back here.'}</p>
            <button class="btn-secondary" id="cloud-google-cancel" data-action="cloud-google-cancel" ${dis}>Cancel</button></div>`
    : c.googleOff ? `
          <div class="set-row set-ask"><p id="cloud-google-off-note">Disconnect <strong>${escapeHTML(c.google || '')}</strong>? You’ll sign in with your email instead.</p>
            <div class="btn-row"><button class="btn-secondary" id="cloud-google-keep" data-action="cloud-google-keep" ${dis}>Keep it</button>
            <button class="btn-secondary" id="cloud-google-disconnect" data-action="cloud-google-disconnect" ${dis}>${busy ? 'Disconnecting…' : 'Disconnect'}</button></div></div>`
    : c.google ? setRowHTML({ title: 'Google', sub: escapeHTML(c.google), subId: 'cloud-google-email', id: 'cloud-google-off', action: 'cloud-google-off', off: busy })
    : setRowHTML({ title: 'Google', value: 'Not connected', id: 'cloud-google-connect', action: 'cloud-google-connect', off: busy });
  const devices = typeof businessDevices === 'function' ? businessDevices().length : 0;
  const planWords = _accountPlanWords(c), planOpen = settingsPageVisible('cloudSubscription');
  const nag = typeof planAccountHTML === 'function' ? planAccountHTML() : '';
  let version = '';   // V151: below the minimum app version this leads
  try { version = (typeof syncVersionBannerHTML === 'function') ? syncVersionBannerHTML('sync') : ''; } catch (e) { version = ''; }
  return `
      ${version}
      ${msg}
      ${accountStatusHTML()}
      <div class="set-list">
        ${setRowHTML({ title: 'How syncing works', sub: 'What’s sent, and what stays on this device', id: 'sync-how', action: 'settings-page', arg: 'cloudSync' })}
        ${typeof syncStatusSummary === 'function' ? setRowHTML({ title: 'Send everything again', sub: 'Only if something looks missing', id: 'sync-resend-all', action: 'sync-resend-ask', off: !!(state.sync && state.sync.busy) }) : ''}
      </div>
      <h2 class="set-h">Your account</h2>
      <div class="set-list">
        ${setRowHTML({ title: 'Email', sub: escapeHTML(c.email || '(unknown)'), subId: 'cloud-signed-in-email' })}
        ${setRowHTML({ title: 'Password', id: 'cloud-password-open', action: 'cloud-password-open', off: busy })}
        ${google}
        ${typeof renderCloudDevices === 'function' ? setRowHTML({ title: 'Your devices', value: devices ? String(devices) : '', id: 'cloud-devices-open', action: 'settings-page', arg: 'cloudDevices', off: busy }) : ''}
      </div>
      ${!pane && settingsPageVisible('cloudBusiness') ? `<h2 class="set-h">Your business</h2>
      <div class="set-list">${setRowHTML({ title: 'Business', sub: escapeHTML(settingsPageSubtitle('cloudBusiness')), id: 'cloud-business-open', action: 'settings-page', arg: 'cloudBusiness', off: busy })}</div>` : ''}
      ${aside || planWords || planOpen || nag ? `<h2 class="set-h">Your plan</h2>
      <div class="set-list">
        ${aside ? setRowHTML({ title: `${firm}’s plan`, sub: 'Your seat is paid for by them', subId: 'cloud-plan' })
          + setRowHTML({ title: 'Want PATGo for your own work too?', sub: 'Subscribe, and you can start jobs for your own business as well', id: 'cloud-own-plans', action: 'settings-page', arg: 'cloudSubscription', off: busy })
          : planWords || planOpen ? setRowHTML({ title: 'Subscription', sub: planWords || 'What you pay, and when', id: 'cloud-plan-open', action: planOpen ? 'settings-page' : '', arg: 'cloudSubscription', off: busy }) : ''}
        ${nag ? `<div class="set-row set-ask">${nag}</div>` : ''}
      </div>` : ''}
      <button class="link-btn danger set-reset" id="cloud-sign-out" data-action="cloud-sign-out" ${dis}>${c.signingOut ? 'Sending your last changes…' : 'Sign out'}</button>`;
}

function renderCloudAccount() {
  return `
    <div class="screen" id="cloud-account-page">
      ${renderSettingsSubHeader('Account & Sync')}
      ${accountBodyHTML(false)}
    </div>
  `;
}

// V148: the two halves of the Account page the launch wall shows as well
// (renderAccountWall below) — taken out of renderCloudAccount UNCHANGED, so the
// page's markup is byte-identical to V147's and the wall can never drift from it.
// The password form a signed-in account fills in (V139 3A; V144 2A's "Choose a
// password", which a new account finishes on the wall).
function cloudPasswordFormHTML(c, msg, dis, busy, page) {
  return `
        <form class="cloud-form" id="cloud-new-password-form" autocomplete="on" novalidate>
        ${page ? '' : `<h3>${c.pwNew ? 'Choose a password' : c.pwReset ? 'Choose a new password' : 'Set or change password'}</h3>`}
        ${c.pwNew ? `<p class="muted" style="font-size:0.8125rem" id="cloud-pw-new-note">One last step: choose a password to sign in with next time.</p>`
          : c.pwReset ? `<p class="muted" style="font-size:0.8125rem" id="cloud-pw-reset-note">You’re signed in with the code. Choose a new password to use next time.</p>` : ''}
        <input type="email" autocomplete="username" aria-label="Email" value="${escapeHTML(c.email || '')}" hidden tabindex="-1">
        ${_cloudPwLabelHTML('cloud-new-password', 'New password')}
        <input aria-label="New password" class="input" id="cloud-new-password" type="password" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="72" ${dis}>
        <label class="label" for="cloud-new-password2">Type it again</label>
        <input class="input" id="cloud-new-password2" type="password" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="72" ${dis}>
        <p class="muted" style="font-size:0.75rem;margin-top:6px" id="cloud-pw-hint">${escapeHTML(typeof CLOUD_PASSWORD_HINT === 'string' ? CLOUD_PASSWORD_HINT : '')}</p>
        ${msg}
        <button type="submit" class="btn-primary" id="cloud-password-save" data-action="cloud-password-save" ${dis} style="margin-top:10px">${busy ? 'Saving…' : (c.pwNew ? 'Save and finish' : 'Save password')}</button>
        ${c.pwNew ? '' : `<button type="button" class="backup-action-btn" id="cloud-password-cancel" data-action="cloud-password-cancel" ${dis} style="margin-top:6px">${c.pwReset ? 'Not now' : 'Cancel'}</button>`}
        </form>`;
}

// V225 (r6b): a password's label, with Show at its right in place of a button beside the box.
function _cloudPwLabelHTML(id, words) {
  return `<div class="cloud-pw-row"><label class="label" for="${id}">${words}</label><button type="button" class="link-btn cloud-pw-toggle" data-action="cloud-password-toggle" aria-pressed="false" aria-label="Show or hide the password">Show</button></div>`;
}

// Everything a signed-out phone sees: Google waiting (V140), the code step
// (V79, V139 Forgot, V144 sign-up), the Create card (V144), code sign-in and
// the everyday password card (V139).
// V225: `page` = drawn as the first page (renderAccountWall), where the title is at the top, there is no
// box round it, and the way to the other card is Back.
function cloudSignedOutCardsHTML(c, msg, dis, busy, page) {
  let body = '';
  const box = page ? 'start-card' : 'info-card', head = (w) => page ? '' : `<h3>${w}</h3>`;
  if (c.googlePending === 'signin') {
    // V140: the Google window is open. Cancel if it was closed without finishing.
    body = `
      <div class="${box}" id="cloud-google-waiting">
        ${head(busy ? 'Signing in…' : 'Continue in the Google window')}
        <p class="muted" style="font-size:0.8125rem">Choose your Google account there. You’ll come back here signed in.</p>
        ${msg}
        <button class="backup-action-btn" id="cloud-google-cancel" data-action="cloud-google-cancel" ${dis} style="margin-top:8px">Cancel</button>
      </div>`;
  } else if (c.status === 'code-sent') {
    // V139 (2A): the same code step serves "Forgot password?" — it says so.
    body = `
      <div class="${box}">
        ${head(c.forgot ? 'Reset your password' : c.signup ? 'Check your email' : 'Enter your code')}
        <p class="muted" style="font-size:0.8125rem">We emailed a code to <strong>${escapeHTML(c.email)}</strong>.${c.forgot ? ' Enter it, then choose a new password.' : c.signup ? ' Enter it to make your account.' : ''}</p>
        <label class="label" for="cloud-code">Code</label>
        <input class="input cloud-code-input" id="cloud-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456" ${dis}>
        ${msg}
        <button class="btn-primary" id="cloud-verify-code" data-action="cloud-verify-code" ${dis} style="margin-top:10px">${busy ? 'Checking…' : (c.forgot || c.signup ? 'Continue' : 'Sign in')}</button>
        <button class="backup-action-btn" id="cloud-resend" data-action="cloud-send-code" ${dis} style="margin-top:8px">Send a new code</button>
        <button class="backup-action-btn" id="cloud-change-email" data-action="cloud-change-email" ${dis} style="margin-top:6px">${c.forgot ? 'Back to sign in' : 'Use a different email'}</button>
      </div>`;
  } else if (c.signup) {
    // V144 (1A 3A 4A): the Create card. Google heads it as on Sign in (with
    // sign-ups on, Continue with Google makes an account for a new Google login).
    // The email route emails a code (cloudSignupSend → cloudSendCode, creating),
    // then asks for a password. A real <form>: Go sends the code.
    const termsAt = typeof TERMS_URL === 'string' ? escapeHTML(TERMS_URL) : '';
    const privacyAt = typeof PRIVACY_URL === 'string' ? escapeHTML(PRIVACY_URL) : '';
    const termsLink = termsAt
      ? `<a href="${termsAt}" id="cloud-signup-terms-link" target="_blank" rel="noopener noreferrer">Terms of Service</a>` : 'Terms of Service';
    const privacyLink = privacyAt
      ? `<a href="${privacyAt}" id="cloud-signup-privacy-link" target="_blank" rel="noopener noreferrer">Privacy Policy</a>` : 'Privacy Policy';
    const trialDays = typeof PLAN_TRIAL_DAYS === 'number' ? PLAN_TRIAL_DAYS : 30;
    body = `
      <div class="${box}" id="cloud-signup-card">
        <form class="cloud-form" id="cloud-signup-form" autocomplete="on" novalidate>
        ${head('Create your account')}
        <p class="muted" style="font-size:0.8125rem" id="cloud-signup-trial">Free for ${trialDays} days, no card needed.</p>
        <button type="button" class="backup-action-btn cloud-google-btn" id="cloud-signup-google" data-action="cloud-google" ${dis}>Continue with Google</button>
        <p class="cloud-or" aria-hidden="true"><span>or</span></p>
        <label class="label" for="cloud-email">Email</label>
        <input class="input" id="cloud-email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" value="${escapeHTML(c.email || '')}" placeholder="you@example.com" ${dis}>
        <p class="muted" style="font-size:0.75rem;margin-top:8px" id="cloud-signup-terms">By creating an account you agree to PATGo&rsquo;s ${termsLink} and ${privacyLink}.</p>
        ${msg}
        <button type="submit" class="btn-primary" id="cloud-signup-send" data-action="cloud-signup-send" ${dis} style="margin-top:10px">${busy ? 'Sending…' : 'Create account'}</button>
        <p class="muted" style="font-size:0.75rem;margin-top:6px">We&rsquo;ll email you a code to confirm it&rsquo;s your address.</p>
        <button type="button" class="link-btn cloud-other" id="cloud-signup-close" data-action="cloud-signup-close" ${dis}>I already have an account</button>
        </form>
      </div>`;
  } else if (c.useCode) {
    body = `
      <div class="${box}">
        ${head('Sign in with a code')}
        <p class="muted" style="font-size:0.8125rem">We'll email you a code to sign in with.</p>
        <label class="label" for="cloud-email">Email</label>
        <input class="input" id="cloud-email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" value="${escapeHTML(c.email || '')}" placeholder="you@example.com" ${dis}>
        ${msg}
        <button class="btn-primary" id="cloud-send-code" data-action="cloud-send-code" ${dis} style="margin-top:10px">${busy ? 'Sending…' : 'Email me a code'}</button>
        <button class="link-btn cloud-other" id="cloud-use-password" data-action="cloud-use-password" ${dis}>Use a password instead</button>
      </div>`;
  } else {
    // V139 (1A): email + password is the everyday card. A real <form> so the
    // iPhone offers its saved password and Go signs in (dispatch.js
    // handleDelegatedSubmit stops the form reloading the app).
    body = `
      <div class="${box}">
        <form class="cloud-form" id="cloud-sign-in-form" autocomplete="on" novalidate>
        ${head('Sign in')}
        <button type="button" class="backup-action-btn cloud-google-btn" id="cloud-google" data-action="cloud-google" ${dis}>Continue with Google</button>
        <p class="cloud-or" aria-hidden="true"><span>or</span></p>
        <label class="label" for="cloud-email">Email</label>
        <input class="input" id="cloud-email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" value="${escapeHTML(c.email || '')}" placeholder="you@example.com" ${dis}>
        ${_cloudPwLabelHTML('cloud-password', 'Password')}
        <input aria-label="Password" class="input" id="cloud-password" type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" ${dis}>
        ${msg}
        <button type="submit" class="btn-primary" id="cloud-password-sign-in" data-action="cloud-password-sign-in" ${dis} style="margin-top:10px">${busy ? 'Signing in…' : 'Sign in'}</button>
        <div class="cloud-links">
          <button type="button" class="link-btn" id="cloud-forgot" data-action="cloud-forgot" ${dis}>Forgot password</button>
          <button type="button" class="link-btn" id="cloud-use-code" data-action="cloud-use-code" ${dis}>Email me a code</button>
        </div>
        </form>
      </div>${page ? '' : `
      <div class="info-card" id="cloud-signup-offer">
        <h3>New to PATGo?</h3>
        <p class="muted" style="font-size:0.8125rem">Create an account and try everything free for ${typeof PLAN_TRIAL_DAYS === 'number' ? PLAN_TRIAL_DAYS : 30} days, no card needed.</p>
        <button type="button" class="btn-primary" id="cloud-signup-open" data-action="cloud-signup-open" ${dis} style="margin-top:8px">Create an account</button>
      </div>`}`;
  }
  return body;
}

// V148 (2A 3A), V225 (r6 r6b): THE FIRST PAGE (cloud.js startShows), which is the launch wall too.
// Drawn by render() in place of everything else, like the tutorial. The logo, Create an account and
// Sign in; then a page for each, on V144's own cards, shared with Account & Sync. Until launch it also
// has "Use it without an account". It holds boxes: render() puts back what was typed.
// 3A: a phone that already holds jobs (an old free install) is told they go up to the account at
// sign-in, and can save a copy first without an account.
function _startPageTitle(c) {
  if (c.status === 'signed-in') return c.pwNew ? 'Choose a password' : 'Choose a new password';
  if (c.googlePending === 'signin') return c.busy ? 'Signing in…' : 'Continue in the Google window';
  if (c.status === 'code-sent') return c.forgot ? 'Reset your password' : c.signup ? 'Check your email' : 'Enter your code';
  return c.signup ? 'Create your account' : c.useCode ? 'Sign in with a code' : 'Sign in';
}
function renderAccountWall() {
  const c = state.cloud || {};
  const busy = !!c.busy;
  const dis = busy ? 'disabled' : '';
  const msg = c.message ? `<p class="muted cloud-msg" id="cloud-msg" role="status">${escapeHTML(c.message)}</p>` : '';
  const trialDays = typeof PLAN_TRIAL_DAYS === 'number' ? PLAN_TRIAL_DAYS : 30;
  let offline = false;
  try { offline = typeof navigator !== 'undefined' && navigator.onLine === false; } catch (e) { offline = false; }
  const jobs = Array.isArray(state.sessions) ? state.sessions.length : 0;
  const jobsCard = jobs > 0 ? `
      <div class="start-tell" id="wall-jobs">
        <p id="wall-jobs-words">${jobs === 1 ? 'The job on this device goes' : `Your ${jobs} jobs on this device go`} up to your account when you sign in.</p>
        <button class="link-btn" id="wall-save-copy" data-action="export-all" ${dis}>Save a copy first</button>
      </div>` : '';
  const offlineNote = offline
    ? `<p class="start-tell" id="wall-offline" role="status">You&rsquo;ll need signal to sign in the first time. After that, PATGo works with or without it.</p>` : '';
  if (!(state.wallStage === 'cards' || c.status === 'code-sent' || c.status === 'signed-in' || !!c.googlePending || busy)) {
    return `
    <div class="screen start-page start-first" id="account-wall">
      <div class="start-body">
        <div class="start-logo">${patgoLogoHTML()}</div>
        <h1 class="start-title" id="screen-title" tabindex="-1">PAT testing, logged as fast as you test</h1>
        <p class="start-lead">Works with or without signal. Certificates made on site. Your jobs kept safe.</p>
      </div>
      <div class="start-foot">
        ${offlineNote}${jobsCard}${msg}
        <button class="btn-primary wall-create" id="wall-create" data-action="wall-create">Create an account</button>
        <p class="start-note" id="wall-trial">Free for ${trialDays} days, no card needed</p>
        <button class="btn-secondary" id="wall-sign-in" data-action="wall-sign-in">Sign in</button>
        ${cloudWallShows() ? '' : '<button class="link-btn cloud-other" id="wall-without" data-action="wall-without">Use it without an account</button>'}
      </div>
    </div>`;
  }
  // Back is each step's own way out: a code goes back to the address, Google is cancelled. A password
  // being chosen has none (V144 2A: a new account isn't finished without one; a forgotten one has Not now).
  const back = c.status === 'signed-in' ? '' : c.googlePending ? 'cloud-google-cancel' : c.status === 'code-sent' ? 'cloud-change-email' : c.useCode ? 'cloud-use-password' : 'wall-back';
  const signIn = !c.signup && !c.useCode && !c.googlePending && c.status === 'signed-out';
  return `
    <div class="screen start-page" id="account-wall">
      ${pageTopHTML({ title: _startPageTitle(c), back, backId: 'wall-back', how: false })}
      <div class="start-logo start-logo-small">${patgoLogoHTML()}</div>
      ${offlineNote}
      ${c.status === 'signed-in' ? `<div class="start-card">${cloudPasswordFormHTML(c, msg, dis, busy, true)}</div>` : cloudSignedOutCardsHTML(c, msg, dis, busy, true)}
      ${jobsCard}
      ${signIn ? '<div class="start-foot"><p class="start-tell" id="wall-already"><strong>Already use PATGo?</strong> Your name, testers, certificate settings and recent jobs come down by themselves. There&rsquo;s nothing to set up again.</p></div>' : ''}
    </div>
  `;
}

// v85 (decisions 1A/2A): what Settings → Cloud shows until this phone has been
// unlocked (cloud.js cloudPagesUnlocked). A screen, not a sheet, and the only
// render() on it comes from the Unlock tap — MAP rule 3 is not in play.
// ⚠ Also painted for a cloud page reached while locked (render-core.js), so it
// must never assume it was opened from the Cloud group.
function renderCloudLocked() {
  const hasCloud = typeof cloudAvailable === 'function' && cloudAvailable();
  const msg = state.cloudCodeMessage
    ? `<p class="muted cloud-msg" id="cloud-access-msg" role="status">${escapeHTML(state.cloudCodeMessage)}</p>` : '';
  const body = hasCloud ? `
      <div class="info-card" id="cloud-locked">
        <h3>Invite-only test</h3>
        <p class="muted" style="font-size:0.8125rem">The cloud is being tested with a few engineers before it opens to everyone. Enter your access code to continue. You'll only be asked once on this device.</p>
        <label class="label" for="cloud-access-code">Access code</label>
        <input class="input cloud-code-input" id="cloud-access-code" type="text" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="Code">
        ${msg}
        <button class="btn-primary" id="cloud-unlock" data-action="cloud-unlock" style="margin-top:10px">Unlock</button>
      </div>` : `
      <div class="info-card" id="cloud-locked">
        <p class="muted">Cloud isn't available on this copy of the app.</p>
      </div>`;
  return `
    <div class="screen" id="cloud-locked-page">
      ${renderSettingsSubHeader('Account & Sync', false)}
      ${body}
    </div>
  `;
}

// V224: How Syncing Works, opened from Account & Sync: what goes, what stays, and how much of each has
// gone. Read-only, so results may repaint it (_syncRepaint). Counting reads every job, so only here and there.
function renderCloudSync() {
  const c = state.cloud || {}, signedIn = c.status === 'signed-in';
  let now = '';
  if (signedIn && typeof syncStatusSummary === 'function') {
    const sum = syncStatusSummary();
    // v83 (decision 1B): which tester is in use now travels, so say which it is.
    const inst = (typeof activeInstrument === 'function') ? activeInstrument() : null;
    const stamp = (v) => v
      ? escapeHTML(new Date(v).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : 'Never';
    const of = (id, title, k, n) => n ? setRowHTML({ id, title, value: k === n ? `All ${n}` : `${k} of ${n}` }) : '';
    now = `
      <h2 class="set-h">In the cloud and up to date</h2>
      <div class="set-list" id="sync-details">
        ${of('sync-counts', 'Jobs', sum.upToDate, sum.total) || setRowHTML({ id: 'sync-counts', title: 'Jobs', value: 'None yet' })}
        ${sum.phReady ? of('sync-ph-counts', 'Photos', sum.phUp, sum.phTotal) : ''}
        ${sum.phReady && sum.phCloudOnly ? setRowHTML({ id: 'sync-ph-cloud', title: 'Photos only in the cloud', value: String(sum.phCloudOnly) }) : ''}
        ${of('sync-rec-counts', 'Clients and sites', sum.recUpToDate, sum.recTotal)}
        ${of('sync-list-counts', 'Testers and presets', sum.listUpToDate, sum.listTotal)}
        ${of('sync-rp-counts', 'Report settings and templates', sum.rpUpToDate, sum.rpTotal)}
        ${of('sync-gs-counts', 'General settings', sum.gsUpToDate, sum.gsTotal)}
        ${inst ? setRowHTML({ id: 'sync-inuse', title: 'Tester in use', sub: escapeHTML(instrumentDisplayName(inst)) + ', the same on each of your devices' }) : ''}
        ${setRowHTML({ id: 'sync-last', title: 'Last sent', value: stamp(sum.lastPushAt) })}
        ${setRowHTML({ id: 'sync-last-pull', title: 'Last checked', value: stamp(sum.lastPullAt) })}
      </div>
      ${_accountMsgHTML(c)}
      <button class="btn-secondary set-wide-btn" id="cloud-check" data-action="cloud-check" ${c.busy ? 'disabled' : ''}>${c.busy ? 'Checking…' : 'Check the connection'}</button>`;
  }
  return `
    <div class="screen" id="cloud-sync-page">
      ${renderSettingsSubHeader('How Syncing Works')}
      ${signedIn ? '' : '<p class="muted" id="sync-signed-out">You’re not signed in, so nothing leaves this device.</p>'}
      <div class="info-card set-prose">
        <h3>What’s sent</h3>
        <p>Your jobs, clients and sites, testers, presets and report settings are copied both ways between this device and the cloud. They go a few seconds after you stop logging. PATGo looks for changes when you sign in, reopen it or get signal back.</p>
        <p>Photos go up after their job, while PATGo is open. They don&rsquo;t come down by themselves: one that&rsquo;s only in the cloud shows a &#9729;, and comes down when you tap it.</p>
        <h3>What stays on this device</h3>
        <p>Theme, sound, vibration, the barcode scanner and which preset is in use are set on each device. The example job is never sent.</p>
        <h3>When you remove something</h3>
        <p>Taking a job off this device leaves it in the cloud, and finished jobs move there by themselves unless you&rsquo;ve switched that off in Device Storage. Deleting a job everywhere, or a client, site, tester or preset, takes it off your other devices too. Jobs that used a deleted tester keep their own copy of its details.</p>
        <p>It&rsquo;s still worth saving a backup file of your own now and then.</p>
      </div>
      ${now}
    </div>
  `;
}

// v81 decision 2A. The jobs the app would not decide on its own. This card is
// the whole reason a held job is safe: nothing was overwritten, and the question
// is asked in terms an engineer can actually answer. Plain language throughout;
// "fingerprint", "conflict" and "cursor" are our words, not his.
//
// v82 (Peter, after V81: "make it clear what's different rather than just
// saying it's different"). Three changes:
//   • every button says what it DOES for that situation — "Keep it deleted",
//     "Bring it back" — rather than the same two labels for five questions;
//   • a job that exists on both sides gets "What's different?", which fetches
//     the cloud copy and opens a read-only comparison (decision 6A);
//   • clients and sites are asked about here too, grouped under their own
//     heading, with both names right on the card (decision 7A).
// V206: a clash with the office's correction, in words. Escaped: it all came from the cloud.
function syncFixWho(f) { return escapeHTML(f.who || 'The office') + escapeHTML(correctionRoleText(f.role)); }
function syncFixLine(c) {
  const label = CLOUD_FIX_LABELS[c.f] || c.f;
  return `${c.a ? `Item ${escapeHTML(c.a)} · ` : ''}${escapeHTML(label)}: you have ${escapeHTML(correctionValueText(c.f, c.x))}, corrected to ${escapeHTML(correctionValueText(c.f, c.y))}`;
}
function syncHeldUndoAsk(key) {
  const h = syncHeldList().find(x => syncHeldKey(x) === String(key));
  if (!h || !h.fix) return;
  const who = h.fix.who || 'the office';
  openConfirmSheet({ title: 'Undo the correction?', message: `This puts back what this device had, over ${who}’s correction. The office will see that you did. If the job has a certificate, it will need making again.`,
    confirmLabel: 'Undo the correction', onConfirm: () => syncHeldResolve(key, 'undo') });
}
function renderSyncHeld(sy) {
  if (typeof syncHeldList !== 'function') return '';
  const held = syncHeldList();
  if (!held.length) return '';
  const resolving = (sy && sy.resolving) || null;
  const diffing = (sy && sy.diffing) || null;
  const n = (v, one, many) => `${v} ${v === 1 ? one : many}`;
  const keyOf = (h) => (typeof syncHeldKey === 'function') ? syncHeldKey(h) : String(h.id);
  const btns = (key, dis, phone, cloud) => `
        <button class="backup-action-btn" data-action="sync-keep-phone" data-arg="${escapeHTML(key)}" ${dis} style="margin-top:8px">${icon('smartphone')} ${phone}</button>
        ${cloud ? `<button class="link-btn" data-action="sync-keep-cloud" data-arg="${escapeHTML(key)}" ${dis} style="margin-top:8px">${icon('cloud')} ${cloud}</button>` : ''}`;

  const jobRow = (h) => {
    const key = keyOf(h);
    const name = h.name ? escapeHTML(h.name) : 'Untitled job';
    const dis = resolving === key ? 'disabled' : '';
    const here = h.localItems == null ? '' : n(h.localItems, 'item', 'items');
    const there = h.cloudItems == null ? '' : n(h.cloudItems, 'item', 'items');
    let what, phone = 'Keep this device\u2019s copy', cloud = 'Use the cloud copy', compare = false;
    if (h.reason === 'deleted-elsewhere') {
      what = `Deleted on your other device, but this device has changes that were never sent${here ? ` (${here} here)` : ''}.`;
      phone = 'Keep this job'; cloud = 'Delete it here too';
    } else if (h.reason === 'deleted-here') {
      what = `You deleted this job on this device, and it\u2019s back in the cloud${there ? ` with ${there}` : ''}.`;
      phone = 'Keep it deleted'; cloud = 'Bring it back';
    } else if (h.reason === 'fewer-items') {
      what = `The cloud copy has fewer items than this device (${h.cloudItems} against ${h.localItems}). Using it would remove items from this device.`;
      compare = true;
    } else if (h.reason === 'unreadable') {
      what = `The cloud copy of this job can\u2019t be read. Nothing on this device has been touched.`;
      phone = 'Replace the cloud copy with this device\u2019s'; cloud = '';
    } else if (h.fix) {   // V206
      const who = syncFixWho(h.fix);
      if (h.fix.wait) return `
      <div class="info-card sync-held-row" data-held-id="${escapeHTML(key)}" style="margin-top:8px"><p><strong>${name}</strong></p>
        <p class="muted" style="font-size:0.8125rem">${who} corrected this job while you had changes of your own. They don&rsquo;t clash: both are kept, and go together once you leave the job&rsquo;s testing screen.</p></div>`;
      return `
      <div class="info-card sync-held-row" data-held-id="${escapeHTML(key)}" style="margin-top:8px">
        <p><strong>${name}</strong></p>
        <p class="muted" style="font-size:0.8125rem">${who} corrected this job, and you changed the same ${h.fix.ch.some(c => c.a) ? 'item' : 'thing'} on this device.</p>
        <ul class="cfx-changes">${h.fix.ch.map(c => `<li>${syncFixLine(c)}</li>`).join('')}</ul>
        <button class="backup-action-btn" data-action="sync-keep-both" data-arg="${escapeHTML(key)}" ${dis} style="margin-top:8px">${icon('check')} Keep the correction, and my other changes</button>
        <button class="link-btn" data-action="sync-keep-undo" data-arg="${escapeHTML(key)}" ${dis} style="margin-top:8px">${icon('smartphone')} Put back what I had&hellip;</button>
      </div>`;
    } else {
      what = `Changed on this device and on your other device since it was last sent. This device: ${here} &middot; cloud: ${there}.`;
      compare = true;
    }
    const busyDiff = diffing === String(h.id);
    const cmp = compare
      ? `<button class="backup-action-btn" data-action="sync-held-diff" data-arg="${escapeHTML(String(h.id))}" ${busyDiff || dis ? 'disabled' : ''} style="margin-top:8px">${busyDiff ? 'Checking\u2026' : icon('search') + ' What\u2019s different?'}</button>`
      : '';
    return `
      <div class="info-card sync-held-row" data-held-id="${escapeHTML(key)}" style="margin-top:8px">
        <p><strong>${name}</strong></p>
        <p class="muted" style="font-size:0.8125rem">${what}</p>
        ${cmp}${btns(key, dis, phone, cloud)}
      </div>`;
  };

  // '' is Unassigned; null is a client this phone doesn't have.
  const parent = (p) => p === '' ? 'Unassigned' : (p == null ? 'a client not on this device' : escapeHTML(p));
  const recRow = (h) => {
    const key = keyOf(h);
    const isSite = h.kind === 'site';
    const tag = isSite ? 'Site' : 'Client';
    const title = h.name ? escapeHTML(h.name) : (isSite ? 'Unnamed site' : 'Unnamed client');
    const dis = resolving === key ? 'disabled' : '';
    const nm = (v) => `<strong>${escapeHTML(v || '')}</strong>`;
    const under = (p) => isSite ? ` under ${parent(p)}` : '';
    let lines = [], phone = 'Keep this device\u2019s', cloud = 'Use the cloud\u2019s';
    if (h.reason === 'deleted-elsewhere') {
      lines.push(`Deleted on your other device, but changed on this device first. This device has it as ${nm(h.localName)}${under(h.localParent)}.`);
      phone = 'Keep it'; cloud = 'Delete it here too';
    } else if (h.reason === 'deleted-here') {
      lines.push(`You deleted this on this device, but your other device still has it as ${nm(h.cloudName)}${under(h.cloudParent)}.`);
      phone = 'Keep it deleted'; cloud = 'Bring it back';
    } else if (h.reason === 'unreadable') {
      lines.push(`The cloud copy can\u2019t be read. Nothing on this device has been touched.`);
      phone = 'Replace the cloud copy with this device\u2019s'; cloud = '';
    } else {
      lines.push('Changed on this device and on your other device.');
      if ((h.localName || '') !== (h.cloudName || '')) {
        lines.push(`Name &mdash; this device: ${nm(h.localName)} &middot; cloud: ${nm(h.cloudName)}`);
      }
      if (isSite && h.localParent !== h.cloudParent) {
        lines.push(`Client &mdash; this device: <strong>${parent(h.localParent)}</strong> &middot; cloud: <strong>${parent(h.cloudParent)}</strong>`);
      }
      // V98: a site's notes — described (Written / Different / None), never shown.
      if (isSite) {
        for (const f of (h.diffs || [])) {
          lines.push(`${escapeHTML(f.label)} &mdash; this device: <strong>${escapeHTML(f.here || '')}</strong> &middot; cloud: <strong>${escapeHTML(f.cloud || '')}</strong>`);
        }
      }
    }
    return `
      <div class="info-card sync-held-row" data-held-id="${escapeHTML(key)}" style="margin-top:8px">
        <p><span class="muted" style="font-size:0.75rem">${tag}</span><br><strong>${title}</strong></p>
        ${lines.map(l => `<p class="muted" style="font-size:0.8125rem">${l}</p>`).join('')}
        ${btns(key, dis, phone, cloud)}
      </div>`;
  };

  // v83: instruments, presets and the tester in use. Same answers, worded for
  // what each is. Changed-on-both cards list the fields that differ (h.diffs),
  // because "changed" alone is no help deciding which calibration date is right.
  const blank = (v) => (v == null || v === '') ? '<span class="muted">blank</span>' : `<strong>${escapeHTML(v)}</strong>`;
  const listRow = (h) => {
    const key = keyOf(h);
    const dis = resolving === key ? 'disabled' : '';
    // v84: report templates and the report settings row share these cards.
    const isTpl = h.kind === 'template';
    const isReport = h.kind === 'settings' && h.id === SYNC_REPORT_ID;
    // v86: a general-settings row is tagged by its group name, with no title.
    const isGen = h.kind === 'settings' && typeof syncGeneralName === 'function' && SYNC_GENERAL_IDS.indexOf(h.id) !== -1;
    const isInst = h.kind === 'instrument', isPreset = h.kind === 'preset', isUse = h.kind === 'settings' && !isReport && !isGen;
    const tag = isGen ? escapeHTML(syncGeneralName(h.id)) : (isInst ? 'Instrument' : (isPreset ? 'Preset' : (isTpl ? 'Report template' : (isReport ? 'Report settings' : 'Tester in use'))));
    const title = (isUse || isReport || isGen) ? '' : (h.name ? escapeHTML(h.name) : (isInst ? 'Unnamed instrument' : (isTpl ? 'Unnamed template' : 'Unnamed preset')));
    const lines = [];
    let phone = 'Keep this device\u2019s', cloud = 'Use the cloud\u2019s';
    if (h.reason === 'deleted-elsewhere') {
      if (h.inUse) {
        lines.push('Deleted on your other device &mdash; and it\u2019s the tester this device is using. Keep it, or delete it here too and this device moves to your next instrument.');
      } else if (h.onlyOne) {
        lines.push('Deleted on your other device, but it\u2019s the only preset on this device, and there must always be one.');
      } else {
        lines.push('Deleted on your other device, but changed on this device first.');
      }
      if (isInst) lines.push('Jobs that used it keep their own copy of its details either way.');
      phone = 'Keep it here'; cloud = h.onlyOne ? '' : 'Delete it here too';
    } else if (h.reason === 'deleted-here') {
      lines.push('You deleted this on this device, but your other device still has it.');
      phone = 'Keep it deleted'; cloud = 'Bring it back';
    } else if (h.reason === 'unreadable') {
      lines.push('The cloud copy can\u2019t be read. Nothing on this device has been touched.');
      phone = 'Replace the cloud copy with this device\u2019s'; cloud = '';
    } else if (isUse) {
      lines.push(`You switched tester on this device and on your other device. This device: ${blank(h.localName)} &middot; other device: ${h.cloudName == null ? 'a tester not on this device yet' : blank(h.cloudName)}`);
      phone = h.localName ? 'Use ' + escapeHTML(h.localName) : phone;
      cloud = h.cloudName ? 'Use ' + escapeHTML(h.cloudName) : cloud;
    } else {
      lines.push('Changed on this device and on your other device.');
      for (const f of (h.diffs || [])) {
        lines.push(`${escapeHTML(f.label)} &mdash; this device: ${blank(f.here)} &middot; cloud: ${blank(f.cloud)}`);
      }
    }
    return `
      <div class="info-card sync-held-row" data-held-id="${escapeHTML(key)}" style="margin-top:8px">
        <p><span class="muted" style="font-size:0.75rem">${tag}</span>${title ? `<br><strong>${title}</strong>` : ''}</p>
        ${lines.map(l => `<p class="muted" style="font-size:0.8125rem">${l}</p>`).join('')}
        ${btns(key, dis, phone, cloud)}
      </div>`;
  };

  const jobs = held.filter(h => !h.kind || h.kind === 'session');
  const recs = held.filter(h => h.kind === 'client' || h.kind === 'site');
  // v84: report settings and templates get their own heading.
  const isRp = (h) => h.kind === 'template' || (h.kind === 'settings' && h.id === SYNC_REPORT_ID);
  const reps = held.filter(isRp);
  // v86: general settings under their own heading too.
  const isGs = (h) => h.kind === 'settings' && SYNC_GENERAL_IDS.indexOf(h.id) !== -1;
  const gens = held.filter(isGs);
  const lists = held.filter(h => h.kind && h.kind !== 'session' && h.kind !== 'client' && h.kind !== 'site' && !isRp(h) && !isGs(h));
  const groups = (jobs.length ? 1 : 0) + (recs.length ? 1 : 0) + (lists.length ? 1 : 0) + (reps.length ? 1 : 0) + (gens.length ? 1 : 0);
  const sub = (id, text) => `<h4 id="${id}" style="margin:14px 0 0;font-size:0.875rem">${text}</h4>`;
  return `
    <div class="info-card" id="sync-held" style="margin-top:12px">
      <h3>Needs a decision</h3>
      <p class="muted" style="font-size:0.8125rem">Nothing has been changed on this device. ${held.length === 1 ? 'This one' : 'These'} couldn\u2019t be settled automatically without the risk of losing work, so choose which copy to keep.</p>
    </div>
    ${jobs.length && groups > 1 ? sub('sync-held-jobs', 'Jobs') : ''}
    ${jobs.map(jobRow).join('')}
    ${recs.length ? sub('sync-held-records', 'Clients &amp; Sites') : ''}
    ${recs.map(recRow).join('')}
    ${lists.length ? sub('sync-held-lists', 'Instruments &amp; presets') : ''}
    ${lists.map(listRow).join('')}
    ${reps.length ? sub('sync-held-reports', 'Report settings &amp; templates') : ''}
    ${reps.map(listRow).join('')}
    ${gens.length ? sub('sync-held-general', 'General settings') : ''}
    ${gens.map(listRow).join('')}`;
}

// v82 (decision 6A): the read-only comparison for one held job. Built from the
// display text syncJobDiff() returns; nothing here reads the cloud or state.
// A read-only sheet — no inputs — so the page may render under it (MAP rule 3),
// though _syncSafeToRepaint() holds sync's own repaints until it closes.
function openSyncDiffSheet(entry, diff) {
  if (typeof _openSheet !== 'function' || !diff) return;
  const max = (typeof SYNC_DIFF_LIST_MAX === 'number') ? SYNC_DIFF_LIST_MAX : 20;
  const n = (v, one, many) => `${v} ${v === 1 ? one : many}`;
  const val = (v) => v == null ? '' : `<strong>${escapeHTML(v)}</strong>`;
  const pair = (f) => (f.here == null && f.cloud == null)
    ? `${escapeHTML(f.label)} ${/details$|Readings$/.test(f.label) ? 'are' : 'is'} different`
    : `${escapeHTML(f.label)} &mdash; this device: ${val(f.here)} &middot; cloud: ${val(f.cloud)}`;
  const row = (inner) => `<div style="padding:6px 0;border-top:1px solid var(--border);font-size:0.8125rem;line-height:1.45">${inner}</div>`;
  const more = (total) => total > max ? `<p class="muted" style="font-size:0.75rem;margin:6px 0 0">and ${total - max} more</p>` : '';
  const section = (id, title, list, render) => list.length ? `
      <h4 id="${id}" style="margin:14px 0 4px;font-size:0.875rem">${title}</h4>
      ${list.slice(0, max).map(x => row(render(x))).join('')}${more(list.length)}` : '';

  const summary = [];
  if (diff.onlyHere.length) summary.push(`${n(diff.onlyHere.length, 'item', 'items')} only on this device`);
  if (diff.onlyCloud.length) summary.push(`${n(diff.onlyCloud.length, 'item', 'items')} only in the cloud`);
  if (diff.changed.length) summary.push(`${n(diff.changed.length, 'item', 'items')} changed`);
  if (diff.unchanged) summary.push(`${n(diff.unchanged, 'item', 'items')} the same`);

  // What each answer would actually do, in the terms of THIS comparison.
  const effects = [];
  if (diff.onlyHere.length) effects.push(`Using the cloud copy would remove the ${n(diff.onlyHere.length, 'item', 'items')} only on this device.`);
  if (diff.onlyCloud.length) effects.push(`Keeping this device\u2019s copy would remove the ${n(diff.onlyCloud.length, 'item', 'items')} only in the cloud.`);
  if (diff.changed.length || diff.details.length) effects.push('Anything changed takes the version from whichever copy you keep.');

  const name = entry && entry.name ? escapeHTML(entry.name) : 'Untitled job';
  const body = diff.none
    ? `<p class="muted" id="sync-diff-none" style="font-size:0.8125rem">No differences found: the two copies hold the same details and items. Either answer leaves you with the same job.</p>`
    : `
      <p class="muted" id="sync-diff-summary" style="font-size:0.8125rem;margin:0 0 6px">${summary.join(' &middot; ')}</p>
      ${effects.map(e => `<p class="muted" style="font-size:0.8125rem;margin:0 0 6px">${e}</p>`).join('')}
      ${section('sync-diff-details', 'Job details', diff.details, pair)}
      ${section('sync-diff-here', 'Only on this device', diff.onlyHere, (l) => escapeHTML(l))}
      ${section('sync-diff-cloud', 'Only in the cloud', diff.onlyCloud, (l) => escapeHTML(l))}
      ${section('sync-diff-changed', 'Changed', diff.changed, (c) =>
        `<strong>${escapeHTML(c.label)}</strong>${c.fields.map(f => `<br>${pair(f)}`).join('')}`)}`;

  const { sheet, backdrop, cleanup } = _openSheet('What\u2019s different');
  sheet.id = 'sync-diff-sheet';
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">What\u2019s different</h3>
      <button class="fail-close-btn" id="sync-diff-x" aria-label="Close">&times;</button>
    </div>
    <div class="sheet-scroll" style="margin:0 0 12px">
      <p style="margin:0 0 6px"><strong>${name}</strong> &middot; this device ${n(diff.hereCount, 'item', 'items')}, cloud ${n(diff.cloudCount, 'item', 'items')}</p>
      ${body}
    </div>
    <button class="btn-primary sheet-pin" id="sync-diff-close">Close</button>
  `;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  const x = document.getElementById('sync-diff-x');
  const ok = document.getElementById('sync-diff-close');
  if (x) x.addEventListener('click', cleanup);
  if (ok) ok.addEventListener('click', cleanup);
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);   // V123 (3A)
}

// V224 (r5): both prices in full on the page, each with its own button. The seats are the ones the plan
// will carry on the day (plan.js billingSeats), so the figure is what Stripe will ask for.
function planPickHTML(every, dis) {
  const year = every === 'year', seats = billingSeats(), base = PLAN_PENCE.base[every], each = PLAN_PENCE.seat[every];
  const pd = (p) => '£' + (p % 100 === 0 ? String(p / 100) : (p / 100).toFixed(2));
  const total = base + seats * each;
  const made = seats ? `${pd(base)} for you, and ${seats === 1 ? '1 engineer or team leader' : `${seats} engineers or team leaders`} at ${pd(each)}`
    : year ? `The same as ${pd(Math.round(total / 12))} a month` : 'Change to yearly whenever you like';
  return `
      <section class="plan-pick${year ? ' is-best' : ''}" id="plan-${every}" aria-label="${year ? 'Yearly' : 'Monthly'}">
        <div class="plan-pick-top"><h3>${year ? 'Yearly' : 'Monthly'}</h3>${year ? '<span class="plan-free">2 months free</span>' : ''}</div>
        <p class="plan-price"><strong>${pd(total)}</strong> a ${every}</p>
        <p class="plan-made">${made}</p>
        <button class="${year ? 'btn-primary' : 'btn-secondary set-wide-btn'}" id="billing-${every}" data-action="billing-choose" data-arg="${every}" ${dis}>Choose ${year ? 'yearly' : 'monthly'}</button>
      </section>`;
}

// V142 (2A): the Subscription page — the plan, Subscribe / Manage billing.
// Words and rules in plan.js (billingView, optional — MAP rule 6); paying is
// Stripe's own pages in a window (plan.js). Read on every open (setView).
// No inputs: async results may repaint it (MAP rule 3 is not in play).
function renderCloudSubscription() {
  const v = (typeof billingView === 'function') ? billingView() : { kind: 'off', lines: [], actions: [] };
  const b = state.billing || {};
  let body;
  if (v.kind === 'off') {
    body = `
      <div class="info-card">
        <p class="muted">Paying isn't available on this copy of the app.</p>
      </div>`;
  } else if (v.kind === 'signedOut') {
    body = `
      <div class="info-card">
        <p class="muted">Sign in to see your plan.</p>
        <button class="backup-action-btn" id="billing-account" data-action="settings-page" data-arg="cloudAccount" style="margin-top:8px">Account ›</button>
      </div>`;
  } else {
    const busy = !!b.pending;
    const dis = busy || b.reading ? 'disabled' : '';
    const msg = b.message ? `<p class="muted cloud-msg" id="billing-msg" role="status">${escapeHTML(b.message)}</p>` : '';
    const btn = {
      card: `<button class="btn-primary" id="billing-card" data-action="billing-card" ${dis} style="margin-top:10px">Update card</button>`,
      manage: `<button class="backup-action-btn" id="billing-manage" data-action="billing-manage" ${dis} style="margin-top:8px">Manage billing</button>`,
      // V169 (3A): monthly ↔ yearly in PATGo (Stripe's page can't with seats on it)
      toYear: `<button class="backup-action-btn" id="billing-switch" data-action="billing-switch" ${dis} style="margin-top:8px">Switch to yearly — two months free</button>`,
      toMonth: `<button class="backup-action-btn" id="billing-switch" data-action="billing-switch" ${dis} style="margin-top:8px">Switch to monthly</button>`,
    };
    const wait = busy ? `
        <p class="muted" id="billing-wait">${b.pending === 'checkout' ? 'Continue in the Stripe window, then come back here — this page updates by itself.' : b.pending === 'switch' ? 'Changing your plan with Stripe…' : 'Your billing page is open in the Stripe window. Close it when you’re finished — this page updates by itself.'}</p>
        ${b.pending === 'switch' ? '' : '<button class="backup-action-btn" id="billing-cancel-wait" data-action="billing-cancel-wait" style="margin-top:6px">Done</button>'}` : '';   /* V169.1: Done (was Cancel) */
    const pick = v.actions.indexOf('subscribe') !== -1 && !busy, others = v.actions.map((a) => btn[a] || '').join('');
    const note = `<p class="muted plan-stripe" id="billing-note">Stripe takes the payment. PATGo never sees your card. ${typeof TERMS_URL === 'string' ? `<a href="${escapeHTML(TERMS_URL)}#refunds" id="billing-terms" target="_blank" rel="noopener noreferrer">Cancelling and refunds</a>` : ''}</p>`;
    body = pick ? `
      <div class="plan-say" id="billing-card-${escapeHTML(v.kind)}">
        <h2 id="billing-title">${escapeHTML(v.title || 'Your plan')}</h2>
        ${v.lines.map((l, i) => `<p id="billing-line-${i}">${escapeHTML(l)}</p>`).join('')}
        ${msg}
      </div>
      <div class="plan-picks">${planPickHTML('year', dis)}${planPickHTML('month', dis)}</div>
      <ul class="plan-has"><li>${icon('check')}<span>Every part of PATGo, on all your devices</span></li><li>${icon('check')}<span>Office staff are free</span></li>
        <li>${icon('check')}<span>Your jobs kept safe in the cloud</span></li><li>${icon('check')}<span>Cancel any time. It runs to the end of what you’ve paid for</span></li></ul>
      ${others}
      ${note}` : `
      <div class="info-card" id="billing-card-${escapeHTML(v.kind)}">
        <h2 id="billing-title">${escapeHTML(v.title || 'Your plan')}</h2>
        ${v.lines.map((l, i) => `<p class="muted" id="billing-line-${i}">${escapeHTML(l)}</p>`).join('')}
        ${msg}
        ${wait || others}
      </div>
      ${note}`;
  }
  return `
    <div class="screen" id="cloud-subscription-page">
      ${renderSettingsSubHeader('Subscription')}
      ${body}
    </div>
  `;
}


// ===== V100: the 100 moment (9A) and "PATGo tests itself" (10A) =====
// The 100th version. Neither piece writes ANYTHING — no storage, no sync, no
// backup (11A) — and both skip their animation when iPhone's Reduce Motion is on.
// Neither sheet has an input, so render() may run while one is open (MAP rule 3).
//
// ⚠ iOS (MAP rule 12): no @keyframes. Everything moves by CSS TRANSITIONS on
// elements already in the DOM, started from script after a forced reflow and the
// next frame (_partyNextFrame — two RAFs, with a setTimeout fallback). If the
// script never runs, the resting state is the finished picture: the "100" is
// visible, the sparks stay invisible, the test sheet shows its current step.

function _partyReducedMotion() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  catch (e) { return false; }
}
function _partyNum(n) {
  try { return Number(n).toLocaleString('en-GB'); } catch (e) { return String(n); }
}
function _partyNextFrame(fn) {
  let done = false;
  const run = () => { if (done) return; done = true; try { fn(); } catch (e) {} };
  try { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(run)); } catch (e) {}
  setTimeout(run, 80);
}

// --- the 100 moment: the top of the V100 welcome, and About's replay (9A) ---
function v100HeroHTML() {
  let stats = null;
  try { stats = (typeof computeAppStats === 'function') ? computeAppStats() : null; } catch (e) { stats = null; }
  const line = stats
    ? `You've tested <strong>${_partyNum(stats.items)}</strong> item${stats.items === 1 ? '' : 's'} with PATGo.`
    : 'Here\u2019s to your first hundred items.';
  // Sparks only until they have been fired once for this showing — a repaint
  // mid-way (a sync, a toast) then can't fire them a second time.
  const sparks = state.partySparked ? '' : `<div class="party-sparks" id="party-sparks" aria-hidden="true">${
    Array.from({ length: PARTY_SPARKS }, (_, i) => `<span class="party-spark party-spark-${i % 3}"></span>`).join('')}</div>`;
  return `
      <div class="party-hero">
        <div class="party-logo-wrap"><img class="welcome-logo" src="icon-192.png" alt="PATGo" width="64" height="64">${sparks}</div>
        <div class="party-100" id="party-100" aria-hidden="true">100</div>
        <div class="party-title">One hundred versions of PATGo</div>
        <p class="party-line">${line}</p>
      </div>`;
}

function renderPartyModal() {
  if (!state.partyOpen) return '';
  return `
    <div class="modal-backdrop" data-action="party-close" style="z-index:300"></div>
    <div class="bulk-sheet party-sheet" style="z-index:301" role="dialog" aria-label="PATGo V100">
      <div class="bulk-sheet-handle"></div>
      ${v100HeroHTML()}
      <p class="muted party-thanks sheet-scroll">Thank you for testing with PATGo.</p>
      <button class="btn-primary sheet-pin" data-action="party-close">Close</button>
    </div>
  `;
}
function partyOpen() {
  state.partyOpen = true;
  state.partySparked = false;
  render();
}

// Called at the end of every render() (render-core.js). Fires the sparks once.
function partyAfterRender() {
  const box = document.getElementById('party-sparks');
  if (!box) return;
  state.partySparked = true;
  if (_partyReducedMotion()) return;
  const hundred = document.getElementById('party-100');
  const sparks = Array.from(box.children || []);
  if (hundred) { hundred.style.transition = 'none'; hundred.style.transform = 'scale(0.4)'; void hundred.offsetWidth; }
  _partyNextFrame(() => {
    if (hundred) { hundred.style.transition = ''; hundred.style.transform = ''; }
    sparks.forEach((el, i) => {
      const ang = (i / sparks.length) * Math.PI * 2 + (i % 2 ? 0.22 : 0);
      const r = 58 + (i % 3) * 20;
      el.style.opacity = '1';
      el.style.transform = `translate(${Math.round(Math.cos(ang) * r)}px, ${Math.round(Math.sin(ang) * r)}px) scale(0.5)`;
    });
    setTimeout(() => sparks.forEach(el => { el.style.opacity = '0'; }), 480);
  });
}

// --- "PATGo tests itself" (10A): seven taps on About's title ---
// Steps: 0…3 = that reading is being tested (the ones before it are done);
// 4 = all four done; 5 = the PASS sticker; 6 = the certificate. Each step is
// painted IN PLACE (class changes, so the CSS transitions run); render() draws
// whatever step state.egg holds, so a repaint mid-test simply continues.
// The rows and step numbers are in config.js (EGG_ROWS…) — 09u: this file
// declares no top-level binding but GLOSSARY_GROUPS. The tap count and the timer
// live in state (eggTaps; egg.timer), memory only.

function aboutTitleTapped() { _aboutTaps('title', eggOpen); }
// V219 (R122 4A): the 100 moment (V100 9A) lost its button; seven taps on "What's new" play it. ⚠ Hidden on
// purpose, like the self-test and tested.js’s page (V208): never in Help, About or What's new.
function aboutNewTapped() { _aboutTaps('new', partyOpen); }
function _aboutTaps(which, open) {
  const now = Date.now();
  const tp = state.eggTaps || (state.eggTaps = { n: 0, at: 0 });
  if (now - tp.at > EGG_TAP_GAP_MS || (tp.on || 'title') !== which) tp.n = 0;
  tp.on = which;
  tp.n++;
  tp.at = now;
  if (tp.n >= EGG_TAPS) { tp.n = 0; open(); return; }
  const left = EGG_TAPS - tp.n;
  if (left <= 3 && typeof showToast === 'function') showToast(`${left} more\u2026`);
}

function _eggStopTimer() {
  if (state.egg && state.egg.timer) { clearTimeout(state.egg.timer); state.egg.timer = null; }
}
function eggOpen() {
  _eggStopTimer();
  state.egg = { step: _partyReducedMotion() ? EGG_FINAL : 0, timer: null };
  render();
  if (state.egg && state.egg.step < EGG_FINAL) _eggSchedule();
}
function eggClose() {
  _eggStopTimer();
  state.egg = null;
  render();
}
function _eggDelay(step) {
  if (step < EGG_ROWS.length) return 700;     // a reading being taken
  if (step === EGG_ROWS.length) return 350;   // all done → the sticker
  return 1500;                                // admire the sticker → the certificate
}
function _eggSchedule() {
  const st = state.egg;
  if (!st) return;
  st.timer = setTimeout(() => {
    st.timer = null;
    if (state.egg !== st) return;             // closed, or started again
    st.step = Math.min(EGG_FINAL, st.step + 1);
    _eggPaint();
    if (st.step < EGG_FINAL) _eggSchedule();
  }, _eggDelay(st.step));
}
function _eggRowClass(i, step) {
  return 'egg-row ' + (i < step ? 'is-done' : (i === step ? 'is-testing' : 'is-waiting'));
}
function _eggPaint() {
  const st = state.egg;
  if (!st) return;
  const root = document.getElementById('egg-sheet');
  if (!root) return;
  EGG_ROWS.forEach((r, i) => {
    const el = document.getElementById('egg-row-' + i);
    if (el) el.className = _eggRowClass(i, st.step);
  });
  const sticker = document.getElementById('egg-sticker');
  if (sticker && st.step >= EGG_STICKER_STEP) sticker.classList.add('is-on');
  if (st.step >= EGG_FINAL) {
    root.classList.add('is-flipped');
    const cert = document.getElementById('egg-cert');
    if (cert) _partyNextFrame(() => cert.classList.add('is-shown'));
  }
}

// The certificate's numbers — read from what the app already counts, never stored.
function _eggCertData() {
  let stats = null;
  try { stats = (typeof computeAppStats === 'function') ? computeAppStats() : null; } catch (e) { stats = null; }
  const jobs = (state.sessions || []).filter(s => s && !s[DEMO_SESSION_FLAG]);
  const dates = jobs.map(s => s.date).filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  return {
    name: String(state.engineer || '').trim(),
    items: stats ? stats.items : 0,
    fails: stats ? stats.fails : 0,
    failRate: stats ? stats.failRate : '0.0',
    topType: stats ? stats.topType : '',
    jobs: jobs.length,
    oldest: dates.length ? dates[0] : '',
  };
}

function renderEggSheet() {
  const st = state.egg;
  if (!st) return '';
  const step = st.step;
  const d = _eggCertData();
  const rows = EGG_ROWS.map((r, i) => `
        <div class="${_eggRowClass(i, step)}" id="egg-row-${i}">
          <span class="egg-label">${escapeHTML(r[0])}</span>
          <span class="egg-val"><span class="egg-v-wait">&mdash;</span><span class="egg-v-test">testing&hellip;</span><span class="egg-v-done">${escapeHTML(r[1])} &check;</span></span>
        </div>`).join('');
  const certRows = [
    ['Fails found', `${_partyNum(d.fails)} (${d.failRate}%)`],
    d.topType ? ['Most tested', d.topType] : null,
    ['Jobs on this device', _partyNum(d.jobs)],
    d.oldest ? ['Oldest job here', formatDate(d.oldest)] : null,
  ].filter(Boolean).map(([k, v]) => `<div class="egg-cert-row"><span>${escapeHTML(k)}</span><strong>${escapeHTML(v)}</strong></div>`).join('');
  const flipped = step >= EGG_FINAL;
  return `
    <div class="modal-backdrop" data-action="egg-close" style="z-index:300"></div>
    <div class="bulk-sheet egg-sheet${flipped ? ' is-flipped' : ''}" id="egg-sheet" style="z-index:301" role="dialog" aria-label="PATGo tests itself">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">PATGo ${escapeHTML(APP_VERSION)} self-test</h3>
        <button class="fail-close-btn" data-action="egg-close" aria-label="Close">&times;</button>
      </div>
      <div class="sheet-scroll egg-body">
        <div class="egg-test">
          <div class="egg-unit">Appliance: <strong>PATGo ${escapeHTML(APP_VERSION)}</strong> &middot; Location: your pocket</div>
          ${rows}
          <div class="egg-sticker${step >= EGG_STICKER_STEP ? ' is-on' : ''}" id="egg-sticker">PASS</div>
        </div>
        <div class="egg-cert${flipped ? ' is-shown' : ''}" id="egg-cert">
          <div class="egg-cert-kicker">Certificate of testing</div>
          <p class="egg-cert-text">This certifies that <strong>${escapeHTML(d.name || 'you')}</strong> ${d.name ? 'has' : 'have'} tested</p>
          <div class="egg-cert-big">${_partyNum(d.items)}</div>
          <p class="egg-cert-text">item${d.items === 1 ? '' : 's'} with PATGo.</p>
          <div class="egg-cert-rows">${certRows}</div>
          <div class="egg-cert-result"><span class="egg-cert-pass">PASS</span> Retest due: never</div>
        </div>
      </div>
      <div class="btn-row sheet-pin" style="margin-top:12px">
        <button class="btn-secondary" data-action="egg-again">Test again</button>
        <button class="btn-primary" data-action="egg-close">Close</button>
      </div>
      ${typeof renderDiagnostics === 'function' ? '<button class="link-btn egg-diag sheet-pin" id="egg-diagnostics" data-action="diagnostics-open">Diagnostics</button>' : ''}
    </div>
  `;
}
