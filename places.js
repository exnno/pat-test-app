// ============== PATGo PWA — V176 — One shared client and site list per business ==============
// (c) 2026 Peter Birchley. All rights reserved.
//
// places.js (roadmap Stage 16, O13; R87 — Peter, 16 Dec: 1A 2A 3A 4A 5A 6A 7A).
//
// OPTIONAL subsystem (MAP rule 6): every caller is typeof-guarded and nothing here
// can stop the app starting. Without it every job uses the person's own list — V175.
//
//   1A  the Owner, a Team leader and the Office add, rename and remove; an
//       Engineer only adds, by starting a job somewhere new.
//   2A  offered to a business with more than one person. A business of one, and
//       anyone signed out, sees nothing new.
//   3A  the Owner ticks which of their own clients to share (a copy — their own
//       list is untouched). Nothing is ticked to begin with.
//   4A  New job offers only the list of the business the job is for.
//   5A  everyone in the business reads and edits a site's notes; the note says who
//       last changed it and when.
//   6A  someone who has left sees none of it at once, and it comes off their phone
//       at the next read (placesKeep).
//   7A  a rename changes the list, never a job (a job keeps its own site text).
//
// ⚠ A list is ON once it has an entry (placesOn). Until then a job for that business
//   uses the person's own list exactly as before, so nobody opens an update to an
//   empty list; the database won't let an Engineer start one (patgo_place_off).
// ⚠ The person's OWN clients and sites (clients.js, state.clients / state.sites,
//   synced as records) are never touched by anything here, and a job of a business
//   whose list is on never adds to them (jobPlaceRefs, the seed, Rebuild).
//
// Kept on the phone (PLACES_KEY): the lists as last read, and what this phone has
// still to send — `q`, in order: places added by starting a job, and notes. Both
// work with no signal. Renaming, removing and sharing need one. Never in a backup,
// a setup file or sync's own state.

const PLACE_NOTES_MAX = 2400;     // as the database's: two 1,000-letter notes joined still fit
const PLACE_NAME_MAX = 120;
const PLACES_UPDATE_WORDS = 'The cloud needs updating before shared lists work (the V176 database update).';
const _PLACES_MANAGE = ['owner', 'team_leader', 'office'];

// ---- the stored record ---------------------------------------------------------
// { u: account, at, rows: [{o, id, k:'c'|'s', c, n, t, b, a}], q: [op] }
//   op: {x, d:'add', o, c, s, ci, si}                 client / site names, the phone's ids
//       {x, d:'note', o, id, t, w, hold}              text, and what it was written over
// Parsed once per stored string: lists and cards ask many times a paint.
let _placesCache = { raw: undefined, rec: null, view: {} };
let _placesBusy = false;

function _placesClean(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, PLACE_NAME_MAX).trim(); }
function _placesKeyOf(v) { return _placesClean(v).toLowerCase(); }
function _placesNote(v) { return typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, PLACE_NOTES_MAX).trim() : ''; }

// One row from the cloud or the store, or null for anything PATGo didn't make (R64).
function _placesRow(r) {
  if (!r || typeof r !== 'object' || !businessValidId(r.o) || !businessValidId(r.id)) return null;
  if (r.k !== 'c' && r.k !== 's') return null;
  const n = typeof r.n === 'string' ? _placesClean(r.n) : '';
  if (!n) return null;
  const out = { o: r.o, id: r.id, k: r.k, n };
  // V188: the contact (any place), and a site's Regular tick and period. One cleaner
  // (clients.js withPlaceDetails) — whatever it wouldn't keep is left off.
  const det = withPlaceDetails({}, { contactName: r.cn, contactPhone: r.cp, contactEmail: r.ce, regular: r.r === true, every: r.e, certNeed: r.x }, r.k === 's');
  if (det.certNeed) out.x = det.certNeed;   // V200
  if (det.contactName) out.cn = det.contactName;
  if (det.contactPhone) out.cp = det.contactPhone;
  if (det.contactEmail) out.ce = det.contactEmail;
  if (det.regular) { out.r = true; if (det.every) out.e = det.every; }
  if (r.cn || r.cp || r.ce || r.r || det.certNeed) {
    if (typeof r.db === 'string' && r.db) out.db = r.db.slice(0, 80);
    if (_bizIso(r.da)) out.da = r.da;
  }
  // V189: the names merged into it (as compared) and the places kept apart from it.
  const ak = (Array.isArray(r.ak) ? r.ak : []).filter(x => typeof x === 'string').map(_placesKeyOf).filter(Boolean).slice(0, 40);
  const ap = (Array.isArray(r.ap) ? r.ap : []).filter(businessValidId).slice(0, 200);
  if (ak.length) out.ak = ak;
  if (ap.length) out.ap = ap;
  if (r.k === 's') {
    if (r.c != null && !businessValidId(r.c)) return null;
    if (r.c) out.c = r.c;
    const un = (Array.isArray(r.un) ? r.un : []).filter(x => typeof x === 'string').map(_placesKeyOf).slice(0, 40);   // V217: clients it was under
    if (un.length) out.un = un;
    const t = _placesNote(r.t);
    if (t) out.t = t;
    if (typeof r.b === 'string' && r.b) out.b = r.b.slice(0, 80);
    if (_bizIso(r.a)) out.a = r.a;
  }
  return out;
}

function _placesOp(q) {
  if (!q || typeof q !== 'object' || typeof q.x !== 'string' || !businessValidId(q.o)) return null;
  if (q.d === 'add') {
    const c = _placesClean(q.c), s = _placesClean(q.s);
    if (!c && !s) return null;
    return { x: q.x, d: 'add', o: q.o, c, s, ci: businessValidId(q.ci) ? q.ci : '', si: businessValidId(q.si) ? q.si : '' };
  }
  if (q.d === 'note' && businessValidId(q.id) && typeof q.t === 'string') {
    // ⚠ Never shortened here: a joined note longer than fits is held, not cut.
    return { x: q.x, d: 'note', o: q.o, id: q.id, t: q.t, w: typeof q.w === 'string' ? q.w : '', hold: q.hold === true };
  }
  return null;
}

function placesLoad() {
  let raw = null;
  try { raw = localStorage.getItem(PLACES_KEY); } catch (e) { raw = null; }
  if (_placesCache.rec && _placesCache.raw === raw) return _placesCache.rec;
  let v = null;
  try { v = JSON.parse(raw || 'null'); } catch (e) { v = null; }
  const rec = { u: '', at: 0, rows: [], q: [] };
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    rec.u = typeof v.u === 'string' ? v.u : '';
    rec.at = (typeof v.at === 'number' && isFinite(v.at)) ? v.at : 0;
    rec.rows = (Array.isArray(v.rows) ? v.rows : []).map(_placesRow).filter(Boolean);
    rec.q = (Array.isArray(v.q) ? v.q : []).map(_placesOp).filter(Boolean);
  }
  _placesCache = { raw, rec, view: {} };
  return rec;
}

function _placesSave(rec) {
  try { localStorage.setItem(PLACES_KEY, JSON.stringify({ u: rec.u, at: rec.at, rows: rec.rows, q: rec.q })); return true; }
  catch (e) { return false; }
  finally { _placesCache = { raw: undefined, rec: null, view: {} }; }
}

function _placesUid() { return businessLoad().u; }   // the phone's owner (business.js), signed in or not

// The record, when it is this account's. null → nothing shared on this phone.
function _placesMine() {
  const rec = placesLoad();
  return rec.u && rec.u === _placesUid() ? rec : null;
}

function _placesNewId() {
  try { if (crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID(); } catch (e) { /* below */ }
  const h = () => Math.floor(Math.random() * 16).toString(16);
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, h);
}

