/*!
 * PATGo PWA — storage.js (persistence layer)
 * v23 (June 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 *
 * The localStorage boundary: the key-shortening codec, load() (with all
 * migrations), save(), and storage-usage stats. The in-memory state keeps
 * full readable keys everywhere else; compression is applied only here.
 * Backups stay human-readable (long keys) — see backup.js.
 */

// ---------- v14: Storage codec (key-shortening compression) ----------
// Reduces the on-disk size of state.sessions — by far the largest stored
// value — by replacing the long, repeated property names on every session
// and item object with one- or two-character codes before JSON.stringify,
// and expanding them back on read. With thousands of items, the repeated
// field names ("location", "assetNo", "itemType"...) are a big chunk of the
// 5 MB localStorage budget; shortening them typically saves 30–50%.
//
// IMPORTANT design choice: this is a TRANSPARENT codec applied ONLY at the
// save()/load() boundary. The in-memory state.sessions objects keep their
// full, readable property names everywhere else in the app — render code,
// CSV export, import, search etc. are all unchanged and never see short
// keys. That keeps the blast radius tiny and the data debuggable in memory.
//
// Backups (buildBackup / restoreBackupFromFile) deliberately stay in the
// FULL, human-readable long-key format — a backup should be readable and
// portable, not an opaque compressed blob. Only the localStorage copy is
// compressed.
//
// Format detection: the compressed payload is wrapped as
//   { _c: 1, s: [ ...short-key sessions... ] }
// The _c marker (compression version) lets load() tell a compressed blob
// from a legacy plain array. Anything that isn't this shape is treated as
// legacy uncompressed data and read as-is, then re-saved compressed on the
// next save() — a seamless one-way migration with no separate migration
// step and full backward compatibility with v13 and earlier stored data.

const STORAGE_CODEC_VERSION = 1;

// Session-level field map. Long name → short code.
// 'items' is handled specially (its array elements are item objects, encoded
// with ITEM_KEY_MAP). Any session field NOT listed here is passed through
// unchanged under its original name, so future additions are safe even before
// they're added to the map (they just won't be compressed until added).
const SESSION_KEY_MAP = {
  id:          'i',
  name:        'n',
  site:        's',
  engineer:    'e',
  prefix:      'p',
  date:        'd',
  startNumber: 'sn',
  locked:      'l',
  // v14 export-state fields (see below)
  exportedAt:  'xa',
  exportDirty: 'xd',
  // v66: which test instrument this job was tested with. Additive — pre-v66
  // sessions simply lack it and resolve to the active instrument, which is what
  // they printed before (decision 3A). `instrumentSnapshot` (the frozen copy
  // written when a referenced instrument is deleted) is deliberately NOT mapped:
  // it is rare, nested, and the codec passes unlisted fields through unchanged.
  instrumentId: 'ii'
};

// Item-level field map. Long name → short code.
const ITEM_KEY_MAP = {
  id:       'i',
  assetNo:  'a',
  location: 'o',
  itemType: 't',
  notes:    'm',
  result:   'r',
  // v17: per-item timestamp (ISO string), present only on items logged while
  // Item Timestamps was enabled. Short code 'c' (captured). Absent on items
  // logged before the feature, which cost nothing — encodeWithMap drops
  // undefined values.
  ts:       'c'
};

// Build the reverse maps once.
const SESSION_KEY_MAP_REV = Object.fromEntries(
  Object.entries(SESSION_KEY_MAP).map(([k, v]) => [v, k])
);
const ITEM_KEY_MAP_REV = Object.fromEntries(
  Object.entries(ITEM_KEY_MAP).map(([k, v]) => [v, k])
);

// Encode one object using a forward map, leaving unmapped keys under their
// original name. undefined values are dropped (so absent optional fields cost
// nothing). The 'items' key on sessions is encoded recursively as items.
function encodeWithMap(obj, map, isSession) {
  const out = {};
  for (const key in obj) {
    if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;
    const val = obj[key];
    if (val === undefined) continue;
    if (isSession && key === 'items') {
      out['it'] = Array.isArray(val) ? val.map(encodeItem) : [];
      continue;
    }
    const shortKey = map[key] || key;
    out[shortKey] = val;
  }
  return out;
}

function decodeWithMap(obj, revMap, isSession) {
  const out = {};
  for (const key in obj) {
    if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;
    const val = obj[key];
    if (isSession && key === 'it') {
      out['items'] = Array.isArray(val) ? val.map(decodeItem) : [];
      continue;
    }
    const longKey = revMap[key] || key;
    out[longKey] = val;
  }
  return out;
}

function encodeItem(item)    { return encodeWithMap(item, ITEM_KEY_MAP, false); }
function decodeItem(item)    { return decodeWithMap(item, ITEM_KEY_MAP_REV, false); }
function encodeSession(sess) { return encodeWithMap(sess, SESSION_KEY_MAP, true); }
function decodeSession(sess) { return decodeWithMap(sess, SESSION_KEY_MAP_REV, true); }

// ---------- v23 (E1): per-session encoded cache ----------
// PROBLEM this solves: pre-v23, every save() re-encoded (key-shortened) EVERY
// session and EVERY item in storage, even though a single logged item changes
// only the one session you're working in. On a large database that's thousands
// of object allocations on every PASS tap — work that grows with your total
// history and makes late-in-the-day taps feel sticky.
//
// FIX: cache each session's encoded form, keyed on the session OBJECT itself via
// a WeakMap (so it's automatically dropped when a session is pruned/garbage-
// collected — no manual cleanup, no leak). On the next serialise we reuse a
// session's cached encoding UNLESS we can prove it might have changed.
//
// CORRECTNESS (why this can't silently save stale data — the one real risk):
//   1. The ACTIVE session is ALWAYS re-encoded, cache bypassed. In-place item
//      edits (items[i] = {...}) and appends happen only on the active session
//      during logging, and they keep the same `items` array reference, so this
//      blanket re-encode is what guarantees those edits are never missed.
//   2. For every OTHER session we reuse the cache only when BOTH hold:
//        • the `items` array is the SAME reference as when we cached it, AND
//        • a cheap signature over the session-level fields + item count matches.
//      The only place a non-active session is mutated is CSV import-merge, which
//      REPLACES `target.items` with a new array — changing the reference, which
//      fails check (a) and forces a re-encode. Session-level field edits change
//      the signature and fail check (b). So any change that could alter the
//      serialised output invalidates the cache. There is no dirty flag to forget
//      to set.
//
// Net effect: a save re-encodes the active session (small) instead of the whole
// database. The on-disk string is byte-for-byte identical to the pre-v23 output.
const _encodedSessionCache = new WeakMap();

// Cheap signature over everything serialiseSessions could put on disk for a
// session EXCEPT its items array contents (those are guarded by the array-
// reference identity check + the active-session always-re-encode rule). Pure
// string concatenation of primitives — no object allocation, no JSON.stringify.
//
// ⚠ v83: THE INSTRUMENT FIELDS ARE PART OF THE SIGNATURE. Until V83 they were
// not, and deleteInstrument() writes `instrumentSnapshot` onto every job that
// used the instrument — in place, on jobs that are mostly NOT the active one.
// Those jobs kept their cached encoding, so the frozen copy was never written
// to disk, and after the next reopen they silently fell back to the instrument
// in use today: the exact v66 defect the snapshot exists to prevent. It had been
// that way since v66 (found speccing V83, harness 19a). The snapshot is only
// ever set once and dropped whole (saveSessionEdits), so its PRESENCE is enough
// here; its contents never change underneath a cached encoding.
function _sessionSig(s) {
  return [
    s.id, s.name, s.site, s.engineer, s.prefix, s.date,
    s.startNumber, s.locked ? 1 : 0,
    s.exportedAt || '', s.exportDirty ? 1 : 0,
    // V100: written in place — lockedAt by saveSessionEdits, reportAt when a
    // certificate is made (often for a job that is not the open one).
    s.lockedAt || '', s.reportAt || '',
    // V101: what moved out of the job (and where) — written with the items.
    (s.movedOut && typeof s.movedOut === 'object') ? Object.keys(s.movedOut).length : 0,
    (s.items ? s.items.length : 0),
    s.instrumentId || '', s.instrumentSnapshot ? 1 : 0,
    // V170 (6A): the tester copied at lock is REWRITTEN (each re-lock, the
    // upgrade freeze) — its time is the signature, not its presence.
    (s.tester && typeof s.tester === 'object') ? String(s.tester.at || 1) : '',
    // V182: the signature copied at lock — rewritten, or taken off, by each lock.
    (s.sig && typeof s.sig === 'object') ? String(s.sig.at || 1) : '',
    // V150: a job's business changes in place (Change…, and the cloud's answer
    // read back by sync) — usually on a job that is not the open one.
    s.businessId || '',
    // V200: set in Job settings, or by the office in the cloud.
    s.certNeed || ''
  ].join('\u0001');
}

// v69: drop a session's cached encoding.
//
// ⚠ WHY THIS EXISTS. The reuse test above is `itemsRef === s.items && sig
// unchanged`, and _sessionSig() covers session-level fields plus items.LENGTH —
// deliberately not item CONTENTS, which are guarded by the array-reference
// check instead. That guard assumes the only way item contents change is
// through a path that also replaces the array or touches the active session.
//
// The v69 apostrophe repair breaks that assumption: it rewrites strings INSIDE
// existing item objects, same array reference, same length, same session fields.
// A cached session would therefore be re-serialised from its STALE encoding and
// the repair would silently un-happen on the next reload. Any future code that
// edits item contents in place across many sessions must call this too.
function _invalidateSessionEncoding(sess) {
  if (sess) _encodedSessionCache.delete(sess);
}

// Serialise the sessions array for localStorage in compressed form.
// v23: reuses each session's cached encoding when provably unchanged (see above).
function serialiseSessions(sessions) {
  const activeId = state && state.activeId;
  const encoded = sessions.map(s => {
    // Reuse the cached encoding only for a NON-active session that is provably
    // unchanged. The active session always falls through to a fresh encode.
    if (s.id !== activeId) {
      const cached = _encodedSessionCache.get(s);
      if (cached && cached.itemsRef === s.items && cached.sig === _sessionSig(s)) {
        return cached.encoded;
      }
    }
    // Fresh encode + (re)cache. Refreshing the cache here — including for the
    // active session — means that once you switch away from it, its first save
    // as a non-active session already has an up-to-date entry to reuse.
    const enc = encodeSession(s);
    _encodedSessionCache.set(s, { itemsRef: s.items, sig: _sessionSig(s), encoded: enc });
    return enc;
  });
  const payload = { _c: STORAGE_CODEC_VERSION, s: encoded };
  return JSON.stringify(payload);
}

// Parse a localStorage sessions string. Handles BOTH the new compressed
// wrapper ({_c:1, s:[...]}) and the legacy plain array (v13 and earlier).
// Always returns an array of full-key session objects. On any failure,
// returns an empty array.
// ⚠ V152: TOLERANT ON PURPOSE, AND NOT WHAT PROTECTS THE JOBS. An empty list
// from here must never decide that a phone has no jobs — load() checks the
// stored value with storeReadValue() first and refuses an unreadable one, and
// storeGuardBoot() has already set any such value aside before load() runs.
function parseStoredSessions(raw) {
  if (!raw) return [];
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  return _sessionsFromParsed(parsed);
}

