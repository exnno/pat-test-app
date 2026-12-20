/* PATGo harness — group 131: V186, several engineers on one site.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R95 (20 Dec, Peter — 1A 2A; "start from last time" dropped, no Seen mark).

     131a  a new plan ticks people, each with their own first number; a planned one keeps one choice.
     131b  saving several: one planned job each, the same details, their own number; said; on the page.
     131c  a refusal or a lost answer half way: who has one is said and fixed; try again sends the rest.
     131d  Planned jobs groups one client, site and day under the site; the rest as before.
     131f  release V186: no SQL, no new file.

   No SQL: every planned job is V185's assign_save (group 130 holds the database side). */

'use strict';

const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const K = require('./103-v164.js').kit;
const V = require('./130-v185.js').kit;
const { O, ED, TOM, BIG, tap, json } = K;
const { cloud, planned, save, row, id, day, say, sheet, part, el } = V;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const tickIt = (app, u, on) => { const b = el(app, 'as-who-' + u); b.checked = on !== false; b.dispatchEvent({ type: 'change' }); };
const button = (app) => el(app, 'as-save').textContent;

// 130's cloud, with one person's save refused (or answered and lost) on the way.
function cloud2(big) {
  const srv = cloud(big), base = srv.fetchImpl;
  srv.refuse = null;
  const put = srv.put;
  srv.put = (b) => { const r = put(b); if (b.o === BIG) srv.big = srv.big.filter(q => q.id !== r.id).concat([r]); return r; };   // the office's list holds what was saved, as the real one does
  srv.fetchImpl = async (url, init = {}) => {
    if (srv.refuse && /\/rest\/v1\/rpc\/assign_save$/.test(String(url).split('?')[0])) {
      const b = JSON.parse(init.body);
      if (b.d.u === srv.refuse.u) {
        srv.rpc.push({ fn: 'assign_save', b });
        if (srv.refuse.dead) { srv.put(b); throw new TypeError('Failed to fetch'); }
        return json({ code: 'P0001', message: srv.refuse.msg, details: null, hint: null }, 400);
      }
    }
    return base(url, init);
  };
  return srv;
}
// The details, then the people and their numbers.
function plan(app, v, who) {
  for (const k of ['client', 'site', 'date', 'note']) el(app, 'as-' + k).value = v[k] || '';
  for (const [u, f] of who) { tickIt(app, u); el(app, 'as-first-' + u).value = f || ''; }
}
const D = day(2);

