/*!
 * PATGo PWA — lifetime stats that follow the account (V208, R113)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== Your testing, on any device ==============
// The muted line under Settings, and what it opens. Signed in, the figures are the account's:
// the cloud counts every job of this person's (supabase/v208-lifetime.sql) and this device adds
// only what was logged since it last asked. Signed out, or before the cloud has ever answered,
// they are this device's own, as they were from V59 (session.js computeAppStats).
// OPTIONAL SUBSYSTEM (MAP rule 6): every call into it is typeof-guarded; without it the line is
// this device's and a tap does nothing.
//
// ⚠ THE LINE IS AN EASTER EGG (4A, Peter: "don't make it look like a link"). No button, no
//   underline, no arrow, no word of it in Help, About or What's new.
// ⚠ Never add the cloud's figure to state.archivedStats: jobs that left this device are in both.
//   That bucket is sent ONCE per device (tested_seed) so what was deleted before V208 isn't
//   lost; the cloud takes off everything it still knows, and keeps the largest of any device.
// ⚠ "Since it last asked" is by the item's own time (`ts`) against this device's clock just
//   BEFORE it sent its work and asked. So the order is: note the time, send, ask.
// WHAT IT DOWNLOADS: about 200 bytes, when Settings opens, once a minute at most.

const TESTED_HOLD_MS = 60 * 1000;
let _tested = { busy: null, tried: 0, uid: '' };

const _testedN = (v) => (typeof v === 'number' && isFinite(v) && v >= 0) ? Math.floor(v) : 0;
const _testedUid = () => ((typeof syncActive === 'function' && syncActive() && typeof cloudUserId === 'function') ? (cloudUserId() || '') : '');
function _testedMonthOf(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }

// The answer as the cloud says it; anything else is null (R64).
function _testedClean(d) {
  if (!d || typeof d !== 'object' || !/^\d{4}-\d{2}$/.test(String(d.month || ''))) return null;
  const out = { month: d.month, t: [] };
  for (const [a, b] of [['n', 'f'], ['mn', 'mf'], ['yn', 'yf']]) { out[a] = _testedN(d[a]); out[b] = Math.min(_testedN(d[b]), out[a]); }
  out.old = Math.min(_testedN(d.old), out.n);
  for (const e of (Array.isArray(d.t) ? d.t : []).slice(0, 5)) {
    if (Array.isArray(e) && typeof e[0] === 'string' && e[0].trim() && _testedN(e[1])) out.t.push([e[0].slice(0, 100), _testedN(e[1])]);
  }
  return out;
}

function _testedLoad() {
  let k = null;
  try { k = JSON.parse(localStorage.getItem(TESTED_KEY) || 'null'); } catch (e) { k = null; }
  if (!k || typeof k !== 'object' || typeof k.u !== 'string') return null;
  return { u: k.u, seeded: k.seeded === true, at: Date.parse(k.at) ? k.at : '', d: Date.parse(k.at) ? _testedClean(k.d) : null };
}
function _testedStore(k) {
  try { localStorage.setItem(TESTED_KEY, JSON.stringify(k)); } catch (e) { console.error('Lifetime stats not kept (non-fatal).', e); }
}
// A backup has just put another count of past jobs on this device: let it be offered again.
function testedSeedAgain() {
  const k = _testedLoad();
  if (k && k.seeded) _testedStore({ u: k.u, seeded: false, at: k.at, d: k.d });
}

// Counted from the jobs on this device: { n, f, mn, mf, yn, yf, types }. `since` = only items
// logged after that moment. The month and year are this device's own day, as todayISO is.
function _testedHere(since) {
  const out = { n: 0, f: 0, mn: 0, mf: 0, yn: 0, yf: 0, types: {} };
  const mon = _testedMonthOf(new Date()), from = since ? Date.parse(since) : 0, seen = new Set();
  for (const sess of (state.sessions || [])) {
    if (!sessionCountsForStats(sess)) continue;
    for (const it of (sess.items || [])) {
      if (!it || itemImported(sess, it)) continue;
      const ms = Date.parse(it.ts) || 0;
      if (from && ms <= from) continue;
      const key = statsKeyOf(it);
      if (key) { if (seen.has(key)) continue; seen.add(key); }
      const bad = it.result === 'fail' ? 1 : 0;
      const m = ms ? _testedMonthOf(new Date(ms)) : String(sess.date || '').slice(0, 7);
      out.n++; out.f += bad;
      if (m === mon) { out.mn++; out.mf += bad; }
      if (m.slice(0, 4) === mon.slice(0, 4)) { out.yn++; out.yf += bad; }
      const ty = String(it.itemType || '').trim();
      if (ty) out.types[ty] = (out.types[ty] || 0) + 1;
    }
  }
  return out;
}

// The account's figures as last heard, with what this device has logged since. null = not
// signed in, or never heard: ask computeAppStats.
function testedFigures() {
  const uid = _testedUid(), k = uid ? _testedLoad() : null;
  if (!k || k.u !== uid || !k.d) return null;
  const d = k.d, add = _testedHere(k.at), now = _testedMonthOf(new Date());
  const m = d.month === now, y = d.month.slice(0, 4) === now.slice(0, 4);   // heard last month: a new one starts at nought
  return { n: d.n + add.n, f: d.f + add.f, mn: (m ? d.mn : 0) + add.mn, mf: (m ? d.mf : 0) + add.mf,
    yn: (y ? d.yn : 0) + add.yn, yf: (y ? d.yf : 0) + add.yf, old: d.old, t: d.t };
}

// Settings is being drawn: ask, if it's time. Never holds the drawing up, never says it failed.
function testedWant() {
  const uid = _testedUid();
  if (!uid || _tested.busy) return;
  if (_tested.uid === uid && Date.now() - _tested.tried < TESTED_HOLD_MS) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  _tested.uid = uid; _tested.tried = Date.now();
  _tested.busy = Promise.resolve().then(() => testedRead(uid)).catch(() => false).then((r) => { _tested.busy = null; if (r) testedPaint(); return r; });
}

async function testedRead(uid) {
  const at = new Date().toISOString();
  const safe = (typeof syncJobsSafety === 'function') ? syncJobsSafety() : null;
  if (safe && Array.from(safe.map.values()).some(x => x.why === 'unsent')) await syncPush({});
  const c = await _bizClient();
  const k = _testedLoad(), mine = k && k.u === uid ? k : { u: uid, seeded: false, at: '', d: null };
  if (!mine.seeded) {
    const had = normaliseArchivedStats(state.archivedStats);
    if (had.items) {
      const res = await c.rpc('tested_seed', { had, here: (state.sessions || []).filter(s => s && s.id != null).map(s => String(s.id)) });
      if (!res || res.error) return false;             // no signal, or no V208 SQL: as it was, tried again later
    }
    mine.seeded = true;
  }
  const res = await c.rpc('tested_mine');
  const d = res && !res.error ? _testedClean(res.data) : null;
  if (!d || _testedUid() !== uid) return false;        // signed out, or somebody else, while it was asked
  _testedStore({ u: uid, seeded: true, at, d });
  return true;
}

function testedPaint() {
  const el = document.getElementById('settings-stats');
  if (el && typeof statsFooterWords === 'function') { const w = statsFooterWords(); if (w) el.innerHTML = w; }
}

// ---- what the line opens ---------------------------------------------------------------------
function testedModel() {
  const a = testedFigures();
  if (a) return { account: true, rows: [[a.mn, a.mf], [a.yn, a.yf], [a.n, a.f]], old: a.old, top: a.t };
  const s = computeAppStats();
  if (!s) return null;
  const h = _testedHere(''), arch = normaliseArchivedStats(state.archivedStats), types = Object.assign({}, arch.types);
  for (const k of Object.keys(h.types)) types[k] = (types[k] || 0) + h.types[k];
  const top = Object.keys(types).sort((x, y) => types[y] - types[x] || x.localeCompare(y)).slice(0, 5).map(k => [k, types[k]]);
  return { account: false, rows: [[h.mn, h.mf], [h.yn, h.yf], [s.items, s.fails]], old: arch.items, top };
}
function testedBodyHTML(m) {
  const num = (v) => v.toLocaleString('en-GB');
  const names = ['This month', 'This year', 'Lifetime'];
  const row = ([n, f], i) => `<div class="ts-row${i === 2 ? ' is-all' : ''}"><span class="ts-when">${names[i]}</span><span class="ts-n">${num(n)}</span>`
    + `<span class="ts-f">${n ? `${num(f)} failed (${(f / n * 100).toFixed(1)}%)` : 'None yet'}</span></div>`;
  return `<div class="ts-rows">${m.rows.map(row).join('')}</div>
    ${m.top.length ? `<h4 class="ts-head">Most tested</h4><ol class="ts-top">${m.top.map(([k, n]) => `<li><span>${escapeHTML(k)}</span><span>${num(n)}</span></li>`).join('')}</ol>` : ''}
    <p class="muted ts-note">${m.account ? 'Everything you’ve tested, on any device.' : 'Tested on this device.'}${m.old ? ` ${num(m.old)} of them ${m.old === 1 ? 'is' : 'are'} from jobs ${m.account ? 'deleted a while ago' : 'no longer on it'}, so ${m.old === 1 ? 'it counts' : 'they count'} only in Lifetime.` : ''}</p>`;
}
function testedOpen() {
  const m = testedModel();
  if (!m) return;
  const { sheet, backdrop, cleanup } = _openSheet('Your testing');
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">Your testing</h3>
      <button class="fail-close-btn" id="tested-close" aria-label="Close">&times;</button>
    </div>
    <div class="sheet-scroll">${testedBodyHTML(m)}</div>`;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  const x = document.getElementById('tested-close');
  if (x) x.addEventListener('click', cleanup);
  focusSheetOpened(sheet);
}
