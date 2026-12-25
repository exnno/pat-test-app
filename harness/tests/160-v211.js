/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   160 — V211: the top of the Jobs screen, and the cloud (cloudmark.js).
     160a  the top, for each kind of person and size of screen.
     160b  the cloud against the REAL sync: to send, sent, changed again, no signal.
     160c  which cloud: every kind, and which comes first.
     160d  the card: when it speaks, when it doesn't, where it may never be.
     160e  "Last synced": now, a time, yesterday, a date.
     160f  the sheet: what it says and what its buttons do.
     160g  the way to the Reports list for whoever lost the button; without cloudmark.js.
     160h  release V211.
   ⚠ CANNOT PROVE: how the words fit. Real Chrome did, 320 to 1280. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp } = require('../fixture');
const { html, BIG } = require('./103-v164.js').kit;
const S = require('./28-safe-in-cloud.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const ME = 'c1c1c1c1-0000-4000-8000-00000000000a';
const head = (app) => (html(app).match(/<header class="header[\s\S]*?<\/header>/) || [''])[0];
const words = (h) => (h.match(/class="jobs-tab(?!s)[^>]*>([^<]*)/g) || []).map((x) => x.split('>')[1]);

function as(role, o) {
  o = o || {};
  const app = freshApp();
  app.sandbox.__list = role ? [{ id: BIG, name: 'Firm Ltd', role, def: true, n: o.n || 4, oj: false, p: 'active' }] : [];
  app.run(`window.innerWidth = ${o.w || 390}; window.innerHeight = ${o.h || 844}; window.__on = ${role ? 'true' : 'false'}; window.__w = { jobs: 0, photos: 0, other: 0, total: 0 }; window.__off = false; window.__held = []; window.__push = [];
    syncActive = () => window.__on; businessLoad = () => ({ u: '${ME}', at: 1, list: __list }); cloudUserId = () => '${ME}'; _syncCurrentUserId = () => '${ME}'; _bizClient = () => new Promise(() => {}); cloudClient = () => new Promise(() => {});
    syncOwnerPending = () => window.__w; _syncOffline = () => window.__off; syncHeldList = () => window.__held; syncPush = (x) => { window.__push.push(x); return Promise.resolve(true); };
    state.reportSettings.enabled = true; state.newForm.show = false; state.view = 'sessions'; state.jobsTab = 'phone'; state.activeId = null; render()`);
  return app;
}
// Something to stand in for the parts of a page the card and the sheet ask about.
const kind = (app, k) => { app.run(`window.__off = ${k === 'off'}; window.__held = ${k === 'ask' ? "[{ kind: 'session', id: 'x' }]" : '[]'}; window.__w = ${k === 'send' ? '{ jobs: 2, photos: 0, other: 0, total: 2 }' : '{ jobs: 0, photos: 0, other: 0, total: 0 }'}`); };
const go = (app, k) => { kind(app, k); app.run('_cmOffAt = 1; cloudMarkCheck()'); return app.run('_cmark.kind'); };
function hearing(app) { app.run('window.__said = []; cloudNoteShow = (k, a, b) => { window.__said.push([k, a, b]); return true; }; _cmNoteAt = 0;'); return () => { const x = app.run('window.__said'); app.run('window.__said = []'); return JSON.parse(J(x)); }; }

module.exports = async function run() {
  await t.group('160a — V211: the top of the Jobs screen', () => {
    for (const [role, n, want] of [['owner', 4, ['Testing', 'Business']], ['team_leader', 4, ['Testing', 'Business']], ['owner', 1, ['Testing', 'Business']], ['engineer', 4, ['Testing', 'All Jobs']]]) {
      const app = as(role, { n }), h = head(app), who = `${role} of ${n}`;
      t.deepEq(words(h), want, `${who}: the two words`); t.includes(h, '<h1 class="sr-only" id="screen-title" tabindex="-1">Testing</h1>', '…the heading is the one showing'); t.excludes(h, '>Jobs</h1>', '…no Jobs over them');
      t.includes(h, 'id="cloud-mark"', '…the cloud'); t.includes(h, 'id="settings-btn"', '…and Settings'); t.excludes(html(app), 'cloud-test-strip', '…no TEST line');
      if (role !== 'engineer') t.excludes(h, 'reports-btn', '…no certificates button: Business has Certificates');
      app.run("state.jobsTab = 'cloud'; render()"); t.includes(head(app), `tabindex="-1">${want[1]}</h1>`, '…and the other way'); t.ok(/is-on" role="tab" aria-selected="true" data-action="jobs-tab" data-arg="cloud"/.test(head(app)), '…lit');
      t.eq((html(app).match(/class="jobs-tabs"/g) || []).length, 1, '…once');
    }
    const own = as('engineer'); own.run('businessReportsHidden = () => false; render()'); t.includes(head(own), 'id="reports-btn"', 'somebody with certificates to make and no Business tab keeps the button');
    const out = as(''); t.includes(head(out), '<h1 class="h1" id="screen-title" tabindex="-1">Jobs</h1>', 'signed out: Jobs'); t.includes(head(out), 'id="reports-btn"', '…its certificates button'); t.excludes(head(out), 'cloud-mark', '…no cloud'); t.deepEq(words(head(out)), [], '…no tabs');
    const mid = as('owner', { w: 820, h: 1180 }); t.includes(head(mid), '>My Testing</h1>', 'an upright tablet: its own title'); t.includes(head(mid), 'id="cloud-mark"', '…with the cloud');
    mid.run("state.jobsTab = 'cloud'; render()"); t.includes(head(mid), 'id="cloud-mark"', '…on Jobs too'); mid.run("state.view = 'today'; render()"); t.eq((html(mid).match(/id="cloud-mark"/g) || []).length, 1, '…and on Today');
    for (const v of ['sessions', 'today']) { const pc = as('owner', { w: 1440, h: 900 }); pc.run(`state.view = '${v}'; render(); state.view = '${v}'; state.jobsTab = 'phone'; render()`); t.eq(pc.run('state.view'), v, 'on ' + v); t.eq((html(pc).match(/id="cloud-mark"/g) || []).length, 1, `a computer, ${v}: one cloud`); t.ok(/<nav class="office-nav"[\s\S]*id="cloud-mark"[\s\S]*<\/nav>/.test(html(pc)), '…at the foot of the menu, with its words'); }
  });

  await t.group('160b — V211: the cloud, against the real sync', async () => {
    const app = await S.signedIn(); const id = S.plainJob(app, 'ZZCLOUD'); S.away(app);
    for (let i = 0; i < 100 && !app.state().photoMetaReady; i++) await new Promise((r) => setTimeout(r, 5));
    const k = () => app.run('JSON.parse(JSON.stringify(cloudMarkState()))');
    t.eq(k().kind, 'send', 'a job not sent yet: still to send'); t.ok(app.run('cloudMarkWaiting()').length >= 1, '…named in the sheet');
    await S.run(app); await S.run(app);
    t.deepEq(k(), { kind: 'ok', n: 0 }, 'sent: a tick, with nothing at all left over'); t.eq(app.run('cloudMarkWaiting().length'), 0, '…nothing named'); t.eq(app.run('cloudMarkLastWords()'), 'Last synced now', '…just now');
    app.run(`state.sessions.find(x => x.id === ${J(id)}).items.push({ id: 'ZZNEW', assetNo: 'ZZ9', result: 'pass' })`);
    t.deepEq(k(), { kind: 'send', n: 1 }, 'an item logged: one job to send, at once');
    t.eq(app.run("syncOwnerPending(_syncCurrentUserId(), true).total === syncOwnerPending(_syncCurrentUserId()).total"), true, 'the quick count and the careful one agree');
    app.sandbox.navigator.onLine = false; t.eq(k().kind, 'off', 'no signal'); app.sandbox.navigator.onLine = true;
    // The run's own answer, kept for the cloud.
    app.run("_syncRun = () => Promise.reject(Object.assign(new Error('Failed to fetch'), { status: 0 }))");
    await app.fn('syncPush')(); t.eq(app.run('state.sync.netFails'), 1, 'one run that never got through'); t.eq(k().kind, 'send', '…is not “no signal” yet'); await app.fn('syncPush')(); t.eq(k().kind, 'off', '…two are, whatever the phone says');
    app.run("_syncRun = () => Promise.reject(Object.assign(new Error('JWT expired'), { status: 401 }))"); await app.fn('syncPush')(); t.eq(k().kind, 'ask', 'the sign-in has lapsed: it needs you'); t.eq(app.run('state.sync.netFails'), 0, '…and it did get through');
    app.run('state.sync.netFails = 1; _syncRun = () => Promise.resolve({ pushed: 0 })'); await app.fn('syncPush')(); t.deepEq(app.run('[state.sync.netFails, state.sync.authFail]'), [0, false], 'a run that went well clears both');
  });

  await t.group('160c — V211: which cloud', () => {
    const app = as('owner'), st = () => app.run('cloudMarkState().kind');
    t.eq(st(), 'ok', 'nothing left: a tick'); kind(app, 'send'); t.eq(st(), 'send', 'work to go'); app.run("window.__w = { jobs: 0, photos: 0, other: 1, total: 1 }"); t.eq(st(), 'send', 'a setting counts too');
    app.run("window.__w = { jobs: 0, photos: 0, other: 1, total: 1, unread: true }"); t.eq(st(), 'look', 'the photo list not read yet: no tick, and no arrow'); app.run("window.__w = { jobs: 1, photos: 0, other: 1, total: 2, unread: true }"); t.eq(st(), 'send', '…unless there is a job to go as well');
    kind(app, 'ask'); t.eq(st(), 'ask', 'something changed in two places'); app.run('window.__off = true'); t.eq(st(), 'off', 'no signal comes first: nothing can be answered without it');
    kind(app, 'ok'); for (const [f, why] of [['syncTooOld = () => true', 'too old to sync'], ['syncTooOld = () => false; syncPlanRefused = () => true', 'the plan has ended'], ['syncPlanRefused = () => false; syncUnsafeHereCount = () => 1', 'a job that can’t be sent']]) { app.run(f); t.eq(st(), 'ask', why); t.eq(app.run('cloudMarkAsks().length'), 1, '…said once'); }
    app.run('window.__on = false'); t.eq(app.run('cloudMarkState()'), null, 'signed out: none'); t.eq(app.run("cloudMarkHTML('')"), '', '…and nothing drawn');
    const kinds = JSON.parse(app.run('JSON.stringify(Object.keys(CLOUD_MARKS).map(k => icon(CLOUD_MARKS[k][0])))')); t.eq(new Set(kinds).size, 5, 'five clouds, each its own shape, not only its own colour');
    // Drawing a page never works it out.
    const p = as('owner'); p.run('window.__n = 0; syncOwnerPending = () => { window.__n++; return window.__w; }; render(); render()'); t.eq(p.run('window.__n'), 0, 'drawing the page doesn’t count the jobs'); p.run('cloudMarkCheck()'); t.eq(p.run('window.__n'), 1, '…it is done after');
  });

  await t.group('160d — V211: the card speaks only when something changed', () => {
    const app = as('owner'), said = hearing(app); app.run("_cmark = { kind: '', n: 0 }");
    t.eq(go(app, 'off'), 'off', 'opened with no signal'); t.deepEq(said().map(x => x[1]), ['No signal'], '…says so (V211.1)'); const fresh = () => app.run("_cmark = { kind: 'ok', n: 0 }; _cmToldOff = _cmOwed = _cmAskDue = false; _cmNoteAt = 0"); fresh();
    go(app, 'send'); go(app, 'ok'); t.deepEq(said(), [], 'logging and its sync: nothing');
    go(app, 'off'); t.deepEq(said(), [['off', 'No signal', 'Carry on. Work is saved on this device.']], 'the signal goes');
    app.run('_cmNoteAt = 0'); go(app, 'send'); t.deepEq(said(), [['send', 'Back online', 'Sending 2 jobs to the cloud.']], 'it comes back'); go(app, 'ok'); t.deepEq(said(), [['ok', 'All safe', 'Everything is in the cloud.']], '…and when it has all gone'); go(app, 'send'); go(app, 'ok'); t.deepEq(said(), [], '…once');
    app.run('_cmNoteAt = 0'); go(app, 'off'); said(); app.run('_cmNoteAt = 0'); go(app, 'ok'); t.deepEq(said(), [['ok', 'Back online', 'Everything is safe in the cloud.']], 'back with nothing to send: one card');
    app.run('_cmNoteAt = Date.now()'); go(app, 'off'); go(app, 'send'); go(app, 'ok'); t.deepEq(said(), [], 'signal that comes and goes: not card after card'); go(app, 'ask'); t.deepEq(said(), [['ask', 'Something needs you', 'Tap the cloud to see what.']], 'something new that needs them'); go(app, 'ask'); t.deepEq(said(), [], '…not again');
    app.run('_cmark = { kind: "ok", n: 0 }; _cmOffAt = 0; window.__held = []; window.__off = true; cloudMarkCheck()'); t.eq(app.run('_cmark.kind'), 'ok', 'a blink of the signal is waited out'); app.run('window.__off = false; cloudMarkCheck()'); t.eq(app.run('_cmOffAt'), 0, '…and forgotten');
    // V211.1 (Peter: "i cant actually recreate the middle popup even"): a card with nowhere to show is owed, not lost.
    const o = as('owner'), heard = hearing(o); const tick = () => { o.run('cloudMarkTick()'); return heard().map(x => x[1]); };
    o.run("window.__may = false; const _say = cloudNoteShow; cloudNoteShow = (k, a, b) => window.__may && _say(k, a, b); document.visibilityState = 'visible'; _cmark = { kind: 'ok', n: 0 }; window.__off = false; _syncOffline = () => window.__off");
    go(o, 'off'); o.run('_cmWasOff = _syncOffline()'); t.deepEq(tick(), [], 'Control Centre over it: nothing yet'); o.run('window.__may = true'); t.deepEq(tick(), ['No signal'], '…then it shows'); t.deepEq(tick(), [], '…once');
    o.run('window.__may = false'); go(o, 'send'); o.run('_cmWasOff = _syncOffline(); window.__may = true'); t.deepEq(tick(), ['Back online'], 'back online waits too, and never for the gap'); o.run('window.__may = false'); go(o, 'ok'); o.run('window.__may = true'); t.deepEq(tick(), ['All safe'], '…and so does All safe'); t.deepEq(tick(), [], '…once');
    o.run('window.__may = false'); go(o, 'ask'); o.run('window.__may = true'); t.deepEq(tick(), ['Something needs you'], 'and what needs them'); t.deepEq(tick(), [], '…once');
    o.run("_cmNoteAt = 0; window.__may = false"); go(o, 'off'); go(o, 'ok'); o.run('window.__may = true; _cmWasOff = _syncOffline()'); t.deepEq(tick(), [], 'gone and back before it could be said: neither');
    o.run('window.__soon = 0; cloudMarkSoon = () => { window.__soon++; }; _cmWasOff = !_syncOffline()'); tick(); t.eq(o.run('window.__soon'), 1, 'a change the phone didn’t announce is noticed'); tick(); t.eq(o.run('window.__soon'), 1, '…once');
    // Where it may be.
    const b = as('owner'); const may = () => b.run('cloudNoteMay()');
    b.run("window.__el = { 'cloud-mark': {} }; window.__sheet = null; window.__act = null; document.getElementById = (id) => window.__el[id] || null; document.querySelector = () => window.__sheet; Object.defineProperty(document, 'activeElement', { configurable: true, get: () => window.__act }); document.visibilityState = 'visible'");
    t.eq(may(), true, 'the Jobs screen'); b.run('_cmAway = true'); t.eq(may(), false, 'nor with Control Centre over it (V211.1)'); b.run('_cmAway = false'); b.run("state.view = 'entry'"); t.eq(may(), false, 'never the testing screen (3A)'); b.run("state.view = 'sessions'; state.newForm.show = true"); t.eq(may(), false, 'nor over New job'); b.run("state.newForm.show = false; window.__act = { tagName: 'INPUT' }"); t.eq(may(), false, 'nor somebody typing');
    b.run('window.__act = null; window.__sheet = {}'); t.eq(may(), false, 'nor an open sheet'); b.run('window.__sheet = null; window.__el = {}'); t.eq(may(), false, 'nor a page without the cloud'); b.run("window.__el = { 'cloud-mark': {} }; document.visibilityState = 'hidden'"); t.eq(may(), false, 'nor in the background');
    t.includes(read('styles.css'), 'text-align: center;\n  display: flex; flex-direction: column; align-items: center; gap: 6px; box-shadow: 0 10px 34px rgba(0, 0, 0, 0.32); pointer-events: none;', 'a tap goes through it');
  });

  await t.group('160e — V211: Last synced', () => {
    const app = as('owner'), at = (s, now) => app.run(`_syncStateFor = () => ({ lastPullAt: ${s ? `new Date(${s}).toISOString()` : 'null'}, lastPushAt: null }); cloudMarkLastWords(${now})`);
    const now = new Date(2026, 11, 25, 10, 45).getTime(), ago = (m) => now - m * 60000;
    t.eq(at(ago(0.5), now), 'Last synced now', 'under a minute: now'); t.eq(at(ago(3), now), 'Last synced at 10:42', 'today: the time'); t.eq(at(ago(11 * 60), now), 'Last synced yesterday at 23:45', 'eleven hours ago is yesterday'); t.eq(at(ago(3 * 1440), now), 'Last synced on 22 Dec at 10:45', 'older: the day'); t.eq(at(0, now), 'Not synced yet', 'never');
    app.run('_syncStateFor = () => ({ lastPullAt: "2026-12-25T08:00:00.000Z", lastPushAt: "2026-12-25T09:00:00.000Z" })'); t.eq(app.run('cloudMarkLastAt()'), '2026-12-25T09:00:00.000Z', 'the later of heard and sent');
    app.run("window.__add = null; cloudNoteMay = () => true; const _b = document.body.appendChild; document.body.appendChild = (el) => { window.__add = el; return el; }; cloudNoteShow('ok', '<b>x', 'y')"); const card = app.run('window.__add.innerHTML'); t.includes(card, '<small>Last synced', 'the card says it (Peter)'); t.includes(card, '&lt;b&gt;x', '…as text'); 
  });

  await t.group('160f — V211: the sheet', () => {
    const app = as('owner'); app.run("window.__names = ['Acme <b>', 'Two']; cloudMarkWaiting = () => window.__names");
    const s = (k) => { kind(app, k); return app.run('cloudSheetHTML()'); };
    let h = s('send'); t.includes(h, '2 jobs still to send', 'how many'); t.includes(h, '<li>Acme &lt;b&gt;</li>', '…which, as text'); t.includes(h, '>Send now</button>', '…Send now'); t.includes(h, 'id="cloud-sheet-last">', '…when it last synced');
    app.run("window.__names = ['1','2','3','4','5','6','7']"); t.includes(s('send'), 'and 2 more', 'five named, the rest counted'); t.eq((s('send').match(/<li/g) || []).length, 6, '…on six lines'); app.run('window.__names = []');
    h = s('ok'); t.includes(h, 'Everything is safe', 'all safe'); t.includes(h, '>Sync now</button>', '…Sync now'); h = s('off'); t.excludes(h, 'cloud-sheet-go', 'no signal: no button that can’t work'); t.includes(h, 'Carry on testing', '…what to do'); h = s('ask'); t.includes(h, 'See what it needs', 'it needs you: the way to it'); t.ok(h.indexOf('cloud-sheet-page') < h.indexOf('cloud-sheet-go'), '…first'); t.includes(h, 'One thing changed in two places', '…and what');
    kind(app, 'send'); app.run('state.sync.busy = true'); h = app.run('cloudSheetHTML()'); t.ok(/id="cloud-sheet-go" disabled>Syncing…/.test(h), 'while it goes'); app.run('state.sync.busy = false');
    app.run("window.__btn = {}; const _g = document.getElementById.bind(document); document.getElementById = (id) => /^cloud-sheet-/.test(id) ? { addEventListener: (e, f) => { window.__btn[id] = f; } } : _g(id); document.body.contains = () => true; window.__view = ''; setView = (v) => { window.__view = v; }; cloudMarkOpen()");
    app.run("window.__btn['cloud-sheet-go']()"); t.eq(app.run('JSON.stringify(window.__push)'), '[{"manual":true,"pull":true}]', 'Send now reads and sends'); app.run("window.__btn['cloud-sheet-page']()"); t.eq(app.run('window.__view'), 'cloudSync', 'Sync settings goes there'); t.eq(app.run('_cmSheet'), null, '…and the sheet is let go');
    const css = read('styles.css'), rule = css.slice(css.indexOf('\n#cloud-sheet {'), css.indexOf('}', css.indexOf('\n#cloud-sheet {')));   // V211.1
    t.includes(rule, 'top: 0; bottom: 0; left: 0; right: 0; margin: auto;', 'in the middle, as the card is (Peter)'); t.includes(rule, 'background: #111827; color: #fff;', '…and the same dark card'); t.ok(/\.cloud-note \{ position: fixed; left: 50%; top: 50%;[^}]*background: #111827; color: #fff;/.test(css), '…as this one');
    t.includes(read('dispatch.js'), "'cloud-mark':         () =>", 'a tap on the cloud opens it');
  });

  await t.group('160g — V211: nothing lost, and nothing needed', () => {
    const app = as('owner', { n: 1 }); app.run("certsMay = () => true; state.view = 'certificates'; render()"); t.includes(html(app), 'data-action="certs-make"', 'Certificates: make one from a job on this device'); app.run("ACTIONS['certs-make']()"); t.eq(app.run('state.view'), 'reports', '…the list the button used to open'); app.fn('render')(); t.ok(/id="reports-back-btn" data-action="certs-open"/.test(html(app)), '…and Back comes back here');
    app.run("setView('sessions')"); t.eq(app.run('state.reportsBack'), '', '…only then'); app.run("simpleHides = (k) => k === 'reports'; state.view = 'certificates'; render()"); t.excludes(html(app), 'certs-make', 'not for whoever can’t make them');
    const bare = as('owner'); bare.run('cloudMarkHTML = undefined; cloudMarkSoon = undefined; cloudMarkOpen = undefined; render()'); t.deepEq(words(head(bare)), ['Testing', 'Business'], 'without cloudmark.js the page is there'); t.excludes(html(bare), 'cloud-mark', '…with no cloud');
    bare.run('window.innerWidth = 1440; window.innerHeight = 900; render()'); t.includes(html(bare), 'office-nav', '…and the menu');
    t.excludes(['render-core.js', 'tour.js', 'styles.css', 'cloud.js'].map(read).join(''), 'session-safe', 'the shield is gone'); t.excludes(read('styles.css') + read('cloud.js'), 'cloud-test-strip', '…and the TEST line');
  });

  await t.group('160h — release V211', () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V211V211', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v211-1';", 'cache key pat-v211-1'); t.includes(read('sw.js'), "'./cloudmark.js',", 'the new script is kept for no signal');
    const index = read('index.html'); t.ok(index.indexOf('src="cloudmark.js"') > index.indexOf('src="sync.js"') && index.indexOf('src="cloudmark.js"') < index.indexOf('src="dispatch.js"'), '…and loads after sync.js');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>A clearer top to your jobs.</strong>', '…this one');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V211', 'V210', 'V209']), 'About: three versions'); t.includes(help, 'The Jobs screen has a new top.', 'V211’s line'); t.includes(help, 'Seven new tutorials for businesses', 'V210’s as it was'); t.includes(help, 'The tutorials are smoother and easier to follow.', 'V209’s as it was');
  });
};