function _sessionsFromParsed(parsed) {
  // Legacy: a plain array of full-key sessions.
  if (Array.isArray(parsed)) {
    return parsed;
  }
  // Compressed wrapper.
  if (parsed && typeof parsed === 'object' && parsed._c && Array.isArray(parsed.s)) {
    return parsed.s.map(decodeSession);
  }
  // Anything else is unrecognised — treat as empty rather than risk a crash.
  return [];
}

// ---- V152: saved data that can't be read (audit finding 1 — Peter 6 Nov, 1C 2B) ----
// ⚠ THE RULE: A VALUE THAT EXISTS BUT CAN'T BE READ IS NEVER "NOTHING STORED".
// Before V152 unreadable jobs parsed to an empty list, PATGo opened as a new
// phone, and the next save wrote over them — not even a tap needed: signed in,
// sync's retest look (_syncRetestLook) saves a few seconds after start.
// storeGuardBoot() runs BEFORE load(): every unreadable value is copied byte
// for byte to UNREADABLE_PREFIX + key, read back and compared, and only then
// removed from its key, so PATGo starts without it and nothing written later
// can land on it. When a copy can't be made (a full phone) or an earlier,
// DIFFERENT copy is in the way, nothing at all is changed and boot stops on its
// own screen (boot.js) — save() and render() neutralised, as for any failed load.
//
// Every key in reset.js RESET_KEY_PLAN is classified here (harness 91a fails a
// new key until it is). JSON keys carry the shape their readers need:
//   'sessions'  the codec wrapper {_c, s:[…]} or the legacy array; every job an object
//   'array' / 'object'  the top level
// JSON null and an empty string read as nothing stored (readers default them,
// nothing is lost). STORE_TEXT keys are read as text — whatever is stored IS the
// value, so they can't be unreadable. A job's items, a client's fields: each
// reader still drops a broken ENTRY as before; this guards the whole value.
const STORE_JSON = [
  ['STORAGE_KEY', STORAGE_KEY, 'sessions', 'your jobs'],
  ['CLIENTS_KEY', CLIENTS_KEY, 'array', 'your clients'],
  ['SITES_KEY', SITES_KEY, 'array', 'your sites'],
  ['TOMBSTONES_KEY', TOMBSTONES_KEY, 'array', 'the deletions waiting to sync'],
  ['PAT_STATS_KEY', PAT_STATS_KEY, 'object', 'your lifetime stats'],
  ['SQP_HISTORY_KEY', SQP_HISTORY_KEY, 'object', 'Smart Quick Pick\u2019s history'],
  ['SYNC_STATE_KEY', SYNC_STATE_KEY, 'object', 'sync\u2019s progress'],
  ['SYNC_PRUNED_KEY', SYNC_PRUNED_KEY, 'array', 'the jobs cleared off this device'],
  ['SYNC_HELD_KEY', SYNC_HELD_KEY, 'array', 'the jobs held for a sync question'],
  ['MAP_PIN_OPEN_KEY', MAP_PIN_OPEN_KEY, 'object', 'the open map pin'],
  ['REMINDER_QUIET_KEY', REMINDER_QUIET_KEY, 'object', 'the reminders closed today'],
  ['REPAIR_UNDO_KEY', REPAIR_UNDO_KEY, 'array', 'the apostrophe correction\u2019s undo'],
  ['ITEMS_KEY', ITEMS_KEY, 'array', 'your old item list'],
  ['FAIL_REASONS_KEY', FAIL_REASONS_KEY, 'array', 'your fail reasons'],
  ['FAIL_REASON_TAGS_KEY', FAIL_REASON_TAGS_KEY, 'object', 'your fail reason tags'],
  ['DESCRIPTIONS_KEY', DESCRIPTIONS_KEY, 'array', 'your item descriptions'],
  ['ITEM_PRESETS_KEY', ITEM_PRESETS_KEY, 'array', 'your Quick Pick presets'],
  ['CSV_COLUMNS_KEY', CSV_COLUMNS_KEY, 'array', 'your CSV columns'],
  ['INSTRUMENTS_KEY', INSTRUMENTS_KEY, 'array', 'your test instruments'],
  ['REPORT_SETTINGS_KEY', REPORT_SETTINGS_KEY, 'object', 'your certificate settings'],
  ['REPORT_TEMPLATES_KEY', REPORT_TEMPLATES_KEY, 'array', 'your report templates'],
  ['REMINDERS_KEY', REMINDERS_KEY, 'object', 'your reminder settings'],
  ['MULTIPICK_KEY', MULTIPICK_KEY, 'object', 'your Multi Pick setup'],
  ['PLAN_KEY', PLAN_KEY, 'object', 'your plan\u2019s details'],
  ['PHONE_KEY', PHONE_KEY, 'object', 'this device\u2019s sync name'],
  ['OWNER_KEY', OWNER_KEY, 'object', 'this device\u2019s owner'],
  ['OWNER_STATS_KEY', OWNER_STATS_KEY, 'object', 'stats kept for another account'],
  ['BUSINESSES_KEY', BUSINESSES_KEY, 'object', 'your businesses'],
  ['JOB_MOVES_KEY', JOB_MOVES_KEY, 'object', 'your job moves'],
  ['CERT_BIZ_KEY', CERT_BIZ_KEY, 'object', 'your business\u2019s certificate'],
  ['DEPARTED_KEY', DEPARTED_KEY, 'object', 'the businesses you\u2019ve left'],
  ['MIN_VERSION_KEY', MIN_VERSION_KEY, 'object', 'the cloud\u2019s minimum version'],
  ['DRIFT_SEEN_KEY', DRIFT_SEEN_KEY, 'object', 'when jobs were last opened'],          // V174
  ['DRIFT_LIST_KEY', DRIFT_LIST_KEY, 'object', 'the jobs moved to the cloud lately'],   // V174
  ['PLACES_KEY', PLACES_KEY, 'object', 'your businesses\u2019 shared clients and sites'],   // V176
  ['KIT_KEY', KIT_KEY, 'object', 'your businesses\u2019 shared setup'],   // V177
  ['WORDS_KEY', WORDS_KEY, 'object', 'your businesses\u2019 shared descriptions'],   // V178
  ['RULES_KEY', RULES_KEY, 'object', 'your businesses\u2019 rules'],   // V179
  ['TESTERS_KEY', TESTERS_KEY, 'object', 'your businesses\u2019 testers'],   // V203
  ['TESTED_KEY', TESTED_KEY, 'object', 'your lifetime stats from the cloud'],   // V208
  ['SIGN_KEY', SIGN_KEY, 'object', 'which businesses you sign for'],   // V182
  ['ASSIGN_KEY', ASSIGN_KEY, 'object', 'the jobs you\u2019ve been given'],   // V185
  ['RETESTS_KEY', RETESTS_KEY, 'object', 'the Retests list and marks waiting to be sent'],   // V191
  ['OFFICE_KEY', OFFICE_KEY, 'object', 'the business picked in the office layout'],   // V192
  ['BIZ_COLOUR_KEY', BIZ_COLOUR_KEY, 'object', 'your businesses\u2019 colours'],   // V197
  ['TABLET_KEY', TABLET_KEY, 'object', 'the testing screen\u2019s layout on a big screen'],   // V196
];
const STORE_TEXT = [
  'ACTIVE_KEY', 'SQP_RESET_KEY', 'LAST_BACKUP_KEY', 'BACKUP_SNOOZE_KEY', 'STORAGE_BANNER_KEY',
  'TIDY_OFFER_KEY', 'SNAPSHOT_FAIL_KEY', 'SESSION_FILTER_KEY', 'LOCK_FILTER_KEY', 'ENGINEER_KEY',
  'SORT_KEY', 'THEME_KEY', 'TEXT_SIZE_KEY', 'HAPTICS_KEY', 'ACTIVE_PRESET_KEY', 'TESTER_KEY',
  'TESTER_MAKE_KEY', 'TESTER_MODEL_KEY', 'CAL_DATE_KEY', 'CAL_CERT_KEY', 'CAL_DUE_KEY',
  'ACTIVE_INSTRUMENT_KEY', 'WELCOME_KEY', 'ONBOARD_KEY', 'SQP_ENABLED_KEY', 'READINGS_KEY',
  'READINGS_CHECK_KEY', 'READINGS_EARTH_LIMIT_KEY', 'SCANNER_KEY', 'SCANNER_PAIRED_KEY',
  'SCAN_SPEED_KEY', 'REPAIR_DONE_KEY', 'SOUNDFX_KEY', 'TIMESTAMPS_KEY', 'UNDO_KEY', 'MAP_PIN_KEY',
  'PRUNE_AGE_KEY', 'SNAPSHOTS_KEY', 'PHOTO_AGE_KEY', 'RETEST_REMINDERS_KEY', 'CLOUD_UNLOCK_KEY',
  'WALL_TEST_KEY', 'LAST_BUSINESS_KEY', 'DRIFT_ON_KEY', 'DRIFT_NOTE_KEY', 'MY_SIGNATURE_KEY',
  'WINDOW_KEY', 'STARTS_KEY', 'MOTION_KEY', 'OPENED_KEY', 'FAULTS_ON_KEY',
];
// Not ours to judge: supabase-js's own sign-in keys (a prefix), this guard's note, and (V227) the last few
// problems: a record of a fault must never be what holds a start up, so faults.js takes what it can read.
const STORE_OTHER = ['CLOUD_AUTH_STORAGE_KEY', 'UNREADABLE_KEY', 'FAULTS_KEY'];

function _storePlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

// { ok, parsed }. parsed is the JSON value (null when nothing is stored).
function storeReadValue(shape, raw) {
  if (raw === null || raw === undefined || raw === '') return { ok: true, parsed: null };
  let v;
  try { v = JSON.parse(raw); } catch (e) { return { ok: false, parsed: null }; }
  if (v === null) return { ok: true, parsed: null };
  if (shape === 'array') return { ok: Array.isArray(v), parsed: v };
  if (shape === 'object') return { ok: _storePlainObject(v), parsed: v };
  if (shape === 'sessions') {
    const list = Array.isArray(v) ? v
      : (_storePlainObject(v) && Number.isInteger(v._c) && v._c >= 1 && v._c <= STORAGE_CODEC_VERSION && Array.isArray(v.s)) ? v.s
      : null;
    return { ok: !!list && list.every(_storePlainObject), parsed: v };
  }
  return { ok: false, parsed: null };
}

// The jobs, as the guard just read them — so load() doesn't parse them twice.
let _storeSessionsSeen = null;

// [{ key, label, raw }] — every stored value that exists but can't be read.
function storeUnreadableKeys() {
  const bad = [];
  _storeSessionsSeen = null;
  for (const [, key, shape, label] of STORE_JSON) {
    const raw = localStorage.getItem(key);   // a throw here is a failed boot (boot.js)
    const res = storeReadValue(shape, raw);
    if (key === STORAGE_KEY) _storeSessionsSeen = { raw, res };
    if (!res.ok) bad.push({ key, label, raw });
  }
  return bad;
}

function storeLabelFor(key) {
  const row = STORE_JSON.find(r => r[1] === key);
  return row ? row[3] : 'some saved settings';
}

