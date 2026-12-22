/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   138 — V193: the Today page (today.js), the office's bar and More (office.js), R101 4 9B 10A.
     138a  the rules (todayModel): testing now, one hour, by the cloud's clock; order; figures.
     138b  what waits, what is coming up, and a sole trader's own version.
     138c  reading: what is asked, how often, "same", no signal, no SQL, a bad answer.
     138d  where PATGo opens; the bar; More; somebody who only does office work.
     138e  a phone's button in the Cloud tab; taps from Today go to the right place, filtered.
     138f  painted in place; the banners; certificates with no number.
     138g  release V193; without today.js; the SQL in step.
   ⚠ CANNOT PROVE: how it looks (headless Chrome, 320–1500, did) or the database's own rules
   (a real Postgres 16: both load paths, 25 scenario checks each way, 22 broken copies caught). */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, tick } = require('../fixture');
const { cloud, phone, localJob, tap, until, seedBig, html, json, O, ED, TOM, LEE, BIG, TWO, ONE } = require('./103-v164.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const TOMM = '70707070-0000-4000-8000-000000000007';
const biz = (id, role, n, o) => ({ id, name: { [BIG]: 'Big Co', [TWO]: 'Other Co', [ONE]: 'One Ltd' }[id], role, def: false, n, p: 'active', ...o });
const DAY = '2026-12-22', NOW = Date.parse('2026-12-22T14:06:00.000Z');
const ago = (min) => new Date(NOW - min * 60000).toISOString();
const job = (o) => ({ u: ED, id: 'J1', w: 'Eddie', s: 'Example Ltd — Head Office', n: 10, f: 0, ti: 10, tf: 0, at: ago(2), ...o });
const plan = (k, o) => ({ id: `aaaaaaaa-0000-4000-8000-00000000000${k}`, o: BIG, j: 'P' + k, u: ED, s: 'Site ' + k, c: 'Client', d: DAY, v: 1, b: 'Olive', ...o });

// 103's cloud with V193's two reads and the lists Today draws on.
function sky() {
  const srv = cloud(); seedBig(srv);
  Object.assign(srv, { rpc: [], board: { stamp: 's1', day: DAY, jobs: [], people: [{ u: ED, n: 'Eddie' }, { u: O.id, n: 'Olive' }, { u: TOMM, n: 'Tom' }] },
    counts: { cert: 0, redo: 0, open: 0, mi: 0, mf: 0 }, plans: [], retests: { stamp: 'r1', month: '2026-12', list: 'own', rows: [], marks: {}, off: [] }, fail: {} });
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const m = /\/rpc\/(\w+)$/.exec(String(url).split('?')[0]);
    if (m) {
      const b = JSON.parse(init.body || '{}'); srv.rpc.push({ fn: m[1], ...b });
      if (srv.fail[m[1]]) return json(srv.fail[m[1]], 400);
      if (m[1] === 'today_board') return json(b.have === srv.board.stamp ? { same: true, now: new Date(NOW).toISOString() } : { now: new Date(NOW).toISOString(), ...srv.board });
      if (m[1] === 'today_counts') return json(srv.counts);
      if (m[1] === 'assigned_list') return json({ stamp: 'p1', rows: srv.plans, people: srv.board.people });
      if (m[1] === 'retest_list') return json(srv.retests);
    }
    return base(url, init);
  };
  srv.asked = (fn) => srv.rpc.filter(r => r.fn === fn);
  return srv;
}
// The business list the cloud gives is the test's own (a sync run reads it again).
function own(srv, list) {
  const was = srv.fetchImpl;
  if (list) srv.fetchImpl = async (u, i) => /\/rpc\/my_businesses$/.test(String(u)) ? json(list.map(b => ({ id: b.id, name: b.name, role: b.role, is_default: !!b.def, members: b.n })))
    : /\/rpc\/my_business_plans$/.test(String(u)) ? json(list.filter(b => b.p).map(b => ({ id: b.id, plan: b.p }))) : was(u, i);
  return srv;
}
// A device of w × h whose clock says NOW (`skew`: minutes its own clock is out).
function dev(w, h, list, srv, skew) {
  const bs = list || [biz(BIG, 'owner', 3, { def: true })], app = phone(own(srv || sky(), bs), bs);
  app.run(`window.innerWidth = ${w}; window.innerHeight = ${h}; _office = null; _today = null; todayNow_ = ${NOW + (skew || 0) * 60000}; Date.now = () => todayNow_;
    setIntervalWas = setInterval; ticks = []; setInterval = (f, ms) => { ticks.push(ms); return { unref() {} }; }; clearInterval = () => { ticks.push('off'); };`);
  return app;
}
const settle = async (app, org) => { await app.fn('todayRead')(org || BIG, true); await tick(3); app.stop(); };
async function open(srv, list, o) {
  const app = dev((o && o.w) || 1440, (o && o.h) || 900, list, srv, o && o.skew);
  app.run("state.view = 'sessions'; state.jobsTab = 'phone'; render();"); await until(() => srv.asked('today_board').length > 0 && !app.run(`_todayOf(todayOrg()).busy`)); await tick(3); app.stop();
  if (app.state().view !== 'today') { app.fn('todayOpen')(); await until(() => !app.run('_todayOf(todayOrg()).busy')); await tick(3); app.stop(); }
  return app;
}
const area = (app) => { const e = app.doc.getElementById('today-area'); return (e && e.innerHTML) || html(app); };
const model = (app, org) => app.fn('todayModel')(org || BIG);
const tabs = (app) => (html(app).split('id="office-bar"')[1] || '').match(/id="office-go-[a-z]+"/g) || [];
const bar = (app) => tabs(app).map(x => x.slice(14, -1));

