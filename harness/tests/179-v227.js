/* Standing test — V227: the automatic error report (agreed 26 Dec: 1A 2A 3B 4A 5A 6A)
   (c) 2026 Peter Birchley. All rights reserved.
   NOT shipped. Excluded from index.html and from sw.js ASSETS.
     179a  what counts: PATGo's own failures; never no-signal, never an add-on's; never for ever.
     179b  the words: nothing of a customer's, or of the person's, however a browser puts it.
     179c  who: signed in, and switched on.
     179d  sending: what goes, once a day, kept until taken.
     179e  a start that failed: kept, and sent next time.
     179f  what the person sees, and every place a failure is caught.
     179g  the switch; Diagnostics; a backup; without faults.js.
     179h  the SQL in step; the email.
     179i  release V227.
   ⚠ CANNOT PROVE: the database's own rules (harness/rig/v227-scenarios.sql, in a real Postgres), or a real email. */
'use strict';
const fs = require('fs'), path = require('path');
const t = require('../assert');
const { APP_DIR, bootApp } = require('../load');
const { freshApp, withSession, withItem, tick, CANARY } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;

// Signed in, with a cloud that writes down what it is given.
function signed(opts) {
  const app = freshApp(opts);
  app.run("globalThis.got = []; globalThis.answer = { data: true }; cloudAvailable = () => true; globalThis.who = 'u-SECRET-ID'; cloudUserId = () => who; syncDataClient = () => Promise.resolve({ rpc: (n, a) => { got.push([n, JSON.parse(JSON.stringify(a))]); return Promise.resolve(answer); } }); faultSendSoon = () => {}");
  return app;
}
const store = (app) => JSON.parse(app.storage._snapshot()['pat:faults'] || 'null');
const note = (app, m, k = 'tap', w = 'session.js:12', more) => app.fn('recordBugError')(k, m, w, 0, more);
const send = async (app) => app.run('faultSend()');
const toast = (app) => app.doc.body.children.filter((c) => /^toast/.test(c.className)).pop();
const html = (app) => app.doc.getElementById('app').innerHTML;