// Runs at boot, after the integrity check and a pending reset, BEFORE load().
// Returns the keys set aside ([] almost always). Throws an Error carrying
// .storeUnreadable (the [{key,label,raw}] list) and .storeWhy when it must stop.
function storeGuardBoot() {
  const bad = storeUnreadableKeys();
  if (!bad.length) return [];
  const made = [];
  const stop = (why) => {
    // Only copies made in THIS run, and only before any original was removed:
    // with the originals untouched, a half-made set of copies is just clutter.
    for (const k of made) { try { localStorage.removeItem(k); } catch (e) { /* stays: harmless */ } }
    const e = new Error('saved data could not be read: ' + bad.map(b => b.key).join(', ') + ' (' + why + ')');
    e.storeUnreadable = bad;
    e.storeWhy = why;
    throw e;
  };
  // 1. A copy of each — written, read back, compared byte for byte.
  for (const b of bad) {
    const ck = UNREADABLE_PREFIX + b.key;
    const prev = localStorage.getItem(ck);
    if (prev !== null) {
      if (prev === b.raw) continue;   // already kept (a start that stopped before the removal) — safe
      stop('an earlier copy is in the way');
    }
    try { localStorage.setItem(ck, b.raw); } catch (e) { stop('no room for a copy'); }
    made.push(ck);
    if (localStorage.getItem(ck) !== b.raw) stop('the copy did not match');
  }
  // 2. The note. Best effort — the copies are what the Backup page looks for.
  const note = storeUnreadableNote();
  const keys = note.keys.slice();
  for (const b of bad) if (keys.indexOf(b.key) === -1) keys.push(b.key);
  try { localStorage.setItem(UNREADABLE_KEY, JSON.stringify({ at: new Date().toISOString(), keys, seen: false })); } catch (e) { /* the copies still show */ }
  // 3. Only now, off their own keys. From here a stop must NOT remove copies:
  //    an original already removed has only its copy left.
  made.length = 0;
  for (const b of bad) {
    try { localStorage.removeItem(b.key); } catch (e) { /* checked next */ }
    if (localStorage.getItem(b.key) !== null) stop('the original would not move');
  }
  _storeSessionsSeen = null;
  console.warn('PATGo: saved data that could not be read was kept safe and set aside:', bad.map(b => b.key).join(', '));
  return bad.map(b => b.key);
}

// The note: { at, keys, seen }. Garbage reads as nothing noted.
function storeUnreadableNote() {
  let r = null;
  try { r = JSON.parse(localStorage.getItem(UNREADABLE_KEY) || 'null'); } catch (e) { r = null; }
  const out = { at: '', keys: [], seen: false };
  if (!_storePlainObject(r)) return out;
  if (typeof r.at === 'string') out.at = r.at;
  if (Array.isArray(r.keys)) out.keys = r.keys.filter(k => typeof k === 'string' && k);
  out.seen = r.seen === true;
  return out;
}

// What is kept now: [{ key, label, raw }], found by the copies themselves.
function storeUnreadableKept() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(UNREADABLE_PREFIX) === 0) {
        const key = k.slice(UNREADABLE_PREFIX.length);
        out.push({ key, label: storeLabelFor(key), raw: localStorage.getItem(k) || '' });
      }
    }
  } catch (e) { /* nothing listed */ }
  const order = STORE_JSON.map(r => r[1]);
  const at = (k) => { const i = order.indexOf(k); return i === -1 ? order.length : i; };
  return out.sort((a, b) => at(a.key) - at(b.key));
}

// "your jobs, your clients and your sites"
function storeUnreadableWords(list) {
  const labels = [];
  for (const x of (list || [])) if (x && x.label && labels.indexOf(x.label) === -1) labels.push(x.label);
  if (labels.length <= 1) return labels[0] || 'some saved data';
  return labels.slice(0, -1).join(', ') + ' and ' + labels[labels.length - 1];
}

// Does the list hold the engineer's work (jobs, clients, sites)?
function storeUnreadableHasWork(list) {
  return (list || []).some(x => x && (x.key === STORAGE_KEY || x.key === CLIENTS_KEY || x.key === SITES_KEY));
}

function storeUnreadableBannerDue() {
  return storeUnreadableKept().length > 0 && !storeUnreadableNote().seen;
}

function storeUnreadableSeen() {
  const n = storeUnreadableNote();
  try { localStorage.setItem(UNREADABLE_KEY, JSON.stringify({ at: n.at, keys: n.keys, seen: true })); } catch (e) { /* shows again next start */ }
}

// Removes the kept copies and the note. Returns how many copies went.
function storeUnreadableDelete() {
  const kept = storeUnreadableKept();
  for (const x of kept) { try { localStorage.removeItem(UNREADABLE_PREFIX + x.key); } catch (e) {} }
  try { localStorage.removeItem(UNREADABLE_KEY); } catch (e) {}
  return kept.length;
}

// The file "Save a copy" gives: every value exactly as stored, as text.
function storeUnreadableFileText(list) {
  const values = {};
  for (const x of (list || [])) if (x && x.key) values[x.key] = String(x.raw == null ? '' : x.raw);
  return JSON.stringify({
    app: 'PATGo',
    version: (typeof APP_VERSION === 'string') ? APP_VERSION : '',
    savedAt: new Date().toISOString(),
    note: 'Saved data PATGo could not read. Each value is exactly as it was stored on the device.',
    values,
  }, null, 2);
}

function storeUnreadableFileName() {
  return 'PATGo unreadable data ' + fileDateUK(todayISO()) + '.json';   // UK date, no underscores (V87)
}

// Download (a tap — the boot screen's button and the Backup page's both are).
function storeUnreadableDownload(list) {
  const blob = new Blob([storeUnreadableFileText(list)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = storeUnreadableFileName();
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 1000);
  return true;
}

// ---------- State ---------- (moved to state.js)


// ---------- Persistence ----------

// v50: returns true if localStorage holds ANY historical "what's new" welcome
// key (pattern 'pat:v<number>welcome'). Used by the first-run-wizard gate to
// recognise a returning user without keeping a state flag per version. Cheap —
// localStorage on this app holds well under a hundred keys. Defensive: any
// access error (private-mode quirks etc.) returns false so a blank install is
// never wrongly treated as onboarded.
function hasAnyLegacyWelcomeKey() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && /^pat:v\d+welcome$/.test(k)) return true;
    }
  } catch {
    // ignore — treat as "no welcome key seen"
  }
  return false;
}

function load() {
  // v14: sessions are now stored compressed (key-shortened). parseStoredSessions
  // transparently handles both the new compressed wrapper and the legacy v13
  // plain-array format, so old installs migrate seamlessly on the next save().
  // ⚠ V152: an unreadable jobs value is REFUSED, never read as "no jobs" —
  // the throw is boot's failed-load path (save() and render() neutralised).
  // storeGuardBoot() has normally set such a value aside already; this is the
  // backstop if load() is ever reached without it.
  const rawSessions = localStorage.getItem(STORAGE_KEY);
  const seen = (_storeSessionsSeen && _storeSessionsSeen.raw === rawSessions) ? _storeSessionsSeen.res : storeReadValue('sessions', rawSessions);
  _storeSessionsSeen = null;
  if (!seen.ok) {
    const e = new Error('saved jobs could not be read');
    e.storeUnreadable = [{ key: STORAGE_KEY, label: storeLabelFor(STORAGE_KEY), raw: rawSessions }];
    e.storeWhy = 'not set aside';
    throw e;
  }
  state.sessions = seen.parsed ? _sessionsFromParsed(seen.parsed) : [];
  state.activeId = localStorage.getItem(ACTIVE_KEY) || null;

  // v78: the deletion ledger, purged on the way IN rather than on the way out.
  // Purging at load means the retention window is measured from the moment the
  // app is opened, not from whenever a save happened to fire, and it guarantees
  // a bad stored value can never reach the rest of the app.
  state.tombstones = purgeTombstones(parseTombstones(localStorage.getItem(TOMBSTONES_KEY)));

  // v9: presets first — migration logic for users coming from v8 or earlier.
  // Three cases on first v9 load:
  //  (1) Already migrated: ITEM_PRESETS_KEY exists → just load it.
  //  (2) v8 user with custom items: ITEMS_KEY exists, no presets → trigger
  //      first-run prompt to name their list as a preset.
  //  (3) Fresh install: neither key exists → create a "Default" preset with
  //      the new built-in defaults.
  let storedPresets = null;
  try {
    storedPresets = JSON.parse(localStorage.getItem(ITEM_PRESETS_KEY) || 'null');
  } catch {}

  if (Array.isArray(storedPresets) && storedPresets.length) {
    // Case 1: already migrated.
    state.itemPresets = storedPresets;
    state.activePresetId = localStorage.getItem(ACTIVE_PRESET_KEY) || storedPresets[0].id;
    if (!state.itemPresets.find(p => p.id === state.activePresetId)) {
      // Active id no longer valid (shouldn't happen but be safe) — pick first.
      state.activePresetId = storedPresets[0].id;
    }
  } else {
    // Cases 2 and 3 — need to inspect legacy itemTypes.
    let legacyItems = null;
    try {
      legacyItems = JSON.parse(localStorage.getItem(ITEMS_KEY) || 'null');
    } catch {}
    const hasLegacyCustom = Array.isArray(legacyItems) && legacyItems.length > 0;

    if (hasLegacyCustom) {
      // Case 2: prompt user. We pre-create a preset NOW so the app remains
      // usable while the prompt sits — fall back name 'My items' if they cancel.
      // The prompt overwrites the name on confirm.
      const interim = {
        id: 'preset_' + newId(),
        name: 'My items',
        items: legacyItems.slice(0, 9)
      };
      state.itemPresets = [interim];
      state.activePresetId = interim.id;
      state.migrationPrompt = {
        show: true,
        name: '',
        items: legacyItems.slice(0, 9)
      };
    } else {
      // Case 3: fresh install.
      const defaultPreset = {
        id: 'preset_' + newId(),
        name: 'Default',
        items: DEFAULT_ITEM_TYPES.slice()
      };
      state.itemPresets = [defaultPreset];
      state.activePresetId = defaultPreset.id;
    }
  }
  syncItemTypesFromActivePreset();

  try {
    state.failReasons = JSON.parse(localStorage.getItem(FAIL_REASONS_KEY) || 'null') || DEFAULT_FAIL_REASONS.slice();
  } catch { state.failReasons = DEFAULT_FAIL_REASONS.slice(); }

  state.engineer = localStorage.getItem(ENGINEER_KEY) || '';
  state.mySignature = safePicture(localStorage.getItem(MY_SIGNATURE_KEY));   // V182
  state.sort = localStorage.getItem(SORT_KEY) || 'date_desc';

  // v15: load the two Sessions-list filters, validating against known values so
  // a stale/garbage key can never wedge the list into an impossible state.
  const sf = localStorage.getItem(SESSION_FILTER_KEY);
  state.sessionFilter = ['all', 'unexported', 'exported', 'modified'].includes(sf) ? sf : 'all';
  const lf = localStorage.getItem(LOCK_FILTER_KEY);
  state.lockFilter = ['all', 'unlocked', 'locked'].includes(lf) ? lf : 'all';

  // v7: theme + haptics
  const storedTheme = localStorage.getItem(THEME_KEY);
  state.theme = (storedTheme === 'light' || storedTheme === 'dark') ? storedTheme : 'system';
  // V121: text size — garbage or nothing stored reads as Standard.
  state.textSize = normaliseTextSize(localStorage.getItem(TEXT_SIZE_KEY));
  let storedTablet = null;   // V196: nothing stored, or garbage → on, the first layout
  try { storedTablet = JSON.parse(localStorage.getItem(TABLET_KEY)); } catch (e) { storedTablet = null; }
  state.tablet = normaliseTablet(storedTablet);
  const storedHaptics = localStorage.getItem(HAPTICS_KEY);
  state.hapticsEnabled = storedHaptics !== '0';   // default true; only '0' disables
  state.motionEnabled = localStorage.getItem(MOTION_KEY) !== '0';   // V220: the same
  state.faultsOn = localStorage.getItem(FAULTS_ON_KEY) !== '0';   // V227: the same

  // Migration: ensure all sessions have new fields
  state.sessions.forEach(s => {
    if (s.engineer === undefined) s.engineer = '';
    if (s.prefix === undefined) s.prefix = '';
    if (s.locked === undefined) s.locked = false;   // v8
  });

  // Descriptions list — initialise from existing item history on first v4+ launch.
  // v9: fresh installs (no stored DESCRIPTIONS_KEY and no item history) now seed
  // with DEFAULT_DESCRIPTIONS so the autocomplete is useful out of the box.
  let storedDesc = null;
  try {
    storedDesc = JSON.parse(localStorage.getItem(DESCRIPTIONS_KEY) || 'null');
  } catch {}
  if (Array.isArray(storedDesc)) {
    state.descriptions = storedDesc;
  } else {
    const fromHistory = computeHistoryFromItems();
    state.descriptions = fromHistory.length ? fromHistory : DEFAULT_DESCRIPTIONS.slice();
    localStorage.setItem(DESCRIPTIONS_KEY, JSON.stringify(state.descriptions));
  }

  if (state.activeId && state.sessions.find(s => s.id === state.activeId)) {
    const sess = activeSession();
    // v13: if the active session is locked, don't auto-resume — drop the user
    // back at the Sessions list. The session itself is still there in the list
    // for them to tap into if they want; we just don't open it for them. The
    // "resume where I left off" behaviour applies only to unlocked sessions
    // (i.e. work-in-progress), which is what the user actually wants on
    // re-open. Clearing activeId here means the next save() persists the
    // cleared state — no stale "active" pointer to a locked session.
    if (sess && sess.locked) {
      state.activeId = null;
      state.view = 'sessions';
      state.newForm.show = state.sessions.length === 0;
    } else {
      state.view = 'entry';
      state.cursor = sess.items.length;
    }
  } else {
    state.activeId = null;
    state.view = 'sessions';
    state.newForm.show = state.sessions.length === 0;
  }

  // Default engineer for any new-session form shown
  if (!state.newForm.engineer && state.engineer) {
    state.newForm.engineer = state.engineer;
  }

  // v11: load new keys.
  loadV11Settings();
}

