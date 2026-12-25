// tourbiz.js — V210: the tutorials for running a business, and for testing for one (R114 4A 5A 6A).
// (c) 2026 Peter Birchley. All rights reserved.
//
// Seven more for tour.js's engine: Today, Planned Jobs, Retests, Certificates, People & History, Rules
// & shared lists, and (for whoever tests for a business) Jobs for you & its testers. Each is drawn by
// the page's own render function, as every tutorial is, from a MADE-UP BUSINESS that lives in _tut.biz.
// Optional (MAP rule 6): without this file the first nine are there and nothing else changes.
//
// ⚠ HOW A BUSINESS PAGE IS KEPT APART FROM THE REAL ONE. Those pages don't read `state` alone. So for the
// length of one draw (tour.js _tutDraw, one synchronous run) three more things are swapped, and put back in
// its `finally`:
//   1. each page's own memory (TUT_BIZ_VARS: _today, _people, _ret…) for the practice's. What a page
//      changes in it while it is drawn stays the practice's; the real one is the same object as before.
//   2. the functions in tutBizStubs: who is signed in, the lists kept on this device, and every way out
//      (render, setView, the cloud). ⚠ The cloud's stand-in never answers: a promise that did would carry
//      on after the draw, with the real state back in place.
//   3. localStorage.getItem, which answers null: nothing kept on this device can show.
// A page's own sheet (Plan a job, a certificate…) is built by its real function too, caught before it
// reaches the page (_tutBizCatch) and put inside the practice as markup.

const TUT_ORG = '0a7e0000-0000-4000-8000-000000000001';
const TUT_BIZ_NAME = 'Practice PAT Services';
const TUT_ME = '0a7e0000-0000-4000-8000-000000000011';
const TUT_SAM = '0a7e0000-0000-4000-8000-000000000012';
const TUT_JAMIE = '0a7e0000-0000-4000-8000-000000000013';
const TUT_CATH = '0a7e0000-0000-4000-8000-000000000014';
const TUT_OLIVE = '0a7e0000-0000-4000-8000-000000000015';
function _tutBizId(n) { return '0a7e0000-0000-4000-8000-0000000001' + String(n).padStart(2, '0'); }   // 1–9 plans, 10s clients and sites, 20s the setup, 30s testers, 40s certificates

// ---- who is asking (5A) ----------------------------------------------------------------------------
// Worked out while the state is still this device's (tour.js openTutorial, tutorialMay). `role`: the part
// they play in the practice, as in the business they run. `team`: it has other people in it.
function tutBizWho() {
  const out = { run: false, team: false, role: 'owner', tests: false };
  try {
    if (typeof syncActive !== 'function' || !syncActive() || typeof businessList !== 'function') return out;
    const run = officeOrgs(), teams = cloudScopeChoices(), id = officeOrg();
    const b = run.find(x => x.id === id && teams.some(c => c.id === x.id)) || run.find(x => teams.some(c => c.id === x.id)) || run[0];
    out.run = run.length > 0;
    out.team = !!b && teams.some(c => c.id === b.id);
    if (b) out.role = b.role;
    out.tests = businessList().some(x => x.role !== 'office' && (Number(x.n) >= 2 || x.oj === true));
  } catch (e) { /* nobody: none of these is offered */ }
  return out;
}
function tutBizMay(d) {
  const w = tutBizWho();
  if (d.id === 'foryou') return w.tests;
  if (!w.run) return false;
  return d.team ? w.team : true;
}

// ---- the made-up business -----------------------------------------------------------------------------
const TUT_BIZ_VARS = {
  _today: [() => _today, (v) => { _today = v; }],
  _assign: [() => _assign, (v) => { _assign = v; }],
  _assignSheet: [() => _assignSheet, (v) => { _assignSheet = v; }],
  _ret: [() => _ret, (v) => { _ret = v; }],
  _retModeMemo: [() => _retModeMemo, (v) => { _retModeMemo = v; }],
  _retSheet: [() => _retSheet, (v) => { _retSheet = v; }],
  _certs: [() => _certs, (v) => { _certs = v; }],
  _certSheet: [() => _certSheet, (v) => { _certSheet = v; }],
  _combine: [() => _combine, (v) => { _combine = v; }],
  _people: [() => _people, (v) => { _people = v; }],
  _history: [() => _history, (v) => { _history = v; }],
  _bizTeam: [() => _bizTeam, (v) => { _bizTeam = v; }],
  _office: [() => _office, (v) => { _office = v; }],
  _dock: [() => _dock, (v) => { _dock = v; }],
  _testersSetup: [() => _testersSetup, (v) => { _testersSetup = v; }]
};
// The part of that memory a step may change, so Back can put it back (tour.js _tutMark). The rest is
// only ever made for one draw.
const TUT_BIZ_ONE_DRAW = ['_assignSheet', '_retModeMemo', '_retSheet', '_certSheet', '_combine', '_dock'];

function _tutBizJob(n, u, who, site, months, days, items, fails, bits) {
  const date = _tutAgo(months, days);
  return Object.assign({ id: 'tutorial-biz-' + n, user: u, org: TUT_ORG, site, name: '', clientId: '', date, engineer: who, items, fails, photos: 0 },
    _syncCertBits(Object.assign({ locked: true, lk: date + 'T15:00:00.000Z' }, bits || {})));
}
function _tutBizMade(no, months, days) { const d = _tutAgo(months, days); return { certNo: no, rep: d + 'T16:00:00.000Z' }; }

