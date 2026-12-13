/* PATGo harness — group 116: V174, jobs drift to the cloud.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R85 (13 Dec, Peter — 1A 2A 3B 4A 5A 6A 7A 8B, then 9A 10A 11B: "we want
   to end up fairly quickly with just a few of the most recent jobs left on the
   phone, but the last 30 days still visible"). Runs on 28's stand-in (the real
   supabase-js against a fake PostgREST), through the real sync run: drift is
   started by syncPush's own end, never called by hand except where said.

     116a  the switch: on by default, '0' off, this phone only; Settings → Phone
           Storage has it, and with it on shows the photo age only (7A).
     116b  a real sync drifts an old, finished, safe job — after reading its cloud
           copy back (rule 27); what stays: new, unfinished, opened lately (2A),
           a retest being chased, the job on screen. Pruned, summarised, counted.
     116c  rule 27: a cloud copy that differs from the phone's keeps the job.
     116d  pace (11B): 25 a step, oldest first; then the gap; then the rest.
     116e  nothing drifts switched off, signed out, offline or while locked.
     116f  the Jobs list: the line (6A) with In the cloud and ×; the group (10A)
           — newest first, not while searching, gone once back; a tap opens the
           look; a job gone from the cloud leaves the group.
     116g  opening a job, and bringing one onto the phone, count as seen (2A);
           the seen map forgets what is past the window.
     116h  the tidy-up offer is photos only while drifting (7A).
     116i  storage: every key classified (reset, the guard), the switch kept on a
           handover, none in a backup.
     116j  release: V174; cache pat-v174; What's new one line; About V174 / V173 /
           V172; 38 first-party scripts. */

'use strict';

const fs   = require('fs');
const path = require('path');
const t    = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const K = require('./28-safe-in-cloud.js').kit;
const { signedIn, run, until, tap, plainJob, away, onPhone, pruned, J } = K;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');

const dayAgo = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const listOf = (app) => JSON.parse(app.storage.getItem('pat:driftList') || 'null');
const verifyGets = (app) => app.srv.calls.filter(c => c.method === 'GET' && c.url.includes('/rest/v1/sessions')
  && decodeURIComponent(c.url).includes('select=id,doc,deleted') && decodeURIComponent(c.url).includes('id=in.'));

// A drifting phone: signed in on 28's stand-in, drift ON (28 turns it off), and
// the jobs made by the fixture forgotten as "seen" (making one opens it).
async function drifting() {
  const app = await signedIn();
  app.storage.removeItem('pat:driftOn');
  return app;
}
function job(app, site, daysAgo, o = {}) {
  const id = plainJob(app, site, dayAgo(daysAgo));
  if (o.locked !== false) app.run(`state.sessions.find(x => x.id === ${J(id)}).locked = true`);
  if (o.retest) app.run(`Object.assign(state.sessions.find(x => x.id === ${J(id)}), { retestTrack: true, retestMonths: 12, date: ${J(dayAgo(370))} })`);
  return id;
}
const forgetSeen = (app) => app.storage.removeItem('pat:driftSeen');
const regap = (app) => app.run('_driftLastAt = 0');
// Two runs make the jobs safe (sent, then read back); drift runs at the end of
// the second. Then wait for it to settle.
async function settle(app) {
  away(app); forgetSeen(app); regap(app);
  await run(app); regap(app); await run(app);
  await until(() => !app.run('_driftBusy'));
  await tick(30);
}