// ---- one business's list as this phone should show it ----------------------------
// The cloud's rows with what this phone has still to send laid over them.
// business.js is optional too: without it there are no businesses, so no lists.
function _placesCan() { return typeof businessList === 'function'; }

function placesOf(org) {
  const empty = { on: false, clients: [], sites: [] };
  if (!_placesCan()) return empty;
  const rec = _placesMine();
  if (!rec || !businessValidId(org) || !businessList().some(b => b.id === org)) return empty;
  if (_placesCache.view[org]) return _placesCache.view[org];
  const clients = [], sites = [];
  for (const r of rec.rows) {
    if (r.o !== org) continue;
    const det = withPlaceDetails({}, { contactName: r.cn, contactPhone: r.cp, contactEmail: r.ce, regular: r.r === true, every: r.e, certNeed: r.x }, r.k === 's');   // V188, V200
    const links = { aka: r.ak || [], apart: r.ap || [] };   // V189
    if (r.k === 'c') clients.push(Object.assign({ id: r.id, name: r.n, detBy: r.db || '', detAt: r.da || '' }, det, links));
    else sites.push(Object.assign(r.un ? { under: r.un } : {}, { id: r.id, name: r.n, clientId: r.c || '', notes: r.t || '', by: r.b || '', at: r.a || '', shared: org, detBy: r.db || '', detAt: r.da || '' }, det, links));
  }
  for (const q of rec.q) {
    if (q.o !== org) continue;
    if (q.d === 'add') {
      let cid = '';
      if (q.c) {
        const c = _placesNamed(clients, _placesKeyOf(q.c));   // V189: a name merged in counts
        if (c) cid = c.id; else { cid = q.ci; clients.push({ id: cid, name: q.c, waiting: true }); }
      }
      if (q.s && !_placesNamed(sites.filter(x => x.clientId === cid), _placesKeyOf(q.s))) {
        sites.push({ id: q.si, name: q.s, clientId: cid, notes: '', by: '', at: '', shared: org, waiting: true });
      }
    } else {
      const s = sites.find(x => x.id === q.id);
      if (s) { s.notes = q.t; s.noteWaiting = true; s.held = q.hold === true; }
    }
  }
  const az = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  clients.sort(az); sites.sort(az);
  const view = { on: clients.length + sites.length > 0, clients, sites };
  _placesCache.view[org] = view;
  return view;
}

function placesOn(org) { return placesOf(org).on; }

// '' unless the business's shared list is what this job uses.
function placesOrgOf(businessId) {
  if (!_placesCan()) return '';
  let id = businessValidId(businessId) ? businessId : '';
  if (!id) { const d = businessDefault(); id = d ? d.id : ''; }
  return id && placesOn(id) ? id : '';
}
function placesOrgForJob(sess) { return sess ? placesOrgOf(sess.businessId) : ''; }
// V197: no business chosen yet → no business's list (its sites would be offered for another's job).
function placesOrgForNew() { return _placesCan() && !businessNewJobAsk() ? placesOrgOf(businessNewJobTarget()) : ''; }

// Managers (1A), and who is offered a list at all (2A).
function _placesBiz(org) { return businessList().find(b => b.id === org) || null; }
function placesMayManage(org) { const b = _placesBiz(org); return !!b && _PLACES_MANAGE.indexOf(b.role) !== -1; }
function placesBusinesses() {
  if (!_placesCan()) return [];
  const rec = _placesMine();
  if (!rec) return [];   // never read (no V176 SQL, never signed in): nothing new
  return businessList().filter(b => placesOn(b.id) || (b.n > 1 && _PLACES_MANAGE.indexOf(b.role) !== -1));
}

// ---- finding a place by what was typed ---------------------------------------------
// V189 (2A): a name merged into a place finds it — its own name first — so a job that
// still says the old name, and a phone that still has it, add nothing new.
function _placesNamed(list, key) {
  if (!key) return null;
  return list.find(x => _placesKeyOf(x.name) === key) || list.find(x => Array.isArray(x.aka) && x.aka.indexOf(key) !== -1) || null;
}
function placesFind(org, clientName, siteName) {
  const v = placesOf(org);
  const c = _placesKeyOf(clientName), s = _placesKeyOf(siteName);
  const client = c ? _placesNamed(v.clients, c) : null;
  const under = c ? (client ? client.id : null) : '';
  const site = (s && under !== null) ? _placesNamed(v.sites.filter(x => x.clientId === under), s) : null;
  return { client, site };
}

// The shared site a job is at: its link first (a site renamed since still finds its
// notes — 7A), else the names in the job's own text. null → not on the list.
function placesSiteForJob(sess) {
  const org = placesOrgForJob(sess);
  if (!org) return null;
  const linked = sess.siteId ? placesOf(org).sites.find(x => x.id === sess.siteId) : null;
  if (linked) return linked;
  const p = splitSiteSnapshot(sess.site);
  return placesFind(org, p.client, p.site).site || siteMovedFor(placesOf(org).sites, p.client, p.site);   // V217: or one moved from that client since
}

function placesClientName(sess) {
  const org = placesOrgForJob(sess);
  const c = org && sess.clientId ? placesOf(org).clients.find(x => x.id === sess.clientId) : null;
  return c ? c.name : '';
}

// Names for the suggestion lists: the business's only (4A), the same shape and
// rules as the person's own (render-core.js computeNf…, render-review.js ef…).
function placesClientNames(org) { return placesOf(org).clients.map(c => c.name); }
function placesSiteNames(org, clientName) {
  const v = placesOf(org);
  const c = placesFind(org, clientName, '').client;
  const seen = new Set(), out = [];
  for (const s of v.sites) {
    const k = _placesKeyOf(s.name);
    if ((c && s.clientId !== c.id) || seen.has(k)) continue;
    seen.add(k); out.push(s.name);
  }
  return out;
}

// ---- adding by starting a job (1A) ---------------------------------------------------
// The job's links; anything new goes on this phone's list now and to the cloud when
// it can. A phone too full to keep it: the job still starts, with no link.
function placesLearn(org, clientName, siteName) {
  const c = _placesClean(clientName), s = _placesClean(siteName);
  const hit = placesFind(org, c, s);
  const ids = { clientId: hit.client ? hit.client.id : '', siteId: hit.site ? hit.site.id : '' };
  if ((!c || hit.client) && (!s || hit.site)) return ids;
  const rec = _placesMine();
  if (!rec) return ids;
  const op = { x: _placesNewId(), d: 'add', o: org, c, s, ci: hit.client ? hit.client.id : (c ? _placesNewId() : ''), si: s && !hit.site ? _placesNewId() : '' };
  if (!_placesSave({ u: rec.u, at: rec.at, rows: rec.rows, q: rec.q.concat([op]) })) return ids;
  placesSendSoon();
  return { clientId: op.ci, siteId: hit.site ? hit.site.id : op.si };
}

// ---- notes (5A) ------------------------------------------------------------------------
// true when something changed. Kept here until the cloud has it.
function placesSetNotes(org, siteId, text) {
  const rec = _placesMine();
  const site = placesOf(org).sites.find(s => s.id === siteId);
  if (!rec || !site) return false;
  const t = _placesNote(text);
  if (t === site.notes && !site.held) return false;
  const was = rec.q.find(q => q.d === 'note' && q.o === org && q.id === siteId);
  const row = rec.rows.find(r => r.o === org && r.id === siteId);
  const w = was ? was.w : ((row && row.t) || '');   // what the cloud had when this began
  const q = rec.q.filter(x => x !== was);
  if (t !== w) q.push({ x: _placesNewId(), d: 'note', o: org, id: siteId, t, w, hold: false });
  if (!_placesSave({ u: rec.u, at: rec.at, rows: rec.rows, q })) { showToast('This device is too full to keep that note.'); return false; }
  placesSendSoon();
  return true;
}

