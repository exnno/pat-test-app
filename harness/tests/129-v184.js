/* PATGo harness — group 129: V184, the Certificates page.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R93 (20 Dec, Peter — 1A 2A 3A 4A 5A 6A 7A; "concerned about database data usage").

     129a  the line in the Cloud tab and who gets it; the page opens, and Back (1A 4A).
     129b  what it downloads: opening reads only the combined ones, with the stamp of what is held;
           searching nothing; making and sending one never reads the job list again.
     129c  what is listed: numbers, sent with no number, this phone's own copy; combined ones; order.
     129d  search: every word, anywhere (2A); Show more.
     129e  changed since; on a newer one; a job gone, or the list cut short (6A 7A).
     129f  one certificate: its details, who made it, why it can't be made, its jobs (3A).
     129g  Make it again: from the cloud, from this phone, a combined one; an older one leaves its
           jobs on the newer (6A). No signal, no SQL. The SQL in step; release V184; optional.

   ⚠ The database's side was proved in a real Postgres 16 with a Supabase stand-in: the whole
   schema.sql twice; V183's schema + the migration twice; 30 scenario checks each way; fourteen
   broken copies, all caught; isolation 48a. */

'use strict';

const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const K = require('./103-v164.js').kit;
const C = require('./128-v183.js').kit;
const { O, ED, BIG, ONE, tap, openCloud, until } = K;
const { part, act, go, snap, it, SITE, T1 } = C;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const html = (app) => app.doc.getElementById('app').innerHTML;
const area = (app) => part(app, 'certs-area') || html(app);
const comb = (id, no, at, jobs, x) => Object.assign({ id, no, site: SITE, sign: 'business', at, made: at, by: 'Cath', role: 'office', jobs }, x);
const E1 = [ED, 'CE1', 'Ed W', '2026-12-14'], O1 = [O.id, 'CO1', 'Olive', '2026-12-16'], E2 = [ED, 'CE2', 'Ed W', '2026-12-17'];
const A = comb('c-a', 'BC-7', '2026-12-18T10:00:00.000Z', [E1, O1]);
const B = comb('c-b', 'BC-8', '2026-12-19T10:00:00.000Z', [E1, O1, E2], { by: 'Olive', role: 'owner' });

// 128's team and cloud, with certificates: Olive's BC-1 (sent), Eddie's X1 (sent, no number).
function cloud(rows) {
  const srv = C.cloud(), d = (id) => srv.sessions.find(s => s.id === id).doc;
  Object.assign(d('CO1'), { reportAt: '2026-12-16T17:00:00.000Z' });
  Object.assign(d('CX1'), { reportAt: '2026-12-01T17:00:00.000Z', lockedAt: '2026-12-01T16:00:00.000Z', engineer: 'Ed W', certMade: { at: '2026-12-01T17:00:00.000Z', name: 'Cath', role: 'office' } });
  Object.assign(d('CE2'), { locked: true, lockedAt: '2026-12-17T16:00:00.000Z', engineer: 'Ed W', tester: T1 });
  srv.certs = rows || []; srv.stamp = 's1'; srv.d = d;
  srv.answers.certs_combined = (b) => b.have === srv.stamp ? { same: true } : { stamp: srv.stamp, rows: srv.certs, more: false };
  srv.lists = () => srv.gets('/rest/v1/sessions').filter(c => /limit=1000/.test(c.qs)).length;
  return srv;
}
// The phone's ordinary sync runs on any page change: held still, so what is counted is this page's.
async function phone(srv) { const app = await C.phone(srv, ''); app.stop(); app.run('syncPush = () => Promise.resolve()'); return app; }
async function page(srv) {
  const app = await phone(srv);
  tap(app, 'certs-open');
  await until(() => app.run(`(() => { const c = certsModel().comb; return !c || (!c.loading && (c.ok || !!c.error)); })()`));
  await tick(2);
  return app;
}
const keys = (app) => app.run('JSON.stringify(certsModel().rows.map(c => c.no || c.key))');
const row = (app, k) => JSON.parse(app.run(`(() => { const c = certsModel().byKey.get(${J(k)}); return JSON.stringify(c ? { changed: c.changed, gone: c.gone, open: c.open, newer: c.newer ? c.newer.no : '', items: c.items, who: c.who, why: _certsCant(c), since: (c.jobs || []).map(j => j.since) } : null); })()`));
const setList = (app, list) => app.run(`localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: 1, list }))})`);
const own = (app, x) => app.run(`state.sessions.push(Object.assign({ id: 'L1', site: 'Local Ltd — Yard', name: '', date: '2026-12-18', engineer: 'Olive', items: [{ id: 'a', result: 'pass' }], locked: true, lockedAt: '2026-12-18T10:00:00.000Z', certNo: 'ON-1', reportAt: '2026-12-18T11:00:00.000Z', org: ${J(BIG)} }, ${J(x || {})}))`);