module.exports = async function () {

  /* ------------------------------------------------------------------ 116a */
  await t.group('116a — the switch: on by default, this phone only; Phone Storage shows it and the photo age only (4A 7A)', async () => {
    const fresh = freshApp();
    t.eq(fresh.run('DRIFT_AGE_DAYS'), 7, '9A: a week');
    t.eq(fresh.run('DRIFT_SEEN_DAYS'), 30, '2A: opened within 30 days stays');
    t.eq(fresh.run('DRIFT_SHOW_DAYS'), 30, '10A: the last 30 days in view');
    t.eq(fresh.run('DRIFT_PER_RUN'), 25, '11B: 25 a step');
    t.ok(fresh.fn('driftOn')(), 'nothing stored → on (4A)');
    fresh.storage.setItem('pat:driftOn', '0');
    t.notOk(fresh.fn('driftOn')(), "'0' → off");
    fresh.storage.setItem('pat:driftOn', 'junk');
    t.ok(fresh.fn('driftOn')(), 'anything else → on (read as !== \'0\')');

    const app = await drifting();
    app.fn('setView')('settingsStorage');
    let html = app.html();
    t.includes(html, 'id="drift-section"', 'Phone Storage has the switch, signed in');
    t.includes(html, 'id="drift-toggle" data-change-action="drift-toggle" checked', 'on');
    t.includes(html, 'Clear old photos after', '7A: the photo age only…');
    t.excludes(html, 'id="prune-age-input"', '…no job age');
    t.includes(html, 'id="photo-age-input"', 'the photo age stays');
    // The change exactly as the browser delivers it.
    const box = app.doc.createElement('input');
    box.type = 'checkbox'; box.checked = false; box.dataset.changeAction = 'drift-toggle';
    app.doc.getElementById('app').dispatchEvent({ type: 'change', target: box, preventDefault() {}, stopPropagation() {} });
    t.eq(app.storage.getItem('pat:driftOn'), '0', 'turned off through the change event');
    html = app.html();
    t.includes(html, 'id="drift-toggle" data-change-action="drift-toggle" >', 'it shows off');
    t.includes(html, 'Clear old jobs after', 'off: the job age is back');
    t.includes(html, 'id="prune-age-input"', '…with its box');

    const out = freshApp();
    out.fn('setView')('settingsStorage');
    t.excludes(out.refresh('state') && out.doc.getElementById('app').innerHTML || '', 'id="drift-section"', 'signed out: no switch');
  });

  /* ------------------------------------------------------------------ 116b */
  await t.group('116b — a real sync drifts an old, finished, safe job after checking the cloud (1A 2A 5A 9A)', async () => {
    const app = await drifting();
    const old = job(app, 'ZZDRIFTOLD', 12);
    const ancient = job(app, 'ZZDRIFTANCIENT', 400);
    const fresh = job(app, 'ZZDRIFTNEW', 2);
    const open = job(app, 'ZZDRIFTOPEN', 12, { locked: false });
    const chased = job(app, 'ZZDRIFTCHASE', 12, { retest: true });
    const seen = job(app, 'ZZDRIFTSEEN', 12);
    const screen = job(app, 'ZZDRIFTSCREEN', 12);
    // Opened 3 days ago on this phone (2A); and one on screen.
    app.storage.setItem('pat:driftSeen', J({ [seen]: dayAgo(3) }));
    app.run(`state.view = 'entry'; state.activeId = ${J(screen)}`);
    regap(app);
    const before = verifyGets(app).length;
    await run(app);
    regap(app);
    await run(app);
    await until(() => !onPhone(app, old));
    await until(() => !app.run('_driftBusy'));
    t.notOk(onPhone(app, old), 'old, locked, safe → drifted off this phone');
    t.notOk(onPhone(app, ancient), 'a year old → drifted too');
    t.ok(verifyGets(app).length > before, 'rule 27: the cloud copies were read back first');
    t.ok(onPhone(app, fresh), 'two days old stays (9A)');
    t.ok(onPhone(app, open), 'not finished stays');
    t.ok(onPhone(app, chased), 'a retest being chased stays (the pull would bring it back)');
    t.ok(onPhone(app, seen), 'opened 3 days ago stays (2A)');
    t.ok(onPhone(app, screen), 'the job on screen stays');
    const pr = pruned(app);
    t.ok(pr.includes(old) && pr.includes(ancient), 'both noted as cleared, so the pull leaves them in the cloud');
    t.ok(app.srv.tables.sessions.some(r => String(r.id) === old && !r.deleted), 'the cloud keeps it');
    const list = listOf(app);
    t.eq(list && list.u, K.UID, 'the summary is this account’s');
    t.deepEq((list ? list.jobs : []).map(j => j.id), [old], 'summarised: the 12-day-old one only (the year-old one would never show)');
    const sum = list.jobs[0];
    t.includes(sum.t, 'ZZDRIFTOLD', 'its name, as its card shows it');
    t.eq(sum.n, 1, 'its items');
    t.eq(sum.lk, true, 'locked');
    t.eq(app.storage.getItem('pat:driftNote'), '2', 'the line counts both (6A)');
    // A job exported, not locked, also counts as finished.
    t.ok(app.fn('driftFinished')({ exportedAt: '2026-01-01T00:00:00Z', exportDirty: false }), 'exported = finished');
    t.ok(app.fn('driftFinished')({ reportAt: '2026-01-01T00:00:00Z' }), 'a certificate made = finished');
    t.notOk(app.fn('driftFinished')({ exportedAt: '2026-01-01T00:00:00Z', exportDirty: true }), 'changed since export ≠ finished');
    t.notOk(app.fn('driftFinished')({}), 'nothing = not finished');
  });

  /* ------------------------------------------------------------------ 116c */
  await t.group('116c — rule 27: a cloud copy that differs from the phone’s keeps the job', async () => {
    const app = await drifting();
    const a = job(app, 'ZZDRIFTSAME', 20);
    const b = job(app, 'ZZDRIFTDIFF', 20);
    const d = job(app, 'ZZDRIFTUNSENT', 20);
    away(app); forgetSeen(app); regap(app);
    app.storage.setItem('pat:driftOn', '0');
    await run(app); await run(app);
    K.edit(app, d);   // changed here, not sent yet
    app.storage.removeItem('pat:driftOn');
    const cands = app.fn('driftCandidates')(true).map(s => String(s.id));
    t.ok(cands.includes(a) && !cands.includes(d), 'a job with unsent changes is not a candidate');
    app.storage.setItem('pat:driftOn', '0');
    t.eq(app.fn('syncJobsSafety')(true).map.get(b).why, 'safe', 'both safe by the last sync');
    // Another phone changed b in the cloud since: the phone's fingerprint still says safe.
    const row = app.srv.tables.sessions.find(r => String(r.id) === b);
    row.doc = Object.assign({}, row.doc, { site: 'ZZCHANGEDELSEWHERE' });
    app.storage.removeItem('pat:driftOn');
    regap(app);
    const n = await app.fn('driftAfterSync')();
    t.eq(n, 1, 'one drifted');
    t.notOk(onPhone(app, a), 'the matching one went');
    t.ok(onPhone(app, b), 'the one the cloud holds differently stayed');
    // No answer from the cloud (no signal) → nothing.
    const c = job(app, 'ZZDRIFTNOSIG', 20);
    away(app); forgetSeen(app);
    app.storage.setItem('pat:driftOn', '0'); await run(app); await run(app); app.storage.removeItem('pat:driftOn');
    app.run('syncVerifyJobs = () => Promise.resolve(null)');
    regap(app);
    t.eq(await app.fn('driftAfterSync')(), 0, 'no check → nothing drifts');
    t.ok(onPhone(app, c), 'still here');
  });

  /* ------------------------------------------------------------------ 116d */
  await t.group('116d — pace: 25 a step, oldest first; then the gap; then the rest (11B)', async () => {
    const app = await drifting();
    app.storage.setItem('pat:driftOn', '0');
    const ids = [];
    for (let k = 0; k < 28; k++) ids.push(job(app, 'ZZPACE' + k, 40 + k));   // ZZPACE27 is the oldest
    away(app); forgetSeen(app);
    await run(app); await run(app);
    app.storage.removeItem('pat:driftOn');
    regap(app);
    t.eq(await app.fn('driftAfterSync')(), 25, 'one step: 25');
    const left = ids.filter(id => onPhone(app, id));
    t.deepEq(left, ids.slice(0, 3), 'the three newest are left — oldest went first');
    t.eq(await app.fn('driftAfterSync')(), 0, 'straight after: the gap holds (its own save starts a sync)');
    regap(app);
    t.eq(await app.fn('driftAfterSync')(), 3, 'after the gap: the rest');
    t.eq(app.storage.getItem('pat:driftNote'), '28', 'the line adds up');
  });

  /* ------------------------------------------------------------------ 116e */
  await t.group('116e — nothing drifts switched off, signed out, offline or while locked', async () => {
    const app = await drifting();
    app.storage.setItem('pat:driftOn', '0');
    const id = job(app, 'ZZDRIFTGUARD', 30);
    away(app); forgetSeen(app);
    await run(app); await run(app);
    regap(app);
    t.eq(await app.fn('driftAfterSync')(), 0, 'switched off: nothing');
    app.storage.removeItem('pat:driftOn');
    t.eq(app.fn('driftCandidates')(true).length, 1, 'on: it is a candidate');
    app.run('planLocked = () => true');
    t.eq(app.fn('driftCandidates')(true).length, 0, 'the account locked: none (it keeps reading what is here)');
    app.run('planLocked = () => false');
    app.run('navigator.onLine = false');
    regap(app);
    t.eq(await app.fn('driftAfterSync')(), 0, 'no signal: nothing');
    app.run('navigator.onLine = true');
    t.ok(onPhone(app, id), 'still here');
    const out = freshApp();
    out.run(`state.sessions = [{ id: 'ZZOUT', date: '2020-01-01', locked: true, items: [] }]`);
    t.eq(out.fn('driftCandidates')(true).length, 0, 'signed out: never');
    // The run is started only by a run that went well, with none queued.
    const push = read('sync.js');
    t.includes(push, "      if (ok && !_syncAgain && typeof driftAfterSync === 'function') {", 'syncPush starts it after a good run');
  });

  /* ------------------------------------------------------------------ 116f */
  await t.group('116f — the Jobs list: the line and the last 30 days in the cloud (6A 10A)', async () => {
    const app = await drifting();
    const a = job(app, 'ZZGROUPA', 9);
    const b = job(app, 'ZZGROUPB', 15);
    const keep = job(app, 'ZZGROUPKEEP', 1);
    await settle(app);
    t.notOk(onPhone(app, a) || onPhone(app, b), 'both drifted');
    app.fn('setView')('sessions');
    let html = app.html();
    t.includes(html, 'id="drift-note"', 'the line shows');
    t.includes(html, '2 older jobs moved to the cloud to keep this phone light', 'how many');
    t.includes(html, 'id="drift-note-cloud" data-action="jobs-tab" data-arg="cloud"', 'In the cloud');
    t.includes(html, 'id="drift-group"', 'the group shows');
    t.includes(html, 'Last 30 days &mdash; in the cloud', 'its heading');
    const ia = html.indexOf('ZZGROUPA'), ib = html.indexOf('ZZGROUPB'), ik = html.indexOf('ZZGROUPKEEP');
    t.ok(ik > -1 && ia > ik && ib > ia, 'under the phone’s own jobs, newest first');
    t.includes(html, `data-action="drift-open" data-arg="${a}"`, 'each card opens');
    app.run("state.sessionsSearchQuery = 'ZZ'");
    t.excludes(app.fn('renderSessionsListAreaHTML')(), 'id="drift-group"', 'not while searching (the Cloud tab searches the cloud)');
    app.run("state.sessionsSearchQuery = ''");
    // The phone empty of its own: the group is the list, not "No jobs yet".
    app.run(`state.sessions = state.sessions.filter(s => s.id !== ${J(keep)})`);
    const area = app.fn('renderSessionsListAreaHTML')();
    t.includes(area, 'id="drift-group"', 'all drifted: the group');
    t.excludes(area, 'No jobs yet', 'not "No jobs yet"');
    // × clears the line.
    tap(app, 'drift-note-dismiss');
    t.eq(app.storage.getItem('pat:driftNote'), null, '× forgets the count');
    t.excludes(app.html(), 'id="drift-note"', 'the line goes');
    t.includes(app.html(), 'id="drift-group"', 'the group stays');
    // A tap opens the Cloud tab's look-only job.
    let opened = null;
    app.sandbox.openCloudLookSheet = (look) => { opened = look; };
    app.run('syncCloudJob = () => Promise.resolve({ gone: true })');
    tap(app, 'drift-open', a);
    t.ok(opened && opened.id === a && opened.from === 'drift' && opened.row.mine === true, 'the look opens, as yours');
    await tick(20);
    t.deepEq(app.fn('driftShown')().map(j => j.id), [b], 'gone from the cloud → off the group');
    // Back on the phone → not in the group.
    app.run(`state.sessions.push({ id: ${J(b)}, date: ${J(dayAgo(15))}, items: [] })`);
    t.eq(app.fn('driftShown')().length, 0, 'brought back → not shown twice');
    // Another account's list never shows.
    app.storage.setItem('pat:driftList', J({ u: 'someone-else', jobs: [{ id: 'ZZX', d: dayAgo(5), t: 'ZZOTHER' }] }));
    t.eq(app.fn('driftShown')().length, 0, 'another account’s list: nothing');
    // Older than 30 days drops off.
    app.storage.setItem('pat:driftList', J({ u: K.UID, jobs: [{ id: 'ZZY', d: dayAgo(31), t: 'ZZTOOOLD' }, { id: 'ZZZ', d: dayAgo(29), t: 'ZZINSIDE' }] }));
    t.deepEq(app.fn('driftShown')().map(j => j.id), ['ZZZ'], 'past 30 days → off the group');
  });

  /* ------------------------------------------------------------------ 116g */
  await t.group('116g — opening or bringing a job back counts as seen (2A)', async () => {
    const app = freshApp();
    app.run(`state.sessions = [{ id: 'ZZSEEN1', date: '2020-01-01', items: [] }]`);
    app.storage.removeItem('pat:driftSeen');
    app.fn('openSession')('ZZSEEN1');
    const seen = JSON.parse(app.storage.getItem('pat:driftSeen') || '{}');
    t.eq(seen.ZZSEEN1, app.run('todayISO()'), 'openSession stamps today');
    app.storage.setItem('pat:driftSeen', J({ ZZOLDSEEN: '2020-01-01', ZZSEEN1: '2020-01-01' }));
    app.fn('driftTouch')('ZZSEEN1');
    const s2 = JSON.parse(app.storage.getItem('pat:driftSeen'));
    t.eq(s2.ZZSEEN1, app.run('todayISO()'), 'touched again: today');
    t.notOk('ZZOLDSEEN' in s2, 'past the window: forgotten');
    t.includes(read('sync.js'), "  if (typeof driftTouch === 'function') { try { driftTouch(id); } catch (e) { /* only a memory */ } }", 'a job brought onto the phone is touched (_syncTakeJob)');
    // The bring itself, through the real path.
    const ph = await drifting();
    const id = job(ph, 'ZZBACK', 20);
    await settle(ph);
    t.notOk(onPhone(ph, id), 'drifted');
    ph.storage.removeItem('pat:driftSeen');
    const res = await ph.fn('syncBringBack')([id]);
    t.eq(res.got, 1, 'brought back');
    t.eq(JSON.parse(ph.storage.getItem('pat:driftSeen') || '{}')[id], ph.run('todayISO()'), 'and seen today — it stays 30 days');
    regap(ph);
    t.eq(ph.fn('driftCandidates')(true).length, 0, 'so it is not a candidate');
  });

  /* ------------------------------------------------------------------ 116h */
  await t.group('116h — the tidy-up offer is photos only while drifting (7A)', async () => {
    const app = await drifting();
    app.storage.setItem('pat:driftOn', '0');
    job(app, 'ZZTIDYOLD', 800);
    away(app);
    await run(app); await run(app);
    const off = app.fn('tidyModel')(true);
    t.eq(off.jobs.length, 1, 'switched off: the old job is offered as before');
    app.storage.removeItem('pat:driftOn');
    const on = app.fn('tidyModel')(true);
    t.eq(on.jobs.length, 0, 'on: no jobs in the offer (they drift by themselves)');
    t.eq(on.drift, true, 'and it says why');
    t.ok(on.active, 'the offer still works for photos');
  });

  /* ------------------------------------------------------------------ 116i */
  await t.group('116i — storage: every key classified; the switch kept on a handover; none in a backup', () => {
    const app = freshApp();
    const plan = app.val('RESET_KEY_PLAN') || app.run('RESET_KEY_PLAN');
    const lvl = (k) => (plan.find(r => r[0] === k) || [])[2];
    t.eq(lvl('DRIFT_ON_KEY'), 'settings', 'the switch goes with the settings');
    for (const k of ['DRIFT_SEEN_KEY', 'DRIFT_LIST_KEY', 'DRIFT_NOTE_KEY']) t.eq(lvl(k), 'work', `${k} goes with the work`);
    t.ok(app.run('RESET_HANDOVER_KEEP').includes('DRIFT_ON_KEY'), 'a handover keeps this phone’s switch');
    t.notOk(app.run('RESET_HANDOVER_KEEP').includes('DRIFT_LIST_KEY'), '…but not the last account’s list');
    const st = read('storage.js');
    t.includes(st, "['DRIFT_LIST_KEY', DRIFT_LIST_KEY, 'object',", 'the guard reads the list as an object');
    t.includes(st, "'DRIFT_ON_KEY', 'DRIFT_NOTE_KEY',", 'the switch and the count as text');
    app.storage.setItem('pat:driftList', J({ u: 'x', jobs: [] }));
    app.storage.setItem('pat:driftSeen', '{}');
    app.storage.setItem('pat:driftOn', '0');
    const bk = JSON.stringify(app.fn('buildBackup')());
    t.excludes(bk, 'driftList', 'not in a backup');
    t.excludes(bk, 'driftSeen', '…nor the seen map');
    // A junk value reads safely.
    app.storage.setItem('pat:driftList', '[1,2');
    t.deepEq(app.fn('_driftListLoad')(), { u: '', jobs: [] }, 'junk list → empty');
    app.storage.setItem('pat:driftNote', 'x');
    t.eq(app.fn('driftNoteCount')(), 0, 'junk count → 0');
  });

  /* ------------------------------------------------------------------ 116j */
  await t.group('116j — release: V174, cache pat-v174, What’s new one line, About V174 / V173 / V172, 38 scripts', () => {
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION'), 'V174', 'APP_VERSION V174');
    t.eq(rel.run('WELCOME_VERSION'), 'V174', 'What’s new rolled (a feature release)');
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v174';", 'cache key pat-v174');
    t.includes(read('sw.js'), "  './drift.js',          // V174", 'drift.js precached');
    const idx = read('index.html');
    t.ok(idx.indexOf('src="business.js"') < idx.indexOf('src="drift.js"') && idx.indexOf('src="drift.js"') < idx.indexOf('src="scanner.js"'), 'drift.js after business.js, before the input files');
    const core = read('render-core.js');
    const at = core.indexOf('<ul class="welcome-list sheet-scroll">');
    const sheetCopy = core.slice(at, core.indexOf('</ul>', at));
    t.eq((sheetCopy.match(/<li>/g) || []).length, 1, 'What’s new: one line');
    t.includes(sheetCopy, '<li><strong>Old jobs move to the cloud by themselves.</strong>', '…Old jobs move to the cloud');
    t.includes(sheetCopy, 'Turn it off in Settings &rarr; Phone Storage.</li>', '…and where to turn it off');
    const help = read('render-help.js');
    const x = help.indexOf('<p><strong>V174</strong>'), y = help.indexOf('<p><strong>V173</strong>'), z = help.indexOf('<p><strong>V172</strong>');
    t.ok(x > -1 && y > x && z > y, 'About: V174, V173, V172');
    t.eq((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).length, 3, 'About: three versions');
    t.excludes(help, '<p><strong>V171</strong>', 'V171 rolled off');
    t.includes(help, 'Old jobs move to the cloud by themselves: signed in, finished jobs', 'About: V174’s line');
    t.includes(help, 'Recently deleted: a job deleted from the cloud waits there for 30 days', 'About: V172’s line, the oldest');
    t.includes(read('drift.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'drift.js carries the copyright');
  });
};
