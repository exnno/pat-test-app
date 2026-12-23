/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   144 — V198: the People page (people.js), the business's own details in Settings, page names in capitals (R104).
     144a  who gets it, and from where; never an Engineer or a business of one; without office.js or people.js.
     144b  the list: by name, what each is doing in words, the month, who has left, safe text, invites.
     144c  what it reads: once, the stamp, held a minute, on its own page only; no signal; no V198 SQL; nonsense dropped.
     144d  a person: their months, planned work, jobs, what may be done and by whom; beside, over, or a page.
     144e  their jobs open as the Jobs page's do, and are put right from the answer; See all; Plan a job.
     144f  the business's own details: Settings on a computer, the card on a phone; approvals go to People.
     144g  release V198: What's new, About, cache; one script, one SQL file, in step; capitals; nothing stored.
   ⚠ CANNOT PROVE: how it looks, or the SQL. Real Chrome and a real Postgres 16 did. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const { tap, until, html, O, ED, TOM, BIG, ONE } = require('./103-v164.js').kit;
const { biz, TEAM, BOTH, SOLO, world, dev, size, el } = require('./139-v194.js').kit;
const A = require('./130-v185.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const OL = '0ddba11c-0000-4000-8000-0000000000aa', GONE = '0ddba11c-0000-4000-8000-0000000000bb', TWO = '0ddba11c-0000-4000-8000-000000000002';
const member = (org, user, name, role) => ({ business_id: org, user_id: user, name, role, is_you: user === O.id, email: (name || 'x').replace(/\W/g, '').toLowerCase() + '@example.com' });
const PEOPLE = [member(BIG, O.id, 'Zed', 'owner'), member(BIG, ED, '<i>Eddie Two', 'engineer'), member(BIG, TOM, 'Tom', 'team_leader'), member(BIG, OL, 'Una', 'office'), member(ONE, ED, 'Elsewhere', 'engineer')];
const iso = (ms) => new Date(ms).toISOString(), MIN = 60000, DAY = 86400000;
const NOW = Date.now(), last = (ts, at, s, lk) => Object.assign({ ts: iso(ts), at: iso(at), s }, lk ? { lk: true } : {});
const SUM = (x) => Object.assign({ stamp: 's1', now: iso(Date.now()), month: '2026-12', people: [
  { u: O.id, r: 'owner', n: 'Zed', t: 2, l: last(NOW - 5 * DAY, NOW, 'Hall', true) },
  { u: ED, r: 'engineer', n: 'Old name', t: 146, j: 11, i: 1518, f: 44, pj: 14, pi: 1902, pf: 51, l: last(NOW - 1000, NOW - 1000, 'Acme — <b>Unit 1') },
  { u: TOM, r: 'team_leader', n: 'Tom' }, { u: OL, r: 'office', n: 'Una' },
  { u: GONE, g: true, n: 'Chris', gd: '2026-11-30', t: 1, l: last(NOW - 40 * DAY, NOW - 40 * DAY, 'Yard', true) }] }, x);
const JOBS = () => ({ jobs: [{ id: 'ZZP1', site: 'Acme — <b>HQ', date: '2026-12-21', n_items: 5, n_fails: 1, locked: 'true', lk: '2026-12-21T10:00:00.000Z', photos: 2 },
  { id: 'ZZP2', site: 'Unit 9', date: '2026-12-20', n_items: 1, locked: 'false' }, { id: 'ZZP3', name: 'Named', date: '', locked: 'true', certNo: '77' }, { id: 'bad id "', site: 'Nonsense', locked: 'true' }] });
const inv = (n, st, x) => Object.assign({ id: `d0d0d0d0-0000-4000-8000-00000000009${n}`, business_id: BIG, email: `r${n}@example.com`, name: 'Robin' + n, role: 'engineer', status: st, expires_at: '2026-12-27T10:00:00Z', decided_at: '2026-12-20T10:00:00Z', can_cancel: true }, x);
const ANSWERS = () => ({ business_people: () => PEOPLE, business_invites: () => [inv(1, 'waiting'), inv(2, 'joined'), inv(3, 'waiting', { business_id: ONE })], people_summary: (b) => b.have === 's1' ? { same: true, now: iso(Date.now()) } : SUM(),
  people_jobs: () => JOBS(), member_devices: (b) => b.u === ED ? [{ kind: 'iPhone', last_used: '2020-01-02T10:00:00Z' }, { kind: 'Mac', last_used: iso(Date.now()) }] : [] });
const plans = () => [A.row(1, { u: ED, d: '2027-01-06', s: '<b>Late' }), A.row(2, { u: ED, d: '2027-01-04', s: 'Soon' }), A.row(3, { u: TOM, s: 'Toms' }), A.row(4, { u: ED, s: 'Begun', st: '2026-12-19T09:00:00+00:00' }), A.row(5, { u: ED, d: undefined, s: 'Whenever' })];
async function page(o) {
  const c = o || {}, list = c.list || TEAM, srv = world(plans(), list, Object.assign(ANSWERS(), c.answers));
  const app = await dev(c.w || 1440, c.h || 900, list, srv);
  if (c.stay) return app;
  app.run("peopleOpen('')");
  await until(() => !app.run('_peopleOf(peopleOrg()).busy')); await tick(2);
  return app;
}
const asked = (app, fn) => app.srv.asked.filter(x => x.fn === fn);
const names = (app) => (html(app).match(/id="pp-row-[^"]+"[^>]*>(?:<span class="pp-card-body"><b>)?([^<]*)/g) || []).map(x => x.replace(/.*>/, ''));
const rowOf = (app, u) => { const h = html(app), i = h.indexOf('id="pp-row-' + u + '"'), a = h.lastIndexOf('<tr', i); return i < 0 ? '' : h.slice(a, h.indexOf('</tr>', i)); };
const open = async (app, u) => { tap(app, 'people-pick', u); await until(() => !app.run(`_peopleJobsOf(peopleOrg(), ${J(u)}).busy`)); await until(() => !app.run('_assignOf(peopleOrg()).loading')); await tick(3); };
const side = (app) => { const h = html(app), i = h.indexOf('id="people-side"'); return i < 0 ? '' : h.slice(i, h.indexOf('</aside>', i)); };
const ENG = [biz(BIG, 'engineer', 3, { def: true })], OFF = [biz(BIG, 'office', 3, { def: true })], TL = [biz(BIG, 'team_leader', 3, { def: true })];

module.exports = async function () {
  await t.group('144a — who gets the People page, and from where', async () => {
    const app = await page(); t.eq(app.state().view, 'people', 'a page of its own'); t.eq(app.fn('officeAt')(), 'people', 'the menu’s People is lit'); t.includes(html(app), 'id="people-table"', 'a table');
    const go = async (list, w) => { const a = await page({ list, w, h: w < 700 ? 844 : 900, stay: true }); a.run('render()'); return a; };
    for (const [who, list] of [['a Team leader', TL], ['the Office', OFF]]) { const a = await go(list, 1440); t.includes(html(a), 'id="office-go-people"', who + ' has it'); }
    const eng = await go(ENG, 1440); t.eq(eng.run('peopleChoices().length'), 0, 'an Engineer: never'); t.excludes(html(eng), 'office-go-people', '…no menu line'); eng.run("peopleOpen('')"); t.eq(eng.state().view, 'sessions', '…a tap does nothing');
    eng.run("state.view = 'people'; render()"); t.excludes(html(eng), 'id="people-page"', '…nor by a stray view'); t.eq(asked(eng, 'people_summary').length, 0, '…and nothing is asked');
    const solo = await go(SOLO, 1440); t.excludes(html(solo), 'office-go-people', 'a business of one: no People'); t.eq(solo.fn('peopleLineHTML')(), '', '…nor a button');
    const ph = await go(TEAM, 390); ph.run("state.jobsTab = 'cloud'; render()"); t.includes(html(ph), 'id="people-line"', 'an Owner’s phone: a button in the Cloud tab'); tap(ph, 'people-open'); await until(() => !ph.run('_peopleOf(peopleOrg()).busy')); await tick(2); t.eq(ph.state().view, 'people', '…opens it'); t.includes(html(ph), 'class="pp-card"', '…as cards'); t.excludes(html(ph), 'oj-table', '…no table');
    ph.run("state.jobsTab = 'phone'"); tap(ph, 'people-back'); t.deepEq([ph.state().view, ph.state().jobsTab], ['sessions', 'cloud'], 'Back: the Cloud tab');
    const engPh = await go(ENG, 390); engPh.run("state.jobsTab = 'cloud'; render()"); t.excludes(html(engPh), 'people-line', 'an Engineer’s phone: no button');
    const off = await go(OFF, 390); tap(off, 'office-go', 'people'); t.eq(off.state().view, 'people', 'the Office’s phone, from More'); t.excludes(html(off), 'id="people-back"', '…with no Back: the bar is there');
    const none = await go(TEAM, 390); none.run("for (const k of Object.keys(globalThis)) if (/^_?(render)?[oO]ffice[A-Z]/.test(k)) globalThis[k] = undefined; state.jobsTab = 'cloud'; render()"); t.excludes(html(none), 'people-line', 'without office.js: no button, and the Jobs screen still opens');
    none.run("setView('cloudBusiness')"); t.includes(html(none), 'id="biz-people-head-0"', '…the people are on the Business page, as they were');
    const no = await go(TEAM, 1440); no.run("for (const k of Object.keys(globalThis)) if (/^(_?people[A-Z]|renderPeople$)/.test(k)) globalThis[k] = undefined; render()"); t.excludes(html(no), 'office-go-people', 'without people.js: no line');
    t.eq(no.run("(() => { try { for (const v of ['people', 'cloudBusiness', 'settings', 'today', 'sessions']) { state.view = v; render(); } for (const k of ['open','back','refresh','pick','close','job','all','plan','planned']) ACTIONS['people-' + k]('x'); return 'quiet'; } catch (e) { return String(e); } })()"), 'quiet', '…every page opens and a stray tap does nothing');
    const two = await go([biz(BIG, 'owner', 3, { def: true }), biz(TWO, 'office', 4, { name: 'Third' }), biz(ONE, 'engineer', 2)], 390); two.run(`peopleOpen(${J(TWO)})`); t.eq(two.fn('peopleOrg')(), TWO, 'opened on the business named'); t.includes(html(two), 'id="people-scope"', 'two run: a choice'); t.excludes(html(two), `<option value="${ONE}"`, '…never one only tested for');
    two.run(`CHANGE_ACTIONS['people-scope'](${J(BIG)})`); t.eq(two.fn('peopleOrg')(), BIG, '…changed'); const wide2 = await go([biz(BIG, 'owner', 3, { def: true }), biz(TWO, 'office', 4, { name: 'Third' })], 1440); wide2.run(`_peopleState().org = ${J(TWO)}`); t.eq(wide2.fn('peopleOrg')(), BIG, 'with the menu: the business picked there'); two.run("_peopleState().org = 'nonsense'"); t.ok([BIG, TWO].includes(two.fn('peopleOrg')()), 'nonsense: one of theirs');
  });

  await t.group('144b — the list: by name, never ranked; what each is doing; the month; who has left', async () => {
    const app = await page(), h = html(app);
    t.deepEq(names(app), ['&lt;i&gt;Eddie Two', 'Tom', 'Una', 'Zed (you)', 'Chris'], 'by name, whoever did most; then who has left; names are text'); t.excludes(h, 'Elsewhere', 'nobody from another business'); t.excludes(h, 'Old name', 'the name is the one just read');
    t.includes(rowOf(app, ED), 'office-chip is-good">Testing now', 'heard within the hour, on today’s work: testing now'); t.includes(rowOf(app, ED), '&lt;b&gt;Unit 1, Acme', '…where, as text');
    t.deepEq((rowOf(app, ED).match(/pp-n">(?:<span class="[^"]+">)?([\d,–]+)/g) || []).map(x => x.replace(/.*>/, '')), ['11', '1,518', '44'], 'this month: jobs, items, fails'); t.includes(rowOf(app, ED), 'fail-text">44', '…fails in red'); t.excludes(rowOf(app, TOM), 'fail-text', '…none: not red');
    t.includes(rowOf(app, TOM), 'Nothing tested yet', 'nothing ever'); t.includes(rowOf(app, OL), 'Doesn’t test', 'the Office'); t.includes(rowOf(app, OL), '<span class="muted">–', '…no figures'); t.includes(rowOf(app, O.id), 'Last tested ', 'the last time');
    t.includes(rowOf(app, GONE), 'Left 30/11/2026', 'left, and when'); t.ok(h.indexOf('id="people-left"') > h.indexOf('id="people-table"'), '…a table of their own, below'); t.includes(h, '4 people.', 'counted without them');
    t.includes(h, 'Jobs, items and fails are for December.', 'which month'); t.includes(h, 'Robin1, Engineer', 'an invite'); t.eq((h.match(/data-action="biz-invite-share"/g) || []).length, 1, '…Share again only while it waits'); t.excludes(h, 'Robin3', '…another business’s isn’t here'); t.includes(h, `data-action="biz-invite" data-arg="${BIG}"`, 'Invite someone');
    // the words, one at a time
    const say = (l, x) => app.run(`(() => { const r = _peopleOf(peopleOrg()); r.data.by[${J(TOM)}].last = ${l}; const m = peopleModel(peopleOrg()).here.find(q => q.u === ${J(TOM)}); return ${x || '_peopleWhen(m)'}; })()`);
    const L = (ms, at, lk) => `{ ms: ${ms}, at: ${at}, s: 'Unit', lk: ${!!lk} }`, noon = new Date(); noon.setHours(12, 0, 0, 0); const n = noon.getTime(); app.run(`_peopleOf(peopleOrg()).skew = ${n} - Date.now()`);   // the cloud says it is noon: true at any hour this runs
    t.eq(say(L(n, n - 59 * MIN)), 'Testing now', '59 minutes: still now'); t.ok(/^Last heard \d\d:\d\d today$/.test(say(L(n, n - 61 * MIN))), 'over the hour: last heard, never “stopped”'); t.eq(say(L(n, n, true)), 'Last tested today', 'locked: not testing now');
    t.eq(say(L(n - DAY, n)), 'Last tested yesterday', 'yesterday, though a correction was heard just now'); t.ok(/^Last tested \d\d\/\d\d\/\d{4}$/.test(say(L(n - 3 * DAY, n))), 'then the date');
    app.run(`_peopleOf(peopleOrg()).skew += ${2 * 60 * MIN}`); t.ok(/^Last heard/.test(say(L(n, n - 30 * MIN))), 'by the cloud’s clock, not this device’s'); app.run('_peopleOf(peopleOrg()).skew = 0');
    app.run("_bizTeam = { u: _bizUid(), people: _bizTeam.people.filter(p => p.user !== " + J(ED) + "), invites: [] }; render()"); t.ok(html(app).indexOf('pp-row-' + ED) > html(app).indexOf('id="people-left"'), 'removed just now: with those who have left, at once'); t.excludes(html(app), 'id="people-invites"', 'no invites: no heading');
    app.run(`_peopleOf(peopleOrg()).data.by[${J(GONE)}].t = 0; render()`); t.excludes(html(app), 'pp-row-' + GONE, 'nothing of theirs held: not listed');
    const ph = await page({ w: 390, h: 844 }), p = html(ph); t.includes(p, '11 jobs, 1,518 items, <span class="fail-text">44 fails', 'a phone: in words'); t.includes(p, 'Testing now</span>: &lt;b&gt;Unit 1', '…and where, as text');
  });

  await t.group('144c — what it reads, and when', async () => {
    const app = await page(); t.deepEq(asked(app, 'people_summary').map(x => x.b), [{ o: BIG, have: '' }], 'once, for the business shown'); t.eq(asked(app, 'people_jobs').length + asked(app, 'member_devices').length, 0, 'nobody’s jobs or devices until they are opened');
    tap(app, 'office-go', 'settings'); tap(app, 'office-go', 'people'); await tick(6); t.eq(asked(app, 'people_summary').length, 1, 'opened again within a minute: not read');
    tap(app, 'people-refresh'); await until(() => !app.run('_peopleOf(peopleOrg()).busy')); t.eq(asked(app, 'people_summary')[1].b.have, 's1', 'Read again: says what it holds'); t.includes(html(app), 'Testing now', '…“same”: what is held stays'); t.includes(html(app), 'are for December. Updated ', '…and it is an answer, not a failure');
    app.run(`_peopleOf(peopleOrg()).at -= ${61000}`); tap(app, 'office-go', 'people'); await until(() => !app.run('_peopleOf(peopleOrg()).busy')); t.eq(asked(app, 'people_summary').length, 3, 'after a minute: read');
    app.run('navigator.onLine = false'); tap(app, 'people-refresh'); await tick(2); t.includes(html(app), 'No signal. This is as read at ', 'no signal: said, with when'); t.includes(html(app), 'Testing now', '…the list stays'); t.eq(asked(app, 'people_summary').length, 3, '…nothing sent'); app.run('navigator.onLine = true');
    app.run('wasRender = render; drew = 0; render = () => { drew++; wasRender(); }'); app.run("state.view = 'settings'"); app.fn('peoplePaint')(); t.eq(app.run('drew'), 0, 'an answer landing after they have gone redraws nothing');
    app.run("state.view = 'people'; openNameSheet({ title: 'x', value: '', confirmLabel: 'Save', maxlength: 9, onConfirm: () => {} }); drew = 0"); app.fn('peoplePaint')(); t.eq(app.run('drew'), 0, '…nor under a sheet being typed in');

    const old = await page({ answers: { people_summary: () => { throw new Error('x'); } } }); t.includes(html(old), 'Couldn’t reach the cloud.', 'a failed read: said'); t.includes(html(old), 'Tom', '…the names are still there'); t.includes(rowOf(old, TOM), '<span class="muted">–', '…with no figures made up'); tap(old, 'office-go', 'people'); await tick(6); t.eq(asked(old, 'people_summary').length, 2, '…and opened again it is tried again, minute or no minute');
    t.eq(old.run("_peopleErrWords({ code: 'PGRST202', message: 'Could not find the function public.people_summary(have, o)' })"), 'The cloud hasn’t been set up for this page yet (supabase/v198-people.sql).', 'no V198 SQL: names the file'); t.eq(old.run("_peopleErrWords({ message: 'patgo_people_role' })"), 'Only the Owner, a Team leader or the Office can see this.', 'refused: why');
    const clean = (d) => old.run(`JSON.stringify(_peopleClean(${J(d)}))`);
    t.eq(clean({ month: 'x', people: [] }), 'null', 'not an answer: dropped'); const c = JSON.parse(clean(SUM({ people: [{ u: 'no', t: 1 }, null, { u: ED, i: -4, j: 'x', f: 1.6, n: 7, gd: '<b>', l: { ts: 'never', s: 'x' } }] })));
    t.deepEq(c.by, { [ED]: { u: ED, n: '', r: '', gone: false, gd: '', t: 0, j: 0, i: 0, f: 2, pj: 0, pi: 0, pf: 0, last: null } }, 'nonsense in it: dropped or nought');
    t.excludes(read('people.js'), 'localStorage', 'nothing is stored'); t.excludes(read('people.js'), 'setInterval', 'and no clock runs');
  });

  await t.group('144d — a person: their months, what is planned, their jobs, and what may be done', async () => {
    const app = await page(); await open(app, ED); const s = side(app);
    t.includes(html(app), 'oj-wrap has-look', 'beside the list'); t.ok(/oj-row is-sel" data-action="people-pick" data-arg="[^"]+">[\s\S]{0,400}Eddie/.test(html(app)), '…the row marked'); t.includes(s, '&lt;i&gt;Eddie Two', 'by name, as text'); t.includes(s, 'Engineer, paid seat<br>', 'role and seat'); t.includes(s, 'ieddietwo@example.com', 'email');
    t.includes(s, 'This month <span class="oj-sub">December', 'this month'); t.includes(s, 'Last month <span class="oj-sub">November', '…and last'); t.includes(s, '<b>1,518</b>', 'items'); t.includes(s, '<td>1,902</td>', 'last month’s'); t.includes(s, 'fail-text">51', 'fails');
    t.eq(app.run("_peopleMonth('2027-01', 1)"), 'December', 'January: last month is December');
    t.includes(s, 'Planned (3)', 'planned for them, not started'); t.ok(s.indexOf('Soon') < s.indexOf('Late') && s.indexOf('Late') < s.indexOf('Whenever'), '…soonest first, any day last'); t.excludes(s, 'Toms', '…nobody else’s'); t.excludes(s, 'Begun', '…nor one begun'); t.includes(s, '&lt;b&gt;Late', '…as text');
    t.deepEq(asked(app, 'people_jobs').map(x => x.b), [{ o: BIG, u: ED }], 'their jobs: asked once'); t.eq((s.match(/data-action="people-job"/g) || []).length, 3, 'three; an id PATGo couldn’t have made is dropped'); t.includes(s, '&lt;b&gt;HQ', 'as text'); t.includes(s, 'is-warn">Needs certificate', 'the Jobs table’s own words'); t.includes(s, 'Not locked', '…'); t.includes(s, 'Certificate 77', '…'); t.includes(s, '21/12/2026, 5 items, <span class="fail-text">1 fail', 'date, items, fails');
    t.includes(s, 'See all 146 in Jobs', 'the rest are on the Jobs page');
    t.includes(s, `data-action="biz-role" data-arg="${BIG}:${ED}"`, 'the Owner: Change role'); t.includes(s, `data-action="biz-remove" data-arg="${BIG}:${ED}"`, '…and Remove'); t.excludes(html(app).replace(s, ''), 'biz-remove', '…never in the list');
    t.deepEq(asked(app, 'member_devices').map(x => x.b.u), [ED], 'last used: asked for the one opened'); t.eq((el(app, 'people-used-' + BIG + '-' + ED) || {}).textContent, 'Today', '…the latest of their devices'); app.run('render(); render()'); await tick(3); t.eq(asked(app, 'member_devices').length, 1, '…held, not asked again');
    await open(app, TOM); t.includes(side(app), 'Team leader, paid seat', 'another taps in its place'); t.includes(side(app), 'Toms', '…their planned job');
    app.run("_people.by[peopleOrg()].jobs[" + J(ED) + "].at = Date.now()"); await open(app, ED); t.eq(asked(app, 'people_jobs').filter(x => x.b.u === ED).length, 1, 'back within five minutes: not read again');
    await open(app, O.id); t.excludes(side(app), 'biz-remove', 'yourself: no Remove'); t.excludes(side(app), 'biz-role', '…nor Change role'); t.includes(side(app), 'data-action="biz-myname"', '…your name'); t.includes(side(app), 'Plan a job for yourself', '…a job for yourself'); t.excludes(side(app), 'Last used', '…');
    await open(app, OL); t.excludes(side(app), 'people-plan', 'the Office: nothing to plan'); t.excludes(side(app), 'people-figs', '…no figures'); t.includes(side(app), 'biz-role', '…but Change role');
    await open(app, GONE); t.includes(side(app), 'Left 30/11/2026', 'left'); t.excludes(side(app), 'people-plan', '…no job to plan'); t.excludes(side(app), 'biz-remove', '…nothing to remove'); t.excludes(side(app), 'Planned', '…'); t.includes(side(app), 'people-jobs', '…their jobs');
    t.eq(app.fn('officeKey')({ key: 'Escape' }), true, 'Esc'); t.eq(side(app), '', '…shuts it'); t.eq(app.state().view, 'people', '…the list stays'); t.eq(app.fn('officeKey')({ key: 'Escape' }), false, '…once');
    tap(app, 'people-pick', 'nobody'); t.eq(app.run('_peopleState().sel'), '', 'nobody by that name: nothing');
    app.run("ACTIONS['people-pick'](" + J(ED) + "); ACTIONS['office-go']('people')"); t.eq(side(app), '', 'People in the menu: back to the list');
    const tl = await page({ list: TL }); await open(tl, ED); t.excludes(side(tl), 'biz-role', 'a Team leader changes no role'); t.includes(side(tl), 'biz-remove', '…removes an Engineer'); await open(tl, OL); t.excludes(side(tl), 'biz-remove', '…not the Office'); t.eq(asked(tl, 'member_devices').length, 1, '…nor asks about their devices');
    const ph = await page({ w: 390, h: 844 }); await open(ph, ED); const h = html(ph); t.includes(h, 'id="people-person"', 'a phone: a page of their own'); t.excludes(h, 'id="people-table"', '…not the list'); t.includes(h, 'id="people-jobs"', '…the same things'); tap(ph, 'people-back'); t.includes(html(ph), 'id="people-table"', 'Back: the list'); t.eq(ph.state().view, 'people', '…');
    const bad = await page({ answers: { people_jobs: () => ({}) } }); await open(bad, ED); t.includes(side(bad), 'Couldn’t reach the cloud.', 'their jobs can’t be read: said'); t.includes(side(bad), '1,518', '…the rest is there');
    const empty = await page({ answers: { people_jobs: () => ({ jobs: [] }) } }); await open(empty, TOM); t.includes(side(empty), 'No jobs yet.', 'none: said'); t.excludes(side(empty), 'people-all', '…no link');
  });

  await t.group('144e — their jobs, See all, Plan a job', async () => {
    const app = await page(); await open(app, ED);
    tap(app, 'people-job', 'ZZP1'); let look = app.state().cloudLook; t.deepEq([look.user, look.id, look.org, look.from, look.panel], [ED, 'ZZP1', BIG, 'people', true], 'the business’s own look, in the panel'); t.includes(html(app), 'id="office-side"', '…there'); t.eq(side(app), '', '…in the person’s place');
    t.eq(look.row.photos, 2, 'its photos counted'); t.eq(look.row.who.name, '<i>Eddie Two', 'whose'); t.eq(look.row.mine, false, 'not yours');
    tap(app, 'office-look-close'); t.eq(app.state().cloudLook, null, 'shut'); t.includes(side(app), 'Eddie Two', '…back to the person');
    app.run(`state.cloudJobs = null; cloudRowsTake([{ u: ${J(ED)}, id: 'ZZP1', doc: { locked: true, lockedAt: '2026-12-21T10:00:00.000Z', certNo: '1050', reportAt: '2026-12-23T10:00:00.000Z' } }])`); app.run('render()'); t.includes(side(app), 'Certificate 1050', 'a certificate made: put right from the answer, though the Jobs page was never opened'); t.eq(asked(app, 'people_jobs').length, 1, '…nothing read again');
    app.run(`_cloudBinDrop(${J(ED)}, 'ZZP1'); render()`); t.excludes(side(app), 'ZZP1', 'deleted: gone from the list'); t.includes(side(app), 'See all 145 in Jobs', '…and the count'); app.run(`_cloudBinDrop(${J(ED)}, 'ZZP1')`); t.eq(app.run(`_peopleOf(peopleOrg()).data.by[${J(ED)}].t`), 145, '…once'); app.run(`peopleJobGone(${J(TOM)}, 'ZZP2'); render()`); t.includes(side(app), 'ZZP2', 'the same id under somebody else: left alone');
    tap(app, 'people-job', 'ZZP2'); await open(app, TOM); t.eq(app.state().cloudLook, null, 'another person tapped: the open job shuts'); t.includes(side(app), 'Tom', '…and they are shown');
    tap(app, 'people-all', ED); const cj = app.state().cloudJobs; t.deepEq([app.state().view, app.state().jobsTab, cj.scope, cj.person, cj.q, cj.lockf], ['sessions', 'cloud', BIG, ED, '', ''], 'See all: the Jobs page, only theirs'); await until(() => app.run('cloudScopeStatus().ok')); t.eq(app.fn('cloudJobsModel')().person, ED, '…still, once it is read');

    const p = await page(); await open(p, ED); tap(p, 'people-plan', ED); await until(() => p.run('!!_assignSheet')); t.eq(el(p, 'as-who-' + ED).checked, true, 'Plan a job: their box is ticked'); t.eq(!!el(p, 'as-who-' + TOM).checked, false, '…nobody else’s'); t.eq(el(p, 'as-first-' + ED).hidden, false, '…their first number asked for'); t.eq(p.run('_dock'), null, 'a pop-up, over the page'); t.eq(p.run('_assignSheet.typed()'), true, '…and it asks before it is lost');
    p.run('_assignSheet.close()'); tap(p, 'people-planned', A.id(2)); t.eq(p.run('_assignSheet && _assignSheet.row.s'), 'Soon', 'a planned one: opens to be changed'); p.run('_assignSheet.close()');
    p.run('drew = 0; wasRender = render; render = () => { drew++; wasRender(); }; assignPaint()'); t.ok(p.run('drew') > 0, 'planned or changed: this page says so');
    p.run('navigator.onLine = false'); tap(p, 'people-plan', ED); t.eq(p.run('_assignSheet'), null, 'no signal: nothing opens');
    const mine = await page({ answers: { people_jobs: () => ({ jobs: [{ id: 'ZZM', site: 'Mine', locked: 'true' }] }) } }); await open(mine, O.id); tap(mine, 'people-job', 'ZZM'); t.eq(mine.state().cloudLook.row.mine, true, 'your own'); mine.run('brought = null; _cloudBring = (ids) => { brought = ids; }; cloudLookBring()'); t.deepEq([mine.state().view, mine.run('brought.join()')], ['sessions', 'ZZM'], '…brought onto this computer, from the Jobs screen');
  });

  await t.group('144f — the business’s own details; approvals', async () => {
    const both = BOTH.concat([biz(TWO, 'engineer', 4, { name: 'Third <b>Co' })]);
    const app = await page({ list: both }); app.run(`_bizSeats = { u: _bizUid(), list: [{ id: ${J(BIG)}, owner: true, seats: 2, plan: 'active', billed: true, every: 'month', changes: [], unseen: 0 }] }`); tap(app, 'office-go', 'settings'); let h = html(app);
    t.includes(h, 'Your Business</h2>', 'Settings, Account & Sync: the business'); t.ok(h.indexOf('Your Business</h2>') < h.indexOf('Subscription</h2>') && h.indexOf('Subscription</h2>') < h.indexOf('Account</h2>') && h.indexOf('Account</h2>') < h.indexOf('Sync</h2>'), '…first, then subscription, account, sync');
    t.includes(h, '<span>2 (1 Engineer, 1 Team leader)</span>', 'paid seats, and who'); t.includes(h, '<span>Your main business</span><span>Yes</span>', 'the main one'); t.includes(h, `data-action="biz-rename" data-arg="${BIG}"`, 'Rename'); t.includes(h, `data-action="people-open" data-arg="${BIG}"`, 'See People'); t.excludes(h, `data-action="biz-leave" data-arg="${BIG}"`, 'an Owner can’t leave their own');
    t.includes(h, 'Your Other Businesses', 'the others'); t.excludes(h, 'Third <b>Co', '…as text'); t.includes(h, `data-action="biz-leave" data-arg="${TWO}"`, '…one they test for can be left'); t.includes(h, `data-action="biz-main" data-arg="${TWO}"`, '…or made the main one'); t.excludes(h, 'biz-seats-plan-0', 'billed: the price is on the Subscription card');
    app.run("_bizSeats.list[0].billed = false; _bizSeats.list[0].plan = 'trial'; _bizSeats.list[0].changes = [{ at: '2026-12-20T10:00:00Z', kind: 'joined', name: 'X', role: 'engineer' }]; _bizSeats.list[0].seats = 3; render()"); h = html(app); t.includes(h, 'Seats are free in your trial.', 'a trial: what it will cost'); t.includes(h, '<span>Paid seats</span><span>3</span>', 'who doesn’t add up yet: the number alone'); t.includes(h, 'biz-seat-changes-0', 'the latest changes');
    app.run("setView('cloudBusiness')"); await tick(4); h = html(app); t.eq(app.fn('officeAt')(), 'settings', 'the Business page is in Settings'); t.includes(h, 'set-nav', '…beside the groups'); t.includes(h, 'Your Business</h2>', '…the same cards'); t.excludes(h, 'biz-card-0', '…not the phone’s'); t.excludes(h, 'Subscription</h2>', '…and only the business’s');
    const off = await page({ list: OFF }); tap(off, 'office-go', 'settings'); t.excludes(html(off), 'biz-rename', 'the Office: no Rename'); t.excludes(html(off), 'Paid seats', '…nor seats'); t.includes(html(off), 'biz-leave', '…but can leave'); t.excludes(html(off), 'Your main business', 'only one business: not said');
    const solo = await page({ list: SOLO, stay: true }); solo.run('render()'); tap(solo, 'office-go', 'settings'); t.includes(html(solo), 'data-arg="cloudBusiness"', 'on your own: the way to its page, where people are invited');

    const ph = await page({ list: both, w: 390, h: 844, stay: true }); ph.run("setView('cloudBusiness')"); await tick(4); h = html(ph); t.includes(h, 'id="biz-people-open-0"', 'a phone: the card, with See People'); t.excludes(h, 'id="biz-people-head-0"', '…not the people twice'); t.eq((h.match(/id="biz-default-0">([^<]*)/) || [])[1], 'Your main business. New job asks which business each job is for.', 'what a main business means now (V197)'); t.excludes(h, 'new jobs go here', '…the old words are gone');
    const eng = await page({ list: ENG, w: 390, h: 844, stay: true }); await eng.run(`_bizClient().then(c => businessTeamRead(c, ${J(O.id)}))`); eng.run("setView('cloudBusiness')"); await tick(4); t.includes(html(eng), 'id="biz-people-head-0"', 'an Engineer: names and roles, as ever'); t.excludes(html(eng), 'people-open', '…and no more'); t.eq((html(eng).match(/id="biz-default-0">([^<]*)/) || [])[1], 'Your main business.', '…one business: nothing to ask');
    app.run("state.view = 'people'; drew = 0; wasRender = render; render = () => { drew++; wasRender(); }; _bizRepaint(); render = wasRender"); t.eq(app.run('drew'), 1, 'somebody joined, left or changed role: People is drawn again');
    // approvals
    const wait = (a) => a.run(`_bizWait = { u: _bizUid(), list: [{ id: 'd0d0d0d0-0000-4000-8000-000000000077', org: ${J(BIG)}, to: ${J(TWO)}, who: 'Al', site: 'HQ', items: 2, at: '2026-12-20T10:00:00Z', fromName: '', toName: 'T' }] }`);
    wait(app); app.run("state.view = 'people'; render()"); t.includes(html(app), 'id="biz-wait-0"', 'what waits is on People'); wait(ph); ph.run("state.view = 'sessions'; state.jobsTab = 'phone'; render()"); t.ok(new RegExp(`id="wait-banner-open"[^>]*data-action="people-open" data-arg="${BIG}"`).test(html(ph)), 'the Jobs list’s See: that business’s People');
    ph.run("setView('cloudBusiness')"); await tick(2); t.excludes(html(ph), 'id="biz-wait-0"', '…not on the Business card as well');
  });

  await t.group('144g — release V198: What’s new, About, cache; one script, one SQL file; capitals', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V198V198', 'APP_VERSION, and What’s new rolled (a feature release)');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v198-1';", 'cache key pat-v198-1 (the index.html of V198 went up after its sw.js)'); t.includes(read('sw.js'), "'./people.js'", 'kept for no signal'); t.includes(read('index.html'), '<script src="today.js"></script>\n  <script src="people.js"></script>', 'loaded after what it uses');
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>A People page.</strong>', '…this one'); t.includes(copy, 'in the Cloud tab on a phone.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V198', 'V197', 'V196']), 'About: three versions'); t.includes(help, 'A People page for whoever runs a business', 'About: V198’s line'); t.includes(help, 'low down with the last items you logged above them', '…and V196’s, the oldest');
    const sql = read('supabase/v198-people.sql'), a = sql.indexOf('-- ================================================================ V198\n'), z = '-- ================================================================ end V198\n', block = sql.slice(a, sql.indexOf(z) + z.length).trimEnd();
    t.ok(a > 0 && block.length > 6000 && read('supabase/schema.sql').trimEnd().endsWith(block), 'a new project gets the SQL byte for byte, as schema.sql’s last section'); t.includes(sql, 'Run supabase/v193-today.sql first', 'it says what it needs'); t.includes(read('supabase/isolation-test.sql'), "array['52a|", 'and the two-account test covers it');
    t.excludes(block.replace(/^\s*--.*$/gm, ''), 'email', 'no email leaves by it');
    const app = await page(), h = html(app); for (const w of ['Planned Jobs', 'Clients &amp; Sites', 'Rules &amp; Setup', 'My Testing']) t.includes(h, `<span>${w}</span>`, 'the menu: ' + w);
    const title = (k) => { tap(app, 'office-go', k); return (html(app).match(/id="screen-title"[^>]*>([^<]*)/) || [])[1]; }; t.deepEq([title('planned'), title('clients'), title('rules')], ['Planned Jobs', 'Clients &amp; Sites', 'Rules &amp; Setup'], '…and each page’s title says the same');
    const css = read('styles.css'); t.excludes(css.slice(css.indexOf('@@ V198')).replace(/\/\*[\s\S]*?\*\//g, ''), 'entry', 'nothing of it reaches the testing screen');
  });
};