// The whole of it, from the date it is opened on. `who`: tutBizWho(). `part`: 'engineer' for the one
// about testing for a business, whoever opens it.
function tutBizMake(who, part) {
  const eng = part === 'engineer', team = eng || who.team, role = eng ? 'engineer' : who.role, me = 'Alex Smith';
  const now = Date.now(), today = _tutAgo(0, 0), day0 = new Date(); day0.setHours(0, 0, 0, 0);
  const back = (min) => Math.max(day0.getTime() + 1000, now - min * 60000);   // never yesterday, however early it is opened
  const yr = (m) => _tutAgo(m, 0).slice(0, 4);
  const people = [{ u: TUT_ME, n: me, r: role }];
  if (team) {
    if (role !== 'owner') people.push({ u: TUT_OLIVE, n: 'Olive Grant', r: 'owner' });
    people.push({ u: TUT_SAM, n: 'Sam Patel', r: 'engineer' }, { u: TUT_JAMIE, n: 'Jamie Cole', r: 'engineer' });
    if (role !== 'office') people.push({ u: TUT_CATH, n: 'Cath Webb', r: 'office' });
  }
  const tests = people.filter(p => p.r !== 'office');
  const S = team ? TUT_SAM : TUT_ME, J = team ? TUT_JAMIE : TUT_ME, sn = team ? 'Sam Patel' : me, jn = team ? 'Jamie Cole' : me;
  const head = 'Practice Ltd — Head Office', dental = 'Riverside Dental — Main Surgery';

  const jobs = [
    _tutBizJob(1, S, sn, 'Practice Ltd — Warehouse', 0, 0, 64, 2, { locked: false, lk: null }),
    _tutBizJob(2, J, jn, 'Oak Tree Nursery — Main Building', 0, team ? 0 : 1, 38, 0),
    _tutBizJob(3, S, sn, dental, 0, 6, 51, 1, team ? {} : _tutBizMade('PAT-' + yr(0) + '-0061', 0, 6)),
    _tutBizJob(4, J, jn, dental, 0, 6, 33, 0),
    _tutBizJob(5, S, sn, 'Hilltop Café — Kitchen', 0, 12, 14, 1, _tutBizMade('PAT-' + yr(0) + '-0060', 0, 12)),
    _tutBizJob(6, J, jn, 'Riverside Dental — Branch Surgery', 1, 4, 18, 1, Object.assign(_tutBizMade('PAT-' + yr(1) + '-0058', 1, 4), { cor: _tutAgo(1, 2) + 'T09:00:00.000Z' })),
    _tutBizJob(7, S, sn, 'Mill Lane School — Science Block', 2, 3, 120, 4, _tutBizMade('PAT-' + yr(2) + '-0055', 2, 3))
  ];
  if (!team) jobs.splice(3, 1);

  const plan = (n, u, c, s, days, more) => Object.assign({ id: _tutBizId(n), o: TUT_ORG, j: 'tutorial-plan-' + n, u, c, s, d: _tutAgo(0, -days), p: '', f: '', n: '', b: role === 'engineer' ? 'Cath Webb' : me, v: 1, st: '' }, more || {});
  const plans = !team ? [] : [
    plan(1, '', 'Hilltop Café', 'Bakery', 3),
    plan(2, eng ? TUT_ME : S, 'Mill Lane School', 'Sports Hall', 1, { f: '2001', n: eng ? 'Ask for the caretaker. Park round the back.' : '' }),
    plan(3, J, 'Oak Tree Nursery', 'Annexe', 2, { n: 'Ask for Priya at the front desk' }),
    plan(4, S, 'Practice Ltd', 'Warehouse', 0, { j: 'tutorial-biz-1', st: new Date(back(150)).toISOString() })
  ];

  // Retests: one overdue, one this month, one next month, one that isn't a Repeat site.
  const month = today.slice(0, 7);
  const site = (n, name, c, cid, due, who1, items, fails, more) => {
    const d = retestsMonthAdd(month, due - 12);
    return Object.assign({ id: _tutBizId(n), n: name, c, cid: _tutBizId(cid), on: d + '-11', who: who1, items, fails, due: retestsMonthAdd(month, due), m: 12, r: true, e: 12, src: 'site' }, more || {});
  };
  const rows = [
    site(14, 'Main Office', 'Birch & Co', 10, -1, jn, 47, 2, { ccn: 'Helen Birch', ccp: '01632 960 014', cce: 'helen@example.com' }),
    site(15, 'Head Office', 'Practice Ltd', 11, 0, sn, 82, 3, { cn: 'Priya Shah', cp: '01632 960 027', ce: 'priya@example.com' }),
    site(16, 'Church Hall', 'Mill Lane School', 12, 1, sn, 25, 0),
    site(17, 'Pop-up Shop', 'Hilltop Café', 13, -2, jn, 9, 0, { r: false, src: 'business' })
  ];
  rows.forEach((r) => { if (!r.r) { delete r.r; delete r.e; } });

  const place = (n, k, name, more) => Object.assign({ o: TUT_ORG, id: _tutBizId(n), k, n: name }, more || {});
  const places = [
    place(10, 'c', 'Birch & Co', { cn: 'Helen Birch', cp: '01632 960 014' }), place(11, 'c', 'Practice Ltd'), place(12, 'c', 'Mill Lane School'), place(13, 'c', 'Hilltop Café'),
    place(14, 's', 'Main Office', { c: _tutBizId(10), r: true, e: 12 }), place(18, 's', 'Warehouse', { c: _tutBizId(11) }),
    place(15, 's', 'Head Office', { c: _tutBizId(11), r: true, e: 12, t: 'Sign in at reception. Server room key is with Priya.', b: 'Cath Webb', a: _tutAgo(1, 0) + 'T09:00:00.000Z' }),
    place(16, 's', 'Church Hall', { c: _tutBizId(12), r: true, e: 12 }), place(17, 's', 'Pop-up Shop', { c: _tutBizId(13) })
  ].map(_placesRow).filter(Boolean);

  const kitRow = (n, k, name, d, more) => _kitRow(Object.assign({ o: TUT_ORG, id: _tutBizId(n), k, n: name, d, r: 1, b: 'Cath Webb', a: _tutAgo(0, 20) + 'T09:00:00.000Z' }, more || {}));
  const kit = !team ? [] : [
    kitRow(20, 'p', 'Offices', { items: ['Monitor', 'PC', 'Kettle', 'Lead', 'Extension', 'Printer', 'Laptop Charger', 'Desk Fan', 'Microwave'] }, { u: true }),
    kitRow(21, 'p', 'Schools', { items: ['Interactive Board', 'Laptop Charger', 'Projector', 'Lead', 'Extension', 'Kiln', 'Glue Gun', 'Speaker', 'Fan Heater'] }),
    kitRow(22, 'f', '', { reasons: ['Damaged cable', 'Cracked plug', 'Wrong fuse', 'Failed earth continuity'], tags: { 'Failed earth continuity': 'earth' } }),
    kitRow(23, 'm', 'Desk', { items: ['Monitor', 'PC', 'Lead', 'Lead'] })
  ].filter(Boolean);

  const testers = !team ? [] : [
    { n: 30, mk: 'Seaward', md: 'Apollo 600', sn: '45A-0192', h: S, hn: sn, du: 210 },
    { n: 31, mk: 'Kewtech', md: 'EasyPAT', sn: 'KT-7731', h: J, hn: jn, du: 19 },
    { n: 32, mk: 'Megger', md: 'PAT420', sn: 'MG-2208', h: '', hn: '', du: 160 }
  ].map(x => _testerRow({ o: TUT_ORG, id: _tutBizId(x.n), mk: x.mk, md: x.md, sn: x.sn, cd: _tutAgo(0, 365 - x.du), cc: 'CAL-' + (4100 + x.n), du: _tutAgo(0, -x.du), h: x.h, hn: x.hn, ha: x.h ? _tutAgo(1, 0) + 'T08:00:00.000Z' : '', s: '', r: 1, b: 'Cath Webb', a: _tutAgo(1, 0) + 'T08:00:00.000Z' })).filter(Boolean);

  // What each has done, for People: made to agree with nobody's real figures and with each other.
  const last = (min, s, lk) => ({ ms: back(min), at: back(min), s, lk: !!lk });
  const fig = (u, n, r, t, j, i, f, pj, pi, pf, l) => ({ u, n, r, gone: false, gd: '', t, j, i, f, pj, pi, pf, last: l || null });
  const by = {};
  [fig(TUT_ME, me, role, 12, 1, 22, 0, 2, 61, 1, role === 'office' ? null : { ms: now - 6 * 86400000, at: now - 6 * 86400000, s: 'Birch & Co — Main Office', lk: true }),
    fig(TUT_SAM, sn, 'engineer', 86, 3, 129, 4, 9, 512, 14, last(4, 'Practice Ltd — Warehouse')),
    fig(TUT_JAMIE, jn, 'engineer', 71, 2, 71, 0, 8, 430, 9, last(95, 'Oak Tree Nursery — Main Building', true))]
    .forEach((p) => { if (people.some(q => q.u === p.u)) by[p.u] = p; });
  if (role === 'office') Object.assign(by[TUT_ME], { t: 0, j: 0, i: 0, f: 0, pj: 0, pi: 0, pf: 0 });
  const pjobs = {};
  tests.forEach((p) => { pjobs[p.u] = { rows: jobs.filter(j => j.user === p.u).map(j => Object.assign({}, j)), at: now, busy: false, error: '' }; });

  // The last few days in History, newest first.
  const at = (days, hh) => _tutAgo(0, days) + 'T' + hh + ':00.000Z';
  const line = (n, when, b, w, r, g, k, t, d) => ({ n, at: when, b, w, r, g, k, t, d, u: S, j: 'tutorial-biz-3', live: false });
  const hist = [
    line(90, at(1, '15:20'), S, sn, 'engineer', 'job', 'relocked', dental, { n: 1, c: [{ f: 'result', a: '1108', x: 'pass', y: 'fail' }] }),
    line(89, at(1, '15:12'), S, sn, 'engineer', 'job', 'reopened', dental, {}),
    line(87, at(2, '11:40'), role === 'owner' ? TUT_ME : TUT_OLIVE, role === 'owner' ? me : 'Olive Grant', 'owner', 'setup', 'rules', '', { ch: [{ f: 'place', x: 'false', y: 'true' }] }),
    line(86, at(3, '09:15'), TUT_CATH, 'Cath Webb', 'office', 'place', 'place', '', { w: 'Head Office', c: 'Practice Ltd', s: 'site', ch: [{ f: 'name', x: 'Head Ofice', y: 'Head Office' }] }),
    line(85, at(12, '16:00'), TUT_CATH, 'Cath Webb', 'office', 'cert', 'cert', 'Hilltop Café — Kitchen', { no: 'PAT-' + yr(0) + '-0060' })
  ];

  const seen = { uid: TUT_ME, org: TUT_ORG };
  return {
    org: TUT_ORG, me: TUT_ME, team, role, engineer: eng, sheet: '', sheetArg: null, plans, places, kit, testers, held: [], seen: {},
    rules: _rulesRow({ o: TUT_ORG, r: 1, d: { readings: false, need: ['earth', 'insulation'], photo: false, reason: false, place: true, simple: false }, b: role === 'owner' ? me : 'Olive Grant', a: _tutAgo(0, 2) + 'T11:40:00.000Z' }),
    words: ['Coffee Machine', 'Desk Fan', 'Extension Lead', 'Fridge', 'Kettle', 'Laptop Charger', 'Microwave', 'Monitor', 'Printer', 'Toaster'].map(w => [w.toLowerCase(), w]),
    list: [{ id: TUT_ORG, name: TUT_BIZ_NAME, role, def: true, n: people.length, oj: false, p: 'active' }],
    people, jobs,
    vars: {
      _today: Object.assign({ by: { [TUT_ORG]: { board: { day: today, people: tests.map(p => ({ u: p.u, n: p.n })), jobs: [
        { u: S, id: 'tutorial-biz-1', w: sn, s: 'Practice Ltd — Warehouse', g: '', n: 64, f: 2, ti: 64, tf: 2, at: back(4), lk: false, la: 0 }]
        .concat(team ? [{ u: J, id: 'tutorial-biz-2b', w: jn, s: 'Oak Tree Nursery — Main Building', g: '', n: 38, f: 0, ti: 38, tf: 0, at: back(95), lk: true, la: back(95) }] : []) },
        stamp: 's', at: now, skew: 0, counts: { cert: team ? 3 : 1, redo: 1, open: team ? 0 : 1, mi: 167, mf: 4 }, slowAt: now, busy: false, error: '', ready: true } } }, seen),
      _assign: Object.assign({ by: { [TUT_ORG]: { ok: true, loading: false, error: '', stamp: 's', rows: plans, people: tests.map(p => ({ u: p.u, n: p.n, r: p.r })), at: now } } }, seen),
      _ret: { uid: TUT_ME, by: { [TUT_ORG]: { at: now, day: today, stamp: 's', busy: false, failed: false, error: '', data: { month, list: 'shared', rows, marks: {}, off: [] } } }, q: [], told: [], site: null, edit: null },
      _certs: { uid: TUT_ME, q: '', shown: 100, comb: { [TUT_ORG]: { ok: true, loading: false, error: '', stamp: 's', more: false, rows: [] } } },
      _people: { uid: TUT_ME, org: TUT_ORG, sel: '', top: 0, by: { [TUT_ORG]: { data: { month, by }, stamp: 's', at: now, skew: 0, busy: false, error: '', jobs: pjobs } } },
      _history: { uid: TUT_ME, org: TUT_ORG, who: '', g: '', x: { key: [TUT_ORG, '', ''].join('|'), rows: _historyClean(hist), more: false, people: people.map(p => ({ u: p.u, w: p.n })), at: now, busy: false, error: '', open: {} } },
      _bizTeam: { u: TUT_ME, invites: [], people: people.map(p => ({ org: TUT_ORG, user: p.u, name: p.n, role: p.r, email: p.n.split(' ')[0].toLowerCase() + '@example.com', you: p.u === TUT_ME })) },
      _office: { uid: TUT_ME, org: TUT_ORG, started: true, sort: 'date', dir: -1, rows: 200, lookTop: 0, level: '', choosing: false },
      _testersSetup: { org: TUT_ORG, uid: TUT_ME, people: tests.map(p => ({ u: p.u, n: p.n })), found: [] }
    }
  };
}

