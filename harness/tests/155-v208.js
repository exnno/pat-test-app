/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   155 — V208: lifetime stats follow the account (R113).
     155a  imported items never count; a file is marked as it comes in.
     155b  the account's figures, and what this device has logged since.
     155c  asking: once, in order, quietly; the old count offered once.
     155d  the line under Settings is an easter egg; what it opens.
     155e  without tested.js; storage.
     155f  the SQL; release V208.
   ⚠ CANNOT PROVE: the SQL's answers (harness/rig/v208-scenarios.sql in a real Postgres did). */
'use strict';
const fs = require('fs'), path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const { html } = require('./103-v164.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const U = 'aaaaaaaa-0000-4000-8000-000000000001';
const now = new Date(), ago = (ms) => new Date(Date.now() - ms).toISOString(), MIN = 60000;
const mon = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), MON = mon(now), lastMon = mon(new Date(now.getFullYear(), now.getMonth() - 1, 15));
const it = (id, res, o) => Object.assign({ id, result: res || 'pass', itemType: 'Kettle', ts: ago(MIN) }, o);
const job = (id, items, o) => Object.assign({ id, name: 'J', site: 'M', date: MON + '-01', items }, o);
const put = (app, jobs) => app.run(`state.sessions = ${J(jobs)}`);
const ANS = (o) => Object.assign({ month: MON, n: 100, f: 10, mn: 20, mf: 2, yn: 50, yf: 5, old: 7, t: [['Drill', 40], ['Kettle', 30]] }, o);
// Signed in, with a stand-in for the cloud: `log` is everything sent, in order.
function signedIn(jobs, o) {
  const c = Object.assign({ ans: ANS(), unsent: false }, o), app = freshApp();
  put(app, jobs || []);
  app.run(`globalThis.log = []; globalThis.ans = ${J(c.ans)}; globalThis.fail = {}; globalThis.whoami = ${J(U)}; syncActive = () => !!whoami; cloudUserId = () => whoami;
    syncJobsSafety = () => ({ map: new Map([['a', { safe: ${!c.unsent}, why: ${c.unsent ? "'unsent'" : "'safe'"} }]]) }); syncPush = async (x) => { log.push(['push', JSON.stringify(x)]); };
    _bizClient = async () => ({ rpc: async (fn, a) => { log.push([fn, a]); return fail[fn] ? { error: { code: 'PGRST202' } } : { data: fn === 'tested_mine' ? ans : 0 }; } })`);
  return app;
}
const ask = async (app) => { app.run('_tested.tried = 0; testedWant()'); await tick(8); };
const names = (app) => JSON.parse(app.run('JSON.stringify(log.map(x => x[0]))'));
const fig = (app) => JSON.parse(app.run('JSON.stringify(testedFigures())'));
const stats = (app) => JSON.parse(app.run('JSON.stringify(computeAppStats())'));

