// ============== PATGo PWA — V177 — A business's shared presets, fail reasons and multi-picks ==============
// (c) 2026 Peter Birchley. All rights reserved.
//
// kit.js (roadmap Stage 16, O15 part 1; R88 — Peter, 16 Dec: 2A 3A 4A 5A 6B 7B).
//
// OPTIONAL subsystem (MAP rule 6): every caller is typeof-guarded and nothing here
// can stop the app starting. Without it every job uses the person's own — V176.
//
//   2A  a job of a business that shares presets shows only those; the same for fail
//       reasons and for multi-picks. Anything can still be typed.
//   3A  the Owner, a Team leader and the Office change them; an Engineer uses them.
//   4A  the Owner ticks which of their own to share (copies). Nothing is ticked to
//       begin with, and nothing changes for anyone until something is shared.
//   5A  a job opens on the business's usual preset; a switch is remembered on this
//       phone, for that business (`pick`).
//   6B  Smart Quick Pick goes on adding what this person has logged at a location.
//
// ⚠ Each of the three is ON by itself: presets shared and no fail reasons → the
//   person's own fail reasons.
// ⚠ The person's OWN presets, fail reasons and multi-picks (state.itemPresets,
//   failReasons, multiPick) are never read into, written or synced from here. The
//   test screen asks session.js jobPresets / jobItemTypes / jobFailReasons /
//   jobReasonTag / jobMultiPick, which ask kitForJob.
// ⚠ FROZEN WHILE A JOB IS ON SCREEN (kitForJob). A Multi Pick tile and the sheet's
//   rows name a multi-pick by its number, so a list changed under the person would
//   log a different one from the one they read. What the screen opened with is what
//   it uses until it is left (kitThaw: openSession, setView).
//
// Kept on the phone (KIT_KEY): the lists as last read, with the cloud's stamp of them
// — sent with every read, so nothing unchanged is downloaded again. Using them needs
// no signal; changing them does. Never in a backup, a setup file or sync's own state.

const KIT_UPDATE_WORDS = 'The cloud needs updating before shared presets work (the V177 database update).';
const KIT_NAME_MAX = 60;
const KIT_WORD_MAX = 100;
const KIT_PRESET_ITEMS = 9;      // as the person's own (saveItemTypesSettings)
const KIT_REASONS = 6;           // as the person's own (saveFailReasonsSettings)
const _KIT_MANAGE = ['owner', 'team_leader', 'office'];
const _KIT_NEED = 'You need a signal to change the shared setup.';

// ---- the stored record ---------------------------------------------------------
// { u: account, stamp, rows: [{o, id, k:'p'|'f'|'m', n, d, u, r, b, a}], pick: {business: preset} }
let _kitCache = { raw: undefined, rec: null };
let _kitFrozen = null;   // { job, kit } while a job is on the test screen

function _kitWord(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || KIT_WORD_MAX).trim(); }
function _kitKeyOf(v) { return _kitWord(v).toLowerCase(); }

function _kitWords(v, most, once) {
  const out = [], seen = new Set();
  for (const x of (Array.isArray(v) ? v : [])) {
    const w = typeof x === 'string' ? _kitWord(x) : '';
    if (!w || (once && seen.has(w.toLowerCase()))) continue;
    seen.add(w.toLowerCase());
    out.push(w);
    if (out.length >= most) break;
  }
  return out;
}

// One row from the cloud or the store, or null for anything PATGo didn't make (R64).
function _kitRow(r) {
  if (!r || typeof r !== 'object' || !businessValidId(r.o) || !businessValidId(r.id) || !r.d || typeof r.d !== 'object') return null;
  if (['p', 'f', 'm'].indexOf(r.k) === -1) return null;
  const out = { o: r.o, id: r.id, k: r.k, n: typeof r.n === 'string' ? _kitWord(r.n, KIT_NAME_MAX) : '', r: Number.isInteger(r.r) ? r.r : 0 };
  if (r.k === 'f') {
    const reasons = _kitWords(r.d.reasons, KIT_REASONS, true), tags = {};
    if (!reasons.length) return null;
    const t = r.d.tags && typeof r.d.tags === 'object' ? r.d.tags : {};
    reasons.forEach((x) => { if (Object.prototype.hasOwnProperty.call(t, x) && READING_FAIL_TAGS.indexOf(t[x]) !== -1) tags[x] = t[x]; });
    out.d = { reasons, tags };
  } else {
    const items = _kitWords(r.d.items, r.k === 'p' ? KIT_PRESET_ITEMS : 40, r.k === 'p');
    if (!items.length || (r.k === 'p' && !out.n)) return null;
    out.d = { items };
    if (r.k === 'm' && Number.isInteger(r.d.qp) && r.d.qp >= 1 && r.d.qp <= QP_TILE_SLOTS) out.d.qp = r.d.qp;
    if (r.k === 'p' && r.u === true) out.u = true;
  }
  if (typeof r.b === 'string' && r.b) out.b = r.b.slice(0, 80);
  if (_bizIso(r.a)) out.a = r.a;
  return out;
}