// The practice's `state`: a new device's, on the page this one starts at.
function tutBizState(def, biz) {
  let st;
  try { st = JSON.parse(TUT_FRESH); } catch (e) { st = {}; }
  Object.assign(st, { sessions: [], activeId: null, cursor: 0, welcomeSeen: true, onboardedV33Seen: true, tourOpen: false, pendingPhotos: [], instruments: [], activeInstrumentId: '',
    engineer: 'Alex Smith', settingsCategory: null, settingsSearchQuery: '', sessionsSearchQuery: '', cloudLook: null });
  st.itemPresets = [{ id: 'tutorial-default', name: 'Default', items: DEFAULT_ITEM_TYPES.slice() }];
  st.activePresetId = 'tutorial-default';
  st.itemTypes = DEFAULT_ITEM_TYPES.slice();
  st.reportSettings = Object.assign({}, st.reportSettings, { enabled: true });
  st.newForm = Object.assign({}, st.newForm, { show: false, clientId: '', site: '', name: '', prefix: '', startNo: '1' });
  st.lastBackupAt = new Date().toISOString();
  st.cloud = { status: 'signed-in', busy: false, email: TUT_ACCOUNT, plan: null, trialEndsAt: null, checkedAt: null, message: '' };
  st.sync = { busy: false, message: '', resolving: null, waiting: null, diffing: null };
  st.retests = { org: TUT_ORG, q: '', eng: '', reg: false, all: false, f: '', site: '', more: {} };
  st.rulesUI = { org: TUT_ORG, from: '', busy: false, part: '' };
  st.kitUI = { org: TUT_ORG, from: '', edit: null, share: null, part: 'qp' };
  st.wordsUI = { org: TUT_ORG, from: '', find: '' };
  st.testersUI = { org: TUT_ORG, from: '', error: '' };
  st.placesUI = { scope: TUT_ORG, dialog: null, share: null, find: '' };
  const at = new Date().toISOString();
  st.cloudJobs = { loading: false, ok: true, error: '', at, uid: TUT_ME, jobs: biz.team ? [] : biz.jobs, capped: false, photos: false, stale: false, q: '', selecting: false, selected: {}, busy: '', scope: biz.team ? TUT_ORG : 'mine', person: '', lockf: '',
    biz: biz.team ? { org: TUT_ORG, uid: TUT_ME, ok: true, loading: false, error: '', at, capped: false, jobs: biz.jobs, people: biz.people.map(p => ({ user: p.u, name: p.n, role: p.r, you: p.u === TUT_ME })) } : null };
  // Where it starts: the list the page is opened from. An engineer's own Jobs list has an older job on it.
  st.view = 'sessions';
  st.jobsTab = biz.engineer ? 'phone' : 'cloud';
  if (biz.engineer) st.sessions = [_tutPhoneJobs()[1]];
  return st;
}
function tutBizBlank(def) {
  const biz = tutBizMake(_tutBizAsked || tutBizWho(), def.part);
  return { biz, st: tutBizState(def, biz) };
}
let _tutBizAsked = null;   // who they were as the first of a run was opened (tour.js openTutorial keeps it for the next)
function tutBizAsk(first) { if (first || !_tutBizAsked) _tutBizAsked = tutBizWho(); }

