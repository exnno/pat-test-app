/*!
 * PATGo PWA
 * V189 (December 2026) · Tidy your sites, and the cloud's due list
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== PATGo PWA — V189 — Tidy your sites, and the cloud's due list ==============
//
// Round R98 (Peter, 21 Dec: 1A–6A), the spine the retest planner (V190) hangs on.
//
// OPTIONAL subsystem (MAP rule 6): every caller is typeof-guarded and nothing here can
// stop the app starting. Without it there is no Tidy button and no due line.
//
//   3A  near-matches, found here on the list the phone already holds: two clients, or two
//       sites under the same client, whose names match once punctuation and words like
//       Ltd / The / & / and are set aside; or are one or two letters apart (names of 6+
//       letters, and the same numbers); or where one name contains the other ("Main" /
//       "Main Building").
//       Names differing only in capitals or spacing are already one (25A) — shown here
//       too when an old list holds both.
//   4A  who tidies: the Owner, a Team leader or the Office for a business's list
//       (places.js); anyone for their own list (a sole trader's is their business's).
//   5A  a merge changes the LIST only. The name picked stays; what the place kept hasn't
//       got is filled from the other; where both have one, the person picks. A job is
//       never written to: the name merged away is kept on the place that stays (aka —
//       clients.js withPlaceLinks / the database's business_places.aka, 2A).
//   6A  one line on Settings → Clients: "Due for retest: N overdue · N this month", read
//       from the cloud (retest_due) when the page opens. V190 turns it into the planner.
//
// Your own list is merged here on the phone (records, synced as ever — works with no
// signal); a business's list in the cloud (places_merge / places_apart — needs one).
// Nothing is kept on the phone by this file: the due line lives in memory only.

const TIDY_SKIP_WORDS = ['ltd', 'limited', 'the', 'and', 'plc', 'llp', 'co', 'company'];
const TIDY_MAX_PAIRS = 60;
const TIDY_DUE_FRESH_MS = 5 * 60 * 1000;

let _tidyDue = {};      // org → { at, busy, data, failed }

// ---- 3A: near-matches ----------------------------------------------------------------
// A name with its punctuation and the small words set aside: "The Acme Co. Ltd" → "acme".
function tidyLoose(v) {
  const words = String(v == null ? '' : v).toLowerCase().replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  const kept = words.filter(w => TIDY_SKIP_WORDS.indexOf(w) === -1);
  return (kept.length ? kept : words).join(' ');
}

// Letters apart, stopping early past `most` (only "one or two" matters).
function _tidyApart(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let prev = [];
  for (let j = 0; j <= b.length; j++) prev.push(j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < low) low = v;
    }
    if (low > most) return most + 1;
    prev = cur;
  }
  return prev[b.length];
}

function tidyNear(a, b) {
  if (placeNameKey(a) === placeNameKey(b)) return !!placeNameKey(a);   // 25A: capitals, spacing
  const x = tidyLoose(a), y = tidyLoose(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const short = x.length <= y.length ? x : y, long = short === x ? y : x;
  // a typo — but never across numbers: "Unit 1" and "Unit 2" are different places
  const digits = (t) => t.replace(/[^0-9]+/g, ' ').trim();
  if (short.length >= 6 && digits(x) === digits(y) && _tidyApart(x, y, 2) <= 2) return true;
  // one name contains the other, as whole words ("Main" / "Main Building")
  return short.length >= 3 && (' ' + long + ' ').indexOf(' ' + short + ' ') !== -1;
}

// The pairs worth asking about in one list: clients, then sites under the same client.
// Never a place still waiting to reach the cloud, nor two kept apart (25A).
function tidyPairs(list) {
  const out = [];
  const apart = (a, b) => (Array.isArray(a.apart) && a.apart.indexOf(b.id) !== -1) || (Array.isArray(b.apart) && b.apart.indexOf(a.id) !== -1);
  const scan = (rows, kind, clientName) => {
    const live = rows.filter(r => r && !r.waiting);
    for (let i = 0; i < live.length && out.length < TIDY_MAX_PAIRS; i++) {
      for (let j = i + 1; j < live.length && out.length < TIDY_MAX_PAIRS; j++) {
        if (!apart(live[i], live[j]) && tidyNear(live[i].name, live[j].name)) out.push({ kind, a: live[i], b: live[j], client: clientName || '' });
      }
    }
  };
  scan(list.clients, 'c', '');
  const byClient = {};
  list.sites.forEach(s => { (byClient[s.clientId || ''] = byClient[s.clientId || ''] || []).push(s); });
  Object.keys(byClient).forEach(cid => {
    const c = cid ? list.clients.find(x => x.id === cid) : null;
    if (cid && !c) return;
    scan(byClient[cid], 's', c ? c.name : '');
  });
  return out;
}

// ---- whose list ------------------------------------------------------------------------
// '' = my own list; else a business whose shared list this is.
function _tidyList(org) {
  if (!org) return { clients: state.clients || [], sites: state.sites || [] };
  return (typeof placesOf === 'function') ? placesOf(org) : { clients: [], sites: [] };
}
function tidyMay(org) {
  if (!org) return true;
  return typeof placesMayManage === 'function' && placesMayManage(org);
}
function tidyPairsFor(org) { return tidyMay(org) ? tidyPairs(_tidyList(org)) : []; }

function _tidyUI() {
  if (!state.tidy || typeof state.tidy !== 'object') state.tidy = { org: null, pick: null, busy: false };
  return state.tidy;
}
function tidyOpen(org) {
  const ui = _tidyUI();
  ui.org = org || ''; ui.pick = null; ui.busy = false;
  render();
}
function tidyClose() { const ui = _tidyUI(); ui.org = null; ui.pick = null; ui.busy = false; render(); }
function tidyIsOpen() { return !!state.tidy && state.tidy.org !== null && state.tidy.org !== undefined; }

function _tidyFind(org, ids) {
  const [a, b] = String(ids || '').split('|');
  return tidyPairsFor(org).find(p => p.a.id === a && p.b.id === b) || null;
}

// ---- 5A: what the two have that differs -------------------------------------------------
function _tidyContact(x) { return [x.contactName || x.cn, x.contactPhone || x.cp, x.contactEmail || x.ce].filter(Boolean).join(' · '); }
function _tidyNotes(x) { return String(x.notes || ''); }
function _tidyRegular(x) { return x.regular === true ? 'Repeat site' + (cleanEvery(x.every) ? ', every ' + cleanEvery(x.every) + ' months' : '') : ''; }

// The choices worth asking: only where BOTH have one and they differ.
function tidyChoices(p) {
  const out = [];
  const ca = _tidyContact(p.a), cb = _tidyContact(p.b);
  if (ca && cb && ca !== cb) out.push({ key: 'contact', label: p.kind === 's' ? 'Site contact' : 'Contact', a: ca, b: cb });
  if (p.kind === 's') {
    const na = _tidyNotes(p.a), nb = _tidyNotes(p.b);
    if (na && nb && na !== nb) out.push({ key: 'notes', label: 'Site notes', a: na, b: nb, both: true });
    const ra = _tidyRegular(p.a), rb = _tidyRegular(p.b);
    if (ra && rb && ra !== rb) out.push({ key: 'regular', label: 'Retest period', a: ra, b: rb });
  }
  return out;
}

function tidyMergeStart(ids) {
  const ui = _tidyUI(), p = _tidyFind(ui.org, ids);
  if (!p) return;
  const take = {};
  tidyChoices(p).forEach(c => { take[c.key] = c.both ? 'both' : 'a'; });
  ui.pick = { ids, name: 'a', take };
  render();
}
function tidyBack() { const ui = _tidyUI(); ui.pick = null; render(); }
function tidyPickName(w) { const ui = _tidyUI(); if (ui.pick && (w === 'a' || w === 'b')) { ui.pick.name = w; render(); } }
function tidyPickTake(arg) {
  const ui = _tidyUI(), [key, w] = String(arg || '').split(':');
  if (ui.pick && ui.pick.take && key in ui.pick.take && ['a', 'b', 'both'].indexOf(w) !== -1) { ui.pick.take[key] = w; render(); }
}

// ---- merging your own list (records — synced as ever) -------------------------------------
// `keep` takes in `gone`: details it hasn't got, the groups in `take` ('b' = gone's;
// notes 'both' = kept together), and every name `gone` went by. Then `gone` goes —
// a tombstone, as any removal (v78). A Regular tick is never lost.
function _tidyFoldOwn(keep, gone, take, name, isSite) {
  const k = placeDetailsOf(keep), g = placeDetailsOf(gone), t = take || {};
  const d = { cn: k.cn, cp: k.cp, ce: k.ce, r: k.r, e: k.e };
  if (t.contact === 'b' && (g.cn || g.cp || g.ce)) { d.cn = g.cn; d.cp = g.cp; d.ce = g.ce; }
  else { d.cn = d.cn || g.cn; d.cp = d.cp || g.cp; d.ce = d.ce || g.ce; }
  if (g.r && (!k.r || t.regular === 'b')) { d.r = true; d.e = g.e; }
  if (k.x || g.x) d.x = k.x || g.x;   // V200: the one that stays says; else the other
  withPlaceDetails(keep, placeDetailsLong(d), isSite);
  if (isSite) {
    const kn = siteNotesOf(keep), gn = siteNotesOf(gone);
    if (gn && (!kn || t.notes === 'b')) withSiteNotes(keep, gn);
    else if (gn && kn && kn !== gn && t.notes !== 'a') withSiteNotes(keep, kn + '\n\n' + gn);
  }
  const oldName = keep.name;
  keep.name = String(name || keep.name).trim() || keep.name;
  withPlaceLinks(keep, {
    aka: [].concat(keep.aka || [], gone.aka || [], [placeNameKey(oldName), placeNameKey(gone.name)]),
    apart: [].concat(keep.apart || [], gone.apart || []).filter(id => id !== gone.id),
    under: [].concat(keep.under || [], gone.under || []),   // V217
  });
  recordTombstone(isSite ? 'site' : 'client', gone.id);
}

function tidyMergeOwn(p, nameWhich, take) {
  const keep = p.kind === 'c' ? clientById(p.a.id) : siteById(p.a.id);
  const gone = p.kind === 'c' ? clientById(p.b.id) : siteById(p.b.id);
  if (!keep || !gone || keep === gone) return false;
  const name = nameWhich === 'b' ? gone.name : keep.name;
  if (p.kind === 'c') {
    // Its sites go with it; one with the same name as a site already there joins it.
    state.sites.filter(s => s.clientId === gone.id).forEach(s => {
      const there = state.sites.find(x => x.clientId === keep.id && x !== s
        && (placeNamed(x, placeNameKey(s.name)) || placeNamed(s, placeNameKey(x.name))));
      if (there) { _tidyFoldOwn(there, s, {}, there.name, true); state.sites = state.sites.filter(x => x !== s); }
      else s.clientId = keep.id;
    });
    _tidyFoldOwn(keep, gone, take, name, false);
    state.clients = state.clients.filter(c => c !== gone);
    if (state.clientsPage) state.clientsPage.expandedClientId = keep.id;
  } else {
    _tidyFoldOwn(keep, gone, take, name, true);
    state.sites = state.sites.filter(s => s !== gone);
  }
  save();
  return true;
}

function tidyApartOwn(p) {
  const list = p.kind === 'c' ? state.clients : state.sites;
  const a = list.find(x => x.id === p.a.id), b = list.find(x => x.id === p.b.id);
  if (!a || !b) return false;
  withPlaceLinks(a, { aka: a.aka, apart: [].concat(a.apart || [], [b.id]) });
  withPlaceLinks(b, { aka: b.aka, apart: [].concat(b.apart || [], [a.id]) });
  save();
  return true;
}

// ---- the buttons ----------------------------------------------------------------------------
const TIDY_NEED_SIGNAL = 'You need a signal to tidy the shared list.';

function tidyMergeGo() {
  const ui = _tidyUI(), org = ui.org, pk = ui.pick;
  if (!pk || ui.busy) return Promise.resolve(false);
  const p = _tidyFind(org, pk.ids);
  if (!p) { ui.pick = null; render(); return Promise.resolve(false); }
  if (!org) {
    tidyMergeOwn(p, pk.name, pk.take);
    ui.pick = null; render(); showToast('Merged');
    return Promise.resolve(true);
  }
  const take = [];
  Object.keys(pk.take || {}).forEach(k => {
    if (pk.take[k] === 'b') take.push(k);
    else if (k === 'notes' && pk.take[k] === 'both') take.push('both-notes');
  });
  ui.busy = true; render();
  return _bizCall('places_merge', { o: org, keep: p.a.id, gone: p.b.id, name: pk.name === 'b' ? p.b.name : p.a.name, take }, TIDY_NEED_SIGNAL).then((r) => {
    ui.busy = false;
    if (r === null) { render(); return false; }
    ui.pick = null;
    return placesRefresh().then(() => { render(); showToast('Merged'); return true; });
  });
}

function tidyApart(ids) {
  const ui = _tidyUI(), org = ui.org, p = _tidyFind(org, ids);
  if (!p || ui.busy) return Promise.resolve(false);
  if (!org) { tidyApartOwn(p); render(); showToast('Kept apart'); return Promise.resolve(true); }
  ui.busy = true; render();
  return _bizCall('places_apart', { o: org, a: p.a.id, b: p.b.id }, TIDY_NEED_SIGNAL).then((r) => {
    ui.busy = false;
    if (r === null) { render(); return false; }
    return placesRefresh().then(() => { render(); showToast('Kept apart'); return true; });
  });
}

// ---- markup -------------------------------------------------------------------------------
// The section on Settings → Clients: the due line (6A) and the Tidy button (when needed).
function tidySectionHTML(org) {
  const due = tidyDueLine(org);
  const n = tidyPairsFor(org).length;
  if (!due && !n) return '';
  return `
      <div class="settings-section" id="tidy-section">
        ${due ? `<p class="muted tidy-due" id="tidy-due" style="margin:0${n ? ' 0 10px' : ''}">${escapeHTML(due)}</p>` : ''}
        ${due && typeof retestsMay === 'function' && retestsMay() ? `<button class="pm-look-link" id="tidy-retests" data-action="retests-open" style="margin:0 0 10px">${icon('bell')} Open Retests</button>` : ''}
        ${n ? `<button class="btn-secondary" id="tidy-open" data-action="tidy-open" data-arg="${escapeHTML(org || '')}" style="width:100%">Tidy your sites (${n})</button>` : ''}
      </div>`;
}

function _tidyPairHTML(p) {
  const ids = escapeHTML(p.a.id + '|' + p.b.id);
  const what = p.kind === 'c' ? 'Client' : (p.client ? 'Site · ' + p.client : 'Site · no client');
  return `
          <div class="tidy-pair">
            <div class="tidy-pair-what muted">${escapeHTML(what)}</div>
            <div class="tidy-pair-names"><span>${escapeHTML(p.a.name)}</span><span class="muted">and</span><span>${escapeHTML(p.b.name)}</span></div>
            <div class="tidy-pair-actions">
              <button class="btn-secondary" data-action="tidy-merge" data-arg="${ids}">Merge</button>
              <button class="link-btn" data-action="tidy-apart" data-arg="${ids}">Keep apart</button>
            </div>
          </div>`;
}

function _tidyChoiceHTML(label, options, on, action) {
  return `
          <div class="tidy-choice">
            <div class="label">${escapeHTML(label)}</div>
            ${options.map(o => `<button class="tidy-opt${o.v === on ? ' on' : ''}" data-action="${action}" data-arg="${escapeHTML(o.arg)}" aria-pressed="${o.v === on}">${escapeHTML(o.text)}</button>`).join('')}
          </div>`;
}

function _tidyMergeHTML(p, pk) {
  const clip = (t) => { const s = String(t).replace(/\s+/g, ' '); return s.length > 70 ? s.slice(0, 69) + '…' : s; };
  const names = _tidyChoiceHTML('Name to keep', [{ v: 'a', arg: 'a', text: p.a.name }, { v: 'b', arg: 'b', text: p.b.name }], pk.name, 'tidy-name');
  const choices = tidyChoices(p).map(c => {
    const opts = [{ v: 'a', arg: c.key + ':a', text: clip(c.a) }, { v: 'b', arg: c.key + ':b', text: clip(c.b) }];
    if (c.both) opts.push({ v: 'both', arg: c.key + ':both', text: 'Keep both' });
    return _tidyChoiceHTML(c.label, opts, pk.take[c.key], 'tidy-take');
  }).join('');
  const goes = p.kind === 'c' ? ' Its sites come too; a site with the same name joins up.' : '';
  return `
        <div class="sheet-scroll" id="tidy-merge">
          <p class="muted" style="margin:0 0 10px">One ${p.kind === 'c' ? 'client' : 'site'} from “${escapeHTML(p.a.name)}” and “${escapeHTML(p.b.name)}”.${goes} Jobs keep what they say — both names find it from now on.</p>
          ${names}${choices}
        </div>
        <button class="btn-primary" id="tidy-go" data-action="tidy-go" style="margin-top:14px"${_tidyUI().busy ? ' disabled' : ''}>${_tidyUI().busy ? 'Merging…' : 'Merge'}</button>
        <button class="link-btn" data-action="tidy-back" style="margin-top:8px;width:100%">Back</button>`;
}

function tidySheetHTML(org) {
  const ui = _tidyUI();
  if (!tidyIsOpen() || (ui.org || '') !== (org || '')) return '';
  const pairs = tidyPairsFor(org);
  const p = ui.pick ? _tidyFind(org, ui.pick.ids) : null;
  const body = p ? _tidyMergeHTML(p, ui.pick) : (pairs.length ? `
        <p class="muted" style="margin:0 0 10px">These look like the same place typed two ways. Merge them, or keep them apart. Jobs never change.</p>
        <div class="sheet-scroll" id="tidy-list">${pairs.map(_tidyPairHTML).join('')}</div>` : `
        <p class="muted" id="tidy-done" style="margin:0">All tidy — nothing looks doubled up.</p>`);
  return `
      <div class="modal-backdrop" data-action="tidy-close" style="z-index:300"></div>
      <div class="bulk-sheet" id="tidy-sheet" style="z-index:301" role="dialog" aria-label="Tidy your sites">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">Tidy your sites</h3>
          <button class="fail-close-btn" data-action="tidy-close" aria-label="Close">×</button>
        </div>
        ${body}
      </div>`;
}

// ---- 6A: the cloud's due list, as one line --------------------------------------------------
// Whose due list this page shows: a business's shared page → that business, for the
// Owner, a Team leader or the Office; my own page → the business I own, while it has
// no shared list (a business of one's list IS its Owner's own — V188 27A).
function tidyDueOrg(org) {
  if (typeof _bizUid !== 'function' || !_bizUid() || typeof businessList !== 'function') return '';
  if (org) return tidyMay(org) ? org : '';
  const on = (id) => typeof placesOn === 'function' && placesOn(id);
  const mine = businessList().find(b => b.role === 'owner' && !on(b.id));
  return mine ? mine.id : '';
}

// The counts: Regular sites overdue / due this month, and past customers (not Regular)
// due by now (R97 12A). A site with a newer job, or one given out, is in hand (3A).
function tidyDueCounts(data) {
  const out = { overdue: 0, month: 0, past: 0 };
  if (!data || !Array.isArray(data.rows) || typeof data.month !== 'string') return out;
  data.rows.forEach(r => {
    if (!r || r.next || typeof r.due !== 'string') return;
    if (r.r === true) { if (r.due < data.month) out.overdue++; else if (r.due === data.month) out.month++; }
    else if (r.due <= data.month) out.past++;
  });
  return out;
}

// V195: the same read as rows by site id, for the wide page. null = not known (yet, or not theirs to know).
function tidyDueBySite(org) {
  const o = tidyDueOrg(org), d = o ? _tidyDue[o] : null;
  if (!o || !d || !d.data || !Array.isArray(d.data.rows)) return null;
  return { month: String(d.data.month || ''), by: new Map(d.data.rows.filter(r => r && typeof r === 'object').map(r => [String(r.id), r])) };
}

function tidyDueLine(org) {
  const o = tidyDueOrg(org);
  if (!o) return '';
  const d = _tidyDue[o];
  if (!d || (!d.busy && Date.now() - d.at > TIDY_DUE_FRESH_MS)) tidyDueKick(o);
  if (!d || !d.data) return (d && d.failed) ? '' : 'Checking retests…';
  const n = tidyDueCounts(d.data);
  const p = (k, one) => k + ' ' + one + (k === 1 ? '' : 's');
  const head = (n.overdue || n.month) ? `Due for retest: ${n.overdue} overdue · ${n.month} this month` : 'No repeat sites due for retest';
  return head + (n.past ? ` · ${p(n.past, 'past customer')} due` : '');
}

// One small read (never kept on the phone). A failure shows nothing — the page is as before.
function tidyDueKick(o) {
  const cur = _tidyDue[o];
  if (cur && cur.busy) return;
  _tidyDue[o] = { at: Date.now(), busy: true, data: cur ? cur.data : null, failed: false };
  setTimeout(() => {
    Promise.resolve(typeof _bizClient === 'function' ? _bizClient() : null)
      .then((c) => c ? c.rpc('retest_due', { o }) : null)
      .then((res) => {
        const ok = res && !res.error && res.data && typeof res.data === 'object';
        _tidyDue[o] = { at: Date.now(), busy: false, data: ok ? res.data : (cur ? cur.data : null), failed: !ok };
      })
      .catch(() => { _tidyDue[o] = { at: Date.now(), busy: false, data: cur ? cur.data : null, failed: true }; })
      .then(() => _tidyDueRepaint());
  }, 0);
}

// The line in place — never a render under an open sheet (MAP rule 3).
function _tidyDueRepaint() {
  if (state.view !== 'settingsClients' || typeof document === 'undefined') return;
  if (typeof placesWidePaint === 'function' && placesWidePaint()) return;   // V195: the table, never an open sheet
  const org = (typeof placesScope === 'function') ? placesScope() : '';
  const line = tidyDueLine(org);
  const el = document.getElementById('tidy-due');
  if (el) { if (line) el.textContent = line; else el.remove(); return; }
  if (!line) return;
  const cp = state.clientsPage || {};
  const open = tidyIsOpen() || (cp.clientDialog && cp.clientDialog.mode) || (cp.siteDialog && cp.siteDialog.mode)
    || (cp.assignDialog && cp.assignDialog.siteId) || (state.placesUI && (state.placesUI.dialog || state.placesUI.share));
  if (!open) render();
}
