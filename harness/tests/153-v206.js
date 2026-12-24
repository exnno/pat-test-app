/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   153 — V206: what the full test found, part 1 (R112).
     153a  one window at a time: the one opened last has it, and the other saves nothing more.
     153b  "today" is the device's own calendar day.
     153c  the Office reaches the business's certificate settings, and this device's own are left alone.
     153d  a certificate number is never given out twice.
     153e  a file is never added to a locked job, and repeated numbers are named.
     153f  a correction: Client and Site apart, and no number twice; a rename keeps the old name.
     153g  the office's corrections and an engineer's changes, together.
     153h  one rule for "certificate to make again"; Recently Deleted for the Office; History's words.
     153i  the SQL; release V206.
   ⚠ CANNOT PROVE: two real windows (Chrome did), or the SQL's behaviour (a real Postgres did: 45 checks). */
'use strict';
const fs = require('fs'), path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp, withSession, withItem } = require('../fixture');
const { tap, html, BIG, ONE } = require('./103-v164.js').kit;
const { biz, TEAM, world, dev } = require('./139-v194.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const el = (app, id) => app.doc.getElementById(id);

// One of the office's corrections, as supabase correct_job writes it.
const fix = (changes, at) => ({ at: at || '2026-12-20T10:00:00.000Z', by: '10000000-0000-4000-8000-000000000004', name: 'Una', role: 'office', reason: 'Seen the photo', changes });
const jobOf = () => ({ id: 'FJ1', site: 'Acme — Mill', name: 'Mill', locked: true, lockedAt: '2026-12-19T10:00:00.000Z', items: [
  { id: 'a', assetNo: '1', itemType: 'Kettle', result: 'pass', readings: { class: 'I', earth: '0.1' } }, { id: 'b', assetNo: '2', itemType: 'Lead', result: 'pass' }] });

module.exports = async function () {
  await t.group('153a — one window at a time', async () => {
    const app = freshApp(); app.run('windowClaim()');
    const s = withSession(app, { site: 'Mill' }); withItem(app, {}); app.run('save()');
    const KEY = app.run('STORAGE_KEY'), kept = app.run('localStorage.getItem(STORAGE_KEY)');
    t.ok(app.run('localStorage.getItem(WINDOW_KEY)').length > 8 && app.fn('windowMine')(), 'it says it has PATGo, and carries on');
    app.run('localStorage.removeItem(WINDOW_KEY)'); t.ok(app.fn('windowMine')(), 'nobody named (a reset): it carries on'); t.eq(el(app, 'window-gone'), null, '…with no notice');
    app.run("localStorage.setItem(WINDOW_KEY, 'another'); localStorage.setItem(STORAGE_KEY, 'THEIRS'); localStorage.setItem(THEME_KEY, 'THEIRS'); localStorage.setItem(REPORT_SETTINGS_KEY, 'THEIRS'); localStorage.setItem(SYNC_STATE_KEY, 'THEIRS')");
    app.run('save(); saveReportSettings(); _syncSave(_syncStateFor("u"))');
    t.eq(app.run('[STORAGE_KEY, THEME_KEY, REPORT_SETTINGS_KEY, SYNC_STATE_KEY].map(k => localStorage.getItem(k)).join()'), 'THEIRS,THEIRS,THEIRS,THEIRS', 'another window has it: nothing of theirs is written over');
    const say = app.doc.body.children.find(c => c.id === 'window-gone'); t.ok(!!say, 'it says so'); t.includes(say.innerHTML, 'PATGo is open in another window', '…in words'); t.includes(say.innerHTML, 'id="window-here"', '…with a way to use it here');
    const was = html(app); app.run("state.view = 'settings'; render()"); t.eq(html(app), was, 'nothing more is drawn under it');
    app.run("cloudAvailable = () => true; state.cloud.status = 'signed-in'; cloudOwnerAllows = () => true"); t.eq(app.fn('syncActive')(), false, 'nothing more is sent or read');
    app.run('_updateHadController = true'); t.eq(app.fn('updateOnControllerChange')(), false, 'an update put in by the other window doesn’t bring this one back');
    app.run('windowMine()'); t.eq(app.doc.body.children.filter(c => c.id === 'window-gone').length, 1, 'said once');
    const full = freshApp(); full.run("(() => { const set = localStorage.setItem; localStorage.setItem = (k, v) => { if (k === WINDOW_KEY) throw new Error('full'); return set.call(localStorage, k, v); }; })(); localStorage.removeItem(WINDOW_KEY); windowClaim()"); t.ok(full.fn('windowMine')(), 'it can’t say so (storage full): it still works');
    const boot = read('boot.js'); t.ok(boot.indexOf('windowClaim();') > 0 && boot.indexOf('windowClaim();') < boot.indexOf('storeGuardBoot();\n'), 'claimed before anything is read');
    t.includes(read('storage.js'), "if (e && e.key === WINDOW_KEY) windowMine();", 'and heard as it happens');
  });

  await t.group('153b — today is the device’s own day', () => {
    const was = process.env.TZ, h = new Date().getUTCHours();
    try {
      process.env.TZ = h < 12 ? 'Etc/GMT+12' : 'Pacific/Kiritimati';   // the calendar there isn't the world clock's just now
      const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      t.ok(day !== d.toISOString().slice(0, 10), 'the two differ here'); t.eq(freshApp().run('todayISO()'), day, 'a job is dated by the calendar on the wall');
    } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
    for (const f of ['drift.js', 'settings-actions.js', 'session.js']) t.excludes(read(f), 'now.toISOString().slice(0, 10)', f + ': no day by the world clock');
  });

  await t.group('153c — the Office and the business’s certificate settings', async () => {
    const list = [biz(BIG, 'office', 3), biz(ONE, 'owner', 1, { def: true })], sent = [];
    const srv = world([], list, { business_cert: () => [{ settings: { enabled: true, certEnabled: true, certPrefix: 'BT-', companyName: 'Big Co' }, next_no: 8, updated_at: 'x', can_edit: true, can_make: true, solo: false }],
      cert_settings_save: (b) => { sent.push(b); return '2026-12-24T10:00:00Z'; }, cert_lowest: () => 5 });
    const app = await dev(1440, 900, list, srv);
    app.run(`state.reportSettings.companyName = 'My Own'; state.reportSettings.certNextNumber = 3; _writeReportSettings(); state.jobsTab = 'cloud'; _officeState().org = ${J(BIG)}; cloudScopeSet(${J(BIG)}); certsOpen()`); await tick(3);
    t.includes(html(app), 'data-action="certs-settings"', 'the button is there for the Office');
    tap(app, 'certs-settings'); await tick(5);
    t.eq(app.state().view, 'settingsReport', 'it opens'); t.includes(html(app), 'value="Big Co"', '…on the business’s own settings'); t.includes(html(app), 'id="cert-whose"', '…saying whose they are');
    t.eq(app.run('ownReportSettings().companyName'), 'My Own', 'this device’s own are kept apart'); app.run('save()'); t.eq(app.run('loadReportSettings().companyName'), 'My Own', '…and a save of anything else keeps them');
    t.eq(app.run('_syncReportRecord().settings.companyName + _syncCertRecord().next'), 'My Own3', '…and they are what syncs');
    el(app, 'report-company-name').value = 'Big Company'; app.run('saveReportSettingsForm()'); await tick(5);
    t.eq(sent.length, 1, 'Save sends it'); t.eq(sent[0].o, BIG, '…to that business'); t.eq(sent[0].s.companyName, 'Big Company', '…what was typed'); t.eq(sent[0].n, null, '…the next number untouched'); t.eq('certNextNumber' in sent[0].s, false, '…and not among the settings');
    t.eq(app.state().view, 'certificates', 'back on Certificates'); t.eq(app.state().reportSettings.companyName, 'My Own', 'and this device’s own are back'); t.eq(app.state().certFor, null, '…for good');
    tap(app, 'certs-settings'); await tick(5); app.run("setView('settingsReportContent')"); t.ok(!!app.state().certFor, 'the other certificate tab: still that business’s');
    el(app, 'report-cert-prefix').value = 'BT-'; el(app, 'report-cert-next').value = '6'; app.run('saveReportSettingsForm()'); await tick(5); t.eq(sent.length, 2, 'lowered to one that’s free'); t.eq(sent[1].n, 6, '…and sent as the next number');
    tap(app, 'certs-settings'); await tick(5); app.run("setView('settingsReportContent')"); el(app, 'report-cert-prefix').value = 'BT-'; el(app, 'report-cert-next').value = '4'; app.run('saveReportSettingsForm()'); await tick(5);
    t.eq(sent.length, 2, 'lowered to one given out: not sent'); t.includes(html(app), 'the lowest next number is 5', '…and the lowest is said'); app.run("unsavedRevert(); setView('settings')"); t.eq(app.state().reportSettings.certNextNumber, 3, 'left: this device’s own again');
    const bad = await dev(1440, 900, list, world([], list, { business_cert: () => [{ settings: { enabled: true }, next_no: 1, can_edit: true }] })); bad.run(`businessCertOpen(${J(BIG)}, () => setView('settingsReport'))`); await tick(5); t.ok(!!bad.state().certFor, 'open'); bad.run("_bizClient = () => Promise.resolve({ rpc: () => Promise.resolve({ error: { message: 'nope' } }) }); state.reportSettings.companyName = 'Typed'; saveReportSettings()"); t.eq(bad.run('state.certFor.saved.companyName'), 'Typed', 'on its way'); await tick(5);
    t.eq(bad.run('state.certFor.saved.companyName'), '', 'one the cloud refuses isn’t taken as saved'); t.ok(bad.toasts.some(x => /^Not saved for /.test(x)), '…and is said');
    const tl = await dev(1440, 900, [biz(BIG, 'team_leader', 3)], world([], [])); t.eq(tl.run(`officeCertMine(${J(BIG)})`), false, 'a Team leader still can’t');
  });

  await t.group('153d — a certificate number is given out once', async () => {
    const app = freshApp(); app.run("Object.assign(state.reportSettings, { enabled: true, certEnabled: true, certPrefix: 'BT-', certPadding: 4, certNextNumber: 4 }); saveReportSettings()");
    const s = withSession(app, { site: 'Mill' }); app.run("activeSession().certNo = 'BT-0003'; state.sessions.push({ id: 'C2', items: [], combined: { no: 'BT-0007' } }, { id: 'C3', items: [], certNo: 'XX-0090' })");
    t.eq(app.run("certNextLowest(state.reportSettings, '')"), 8, 'the lowest free: after the highest used with this prefix, combined ones too');
    app.run("state.view = 'settingsReportContent'; render()"); const type = (n) => { el(app, 'report-cert-prefix').value = 'BT-'; el(app, 'report-cert-padding').value = '4'; el(app, 'report-cert-next').value = n; app.run('saveReportSettingsForm()'); };
    type('1'); t.eq(app.state().view, 'settingsReportContent', 'Save stays on the page'); t.includes(html(app), 'Certificate BT-0007 has been given out, so the lowest next number is 8.', '…and says why'); t.eq(app.run('loadReportSettings().certNextNumber'), 4, 'nothing is saved');
    type('20'); t.eq(app.run('loadReportSettings().certNextNumber'), 20, 'up is always allowed'); t.eq(app.state().reportCertBad, '', '…and the message goes');
    app.run('state.reportSettings.certNextNumber = 1; saveReportSettings()'); t.eq(app.run('loadReportSettings().certNextNumber'), 8, 'however it is saved, never one given out');
    app.run("state.reportSettings.certPrefix = 'NEW-'; state.reportSettings.certNextNumber = 1; saveReportSettings()"); t.eq(app.run('loadReportSettings().certNextNumber'), 1, 'a new prefix starts again at 1');
    t.eq(app.run("certPrefixOf({ certPrefix: 'Y{year}-', certPadding: 6 }, { date: '2024-05-01' })"), 'Y2024-', 'the prefix as it prints, for that job’s year');
    const asked = [], srv = world([], TEAM, { cert_take: (b) => { asked.push(b); return 12; } }), ap = await dev(1440, 900, TEAM, srv);
    const got = await ap.run(`businessCertTake(${J(BIG)}, 'BT-')`); t.eq(J([got.ok, got.n, asked]), J([true, 12, [{ o: BIG, pre: 'BT-' }]]), 'the cloud is told the prefix');
    ap.run("_bizClient = () => Promise.resolve({ rpc: (f, a) => Promise.resolve('pre' in a ? { error: { code: 'PGRST202', message: 'Could not find the function' } } : { data: 9 }) })"); t.eq((await ap.run(`businessCertTake(${J(BIG)}, 'BT-')`)).n, 9, 'a cloud before V206: asked the old way');
    t.eq((await ap.run(`certNextAsk(${J(BIG)}, 'BT-')`)).low, 0, '…and has nothing to say about the lowest');
  });

  await t.group('153e — a file and the job it matches', () => {
    const start = (locked) => { const app = freshApp(); withSession(app, { site: 'Mill' }); withItem(app, { assetNo: 'A1' }); withItem(app, { assetNo: '2' }); app.run(`activeSession().locked = ${locked}`);
      app.run("state.view = 'sessions'; Object.assign(state.importDialog, { conflictOpen: true, conflictExistingId: activeSession().id, summary: { skipped: [] }, pendingSession: { id: 'IN', site: activeSession().site, date: activeSession().date, items: [{ id: 'x', assetNo: 'a1', itemType: 'Lead', result: 'pass' }, { id: 'y', assetNo: '3', itemType: 'Fan', result: 'pass' }] } }); render()"); return app; };
    const no = (app) => app.run('activeSession().items.map(i => i.assetNo).join()');
    const shut = start(true); t.includes(html(shut), 'It&rsquo;s locked', 'locked: said'); t.excludes(html(shut), 'data-action="import-conflict-merge"', '…and it can’t be added to it'); t.includes(html(shut), 'Import as a new job', '…only made a new job');
    shut.run("commitImportedSession(state.importDialog.pendingSession, 'merge', [])"); t.eq(no(shut), 'A1,2', '…however it is asked');
    const a = start(false); t.includes(html(a), '1 of its asset numbers is already in that job:</strong> a1.', 'open: the repeat is named'); tap(a, 'import-conflict-merge'); t.eq(no(a), 'A1,2,3', 'the others go in'); t.includes(html(a), 'Asset number a1 is already in the job', '…and the one left out is listed');
    const b = start(false); tap(b, 'import-conflict-twice'); t.eq(no(b), 'A1,2,a1,3', 'repeats too, when that’s what they want');
    b.run("Object.assign(state.importDialog, { conflictOpen: true, conflictExistingId: activeSession().id, summary: { skipped: [] }, pendingSession: { id: 'IN2', site: 'Mill', items: [{ id: 'z', assetNo: '3', itemType: 'Fan', result: 'pass' }] } }); render()"); t.excludes(html(b), 'data-action="import-conflict-merge"', 'all of them there already: nothing left to add'); t.eq(!!b.state().importDialog.addTwice, false, '…and the last answer isn’t remembered');
  });

  await t.group('153f — a correction’s Client and Site, a number used once, a rename', () => {
    const app = freshApp(), site = (...a) => J(app.fn('cloudFixSiteOf')(...a));
    t.eq(site('Acme — Mill', 'Acme', 'Mill'), J({ site: 'Acme — Mill' }), 'untouched: exactly as it was'); t.eq(site('Acme — Mill', 'Acme', 'Mill 2'), J({ site: 'Acme — Mill 2', clientOnly: false }), 'the site alone: the client stays');
    t.eq(site('Acme — Mill', 'A — B', 'Mill'), J({ site: 'A - B — Mill', clientOnly: false }), 'a long dash in a name can’t split it'); t.eq(site('Mill', '', 'Mill'), J({ site: 'Mill' }), 'no client: none is made up');
    t.includes(app.fn('cloudFixCheck')([{ field: 'site', from: 'a', to: 'Acme' }], { site: 'Acme', clientOnly: true }, '', ''), 'Add the site as well', 'a client with no site would read as a site');
    const doc = { items: [{ id: 'a', assetNo: '800' }, { id: 'b', assetNo: 'A9' }] }; t.eq(app.fn('cloudFixTwice')(doc, [{ field: 'assetNo', to: 'a9' }], 'a'), 'Asset number a9 already used on item 2.', 'a number the job has, in either case'); t.eq(app.fn('cloudFixTwice')(doc, [{ field: 'assetNo', to: 'a9' }], 'b'), '', '…its own is its own');
    withSession(app, {}); withItem(app, { assetNo: 'A9' }); t.eq(app.run("findDuplicateAssetIndex(activeSession(), ' a9 ', -1)"), 0, 'the test screen: a9 is A9'); t.eq(app.run("findDuplicateAssetIndex(activeSession(), '09', -1)"), -1, '…and 09 is not');
    app.run("(() => { const c = ensureClient('Acme Ltd'); ensureSite(c.id, 'Mill'); state.clientsPage.clientDialog = { mode: 'rename', editingId: c.id, name: 'Acme Group' }; renameClientFromDialog(); })()");
    t.eq(app.run("placeFindNamed(state.clients, 'acme ltd').name"), 'Acme Group', 'renamed: found by its old name'); t.eq(app.run("JSON.stringify(withPlaceLinks({ id: 'q', name: 'x' }, JSON.parse(JSON.stringify(state.clients.find(c => c.name === 'Acme Group')))).aka)"), '["acme ltd"]', '…which is kept and travels');
    app.run("(() => { const s = state.sites.find(x => x.name === 'Mill'); state.clientsPage.siteDialog = { mode: 'rename', editingId: s.id, clientId: s.clientId, name: 'Mill Two' }; renameSiteFromDialog(); })()"); t.eq(app.run("placeFindNamed(state.sites, 'mill').name"), 'Mill Two', 'a site too');
  });

  await t.group('153g — the office’s correction and the engineer’s changes', () => {
    const app = freshApp(), base = jobOf(), h = (d) => app.fn('syncHash')(app.fn('_syncCanonical')(d)), copy = (v) => JSON.parse(J(v)), fold = (l, c, f, s) => { const r = app.fn('syncFoldCorrections')(l, c, s || h(base), !!f); return r && copy(r); };
    const cloud = copy(base); cloud.items[1].result = 'fail'; cloud.items[1].notes = 'Cut'; cloud.corrections = [fix([{ item: 'b', asset: '2', field: 'result', from: 'pass', to: 'fail' }, { item: 'b', asset: '2', field: 'notes', from: '', to: 'Cut' }])]; cloud.correctedAt = '2026-12-20T10:00:00.000Z';
    const local = copy(base); local.items[0].location = 'Kitchen'; local.items.push({ id: 'c', assetNo: '3', result: 'pass' });
    let r = fold(local, cloud); t.ok(r && r.doc, 'different items: no question'); t.eq(J([r.doc.items[0].location, r.doc.items[1].result, r.doc.items[1].notes, r.doc.items.length]), J(['Kitchen', 'fail', 'Cut', 3]), 'both are kept'); t.eq(r.doc.corrections.length, 1, '…and the trail'); t.eq(r.doc.correctedAt, cloud.correctedAt, '…so the certificate is still said to be out of date');
    const mine = copy(base); mine.items[1].location = 'Shed'; r = fold(mine, cloud); t.eq(r.doc, null, 'the same item: a question'); t.eq(J(r.fix.ch[0]), J({ a: '2', f: 'result', x: 'pass', y: 'fail' }), '…naming what each has'); t.eq(r.fix.who + r.fix.role, 'Unaoffice', '…and who');
    r = fold(mine, cloud, true); t.eq(J([r.doc.items[1].result, r.doc.items[1].location]), J(['fail', 'Shed']), 'keep the correction: the rest of what was changed here stays');
    const agree = copy(base); agree.items[1].result = 'fail'; agree.items[1].notes = 'Cut'; t.ok(fold(agree, cloud).doc, 'the same answer on both: nothing to ask'); const gone = copy(base); gone.items.pop(); t.eq(fold(gone, cloud).doc, null, 'the item deleted here: a question');
    const more = copy(cloud); more.items[0].itemType = 'Toaster'; t.eq(fold(local, more), null, 'anything in the cloud that isn’t a correction: asked about as before'); t.eq(fold(local, cloud, false, 'other'), null, '…or not from what was last sent'); t.eq(fold(local, base), null, 'no correction: not this at all');
    const sent = copy(cloud); sent.certNo = 'BT-1'; sent.reportAt = '2026-12-21T10:00:00.000Z'; sent.certMade = { no: 'BT-1' }; r = fold(local, sent); t.eq(J([r.doc.certNo, r.doc.reportAt]), J(['BT-1', sent.reportAt]), 'its certificate made meanwhile comes too');
    const rd = copy(base); rd.items[0].readings.earth = '0.2'; rd.items[0].readings.polarity = true; rd.corrections = [fix([{ item: 'a', field: 'readings.earth', from: '0.1', to: '0.2' }, { item: 'a', field: 'readings.polarity', from: false, to: true }])]; rd.correctedAt = 'x'; t.eq(J(fold(copy(base), rd).doc.items[0].readings), J({ class: 'I', earth: '0.2', polarity: true }), 'readings, and a tick');
    const st = copy(base); st.site = 'Acme — Mill 2'; st.corrections = [fix([{ field: 'site', from: 'Acme — Mill', to: 'Acme — Mill 2' }])]; st.correctedAt = 'x'; t.eq(fold(local, st).doc.site, 'Acme — Mill 2', 'the job’s own name for its site');
    const un = copy(app.fn('syncUndoCorrections')(mine, cloud, { id: 'me', name: 'Eddie', role: 'engineer' })); t.eq(J([un.items[1].result, un.items[1].location, un.corrections.length]), J(['pass', 'Shed', 2]), 'put back: this device’s copy, and the trail longer'); const last = un.corrections[1]; t.eq(J([last.name, last.role, last.undone, last.changes[0].from, last.changes[0].to]), J(['Eddie', 'engineer', true, 'fail', 'pass']), '…saying who undid what'); t.ok(un.correctedAt > cloud.correctedAt, '…so its certificate needs making again');
    app.run(`_syncHeldNote({ id: 'FJ1', reason: 'both-changed', name: 'Mill', localItems: 2, cloudItems: 2, fix: ${J(fold(mine, cloud).fix)} })`); const card = app.fn('renderSyncHeld')({}); t.includes(card, 'Una (Office) corrected this job', 'the card says the office did it'); t.includes(card, 'Item 2 · Result: you have Pass, corrected to Fail', '…and what'); t.includes(card, 'data-action="sync-keep-both"', 'keep the correction is offered'); t.excludes(card, 'data-action="sync-keep-phone"', '…and nothing undoes it in one tap'); t.excludes(card, 'other device', '…nor calls it another device');
    app.run("state.sessions.push({ id: 'FJ1', items: [], site: 'Mill' }); state.activeId = 'FJ1'"); const ban = app.fn('syncWaitingBanner')(); t.includes(ban, 'Una (Office) corrected this job. It clashes', 'the job itself says so'); const page = /data-arg="(\w+)"/.exec(ban)[1]; t.includes(read('render-core.js'), `v === '${page}'`, '…and its button goes to a page there is'); t.includes(read('render-help.js').split('function renderCloudSync(')[1].split('\nfunction ')[0], 'renderSyncHeld(sy)', '…the one that asks'); t.eq(page, 'cloudSync', '…Sync');
    app.run("syncHeldUndoAsk('FJ1')"); t.includes(app.doc.body.children.map(c => c.innerHTML).join(), 'The office will see that you did.', 'undoing it is asked first'); t.eq(app.run("JSON.stringify(_syncFixClean({ who: 7, ch: [{ f: 3 }, { f: 'x', x: {}, y: '<b>' }] }))"), J({ who: '', role: '', wait: false, ch: [{ a: '', f: 'x', x: false, y: '<b>' }] }), 'odd stored values are cleaned'); t.includes(app.fn('syncFixLine')({ a: '', f: '<i>', x: '', y: '<b>' }), '&lt;b&gt;', '…and only ever text');
    const sy = read('sync.js'), at = sy.indexOf('const fold = syncFoldCorrections(local, doc, st.sent[id], false);'); t.ok(at > 0 && at < sy.indexOf("_syncHeldNote({ id, reason: 'both-changed'"), 'the pull tries it before asking'); t.includes(sy, "if (fixed && choice === 'phone') choice = 'undo';", 'an answer from an older page can’t be silent either');
  });

  await t.group('153h — one rule for the certificate, Recently Deleted, History', async () => {
    const app = freshApp(), bits = (o) => app.fn('_syncCertBits')(Object.assign({ locked: 'true', certNo: 'B1', rep: '2026-12-10T10:00:00.000Z', lk: '2026-12-10T09:00:00.000Z' }, o));
    t.eq(bits({}).redo, false, 'made after the lock: fine'); t.eq(bits({ lk: '2026-12-11T09:00:00.000Z' }).redo, true, 'locked again since: to make again'); t.eq(bits({ lk: '2026-12-11T09:00:00.000Z', locked: 'false' }).redo, false, '…once it is locked'); t.eq(app.fn('officeStatus')(bits({ lk: '2026-12-11T09:00:00.000Z' })).words, 'Certificate to make again', '…on the Jobs table'); t.includes(app.fn('renderCloudRowHTML')(Object.assign({ key: 'k', title: 'M', date: '2026-12-10' }, bits({ lk: '2026-12-11T09:00:00.000Z' })), {}), 'Locked again &mdash; certificate to make again', '…and on a card, saying which');
    const srv = world([], TEAM), ap = await dev(1440, 900, TEAM, srv); ap.run(`state.reportSettings.enabled = true; state.jobsTab = 'cloud'; cloudScopeSet(${J(BIG)}); const mk = (id, o) => Object.assign({ id, user: 'u', site: 'M', date: '2026-12-01', locked: true, certNo: '', items: 1, fails: 0, photos: 0, comb: 'C1', combDone: true, combRedo: false }, o); state.cloudJobs.biz = { ok: true, org: ${J(BIG)}, people: [], jobs: [mk('1', { combDone: false, combRedo: true }), mk('2'), mk('3', { comb: 'C2' }), mk('4', { comb: 'C3', combDone: false })] }`);
    const rows = JSON.parse(ap.run("JSON.stringify(cloudJobsModel().groups.flatMap(g => g.rows).map(r => [r.id, !!r.combRedo]))")); t.eq(J(rows), J([['1', true], ['2', true], ['3', false], ['4', false]]), 'one job changed: every job on that combined certificate says so, and no other'); ap.run("state.cloudJobs.lockf = 'cert'; state.view = 'sessions'"); t.eq(ap.run("cloudJobsModel().groups.flatMap(g => g.rows).map(r => r.id).join()"), '1,2', 'Needs certificate: those two; one numbered and not sent has its certificate');
    ap.run(`businessList = () => [{ id: ${J(BIG)}, name: 'Big', role: 'office', n: 3 }]; state.binList = { ok: true, uid: _syncCurrentUserId() || '', rows: [{ n: 1, org: ${J(BIG)}, user: 'u', id: 'J', site: 'Mill', items: 2, fails: 0, photos: 0, at: '', purgeAt: '' }], busy: {}, at: '2026-12-24T10:00:00Z' }`);
    for (const w of [390, 1440]) { ap.run(`window.innerWidth = ${w}; state.view = 'recentlyDeleted'; _officeState().binAll = true; render()`); const h = html(ap); t.includes(h, 'Mill', w + ': the Office sees it'); t.includes(h, 'Only the Owner can put it back', '…and who may put it back'); t.excludes(h, 'data-action="bin-restore"', '…with no button for it'); t.excludes(h, 'data-action="bin-forget"', '…nor to delete it for good'); }
    let calls = 0; ap.run('syncBinRestore = () => { globalThis._n = 1; return Promise.resolve({}); }'); await ap.run('binRestore(1)'); t.eq(ap.run('typeof _n'), 'undefined', '…and can’t'); ap.run("businessList = () => [{ id: 'q', name: 'Big', role: 'team_leader', n: 3 }]"); t.includes(ap.fn('binEmptyWords')(), 'Only Big’s Owner and Office see', 'a Team leader is told why it is empty');
    const w = (k, d) => { const q = app.fn('historyWords')({ k, d, t: 'Mill', b: 'x' }); return q.say + (q.lines.length ? ' / ' + q.lines.join(' ') : ''); };
    t.eq(w('planned', { fw: 'Tom', w: 'Mo', up: true }), 'moved a planned job from Tom to Mo', 'handed on'); t.eq(w('planned', { fw: 'Eddie', up: true }), 'took a planned job back from Eddie', 'taken back'); t.eq(w('planned', { w: 'Mo', up: true }), 'gave a planned job to Mo', 'given'); t.eq(w('planned', { w: 'Mo' }), 'planned a job for Mo', 'and planned'); t.eq(w('certset', { first: true }), 'set up the certificates', 'the first set-up is one line'); t.includes(w('numbered', { no: 'B1' }), 'gave a job its certificate number, B1', 'a number given out'); t.eq(w('certnum', { x: 3, y: 50 }), 'changed the next certificate number / 3 → 50', 'the next number changed');
  });

  await t.group('153i — the SQL, the styles, and release V206', () => {
    const sql = read('supabase/v206-full-test.sql'), a = sql.indexOf('-- ================================================================ V206\n'), z = '-- ================================================================ end V206\n', block = sql.slice(a, sql.indexOf(z) + z.length).trimEnd();
    t.ok(a > 0 && block.length > 30000 && read('supabase/schema.sql').trimEnd().endsWith(block), 'a new project gets the SQL byte for byte, as schema.sql’s last section'); t.includes(sql, 'Run supabase/v203-testers.sql first', 'it says what it needs');
    const f = (n) => block.split(`function public.${n}(`)[1].split('$$;')[0]; t.includes(f('cert_take'), "('owner','team_leader','office')", 'a number is still only for those who make certificates'); t.includes(f('cert_lowest'), "('owner','office')", 'the lowest, for those who set it'); t.includes(f('combine_save'), "got := public._cert_next(org, coalesce(prefix, ''));", 'a combined one’s number comes the same way'); t.includes(f('bin_list'), "= 'office'", 'Recently deleted: the Office'); t.includes(f('place_edit'), 'array[r.key] || p.aka', 'a rename keeps the old name');
    const css = read('styles.css'); t.includes(css, '#report-preview-share, #report-preview-close, #cert-preview-close { width: auto; flex: none;', 'Close is a button, not the width of the window'); t.includes(css, '#report-preview-view .report-preview-pages { width: 100%; max-width: 900px;', '…and the page a size to read'); t.includes(css, '#window-gone { position: fixed; inset: 0; z-index: 100000;', 'the other-window notice covers everything');
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V206V206', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v206';", 'cache key pat-v206');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Tested from end to end.</strong>', '…this one'); t.includes(copy, 'never given out twice.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V206', 'V205', 'V204']), 'About: three versions'); t.includes(help, 'The Office can change the business&rsquo;s certificate settings', 'V206’s line');
  });
};