// v11: dedicated loader for the v11 storage keys. Kept out of load() proper so
// the existing migration logic stays compact. Called once from load() and once
// from restoreBackupFromFile() after the backup has been applied.
function loadV11Settings() {
  // CSV column config — JSON array. ensureAllCsvColumns() backfills any new
  // default columns that didn't exist when the user's config was saved,
  // appending them to the end. This makes future column additions safe.
  try {
    const stored = JSON.parse(localStorage.getItem(CSV_COLUMNS_KEY) || 'null');
    if (Array.isArray(stored) && stored.length) {
      state.csvColumns = stored
        .map(c => ({
          id: String(c && c.id || ''),
          header: String(c && c.header || ''),
          visible: !!(c && c.visible)
        }))
        .filter(c => c.id && DEFAULT_CSV_COLUMNS.some(d => d.id === c.id));
    } else {
      state.csvColumns = DEFAULT_CSV_COLUMNS.map(c => ({ ...c }));
    }
  } catch {
    state.csvColumns = DEFAULT_CSV_COLUMNS.map(c => ({ ...c }));
  }
  ensureAllCsvColumns();

  // Backup timing
  state.lastBackupAt = localStorage.getItem(LAST_BACKUP_KEY) || null;
  state.backupSnoozedUntil = localStorage.getItem(BACKUP_SNOOZE_KEY) || null;

  // Tester + calibration.
  // v13: tester field split into make + model. Load the two new keys; if
  // neither has a stored value but the legacy pat:tester key does, migrate
  // the legacy value into testerModel (since users tended to put the
  // specific model name there — "PAT420", "Apollo 600" — sometimes with
  // make prefixed) and clear the old key so we don't migrate twice.
  // Cautious migration: don't try to auto-split on whitespace, that
  // mangles values like "Seaward Apollo 600". The V13 welcome modal flags
  // the change so the user knows to split it themselves on next edit.
  state.testerMake = localStorage.getItem(TESTER_MAKE_KEY) || '';
  state.testerModel = localStorage.getItem(TESTER_MODEL_KEY) || '';
  if (!state.testerMake && !state.testerModel) {
    const legacyTester = localStorage.getItem(TESTER_KEY);
    if (legacyTester) {
      state.testerModel = legacyTester;
      localStorage.removeItem(TESTER_KEY);
    }
  }
  state.calDate = localStorage.getItem(CAL_DATE_KEY) || '';
  state.calCertNo = localStorage.getItem(CAL_CERT_KEY) || '';
  state.calDue = localStorage.getItem(CAL_DUE_KEY) || '';

  // v66: the instruments list. MUST run AFTER the five flat fields above, because
  // a pre-v66 install has no INSTRUMENTS_KEY and migrates those exact values into
  // its first instrument (decision 10A). loadInstruments() then syncs the mirror
  // back, so the flat fields stay correct for every legacy consumer.
  if (typeof loadInstruments === 'function') loadInstruments();

  // Welcome modal flag. Only the CURRENT welcome (V49) gates the modal, so only
  // its key is read. v50: the 27 historical per-version flag reads (v13…v48) were
  // removed — they were write-once "seen" markers that nothing consumed once their
  // release had passed. Old keys remain harmlessly in users' localStorage; the
  // returning-user heuristic below detects them by prefix, so upgraders are still
  // recognised without keeping a flag per version.
  //
  // v63: reads the DERIVED key (config.js) behind a typeof guard. This single
  // line is where the V61 white screen actually happened: it referenced a
  // version-named constant, and when config.js was a release behind, that
  // identifier did not exist. An undeclared identifier throws a ReferenceError,
  // it threw here inside load(), and nothing above caught it.
  //
  // Two things now make that impossible. The name `WELCOME_KEY` is fixed forever,
  // so config.js and storage.js cannot go out of step on it. And `typeof` on an
  // undeclared identifier is safe and never throws, so even config.js failing to
  // load at all degrades to a missed modal instead of a dead app.
  //
  // The fallback is deliberately TRUE (suppress the modal), not false. If the key
  // is missing we also cannot PERSIST a dismissal — dismissWelcome would have
  // nothing valid to write — so showing it would produce a modal that returns on
  // every single launch. An undismissable modal is a trap; a missed "what's new"
  // is a non-event. Fail towards the harmless one.
  try {
    state.welcomeSeen = (typeof WELCOME_KEY === 'string')
      ? localStorage.getItem(WELCOME_KEY) === '1'
      : true;
  } catch (e) {
    state.welcomeSeen = true;
  }

  // v59: archived half of the lifetime stats counter (tallies of pruned/deleted
  // sessions). Absent on every pre-v59 install, which correctly yields an empty
  // bucket — an upgrader's counter starts from whatever sessions they still have
  // and becomes a true running total from here on.
  state.archivedStats = loadArchivedStats();

  // v56: Retest reminders master switch. OFF unless the user has explicitly
  // turned it on (key holds '1'). Absent / anything else = off, so a fresh
  // install and every existing upgrading user start with the feature invisible.
  state.retestRemindersEnabled = localStorage.getItem(RETEST_REMINDERS_KEY) === '1';

  // V130 (2A): the clean-ups of two retired keys (the V43 mock sign-in, V79;
  // the V115 Classic emoji switch, V116) are gone — every phone in use has run
  // them. Real sign-in state is derived in cloudBoot() (cloud.js) from
  // supabase-js's own storage, never from here.

  // v33: first-run wizard gate. onboardedV33Seen is set true once the wizard is
  // completed OR skipped. We treat the install as "already onboarded" (so the
  // wizard never shows) if EITHER the flag is set, OR this is clearly a returning
  // user — they already have sessions, an engineer name, or have dismissed any
  // earlier welcome modal. That last clause means existing users upgrading are
  // never shown the wizard; they get the current welcome modal instead. The
  // wizard is reserved for a genuinely blank install. (render-core reads
  // state.onboardedV33Seen to decide.)
  // v50: the "dismissed an earlier modal" test used to read seven retained
  // per-version flags (v18…v32). Those flags are gone; we now detect the same
  // thing — and more thoroughly — by scanning localStorage for ANY historical
  // 'pat:v<n>welcome' key. This is a strict superset of the old clause (it also
  // catches v33…v48 dismissers), so no upgrader is ever mistaken for a new user,
  // while a genuinely blank install still has none and correctly sees the wizard.
  const explicitlyOnboarded = localStorage.getItem(ONBOARD_KEY) === '1';
  const seenAnyWelcome = hasAnyLegacyWelcomeKey();
  const looksLikeReturningUser =
    state.sessions.length > 0 ||
    !!state.engineer ||
    seenAnyWelcome;
  state.onboardedV33Seen = explicitlyOnboarded || looksLikeReturningUser;

  // v17: Sound feedback + Item timestamps. Both default OFF; only an explicit
  // '1' enables them. Anything else (absent key, '0', garbage) reads as off.
  state.soundEnabled = localStorage.getItem(SOUNDFX_KEY) === '1';
  // V94: Undo button — same rule, default OFF (16B).
  state.undoEnabled = localStorage.getItem(UNDO_KEY) === '1';
  // V99: map pins — same rule, default OFF.
  state.mapPinEnabled = localStorage.getItem(MAP_PIN_KEY) === '1';
  // V100: reminder timings (per phone). Garbage of any kind → the defaults.
  { let rem = null; try { rem = JSON.parse(localStorage.getItem(REMINDERS_KEY)); } catch (e) { rem = null; }
    state.reminders = normaliseReminders(rem); }
  state.timestampsEnabled = localStorage.getItem(TIMESTAMPS_KEY) === '1';

  // v18: Smart Quick Pick. Flag defaults OFF; history is validated defensively
  // so a corrupt key can never wedge the entry screen (falls back to {}).
  state.sqpEnabled = localStorage.getItem(SQP_ENABLED_KEY) === '1';
  state.sqpHistory = loadSqpHistory();

  // v53: Test Readings. Flag defaults OFF (only '1' enables). The fail-reason
  // tag map is loaded and validated defensively: any stored tag that isn't one
  // of READING_FAIL_TAGS is dropped, then the built-in defaults backfill any
  // shipped reason the user hasn't overridden. A reason with no entry at all
  // (e.g. a custom one) is treated as 'visual' at read time by readingTagForReason().
  state.readingsEnabled = localStorage.getItem(READINGS_KEY) === '1';
  // V104 (S10): the check DEFAULTS ON — only an explicit '0' is off.
  state.readingsCheckEnabled = localStorage.getItem(READINGS_CHECK_KEY) !== '0';
  state.readingsEarthLimit = normaliseEarthLimit(localStorage.getItem(READINGS_EARTH_LIMIT_KEY));
  // V105 (S14, 7A): daily snapshots DEFAULT ON — only an explicit '0' is off.
  state.snapshotsEnabled = localStorage.getItem(SNAPSHOTS_KEY) !== '0';
  state.failReasonTags = loadFailReasonTags();

  // v65: HID barcode scanner. ⚠ Note the comparison — this flag DEFAULTS ON, so
  // only an explicit '0' turns it off. Absent (every install before v65) and
  // any garbage value both read as on. See SCANNER_KEY in config.js for the
  // reasoning; the short version is that with no scanner paired the feature is
  // completely inert, so there is nothing to opt in to.
  state.scannerEnabled = localStorage.getItem(SCANNER_KEY) !== '0';

  // v67: paired mode. ⚠ ORDINARY POLARITY — `=== '1'`, opt-in, default OFF. It
  // sits one line below a `!== '0'` read on purpose, and that is exactly the
  // neighbour-copying hazard MAP rule 9 describes, so the difference is spelled
  // out rather than left to be noticed: scannerEnabled is "accept scans if any
  // arrive" (harmless with no scanner), scannerPaired is "put the cursor in the
  // asset box for me" (actively wrong with no scanner). The harness asserts
  // SCANNER_KEY remains the only `!== '0'` read in this file.
  state.scannerPaired = localStorage.getItem(SCANNER_PAIRED_KEY) === '1';

  // v67: burst speed preset. Anything unrecognised — absent, renamed, corrupted
  // — collapses to the default rather than being trusted, because an unknown
  // value here would resolve to an undefined threshold and every burst would
  // silently fail the test.
  {
    const sp = localStorage.getItem(SCAN_SPEED_KEY);
    state.scanSpeed = Object.prototype.hasOwnProperty.call(SCAN_GAP_PRESETS, sp)
      ? sp : SCAN_SPEED_DEFAULT;
  }

  // v19: Clients & Sites. Validate defensively (any garbage collapses to []),
  // then seed from existing sessions if BOTH lists are empty — i.e. the first
  // V19 load on an install that has sessions but no client/site data yet.
  // V219: only when no list was ever saved here. An empty one that WAS saved is
  // somebody's own doing (their last client deleted) and stays empty.
  state.clients = loadClients();
  state.sites = loadSites();
  if (state.clients.length === 0 && state.sites.length === 0 && localStorage.getItem(CLIENTS_KEY) === null && localStorage.getItem(SITES_KEY) === null) {
    seedClientsSitesFromSessions();   // writes via save() only if it adds anything
  }

  // v16: Multi Pick config. Validated defensively so a corrupt/garbage key can
  // never wedge the entry screen — falls back to { enabled:false, slots:[] }.
  state.multiPick = loadMultiPickConfig();

  // v14: prune-age setting (months). Clamp to a sane 1–120 range; fall back
  // to the default on anything non-numeric.
  const storedPruneAge = parseInt(localStorage.getItem(PRUNE_AGE_KEY) || '', 10);
  state.pruneAgeMonths = (Number.isFinite(storedPruneAge) && storedPruneAge >= 1 && storedPruneAge <= 120)
    ? storedPruneAge
    : PRUNE_AGE_DEFAULT;
  // V91 (9A): photo age for the tidy-up offer — same rules as the prune age.
  const storedPhotoAge = parseInt(localStorage.getItem(PHOTO_AGE_KEY) || '', 10);
  state.photoAgeMonths = (Number.isFinite(storedPhotoAge) && storedPhotoAge >= 1 && storedPhotoAge <= 120)
    ? storedPhotoAge
    : PHOTO_AGE_DEFAULT;

  // v30: PDF Reports settings. Loaded defensively — any corrupt/garbage key
  // collapses to defaults so a bad value can never wedge boot. We merge stored
  // values over a fresh defaults object so a backup/store written by an older or
  // partial writer still gains any field added later (same forward-compat idea
  // as ensureAllCsvColumns). enabled stays whatever was stored (default false).
  state.reportSettings = loadReportSettings();
  state.reportTemplates = loadReportTemplates();   // v36
}

