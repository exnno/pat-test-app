/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   143 — V197: which business a job is for (R103).
     143a  the tag: the business's own name; two or more businesses only; a business put aside; the example job.
     143b  colours: given, kept, picked; garbage; a business joined or left never changes another's.
     143c  where it shows: Jobs list, Overview, Reports, Jobs for you, the cloud list, a look, the last 30 days, the office table.
     143d  New job: a button each, none pressed; Start waits; in place, nothing typed lost; plan ended; tutorials; Retests.
     143e  the same site under another business: said once, never in the way.
     143f  the Jobs list by business.
     143g  the testing screen, a certificate and a CSV are left alone.
     143h  release V197: What's new, About, cache; no SQL, no new script; the storage key.
   ⚠ CANNOT PROVE: how it looks. Real Chrome did. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const ID = (n) => `c1c1c1c1-0000-4000-8000-00000000000${n}`;
const ONE = ID(1), BIG = ID(2), THIRD = ID(3), GONE = ID(9);
const biz = (id, name, role, o) => Object.assign({ id, name, role, def: false, n: 3 }, o);
const TWO = [biz(ONE, 'One Ltd', 'owner', { def: true }), biz(BIG, 'Big & Co', 'engineer')];
const put = (app, list) => app.run(`localStorage.setItem('pat:businesses', ${J(J({ u: 'me', at: Date.now(), list }))})`);
const job = (id, site, business, o) => Object.assign({ id, name: 'Job ' + id, site, clientId: '', siteId: '', engineer: 'Pat', prefix: '', date: '2026-12-20', startNumber: 1, startPad: 0,
  items: [{ id: 'i' + id, assetNo: '1', location: 'Desk', itemType: 'Lead', result: 'pass', notes: '' }], locked: false, notes: '', certNo: '' }, business ? { businessId: business } : {}, o);
function phone(list, jobs) {
  const app = freshApp(), s = app.state();
  s.welcomeSeen = true; s.onboardedV33Seen = true;
  put(app, list || TWO);
  s.sessions = jobs || [job('a', 'Acme — Unit 1'), job('b', 'Beta — Unit 2', BIG)];
  s.view = 'sessions'; s.newForm.show = false;
  app.fn('render')();
  return app;
}
const html = (app) => app.doc.getElementById('app').innerHTML;
const act = (app, a, arg) => app.run(`ACTIONS[${J(a)}](${J(arg)})`);
const tag = (app, id) => app.fn('businessTagHTML')(id);
const sheet = (app) => { const x = app.doc.querySelectorAll('.bulk-sheet'); return x.length ? x[x.length - 1].innerHTML : ''; };
const click = (app, id) => app.doc.getElementById(id).click();
function form(app, client, site, open) {
  if (!open) act(app, 'new-session');
  const set = (id, v) => { app.doc.getElementById(id).value = v; };
  set('nf-client', client); set('nf-site', site); set('nf-engineer', 'Pat'); set('nf-name', ''); set('nf-prefix', ''); set('nf-start', '1');
}