function kitLoad() {
  let raw = null;
  try { raw = localStorage.getItem(KIT_KEY); } catch (e) { raw = null; }
  if (_kitCache.rec && _kitCache.raw === raw) return _kitCache.rec;
  let v = null;
  try { v = JSON.parse(raw || 'null'); } catch (e) { v = null; }
  const rec = { u: '', stamp: '', rows: [], pick: {} };
  if (v && typeof v === 'object' && !Array.isArray(v) && typeof businessValidId === 'function') {
    rec.u = typeof v.u === 'string' ? v.u : '';
    rec.stamp = typeof v.stamp === 'string' ? v.stamp : '';
    rec.rows = (Array.isArray(v.rows) ? v.rows : []).map(_kitRow).filter(Boolean);
    const p = v.pick && typeof v.pick === 'object' ? v.pick : {};
    Object.keys(p).forEach((o) => { if (businessValidId(o) && businessValidId(p[o])) rec.pick[o] = p[o]; });
  }
  _kitCache = { raw, rec };
  return rec;
}

function _kitSave(rec) {
  try { localStorage.setItem(KIT_KEY, JSON.stringify({ u: rec.u, stamp: rec.stamp, rows: rec.rows, pick: rec.pick })); return true; }
  catch (e) { return false; }
  finally { _kitCache = { raw: undefined, rec: null }; }
}

// The record, when it is the phone's owner's. null → nothing shared on this phone.
// business.js is optional too: without it there are no businesses, so no setup.
function _kitMine() {
  if (typeof businessList !== 'function') return null;
  const rec = kitLoad();
  return rec.u && rec.u === businessLoad().u ? rec : null;
}
function _kitBiz(org) { return businessList().find(b => b.id === org) || null; }

// What a business shares, or null when it shares nothing (or isn't mine any more).
function kitOf(org) {
  const rec = _kitMine();
  if (!rec || !businessValidId(org) || !_kitBiz(org)) return null;
  const rows = rec.rows.filter(r => r.o === org);
  if (!rows.length) return null;
  return { org, presets: rows.filter(r => r.k === 'p'), fails: rows.find(r => r.k === 'f') || null, multi: rows.filter(r => r.k === 'm') };
}

// ---- what a job uses (2A) ----------------------------------------------------------
function kitThaw() { _kitFrozen = null; }

function kitForJob(sess) {
  if (!sess || sess[DEMO_SESSION_FLAG] || (typeof _tut !== 'undefined' && _tut)) return null;   // the example and the tutorials: the person's own
  const onScreen = state.view === 'entry' && sess.id === state.activeId;
  if (onScreen && _kitFrozen && _kitFrozen.job === sess.id) return _kitFrozen.kit;
  if (typeof businessList !== 'function') return null;
  let org = businessValidId(sess.businessId) ? sess.businessId : '';
  if (!org) { const d = businessDefault(); org = d ? d.id : ''; }
  const kit = org ? kitOf(org) : null;
  if (onScreen) _kitFrozen = { job: sess.id, kit };
  return kit;
}

// 5A: the preset in use — this phone's pick, else the usual, else the first.
function kitPresetOf(kit) {
  const rec = _kitMine(), want = rec ? rec.pick[kit.org] : '';
  return kit.presets.find(p => p.id === want) || kit.presets.find(p => p.u) || kit.presets[0] || null;
}
function kitPick(kit, id) {
  const rec = _kitMine();
  if (!rec || !kit.presets.some(p => p.id === id)) return false;
  const pick = Object.assign({}, rec.pick);
  pick[kit.org] = id;
  return _kitSave({ u: rec.u, stamp: rec.stamp, rows: rec.rows, pick });
}

