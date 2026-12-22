/* PATGo harness — group 136: V191, the planner on the phone.
   (c) 2026 Peter Birchley. All rights reserved.

   R100 (21 Dec, Peter: 1A–7A; "Regular customer" is "Repeat site").

     136a  by the site or by the job: signed out / no answer yet → the job's tick (7A); the
           Owner, Team leader, Office → the site; an Engineer → neither (R97 9A, 4A). What
           follows from it: the card's chip, the filter, the settings page, a copied job,
           drifting and what the pull fetches.
     136b  the copy kept: opened with no signal, and when it was read; a month on; another
           account's; read once a day and only with the switch on; "same" sends nothing; a
           business left; Reset; never in a backup.
     136c  marks (6A): no signal → kept, shown, sent first, once; what was seen goes with it;
           theirs stays and is said; refused; no answer waits; changed twice; no room.
     136d  the banner (4A 5A): counts, words, the switch, View and Back; Not on the list yet (2A).
     136e  the tick in Job settings (3A): your own list, a business's; no site; a clash. The SQL.
     136f  release V191: no new script; What's new; About; the new name everywhere.

   ⚠ The database's side was proved in a real Postgres 16 with a Supabase stand-in: the whole
   schema.sql twice + the migration, and V190's schema + the migration twice, each followed by
   the same 34 scenario checks; sixteen broken copies, fifteen caught (the other is a check
   made twice). */

'use strict';

const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, tick } = require('../fixture');
const K = require('./103-v164.js').kit;
const P = require('./120-v176.js').kit;
const { O, BIG, ONE, json, tap } = K;
const { calls } = P;
const kit135 = require('./135-v190.js').kit;
const { cloud, phone, shown, el, UNIT1, UNIT2 } = kit135;
// A whole repaint leaves the area inside #app’s markup; a paint in place fills it.
const area = (app) => kit135.area(app) || shown(app);

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const BIGCO = (role) => [{ id: BIG, name: 'Big Co', role, def: true, n: 3 }];
const MINE = [{ id: ONE, name: 'One Ltd', role: 'owner', def: true, n: 1 }];
const store = (app) => JSON.parse(app.run("localStorage.getItem('pat:retests')") || 'null');
const online = (app, on) => app.run(`navigator.onLine = ${on}`);
const today = (app, d) => app.run(`reminderLocalDay = function () { return ${J(d)}; }`);
const adds = (srv) => calls(srv, 'retest_mark_add').map(c => c.body);
const lists = (srv) => calls(srv, 'retest_list').map(c => c.body);
const mode = (app) => app.fn('retestsMode')();

// 135's cloud; `answers` stand in for retest_mark_add's next answers, in order.
function sky(role) {
  const srv = cloud(role || 'owner');
  srv.page.stamp = 'st1'; srv.answers = []; srv.offs = []; srv.places = [];
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const m = /\/rpc\/(retest_mark_add|retest_list|retest_tick_off|place_details)$/.exec(String(url).split('?')[0]);
    if (m) {
      const b = JSON.parse(init.body || '{}');
      if (m[1] === 'retest_mark_add' && srv.answers.length) { srv.rpc.push({ fn: m[1], body: b }); const a = srv.answers.shift(); if (a === 'lost') throw new TypeError('Failed to fetch'); return typeof a === 'string' ? json({ code: 'P0001', message: a }, 400) : json(a); }
      if (m[1] === 'retest_list' && b.have && b.have === srv.page.stamp) { srv.rpc.push({ fn: m[1], body: b }); return json({ same: true, stamp: b.have }); }
      if (m[1] === 'retest_tick_off') { srv.offs.push(b); return json(true); }
      if (m[1] === 'place_details') { srv.places.push(b); return json(srv.placeAnswer || { ok: true }); }
    }
    return base(url, init);
  };
  return srv;
}
async function ready(srv, list) {
  const app = await phone(srv, list || BIGCO('owner'));
  online(app, true); today(app, '2026-12-21');
  app.run('state.retestRemindersEnabled = true; retestsForget()');
  await app.fn('retestsDaily')(); await tick(2); app.stop();
  return app;
}
async function mark(app, k, date) {
  tap(app, 'retests-mark', k);
  if (date) el(app, 'ret-mark-date').value = date;
  el(app, 'ret-mark-save').click(); await tick(3); app.stop();
}
async function page(app, id) { app.run('retestsOpen()'); await tick(3); if (id) { tap(app, 'retests-site', id); await tick(3); } app.stop(); }
const TICKED = (over) => Object.assign({ id: 'old', name: 'PAT-old', site: 'S', date: '2025-12-01', items: [], locked: true, engineer: 'A', retestTrack: true, retestMonths: 12, retestContact: null }, over);