// ---- one draw --------------------------------------------------------------------------------------------
const _tutNever = () => new Promise(() => {});
function tutBizStubs() {
  const b = _tut.biz, nothing = () => {}, none = () => '', no = () => false;
  return Object.assign({}, TUT_CLOUD_STUBS, {
    render: nothing, setView: nothing, save: nothing, showToast: nothing, focusSheetOpened: nothing, focusSheetClosed: nothing,
    syncActive: () => true, cloudUserId: () => TUT_ME, _syncCurrentUserId: () => TUT_ME, _bizOffline: no,
    _bizClient: _tutNever, cloudClient: _tutNever, _bizCall: _tutNever, _combineCall: _tutNever, businessCertFetch: _tutNever, syncCertMadeBy: _tutNever,
    businessLoad: () => ({ u: TUT_ME, at: Date.now(), list: b.list }), businessList: () => b.list,
    officeOrgs: () => b.list.filter(x => OFFICE_ROLES.indexOf(x.role) !== -1),
    cloudScopeChoices: () => (b.team && b.role !== 'engineer' ? [{ id: TUT_ORG, label: TUT_BIZ_NAME }] : []),
    retestsOrgs: () => b.list.filter(x => x.role !== 'engineer'), certsMay: () => b.role !== 'engineer',
    businessWaiting: () => [], businessDelDecide: () => [], businessWaitingHTML: none, businessMyInvites: () => [], _bizHeardOf: () => ({ ms: Date.now() - 3600000, busy: false, at: Date.now() }),
    businessCertModeOrg: () => ({ kind: 'cloud', org: TUT_ORG, name: TUT_BIZ_NAME }), businessTagHTML: none, businessTeam: () => _bizTeam,
    placesLoad: () => ({ u: TUT_ME, at: Date.now(), rows: b.team ? b.places : [], q: [] }), _placesMine: () => ({ u: TUT_ME, at: Date.now(), rows: b.team ? b.places : [], q: [] }),
    placesOf: (org) => _tutBizPlaces(org), kitLoad: () => ({ u: TUT_ME, stamp: 's', rows: b.kit, pick: {} }), rulesLoad: () => ({ u: TUT_ME, stamp: 's', rows: b.team && b.rules ? [b.rules] : [] }),
    wordsOf: () => ({ org: TUT_ORG, on: b.team, list: b.words.map(w => w[1]), keys: new Set(b.words.map(w => w[0])), fixed: new Map() }),
    wordsBusinesses: () => (b.team ? b.list : []), typosHTML: none,
    testersLoad: () => ({ u: TUT_ME, stamp: 's', rows: b.testers, q: [] }),
    assignMine: () => (b.engineer ? b.plans.filter(p => p.u === TUT_ME && !p.st) : []), assignLoad: () => ({ u: TUT_ME, stamp: 's', rows: b.plans, seen: b.seen }), _assignKeep: () => true,
    tidyPairsFor: () => [], tidyDueLine: none, tidyDueBySite: () => null, tidySectionHTML: none, tidySheetHTML: none, businessDefault: () => b.list[0] || null,
    renderBinLineHTML: none, renderCloudStorageLineHTML: none, renderStatsFooterHTML: none, _todayWatch: nothing, driftNoteHTML: none, driftGroupHTML: none
  });
}
// placesOf keeps what it worked out in the real list's cache, so the practice's is worked out here.
function _tutBizPlaces(org) {
  const b = _tut.biz;
  if (!b.team || org !== TUT_ORG) return { on: false, clients: [], sites: [] };
  const det = (r) => withPlaceDetails({}, { contactName: r.cn, contactPhone: r.cp, contactEmail: r.ce, regular: r.r === true, every: r.e }, r.k === 's');
  const az = (x, y) => x.name.localeCompare(y.name);
  return { on: true, clients: b.places.filter(r => r.k === 'c').map(r => Object.assign({ id: r.id, name: r.n }, det(r))).sort(az),
    sites: b.places.filter(r => r.k === 's').map(r => Object.assign({ id: r.id, name: r.n, clientId: r.c || '', notes: r.t || '', by: r.b || '', at: r.a || '', shared: org }, det(r))).sort(az) };
}

// Each page's memory changed for the practice's; the answer puts the real one back.
function tutBizSwap() {
  const b = _tut.biz, was = {}, holder = _tutStorageHolder(), get = holder ? holder.getItem : null;
  Object.keys(TUT_BIZ_VARS).forEach((k) => { try { was[k] = TUT_BIZ_VARS[k][0](); } catch (e) { return; } });   // a page whose script is missing has none
  // Read just now, or a page would ask the cloud again after the draw.
  const now = Date.now();
  ['_today', '_assign', '_ret', '_people'].forEach((k) => { const x = b.vars[k].by[TUT_ORG]; x.at = now; if (x.slowAt) x.slowAt = now; });
  if (b.vars._history.x) b.vars._history.x.at = now;
  Object.keys(was).forEach((k) => { TUT_BIZ_VARS[k][1](TUT_BIZ_ONE_DRAW.indexOf(k) !== -1 ? null : b.vars[k]); });
  if (holder) holder.getItem = () => null;
  return () => {
    if (holder) holder.getItem = get;
    Object.keys(was).forEach((k) => {
      if (TUT_BIZ_ONE_DRAW.indexOf(k) === -1) { try { b.vars[k] = TUT_BIZ_VARS[k][0](); } catch (e) { /* as it was */ } }
      TUT_BIZ_VARS[k][1](was[k]);
    });
  };
}

const TUT_BIZ_VIEWS = {
  sessions: () => renderSessions(),
  officeMore: () => renderOfficeMore(),
  today: () => renderToday(),
  plannedJobs: () => renderPlannedJobs(),
  retests: () => renderRetests(),
  certificates: () => renderCertificates(),
  people: () => renderPeople(),
  history: () => renderHistory(),
  cloudBusiness: () => renderCloudBusiness(),
  businessRules: () => renderBusinessRules(),
  businessKit: () => renderBusinessKit(),
  businessWords: () => renderBusinessWords(),
  settingsClients: () => renderSettingsClients(),
  businessTesters: () => renderBusinessTesters(),
  entry: () => renderEntry()
};
// The page, its menu round it and the sheet that is open, called with everything swapped (tour.js _tutScreenHTML).
function tutBizScreenHTML() {
  const b = _tut.biz;
  _officeState().level = officeLevel();
  const caught = b.sheet && TUT_BIZ_SHEETS[b.sheet] ? _tutBizCatch(() => TUT_BIZ_SHEETS[b.sheet](b.sheetArg || {})) : null;
  let html = (TUT_BIZ_VIEWS[state.view] || TUT_BIZ_VIEWS.sessions)();
  if (caught && caught.dock) html = html.replace(/(<aside[^>]*id="office-dock-slot"[^>]*>)(<\/aside>)/, (m, open, shut) => open + `<div class="${caught.cls}">${caught.html}</div>` + shut);
  if (_officeOn()) html = officeShellHTML(officeInsideHTML(html));
  if (caught && !caught.dock) html += `<div class="modal-backdrop" style="z-index:300"></div><div class="${caught.cls}" style="z-index:301" id="tut-biz-sheet">${caught.html}</div>`;
  return html;
}