// Someone else changed it first: both are kept, theirs under this phone's, marked.
function _placesJoin(mine, theirs, by, at) {
  if (!theirs) return mine;
  if (!mine) return theirs;
  if (mine.indexOf(theirs) !== -1) return mine;
  const day = _bizDay(at);
  return `${mine}\n\n— Also, from ${by || 'someone else'}${day ? ', ' + day : ''}:\n${theirs}`;
}

// ---- sending and reading ------------------------------------------------------------------
function placesOwed() { const rec = _placesMine(); return !!rec && rec.q.some(q => !q.hold); }

let _placesSoon = null;
function placesSendSoon() {
  if (_placesSoon) return;
  _placesSoon = setTimeout(() => {
    _placesSoon = null;
    if (!placesOwed() || _bizOffline()) return;
    const uid = _bizUid();
    if (!uid || uid !== _placesUid()) return;
    _bizClient().then((c) => placesSend(c, uid)).catch(() => false);
  }, 400);
}

function _placesCode(err) {
  const t = [err && err.message, err && err.hint, err && err.details].map(x => String(x || '')).join(' ');
  const m = /patgo_place_([a-z_]+)/.exec(t);
  return m ? m[1] : '';
}

// Everything owed, one at a time and in order. The store is read again at every
// step — someone may be typing while an answer is on its way. Never rejects.
function placesSend(c, uid) {
  if (_placesBusy) return Promise.resolve(false);
  _placesBusy = true;
  const skip = new Set();
  let left = 400;   // a stop, never reached in practice
  const step = () => {
    const rec = _placesMine();
    if (!rec || rec.u !== uid || left-- <= 0) return Promise.resolve(true);
    const op = rec.q.find(q => !q.hold && !skip.has(q.x));
    if (!op) return Promise.resolve(true);
    const call = op.d === 'add'
      ? c.rpc('place_add', { o: op.o, client: op.c, site: op.s, cid: op.ci || null, sid: op.si || null })
      : c.rpc('place_notes', { o: op.o, place: op.id, notes: op.t, was: op.w });
    return Promise.resolve(call).then((res) => {
      if (!res || res.error) {
        const code = _placesCode(res && res.error);
        // No signal, no V176 SQL, a sign-in gone: everything waits.
        if (!code || code === 'signed_out') return false;
        // That business's plan has ended: its own waits, another business's still goes.
        if (code === 'plan') { skip.add(op.x); return step(); }
        _placesRefused(op, code);
        return step();
      }
      _placesSent(op, res.data, skip);
      return step();
    });
  };
  return Promise.resolve().then(step).catch(() => false).then((ok) => { _placesBusy = false; return ok; });
}

// The cloud said no for good: this one isn't sent again. A note is never dropped
// without a word.
function _placesRefused(op, code) {
  const rec = _placesMine();
  if (!rec) return;
  console.error('Shared list: not accepted (' + code + ').');
  if (op.d === 'note') {
    const s = placesOf(op.o).sites.find(x => x.id === op.id);
    showToast(code === 'role' ? 'Your site note wasn’t shared — you’re no longer in that business.'
      : `Your note for ${s ? s.name : 'a site'} wasn’t shared — the site is no longer on the list.`);
  }
  _placesSave({ u: rec.u, at: rec.at, rows: rec.rows, q: rec.q.filter(q => q.x !== op.x) });
}

function _placesSent(op, data, skip) {
  const rec = _placesMine();
  if (!rec) return;
  const d = (data && typeof data === 'object') ? data : {};
  let rows = rec.rows.slice(), q = rec.q.slice();
  if (op.d === 'add') {
    q = q.filter(x => x.x !== op.x);
    const cid = businessValidId(d.client) ? d.client : '', sid = businessValidId(d.site) ? d.site : '';
    if (cid && !rows.some(r => r.id === cid)) rows.push({ o: op.o, id: cid, k: 'c', n: op.c });
    if (sid && !rows.some(r => r.id === sid)) rows.push(Object.assign({ o: op.o, id: sid, k: 's', n: op.s }, cid ? { c: cid } : {}));
    // Someone else had added it: what this phone calls it follows the cloud's id.
    q = q.map((x) => {
      if (x.d === 'note') return op.si && sid && x.id === op.si ? Object.assign({}, x, { id: sid }) : x;
      return Object.assign({}, x, { ci: op.ci && cid && x.ci === op.ci ? cid : x.ci });
    });
    _placesRelink(op, cid, sid);
  } else if (d.changed === true) {
    const theirs = typeof d.notes === 'string' ? d.notes : '';
    const cur = q.find(x => x.d === 'note' && x.o === op.o && x.id === op.id);
    if (cur) {
      const t = _placesJoin(cur.t, theirs, typeof d.by === 'string' ? d.by : '', d.at);
      const hold = t.length > PLACE_NOTES_MAX;   // can't fit: kept here for the person to shorten, never cut
      q = q.map(x => (x === cur ? { x: cur.x, d: 'note', o: cur.o, id: cur.id, t, w: theirs, hold } : x));
      const s = placesOf(op.o).sites.find(x => x.id === op.id);
      const name = s ? s.name : 'a site', who = typeof d.by === 'string' && d.by ? d.by : 'Someone else';
      showToast(hold ? `${who} changed the notes for ${name} too. Together they’re too long to share — open the job and shorten them.`
        : `${who} changed the notes for ${name} too — both are kept.`);
    }
  } else {
    // Sent. A newer edit made meanwhile was written over exactly this.
    q = q.filter(x => x.x !== op.x).map(x => (x.d === 'note' && x.o === op.o && x.id === op.id ? Object.assign({}, x, { w: op.t }) : x));
    rows = rows.map((r) => {
      if (r.id !== op.id || r.o !== op.o) return r;
      const n = { o: r.o, id: r.id, k: 's', n: r.n };
      if (r.c) n.c = r.c;
      if (op.t) n.t = op.t;
      if (typeof d.by === 'string' && d.by) n.b = d.by.slice(0, 80);
      if (_bizIso(d.at)) n.a = d.at;
      return n;
    });
  }
  // Couldn't be written down (the phone is full): not asked again in this run.
  if (!_placesSave({ u: rec.u, at: rec.at, rows, q })) skip.add(op.x);
}

// A job started with no signal named its place by this phone's id; if the cloud
// already had that place, the job's link follows the cloud's.
function _placesRelink(op, cid, sid) {
  const c = op.ci && cid && op.ci !== cid, s = op.si && sid && op.si !== sid;
  if (!c && !s) return;
  let changed = false;
  for (const j of (state.sessions || [])) {
    if (!j) continue;
    const hitC = c && j.clientId === op.ci, hitS = s && j.siteId === op.si;
    if (!hitC && !hitS) continue;
    if (hitC) j.clientId = cid;
    if (hitS) j.siteId = sid;
    if (typeof _invalidateSessionEncoding === 'function') _invalidateSessionEncoding(j);
    changed = true;
  }
  if (changed) save();
}

// The whole list of every business I'm in (business.js businessRead). What this
// phone owes goes first. A project without the V176 SQL, or a failed read, changes
// nothing. Resolves whether anything on show changed.
function placesRead(c, uid) {
  if (!uid || uid !== _placesUid()) return Promise.resolve(false);
  return placesSend(c, uid).then(() => c.rpc('business_places')).then((res) => {
    if (!res || res.error || !Array.isArray(res.data)) return false;
    const rows = res.data.map(_placesRow).filter(Boolean);
    const old = placesLoad();
    const mine = old.u === uid;
    const same = mine && old.at > 0 && JSON.stringify(old.rows) === JSON.stringify(rows);
    _placesSave({ u: uid, at: Date.now(), rows, q: mine ? old.q : [] });
    if (!same) _placesRepaint();
    return !same;
  });
}

