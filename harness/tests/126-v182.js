/* Standing test — V182: certificates signed by the engineer who tested (R91: 1A 2B 3A 4A 5B 6A 7B)
   (c) 2026 Peter Birchley. All rights reserved.

   NOT shipped. Excluded from index.html and from sw.js ASSETS.

     126a  WHO (1A): a team whose switch is on; never a business of one, the example job, a
           tutorial, somebody else's record. Its own Owner goes by the setting in front of them.
     126b  THE COPY AT LOCK, every way a person locks: in the job, stored, taken afresh or off by
           each lock; never on a departure, at start, or on a copy of the job (6A).
     126c  ASKED FOR AT LOCK (4A): add it, lock without, cancel; after the rules' question; nothing
           typed lost; never when there is one or nobody asks.
     126d  WHAT PRINTS (2B 5B 6A), through the real buildReportDoc; off, byte for byte V181.
     126e  SETTINGS (3A): Engineer & Tester; draw, upload, remove; a name being typed kept; a full
           phone; the switch — whose, what it saves, templates and setup files never touch it.
     126f  IT FOLLOWS THE ACCOUNT: its own row; both changed → asked, never copied; backup; reset.
     126g  THE INK: a drawing, a photo on paper, nothing there, a dark picture.
     126h  HEARD with the businesses; no V182 SQL; junk; the look from the cloud.
     126i  the SQL in step; W1–W4; isolation 45a.
     126j  release: V182; cache pat-v182; What's new one line; About V182 / V181 / V180;
           sign.js wired in, and PATGo without it.

   ⚠ NOT proved here: a real canvas (signFromSource) — run in headless Chrome for this release. */

'use strict';

const fs   = require('fs');
const path = require('path');
const t    = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const K = require('./103-v164.js').kit;
const { O, BIG, TWO, ONE, until, json } = K;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const MINE = 'data:image/png;base64,TUlORQ==', NEW = 'data:image/png;base64,TkVX', FIRM = 'data:image/png;base64,RklSTQ==';
const LIST = (role, x) => [Object.assign({ id: BIG, name: 'Big Co', role: role || 'engineer', def: true, n: 3, p: 'active', te: null, la: null }, x),
  { id: TWO, name: 'Other Co', role: 'engineer', def: false, n: 5, p: 'active', te: null, la: null },
  { id: ONE, name: 'One Ltd', role: 'owner', def: false, n: 1, p: 'active', te: null, la: null }];
function put(app, list, orgs, u) {
  app.run(`localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: Date.now(), list }))});
    localStorage.setItem('pat:signing', ${J(J({ u: u || O.id, orgs }))});`);
}
async function phone(list, orgs, mine, srv) {
  const app = K.phone(srv || K.cloud(), list);
  await until(() => app.run("(state.cloud && state.cloud.status) || ''") === 'signed-in');
  app.run(`planNote({ plan: 'active', trial_ends_at: null, lapsed_at: null }); cloudPagesUnlocked = () => true; state.engineer = 'Olive';
    state.reportSettings = Object.assign({}, state.reportSettings, { enabled: true, signature: ${J(FIRM)} }); state.mySignature = ${J(mine || '')}; state.sessions = [];`);
  put(app, list, orgs);
  app.stop();
  return app;
}
let n = 0;
function add(app, biz, x) {
  const id = 'sj' + (++n);
  app.run(`state.sessions.unshift(Object.assign({ id: '${id}', name: 'J', site: 'Site', clientId: '', siteId: '', engineer: 'Olive', prefix: '', date: '2026-12-19', startNumber: 1, locked: false, businessId: ${J(biz)},
    instrumentId: 't1', instrumentSnapshot: { make: 'Seaward' }, items: [{ id: '${id}-1', assetNo: '1', itemType: 'Kettle', location: 'Bay', result: 'pass', notes: '' }] }, ${J(x || {})}))`);
  return id;
}
const job = (app, id) => app.state().sessions.find(s => s.id === id);
const img = (app, id) => { const s = job(app, id).sig; return s ? s.img : undefined; };
const html = (app) => { app.run('render()'); app.stop(); return app.doc.getElementById('app').innerHTML; };
const page = (app, v) => { app.run(`setView('${v}')`); app.stop(); return html(app); };
const sheets = (app) => app.doc.querySelectorAll('.bulk-sheet').length;
const sheetText = (app) => { const s = app.doc.querySelectorAll('.bulk-sheet'); return s.length ? s[s.length - 1].innerHTML : ''; };
const press = (app, id) => { const b = app.doc.getElementById(id); if (b.click) b.click(); else b.dispatchEvent({ type: 'click' }); app.stop(); };
const viaSettings = (app, id, x) => { app.run(`state.activeId = '${id}'; startEditSession(); state.editForm.locked = true; Object.assign(state.editForm, ${J(x || {})}); saveSessionEdits()`); app.stop(); };
const viaList = (app, id) => { app.run(`state.exportWarnSessionId = '${id}'; lockFromReopenWarning()`); app.stop(); };
const viaFinish = (app, id) => { app.run(`lockJobFinishAsk('${id}')`); app.stop(); };
const drawn = (app, what) => { app.sandbox.signFromSource = () => what; app.run("signPadSave({ width: 10, height: 10 })"); app.stop(); };