// v59: read the archived stats bucket. Never throws — a corrupt or absent key
// yields a clean empty bucket, so the stats line degrades to "live sessions
// only" rather than breaking the Settings screen.
function loadArchivedStats() {
  let stored = null;
  try {
    stored = JSON.parse(localStorage.getItem(PAT_STATS_KEY) || 'null');
  } catch (e) {
    stored = null;
  }
  return normaliseArchivedStats(stored);
}

// v59: coerce any candidate object (from localStorage OR a restored backup) into
// a clean archived-stats bucket. Shared by load AND backup-restore so both paths
// enforce identical shape — the same contract normaliseReportSettings honours.
//
// Defensive on every field, because this number is cosmetic and must NEVER be
// able to break a screen or poison a save:
//   • non-object / null / array          → empty bucket
//   • non-finite, negative or fractional  → 0
//   • fails > items                       → clamped to items (an impossible
//     state; clamping keeps the displayed percentage inside 0–100)
//   • types: only string keys with a valid positive count survive; the map is
//     capped to STATS_TYPE_MAP_MAX entries, keeping the highest counts.
function normaliseArchivedStats(stored) {
  const out = makeEmptyArchivedStats();
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return out;

  const cleanInt = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.floor(n);
  };

  out.items = cleanInt(stored.items);
  out.fails = cleanInt(stored.fails);
  if (out.fails > out.items) out.fails = out.items;

  const types = stored.types;
  if (types && typeof types === 'object' && !Array.isArray(types)) {
    const pairs = Object.keys(types)
      .filter(k => typeof k === 'string' && k.trim() !== '')
      .map(k => [k, cleanInt(types[k])])
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, STATS_TYPE_MAP_MAX);
    pairs.forEach(([k, n]) => { out.types[k] = n; });
  }
  return out;
}

// v30: validate + merge stored report settings over defaults. Returns an
// independent object. Never throws.
function loadReportSettings() {
  let stored = null;
  try {
    stored = JSON.parse(localStorage.getItem(REPORT_SETTINGS_KEY) || 'null');
  } catch (e) {
    stored = null;
  }
  return normaliseReportSettings(stored);
}

// v30: coerce any candidate object (from localStorage OR a restored backup) into
// a complete, type-safe report-settings object merged over the defaults. A
// null/garbage input returns clean defaults. Shared by load + restore so both
// paths enforce identical shape and forward-compat (new fields backfill).
function normaliseReportSettings(stored) {
  const defaults = makeDefaultReportSettings();
  if (!stored || typeof stored !== 'object') return defaults;
  const out = { ...defaults, ...stored };
  out.enabled         = stored.enabled === true;
  out.showEngineer    = stored.showEngineer !== false;
  out.showInstrument  = stored.showInstrument !== false;
  out.showCalibration = stored.showCalibration !== false;
  out.showFails       = stored.showFails !== false;
  // v54: readings on the PDF. Default true — old data/backups without the field
  // backfill to "on". Gated at render time by readingsEnabled + actual data, so
  // a true value is harmless for anyone not using the readings feature.
  out.showReadings    = stored.showReadings !== false;
  // v48: app credit in PDF footer. Default true — old data/backups without the
  // field backfill to the pre-v48 behaviour (credit shown).
  out.showAppCredit   = stored.showAppCredit !== false;
  // v49: PATGo footer logo. Default true (Q1) — old data/backups without the
  // field backfill to "shown". Subordinate to showAppCredit at render time
  // (report.js), but stored independently so the user's preference is preserved
  // even while the credit line is temporarily off.
  out.showFooterLogo  = stored.showFooterLogo !== false;
  // v61: testing time on the PDF. Note the `=== true` — this is the ONLY "show"
  // flag here that defaults OFF (decision Q11=B), so it must NOT use the
  // `!== false` pattern its neighbours use. A settings blob saved before v61 has
  // no such key, and `undefined === true` is false, so every existing user's
  // certificate is byte-identical until they deliberately switch it on.
  out.showDuration    = stored.showDuration === true;
  // v64: photo appendix on the PDF. The SECOND flag here to default OFF, and for
  // the same reason as showDuration above — `=== true`, NOT `!== false`. A
  // settings blob, backup or setup bundle written before v64 has no such key, so
  // every existing certificate stays byte-identical until it is switched on.
  out.showPhotos      = stored.showPhotos === true;
  // V95 (S7): remedial section OFF unless switched on; its action line ON
  // unless switched off; wording falls back to the default when blank.
  out.showRemedial    = stored.showRemedial === true;
  out.remedialActionOn = stored.remedialActionOn !== false;
  out.remedialActionText = (typeof stored.remedialActionText === 'string' && stored.remedialActionText.trim())
    ? stored.remedialActionText : defaults.remedialActionText;
  out.declaration     = stored.declaration !== false;
  out.retestEnabled   = stored.retestEnabled === true;
  const rm = parseInt(stored.retestMonths, 10);
  out.retestMonths    = (Number.isFinite(rm) && rm >= 1 && rm <= 120) ? rm : null;
  out.companyName     = typeof stored.companyName === 'string' ? stored.companyName : '';
  out.companyAddress  = typeof stored.companyAddress === 'string' ? stored.companyAddress : '';
  // V154 (1A): only a picture PATGo could have made (utils.js safePicture) —
  // anything else would go into an <img src> as written. '' = no logo.
  out.logo            = safePicture(stored.logo);
  // v34: signature is a base64 data URL string like logo (empty if none). The
  // position is constrained to 'left'|'right', anything else falls back to left.
  out.signature       = safePicture(stored.signature);   // V154 (1A), as the logo
  out.signaturePosition = (stored.signaturePosition === 'right') ? 'right' : 'left';
  // V182 (1A): the business's engineers sign their own jobs. There ONLY when on, so
  // everyone else's settings stay exactly as they were (sync rule 36).
  if (stored.signBy !== 'engineer') delete out.signBy;
  // V204: the look. There only once chosen (rule 36); absent is Classic.
  if (REPORT_LOOKS.indexOf(stored.style) === -1) delete out.style;
  // v35: report colours — normalise to a safe '#rrggbb' or fall back to the
  // default look. Old data/backups/setups without these fields backfill cleanly.
  out.headerColor     = safeHexColor(stored.headerColor, REPORT_DEFAULT_HEADER_COLOR);
  out.accentColor     = safeHexColor(stored.accentColor, REPORT_DEFAULT_ACCENT_COLOR);
  // v36: certificate numbers. certEnabled defaults OFF; prefix is free text; the
  // counter + padding are sane positive integers (garbage → defaults).
  out.certEnabled     = stored.certEnabled === true;
  out.certPrefix      = typeof stored.certPrefix === 'string' ? stored.certPrefix : '';
  const cnn = parseInt(stored.certNextNumber, 10);
  out.certNextNumber  = (Number.isFinite(cnn) && cnn >= 1) ? cnn : 1;
  // v84: when the counter was last typed in by hand ('' = never). A deliberate
  // set beats "highest wins" when the counter syncs (Q2A) — so resetting to 1
  // for a new prefix is not undone by your other phone's higher number.
  out.certSetAt       = (typeof stored.certSetAt === 'string' && !isNaN(Date.parse(stored.certSetAt)))
    ? stored.certSetAt : '';
  const cpd = parseInt(stored.certPadding, 10);
  out.certPadding     = (Number.isFinite(cpd) && cpd >= 0 && cpd <= 10) ? cpd : 4;
  out.reportTitle     = (typeof stored.reportTitle === 'string' && stored.reportTitle.trim())
    ? stored.reportTitle : defaults.reportTitle;
  out.declarationText = typeof stored.declarationText === 'string'
    ? stored.declarationText : defaults.declarationText;
  // v31: filename pattern. A non-empty string is kept as-is (tokens are resolved
  // and the result sanitised at build time, so any text is safe here); empty,
  // missing, or non-string falls back to the default pattern.
  out.reportFilenamePattern = (typeof stored.reportFilenamePattern === 'string'
    && stored.reportFilenamePattern.trim())
    ? stored.reportFilenamePattern : defaults.reportFilenamePattern;
  if (out.retestEnabled && out.retestMonths === null) out.retestEnabled = false;
  return out;
}

