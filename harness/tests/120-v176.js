/* PATGo harness — group 120: V176, one shared client and site list per business.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R87 (16 Dec, Peter — 0A 1A 2A 3A 4A 5A 6A 7A, the defaults). Olive (103's
   stand-in) is in Big Co (her main), Other Co and One Ltd (a business of one). The
   cloud here is a small copy of the V176 functions' rules; the rules themselves are
   the SQL's (120g), proved in a real Postgres 16 with a Supabase stand-in (the whole
   schema.sql twice; V175's schema + the migration; 36 scenario checks each way; ten
   broken copies each caught; isolation 39a–39c).

     120a  WHOSE LIST (2A 4A). Nothing shared → New job offers the person's own list
           exactly as before. On → that business's only, following For:, in place.
           Never read (no V176 SQL), or a business of one: nothing new anywhere.
     120b  ADDING BY STARTING A JOB (1A). A place on the list: linked, nothing sent.
           A new one: on the phone's list now, sent once, exactly the call, the own
           list untouched; no signal → kept and sent later; already there in the
           cloud → the job's link follows; refused → not asked again.
     120c  NOTES (5A). Through the job's own sheet: shared words, who and when; no
           signal; changed by someone else first → both kept; typed again while
           sending → nothing lost; too long together → held, never cut; a site gone
           → said.
     120d  LEAVING (6A). Out of a business: nothing of its list shows, and it is off
           the phone as soon as the businesses are read — even if nothing else is.
     120e  THE PAGE (1A 7A). A manager adds, renames, moves, removes; an Engineer
           has notes only; a refusal leaves the sheet and what was typed; a rename
           changes no job, and the job still finds its notes.
     120f  SHARING (3A). Only the Owner; nothing ticked; counted in place; exactly
           what was ticked goes, with notes; the own list untouched.
     120g  the SQL in step (schema.sql's last section); N1–N6; isolation 39a–39c.
     120h  safe: junk from the cloud or the store; names as text; another account's
           list never shown; never in a backup; the bug report hides the names;
           reset; without places.js or business.js.
     120i  the other ways a job is made or named: Duplicate, Move to a new job, Job
           settings, an import, Rebuild, the first-run seed.
     120j  release: V176; cache pat-v176; What's new one line; About V176 / V175 /
           V174; places.js wired in. */

'use strict';

