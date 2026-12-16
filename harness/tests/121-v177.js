/* PATGo harness — group 121: V177, a business's shared presets, fail reasons and multi-picks.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R88 (16 Dec, Peter — 0A 2A 3A 4A 5A 6B 7B, 8A). Olive (103's stand-in) is in
   Big Co (her main), Other Co (an Engineer) and One Ltd (a business of one). The cloud
   here is a small copy of the V177 functions' rules; the rules themselves are the SQL's
   (121g), proved in a real Postgres 16 with a Supabase stand-in (the whole schema.sql
   twice; V176's schema + the migration twice; 34 scenario checks each way; sixteen
   broken copies each caught; isolation 40a–40c).

     121a  WHAT A JOB USES (2A). Nothing shared → the person's own. Presets shared →
           the buttons, the switcher, bulk Type and suggestions on that business's jobs
           only; another business's job, the example and the tutorials the own ones.
     121b  FAIL REASONS (2A). The business's reasons and their reading tags; "Other…"
           stays; fail → PASS takes the business's reason out of the notes.
     121c  MULTI PICK (7B). Shown without the own switch; the tile and the sheet log the
           business's sequence; frozen while the job is on screen.
     121d  THE PRESET IN USE (5A). The usual; a switch remembered for that business on
           this phone, the own choice untouched; a picked one removed → the usual.
     121e  THE PAGE (3A). Who may change; add, edit, usual, remove — exactly the calls;
           someone else first → theirs shown, nothing lost; refusals said.
     121f  SHARING (4A). Only the Owner; nothing ticked; exactly what was ticked.
     121g  the SQL in step (schema.sql's last section); P1–P6; isolation 40a–40c.
     121h  reading: the stamp sent, "same" changes nothing; leaving; junk; another
           account's; not in a backup; reset; the bug report; without kit.js.
     121i  Smart Quick Pick (6B): the row follows the job's preset, and still learns.
     121j  release: V177; cache pat-v177; What's new one line; About V177 / V176 /
           V175; kit.js wired in. */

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
const id = (n) => `d0d0d0d0-0000-4000-8000-${String(n).padStart(12, '0')}`;
const OFFICE = id(1), SHOP = id(2), FAILS = id(3), DESK = id(4), RUN = id(5);
const AT = '2026-12-14T09:00:00.123456+00:00';

const ROWS = () => [
  { o: BIG, id: OFFICE, k: 'p', n: 'Office', d: { items: ['Kettle', 'iPad', 'Desk Fan'] }, r: 2, b: 'Tina', a: AT },
  { o: BIG, id: SHOP, k: 'p', n: 'Workshop', d: { items: ['Drill', 'Grinder'] }, u: true, r: 1 },
  { o: BIG, id: FAILS, k: 'f', d: { reasons: ['Cut flex', 'High ohms'], tags: { 'High ohms': 'earth' } }, r: 1, b: 'Olive', a: AT },
  { o: BIG, id: DESK, k: 'm', n: 'Desk set', d: { items: ['Lead', 'PC', 'Lead'], qp: 1 }, r: 1 },
  { o: BIG, id: RUN, k: 'm', d: { items: ['Lamp', 'Lead'] }, r: 1 },
];