// ---- reading ------------------------------------------------------------------------
// With the businesses (business.js businessRead). The stamp goes with it: nothing
// changed → nothing comes back. A project without the V177 SQL, or a failed read,
// changes nothing. Resolves whether anything changed.
function kitRead(c, uid) {
  if (!uid || uid !== businessLoad().u) return Promise.resolve(false);
  const old = kitLoad(), mine = old.u === uid;
  return Promise.resolve(c.rpc('business_kit', { have: mine ? old.stamp : '' })).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (!d || typeof d !== 'object' || d.same === true || !Array.isArray(d.rows)) return false;
    const now = kitLoad();   // a preset picked while the answer was on its way stays picked
    _kitSave({ u: uid, stamp: typeof d.stamp === 'string' ? d.stamp : '', rows: d.rows.map(_kitRow).filter(Boolean), pick: now.u === uid ? now.pick : {} });
    _kitRepaint();
    return true;
  });
}

// Only the businesses I'm in: the rest comes off this phone as soon as the list of
// businesses has been read. ⚠ The stamp goes too — it named what is no longer held,
// so coming back would be answered "the same" with nothing here.
function kitKeep() {
  const rec = kitLoad();
  if (!rec.u) return false;
  const mine = rec.u === businessLoad().u ? new Set(businessList().map(b => b.id)) : new Set();
  const rows = rec.rows.filter(r => mine.has(r.o));
  if (rows.length === rec.rows.length) return false;
  const pick = {};
  Object.keys(rec.pick).forEach((o) => { if (mine.has(o)) pick[o] = rec.pick[o]; });
  _kitSave({ u: rec.u, stamp: '', rows, pick });
  return true;
}

// The test screen is never repainted for it (it is frozen there); a sheet of ours
// with typing in it neither (MAP rule 3).
function _kitRepaint() {
  if (['businessKit', 'cloudBusiness'].indexOf(state.view) === -1) return;
  if (state.kitUI && (state.kitUI.edit || state.kitUI.share)) return;
  if (typeof _syncRepaintApp === 'function') _syncRepaintApp(); else render();
}

function kitRefresh() {
  const uid = _bizUid();
  if (!uid) return Promise.resolve(false);
  return _bizClient().then((c) => kitRead(c, uid)).catch(() => false);
}

// ---- who sees what ----------------------------------------------------------------------
function kitMayManage(org) { const b = _kitBiz(org); return !!b && _KIT_MANAGE.indexOf(b.role) !== -1; }
// Businesses with a page: one that shares something, or one with other people that I
// can set up. Never read (no V177 SQL, never signed in) → none: nothing new.
function kitBusinesses() {
  if (!_kitMine()) return [];
  return businessList().filter(b => kitOf(b.id) || (b.n > 1 && kitMayManage(b.id)));
}

function _kitPlural(n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); }
function _kitSummary(kit) {
  const bits = [];
  if (kit && kit.presets.length) bits.push(_kitPlural(kit.presets.length, 'preset'));
  if (kit && kit.fails) bits.push(_kitPlural(kit.fails.d.reasons.length, 'fail reason'));
  if (kit && kit.multi.length) bits.push(_kitPlural(kit.multi.length, 'multi-pick'));
  return bits.join(' · ');
}

// The Business page's card.
function kitBizHTML(b, i) {
  if (!b || !kitBusinesses().some(x => x.id === b.id)) return '';
  const s = _kitSummary(kitOf(b.id));
  const words = s ? 'Shared setup: ' + s
    : (b.role === 'owner' ? 'No shared setup yet. Share your Quick Pick presets, fail reasons and multi-picks so everyone works the same way.'
      : 'No shared setup yet. Add a preset to start one, or ask the owner to share theirs.');
  return `
        <div class="places-biz" id="biz-kit-${i}">
          <p class="muted">${escapeHTML(words)}</p>
          <button class="backup-action-btn" data-action="kit-open" data-arg="${escapeHTML(b.id)}">Quick Pick, fails &amp; Multi Pick ›</button>
        </div>`;
}

// On the person's own Quick Pick, Fail Reasons and Multi Pick pages: which jobs
// don't use them. `k`: p | f | m.
function kitNoteHTML(k) {
  if (typeof _tut !== 'undefined' && _tut) return '';
  const what = { p: 'presets', f: 'fail reasons', m: 'multi-picks' }[k];
  return kitBusinesses().map((b) => {
    const kit = kitOf(b.id), on = kit && (k === 'p' ? kit.presets.length : k === 'f' ? kit.fails : kit.multi.length);
    if (!on && !(b.n > 1 && kitMayManage(b.id))) return '';
    return `
      <div class="info-card kit-note">
        <p class="muted">${on ? `Jobs for ${escapeHTML(businessLabel(b))} use its shared ${what}, not these.` : `Everyone in ${escapeHTML(businessLabel(b))} uses their own ${what}.`}</p>
        <button class="link-btn" data-action="kit-open" data-arg="${escapeHTML(b.id)}">${on ? 'See the shared ones' : 'Share with the business'} ›</button>
      </div>`;
  }).join('');
}

