/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   156 — V209: the tutorials, smooth and in the device's own layout (R114).
     156a  the practice is laid out as the device lays out the real page, by the same switch.
     156b  where the card goes: it stays while it's clear; to one side; beside a narrow page; one time for all that moves.
     156c  Back: the practice put back as it was, step by step; never the real state or storage.
     156d  the office menu round it: whose, where, and gone afterwards; side-by-side Settings.
     156e  only the tutorials for what a person has.
     156f  the words and the example jobs.
     156g  painting in place (read, not run: the stand-in page doesn't build #app's markup).
     156h  release V209.
   ⚠ CANNOT PROVE: that nothing blinks, jumps or covers. Real Chrome did: every step at 320 to 1440, frame by frame. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, populated } = require('../fixture');
const { html, BIG, TWO } = require('./103-v164.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const size = (app, w, h) => app.run(`window.innerWidth = ${w}; window.innerHeight = ${h};`);
const cls = (app) => ['en-fill', 'en-up', 'en-side', 'en-b', 'en-c', 'bf-fill', 'bf-new', 'bf-over', 'office-on', 'office-bar-on', 'office-wide-on'].filter((c) => app.doc.body.classList.contains(c));
const step = (app) => app.run('_tutSteps()[state.tourStep].key');
// On to a step the way Next and Skip do it, a log's pause cut short. The stand-in page has no camera button, so that step passes itself.
function to(app, key) {
  for (let i = 0; i < 40 && step(app) !== key; i++) { app.run('_tutSteps()[state.tourStep].go ? tourSkip() : tourNext(); if (_tutTimer) _tutAdvance();'); }
  t.eq(step(app), key, 'at ' + key);
}
const back = (app) => app.run("ACTIONS['tut-back']()");
const owner = (w, h, list) => {
  const app = freshApp(); size(app, w, h);
  app.sandbox.__list = list || [{ id: BIG, name: 'Big Co', role: 'owner', def: true, n: 3, p: 'active' }];
  app.run("globalThis.signedOn = true; syncActive = () => signedOn; businessList = () => __list; _syncCurrentUserId = () => 'u'; _office = null; state.welcomeSeen = true; state.view = 'settings'; render();");
  return app;
};

module.exports = async function run() {
  await t.group('156a — V209: the device’s own layout (2A)', async () => {
    const go = (w, h, tab) => { const app = freshApp(); size(app, w, h); if (tab) app.state().tablet = Object.assign({ on: true, lay: 'c', left: false }, tab); app.fn('openPractice')('sessions'); return app; };
    let app = go(1180, 820); to(app, 'form'); t.deepEq(cls(app), ['bf-fill', 'bf-new'], 'New job in its two columns');
    to(app, 'pass'); t.deepEq(cls(app), ['en-fill', 'en-side', 'en-c'], 'the testing screen on its side'); to(app, 'list'); t.deepEq(cls(app), ['bf-fill', 'bf-over'], 'Overview beside its items');
    size(app, 820, 1180); app.fn('_tutOnMove')(); t.deepEq(cls(app), ['bf-fill', 'bf-over'], 'turned: still Overview’s'); app.fn('closeTour')(); t.deepEq(cls(app), [], 'closed: off again');
    app = go(820, 1180); to(app, 'pass'); t.deepEq(cls(app), ['en-fill', 'en-up'], 'upright: one bigger column');
    app = go(1180, 820, { lay: 'b' }); to(app, 'pass'); t.deepEq(cls(app), ['en-fill', 'en-side', 'en-b'], 'the layout they picked');
    app = go(1180, 820, { on: false }); to(app, 'pass'); t.deepEq(cls(app), [], 'switched off: the phone’s'); app = go(390, 844); to(app, 'pass'); t.deepEq(cls(app), [], 'a phone: the phone’s');
    app = go(1180, 820); t.ok(app.run('_tut.st.tablet !== state.tablet'), 'a copy: the practice can’t change the real switch');
  });

  await t.group('156b — V209: where the card goes', async () => {
    const app = freshApp(), end = app.fn('tutCardEnd'), spot = app.fn('tutCardSpot'), S = (r, now, vw) => { const x = spot(r, { w: 400, h: 200 }, vw || 1180, 820, now); return [x.end, x.side, x.dy]; };
    t.eq(end(380, 430, 200, 844).end, 'bottom', 'a control in the upper half: the card below'); t.eq(end(380, 430, 200, 844, 'top').end, 'top', '…but at the top already and clear: it stays');
    t.eq(end(430, 480, 200, 844).end, 'top', 'the lower half: above'); t.eq(end(430, 480, 200, 844, 'bottom').end, 'bottom', '…at the bottom and clear: it stays'); t.eq(end(700, 750, 200, 844, 'bottom').end, 'top', 'under it: it moves');
    const mid = { top: 100, bottom: 150, left: 300, right: 700 };
    t.deepEq(S(mid), ['bottom', '', 0], 'wide: the middle of the foot'); t.deepEq(S({ top: 700, bottom: 780, left: 300, right: 700 }), ['top', '', 0], '…or the top');
    const tall = { top: 20, bottom: 800, left: 20, right: 640 }; t.deepEq(S(tall), ['bottom', 'r', 0], 'a control from top to bottom: to the right of it'); t.deepEq(S({ ...tall, left: 540, right: 1160 }), ['bottom', 'l', 0], '…or the left');
    t.deepEq(S(mid, { end: 'bottom', side: 'l' }), ['bottom', 'l', 0], 'clear where it is: it stays'); t.deepEq(S(mid, { end: 'side', left: 1000 }), ['bottom', '', 0], 'it was beside another page: placed afresh');
    t.eq(S(tall, null, 820)[1], '', 'not on a narrow screen'); t.ok(S({ top: 900, bottom: 950, left: 300, right: 700 })[2] > 0, 'below the fold: the page moves');
    const beside = (right, vw) => { app.sandbox.__root = { querySelector: () => ({ getBoundingClientRect: () => ({ right }) }) }; const b = app.run(`_tutBeside(__root, 400, ${vw})`); return b && [b.end, b.left]; };
    t.deepEq([beside(1000, 1440), beside(1001, 1440), beside(1180, 1180), beside(400, 850)], [['side', 1020], null, null, null], 'beside a narrow page only when it fits');
    const E = app.fn('_tutEase'), x = [0, 0.25, 0.5, 0.75, 1].map((p) => Math.round(E(p) * 100)); t.deepEq(x, [0, 13, 78, 96, 100].map((v, i) => i === 1 ? x[1] : v), 'the page eases on the box’s curve'); t.ok(x[1] > 5 && x[1] < 25, '…slow to start');
    const curve = `${app.run('TUT_GLIDE_MS')}ms cubic-bezier(${app.run('TUT_EASE.join(", ")')})`; t.eq(read('styles.css').split('.tut-ring {')[1].split('}')[0].split(curve).length, 4, 'the stylesheet’s box keeps the same time and curve'); t.eq(app.run('TUT_CARD_MS'), app.run('TUT_GLIDE_MS'), '…and the card');
  });

  await t.group('156c — V209: Back (3A)', async () => {
    const app = populated(); size(app, 390, 844); const real = J(app.state().sessions), store = J(app.sandbox.localStorage._data || {});
    app.fn('openPractice')('sessions'); t.excludes(html(app), 'tut-back', 'the first step: no Back'); back(app); t.eq(step(app), 'jobs', '…and nothing to go to');
    to(app, 'pass'); t.includes(html(app), 'data-action="tut-back"', 'from the second step: Back'); const n = () => app.run('_tutSession().items.length');
    t.eq(n(), 0, 'nothing logged'); to(app, 'copy'); t.eq(n(), 1, 'PASS: one item'); back(app); t.deepEq([step(app), n(), app.run('_tut.st.form.itemType')], ['pass', 0, 'Monitor'], 'Back: the item is off again, Monitor still picked');
    to(app, 'copy'); t.eq(n(), 1, 'done again: one, not two'); back(app); back(app); t.deepEq([step(app), app.run('_tut.st.form.itemType || ""')], ['pick', ''], 'and again: nothing picked');
    to(app, 'reason'); t.ok(app.run('_tut.st.failModalOpen'), 'the fail sheet'); app.run("_tut.mark.st.pendingPhotos = [{ url: 'blob:gone' }]"); to(app, 'presets'); back(app);
    t.deepEq([step(app), app.run('_tut.st.failModalOpen'), app.run('_tut.st.pendingPhotos.length'), n()], ['reason', true, 0, 2], 'the sheet is open again, a photo that was let go isn’t shown');
    t.excludes(app.run('JSON.stringify(_tut.trail.map((m) => m.step))'), String(app.run("_tutSteps().findIndex((s) => s.key === 'photo')")), 'a step that was passed over isn’t gone back to');
    to(app, 'done'); app.fn('tutFree')(); const v = app.run('_tut.st.view'); back(app); t.deepEq([app.run('_tut.free'), app.run('_tut.st.view'), app.run('_tut.trail.length')], [true, v, 0], 'free practice: no Back');
    app.fn('closeTour')(); t.eq(J(app.state().sessions), real, 'the real jobs untouched'); t.eq(J(app.sandbox.localStorage._data || {}), store, '…and storage');
    const s = freshApp(); s.fn('openTutorial')('sync', 'sessions'); to(s, 'pull'); t.eq(s.run('Object.keys(_tut.sync.sent).length'), 3, 'Push now: all sent'); back(s); t.eq(s.run('Object.keys(_tut.sync.sent).length'), 2, 'Back: one waiting again');
    to(s, 'held'); t.eq(s.run('_tut.held.length'), 1, 'a job held'); back(s); t.eq(s.run('_tut.held.length'), 0, '…Back: none');
    const k = freshApp().run('(() => { const m = new Map(), a = { x: [1, { y: 2 }], m }; const b = _tutKeep(a); a.x[1].y = 9; return [b.x[1].y, b.m === m].join(); })()'); t.eq(k, '2,true', 'a copy of plain data; anything else as it is');
  });

  await t.group('156d — V209: the office menu round the practice (2A)', async () => {
    let app = owner(1440, 900); app.fn('openPractice')('settings'); let h = html(app);
    t.includes(h, 'id="office-nav"', 'an Owner on a computer: the menu'); t.includes(h, 'Big Co', '…their business’s'); t.includes(h, 'id="new-session-btn"', '…round the practice’s Jobs'); t.excludes(h.slice(h.indexOf('id="office-nav"'), h.indexOf('office-main')), 'data-action=', '…and none of it can be tapped');
    t.deepEq(cls(app), ['office-on', 'office-wide-on'], 'its classes'); to(app, 'pass'); t.excludes(html(app), 'office-nav', 'the testing screen: none, as the real one'); t.deepEq(app.fn('officeOrgs')(), [], 'nobody runs anything between draws');
    app.fn('closeTour')(); app.run("state.view = 'entry'"); app.fn('openTutorial')('items', 'settings'); h = html(app); t.includes(h, 'class="set-nav"', 'Settings with its groups at the side');
    app.run("globalThis.seen = []; { const root = { querySelector: (q) => { seen.push(q); return q.startsWith('#set-nav') ? { ok: 1, closest: () => null } : null; } }, was = document.getElementById.bind(document); document.getElementById = (id) => id === 'tut-practice' ? root : was(id); globalThis.found = _tutTarget(_tutSteps()[0]); document.getElementById = was; }");
    t.deepEq([app.run('!!found'), app.run('seen.pop()')], [true, '#set-nav-catTesting'], 'the first step goes to the group’s button there'); t.includes(h, 'id="set-nav-catTesting"', '…which is on the page');
    app.run("signedOn = false"); app.fn('render')(); t.includes(html(app), 'id="office-nav"', 'who they are is asked once, as it opens'); app.run("signedOn = true");
    app.run("_tutRingRemove(); _tut = null; state.tourOpen = false; state.view = 'sessions'"); app.fn('openTutorial')('cloud', 'sessions'); t.excludes(html(app), 'office-nav', 'the phone’s Jobs list: no menu'); to(app, 'list'); t.includes(html(app), 'cloud-card', '…and its cards, not the office’s table');
    app.fn('closeTour')(); app.run("_tut = null"); app.fn('openTutorial')('sync', 'settings'); to(app, 'page'); t.includes(html(app), 'data-tut-action="office-settings-page" data-arg="cloudSync"', 'Sync’s own way in beside the groups'); t.includes(html(app), 'tap <strong>See more</strong>', '…and the words say so');
    const shut = owner(1440, 900); shut.fn('openPractice')('settings'); shut.run('globalThis.kept = null; { const was = setView; setView = (v) => { kept = document.body.className; was(v); }; closeTour(); }'); t.excludes(String(shut.run('kept')), 'office-', 'closed: the menu’s classes go before the next page is drawn');
    app = owner(820, 1180); app.fn('openPractice')('settings'); t.deepEq(cls(app).filter((c) => c.startsWith('office')), ['office-bar-on', 'office-wide-on'], 'an upright tablet: the bar'); t.includes(html(app), 'id="office-bar"', '…along the bottom');
    app = owner(1440, 900, [{ id: BIG, name: 'Big Co', role: 'engineer', def: true, n: 3, p: 'active' }]); app.fn('openPractice')('settings'); t.excludes(html(app), 'office-nav', 'an Engineer: none');
    app = owner(390, 844); app.fn('openPractice')('settings'); t.excludes(html(app), 'office-', 'an Owner’s phone: none');
    app = owner(1440, 900); app.run('officeShellHTML = () => { throw new Error("no"); }'); app.fn('openPractice')('settings'); t.includes(html(app), 'id="new-session-btn"', 'the menu can’t be drawn: the practice all the same');
  });

  await t.group('156e — V209: only what a person has (5A)', async () => {
    const app = freshApp(), list = () => (app.fn('renderSettingsTutorials')().match(/data-action="open-tutorial" data-arg="(\w+)"/g) || []).map((x) => x.match(/(\w+)"$/)[1]);
    const ALL = ['engineer', 'branding', 'content', 'items', 'backup', 'jobs', 'cloud', 'sync']; t.deepEq(list(), ALL, 'nothing hidden: all of them');
    app.run("simplePageHidden = (p) => /^settings(Report|ReportContent|Items)$/.test(p)"); t.deepEq(list(), ['engineer', 'backup', 'jobs', 'cloud', 'sync'], 'their business hides some pages: not those');
    app.fn('openTutorial')('engineer', 'settingsTutorials'); app.run('simplePageHidden = () => false'); t.eq(app.run('_tutNextDef().id'), 'backup', 'Next tutorial: the next one they have'); app.run("tourOpenWas = state.tourOpen; state.tourStep = _tutSteps().length - 1"); app.fn('tutNextTutorial')(); t.deepEq([app.run('_tut.id'), app.run('_tutNextDef()')], ['backup', null], '…and it is remembered to the last');
    app.fn('closeTour')(); app.run('officeOnly = () => true'); const p = app.fn('renderSettingsTutorials')(); t.ok(!list().includes('jobs') && list().includes('cloud'), 'office work only: not the testing list'); t.eq(app.run("tutorialMay(TUTORIALS[0])"), false, '…nor the practice job'); t.excludes(p, 'tutorials-practice-btn', '…nor its card');
    app.run('officeOnly = undefined; officePageHidden = undefined; simplePageHidden = undefined'); t.deepEq(list(), ALL, 'without office.js and simple.js: all');
  });

  await t.group('156f — V209: the words and the example jobs', async () => {
    const app = freshApp(); app.fn('openTutorial')('cloud', 'sessions'); to(app, 'list'); const d = JSON.parse(app.run('JSON.stringify(_tut.st.cloudJobs.jobs.map((j) => j.date))')); t.ok(d.length === 8 && d.every((x, i) => !i || x <= d[i - 1]), 'newest first: ' + d.join());
    const tour = read('tour.js'); t.excludes(tour, 'from the cloud for good', 'Delete isn’t for good'); t.includes(tour, '<strong>Recently Deleted</strong> for 30 days', '…it says where they wait'); t.excludes(tour, '<strong>On this device</strong> is what’s here now', 'no tab by an old name'); t.includes(tour, '<strong>Testing</strong> is the jobs on this device', '…its name now');
  });

  await t.group('156g — V209: painted in place', () => {
    const tour = read('tour.js'), paint = tour.slice(tour.indexOf('function tutPaint(root) {'), tour.indexOf('function _tutGhostGone()'));
    t.includes(paint, 'if (drawn !== _tut.drawn) {', 'the same screen isn’t built again'); t.ok(!/C\.(replaceWith|remove|parentNode)/.test(paint) && paint.includes('C.appendChild(_tutNodes(nc));'), 'the card is kept: only what it says changes');
    t.includes(paint, '  wrap.appendChild(g);', 'the old screen goes after the new one, so an id finds the new'); t.includes(paint, '_tut.body === now && !_tutReducedMotion()', 'no crossing over when the layout changes, or with Reduce Motion'); t.excludes(paint, "P.style.opacity", 'the new one is never see-through');
    t.includes(read('styles.css').split('.tut-ghost {')[1].split('}')[0], 'pointer-events: none', 'and it can’t be tapped'); t.includes(tour, 'function _tutOnScroll() { if (!_tutScrolling) tutPlace(true, true); }', 'the reader’s own scroll moves the box only'); t.excludes(tour, "behavior: smooth", 'the page keeps the box’s time, not the browser’s');
    t.eq((tour.match(/window\.scroll(To|By)\(/g) || []).length, 4, 'every move of the page is one of ours, and known to be');
    const css = read('styles.css'), calm = css.split('.tut-ring-do::after { animation: none; }'); t.eq(calm.length, 2, 'Reduce Motion: the ring doesn’t breathe'); t.includes(css, '@media (prefers-reduced-motion: reduce) { .tut-cert { animation: none; } }', '…nor the certificate slide');
  });

  await t.group('156h — release V209', () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V209V209', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v209';", 'cache key pat-v209');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Smoother tutorials.</strong>', '…this one');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V209', 'V208', 'V207']), 'About: three versions'); t.includes(help, 'The tutorials are smoother and easier to follow.', 'V209’s line');
    t.includes(help, 'Reset says what never reached the cloud', 'V207’s line as it was');
  });
};
