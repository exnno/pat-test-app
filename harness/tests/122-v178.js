/* PATGo harness — group 122: V178, a business's shared descriptions, and likely typos.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R88 (16 Dec, Peter — 1C 3A 4A 8A, 9 with no approval step; then "use both
   lists"). Olive (103's stand-in) is in Big Co (her main), Other Co (an Engineer) and
   One Ltd (a business of one). The cloud here is a small copy of the V178 functions'
   rules; the rules themselves are the SQL's (122g), proved in a real Postgres 16 with a
   Supabase stand-in (the whole schema.sql twice; V177's schema + the migration twice; 48
   scenario checks each way; seventeen broken copies each caught; two people adding at
   once; isolation 41a–41c).

     122a  SUGGESTIONS. The business's first, then the person's own; five in all; the own
           only on every other job, the example and the tutorials; a fixed spelling never.
     122b  ADDING. A new word on the business's job goes on its list, not the own one, with
           nothing said; with no signal it waits; Multi Pick, bulk Type, an import.
     122c  SENDING. Once each; what had been fixed stays off; each kind of refusal.
     122d  READING. Only what is newer; removed and respelt ones; the whole list when the
           phone holds nothing; an answer overtaken; leaving; junk; another account's.
     122e  THE PAGE. Who may change; fix, take off, add; exactly the calls; Back.
     122f  SHARING and stopping. Only the Owner; asked first; own list untouched.
     122g  the SQL in step (schema.sql's last section); Q1–Q6; isolation 41a–41c.
     122h  TYPOS. Real slips found, real words left alone; It's right; the odd one of two.
     122i  TYPOS on the pages: the own list (V95's question) and the business's.
     122j  release: V178; cache pat-v178; What's new one line; About V178 / V177 / V176;
           words.js wired in; without it. */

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