// ============================================================================
// The page: one business's shared setup
// ============================================================================
function _kitUI() {
  if (!state.kitUI || typeof state.kitUI !== 'object') state.kitUI = { org: '', from: '', edit: null, share: null };
  return state.kitUI;
}

function kitOpen(org, part) {
  const ui = _kitUI();
  if (!businessValidId(org)) return;
  if (state.view !== 'businessKit') ui.from = state.view;
  ui.org = org; ui.part = part || '';
  setView('businessKit');
}
// V195 (office.js): with room, each kind is a tab of its own. Opened without saying which, it is
// the kind whose page it was opened from.
function kitPart() {
  const ui = _kitUI();
  return ['qp', 'fails', 'multi'].indexOf(ui.part) !== -1 ? ui.part : { settingsFails: 'fails', settingsMultiPick: 'multi' }[ui.from] || 'qp';
}

// Back (settings-actions.js settingsBackNav): where it was opened from.
function kitBack() {
  const from = _kitUI().from;
  setView(['settingsItems', 'settingsFails', 'settingsMultiPick', 'entry'].indexOf(from) !== -1 ? from : 'cloudBusiness');
}

function _kitBy(r) {
  const day = _bizDay(r.a);
  return r.b ? `Last changed by ${r.b}${day ? ' · ' + day : ''}` : '';
}

const _KIT_TAG_WORDS = { earth: 'asks for earth continuity', insulation: 'asks for insulation', leakage: 'asks for leakage' };

function _kitCardHTML(r, manage) {
  const id = escapeHTML(r.id);
  const title = r.k === 'f' ? '' : (r.n || r.d.items.join(' · '));
  const lines = r.k === 'f'
    ? `<ul class="kit-words">${r.d.reasons.map(x => `<li>${escapeHTML(x)}${_KIT_TAG_WORDS[r.d.tags[x]] ? ` <span class="muted">— ${_KIT_TAG_WORDS[r.d.tags[x]]}</span>` : ''}</li>`).join('')}</ul>`
    : (r.k === 'm' && !r.n ? '' : `<p class="kit-items">${escapeHTML(r.d.items.join(' · '))}</p>`);
  const by = _kitBy(r);
  const marks = [r.u ? 'The usual — jobs open on this one' : '', r.d.qp ? `Quick Pick tile, slot ${r.d.qp}` : ''].filter(Boolean).join(' · ');
  return `
      <div class="client-card kit-card">
        ${title ? `<h3 class="kit-name">${escapeHTML(title)}</h3>` : ''}
        ${marks ? `<p class="kit-mark">${escapeHTML(marks)}</p>` : ''}
        ${lines}
        ${by ? `<p class="muted kit-by">${escapeHTML(by)}</p>` : ''}
        ${manage ? `
        <div class="kit-actions">
          <button class="link-btn" data-action="kit-edit" data-arg="${id}">Edit</button>
          ${r.k === 'p' && !r.u ? `<button class="link-btn" data-action="kit-usual" data-arg="${id}">Make it the usual</button>` : ''}
          <button class="link-btn danger" data-action="kit-remove" data-arg="${id}">${icon('trash-2')} Remove</button>
        </div>` : ''}
      </div>`;
}

