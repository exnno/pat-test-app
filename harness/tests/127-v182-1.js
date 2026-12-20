/* PATGo harness — group 127: V182.1, an Engineer deletes in a team.
   (c) 2026 Peter Birchley. All rights reserved.

   Peter, 19 Dec — F1 A, F2 A. Found by reading: since V113 the cloud has refused every delete an
   Engineer's phone sends in a business of two or more. The phone took that for a failed sync and
   sent it again for ever, with everything after it waiting.

     127a  a delete held up by V182 (refused in its batch) is asked about instead: the job stays in
           the cloud and off this phone, the new work goes up, and it's said once.
     127b  its own to delete: 'deleted' / 'gone' settle it; 'left', a plan ended and no V182.1 SQL
           leave it waiting — never an error, and nothing else waits for it.
     127c  a photo: taken off through photos_drop with the time it went; one whose job was locked
           first stays, said once and never asked again; uploads go on; no SQL — it waits.
     127d  the bin: an Engineer is asked about a team's job in the cloud; waiting → Take back;
           anyone else, a job never sent, an empty one: exactly as before.
     127e  the sheet and the call, from the job on this phone.
     127f  a list of businesses that's missing or out of date: the first refusal says so.
     127g  the SQL in step; X1–X6; the older rules still in it; isolation 46a.
     127h  release: a hotfix — cache pat-v182-1, V182 still, no What's new.

   ⚠ The database's side was proved in a real Postgres 16 with a Supabase stand-in: the whole
   schema.sql twice; V182's schema + the migration twice; 38 scenario checks each way; 13 broken copies, 12 caught (the
   thirteenth, photos_drop naming its caller when it looks, is said twice in the function). */

'use strict';

