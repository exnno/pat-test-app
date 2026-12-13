/* PATGo harness — group 115: V173, a Team leader's or the Office's delete as a
   request the Owner approves.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R84 (21 Nov, Peter — 1A 2A 3A 4A 5A 6A 7A 8A, the defaults). Olive (103's
   stand-in) is a Team leader / the Office of Big Co in 115a–115b (she asks) and its
   Owner in 115c–115d (she decides). The cloud's answers come from the stand-in's
   rpc handlers below; the rules themselves are the SQL's (115g), proved in a real
   Postgres 16 with a Supabase stand-in (the whole schema.sql twice; the V172 schema
   + the migration twice; 22 scenario checks — every role, own job, a duplicate,
   moved, gone, the drop on a phone delete and on a move, refuse twice, told once,
   cancel after refusal; isolation whole: 38a–38c PASS, and a run leaves no seat
   line while a real one is kept — the old file left 30 a run).

     115a  ASKING (1A 7A). A Team leader on Eddie's locked job: "Ask to delete this
           job…" (never Delete); the sheet asks — no DELETE word even for a
           certificate, a reason box, "Ask the owner"; the call carries exactly
           holder, job, business and the tidied reason; the look then says it's
           waiting with Take back; asking again sends nothing.
     115b  TAKE BACK, REFUSED (3A 5A). Take back → cancel_job_delete; refused → the
           look says who and when, Ask is there again; the toast once, the cloud
           told once with exactly that id; a second read says nothing.
     115c  THE OWNER, BUSINESS PAGE (1A 2A 6A). The row (who, role, job, items,
           engineer, the reason) with Approve… / Refuse; the Jobs list line (deletes
           only, mixed with moves); Approve → V172's sheet naming who asked and why,
           the DELETE word for a certificate → bin_job with exactly holder, job,
           business; Refuse → asked, then refuse_job_delete with exactly the id.
     115d  THE OWNER, THE LOOK (1A). "Delete requested by Tom (Team leader)" with
           Refuse beside Approve; Refuse there → the same call.
     115e  rows made safe; words for each refusal; no V173 SQL said plainly; an
           Engineer sees nothing (4A); the Office too may ask.
     115g  the SQL in step (schema.sql's last section); L1–L6; isolation 38a–38c and
           the whole-run seat clean-up; bin_job answers a waiting request.
     115j  release: V173; cache pat-v173; What's new one line; About V173 / V172 /
           V171. */

'use strict';

const fs   = require('fs');
const path = require('path');
const t    = require('../assert');
const { APP_DIR } = require('../load');
const { tick } = require('../fixture');
const K = require('./103-v164.js').kit;
const { O, ED, BIG, ONE, TWO, tap, openCloud, openBig, until, json } = K;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const TOM = '70707070-0000-4000-8000-000000000007';
const R1 = 'a1a1a1a1-0000-4000-8000-0000000000d1';
const R2 = 'a2a2a2a2-0000-4000-8000-0000000000d2';

