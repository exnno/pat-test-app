/* PATGo harness — group 128: V183, the combined certificate.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R92 (19 Dec, Peter — 0A 1A 2A 3B 4A 5A 6A 7B 8B, 9A 10A 11A).

     128a  asset numbers: order, every run, gaps shown, numbers with letters and noughts, none at
           all; the same number twice (8B 10A).
     128b  the button and the sheet: who, in what business; the job opened is on and stays on; an
           open job can't be ticked; alone; the same jobs or different ones (1A 2A 5A).
     128c  making it: one call, exactly what is sent; what is printed is what the cloud answered;
           nothing kept on the phone; sent → combine_made with when the jobs were READ.
     128d  when it can't be: refusals name the job; twice lists the items; no signal, no SQL, no
           PDF engine (asked before a number is taken), closed half way.
     128e  signed by the maker (9A): saved, or drawn first; cancelled says so.
     128f  on the jobs: the line, out of date when corrected, relocked or unlocked; the cloud rows;
           Needs certificate; paperwork done.
     128g  the PDF, from the real engine; the SQL in step, Y1–Y6, isolation 47a.
     128h  release: V183, cache, What's new, About; without combine.js everything else works.

   ⚠ The database's side was proved in a real Postgres 16 with a Supabase stand-in: the whole
   schema.sql twice; V182.1's schema + the migration twice; a scenario each way; broken copies;
   two people at once. */

'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const K = require('./103-v164.js').kit;
const { O, ED, BIG, ONE, tap, openCloud, openBig, until, json } = K;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const PIC = 'data:image/png;base64,iVBORw0KGgo=';
const T1 = { make: 'Seaward', model: 'Apollo', calDate: '2026-02-02', calCertNo: 'CAL-1', calDue: '2027-02-02' };
const SITE = 'Acme Ltd — Unit 4';
const it = (n, x) => Object.assign({ id: 'i' + n, assetNo: String(n), itemType: 'Kettle', location: 'Bay ' + n, result: 'pass' }, x);

