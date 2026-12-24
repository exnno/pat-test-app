/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   154 — V207: what the full test found, part 2 (R112).
     154a  Jobs: search by certificate number; a job waiting for a decision; a locked job's notes.
     154b  a correction: the open job's heading; the reason box; Certificates and Clients & Sites say it right.
     154c  certificate settings: the number as it is typed; a template takes what is on the screen.
     154d  Today: one place at a time; somebody moved to the Office keeps their name; invites.
     154e  Retests: hidden ones, an empty page, a changed period at once.
     154f  New job, Quick Pick, Engineer & Tester.
     154g  Reset, Restore, Delete.
     154h  Classic's later pages; a square signature.
     154i  a narrowed window; words; styles; release V207.
   ⚠ CANNOT PROVE: how any of it looks (Chrome did), or a real phone. */
'use strict';
const fs = require('fs'), path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp, withSession, withItem } = require('../fixture');
const { html } = require('./103-v164.js').kit;
const R = require('./135-v190.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const el = (app, id) => app.doc.getElementById(id);
const show = (app, v) => { app.run(`state.welcomeSeen = true; state.view = '${v}'; render()`); return html(app); };
const catches = (app, fn) => app.run(`globalThis._got = []; ${fn} = (o) => { _got.push(o); }`);
const got = (app) => JSON.parse(app.run('JSON.stringify(_got)'));

module.exports = async function () {
  await t.group('154a — Jobs: the search, a job waiting for a decision, a locked job’s notes', () => {
    const app = freshApp(), s = withSession(app, { site: 'Mill' }); withItem(app, {});
    app.run("state.sessions[0].certNo = 'BT-0012'; state.sessions[0].combined = { id: 'c', no: 'CC-7', n: 2 }");
    const find = (q) => app.run(`filteredSessions(state.sessions, ${J(q)}).length`);
    t.eq(find('bt-0012'), 1, 'its certificate number finds it'); t.eq(find('cc-7'), 1, '…and a combined one’s'); t.eq(find('bt-0013'), 0, 'another doesn’t');
    t.eq(app.fn('heldJobsBannerHTML')(), '', 'nothing waiting: no line');
    app.run("_syncHeldNote({ kind: 'session', id: state.sessions[0].id, reason: 'both-changed', name: 'Mill <b>', localItems: 1, cloudItems: 1 })");
    const jobs = show(app, 'sessions'); t.includes(jobs, 'id="held-banner"', 'one waiting: the Jobs list says so'); t.includes(jobs, 'Mill &lt;b&gt; was changed in two places', '…naming it, as text'); t.includes(app.fn('jobsBanners')().held, 'data-action="sync-held-go"', '…and opens the question'); t.includes(read('today.js'), '+ b.held :', 'Today shows it too');
    app.run('state.activeId = state.sessions[0].id'); t.includes(show(app, 'overview'), 'This job was changed on your other device too.', 'and Overview');
    app.run("_syncHeldSave([{ kind: 'session', id: state.sessions[0].id, reason: 'both-changed', name: 'Mill', fix: { who: 'Una', role: 'office', wait: true, ch: [] } }])"); t.eq(app.fn('heldJobsBannerHTML')(), '', 'one that joins by itself asks nothing');
    app.run("_syncHeldSave([{ kind: 'client', id: 'c1', reason: 'both-changed', name: 'Acme' }])"); t.eq(app.fn('heldJobsBannerHTML')(), '', 'a client isn’t a job');
    app.run("_syncHeldSave([]); state.sessions[0].notes = 'Ask for <i>Jo'; state.sessions[0].locked = true"); const over = show(app, 'overview');
    t.includes(over, 'Ask for &lt;i&gt;Jo', 'a locked job’s notes are there to read'); t.excludes(over, 'id="session-notes"', '…not to change'); t.includes(over, '<div class="progress">1 item ·', '1 item, not 1 items');
    app.run("state.sessions[0].notes = '  '"); t.excludes(show(app, 'overview'), 'ov-notes-read', 'none: no heading over nothing');
  });

  await t.group('154b — a correction, and what the lists say', () => {
    const app = freshApp(); app.run(`globalThis.ti = document.createElement('h2'); ti.id = 'office-side-title'; globalThis.su = document.createElement('p'); su.id = 'office-side-sub'; byId_ = document.getElementById.bind(document); globalThis.mine = { 'office-side-title': ti, 'office-side-sub': su }; document.getElementById = (i) => mine[i] || byId_(i);
      state.cloudLook = { id: 'J1', user: 'u', row: { id: 'J1', user: 'u', title: 'Old', client: 'Acme', date: '2026-12-01' } }; _cloudFixFollow(state.cloudLook, { site: 'Bolt — New Mill', name: 'n', items: [], locked: true })`);
    t.eq(app.run('ti.textContent + su.textContent'), 'New MillBolt · 01/12/2026', 'the open job’s heading follows the correction');
    app.run(`globalThis.why = document.createElement('input'); why.id = 'cfx-reason'; why.focus = () => { globalThis._f = 1; }; why.scrollIntoView = () => { globalThis._s = 1; }; mine['cfx-reason'] = why; cloudFixReasonShow()`); t.eq(app.run('_f + _s'), 2, 'the reason box is brought into view, the cursor in it');
    t.includes(read('settings-actions.js'), "if (msg === CLOUD_FIX_WHY && typeof cloudFixReasonShow === 'function') cloudFixReasonShow();", '…when that is what is missing');
    const st = (x) => app.fn('certsStatus')(x).words; t.eq(st({ kind: 'job', made: '', changed: '' }), 'Not sent yet', 'a certificate not sent says so'); t.eq(st({ kind: 'job', made: 'x', changed: '' }), 'Sent', '…and one sent');
    const pl = read('places.js'); t.excludes(pl, "'Not tested yet'", 'only locked jobs count, and it says that'); t.includes(pl, "every(k => /^c[npe]$/.test(k)) ? (d.kind === 's' ? 'Site saved' : 'Client saved') : 'Contact saved'", 'Contact saved only for a contact');
    t.eq(app.fn('officeWhole')('Certificate BT-0001 <'), 'Certificate <span class="nw">BT-0001</span> &lt;', 'a number stays in one piece'); t.eq(app.fn('officeWhole')('Not locked'), 'Not locked', 'other words as they are');
  });

  await t.group('154c — certificate settings', () => {
    const app = freshApp(); app.run("state.reportSettings.certEnabled = true; state.reportSettings.certPrefix = 'A-'; state.reportSettings.certPadding = 4; state.reportSettings.certNextNumber = 3"); show(app, 'settingsReportContent');
    const type = (id, v) => { el(app, id).value = v; app.fn('certNextLive')(); return el(app, 'report-cert-looks').textContent; };
    t.eq(type('report-cert-prefix', 'BT-'), 'BT-0003', 'the prefix as it is typed'); t.eq(type('report-cert-next', '57'), 'BT-0057', '…the number'); t.eq(type('report-cert-padding', '2'), 'BT-57', '…the digits'); t.eq(type('report-cert-next', ''), 'BT-03', 'an empty box: what is saved');
    t.eq(app.run('state.reportSettings.certPrefix'), 'A-', 'only shown: nothing is changed by it'); t.eq((html(app).match(/data-input-action="report-cert-live"/g) || []).length, 3, 'all three boxes');
    el(app, 'report-declaration-text').value = 'Typed'; app.run("saveCurrentAsTemplate('Mine')"); t.eq(app.run('state.reportTemplates.find(x => x.name === "Mine").settings.declarationText'), 'Typed', 'a template takes what is on the screen'); t.includes(html(app), '>Typed</textarea>', '…which is still there');
    el(app, 'report-declaration-text').value = 'Again'; app.run("renameReportTemplate(state.reportTemplates.find(x => x.name === 'Mine').id, 'Ours')"); t.includes(html(app), '>Again</textarea>', 'renaming one loses nothing'); el(app, 'report-declaration-text').value = 'More'; app.run('deleteReportTemplate(state.reportTemplates[0].id)'); t.includes(html(app), '>More</textarea>', '…nor deleting one');
  });

  await t.group('154d — Today, Planned Jobs, People', () => {
    const app = freshApp(), now = Date.now();
    app.run(`todayTeam = () => true; _today = null; const x = _todayOf('o'); x.board = { day: reminderLocalDay(), people: [], jobs: [
      { u: 'a', id: '1', w: 'Eddie', s: 'A', n: 1, f: 0, ti: 1, tf: 0, at: ${now - 20 * 6e4}, lk: false, la: 0 }, { u: 'a', id: '2', w: 'Eddie', s: 'B', n: 1, f: 0, ti: 1, tf: 0, at: ${now - 6e4}, lk: false, la: 0 }, { u: 'b', id: '3', w: 'Tom', s: 'C', n: 1, f: 0, ti: 1, tf: 0, at: ${now - 50 * 6e4}, lk: false, la: 0 }] }`);
    const rows = JSON.parse(app.run("JSON.stringify(todayModel('o').rows.map(r => [r.id, r.kind, !!r.earlier]))")); t.eq(J(rows), J([['2', 'now', false], ['3', 'now', false], ['1', 'quiet', true]]), 'each person is testing in one place, the last heard from');
    t.includes(app.run("_todayRowHTML(todayModel('o').rows[2], 2, Date.now())"), '>Earlier today<', 'the other says Earlier today');
    app.run("globalThis.px = _assignOf('o'); px.people = [{ u: 'a', n: 'Eddie' }]; businessTeam = () => ({ people: [{ org: 'o', user: 'c', name: 'Una' }, { org: 'other', user: 'd', name: 'Sue' }], invites: [{ id: 'i1', org: 'o', name: 'Zed', email: 'z@x', role: 'engineer', st: 'joined' }] })");
    const nm = (u) => app.run(`_assignName(px, '${u}')`); t.eq(nm('a'), 'Eddie', 'an engineer'); t.eq(nm('c'), 'Una', 'somebody now in the Office keeps their name'); t.eq(nm('d'), 'Someone who has left', 'another business’s people don’t count');
    t.eq(app.fn('_peopleInvitesHTML')('o'), '', 'an invite taken up is off the list'); app.run("globalThis.bt = businessTeam(); bt.invites[0].st = 'waiting'; businessTeam = () => bt"); t.includes(app.fn('_peopleInvitesHTML')('o'), 'Zed', '…one waiting is on it'); t.includes(read('business.js'), "team.invites.filter(v => v.org === b.id && v.st !== 'joined')", 'the phone’s Business page the same');
    catches(app, 'openConfirmSheet'); app.run("businessRoleOfficeAsk('o', 'a', 'Eddie')"); t.includes(got(app)[0].message, 'goes back to To assign', 'making somebody Office says what it frees');
  });

  await t.group('154e — Retests', async () => {
    const srv = R.cloud('owner'), app = await R.opened(srv), area = () => R.area(app), org = app.run('retestsOrg()');
    const mark = (id, m) => app.run(`_retOf(retestsOrg()).data.marks[${J(id)}] = ${J(m)}; _retPaint()`);
    t.includes(area(), 'High Street', 'before'); const r = R.ROWS()[1]; mark(r.id, { k: 'notnow', due: r.due, on: '2099-01-01', by: 'x' });
    t.excludes(area(), 'Unit 2', 'Not now: off the list, as its words say'); t.includes(area(), 'Show not now, declined and lost (1)', '…and how many are hidden'); app.fn('retestsToggle')('all'); t.includes(area(), 'Unit 2', 'shown when asked'); app.fn('retestsToggle')('all');
    mark(r.id, { k: 'notnow', due: r.due, on: '2020-01-01', by: 'x' }); t.includes(area(), 'Unit 2', 'its date come: back by itself');
    app.run("_retOf(retestsOrg()).data.rows = _retOf(retestsOrg()).data.rows.filter(x => x.id === 's7'); _retPaint()"); t.includes(area(), 'Nothing is due yet. Next: Later Shop, in June 2027.', 'an empty page says what comes next'); t.includes(area(), 'Tick <strong>Repeat site</strong>', '…and how a site stays on it');
    app.run("_retUI().q = 'zz'; _retPaint()"); t.includes(area(), 'Nothing matches.', 'a search that finds nothing still says that'); t.excludes(area(), 'Nothing is due yet', '…only that'); app.run("_retUI().q = ''");
    app.run("state.sites = [{ id: 's7', name: 'Later Shop', clientId: '', regular: true, every: 6 }]; _retRowTake(retestsOrg(), 's7', true)"); t.eq(app.run("J_ = _retRow(retestsOrg(), 's7'), [J_.r, J_.e, J_.due].join()"), 'true,6,2026-12', 'a changed period is on the page at once');
    app.run("delete state.sites[0].regular; _retRowTake(retestsOrg(), 's7', true)"); t.eq(app.run("'r' in _retRow(retestsOrg(), 's7')"), false, '…and a tick taken off'); const src = read('retests.js'); t.includes(src, 'syncWhenIdle(() => syncPush({ pull: true }))', 'your own list is sent before the page is read again'); t.eq((src.match(/, site: r\.id }/g) || []).length, 2, 'both kinds of list');
  });

  await t.group('154f — New job, Quick Pick, Engineer & Tester', () => {
    const make = (no, pre) => { const a = freshApp(); a.run(`state.sessions = []; state.newForm = { name: '', site: 'Mill', engineer: 'E', prefix: ${J(pre || '')}, startNo: ${J(no)}, show: true, clientId: '', siteId: '' }; createSession()`); return a.run('state.sessions.length ? nextAssetNo(state.sessions[0]) : state.newFormError'); };
    t.eq(make('A9'), 'A9', 'A9 starts at A9'); t.eq(make('A009', 'BT'), 'BTA009', 'after the prefix, noughts kept'); t.eq(make('007'), '007', 'as before'); t.eq(make(''), '1', '…and empty'); t.includes(make('ABC'), 'needs a number at the end', 'letters alone: said, and not started'); t.includes(make('1234567890123'), 'too long', '…and one too long');
    const app = freshApp(); show(app, 'settingsItems'); el(app, 'settings-types').value = Array.from({ length: 12 }, (_, i) => 'T' + i).join('\n'); const was = app.run('J_ = JSON.stringify(activePreset().items)'); catches(app, 'openInfoSheet'); app.fn('saveItemTypesSettings')();
    t.includes(got(app)[0].message, 'Take 3 off', 'more than nine: said'); t.eq(app.run('JSON.stringify(activePreset().items)'), was, '…and nothing saved short'); t.eq(app.state().view, 'settingsItems', '…the page stays'); el(app, 'settings-types').value = 'A\nB'; app.fn('saveItemTypesSettings')(); t.eq(app.run('activePreset().items.join()'), 'A,B', 'nine or fewer save');
    show(app, 'settingsUser'); el(app, 'settings-engineer').value = ' Eddie '; app.fn('addInstrument')(); t.eq(app.state().engineer, 'Eddie', 'the name typed is kept when a tester is added'); show(app, 'settingsUser'); el(app, 'settings-engineer').value = ''; app.fn('engineerNameKeep')(); t.eq(app.state().engineer, 'Eddie', '…an emptied box isn’t a name');
    app.run('officeOnly = () => true'); const h = show(app, 'settingsUser'); t.excludes(h, 'Test instruments', 'somebody who only does office work has no testers'); t.includes(h, 'Your name', '…but a name'); t.eq(app.run("settingsTitleOf('catUser', 'Engineer & Tester')"), 'Your Name', '…and the page is called that'); app.run('officeOnly = () => false'); t.includes(show(app, 'settingsUser'), 'Test instruments', 'everyone else, as before');
    app.run("settingsPageVisible_ = settingsPageVisible; settingsPageVisible = (p) => p !== 'cloudSubscription'; cloudPagesUnlocked = () => true"); t.excludes(app.run("settingsCategoryBlurb(SETTINGS_CATEGORIES[0])"), 'subscription', 'no subscription promised to somebody without one');
    app.run("const L = [{ id: 'a', name: 'Firm', role: 'engineer', n: 3 }, { id: 'b', name: '', role: 'owner', n: 1 }]; businessList = () => L; businessColours = () => ({ a: 'blue', b: 'pink' }); businessIsAside = (b) => b.id === 'b'"); t.eq(app.fn('businessColoursHTML')(), '', 'a business out of sight has no colour to pick'); app.run('businessIsAside = () => false'); t.includes(app.fn('businessColoursHTML')(), 'Firm', '…two in use have');
  });

  await t.group('154g — Reset, Restore, Delete', async () => {
    const app = freshApp(); withSession(app, { site: 'Mill' }); withItem(app, {});
    const warn = () => app.fn('resetUnsent')().warn; t.includes(warn(), '1 job is only on this device', 'no account: it is nowhere else');
    app.run("cloudOwner = () => ({ id: 'u' }); syncOwnerPending = () => ({ jobs: 2 })"); t.includes(warn(), '2 jobs haven’t been sent to the cloud', 'signed out: what was never sent'); app.run('syncOwnerPending = () => ({ jobs: 0 })'); t.eq(warn(), '', '…nothing owed, nothing said');
    app.run("_resetSignedIn = () => true; syncJobsSafety = () => ({ total: 3, safe: 2 })"); t.includes(warn(), '1 job hasn’t fully reached', 'signed in'); t.includes(show(app, 'settingsReset'), 'id="reset-unsent"', 'and the page says it before anything is chosen');
    const put = async (d) => { const a = freshApp(); a.run(`globalThis._i = []; openInfoSheet = (o) => _i.push(o.title); openConfirmSheet = (o) => _i.push(o.message); FileReader = function () { this.readAsText = () => this.onload({ target: { result: ${J(J(d))} } }); }; syncActive = () => ${d.on ? 'true' : 'false'}; restoreBackupFromFile({})`); return a.run('_i.join()'); };
    t.eq(await put({ kind: 'pat-setup', sections: {} }), 'That’s a setup file', 'a setup file is called one'); t.eq(await put({ backupVersion: 6, sessions: [] }), 'This backup is from a newer PATGo', 'a newer PATGo’s is refused'); const ok = await put({ backupVersion: 5, sessions: [] }); t.includes(ok, 'REPLACE all current data', 'this one’s own isn’t'); t.excludes(ok, 'come back', '…signed out: no word of the cloud'); t.includes(await put({ backupVersion: 5, sessions: [], on: 1 }), 'recent ones made since this backup come back', 'signed in: newer jobs come back, and it says so');
    t.eq(app.run('buildBackup().backupVersion'), 5, 'backups are written as before');
    const ov = (j) => JSON.parse(app.run(`(() => { const o = cloudDeleteOverview(['x'], [${J(Object.assign({ id: 'x', title: 'M', date: '', items: 1, photos: 0 }, j))}]); return JSON.stringify([o.certJobs, o.needWord]); })()`));
    t.eq(J([ov({ locked: true }), ov({ locked: true, rep: 'x' }), ov({ locked: true, certNo: 'B1' }), ov({ locked: true, comb: 'C1' }), ov({})]), J([[0, true], [1, true], [1, true], [1, true], [0, false]]), 'a certificate only when there is one; DELETE still typed for any locked job');
    const look = (doc) => app.run(`cloudLookBinOverview({ id: 'x', row: {}, doc: ${J(Object.assign({ items: [], locked: true }, doc))} }).certJobs`); t.eq(J([look({}), look({ reportAt: 'x' }), look({ combined: { no: 'C' } })]), '[0,1,1]', 'the open job the same');
    app.run("openCloudDeleteSheet({ n: 1, items: 1, jobs: [{ title: 'M', date: '' }], certJobs: 1, certs: ['B1'] }, () => {})"); t.includes(app.doc.body.children.map(c => c.innerHTML).join(), 'This job has a certificate (B1)', 'worded for one job');
    t.includes(read('settings-actions.js'), 'state.cloudJobs.biz.ok = false; cloudJobsLoad(false); }', 'a job put back: the list is read at once');
  });

  await t.group('154h — the certificate', () => {
    const app = freshApp(); t.eq(J([[44, 44], [60, 44], [150, 44], [97, 44]].map(([w, h]) => app.fn('sigSquare')(w, h))), '[true,true,false,false]', 'only a squarish signature moves off the word');
    const rp = read('report.js'), a = rp.indexOf('const certPages = doc.internal.getNumberOfPages();'); t.ok(a > 0 && a < rp.indexOf('_appendRemedialPages(doc, session, _photo'), 'Classic’s line stops before the photo pages'); t.includes(read('combine.js'), 'c.own || sigSquare(p.width, p.height) ? 44 : 0', 'the combined one the same');
    t.includes(app.run("syncErrorMessage({ message: 'no answer' })"), 'no answer. They’re safe', 'a full stop where one belongs');
  });

  await t.group('154i — a narrowed window, words, styles, release V207', () => {
    const app = freshApp(); app.run("globalThis.lv = 'full'; officeLevel = () => lv; _officeState().level = 'full'"); show(app, 'settingsReport'); el(app, 'report-company-name').value = 'Half typed'; app.run("lv = ''; document.querySelectorAll_ = document.querySelectorAll.bind(document); document.querySelectorAll = (s) => s.startsWith('#app input') ? [document.getElementById('report-company-name')] : document.querySelectorAll_(s)");
    t.eq(app.fn('officeResized')(), true, 'the window changed: drawn again, a page of boxes too'); t.eq(el(app, 'report-company-name').value, 'Half typed', '…with what was typed put back'); t.includes(read('office.js'), "document.addEventListener('focusout', _officeLeftBox)", 'and as soon as the box is left');
    const every = ['render-core.js', 'render-help.js', 'render-settings.js', 'places.js', 'retests.js', 'tour.js'].map(read).join('\n').replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''); for (const w of ['PAT Cloud', 'Phone &amp; Display', 'in Settings → Clients.', 'five identical monitors']) t.excludes(every, w, 'gone: ' + w); t.eq(app.fn('clientsPath')(), 'Settings → Clients & Retests', 'where the page is, by its name');
    t.includes(read('words.js'), "confirmLabel: 'Share', danger: false", 'Share is blue');
    const css = read('styles.css'); t.includes(css, ':not(.modal-backdrop):not(.bulk-sheet):not(.fail-sheet) { max-width: 760px; }', 'a pop-up on Rules & Setup isn’t held to the column'); t.includes(css, 'body:has(.bulk-sheet, .fail-sheet) .toast { top:', 'a message clears a pop-up’s buttons'); t.includes(css, '.oj-table th.oj-date:first-child .oj-h { padding-left: 0; }', 'headings in line'); t.includes(css, "position: absolute; inset: -12px -6px; }", 'bigger places to tap');
    t.eq(app.run('APP_VERSION + WELCOME_VERSION'), 'V207V207', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v207';", 'cache key pat-v207');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>The rest of the big test’s fixes.</strong>', '…this one');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V207', 'V206', 'V205']), 'About: three versions'); t.includes(help, 'Not now hides a site until its date', 'V207’s line');
  });
};
