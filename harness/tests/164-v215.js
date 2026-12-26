/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   164 — V215: long lists drawn as they are reached; a quicker, clearer start.
     164a  how much is drawn: more on a taller screen, everything where the browser can't watch.
     164b  the rest arrives, in order, once each, headings with it; a redraw keeps what was drawn.
     164c  another search or filter, or the Jobs screen opened afresh, starts again.
     164d  the cloud's list and the computer's table.
     164e  the offline worker: this version's copy, PATGo's page whatever follows the ?, the cloud left alone.
     164f  the slow-start words, and the last openings' times.
     164g  release V215.
   ⚠ CANNOT PROVE: that nobody sees the end before the next jobs arrive (real Chrome did, 402 to 1440
   wide), or how long an iPhone takes. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;

// n jobs, a day apart from 24 December back, the first three unlocked; an eye the test works by hand.
function phone(n, o = {}) {
  const app = freshApp();
  app.run(`window.innerWidth = 402; window.innerHeight = ${o.h || 874};
    ${o.blind ? '' : `globalThis._eyes = []; globalThis.IntersectionObserver = window.IntersectionObserver = class {
      constructor(f, opt) { this.f = f; this.opt = opt; this.on = []; _eyes.push(this); }
      observe(el) { this.on.push(el); } unobserve(el) { this.on = this.on.filter((x) => x !== el); } disconnect() { this.on = []; this.shut = true; } };`}
    state.sessions = Array.from({ length: ${n} }, (_, i) => ({ id: 'j' + i, name: '', site: 'Client — Site ' + i, engineer: 'Pat', prefix: '', startNumber: 1,
      date: new Date(Date.UTC(2026, 11, 24) - i * 864e5).toISOString().slice(0, 10), locked: i > 2, items: [{ id: i + 1, assetNo: 'A' + i, type: 'Kettle', location: '', result: 'pass', notes: '' }] }));
    state.activeId = null; state.view = 'sessions'; state.newForm.show = false; state.welcomeSeen = true; state.onboardedV33Seen = true; render();`);
  return app;
}
const ids = (h) => (h.match(/data-open="(j\d+)"/g) || []).map((x) => x.slice(11, -1));
const area = (app) => app.run('renderSessionsListAreaHTML()');
const all = (n) => Array.from({ length: n }, (_, i) => 'j' + i);
// The end of a list, caught by hand: what is put before it is kept.
const grow = (app, name) => app.run(`(() => { const out = []; const was = document.getElementById.bind(document);
  const tail = { id: 'list-more-${name}', dataset: { list: '${name}' }, insertAdjacentHTML: (at, h) => out.push(at, h), remove: () => out.push('gone') };
  document.getElementById = (id) => id === tail.id ? tail : was(id);
  const e = new IntersectionObserver(() => {}); _listEye = e; const seen = []; e.unobserve = () => seen.push('off'); e.observe = () => seen.push('on');
  listGrow('${name}'); document.getElementById = was; return JSON.stringify([out, seen]); })()`);

