/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   146 — V200: jobs that don't need a certificate (R106: 1A 2A 3A 4A 5A 6B).
     146a  the rule: the job's own, its site's, its client's, else needed; links, names, merged names; whose list; reports off.
     146b  setting it on a client and a site: your own list (absent when empty), a business's (what is sent, a clash, an Engineer).
     146c  Job settings: starts as the place says; kept only when it differs; an Engineer until it's locked; Cancel, Back.
     146d  what is said: both cards, the office's table, the filter, People, Overview; a made certificate always wins.
     146e  a locked job in the look: who may, what is sent, the lists follow, every refusal in words.
     146f  it travels: the list's columns, storage, sync's record and what differs, merging, sharing.
     146g  release V200: What's new, About, cache; the SQL in step.
   ⚠ CANNOT PROVE: how it looks, or the SQL. Real Chrome and a real Postgres 16 did. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp, withSession, withItem } = require('../fixture');
const K = require('./103-v164.js').kit;
const P = require('./120-v176.js').kit;
const C = require('./112-v171.js').kit;
const { tap, html, until, O, ED, BIG, TWO, ONE, json } = K;
const { change, ACME, UNIT1, UNIT2, LOOSE, BETA } = P;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const on = (app) => { app.run('state.reportSettings.enabled = true'); return app; };
const need = (app, x) => { const r = app.run(`certNeedFinder()(${J(x)})`); return r.need ? 'yes' : r.none; };
const LOCK = '2026-12-20T10:00:00.000Z';
const own = () => on((() => { const a = freshApp(); a.run(`state.clients = [{ id: 'c1', name: 'Acme', certNeed: 'no', aka: ['old acme'] }, { id: 'c2', name: 'Bolt' }];
  state.sites = [{ id: 's1', clientId: 'c1', name: 'HQ' }, { id: 's2', clientId: 'c1', name: 'Shop', certNeed: 'yes' }, { id: 's3', clientId: 'c2', name: 'Barn', certNeed: 'no', aka: ['old barn'] }, { id: 's4', clientId: '', name: 'Loose', certNeed: 'no' }]`); return a; })());