// 6A: only the businesses I'm in — the rest comes off this phone, with anything
// still owed to them. Called as soon as the list of businesses has been read.
function placesKeep() {
  const rec = placesLoad();
  if (!rec.u) return false;
  const mine = rec.u === _placesUid() ? new Set(businessList().map(b => b.id)) : new Set();
  const rows = rec.rows.filter(r => mine.has(r.o)), q = rec.q.filter(x => mine.has(x.o));
  if (rows.length === rec.rows.length && q.length === rec.q.length) return false;
  _placesSave({ u: rec.u, at: rec.at, rows, q });
  return true;
}

function _placesRepaint() {
  if (['settingsClients', 'cloudBusiness', 'sessions', 'overview'].indexOf(state.view) === -1) return;
  if (state.placesUI && (state.placesUI.dialog || state.placesUI.share)) return;   // a sheet of ours is open
  if (state.view === 'sessions' && state.newForm && state.newForm.show) { placesFormRefresh(); return; }
  if (typeof _syncRepaintApp === 'function') _syncRepaintApp(); else render();
}

// New job's form, in place — never a render under a field (MAP rule 3).
function placesFormRefresh() {
  if (typeof refreshNfSiteNotesOnly === 'function') refreshNfSiteNotesOnly();
  const hint = document.getElementById('nf-place-hint');
  if (hint) hint.textContent = placesFormHint();
}

function placesFormHint() {
  const org = placesOrgForNew();
  return org ? `Enter a client, a site, or both — at least one. Suggestions come from ${businessLabel(_placesBiz(org))}’s shared list; anything new you type is added to it for everyone.`
    : 'Enter a client, a site, or both — at least one. Type new ones to save them for next time, or pick from your saved list.' + (settingsPageVisible('settingsClients') ? ` Manage them under ${clientsPath()}.` : '');
}

// "Last changed by Olive (16/12/2026)" — '' when nobody has written one.
function placesNoteLine(site) {
  if (!site || !site.shared) return '';
  if (site.held) return 'Too long to share — shorten it and save.';
  if (site.noteWaiting) return 'Your change goes to the business when there’s a signal.';
  const day = _bizDay(site.at);
  return site.by ? `Last changed by ${site.by}${day ? ' · ' + day : ''}` : '';
}

// ============================================================================
// Settings → Clients: whose list, and the business's
// ============================================================================
function _placesUI() {
  if (!state.placesUI || typeof state.placesUI !== 'object') state.placesUI = { scope: '', dialog: null, share: null, find: '' };
  return state.placesUI;
}

// The list the page shows: '' = my own.
function placesScope() {
  const s = _placesUI().scope;
  return s && placesBusinesses().some(b => b.id === s) ? s : '';
}

function placesOpenList(org) {
  _placesUI().scope = businessValidId(org) ? org : '';
  _placesUI().find = '';   // V195
  if (state.clientsPage) state.clientsPage.expandedClientId = null;
  if (state.view !== 'settingsClients') setView('settingsClients'); else render();
}

function placesPickerHTML() {
  const list = placesBusinesses();
  if (!list.length) return '';
  const on = placesScope();
  return `
      <div class="settings-section" id="places-picker">
        <label class="label" for="places-scope" style="margin-top:0">Whose list</label>
        <select class="input" id="places-scope" data-change-action="places-scope">
          <option value=""${on ? '' : ' selected'}>My own list</option>
          ${list.map(b => `<option value="${escapeHTML(b.id)}"${b.id === on ? ' selected' : ''}>${escapeHTML(businessLabel(b))} — shared</option>`).join('')}
        </select>
      </div>`;
}

function placesSummary() {
  const n = placesBusinesses().filter(b => placesOn(b.id)).length;
  return n ? ` · ${n} shared list${n === 1 ? '' : 's'}` : '';
}

// The Business page's card.
function placesBizHTML(b, i) {
  if (!b || !placesBusinesses().some(x => x.id === b.id)) return '';
  const v = placesOf(b.id);
  const words = v.on ? `Shared list: ${_placesPlural(v.clients.length, 'client')} · ${_placesPlural(v.sites.length, 'site')}`
    : (b.role === 'owner' ? 'No shared client list yet. Share yours so everyone picks the same clients and sites.'
      : 'No shared client list yet. Add a client to start one, or ask the owner to share theirs.');
  return `
        <div class="places-biz" id="biz-places-${i}">
          <p class="muted">${escapeHTML(words)}</p>
          ${settingsPageVisible('settingsClients') ? `<button class="backup-action-btn" data-action="places-open" data-arg="${escapeHTML(b.id)}">Clients &amp; Sites ›</button>` : ''}
        </div>`;
}

function _placesPlural(n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); }

function _placesSiteRowHTML(s, manage) {
  const id = escapeHTML(s.id);
  return `
          <div class="client-site-row">
            <span class="client-site-main"><span class="client-site-name">${s.notes ? `<span class="site-notes-mark" title="Has site notes">${icon('list')}</span> ` : ''}${escapeHTML(s.name)}</span>${placeRegularChipHTML(s)}</span>
            <div class="client-site-actions">
              <button class="link-btn" data-action="places-edit" data-arg="${id}">${manage && !s.waiting ? 'Edit' : (s.waiting ? 'Notes' : 'Notes &amp; contact')}</button>
              ${manage && !s.waiting ? `<button class="link-btn danger" data-action="places-remove" data-arg="${id}">${icon('trash-2')} Remove</button>` : ''}
            </div>
          </div>`;
}

