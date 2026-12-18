/* PATGo harness — group 124: V180, the paid seat rule.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R90 (17 Dec, Peter — 8C 9A 10A). Olive (103's stand-in) is an Engineer in Big Co
   and owns One Ltd, a business of just her. The rule on the phone is worked out from the
   stored list alone; the database's own is proved in a real Postgres 16 with a Supabase
   stand-in (the whole schema.sql twice; V179's schema + the migration twice; 50 scenario
   checks each way; eighteen broken copies each caught; isolation 43a–43c).

     124a  WHO (8C 9A): own business alone + unpaid + a paid seat elsewhere → put aside.
           Paid, free, other people in it, Office elsewhere, plan not known → not.
     124b  NEW JOB: nothing to choose; it is the firm's — main already, or not heard yet.
           Paying → For: with both.
     124c  JOBS ALREADY THERE (10A): logged and locked as ever; a copy or a split is not
           made; moved into the firm, never out to the one put aside.
     124d  THE MAIN BUSINESS MOVES: a job naming none is named for the old one first —
           what goes up says so, through the real library.
     124e  THE PAGES: Business, Settings, Account, Subscription — subscribing for your own
           work beside a seat; no V180 SQL → as before; nothing nags.
     124f  the SQL in step; T1–T6; isolation 43a–43c; nothing re-made by accident.
     124g  JOINING: no paid plan → told, and one button; a paid plan → asked as before.
     124h  release: V180; cache pat-v180; What's new one line; About V180 / V179 / V178. */

'use strict';

const fs   = require('fs');
const path = require('path');
const t    = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp, withItem } = require('../fixture');
const K = require('./103-v164.js').kit;
const { O, BIG, TWO, ONE, tap, until, json } = K;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();
const PLANS = { trial: { p: 'trial', te: iso(Date.now() + 9 * DAY), la: null }, lapsed: { p: 'lapsed', te: null, la: iso(Date.now() - 20 * DAY) },
  active: { p: 'active', te: null, la: null }, comped: { p: 'comped', te: null, la: null } };

// Big Co (Engineer), One Ltd (hers). own: One Ltd's plan; x: changes to each.
const LIST = (own, x = {}) => [
  Object.assign({ id: BIG, name: 'Big Co', role: 'engineer', def: true, n: 3 }, PLANS.active, x.big),
  Object.assign({ id: ONE, name: 'One Ltd', role: 'owner', def: false, n: 1 }, own ? PLANS[own] : {}, x.one)].concat(x.more || []);

function cloud(own) {
  const srv = K.cloud();
  srv.rpc = []; srv.own = own || 'trial'; srv.oldSql = false; srv.bigMain = true; srv.role = 'engineer'; srv.invites = [];
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const p = String(url).split('?')[0].replace(/^https:\/\/[^/]+/, '');
    const m = /^\/rest\/v1\/rpc\/(\w+)$/.exec(p);
    if (!m) return base(url, init);
    srv.rpc.push({ fn: m[1], body: JSON.parse(init.body || 'null') });
    const pl = PLANS[srv.own];
    if (m[1] === 'my_businesses') return json([{ id: BIG, name: 'Big Co', role: srv.role, is_default: srv.bigMain, members: 3 },
      { id: ONE, name: 'One Ltd', role: 'owner', is_default: !srv.bigMain, members: 1 }]);
    if (m[1] === 'my_business_plans') return json([{ id: BIG, plan: 'active', trial_ends_at: null, lapsed_at: null }, { id: ONE, plan: pl.p, trial_ends_at: pl.te, lapsed_at: pl.la }]);
    const cover = { plan: 'active', trial_ends_at: null, lapsed_at: null };
    if (m[1] === 'my_billing') return json({ plan: 'active', role: 'engineer', can_manage: false, has_subscription: true, status: 'active', interval: 'year', cover });
    if (m[1] === 'my_own_billing') {
      if (srv.oldSql) return json({ code: 'PGRST202', message: 'Could not find the function public.my_own_billing without parameters in the schema cache' }, 404);
      return json({ own_business: ONE, plan: pl.p, trial_ends_at: pl.te, lapsed_at: pl.la, role: 'owner', can_manage: true, has_customer: srv.own === 'lapsed',
        has_subscription: srv.own === 'active', status: srv.own === 'active' ? 'active' : null, interval: srv.own === 'active' ? 'month' : null, period_end: iso(Date.now() + 20 * DAY), cover });
    }
    if (m[1] === 'accept_invite') return json('joined');
    return base(url, init);
  };
  srv.asked = (fn) => srv.rpc.filter(c => c.fn === fn);
  return srv;
}

