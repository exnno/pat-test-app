/* PATGo harness — group 135: V190, the retest planner page.
   (c) 2026 Peter Birchley. All rights reserved.

   R97 18A–23A (the page), R99 (21 Dec, Peter: 1A–7A): 1A the page, marks and Plan this
   (the phone side is V191); 2A a sole trader's Plan this is "Start a job here"; 3A the four
   counts are Regular customers, past customers their own section; 4A Booked with an optional
   date; 5A a computer layout (side by side, folded, a drawer); 6A Lost leaves the Regular tick;
   7A the site page edits with Settings → Clients' own sheets.

     135a  who and where: Owner / Team leader / Office (a business of one: its Owner), never an
           Engineer; the Cloud tab's line and its count; one read, held for five minutes.
     135b  the model: the counts (3A), marks by cycle, Not now's date, hidden until asked,
           the filters, past customers and later months.
     135c  the page: painted in place; the site page (its read, jobs, history, Call / Email);
           a no-signal answer; the computer layout's rules (5A).
     135d  marks: the sheet sends what the SQL takes; Not now needs a date; no signal sends
           nothing; Take this mark off.
     135e  Plan this (a team: Plan a job filled in; a sole trader: New job filled in); read again
           once planned; a past job looked at, look only; 7A the edit sheets; the SQL.
     135f  release V190: one new script (retests.js), optional; What's new; About.

   ⚠ The database's side was proved in a real Postgres 16 with a Supabase stand-in: the whole
   schema.sql twice, and V189's schema + the migration twice, each followed by the same 23
   scenario checks (a team and a business of one; marks by Office and Owner; every refusal;
   history kept; clear; an Engineer, an outsider and signed out refused; the site's jobs by
   link and by a merged name; a job looked at without its signature or the office's note). */

'use strict';

const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, tick } = require('../fixture');
const K = require('./103-v164.js').kit;
const P = require('./120-v176.js').kit;
const { O, BIG, ONE, json, tap } = K;
const { page, calls, ACME, UNIT1, UNIT2 } = P;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const el = (app, id) => app.doc.getElementById(id);
const area = (app) => { const e = el(app, 'retests-area'); return e ? e.innerHTML : ''; };
const side = (app) => { const e = el(app, 'retests-site'); return e ? e.innerHTML : ''; };
const shown = (app) => app.run("document.getElementById('app').innerHTML");

// The due list as retest_page answers: December 2026.
const ROWS = () => [
  { id: UNIT1, n: 'Unit 1', c: 'Acme Ltd', cid: ACME, r: true, e: 12, cn: 'Jo Patel', cp: '0115 496 0123', ce: 'jo@acme.example', job: 'j1', u: O.id, on: '2025-11-12', who: 'Sam', items: 142, fails: 3, m: 12, src: 'site', due: '2026-11' },
  { id: UNIT2, n: 'Unit 2', c: 'Acme Ltd', cid: ACME, r: true, ccn: 'Dave', ccp: '07700 900456', job: 'j2', u: O.id, on: '2025-12-02', who: 'Peter', items: 57, fails: 0, m: 12, src: 'business', due: '2026-12' },
  { id: 's3', n: 'High Street', c: 'Corner Pharmacy', r: true, job: 'j3', u: O.id, on: '2025-12-11', who: 'Tom', items: 24, fails: 0, m: 12, src: 'default', due: '2026-12', next: { k: 'planned', who: 'Sam', on: '2027-01-05' } },
  { id: 's4', n: 'Beeston', c: 'Oakfield', r: true, job: 'j4', u: O.id, on: '2026-01-03', who: 'Tom', items: 88, fails: 0, m: 12, src: 'job', due: '2027-01' },
  { id: 's5', n: 'Yard', c: 'Greaves', r: true, job: 'j5', u: O.id, on: '2026-06-01', who: 'Peter', items: 10, fails: 1, m: 12, src: 'job', due: '2027-06' },
  { id: 's6', n: 'Old Shop', c: 'Harbour Café', job: 'j6', u: O.id, on: '2025-03-01', who: 'Peter', items: 31, fails: 1, m: 12, src: 'default', due: '2026-03' },
  { id: 's7', n: 'Later Shop', c: 'Harbour Café', job: 'j7', u: O.id, on: '2026-06-01', who: 'Peter', items: 5, fails: 0, m: 12, src: 'default', due: '2027-06' },
];