// V182 (1A): who signs is the business's switch, not part of a look — a template or a
// setup file never turns it on or off. `to` takes it from `was`.
function keepSignBy(to, was) {
  if (was && was.signBy === 'engineer') to.signBy = 'engineer'; else delete to.signBy;
  return to;
}

// v30: persist report settings as one JSON blob.
// V204: a template saved before the looks has none, and leaves the look alone.
function keepLook(to, was) {
  if (!to.style && was && was.style) to.style = was.style;
  return to;
}

function _writeReportSettings() {
  if (!windowMine()) return;   // V206
  localStorage.setItem(REPORT_SETTINGS_KEY, JSON.stringify(ownReportSettings() || makeDefaultReportSettings()));
}

// V206: this device's own. While another business's certificate settings are open to be changed
// (state.certFor, business.js businessCertOpen) state.reportSettings is that business's. Whatever
// stores, sends, backs up or compares this device's asks here.
function ownReportSettings() { return state.certFor ? state.certFor.own : state.reportSettings; }
// What the page on screen was last saved as.
function savedReportSettings() { return state.certFor ? normaliseReportSettings(state.certFor.saved) : loadReportSettings(); }

function saveReportSettings() {
  if (state.certFor) { businessCertOtherSave(); return; }
  // V206: however it got here (a switch on the page saves at once, with whatever is in the box), a
  // next number is never one this device knows was given out.
  const rs = state.reportSettings;
  if (rs && rs.certEnabled && typeof certNextLowest === 'function') rs.certNextNumber = Math.max(rs.certNextNumber || 1, certNextLowest(rs, typeof businessCertSeries === 'function' ? businessCertSeries() : ''));
  _writeReportSettings();
  // V170 (2B): an Owner's or Office's edit is their business's — sent to the
  // cloud (business.js; owed until it goes). A cloud read applying the
  // business's settings saves through _writeReportSettings, never here.
  if (typeof businessCertNoteSave === 'function') { try { businessCertNoteSave(); } catch (e) { console.error('Business certificate note failed (non-fatal).', e); } }
  // v84: report settings sync, and most edits save them here rather than via
  // save(), so they reach the sync trigger here too — same guarded line as
  // saveSessions().
  if (typeof syncNoteSave === 'function') { try { syncNoteSave(); } catch (e) { console.error('Sync trigger failed (non-fatal).', e); } }
}

// v36: report templates. Each template is { id, name, settings } where settings
// is a full reportSettings snapshot (C1=B), normalised through the same shared
// validator so a hand-edited/corrupt entry can't poison the live settings when
// applied. Returns a clean array; never throws. Seeds the starters when nothing
// is stored yet (first run after upgrade).
function loadReportTemplates() {
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(REPORT_TEMPLATES_KEY) || 'null'); }
  catch (e) { stored = null; }
  if (!Array.isArray(stored)) return makeStarterReportTemplates();
  const clean = stored
    .filter(t => t && typeof t === 'object')
    .map(t => ({
      id: (typeof t.id === 'string' && t.id) ? t.id : ('tpl_' + Math.random().toString(36).slice(2, 9)),
      name: (typeof t.name === 'string' && t.name.trim()) ? t.name.trim() : 'Untitled template',
      settings: normaliseReportSettings(t.settings)
    }));
  return clean;
}

function saveReportTemplates() {
  localStorage.setItem(REPORT_TEMPLATES_KEY, JSON.stringify(state.reportTemplates || []));
  // v84: as saveReportSettings() — templates sync.
  if (typeof syncNoteSave === 'function') { try { syncNoteSave(); } catch (e) { console.error('Sync trigger failed (non-fatal).', e); } }
}

// v11: Ensure state.csvColumns contains every column defined in
// DEFAULT_CSV_COLUMNS, in case the user's saved config was written when fewer
// columns existed. Missing columns are appended at the end with their defaults
// (including default visibility) so they're discoverable rather than silently
// hidden.
function ensureAllCsvColumns() {
  const have = new Set(state.csvColumns.map(c => c.id));
  DEFAULT_CSV_COLUMNS.forEach(d => {
    if (!have.has(d.id)) {
      state.csvColumns.push({ ...d });
    }
  });
}

function computeHistoryFromItems() {
  const set = new Set();
  state.sessions.forEach(s => s.items.forEach(it => {
    if (it.itemType) set.add(it.itemType);
  }));
  return Array.from(set);
}

// v23 (E2): save() is split into a HOT path and a COLD path.
//
// Pre-v23, every save() wrote ~25 separate localStorage keys — the sessions blob
// PLUS every settings key (presets, fail reasons, theme, CSV columns, calibration,
// Multi Pick, SQP, clients…) — even when you'd only logged one item and none of
// those settings had changed. Writing 23 unchanged keys on every PASS tap is pure
// waste.
//
//   • saveSessions()  — the HOT path: the two things that actually change when you
//                       log/edit an item (the sessions blob + the active pointer).
//   • saveSettings()  — the COLD path: everything else, written only when a setting
//                       actually changes.
//   • save()          — unchanged behaviour: calls BOTH. Every existing caller keeps
//                       working exactly as before; only the genuinely hot loggers
//                       were repointed at saveSessions() (passClicked, failClicked,
//                       copyLastResult, saveItem, deleteItem, multiPickFire).
//
// Nothing on disk changes: save() still writes the full set. The win is that the
// hot loggers now skip the 23 cold writes.

// ---- V206: one window at a time ------------------------------------------------------------------
// Every window holds the whole of the data in memory and saves the whole of it, so with PATGo open
// twice on a computer the one that saved last wrote over the other's work: an item logged in the
// second went as soon as the first saved, without a word (found by the full test, 24 Dec).
// The window opened last has it. It says so in WINDOW_KEY before it reads anything; any other one,
// on hearing that (the storage event) or on its next save, stops: nothing more is saved, drawn or
// sent from it, and it says where PATGo is, with a button that starts it again here.
// ⚠ windowMine() is asked at the moment of writing, straight from storage: a storage event comes
//   late, or never, to a window in the background. Every write of jobs, settings or where the sync
//   has got to asks first. ⚠ No key, or one that can't be written, is nobody's: carry on. An iPhone's
//   app and Safari keep separate storage, so they never meet here.
let _windowId = '', _windowGone = false;
function windowClaim() {
  const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  try { localStorage.setItem(WINDOW_KEY, id); _windowId = localStorage.getItem(WINDOW_KEY) === id ? id : ''; } catch (e) { _windowId = ''; }
  try {
    window.addEventListener('storage', (e) => { if (e && e.key === WINDOW_KEY) windowMine(); });
    window.addEventListener('focus', windowMine);
    window.addEventListener('pageshow', windowMine);
  } catch (e) { /* no window */ }
}
function windowGone() { return _windowGone; }
function windowMine() {
  if (_windowGone) return false;
  if (!_windowId) return true;
  let now = null;
  try { now = localStorage.getItem(WINDOW_KEY); } catch (e) { return true; }
  if (!now || now === _windowId) return true;
  _windowGone = true;
  try { _windowNotice(); } catch (e) { console.error('The other-window notice failed.', e); }
  return false;
}
// Over everything, sheets too, and outside #app, which is never drawn again.
function _windowNotice() {
  const el = document.createElement('div');
  el.id = 'window-gone';
  el.setAttribute('role', 'alertdialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'window-gone-h');
  el.innerHTML = `<div class="window-gone-in"><h1 class="h1" id="window-gone-h">PATGo is open in another window</h1>
    <p>Using it in two at once could lose work, so this one has stopped. Everything you logged here is saved.</p>
    <button class="btn-primary" id="window-here">Use PATGo here instead</button></div>`;
  document.body.appendChild(el);
  const b = document.getElementById('window-here');
  if (b) { b.addEventListener('click', () => window.location.reload()); if (typeof b.focus === 'function') b.focus(); }
}

// HOT: session data only. Called on every logged/edited/deleted item.
function saveSessions() {
  if (!windowMine()) return;   // V206
  // v14: sessions stored compressed via the key-shortening codec.
  // v23: serialiseSessions reuses cached encodings for unchanged sessions.
  // V87 (4A): a failed write used to throw out of the logging action with nothing
  // catching it — the item stayed on screen, never reached storage, and vanished
  // on reopen, silently. Now the failure is caught and the user is told at once
  // (_noteSaveFailure). The sync trigger below still runs: when signed in, the
  // push sends what is in memory, which is the one copy that has the item.
  try {
    localStorage.setItem(STORAGE_KEY, serialiseSessions(state.sessions));
    localStorage.setItem(ACTIVE_KEY, state.activeId || '');
    _noteSaveOk();
  } catch (e) {
    _noteSaveFailure(e);
  }
  // v80: the ONE line sync adds to saving. A status check and a timer reset;
  // guarded and wrapped so a broken sync.js can never make a save fail.
  if (typeof syncNoteSave === 'function') { try { syncNoteSave(); } catch (e) { console.error('Sync trigger failed (non-fatal).', e); } }
}

// V87 (4A): the guard around every settings write. The writes themselves are in
// _saveSettingsWrites(); a failure there is reported exactly like a sessions
// failure. Settings success does NOT clear the warning — only a sessions save can
// say the jobs are safe again (they are the big blob that fills storage first).
function saveSettings() {
  if (!windowMine()) return;   // V206
  try { _saveSettingsWrites(); }
  catch (e) { _noteSaveFailure(e); }
}

// V87 (4A): what happens when storage refuses a write.
//   • Quota errors are told apart (QuotaExceededError; Firefox's old name and
//     the legacy codes 22 / 1014) so the sheet can say "storage full"; anything
//     else still means "not saved" and is reported, never swallowed silently.
//   • The repaint is deferred a tick and coalesced: this runs INSIDE a save that
//     a render may already be about to follow. ⚠ It can repaint while a sheet
//     with inputs is open — deliberately. The no-render rule protects the
//     keyboard; losing an item without knowing is worse than losing the keyboard.
let _saveFailPaintQueued = false;
function _isQuotaError(e) {
  return !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED'
    || e.code === 22 || e.code === 1014);
}
function _noteSaveFailure(e) {
  try { console.error('Save failed — data NOT written to storage.', e); } catch (e2) {}
  try { if (typeof recordBugError === 'function') recordBugError('save', (e && (e.name + ': ' + e.message)) || e, '', 0); } catch (e2) {}   // V227
  state.saveFailure = { full: _isQuotaError(e), at: Date.now() };
  state.saveFailureDismissed = false;
  if (_saveFailPaintQueued) return;
  _saveFailPaintQueued = true;
  setTimeout(() => {
    _saveFailPaintQueued = false;
    if (typeof render === 'function') { try { render(); } catch (e3) {} }
  }, 0);
}
function _noteSaveOk() {
  if (state.saveFailure) { state.saveFailure = null; state.saveFailureDismissed = false; }
}