// A sheet is made by its own real function, which looks its parts up by id and puts itself on the page.
// Caught here: its ids are looked for in it first, and it never reaches the page. What was typed or
// ticked in it is written into the markup, where it can be kept.
function _tutBizCatch(open) {
  const real = { get: document.getElementById, add: document.body.appendChild }, had = { get: Object.prototype.hasOwnProperty.call(document, 'getElementById'), add: Object.prototype.hasOwnProperty.call(document.body, 'appendChild') };
  const make = _openSheet;
  let el = null;
  const find = (id) => { let hit = null; try { hit = el && el.querySelector ? el.querySelector('#' + id) : null; } catch (e) { hit = null; } return hit || real.get.call(document, id); };
  try {
    globalThis._openSheet = (label) => { const o = make(label); el = o.sheet; return o; };
    document.getElementById = find;
    document.body.appendChild = (x) => x;
    open();
    if (!el) return null;
    const all = (q) => (typeof el.querySelectorAll === 'function' ? Array.from(el.querySelectorAll(q)) : []);
    all('input').forEach((i) => { if (i.type === 'checkbox') { if (i.checked) i.setAttribute('checked', ''); else i.removeAttribute('checked'); } else i.setAttribute('value', i.value); });
    all('textarea').forEach((x) => { x.textContent = x.value; });
    return { html: el.innerHTML, cls: el.className, dock: !!_dock };
  } catch (e) { console.error('The practice’s sheet couldn’t be drawn (non-fatal).', e); return null; }
  finally {
    globalThis._openSheet = make;
    if (had.get) document.getElementById = real.get; else delete document.getElementById;
    if (had.add) document.body.appendChild = real.add; else delete document.body.appendChild;
  }
}
const TUT_BIZ_SHEETS = {
  plan: (a) => {
    assignEdit('', { c: a.c || '', s: a.s || '', d: a.d || '' });
    (a.who || []).forEach((u) => { const box = document.getElementById('as-who-' + u); if (box) { box.checked = true; _assignPickChanged(u); } const first = document.getElementById('as-first-' + u); if (first && a.first && a.first[u]) first.value = a.first[u]; });
    if (a.n) { const note = document.getElementById('as-note'); if (note) note.value = a.n; }
  },
  mark: (a) => { retestsMarkOpen(a.k); const d = document.getElementById('ret-mark-date'); if (d && a.on) d.value = a.on; },
  cert: (a) => certsTap(a.key),
  combine: (a) => {
    const jobs = _tut.biz.jobs.filter(j => j.site === a.site), key = (j) => j.user + '/' + j.id, first = jobs[0];
    _combineStart({ user: first.user, id: first.id }, TUT_ORG, null);
    Object.assign(_combine, { busy: '', site: splitSiteSnapshot(a.site).site, first: key(first), on: a.on || { [key(first)]: true }, rs: { certEnabled: true, signature: 'x' },
      rows: jobs.map(j => ({ key: key(j), user: j.user, id: j.id, who: j.engineer, date: j.date, items: j.items, fails: j.fails, locked: true, cert: '', comb: '' })) });
    _combinePaint();
  },
  given: (a) => assignLook(a.id)
};

// ---- what the steps do -----------------------------------------------------------------------------------------
function _tutBizGo(view) { _tut.biz.sheet = ''; _tut.st.view = view; if (view !== 'sessions') _tut.st.jobsTab = 'cloud'; }
function _tutBizSheet(k, arg) { _tut.biz.sheet = k; _tut.biz.sheetArg = arg || null; }
function _tutBizAssign() { return _tut.biz.vars._assign.by[TUT_ORG]; }
const _tutIs = (k) => () => { const b = _tut && _tut.biz; return !!b && (k === 'team' ? b.team : k === 'solo' ? !b.team : k === 'phone' ? _tut.level === '' : k === 'menu' ? _tut.level !== '' : k === 'owner' ? b.role === 'owner' : false); };
const _tutAll = (...f) => () => f.every(x => x());

// The way in. A tester's phone has a row of buttons in the Business tab; a computer its menu; an upright
// tablet and the Office's phone the bar along the bottom, with More.
function _tutBizWay(key, view, line, words) {
  return { key: 'page', at: key, target: line, wide: `#office-go-${key}, #office-more-${key}`, go: true,
    text: () => `${_tut.level === '' ? 'The <strong>Business</strong> tab has a row of buttons at the top.' : (_tutBizUnderMore(key) ? 'This is <strong>More</strong>, where the rest of the pages are.' : 'It’s in the menu.')} Tap <strong>${words}</strong>.`,
    run: () => _tutBizGo(view) };
}
// V210.1: on to the next page the way it is really reached. The step before moves the practice to where its
// button is (`_tutBizPath`), then the button is lit and tapped. The practice used to jump there by itself.
const TUT_BIZ_PAGE = '<strong>Settings → Account &amp; Sync → Business</strong>';
function _tutBizPath(key) {
  _tut.biz.sheet = '';
  if (_tut.level === '') { _tut.st.view = ['rules', 'kit', 'words', 'clients'].indexOf(key) !== -1 ? 'cloudBusiness' : 'sessions'; _tut.st.jobsTab = 'cloud'; }
  else if (_tutBizUnderMore(key)) _tut.st.view = 'officeMore';
}
function _tutBizNext(key, view, phone, wide, text) { return { key, target: phone, wide, go: true, text, run: () => _tutBizGo(view) }; }
function _tutBizUnderMore(key) { return !!_tut && _tut.level !== '' && _tut.level !== 'full' && ['certs', 'people', 'history', 'rules', 'clients'].indexOf(key) !== -1; }

const TUT_STEPS_TODAY = [
  _tutBizWay('today', 'today', '#today-line', 'Today'),
  { key: 'figs', target: '.td-figs',
    text: () => _tut.biz.team ? 'Today is the business at a glance: how many are testing now, jobs finished, and the items and fails so far.' : 'Today is your work at a glance: items and fails today, and so far this month.' },
  { key: 'wait', target: '#td-wait',
    text: '<strong>Waiting for you</strong> is your list of things to do: certificates to make, retests to chase. Tap a line and it takes you straight there. When it’s empty, you’re up to date.' },
  { key: 'who', target: '#td-who', has: _tutIs('team'),
    text: '<strong>Who is where</strong> shows each job worked on today. <strong>Testing now</strong> means PATGo has heard from that phone in the last hour. A phone with no signal catches up later, so “last heard” doesn’t mean they’ve stopped.' },
  { key: 'own', target: '#td-who', has: _tutIs('solo'), when: true,
    text: 'The jobs you’ve worked on today. Tap one to look at it.' },
  { key: 'coming', target: '#td-coming', has: _tutIs('team'),
    text: '<strong>Coming up</strong> is the next few days of planned jobs. Red means one still has nobody on it.' },
  { key: 'booked', target: '#td-booked', has: _tutIs('solo'),
    text: 'Retests your customers have said yes to show here, with their dates.' },
  { key: 'menu', target: '#office-nav', wide: '#office-bar', has: _tutIs('menu'),
    text: () => _tut.level === 'full' ? 'Everything else is in this menu. A number beside a page means something there needs you.' : 'Everything else is along the bottom. A number means something there needs you, and <strong>More</strong> has the rest.' },
  { key: 'again', target: '#today-refresh',
    text: 'It reads itself again every minute while it’s open. Tap this to read it now.' },
  { key: 'done', target: '',
    text: 'That’s Today. A computer opens on it. Nothing in this tutorial was sent or changed.' }
];