module.exports = async function () {
  /* ------------------------------------------------------------------ 136a */
  await t.group('136a — by the site or by the job: who; and what follows (chip, filter, settings page, copies, drift, the pull)', async () => {
    const out = freshApp();
    t.eq(mode(out), 'local', 'signed out: by the job, as before (7A)');
    const srv = sky();
    const app = await phone(srv, BIGCO('owner'));
    online(app, true); today(app, '2026-12-21');
    app.run(`state.retestRemindersEnabled = true; retestsForget(); state.sessions = [${J(TICKED())}]`);
    t.eq(mode(app), 'local', 'the Owner, before a first answer (or with no V191 SQL): still by the job — nothing drops out');
    t.eq(app.fn('activeRetestReminders')().length, 1, '…so the old reminder still shows');
    t.eq(app.fn('_driftChased')(app.state().sessions[0], new Date(2026, 11, 21)), true, '…and the old job stays on the phone');
    t.eq(app.fn('_syncRetestDue')({ rt: true, rm: 12, date: '2025-12-01', rc: '' }, new Date(2026, 11, 21)), true, '…or is fetched');
    await app.fn('retestsDaily')(); await tick(2); app.stop();
    t.eq(mode(app), 'planner', 'once the list is here: by the site');
    t.eq(app.fn('activeRetestReminders')().length, 0, '…the job’s own reminder is no more');
    t.eq(app.fn('_driftChased')(app.state().sessions[0], new Date(2026, 11, 21)), false, '…nor does it keep the old job on the phone');
    t.eq(app.fn('_syncRetestDue')({ rt: true, rm: 12, date: '2025-12-01', rc: '' }, new Date(2026, 11, 21)), false, '…or fetch it');
    app.run("state.view = 'sessions'; state.jobsTab = 'phone'; state.sessionFilter = 'retestdue'; render()");
    t.eq(app.state().sessionFilter, 'all', '“Retest due” was the filter: put back to All, not left showing nothing');
    t.excludes(shown(app), 'retest-chip', 'no chip on the card');
    const copy = (a) => a.run("(() => { const j = {}; const src = state.sessions[0]; const f = duplicateJobFrom; return !!f(src).retestTrack; })()");
    if (app.run("typeof duplicateJobFrom") === 'function') t.eq(copy(app), false, 'a copied job isn’t ticked the old way');
    t.ok(/if \(sess\.retestTrack && retestsByJob\(\)\)/.test(read('session.js')) && /if \(src\.retestTrack && retestsByJob\(\)\)/.test(read('session.js')), 'a job made from a job: the old tick only where reminders go by the job');

    const eng = await phone(sky('engineer'), BIGCO('engineer'));
    online(eng, true);
    eng.run(`state.retestRemindersEnabled = true; retestsForget(); state.sessions = [${J(TICKED())}]`);
    t.eq(mode(eng), 'none', 'an Engineer: neither');
    eng.run("state.view = 'sessions'; state.jobsTab = 'phone'; render()");
    t.excludes(shown(eng), 'cal-banner-action" data-action="open-retest', '…no banner (4A)');
    t.excludes(shown(eng), 'retests-banner', '…of either kind');
    t.eq(eng.fn('settingsPageVisible')('settingsRetest'), false, '…no settings page');
    t.includes(eng.fn('renderSettingsRetest')(), 'Your business looks after retests', '…and if one is drawn, it says why');
    for (const r of ['team_leader', 'office']) {
      const a = await ready(sky(r), BIGCO(r));
      t.eq(mode(a), 'planner', r + ': by the site');
    }
    const both = await ready(sky(), [{ id: BIG, name: 'Big Co', role: 'engineer', def: true, n: 3 }, { id: ONE, name: 'One Ltd', role: 'owner', def: false, n: 1, p: 'active' }]);
    t.eq(J([mode(both), both.fn('retestsOrgs')().map(b => b.id)]), J(['planner', [ONE]]), 'an Engineer who pays for their own PATGo: their own business’s only');
  });

  /* ------------------------------------------------------------------ 136b */
  await t.group('136b — the copy kept: no signal; a month on; another account’s; once a day; the same; a business left; Reset', async () => {
    const srv = sky();
    const app = await ready(srv);
    t.eq(J(lists(srv)), J([{ o: BIG, have: '' }]), 'read by itself, with the businesses');
    await app.fn('retestsDaily')(); await tick(1);
    t.eq(lists(srv).length, 1, 'the same day: not read again');
    today(app, '2026-12-22'); await app.fn('retestsDaily')(); await tick(1);
    t.eq(J(lists(srv)[1]), J({ o: BIG, have: 'st1' }), 'the next day: read again, saying what it holds');
    t.eq(store(app).orgs[BIG].day, '2026-12-22', '“same”: today’s, and the list it had is kept…');
    t.eq(store(app).orgs[BIG].data.rows.length, 7, '…whole');
    app.run('state.retestRemindersEnabled = false'); today(app, '2026-12-23'); await app.fn('retestsDaily')(); await tick(1);
    t.eq(lists(srv).length, 2, 'the switch off: never read by itself (5A)');

    // PATGo opened again with no signal
    const kept = app.run("localStorage.getItem('pat:retests')");
    const reopen = async (raw, day) => { const a = await phone(sky(), BIGCO('owner')); today(a, day || '2026-12-21'); a.run(`localStorage.setItem('pat:retests', ${J(raw)}); retestsForget(); state.retestRemindersEnabled = true`); return a; };
    const off = await reopen(kept);
    online(off, false); await page(off);
    t.includes(area(off), 'Unit 1', 'no signal: the list as last read');
    t.ok(/No signal\. This is the list as read on \d\d\/\d\d\/\d{4} at \d\d:\d\d\./.test(area(off)), '…and when that was');
    t.eq(mode(off), 'planner', '…reminders still by the site');
    const jan = await reopen(kept, '2027-01-04');
    t.eq(J(jan.run('retestsBannerCounts()')), J({ overdue: 2, month: 1, next: 0, off: 0, told: 0, org: BIG, due: 3 }), 'kept since December, opened in January: December’s are overdue, January’s are this month');
    const other = JSON.parse(kept); other.u = 'someone-else';
    t.eq(mode(await reopen(J(other))), 'local', 'another account’s copy is never used');
    t.eq(mode(await reopen('{"u":"' + O.id + '","orgs":{"' + BIG + '":{"data":{"rows":"x"}}}}')), 'local', 'nor a damaged one');
    // no longer mine to plan for
    app.run(`localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: Date.now(), list: BIGCO('engineer') }))})`);
    app.fn('retestsKeep')();
    t.eq(J(store(app).orgs), '{}', 'made an Engineer (or left): the list off this phone');
    t.eq(app.run("JSON.stringify(RESET_KEY_PLAN.filter(r => r[0] === 'RETESTS_KEY').map(r => r[2]))"), J(['work']), 'Reset and a handover take it with the work');
    t.excludes(read('backup.js') + read('setup.js') + read('snapshots.js'), 'RETESTS_KEY', 'never in a backup, a setup file or a snapshot');
    t.includes(read('business.js'), "retestsDaily().then(() => ok, () => ok) : ok));", 'with the businesses, never stopping them');
    t.includes(read('business.js'), "retestsOwed()) ? retestsSend() : sent));", 'marks waiting go with any reading run');
  });

  /* ------------------------------------------------------------------ 136c */
  await t.group('136c — marks (6A): kept with no signal, sent first and once; theirs stays, said; refused; no answer waits', async () => {
    const srv = sky();
    srv.page.marks = { [UNIT2]: { id: 'theirs1', s: UNIT2, k: 'declined', due: '2025-12', by: 'Fay', at: '2025-12-01T09:00' } };
    const app = await ready(srv);
    await page(app, UNIT1);
    online(app, false);
    await mark(app, 'booked', '2027-01-14');
    t.eq(adds(srv).length, 0, 'no signal: nothing sent…');
    t.includes(app.toasts(), 'Marked as booked', '…saved');
    t.ok(area(app).includes('Booked · 14/01/2027') && area(app).includes('You · waiting for a signal'), '…shown as marked, and as waiting');
    t.includes(area(app), '1 mark waiting for a signal.', '…and counted');
    const q = store(app).q;
    t.eq(J([q.length, q[0].site, q[0].k, q[0].due, q[0].on, q[0].seen]), J([1, UNIT1, 'booked', '2026-11', '2027-01-14', null]), 'kept on the phone, with what it was looking at (no mark)');
    app.run('retestsForget()');
    app.run("state.view = 'retests'; render()");
    t.includes(area(app), 'You · waiting for a signal', 'PATGo closed and opened: still there');
    // the signal back: it goes before the list is read
    online(app, true); srv.rpc.length = 0;
    await app.fn('retestsRead')(BIG, true); await tick(2); app.stop();
    t.eq(J(srv.rpc.filter(c => /retest/.test(c.fn)).map(c => c.fn)), J(['retest_mark_add', 'retest_list']), 'the mark goes first, then the list is read');
    t.eq(adds(srv)[0].ref, q[0].ref, '…by the phone’s own id for it');
    t.eq(store(app).q.length, 0, '…and no longer waits');

    // a mark there already, two changes with no signal: one goes, naming what was first seen
    online(app, false);
    tap(app, 'retests-site', UNIT2); await tick(2);
    await mark(app, 'booked'); await mark(app, 'lost');
    t.eq(J(store(app).q.map(x => [x.k, x.seen])), J([['lost', 'theirs1']]), 'changed twice: one mark waits, the last, still naming the cloud’s it began from');
    // meanwhile Fay marked it
    srv.answers = [{ changed: true, mark: { id: 'theirs2', s: UNIT2, k: 'booked', due: '2026-12', on: '2027-02-01', by: 'Fay', at: '2026-12-21T12:00' } }];
    srv.page.marks = {};
    online(app, true); await app.fn('retestsSend')(); await tick(2); app.stop();
    t.eq(J([adds(srv).slice(-1)[0].k, adds(srv).slice(-1)[0].seen]), J(['lost', 'theirs1']), 'sent late: the last change, naming the cloud’s mark it began from');
    t.eq(store(app).q.length, 0, 'someone else marked it meanwhile: yours isn’t sent again');
    t.includes(area(app), 'Unit 2: Fay marked it “Booked” before yours (“Lost customer”) was sent. Theirs stays.', '…said, and it stays on the page');
    t.includes(area(app), 'Booked · 01/02/2027', '…theirs shown');
    app.run('retestsForget()'); app.run('render()');
    t.includes(area(app), 'Theirs stays.', '…still said after PATGo is closed and opened');
    tap(app, 'retests-told-ok');
    t.excludes(area(app), 'Theirs stays.', 'OK: gone');
    // taking off one still waiting, with nothing in the cloud: nothing to send
    online(app, false);
    tap(app, 'retests-site', UNIT1); await tick(1);
    app.run(`_retOf(${J(BIG)}).data.marks = {}`);
    await mark(app, 'booked'); await app.fn('retestsUnmark')(); await tick(1);
    t.eq(store(app).q.length, 0, 'marked and taken off with no signal: nothing left to send');
    t.excludes(area(app), 'You · waiting', '…nothing shown');
    // refused; no answer
    await mark(app, 'declined');
    srv.answers = ['lost']; online(app, true);
    await app.fn('retestsSend')(); app.stop();
    t.eq(store(app).q.length, 1, 'no answer: it waits');
    srv.answers = ['function public.retest_mark_add does not exist'];
    await app.fn('retestsSend')(); app.stop();
    t.eq(store(app).q.length, 1, 'no V191 SQL yet: it waits');
    srv.answers = ['patgo_retest_site'];
    await app.fn('retestsSend')(); app.stop();
    t.eq(store(app).q.length, 0, 'refused: let go…');
    t.includes(area(app), 'Unit 1: “Declined” couldn’t be saved.', '…and said');
    tap(app, 'retests-told-ok');
    // with a signal
    const two = sky(), b = await ready(two);
    await page(b, UNIT1);
    two.answers = ['lost'];
    tap(b, 'retests-mark', 'declined'); el(b, 'ret-mark-save').click(); await tick(3);
    t.eq(el(b, 'ret-mark-error').textContent, 'Couldn’t save. Try again.', 'an answer lost: said');
    two.answers = [{ changed: true, mark: { id: 'f1', s: UNIT1, k: 'booked', due: '2026-11', by: 'Fay', at: '2026-12-21T12:00' } }];
    el(b, 'ret-mark-save').click(); await tick(3);
    t.eq(adds(two)[1].ref, adds(two)[0].ref, '…tried again: the same mark, never two');
    t.eq(el(b, 'ret-mark-error').textContent, 'Fay marked this “Booked” just now. Save again if yours should stand.', 'someone marked it meanwhile: theirs said, the sheet stays');
    el(b, 'ret-mark-save').click(); await tick(3); b.stop();
    t.eq(J([adds(two)[2].seen, adds(two)[2].ref !== adds(two)[1].ref]), J(['f1', true]), 'saved again knowingly: over theirs, as a new mark');
    // no room
    online(b, false);
    b.run('_retSave = function () { return false; }');
    tap(b, 'retests-mark', 'lost'); el(b, 'ret-mark-save').click(); await tick(1);
    t.eq(el(b, 'ret-mark-error').textContent, 'This phone is out of space. Nothing has been saved.', 'no room to keep it: never said to be saved');
    t.eq(b.run('_retState().q.length'), 0, '…nor left half there');
  });

  /* ------------------------------------------------------------------ 136d */
  await t.group('136d — the banner (4A 5A): counts, the switch, View and Back; Not on the list yet (2A)', async () => {
    const srv = sky();
    srv.page.off = [{ id: 'je', u: O.id, n: 'Acme — Unit 5', on: '2025-12-04', who: 'Eve', due: '2026-12', why: 'lock' },
      { id: 'jf', u: 'e2e2e2e2-0000-4000-8000-00000000000b', n: 'Beta <b>', on: '2025-12-04', who: 'Eve', due: '2026-12', lk: true, why: 'site' },
      { id: 'jg', u: O.id, n: 'Gone — Away', on: '2025-12-04', who: 'Eve', due: '2026-12', why: 'list' }];
    const app = await ready(srv);
    app.run("state.view = 'sessions'; state.jobsTab = 'phone'; state.sessions = [{ id: 'je', name: 'n', site: 'Acme — Unit 5', date: '2025-12-04', items: [], engineer: 'A' }]; render()");
    t.includes(shown(app), 'Retests: 1\u00a0overdue · 1\u00a0this\u00a0month · 1\u00a0next\u00a0month · 3\u00a0not\u00a0on\u00a0the\u00a0list\u00a0yet', 'overdue, this month and next month (4A), and what needs something first');
    t.includes(shown(app), 'cal-banner cal-overdue" id="retests-banner"', 'overdue: the red one');
    app.run('state.retestRemindersEnabled = false; render()');
    t.excludes(shown(app), 'retests-banner', 'the switch off: no banner (5A)');
    app.run('state.retestRemindersEnabled = true; render()');
    tap(app, 'retests-open', 'phone'); await tick(2);
    t.eq(app.state().view, 'retests', 'View: the Retests page');
    tap(app, 'retests-back');
    t.eq(J([app.state().view, app.state().jobsTab]), J(['sessions', 'phone']), 'Back: the phone’s list it was opened from');
    app.run('retestsOpen()'); tap(app, 'retests-back');
    t.eq(app.state().jobsTab, 'cloud', '…from the Cloud tab: the Cloud tab');
    tap(app, 'open-retest-reminders'); await tick(1);
    t.eq(app.state().view, 'retests', 'the old Retest reminders screen: the Retests page now (2A of the draft)');
    const a = area(app);
    t.ok(a.includes('Not on the list yet') && a.includes('Lock the job and its site joins the list.') && a.includes('Unlock it, add one in Job settings, then lock it again.') && a.includes('Its site isn’t on the Clients list.'), 'each one, and what it needs');
    t.includes(a, 'Beta &lt;b&gt;', 'as text');
    app.run("retestsFilter('overdue')");
    t.excludes(area(app), 'Not on the list yet', 'filtered: only what matches');
    app.run("retestsFilter('overdue')");
    tap(app, 'retests-off-drop', '1'); await tick(2);
    t.eq(J(srv.offs), J([{ o: BIG, holder: 'e2e2e2e2-0000-4000-8000-00000000000b', job: 'jf' }]), 'Stop reminding me: that job');
    t.excludes(area(app), 'Beta', '…gone from the page');
    tap(app, 'retests-off-open', '0'); await tick(1);
    t.eq(J([app.state().activeId, app.state().view !== 'retests']), J(['je', true]), 'Open: this phone’s own job opens');
    const none = sky(); none.page.rows = []; const quiet = await ready(none);
    quiet.run("state.view = 'sessions'; state.jobsTab = 'phone'; render()");
    t.excludes(shown(quiet), 'retests-banner', 'nothing due: no banner');
    t.includes(app.fn('renderSettingsRetest')(), 'Show retests that are due', 'the settings page: the same switch, in the new words');
    t.eq(app.fn('settingsPageVisible')('settingsRetest'), true, '…for those who plan');
  });

  /* ------------------------------------------------------------------ 136e */
  await t.group('136e — the tick in Job settings (3A): your own list, a business’s; no site; a clash; the SQL', async () => {
    const s1 = sky(); s1.page.list = 'own'; s1.page.rows = [Object.assign({}, s1.page.rows[5], { id: 'site_2', n: 'Barn' })];
    const own = await ready(s1, MINE);
    own.run("state.clients = [{ id: 'client_2', name: 'Zed Farm' }]; state.sites = [{ id: 'site_2', clientId: 'client_2', name: 'Barn', notes: 'Dog' }]; state.sessions = [{ id: 'k1', name: 'n', site: 'Zed Farm — Barn', clientId: 'client_2', siteId: 'site_2', date: '2025-12-04', items: [], engineer: 'A' }]; state.activeId = 'k1'");
    const form = (app) => { app.run("state.editForm = Object.assign({}, state.editForm); "); return app.fn('renderEditSession')(); };
    t.ok(form(own).includes('id="retests-tick-on"') && !form(own).includes('ef-retest'), 'Job settings: the site’s tick, not the job’s');
    t.excludes(form(own), 'retests-tick-every', '…no period until it’s ticked');
    own.run("CHANGE_ACTIONS['retests-tick'](true)");
    t.eq(J(own.state().sites[0]), J({ id: 'site_2', clientId: 'client_2', name: 'Barn', notes: 'Dog', regular: true, every: 12 }), 'ticked: the site’s own record, everything else as it was');
    t.eq(own.run("'retestTrack' in state.sessions[0]"), false, '…nothing written into the job');
    t.eq(J([store(own).orgs[ONE].data.rows[0].r, store(own).orgs[ONE].data.rows[0].e, store(own).orgs[ONE].day]), J([true, 12, '']), '…the list on the phone follows, and is read again next time');
    t.ok(form(own).includes('December 2026') && form(own).includes('retests-tick-every'), '…when it’s due, and the period');
    own.run("CHANGE_ACTIONS['retests-tick-every']('6')");
    t.eq(own.state().sites[0].every, 6, 'the period changed');
    own.run("CHANGE_ACTIONS['retests-tick'](false)");
    t.eq(J(own.state().sites[0]), J({ id: 'site_2', clientId: 'client_2', name: 'Barn', notes: 'Dog' }), 'taken off: the record as before');
    own.run("state.sessions[0].site = 'Zed Farm'; state.sessions[0].siteId = ''");
    t.includes(form(own), 'Retests go by the site.', 'no site on the job: said, nothing to tick');
    own.run('state.retestRemindersEnabled = false');
    t.excludes(form(own), 'retests-tick', 'the switch off: not in Job settings, as before (5A)');

    const s2 = sky(), team = await ready(s2);
    await P.readAll(team); team.stop();
    team.run(`state.sessions = [{ id: 'k2', name: 'n', site: 'Acme Ltd — Unit 1', siteId: ${J(UNIT1)}, businessId: ${J(BIG)}, date: '2025-12-04', items: [], engineer: 'A' }]; state.activeId = 'k2'`);
    t.includes(form(team), 'id="retests-tick-on"', 'a business’s job: its shared list’s site');
    team.run("CHANGE_ACTIONS['retests-tick'](true)"); await tick(3); team.stop();
    t.eq(J([s2.places[0].o, s2.places[0].place, s2.places[0].d]), J([BIG, UNIT1, { r: true, e: 12 }]), 'ticked: through the business’s own way in (place_details)');
    s2.placeAnswer = { changed: true, row: { db: 'Fay', id: UNIT1, r: true, e: 24 } };
    team.run("CHANGE_ACTIONS['retests-tick-every']('6')"); await tick(3); team.stop();
    t.includes(team.toasts(), 'Fay changed this site just now. Theirs is shown.', 'someone changed it meanwhile: theirs stays, said');
    online(team, false); const n = s2.places.length;
    team.run("CHANGE_ACTIONS['retests-tick'](true)"); await tick(2);
    t.eq(s2.places.length, n, 'no signal: not sent');
    t.includes(team.toasts(), 'You need a signal to change a Repeat site', '…said');
    const eng = await phone(sky('engineer'), BIGCO('engineer')); online(eng, true);
    eng.run(`state.retestRemindersEnabled = true; state.sessions = [{ id: 'k3', name: 'n', site: 'Acme Ltd — Unit 1', businessId: ${J(BIG)}, date: '2025-12-04', items: [], engineer: 'A' }]; state.activeId = 'k3'`);
    t.ok(!form(eng).includes('retests-tick') && !form(eng).includes('ef-retest'), 'an Engineer on the firm’s job: neither tick');

    const mig = read('supabase/v191-retest-phone.sql'), end = '-- ================================================================ end V191\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V191\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 8000 && read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets the SQL byte for byte, as schema.sql’s last section');
    for (let k = 1; k <= 6; k++) t.ok(new RegExp('^select ' + k + ", '", 'm').test(mig), `self-check G${k}`);
    t.includes(mig, "to_regprocedure('public.retest_page(uuid)') is null", 'needs V190 first');
    t.includes(block, "from public._retest_ticked(o) t where t.locked and t.site is not null", '1A: a locked job at a site on the list');
    t.includes(block, "values (o, j.holder, j.job, 'carried') on conflict do nothing;", '…once: a site unticked later stays so');
    t.includes(block, "is distinct from seen then\n    return jsonb_strip_nulls(jsonb_build_object('changed', true", '6A: never over a mark that wasn’t seen');
    t.includes(block, "if found then return jsonb_build_object('mark', public._retest_mark_json(r)); end if;", '…and sent twice is one');
    t.excludes(block, 'update public.sessions', 'never writes into a job');
    t.excludes(block, 'create policy', 'no read rule loosened'); t.excludes(block, 'grant select', '…nor a table opened');
  });

  /* ------------------------------------------------------------------ 136f */
  await t.group('136f — release V191: no new script; What’s new; About; “Repeat site” everywhere', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V191V191', 'APP_VERSION, and What’s new rolled (a feature release)');
    const sw = read('sw.js'), idx = read('index.html');
    t.includes(sw, "const CACHE_VERSION = 'pat-v191';", 'cache key pat-v191');
    t.eq((idx.match(/<script src="[a-z0-9-]+\.js"/g) || []).length, (sw.match(/^ {2}'\.\/[a-z0-9-]+\.js',/gm) || []).length, 'index.html and the precache list agree');
    const core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Retests on your phone.</strong>', '…this one'); t.includes(copy, 'due this month and due next month.</li>', '…to its end');
    const help = read('render-help.js');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map(x => x.slice(11, 15))), J(['V191', 'V190', 'V189']), 'About: three versions');
    t.includes(help, 'The Retests list works from your phone.', 'About: V191’s line');
    for (const f of ['clients.js', 'places.js', 'tidy.js', 'sync.js', 'retests.js', 'render-settings.js']) {
      const said = read(f).split('\n').filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l) && !/^ {3}V191 \(R100/.test(l)).join('\n');
      t.excludes(said, 'egular customer', f + ': the old name isn’t on screen');
    }
  });
};