// ---- V195 (R101): Clients and sites, where there is room (office.js) ------------------------
// A table of clients; the one clicked has its sites beside it (state.clientsPage.expandedClientId,
// as the phone's list). `org` '' = your own list. The sheets are the phone's, and the buttons call
// what they always have. When each site was last tested is the due list's own read (tidy.js, V189).
const PLACES_NO_CLIENT = '-';   // the row for sites with no client: never an id (a record's or the cloud's)
function _placesWideModel(org) {
  const v = org ? placesOf(org) : null, due = typeof tidyDueBySite === 'function' ? tidyDueBySite(org) : null;
  const clients = org ? v.clients : sortedClients(), all = (org ? v.sites : state.sites).slice().sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base', numeric: true }));
  const rows = clients.map(c => ({ id: c.id, c, name: c.name, contact: placeContactLine(c), sites: all.filter(s => s.clientId === c.id) }));
  const loose = all.filter(s => !s.clientId || !clients.some(c => c.id === s.clientId));
  if (loose.length) rows.push({ id: PLACES_NO_CLIENT, c: null, name: 'No client', contact: '', sites: loose });
  for (const r of rows) {
    r.last = '';
    if (due) for (const s of r.sites) { const d = due.by.get(String(s.id)); if (d && typeof d.on === 'string' && d.on > r.last) r.last = d.on; }
  }
  const q = String(_placesUI().find || '').trim().toLowerCase();
  const has = (r) => [r.name, r.contact].concat(r.sites.map(s => s.name)).some(w => String(w).toLowerCase().includes(q));
  return { due, all: rows, rows: q ? rows.filter(has) : rows, sites: all.length, clients: clients.length, q };
}
function placesSearch(v) { _placesUI().find = String(v == null ? '' : v); placesWidePaint(); }
// The table and the client beside it, in place: never the search box, nor a sheet that is open.
function placesWidePaint() {
  if (typeof officeWide !== 'function' || !officeWide() || state.view !== 'settingsClients') return false;
  const org = placesScope(), m = _placesWideModel(org), area = document.getElementById('places-area'), side = document.getElementById('places-side');
  if (area) area.innerHTML = _placesTableHTML(m, org);
  if (side) { const r = m.all.find(x => x.id === state.clientsPage.expandedClientId); if (r) side.innerHTML = _placesSideHTML(org, m, r); }
  return true;
}
function _placesTableHTML(m, org) {
  if (!m.all.length) return emptyStateHTML('building-2', org ? 'Nothing shared yet' : 'No clients yet', 'Add a client, then the sites you test at. They’re offered when a job is started.');
  if (!m.rows.length) return `<p class="muted pm-note" id="places-none">Nothing matches “${escapeHTML(m.q)}”.</p>`;
  const on = state.clientsPage.expandedClientId, cols = [['op-name', 'Client'], ['op-sites', 'Sites'], ['op-contact', 'Contact']].concat(m.due ? [['op-last', 'Last tested']] : []);
  return `<table class="oj-table" id="places-table">${officeThHTML(cols)}<tbody>${m.rows.map(r => {
    const id = escapeHTML(r.id);
    return `<tr class="oj-row${r.id === on ? ' is-sel' : ''}" data-action="client-toggle" data-arg="${id}"><td class="op-name"><button class="oj-open" id="places-open-${id}" data-action="client-toggle" data-arg="${id}" aria-expanded="${r.id === on}">${escapeHTML(r.name)}</button><div class="oj-sub op-fold">${escapeHTML(r.contact)}</div></td>
        <td class="op-sites">${r.sites.length}</td><td class="op-contact">${r.contact ? escapeHTML(r.contact) : r.c ? '<span class="muted">No contact yet</span>' : ''}</td>${m.due ? `<td class="op-last">${r.last ? escapeHTML(formatDate(r.last)) : '<span class="muted">No finished job yet</span>'}</td>` : ''}</tr>`;
  }).join('')}</tbody></table>`;
}
// One thing said about a site: what it needs, else that it's a repeat one.
function _placesSiteState(s, due) {
  const d = due ? due.by.get(String(s.id)) : null, det = placeDetailsOf(s);
  const next = d && d.next && typeof d.next === 'object' ? d.next : null;
  const sub = next && next.k === 'started' ? 'Started' + (next.who ? ' by ' + next.who : '') : next && next.k === 'planned' ? 'Planned' + (next.who ? ' for ' + next.who : '')
    : d ? 'Tested ' + formatDate(d.on) : due ? 'No finished job yet' : '';
  const chip = det.r && d && !next && d.due < due.month ? ['Overdue', 'is-bad'] : det.r && d && !next && d.due === due.month ? ['Due this month', 'is-warn']
    : det.r ? ['Repeat' + (det.e ? `, ${det.e} month${det.e === 1 ? '' : 's'}` : ''), 'is-accent'] : null;
  return { sub, chip };
}
function _placesSideHTML(org, m, r) {
  const manage = org ? placesMayManage(org) : true, id = escapeHTML(r.id), real = !!r.c && !r.c.waiting;
  const site = (s) => {
    const x = _placesSiteState(s, m.due), sid = escapeHTML(s.id), mine = manage && !s.waiting;
    const btns = org ? `<button class="link-btn" data-action="places-edit" data-arg="${sid}">${mine ? 'Edit' : s.waiting ? 'Notes' : 'Notes and contact'}</button>${mine ? `<button class="link-btn danger" data-action="places-remove" data-arg="${sid}">Remove</button>` : ''}`
      : `<button class="link-btn" data-action="site-rename" data-arg="${sid}">Edit</button><button class="link-btn" data-action="site-assign" data-arg="${sid}">${r.c ? 'Move' : 'Choose a client'}</button><button class="link-btn danger" data-action="site-delete" data-arg="${sid}">Delete</button>`;
    return `<div class="op-site"><div class="op-site-top"><span><b>${s.notes || (!org && siteNotesOf(s)) ? `<span class="site-notes-mark" title="Has site notes">${icon('list')}</span> ` : ''}${escapeHTML(s.name)}</b>${x.sub ? `<div class="oj-sub">${escapeHTML(x.sub)}</div>` : ''}</span>${x.chip ? `<span class="office-chip ${x.chip[1]}">${escapeHTML(x.chip[0])}</span>` : ''}</div><div class="op-btns">${btns}</div></div>`;
  };
  const edit = org ? ['places-edit', 'places-remove', 'Remove'] : ['client-rename', 'client-delete', 'Delete'];
  return `<div class="oj-side-head"><div><h2 class="oj-side-title" id="places-side-title" tabindex="-1">${escapeHTML(r.name)}</h2><p class="muted oj-side-sub">${_placesPlural(r.sites.length, 'site')}. ${r.c ? escapeHTML(r.contact || 'No contact yet') : 'Not under any client'}</p></div>
        <button class="icon-btn-sm" id="places-side-close" data-action="client-toggle" data-arg="${id}" aria-label="Close client">${icon('x')}</button></div>
      ${real && manage ? `<div class="op-pair"><button class="btn-secondary" id="places-side-edit" data-action="${edit[0]}" data-arg="${id}">${r.contact ? 'Edit client' : 'Name and contact'}</button><button class="btn-secondary op-danger" data-action="${edit[1]}" data-arg="${id}">${edit[2]}</button></div>` : ''}
      <div class="op-site-list">${r.sites.length ? r.sites.map(site).join('') : '<p class="muted">No sites for this client yet.</p>'}</div>
      ${real && manage ? `<button class="btn-secondary" id="places-side-add" data-action="${org ? 'places-add' : 'site-add'}" data-arg="${id}">Add a site</button>` : ''}`;
}
function renderPlacesWide(org) {
  const m = _placesWideModel(org), b = org ? _placesBiz(org) : null, manage = org ? placesMayManage(org) : true;
  const on = m.all.find(r => r.id === state.clientsPage.expandedClientId);
  const pairs = typeof tidyPairsFor === 'function' ? tidyPairsFor(org).length : 0, line = typeof tidyDueLine === 'function' ? tidyDueLine(org) : '';
  const lists = placesBusinesses();
  const pick = lists.length ? `<select class="input op-scope" id="places-scope" data-change-action="places-scope" aria-label="Whose list"><option value=""${org ? '' : ' selected'}>My own list</option>${lists.map(x => `<option value="${escapeHTML(x.id)}"${x.id === org ? ' selected' : ''}>${escapeHTML(businessLabel(x))}, shared</option>`).join('')}</select>` : '';
  const sub = `${_placesPlural(m.clients, 'client')}, ${_placesPlural(m.sites, 'site')}. ${org ? `Shared with everyone in ${businessLabel(b)}.` : 'Your own list.'} Changing it never changes a job already made.`;
  return `
    <div class="screen screen-wide" id="places-page">
      ${officeHeadHTML('Clients & Sites', `<p class="muted office-more-sub" id="places-intro">${escapeHTML(sub)}</p>`, manage ? `<button class="btn-primary office-head-btn" id="places-add-client" data-action="${org ? 'places-add' : 'client-add'}" data-arg="">Add a client</button>` : '')}
      ${pairs ? `<div class="office-warn op-warn"><span>${pairs === 1 ? 'Two names look' : `${pairs} pairs of names look`} like the same place.</span><button class="btn-secondary" id="tidy-open" data-action="tidy-open" data-arg="${escapeHTML(org || '')}">Tidy your sites</button></div>` : ''}
      <div class="office-search"><input aria-label="Search client or site" type="search" class="search-input" id="places-find" data-input-action="places-search" placeholder="Search client, site or contact…" value="${escapeHTML(_placesUI().find || '')}" autocomplete="off">${pick}</div>
      <div class="oj-wrap${on ? ' has-look' : ''}"><div class="oj-main"><div id="places-area">${_placesTableHTML(m, org)}</div>
          ${line ? `<p class="muted tidy-due" id="tidy-due">${escapeHTML(line)}</p>` : ''}
          <div class="op-foot">${b && b.role === 'owner' ? '<button class="pm-look-link" id="places-share" data-action="places-share">Share from my own list…</button>' : ''}${!org && state.sessions.length ? '<button class="pm-look-link" id="clients-rebuild-btn" data-action="clients-rebuild">Add any missing from my jobs</button>' : ''}</div></div>
        ${on ? `<div class="oj-backdrop" data-action="client-toggle" data-arg="${escapeHTML(on.id)}"></div><aside class="oj-side" id="places-side" aria-labelledby="places-side-title">${_placesSideHTML(org, m, on)}</aside>` : ''}</div>
      ${org ? _placesDialogHTML(org) + _placesShareHTML(org) : renderClientsDialogHTML()}
      ${typeof tidySheetHTML === 'function' ? tidySheetHTML(org) : ''}
    </div>`;
}

