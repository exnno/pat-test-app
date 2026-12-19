/* PATGo harness — group 125: V181, the simpler engineer mode.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R90 (17 Dec, Peter — 1A 2 4B 5A 7A, the list a–m). Olive (103's stand-in) is an
   Engineer in Big Co; One Ltd is her own, a business of just her. The database's half is
   proved in a real Postgres 16 with a Supabase stand-in (the whole schema.sql twice;
   V180's schema + the migration twice; 18 scenario checks each way; broken copies;
   isolation 44a).

     125a  WHO (1A): purely the firm's → the whole phone; paying for their own → only the
           firm's jobs; a Team leader, Office, the Owner, a business of one → nothing.
     125b  SETTINGS: each of a–m takes away its own pages and nothing else; the never-
           hidden ones; groups, search and the line that says so; off → all back.
     125c  THE LISTS (g): a page goes only once the business shares that kind.
     125d  JOBS: the list, the Overview, Edit selected, Job settings, the test screen —
           by the JOB's business; an own old job keeps every button.
     125e  DELETING (5A), retests, and "not yet exported".
     125f  the SQL in step; U1–U5; isolation 44a; the phone's list is the database's.
     125g  THE PAGE (2, 7A): one switch, the ticks under it, exactly the calls; an older
           cloud said; an Engineer reads it; heard while Settings is open.
     125h  release: V181; cache pat-v181; What's new one line; About V181 / V180 / V179;
           simple.js wired in, and PATGo without it. */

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
const AT = '2026-12-18T09:00:00.123456+00:00';
const ALL = ['cert', 'reports', 'csv', 'import', 'clients', 'retest', 'lists', 'words', 'setup', 'delete', 'copy', 'renumber', 'calc'];
const START = ['cert', 'reports', 'import', 'clients', 'retest', 'lists', 'setup', 'delete'];
const DOC = (x) => Object.assign({ readings: false, need: [], blank: false, earth: '0.15', photo: false, reason: false, place: false, simple: false, hide: START }, x);
const ROW = (o, x, r) => ({ o, d: DOC(x), r: r || 1, b: 'Tina', a: AT });
// Big Co (x.big: changes), One Ltd (own: its plan; '' not known, null: none of her own).
const LIST = (own, x = {}) => [Object.assign({ id: BIG, name: 'Big Co', role: 'engineer', def: true, n: 3, p: 'active', te: null, la: null }, x.big)]
  .concat(own === null ? [] : [Object.assign({ id: ONE, name: 'One Ltd', role: 'owner', def: false, n: 1 }, own ? { p: own, te: null, la: null } : {})], x.more || []);