module.exports = async function run() {
  await t.group('164a — V215: how much is drawn to start with', () => {
    t.eq(J(ids(area(phone(150)))), J(all(24)), 'a phone: 24 of 150'); t.eq(ids(area(phone(150, { h: 400 }))).length, 20, 'never fewer than 20');
    t.eq(ids(area(phone(150, { h: 2400 }))).length, 54, 'a tall screen starts with more'); t.eq(J(ids(area(phone(15)))), J(all(15)), 'a short list: all of it'); t.excludes(area(phone(15)), 'list-more', '…with nothing at its end');
    const h = area(phone(150)); t.includes(h, '<div class="list-more" id="list-more-phone" data-list="phone" aria-hidden="true"></div>', 'a long one has its end marked');
    t.eq(J(ids(area(phone(150, { blind: true })))), J(all(150)), 'a browser that can’t watch the page: every job, as before'); t.excludes(area(phone(150, { blind: true })), 'list-more', '…and no marker');
  });

  await t.group('164b — V215: the rest arrives', () => {
    const app = phone(100); let h = area(app); t.includes(h, 'December 2026 <span class="cloud-month-n">&middot; 3 jobs', 'the unlocked ones'); t.includes(h, 'December 2026 <span class="cloud-month-n">&middot; locked &middot; 21 jobs', 'a month counts every job in it');
    const got = ids(h); let [out, seen] = JSON.parse(grow(app, 'phone')); got.push(...ids(out[1]));
    t.eq(out[0], 'beforebegin', 'put before the marker'); t.eq(ids(out[1]).length, 30, 'thirty at a time'); t.includes(out[1], 'November 2026 <span class="cloud-month-n">&middot; locked &middot; 30 jobs', 'its month’s heading comes with it, counting the ones not drawn yet');
    t.eq(J(seen), J(['off', 'on']), 'then it is looked at afresh, so a tall screen goes on filling'); t.eq(out.length, 2, '…the marker still there');
    t.eq(J(ids(area(app))), J(all(54)), 'a redraw keeps what was drawn, so the page doesn’t jump');
    [out] = JSON.parse(grow(app, 'phone')); got.push(...ids(out[1])); [out, seen] = JSON.parse(grow(app, 'phone')); got.push(...ids(out[1])); t.eq(J(got), J(all(100)), 'all of them, in order, once each');
    t.eq(out[2], 'gone', '…and the marker goes'); t.eq(J(seen), J(['off']), '…watched no more'); t.excludes(area(app), 'list-more', '…nor drawn again');
    const w = phone(100); w.run("globalThis._els = [{ dataset: { list: 'phone' } }]; const q = document.querySelectorAll.bind(document); document.querySelectorAll = (s) => s === '.list-more' ? _els : q(s); globalThis._grew = []; listGrow = (n) => _grew.push(n); render()");
    t.eq(w.run('JSON.stringify([_eyes[_eyes.length - 1].on.length, _eyes[_eyes.length - 1].opt.rootMargin])'), J([1, '1500px 0px']), 'every draw of the page watches for the end, well before it is reached');
    w.run('_eyes[_eyes.length - 1].f([{ isIntersecting: false, target: _els[0] }])'); t.eq(w.run('_grew.length'), 0, 'far away: nothing'); w.run('_eyes[_eyes.length - 1].f([{ isIntersecting: true, target: _els[0] }])'); t.eq(w.run('_grew.join()'), 'phone', 'near: more of that list');
    w.run('globalThis._last = _eyes[_eyes.length - 1]; refreshSessionsListAreaOnly()'); t.eq(w.run('!!_last.shut && _eyes[_eyes.length - 1] !== _last && _eyes[_eyes.length - 1].on.length === 1'), true, 'a search’s own repaint is watched too, the old one let go');
  });

  await t.group('164c — V215: starting again', () => {
    const app = phone(150); grow(app, 'phone'); t.eq(ids(area(app)).length, 54, 'some way down');
    app.run("state.sort = 'date_asc'"); t.eq(ids(area(app)).length, 24, 'another order: from the start'); t.eq(ids(area(app))[0], 'j2', '…of that order');
    grow(app, 'phone'); app.run("state.lockFilter = 'locked'"); t.eq(ids(area(app)).length, 24, 'a filter'); t.includes(area(app), '147 of 150 jobs shown', '…its count is of every job');
    grow(app, 'phone'); app.run("state.sessionsSearchQuery = 'Site 1'"); t.eq(ids(area(app)).length, 24, 'a search'); t.includes(area(app), '61 of 150 jobs match', '…goes through every job'); app.run("state.sessionsSearchQuery = 'Site 149'"); t.eq(J(ids(area(app))), J(['j149']), '…and finds one far down');
    const b = phone(150); grow(b, 'phone'); b.run("openSession('j40'); setView('sessions')"); t.eq(ids(area(b)).length, 54, 'back from a job: as far as it was, so the place can be found');
    b.run("setView('settings'); setView('sessions')"); t.eq(ids(area(b)).length, 24, 'back from anywhere else: from the top');
  });

  await t.group('164d — V215: the cloud’s list and the computer’s table', () => {
    const app = phone(0); app.run(`state.cloudJobs = { q: '', selected: {} }; cloudScopeStatus = () => ({ ok: true, at: 1 }); cloudScope = () => 'o'; _officeState();
      globalThis._rows = Array.from({ length: 120 }, (_, i) => ({ key: 'o|c' + i, id: 'c' + i, title: 'Site ' + i, client: '', date: '2026-12-01', items: 1, fails: 0, locked: true, certNo: '1' }));
      globalThis._m = { scope: 'o', total: 120, shown: 120, person: '', people: [], lockf: '', groups: [{ label: 'Dec', rows: _rows.slice(0, 50) }, { label: 'Nov', rows: _rows.slice(50) }] };`);
    const keys = (h) => (h.match(/(?:session-info|class="oj-row[^"]*") ?"? ?data-action="cloud-tap" data-arg="o\|(c\d+)"/g) || []).map((x) => x.match(/c\d+"$/)[0].slice(0, -1));
    let h = app.run('officeTableOn = () => false; renderCloudListAreaHTML(_m)'); t.eq(keys(h).length, 24, 'the cloud’s cards: 24 of 120'); t.includes(h, '· 50 jobs', 'its month counted whole'); t.includes(h, 'id="list-more-cloud"', 'its end marked');
    let [out] = JSON.parse(grow(app, 'cloud')); t.eq(keys(out[1])[0], 'c24', 'the next ones follow on'); t.includes(out[1], '>Nov <span class="cloud-month-n">· 70 jobs', '…the next month’s heading too');
    app.run("state.cloudJobs.q = 'x'"); t.eq(keys(app.run('renderCloudListAreaHTML(_m)')).length, 24, 'a search starts again');
    app.run("officeRows = () => _rows; state.cloudJobs.q = ''"); h = app.run('officeTableHTML(_m)'); t.eq(keys(h).length, 24, 'the table: the same'); t.ok(h.endsWith('</tbody></table><div class="list-more" id="list-more-table" data-list="table" aria-hidden="true"></div>'), 'its end marked after the table, never inside it');
    app.run("globalThis._body = []; const q = document.querySelector.bind(document); document.querySelector = (s) => s === '#office-jobs tbody' ? { insertAdjacentHTML: (at, x) => _body.push(at, x) } : q(s)");
    [out] = JSON.parse(grow(app, 'table')); t.eq(out.length, 0, 'nothing put beside the table'); t.eq(app.run('_body[0]'), 'beforeend', '…but in it'); t.eq(keys(app.run('_body[1]')).length, 30, '…thirty rows');
    app.run('_officeState().dir = 1'); t.eq(keys(app.run('officeTableHTML(_m)')).length, 24, 'another order starts again'); t.ok(!/office-more'|officeMoreRows|OFFICE_ROWS/.test(read('office.js') + read('dispatch.js')), 'no Show 200 more button');
  });

  await t.group('164e — V215: the offline worker', async () => {
    const on = {}, log = [];
    const cache = { match: async (r, o) => { log.push(['match', r.url, !!(o && o.ignoreSearch)]); const u = new URL(r.url); if (o && o.ignoreSearch) u.search = ''; return ['https://x.io/app/', 'https://x.io/app/index.html', 'https://x.io/app/config.js'].includes(u.href) ? 'kept' : undefined; }, put: () => {} };
    const ctx = { self: { location: { href: 'https://x.io/app/sw.js', origin: 'https://x.io', toString() { return this.href; } }, addEventListener: (k, f) => { on[k] = f; } }, URL, Request, Promise,
      caches: { open: async (k) => { log.push(['open', k]); return cache; }, match: async () => { log.push(['every copy']); return undefined; } }, fetch: async (r) => { log.push(['net', r.url]); return { status: 404 }; } };
    vm.createContext(ctx); vm.runInContext(read('sw.js'), ctx);
    const ask = async (url, mode) => { let p = null; log.length = 0; on.fetch({ request: { url, method: 'GET', mode: mode || 'no-cors' }, respondWith: (x) => { p = x; } }); return p ? await p : 'left alone'; };
    t.eq(await ask('https://x.io/app/config.js'), 'kept', 'a file of PATGo’s: the copy'); t.eq(log[0][0] + log[0][1], 'open' + read('sw.js').match(/CACHE_VERSION = '([^']+)'/)[1], '…this version’s, by name'); t.notOk(log.some((x) => x[0] === 'every copy' || x[0] === 'net'), '…and nowhere else asked');
    t.eq(await ask('https://x.io/app/?code=abc', 'navigate'), 'kept', 'PATGo’s page with something after the ?: the copy, no waiting for a signal'); t.eq(await ask('https://x.io/app/index.html?a=1', 'navigate'), 'kept', '…by its other name too');
    await ask('https://x.io/app/signin-done.html?code=1', 'navigate'); t.eq(J(log[1]), J(['match', 'https://x.io/app/signin-done.html?code=1', false]), 'another page: its whole address'); t.ok(log.some((x) => x[0] === 'net'), '…asked of the network');
    await ask('https://x.io/app/config.js?v=2'); t.eq(log[1][2], false, 'a file’s whole address counts'); t.eq(await ask('https://abc.supabase.co/rest/v1/sessions?select=*'), 'left alone', 'the cloud’s reads don’t come through here'); t.eq(log.length, 0, '…at all');
  });

  await t.group('164f — V215: a slow start says so, and its time is kept', () => {
    const page = read('index.html'), css = read('styles.css'); t.includes(page, '<div id="app"><p class="boot-wait" role="status">Opening PATGo&hellip;</p></div>', 'there before any script'); t.ok(/\.boot-wait \{[^}]*opacity: 0; animation: boot-wait 0\.3s ease-out 0\.5s forwards; \}/.test(css), 'unseen for half a second');
    t.ok(/loadFormForCursor\(\);\n {2}render\(\);\n {2}startNote\(\);/.test(read('boot.js')), 'timed as the first screen is drawn');
    const app = freshApp(); app.run(`localStorage.removeItem(STARTS_KEY); document.visibilityState = 'visible'; globalThis._now = 900; globalThis.performance = window.performance = { now: () => _now, getEntriesByType: (k) => k === 'navigation' ? [{ responseEnd: 100.4 }] : [{ initiatorType: 'script', responseEnd: 700 }, { initiatorType: 'link', responseEnd: 300 }, { initiatorType: 'fetch', responseEnd: 5000 }] };`);
    t.eq(app.run('startNote()'), true, 'kept'); t.eq(app.run("localStorage.getItem(STARTS_KEY).split(',').slice(1).join()"), '900,100,700', 'the whole, the page, the files; not the cloud’s reads');
    app.run('_now = 3200; startNote(); _now = 400; startNote()'); const words = (env) => app.run(`(() => { try { return startWords(); } catch (e) { return String(e); } })()`);
    if (app.run('CLOUD_ENV') === 'test') { t.includes(words(), 'Opened in 0.4 s. Slowest of the last 3: 3.2 s, ', 'this one and the slowest'); t.includes(words(), '(0.1 s for the page, 0.6 s for the files, 2.5 s to draw)', '…and where the time went'); }
    else t.eq(words(), '', 'nothing said away from the test site');
    app.run('for (let i = 0; i < 30; i++) startNote()'); t.eq(app.run('startsRead().length'), 20, 'the last twenty only');
    app.run("localStorage.setItem(STARTS_KEY, '1,2|x,y,z,w|5,6,7,8|-1,2,3,4')"); t.eq(app.run('JSON.stringify(startsRead())'), J([[5, 6, 7, 8]]), 'garbage is passed over');
    app.run("document.visibilityState = 'hidden'"); t.eq(app.run('startNote()'), false, 'opened out of sight: not a wait'); app.run("document.visibilityState = 'visible'; windowMine = () => false"); t.eq(app.run('startNote()'), false, 'nor from a window that has stopped');
    app.run('windowMine = () => true; performance.getEntriesByType = () => { throw new Error("no"); }'); t.eq(app.run('startNote()'), false, 'a browser that can’t say: nothing kept, nothing broken');
    t.ok(/STARTS_KEY, 'work'/.test(read('reset.js')), 'Reset takes it'); t.excludes(read('backup.js'), 'STARTS_KEY', 'never in a backup');
  });

  await t.group('164g — release V215', () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V215V215', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v215", 'cache key pat-v215 (V215.1: 165d)');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Quicker with a lot of jobs.</strong>', '…this one'); t.includes(copy, 'keep scrolling and every job is there.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V215', 'V214', 'V213']), 'About: three versions'); t.includes(help, 'draw the jobs you can see and bring in the rest as you scroll', 'V215’s line'); t.includes(help, 'The top of the screen is no longer blurred', 'V214’s as it was'); t.includes(help, 'The testing screen holds still on a phone.', 'V213’s as it was');
  });
};
