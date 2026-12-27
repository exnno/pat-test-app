/* 176 — V224.1: Back goes where you came from, on every page.
     176a  every page from every page: the Back that is DRAWN there goes to the one before, and to its group or tab.
     176b  Peter's own: Settings → Account & Sync → Business → History, and the whole way out again.
     176c  how far down you were; a Save that closes its page.
     176d  what can't be shown any more is passed over; nothing before it → the page's own parent.
     176e  the menu, Rules & Setup's tabs, a computer's Back.
     176f  the testing screen: Back passes over the Overview; Testing on the Overview doesn't loop.
     176g  no page keeps a way back of its own.
   ⚠ CANNOT PROVE: real taps through the real pages (harness/rig back.js did, in Chrome).
   (c) 2026 Peter Birchley. All rights reserved. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, withSession, withItem } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const html = (app) => app.doc.getElementById('app').innerHTML;
const tap = (app, a, arg) => { const el = app.doc.createElement('button'); el.dataset.action = a; if (arg !== undefined) el.dataset.arg = String(arg); app.doc.getElementById('app').dispatchEvent({ type: 'click', target: el, defaultPrevented: false, preventDefault() {}, stopPropagation() {} }); };
// The first Back arrow on the page, as drawn.
const backOf = (h) => { const m = h.match(/<button[^>]*aria-label="Back[^"]*"[^>]*>|<button[^>]*office-back[^>]*>/); return m ? (m[0].match(/data-action="([^"]*)"/) || [])[1] : ''; };
const ORG = 'aaaaaaaa-0000-4000-8000-000000000001';
function owner() {
  const app = freshApp(); withSession(app, { site: 'Mill' }); withItem(app, { assetNo: '1' });
  app.run(`Object.assign(state.cloud, { status: 'signed-in', email: 'a@x.co' }); cloudPagesUnlocked = () => true; syncActive = () => true; _syncCurrentUserId = () => 'me'; state.reportSettings.enabled = true; state.retestRemindersEnabled = true;
    settingsPageVisible = () => true; settingsWideOn = () => false; retestShown = () => true; certsMay = () => true; retestsMay = () => true; historyMay = () => true; peopleMay = () => true; todayMay = () => true; officeMay = () => true; unsavedChanges = () => false; assignChoices = () => [1];
    for (const n of ['renderHistory', 'renderPeople', 'renderRetests', 'renderPlannedJobs', 'renderCertificates', 'renderToday', 'renderBusinessKit', 'renderBusinessRules', 'renderBusinessWords', 'renderBusinessTesters', 'renderCloudBusiness', 'renderRecentlyDeleted', 'renderCloudStorage', 'renderRetestReminders']) { const a = { renderHistory: 'history-back', renderPeople: 'people-back', renderRetests: 'retests-back', renderPlannedJobs: 'assign-back', renderCertificates: 'certs-back', renderToday: 'today-back', renderRecentlyDeleted: 'bin-back', renderCloudStorage: 'cs-back', renderRetestReminders: 'page-back' }[n] || 'back-to-settings'; globalThis[n] = () => '<button data-action="' + a + '" aria-label="Back"></button>'; }
    certsLoad = () => {}; cloudStoreLoad = () => {}; setView('sessions')`);
  return app;
}
const PAGES = ['settings', 'settingsCategory', 'settingsUser', 'settingsItems', 'settingsFails', 'settingsReadings', 'settingsScanner', 'settingsMultiPick', 'settingsDescriptions', 'settingsDisplay', 'settingsBackup', 'settingsStorage', 'settingsLogging', 'settingsReminders',
  'photoManager', 'jobManager', 'cloudStorage', 'recentlyDeleted', 'certificates', 'retests', 'today', 'history', 'people', 'plannedJobs', 'settingsSetup', 'settingsReset', 'settingsCsv', 'settingsClients', 'settingsRetest', 'settingsReport', 'settingsReportContent', 'reports', 'retestReminders',
  'settingsCalculator', 'settingsAbout', 'settingsNews', 'settingsPrivacy', 'diagnostics', 'settingsGlossary', 'settingsTutorials', 'settingsContact', 'cloudAccount', 'cloudSync', 'cloudBusiness', 'cloudSubscription', 'cloudDevices', 'businessKit', 'businessRules', 'businessWords', 'businessTesters'];

module.exports = async function run() {
  await t.group('176a — V224.1: every page from every page', () => {
    const drawn = [...read('render-core.js').matchAll(/else if \(v === '(\w+)'\) html/g)].map((m) => m[1]).filter((v) => !/^(entry|overview|editSession|settingsInstrument|officeMore)$/.test(v)); t.eq(J(drawn.filter((v) => !PAGES.includes(v))), '[]', 'every page there is, is in this list');
    const app = owner(), bad = [], none = []; let n = 0;
    for (const to of PAGES) for (const from of PAGES) {
      if (to === from) continue;
      app.run(`state.view = 'sessions'; state.jobsTab = 'cloud'; state.settingsCategory = null; render(); state.settingsCategory = 'catData'; setView(${J(from)}); state.settingsCategory = ${from === 'settingsCategory' || to === 'settingsCategory' ? "'catData'" : 'null'}; setView(${J(to)})`);
      const a = backOf(html(app)); if (!a) { none.push(to); break; }
      tap(app, a); n++;
      const got = [app.run('state.view'), app.run('state.settingsCategory')]; if (got[0] !== from || got[1] !== 'catData') { bad.push([from, to, a, ...got].join(' ')); continue; }
      const b = backOf(html(app)); tap(app, b); if (J([app.run('state.view'), app.run('state.jobsTab')]) !== '["sessions","cloud"]') bad.push(['then', from, to, app.run('state.view')].join(' '));
    }
    t.eq(J(bad.slice(0, 5)), '[]', 'the page before, in its group; then the Jobs tab it all began on'); t.eq(J(none), '[]', 'every one has a Back'); t.ok(n > 2300, `${n} pairs`);
  });

  await t.group('176b — V224.1: Settings, Account & Sync, Business, History', () => {
    const app = owner(), at = () => app.run('state.view'); app.run("historyChoices = () => [{ id: 'x' }]; historyRead = () => {}; businessValidId = () => true; testersRefresh = () => {}; testersSetupRead = () => {}");
    tap(app, 'open-settings'); tap(app, 'settings-category', 'catCloud'); tap(app, 'settings-page', 'cloudBusiness');
    for (const [act, view, back] of [['history-open', 'history', 'history-back'], ['rules-open', 'businessRules', 'back-to-settings'], ['kit-open', 'businessKit', 'back-to-settings'], ['words-open', 'businessWords', 'back-to-settings'], ['testers-open', 'businessTesters', 'back-to-settings']]) { tap(app, act, ORG); t.eq(at(), view, act); tap(app, back); t.eq(at(), 'cloudBusiness', '…Back: the Business page'); }
    tap(app, 'back-to-settings'); t.eq(at(), 'cloudAccount', 'then Account & Sync'); tap(app, 'back-to-settings'); t.eq(at(), 'settings', 'Settings'); tap(app, 'overview-back'); t.eq(at(), 'sessions', 'and Jobs');
  });

  await t.group('176c — V224.1: where you were on the page; a Save', () => {
    const app = owner(), sc = app.run('document.scrollingElement || document.documentElement'); app.run("setView('settings'); setView('cloudBusiness')"); sc.scrollTop = 640; app.run("setView('history')"); t.eq(sc.scrollTop, 0, 'a new page starts at the top'); app.run('historyBack()'); t.eq(sc.scrollTop, 640, 'Back: as far down as you were');
    app.run("setView('settings')"); t.eq(sc.scrollTop, 0, 'forward again: the top'); app.run("state.settingsCategory = 'catTesting'; setView('settingsCategory'); setView('settingsFails'); settingsBackNav()"); t.eq(J([app.run('state.view'), app.run('state.settingsCategory')]), J(['settingsCategory', 'catTesting']), 'a Save lands where Back does');
    app.run("setView('sessions'); state.jobsTab = 'phone'; render()"); sc.scrollTop = 300; app.run("setView('settings'); goBack()"); t.eq(J([app.run('state.view'), sc.scrollTop]), J(['sessions', 300]), 'Jobs too: the same place in the list');
  });

  await t.group('176d — V224.1: what can’t be shown is passed over', () => {
    const app = owner(), at = () => app.run('state.view'); app.run("setView('settings'); setView('cloudBusiness'); setView('settingsAbout'); _syncCurrentUserId = () => ''; goBack()"); t.eq(at(), 'settings', 'signed out since: not the business’s page'); app.run("_syncCurrentUserId = () => 'me'");
    app.run("setView('settingsReport'); setView('settingsAbout'); settingsPageVisible = (p) => p !== 'settingsReport'; goBack()"); t.eq(at(), 'settings', 'a page they no longer have'); app.run('settingsPageVisible = () => true');
    app.run("setView('overview'); setView('settingsItems'); state.sessions = []; state.activeId = null; goBack()"); t.eq(at(), 'settings', 'a job that has gone');
    for (const [v, up] of [['cloudSync', 'cloudAccount'], ['settingsNews', 'settingsAbout'], ['businessRules', 'cloudBusiness'], ['history', 'sessions'], ['settingsAbout', 'settings']]) { app.run(`trailForget(); state.settingsCategory = null; state.view = ${J(v)}; render()`); tap(app, backOf(html(app))); t.eq(at(), up, `${v}, with nothing before it: ${up}`); t.eq(app.run('_trail.length'), 0, '…and Back from there doesn’t return to it'); }
    for (const v of ['history', 'people', 'certificates', 'plannedJobs', 'today', 'retests']) { app.run(`state.jobsTab = 'phone'; trailForget(); state.view = ${J(v)}; render()`); tap(app, backOf(html(app))); t.eq(J([app.run('state.view'), app.run('state.jobsTab')]), J(['sessions', 'cloud']), `${v}, with nothing before it: the Business tab`); }
    app.run("for (let i = 0; i < 80; i++) setView(i % 2 ? 'settingsAbout' : 'settings')"); t.ok(app.run('_trail.length') <= 30, 'it is never long'); app.run("setView('sessions')"); t.eq(app.run('_trail.length'), 0, 'Jobs is where it starts');
    app.run("setView('settings'); state.view = 'tour'; state.tourOpen = true; trailMove(0); state.tourOpen = false; setView('settings')"); t.eq(app.run('_trail.length'), 1, 'a practice is no page');
  });

  await t.group('176e — V224.1: the menu, and a computer', () => {
    const app = owner(), at = () => app.run('state.view'); app.run("_officeGo = (k) => setView(k)"); app.run("setView('today'); officeGo('history')"); t.eq(app.run('pageFrom()'), '', 'from the menu: no Back, the menu is still there'); t.excludes(app.run("officeHeadHTML('History', '', '')"), 'office-back', '…nor in a computer’s heading');
    app.run("setView('settings'); setView('cloudBusiness'); setView('history')"); t.eq(app.run('pageFrom()'), 'cloudBusiness', 'from a page: that page'); t.includes(app.run("officeHeadHTML('History', '', '')"), 'data-action="page-back"', 'a computer has a Back'); t.includes(app.run("officeHeadHTML('X', '', '', { action: 'mine', words: 'W' })"), 'data-action="mine"', 'one of its own stands');
    tap(app, 'page-back'); t.eq(at(), 'cloudBusiness', '…which goes there'); app.run("_tut = {}"); t.eq(app.run('pageFrom()'), '', 'never in a practice'); app.run('_tut = null');
    app.run("officeLevel = () => 'full'; officeAt = () => /^business/.test(state.view) ? 'rules' : 'settings'; setView('businessRules'); setView('businessKit'); setView('businessWords'); goBack()"); t.eq(at(), 'cloudBusiness', 'Rules & Setup’s tabs are one page'); app.run("state.view = 'people'; render()"); t.includes(app.run("officeHeadHTML('People', '', '')"), 'data-action="people-leave"', 'People beside its list: Back leaves the page'); 
    app.run("setView('sessions'); setView('certificates'); setView('settings'); settingsWideGroup('catHelp'); settingsWideGroup('catData'); setView('settingsBackup'); goBack()"); t.eq(J([at(), app.run('state.settingsCategory')]), J(['settingsCategory', 'catData']), 'the groups beside the page: Back from a page is its group'); app.run('goBack()'); t.eq(at(), 'certificates', '…and they are not steps of their own');
    app.run("officeLevel = () => ''; setView('certificates'); officeMenuSide = () => true; setView('reports')"); t.eq(backOf(html(app)), 'page-back', 'Reports from Certificates, on a computer: a Back'); app.run("officeGo('reports')"); app.run("trailForget(); render()"); t.eq(backOf(html(app)), '', '…from the menu: none');
  });

  await t.group('176f — V224.1: the testing screen', () => {
    const app = owner(), at = () => app.run('state.view'); app.run("state.activeId = state.sessions[0].id; setView('today'); setView('entry'); setView('overview')"); tap(app, 'overview-back'); t.eq(at(), 'entry', 'Overview: Testing, as it says'); tap(app, 'go-sessions'); t.eq(at(), 'today', 'Back from testing: where the job was opened');
    app.run("setView('overview')"); tap(app, 'overview-back'); tap(app, 'go-sessions'); t.eq(at(), 'today', 'never round and round with the Overview'); app.run("setView('entry')"); tap(app, 'preset-sheet-edit'); t.eq(at(), 'settingsItems', 'Edit presets'); tap(app, 'back-to-settings'); t.eq(at(), 'entry', '…back to testing'); tap(app, 'go-sessions'); t.eq(at(), 'today', '…and out');
    app.run("setView('entry'); setView('overview'); startEditSession(); setView('settingsClients')"); tap(app, 'back-to-settings'); t.eq(at(), 'editSession', 'Job settings, a page, and back'); app.run("goBack(() => setView('overview'))"); t.eq(at(), 'overview', 'then the Overview'); app.run("startEditSession(); state.view = 'overview'; render()"); tap(app, 'overview-back'); tap(app, 'go-sessions'); t.eq(at(), 'today', 'a Save in Job settings adds nothing to the way out');
  });

  await t.group('176g — V224.1: one way back', () => {
    for (const f of fs.readdirSync(APP_DIR).filter((x) => /\.js$/.test(x) && !/\.min\.js$|umd/.test(x))) { const own = [...read(f).matchAll(/function (\w*Back(?:Nav)?)\(\w*\) \{([^]*?)\n\}|function (\w*Back)\(\) \{(.*)\}/g)].filter((m) => m[1] !== 'goBack' && /setView\('/.test((m[2] || m[4] || '').replace(/goBack\([^\n]*/g, ''))).map((m) => m[1] || m[3]); t.eq(J(own), '[]', `${f}: no Back that names its page`); }
    t.eq((read('render-core.js').match(/trailMove\(/g) || []).length, 1, 'heard of in one place: the draw itself');
  });
};