// COLD: all settings/config keys. Called when a setting changes (and by save()).
function _saveSettingsWrites() {
  // v9: legacy ITEMS_KEY no longer written; ITEM_PRESETS_KEY + ACTIVE_PRESET_KEY are
  // the source of truth. Backup/restore still uses the same logic.
  localStorage.setItem(ITEM_PRESETS_KEY, JSON.stringify(state.itemPresets));
  localStorage.setItem(ACTIVE_PRESET_KEY, state.activePresetId || '');
  localStorage.setItem(FAIL_REASONS_KEY, JSON.stringify(state.failReasons));
  localStorage.setItem(ENGINEER_KEY, state.engineer);
  localStorage.setItem(MY_SIGNATURE_KEY, state.mySignature || '');   // V182
  localStorage.setItem(DESCRIPTIONS_KEY, JSON.stringify(state.descriptions));
  localStorage.setItem(SORT_KEY, state.sort);
  // v15: Sessions-list filters.
  localStorage.setItem(SESSION_FILTER_KEY, state.sessionFilter);
  localStorage.setItem(LOCK_FILTER_KEY, state.lockFilter);
  // v56: retest reminders master switch.
  localStorage.setItem(RETEST_REMINDERS_KEY, state.retestRemindersEnabled ? '1' : '0');
  localStorage.setItem(THEME_KEY, state.theme);
  localStorage.setItem(TEXT_SIZE_KEY, normaliseTextSize(state.textSize));
  localStorage.setItem(HAPTICS_KEY, state.hapticsEnabled ? '1' : '0');
  localStorage.setItem(MOTION_KEY, state.motionEnabled ? '1' : '0');   // V220
  localStorage.setItem(FAULTS_ON_KEY, state.faultsOn ? '1' : '0');   // V227
  // v11
  localStorage.setItem(CSV_COLUMNS_KEY, JSON.stringify(state.csvColumns));
  // v66: the instruments list + which one is active. ⚠ Runs BEFORE the five
  // legacy keys below, not after: saveInstruments() may prune an abandoned blank
  // record, which re-syncs the mirror — so writing the mirror first would persist
  // a value that is stale by the time this line finishes.
  if (typeof saveInstruments === 'function') saveInstruments();
  // v13: split tester keys; legacy TESTER_KEY is not written.
  localStorage.setItem(TESTER_MAKE_KEY, state.testerMake);
  localStorage.setItem(TESTER_MODEL_KEY, state.testerModel);
  localStorage.setItem(CAL_DATE_KEY, state.calDate);
  localStorage.setItem(CAL_CERT_KEY, state.calCertNo);
  localStorage.setItem(CAL_DUE_KEY, state.calDue);
  // v14: prune-age setting.
  localStorage.setItem(PRUNE_AGE_KEY, String(state.pruneAgeMonths));
  localStorage.setItem(PHOTO_AGE_KEY, String(state.photoAgeMonths || PHOTO_AGE_DEFAULT));   // V91
  // v16: Multi Pick config (single JSON object).
  localStorage.setItem(MULTIPICK_KEY, JSON.stringify(state.multiPick));
  // v17: Sound feedback + Item timestamps settings.
  localStorage.setItem(SOUNDFX_KEY, state.soundEnabled ? '1' : '0');
  localStorage.setItem(UNDO_KEY, state.undoEnabled ? '1' : '0');   // V94
  localStorage.setItem(MAP_PIN_KEY, state.mapPinEnabled ? '1' : '0');   // V99
  localStorage.setItem(REMINDERS_KEY, JSON.stringify(normaliseReminders(state.reminders)));   // V100
  localStorage.setItem(TIMESTAMPS_KEY, state.timestampsEnabled ? '1' : '0');
  // v18: Smart Quick Pick flag + learned history.
  localStorage.setItem(SQP_ENABLED_KEY, state.sqpEnabled ? '1' : '0');
  localStorage.setItem(SQP_HISTORY_KEY, JSON.stringify(state.sqpHistory || {}));
  // v53: Test Readings on/off flag + fail-reason tag map. The readings DATA
  // itself lives on items inside `sessions` (saved via saveSessions), so the
  // hot logging path needs no change — only this flag and the tag map (both
  // set in Settings, which calls full save()) are written here.
  localStorage.setItem(READINGS_KEY, state.readingsEnabled ? '1' : '0');
  // V104 (S10): written explicitly so OFF persists (absent reads as on).
  localStorage.setItem(READINGS_CHECK_KEY, state.readingsCheckEnabled ? '1' : '0');
  localStorage.setItem(READINGS_EARTH_LIMIT_KEY, String(normaliseEarthLimit(state.readingsEarthLimit)));
  // V105 (S14): written explicitly so OFF persists (absent reads as on).
  localStorage.setItem(SNAPSHOTS_KEY, state.snapshotsEnabled === false ? '0' : '1');
  localStorage.setItem(FAIL_REASON_TAGS_KEY, JSON.stringify(state.failReasonTags || {}));
  // v65: barcode scanner on/off. Written explicitly as '1'/'0' (rather than
  // relying on the absent-means-on default) so that switching it OFF actually
  // persists — an omitted key would read back as on.
  localStorage.setItem(SCANNER_KEY, state.scannerEnabled ? '1' : '0');
  // v67: paired mode and the speed preset. The preset is written through the
  // same whitelist that reads it, so an in-memory value that somehow went bad
  // cannot be persisted and poison the next load.
  localStorage.setItem(SCANNER_PAIRED_KEY, state.scannerPaired ? '1' : '0');
  localStorage.setItem(SCAN_SPEED_KEY,
    Object.prototype.hasOwnProperty.call(SCAN_GAP_PRESETS, state.scanSpeed)
      ? state.scanSpeed : SCAN_SPEED_DEFAULT);
  // v19: Clients & Sites (readable long-key arrays).
  localStorage.setItem(CLIENTS_KEY, JSON.stringify(state.clients || []));
  localStorage.setItem(SITES_KEY, JSON.stringify(state.sites || []));
  // v78: the deletion ledger is written alongside clients and sites because it
  // is their counterpart — the record of what is NOT in those lists any more.
  // Normalised on the way out through the same validator that reads it, so an
  // in-memory value that somehow went bad cannot be persisted.
  localStorage.setItem(TOMBSTONES_KEY, JSON.stringify(normaliseTombstones(state.tombstones)));
  // v59: archived stats bucket. Written through the same validator that reads
  // it, so a bad in-memory value can never be persisted — and the type map is
  // capped here as well as on read, which is what actually stops it growing.
  localStorage.setItem(PAT_STATS_KEY, JSON.stringify(normaliseArchivedStats(state.archivedStats)));
  // v30: PDF report settings (single blob incl. logo).
  // v84: the plain write — saveReportSettings() also arms the sync trigger, and
  // saveSettings() must not (sync.js calls it after a pull; save() arms the
  // trigger through saveSessions() already).
  _writeReportSettings();
  // lastBackupAt + backupSnoozedUntil are written via their own helpers
  // (markBackupExported, snoozeBackupReminder) rather than here, because they
  // shouldn't update on every state change.
}

// Full save — sessions + settings. Unchanged behaviour for every existing caller.
function save() {
  saveSessions();
  saveSettings();
}

// ---------------------------------------------------------------------------
// v78: TOMBSTONES — the deletion ledger
//
// Four rules, all load-bearing:
//
//   1. recordTombstone() DOES NOT SAVE. Every call site already calls save()
//      after mutating state, and a helper that saves independently would write
//      a ledger entry for a delete whose own state change later failed.
//
//   2. IT IS CALLED BEFORE THE REMOVAL, never after — cross-cutting rule 5
//      ("sweep before you remove"). Once the record is spliced out of state its
//      id is unreachable, and for a client its child sites are unreachable too.
//
//   3. RE-DELETING AN ID UPDATES ITS TIMESTAMP rather than appending a second
//      entry. Ids can recur through a restore of an old backup, and a ledger
//      that grows an entry per attempt is a ledger that grows without bound.
//
//   4. PURGE AT LOAD, NOT AT DELETE. The retention window only has to outlast
//      the longest plausible gap between a device deleting something and every
//      other device seeing that delete. 90 days is generous for that and short
//      enough that the ledger stays small.
//
// Nothing in the app READS this ledger yet — that is the sync layer's job. It is
// built now because the alternative is reconstructing deletions that were never
// recorded, which cannot be done after the fact.
// v83: 'instrument' added. Widening is a superset — every ledger an older
// version wrote still normalises exactly as it did.
// v88: 'photo' — a photo the engineer deleted, so the cloud copy goes too.
const TOMBSTONE_KINDS = ['session', 'client', 'site', 'preset', 'instrument', 'template', 'photo'];   // v84: + template; v88: + photo

// Whitelisting validator. Used on both read and write, so a hand-edited or
// corrupted value collapses to a clean list rather than propagating.
function normaliseTombstones(list) {
  if (!Array.isArray(list)) return [];
  const seen = Object.create(null);
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (!t || typeof t !== 'object') continue;
    const kind = String(t.kind || '');
    const id = String(t.id || '');
    if (!id || TOMBSTONE_KINDS.indexOf(kind) === -1) continue;
    const at = (typeof t.at === 'string' && t.at) ? t.at : new Date().toISOString();
    const key = kind + '\u0000' + id;
    if (seen[key]) {
      // Keep the LATER timestamp — a duplicate means the same thing was deleted
      // twice and the most recent delete is the one sync must win with.
      const prev = out[seen[key] - 1];
      if (at > prev.at) prev.at = at;
      continue;
    }
    out.push({ kind, id, at });
    seen[key] = out.length;
  }
  return out;
}

function parseTombstones(raw) {
  try {
    return normaliseTombstones(JSON.parse(raw || '[]'));
  } catch {
    return [];
  }
}

// Drop entries older than the retention window. Anything with an unparseable
// timestamp is KEPT, not discarded — losing a tombstone resurrects a deleted
// record, which is the failure this whole mechanism exists to prevent, so the
// ambiguous case errs towards keeping it.
function purgeTombstones(list) {
  const arr = normaliseTombstones(list);
  const days = (typeof TOMBSTONE_RETAIN_DAYS === 'number' && TOMBSTONE_RETAIN_DAYS > 0)
    ? TOMBSTONE_RETAIN_DAYS : 90;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return arr.filter(t => {
    const ms = Date.parse(t.at);
    return isNaN(ms) ? true : ms >= cutoff;
  });
}

// v88: the ledger alone. photos.js deletes inside a promise that no save()
// follows, so it writes the ledger itself once its delete has succeeded.
// A refused write is logged: the entry stays in memory and the next save()
// writes it with everything else.
function saveTombstones() {
  try {
    localStorage.setItem(TOMBSTONES_KEY, JSON.stringify(normaliseTombstones(state.tombstones)));
    return true;
  } catch (e) {
    console.error('Deletion ledger could not be saved (non-fatal).', e);
    return false;
  }
}