const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, withItem, freshApp } = require('../fixture');
const K = require('./108-v168.js').kit;
const { UID, OWN, TEAM, job, json } = K;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const WIPE = { code: '42501', details: null, hint: null, message: 'PATGo: only the business owner, a team leader or the office can delete this from the cloud' };
const NOSQL = (fn) => ({ code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache`, details: null, hint: null });

// 108's server, with V113's delete rule: a batch with one refused delete fails whole.
function server(o = {}) {
  const srv = K.fakeServer();
  srv.biz = [{ id: TEAM, name: 'Acme Testing Ltd', role: o.role || 'engineer', is_default: true, members: 3 }];
  srv.rpc = []; srv.drop = {}; srv.stay = []; srv.noSql = false; srv.open = false;
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const u = String(url), method = init.method || 'GET';
    let body = null; try { body = init.body ? JSON.parse(init.body) : null; } catch { body = null; }
    const m = /\/rest\/v1\/rpc\/(job_drop|photos_drop|ask_job_delete|cancel_job_delete|delete_requests)$/.exec(u);
    if (m) {
      srv.rpc.push({ fn: m[1], body });
      if (srv.noSql && /drop/.test(m[1])) return json(NOSQL(m[1]), 404);
      if (m[1] === 'job_drop') {
        const a = srv.drop[body.job] || 'asked';
        if (a === 'plan') return json({ code: '42501', message: 'patgo_plan_locked: ended' }, 403);
        if (a === 'deleted') { const r = srv.tables.sessions.find(x => x.id === body.job); if (r) { r.deleted = true; r.doc = {}; r.fp = null; } }
        return json(a);
      }
      if (m[1] === 'photos_drop') {
        for (const e of body.list) if (!srv.stay.includes(e.id)) { const r = srv.tables.photos.find(x => x.id === e.id); if (r) r.deleted = true; }
        return json(body.list.map(e => e.id).filter(id => srv.stay.includes(id)));
      }
      if (m[1] === 'delete_requests') return json(srv.rows || []);
      return json(m[1] === 'ask_job_delete' ? 'a1a1a1a1-0000-4000-8000-0000000000d1' : 'cancelled');
    }
    if (!srv.open && method === 'POST' && u.includes('/rest/v1/sessions') && [].concat(body).some(r => r.deleted === true)) { srv.refused = (srv.refused || 0) + 1; return json(WIPE, 403); }
    if (!srv.open && method === 'PATCH' && u.includes('/rest/v1/photos') && body && body.deleted === true) { srv.refused = (srv.refused || 0) + 1; return json(WIPE, 403); }
    return base(url, init);
  };
  srv.called = (fn) => srv.rpc.filter(c => c.fn === fn);
  return srv;
}
async function phone(srv, o = {}) {
  const app = await K.signedIn({ srv });
  app.run('photoThumbBlob = function () { return Promise.resolve(null); }');
  K.setPlans(app, {}, { list: o.list || [{ id: TEAM, role: o.role || 'engineer', def: true, n: 3 }] });
  app.stopTimer();
  return app;
}
async function sync(app, opts) {
  let out = null;
  try { out = await app.fn('syncPush')(opts || { pull: true }); } catch (e) { out = e; }
  app.stopTimer(); await tick(5);
  return out;
}
const tombs = (app, kind) => app.state().tombstones.filter(x => x.kind === kind).map(x => String(x.id));
async function sent(app, site, asset) {   // a job with an item, in the cloud
  const s = job(app, site, TEAM);
  if (asset) withItem(app, { assetNo: asset, result: 'fail' });
  await sync(app);
  return s;
}
const addPhoto = (app, s) => app.run(`photoAdd(${J(s.id)}, ${J(s.items[0].id)}, { blob: new Blob(['ZZJPEG127'.repeat(50)], { type: 'image/jpeg' }), w: 1280, h: 960, bytes: 400 })`);
const btn = (app, words) => {
  const s = app.doc.body.children.filter(c => c && /bulk-sheet/.test(c.className || '')).pop();
  const m = s && new RegExp('id="([^"]+)"[^>]*>' + words).exec(s.innerHTML);
  return m ? app.doc.getElementById(m[1]) : null;
};

module.exports = async function () {
  /* ------------------------------------------------------------------ 127a */
  await t.group('127a — a delete the cloud refused: asked about instead; new work goes up; said once', async () => {
    const srv = server(), app = await phone(srv), st = app.state();
    const gone = await sent(app, 'ZZGONE', 'ZZ127-1');
    t.ok(srv.sentJobs().includes(gone.id), 'set-up: the job is in the cloud');
    app.fn('deleteSession')(gone.id);
    const fresh = job(app, 'ZZNEW', TEAM); withItem(app, { assetNo: 'ZZ127-2' });
    app.toasts.length = 0;
    app.run('var __r = 0, __b = businessDelRefresh; businessDelRefresh = function () { __r++; return __b(); }');
    await sync(app);
    t.ok(srv.sentJobs().includes(fresh.id), 'the new job went up beside it');
    t.eq(srv.refused || 0, 0, 'no delete was put in a batch');
    t.eq(J(srv.called('job_drop').map(c => c.body)), J([{ job: gone.id }]), 'the cloud was asked about exactly that one');
    t.notOk(srv.tables.sessions.find(r => r.id === gone.id).deleted, 'the job is still in the cloud');
    t.eq(tombs(app, 'session').length, 0, 'it has left the ledger');
    t.ok(app.fn('syncPrunedList')().some(e => e.id === gone.id), '…and is noted as left in the cloud');
    t.eq(app.toasts.filter(x => /the business owner has been asked to delete it$/.test(x)).length, 1, 'said once');
    t.eq(app.run('__r'), 1, 'the requests are read again');
    await sync(app);
    t.eq(srv.called('job_drop').length, 1, 'the next run doesn’t ask again');
    t.notOk(st.sessions.some(s => s.id === gone.id), '…nor bring it back onto this phone');
  });

  /* ------------------------------------------------------------------ 127b */
  await t.group('127b — deleted / gone settle it; left, a plan ended, no SQL: it waits, and nothing waits for it', async () => {
    for (const a of ['deleted', 'gone']) {
      const srv = server(), app = await phone(srv), s = await sent(app, 'ZZ' + a, 'ZZ127-3');
      srv.drop[s.id] = a;
      app.fn('deleteSession')(s.id);
      app.run('var __n = null, __d = _syncJobDrops; _syncJobDrops = function (c, st, ids) { return __d(c, st, ids).then(function (n) { if (ids.length) __n = n; return n; }); }');
      await sync(app);
      t.ok(app.run('_syncLoad()').gone[s.id] && !app.run('_syncLoad()').sent[s.id], a + ': settled as gone from the cloud');
      t.eq(app.run('__n'), a === 'deleted' ? 1 : 0, '…counted only when it was this that deleted it');
      await sync(app);
      t.eq(srv.called('job_drop').length, 1, '…and never asked again');
    }
    for (const a of ['left', 'plan', 'nosql']) {
      const srv = server(), app = await phone(srv), s = await sent(app, 'ZZ' + a, 'ZZ127-4');
      srv.drop[s.id] = a; srv.noSql = a === 'nosql';
      app.fn('deleteSession')(s.id);
      const other = job(app, 'ZZAFTER', TEAM); withItem(app, { assetNo: 'ZZ127-5' });
      const was = app.run('_syncLoad().lastPushAt');
      await sync(app);
      t.ok(app.run('_syncLoad().lastPushAt') > was, a + ': the run finished, no error');
      t.ok(srv.sentJobs().includes(other.id), '…the other job went up');
      t.eq(J(tombs(app, 'session')), J([s.id]), '…the delete still waits');
    }
    const own = server({ role: 'owner' }), oa = await phone(own, { role: 'owner' });
    own.open = true;
    const s = await sent(oa, 'ZZOWNER', 'ZZ127-6');
    oa.fn('deleteSession')(s.id);
    await sync(oa);
    t.eq(own.called('job_drop').length, 0, 'an Owner: the ordinary delete, as before');
    t.eq(own.tables.sessions.find(r => r.id === s.id).deleted, true, '…which the cloud takes');
  });

  /* ------------------------------------------------------------------ 127c */
  await t.group('127c — photos: asked with the time they went; one that must stay is said once; uploads go on', async () => {
    const srv = server(), app = await phone(srv), s = await sent(app, 'ZZPH', 'ZZ127-7');
    const a = await addPhoto(app, s), b = await addPhoto(app, s);
    await sync(app);
    t.ok(srv.tables.photos.length === 2, 'set-up: both photos in the cloud');
    const at = Date.now();
    await app.fn('photoDelete')(a); await app.fn('photoDelete')(b);
    await tick(20); app.stopTimer();
    srv.stay = [b];
    const c = await addPhoto(app, s);
    app.toasts.length = 0;
    await sync(app);
    const call = srv.called('photos_drop');
    t.eq(call.length, 1, 'one call');
    t.eq(J(call[0].body.list.map(e => e.id).sort()), J([a, b].sort()), '…both photos');
    t.ok(call[0].body.list.every(e => Math.abs(Date.parse(e.at) - at) < 5000), '…each with when it was taken off');
    t.eq(srv.refused || 0, 0, 'never the old way');
    t.ok(srv.tables.photos.some(r => r.id === c), 'the new photo went up');
    const files = srv.calls.filter(x => x.method === 'DELETE' && x.url.includes('/storage/')).map(x => J(x.body)).join();
    t.ok(files.includes(a) && !files.includes(b), 'only the file of the one that went is removed');
    t.eq(app.toasts.filter(x => x === 'A photo you took off stays in the cloud — its job is locked').length, 1, 'the other: said once');
    const ph = app.run('_syncLoad()').ph.sent;
    t.ok(!ph[a] && !!ph[b], 'this phone knows which is still there');
    await sync(app);
    t.eq(srv.called('photos_drop').length, 1, 'not asked again');
    srv.noSql = true;
    await app.fn('photoDelete')(c); await tick(20); app.stopTimer();
    const d = await addPhoto(app, s);
    await sync(app);
    t.ok(srv.tables.photos.some(r => r.id === d), 'no V182.1 SQL: uploads still go on');
    t.ok(tombs(app, 'photo').includes(c), '…and the delete waits');
  });

  /* ------------------------------------------------------------------ 127d */
  await t.group('127d — the bin: an Engineer asks about a team’s job; everyone else as before', async () => {
    const srv = server(), app = await phone(srv), s = await sent(app, 'ZZBIN', 'ZZ127-8');
    const open = (id) => { K.closeSheets(app); app.fn('deleteSessionAsk')(id); return K.sheetText(app); };
    let h = open(s.id);
    t.includes(h, 'Ask to delete…', 'Ask to delete…');
    t.excludes(h, 'Delete everywhere', '…never Delete everywhere');
    t.includes(h, 'The business owner decides what is deleted, so this asks them.', '…saying who decides');
    app.fn('businessDelFromRows')(UID, [{ id: 'a1a1a1a1-0000-4000-8000-0000000000d1', kind: 'mine', business_id: TEAM, holder: UID, job_id: s.id, status: 'waiting', requested_at: new Date().toISOString() }]);
    h = open(s.id);
    t.includes(h, 'You’ve asked the business owner to delete this job.', 'asked already: said');
    t.excludes(h, 'Ask to delete…', '…not offered twice');
    btn(app, 'Take back request').click(); await tick(20);
    t.eq(J(srv.called('cancel_job_delete').map(c => c.body)), J([{ req: 'a1a1a1a1-0000-4000-8000-0000000000d1' }]), 'Take back: exactly that request');
    const never = job(app, 'ZZNEVER', TEAM); withItem(app, { assetNo: 'ZZ127-9' });
    t.includes(open(never.id), 'Delete everywhere', 'a job that never reached the cloud: deleted as before');
    const empty = await sent(app, 'ZZEMPTY', '');
    t.includes(open(empty.id), 'Delete everywhere', 'an empty job: deleted as before');
    empty.locked = true;
    t.includes(open(empty.id), 'Ask to delete…', '…not once it’s locked');
    for (const [role, n] of [['team_leader', 3], ['owner', 3], ['engineer', 1]]) {
      K.setPlans(app, {}, { list: [{ id: TEAM, role, def: true, n }] });
      t.includes(open(s.id), 'Delete everywhere', `${role}, ${n}: as before`);
    }
  });

  /* ------------------------------------------------------------------ 127e */
  await t.group('127e — the sheet and the call, from the job on this phone', async () => {
    const srv = server(), app = await phone(srv), s = await sent(app, 'ZZASK', 'ZZ127-10');
    app.fn('deleteSessionAsk')(s.id);
    btn(app, 'Ask to delete…').click(); await tick(5);
    const h = K.sheetText(app);
    t.includes(h, 'Ask the owner to delete this job?', 'V173’s sheet, in its asking form');
    t.includes(h, 'ZZASK', '…naming the job');
    t.includes(h, '1 job · 1 item', '…and what is in it');
    app.doc.getElementById('cloud-ask-reason-input').value = '  logged   twice ';
    app.doc.getElementById('cloud-del-yes').click(); await tick(30);
    t.eq(J(srv.called('ask_job_delete').map(c => c.body)), J([{ holder: UID, job: s.id, org: TEAM, reason: 'logged twice' }]), 'exactly holder, job, business, the tidied reason');
    t.ok(app.state().sessions.some(x => x.id === s.id), 'the job stays on the phone');
    t.eq(tombs(app, 'session').length, 0, '…and no delete is noted');
    const look = { row: { mine: true }, doc: {}, jobOrg: TEAM };
    t.eq(J(app.fn('cloudLookBinState')(look)), J({ show: true, can: true, own: true, why: '', ask: true }), 'their own job held only in the cloud: asked too');
    app.run("simpleHidesOnJob = function (x, k) { return k === 'delete' && x.businessId === '" + TEAM + "'; }");
    t.notOk(app.fn('cloudLookBinState')(look).show, '…unless the business has put deleting away (V181)');
  });

  /* ------------------------------------------------------------------ 127f */
  await t.group('127f — the list of businesses missing or out of date: the first refusal says so', async () => {
    const srv = server({ role: 'owner' }), app = await phone(srv, { role: 'owner' }), s = await sent(app, 'ZZSTALE', 'ZZ127-11');
    app.fn('deleteSession')(s.id);
    await sync(app, {});
    t.eq(srv.refused, 1, 'sent the ordinary way, refused');
    await sync(app, {});
    t.eq(srv.refused, 1, 'the next run doesn’t send it again');
    t.eq(srv.called('job_drop').length, 1, '…it asks');
    app.run("_syncWipeRefusedUid = 'someone-else'");
    t.notOk(app.run('_syncAsksToDelete()'), 'another account’s refusal is not this one’s');
    t.notOk(app.run("_syncNoteWipeRefusal({ message: 'patgo_plan_locked' })"), 'any other refusal isn’t this one');
  });

  /* ------------------------------------------------------------------ 127g */
  await t.group('127g — the SQL in step; X1–X6; isolation 46a', () => {
    const mig = read('supabase/v182-1-engineer-deletes.sql'), end = '-- ================================================================ end V182.1\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V182.1\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 4000, 'the migration has its definitions');
    t.ok(read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets them byte for byte, as schema.sql’s last section');
    t.includes(block, "if not (mine in ('team_leader','office') or (mine = 'engineer' and holder = me)) then", 'an Engineer asks about their own only');
    t.includes(block, 'if holder = me and public.can_wipe(org) then raise', 'someone who can delete their own isn’t asked to ask');
    t.includes(block, 'return t is not null and at < t;', 'a locked job: only what went before the lock');
    t.includes(block, 'and public.job_item_count(to_jsonb(old) -> \'doc\') = 0', 'an old phone’s delete: only an empty job');
    t.includes(block, "perform set_config('patgo.photo_drop', '', true);", 'the mark is taken off again');
    t.includes(block, '(p.deleted and public.my_role(p.org_id) is not null)', 'a file goes only after its row');
    for (let k = 1; k <= 6; k++) t.ok(new RegExp('^select ' + k + ", '", 'm').test(mig), `self-check X${k}`);
    t.includes(read('supabase/isolation-test.sql'), "['46a|", 'isolation 46a');
  });

  /* ------------------------------------------------------------------ 127h */
  await t.group('127h — release: a hotfix — cache pat-v182-1, V182 still, no What’s new', () => {
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION'), 'V182', 'APP_VERSION stays V182');
    t.eq(rel.run('WELCOME_VERSION'), 'V182', 'no new What’s new');
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v182-1';", 'cache key pat-v182-1');
  });
};
