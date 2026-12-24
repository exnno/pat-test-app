/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   137 — V192: the office layout (office.js, R101).
     137a  who and when: level by room and person; the testing screens are never framed.
     137b  the start: a computer opens on the business's jobs, once, and never over work.
     137c  the menu: what each person gets; where each line goes; counts.
     137d  several businesses: one at a time, kept on the device per person, never mixed.
     137e  the table: sort, filters, rows at a time, status, safe text.
     137f  the open job beside it: open, buttons, close, moved on.
     137g  resize; the page works without office.js; phones and engineers unchanged.
     137h  V192's About line.
   ⚠ CANNOT PROVE: how it looks. Real Chrome screenshots at 1440–390 did that. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp } = require('../fixture');
const { cloud, phone, localJob, tap, until, seedBig, html, json, O, ED, BIG, TWO, ONE } = require('./103-v164.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const biz = (id, role, n, o) => ({ id, name: { [BIG]: 'Big Co', [TWO]: 'Other Co', [ONE]: 'One Ltd' }[id], role, def: false, n, p: 'active', ...o });
const size = (app, w, h) => app.run(`window.innerWidth = ${w}; window.innerHeight = ${h};`);
const row = (o) => ({ id: 'x', user: ED, site: 'S', name: '', date: '2026-11-01', clientId: '', engineer: 'Ed', items: 1, fails: 0, photos: 0, locked: true, certNo: '', redo: false, rep: '', cor: '', lk: '', comb: '', combAt: '', ...o });

// The business list the cloud gives is the test's own (a sync run reads it again).
function own(srv, list) {
  const was = srv.fetchImpl;
  if (list) srv.fetchImpl = async (u, i) => /\/rpc\/my_businesses$/.test(String(u)) ? json(list.map(b => ({ id: b.id, name: b.name, role: b.role, is_default: !!b.def, members: b.n })))
    : /\/rpc\/my_business_plans$/.test(String(u)) ? json(list.filter(b => b.p).map(b => ({ id: b.id, plan: b.p }))) : was(u, i);
  return srv;
}
// A device of w × h, with the business list given.
function dev(w, h, list, srv) {
  if (!srv) { srv = cloud(); seedBig(srv); }
  const app = phone(own(srv, list), list);
  size(app, w, h);
  return app;
}
const ready = (app) => until(() => app.fn('cloudScopeStatus')().ok);
async function office(list, srv) {
  const app = dev(1440, 900, list, srv);
  app.run('_office = null; state.view = "sessions"; state.jobsTab = "phone"; render();');
  tap(app, 'office-go', 'jobs');   // V193: it opens on Today
  await ready(app); app.run('render()');
  return app;
}
// Jobs put straight into the business view, so a test picks its own rows.
function rows(app, list) {
  app.run(`state.cloudJobs.biz.jobs = ${J(list)}; render();`);
  return keys(app);
}
const area = (app) => (app.doc.getElementById('cloud-list-area') || {}).innerHTML || html(app);   // a sort repaints only this
const keys = (app) => (area(app).match(/<tr class="oj-row[^>]*data-arg="([^"]+)"/g) || []).map(x => x.match(/data-arg="([^"]+)"/)[1].split('|').pop());
const links = (app) => (html(app).match(/id="office-go-[a-z]+"/g) || []).map(x => x.slice(14, -1));

module.exports = async function () {
  await t.group('137a — who and when: room and person decide, never the device; testing screens use the whole screen', async () => {
    const app = dev(1440, 900);
    const lv = (w, h) => { size(app, w, h); return app.fn('officeLevel')(); };
    t.deepEq([lv(1440, 900), lv(1000, 700), lv(999, 1200), lv(700, 1000), lv(699, 1000)], ['full', 'full', 'mid', 'mid', ''], 'full from 1000 wide, mid from 700');
    t.eq(lv(932, 430), '', 'a big phone on its side: the phone’s screens');
    t.eq(lv(844, 599), '', '…anything under 600 tall'); t.eq(lv(844, 600), 'mid', '…600 is a tablet');
    size(app, 1440, 900);
    for (const [role, want] of [['owner', 'full'], ['team_leader', 'full'], ['office', 'full'], ['engineer', '']]) {
      const a = dev(1440, 900, [biz(BIG, role, 3, { def: true })]);
      t.eq(a.fn('officeLevel')(), want, `${role}: ${want || 'none'}`);
    }
    t.eq(dev(1440, 900, [biz(ONE, 'owner', 1, { def: true })]).fn('officeLevel')(), 'full', 'a sole trader has it too');
    t.eq(freshApp({}).fn('officeLevel')(), '', 'signed out: none');
    app.run('syncActiveWas = syncActive; syncActive = () => false');
    t.eq(app.fn('officeLevel')(), '', '…nor once signed out');
    app.run('syncActive = syncActiveWas; _tut = { on: 1 }');
    t.eq(app.fn('officeLevel')(), '', 'the practice job: none'); app.run('_tut = null');

    // an Office person's own unused business is no business they run
    const own = [biz(ONE, 'owner', 1, { def: true, p: '' }), biz(BIG, 'office', 3)];
    const o = dev(1440, 900, own);
    t.deepEq(o.fn('officeOrgs')().map(b => b.id), [BIG], 'Office: their own empty, unpaid business isn’t offered');
    localJob(o, 'ZZMINE', 'Somewhere');
    t.deepEq(o.fn('officeOrgs')().map(b => b.id), [ONE, BIG], '…it is once there is a job in it here');
    t.deepEq(dev(1440, 900, [biz(ONE, 'owner', 1, { def: true }), biz(BIG, 'office', 3)]).fn('officeOrgs')().map(b => b.id), [ONE, BIG], '…or it is paid for');
    t.deepEq(dev(1440, 900, [biz(ONE, 'owner', 1, { def: true, p: '' }), biz(BIG, 'team_leader', 3)]).fn('officeOrgs')().map(b => b.id), [ONE, BIG], 'a Team leader’s own business stays');

    // the testing screens
    const a = await office();
    t.includes(html(a), 'id="office-nav"', 'Jobs: framed'); t.ok(a.doc.body.classList.contains('office-on'), '…and the body says so');
    localJob(a, 'ZZOPEN', 'Open Site');
    for (const v of ['entry', 'overview', 'editSession']) {
      a.run(`state.activeId = 'ZZOPEN'; state.view = '${v}'; render();`);
      t.excludes(html(a), 'office-nav', `${v}: the whole screen, no menu`);
      t.ok(!a.doc.body.classList.contains('office-on'), '…nor the body’s room for it');
    }
  });

  await t.group('137b — the start: a computer opens on the business’s jobs, once, and never over work', async () => {
    const app = await office();
    t.eq(app.state().jobsTab, 'cloud', 'opened on the business’s jobs'); t.includes(html(app), 'id="office-jobs"', '…drawn as the table');
    tap(app, 'office-go', 'testing');
    t.eq(app.state().jobsTab, 'phone', 'My Testing'); t.includes(html(app), '>My Testing</h1>', '…its heading');
    app.run('render()'); t.eq(app.state().jobsTab, 'phone', '…and it stays: the start is once');
    t.excludes(html(app), 'data-action="jobs-tab"', 'no tabs: the menu has both'); t.excludes(html(app), 'id="settings-btn"', '…nor the cog');

    const start = (w, h, js, list) => { const a = dev(w, h, list); a.run(`_office = null; state.view = 'sessions'; state.jobsTab = 'phone'; ${js || ''}; render();`); return a.state().jobsTab; };
    t.eq(start(820, 1180), 'phone', 'a tablet held up opens on its own jobs');
    t.eq(start(390, 844), 'phone', 'a phone too');
    t.eq(start(1440, 900, '', [biz(BIG, 'engineer', 3, { def: true })]), 'phone', 'an Engineer’s computer too');
    t.eq(start(1440, 900, "state.newForm.show = true"), 'cloud', 'an empty New job form (no jobs here yet) is no work');
    t.eq(start(1440, 900, "state.newForm.show = true; state.newForm.name = 'Half typed'"), 'phone', '…a started one is');
    const c = dev(820, 1180); c.run("_office = null; state.view = 'sessions'; state.jobsTab = 'phone'; render();"); size(c, 1180, 820); c.run('render()');
    t.eq(c.state().jobsTab, 'phone', 'a tablet turned later stays where it was');

    // carry on
    const d = await office(); t.excludes(html(d), 'office-carry', 'nothing under way: no line');
    localJob(d, 'ZZTODAY', 'Today Site <b>');
    const day = d.fn('reminderLocalDay')();
    d.run(`state.sessions.find(s => s.id === 'ZZTODAY').date = '${day}'; state.view = 'today'; render();`);   // V193: the line is Today's
    t.includes(html(d), 'Today Site &lt;b&gt;</b><br>', 'today’s unfinished job: one tap back');
    d.run("state.sessions.find(s => s.id === 'ZZTODAY').locked = true; render();"); t.excludes(html(d), 'office-carry', '…not once locked');
    d.run("Object.assign(state.sessions.find(s => s.id === 'ZZTODAY'), { locked: false, date: '2026-01-02' }); render();"); t.excludes(html(d), 'office-carry', '…nor an old one');
  });

  await t.group('137c — the menu: what each person gets, where each line goes, its counts', async () => {
    const team = ['today', 'jobs', 'planned', 'retests', 'certs', 'clients', 'people', 'rules', 'history', 'settings', 'testing'];   // V202: + history
    const app = await office();
    t.deepEq(links(app), team, 'an Owner of a team: every line, My Testing last');
    const only = await office([biz(BIG, 'office', 3, { def: true })]);
    t.ok(!links(only).includes('testing'), 'Office: no My Testing'); t.ok(links(only).includes('planned'), '…but Planned Jobs');
    tap(only, 'office-go', 'testing'); t.eq(only.state().jobsTab, 'cloud', '…nor by a stray tap'); only.run('went = []; viewWas = setView; setView = (v) => { went.push(v); }'); tap(only, 'office-go', 'testing'); t.eq(only.run('went.join()'), '', '…which goes nowhere at all'); only.run('setView = viewWas');
    const solo = await office([biz(ONE, 'owner', 1, { def: true })]);
    t.deepEq(links(solo), ['today', 'jobs', 'retests', 'certs', 'clients', 'settings', 'testing'], 'a sole trader: no Planned Jobs, People or Rules and setup');

    const at = (key) => { tap(app, 'office-go', key); return [app.state().view, app.fn('officeAt')()]; };
    t.deepEq(at('planned'), ['plannedJobs', 'planned'], 'Planned Jobs'); t.includes(html(app), 'id="office-nav"', '…framed');
    t.ok(/office-link is-on" id="office-go-planned"[^>]*aria-current="page"/.test(html(app)), '…and marked');
    t.deepEq(at('retests'), ['retests', 'retests'], 'Retests'); t.deepEq(at('certs'), ['certificates', 'certs'], 'Certificates');
    t.deepEq(at('clients'), ['settingsClients', 'clients'], 'Clients and sites'); t.deepEq(at('people'), ['people', 'people'], 'People (V198: a page of its own)');
    app.run(`kitBusinesses = () => [{ id: '${BIG}' }]`);
    t.deepEq(at('settings'), ['settings', 'settings'], 'Settings'); t.deepEq(at('rules'), ['businessRules', 'rules'], 'Rules and setup opens on Rules');
    t.includes(html(app), 'class="office-tabs"', '…with its tabs'); tap(app, 'office-setup', 'qp'); t.eq(app.state().view, 'businessKit', '…to Quick Pick');
    t.deepEq(at('jobs'), ['sessions', 'jobs'], 'Jobs'); t.excludes(html(app), 'office-tabs', '…no tabs there');

    // unsaved changes ask first
    app.run("unsavedLeaveWas = unsavedLeave; asked = 0; unsavedLeave = () => { asked++; }"); tap(app, 'office-go', 'settings');
    t.eq(app.run('asked + state.view'), '1sessions', 'leaving by the menu asks as Back does'); app.run('unsavedLeave = unsavedLeaveWas');

    // counts
    app.run(`businessWaiting = () => [{ org: '${BIG}' }, { org: '${BIG}' }, { org: '${TWO}' }]; businessDelDecide = () => [{ org: '${BIG}' }]; render();`);
    t.ok(/id="office-count-people">3</.test(html(app)), 'People: this business’s moves and deletes');
    t.ok(/id="office-count-planned" hidden>/.test(html(app)), 'nothing to say: no badge');
  });

  await t.group('137d — several businesses: one at a time, kept per person on this device, never mixed', async () => {
    const list = [biz(BIG, 'owner', 3, { def: true }), biz(TWO, 'office', 5), biz(ONE, 'owner', 1), { ...biz(TWO, 'engineer', 4), id: 'e5e5e5e5-0000-4000-8000-000000000005', name: 'Test-for Ltd' }];
    const srv = cloud(); seedBig(srv); const app = await office(list, srv);
    t.eq(app.fn('officeOrg')(), BIG, 'starts on the main one'); t.eq(app.state().cloudJobs.scope, BIG, '…and so do its jobs');
    t.excludes(html(app), 'office-chooser', 'closed'); app.run(`businessWaiting = () => [{ org: '${TWO}' }, { org: '${TWO}' }]; businessDelDecide = () => []`);
    tap(app, 'office-choose'); const h = html(app);
    t.deepEq((h.match(/data-action="office-pick" data-arg="[^"]+/g) || []).map(x => x.split('"').pop()), [BIG, TWO, ONE], 'the ones they run');
    t.includes(h, '2 waiting', 'what waits in another'); t.includes(h, 'office-dot', '…a dot while it’s shut'); t.ok(/Businesses you test for<\/p><p class="office-for">Test-for Ltd/.test(h), 'the one tested for is only named');
    t.ok(app.fn('officeKey')({ key: 'Escape' }), 'Esc'); t.excludes(html(app), 'office-chooser', '…shuts it');

    tap(app, 'office-pick', TWO);
    t.eq(app.fn('officeOrg')(), TWO, 'picked'); t.eq(app.state().cloudJobs.scope, TWO, '…its jobs, not the last one’s');
    t.excludes(html(app), 'Olive Works', '…none of Big Co’s left on screen');
    t.eq(app.storage.getItem('pat:office'), J({ u: O.id, org: TWO }), 'kept on this device, with whose it is');
    app.run('_office = null'); t.eq(app.fn('officeOrg')(), TWO, '…and found again');
    app.storage.setItem('pat:office', J({ u: ED, org: TWO })); app.run('_office = null'); t.eq(app.fn('officeOrg')(), BIG, 'somebody else’s pick isn’t');
    app.storage.setItem('pat:office', '{oops'); app.run('_office = null'); t.eq(app.fn('officeOrg')(), BIG, 'nor a broken one');
    tap(app, 'office-pick', 'e5e5e5e5-0000-4000-8000-000000000005'); t.eq(app.fn('officeOrg')(), BIG, 'one they only test for can’t be picked'); t.excludes(app.storage.getItem('pat:office') || '', 'e5e5', '…nor kept');
    t.eq(app.run("(RESET_KEY_PLAN.find(r => r[1] === OFFICE_KEY) || [])[2]"), 'work', 'reset clears it');

    // every page follows
    tap(app, 'office-pick', TWO); tap(app, 'office-go', 'planned'); t.eq(app.run('_assignState().org'), TWO, 'Planned Jobs: the one picked');
    tap(app, 'office-go', 'retests'); t.eq(app.run('_retUI().org'), TWO, 'Retests too');

    // a business of one: only its own jobs, the rest one tap away
    tap(app, 'office-pick', ONE); await ready(app); app.run('render()');
    t.eq(app.state().cloudJobs.scope, 'mine', 'a business of one reads your own jobs');
    t.ok(srv.calls.some(c => (c.qs || '').includes('org:org_id&user_id=eq.')), '…asking whose each is');
    t.includes(html(app), 'One Ltd job', 'its job'); t.excludes(html(app), 'Olive Works', 'not Big Co’s');
    t.includes(html(app), 'Show 2 more you tested for other businesses', '…which are counted'); tap(app, 'office-mine'); t.includes(html(app), 'Olive Works', '…and shown on a tap');
    size(app, 390, 844); app.run('_officeState().allMine = false; render()'); t.includes(html(app), 'Olive Works', 'a phone’s Your jobs: all of them, as ever');

    const s1 = cloud(); seedBig(s1); await office([biz(ONE, 'owner', 1, { def: true })], s1);
    t.excludes(J(s1.calls), 'lockedAt,org:org_id', 'one business: the read is as it was');
  });

  await t.group('137e — the table: sort, filters, rows at a time, one status each, safe text', async () => {
    const app = await office(); app.run('state.reportSettings.enabled = true');
    const L = [row({ id: 'a', site: 'Beta — Yard', date: '2026-11-03', items: 9, fails: 0 }), row({ id: 'b', site: 'Alpha — Zoo', date: '2026-11-02', items: 100, fails: 2, certNo: '1001' }),
      row({ id: 'd', site: 'Alpha — Hut', date: '2026-11-02', items: 20, fails: 0, certNo: '1002', redo: true }), row({ id: 'c', site: 'Beta — Attic', date: '2026-11-01', items: 20, fails: 1, locked: false })];
    t.deepEq(rows(app, L).join(''), 'abdc', 'newest first');
    const by = (k) => { tap(app, 'office-sort', k); return keys(app).join(''); };
    t.eq(by('date'), 'cbda', 'Date again: oldest first'); t.eq(by('items'), 'bdca', 'Items: the biggest first, as numbers'); t.eq(by('items'), 'adcb', '…and back; equal ones stay newest first');
    t.eq(by('site'), 'cdab', 'Site: A first'); t.eq(by('fails')[0], 'b', 'Fails: most first'); t.eq(by('status'), 'dacb', 'Status: what needs doing first');
    t.ok(/class="oj-status" aria-sort="ascending"/.test(area(app)), '…said to a screen reader'); tap(app, 'office-sort', 'nonsense'); t.eq(keys(app).join(''), 'dacb', 'a stray sort does nothing'); by('date');

    const st = (o) => app.fn('officeStatus')({ locked: true, ...o }).words;
    t.deepEq([st({ locked: false, certNo: '5' }), st({ certNo: '5', redo: true }), st({ certNo: '5' }), st({ combDone: true, comb: 'C7' }), st({})],
      ['Not locked', 'Certificate to make again', 'Certificate 5', 'Combined C7', 'Needs certificate'], 'one thing said, what it needs first');

    const f = (k) => { tap(app, 'office-filter', k); return keys(app).sort().join(''); };
    t.eq(f('open'), 'c', 'Not locked'); t.eq(f('cert'), 'ad', 'Needs certificate'); t.eq(f('cert'), 'abcd', '…again: off'); t.eq(f('fails'), 'bc', 'With fails'); t.eq(f('open'), 'c', '…with another'); t.eq(f('all'), 'abcd', 'All');
    app.run("(() => { const el = document.createElement('input'); state.cloudJobs.q = 'attic'; render(); })()"); t.eq(keys(app).join(''), 'c', 'search'); app.run("state.cloudJobs.q = ''; render()");

    const many = Array.from({ length: 450 }, (_, i) => row({ id: 'm' + i, site: 'Site ' + i }));
    t.eq(rows(app, many).length, 200, '200 at a time'); t.includes(html(app), 'Show 200 more (250 left)', '…saying what’s left'); tap(app, 'office-more'); tap(app, 'office-more'); t.eq(keys(app).length, 450, '…all of them'); t.excludes(area(app), 'office-more', '…then no button');
    tap(app, 'office-sort', 'site'); t.eq(keys(app).length, 200, 'a new sort starts again');

    rows(app, [row({ id: 'z', site: '<img src=x onerror=1>', engineer: '<b>Ed', certNo: '<i>9' })]);
    t.excludes(html(app), '<img src=x', 'a site’s name is text'); t.excludes(html(app), '<i>9', '…and a certificate’s');
    t.eq((html(app).match(/<tr class="oj-row/g) || []).length, 1, 'one row');

    // ticking jobs uses the cards; a tablet upright has the table too
    const solo = await office([biz(ONE, 'owner', 1, { def: true })]);
    t.excludes(html(solo), 'class="oj-who"', 'a sole trader: no Engineer column'); solo.run('state.cloudJobs.selecting = true; render()'); t.excludes(html(solo), 'oj-table', 'ticking: the cards');
    const mid = dev(820, 1180); mid.run("_office = null; state.view = 'sessions'; state.jobsTab = 'cloud'; render()"); await ready(mid); mid.run('render()');
    t.includes(html(mid), 'oj-table', 'a tablet upright: the table'); t.excludes(html(mid), 'office-nav', '…no side menu'); t.excludes(html(mid), 'data-action="jobs-tab"', '…nor tabs (V193: the bar along the bottom)');
  });

  await t.group('137f — the open job beside the table: opens, same buttons, closes, never left behind', async () => {
    const app = await office();
    const key = html(app).match(/<tr class="oj-row[^>]*data-arg="([^"]*ZZE1[^"]*)"/)[1];
    tap(app, 'cloud-tap', key); await until(() => /Eddie Works/.test((app.doc.getElementById('cloud-look-body') || {}).innerHTML || '') || app.state().cloudLook && app.state().cloudLook.doc);
    t.includes(html(app), 'id="office-side"', 'beside the list'); t.ok(!app.doc.querySelector('.bulk-sheet'), '…not a sheet'); t.ok(app.state().cloudLook.panel, '…marked so');
    t.ok(/oj-row is-sel"[^>]*ZZE1/.test(html(app)), 'its row is marked');
    app.run('render()'); t.includes(html(app), 'id="office-side"', 'it stays through a repaint');
    let hit = ''; app.sandbox.cloudLookCert = () => { hit = 'cert'; };
    app.fn('cloudLookBodyClick')({ target: { dataset: { look: 'cert' } } }); t.eq(hit, 'cert', 'the sheet’s own buttons');
    t.excludes(html(app), 'id="cloud-look-bring"', 'someone else’s job: no Bring');
    tap(app, 'office-look-close'); t.excludes(html(app), 'office-side', 'closed'); t.ok(!app.state().cloudLook, '…and gone');
    tap(app, 'cloud-tap', key); t.ok(app.fn('officeKey')({ key: 'Escape' }), 'Esc'); t.excludes(html(app), 'office-side', '…closes it too');
    t.eq(app.fn('officeKey')({ key: 'Escape' }), false, 'nothing open: Esc is left alone'); t.eq(app.fn('officeKey')({ key: 'a' }), false, '…other keys too');

    const mine = html(app).match(/<tr class="oj-row[^>]*data-arg="([^"]*ZZO1[^"]*)"/)[1];
    tap(app, 'cloud-tap', mine); t.includes(html(app), 'Bring onto this device', 'your own job: Bring');
    tap(app, 'office-go', 'settings'); t.ok(!app.state().cloudLook, 'leaving closes it');
    tap(app, 'office-go', 'jobs'); tap(app, 'cloud-tap', mine); tap(app, 'office-pick', ONE); t.ok(!app.state().cloudLook, '…as does another business');

    // from another page: the sheet, as ever
    t.eq(app.fn('officeTakesLook')({ from: 'certs' }), false, 'a job opened from another page keeps its sheet');
    const ph = dev(390, 844); ph.run("state.jobsTab = 'cloud'; state.view = 'sessions'; render()"); t.eq(ph.fn('officeTakesLook')({}), false, 'and a phone');
  });

  await t.group('137g — a changed window; without office.js; phones and Engineers as they were', async () => {
    const app = await office(); size(app, 1300, 900); t.eq(app.fn('officeResized')(), false, 'same layout: nothing redrawn');
    size(app, 820, 1180); t.eq(app.fn('officeResized')(), true, 'turned upright: redrawn'); t.excludes(html(app), 'office-nav', '…no menu');
    app.run("globalThis._omr = _officeMayRedraw; _officeMayRedraw = () => false"); size(app, 1440, 900); t.eq(app.fn('officeResized')(), false, 'never over typing or a sheet');
    app.run("_officeMayRedraw = globalThis._omr; state.view = 'entry'"); t.eq(app.fn('officeResized')(), false, 'nor the testing screen');

    const shot = (w, h, list, off) => { const a = dev(w, h, list); a.run('todayLineHTML = undefined; peopleLineHTML = undefined; historyLineHTML = undefined'); if (off) a.run("for (const k of Object.keys(globalThis)) if (/^_?(render)?[oO]ffice[A-Z]/.test(k)) globalThis[k] = undefined;");   // V193: Today's button is 138's
      const out = []; for (const v of ["state.view='sessions';state.jobsTab='phone'", "state.view='sessions';state.jobsTab='cloud'", "state.view='settings'"]) { a.run(v + ';render()'); out.push(html(a)); } a.out = out; return a; };
    const eng = [biz(BIG, 'engineer', 3, { def: true })];
    t.eq(J(shot(390, 844).out), J(shot(390, 844, undefined, true).out), 'a phone draws exactly what it did without office.js');
    t.eq(J(shot(1440, 900, eng).out), J(shot(1440, 900, eng, true).out), 'and an Engineer’s computer');
    const none = shot(1440, 900, undefined, true); t.excludes(none.out.join(''), 'office-', 'without it a computer has the phone’s screens');
    t.eq(none.run("(() => { try { for (const k of ['go','choose','pick','setup','sort','more','filter','mine','look-close','look-bring']) ACTIONS['office-' + k]('x'); return 'quiet'; } catch (e) { return String(e); } })()"), 'quiet', '…and a stray tap does nothing');
  });

  await t.group('137h — V192: its About line (V193: the release checks → 138g)', async () => {
    const idx = read('index.html'), at = (f) => idx.indexOf(`src="${f}"`), help = read('render-help.js');
    t.includes(read('sw.js'), "  './office.js',", 'office.js precached');
    t.ok(at('office.js') > at('retests.js') && at('office.js') < at('dispatch.js'), 'loaded after retests.js, before dispatch.js');
    t.includes(read('boot.js'), 'officeWatch()', 'boot listens for a changed window');
    t.excludes(help, 'A layout for running the business on a computer, or a tablet on its side', 'About: V192’s line rolled off (V195)');
  });
};