function renderPlacesPage(org) {
  const b = _placesBiz(org), v = placesOf(org), manage = placesMayManage(org), owner = b && b.role === 'owner';
  const name = businessLabel(b);
  const cards = v.clients.map((c) => {
    const open = state.clientsPage.expandedClientId === c.id;
    const sites = v.sites.filter(s => s.clientId === c.id);
    const id = escapeHTML(c.id);
    return `
      <div class="client-card${open ? ' expanded' : ''}">
        <button class="client-head" data-action="client-toggle" data-arg="${id}" aria-expanded="${open}">
          <span class="client-head-text">
            <span class="client-head-name">${escapeHTML(c.name)}</span>
            <span class="client-head-sub">${escapeHTML([sites.length ? _placesPlural(sites.length, 'site') : 'No sites', placeCertWords(c), placeContactLine(c)].filter(Boolean).join(' · '))}</span>
          </span>
          <span class="client-head-chevron">${icon(open ? 'chevron-down' : 'chevron-right')}</span>
        </button>
        ${manage && !c.waiting ? `
        <div class="client-head-actions">
          <button class="link-btn" data-action="places-edit" data-arg="${id}">Edit</button>
          <button class="link-btn danger" data-action="places-remove" data-arg="${id}">${icon('trash-2')} Remove</button>
        </div>` : ''}
        ${open ? `
        <div class="client-sites">
          ${sites.length ? sites.map(s => _placesSiteRowHTML(s, manage)).join('') : '<p class="muted" style="margin:4px 0 8px">No sites for this client yet.</p>'}
          ${manage && !c.waiting ? `<button class="btn-secondary client-add-site-btn" data-action="places-add" data-arg="${id}">+ Add site</button>` : ''}
        </div>` : ''}
      </div>`;
  }).join('');
  const loose = v.sites.filter(s => !s.clientId);
  const looseHTML = loose.length ? `
      <div class="client-card unassigned-card">
        <div class="client-head client-head-static">
          <span class="client-head-text">
            <span class="client-head-name">No client</span>
            <span class="client-head-sub">${_placesPlural(loose.length, 'site')}</span>
          </span>
        </div>
        <div class="client-sites">${loose.map(s => _placesSiteRowHTML(s, manage)).join('')}</div>
      </div>` : '';
  const intro = manage
    ? `Everyone in ${name} picks from this list when a job is for ${name}. Renaming or removing here never changes a job that’s already been made.`
    : `Everyone in ${name} picks from this list. Start a job somewhere new and it’s added for everyone. Anyone can update a site’s notes and its contact.`;
  return `
    <div class="screen" id="places-page">
      ${renderSettingsSubHeader('Clients')}
      ${placesPickerHTML()}
      <div class="settings-section">
        <p class="muted" style="margin-top:0" id="places-intro">${escapeHTML(intro)}</p>
        ${manage ? '<button class="btn-primary" id="places-add-client" data-action="places-add" data-arg="" style="margin-top:4px">+ Add client</button>' : ''}
        ${owner ? `<button class="btn-secondary" id="places-share" data-action="places-share" style="width:100%;margin-top:10px">Share from my own list…</button>` : ''}
      </div>
      ${typeof tidySectionHTML === 'function' ? tidySectionHTML(org) : ''}
      ${v.on ? '' : emptyStateHTML('building-2', 'Nothing shared yet', owner
        ? 'Tick which of your own clients to share, or add one here. Until then everyone’s New job uses their own list, as before.'
        : 'Add a client here, or ask the owner to share theirs. Until then everyone’s New job uses their own list, as before.')}
      <div class="clients-list">${cards}${looseHTML}</div>
      ${_placesDialogHTML(org)}
      ${_placesShareHTML(org)}
      ${typeof tidySheetHTML === 'function' ? tidySheetHTML(org) : ''}
    </div>
  `;
}

// ---- the add / edit sheet --------------------------------------------------------
function placesAdd(clientId) {
  const org = placesScope();
  if (!org || !placesMayManage(org)) return;
  _placesUI().dialog = { mode: 'add', kind: clientId ? 's' : 'c', id: '', client: clientId || '', name: '', notes: '', det: placeDetailsOf(null) };
  render();
}

function placesEdit(id) {
  const org = placesScope(), v = placesOf(org);
  const s = v.sites.find(x => x.id === id), c = s ? null : v.clients.find(x => x.id === id);
  if (!s && (!c || !placesMayManage(org))) return;
  // V188: `det` the details as typed, `was` as they were when the sheet opened (the cloud
  // compares, so nobody's change is written over unseen — as for notes, R87 5A).
  _placesUI().dialog = s ? { mode: 'edit', kind: 's', id, client: s.clientId, name: s.name, notes: s.notes, det: placeDetailsOf(s), was: placeDetailsOf(s) }
    : { mode: 'edit', kind: 'c', id, client: '', name: c.name, notes: '', det: placeDetailsOf(c), was: placeDetailsOf(c) };
  render();
}

function placesDialogClose() { _placesUI().dialog = null; render(); }
function placesField(key, v) { const d = _placesUI().dialog; if (d && ['name', 'notes', 'client'].indexOf(key) !== -1) d[key] = v; }

// Longer than a note may be typed only when two were joined; never cut on open.
function placesNotesLimit(text) { return Math.max(SITE_NOTES_MAX, Math.min(PLACE_NOTES_MAX, String(text || '').length)); }

