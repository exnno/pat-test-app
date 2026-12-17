/* PATGo harness — group 123: V179, a business's rules.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R89 (16 Dec, Peter — 1A 2A 3A 4A 5A 6A 7A 8A). Olive (103's stand-in) is in Big
   Co (her main), Other Co (an Engineer) and One Ltd (a business of one). The cloud here
   is a small copy of the V179 functions' rules; the rules themselves are the SQL's
   (123g), proved in a real Postgres 16 with a Supabase stand-in (the whole schema.sql
   twice; V178's schema + the migration twice; 22 scenario checks each way; twelve broken
   copies each caught; two people saving at once; isolation 42a–42c).

     123a  NOTHING ASKED FOR → V178 exactly: the item byte for byte, every path.
     123b  READINGS (2A 3A). The sheet on that business's jobs whatever my own switch;
           asked once about a blank one; Save without marks it; blank start; the earth
           limit; off again → my own setting; the CSV and the certificate.
     123c  FAILS (5A 6A). Asked once for the photo and the reason, on the sheet; Add
           photo there either way; nothing saved until answered.
     123d  THE QUICK WAYS (4A). Copy last opens the sheet; Multi Pick, a tile and Log
           again log as before, marked.
     123e  NEW JOB (6A). Client and site.
     123f  LOCKING (7A). All three ways: what's missing listed; nothing typed lost.
     123g  the SQL in step; R1–R6; isolation 42a–42c.
     123h  THE MARK goes when the thing is there, or the rule isn't; the Overview; the
           look from the cloud.
     123i  THE PAGE (8A) and reading: who may; exactly the calls; someone else first;
           frozen on screen; leaving; junk; without rules.js.
     123j  release: V179; cache pat-v179; What's new one line; About V179 / V178 / V177. */

'use strict';

const fs   = require('fs');
const path = require('path');
const t    = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const K = require('./103-v164.js').kit;
const { O, BIG, TWO, ONE, tap, until, json } = K;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const AT = '2026-12-14T09:00:00.123456+00:00';
const DOC = (x) => Object.assign({ readings: false, need: [], blank: false, earth: '0.15', photo: false, reason: false, place: false }, x);
const ROW = (x, r, b) => ({ o: BIG, d: DOC(x), r: r || 1, b: b || 'Tina', a: AT });

