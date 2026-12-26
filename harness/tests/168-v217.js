/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   168 — V217: five known faults, and the database's own warnings (R115 4A 3A).
     168a  your own list: a site moved to another client keeps its jobs, whichever way it is moved.
     168b  a business's list: the same, from the cloud's rows.
     168c  a corrected site brings its links, and an engineer's own changes still go with it.
     168d  a combined certificate of jobs that call one site by two names.
     168e  a job that has left this device says what its certificate needs.
     168f  a business that makes no certificates: a Team leader's device is told.
     168g  the SQL in step.
     168h  release V217.
   ⚠ CANNOT PROVE: the SQL's answers (harness/rig/v217-scenarios.sql in a real Postgres did). */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const K = require('./103-v164.js').kit;
const P = require('./120-v176.js').kit;
const C = require('./128-v183.js').kit;
const { O, BIG, TWO, ONE, json, until } = K;
const { UNIT1, BETA } = P;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify, copy = (v) => JSON.parse(J(v));
const own = () => { const a = freshApp(); a.run(`state.clients = [{ id: 'c1', name: 'Acme', aka: ['acme ltd'] }, { id: 'c2', name: 'Bolt' }];
  state.sites = [{ id: 's1', clientId: 'c1', name: 'Depot', aka: ['old depot'], notes: 'Key 1' }, { id: 's2', clientId: 'c2', name: 'Yard' }]; state.sessions = []; state.reportSettings.enabled = true`); return a; };
const move = (a, id, to) => a.run(`state.clientsPage.assignDialog = { siteId: '${id}', name: ${J(to)}, clash: null }; commitSiteAssign()`);
const at = (a, line, x) => { const s = a.fn('siteForSession')(Object.assign({ site: line }, x)); return s ? s.id : null; };
const site = (a, id) => copy(a.state().sites.find((s) => s.id === id));

