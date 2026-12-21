/* PATGo harness — group 134: V189, every job linked to its site, "Tidy your sites", the due line.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R98 (21 Dec, Peter: 1A–6A): 1A every team gets a shared list, filled from its jobs;
   2A nothing is written into a job — a name merged away is kept on the place that stays
   (aka), so old jobs find it; 3A the near-match rules; 4A who tidies; 5A a merge changes the
   list only, the name picked stays, both-filled details are chosen; 6A one due line.

     134a  near-matches (3A): what is offered, what never is.
     134b  your own list: aka / apart absent when empty, cleaned, carried everywhere; found by
           a merged name and by spacing; merging and keeping apart; jobs untouched.
     134c  a business's list: rows carry ak / ap; a merged name adds nothing; the sheet for the
           Owner, a Team leader or the Office only; Merge and Keep apart sent as the SQL wants.
     134d  the due line (6A): whose; the counts; one read; nothing when it fails; no render
           under an open sheet.
     134e  the SQL: in step with schema.sql; E1–E6; the rules that matter.
     134f  release V189: one new script (tidy.js), optional; What's new; About.

   ⚠ The database's side was proved in a real Postgres 16 with a Supabase stand-in: the whole
   schema.sql twice, and V188's schema + the migration twice, each followed by 50 scenario
   checks (a business of one by its own records; a team filled on joining; merges by link,
   name and merged name; who may; keep apart; both-notes; the due list's periods and "in
   hand"). */

'use strict';

const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, withSession, tick } = require('../fixture');
const K = require('./103-v164.js').kit;
const P = require('./120-v176.js').kit;
const { O, BIG, ONE, json } = K;
const { phone, page, calls, ACME, UNIT1, UNIT2, BETA } = P;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
// ⚠ The stand-in DOM keeps the painted markup, not a tree that reads it back (133's note):
// the page and the sheet are read from #app's markup; the due line's text from its element
// when set in place, else from the markup.
const shown = (app) => app.run("document.getElementById('app').innerHTML");
const sheetText = (app) => { const h = shown(app), i = h.indexOf('id="tidy-sheet"'); return i === -1 ? '' : h.slice(i); };
const dueText = (app) => { const h = shown(app), m = /id="tidy-due"[^>]*>([^<]*)</.exec(h); const el = app.doc.getElementById('tidy-due'); return (el && el.textContent) || (m ? m[1] : null); };

function mine() {
  const app = freshApp();
  app.run('window.__t = []; showToast = function (m) { window.__t.push(String(m)); };');
  app.toasts = () => app.run('window.__t');
  return app;
}

// 120's cloud, answering places_merge, places_apart and retest_due as the SQL does.
function cloud(role, rows) {
  const srv = P.cloud(rows, role);
  srv.due = { month: '2026-12', list: 'own', rows: [] };
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const p = String(url).split('?')[0].replace(/^https:\/\/[^/]+/, '');
    const m = /^\/rest\/v1\/rpc\/(places_merge|places_apart|retest_due)$/.exec(p);
    if (!m) return base(url, init);
    const b = JSON.parse(init.body || '{}');
    srv.rpc.push({ fn: m[1], body: b });
    if (srv.offline) throw new TypeError('Failed to fetch');
    const no = (c) => json({ code: 'P0001', message: c, details: null, hint: null }, 400);
    if (m[1] === 'retest_due') return srv.dueFails ? no('patgo_due_role') : json(srv.due);
    if (srv.role === 'engineer') return no('patgo_place_role');
    if (m[1] === 'places_apart') {
      srv.rows.forEach(r => { if (r.id === b.a) r.ap = (r.ap || []).concat([b.b]); if (r.id === b.b) r.ap = (r.ap || []).concat([b.a]); });
      return json({ ok: true });
    }
    const k = srv.rows.find(r => r.id === b.keep), g = srv.rows.find(r => r.id === b.gone);
    if (!k || !g) return no('patgo_place_gone');
    srv.rows.forEach(r => { if (r.c === g.id) r.c = k.id; });
    k.ak = [].concat(k.ak || [], [g.n.toLowerCase()]); k.n = b.name;
    srv.rows = srv.rows.filter(r => r !== g);
    return json({ row: k, moved: 0 });
  };
  return srv;
}