function _placesDialogHTML(org) {
  const d = _placesUI().dialog;
  if (!d) return '';
  const v = placesOf(org);
  const site = d.kind === 's', held = v.sites.find(s => s.id === d.id);
  const manage = placesMayManage(org) && !(held && held.waiting);
  const title = d.mode === 'add' ? (site ? 'Add site' : 'Add client') : (site ? (manage ? 'Edit site' : 'Site notes and contact') : 'Edit client');
  // V188 26A: anyone may set a site's contact; a client's, and the Regular tick and
  // period, only the Owner, a Team leader or the Office. Not on one still waiting to send.
  const details = manage || (site && held && !held.waiting && d.mode === 'edit');
  const parent = v.clients.find(c => c.id === d.client);
  const line = site ? placesNoteLine(held) : '';
  const clientOpts = [{ id: '', name: 'No client' }].concat(v.clients.filter(c => !c.waiting))
    .map(c => `<option value="${escapeHTML(c.id)}"${c.id === (d.client || '') ? ' selected' : ''}>${escapeHTML(c.name)}</option>`).join('');
  return `
      <div class="modal-backdrop" data-action="places-cancel" style="z-index:300"></div>
      <div class="bulk-sheet" id="places-sheet" style="z-index:301" role="dialog" aria-label="${title}">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">${title}</h3>
          <button class="fail-close-btn" data-action="places-cancel" aria-label="Cancel">×</button>
        </div>
        <div class="sheet-scroll" id="places-sheet-body">
        ${site && !manage ? `<p class="muted" style="margin:0 0 12px">${escapeHTML(d.name)}${parent ? ' · ' + escapeHTML(parent.name) : ''}</p>` : ''}
        ${manage ? `
        <label class="label" for="places-name">${site ? 'Site name' : 'Client name'}</label>
        <input class="input" id="places-name" data-input-action="places-name" maxlength="${PLACE_NAME_MAX}" value="${escapeHTML(d.name)}" autocomplete="off">` : ''}
        ${site && manage ? `
        <label class="label" for="places-client" style="margin-top:12px">Client</label>
        <select class="input" id="places-client" data-change-action="places-client">
          ${clientOpts}
        </select>` : ''}
        ${site ? `
        <label class="label" for="places-notes" style="margin-top:12px">Site notes <span class="hint">(everyone in the business sees these &mdash; never printed)</span></label>
        <textarea class="textarea" id="places-notes" data-input-action="places-notes" maxlength="${placesNotesLimit(d.notes)}" rows="5" placeholder="Door codes, difficult locations, reminders">${escapeHTML(d.notes)}</textarea>
        ${line ? `<p class="muted places-note-by">${escapeHTML(line)}</p>` : ''}` : ''}
        ${details ? placeDetailsFormHTML(d.det, site, manage, !d.client) : ''}
        ${details && d.clash ? `<p class="places-clash" id="places-clash" role="alert">${escapeHTML(d.clash)}</p>` : ''}
        </div>
        <button class="btn-primary" id="places-save" data-action="places-save" style="margin-top:14px">${d.mode === 'add' ? 'Add' : 'Save'}</button>
      </div>`;
}

// V188: what the sheet changes in a place's details, as the cloud takes them —
// { d: the fields changed, was: those fields as the sheet first showed them } — or
// null. The Regular tick and period only for the Owner, a Team leader or the Office.
function placesDetailDiff(d, manage) {
  if (!d || !d.det) return null;
  const w = d.was || placeDetailsOf(null), n = d.det, out = {}, was = {};
  [['cn', 'n'], ['cp', 'p'], ['ce', 'm']].forEach(([k, kind]) => {
    const v = cleanContact(kind, n[k]) || '';
    if (v !== (w[k] || '')) { out[k] = v; was[k] = w[k] || null; }
  });
  if (manage && (n.x || '') !== (w.x || '')) { out.x = n.x || ''; was.x = w.x || null; }   // V200
  if (manage && d.kind === 's') {
    if (!!n.r !== !!w.r) { out.r = !!n.r; was.r = w.r ? true : null; }
    const ne = n.r ? (cleanEvery(n.e) || null) : null, we = w.r ? (cleanEvery(w.e) || null) : null;
    if (ne !== we) { out.e = ne; was.e = we; }
  }
  return Object.keys(out).length ? { d: out, was } : null;
}

// Sends one place's details. true: saved; 'clash': someone changed them meanwhile —
// theirs are put in the sheet and said, nothing of ours written (never a silent loss);
// false: not sent (no signal, refused — _bizCall has said why).
function _placesDetailsSend(org, id, diff, d) {
  return _bizCall('place_details', { o: org, place: id, d: diff.d, was: diff.was },
    'You need a signal to change a contact or a Repeat site on the shared list.').then((r) => {
    if (r === null || !r || typeof r !== 'object') return false;
    if (r.changed === true) {
      const row = _placesRow(Object.assign({ o: org, id, k: d.kind, n: d.name || 'x' }, r.row || {}));
      const theirs = placeDetailsOf(row ? { contactName: row.cn, contactPhone: row.cp, contactEmail: row.ce, regular: row.r === true, every: row.e, certNeed: row.x } : null);
      d.det = Object.assign({}, theirs); d.was = Object.assign({}, theirs);
      d.clash = `${(row && row.db) || 'Someone'} changed these details just now — theirs are shown. Change them again and save if yours should stand.`;
      return 'clash';
    }
    return true;
  });
}

// ⚠ The page stays as it is until the cloud has answered: a refusal (a name already
// there) leaves the sheet open with what was typed.
function placesSave() {
  const ui = _placesUI(), d = ui.dialog, org = placesScope();
  if (!d || !org || d.busy) return Promise.resolve(false);
  const v = placesOf(org), name = _placesClean(d.name);
  const done = (words) => {
    ui.dialog = null;
    if (d.kind === 's' && d.client) state.clientsPage.expandedClientId = d.client;
    render(); if (words) showToast(words);
    return placesRefresh().then(() => true);
  };
  const held = d.kind === 's' ? v.sites.find(s => s.id === d.id) : v.clients.find(c => c.id === d.id);
  const manage = placesMayManage(org) && !(held && held.waiting);
  const renamed = d.mode === 'edit' && held && placesMayManage(org) && !held.waiting
    && (name !== held.name || (d.kind === 's' && (d.client || '') !== held.clientId));
  if (!name) { showToast(d.kind === 's' ? 'Enter a site name' : 'Enter a client name'); return Promise.resolve(false); }
  // V188: the details are checked before anything is sent.
  const bad = placeDetailsProblem(d.det);
  if (bad) { showToast(bad); return Promise.resolve(false); }
  const diff = (held && held.waiting) ? null : placesDetailDiff(d, manage);
  // After the place is there: its details (V188), then the sheet closes — or, on a
  // clash, stays open with theirs.
  const thenDetails = (id, words) => {
    if (!diff || !businessValidId(id)) return done(words);
    d.busy = true;
    return _placesDetailsSend(org, id, diff, d).then((r) => {
      d.busy = false;
      if (r === 'clash') { if (d.mode === 'add') { d.mode = 'edit'; d.id = id; } render(); return placesRefresh().then(() => false); }
      if (r === false) {
        if (d.mode === 'add' || renamed) return done(words + ' — the contact wasn’t sent');
        render(); return false;
      }
      return done(words);
    });
  };
  // Notes alone work with no signal.
  if (d.mode === 'edit' && !renamed) {
    const changed = d.kind === 's' && placesSetNotes(org, d.id, d.notes);
    // V207 (c23): "Contact saved" only when that is what changed.
    if (diff) return thenDetails(d.id, changed || !Object.keys(diff.d || diff).every(k => /^c[npe]$/.test(k)) ? (d.kind === 's' ? 'Site saved' : 'Client saved') : 'Contact saved');
    ui.dialog = null; render();
    if (changed) showToast('Site notes saved');
    return Promise.resolve(changed);
  }
  d.busy = true;
  const need = 'You need a signal to change the shared list.';
  if (d.mode === 'add') {
    const parent = d.kind === 's' ? v.clients.find(c => c.id === d.client) : null;
    const dup = d.kind === 's' ? v.sites.some(s => s.clientId === (d.client || '') && _placesKeyOf(s.name) === _placesKeyOf(name))
      : v.clients.some(c => _placesKeyOf(c.name) === _placesKeyOf(name));
    if (dup) { d.busy = false; showToast('That’s already on the list'); return Promise.resolve(false); }
    return _bizCall('place_add', { o: org, client: d.kind === 's' ? (parent ? parent.name : '') : name, site: d.kind === 's' ? name : '', cid: null, sid: null }, need).then((r) => {
      d.busy = false;
      if (r === null) return false;
      const id = d.kind === 's' ? (r && r.site) : (r && r.client);
      // ⚠ Notes after the list is read again: a site not on it yet can't take a note (V176).
      return thenDetails(id, d.kind === 's' ? 'Site added' : 'Client added').then((ok) => {
        if (d.kind === 's' && _placesNote(d.notes) && businessValidId(id)) placesSetNotes(org, id, d.notes);
        return ok;
      });
    });
  }
  return _bizCall('place_edit', { o: org, place: d.id, name, parent: d.kind === 's' ? (d.client || null) : null }, need).then((r) => {
    d.busy = false;
    if (r === null) return false;
    if (d.kind === 's') placesSetNotes(org, d.id, d.notes);
    return thenDetails(d.id, 'Saved');
  });
}

