/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   140 — V195: People, Clients and sites, Rules and setup, Settings and the pop-ups laid out wide (R101 8A).
     140a  who gets them; phones and Engineers keep theirs; the testing screen's sheets stay at the bottom.
     140b  People: the business picked, who is in it, what each may be done to, last used, invites, others.
     140c  Clients and sites: the table, the search, the client beside it, what each site says.
     140d  the same for your own list, and its sheets.
     140e  Rules and setup: a tab for each thing; certificates only where they are this business's.
     140f  Settings: the groups beside the page; search and groups ask before losing anything.
     140g  release V195: What's new, About, cache; no SQL, no new script; the device's word; without office.js.
   ⚠ CANNOT PROVE: how it looks. Real Chrome did, 1440 to 390, light and dark, Standard and Larger text. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const { tap, until, html, O, ED, TOM, BIG, ONE } = require('./103-v164.js').kit;
const { biz, TEAM, BOTH, SOLO, world, dev, area, size, el } = require('./139-v194.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const TWO = '0ddba11c-0000-4000-8000-000000000002', OL = '0ddba11c-0000-4000-8000-0000000000aa';
const pid = (n) => `d0d0d0d0-0000-4000-8000-${String(n).padStart(12, '0')}`;
const person = (org, user, name, role, x) => Object.assign({ business_id: org, user_id: user, name, role, is_you: user === O.id, email: name.toLowerCase() + '@example.com' }, x);
const PEOPLE = [person(BIG, O.id, 'Olive', 'owner'), person(BIG, ED, '<i>Eddie', 'engineer'), person(BIG, TOM, 'Tom', 'team_leader'), person(BIG, OL, 'Una', 'office'), person(ONE, ED, 'Elsewhere', 'engineer')];
const inv = (n, st, x) => Object.assign({ id: pid(90 + n), business_id: BIG, email: `r${n}@example.com`, name: 'Robin' + n, role: 'engineer', status: st, expires_at: '2026-12-27T10:00:00Z', decided_at: '2026-12-20T10:00:00Z', can_cancel: true }, x);

async function people(list, answers, w, h) {
  const srv = world([], list || TEAM, Object.assign({ business_people: () => PEOPLE, business_invites: () => [inv(1, 'waiting'), inv(2, 'joined'), inv(3, 'waiting', { business_id: ONE })],
    member_devices: (b) => b.u === ED ? [{ kind: 'iPhone', app_version: 'V195', last_used: '2020-01-02T10:00:00Z' }, { kind: 'Mac', app_version: 'V195', last_used: new Date().toISOString() }] : [] }, answers));
  const app = await dev(w || 1440, h || 900, list || TEAM, srv);
  await app.run(`_bizClient().then(c => businessTeamRead(c, ${J(O.id)}))`);
  app.run("setView('cloudBusiness')"); await tick(4);
  return app;
}
const PLACES = [[1, 'c', 'Sample Foods'], [2, 'c', 'Demo Motors', { cn: 'Jo Patel', cp: '0115 000' }], [3, 'c', '<i>Odd'],
  [10, 's', 'Unit 12', { c: pid(1) }], [11, 's', 'Unit 3', { c: pid(1), r: true, e: 12 }], [12, 's', 'Unit 7', { c: pid(1), r: true, e: 6 }], [13, 's', 'Unit 8', { c: pid(1), r: true, e: 1 }], [14, 's', 'Unit 9', { c: pid(1), r: true, e: 12, t: 'Gate' }], [15, 's', 'Workshop', { c: pid(2) }], [16, 's', 'Loose Hall']]
  .map(([n, k, name, x]) => Object.assign({ o: BIG, id: pid(n), k, n: name, t: '' }, x));
const DUE = { month: '2026-12', list: 'business', rows: [{ id: pid(11), n: 'Unit 3', on: '2026-12-02', due: '2027-12', r: true }, { id: pid(12), n: 'Unit 7', on: '2025-10-14', due: '2026-10', r: true }, { id: pid(13), n: 'Unit 8', on: '2026-12-05', due: '2026-12', r: true },
  { id: pid(14), n: 'Unit 9', on: '2025-10-01', due: '2026-10', r: true, next: { k: 'planned', who: 'Tom' } }, { id: pid(15), n: 'Workshop', on: '2026-12-18', due: '2027-12' }] };
async function clients(list, answers, w, h) {
  const srv = world([], list || TEAM, Object.assign({ business_places: () => PLACES, retest_due: () => DUE }, answers));
  const app = await dev(w || 1440, h || 900, list || TEAM, srv);
  await app.run(`_bizClient().then(c => placesRead(c, ${J(O.id)}))`);
  tap(app, 'office-go', 'clients'); await tick(6); app.run('render()'); await tick(6); app.run('render()');
  return app;
}
// The business shares nothing yet, but its setup and descriptions have been read.
const shared = (app) => app.run(`localStorage.setItem('pat:kit', ${J(J({ u: O.id, stamp: 'k', rows: [], pick: {} }))}); localStorage.setItem('pat:words', ${J(J({ u: O.id, orgs: {}, q: [], ok: [] }))})`);
const rowsOf = (h) => (h.match(/<tr class="oj-row[^>]*data-arg="[^"]+"/g) || []).map(x => x.match(/data-arg="([^"]+)"/)[1]);
const tabs = (app) => (html(app).match(/id="office-tab-\w+"/g) || []).map(x => x.slice(15, -1));
const lit = (app) => (html(app).match(/cloud-chip is-on" id="office-tab-(\w+)"/) || [])[1];

module.exports = async function () {
  await t.group('140a — who gets the wide pages; the pop-ups’ place goes with them', async () => {
    const app = await people(), on = (a) => a.doc.body.classList.contains('office-wide-on');
    t.includes(html(app), 'id="people-table"', 'a computer: a table'); t.ok(on(app), '…and pop-ups in the middle');
    app.run("state.view = 'entry'; officeAfterRender()"); t.ok(!on(app), 'the testing screen: sheets stay at the bottom');
    const tab = await people(TEAM, null, 820, 1180); t.includes(html(tab), 'id="people-table"', 'an upright tablet too'); t.ok(on(tab), '…pop-ups in the middle');
    for (const [who, list, w] of [['an Owner’s phone', TEAM, 390], ['the Office’s phone', [biz(BIG, 'office', 3, { def: true })], 390], ['an Engineer on a computer', [biz(BIG, 'engineer', 3, { def: true })], 1440]]) {
      const a = await people(list, null, w, w === 390 ? 844 : 900);
      t.excludes(html(a), 'people-table', who + ': the page as it was'); t.includes(html(a), 'id="biz-card-0"', '…its card'); t.ok(!on(a), '…sheets at the bottom');
      a.run("setView('settings')"); t.excludes(html(a), 'set-nav', '…Settings too'); t.includes(html(a), 'id="back-btn"', '…with Back'); a.run("setView('settingsClients')"); t.excludes(html(a), 'places-area', '…and Clients');
    }
    const css = read('styles.css'), at = css.indexOf('body.office-wide-on .bulk-sheet, body.office-wide-on .fail-sheet {');
    t.ok(at > 0 && /@media \(min-width: 700px\) \{\s*$/.test(css.slice(at - 60, at)), 'only from 700 wide, so a window made narrow has its sheet back at once'); t.includes(css.slice(at, at + 260), 'bottom: var(--kb-inset, 0px)', 'a tablet’s keyboard still lifts it');
  });

  await t.group('140b — People: the business picked, what may be done, last used, invites, the others', async () => {
    const both = BOTH.concat([biz(TWO, 'engineer', 4, { name: 'Third Co' })]), app = await people(both), h = html(app);
    t.eq((h.match(/id="biz-person-0-\d"/g) || []).length, 4, 'everyone in the business picked'); t.excludes(h, 'Elsewhere', '…nobody from another'); t.excludes(h, '<i>Eddie', 'a name is text');
    t.includes(h, 'data-action="biz-role" data-arg="' + BIG + ':' + ED, 'the Owner: Change role'); t.includes(h, 'data-action="biz-remove" data-arg="' + BIG + ':' + ED, '…and Remove'); t.excludes(h, 'data-arg="' + BIG + ':' + O.id, '…never on yourself');
    t.eq((h.match(/class="op-seat">Paid seat/g) || []).length, 2, 'an Engineer and a Team leader are paid seats'); t.eq((h.match(/class="op-seat">Free/g) || []).length, 2, '…the Owner and Office free');
    t.deepEq(app.srv.asked.filter(x => x.fn === 'member_devices').map(x => x.b.u).sort(), [ED, TOM, OL].sort(), 'last used: asked once for each, never for yourself');
    const cell = (u) => app.run(`businessUsedWords(_bizHeard.by[${J(BIG + ':' + u)}])`);
    t.eq(cell(ED), 'Today', 'the latest of their devices'); t.eq(cell(TOM), 'Not signed in', 'no devices: said'); t.eq(el(app, 'people-used-' + BIG + '-' + ED).textContent, 'Today', '…put in the cell without a redraw');
    app.run('render(); render()'); await tick(3); t.eq(app.srv.asked.filter(x => x.fn === 'member_devices').length, 3, '…and held, not asked again'); 
    const w = (ms) => app.run(`businessUsedWords({ ms: ${ms} })`), noon = new Date(); noon.setHours(12, 0, 0, 0); t.eq(w(noon.getTime() - 86400000), 'Yesterday', 'yesterday'); t.ok(/^\d\d\/\d\d\/\d{4}$/.test(w(noon.getTime() - 5 * 86400000)), 'then the date');
    t.eq(app.run('businessUsedWords({ ms: null, busy: true })') + app.run('businessUsedWords({ ms: null, busy: false })'), '…–', 'asking; and not known, claims nothing');
    t.includes(h, 'Robin1, Engineer', 'an invite'); t.eq((h.match(/data-action="biz-invite-share"/g) || []).length, 1, 'Share again only while it waits'); t.excludes(h, 'Robin3', '…another business’s isn’t here');
    t.includes(h, 'data-action="biz-invite" data-arg="' + BIG, 'Invite someone'); t.includes(h, 'data-action="biz-rename" data-arg="' + BIG, 'Rename');
    t.includes(h, 'Your other businesses', 'the rest are listed'); t.includes(h, 'data-action="biz-leave" data-arg="' + TWO, '…one they test for can be left'); t.includes(h, 'data-action="biz-main" data-arg="' + TWO, '…or made the main one'); t.excludes(h, 'data-action="biz-leave" data-arg="' + BIG, 'an Owner can’t leave their own');
    app.run("_biz().error = 'offline'; render()"); t.includes(html(app), 'No signal — showing what this computer last knew.', 'no signal: said, with the right word'); app.run("_biz().error = ''; _bizTeam = { u: '', people: [], invites: [] }; render()"); t.includes(html(app), 'id="people-none"', 'nobody read: said, no empty table');

    const tl = await people([biz(BIG, 'team_leader', 3, { def: true })]), th = html(tl); t.excludes(th, 'data-action="biz-role"', 'a Team leader changes no role'); t.eq((th.match(/data-action="biz-remove"/g) || []).length, 1, '…removes an Engineer only'); t.deepEq(tl.srv.asked.filter(x => x.fn === 'member_devices').map(x => x.b.u), [ED], '…and asks only about them'); t.includes(th, 'data-action="biz-leave" data-arg="' + BIG, '…and can leave');
    const solo = await people(SOLO); t.eq(solo.fn('officeAt')(), 'settings', 'on your own, Business is a page of Settings'); t.excludes(html(solo), 'people-table', '…the page as it was'); t.includes(html(solo), 'set-nav', '…beside the groups');
  });

  await t.group('140c — Clients and sites: the table, the search, the client beside it, what each site says', async () => {
    const app = await clients(), h = html(app);
    t.deepEq(rowsOf(h), [pid(3), pid(2), pid(1), '-'], 'by name, with sites under no client last'); t.excludes(h, '<i>Odd', 'a name is text'); t.includes(h, '3 clients, 7 sites. Shared with everyone in Big Co.', 'how many, and whose');
    t.includes(h, 'Jo Patel', 'the contact'); t.includes(h, '<td class="op-last">05/12/2026</td>', 'last tested: the latest of its sites'); t.includes(h, '<span class="muted">Not yet</span>', '…or not yet');
    t.excludes(h, 'id="places-side"', 'nothing open'); tap(app, 'client-toggle', pid(1)); const s = html(app).slice(html(app).indexOf('id="places-side"'));
    t.includes(html(app), 'oj-row is-sel" data-action="client-toggle" data-arg="' + pid(1), 'its row is marked'); t.includes(s, 'Sample Foods</h2>', 'the client, beside the table');
    t.ok(s.indexOf('Unit 3') < s.indexOf('Unit 7') && s.indexOf('Unit 9') < s.indexOf('Unit 12'), 'its sites in number order: 9 before 12'); t.excludes(s, 'Workshop', '…only its own');
    const site = (n) => { const a = s.indexOf('</b>', s.indexOf(n + '</b>')); return s.slice(a, s.indexOf('op-btns', a)); };
    t.includes(site('Unit 3'), 'Repeat, 12 months', 'a repeat site'); t.includes(site('Unit 3'), 'Tested 02/12/2026', '…and when'); t.includes(site('Unit 7'), 'is-bad">Overdue', 'overdue'); t.includes(site('Unit 8'), 'is-warn">Due this month', 'due this month');
    t.includes(site('Unit 9'), 'Planned for Tom', 'in hand: says so'); t.excludes(site('Unit 9'), 'Overdue', '…and isn’t called overdue'); t.includes(site('Unit 12'), 'Not tested yet', 'never tested');
    t.eq(app.run("JSON.stringify(_placesSiteState({ id: 'x', regular: true, every: 1 }, null))"), J({ sub: '', chip: ['Repeat, 1 month', 'is-accent'] }), 'with no due list nothing is claimed about when');
    t.includes(s, 'data-action="places-edit" data-arg="' + pid(11), 'Edit a site'); t.includes(s, 'data-action="places-remove" data-arg="' + pid(11), 'Remove'); t.includes(s, 'data-action="places-add" data-arg="' + pid(1), 'Add a site here');
    tap(app, 'places-edit', pid(11)); t.includes(html(app), 'id="places-sheet"', 'the same sheet as the phone’s'); t.eq(app.fn('officeKey')({ key: 'Escape' }), true, 'Esc'); 
    app.run("_placesUI().dialog = null; state.clientsPage.expandedClientId = " + J(pid(1)) + "; render()"); t.eq(app.fn('officeKey')({ key: 'Escape' }), true, 'Esc shuts the client'); t.excludes(html(app), 'id="places-side"', '…gone');
    tap(app, 'client-toggle', '-'); const l = html(app).slice(html(app).indexOf('id="places-side"')); t.includes(l, 'Loose Hall', 'the ones under no client'); t.excludes(l, 'id="places-side-edit"', '…which is no client to edit'); t.excludes(l, 'id="places-side-add"', '…nor add to');

    const n = app.srv.asked.length, a0 = (v) => { app.fn('placesSearch')(v); return rowsOf(area(app, 'places-area')); };
    t.deepEq(a0('workSHOP'), [pid(2)], 'search finds a client by its site'); t.deepEq(a0('patel'), [pid(2)], '…or its contact'); t.deepEq(a0('sample'), [pid(1)], '…or its name'); t.deepEq(a0('zz<b>'), [], 'nothing'); t.includes(area(app, 'places-area'), 'zz&lt;b&gt;', '…said, as text'); t.eq(app.srv.asked.length, n, 'and asks the cloud nothing');
    tap(app, 'places-open', BIG); t.eq(app.run('_placesUI().find'), '', 'opened again: the search is empty');

    const none = await clients(TEAM, { retest_due: () => null }); t.excludes(html(none), 'op-last', 'no due list: no Last tested column'); t.includes(html(none), 'id="places-table"', '…the rest is there');
    const own = await clients(TEAM); own.run("placesOpenList('')"); t.includes(html(own), 'Your own list.', 'My own list is one choice away'); t.includes(html(own), 'id="places-scope"', '…and back');
  });

  await t.group('140d — your own list: the same table, the phone’s own sheets and buttons', async () => {
    const app = await clients(SOLO, { business_places: () => [], retest_due: () => ({ month: '2026-12', rows: [{ id: 's1', n: 'Hall', on: '2026-12-02', due: '2027-12', r: true }] }) });
    app.run("state.clients = [{ id: 'c1', name: 'Church', contactName: 'Revd Hall' }, { id: 'c2', name: 'Bakery' }]; state.sites = [{ id: 's1', clientId: 'c1', name: 'Hall', regular: true, every: 12, notes: 'Key' }, { id: 's2', clientId: '', name: 'Loose' }]; state.clientsPage.expandedClientId = 'c1'; render()");
    const h = html(app); t.deepEq(rowsOf(h), ['c2', 'c1', '-'], 'by name'); t.excludes(h, 'id="places-scope"', 'only one list: no choice of list'); t.includes(h, 'data-action="client-add"', 'Add a client: your own');
    for (const [a, id] of [['client-rename', 'c1'], ['client-delete', 'c1'], ['site-add', 'c1'], ['site-rename', 's1'], ['site-assign', 's1'], ['site-delete', 's1']]) t.includes(h, `data-action="${a}" data-arg="${id}"`, a);
    t.includes(h, 'site-notes-mark', 'has notes'); t.includes(h, '02/12/2026', 'last tested');
    tap(app, 'site-rename', 's1'); t.includes(html(app), 'id="site-dialog-input"', 'Edit opens the phone’s sheet'); tap(app, 'site-dialog-cancel');
    tap(app, 'site-assign', 's1'); t.includes(html(app), 'id="assign-dialog-input"', 'Move too'); tap(app, 'site-assign-cancel');
    size(app, 390, 844); app.run('render()'); t.includes(html(app), 'class="client-card', 'a window made narrow: the phone’s list'); tap(app, 'site-assign', 's1'); t.includes(html(app), 'id="assign-dialog-input"', '…with Move still there');
  });

  await t.group('140e — Rules and setup: a tab for each thing, each showing only that', async () => {
    const app = await dev(1440, 900, TEAM, world([], TEAM)); app.run('unsavedChanges = () => false'); shared(app); tap(app, 'office-go', 'rules');   // the stand-in page has no boxes to compare
    t.deepEq(tabs(app), ['rules', 'qp', 'fails', 'words', 'multi', 'cert', 'content', 'screens'], 'the tabs, in order'); t.eq(lit(app), 'rules', 'opens on Rules'); t.eq((html(app).match(/class="office-tabs"/g) || []).length, 1, 'one row of them'); t.eq((html(app).match(/id="screen-title"/g) || []).length, 1, '…and one heading');
    t.includes(html(app), 'class="rules-cols"', 'two columns'); t.excludes(html(app), 'id="simple-section"', 'Engineer screens isn’t on it'); t.excludes(html(app), 'back-to-settings', 'no Back: the menu is there');
    const go = (k) => { tap(app, 'office-setup', k); return [app.state().view, lit(app), app.fn('officeAt')()]; }, has = (w) => html(app).includes(w);
    t.deepEq(go('qp'), ['businessKit', 'qp', 'rules'], 'Quick Pick'); t.ok(has('Quick Pick presets</h2>') && !has('Fail reasons</h2>') && !has('Multi Pick</h2>'), '…only that');
    t.deepEq(go('fails'), ['businessKit', 'fails', 'rules'], 'Fail reasons'); t.ok(has('Fail reasons</h2>') && !has('Quick Pick presets</h2>') && !has('Multi Pick</h2>'), '…only those');
    t.deepEq(go('multi'), ['businessKit', 'multi', 'rules'], 'Multi Pick'); t.ok(has('Multi Pick</h2>') && !has('Fail reasons</h2>'), '…only that');
    t.deepEq(go('words'), ['businessWords', 'words', 'rules'], 'Descriptions'); t.deepEq(go('screens'), ['businessRules', 'screens', 'rules'], 'Engineer screens'); t.ok(has('id="simple-section"') && !has('rules-cols'), '…only that'); t.deepEq(go('rules'), ['businessRules', 'rules', 'rules'], 'and back to Rules');
    t.deepEq(go('cert'), ['settingsReport', 'cert', 'rules'], 'Certificates stays under Rules and setup'); t.deepEq(go('content'), ['settingsReportContent', 'content', 'rules'], '…its content too'); app.fn('settingsBackNav')(); t.eq(app.state().view, 'settingsReportContent', 'after Save it stays on its tab');
    tap(app, 'office-go', 'settings'); app.run("setView('settingsReport')"); t.eq(app.fn('officeAt')(), 'settings', 'the same page from Settings is Settings’'); t.includes(html(app), 'set-nav', '…beside its groups');
    app.run(`state.view = 'settingsFails'; kitOpen(${J(BIG)})`); t.eq(lit(app), 'fails', 'opened from your own Fail reasons: that tab');
    const tl = await dev(1440, 900, [biz(BIG, 'team_leader', 3, { def: true })], world([], [biz(BIG, 'team_leader', 3, { def: true })])); shared(tl); tap(tl, 'office-go', 'rules'); t.excludes(html(tl), 'office-tab-cert', 'a Team leader can’t change certificates: no tab'); t.includes(html(tl), 'office-tab-screens', '…the rest are there');
    const other = [biz(BIG, 'owner', 3), biz(ONE, 'owner', 1, { def: true })], o = await dev(1440, 900, other, world([], other)); tap(o, 'office-pick', BIG); tap(o, 'office-go', 'rules'); t.excludes(html(o), 'office-tab-cert', 'not the main business: the settings here are another’s, so no tab');
    size(app, 390, 844); app.run(`kitOpen(${J(BIG)}, 'multi')`); t.ok(has('Quick Pick presets</h2>') && has('Fail reasons</h2>') && has('Multi Pick</h2>'), 'a phone: the whole page, whichever was asked for'); app.run(`rulesOpen(${J(BIG)}, 'screens')`); t.ok(has('id="simple-section"') && has('Test readings</h2>'), '…Rules too');
  });

  await t.group('140f — Settings: the groups beside the page; nothing typed is lost to them', async () => {
    const app = await dev(1440, 900, TEAM, world([], TEAM)); tap(app, 'office-go', 'settings');
    const on = () => (html(app).match(/set-nav-row is-on" id="set-nav-(\w+)"/) || [])[1];
    t.eq(on(), 'catCloud', 'opens on Account & Sync'); for (const w of ['id="set-signout"', 'id="set-sync"', 'Signed in as', 'data-arg="cloudDevices"', 'data-arg="cloudSubscription"', 'data-arg="cloudBusiness"']) t.includes(html(app), w, w);
    t.eq((html(app).match(/id="settings-search-input"/g) || []).length, 1, 'one search box'); t.eq((html(app).match(/id="screen-title"/g) || []).length, 1, 'one heading');
    tap(app, 'office-settings-group', 'catData'); t.deepEq([app.state().view, on()], ['settingsCategory', 'catData'], 'a group: its pages'); t.includes(html(app), 'data-page="settingsBackup"', '…listed');
    tap(app, 'settings-page', 'settingsBackup'); t.eq(on(), 'catData', 'a page keeps its group lit'); t.eq((html(app).match(/id="screen-title"/g) || []).length, 1, '…still one heading: the page’s'); t.includes(html(app), 'class="set-nav"', '…beside it');
    app.run("setView('settingsInstrument')"); t.eq(on(), 'catUser', 'a tester’s page is under Engineer & Tester'); app.run("setView('cloudDevices')"); t.eq(on(), 'catCloud', 'Your devices under Account & Sync');
    app.fn('refreshSettingsHubBodyOnly')(); tap(app, 'office-go', 'settings'); app.run("INPUT_ACTIONS['settings-search']('csv')"); t.includes(area(app, 'settings-hub-body'), 'data-page="settingsCsv"', 'search, in place'); t.eq(app.state().view, 'settings', '…same page');
    tap(app, 'office-settings-group', 'catHelp'); t.eq(app.state().settingsSearchQuery, '', 'a group clears the search'); t.includes(html(app), 'data-page="settingsAbout"', '…and shows its pages');
    app.run("setView('settingsAbout'); INPUT_ACTIONS['settings-search']('back')"); t.deepEq([app.state().view, app.state().settingsSearchQuery], ['settings', 'back'], 'typed from a page: the results take its place'); t.includes(html(app), 'value="back"', '…the word still in the box');

    app.run("setView('settingsUser'); unsavedWas = unsavedChanges; unsavedChanges = () => true; askedWas = 0; openChoiceSheet = (o) => { askedWas++; askedSheet = o; }");
    tap(app, 'office-settings-group', 'catHelp'); t.deepEq([app.state().view, app.run('askedWas')], ['settingsUser', 1], 'something not saved: a group asks first'); app.run("INPUT_ACTIONS['settings-search']('x')"); t.deepEq([app.state().view, app.run('askedWas')], ['settingsUser', 2], '…and so does the search'); tap(app, 'office-go', 'jobs'); t.eq(app.run('askedWas'), 3, '…and the menu');
    app.run('unsavedChanges = unsavedWas');
    let out = 0; app.sandbox.cloudSignOutAsk = () => { out++; }; tap(app, 'office-sign-out'); t.deepEq([app.state().view, out], ['cloudAccount', 1], 'Sign out goes to Account, where it says how it’s going, and asks as ever');
    tap(app, 'office-settings-page', 'cloudSync'); t.eq(app.state().view, 'cloudSync', 'See more: the Sync page');
  });

  await t.group('140g — release V195: What’s new, About, cache; no SQL, no new script; the device’s word; without office.js', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V195V195', 'APP_VERSION, and What’s new rolled (a feature release)');
    const sw = read('sw.js'), help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.includes(sw, "const CACHE_VERSION = 'pat-v195-1';", 'cache key pat-v195-1');
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>The office, finished on a computer.</strong>', '…this one'); t.includes(copy, 'Phones and the testing screen haven’t changed.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map(x => x.slice(11, 15))), J(['V195', 'V194', 'V193']), 'About: three versions'); t.includes(help, 'click a client to see its sites beside it', 'About: V195’s line');
    t.eq(fs.readdirSync(path.join(APP_DIR, 'supabase')).filter(f => /^v195/.test(f)).length, 0, 'no SQL');

    const app = await dev(1440, 900, TEAM, world([], TEAM)); t.eq(app.fn('thisDevice')(), 'computer', 'a computer'); size(app, 390, 844); t.eq(app.fn('thisDevice')(), 'phone', 'a phone');
    size(app, 1440, 900); app.run("openCloudLookSheet({ key: 'k', loading: true, from: 'certs', row: { title: 'Unit 1', client: '', date: '2026-12-01', mine: true, onPhone: false } })");
    const sheet = app.run("document.body.children.map(c => c.innerHTML).join('')"); t.includes(sheet, 'Bring onto this computer', 'a job in a pop-up says computer'); t.excludes(sheet, 'this phone', '…never phone');
    const off = await dev(1440, 900, TEAM, world([], TEAM)); off.run("for (const k of Object.keys(globalThis)) if (/^_?(render)?[oO]ffice[A-Z]/.test(k)) globalThis[k] = undefined");
    t.eq(off.run("(() => { try { for (const v of ['cloudBusiness', 'settingsClients', 'settings', 'settingsUser', 'settingsReport']) { state.view = v; render(); } rulesOpen(" + J(BIG) + "); kitOpen(" + J(BIG) + "); settingsBackNav(); INPUT_ACTIONS['settings-search']('a'); return thisDevice(); } catch (e) { return String(e); } })()"), 'phone', 'without office.js every page still opens, as on a phone');
  });
};