function cloud(rows, role) {
  const srv = K.cloud();
  srv.rows = rows || ROWS();
  srv.role = role || 'owner';
  srv.businesses = [{ id: BIG, name: 'Big Co', role: srv.role, is_default: true, members: 3 },
    { id: TWO, name: 'Other Co', role: 'engineer', is_default: false, members: 5 },
    { id: ONE, name: 'One Ltd', role: 'owner', is_default: false, members: 1 }];
  srv.rpc = []; srv.refuse = {}; srv.noSql = false; srv.n = 100;
  const base = srv.fetchImpl;
  const no = (code) => json({ code: 'P0001', message: code, details: null, hint: null }, 400);
  srv.stamp = () => 'S' + J(srv.rows).length + '-' + srv.rows.map(r => r.r).join('');
  srv.fetchImpl = async (url, init = {}) => {
    const p = String(url).split('?')[0].replace(/^https:\/\/[^/]+/, '');
    if (p === '/rest/v1/rpc/my_businesses') return json(srv.businesses);
    const m = /^\/rest\/v1\/rpc\/(business_kit|kit_save|kit_usual|kit_remove|kit_share)$/.exec(p);
    if (!m) return base(url, init);
    let b = null; try { b = init.body ? JSON.parse(init.body) : null; } catch { b = null; }
    const fn = m[1];
    srv.rpc.push({ fn, body: b });
    if (srv.noSql) return json({ code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache`, details: null, hint: null }, 404);
    if (srv.refuse[fn]) return no(srv.refuse[fn]);
    const mine = () => srv.rows.filter(r => !r || r.junk || srv.businesses.some(x => x.id === r.o));
    if (fn === 'business_kit') return json(b.have === srv.stamp() ? { same: true } : { stamp: srv.stamp(), rows: mine() });
    if (fn === 'kit_save') {
      if (b.entry) {
        const r = srv.rows.find(x => x.id === b.entry);
        if (!r) return no('patgo_kit_gone');
        if (r.r !== b.was) return json({ changed: true, row: r });
        r.n = b.name; r.d = b.doc; r.r++; r.b = 'Olive'; r.a = AT;
        return json({ changed: false, id: r.id });
      }
      const r = { o: b.o, id: id(++srv.n), k: b.kind[0], n: b.name, d: b.doc, r: 1 };
      srv.rows.push(r);
      return json({ changed: false, id: r.id });
    }
    if (fn === 'kit_usual') { srv.rows.forEach((r) => { delete r.u; if (r.id === b.entry) r.u = true; }); srv.n++; srv.rows[0].r++; return json(true); }
    if (fn === 'kit_remove') { srv.rows = srv.rows.filter(x => x.id !== b.entry); return json(true); }
    b.list.forEach(x => srv.rows.push({ o: b.o, id: id(++srv.n), k: x.kind[0], n: x.name, d: x.doc, r: 1 }));
    return json({ added: b.list.length });
  };
  return srv;
}
const calls = (srv, fn) => srv.rpc.filter(c => c.fn === fn);
const stored = (app) => JSON.parse(app.run("localStorage.getItem('pat:kit')") || 'null');
async function readAll(app) { await app.run(`_bizClient().then((c) => businessRead(c, ${J(O.id)}))`); await tick(2); app.stop(); }
async function phone(srv, read1 = true) {
  const app = K.phone(srv, srv.businesses.map(b => ({ id: b.id, name: b.name, role: b.role, def: b.is_default, n: b.members })));
  app.run(`state.itemPresets = [{ id: 'mine1', name: 'My list', items: ['Toaster', 'Lamp'] }, { id: 'mine2', name: 'Second', items: ['Hoover'] }];
    state.activePresetId = 'mine1'; syncItemTypesFromActivePreset();
    state.failReasons = ['My reason', 'Bad earth']; state.failReasonTags = { 'Bad earth': 'earth' };
    state.multiPick = { enabled: false, slots: [{ name: 'Mine', items: ['Toaster', 'Lead'], qp: 2 }] };
    state.cloud = Object.assign({}, state.cloud, { status: 'signed-in' }); state.readingsEnabled = false;`);
  if (read1) await readAll(app);
  return app;
}
let jobN = 0;
// A job of one business, opened on the test screen the way a tap does.
function open(app, biz, extra) {
  const j = `job${++jobN}`;
  app.run(`state.sessions.unshift(Object.assign({ id: ${J(j)}, site: 'S', name: 'N', date: '2026-12-16', engineer: 'Olive', items: [], businessId: ${J(biz)}, createdAt: 1 }, ${J(extra || {})})); openSession(${J(j)});`);
  app.stop();
  return j;
}
const job = (app, j) => app.state().sessions.find(s => s.id === j);
const html = (app) => { app.run('render()'); return app.doc.getElementById('app').innerHTML; };
const types = (app) => [...html(app).matchAll(/data-action="quick-pick" data-arg="([^"]*)"/g)].map(m => m[1]);
const reasons = (app) => [...html(app).matchAll(/data-action="fail-reason" data-arg="([^"]*)"/g)].map(m => m[1]);
const own = (app) => J([app.state().itemPresets, app.state().activePresetId, app.state().itemTypes, app.state().failReasons, app.state().failReasonTags, app.state().multiPick]);
const change = (app, action, value, extra) => app.run(`CHANGE_ACTIONS[${J(action)}](${J(value)}, ${J(extra || {})})`);
const input = (app, action, value, extra) => app.run(`INPUT_ACTIONS[${J(action)}](${J(value)}, ${J(extra || {})})`);
const sheetText = (app) => { const s = app.doc.querySelectorAll('.bulk-sheet'); return s.length ? s[s.length - 1].innerHTML : ''; };
const yes = (app) => { const b = app.doc.getElementById('confirm-sheet-yes'); if (b.click) b.click(); else b.dispatchEvent({ type: 'click' }); };

module.exports = async function () {
  /* ------------------------------------------------------------------ 121a */
  await t.group('121a — the Quick Pick buttons: the own ones until a business shares; then that business’s, on its jobs only (2A)', async () => {
    const off = await phone(cloud([]));
    open(off, BIG);
    t.eq(J(types(off)), J(['Toaster', 'Lamp']), 'nothing shared: my own buttons, as before');

    const app = await phone(cloud());
    const mine = own(app);
    open(app, BIG);
    t.eq(J(types(app)), J(['Drill', 'Grinder']), 'a Big Co job: its usual preset');
    t.eq(app.fn('normaliseItemType')('GRINDER'), 'Grinder', 'a typed item takes the shared spelling');
    app.run("state.form.itemType = 'angle polisher'; state.form.location = 'Bay 1'");
    app.fn('passClicked')(); app.stop();
    t.eq(job(app, app.state().activeId).items[0].itemType, 'Angle Polisher', 'anything can still be typed');
    app.run("setView('overview'); state.selectedIndices = [0]; state.bulkEdit.mode = 'type'");
    const bulk = html(app);
    t.ok(bulk.includes('data-bulk-type-quick="Drill"') && !bulk.includes('data-bulk-type-quick="Toaster"'), 'bulk Type offers the business’s too');
    app.run('state.bulkEdit.mode = null; state.selectedIndices = []');

    open(app, TWO);
    t.eq(J(types(app)), J(['Toaster', 'Lamp']), 'a job of a business that shares nothing: my own');
    open(app, ONE);
    t.eq(J(types(app)), J(['Toaster', 'Lamp']), 'my own business’s job: my own');
    open(app, '');
    t.eq(J(types(app)), J(['Drill', 'Grinder']), 'a job that names no business: the main one’s');
    open(app, BIG, { [app.run('DEMO_SESSION_FLAG')]: true });
    t.eq(J(types(app)), J(['Toaster', 'Lamp']), 'the example job: my own');
    const j = open(app, BIG);
    app.run('_tut = {}');
    t.eq(app.run(`kitForJob(state.sessions.find(s => s.id === ${J(j)}))`), null, 'a tutorial never shows a business’s');
    t.eq(app.fn('kitNoteHTML')('p'), '', '…nor a line about them');
    app.run('_tut = null');
    t.eq(own(app), mine, 'my own lists never touched');

    // each of the three is on by itself
    const some = await phone(cloud(ROWS().filter(r => r.k === 'p')));
    open(some, BIG);
    some.run('state.failModalOpen = true');
    t.eq(J(types(some)), J(['Drill', 'Grinder']), 'only presets shared: those');
    t.eq(J(reasons(some)), J(['My reason', 'Bad earth']), '…with my own fail reasons');
    t.includes(html(some), 'qp-tile-2', '…and my own tile');
    const f = await phone(cloud(ROWS().filter(r => r.k === 'f')));
    open(f, BIG);
    t.eq(J(types(f)), J(['Toaster', 'Lamp']), 'only fail reasons shared: my own buttons');
  });

  /* ------------------------------------------------------------------ 121b */
  await t.group('121b — fail reasons: the business’s, with the reading each asks for (2A)', async () => {
    const app = await phone(cloud());
    const j = open(app, BIG);
    app.run("state.form.itemType = 'Drill'; state.form.location = 'Bay 1'; failClicked()");
    t.eq(J(reasons(app)), J(['Cut flex', 'High ohms']), 'the fail sheet offers the business’s');
    t.includes(html(app), 'id="fail-other-btn"', '“Other…” stays');
    app.run("state.readingsEnabled = true; pickFailReason('High ohms')");
    t.ok(/id="[^"]*earth|data-arg="earth"|reading-earth/i.test(html(app)), 'its tag decides the box: earth');
    t.eq(app.fn('jobReasonTag')(job(app, j), 'High ohms'), 'earth', '…by the business’s tag');
    t.eq(app.fn('jobReasonTag')(job(app, j), 'Bad earth'), 'visual', 'a reason the business hasn’t: none — never my own tag');
    t.eq(app.fn('jobReasonTag')(job(app, j), 'constructor'), 'visual', '…nor a word built into the language');
    app.run('commitReadingsSheet()'); app.stop();
    t.eq(J([job(app, j).items[0].result, job(app, j).items[0].notes]), J(['fail', 'High ohms']), 'logged as a fail with the reason');
    t.eq(J(app.fn('stripFailReasons')('Bent pin — High ohms — Bad earth')), J({ text: 'Bent pin', found: true }), 'changed to PASS: the business’s reason and my own both come out');
    const k = open(app, ONE);
    app.run('state.failModalOpen = true');
    t.eq(J(reasons(app)), J(['My reason', 'Bad earth']), 'my own job: my own reasons');
    t.eq(app.fn('jobReasonTag')(job(app, k), 'Bad earth'), 'earth', '…and tags');
  });

  /* ------------------------------------------------------------------ 121c */
  await t.group('121c — Multi Pick: the business’s tile and sheet, logged as read, frozen while the job is on screen (7B)', async () => {
    const srv = cloud();
    const app = await phone(srv);
    t.eq(app.state().multiPick.enabled, false, '(my own Multi Pick is switched off)');
    const j = open(app, BIG);
    let h = html(app);
    t.ok(h.includes('id="multipick-btn"') && h.includes('Desk set') && h.includes('qp-tile-1') && !h.includes('qp-tile-2'), 'a Big Co job: its button and its tile, not mine');
    app.run("state.form.location = 'Desk 4'; qpTileSelect(1); passClicked()"); app.stop();
    t.eq(J(job(app, j).items.map(i => i.itemType + ':' + i.result)), J(['Lead:pass', 'PC:pass', 'Lead:pass']), 'the tile logs the business’s run, in order');
    app.run('state.multiPickSheetOpen = true');
    h = html(app);
    t.ok(h.includes('Desk set') && h.includes('Lamp · Lead') && !h.includes('>Mine<'), 'the sheet lists the business’s two');
    // Somebody changes them while the sheet is being read.
    srv.rows = srv.rows.filter(r => r.id !== DESK); srv.rows.find(r => r.id === RUN).d = { items: ['Saw'] };
    srv.rows.find(r => r.id === SHOP).d = { items: ['Press'] };
    await readAll(app);
    t.eq(stored(app).rows.length, 4, '(the phone has the newer lists)');
    app.run("state.form.location = 'Desk 5'; multiPickFire(1)"); app.stop();
    t.eq(J(job(app, j).items.slice(3).map(i => i.itemType)), J(['Lamp', 'Lead']), 'a tap logs the run that was read, never the new one in its place');
    t.eq(J(types(app)), J(['Drill', 'Grinder']), '…nor do the buttons change under a finger');
    app.run("setView('overview'); setView('entry')");
    t.eq(J(types(app)), J(['Press']), 'left and come back to: the new ones');
    app.run(`openSession(${J(j)})`); app.stop();
    srv.rows.find(r => r.id === SHOP).d = { items: ['Lathe'] }; srv.rows[0].r++;
    await readAll(app);
    app.run(`openSession(${J(j)})`); app.stop();
    t.eq(J(types(app)), J(['Lathe']), 'opened again: the new ones');
    const two = open(app, TWO);
    open(app, BIG); types(app);
    app.run(`state.activeId = ${J(two)}`);
    t.eq(J(types(app)), J(['Toaster', 'Lamp']), 'another job put on the screen directly: never the last one’s lists');
    open(app, TWO);
    h = html(app);
    t.ok(!h.includes('id="multipick-btn"') && h.includes('qp-tile-2'), 'another business’s job: my own tile, my own switch');
  });

  /* ------------------------------------------------------------------ 121d */
  await t.group('121d — the usual preset, and a switch remembered for that business on this phone (5A)', async () => {
    const srv = cloud();
    const app = await phone(srv);
    const mine = own(app);
    open(app, BIG);
    app.fn('openPresetSheet')();
    let h = html(app);
    t.ok(h.includes('Office') && h.includes('Workshop') && !h.includes('My list'), 'the switcher lists the business’s');
    t.ok(new RegExp(`aria-pressed="true" data-action="preset-sheet-pick" data-arg="${SHOP}"`).test(h), '…the usual ticked');
    t.includes(h, 'Big Co’s shared presets', '…and says whose');
    app.run(`switchPresetFromSheet(${J(OFFICE)})`);
    t.eq(app.state().presetSheetOpen, false, 'a pick closes it');
    t.eq(J(types(app)), J(['Kettle', 'iPad', 'Desk Fan']), '…and switches the buttons at once');
    t.eq(own(app), mine, '…my own choice untouched');
    open(app, BIG);
    t.eq(J(types(app)), J(['Kettle', 'iPad', 'Desk Fan']), 'the next job for that business: remembered');
    srv.rows.find(r => r.id === DESK).n = 'Desk kit'; srv.rows.find(r => r.id === DESK).r++;
    await readAll(app);
    t.eq(stored(app).pick[BIG], OFFICE, '…through a read of newer lists');
    app.run("switchPresetFromSheet('mine2')");
    t.eq(stored(app).pick[BIG], OFFICE, 'one of my own can’t be picked for it');
    srv.rows = srv.rows.filter(r => r.id !== OFFICE);
    await readAll(app);
    open(app, BIG);
    t.eq(J(types(app)), J(['Drill', 'Grinder']), 'the picked one removed: the usual');
    open(app, TWO);
    app.run("switchPresetFromSheet('mine2')");
    t.eq(J(types(app)), J(['Hoover']), 'my own switcher works as before');
    // Edit presets, from the switcher
    open(app, BIG); app.fn('openPresetSheet')(); html(app);
    tap(app, 'preset-sheet-edit');
    t.eq(app.state().view, 'businessKit', 'Edit presets opens the business’s page');
    tap(app, 'back-to-settings');
    t.eq(app.state().view, 'entry', '…and Back returns to the job');
    const eng = await phone(cloud(null, 'engineer'));
    open(eng, BIG); eng.fn('openPresetSheet')();
    t.excludes(html(eng), 'preset-sheet-edit', 'an Engineer has no Edit presets there');
  });

  /* ------------------------------------------------------------------ 121e */
  await t.group('121e — the page: who may change, exactly the calls, and never over someone else’s newer change (3A)', async () => {
    const srv = cloud(null, 'team_leader');
    const app = await phone(srv);
    t.includes(app.run('kitBizHTML(businessList()[0], 0)'), 'Shared setup: 2 presets · 2 fail reasons · 2 multi-picks', 'the Business card counts it');
    t.eq(app.run('kitBizHTML(businessList()[2], 2)'), '', '…nothing on a business of one');
    t.eq(app.run('kitBizHTML(businessList()[1], 1)'), '', '…nor where I’m an Engineer and nothing is shared');
    app.run("setView('settingsFails')");
    t.includes(html(app), 'Jobs for Big Co use its shared fail reasons, not these.', 'my own page says which jobs don’t use it');
    tap(app, 'kit-open', BIG);
    let h = html(app);
    t.eq(app.state().view, 'businessKit', '…and opens the business’s');
    t.ok(h.includes('The usual — jobs open on this one') && h.includes('Last changed by Tina · 14/12/2026') && h.includes('asks for earth continuity') && h.includes('Quick Pick tile, slot 1'), 'the usual, who and when, the reading, the tile');
    t.excludes(h, 'data-action="kit-share"', 'a Team leader changes but doesn’t share');
    tap(app, 'back-to-settings');
    t.eq(app.state().view, 'settingsFails', 'Back: where it was opened from');
    tap(app, 'kit-open', BIG);

    tap(app, 'kit-edit', OFFICE);
    t.includes(html(app), 'Kettle\niPad\nDesk Fan', 'Edit holds the items, one a line');
    input(app, 'kit-items', 'Kettle\n kettle \n\nUrn');
    await app.run('kitSave()'); app.stop();
    t.eq(J(calls(srv, 'kit_save').pop().body), J({ o: BIG, entry: OFFICE, kind: 'preset', name: 'Office', doc: { items: ['Kettle', 'Urn'] }, was: 2 }), 'the save: tidied, with the change it began from');
    t.eq(app.state().kitUI.edit, null, '…the sheet closes');
    t.ok(app.toasts.includes('Saved for everyone in Big Co'), '…said');
    t.includes(html(app), 'Kettle · Urn', '…the page has it');

    // someone else first
    tap(app, 'kit-edit', OFFICE);
    input(app, 'kit-items', 'Mine');
    Object.assign(srv.rows.find(r => r.id === OFFICE), { d: { items: ['Theirs'] }, r: 9, b: 'Offie' });
    await app.run('kitSave()'); app.stop();
    h = html(app);
    t.ok(h.includes('Offie changed this on 14/12/2026') && h.includes('Theirs: Office: Theirs'), 'someone changed it meanwhile: theirs is shown');
    t.eq(app.state().kitUI.edit.items, 'Mine', '…what was typed kept');
    t.eq(J(srv.rows.find(r => r.id === OFFICE).d), J({ items: ['Theirs'] }), '…nothing written over theirs');
    t.includes(h, 'Save mine over theirs', '…and Save says what it would do');
    await app.run('kitSave()'); app.stop();
    t.eq(J(srv.rows.find(r => r.id === OFFICE).d), J({ items: ['Mine'] }), 'saved again, knowingly: mine');
    tap(app, 'kit-edit', OFFICE);
    srv.rows.find(r => r.id === OFFICE).d = { items: ['Again'] }; srv.rows.find(r => r.id === OFFICE).r = 20;
    await app.run('kitSave()'); app.stop();
    tap(app, 'kit-theirs');
    await until(() => J(stored(app).rows.find(r => r.id === OFFICE).d) === J({ items: ['Again'] }));
    t.eq(app.state().kitUI.edit, null, 'Use theirs: the sheet closes on theirs');

    // what can't be sent is said, and nothing is cut quietly
    const n = calls(srv, 'kit_save').length;
    tap(app, 'kit-add', 'p');
    await app.run('kitSave()'); t.ok(app.toasts.includes('Give the preset a name'), 'no name: said');
    input(app, 'kit-name', 'Big'); input(app, 'kit-items', Array.from({ length: 11 }, (_, i) => 'Item ' + i).join('\n'));
    await app.run('kitSave()'); t.ok(app.toasts.includes('A preset holds 9 items — take 2 off'), 'eleven items: said, not cut');
    t.eq(calls(srv, 'kit_save').length, n, '…nothing sent');
    app.run('navigator.onLine = false'); input(app, 'kit-items', 'One');
    await app.run('kitSave()'); t.ok(app.toasts.includes('You need a signal to change the shared setup.'), 'no signal: said');
    t.eq(app.state().kitUI.edit.name, 'Big', '…the sheet stays');
    app.run('navigator.onLine = true');
    srv.refuse.kit_save = 'patgo_kit_same';
    await app.run('kitSave()');
    t.includes(sheetText(app), 'already a shared preset with that name', 'a name taken: in plain words');
    srv.refuse = {};
    app.run("document.querySelectorAll('body > .bulk-sheet, body > .modal-backdrop').forEach(e => e.remove())");
    await app.run('kitSave()'); app.stop();
    t.eq(J(calls(srv, 'kit_save').pop().body), J({ o: BIG, entry: null, kind: 'preset', name: 'Big', doc: { items: ['One'] }, was: null }), 'added');

    // fail reasons and multi-picks
    tap(app, 'kit-edit', FAILS);
    t.eq(J(app.state().kitUI.edit.rows), J([{ r: 'Cut flex', t: 'visual' }, { r: 'High ohms', t: 'earth' }]), 'the reasons with their readings');
    input(app, 'kit-reason', 'Leaky', { dataset: { arg: '3' } });
    change(app, 'kit-reason-tag', 'leakage', { dataset: { arg: '3' } });
    input(app, 'kit-reason', 'x', { dataset: { arg: '6' } });
    await app.run('kitSave()'); app.stop();
    t.eq(J(calls(srv, 'kit_save').pop().body.doc), J({ reasons: ['Cut flex', 'High ohms', 'Leaky'], tags: { 'Cut flex': 'visual', 'High ohms': 'earth', Leaky: 'leakage' } }), 'a new one in its row, with its reading; never a seventh');
    tap(app, 'kit-edit', DESK);
    t.includes(html(app), 'Lead, PC, Lead', 'a multi-pick in order, repeats kept');
    change(app, 'kit-qp', '3');
    await app.run('kitSave()'); app.stop();
    t.eq(J(calls(srv, 'kit_save').pop().body.doc), J({ items: ['Lead', 'PC', 'Lead'], qp: 3 }), '…and its tile');

    await app.run(`kitUsual(${J(OFFICE)})`); app.stop();
    t.eq(J(calls(srv, 'kit_usual').map(c => c.body)), J([{ o: BIG, entry: OFFICE }]), 'made the usual');
    tap(app, 'kit-remove', FAILS);
    const ask = sheetText(app);
    t.ok(ask.includes('Everyone goes back to their own') && ask.includes('Jobs already tested don’t change'), 'Remove says what follows');
    t.eq(calls(srv, 'kit_remove').length, 0, '…nothing sent until confirmed');
    yes(app);
    await until(() => calls(srv, 'kit_remove').length && !app.run(`kitOf(${J(BIG)}).fails`));
    t.eq(J(calls(srv, 'kit_remove').map(c => c.body)), J([{ o: BIG, entry: FAILS }]), 'confirmed: exactly the one');

    // an Engineer
    const s2 = cloud(null, 'engineer');
    const eng = await phone(s2);
    tap(eng, 'kit-open', BIG);
    h = html(eng);
    t.ok(h.includes('Office') && h.includes('in place of your own') && !/data-action="kit-(add|edit|usual|remove|share)"/.test(h), 'an Engineer sees it all and changes none of it');
    eng.run(`kitEdit(${J(OFFICE)}); kitAdd('p'); kitRemove(${J(OFFICE)})`);
    await eng.run(`kitUsual(${J(OFFICE)})`);
    t.eq(eng.state().kitUI.edit, null, '…not by any route');
    t.eq(s2.rpc.filter(c => c.fn !== 'business_kit').length, 0, '…nothing sent');
  });

  /* ------------------------------------------------------------------ 121f */
  await t.group('121f — the Owner shares: nothing ticked, exactly what was ticked, my own untouched (4A)', async () => {
    const srv = cloud([]);
    const app = await phone(srv);
    app.run("state.activePresetId = 'mine2'; syncItemTypesFromActivePreset()");
    const mine = own(app);
    t.includes(app.run('kitBizHTML(businessList()[0], 0)'), 'No shared setup yet', 'the Business card offers it');
    tap(app, 'kit-open', BIG);
    t.includes(html(app), 'Not shared — everyone uses their own.', 'the page says where things stand');
    tap(app, 'kit-share');
    let h = html(app);
    t.excludes(h, ' checked', 'nothing ticked to begin with');
    t.ok(/id="kit-share-go"[^>]* disabled/.test(h), '…so nothing to share');
    t.eq(J(app.fn('kitShareRows')(BIG).map(r => r.name)), J(['Second', 'My list', 'Fail reasons', 'Mine']), 'the preset in use first — it becomes the usual');
    app.run('window.__r = 0; const _r1 = render; render = function () { window.__r++; return _r1.apply(this, arguments); };');
    change(app, 'kit-share-tick', true, { dataset: { arg: 'p:mine1' } });
    change(app, 'kit-share-tick', true, { dataset: { arg: 'f' } });
    change(app, 'kit-share-tick', true, { dataset: { arg: 'm:0' } });
    t.eq(app.run('window.__r'), 0, 'a tick never repaints the list');
    t.eq(app.doc.getElementById('kit-share-go').textContent, 'Share 3 things', '…the button counts');
    change(app, 'kit-share-tick', false, { dataset: { arg: 'm:0' } });
    t.eq(app.doc.getElementById('kit-share-go').textContent, 'Share 2 things', '…both ways');
    await app.run('kitShareGo()'); app.stop();
    t.eq(J(calls(srv, 'kit_share').map(c => c.body)), J([{ o: BIG, list: [{ kind: 'preset', name: 'My list', doc: { items: ['Toaster', 'Lamp'] } },
      { kind: 'fails', name: 'Fail reasons', doc: { reasons: ['My reason', 'Bad earth'], tags: { 'My reason': 'visual', 'Bad earth': 'earth' } } }] }]), 'exactly what was ticked, the readings with it');
    t.eq(own(app), mine, 'my own untouched');
    tap(app, 'kit-share');
    h = html(app);
    t.ok(/data-arg="p:mine1" disabled/.test(h) && /data-arg="f" disabled/.test(h) && h.includes('already shared') && !/data-arg="p:mine2" disabled/.test(h), 'what’s there already can’t be ticked');
    app.run("state.kitUI.share.picked = { f: true }");
    t.eq(await app.run('kitShareGo()'), false, '…nor sent again');
    const tl = await phone(cloud([], 'team_leader'));
    tap(tl, 'kit-open', BIG);
    tl.run('kitShareOpen()');
    t.eq(tl.state().kitUI.share, null, 'a Team leader can’t open it');
    t.ok(html(tl).includes('data-action="kit-add"'), '…but can add one');
  });

  /* ------------------------------------------------------------------ 121g */
  await t.group('121g — the SQL in step; P1–P6; isolation 40a–40c', () => {
    const mig = read('supabase/v177-shared-setup.sql');
    const end = '-- ================================================================ end V177\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V177\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 9000, 'the migration has its definitions');
    t.ok(read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets them byte for byte, as schema.sql’s last section');
    t.includes(block, 'revoke all on public.business_kit from public, anon, authenticated;', 'the table closed to the app');
    t.includes(block, 'declare who text := public._place_gate(o, true);', 'who may change it (3A)');
    t.includes(block, "  if public.my_role(o) <> 'owner' then raise exception 'patgo_place_role'; end if;", 'only the Owner shares (4A)');
    t.includes(block, 'if r.rev is distinct from was then', 'a newer change is never written over');
    t.includes(block, 'join public.memberships m on m.org_id = x.org_id and m.user_id = auth.uid()', 'only the businesses I’m in');
    t.excludes(block, 'public.sessions', 'no job is ever touched');
    for (let n = 1; n <= 6; n++) t.ok(new RegExp('^select ' + n + ", '", 'm').test(mig), `self-check P${n}`);
    const iso = read('supabase/isolation-test.sql');
    for (const k of ['40a', '40b', '40c']) t.includes(iso, `['${k}|`, `isolation ${k}`);
    t.ok(iso.indexOf('using seat0;') > iso.indexOf("['40c|"), '…before the seat lines are cleared');
    t.notOk(/\.from\('business_kit'\)/.test(read('kit.js')), 'the app never reads the table itself');
  });

  /* ------------------------------------------------------------------ 121h */
  await t.group('121h — reading: only when changed; leaving; junk; another account’s; not in a backup; without the file', async () => {
    const srv = cloud();
    const app = await phone(srv);
    t.eq(calls(srv, 'business_kit')[0].body.have, '', 'the first read holds nothing');
    const s = stored(app);
    await readAll(app);
    t.eq(calls(srv, 'business_kit').pop().body.have, srv.stamp(), 'the next says what it holds');
    t.eq(J(stored(app)), J(s), '…and “the same” changes nothing');
    srv.noSql = true; await readAll(app);
    t.eq(J(stored(app)), J(s), 'a failed read changes nothing'); srv.noSql = false;

    const list0 = app.run("localStorage.getItem('pat:businesses')");
    app.run("const l = JSON.parse(localStorage.getItem('pat:businesses')); l.list = l.list.slice(1); localStorage.setItem('pat:businesses', JSON.stringify(l))");
    t.eq(app.run(`kitOf(${J(BIG)})`), null, 'no longer in the business: nothing of it shows, even before the lists go');
    app.run(`localStorage.setItem('pat:businesses', ${J(list0)})`);
    srv.businesses = srv.businesses.slice(1); srv.refuse.business_kit = 'x';
    await readAll(app);
    t.eq(stored(app).rows.length, 0, 'out of the business: off the phone as soon as the businesses are read');
    t.eq(stored(app).stamp, '', '…and the stamp with it, so coming back reads it all');
    open(app, BIG);
    t.eq(J(types(app)), J(['Toaster', 'Lamp']), '…my own buttons again');
    app.run(`kitOpen(${J(BIG)})`);
    t.includes(html(app), 'not in that business', '…its page shows nothing');

    const bad = '<img src=x onerror=1>';
    const j = cloud(ROWS().concat([{ o: BIG, id: id(70), k: 'p', n: bad, d: { items: [bad, 7, null, ' '] }, r: 1 }, { o: BIG, id: '"><b>', k: 'p', n: 'Bad id', d: { items: ['a'] }, junk: 1 },
      { o: BIG, id: id(72), k: 'x', n: 'Bad kind', d: { items: ['a'] } }, { o: BIG, id: id(73), k: 'p', n: 'Empty', d: { items: [] } }, { o: BIG, id: id(74), k: 'm', d: null }]));
    j.rows[3].d.qp = 9;
    const a2 = await phone(j);
    t.eq(stored(a2).rows.length, 6, 'rows PATGo could never have made are dropped');
    t.eq(stored(a2).rows.find(r => r.id === DESK).d.qp, undefined, '…and a tile that doesn’t exist');
    a2.run(`kitOpen(${J(BIG)})`);
    t.ok(html(a2).includes('&lt;img src=x') && !html(a2).includes(bad), 'a name is only ever text');
    t.ok(a2.fn('_bugSensitiveTerms')().terms.includes('Workshop'), 'a problem report hides the shared names too');
    const raw = a2.run("localStorage.getItem('pat:kit')");
    a2.run("localStorage.setItem('pat:kit', '{not json')");
    t.eq(a2.run(`kitOf(${J(BIG)})`), null, 'unreadable: nothing shared, no throw');
    const rec = JSON.parse(raw); rec.u = ED;
    a2.run(`localStorage.setItem('pat:kit', ${J(J(rec))})`);
    t.eq(a2.run(`kitOf(${J(BIG)})`), null, 'another account’s is never used');
    await a2.run(`_bizClient().then((c) => kitRead(c, ${J(O.id)}))`); a2.stop();
    t.eq(calls(j, 'business_kit').pop().body.have, '', '…nor is its stamp sent');
    t.eq(stored(a2).u, O.id, '…and the read makes it this account’s');
    t.eq(J(a2.run('RESET_KEY_PLAN.filter(r => r[0] === "KIT_KEY").map(r => r[2])')), J(['work']), 'every level of Reset clears it');
    t.ok(a2.run('STORE_JSON.some(r => r[0] === "KIT_KEY" && r[2] === "object")'), 'kept aside if it can’t be read');
    t.excludes(read('backup.js') + read('setup.js'), 'KIT_KEY', 'not in a backup or a setup file');
    const old = cloud(); old.noSql = true;
    const a3 = await phone(old);
    t.eq(J(a3.run('kitBusinesses().length')), '0', 'no V177 SQL: nothing offered');
    open(a3, BIG);
    t.eq(J(types(a3)), J(['Toaster', 'Lamp']), '…the test screen as it was');

    for (const skip of ['kit.js', 'business.js']) {
      const none = freshApp({ skip: [skip], tolerateLoadErrors: true });
      let drew = '';
      try {
        drew = none.run("state.newForm = { name: '', site: 'S1', engineer: 'A', prefix: '', startNo: '1', show: true, clientId: '', siteId: '' }; createSession(); state.failModalOpen = true; state.presetSheetOpen = true; render(); document.getElementById('app').innerHTML + renderSettingsItems() + renderSettingsFails() + renderSettingsMultiPick()");
      } catch (e) { drew = 'threw ' + e.message; }
      t.ok(drew.includes('data-action="quick-pick"') && drew.includes('data-action="fail-reason"') && drew.includes('Switch preset'), `without ${skip}: the test screen and the pages as before`);
    }
  });

  /* ------------------------------------------------------------------ 121i */
  await t.group('121i — Smart Quick Pick: its row follows the job’s preset, and still adds what I’ve logged there (6B)', async () => {
    const srv = cloud();
    const app = await phone(srv);
    app.run("state.sqpEnabled = true; state.sqpHistory = {}");
    open(app, ONE);
    app.run("state.form.location = 'Kitchen'");
    t.eq(J(types(app)), J(['Toaster', 'Lamp']), 'my own job in the Kitchen: my own row');
    open(app, BIG);
    app.run("state.form.location = 'Kitchen'");
    t.eq(J(types(app)), J(['Drill', 'Grinder']), 'a Big Co job in the same Kitchen: the business’s, not the row kept from mine');
    srv.rows.find(r => r.id === SHOP).d = { items: ['Press'] }; srv.rows[0].r++;
    await readAll(app);
    app.run("setView('overview'); setView('entry'); state.form.location = 'Kitchen'");
    t.eq(J(types(app)), J(['Press']), 'the preset changed by someone: its new row, in the same place');
    app.run(`switchPresetFromSheet(${J(OFFICE)})`);
    app.run("state.form.location = 'Kitchen'");
    t.eq(J(types(app)), J(['Kettle', 'iPad', 'Desk Fan']), 'a switched preset: its own row');
    for (let i = 0; i < 4; i++) app.run("recordSqpUsage('Kitchen', 'Waffle Maker')");
    open(app, BIG);
    app.run("state.form.location = 'Kitchen'");
    t.ok(types(app).includes('Waffle Maker'), 'an item I’ve often logged there still comes in');
  });

  /* ------------------------------------------------------------------ 121j */
  await t.group('121j — release: V177, cache pat-v177, What’s new one line, About V177 / V176 / V175, kit.js wired in', () => {
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION'), 'V177', 'APP_VERSION V177');
    t.eq(rel.run('WELCOME_VERSION'), 'V177', 'What’s new rolled (a feature release)');
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v177';", 'cache key pat-v177');
    t.includes(read('sw.js'), "  './kit.js',            // V177", 'kit.js precached');
    const idx = read('index.html');
    t.ok(idx.indexOf('src="places.js"') < idx.indexOf('src="kit.js"') && idx.indexOf('src="kit.js"') < idx.indexOf('src="scanner.js"'), 'kit.js after business.js, before the input files');
    const core = read('render-core.js');
    const at = core.indexOf('<ul class="welcome-list sheet-scroll">');
    const copy = core.slice(at, core.indexOf('</ul>', at));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line');
    t.includes(copy, '<li><strong>One setup for the whole business.</strong>', '…the shared setup');
    t.includes(copy, 'Working on your own, nothing changes.</li>', '…and that nobody else is touched');
    const help = read('render-help.js');
    const x = help.indexOf('<p><strong>V177</strong>'), y = help.indexOf('<p><strong>V176</strong>'), z = help.indexOf('<p><strong>V175</strong>');
    t.ok(x > -1 && y > x && z > y, 'About: V177, V176, V175');
    t.eq((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).length, 3, 'About: three versions');
    t.includes(help, 'One setup for the whole business: the Owner ticks', 'About: V177’s line');
    t.includes(read('kit.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'the copyright');
  });
};
