/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   149 — V202: History, who changed what (history.js, supabase/v202-history.sql; R108).
     149a  who gets the page, and from where; never an Engineer or a business of one; without its script.
     149b  what it reads: a page at a time, held a minute, on its own page only; filters; no signal; no SQL; nonsense dropped.
     149c  the words for every kind of line the cloud writes; safe text; a kind it doesn't know.
     149d  a job from a line; the days; long lists folded.
     149e  one job's own: from the open job and from Overview; a sole trader too; never an Engineer.
     149f  the SQL: in step, closed, every trigger lets the work through, nothing private copied.
     149g  release V202.
   ⚠ CANNOT PROVE: how it looks, or what the SQL does. Real Chrome, and a real Postgres 16 (57 checks each
   way, 21 broken copies), did. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const { tap, until, html, O, ED, TOM, BIG, ONE } = require('./103-v164.js').kit;
const { biz, TEAM, SOLO, world, dev, el } = require('./139-v194.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const MIN = 60000, at = (m) => new Date(Date.now() - m * MIN).toISOString().replace('Z', '456+00:00');
const line = (n, k, x) => Object.assign({ n, at: at(1000 - n), b: ED, w: 'Eddie', r: 'engineer', g: 'job', k, u: ED, j: 'JB1', t: 'Acme — <b>Unit 1', live: true, d: {} }, x);
const ROWS = () => [line(900, 'reopened', { d: { no: 'BT-1' } }), line(899, 'cert', { g: 'cert', b: O.id, w: 'Zed', r: 'owner', d: { no: 'BT-1' } }), line(898, 'joined', { g: 'people', u: undefined, j: undefined, live: undefined, t: undefined, d: { u: ED, w: 'Eddie', y: 'engineer' } }),
  { n: 'x', at: at(1), k: 'cert' }, { n: 5, at: 'never', k: 'cert' }, null, line(897, 'changed', { j: 'bad id "', d: { n: 1, c: [{ f: 'date', x: '2026-12-20', y: '2026-12-21' }] } })];
const ANSWER = (b) => b.last ? { rows: [line(800, 'corrected')] } : { rows: ROWS(), more: true, people: [{ u: ED, w: 'Eddie' }, { u: O.id, w: '<i>Zed' }, { u: 'no', w: 'Bad' }] };
async function page(o) {
  const c = o || {}, list = c.list || TEAM, srv = world([], list, Object.assign({ history_list: ANSWER, history_of: () => ({ rows: [line(900, 'reopened')] }) }, c.answers));
  const app = await dev(c.w || 1440, c.h || 900, list, srv);
  if (c.stay) return app;
  app.run("historyOpen('')"); await done(app);
  return app;
}
const done = async (app) => { await until(() => !app.run('!!(_history && _history.x && _history.x.busy)')); await tick(2); };
const asked = (app, fn) => app.srv.asked.filter((x) => x.fn === fn).map((x) => x.b);
const ENG = [biz(BIG, 'engineer', 3, { def: true })], OFF = [biz(BIG, 'office', 3, { def: true })], TL = [biz(BIG, 'team_leader', 3, { def: true })];

module.exports = async function run() {
  await t.group('149a — who gets the History page, and from where', async () => {
    const app = await page(); t.eq(app.state().view, 'history', 'a page of its own'); t.eq(app.fn('officeAt')(), 'history', 'its line in the menu is lit'); t.includes(html(app), 'id="history-list"', 'the lines');
    const go = async (list, w) => { const a = await page({ list, w, h: w < 700 ? 844 : 900, stay: true }); a.run('render()'); return a; };
    for (const [who, list] of [['a Team leader', TL], ['the Office', OFF]]) t.includes(html(await go(list, 1440)), 'id="office-go-history"', who + ' has it');
    const eng = await go(ENG, 1440); eng.run("historyOpen('')"); t.eq(eng.state().view, 'sessions', 'an Engineer: a tap does nothing'); eng.run("state.view = 'history'; render()"); t.excludes(html(eng), 'id="history-page"', '…nor a stray view'); t.eq(asked(eng, 'history_list').length, 0, '…and nothing is asked');
    const solo = await go(SOLO, 1440); t.excludes(html(solo), 'office-go-history', 'a business of one: no page');
    const ph = await go(TEAM, 390); t.includes(ph.fn('historyLineHTML')(), 'data-action="history-open"', 'an Owner’s phone: a line'); t.eq((await go(ENG, 390)).fn('historyLineHTML')(), '', '…an Engineer’s: none');
    tap(ph, 'history-open'); await done(ph); t.eq(ph.state().view, 'history', '…opens it'); t.includes(html(ph), 'id="history-back"', '…with a Back'); ph.run("state.jobsTab = 'phone'"); tap(ph, 'history-back'); t.deepEq([ph.state().view, ph.state().jobsTab], ['sessions', 'cloud'], '…to the Business tab');
    const off = await go(OFF, 390); tap(off, 'office-go', 'history'); t.eq(off.state().view, 'history', 'the Office’s phone, from More'); t.excludes(html(off), 'id="history-back"', '…no Back: the bar is there');
    t.includes(read('render-review.js'), "${renderBinLineHTML('tab')}${typeof historyLineHTML === 'function' ? historyLineHTML() : ''}</div>", 'under the last job, beside Recently Deleted');
    const no = await go(TEAM, 1440); no.run("for (const k of Object.keys(globalThis)) if (/^(_?history[A-Z]|renderHistory$)/.test(k)) globalThis[k] = undefined; render()"); t.excludes(html(no), 'office-go-history', 'without history.js: no line');
    t.eq(no.run("(() => { try { for (const v of ['history', 'sessions', 'settings', 'today']) { state.view = v; render(); } for (const k of ['open','back','refresh','more','lines','job-open','overview']) ACTIONS['history-' + k]('x'); return 'quiet'; } catch (e) { return String(e); } })()"), 'quiet', '…every page opens and a stray tap does nothing');
  });

  await t.group('149b — what it reads, and when', async () => {
    const app = await page(); t.deepEq(asked(app, 'history_list'), [{ o: BIG, who: null, g: '', last: null }], 'once: the first page of this business'); t.eq(asked(app, 'history_of').length, 0, 'no job’s own until it is asked for');
    t.deepEq((html(app).match(/<li class="hy-line" id="hy-\d+"/g) || []).map((x) => x.match(/\d+/)[0]), ['900', '899', '898', '897'], 'in the cloud’s order; what isn’t a line is dropped'); t.ok(app.run('_history.x.rows.every(r => r.ms > 0)'), 'a time with microseconds is read');
    tap(app, 'office-go', 'settings'); tap(app, 'office-go', 'history'); await done(app); t.eq(asked(app, 'history_list').length, 1, 'opened again within a minute: not read');
    tap(app, 'history-more'); await done(app); t.eq(asked(app, 'history_list')[1].last, 897, 'Show more: after the last line held'); t.includes(html(app), 'id="hy-800"', '…added below'); t.includes(html(app), 'id="hy-900"', '…the rest kept'); t.excludes(html(app), 'id="history-more"', '…no more to show');
    tap(app, 'history-refresh'); await done(app); t.excludes(html(app), 'id="hy-800"', 'Read again: from the top');
    app.run(`CHANGE_ACTIONS['history-kind']('cert')`); await done(app); t.deepEq(asked(app, 'history_list').pop(), { o: BIG, who: null, g: 'cert', last: null }, 'by kind: asked of the cloud, not picked from what is held');
    app.run(`CHANGE_ACTIONS['history-who'](${J(ED)})`); await done(app); t.deepEq(asked(app, 'history_list').pop(), { o: BIG, who: ED, g: 'cert', last: null }, '…and by person as well'); t.ok(new RegExp(`value="${ED}" selected`).test(html(app)), '…which it says');
    t.includes(html(app), '&lt;i&gt;Zed (you)', 'names are text'); t.excludes(html(app), '>Bad<', '…one that isn’t a person is dropped');
    const n = asked(app, 'history_list').length; app.run('navigator.onLine = false'); tap(app, 'history-refresh'); await tick(2); t.includes(html(app), 'No signal. This is as last read.', 'no signal: said'); t.includes(html(app), 'id="hy-900"', '…the lines stay'); t.eq(asked(app, 'history_list').length, n, '…nothing sent'); app.run('navigator.onLine = true');
    app.run("wasRender = render; drew = 0; render = () => { drew++; wasRender(); }; state.view = 'settings'"); app.fn('historyPaint')(); t.eq(app.run('drew'), 0, 'an answer landing after they have gone redraws nothing');
    const bad = await page({ answers: { history_list: () => ({}) } }); t.includes(html(bad), 'Couldn’t reach the cloud.', 'not an answer: said');
    t.eq(bad.run("_historyErrWords({ code: 'PGRST202', message: 'Could not find the function public.history_list(g, last, o, who)' })"), 'The cloud hasn’t been set up for this yet (supabase/v202-history.sql).', 'no V202 SQL: names the file'); t.eq(bad.run("_historyErrWords({ message: 'patgo_history_role' })"), 'Only the Owner, a Team leader or the Office can see this.', 'refused: why');
    const none = await page({ answers: { history_list: () => ({ rows: [], people: [] }) } }); t.includes(html(none), 'Nothing yet.', 'nothing: said');
    t.excludes(read('history.js'), 'localStorage', 'nothing is stored'); t.excludes(read('history.js'), 'setInterval', 'and no clock runs');
  });

  await t.group('149c — the words for every kind of line', async () => {
    const app = await page({ stay: true }), say = (k, d, x) => app.run(`(() => { const q = historyWords(_historyClean([${J(line(1, k, Object.assign({ d: d || {} }, x)))}])[0]); return [q.say].concat(q.lines).join(' | '); })()`);
    const sql = read('supabase/v202-history.sql'), kinds = ['corrected', 'reopened', 'relocked', 'changed', 'need', 'asked', 'refused', 'taken', 'binned', 'restored', 'gone', 'deleted', 'move_ask', 'moved', 'move_no', 'planned', 'plan', 'plan_off', 'cert', 'combined', 'invited', 'uninvited', 'declined', 'joined', 'role', 'left', 'removed', 'place', 'place_gone', 'merged', 'rules', 'certset'];
    for (const k of kinds) { t.ok(sql.includes(`'${k}'`), 'the cloud writes ' + k); t.excludes(say(k), 'doesn’t know', '…and it has words'); }
    t.includes(say('brandnew'), 'changed something this version of PATGo doesn’t know about', 'a kind from a newer cloud: said, not dropped');
    t.eq(say('corrected', { why: 'Typo', n: 45, c: [{ a: '7', f: 'result', x: 'fail', y: 'pass' }, { f: 'date', x: '2026-12-20', y: '2026-12-21' }, { a: '', f: 'readings.polarity', y: 'true' }] }), 'corrected a job | Reason: Typo | Item 7, Result: Fail → Pass | Date: 20/12/2026 → 21/12/2026 | Item ?, Polarity: not ticked → ticked | And 42 more changes.', 'a correction: why, each change, and how many more');
    t.eq(say('relocked', { off: true, no: 'B1', said: '2026-12-24T07:17:00.000Z', an: 32, a: ['1', '2'], gn: 1, g: [''] }).replace(/Done .*? and/, 'Done X and'), 'reopened a job and locked it again | Done X and reached the cloud later. | It was on certificate B1. | 32 items added: 1, 2 and 30 more | 1 item taken off: no number', 'reopened and locked before the cloud heard');
    t.eq(say('relocked'), 'locked a reopened job | Nothing on it was different.', 'locked again unchanged: said'); t.eq(say('deleted', { i: 3, no: '9' }), 'deleted a job from their own device | 3 items. Deleted for good. | It was on certificate 9.', 'a phone’s own Delete'); t.eq(say('cert', { no: 'B1', again: true }), 'made certificate B1 again', 'a certificate');
    t.eq(say('need', { v: 'no' }), 'marked a job as needing no certificate', 'none needed'); t.eq(say('need', { v: 'site' }), 'marked a job as needing a certificate', '…or as its place says');
    t.eq(say('role', { w: 'Tom', x: 'team_leader', y: 'engineer' }), 'changed Tom from Team leader to Engineer', 'a role'); t.eq(say('gone', {}, { b: undefined, w: undefined }), 'A deleted job went for good after its 30 days', 'nobody did it'); t.eq(say('gone'), 'deleted a job for good', '…or somebody did');
    t.eq(say('place', { w: 'Unit', s: 'site', ch: [{ f: 'name', x: 'U', y: 'Unit' }] }), 'renamed a site | Name: ‘U’ → ‘Unit’', 'renamed'); t.eq(say('place', { w: 'Unit', s: 'client', ch: [{ f: 'contact' }, { f: 'repeat', x: '', y: '1' }, { f: 'cert', x: '', y: 'no' }] }), 'changed a client | Contact changed | Repeat site: not a Repeat site → every 1 month | Certificates: as usual → not needed', 'what is kept about it'); t.eq(say('merged', { w: 'A', x: 'B', s: 'client' }), 'merged two clients | B is now part of A.', 'merged');
    t.eq(say('rules', { ch: [{ f: 'photo', x: 'false', y: 'true' }, { f: 'hide', x: ['cert', 'reports'], y: ['cert', 'csv'] }, { f: 'need', x: [], y: ['earth'] }] }), 'changed the business’s rules | A photo on every fail: off → on | Hidden from engineers: added CSV; took off Reports button | Readings needed: added Earth continuity', 'rules'); t.eq(say('certset', { ch: [{ f: 'logo' }, { f: 'companyName', y: 'X' }] }), 'changed the certificate settings | Logo: changed | Company name: (blank) → ‘X’', 'certificate settings');
    const set = app.run('Object.keys(makeDefaultReportSettings()).filter(k => !HISTORY_CERT_WORDS[k]).join()'); t.eq(set, 'certNextNumber', 'every certificate setting has a name here (the next number isn’t kept as one)');
    t.eq(app.run("_historyWho({ b: '', w: '' }) + _historyWho({ b: _historyState().uid, w: 'Zed' }) + _historyWho({ b: 'x', w: '' })"), 'PATGoYouSomeone', 'who');
  });

  await t.group('149d — a line on the page: its days, its job, long ones folded', async () => {
    const long = Array.from({ length: 6 }, (_, i) => ({ a: String(i), f: 'location', x: 'A', y: '<i>B' })), app = await page({ answers: { history_list: () => ({ rows: [line(990, 'changed', { d: { n: 6, c: long } }), line(989, 'binned', { live: undefined }), line(500, 'left', { at: at(3 * 1440), g: 'people', u: undefined, j: undefined, live: undefined, t: undefined })], people: [{ u: ED, w: 'Eddie' }] }) } }), h = html(app);
    t.eq((h.match(/class="hy-day"/g) || []).length >= 2, true, 'a heading a day'); t.includes(h, '<b>Eddie</b> <span class="muted">(Engineer)</span> changed a locked job', 'who, their role, what'); t.includes(h, 'Acme — &lt;b&gt;Unit 1', 'the job, as text'); t.includes(h, '&lt;i&gt;B', '…and the values');
    t.includes(h, 'Show 3 more', 'more than four: three and a button'); tap(app, 'history-lines', '990'); t.excludes(html(app), 'Show 3 more', '…opened'); t.includes(html(app), 'Item 5, Location', '…all of it');
    t.eq((h.match(/data-action="history-job-open"/g) || []).length, 1, 'Open job: only where there is one to open');
    tap(app, 'history-job-open', '990'); const look = app.state().cloudLook; t.deepEq([look.user, look.id, look.org, look.from, look.panel], [ED, 'JB1', BIG, 'history', true], 'the business’s own look, beside the list'); t.includes(html(app), 'id="office-side"', '…there'); tap(app, 'office-look-close'); t.eq(app.state().cloudLook, null, '…and shut'); app.state().cloudLook = null; tap(app, 'history-job-open', '989'); t.eq(app.state().cloudLook, null, 'one that has gone: nothing opens');
    const ph = await page({ w: 390, h: 844 }); tap(ph, 'history-job-open', '900'); t.eq(!!ph.state().cloudLook.panel, false, 'a phone: the sheet');
  });

  await t.group('149e — one job’s own', async () => {
    const app = await page(), look = `{ row: { mine: false }, org: ${J(BIG)}, user: ${J(ED)}, id: 'JB1' }`;
    t.includes(app.run(`historyLookHTML(${look})`), 'data-look="history"', 'on the open job'); app.run(`historyLookOpen(${look})`); await until(() => app.run('!!(_historyJob && !_historyJob.busy)')); t.deepEq(asked(app, 'history_of'), [{ o: BIG, holder: ED, job: 'JB1' }], 'asked for that job, when tapped');
    const b = el(app, 'history-job').innerHTML; t.includes(b, 'reopened a locked job', 'its lines'); t.excludes(b, 'Open job', '…not the way to itself'); t.excludes(b, 'Unit 1', '…nor its name on each');
    app.run("_historyJob.rows = []; _historyJobPaint()"); t.includes(el(app, 'history-job').innerHTML, 'Nothing has changed on this job since it was locked.', 'none: said');
    const own = `{ row: { mine: true }, org: '', jobOrg: ${J(ONE)}, user: 'me', id: 'x' }`, solo = await page({ list: SOLO, stay: true }); t.includes(solo.run(`historyLookHTML(${own})`), 'data-look', 'a sole trader: each job has it'); t.eq((await page({ list: ENG, stay: true })).run(`historyLookHTML(${look})`), '', 'an Engineer: never');
    const sess = (id) => `{ id: 'x', businessId: ${J(id)}, items: [] }`; t.includes(solo.run(`historyOverviewHTML(${sess(ONE)})`), 'data-action="history-overview"', 'Overview: the same'); t.eq(solo.run(`(() => { state.selectionMode = true; const h = historyOverviewHTML(${sess(ONE)}); state.selectionMode = false; return h; })()`), '', '…not while ticking items');
    t.eq((await page({ list: ENG, stay: true })).run(`historyOverviewHTML(${sess(BIG)})`), '', '…never an Engineer’s'); t.eq(solo.run(`(() => { const w = businessOfJob; businessOfJob = undefined; try { return historyOverviewHTML(${sess(ONE)}); } finally { businessOfJob = w; } })()`), '', 'without business.js Overview still opens'); t.eq(freshApp().run(`historyOverviewHTML(${sess('')})`), '', 'signed out: nothing');
    const out = await page({ list: SOLO, stay: true });   // its own: the stand-in document is the last app made
    out.run('navigator.onLine = false'); out.run(`historyLookOpen(${own})`); await tick(2); t.includes(el(out, 'history-job').innerHTML, 'No signal.', 'no signal: said'); t.eq(asked(out, 'history_of').length, 0, '…nothing sent');
    t.includes(read('render-review.js'), "const binHTML = pure ? '' : (typeof historyLookHTML", 'a teammate’s job looked at from “Also here” hasn’t got it');
  });

  await t.group('149f — the SQL', async () => {
    const sql = read('supabase/v202-history.sql'), a = sql.indexOf('-- ================================================================ V202\n'), z = '-- ================================================================ end V202\n', block = sql.slice(a, sql.indexOf(z) + z.length).trimEnd();
    t.ok(a > 0 && block.length > 25000 && read('supabase/schema.sql').trimEnd().endsWith(block), 'a new project gets the SQL byte for byte, as schema.sql’s last section'); t.includes(sql, 'Run supabase/v200-no-certificate.sql first', 'it says what it needs');
    const fns = block.split('create or replace function public.').slice(1).filter((f) => /^history_\w+\(\)\s*returns trigger/.test(f)); t.eq(fns.length, 11, 'eleven triggers'); for (const f of fns) t.ok(f.split('$$;')[0].includes('exception when others then\n    raise warning'), 'lets the work through: ' + f.split('(')[0]);
    for (const n of ['history_list', 'history_of']) { const f = block.split(`function public.${n}(`)[1].split('$$;')[0]; t.ok(f.indexOf('_history_gate(o)') > 0 && f.indexOf('_history_gate(o)') < f.indexOf('from public.history'), n + ' asks who it is first'); }
    t.includes(block, 'revoke all on public.history from anon, authenticated;', 'closed to the app'); t.includes(block, "interval '7 years'", 'seven years'); t.excludes(block, "'y', new.contact", 'no contact’s name or number is copied'); t.excludes(block, "'y', new.notes", '…nor a note about a place');
  });

  await t.group('149g — release V202', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V202V202', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v202';", 'cache key pat-v202');
    t.includes(read('sw.js'), "'./history.js'", 'kept for no signal'); t.includes(read('index.html'), '<script src="people.js"></script>\n  <script src="history.js"></script>', 'loaded after what it uses');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>History: who changed what.</strong>', '…this one'); t.includes(copy, 'in the Business tab, and on each job.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V202', 'V201', 'V200']), 'About: three versions'); t.includes(help, 'It is kept for 7 years and nobody can change it', 'V202’s line'); t.includes(help, 'A computer now opens on Today', 'V201’s'); t.includes(help, 'These jobs say No certificate needed', '…and V200’s, the oldest');
    t.excludes(read('styles.css').slice(read('styles.css').indexOf('@@ V202')), '.entry', 'nothing of it reaches the testing screen');
  });
};