function renderBusinessKit() {
  const ui = _kitUI(), org = ui.org, b = typeof businessList === 'function' ? _kitBiz(org) : null;
  if (!b) {   // left it, or signed out: nothing of it is shown
    return `
    <div class="screen" id="kit-page">
      ${renderSettingsSubHeader('Shared setup')}
      ${emptyStateHTML('briefcase', 'Nothing to show', 'You’re not in that business on this device any more.')}
    </div>`;
  }
  const kit = kitOf(org) || { presets: [], fails: null, multi: [] };
  const manage = kitMayManage(org), name = businessLabel(b);
  const section = (title, rows, none, add, k) => `
      <div class="settings-section">
        <h2 class="h2">${title}</h2>
        ${rows.length ? `<div class="clients-list">${rows.map(r => _kitCardHTML(r, manage)).join('')}</div>` : `<p class="muted">${none}</p>`}
        ${manage && add ? `<button class="btn-secondary kit-add" id="kit-add-${k}" data-action="kit-add" data-arg="${k}">+ ${add}</button>` : ''}
      </div>`;
  const own = 'Not shared — everyone uses their own.';
  const only = typeof officeWide === 'function' && officeWide() ? kitPart() : '';   // V195
  return `
    <div class="screen" id="kit-page">
      ${renderSettingsSubHeader('Shared setup')}
      <div class="settings-section">
        <p class="muted" style="margin-top:0" id="kit-intro">${manage
    ? `What everyone sees on jobs for ${escapeHTML(name)}, in place of their own. Anyone can still type any item or fail reason. Changing it never changes a job already tested.`
    : `What you see on jobs for ${escapeHTML(name)}, in place of your own. You can still type any item or fail reason. Your own come back on your other jobs.`}</p>
        ${b.role === 'owner' ? '<button class="btn-primary" id="kit-share" data-action="kit-share">Share from my own…</button>' : ''}
      </div>
      ${only && only !== 'qp' ? '' : section('Quick Pick presets', kit.presets, own, 'Add preset', 'p')}
      ${only && only !== 'fails' ? '' : section('Fail reasons', kit.fails ? [kit.fails] : [], own, kit.fails ? '' : 'Add fail reasons', 'f')}
      ${only && only !== 'multi' ? '' : section('Multi Pick', kit.multi, own, kit.multi.length < MULTIPICK_MAX_SLOTS ? 'Add multi-pick' : '', 'm')}
      ${_kitEditHTML(org)}
      ${_kitShareHTML(org)}
    </div>`;
}

// ---- the add / edit sheet ------------------------------------------------------------
// `rev`: the count of changes this edit began from — the cloud writes nothing over a
// newer one. `theirs`: that newer one, when the cloud sent it back.
function _kitDraft(r) {
  const d = { id: r.id, k: r.k, rev: r.r, name: r.n, items: '', rows: null, qp: '', theirs: null, busy: false };
  if (r.k === 'f') d.rows = r.d.reasons.map(x => ({ r: x, t: r.d.tags[x] || READING_FAIL_TAG_DEFAULT }));
  else d.items = r.d.items.join(r.k === 'p' ? '\n' : ', ');
  if (r.d.qp) d.qp = String(r.d.qp);
  return d;
}

function kitAdd(k) {
  const org = _kitUI().org;
  if (!kitMayManage(org) || ['p', 'f', 'm'].indexOf(k) === -1) return;
  _kitUI().edit = { id: '', k, rev: null, name: '', items: '', rows: k === 'f' ? [] : null, qp: '', theirs: null, busy: false };
  render();
}

function kitEdit(id) {
  const org = _kitUI().org, rec = _kitMine();
  const r = rec && kitMayManage(org) ? rec.rows.find(x => x.o === org && x.id === id) : null;
  if (!r) return;
  _kitUI().edit = _kitDraft(r);
  render();
}

function kitEditClose() { _kitUI().edit = null; render(); }
function kitField(key, v) { const d = _kitUI().edit; if (d && ['name', 'items', 'qp'].indexOf(key) !== -1) d[key] = String(v == null ? '' : v); }
// One of the six fail-reason rows: its words, or what it asks for.
function kitReasonField(i, key, v) {
  const d = _kitUI().edit, n = Number(i);
  if (!d || !d.rows || !Number.isInteger(n) || n < 0 || n >= KIT_REASONS) return;
  while (d.rows.length <= n) d.rows.push({ r: '', t: READING_FAIL_TAG_DEFAULT });
  d.rows[n][key === 't' ? 't' : 'r'] = String(v == null ? '' : v);
}

const _KIT_TITLES = { p: ['Add preset', 'Edit preset'], f: ['Add fail reasons', 'Edit fail reasons'], m: ['Add multi-pick', 'Edit multi-pick'] };

function _kitTheirsHTML(d) {
  const r = d.theirs;
  if (!r) return '';
  const day = _bizDay(r.a), what = r.k === 'f' ? r.d.reasons.join(' · ') : (r.n ? r.n + ': ' : '') + r.d.items.join(' · ');
  return `
        <div class="info-card kit-theirs" id="kit-theirs" role="alert">
          <p><strong>${escapeHTML(r.b || 'Someone else')} changed this${day ? ' on ' + escapeHTML(day) : ''}, after you opened it.</strong></p>
          <p class="muted">Theirs: ${escapeHTML(what)}</p>
          <button class="link-btn" data-action="kit-theirs">Use theirs instead</button>
        </div>`;
}