module.exports = async function run() {
  await t.group('143a — V197: the tag', async () => {
    const app = phone();
    t.eq(tag(app, BIG), '<span class="biz-tag biz-c-purple">Big &amp; Co</span>', 'the name, as safe text, in its colour');
    t.eq(tag(app, ''), '', 'no business: nothing'); t.eq(tag(app, GONE), '', 'not one of yours: nothing');
    t.includes(app.fn('businessJobTagHTML')(app.state().sessions[0]), 'One Ltd', 'a job naming none: the main one’s');
    t.eq(app.fn('businessJobTagHTML')(job('d', 'X', BIG, { [app.run('DEMO_SESSION_FLAG')]: true })), '', 'the example job: none');
    app.run('_tut = {}'); t.eq(app.fn('businessJobTagHTML')(app.state().sessions[1]), '', 'a tutorial: none'); app.run('_tut = null');
    put(app, [biz(ONE, ' ', 'owner', { def: true }), TWO[1]]); t.includes(tag(app, ONE), '>Unnamed business<', 'no name yet: said, never “Your business”');
    put(app, [TWO[0]]); t.eq(tag(app, ONE), '', 'one business: nothing changes');
    app.fn('render')(); t.excludes(html(app), 'biz-tag', '…on the Jobs list either'); t.excludes(html(app), 'biz-filter', '…no filter'); t.eq(app.fn('businessColoursHTML')(), '', '…no colours to pick');
    put(app, [biz(ONE, 'One Ltd', 'owner', { n: 1, p: 'lapsed' }), biz(BIG, 'Big & Co', 'engineer', { def: true })]);
    t.eq(tag(app, BIG), '', 'purely the firm’s engineer: the firm’s jobs aren’t marked'); t.includes(tag(app, ONE), 'One Ltd', '…one of their own is');
    put(app, [biz(ONE, 'One Ltd', 'owner', { n: 1, p: 'lapsed' }), biz(BIG, 'Big & Co', 'engineer', { def: true }), biz(THIRD, 'Third', 'engineer')]); t.includes(tag(app, BIG), 'Big', '…and with two firms, both are');
  });
  await t.group('143b — V197: colours', async () => {
    const app = phone(), now = () => app.fn('businessColours')(), kept = () => app.run("localStorage.getItem('pat:bizColours')");
    t.deepEq(now(), { [ONE]: 'blue', [BIG]: 'purple' }, 'given in order'); t.eq(kept(), null, 'nothing written by drawing');
    t.eq(app.run('BIZ_COLOURS.join()'), 'blue,purple,cyan,pink,brown,grey', 'never green, red or amber');
    act(app, 'biz-colour', ONE + '|purple'); t.eq(kept(), J({ [ONE]: 'purple', [BIG]: 'purple' }), 'picked: kept, and the other stays as it was');
    act(app, 'biz-colour', ONE + '|green'); act(app, 'biz-colour', GONE + '|pink'); t.eq(kept(), J({ [ONE]: 'purple', [BIG]: 'purple' }), 'a colour or business there isn’t: ignored');
    app.run("localStorage.removeItem('pat:bizColours')");
    app.fn('businessFromRows')('me', TWO.map((b) => ({ id: b.id, name: b.name, role: b.role, is_default: b.def, members: 3 })));
    t.eq(kept(), J({ [ONE]: 'blue', [BIG]: 'purple' }), 'written down when the list is read');
    put(app, [biz(THIRD, 'Third', 'engineer'), TWO[1], TWO[0]]); t.deepEq(now(), { [BIG]: 'purple', [ONE]: 'blue', [THIRD]: 'cyan' }, 'another joined, first in the list: the others keep theirs');
    app.run("localStorage.setItem('pat:bizColours', '[1]')"); t.eq(Object.keys(now()).length, 3, 'garbage: given again');
    app.run(`localStorage.setItem('pat:bizColours', ${J(J({ [ONE]: 'red', [BIG]: '"><b>' }))})`); t.deepEq([now()[ONE], now()[BIG]], ['cyan', 'purple'], 'a colour that isn’t one: given again');
    put(app, [1, 2, 3, 4, 5, 6, 7].map((n) => biz(ID(n), 'B' + n, 'engineer'))); app.run("localStorage.removeItem('pat:bizColours')"); t.eq(now()[ID(7)], 'blue', 'more businesses than colours: round again');
    const set = phone(); set.state().view = 'settingsDisplay'; set.fn('render')(); const h = html(set);
    t.includes(h, 'id="biz-colours"', 'Settings → Theme & Sound'); t.eq((h.match(/data-action="biz-colour"/g) || []).length, 12, 'six each'); t.eq((h.match(/class="biz-swatch [^>]*aria-pressed="true"/g) || []).length, 2, 'one picked each');
    set.run("showToast = (m) => { said = m; }; localStorage.setItem = () => { throw new Error('full'); }"); act(set, 'biz-colour', ONE + '|pink'); t.includes(set.run('said'), 'couldn’t be saved', 'storage full: said');
  });
  await t.group('143c — V197: where it shows', async () => {
    const app = phone();
    const cards = html(app).split('phone-card').slice(1);
    t.ok(cards.length === 2 && cards.some((c) => c.includes('Unit 1') && c.includes('>One Ltd<')) && cards.some((c) => c.includes('Unit 2') && c.includes('>Big &amp; Co<')), 'each job’s card, its own');
    app.state().activeId = 'b'; app.state().view = 'overview'; app.fn('render')(); t.includes(html(app), '<p class="biz-for" id="job-biz">For <span class="biz-tag biz-c-purple">Big &amp; Co</span></p>', 'the job’s Overview');
    app.state().view = 'reports'; app.fn('render')(); t.eq((html(app).match(/biz-tag/g) || []).length, 2, 'Reports');
    const row = { key: 'z', id: 'z', title: 'Unit 3', client: '', date: '2026-12-01', items: 2, fails: 0 };
    t.includes(app.fn('renderCloudRowHTML')(Object.assign({ org: BIG }, row), {}), 'Big &amp; Co', 'the cloud list, your own jobs'); t.excludes(app.fn('renderCloudRowHTML')(row, {}), 'biz-tag', '…a business’s own list names it above');
    app.doc.register('cloud-look-body', 'div');
    const look = (o) => { app.run(`state.cloudLook = ${J(Object.assign({ row, scope: 'mine', org: '', loading: true }, o))}; renderCloudLookBody(state.cloudLook)`); return app.doc.getElementById('cloud-look-body').innerHTML; };
    t.includes(look({ row: Object.assign({ org: BIG }, row) }), '<li>For <span class="biz-tag biz-c-purple">', 'a look at one of yours'); t.includes(look({ org: ONE }), 'One Ltd', '…at the business’s'); t.excludes(look({}), 'biz-tag', '…not known: nothing');
    // Jobs for you
    app.run(`assignMine = () => [{ id: 'p1', o: ${J(BIG)}, j: 'j1', u: '', c: 'Acme', s: 'Unit 9', d: '', p: '', f: '', n: '', b: 'Olive', v: 1, st: '' }]`);
    t.includes(app.fn('assignGroupHTML')(), 'Big &amp; Co', 'Jobs for you'); act(app, 'assign-look', 'p1'); t.includes(sheet(app), '<dt>For</dt><dd><span class="biz-tag', '…and the job when it’s opened'); t.excludes(sheet(app), 'Olive (', '…once');
    // the last 30 days
    const d = phone();
    d.run("syncActive = () => true; _syncCurrentUserId = () => 'me'");
    t.eq(d.fn('_driftSummary')(d.state().sessions[1], '2026-12-23').b, BIG, 'a job that leaves the phone takes its business with it');
    const sum = (id, b) => ({ id, at: '', t: 'Acme — Unit 5', c: '', d: d.run('todayISO()'), n: 1, f: 0, p: 1, cert: '', lk: true, b });
    d.run(`localStorage.setItem(DRIFT_LIST_KEY, ${J(J({ u: 'me', jobs: [sum('x', BIG), sum('y'), sum('w', '<b>')] }))}); state.cloudJobs = { ok: true, uid: 'me', jobs: [{ id: 'y', org: ${J(ONE)} }] }`);
    t.deepEq(d.run('driftShown().map(j => j.id + (j.b || "-"))'), ['x' + BIG, 'y' + ONE, 'w-'], 'read back; one from before V197 from the cloud list; garbage: none');
    d.run("state.cloudJobs.uid = 'someone'"); t.eq(d.run('driftShown()[1].b'), '', '…never from another account’s list'); d.run("state.cloudJobs.uid = 'me'");
    const g = d.fn('driftGroupHTML')(); t.ok(g.includes('Big &amp; Co') && g.includes('One Ltd'), 'drawn on both');
    d.run("_cloudLookStart = (r) => { went = r.org; }"); d.fn('driftOpen')('x'); t.eq(d.run('went'), BIG, '…and in the look');
    // the office table
    const o = phone(); o.run(`_officeState().allMine = true`);
    const m = { scope: 'mine', groups: [{ rows: [Object.assign({ org: BIG }, row)] }] };
    o.run(`m1 = ${J(m)}`); t.includes(o.run('officeTableHTML(m1)'), 'Big &amp; Co', 'the office’s table, with the other businesses’ jobs in it'); o.run('_officeState().allMine = false'); t.excludes(o.run('officeTableHTML(m1)'), 'biz-tag', '…not when it is one business’s');
  });
  await t.group('143d — V197: New job asks', async () => {
    const app = phone(); app.run(`localStorage.setItem('pat:lastBusiness', ${J(BIG)})`);
    form(app, 'New Client', 'New Site'); let h = html(app);
    t.eq((h.match(/data-action="nf-business"/g) || []).length, 2, 'a button each'); t.excludes(h, 'aria-pressed="true"', 'none pressed, whatever was used last'); t.ok(h.indexOf('id="nf-business"') < h.indexOf('id="nf-client"'), 'above Client');
    const n = app.state().sessions.length; act(app, 'nf-submit');
    t.eq(app.state().sessions.length, n, 'Start: nothing made'); h = html(app); t.eq((h.match(/Choose which business this job is for\./g) || []).length, 1, '…said, once, beside the buttons'); t.ok(h.includes('value="New Client"') && h.includes('value="New Site"'), '…what was typed stays');
    app.doc.getElementById('nf-engineer').value = 'Half typed'; app.run('drawn = 0; rWas = render; render = function () { drawn++; return rWas(); }');
    act(app, 'nf-business', BIG); t.deepEq([app.run('drawn'), app.doc.getElementById('nf-engineer').value], [0, 'Half typed'], 'a tap: in place, nothing typed lost');
    h = app.doc.getElementById('nf-business').innerHTML; t.includes(h, `data-arg="${BIG}" aria-pressed="true"`, '…pressed'); t.includes(h, `data-arg="${ONE}" aria-pressed="false"`, '…the other not'); t.excludes(h, 'nf-error', '…and the message goes'); t.eq(app.state().newFormError, '', '…for good');
    act(app, 'nf-business', GONE); t.eq(app.state().newForm.businessId, BIG, 'one that isn’t there: ignored');
    form(app, 'New Client', 'New Site', true);   // the stand-in DOM doesn't fill a redrawn box
    act(app, 'nf-submit'); t.eq((app.fn('activeSession')() || {}).businessId, BIG, 'Start: made for it');
    app.state().view = 'sessions'; act(app, 'new-session'); t.excludes(html(app), 'aria-pressed="true"', 'the next one asks again');
    app.run('_tut = {}'); app.fn('render')(); t.excludes(html(app), 'nf-business', 'a tutorial: no For'); t.eq(app.fn('businessNewJobAsk')(), false, '…and nothing asked'); app.run('_tut = null');
    // plans
    const p = phone([TWO[0], Object.assign({}, TWO[1])]); p.run(`businessLockedForNew = (id) => id === ${J(ONE)}`);
    act(p, 'new-session'); t.includes(html(p), `data-arg="${BIG}" aria-pressed="true"`, 'one plan ended: the only one left is pressed'); t.includes(html(p), 'disabled>One Ltd — plan ended', '…the other greyed'); p.state().newForm.businessId = ONE; t.eq(p.fn('businessNewJobPicked')(), BIG, 'the ended one never counts as chosen');
    p.run('businessLockedForNew = () => true'); t.eq(p.fn('businessNewJobAsk')(), false, 'all ended: Start says why instead');
    // whose suggestions
    const q = phone(); q.run('_placesCan = () => true; placesOn = () => true'); act(q, 'new-session'); t.eq(q.fn('placesOrgForNew')(), '', 'none chosen: no business’s sites are offered'); act(q, 'nf-business', BIG); t.eq(q.fn('placesOrgForNew')(), BIG, 'chosen: its own');
    q.state().nfSuggestions = ['x']; q.state().showNfSuggestions = true; act(q, 'nf-business', ONE); t.eq(q.state().showNfSuggestions, false, 'changed: the other’s put away');
    // an update never reloads over a choice
    const u = phone(); u.state().newForm.show = true; t.eq(u.fn('_updateNewFormTyped')(), false, 'an untouched form'); u.state().newForm.businessId = BIG; t.eq(u.fn('_updateNewFormTyped')(), true, 'a business chosen counts as started');
    t.includes(read('retests.js'), 'state.newForm.site = r.n;\n  state.newForm.businessId = org;', 'Retests’ Start a job here chooses the page’s own');
  });
  await t.group('143e — V197: the same site under another business', async () => {
    const start = (app, c, s, b) => { app.state().view = 'sessions'; form(app, c, s); act(app, 'nf-business', b); act(app, 'nf-submit'); };
    const app = phone(), n = () => app.state().sessions.length;
    start(app, 'acme', 'UNIT  1.', BIG);
    t.includes(sheet(app), 'You already have Acme — Unit 1 under One Ltd. This job will be for Big &amp; Co.', 'said, whatever the capitals and spacing'); t.eq(n(), 2, '…before it is made');
    click(app, 'confirm-sheet-no'); t.eq(n(), 2, 'Go back: nothing made'); t.eq(app.doc.getElementById('nf-site').value, 'UNIT  1.', '…and the form is as it was');
    act(app, 'nf-submit'); click(app, 'confirm-sheet-yes'); t.deepEq([n(), app.fn('activeSession')().businessId], [3, BIG], 'Start job: made, for the one chosen');
    start(app, 'Acme', 'Unit 1', BIG); t.eq(n(), 4, 'a job there under both now: never asked again');
    const q = phone(), hit = (line, b) => (q.fn('businessSamePlace')(line, b) || {}).org || '';
    t.eq(hit('Acme — Unit 1', ONE), '', 'the same business: nothing to say'); t.eq(hit('Beta — Unit 2', ONE), BIG, 'the other way round'); t.eq(hit('Other — Unit 1', BIG), '', 'another client’s Unit 1 isn’t it'); t.eq(hit('Unit 1', BIG), ONE, 'no client typed: the site is enough'); t.eq(hit('Acme — Unit 11', BIG), '', 'nor Unit 11'); q.state().sessions.push(job('z', '', ONE)); t.eq(hit('...', BIG), '', 'nothing to go by, even with a job that has no site');
    q.state().sessions[0][q.run('DEMO_SESSION_FLAG')] = true; t.eq(hit('Acme — Unit 1', BIG), '', 'the example job never counts');
    q.run(`_bizUid = () => 'me'; state.cloudJobs = { ok: true, uid: 'me', jobs: [{ id: 'k', org: ${J(BIG)}, site: 'Cloud — Site' }] }`); t.eq(hit('Cloud — Site', ONE), BIG, 'a job in the cloud list counts'); q.run("state.cloudJobs.uid = 'x'"); t.eq(hit('Cloud — Site', ONE), '', '…not another account’s');
    q.run(`driftShown = () => [{ id: 'k', b: ${J(BIG)}, t: 'Old — Site' }]`); t.eq(hit('Old — Site', ONE), BIG, 'one from the last 30 days'); q.run(`assignMine = () => [{ o: ${J(BIG)}, c: 'Given', s: 'Site' }]`); t.eq(hit('Given — Site', ONE), BIG, 'one you’ve been given');
    q.run(`driftShown = () => [{ id: 'k', b: ${J(GONE)}, t: 'Old — Site' }]`); t.eq(hit('Old — Site', ONE), '', 'a business you’ve left: never named');
    put(q, [TWO[0]]); q.state().sessions = [job('a', 'Acme — Unit 1', BIG)]; t.eq(hit('Acme — Unit 1', ONE), '', 'one business: never');
    put(q, [biz(ONE, 'One Ltd', 'owner', { n: 1, p: 'lapsed' }), biz(BIG, 'Big & Co', 'engineer', { def: true })]); q.state().sessions = [job('a', 'Acme — Unit 1', ONE)]; t.eq(hit('Acme — Unit 1', BIG), '', 'purely the firm’s engineer: New job gave no choice, so nothing is asked');
  });
  await t.group('143f — V197: the Jobs list by business', async () => {
    const app = phone(), pick = (v) => app.run(`CHANGE_ACTIONS['biz-filter'](${J(v)})`), list = () => app.fn('renderSessionsListAreaHTML')();
    t.includes(list(), 'id="biz-filter"', 'offered'); t.includes(list(), '<option value="all" selected>All businesses</option>', 'all to start');
    pick(BIG); t.ok(list().includes('Unit 2') && !list().includes('Unit 1'), 'one: its jobs only'); t.includes(list(), '1 of 2 jobs shown', '…saying how many'); t.includes(list(), `value="${BIG}" selected`, '…and which');
    app.state().sessionsSearchQuery = 'Unit'; t.ok(list().includes('Unit 1'), 'a search covers them all'); app.state().sessionsSearchQuery = '';
    app.state().sessions = [app.state().sessions.find((s) => s.id === 'a'), job('c', 'Acme — Unit 3')]; t.includes(list(), 'No jobs match the current filters', 'none: said'); act(app, 'clear-session-filters'); t.ok(list().includes('Unit 1'), '…Show all jobs clears it');
    pick(BIG); app.fn('reviewUnexported')(); t.eq(app.state().bizFilter, 'all', 'the not-exported line shows every business’s'); pick(BIG); app.fn('reviewReminder')('lock'); t.eq(app.state().bizFilter, 'all', '…and a reminder');
    pick(GONE); t.ok(list().includes('Unit 1'), 'one that has gone: every job'); app.state().bizFilter = BIG; put(app, [TWO[0]]); t.ok(list().includes('Unit 1'), 'down to one business: never stuck on the other');
    const d = phone(); d.run(`syncActive = () => true; driftShown = () => [['x', ${J(BIG)}, 'Far 1'], ['y', ${J(ONE)}, 'Far 2'], ['z', '', 'Far 3']].map(([id, b, t]) => ({ id, b, t, c: '', d: '2026-12-20', n: 1, f: 0, p: 1, cert: '', lk: true }))`);
    d.state().bizFilter = BIG; const g = d.fn('driftGroupHTML')(); t.deepEq([g.includes('Far 1'), g.includes('Far 2'), g.includes('Far 3')], [true, false, true], 'the last 30 days too; one it can’t place still shows');
    app.fn('save')(); t.excludes(app.run('JSON.stringify(Object.keys(localStorage))') + read('storage.js'), 'bizFilter', 'not saved: a restart shows every job');
  });
  await t.group('143g — V197: the testing screen, certificates and CSVs are left alone', async () => {
    const app = phone(); app.state().activeId = 'b'; app.state().view = 'entry'; app.fn('loadFormForCursor')(); app.fn('render')();
    const h = html(app); t.includes(h, 'entry-screen', 'set-up'); t.excludes(h, 'Big &amp; Co', 'not named there'); t.excludes(h, 'biz-', '…nor marked');
    const core = read('render-core.js'), entry = core.slice(core.indexOf('function renderEntry()'), core.indexOf('function mapPinNoAppHTML')); t.excludes(entry, 'businessJob', 'nothing of it in its code'); t.excludes(entry, 'businessTag', '…at all');
    const css = read('styles.css'), block = css.slice(css.indexOf('@@ V197')); t.excludes(block, 'entry', 'nor its styles'); t.excludes(block, 'body', '…');
    t.excludes(read('report.js') + read('csv.js') + read('combine.js'), 'businessTag', 'never printed or exported');
    const tagCss = (block.match(/\n\.biz-tag \{([^}]*)\}/) || [])[1] || ''; t.ok(tagCss.includes('color: var(--bz)') && !/border|background|padding/.test(tagCss), 'the name in its colour, with no bubble round it (Peter)');
    for (const k of app.run('BIZ_COLOURS.join()').split(',')) t.eq((block.match(new RegExp('\\.biz-c-' + k + ' \\{', 'g')) || []).length, 3, k + ': light, dark by the device, dark picked');
  });
  await t.group('143h — release V197: What’s new, About, cache; no SQL, no new script', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V197V197', 'APP_VERSION, and What’s new rolled (a feature release)');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v197';", 'cache key pat-v197');
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>See which business each job is for.</strong>', '…this one'); t.includes(copy, 'under another one.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V197', 'V196', 'V195']), 'About: three versions'); t.includes(help, 'every job shows which one it&rsquo;s for', 'About: V197’s line');
    t.eq(fs.readdirSync(path.join(APP_DIR, 'supabase')).filter((f) => /^v197/.test(f)).length, 0, 'no SQL');
    const app = freshApp(); t.eq(app.run("RESET_HANDOVER_KEEP.indexOf('BIZ_COLOUR_KEY')"), -1, 'colours go with the account');
    t.excludes(read('backup.js') + read('setup.js') + read('sync.js'), 'BIZ_COLOUR', 'not in a backup, a setup file or the cloud');
  });
};
