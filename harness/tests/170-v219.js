/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   170 — V219: what the second full test found (R122 1A 2A 3A 4A).
     170a  the certificate number box: not an Engineer's on a firm's job; one typed before can only come off.
     170b  a client list somebody emptied stays empty; the first-run fill splits client and site.
     170c  the office corrects a fail to a pass: asked about its notes.
     170d  two people planned from one first number at one site: asked once.
     170e  restoring a backup made signed out; Quick Pick Items on a small phone; the Office's tutorials.
     170f  the 100 moment is seven taps on What's new, counted apart from the title's.
     170g  the SQL in step (its answers: harness/rig/v219-scenarios.sql, in a real Postgres).
     170h  release V219. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp, withSession, withItem } = require('../fixture');
const X = require('./106-v167.js').kit, V = require('./130-v185.js').kit, K = require('./103-v164.js').kit;
const { O, ED, TOM, BIG } = K;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const click = (app, id) => { const b = app.doc.getElementById(id); if (!b) throw new Error('no ' + id); b.dispatchEvent({ type: 'click' }); };

module.exports = async function run() {
  await t.group('170a — V219: the certificate number box', () => {
    const app = freshApp(); withSession(app, { site: 'Acme — Unit 1' }); withItem(app, { result: 'pass' }); app.run("state.reportSettings.enabled = state.reportSettings.certEnabled = true; state.view = 'overview'; render()");
    const box = () => { app.fn('render')(); return app.run("document.getElementById('app').innerHTML").includes('id="session-cert-no"'); }, id = app.run('activeSession().id'), no = () => app.run("activeSession().certNo || ''");
    t.ok(box(), 'your own job: there, as before'); app.fn('setSessionCertNo')(id, 'A-1'); t.eq(no(), 'A-1', '…and it takes a number');
    app.run("activeSession().certNo = ''; businessCertHidden = () => true"); t.notOk(box(), 'an Engineer on a firm’s job: not there');
    app.fn('setSessionCertNo')(id, 'BT-0077'); t.eq(no(), '', '…nor taken by any other way in'); t.includes(app.doc.body.children.map((c) => c.textContent).join(' '), 'The office gives this job its certificate number.', '…and it says why');
    app.run("activeSession().certNo = 'BT-0077'"); t.ok(box(), 'one typed before V219: shown'); app.fn('setSessionCertNo')(id, 'BT-0078'); t.eq(no(), 'BT-0077', '…not changed'); app.fn('setSessionCertNo')(id, ''); t.eq(no(), '', '…but taken off');
    app.run("activeSession().certNo = 'BT-0077'; activeSession().reportAt = '2026-12-01T10:00:00.000Z'"); t.notOk(box(), 'the office has made it: not theirs to touch');
    app.run('state.reportSettings.certEnabled = false; businessCertHidden = () => false'); t.notOk(box(), 'numbers switched off: nobody’s');
  });

  await t.group('170b — V219: an emptied client list stays empty', () => {
    const jobs = (extra) => { const a = freshApp(); a.run("state.sessions = [{ id: 'j1', site: 'Free Co — Mill Lane', items: [] }, { id: 'j2', site: 'Free Co — Dock Road', items: [] }, { id: 'j3', site: 'Corner Shop', items: [] }]; save()"); const ls = Object.assign({}, a.storage._snapshot(), extra); for (const k of Object.keys(ls)) if (ls[k] === null) delete ls[k]; return freshApp({ localStorage: ls }); };
    const says = (a) => J(JSON.parse(a.run('JSON.stringify([state.clients.map((c) => c.name), state.sites.map((s) => s.name)])')));
    t.eq(says(jobs({ 'pat:clients': '[]', 'pat:sites': '[]' })), J([[], []]), 'the last client deleted, PATGo opened again: still empty');
    t.eq(says(jobs({ 'pat:clients': null, 'pat:sites': null })), J([['Free Co', 'Corner Shop'], ['Mill Lane', 'Dock Road', 'Corner Shop']]), 'no list ever: filled once, one client with its two sites');
    t.eq(says(jobs({ 'pat:clients': null, 'pat:sites': '[]' })), J([[], []]), 'either one saved is a list saved');
  });

  await t.group('170c — V219: a fail corrected to a pass', async () => {
    const start = async (v) => { const app = await X.ready(); await X.lookAt(app, ED + '|ZZFIX'); X.lookTap(app, 'fix', 'k1'); X.fillFrom(app); X.fill(app, Object.assign({ result: 'pass' }, v)); await X.save(app, 'Tapped wrong'); return app; };
    const n = (app) => app.srv.fixes.length, it = (app) => app.state().cloudLook.doc.items[0];
    let app = await start(); t.eq(n(app), 0, 'asked first: nothing sent'); const b = app.doc.body.children.map((c) => c.innerHTML || '').join('');
    t.includes(b, 'This item’s notes say “Cracked plug”. The certificate will print them beside a PASS.', 'it says what would print'); t.includes(b, 'Clear the notes', 'words that aren’t one of the reasons: clear them');
    const z = Number(app.doc.body.children.filter((c) => c.id === 'cloud-fix-sheet')[0].style.zIndex), over = app.doc.body.children.filter((c) => (c.innerHTML || '').includes('choice-sheet-0'))[0]; t.ok(Number(over.style.zIndex) > z, 'in front of the correction, not behind it');
    click(app, 'choice-sheet-0'); await tick(6); t.eq(J([n(app), it(app).result, it(app).notes || '']), J([1, 'pass', '']), 'Clear: a pass, no notes'); t.eq(app.srv.fixes[0].reason, 'Tapped wrong', '…with the reason given');
    app = await start(); click(app, 'choice-sheet-1'); await tick(6); t.eq(J([it(app).result, it(app).notes]), J(['pass', 'Cracked plug']), 'Keep: as they were');
    app = await start(); click(app, 'choice-sheet-no'); await tick(3); t.eq(n(app), 0, 'Cancel: nothing sent'); t.ok(app.state().cloudFix, '…the correction still open'); await X.save(app, 'Tapped wrong'); t.eq(n(app), 0, '…and asked again');
    app = await start({ notes: 'Lead replaced' }); await tick(3); t.eq(n(app), 1, 'notes changed in the same correction: not asked');
    app = await X.ready(); await X.lookAt(app, ED + '|ZZFIX'); app.run("state.failReasons = ['Cracked plug']"); X.lookTap(app, 'fix', 'k1'); X.fillFrom(app); X.fill(app, { result: 'pass' }); await X.save(app, 'r'); t.includes(app.doc.body.children.map((c) => c.innerHTML || '').join(''), 'Remove the fail reason (clears the notes)', 'one of the reasons: named as that');
    t.eq(J(app.fn('stripFailReasons')('Shed — Cracked plug', { businessId: BIG })), J({ text: 'Shed', found: true }), '…and only it comes out');
  });

  await t.group('170d — V219: one first number for two', async () => {
    const plan = (app, v, who) => { V.el(app, 'as-client').value = v[0]; V.el(app, 'as-site').value = v[1]; for (const [u, f] of who) { const b = V.el(app, 'as-who-' + u); b.checked = true; b.dispatchEvent({ type: 'change' }); V.el(app, 'as-first-' + u).value = f; } };
    const srv = V.cloud(), app = await V.planned(srv), sent = () => srv.said('assign_save').length, words = () => app.doc.body.children.map((c) => c.innerHTML || '').join('');
    K.tap(app, 'assign-edit', ''); plan(app, ['Acme Ltd', 'Unit 9'], [[ED, 'E-5000'], [TOM, 'e-5000']]); await app.fn('assignSave')();
    t.eq(sent(), 0, 'two from one number: asked first'); t.includes(words(), 'Eddie and Tom would start from E-5000 at this site', 'it names them and the number');
    click(app, 'confirm-sheet-no'); await tick(3); t.eq(sent(), 0, 'Go back: nothing saved'); t.ok(app.run('!!_assignSheet'), '…what was typed still there');
    await app.fn('assignSave')(); click(app, 'confirm-sheet-yes'); await tick(8); t.eq(sent(), 2, 'Use it anyway: both saved');
    const s2 = V.cloud(), b = await V.planned(s2); K.tap(b, 'assign-edit', ''); plan(b, ['Acme Ltd', 'Unit 9'], [[ED, '100'], [TOM, '500']]); await b.fn('assignSave')(); await tick(8); t.eq(s2.said('assign_save').length, 2, 'different numbers: not asked');
    const same = (rows, at, jobs) => { b.run(`_assignOf(${J(BIG)}).rows = ${J(rows)}`); return b.run(`JSON.stringify(_assignSameFirst({ o: ${J(BIG)}, id: 'me' }, ${J(at)}, ${J(jobs)}))`); };
    const row = (x) => Object.assign({ id: 'r1', o: BIG, u: ED, c: 'Acme Ltd', s: 'Unit 9', f: '100', st: '' }, x), at = { c: ' acme  ltd', s: 'UNIT 9' }, me = [{ u: TOM, f: '100' }];
    t.includes(same([row()], at, me), 'Tom', 'one planned there already counts'); t.eq(same([row({ st: 'x' })], at, me), 'null', '…not once it’s started'); t.eq(same([row({ s: 'Unit 8' })], at, me), 'null', '…nor at another site'); t.eq(same([row({ id: 'me' })], at, me), 'null', '…nor the one being changed');
    t.eq(same([row({ f: '' })], at, [{ u: TOM, f: '' }]), 'null', 'no number: nothing to clash');
    t.includes(read('assign.js'), '_assignSameFirst(v, d, [{ u: d.u, f: d.f }])', 'changing one already planned asks too');
  });

  await t.group('170e — V219: three small ones', () => {
    t.includes(read('backup.js'), 'This backup was made without an account. Restoring puts its', 'a free user’s backup is called what it is'); t.excludes(read('backup.js'), 'made before backups recorded', '…not an old one');
    const css = read('styles.css').split('.preset-actions-row {')[1].split('}')[0]; t.includes(css, 'flex-wrap: wrap;', 'Quick Pick Items: the buttons go on two lines, never off the side');
    const app = freshApp(), may = (id) => app.run(`tutorialMay(TUTORIALS.find((d) => d.id === '${id}'))`), how = () => app.fn('tutShowMeHowHTML')('settingsUser');
    t.eq(J([may('engineer'), may('branding'), !!how()]), J([true, true, true]), 'whoever tests: offered'); app.run('officeOnly = () => true'); t.eq(J([may('engineer'), may('branding'), !!how()]), J([false, true, false]), 'the Office: not Engineer & Tester, in Tutorials or on the page');
  });

  await t.group('170f — V219: the 100 moment', () => {
    const app = freshApp(), tap = (a, n) => { for (let i = 0; i < n; i++) K.tap(app, a); }; app.fn('setView')('settingsAbout');
    tap('about-new-tap', 6); t.notOk(app.state().partyOpen, 'six taps: nothing yet'); tap('about-title-tap', 1); t.notOk(app.state().partyOpen || app.state().egg, 'one on the title starts that count, and finishes neither');
    tap('about-new-tap', 7); t.ok(app.state().partyOpen, 'seven on What’s new: it plays'); t.notOk(app.state().egg, '…and not the self-test');
    for (const f of ['render-help.js', 'render-core.js', 'README.md']) t.excludes(read(f), 'V100 moment again', 'said nowhere: ' + f);
  });

  await t.group('170g — V219: the SQL', () => {
    const sql = read('supabase/v219-client-list.sql'), a = sql.indexOf('-- ================================================================ V219\n'), z = '-- ================================================================ end V219\n', block = sql.slice(a, sql.indexOf(z) + z.length).trimEnd();
    t.ok(a > 0 && block.length > 3500 && read('supabase/schema.sql').trimEnd().endsWith(block), 'a new project gets the SQL byte for byte, as schema.sql’s last section'); t.includes(sql, 'Run supabase/v217-known-faults.sql first', 'it says what it needs');
    t.includes(block, 'after insert or update of doc, org_id, deleted on public.sessions', 'every job is looked at as it arrives'); t.includes(block, 'exception when others then\n    null;', '…and never refused for it'); t.includes(block, 'revoke all on function public._places_from_job() from public, anon, authenticated;', 'closed to the app');
    t.ok(block.indexOf('then return null; end if;') < block.indexOf('org_size'), 'an ordinary save stops before it asks anything');
  });

  await t.group('170h — release V219', () => {
    const app = freshApp(); t.eq(J([app.run('APP_VERSION'), app.run('WELCOME_VERSION')]), J(['V219', 'V219']), 'the version, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v219';", 'cache key pat-v219');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), w = core.slice(i, core.indexOf('</ul>', i));
    t.eq((w.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(w, '<li><strong>A business&rsquo;s client list starts itself.</strong>', '…this one'); t.includes(w, 'due from day one.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V219', 'V218', 'V217']), 'About: three versions'); t.includes(help, 'client list now starts with its first job, whoever does it', 'V219’s line');
  });
};