// 103's stand-in + 114's bin_job + the V173 request functions.
function cloud() {
  const srv = K.cloud();
  K.seedBig(srv);
  srv.add(ED, BIG, 'ZZBL', { site: 'ZZ Locked Site', date: '2026-11-15', engineer: 'Ed W', locked: true, certNo: 'BC-2026-009',
    items: [{ id: 'l1', result: 'pass' }, { id: 'l2', result: 'fail' }] });
  srv.photos.push({ user_id: ED, session_id: 'ZZBL' }, { user_id: ED, session_id: 'ZZBL' });
  srv.rpc = [];          // every V173 / bin call: { fn, body }
  srv.delRows = [];      // what delete_requests answers
  srv.answer = {};       // fn → a value to answer with
  srv.refuse = {};       // fn → a patgo_ code to refuse with
  srv.noV173 = false;
  const base = srv.fetchImpl;
  srv.fetchImpl = async (url, init = {}) => {
    const p = String(url).split('?')[0].replace(/^https:\/\/[^/]+/, '');
    const m = /^\/rest\/v1\/rpc\/(ask_job_delete|cancel_job_delete|refuse_job_delete|delete_requests|delete_requests_told|bin_job)$/.exec(p);
    if (!m) return base(url, init);
    let b = null; try { b = init.body ? JSON.parse(init.body) : null; } catch { b = null; }
    srv.rpc.push({ fn: m[1], body: b });
    srv.calls.push({ path: p, qs: '', method: 'POST', body: b });
    if (srv.noV173 && m[1] !== 'bin_job') {
      return json({ code: 'PGRST202', message: `Could not find the function public.${m[1]} in the schema cache`, details: null, hint: null }, 404);
    }
    if (srv.refuse[m[1]]) return json({ code: 'P0001', message: srv.refuse[m[1]], details: null, hint: null }, 400);
    if (m[1] === 'delete_requests') return json(srv.delRows);
    if (m[1] === 'bin_job') {
      const row = srv.sessions.find(s => s.user_id === b.holder && s.id === b.job);
      if (!row || row.deleted) return json({ code: 'P0001', message: 'patgo_bin_gone', details: null, hint: null }, 400);
      row.deleted = true;
      srv.delRows = srv.delRows.filter(r => !(r.holder === b.holder && r.job_id === b.job));
      return json({ photos: 2, at: '2026-11-21T10:00:00.000Z' });
    }
    if (m[1] in srv.answer) return json(srv.answer[m[1]]);
    if (m[1] === 'ask_job_delete') return json(R1);
    if (m[1] === 'cancel_job_delete') return json('cancelled');
    if (m[1] === 'refuse_job_delete') return json('refused');
    if (m[1] === 'delete_requests_told') return json(1);
    return json(null);
  };
  return srv;
}
const calls = (srv, fn) => srv.rpc.filter(c => c.fn === fn);
const row = (o) => Object.assign({ id: R1, kind: 'decide', business_id: BIG, holder: ED, job_id: 'ZZBL', job: 'ZZ Locked Site',
  client: '', job_date: '2026-11-15', items: 2, photos: 2, cert: 'BC-2026-009', locked: true, engineer: 'Eddie',
  asker: 'Tom', asker_role: 'team_leader', reason: 'duplicate job', status: 'waiting',
  requested_at: '2026-11-21T09:00:00.123456+00:00', decided_name: null, decided_role: null, decided_at: null, told: false }, o || {});
const mineRow = (o) => row(Object.assign({ kind: 'mine', asker: 'Olive', asker_role: 'team_leader', client: '', items: 0, photos: 0,
  cert: '', locked: false, engineer: '' }, o || {}));

async function lookAt(app, key) {
  tap(app, 'cloud-tap', key);
  await until(() => app.state().cloudLook && !app.state().cloudLook.loading);
}
const lookBody = (app) => (app.doc.getElementById('cloud-look-body') || { innerHTML: '' }).innerHTML;
function clickLook(app, what) {
  const el = app.doc.createElement('button'); el.dataset.look = what;
  app.doc.getElementById('cloud-look-body').dispatchEvent({ type: 'click', target: el, defaultPrevented: false, preventDefault() {}, stopPropagation() {} });
}
const sheetHTML = (app) => { const s = app.doc.querySelectorAll('.bulk-sheet'); return s.length ? s[s.length - 1].innerHTML : ''; };
function typeIn(app, id, word) {
  const inp = app.doc.getElementById(id);
  inp.value = word;
  inp.dispatchEvent({ type: 'input', target: inp, preventDefault() {}, stopPropagation() {} });
}
async function refresh(app) {
  const p = app.run('businessDelRefresh()');
  await p;
  await tick(5);
}
// Olive as `role` in Big Co.
function asRole(srv, role) {
  return K.phone(srv, [{ id: BIG, name: 'Big Co', role, def: true, n: 3 }, { id: ONE, name: 'One Ltd', role: 'owner', def: false, n: 1 }]);
}
const BIZ_OWNER = { id: BIG, name: 'Big Co', role: 'owner', def: true, n: 3 };