const TUT_PLAN_NEW = { c: 'Practice Ltd', s: 'Head Office' };
function _tutBizPlanSave() {
  const x = _tutBizAssign(), day = _tutAgo(0, -5);
  [[TUT_SAM, 5, '3001'], [TUT_JAMIE, 6, '3501']].forEach(([u, n, f]) => {
    x.rows.push({ id: _tutBizId(n), o: TUT_ORG, j: 'tutorial-plan-' + n, u, c: TUT_PLAN_NEW.c, s: TUT_PLAN_NEW.s, d: day, p: '', f, n: 'Sign in at reception', b: 'Alex Smith', v: 1, st: '' });
  });
  _tut.biz.sheet = '';
}
function _tutBizPlan(more) { _tutBizSheet('plan', Object.assign({}, _tut.biz.sheetArg, more)); }
const TUT_STEPS_PLAN = [
  _tutBizWay('planned', 'plannedJobs', '#assign-line', 'Planned Jobs'),
  { key: 'list', target: '#assign-none + .certs-card', wide: `#assign-table tr[data-arg="${_tutBizId(1)}"]`,
    text: 'Jobs you’ve planned but nobody has started. This one is <strong>To assign</strong>: it’s saved, and waiting for you to choose who does it.' },
  { key: 'new', target: '#assign-new', go: true,
    text: 'Let’s plan one. Tap <strong>Plan a job</strong>.', run: () => _tutBizSheet('plan', {}) },
  { key: 'who', target: '#as-who-list', go: true, pause: true,
    text: 'Tick who’s going. Each gets their own job and asset numbers. Tap here and we’ll tick Sam and Jamie.',
    run: () => _tutBizPlan({ who: [TUT_SAM, TUT_JAMIE], first: { [TUT_SAM]: '3001', [TUT_JAMIE]: '3501' } }) },
  { key: 'where', target: '#as-client', go: true, pause: true,
    text: 'The client and the site are the only things it needs. Tap the box and we’ll fill them in.', run: () => _tutBizPlan(TUT_PLAN_NEW) },
  { key: 'date', target: '#as-date', go: true, pause: true,
    text: 'A date is optional. The certificate shows the day testing really starts, not this one. Tap to add one.', run: () => _tutBizPlan({ d: _tutAgo(0, -5) }) },
  { key: 'note', target: '#as-note', go: true, pause: true,
    text: 'A note goes to the engineer and is never printed. Good for gate codes and who to ask for. Tap to add one.', run: () => _tutBizPlan({ n: 'Sign in at reception' }) },
  { key: 'save', target: '#as-save', go: true,
    text: 'Tap to give one to each of them.', run: () => _tutBizPlanSave() },
  { key: 'given', target: '.assign-site', wide: `#assign-table tr[data-arg="${_tutBizId(5)}"]`,
    text: 'Done. Sam and Jamie each see it under <strong>Jobs for you</strong> the next time PATGo opens with a signal. There’s no alert yet, so tell them if it’s for today. Until one is started you can tap it to change it, hand it on or cancel it.' },
  { key: 'started', target: '[data-tut-action="assign-job"]',
    text: 'A <strong>Started</strong> one belongs to the engineer now, so the plan can’t be changed. Tap it to see the job so far.' },
  { key: 'done', target: '',
    text: 'That’s Planned Jobs. Nobody was given anything by this tutorial.' }
];

const TUT_RET_SITE = _tutBizId(15);
function _tutBizRetSite() {
  _tut.st.retests.site = TUT_RET_SITE;
  const who = _tut.biz.team ? 'Sam Patel' : 'Alex Smith';
  _tut.biz.vars._ret.site = { key: TUT_ORG + '|' + TUT_RET_SITE, busy: false, error: '', data: { marks: [], jobs: [1, 2].map((y) => ({ id: 'tutorial-ret-' + y, u: TUT_ME, on: _tutAgo(12 * y, 0).slice(0, 7) + '-11', who, items: 84 - y * 2, fails: 4 - y, lk: true })) } };
}
function _tutBizRetMark() {
  const x = _tut.biz.vars._ret.by[TUT_ORG], on = _tutAgo(0, -9), r = x.data.rows.find(v => v.id === TUT_RET_SITE);
  const m = { k: 'booked', due: r.due, on, by: 'Alex Smith', at: new Date().toISOString() };
  x.data.marks[TUT_RET_SITE] = m;
  if (_tut.biz.vars._ret.site) _tut.biz.vars._ret.site.data.marks = [m];
  _tut.biz.sheet = '';
}
const TUT_STEPS_RETESTS = [
  _tutBizWay('retests', 'retests', '#retests-line', 'Retests'),
  { key: 'counts', target: '.ret-counts',
    text: 'Every site you’ve tested, by when it’s due again. PATGo works that out from the last job there. Tap a number to see just those.' },
  { key: 'open', target: `tr[data-arg="${TUT_RET_SITE}"]`, go: true,
    text: 'Head Office is due this month. Tap it.', run: () => _tutBizRetSite() },
  { key: 'contact', target: '.ret-contact',
    text: 'Who to ring. Tap the number to call, or the email and one opens ready written for you to send. PATGo never emails a customer by itself.' },
  { key: 'mark', target: '[data-tut-action="retests-mark"][data-arg="booked"]', go: true,
    text: 'Say how it went. <strong>Not now</strong> hides it until a date, <strong>Declined</strong> until next time, <strong>Lost</strong> for good. They’ve said yes: tap <strong>Booked</strong>.',
    run: () => _tutBizSheet('mark', { k: 'booked', on: _tutAgo(0, -9) }) },
  { key: 'save', target: '#ret-mark-save', go: true,
    text: 'The date is filled in for you here. Tap <strong>Save</strong>.', run: () => _tutBizRetMark() },
  { key: 'plan', target: '.ret-due-box .ret-plan',
    text: () => _tut.biz.team ? 'It’s booked. <strong>Plan this</strong> opens Plan a job with the client, site and date already in, ready to give to an engineer.' : 'It’s booked. <strong>Start a job here</strong> opens New job with the client and site already in.' },
  { key: 'repeat', target: '.ret-reg-line',
    text: 'A <strong>Repeat site</strong> stays on this list year after year. Tick it on the site, with how often it’s tested. A site without the tick drops to Past customers.' },
  { key: 'jobs', target: '.ret-job',
    text: 'Every visit there is kept, newest first. Tap one to look at it.' },
  { key: 'done', target: '',
    text: 'That’s Retests. Nobody was contacted and nothing was marked by this tutorial.' }
];

