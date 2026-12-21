/* PATGo harness — group 132: V187, teammates' jobs at the same site.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R96 (20 Dec, Peter — 1A 2A 3A 4A 5A 6A, the defaults).

     132a  the line: who gets it, what is read and when, what it says (1A 2A 5A 6A).
     132b  a number on both jobs is said; damaged answers dropped; drawn in place, never for another job.
     132c  opening one: the look-only sheet, read through site_also_job — nothing to change, no photos (2A 3A).
     132d  the switch: Business → Rules, on to start; off, nothing is read; an older cloud said (4A).
     132e  the SQL: in step with schema.sql, matched on the job's place, never the job table; isolation 50a.
     132f  release V187: one SQL file, one new script; optional.

   ⚠ The database's side was proved in a real Postgres 16 with a Supabase stand-in: the whole
   schema.sql twice; V186's schema + the migration twice; 29 scenario checks each way; sixteen
   broken copies, all caught; isolation 50a. */

'use strict';

const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp, withSession, withItem } = require('../fixture');
const K = require('./103-v164.js').kit;
const { O, ED, TOM, BIG, ONE, until, json } = K;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const html = (app) => app.doc.getElementById('app').innerHTML;
const el = (app, id) => app.doc.getElementById(id);
const sheet = (app) => { const b = el(app, 'cloud-look-body'), n = el(app, 'cloud-look-note'); return (b ? b.innerHTML : '') + (n ? n.innerHTML : '') + app.run('document.body.children.map(c => c.innerHTML).join("")'); };
const today = () => { const d = new Date(); return d.toISOString().slice(0, 10); };
const LEFT = 'deadbeef-0000-4000-8000-000000000001';
const ROWS = () => [
  { u: ED, id: 'job-e', who: 'Eddie', date: today(), items: 4, fails: 1, locked: false, assets: ['BT-0200', 'BT-0201', 'BT-0202', 'BT-0650', 'Bt-0101'] },
  { u: LEFT, id: 'job-l', who: 'Lou', date: '2026-12-10', items: 1, fails: 0, locked: true, assets: ['BT-0700'] },
];
const PLANS = () => [{ who: 'Tom', on: '2026-12-22' }];