async function phone(list, srv) {
  const app = K.phone(srv || cloud(), list);
  await until(() => app.run("(state.cloud && state.cloud.status) || ''") === 'signed-in');
  app.run("planNote({ plan: 'active', trial_ends_at: null, lapsed_at: null })");
  app.stop(); shut(app);
  return app;
}
function shut(app) { app.doc.body.children.slice().forEach(c => { if (c && /bulk-sheet|modal-backdrop/.test(c.className || '')) c.remove(); }); }
const sheet = (app) => app.doc.body.children.filter(c => c && /bulk-sheet/.test(c.className || '')).map(s => s.innerHTML).join('\n');
const html = K.html || ((app) => app.doc.getElementById('app').innerHTML);
const page = (app, v) => { shut(app); app.run(`state.view = '${v}'; render();`); app.stop(); return html(app); };
function job(app, id, biz) {
  app.run(`state.sessions.unshift({ id: '${id}', name: 'J', site: 'Site ${id}', clientId: '', siteId: '', engineer: 'O', prefix: '', date: '2026-12-01', startNumber: 1, items: [], locked: false${biz ? `, businessId: '${biz}'` : ''} }); state.activeId = '${id}'; save();`);
  app.stop();
}
const bizOf = (app, id) => app.run(`(state.sessions.find(s => s.id === '${id}') || {}).businessId || ''`);
function newJob(app, site) {
  app.run(`state.newForm = { name: '', site: '${site}', engineer: 'A', prefix: '', startNo: '1', show: true, clientId: '', siteId: '' };`);
  const form = page(app, 'sessions');
  app.run('createSession()'); app.stop();
  const s = app.run('JSON.stringify(activeSession() || null)');
  return { form, s: JSON.parse(s) };
}