// 103's team at one site: Eddie (two, one open), Olive, and a site of its own.
function cloud() {
  const srv = K.cloud();
  srv.add(ED, BIG, 'CE1', { site: SITE, date: '2026-12-14', engineer: 'Ed W', locked: true, lockedAt: '2026-12-14T16:00:00.000Z', tester: T1, notes: 'Server room shut', items: [it(100), it(101), it(103)] });
  srv.add(O.id, BIG, 'CO1', { site: SITE, date: '2026-12-16', engineer: 'Olive', locked: true, lockedAt: '2026-12-16T16:00:00.000Z', tester: Object.assign({}, T1, { make: 'Metrel' }), certNo: 'BC-1', items: [it(102, { result: 'fail', notes: 'Cracked' })] });
  srv.add(ED, BIG, 'CE2', { site: SITE, date: '2026-12-17', locked: false, items: [it(200)] });
  srv.add(ED, BIG, 'CX1', { site: 'Elsewhere', date: '2026-12-01', locked: true, tester: T1, items: [it(1)] });
  srv.rs = { enabled: true, certEnabled: true, certPrefix: 'BC-{year}-', certPadding: 3, companyName: 'Big Co', signature: PIC, declaration: true, showPhotos: false };
  srv.rpc = []; srv.fail = {}; srv.cert = null; srv.canMake = true;
  const at = (u, id) => srv.sessions.find(s => s.user_id === u && s.id === id);
  srv.answers = {
    combine_list: (b) => ({ site: at(b.holder, b.job).doc.site, cert: srv.cert, rows: srv.sessions.filter(s => s.org_id === BIG && s.doc.site === at(b.holder, b.job).doc.site)
      .map(s => ({ user: s.user_id, id: s.id, date: s.doc.date, name: null, who: s.doc.engineer || 'Eddie', items: s.doc.items.length, fails: 0, locked: s.doc.locked, cert: s.doc.certNo || null, comb: null })) }),
    combine_save: (b) => {
      const jobs = b.jobs.map(j => ({ u: j.u, id: j.id, who: at(j.u, j.id).doc.engineer || 'Eddie', doc: at(j.u, j.id).doc }));
      return b.looking ? { jobs } : { id: 'c0c0c0c0-0000-4000-8000-000000000001', no: b.numbered ? b.prefix + '041' : null, signed: '2026-12-20T10:00:00+00:00', read: '2026-12-20T10:00:01.5+00:00', name: 'Olive', jobs };
    },
    combine_made: () => true,
    business_cert: () => [{ settings: srv.rs, next_no: 41, updated_at: '2026-12-18T10:00:00+00:00', can_edit: true, can_make: srv.canMake, solo: false }],
  };
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const fn = (/\/rest\/v1\/rpc\/(combine_\w+|business_cert)$/.exec(String(url).split('?')[0]) || [])[1];
    if (!fn) return base(url, init);
    const b = JSON.parse(init.body); srv.rpc.push({ fn, b });
    const f = typeof srv.fail[fn] === 'function' ? srv.fail[fn](b) : srv.fail[fn];
    if (f) return json(f === 'nosql' ? { code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache`, details: null, hint: null } : { code: 'P0001', message: f, details: null, hint: null }, 400);
    return json(srv.answers[fn](b));
  };
  srv.said = (fn) => srv.rpc.filter(c => c.fn === fn).map(c => c.b);
  return srv;
}
async function phone(srv, key = ED + '|CE1', list) {
  const app = K.phone(srv, list);
  app.built = []; app.opened = []; app.info = [];
  const sb = app.sandbox;
  sb.reportEngineReady = () => true;
  sb.buildReportDoc = (s, ph) => { app.built.push({ s: JSON.parse(J(s)), rs: JSON.parse(J(app.fn('reportRs')())), cloud: JSON.parse(app.run('JSON.stringify(_reportCloud)')), ph }); return { pdf: 1 }; };
  sb.openReportPreview = (d, s) => { app.opened.push(s.id); };
  sb.openInfoSheet = (o) => { app.info.push(o); };
  app.run('planGate = () => true');
  await openCloud(app); await openBig(app);
  if (key) { tap(app, 'cloud-tap', key); await until(() => app.state().cloudLook && !app.state().cloudLook.loading); }
  return app;
}
const part = (app, id) => { const e = app.doc.getElementById(id); return e ? e.innerHTML : ''; };
const act = (app, a, arg) => app.fn('combineTap')(a, arg);
async function sheet(app) { await app.run('combineOpen(state.cloudLook)'); await tick(3); }
async function go(app) { const r = await app.fn('combineGo')(); await tick(5); return r; }
const K1 = ED + '/CE1', K2 = O.id + '/CO1', K3 = ED + '/CE2';
const snap = (app) => { const o = {}; for (let i = 0; i < app.storage.length; i++) { const k = app.storage.key(i); o[k] = app.storage.getItem(k); } return J(o); };

// The words on each page of a real PDF.
function engine(rs) {
  const app = freshApp();
  for (const k of ['Blob', 'TextEncoder', 'TextDecoder', 'URL', 'atob', 'btoa']) app.sandbox[k] = globalThis[k];
  app.run(read('jspdf.umd.min.js')); app.run(read('jspdf.plugin.autotable.min.js'));
  app.run(`state.reportSettings = normaliseReportSettings(Object.assign({}, state.reportSettings, ${J(Object.assign({ enabled: true, certEnabled: true, companyName: 'Big Co', showEngineer: true, showInstrument: true, showCalibration: true,
    retestEnabled: true, retestMonths: 12, declaration: true, declarationText: 'ZZDECLARED', showFails: true, showRemedial: false, showPhotos: false }, rs))}))`);
  return app;
}
function pages(app, jobs, o) {
  const raw = app.run(`(() => { const d = buildReportDoc(combineMerge(${J(jobs)}, Object.assign({ id: 'q', no: 'BC-41', signed: '2026-12-20T10:00:00Z', sig: '', own: false, by: 'Big Co' }, ${J(o || {})})), null); return d.output(); })()`);
  const out = []; let at = 0;
  for (;;) {
    const a = raw.indexOf('stream\n', at); if (a < 0) break;
    const b = raw.indexOf('endstream', a); at = b + 9;
    let s = ''; try { s = zlib.inflateSync(Buffer.from(raw.slice(a + 7, b), 'latin1')).toString('latin1'); } catch (e) { continue; }
    if (/ Tf|Tj/.test(s)) out.push(Array.from(s.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)).map(m => m[1].replace(/\\([()\\])/g, '$1')).join('\n'));
  }
  return out;
}
const job = (who, date, items, x) => ({ u: who, id: who + date, who, doc: Object.assign({ site: SITE, date, items, tester: T1, locked: true }, x) });
const R = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => it(a + i));

module.exports = async function () {
  /* ------------------------------------------------------------------ 128a */
  await t.group('128a — asset numbers: order, every run, gaps shown; the same number twice (8B 10A)', () => {
    const app = freshApp();
    const runs = (l) => J(app.fn('combineRuns')(l.map(n => ({ assetNo: n, itemType: 'Lamp' }))));
    t.eq(runs(['101', '100', 102, '650', '651', '702']), J(['100 to 102', '650 to 651', '702']), 'every run, in order');
    t.eq(runs(['100', '102']), J(['100', '102']), 'a gap always shows');
    t.eq(runs(['A2', 'A1', 'B3', 'a3']), J(['A1 to a3', 'B3']), 'by the letters before, whatever the capitals');
    t.eq(runs(['A1', 'B2']), J(['A1', 'B2']), 'other letters: never one run');
    t.eq(runs(['098', '099', '100']), J(['098 to 100']), 'noughts in front, same length');
    t.eq(runs(['9', '10', '99', '100']), J(['9 to 10', '99 to 100']), 'no noughts: 9 then 10');
    t.eq(runs(['0100', '101']), J(['0100', '101']), '0100 and 101 are different stickers');
    t.eq(runs(['KETTLE', '', '5']), J(['5', 'KETTLE', 'Lamp (no number)']), 'no digits, or no number: named one by one');
    t.eq(runs(['12345678901234567890', '12345678901234567891']), J(['12345678901234567890 to 12345678901234567891']), 'a long barcode');
    const tw = app.fn('combineTwice')([{ who: 'Ed', doc: { items: [it(7), { assetNo: '', itemType: 'A' }, { assetNo: 'x 1' }] } }, { who: 'Cath', doc: { items: [{ assetNo: ' 7 ', itemType: 'Lamp' }, { assetNo: '', itemType: 'B' }, { assetNo: 'X  1', itemType: 'Fan' }] } }]);
    t.eq(J(tw), J([{ asset: '7', at: ['Ed: Kettle, Bay 7', 'Cath: Lamp'] }, { asset: 'x 1', at: ['Ed: Item', 'Cath: Fan'] }]), 'twice: spaces and capitals aside; no number is never twice');
  });

  /* ------------------------------------------------------------------ 128b */
  await t.group('128b — the button and the sheet: who may, which jobs, the same certificate or a new one (1A 2A 5A)', async () => {
    const srv = cloud(), app = await phone(srv);
    t.includes(part(app, 'cloud-look-body'), 'id="combine-btn"', 'the Owner, a locked job in a team: offered');
    app.run("state.cloudLook.doc.locked = false; renderCloudLookBody(state.cloudLook)");
    t.excludes(part(app, 'cloud-look-body'), 'combine-btn', 'not locked: not offered');
    t.eq(app.run('combineMay(state.cloudLook)'), false, '…nor opened any other way');
    app.run("state.cloudLook.doc.locked = true");
    const may = (role, n) => { app.run(`localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: 1, list: [{ id: BIG, name: 'Big Co', role, def: true, n }] }))})`); return app.run('combineMay(state.cloudLook)'); };
    t.eq(J([may('engineer', 3), may('owner', 1), may('team_leader', 3), may('office', 3), may('owner', 3)]), J([false, false, true, true, true]), 'an Engineer, or a business of one: no; Team leader, Office, Owner: yes');
    app.run(`localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: 1, list: [{ id: ONE, name: 'One Ltd', role: 'owner', def: true, n: 1 }] }))})`);
    t.eq(app.run(`combineMay({ row: { mine: true }, jobOrg: ${J(ONE)}, doc: { locked: true } })`), false, 'a sole trader’s own job: no');
    may('owner', 3);
    const body = app.doc.getElementById('cloud-look-body'), b = app.doc.createElement('button'); b.dataset.look = 'combine';
    body.dispatchEvent({ type: 'click', target: b });
    await until(() => /combine-row-0/.test(part(app, 'combine-body')));
    t.eq(J(srv.said('combine_list')), J([{ holder: ED, job: 'CE1', org: BIG }]), 'the tap reads the jobs at that job’s site');
    let h = part(app, 'combine-body');
    t.eq((h.match(/class="jm-row/g) || []).length, 3, 'three there; the job elsewhere isn’t');
    t.includes(h, 'Unit 4', 'the site is named');
    t.includes(h, 'Not locked yet', 'the open one says so');
    const on = () => app.run('JSON.stringify(_combineOn().map(r => r.key))');
    t.eq(on(), J([K1]), 'the job opened is on');
    t.includes(part(app, 'combine-foot'), 'Tick at least two jobs.', 'one isn’t enough');
    t.includes(part(app, 'combine-foot'), 'disabled', '…and can’t be made');
    act(app, 'row', K1); act(app, 'row', K3);
    t.eq(on(), J([K1]), 'it can’t come off, and an open job can’t go on');
    act(app, 'row', K2);
    t.eq(on(), J([K1, K2]), 'a locked one ticks');
    t.includes(part(app, 'combine-foot'), '2 jobs, 4 items. It takes the next certificate number.', 'what will be made');
    t.includes(part(app, 'combine-body'), 'Big Co’s signature prints.', 'signed by the business to start (7B)');
    act(app, 'row', K2); t.eq(on(), J([K1]), '…and off again');
    app.run('_combine.close()');
    t.eq(app.run('_combine'), null, 'closed: forgotten');
    srv.cert = { id: 'c1', no: 'BC-7', sign: 'own', jobs: [{ u: ED, id: 'CE1' }, { u: O.id, id: 'CO1' }] };
    await sheet(app);
    t.eq(on(), J([K1, K2]), 'already on one: its jobs are ticked');
    t.includes(part(app, 'combine-foot'), 'The same certificate BC-7, made again.', '…the same certificate');
    t.eq(app.run('_combine.own'), true, '…signed the way it was');
    act(app, 'row', K2); app.run(`_combine.rows[2].locked = true`); act(app, 'row', K3);
    t.includes(part(app, 'combine-foot'), 'Different jobs from certificate BC-7, so it’s a new certificate with its own number.', 'other jobs: a new one, said');
    app.run('_combine.close()');
    srv.cert.jobs.push({ u: ED, id: 'GONE' });
    await sheet(app);
    t.includes(part(app, 'combine-foot'), 'One job on it has since been unlocked, deleted or changed site.', 'one of its jobs gone: said');
    app.run('_combine.close()');
    const solo = await phone(cloud(), ED + '|CX1'); await sheet(solo);
    t.includes(part(solo, 'combine-body'), 'This is the only job at this client and site', 'alone there: said');
  });

  /* ------------------------------------------------------------------ 128c */
  await t.group('128c — making it: what is sent, what is printed, nothing kept; sent → told when the jobs were read', async () => {
    const srv = cloud(), app = await phone(srv);
    await sheet(app); act(app, 'row', K2);
    const before = snap(app), held = app.state().sessions.length;
    t.eq(await go(app), true, 'made');
    t.eq(J(srv.said('combine_save')), J([{ org: BIG, jobs: [{ u: ED, id: 'CE1' }, { u: O.id, id: 'CO1' }], prefix: 'BC-2026-', pad: 3, numbered: true, own: false, looking: false }]), 'one call, exactly that');
    const m = app.built[0], s = m.s;
    t.eq(J(s.items.map(i => i.assetNo)), J(['100', '101', '102', '103']), 'one list, in asset number order (3B)');
    t.eq(J(s.items.map(i => i.id)), J(['0:i100', '0:i101', '1:i102', '0:i103']), 'each item’s id carries its job');
    t.eq(J(s.combo.groups.map(g => [g.who, g.runs, g.tester.name])), J([['Ed W', ['100 to 101', '103'], 'Seaward Apollo'], ['Olive', ['102'], 'Metrel Apollo']]), 'each engineer’s runs, and their tester');
    t.eq(J([s.certNo, s.combo.from, s.combo.to, s.date, s.combo.by, s.combo.sig]), J(['BC-2026-041', '2026-12-14', '2026-12-16', '2026-12-16', 'Big Co', PIC]), 'its own number; first date to last; the business signs');
    t.eq(m.rs.companyName, 'Big Co', 'the business’s settings');
    t.eq(J(app.opened), J([s.id]), 'the preview opens');
    t.eq(snap(app), before, 'nothing kept in this phone’s storage');
    t.eq(app.state().sessions.length, held, '…nor its jobs');
    t.notOk(app.state().sessions.some(x => x.combined), '…nor a mark on them here');
    app.run('_reportCloudMade(_reportCloud, {})'); await until(() => srv.said('combine_made').length);
    t.eq(J(srv.said('combine_made')), J([{ cert: 'c0c0c0c0-0000-4000-8000-000000000001', at: '2026-12-20T10:00:01.5+00:00' }]), 'sent: told, with when the jobs were read');
    // Photos: each job's own, matched to the merged items.
    app.run(`syncCloudJobPhotos = (u, id) => Promise.resolve({ ok: true, photos: [{ id: 'p' + id, item: id === 'CE1' ? 'i100' : 'i102', thumb: false }] }); syncCloudLookPhoto = (u, p) => Promise.resolve(u + p)`);
    t.eq(J(await app.run('_reportCloudPhotoRecords(_reportCloud)')), J([{ itemId: '0:i100', blob: ED + 'pCE1' }, { itemId: '1:i102', blob: O.id + 'pCO1' }]), 'the photos of both jobs, each by its own person');
    // Two jobs by the same person with the same tester are one line.
    const g = app.fn('combineMerge')([job('Ed', '2026-12-14', R(1, 2)), job('Ed', '2026-12-15', R(3, 4)), job('Ed', '2026-12-16', R(5, 5), { tester: Object.assign({}, T1, { calCertNo: 'CAL-2' }) })], { id: 'x' }).combo.groups;
    t.eq(J(g.map(x => x.runs)), J([['1 to 4'], ['5']]), 'same person, same tester: one line; another tester: its own');
    const off = cloud(); off.rs.certEnabled = false;
    const a2 = await phone(off); await sheet(a2); act(a2, 'row', K2); await go(a2);
    t.eq(off.said('combine_save')[0].numbered, false, 'numbers switched off: none taken');
  });

  /* ------------------------------------------------------------------ 128d */
  await t.group('128d — when it can’t be made: each said, the job named, nothing built', async () => {
    const tryIt = async (f, set) => {
      const srv = cloud(); Object.assign(srv.fail, f); if (set) set(srv);
      const app = await phone(srv); await sheet(app);
      if (app.run('!!(_combine && _combine.rows.length)')) { act(app, 'row', K2); await go(app); }
      t.eq(app.built.length, 0, 'nothing built');
      return { h: part(app, 'combine-body'), app, srv };
    };
    let r = await tryIt({ combine_save: 'patgo_combine_unlocked:2' });
    t.includes(r.h, 'Olive’s job of 16/12/2026 has been unlocked.', 'unlocked since: which job');
    t.excludes(part(r.app, 'combine-foot'), 'disabled', '…and it can be tried again');
    r = await tryIt({ combine_save: 'patgo_combine_tester:1' });
    t.includes(r.h, 'Ed W’s job of 14/12/2026 was locked before PATGo kept the tester', 'no tester: whose');
    r = await tryIt({ combine_save: (b) => b.looking ? '' : 'patgo_combine_twice' }, (s) => { s.sessions.find(x => x.id === 'CO1').doc.items.push(it(101, { itemType: 'Fan' })); });
    t.includes(r.h, '<strong>101</strong>: Ed W: Kettle, Bay 101; Olive: Fan, Bay 101', 'twice: the number and both items (8B)');
    t.eq(J(r.srv.said('combine_save').map(b => b.looking)), J([false, true]), '…by a look that writes nothing');
    r = await tryIt({ combine_save: 'patgo_plan_locked: x' });
    t.includes(r.h, 'plan has ended', 'the plan ended');
    r = await tryIt({ combine_list: 'nosql' });
    t.includes(r.h, 'v183-combined-certificates.sql', 'no V183 SQL: named');
    r = await tryIt({ combine_list: 'patgo_combine_nosite' });
    t.includes(r.h, 'This job has no site', 'no site');
    r = await tryIt({}, (s) => { s.canMake = false; });
    t.includes(r.h, 'Only the business’s Owner', 'the cloud’s word on the role');
    r = await tryIt({}, (s) => { s.rs.enabled = false; });
    t.includes(r.h, 'Certificates are switched off for Big Co', 'switched off');
    let srv = cloud(), app = await phone(srv);
    await sheet(app); act(app, 'row', K2);
    app.run('navigator.onLine = false'); await go(app); app.run('navigator.onLine = true');
    t.includes(part(app, 'combine-body'), 'You need a signal for this.', 'no signal');
    app.sandbox.reportEngineReady = () => false; app.sandbox.loadReportEngine = () => Promise.reject(new Error('x'));
    srv.rpc = []; await go(app);
    t.includes(part(app, 'combine-body'), 'The PDF engine didn’t load', 'no PDF engine: said');
    t.eq(srv.said('combine_save').length, 0, '…before a number is taken');
    app.sandbox.reportEngineReady = () => true;
    app.sandbox.buildReportDoc = () => { throw new Error('zz'); };
    await go(app);
    t.includes(part(app, 'combine-body'), 'Its number, BC-2026-041, is kept', 'it wouldn’t build: the number is kept');
    t.eq(app.run('_reportCloud === null && _reportRsUse === null'), true, '…and nothing left set for the next certificate');
    app.sandbox.buildReportDoc = () => ({ pdf: 1 });
    const p = app.fn('combineGo')(); app.run('_combine.close()'); await p;
    t.eq(app.opened.length, 0, 'closed half way: no preview appears');
  });

  /* ------------------------------------------------------------------ 128e */
  await t.group('128e — signed by the person making it (9A)', async () => {
    const srv = cloud(), app = await phone(srv);
    app.run(`state.mySignature = ${J(PIC)}`);
    await sheet(app); act(app, 'row', K2); act(app, 'own');
    t.includes(part(app, 'combine-body'), 'Your signature from Settings prints', 'said');
    await go(app);
    t.eq(srv.said('combine_save')[0].own, true, 'the cloud is told');
    t.eq(J([app.built[0].s.combo.sig, app.built[0].s.combo.by, app.built[0].s.combo.own]), J([PIC, 'Olive', true]), 'theirs, with their name');
    app.run("state.mySignature = ''"); await until(() => app.state().cloudLook && !app.state().cloudLook.loading);
    await sheet(app); act(app, 'row', K2); act(app, 'own');
    t.includes(part(app, 'combine-body'), 'You haven’t added a signature yet.', 'none saved: said');
    await go(app);
    t.eq(app.state().signaturePadOpen, true, 'it is drawn first');
    t.eq(srv.said('combine_save').length, 1, '…and nothing made yet');
    app.fn('signPadCancel')();
    t.eq(app.toasts[app.toasts.length - 1], 'The certificate wasn’t made', 'cancelled: the right words');
    tap(app, 'cloud-tap', ED + '|CE1'); await until(() => app.state().cloudLook && !app.state().cloudLook.loading);
    await sheet(app); act(app, 'row', K2); act(app, 'own'); await go(app);
    app.run(`signFromSource = () => ${J(PIC)}; signPadSave({ width: 1, height: 1 })`);
    await until(() => app.built.length === 2);
    t.eq(app.built.length, 2, 'drawn: made straight away');
    t.eq(app.built[1].s.combo.sig, PIC, '…with it');
    app.fn('signPadOpen')(() => {}); app.fn('signPadCancel')();
    t.eq(app.toasts[app.toasts.length - 1], 'The job isn’t locked yet', 'a lock’s own words are as they were');
  });

  /* ------------------------------------------------------------------ 128f */
  await t.group('128f — on the jobs: which certificate, and when it is out of date (4A 5A)', async () => {
    const app = freshApp();
    const doc = (x, c) => Object.assign({ locked: true, lockedAt: '2026-12-14T10:00:00Z', items: [], combined: Object.assign({ id: 'c', no: 'BC-7', at: '2026-12-15T10:00:00.000Z', name: 'Olive', role: 'owner' }, c) }, x);
    const st = (d) => app.fn('jobCombinedStale')(d), txt = (d) => app.fn('combineJobText')(d);
    t.eq(J([st(doc()), st(doc({ correctedAt: '2026-12-16T10:00:00Z' })), st(doc({ correctedAt: '2026-12-14T10:00:00Z' })), st(doc({ lockedAt: '2026-12-16T10:00:00Z' })), st(doc({ locked: false })), st({ locked: true })]),
      J([false, true, false, true, true, false]), 'corrected since, locked again since, or open: out of date');
    t.includes(txt(doc()), 'On combined certificate BC-7, made by Olive (Owner)', 'the line');
    t.excludes(txt(doc()), 'changed since', '…nothing more while it is current');
    t.includes(txt(doc({ correctedAt: '2026-12-16T10:00:00Z' })), 'This job has changed since: make it again.', '…out of date: said');
    t.eq(txt(doc({}, { at: undefined })), 'On combined certificate BC-7, not sent yet.', 'numbered, not yet sent');
    t.eq(txt(doc({}, { no: null, at: undefined })), 'On a combined certificate, not sent yet.', 'numbers off');
    t.includes(app.fn('combineOverviewHTML')(doc({}, { no: '<b>' })), '&lt;b&gt;', 'only ever as text');
    const done = (d) => app.fn('jobPaperworkDone')(d);
    t.eq(J([done(doc()), done(doc({ correctedAt: '2026-12-16T10:00:00Z' })), done(doc({}, { at: undefined }))]), J([true, false, false]), 'paperwork done, until it is out of date; not before it is sent');
    app.run('businessCertHidden = () => true');
    t.includes(app.run("renderOverviewCertHTML({ locked: true, items: [] })"), 'the office makes its certificate', 'an engineer’s locked job: as before');
    t.eq(app.run("(() => { state.selectionMode = false; return renderOverviewCertHTML({ locked: true, items: [], combined: { at: '2026-12-15T10:00:00Z' } }); })()"), '', 'the engineer isn’t also told the office will make one');
    const srv = cloud(), b = (id) => srv.sessions.find(s => s.id === id).doc;
    const C = { id: 'c', no: 'BC-7', at: '2026-12-18T10:00:00.000Z' };
    b('CE1').combined = C; b('CX1').combined = C; b('CX1').correctedAt = '2026-12-19T10:00:00.000Z';
    const p = await phone(srv, '');
    const h = p.doc.getElementById('app').innerHTML;
    t.eq((h.match(/Combined BC-7/g) || []).length, 2, 'the cloud rows name it');
    t.eq((h.match(/combined certificate to make again/g) || []).length, 1, '…and the one that changed');
    tap(p, 'cloud-lockf', 'cert'); await tick(2);
    const rows = p.run("JSON.stringify(Array.from(cloudJobsModel().byId.keys()))");
    t.eq(rows, J([ED + '|CX1']), 'Needs certificate: not one on a current combined certificate, but one that changed (Olive’s has its own)');
    b('CO1').combined = C; b('CO1').lockedAt = '2026-12-19T10:00:00.000Z'; p.run('cloudJobsLoad(true)'); await until(() => p.state().cloudJobs.biz.ok);
    t.ok(p.run(`cloudJobsModel().byId.has('${O.id}|CO1')`), '…and one with its own certificate whose combined one is out of date');
    b('CO1').combined = undefined; p.run('cloudJobsLoad(true)'); await until(() => p.state().cloudJobs.biz.ok);
    tap(p, 'cloud-lockf', 'cert'); p.run("cloudJobsSearch('bc-7')");
    t.eq(p.run('cloudJobsModel().shown'), 2, 'found by its number');
    t.includes(read('render-review.js'), "${typeof combineOverviewHTML === 'function' ? combineOverviewHTML(sess) : ''}", 'on the engineer’s Overview');
    t.includes(read('sync.js'), 'sig: 1, combined: 1 }', 'two phones: not listed as a difference');
  });

  /* ------------------------------------------------------------------ 128g */
  await t.group('128g — the certificate itself, from the real PDF engine; the SQL in step; isolation 47a', () => {
    const app = engine({});
    const two = [job('Ed W', '2026-12-14', R(100, 139), { notes: 'Server room shut' }), job('Cath', '2026-12-16', [it(140, { result: 'fail', notes: 'Cracked' }), it(702)])];
    let p = pages(app, two), all = p.join('\n');
    for (const w of ['Certificate no:', 'BC-41', 'Acme Ltd', 'Unit 4', '14/12/2026 to 16/12/2026', 'December 2027', 'Engineers and test equipment', '100 to 139', '140, 702', 'Seaward Apollo', 'Cert CAL-1', 'Due 02/02/2027', 'Ed W: Server room shut', 'ZZDECLARED', 'Big Co', 'Date: 20/12/2026']) t.includes(all, w, w);
    t.includes(p[0], 'Items tested\n42\nPassed\n41\nFailed\n1', 'the three figures');
    t.eq((all.match(/^Ed W$/gm) || []).length, 1, 'an engineer is named once, not on every row (3B)');
    t.ok(p.slice(1).every(x => x.includes('Acme Ltd, Unit 4') && x.includes('Certificate BC-41')), 'the client and number at the top of every later page');
    t.excludes(p[0], 'Certificate BC-41', '…not the first');
    t.ok(p.every((x, i) => x.includes(`Page ${i + 1} of ${p.length}`)), 'every page is numbered');
    // A signature never alone, wherever the register happens to end.
    const bad = [];
    for (let n = 10; n <= 64; n += 1) {
      const q = pages(app, [job('Ed', '2026-12-14', R(100, 99 + n)), job('Cath', '2026-12-14', [it(500)])]);
      const on = q.filter(x => x.includes('Signed: ___'));
      if (on.length !== 1 || !/^Bay \d+$/m.test(on[0]) || (q.join('\n').match(/^Bay \d+$/gm) || []).length !== n + 1) bad.push(n);
    }
    t.eq(J(bad), '[]', 'for 11 to 65 items: signed once, with rows of the list above it, and no row lost or doubled');
    const odd = [job('Ed', '2026-12-14', R(1, 26).map(x => it(Number(x.assetNo) * 2))), job('Cath', '2026-12-14', R(1, 3).map(x => it(Number(x.assetNo) * 2 + 1)))];
    p = pages(app, odd);
    t.includes(p[0], 'Listed on the last page', 'too many runs to read');
    t.includes(p[p.length - 1], 'Asset numbers tested by each engineer', '…listed at the end');
    t.includes(p[0], '3, 5, 7', '…the others where they were');
    const off = engine({ showEngineer: false, showInstrument: false, showCalibration: false, retestEnabled: false, certEnabled: false, declaration: false, showFails: false });
    all = pages(off, two).join('\n');
    for (const w of ['Cath', 'Seaward', 'CAL-1', 'Recommended retest', 'BC-41', 'Signed:', 'Cracked']) t.excludes(all, w, `the business’s settings: no ${w}`);
    t.includes(pages(engine({ showRemedial: true }), two).join('\n'), 'Remedial actions', 'the remedial section follows them too');
    const rd = pages(app, [job('Ed', '2026-12-14', [it(1, { readings: { class: 'I', earth: '0.1', insulation: '>299', leakage: '0.2' } })]), job('Cath', '2026-12-14', [it(2)])]).join('\n');
    t.includes(rd, '0.1', 'readings, when there are any');
    const mig = read('supabase/v183-combined-certificates.sql'), end = '-- ================================================================ end V183\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V183\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 8000 && read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets the SQL byte for byte, as schema.sql’s last section');
    for (let k = 1; k <= 6; k++) t.ok(new RegExp('^select ' + k + ", '", 'm').test(mig), `self-check Y${k}`);
    t.includes(read('supabase/isolation-test.sql'), "['47a|", 'isolation 47a');
  });

  /* ------------------------------------------------------------------ 128h */
  await t.group('128h — release: V183, cache pat-v183, What’s new one line, About V183 / V182 / V181; optional', async () => {
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION + WELCOME_VERSION'), 'V183V183', 'APP_VERSION, and What’s new rolled (a feature release)');
    const sw = read('sw.js');
    t.includes(sw, "const CACHE_VERSION = 'pat-v183';", 'cache key pat-v183');
    t.includes(sw, "  './combine.js',        // V183", 'combine.js precached');
    const idx = read('index.html'), at = (f) => idx.indexOf(`src="${f}"`);
    t.ok(at('sign.js') < at('combine.js') && at('report.js') < at('combine.js') && at('combine.js') < at('scanner.js'), 'after report.js and sign.js, before the input files');
    t.includes(read('combine.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'the copyright');
    const core = read('render-core.js'), a = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(a, core.indexOf('</ul>', a));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line');
    t.includes(copy, '<li><strong>Several engineers at one site?</strong>', '…this one');
    t.includes(copy, 'Working on your own, nothing changes.</li>', '…and who it isn’t for');
    const help = read('render-help.js');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map(x => x.slice(11, 15))), J(['V183', 'V182', 'V181']), 'About: three versions');
    t.includes(help, 'can go on one combined certificate. The Owner', 'About: V183’s line');
    // Without it: the look, the Overview and an ordinary certificate all work.
    const none = freshApp({ skip: ['combine.js'], tolerateLoadErrors: true });
    none.run("state.newForm = { name: '', site: 'S1', engineer: 'A', prefix: '', startNo: '1', show: true, clientId: '', siteId: '' }; createSession(); openSession(state.sessions[0].id); state.view = 'overview'; render();");
    t.includes(none.doc.getElementById('app').innerHTML, 'Job settings', 'without combine.js: the Overview opens');
    none.run("cloudLookFixState = () => ({ show: true, can: true, why: '' }); state.cloudLook = { row: { title: 'x', who: null }, doc: { items: [], locked: true }, user: 'u', id: 'i', org: '' }; openCloudLookSheet(state.cloudLook)");
    t.includes(none.doc.getElementById('cloud-look-body').innerHTML, 'cloud-cert-btn', '…the look still makes ordinary ones');
    t.excludes(none.doc.getElementById('cloud-look-body').innerHTML, 'combine-btn', '…with no button for this');
  });
};

module.exports.kit = { cloud };
