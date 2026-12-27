/* PATGo harness — group 130: V185, the office gives out jobs.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R94 (20 Dec, Peter — 1A 2A 3B 4A 5B 6A 7A 8A).

     130a  Planned Jobs: who gets the line and the page; To assign, Not started, Started; what is read.
     130b  planning one: what is sent, what is asked for, a lost answer, taken back, cancelled; refusals.
     130c  Jobs for you: the engineer's list, the sheet, Start; the same job New job would make.
     130d  4A 6A: the first item starts it, by every path; the test date is that day.
     130e  until then: not sent; follows the office; comes off when cancelled; deleting puts it back.
     130f  a real sync: an empty one stays here; started on the other phone, the cloud's copy stands.
     130g  7A: the note is seen and never printed or exported; a copy of the job isn't given.
     130h  what is stored; damaged rows; the SQL in step; release V185; optional.

   ⚠ The database's side was proved in a real Postgres 16 with a Supabase stand-in: the whole
   schema.sql twice; V184's schema + the migration twice; 63 scenario checks each way; twenty-two
   broken copies, all caught; isolation 49a. */

'use strict';

const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp, withSession, confirmSheet } = require('../fixture');
const K = require('./103-v164.js').kit;
const S = require('./28-safe-in-cloud.js').kit;
const { O, ED, TOM, BIG, TWO, ONE, tap, openCloud, until, json } = K;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const html = (app) => app.doc.getElementById('app').innerHTML;
const part = (app, id) => { const e = app.doc.getElementById(id); return e ? e.innerHTML : ''; };
const el = (app, id) => app.doc.getElementById(id);
const sheet = (app) => app.run('document.body.children.map(c => c.innerHTML).join("")');   // the stand-in keeps sheets apart from #app
const all = (app) => html(app) + part(app, 'assign-area');
const say = (app) => { const e = el(app, 'assign-error'); return e && !e.hidden ? e.textContent : ''; };
const id = (n) => `a0a0a0a0-0000-4000-8000-${String(n).padStart(12, '0')}`;
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const LEFT = 'deadbeef-0000-4000-8000-000000000001';
const row = (n, x) => Object.assign({ id: id(n), o: BIG, j: 'job-' + n, u: ED, c: 'Acme Ltd', s: 'Unit ' + n, v: 1, b: 'Olive' }, x);