// 103's team and cloud, answering the two V187 calls and the rules.
function cloud() {
  const srv = K.cloud();
  srv.also = { rows: ROWS(), plans: PLANS() }; srv.fail = {}; srv.asked = []; srv.rules = []; srv.saves = []; srv.old = false;
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const p = String(url).split('?')[0].replace(/^https:\/\/[^/]+/, '');
    const fn = (/^\/rest\/v1\/rpc\/(site_also(?:_job)?|rules_save|business_rules)$/.exec(p) || [])[1];
    if (!fn) return base(url, init);
    const b = JSON.parse(init.body || '{}');
    if (fn === 'business_rules') return json({ stamp: 'r' + srv.rules.length, rows: srv.rules });
    if (fn === 'rules_save') {
      srv.saves.push(b);
      const d = Object.assign({}, b.doc); if (srv.old) delete d.also;
      const row = { o: b.o, d, r: srv.saves.length, b: 'Olive', a: '2026-12-20T20:00:00+00:00' };
      srv.rules = [row];
      return json({ changed: false, row });
    }
    srv.asked.push({ fn, b });
    const f = srv.fail[fn];
    if (f === 'nosql') return json({ code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache`, details: null, hint: null }, 404);
    if (f === 'dead') throw new TypeError('Failed to fetch');
    if (f) return json({ code: 'P0001', message: f, details: null, hint: null }, 400);
    if (fn === 'site_also') return json(srv.also);
    return json({ doc: { site: 'Acme Ltd — Unit 4', date: today(), engineer: 'Eddie', locked: true, certNo: '',
      items: [{ id: 'i1', assetNo: 'BT-0200', itemType: 'Kettle', location: 'Kitchen', result: 'fail', notes: 'Cracked' }, { id: 'i2', assetNo: 'BT-0201', itemType: 'Lamp', result: 'pass' }] }, org: BIG });
  };
  srv.said = (fn) => srv.asked.filter(c => c.fn === fn).map(c => c.b);
  return srv;
}
// Olive's phone (Owner of Big Co, three people), with one job at Acme Ltd — Unit 4 on the Overview.
function phone(srv, list, o) {
  const app = K.phone(srv || cloud(), list);
  const s = withSession(app, Object.assign({ client: 'Acme Ltd', site: 'Unit 4' }, o));
  withItem(app, { assetNo: 'BT-0101' }); withItem(app, { assetNo: 'BT-0102' });
  app.stop();
  app.run(`localStorage.setItem('pat:rules', ${J(J({ u: O.id, stamp: '', rows: [] }))})`);   // the rules as read (none)
  app.run("state.view = 'overview'; render()");
  app.job = s.id;
  return app;
}
// The line as filled in place (the read landing), else as the page drew it (the stand-in DOM keeps
// no inner markup for an element made by a render).
const line = (app) => {
  const e = el(app, 'also-line');
  if (e && !e.hidden && e.innerHTML) return e.innerHTML;
  const h = html(app), i = h.indexOf('id="also-line"');
  if (i < 0) return '';
  const o = h.indexOf('>', i);
  return / hidden$/.test(h.slice(i, o)) ? '' : h.slice(o + 1, h.indexOf('</div>', o));
};
const landed = (app) => until(() => app.run('!!(_also && !_also.busy)'));

module.exports = async function () {
  /* ------------------------------------------------------------------ 132a */
  await t.group('132a — the line: who gets it, what is read and when, what it says (1A 2A 5A 6A)', async () => {
    const srv = cloud(), app = phone(srv);
    t.includes(html(app), 'id="also-line"', 'a team job with a place: the box is there at once (render stays synchronous)');
    await landed(app);
    t.eq(J(srv.said('site_also')), J([{ o: BIG, mine: app.job }]), 'one read, for this job in its business');
    const h = line(app);
    t.includes(h, 'Also here', 'filled in where it was'); t.includes(h, '>Eddie</button>', 'a teammate, by name, to tap');
    t.includes(h, ', 4 items · <span class="fail-text">1 fail</span>', '…with their items and fails');
    t.includes(h, 'BT-0200 to BT-0202, BT-0650', '5A: their runs of asset numbers, as the combined certificate writes them');
    t.includes(h, '>Lou</button>', 'a leaver’s job too (the cloud names them)'); t.includes(h, '1 item · locked · ' + app.run("formatDate('2026-12-10')"), '…locked, and its day when not today');
    t.excludes(h.slice(h.indexOf('Eddie'), h.indexOf('Lou')), app.run(`formatDate(${J(today())})`), '…today’s says no day');
    t.includes(h, 'Tom: planned, not started · ' + app.run("formatDate('2026-12-22')"), '6A: a job planned there, not started');
    t.includes(h, 'Nothing is kept on this phone', 'says it’s a look');
    app.run("render(); state.view = 'sessions'; render(); state.view = 'overview'; render()"); await tick(3);
    t.eq(srv.said('site_also').length, 1, 'shown again within ten minutes: not read again'); t.includes(line(app), 'Eddie', '…drawn from what was read');
    app.run('_also.at -= 11 * 60 * 1000; render()'); await landed(app);
    t.eq(srv.said('site_also').length, 2, 'ten minutes on: read again');
    app.run("activeSession().site = 'Acme Ltd — Unit 5'; render()"); await landed(app);
    t.eq(srv.said('site_also').length, 3, 'the job’s place changed: read again, for the new place');
    // who never gets it
    const none = async (why, a, run) => {
      await tick(3); if (run) a.run(run);
      const n0 = a.srv.said('site_also').length;
      a.run('_also = null; render()'); await tick(3);
      t.eq(J([a.srv.said('site_also').length - n0, html(a).includes('id="also-line"')]), J([0, false]), why);
    };
    await none('a business of one: nothing', phone(cloud()), `localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: Date.now(), list: [{ id: BIG, name: 'Big Co', role: 'owner', def: true, n: 1 }] }))})`);
    await none('a job with no client or site: nothing', phone(cloud()), "activeSession().site = '  '");
    await none('no signal: nothing read', phone(cloud()), 'navigator.onLine = false');
    await none('signed out: nothing', phone(cloud()), 'cloudUserId = () => ""');
    await none('the example job: never', phone(cloud()), 'activeSession()[DEMO_SESSION_FLAG] = true');
    await none('a tutorial: never', phone(cloud()), '_tut = { st: {} }');
    const sel = phone(cloud()); await landed(sel); sel.run('state.selectionMode = true; render()');
    t.excludes(html(sel), 'id="also-line"', 'not while ticking items');
    // nothing to say: the box stays hidden
    const q = cloud(); q.also = { rows: [], plans: [] };
    const e = phone(q); await landed(e);
    t.eq(J([e.run('document.getElementById("also-line").hidden'), line(e)]), J([true, '']), 'nobody else there: nothing shown');
  });

  /* ------------------------------------------------------------------ 132b */
  await t.group('132b — a number on both is said; damaged answers dropped; drawn only for its own job', async () => {
    const app = phone(); await landed(app);
    t.includes(line(app), 'On a teammate’s job here too: BT-0101', '5A: one of my numbers on a teammate’s job, capitals aside: said straight away');
    t.excludes(line(app), 'BT-0102,', '…only the one that is');
    const srv = cloud();
    srv.also = { rows: [null, 'x', { u: 'not-an-id', id: 'j' }, { u: ED, id: '', who: 'E' }, { u: ED, id: 'ok', who: '<b>Ed</b>', date: 'soon', items: -3, fails: 'many', locked: 'yes', assets: ['A1', 5, null, '  ', { x: 1 }] }],
      plans: [null, { who: '' }, { who: 'Tom', on: 'tomorrow' }] };
    const bad = phone(srv); await landed(bad);
    t.eq(bad.run('JSON.stringify(_also.data)'), J({ rows: [{ u: ED, id: 'ok', who: '<b>Ed</b>', date: '', items: 0, fails: 0, locked: false, assets: ['A1', '5'] }], plans: [{ who: 'Someone', on: '' }, { who: 'Tom', on: '' }] }),
      'anything PATGo didn’t make is dropped or put in its own shape');
    t.includes(line(bad), '>&lt;b&gt;Ed&lt;/b&gt;</button>', 'a name reaches the screen only as text');
    // refused or unanswered: no line, no toast, no sheet
    for (const f of ['patgo_also_off', 'patgo_also_nojob', 'dead', 'nosql']) {
      const s = cloud(); s.fail.site_also = f;
      const a = phone(s); await landed(a);
      t.eq(J([line(a), a.toasts.length]), J(['', 0]), `${f}: nothing shown, nothing said`);
    }
    const s = cloud(); s.fail.site_also = 'patgo_also_nojob';
    const a = phone(s); await landed(a);
    a.run('render()'); await tick(2); t.eq(s.said('site_also').length, 1, 'not in the cloud yet: not asked again at once');
    a.run('_also.at -= 61 * 1000; render()'); await landed(a);
    t.eq(s.said('site_also').length, 2, '…but after a minute (its first sync will have sent it)');
    // the answer lands after the person has moved on
    const slow = cloud(); let open; const gate = new Promise(r => { open = r; });
    const base = slow.fetchImpl; slow.fetchImpl = async (u, i) => { if (/site_also$/.test(String(u).split('?')[0])) await gate; return base(u, i); };
    const m = phone(slow); m.run("setView('sessions')"); open(); await landed(m);
    t.excludes(html(m), 'Also here', 'landed after leaving the job: never drawn on another screen');
    // an older read landing after a newer one (the place changed meanwhile) is let go
    const two = cloud(); let first; const held = new Promise(r => { first = r; }); let calls = 0;
    const b2 = two.fetchImpl; two.fetchImpl = async (u, i) => { if (/site_also$/.test(String(u).split('?')[0]) && ++calls === 1) { await held; two.also = { rows: [Object.assign(ROWS()[0], { who: 'Stale' })], plans: [] }; } return b2(u, i); };
    const w = phone(two); w.run("activeSession().site = 'Acme Ltd — Unit 5'; render()"); await landed(w);
    two.also = { rows: ROWS(), plans: [] }; first(); await tick(5);
    t.eq(J([w.run('_also.data.rows[0].who'), line(w).includes('Stale')]), J(['Eddie', false]), '…the newer place’s answer stands');
  });

  /* ------------------------------------------------------------------ 132c */
  await t.group('132c — opening one: the look-only sheet, read through site_also_job (2A 3A)', async () => {
    const srv = cloud(), app = phone(srv); await landed(app);
    K.tap(app, 'also-open', 0);
    await until(() => app.run('!!(state.cloudLook && !state.cloudLook.loading)'));
    t.eq(J(srv.said('site_also_job')), J([{ o: BIG, mine: app.job, holder: ED, job: 'job-e' }]), 'read by the place of MY job: the cloud checks it again');
    t.eq(srv.calls.filter(c => c.path === '/rest/v1/sessions').length, 0, '…never the job table');
    const sh = sheet(app);
    t.includes(sh, 'Look only', 'the office’s look-only sheet'); t.includes(sh, 'By <strong>Eddie</strong>', 'whose it is');
    t.includes(sh, 'Cracked', 'items and results'); t.includes(sh, '2 items · <span class="fail-text">1 fail</span>', '…counted');
    t.excludes(sh, 'cloud-fix-btn', 'nothing to correct — even for the Owner'); t.excludes(sh, 'cloud-cert-btn', '…no certificate');
    t.excludes(sh, 'cloud-bin-btn', '…no delete'); t.excludes(sh, 'cloud-look-bring', '…nothing to bring onto this phone');
    t.excludes(sh, 'Show photos', '3A: no photos');
    t.eq(app.run('state.cloudLook.from'), 'also', '(a look of its own kind)');
    app.run('cloudLookClose()'); t.eq(app.run('state.cloudLook'), null, 'closed: gone from memory');
    srv.fail.site_also_job = 'patgo_also_gone';
    K.tap(app, 'also-open', 0); await until(() => app.run('!!(state.cloudLook && !state.cloudLook.loading)'));
    t.includes(sheet(app), 'isn’t in the cloud any more', 'gone since: said'); app.run('cloudLookClose()');
    srv.fail.site_also_job = 'patgo_also_off';
    K.tap(app, 'also-open', 0); await until(() => app.run('!!(state.cloudLook && !state.cloudLook.loading)'));
    t.includes(sheet(app), 'switched off seeing teammates’ jobs', 'switched off since: said'); app.run('cloudLookClose()');
    app.run('navigator.onLine = false'); K.tap(app, 'also-open', 0); await tick(2);
    t.includes(sheet(app), 'No signal', 'no signal: said'); app.run('cloudLookClose(); navigator.onLine = true');
    const n = srv.said('site_also_job').length;
    K.tap(app, 'also-open', 9); await tick(2); t.eq(J([srv.said('site_also_job').length, app.run('state.cloudLook')]), J([n, null]), 'a name that isn’t there: nothing');
  });

  /* ------------------------------------------------------------------ 132d */
  await t.group('132d — the switch: Business → Rules, on to start; off, nothing is read (4A)', async () => {
    const srv = cloud(), app = phone(srv);
    app.run(`rulesOpen(${J(BIG)})`);
    let h = html(app);
    t.ok(/id="rules-also"[^>]* checked/.test(h), 'on to start'); t.includes(h, 'See teammates’ jobs at the same site', 'named plainly');
    t.includes(h, 'in the last 30 days, look only, no photos', '…and what it means');
    app.run(`CHANGE_ACTIONS['rules-set'](false, { dataset: { arg: 'also' } })`); await until(() => !app.state().rulesUI.busy); app.stop();
    t.eq(J(srv.saves.map(b => [b.o, b.doc.also, b.doc.simple, b.doc.readings])), J([[BIG, false, false, false]]), 'one tap: off, the rest as they were');
    h = html(app); t.ok(!/id="rules-also"[^>]* checked/.test(h) && h.includes('Off — nobody sees anyone else’s jobs'), '…and says so');
    t.includes(app.run(`rulesBizHTML(businessList()[0], 0)`), 'Teammates’ jobs at the same site: off', 'the Business page says it’s off');
    t.eq(app.run(`rulesOf(${J(BIG)})`), null, 'not a rule: nothing is asked for');
    const n0 = srv.said('site_also').length;
    app.run("state.view = 'overview'; _also = null; render()"); await tick(3);
    t.eq(J([srv.said('site_also').length - n0, html(app).includes('id="also-line"')]), J([0, false]), 'off: nothing read, no line');
    app.run(`rulesOpen(${J(BIG)})`); app.run(`CHANGE_ACTIONS['rules-set'](true, { dataset: { arg: 'also' } })`); await until(() => !app.state().rulesUI.busy);
    t.eq(srv.saves[1].doc.also, true, 'back on');
    t.eq(app.run('_rulesDoc({}).also + "," + _rulesDoc({ also: false }).also + "," + _rulesDoc({ also: "no" }).also'), 'true,false,true', 'only false switches it off, as the cloud says');
    const old = cloud(); old.old = true;
    const b = phone(old); b.run(`rulesOpen(${J(BIG)})`); b.run(`CHANGE_ACTIONS['rules-set'](false, { dataset: { arg: 'also' } })`); await until(() => !b.state().rulesUI.busy);
    t.includes(b.toasts.join(' '), 'the V187 database update', 'a cloud without V187’s SQL: said, not shown as off');
    const eng = phone(cloud());
    eng.run(`localStorage.setItem('pat:businesses', ${J(J({ u: O.id, at: Date.now(), list: [{ id: BIG, name: 'Big Co', role: 'engineer', def: true, n: 3 }] }))}); rulesOpen(${J(BIG)})`); t.ok(/id="rules-also"[^>]* disabled/.test(html(eng)), 'an Engineer can’t change it');
  });

  /* ------------------------------------------------------------------ 132e */
  await t.group('132e — the SQL: in step, matched on the job’s place, never the job table; isolation 50a', async () => {
    const mig = read('supabase/v187-teammates-site.sql'), end = '-- ================================================================ end V187\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V187\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 8000 && read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets the SQL byte for byte, as schema.sql’s last section');
    for (let k = 1; k <= 7; k++) t.ok(new RegExp('^select ' + k + ", '", 'm').test(mig), `self-check V${k}`);
    t.includes(read('supabase/isolation-test.sql'), "array['50a|", 'isolation 50a');
    t.includes(block, "if o is null or public.my_role(o) is null then raise exception 'patgo_also_not_allowed'", 'a member of the business, asked before any job is read');
    t.includes(block, 'where x.user_id = auth.uid() and x.id = mine', '"the same site" is the site of a job the caller holds');
    t.includes(block, "public._site_key(x.doc ->> 'site') = k", '1A: the job’s one-line place (Client — Site), as the combined certificate matches it');
    t.includes(block, "public._site_key(btrim(a.client) || ' — ' || btrim(a.site)) = k", '6A: a planned job’s place as the job will say it');
    t.includes(read('clients.js'), "if (c && s) return `${c} — ${s}`;", '…which is how the phone writes it (composeSiteSnapshot)');
    t.includes(block, "- 30, 'YYYY-MM-DD')", '1A: the last 30 days'); t.includes(block, "x.doc - 'sig' - 'given'", 'never the signature or the office’s note');
    t.excludes(block, 'create policy', 'no read rule loosened'); t.excludes(block, 'public.photos', '3A: nothing about photos');
    t.includes(block, "'also',     (d -> 'also') is distinct from 'false'::jsonb", '4A: on unless switched off — as the phone reads it');
    t.includes(block, "if not body ? 'also' and r.doc ? 'also'", '⚠ an older phone saving the rules doesn’t switch it back on');
    t.includes(block, "if not body ? 'simple' and r.doc ? 'simple'", '…and V181’s keys still kept (rules_save re-made whole)');
    t.includes(block, 'unnest(array[\'cert\',\'reports\',\'csv\',\'import\',\'clients\',\'retest\',\'lists\',\'words\',\'setup\',\'delete\',\'copy\',\'renumber\',\'calc\'])', '…and V181’s list');
    t.includes(read('supabase/v187-teammates-site.sql'), 'Run supabase/v181-simpler-mode.sql, v183-combined-certificates.sql and v185-give-out-jobs.sql first', 'needs what it builds on');
  });

  /* ------------------------------------------------------------------ 132f */
  await t.group('132f — release V187: one SQL file, one new script; optional', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V187V187', 'APP_VERSION, and What’s new rolled (a feature release)');
    const sw = read('sw.js'), idx = read('index.html'), at = (f) => idx.indexOf(`src="${f}"`);
    t.includes(sw, "const CACHE_VERSION = 'pat-v187';", 'cache key pat-v187');
    t.includes(sw, "  './also.js',           // V187", 'also.js precached');
    t.ok(at('also.js') > at('assign.js') && at('also.js') > at('combine.js') && at('also.js') < at('dispatch.js'), 'loaded after assign.js and combine.js, before dispatch.js');
    t.eq((idx.match(/<script src="[a-z0-9-]+\.js"/g) || []).length, (sw.match(/^ {2}'\.\/[a-z0-9-]+\.js',/gm) || []).length, 'index.html and the precache list agree');
    const core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>See who else has been at this site.</strong>', '…this one'); t.includes(copy, 'Tap a name to look at their job.</li>', '…to its end');
    const help = read('render-help.js');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map(x => x.slice(11, 15))), J(['V187', 'V186', 'V185']), 'About: three versions');
    t.includes(help, 'says who else has been at the same client and site', 'About: V187’s line');
    t.includes(read('also.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'also.js: copyright');
    // optional: without also.js, the Overview and the look are V186's
    const app = K.phone(cloud());
    withSession(app, { client: 'Acme Ltd', site: 'Unit 4' }); withItem(app, {}); app.stop();
    app.run('alsoOverviewHTML = undefined; alsoOpen = undefined; alsoReadJob = undefined');
    app.run("state.view = 'overview'; render()");
    t.ok(html(app).includes('screen') && !html(app).includes('also-line'), 'without also.js: the Overview as before');
    t.eq(app.run("(() => { try { ACTIONS['also-open']('0'); return 'quiet'; } catch (e) { return String(e); } })()"), 'quiet', '…and a stray tap does nothing, without an error');
    t.eq(app.run('state.cloudLook || null'), null, '…nothing opened');
  });
};

module.exports.kit = { cloud, phone, line, landed };
