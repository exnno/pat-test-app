/* PATGo harness — group 133: V188, contacts, Regular customer and the retest period.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R97 (21 Dec, Peter): 10A every business has a client and site list (a business of
   one: its owner's own — nothing to copy, 27A); 11A a contact name, phone and email on a
   client and a site contact on a site, all optional; 12A a Regular customer tick on a site,
   13A with its own period; 26A on a business's list an Engineer sets a site's contact, never
   a client's, never Regular or the period. Plus the V187 fix ("Also here" after a first sync).

     133a  your own list: one cleaner; absent when empty; the sheets; nothing saved when wrong.
     133b  carried everywhere: reload, the sync projection (unchanged when empty), a held
           change names what differs (never copies it), backup → restore, the bug report.
     133c  a business's list: read; a manager sets everything; an Engineer a site's contact
           only; exactly the changed fields, with what was seen; a clash keeps theirs, said.
     133d  sharing from your own list carries the details.
     133e  the SQL: in step with schema.sql; D1–D6; the Engineer's rule; isolation 51a.
     133f  release V188: no new script; What's new; About; the V187 fix.

   ⚠ The database's side was proved in a real Postgres 16 with a Supabase stand-in: the whole
   schema.sql twice; V187's schema + the migration twice; 42 scenario checks each way; eleven
   broken copies, all caught; isolation 51a (and 50a). */

'use strict';

const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, confirmSheet, tick, restoreFile } = require('../fixture');
const K = require('./103-v164.js').kit;
const P = require('./120-v176.js').kit;
const { O, BIG, tap, json } = K;
const { phone, change, input, page, sheetText, calls, ACME, UNIT1, BETA } = P;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;

// A phone of your own, toasts kept.
function mine() {
  const app = freshApp();
  app.run('window.__t = []; showToast = function (m) { window.__t.push(String(m)); };');
  app.toasts = () => app.run('window.__t');
  return app;
}

// 120's cloud, answering place_details as the SQL does (who may, what was seen, cleaning).
function cloud(role) {
  const srv = P.cloud(null, role);
  srv.details = [];
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const p = String(url).split('?')[0].replace(/^https:\/\/[^/]+/, '');
    if (p !== '/rest/v1/rpc/place_details') return base(url, init);
    const b = JSON.parse(init.body || '{}');
    srv.details.push(b);
    if (srv.offline) throw new TypeError('Failed to fetch');
    const r = srv.rows.find(x => x.id === b.place);
    const no = (c) => json({ code: 'P0001', message: 'patgo_place_' + c, details: null, hint: null }, 400);
    if (!r) return no('gone');
    if (srv.role === 'engineer' && (r.k !== 's' || 'r' in b.d || 'e' in b.d)) return no('role');
    for (const k of Object.keys(b.d)) {
      const cur = r[k] === undefined ? null : r[k], was = b.was[k] === undefined ? null : b.was[k];
      if (J(cur) !== J(was) && J(cur === null ? (k === 'r' ? false : '') : cur) !== J(b.d[k] === null ? (k === 'r' ? false : '') : b.d[k])) {
        return json({ changed: true, row: Object.assign({}, r, { db: 'Tom' }) });
      }
    }
    for (const k of Object.keys(b.d)) { if (b.d[k] === '' || b.d[k] === null || b.d[k] === false) delete r[k]; else r[k] = b.d[k]; }
    if (!r.r) delete r.e;
    r.db = 'Olive'; r.da = P.AT;
    return json({ changed: false, row: r });
  };
  return srv;
}