module.exports = async function () {
  /* ------------------------------------------------------------------ 134a */
  await t.group('134a — near-matches (3A): what is offered, what never is', async () => {
    const app = freshApp();
    const near = (a, b) => app.fn('tidyNear')(a, b);
    t.eq(app.fn('tidyLoose')('The Acme Co. Ltd'), 'acme', 'punctuation and the small words set aside');
    t.eq(app.fn('tidyLoose')('Smith & Sons'), 'smith sons', '“&” is “and”, set aside too');
    t.ok(near('Acme', 'Acme Ltd') && near('Acme Ltd.', 'ACME LIMITED') && near('Smith and Sons', 'Smith & Sons'), 'the same once Ltd / The / & / and and punctuation are aside');
    t.ok(near('Main  Site', 'main site'), 'capitals and spacing (25A): offered when an old own list holds both');
    t.ok(near('Oakfield Dental', 'Oakfeild Dental') && near('Riverside Surgery', 'Riverside Surgury'), 'one or two letters apart, names of 6+ letters');
    t.ok(!near('Hall', 'Mall') && !near('Bank', 'Tank'), '…never on a short name');
    t.ok(!near('Unit 1', 'Unit 2') && !near('Room 101', 'Room 102') && !near('Block 7', 'Block 17'), '…nor across numbers: Unit 1 and Unit 2 are different places');
    t.ok(near('Main', 'Main Building') && near('Unit 1', 'Unit 1 Annex'), 'one name contains the other, as whole words');
    t.ok(!near('Bob', 'Bobs Garage') && !near('Ac', 'Acme'), '…whole words only, three letters or more');
    t.ok(!near('Acme', 'Beta Co') && !near('', 'Acme'), 'different names: never');

    const pairs = app.fn('tidyPairs')({
      clients: [{ id: 'c1', name: 'Acme' }, { id: 'c2', name: 'Acme Ltd' }, { id: 'c3', name: 'Beta' }, { id: 'c4', name: 'Beta Co', apart: ['c3'] }, { id: 'c5', name: 'Acme Limited', waiting: true }],
      sites: [{ id: 's1', clientId: 'c1', name: 'Main' }, { id: 's2', clientId: 'c1', name: 'Main Building' }, { id: 's3', clientId: 'c2', name: 'Main' },
              { id: 's4', clientId: 'c1', name: 'Unit 1' }, { id: 's5', clientId: 'c1', name: 'Unit 2' }, { id: 's6', clientId: '', name: 'Yard' }, { id: 's7', clientId: '', name: 'The Yard' }],
    });
    t.eq(J(pairs.map(p => p.kind + ':' + p.a.id + '|' + p.b.id + (p.client ? '@' + p.client : ''))), J(['c:c1|c2', 's:s1|s2@Acme', 's:s6|s7']),
      'clients, then sites under the SAME client only; never a pair kept apart, nor one still waiting for the cloud');
  });

  /* ------------------------------------------------------------------ 134b */
  await t.group('134b — your own list: aka / apart absent when empty, carried everywhere; merging and keeping apart; jobs untouched', async () => {
    const app = mine();
    const W = (r) => J(app.fn('withPlaceLinks')(r.rec, r.src));
    t.eq(W({ rec: { id: 'a', name: 'Acme' }, src: {} }), J({ id: 'a', name: 'Acme' }), 'nothing merged: no aka, no apart (rule 36)');
    t.eq(W({ rec: { id: 'a', name: 'Acme' }, src: { aka: ['  ACME  Ltd ', 'acme', 7, '', 'acme ltd', 'Zeta'], apart: ['a', 'b', 'b', 9] } }),
      J({ id: 'a', name: 'Acme', aka: ['acme ltd', 'zeta'], apart: ['b'] }), 'cleaned: as compared, once each, never its own name or id; anything not text dropped');
    t.eq(W({ rec: { id: 'a', name: 'Acme', aka: ['x'] }, src: { aka: [] } }), J({ id: 'a', name: 'Acme' }), 'emptied: the keys go');

    app.run(`state.clients = [{ id: 'client_1', name: 'Acme', contactName: 'Jo' }, { id: 'client_2', name: 'Acme Ltd', contactPhone: '0115 496 0123' }, { id: 'client_3', name: 'Beta' }];
      state.sites = [{ id: 'site_1', clientId: 'client_1', name: 'Main', notes: 'Door 1' }, { id: 'site_2', clientId: 'client_2', name: 'main', notes: 'Alarm 2', regular: true, every: 6 },
                     { id: 'site_3', clientId: 'client_2', name: 'Annex' }, { id: 'site_4', clientId: 'client_3', name: 'Yard' }];
      state.sessions = [{ id: 'j1', name: 'x', site: 'Acme Ltd — Annex', clientId: 'client_2', siteId: 'site_3', items: [], date: '2025-01-01' }];
      save();`);
    const jobBefore = J(app.state().sessions[0]);
    app.run("state.view = 'settingsClients'");
    t.eq(J(app.fn('tidyChoices')({ kind: 's', a: { name: 'X', contactName: 'Jo', notes: 'n' }, b: { name: 'Y', regular: true, every: 6 } })), '[]',
      'only one has something: nothing to ask — it is simply kept');
    const pairs = app.fn('tidyPairsFor')('');
    t.eq(J(pairs.map(p => p.a.id + '|' + p.b.id)), J(['client_1|client_2']), 'offered: Acme and Acme Ltd');
    app.fn('tidyOpen')('');
    app.fn('tidyMergeStart')('client_1|client_2');
    t.eq(J(app.state().tidy.pick), J({ ids: 'client_1|client_2', name: 'a', take: { contact: 'a' } }), 'Merge asks only what both have and differs (the contact)');
    app.fn('tidyPickName')('b'); app.fn('tidyPickTake')('contact:b');
    t.includes(sheetText(app), 'Name to keep', 'the sheet: the name to keep…');
    t.includes(sheetText(app), '0115 496 0123', '…and the contact to keep');
    await app.fn('tidyMergeGo')(); await tick(1);
    const st = app.state();
    t.eq(J(st.clients.map(c => [c.id, c.name, c.contactName || '', c.contactPhone || '', c.aka || []])),
      J([['client_1', 'Acme Ltd', '', '0115 496 0123', ['acme']], ['client_3', 'Beta', '', '', []]]),
      'one client: the name picked, the contact taken, the name that went kept (aka)');
    t.eq(J(st.sites.filter(s => s.clientId === 'client_1').map(s => [s.id, s.name, s.notes, s.regular === true, s.every || 0])),
      J([['site_1', 'Main', 'Door 1\n\nAlarm 2', true, 6], ['site_3', 'Annex', undefined, false, 0]]),
      'its sites came too: “main” joined Main (notes kept together, Regular never lost), Annex moved');
    t.eq(J(st.sessions[0]), jobBefore, 'the job is untouched (2A)');
    t.eq(app.fn('siteForSession')(st.sessions[0]).id, 'site_3', '…and still finds its site');
    t.eq(app.fn('findClientByName')('acme').id, 'client_1', 'the old name finds the client that stayed');
    t.eq(app.fn('findSiteByName')('client_1', ' MAIN ').id, 'site_1', 'spacing and capitals aside (25A)');
    t.eq(app.fn('ensureClient')('ACME').id, 'client_1', 'New job / Rebuild with the old name: nothing new');
    t.includes(app.toasts().join('|'), 'Merged', 'said');
    t.ok(app.run('_bugSensitiveTerms().terms').indexOf('acme') !== -1, 'a problem report hides the names merged in too');
    t.eq(J(app.state().tombstones.map(x => x.kind + ':' + x.id).sort()), J(['client:client_2', 'site:site_2']), 'a tombstone for each removed, as any removal (v78)');

    // carried: reload, sync projection, backup
    const reload = app.run('JSON.stringify(loadClients().find(c => c.id === "client_1").aka)');
    t.eq(reload, J(['acme']), 'a reload keeps it');
    const doc = app.run('JSON.stringify(_syncRecordDoc("client", state.clients[0]))');
    t.includes(doc, '"aka":["acme"]', 'the synced record carries it');
    t.eq(app.run('JSON.stringify(_syncRecordDoc("client", { id: "c9", name: "Plain" }))'), J({ id: 'c9', name: 'Plain' }), '…and a record never merged projects exactly as on V188');
    t.eq(app.run('JSON.stringify(_syncRecordDoc("site", { id: "s9", clientId: "", name: "Plain", apart: ["s8"] }))'), J({ id: 's9', clientId: '', name: 'Plain', apart: ['s8'] }), 'a site’s apart travels too');
    const back = app.run(`(() => { const d = JSON.parse(JSON.stringify({ clients: state.clients, sites: state.sites })); state.clients = []; state.sites = [];
      applyBackupData(Object.assign({ backupVersion: 5, sessions: [] }, d)); return JSON.stringify([state.clients[0].aka, state.sites.length]); })()`);
    t.ok(/\["acme"\]/.test(back), 'backup → restore keeps it');

    // keep apart: never offered again
    app.run(`state.clients.push({ id: 'client_4', name: 'Beta Co' }); save();`);
    t.eq(J(app.fn('tidyPairsFor')('').map(p => p.a.id + '|' + p.b.id)), J(['client_3|client_4']), 'Beta and Beta Co offered');
    app.fn('tidyOpen')(''); await app.fn('tidyApart')('client_3|client_4');
    t.eq(J([app.state().clients.find(c => c.id === 'client_3').apart, app.state().clients.find(c => c.id === 'client_4').apart]), J([['client_4'], ['client_3']]), 'Keep apart: both remember');
    t.eq(app.fn('tidyPairsFor')('').length, 0, '…never offered again');
    t.includes(page(app), 'client-add-btn', 'the page as before…');
    t.excludes(page(app), 'tidy-open', '…with no Tidy button once nothing is left (and signed out: no due line)');
  });

  /* ------------------------------------------------------------------ 134c */
  await t.group('134c — a business’s list: ak / ap read; a merged name adds nothing; Owner, Team leader, Office; sent as the SQL wants', async () => {
    const rows = () => [
      { o: BIG, id: ACME, k: 'c', n: 'Acme Ltd', ak: ['acme limited', 7] },
      { o: BIG, id: BETA, k: 'c', n: 'Acme', ap: ['nope', UNIT2] },
      { o: BIG, id: UNIT1, k: 's', c: ACME, n: 'Unit 1', t: 'Door 1234' },
      { o: BIG, id: UNIT2, k: 's', c: ACME, n: 'Unit 1 Annex', t: 'Alarm' },
    ];
    const srv = cloud('office', rows());
    const app = await phone(srv);
    app.run('window.__t = []; showToast = function (m) { window.__t.push(String(m)); };');
    const st = JSON.parse(app.run("localStorage.getItem('pat:places')"));
    t.eq(J(st.rows.find(r => r.id === ACME).ak), J(['acme limited']), 'ak read and cleaned');
    t.eq(J(st.rows.find(r => r.id === BETA).ap), J([UNIT2]), 'ap read, only real ids');
    t.eq(app.run(`placesFind(${J(BIG)}, 'ACME  LIMITED', 'unit 1').site.id`), UNIT1, 'a merged name finds the place');
    t.eq(J(app.run(`placesLearn(${J(BIG)}, 'Acme Limited', 'Unit 1')`)), J({ clientId: ACME, siteId: UNIT1 }), 'a job typed with it: linked, nothing to add');
    t.eq(JSON.parse(app.run("localStorage.getItem('pat:places')")).q.length, 0, '…nothing owed');

    app.run(`placesOpenList(${J(BIG)})`);
    const html = page(app);
    t.includes(html, 'Tidy your sites (2)', 'the Office: Tidy your sites, with how many');
    app.fn('tidyOpen')(BIG);
    t.includes(sheetText(app), 'Unit 1 Annex', 'the sheet lists the pairs');
    app.fn('tidyMergeStart')(`${UNIT1}|${UNIT2}`);
    t.eq(J(app.state().tidy.pick.take), J({ notes: 'both' }), 'two different site notes: kept together unless chosen');
    t.includes(sheetText(app), 'Keep both', '…offered');
    app.run('navigator.onLine = false');
    await app.fn('tidyMergeGo')(); await tick(1);
    t.includes(app.run('window.__t').join('|'), 'You need a signal to tidy the shared list.', 'no signal: said');
    t.ok(!!app.state().tidy.pick, '…the choice stays open');
    t.eq(calls(srv, 'places_merge').length, 0, '…nothing sent');
    app.run('navigator.onLine = true');
    app.fn('tidyPickName')('b');
    await app.fn('tidyMergeGo')(); await tick(2); app.stop();
    t.eq(J(calls(srv, 'places_merge').pop().body), J({ o: BIG, keep: UNIT1, gone: UNIT2, name: 'Unit 1 Annex', take: ['both-notes'] }), 'places_merge: keep, gone, the name picked, take');
    t.excludes(JSON.parse(app.run("localStorage.getItem('pat:places')")).rows.map(r => r.id).join(' '), UNIT2, 'the list read again: one site');
    t.eq(J(app.fn('tidyPairsFor')(BIG).map(p => p.a.id + '|' + p.b.id)), J([`${BETA}|${ACME}`]), 'left: Acme and Acme Ltd (in list order)');
    await app.fn('tidyApart')(`${BETA}|${ACME}`); await tick(2); app.stop();
    t.eq(J(calls(srv, 'places_apart').pop().body), J({ o: BIG, a: BETA, b: ACME }), 'places_apart: the two');
    t.eq(app.fn('tidyPairsFor')(BIG).length, 0, '…not offered again');

    const eng = await phone(cloud('engineer', rows()));
    eng.run(`placesOpenList(${J(BIG)})`);
    t.excludes(page(eng), 'tidy-open', 'an Engineer: no Tidy button (4A)');
    t.eq(eng.fn('tidyPairsFor')(BIG).length, 0, '…and nothing to merge');
  });

  /* ------------------------------------------------------------------ 134d */
  await t.group('134d — the due line (6A): whose; the counts; one read; nothing when it fails; no render under an open sheet', async () => {
    const app = freshApp();
    const C = (d) => J(app.fn('tidyDueCounts')(d));
    const rows = [
      { r: true, due: '2026-10' }, { r: true, due: '2026-12' }, { r: true, due: '2026-12', next: { k: 'planned' } },
      { r: true, due: '2027-02' }, { due: '2026-03' }, { due: '2027-05' }, { due: '2026-11', next: { k: 'started' } }];
    t.eq(C({ month: '2026-12', rows }), J({ overdue: 1, month: 1, past: 1 }), 'Regular: overdue / this month; not Regular: past customers due; in hand: not counted');
    t.eq(C(null), J({ overdue: 0, month: 0, past: 0 }), 'nothing read: nothing counted');
    t.eq(app.fn('tidyDueOrg')(''), '', 'signed out: no line');

    const srv = cloud('owner');
    srv.due = { month: '2026-12', list: 'own', rows };
    const ph = await phone(srv);
    t.eq(ph.fn('tidyDueOrg')(''), ONE, 'my own page: the business I own whose list is my own');
    t.eq(ph.fn('tidyDueOrg')(BIG), BIG, 'a shared page: that business, for its Owner');
    ph.run("state.view = 'settingsClients'; render()");
    t.includes(dueText(ph), 'Checking retests', 'while it reads');
    await tick(3); ph.stop();
    t.eq(calls(srv, 'retest_due').length, 1, 'one read');
    t.eq(J(calls(srv, 'retest_due')[0].body), J({ o: ONE }), '…for that business');
    t.eq(dueText(ph), 'Due for retest: 1 overdue · 1 this month · 1 past customer due', 'the line, set in place');
    ph.run('render()'); await tick(1);
    t.eq(calls(srv, 'retest_due').length, 1, 'painted again: not read again (fresh for 5 minutes)');

    const eng = await phone(cloud('engineer'));
    t.eq(eng.fn('tidyDueOrg')(BIG), '', 'an Engineer: no line on the shared page (9A)');
    const bad = cloud('owner'); bad.dueFails = true;
    const b2 = await phone(bad);
    b2.run("state.view = 'settingsClients'; render()"); await tick(3); b2.stop();
    t.eq(b2.fn('tidyDueLine')(''), '', 'refused or no signal: no line…');
    b2.run('render()');
    t.excludes(shown(b2), 'tidy-due', '…the page as before');
    t.eq(calls(bad, 'retest_due').length, 1, '…and not asked again at once');

    const s3 = cloud('owner'); s3.due = { month: '2026-12', list: 'own', rows: [] };
    const p3 = await phone(s3);
    p3.run("state.view = 'settingsClients'; state.clientsPage.clientDialog = { mode: 'add', name: 'Half typed', det: placeDetailsOf(null) }; render(); window.__r = 0; const _r = render; render = function () { window.__r++; return _r.apply(this, arguments); };");
    // the line not on show (as when the page painted before the read began): only a paint would add it
    p3.run("const _g = document.getElementById.bind(document); document.getElementById = (id) => id === 'tidy-due' ? null : _g(id);");
    await tick(3); p3.stop();
    t.eq(p3.run('window.__r'), 0, 'an Add client sheet open: never a render under it (MAP rule 3)');
    t.eq(p3.fn('tidyDueLine')(''), 'No regular customers due for retest', '…the line waits for the next paint');
  });

  /* ------------------------------------------------------------------ 134e */
  await t.group('134e — the SQL: in step with schema.sql; E1–E6; the rules that matter', async () => {
    const mig = read('supabase/v189-site-links.sql'), end = '-- ================================================================ end V189\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V189\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 10000 && read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets the SQL byte for byte, as schema.sql’s last section');
    for (let k = 1; k <= 6; k++) t.ok(new RegExp('^select ' + k + ", '", 'm').test(mig), `self-check E${k}`);
    t.includes(mig, "to_regprocedure('public.place_details(uuid, uuid, jsonb, jsonb)') is null", 'needs V188 first');
    t.includes(block, "(p.key = ky or ky = any(p.aka))", '2A: a name merged away finds its place (_place_put)');
    t.includes(block, "create trigger places_seed_on_join after insert on public.memberships", '1A: the list filled when a second person joins…');
    t.includes(block, "if o is null or public.org_size(o) < 2 then return 0; end if;", '…a team only');
    t.includes(block, "if exists (select 1 from public.business_places p where p.org_id = o) then return 0; end if;", '…and once');
    t.includes(block, "exception when others then\n    null;", '…never stopping a join');
    t.includes(block, "who := public._place_gate(o, true);\n  if keep is null or gone is null or keep = gone", '4A: merging needs the Owner, a Team leader or the Office');
    t.includes(block, "if k.kind <> g.kind or (k.kind = 'site' and k.client_id is distinct from g.client_id) then raise exception 'patgo_place_bad'", '3A: two sites under the same client only');
    t.includes(block, "if nm <> k.name and nm <> g.name then raise exception 'patgo_place_bad'", '5A: the name kept is one of the two');
    t.includes(block, "if g.regular and (not k.regular or 'regular' = any(take)) then reg := true; ev := g.every; end if;", 'a Regular tick is never lost');
    t.includes(block, "if o is null or coalesce(public.my_role(o) in ('owner','team_leader','office'), false) is not true then\n    raise exception 'patgo_due_role';", 'the due list: Owner, Team leader, Office (9A)');
    t.includes(block, "order by (p.id = jb.sid) desc, (p.key = jb.sk) desc, p.id", 'a job’s own link first, then its name');
    t.excludes(block, 'update public.sessions', 'never writes into a job (2A)');
    t.excludes(block, 'create policy', 'no read rule loosened'); t.excludes(block, 'grant select', '…nor the table opened');
    t.includes(read('supabase/v188-place-details.sql'), '-- ================================================================ end V188', 'V188’s file unchanged');
  });

  /* ------------------------------------------------------------------ 134f */
  await t.group('134f — release V189: one new script (tidy.js), optional; What’s new; About', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V189V189', 'APP_VERSION, and What’s new rolled (a feature release)');
    const sw = read('sw.js'), idx = read('index.html'), at = (f) => idx.indexOf(`src="${f}"`);
    t.includes(sw, "const CACHE_VERSION = 'pat-v189';", 'cache key pat-v189');
    t.includes(sw, "  './tidy.js',           // V189", 'tidy.js precached');
    t.ok(at('tidy.js') > at('places.js') && at('tidy.js') > at('clients.js') && at('tidy.js') > at('business.js') && at('tidy.js') < at('dispatch.js'), 'loaded after clients.js, places.js and business.js, before dispatch.js');
    t.eq((idx.match(/<script src="[a-z0-9-]+\.js"/g) || []).length, (sw.match(/^ {2}'\.\/[a-z0-9-]+\.js',/gm) || []).length, 'index.html and the precache list agree');
    t.includes(read('tidy.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'tidy.js: copyright');
    const core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Tidy your sites.</strong>', '…this one'); t.includes(copy, 'also shows how many retests are due.</li>', '…to its end');
    const help = read('render-help.js');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map(x => x.slice(11, 15))), J(['V189', 'V188', 'V187']), 'About: three versions');
    t.includes(help, 'Settings &rarr; Clients can tidy up a client or site typed two ways', 'About: V189’s line');

    // optional: without tidy.js the Clients page is V188's
    const app = mine();
    app.run(`state.clients = [{ id: 'client_1', name: 'Acme' }, { id: 'client_2', name: 'Acme Ltd' }]; save();`);
    t.includes(page(app), 'tidy-open', 'with tidy.js: the button');
    app.run('tidySectionHTML = undefined; tidySheetHTML = undefined; tidyOpen = undefined; tidyMergeStart = undefined; tidyApart = undefined; tidyMergeGo = undefined');
    const html = page(app);
    t.ok(html.includes('client-add-btn') && !html.includes('tidy-'), 'without it: the page as before');
    t.eq(app.run("(() => { try { ACTIONS['tidy-open'](''); ACTIONS['tidy-merge']('a|b'); ACTIONS['tidy-go'](); return 'quiet'; } catch (e) { return String(e); } })()"), 'quiet', '…and a stray tap does nothing, without an error');
  });
};