function put(app, list, rows, kit) {
  app.run(`localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: Date.now(), list }))});
    localStorage.setItem('pat:rules', ${J(J({ u: O.id, stamp: 's', rows }))});
    localStorage.setItem('pat:kit', ${J(J({ u: O.id, stamp: 'k', rows: kit || [], pick: {} }))});`);
}
async function phone(list, rows, kit, srv) {
  const app = K.phone(srv || K.cloud(), list);
  await until(() => app.run("(state.cloud && state.cloud.status) || ''") === 'signed-in');
  app.run("planNote({ plan: 'active', trial_ends_at: null, lapsed_at: null }); state.reportSettings.enabled = true; state.retestRemindersEnabled = true; cloudPagesUnlocked = () => true;");
  put(app, list, rows, kit);
  app.run('state.sessions = []');
  app.stop();
  return app;
}
const html = (app) => { app.run('render()'); app.stop(); return app.doc.getElementById('app').innerHTML; };
const page = (app, v) => { app.run(`setView('${v}')`); app.stop(); return html(app); };
const hides = (app) => ALL.filter(k => app.run(`simpleHides('${k}')`));
const onJob = (app, biz) => ALL.filter(k => app.run(`simpleHidesOnJob({ id: 'x', items: [], businessId: '${biz}' }, '${k}')`));
function job(app, id, biz, x) {
  app.run(`state.sessions.unshift(Object.assign({ id: '${id}', name: 'J', site: 'Site ${id}', clientId: '', siteId: '', engineer: 'O', prefix: '', date: '2025-12-01', startNumber: 1, locked: false, businessId: '${biz}',
    items: [{ id: '${id}-1', assetNo: '1', itemType: 'Kettle', location: 'Bay', result: 'pass', notes: '' }] }, ${J(x || {})}));`);
}
const card = (h, id) => { const at = h.indexOf(`data-arg="${id}" data-open=`); const a = h.lastIndexOf('<div class="session-card', at); const b = h.indexOf('<div class="session-card', at); return h.slice(a, b === -1 ? undefined : b); };
const pages = (app) => app.run('SETTINGS_CATEGORIES.map(c => c.pages).reduce((a, b) => a.concat(b), []).filter(settingsPageVisible).join(" ")').split(' ');
const PRESET = { o: BIG, id: 'c1c1c1c1-0000-4000-8000-000000000001', k: 'p', n: 'Office', d: { items: ['PC'] }, r: 1 };
const FAILS = { o: BIG, id: 'c1c1c1c1-0000-4000-8000-000000000002', k: 'f', n: '', d: { reasons: ['Cut flex'], tags: {} }, r: 1 };
const MULTI = { o: BIG, id: 'c1c1c1c1-0000-4000-8000-000000000003', k: 'm', n: 'Desk', d: { items: ['PC', 'Lead'], qp: 1 }, r: 1 };