module.exports = async function run() {
  await t.group('168a — V217: your own list, a site moved', () => {
    let a = own(); move(a, 's1', 'Bolt');
    t.eq(J(site(a, 's1').under), J(['acme', 'acme ltd']), 'it keeps every name its old client went by'); t.eq(site(a, 's1').clientId, 'c2', '…and is the new one’s');
    t.eq(J([at(a, 'Acme — Depot'), at(a, 'ACME LTD —  Depot'), at(a, 'Acme — Old Depot'), at(a, 'Bolt — Depot')]), J(['s1', 's1', 's1', 's1']), 'its older jobs find it, however they were typed'); t.eq(at(a, 'Acme — Yard'), null, 'another site isn’t found by it'); t.eq(at(a, 'Other — Depot'), null, '…nor by a client it never had');
    a.run("state.clients[1].certNeed = 'no'"); t.eq(a.run("certNeedFinder()({ site: 'Acme — Depot' }).none"), 'said', 'its new client needs no certificates: its older jobs hear that too'); t.eq(a.run("certNeedFinder()({ site: 'Acme — Shop' }).need"), true, '…and no others');
    t.eq(J(a.fn('_syncRecordDoc')('site', a.state().sites[0]).under), J(['acme', 'acme ltd']), 'it goes to your other devices'); t.eq('under' in a.fn('_syncRecordDoc')('site', a.state().sites[1]), false, 'a site never moved is sent exactly as before'); a.run('save(); state.sites = loadSites()'); t.eq(J(site(a, 's1').under), J(['acme', 'acme ltd']), 'and is still there when PATGo reopens');
    t.eq(a.run("placeRenamed(state.sites[0], 'Depot 2').under.join()"), 'acme,acme ltd', 'a rename keeps them'); t.eq(at(a, 'Acme — Depot'), 's1', '…and still finds it');
    a.run("jobPlaceRefs('', 'Acme', 'Depot')"); t.eq(a.state().sites.length, 3, 'a new job typed the old way is a site of its own'); t.ok(at(a, 'Acme — Depot') !== 's1', '…which comes first');
    a = own(); move(a, 's1', 'Bolt'); move(a, 's1', 'Acme'); t.eq(J(site(a, 's1').under), J(['bolt']), 'moved back: only the other one is behind it');
    a = own(); a.run("state.sites.push({ id: 's9', clientId: '', name: 'Loose' })"); move(a, 's9', 'Bolt'); t.eq(J(site(a, 's9').under), J(['']), 'one that had no client'); t.eq(at(a, 'Loose'), 's9', '…found without one'); t.eq(J(a.fn('withPlaceLinks')({ id: 'x', name: 'X' }, { under: [7, null] })), J({ id: 'x', name: 'X' }), 'rubbish is dropped, and nothing kept when there is none');
    a = own(); a.run("state.sites[1].name = 'Depot'"); move(a, 's1', 'Bolt'); t.ok(a.state().clientsPage.assignDialog.clash, 'the new client has one of that name: asked'); a.run('resolveAssignMerge()'); t.eq(J([at(a, 'Acme — Depot'), at(a, 'Acme — Old Depot')]), J(['s2', 's2']), 'merged: its older jobs are the other one’s');
    a = own(); a.run("state.sites[1].name = 'Depot'"); move(a, 's1', 'Bolt'); a.run('resolveAssignKeepBoth()'); t.eq(J([at(a, 'Acme — Depot'), at(a, 'Bolt — Depot')]), J(['s1', 's2']), 'kept apart: each has its own');
    a = own(); move(a, 's1', 'Bolt'); a.run("tidyMergeOwn({ kind: 's', a: { id: 's2' }, b: { id: 's1' } }, 'a', {})"); t.eq(at(a, 'Acme — Depot'), 's2', 'tidied into another afterwards: still found');
    a = own(); a.run("state.clients = [state.clients[1]]"); move(a, 's1', 'Bolt'); t.eq('under' in site(a, 's1'), false, 'its old client already gone: nothing is made up');
  });

  await t.group('168b — V217: a business’s list', async () => {
    const srv = P.cloud(P.cloud().rows.map((r) => r.id === UNIT1 ? Object.assign({}, r, { c: BETA, un: ['acme ltd', 7] }) : r)), app = await P.phone(srv);
    const s = app.fn('siteForSession')({ site: 'Acme Ltd — Unit 1', businessId: BIG }); t.eq(s && s.id, UNIT1, 'a site moved in the cloud is found by its older jobs'); t.eq(app.fn('siteForSession')({ site: 'Someone — Unit 1', businessId: BIG }), null, '…and by no one else’s');
    const b = read('bugreport.js'); t.includes(b, '(r.un || []).forEach(add); });', 'the names are taken out of a problem report'); t.includes(b, 'x.under.forEach(add); });', '…your own list’s too');
  });

  await t.group('168c — V217: a corrected site', () => {
    const app = freshApp(), h = (d) => app.fn('syncHash')(app.fn('_syncCanonical')(d)), fold = (b, l, c, f) => { const r = app.fn('syncFoldCorrections')(l, c, h(b), !!f); return r && copy(r); };
    const base = { id: 'J1', site: 'Bolt — Unit 1', name: 'J', clientId: 'c1', siteId: 's1', locked: true, items: [{ id: 'a', assetNo: '1', result: 'pass' }, { id: 'b', assetNo: '2', result: 'pass' }] };
    const fix = (ch, k) => ({ at: '2026-12-2' + k + 'T10:00:00.000Z', by: 'x', name: 'Una', role: 'office', changes: ch });
    const cloud = Object.assign(copy(base), { site: 'Bolt — Unit 2', siteId: 's2', corrections: [fix([{ field: 'site', from: 'Bolt — Unit 1', to: 'Bolt — Unit 2', l: { c: 'c1', s: 's1' } }], 0)], correctedAt: '2026-12-20T10:00:00.000Z' });
    const mine = copy(base); mine.items[0].location = 'Shed'; let r = fold(base, mine, cloud); t.ok(r && r.doc, 'work done here meanwhile: nothing to ask'); t.eq(J([r.doc.site, r.doc.siteId, r.doc.items[0].location]), J(['Bolt — Unit 2', 's2', 'Shed']), 'the new site and its link, and this device’s work');
    const two = copy(cloud); two.site = 'Bolt'; two.clientId = 'c1'; two.siteId = ''; two.corrections.push(fix([{ field: 'site', from: 'Bolt — Unit 2', to: 'Bolt', l: { c: 'c1', s: 's2' } }], 1)); r = fold(base, mine, two); t.eq(J([r.doc.site, r.doc.siteId]), J(['Bolt', '']), 'corrected twice: where it ended');
    const bare = copy(base); delete bare.clientId; delete bare.siteId; const cb = copy(cloud); cb.corrections[0].changes[0].l = { c: null, s: null }; r = fold(bare, Object.assign(copy(bare), { name: 'K' }), cb); t.ok(r && r.doc, 'an old job that never had a link'); t.eq(r.doc.siteId, 's2', '…has one now');
    const odd = copy(cloud); odd.siteId = 's3'; odd.corrections[0].changes[0].l = { c: 'c1', s: 'elsewhere' }; t.eq(fold(base, mine, odd), null, 'a link that doesn’t add up: asked about, as before');
    const moved = copy(base); moved.site = 'Bolt — Unit 7'; moved.siteId = 's7'; t.eq(fold(base, moved, cloud).doc, null, 'the site changed here too: a question'); r = fold(base, moved, cloud, true); t.eq(J([r.doc.site, r.doc.siteId]), J(['Bolt — Unit 2', 's2']), '…answered with the office’s');
    const un = copy(app.fn('syncUndoCorrections')(moved, cloud, { id: 'me', name: 'Ed', role: 'engineer' })); t.eq(J([un.site, un.siteId]), J(['Bolt — Unit 7', 's7']), '…or with this device’s, its own link with it'); t.eq('l' in un.corrections[1].changes[0], false, 'the trail says only the site');
  });

  await t.group('168d — V217: one site, two names, one certificate', async () => {
    const srv = C.cloud(), list = srv.answers.combine_list, save = srv.answers.combine_save;
    srv.answers.combine_list = (b) => { const x = list(b); x.rows = x.rows.map((r) => r.id === 'CO1' ? Object.assign({}, r, { other: 'Acme Ltd — <HQ>' }) : r); return x; };
    srv.answers.combine_save = (b) => Object.assign(save(b), { site: 'Acme — The List’s Name' });
    const app = await C.phone(srv); await app.run('combineOpen(state.cloudLook)'); await tick(3);
    const body = C.part(app, 'combine-body'); t.includes(body, 'Called Acme Ltd — &lt;HQ&gt;', 'the job with the other name says so'); t.eq(body.split('Called ').length, 2, '…only that one');
    const took = []; app.sandbox.certsTake = (o, c) => took.push(c); C.act(app, 'row', O.id + '/CO1'); t.eq(await C.go(app), true, 'made');
    t.eq(app.built[0].s.site, 'Acme — The List’s Name', 'it prints the list’s name'); t.eq(took[0].site, 'Acme — The List’s Name', '…and the Certificates page has it');
    const old = C.cloud(), b = await C.phone(old); await b.run('combineOpen(state.cloudLook)'); await tick(3); C.act(b, 'row', O.id + '/CO1'); await C.go(b); t.eq(b.built[0].s.site, C.SITE, 'no V217 SQL: the first job’s, as before');
  });

  await t.group('168e — V217: a job that has left this device', async () => {
    const app = await K.phone(K.cloud()); await until(() => app.run("(state.cloud && state.cloud.status) || ''") === 'signed-in'); app.run('state.reportSettings.enabled = true; syncActive = () => true');
    const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const put = (x) => { app.run(`(() => { const s = Object.assign({ id: 'D1', site: 'Acme — Far', clientId: '', siteId: '', date: ${J(day(9))}, locked: true, lockedAt: '2026-01-01T10:00:00.000Z', items: [{ id: 'i', result: 'pass' }] }, ${J(x || {})}); state.sessions = []; _driftListSave({ u: _syncCurrentUserId(), jobs: [_driftSummary(s, todayISO())] }); state.cloudJobs = Object.assign({}, state.cloudJobs, { ok: false, jobs: [] }); })()`); return app.fn('driftGroupHTML')(); };
    const ONEB = { businessId: ONE };
    t.includes(put(ONEB), '> Needs certificate</span>', 'locked, and none made: it says so'); t.includes(put(Object.assign({ reportAt: '2026-01-02T10:00:00.000Z' }, ONEB)), '> Certificate made</span>', 'made with numbers off'); t.includes(put(Object.assign({ certNo: 'BT-7' }, ONEB)), 'Certificate BT-7', 'its number'); t.includes(put(Object.assign({ certNeed: 'no' }, ONEB)), 'No certificate needed', 'one that needs none'); t.excludes(put(Object.assign({}, ONEB, { locked: false })), 'cloud-cert', 'not locked: nothing');
    t.includes(put({ businessId: TWO }), '> Locked</span>', 'a firm I only test for: the office’s to make, so still Locked');
    put(ONEB); app.run("state.cloudJobs = Object.assign({}, state.cloudJobs, { ok: true, uid: _syncCurrentUserId(), jobs: [Object.assign({ id: 'D1', site: 'Acme — Far', org: '' }, _syncCertBits({ locked: true, certNo: 'BT-9', lk: '2026-01-01T10:00:00.000Z' }))] })"); t.includes(app.fn('driftGroupHTML')(), 'Certificate BT-9', 'made since, by somebody else: the cloud’s list says'); app.run("state.cloudJobs.uid = 'somebody-else'"); t.includes(app.fn('driftGroupHTML')(), '> Needs certificate</span>', '…never another account’s');
    put(ONEB); app.run("(() => { const l = _driftListLoad(); delete l.jobs[0].k; _driftListSave(l); })()"); t.includes(app.fn('driftGroupHTML')(), '> Locked</span>', 'one that left before V217: Locked, as it was');
  });

  await t.group('168f — V217: a business that makes no certificates', async () => {
    const srv = K.cloud(), base = srv.fetchImpl; srv.off = [BIG, 'junk', 3]; srv.n = 0;
    srv.fetchImpl = async (url, init) => { if (!/\/rpc\/business_certs_off$/.test(String(url).split('?')[0])) return base(url, init); srv.n++; return srv.off === null ? json({ code: 'PGRST202', message: 'no function' }, 404) : json(srv.off); };
    const list = (role) => [{ id: ONE, name: 'One Ltd', role: 'owner', def: true, n: 1 }, { id: BIG, name: 'Big & Co', role, def: false, n: 4 }];
    const app = K.phone(srv); await until(() => app.run("(state.cloud && state.cloud.status) || ''") === 'signed-in'); app.stop();
    const as = (role) => app.run(`localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: Date.now(), list: list(role) }))})`), go = async (c) => { await app.run(`_bizClient().then((c) => signOffRead(c, ${J(c || O.id)}))`); await tick(2); app.stop(); }, says = () => app.run(`certNeedFinder()({ site: 'x', org: ${J(BIG)} }).none`);
    app.run('state.reportSettings.enabled = true'); as('team_leader'); srv.n = 0; t.eq(says(), '', 'not heard yet: as before'); app.run("localStorage.setItem('pat:signing', " + J(J({ u: O.id, orgs: [BIG] })) + ')');
    await go(); t.eq(srv.n, 1, 'asked once'); t.eq(says(), 'off', 'told: nothing says a certificate is needed, whatever this device’s own switch says'); t.eq(J(app.fn('signLoad')().orgs), J([BIG]), 'who signs is kept beside it');
    app.run('state.reportSettings.enabled = false'); srv.off = []; await go(); t.eq(says(), '', 'switched on again: needed, though this device’s own are off'); srv.off = [BIG]; await go(); srv.off = null; await go(); t.eq(says(), 'off', 'no V217 SQL, or a failed read: as it was');
    srv.sign = 1; await app.run(`signRead({ rpc: () => Promise.resolve({ data: [] }) }, ${J(O.id)})`); t.eq(says(), 'off', 'the signatures’ own read leaves it alone');
    app.run(`localStorage.setItem('pat:signing', ${J(J({ u: 'another', orgs: [], off: [BIG] }))})`); t.eq(says(), '', 'another account’s answer isn’t used');
    as('engineer'); srv.n = 0; await go(); t.eq(srv.n, 0, 'an Engineer’s device doesn’t ask'); app.run(`localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: Date.now(), list: [{ id: BIG, name: 'B', role: 'owner', def: true, n: 4 }] }))})`); await go(); t.eq(srv.n, 0, '…nor the main business’s Owner’s, which holds the settings');
    const biz = read('business.js'); t.ok(biz.indexOf('signRead(c, uid)') < biz.indexOf('signOffRead(c, uid).then(() => ok, () => ok)') && biz.includes('signOffRead(c, uid).then(() => ok, () => ok)'), 'read with the businesses, and a failure never stops the list');
  });

  await t.group('168g — V217: the SQL', () => {
    const sql = read('supabase/v217-known-faults.sql'), a = sql.indexOf('-- ================================================================ V217\n'), z = '-- ================================================================ end V217\n', block = sql.slice(a, sql.indexOf(z) + z.length).trimEnd();
    t.ok(a > 0 && block.length > 30000 && read('supabase/schema.sql').trimEnd().endsWith(block), 'a new project gets the SQL byte for byte, as schema.sql’s last section'); t.includes(sql, 'Run supabase/v208-lifetime.sql first', 'it says what it needs');
    t.includes(block, 'alter table public.cert_given enable row level security;', 'its table is closed'); t.includes(block, 'revoke all on public.cert_given from public, anon, authenticated;', '…to everybody');
    const f = (n) => block.split(`function public.${n}(`)[1].split('$$;')[0]; t.ok(f('_cert_next').indexOf('insert into public.cert_given') > 0 && f('_cert_next').indexOf('insert into public.cert_given') < f('_cert_next').indexOf('return got;'), 'a number that leaves the counter alone is noted before it is given');
    for (const n of ['retest_due', '_retest_links', 'today_counts', '_place_at']) t.includes(f(n), 'any(p.under)', n + ' knows a client the site was under'); t.excludes(f('_job_link'), 'under', 'a corrected site is found as a new job’s is');
  });

  await t.group('168h — release V217', () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V217V217', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v217';", 'cache key pat-v217');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), w = core.slice(i, core.indexOf('</ul>', i));
    t.eq((w.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(w, '<li><strong>A site keeps its jobs.</strong>', '…this one'); t.includes(w, 'and on a combined certificate.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V217', 'V216', 'V215']), 'About: three versions'); t.includes(help, 'Two names tidied into one site now count as one site', 'V217’s line'); t.includes(help, 'A long list scrolls first, then the pop-up moves once the list is at its top.', 'V216’s as it was'); t.includes(help, 'draw the jobs you can see and bring in the rest as you scroll', 'V215’s as it was');
  });
};
