/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   150 — V203: a business's testers (testers.js, supabase/v203-testers.sql; R109).
     150a  a job and its tester: the one the person has, else their own; the copy it keeps; locking; the pickers.
     150b  "I have this one": signal or not; somebody quicker; gone; another business's plan.
     150c  calibration due: who is told; not twice; asked once as a job starts, never in the way.
     150d  the page: who sees what; safe text; the lines to it.
     150e  adding, changing, taking off; somebody else first; the Owner's ticks.
     150f  the serial number: the person's own too; blank leaves everything as V202; both certificates; sync.
     150g  reading, leaving, junk, no SQL; without testers.js, and without business.js; History's words.
     150h  the SQL, and release V203.
   ⚠ CANNOT PROVE: how it looks, or what the SQL does. Real Chrome, and a real Postgres 16 (51 checks each
   way, 24 broken copies), did. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp, withInstrument, withSession, confirmSheet } = require('../fixture');
const { tap, until, html, O, ED, TOM, BIG, ONE } = require('./103-v164.js').kit;
const { biz, TEAM, SOLO, world, dev, el } = require('./139-v194.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const tid = (n) => `b0000000-0000-4000-8000-00000000000${n}`;
const iso = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const T = (n, x) => Object.assign({ o: BIG, id: tid(n), mk: 'Seaward', md: 'Apollo ' + n, sn: 'SN' + n, cd: '2026-02-02', cc: 'CAL-' + n, du: iso(200), r: 1, b: 'Tina', a: '2026-12-20T09:00:00.123456+00:00' }, x);
const HA = (h) => new Date(Date.now() - h * 3600000).toISOString().replace('Z', '456+00:00');
const ENG = [biz(BIG, 'engineer', 3, { def: true })], OFF = [biz(BIG, 'office', 3, { def: true })];
const PEOPLE = [{ u: ED, n: 'Ed <b>' }, { u: O.id, n: 'Olive' }];

// A small copy of the V203 functions' rules: the rules themselves are the SQL's.
async function phone(rows, o) {
  const c = o || {}, list = c.list || TEAM, db = { rows: rows.slice(), found: c.found || [], stamp: 1, refuse: '' };
  const err = (m) => { throw Object.assign(new Error(m), { say: m }); };
  const ans = Object.assign({
    business_testers: (b) => b.have === 's' + db.stamp ? { same: true } : { stamp: 's' + db.stamp, rows: db.rows },
    tester_hold: (b) => { const r = db.rows.find((x) => x.id === b.entry); db.stamp++; if (db.quick) return { changed: true, row: Object.assign({}, r, { h: TOM, hn: 'Tom' }) }; const w = b.who ? { h: b.who, hn: 'X', ha: HA(0) } : { h: undefined, hn: undefined, ha: HA(0) }; Object.assign(r, w); return { changed: false, row: r }; },
    testers_setup: () => ({ people: PEOPLE, found: db.found }),
    tester_save: (b) => { db.stamp++; if (db.other) return { changed: true, row: T(1, { b: 'Tina', md: 'Hers' }) }; const row = Object.assign({}, db.rows.find((x) => x.id === b.entry) || { o: BIG, id: b.entry, r: 0 }, b.d); row.r++; if ('h' in b.d) { row.h = b.d.h || undefined; row.hn = 'Ed'; } db.rows = db.rows.filter((x) => x.id !== b.entry).concat(row); return { changed: false, row }; },
    tester_remove: (b) => { db.rows = db.rows.filter((x) => x.id !== b.entry); db.stamp++; return true; },
    testers_share: (b) => ({ added: b.list.length }) }, c.answers);
  const srv = world([], list, ans), app = await dev(c.w || 390, c.h || 844, list, srv);
  app.db = db; app.said = []; app.sandbox.showToast = (w) => { app.said.push(w); };
  await app.run('testersRefresh()');
  return app;
}
const asked = (app, fn) => app.srv.asked.filter((x) => x.fn === fn).map((x) => x.b);
const page = async (app) => { app.run(`testersOpen(${J(BIG)})`); await until(() => app.run('!_testersBusy')); await tick(4); return html(app); };
const job = (app, x) => { app.run("state.jobsTab = 'phone'; state.view = 'sessions'"); return withSession(app, x); };
const kept = (app) => JSON.parse(app.run("localStorage.getItem('pat:testers')") || 'null');
const set = (app, v) => { for (const k of Object.keys(v)) el(app, 'tester-' + k).value = v[k]; };
const noSql = (fn) => ({ code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache` });

module.exports = async function run() {
  await t.group('150a — a job and its tester', async () => {
    const app = await phone([T(1, { h: ED, hn: 'Ed', ha: HA(2) }), T(2)]); withInstrument(app, { make: 'My own', calDue: iso(90) });
    const own = app.run('state.activeInstrumentId'), a = job(app); t.eq(a.instrumentId, own, 'none of the business’s to hand: my own, as V202'); t.eq('instrumentSnapshot' in a, false, '…with no copy');
    app.db.rows = [T(1, { h: O.id, ha: HA(9) }), T(2, { h: O.id, ha: HA(1) }), T(3, { h: ED, hn: 'Ed', ha: HA(0) })]; app.db.stamp++; await app.run('testersRefresh()');
    const b = job(app, { site: 'Two' }); t.eq(b.instrumentId, tid(2), 'I have two: the one I took last'); t.deepEq(b.instrumentSnapshot, { make: 'Seaward', model: 'Apollo 2', calDate: '2026-02-02', calCertNo: 'CAL-2', calDue: iso(200), serial: 'SN2' }, '…and the job keeps a copy');
    const of = (s) => app.fn('instrumentForSession')(s); t.eq(of(b).calCertNo, 'CAL-2', 'what it prints');
    app.db.rows = app.db.rows.map((r) => r.id === tid(2) ? T(2, { h: O.id, ha: HA(1), cc: 'NEW' }) : r); app.db.stamp++; await app.run('testersRefresh()'); t.eq(of(b).calCertNo, 'NEW', 'calibrated since, job still open: the new details');
    app.fn('testerFreeze')(b, '2026-12-24T10:00:00.000Z'); b.locked = true; t.deepEq([b.tester.calCertNo, b.tester.serial], ['NEW', 'SN2'], 'locked: its own copy');
    app.db.rows = app.db.rows.map((r) => r.id === tid(2) ? T(2, { h: O.id, ha: HA(1), cc: 'NEWER' }) : r); app.db.stamp++; await app.run('testersRefresh()'); t.eq(of(b).calCertNo, 'NEW', '…which nothing changes');
    const c = job(app, { site: 'Three' }); app.db.rows = []; app.db.stamp++; await app.run('testersRefresh()'); t.eq(of(c).model, 'Apollo 2', 'taken off the list: an open job still knows it'); app.fn('testerFreeze')(c); t.eq(c.tester.model, 'Apollo 2', '…and so does locking it');
    t.eq(of({ instrumentId: '' }).make, 'My own', 'no tester named, none held: my own');
    const p = await phone([T(1, { h: ED, hn: 'Ed' }), T(2, { h: O.id, ha: HA(1), s: 'covered' }), T(3)]); p.run(`state.instruments = [makeInstrument({ id: 'covered', make: 'Same one' }), makeInstrument({ id: 'mine', make: 'Mine <i>' })]; state.activeInstrumentId = 'mine'`);
    const s = job(p), opts = () => p.fn('instrumentOptionsHTML')(s, s.instrumentId, 'Now'); t.deepEq((opts().match(/value="[^"]*"/g) || []).map((x) => x.slice(7, -1)), ['', tid(2), tid(1), tid(3), 'mine'], 'the pickers: mine first, the business’s, then my own; the one it has a copy of only once');
    t.includes(opts(), `value="${tid(2)}" selected>Seaward Apollo 2 (SN2), with you`, 'the job’s is picked'); t.includes(opts(), 'Mine &lt;i&gt;', 'names are text'); t.includes(opts(), '<optgroup label="Big Co">', 'whose they are');
    p.run('startEditSession ? startEditSession() : 0; render()'); t.includes(html(p), 'id="ef-instrument"', 'Job settings has it'); t.excludes(html(p), '(removed)', '…not as a tester that’s gone'); p.run(`state.editForm.instrumentId = ${J(tid(3))}; saveSessionEdits()`); t.deepEq([s.instrumentId, s.instrumentSnapshot.model], [tid(3), 'Apollo 3'], 'another chosen: its copy goes with it');
    p.run('startEditSession(); render()'); p.run("state.editForm.instrumentId = 'mine'; saveSessionEdits()"); t.eq('instrumentSnapshot' in s, false, '…my own: no copy');
    t.eq(p.fn('testerForJob')(Object.assign({}, s, { [p.run('DEMO_SESSION_FLAG')]: true })), null, 'the example job: never the business’s');
    for (const n of ['src', 'sess']) t.ok(read('session.js').includes(`JSON.parse(JSON.stringify(${n}.instrumentSnapshot));\n  }\n  if (typeof testerSnap === 'function') testerSnap(job);`), 'a job made from a job keeps the copy: ' + n);
    t.includes(read('assign.js'), "if (typeof testerStamp === 'function') testerStamp(s);", 'and a planned job started');
  });

  await t.group('150b — “I have this one”', async () => {
    const app = await phone([T(1, { h: ED, hn: 'Ed', ha: HA(5) }), T(2)], { list: ENG }); let h = await page(app);
    t.includes(h, 'Ed has it, since', 'who has it'); t.includes(h, 'Nobody has it', '…or nobody'); tap(app, 'tester-take', tid(1)); t.includes(html(app), 'You have it', 'at once, before the cloud answers'); await until(() => !kept(app).q.length); await tick(2);
    t.deepEq(asked(app, 'tester_hold').map((b) => [b.o, b.entry, b.who, b.ago < 5]), [[BIG, tid(1), O.id, true]], 'one call, for me'); t.eq(kept(app).rows[0].h, O.id, '…kept'); t.eq(app.fn('testerHeld')(BIG).id, tid(1), 'new jobs name it');
    tap(app, 'tester-drop', tid(1)); await until(() => !kept(app).q.length); t.eq(asked(app, 'tester_hold')[1].who, null, 'put down'); t.eq(app.fn('testerHeld')(BIG), null, '…new jobs use my own');
    app.run('navigator.onLine = false'); tap(app, 'tester-take', tid(2)); await tick(2); t.eq(asked(app, 'tester_hold').length, 2, 'no signal: nothing sent'); t.eq(app.said.pop(), 'Saved. It’s sent when there’s a signal.', '…said'); t.includes(html(app), 'waiting for a signal', '…and shown'); t.eq(app.fn('testerHeld')(BIG).id, tid(2), 'it counts already');
    t.eq(app.fn('testersOwed')(), true, 'owed'); app.run(`(() => { const v = JSON.parse(localStorage.getItem('pat:testers')); v.q[0].at -= 3600000; localStorage.setItem('pat:testers', JSON.stringify(v)); navigator.onLine = true; })()`);
    app.db.quick = true; await app.run(`_bizClient().then(c => testersSend(c, ${J(O.id)}))`); const b = asked(app, 'tester_hold').pop(); t.ok(b.ago >= 3599 && b.ago < 3700, 'sent with how long ago it was said, never the phone’s clock'); t.eq(app.said.pop(), 'Tom has Seaward Apollo 2 now.', 'somebody took it since: said'); t.eq(app.fn('testerHeld')(BIG), null, '…and it isn’t mine'); t.eq(kept(app).q.length, 0, '…not asked again');
    t.includes(read('business.js'), "(typeof testersOwed === 'function' && testersOwed()) ? testersSend(c, uid)", 'goes with the next sync that has a signal');
    const say = async (m) => { const p = await phone([T(1), T(2)], { list: ENG }); await page(p); p.run(`_bizClient = () => Promise.resolve({ rpc: (n) => Promise.resolve({ error: ${m} }) })`); tap(p, 'tester-take', tid(1)); await tick(6); return p; };
    const gone = await say("{ message: 'patgo_tester_gone' }"); t.deepEq([kept(gone).q.length, kept(gone).rows.length], [0, 1], 'taken off the list meanwhile: gone from here too'); const plan = await say("{ message: 'patgo_tester_plan' }"); t.eq(kept(plan).q.length, 1, 'a plan that has ended: it waits');
    const old = await say(J(noSql('tester_hold'))); t.eq(kept(old).q.length, 1, 'no V203 SQL: it waits'); t.includes(old.said.join(), 'the V203 database update', '…and says why');
    const off = await phone([T(1)], { list: OFF }); t.excludes(await page(off), 'tester-take', 'the Office doesn’t test: no button'); await off.run(`testersHave(${J(tid(1))}, true)`); t.eq(asked(off, 'tester_hold').length, 0, '…nor a stray tap');
  });

  await t.group('150c — calibration due', async () => {
    const rows = () => [T(1, { h: ED, hn: 'Ed', du: iso(10) }), T(2, { du: iso(-3) }), T(3, { h: O.id, ha: HA(1), du: iso(5) }), T(4, { du: iso(200) })], flagged = (app) => app.run('testersFlagged().map(f => f.inst.model + "|" + f.name).join()');
    const boss = await phone(rows()); t.eq(flagged(boss), 'Apollo 1|Seaward Apollo 1 (Ed has it),Apollo 2|Seaward Apollo 2,Apollo 3|Seaward Apollo 3', 'whoever runs the business: every one, and who has it'); t.eq(boss.fn('testersDue')(BIG), 3, '…counted');
    boss.run("state.jobsTab = 'phone'; state.view = 'sessions'; render()"); t.includes(html(boss), 'Seaward Apollo 2 calibration overdue (3 days ago) (+2 more)', 'one banner, the worst'); t.includes(html(boss), `data-action="testers-open" data-arg="${BIG}">Look`, '…to the list');
    const eng = await phone(rows(), { list: ENG }); t.eq(flagged(eng), 'Apollo 3|Seaward Apollo 3', 'an engineer: only the one they have'); t.eq(eng.fn('testersDue')(BIG), 0, '…and no count');
    eng.run(`state.instruments = [makeInstrument({ id: 'x', make: 'Old copy', calDue: ${J(iso(-9))} })]; state.activeInstrumentId = 'x'`); t.eq(eng.fn('worstCalibrationStatus')().name, 'Old copy', 'their own is still watched'); eng.db.rows[3].s = 'x'; eng.db.stamp++; await eng.run('testersRefresh()'); t.eq(eng.fn('worstCalibrationStatus')().name, 'Seaward Apollo 3', '…unless the business has taken a copy of it');
    const pc = await phone(rows(), { w: 1440, h: 900 }); t.ok(pc.run(`todayModel(${J(BIG)}).wait.some(w => w.n === 3 && w.words === 'testers due calibration' && w.go === 'testers')`), 'on Today'); pc.run("todayOrgSet(''); todayWait('testers')"); t.eq(pc.state().view, 'businessTesters', '…which opens the list');
    // 7A
    const late = await phone([T(1, { h: O.id, ha: HA(1), du: iso(-3) })], { list: ENG }), asks = [], n = () => late.run('state.sessions.length'); late.sandbox.openConfirmSheet = (o) => { asks.push(o); };
    const go = () => { late.run("state.jobsTab = 'phone'; state.view = 'sessions'; state.newForm.clientId = 'Acme'; state.newForm.site = 'S' + state.sessions.length; createSession()"); }, was = n(); go();
    t.eq(n(), was, 'past its date: asked before the job is made'); t.deepEq([asks[0].title, asks[0].confirmLabel, asks[0].danger], ['Tester out of calibration', 'Start anyway', false], '…in words'); t.includes(asks[0].message, 'Seaward Apollo 1 (SN1) was due calibration on', '…naming it'); asks[0].onConfirm(); t.deepEq([asks.length, n()], [1, was + 1], 'Start anyway: once, and it starts');
    late.db.rows[0].du = iso(3); late.db.stamp++; await late.run('testersRefresh()'); go(); t.deepEq([asks.length, n()], [1, was + 2], 'only due soon: not asked');
    const solo = await phone([], { list: SOLO }); withInstrument(solo, { calDue: iso(-3) }); t.eq(solo.fn('testerStartGap')(''), null, 'no shared list: as before, only the banner');
    const mine = await phone([T(1)]); withInstrument(mine, { make: 'Mine', calDue: iso(-3) }); t.includes(mine.fn('testerStartGap')(BIG).message, 'Mine was due', 'my own on the business’s job: asked too');
    t.includes(read('assign.js'), 'onConfirm: () => assignStart(id, first, true)', 'and a planned job, the same'); t.includes(read('session.js'), 'onConfirm: () => createSession(without, other, true)', 'what was answered before isn’t asked again');
  });

  await t.group('150d — the page, and the way to it', async () => {
    const rows = [T(1, { md: '<b>x', hn: '<i>Ed', h: ED, ha: HA(30) }), T(2, { sn: undefined, du: undefined, h: O.id, ha: HA(1) })], app = await phone(rows), h = await page(app);
    t.includes(h, '&lt;b&gt;x', 'names are text'); t.includes(h, '&lt;i&gt;Ed has it', '…and people'); t.includes(h, 'Serial number SN1', 'its serial number'); t.eq((h.match(/Serial number/g) || []).length, 1, '…only when it has one'); t.includes(h, 'No calibration date', 'no date: said');
    t.ok(h.indexOf('id="tester-' + tid(2)) < h.indexOf('id="tester-' + tid(1)), 'the one I have comes first'); t.includes(h, 'id="tester-add"', 'the Owner can add'); t.includes(h, 'data-action="tester-edit"', '…and change');
    const eng = await phone(rows, { list: ENG }), e = await page(eng); t.excludes(e, 'tester-add', 'an engineer: no Add'); t.excludes(e, 'tester-edit', '…no changing'); t.includes(e, 'tester-take', '…but “I have this one”'); t.eq(asked(eng, 'testers_setup').length, 0, '…and nobody else’s testers are asked for'); eng.run(`testerEdit(${J(tid(1))})`); t.eq(eng.run('!!_testerForm'), false, '…nor by a stray tap');
    const biznone = await phone([]); t.includes(await page(biznone), 'Keep one list of the testers Big Co owns', 'empty: what it’s for'); const engnone = await phone([], { list: ENG }); t.eq(engnone.fn('testersBizHTML')(engnone.fn('businessList')()[0], 0), '', 'an engineer with no list: no line'); t.eq(engnone.fn('testersNoteHTML')(), '', '…no note');
    t.includes(app.fn('testersBizHTML')(app.fn('businessList')()[0], 0), '2 testers on the shared list', 'Settings → Business'); t.includes(app.fn('testersNoteHTML')(), 'New jobs for Big Co use <strong>Seaward Apollo 2', 'Engineer & Tester: which one I have'); t.includes((await phone([T(1)])).fn('testersNoteHTML')(), 'Until then they use yours', '…or that I have none');
    const solo = await phone([], { list: SOLO }); t.eq(solo.fn('testersBusinesses')().length, 0, 'a sole trader: none of it');
    app.run("state.view = 'settingsUser'; render()"); t.includes(html(app), 'id="testers-note"', 'drawn there'); tap(app, 'testers-open', BIG); t.eq(app.state().view, 'businessTesters', '…opens it'); app.fn('testersBack')(); t.eq(app.state().view, 'settingsUser', 'and Back goes back');
    app.run("testersOpen('nonsense')"); t.eq(app.state().view, 'settingsUser', 'a bad id opens nothing');
  });

  await t.group('150e — changing the list', async () => {
    const app = await phone([T(1, { h: O.id, hn: 'Olive', ha: HA(3) })], { found: [{ u: ED, n: 'Ed', id: 'e1', use: true, mk: 'Kew', md: '<b>', sn: 'K1', du: iso(9) }, { u: ED, n: 'Ed', id: 'e2', use: false, mk: 'Old', md: '' }, null] }); await page(app); app.run('_bizCall = ((was) => (n, a, s) => was(n, a, s))(_bizCall)');
    tap(app, 'tester-edit', tid(1)); t.deepEq(['mk', 'md', 'sn', 'cd', 'cc', 'du'].map((k) => (new RegExp(`id="tester-${k}" value="([^"]*)"`).exec(app.doc.body.children.map((c) => c.innerHTML).join('')) || [])[1]), ['Seaward', 'Apollo 1', 'SN1', '2026-02-02', 'CAL-1', iso(200)], 'its details, filled in');
    set(app, { mk: 'Seaward', md: 'Apollo 1', sn: '', cd: '2026-12-01', cc: 'C2', du: '2027-12-01', h: O.id }); await app.run('testerSaveGo(_testerForm)'); const s = asked(app, 'tester_save')[0];
    t.deepEq([s.o, s.entry, s.was, s.d], [BIG, tid(1), 1, { mk: 'Seaward', md: 'Apollo 1', sn: '', cd: '2026-12-01', cc: 'C2', du: '2027-12-01' }], 'the whole set, the change it began from, and not who has it: that wasn’t touched'); t.eq(kept(app).rows[0].cc, 'C2', '…kept from the answer'); t.eq(kept(app).stamp, '', '…the stamp with it'); t.eq(app.run('!!_testerForm'), false, 'closed');
    tap(app, 'tester-edit', tid(1)); set(app, { mk: 'Seaward', md: 'Apollo 1', sn: '', cd: '', cc: '', du: '', h: ED }); await app.run('testerSaveGo(_testerForm)'); t.eq(asked(app, 'tester_save')[1].d.h, ED, 'handed to Ed');
    tap(app, 'tester-add'); set(app, { mk: ' ', md: '', sn: 'x', cd: '', cc: '', du: '', h: '' }); await app.run('testerSaveGo(_testerForm)'); t.eq(asked(app, 'tester_save').length, 2, 'no name: not sent'); t.eq(el(app, 'tester-error').textContent, 'Add a manufacturer or model first.', '…said');
    set(app, { mk: 'New', cd: '2026-12-01', du: '2026-01-01' }); await app.run('testerSaveGo(_testerForm)'); t.eq(asked(app, 'tester_save').length, 2, 'due before it was done: not sent'); set(app, { du: '' }); await app.run('testerSaveGo(_testerForm)'); const n = asked(app, 'tester_save')[2]; t.eq(n.was, null, 'a new one'); t.ok(app.fn('businessValidId')(n.entry), '…with an id of its own');
    app.db.other = true; tap(app, 'tester-edit', tid(1)); set(app, { mk: 'Mine', md: '', h: ED }); await app.run('testerSaveGo(_testerForm)'); t.includes(app.said.pop(), 'Tina changed this tester just before you', 'somebody else first: said'); t.ok(kept(app).rows.some((r) => r.md === 'Hers'), '…and theirs is shown'); app.db.other = false;
    tap(app, 'tester-edit', tid(1)); app.run(`testerRemove(_testerForm, testersOf(${J(BIG)}).find(r => r.id === ${J(tid(1))}))`); t.eq(asked(app, 'tester_remove').length, 0, 'taking one off is asked first'); confirmSheet(app); await tick(6); t.eq(asked(app, 'tester_remove').length, 1, '…then goes'); t.ok(!kept(app).rows.some((r) => r.id === tid(1)), '…from here too');
    app.run('_testerForm = null; render()'); t.includes(html(app), 'saved 2 testers of their own', '8A: the ones people had saved'); tap(app, 'testers-share'); const b = app.doc.body.children.map((c) => c.innerHTML).join(''); t.includes(b, 'Kew &lt;b&gt;', 'as text'); t.excludes(b, 'checked', '…nothing ticked to start');
    await app.run('testersShareGo(_testerForm, _testersSetup.found)'); t.eq(asked(app, 'testers_share').length, 0, 'none ticked: not sent'); el(app, 'tester-tick-1').checked = true; await app.run('testersShareGo(_testerForm, _testersSetup.found)'); t.deepEq(asked(app, 'testers_share')[0], { o: BIG, list: [{ u: ED, id: 'e2' }] }, 'only the one ticked'); 
    const tl = await phone([T(1)], { list: [biz(BIG, 'team_leader', 3, { def: true })], found: [{ u: ED, n: 'Ed', id: 'e1', mk: 'K' }] }); await page(tl); tl.fn('testersShare')(); t.eq(tl.run('!!_testerForm'), false, 'choosing them is the Owner’s');
    t.deepEq(['gone', 'same', 'full', 'who', 'role', 'plan', 'bad'].map((k) => !!app.fn('testersErrorWords')('patgo_tester_' + k)), [true, true, true, true, true, true, true], 'every refusal has words'); t.eq(app.fn('testersErrorWords')('patgo_place_role'), '', '…and only ours');
  });

  await t.group('150f — the serial number', async () => {
    const app = freshApp(), mk = app.fn('makeInstrument'); t.eq('serial' in mk({ make: 'A' }), false, 'blank: no key, so an older record is as it was'); t.eq(mk({ make: 'A', serial: ' S1 ' }).serial, 'S1', 'kept, tidied'); t.eq('serial' in app.fn('instrumentSnapshotOf')({ make: 'A' }), false, 'a job’s copy: the same');
    const inst = withInstrument(app, { make: 'Meg' }); app.fn('openInstrumentEditor')(inst.id); t.includes(html(app), 'id="inst-serial"', 'a box on my own tester'); const put = (v) => { el(app, 'inst-make').value = 'Meg'; el(app, 'inst-model').value = 'P'; el(app, 'inst-serial').value = v; app.fn('saveInstrumentFromEditor')(); };
    put(' Z<9 '); t.eq(app.run('state.instruments[0].serial'), 'Z<9', 'saved'); t.includes(html(app), 'Serial number Z&lt;9', '…shown, as text'); const doc = (x) => app.fn('_syncRecordDoc')('instrument', Object.assign({ id: 'i', make: 'A', model: '' }, x)); t.eq(doc({ serial: 'S1 ' }).serial, 'S1', '…synced'); t.eq('serial' in doc({ serial: ' ' }), false, '…blank sends nothing new');
    const raw = JSON.parse(app.run("localStorage.getItem('pat:instruments')")); t.eq(raw[0].serial, 'Z<9', '…stored'); app.fn('loadInstruments')(); t.eq(app.run('state.instruments[0].serial'), 'Z<9', '…and read back');
    app.fn('openInstrumentEditor')(inst.id); put(''); t.eq('serial' in app.run('state.instruments[0]'), false, 'emptied: gone');
    app.run("state.instruments[0].serial = 'OLD'; state.testerMake = 'Another'; adoptMirrorIntoInstruments()"); t.eq('serial' in app.run('state.instruments[0]'), false, 'another tester typed over it: not that one’s number');
    const sync = read('sync.js'); t.includes(sync, "sn ? { serial: sn } : {}", 'synced, absent when blank'); t.includes(sync, "['model', 'Model'], ['serial', 'Serial number']", 'named when two phones differ');
    t.includes(read('report.js'), "if (reportInstrument.serial) detailPairs.push(['Tester serial no.', reportInstrument.serial]);", 'on the certificate, only when filled in');
    const m = (x) => app.fn('combineMerge')([{ u: 'u', id: 'j', who: 'Ed', doc: { date: '2026-12-01', items: [{ id: 'a', assetNo: '1', result: 'pass' }], tester: Object.assign({ make: 'Kew', model: '7' }, x) } }], { id: 'c' }).combo.groups[0]; t.eq(app.fn('_combineTester')(m({ serial: 'S7' })), 'Kew 7\nSerial S7', 'on a combined one'); t.eq(app.fn('_combineTester')(m({})), 'Kew 7', '…as before without'); t.eq('serial' in m({}).tester, false, '…to the byte');
    t.eq(app.fn('instrumentLongName')({ make: 'A', serial: 'B' }), 'A (B)', 'two the same can be told apart');
  });

  await t.group('150g — reading, leaving, junk; without its script; History', async () => {
    const app = await phone([T(1), T(2, { id: 'bad' }), null, T(3, { mk: '', md: '' }), T(4, { du: 'soon', h: 'nobody', sn: 9 })]); t.deepEq(kept(app).rows.map((r) => [r.id, r.du, r.h, r.sn]), [[tid(1), iso(200), '', 'SN1'], [tid(4), '', '', '']], 'what isn’t a tester is dropped, and what isn’t a date');
    const n = asked(app, 'business_testers').length; await app.run('testersRefresh()'); t.eq(asked(app, 'business_testers')[n].have, 's1', 'it says what it holds'); t.eq(kept(app).rows.length, 2, '…the same: kept');
    app.run(`(() => { const v = JSON.parse(localStorage.getItem('pat:testers')); v.u = 'someone'; localStorage.setItem('pat:testers', JSON.stringify(v)); })()`); t.eq(app.fn('testersOn')(BIG), false, 'another account’s: never shown'); t.excludes(app.run('JSON.stringify(buildBackup ? buildBackup() : {})'), 'pat:testers', 'never in a backup');
    const left = await phone([T(1, { h: O.id, ha: HA(1) })]); const j = job(left); left.run("businessList = ((was) => () => was().slice(0, 0))(businessList); testersKeep()"); t.eq(kept(left).rows.length, 0, 'left the business: its testers go'); t.eq(kept(left).stamp, '', '…and the stamp, or coming back would be “the same”'); t.eq(left.fn('instrumentForSession')(j).model, 'Apollo 1', '…the job still knows its own');
    const junk = await phone([T(1)]); for (const v of ['[1]', '{"u":5,"rows":"x","q":[{}]}', 'no']) { junk.run(`localStorage.setItem('pat:testers', ${J(v)})`); t.eq(junk.run('testersLoad().rows.length + testersLoad().q.length'), 0, 'junk stored: nothing, quietly'); }
    const old = await phone([T(1)]); old.run(`_bizClient = () => Promise.resolve({ rpc: () => Promise.resolve({ error: ${J(noSql('business_testers'))} }) })`); await old.run('testersRefresh()'); t.eq(kept(old).rows.length, 1, 'a failed read changes nothing'); await page(old); t.includes(html(old), 'the V203 database update', 'no V203 SQL: the page says so');
    for (const [what, re] of [['testers.js', '^(_?testers?[A-Z]|renderBusinessTesters$|newTesterId$)(?!Freeze)'], ['business.js', '^(_?business[A-Z]|_biz[A-Z])']]) {
      const no = await phone([T(1, { h: O.id, ha: HA(1) })]); withInstrument(no, { make: 'Mine' }); no.run(`for (const k of Object.keys(globalThis)) if (new RegExp(${J(re)}).test(k) && !/^testerFreeze/.test(k)) globalThis[k] = undefined`);
      t.eq(no.run("(() => { try { state.view = 'sessions'; state.jobsTab = 'phone'; Object.assign(state.newForm, { clientId: 'A', site: 'B' }); createSession(true, true); const s = activeSession(); testerFreeze(s); for (const v of ['overview', 'settingsUser', 'sessions', 'settings']) { state.view = v; render(); } return s.tester.make; } catch (e) { return String(e.stack).slice(0, 300); } })()"), 'Mine', `without ${what}: a job starts, locks and draws, with my own tester`);
      if (what === 'testers.js') t.eq(no.run("(() => { try { for (const k of ['testers-open','tester-take','tester-drop','tester-edit','tester-add','testers-share']) ACTIONS[k]('x'); return 'quiet'; } catch (e) { return String(e); } })()"), 'quiet', '…and every button is quiet');
    }
    const say = (k, d, b) => app.run(`(() => { const q = historyWords(_historyClean([${J({ n: 1, at: HA(1), b: b || O.id, w: 'Zed', r: 'owner', g: 'setup', k, d })}])[0]); return [q.say, q.on].concat(q.lines).join(' | '); })()`), W = { w: 'Kew 7', sn: 'S1' };
    t.eq(say('tester_new', Object.assign({ y: 'Ed' }, W)), 'added a tester | Kew 7 (S1) | Ed has it.', 'History: added'); t.eq(say('tester_gone', W), 'took a tester off the list | Kew 7 (S1)', 'taken off'); t.eq(say('tester', Object.assign({ ch: [{ f: 'calDue', x: '2026-12-01', y: '2027-12-01' }, { f: 'serial', x: '', y: 'S1' }] }, W)), 'changed a tester | Kew 7 (S1) | Calibration due: 01/12/2026 → 01/12/2027 | Serial number: (blank) → ‘S1’', 'changed');
    t.eq(say('tester_held', Object.assign({ u: ED, y: 'Ed', x: 'Tom' }, W), ED), 'took a tester | Kew 7 (S1) | Tom had it before.', 'taken'); t.eq(say('tester_held', Object.assign({ u: ED, y: 'Ed' }, W)), 'gave Ed a tester | Kew 7 (S1)', 'handed out'); t.eq(say('tester_held', Object.assign({ x: 'Ed' }, W)), 'marked a tester as with nobody | Kew 7 (S1) | Ed had it before.', 'put down');
  });

  await t.group('150h — the SQL, and release V203', async () => {
    const sql = read('supabase/v203-testers.sql'), a = sql.indexOf('-- ================================================================ V203\n'), z = '-- ================================================================ end V203\n', block = sql.slice(a, sql.indexOf(z) + z.length).trimEnd();
    t.ok(a > 0 && block.length > 15000 && read('supabase/schema.sql').trimEnd().endsWith(block), 'a new project gets the SQL byte for byte, as schema.sql’s last section'); t.includes(sql, 'Run supabase/v202-history.sql first', 'it says what it needs'); t.includes(sql, 'run this file again after it', '…and what puts an older function back');
    for (const n of ['tester_save', 'tester_remove', 'testers_setup', 'testers_share']) t.includes(block.split(`function public.${n}(`)[1].split('$$;')[0], 'public._tester_gate(o, true)', n + ' is for those who run the business'); t.includes(block, 'revoke all on public.business_testers from public, anon, authenticated;', 'closed to the app'); t.includes(block, 'm.is_default and m.role', 'a subcontractor’s own testers are never shown to the Owner');
    for (const f of ['tester_new', 'tester_gone', "'tester',", 'tester_held']) t.includes(block, f, 'History: the cloud writes ' + f);
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V203V203', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v203';", 'cache key pat-v203'); t.includes(read('sw.js'), "'./testers.js'", 'kept for no signal'); t.includes(read('index.html'), '<script src="testers.js"></script>', 'loaded');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Shared testers.</strong>', '…this one'); t.includes(copy, 'which prints on certificates.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V203', 'V202', 'V201']), 'About: three versions'); t.includes(help, 'Shared testers. A business can keep one list', 'V203’s line'); t.includes(help, 'It is kept for 7 years and nobody can change it', 'V202’s'); t.includes(help, 'A computer now opens on Today', '…and V201’s, the oldest');
  });
};