module.exports = async function run() {

  /* ------------------------------------------------------------------ 124a */
  await t.group('124a — who: their own business, just them and not paid for, with a paid seat elsewhere (8C 9A)', async () => {
    const app = await phone(LIST('trial'));
    const set = (list) => app.run(`localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: Date.now(), list }))}); (businessAside() || {}).id || ''`);
    t.eq(set(LIST('trial')), ONE, 'a free trial doesn’t count as paid');
    t.eq(set(LIST('lapsed')), ONE, 'a plan that ended');
    t.eq(set(LIST('trial', { big: { role: 'team_leader' } })), ONE, 'a Team leader too (9A)');
    t.eq(set(LIST('active')), '', 'paying for it: both');
    t.eq(set(LIST('comped')), '', 'free (comped): both');
    t.eq(set(LIST('trial', { big: { role: 'office' } })), '', 'Office is not a paid seat');
    t.eq(set(LIST('trial', { one: { n: 2 } })), '', 'a business with someone else in it is never put aside');
    t.eq(set(LIST('')), '', 'its plan not known here: as before');
    t.eq(set([Object.assign({ id: ONE, name: 'One Ltd', role: 'owner', def: true, n: 1 }, PLANS.trial)]), '', 'working on your own: nothing changes');
    set(LIST('trial', { big: { def: false }, more: [Object.assign({ id: TWO, name: 'Other Co', role: 'engineer', def: true, n: 5 }, PLANS.active)] }));
    t.eq(app.run('businessSeatIn().id'), TWO, 'two seats: the main one speaks');
    t.eq(app.run('businessHoldable().map(b => b.id).join()'), [BIG, TWO].join(), '…and work can go to either');
  });

  /* ------------------------------------------------------------------ 124b */
  await t.group('124b — New job: no “For”; it is the firm’s (8C)', async () => {
    const a = await phone(LIST('trial'));
    let r = newJob(a, 'N1');
    t.ok(r.form.includes('id="nf-site"') || r.form.includes('New job'), 'set-up: the form is up');
    t.excludes(r.form, 'id="nf-business"', 'nothing to choose');
    t.eq(r.s.site, 'N1', 'the job starts');
    t.notOk('businessId' in r.s, '…the main business’s, Big Co (named by none, as ever)');
    // The cloud has moved the main business; this phone hasn't heard.
    const b = await phone(LIST('trial', { big: { def: false }, one: { def: true } }));
    r = newJob(b, 'N2');
    t.excludes(r.form, 'id="nf-business"', 'own still main here: nothing to choose either');
    t.eq(r.s.businessId, BIG, '…and the job names Big Co');
    t.eq(b.run('businessNewJobTarget()'), BIG, 'its shared lists and rules are Big Co’s');
    t.eq(b.run('businessForInitial()'), BIG, '…and the plan asked about is Big Co’s');
    t.eq(b.run(`localStorage.getItem(LAST_BUSINESS_KEY)`), null, 'not remembered as a choice');
    // Paying: as before.
    const c = await phone(LIST('active'));
    r = newJob(c, 'N3');
    t.ok(r.form.includes('id="nf-business"') && r.form.includes('One Ltd</option>') && r.form.includes('Big Co (Engineer)</option>'), 'paying for their own: For, with both');
    // Office elsewhere, own on trial: as before.
    const d = await phone(LIST('trial', { big: { role: 'office', def: false }, one: { def: true } }));
    r = newJob(d, 'N4');
    t.notOk('businessId' in r.s, 'Office: a new job is their own business’s, unnamed');
  });

  /* ------------------------------------------------------------------ 124c */
  await t.group('124c — jobs already there carry on; nothing new is made from them (10A)', async () => {
    const a = await phone(LIST('trial'));
    job(a, 'mine', ONE); job(a, 'firm', '');
    a.run("state.activeId = 'mine'; state.editForm = null");   // (a blank form reads as unsaved changes)
    withItem(a, { assetNo: 'A1' }); withItem(a, { assetNo: 'A2' });
    t.eq(a.run("activeSession().items.length"), 2, 'their own job is still logged');
    for (const [fn, what] of [['openDupJob()', 'Duplicate'], ['state.selectedIndices = [0]; openMoveJob()', 'Move to a new job']]) {
      shut(a); a.run('state.dupJob = null; state.moveJob = null;'); a.run(fn);
      t.ok(sheet(a).includes('New jobs are for Big Co') && sheet(a).includes('You can still open, finish and export it'), `${what}: said`);
      t.ok(a.run('!state.dupJob && !state.moveJob'), `…and not begun`);
    }
    // A sheet already open when the plan ended.
    const n = a.run('state.sessions.length');
    a.run("state.moveJob = { step: 'confirm', from: 'mine', ids: [activeSession().items[0].id], client: 'C', site: 'S' }; moveItemsToNewJob();");
    await a.run("(state.dupJob = { step: 'confirm', from: 'mine', client: 'C', site: 'S', client0: '', site0: '' }, Promise.resolve(duplicateJob()))");
    t.eq(a.run('state.sessions.length'), n, 'the last step stops too');
    shut(a); a.run("state.dupJob = null; state.moveJob = null; state.activeId = 'firm'");
    withItem(a, { assetNo: 'F1' }); a.run('openDupJob()');
    t.ok(a.run('!!state.dupJob') && !sheet(a).includes('New jobs are for'), 'the firm’s job: copied as ever');
    a.run('state.dupJob = null');
    // Moving.
    t.eq(a.run(`businessMoveTargets('${BIG}').length`), 0, 'a firm’s job can’t be moved to the one put aside');
    t.eq(a.run(`businessMoveTargets('${ONE}').map(b => b.id).join()`), BIG, 'their own can be moved into the firm');
    const card = (id) => a.run(`businessJobCardHTML(state.sessions.find(s => s.id === '${id}'))`);
    t.ok(card('mine').includes('One Ltd') && card('mine').includes('Change…'), 'their own job says whose it is, with Change');
    t.eq(card('firm'), '', 'the firm’s job: nothing to say');
    // Own plan ended: the line and the sheet say what to do.
    const b = await phone(LIST('lapsed'));
    job(b, 'mine', ONE);
    t.includes(b.run('planJobLineText(activeSession())'), 'your own work needs its own plan (Account & Sync → Account)', 'the plan ended: the job’s line');
    b.run('planGate(activeSession())');
    t.ok(sheet(b).includes('until you subscribe for your own work') && sheet(b).includes('See plans') && !sheet(b).includes('Business page'), '…and the sheet, with See plans');
    t.eq(b.run('planNagBusiness()'), null, 'nothing on the Jobs list about a business put aside');
  });

  /* ------------------------------------------------------------------ 124d */
  await t.group('124d — the main business moves: an unsent job keeps the business it was made for', async () => {
    const srv = cloud('trial'); srv.bigMain = true;
    const a = await phone(LIST('trial', { big: { def: false }, one: { def: true } }), srv);
    job(a, 'old1', ''); job(a, 'old2', BIG);
    a.run("state.sessions.unshift({ id: 'ex', name: 'E', site: 'E', items: [], date: '2026-12-01', [DEMO_SESSION_FLAG]: true })");
    await a.run(`cloudClient().then(c => businessRead(c, '${O.id}'))`); a.stop();
    t.eq(a.run('businessDefault().id'), BIG, 'set-up: Big Co is the main one now');
    t.eq(bizOf(a, 'old1'), ONE, 'a job naming none is named for One Ltd');
    t.eq(bizOf(a, 'old2'), BIG, 'one naming a business is left');
    t.eq(bizOf(a, 'ex'), '', 'the example job is left');
    t.ok(Array.from({ length: a.storage.length }, (_, i) => a.storage.key(i)).some(k => k !== 'pat:businesses' && String(a.storage.getItem(k)).includes('old1') && String(a.storage.getItem(k)).includes(ONE)), '…and it is saved');
    t.eq(a.run("_syncJobBusiness(state.sessions.find(s => s.id === 'old1'))"), ONE, 'what goes up names One Ltd, never Big Co');
    t.eq(a.run("_syncJobBusiness(state.sessions.find(s => s.id === 'old2'))"), BIG, '…and Big Co’s, Big Co');
    // Nothing moved: nothing touched.
    job(a, 'new1', '');
    await a.run(`cloudClient().then(c => businessRead(c, '${O.id}'))`); a.stop();
    t.eq(bizOf(a, 'new1'), '', 'the same main business: left alone');
    // Left the old main altogether: the departures' business, not this.
    t.eq(a.run(`_bizMainMoved([{ id: '${TWO}', def: true }], [{ id: '${BIG}', def: true }])`), 0, 'a business left is not this step’s');
  });

  /* ------------------------------------------------------------------ 124e */
  await t.group('124e — Business, Settings, Account and Subscription; paying for your own work beside a seat', async () => {
    const srv = cloud('trial');
    const a = await phone(LIST('trial'), srv);
    let h = page(a, 'cloudBusiness');
    t.ok(h.includes('Big Co') && !h.includes('One Ltd'), 'Business page: the firm only');
    t.ok(h.includes('Every new job you start is theirs.') && !h.includes('unless you choose another'), '…and no choice is spoken of');
    t.eq(a.run('businessRowStatus()'), 'Big Co', '…and its row doesn’t count the other');
    t.notOk(a.run("settingsPageVisible('cloudSubscription')"), 'Settings: no Subscription row');
    t.ok(a.run("settingsPageVisible('cloudAccount') && settingsPageVisible('cloudBusiness')"), '…the rest are there');
    h = page(a, 'cloudAccount');
    t.ok(h.includes('Want PATGo for your own work too?') && h.includes('You work for Big Co on their paid seat'), 'Account: the way to a plan of their own');
    t.ok(h.includes('Big Co&rsquo;s</strong> &middot; your seat is paid for by them') && !h.includes('id="cloud-plan-open"'), '…and whose plan covers them');
    tap(a, 'settings-page', 'cloudSubscription');
    await until(() => a.run('!!(state.billing && state.billing.info && !state.billing.reading)')); a.stop();
    h = html(a);
    t.eq(srv.asked('my_own_billing').length >= 1 && srv.asked('my_billing').length === 0, true, 'their own business’s plan is read');
    t.ok(h.includes('PATGo for your own work') && h.includes('Your jobs for Big Co are covered by your seat there.') && h.includes('£6 a month or £60 a year'), 'Subscription: what it is for, and the price');
    t.includes(h, 'You keep the rest of your free days', '…the trial’s days kept');
    t.includes(h, 'data-action="billing-subscribe"', '…with Subscribe');
    t.eq(a.run('state.cloud.plan'), 'active', 'the account is still covered by the seat');
    tap(a, 'billing-subscribe');
    t.ok(sheet(a).includes('£6 a month') && !sheet(a).includes('seat'), 'the prices: their own, no seats in them');
    // Paid: both, and the page looks after their own.
    srv.own = 'active';
    await a.run('billingRead()'); a.stop();
    t.eq(a.run('businessAside()'), null, 'paid: no longer put aside, at once');
    t.ok(a.run("settingsPageVisible('cloudSubscription')"), '…the Subscription row is back');
    shut(a); h = page(a, 'cloudSubscription');
    t.ok(h.includes('Monthly — £6 a month') && h.includes('data-action="billing-manage"') && h.includes('This is for your own work.'), '…Manage billing for their own');
    t.ok(page(a, 'cloudBusiness').includes('One Ltd'), '…and One Ltd is on the Business page');
    t.excludes(page(a, 'cloudAccount'), 'Want PATGo for your own work too?', '…the offer gone');
    // Ended.
    srv.own = 'lapsed';
    await a.run('billingRead()'); a.stop();
    h = page(a, 'cloudSubscription');
    t.ok(h.includes('PATGo for your own work') && h.includes('data-action="billing-manage"') && !h.includes('free days'), 'ended: the offer, and past invoices');
    // A project without the V180 SQL.
    const old = cloud('trial'); old.oldSql = true;
    const b = await phone(LIST('trial'), old);
    await b.run('billingRead()'); b.stop();
    t.ok(old.asked('my_billing').length >= 1 && page(b, 'cloudSubscription').includes('Your business’s owner looks after its plan.'), 'no V180 SQL: the main business’s plan, as before');
    // Solo: exactly the one read.
    const solo = cloud('trial');
    const c = await phone([Object.assign({ id: ONE, name: 'One Ltd', role: 'owner', def: true, n: 1 }, PLANS.trial)], solo);
    await c.run('billingRead()'); c.stop();
    t.eq(solo.asked('my_own_billing').length, 0, 'on your own: the one read, as before');
    t.excludes(page(c, 'cloudAccount'), 'cloud-own-work', '…and no offer');
    t.includes(a.run("businessTeamError({ message: 'patgo_main_aside' })"), 'needs its own PATGo plan before it can be your main one', 'an older phone’s Make main: said plainly');
  });

  /* ------------------------------------------------------------------ 124f */
  await t.group('124f — the SQL in step; T1–T6; isolation 43a–43c', () => {
    const mig = read('supabase/v180-paid-seat.sql'), end = '-- ================================================================ end V180\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V180\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 8000, 'the migration has its definitions');
    t.ok(read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets them byte for byte, as schema.sql’s last section');
    t.includes(block, "x.plan not in ('active', 'comped')", 'a trial doesn’t count as paid');
    t.includes(block, "raise exception 'patgo_plan_locked: a new job for your own business", '⚠ refused with V143’s word: older phones hold back that business only');
    t.includes(block, 'if exists (select 1 from public.sessions s where s.user_id = new.user_id and s.id = new.id) then return new; end if;', 'a job already there is never refused');
    t.includes(block, "if not ok and tg_table_name = 'records' then", 'settings: while any of their businesses may upload');
    t.includes(block, 'where m.user_id = u and m.org_id = public._billing_org(u)', 'payments: the same business the page shows');
    t.excludes(block, 'delete from', 'nothing is deleted');
    for (let n = 1; n <= 7; n++) t.ok(new RegExp('^select ' + n + ", '", 'm').test(mig), `self-check T${n}`);
    t.includes(block, "if not ok and tg_table_name = 'records' and tg_op = 'UPDATE' then\n    ok := coalesce(current_setting('patgo.lists_follow', true), '')", 'V180.1: an ended plan of their own never stops someone leaving');
    const isoT = read('supabase/isolation-test.sql');
    for (const k of ['43a', '43b', '43c', '43d']) t.includes(isoT, `['${k}|`, `isolation ${k}`);
    // The phone's rule and the database's are the same words.
    t.includes(read('business.js'), "const _BIZ_PAID_FOR = ['active', 'comped'];", 'the phone’s list of paid plans is the database’s');
  });

  /* ------------------------------------------------------------------ 124g */
  await t.group('124g — joining: told before, one button; someone who pays is asked as before', async () => {
    const solo = (p) => [Object.assign({ id: ONE, name: 'One Ltd', role: 'owner', def: true, n: 1 }, p ? PLANS[p] : {})];
    const join = async (p, role) => {
      const srv = cloud(p || 'trial'); const a = await phone(solo(p), srv);
      a.run(`_bizInv = null; businessMyInvites = () => [{ id: '${TWO}', orgName: 'Big Co', role: '${role || 'engineer'}', by: 'Tom', until: '' }]; businessJoinStart('${TWO}')`);
      return { a, srv, s: sheet(a) };
    };
    const { a, srv, s } = await join('trial');
    t.ok(s.includes('Every new job you start will be Big Co’s') && s.includes('can see those jobs') && s.includes('only you can see them'), 'what changes and what stays theirs');
    t.ok(s.includes('£6 a month or £60 a year') && s.includes('Big Co pays, not you'), '…who pays, and the way to have both');
    t.excludes(s, 'main business', 'no main-business question');
    const ok = a.doc.body.children.filter(c => c && /bulk-sheet/.test(c.className || '')).length;
    t.eq(ok, 1, 'one sheet');
    const go = a.doc.getElementById('confirm-sheet-yes');
    if (go.click) go.click(); else go.dispatchEvent({ type: 'click' });
    await until(() => srv.asked('accept_invite').length > 0); a.stop();
    t.eq(J(srv.asked('accept_invite')[0].body), J({ i: TWO, make_main: true }), 'Join: Big Co is the main one');
    t.includes((await join('active')).s, 'Make Big Co your main business?', 'paying for their own: asked, as before');
    t.includes((await join('')).s, 'Make Big Co your main business?', 'plan not known: asked, as before');
    t.includes((await join('trial', 'office')).s, 'You’ll join as Office', 'Office: as before');
    // The Owner inviting is told.
    const own = await phone([Object.assign({ id: BIG, name: 'Big Co', role: 'owner', def: true, n: 3 }, PLANS.active)]);
    own.run(`openNameSheet = (o) => { window.__b = o.blurb; }; _bizInviteName('${BIG}', 'engineer', '')`);
    t.includes(own.run('window.__b'), 'Their new jobs will all be yours, unless they pay for their own PATGo too.', 'inviting: said');
    own.run(`_bizInviteName('${BIG}', 'office', '')`);
    t.excludes(own.run('window.__b'), 'Their new jobs', '…not for Office');
  });

  /* ------------------------------------------------------------------ 124h */
  await t.group('124h — release: V180, cache pat-v180, What’s new one line, About V180 / V179 / V178', () => {
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION'), 'V180', 'APP_VERSION V180');
    t.eq(rel.run('WELCOME_VERSION'), 'V180', 'What’s new rolled (a feature release)');
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v180';", 'cache key pat-v180');
    const core = read('render-core.js'), at = core.indexOf('<ul class="welcome-list sheet-scroll">');
    const copy = core.slice(at, core.indexOf('</ul>', at));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line');
    t.includes(copy, '<li><strong>Working for a business on PATGo?</strong>', '…the paid seat rule');
    t.includes(copy, 'Working on your own, nothing changes.</li>', '…and who it isn’t for');
    const help = read('render-help.js');
    const x = help.indexOf('<p><strong>V180</strong>'), y = help.indexOf('<p><strong>V179</strong>'), z = help.indexOf('<p><strong>V178</strong>');
    t.ok(x > -1 && y > x && z > y, 'About: V180, V179, V178');
    t.eq((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).length, 3, 'About: three versions');
    t.includes(help, 'An Engineer or Team leader works for the business that pays for their seat', 'About: V180’s line');
    const none = freshApp({ skip: ['business.js'], tolerateLoadErrors: true });
    let drew = '';
    try {
      drew = none.run("state.newForm = { name: '', site: 'S1', engineer: 'A', prefix: '', startNo: '1', show: true, clientId: '', siteId: '' }; createSession(); state.form.itemType = 'Odd'; state.form.location = 'X'; passClicked(); openDupJob(); state.dupJob = null; state.view = 'cloudSubscription'; render(); String(activeSession().items.length)");
    } catch (e) { drew = 'threw ' + e.message; }
    t.eq(drew, '1', 'without business.js: jobs, copies and the Subscription page as before');
  });
};