function _kitEditHTML(org) {
  const d = _kitUI().edit;
  if (!d) return '';
  const title = _KIT_TITLES[d.k][d.id ? 1 : 0];
  const go = d.theirs ? 'Save mine over theirs' : title.split(' ')[0] === 'Add' ? 'Add' : 'Save';
  let fields = '';
  if (d.k === 'f') {
    const words = { visual: 'None', earth: 'Earth', insulation: 'Insulation', leakage: 'Leakage' };
    for (let i = 0; i < KIT_REASONS; i++) {
      const x = d.rows[i] || { r: '', t: READING_FAIL_TAG_DEFAULT };
      fields += `
          <div class="kit-reason-row">
            <input class="input" aria-label="Fail reason ${i + 1}" data-input-action="kit-reason" data-arg="${i}" maxlength="${KIT_WORD_MAX}" value="${escapeHTML(x.r)}" autocomplete="off">
            <select class="sort-select" aria-label="Reading for fail reason ${i + 1}" data-change-action="kit-reason-tag" data-arg="${i}">
              ${READING_FAIL_TAGS.map(t => `<option value="${escapeHTML(t)}"${t === x.t ? ' selected' : ''}>${escapeHTML(words[t] || t)}</option>`).join('')}
            </select>
          </div>`;
    }
    fields = `<p class="muted" style="margin:0 0 10px">Up to ${KIT_REASONS}. The reading is the box shown after that fail, for anyone with Test Readings on.</p>${fields}`;
  } else {
    const p = d.k === 'p';
    fields = `
        <label class="label" for="kit-name">Name${p ? '' : ' <span class="hint">(optional)</span>'}</label>
        <input class="input" id="kit-name" data-input-action="kit-name" maxlength="${p ? KIT_NAME_MAX : 40}" value="${escapeHTML(d.name)}" placeholder="${p ? 'e.g. Workshop, Office' : 'e.g. Desk PC setup'}" autocomplete="off">
        <label class="label" for="kit-items" style="margin-top:12px">Items <span class="hint">${p ? `(one per line, up to ${KIT_PRESET_ITEMS})` : '(in order, separated by commas)'}</span></label>
        <textarea class="textarea" id="kit-items" data-input-action="kit-items" rows="${p ? 7 : 3}" placeholder="${p ? '' : 'Lead, AC Adapter, Lead, PC'}">${escapeHTML(d.items)}</textarea>
        ${p ? '' : `
        <label class="label" for="kit-qp" style="margin-top:12px">On the Quick Pick buttons</label>
        <select class="input" id="kit-qp" data-change-action="kit-qp">
          ${[['', 'Not on Quick Pick'], ['1', 'Slot 1 — bottom right'], ['2', 'Slot 2 — bottom middle'], ['3', 'Slot 3 — bottom left']]
    .map(([v, label]) => `<option value="${v}"${d.qp === v ? ' selected' : ''}>${label}</option>`).join('')}
        </select>`}`;
  }
  return `
      <div class="modal-backdrop" data-action="kit-cancel" style="z-index:300"></div>
      <div class="bulk-sheet" id="kit-sheet" style="z-index:301" role="dialog" aria-label="${title}">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">${title}</h3>
          <button class="fail-close-btn" data-action="kit-cancel" aria-label="Cancel">×</button>
        </div>
        <div class="sheet-scroll" id="kit-fields">
        ${_kitTheirsHTML(d)}
        ${fields}
        </div>
        <button class="btn-primary sheet-pin" id="kit-save" data-action="kit-save" style="margin-top:14px">${go}</button>
      </div>`;
}

// What the sheet holds, for the cloud — or the words to say why it can't go. Nothing
// is ever cut quietly: too many is said.
function _kitPayload(d) {
  const name = _kitWord(d.name, KIT_NAME_MAX);
  if (d.k === 'f') {
    const reasons = _kitWords(d.rows.map(x => x.r), KIT_REASONS, true), tags = {};
    if (!reasons.length) return { why: 'Enter at least one fail reason' };
    d.rows.forEach((x) => {
      const hit = reasons.find(r => _kitKeyOf(r) === _kitKeyOf(x.r));
      if (hit && !Object.prototype.hasOwnProperty.call(tags, hit)) tags[hit] = x.t;
    });
    return { kind: 'fails', name: '', doc: { reasons, tags } };
  }
  if (d.k === 'p') {
    if (!name) return { why: 'Give the preset a name' };
    const items = _kitWords(d.items.split('\n'), 1000, true);
    if (!items.length) return { why: 'Enter at least one item' };
    if (items.length > KIT_PRESET_ITEMS) return { why: `A preset holds ${KIT_PRESET_ITEMS} items — take ${items.length - KIT_PRESET_ITEMS} off` };
    return { kind: 'preset', name, doc: { items } };
  }
  const items = _kitWords(d.items.split(','), 1000, false);
  if (!items.length) return { why: 'Enter at least one item' };
  if (items.length > 40) return { why: 'A multi-pick holds 40 items — take some off' };
  return { kind: 'multi', name, doc: d.qp ? { items, qp: Number(d.qp) } : { items } };
}