module.exports = async function run() {

  /* ------------------------------------------------------------------ 125a */
  await t.group('125a — who: the firm’s engineers; purely theirs → the whole phone, else only the firm’s jobs (1A)', async () => {
    const on = [ROW(BIG, { simple: true, hide: ALL })];
    const app = await phone(LIST('trial'), on);
    t.eq(J([hides(app), onJob(app, BIG), onJob(app, ONE)]), J([ALL, ALL, []]), 'own business put aside: the whole phone and the firm’s jobs — never her own old job');
    put(app, LIST(null), on);
    t.eq(J(hides(app)), J(ALL), 'no business of her own: the same');
    for (const own of ['active', 'comped', '']) {
      put(app, LIST(own), on);
      t.eq(J([hides(app), onJob(app, BIG), onJob(app, ONE)]), J([[], ALL, []]), `her own ${own || 'plan not known'}: every setting kept; the firm’s jobs simpler`);
    }
    for (const role of ['team_leader', 'office', 'owner']) {
      put(app, LIST(null, { big: { role } }), on);
      t.eq(J([hides(app), onJob(app, BIG)]), J([[], []]), `${role}: everything`);
    }
    put(app, LIST('trial'), [ROW(BIG, { hide: ALL })]);
    t.eq(J([hides(app), onJob(app, BIG)]), J([[], []]), 'the switch off: nothing, whatever is ticked');
    put(app, LIST('trial'), []);
    t.eq(J([hides(app), onJob(app, BIG)]), J([[], []]), 'no rules at all: nothing');
    const two = LIST(null, { more: [{ id: TWO, name: 'Other Co', role: 'engineer', def: false, n: 5, p: 'active', te: null, la: null }] });
    put(app, two, on);
    t.eq(J([hides(app), onJob(app, BIG), onJob(app, TWO)]), J([[], ALL, []]), 'two firms, one simpler: the phone keeps what the other needs');
    put(app, two, [ROW(BIG, { simple: true, hide: ['calc', 'csv'] }), ROW(TWO, { simple: true, hide: ['calc', 'words'] })]);
    t.eq(J(hides(app)), J(['calc']), '…both simpler: what both hide');
    put(app, LIST('trial'), on);
    t.eq(app.run("simpleHidesOnJob({ id: 'x', items: [] }, 'csv')"), true, 'a job naming no business is the main one’s');
    t.eq(app.run(`simpleHidesOnJob({ id: 'x', items: [], businessId: '${BIG}', [DEMO_SESSION_FLAG]: true }, 'csv')`), false, 'the example job: never');
    app.run('_tut = {}');
    t.eq(J([hides(app), onJob(app, BIG), app.run('simpleNoteHTML()')]), J([[], [], '']), 'a tutorial shows the real screens, whole');
    app.run('_tut = null');
    app.run(`localStorage.setItem('pat:rules', ${J(J({ u: 'someone-else', stamp: 's', rows: on }))})`);
    t.eq(J(hides(app)), J([]), 'somebody else’s record on the phone: nothing');
  });

  /* ------------------------------------------------------------------ 125b */
  await t.group('125b — Settings: each thing its own pages, nothing else; said; off → all back', async () => {
    const kit = [PRESET, FAILS, MULTI];
    const app = await phone(LIST('trial'), [ROW(BIG, {})], kit);
    const before = pages(app);
    const want = { cert: ['settingsReport', 'settingsReportContent'], reports: [], csv: ['settingsCsv'], import: [], clients: ['settingsClients'], retest: ['settingsRetest'],
      lists: ['settingsItems', 'settingsFails', 'settingsMultiPick'], words: ['settingsDescriptions'], setup: ['settingsSetup'], delete: [], copy: [], renumber: [], calc: ['settingsCalculator'] };
    t.ok(Object.keys(want).every(k => want[k].every(p => before.includes(p))), '(all of them there to begin with)');
    for (const k of ALL) {
      put(app, LIST('trial'), [ROW(BIG, { simple: true, hide: [k] })], kit);
      const now = pages(app);
      t.eq(J(before.filter(p => !now.includes(p)).sort()), J(want[k].slice().sort()), `${k}: exactly its own`);
    }
    put(app, LIST('trial'), [ROW(BIG, { simple: true, hide: ALL })], kit);
    const left = pages(app);
    for (const p of ['settingsUser', 'settingsReadings', 'settingsScanner', 'settingsLogging', 'settingsDisplay', 'settingsReminders', 'settingsBackup', 'settingsStorage', 'settingsReset',
      'settingsTutorials', 'settingsAbout', 'settingsGlossary', 'settingsContact', 'cloudAccount', 'cloudSync', 'cloudBusiness', 'photoManager']) t.ok(left.includes(p), `never hidden: ${p}`);
    let h = page(app, 'settings');
    t.excludes(h, 'Clients &amp; Retests', 'a group with nothing left goes');
    t.excludes(h, 'Reports &amp; Exports', '…and Reports & Exports');
    t.includes(h, 'Big Co keeps PATGo simple for engineers, so some settings aren’t shown. Nothing of yours is deleted.', 'said, on Settings');
    t.includes(h, 'Test readings, the scanner and the tools you use while testing', 'a group’s line names only what is in it');
    app.run("state.settingsSearchQuery = 'clients'");
    h = html(app);
    t.ok(h.includes('No settings match') && h.includes('Big Co keeps PATGo simple'), 'searched for: not found, and why');
    app.run("state.settingsSearchQuery = ''");
    t.excludes(page(app, 'settingsReminders'), 'data-arg="settingsRetest"', 'no button to a page that isn’t there');
    put(app, LIST('trial'), [ROW(BIG, { simple: true })], kit);
    t.eq(app.run("simpleBlurb('catReports')"), 'The CSV export', 'as it starts: the CSV export is still there');
    app.run("state.view = 'settings'; settingsOpenCategory('catReports')");
    t.eq(app.state().view, 'settingsCsv', '…and opens straight to it');
    app.run(`state.view = 'settings'; rulesOpen('${BIG}')`);
    t.includes(html(app), 'id="simple-list"', 'See what’s hidden: the list');
    app.run('rulesBack()');
    t.eq(app.state().view, 'settings', '…and Back is Settings');
    put(app, LIST('trial'), [ROW(BIG, { hide: ALL })], kit);
    t.eq(J(pages(app)), J(before), 'off again: every page back');
    t.excludes(page(app, 'settings'), 'simple-note', '…and nothing said');
    put(app, LIST('active'), [ROW(BIG, { simple: true, hide: ALL })], kit);
    t.ok(before.every(p => pages(app).includes(p)), 'paying for her own: every page');
    t.excludes(page(app, 'settings'), 'simple-note', '…and nothing said');
  });

  /* ------------------------------------------------------------------ 125c */
  await t.group('125c — Quick Pick, Fail Reasons, Multi Pick: each page goes only while the business shares that kind (g)', async () => {
    const on = [ROW(BIG, { simple: true })];
    const app = await phone(LIST('trial'), on);
    const lists = () => ['settingsItems', 'settingsFails', 'settingsMultiPick'].map(p => app.run(`settingsPageVisible('${p}')`));
    t.eq(J(lists()), J([true, true, true]), 'nothing shared: the person’s own are what their jobs use');
    put(app, LIST('trial'), on, [PRESET]); t.eq(J(lists()), J([false, true, true]), 'presets');
    put(app, LIST('trial'), on, [FAILS]); t.eq(J(lists()), J([true, false, true]), 'fail reasons');
    put(app, LIST('trial'), on, [MULTI]); t.eq(J(lists()), J([true, true, false]), 'multi-picks');
  });

  /* ------------------------------------------------------------------ 125d */
  await t.group('125d — the buttons on a job go by ITS business; an own old job keeps them all (4B, V180 10A)', async () => {
    const app = await phone(LIST('trial'), [ROW(BIG, { simple: true, hide: ALL })]);
    const R = { retestTrack: true, retestMonths: 12 };
    job(app, 'own', ONE, R); job(app, 'firm', BIG, R);
    let h = page(app, 'sessions');
    const c = card(h, 'firm'), o = card(h, 'own');
    t.ok(!/data-action="(copy|export|delete)-session"/.test(c), 'the firm’s job: no Copy, Share or bin');
    t.ok(/copy-session/.test(o) && /export-session/.test(o) && /delete-session/.test(o), 'her own: all three');
    t.ok(/phone-card btns-0"/.test(c) && !/btns-/.test(o), '…the space they took goes to the words');
    t.ok(/\.phone-card > \.icon-btn-sm:last-child \{ grid-column: 4; \}/.test(read('styles.css')), '…and fewer than three sit to the right');
    t.ok(h.includes('id="new-session-btn"') && !h.includes('import-session-btn'), 'New job, and no Import');
    t.excludes(h, 'id="reports-btn"', 'no Reports button');
    const over = (id, sel) => { app.run(`openSession('${id}'); setView('overview'); ${sel ? "state.selectionMode = true; state.selectedIndices = [0]; state.bulkEdit.menuOpen = true;" : 'state.selectionMode = false;'}`); return html(app); };
    h = over('firm');
    t.ok(!h.includes('id="copy-btn"') && !h.includes('id="export-btn"') && h.includes('id="edit-session-btn"') && h.includes('id="select-mode-btn"'), 'Overview: no CSV; Job settings and Select items stay');
    h = over('own');
    t.ok(h.includes('id="copy-btn"') && h.includes('id="export-btn"') && h.includes('id="produce-report-btn"'), '…her own: the CSV and the certificate');
    h = over('firm', true);
    t.ok(!/bulk-renumber-btn|bulk-move-btn|bulk-move-to-btn/.test(h) && h.includes('data-bulk-edit="location"') && h.includes('data-bulk-edit="delete"'), 'Edit selected: no Renumber or Move; changing and deleting items stay');
    h = over('own', true);
    t.ok(/bulk-renumber-btn/.test(h) && /bulk-move-btn/.test(h) && /bulk-move-to-btn/.test(h), '…her own: all');
    const settings = (id) => { app.run(`state.selectionMode = false; openSession('${id}'); ACTIONS['edit-session']();`); return html(app); };
    h = settings('firm');
    t.ok(!h.includes('ef-dup-btn') && !h.includes('id="ef-retest"') && h.includes('id="ef-locked"') && h.includes('id="ef-save"'), 'Job settings: no Duplicate, no retest; locking and the rest stay');
    h = settings('own');
    t.ok(h.includes('ef-dup-btn'), '…her own: Duplicate');
    const entry = (id) => { app.run(`openSession('${id}'); state.cursor = 0; loadFormForCursor();`); return html(app); };
    t.ok(!entry('firm').includes('renumber-from-btn') && entry('own').includes('renumber-from-btn'), 'the test screen: Renumber from here, the same');
    // As it starts: CSV, copying and renumbering are there.
    put(app, LIST('trial'), [ROW(BIG, { simple: true })]);
    h = page(app, 'sessions');
    t.ok(/copy-session/.test(card(h, 'firm')) && /export-session/.test(card(h, 'firm')), 'as it starts: the CSV buttons stay (c)');
    h = over('firm', true);
    t.ok(/bulk-renumber-btn/.test(h) && /bulk-move-btn/.test(h), '…and Renumber and Move (k, l)');
    t.includes(settings('firm'), 'ef-dup-btn', '…and Duplicate');
    // Paying for her own: the firm's jobs only.
    put(app, LIST('active'), [ROW(BIG, { simple: true, hide: ALL })]);
    app.run('state.selectionMode = false');
    h = page(app, 'sessions');
    t.ok(h.includes('import-session-btn') && !/copy-session/.test(card(h, 'firm')) && /copy-session/.test(card(h, 'own')), 'paying for her own: Import stays, the firm’s jobs are simpler');
    // Links to a page that isn't there.
    put(app, LIST('trial'), [ROW(BIG, { simple: true })]);
    t.excludes(app.run('placesFormHint()'), 'Settings → Clients', 'New job doesn’t send her to a Clients page she hasn’t got');
    app.run(`localStorage.setItem('pat:places', ${J(J({ u: O.id, at: 1, rows: [{ o: BIG, id: 'd1d1d1d1-0000-4000-8000-000000000001', k: 'c', c: null, n: 'Acme' }], q: [] }))})`);
    const big = app.run('placesBizHTML(businessList()[0], 0)');
    t.ok(big.includes('biz-places-0') && !big.includes('places-open'), '…nor the Business page');
    put(app, LIST('active'), [ROW(BIG, { simple: true })]);
    t.ok(app.run('placesBizHTML(businessList()[0], 0)').includes('places-open'), '…there when the page is');
    app.run("localStorage.removeItem('pat:places')");
    t.includes(app.run('placesFormHint()'), 'Settings → Clients', '…and New job says so');
  });

  /* ------------------------------------------------------------------ 125e */
  await t.group('125e — deleting a job with items (5A); retests; “not yet exported”', async () => {
    const app = await phone(LIST('trial'), [ROW(BIG, { simple: true, hide: ALL })]);
    const R = { retestTrack: true, retestMonths: 12 };
    job(app, 'own', ONE, R); job(app, 'empty', BIG, { items: [] }); job(app, 'firm', BIG, R);
    const h = page(app, 'sessions');
    t.ok(/delete-session/.test(card(h, 'empty')), 'an empty job can always be deleted');
    app.run("deleteSessionAsk('firm')");
    t.ok(app.toasts.some(x => x === 'Ask Big Co to delete this one'), 'asked for some other way: said');
    t.eq(app.doc.body.children.filter(c => c && /bulk-sheet/.test(c.className || '')).length, 0, '…and nothing offered');
    app.run("deleteSessionAsk('empty')");
    t.ok(app.doc.body.children.some(c => c && /bulk-sheet/.test(c.className || '')), '…the empty one asks as ever');
    put(app, LIST('trial'), [ROW(BIG, { simple: true, hide: [] })]);
    t.ok(/delete-session/.test(card(page(app, 'sessions'), 'firm')), 'that one unticked: the bin is back');
    // Retests.
    const due = () => [app.run('activeRetestReminders().length'), /open-retest-reminders/.test(page(app, 'sessions')), app.run("state.view = 'retestReminders'; render(); state.view")];
    t.eq(J(due()), J([2, true, 'retestReminders']), 'retests shown: both jobs chased');
    put(app, LIST('trial'), [ROW(BIG, { simple: true })]);
    app.run("state.sessionFilter = 'all'");
    t.eq(J(due()), J([0, false, 'sessions']), 'hidden: no banner, and the page goes to the Jobs list');
    t.excludes(html(app), 'value="retestdue"', '…nor the filter');
    t.eq(J([app.state().retestRemindersEnabled, app.state().sessions.find(s => s.id === 'firm').retestTrack]), J([true, true]), '⚠ the switch and the job untouched');
    put(app, LIST('active'), [ROW(BIG, { simple: true })]);
    t.eq(app.run('activeRetestReminders().map(s => s.id).join()'), 'own', 'paying for her own: her own jobs are chased, not the firm’s');
    const hh = page(app, 'sessions');
    t.ok(!card(hh, 'firm').includes('retest-chip') && card(hh, 'own').includes('retest-chip'), '…the same on the cards');
    app.run("state.sessionFilter = 'retestdue'");
    t.eq(app.run("state.sessions.filter(sessionMatchesControlFilters).map(s => s.id).join()"), 'own', '…and the filter');
    // Not yet exported: no CSV and no certificate to make → nothing owed.
    app.run("state.sessionFilter = 'all'");
    t.eq(app.run('unexportedSessionCount()'), 3, 'the CSV shown: all three counted, as before');
    put(app, LIST('trial'), [ROW(BIG, { simple: true, hide: ['csv'] })]);
    t.eq(app.run('unexportedSessionCount()'), 1, 'the CSV hidden: only her own job is hers to export');
    app.run('reviewUnexported()');
    t.eq(app.run("state.sessions.filter(sessionMatchesControlFilters).map(s => s.id).join()"), 'own', '…and the list it opens agrees');
  });

  /* ------------------------------------------------------------------ 125f */
  await t.group('125f — the SQL in step; U1–U5; isolation 44a; the phone’s list is the database’s', () => {
    const mig = read('supabase/v181-simpler-mode.sql'), end = '-- ================================================================ end V181\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V181\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 3000, 'the migration has its definitions');
    t.ok(read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets them byte for byte, as schema.sql’s last section');
    const app = freshApp();
    const sq = (l) => l.map(k => `'${k}'`).join(',');
    t.includes(block, `unnest(array[${sq(JSON.parse(app.run('JSON.stringify(RULES_HIDES)')))}])`, 'the same things, in the same order');
    t.includes(block, `hide := '${app.run('JSON.stringify(RULES_HIDE_START)')}'::jsonb;`, '…and the same ones ticked to begin with');
    t.eq(app.run('SIMPLE_THINGS.map(x => x.k).join()'), ALL.join(), 'the page lists every one, once');
    t.eq(app.run('RULES_HIDE_START.join()'), START.join(), 'as agreed (R90): a, b, d, e, f, g, i, j');
    t.includes(block, 'who := public._place_gate(o, true);', 'set by the Owner, a Team leader or the Office (7A)');
    t.includes(block, "if not body ? 'simple' and r.doc ? 'simple'", '⚠ an older phone saving a rule doesn’t switch it off');
    t.includes(block, "if not body ? 'hide' and r.doc ? 'hide'", '…nor lose the ticks');
    t.excludes(block, 'public.sessions', 'no job is ever refused for it');
    for (let n = 1; n <= 5; n++) t.ok(new RegExp('^select ' + n + ", '", 'm').test(mig), `self-check U${n}`);
    t.includes(read('supabase/isolation-test.sql'), "['44a|", 'isolation 44a');
  });

  /* ------------------------------------------------------------------ 125g */
  await t.group('125g — the page: one switch, the ticks under it, exactly the calls; heard while Settings is open (2, 7A)', async () => {
    const srv = K.cloud(); srv.rows = []; srv.saves = []; srv.old = false; srv.n = 0;
    const base = srv.fetchImpl;
    srv.fetchImpl = async (url, init = {}) => {
      const p = String(url).split('?')[0].replace(/^https:\/\/[^/]+/, '');
      if (p === '/rest/v1/rpc/business_rules') return json({ stamp: 'n' + (++srv.n), rows: srv.rows });
      if (p !== '/rest/v1/rpc/rules_save') return base(url, init);
      const b = JSON.parse(init.body); srv.saves.push(b);
      const d = Object.assign({}, b.doc); if (srv.old) { delete d.simple; delete d.hide; }
      const had = srv.rows.find(r => r.o === b.o), row = { o: b.o, d, r: (had ? had.r : 0) + 1, b: 'Olive', a: AT };
      srv.rows = [row];
      return json({ changed: false, row });
    };
    const office = LIST(null, { big: { role: 'office' } });
    const app = await phone(office, [], [], srv);
    const set = async (action, on, arg) => { app.run(`CHANGE_ACTIONS['${action}'](${on}, { dataset: { arg: '${arg}' } })`); await until(() => !app.state().rulesUI.busy); app.stop(); };
    app.run(`rulesOpen('${BIG}')`);
    let h = html(app);
    t.ok(h.includes('Simpler PATGo for engineers') && h.includes('Off — engineers see everything') && !h.includes('simple-hide-'), 'off: one switch and nothing under it');
    await set('rules-set', true, 'simple');
    t.eq(J(srv.saves), J([{ o: BIG, doc: DOC({ need: ['earth', 'insulation'], simple: true }), was: null }]), 'one tap: on, with the agreed ones ticked');
    h = html(app);
    t.eq(J(ALL.filter(k => new RegExp(`id="simple-hide-${k}"[^>]* checked`).test(h))), J(START), '…shown under it');
    t.ok(h.includes('Team leaders see everything. An engineer who pays for their own PATGo keeps all their settings, and only jobs for Big Co are simpler.'), '…and who it is for');
    await set('simple-hide', true, 'calc'); await set('simple-hide', false, 'clients');
    t.eq(J([srv.saves[2].doc.hide, srv.saves[2].was]), J([['cert', 'reports', 'import', 'retest', 'lists', 'setup', 'delete', 'calc'], 2]), 'a tick each way, naming the change it began from');
    await set('simple-hide', true, 'logging');
    t.eq(srv.saves.length, 3, 'something not on the list: never sent');
    t.eq(app.run(`rulesOf('${BIG}')`), null, '⚠ the mode is not a rule: no job asks for anything');
    t.includes(app.run('rulesBizHTML(businessList()[0], 0)'), 'Simpler PATGo for engineers: on', 'the Business page says it is on');
    await set('rules-set', false, 'simple');
    t.eq(J([srv.saves[3].doc.simple, srv.saves[3].doc.hide.length]), J([false, 8]), 'off in one tap, the ticks kept for next time');
    srv.old = true;
    await set('rules-set', true, 'simple');
    t.ok(app.toasts.some(x => /V181 database update/.test(x)), 'a cloud without the V181 SQL: said');
    t.ok(!/id="rules-simple"[^>]* checked/.test(html(app)), '…and the switch is off, as it is');
    // An Engineer reads it.
    const eng = await phone(LIST(null), [ROW(BIG, { simple: true, hide: ['calc'] })]);
    eng.run(`rulesOpen('${BIG}')`);
    h = html(eng);
    t.ok(h.includes('<ul class="rules-lines" id="simple-list"><li>Resistance Calculator</li></ul>') && !h.includes('simple-hide-') && /id="rules-simple"[^>]* disabled/.test(h), 'an Engineer: what’s hidden, nothing to change');
    // Heard while a screen it changes is open.
    const s2 = K.cloud(); s2.rows = [ROW(BIG, { simple: true, hide: ['calc'] }, 2)];
    const live = await phone(LIST(null), [ROW(BIG, {})], [], s2);
    live.run("setView('settings'); window.__n = 0; _syncRepaintApp = () => { window.__n++; };");
    const hear = (rows) => live.run(`rulesRead({ rpc: () => Promise.resolve({ data: { stamp: 'z' + Math.random(), rows: ${J(rows)} }, error: null }) }, '${O.id}')`);
    await hear(s2.rows); live.stop();
    t.eq(J([live.run('window.__n'), live.run("simpleHides('calc')")]), J([1, true]), 'switched on while Settings is open: it changes there and then');
    await hear([ROW(BIG, { simple: true, hide: ['calc'], photo: true }, 3)]);
    t.eq(live.run('window.__n'), 1, 'another rule: no repaint there');
    live.run("setView('sessions'); state.newForm.show = true");
    await hear([ROW(BIG, {}, 4)]);
    t.eq(live.run('window.__n'), 1, '⚠ never over a New job being typed');
  });

  /* ------------------------------------------------------------------ 125h */
  await t.group('125h — release: V181, cache pat-v181, What’s new one line, About V181 / V180 / V179; simple.js wired in', () => {
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION'), 'V181', 'APP_VERSION V181');
    t.eq(rel.run('WELCOME_VERSION'), 'V181', 'What’s new rolled (a feature release)');
    const sw = read('sw.js');
    t.includes(sw, "const CACHE_VERSION = 'pat-v181';", 'cache key pat-v181');
    t.includes(sw, "  './simple.js',         // V181", 'simple.js precached');
    const idx = read('index.html');
    t.ok(idx.indexOf('src="rules.js"') < idx.indexOf('src="simple.js"') && idx.indexOf('src="simple.js"') < idx.indexOf('src="scanner.js"'), 'simple.js after rules.js, before the input files');
    t.includes(read('simple.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'the copyright');
    const core = read('render-core.js'), at = core.indexOf('<ul class="welcome-list sheet-scroll">');
    const copy = core.slice(at, core.indexOf('</ul>', at));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line');
    t.includes(copy, '<li><strong>Engineers working for you?</strong>', '…the simpler mode');
    t.includes(copy, 'Working on your own, nothing changes.</li>', '…and who it isn’t for');
    const help = read('render-help.js');
    const x = help.indexOf('<p><strong>V181</strong>'), y = help.indexOf('<p><strong>V180</strong>'), z = help.indexOf('<p><strong>V179</strong>');
    t.ok(x > -1 && y > x && z > y, 'About: V181, V180, V179');
    t.eq((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).length, 3, 'About: three versions');
    t.includes(help, 'A business can make PATGo simpler for its engineers', 'About: V181’s line');
    for (const skip of ['simple.js', 'rules.js', 'business.js', 'kit.js']) {
      const none = freshApp({ skip: [skip], tolerateLoadErrors: true });
      let drew = '';
      try {
        drew = none.run("state.reportSettings.enabled = true; state.retestRemindersEnabled = true; state.newForm = { name: '', site: 'S1', engineer: 'A', prefix: '', startNo: '1', show: true, clientId: '', siteId: '' }; createSession(); state.form.itemType = 'Odd'; state.form.location = 'X'; passClicked(); const out = []; for (const v of ['sessions', 'overview', 'settings', 'settingsReminders']) { setView(v); out.push(document.getElementById('app').innerHTML); } out.join('')");
        none.stop && none.stop();
      } catch (e) { drew = 'threw ' + e.message; }
      t.ok(drew.includes('copy-session') && drew.includes('delete-session') && drew.includes('reports-btn') && drew.includes('import-session-btn') && drew.includes('Clients &amp; Retests') && drew.includes('data-arg="settingsRetest"'), `without ${skip}: nothing hidden, everything draws`);
    }
  });
};
