/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   139 — V194: Planned jobs, Certificates, Recently deleted and Cloud storage laid out wide (R101 8A).
     139a  who gets them: room and person, as the Jobs table; phones and Engineers keep theirs.
     139b  Planned jobs: the order, the filter, what each row says, safe text.
     139c  the plan beside it: opens, keeps its words, asks before it is lost, saves, cancels.
     139d  Certificates: the table, what each says, the open one beside it and what opens over it.
     139e  Recently deleted: the table, one business at a time, its buttons.
     139f  Cloud storage: a business's (look only, the job beside it) and your own (Select, Photos).
     139g  release V194: What's new, About, cache; no SQL, no new script; without office.js.
   ⚠ CANNOT PROVE: how it looks, or that a box keeps its cursor through a repaint. Real Chrome did
   both, 1440 to 700 wide, light and dark, Standard and Larger text. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp, confirmSheet } = require('../fixture');
const { tap, until, seedBig, html, json, O, ED, TOM, BIG, ONE } = require('./103-v164.js').kit;
const A = require('./130-v185.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const biz = (id, role, n, o) => ({ id, name: { [BIG]: 'Big Co', [ONE]: 'One Ltd' }[id], role, def: false, n, p: 'active', ...o });
const TEAM = [biz(BIG, 'owner', 3, { def: true })], BOTH = [biz(BIG, 'owner', 3, { def: true }), biz(ONE, 'owner', 1)], SOLO = [biz(ONE, 'owner', 1, { def: true })];
const day = A.day, id = A.id;
const el = (app, k) => app.doc.getElementById(k);
const size = (app, w, h) => app.run(`window.innerWidth = ${w}; window.innerHeight = ${h};`);

// 130's team and cloud, with answers of the test's own for the pages it hasn't got.
function world(planned, list, answers) {
  const srv = A.cloud(planned, []);
  seedBig(srv);
  const base = srv.fetchImpl, more = Object.assign({
    my_businesses: () => list.map(b => ({ id: b.id, name: b.name, role: b.role, is_default: !!b.def, members: b.n })),
    my_business_plans: () => list.map(b => ({ id: b.id, plan: b.p })) }, answers);
  srv.asked = [];
  srv.fetchImpl = async (url, init = {}) => {
    const fn = (/\/rpc\/(\w+)/.exec(String(url)) || [])[1];
    if (fn && more[fn]) { const b = init.body ? JSON.parse(init.body) : {}; srv.asked.push({ fn, b }); return json(more[fn](b)); }
    return base(url, init);
  };
  return srv;
}
async function dev(w, h, list, srv) {
  const app = await A.phone(srv, list);
  size(app, w, h);
  app.run("_office = null; state.view = 'sessions'; state.jobsTab = 'phone'; render();");
  return app;
}
const area = (app, k) => { const e = el(app, k); return (e && e.innerHTML) || html(app); };
const cells = (h, action) => (h.match(new RegExp(`<tr class="oj-row[^>]*data-action="${action}" data-arg="[^"]+"`, 'g')) || []).map(x => x.match(/data-arg="([^"]+)"/)[1]);
const P = (n, x) => A.row(n, x);
const PLANS = () => [P(1, { d: day(3) }), P(2, { d: day(-2), n: 'Gate code' }), P(3, { u: undefined, d: day(5), f: '1200' }), P(4, { d: '2026-12-17', st: '2026-12-19T09:00:00+00:00' }),
  P(5, { d: undefined }), P(6, { d: day(3), s: 'Annexe', u: TOM }), P(7, { d: '2026-12-01', st: '2026-12-20T09:00:00+00:00' }), P(8, { u: undefined, d: day(1) })];
async function planned(w, h, rows, list) {
  const srv = world(rows || PLANS(), list || TEAM), app = await dev(w || 1440, h || 900, list || TEAM, srv);
  tap(app, 'office-go', 'planned');
  await until(() => app.run('_assignOf(assignOrg()).ok')); await tick(2);
  app.run('render()');
  return app;
}
const order = (app) => (area(app, 'assign-area').match(/<tr class="oj-row[^>]*data-arg="[^"]+"/g) || []).map(x => Number(x.slice(-13, -1)));
const sheets = (app) => app.doc.body.children.filter(c => c.classList.contains('bulk-sheet')).length;
const dock = (app) => app.run('_dock ? JSON.stringify([_dock.view, _dock.key, _dock.label]) : ""');
const asks = (app) => app.doc.body.children.some(c => /Leave without saving\?/.test(c.innerHTML));

module.exports = async function () {
  await t.group('139a — who gets the wide pages: whoever runs a business, where there is room', async () => {
    const wide = async (w, h, list) => { const app = await dev(w, h, list, world([], list)); return app.fn('officeWide')(); };
    t.deepEq([await wide(1440, 900, TEAM), await wide(820, 1180, TEAM), await wide(1440, 900, SOLO)], [true, true, true], 'a computer, an upright tablet, a sole trader');
    t.deepEq([await wide(390, 844, TEAM), await wide(390, 844, [biz(BIG, 'office', 3, { def: true })]), await wide(1440, 900, [biz(BIG, 'engineer', 3, { def: true })])], [false, false, false], 'not a phone, not the Office’s phone, not an Engineer');
    const app = await planned();
    t.includes(html(app), 'id="assign-table"', 'Planned jobs is a table'); t.excludes(html(app), 'header-row', '…with a title, not the phone’s bar'); t.excludes(html(app), 'data-action="assign-back"', '…and no Back: the menu is there');
    app.run("state.view = 'entry'"); t.eq(app.fn('officeWide')(), false, 'the testing screen is never wide');
    const ph = await planned(390, 844, PLANS(), [biz(BIG, 'office', 3, { def: true })]);
    t.excludes(html(ph), 'oj-table', 'the Office’s phone: cards'); t.includes(html(ph), 'data-action="assign-back"', '…with Back');
    tap(app, 'office-go', 'retests'); t.includes(html(app), '<h1 class="h1" id="screen-title" tabindex="-1">Retests</h1>', 'Retests has the same heading'); t.excludes(html(app), 'data-action="retests-back"', '…and no Back');
  });

  await t.group('139b — Planned jobs: nobody on it first, then the soonest, then started; the filter; each row', async () => {
    const app = await planned(), h = html(app);
    t.deepEq(order(app), [8, 3, 2, 6, 1, 5, 7, 4], 'to assign, soonest first; not started, soonest first, one place together, any day last; started, latest first');
    t.eq(app.run('_assignSumText(assignOrg())'), '2 with nobody on them, 4 not started, 2 started', 'the counts beside the title');
    t.includes(h, '<b class="fail-text">Nobody yet</b>', 'nobody on it'); t.eq((h.match(/office-chip is-bad">To assign/g) || []).length, 2, '…To assign');
    t.eq((h.match(/office-chip is-warn">Not started/g) || []).length, 1, 'only the late one is amber'); t.eq((h.match(/Date has passed/g) || []).length, 1, '…and says why');
    t.includes(h, 'From 1200', 'the first number'); t.includes(h, 'Has a note', 'a note'); t.includes(h, '<td class="oj-date">Any day</td>', 'no date');
    t.eq((h.match(/data-action="assign-job"/g) || []).length, 4, 'started ones open the job (the row and its name)'); t.includes(h, 'office-chip is-good">Started</span><div class="oj-sub">19/12/2026', '…and say when');
    const f = (k) => { tap(app, 'assign-filter', k); return order(app); };
    t.deepEq(f('none'), [8, 3], 'To assign'); t.deepEq(f('wait'), [2, 6, 1, 5], 'Not started'); t.deepEq(f('done'), [7, 4], 'Started'); t.eq(f('done').length, 8, '…again: off'); f('done'); t.eq(f('').length, 8, 'All');
    f('none'); tap(app, 'office-go', 'jobs'); tap(app, 'office-go', 'planned'); t.eq(order(app).length, 8, 'opened again: everything');
    const none = await planned(1440, 900, [P(1, {})]); tap(none, 'assign-filter', 'done'); t.includes(area(none, 'assign-area'), 'id="assign-none"', 'nothing like that: said');
    const empty = await planned(1440, 900, []); t.includes(html(empty), 'id="assign-empty"', 'nothing planned at all: said'); t.excludes(html(empty), 'oj-table', '…no empty table');
    const odd = await planned(1440, 900, [P(1, { s: '<img src=x>', c: '<i>c', f: '<i>f' })]); t.excludes(html(odd), '<img src=x', 'a name is text'); t.excludes(html(odd), '<i>', '…every one');
  });

  await t.group('139c — the plan beside the table: opens, keeps its words, asks before it is lost, saves, cancels', async () => {
    const app = await planned();
    tap(app, 'assign-edit', id(1));
    t.eq(dock(app), J(['plannedJobs', id(1), 'Change planned job']), 'it opens beside the table'); t.eq(sheets(app), 0, '…not as a sheet'); t.includes(html(app), 'id="office-dock-slot"', '…in its place on the page');
    t.ok(app.run("_dock.el.parentNode === document.getElementById('office-dock-slot')"), '…and is in it'); t.eq((html(app).match(/oj-row is-sel/g) || []).length, 1, 'its row is marked'); t.ok(new RegExp('is-sel" data-action="assign-edit" data-arg="' + id(1)).test(html(app)), '…that one');
    t.eq(app.run("_dock.el.getAttribute('aria-modal')"), null, 'it doesn’t say the rest of the page is shut off');
    const box = el(app, 'as-note'); box.value = 'Typed';
    app.run('was_ = _dock.el; render()');
    t.ok(app.run("_dock.el === was_ && was_.parentNode === document.getElementById('office-dock-slot')"), 'a repaint moves the same boxes into the new page'); t.eq(app.run("_assignSheet.typed()"), true, '…so what was typed is still there');

    tap(app, 'assign-edit', id(2)); t.ok(asks(app), 'another row asks first'); t.eq(JSON.parse(dock(app))[1], id(1), '…and nothing has moved');
    el(app, 'confirm-sheet-no').click(); t.eq(JSON.parse(dock(app))[1], id(1), 'Keep editing');
    tap(app, 'office-go', 'certs'); t.ok(asks(app), 'the menu asks'); t.eq(app.state().view, 'plannedJobs', '…first'); el(app, 'confirm-sheet-no').click();
    t.eq(app.fn('officeKey')({ key: 'Escape' }), true, 'Esc'); t.ok(asks(app), '…asks too'); el(app, 'confirm-sheet-no').click();
    tap(app, 'office-dock-close'); t.ok(asks(app), 'and a click on the table behind it, on a tablet'); el(app, 'confirm-sheet-no').click();
    el(app, 'assign-close').click(); t.ok(asks(app), 'and its cross'); el(app, 'confirm-sheet-yes').click(); t.eq(dock(app), '', 'Leave it: shut'); t.eq(app.run('_assignSheet'), null, '…and let go'); t.excludes(html(app), 'office-dock-slot', '…off the page');

    tap(app, 'assign-edit', id(1)); tap(app, 'assign-edit', id(2)); t.eq(JSON.parse(dock(app))[1], id(2), 'nothing typed: straight to the next'); t.eq(el(app, 'as-note').value === undefined, false, '…with its own boxes');
    t.eq((html(app).match(/id="office-dock-slot"/g) || []).length, 1, 'only ever one'); app.run('was_ = _dock.el'); tap(app, 'assign-edit', id(2)); t.ok(app.run('_dock.el === was_'), 'the same row again: left as it is');
    tap(app, 'assign-edit', ''); t.eq(JSON.parse(dock(app))[1], 'new', 'Plan a job is beside it too'); el(app, 'as-who-' + ED).checked = true; t.eq(app.run('_assignSheet.typed()'), true, 'a tick counts as typing'); el(app, 'as-who-' + ED).checked = false; t.eq(app.run('_assignSheet.typed()'), false, '…taken off again, it doesn’t');
    tap(app, 'office-go', 'settings'); t.eq(dock(app) + app.run('_assignSheet'), 'null', 'another page: shut');

    // saving, cancelling
    tap(app, 'office-go', 'planned'); await until(() => app.run('!_assignOf(assignOrg()).loading')); app.srv.saved.set(id(1), P(1, {}));
    tap(app, 'assign-edit', id(1));
    A.fill(app, { who: ED, client: 'Acme Ltd', site: 'New Place', date: day(4) }); t.eq(await app.fn('assignSave')(), true, 'saved'); await tick(3);
    t.eq(dock(app), '', '…and shut'); t.includes(area(app, 'assign-area'), 'New Place', '…the table has it');
    tap(app, 'assign-edit', id(2)); el(app, 'as-cancel').click(); t.eq(JSON.parse(dock(app))[1], id(2), 'Cancel asks, with the plan still open'); el(app, 'confirm-sheet-no').click(); t.eq(JSON.parse(dock(app))[1], id(2), 'Keep it: still there');
    el(app, 'as-cancel').click(); el(app, 'confirm-sheet-yes').click(); await until(() => !order(app).includes(2)); t.eq(dock(app), '', 'cancelled: shut'); t.ok(!order(app).includes(2), '…and off the table');

    // a started one, and the job beside the table
    tap(app, 'assign-edit', id(1)); el(app, 'as-note').value = 'x'; tap(app, 'assign-job', id(4)); t.ok(asks(app), 'a started job asks before taking its place'); el(app, 'confirm-sheet-yes').click(); await tick(3);
    t.ok(app.state().cloudLook && app.state().cloudLook.panel, 'the job so far, beside the table'); t.includes(html(app), 'id="office-side"', '…on the page'); t.eq(dock(app), '', '…in the plan’s place'); t.ok(new RegExp('is-sel" data-action="assign-job" data-arg="' + id(4)).test(html(app)), '…its row marked');
    tap(app, 'assign-edit', id(1)); t.ok(!app.state().cloudLook && dock(app), 'and a plan takes the job’s');

    // no room any more
    el(app, 'as-site').value = 'Half typed'; app.run('was_ = _dock.el'); size(app, 390, 844); app.run('render()');
    t.eq(dock(app), '', 'a window made narrow'); t.eq(sheets(app), 1, '…it is a sheet'); t.ok(app.run("was_.parentNode === document.body && was_.getAttribute('aria-modal') === 'true'"), '…the same one, its words in it');
    el(app, 'assign-close').click(); t.eq(sheets(app) + String(app.run('_assignSheet')), '0null', '…and its cross shuts it as a sheet’s does');

    const gone = await planned(); tap(gone, 'assign-edit', id(1)); el(gone, 'as-note').value = 'x'; gone.run("state.view = 'entry'; render()");
    t.eq(sheets(gone) + dock(gone) + gone.run('_assignSheet'), '0null', 'on to the testing screen: it is shut, never a sheet over it');
    const pick = await planned(1440, 900, PLANS(), BOTH); tap(pick, 'assign-edit', id(1)); el(pick, 'as-note').value = 'x'; tap(pick, 'office-pick', ONE);
    t.ok(asks(pick), 'another business asks first'); t.eq(pick.fn('officeOrg')(), BIG, '…before anything changes'); el(pick, 'confirm-sheet-yes').click(); t.eq(pick.fn('officeOrg')(), ONE, 'Leave it: changed');

    const from = await planned(); tap(from, 'office-go', 'today'); from.run(`assignEdit('')`); t.eq(sheets(from) + dock(from), '1', 'Plan a job from Today is still a sheet');
  });

  await t.group('139d — Certificates: the table, what each says; the open one beside it, and what opens over it', async () => {
    const comb = { id: 'c-a', no: '1039', site: 'Acme — HQ', sign: 'business', at: '2026-12-06T10:00:00Z', made: '2026-12-06T10:00:00Z', by: 'Olive', role: 'owner', jobs: [[ED, 'K1', 'Eddie', '2026-12-04'], [O.id, 'K2', 'Olive', '2026-12-05']] };
    const srv = world([], BOTH, { certs_combined: () => ({ stamp: 'c', more: false, rows: [comb] }) });
    const add = (u, j, d, x) => srv.add(u, BIG, j, Object.assign({ site: 'Acme — HQ', date: d, engineer: 'Eddie', items: [{ id: 'a', result: 'pass' }], locked: true, lockedAt: d + 'T16:00:00.000Z' }, x));
    add(ED, 'K1', '2026-12-04'); add(O.id, 'K2', '2026-12-05', { engineer: 'Olive' });
    add(ED, 'K3', '2026-12-18', { certNo: '1042', reportAt: '2026-12-18T17:00:00.000Z' }); add(ED, 'K4', '2026-12-17', { certNo: '1041', reportAt: '2026-12-17T17:00:00.000Z', correctedAt: '2026-12-18T10:00:00.000Z' });
    add(ED, 'K5', '2026-12-16', { certNo: '<i>1040' });
    const app = await dev(1440, 900, BOTH, srv);
    tap(app, 'office-go', 'certs'); await until(() => app.run('(() => { const m = certsModel(); return m.status.ok && m.comb && m.comb.ok; })()')); await tick(2); app.run('render()');
    const h = html(app), keys = cells(h, 'certs-tap');
    t.includes(h, 'id="certs-table"', 'a table'); t.excludes(h, 'certs-card', '…no cards'); t.excludes(h, 'cloud-month', '…nor months: the dates are in a column'); t.excludes(h, '<i>1040', 'a number is text');
    const st = (x) => { const s = app.fn('certsStatus')(x); return [s.words, s.cls, s.sub]; };
    t.deepEq(st({ kind: 'job', made: 'x', changed: '' }), ['Sent', '', ''], 'sent'); t.deepEq(st({ kind: 'job', made: '', changed: '' }), ['', '', ''], 'a number and no time: nothing is claimed');
    t.deepEq(st({ kind: 'job', made: 'x', changed: 'Corrected since' }), ['Changed since', 'is-warn', ''], 'corrected'); t.eq(st({ kind: 'job', made: 'x', changed: 'Locked after this was made, so it may have changed' })[0], 'May have changed', 'only perhaps');
    t.deepEq(st({ kind: 'combined', jobs: [1, 2], made: 'x', changed: '' }), ['Combined, 2 jobs', 'is-accent', ''], 'combined'); t.eq(st({ kind: 'combined', jobs: [1, 2], made: '', changed: '' })[2], 'Not sent yet', '…not sent'); t.deepEq(st({ kind: 'combined', jobs: [1, 2], made: 'x', changed: 'Changed since' }), ['Changed since', 'is-warn', 'Combined, 2 jobs'], '…changed');
    t.includes(h, '04/12/2026 to 05/12/2026', 'first to last'); t.includes(h, 'Eddie, Olive', 'everyone on it');

    const k4 = keys.find(k => k.endsWith('K4')), k3 = keys.find(k => k.endsWith('K3'));
    tap(app, 'certs-tap', k4); t.eq(dock(app), J(['certificates', k4, 'Certificate']), 'opens beside the table'); t.eq(sheets(app), 0, '…not a sheet');
    t.includes(area(app, 'cert-body'), 'Corrected since this was made.', 'what changed, at the top'); t.ok(/id="cert-again" data-cert="again" >/.test(area(app, 'cert-foot')), 'Make it again');
    tap(app, 'certs-tap', k3); t.eq(JSON.parse(dock(app))[1], k3, 'another takes its place'); t.excludes(area(app, 'cert-body'), 'cert-warn', '…nothing changed there, no warning');
    app.run('was_ = _certSheet'); tap(app, 'certs-tap', k3); t.ok(app.run('_certSheet === was_'), 'the same again: left alone');
    app.run('certsJob(certsModel().byKey.get(_certSheet.key).job.key)'); t.ok(app.state().cloudLook && !app.state().cloudLook.panel, 'its job opens over it, as a sheet'); t.eq(JSON.parse(dock(app))[1], k3, '…and the certificate stays'); app.run("cloudLookClose(); document.body.children.slice().forEach(c => c.remove())");
    let made = null; app.sandbox.produceCloudReport = async (l) => { made = l.id; }; await app.fn('certsAgain')(); t.eq(made, 'K3', 'Make it again makes it'); t.eq(JSON.parse(dock(app))[1], k3, '…and it stays beside the table'); t.eq(app.run('_certSheet.busy'), false, '…ready again');
    app.run('_certSheet.busy = true'); tap(app, 'certs-tap', k4); t.eq(JSON.parse(dock(app))[1], k3, 'not while one is being made'); app.run('_certSheet.busy = false');
    el(app, 'cert-close').click(); t.eq(dock(app) + app.run('_certSheet'), 'null', 'its cross'); t.excludes(html(app), 'office-dock-slot', '…off the page');
    const n = app.srv.asked.length; app.fn('certsSearch')('1042'); t.deepEq(cells(area(app, 'certs-area'), 'certs-tap'), [k3], 'the search is the same'); t.eq(app.srv.asked.length, n, '…and asks the cloud nothing');
    app.run('certsSearch(""); _certsState().shown = 2; certsPaint()'); t.eq(cells(area(app, 'certs-area'), 'certs-tap').length, 2, 'so many at a time'); t.includes(area(app, 'certs-area'), 'id="certs-more"', '…and Show more');
  });

  await t.group('139e — Recently deleted: a table; one business at a time; its buttons', async () => {
    const b = (n, org, x) => Object.assign({ n, id: 'b' + n, user_id: ED, org_id: org, org_name: org === BIG ? 'Big Co' : 'One Ltd', site: 'Acme — Unit ' + n, job_date: '2026-12-15', engineer: 'Eddie', items: 22, fails: 1, photos: 4, cert_no: '1037', binned_at: '2026-12-20T10:00:00Z', binned_name: 'Tom', binned_role: 'team_leader', purge_at: new Date(Date.now() + 20.5 * 86400000).toISOString() }, x);
    const srv = world([], BOTH, { bin_list: () => [b(1, BIG), b(2, ONE), b(3, BIG, { site: '<img src=x>', purge_at: new Date(Date.now() + 3600000).toISOString() })] });
    const app = await dev(1440, 900, BOTH, srv);
    tap(app, 'office-go', 'jobs'); tap(app, 'bin-open'); await until(() => (app.state().binList || {}).ok);
    const h = html(app), rows = () => (html(app).match(/<tr id="bin-row-\d+"/g) || []).map(x => x.replace(/\D/g, '')).join('');
    t.includes(h, 'id="bin-table"', 'a table'); t.excludes(h, 'bin-card', '…no cards'); t.eq(rows(), '13', 'the business picked'); t.includes(h, 'Show 1 more from your other businesses', '…and that there are others');
    t.excludes(h, 'One Ltd</', 'one business: its name isn’t repeated'); tap(app, 'bin-others'); t.eq(rows(), '123', 'one tap: all of them'); t.includes(html(app), 'Acme · One Ltd', '…each with its business'); tap(app, 'bin-others'); t.eq(rows(), '13', '…and back');
    t.includes(h, '21 days', 'how long is left'); t.includes(h, '<span class="fail-text">Within a day</span>', '…nearly gone'); t.includes(h, 'Tom (', 'who deleted it, and their role'); t.includes(h, '20/12/2026', '…when'); t.includes(h, 'Certificate 1037', 'its certificate'); t.excludes(h, '<img src=x', 'a name is text');
    t.includes(h, 'data-action="bin-restore" data-arg="1"', 'Put back'); t.includes(h, 'data-action="bin-forget" data-arg="1"', 'Delete now'); app.run("state.binList.busy[1] = 'Putting it back…'; render()"); t.excludes(html(app), 'data-action="bin-restore" data-arg="1"', 'under way: no buttons'); t.includes(html(app), 'Putting it back…', '…it says so');
    t.includes(h, `${'</svg>'} Jobs</button>`.slice(6), 'back to Jobs, by name'); tap(app, 'bin-back'); t.eq(app.state().view, 'sessions', '…it goes there');
    tap(app, 'bin-open'); await until(() => (app.state().binList || {}).ok); app.run('state.binList.rows = []; render()'); t.includes(html(app), 'id="bin-empty"', 'nothing: said'); app.run("Object.assign(state.binList, { ok: false, loading: false, error: 'No signal <b>' }); render()"); t.includes(html(app), 'No signal &lt;b&gt;', 'trouble: said'); t.includes(html(app), 'Try again', '…with Try again');
  });

  await t.group('139f — Cloud storage: a business’s, look only, the job beside it; your own, with Select and Manage Photos', async () => {
    const srv = world([], BOTH, { business_storage: () => [{ user_id: ED, engineer: 'Eddie', jobs: 1214, job_bytes: 1048576, photos: 20, photo_bytes: 1048576 }, { user_id: '1ee1ee1e-0000-4000-8000-00000000001e', engineer: 'Lee', jobs: 1, job_bytes: 10, photos: 0, photo_bytes: 0 }],
      business_biggest_jobs: () => [{ id: 'ZZE1', user_id: ED, site: 'Acme — <b>HQ', date: '2026-12-01', engineer: 'Eddie', locked: true, items: 3, fails: 0, photos: 9, job_bytes: 0, photo_bytes: 2097152 }] });
    const app = await dev(1440, 900, BOTH, srv);
    tap(app, 'office-go', 'jobs'); tap(app, 'cs-open', BIG); await until(() => (app.state().cloudStore || {}).ok);
    const h = html(app);
    t.includes(h, 'cs-figs', 'three figures'); t.includes(h, '<b>1,215</b><span>jobs, 1.00 MB</span>', 'jobs, and their size'); t.includes(h, '<b>20</b><span>photos, 1.00 MB</span>', 'photos'); t.includes(h, '<b>2.00 MB</b><span>in the cloud</span>', 'altogether');
    t.includes(h, 'cs-tables is-two', 'people and jobs side by side'); t.includes(h, '<b>Lee</b><div class="oj-sub">Left</div>', 'someone who has left'); t.includes(h, '<td>1,214</td><td>20</td><td>2.00 MB</td>', 'each person’s'); t.includes(h, '&lt;b&gt;HQ', 'a name is text');
    t.excludes(h, 'cs-select-toggle', 'a business’s: nothing to select'); t.excludes(h, 'cs-photos', '…nor photos to manage');
    tap(app, 'cs-look', ED + '|ZZE1'); t.ok(app.state().cloudLook.panel, 'a job opens beside them'); t.includes(html(app), 'id="office-side"', '…on the page'); t.ok(/oj-row is-sel" data-action="cs-look"/.test(html(app)), '…its row marked');
    tap(app, 'office-look-close'); t.ok(!app.state().cloudLook, 'closed'); tap(app, 'cs-back'); t.eq(app.state().view, 'sessions', 'back to Jobs');

    const solo = await dev(1440, 900, SOLO, world([], SOLO)); tap(solo, 'office-go', 'jobs'); tap(solo, 'cs-open', 'mine');
    solo.run(`Object.assign(state.cloudStore, { ok: true, loading: false, uid: ${J(O.id)}, jobs: { n: 2, bytes: 10 }, photos: { n: 1, bytes: 5 }, top: [{ id: 'q1', site: 'Shop', date: '2026-12-01', items: 1, photos: 1, bytes: 5, photoBytes: 5, total: 10 }] }); render()`);
    const s = html(solo); t.includes(s, 'data-action="cs-select-toggle"', 'your own: Select'); t.includes(s, 'data-action="cs-photos"', '…and Manage Photos'); t.excludes(s, 'id="cs-people"', '…no People'); t.excludes(s, 'data-action="cs-look"', '…and nothing to open'); t.includes(s, 'Select, then Delete', '…saying how to delete one');
    tap(solo, 'cs-select-toggle'); t.includes(html(solo), 'data-action="cs-tap"', 'ticking uses the cards'); t.excludes(html(solo), 'cs-figs', '…as before');
  });

  await t.group('139g — release V194: What’s new, About, cache; no SQL, no new script; without office.js', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V194V194', 'APP_VERSION, and What’s new rolled (a feature release)');
    const sw = read('sw.js'), help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.includes(sw, "const CACHE_VERSION = 'pat-v194';", 'cache key pat-v194');
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>More room on a computer.</strong>', '…this one'); t.includes(copy, 'Phones and the testing screen haven’t changed.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map(x => x.slice(11, 15))), J(['V194', 'V193', 'V192']), 'About: three versions'); t.includes(help, 'Planned jobs is a table, with nobody on it first and then the soonest', 'About: V194’s line');
    t.eq(fs.readdirSync(path.join(APP_DIR, 'supabase')).filter(f => /^v194/.test(f)).length, 0, 'no SQL');

    const srv = world(PLANS(), TEAM), app = await dev(1440, 900, TEAM, srv);
    app.run("for (const k of Object.keys(globalThis)) if (/^_?(render)?[oO]ffice[A-Z]/.test(k)) globalThis[k] = undefined; state.jobsTab = 'cloud'; state.view = 'sessions'; render()");
    tap(app, 'assign-open'); await until(() => app.run('_assignOf(assignOrg()).ok')); await tick(2); t.excludes(html(app) + area(app, 'assign-area'), 'oj-table', 'without office.js: the phone’s cards');
    tap(app, 'assign-edit', id(1)); t.eq(sheets(app), 1, '…and its sheet'); el(app, 'assign-close').click(); t.eq(sheets(app), 0, '…which shuts');
    t.eq(app.run("(() => { try { ACTIONS['office-dock-close'](); ACTIONS['bin-others'](); for (const v of ['certificates', 'recentlyDeleted', 'cloudStorage', 'retests']) { state.view = v; render(); } return 'quiet'; } catch (e) { return String(e); } })()"), 'quiet', '…every page still opens');
  });
};