const fs   = require('fs');
const path = require('path');
const t    = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const K = require('./103-v164.js').kit;
const { O, ED, BIG, TWO, ONE, tap, until, json } = K;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const id = (n) => `c0c0c0c0-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ACME = id(1), UNIT1 = id(2), UNIT2 = id(3), LOOSE = id(4), BETA = id(5);
const AT = '2026-12-14T09:00:00.123456+00:00';
const norm = (v) => String(v || '').replace(/\s+/g, ' ').trim();
const key = (v) => norm(v).toLowerCase();

const ROWS = () => [
  { o: BIG, id: ACME, k: 'c', n: 'Acme Ltd' },
  { o: BIG, id: BETA, k: 'c', n: 'Beta Co' },
  { o: BIG, id: UNIT1, k: 's', c: ACME, n: 'Unit 1', t: 'Door 1234', b: 'Eddie', a: AT },
  { o: BIG, id: UNIT2, k: 's', c: ACME, n: 'Unit 2' },
  { o: BIG, id: LOOSE, k: 's', n: 'Loose Site' },
];

function cloud(rows, role) {
  const srv = K.cloud();
  srv.rows = rows || ROWS();
  srv.role = role || 'owner';
  srv.businesses = [{ id: BIG, name: 'Big Co', role: srv.role, is_default: true, members: 3 },
    { id: TWO, name: 'Other Co', role: 'engineer', is_default: false, members: 5 },
    { id: ONE, name: 'One Ltd', role: 'owner', is_default: false, members: 1 }];
  srv.rpc = []; srv.refuse = {}; srv.noSql = false; srv.hold = null; srv.n = 100;
  const base = srv.fetchImpl;
  const no = (code) => json({ code: 'P0001', message: 'patgo_place_' + code, details: null, hint: null }, 400);
  const put = (o, k, c, n, want) => {
    const hit = srv.rows.find(r => r.o === o && r.k === k && (r.c || null) === (c || null) && key(r.n) === key(n));
    if (hit) return hit.id;
    const r = { o, id: want || id(++srv.n), k, n: norm(n) };
    if (c) r.c = c;
    srv.rows.push(r);
    return r.id;
  };
  srv.fetchImpl = async (url, init = {}) => {
    const p = String(url).split('?')[0].replace(/^https:\/\/[^/]+/, '');
    if (p === '/rest/v1/rpc/my_businesses') return json(srv.businesses);
    const m = /^\/rest\/v1\/rpc\/(business_places|place_add|place_notes|place_edit|place_remove|places_share)$/.exec(p);
    if (!m) return base(url, init);
    let b = null; try { b = init.body ? JSON.parse(init.body) : null; } catch { b = null; }
    const fn = m[1];
    srv.rpc.push({ fn, body: b });
    if (srv.hold) await srv.hold;
    if (srv.noSql) return json({ code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache`, details: null, hint: null }, 404);
    if (srv.refuse[fn]) return no(srv.refuse[fn]);
    if (b && srv.planOver && b.o === srv.planOver) return no('plan');
    if (fn === 'business_places') return json(srv.rows.filter(r => srv.businesses.some(x => x.id === r.o) || r.junk));
    if (fn === 'place_add') {
      const c = key(b.client) ? put(b.o, 'c', null, b.client, b.cid) : null;
      const s = key(b.site) ? put(b.o, 's', c, b.site, b.sid) : null;
      return json({ client: c, site: s });
    }
    const r = srv.rows.find(x => x.id === b.place);
    if (fn === 'place_notes') {
      if (!r) return no('gone');
      if ((r.t || '') !== b.notes && (r.t || '') !== (b.was || '')) return json({ changed: true, notes: r.t || '', by: r.b || '', at: r.a || null });
      r.t = b.notes; r.b = 'Olive'; r.a = AT;
      return json({ changed: false, notes: r.t, by: r.b, at: r.a });
    }
    if (fn === 'place_edit') { if (!r) return no('gone'); r.n = norm(b.name); if (r.k === 's') { if (b.parent) r.c = b.parent; else delete r.c; } return json(true); }
    if (fn === 'place_remove') { srv.rows = srv.rows.filter(x => x.id !== b.place && x.c !== b.place); return json(1); }
    if (fn === 'places_share') {
      for (const c of b.list) { const cid = key(c.name) ? put(b.o, 'c', null, c.name) : null;
        for (const s of c.sites) { const sid = put(b.o, 's', cid, s.name); const x = srv.rows.find(y => y.id === sid); if (s.notes && !x.t) { x.t = s.notes; x.b = 'Olive'; x.a = AT; } } }
      return json({ added: 1 });
    }
    return json(null);
  };
  return srv;
}
const calls = (srv, fn) => srv.rpc.filter(c => c.fn === fn);
const stored = (app) => JSON.parse(app.run("localStorage.getItem('pat:places')") || 'null');
// Olive's phone, the businesses and the shared lists read once.
async function phone(srv, read1 = true) {
  const app = K.phone(srv, srv.businesses.map(b => ({ id: b.id, name: b.name, role: b.role, def: b.is_default, n: b.members })));
  app.run(`state.clients = [{ id: 'client_1', name: 'My Private Customer' }, { id: 'client_2', name: 'Zed Farm' }];
    state.sites = [{ id: 'site_1', clientId: 'client_1', name: 'Her House', notes: 'Key under pot' }, { id: 'site_2', clientId: 'client_2', name: 'Barn' }, { id: 'site_3', clientId: '', name: 'Own Loose' }];`);
  if (read1) await readAll(app);
  return app;
}
async function readAll(app) { await app.run(`_bizClient().then((c) => businessRead(c, ${J(O.id)}))`); await tick(2); app.stop(); }
const sendNow = async (app) => { await app.run(`_bizClient().then((c) => placesSend(c, ${J(O.id)}))`); app.stop(); };
const online = (app, on) => app.run(`navigator.onLine = ${on}`);
function newForm(app, biz, client, site) {
  app.run(`state.view = 'sessions'; state.newForm = { name: '', site: ${J(site || '')}, engineer: 'Olive', prefix: '', startNo: '1', show: true, clientId: ${J(client || '')}, siteId: '', businessId: ${J(biz)} };`);
}
function startJob(app, biz, client, site) {
  newForm(app, biz, client, site);
  app.fn('createSession')(); app.stop();
  return app.state().sessions[0];
}
const own = (app) => J([app.state().clients, app.state().sites]);
const change = (app, action, value, extra) => app.run(`CHANGE_ACTIONS[${J(action)}](${J(value)}, ${J(extra || {})})`);
const input = (app, action, value) => app.run(`INPUT_ACTIONS[${J(action)}](${J(value)})`);
const page = (app) => { app.run("state.view = 'settingsClients'"); return app.fn('renderSettingsClients')(); };
const sheetText = (app) => { const s = app.doc.querySelectorAll('.bulk-sheet'); return s.length ? s[s.length - 1].innerHTML : ''; };