module.exports = async function () {
  /* ------------------------------------------------------------------ 131a */
  await t.group('131a — a new plan ticks people, each with their own number (1A)', async () => {
    const srv = cloud2([row(1), row(2, { u: O.id })]), app = await planned(srv);
    tap(app, 'assign-edit', '');
    const sh = sheet(app);
    t.includes(sh, 'id="as-who-list"', 'a new plan: a list to tick'); t.excludes(sh, 'id="as-who"', '…not the single choice');
    t.eq((sh.match(/id="as-who-[0-9a-f-]{36}"/g) || []).length, 3, 'everyone who can be given a job, once each');
    t.includes(sh, 'Olive (you)', 'yourself too'); t.includes(sh, 'Each gets their own job', 'says what ticking several does');
    t.includes(sh, `id="as-first-${ED}"`, 'a first number box for each person'); t.includes(sh, 'aria-label="First asset number for Eddie"', '…named for them');
    t.eq(button(app), 'Save to To assign', 'nobody ticked: To assign, as before');
    el(app, 'as-first').value = 'BT-0001';
    tickIt(app, ED);
    t.eq(J([el(app, 'as-first-' + ED).hidden, el(app, 'as-first-' + ED).value, el(app, 'as-first').value, el(app, 'as-first').hidden, el(app, 'as-first-label').hidden]), J([false, 'BT-0001', '', true, true]),
      'a tick shows their box; what was typed for To assign goes into it; the To assign box goes');
    t.eq(button(app), 'Give it to them', 'one: Give it to them');
    tickIt(app, TOM); t.eq(J([el(app, 'as-first-' + TOM).hidden, el(app, 'as-first-' + TOM).value]), J([false, '']), 'a second: their own box, empty');
    t.eq(button(app), 'Give one to each (2)', 'two: Give one to each (2)');
    tickIt(app, TOM, false); t.eq(el(app, 'as-first-' + TOM).hidden, true, 'untick: the box goes'); t.eq(button(app), 'Give it to them', '…back to one');
    tickIt(app, ED, false);
    t.eq(J([el(app, 'as-first').value, el(app, 'as-first').hidden, el(app, 'as-first-' + ED).value]), J(['BT-0001', false, '']), 'nobody again: the number goes back to the To assign box');
    t.includes(read('styles.css'), '.assign-sheet [hidden] { display: none !important; }', 'a hidden box’s heading really hides (.label would beat [hidden]: found at 320 px)');
    app.run('_assignSheet.close()');
    tap(app, 'assign-edit', id(1));
    t.ok(!!el(app, 'as-who') && !sheet(app).includes('id="as-who-list"'), 'a job already planned is one person’s: the single choice, as V185');
    el(app, 'as-client').value = 'Acme Ltd'; el(app, 'as-site').value = ' ';
    t.eq(J([await app.fn('assignSave')(), say(app), srv.said('assign_save').length]), J([false, 'Enter a site.', 0]), '…and still needs a client and a site, before asking the cloud');
    el(app, 'as-site').value = 'Unit 1'; srv.fail.assign_save = 'dead'; await app.fn('assignSave')(); srv.fail = {}; await app.fn('assignSave')();
    t.eq(J(srv.said('assign_save').map(b => b.entry)), J([id(1), id(1)]), '…and a try again after a lost answer is the same planned job');
    t.eq(app.run('_assignSheet'), null, '…then saved');
    // V185's planned-job path, which new plans no longer go through
    app.run(`localStorage.setItem('pat:places', ${J(J({ u: O.id, at: 1, rows: [{ o: BIG, id: id(50), k: 'c', n: 'Acme Ltd' }], q: [] }))}); placesSendSoon = () => {}`);
    tap(app, 'assign-edit', id(1)); el(app, 'as-client').value = 'Acme Ltd'; el(app, 'as-site').value = 'Brand new site'; await app.fn('assignSave')(); await tick(3);
    t.includes(app.storage.getItem('pat:places'), 'Brand new site', 'a planned one changed to somewhere new: on the shared list');
    const mine = srv.said('assigned_mine').length;
    tap(app, 'assign-edit', id(2)); el(app, 'as-client').value = 'Acme Ltd'; el(app, 'as-site').value = 'Unit 2'; el(app, 'as-who').value = ''; await app.fn('assignSave')(); await tick(5);
    t.ok(srv.said('assigned_mine').length > mine, 'one of my own taken back: off this phone now');
  });

  /* ------------------------------------------------------------------ 131b */
  await t.group('131b — saving several: one planned job each (1A)', async () => {
    const srv = cloud2(), app = await planned(srv);
    const reads = () => srv.said('assigned_list').length, n = reads();
    tap(app, 'assign-edit', '');
    plan(app, { client: ' Acme  Ltd ', site: 'Unit 9', date: D, note: 'Gate 12' }, [[ED, 'E-0001'], [TOM, 'T-0500']]);
    t.ok(await save(app), 'saved');
    const sent = srv.said('assign_save');
    t.eq(sent.length, 2, 'one call each'); t.ok(sent[0].entry !== sent[1].entry && sent.every(b => app.run(`businessValidId(${J(b.entry)})`)), '…two planned jobs, each its own id');
    t.eq(J(sent.map(b => b.d)), J([{ u: ED, c: 'Acme Ltd', s: 'Unit 9', d: D, p: '', f: 'E-0001', n: 'Gate 12' }, { u: TOM, c: 'Acme Ltd', s: 'Unit 9', d: D, p: '', f: 'T-0500', n: 'Gate 12' }]),
      'the same client, site, day and note; each their own first number');
    t.eq(J(sent.map(b => [b.o, b.seen])), J([[BIG, 0], [BIG, 0]]), '…both new, in the business on the page');
    t.eq(app.toasts.pop(), 'Given to 2 engineers', 'says how many'); t.eq(app.run('_assignSheet'), null, 'the sheet closed');
    const a = part(app, 'assign-area');
    t.includes(a, 'Sites with several engineers (1)', 'together on the page'); t.includes(a, '<strong>Unit 9</strong> · Acme Ltd', '…under the site');
    t.includes(a, '2 engineers · 0 started', '…with how many'); t.eq(reads(), n, '…from the answers: the list isn’t read again');
    // with myself among them: my own phone reads what it has been given
    const mine = srv.said('assigned_mine').length;
    tap(app, 'assign-edit', '');
    plan(app, { client: 'Bee Ltd', site: 'Dock' }, [[ED], [O.id]]);
    await save(app); await tick(5);
    t.ok(srv.said('assigned_mine').length > mine, 'one given to yourself: on this phone now');
    t.eq(J(srv.said('assign_save').slice(2).map(b => b.d.u)), J([ED, O.id]), '…in the list’s order');
    // one person is V185 exactly: one call, its toast
    tap(app, 'assign-edit', ''); plan(app, { client: 'C', site: 'S' }, [[ED, 'X1']]); await save(app);
    t.eq(srv.said('assign_save').length, 5, 'one ticked: one call'); t.eq(app.toasts.pop(), 'Given to Eddie', '…and says who');
    app.run(`localStorage.setItem('pat:places', ${J(J({ u: O.id, at: 1, rows: [{ o: BIG, id: id(50), k: 'c', n: 'Acme Ltd' }], q: [] }))}); placesSendSoon = () => {}`);
    tap(app, 'assign-edit', ''); plan(app, { client: 'Acme Ltd', site: 'Newest site' }, [[ED], [TOM]]); await save(app);
    t.includes(app.storage.getItem('pat:places'), 'Newest site', 'somewhere new: on the shared list, once for the lot');
  });

  /* ------------------------------------------------------------------ 131c */
  await t.group('131c — refused or lost half way: said, and only the rest sent again', async () => {
    const srv = cloud2(), app = await planned(srv);
    tap(app, 'assign-edit', '');
    plan(app, { client: 'Acme Ltd', site: 'Unit 9', date: D }, [[ED, 'E-1'], [TOM, 'T-1']]);
    srv.refuse = { u: TOM, msg: 'patgo_assign_who' };
    const reads = srv.said('assigned_list').length;
    t.eq(await save(app), false, 'Tom’s refused');
    t.includes(say(app), 'Saved for Eddie. Not yet for Tom:', 'says who has one and who hasn’t'); t.includes(say(app), 'Choose someone else', '…and why, in plain words');
    t.includes(say(app), 'won’t alter the ones already saved', '…and that changes here won’t touch Eddie’s');
    t.eq(J([el(app, 'as-who-' + ED).disabled, el(app, 'as-first-' + ED).disabled, el(app, 'as-saved-' + ED).hidden]), J([true, true, false]), 'Eddie’s is fixed in place and marked Saved');
    t.eq(J([el(app, 'as-who-' + TOM).disabled, el(app, 'as-saved-' + TOM).hidden]), J([false, undefined]), '…Tom’s can still be changed');
    t.eq(app.run('!!_assignSheet'), true, 'the sheet stays'); t.includes(part(app, 'assign-area'), 'Unit 9', 'Eddie’s is on the page already');
    t.eq(srv.said('assigned_list').length, reads + 1, '…and the list is read again (V185’s refusals)');
    srv.refuse = null;
    t.ok(await save(app), 'tried again');
    const s = srv.said('assign_save');
    t.eq(J(s.map(b => b.d.u)), J([ED, TOM, TOM]), 'only Tom’s is sent again, never Eddie’s twice'); t.eq(s[1].entry, s[2].entry, '…as the same planned job');
    t.eq(app.toasts.pop(), 'Given to 2 engineers', 'all done: said');

    // the answer lost: saved in the cloud, never heard; nobody after it is tried
    tap(app, 'assign-edit', '');
    plan(app, { client: 'Bee Ltd', site: 'Dock' }, [[ED], [TOM]]);
    srv.refuse = { u: ED, dead: true };
    t.eq(await save(app), false, 'the answer never came');
    const s2 = srv.said('assign_save').slice(3);
    t.eq(J(s2.map(b => b.d.u)), J([ED]), 'it stops there: Tom’s isn’t tried'); t.ok(say(app).length > 10 && !say(app).includes('Saved for'), '…said, with nobody claimed as saved');
    srv.refuse = null; await save(app);
    const s3 = srv.said('assign_save').slice(3);
    t.eq(J(s3.map(b => b.d.u)), J([ED, ED, TOM]), 'tried again: Eddie’s, then Tom’s'); t.eq(s3[0].entry, s3[1].entry, '⚠ Eddie’s is the same planned job both times, never two');
    t.eq(new Set(s3.map(b => b.entry)).size, 2, '…two planned jobs in all');

    // checked before anything is sent
    const before = srv.said('assign_save').length;
    tap(app, 'assign-edit', ''); plan(app, { client: 'C', site: 'S' }, [[ED], [TOM, '1234567890123']]);
    await save(app); t.includes(say(app), 'too long', 'one person’s number past counting: said');
    el(app, 'as-first-' + TOM).value = ''; app.run('navigator.onLine = false'); await save(app);
    t.includes(say(app), 'You need a signal', 'no signal: said'); t.eq(srv.said('assign_save').length, before, '…neither asked the cloud');
    app.run('navigator.onLine = true; _assignSheet.close()');
  });

  /* ------------------------------------------------------------------ 131d */
  await t.group('131d — Planned jobs groups one client, site and day under the site (2A)', async () => {
    const D2 = day(5);
    const srv = cloud2([
      row(1, { s: 'Unit 9', d: D, u: ED, f: 'E-1' }), row(2, { c: ' acme  LTD', s: 'UNIT 9', d: D, u: TOM }), row(3, { s: 'Unit 9', d: D, u: undefined }),
      row(4, { s: 'Unit 9', d: D, u: O.id, st: '2026-12-19T09:00:00+00:00' }), row(5, { s: 'Unit 9', d: D2 }),
      row(6, { s: 'Dock', u: ED }), row(7, { s: 'Dock', u: TOM }), row(8, { s: 'Dock', d: D }),
    ]);
    const app = await planned(srv), a = part(app, 'assign-area'), at = (w) => a.indexOf(w);
    t.includes(a, 'Sites with several engineers (2)', 'two sites with several');
    t.includes(a, '<strong>Unit 9</strong> · Acme Ltd · ' + app.run(`formatDate(${J(D)})`), 'the same client and site, however spelt, on the same day: one group');
    t.includes(a, '3 engineers · 1 to assign · 1 started', '…counted: who, nobody yet, started');
    t.includes(a, '<strong>Dock</strong> · Acme Ltd · Any day', 'both any day: a group too'); t.includes(a, '2 engineers · 0 started', '…counted');
    const g1 = a.slice(at('<strong>Unit 9</strong>'), at('<strong>Dock</strong>'));
    t.includes(g1, '>Eddie<', 'inside a group a card names who'); t.includes(g1, 'from E-1', '…and their first number'); t.includes(g1, '>Nobody yet<', '…or nobody yet');
    t.excludes(g1, 'Acme Ltd · Eddie', '…not the client again');
    t.includes(g1, 'data-action="assign-job" data-arg="' + id(4), 'a started one still opens the job'); t.includes(g1, 'data-action="assign-edit" data-arg="' + id(2), 'one not started still opens to change');
    t.includes(a, 'Not started (2)', 'another day, or one alone at its site: listed as before');
    t.ok(at('Not started (2)') > at('<strong>Dock</strong>') && at('Unit 5') < 0, '…after the groups');
    t.excludes(a, 'To assign (', 'nobody yet inside a group isn’t listed twice'); t.excludes(a, 'Started in the last 30 days (', '…nor a started one');
    t.eq((a.match(/data-action="assign-edit"/g) || []).length, 7, 'every job not started opens, once'); t.eq((a.match(/data-action="assign-job"/g) || []).length, 1, '…the started one too');
    t.eq(J(app.run('JSON.stringify(assignGroups([{ c: "A", s: "B", d: "" }, { c: "A", s: "B", d: "2027-01-01" }]).groups.length)')), J('0'), 'a day and any day aren’t the same day');
  });

  /* ------------------------------------------------------------------ 131f */
  await t.group('131f — release V186: no SQL, no new file', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V186V186', 'APP_VERSION, and What’s new rolled (a feature release)');
    const sw = read('sw.js');
    t.includes(sw, "const CACHE_VERSION = 'pat-v186';", 'cache key pat-v186');
    t.ok(!fs.existsSync(path.join(APP_DIR, 'supabase', 'v186-several-engineers.sql')) && !/v186/.test(fs.readdirSync(path.join(APP_DIR, 'supabase')).join(' ')), 'no SQL this time');
    t.eq((read('index.html').match(/<script src="[a-z0-9-]+\.js"/g) || []).length, (sw.match(/^ {2}'\.\/[a-z0-9-]+\.js',/gm) || []).length, 'no new script: index.html and the precache list agree');
    const core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Several engineers on one site, in one go.</strong>', '…this one'); t.includes(copy, 'together under the site.</li>', '…to its end');
    const help = read('render-help.js');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map(x => x.slice(11, 15))), J(['V186', 'V185', 'V184']), 'About: three versions');
    t.includes(help, 'Planning a job for several engineers at one site', 'About: V186’s line');
    t.includes(read('assign.js'), 'V186 (R95', 'assign.js says what V186 added');
  });
};