// ⚠ The sheet stays until the cloud has answered: a refusal leaves what was typed.
function kitSave() {
  const ui = _kitUI(), d = ui.edit, org = ui.org;
  if (!d || d.busy) return Promise.resolve(false);
  const p = _kitPayload(d);
  if (p.why) { showToast(p.why); return Promise.resolve(false); }
  d.busy = true;
  return _bizCall('kit_save', { o: org, entry: d.id || null, kind: p.kind, name: p.name, doc: p.doc, was: d.rev }, _KIT_NEED).then((r) => {
    d.busy = false;
    if (r === null || ui.edit !== d) return false;
    if (r.changed === true) {
      const row = _kitRow(r.row);
      if (!row) { showToast('That didn’t go through — try again.'); return false; }
      // Somebody else got there first: theirs is shown, and Save now means over it.
      d.theirs = row; d.id = row.id; d.rev = row.r;
      render();
      return false;
    }
    ui.edit = null;
    render();
    showToast(`Saved for everyone in ${businessLabel(_kitBiz(org))}`);
    return kitRefresh().then(() => true);
  });
}

function kitUseTheirs() {
  const ui = _kitUI();
  if (!ui.edit || !ui.edit.theirs) return;
  ui.edit = null;
  render();
  kitRefresh();
}

function kitUsual(id) {
  const org = _kitUI().org;
  if (!kitMayManage(org)) return Promise.resolve(false);
  return _bizCall('kit_usual', { o: org, entry: id }, _KIT_NEED).then((r) => (r === null ? false : kitRefresh().then(() => true)));
}

function kitRemove(id) {
  const org = _kitUI().org, kit = kitOf(org);
  if (!kit || !kitMayManage(org)) return;
  const r = kit.presets.concat(kit.fails || [], kit.multi).find(x => x.id === id);
  if (!r) return;
  const what = { p: 'preset', f: 'fail reasons', m: 'multi-pick' }[r.k];
  const last = r.k === 'f' || (r.k === 'p' ? kit.presets : kit.multi).length === 1;
  openConfirmSheet({
    title: `Remove ${what}?`,
    message: `${r.k === 'f' ? 'The shared fail reasons come' : `“${r.n || r.d.items.join(' · ')}” comes`} off ${businessLabel(_kitBiz(org))}’s shared setup for everyone. ${last ? 'Everyone goes back to their own. ' : ''}Jobs already tested don’t change. This can’t be undone.`,
    confirmLabel: 'Remove',
    onConfirm: () => _bizCall('kit_remove', { o: org, entry: id }, _KIT_NEED)
      .then((x) => { if (x === null) return false; showToast('Removed'); return kitRefresh(); }),
  });
}

// ---- 4A: the Owner ticks which of their own to share ------------------------------------
function kitShareOpen() {
  const b = _kitBiz(_kitUI().org);
  if (!b || b.role !== 'owner') return;
  _kitUI().share = { picked: {} };   // nothing ticked to begin with
  render();
}
function kitShareClose() { _kitUI().share = null; render(); }

// My own, in the order they go: the preset in use first — the first shared is the
// business's usual. `there`: the business has it already, so it can't be ticked.
function kitShareRows(org) {
  const kit = kitOf(org) || { presets: [], fails: null, multi: [] };
  const mine = (state.itemPresets || []).slice().sort((a, b) => (b.id === state.activePresetId) - (a.id === state.activePresetId));
  const rows = mine.filter(p => _kitWords(p.items, 1, false).length && _kitWord(p.name)).map(p => ({
    key: 'p:' + p.id, kind: 'preset', name: _kitWord(p.name, KIT_NAME_MAX), sub: p.items.join(' · '), doc: { items: p.items.slice() },
    there: kit.presets.some(x => _kitKeyOf(x.n) === _kitKeyOf(_kitWord(p.name, KIT_NAME_MAX))),
  }));
  const reasons = (state.failReasons || []).slice(), tags = {};
  reasons.forEach((r) => { tags[r] = readingTagForReason(r); });
  if (reasons.length) rows.push({ key: 'f', kind: 'fails', name: 'Fail reasons', sub: reasons.join(' · '), doc: { reasons, tags }, there: !!kit.fails });
  activeMultiPickSlots().forEach((s, i) => rows.push({
    key: 'm:' + i, kind: 'multi', name: s.name || '', sub: s.items.join(' · '), doc: Object.assign({ items: s.items.slice() }, s.qp ? { qp: s.qp } : {}),
    there: kit.multi.some(x => x.d.items.join('\n') === _kitWords(s.items, 40, false).join('\n')),
  }));
  return rows;
}