// 103's team and cloud, with planned jobs: srv.big is Big Co's list, srv.mine what Olive has been given.
function cloud(big, mine) {
  const srv = K.cloud();
  srv.big = big || []; srv.mine = mine || []; srv.stamp = 's1'; srv.rpc = []; srv.fail = {}; srv.saved = new Map();
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const fn = (/\/rest\/v1\/rpc\/(assign\w+)$/.exec(String(url).split('?')[0]) || [])[1];
    if (!fn) return base(url, init);
    const b = JSON.parse(init.body); srv.rpc.push({ fn, b });
    const f = srv.fail[fn];
    if (f === 'nosql') return json({ code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache`, details: null, hint: null }, 400);
    if (f === 'dead') { if (fn === 'assign_save') srv.put(b); throw new TypeError('Failed to fetch'); }
    if (f) return json({ code: 'P0001', message: f, details: null, hint: null }, 400);
    if (fn === 'assigned_mine') return json(b.have === srv.stamp ? { same: true } : { stamp: srv.stamp, rows: srv.mine });
    if (fn === 'assigned_list') return json(b.have === srv.stamp ? { same: true } : { stamp: srv.stamp, rows: b.o === BIG ? srv.big : [], people: [{ u: ED, n: 'Eddie', r: 'engineer' }, { u: O.id, n: 'Olive', r: 'owner' }, { u: TOM, n: 'Tom', r: 'team_leader' }] });
    if (fn === 'assign_cancel') { srv.big = srv.big.filter(r => r.id !== b.entry); return json(true); }
    return json(srv.put(b));
  };
  srv.put = (b) => {
    const was = srv.saved.get(b.entry), r = Object.assign({ id: b.entry, o: b.o, j: was ? was.j : 'new-' + (srv.saved.size + 1), v: b.seen + 1, b: 'Olive' }, b.d);
    for (const k of Object.keys(r)) if (r[k] === '') delete r[k];
    srv.saved.set(b.entry, r); return r;
  };
  srv.said = (fn) => srv.rpc.filter(c => c.fn === fn).map(c => c.b);
  return srv;
}
async function phone(srv, list) {
  const app = K.phone(srv, list);
  app.info = []; app.sandbox.openInfoSheet = (o) => { app.info.push(o); };
  app.run('planGate = () => true; syncPush = () => Promise.resolve()');
  return app;
}
async function planned(srv, list) {
  const app = await phone(srv, list);
  await openCloud(app);
  tap(app, 'assign-open');
  await until(() => app.run('(() => { const x = _assignOf(assignOrg()); return !x.loading && (x.ok || !!x.error); })()'));
  return app;
}
async function mine(srv, list) {
  const app = await phone(srv, list);
  await app.run(`_bizClient().then(c => assignRead(c, ${J(O.id)}))`);
  app.run("state.jobsTab = 'phone'; state.view = 'sessions'; render()");
  return app;
}
// V186: a new plan ticks people (one first-number box each); a planned one keeps the single choice.
function fill(app, v) {
  const people = app.run('_assignSheet && _assignSheet.new ? JSON.stringify(_assignSheet.people) : ""');
  for (const k of ['who', 'client', 'site', 'date', 'first', 'note']) {
    if (people && k === 'who') { for (const u of JSON.parse(people)) el(app, 'as-who-' + u).checked = u === v.who; continue; }
    if (people && k === 'first' && v.who) { el(app, 'as-first-' + v.who).value = v.first || ''; continue; }
    const e = el(app, 'as-' + k); if (e) e.value = v[k] || '';
  }
}
async function save(app, v) { if (v) fill(app, v); const r = await app.fn('assignSave')(); await tick(3); return r; }
const given = (n, x) => row(n, Object.assign({ o: TWO, u: O.id, b: 'Cath' }, x));
const job = (app, j) => app.run(`JSON.stringify(state.sessions.find(s => s.id === ${J(j)}) || null)`);
const start = (app, n, first) => { tap(app, 'assign-look', id(n)); el(app, 'assign-first').value = first || ''; el(app, 'assign-start').click(); };
const log = (app, no) => app.run(`Object.assign(state.form, { assetNo: ${J(String(no))}, location: 'Bay', itemType: 'Kettle', notes: '' }); saveItem('pass', null)`);

module.exports = async function () {
  /* ------------------------------------------------------------------ 130a */
  await t.group('130a — Planned Jobs: who gets it, what it shows, what it reads (1A 5B)', async () => {
    const srv = cloud([row(1, { d: day(-1), n: 'Gate code' }), row(2, { u: undefined, d: day(3) }), row(3, { u: LEFT, f: 'BT-0100' }), row(4, { d: '2026-12-17', st: '2026-12-19T09:00:00+00:00' })]);
    const app = await phone(srv);
    const line = (role, n) => { app.run(`localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: 1, list: [{ id: BIG, name: 'Big Co', role, def: true, n }] }))})`); return !!app.run('assignLineHTML()'); };
    t.eq(J([line('owner', 3), line('team_leader', 3), line('office', 3), line('engineer', 3), line('owner', 1)]), J([true, true, true, false, false]), 'Owner, Team leader, Office; not an Engineer, nor a business of one');
    app.run("setView('plannedJobs')"); line('engineer', 3); app.run('render()');
    t.excludes(html(app), 'assign-screen', 'no longer allowed: never the page'); t.ok(html(app).length > 500, '…nor a blank screen');
    line('owner', 3);
    await openCloud(app);
    t.includes(html(app), 'id="assign-line"', 'the Cloud tab has the line, whoever’s jobs are showing');
    app.run('state.cloudJobs.selecting = true; render()'); t.excludes(html(app), 'id="assign-line"', '…not while ticking jobs'); app.run('state.cloudJobs.selecting = false');
    const n = srv.calls.length;
    tap(app, 'assign-open'); await until(() => app.run('_assignOf(assignOrg()).ok'));
    t.eq(J(srv.said('assigned_list')), J([{ o: BIG, have: '' }]), 'opening reads the list once');
    t.eq(srv.calls.length, n, '…and nothing else'); t.ok(/id="page-again" data-action="assign-refresh" aria-label="Read again/.test(html(app)), 'the arrow reads it again');
    const a = part(app, 'assign-area'), at = (w) => a.indexOf(w);
    t.ok(at('To assign, 1') > -1 && at('To assign, 1') < at('Unit 2') && at('Unit 2') < at('Not started, 2') && at('Not started, 2') < at('Unit 1') && at('Unit 1') < at('Started in the last 30 days, 1') && at('Started in the last 30 days, 1') < at('Unit 4'), 'To assign, then Not started, then Started');
    t.ok(/>Unit 1<[^]*?>Acme Ltd<[^]*?>Eddie</.test(a), 'who'); t.ok(/>Unit 2<[^]*?>Acme Ltd<[^]*?>Nobody yet</.test(a), 'nobody');
    t.ok(/>Someone who has left<[^]*?Asset numbers from BT-0100/.test(a), 'someone no longer there, and the first number');
    t.eq((a.match(/Planned date has passed/g) || []).length, 1, 'late: said, on that one'); t.ok(/note-box plan-note[^]*?<b>Note<\/b>Gate code</.test(a), 'the note itself, in blue'); t.eq((a.match(/plan-note/g) || []).length, 1, '…only where there is one');
    t.includes(a, 'Started 19/12/2026', 'when it was started');
    t.eq((a.match(/data-action="assign-edit"/g) || []).length, 3, 'a started one can’t be opened to change');
    t.includes(a, 'There’s no alert yet', 'says there is no alert');
    // V185.2: what is started is plain, and opens.
    t.ok(/job-state is-done">[^§]*?Started 19\/12\/2026/.test(a), 'a started one says so, in green');
    t.includes(a, 'data-action="assign-job" data-arg="' + id(4), '…and it can be tapped'); t.includes(a, 'The engineer has these now', '…with why it can’t be changed');
    srv.add(ED, BIG, 'job-4', { site: 'Acme Ltd — Unit 4', date: '2026-12-19', engineer: 'Eddie', locked: false, given: { id: id(4), by: 'Olive', d: '2026-12-17' }, items: [{ id: 'i1', assetNo: 'ZZ9', itemType: 'Kettle', location: 'Bay', result: 'pass' }] });
    srv.photos.push({ id: 'p1', user_id: ED, session_id: 'job-4', item_id: 'i1', deleted: false, thumb: true });
    app.sandbox.syncCloudJobPhotos = (u, j) => { app.asked = [u, j]; return Promise.resolve({ ok: true, photos: [{ id: 'p1' }, { id: 'p2' }] }); };
    tap(app, 'assign-job', id(4)); await until(() => app.state().cloudLook && !app.state().cloudLook.loading); await tick(3);
    const lk = part(app, 'cloud-look-body'); t.includes(lk, 'ZZ9', 'a tap opens the job as it is so far'); t.includes(lk, 'Eddie', '…whose it is'); t.includes(lk, 'Test date 19/12/2026 (planned for 17/12/2026)', '…the test date, and the planned one named as that'); t.eq(app.run('state.cloudLook.row.date'), '', '⚠ never the planned date as if it were the test date'); t.includes(lk, 'Show photos (2)', '…and its photos'); t.eq(J(app.asked), J([ED, 'job-4']), '…the right job’s');
    t.includes(lk, 'Eddie is still working on this job', '…and what can be done with it'); app.run('cloudLookClose()');
    tap(app, 'assign-job', id(1)); t.eq(app.run('state.cloudLook'), null, 'one not started has no job to open');
    tap(app, 'assign-refresh'); await until(() => srv.said('assigned_list').length === 2); await tick(3); t.eq(srv.said('assigned_list')[1].have, 's1', 'Refresh asks with the stamp');
    tap(app, 'assign-back'); t.eq(app.run('state.view + state.jobsTab'), 'sessionscloud', 'Back: the Cloud tab');
    tap(app, 'assign-open'); await until(() => srv.said('assigned_list').length === 3); await tick(3);
    t.eq(srv.said('assigned_list')[2].have, 's1', 'again: says what it holds'); t.includes(part(app, 'assign-area'), 'Unit 4', '…"same" keeps it');
    t.eq(app.storage.getItem('pat:assigned'), null, 'nothing of it is kept on the phone');
    const un = await phone(cloud()); un.run("cloudJobsLoad = () => Promise.resolve(false); state.jobsTab = 'cloud'; state.view = 'sessions'; render()"); t.includes(html(un), 'id="assign-line"', 'the line is there before the job list has been read');
    let e = await planned(cloud()); t.includes(all(e), 'id="assign-empty"', 'nothing planned: said');
    let s = cloud(); s.fail.assigned_list = 'nosql'; e = await planned(s);
    t.includes(all(e), 'v185-give-out-jobs.sql', 'no V185 SQL: named'); t.excludes(all(e), 'id="assign-empty"', '…and not called empty');
    tap(e, 'assign-edit', ''); t.eq(el(e, 'as-save'), null, '…nor can one be planned'); t.ok(e.toasts.length === 1, '…and it says so');
    s = cloud(); e = await phone(s); e.run("navigator.onLine = false; setView('plannedJobs')"); await e.fn('assignListRead')();
    t.includes(all(e), 'No signal', 'no signal: said'); t.eq(s.rpc.length, 0, '…nothing asked');
    s = cloud([row(1)]); e = await planned(s, [{ id: BIG, name: 'Big Co', role: 'owner', def: true, n: 3 }, { id: ONE, name: 'One & Co', role: 'office', def: false, n: 2 }]);
    t.includes(html(e), 'id="assign-scope"', 'two businesses: a choice'); t.includes(html(e), 'One &amp; Co', '…escaped');
    await e.fn('assignScopeSet')(ONE); t.eq(s.said('assigned_list').pop().o, ONE, '…reads the one chosen'); t.excludes(part(e, 'assign-area'), 'Unit 1', '…and shows only its own');
  });

  /* ------------------------------------------------------------------ 130b */
  await t.group('130b — planning, changing, taking back, cancelling (2A 5B 8A)', async () => {
    const srv = cloud([row(1, { d: '2026-12-22', p: id(77) })]), app = await planned(srv);
    tap(app, 'assign-edit', '');
    t.eq(el(app, 'as-save').textContent, 'Save to To assign', 'nobody chosen: the button says where it goes');
    t.includes(sheet(app), 'Tick nobody to keep it under To assign', 'nobody is a choice'); t.includes(sheet(app), 'Olive (you)', 'yourself too');
    t.excludes(sheet(app), 'as-preset', 'no shared presets: not asked'); t.excludes(sheet(app), 'id="as-cancel"', 'a new one: no Cancel');
    t.eq(J([await save(app, {}), say(app), await save(app, { client: 'A' }), say(app), await save(app, { site: 'B' }), say(app)]), J([false, 'Enter a client and a site.', false, 'Enter a site.', false, 'Enter a client.']), 'a client and a site are needed');
    await save(app, { client: 'A', site: 'B', first: '1234567890123' }); t.includes(say(app), 'too long', 'a number past counting');
    t.eq(srv.said('assign_save').length, 0, '…none of those asked the cloud');
    el(app, 'as-who-' + ED).checked = true; el(app, 'as-who-' + ED).dispatchEvent({ type: 'change' }); t.eq(el(app, 'as-save').textContent, 'Give it to them', 'someone chosen: the button says so');
    const reads = srv.said('assigned_list').length;
    srv.fail.assign_save = 'dead';
    t.eq(await save(app, { who: ED, client: ' Bee  Ltd ', site: 'Dock', date: '2026-12-23', first: 'BT-0100', note: 'Ask for Dave\nGate 12' }), false, 'the answer never came');
    t.ok(say(app).length > 10 && el(app, 'as-client').value === ' Bee  Ltd ', '…said, and what was typed stays'); t.eq(el(app, 'as-save').disabled, false, '…and can be tried again');
    srv.fail = {};
    t.ok(await save(app), 'tried again');
    const sent = srv.said('assign_save');
    t.eq(sent[0].entry, sent[1].entry, '⚠ the same planned job both times, never two'); t.ok(app.run(`businessValidId(${J(sent[0].entry)})`), '…a real id');
    t.eq(J(sent[1].d), J({ u: ED, c: 'Bee Ltd', s: 'Dock', d: '2026-12-23', p: '', f: 'BT-0100', n: 'Ask for Dave\nGate 12' }), 'everything filled in is sent, tidied'); t.eq(sent[1].seen, 0, '…as new');
    t.ok(/>Bee Ltd<[^]*?>Eddie<[^]*?from BT-0100/.test(part(app, 'assign-area')), 'on the page from the answer'); t.eq(srv.said('assigned_list').length, reads, '…the list isn’t read again');
    t.eq(app.toasts.pop(), 'Given to Eddie', 'says who has it'); t.eq(app.run('_assignSheet'), null, 'the sheet closed');
    // change, swap, take back
    tap(app, 'assign-edit', sent[0].entry); el(app, 'as-who').value = ED; app.run('_assignSheet.label()'); t.eq(el(app, 'as-save').textContent, 'Save', 'the same person: Save');
    el(app, 'as-who').value = ''; app.run('_assignSheet.label()'); t.eq(el(app, 'as-save').textContent, 'Take it back', 'nobody: Take it back');
    await save(app, { client: 'Bee Ltd', site: 'Dock' });
    t.eq(J([srv.said('assign_save').pop().seen, srv.said('assign_save').pop().d.u]), J([1, '']), 'the version looked at goes with it');
    t.includes(part(app, 'assign-area'), 'To assign, 1', 'back under To assign');
    tap(app, 'assign-edit', id(1)); await save(app, { who: ED, client: 'Acme Ltd', site: 'Unit 1', date: '2026-12-22' });
    t.eq(srv.said('assign_save').pop().d.p, id(77), 'a preset this device can’t show is kept, not wiped');
    // refusals
    for (const [code, words, again] of [['stale', 'Someone changed this job while you had it open', 1], ['started', 'It’s been started', 1], ['gone', 'has been cancelled', 1], ['who', 'Choose someone else', 1], ['plan', 'plan has ended', 0], ['role', 'Only the Owner', 0], ['full', '500', 0], ['bad', 'Check the client', 0]]) {
      tap(app, 'assign-edit', id(1)); const n = srv.said('assigned_list').length;
      srv.fail.assign_save = 'patgo_assign_' + code; await save(app, { who: ED, client: 'Z', site: 'Z' });
      t.includes(say(app), words, `refused (${code}): in plain words`); t.eq(srv.said('assigned_list').length, n + again, again ? '…and the list is read again' : '…nothing read');
      t.eq(app.run('!!_assignSheet'), true, '…the sheet stays'); app.run('_assignSheet.close()'); srv.fail = {}; await tick(3);
    }
    app.run('navigator.onLine = false'); tap(app, 'assign-edit', id(1)); await save(app, { client: 'Z', site: 'Z' }); t.includes(say(app), 'You need a signal', 'no signal: said'); app.run('_assignSheet.close(); navigator.onLine = true');
    // cancel
    tap(app, 'assign-edit', id(1)); el(app, 'as-cancel').click();
    t.eq(srv.said('assign_cancel').length, 0, 'Cancel asks first'); confirmSheet(app, 'yes'); await until(() => app.toasts.includes('Job cancelled'));
    t.eq(J(srv.said('assign_cancel')), J([{ o: BIG, entry: id(1) }]), 'cancelled'); t.excludes(part(app, 'assign-area'), 'Unit 1', '…and gone from the page');
    // somewhere new goes on a shared list; with none, nobody's own list is touched
    const own = app.run('state.clients.length + state.sites.length');
    tap(app, 'assign-edit', ''); await save(app, { client: 'New Co', site: 'New place' });
    t.eq(app.run('state.clients.length + state.sites.length'), own, 'the office’s own client list isn’t added to');
    app.run(`localStorage.setItem('pat:places', ${J(J({ u: O.id, at: 1, rows: [{ o: BIG, id: id(50), k: 'c', n: 'Acme Ltd' }, { o: BIG, id: id(51), k: 's', c: id(50), n: 'Unit 1' }], q: [] }))}); placesSendSoon = () => {}`);
    tap(app, 'assign-edit', ''); t.includes(sheet(app), 'Acme Ltd', 'the shared list is offered');
    await save(app, { client: 'Newer Co', site: 'Newer place' }); t.includes(app.storage.getItem('pat:places'), 'Newer place', '…and somewhere new is added to it');
    app.run(`localStorage.setItem('pat:kit', ${J(J({ u: O.id, stamp: 'k', pick: {}, rows: [{ o: BIG, id: id(60), k: 'p', n: 'Kitchen', d: { items: ['Kettle'] }, v: 1 }] }))})`);
    tap(app, 'assign-edit', ''); t.includes(sheet(app), 'Kitchen', 'shared presets: offered'); app.run('_assignSheet.close()');
    // given to myself: on this phone at once
    srv.mine = [row(9, { u: O.id })]; srv.stamp = 's2';
    tap(app, 'assign-edit', ''); await save(app, { who: O.id, client: 'Me', site: 'Here' }); t.eq(app.toasts.pop(), 'Given to you', 'to yourself'); await until(() => app.run('assignMine().length') === 1);
    t.eq(app.run('assignMine().length'), 1, '…it’s under Jobs for you without waiting');
  });

  /* ------------------------------------------------------------------ 130c */
  await t.group('130c — Jobs for you, and Start (2A 4A)', async () => {
    const srv = cloud([], [given(1, { d: day(0), n: 'Ask <b>Dave</b>', f: 'BT-0100' }), given(2, { d: day(-2) }), given(3)]), app = await mine(srv);
    const g = html(app);
    t.ok(g.indexOf('Jobs for you') > -1 && g.indexOf('id="assign-group"') < g.indexOf('Unit 1'), 'at the top of the Jobs list');
    app.run('state.newForm.show = false; render()'); t.excludes(html(app), 'No jobs yet', '…which isn’t called empty'); app.run("var _am = assignMine; assignMine = () => []; render()"); t.includes(html(app), 'No jobs yet', '(it would be, with none)'); app.run('assignMine = _am; render()');
    t.eq((g.match(/class="assign-tag">New</g) || []).length, 3, 'new ones say so'); t.includes(g, 'Planned date has passed', 'late: said'); t.includes(g, 'from Cath', 'who from');
    app.run('state.newForm.show = true; render()'); t.ok(html(app).indexOf('id="assign-group"') < html(app).indexOf('id="nf-client"'), '⚠ above New job’s form, which is open on a phone with no jobs'); app.run('state.newForm.show = false; render()');
    tap(app, 'assign-look', id(1));
    const b = sheet(app);
    t.includes(b, 'Ask &lt;b&gt;Dave&lt;/b&gt;', 'the note, as text'); t.includes(b, 'Today', 'the day'); t.includes(b, 'Other Co', 'which business, for someone in several'); t.includes(b, 'value="BT-0100"', 'the number to start at'); t.includes(b, 'Ring the office', '3B: what to do if they can’t');
    t.eq(app.run('state.sessions.length'), 0, '4A: looking starts nothing'); app.run('_assignSheet.close(); render()');
    t.eq((html(app).match(/class="assign-tag">New</g) || []).length, 2, '…but it isn’t new any more');
    srv.mine = [given(1, { v: 2 }), given(2), given(3)]; srv.stamp = 's2'; await app.run(`_bizClient().then(c => assignRead(c, ${J(O.id)}))`);
    t.includes(html(app), '>Changed<', 'changed since it was looked at: said');
    // Start, with no signal.
    app.run("navigator.onLine = false; state.engineer = 'Olive T'");
    const calls = srv.calls.length + srv.rpc.length;
    start(app, 1, 'BT-0100');
    const s = JSON.parse(job(app, 'job-1'));
    t.eq(J([app.run('state.view'), app.run('state.activeId')]), J(['entry', 'job-1']), 'straight to the test screen, under the id the office’s row gave it'); t.eq(srv.calls.length + srv.rpc.length, calls, '…without the cloud');
    t.eq(J([s.site, s.engineer, s.prefix, s.startNumber, s.startPad, s.businessId, s.date]), J(['Acme Ltd — Unit 1', 'Olive T', 'BT-', 100, 4, TWO, day(0)]), 'filled in: the place, this device’s engineer, the number, the business');
    t.eq(app.run('state.form.assetNo'), 'BT-0100', 'the first item is offered the office’s number');
    t.eq(J([s.given.id, s.given.v, s.given.by, s.given.s]), J([id(1), 2, 'Cath', undefined]), 'and it remembers where it came from; not started');
    app.run('navigator.onLine = true; setView("sessions")'); t.excludes(part(app, 'assign-group') || html(app).split('id="assign-group"')[1].split('session-controls')[0].split('phone-card')[0], 'Unit 1', 'no longer under Jobs for you');
    // The same fields as New job.
    const f = freshApp(), made = withSession(f, { startNo: '0100', prefix: 'BT-' });
    const want = Object.keys(made).filter(k => k !== 'businessId').sort(), got = Object.keys(s).filter(k => k !== 'businessId' && k !== 'given').sort();
    t.eq(J(got), J(want), '⚠ the same fields New job writes, no more and no fewer'); t.eq(J([made.prefix, made.startNumber, made.startPad]), J([s.prefix, s.startNumber, s.startPad]), '…and the number read the same way');
    start(app, 3, ''); const s3 = JSON.parse(job(app, 'job-3')); t.eq(J([s3.prefix, s3.startNumber, s3.startPad]), J(['', 1, 0]), 'no number: 1'); app.run('setView("sessions")');
    tap(app, 'assign-look', id(2)); el(app, 'assign-first').value = '1234567890123'; el(app, 'assign-start').click(); t.includes(say(app), 'too long', 'a number past counting: said'); t.eq(job(app, 'job-2'), 'null', '…and nothing made');
    app.run('planGate = (x) => { _gated = x; return false; }; var _gated'); el(app, 'assign-first').value = ''; el(app, 'assign-start').click(); t.eq(J([app.run('_gated.businessId'), job(app, 'job-2')]), J([TWO, 'null']), 'the job’s business’s plan has ended: not started');
    // the main business names none, as New job; a preset is picked
    const m = cloud([], [row(5, { u: O.id, p: id(61) })]), a2 = await mine(m);
    a2.run(`localStorage.setItem('pat:kit', ${J(J({ u: O.id, stamp: 'k', pick: {}, rows: [{ o: BIG, id: id(60), k: 'p', n: 'Kitchen', d: { items: ['Kettle'] }, v: 1 }, { o: BIG, id: id(61), k: 'p', n: 'Office', d: { items: ['PC'] }, v: 1 }] }))})`);
    tap(a2, 'assign-look', id(5)); t.includes(sheet(a2), '<dt>Preset</dt><dd>Office</dd>', 'the preset is named'); el(a2, 'assign-start').click();
    t.eq('businessId' in JSON.parse(job(a2, 'job-5')), false, 'a job of the main business names none, as New job'); t.eq(a2.run('JSON.stringify(jobItemTypes(activeSession()))'), J(['PC']), 'the preset asked for is on the test screen');
  });

  /* ------------------------------------------------------------------ 130d */
  await t.group('130d — the first item starts it, and that day is the test date (4A 6A)', async () => {
    const srv = cloud([], [1, 2, 3, 4, 5].map(n => given(n))), app = await mine(srv);
    const opened = (n) => { app.run('setView("sessions")'); start(app, n); app.run(`(() => { const s = activeSession(); s.date = s.given.o = '2026-12-01'; })()`); };
    opened(1); t.eq(app.run('assignWaiting(activeSession())'), true, 'opened: waiting');
    log(app, 1); let s = JSON.parse(job(app, 'job-1'));
    t.eq(J([s.date, !!s.given.s, s.items.length]), J([day(0), true, 1]), 'the first item: started, dated today'); const first = s.given.s;
    app.run("activeSession().date = '2026-12-02'"); log(app, 2); s = JSON.parse(job(app, 'job-1')); t.eq(J([s.date, s.given.s]), J(['2026-12-02', first]), 'the next one changes neither');
    app.run('save()'); const back = JSON.parse(app.run("(() => { const keep = state.sessions; load(); const s = state.sessions.find(q => q.id === 'job-1'); const o = JSON.stringify(s.given); state.sessions = keep; state.activeId = 'job-1'; return o; })()")); t.eq(J([back.s, back.by, back.id]), J([first, 'Cath', id(1)]), 'saved with the job, and there after a restart');
    app.run('activeSession().items = []'); t.eq(app.run('assignWaiting(activeSession())'), false, 'emptied again: still started');
    opened(2); app.run("activeSession().date = '2026-12-05'"); log(app, 1); t.eq(JSON.parse(job(app, 'job-2')).date, '2026-12-05', 'a date the engineer set is left alone');
    opened(3); app.run("_markMissing(activeSession(), { id: 'x' })"); t.ok(JSON.parse(job(app, 'job-3')).given.s, 'Multi Pick, Copy last and Log again end at the same place');
    t.ok(/_markMissing\(sess, item\)/.test(read('multipick.js')), '…Multi Pick does');
    opened(4); app.run("assignStarted(activeSession(), true)"); s = JSON.parse(job(app, 'job-4')); t.eq(J([s.date, !!s.given.s]), J(['2026-12-01', true]), 'items brought from elsewhere: started, the date left');
    t.includes(read('csv.js'), "if (newItems.length && typeof assignStarted === 'function') assignStarted(target, true);", '…an import'); t.includes(read('session.js'), "if (items.length && typeof assignStarted === 'function') assignStarted(target, true);", '…a move');
    const plain = freshApp(); withSession(plain); plain.run("activeSession().date = '2026-12-01'; assignStarted(activeSession())"); t.eq(plain.run('activeSession().date'), '2026-12-01', 'an ordinary job is never touched');
  });

  /* ------------------------------------------------------------------ 130e */
  await t.group('130e — until then it is the office’s to change (3B 8A)', async () => {
    const srv = cloud([], [given(1), given(2), given(3)]), app = await mine(srv), again = () => app.run(`_bizClient().then(c => assignRead(c, ${J(O.id)}))`);
    start(app, 1, '7'); const nag = (at) => app.run(`state.reminders = Object.assign({}, state.reminders, { unlockedAt: '0' }); unlockedReminderAt = () => ({ at: '0', own: '0' }); _reminderQuiet = () => ({}); unlockedReminderDue(${at}).length`);
    t.eq(nag(Date.now()), 0, 'the “not finished” reminder leaves it alone'); t.eq(app.run('_syncSessions().length'), 0, 'opened, nothing logged: not sent'); app.run('setView("sessions")');
    srv.mine = [given(1, { v: 2, s: 'Unit 9', n: 'New note', f: 'X-05' }), given(2), given(3)]; srv.stamp = 's2'; await again();
    let s = JSON.parse(job(app, 'job-1')); t.eq(J([s.site, s.given.n, s.prefix, s.startNumber, s.given.v]), J(['Acme Ltd — Unit 9', 'New note', 'X-', 5, 2]), 'the office’s change goes in');
    app.run("state.sessions[0].prefix = 'MINE'"); await again(); t.eq(JSON.parse(job(app, 'job-1')).prefix, 'MINE', '…once: what the engineer then sets stays');
    srv.mine = [given(2), given(3)]; srv.stamp = 's3';
    app.run("state.view = 'entry'; state.activeId = 'job-1'"); await again(); t.ok(job(app, 'job-1') !== 'null', 'on the test screen: never taken from under them');
    app.run("state.view = 'sessions'"); await again(); t.eq(job(app, 'job-1'), 'null', 'left: cancelled or taken back, it comes off'); t.eq(app.run('state.activeId'), null, '…and isn’t the open job'); t.includes(app.toasts.pop(), '“Unit 9” is no longer yours to do.', '…said');
    t.eq(app.run('state.tombstones.length'), 0, 'no delete is recorded: the cloud never had it');
    start(app, 2); log(app, 1); srv.mine = [given(3)]; srv.stamp = 's4'; app.run("state.view = 'sessions'"); await again();
    t.eq(nag(Date.now()), 1, 'started and unlocked: the reminder counts it');
    t.eq(JSON.parse(job(app, 'job-2')).items.length, 1, '⚠ started: kept, whatever the office did'); t.eq(app.run('_syncSessions().length'), 1, '…and sent');
    // deleting one that isn't started
    start(app, 3); app.run('setView("sessions")'); tap(app, 'delete-session', 'job-3'); t.includes(sheet(app), 'Put it back?', 'the bin offers to put it back'); t.includes(sheet(app), 'ring the office', '…and who to ring');
    confirmSheet(app, 'yes'); t.eq(job(app, 'job-3'), 'null', 'put back'); t.includes(html(app), 'Unit 3', '…under Jobs for you again'); t.eq(app.run('state.tombstones.length'), 0, '…with no delete recorded');
    t.eq(app.run("assignDeleteStop(state.sessions.find(s => s.id === 'job-2'))"), false, 'a started one is deleted like any job');
    // leaving, another account
    app.run(`localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: 1, list: [{ id: BIG, name: 'Big Co', role: 'owner', def: true, n: 3 }] }))})`); t.eq(app.run('assignMine().length'), 0, 'left that business: none shown');
    const inTwo = (u) => app.run(`localStorage.setItem('pat:businesses', ${J(J({ u, at: 1, list: [{ id: TWO, name: 'Other Co', role: 'engineer', def: true, n: 5 }] }))})`);
    inTwo(O.id); t.eq(app.run('assignMine().length'), 1, 'back in it: shown'); inTwo(ED); t.eq(app.run('assignMine().length'), 0, 'another account in the same business: none');
    // a failed read changes nothing
    const s2 = cloud([], [given(1)]), b = await mine(s2); for (const f of ['nosql', 'patgo_assign_signed_out']) { s2.fail.assigned_mine = f; await b.run(`_bizClient().then(c => assignRead(c, ${J(O.id)}))`); } t.eq(b.run('assignMine().length'), 1, 'a failed read, or no SQL: what is held stays');
    s2.fail = {}; await b.run(`_bizClient().then(c => assignRead(c, ${J(O.id)}))`); t.eq(s2.said('assigned_mine').pop().have, 's1', 'asked with the stamp of what is held');
    const asked = s2.said('assigned_mine').length; await b.run(`_bizClient().then(c => businessRead(c, ${J(O.id)}))`); t.eq(s2.said('assigned_mine').length, asked + 1, 'read with the businesses: start, and every return to PATGo');
  });

  /* ------------------------------------------------------------------ 130f */
  await t.group('130f — a real sync: an empty one stays here; started on the other phone, the cloud’s stands', async () => {
    const app = await S.signedIn();
    const put = (j, items, x) => app.run(`state.sessions.unshift({ id: ${J(j)}, name: 'Job', site: 'Acme Ltd — Unit 1', clientId: '', siteId: '', engineer: 'A', prefix: '', date: ${J(day(0))}, startNumber: 1, startPad: 0, instrumentId: '', items: ${J(items)}, locked: false, notes: '', certNo: '', userId: null, lastModified: new Date().toISOString(), syncedAt: null, given: ${J(Object.assign({ id: id(1), v: 1, o: day(0), by: 'Cath', n: '', d: '' }, x))} }); save()`);
    put('g1', []); app.run("state.view = 'sessions'"); await S.run(app);
    t.excludes(J(app.srv.calls.filter(c => c.method !== 'GET').map(c => c.body || c.url)), 'g1', 'nothing of it goes up');
    put('g2', [{ id: 'i1', assetNo: '1', itemType: 'Kettle', location: 'A', result: 'pass', notes: '', ts: '2026-12-20T10:00:00.000Z' }], { s: '2026-12-20T10:00:00.000Z' }); await S.run(app);
    t.includes(J(app.srv.calls.filter(c => c.method !== 'GET').map(c => c.body || c.url)), 'g2', 'a started one does');
    // The other phone has started g1: its copy is in the cloud.
    const up = app.srv.tables.sessions.find(r => r.id === 'g2'), doc = Object.assign(JSON.parse(J(up.doc)), { id: 'g1', site: 'Acme Ltd — Unit 1' });
    const other = () => { app.srv.tables.sessions = app.srv.tables.sessions.filter(r => r.id !== 'g1'); app.srv.tables.sessions.push(Object.assign({}, up, { id: 'g1', doc, fp: '', updated_at: new Date(Date.now() + 1000).toISOString() })); };
    other(); app.run("state.view = 'entry'; state.activeId = 'g1'"); await S.run(app);
    t.eq(app.run("state.sessions.find(s => s.id === 'g1').items.length"), 0, 'on the test screen: not swapped under them');
    app.run("state.view = 'sessions'; state.activeId = null"); await S.run(app);
    t.eq(app.run("state.sessions.filter(s => s.id === 'g1').map(s => s.items.length).join()"), '1', '⚠ left: the cloud’s copy, with its work, once');
    t.eq(app.run("localStorage.getItem('pat:syncHeld') || '{}'").includes('g1'), false, '…and no question asked');
    t.eq(app.run("assignWaiting({ given: { id: 'x' }, items: [{ id: 'a' }] })"), false, 'items on it, however they got there: never waiting');
    t.eq(app.run("assignYield('g2')"), false, '⚠ never one with work on it'); t.eq(app.run("state.sessions.some(s => s.id === 'g2')"), true, '…which stays');
  });

  /* ------------------------------------------------------------------ 130g */
  await t.group('130g — the note: seen, never printed or exported; a copy isn’t a given job (7A)', async () => {
    const srv = cloud([], [given(1, { n: 'ZZNOTE <i>12</i>' })]), app = await mine(srv);
    start(app, 1); log(app, 1);
    app.run("setView('overview')"); t.includes(html(app), 'ZZNOTE &lt;i&gt;12&lt;/i&gt;', 'on the job’s own screen'); t.includes(html(app), 'Given to you by Cath', '…with who gave it');
    app.run('state.selectionMode = true; render()'); t.excludes(html(app), 'id="assign-card"', '…not while selecting items'); app.run('state.selectionMode = false');
    t.eq(JSON.parse(job(app, 'job-1')).notes, '', '⚠ never in the job notes, which print');
    for (const f of ['report.js', 'csv.js', 'combine.js', 'exportall.js']) t.ok(!/\.given\b/.test(read(f)), `${f} never reads it`);
    t.excludes(app.run('buildCSV(activeSession())'), 'ZZNOTE', 'nor the CSV');
    t.includes(app.run(`assignLookLine(state.sessions[0])`), 'Note to the engineer: ZZNOTE &lt;i&gt;', 'the office sees it on the look-only job'); t.includes(app.run('assignLookLine(state.sessions[0])'), 'Given out by Cath', '…and who gave it out');
    t.eq(app.run("assignLookLine({}) + assignLookLine({ given: 'x' }) + assignOverviewHTML({ given: [1] })"), '', 'an ordinary or a damaged one: nothing');
    const dup = app.run(`JSON.stringify(_dupJobBuild({ client: 'Acme Ltd', client0: 'Acme Ltd', site: 'Unit 1', site0: 'Unit 1', name: 'Copy', date: '2026-12-20' }, JSON.parse(JSON.stringify(state.sessions[0])), 'copy-1', []))`);
    t.excludes(dup, 'given', 'a copy of the job isn’t the one given out');
    t.includes(app.run('JSON.stringify(state.sessions)'), 'ZZNOTE', 'kept with the job, so a backup has it');
  });

  /* ------------------------------------------------------------------ 130h */
  await t.group('130h — stored; damaged rows; the SQL in step; V185’s About line, optional (V186: the release checks → 131f)', async () => {
    const srv = cloud([], [given(1), null, { id: 'x' }, given(2, { c: '' }), given(3, { j: 'a b' }), given(4, { v: '1' }), given(5, { d: 'soon', p: 5, n: 7 })]), app = await mine(srv);
    t.eq(app.run('JSON.stringify(assignMine().map(r => [r.s, r.d, r.p, r.n]))'), J([['Unit 1', '', '', ''], ['Unit 5', '', '', '']]), 'anything PATGo couldn’t have made is dropped');
    for (const bad of ['{', '5', '[]', '{"u":1,"rows":5}']) { app.storage.setItem('pat:assigned', bad); t.eq(app.run('assignMine().length'), 0, `damaged (${bad}): none, no crash`); }
    t.eq(app.run("JSON.stringify(RESET_KEY_PLAN.filter(r => r[0] === 'ASSIGN_KEY').map(r => r[2]))"), J(['work']), 'Reset takes it with the work');
    t.excludes(read('backup.js') + read('setup.js'), 'ASSIGN_KEY', 'never in a backup or a setup file');
    app.storage.setItem('pat:assigned', J({ u: O.id, stamp: 'x', rows: [given(1)], seen: {} })); t.eq(J([app.run('assignMine().length'), app.run('assignChoices().length')]), J([1, 1]), '(there is one, and a business to plan for)');
    app.run('_tut = { st: {} }'); t.eq(J([app.run('assignMine().length'), app.run('assignChoices().length')]), J([0, 0]), 'never in a tutorial'); app.run('_tut = null');
    app.run('var _sa = syncActive; syncActive = () => false'); t.eq(app.run('assignChoices().length'), 0, 'signed out: nothing to plan for'); app.run('syncActive = _sa');

    const mig = read('supabase/v185-give-out-jobs.sql'), end = '-- ================================================================ end V185\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V185\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 10000 && read('supabase/schema.sql').includes(block), 'a new project gets the SQL byte for byte (V187’s section follows it)');
    for (let k = 1; k <= 7; k++) t.ok(new RegExp('^select ' + k + ', ', 'm').test(mig), `self-check A${k}`);
    t.includes(read('supabase/isolation-test.sql'), "array['49a|", 'isolation 49a');
    const sw = read('sw.js'), idx = read('index.html'), at = (f) => idx.indexOf(`src="${f}"`);
    t.includes(sw, "  './assign.js',         // V185", 'assign.js precached');
    t.ok(at('kit.js') < at('assign.js') && at('assign.js') < at('scanner.js'), 'after places.js and kit.js, before the input files');
    t.includes(read('assign.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'the copyright');
    const help = read('render-help.js');
    t.excludes(help, '<strong>V185</strong> &middot;', 'About: V185 rolled off at V188');
    const none = freshApp({ skip: ['assign.js'], tolerateLoadErrors: true });
    none.run("syncActive = () => true; _cloudReset(); state.cloudJobs.ok = true; state.jobsTab = 'cloud'; state.view = 'plannedJobs'; render()");
    t.includes(none.doc.getElementById('app').innerHTML, 'cloud-tab', 'without assign.js: the Cloud tab, with no line'); t.excludes(none.doc.getElementById('app').innerHTML, 'assign-line', '…none');
    none.run("state.jobsTab = 'phone'; state.view = 'sessions'; syncActive = () => false"); withSession(none); none.run("Object.assign(state.form, { assetNo: '1', location: 'A', itemType: 'Kettle', notes: '' }); saveItem('pass', null); render()");
    t.eq(none.run('activeSession().items.length'), 1, '…and jobs are made and tested as ever');
  });
};
module.exports.kit = { cloud, phone, planned, mine, fill, save, row, given, id, day, say, sheet, part, el, all, html, LEFT };   // V186: group 131 uses the same team and cloud