module.exports = async function () {
  /* ------------------------------------------------------------------ 115a */
  await t.group('115a — asking: Ask, never Delete; the sheet asks (no word, a reason); exactly the call; then waiting, with Take back; never twice (1A 7A)', async () => {
    const srv = cloud();
    const app = asRole(srv, 'team_leader');
    await openCloud(app);
    await openBig(app);
    await lookAt(app, ED + '|ZZBL');
    const body = lookBody(app);
    t.includes(body, 'Ask to delete this job', 'a Team leader: Ask to delete this job…');
    t.excludes(body, 'Delete this job…', '…never Delete');
    t.includes(body, 'The business owner decides. Until then nothing changes.', '…saying who decides');
    t.eq(J(app.fn('cloudLookBinState')(app.state().cloudLook)), J({ show: true, can: true, own: false, why: '', ask: true }), 'the state: ask');
    clickLook(app, 'bin');
    const sh = sheetHTML(app);
    t.includes(sh, 'Ask the owner to delete this job?', 'the sheet asks');
    t.includes(sh, 'ZZ Locked Site', '…names the job');
    t.includes(sh, 'Engineer: Eddie', '…and the engineer');
    t.includes(sh, 'id="cloud-ask-reason-input"', '…a reason box (7A)');
    t.includes(sh, 'maxlength="120"', '…one line');
    t.excludes(sh, 'cloud-del-input', 'no DELETE word — nothing is deleted yet (even with a certificate)');
    t.excludes(sh, 'Yes, delete', 'no delete button');
    t.excludes(sh, 'cloud-del-open', 'no "still being worked on" warning — nothing happens to it yet');
    t.includes(sh, 'Nothing changes until the business owner decides', 'says nothing changes yet');
    t.includes(sh, '>Ask the owner<', 'the button: Ask the owner');
    typeIn(app, 'cloud-ask-reason-input', '  duplicate \n  of ZZE1  ');
    srv.delRows = [mineRow({ reason: 'duplicate of ZZE1' })];
    app.doc.getElementById('cloud-del-yes').click();
    await until(() => calls(srv, 'ask_job_delete').length && calls(srv, 'delete_requests').length);
    await tick(20);
    t.eq(J(calls(srv, 'ask_job_delete').map(c => c.body)), J([{ holder: ED, job: 'ZZBL', org: BIG, reason: 'duplicate of ZZE1' }]),
      'ask_job_delete with exactly holder, job, business and the tidied reason');
    t.eq(calls(srv, 'bin_job').length, 0, 'nothing deleted');
    t.ok(app.toasts.some(x => /^Asked — the business owner decides/.test(x)), 'a toast: asked');
    const after = lookBody(app);
    t.includes(after, 'id="cloud-ask-state"', 'the look says it is waiting');
    t.includes(after, 'You asked the business owner to delete this job', '…in plain words');
    t.includes(after, '21/11/2026', '…with the day (UK)');
    t.includes(after, '&ldquo;duplicate of ZZE1&rdquo;', '…and the reason');
    t.includes(after, 'data-look="ask-cancel"', 'Take back request');
    t.excludes(after, 'Ask to delete this job', 'no second Ask while it waits');
    app.run('cloudLookDelete()');
    await tick(20);
    t.eq(calls(srv, 'ask_job_delete').length, 1, 'asking again sends nothing');
    t.excludes(sheetHTML(app), 'Ask the owner to delete this job?', '…and opens nothing');
  });

  /* ------------------------------------------------------------------ 115b */
  await t.group('115b — take back; refused: who and when on the look, Ask again; the toast once, the cloud told once (3A 5A)', async () => {
    const srv = cloud();
    const app = asRole(srv, 'office');
    srv.delRows = [mineRow({ asker_role: 'office' })];
    await openCloud(app);
    await openBig(app);
    await refresh(app);
    await lookAt(app, ED + '|ZZBL');
    t.includes(lookBody(app), 'data-look="ask-cancel"', 'the Office: waiting, Take back');
    srv.delRows = [];
    clickLook(app, 'ask-cancel');
    await until(() => calls(srv, 'cancel_job_delete').length);
    await tick(30);
    t.eq(J(calls(srv, 'cancel_job_delete').map(c => c.body)), J([{ req: R1 }]), 'cancel_job_delete with exactly the request');
    t.ok(app.toasts.some(x => /^Request taken back/.test(x)), 'a toast: taken back');
    t.includes(lookBody(app), 'Ask to delete this job', 'Ask is back');
    // Too late: it had been decided.
    srv.delRows = [mineRow({ id: R2 })];
    await refresh(app);
    srv.answer.cancel_job_delete = 'deleted';
    clickLook(app, 'ask-cancel');
    await until(() => app.toasts.some(x => /Too late/.test(x)));
    t.ok(true, 'already deleted: said');
    delete srv.answer.cancel_job_delete;
    // Refused (5A).
    app.toasts.length = 0;
    const told0 = calls(srv, 'delete_requests_told').length;
    srv.delRows = [mineRow({ id: R2, status: 'refused', decided_name: 'Olive', decided_role: 'owner', decided_at: '2026-11-21T11:00:00+00:00' })];
    await refresh(app);
    t.eq(app.toasts.filter(x => /refused your request to delete “ZZ Locked Site”/.test(x)).length, 1, 'the toast: who refused, which job — once');
    t.ok(app.toasts.some(x => x === 'Olive (Owner) refused your request to delete “ZZ Locked Site”'), '…in exactly these words');
    t.eq(J(calls(srv, 'delete_requests_told').slice(told0).map(c => c.body)), J([{ ids: [R2] }]), 'the cloud told, with exactly that id');
    const body = lookBody(app);
    t.includes(body, 'Delete refused by Olive (Owner)', 'the look: who refused');
    t.includes(body, '21/11/2026', '…and when');
    t.includes(body, 'Ask to delete this job', '…and may ask again');
    await refresh(app);
    t.eq(app.toasts.filter(x => /refused your request/.test(x)).length, 1, 'read again (cloud not yet told): not said twice');
    srv.delRows = [mineRow({ id: R2, status: 'refused', decided_name: 'Olive', decided_role: 'owner', told: true })];
    await refresh(app);
    t.eq(calls(srv, 'delete_requests_told').length, told0 + 1, 'a told one: the cloud isn’t told again');
    // Two at once: one toast.
    app.toasts.length = 0;
    srv.delRows = [mineRow({ id: 'a3a3a3a3-0000-4000-8000-0000000000d3', job_id: 'ZZE1', status: 'refused' }),
                   mineRow({ id: 'a4a4a4a4-0000-4000-8000-0000000000d4', job_id: 'ZZSAME', status: 'refused' })];
    await refresh(app);
    t.eq(app.toasts.filter(x => /refused 2 of your delete requests/.test(x)).length, 1, 'two at once: one toast');
  });

  /* ------------------------------------------------------------------ 115c */
  await t.group('115c — the Owner, Business page: the row; the Jobs list line; Approve = V172’s delete, naming who asked; Refuse (1A 2A 6A)', async () => {
    const srv = cloud();
    const app = K.phone(srv);
    srv.delRows = [row(), mineRow({ id: R2 })];   // a 'mine' row never shows to decide
    await openCloud(app);
    await refresh(app);
    t.eq(app.fn('businessDelDecide')().length, 1, 'one to decide');
    const sec = app.fn('businessWaitingHTML')(BIZ_OWNER, 0);
    t.includes(sec, 'Waiting for your approval', 'the business card’s section (no moves waiting)');
    t.includes(sec, 'Tom (Team leader) asks to delete “ZZ Locked Site”', 'who, their role, the job');
    t.includes(sec, '2 items · Engineer: Eddie · asked 21/11/2026', 'items, engineer, the day');
    t.includes(sec, '“duplicate job”', 'the reason (7A)');
    t.includes(sec, `data-action="biz-del-approve" data-arg="${R1}"`, 'Approve…');
    t.includes(sec, `data-action="biz-del-refuse" data-arg="${R1}"`, 'Refuse');
    t.eq(app.fn('businessWaitingHTML')({ id: BIG, name: 'Big Co', role: 'team_leader', def: true, n: 3 }, 0), '', 'a Team leader’s card: no delete requests (2A)');
    t.eq(app.fn('businessWaitingHTML')({ id: ONE, name: 'One Ltd', role: 'owner', def: false, n: 1 }, 0), '', 'another business’s card: none');
    t.includes(app.fn('businessWaitingBannerHTML')(), 'A request to delete a job is waiting for your approval.', 'the Jobs list line');
    app.run(`_bizWait = { u: ${J(O.id)}, list: [{ id: 'm1', org: ${J(BIG)}, to: ${J(TWO)}, fromName: 'Big Co', toName: 'Other Co', who: 'Eddie', job: 'x', items: 1, at: '' }] }`);
    t.includes(app.fn('businessWaitingBannerHTML')(), '2 requests are waiting for your approval.', 'with a move: both counted');
    t.includes(app.fn('businessWaitingHTML')(BIZ_OWNER, 0), 'wants to move', '…and both listed');
    app.run(`_bizWait = { u: '', list: [] }`);
    // Approve.
    tap(app, 'biz-del-approve', R1);
    let sh = sheetHTML(app);
    t.includes(sh, 'Delete from the cloud &mdash; are you sure?', 'Approve opens V172’s sheet (6A)');
    t.includes(sh, 'Tom (Team leader) asked to delete it: &ldquo;duplicate job&rdquo;', '…naming who asked and why');
    t.includes(sh, 'Engineer: Eddie', '…the engineer');
    t.includes(sh, 'Certificate BC-2026-009', '…the certificate');
    t.includes(sh, '2 photos', '…the photos');
    t.includes(sh, 'cloud-del-input', 'a certificate: the DELETE word');
    app.doc.getElementById('cloud-del-yes').click();
    await tick(10);
    t.eq(calls(srv, 'bin_job').length, 0, 'no word, nothing sent');
    typeIn(app, 'cloud-del-input', 'DELETE');
    app.doc.getElementById('cloud-del-yes').click();
    await until(() => calls(srv, 'bin_job').length && app.toasts.some(x => /Recently deleted/.test(x)));
    await tick(20);
    t.eq(J(calls(srv, 'bin_job').map(c => c.body)), J([{ holder: ED, job: 'ZZBL', org: BIG }]), 'bin_job with exactly holder, job and business');
    t.eq(app.fn('businessDelDecide')().length, 0, 'read again: answered');
    // The approval's own check of the word (the sheet's button is only a hint): called straight.
    srv.delRows = [row({ id: R2 })];
    await refresh(app);
    let cb;
    app.run('openCloudDeleteSheet = (o, yes) => { _v173cb = yes; }; var _v173cb = null;');
    tap(app, 'biz-del-approve', R2);
    cb = app.run('_v173cb');
    const before = calls(srv, 'bin_job').length;
    t.eq(cb(''), false, 'no word typed: the approval refuses itself');
    t.eq(cb('nope'), false, '…a wrong word too');
    await tick(20);
    t.eq(calls(srv, 'bin_job').length, before, '…and nothing is sent');
    // Refuse (its own sheet — openConfirmSheet, not the stubbed one).
    srv.delRows = [row({ id: R2, job_id: 'ZZE1', job: 'Hall Farm', locked: false, cert: '', reason: '' })];
    await refresh(app);
    t.excludes(app.fn('businessWaitingHTML')(BIZ_OWNER, 0), 'biz-del-reason', 'no reason: no reason line');
    tap(app, 'biz-del-refuse', R2);
    sh = sheetHTML(app);
    t.includes(sh, 'Refuse this request?', 'Refuse is asked first');
    t.includes(sh, 'Tom is told you refused', '…saying the asker is told (5A)');
    t.eq(calls(srv, 'refuse_job_delete').length, 0, 'nothing sent before Refuse');
    srv.delRows = [];
    app.doc.getElementById('confirm-sheet-yes').click();
    await until(() => calls(srv, 'refuse_job_delete').length && app.toasts.some(x => /^Refused/.test(x)));
    t.eq(J(calls(srv, 'refuse_job_delete').map(c => c.body)), J([{ req: R2 }]), 'refuse_job_delete with exactly the request');
    t.eq(calls(srv, 'bin_job').length, 1, 'nothing deleted by a refusal');
  });

  /* ------------------------------------------------------------------ 115d */
  await t.group('115d — the Owner, the look: who asked, when, why; Approve and Refuse there (1A)', async () => {
    const srv = cloud();
    const app = K.phone(srv);
    srv.delRows = [row()];
    await openCloud(app);
    await openBig(app);
    await refresh(app);
    await lookAt(app, ED + '|ZZBL');
    const body = lookBody(app);
    t.includes(body, 'Delete requested by Tom (Team leader) &middot; 21/11/2026', 'who, their role, the day');
    t.includes(body, '&ldquo;duplicate job&rdquo;', 'the reason');
    t.includes(body, ' Approve…</button>', 'Approve…');
    t.includes(body, 'data-look="del-refuse"', 'Refuse beside it');
    clickLook(app, 'bin');
    t.includes(sheetHTML(app), 'Tom (Team leader) asked to delete it', 'Approve from the look: the sheet names who asked');
    app.doc.getElementById('cloud-del-no').click();
    clickLook(app, 'del-refuse');
    t.includes(sheetHTML(app), 'Refuse this request?', 'Refuse from the look is asked first');
    app.doc.getElementById('confirm-sheet-yes').click();
    await until(() => calls(srv, 'refuse_job_delete').length);
    t.eq(J(calls(srv, 'refuse_job_delete').map(c => c.body)), J([{ req: R1 }]), 'Refuse from the look: exactly the request');
    // Another job, no request: the plain V172 Delete.
    srv.delRows = [];
    await refresh(app);
    app.run('cloudLookClose()');
    await lookAt(app, ED + '|ZZE1');
    t.includes(lookBody(app), 'Delete this job…', 'no request: V172’s Delete as before');
    t.excludes(lookBody(app), 'cloud-req-state', '…no request line');
  });

  /* ------------------------------------------------------------------ 115e */
  await t.group('115e — rows made safe; each refusal in words; no V173 SQL said plainly; an Engineer sees nothing (4A)', async () => {
    const srv = cloud();
    const app = asRole(srv, 'team_leader');
    const from = app.fn('businessDelFromRows');
    from(O.id, [row(), row({ id: 'nope' }), row({ business_id: 'x' }), row({ holder: null }), row({ job_id: '' }), row({ job_id: 'x'.repeat(201) }),
      row({ kind: 'other' }), row({ status: 'deleted' }), mineRow({ status: 'cancelled' }), mineRow({ status: 'dropped' }),
      row({ id: R2, items: -3, photos: 'many', asker: '<b>' + 'x'.repeat(200), reason: 'y'.repeat(500), locked: 'true' }), null, 'junk']);
    const d = app.fn('businessDelDecide')();
    t.eq(d.length, 2, 'only good waiting decide rows kept');
    t.eq(app.fn('businessDelMine')().length, 0, 'a cancelled or dropped request isn’t shown to its asker');
    t.eq(d[1].items, 0, 'a bad count → 0');
    t.eq(d[1].who.length, 80, 'a long name cut');
    t.eq(d[1].reason.length, 120, 'a long reason cut');
    t.eq(d[1].locked, false, 'locked only when true');
    t.includes(app.fn('businessDelWords')(d[1]), '<b>', 'words are plain text (escaped where shown)');
    t.excludes(app.fn('businessWaitingHTML')(BIZ_OWNER, 0), '<b>x', 'the row escapes it');
    const words = (m) => app.fn('businessTeamError')({ message: m });
    t.eq(words('patgo_delreq_waiting'), 'Someone has already asked to delete this job — the owner hasn’t decided yet.', 'already asked');
    t.eq(words('patgo_delreq_role'), 'Only a Team leader or the Office can ask to delete someone’s job.', 'not your role');
    t.eq(words('patgo_delreq_owner'), 'Only the business owner can decide this.', 'not the owner');
    t.eq(words('patgo_delreq_not_yours'), 'Only the person who asked can take it back.', 'not yours');
    t.eq(words('patgo_delreq_own'), 'It’s your own job — you can delete it yourself.', 'your own');
    t.eq(words('patgo_delreq_gone'), 'This job isn’t in the cloud any more.', 'gone');
    t.eq(words('patgo_delreq_moved'), 'This job has moved to another business since the list was read.', 'moved');
    t.eq(words('Could not find the function public.ask_job_delete(holder, job, org, reason) in the schema cache'),
      'The cloud needs updating before delete requests work (the V173 database update).', 'no V173 SQL: said');
    // Asking on a cloud without the V173 SQL: said, nothing else.
    srv.noV173 = true;
    await openCloud(app);
    await openBig(app);
    await lookAt(app, ED + '|ZZE1');
    clickLook(app, 'bin');
    app.doc.getElementById('cloud-del-yes').click();
    await until(() => /V173 database update/.test(sheetHTML(app)));
    t.ok(true, 'the ask on an old cloud: the update named');
    t.eq(calls(srv, 'bin_job').length, 0, '…nothing deleted');
    // An Engineer: nothing (4A) — the state, and no request read changes that.
    const s2 = cloud();
    const eng = asRole(s2, 'engineer');
    await openCloud(eng);
    t.eq(eng.fn('renderCloudLookBinHTML')({ row: { mine: false }, doc: {}, org: BIG, user: ED, id: 'ZZBL' }), '', 'an Engineer: no Ask, no Delete');
    // A request about a job of the asker's OWN: never (their own goes to V172's delete).
    t.eq(J(app.fn('cloudLookBinState')({ row: { mine: true, onPhone: true }, doc: {}, org: BIG })).includes('"ask":true'), false, 'your own job: never a request');
  });

  /* ------------------------------------------------------------------ 115g */
  await t.group('115g — the SQL in step; L1–L6; isolation 38a–38c and the whole-run seat clean-up; the calls', () => {
    const mig = read('supabase/v173-delete-requests.sql');
    const end = '-- ================================================================ end V173\n';
    const block = mig.slice(mig.indexOf('-- ================================================================ V173\n'), mig.indexOf(end) + end.length);
    t.ok(block.length > 8000, 'the migration has its definitions');
    t.ok(read('supabase/schema.sql').trimEnd().endsWith(block.trimEnd()), 'a new project gets them byte for byte, as schema.sql’s last section');
    t.includes(mig, "    raise exception 'Run supabase/v172-recently-deleted.sql first — V173 builds on Recently deleted.';", 'the migration needs V172’s first');
    t.includes(block, "  if coalesce(public.my_role(org) in ('team_leader','office'), false) is not true then\n    raise exception 'patgo_delreq_role';",
      'only a Team leader or the Office asks — checked first');
    t.ok(block.indexOf("raise exception 'patgo_delreq_role'") < block.indexOf("raise exception 'patgo_delreq_gone'"), '…before anything about the job is read');
    t.includes(block, "  if r.requested_by = me or coalesce(public.my_role(r.org_id), '') <> 'owner' then", 'only the Owner refuses, never the asker (2A)');
    t.includes(block, "  if not found or r.requested_by is distinct from me then raise exception 'patgo_delreq_not_yours'; end if;", 'only the asker takes it back (3A)');
    t.includes(block, "  update public.job_delete_requests q\n     set status = 'deleted', decided_by = me,", 'bin_job answers a waiting request (6A)');
    t.includes(block, "  where m.status in ('waiting','refused')", 'the asker sees waiting and refused only');
    t.includes(block, "    and coalesce(public.my_role(q.org_id) = 'owner', false)", 'to decide: the Owner only');
    t.includes(block, 'create trigger delete_request_drop after update of deleted, org_id on public.sessions', 'a job gone or moved closes its request');
    t.includes(block, 'revoke all on public.job_delete_requests from anon, authenticated;', 'the table closed to the app');
    t.excludes(block, 'net.http_post', 'no email (8A)');
    for (let n = 1; n <= 6; n++) t.ok(new RegExp('^select ' + n + ", '", 'm').test(mig), `self-check L${n}`);
    const iso = read('supabase/isolation-test.sql');
    for (const k of ['38a', '38b', '38c']) t.includes(iso, `['${k}|`, `isolation ${k}`);
    t.includes(iso, "    execute 'select coalesce(max(id), 0) from public.seat_changes' into seat0;", 'isolation: where the seat record stood at the start');
    t.includes(iso, "    execute 'delete from public.seat_changes where id > $1 and at = now()' using seat0;", '…and every seat line of this run removed at the end (only this run’s)');
    t.ok(iso.indexOf("using seat0;") > iso.indexOf("['38c|"), '…after the last check');
    const biz = read('business.js');
    t.includes(biz, "    .then(() => c.rpc('delete_requests'))", 'the app reads delete_requests');
    t.includes(biz, "  return _bizCall('ask_job_delete', { holder: look.user, job: String(look.id), org: look.org, reason: r },", 'ask_job_delete with exactly its arguments');
    t.includes(biz, "  return _bizCall('cancel_job_delete', { req: id },", 'cancel_job_delete');
    t.includes(biz, "  return _bizCall('refuse_job_delete', { req: id },", 'refuse_job_delete');
    t.includes(biz, "  Promise.resolve(c.rpc('delete_requests_told', { ids: fresh.map(w => w.id) })).catch(() => null);", 'delete_requests_told');
    t.notOk(/\.from\('job_delete_requests'\)/.test(biz), 'the app never reads the table itself');
    t.includes(biz, '        .then(() => businessDelRead(c, uid).then(() => ok, () => ok));       // V173: delete requests (1A, 5A)', 'read with the businesses');
    const disp = read('dispatch.js');
    t.includes(disp, "'biz-del-approve':", 'dispatch: Approve');
    t.includes(disp, "'biz-del-refuse':", 'dispatch: Refuse');
  });

  /* ------------------------------------------------------------------ 115j */
  await t.group('115j — release: V173, cache pat-v173, What’s new one line, About V173 / V172 / V171', () => {
    const { freshApp } = require('../fixture');
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION'), 'V173', 'APP_VERSION V173');
    t.eq(rel.run('WELCOME_VERSION'), 'V173', 'What’s new rolled (a feature release)');
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v173';", 'cache key pat-v173');
    const core = read('render-core.js');
    const at = core.indexOf('<ul class="welcome-list sheet-scroll">');
    const sheetCopy = core.slice(at, core.indexOf('</ul>', at));
    t.eq((sheetCopy.match(/<li>/g) || []).length, 1, 'What’s new: one line');
    t.includes(sheetCopy, '<li><strong>Asking to delete a job.</strong>', '…Asking to delete a job');
    const help = read('render-help.js');
    const x = help.indexOf('<p><strong>V173</strong>'), y = help.indexOf('<p><strong>V172</strong>'), z = help.indexOf('<p><strong>V171</strong>');
    t.ok(x > -1 && y > x && z > y, 'About: V173, V172, V171');
    t.eq((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).length, 3, 'About: three versions');
    t.excludes(help, '<p><strong>V170</strong>', 'V170 rolled off');
    t.includes(help, 'Delete requests: a Team leader or the Office can ask the business owner to delete someone&rsquo;s job', 'About: V173’s line');
    t.includes(help, 'Certificates from the office: the Owner, a Team leader or the Office of a business makes', 'About: V171’s line, the oldest');
  });
};