function _kitShareWords(n) { return n ? `Share ${_kitPlural(n, 'thing')}` : 'Tick what to share'; }

function _kitShareHTML(org) {
  const sh = _kitUI().share;
  if (!sh) return '';
  const rows = kitShareRows(org), n = rows.filter(r => !r.there && sh.picked[r.key]).length;
  const group = { preset: 'Quick Pick preset', fails: '', multi: 'Multi-pick' };
  const under = (r) => [group[r.kind], r.name ? r.sub : '', r.there ? 'already shared' : ''].filter(Boolean).join(' · ');
  return `
      <div class="modal-backdrop" data-action="kit-share-cancel" style="z-index:300"></div>
      <div class="bulk-sheet" id="kit-share-sheet" style="z-index:301" role="dialog" aria-label="Share your setup">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">Share your setup</h3>
          <button class="fail-close-btn" data-action="kit-share-cancel" aria-label="Cancel">×</button>
        </div>
        <p class="muted" style="margin:0 0 10px">A copy of what you tick goes to ${escapeHTML(businessLabel(_kitBiz(org)))}. Everyone sees it on that business’s jobs, in place of their own. Yours stays as it is.</p>
        <div class="places-share-list sheet-scroll" id="kit-share-list">
          ${rows.map(r => `
          <label class="places-share-row">
            <input type="checkbox" data-change-action="kit-share-tick" data-arg="${escapeHTML(r.key)}"${r.there ? ' disabled' : ''}${!r.there && sh.picked[r.key] ? ' checked' : ''}>
            <span class="places-share-text"><span class="places-share-name">${escapeHTML(r.name || r.sub)}</span>
            <span class="muted">${escapeHTML(under(r))}</span></span>
          </label>`).join('')}
        </div>
        <button class="btn-primary sheet-pin" id="kit-share-go" data-action="kit-share-go" style="margin-top:12px"${n ? '' : ' disabled'}>${_kitShareWords(n)}</button>
      </div>`;
}

// In place: a render would jump the list back to its top.
function kitShareTick(key, on) {
  const sh = _kitUI().share;
  if (!sh) return;
  if (on) sh.picked[key] = true; else delete sh.picked[key];
  const n = Object.keys(sh.picked).length, go = document.getElementById('kit-share-go');
  if (go) { go.disabled = !n; go.textContent = _kitShareWords(n); }
}

function kitShareGo() {
  const ui = _kitUI(), sh = ui.share, org = ui.org;
  if (!sh || sh.busy) return Promise.resolve(false);
  const list = kitShareRows(org).filter(r => !r.there && sh.picked[r.key]).map(r => ({ kind: r.kind, name: r.name, doc: r.doc }));
  if (!list.length) return Promise.resolve(false);
  sh.busy = true;
  return _bizCall('kit_share', { o: org, list }, 'You need a signal to share your setup.').then((r) => {
    sh.busy = false;
    if (r === null) return false;
    ui.share = null;
    render();
    showToast(`Shared with ${businessLabel(_kitBiz(org))}`);
    return kitRefresh().then(() => true);
  });
}

// The database's refusals in plain words (business.js businessTeamError). '' = not
// ours — who may and a plan that has ended are V176's gate, said by places.js.
function kitErrorWords(t) {
  const s = String(t || '');
  if (/(kit_save|kit_usual|kit_remove|kit_share|business_kit)/.test(s) && /PGRST202|Could not find the function|does not exist/i.test(s)) return KIT_UPDATE_WORDS;
  if (/patgo_kit_same/.test(s)) return 'There’s already a shared preset with that name.';
  if (/patgo_kit_gone/.test(s)) return 'That’s no longer in the shared setup — someone may have removed it.';
  if (/patgo_kit_full/.test(s)) return 'There’s no room for another (30 presets, 6 multi-picks). Remove one first.';
  if (/patgo_kit_/.test(s)) return 'That didn’t go through — check it and try again.';
  return '';
}