module.exports = async function () {
  /* ------------------------------------------------------------------ 120a */
  await t.group('120a — whose list: the own one until a business’s is on; then that business’s only, following For: (2A 4A)', async () => {
    const off = await phone(cloud([]));
    newForm(off, BIG);
    t.eq(J(off.fn('computeNfClientSuggestions')('')), J(['My Private Customer', 'Zed Farm']), 'nothing shared: my own clients, as before');
    t.includes(off.fn('placesFormHint')(), 'pick from your saved list', '…and the old words');

    const app = await phone(cloud());
    newForm(app, BIG);
    t.eq(J(app.fn('computeNfClientSuggestions')('')), J(['Acme Ltd', 'Beta Co']), 'on: Big Co’s clients only, none of mine');
    t.eq(J(app.fn('computeNfClientSuggestions')(' bet ')), J(['Beta Co']), '…filtered as typed');
    t.eq(J(app.fn('computeNfSiteSuggestions')('')), J(['Loose Site', 'Unit 1', 'Unit 2']), 'no client yet: every shared site');
    newForm(app, BIG, 'ACME  ltd');
    t.eq(J(app.fn('computeNfSiteSuggestions')('')), J(['Unit 1', 'Unit 2']), 'a shared client typed: its sites only');
    newForm(app, BIG, 'acme ltd', 'unit 1');
    t.includes(app.fn('nfSiteNotesHTML')(), 'Door 1234', 'the shared site notes on arrival');
    newForm(app, BIG, 'Zed Farm', 'Barn');
    t.eq(app.fn('nfSiteNotesHTML')(), '', 'my own site with no notes: nothing');
    newForm(app, BIG, 'My Private Customer', 'Her House');
    t.includes(app.fn('nfSiteNotesHTML')(), 'Key under pot', 'a site only I have a note for still shows it');

    newForm(app, BIG);
    app.run('render()');
    t.includes(app.doc.getElementById('nf-place-hint').textContent || app.fn('placesFormHint')(), 'Big Co’s shared list', 'the form says whose list');
    const before = app.run('window.__r = 0; const _r0 = render; render = function () { window.__r++; return _r0.apply(this, arguments); }; 1');
    t.eq(before, 1, 'counting paints');
    app.run("state.nfSuggestions = ['Acme Ltd']; state.showNfSuggestions = true;");
    change(app, 'nf-business', ONE);
    t.eq(app.run('window.__r'), 0, 'For: changed without a repaint (MAP rule 3)');
    t.eq(app.state().showNfSuggestions, false, '…the old business’s suggestions put away');
    t.includes(app.doc.getElementById('nf-place-hint').textContent, 'pick from your saved list', '…and the words follow');
    t.eq(J(app.fn('computeNfClientSuggestions')('')), J(['My Private Customer', 'Zed Farm']), 'my own business: my own list');

    // who is offered one at all (2A)
    t.eq(J(app.run('placesBusinesses().map(b => b.id)')), J([BIG]), 'a list for Big Co only: not the business of one, nor an empty one where I’m an Engineer');
    const none = cloud(); none.noSql = true;
    const old = await phone(none);
    t.eq(J(old.run('placesBusinesses().length')), '0', 'no V176 SQL: nothing offered');
    t.eq(old.fn('placesPickerHTML')(), '', '…no picker');
    t.excludes(page(old), 'places-', '…the Clients page as it was');
    newForm(old, BIG);
    t.eq(J(old.fn('computeNfClientSuggestions')('')), J(['My Private Customer', 'Zed Farm']), '…New job as it was');
  });

  /* ------------------------------------------------------------------ 120b */
  await t.group('120b — starting a job: on the list → linked, nothing sent; new → added for everyone, once, never to my own list (1A)', async () => {
    const srv = cloud();
    const app = await phone(srv);
    const mine = own(app);
    let j = startJob(app, BIG, 'acme ltd', 'UNIT 2');
    t.eq(J([j.clientId, j.siteId, j.site]), J([ACME, UNIT2, 'acme ltd — UNIT 2']), 'a place on the list: the job linked to it, its text as typed');
    t.eq(stored(app).q.length, 0, '…nothing owed');

    online(app, false);
    j = startJob(app, BIG, 'Acme Ltd', 'Unit 7');
    t.eq(j.clientId, ACME, 'a new site of a shared client: the client linked');
    t.ok(/^[0-9a-f-]{36}$/.test(j.siteId), '…the site with an id of this phone’s own');
    t.ok(app.run(`placesOf(${J(BIG)}).sites.some(s => s.name === 'Unit 7' && s.clientId === ${J(ACME)} && s.waiting)`), '…on this phone’s list at once, no signal needed');
    const j2 = startJob(app, BIG, 'Acme Ltd', 'unit 7');
    t.eq(j2.siteId, j.siteId, 'the same place again: the same one');
    t.eq(stored(app).q.length, 1, '…and owed once');
    const lone = startJob(app, BIG, '', 'Yard');
    t.eq(lone.clientId, '', 'a site alone: no client');
    t.eq(own(app), mine, 'my own clients and sites never touched');
    t.eq(calls(srv, 'place_add').length, 0, 'no signal: nothing sent');

    online(app, true);
    app.run('_bizReadOwed = false');
    await app.run(`_bizClient().then((c) => businessMaybeRead(c, ${J(O.id)}))`);
    t.eq(J(calls(srv, 'place_add').map(c => c.body)), J([{ o: BIG, client: 'Acme Ltd', site: 'Unit 7', cid: ACME, sid: j.siteId },
      { o: BIG, client: '', site: 'Yard', cid: null, sid: lone.siteId }]), 'the next run with a signal sends exactly those, in order');
    t.eq(stored(app).q.length, 0, '…nothing owed after');
    t.ok(app.run(`placesOf(${J(BIG)}).sites.some(s => s.name === 'Unit 7' && !s.waiting)`), '…and they are on the list');
    await readAll(app);
    t.eq(calls(srv, 'place_add').length, 2, 'never sent twice');

    // someone else added the same place first
    online(app, false);
    const k = startJob(app, BIG, 'Gamma', 'Dock');
    const was = [k.clientId, k.siteId];
    srv.rows.push({ o: BIG, id: id(50), k: 'c', n: 'gamma' }, { o: BIG, id: id(51), k: 's', c: id(50), n: 'dock' });
    online(app, true);
    await sendNow(app);
    const now = app.state().sessions.find(s => s.id === k.id);
    t.ok(was[0] !== id(50) && now.clientId === id(50) && now.siteId === id(51), 'already there in the cloud: the job’s link follows the cloud’s');
    t.eq(app.run(`placesOf(${J(BIG)}).clients.filter(c => c.name.toLowerCase() === 'gamma').length`), 1, '…listed once');

    // an ended plan waits; a real refusal is not asked again
    online(app, false); startJob(app, BIG, 'Delta', ''); online(app, true);
    srv.refuse.place_add = 'plan';
    await sendNow(app);
    t.eq(stored(app).q.length, 1, 'the plan has ended: it waits');
    srv.refuse = {};
    srv.planOver = BIG;
    srv.rows.push({ o: TWO, id: id(80), k: 'c', n: 'Other Client' });
    await readAll(app);
    online(app, false); const far = startJob(app, TWO, 'Other Client', 'Far Site'); online(app, true);
    await sendNow(app);
    t.ok(srv.rows.some(r => r.id === far.siteId && r.o === TWO), 'one business’s ended plan never holds up another’s');
    t.eq(stored(app).q.map(q => q.c).join(), 'Delta', '…whose own still waits');
    srv.planOver = '';
    srv.refuse.place_add = 'off';
    await sendNow(app);
    t.eq(stored(app).q.length, 0, 'refused for good: let go');
    t.ok(app.state().sessions.some(s => s.site === 'Delta'), '…the job itself untouched');

    // my own business: exactly as before
    const n = calls(srv, 'place_add').length;
    startJob(app, ONE, 'Newby', 'Shop');
    t.ok(app.state().clients.some(c => c.name === 'Newby') && app.state().sites.some(s => s.name === 'Shop'), 'a job for my own business: my own list, as before');
    t.eq(stored(app).q.length, 0, '…nothing shared');
    t.eq(calls(srv, 'place_add').length, n, '…nothing sent');
  });

  /* ------------------------------------------------------------------ 120c */
  await t.group('120c — site notes: everyone’s, who and when, kept with no signal, never lost when two people write (5A)', async () => {
    const srv = cloud(null, 'engineer');
    const app = await phone(srv);
    const j = startJob(app, BIG, 'Acme Ltd', 'Unit 1');
    app.run("state.view = 'overview'");
    let html = app.fn('renderOverview')();
    t.includes(html, 'Door 1234', 'the job shows the business’s note');
    t.includes(html, 'Last changed by Eddie · 14/12/2026', '…who and when');
    tap(app, 'site-notes-open');
    html = app.fn('renderOverview')();
    t.includes(html, 'Everyone in the business sees and can change these', 'the sheet says who sees it');
    t.excludes(html, 'Only for you', '…not “Only for you”');
    online(app, false);
    input(app, 'site-notes-text', 'Door 9999');
    tap(app, 'site-notes-save');
    t.eq(app.fn('siteNotesOf')(app.fn('siteForSession')(j)), 'Door 9999', 'saved with no signal');
    t.includes(app.fn('renderOverview')(), 'Your change goes to the business when there’s a signal', '…and says it is waiting');
    t.ok(app.toasts.includes('Site notes saved'), 'said');
    online(app, true);
    await sendNow(app);
    t.eq(J(calls(srv, 'place_notes').map(c => c.body)), J([{ o: BIG, place: UNIT1, notes: 'Door 9999', was: 'Door 1234' }]), 'sent once, saying what it was written over');
    t.includes(app.fn('renderOverview')(), 'Last changed by Olive', 'now by Olive');
    t.eq(stored(app).q.length, 0, 'nothing owed');

    // someone else changed it meanwhile
    const u1 = srv.rows.find(r => r.id === UNIT1);
    u1.t = 'Door 5555'; u1.b = 'Tom';
    app.run(`placesSetNotes(${J(BIG)}, ${J(UNIT1)}, 'Ask for Dave')`);
    await sendNow(app);
    t.eq(u1.t, 'Ask for Dave\n\n— Also, from Tom, 14/12/2026:\nDoor 5555', 'both kept in the cloud, theirs marked');
    t.ok(app.toasts.some(m => /^Tom changed the notes for Unit 1 too/.test(m)), '…and said');
    t.eq(stored(app).q.length, 0, '…settled in one run');

    // typed again while the first is on its way
    let go; srv.hold = new Promise(r => { go = r; });
    app.run(`placesSetNotes(${J(BIG)}, ${J(UNIT1)}, 'One')`);
    const p = sendNow(app);
    await until(() => calls(srv, 'place_notes').some(c => c.body.notes === 'One'));
    app.run(`placesSetNotes(${J(BIG)}, ${J(UNIT1)}, 'Two')`);
    srv.hold = null; go();
    await p;
    t.eq(u1.t, 'Two', 'the newer words win, with nothing of my own joined to them');

    // too long together
    u1.t = 'x'.repeat(1500); u1.b = 'Tom';
    app.run(`placesSetNotes(${J(BIG)}, ${J(UNIT1)}, ${J('y'.repeat(1000))})`);
    await sendNow(app);
    const q = stored(app).q;
    t.ok(q.length === 1 && q[0].hold && q[0].t.includes('x'.repeat(1500)) && q[0].t.includes('y'.repeat(1000)), 'too long together: held whole on this phone, nothing cut');
    t.eq(u1.t.length, 1500, '…theirs untouched in the cloud');
    t.ok(app.toasts.some(m => /too long to share/.test(m)), '…said');
    t.includes(app.fn('renderOverview')(), 'Too long to share', '…and shown on the job');
    const n = calls(srv, 'place_notes').length;
    await sendNow(app);
    t.eq(calls(srv, 'place_notes').length, n, 'held: not sent again by itself');
    t.eq(app.run('placesOwed()'), false, '…nor owed');
    app.run(`placesSetNotes(${J(BIG)}, ${J(UNIT1)}, 'Short now')`);
    await sendNow(app);
    t.eq(u1.t, 'Short now', 'shortened and saved: sent');

    // back to what it was → nothing to send; the site gone → said, never silent
    app.run(`placesSetNotes(${J(BIG)}, ${J(UNIT1)}, 'Z')`); app.run(`placesSetNotes(${J(BIG)}, ${J(UNIT1)}, 'Short now')`);
    t.eq(stored(app).q.length, 0, 'put back as it was: nothing owed');
    app.run(`placesSetNotes(${J(BIG)}, ${J(UNIT1)}, 'Late')`);
    srv.rows = srv.rows.filter(r => r.id !== UNIT1);
    await sendNow(app);
    t.ok(app.toasts.some(m => m === 'Your note for Unit 1 wasn’t shared — the site is no longer on the list.'), 'a removed site: the note isn’t dropped without a word');
    // a note for a place this phone added follows its id
    online(app, false);
    const g = startJob(app, BIG, 'Beta Co', 'Gate');
    app.run(`placesSetNotes(${J(BIG)}, ${J(g.siteId)}, 'Code 1')`);
    srv.rows.push({ o: BIG, id: id(60), k: 's', c: BETA, n: 'GATE' });
    online(app, true);
    await sendNow(app);
    t.eq(srv.rows.find(r => r.id === id(60)).t, 'Code 1', 'a note written before the place was sent reaches the right site');
  });

  /* ------------------------------------------------------------------ 120d */
  await t.group('120d — out of a business: its list is gone at once, and off the phone (6A)', async () => {
    const srv = cloud(null, 'engineer');
    const app = await phone(srv);
    online(app, false); startJob(app, BIG, 'Acme Ltd', 'Owed Site'); online(app, true);
    t.includes(J(stored(app)), 'Door 1234', 'the list is on the phone');
    app.run(`businessSave({ u: ${J(O.id)}, at: Date.now(), list: businessList().filter(b => b.id !== ${J(BIG)}) })`);
    t.eq(app.run(`placesOn(${J(BIG)})`), false, 'not one of my businesses: nothing shows, before any read');
    app.run(`businessSave({ u: ${J(O.id)}, at: Date.now(), list: [{ id: ${J(BIG)}, name: 'Big Co', role: 'engineer', def: true, n: 3 }] })`);
    srv.businesses = srv.businesses.filter(b => b.id !== BIG).map(b => Object.assign(b, { is_default: b.id === ONE }));
    srv.noSql = true;   // even when the list itself can't be read
    await readAll(app);
    t.excludes(app.run("localStorage.getItem('pat:places')"), 'Door 1234', 'off the phone as soon as the businesses are read');
    t.eq(stored(app).q.length, 0, '…with what was owed to it');
    t.ok(app.state().clients.some(c => c.name === 'My Private Customer'), 'my own list stays mine');
  });

  /* ------------------------------------------------------------------ 120e */
  await t.group('120e — the Clients page: a manager changes the list, an Engineer the notes; a refusal loses nothing; no job changes (1A 7A)', async () => {
    const srv = cloud(null, 'team_leader');
    const app = await phone(srv);
    const j = startJob(app, BIG, 'Acme Ltd', 'Unit 1');
    let html = page(app);
    t.includes(html, 'Big Co — shared', 'the picker offers Big Co');
    t.includes(html, 'My Private Customer', 'it starts on my own list');
    change(app, 'places-scope', BIG);
    html = page(app);
    t.excludes(html, 'My Private Customer', 'Big Co picked: its list, none of mine');
    t.ok(html.includes('Acme Ltd') && html.includes('2 sites') && html.includes('Loose Site'), '…its clients, counts and sites with no client');
    t.excludes(html, 'data-action="places-share"', 'a Team leader isn’t offered Share (3A — the Owner)');

    tap(app, 'places-edit', UNIT1);
    t.includes(page(app), 'Door 1234', 'Edit: the name, client and notes');
    input(app, 'places-name', 'Unit One'); change(app, 'places-client', BETA); input(app, 'places-notes', 'Door 42');
    await app.run('placesSave()'); await sendNow(app);
    t.eq(J(calls(srv, 'place_edit').map(c => c.body)), J([{ o: BIG, place: UNIT1, name: 'Unit One', parent: BETA }]), 'exactly the call');
    t.eq(srv.rows.find(r => r.id === UNIT1).t, 'Door 42', '…and its notes');
    t.eq(app.state().sessions.find(s => s.id === j.id).site, 'Acme Ltd — Unit 1', 'the job keeps the name it was tested under (7A)');
    t.eq(app.fn('siteNotesOf')(app.fn('siteForSession')(app.state().sessions.find(s => s.id === j.id))), 'Door 42', '…and still finds the site’s notes by its link');

    // a refusal: the sheet and the words stay
    srv.refuse.place_edit = 'same';
    tap(app, 'places-edit', ACME);
    input(app, 'places-name', 'Beta Co');
    await app.run('placesSave()');
    t.includes(sheetText(app), 'There’s already one with that name', 'said plainly');
    t.eq(J([app.state().placesUI.dialog.name, !!app.state().placesUI.dialog.busy]), J(['Beta Co', false]), 'the sheet still open, with what was typed');
    tap(app, 'places-cancel');
    // already there: not sent at all
    tap(app, 'places-add', ACME); input(app, 'places-name', ' unit  2 ');
    const before = calls(srv, 'place_add').length;
    await app.run('placesSave()');
    t.eq(calls(srv, 'place_add').length, before, 'a site already there isn’t sent');
    input(app, 'places-name', 'Unit 3'); input(app, 'places-notes', 'Side door');
    await app.run('placesSave()'); await sendNow(app);
    t.eq(J(calls(srv, 'place_add').pop().body), J({ o: BIG, client: 'Acme Ltd', site: 'Unit 3', cid: null, sid: null }), 'a new site under its client');
    t.eq((srv.rows.find(r => r.n === 'Unit 3') || {}).t, 'Side door', '…with its notes');

    // remove: asked, naming what goes
    tap(app, 'places-remove', ACME);
    const ask = sheetText(app);
    t.ok(ask.includes('Remove “Acme Ltd” and its 2 sites') && ask.includes('The notes on 1 site go with it') && ask.includes('Jobs already made keep their names'), 'Remove names the sites, the notes and what stays');
    t.eq(calls(srv, 'place_remove').length, 0, '…nothing sent until confirmed');
    app.doc.getElementById('confirm-sheet-yes').click ? app.doc.getElementById('confirm-sheet-yes').click() : app.doc.getElementById('confirm-sheet-yes').dispatchEvent({ type: 'click' });
    await until(() => calls(srv, 'place_remove').length);
    await until(() => !app.run(`placesOf(${J(BIG)}).clients.some(c => c.name === 'Acme Ltd')`));
    t.eq(J(calls(srv, 'place_remove').map(c => c.body)), J([{ o: BIG, place: ACME }]), 'confirmed: exactly the one');
    t.eq(app.state().sessions.find(s => s.id === j.id).site, 'Acme Ltd — Unit 1', '…and the job is untouched');
    online(app, false);
    tap(app, 'places-add', ''); input(app, 'places-name', 'No Signal Ltd');
    await app.run('placesSave()');
    t.ok(app.toasts.includes('You need a signal to change the shared list.'), 'no signal: said');
    t.eq(app.state().placesUI.dialog.name, 'No Signal Ltd', '…the sheet stays');
    online(app, true);

    // an Engineer
    const s2 = cloud(null, 'engineer');
    const eng = await phone(s2);
    change(eng, 'places-scope', BIG);
    eng.state().clientsPage.expandedClientId = ACME;
    html = page(eng);
    t.ok(!/data-action="places-(add|remove|share)"/.test(html), 'an Engineer: no Add, Remove or Share');
    tap(eng, 'places-edit', ACME);
    t.eq(eng.state().placesUI.dialog, null, '…a client can’t be opened to rename');
    tap(eng, 'places-edit', UNIT2);
    html = page(eng);
    t.ok(html.includes('id="places-notes"') && !html.includes('id="places-name"'), '…a site opens for its notes only');
    input(eng, 'places-notes', 'Ring bell');
    await eng.run('placesSave()'); await sendNow(eng);
    t.eq(s2.rows.find(r => r.id === UNIT2).t, 'Ring bell', '…which save');
    t.eq(calls(s2, 'place_edit').length, 0, '…and never rename');
    eng.run('placesRemove(' + J(ACME) + ')');
    t.excludes(sheetText(eng), 'Remove client?', 'Remove refused on the phone too');
    // the Business page
    eng.run("state.cloud = Object.assign({}, state.cloud, { status: 'signed-in' })");
    t.includes(eng.run('placesBizHTML(businessList()[0], 0)'), 'Shared list: 2 clients · 3 sites', 'the Business card counts it');
    t.eq(eng.run('placesBizHTML(businessList()[2], 2)'), '', '…nothing on a business of one');
    t.includes(eng.fn('placesSummary')(), '1 shared list', 'Settings’ Clients row mentions it');
  });

  /* ------------------------------------------------------------------ 120f */
  await t.group('120f — the Owner shares: nothing ticked, counted in place, exactly what was ticked, my own list untouched (3A)', async () => {
    const srv = cloud([]);
    const app = await phone(srv);
    const mine = own(app);
    tap(app, 'places-open', BIG);
    t.eq(app.state().view, 'settingsClients', 'the Business card opens the list');
    let html = page(app);
    t.includes(html, 'Nothing shared yet', 'empty, and it says so');
    tap(app, 'places-share');
    html = page(app);
    t.excludes(html, ' checked', 'nothing ticked to begin with');
    t.ok(/id="places-share-go"[^>]* disabled/.test(html), '…so nothing to share');
    t.ok(html.includes('has notes') && html.includes('door codes'), 'it warns that notes go too');
    app.run('render()');
    app.run('window.__r = 0; const _r1 = render; render = function () { window.__r++; return _r1.apply(this, arguments); };');
    change(app, 'places-share-tick', true, { dataset: { arg: 'client_2' } });
    t.eq(app.run('window.__r'), 0, 'a tick never repaints the list');
    t.eq(app.doc.getElementById('places-share-go').textContent, 'Share 1 client', '…the button counts');
    await app.run('placesShareGo()');
    t.eq(J(calls(srv, 'places_share').map(c => c.body)), J([{ o: BIG, list: [{ name: 'Zed Farm', sites: [{ name: 'Barn', notes: '' }] }] }]), 'exactly the one ticked — the private customer never sent');
    t.eq(own(app), mine, 'my own list untouched');
    t.eq(app.run(`placesOn(${J(BIG)})`), true, 'the business’s list is on');
    tap(app, 'places-share');
    t.includes(page(app), 'already shared', 'shared ones are marked next time');
    tap(app, 'places-share-all');
    await app.run('placesShareGo()');
    const all = calls(srv, 'places_share').pop().body.list;
    t.eq(J(all.map(c => c.name)), J(['My Private Customer', 'Zed Farm', '']), 'Tick all: every client, and the sites with none');
    t.eq(J(all[0].sites), J([{ name: 'Her House', notes: 'Key under pot' }]), '…with their notes');
    // not the Owner
    const tl = await phone(cloud([], 'team_leader'));
    change(tl, 'places-scope', BIG);
    tl.run('placesShareOpen()');
    t.eq(tl.state().placesUI.share, null, 'a Team leader can’t open it');
  });

  /* ------------------------------------------------------------------ 120g */
  await t.group('120g — the SQL in step; N1–N6; isolation 39a–39c', () => {
    const mig = read('supabase/v176-shared-lists.sql');
    const end = '-- ================================================================ end V176\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V176\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 8000, 'the migration has its definitions');
    t.ok(read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets them byte for byte, as schema.sql’s last section');
    t.includes(block, 'revoke all on public.business_places from public, anon, authenticated;', 'the table closed to the app');
    t.includes(block, "  if r is null or (manage and r not in ('owner','team_leader','office')) then", 'who may manage (1A)');
    t.includes(block, "  if public.my_role(o) <> 'owner' then raise exception 'patgo_place_role'; end if;", 'only the Owner shares (3A)');
    t.includes(block, "  if public.my_role(o) = 'engineer' and not exists", 'an Engineer can’t start a list');
    t.includes(block, 'join public.memberships m on m.org_id = p.org_id and m.user_id = auth.uid()', 'only the businesses I’m in (6A)');
    t.includes(block, "      return jsonb_build_object('changed', true,", 'a note changed meanwhile is never overwritten (5A)');
    t.excludes(block, 'public.sessions', 'no job is ever touched (7A)');
    for (let n = 1; n <= 6; n++) t.ok(new RegExp('^select ' + n + ", '", 'm').test(mig), `self-check N${n}`);
    const iso = read('supabase/isolation-test.sql');
    for (const k of ['39a', '39b', '39c']) t.includes(iso, `['${k}|`, `isolation ${k}`);
    t.ok(iso.indexOf('using seat0;') > iso.indexOf("['39c|"), '…before the seat lines are cleared');
    t.notOk(/\.from\('business_places'\)/.test(read('places.js')), 'the app never reads the table itself');
  });

  /* ------------------------------------------------------------------ 120h */
  await t.group('120h — safe: junk dropped, names as text, another account’s never shown, not in a backup; without the file', async () => {
    const bad = '<img src=x onerror=1>';
    const srv = cloud(ROWS().concat([{ o: BIG, id: id(70), k: 'c', n: bad }, { o: BIG, id: '"><b>', k: 'c', n: 'Bad id', junk: 1 },
      { o: 'nope', id: id(71), k: 'c', n: 'Bad org', junk: 1 }, { o: BIG, id: id(72), k: 'x', n: 'Bad kind' }, { o: BIG, id: id(73), k: 's', c: 'evil', n: 'Bad parent' }, { o: BIG, id: id(74), k: 'c', n: '  ' }, null].filter(Boolean)));
    const app = await phone(srv);
    t.eq(stored(app).rows.length, 6, 'rows PATGo could never have made are dropped');
    change(app, 'places-scope', BIG);
    const html = page(app);
    t.ok(html.includes('&lt;img src=x') && !html.includes(bad), 'a name is only ever text');
    newForm(app, BIG); t.ok(!app.fn('placesPickerHTML')().includes(bad), '…everywhere');
    t.ok(app.fn('_bugSensitiveTerms')().terms.includes('Acme Ltd'), 'a problem report hides the shared names too');
    const n0 = app.run("localStorage.getItem('pat:places')");
    app.run("localStorage.setItem('pat:places', '{not json')");
    t.eq(app.run(`placesOn(${J(BIG)})`), false, 'unreadable: nothing shared, no throw');
    app.run(`localStorage.setItem('pat:places', ${J(n0)})`);
    t.eq(app.run(`placesOn(${J(BIG)})`), true, '(put back)');
    const rec = JSON.parse(n0); rec.u = ED;
    app.run(`localStorage.setItem('pat:places', ${J(J(rec))})`);
    t.eq(app.run(`placesOn(${J(BIG)})`), false, 'another account’s list is never shown');
    t.eq(J(app.run('RESET_KEY_PLAN.filter(r => r[0] === "PLACES_KEY").map(r => r[2])')), J(['work']), 'customers’ details: every level of Reset clears it');
    t.ok(app.run('STORE_JSON.some(r => r[0] === "PLACES_KEY" && r[2] === "object")'), 'kept aside if it can’t be read');
    t.excludes(read('backup.js'), 'PLACES_KEY', 'not in a backup');
    t.excludes(read('backup.js'), 'placesLoad', '…by any name');

    const none = freshApp({ skip: ['places.js'], tolerateLoadErrors: true });
    t.eq(none.run('typeof placesOn'), 'undefined', 'places.js really is missing');
    none.run("state.newForm = { name: '', site: 'S1', engineer: 'A', prefix: '', startNo: '1', show: true, clientId: 'C1', siteId: '' }; state.view = 'sessions'; render(); createSession();");
    t.eq(none.run('state.sites.some(s => s.name === "S1" && s.id === state.sessions[0].siteId)'), true, 'no places.js: New job as before');
    let drew = '';
    try { drew = none.run("state.view = 'overview'; renderOverview() + (startEditSession(), renderEditSession()) + renderSettingsClients()"); } catch (e) { drew = 'threw ' + e.message; }
    t.ok(drew.includes('S1') && drew.includes('C1'), '…and every page it touches draws');
  });

  /* ------------------------------------------------------------------ 120i */
  await t.group('120i — every other way a job is made or named: the same list', async () => {
    const srv = cloud();
    const app = await phone(srv);
    const mine = own(app);
    online(app, false);
    const j = startJob(app, BIG, 'Acme Ltd', 'Unit 1');
    app.state().activeId = j.id;
    t.eq(J(app.fn('jobPlaceNames')(j)), J({ clients: ['Acme Ltd', 'Beta Co'], sites: ['Loose Site', 'Unit 1', 'Unit 2'] }), 'the Move and Duplicate sheets offer the business’s');
    t.includes(app.fn('efClientOptionsHTML')(), 'Beta Co', 'Job settings’ Client too');
    t.excludes(app.fn('efClientOptionsHTML')(), 'My Private Customer', '…and none of mine');
    t.eq(app.fn('efSiteOptionsHTML')('acme ltd'), '<option value="Unit 1"></option><option value="Unit 2"></option>', '…its sites');
    const dup = app.fn('_dupJobBuild')({ client0: 'Acme Ltd', site0: 'Unit 1', client: 'Beta Co', site: 'Shed', name: 'x', date: '2026-12-16' }, j, 'dup1', []);
    t.eq(dup.clientId, BETA, 'a duplicate for another place: linked in the business’s list');
    t.ok(stored(app).q.some(q => q.s === 'Shed'), '…the new site added there');
    app.run(`state.activeId = ${J(j.id)}; startEditSession(); state.editForm.client = 'Acme Ltd'; state.editForm.site = 'Unit 2'; saveSessionEdits();`);
    t.eq(app.state().sessions.find(s => s.id === j.id).siteId, UNIT2, 'Job settings: the link follows the new site');
    t.eq(own(app), mine, 'my own list untouched by any of them');
    app.run('rebuildClientsFromSessions()');
    t.eq(own(app), mine, 'Rebuild leaves the business’s jobs out of my own list');
    app.run('state.clients = []; state.sites = []; seedClientsSitesFromSessions();');
    t.eq(app.state().clients.length, 0, 'nor does the first-run seed');
    t.eq(app.fn('clientNameForSession')({ clientId: ACME, site: 'x', businessId: BIG }), 'Acme Ltd', 'the Retests list names a shared client');
    t.eq(app.fn('clientNameForSession')({ clientId: ACME, site: 'x', businessId: ONE }), '', '…only for that business’s job');
    t.includes(read('session.js'), "jobPlaceRefs(typeof businessForCopy === 'function' ? businessForCopy(sess.businessId)", 'Move to a new job: the job’s own business');
    t.includes(read('csv.js'), 'jobPlaceRefs(incoming.businessId, parts.client, parts.site)', 'an import: its business’s list');
  });

  /* ------------------------------------------------------------------ 120j */
  await t.group('120j — release: V176, cache pat-v176, What’s new one line, About V176 / V175 / V174, places.js wired in', () => {
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION'), 'V176', 'APP_VERSION V176');
    t.eq(rel.run('WELCOME_VERSION'), 'V176', 'What’s new rolled (a feature release)');
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v176';", 'cache key pat-v176');
    t.includes(read('sw.js'), "  './places.js',         // V176", 'places.js precached');
    const idx = read('index.html');
    t.ok(idx.indexOf('src="business.js"') < idx.indexOf('src="places.js"') && idx.indexOf('src="places.js"') < idx.indexOf('src="scanner.js"'), 'places.js after business.js, before the input files');
    const core = read('render-core.js');
    const at = core.indexOf('<ul class="welcome-list sheet-scroll">');
    const copy = core.slice(at, core.indexOf('</ul>', at));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line');
    t.includes(copy, '<li><strong>One client list for the whole business.</strong>', '…the shared list');
    t.includes(copy, 'If you work on your own, nothing changes.</li>', '…and that nobody else is touched');
    const help = read('render-help.js');
    const x = help.indexOf('<p><strong>V176</strong>'), y = help.indexOf('<p><strong>V175</strong>'), z = help.indexOf('<p><strong>V174</strong>');
    t.ok(x > -1 && y > x && z > y, 'About: V176, V175, V174');
    t.eq((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).length, 3, 'About: three versions');
    t.excludes(help, '<p><strong>V173</strong>', 'V173 rolled off');
    t.includes(help, 'One client list for the whole business: the Owner ticks', 'About: V176’s line');
    t.includes(read('places.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'the copyright');
  });
};
