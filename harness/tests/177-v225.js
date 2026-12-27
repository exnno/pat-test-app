/* Standing test — V225: the first page, sign in, two setup pages (R125, r6 r6b r6c)
   (c) 2026 Peter Birchley. All rights reserved.
   NOT shipped. Excluded from index.html and from sw.js ASSETS.
     177a  who sees the first page, who goes straight past it, and that it can't stop the app.
     177b  the page and its steps; every step's Back; "Use it without an account", never at launch.
     177c  the REAL library: a refused password, a code sent, a wrong code all redraw the page (until V225
           it stayed on "Signing in…" for good).
     177d  an account that was there already: no setup, nothing of this device's blanks saved or sent.
     177e  a new account: password, two pages, then its welcome; the practice first; one found to exist.
     177f  a forgotten password on a new device.
     177g  the two pages: what they take, Back, Skip, run again.
     177h  what is typed outlives a redraw; a new step starts at its top.
     177i  round about: updates, pop-ups, the menu, the opening, their jobs still on the way.
     177j  release V225.
   ⚠ CANNOT PROVE: how it looks, or the real database rules (harness/rig did both). */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, withSession, tick } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const LIB = read('supabase.umd.js'), J = JSON.stringify, DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();
const first = (o) => { const a = freshApp(Object.assign({ firstRun: true }, o || {})); a.run('globalThis.toasts = []; showToast = (m) => { toasts.push(m); }'); a.fn('render')(); return a; };
const html = (a) => a.doc.getElementById('app').innerHTML;
const title = (a) => (/id="screen-title"[^>]*>([^<]*)</.exec(html(a)) || [])[1];
const el = (a, id) => a.doc.getElementById(id);
const act = (h, id) => (new RegExp(`<button[^>]*id="${id}"[^>]*data-action="([^"]*)"`).exec(h) || [])[1];
function tap(app, action) {
  const b = app.doc.createElement('button'); b.dataset.action = action;
  el(app, 'app').dispatchEvent({ type: 'click', target: b, defaultPrevented: false, preventDefault() {}, stopPropagation() {} });
}
const until = async (f, ms = 3000) => { const end = Date.now() + ms; while (!f() && Date.now() < end) await tick(10); return f(); };
const sheet = (a, id) => a.doc.body.children.find((c) => c && c.id === id) || null;
const user = (fresh, email = 'sam@example.com') => { const n = Date.now(), at = iso(fresh ? n - 20000 : n - 200 * DAY); return { id: '55555555-5555-5555-5555-555555555555', email, aud: 'authenticated', role: 'authenticated', created_at: at, email_confirmed_at: at, confirmed_at: at, last_sign_in_at: iso(n - 19000), identities: [] }; };
const b64 = (o) => Buffer.from(J(o)).toString('base64url');
const json = (b, s = 200) => new Response(J(b), { status: s, headers: { 'content-type': 'application/json' } });
// The real supabase-js against a stand-in server; `over` answers a path its own way.
function server(app, who, over = {}) {
  const sb = app.sandbox, calls = [];
  for (const k of ['Headers', 'Request', 'Response', 'AbortController', 'TextEncoder', 'TextDecoder', 'URLSearchParams', 'URL', 'atob', 'btoa']) sb[k] = globalThis[k];
  if (!sb.crypto) sb.crypto = globalThis.crypto;
  sb.WebSocket = class {};
  const sess = () => json({ access_token: b64({ alg: 'HS256' }) + '.' + b64({ sub: who.id, email: who.email, exp: Date.now() / 1000 + 3600 | 0 }) + '.x', token_type: 'bearer', expires_in: 3600, expires_at: Date.now() / 1000 + 3600 | 0, refresh_token: 'r', user: who });
  sb.fetch = async (url, init = {}) => {
    const p = String(url).split('?')[0].replace(/^https:\/\/[^/]+/, ''), m = init.method || 'GET'; calls.push(m + ' ' + p);
    if (over[p]) return over[p]();
    if (p === '/auth/v1/verify' || p === '/auth/v1/token') return sess();
    if (p === '/auth/v1/user') return json(who);
    if (p.startsWith('/rest/v1/profiles')) return json([{ plan: 'trial', trial_ends_at: iso(Date.now() + 28 * DAY + 36e5), lapsed_at: null }]);
    if (p.startsWith('/rest/v1/')) return m === 'GET' ? json([]) : new Response(null, { status: 201 });
    return json({});
  };
  app.run(LIB);
  return calls;
}
const type = (a, o) => { for (const k in o) el(a, k).value = o[k]; };
async function signIn(a) { tap(a, 'wall-sign-in'); type(a, { 'cloud-email': 'sam@example.com', 'cloud-password': 'patgo2026' }); tap(a, 'cloud-password-sign-in'); await until(() => !a.state().cloud.busy); await tick(20); }
async function byCode(a) { a.fn('render')(); type(a, { 'cloud-code': '123456' }); tap(a, 'cloud-verify-code'); await until(() => a.state().cloud.status === 'signed-in' && !a.state().cloud.busy); await tick(30); }
async function create(a) { tap(a, 'wall-create'); type(a, { 'cloud-email': 'sam@example.com' }); tap(a, 'cloud-signup-send'); await until(() => a.state().cloud.status === 'code-sent' && !a.state().cloud.busy); await tick(20); }