module.exports = async function () {
  await t.group('146a — the rule', async () => {
    const app = own(), n = (x) => need(app, x);
    t.eq(n({ site: 'Acme — HQ' }), 'said', 'the client says none: an old job there, by its name'); t.eq(n({ site: 'acme  —  SHOP' }), 'yes', 'the site says needed: it beats its client; capitals and spacing aside');
    t.eq(n({ site: 'Bolt — Barn' }), 'said', 'the site says none'); t.eq(n({ site: 'Bolt — Yard' }), 'yes', 'nothing said anywhere: needed');
    t.eq(n({ site: 'Acme — HQ', certNeed: 'yes' }), 'yes', 'the job’s own beats both'); t.eq(n({ site: 'Bolt — Yard', certNeed: 'no' }), 'said', '…either way'); t.eq(n({ site: 'Bolt — Yard', certNeed: 'maybe' }), 'yes', 'nonsense on a job is nothing said');
    t.eq(n({ site: 'Renamed — Place', siteId: 's3' }), 'said', 'the link first'); t.eq(n({ site: 'Bolt — Old Barn' }), 'said', 'a name merged into the site'); t.eq(n({ site: 'Old Acme — HQ' }), 'said', '…or the client');
    t.eq(n({ site: 'Loose' }), 'said', 'a site with no client'); t.eq(n({ site: 'Bolt — Loose' }), 'yes', '…isn’t one of another client’s'); t.eq(n({ site: 'Acme — Nowhere' }), 'said', 'a site not on the list: its client’s'); t.eq(n({ site: 'Acme' }), 'said', 'a job with only the client’s name'); t.eq(n({ site: 'Gone — Away', clientId: 'c1' }), 'said', '…or only the client’s link');
    app.run('state.reportSettings.enabled = false'); t.eq(n({ site: 'Bolt — Yard' }), 'off', 'PDF reports off: none needed, and nobody said so'); t.eq(n({ site: 'Acme — HQ' }), 'said', '…somebody did here'); t.eq(n({ site: 'Acme — Shop' }), 'yes', '…and here it is needed');
    t.eq(app.run(`[certNeedToKeep({ site: 'Acme — HQ' }, false), certNeedToKeep({ site: 'Acme — HQ' }, true), certNeedToKeep({ site: 'Bolt — Yard' }, true), certNeedToKeep({ site: 'Bolt — Yard' }, false)].join('|')`), '|yes||no', 'a job keeps an answer only when its place says otherwise');
    const srv = P.cloud(P.cloud().rows.map(r => r.id === ACME ? Object.assign({ x: 'no' }, r) : r.id === UNIT2 ? Object.assign({ x: 'yes' }, r) : r)), team = on(await P.phone(srv));
    t.eq(need(team, { site: 'Acme Ltd — Unit 1', org: BIG }), 'said', 'a business’s own list'); t.eq(need(team, { site: 'Acme Ltd — Unit 2', businessId: BIG }), 'yes', '…its site'); t.eq(need(team, { site: 'Acme Ltd — Unit 1' }), 'said', 'a job naming no business: the main one’s'); t.eq(need(team, { site: 'Acme Ltd — Unit 1', org: ONE }), 'yes', '…never another business’s');
    team.run("state.clients[0].certNeed = 'no'"); t.eq(need(team, { site: 'My Private Customer — Her House', org: ONE }), 'said', 'my own business: my own list'); t.eq(need(team, { site: 'My Private Customer — Her House', org: TWO }), 'yes', 'a firm I only test for: my list says nothing about its jobs');
    team.run('state.reportSettings.enabled = false'); t.eq(need(team, { site: 'x', org: BIG }), 'off', 'the main business’s Owner: reports off'); t.eq(need(team, { site: 'x', org: TWO }), 'yes', 'an Engineer’s firm: their own switch says nothing about it');
    team.run("businessList().find(b => b.id === '" + BIG + "').role"); team.run(`_wasDef = businessDefault; businessDefault = () => businessList().find(b => b.id === ${J(ONE)})`); t.eq(need(team, { site: 'x', org: BIG }), 'yes', 'a team that isn’t my main one: its settings aren’t here'); team.run('businessDefault = _wasDef');
  });

  await t.group('146b — on a client and on a site', async () => {
    const app = on(freshApp()), det = app.fn('withPlaceDetails');
    t.eq(J([det({ id: 'c' }, { certNeed: 'no' }, false), det({ id: 'c' }, { certNeed: 'yes' }, false), det({ id: 's' }, { certNeed: 'yes' }, true), det({ id: 's', certNeed: 'no' }, {}, true), det({ id: 's' }, { certNeed: true }, true)]), J([{ id: 'c', certNeed: 'no' }, { id: 'c' }, { id: 's', certNeed: 'yes' }, { id: 's' }, { id: 's' }]), 'a client says no or nothing; a site no, yes or nothing; never an empty key');
    app.run("state.clients = [{ id: 'c1', name: 'Acme' }]; state.sites = [{ id: 's1', clientId: 'c1', name: 'HQ' }, { id: 's2', clientId: '', name: 'Loose' }]; state.view = 'settingsClients'; state.clientsPage.clientDialog = { mode: 'rename', name: 'Acme', editingId: 'c1', det: placeDetailsOf(clientById('c1')) }; render()");
    t.includes(html(app), 'data-change-action="pd-x-client"', 'the client’s sheet: a switch'); change(app, 'pd-x-client', true); tap(app, 'client-dialog-confirm'); t.eq(app.state().clients[0].certNeed, 'no', '…saved'); t.includes(html(app), '2 sites'.replace('2 sites', '1 site') + ' · No certificates', '…and said in the list');
    app.run("state.clientsPage.siteDialog = { mode: 'rename', name: 'HQ', editingId: 's1', clientId: 'c1', notes: '', det: placeDetailsOf(siteById('s1')) }; render()"); t.includes(html(app), '>Same as the client</option>', 'the site’s sheet: follows its client'); change(app, 'pd-x', 'yes'); tap(app, 'site-dialog-confirm'); t.eq(app.state().sites[0].certNeed, 'yes', '…or its own');
    app.run("state.clientsPage.siteDialog = { mode: 'rename', name: 'HQ', editingId: 's1', clientId: 'c1', notes: '', det: placeDetailsOf(siteById('s1')) }; render()"); t.includes(html(app), '<option value="yes" selected>Needed', 'opened again: as saved'); change(app, 'pd-x', ''); tap(app, 'site-dialog-confirm'); t.notOk('certNeed' in app.state().sites[0], 'back to its client: the key is gone');
    app.run("state.clientsPage.siteDialog = { mode: 'rename', name: 'Loose', editingId: 's2', clientId: '', notes: '', det: placeDetailsOf(siteById('s2')) }; render()"); t.excludes(html(app), 'Same as the client', 'a site with no client: nobody to follow');
    const team = await P.phone(P.cloud()), ed = (id, was) => { team.run(`placesEdit(${J(id)})`); }, diff = () => team.run('placesDetailDiff(_placesUI().dialog, true)');
    team.run(`state.view = 'settingsClients'; state.clientsPage.scope = ${J(BIG)}; placesScope = () => ${J(BIG)}`); ed(ACME); t.includes(html(team), 'data-change-action="pd-x-client"', 'a business’s client'); change(team, 'pd-x-client', true); t.eq(J(diff()), J({ d: { x: 'no' }, was: { x: null } }), '…only what changed is sent, with what was seen');
    t.eq(team.run('placesDetailDiff(_placesUI().dialog, false)'), null, 'an Engineer’s sheet never sends it'); ed(UNIT1); change(team, 'pd-x', 'yes'); t.eq(J(diff()), J({ d: { x: 'yes' }, was: { x: null } }), 'its site');
    t.eq(J(team.run(`_placesRow({ o: ${J(BIG)}, id: ${J(UNIT1)}, k: 's', n: 'U', x: 'no', db: 'Tess', da: '2026-12-24T09:00:00Z' })`)), J({ o: BIG, id: UNIT1, k: 's', n: 'U', x: 'no', db: 'Tess', da: '2026-12-24T09:00:00Z' }), 'read back with who set it'); t.notOk('x' in team.run(`_placesRow({ o: ${J(BIG)}, id: ${J(ACME)}, k: 'c', n: 'A', x: 'yes' })`), '…an answer a client can’t give is dropped');
    team.run(`_bizCall = () => Promise.resolve({ changed: true, row: { x: 'no', db: 'Tess' } })`); const d = team.run('_placesUI().dialog'); await team.run(`_placesDetailsSend(${J(BIG)}, ${J(UNIT1)}, { d: {}, was: {} }, _placesUI().dialog)`); t.eq(team.run('_placesUI().dialog.det.x'), 'no', 'somebody changed it meanwhile: theirs is shown');
    t.includes(team.run("placeDetailsFormHTML({ cn: '', cp: '', ce: '', r: false, e: 0, x: 'no' }, true, false)"), 'Jobs here don’t need a certificate', 'an Engineer is told'); t.excludes(team.run("placeDetailsFormHTML({ cn: '', cp: '', ce: '', r: false, e: 0, x: 'no' }, true, false)"), 'pd-x', '…not asked');
  });

  await t.group('146c — Job settings', async () => {
    const app = own(), s = withSession(app, { site: 'Acme — HQ' }); withItem(app, { assetNo: '1', result: 'pass' }); app.run("Object.assign(activeSession(), { siteId: '', clientId: '', site: 'Acme — HQ' })");
    const open = () => { app.run(`state.activeId = ${J(s.id)}; state.view = 'overview'; render()`); tap(app, 'edit-session'); return app.run('renderJobCertNeedHTML(activeSession())'); }, job = () => app.fn('activeSession')();
    let h = open(); t.includes(html(app), 'id="ef-cert-row"', 'on the page'); t.excludes(h, 'checked', 'its client needs none: off to start'); t.includes(h, 'As its client or site says', '…and why');
    app.fn('saveSessionEdits')(); t.notOk('certNeed' in job(), 'saved untouched: nothing kept on the job'); open(); change(app, 'ef-cert', true); t.ok(app.run('editFormDirty(activeSession())'), 'changed: not saved yet'); app.fn('saveSessionEdits')(); t.eq(job().certNeed, 'yes', 'this job does need one'); t.includes(open(), 'Set for this job.', '…said');
    change(app, 'ef-cert', false); app.fn('saveSessionEdits')(); t.notOk('certNeed' in job(), 'switched back: as its client again, so it goes on following it');
    open(); change(app, 'ef-cert', true); app.run("state.editForm.client = 'Bolt'; state.editForm.site = 'Yard'"); app.run('captureEditSessionForm = () => {}'); app.fn('saveSessionEdits')(); t.notOk('certNeed' in job(), 'moved in the same Save to a place that needs one: nothing to keep');
    app.run(`activeSession().certNeed = 'no'; activeSession().certNeedBy = { name: 'Olive' }`); open(); change(app, 'ef-cert', true); app.fn('saveSessionEdits')(); t.notOk('certNeedBy' in job(), 'the holder’s change takes the office’s name off');
    const r = app.run("activeSession().reportAt = '2026-12-20T10:00:00.000Z'; renderJobCertNeedHTML(activeSession())"); t.eq(r, '', 'a certificate has been made: nothing to ask'); app.run("delete activeSession().reportAt; state.reportSettings.enabled = false"); t.eq(open(), '', 'nobody makes them here: not shown'); app.run("activeSession().certNeed = 'yes'"); t.includes(open(), 'checked', '…unless something was said');
    app.run("state.reportSettings.enabled = true; businessCertHidden = () => true; activeSession().certNeed = 'no'"); t.excludes(open(), ' disabled', 'an Engineer, before it’s locked'); app.run('activeSession().locked = true'); h = open(); t.includes(h, ' disabled', '…not after'); t.includes(h, 'the office changes this', '…and why'); app.run('state.editForm.cert = true'); app.fn('saveSessionEdits')(); t.eq(job().certNeed, 'no', '…nor by any other way in');
    t.includes(read('settings-actions.js'), "'#ef-locked', '#ef-cert',", 'Back asks before it is lost');
  });

  await t.group('146d — what is said about a job', async () => {
    const app = own(), w = (r, office) => app.run(`jobCertWords(${J(Object.assign({ locked: true }, r))}, ${!!office})`);
    t.eq([w({}), w({ noCert: 'said' }), w({ noCert: 'off' }), w({ rep: LOCK, noCert: 'said' }), w({ rep: LOCK, lk: '2026-12-21T10:00:00.000Z' }), w({ combDone: true }), w({ redo: true, noCert: 'said' }), w({}, true), w({ noCert: 'said' }, true)].join('|'), 'Needs certificate|No certificate needed|Locked|Certificate made|Needs certificate|Locked|Locked|Locked|No certificate needed', 'one thing each; an Engineer isn’t asked for what the office makes');
    t.eq(w({ locked: false }) + w({ certNo: '7' }), '', 'not locked, or numbered: nothing here'); t.eq(app.run(`[{}, { noCert: 'said' }, { noCert: 'off' }, { noCert: 'said', redo: true }, { noCert: 'said', certNo: '9' }].map(x => officeStatus(Object.assign({ locked: true }, x)).words).join('|')`), 'Needs certificate|No certificate needed|Locked|Certificate to make again|Certificate 9', 'the office’s table: the same, and one that was made still says so');
    withSession(app, { site: 'Bolt — Yard' }); app.run(`Object.assign(activeSession(), { locked: true, lockedAt: ${J(LOCK)} }); state.activeId = null; state.view = 'sessions'; state.jobsTab = 'phone'; render()`); t.includes(html(app), 'is-need session-lock-tag" title="Locked">', 'this phone’s card: Needs certificate'); app.run("state.sessions[0].certNeed = 'no'; render()"); t.includes(html(app), 'No certificate needed</span>', '…or not');
    app.run("state.activeId = state.sessions[0].id; state.sessions[0].certNeedBy = { name: '<b>Olive' }; state.view = 'overview'; render()"); t.includes(html(app), 'No certificate needed, set by &lt;b&gt;Olive.', 'Overview: and who said so'); t.ok(app.run("state.reportSettings.enabled && !businessCertHidden(activeSession())") && html(app).includes('produce-report-btn'), 'one can still be made (4A)');
    app.run("businessCertHidden = () => true; state.sessions[0].locked = false; state.sessions[0].items = [{ id: 'i', result: 'pass' }]; render()"); t.includes(html(app), 'It doesn&rsquo;t need a certificate', 'an Engineer’s Finish and lock'); app.run("_said = ''; showToast = (m) => { _said = m; }; lockJobFinish(state.sessions[0].id)"); t.eq(app.run('_said'), 'Job locked', '…and what it says after');
    const { app: big } = await C.ready(); on(big); const ids = () => big.fn('cloudJobsModel')().groups.flatMap(g => g.rows.map(r => r.id)).sort().join(','); tap(big, 'cloud-lockf', 'cert'); t.eq(ids(), 'ZZC1,ZZC4,ZZC5', 'the filter');
    big.run("state.cloudJobs.biz.jobs.forEach(j => { j.certNeed = 'no'; }); render()"); t.eq(ids(), 'ZZC5', '…without those that need none; one corrected since its certificate stays'); tap(big, 'cloud-lockf', 'cert'); t.includes(html(big), 'No certificate needed</span>', 'the cloud card');
    big.run("cloudScopeSet && (_n = 0, _f = certNeedFinder, certNeedFinder = () => { _n++; return _f(); }); cloudJobsModel()"); t.eq(big.run('_n'), 1, 'a whole list looks through the places once');
  });

  await t.group('146e — somebody’s locked job, from the look', async () => {
    const { app, srv } = await C.ready(); on(app); const sent = []; let answer = null; const base = app.sandbox.fetch;
    app.sandbox.fetch = async (u, init = {}) => { if (!/rpc\/cert_need$/.test(String(u).split('?')[0])) return base(u, init); const b = JSON.parse(init.body); sent.push(b); if (answer) return answer; const r = srv.sessions.find(x => x.id === b.job); r.doc = Object.assign({}, r.doc, { certNeed: b.need || undefined, certNeedBy: { name: 'Olive' } }); return json({ doc: r.doc }); };
    await C.lookAt(app, ED + '|ZZC1'); const body = () => app.doc.getElementById('cloud-look-body').innerHTML, press = () => { const el = app.doc.createElement('button'); el.dataset.look = 'need'; app.doc.getElementById('cloud-look-body').dispatchEvent({ type: 'click', target: el, defaultPrevented: false, preventDefault() {}, stopPropagation() {} }); };
    t.includes(body(), 'Mark as no certificate needed</button>', 'Eddie’s locked job: may be said'); app.toasts.length = 0; press(); t.includes(body(), 'Saving…', '…saving'); press(); await until(() => app.toasts.length > 0);
    t.eq(J(sent), J([{ holder: ED, job: 'ZZC1', org: BIG, need: 'no' }]), 'sent once, naming the person, the job and the business'); t.eq(app.toasts[0], 'No certificate needed for this job', 'said'); t.includes(body(), 'Mark as needing a certificate</button>', '…and can be put back'); t.includes(body(), 'Locked, no certificate needed', '…the job says so'); t.includes(body(), 'id="cloud-cert-btn"', 'one can still be made');
    t.eq(app.state().cloudJobs.biz.jobs.find(j => j.id === 'ZZC1').certNeed, 'no', 'the list is put right from the answer'); await app.fn('cloudLookNeedTap')(); t.eq(sent[1].need, '', 'put back: as its site, nothing kept');
    for (const [code, words] of [['unlocked', 'unlocked since'], ['gone', 'isn’t in the cloud'], ['moved', 'moved to another'], ['not_allowed', 'Only the Owner']]) { answer = json({ code: 'P0001', message: 'patgo_certneed_' + code }, 400); app.toasts.length = 0; await app.fn('cloudLookNeedTap')(); t.includes(app.toasts[0], words, 'refused: ' + code); }
    answer = json({ code: 'PGRST202', message: 'Could not find the function public.cert_need(holder, job, need, org) in the schema cache' }, 404); app.toasts.length = 0; await app.fn('cloudLookNeedTap')(); t.includes(app.toasts[0], 'supabase/v200-no-certificate.sql', 'no V200 SQL: names the file'); answer = null; app.run('navigator.onLine = false'); app.toasts.length = 0; await app.fn('cloudLookNeedTap')(); t.eq(app.toasts[0], 'You need a signal to change this.', 'no signal'); app.run('navigator.onLine = true');
    const n = (doc) => app.run(`cloudLookNeed({ row: {}, org: ${J(BIG)}, doc: ${J(doc)} })`); t.eq(n({ locked: false }), null, 'not locked: nothing to press'); t.eq(n({ locked: true, certNo: '5' }), null, 'numbered: nothing'); t.eq(n({ locked: true, reportAt: LOCK }), null, 'made: nothing'); app.run('state.reportSettings.enabled = false'); t.eq(n({ locked: true }).set, false, 'reports off: nothing');
    app.doc.getElementById('cloud-look-close').click();
  });

  await t.group('146f — it travels', async () => {
    const app = own(); t.includes(read('sync.js'), 'lk:doc->>lockedAt,siteId:doc->>siteId,need:doc->>certNeed', 'the list asks for the link and the answer'); t.eq(J(app.run("(({ siteId, certNeed }) => [siteId, certNeed])(_syncCertBits(_syncCertPicks({ siteId: 's1', certNeed: 'no' })))")), J(['s1', 'no']), '…a row and a whole job alike'); t.eq(app.run("_syncCertBits({ need: '<b>' }).certNeed"), '', '…nonsense is nothing');
    const s = withSession(app, { site: 'x' }); const a = app.run('_sessionSig(activeSession())'); app.run("activeSession().certNeed = 'no'"); t.ok(a !== app.run('_sessionSig(activeSession())'), 'a changed answer is saved'); t.eq(app.run('decodeSession(encodeSession(activeSession())).certNeed'), 'no', '…whole');
    t.eq(app.run("_syncRecordDoc('client', clientById('c1')).certNeed + _syncRecordDoc('site', siteById('s2')).certNeed"), 'noyes', 'your own list syncs it'); t.notOk('certNeed' in app.run("_syncRecordDoc('client', clientById('c2'))"), '…absent when nothing is said, so nothing is sent again on upgrade');
    app.run("localStorage.setItem(CLIENTS_KEY, JSON.stringify(state.clients)); localStorage.setItem(SITES_KEY, JSON.stringify(state.sites))"); t.eq(app.run("loadClients()[0].certNeed + loadSites()[1].certNeed"), 'noyes', 'kept over a restart');
    app.run("_tidyFoldOwn(clientById('c2'), clientById('c1'), {}, 'Bolt', false)"); t.eq(app.run("clientById('c2').certNeed"), 'no', 'merged: the one that stays had none, so it takes the other’s'); app.run("_tidyFoldOwn(siteById('s2'), siteById('s3'), {}, 'Shop', true)"); t.eq(app.run("siteById('s2').certNeed"), 'yes', '…else keeps its own');
    t.includes(read('sync.js'), "more.push({ label: 'Certificates', here: c(L), cloud: c(C) });", 'both phones changed: named'); t.includes(read('places.js'), 'if (x.x) o.x = x.x;', 'shared with the business');
    t.excludes(read('session.js'), 'certNeed:', 'a duplicate or a moved-out job starts as its place says');
  });

  await t.group('146g — release V200', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V200V200', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v200-1';", 'cache key pat-v200-1');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Not every job needs a certificate.</strong>', '…this one'); t.includes(copy, 'stop waiting for one.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V200', 'V199', 'V198']), 'About: three versions'); t.includes(help, 'Jobs that don&rsquo;t need a certificate.', 'V200’s line'); t.includes(help, 'all behind one Filter button', '…V199’s'); t.includes(help, 'A People page for whoever runs a business', '…and V198’s, the oldest');
    const sql = read('supabase/v200-no-certificate.sql'), a = sql.indexOf('-- ================================================================ V200\n'), z = '-- ================================================================ end V200\n', block = sql.slice(a, sql.indexOf(z) + z.length).trimEnd();
    t.ok(a > 0 && block.length > 9000 && read('supabase/schema.sql').trimEnd().endsWith(block), 'a new project gets the SQL byte for byte, as schema.sql’s last section'); t.includes(sql, 'Run supabase/v198-people.sql first', 'it says what it needs');
    for (const f of ['_place_json', 'place_details', 'places_share', '_places_seed', '_place_fold', 'people_jobs', 'today_counts']) t.eq(block.split('create or replace function public.' + f + '(').length, 2, 're-made whole: ' + f);
  });
};