function placesRemove(id) {
  const org = placesScope(), v = placesOf(org);
  if (!placesMayManage(org)) return;
  const s = v.sites.find(x => x.id === id), c = s ? null : v.clients.find(x => x.id === id);
  if (!s && !c) return;
  const under = c ? v.sites.filter(x => x.clientId === id) : [];
  const notes = (s ? [s] : under).filter(x => x.notes).length;
  const bits = [`Remove “${(s || c).name}”${under.length ? ` and its ${_placesPlural(under.length, 'site')}` : ''} from ${businessLabel(_placesBiz(org))}’s shared list?`];
  if (notes) bits.push(s ? 'Its site notes go with it.' : `The notes on ${_placesPlural(notes, 'site')} go with it.`);
  bits.push('Everyone in the business stops seeing it. Jobs already made keep their names. This can’t be undone.');
  openConfirmSheet({
    title: s ? 'Remove site?' : 'Remove client?', message: bits.join(' '), confirmLabel: 'Remove',
    onConfirm: () => _bizCall('place_remove', { o: org, place: id }, 'You need a signal to change the shared list.')
      .then((r) => { if (r !== null) { showToast('Removed'); return placesRefresh(); } return false; }),
  });
}

// After a change: the lists read again, the page painted.
function placesRefresh() {
  const uid = _bizUid();
  if (!uid) return Promise.resolve(false);
  return _bizClient().then((c) => placesRead(c, uid)).catch(() => false);
}

// ---- 3A: the Owner ticks which of their own clients to share -------------------------
function placesShareOpen() {
  const org = placesScope(), b = _placesBiz(org);
  if (!b || b.role !== 'owner') return;
  _placesUI().share = { picked: {} };   // nothing ticked to begin with
  render();
}
function placesShareClose() { _placesUI().share = null; render(); }

// My own clients, then my sites with no client. `there`: already shared.
function placesShareRows(org) {
  const rows = sortedClients().map(c => ({ key: c.id, name: c.name, sites: sitesForClient(c.id), there: !!placesFind(org, c.name, '').client }));
  const loose = unassignedSites();
  if (loose.length) rows.push({ key: 'none', name: 'Sites with no client', loose: true, sites: loose, there: false });
  return rows;
}

function _placesShareWords(n) { return n ? `Share ${_placesPlural(n, 'client')}` : 'Tick the clients to share'; }

function _placesShareHTML(org) {
  const sh = _placesUI().share;
  if (!sh) return '';
  const rows = placesShareRows(org);
  const n = rows.filter(r => sh.picked[r.key]).length;
  return `
      <div class="modal-backdrop" data-action="places-share-cancel" style="z-index:300"></div>
      <div class="bulk-sheet" id="places-share-sheet" style="z-index:301" role="dialog" aria-label="Share clients">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">Share clients</h3>
          <button class="fail-close-btn" data-action="places-share-cancel" aria-label="Cancel">×</button>
        </div>
        <p class="muted" style="margin:0 0 10px">A copy of each client you tick goes to ${escapeHTML(businessLabel(_placesBiz(org)))}, with its sites, <strong>site notes</strong> (door codes and so on) and <strong>contacts</strong>. Everyone in the business will see them. Your own list stays as it is.</p>
        ${rows.length ? `
        <div class="places-share-list sheet-scroll" id="places-share-list">
          ${rows.map(r => `
          <label class="places-share-row">
            <input type="checkbox" data-change-action="places-share-tick" data-arg="${escapeHTML(r.key)}"${sh.picked[r.key] ? ' checked' : ''}>
            <span class="places-share-text"><span class="places-share-name">${escapeHTML(r.name)}</span>
            <span class="muted">${r.sites.length ? _placesPlural(r.sites.length, 'site') : 'No sites'}${r.sites.some(s => siteNotesOf(s)) ? ' · has notes' : ''}${r.there ? ' · already shared' : ''}</span></span>
          </label>`).join('')}
        </div>
        <button class="link-btn" id="places-share-all" data-action="places-share-all" style="margin-top:8px">${n === rows.length ? 'Untick all' : 'Tick all'}</button>
        <button class="btn-primary" id="places-share-go" data-action="places-share-go" style="margin-top:8px"${n ? '' : ' disabled'}>${_placesShareWords(n)}</button>`
    : '<p class="muted">Your own list is empty — add clients to the shared list instead.</p>'}
      </div>`;
}

// In place: a render would jump the list back to its top.
function placesShareTick(key, on) {
  const sh = _placesUI().share;
  if (!sh) return;
  if (on) sh.picked[key] = true; else delete sh.picked[key];
  const all = placesShareRows(placesScope()).length, n = Object.keys(sh.picked).length;
  const go = document.getElementById('places-share-go'), al = document.getElementById('places-share-all');
  if (go) { go.disabled = !n; go.textContent = _placesShareWords(n); }
  if (al) al.textContent = n === all ? 'Untick all' : 'Tick all';
}

function placesShareAll() {
  const sh = _placesUI().share;
  if (!sh) return;
  const rows = placesShareRows(placesScope());
  const all = rows.every(r => sh.picked[r.key]);
  sh.picked = {};
  if (!all) rows.forEach(r => { sh.picked[r.key] = true; });
  render();
}

function placesShareGo() {
  const ui = _placesUI(), sh = ui.share, org = placesScope();
  if (!sh || sh.busy) return Promise.resolve(false);
  const rows = placesShareRows(org).filter(r => sh.picked[r.key]);
  if (!rows.length) return Promise.resolve(false);
  // V188: each client's contact, and each site's contact, Regular tick and period, go
  // with the copy (only what's set; the cloud fills only empty fields on one already there).
  const det = (rec, site) => {
    const x = placeDetailsOf(rec), o = {};
    if (x.cn) o.cn = x.cn; if (x.cp) o.cp = x.cp; if (x.ce) o.ce = x.ce;
    if (x.x) o.x = x.x;   // V200
    if (site && x.r) { o.r = true; if (x.e) o.e = x.e; }
    return o;
  };
  const list = rows.map(r => Object.assign({ name: r.loose ? '' : r.name }, r.loose ? {} : det(clientById(r.key), false),
    { sites: r.sites.map(s => Object.assign({ name: s.name, notes: siteNotesOf(s) }, det(s, true))) }));
  sh.busy = true;
  return _bizCall('places_share', { o: org, list }, 'You need a signal to share your clients.').then((r) => {
    sh.busy = false;
    if (r === null) return false;
    ui.share = null;
    render();
    showToast(`Shared with ${businessLabel(_placesBiz(org))}`);
    return placesRefresh().then(() => true);
  });
}

// The database's refusals in plain words (business.js businessTeamError). '' = not ours.
function placesErrorWords(t) {
  const s = String(t || '');
  if (/(place_add|place_edit|place_remove|places_share|place_notes|business_places)/.test(s) && /PGRST202|Could not find the function|does not exist/i.test(s)) return PLACES_UPDATE_WORDS;
  const code = _placesCode({ message: s });
  if (!code) return '';
  if (code === 'role') return 'Only the Owner, a Team leader or the Office can change the shared list.';
  if (code === 'same') return 'There’s already one with that name on the list.';
  if (code === 'gone') return 'That’s no longer on the list — someone may have removed it.';
  if (code === 'plan') return 'This business’s plan has ended, so its shared list can’t be changed until it’s renewed.';
  if (code === 'full') return 'The shared list is full (5,000 clients and sites). Remove some first.';
  return 'That didn’t go through — try again with a signal.';
}