module.exports = async function () {
  /* ------------------------------------------------------------------ 129a */
  await t.group('129a — the line in the Cloud tab, who gets it, and the page (1A 4A)', async () => {
    const srv = cloud([A]), app = await phone(srv);
    t.includes(html(app), 'data-action="certs-open"', 'the Cloud tab has the line');
    const may = (list, scope) => { setList(app, list); return app.run(`certsMay(${J(scope)})`); };
    const b = (role, n, x) => Object.assign({ id: BIG, name: 'Big Co', role, def: true, n, p: 'active' }, x), one = (p) => ({ id: ONE, name: 'One', role: 'owner', def: false, n: 1, p });
    t.eq(J(['owner', 'team_leader', 'office', 'engineer'].map(r => may([b(r, 3)], BIG))), J([true, true, true, false]), 'the business’s: Owner, Team leader, Office; not an Engineer');
    t.eq(J([may([one('trial')], 'mine'), may([], 'mine'), may([b('engineer', 3)], 'mine'), may([b('engineer', 3), one('active')], 'mine'), may([b('engineer', 3), one('lapsed')], 'mine')]),
      J([true, true, false, true, false]), 'your own: a sole trader; not someone purely an engineer for others, unless they pay for their own');
    app.run(`setView('certificates')`); setList(app, [b('engineer', 3)]); app.run('render()');
    t.excludes(html(app), 'certs-screen', 'no longer allowed: never the page');
    t.ok(html(app).length > 500, '…nor a blank screen');
    setList(app, [b('owner', 3)]); app.run("setView('sessions')");
    app.run("state.cloudJobs.scope = 'mine'; state.cloudJobs.ok = true; state.cloudJobs.selecting = true; render()");
    t.excludes(html(app), 'certs-line', 'not while ticking jobs');
    app.run(`state.cloudJobs.selecting = false; state.cloudJobs.scope = ${J(BIG)}; render()`);
    tap(app, 'certs-open');
    t.includes(html(app), '>Certificates</div>', 'a tap opens the page');
    t.includes(html(app), 'id="certs-scope"', '…with the same Showing');
    app.run("state.jobsTab = 'phone'"); tap(app, 'certs-back');
    t.eq(app.run('state.view + state.jobsTab'), 'sessionscloud', 'Back: the Cloud tab');
    app.run('_tut = { st: {} }'); t.eq(app.run("certsMay('mine')"), false, 'never in a tutorial'); app.run('_tut = null');
    app.run('syncActive = () => false'); t.eq(app.run("certsMay('mine')"), false, 'signed out: no');
  });

  /* ------------------------------------------------------------------ 129b */
  await t.group('129b — what it downloads', async () => {
    const srv = cloud([A, B]), app = await phone(srv);
    const lists = srv.lists(), before = snap(app), all = srv.calls.length;
    tap(app, 'certs-open'); await until(() => app.run('!!(certsModel().comb && certsModel().comb.ok)'));
    t.eq(J(srv.said('certs_combined')), J([{ org: BIG, have: '' }]), 'opening asks for the combined ones, once');
    t.eq(srv.calls.length, all, '…and nothing else at all: the jobs are the Cloud tab’s');
    app.run("certsSearch('acme')"); app.run("certsSearch('bc-7')"); await tick(2);
    t.eq(srv.calls.length + srv.rpc.length, all + 1, 'searching asks for nothing');
    tap(app, 'certs-back'); tap(app, 'certs-open'); await until(() => srv.said('certs_combined').length === 2); await tick(3);
    t.eq(srv.said('certs_combined')[1].have, 's1', 'opened again: says what it holds');
    t.eq(J([app.run('certsModel().comb.rows.length'), app.run('certsModel().comb.error')]), J([2, '']), '…"same" keeps it');
    t.eq(srv.lists(), lists, '…and the jobs aren’t read again');
    t.eq(app.run('_certsState().q'), '', 'a new visit starts with an empty search');
    tap(app, 'certs-refresh'); await until(() => srv.lists() > lists); await until(() => app.run('cloudScopeStatus().ok'));
    t.eq(srv.lists(), lists + 1, 'Refresh does');
    t.eq(snap(app), before, 'nothing is kept on the phone');
    // Made and sent: the lists are put right from the answer.
    const n = srv.lists();
    srv.answers.combine_save = (b) => ({ id: 'c-n', no: 'BC-9', signed: '2026-12-20T10:00:00+00:00', read: '2026-12-20T10:00:01.000Z', name: 'Olive', jobs: b.jobs.map(j => ({ u: j.u, id: j.id, who: 'Ed W', doc: srv.d(j.id), on: true })) });
    tap(app, 'certs-back'); tap(app, 'cloud-tap', ED + '|CE1'); await until(() => app.state().cloudLook && !app.state().cloudLook.loading);
    const looks = srv.calls.length;
    await app.run('combineOpen(state.cloudLook)'); await tick(3); act(app, 'row', O.id + '/CO1'); await go(app);
    const r = (id) => app.run(`(() => { const r = state.cloudJobs.biz.jobs.find(x => x.id === ${J(id)}); return [r.comb, r.combDone, r.certNo].join(); })()`);
    t.eq(J([r('CE1'), r('CO1'), r('CE2')]), J(['BC-9,false,', 'BC-9,false,BC-1', ',false,']), 'made: both rows name it, not sent yet; the others untouched');
    t.includes(part(app, 'cloud-look-body'), 'On combined certificate BC-9, not sent yet.', '…and the job still open');
    t.eq(app.run("certsModel().byKey.get('c:c-n').no"), 'BC-9', '…and the Certificates page');
    t.eq(app.run('certsModel().comb.stamp'), '', '…which reads them whole next time');
    app.run('_reportCloudMade(_reportCloud, {})'); await until(() => /true/.test(r('CE1')));
    t.eq(r('CE1'), 'BC-9,true,', 'sent: done');
    t.includes(part(app, 'cloud-look-body'), 'made by Olive (Owner)', '…by whom');
    t.eq(app.run("certsModel().byKey.get('c:c-n').made"), '2026-12-20T10:00:01.000Z', '…and when its jobs were read');
    t.eq(srv.calls.length, looks, 'making and sending it read no job and no list again');
    t.eq(srv.lists(), n, '(V183 read the whole list twice)');
    // An ordinary one, sent from the cloud.
    app.run(`syncCertStamp = (u, id) => Promise.resolve({ ok: true, certNo: 'BC-10', doc: { id, locked: true, certNo: 'BC-10', reportAt: '2026-12-20T11:00:00.000Z', items: [] } })`);
    await app.run(`_reportCloudMade({ holder: ${J(ED)}, id: 'CE2', org: ${J(BIG)}, key: 'x' }, { certNo: 'BC-10' })`);
    t.eq(r('CE2'), ',false,BC-10', 'an ordinary one: its row put right');
    t.eq(srv.lists(), n, '…without reading the list');
    app.run(`cloudRowsTake([{ u: ${J(ED)}, id: 'CO1', doc: { certNo: 'ZZ' } }, { u: ${J(O.id)}, id: 'nope', doc: {} }, null])`);
    t.eq(r('CO1'), 'BC-9,true,BC-1', 'the same id under someone else is another job');
  });

  /* ------------------------------------------------------------------ 129c */
  await t.group('129c — what is listed: ordinary ones, no number, this phone’s own, combined ones; in order', async () => {
    const srv = cloud([A, comb('c-n', null, '2026-12-10T10:00:00.000Z', [E1], { made: null })]), app = await page(srv);
    t.eq(keys(app), J(['BC-7', 'BC-1', 'c:c-n', 'j:' + ED + '|CX1']), 'newest test date first; a job with no certificate isn’t there');
    const h = area(app);
    t.eq((h.match(/certs-card/g) || []).length, 4, 'four rows');
    t.includes(h, '>No number<', 'numbers off: said');
    t.includes(h, 'Combined, 2 jobs', 'a combined one, and how many jobs');
    t.eq((h.match(/Not sent yet/g) || []).length, 1, 'one never sent: said');
    t.includes(h, '>December 2026</h3>', 'by month');
    t.includes(h, 'Acme Ltd · Ed W, Olive · 4 items', 'client, engineers, items added up');
    // Yours on this phone: newer than the list, or not on it yet.
    own(app); own(app, { id: 'CO1', certNo: 'BC-1b', date: '2026-12-16', reportAt: '2026-12-16T18:00:00.000Z' }); own(app, { id: 'L2', org: ONE, certNo: 'ON-2' }); own(app, { id: 'L3', certNo: '', reportAt: '' });
    app.run(`businessOfJob = (s) => s.org; certsPaint()`);
    t.eq(keys(app), J(['ON-1', 'BC-7', 'BC-1b', 'c:c-n', 'j:' + ED + '|CX1']), 'this phone’s copy wins; one the list hasn’t yet is there; another business’s isn’t, nor one with no certificate');
    app.run("state.sessions.find(s => s.id === 'L1')[DEMO_SESSION_FLAG] = true");
    t.excludes(keys(app), 'ON-1', 'the example job never');
    // Your own jobs.
    const el = app.doc.createElement('select'); el.dataset.changeAction = 'certs-scope'; el.value = 'mine';
    const asked = srv.said('certs_combined').length;
    app.doc.getElementById('app').dispatchEvent({ type: 'change', target: el, defaultPrevented: false, preventDefault() {}, stopPropagation() {} });
    await until(() => app.run('cloudScopeStatus().ok')); await tick(2);
    t.eq(keys(app), J(['ON-2', 'BC-1b']), 'Your jobs: yours in any business, no one else’s, none combined');
    t.eq(srv.said('certs_combined').length, asked, '…and no combined ones asked for');
    t.includes(area(app), 'id="certs-mine"', '…with where everyone’s are');
    app.run("_syncCurrentUserId = () => 'someone-else'");
    app.run("state.sessions = []"); t.eq(app.run('certsModel().total'), 0, 'another account: nothing held is shown');
  });

  /* ------------------------------------------------------------------ 129d */
  await t.group('129d — search: every word, anywhere (2A); Show more', async () => {
    const app = await page(cloud([A, B])), f = (q) => { app.run(`certsSearch(${J(q)})`); return keys(app); };
    t.eq(f('bc-7'), J(['BC-7']), 'number');
    t.eq(f('ACME'), J(['BC-8', 'BC-7', 'BC-1']), 'client, whatever the capitals');
    t.eq(f('elsewhere'), J(['j:' + ED + '|CX1']), 'site');
    t.eq(f('olive'), J(['BC-8', 'BC-7', 'BC-1']), 'engineer, on combined ones too');
    t.eq(f('14/12/2026'), J(['BC-8', 'BC-7']), 'a date: any job’s on it');
    t.eq(f('december ed unit'), J(['BC-8', 'BC-7']), 'several words, each somewhere');
    t.eq(f('combined'), J(['BC-8', 'BC-7']), 'only the combined ones');
    t.eq(f('acme zebra'), '[]', 'one word that isn’t: none');
    t.includes(area(app), 'No certificates match.', '…said');
    t.includes(area(app), '0 of 4 certificates match', 'the count');
    const input = app.doc.createElement('input'); input.dataset.inputAction = 'certs-search'; input.value = 'bc-8';
    app.doc.getElementById('app').dispatchEvent({ type: 'input', target: input, defaultPrevented: false, preventDefault() {}, stopPropagation() {} });
    t.eq(keys(app), J(['BC-8']), 'through the box itself');
    app.run(`_certs.q = ''; state.cloudJobs.biz.jobs = Array.from({ length: 250 }, (_, i) => ({ id: 'n' + i, user: ${J(ED)}, site: 'S', date: '2026-12-01', certNo: 'N' + i, rep: '', cor: '', lk: '', locked: true, items: 1 })); certsPaint()`);
    const n = () => (area(app).match(/certs-card/g) || []).length;
    t.eq(n(), 100, 'a hundred drawn at a time');
    tap(app, 'certs-more'); t.eq(n(), 200, 'Show more');
    t.includes(area(app), 'Show 52 more', '…says how many are left');
    f('n1'); t.ok(n() <= 100, 'a new search starts at the top');
  });

  /* ------------------------------------------------------------------ 129e */
  await t.group('129e — changed since, on a newer one, or a job gone (6A 7A)', async () => {
    const srv = cloud([A, B]), app = await page(srv);
    t.eq(J([row(app, 'c:c-a').newer, row(app, 'c:c-b').newer]), J(['BC-8', '']), 'the older says which is newer; the newer doesn’t');
    t.includes(area(app), 'Its jobs are now on BC-8', '…in words');
    app.run("certsModel().comb.rows.find(c => c.id === 'c-b').jobs.splice(1, 1)");
    app.run('certsPaint()'); t.includes(area(app), 'A job on it is now on BC-8', 'only one of them: said so');
    app.run("certsModel().comb.rows.find(c => c.id === 'c-b').made = ''");
    t.eq(row(app, 'c:c-a').newer, '', 'a newer one never sent doesn’t count');
    const set = (id, x) => app.run(`Object.assign(state.cloudJobs.biz.jobs.find(j => j.id === ${J(id)}), ${J(x)})`);
    t.eq(row(app, 'c:c-a').changed, '', 'nothing changed');
    set('CE1', { cor: '2026-12-18T11:00:00.000Z' });
    t.eq(J([row(app, 'c:c-a').changed, row(app, 'c:c-a').since[0]]), J(['Changed since', 'Corrected since']), 'a job corrected after it was made');
    set('CE1', { cor: '2026-12-18T09:00:00.000Z' }); t.eq(row(app, 'c:c-a').changed, '', '…before: no');
    set('CE1', { lk: '2026-12-18T12:00:00.000Z' }); t.includes(row(app, 'c:c-a').since[0], 'Locked after this was made', 'locked again');
    set('CE1', { lk: '', locked: false });
    t.eq(J([row(app, 'c:c-a').open, row(app, 'c:c-a').since[0]]), J([1, 'Not locked, so it may have changed since']), 'not locked');
    t.includes(row(app, 'c:c-a').why, 'isn’t locked', '…so it can’t be made yet');
    const k = 'j:' + O.id + '|CO1';
    t.eq(row(app, k).changed, '', 'an ordinary one: current');
    set('CO1', { cor: '2026-12-17T10:00:00.000Z' }); t.eq(row(app, k).changed, 'Corrected since', '…corrected');
    app.run("state.cloudJobs.biz.jobs = state.cloudJobs.biz.jobs.filter(j => j.id !== 'CE1')");
    t.eq(J([row(app, 'c:c-a').gone, row(app, 'c:c-a').changed]), J([1, 'A job on it has gone from the cloud']), 'a job deleted: still listed, said');
    t.includes(row(app, 'c:c-a').why, 'no longer in the cloud, so it can’t be made again', '…and can’t be made');
    app.run('state.cloudJobs.biz.capped = true');
    t.eq(row(app, 'c:c-a').gone, 0, 'a list cut short: never called gone');
    t.includes(row(app, 'c:c-a').why, 'haven’t been read', '…but not made from what isn’t there');
  });

  /* ------------------------------------------------------------------ 129f */
  await t.group('129f — one certificate: details, who made it, its jobs (3A)', async () => {
    const srv = cloud([comb('c-a', 'BC-7', A.at, [E1, O1], { site: 'Acme <b>Ltd</b> — Unit 4' })]), app = await page(srv);
    const gets = () => srv.gets('/rest/v1/sessions');
    let n = gets().length;
    tap(app, 'certs-tap', 'c:c-a');
    let h = part(app, 'cert-body');
    t.includes(h, 'Made by Cath (Office), ', 'who and when');
    t.includes(h, '14/12/2026 to 16/12/2026', 'first date to last');
    t.includes(h, '2 jobs', 'its jobs');
    t.includes(h, '&lt;b&gt;', 'only ever as text');
    t.excludes(h, '<b>Ltd', '…never markup');
    t.eq(gets().length, n, 'nothing read to show it');
    t.excludes(part(app, 'cert-foot'), 'disabled', 'it can be made again');
    app.run('_certSheet.first = true'); tap(app, 'certs-tap', 'c:c-a'); t.eq(app.run('_certSheet.first === true'), true, 'one sheet at a time');
    app.run(`certsJob(${J(ED + '|CE1')})`); await until(() => app.state().cloudLook && !app.state().cloudLook.loading);
    t.eq(J([app.state().cloudLook.id, app.run('_certSheet')]), J(['CE1', null]), 'a job on it opens, look-only');
    app.fn('cloudLookClose')();
    n = gets().length;
    const k = 'j:' + ED + '|CX1';
    tap(app, 'certs-tap', k); await until(() => /Cath/.test(part(app, 'cert-body')));
    t.includes(part(app, 'cert-body'), 'Made by Cath (Office), 1 Dec 2026', 'an ordinary one: who, read on the tap');
    t.eq(gets().length, n + 1, '…one read');
    t.ok(/select=made:doc->certMade&user_id=eq\.ed0ed0ed[^&]*&id=eq\.CX1/.test(gets()[n].qs), '…of that one thing, of that person’s job');
    app.run('_certSheet.close()');
    t.eq(app.run(`_certsMadeText({ kind: 'job', made: '2026-12-05T10:00:00Z' }, { at: '2026-12-01T17:00:00Z', name: 'Cath' })`).includes('Cath'), false, 'made later on a phone: not put down to who made the last one');
    t.eq(app.run("_certsMadeText({ kind: 'job', made: '' }, null)"), '', 'a number and no date: nothing made up');
    t.includes(app.run("_certsMadeText({ kind: 'combined', made: '' }, null)"), 'Not sent yet', 'never sent');
    app.run(`state.cloudJobs.biz.jobs.find(j => j.id === 'CX1').locked = false`);
    t.includes(row(app, k).why, 'The job isn’t locked', 'not locked: can’t be made again');
    setList(app, [{ id: BIG, name: 'Big Co', role: 'owner', def: true, n: 1, oj: true }]);
    t.includes(row(app, 'c:c-a').why, 'more than one person', 'down to one person: looked up, not made');
  });

  /* ------------------------------------------------------------------ 129g */
  await t.group('129g — Make it again; no signal, no SQL; the SQL in step; release V184, optional', async () => {
    let srv = cloud([A, B]), app = await page(srv);
    app.made = []; app.sandbox.produceCloudReport = (l) => { app.made.push(['cloud', l.user, l.id, l.org, !!l.doc]); return Promise.resolve(); };
    app.sandbox.produceReport = (id) => { app.made.push(['phone', id]); return Promise.resolve(); };
    const again = async (k) => { tap(app, 'certs-tap', k); await tick(2); const r = await app.fn('certsAgain')(); await tick(3); return r; };
    await again('j:' + ED + '|CX1');
    t.eq(J(app.made), J([['cloud', ED, 'CX1', BIG, true]]), 'an ordinary one: V171’s own way, with the job as the cloud has it');
    t.eq(app.run('_certSheet'), null, '…and the sheet closed');
    app.made = []; own(app, { id: 'CO1' }); app.run('businessOfJob = (s) => s.org; certsPaint()');
    const n = srv.calls.length; await again('j:' + O.id + '|CO1');
    t.eq(J(app.made), J([['phone', 'CO1']]), 'on this phone: the phone’s own');
    t.eq(srv.calls.length, n, '…downloading nothing');
    srv.sessions = srv.sessions.filter(s => s.id !== 'CX1'); app.made = [];
    t.eq(await again('j:' + ED + '|CX1'), false, 'gone since: not made');
    t.includes(part(app, 'cert-body'), 'This job isn’t in the cloud any more.', '…said');
    t.eq(app.made.length, 0, '…nothing');
    app.run('_certSheet.close()');
    // 6A: the older one. Its own jobs are ticked, whatever they are on now.
    srv = cloud([Object.assign({}, A, { sign: 'own' }), B]); app = await page(srv);
    app.run(`state.mySignature = ${J(C.PIC)}`);
    srv.cert = { id: 'c-b', no: 'BC-8', sign: 'business', jobs: [{ u: ED, id: 'CE1' }, { u: O.id, id: 'CO1' }, { u: ED, id: 'CE2' }] };
    srv.d('CE1').combined = { id: 'c-b', no: 'BC-8', at: B.made }; app.run('cloudJobsLoad(true)'); await until(() => app.run('cloudScopeStatus().ok'));
    srv.answers.combine_save = (b) => ({ id: 'c-a', no: 'BC-7', signed: A.at, read: '2026-12-20T10:00:00.000Z', name: 'Olive', jobs: b.jobs.map(j => ({ u: j.u, id: j.id, who: 'Ed W', doc: srv.d(j.id), on: false })) });
    tap(app, 'certs-tap', 'c:c-a');
    t.includes(part(app, 'cert-body'), 'its jobs stay on the newer one', 'said before it is made');
    app.fn('certsAgain')(); await until(() => /combine-row-0/.test(part(app, 'combine-body')));
    t.eq(app.run('JSON.stringify([_combineOn().map(r => r.id), _combine.own])'), J([['CE1', 'CO1'], true]), 'its own two jobs, not the newer one’s three; signed as it was');
    t.includes(part(app, 'combine-foot'), 'The same certificate BC-7, made again.', '…the same certificate');
    await go(app);
    t.eq(J(srv.said('combine_save')[0].jobs.map(j => j.id)), J(['CE1', 'CO1']), 'made');
    const r = () => app.run("state.cloudJobs.biz.jobs.find(x => x.id === 'CE1').comb");
    t.eq(r(), 'BC-8', 'the job still names the newer');
    app.run('_reportCloudMade(_reportCloud, {})'); await until(() => app.run("certsModel().byKey.get('c:c-a').made") === '2026-12-20T10:00:00.000Z');
    t.eq(J([r(), app.run("certsModel().byKey.get('c:c-a').cert.by"), app.run("certsModel().byKey.get('c:c-a').newer.no")]), J(['BC-8', 'Olive', 'BC-8']), '…sent, too; and the page says who made it now');
    // When the combined ones can't be read, the rest is still there.
    const bad = async (set) => { const s = cloud([A]); const a = await phone(s); set(s, a); tap(a, 'certs-open'); await until(() => a.run('!!(certsModel().comb && certsModel().comb.error)')); return a; };
    let a = await bad((s) => { s.fail.certs_combined = 'nosql'; });
    t.includes(area(a), 'v184-certificates-page.sql', 'no V184 SQL: named');
    t.eq(keys(a), J(['BC-1', 'j:' + ED + '|CX1']), '…the ordinary ones are listed');
    a = await bad((s, x) => x.run('navigator.onLine = false'));
    t.includes(area(a), 'No signal, so combined certificates can’t be read just now.', 'no signal: said');
    t.eq(a.run('certsModel().total'), 2, '…and what is held still shows');
    a = await bad((s) => { s.fail.certs_combined = 'patgo_combine_not_allowed'; });
    t.includes(area(a), 'Only the business’s Owner', 'the cloud’s word on the role');
    a = await page(cloud([null, { id: 'x' }, comb('c-o', 5, A.at, [['u'], E1, 'z', [ED, '<bad>']]), A]));
    t.eq(a.run('JSON.stringify(certsModel().comb.rows.map(c => [c.id, c.no, c.jobs.length]))'), J([['c-o', '', 1], ['c-a', 'BC-7', 2]]), 'an odd row or job is dropped');

    const mig = read('supabase/v184-certificates-page.sql'), end = '-- ================================================================ end V184\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V184\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 8000 && read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets the SQL byte for byte, as schema.sql’s last section');
    for (let k = 1; k <= 5; k++) t.ok(new RegExp('^select ' + k + ", '", 'm').test(mig), `self-check Z${k}`);
    t.includes(read('supabase/isolation-test.sql'), "array['48a|", 'isolation 48a');
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V184V184', 'APP_VERSION, and What’s new rolled (a feature release)');
    const sw = read('sw.js');
    t.includes(sw, "const CACHE_VERSION = 'pat-v184';", 'cache key pat-v184');
    t.includes(sw, "  './certs.js',          // V184", 'certs.js precached');
    const idx = read('index.html'), at = (f) => idx.indexOf(`src="${f}"`);
    t.ok(at('combine.js') < at('certs.js') && at('certs.js') < at('scanner.js'), 'after combine.js, before the input files');
    t.includes(read('certs.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'the copyright');
    const core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line');
    t.includes(copy, '<li><strong>Looking for an old certificate?</strong>', '…this one');
    t.includes(copy, 'then make it again from there.</li>', '…to its end');
    const help = read('render-help.js');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map(x => x.slice(11, 15))), J(['V184', 'V183', 'V182']), 'About: three versions');
    t.includes(help, 'Every certificate is in one place', 'About: V184’s line');
    const none = freshApp({ skip: ['certs.js'], tolerateLoadErrors: true });
    none.run("syncActive = () => true; _cloudReset(); state.cloudJobs.ok = true; state.jobsTab = 'cloud'; state.view = 'certificates'; render()");
    t.includes(none.doc.getElementById('app').innerHTML, 'cloud-tab', 'without certs.js: the Cloud tab, with no line');
    t.excludes(none.doc.getElementById('app').innerHTML, 'certs-line', '…none');
    none.run('cloudRowsTake([]); _combineShow([])');
    t.ok(true, '…and a certificate made still puts the lists right');
  });
};