/* The stand-in hands the app the HOST's Date (08-scanner's V125 note): dev()'s clock would stay stopped for every file after this one.
   Put back when this file finishes, pass or fail. */
const REAL_DATE_NOW = Date.now;
module.exports = async function () { try { await runToday(); } finally { Date.now = REAL_DATE_NOW; } };

async function runToday() {
  await t.group('138a — who is where: testing now is one hour by the cloud’s clock; order; figures', async () => {
    const srv = sky();
    srv.board.jobs = [
      job({ id: 'DONE', u: O.id, w: 'Olive', lk: true, la: ago(140), at: ago(1), n: 27, ti: 27 }),
      job({ id: 'LATE', at: ago(60), u: TOMM, w: 'Tom', n: 50, ti: 8, f: 2, tf: 1 }), job({ id: 'EDGE', at: ago(59), n: 5, ti: 5 }), job({ id: 'LIVE', at: ago(2), n: 100, ti: 100, f: 3, tf: 2 }),
      job({ id: 'OLDLOCK', u: LEE, w: 'Lee', lk: true, la: '2026-12-20T09:00:00.000Z', at: ago(3), n: 1, ti: 1 })];
    srv.plans = [plan(1, { u: TOMM, j: 'NOTYET' }), plan(2, { j: 'LIVE' }), plan(3, { u: undefined }), plan(4, { d: '2026-12-23' }), plan(5, { st: ago(5), j: 'X' })];
    const app = await open(srv), m = model(app);
    t.deepEq(m.rows.map(r => r.id || r.key.split('|')[0]), ['LIVE', 'EDGE', 'LATE', 'plan', 'DONE', 'OLDLOCK'], 'testing now first (latest heard), then not heard from, not started, finished');
    t.deepEq(m.rows.map(r => r.kind), ['now', 'now', 'quiet', 'planned', 'done', 'done'], '59 minutes is testing now; an hour isn’t (9B)');
    t.deepEq(m.fig.map(f => f[0]), [1, 1, 141, 3], 'people testing (Eddie once, on two jobs), jobs finished today, today’s items and fails — never the older ones');
    t.eq(m.rows[3].w, 'Tom', 'planned for today, not started: who'); t.deepEq(m.idle, [], 'nobody spare');
    const h = area(app);
    t.includes(h, 'Last heard 2 min ago', 'heard lately: how long'); t.includes(h, `Last heard ${new Date(NOW - 3600000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`, 'quiet: the time');
    t.includes(h, 'Locked at ', 'finished: when'); t.includes(h, 'Locked 20/12/2026', '…on another day: which'); t.includes(h, '50 items<span class="td-sub">8 today</span>', 'a carried-on job says how many are today’s');
    t.excludes(h, '100 today', '…and nothing extra when all are');

    // the phone's own clock is wrong
    const slow = await open((() => { const s = sky(); s.board.jobs = [job({ at: ago(30) }), job({ id: 'J2', at: ago(90) })]; return s; })(), null, { skew: -120 });
    t.deepEq(model(slow).rows.map(r => r.kind), ['now', 'quiet'], 'a computer two hours slow still goes by the cloud’s clock');

    const quiet = sky(); quiet.board.jobs = [job({ w: '<b>Ed', s: '<img src=x> — <i>Site' })];
    const q = await open(quiet);
    t.deepEq(model(q).idle, ['you', 'Tom'], 'nothing today: who'); t.includes(area(q), 'Nothing today: you, Tom', '…said');
    t.excludes(area(q), '<img src=x', 'a site is text'); t.excludes(area(q), '<b>Ed', '…a name too');
    const none = await open(sky()); t.includes(area(none), 'Nobody has sent any work today.', 'an empty day says so');
  });

  await t.group('138b — what waits; coming up; working on your own', async () => {
    const srv = sky(); srv.counts = { cert: 2, redo: 1, open: 4, mi: 212, mf: 4 };
    srv.plans = [plan(1, { u: undefined, d: undefined }), plan(2, { d: '2026-12-20' }), plan(3, { d: '2026-12-23' }), plan(4, { d: '2026-12-23', u: TOMM }), plan(5, { d: '2026-12-24', u: undefined }), plan(6, { d: '2026-12-28' }), plan(7, { d: '2027-01-06' }), plan(8, { d: '2027-01-07' })];
    const rr = (i, due, o) => ({ id: 's' + i, n: 'Unit ' + i, c: 'Ex', on: '2025-12-01', due, m: 12, r: true, items: 1, fails: 0, ...o });
    srv.retests.rows = [rr(1, '2026-10'), rr(2, '2026-12'), rr(3, '2026-12'), rr(4, '2027-01')];
    srv.retests.marks = { s3: { id: 'm3', s: 's3', k: 'booked', due: '2026-12', on: '2027-01-11' }, s4: { id: 'm4', s: 's4', k: 'booked', due: '2027-01', on: '2027-01-06' } };
    const app = await open(srv);
    app.run(`businessDelDecide = () => [{ org: '${BIG}' }]; businessWaiting = () => [{ org: '${BIG}' }, { org: '${BIG}' }, { org: '${TWO}' }]; todayPaint()`);
    t.deepEq(model(app).wait.map(w => [w.n, w.words, w.go]), [[2, 'jobs need a certificate', 'cert'], [1, 'delete request to approve', 'people'], [2, 'job moves to approve', 'people'], [2, 'planned jobs with nobody on them', 'planned'],
      [1, 'planned job past its date, not started', 'planned'], [1, 'corrected job, certificate to make again', 'cert'], [1, 'repeat site overdue a retest', 'retests']], 'a team’s list, this business’s only, one or more said right');
    const m = model(app);
    t.deepEq(m.coming.map(d => [d.d, d.n, d.nobody, d.who.join('+')]), [['2026-12-23', 2, false, 'Eddie+Tom'], ['2026-12-24', 1, true, ''], ['2026-12-28', 1, false, 'Eddie'], ['2027-01-06', 1, false, 'Eddie']], 'the next four days with work');
    t.eq(m.later, 1, '…and the rest counted'); t.includes(area(app), 'Nobody yet', 'a day with nobody says so'); t.includes(area(app), 'Wed 23 Dec', '…its day');
    t.deepEq(m.booked, [], 'a team has no booked list here');

    const s2 = sky(); s2.counts = { cert: 1, redo: 0, open: 1, mi: 1212, mf: 4 }; s2.board.jobs = [job({ u: O.id, w: 'Olive', ti: 4, n: 38 })]; s2.board.people = [{ u: O.id, n: 'Olive' }]; s2.retests = srv.retests;
    const solo = await open(s2, [biz(ONE, 'owner', 1, { def: true })]), k = model(solo, ONE), h = area(solo);
    t.eq(k.team, false, 'on your own'); t.deepEq(k.fig.map(f => f[0] + ' ' + f[1]), ['4 items today', '0 fails today', '1212 items this month', '4 fails this month'], 'your day and your month');
    t.deepEq(k.wait.map(w => w.go), ['cert', 'retests', 'open'], 'waiting: with your own unlocked jobs'); t.excludes(h, 'Who is where', 'no Who is where'); t.excludes(h, 'Coming up', '…nor Coming up');
    t.deepEq(k.booked.map(b => b.id + b.on), ['s42027-01-06', 's32027-01-11'], 'the retests booked, soonest first'); t.includes(h, '1,212', 'thousands read as such');
    t.eq(s2.asked('assigned_list').length, 0, 'and Planned jobs isn’t asked for'); t.includes(html(solo), 'data-action="today-new"', 'New job, not Plan a job');
  });

  await t.group('138c — reading: what, how often, “same”, no signal, no SQL, a bad answer', async () => {
    const srv = sky(); srv.board.jobs = [job({}), job({ id: '<bad>' }), job({ u: 'nobody' }), null, job({ id: 'J2', n: 'x', ti: -4 })];
    const app = await open(srv);
    t.deepEq(srv.asked('today_board').map(r => [r.o, r.have]), [[BIG, '']], 'one read of the board, for the business shown');
    t.eq(srv.asked('today_counts').length, 1, '…and the counts'); t.eq(srv.asked('assigned_list').length, 1, 'Planned jobs'); t.eq(srv.asked('retest_list').length, 1, 'Retests');
    t.deepEq(app.run('_todayOf(todayOrg()).board.jobs.map(j => [j.id, j.n, j.ti])'), [['J1', 10, 10], ['J2', 0, 0]], 'nothing PATGo couldn’t have made; odd numbers are 0');
    t.ok(app.run('ticks').includes(60000), 'the clock: once a minute');

    app.fn('todayTick')(); await tick(5); app.stop();
    t.deepEq(srv.asked('today_board').map(r => r.have), ['', 's1'], 'the next minute says what it holds'); t.eq(srv.asked('today_counts').length, 1, '…and asks for nothing else');
    t.eq(model(app).rows.length, 2, '“same”: what was held stays');
    app.run(`todayNow_ += 5 * 60000`); app.fn('todayTick')(); await tick(8); app.stop();
    t.eq(srv.asked('today_counts').length, 2, 'five minutes on: the counts again');
    app.run("Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })"); const n = srv.rpc.length;
    t.eq(app.fn('todayTick')(), false, 'not on screen: nothing'); t.eq(srv.rpc.length, n, '…asked'); app.run("Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })");
    app.fn('_todayVisible')(); t.eq(srv.rpc.length, n, 'back within the minute: not again'); app.run('todayNow_ += 61000'); app.fn('_todayVisible')(); await tick(5); app.stop(); t.ok(srv.asked('today_board').length === 4, '…later: at once');
    tap(app, 'today-refresh'); await tick(8); app.stop(); t.eq(srv.asked('today_counts').length, 3, 'Refresh reads everything');
    app.run("state.view = 'settings'"); const m = srv.rpc.length; t.eq(app.fn('todayTick')(), false, 'left the page: the clock stops'); t.ok(app.run('ticks').includes('off') && srv.rpc.length === m, '…and nothing more is asked');

    app.run("state.view = 'today'; navigator.onLine = false; render()"); await app.fn('todayRead')(BIG, false);
    t.eq(app.doc.getElementById('today-sub').textContent.indexOf('No signal. This is as read at '), 0, 'no signal: what it holds, and when from'); t.eq(model(app).rows.length, 2, '…still shown');
    app.run('navigator.onLine = true'); await app.fn('todayRead')(BIG, false); t.excludes(app.doc.getElementById('today-sub').textContent, 'No signal', '…and gone once read');
    t.ok(app.run("Object.keys(localStorage).concat(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))).every(k => !/today/i.test(k))"), 'nothing is kept on the device');

    const old = sky(); old.fail.today_board = { code: 'PGRST202', message: 'Could not find the function public.today_board(have, o) in the schema cache' };
    const a = await open(old); t.includes(a.doc.getElementById('today-sub').textContent + html(a), 'supabase/v193-today.sql', 'no V193 SQL: which file'); t.includes(area(a), 'Try again', '…and Try again');
    const part = sky(); part.fail.today_counts = { message: 'boom' }; part.board.jobs = [job({})]; const b = await open(part);
    t.eq(model(b).rows.length, 1, 'the counts failing leaves the board'); t.eq(b.run(`_todayOf('${BIG}').error`), '', '…and no error over it');
    const role = sky(); role.fail.today_board = { message: 'patgo_today_role' }; t.includes(html(await open(role)) + (await open(role)).doc.getElementById('today-sub').textContent, 'Only the Owner, a Team leader or the Office', 'refused: why');
  });

  await t.group('138d — where PATGo opens; the bar; More; only office work', async () => {
    const start = (w, h, list, js) => { const a = dev(w, h, list, sky()); a.run(`state.view = 'sessions'; state.jobsTab = 'phone'; ${js || ''}; render();`); a.stop(); return a; };
    const OFF = [biz(BIG, 'office', 3, { def: true })];
    t.eq(start(1440, 900).state().view, 'today', 'a computer opens on Today'); t.eq(start(1440, 900, [biz(ONE, 'owner', 1, { def: true })]).state().view, 'today', '…a sole trader’s too');
    t.eq(start(1440, 900, [biz(BIG, 'engineer', 3, { def: true })]).state().view, 'sessions', 'an Engineer’s doesn’t');
    t.eq(start(390, 844).state().view, 'sessions', 'an Owner’s phone opens on their own jobs (10A)'); t.eq(start(820, 1180).state().view, 'sessions', '…so does their tablet held up');
    t.eq(start(1440, 900, undefined, "state.newForm.show = true; state.newForm.site = 'Half typed'").state().view, 'sessions', 'never over a New job half typed');
    const off = start(390, 844, OFF);
    t.eq(off.state().view, 'today', 'the Office’s phone opens on Today'); t.eq(off.fn('officeLevel')(), 'phone', '…its own layout');
    t.deepEq(bar(off), ['today', 'jobs', 'planned', 'retests', 'more'], 'its bar: no My testing'); t.ok(off.doc.body.classList.contains('office-bar-on') && !off.doc.body.classList.contains('office-on'), '…and room for it');
    t.excludes(html(off), 'data-action="today-back"', 'no Back: it’s home'); t.eq(off.fn('officeDevice')(), 'phone', 'it’s still a phone');
    tap(off, 'office-go', 'jobs'); await until(() => off.fn('cloudScopeStatus')().ok); off.run('render()');
    t.excludes(html(off), 'data-action="jobs-tab"', 'Jobs: no On this phone'); t.excludes(html(off), 'new-session', '…no New job'); t.includes(html(off), 'data-action="office-filter"', '…the office’s filters'); t.excludes(html(off), 'oj-table', '…as cards');
    t.ok(/id="office-go-jobs"[^>]*aria-current="page"/.test(html(off)), '…its tab lit');
    off.run("state.jobsTab = 'phone'; render()"); t.eq(off.state().jobsTab, 'cloud', 'a Back that lands on the phone tab is put right');
    t.eq(off.fn('officeTakesLook')({}), false, 'a job opens as a sheet');
    const vis = (a, p) => a.fn('settingsPageVisible')(p);
    t.deepEq(['settingsItems', 'settingsScanner', 'settingsLogging', 'settingsUser', 'settingsDisplay', 'cloudBusiness'].map(p => vis(off, p)), [false, false, false, true, true, true], 'Settings: the testing pages aren’t there');
    t.eq(vis(start(390, 844), 'settingsItems'), true, '…they are for an Owner');
    tap(off, 'office-go', 'more'); t.eq(off.state().view, 'officeMore', 'More');
    t.deepEq((html(off).match(/id="office-more-[a-z]+"/g) || []).map(x => x.slice(16, -1)).filter(x => x !== 'rules'), ['certs', 'clients', 'people', 'settings'], '…the rest of the menu'); t.includes(html(off), 'Office at Big Co', '…who and where');
    t.eq((html(off).match(/id="office-count-people"/g) || []).length, 1, 'one badge by that id on the page');

    // finished jobs on the phone don't make a tester; one to finish does
    localJob(off, 'ZZOLD', 'Old'); off.run("state.sessions.find(s => s.id === 'ZZOLD').locked = true"); t.eq(off.fn('officeOnly')(), true, 'an old finished job: still only office work');
    off.run("state.sessions.find(s => s.id === 'ZZOLD').locked = false; state.view = 'sessions'; render()"); t.eq(off.fn('officeLevel')(), '', 'one still to finish: the tester’s phone, to finish it on');
    t.eq(start(390, 844, OFF.concat(biz(ONE, 'owner', 1))).state().view, 'sessions', 'Office who pays for their own PATGo: a tester’s phone');

    // an upright tablet
    const mid = start(820, 1180); t.deepEq(bar(mid), ['today', 'jobs', 'planned', 'retests', 'testing', 'more'], 'a tablet held up: the bar, with My testing');
    t.includes(html(mid), '>My testing</h1>', 'its own jobs'); t.excludes(html(mid), 'id="settings-btn"', '…no cog: More has Settings');
    localJob(mid, 'ZZOPEN', 'Open'); mid.run("state.activeId = 'ZZOPEN'; state.view = 'entry'; render()"); t.excludes(html(mid), 'office-bar', 'never on the testing screen'); t.ok(!mid.doc.body.classList.contains('office-bar-on'), '…nor room for it');
    tap(mid, 'office-go', 'more'); mid.run('window.innerWidth = 1180; window.innerHeight = 820; render()'); t.eq(mid.state().view, 'today', 'More, turned on its side: Today (there’s a menu)');
    t.deepEq(bar(start(820, 1180, [biz(ONE, 'owner', 1, { def: true })])), ['today', 'jobs', 'retests', 'testing', 'more'], 'a sole trader: no Planned');
    const sel = start(820, 1180, [biz(ONE, 'owner', 1, { def: true })]); sel.run("state.jobsTab = 'cloud'"); sel.run('render()'); await until(() => sel.fn('cloudScopeStatus')().ok); sel.run('state.cloudJobs.selecting = true; render()'); t.excludes(html(sel), 'id="office-bar"', 'ticking jobs: their bar, not this one');

    // two businesses
    const two = start(390, 844, [biz(BIG, 'office', 3, { def: true }), biz(TWO, 'office', 4)]);
    t.includes(html(two), 'data-action="office-choose"', 'two businesses: the chooser'); t.excludes(html(off), 'office-choose', '…one: none'); tap(two, 'office-choose'); tap(two, 'office-pick', TWO);
    t.eq(two.state().view, 'today', 'picked on Today: stays there'); t.eq(two.fn('todayOrg')(), TWO, '…showing the other'); t.eq(two.state().cloudJobs.scope, TWO, '…and so is every page');
    two.run("syncActive = () => false; render()"); t.eq(two.state().view, 'sessions', 'signed out: the Jobs screen');
  });

  await t.group('138e — the phone’s button; taps from Today', async () => {
    const srv = sky(); srv.board.jobs = [job({}), job({ id: 'ZZO1', u: O.id, w: 'Olive', at: ago(3) })]; srv.plans = [plan(1, { u: TOMM })];
    const app = dev(390, 844, [biz(BIG, 'owner', 3, { def: true }), biz(ONE, 'owner', 1)], srv);
    app.run(`businessWaiting = () => [{ org: '${BIG}' }, { org: '${ONE}' }]; businessDelDecide = () => []; state.view = 'sessions'; state.jobsTab = 'cloud'; render()`);
    await until(() => { app.fn('cloudJobsLoad')(false); return app.fn('cloudScopeStatus')().ok; }); app.run('render()');
    const h = html(app), at = (id) => h.indexOf(`id="${id}"`);
    t.ok(h.includes('class="cloud-pages"') && at('today-line') > 0 && at('today-line') < at('assign-line') && at('assign-line') < at('retests-line') && at('retests-line') < at('certs-line'), 'Today, Planned jobs, Retests, Certificates');
    t.ok(/id="today-count">2</.test(h), 'its number: what waits for approval'); t.eq(srv.asked('today_board').length, 0, '…and no read for it');
    const eng = dev(390, 844, [biz(BIG, 'engineer', 3, { def: true })]); eng.run("state.view = 'sessions'; state.jobsTab = 'cloud'; render()"); t.excludes(html(eng), 'today-line', 'an Engineer has none'); tap(eng, 'today-open'); t.eq(eng.state().view, 'sessions', '…nor by a stray tap');

    tap(app, 'today-open'); await settle(app); t.eq(app.state().view, 'today', 'open'); t.includes(html(app), 'data-action="today-back"', '…with Back'); t.excludes(html(app), 'office-bar', '…and no bar');
    t.includes(html(app), 'id="today-scope"', 'two businesses: which'); app.fn('todayOrgSet')(ONE); t.eq(app.fn('todayOrg')(), ONE, '…changed'); app.fn('todayOrgSet')(TWO); t.eq(app.fn('todayOrg')(), BIG, 'never one they don’t run'); app.fn('todayOrgSet')(BIG);
    tap(app, 'today-back'); t.deepEq([app.state().view, app.state().jobsTab], ['sessions', 'cloud'], 'Back: the Cloud tab');

    app.fn('todayOpen')(); tap(app, 'today-wait', 'cert'); t.deepEq([app.state().view, app.state().cloudJobs.scope, app.state().cloudJobs.lockf], ['sessions', BIG, 'cert'], 'certificates: that business’s jobs, filtered');
    app.fn('todayOpen')(); app.fn('todayOrgSet')(ONE); tap(app, 'today-wait', 'open'); await until(() => app.fn('cloudScopeStatus')().ok); app.run('render()');
    t.deepEq([app.state().cloudJobs.scope, app.fn('cloudJobsModel')().lockf], ['mine', 'open'], 'your own: Your jobs, filtered'); t.includes(html(app), 'id="cloud-lockf-open"', '…with the filter there to take off');
    tap(app, 'cloud-lockf', 'open'); t.eq(app.fn('cloudJobsModel')().lockf, '', '…taken off'); t.excludes(html(app), 'cloud-lockf-open', '…and gone');
    app.run("state.cloudJobs.lockf = 'open'"); t.eq(app.fn('cloudJobsModel')().lockf, '', 'a business’s filter never carries over to Your jobs');
    app.fn('todayOpen')(); app.fn('todayOrgSet')(BIG); tap(app, 'today-wait', 'retests'); t.deepEq([app.state().view, app.run('_retUI().f'), app.fn('retestsOrg')()], ['retests', 'overdue', BIG], 'retests: the overdue ones');
    app.fn('todayOpen')(); tap(app, 'today-wait', 'planned'); t.deepEq([app.state().view, app.fn('assignOrg')()], ['plannedJobs', BIG], 'planned');
    app.fn('todayOpen')(); tap(app, 'today-wait', 'people'); t.eq(app.state().view, 'cloudBusiness', 'approvals: People');

    app.fn('todayOpen')(); app.fn('todayOrgSet')(BIG); await settle(app);
    let look = null; app.sandbox._cloudLookStart = (row, scope, from) => { look = { row, scope, from }; };
    tap(app, 'today-row', ED + '|J1'); t.deepEq([look.row.user, look.row.id, look.scope, look.from, look.row.mine, look.row.title], [ED, 'J1', BIG, 'today', false, 'Head Office'], 'a teammate’s job: looked at, by its own person and id');
    tap(app, 'today-row', O.id + '|ZZO1'); t.eq(look.row.mine, true, 'your own is yours'); look = null; tap(app, 'today-row', 'nope'); t.eq(look, null, 'a stray tap: nothing');
    tap(app, 'today-row', 'plan|' + plan(1).id); t.eq(app.state().view, 'plannedJobs', 'one not started: Planned jobs');
    app.fn('todayOpen')(); let asked = null; app.sandbox.assignEdit = (id) => { asked = id; }; tap(app, 'today-plan'); await tick(5); t.eq(asked, '', 'Plan a job opens here');
    app.run('navigator.onLine = false'); asked = null; tap(app, 'today-plan'); await tick(2); t.eq(asked, null, '…never with no signal'); app.run('navigator.onLine = true');
    app.sandbox._cloudLookStart = undefined;
  });

  await t.group('138f — painted in place; the lines that must be seen; a certificate with no number', async () => {
    const srv = sky(); srv.board.jobs = [job({})]; const app = await open(srv);
    app.run("render(); planWas = planBannerHTML; planBannerHTML = () => '<p id=\"zz-plan\">Plan</p>'; render()"); t.includes(html(app), 'zz-plan', 'a plan ending is said on Today too (a computer opens here)'); app.run('planBannerHTML = planWas');
    t.excludes(html(app), 'id="wait-banner"', 'approvals are in Waiting, not said twice');
    app.run('todayPaint(); renders = 0; renderWas = render; render = () => { renders++; }');
    t.eq(app.fn('todayPaint')(), false, 'nothing new: nothing touched'); app.run(`_todayOf('${BIG}').board.jobs[0].n = 11; _todayOf('${BIG}').board.jobs[0].ti = 11`); t.eq(app.fn('todayPaint')(), true, 'news: painted'); t.includes(area(app), '11 items', '…it’s there'); t.eq(app.run('renders'), 0, '…without redrawing the screen');
    app.run('render = renderWas'); app.run(`_todayOf('${BIG}').board.jobs[0].n = 12`); app.fn('officeCountsPaint')(); t.includes(area(app), '12 items', 'a list landing (Planned jobs, Retests) paints it');
    app.run(`_todayOf('${BIG}').board.jobs[0].n = 13; state.view = 'settings'`); t.eq(app.fn('todayPaint')(), false, 'another page is left alone, with news waiting'); app.run("state.view = 'today'"); t.eq(app.fn('todayPaint')(), true, '…and it’s painted when Today is back');
    // carry on
    app.run("state.view = 'today'"); localJob(app, 'ZZTODAY', 'Mine'); app.run("state.sessions.find(s => s.id === 'ZZTODAY').date = reminderLocalDay(); state.view = 'today'; render()"); t.includes(html(app), 'id="office-carry"', 'today’s unfinished job here: Carry on');

    const done = app.fn('jobRowCertDone');
    t.deepEq([done({ rep: '2026-12-02T10:00:00.000Z', lk: '2026-12-02T09:00:00.000Z' }), done({ rep: '2026-12-02T08:00:00.000Z', lk: '2026-12-02T09:00:00.000Z' }), done({ rep: '2026-12-02T08:00:00.000Z' }), done({ lk: '2026-12-02T09:00:00.000Z' }), done(null)], [true, false, true, false, false], 'made since it was locked, or not');
    t.eq(app.fn('officeStatus')({ locked: true, rep: '2026-12-02T10:00:00.000Z', lk: '2026-12-02T09:00:00.000Z' }).words, 'Certificate made', 'numbering off: made, not “Needs certificate”');
    tap(app, 'office-go', 'jobs'); await until(() => app.fn('cloudScopeStatus')().ok);
    const r = (o) => ({ id: 'x', user: ED, site: 'S', name: '', date: '2026-12-01', clientId: '', engineer: 'Ed', items: 1, fails: 0, photos: 0, locked: true, certNo: '', redo: false, rep: '', cor: '', lk: '2026-12-02T09:00:00.000Z', comb: '', combAt: '', ...o });
    app.run(`state.cloudJobs.lockf = 'cert'; state.cloudJobs.biz.jobs = ${J([r({ id: 'none' }), r({ id: 'made', rep: '2026-12-02T10:00:00.000Z' }), r({ id: 'again', rep: '2026-12-02T10:00:00.000Z', redo: true })])}`);
    t.deepEq(Array.from(app.fn('cloudJobsModel')().byId.values()).map(x => x.id), ['none', 'again'], 'the Needs certificate filter agrees');

    // what waits for a quiet moment goes by Today too
    t.eq(app.run("HOME_VIEWS.join()"), 'sessions,today', 'the two screens PATGo opens on');
    for (const [f, fn] of [['boot.js', 'updateSafeMoment'], ['business.js', '_bizJobsRepaint'], ['business.js', '_bizDepTellSoon'], ['plan.js', '_planCanPrompt'], ['plan.js', '_planRepaint']]) {
      const s = read(f), i = s.indexOf(`function ${fn}(`); t.ok(i > 0 && s.slice(i, i + 420).includes('HOME_VIEWS.indexOf(state.view)'), `${fn}: Today as well as Jobs`);
    }
    t.includes(read('session.js'), "if (HOME_VIEWS.indexOf(v) !== -1 && typeof _bizDepTellSoon", 'arriving on Today tells of a business left');
  });

  await t.group('138g — release V193: one new script, one SQL file; What’s new; About; without today.js', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V193V193', 'APP_VERSION, and What’s new rolled (a feature release)');
    const sw = read('sw.js'), idx = read('index.html'), at = (f) => idx.indexOf(`src="${f}"`), help = read('render-help.js');
    t.includes(sw, "const CACHE_VERSION = 'pat-v193';", 'cache key pat-v193'); t.includes(sw, "  './today.js',", 'today.js precached'); t.ok(at('today.js') > at('office.js') && at('today.js') < at('dispatch.js'), 'loaded after office.js, before dispatch.js');
    const core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>See what’s going on today.</strong>', '…this one'); t.includes(copy, 'The testing screen hasn’t changed.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map(x => x.slice(11, 15))), J(['V193', 'V192', 'V191']), 'About: three versions'); t.includes(help, 'A Today page for whoever runs a business.', 'About: V193’s line'); t.includes(help, 'The Retests list works from your phone.', '…and V191’s');

    const file = read('supabase/v193-today.sql'), a = file.indexOf('-- ================================================================ V193'), end = '-- ================================================================ end V193', block = file.slice(a, file.indexOf(end) + end.length);
    t.ok(block.length > 6000 && read('supabase/schema.sql').trimEnd().endsWith(block), 'a new project gets the SQL byte for byte, as schema.sql’s last section');
    t.ok(!/create (temp |temporary )?table|\b(insert into|update|delete from) public\./i.test(file.replace(/--.*$/gm, '')), 'it makes no table (no RLS question) and changes nothing'); t.eq((file.match(/^(select|union all\nselect) 'T\d'/gm) || []).length, 5, 'five checks');
    t.eq((block.match(/perform public\._today_gate\(o\);/g) || []).length, 2, 'both ask who it is');

    const app = dev(1440, 900); app.run("for (const k of ['renderToday','todayMay','todayPaint','todayLineHTML','todayOpen','todayBack','todayRefresh','todayWait','todayRow','todaySite','todayPlan','todayNew','todayOrgSet']) globalThis[k] = undefined; state.view = 'sessions'; state.jobsTab = 'phone'; render()");
    t.deepEq([app.state().view, app.state().jobsTab], ['sessions', 'cloud'], 'without today.js a computer opens on Jobs, as V192'); t.excludes(html(app), 'office-go-today', '…no line for it');
    t.eq(app.run("(() => { try { for (const k of ['open','back','refresh','wait','row','site','plan','new']) ACTIONS['today-' + k]('x'); state.view = 'today'; render(); return state.view; } catch (e) { return String(e); } })()"), 'sessions', '…a stray tap or view does no harm');
  });
}