// The cloud: rows [key, words|null, what it became, change number] per business.
function cloud(words, role) {
  const srv = K.cloud();
  srv.businesses = [{ id: BIG, name: 'Big Co', role: role || 'owner', is_default: true, members: 3 },
    { id: TWO, name: 'Other Co', role: 'engineer', is_default: false, members: 5 },
    { id: ONE, name: 'One Ltd', role: 'owner', is_default: false, members: 1 }];
  srv.words = { [BIG]: (words || ['Kettle', 'Kettle Base', 'Ketchup Pump', 'Urn']).map((w, i) => [w.toLowerCase(), w, '', i + 1]) };
  srv.rpc = []; srv.refuse = {}; srv.noSql = false; srv.hold = null;
  const top = (o) => Math.max(0, ...(srv.words[o] || []).map(r => r[3]));
  srv.put = (o, k, w, to) => { const n = top(o) + 1; srv.words[o] = (srv.words[o] || []).filter(r => r[0] !== k).concat([[k, w, to || '', n]]); };
  const no = (code) => json({ code: 'P0001', message: code, details: null, hint: null }, 400);
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const p = String(url).split('?')[0].replace(/^https:\/\/[^/]+/, '');
    if (p === '/rest/v1/rpc/my_businesses') return json(srv.businesses);
    const m = /^\/rest\/v1\/rpc\/(business_words|words_\w+)$/.exec(p);
    if (!m) return base(url, init);
    const fn = m[1], b = init.body ? JSON.parse(init.body) : {};
    srv.rpc.push({ fn, body: b });
    if (srv.noSql) return json({ code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache`, details: null, hint: null }, 404);
    const r0 = srv.refuse[fn] && (typeof srv.refuse[fn] === 'string' ? srv.refuse[fn] : srv.refuse[fn][b.o]);
    if (r0) return no(r0);
    if (fn === 'business_words') {
      const out = {};
      srv.businesses.forEach(({ id: o }) => {
        if (!top(o)) return;
        const had = (b.have[o] || 0) > top(o) ? 0 : (b.have[o] || 0);
        if (had >= top(o)) return;
        out[o] = Object.assign({ n: top(o), rows: srv.words[o].filter(r => r[3] > had && (had || r[1] || r[2])).map(r => (r[1] ? [r[0], r[1]] : r[2] ? [r[0], null, r[2]] : [r[0], null])) }, had ? {} : { all: true });
      });
      const ans = json(out);
      if (srv.hold) await srv.hold();
      return ans;
    }
    const rows = srv.words[b.o] = srv.words[b.o] || [], live = (k) => rows.find(r => r[0] === k && r[1]);
    if (fn === 'words_add') {
      if (!rows.some(r => r[1])) return no('patgo_word_off');
      const fixed = [];
      b.list.forEach((w) => { const k = w.toLowerCase(), r = rows.find(x => x[0] === k); if (r && r[2] && !b.again) fixed.push([k, r[2]]); else if (!live(k)) srv.put(b.o, k, w); });
      return json({ added: b.list.length - fixed.length, fixed });
    }
    if (fn === 'words_fix') { const nk = b.new.toLowerCase(); if (!live(b.old.toLowerCase())) return no('patgo_word_gone'); if (!live(nk)) srv.put(b.o, nk, b.new); if (nk !== b.old.toLowerCase()) srv.put(b.o, b.old.toLowerCase(), null, b.new); else srv.put(b.o, nk, b.new); return json(true); }
    if (fn === 'words_remove') { srv.put(b.o, b.old.toLowerCase(), null); return json(true); }
    if (fn === 'words_share') { b.list.forEach(w => srv.put(b.o, w.toLowerCase(), w)); return json({ added: b.list.length }); }
    if (fn === 'words_stop') { rows.filter(r => r[1]).forEach(r => srv.put(b.o, r[0], null)); return json(1); }
    return no('what');
  };
  return srv;
}
const calls = (srv, fn) => srv.rpc.filter(c => c.fn === fn).map(c => c.body);
const stored = (app) => JSON.parse(app.run("localStorage.getItem('pat:words')") || 'null');
async function readAll(app) { await app.run(`_bizClient().then((c) => businessRead(c, ${J(O.id)}))`); await tick(2); app.stop(); }
async function send(app) { await app.run(`_bizClient().then((c) => wordsSend(c, ${J(O.id)}))`); app.stop(); }
const OWN = ['Kettle', 'Kettle Lead', 'Ketle', 'Toaster'];
async function phone(srv, read1 = true) {
  const app = K.phone(srv, srv.businesses.map(b => ({ id: b.id, name: b.name, role: b.role, def: b.is_default, n: b.members })));
  app.run(`state.descriptions = ${J(OWN)}; state.itemPresets = [{ id: 'm', name: 'M', items: ['Drill'] }]; state.activePresetId = 'm'; syncItemTypesFromActivePreset();
    state.cloud = Object.assign({}, state.cloud, { status: 'signed-in' }); state.readingsEnabled = false;`);
  if (read1) await readAll(app);
  return app;
}
let jobN = 0;
function open(app, biz, extra) {
  const j = `job${++jobN}`;
  app.run(`state.sessions.unshift(Object.assign({ id: ${J(j)}, site: 'S', name: 'N', date: '2026-12-16', engineer: 'Olive', items: [], businessId: ${J(biz)}, createdAt: 1 }, ${J(extra || {})})); openSession(${J(j)});`);
  app.stop();
  return j;
}
const job = (app, j) => app.state().sessions.find(s => s.id === j);
const html = (app) => { app.run('render()'); return app.doc.getElementById('app').innerHTML; };
const sug = (app, q) => J(app.run(`computeSuggestions(${J(q)})`));
const log = (app, type) => { app.run(`state.form.itemType = ${J(type)}; state.form.location = 'Bay 1'; passClicked()`); app.stop(); };
const input = (app, action, value) => app.run(`INPUT_ACTIONS[${J(action)}](${J(value)}, {})`);
const sheetText = (app) => { const s = app.doc.querySelectorAll('.bulk-sheet'); return s.length ? s[s.length - 1].innerHTML : ''; };
const press = (app, i) => { const b = app.doc.getElementById(i); if (b.click) b.click(); else b.dispatchEvent({ type: 'click' }); };
const list = (app) => J(app.run(`wordsOf(${J(BIG)}).list`));

module.exports = async function () {
  /* ------------------------------------------------------------------ 122a */
  await t.group('122a — suggestions: the business’s first, then my own, on its jobs only; a fixed spelling never', async () => {
    const off = await phone(cloud([]));
    open(off, BIG);
    t.eq(sug(off, 'ket'), J(['Kettle', 'Kettle Lead', 'Ketle']), 'nothing shared: my own, as before');

    const srv = cloud();
    const app = await phone(srv);
    open(app, BIG);
    t.eq(sug(app, 'ket'), J(['Ketchup Pump', 'Kettle', 'Kettle Base', 'Kettle Lead', 'Ketle']), 'a Big Co job: its three, then my own two — each word once');
    t.eq(sug(app, 'ase'), J(['Kettle Base']), '…the middle of a word too');
    t.eq(sug(app, 'toa'), J(['Toaster']), '…and one only I have');
    srv.put(BIG, 'kettle hob', 'Kettle Hob'); srv.put(BIG, 'kettle iron', 'Kettle Iron');
    await readAll(app);
    t.eq(sug(app, 'ket'), J(['Ketchup Pump', 'Kettle', 'Kettle Base', 'Kettle Hob', 'Kettle Iron']), 'five at most: my own only fill what’s left');
    srv.put(BIG, 'ketle', null, 'Kettle');
    await readAll(app);
    t.eq(sug(app, 'ketl'), J([]), 'a spelling the business fixed isn’t offered from my own list');
    open(app, TWO);
    t.eq(sug(app, 'ket'), J(['Kettle', 'Kettle Lead', 'Ketle']), 'a job of a business that shares nothing: my own, all of it');
    open(app, ONE);
    t.eq(sug(app, 'ket'), J(['Kettle', 'Kettle Lead', 'Ketle']), 'my own business’s: my own');
    open(app, '');
    t.includes(sug(app, 'ket'), 'Ketchup Pump', 'a job that names no business: the main one’s');
    open(app, BIG, { [app.run('DEMO_SESSION_FLAG')]: true });
    t.excludes(sug(app, 'ket'), 'Ketchup Pump', 'the example job: my own');
    open(app, BIG);
    app.run('_tut = {}');
    t.excludes(sug(app, 'ket'), 'Ketchup Pump', 'a tutorial: my own');
    t.eq(app.run('wordsNoteHTML()'), '', '…and no line about the business’s');
    app.run('_tut = null');
    t.eq(J(app.state().descriptions), J(OWN), 'my own list never touched');
  });

  /* ------------------------------------------------------------------ 122b */
  await t.group('122b — a new word on the business’s job goes on its list, quietly; my own stays as it is', async () => {
    const srv = cloud();
    const app = await phone(srv);
    const j = open(app, BIG);
    app.run('navigator.onLine = false');
    const said = app.toasts.length;
    log(app, 'waffle press');
    t.eq(job(app, j).items[0].itemType, 'Waffle Press', 'logged as typed');
    t.eq(app.toasts.length, said, '…not a word said');
    t.eq(sheetText(app), '', '…nothing asked');
    t.eq(J(app.state().descriptions), J(OWN), 'my own list isn’t given it');
    t.eq(sug(app, 'waf'), J(['Waffle Press']), '…and it’s suggested at once, with no signal');
    t.eq(J(stored(app).q), J([{ o: BIG, w: 'Waffle Press' }]), 'it waits for one');
    log(app, 'waffle press'); log(app, 'Kettle'); log(app, 'toaster');
    t.eq(J(stored(app).q.map(x => x.w)), J(['Waffle Press', 'Toaster']), 'each once; one already there never; one of my own is new to the business');
    app.run(`multiPickFire && (state.multiPick = { enabled: true, slots: [{ name: 'Set', items: ['Plinth Heater'] }] }); state.form.location = 'Bay 1'; multiPickFire(0)`); app.stop();
    t.ok(stored(app).q.some(x => x.w === 'Plinth Heater'), 'a Multi Pick too');
    app.run("state.selectedIndices = [0]; state.bulkEdit.typeValue = 'Foot Spa'; applyBulkType()"); app.stop();
    t.ok(stored(app).q.some(x => x.w === 'Foot Spa'), '…and bulk Type');
    t.eq(J(app.state().descriptions), J(OWN), '…none on my own');
    log(app, 'x'.repeat(101));
    t.eq(stored(app).q.length, 4, 'one too long for the list stays off it, never cut');
    const n = stored(app).q.length;
    app.run("addDescriptionIfNew('From A File')");
    t.ok(app.state().descriptions.includes('From A File') && stored(app).q.length === n, 'an import’s words are never put on the business’s');
    app.run("state.descriptions = state.descriptions.filter(d => d !== 'From A File')");
    open(app, ONE);
    log(app, 'lava lamp');
    t.ok(app.state().descriptions.includes('Lava Lamp') && stored(app).q.length === n, 'my own job: my own list, as before');
    t.eq(calls(srv, 'words_add').length, 0, '(nothing was sent without a signal)');
    app.run('navigator.onLine = true');
    await app.run(`_bizReadOwed = false; _bizClient().then((c) => businessMaybeRead(c, ${J(O.id)}))`); app.stop();
    t.eq(J(calls(srv, 'words_add')), J([{ o: BIG, list: ['Waffle Press', 'Toaster', 'Plinth Heater', 'Foot Spa'], again: false }]), 'a signal: all of it in one call, with the next sync');
    app.run('navigator.onLine = true');
  });

  /* ------------------------------------------------------------------ 122c */
  await t.group('122c — sending: once each, what was fixed stays off, and a refusal never costs anything', async () => {
    const srv = cloud();
    const app = await phone(srv);
    open(app, BIG);
    srv.put(BIG, 'urm', null, 'Urn');
    log(app, 'Urm'); log(app, 'Hay Steamer');
    await send(app);
    t.eq(stored(app).q.length, 0, 'sent: nothing left waiting');
    t.includes(list(app), 'Hay Steamer', '…the new one stays on the list here before the next read');
    t.excludes(list(app), 'Urm', '…one the business had already fixed comes off');
    t.eq(sug(app, 'urm'), J([]), '…and isn’t suggested');
    log(app, 'Urm');
    t.eq(stored(app).q.length, 0, '…nor sent again');
    await readAll(app);
    t.eq(JSON.parse(list(app)).filter(w => w === 'Hay Steamer').length, 1, 'read back: there once');
    await send(app);
    t.eq(calls(srv, 'words_add').length, 1, 'nothing owed: nothing sent');

    log(app, 'Plate One');
    for (const [code, kept] of [['patgo_place_signed_out', 1], ['patgo_place_plan', 1], ['patgo_word_full', 0]]) {
      srv.refuse.words_add = code;
      const said = app.toasts.length;
      await send(app);
      t.eq(stored(app).q.length, kept, `${code}: ${kept ? 'waits' : 'let go'}`);
      t.eq(app.toasts.length, said, '…and nothing said mid-job');
    }
    srv.refuse = {}; srv.noSql = true;
    log(app, 'Plate Two'); await send(app);
    t.eq(stored(app).q.length, 1, 'no V178 SQL: waits');
    srv.noSql = false;
    // one business's ended plan never holds up another's
    srv.words[TWO] = [['x', 'X', '', 1]];
    await readAll(app);
    open(app, BIG); log(app, 'Big Word');
    open(app, TWO); log(app, 'Two Word');
    srv.refuse.words_add = { [BIG]: 'patgo_place_plan' };
    await send(app);
    t.eq(J(stored(app).q.map(x => x.w)), J(['Big Word']), 'one plan ended: the other business’s still goes');
    srv.refuse = {};
    open(app, BIG);
    for (let i = 0; i < 205; i++) app.run(`wordsLearn(wordsForJob(activeSession()), 'Bulk ${i}')`);
    app.stop(); srv.rpc.length = 0;
    await send(app);
    t.eq(J(calls(srv, 'words_add').map(c => c.list.length)), J([200, 6]), 'two hundred at a time');
    t.eq(stored(app).q.length, 0, '…until all have gone');
  });

  /* ------------------------------------------------------------------ 122d */
  await t.group('122d — reading: only what is newer; leaving; junk; another account’s; not in a backup', async () => {
    const srv = cloud();
    const app = await phone(srv);
    t.eq(J(calls(srv, 'business_words')[0].have), J({}), 'the first read holds nothing');
    t.eq(stored(app).orgs[BIG].n, 4, '…the last change number kept');
    await readAll(app);
    t.eq(J(calls(srv, 'business_words').pop().have), J({ [BIG]: 4 }), 'the next says the last it has');
    srv.put(BIG, 'urn', null); srv.put(BIG, 'kettle', null, 'Water Kettle'); srv.put(BIG, 'water kettle', 'Water Kettle');
    await readAll(app);
    t.eq(list(app), J(['Ketchup Pump', 'Kettle Base', 'Water Kettle']), 'taken off, respelt and added: all three arrive');
    t.ok(!stored(app).orgs[BIG].rows.some(r => r[0] === 'urn') && stored(app).orgs[BIG].rows.some(r => r[0] === 'kettle' && r[2] === 'Water Kettle'), '…a removal leaves nothing here, a fix is remembered');
    srv.put(BIG, 'urn', 'URN'); await readAll(app);
    t.includes(list(app), 'URN', 'one put back comes back');
    const s = J(stored(app));
    srv.noSql = true; await readAll(app);
    t.eq(J(stored(app)), s, 'a failed read changes nothing'); srv.noSql = false;
    // the cloud's list is shorter than this phone thinks (a project put back): all of it
    srv.words[BIG] = [['only', 'Only', '', 1]];
    await readAll(app);
    t.eq(list(app), J(['Only']), 'a number the cloud never reached: the whole list, in place of this one');

    // an answer overtaken by another read
    srv.put(BIG, 'late', 'Late');
    srv.hold = async () => { srv.hold = null; app.run(`const r = JSON.parse(localStorage.getItem('pat:words')); r.orgs[${J(BIG)}] = { n: 9, rows: [['newer', 'Newer']] }; localStorage.setItem('pat:words', JSON.stringify(r))`); };
    await readAll(app);
    t.eq(list(app), J(['Newer']), 'an answer overtaken by a newer read is let go');

    // a stored row that can't be read
    app.run(`const r2 = JSON.parse(localStorage.getItem('pat:words')); r2.orgs[${J(BIG)}] = { n: 2, rows: [['a', 'A'], 7] }; localStorage.setItem('pat:words', JSON.stringify(r2))`);
    await readAll(app);
    t.eq(J(calls(srv, 'business_words').pop().have), J({}), 'something unreadable here: it asks for the whole list');
    t.eq(list(app), J(['Late', 'Only']), '…and has it again');

    // leaving
    open(app, BIG); log(app, 'Unsent');
    const list0 = app.run("localStorage.getItem('pat:businesses')");
    app.run("const l = JSON.parse(localStorage.getItem('pat:businesses')); l.list = l.list.slice(1); localStorage.setItem('pat:businesses', JSON.stringify(l))");
    t.eq(app.run(`wordsOf(${J(BIG)}).on`), false, 'no longer in the business: none of it is used');
    app.run(`localStorage.setItem('pat:businesses', ${J(list0)})`);
    srv.businesses = srv.businesses.slice(1); srv.refuse.business_words = 'x'; srv.rpc.length = 0;
    await readAll(app);
    t.eq(calls(srv, 'words_add').length, 0, 'out of the business: what was waiting for it is never sent');
    t.eq(J([stored(app).orgs, stored(app).q]), J([{}, []]), '…off the phone as soon as the businesses are read, with what was waiting');
    app.run(`wordsOpen(${J(BIG)})`);
    t.includes(html(app), 'not in that business', '…its page shows nothing');

    const bad = '<img src=x onerror=1>';
    const j = cloud(); j.words[BIG].push([bad, bad, '', 5], ['n', 7, '', 6], ['', 'No key', '', 7], ['long', 'y'.repeat(101), '', 8]);
    j.words['"><b>'] = [['z', 'Z', '', 1]];
    const a2 = await phone(j);
    t.eq(JSON.parse(list(a2)).length, 5, 'rows PATGo could never have made are dropped');
    a2.run(`wordsOpen(${J(BIG)})`);
    t.ok(html(a2).includes('&lt;img src=x') && !html(a2).includes(bad), 'a word is only ever text');
    t.ok(a2.fn('_bugSensitiveTerms')().terms.includes('Ketchup Pump'), 'a problem report hides the shared words too');
    const raw = a2.run("localStorage.getItem('pat:words')");
    a2.run("localStorage.setItem('pat:words', '{not json')");
    t.eq(a2.run(`wordsOf(${J(BIG)}).on`), false, 'unreadable: nothing shared, no throw');
    const rec = JSON.parse(raw); rec.u = ED; rec.q = [{ o: BIG, w: 'Theirs' }]; rec.ok = ['a|b'];
    a2.run(`localStorage.setItem('pat:words', ${J(J(rec))})`);
    t.eq(a2.run(`wordsOf(${J(BIG)}).on`), false, 'another account’s is never used');
    await a2.run(`_bizClient().then((c) => wordsRead(c, ${J(O.id)}))`); a2.stop();
    t.eq(J(calls(j, 'business_words').pop().have), J({}), '…nor its numbers sent');
    t.eq(calls(j, 'words_add').length, 0, '…nor its words');
    t.eq(J([stored(a2).u, stored(a2).q]), J([O.id, []]), '…and the read makes it this account’s');
    t.eq(J(a2.run('RESET_KEY_PLAN.filter(r => r[0] === "WORDS_KEY").map(r => r[2])')), J(['work']), 'every level of Reset clears it');
    t.ok(a2.run('STORE_JSON.some(r => r[0] === "WORDS_KEY" && r[2] === "object")'), 'kept aside if it can’t be read');
    t.excludes(read('backup.js') + read('setup.js'), 'WORDS_KEY', 'not in a backup or a setup file');
  });

  /* ------------------------------------------------------------------ 122e */
  await t.group('122e — the page: who may change it, exactly the calls, and what is said (3A)', async () => {
    const srv = cloud(null, 'team_leader');
    const app = await phone(srv);
    t.includes(app.run('wordsBizHTML(businessList()[0], 0)'), 'Shared list: 4 descriptions', 'the Business card counts it');
    t.eq(app.run('wordsBizHTML(businessList()[2], 2)'), '', '…nothing on a business of one');
    t.eq(app.run('wordsBizHTML(businessList()[1], 1)'), '', '…nor where nothing is shared and I’m not the Owner');
    app.run("setView('settingsDescriptions')");
    t.includes(html(app), 'Jobs for Big Co suggest its shared descriptions first, then these.', 'my own page says how the two work together');
    tap(app, 'words-open', BIG);
    let h = html(app);
    t.eq(app.state().view, 'businessWords', '…and opens the business’s');
    t.ok(h.includes('data-action="words-edit" data-arg="Urn"') && h.includes('id="words-add"') && !h.includes('words-stop') && !h.includes('words-filter'), 'a Team leader fixes and adds, but doesn’t stop it; four need no Find box');
    tap(app, 'back-to-settings');
    t.eq(app.state().view, 'settingsDescriptions', 'Back: my own page, where it was opened from');
    app.run("setView('cloudBusiness')"); tap(app, 'words-open', BIG); tap(app, 'back-to-settings');
    t.eq(app.state().view, 'cloudBusiness', '…or the Business page');
    tap(app, 'words-open', BIG);

    const j = open(app, BIG); log(app, 'Urn'); const was = J(job(app, j).items);
    tap(app, 'words-open', BIG); html(app);
    tap(app, 'words-edit', 'Urn');
    t.includes(sheetText(app), 'Items already logged don’t change', 'Fix says what it won’t do');
    app.doc.getElementById('name-sheet-input').value = ' Tea   Urn '; press(app, 'name-sheet-save');
    await until(() => list(app).includes('Tea Urn'));
    t.eq(J(calls(srv, 'words_fix')), J([{ o: BIG, old: 'Urn', new: 'Tea Urn' }]), 'a fix: exactly that, tidied');
    t.ok(!list(app).includes('"Urn"') && app.toasts.includes('Fixed for everyone'), '…the list follows, and it’s said');
    t.eq(J(job(app, j).items), was, '…no job is changed');
    html(app); tap(app, 'words-edit', 'Ketchup Pump'); press(app, 'name-sheet-delete');
    t.includes(sheetText(app), 'If someone types it again, it comes back', 'Take off says what follows');
    t.eq(calls(srv, 'words_remove').length, 0, '…nothing sent until confirmed');
    press(app, 'confirm-sheet-yes');
    await until(() => !list(app).includes('Ketchup'));
    t.eq(J(calls(srv, 'words_remove')), J([{ o: BIG, old: 'Ketchup Pump' }]), 'confirmed: that one');
    tap(app, 'words-add'); app.doc.getElementById('name-sheet-input').value = 'Kettle'; press(app, 'name-sheet-save');
    t.ok(app.toasts.includes('That’s already on the list'), 'adding one that’s there: said');
    tap(app, 'words-add'); app.doc.getElementById('name-sheet-input').value = 'urn'; press(app, 'name-sheet-save');
    await until(() => list(app).includes('urn'));
    t.eq(J(calls(srv, 'words_add').pop()), J({ o: BIG, list: ['urn'], again: true }), 'added by hand: even a spelling that had been fixed');

    app.run('navigator.onLine = false');
    t.eq(await app.run("wordsFix('Kettle', 'Kettles')"), false, 'no signal…');
    t.ok(app.toasts.includes('You need a signal to change the shared descriptions.'), '…said');
    app.run('navigator.onLine = true');
    srv.refuse.words_fix = 'patgo_word_gone';
    await app.run("wordsFix('Kettle', 'Kettles')");
    t.includes(sheetText(app), 'no longer on the shared list', 'someone got there first: in plain words');
    srv.refuse = {}; srv.noSql = true;
    await app.run("wordsFix('Kettle', 'Kettles')");
    t.includes(sheetText(app), 'the V178 database update', 'no V178 SQL: said');

    // finding one
    const many = cloud(Array.from({ length: 13 }, (_, i) => 'Item ' + 'abcdefghijklm'[i]));
    const a2 = await phone(many);
    tap(a2, 'words-open', BIG);
    t.includes(html(a2), 'id="words-filter"', 'a long list has a Find box');
    input(a2, 'words-filter', 'item c');
    h = html(a2);
    t.ok(h.includes('value="item c"') && (h.match(/style="display:none"/g) || []).length === 12, '…which a repaint keeps');

    const s2 = cloud(null, 'engineer');
    const eng = await phone(s2);
    tap(eng, 'words-open', BIG);
    h = html(eng);
    t.ok(h.includes('Ketchup Pump') && !/data-action="(words-(edit|add|share|stop)|typo-)/.test(h), 'an Engineer sees it all and changes none of it');
    eng.run("wordsEdit('Urn'); wordsAdd(); wordsShare(); wordsStop()");
    t.eq(sheetText(eng), '', '…not by any route');
    t.eq(await eng.run("wordsFix('Urn', 'Tea Urn')"), false, '…nor a fix');
    t.eq(s2.rpc.filter(c => c.fn !== 'business_words').length, 0, '…nothing sent');
  });

  /* ------------------------------------------------------------------ 122f */
  await t.group('122f — the Owner shares a copy, or stops; asked first; my own untouched (4A)', async () => {
    const srv = cloud([]);
    const app = await phone(srv);
    app.run("setView('settingsDescriptions')");
    t.includes(html(app), 'Everyone in Big Co uses their own descriptions.', 'my own page offers it');
    t.includes(app.run('wordsBizHTML(businessList()[0], 0)'), 'nobody new starts from scratch', '…and the Business card');
    tap(app, 'words-open', BIG);
    t.ok(html(app).includes('id="words-share"') && !html(app).includes('desc-list'), 'the page: just Share');
    app.run(`state.descriptions.push('z'.repeat(101))`);
    tap(app, 'words-share');
    const ask = sheetText(app);
    t.ok(ask.includes('A copy of your 4 descriptions goes to Big Co') && ask.includes('One looks like a typo') && ask.includes('One is too long to share'), 'it says how many, and what to look at');
    t.eq(calls(srv, 'words_share').length, 0, '…nothing sent until confirmed');
    press(app, 'confirm-sheet-yes');
    await until(() => app.run(`wordsOf(${J(BIG)}).on`));
    t.eq(J(calls(srv, 'words_share')), J([{ o: BIG, list: OWN }]), 'my list, as it is');
    t.eq(app.state().descriptions.length, 5, '…mine untouched');
    t.includes(html(app), 'id="words-stop"', 'the Owner can stop');
    tap(app, 'words-stop');
    t.includes(sheetText(app), 'with anything people have added to it', '…told what goes');
    press(app, 'confirm-sheet-yes');
    await until(() => !app.run(`wordsOf(${J(BIG)}).on`));
    t.eq(J(calls(srv, 'words_stop')), J([{ o: BIG }]), 'stopped');
    open(app, BIG);
    t.eq(sug(app, 'ket'), J(['Kettle', 'Kettle Lead', 'Ketle']), '…everyone back on their own');
    log(app, 'New One');
    t.ok(app.state().descriptions.includes('New One'), '…and new words go on it');
    const tl = await phone(cloud([], 'team_leader'));
    tl.run(`wordsOpen(${J(BIG)})`);
    t.excludes(html(tl), 'words-share', 'a Team leader can’t start one');
    tl.run('wordsShare(); wordsStop()');
    t.eq(sheetText(tl), '', '…by any route');
  });

  /* ------------------------------------------------------------------ 122g */
  await t.group('122g — the SQL in step; Q1–Q6; isolation 41a–41c', () => {
    const mig = read('supabase/v178-shared-descriptions.sql');
    const end = '-- ================================================================ end V178\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V178\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 9000, 'the migration has its definitions');
    t.ok(read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets them byte for byte, as schema.sql’s last section');
    t.includes(block, 'revoke all on public.business_words from public, anon, authenticated;', 'the table closed to the app');
    t.eq((block.match(/who := public\._word_gate\(o, true\);/g) || []).length, 4, 'fix, remove, share and stop: for managers (3A)');
    t.includes(block, 'who := public._word_gate(o, coalesce(again, false));', 'adding: anyone in the business, with no approval (9)');
    t.eq((block.match(/if public\.my_role\(o\) <> 'owner' then/g) || []).length, 2, 'only the Owner shares and stops (4A)');
    t.includes(block, "perform pg_advisory_xact_lock(hashtextextended('patgo_words:' || o::text, 0));", 'change numbers handed out one at a time');
    t.includes(block, 'x.n > t.had', 'only what is newer is sent');
    t.includes(block, 'where m.user_id = auth.uid()) s', 'only the businesses I’m in');
    t.excludes(block, 'public.sessions', 'no job is ever touched');
    for (let n = 1; n <= 6; n++) t.ok(new RegExp('^select ' + n + ", '", 'm').test(mig), `self-check Q${n}`);
    const iso = read('supabase/isolation-test.sql');
    for (const k of ['41a', '41b', '41c']) t.includes(iso, `['${k}|`, `isolation ${k}`);
    t.ok(iso.indexOf('using seat0;') > iso.indexOf("['41c|"), '…before the seat lines are cleared');
    t.notOk(/\.from\('business_words'\)/.test(read('words.js')), 'the app never reads the table itself');
  });

  /* ------------------------------------------------------------------ 122h */
  await t.group('122h — likely typos: real slips found, real words left alone, and what I said is right stays right', () => {
    const app = freshApp();
    const find = (l) => app.run(`typosFind(${J(l)}).map(r => r.w + ' > ' + r.to)`);
    const slips = { Ketle: 'Kettle', 'Extention Lead': 'Extension Lead', Moniter: 'Monitor', Toster: 'Toaster', 'Laptop Chager': 'Laptop Charger', Keybaord: 'Keyboard',
      'Office Ketle': 'Office Kettle', 'Fan Heatr': 'Fan Heater', Photocopeir: 'Photocopier', 'TV Montior': 'TV Monitor', Vacume: 'Vacuum', Hairdryer: 'Hair Dryer', MICROWVE: 'Microwave', 'OLD KETLE': 'OLD KETTLE', Ekttle: 'Kettle' };
    for (const w of Object.keys(slips)) t.eq(J(find([w])), J([w + ' > ' + slips[w]]), `${w} → ${slips[w]}`);
    const fine = ['Heated Towel Rail', 'Monitors', 'Desk Lamp', 'Drier', 'Lead 1', 'Lead 2', 'Figure 8 Lead', 'Makita Charger', 'Cooker', 'Cooler', 'Plate Warmer', 'Chest Freezer', 'Table Saw', 'Band Saw', 'Walkie Talkie',
      'Stairlift', 'PA System', 'Hob', 'Fridge Freezer', 'Patient Monitor', 'Zorbulator', 'Zorbulators', 'Bay A', 'Crock Pot', 'Pager'];
    t.eq(J(find(fine)), J([]), 'ordinary words, makes, plurals and numbers: none pointed out');
    t.eq(J(find(app.run('DEFAULT_DESCRIPTIONS'))), J([]), '…nor the built-in list');
    t.eq(J(find(['old ketle'])), J(['old ketle > old kettle']), 'small letters stay small');
    // two nobody knows, nearly the same
    t.eq(J(find(['Zorbulator', 'Zorbulater'])), J(['Zorbulater > Zorbulator']), 'two nearly the same: the later one');
    t.eq(J(find(['Zorbulatr', 'Zorbulator'])), J(['Zorbulatr > Zorbulator']), '…or the one with a letter missing');
    app.run("state.sessions = [{ id: 'a', items: [{ itemType: 'Zorbulater' }, { itemType: 'zorbulater' }, { itemType: 'Zorbulator' }] }]");
    t.eq(J(find(['Zorbulator', 'Zorbulater', 'X'])), J(['Zorbulator > Zorbulater']), '…or the one used less');
    t.eq(J(find(['Zorbulator Red', 'Zorbulater Blue'])), J([]), 'different things with a word alike: no');
    t.eq(J(find(['Glow Stick', 'Glowstick'])), J(['Glowstick > Glow Stick']), 'the same words spaced two ways');
    app.run("state.descriptions = ['Ketle', 'Toster']; setView('settingsDescriptions')");
    tap(app, 'typo-ok', 'Ketle');
    t.eq(J(find(['Ketle', 'Toster'])), J(['Toster > Toaster']), 'It’s right: not pointed out again');
    t.eq(J(JSON.parse(app.run("localStorage.getItem('pat:words')")).ok), J(['ketle|kettle']), '…kept on the phone, signed in or not');
    const t0 = Date.now();
    app.run("const L = []; for (let i = 0; i < 5000; i++) L.push('Z' + Array.from({ length: 7 }, (_, j) => String.fromCharCode(97 + (i * (j + 3) * 7 + j * i % 11) % 26)).join('') + ' Unit'); typosFind(L)");
    t.ok(Date.now() - t0 < 3000, 'a full list of 5,000 is quick');
  });

  /* ------------------------------------------------------------------ 122i */
  await t.group('122i — typos on the pages: my own list for everyone, the business’s for who manages it', async () => {
    const app = freshApp();   // solo, never signed in
    app.run("state.descriptions = ['Kettle', 'Ketle', 'Toster']; state.sessions = [{ id: 'a', site: 'S', items: [{ id: 'i', itemType: 'Toster', result: 'pass' }] }]; setView('settingsDescriptions')");
    let h = html(app);
    t.ok(h.includes('Likely typos (2)') && h.includes('<s>Ketle</s>') && h.includes('<strong>Kettle</strong>') && h.includes('aria-label="Fix Ketle to Kettle"'), 'working on your own: pointed out, with a Fix');
    t.excludes(h, 'words-open', '…and nothing about a business');
    t.includes(app.run("settingsPageSubtitle('settingsDescriptions')"), '3 descriptions · 2 likely typos', 'the Settings row says so');
    tap(app, 'typo-fix', 'Ketle');
    t.eq(J(app.state().descriptions), J(['Kettle', 'Toster']), 'one tap: fixed, with no second Kettle');
    html(app); tap(app, 'typo-fix', 'Toster');
    t.includes(sheetText(app), 'is also used on 1 item in 1 unlocked job', 'one used on a job: asks about the items, as a fix by hand does');
    t.eq(app.state().sessions[0].items[0].itemType, 'Toster', '…nothing changed until answered');
    app.run(`state.descriptions = ${J(['Ketle', 'Toster', 'Moniter', 'Lapop', 'Printr', 'Keybaord', 'Vaccum', 'Shreder', 'Microwve', 'Chargr', 'Projecter', 'Hairdryer'])}`);
    h = html(app);
    t.ok((h.match(/data-action="typo-fix"/g) || []).length === 10 && h.includes('And 2 more, once these are done.'), 'ten at a time');
    app.run("[...document.querySelectorAll('.bulk-sheet')].forEach(e => e.remove())");
    app.run("state.descriptions = ['Kettle']");
    t.excludes(html(app), 'id="typos"', 'none: no card');
    app.run("state.newForm = { name: '', site: 'S1', engineer: 'A', prefix: '', startNo: '1', show: true, clientId: '', siteId: '' }; createSession()");
    app.run("state.form.itemType = 'Ketle'; state.form.location = 'X'; passClicked()");
    t.eq(J([(html(app).match(/.{40}typo.{40}/i) || [''])[0], (sheetText(app).match(/<h3[^>]*>([^<]*)/) || ['', ''])[1]]), J(['', '']), 'during a job: never');

    const srv = cloud(['Kettle', 'Ketle', 'Urn']);
    const two = await phone(srv);
    tap(two, 'words-open', BIG);
    t.ok(html(two).includes('Likely typos (1)') && html(two).includes('Fixing one changes the list for everyone.'), 'the business’s page: pointed out to who can fix it');
    await two.run("typoFix('Ketle')"); two.stop();
    t.eq(J(calls(srv, 'words_fix')), J([{ o: BIG, old: 'Ketle', new: 'Kettle' }]), 'one tap: fixed for everyone');
    t.eq(J(two.state().descriptions), J(OWN), '…my own list left alone');
    t.eq(list(two), J(['Kettle', 'Urn']), '…and the page has it');
  });

  /* ------------------------------------------------------------------ 122j */
  await t.group('122j — release: V178, cache pat-v178, What’s new one line, About V178 / V177 / V176, words.js wired in', () => {
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION'), 'V178', 'APP_VERSION V178');
    t.eq(rel.run('WELCOME_VERSION'), 'V178', 'What’s new rolled (a feature release)');
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v178';", 'cache key pat-v178');
    t.includes(read('sw.js'), "  './words.js',          // V178", 'words.js precached');
    const idx = read('index.html');
    t.ok(idx.indexOf('src="kit.js"') < idx.indexOf('src="words.js"') && idx.indexOf('src="words.js"') < idx.indexOf('src="scanner.js"'), 'words.js after business.js, before the input files');
    const core = read('render-core.js');
    const at = core.indexOf('<ul class="welcome-list sheet-scroll">');
    const copy = core.slice(at, core.indexOf('</ul>', at));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line');
    t.includes(copy, '<li><strong>Likely typos, pointed out.</strong>', '…the part everyone gets, first');
    t.includes(copy, 'so nobody new starts from scratch.</li>', '…then the shared list');
    const help = read('render-help.js');
    const x = help.indexOf('<p><strong>V178</strong>'), y = help.indexOf('<p><strong>V177</strong>'), z = help.indexOf('<p><strong>V176</strong>');
    t.ok(x > -1 && y > x && z > y, 'About: V178, V177, V176');
    t.eq((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).length, 3, 'About: three versions');
    t.includes(help, 'Likely typos are pointed out on Settings', 'About: V178’s line');
    t.includes(read('words.js'), '(c) 2026 Peter Birchley. All rights reserved.', 'the copyright');
    for (const skip of ['words.js', 'business.js']) {
      const none = freshApp({ skip: [skip], tolerateLoadErrors: true });
      let drew = '';
      try {
        drew = none.run("state.newForm = { name: '', site: 'S1', engineer: 'A', prefix: '', startNo: '1', show: true, clientId: '', siteId: '' }; createSession(); state.form.itemType = 'odd thing'; state.form.location = 'X'; passClicked(); render(); document.getElementById('app').innerHTML + renderSettingsDescriptions() + JSON.stringify(computeSuggestions('odd'))");
        none.stop && none.stop();
      } catch (e) { drew = 'threw ' + e.message; }
      t.ok(drew.includes('data-action="quick-pick"') && drew.includes('Saved descriptions') && drew.endsWith('["Odd Thing"]'), `without ${skip}: the test screen, the page and my own list as before`);
    }
  });
};