const TUT_COMB_SITE = 'Riverside Dental — Main Surgery';
const TUT_CERT_KEY = 'tutorial-biz-5';
function _tutBizCertKey() { return _tutDraw(() => { const c = Array.from(certsModel().byKey.values()).find(x => x.job && x.job.id === TUT_CERT_KEY); return c ? c.key : ''; }); }
const TUT_STEPS_CERTS = [
  _tutBizWay('certs', 'certificates', '#certs-line', 'Certificates'),
  { key: 'list', target: '#certs-area .certs-card', wide: '#certs-table tbody tr',
    text: () => _tut.biz.team ? 'Every certificate the business has made, whoever tested it, newest first.' : 'Every certificate you’ve made, newest first.' },
  { key: 'search', target: '#certs-search', go: true, pause: true,
    text: 'A customer rings about one. Search by number, client, site or date. Tap the box and we’ll look for Hilltop.', run: () => { _tut.biz.vars._certs.q = 'Hilltop'; } },
  { key: 'open', target: '#certs-area .certs-card', wide: '#certs-table tbody tr', go: true,
    text: 'There it is. Tap it.', run: () => _tutBizSheet('cert', { key: _tutBizCertKey() }) },
  { key: 'again', target: '#cert-again',
    text: '<strong>Make it again</strong> gives you the same certificate with the same number, to download or send again.', run: () => { _tut.biz.sheet = ''; _tut.biz.vars._certs.q = ''; } },
  { key: 'redo', target: '#certs-area .cloud-redo', wide: '#certs-table .office-chip.is-warn',
    text: 'This one was corrected after its certificate went out. Make it again and send the new one, so the customer’s copy is right.' },
  { key: 'combine', target: '', has: _tutIs('team'),
    text: 'Two engineers at one site needn’t mean two certificates. Open any of their locked jobs in <strong>Jobs</strong> and tap <strong>Combined certificate</strong>. We’ll open that now.',
    run: () => _tutBizSheet('combine', { site: TUT_COMB_SITE }) },
  { key: 'tick', target: '#combine-row-1', go: true, pause: true, has: _tutIs('team'),
    text: 'Sam’s job is ticked. Tap Jamie’s to add it. Both have to be locked, and no asset number can be on both.',
    run: () => _tutBizSheet('combine', { site: TUT_COMB_SITE, on: { [TUT_SAM + '/tutorial-biz-3']: true, [TUT_JAMIE + '/tutorial-biz-4']: true } }) },
  { key: 'make', target: '#combine-go', has: _tutIs('team'),
    text: '<strong>Make certificate</strong> gives one certificate with one number: every item in order, and who tested which at the top.', run: () => { _tut.biz.sheet = ''; } },
  { key: 'done', target: '',
    text: 'That’s Certificates. Nothing was made here, and no number was used.' }
];

const TUT_STEPS_PEOPLE = [
  _tutBizWay('people', 'people', '#people-line', 'People'),
  { key: 'list', target: '#people-table',
    text: 'Everyone in the business: who’s testing now, and what each has done this month. It’s in order of name, not a league table.' },
  { key: 'open', target: `#pp-row-${TUT_SAM}`, go: true, box: 'row', text: 'Tap Sam to see more.', run: () => { _tut.biz.vars._people.sel = TUT_SAM; } },
  { key: 'figs', target: '#people-figs', text: 'This month beside last month. Items count on the day they were tested.' },
  { key: 'plan', target: '#people-plan', text: 'Plan a job from here and Sam is already ticked. What’s planned for them is just below, then their latest jobs.' },
  { key: 'role', target: '#people-role', has: _tutIs('owner'),
    text: 'As the Owner you can change what someone may do. An <strong>Engineer</strong> tests, a <strong>Team leader</strong> tests and runs jobs, and the <strong>Office</strong> does the paperwork. An Office seat is free.', run: () => { _tut.biz.vars._people.sel = ''; _tutBizPath('history'); } },
  { key: 'back', target: '', has: () => !_tutIs('owner')(), text: 'The Owner looks after who’s in the business and what each may do.', run: () => { _tut.biz.vars._people.sel = ''; _tutBizPath('history'); } },
  _tutBizNext('history', 'history', '#history-line', '#office-go-history, #office-more-history',
    () => `Next, <strong>History</strong>: who changed what. ${_tut.level === '' ? 'It’s on the Business tab, right at the bottom.' : (_tut.level === 'full' ? 'It’s in the menu too.' : 'It’s under More too.')} Tap <strong>History</strong>.`),
  { key: 'line', target: '#hy-90', text: 'Sam opened a job that was already locked, changed a pass to a fail and locked it again. You can see what it was and what it is now.' },
  { key: 'filter', target: '.hy-picks', text: 'Show just jobs, certificates or settings, or just one person’s changes.' },
  { key: 'keep', target: '.hy-foot', text: 'It’s kept for 7 years and nobody can alter it, not even the Owner. Ordinary testing isn’t listed, only what changes afterwards.' },
  { key: 'done', target: '', text: 'That’s People and History. Nobody’s role was changed by this tutorial.' }
];

function _tutBizRule(d) { const r = _tut.biz.rules; _tut.biz.rules = Object.assign({}, r, { d: Object.assign({}, r.d, d) }); }
const TUT_STEPS_RULES = [
  Object.assign(_tutBizWay('rules', 'businessRules', '#biz-rules-0 button', 'Rules &amp; Setup'), {
    text: () => _tut.level === '' ? `This is ${TUT_BIZ_PAGE}. Tap <strong>Rules</strong>.` : `${_tut.level === 'full' ? 'It’s in the menu.' : 'This is <strong>More</strong>, where the rest of the pages are.'} Tap <strong>Rules &amp; Setup</strong>.` }),
  { key: 'intro', target: '#rules-intro', box: 'section',
    text: 'It’s what every job for the business asks for. PATGo asks once, and the engineer can always carry on. Anything missed is marked.' },
  { key: 'photo', target: '#rules-photo', box: 'row', go: true, pause: true,
    text: 'Want a photo of every fail? Tap the switch.', run: () => _tutBizRule({ photo: true }) },
  { key: 'readings', target: '#rules-readings', box: 'row',
    text: 'Switch this on to ask everyone for test readings, then tick which ones you need.' },
  { key: 'simple', target: '#simple-section .toggle-row', wide: '#office-tab-screens',
    text: () => `<strong>${_tut.level === '' || _tut.level === 'phone' ? 'Simpler PATGo for engineers' : 'Engineer screens'}</strong> hides what your engineers don’t need, so PATGo is simpler to learn. Nothing is deleted, and you can bring anything back.`, run: () => _tutBizPath('kit') },
  _tutBizNext('tokit', 'businessKit', '#biz-kit-0 button', '#office-tab-kit, #office-tab-qp',
    () => `Next, shared setup. ${_tut.level === '' ? `It’s back in ${TUT_BIZ_PAGE}. Tap <strong>Quick Pick, fails &amp; Multi Pick</strong>.` : `Tap <strong>Quick Pick${_tut.level === 'phone' ? ', fail reasons and Multi Pick' : ''}</strong> at the top.`}`),
  { key: 'kit', target: '.kit-card',
    text: 'Shared setup. These Quick Pick buttons show on everyone’s jobs for the business, in place of their own. Fail reasons and Multi Pick can be shared the same way.', run: () => { if (!_tutIs('owner')()) _tutBizPath('words'); } },
  { key: 'share', target: '#kit-share', has: _tutIs('owner'),
    text: 'Quickest way to start: share the ones you already use. A copy goes to the business and yours stay as they are.', run: () => _tutBizPath('words') },
  _tutBizNext('words', 'businessWords', '#biz-words-0 button', '#office-tab-words',
    () => `Next, the shared descriptions. ${_tut.level === '' ? 'They’re on the same Business page in Settings.' : 'They’re along the top too.'} Tap <strong>Descriptions</strong>.`),
  { key: 'wordlist', target: '#words-intro', box: 'section',
    text: 'A new engineer gets the whole business’s list from day one. Anything new they type is added for everyone, with nothing for you to approve.', run: () => _tutBizPath('clients') },
  _tutBizNext('toclients', 'settingsClients', '#biz-places-0 button', '#office-go-clients, #office-more-clients',
    () => `Last, clients and sites. ${_tut.level === '' ? 'Also on the Business page.' : (_tut.level === 'full' ? 'They have their own line in the menu.' : 'They’re under More.')} Tap <strong>Clients &amp; Sites</strong>.`),
  { key: 'clients', target: '.client-card', wide: '#places-table tbody tr',
    text: 'One list for everyone. They all pick from it, so a site is only ever spelt one way. Contacts, notes and Repeat sites live here too.' },
  { key: 'done', target: '', text: 'That’s Rules and the shared lists. None of your own settings were changed.' }
];