function cloud(rules, role) {
  const srv = K.cloud();
  srv.rows = rules ? [ROW(rules)] : [];
  srv.businesses = [{ id: BIG, name: 'Big Co', role: role || 'owner', is_default: true, members: 3 },
    { id: TWO, name: 'Other Co', role: 'engineer', is_default: false, members: 5 },
    { id: ONE, name: 'One Ltd', role: 'owner', is_default: false, members: 1 }];
  srv.rpc = []; srv.refuse = ''; srv.noSql = false; srv.n = 1;
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const p = String(url).split('?')[0].replace(/^https:\/\/[^/]+/, '');
    if (p === '/rest/v1/rpc/my_businesses') return json(srv.businesses);
    const m = /^\/rest\/v1\/rpc\/(business_rules|rules_save)$/.exec(p);
    if (!m) return base(url, init);
    const b = JSON.parse(init.body || 'null'), fn = m[1];
    srv.rpc.push({ fn, body: b });
    if (srv.noSql) return json({ code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache`, details: null, hint: null }, 404);
    const stamp = 'S' + J(srv.rows);
    if (fn === 'business_rules') return json(b.have === stamp ? { same: true } : { stamp, rows: srv.rows.filter(r => r.junk || srv.businesses.some(x => x.id === r.o)) });
    if (srv.refuse) return json({ code: 'P0001', message: srv.refuse, details: null, hint: null }, 400);
    const had = srv.rows.find(r => r.o === b.o);
    if ((had ? had.r : null) !== b.was) return json({ changed: true, row: had || null });
    const row = { o: b.o, d: b.doc, r: (had ? had.r : 0) + 1, b: 'Olive', a: AT };
    srv.rows = srv.rows.filter(r => r.o !== b.o).concat(row);
    return json({ changed: false, row });
  };
  return srv;
}
const calls = (srv, fn) => srv.rpc.filter(c => c.fn === fn);
const stored = (app) => JSON.parse(app.run("localStorage.getItem('pat:rules')") || 'null');
async function readAll(app) { await app.run(`_bizClient().then((c) => businessRead(c, ${J(O.id)}))`); await tick(2); app.stop(); }
async function phone(srv, read1 = true) {
  const app = K.phone(srv, srv.businesses.map(b => ({ id: b.id, name: b.name, role: b.role, def: b.is_default, n: b.members })));
  app.run(`state.failReasons = ['Cut flex', 'Bad earth']; state.failReasonTags = { 'Bad earth': 'earth' };
    state.multiPick = { enabled: true, slots: [{ name: 'Desk', items: ['PC', 'Lead'], qp: 1 }] };
    state.cloud = Object.assign({}, state.cloud, { status: 'signed-in' }); state.readingsEnabled = false; state.lastReadingsClass = 'I';
    globalThis.photoN = {}; photoCountForItemAll = (id) => photoN[id] || 0; photosSupported = () => true;`);
  if (read1) await readAll(app);
  return app;
}
let jobN = 0;
function open(app, biz, extra) {
  const j = `rjob${++jobN}`;
  app.run(`state.sessions.unshift(Object.assign({ id: ${J(j)}, site: 'Acme — Yard', name: 'N', date: '2026-12-16', engineer: 'Olive', items: [], businessId: ${J(biz)}, createdAt: 1 }, ${J(extra || {})})); openSession(${J(j)});`);
  app.stop();
  return j;
}
const job = (app, j) => app.state().sessions.find(s => s.id === j);
const html = (app) => { app.run('render()'); return app.doc.getElementById('app').innerHTML; };
const form = (app, type) => app.run(`state.form.itemType = ${J(type || 'Kettle')}; state.form.location = 'Bay 1'`);
const last = (app, j) => job(app, j).items[job(app, j).items.length - 1];
const pass = (app, type) => { form(app, type); app.fn('passClicked')(); app.stop(); };
const sheetText = (app) => { const s = app.doc.querySelectorAll('.bulk-sheet'); return s.length ? s[s.length - 1].innerHTML : ''; };
const press = (app, id) => { const b = app.doc.getElementById(id); if (b.click) b.click(); else b.dispatchEvent({ type: 'click' }); app.stop(); };
const set = (app, action, value, arg) => app.run(`CHANGE_ACTIONS[${J(action)}](${J(value)}, { dataset: { arg: ${J(arg || '')} } })`);
const ALL = { readings: true, need: ['earth', 'insulation', 'leakage', 'polarity'], photo: true, reason: true, place: true };

module.exports = async function () {
  /* ------------------------------------------------------------------ 123a */
  await t.group('123a — nothing asked for, or another business’s job: as before, every path', async () => {
    const shape = async (app, biz) => {
      const j = open(app, biz);
      pass(app);
      form(app); app.run("failClicked(); pickFailReason('Cut flex')"); app.stop();
      form(app); app.run('failClicked(); pickFailReason(null)'); app.stop();
      app.run("state.form.location = 'Bay 1'; copyLastResult()"); app.stop();
      app.run("state.form.location = 'Bay 1'; repeatLastResult(2)"); app.stop();
      app.run("state.form.location = 'Bay 1'; multiPickFire(0)"); app.stop();
      t.eq(app.state().readingsSheetOpen, false, 'no readings sheet');
      return J(job(app, j).items.map(({ id, ts, ...x }) => x));
    };
    const off = await phone(cloud(null));
    const was = await shape(off, BIG);
    t.eq(JSON.parse(was).length, 8, '(eight items, nothing in the way)');
    t.excludes(was, 'miss', 'no item carries a mark');
    const app = await phone(cloud(ALL));
    t.eq(await shape(app, TWO), was, 'a job for a business without rules: byte for byte the same');
    t.eq(await shape(app, ONE), was, '…and my own business’s');
    const demo = open(app, BIG, { [app.run('DEMO_SESSION_FLAG')]: true });
    pass(app);
    t.eq(J(last(app, demo).miss), undefined, 'the example job: never');
    const j = open(app, BIG);
    app.run('_tut = {}');
    t.eq(app.run(`rulesForJob(state.sessions.find(s => s.id === ${J(j)}))`), null, 'a tutorial: never');
    app.run('_tut = null');
    open(app, '');
    pass(app);
    t.eq(app.state().readingsSheetOpen, true, 'a job that names no business: the main one’s rules');
    const some = await phone(cloud({ photo: true }));
    const k = open(some, BIG);
    pass(some);
    t.eq(J([some.state().readingsSheetOpen, last(some, k).miss]), J([false, undefined]), 'each rule by itself: photo only → a PASS is one tap');
  });

  /* ------------------------------------------------------------------ 123b */
  await t.group('123b — readings for everyone: asked once about a blank, saved without, marked (2A 3A)', async () => {
    const srv = cloud({ readings: true, need: ['earth', 'polarity'], earth: '0.30' });
    const app = await phone(srv);
    const j = open(app, BIG);
    pass(app);
    let h = html(app);
    t.ok(app.state().readingsSheetOpen && h.includes('value="&lt;0.1"') && h.includes('Pre-filled with typical'), 'PASS opens the sheet with my own switch off, pre-filled as ever (3A)');
    app.run('commitReadingsSheet()'); app.stop();
    h = html(app);
    t.eq(job(app, j).items.length, 0, 'polarity not ticked: nothing saved yet');
    t.ok(h.includes('One reading missing') && h.includes('Polarity isn’t ticked.') && h.includes('data-action="readings-without"'), '…it asks, once');
    tap(app, 'readings-confirm-back');
    t.includes(html(app), 'id="f-reading-earth"', 'Go back: the sheet as it was');
    app.run("toggleReadingsPolarity(); commitReadingsSheet()"); app.stop();
    t.eq(J([job(app, j).items.length, last(app, j).readings.polarity, last(app, j).miss]), J([1, true, undefined]), 'ticked: saved, no mark');
    pass(app);
    app.run("setReadingsField('earth', ' '); setReadingsField('leakage', ''); commitReadingsSheet()"); app.stop();
    t.includes(html(app), 'Earth continuity is blank. Polarity isn’t ticked.', 'two: both named; leakage isn’t needed, so isn’t');
    tap(app, 'readings-without'); app.stop();
    t.eq(J([job(app, j).items.length, last(app, j).miss]), J([2, 'eo']), 'Save without: saved, and marked with both');

    // the business's earth limit
    const over = (v) => { app.run(`state.readingsEarthLimit = 0.15; state.readingsCheckEnabled = false`); return app.run(`readingsOverLimit({ class: 'I', earth: ${J(v)} }, 'pass').length`); };
    t.eq(J([over('0.25'), over('0.35')]), J([0, 1]), 'its earth limit decides, whatever my own limit and switch');
    pass(app);
    app.run("setReadingsField('earth', '0.9'); commitReadingsSheet('without')"); app.stop();
    t.ok(html(app).includes('Save as PASS anyway') && job(app, j).items.length === 2, 'saved without polarity: a reading over its limit is still asked about');
    app.run('commitReadingsSheet(true)'); app.stop();
    t.eq(last(app, j).miss, 'o', '…and then saved');

    // Class II has no earth or polarity
    pass(app);
    app.run("setReadingsClass('II'); commitReadingsSheet()"); app.stop();
    t.eq(last(app, j).miss, undefined, 'Class II: never asked for a reading it hasn’t');
    // a fail asks only for the box its reason has, never polarity
    form(app); app.run("failClicked(); pickFailReason('Cut flex'); commitReadingsSheet()"); app.stop();
    t.eq(J([last(app, j).result, last(app, j).miss]), J(['fail', undefined]), 'a visual fail: no reading asked for');
    form(app); app.run("failClicked(); pickFailReason('Bad earth')"); app.stop();
    app.run('setReadingsClass("I"); commitReadingsSheet()'); app.stop();
    t.ok(html(app).includes('Earth continuity is blank.') && !html(app).includes('Polarity isn’t'), 'an earth fail: the earth reading, not polarity');
    tap(app, 'readings-without'); app.stop();
    t.eq(last(app, j).miss, 'e', '…marked');

    // the CSV and the certificate
    app.run("state.readingsEnabled = false");
    t.eq(app.run(`csvCellValue('readingClass', state.sessions.find(s => s.id === ${J(j)}), state.sessions.find(s => s.id === ${J(j)}).items[0])`), 'I', 'the CSV has its readings with my own switch off');
    t.eq(app.run(`csvCellValue('readingClass', { id: 'x', businessId: ${J(TWO)} }, { readings: { class: 'I' } })`), '', '…another business’s job: by my switch, as before');
    app.run("setView('settingsReadings')");
    t.ok(html(app).includes('Jobs for Big Co always record readings') && !html(app).includes('Other Co'), 'my own Test Readings page says whose jobs don’t go by it');
    app.run("setView('settingsReportContent')");
    t.includes(html(app), 'report-show-readings', '…and the certificate’s readings switch is there');

    // blank start
    srv.rows = [ROW({ readings: true, need: ['earth'], blank: true }, 2)];
    await readAll(app);
    const k = open(app, BIG);
    pass(app);
    h = html(app);
    t.ok(!h.includes('value="&lt;0.1"') && h.includes('Type in each reading'), 'Start blank: nothing filled in');
    app.run("setReadingsField('insulation', '5'); setReadingsClass('II'); setReadingsClass('I')");
    t.eq(J([app.state().readingsDraft.earth, app.state().readingsDraft.insulation]), J(['', '5']), '…nor by changing the class; what was typed stays');
    app.run('cancelReadingsSheet()');
    // the switch off: back to my own
    srv.rows = [ROW({ readings: false, need: ['earth'], blank: true, photo: true }, 3)];
    await readAll(app);
    const l = open(app, BIG);
    pass(app);
    t.eq(J([app.state().readingsSheetOpen, job(app, l).items.length, last(app, l).miss]), J([false, 1, undefined]), 'readings switched off: one tap again, my own setting');
    app.run('state.readingsEnabled = true');
    pass(app);
    t.includes(html(app), 'value="&lt;0.1"', '…and with mine on, pre-filled');
    app.run("setReadingsField('earth', ''); commitReadingsSheet()"); app.stop();
    t.eq(J([job(app, l).items.length, last(app, l).miss]), J([2, undefined]), '…a blank one never asked about');
    void k;
  });

  /* ------------------------------------------------------------------ 123c */
  await t.group('123c — a fail: the photo and the reason asked for once, on the sheet; Add photo always there (5A 6A)', async () => {
    const app = await phone(cloud({ photo: true, reason: true }));
    const j = open(app, BIG);
    form(app); app.run('failClicked()');
    t.includes(html(app), 'id="fail-photo-strip"', 'the sheet has its photo row');
    app.run("pickFailReason('Cut flex')"); app.stop();
    let h = html(app);
    t.eq(job(app, j).items.length, 0, 'no photo: nothing saved yet');
    t.ok(h.includes('No photo yet.') && h.includes('Big Co asks for one on every fail') && h.includes('Save without it') && h.includes('id="fail-photo-strip"'), '…it says so, with Add photo right there');
    app.run("state.pendingPhotos.push({ url: 'blob:x' }); refreshFailPhotoStrip()");
    h = app.doc.getElementById('app').innerHTML;
    t.ok(h.includes('That’s everything.') && h.includes('>Save fail<'), 'a photo added: the sheet follows at once');
    app.run('commitPendingPhotos = () => {}');
    tap(app, 'rules-fail-save'); app.stop();
    t.eq(J([last(app, j).notes, last(app, j).miss, app.state().failModalOpen]), J(['Cut flex', undefined, false]), 'saved with the reason picked, no mark');
    app.run('state.pendingPhotos = []');

    form(app); app.run("failClicked(); state.failModalStage = 'other'; state.failOtherText = ''");
    tap(app, 'fail-other-save'); app.stop();
    t.ok(html(app).includes('No fail reason or photo yet.') && html(app).includes('Save without them'), '“Other…” left empty: both asked for, together');
    tap(app, 'rules-fail-back');
    t.eq(app.state().failModalStage, 'reasons', 'Go back: the reasons');
    app.run("state.failModalStage = 'other'; state.failOtherText = 'Melted'");
    tap(app, 'fail-other-save');
    tap(app, 'rules-fail-back');
    t.eq(J([app.state().failModalStage, app.state().failOtherText]), J(['other', 'Melted']), '…or what was typed, kept');
    tap(app, 'fail-other-save'); tap(app, 'rules-fail-save'); app.stop();
    t.eq(J([last(app, j).notes, last(app, j).miss]), J(['Melted', 'p']), 'Save without: the typed reason in, the photo marked');
    form(app); app.run('failClicked()'); tap(app, 'fail-other-save'); tap(app, 'rules-fail-save'); app.stop();
    t.eq(last(app, j).miss, 'pf', 'both missing: both marked');
    form(app); app.run("state.form.notes = 'Cracked case'; failClicked()"); tap(app, 'fail-other-save');
    t.ok(html(app).includes('No photo yet.'), 'a note already typed is a reason');
    app.run('cancelFailModal()'); app.stop();
    t.eq(job(app, j).items.length, 3, '× : nothing saved');

    // an item being changed, with a photo already
    const id = job(app, j).items[1].id;
    app.run(`photoN[${J(id)}] = 1; state.cursor = 1; loadFormForCursor(); failClicked(); pickFailReason('Cut flex')`); app.stop();
    t.eq(job(app, j).items[1].miss, undefined, 'a fail saved again with its photo there: not asked, the mark gone');
    app.run('photosSupported = () => false; state.cursor = state.sessions[0].items.length; loadFormForCursor()');
    form(app); app.run("failClicked(); pickFailReason('Cut flex')"); app.stop();
    t.eq(last(app, j).miss, 'p', 'a phone that can’t keep photos: never asked, still marked');

    const opt = await phone(cloud({ reason: true }));
    const k = open(opt, BIG);
    form(opt); opt.run('failClicked()');
    t.includes(html(opt), 'fail-photo-strip', 'photo not asked for: Add photo is still there');
    opt.run("pickFailReason('Cut flex')"); opt.stop();
    t.eq(J([job(opt, k).items.length, last(opt, k).miss]), J([1, undefined]), '…and no question');
  });

  /* ------------------------------------------------------------------ 123d */
  await t.group('123d — Copy last opens the sheet; Multi Pick, the tile and Log again log as before, marked (4A)', async () => {
    const app = await phone(cloud({ readings: true, need: ['earth'], photo: true }));
    const j = open(app, BIG);
    pass(app, 'Drill'); app.run("setReadingsField('earth', '0.05'); commitReadingsSheet()"); app.stop();
    app.run("state.form.location = 'Bay 2'; copyLastResult()"); app.stop();
    t.eq(J([app.state().readingsSheetOpen, job(app, j).items.length]), J([true, 1]), 'Copy last: the sheet, nothing logged yet');
    app.run('cancelReadingsSheet()');
    t.eq(J([app.state().readingsCopy, job(app, j).items.length]), J([false, 1]), 'cancelled: nothing, and forgotten');
    app.run("copyLastResult(); setReadingsField('earth', '0.07'); commitReadingsSheet()"); app.stop();
    t.eq(J([last(app, j).itemType, last(app, j).location, last(app, j).readings.earth, last(app, j).miss]), J(['Drill', 'Bay 2', '0.07', undefined]), 'OK: the same appliance, with its own readings');
    app.run("copyLastResult(); setReadingsField('earth', ''); commitReadingsSheet()"); app.stop();
    t.includes(html(app), 'Earth continuity is blank', 'a blank one is asked about here too');
    tap(app, 'readings-without'); app.stop();
    t.eq(J([job(app, j).items.length, last(app, j).itemType, last(app, j).miss]), J([3, 'Drill', 'e']), '…saved without, marked');
    app.run("copyLastResult(); setReadingsField('earth', '9'); commitReadingsSheet(); readingsChangeToFail(); pickFailReason('Bad earth', true); commitReadingsSheet()"); app.stop();
    t.eq(J([job(app, j).items.length, last(app, j).itemType, last(app, j).result, last(app, j).readings.earth]), J([4, 'Drill', 'fail', '9']), 'Change to FAIL from a copy: the same appliance, failed, its reading kept');
    app.run('copyLastResult()');
    t.eq(J([app.state().readingsSheetMode, app.run('readingsSheetFields().join()')]), J(['fail', 'earth']), 'a copied fail: the fail sheet, with the box its reason has');
    app.run("setReadingsField('earth', '8'); commitReadingsSheet()"); app.stop();
    t.eq(last(app, j).miss, 'p', '…a copied fail has no photo of its own: marked');

    app.run('repeatLastResult(2)'); app.stop();
    t.eq(J(job(app, j).items.slice(-2).map(i => i.miss)), J(['cp', 'cp']), 'Log again: logged, both marked');
    app.run('multiPickFire(0)'); app.stop();
    t.eq(J(job(app, j).items.slice(-2).map(i => i.itemType + i.miss)), J(['PCc', 'Leadc']), 'Multi Pick: logged, marked');
    app.run('qpTileSelect(1); passClicked()'); app.stop();
    t.eq(J(job(app, j).items.slice(-2).map(i => i.itemType + i.miss)), J(['PCc', 'Leadc']), 'a tile: the same');
    app.run('state.undoEnabled = true');
    t.eq(app.run('undoAvailable()'), true, '…and can be undone');
  });

  /* ------------------------------------------------------------------ 123e */
  await t.group('123e — a new job: a client and a site, asked for once (6A)', async () => {
    const app = await phone(cloud({ place: true }));
    const start = (client, site, biz) => { app.run(`state.newForm = { name: '', site: ${J(site)}, engineer: 'O', prefix: '', startNo: '1', show: true, clientId: ${J(client)}, siteId: '', businessId: ${J(biz || BIG)} }; createSession()`); app.stop(); };
    const n = () => app.state().sessions.length;
    const was = n();
    start('', 'Unit 4');
    t.ok(sheetText(app).includes('No client yet') && sheetText(app).includes('Big Co asks for a client and a site'), 'no client: asked');
    t.eq(n(), was, '…nothing made yet');
    press(app, 'confirm-sheet-no');
    t.eq(J([n(), app.state().newForm.site]), J([was, 'Unit 4']), 'Go back: the form as it was');
    start('', 'Unit 4'); press(app, 'confirm-sheet-yes');
    t.eq(J([n(), app.state().sessions[0].site, app.state().sessions[0].miss]), J([was + 1, 'Unit 4', 'k']), 'Start without: made, marked');
    start('Acme', '');
    t.includes(sheetText(app), 'No site yet', 'no site: asked');
    press(app, 'confirm-sheet-no');
    start('Acme', 'Unit 5');
    t.eq(J([n(), app.state().sessions[0].miss]), J([was + 2, undefined]), 'both given: straight in');
    start('', 'Unit 6', ONE);
    t.eq(J([n(), app.state().sessions[0].miss]), J([was + 3, undefined]), 'my own business’s job: never asked');
    const s = app.state().sessions[2];
    const gap = () => app.run(`rulesJobGaps(rulesForJob(state.sessions[2]), state.sessions[2]).lines.join()`);
    t.eq(gap(), 'No client and site on the job', 'marked until it has both');
    s.site = 'Acme — Unit 4';
    t.eq(gap(), '', '…and then not');
  });

  /* ------------------------------------------------------------------ 123f */
  await t.group('123f — locking lists what’s missing first: Job settings, Finish & lock, the Jobs list (7A)', async () => {
    const app = await phone(cloud({ photo: true, reason: true }));
    const bad = { instrumentId: 't1', instrumentSnapshot: { make: 'Seaward', model: 'P1' }, items: [{ id: 'i1', assetNo: '1', itemType: 'Kettle', location: 'A', notes: 'Cut', result: 'fail', miss: 'p' },
      { id: 'i2', assetNo: '2', itemType: 'Lamp', location: 'A', notes: '', result: 'fail', miss: 'pf' }, { id: 'i3', assetNo: '3', itemType: 'Fan', location: 'A', notes: '', result: 'pass' }] };
    const settings = (j) => app.run(`state.activeId = ${J(j)}; startEditSession(); state.editForm.locked = true; state.editForm.engineer = 'Changed'; saveSessionEdits()`);
    let j = open(app, BIG, bad);
    settings(j); app.stop();
    let s = sheetText(app);
    t.ok(s.includes('Something’s missing') && s.includes('<li>2 items with no photo</li>') && s.includes('<li>1 item with no fail reason</li>'), 'Job settings: what’s missing, counted');
    t.eq(J([job(app, j).locked, job(app, j).lockedAt, job(app, j).engineer]), J([false, undefined, 'Changed']), '…not locked yet; everything else on the page saved');
    press(app, 'choice-sheet-no');
    t.eq(job(app, j).locked, false, 'Cancel: not locked');
    settings(j); press(app, 'choice-sheet-1');
    t.ok(job(app, j).locked === true && !!job(app, j).lockedAt && !!job(app, j).tester, 'Lock anyway: locked, with its time and tester');
    t.ok(app.run(`parseStoredSessions(localStorage.getItem(STORAGE_KEY)).some(x => x.id === ${J(j)} && x.locked === true)`), '…and stored');
    const n = app.doc.querySelectorAll('.bulk-sheet').length;
    settings(j); app.stop();
    t.eq(J([job(app, j).locked, app.doc.querySelectorAll('.bulk-sheet').length]), J([true, n]), 'saved again already locked: nothing asked');

    j = open(app, BIG, bad);
    app.run("setView('sessions')");
    app.run(`state.exportWarnSessionId = ${J(j)}; lockFromReopenWarning()`); app.stop();
    t.ok(sheetText(app).includes('2 items with no photo') && !job(app, j).locked, 'the Jobs list’s Lock job: asked');
    press(app, 'choice-sheet-1');
    t.eq(J([job(app, j).locked, app.state().view]), J([true, 'sessions']), '…Lock anyway: locked, still on the Jobs list');

    j = open(app, BIG, bad);
    app.run(`setView('sessions'); lockJobFinishAsk(${J(j)})`);
    t.ok(sheetText(app).includes('2 items with no photo') && !sheetText(app).includes('Finish and lock this job?'), 'Finish & lock: this question in place of its own');
    press(app, 'choice-sheet-0');
    const h = html(app);
    t.eq(J([app.state().view, app.state().activeId, job(app, j).locked]), J(['overview', j, undefined]), 'Show me: that job’s Overview, not locked');
    t.ok(h.includes('Kettle') && h.includes('Lamp') && !h.includes('>Fan<'), '…on the items in question');
    app.run(`lockJobFinishAsk(${J(j)})`); press(app, 'choice-sheet-1');
    t.ok(job(app, j).locked && app.toasts.includes('Job locked — the office makes its certificate'), '…Lock anyway: locked, said as before');

    j = open(app, BIG, { items: [bad.items[2]] });
    settings(j); app.stop();
    t.eq(job(app, j).locked, true, 'nothing missing: straight to locked');
    j = open(app, TWO, bad);
    settings(j); app.stop();
    t.eq(job(app, j).locked, true, 'another business’s job: never asked');
  });

  /* ------------------------------------------------------------------ 123g */
  await t.group('123g — the SQL in step; R1–R6; isolation 42a–42c', () => {
    const mig = read('supabase/v179-business-rules.sql');
    const end = '-- ================================================================ end V179\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V179\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 4000, 'the migration has its definitions');
    t.ok(read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets them byte for byte, as schema.sql’s last section');
    t.includes(block, 'revoke all on public.business_rules from public, anon, authenticated;', 'the table closed to the app');
    t.includes(block, 'who := public._place_gate(o, true);', 'changed by the Owner, a Team leader or the Office (8A)');
    t.includes(block, "perform pg_advisory_xact_lock(hashtextextended('patgo_rules:' || o::text, 0));", 'one change at a time');
    t.includes(block, 'if r.rev is distinct from was then', 'never over a newer change');
    t.includes(block, 'm.user_id = auth.uid()', 'only the businesses I’m in');
    t.excludes(block, 'public.sessions', '⚠ no job is ever refused for a rule (1A)');
    for (let n = 1; n <= 6; n++) t.ok(new RegExp('^select ' + n + ", '", 'm').test(mig), `self-check R${n}`);
    const iso = read('supabase/isolation-test.sql');
    for (const k of ['42a', '42b', '42c']) t.includes(iso, `['${k}|`, `isolation ${k}`);
  });

  /* ------------------------------------------------------------------ 123h */
  await t.group('123h — the mark goes once it’s there, or the rule isn’t; the Overview and the look from the cloud', async () => {
    const app = await phone(cloud(ALL));
    const gaps = (item, rules) => app.run(`rulesItemGaps(${J(DOC(rules || ALL))}, ${J(item)}).join('')`);
    const F = (x) => Object.assign({ id: 'z', result: 'fail', notes: '', miss: 'pf' }, x);
    t.eq(gaps(F()), 'pf', 'a fail with neither');
    app.run('photoN.z = 2'); t.eq(gaps(F()), 'f', 'a photo added since: only the reason'); app.run('photoN = {}');
    t.eq(gaps(F({ notes: 'Cut' })), 'p', 'a reason since');
    t.eq(gaps(F({ result: 'pass' })), '', 'a PASS now: neither');
    t.eq(gaps(F(), { photo: true }), 'p', 'the reason rule off: not that one');
    t.eq(gaps(F(), { reason: true }), 'f', '…nor the photo rule off: not that one');
    t.eq(gaps(F({ miss: undefined })), '', 'saved before the rules: never marked');
    t.eq(gaps(F({ miss: 'zz<b>pp' })), 'p', 'letters PATGo never made: ignored, each once');
    t.eq(gaps({ result: 'pass', miss: 'c' }), 'c', 'no readings at all');
    t.eq(gaps({ result: 'pass', miss: 'c', readings: { class: 'I' } }), '', '…the office adds them: gone');
    t.eq(gaps({ result: 'pass', miss: 'eilo', readings: { class: 'I', earth: '0.1' } }), 'ilo', 'each reading by itself');
    t.eq(gaps({ result: 'pass', miss: 'eo', readings: { class: 'II' } }), '', 'corrected to Class II: nothing it hasn’t');
    t.eq(gaps({ result: 'pass', miss: 'elo', readings: { class: 'I' } }, { readings: true, need: ['earth'] }), 'e', 'a reading no longer needed: not that one');
    t.eq(gaps({ result: 'pass', miss: 'ce', readings: { class: 'I' } }, { need: ['earth'] }), '', 'readings switched off: none of it');

    const items = [{ id: 'i1', assetNo: '1', itemType: 'Kettle', location: 'A', notes: '<b>x', result: 'fail', miss: 'p' },
      { id: 'i2', assetNo: '2', itemType: 'Lamp', location: 'A', notes: '', result: 'pass', miss: 'c' }, { id: 'i3', assetNo: '3', itemType: 'Fan', location: 'A', notes: '', result: 'pass' }];
    const j = open(app, BIG, { items });
    app.run("setView('overview')");
    let h = html(app);
    t.ok(h.includes('<li>1 item with no readings</li><li>1 item with no photo</li>') && h.includes('Missing: photo') && h.includes('Missing: readings'), 'the Overview: the count, and each item’s own line');
    tap(app, 'rules-filter'); h = html(app);
    t.ok(h.includes('Kettle') && !h.includes('>Fan<') && h.includes('Show all items'), 'Show only these items');
    app.run("photoN.i1 = 1; state.sessions[0].items[1].readings = { class: 'II' }"); h = html(app);
    t.ok(!h.includes('id="rules-card"') && h.includes('Nothing missing.') && h.includes('data-action="rules-filter"'), 'all put right: nothing left, and a way back');
    tap(app, 'rules-filter'); t.includes(html(app), 'Fan', '…to every item');
    app.run(`photoN = {}; state.showMissingOnly = true; openSession(${J(j)}, { cursor: 0 })`); app.stop();
    t.eq(app.state().showMissingOnly, false, 'opening a job: the filter off');
    t.includes(html(app), 'Missing: photo. Add it below.', 'the item itself says how to put it right');
    app.run("state.sessions[0].items[0].miss = 'pf'; state.sessions[0].items[0].notes = ''");
    t.includes(html(app), 'Tap FAIL again to add it.', '…a fail with no reason too');

    // the office, looking at it in the cloud
    const look = (extra) => app.run(`(() => { const p = rulesLookParts(Object.assign({ org: ${J(BIG)}, row: { mine: false }, doc: { items: ${J(items)} } }, ${J(extra || {})})); return p.head + '|' + p.of(${J(items[0])}); })()`);
    t.ok(look().includes('1 item with no photo') && look().includes('|<div class="item-miss">Missing: photo</div>'), 'the look: the count and the item’s line (7A)');
    t.ok(!look({ ph: { list: [{ id: 'q', item: 'i1' }] } }).includes('photo'), '…its photos shown, with one for that item: gone');
    t.includes(look({ ph: { list: [{ id: 'q', item: 'other' }] } }), 'Missing: photo', '…one for another item: not');
    t.eq(look({ org: TWO }), '|', 'a business without rules: nothing');
    app.run(`state.cloudLook = { org: ${J(BIG)}, row: { mine: false, title: 'Yard', date: '2026-12-16', photos: 0 }, doc: { id: 'd', locked: true, items: ${J(items)} } }; document.getElementById('app').insertAdjacentHTML && 0;
      globalThis.lookBody = { innerHTML: '' }; const g = document.getElementById.bind(document); document.getElementById = (i) => i === 'cloud-look-body' ? lookBody : g(i); renderCloudLookBody(state.cloudLook); document.getElementById = g;`);
    const body = app.run('lookBody.innerHTML');
    t.ok(body.includes('id="rules-look"') && body.includes('Missing: photo'), '…drawn on the sheet');
  });

  /* ------------------------------------------------------------------ 123i */
  await t.group('123i — the page: who may, exactly the calls, never over a newer change; reading, leaving, junk (8A)', async () => {
    const srv = cloud(null, 'office');
    const app = await phone(srv);
    t.includes(app.run('rulesBizHTML(businessList()[0], 0)'), 'No rules yet.', 'the Business card offers it');
    t.eq(app.run('rulesBizHTML(businessList()[2], 2) + rulesBizHTML(businessList()[1], 1)'), '', '…not to a business of one, nor an Engineer where there are none');
    app.run("setView('cloudBusiness')");
    tap(app, 'rules-open', BIG);
    let h = html(app);
    t.ok(h.includes('Off — everyone uses their own setting') && !h.includes('rules-need-earth') && h.includes('Optional — Add photo is still there on every fail') && !h.includes(' checked'), 'the page: everything off, and off says what it means');
    await set(app, 'rules-set', true, 'readings'); await tick(3); app.stop();
    t.eq(J(calls(srv, 'rules_save').map(c => c.body)), J([{ o: BIG, doc: DOC({ readings: true, need: ['earth', 'insulation'] }), was: null }]), 'one tap: readings on, earth and insulation ticked to begin with');
    await until(() => !app.state().rulesUI.busy);
    h = html(app);
    t.ok(h.includes('On for everyone') && /id="rules-need-earth"[^>]* checked/.test(h) && !/id="rules-need-polarity"[^>]* checked/.test(h), '…the page has them');
    await set(app, 'rules-need', true, 'polarity'); await until(() => !app.state().rulesUI.busy);
    await set(app, 'rules-need', false, 'insulation'); await until(() => !app.state().rulesUI.busy);
    t.eq(J([calls(srv, 'rules_save').pop().body.doc.need, calls(srv, 'rules_save').pop().body.was]), J([['earth', 'polarity'], 2]), 'the ticks, each naming the change it began from');
    await set(app, 'rules-set', false, 'readings'); await until(() => !app.state().rulesUI.busy);
    t.eq(J(srv.rows[0].d.need), J(['earth', 'polarity']), 'switched off in one tap: the ticks kept for next time (2A)');
    t.eq(app.run(`rulesOf(${J(BIG)})`), null, '…and nothing is asked for');
    const c1 = calls(srv, 'rules_save').length;
    await set(app, 'rules-earth', '0.9'); await set(app, 'rules-earth', 'x');
    t.eq(calls(srv, 'rules_save').length, c1, 'an odd earth limit: refused here');
    await set(app, 'rules-earth', '0,2'); await until(() => !app.state().rulesUI.busy);
    t.eq(srv.rows[0].d.earth, '0.20', '…a good one goes');

    srv.rows = [ROW({ place: true }, 9, 'Tina')];
    await set(app, 'rules-set', true, 'photo'); await until(() => !app.state().rulesUI.busy);
    t.eq(J(srv.rows[0].d), J(DOC({ place: true })), 'someone changed them first: nothing written over theirs');
    t.ok(app.toasts.some(x => /^Tina changed the rules just before you/.test(x)), '…said');
    t.ok(/id="rules-place"[^>]* checked/.test(html(app)) && !/id="rules-photo"[^>]* checked/.test(html(app)), '…and theirs shown');
    app.run('navigator.onLine = false');
    await set(app, 'rules-set', true, 'photo'); await until(() => !app.state().rulesUI.busy);
    t.eq(app.state().rulesUI.busy, false, 'no signal: the page is free again');
    t.ok(app.toasts.includes('You need a signal to change the rules.') && !/id="rules-photo"[^>]* checked/.test(html(app)), 'no signal: said, the switch back');
    app.run('navigator.onLine = true; state.rulesUI.busy = true');
    const c2 = calls(srv, 'rules_save').length;
    await set(app, 'rules-set', true, 'photo'); await tick(5);
    t.eq(calls(srv, 'rules_save').length, c2, 'one on its way: a second tap waits its turn');
    app.run('state.rulesUI.busy = false');
    srv.noSql = true;
    await set(app, 'rules-set', true, 'photo'); await until(() => !app.state().rulesUI.busy);
    t.includes(sheetText(app), 'the V179 database update', 'no V179 SQL: said');
    tap(app, 'back-to-settings');
    t.eq(app.state().view, 'cloudBusiness', 'Back: where it was opened from');

    const s2 = cloud({ photo: true }, 'engineer');
    const eng = await phone(s2);
    t.includes(eng.run('rulesBizHTML(businessList()[0], 0)'), 'Asks for: a photo on every fail', 'an Engineer is told what’s asked');
    tap(eng, 'rules-open', BIG);
    t.ok((html(eng).match(/<input[^>]*>/g) || []).every(x => x.includes('disabled')), '…and can change none of it');
    await set(eng, 'rules-set', false, 'photo');
    t.eq(calls(s2, 'rules_save').length, 0, '…by any route');

    // reading
    await readAll(eng);
    t.eq(calls(s2, 'business_rules').pop().body.have, 'S' + J(s2.rows), 'the stamp goes with the read: nothing unchanged is sent again');
    t.eq(stored(eng).rows.length, 1, '…and nothing is lost by it');
    const j = open(eng, BIG); html(eng);
    s2.rows = [ROW({ readings: true, need: [] }, 2)];
    await readAll(eng);
    pass(eng);
    t.eq(J([eng.state().readingsSheetOpen, job(eng, j).items.length]), J([false, 1]), 'a rule changed while the job is on screen: not under a finger');
    eng.run(`openSession(${J(j)})`); eng.stop(); pass(eng);
    t.eq(eng.state().readingsSheetOpen, true, '…opened again: the new one');
    eng.run('cancelReadingsSheet()');
    s2.rows.push({ junk: true, o: 'x', d: {} }, { junk: true, o: TWO, d: 'no' });
    s2.rows[0].d = { photo: 'yes', readings: true, need: ['earth', '<b>'], earth: '7', x: 1 }; s2.rows[0].b = 'E';
    await readAll(eng);
    t.eq(J(stored(eng).rows.map(r => r.d)), J([DOC({ readings: true, need: ['earth'] })]), 'anything PATGo didn’t make is dropped');
    s2.businesses = s2.businesses.filter(b => b.id !== BIG); s2.businesses[0].is_default = true;
    await readAll(eng);
    eng.run("setView('sessions')");
    t.eq(J([stored(eng).rows.length, eng.run(`rulesForJob(state.sessions.find(s => s.id === ${J(j)}))`)]), J([0, null]), 'out of the business: its rules are off this phone');
    const old = await phone(cloud(ALL));
    old.run("const v = JSON.parse(localStorage.getItem('pat:rules')); v.u = 'someone'; localStorage.setItem('pat:rules', JSON.stringify(v))");
    t.eq(old.run(`rulesOf(${J(BIG)})`), null, 'another account’s: not used');
    t.excludes(old.run('JSON.stringify(buildBackup ? buildBackup() : {})'), 'pat:rules', 'never in a backup');
    const s3 = cloud(ALL); s3.noSql = true;
    const none = await phone(s3); const nj = open(none, BIG); pass(none);
    t.eq(job(none, nj).items.length, 1, 'no V179 SQL: everything as before');
  });

  /* ------------------------------------------------------------------ 123j */
  await t.group('123j — release: V179, cache pat-v179, What’s new one line, About V179 / V178 / V177, rules.js wired in', () => {
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION'), 'V179', 'APP_VERSION V179');
    t.eq(rel.run('WELCOME_VERSION'), 'V179', 'What’s new rolled (a feature release)');
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v179';", 'cache key pat-v179');
    t.includes(read('sw.js'), "  './rules.js',          // V179", 'rules.js precached');
    const idx = read('index.html');
    t.ok(idx.indexOf('src="words.js"') < idx.indexOf('src="rules.js"') && idx.indexOf('src="rules.js"') < idx.indexOf('src="scanner.js"'), 'rules.js after business.js, before the input files');
    const core = read('render-core.js');
    const at = core.indexOf('<ul class="welcome-list sheet-scroll">');
    const copy = core.slice(at, core.indexOf('</ul>', at));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line');
    t.includes(copy, '<li><strong>Rules for a team.</strong>', '…the rules');
    t.includes(copy, 'Working on your own, nothing changes.</li>', '…and who it isn’t for');
    const help = read('render-help.js');
    const x = help.indexOf('<p><strong>V179</strong>'), y = help.indexOf('<p><strong>V178</strong>'), z = help.indexOf('<p><strong>V177</strong>');
    t.ok(x > -1 && y > x && z > y, 'About: V179, V178, V177');
    t.eq((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).length, 3, 'About: three versions');
    t.includes(help, 'A business can set what its jobs ask for, on the Business page under Rules', 'About: V179’s line');
    t.includes(read('rules.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'the copyright');
    for (const skip of ['rules.js', 'business.js']) {
      const none = freshApp({ skip: [skip], tolerateLoadErrors: true });
      let drew = '';
      try {
        drew = none.run("state.newForm = { name: '', site: 'S1', engineer: 'A', prefix: '', startNo: '1', show: true, clientId: '', siteId: '' }; createSession(); state.form.itemType = 'Odd'; state.form.location = 'X'; passClicked(); state.form.itemType = 'Odd'; failClicked(); pickFailReason(null); copyLastResult(); setView('overview'); document.getElementById('app').innerHTML + renderSettingsReadings() + activeSession().items.length + (activeSession().items.some(i => 'miss' in i))");
        none.stop && none.stop();
      } catch (e) { drew = 'threw ' + e.message; }
      t.ok(drew.endsWith('3false') && drew.includes('Record readings'), `without ${skip}: logging, failing, copying and the Overview as before`);
    }
  });
};