// 120's cloud (Olive: Owner of Big Co and of One Ltd, an Engineer in Other Co), answering
// the V190 functions as the SQL does, and V185's assigned_list for Plan this.
function cloud(role) {
  const srv = P.cloud(null, role || 'owner');
  srv.page = { month: '2026-12', list: 'shared', rows: ROWS(), marks: {} };
  srv.site = { jobs: [{ id: 'j1', u: O.id, on: '2025-11-12', who: 'Sam', items: 142, fails: 3, lk: true }, { id: 'j0', u: O.id, on: '2024-11-08', who: 'Peter', items: 131, fails: 2, lk: true }],
    marks: [{ id: 'm1', s: UNIT1, k: 'booked', due: '2025-11', by: 'Peter', at: '2025-10-21T09:00' }] };
  srv.offline = false; srv.fails = {};
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const p = String(url).split('?')[0].replace(/^https:\/\/[^/]+/, '');
    const m = /^\/rest\/v1\/rpc\/(retest_page|retest_site|retest_mark|retest_job|assigned_list)$/.exec(p);
    if (!m) return base(url, init);
    const b = JSON.parse(init.body || '{}');
    srv.rpc.push({ fn: m[1], body: b });
    if (srv.offline) throw new TypeError('Failed to fetch');
    const no = (c) => json({ code: 'P0001', message: c, details: null, hint: null }, 400);
    if (srv.fails[m[1]]) return no(srv.fails[m[1]]);
    if (m[1] === 'assigned_list') return json({ stamp: 's1', rows: [], people: [{ u: O.id, n: 'Olive', r: 'owner' }] });
    if (m[1] === 'retest_page') return json(srv.page);
    if (m[1] === 'retest_site') return json(srv.site);
    if (m[1] === 'retest_job') return json({ doc: { id: b.job, date: '2025-11-12', site: 'Acme Ltd — Unit 1', locked: true, items: [{ id: 'i1', assetNo: '101', itemType: 'Kettle', result: 'pass' }] }, org: b.o });
    const mk = { id: 'm' + srv.rpc.length, s: b.site, k: b.k, by: 'Olive', at: '2026-12-21T19:30' };
    if (b.due) mk.due = b.due; if (b.on_d) mk.on = b.on_d; if (b.note) mk.n = b.note;
    return json(mk);
  };
  return srv;
}
async function phone(srv, list) {
  const app = list ? K.phone(srv, list) : await P.phone(srv);
  app.run('window.__t = []; showToast = function (m) { window.__t.push(String(m)); };');
  app.toasts = () => app.run('window.__t').join('|');
  return app;
}
async function opened(srv, list) {
  const app = await phone(srv, list);
  app.run('retestsOpen()'); await tick(3); app.stop();
  return app;
}
const model = (app, data, ui) => app.run(`retestsModel(${J(data)}, ${J(ui || {})}, '2026-12-21')`);