// ---- for whoever tests for a business ----
function _tutBizTake() {
  const b = _tut.biz;
  b.testers = b.testers.map(r => r.id === _tutBizId(32) ? Object.assign({}, r, { h: TUT_ME, hn: 'Alex Smith', ha: new Date().toISOString() }) : r);
}
function _tutBizStart() {
  const p = _tut.biz.plans.find(x => x.u === TUT_ME);
  _tut.biz.sheet = '';
  _tut.biz.plans = _tut.biz.plans.filter(x => x !== p);
  const s = Object.assign(_tutJob('tutorial-given', composeSiteSnapshot(p.c, p.s), todayISO(), []), { startNumber: 2001 });
  _tut.st.sessions = [s].concat(_tut.st.sessions);
  _tut.st.activeId = s.id; _tut.st.cursor = 0; _tut.st.view = 'entry';
  _tutDraw(() => loadFormForCursor());
}
const TUT_STEPS_FORYOU = [
  { key: 'card', target: '.assign-card', go: true,
    text: 'When the office plans a job for you, it’s here under <strong>Jobs for you</strong>. It arrives when PATGo opens with a signal. Tap it.', run: () => _tutBizSheet('given', { id: _tutBizId(2) }) },
  { key: 'facts', target: '.certs-facts', text: 'Where it is and when. Looking doesn’t start it.' },
  { key: 'note', target: '#assign-note-text', box: 'note', text: 'A note from the office. It’s only for you and never goes on the certificate.' },
  { key: 'first', target: '#assign-first', text: 'Your first asset number, if the office gave you one. Change it if your stickers start somewhere else.' },
  { key: 'ring', target: '#assign-ring', text: 'Can’t do it? Ring them. They can change it, cancel it or give it to someone else.' },
  { key: 'start', target: '#assign-start', go: true, text: 'Tap <strong>Start job</strong>. You don’t need a signal for this.', run: () => _tutBizStart() },
  { key: 'entry', target: '#pass-btn', text: 'Now it’s an ordinary job, with the client, site and number already in. Once you log the first item it’s yours to finish.', run: () => _tutBizGo('businessTesters') },
  { key: 'testers', target: `#tester-${_tutBizId(32)}`,
    text: 'The business’s own testers, in Settings → <strong>Engineer &amp; Tester</strong> → See its testers. This one is on the shelf: nobody has it.' },
  { key: 'take', target: `#tester-${_tutBizId(32)} [data-tut-action="tester-take"]`, go: true, pause: true,
    text: 'Picked it up? Tap <strong>I have this one</strong>.', run: () => _tutBizTake() },
  { key: 'have', target: `#tester-${_tutBizId(32)}`,
    text: 'It’s yours until you put it down or somebody else takes it. New jobs for the business name it on the certificate, serial number and calibration included.' },
  { key: 'due', target: `#tester-${_tutBizId(31)}`,
    text: 'Whoever has a tester is told 30 days before its calibration is due, and so is the office.' },
  { key: 'done', target: '', text: 'That’s Jobs for you and the testers. Nothing in this tutorial was started, sent or taken.' }
];

// Where it opens (tour.js openTutorial). `part`: opened from another page it teaches, at that page's step.
// From its own page the way in is left out, and it is already there.
function tutBizArrive(d, part) {
  const steps = d.steps, way = steps.find((s) => s.key === 'page');
  _tut.level = _tutDraw(() => officeLevel(), true);
  if (part) {
    _tut.startAt = part;
    for (const s of steps.filter((x) => !x.has || x.has())) { if (s.key === part) break; if (typeof s.run === 'function') s.run(); }
    _tut.biz.sheet = '';
  } else if (way && (_tut.fromPage || !steps.some((s) => s.key === 'page' && (!s.has || s.has())))) way.run();
  else if (way) _tutBizPath(way.at);
}

// "Show me how" on these pages (R114 6A): one line their headings share (office.js officeHeadHTML,
// render-settings.js renderSettingsSubHeader, and the phone's own heading on each).
function tutBizHowToHTML() {
  const d = tutorialForPage(state.view);
  return d && d.biz ? tutShowMeHowHTML(state.view) : '';
}

// ---- on the list ------------------------------------------------------------------------------------------------
// `also`: another page it teaches, and the step Show me how starts at there.
const TUTORIALS_BIZ = [
  { id: 'today', title: 'Today', group: 'biz', biz: true, icon: 'calendar-check', page: 'today', steps: TUT_STEPS_TODAY, blurb: 'What’s going on and what needs you' },
  { id: 'plan', title: 'Planned Jobs', group: 'biz', biz: true, team: true, icon: 'clipboard-list', page: 'plannedJobs', steps: TUT_STEPS_PLAN, blurb: 'Plan a job and give it out' },
  { id: 'retests', title: 'Retests', group: 'biz', biz: true, icon: 'bell', page: 'retests', steps: TUT_STEPS_RETESTS, blurb: 'Who’s due, who to ring, what they said' },
  { id: 'certs', title: 'Certificates', group: 'biz', biz: true, icon: 'file-text', page: 'certificates', steps: TUT_STEPS_CERTS, blurb: 'Find one, make it again, combine jobs' },
  { id: 'people', title: 'People & History', group: 'biz', biz: true, team: true, icon: 'user', page: 'people', also: { history: 'line' }, steps: TUT_STEPS_PEOPLE, blurb: 'Who’s doing what, and who changed what' },
  { id: 'rules', title: 'Rules & shared lists', group: 'biz', biz: true, team: true, icon: 'shield-check', page: 'businessRules', also: { businessKit: 'kit', businessWords: 'wordlist' }, steps: TUT_STEPS_RULES, blurb: 'So everyone works the same way' },
  { id: 'foryou', title: 'Jobs for you & testers', group: 'forbiz', biz: true, part: 'engineer', icon: 'briefcase', also: { businessTesters: 'testers' }, steps: TUT_STEPS_FORYOU, blurb: 'Start a job you’ve been given, take a tester' }
];
if (typeof TUTORIALS !== 'undefined') TUTORIALS_BIZ.forEach((d) => TUTORIALS.push(d));
