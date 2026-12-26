/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   172 — V221: the testing screen goes back to its place, and the menu down the side for everybody (R124 1A–5A).
     172a  the place: noted at the first box, kept until nobody is in a box, then back in one step.
     172b  the note box folds as it goes: empty to Add note, written to its line.
     172c  the slim menu: an upright tablet, who has it, what it holds, where it stops.
     172d  an Engineer's and a signed-out person's own menu: only their own pages.
     172e  never round the testing screen, Overview, Job settings, the practice or the sign-in page.
     172f  a turn of the tablet, and a tap on the menu.
     172g  jobs side by side: the lists carry the class, a phone's don't.
     172h  release V221.
   ⚠ CANNOT PROVE: how it looks, or a real keyboard. Chrome with touch did the first; the second needs an iPhone. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, withSession } = require('../fixture');
const { html, BIG } = require('./103-v164.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const ME = 'c1c1c1c1-0000-4000-8000-00000000000a';

// Somebody on a screen of w × h. role '' = signed out.
function as(role, w, h) {
  const app = freshApp();
  app.sandbox.__list = role ? [{ id: BIG, name: 'Firm Ltd', role, def: true, n: 4, oj: false, p: 'active' }] : [];
  app.run(`window.innerWidth = ${w}; window.innerHeight = ${h}; _office = null; syncActive = () => ${!!role}; businessLoad = () => ({ u: '${ME}', at: 1, list: __list }); cloudUserId = () => '${ME}'; _syncCurrentUserId = () => '${ME}';
    _bizClient = () => new Promise(() => {}); cloudClient = () => new Promise(() => {}); state.welcomeSeen = true; state.reportSettings.enabled = true; state.newForm.show = false; state.view = 'sessions'; state.jobsTab = 'phone'; state.activeId = null; render(); state.view = 'sessions'; state.jobsTab = 'phone'; render()`);
  return app;
}
const menu = (app) => (html(app).match(/id="office-go-[a-z]+"/g) || []).map((x) => x.slice(14, -1));
const lit = (app) => (html(app).match(/class="office-link[^"]*is-on" id="office-go-(\w+)"/) || [])[1];
const body = (app) => ['office-on', 'office-rail-on', 'office-plain-on', 'office-bar-on', 'office-wide-on'].filter((c) => app.doc.body.classList.contains(c));
const tap = (app, key) => app.run(`ACTIONS['office-go'](${J(key)}, document.createElement('button'), {})`);

// The testing screen, on something with a finger. `p`: where the page is, what is in use, what is open.
function testing(touch) {
  const app = freshApp(); withSession(app); app.run("state.view = 'entry'; render()");
  app.run(`globalThis.P = { y: 20, on: null, clock: 100000, open: '', moved: [], drawn: 0 };
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => P.y }); window.scrollTo = (x, y) => { P.y = y; P.moved.push(y); };
    window.matchMedia = (q) => ({ matches: q === '(pointer: coarse)' && ${touch !== false}, addEventListener() {} }); Date.now = () => P.clock; window.visualViewport = undefined;
    Object.defineProperty(document, 'activeElement', { configurable: true, get: () => P.on }); entryPlaceSoon = () => { P.soon = (P.soon || 0) + 1; };
    { const q = document.querySelector.bind(document); document.querySelector = (s) => s === P.open ? { on: 1 } : (s === '.bulk-sheet' || s === '.fail-sheet') ? null : q(s); }
    { const r = render; render = (...a) => { P.drawn++; return r(...a); }; }
    globalThis.box = { tagName: 'TEXTAREA' }; globalThis.into = (el) => { P.on = el; entryPlaceNote({ target: el }); }; globalThis.out = () => { P.on = null; };`);
  return app;
}
const settle = (app) => app.run('entryPlaceSettle()');

const REAL_DATE_NOW = Date.now;
module.exports = async function () { try { await run(); } finally { Date.now = REAL_DATE_NOW; } };
async function run() {
  await t.group('172a — V221: back to where it was, once nobody is in a box (1A)', () => {
    let app = testing(); app.run('into(box); P.y = 298'); t.eq(settle(app), false, 'in a box: it waits'); t.eq(app.run('P.y'), 298, '…and nothing moves');
    app.run("into({ tagName: 'INPUT', type: 'text' }); P.y = 350; out()"); t.eq(settle(app), true, 'left, by way of another box: back'); t.eq(app.run('P.y'), 20, '…to where it was before the FIRST');
    t.eq(settle(app), false, 'once only'); app.run('P.y = 90'); settle(app); t.eq(app.run('P.y'), 90, 'their own scrolling is theirs');
    app.run('into(box); P.y = 298; out(); _entryFinger.down = true'); t.eq(settle(app), false, 'a finger down: nothing moves under it');
    app.run('_entryFinger.down = false; _entryFinger.at = P.clock'); t.eq(settle(app), false, '…nor before its tap has landed'); app.run('P.clock += ENTRY_FINGER_MS'); t.eq(settle(app), true, '…then back');
    for (const s of ['.bulk-sheet', '.fail-sheet']) { app = testing(); app.run(`into(box); P.y = 298; out(); P.open = '${s}'`); t.eq(settle(app), false, s + ' open: it waits'); app.run("P.open = ''"); t.eq(settle(app), true, '…closed: back'); }
    app = testing(); app.run('window.innerHeight = 844; into(box); P.y = 298; out(); window.visualViewport = { height: 500, offsetTop: 0 }'); t.eq(settle(app), false, 'the keyboard still up: it waits'); app.run('window.visualViewport.height = 844'); t.eq(settle(app), true, '…gone: back');
    app = testing(); app.run("into(box); P.y = 298; out(); state.view = 'overview'"); t.eq(settle(app), false, 'another page by then'); t.eq(app.run('P.y'), 298, '…is left alone');
    app = testing(false); app.run('into(box); P.y = 298; out()'); t.eq(settle(app), false, 'a mouse: nothing pushes the page, so nothing pulls it back');
    app = testing(); app.run("into({ tagName: 'INPUT', type: 'checkbox' }); P.y = 298; out()"); t.eq(settle(app), false, 'a tick box isn’t typing');
    app = testing(); app.run("state.view = 'overview'; into(box); state.view = 'entry'; P.y = 298; out()"); t.eq(settle(app), false, 'only the testing screen’s boxes');
    app = testing(); app.run('into(box); P.soon = 0; render()'); t.eq(app.run('P.soon'), 1, 'a box drawn away (PASS): looked at again after the draw');
    t.includes(read('boot.js'), 'initEntryPlace();', 'it is listening'); const ev = read('events.js'), at = ev.indexOf('function initEntryPlace'); for (const e of ['focusin', 'focusout', 'touchstart', 'touchend', 'touchcancel']) t.includes(ev.slice(at, at + 1100), `'${e}'`, e);
  });

  await t.group('172b — V221: the note box folds in the same step (2A)', () => {
    let app = testing(); app.run("state.form.showNotes = true; state.form.noteOpen = true; state.form.notes = '  '; into(box); out(); P.drawn = 0"); settle(app);
    t.eq(app.run('state.form.showNotes'), false, 'empty: Add note again'); t.eq(app.run('state.form.notes'), '', '…with nothing in it'); t.eq(app.run('P.drawn'), 1, '…one draw'); t.includes(html(app), 'id="show-notes-btn"', '…and it is there');
    app = testing(); app.run("entryStill = () => true; state.form.showNotes = true; state.form.noteOpen = true; state.form.notes = 'Cable taped'; into(box); out()"); settle(app);
    t.eq(J(app.run('[state.form.showNotes, state.form.noteOpen, state.form.notes]')), J([true, false, 'Cable taped']), 'written: its one line, words kept');
    app = testing(); app.run("entryStill = () => false; state.form.showNotes = true; state.form.noteOpen = true; state.form.notes = 'Cable taped'; into(box); out()"); settle(app); t.eq(app.run('state.form.noteOpen'), true, 'the older screen has no one-line note: left open');
    app = testing(); app.run('into(box); out(); P.drawn = 0'); settle(app); t.eq(app.run('P.drawn'), 0, 'no note box: nothing is drawn');
  });

  await t.group('172c — V221: a tablet upright has a slim menu down the left (3A)', () => {
    const FULL = as('owner', 1180, 820), up = as('owner', 820, 1180);
    t.includes(html(up), '<div class="office is-rail">', 'upright: slim'); t.includes(html(FULL), '<div class="office">', 'on its side: the full one'); t.deepEq(menu(up), menu(FULL), '…with every line of it');
    t.excludes(html(up), 'id="office-bar"', 'no bar'); t.deepEq(body(up), ['office-on', 'office-rail-on', 'office-wide-on'], 'its classes'); t.deepEq(body(FULL), ['office-on', 'office-wide-on'], '…and the full one’s');
    t.eq((html(up).match(/id="cloud-mark"/g) || []).length, 1, 'one cloud'); up.run("state.view = 'today'; render()"); t.eq((html(up).match(/id="cloud-mark"/g) || []).length, 1, '…on Today'); up.run("state.view = 'sessions'; state.jobsTab = 'cloud'; render()"); t.eq((html(up).match(/id="cloud-mark"/g) || []).length, 1, '…on Jobs');
    up.run("state.view = 'settings'; render()"); t.includes(html(up), 'class="set-nav"', 'Settings: its groups beside the page'); t.eq(lit(up), 'settings', '…lit');
    t.includes(html(as('owner', 740, 1100)), 'is-rail', '740 wide: slim'); const small = as('owner', 739, 1100); t.includes(html(small), 'id="office-bar"', '739: the bar'); t.excludes(html(small), 'office-nav', '…and no menu'); t.deepEq(body(small), ['office-bar-on', 'office-wide-on'], '…its classes');
    t.deepEq(menu(as('owner', 390, 844)), [], 'a phone: none'); t.deepEq(menu(as('owner', 932, 430)), [], '…on its side too');
    const more = as('owner', 739, 1100); more.run("state.view = 'officeMore'; render()"); t.eq(more.run('state.view'), 'officeMore', 'More, beside the bar'); more.run('window.innerWidth = 820; render()'); t.eq(more.run('state.view'), 'today', '…has no page beside the menu');
  });

  await t.group('172d — V221: an Engineer’s menu has only their own pages; signed out has one too (4A)', () => {
    for (const [w, h, slim] of [[820, 1180, true], [1180, 820, false], [1440, 900, false]]) {
      const app = as('engineer', w, h); t.deepEq(menu(app), ['testing', 'jobs', 'settings'], w + ' wide: a firm that keeps its certificates to the office'); app.run('businessReportsHidden = () => false; render()'); t.deepEq(menu(app), ['testing', 'jobs', 'certs', 'settings'], w + ' wide: their pages'); t.eq(/class="office is-plain is-rail"/.test(html(app)), slim, '…' + (slim ? 'slim' : 'full'));
      t.excludes(html(app), 'jobs-tabs', '…no tabs as well'); t.excludes(html(app), 'id="settings-btn"', '…nor the cog'); t.excludes(html(app), 'id="reports-btn"', '…nor the certificates button'); t.eq((html(app).match(/id="cloud-mark"/g) || []).length, 1, '…one cloud'); t.eq(lit(app), 'testing', '…Testing lit'); t.includes(html(app), 'tabindex="-1">Testing</h1>', '…and its title');
    }
    let app = as('engineer', 1180, 820); app.run('businessReportsHidden = () => false; render()'); t.deepEq(body(app), ['office-on', 'office-plain-on', 'office-wide-on'], 'its classes'); t.eq(app.fn('officeLevel')(), '', 'none of the office’s own'); t.eq(app.fn('officeWide')(), false, '…nor its wide pages');
    tap(app, 'jobs'); t.eq(app.run('state.jobsTab'), 'cloud', 'All Jobs'); t.eq(lit(app), 'jobs', '…lit'); t.excludes(html(app), 'oj-table', '…as cards, not the office’s table');
    tap(app, 'certs'); t.eq(app.run('state.view'), 'reports', 'Reports: their own'); t.eq(lit(app), 'certs', '…lit'); tap(app, 'settings'); t.includes(html(app), 'class="set-nav"', 'Settings: groups beside'); t.eq(app.fn('settingsWideOn')(), true, '…with a group’s pages open next to them');
    for (const k of ['today', 'planned', 'retests', 'people', 'clients', 'rules', 'history']) { app.run("state.view = 'sessions'; render()"); tap(app, k); t.eq(app.run('state.view'), 'sessions', k + ': a stray tap goes nowhere'); }
    app = as('', 1180, 820); t.deepEq(menu(app), ['testing', 'certs', 'settings'], 'signed out: one list'); t.includes(html(app), '<span>Jobs</span>', '…called Jobs'); t.excludes(html(app), 'cloud-mark', '…no cloud');
    app.run('state.reportSettings.enabled = false; render()'); t.deepEq(menu(app), ['testing', 'settings'], 'PDF reports off: no Reports');
    app.run("cloudPagesUnlocked = () => false; state.view = 'settings'; _officeState().cat = 'catCloud'; state.settingsCat = 'catCloud'; render()"); t.ok(!/undefined|\[object/.test(html(app)), 'the Account group signed out draws');
    t.deepEq([menu(as('engineer', 390, 844)), menu(as('', 390, 844)), menu(as('', 932, 430)), menu(as('engineer', 739, 1100))], [[], [], [], []], 'a phone, either way up, and a small tablet: as they were');
  });

  await t.group('172e — V221: never round the testing screen, Overview, Job settings, the practice or the sign-in page', () => {
    for (const role of ['owner', 'engineer', '']) {
      const app = as(role, 820, 1180); withSession(app);
      for (const v of ['entry', 'overview', 'editSession']) { app.run(`state.activeId = state.sessions[0].id; state.view = '${v}'; render()`); t.eq(app.run('state.view'), v, 'on ' + v); t.excludes(html(app), 'office-nav', `${role || 'signed out'}, ${v}: none`); t.ok(!body(app).includes('office-on') && !body(app).includes('office-rail-on') && !body(app).includes('office-plain-on'), '…nor room for it'); }
    }
    const app = as('engineer', 1180, 820); app.run('_tut = { on: 1 }'); t.eq(app.fn('officePlain')(), false, 'the practice'); app.run('_tut = null'); t.eq(app.fn('officePlain')(), true, '…over');
    app.run('cloudWallShows = () => true'); t.eq(app.fn('officePlain')(), false, 'the sign-in page');
  });

  await t.group('172f — V221: a turn of the tablet draws the other menu; a nudge draws nothing', () => {
    for (const role of ['owner', 'engineer', '']) {
      const app = as(role, 820, 1180), size = (w, h) => { app.run(`window.innerWidth = ${w}; window.innerHeight = ${h}`); return app.fn('officeResized')(); };
      t.eq(size(834, 1194), false, (role || 'signed out') + ': a nudge'); t.eq(size(1180, 820), true, '…turned on its side'); t.excludes(html(app), 'is-rail', '…full'); t.eq(size(820, 1180), true, '…and back'); t.includes(html(app), 'is-rail', '…slim');
      t.eq(size(720, 1000), true, '…made small'); t.excludes(html(app), 'office-nav', '…no menu down the side');
    }
  });

  await t.group('172g — V221: jobs side by side beside a menu (5A)', () => {
    for (const [role, w, h, want] of [['owner', 820, 1180, true], ['engineer', 1180, 820, true], ['', 820, 1180, true], ['owner', 390, 844, false], ['engineer', 390, 844, false], ['owner', 720, 1000, false]]) {
      const app = as(role, w, h); withSession(app); app.run("state.view = 'sessions'; state.jobsTab = 'phone'; state.activeId = null; render()");
      t.eq(html(app).includes('jobs-room'), want, `${role || 'signed out'}, ${w}: ${want ? 'room' : 'one under another'}`); t.ok(/<div class="sessions-list">[\s\S]*session-card/.test(html(app)), '…the cards are in the list the rule is for');
      app.run("state.view = 'reports'; render()"); t.eq(html(app).includes('jobs-room'), want, '…Reports too');
    }
    const css = read('styles.css'), i = css.indexOf('.jobs-room .sessions-list'); t.ok(i > 0, 'the rule'); t.ok(/^[^{]*\{ display: grid; grid-template-columns: repeat\(auto-fill, minmax\(min\(100%, 296px\), 1fr\)\)/.test(css.slice(i, i + 300)), '…as many as fit, at least 296px each');
  });

  await t.group('172h — release V221', () => {
    const app = freshApp(); t.eq(J([app.run('APP_VERSION'), app.run('WELCOME_VERSION')]), J(['V221', 'V221']), 'the version, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v221';", 'cache key pat-v221');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), w = core.slice(i, core.indexOf('</ul>', i));
    t.eq((w.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(w, '<li><strong>PATGo fills a tablet.</strong>', '…this one'); t.includes(w, 'your jobs side by side.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V221', 'V220', 'V219']), 'About: three versions'); t.includes(help, 'everybody now has the menu down the side', 'V221’s line'); t.includes(help, 'Animations made from the PATGo plug', 'V220’s'); t.includes(help, 'client list now starts with its first job, whoever does it', 'V219’s');
  });
}