module.exports = async function () {
  /* ------------------------------------------------------------------ 135a */
  await t.group('135a — who and where: Owner / Team leader / Office, never an Engineer; the Cloud tab’s line and its count; one read', async () => {
    t.eq(J(freshApp().fn('retestsOrgs')()), '[]', 'signed out: no Retests');
    const srv = cloud('owner');
    const app = await phone(srv);
    t.eq(J(app.fn('retestsOrgs')().map(b => b.id)), J([BIG, ONE]), 'Big Co (Owner) and One Ltd (a business of one) — not Other Co, where Olive is an Engineer (9A)');
    t.eq(app.fn('retestsOrg')(), BIG, 'the main business first');
    const line = app.fn('retestsLineHTML')();
    t.includes(line, 'data-action="retests-open"', 'the Cloud tab’s line opens the page');
    await tick(3); app.stop();
    t.eq(J(calls(srv, 'retest_page').map(c => c.body)), J([{ o: BIG }]), 'one read, for that business');
    t.includes(app.fn('retestsLineHTML')(), 'id="retests-count">2</span>', 'the count: overdue + this month, Regular, still to do (Unit 1 overdue, Unit 2 this month; High Street planned)');
    app.fn('retestsLineHTML')(); await tick(2); app.stop();
    t.eq(calls(srv, 'retest_page').length, 1, 'shown again: not read again (five minutes)');
    app.run('retestsOpen()'); await tick(2); app.stop();
    t.eq(calls(srv, 'retest_page').length, 1, 'the page opened within five minutes: not read again');
    app.run("state.jobsTab = 'cloud'; state.view = 'sessions'; state.cloudJobs = Object.assign(state.cloudJobs || {}, { scope: 'mine', ok: false, loading: false }); render()");
    t.includes(shown(app), 'id="retests-line"', 'on the Cloud tab, before its list is read…');
    app.run("state.cloudJobs = Object.assign(state.cloudJobs || {}, { scope: 'mine', ok: true, loading: false, rows: [] }); render()");
    t.ok(shown(app).includes('id="cloud-list-area"') && shown(app).includes('id="retests-line"'), '…and once it is');
    app.run("tidyDueLine = function () { return 'Due for retest: 1 overdue · 1 this month'; }");
    t.includes(app.fn('tidySectionHTML')(''), 'id="tidy-retests" data-action="retests-open"', 'Settings → Clients: the due line leads to the page (V189 6A)');

    const eng = await phone(cloud('engineer'), [{ id: BIG, name: 'Big Co', role: 'engineer', def: true, n: 3 }]);
    t.eq(eng.fn('retestsMay')(), false, 'an Engineer only: no Retests…');
    t.eq(eng.fn('retestsLineHTML')(), '', '…no line');
    eng.run("state.view = 'retests'; render()");
    t.excludes(shown(eng), 'retests-area', '…and the page falls back to the Jobs screen');
    const office = await phone(cloud('office'), [{ id: BIG, name: 'Big Co', role: 'office', def: true, n: 3 }]);
    t.eq(office.fn('retestsMay')(), true, 'the Office: Retests');
    const tl = await phone(cloud('team_leader'), [{ id: BIG, name: 'Big Co', role: 'team_leader', def: true, n: 3 }]);
    t.eq(tl.fn('retestsMay')(), true, 'a Team leader: Retests');
  });

  /* ------------------------------------------------------------------ 135b */
  await t.group('135b — the model: the counts (3A), marks by cycle, Not now’s date, hidden until asked, the filters', async () => {
    const app = freshApp();
    const data = { month: '2026-12', rows: ROWS(), marks: {} };
    const m0 = model(app, data);
    t.eq(J(m0.counts), J({ overdue: 1, month: 1, next: 1, booked: 0, past: 1 }), 'Regular to do: 1 overdue, 1 this month, 1 next month; past customers: 1 due');
    t.eq(J(Object.keys(m0.groups).map(k => k + ':' + m0.groups[k].map(r => r.id).join(','))),
      J([`overdue:${UNIT1}`, `month:${UNIT2},s3`, 'next:s4', 'later:s5', 'past:s6']), 'grouped by month; a planned one still listed (as Planned); a past customer not yet due: not shown');
    t.eq(m0.groups.month[1].todo, false, 'planned = in hand, not counted');

    const mk = (k, due, on) => ({ id: 'x', s: UNIT1, k, due, on, by: 'Kate', at: '2026-12-01T10:00' });
    const with1 = (m) => Object.assign({}, data, { marks: { [UNIT1]: m } });
    t.eq(model(app, with1(mk('booked', '2026-11'))).counts.booked, 1, 'Booked (this cycle): counted as Booked…');
    t.eq(model(app, with1(mk('booked', '2026-11'))).counts.overdue, 0, '…not as overdue');
    t.eq(model(app, with1(mk('booked', '2025-11'))).counts.overdue, 1, 'a mark from an earlier cycle no longer applies');
    t.eq(model(app, with1(mk('notnow', '2026-11', '2027-01-06'))).counts.overdue, 0, 'Not now until a date ahead: hidden from the count');
    t.eq(model(app, with1(mk('notnow', '2026-11', '2026-12-21'))).counts.overdue, 1, '…back on the day');
    t.eq(model(app, with1(mk('declined', '2026-11'))).groups.overdue.length, 0, 'Declined: off the list…');
    t.eq(model(app, with1(mk('declined', '2026-11')), { all: true }).groups.overdue.length, 1, '…shown with “Show declined and lost”');
    t.eq(model(app, with1(mk('lost', '2019-01'))).groups.overdue.length, 0, 'Lost: off the list whatever the cycle (6A)');
    t.eq(model(app, with1(mk('lost', '2019-01')), { all: true }).groups.overdue[0].act, 'lost', '…still there with the switch');

    t.eq(J(model(app, data, { f: 'month' }).groups.month.map(r => r.id)), J([UNIT2]), 'tap This month: the ones to do this month');
    t.eq(J(model(app, with1(mk('booked', '2026-11')), { f: 'booked' }).groups.overdue.map(r => r.id)), J([UNIT1]), 'tap Booked: the booked ones');
    t.eq(model(app, data, { reg: true }).groups.past.length, 0, 'Regular only: no past customers');
    t.eq(J(model(app, data, { eng: 'Tom' }).total), '2', 'Engineer last there: Tom’s two');
    t.eq(J(model(app, data, { q: '0115 496' }).total), '1', 'search: by a contact’s phone too');
    t.eq(J(model(app, data).engineers), J(['Peter', 'Sam', 'Tom']), 'the engineers to pick from');
    t.eq(app.fn('retestsMonthAdd')('2026-12', 1), '2027-01', 'months roll over the year');
  });

  /* ------------------------------------------------------------------ 135c */
  await t.group('135c — the page: painted in place; the site page; no signal; the computer layout (5A)', async () => {
    const srv = cloud('owner');
    const app = await opened(srv);
    t.eq(app.state().view, 'retests', 'the page');
    const a = area(app);
    t.includes(a, '<strong>1</strong> Overdue', 'the counts…'); t.includes(a, '<strong>0</strong> Booked', '…Booked 0');
    t.includes(a, 'Due this month · December 2026', 'sections by month');
    t.includes(a, 'Planned · Sam · 05/01/2027', 'a planned one says who and when');
    t.includes(a, 'Past customers (not regular) · 1 due', 'past customers: their own section (3A)');
    t.includes(a, 'February 2027 onwards · 1 site', 'later months folded away');
    app.run('window.__r = 0; const _r = render; render = function () { window.__r++; return _r.apply(this, arguments); };');
    app.run("INPUT_ACTIONS['retests-search']('Unit 2')");
    t.eq(app.run('window.__r'), 0, 'typing a search: painted in place, never a render (the keyboard stays)');
    t.excludes(area(app), 'Unit 1<', '…only Unit 2 left');
    app.run("INPUT_ACTIONS['retests-search']('')");

    tap(app, 'retests-site', UNIT1); await tick(3); app.stop();
    t.eq(J(calls(srv, 'retest_site').map(c => c.body)), J([{ o: BIG, site: UNIT1 }]), 'the site page reads its jobs once');
    const s = side(app);
    t.includes(shown(app), 'ret-wrap has-site', 'the site page beside the table (has-site)');
    t.includes(s, 'Retest overdue · November 2026', 'overdue, and when');
    t.includes(s, 'every 12 months (this site’s own)', 'the period and where it comes from');
    t.includes(s, 'href="tel:01154960123"', 'Call');
    t.includes(s, 'href="mailto:jo@acme.example?subject=PAT%20testing%20retest', 'Email: the mail app, filled in (16A)');
    t.includes(s, '12/11/2025 · Sam', 'every job there');
    t.includes(s, '<b>Booked</b> · Peter, 21/10/2025', 'the marks history');
    t.includes(s, 'Plan this', 'a team: Plan this');
    t.includes(s, 'Change site contact, Regular and notes', 'the Owner can change the site there (7A)');

    const css = read('styles.css');
    t.includes(css, '@media (min-width: 1000px) {\n  .ret-wrap.has-site { display: grid; grid-template-columns: minmax(0, 1fr) 380px;', '1000px and up: side by side');
    t.includes(css, '@media (min-width: 1000px) and (max-width: 1279px) {\n  .ret-wrap.has-site .ret-c-items, .ret-wrap.has-site .ret-c-contact { display: none; }', '1000–1279px: Items and Contact folded in');
    t.includes(css, '@media (max-width: 999px) {\n  .ret-wrap.has-site .ret-site { position: fixed;', 'under 1000px: it slides in over the table — never dropped below it');
    t.includes(css, '.screen.screen-wide { max-width: 1440px; }', 'the page is wider than the phone column');

    const o = await phone(cloud('owner'));
    o.run('navigator.onLine = false; retestsOpen()'); await tick(2); o.stop();
    t.includes(area(o), 'No signal, so retests can’t be read just now.', 'no signal: said');
    const bad = cloud('owner'); bad.fails.retest_page = 'patgo_retest_role';
    const b = await opened(bad);
    t.includes(area(b), 'Only the Owner, a Team leader or the Office can see retests.', 'refused: said');
  });

  /* ------------------------------------------------------------------ 135d */
  await t.group('135d — marks: what the SQL takes; Not now needs a date; no signal sends nothing; take it off', async () => {
    const srv = cloud('owner');
    const app = await opened(srv);
    tap(app, 'retests-site', UNIT1); await tick(3); app.stop();
    tap(app, 'retests-mark', 'notnow');
    t.ok(!!el(app, 'ret-mark-save'), 'Not now… opens its sheet');
    el(app, 'ret-mark-save').click(); await tick(1);
    t.eq(el(app, 'ret-mark-error').textContent, 'Pick the date to be reminded on.', 'no date: said…');
    t.eq(calls(srv, 'retest_mark').length, 0, '…nothing sent');
    el(app, 'ret-mark-close').click();

    tap(app, 'retests-mark', 'booked');
    el(app, 'ret-mark-date').value = '2027-01-14'; el(app, 'ret-mark-note').value = '  Ring Jo  ';
    app.run('navigator.onLine = false');
    el(app, 'ret-mark-save').click(); await tick(2);
    t.eq(calls(srv, 'retest_mark').length, 0, 'no signal: nothing sent');
    t.eq(el(app, 'ret-mark-error').textContent, 'You need a signal for this. Nothing has been saved.', '…said, the sheet stays');
    app.run('navigator.onLine = true');
    el(app, 'ret-mark-save').click(); await tick(3); app.stop();
    t.eq(J(calls(srv, 'retest_mark')[0].body), J({ o: BIG, site: UNIT1, k: 'booked', due: '2026-11', on_d: '2027-01-14', note: 'Ring Jo' }), 'Booked: the site, the cycle it belongs to, the date and the note (4A)');
    t.includes(app.toasts(), 'Marked as booked', 'said');
    t.includes(area(app), '<strong>0</strong> Overdue', 'the count moves at once…');
    t.includes(area(app), '<strong>1</strong> Booked', '…to Booked');
    t.includes(side(app), 'Booked · 14/01/2027', 'the site page says so');
    t.includes(side(app), 'Take this mark off', '…and offers to take it off');

    await app.fn('retestsUnmark')(); await tick(2); app.stop();
    t.eq(J(calls(srv, 'retest_mark')[1].body), J({ o: BIG, site: UNIT1, k: 'clear', due: '2026-11', on_d: null, note: '' }), 'take it off: clear');
    t.includes(area(app), '<strong>1</strong> Overdue', '…back to overdue');

    tap(app, 'retests-mark', 'lost'); el(app, 'ret-mark-save').click(); await tick(3); app.stop();
    t.eq(calls(srv, 'retest_mark')[2].body.k, 'lost', 'Lost…');
    t.eq(calls(srv, 'retest_mark')[2].body.on_d, null, '…with no date');
    t.excludes(area(app), `data-arg="${UNIT1}"`, '…and off the list (6A)');
  });

  /* ------------------------------------------------------------------ 135e */
  await t.group('135e — Plan this, Start a job here, a past job looked at, the edit sheets; the SQL', async () => {
    const srv = cloud('owner');
    srv.page.marks = { [UNIT1]: { id: 'm9', s: UNIT1, k: 'booked', due: '2026-11', on: '2027-01-14', by: 'Kate', at: '2026-12-01T10:00' } };
    const app = await opened(srv);
    app.run("window.__pre = null; const _ae = assignEdit; assignEdit = function (id, pre) { window.__pre = pre; };");
    await app.fn('retestsPlan')(UNIT1); await tick(3); app.stop();
    t.eq(J(calls(srv, 'assigned_list').map(c => c.body.o)), J([BIG]), 'a team: Planned jobs read first…');
    t.eq(J(app.run('window.__pre')), J({ c: 'Acme Ltd', s: 'Unit 1', d: '2027-01-14' }), '…then Plan a job with the client, the site and the booked date (4A)');
    app.run('assignEdit = _ae');
    // the sheet itself takes them
    app.run("assignEdit('', { c: 'Acme Ltd', s: 'Unit 1', d: '2027-01-14' })");
    t.ok(/id="as-client"[^>]*value="Acme Ltd"/.test(app.run("document.body.children.map(c => c.innerHTML).join('')")), 'Plan a job: the client filled in');
    t.ok(/id="as-site"[^>]*value="Unit 1"/.test(app.run("document.body.children.map(c => c.innerHTML).join('')")), '…the site');
    t.ok(/id="as-date"[^>]*value="2027-01-14"/.test(app.run("document.body.children.map(c => c.innerHTML).join('')")), '…and the date');
    app.run('_assignSheet && _assignSheet.close()');
    const before = calls(srv, 'retest_page').length;
    app.run('assignPaint()'); await tick(3); app.stop();
    t.eq(calls(srv, 'retest_page').length, before + 1, 'a plan saved (assignPaint): the page reads again, to show it as Planned');

    // a past job, look only
    tap(app, 'retests-site', UNIT1); await tick(3); app.stop();
    tap(app, 'retests-job', '1'); await tick(3); app.stop();
    t.eq(J(calls(srv, 'retest_job').map(c => c.body)), J([{ o: BIG, holder: O.id, job: 'j0' }]), 'a job there opens through retest_job');
    t.eq(app.run('state.cloudLook && state.cloudLook.from'), 'retest', '…as a look');
    const body = el(app, 'cloud-look-body') ? el(app, 'cloud-look-body').innerHTML : '';
    t.includes(body, 'Kettle', 'its items');
    t.excludes(body, 'cloud-fix-btn', 'look only: nothing to correct…'); t.excludes(body, 'cloud-cert-btn', '…certify…'); t.excludes(body, 'cloud-look-photos', '…or photos');
    app.run('cloudLookClose && cloudLookClose()');

    // 7A: the edit sheets over the page
    app.run("state.placesUI = { scope: '', dialog: null, share: null }");
    app.fn('retestsEdit')('s');
    t.eq(app.run('state.placesUI.dialog && state.placesUI.dialog.id'), UNIT1, 'a business’s list: its own edit sheet, for this site');
    t.includes(shown(app), 'id="places-sheet"', '…drawn over the Retests page');
    app.run('placesDialogClose()'); await tick(3); app.stop();
    t.eq(app.run('state.placesUI.scope'), '', 'closed: Settings → Clients keeps the list it had');
    t.ok(calls(srv, 'retest_page').length >= before + 2, '…and the page reads again (contacts may have changed)');

    // ⚠ the stand-in DOM registers ids with the newest phone's document: every check on `app` comes before a new phone.
    // a sole trader: Start a job here
    const s2 = cloud('owner'); s2.page.list = 'own';
    const solo = await opened(s2, [{ id: ONE, name: 'One Ltd', role: 'owner', def: true, n: 1 }]);
    t.includes(area(solo), 'Start a job here', 'a business of one: Start a job here (2A)');
    t.excludes(area(solo), '>Plan this<', '…not Plan this');
    await solo.fn('retestsPlan')(UNIT2); await tick(1); solo.stop();
    const nf = solo.state().newForm;
    t.eq(J([solo.state().view, nf.show, nf.clientId, nf.site]), J(['sessions', true, 'Acme Ltd', 'Unit 2']), 'New job opens with the client and site filled in');
    t.eq(calls(s2, 'assigned_list').length, 0, '…nothing planned in the cloud');

    const own = await opened((() => { const c = cloud('owner'); c.page.list = 'own'; c.page.rows = [Object.assign(ROWS()[1], { id: 'site_2', cid: 'client_2', c: 'Zed Farm', n: 'Barn' })]; return c; })(),
      [{ id: ONE, name: 'One Ltd', role: 'owner', def: true, n: 1 }]);
    own.run("state.sites = [{ id: 'site_2', clientId: 'client_2', name: 'Barn', notes: 'Dog' }]; state.clients = [{ id: 'client_2', name: 'Zed Farm' }];");
    tap(own, 'retests-site', 'site_2'); await tick(3); own.stop();
    t.includes(side(own), 'Dog', 'your own list: the site notes');
    own.fn('retestsEdit')('s');
    t.eq(own.run('state.clientsPage.siteDialog.mode'), 'rename', 'your own list: Settings → Clients’ own site sheet…');
    t.includes(shown(own), 'id="site-dialog-input"', '…drawn over the Retests page');
    const cs = own.run('renderClientSiteDialogHTML()');
    own.run("state.view = 'settingsClients'; render()");
    t.includes(shown(own), cs, 'Settings → Clients draws the very same sheet');

    // the SQL
    const mig = read('supabase/v190-retests.sql'), end = '-- ================================================================ end V190\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V190\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 6000 && read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets the SQL byte for byte, as schema.sql’s last section');
    for (let k = 1; k <= 6; k++) t.ok(new RegExp('^select ' + k + ", '", 'm').test(mig), `self-check F${k}`);
    t.includes(mig, "to_regprocedure('public.retest_due(uuid)') is null", 'needs V189 first');
    t.includes(block, "if o is null or coalesce(public.my_role(o) in ('owner','team_leader','office'), false) is not true then\n    raise exception 'patgo_retest_role';", 'Owner, Team leader, Office (1A)');
    t.includes(block, "if k = 'notnow' and on_d is null then raise exception 'patgo_retest_bad'; end if;", 'Not now needs a date');
    t.includes(block, "if k in ('declined','lost','clear') and on_d is not null then raise exception 'patgo_retest_bad'; end if;", '…and Declined / Lost / clear take none');
    t.includes(block, "or not public._retest_site_ok(o, site) then raise exception 'patgo_retest_site'", 'only the business’s own sites');
    t.includes(block, "return jsonb_build_object('doc', x.doc - 'sig' - 'given', 'org', x.org_id);", 'a job looked at: never its signature picture or the office’s note');
    t.includes(block, "where s.user_id = holder and s.id = job and s.org_id = o and not s.deleted;", '…and only one of this business');
    const due = read('supabase/v189-site-links.sql');
    const match = "       order by (p.id = jb.sid) desc, (p.key = jb.sk) desc, p.id\n       limit 1)";
    t.ok(due.includes(match) && block.includes(match), 'the site page matches jobs to sites exactly as the due list does');
    t.includes(block, "where z.k <> 'clear';", 'retest_page: a cleared mark is no mark');
    t.excludes(block, 'update public.sessions', 'never writes into a job');
    t.excludes(block, 'create policy', 'no read rule loosened'); t.excludes(block, 'grant select', '…nor the table opened');
    t.includes(read('supabase/v189-site-links.sql'), '-- ================================================================ end V189', 'V189’s file unchanged');
  });

  /* ------------------------------------------------------------------ 135f */
  await t.group('135f — release V190: one new script (retests.js), optional; What’s new; About', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V190V190', 'APP_VERSION, and What’s new rolled (a feature release)');
    const sw = read('sw.js'), idx = read('index.html'), at = (f) => idx.indexOf(`src="${f}"`);
    t.includes(sw, "const CACHE_VERSION = 'pat-v190';", 'cache key pat-v190');
    t.includes(sw, "  './retests.js',        // V190", 'retests.js precached');
    t.ok(at('retests.js') > at('assign.js') && at('retests.js') > at('places.js') && at('retests.js') > at('business.js') && at('retests.js') < at('dispatch.js'), 'loaded after assign.js, places.js and business.js, before dispatch.js');
    t.eq((idx.match(/<script src="[a-z0-9-]+\.js"/g) || []).length, (sw.match(/^ {2}'\.\/[a-z0-9-]+\.js',/gm) || []).length, 'index.html and the precache list agree');
    t.includes(read('retests.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'retests.js: copyright');
    const core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Retests.</strong>', '…this one'); t.includes(copy, 'On a computer the site’s page opens beside the list.</li>', '…to its end');
    const help = read('render-help.js');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map(x => x.slice(11, 15))), J(['V190', 'V189', 'V188']), 'About: three versions');
    t.includes(help, 'The Cloud tab has a Retests page for the Owner, a Team leader or the Office', 'About: V190’s line');

    // optional: without retests.js, the Cloud tab and Settings → Clients are V189's
    const srv = cloud('owner');
    const app = await phone(srv);
    app.run("state.jobsTab = 'cloud'; state.view = 'sessions'; render()");
    t.includes(shown(app), 'retests-line', 'with retests.js: the line');
    app.run('retestsLineHTML = undefined; renderRetests = undefined; retestsOpen = undefined; retestsMay = undefined; retestsSite = undefined; retestsMarkOpen = undefined; retestsPlan = undefined');
    app.run('render()');
    t.excludes(shown(app), 'retests-', 'without it: no line');
    app.run("state.view = 'retests'; render()");
    t.excludes(shown(app), 'ret-screen', '…the page falls back to the Jobs screen');
    t.eq(app.run("(() => { try { ACTIONS['retests-open'](); ACTIONS['retests-site']('x'); ACTIONS['retests-mark']('lost'); ACTIONS['retests-plan']('x'); return 'quiet'; } catch (e) { return String(e); } })()"), 'quiet', '…and a stray tap does nothing, without an error');
  });
};