module.exports = async function run() {
  await t.group('179a — V227: what counts as a fault', () => {
    const app = signed(), n = () => (store(app) || { list: [] }).list.length;
    for (const k of ['error', 'promise']) { note(app, 'x is not a function', k); t.eq(n(), 0, `${k}: not from PATGo's own files, not kept`); }
    for (const m of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.', 'The network connection was lost.', 'The operation was aborted.', 'signal timed out']) { note(app, m, 'promise', 'sync.js:1', { own: true }); t.eq(n(), 0, `“${m}”: no signal isn't a fault`); }
    note(app, 'x is not a function', 'error', 'sync.js:1', { own: true }); t.eq(n(), 1, 'one of its own is');
    app.run("location.origin = 'https://exnno.github.io'; location.pathname = '/pat-test-app/index.html'"); const own = app.fn('bugErrorOwn');
    t.eq(J([own('https://exnno.github.io/pat-test-app/session.js'), own('at f (https://exnno.github.io/pat-test-app/session.js?v=1:1:2)'), own('chrome-extension://abc/session.js'), own('at a (chrome-extension://a/x.js:1)\n at b (https://exnno.github.io/pat-test-app/session.js:1)'), own('https://exnno.github.io/patgoscan/state.js'), own('')]), J([true, true, false, false, false, false]), 'by where it was thrown');
    t.includes(read('bugreport.js'), "{ own: bugErrorOwn(ev && ev.filename) }", 'the window says which'); t.includes(read('bugreport.js'), '{ own: bugErrorOwn(r && r.stack) }', '…and a promise');
    for (let i = 0; i < 80; i++) note(app, 'same'); const s = store(app); t.eq(s.list[0].n, 49, 'one that repeats: counted, and no more than fifty notes an opening'); t.eq(s.q.length, 2, '…and one report of it');
    const many = signed(); for (let i = 0; i < 14; i++) note(many, 'fault ' + 'abcdefghijklmn'[i]); t.eq(J([store(many).list.length, store(many).q.length, store(many).list[0].m]), J([10, 10, 'fault n']), 'ten at most, newest first');
    many.run("Object.defineProperty(state, 'view', { get() { throw new Error('no'); } })"); t.eq(many.run("(() => { try { recordBugError('tap', 'q', '', 0); return 'quiet'; } catch (e) { return 'threw'; } })()"), 'quiet', 'never a fault of its own');
    many.run('_faultStore = () => { throw new Error("x"); }'); t.eq(many.run("(() => { try { recordBugError('tap', 'q', '', 0); return 'quiet'; } catch (e) { return 'threw'; } })()"), 'quiet', '…whatever breaks');
  });

  await t.group('179b — V227: the words', () => {
    const app = signed(); withSession(app); withItem(app, { assetNo: CANARY.asset, itemType: CANARY.itemType, location: CANARY.location, notes: CANARY.notes });
    app.run("state.engineer = 'Quentin Marsh'; state.reportSettings = Object.assign({}, state.reportSettings, { companyName: 'Marsh Testing', companyAddress: '4 Mill Lane, Keyworth' }); businessList = () => [{ id: 'b', name: 'Bolt Brothers' }]");
    const c = app.fn('faultClean');
    for (const w of [CANARY.client, CANARY.site, CANARY.location, CANARY.itemType, CANARY.notes, CANARY.asset, CANARY.engineer, 'Quentin Marsh', 'Marsh Testing', 'Mill Lane', 'Keyworth', 'Bolt Brothers']) t.excludes(c('broke at ' + w + ' then'), w, w + ' is taken out');
    t.eq(c(`Unexpected token 'A', "Acme Lt"... is not valid JSON`), `Unexpected token '…', "…"... is not valid JSON`, 'saved data quoted by Chrome');
    t.eq(c('JSON Parse error: Unexpected identifier "Joe'), 'JSON Parse error: Unexpected identifier "…"', '…by Safari, and cut short'); t.eq(c("Cannot read properties of undefined (reading 'Joe')"), "Cannot read properties of undefined (reading '…')", 'a short name, used as a key');
    t.eq(c("Cannot read properties of undefined (reading 'itemPresets')"), "Cannot read properties of undefined (reading 'itemPresets')", 'a name out of the code stays: it is what finds the fault'); t.eq(c("undefined is not an object (evaluating 'state.sessions[0].items')"), "undefined is not an object (evaluating 'state.sessions[0].items')", '…and Safari’s way of saying it');
    t.eq(c('item 48213 for joe@acme.co.uk on 07700 900123'), 'item # for … on # #', 'numbers and addresses'); t.ok(c('x'.repeat(900)).length <= 200, 'cut to size');
    const st = app.state(), full = signed(); full.run("state.sites = Array.from({ length: 900 }, (_, i) => ({ id: 's' + i, name: 'A long name of a site ' + i })).concat([{ id: 'z', name: 'Aldi' }])"); t.excludes(full.fn('_scrubCustomerData')('broke at Aldi'), 'Aldi', 'a short name on a device with a great many'); void st;
    app.run("Object.defineProperty(state, 'clients', { get() { throw new Error('no'); } })"); t.includes(c('broke at ' + CANARY.site), 'withheld', 'can’t be checked: withheld');
  });

  await t.group('179c — V227: who', () => {
    const q = (app) => store(app).q.length; let app = signed(); note(app, 'a'); t.eq(J([q(app), store(app).list[0].r]), J([1, 'wait']), 'signed in: noted to go');
    app = signed(); app.run("who = ''"); note(app, 'a'); t.eq(J([q(app), store(app).list[0].r, store(app).list.length]), J([0, '', 1]), 'signed out: kept here for Diagnostics, and that’s all');
    app = signed(); app.run('state.faultsOn = false'); note(app, 'a'); note(app, 'b', 'start'); t.eq(q(app), 0, 'switched off: never');
    app = signed(); app.run("localStorage.setItem('pat:faultsOn', '0')"); note(app, 'b', 'start'); t.eq(q(app), 0, 'switched off, and a start that failed before the switch was read');
    app = signed(); app.run("who = ''"); note(app, 'b', 'start'); note(app, 'c', 'read'); t.eq(q(app), 2, 'as it opens nobody can say yet: held');
  });

  await t.group('179d — V227: sending', async () => {
    const app = signed(); withSession(app); app.run("state.view = 'entry'; navigator.userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1'"); note(app, 'x-go: broke', 'tap', 'session.js:12', { took: 3240 });
    t.eq(await send(app), 1, 'one goes'); const [name, a] = app.run('got')[0], r = a.r; t.eq(name, 'fault_report', 'to the right place');
    t.eq(J(Object.keys(r).sort()), J(['d', 'day', 'k', 'm', 'p', 'tk', 'v', 'w']), 'what broke, where, the page, the version, the day and the device: nothing else'); t.eq(J([r.k, r.m, r.w, r.p, r.tk, r.v, r.day]), J(['tap', 'x-go: broke', 'session.js:12', 'entry', 3.2, 'V227', app.run('todayISO()')]), '…as they were');
    t.eq(J(Object.keys(r.d).filter((k) => !['dev', 'scr', 'mode', 'text', 'sig', 'mb', 'model', 'os'].includes(k))), '[]', 'the device: only what was agreed'); t.eq(r.d.dev, 'iPhone, Safari 26.1', 'an iPhone says that much'); t.excludes(J(a), 'SECRET', 'nothing says who'); t.excludes(J(a), CANARY.site, '…or where they were');
    for (const k of ['dev', 'model', 'os', 'scr', 'mode', 'text', 'sig', 'mb']) t.includes(read('supabase/v227-fault-report.sql'), `'${k}'`, `the database knows “${k}”`);
    note(app, 'x-go: broke', 'tap', 'session.js:99'); t.eq(await send(app), 0, 'the same one again today: not sent, whatever line it is on'); t.eq(J([store(app).list[0].n, store(app).list[0].r]), J([2, 'sent']), '…only counted here');
    app.run("_faults = null; { const s = JSON.parse(localStorage.getItem('pat:faults')); for (const k in s.sent) s.sent[k] = '2026-01-01'; localStorage.setItem('pat:faults', JSON.stringify(s)); }"); t.eq(app.run('Object.keys(_faultStore().sent).length'), 0, 'another day: what was said before is let go'); note(app, 'x-go: broke'); t.eq(await send(app), 1, '…and it is said once more');
    const and = signed(); and.run("navigator.userAgent = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'; navigator.userAgentData = { platform: 'Android', getHighEntropyValues: () => Promise.resolve({ model: 'Pixel 9', platformVersion: '16.0.0' }) }"); note(and, 'a'); await send(and); t.eq(J([and.run('got')[0][1].r.d.model, and.run('got')[0][1].r.d.os]), J(['Pixel 9', 'Android 16']), 'an Android phone says which');
    const no = signed(); note(no, 'a'); no.run("answer = { error: { message: 'no such function' } }"); t.eq(await send(no), 0, 'the cloud didn’t take it'); t.eq(store(no).q.length, 1, '…so it is kept'); no.run('navigator.onLine = false; got.length = 0'); await send(no); t.eq(no.run('got.length'), 0, 'no signal: not tried'); no.run("navigator.onLine = true; who = ''"); await send(no); t.eq(no.run('got.length'), 0, 'signed out since: not sent');
    no.run("who = 'u'; answer = {}; _faults.q[0].day = '2020-01-01'"); t.eq(await send(no), 0, 'months old: let go, not sent'); t.eq(store(no).q.length, 0, '…and gone'); no.run("syncDataClient = () => { throw new Error('x'); }"); note(no, 'z'); t.eq(await send(no), 0, 'sending that fails says nothing');
    const st = signed(); note(st, 'could not read Harwood Mill', 'start'); st.run("state.sites = [{ id: 'q', name: 'Harwood Mill' }]"); await send(st); t.excludes(J(st.run('got')), 'Harwood', '⚠ a failed start’s words are cleaned again, now the names are known');
  });

  await t.group('179e — V227: a start that failed', async () => {
    let app = freshApp({ localStorage: { 'pat:sessions': '{not json', 'pat:onboardedV33': '1' } }), row = app.run('faultList()[0]'); t.ok(row && row.k === 'read' && /Saved data set aside: pat:sessions/.test(row.m), 'saved data that couldn’t be read'); t.excludes(J(store(app)), 'not json', '…and none of what was in it');
    app = bootApp({ skip: ['finish.js'] }); row = app.run('faultList()[0]'); t.ok(row && row.k === 'start' && row.m === 'PATGo did not load completely', 'files missing: kept for next time'); t.eq(store(app).q.length, 1, '…to be sent then');
    app = bootApp({ mutate: { file: 'storage.js', from: '\nfunction load() {', to: '\nfunction load() { throw new Error("load broke");' } }); row = app.run('faultList()[0]'); t.ok(row && row.k === 'start' && row.m === 'load broke', 'a load that failed');
    app = signed(); app.run("globalThis.later = []; setTimeout = (f) => { later.push(f); return 1; }; faultSend = () => { got.push('sent'); }"); note(app, 'a', 'start'); app.fn('faultBoot')(); t.eq(app.run('got.length'), 0, 'nothing as PATGo opens'); app.run('later[0]()'); t.eq(J(app.run('got')), J(['sent']), '…then what was waiting goes');
    app = signed(); app.run("who = ''; globalThis.later = []; setTimeout = (f) => { later.push(f); return 1; }"); note(app, 'a', 'start'); app.fn('faultBoot')(); app.run('later[0]()'); t.eq(J([store(app).q.length, store(app).list[0].r]), J([0, '']), 'signed out after all: dropped, never held for whoever signs in next');
    t.ok(/typeof faultBoot === 'function'\) faultBoot\(\)/.test(read('boot.js')), 'asked for once PATGo is up');
    app = freshApp({ localStorage: { 'pat:faults': '{broken' } }); t.eq(app.run('faultList().length'), 0, 'its own store unreadable: starts afresh, and holds nothing up'); app = freshApp({ localStorage: { 'pat:faults': '{"list":[1,{"s":1}],"q":"x","sent":[]}' } }); t.eq(app.run('faultList().length'), 0, '…or nonsense');
  });

  await t.group('179f — V227: what the person sees', async () => {
    const app = signed(); app.run("ACTIONS['x-boom'] = () => { throw new Error('boom'); }"); const el = app.doc.createElement('button'); el.dataset.action = 'x-boom'; const press = () => app.fn('handleDelegatedClick')({ target: el, preventDefault() {} });
    const real = Date.now; let k = 0; Date.now = () => real.call(Date) + (k++) * 2000; try { press(); } finally { Date.now = real; } let e = toast(app); t.ok(/toast-titled/.test(e.className), 'the message'); t.eq(e.children[0].children[0].textContent, 'Something went wrong.', 'its heading'); t.includes(e.children[0].textContent, 'PATGo has been told. Your work is safe.', 'its words'); t.eq(e.children[1].textContent, 'Tell us more', '…and a way to say more');
    t.ok(store(app).list[0].tk >= 2, 'how long it had been going'); t.eq(store(app).list[0].m, 'x-boom: boom', 'which button'); app.run('globalThis.told = 0; openBugSheet = () => { told++; }'); e.children[1].click ? e.children[1].click() : e.children[1]._fire('click'); t.eq(J([app.run('told'), app.run('state.view')]), J([1, 'settingsContact']), 'it opens Report a problem');
    app.run("navigator.onLine = false; ACTIONS['x-boom'] = () => { throw new Error('other'); }"); press(); t.includes(toast(app).children[0].textContent, 'PATGo will be told when there’s signal.', 'no signal: says so');
    app.run("navigator.onLine = true; who = ''"); press(); e = toast(app); t.excludes(e.children[0].textContent, 'told', 'signed out: nothing is claimed'); t.eq(e.children[1].textContent, 'Tell us', '…but they can tell us');
    app.run("who = 'u'; state.saveFailure = { full: true }"); press(); t.excludes(toast(app).children[0].textContent, 'safe', 'a save has just failed: never “safe”');
    const s = signed(); s.run("_noteSaveFailure(Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' }))"); t.eq(J([s.run('faultList()[0].k'), s.run('faultList()[0].m')]), J(['save', 'QuotaExceededError: The quota has been exceeded.']), 'a save that failed');
    const c = signed(); t.eq(c.run("faultCaught('report', new Error('pdf broke'))"), ' PATGo has been told.', 'a certificate that failed: the words for its own message'); t.eq(c.run('faultList()[0].k'), 'report', '…and kept'); c.run("who = ''"); t.eq(c.run("faultCaught('report', new Error('again'))"), '', 'signed out: nothing added');
    c.run("who = 'u'; produceReport = () => Promise.reject(new Error('quietly')); ACTIONS['produce-report']('1')"); await tick(3); t.eq(c.run('faultList()[0].m'), 'quietly', 'one that used to be swallowed');
    for (const [f, n] of [['report.js', 3], ['exportall.js', 1], ['combine.js', 1]]) t.eq((read(f).match(/faultCaught\('/g) || []).length, n, `${f}: every one that says something went wrong`);
    for (const m of read('styles.css').matchAll(/\.toast-titled \.toast-btn \{([^}]*)/g)) t.includes(m[1], 'min-height: 44px', 'big enough to press');
  });

  await t.group('179g — V227: the switch, Diagnostics, a backup', () => {
    const app = signed(); note(app, 'a'); app.run("state.welcomeSeen = true; state.view = 'settingsPrivacy'; render()"); let h = html(app); t.ok(/id="faults-toggle"[^>]*checked/.test(h), 'on to start, on the Privacy page'); for (const w of ['Tell PATGo about errors', 'Without saying who you are', 'what broke and on which page', 'make and model if it says', 'how full PATGo’s storage is', 'deleted after 90 days', 'We can’t tell whose report it is', 'Report a problem']) t.includes(h, w, w); t.includes(h, 'a short report that doesn&rsquo;t say who you are', 'and in the summary');
    app.run("CHANGE_ACTIONS['faults'](false)"); t.eq(J([store(app).q.length, store(app).list[0].r, app.storage._snapshot()['pat:faultsOn']]), J([0, '', '0']), 'off: what was waiting is dropped'); t.ok(!/id="faults-toggle"[^>]*checked/.test(html(app)), '…and it shows');
    const again = signed({ localStorage: { 'pat:faultsOn': '0' } }); t.eq(again.state().faultsOn, false, 'still off when PATGo opens again'); t.eq(again.fn('buildBackup')().faultsOn, false, 'off is in a backup'); t.includes(read('backup.js'), "if (typeof data.faultsOn === 'boolean') state.faultsOn = data.faultsOn;", '…and comes back'); t.excludes(read('setup.js'), 'faultsOn', 'a setup file, which goes to other people, never sets it'); t.excludes(J(app.fn('buildBackup')()), '"sent"', 'the problems themselves are in no backup');
    const d = signed(); note(d, 'x-go: broke', 'tap', 'session.js:12', { took: 3200 }); note(d, 'x-go: broke', 'tap', 'session.js:12', { took: 3200 }); note(d, 'Failed to fetch', 'promise', 'sync.js:4'); const p = d.fn('diagnosticsProblems')(); t.eq(p.length, 2, 'each once'); t.ok(/^V227, session\.js:12, \d\d\/\d\d at \d\d:\d\d, 2 times, after 3\.2 s, To be reported$/.test(p[0].where), p[0].where); t.eq(p[1].what, 'Failed to fetch', 'and what isn’t a fault, this opening only');
    d.run("_bugErrors.length = 0; _faults = null"); t.eq(d.fn('diagnosticsProblems')().length, 1, 'opened again: still there');
    d.run("syncActive = () => true; syncStatusSummary = () => ({ lastPushAt: '2026-12-27T10:42:00', lastPullAt: '2026-12-27T10:42:00' }); syncOwnerPending = () => ({ total: 0 }); _syncCurrentUserId = () => 'u'; state.sync.took = 420; state.sync.tookSent = 1260"); const f = d.fn('diagnosticsPlain')(); t.includes(f, 'Last sent: 27/12 at 10:42, took 1.3 s', 'how long the last send took'); t.includes(f, 'Last checked: 27/12 at 10:42, took 0.4 s', '…and the last look'); t.includes(read('sync.js'), 'if (_syncSentNow) state.sync.tookSent = state.sync.took;', 'only a run that sent something counts as a send');
    const w = freshApp(); w.run("for (const k of Object.keys(globalThis)) if (/^_?fault|^setFaults$/.test(k)) globalThis[k] = undefined; state.welcomeSeen = true; ACTIONS['x-boom'] = () => { throw new Error('boom'); }"); const b = w.doc.createElement('button'); b.dataset.action = 'x-boom'; w.fn('handleDelegatedClick')({ target: b, preventDefault() {} }); t.includes(toast(w).textContent, 'back to your jobs', 'without faults.js: the old message'); w.run("state.view = 'settingsPrivacy'; render()"); t.excludes(html(w), 'faults-toggle', '…no switch'); t.eq(w.fn('diagnosticsProblems')().length, 1, '…and still kept for this opening');
  });

  await t.group('179h — V227: the SQL and the email', async () => {
    const sql = read('supabase/v227-fault-report.sql'), a = sql.indexOf('-- ================================================================ V227\n'), z = '-- ================================================================ end V227\n', block = sql.slice(a, sql.indexOf(z) + z.length).trimEnd();
    t.ok(a > 0 && block.length > 5000 && read('supabase/schema.sql').trimEnd().endsWith(block), 'a new project gets the SQL byte for byte, as schema.sql’s last section'); t.includes(block, "if auth.uid() is null then raise exception 'patgo_fault_signed_out'; end if;", 'signed in only'); t.eq((block.match(/auth\.uid\(\)/g) || []).length, 1, '⚠ who it is is asked for once, to let them in, and never kept');
    const M = await import('data:text/javascript;base64,' + Buffer.from(read('supabase/functions/fault-mail/index.js')).toString('base64'));
    const F = (o) => Object.assign({ sig: 's1', kind: 'tap', words: 'open-retests: boom', place: 'retests.js:12', v: 'V227', n: 1, devices: ['Pixel 9'], pages: ['retests'] }, o); let m = M.faultEmail([F()]); t.eq(m.subject, 'PATGo: a new error', 'one'); for (const w of ['A tap that failed\nopen-retests: boom\n', 'Page: retests', 'Where in the code: retests.js:12', 'Version: V227', 'Device: Pixel 9', 'Reported: once', 'read the error reports']) t.includes(m.text, w, w);
    m = M.faultEmail([F({ n: 4 }), F({ kind: 'zz', devices: [], pages: [], place: '', v: '' })]); t.eq(m.subject, 'PATGo: 2 new errors', 'two'); t.includes(m.text, 'Reported: 4 times', 'counted'); t.includes(m.text, 'Device: not said', 'nothing known: said');
    const go = async (due, code = 200, env = {}) => { const calls = []; const r = await M.faultMailRun({ env: (k) => ({ SUPABASE_URL: 'https://x', SUPABASE_SERVICE_ROLE_KEY: 'k', RESEND_API_KEY: 'r', EMAIL_FROM: '“hello@mail.patgo.co.uk”', ...env })[k], fetch: async (u, i) => { calls.push([u, JSON.parse(i.body)]); return /resend/.test(u) ? new Response('{}', { status: code }) : new Response(/due/.test(u) ? J(due) : '', { status: 200 }); } }); return { r, calls }; };
    let o = await go(null); t.eq(J([o.r, o.calls.length]), J(['nothing new', 1]), 'nothing new: asks, and stops'); o = await go({ to: 'hello@patgo.co.uk', faults: [F()] }); t.eq(J([o.calls[1][1].to, o.calls[1][1].from]), J([['hello@patgo.co.uk'], 'hello@mail.patgo.co.uk']), 'to and from the right addresses'); t.eq(J(o.calls[2][1]), J({ sigs: ['s1'], ok: true, why: 'sent' }), 'then says it went');
    o = await go({ to: 'x', faults: [F()] }, 500); t.eq(J(o.calls[2][1]), J({ sigs: ['s1'], ok: false, why: 'email 500' }), 'it didn’t: tried again next hour'); o = await go({ to: 'x', faults: [F()] }, 200, { RESEND_API_KEY: '' }); t.eq(o.r, 'no email key', 'no key: said');
    t.eq((await M.makeFaultMail({ env: () => '', fetch: async () => new Response('', { status: 500 }) })(new Request('https://x', { method: 'POST' }))).status, 500, 'the database down'); t.eq((await M.makeFaultMail({})(new Request('https://x'))).status, 405, 'only when asked properly');
  });

  await t.group('179i — release V227', () => {
    const app = freshApp(); t.eq(J([app.run('APP_VERSION'), app.run('WELCOME_VERSION')]), J(['V227', 'V227']), 'the version, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v227';", 'cache key pat-v227'); t.includes(read('sw.js'), "'./faults.js'", 'there with no signal');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), w = core.slice(i, core.indexOf('</ul>', i));
    t.eq((w.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(w, '<li><strong>PATGo tells us when it goes wrong.</strong>', '…this one'); t.includes(w, 'Settings, Help, About, Privacy.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V227', 'V226', 'V225']), 'three versions'); t.includes(help, 'If PATGo goes wrong while you&rsquo;re signed in', 'V227’s line'); t.includes(help, 'tables are darker, so they print clearly', 'V226’s'); t.includes(help, 'starts with creating an account or signing in', 'V225’s');
  });
};