module.exports = async function () {
  /* ------------------------------------------------------------------ 133a */
  await t.group('133a — your own list: one cleaner; absent when empty; the sheets; nothing saved when wrong (11A 12A 13A)', async () => {
    const app = mine();
    const clean = app.fn('cleanContact');
    t.eq(J([clean('p', ' 0115  496 0123 '), clean('p', '0115 x'), clean('p', '+44 (0)115-496.0123')]), J(['0115 496 0123', null, '+44 (0)115-496.0123']), 'a phone: digits, spaces and + ( ) - . only, as the cloud cleans it');
    t.eq(J([clean('m', 'jo@oakfield.example'), clean('m', 'jo at oakfield'), clean('m', 'a@b@c'), clean('m', '')]), J(['jo@oakfield.example', null, null, '']), 'an email: one @, or nothing');
    t.eq(J([clean('n', 'x'.repeat(80)).length, clean('n', 'x'.repeat(81))]), J([80, null]), 'a name: 80 letters at most');
    const det = app.fn('withPlaceDetails');
    t.eq(J(det({ id: 's' }, { contactName: '  ', contactPhone: '', regular: false, every: 12 }, true)), J({ id: 's' }), 'nothing set: no key at all — never "" or false (rule 36)');
    t.eq(J(det({ id: 's' }, { regular: true, every: 6 }, true)), J({ id: 's', regular: true, every: 6 }), 'a Regular site keeps its period');
    t.eq(J(det({ id: 's' }, { regular: true, every: 121 }, true)), J({ id: 's', regular: true }), '…a period out of 1–120 is dropped, the tick kept');
    t.eq(J(det({ id: 's' }, { regular: 'yes', every: 6 }, true)), J({ id: 's' }), 'only true is Regular, and no period without it');
    t.eq(J(det({ id: 'c' }, { regular: true, every: 6, contactName: 'Jo' }, false)), J({ id: 'c', contactName: 'Jo' }), 'a client is never Regular');
    t.eq(J(det({ id: 's', contactPhone: '0115', regular: true, every: 6 }, {}, true)), J({ id: 's' }), 'set again from nothing: everything goes');

    // the client sheet
    app.run("state.view = 'settingsClients'; render()");
    tap(app, 'client-add');
    t.ok(!!app.doc.getElementById('pd-cn') && !!app.doc.getElementById('pd-cp') && !!app.doc.getElementById('pd-ce'), 'Add client: name, phone, email');
    t.eq(app.doc.getElementById('pd-r'), null, '…no Regular tick on a client');
    input(app, 'client-name', 'Oakfield Dental'); input(app, 'pd-cn', 'Jo Patel'); input(app, 'pd-cp', 'call me');
    tap(app, 'client-dialog-confirm');
    t.eq(app.state().clients.length, 0, 'a phone that isn’t a phone number: nothing saved');
    t.ok(app.toasts().includes('Phone: numbers, spaces and + ( ) - only'), '…said, and the sheet stays open');
    t.eq(app.state().clientsPage.clientDialog.mode, 'add', '…with what was typed');
    input(app, 'pd-cp', ' 0115 496 0123 '); input(app, 'pd-ce', 'jo@oakfield.example');
    tap(app, 'client-dialog-confirm');
    const c = app.state().clients[0];
    t.eq(J([c.name, c.contactName, c.contactPhone, c.contactEmail]), J(['Oakfield Dental', 'Jo Patel', '0115 496 0123', 'jo@oakfield.example']), 'saved with its contact, cleaned');
    t.includes(page(app), 'Oakfield Dental', 'the list');
    t.includes(page(app), '1 site'.slice(0, 0) + 'No sites · Jo Patel · 0115 496 0123', '…says who to ring');
    tap(app, 'client-rename', c.id);
    const mk = () => app.fn('renderSettingsClients')();   // the stand-in keeps no field values for render()'s markup
    t.includes(mk(), 'data-input-action="pd-cp" maxlength="40" value="0115 496 0123"', 'Edit client opens with the contact');
    input(app, 'pd-cp', ''); tap(app, 'client-dialog-confirm');
    t.eq('contactPhone' in app.state().clients[0], false, 'cleared: the key goes');

    // the site sheet: Regular and its period
    tap(app, 'site-add', c.id);
    t.includes(app.fn('renderSettingsClients')(), '<div id="pd-e-wrap" hidden>', 'Add site: no period until Regular is ticked');
    input(app, 'site-name', 'Mapperley'); input(app, 'pd-cn', 'Reception');
    change(app, 'pd-r', true);
    t.eq(app.doc.getElementById('pd-e-wrap').hidden, false, 'Regular ticked: the period appears, in place — no repaint (the sheet scrolls)');
    t.includes(mk(), 'value="Reception"', '…and what was typed is still there');
    t.includes(mk(), '<option value="12" selected>12 months</option>', '…starting at the report settings’ period (12 when none)');
    change(app, 'pd-e', '6');
    tap(app, 'site-dialog-confirm');
    const s = app.state().sites[0];
    t.eq(J([s.name, s.contactName, s.regular, s.every]), J(['Mapperley', 'Reception', true, 6]), 'saved: the site contact, Regular, every 6 months');
    app.run(`state.clientsPage.expandedClientId = ${J(c.id)}`);
    t.includes(page(app), 'place-regular-chip', 'the list marks it Regular');
    tap(app, 'site-rename', s.id);
    t.ok(mk().includes('data-change-action="pd-r" checked') && mk().includes('<option value="6" selected>6 months</option>'), 'Edit site opens with them');
    change(app, 'pd-r', false);
    t.ok(app.doc.getElementById('pd-e-wrap').hidden === true && !mk().includes('data-change-action="pd-r" checked'), 'unticked: the period is hidden again');
    tap(app, 'site-dialog-confirm');
    t.eq(J(['regular', 'every'].map(k => k in app.state().sites[0])), J([false, false]), '…and from the site');
    tap(app, 'site-add', c.id); input(app, 'site-name', 'Beeston'); input(app, 'pd-ce', 'not an email');
    tap(app, 'site-dialog-confirm');
    t.eq(app.state().sites.length, 1, 'a site with a wrong email: not made');
  });

  /* ------------------------------------------------------------------ 133b */
  await t.group('133b — carried everywhere: reload, sync (unchanged when empty), a held change, backup → restore, the bug report', async () => {
    const app = mine();
    app.run(`state.clients = [{ id: 'c1', name: 'Oakfield Dental', contactName: 'Jo Patel', contactPhone: '0115 496 0123' }, { id: 'c2', name: 'Plain Ltd' }];
      state.sites = [{ id: 's1', clientId: 'c1', name: 'Mapperley', contactEmail: 'gate@oak.example', regular: true, every: 6 }, { id: 's2', clientId: 'c2', name: 'Yard' }];
      save();`);
    app.run("localStorage.setItem('pat:clients', JSON.stringify(JSON.parse(localStorage.getItem('pat:clients')).concat([{ id: 'c3', name: 'Junk', contactPhone: 'call me', contactName: 42, regular: true }])))");
    app.fn('load')();
    const st = app.state();
    t.eq(J([st.clients[0].contactName, st.clients[0].contactPhone, st.sites[0].contactEmail, st.sites[0].regular, st.sites[0].every]),
      J(['Jo Patel', '0115 496 0123', 'gate@oak.example', true, 6]), 'a reload keeps them');
    t.eq(J(st.clients.find(x => x.id === 'c3')), J({ id: 'c3', name: 'Junk', userId: null, lastModified: null }), 'damaged details in the store: left off, the client kept');

    const doc = app.fn('_syncRecordDoc');
    t.eq(J(doc('client', st.clients.find(x => x.id === 'c2'))), J({ id: 'c2', name: 'Plain Ltd' }), 'a client with no details projects exactly as on V187');
    t.eq(J(doc('site', st.sites.find(x => x.id === 's2'))), J({ id: 's2', clientId: 'c2', name: 'Yard' }), '…a site too — nothing looks edited on upgrade (rule 36)');
    t.eq(J(doc('client', st.clients[0])), J({ id: 'c1', name: 'Oakfield Dental', contactName: 'Jo Patel', contactPhone: '0115 496 0123' }), 'a client’s contact travels');
    t.eq(J(doc('site', st.sites[0])), J({ id: 's1', clientId: 'c1', name: 'Mapperley', contactEmail: 'gate@oak.example', regular: true, every: 6 }), '…and a site’s contact, Regular and period');
    const back = app.fn('_syncRecordFromDoc')('site', { id: 's1', clientId: 'c1', name: 'Mapperley', regular: true, every: 24, contactPhone: '07700 900456' }, st.sites[0]);
    t.eq(J([back.regular, back.every, back.contactPhone, 'contactEmail' in back]), J([true, 24, '07700 900456', false]), 'the cloud’s copy, taken whole');

    const held = app.fn('_syncRecordHeldEntry')('client', 'c1', 'both-changed', st.clients[0], { id: 'c1', name: 'Oakfield Dental', contactName: 'Jo Patel', contactPhone: '07700 111222' });
    t.eq(J(held.diffs), J([{ label: 'Contact', here: 'Written', cloud: 'Different' }]), 'a held client names the contact as different');
    t.excludes(J(held), '07700', '…never copying the number (rule 7)');
    const hs = app.fn('_syncRecordHeldEntry')('site', 's1', 'both-changed', st.sites[0], { id: 's1', clientId: 'c1', name: 'Mapperley', contactEmail: 'gate@oak.example' });
    t.eq(J(hs.diffs), J([{ label: 'Regular customer', here: 'Regular, 6 months', cloud: 'Not regular' }]), 'a held site says how Regular differs');

    const before = J(app.fn('buildBackup')());
    t.ok(before.includes('0115 496 0123') && before.includes('"every":6'), 'the backup carries them');
    t.includes(before, '"backupVersion":5', '…backupVersion still 5 (additive)');
    st.clients = []; st.sites = []; app.fn('save')();
    const file = new app.sandbox.File([before], 'patgo-backup.json', { type: 'application/json' });
    await restoreFile(app, file);
    confirmSheet(app, 'yes');
    await tick(5);
    const r = app.state();
    t.eq(J([r.clients[0] && r.clients[0].contactPhone, r.sites[0] && r.sites[0].regular, r.sites[0] && r.sites[0].every]), J(['0115 496 0123', true, 6]), 'restored with them');

    const terms = app.fn('_bugSensitiveTerms')().terms;
    t.ok(['Jo Patel', '0115 496 0123', 'gate@oak.example'].every(x => terms.includes(x)), 'a problem report hides the contacts');
  });

  /* ------------------------------------------------------------------ 133c */
  await t.group('133c — a business’s list: a manager sets everything; an Engineer a site’s contact only; what was seen goes with it; a clash keeps theirs (26A)', async () => {
    const srv = cloud('office');
    srv.rows.find(r => r.id === ACME).cn = 'Jo Patel';
    Object.assign(srv.rows.find(r => r.id === UNIT1), { r: true, e: 12, cp: 'not a phone' });
    const app = await phone(srv);
    change(app, 'places-scope', BIG);
    const v = app.run(`placesOf(${J(BIG)})`);
    const u1 = v.sites.find(s => s.id === UNIT1);
    t.eq(J([v.clients.find(c => c.id === ACME).contactName, u1.regular, u1.every, 'contactPhone' in u1]), J(['Jo Patel', true, 12, false]), 'read: the contact, Regular and period; a damaged phone left off');
    app.run(`state.clientsPage.expandedClientId = ${J(ACME)}`);
    let html = page(app); app.run('render()');
    t.ok(html.includes('2 sites · Jo Patel') && html.includes('place-regular-chip'), 'the page: who to ring, and Regular');

    tap(app, 'places-edit', UNIT1);
    t.ok(!!app.doc.getElementById('pd-r') && !!app.doc.getElementById('pd-cn'), 'the Office: contact, Regular and period');
    input(app, 'pd-cn', 'Reception'); change(app, 'pd-e', '6');
    await app.run('placesSave()');
    t.eq(J(srv.details.pop()), J({ o: BIG, place: UNIT1, d: { cn: 'Reception', e: 6 }, was: { cn: null, e: 12 } }), 'exactly the fields changed, with what the sheet showed');
    t.eq(calls(srv, 'place_edit').length, 0, '…no rename sent');
    t.eq(app.state().placesUI.dialog, null, '…the sheet closed');

    // someone else changed the period first
    tap(app, 'places-edit', UNIT1);
    srv.rows.find(r => r.id === UNIT1).e = 24;
    change(app, 'pd-e', '3');
    await app.run('placesSave()');
    const d = app.state().placesUI.dialog;
    t.ok(!!d && d.det.e === 24, 'a clash: the sheet stays, showing theirs');
    t.includes(page(app), 'Tom changed these details just now', '…said, by name');
    t.eq(srv.rows.find(r => r.id === UNIT1).e, 24, '…nothing of ours written');
    await app.run('placesSave()');
    t.eq(app.state().placesUI.dialog, null, 'saved again as it now stands: nothing to send, closed');

    // the client: a manager can change its contact
    tap(app, 'places-edit', ACME);
    input(app, 'pd-cp', '0115 496 0123');
    await app.run('placesSave()');
    t.eq(J(srv.details.pop().d), J({ cp: '0115 496 0123' }), 'a client’s phone');
    tap(app, 'places-edit', ACME); input(app, 'pd-ce', 'nope');
    await app.run('placesSave()');
    t.ok(app.toasts.includes('Email: that doesn’t look like an email address') && !!app.state().placesUI.dialog, 'a wrong email: said, nothing sent');
    tap(app, 'places-cancel');

    // an Engineer
    const esrv = cloud('engineer');
    Object.assign(esrv.rows.find(r => r.id === UNIT1), { r: true, e: 12 });
    const eng = await phone(esrv);
    change(eng, 'places-scope', BIG);
    eng.run(`state.clientsPage.expandedClientId = ${J(ACME)}`);
    html = page(eng); eng.run('render()');
    t.includes(html, 'Notes &amp; contact', 'an Engineer: “Notes & contact” on a site');
    tap(eng, 'places-edit', ACME);
    t.eq(eng.state().placesUI.dialog, null, '…a client’s sheet doesn’t open for them');
    tap(eng, 'places-edit', UNIT1);
    t.ok(!!eng.doc.getElementById('pd-cn') && !eng.doc.getElementById('pd-r'), '…a site’s contact, but no Regular tick');
    t.includes(page(eng), 'Regular customer · every 12 months', '…which is said, not changed');
    input(eng, 'pd-cn', 'Caretaker'); input(eng, 'pd-cp', '07700 900456');
    await eng.run('placesSave()');
    t.eq(J(esrv.details.pop().d), J({ cn: 'Caretaker', cp: '07700 900456' }), 'only the contact is sent');
    t.eq(eng.fn('placesDetailDiff')({ kind: 's', det: { cn: '', cp: '', ce: '', r: false, e: 0 }, was: { cn: '', cp: '', ce: '', r: true, e: 12 } }, false), null,
      '…and a draft that somehow unticked Regular sends nothing for one who may not (the screen never offers it)');
    t.eq(esrv.rows.find(r => r.id === UNIT1).cn, 'Caretaker', '…and kept');
    // no signal: notes kept for later, the contact said
    tap(eng, 'places-edit', UNIT1);
    input(eng, 'places-notes', 'Side gate'); input(eng, 'pd-cn', 'Night porter');
    P.online(eng, false);
    await eng.run('placesSave()');
    t.ok(eng.toasts.some(m => /need a signal to change a contact/.test(m)), 'no signal: the contact needs one, and says so');
    t.eq(eng.run(`placesOf(${J(BIG)}).sites.find(s => s.id === ${J(UNIT1)}).notes`), 'Side gate', '…the notes kept to send (V176)');
  });

  /* ------------------------------------------------------------------ 133d */
  await t.group('133d — sharing from your own list carries the details', async () => {
    const srv = cloud('owner');
    const app = await phone(srv);
    app.run(`state.clients[0].contactName = 'Mrs Pike'; state.clients[0].contactPhone = '0115 000 1111';
      state.sites[0].regular = true; state.sites[0].every = 6; state.sites[0].contactName = 'Back door';`);
    change(app, 'places-scope', BIG);
    tap(app, 'places-share');
    app.run(`placesShareTick('client_1', true)`);
    await app.run('placesShareGo()');
    const body = calls(srv, 'places_share').pop().body;
    t.eq(J(body.list), J([{ name: 'My Private Customer', cn: 'Mrs Pike', cp: '0115 000 1111', sites: [{ name: 'Her House', notes: 'Key under pot', cn: 'Back door', r: true, e: 6 }] }]), 'the client’s contact, and the site’s contact, Regular and period');
    t.includes(read('places.js'), 'site notes</strong> (door codes and so on) and <strong>contacts</strong>', 'the sheet says contacts go too');
  });

  /* ------------------------------------------------------------------ 133e */
  await t.group('133e — the SQL: in step with schema.sql; D1–D6; the Engineer’s rule; isolation 51a', async () => {
    const mig = read('supabase/v188-place-details.sql'), end = '-- ================================================================ end V188\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V188\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 6000 && read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets the SQL byte for byte, as schema.sql’s last section');
    for (let k = 1; k <= 6; k++) t.ok(new RegExp('^select ' + k + ", '", 'm').test(mig), `self-check D${k}`);
    t.includes(read('supabase/isolation-test.sql'), "    res := res || array['51a|an engineer sets a site''s contact on the business''s list, nothing else; an outsider nothing|'\n        || case when c188 = '' then 'PASS|' else 'FAIL|' || c188 end];", 'isolation 51a — the line that reports it');
    t.includes(block, "if role = 'engineer' and (r.kind <> 'site' or d ? 'r' or d ? 'e') then raise exception 'patgo_place_role'", '26A: an Engineer — a site’s contact only');
    t.includes(block, "who := public._place_gate(o, false);", '…a member of the business, by V176’s gate');
    t.includes(block, "return jsonb_build_object('changed', true, 'row', cur);", 'what was seen is compared: theirs back, nothing written');
    t.includes(block, "if not reg then ev := null; end if;", 'the period belongs to a Regular site');
    t.includes(block, "if kind = 'p' then return case when length(t) <= 40 and t ~ '^[0-9 +().-]*$' then t end; end if;", 'the phone cleaned as the phone cleans it…');
    t.includes(read('clients.js'), "if (kind === 'p') return (t.length <= CONTACT_PHONE_MAX && /^[0-9 +().-]*$/.test(t)) ? t : null;", '…here');
    t.includes(block, "set contact_name  = case when p.contact_name  = '' then", 'sharing fills only empty fields');
    t.excludes(block, 'create policy', 'no read rule loosened'); t.excludes(block, 'grant select', '…nor the table opened');
  });

  /* ------------------------------------------------------------------ 133f */
  await t.group('133f — release V188: no new script; What’s new; About; the V187 fix', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V188V188', 'APP_VERSION, and What’s new rolled (a feature release)');
    const sw = read('sw.js'), idx = read('index.html');
    t.includes(sw, "const CACHE_VERSION = 'pat-v188';", 'cache key pat-v188');
    t.eq((idx.match(/<script src="[a-z0-9-]+\.js"/g) || []).length, (sw.match(/^ {2}'\.\/[a-z0-9-]+\.js',/gm) || []).length, 'no new script: index.html and the precache list agree');
    const core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Contacts and regular customers.</strong>', '…this one'); t.includes(copy, 'All of it is optional: Settings → Clients.</li>', '…to its end');
    const help = read('render-help.js');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map(x => x.slice(11, 15))), J(['V188', 'V187', 'V186']), 'About: three versions');
    t.includes(help, 'Clients and sites can now hold who to contact', 'About: V188’s line');

    // the V187 fix: a job waiting for its first sync asks again as soon as it is sent
    const app = freshApp();
    app.run(`window.__asked = 0; state.view = 'overview'; state.activeId = 'job-1';
      activeSession = function () { return { id: 'job-1', site: 'Acme — Unit 4' }; };
      alsoRead = function () { window.__asked++; return Promise.resolve(false); };
      _also = { key: 'u|org|job-1|acme — unit 4', at: Date.now(), busy: false, data: null, none: 'nojob' };`);
    t.eq(app.run("alsoJobsSent(['job-2'])"), false, 'another job sent: still waiting');
    t.eq(app.run('window.__asked'), 0, '…nothing asked');
    t.eq(app.run("alsoJobsSent(['job-1'])"), true, 'this job sent: let go');
    t.eq(J([app.run('_also'), app.run('window.__asked')]), J([null, 1]), '…and asked again at once');
    app.run("_also = { key: 'u|org|job-1|x', at: Date.now(), busy: false, data: null, none: 'error' }");
    t.eq(app.run("alsoJobsSent(['job-1'])"), false, 'a line held for another reason: left alone');
    t.includes(read('sync.js'), "if (typeof alsoJobsSent === 'function') { try { alsoJobsSent(Array.from(landed)); }", 'called when a sync’s jobs have landed, optional and never stopping it');
  });
};
