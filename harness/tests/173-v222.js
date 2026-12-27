/* 173-v222.js — V222 (R125): finishing a job, the one job card, the simpler Overview.
     173a  the card: the date and business keep their place; what it says; its icons.
     173b  the Finish check: what it says, and that finishing does what the lock always did.
     173c  "needs certificate" tapped: this job, or the site for good.
     173d  the Overview: only what the job has; the finished box; Job settings has the rest.
     173e  the Business tab: the business first, whose job, the names, the icons on somebody else's.
     173f  one notice at a time; the Filter sheet.
     173g  a failure caught by PATGo itself is kept for Report a problem.
     173h  release V222.
     173i  why an item failed is in red; a note on a pass isn't.
   ⚠ CANNOT PROVE: how it looks (Chrome did, at 320, 390 and 1440), or a real share sheet.
   (c) 2026 Peter Birchley. All rights reserved. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, withSession, withItem, tick } = require('../fixture');
const K = require('./103-v164.js').kit, C = require('./112-v171.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const html = (app) => app.doc.getElementById('app').innerHTML;
const sheets = (app) => app.run("document.body.children.map(c => c.innerHTML).join('')");
const click = (app, id) => app.doc.getElementById(id).dispatchEvent({ type: 'click' });

function job(over) {
  const app = freshApp();
  withSession(app, { site: 'Mill' });
  withItem(app, { assetNo: '1', itemType: 'Kettle', result: 'pass' });
  withItem(app, { assetNo: '2', itemType: 'Lamp', result: 'fail', notes: 'Cracked' });
  app.run(`Object.assign(activeSession(), ${J(over || {})}); state.reportSettings.enabled = true; state.view = 'overview'; render()`);
  return { app, id: app.run('activeSession().id'), s: () => app.run('activeSession()') };
}

module.exports = async function () {
  await t.group('173a — V222: the one job card', () => {
    const app = freshApp(), card = (o) => app.fn('jobCardHTML')(Object.assign({ open: 'x', title: 'T', client: 'C', date: '2026-12-26', counts: '', btns: [] }, o));
    const h = card({ title: '<i>Long</i>', client: '<b>Co</b>', biz: '<span class="biz-tag">Firm</span>', btns: ['<a>', '', '<b>', '<c>'] });
    t.includes(h, '&lt;i&gt;Long', 'a title is text'); t.includes(h, '&lt;b&gt;Co', '…and a client');
    t.ok(/<div class="jc-right"><span class="cloud-date">26\/12\/2026<\/span><span class="biz-tag">Firm<\/span><\/div>/.test(h), 'the date, then the business, in a column of their own');
    t.includes(h, 'jc-low jc-b3', 'room kept for the three icons there are'); t.excludes(card({}), 'jc-btns', 'none: no room kept');
    const st = (r, office, ask) => app.fn('jobStateHTML')(r, office, ask);
    t.includes(st({ locked: false }), '>Not finished<', 'an open job says so'); t.includes(st({ locked: true, certNo: '<9>' }), 'Finished, &lt;9&gt;', 'its number, as text');
    t.includes(st({ locked: true, redo: true, certNo: '9' }), 'certificate to make again', 'to make again comes before its number');
    t.ok(/<button[^>]*data-action="x" data-arg="k"/.test(st({ locked: true }, false, { action: 'x', arg: 'k' })), 'needs one: can be tapped');
    t.excludes(st({ locked: true }, true, { action: 'x', arg: 'k' }), '<button', 'an engineer whose office makes them isn’t asked'); t.excludes(st({ locked: true, noCert: 'said' }, false, { action: 'x', arg: 'k' }), '<button', 'nor where none is needed');
    t.includes(app.fn('jobWhoHTML')('Eddie <Marsh>', false), 'Eddie &lt;Marsh&gt;', 'a name is text'); t.includes(app.fn('jobWhoHTML')('Eddie Marsh', true), '<span>You</span>', 'yours says You');
    const j = job(); j.app.run("state.view = 'sessions'; state.activeId = null; render()");
    t.includes(html(j.app), 'data-action="produce-report"', 'who makes certificates: the first icon is the certificate'); j.app.run('state.reportSettings.enabled = false; render()'); t.includes(html(j.app), 'data-action="copy-session"', '…who doesn’t: Copy CSV, as it was');
  });

  await t.group('173b — V222: the Finish check', async () => {
    const { app, id, s } = job(), lines = () => app.fn('finishChecks')(s());
    t.eq(J(lines().map(c => [c.ok, c.head, c.sub])), J([[true, '2 items', '1 to 2, none repeated'], [true, '1 fail', 'Each has its reason'], [lines()[2].ok, 'Tester', lines()[2].sub]]), 'items, fails, tester');
    app.run("activeSession().items.push({ id: 'c', assetNo: '2 ', result: 'fail', notes: ' ' })");
    t.eq(J(lines().slice(0, 2).map(c => [c.ok, c.sub])), J([[false, '1 to 2, 2, 1 number used more than once'], [false, '1 has no reason yet']]), 'a number twice and a fail with no reason are pointed out'); t.eq(lines()[1].show, 'fails', '…with a way to them');
    app.run('activeSession().items.pop()');
    app.run(`finishOpen(${J(id)})`); let h = sheets(app);
    t.includes(h, 'You can still correct one, or reopen the job.', 'it never says a finished job can’t change'); t.includes(h, 'id="fin-need" checked', 'a certificate is wanted unless something says not'); t.notOk(s().locked, 'nothing done yet');
    app.doc.getElementById('fin-note').value = 'No access to the loft'; app.doc.getElementById('fin-need').checked = false; click(app, 'fin-go');
    t.eq(J([s().locked, !!s().lockedAt, s().notes, s().certNeed]), J([true, true, 'No access to the loft', 'no']), 'finished: locked with its time, the note and the answer kept');
    t.eq(app.run(`parseStoredSessions(localStorage.getItem(STORAGE_KEY)).find(x => x.id === ${J(id)}).locked`), true, '…and stored');
    app.run('unlockActiveSession()'); t.eq(J([s().locked, s().lockedAt]), J([false, undefined]), 'Reopen'); app.run(`finishOpen(${J(id)})`); t.excludes(sheets(app), 'id="fin-need" checked', 'asked again: as it was left');
    app.doc.getElementById('fin-note').value = 'Changed'; click(app, 'fin-no'); t.eq(J([!!s().locked, s().notes]), J([false, 'Changed']), 'Not yet: open still, what was typed kept');
    app.run("activeSession().certNo = 'BT-1'"); t.notOk(app.fn('finishAsksCert')(s()), 'one already numbered: not asked'); app.run("delete activeSession().certNo; businessCertHidden = () => true; activeSession().locked = true"); t.notOk(app.fn('finishAsksCert')(s()), 'finished, and the office’s to say: not asked');
    app.run('activeSession().locked = false; activeSession().items = []'); const n = app.doc.body.children.length; app.run(`finishOpen(${J(id)})`); t.eq(app.doc.body.children.length, n, 'nothing tested: nothing to finish');
  });

  await t.group('173c — V222: “needs certificate”, tapped', async () => {
    const { app, id, s } = job({ locked: true, lockedAt: '2026-12-20T10:00:00.000Z' });
    app.run("state.clients = [{ id: 'c1', name: splitSiteSnapshot(activeSession().site).client }]; state.sites = [{ id: 's1', name: 'Mill', clientId: 'c1' }]");
    app.run(`cardCertAsk(${J(id)})`); const h = sheets(app); t.ok(h.includes('data-ask="make"') && h.includes('data-ask="none"') && h.includes('data-ask="site"'), 'three answers'); t.includes(h, 'Finished 20/12/2026, needs a certificate', 'and when it was finished');
    app.run(`jobNeedSet(${J(id)}, false)`); t.eq(app.fn('certNeedFinder')()(s()).need, false, 'this job: none needed'); app.run(`jobNeedSet(${J(id)}, true)`); t.eq(app.fn('certNeedFinder')()(s()).need, true, '…and back');
    await app.run("siteCertOff(activeSession(), siteForSession(activeSession()))"); t.eq(app.run("siteById('s1').certNeed"), 'no', 'the site: kept on the site'); t.eq(app.fn('certNeedFinder')()(s()).need, false, '…so this job, and every other one there'); t.eq(s().certNeed, undefined, 'nothing kept on the job itself');
    app.run("activeSession().certNeed = 'yes'; siteById('s1').certNeed = ''"); await app.run("siteCertOff(activeSession(), siteForSession(activeSession()))"); t.eq(app.fn('certNeedFinder')()(s()).need, false, 'one that had said it does need one goes by the site too');
    app.run("businessCertHidden = () => true"); t.eq(app.fn('siteCertOffTarget')(s()), null, 'an engineer’s finished job: the office’s to say'); t.eq(app.run(`jobNeedSet(${J(id)}, true)`), false, '…nor for the job');
    app.run("businessCertHidden = () => false; siteForSession = () => ({ id: 'x', name: 'Y', shared: 'B' }); placesMayManage = () => false"); t.eq(app.fn('siteCertOffTarget')(s()), null, 'a shared site: only for who may change the list'); app.run('placesMayManage = () => true'); t.ok(app.fn('siteCertOffTarget')(s()), '…who can');
  });

  await t.group('173d — V222: the Overview, simple', () => {
    const { app, s } = job({ notes: 'Print me' }); let h = html(app);
    t.ok(h.includes('id="finish-btn"') && h.includes('id="ov-bar"') && h.includes('Back to testing'), 'the bar, and Finish job'); t.ok(!h.includes('note-box') && !h.includes('session-notes') && !h.includes('session-cert-no') && !h.includes('finished-box'), 'an ordinary job: nothing else');
    t.eq(J(['ov-bar', 'ov-name', 'finish-btn', 'ov-tiles', 'overview-search', 'select-mode-btn', 'overview-body'].map(x => h.indexOf(x)).every((v, i, a) => v > -1 && (!i || v > a[i - 1]))), 'true', 'in that order');
    t.includes(h, 'Cracked', 'why it failed is with the item');
    app.run("activeSession().given = { id: 'g', by: 'Una', n: '<b>Keys', s: 'x' }; render()"); t.includes(html(app), 'Given to you by Una', 'given out: who by'); t.includes(html(app), '&lt;b&gt;Keys', '…and the note, as text');
    app.run("state.showMissingOnly = true; render()"); t.includes(html(app), 'Only items with something missing', 'the rules’ filter says it is on, and comes off'); app.run("state.showMissingOnly = false; state.selectionMode = true; render()"); t.ok(!html(app).includes('finish-btn') && !html(app).includes('ov-tiles'), 'selecting: only the items'); app.run('state.selectionMode = false');
    app.run("activeSession().locked = true; activeSession().lockedAt = new Date().toISOString(); render()"); h = html(app);
    t.ok(h.includes('id="finished-box"') && h.includes('data-action="unlock-session">Reopen<') && !h.includes('id="finish-btn"'), 'finished: its box, with Reopen'); t.ok(/Today at \d\d:\d\d/.test(h), '…and when'); t.eq((h.match(/id="produce-report-btn"/g) || []).length, 1, 'one way to its certificate, not two'); t.includes(h, 'id="finish-need"', 'or it doesn’t need one');
    app.run("activeSession().certNeed = 'no'; render()"); h = html(app); t.ok(h.includes('No certificate needed</p>') && h.includes('Make one anyway') && !h.includes('id="finish-need"'), 'none needed: said, and one can still be made');
    app.run("activeSession().certNo = 'BT-<1>'; activeSession().reportAt = '2020-01-01T00:00:00.000Z'; render()"); t.includes(html(app), 'Make the certificate again', 'finished again since its certificate: make it again'); app.run("activeSession().reportAt = new Date(Date.now() + 60000).toISOString(); render()"); t.includes(html(app), 'Certificate BT-&lt;1&gt;', 'its number, as text'); t.includes(html(app), 'Open the certificate', '…and it opens');
    const bare = freshApp({ skip: ['combine.js', 'sign.js', 'rules.js', 'testers.js'], tolerateLoadErrors: true }); withSession(bare, { site: 'S' }); withItem(bare, { result: 'pass' }); bare.run("activeSession().locked = true; state.view = 'overview'; render()"); t.includes(html(bare), 'id="finished-box"', 'without the parts that may be missing: still drawn'); t.ok(bare.fn('finishChecks')(bare.run('activeSession()')).length > 1, '…and checked');
    app.run("activeSession().locked = false; startEditSession()"); h = html(app); t.ok(h.includes('id="session-notes"') && h.includes('Print me'), 'Job settings has the notes that print');
  });

  await t.group('173e — V222: the Business tab', async () => {
    const { app } = await C.ready(); app.run("_cloudScopeFirst = undefined"); 
    const src = read('settings-actions.js'); app.run(src.slice(src.indexOf('function _cloudScopeFirst() {'), src.indexOf('function _cloudScopeKept() {'))); app.run("localStorage.removeItem(OFFICE_KEY); state.cloudJobs.scope = ''");
    t.eq(app.fn('cloudScope')(), K.BIG, 'nothing picked on this device: the business, not a blank page'); app.run('cloudScopeSet("mine")'); app.run("state.cloudJobs.scope = ''"); t.eq(app.fn('cloudScope')(), 'mine', 'picked: kept');
    app.run(`state.cloudJobs.scope = ${J(K.BIG)}; state.reportSettings.enabled = true; render()`); await tick(6); const h = html(app);
    t.includes(h, 'cloud-people', 'a row of names'); t.includes(h, '<span>Eddie</span>', 'each card says whose job'); t.ok(/data-action="cloud-card" data-arg="cert\|/.test(h) && /data-arg="share\|/.test(h) && /data-arg="bin\|/.test(h), 'the three icons'); 
    app.run("_info = null; openInfoSheet = (o) => { _info = o; }; _opened = 0; const _clo = cloudLookOpen; cloudLookOpen = (k) => { _opened++; }"); const open = app.run("(Array.from(cloudJobsModel().byId.values()).find(r => !r.mine && !r.locked) || {}).key || ''");
    if (open) { app.fn('cloudCardGo')('cert', open); t.ok(/still working on this job/.test(app.run('_info && _info.message')) && !app.run('_opened'), 'somebody’s open job: its certificate waits, and says why'); app.fn('cloudCardGo')('share', open); t.eq(app.run('_opened'), 1, 'its CSV: read from the cloud first'); }
    app.run("_did = []; cloudLookDelete = () => _did.push('bin'); cloudLookCert = () => _did.push('cert'); cloudLookShare = () => _did.push('share'); _said = ''; showToast = (m) => { _said = m; }");
    const then = (what, bin, fix) => { app.run(`_did = []; cloudLookBinState = () => (${J(bin || {})}); cloudLookFixState = () => (${J(fix || {})}); _l = { then: ${J(what)}, doc: {} }; cloudLookThen(_l); cloudLookThen(_l)`); return app.run('_did.join()'); };
    t.eq([then('bin', { can: true }), then('bin', { can: false }), then('share'), then('cert', null, { can: true }), then('cert', null, { can: false, why: 'No' })].join('|'), 'bin||share|cert|', 'once each, and only by that job’s own rules'); t.eq(app.run('_said'), 'No', '…saying why not');
    let marked = 0; app.run('state.sessions = []'); app.sandbox.markSessionExported = () => { marked++; }; app.sandbox.downloadCSV = () => {}; await app.fn('shareOrDownloadCSV')({ id: 'z', site: 'S', date: '2026-12-26', items: [] }); t.eq(marked, 0, 'a job read from the cloud is never marked as sent from here');
    const j = job(); let m2 = 0; j.app.sandbox.downloadCSV = () => {}; const real = j.app.sandbox.markSessionExported; j.app.sandbox.markSessionExported = (x) => { m2++; real(x); }; await j.app.fn('shareOrDownloadCSV')(j.s()); t.eq(m2, 1, '…this device’s own is, as ever');
  });

  await t.group('173f — V222: one notice at a time; Filter', () => {
    const app = freshApp(), n = (l) => app.fn('noticesHTML')(l); app.state().noticesOpen = false;
    t.eq(n(['', ' ', '']), '', 'none'); t.eq(n(['', '<a>', '']), '<a>', 'one: just it'); let h = n(['<a>', '<b>', '', '<c>']); t.ok(h.includes('<a>') && !h.includes('<b>') && h.includes('2 more notices'), 'three: the first, and how many more'); t.includes(n(['<a>', '<b>']), '1 more notice ', 'one more: singular');
    app.state().noticesOpen = true; h = n(['<a>', '<b>', '<c>']); t.ok(h.includes('<c>') && h.includes('Show less'), 'opened: all of them');
    withSession(app, { site: 'A' }); withSession(app, { site: 'B' }); app.run("state.view = 'sessions'; state.activeId = null; render()"); t.excludes(html(app), 'id="sort-select"', 'Sort and the filters are out of the way'); app.run("ACTIONS['jobs-filter']()"); h = app.fn('renderSessionsListAreaHTML')(); t.ok(['sort-select', 'status-filter', 'lock-filter'].every(x => h.includes(`id="${x}"`)) && h.includes('Show 2 jobs'), 'in the sheet, with how many they leave'); app.run("ACTIONS['jobs-filter-close']()"); t.excludes(app.fn('renderSessionsListAreaHTML')(), 'jobs-filter-sheet', 'closed');
  });

  await t.group('173g — V222 (5A): failures PATGo catches itself', () => {
    const app = freshApp(); app.run("_bugErrors.length = 0; ACTIONS['x-boom'] = () => { throw new Error('boom'); }"); const el = app.doc.createElement('button'); el.dataset.action = 'x-boom';
    app.fn('handleDelegatedClick')({ type: 'click', target: el, preventDefault() {}, stopPropagation() {} });
    t.eq(app.run('_bugErrors.length'), 1, 'a tap that failed is kept'); t.ok(/^tap$/.test(app.run('_bugErrors[0].kind')) && app.run('_bugErrors[0].message') === 'x-boom: boom', '…with which button and what went wrong');
    t.eq(app.fn('bugErrorWhere')({ stack: 'Error: x\n at f (https://a.b/session.js?v=1:123:9)' }), 'session.js:123', 'and where'); t.eq(app.fn('bugErrorWhere')(null), '', 'no stack: nothing');
    t.includes(read('boot.js'), "recordBugError('start'", 'a start that failed too');
  });

  await t.group('173h — release V222', () => {
    const app = freshApp(); t.eq(J([app.run('APP_VERSION'), app.run('WELCOME_VERSION')]), J(['V222', 'V222']), 'the version, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v222';", 'cache key pat-v222'); t.includes(read('sw.js'), "'./finish.js'", 'finish.js is kept offline');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), w = core.slice(i, core.indexOf('</ul>', i));
    t.eq((w.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(w, '<li><strong>Finish a job in one tap.</strong>', '…this one'); t.includes(w, 'says whether it&rsquo;s done.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V222', 'V221', 'V220']), 'About: three versions'); t.includes(help, 'Finish job on a job&rsquo;s Overview', 'V222’s line'); t.includes(help, 'everybody now has the menu down the side', 'V221’s'); t.includes(help, 'Animations made from the PATGo plug', 'V220’s');
  });
  await t.group('173i — why an item failed, in red', () => {
    const { app } = job(); app.run("state.sessions[0].items[0].notes = 'Under desk'; state.sessions[0].items[1].location = 'Hall'; render()"); let h = html(app);
    t.includes(h, 'Hall<span class="td-why">. </span><span class="td-why why-fail">Cracked</span>', 'beside the place, in its own red'); t.excludes(h, 'Under desk', 'a note on a pass isn’t in the list on a phone');
    app.run("entryBigDevice = () => true; render()"); h = html(app);
    t.includes(h, 'ov-note why-fail">Cracked</td>', 'the Notes column: a fail is red'); t.includes(h, 'ov-note">Under desk</td>', '…a pass stays grey');
    app.doc.getElementById('app').innerHTML = '<div id="cloud-look-body"></div>'; app.run(`_k = { row: { key: 'k', title: 'T', client: '' }, doc: { items: ${J([{ id: 'a', assetNo: '1', itemType: 'K', result: 'pass', notes: 'Under desk' }, { id: 'b', assetNo: '2', itemType: 'L', result: 'fail', notes: 'Cracked' }])} } }; state.cloudLook = _k; renderCloudLookBody(_k)`);
    h = app.doc.getElementById('cloud-look-body').innerHTML; t.includes(h, 'cloud-look-notes why-fail">Cracked', 'the job from the cloud: the same'); t.includes(h, 'cloud-look-notes">Under desk', '…and a pass');
    t.includes(read('styles.css'), '#app .td .why-fail, body.bf-over #app td.ov-note.why-fail, .cloud-look-item .cloud-look-notes.why-fail { color: var(--fail-word); }', 'the Fail word’s own red, light and dark');
  });
};