module.exports = async function () {
  await t.group('177a — V225: who sees the first page', () => {
    const shows = (set, o) => { const a = first(o); a.run((set || '') + '; render()'); return [a.fn('startShows')(), a.fn('setupShows')(), html(a).includes('id="account-wall"'), html(a).includes('id="setup-page"')].map(Number).join(''); };
    t.eq(shows(), '1010', 'a device nobody has used: the first page'); t.eq(shows('state.startSkipped = true'), '0101', 'past it: setup');
    t.eq(shows('state.onboardedV33Seen = true'), '0000', 'set up already: neither'); t.eq(shows("state.cloud.status = 'signed-in'"), '0101', 'signed in, setup not finished (PATGo closed half way): setup');
    t.eq(shows('state.migrationPrompt.show = true'), '0000', 'the question about moving old jobs comes first');
    t.eq(shows('', { localStorage: { 'pat:owner': J({ id: '22222222-2222-2222-2222-222222222222', email: 'a@b.co' }) } }), '0101', 'a device that has an owner is never asked to start again');
    t.eq(shows("cloudAvailable = () => false; state.cloud.status = 'off'"), '0101', 'no cloud on this copy: straight to setup');
    t.eq(shows("cloudOwner = () => { throw new Error('x') }"), '0101', 'it can’t tell: past it, never stuck on it');
    const a = freshApp(); a.fn('render')(); t.excludes(html(a), 'id="account-wall"', 'everybody using PATGo now: nothing changes');
    const b = freshApp({ firstRun: true, skip: ['cloud.js'], tolerateLoadErrors: true }); b.fn('render')(); t.includes(html(b), 'id="setup-page"', 'cloud.js missing: setup, not a blank page');
    const c = first(); c.run("renderAccountWall = () => { throw new Error('no') }; render()"); t.excludes(html(c), 'account-wall', 'a page that can’t be drawn: PATGo itself'); t.includes(html(c), 'id="nf-client"', '…working');
  });

  await t.group('177b — V225: the page, its steps, and each one’s Back', () => {
    const a = first(); let h = html(a);
    t.eq(title(a), 'PAT testing, logged as fast as you test', 'what PATGo is'); t.includes(h, 'class="patgo-logo"', 'the whole logo'); t.eq((h.match(/id="screen-title"/g) || []).length, 1, 'one title to land on');
    t.eq(J(['wall-create', 'wall-sign-in', 'wall-without'].map((x) => act(h, x))), J(['wall-create', 'wall-sign-in', 'wall-without']), 'create, sign in, or neither'); t.includes(h, 'Free for 30 days, no card needed', 'what it costs');
    tap(a, 'wall-sign-in'); h = html(a); t.eq(title(a), 'Sign in', 'a page of its own'); t.excludes(h, '<h3>', '…said once'); t.includes(h, 'There&rsquo;s nothing to set up again.', 'what an account already has'); t.excludes(h, 'id="cloud-signup-offer"', 'no second Create');
    t.eq(act(h, 'cloud-forgot'), 'cloud-forgot', 'Forgot password'); tap(a, 'cloud-use-code'); h = html(a); t.eq(title(a), 'Sign in with a code', 'Email me a code'); t.excludes(h, 'wall-already', '…only on Sign in'); t.eq(act(h, 'wall-back'), 'cloud-use-password', 'its Back: the password');
    tap(a, 'cloud-use-password'); t.eq(act(html(a), 'wall-back'), 'wall-back', 'Sign in’s Back'); tap(a, 'wall-back'); t.includes(html(a), 'id="wall-create"', '…the first page');
    tap(a, 'wall-create'); t.eq(title(a), 'Create your account', 'Create'); t.excludes(html(a), 'wall-already', '…without Sign in’s words');
    a.run("Object.assign(state.cloud, { status: 'code-sent', email: 'a@b.co' }); render()"); t.eq(title(a), 'Check your email', 'the code'); t.eq(act(html(a), 'wall-back'), 'cloud-change-email', '…back to the address');
    a.run("Object.assign(state.cloud, { status: 'signed-out', googlePending: 'signin' }); render()"); t.eq(title(a), 'Continue in the Google window', 'Google'); t.eq(act(html(a), 'wall-back'), 'cloud-google-cancel', '…Back cancels it');
    const b = first(); tap(b, 'wall-without'); t.includes(html(b), 'id="setup-page"', 'without an account: setup'); tap(b, 'wizard-back'); t.includes(html(b), 'id="wall-create"', '…and back');
    b.run('state.cloud.busy = true'); b.fn('startWithout')(); t.eq(b.state().startSkipped, '', 'not while it is signing in');
    const w = first(); w.run("localStorage.setItem('pat:wallTest', '1'); render()"); t.excludes(html(w), 'wall-without', 'once an account is needed (launch): no way round'); w.fn('startWithout')(); t.eq(J([w.fn('startShows')(), w.state().startSkipped]), J([true, '']), '…by any road');
    const p = freshApp(); p.run("state.cloud.status = 'signed-out'; cloudPagesUnlocked = () => true; state.view = 'cloudAccount'; render()"); h = html(p); t.includes(h, '<h3>Sign in</h3>', 'Account & Sync signed out: the same card, with its heading'); t.includes(h, 'id="cloud-signup-offer"', '…and Create below it');
  });

  await t.group('177c — V225: every answer is seen (the real library)', async () => {
    let a = first(); server(a, user(false), { '/auth/v1/token': () => json({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400) });
    await signIn(a); let h = html(a); t.includes(h, 'That email and password don’t match.', 'refused: said on the page'); t.excludes(h, 'Signing in…', '…which isn’t left saying Signing in…'); t.ok(/id="cloud-password-sign-in"[^>]*>Sign in</.test(h) && !/id="cloud-password-sign-in"[^>]*disabled/.test(h), '…and can be tried again');
    a = first(); server(a, user(true), { '/auth/v1/verify': () => json({ code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' }, 403) });
    await create(a); h = html(a); t.includes(h, 'id="cloud-verify-code"', 'Create account: on to the code by itself'); t.excludes(h, 'Sending…', '…not left saying Sending…');
    type(a, { 'cloud-code': '999999' }); tap(a, 'cloud-verify-code'); await until(() => !a.state().cloud.busy); await tick(20); t.includes(html(a), 'That code didn’t work', 'a wrong code: said');
    const b = freshApp(); b.run("state.view = 'sessions'; render(); globalThis.n = 0; const r0 = render; render = () => { n++; r0(); }; _cloudRepaint()"); t.eq(b.run('n'), 0, 'anywhere else in PATGo it still draws nothing');
  });

  await t.group('177d — V225: an account that was there already goes straight in', async () => {
    const a = first(); server(a, user(false)); const before = J(Object.keys(a.storage._snapshot()).sort());
    a.run('globalThis.saves = 0; const s0 = save; save = () => { saves++; return s0(); }; globalThis.atLand = -1; const o0 = onboardingDone; onboardingDone = () => { o0(); atLand = saves; }');
    await signIn(a); const st = a.state();
    t.eq(J([st.cloud.status, st.onboardedV33Seen, a.storage.getItem('pat:onboardedV33')]), J(['signed-in', true, '1']), 'signed in, and set up for good'); t.excludes(html(a), 'setup-page', 'no setup'); t.excludes(html(a), 'account-wall', '…and off the first page at once');
    t.eq(a.run('atLand'), 0, '⚠ nothing of this blank device is saved: the account’s own settings come down onto it'); t.eq(st.reportSettings.enabled, false, '…nor certificates switched on by it');
    t.eq(st.newForm.show, false, 'New job’s form isn’t open over what is coming'); t.eq(st.welcomeSeen, true, 'no What’s new'); t.eq(J(a.run('toasts')), J(['Signed in. Your jobs and settings are coming down']), 'said'); t.notOk(sheet(a, 'plan-welcome'), 'no welcome: they aren’t new');
    t.excludes(before, 'onboarded', '(it wasn’t set up before)');
    // Old jobs on it, at launch: already past setup, and left so.
    const b = freshApp(); withSession(b, { site: 'X' }); b.run("localStorage.setItem('pat:wallTest', '1'); state.view = 'sessions'; render()"); b.run('globalThis.toasts = []; showToast = (m) => { toasts.push(m); }'); server(b, user(false)); await signIn(b); t.excludes(html(b), 'account-wall', 'the launch page over an old device’s jobs: gone once signed in'); t.eq(b.state().sessions.length, 1, '…its job still there'); t.eq(J(b.run('toasts')), '[]', '…nothing said about jobs coming down');
  });

  await t.group('177e — V225: a new account', async () => {
    let a = first(); const calls = server(a, user(true)); await create(a); await byCode(a);
    t.eq(title(a), 'Choose a password', 'the code, then a password'); t.eq(act(html(a), 'wall-back'), undefined, '…with no way back out of it'); t.excludes(html(a), 'cloud-password-cancel', '…or round it'); t.eq(a.state().onboardedV33Seen, false, 'setup still to come');
    type(a, { 'cloud-new-password': 'patgo2026', 'cloud-new-password2': 'patgo2026' }); tap(a, 'cloud-password-save'); await until(() => !a.state().cloud.busy && !a.state().cloud.pwOpen); await tick(20);
    t.ok(calls.includes('PUT /auth/v1/user'), 'saved'); t.eq(title(a), 'What goes on your certificates?', 'then setup, by itself'); t.notOk(sheet(a, 'plan-welcome'), 'the welcome waits'); t.eq(act(html(a), 'wizard-back'), undefined, 'no Back to signing in');
    tap(a, 'wizard-next'); t.eq(title(a), 'Which tester do you use?', 'the second page'); tap(a, 'wizard-finish'); t.ok(sheet(a, 'plan-welcome'), 'the welcome, once they are in'); t.eq(a.state().cloud.welcome, 'shown', '…once'); t.eq(a.state().newForm.show, true, 'New job’s form is open: their first job');
    // The practice first.
    a = first(); server(a, user(true)); a.run("Object.assign(state.cloud, { status: 'signed-in', welcome: 'due' }); render()"); tap(a, 'wizard-next'); tap(a, 'wizard-finish-tour'); t.eq(a.state().tourOpen, true, 'the practice job'); t.notOk(sheet(a, 'plan-welcome'), 'nothing over it'); a.fn('closeTour')(); t.ok(sheet(a, 'plan-welcome'), 'the welcome when it ends');
    const p = freshApp(); p.run("state.view = 'sessions'; openTour(); closeTour()"); t.notOk(sheet(p, 'plan-welcome'), 'anybody else’s practice: no welcome');
    // An address that turns out to have an account.
    a = first(); server(a, user(false)); await create(a); await byCode(a); t.eq(a.state().onboardedV33Seen, true, 'Create with an address that has an account: signed in, no setup'); t.ok(a.run('toasts')[0].startsWith('You already had a PATGo account with that email'), '…told why'); t.eq(a.state().cloud.welcome, '', '…once');
    // Google, both ways.
    for (const fresh of [true, false]) { a = first(); server(a, user(fresh)); a.state().cloud.googlePending = 'signin'; a.fn('render')(); await a.fn('cloudGoogleReturn')({ access_token: b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: '55555555-5555-5555-5555-555555555555', exp: Date.now() / 1000 + 3600 | 0 }) + '.ZZSIGN', refresh_token: 'r' }); await tick(30); t.eq(a.state().cloud.status, 'signed-in', 'Google signs in ' + a.state().cloud.message); t.eq(a.fn('setupShows')(), fresh, fresh ? 'Google, a new account: setup' : 'Google, one that was there: straight in'); }
  });

  await t.group('177f — V225: a forgotten password, on a new device', async () => {
    const a = first(); server(a, user(false)); tap(a, 'wall-sign-in'); type(a, { 'cloud-email': 'sam@example.com' }); tap(a, 'cloud-forgot'); await until(() => a.state().cloud.status === 'code-sent' && !a.state().cloud.busy); await tick(20);
    t.eq(title(a), 'Reset your password', 'a code first'); await byCode(a); t.eq(title(a), 'Choose a new password', 'then the new password, on the same page'); t.includes(html(a), 'id="cloud-password-cancel"', '…or Not now');
    type(a, { 'cloud-new-password': 'patgo2027', 'cloud-new-password2': 'patgo2027' }); tap(a, 'cloud-password-save'); await until(() => !a.state().cloud.busy && !a.state().cloud.pwOpen); await tick(20);
    t.excludes(html(a), 'account-wall', 'then straight in'); t.ok(a.run('toasts').includes('Password saved'), '…told it is saved'); a.run('cloudPasswordOpen()'); t.eq(a.fn('startShows')(), false, 'changing it later, on Account & Sync, never brings the first page back');
    const b = first(); server(b, user(false)); tap(b, 'wall-sign-in'); type(b, { 'cloud-email': 'sam@example.com' }); tap(b, 'cloud-forgot'); await until(() => b.state().cloud.status === 'code-sent' && !b.state().cloud.busy); await tick(20); await byCode(b); tap(b, 'cloud-password-cancel'); t.excludes(html(b), 'account-wall', 'Not now: straight in too');
  });

  await t.group('177g — V225: the two pages', () => {
    const a = first(); a.run('globalThis.told = 0; businessCertNoteSave = () => { told++; }'); tap(a, 'wall-without'); let h = html(a); t.includes(h, '1 of 2', 'page 1 of 2'); for (const id of ['wizard-engineer', 'wizard-company']) t.ok(new RegExp(`<label class="label" for="${id}"`).test(h), id + ' has its label'); t.eq(act(h, 'wizard-logo-add'), 'report-logo-pick', 'the logo');
    type(a, { 'wizard-engineer': ' Sam Okafor ', 'wizard-company': 'Okafor <Ltd>' }); tap(a, 'wizard-next'); const st = a.state();
    t.eq(J([st.engineer, st.newForm.engineer, st.reportSettings.companyName, st.reportSettings.enabled, st.reportSettings.style]), J(['Sam Okafor', 'Sam Okafor', 'Okafor <Ltd>', true, 'modern']), 'taken, certificates on, in the newest look'); t.includes(J(a.storage._snapshot()), 'Sam Okafor', 'saved there and then'); t.ok(a.run('told') >= 1, '⚠ and the cloud is told of the certificate settings, or the next device never gets them');
    h = html(a); t.includes(h, '2 of 2', 'page 2'); type(a, { 'wizard-make': 'Seaward', 'wizard-model': 'Apollo 600', 'wizard-caldate': '2026-03-02' }); tap(a, 'wizard-back'); h = html(a); t.includes(h, 'value="Sam Okafor"', 'Back: as it was left'); t.includes(h, 'value="Okafor &lt;Ltd&gt;"', '…names as text'); type(a, { 'wizard-engineer': 'Sam Okafor', 'wizard-company': 'Okafor <Ltd>' });
    tap(a, 'wizard-next'); t.includes(html(a), 'value="Seaward"', '…and on again'); type(a, { 'wizard-make': 'Seaward', 'wizard-model': 'Apollo 600', 'wizard-caldate': '2026-03-02' }); tap(a, 'wizard-finish');
    const i = a.fn('activeInstrument')(); t.eq(J([i.make, i.model, i.calDate]), J(['Seaward', 'Apollo 600', '2026-03-02']), 'the tester, a real one in the list'); t.eq(a.state().view, 'sessions', 'in'); t.eq(a.storage.getItem('pat:onboardedV33'), '1', '…and never asked again');
    const e = first(); tap(e, 'wall-without'); tap(e, 'wizard-next'); type(e, { 'wizard-make': '', 'wizard-model': '', 'wizard-caldate': '' }); tap(e, 'wizard-finish'); t.eq(e.state().instruments.length, 0, 'nothing typed: no empty tester made');
    const s = first(); tap(s, 'wall-without'); tap(s, 'wizard-skip'); t.eq(J([s.state().onboardedV33Seen, s.state().reportSettings.enabled]), J([true, false]), 'Skip: in, nothing switched on');
    const g = freshApp(); g.run("state.view = 'settingsSetup'; restartOnboarding()"); t.includes(html(g), 'id="setup-page"', 'run again: the two pages, not the first one'); t.eq(act(html(g), 'wizard-back'), undefined, '…with Skip to leave'); tap(g, 'wizard-next'); h = html(g); t.ok(/id="wizard-finish"[^>]*>Done</.test(h), '…ending in Done'); t.excludes(h, 'wizard-finish-tour', '…not a first job'); tap(g, 'wizard-finish'); t.excludes(html(g), 'setup-page', 'done');
    const set = freshApp(); set.run("state.view = 'settingsSetup'; render()"); t.includes(html(set), 'data-action="setup-import"', 'a setup file is imported in Settings');
    for (const w of ['wizard-fresh', 'wizard-import', 'wizard-theme', 'wizard-seed-demo']) t.excludes(read('dispatch.js') + read('render-core.js') + read('onboarding.js'), "'" + w, w + ' has gone');
  });

  await t.group('177h — V225: typing outlives a redraw', () => {
    const a = first(); a.run("globalThis.box = { 'cloud-email': 'half@typed' }; officeTypedTake = () => Object.assign({}, box); globalThis.put = []; officeTypedPut = (o) => { put.push(o); }");
    tap(a, 'wall-sign-in'); a.run('put.length = 0; render()'); t.eq(J(a.run('put')), J([{ 'cloud-email': 'half@typed' }]), 'a sync or the signal coming back: put back as it was');
    a.run("put.length = 0; state.startSkipped = true; render()"); t.eq(a.run('put.length'), 0, 'another page: its own boxes'); a.run('put.length = 0; render()'); t.eq(a.run('put.length'), 1, 'the same on setup'); a.run('put.length = 0; state.wizardStep = 2; render()'); t.eq(a.run('put.length'), 0, 'page 1’s words never land on page 2');
    // From the top.
    const b = first(); b.run('globalThis.tops = 0; window.scrollTo = () => { tops++; }; render()'); t.eq(b.run('tops'), 0, 'redrawn: not moved'); tap(b, 'wall-sign-in'); t.eq(b.run('tops'), 1, 'another step: from its top');
  });

  await t.group('177i — V225: round about it', async () => {
    let a = first(); a.run("state.updateAvailable = true; state.pendingWorker = {}; state.newForm.show = false; render()"); t.eq(a.fn('updateSafeMoment')(), true, 'an update may go in on the first page'); t.includes(html(a), 'update-banner', '…which says so'); tap(a, 'wall-sign-in'); t.eq(a.fn('updateSafeMoment')(), false, 'not while signing in'); a.run("state.wallStage = 'start'; state.startSkipped = true; render()"); t.eq(a.fn('updateSafeMoment')(), false, 'nor in setup');
    a = freshApp(); a.run("state.view = 'sessions'; state.newForm.show = false; render()"); t.eq(a.fn('_planCanPrompt')(), true, 'the plan’s own pop-ups on Jobs'); a.fn('restartOnboarding')(); a.run('state.newForm.show = false'); t.eq(a.fn('_planCanPrompt')(), false, '…never over setup');
    a = first(); a.run('window.innerWidth = 1200; window.innerHeight = 800'); t.eq(a.fn('officePlain')(), false, 'no menu round the first page'); a.run('state.startSkipped = true'); t.eq(a.fn('officePlain')(), false, '…or round setup'); t.eq(a.fn('bigPage')(), '', 'and none of New job’s wide layout, though its form is open underneath'); a.run('state.onboardedV33Seen = true'); t.eq(a.fn('bigPage')(), 'new', '(which is there after)');
    const m = read('motion.js'); t.includes(m, "const el = document.querySelector(kind === 'first' ? '.start-first .patgo-logo' : '.office-logo');", 'the opening ends as the page’s own logo'); t.includes(m, "if (own) own.style.opacity = '0';", '…which waits for it'); t.eq((m.match(/if \(own[^)]*(?:\)|\.55\)) own\.style\.opacity = '';/g) || []).length, 2, '…and is shown however it ends');
    // Their jobs are on the way.
    a = freshApp(); a.run("state.view = 'sessions'; state.newForm.show = false; state.arriving = true; render()"); t.includes(html(a), 'Bringing your jobs down from the cloud…', 'signed in a moment ago: said so'); t.excludes(html(a), 'No jobs yet', '…not “No jobs yet”');
    a.run("state.cloud.status = 'signed-out'; _startArriving(5)"); await tick(620); t.eq(a.state().arriving, false, 'signed out: over'); t.includes(html(a), 'No jobs yet', '…and drawn again');
    a.run("state.arriving = true; state.cloud.status = 'signed-in'; _syncLoad = () => ({ lastPullAt: null }); render(); _startArriving(1)"); await tick(620); t.eq(a.state().arriving, true, 'nothing read yet: still waiting'); await tick(520); t.eq(a.state().arriving, false, '…but not for ever');
    a.run("state.arriving = true; _syncLoad = () => ({ lastPullAt: '2026-12-27T10:00:00Z' }); _startArriving(60)"); await tick(620); t.eq(a.state().arriving, false, 'read: over at once');
    const o = read('office.js'); t.includes(o, "state.view = 'today'; if (typeof trailForget === 'function') trailForget();", 'a computer opens on Today with no Back to a Jobs page nobody opened');
  });

  await t.group('177j — release V225', () => {
    const app = freshApp(); t.eq(J([app.run('APP_VERSION'), app.run('WELCOME_VERSION')]), J(['V225', 'V225']), 'the version, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v225';", 'cache key pat-v225');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), w = core.slice(i, core.indexOf('</ul>', i));
    t.eq((w.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(w, '<li><strong>Signing in is simpler.</strong>', '…this one'); t.includes(w, 'nothing to set up again.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V225', 'V224', 'V223']), 'three versions'); t.includes(help, 'starts with creating an account or signing in', 'V225’s line'); t.includes(help, 'Every page has the same top', 'V223’s');
  });
};