function recordTombstone(kind, id) {
  if (!id || TOMBSTONE_KINDS.indexOf(kind) === -1) return;
  if (!Array.isArray(state.tombstones)) state.tombstones = [];
  const sid = String(id);
  const now = new Date().toISOString();
  for (let i = 0; i < state.tombstones.length; i++) {
    const t = state.tombstones[i];
    if (t && t.kind === kind && String(t.id) === sid) { t.at = now; return; }
  }
  state.tombstones.push({ kind, id: sid, at: now });
}

// ---------------------------------------------------------------------------
// v69 (D5): ONE-TIME APOSTROPHE DATA REPAIR
//
// The only code in this app that rewrites data the user already saved. Three
// rules follow from that, and all three are load-bearing:
//
//   1. It runs ONCE, latched on REPAIR_DONE_KEY. A repair that can run twice is
//      a repair that can be re-run against already-repaired data, and while this
//      particular one happens to be idempotent, relying on that is how a future
//      edit turns a safe pass into a destructive one.
//   2. It records what it changed BEFORE changing it, so there is a way back.
//   3. It touches nothing it does not have to. Every skipped string is a string
//      that cannot be damaged.
//
// It runs at boot AFTER load() and BEFORE the first render, so the very first
// screen the user sees is already correct — see boot.js.
//
// Scope (Q5 = A): item locations, item types, and the item lists inside presets.
// state.itemTypes is a derived mirror of the active preset (see session.js
// syncItemTypesFromPreset) so repairing presets fixes it for free — do NOT
// repair the mirror as well, or the entry would be recorded twice in the undo
// and restoring would fight itself.
//
// NOT in scope, and deliberately: client and site names never pass through
// titleCase() (grep it — the only call sites are normaliseLocation and
// normaliseItemType), so they were never mangled. Smart Quick Pick history is
// also unaffected: normaliseSqpLocation() lowercases every key before storage,
// so `Bob'S Office` and `Bob's Office` were always the same bucket.
function runApostropheRepair() {
  if (localStorage.getItem(REPAIR_DONE_KEY)) return 0;

  const undo = [];

  (state.sessions || []).forEach(sess => {
    if (!sess || !Array.isArray(sess.items)) return;
    let touched = false;
    sess.items.forEach((it, idx) => {
      if (!it) return;
      ['location', 'itemType'].forEach(field => {
        const before = it[field];
        if (typeof before !== 'string' || !before) return;
        const after = repairApostropheCase(before);
        if (after !== before) {
          undo.push({ s: sess.id, i: idx, f: field, v: before });
          it[field] = after;
          touched = true;
        }
      });
    });
    // In-place item edits do not invalidate the encode cache by themselves.
    if (touched) _invalidateSessionEncoding(sess);
  });

  (state.itemPresets || []).forEach(p => {
    if (!p || !Array.isArray(p.items)) return;
    p.items.forEach((val, x) => {
      if (typeof val !== 'string' || !val) return;
      const after = repairApostropheCase(val);
      if (after !== val) {
        undo.push({ p: p.id, x: x, v: val });
        p.items[x] = after;
      }
    });
  });

  // Latch first, then persist. If the write below throws (quota), the latch is
  // already set and the repair does not retry on every boot forever — the data
  // in memory is correct, the next ordinary save() writes it, and a repair that
  // silently half-ran is preferable to a boot loop the user cannot escape.
  localStorage.setItem(REPAIR_DONE_KEY, APP_VERSION);

  if (undo.length) {
    try {
      localStorage.setItem(REPAIR_UNDO_KEY, JSON.stringify(undo));
    } catch (e) {
      // No undo snapshot is survivable; a failed repair is not. Carry on.
      console.warn('Apostrophe repair: undo snapshot could not be stored.', e);
    }
    // v69 (Q4-A'): the undo above is on-device only. Nudge toward a real file
    // backup by clearing the "last exported" stamp, which is what the existing
    // 7-day reminder banner reads. That banner has a user gesture behind it and
    // can therefore do the thing this function cannot.
    state.lastBackupAt = null;
    localStorage.removeItem(LAST_BACKUP_KEY);
    // v69: syncItemTypesFromPreset() rebuilds the derived mirror from the
    // now-repaired active preset. Without this the entry screen's quick-pick
    // buttons keep the mangled labels until the next preset switch.
    if (typeof syncItemTypesFromActivePreset === 'function') syncItemTypesFromActivePreset();
    save();
  }

  return undo.length;
}

// v69: does an undo snapshot exist, and how big is it? Drives the Settings
// button's visibility and its count.
function apostropheRepairUndoCount() {
  try {
    const raw = localStorage.getItem(REPAIR_UNDO_KEY);
    if (!raw) return 0;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.length : 0;
  } catch (e) { return 0; }
}

// v69: put every recorded string back exactly as it was, then discard the
// snapshot. Entries whose session, item or preset no longer exists are skipped
// rather than treated as an error — a job deleted since the repair is a normal
// thing to have happened, not a corrupt snapshot.
function undoApostropheRepair() {
  let raw;
  try { raw = localStorage.getItem(REPAIR_UNDO_KEY); } catch (e) { raw = null; }
  if (!raw) return 0;
  let arr;
  try { arr = JSON.parse(raw); } catch (e) { arr = null; }
  if (!Array.isArray(arr)) { localStorage.removeItem(REPAIR_UNDO_KEY); return 0; }

  let restored = 0;
  arr.forEach(rec => {
    if (!rec || typeof rec.v !== 'string') return;
    if (rec.p !== undefined) {
      const p = (state.itemPresets || []).find(x => x && x.id === rec.p);
      if (p && Array.isArray(p.items) && typeof p.items[rec.x] === 'string') {
        p.items[rec.x] = rec.v;
        restored++;
      }
      return;
    }
    const sess = (state.sessions || []).find(x => x && x.id === rec.s);
    if (!sess || !Array.isArray(sess.items)) return;
    const it = sess.items[rec.i];
    if (!it || (rec.f !== 'location' && rec.f !== 'itemType')) return;
    it[rec.f] = rec.v;
    _invalidateSessionEncoding(sess);
    restored++;
  });

  localStorage.removeItem(REPAIR_UNDO_KEY);
  if (typeof syncItemTypesFromActivePreset === 'function') syncItemTypesFromActivePreset();
  save();
  return restored;
}

// v23 (E2): targeted single-key writers. The hot loggers (saveItem,
// copyLastResult) occasionally mutate ONE cold key on append — the learned SQP
// history and/or the descriptions list. Rather than fall back to a full save()
// (and rewrite all 23 cold keys) just to persist one of them, they call the
// matching targeted writer. This keeps the hot path to: sessions (always) + at
// most the one or two cold keys that genuinely changed.
// V87 (4A): both sit on the item-logging hot path right after saveSessions()
// (saveItem), so they are guarded the same way — found by harness 24e, where a
// full phone let saveSessions() report cleanly and then threw here instead.
function saveSqpHistory() {
  try { localStorage.setItem(SQP_HISTORY_KEY, JSON.stringify(state.sqpHistory || {})); }
  catch (e) { _noteSaveFailure(e); }
}
function saveDescriptions() {
  try { localStorage.setItem(DESCRIPTIONS_KEY, JSON.stringify(state.descriptions)); }
  catch (e) { _noteSaveFailure(e); }
}

// v53: Test Readings — fail-reason tag store. Tags are kept in their OWN map
// (keyed by reason text) rather than on the failReasons string array, so the
// existing array shape, its backup/setup serialisation, and old restores are
// all unchanged. loadFailReasonTags validates every stored value against
// READING_FAIL_TAGS (drop unknowns), then backfills the shipped defaults for any
// reason the user hasn't explicitly set.
function loadFailReasonTags() {
  let stored = {};
  try {
    const raw = JSON.parse(localStorage.getItem(FAIL_REASON_TAGS_KEY) || 'null');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) stored = raw;
  } catch {}
  const out = {};
  // Seed defaults first, then let any valid stored override win.
  Object.keys(DEFAULT_FAIL_REASON_TAGS).forEach(reason => {
    out[reason] = DEFAULT_FAIL_REASON_TAGS[reason];
  });
  Object.keys(stored).forEach(reason => {
    const tag = stored[reason];
    if (typeof tag === 'string' && READING_FAIL_TAGS.indexOf(tag) !== -1) {
      out[reason] = tag;
    }
  });
  return out;
}
function saveFailReasonTags() {
  localStorage.setItem(FAIL_REASON_TAGS_KEY, JSON.stringify(state.failReasonTags || {}));
}
// v53: resolve a fail reason's tag. Any reason with no explicit entry — every
// custom reason the user adds, and "Other…" free text — is 'visual' (no
// electrical box on the fail sheet). This is the single read path used by the
// fail flow and the Settings → Fails UI.
function readingTagForReason(reason) {
  const t = state.failReasonTags && state.failReasonTags[reason];
  return (typeof t === 'string' && READING_FAIL_TAGS.indexOf(t) !== -1) ? t : READING_FAIL_TAG_DEFAULT;
}


// ---------- Storage usage (v7) ----------
// V87 (S12): ask whether the browser will keep this app's data under storage
// pressure, and optionally ask it to. `ask` false = only check (no prompt on any
// browser). Resolves to the new state.storageProtection value. Updates the
// Backup page's status line IN PLACE — never render(): this resolves at an
// arbitrary moment, possibly while the prune-age box on that page has focus.
async function checkStorageProtection(ask) {
  const st = (typeof navigator !== 'undefined' && navigator) ? navigator.storage : null;
  if (!st || typeof st.persisted !== 'function') {
    state.storageProtection = 'unsupported';
  } else {
    let ok = false;
    try { ok = !!(await st.persisted()); } catch (e) { ok = false; }
    if (!ok && ask && typeof st.persist === 'function') {
      try { ok = !!(await st.persist()); } catch (e) { ok = false; }
    }
    state.storageProtection = ok ? 'protected' : 'not';
  }
  try {
    const el = (typeof document !== 'undefined') ? document.getElementById('storage-protect') : null;
    if (el && typeof storageProtectionHTML === 'function') el.innerHTML = storageProtectionHTML();
  } catch (e) {}
  return state.storageProtection;
}

// V87 (S13): the Jobs-screen banner shows at STORAGE_BANNER_PCT, at most once a
// day (dismissing hides it until tomorrow). Reads the same figure as the Backup page.
function storageBannerDue() {
  const stats = getStorageStats();
  if (stats.pct < STORAGE_BANNER_PCT) return false;
  let day = null;
  try { day = localStorage.getItem(STORAGE_BANNER_KEY); } catch (e) {}
  return day !== todayISO();
}
function dismissStorageBanner() {
  try { localStorage.setItem(STORAGE_BANNER_KEY, todayISO()); } catch (e) {}
}

function getStorageStats() {
  let bytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      const value = localStorage.getItem(key) || '';
      // localStorage strings are UTF-16 internally → ~2 bytes per char
      bytes += (key.length + value.length) * 2;
    }
  } catch {}
  const items = state.sessions.reduce((n, s) => n + (s.items ? s.items.length : 0), 0);
  const sessions = state.sessions.length;
  // Most browsers cap localStorage at ~5MB
  const approxCap = 5 * 1024 * 1024;
  const pct = Math.min(100, Math.round((bytes / approxCap) * 100));
  return { bytes, items, sessions, pct };
}