module.exports = async function () {
  await t.group('155a — imported items never count (6B)', () => {
    const app = freshApp(), n = (jobs) => app.run(`tallySessions(${J(jobs)}).items`);
    t.eq(n([job('a', [it('1'), it('2', 'pass', { imp: true })])]), 1, 'marked: not counted, though it has a time');
    t.eq(n([job('a', [it('1', 'pass', { ts: undefined })], { name: 'Imported: Mill' })]), 0, 'an older file: no time, and the job still says so'); t.eq(n([job('a', [it('1')], { name: 'Imported: Mill' })]), 1, '…an item logged in that job counts');
    t.eq(n([job('a', [it('1', 'pass', { ts: undefined })])]), 1, 'an item from before every one carried a time still counts');
    t.eq(n([job('a', [it('1', 'pass', { ts: undefined })], { name: 'Imported: Mill' }), job('b', [it('2', 'pass', { copyOf: '1' })])]), 0, 'a copy of an imported item isn’t a test either');
    const r = JSON.parse(app.run(`JSON.stringify(parseImportCSV('Asset ID,Description,Location,Site,Date,Result\\n1,Kettle,Office,Mill,01/12/2026,Passed'))`)); t.eq(r.ok, true, 'a file reads'); t.eq(r.session.items[0].imp, true, '…and its items are marked');
    put(app, [r.session]); app.run('save(); load()'); t.eq(app.run('state.sessions[0].items[0].imp'), true, 'the mark is kept'); t.eq(stats(app), null, '…and the line has nothing to say');
  });

  await t.group('155b — the account’s figures, with what was logged since', async () => {
    const app = signedIn([job('a', [it('1', 'pass', { ts: ago(60 * MIN) })])]);
    t.eq(fig(app), null, 'never heard: this device’s own'); t.eq(stats(app).items, 1, '…as before V208');
    await ask(app); t.eq(J([stats(app).items, stats(app).fails, stats(app).failRate, stats(app).topType]), J([100, 10, '10.0', 'Drill']), 'heard: the account’s, and nothing on this device added twice');
    app.run(`state.sessions[0].items.push(${J(it('2', 'fail', { ts: new Date(Date.now() + 1000).toISOString() }))}, ${J(it('3', 'pass', { imp: true, ts: new Date(Date.now() + 1000).toISOString() }))})`);
    const g = fig(app); t.eq(J([g.n, g.f, g.mn, g.mf, g.yn, g.yf]), J([101, 11, 21, 3, 51, 6]), 'one logged since: added everywhere, with no signal needed; an import isn’t');
    app.run(`state.sessions.unshift(${J(job('b', [it('9', 'pass', { copyOf: '2', ts: new Date(Date.now() + 1000).toISOString() })]))})`); t.eq(fig(app).n, 101, 'a copy of it: still one');
    const k = JSON.parse(app.run("localStorage.getItem('pat:tested')")); k.d.month = lastMon; app.run(`localStorage.setItem('pat:tested', ${J(J(k))})`); t.eq(fig(app).mn, 1, 'heard last month: this month starts again'); t.eq(fig(app).n, 101, '…the lifetime doesn’t');
    k.d.month = '2020-01'; app.run(`localStorage.setItem('pat:tested', ${J(J(k))})`); t.eq(fig(app).yn, 1, 'heard in another year: the year starts again');
    app.run("whoami = 'bbbbbbbb-0000-4000-8000-000000000002'"); t.eq(fig(app), null, 'another account never sees them'); app.run("whoami = ''"); t.eq(fig(app), null, 'signed out: this device’s');
    const cl = (d) => app.run(`JSON.stringify(_testedClean(${J(d)}))`); t.eq(cl({ n: 5 }), 'null', 'not an answer: dropped'); t.eq(cl(ANS({ n: 3, f: 9, mn: -1, mf: 1, yn: 'x', yf: 0, old: 99, t: [['<b>', 2], [3, 4], ['x', 0], null] })), J({ month: MON, t: [['<b>', 2]], n: 3, f: 3, mn: 0, mf: 0, yn: 0, yf: 0, old: 3 }), 'nonsense in one: dropped or nought');
  });

  await t.group('155c — asking', async () => {
    let app = signedIn([job('a', [it('1')])], { unsent: true }); app.run("state.archivedStats = { items: 12, fails: 1, types: { Kettle: 12 } }"); const before = Date.now(); await ask(app);
    t.eq(J(names(app)), J(['push', 'tested_seed', 'tested_mine']), 'send what is waiting, offer the old count, then ask'); t.eq(app.run('JSON.stringify(log[1][1])'), J({ had: { items: 12, fails: 1, types: { Kettle: 12 } }, here: ['a'] }), '…what this device had counted, and which jobs it holds');
    t.ok(Math.abs(Date.parse(app.run("JSON.parse(localStorage.getItem('pat:tested')).at")) - before) < 2000, 'the time kept is from before it sent');
    app.run('testedWant()'); await tick(8); t.eq(names(app).length, 3, 'again within the minute: nothing'); await ask(app); t.eq(J(names(app).slice(3)), J(['push', 'tested_mine']), 'later: the old count isn’t offered again');
    app.fn('testedSeedAgain')(); await ask(app); t.ok(names(app).slice(5).includes('tested_seed'), '…unless a backup brought another'); t.includes(read('backup.js'), "state.archivedStats = normaliseArchivedStats(data.archivedStats);\n    if (typeof testedSeedAgain === 'function') testedSeedAgain();", '…which restoring one says');
    app = signedIn([job('a', [it('1')])]); await ask(app); t.eq(J(names(app)), J(['tested_mine']), 'nothing waiting, nothing old: one question');
    app = signedIn([job('a', [it('1')])]); app.run("state.archivedStats = { items: 5, fails: 0, types: {} }; fail.tested_seed = 1"); await ask(app); t.eq(J([names(app), fig(app), stats(app).items]), J([['tested_seed'], null, 6]), 'no V208 SQL: this device’s figures, nothing said'); app.run('fail = {}'); await ask(app); t.eq(J(names(app).slice(1)), J(['tested_seed', 'tested_mine']), '…and offered again once it is there');
    app = signedIn([job('a', [it('1')])]); app.run('fail.tested_mine = 1'); await ask(app); t.eq(fig(app), null, 'no answer: nothing kept');
    app = signedIn([job('a', [it('1')])]); app.run('navigator.onLine = false'); await ask(app); t.eq(names(app).length, 0, 'no signal: not asked'); app.run('navigator.onLine = true');
    app.run("const was = _bizClient; _bizClient = async () => { const c = await was(); return { rpc: async (f, a) => { const r = await c.rpc(f, a); whoami = 'other'; return r; } }; }"); await ask(app); t.eq(app.run("localStorage.getItem('pat:tested')"), null, 'signed in as somebody else meanwhile: the answer is let go');
    app = freshApp(); app.run("globalThis.log = []; _bizClient = async () => { log.push(['x']); }; testedWant()"); await tick(4); t.eq(names(app).length, 0, 'signed out: never');
  });

  await t.group('155d — the line, and what it opens (4A)', async () => {
    const app = signedIn([job('a', [it('1')])]); app.run("state.welcomeSeen = true; state.view = 'settings'; render()"); const h = html(app), line = h.slice(h.indexOf('<p class="settings-footer settings-stats"'), h.indexOf('</p>', h.indexOf('settings-stats"')));
    t.includes(line, 'data-action="tested-open"', 'it can be tapped'); for (const w of ['<a', '<button', 'role=', 'icon', 'chevron', 'aria-', 'title=']) t.excludes(line, w, 'nothing gives it away: ' + w);
    t.includes(read('styles.css'), '.settings-stats { cursor: default; }', '…nor the mouse'); for (const f of ['render-help.js', 'render-core.js', 'tour.js']) t.excludes(read(f), 'Your testing', '…nor a word in ' + f);
    t.includes(app.run('settingsOpenCategory; renderSettingsWideHTML("")'), '<p class="set-foot settings-stats" id="settings-stats" data-action="tested-open">1 tested', 'beside the side menu it is under the groups (missing there since V195)');
    await tick(8); t.eq(names(app)[0], 'tested_mine', 'opening Settings asks'); t.includes(app.doc.getElementById('settings-stats').innerHTML, '100 tested', '…and the line follows, without a redraw');
    app.run("ACTIONS['tested-open']()"); const sheet = app.doc.body.children.map(c => c.innerHTML || '').join(); t.includes(sheet, 'Your testing', 'a tap opens it');
    const body = (a) => a.run('testedBodyHTML(testedModel())'), b = body(app); const order = ['This month', '>20<', '2 failed (10.0%)', 'This year', '>50<', 'Lifetime', '>100<', '10 failed', 'Most tested', 'Drill', 'Kettle'].map(w => b.indexOf(w)); t.ok(order.every((x, i) => x >= 0 && (!i || x > order[i - 1])), 'this month, this year, lifetime, most tested');
    t.includes(b, 'on any device. 7 of them are from jobs deleted a while ago, so they count only in Lifetime.', 'why the parts don’t add up');
    app.run(`ans = ${J(ANS({ n: 1234, mn: 0, mf: 0, old: 0, t: [['<i>x', 3]] }))}`); await ask(app); const c = body(app); t.includes(c, '1,234', 'thousands'); t.includes(c, 'None yet', 'nothing this month'); t.includes(c, '&lt;i&gt;x', 'text stays text'); t.excludes(c, 'deleted a while ago', 'nothing old: not mentioned');
    const out = freshApp(); put(out, [job('a', [it('1'), it('2', 'fail', { itemType: 'Drill', ts: '2024-02-02T10:00:00.000Z' })])]); out.run("state.archivedStats = { items: 3, fails: 0, types: { Drill: 3 } }"); const o = body(out);
    t.includes(o, 'Tested on this device. 3 of them are from jobs no longer on it', 'signed out: this device’s'); t.ok(o.indexOf('Drill') < o.indexOf('Kettle'), '…most first'); t.eq(out.run('JSON.stringify(testedModel().rows)'), J([[1, 0], [1, 0], [5, 1]]), '…month, year, lifetime');
    const none = freshApp(); t.eq(none.run("state.sessions = []; testedOpen(); testedModel()"), null, 'nothing tested: nothing to open'); none.run("state.welcomeSeen = true; state.view = 'settings'; render()"); t.includes(html(none), 'data-action="tested-open"></p>', '…and no words'); t.includes(read('styles.css'), '.settings-stats:empty { display: none; }', '…nor a gap');
  });

  await t.group('155e — without tested.js; storage', () => {
    const app = freshApp(); put(app, [job('a', [it('1')])]); app.run("for (const k of Object.keys(globalThis)) if (/^_?tested[A-Z]/.test(k)) globalThis[k] = undefined; state.welcomeSeen = true; state.view = 'settings'; render()");
    t.includes(html(app), '1 tested', 'the line as it was'); t.eq(app.run("(() => { try { ACTIONS['tested-open'](); return 'quiet'; } catch (e) { return String(e); } })()"), 'quiet', '…a tap does nothing');
    t.includes(read('reset.js'), "['TESTED_KEY', TESTED_KEY, 'work']", 'Reset takes it with the work'); t.excludes(read('backup.js'), 'TESTED_KEY', 'never in a backup'); t.includes(read('sw.js'), "'./tested.js'", 'there with no signal');
  });

  await t.group('155f — the SQL; release V208', () => {
    const sql = read('supabase/v208-lifetime.sql'), a = sql.indexOf('-- ================================================================ V208\n'), z = '-- ================================================================ end V208\n', block = sql.slice(a, sql.indexOf(z) + z.length).trimEnd();
    t.ok(a > 0 && block.length > 9000 && read('supabase/schema.sql').trimEnd().endsWith(block), 'a new project gets the SQL byte for byte, as schema.sql’s last section'); t.includes(sql, 'Run supabase/v206-full-test.sql first', 'it says what it needs');
    const f = (n) => block.split(`function public.${n}(`)[1].split('$$;')[0]; t.eq((f('tested_mine').match(/user_id = me/g) || []).length, 7, 'every read is the caller’s own (5A)'); t.excludes(f('tested_mine').replace('tested_jobs', ''), 'org', '…whichever business (3A)');
    t.includes(f('tested_note'), "raise warning 'patgo tested_note: %'", 'a fault never stops a job'); t.ok(f('tested_note').indexOf("'deleted') = 'true'") < f('tested_note').indexOf('_tested_put'), 'a deleted job keeps its count (2A)'); t.includes(f('tested_seed'), 'where excluded.n > x.n', 'the largest device, never added (1A)'); t.includes(f('_tested_tally'), "like 'Imported: %'", 'the same rule for a file as the app’s');
    t.eq((block.match(/enable row level security/g) || []).length, 2, 'both tables closed');
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V208V208', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v208';", 'cache key pat-v208');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Your lifetime total follows you.</strong>', '…this one');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V208', 'V207', 'V206']), 'About: three versions'); t.includes(help, 'at the foot of Settings, now follows your account', 'V208’s line');
  });
};