module.exports = async function run() {

  /* ------------------------------------------------------------------ 126a */
  await t.group('126a — who: a team whose switch is on, and nobody else (1A)', async () => {
    const app = await phone(LIST(), [BIG, ONE], MINE);
    const on = (b) => app.run(`signOn(${J(b)})`), onJob = (x) => app.run(`signOnJob(${J(Object.assign({ id: 'x', items: [] }, x))})`);
    t.eq(J([on(BIG), on(TWO), on(ONE), on('')]), J([true, false, false, false]), 'the firm; not one that hasn’t; never a business of one');
    t.eq(onJob({}), true, 'a job naming no business is the main one’s');
    t.eq(onJob({ businessId: TWO }), false, 'another firm’s job: its own switch');
    t.eq(onJob({ businessId: BIG, [app.run('DEMO_SESSION_FLAG')]: true }), false, 'the example job: never');
    app.run('_tut = {}');
    t.eq(J([onJob({ businessId: BIG }), app.run('signSettingsHTML()')]), J([false, '']), 'a tutorial: never');
    app.run('_tut = null');
    put(app, LIST(), [BIG], 'someone-else');
    t.eq(on(BIG), false, 'somebody else’s record on the phone');
    put(app, LIST('team_leader'), [BIG]);
    t.eq(on(BIG), true, 'a Team leader tests too');
    for (const role of ['owner', 'office']) {
      put(app, LIST(role), [BIG]);
      t.eq(on(BIG), false, `its ${role}: the setting on this phone is off, whatever was last heard`);
      app.run("state.reportSettings.signBy = 'engineer'"); put(app, LIST(role), []);
      t.eq(on(BIG), true, '…on, though the cloud hasn’t said so yet');
      app.run('delete state.reportSettings.signBy');
    }
  });

  /* ------------------------------------------------------------------ 126b */
  await t.group('126b — the copy at lock: every way a person locks; taken afresh, or off, by each; never any other way (3A 6A)', async () => {
    const app = await phone(LIST(), [BIG], MINE);
    for (const [way, how] of [['Job settings', viaSettings], ['the Jobs list', viaList]]) {
      const id = add(app, BIG);
      how(app, id);
      t.eq(J([job(app, id).locked, img(app, id), job(app, id).sig && job(app, id).sig.at]), J([true, MINE, job(app, id).lockedAt]), `${way}: signed, dated with the lock`);
      t.eq(app.run(`parseStoredSessions(localStorage.getItem(STORAGE_KEY)).find(x => x.id === '${id}').sig.img`), MINE, '…and stored');
    }
    const id = add(app, BIG);
    viaFinish(app, id);
    t.includes(sheetText(app), 'Finish and lock this job?', 'Finish & lock: its own question, as before');
    app.run(`lockJobFinish('${id}')`); app.stop();
    t.eq(img(app, id), MINE, '…signed');
    const sig = app.fn('_sessionSig'), was = sig(job(app, id));
    app.run(`state.mySignature = ${J(NEW)}`);
    t.eq(img(app, id), MINE, 'a new signature since: the locked job keeps its own');
    app.run(`state.activeId = '${id}'; unlockActiveSession()`); app.stop();
    viaList(app, id);
    t.eq(img(app, id), NEW, 'unlocked and locked again: today’s');
    job(app, id).sig.at = '2026-01-01T00:00:00.000Z'; const one = sig(job(app, id));
    job(app, id).sig.at = '2026-01-02T00:00:00.000Z';
    t.ok(one !== sig(job(app, id)) && was !== one, 'a new copy reaches the disk (its time is in the job’s signature)');
    job(app, id).locked = false; put(app, LIST(), []);
    viaList(app, id);
    t.eq(J(job(app, id).sig), undefined, 'switched off since: the next lock takes it off');
    const other = add(app, TWO);
    viaList(app, other);
    t.eq(J([job(app, other).locked, job(app, other).sig]), J([true, undefined]), 'a firm that doesn’t ask: locked, nothing in it');
    // Never any other way.
    put(app, LIST(), [BIG]);
    const old = add(app, BIG, { locked: true, lockedAt: '2026-12-01T10:00:00.000Z' });
    app.run('testerFreezeLocked()');
    t.eq(J(job(app, old).sig), undefined, 'a job already locked is never signed for anyone (6A)');
    const dep = read('business.js'), at = dep.indexOf('function _bizDepSettle(');
    t.excludes(dep.slice(at, dep.indexOf('\n}', at)), 'signFreeze', 'nor one locked by leaving a business');
    const dup = read('session.js'), d = dup.indexOf("locked: false,              // 13A");
    t.excludes(dup.slice(d - 1500, d + 1500), 'sig:', 'nor a duplicate: it starts unsigned');
    t.includes(read('sync.js'), 'certMade: 1, sig: 1 }', 'two phones: Locked says it, not a line of picture');
  });

  /* ------------------------------------------------------------------ 126c */
  await t.group('126c — asked for at lock: add it, lock without, or cancel; after the rules’ question (4A)', async () => {
    const app = await phone(LIST(), [BIG], '');
    let id = add(app, BIG);
    viaSettings(app, id, { engineer: 'Changed' });
    t.ok(sheetText(app).includes('Add your signature?') && sheetText(app).includes('Big Co’s own signature is used'), 'asked, and what happens without');
    t.eq(J([job(app, id).locked, job(app, id).lockedAt, job(app, id).engineer]), J([false, undefined, 'Changed']), 'not locked yet; the rest of the page saved');
    press(app, 'choice-sheet-no');
    t.eq(job(app, id).locked, false, 'Cancel: not locked');
    viaSettings(app, id); press(app, 'choice-sheet-1');
    t.eq(J([job(app, id).locked, job(app, id).sig, !!job(app, id).tester]), J([true, undefined, true]), 'Lock without it: locked, unsigned');
    id = add(app, BIG);
    viaFinish(app, id);
    t.ok(sheetText(app).includes('Add your signature?') && !sheetText(app).includes('Finish and lock this job?'), 'Finish & lock: this question in place of its own');
    press(app, 'choice-sheet-0');
    t.ok(html(app).includes('id="sig-pad-canvas"') && !job(app, id).locked, 'Add my signature: the pad, not locked yet');
    t.eq(app.run('_syncSafeToRepaint()'), false, '…and a sync never repaints under it');
    drawn(app, '');
    t.eq(J([app.state().signaturePadOpen, !!job(app, id).locked]), J([true, false]), 'nothing drawn: still there');
    drawn(app, MINE);
    t.eq(J([app.state().signaturePadOpen, job(app, id).locked, img(app, id), app.storage.getItem('pat:mySignature')]), J([false, true, MINE, MINE]), 'drawn: kept, and the job locked with it');
    t.ok(app.toasts.includes('Job locked — the office makes its certificate'), '…said as ever');
    const k = sheets(app);
    id = add(app, BIG); viaList(app, id);
    t.eq(J([job(app, id).locked, sheets(app)]), J([true, k]), 'never asked again');
    app.run("state.mySignature = ''");
    id = add(app, BIG); viaList(app, id);
    t.includes(sheetText(app), 'Add your signature?', 'the Jobs list’s Lock job asks');
    press(app, 'choice-sheet-0');
    app.run('closeSignaturePad()'); app.stop();
    t.eq(J([!!job(app, id).locked, app.state().signaturePadOpen, app.state().signaturePadFor]), J([false, false, '']), 'the pad closed: not locked');
    t.ok(app.toasts.includes('The job isn’t locked yet'), '…and said');
    app.run('signPadOpen()'); drawn(app, NEW);
    t.eq(!!job(app, id).locked, false, 'drawing one later doesn’t lock the job that was waiting');
    app.run("state.mySignature = ''");
    const m = sheets(app); id = add(app, TWO); viaSettings(app, id);
    t.eq(J([job(app, id).locked, sheets(app)]), J([true, m]), 'a firm that doesn’t ask: never');
    // The rules first, then this.
    app.run(`localStorage.setItem('pat:rules', ${J(J({ u: O.id, stamp: 's', rows: [{ o: BIG, r: 1, b: 'T', a: '2026-12-14T09:00:00+00:00', d: { readings: false, need: [], blank: false, earth: '0.15', photo: false, reason: true, place: false, simple: false, hide: [] } }] }))})`);
    id = add(app, BIG, { items: [{ id: 'f1', assetNo: '1', itemType: 'Kettle', location: 'A', notes: '', result: 'fail', miss: 'f' }] });
    viaFinish(app, id);
    t.includes(sheetText(app), 'Something’s missing', 'the rules’ question first');
    press(app, 'choice-sheet-1');
    t.ok(sheetText(app).includes('Add your signature?') && !job(app, id).locked, '…Lock anyway: then the signature');
    press(app, 'choice-sheet-1');
    t.eq(job(app, id).locked, true, '…then locked');
    app.run(`state.mySignature = ${J(MINE)}`);
    id = add(app, BIG, { items: [{ id: 'f2', assetNo: '1', itemType: 'Kettle', location: 'A', notes: '', result: 'fail', miss: 'f' }] });
    viaList(app, id); press(app, 'choice-sheet-1');
    t.eq(J([job(app, id).locked, img(app, id)]), J([true, MINE]), 'with a signature: the rules’ question alone, then locked and signed');
  });

  /* ------------------------------------------------------------------ 126d */
  await t.group('126d — what prints: the engineer’s, else the business’s; off, exactly as before (2B 5B 6A)', async () => {
    const app = await phone(LIST(), [BIG], MINE);
    const which = (x, rs) => app.run(`signatureForCert(${x === null ? 'null' : J(Object.assign({ id: 'q', items: [], businessId: BIG }, x))}, ${J(Object.assign({ signature: FIRM, signBy: 'engineer' }, rs))})`);
    const S = { img: NEW, at: 'x' };
    t.eq(which({ locked: true, sig: S }), NEW, 'locked and signed: the job’s own copy, not this phone’s');
    t.eq(which({ locked: true, sig: S, engineer: 'Somebody Else' }), NEW, '…whatever name the job carries (5B)');
    t.eq(which({ locked: true }), FIRM, 'locked, not signed: the business’s, never this phone’s (2B 6A)');
    t.eq(which({ locked: true }, { signature: '' }), '', '…and the blank line when it has none');
    t.eq(which({ locked: true, sig: S }, { signBy: undefined }), FIRM, 'switched off: the business’s');
    t.eq(which({ locked: true, sig: { img: 'javascript:x' } }), FIRM, 'not a picture: never printed');
    t.eq(which({ locked: false, sig: S }), MINE, 'opened up again: not the old copy — mine as it is now, on my own job');
    t.eq(which({ locked: false, businessId: TWO }), FIRM, '…a firm that doesn’t ask: no');
    t.eq(which(null), FIRM, 'no job');
    // The real certificate.
    const made = (s, rs) => {
      app.run(`state.reportSettings = normaliseReportSettings(Object.assign({}, state.reportSettings, { declaration: true, signature: ${J(FIRM)}, signaturePosition: 'left', signBy: 'engineer' }, ${J(rs || {})}))`);
      const put1 = [];
      app.sandbox.window = app.sandbox.window || app.sandbox;
      const doc = new Proxy({}, { get: (o, k) => {
        if (k === 'internal') return { pageSize: { getWidth: () => 595, getHeight: () => 842 }, getNumberOfPages: () => 1 };
        if (k === 'lastAutoTable') return { finalY: 200 };
        if (k === 'getImageProperties') return () => ({ width: 300, height: 88 });
        if (k === 'addImage') return (...a) => { put1.push(a); };
        if (k === 'splitTextToSize') return (x) => [String(x)];
        if (k === 'getTextWidth') return () => 40;
        return () => doc;
      }, set: () => true });
      app.sandbox.jspdf = { jsPDF: function () { return doc; } }; app.sandbox.window.jspdf = app.sandbox.jspdf;
      app.run(`buildReportDoc(${J(Object.assign({ id: 'q', name: 'J', site: 'S', date: '2026-12-19', engineer: 'E', items: [], businessId: BIG, locked: true }, s))}, { items: [] })`);
      return put1.filter(a => [NEW, FIRM, MINE].includes(a[0]));
    };
    const own = made({ sig: S }), firm = made({}), right = made({ sig: S }, { signaturePosition: 'right' }), off = made({ sig: S }, { signBy: '' });
    t.eq(J([own.length, own[0] && own[0][0], firm[0] && firm[0][0], off[0] && off[0][0]]), J([1, NEW, FIRM, FIRM]), 'buildReportDoc prints it, once');
    t.eq(own[0][2] - firm[0][2], 44, 'trimmed to its ink, so it starts after “Signed:”');
    t.eq(J(off[0]), J(firm[0]), 'the business’s: placed exactly as it always was');
    t.eq(right[0][2] + right[0][4], 595 - firm[0][2], 'on the right: to the margin');
    t.eq(Math.round(own[0][3] - right[0][3]), 11, '…above the date, not through it');
  });

  /* ------------------------------------------------------------------ 126e */
  await t.group('126e — Settings: your own, on Engineer & Tester; the switch, on Company & Branding (1A 3A)', async () => {
    const app = await phone(LIST(), [BIG], '');
    let h = page(app, 'settingsUser');
    t.ok(h.includes('id="my-signature"') && h.includes('Certificates for Big Co are signed by the engineer who tested.') && h.includes('data-action="sign-draw"'), 'an engineer of a firm that asks: the section');
    t.excludes(h, 'id="my-sign-remove"', '…nothing to remove yet');
    put(app, LIST(), []);
    t.excludes(page(app, 'settingsUser'), 'id="my-signature"', 'nobody asks, none kept: the page as it was');
    put(app, LIST('office'), [BIG]); app.run("state.reportSettings.signBy = 'engineer'");
    t.excludes(page(app, 'settingsUser'), 'id="my-signature"', 'the Office doesn’t test: not asked for one');
    app.run('delete state.reportSettings.signBy'); put(app, LIST(), [BIG]);
    page(app, 'settingsUser');
    // Drawing: a name being typed survives, and is still unsaved.
    const box = () => app.doc.getElementById('settings-engineer');
    if (box()) box().value = 'Half typed';
    app.run("ACTIONS['sign-draw']()"); app.stop();
    t.eq(J([app.state().signaturePadOpen, box().value, app.state().engineer]), J([true, 'Half typed', 'Olive']), 'Draw: the pad; the name being typed is still there, not saved');
    app.sandbox.signFromSource = () => MINE;
    app.run("document.getElementById('sig-pad-canvas') || 0; signPadSave({ width: 1, height: 1 })"); app.stop();
    t.eq(J([app.state().mySignature, app.state().signaturePadOpen, box().value]), J([MINE, false, 'Half typed']), 'saved at once; the name still there');
    t.eq(app.state().reportSettings.signature, FIRM, '⚠ the business’s own signature untouched');
    h = html(app);
    t.ok(h.includes(`src="${MINE}"`) && h.includes('Draw again') && h.includes('id="my-sign-remove"'), 'it shows');
    put(app, LIST(), []);
    t.includes(html(app), 'id="my-signature"', 'nobody asks any more: still there to change or remove');
    put(app, LIST(), [BIG]);
    app.run('signRemove()');
    t.includes(sheetText(app), 'Jobs already locked keep the one they have.', 'Remove: asked');
    press(app, 'confirm-sheet-yes');
    t.eq(J([app.state().mySignature, app.storage.getItem('pat:mySignature')]), J(['', '']), '…gone, here and on disk');
    app.run("signUpload({ type: 'image/gif' })");
    t.includes(html(app), 'Please choose a PNG or JPEG picture.', 'not a picture: said on the page');
    const set = app.sandbox.localStorage.setItem;
    app.run("globalThis.__s = localStorage.setItem; localStorage.setItem = function (k, v) { if (k === 'pat:mySignature') throw new Error('full'); return __s.call(localStorage, k, v); }");
    app.run('signPadOpen()'); drawn(app, MINE);
    t.eq(J([app.state().mySignature, app.state().signaturePadOpen]), J(['', true]), 'a full phone: not claimed as saved, the drawing still there');
    t.ok(app.toasts.some(x => x.includes('This phone is full')), '…and said');
    app.run('localStorage.setItem = __s; closeSignaturePad()'); void set;
    // The business's pad is still the business's.
    put(app, LIST('owner'), []); page(app, 'settingsReport');
    app.run('openSignaturePad()'); app.stop();
    t.eq(app.state().signaturePadFor, '', 'Company & Branding’s Draw is for the business’s');
    app.run('closeSignaturePad()'); app.stop();

    // The switch.
    h = html(app);
    t.ok(h.includes('id="sign-by"') && !/id="sign-by"[^>]*checked/.test(h), 'the Owner: a switch, off to start');
    app.run("localStorage.removeItem('pat:certBiz'); CHANGE_ACTIONS['sign-by'](true)"); app.stop();
    t.eq(app.state().reportSettings.signBy, 'engineer', 'on');
    t.ok(/id="sign-by"[^>]*checked/.test(html(app)), '…shown on');
    t.eq(J([JSON.parse(app.storage.getItem('pat:reportSettings') || app.run('localStorage.getItem(REPORT_SETTINGS_KEY)')).signBy, app.run('businessCertLoad().owe'), app.run('_bizCertSettings().signBy')]), J(['engineer', true, 'engineer']), 'stored, owed to the business, and in what it is sent');
    // A template or a setup file never touches it.
    app.run("state.reportTemplates = []; saveCurrentAsTemplate('T')");
    t.eq(app.state().reportTemplates[0].settings.signBy, undefined, 'a template doesn’t carry it');
    app.run('applyReportTemplate(state.reportTemplates[0].id)'); press(app, 'confirm-sheet-yes');
    t.eq(app.state().reportSettings.signBy, 'engineer', '…and applying one leaves it on');
    t.includes(read('setup.js'), 'state.reportSettings = keepSignBy(normaliseReportSettings(s.report.reportSettings), state.reportSettings);', 'a setup file the same');
    t.eq(app.run("keepSignBy({ signBy: 'engineer' }, {}).signBy"), undefined, '…nor switches it on');
    app.run("CHANGE_ACTIONS['sign-by'](false)"); app.stop();
    t.eq(app.run("'signBy' in normaliseReportSettings(state.reportSettings)"), false, 'off: not in the settings at all, so nobody’s look changed');
    t.eq(app.run("'signBy' in normaliseReportSettings({ signBy: 'x' })"), false, 'junk: off');
    for (const [l, why] of [[LIST('engineer'), 'an Engineer'], [LIST('team_leader'), 'a Team leader'], [LIST('owner', { n: 1 }), 'a business of one']]) {
      put(app, l, [BIG]);
      app.run('signSetBy(true)'); app.stop();
      t.eq(J([page(app, 'settingsReport').includes('id="sign-by"'), app.state().reportSettings.signBy]), J([false, undefined]), `${why}: no switch, and no way to set it`);
    }
    put(app, LIST('office'), []);
    t.includes(page(app, 'settingsReport'), 'id="sign-by"', 'the Office may');
  });

  /* ------------------------------------------------------------------ 126f */
  await t.group('126f — it follows the account, like the engineer name; never in a setup file (3A)', async () => {
    const app = await phone(LIST(), [BIG], MINE);
    const ID = app.run('SYNC_SIGN_ID');
    t.ok(app.run('SYNC_GENERAL_IDS.includes(SYNC_SIGN_ID) && SYNC_SETTINGS_IDS.includes(SYNC_SIGN_ID)'), 'a settings row of its own');
    t.eq(app.run(`JSON.stringify(_syncGeneralRecord(SYNC_SIGN_ID))`), J({ id: ID, signature: MINE }), 'under the name the database already checks');
    t.eq(app.run(`_syncGeneralNothingMade(SYNC_SIGN_ID, { signature: '' })`), true, 'none: nothing to send');
    t.eq(app.run(`_syncGeneralNothingMade(SYNC_SIGN_ID, { signature: ${J(MINE)} })`), false, 'one: sent');
    t.eq(app.run(`JSON.stringify(['x', 7, 'javascript:a'].map(s => _syncGeneralValid(SYNC_SIGN_ID, { signature: s })).concat(_syncGeneralValid(SYNC_SIGN_ID, { signature: '' }), _syncGeneralValid(SYNC_SIGN_ID, { signature: ${J(NEW)} })))`), J([false, false, false, true, true]), 'only a picture, or none, is taken');
    app.run(`_syncApplyGeneral(SYNC_SIGN_ID, { id: SYNC_SIGN_ID, signature: ${J(NEW)} })`);
    t.eq(app.state().mySignature, NEW, 'from the other phone');
    const diffs = app.run(`JSON.stringify(_syncGeneralDiffs(SYNC_SIGN_ID, { signature: ${J(MINE)} }, { signature: ${J(NEW)} }))`);
    t.eq(diffs, J([{ label: 'Your signature', here: 'A signature', cloud: 'A different one' }]), 'both changed: said, never the picture');
    t.eq(app.run('syncGeneralName(SYNC_SIGN_ID)'), 'Your signature', 'its name on the Sync page');
    app.run(`state.mySignature = ${J(MINE)}; saveSettings(); state.mySignature = ''; load()`);
    t.eq(app.state().mySignature, MINE, 'back after a restart');
    app.run("localStorage.setItem('pat:mySignature', 'javascript:x'); load()");
    t.eq(app.state().mySignature, '', 'junk on disk: none');
    const bk = read('backup.js');
    t.includes(bk, "mySignature: state.mySignature || ''", 'in a backup');
    t.includes(bk, "if (typeof data.mySignature === 'string') state.mySignature = safePicture(data.mySignature);", '…a picture or nothing; an older backup leaves it alone');
    t.excludes(read('setup.js'), 'mySignature', '⚠ never in a setup file, which is given to other engineers');
    t.eq(app.run("RESET_HANDOVER_KEEP.indexOf('MY_SIGNATURE_KEY')"), -1, 'another account on this phone: not kept');
    t.eq(app.run("JSON.stringify(RESET_KEY_PLAN.filter(r => /SIGN/.test(r[0])).map(r => r[2]))"), J(['work', 'settings']), 'Reset: with the rules, and with the engineer name');
  });

  /* ------------------------------------------------------------------ 126g */
  await t.group('126g — the ink: a drawing, a photo on paper; nothing there, or not a signature → none', async () => {
    const app = freshApp();
    const W = 60, H = 30;
    const pic = (bg, ink) => { const d = new Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, p = (ink && y >= 10 && y < 14 && x >= 20 && x < 40) ? ink : bg; for (let c = 0; c < 4; c++) d[i + c] = p[c]; } return d; };
    const run = (d) => JSON.parse(app.run(`(() => { const d = ${J(d)}; const p = signPaper(d); const at = signInk(d, ${W}, ${H}, p); return JSON.stringify({ p, at, ink: d.slice((11 * ${W} + 25) * 4, (11 * ${W} + 25) * 4 + 4), bg: d.slice(0, 4) }); })()`));
    const box = { x: 20, y: 10, w: 20, h: 4 };
    let r = run(pic([0, 0, 0, 0], [17, 17, 17, 255]));
    t.eq(J([r.p, r.at, r.ink, r.bg]), J([null, box, [17, 17, 17, 255], [0, 0, 0, 0]]), 'drawn on the pad: where it is, as it is');
    r = run(pic([196, 190, 180, 255], [30, 40, 110, 255]));
    t.eq(J([r.at, r.ink, r.bg]), J([box, [17, 17, 17, 255], [0, 0, 0, 0]]), 'a photo in grey light: the ink alone, the paper gone');
    t.eq(J(run(pic([196, 190, 180, 255], [175, 170, 160, 255])).at), 'null', 'a faint shadow isn’t ink');
    t.eq(J(run(pic([255, 255, 255, 255], null)).at), 'null', 'a blank sheet: none');
    t.eq(J(run(pic([0, 0, 0, 0], null)).at), 'null', 'an empty pad: none');
    t.eq(J(run(pic([0, 0, 0, 0], [255, 255, 255, 255])).at), 'null', 'white on nothing: none');
    const half = pic([250, 250, 250, 255], null); for (let i = 0; i < half.length * 0.5; i++) if (i % 4 !== 3) half[i] = 10;
    t.eq(J(run(half).at), 'null', 'half of it dark: a photo of something else');
    const grey = run(pic([0, 0, 0, 0], [17, 17, 17, 150]));
    t.eq(grey.ink[3] % 85, 0, 'four strengths only, which keeps it small');
    t.ok(app.run('SIGN_MAX_CHARS') < 20000, 'the phone’s limit is inside the database’s');
    t.includes(read('sign.js'), 'img.length <= SIGN_MAX_CHARS) return img', '…and held to');
  });

  /* ------------------------------------------------------------------ 126h */
  await t.group('126h — heard with the businesses; without the SQL nothing changes; on the job’s pages', async () => {
    const srv = K.cloud(), base = srv.fetchImpl;
    srv.sign = [BIG, 'junk', 7]; srv.said = 0;
    srv.fetchImpl = async (url, init) => {
      if (!/\/rpc\/business_signing$/.test(String(url).split('?')[0])) return base(url, init);
      srv.said++;
      return srv.sign === null ? json({ code: 'PGRST202', message: 'no function' }, 404) : json(srv.sign);
    };
    const app = await phone(LIST(), [], MINE, srv);
    const stored = () => JSON.parse(app.storage.getItem('pat:signing'));
    const go = async () => { await app.run(`_bizClient().then((c) => signRead(c, ${J(O.id)}))`); await tick(2); app.stop(); };
    await go();
    t.eq(J(stored()), J({ u: O.id, orgs: [BIG] }), 'kept, odd ones left out');
    srv.sign = null; await go();
    t.eq(J(stored().orgs), J([BIG]), 'no V182 SQL, or a failed read: as it was');
    srv.sign = []; await go();
    t.eq(J(stored().orgs), J([]), 'switched off: heard');
    await app.run("_bizClient().then((c) => signRead(c, 'someone-else'))");
    t.eq(stored().u, O.id, 'another account’s read: nothing kept');
    t.includes(read('business.js'), "signRead(c, uid).then(() => ok, () => ok)", 'read with the businesses; a failure never stops the list');
    app.run("localStorage.setItem('pat:signing', '[1')");
    t.eq(J(app.run('JSON.stringify(signLoad())')), J(J({ u: '', orgs: [] })), 'unreadable: nothing');
    // The job's pages.
    put(app, LIST(), [BIG]);
    const a = add(app, BIG, { locked: true, lockedAt: 'x', sig: { img: MINE, at: 'x' } }), b = add(app, BIG, { locked: true, lockedAt: 'x' }), c = add(app, BIG), d = add(app, TWO, { locked: true, lockedAt: 'x' });
    const over = (id) => { app.run(`openSession('${id}')`); return page(app, 'overview'); };
    t.ok(/id="sign-line">.*Signed by the engineer/.test(over(a)), 'Overview, signed');
    t.includes(over(b), 'Not signed by the engineer. The business’s signature is used.', 'locked without one: said');
    t.excludes(over(c) + over(d), 'id="sign-line"', 'not locked, or a firm that doesn’t ask: nothing');
    put(app, LIST('office'), []); app.run("state.reportSettings.signBy = 'engineer'");
    t.eq(app.run(`signLineText({ locked: true, sig: { img: ${J(NEW)} } }, ${J(BIG)})`), 'Signed by the engineer', 'the office, on a job from the cloud');
    t.includes(read('render-review.js'), '${signed ? `<p class="muted pm-note" id="cloud-sign-line">${escapeHTML(signed)}</p>`', '…beside Make certificate');
  });

  /* ------------------------------------------------------------------ 126i */
  await t.group('126i — the SQL in step; W1–W4; isolation 45a', () => {
    const mig = read('supabase/v182-signatures.sql'), end = '-- ================================================================ end V182\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V182\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 2000, 'the migration has its definitions');
    t.ok(read('supabase/schema.sql').includes(block.trimEnd()), 'a new project gets them byte for byte, in schema.sql (V182.1: no longer its last section — 127g)');
    t.includes(block, "where m.user_id = (select auth.uid()) and c.settings ->> 'signBy' = 'engineer'", 'only my businesses, only those switched on');
    t.includes(block, "public.patgo_safe_picture(doc -> 'sig' -> 'img')", 'a signature in a job is a picture');
    t.includes(block, '<= 20000', '…and a small one');
    const old = read('supabase/v154-safe-ids.sql'), body = "jsonb_typeof(e) = 'object' and not public.patgo_safe_item_id(e -> 'id')";
    t.ok(old.includes(body) && block.includes(body) && block.includes('public.patgo_safe_id(job_id)'), 'V154’s checks still in it');
    for (let k = 1; k <= 4; k++) t.ok(new RegExp('^select ' + k + ", '", 'm').test(mig), `self-check W${k}`);
    t.includes(read('supabase/isolation-test.sql'), "['45a|", 'isolation 45a');
  });

  /* ------------------------------------------------------------------ 126j */
  await t.group('126j — release: V182, cache pat-v182, What’s new one line, About V182 / V181 / V180; sign.js wired in', () => {
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION'), 'V182', 'APP_VERSION V182');
    t.eq(rel.run('WELCOME_VERSION'), 'V182', 'What’s new rolled (a feature release)');
    const sw = read('sw.js');
    t.includes(sw, "const CACHE_VERSION = 'pat-v182", 'cache key pat-v182 (V182.1: -1 — 127h)');
    t.includes(sw, "  './sign.js',           // V182", 'sign.js precached');
    const idx = read('index.html');
    t.ok(idx.indexOf('src="simple.js"') < idx.indexOf('src="sign.js"') && idx.indexOf('src="sign.js"') < idx.indexOf('src="scanner.js"'), 'sign.js after simple.js, before the input files');
    t.includes(read('sign.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'the copyright');
    const core = read('render-core.js'), at = core.indexOf('<ul class="welcome-list sheet-scroll">');
    const copy = core.slice(at, core.indexOf('</ul>', at));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line');
    t.includes(copy, 'the signature of the engineer who tested', '…this one');
    t.includes(copy, 'Working on your own, nothing changes.</li>', '…and who it isn’t for');
    const help = read('render-help.js');
    const x = help.indexOf('<p><strong>V182</strong>'), y = help.indexOf('<p><strong>V181</strong>'), z = help.indexOf('<p><strong>V180</strong>');
    t.ok(x > -1 && y > x && z > y, 'About: V182, V181, V180');
    t.eq((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).length, 3, 'About: three versions');
    t.includes(help, 'certificates can be signed by the engineer who tested. The Owner', 'About: V182’s line');
    for (const skip of ['sign.js', 'business.js', 'rules.js']) {
      const none = freshApp({ skip: [skip], tolerateLoadErrors: true });
      let out = '';
      try {
        out = none.run(`state.newForm = { name: '', site: 'S1', engineer: 'A', prefix: '', startNo: '1', show: true, clientId: '', siteId: '' }; createSession(); state.form.itemType = 'Odd'; state.form.location = 'X'; passClicked();
          const id = state.activeId, h = []; startEditSession(); state.editForm.locked = true; saveSessionEdits(); for (const v of ['overview', 'settingsUser', 'settingsReport', 'sessions']) { setView(v); h.push(document.getElementById('app').innerHTML); }
          const s = state.sessions.find(q => q.id === id); JSON.stringify([s.locked, 'sig' in s, h.join('').includes('id="settings-engineer"'), h.join('').includes('my-signature'), h.join('').includes('sign-by')])`);
        none.stop && none.stop();
      } catch (e) { out = 'threw ' + e.message; }
      t.eq(out, J([true, false, true, false, false]), `without ${skip}: locks as ever, every page opens`);
    }
  });
};
