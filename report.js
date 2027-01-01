/*!
 * PATGo PWA — report.js (PDF reports)
 * v30 (June 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 *
 * V30: builds a one-session "Portable Appliance Test Report" PDF using the
 * vendored jsPDF + jspdf-autotable (both MIT — see THIRD-PARTY-LICENSES.txt).
 * Register-tier report (Q1=A): Asset ID / Description / Location / Result per
 * item, plus header branding, totals, optional instrument/calibration/retest,
 * and a declaration line. NO measured readings yet — the table is built from a
 * COLUMN LIST so reading/class columns (V31) drop in without touching layout.
 *
 * Reuses field resolution from elsewhere so a report and a CSV of the same
 * session always agree: splitSiteSnapshot (clients.js), csvResultLabel +
 * formatDate (utils.js).
 *
 * Entry point: produceReport(sessionId) — gated by reportSettings.enabled at the
 * dispatch layer. Builds the doc, then opens a preview modal (Q5=C) from which
 * the user shares (iOS share sheet) or downloads.
 */

// ---- jsPDF accessor. In the browser UMD build, jsPDF lives at window.jspdf. ----
function getJsPDF() {
  const ns = (typeof window !== 'undefined' && window.jspdf) ? window.jspdf
           : (typeof jspdf !== 'undefined' ? jspdf : null);
  return ns && ns.jsPDF ? ns.jsPDF : null;
}

// ---- v55: WinAnsi-safe text for the PDF. jsPDF's standard Helvetica font uses
// single-byte WinAnsi encoding, which has no glyph for Ω (U+03A9), ≥ (U+2265) or
// ✓ (U+2713) — they previously rendered as ©, e and a fallback mark on the
// certificate. We don't ship a Unicode font (it would bloat the offline bundle),
// so we swap these few codepoints for plain-ASCII words/operators in the PDF
// layer ONLY. The on-screen sheet and the CSV keep the proper Unicode symbols.
function pdfSafe(v) {
  return String(v == null ? '' : v)
    .replace(/MΩ/g, 'MOhms')
    .replace(/Ω/g, 'Ohms')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/✓/g, 'Yes');
}

// ---- v51: LAZY ENGINE LOAD ------------------------------------------------
// The two vendored jsPDF files (jspdf.umd.min.js + the autotable plugin, ~350 KB)
// used to load synchronously in index.html's <script> chain on EVERY cold start,
// even though they're only needed when a PDF report is produced. v51 removed those
// two <script> tags; the files are still in sw.js's ASSETS precache (so they're
// downloaded at SW install and served from cache — reports work fully offline from
// first install, no "connect once" caveat). This loader injects them on first
// report, mirroring the proven PDF.js lazy-load in pdfpreview.js.
//
// Order matters: jspdf.umd.min.js must run first (defines window.jspdf), THEN the
// autotable plugin (self-applies onto it). One-shot shared promise so concurrent
// or repeat produce-report taps share a single load. Rejects cleanly so the caller
// can show a failure message rather than hang.
// V170 (R81 1A): the settings this certificate is built with. Normally the
// phone's (state.reportSettings — for an Owner / Office, their main business's).
// A certificate for a team's job is built from the business's settings as the
// cloud gave them at that moment (produceReport sets this; the preview's close
// clears it). The preview's quick-adjust chips then change THIS certificate only
// ("if it needs to be different for a customer office or owner would sort this").
let _reportRsUse = null;
function reportRs() { return _reportRsUse || state.reportSettings; }
// V171 (1A 4A): a certificate for a job read from the cloud, not held here —
// { holder, id, org } while its preview is open (produceCloudReport sets it, the
// preview's close clears it). Its photos come from the cloud (collectReportPhotos),
// "made" is written onto the job in the cloud (_reportCloudMade), and nothing of
// the job is kept on this phone.
let _reportCloud = null;

const REPORT_JSPDF_SRC = './jspdf.umd.min.js';
const REPORT_AUTOTABLE_SRC = './jspdf.plugin.autotable.min.js';
let _reportEngineLoadPromise = null;

// True once jsPDF AND its autotable plugin are live. autoTable attaches either as
// a prototype method (doc.autoTable) or onto the jspdf namespace; the surest
// parse-time signal that the plugin self-applied is jspdf.jsPDF.API.autoTable.
function reportEngineReady() {
  const ns = (typeof window !== 'undefined' && window.jspdf) ? window.jspdf
           : (typeof jspdf !== 'undefined' ? jspdf : null);
  if (!ns || !ns.jsPDF) return false;
  const proto = ns.jsPDF.API;
  return !!(proto && typeof proto.autoTable === 'function')
      || typeof ns.autoTable === 'function';
}

// Inject one <script> and resolve on load / reject on error. Won't double-add if a
// prior attempt already injected the same tag.
function _injectScriptOnce(src, marker) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-' + marker + '="1"]');
    if (existing) { resolve(true); return; }
    const s = document.createElement('script');
    s.src = src;
    s.async = false; // preserve execution order across the two files
    s.setAttribute('data-' + marker, '1');
    s.onload = () => resolve(true);
    s.onerror = () => {
      if (s.parentNode) s.parentNode.removeChild(s);
      reject(new Error('failed to load ' + src));
    };
    document.head.appendChild(s);
  });
}

// Load the report engine (jsPDF then autotable) once. Resolves true when both are
// live. Rejects if either script fails (e.g. corrupt cache) so produceReport can
// surface a clear message and allow a retry.
function loadReportEngine() {
  if (reportEngineReady()) return Promise.resolve(true);
  if (_reportEngineLoadPromise) return _reportEngineLoadPromise;

  _reportEngineLoadPromise = _injectScriptOnce(REPORT_JSPDF_SRC, 'jspdf')
    .then(() => _injectScriptOnce(REPORT_AUTOTABLE_SRC, 'jspdfat'))
    .then(() => {
      if (!reportEngineReady()) {
        throw new Error('report engine globals missing after load');
      }
      return true;
    })
    .catch((e) => {
      _reportEngineLoadPromise = null; // allow a later retry (e.g. after a reload)
      throw e;
    });
  return _reportEngineLoadPromise;
}

// Run an autotable call against a doc, tolerant of both the v5 method form
// (doc.autoTable, present after the UMD plugin self-applies) and the functional
// form autoTable(doc, opts).
function runAutoTable(doc, opts) {
  if (typeof doc.autoTable === 'function') { doc.autoTable(opts); return; }
  const ns = (typeof window !== 'undefined' && window.jspdf) ? window.jspdf : null;
  const fn = ns && (ns.autoTable || (ns.default && ns.default.autoTable));
  if (typeof fn === 'function') { fn(doc, opts); return; }
  throw new Error('autoTable unavailable');
}

// V87: addMonthsFormatted() is gone. It printed a day (DD/MM/YYYY) and its
// setMonth() rolled over at month end (31 Aug + 6 months → 03/03). The retest is
// now a MONTH: retestMonthLabel() in utils.js ("September 2027").

// Build the jsPDF document for a session. Returns the doc, or throws if the
// libraries failed to load (caller surfaces a friendly message).
// ---------------------------------------------------------------------------
// v64: photographic evidence appendix.
//
// ⚠ THE STRUCTURAL PROBLEM THIS SOLVES. Photos live in IndexedDB, which is
// ASYNC. buildReportDoc() is SYNCHRONOUS and has three call sites, two of which
// (the preview's rebuild() and reopenReportPreview) are themselves sync. The V62
// rule — never make a render path wait on a database — applies just as hard here.
//
// So the photos are read and re-encoded ONCE, up front, in the already-async
// produceReport(), and cached against the session id. buildReportDoc then takes
// them as a plain second argument: a list of groups holding ready-made data URLs.
// Building a report never touches the database. Quick-adjust rebuilds re-use the
// cache and cost nothing.
// ---------------------------------------------------------------------------

// The cache. One session's worth; produceReport refreshes it, the preview reuses
// it. `groups` is [{ item, photos: [{dataUrl, w, h}] }] in REGISTER order.
const _reportPhotoCache = {
  sessionId: null, groups: [], total: 0, printed: 0, omitted: 0, hitCap: false
};

function _emptyPhotoData(sessionId) {
  return { sessionId: sessionId || null, groups: [], total: 0, printed: 0, omitted: 0, hitCap: false };
}

function _setReportPhotoCache(data) {
  _reportPhotoCache.sessionId = data.sessionId;
  _reportPhotoCache.groups    = data.groups;
  _reportPhotoCache.total     = data.total;
  _reportPhotoCache.printed   = data.printed;
  _reportPhotoCache.omitted   = data.omitted;
  _reportPhotoCache.hitCap    = data.hitCap;
  return data;
}

// Read every photo for the job, group it by item in register order, and re-encode
// each one down to print size. Resolves to the shape above — NEVER rejects, and
// resolves empty on any failure, because a photo problem must never stop a
// certificate being produced (the photos.js failure posture, unchanged).
async function collectReportPhotos(session) {
  const empty = _emptyPhotoData(session ? session.id : null);
  if (!session) return empty;
  const fromCloud = !!(_reportCloud && _reportCloud.id === session.id);
  if (!fromCloud && (typeof photosSupported !== 'function' || !photosSupported())) return empty;
  if ((!fromCloud && typeof photosForSession !== 'function') || typeof photoPrintDataUrl !== 'function') return empty;

  let records = [];
  try { records = fromCloud ? await _reportCloudPhotoRecords(_reportCloud) : await photosForSession(session.id); } catch (e) { return empty; }
  if (!records || !records.length) return empty;

  // Group by item and walk in ITEM order, so the appendix reads in the same
  // order as the register above it. A photo whose item has since been deleted
  // has no group to join and is skipped — deliberate: there is nothing to
  // caption it with.
  const byItem = {};
  records.forEach((r) => {
    if (!r || !r.itemId || !r.blob) return;
    (byItem[r.itemId] = byItem[r.itemId] || []).push(r);
  });
  const ordered = [];
  (session.items || []).forEach((it) => {
    const list = byItem[it.id];
    if (list && list.length) ordered.push({ item: it, records: list });
  });
  if (!ordered.length) return empty;

  const total = ordered.reduce((n, g) => n + g.records.length, 0);
  const tier = (typeof reportPhotoTierFor === 'function')
    ? reportPhotoTierFor(total)
    : { maxPx: 640, quality: 0.65 };
  const cap = (typeof REPORT_PHOTO_HARD_MAX === 'number') ? REPORT_PHOTO_HARD_MAX : 150;

  const groups = [];
  let printed = 0;
  let hitCap = false;
  let seen = 0;

  for (let gi = 0; gi < ordered.length; gi++) {
    if (printed >= cap) { hitCap = true; break; }
    const photos = [];
    for (let pi = 0; pi < ordered[gi].records.length; pi++) {
      if (printed >= cap) { hitCap = true; break; }
      // Sequential, one at a time. Forty parallel canvas encodes on a phone is a
      // memory spike for no gain — the same reasoning as the bulk photo delete.
      const enc = await photoPrintDataUrl(ordered[gi].records[pi].blob, tier.maxPx, tier.quality);
      seen++;
      if (enc && enc.dataUrl) { photos.push(enc); printed++; }
      // Each photo is a canvas pass, so a big job is several seconds of apparent
      // nothing. showToast replaces itself on each call, so it can count up.
      if (total > 8 && seen % 5 === 0 && typeof showToast === 'function') {
        showToast(`Adding photos\u2026 ${seen} of ${total}`);
      }
    }
    if (photos.length) groups.push({ item: ordered[gi].item, photos });
  }

  return {
    sessionId: session.id,
    groups,
    total,
    printed,
    omitted: Math.max(0, total - printed),
    hitCap
  };
}

// Reuse the cache when it already holds this session; otherwise collect fresh.
// Used by the preview's quick-adjust and by reopenReportPreview, so flipping the
// chip off and on again doesn't re-encode a hundred photos.
async function ensureReportPhotos(session) {
  if (!session) return _emptyPhotoData(null);
  if (_reportPhotoCache.sessionId === session.id) return _reportPhotoCache;
  return _setReportPhotoCache(await collectReportPhotos(session));
}

// V171 (4A): a cloud job's photos, for this certificate only — the rows read by the
// job's own person (sync.js syncCloudJobPhotos, the V165 look's read) and each
// photo downloaded full size (its small preview when that's all there is). Held
// in memory as [{ itemId, blob }] for the encode, never written to this phone's
// photo store; the encoded copies live in the report's photo cache, which the
// next certificate replaces. One at a time (a phone, mobile data).
async function _reportCloudPhotoRecords(cloud) {
  // V183: a combined certificate — each job's, its items' ids as combineMerge made them.
  if (cloud && Array.isArray(cloud.parts)) {
    const all = [];
    for (let k = 0; k < cloud.parts.length; k++) {
      for (const r of await _reportCloudPhotoRecords({ holder: cloud.parts[k].holder, id: cloud.parts[k].id })) all.push({ itemId: `${k}:${r.itemId}`, blob: r.blob });
    }
    return all;
  }
  if (!cloud || typeof syncCloudJobPhotos !== 'function' || typeof syncCloudLookPhoto !== 'function') return [];
  const list = await syncCloudJobPhotos(cloud.holder, cloud.id);
  if (!list || !list.ok || !list.photos.length) return [];
  const out = [];
  let n = 0;
  for (const p of list.photos) {
    n++;
    if (list.photos.length > 4 && typeof showToast === 'function') showToast(`Downloading photos\u2026 ${n} of ${list.photos.length}`);
    let blob = await syncCloudLookPhoto(cloud.holder, p.id, true);
    if (!blob && p.thumb) blob = await syncCloudLookPhoto(cloud.holder, p.id, false);
    if (blob) out.push({ itemId: p.item, blob });
  }
  return out;
}

// Should this document carry an appendix at all? Three gates, matching the house
// pattern for every other optional block: the setting is on, AND there is photo
// data, AND that data actually contains something printable.
function _photoAppendixWanted(data) {
  return !!(reportRs() && reportRs().showPhotos === true
    && data && data.groups && data.groups.length);
}

// Draw the appendix onto the END of the document, after the declaration. Returns
// nothing; the caller runs the footer pass afterwards so these pages are numbered
// and footed like every other page.
// V95: the page geometry both end sections share (photo pages, remedial actions).
function _photoGeom(doc, margin) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const contentW = pageW - margin * 2;
  const cols = (typeof REPORT_PHOTO_COLS === 'number') ? REPORT_PHOTO_COLS : 3;
  const gap = 10;
  const colW = (contentW - gap * (cols - 1)) / cols;
  const boxH = colW;                 // square slot; portrait and landscape shots both fit
  const bottomLimit = pageH - 46;    // clear of the footer band at pageH-20

  return { pageW, pageH, contentW, cols, gap, colW, boxH, bottomLimit };
}

// V95: the boxed "not every photo is printed" notice, drawn at y; returns new y.
// Split out of _appendPhotoPages unchanged so the remedial section shows it too.
function _drawPhotoOmitNotice(doc, data, margin, contentW, y) {
  // ----- The "not everything is here" notice (decision Q9A: make it clear) -----
  // Printed on the FIRST appendix page, boxed, not buried at the end of fifty
  // pages where nobody would reach it. It is repeated at the end as well.
  const omitted = data.omitted || 0;
  if (omitted > 0) {
    const msg = data.hitCap
      ? `IMPORTANT: this report shows the first ${data.printed} of ${data.total} photographs. `
        + `${omitted} ${omitted === 1 ? 'photograph is' : 'photographs are'} NOT printed here, because a report `
        + `containing all of them would be too large to send. The full set is still on the testing device and can be `
        + `supplied separately on request.`
      : `IMPORTANT: ${omitted} of ${data.total} ${omitted === 1 ? 'photograph' : 'photographs'} could not be read and `
        + `${omitted === 1 ? 'is' : 'are'} NOT printed here. The full set is still on the testing device.`;
    doc.setFontSize(9); doc.setFont(undefined, 'bold'); doc.setTextColor(140, 20, 20);
    const noticeLines = doc.splitTextToSize(pdfSafe(msg), contentW - 16);
    const noticeH = noticeLines.length * 11 + 14;
    doc.setFillColor(253, 235, 235); doc.setDrawColor(200, 120, 120);
    doc.rect(margin, y, contentW, noticeH, 'FD');
    doc.text(noticeLines, margin + 8, y + 15);
    y += noticeH + 14;
    doc.setTextColor(0); doc.setFont(undefined, 'normal'); doc.setDrawColor(0);
  }

  return y;
}

// V95: one block per photo group (caption, the item's notes, a row of photos),
// from y; returns new y. Split out of _appendPhotoPages unchanged.
// V99 (6A): `withPins` — the remedial section passes true, so a fail's map pin
// prints under its caption as a tap-to-open what3words link. The photo pages
// (remedial off) pass nothing: pins print in the remedial section only.
function _drawPhotoGroups(doc, groups, margin, G, y, withPins) {
  const { contentW, cols, gap, colW, boxH, bottomLimit } = G;
  // ----- One block per item -----
  groups.forEach((g) => {
    const it = g.item || {};
    const headBits = [];
    if (it.assetNo) headBits.push(String(it.assetNo));
    if (it.itemType) headBits.push(String(it.itemType));
    let head = pdfSafe(headBits.join('  \u00b7  ') || 'Item');
    if (it.location) head += pdfSafe('   \u2014 ' + it.location);

    doc.setFontSize(9); doc.setFont(undefined, 'normal');
    const noteText = (it.notes || '').trim();
    const noteLines = noteText ? doc.splitTextToSize(pdfSafe(noteText), contentW) : [];

    // Rows of up to `cols` photos (the per-item cap is 3 and cols is 3, so this
    // is one row today — written as a loop so raising PHOTO_MAX_PER_ITEM later
    // doesn't silently drop photos off the side of the page).
    const pin = (withPins && typeof mapPinOf === 'function') ? mapPinOf(it) : '';
    const rowCount = Math.max(1, Math.ceil(g.photos.length / cols));
    const blockH = 14 + (noteLines.length * 11) + (pin ? 12 : 0) + 6 + (rowCount * (boxH + 10)) + 8;

    if (y + blockH > bottomLimit) { doc.addPage(); y = margin; }

    doc.setFontSize(10); doc.setFont(undefined, 'bold'); doc.setTextColor(0);
    doc.text(head, margin, y + 10);
    y += 14;
    if (noteLines.length) {
      doc.setFontSize(9); doc.setFont(undefined, 'italic'); doc.setTextColor(90);
      doc.text(noteLines, margin, y + 8);
      y += noteLines.length * 11;
      doc.setTextColor(0); doc.setFont(undefined, 'normal');
    }
    if (pin) { _drawMapPinLine(doc, pin, margin, y + 9); y += 12; }
    y += 6;

    for (let r = 0; r < rowCount; r++) {
      const row = g.photos.slice(r * cols, (r + 1) * cols);
      // A row that would fall off the bottom starts a new page.
      if (y + boxH > bottomLimit) { doc.addPage(); y = margin; }
      row.forEach((p, i) => {
        const x = margin + i * (colW + gap);
        doc.setDrawColor(215); doc.setLineWidth(0.5);
        doc.rect(x, y, colW, boxH);
        try {
          const scale = Math.min(colW / p.w, boxH / p.h);
          const iw = p.w * scale, ih = p.h * scale;
          doc.addImage(p.dataUrl, 'JPEG', x + (colW - iw) / 2, y + (boxH - ih) / 2, iw, ih);
        } catch (e) { /* a bad photo never blocks the report — house rule */ }
      });
      doc.setDrawColor(0); doc.setLineWidth(0.2);
      y += boxH + 10;
    }
    y += 8;
  });

  return y;
}

// V95: the repeated omission line at the end; from y.
function _drawPhotoOmitTail(doc, data, margin, contentW, bottomLimit, y) {
  const omitted = data.omitted || 0;
  // ----- Repeat the omission notice at the end -----
  if (omitted > 0) {
    if (y + 30 > bottomLimit) { doc.addPage(); y = margin; }
    doc.setFontSize(9); doc.setFont(undefined, 'bold'); doc.setTextColor(140, 20, 20);
    const tail = doc.splitTextToSize(
      pdfSafe(`End of photographs. ${omitted} of ${data.total} `
        + `${omitted === 1 ? 'photograph is' : 'photographs are'} not printed in this report \u2014 see the notice on the first page of this appendix.`),
      contentW
    );
    doc.text(tail, margin, y + 10);
    doc.setTextColor(0); doc.setFont(undefined, 'normal');
  }
}

// V99: one map pin as "Map pin: ///word.word.word", the address a link to its
// what3words page (opens the app or the site). Baseline at y.
function _drawMapPinLine(doc, pin, margin, y) {
  const label = 'Map pin: ';
  const addr = '///' + pin;
  doc.setFontSize(9); doc.setFont(undefined, 'normal'); doc.setTextColor(90);
  doc.text(pdfSafe(label), margin, y);
  const lw = (typeof doc.getTextWidth === 'function') ? doc.getTextWidth(label) : 40;
  doc.setTextColor(30, 64, 175);
  const url = (typeof w3wUrl === 'function') ? w3wUrl(pin) : '';
  if (url && typeof doc.textWithLink === 'function') doc.textWithLink(pdfSafe(addr), margin + lw, y, { url });
  else doc.text(pdfSafe(addr), margin + lw, y);
  doc.setTextColor(0);
}

function _appendPhotoPages(doc, session, data, margin, headerRgb) {
  const G = _photoGeom(doc, margin);
  const contentW = G.contentW;

  doc.addPage();
  let y = margin;

  // ----- Appendix title -----
  doc.setFontSize(14); doc.setFont(undefined, 'bold');
  doc.setTextColor(headerRgb[0], headerRgb[1], headerRgb[2]);
  doc.text(pdfSafe('Photographic evidence'), margin, y + 12);
  doc.setTextColor(0);
  y += 22;
  doc.setFontSize(9); doc.setFont(undefined, 'normal'); doc.setTextColor(90);
  const introLines = doc.splitTextToSize(
    pdfSafe('Photographs recorded during testing, listed against the asset each belongs to.'),
    contentW
  );
  doc.text(introLines, margin, y + 8);
  y += introLines.length * 11 + 8;
  doc.setTextColor(0);

  y = _drawPhotoOmitNotice(doc, data, margin, contentW, y);
  y = _drawPhotoGroups(doc, data.groups, margin, G, y);
  _drawPhotoOmitTail(doc, data, margin, contentW, G.bottomLimit, y);
}

// ---------------------------------------------------------------------------
// V95 (S7 — 5B, 6A, 6C): the remedial actions section, at the END of the report.
//
// Every failed item once. Order (6C): first a list of the fails that have no
// printed photo, then each fail that does, with its photos — so with photos ON
// this section REPLACES the photo pages (6A: photos only ever attach to a fail,
// so both on would print every photographed fail twice). With photos OFF every
// fail is in the list. `data` is the photo data when photos are on, else null.
// A job with no fails gets no section, switch on or not.
// ---------------------------------------------------------------------------
function _remedialWanted(session) {
  const rs = reportRs() || {};
  return rs.showRemedial === true && !!session && Array.isArray(session.items)
    && session.items.some(i => i && i.result === 'fail');
}

function _appendRemedialPages(doc, session, data, margin, headerRgb) {
  const rs = reportRs() || {};
  const G = _photoGeom(doc, margin);
  const contentW = G.contentW;
  const fails = session.items.filter(i => i && i.result === 'fail');
  const groups = (data && Array.isArray(data.groups)) ? data.groups : [];
  const pictured = {};
  groups.forEach(g => { if (g.item && g.item.id) pictured[g.item.id] = true; });
  // Photos of a non-fail item (a stray left by a failed delete) still print —
  // dropping them would lose evidence the photo pages used to show.
  const listed = fails.filter(it => !pictured[it.id]);

  doc.addPage();
  let y = margin;
  doc.setFontSize(14); doc.setFont(undefined, 'bold');
  doc.setTextColor(headerRgb[0], headerRgb[1], headerRgb[2]);
  doc.text(pdfSafe('Remedial actions'), margin, y + 12);
  doc.setTextColor(0);
  y += 22;
  doc.setFontSize(9); doc.setFont(undefined, 'normal'); doc.setTextColor(90);
  const intro = `${fails.length} ${fails.length === 1 ? 'item' : 'items'} failed testing.`
    + ((rs.remedialActionOn !== false && String(rs.remedialActionText || '').trim())
      ? ' ' + String(rs.remedialActionText).trim() : '');
  const introLines = doc.splitTextToSize(pdfSafe(intro), contentW);
  doc.text(introLines, margin, y + 8);
  y += introLines.length * 11 + 8;
  doc.setTextColor(0);

  if (data && groups.length) y = _drawPhotoOmitNotice(doc, data, margin, contentW, y);

  if (listed.length) {
    // V99 (6A): a Map pin column only when a listed fail has one; each address
    // is a link to its what3words page.
    const pinOf = (it) => (typeof mapPinOf === 'function') ? mapPinOf(it) : '';
    const anyPin = listed.some(it => pinOf(it));
    const head = ['Asset', 'Description', 'Location', 'Reason'].concat(anyPin ? ['Map pin'] : []);
    runAutoTable(doc, {
      startY: y + 4,
      head: [head.map(pdfSafe)],
      body: listed.map(it => [it.assetNo || '', it.itemType || '', it.location || '', (it.notes || '').trim()]
        .concat(anyPin ? [pinOf(it) ? '///' + pinOf(it) : ''] : []).map(v => pdfSafe(v))),
      margin: { left: margin, right: margin },
      styles: { fontSize: 9, cellPadding: 4, textColor: REPORT_INK },
      headStyles: { fillColor: headerRgb, textColor: contrastColor(headerRgb) },
      ...(anyPin ? { didDrawCell: (d) => {
        if (!d || d.section !== 'body' || d.column.index !== 4 || !d.cell) return;
        const it = listed[d.row.index];
        const url = it && (typeof w3wUrl === 'function') ? w3wUrl(pinOf(it)) : '';
        if (url && typeof doc.link === 'function') {
          try { doc.link(d.cell.x, d.cell.y, d.cell.width, d.cell.height, { url }); } catch (e) { /* a link never blocks the report */ }
        }
      } } : {})
    });
    y = (doc.lastAutoTable ? doc.lastAutoTable.finalY : y) + 16;
    doc.setPage(doc.internal.getNumberOfPages());
  }

  if (groups.length) {
    if (listed.length && y + 30 > G.bottomLimit) { doc.addPage(); y = margin; }
    y = _drawPhotoGroups(doc, groups, margin, G, y, true);
    _drawPhotoOmitTail(doc, data, margin, contentW, G.bottomLimit, y);
  }
}

// V226 (p2): the words in every table on a certificate. autoTable's own is a mid grey (80), which prints faint.
// Only the colour: nothing moves. A failed row and Bold's register set their own.
const REPORT_INK = 20;

// ---- V183: the parts every certificate shares — moved here from buildReportDoc, line for
// line, so the combined certificate (combine.js) has the same top, details and footer.
// The logo, company, title and its line. Returns where the details start.
function _drawReportTop(doc, rs, margin, pageW) {
  let y = margin;
  // ----- Header band: logo (left) + company (right) -----
  let headerBottom = y;
  let logoRight = 0;   // V132: right edge of the drawn logo (0 = no logo drawn)
  if (rs.logo) {
    try {
      // Logo is a PNG data URL, downscaled on upload. Render at up to 120x60pt,
      // preserving aspect via jsPDF's own measurement where possible.
      const props = doc.getImageProperties ? doc.getImageProperties(rs.logo) : null;
      let w = 120, h = 60;
      if (props && props.width && props.height) {
        const ratio = props.width / props.height;
        if (ratio >= 2) { w = 120; h = 120 / ratio; }
        else { h = 60; w = 60 * ratio; }
      }
      doc.addImage(rs.logo, 'PNG', margin, y, w, h);
      logoRight = margin + w;
      headerBottom = Math.max(headerBottom, y + h);
    } catch (e) { /* a bad logo never blocks the report */ }
  }
  if (rs.companyName || rs.companyAddress) {
    // V132 (1A 2A): a name or address line too long for the room beside the
    // logo wraps onto further right-aligned lines; it used to run into the logo,
    // or off the left of the page with no logo. The room is measured against the
    // logo actually drawn (2A) — a square logo is narrower, so text gets more.
    // jsPDF's splitTextToSize returns a line that fits exactly as given (checked
    // V132: spaces, tabs, Unicode), and breaks a single over-long word (a web
    // address) too — so an ordinary header is drawn exactly as before (70c).
    // ⚠ Set the font BEFORE fitLines: splitTextToSize measures in the current
    // font, and the name (13pt bold) and address (9pt) differ.
    const room = (pageW - margin) - (logoRight ? logoRight + 12 : margin);
    const fitLines = (s) => doc.splitTextToSize(s, room);
    doc.setFontSize(13); doc.setFont(undefined, 'bold');
    let ty = y + 12;
    if (rs.companyName) {
      fitLines(String(rs.companyName)).forEach(l => { doc.text(l, pageW - margin, ty, { align: 'right' }); ty += 16; });
    }
    doc.setFontSize(9); doc.setFont(undefined, 'normal');
    if (rs.companyAddress) {
      String(rs.companyAddress).split('\n').forEach(line => {
        if (line.trim()) {
          fitLines(line.trim()).forEach(l => { doc.text(l, pageW - margin, ty, { align: 'right' }); ty += 12; });
        }
      });
    }
    headerBottom = Math.max(headerBottom, ty);
  }
  y = headerBottom + 14;

  // ----- Title -----
  doc.setFontSize(17); doc.setFont(undefined, 'bold');
  doc.text(String(rs.reportTitle || 'Portable Appliance Test Report'), margin, y);
  y += 22;
  // v35: title underline uses the accent colour (was hardcoded grey 200).
  const accentRgb = hexToRgb(rs.accentColor, [200, 200, 200]);
  doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.line(margin, y, pageW - margin, y);
  y += 18;
  return y;
}

// The label / value pairs, two to a row. The text size is the caller's (10pt).
function _drawReportDetails(doc, detailPairs, margin, pageW, y) {
  // Two-column label/value layout. The value is placed just after the label's
  // measured width (min 96pt) so a long label like "Recommended retest" never
  // overlaps its value, while short labels keep the values aligned.
  // V119.1 (Peter, 3A): a value now wraps inside its OWN column. Before, it was
  // drawn on one line with no width limit, so a long site name ran into the
  // right-hand label, or off the page from the right column. Each value's width
  // runs from its start to the end of its column (less a 10pt gap on the left
  // column). A row is as tall as its tallest value; a one-line row moves down
  // 15pt exactly as before, so a certificate with ordinary-length details is
  // unchanged. One unbreakable word wider than the column is split by jsPDF.
  const colGap = (pageW - margin * 2) / 2;
  const DETAIL_LINE = 12;              // spacing between a value's wrapped lines
  let rowLines = 1;                    // lines in the tallest value of this row
  detailPairs.forEach((pair, i) => {
    const col = i % 2;
    const x = margin + col * colGap;
    if (col === 0 && i > 0) { y += 15 + (rowLines - 1) * DETAIL_LINE; rowLines = 1; }
    const label = pair[0] + ':';
    doc.setFont(undefined, 'bold');
    doc.text(label, x, y);
    const labelW = doc.getTextWidth(label);
    const valX = x + Math.max(96, labelW + 8);
    doc.setFont(undefined, 'normal');
    const colEnd = col === 0 ? margin + colGap - 10 : pageW - margin;
    const valW = Math.max(40, colEnd - valX);
    const lines = doc.splitTextToSize(String(pair[1] || ''), valW);
    doc.text(lines, valX, y, { lineHeightFactor: DETAIL_LINE / 10 });   // 10pt: the size set above
    if (lines.length > rowLines) rowLines = lines.length;
  });
  y += (rowLines - 1) * DETAIL_LINE;
  if (detailPairs.length % 2 === 1) y += 15;
  y += 22;
  return y;
}

// ⚠ LAST, once every page is there (see the note in buildReportDoc).
function _drawReportFooter(doc, margin, pageW) {
  const pageCount = doc.internal.getNumberOfPages();
  const genStamp = formatDate(todayISO());
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    const pageH = doc.internal.pageSize.getHeight();
    doc.setFontSize(8); doc.setFont(undefined, 'normal'); doc.setTextColor(120);
    doc.text(`Page ${p} of ${pageCount}`, pageW - margin, pageH - 20, { align: 'right' });
    // v48: app credit is optional. When off, the footer shows just the generated
    // stamp; when on (default), it reads "Generated … · PATGo".
    // V226 (p1): no version number. A customer has no use for one, and the same certificate
    // made again after an update no longer differs by it.
    const creditOn = !(reportRs() && reportRs().showAppCredit === false);
    const footerLeft = creditOn
      ? `Generated ${genStamp} · PATGo`
      : `Generated ${genStamp}`;
    // v49: the PATGo footer logo. Subordinate to the credit toggle (Q2): it only
    // draws when the credit line is on AND showFooterLogo is on (default). Drawn
    // as a small square mark to the LEFT of the credit text, vertically centred
    // on the text baseline. A bad image never blocks the report (same guard as
    // the header/signature logos). The text then starts to the right of the mark.
    let textX = margin;
    const footerLogoOn = creditOn && !(reportRs() && reportRs().showFooterLogo === false);
    if (footerLogoOn && typeof PATGO_FOOTER_LOGO === 'string' && PATGO_FOOTER_LOGO) {
      try {
        const sz = 11;                 // pt square — matches the 8pt text height band
        const logoY = pageH - 20 - sz + 2;  // sit it on the text baseline
        doc.addImage(PATGO_FOOTER_LOGO, 'PNG', margin, logoY, sz, sz);
        textX = margin + sz + 5;       // nudge the text clear of the mark
      } catch (e) { /* a bad footer logo never blocks the report */ }
    }
    doc.text(footerLeft, textX, pageH - 20);
    doc.setTextColor(0);
  }
}

// The reading columns this job needs: only the ones some item has.
function _reportReadingCols(session) {
  const readingCols = [];
    const has = (pred) => session.items.some(it => it.readings && pred(it.readings));
    if (has(r => r.class)) readingCols.push({ header: 'Class', value: it => (it.readings && it.readings.class) || '' });
    if (has(r => r.earth)) readingCols.push({ header: 'Earth Continuity (Ω)', value: it => (it.readings && it.readings.earth) || '' });
    if (has(r => r.insulation)) readingCols.push({ header: 'Insulation Resistance (MΩ)', value: it => (it.readings && it.readings.insulation) || '' });
    if (has(r => r.leakage)) readingCols.push({ header: 'Leakage (mA)', value: it => (it.readings && it.readings.leakage) || '' });
    // Polarity (Class I only): a ticked box prints '✓', otherwise blank. The
    // column appears only when at least one item actually recorded a tick.
    if (has(r => r.polarity === true)) readingCols.push({ header: 'Polarity', value: it => (it.readings && it.readings.polarity === true) ? '✓' : '' });
  return readingCols;
}

// V207 (l5): a signature picture so narrow for its height that all of it would sit on "Signed:".
function sigSquare(w, h) { return w < h * 2.2; }

// V204: `tail` — register rows held back to go with a signature that would sit alone (the looks
// only; Classic never passes it). `look` is '' for Classic, which is drawn exactly as before.
function buildReportDoc(session, photoData, tail) {
  if (session && session.combo && typeof combineBuildDoc === 'function') return combineBuildDoc(session, photoData);   // V183
  const JsPDF = getJsPDF();
  if (!JsPDF) throw new Error('PDF engine not loaded');
  const rs = reportRs();
  const look = (typeof certLookOf === 'function') ? certLookOf(rs) : '';   // V204 (certlook.js, optional)

  // v54: decide which reading columns this certificate needs BEFORE creating the
  // doc, because the column count drives the page ORIENTATION (a detailed Class I
  // job with every reading + notes is too wide for portrait). Reading columns are
  // gated three ways (matching the CSV's emit rule): the feature must be ON
  // (state.readingsEnabled), the report toggle must be ON (rs.showReadings), and
  // some item must actually carry that reading — so a clean or readings-off job
  // is byte-identical to v53 and stays portrait. polarity is Class I only and
  // prints only when some Class I item has it ticked.
  // V171: a job from the cloud — the engineer's readings print whatever this
  // phone's own readings switch says (the office may never have turned it on).
  const readingsOn = (jobReadingsOn(session) || !!(_reportCloud && _reportCloud.id === session.id)) && rs.showReadings !== false;
  const readingCols = readingsOn ? _reportReadingCols(session) : [];

  // Base columns are Asset/Description/Location/Result (+ Notes if any). Once the
  // reading columns push the total past a comfortable portrait count, render this
  // certificate in landscape so nothing is cramped. Threshold of 6: the 4 base +
  // Notes sit fine in portrait; any reading column beyond that tips to landscape.
  const anyNotes = session.items.some(it => (it.notes || '').trim());
  const baseColCount = 4 + (anyNotes ? 1 : 0);
  const totalColCount = baseColCount + readingCols.length;
  const orientation = (totalColCount > 6) ? 'landscape' : 'portrait';

  const doc = new JsPDF({ unit: 'pt', format: 'a4', orientation, compress: true });
  // V87 (5B): the PDF's own title. Without it, viewers and the print screen fall
  // back to the file name or "Untitled". Plain hyphens, not dashes: PDF metadata
  // is not reliably Unicode in every reader. Set here, inside the synchronous
  // build (buildReportDoc must stay sync), from the job itself — so it is right
  // even if the file is renamed in the preview.
  try { doc.setProperties(reportDocProperties(session, rs)); } catch (e) {}
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = margin;

  if (!look) y = _drawReportTop(doc, rs, margin, pageW);

  // ----- Job details (client / site / date / engineer) -----
  const parts = splitSiteSnapshot(session.site);
  const client = parts.client;
  const site = parts.site || session.site || session.name || '';
  doc.setFontSize(10); doc.setFont(undefined, 'normal');

  const detailPairs = [];
  // v36: certificate number (when enabled + stamped on the session). Shown first
  // for prominence/traceability.
  if (rs.certEnabled && session.certNo) detailPairs.push(['Certificate no', session.certNo]);
  if (client) detailPairs.push(['Client', client]);
  detailPairs.push(['Site', site]);
  detailPairs.push(['Test date', formatDate(session.date)]);
  if (rs.showEngineer && session.engineer) detailPairs.push(['Engineer', session.engineer]);
  // v66: THE DEFECT FIX. These five values used to be read straight off global
  // state, so reprinting an old certificate printed TODAY's instrument and
  // calibration dates against THAT DAY's results. They now resolve through the
  // session's own stamp. instrumentForSession() falls back to the active
  // instrument for pre-v66 jobs, so nothing about an old certificate changes.
  // ⚠ Do not "simplify" this back to state.* — that is the bug.
  const reportInstrument = (typeof instrumentForSession === 'function')
    ? instrumentForSession(session)
    : null;
  if (rs.showInstrument && reportInstrument) {
    const instr = [reportInstrument.make, reportInstrument.model].filter(Boolean).join(' ').trim();
    if (instr) detailPairs.push(['Test instrument', instr]);
    if (reportInstrument.serial) detailPairs.push(['Tester serial no.', reportInstrument.serial]);   // V203 (4A): only when filled in
  }
  if (rs.showCalibration && reportInstrument) {
    if (reportInstrument.calDate) detailPairs.push(['Tester calibrated', formatDate(reportInstrument.calDate)]);
    if (reportInstrument.calCertNo) detailPairs.push(['Calibration cert', reportInstrument.calCertNo]);
    if (reportInstrument.calDue) detailPairs.push(['Calibration due', formatDate(reportInstrument.calDue)]);
  }
  if (rs.retestEnabled && rs.retestMonths) {
    const rd = retestMonthLabel(session.date, rs.retestMonths);   // V87: "September 2027"
    if (rd) detailPairs.push(['Recommended retest', rd]);
  }
  // v61: testing time. Gated TWO ways, and both matter:
  //   1. rs.showDuration — opt-in, default OFF (decision Q11B). The certificate
  //      is client-facing and "this job took 3h 12m" tells a customer how fast
  //      you worked, so it is never added to anyone's output without them asking.
  //   2. sessionDuration() returning non-null — a job with fewer than two
  //      timestamped items (any pre-v61 job logged with Item Timestamps off) has
  //      no figure, and the row is simply omitted rather than printing "0m".
  // So a report from a user who hasn't opted in is byte-identical to v60.
  if (rs.showDuration === true) {
    const dur = sessionDuration(session);
    if (dur) detailPairs.push(['Testing time', dur.text]);
  }

  if (!look) y = _drawReportDetails(doc, detailPairs, margin, pageW, y);

  // ----- Totals -----
  const tested = session.items.length;
  const failed = session.items.filter(i => i.result === 'fail').length;
  const passed = tested - failed;
  // v35: totals label uses the header colour for a tie-in with the table band
  // (kept dark/legible since it's text on white, not a fill).
  const headerRgb = hexToRgb(rs.headerColor, [40, 40, 40]);
  if (look) y = certLookStart(doc, look, rs, { margin, pageW, session, pairs: detailPairs });   // V204: down to the register, notes too
  else {
  doc.setFont(undefined, 'bold'); doc.setFontSize(11);
  doc.setTextColor(headerRgb[0], headerRgb[1], headerRgb[2]);
  doc.text(`Items tested: ${tested}    Passed: ${passed}    Failed: ${failed}`, margin, y);
  doc.setTextColor(0);
  y += 8;

  // ----- v36: Job notes (printed only when non-empty) -----
  if (session.notes && String(session.notes).trim()) {
    y += 14;
    doc.setFont(undefined, 'bold'); doc.setFontSize(10);
    doc.text('Notes', margin, y);
    y += 14;
    doc.setFont(undefined, 'normal'); doc.setFontSize(9); doc.setTextColor(60);
    const wrapped = doc.splitTextToSize(String(session.notes).trim(), pageW - margin * 2);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 12;
    doc.setTextColor(0);
    y += 6;
  }
  }

  // ----- Appliance register table -----
  // Column model (architected for V31): each col = { header, value(item) }.
  // v54: reading columns (Class / Earth / Insulation / Leakage / Polarity) are
  // computed at the top of buildReportDoc (they drive orientation) and spliced
  // in here, after Result and before Notes so Notes stays rightmost. Each was
  // already emit-only-if-used, so an empty column never appears.
  const columns = [
    { header: 'Asset ID',    value: it => it.assetNo || '' },
    { header: 'Description',  value: it => it.itemType || '' },
    { header: 'Location',     value: it => it.location || '' },
    { header: 'Result',       value: it => csvResultLabel(it.result) }
  ];
  readingCols.forEach(c => columns.push(c));
  // Optional notes column — included when any item has notes, so a clean job
  // doesn't carry an empty column but a job with defect notes shows them.
  // (anyNotes computed above alongside the orientation decision.)
  if (anyNotes) columns.push({ header: 'Notes', value: it => it.notes || '' });

  const rows = rs.showFails ? session.items : session.items.filter(i => i.result !== 'fail');

  // v54: keep the reading columns compact and centred so the long headers
  // (e.g. "Insulation Resistance (MΩ)") wrap rather than steal width from
  // Description/Location. The reading columns occupy indices 4..(4+n-1); Class
  // and Polarity are the narrowest, the numeric ones a touch wider. autoTable
  // wraps the header text within these caps. Base columns are left to flex.
  const columnStyles = {};
  readingCols.forEach((c, i) => {
    const idx = 4 + i;
    const narrow = (c.header === 'Class' || c.header === 'Polarity');
    columnStyles[idx] = { halign: 'center', cellWidth: narrow ? (look && c.header === 'Polarity' ? 48 : 38) : 66 };
  });

  // V204: a function of its rows, so a look can hold the last few back (tail).
  const register = (rows, startY) => {
  const body = rows.map(it => columns.map(c => pdfSafe(c.value(it))));
  const opts = {
    startY,
    head: [columns.map(c => pdfSafe(c.header))],
    body: body.length ? body : [columns.map(() => '')],
    margin: { left: margin, right: margin },
    styles: { fontSize: 9, cellPadding: 4, textColor: REPORT_INK },
    columnStyles,
    // v35: header band uses the chosen header colour, with auto-contrast text
    // (white on dark, black on light) so a light theme stays legible.
    headStyles: { fillColor: headerRgb, textColor: contrastColor(headerRgb) },
    // Tint failed rows so they stand out in the register (Q11).
    didParseCell: (data) => {
      if (data.section === 'body' && rs.showFails) {
        const item = rows[data.row.index];
        if (item && item.result === 'fail') {
          data.cell.styles.fillColor = [250, 224, 224];
          data.cell.styles.textColor = [120, 20, 20];
        }
      }
    }
  };
  runAutoTable(doc, look ? certLookTable(look, rs, opts, rows, 3) : opts);
  };
  const held = look ? Math.min(tail || 0, rows.length) : 0;
  if (!held || held < rows.length) register(rows.slice(0, rows.length - held), y + 6);
  if (held) { doc.addPage(); register(rows.slice(rows.length - held), margin); }

  // Declaration + signature on the LAST page of the CERTIFICATE, above the footer.
  // v64: this block, and the photo appendix below it, now run BEFORE the footer
  // pass rather than after it. See the note on that pass for why.
  if (rs.declaration) {
    doc.setPage(doc.internal.getNumberOfPages());
    const pageH = doc.internal.pageSize.getHeight();
    // v34: does a signature image exist? If so we need extra headroom above the
    // signing rule for it.
    // V182: the engineer's own, copied into the job at lock, when the business has them sign.
    const sigImg = (typeof signatureForCert === 'function') ? signatureForCert(session, rs)
      : ((typeof rs.signature === 'string' && rs.signature) ? rs.signature : '');
    const sigHeadroom = sigImg ? 50 : 0;   // pt reserved above the rule for the image
    let dy = (doc.lastAutoTable ? doc.lastAutoTable.finalY : y) + 30;
    // If too close to the footer, push to a fresh page (include the declaration
    // text, the signature headroom, and the signing rule in the clearance).
    if (dy > pageH - 110 - sigHeadroom) {
      if (look && !held && rows.length) return buildReportDoc(session, photoData, CERT_LOOK_TAIL);   // V204: never a signature alone on a page
      doc.addPage(); dy = margin + 10;
    }
    doc.setFontSize(9); doc.setFont(undefined, 'italic'); doc.setTextColor(80);
    const declText = String(rs.declarationText || '');
    const wrapped = doc.splitTextToSize(declText, pageW - margin * 2);
    doc.text(wrapped, margin, dy);
    dy += wrapped.length * 12 + 24 + sigHeadroom;
    doc.setTextColor(0); doc.setFont(undefined, 'normal'); doc.setFontSize(10);
    const engineerLine = (rs.showEngineer && session.engineer) ? session.engineer : '';
    // v34: signature image, drawn just above the signing rule on the side given
    // by rs.signaturePosition ('left' default | 'right'). The "Signed:" label +
    // ruled line always print. A bad image never blocks the report (logo guard).
    if (sigImg) {
      try {
        const maxW = 150, maxH = 44;   // pt box for the printed signature
        const props = doc.getImageProperties ? doc.getImageProperties(sigImg) : null;
        let w = maxW, h = maxH;
        if (props && props.width && props.height) {
          const r = Math.min(maxW / props.width, maxH / props.height);
          w = props.width * r; h = props.height * r;
        }
        // V182: an engineer's own is trimmed to its ink, with no blank edge to clear the
        // words: it sits on the line after "Signed:", or above the date. The business's is as it was.
        const own = sigImg !== rs.signature, right = rs.signaturePosition === 'right';
        // V207 (l5): nor a squarish one of the business's, which sat on the words. A wide one stays where it was.
        const sigX = right ? (pageW - margin - w) : margin + (own || sigSquare(w, h) ? 44 : 0);
        doc.addImage(sigImg, 'PNG', sigX, dy - h - (own ? (right ? 12 : 1) : 2), w, h);
      } catch (e) { /* a bad signature never blocks the report */ }
    }
    doc.text('Signed: ____________________________', margin, dy);
    if (engineerLine) doc.text(engineerLine, margin, dy + 16);
    // v35: the Date line now prints the test date (was a blank write-in rule) so
    // it matches the auto-filled signature side. Falls back to a blank rule only
    // if the session somehow has no date.
    const dateStr = session.date ? formatDate(session.date) : '';
    const dateLabel = dateStr ? `Date: ${dateStr}` : 'Date: ______________';
    doc.text(dateLabel, pageW - margin - 150, dy);
  }
  const certPages = doc.internal.getNumberOfPages();   // V207: before the photo pages

  // ----- v64: photographic evidence appendix (decision Q1A) -----
  // Last in the document, after the declaration, on its own pages. Placing it
  // here means the certificate itself never moves: page 1 is identical, the
  // register is identical, and a job with no photos (or the setting off) produces
  // a byte-identical PDF to V63.
  //
  // `photoData` is passed in by produceReport, which collected it asynchronously
  // before calling us. When called without it (the preview's in-place rebuild) we
  // fall back to the cache, which holds this same session's photos already.
  const _photos = (photoData !== undefined && photoData !== null)
    ? photoData
    : ((_reportPhotoCache.sessionId === session.id) ? _reportPhotoCache : null);
  // V95 (6A): remedial on and the job has fails → one end section that also
  // carries the photos (when they are on); otherwise the photo pages as before.
  if (_remedialWanted(session)) {
    try { _appendRemedialPages(doc, session, _photoAppendixWanted(_photos) ? _photos : null, margin, headerRgb); }
    catch (e) { console.error('Remedial section failed (non-fatal).', e); }
  } else if (_photoAppendixWanted(_photos)) {
    // Guarded: an appendix that throws must not cost the engineer the whole
    // certificate. Worst case the report prints without its photos.
    try { _appendPhotoPages(doc, session, _photos, margin, headerRgb); }
    catch (e) { console.error('Photo appendix failed (non-fatal).', e); }
  }

  // ----- Footer on every page: page numbers + generated stamp + declaration -----
  // v64: THIS PASS MOVED. It used to run before the declaration block, which
  // meant `pageCount` was captured too early: a declaration pushed onto a fresh
  // page got no footer at all, and every other page said "of N" when the document
  // actually had N+1. Appending photo pages after it would have made that wrong on
  // every photo report, so the pass now runs LAST, once the document is complete.
  // Existing output changes only in the case that was already wrong.
  // V204. V207 (l4): Classic too, on the certificate's own later pages: a signature alone on page 2 said
  // nothing about whose it was. In the top margin, so nothing else on the page moves; page 1 is untouched.
  if (typeof certLookLater === 'function') certLookLater(doc, rs, session, margin, pageW, look ? 0 : certPages);
  _drawReportFooter(doc, margin, pageW);

  return doc;
}

// V87 (5B): the metadata stored inside the PDF. Title reads
// "PAT Test Certificate - Client, Site - 28/09/2026"; author is the company (or
// the engineer when no company is set). Pure — no state writes — so the harness
// can check it without a PDF engine.
function reportDocProperties(session, rs) {
  rs = rs || {};
  let client = '', site = '';
  try {
    const parts = (typeof splitSiteSnapshot === 'function') ? splitSiteSnapshot(session.site || '') : null;
    client = (parts && parts.client) || '';
    site = (parts && parts.site) || '';
  } catch (e) {}
  if (!site) site = session.site || session.name || '';
  const where = [client, site].filter(Boolean).join(', ');
  const when = formatDate(session.date || '');
  const title = ['PAT Test Certificate', where, when].filter(Boolean).join(' - ');
  const engineer = session.engineer != null ? session.engineer : (state.engineer || '');
  return {
    title,
    subject: 'Portable appliance test certificate',
    author: String(rs.companyName || engineer || ''),
    creator: 'PATGo',
  };
}

// v31: build the report filename from the user's pattern (reportFilenamePattern
// in report settings), substituting {site} {client} {date} {engineer} from the
// session, then sanitising the whole thing to a safe filename.
// V87: the stored default is still PAT_Report_{site}_{date} (see config.js), but
// it now produces "PAT Report Site Name 28-09-2026.pdf" — underscores become
// spaces and {date} is day-first. An empty result falls back to "PAT Report".
function reportFilename(session, patternOverride) {
  const rs = reportRs() || {};
  const pattern = (typeof patternOverride === 'string' && patternOverride.trim())
    ? patternOverride
    : (typeof rs.reportFilenamePattern === 'string' && rs.reportFilenamePattern.trim())
      ? rs.reportFilenamePattern
      : 'PAT_Report_{site}_{date}';

  // Resolve tokens. Client comes from the session's site snapshot if present.
  let client = '';
  try {
    if (typeof splitSiteSnapshot === 'function') {
      const split = splitSiteSnapshot(session.site || '');
      client = (split && split.client) || '';
    }
  } catch (e) { client = ''; }

  const values = {
    '{site}': session.site || session.name || '',
    '{client}': client,
    '{date}': fileDateUK(session.date || todayISO()),   // V87: 28-09-2026
    '{engineer}': (session.engineer != null ? session.engineer : (state.engineer || ''))
  };
  let name = pattern.replace(/\{site\}|\{client\}|\{date\}|\{engineer\}/g, m => values[m] || '');
  // V87: spaces, not underscores (fileSafe, utils.js). Only characters a file
  // name can't hold are removed; an underscore — including every one in the old
  // default pattern — becomes a space.
  name = fileSafe(name);
  if (!name) name = 'PAT Report';
  return `${name}.pdf`;
}

// v35: reopen the preview for a session id (used by the settings deep-link
// return). Rebuilds the doc from current settings so any edits show immediately.
// Silently no-ops if the session/engine is unavailable.
// v64: async, because returning from Report Settings may have just switched the
// photo appendix ON — in which case the photos have to be read before the rebuilt
// preview can show them. ensureReportPhotos reuses the cache when this session's
// photos were already collected, so the common case costs nothing.
async function reopenReportPreview(sessionId) {
  if (typeof planGate === 'function' && !planGate(state.sessions.find(s => s.id === sessionId) || null)) return;   // V127: the plan lock (plan.js); V168: the job's business
  if (!sessionId) return;
  const session = state.sessions.find(s => s.id === sessionId);
  if (!session || !getJsPDF()) return;
  let photoData = _emptyPhotoData(session.id);
  if (state.reportSettings.showPhotos === true) {
    try { photoData = await ensureReportPhotos(session); }
    catch (e) { console.error('Photo collection failed (non-fatal).', e); }
  }
  let doc;
  try { doc = buildReportDoc(session, photoData); } catch (e) { return; }
  openReportPreview(doc, session);
}

// Entry point from dispatch. Builds the doc and opens the preview modal.
// v36: stamp a certificate number onto the session the FIRST time a report is
// produced for it (A2), then reuse it forever. No-op when cert numbers are off
// or the session already has one. Builds the number from certPrefix (with an
// optional {year} token) + a zero-padded counter, then increments the counter
// and persists both the session and the settings. Returns nothing.
// V170 (R81 3): the number as printed — prefix (with {year} = the job's year) and
// the zero-padded counter. One place, for the phone's counter and the cloud's.
function certNoFormat(rs, session, n) {
  const pad = Number.isFinite(parseInt(rs.certPadding, 10)) ? parseInt(rs.certPadding, 10) : 4;
  const year = (session.date && String(session.date).slice(0, 4)) || String(new Date().getFullYear());
  const prefix = String(rs.certPrefix || '').replace(/\{year\}/gi, year);
  return prefix + String(n).padStart(pad, '0');
}
// V206: what is printed in front of the number for this job, so the cloud can see it is not one
// already used (supabase _cert_next).
function certPrefixOf(rs, session) {
  return certNoFormat(Object.assign({}, rs, { certPadding: 1 }), session, 0).slice(0, -1);
}

// V206: the lowest next number that repeats none this device knows of with the prefix as it prints
// now. `org`: whose series, '' for this device's own. The Cloud tab's list counts too, as far as it
// has been read; for a team the cloud has the last word (business.js certNextAsk).
function certNextLowest(rs, org) {
  const pre = certPrefixOf(rs, { date: todayISO() });
  const cj = state.cloudJobs || {}, main = typeof businessDefault === 'function' ? businessDefault() : null, own = !org || (!!main && main.id === org);
  const nos = own ? [].concat((state.sessions || []).filter(s => !org || typeof businessOfJob !== 'function' || businessOfJob(s) === org), (cj.jobs || []).filter(j => !j.org || !org || j.org === org)) : [];
  if (org && cj.biz && cj.biz.org === org) nos.push(...(cj.biz.jobs || []));
  let hi = 0;
  for (const s of nos) for (const no of [s && s.certNo, s && s.comb, s && s.combined && s.combined.no]) {
    const t = typeof no === 'string' && no.indexOf(pre) === 0 ? no.slice(pre.length) : '';
    if (/^\d{1,9}$/.test(t)) hi = Math.max(hi, parseInt(t, 10));
  }
  return hi + 1;
}

function stampCertNumber(session) {
  const rs = state.reportSettings;
  if (!rs.certEnabled) return;
  if (session.certNo) return;            // already stamped — reuse (A2)
  const n = Number.isFinite(parseInt(rs.certNextNumber, 10)) ? parseInt(rs.certNextNumber, 10) : 1;
  // v84 (Q2A): never a number a job on this phone already has — including jobs
  // pulled from your other device, which may have issued it while this phone's
  // counter was behind. Bounded: at most one step per job holding a number.
  const used = new Set((state.sessions || []).map(s => s && s.certNo).filter(Boolean));
  let n2 = n, no = certNoFormat(rs, session, n2);
  for (let guard = 0; used.has(no) && guard <= used.size; guard++) {
    n2++;
    no = certNoFormat(rs, session, n2);
  }
  session.certNo = no;
  rs.certNextNumber = n2 + 1;
  save();                  // persists the session (with certNo)
  saveReportSettings();    // persists the advanced counter
}

async function produceReport(sessionId) {
  if (typeof planGate === 'function' && !planGate(state.sessions.find(s => s.id === sessionId) || null)) return;   // V127: the plan lock (plan.js); V168: the job's business
  _reportRsUse = null;
  // V170 (R81 3 5C 8A): who makes this job's certificate, and from whose
  // settings — business.js businessCertMode. An Engineer in a team: the office
  // makes it. Owner / Team leader / Office of a team: the business's settings and
  // number from the cloud, so a connection is needed. A business of one, or no
  // business known here: this phone's settings and counter, offline, as before.
  const found = state.sessions.find(s => s.id === sessionId) || null;
  const mode = (found && typeof businessCertMode === 'function') ? businessCertMode(found) : { kind: 'phone', org: '', name: '' };
  if (mode.kind === 'refuse') { _reportRefused(mode.name); return; }
  let bizRs = null;
  if (mode.kind === 'cloud') {
    const got = await businessCertFetch(mode.org);
    if (got.offline) { _reportNeedsSignal(mode.name); return; }
    if (got.refused || (got.ok && !got.canMake)) { _reportRefused(mode.name); return; }
    if (!got.ok) { _reportCloudFailed(got.error); return; }
    bizRs = normaliseReportSettings(got.settings);
    if (!bizRs.enabled) {
      openInfoSheet({ title: 'Certificates are switched off', message: `Certificates are switched off for ${mode.name}. Its Owner or Office switches them on: Certificates, then Certificate settings.` });
      return;
    }
  } else if (!state.reportSettings.enabled) { setView('settings'); return; }
  const session = found;
  if (!session) { openInfoSheet({ title: 'Job not found', message: 'Couldn\u2019t find that job. Please try again.' }); return; }

  // v51: the PDF engine is loaded lazily on first report rather than at startup.
  // Show a brief "preparing" toast while it loads (near-instant once it's cached,
  // which it is from first install — the files live in the SW precache). If the
  // load genuinely fails (e.g. corrupt cache), surface a clear retryable message
  // rather than silently doing nothing.
  if (!reportEngineReady()) {
    showToast('Preparing report\u2026');
    try {
      await loadReportEngine();
    } catch (e) {
      openInfoSheet({
        title: 'Couldn\u2019t load the report engine',
        message: 'The PDF engine didn\u2019t load. Close and reopen the app (reconnect once if you\u2019re offline so it can refresh), then try again.'
      });
      return;
    }
  }

  _reportRsUse = bizRs;   // V170: from here on, this certificate's settings

  // v89 (4A): photos of this job that are only in the cloud. Asked BEFORE the
  // certificate number is stamped, so Cancel costs nothing. Only when the
  // report shows photos at all. Downloaded photos stay on the phone.
  if (reportRs().showPhotos === true && typeof photoCloudOnlyForSession === 'function') {
    const cloud = photoCloudOnlyForSession(session);
    if (cloud.length) {
      const offline = (typeof navigator !== 'undefined' && navigator.onLine === false);
      const choice = await _reportCloudPhotoChoice(cloud, offline);
      if (choice === 'cancel') { _reportRsUse = null; return; }
      if (choice === 'download' && typeof syncPhotoDownload === 'function') {
        showToast(`Downloading photos\u2026 0 of ${cloud.length}`);
        const res = await syncPhotoDownload(cloud.map((e) => e.id),
          (done, total) => showToast(`Downloading photos\u2026 ${done} of ${total}`));
        if (res.offline) showToast('No signal \u2014 the report shows the photos on this device');
        else if (res.failed) showToast(`${res.failed} photo${res.failed === 1 ? '' : 's'} couldn\u2019t be downloaded \u2014 the report shows the rest`);
      }
    }
  }

  if (mode.kind === 'cloud') {
    // V170 (3): the business's next number, from the cloud — never the same twice.
    // Taken AFTER the photo question (Cancel costs nothing, as v89) and only for
    // a job without one (assign-once, A2). No number, no certificate.
    if (reportRs().certEnabled && !session.certNo) {
      const t = await businessCertTake(mode.org, certPrefixOf(reportRs(), session));
      if (!t.ok) {
        _reportRsUse = null;
        if (t.offline) _reportNeedsSignal(mode.name);
        else if (t.refused) _reportRefused(mode.name);
        else _reportCloudFailed(t.error);
        return;
      }
      session.certNo = certNoFormat(reportRs(), session, t.n);
      save();
    }
  } else {
    // V170 (8A): for a business of one, stamping saves the settings, and that
    // save (business.js businessCertNoteSave) tells the cloud how far the counter got.
    stampCertNumber(session);   // v36: assign-once cert number before building
  }

  // v64: read and re-encode the job's photos BEFORE building. This is the only
  // place that talks to the photo database on the report path — buildReportDoc
  // stays synchronous and the preview's rebuilds reuse what this produces.
  // Always a fresh collect (not ensureReportPhotos): photos may have been added
  // since the last report for this job. Wrapped, because a photo failure must
  // never cost the certificate.
  let photoData = _emptyPhotoData(session.id);
  if (reportRs().showPhotos === true) {
    try { photoData = await collectReportPhotos(session); }
    catch (e) { console.error('Photo collection failed (non-fatal).', e); }
  }
  _setReportPhotoCache(photoData);
  // Say so plainly if the ceiling bit, rather than leaving it to be discovered in
  // the PDF (decision Q9A — make it clear).
  if (photoData.hitCap && photoData.omitted > 0) {
    showToast(`Report shows the first ${photoData.printed} of ${photoData.total} photos`);
  }

  let doc;
  try {
    doc = buildReportDoc(session, photoData);
  } catch (e) {
    _reportRsUse = null;
    openInfoSheet({ title: 'Couldn\u2019t build the report', message: 'Something went wrong building the report. Please try again.' + (typeof faultCaught === 'function' ? faultCaught('report', e) : '') });
    return;
  }
  openReportPreview(doc, session);
}

// V170 (5C): an Engineer in a team doesn't make certificates.
function _reportRefused(name) {
  openInfoSheet({ title: 'The office makes certificates',
    message: `In ${name || 'your business'}, certificates are made by the Owner, a Team leader or Office, so every one is numbered in the business\u2019s series. Your job reaches them when it syncs.` });
}
// V170 (3): the number comes from the cloud.
function _reportNeedsSignal(name) {
  openInfoSheet({ title: 'Needs a connection',
    message: `Certificates for ${name || 'your business'} take their number from the cloud, so no two people ever use the same one. Try again when you have signal.` });
}
function _reportCloudFailed(err) {
  openInfoSheet({ title: 'Couldn\u2019t reach the cloud',
    message: `The certificate wasn\u2019t made${err ? ' (' + String(err).replace(/[.\s]+$/, '') + ')' : ''}. Nothing was used up \u2014 please try again.` });
}

// ==== V171 (R82): Office makes the certificate for a job held in the cloud ========
// From the look-only job (the Cloud tab, settings-actions.js cloudLookCert): the
// Owner, a Team leader or the Office of the job's business — someone else's job, or
// their own held only in the cloud (1A) — once it is locked (2A). Built from the
// cloud's copy of the job, with the tester as it was copied in at lock (V170 6A),
// the business's settings and the next number in its series (V170 — cert_take;
// a business of one: the phone's own counter, 8A), the signature with the
// business's settings (3A), the photos downloaded for this certificate only (4A).
// The number is written onto the job in the cloud BEFORE the certificate is built
// (supabase cert_stamp — a job that already has one keeps it), and "made" when it
// leaves this device (Download or Share — V100 2B), with who made it (5A). Nothing
// of the job is kept here: the copy lives in the preview and goes when it closes.
// Resolves when the preview is open or the reason has been said. Never rejects.
const _CERTSTAMP_WHY = {
  unlocked: (who) => `${who} reopened this job since it was read. Its certificate can be made once it’s finished again.`,
  moved: () => 'This job has moved to another business since it was read.',
  gone: () => 'This job isn’t in the cloud any more.',
  plan: () => 'This business’s plan has ended, so the cloud isn’t taking changes to its jobs.',
};
function _reportCloudWho(look) {
  const w = look && look.row && look.row.who;
  if (w && w.you) return 'You';
  if (w && w.name) return String(w.name);
  const e = look && look.doc && typeof look.doc.engineer === 'string' ? look.doc.engineer.trim() : '';
  return e || 'The engineer';
}
function _reportStampRefused(res, name, who) {
  if (res.offline) { _reportNeedsSignal(name); return; }
  if (res.code === 'not_allowed') { _reportRefused(name); return; }
  if (res.needsUpdate) {
    openInfoSheet({ title: 'The cloud needs updating', message: 'The cloud hasn’t been set up for certificates made from it yet (supabase/v171-office-certs.sql). Nothing was made.' });
    return;
  }
  const why = _CERTSTAMP_WHY[res.code];
  if (why) { openInfoSheet({ title: 'Certificate not made', message: why(who) }); return; }
  _reportCloudFailed(res.error);
}

async function produceCloudReport(look) {
  _reportRsUse = null;
  _reportCloud = null;
  if (!look || !look.doc || !look.row) return;
  const who = _reportCloudWho(look);
  const org = (typeof cloudLookFixOrg === 'function') ? cloudLookFixOrg(look) : '';
  const doc = look.doc;
  // 2A: a job still being worked on has no certificate.
  if (doc.locked !== true) {
    openInfoSheet({ title: 'Not finished yet', message: `${who === 'You' ? 'You need' : who + ' needs'} to finish this job before its certificate can be made.` });
    return;
  }
  // The tester as tested (V170 6A) — never this phone's own instruments. An older
  // job's copy is made when its phone next opens PATGo (if the job is on it), or
  // by the cloud here (V171.1).
  let tester = (doc.tester && typeof doc.tester === 'object' && !Array.isArray(doc.tester)) ? doc.tester
    : ((doc.instrumentSnapshot && typeof doc.instrumentSnapshot === 'object' && !Array.isArray(doc.instrumentSnapshot)) ? doc.instrumentSnapshot : null);
  const mode = (typeof businessCertModeOrg === 'function') ? businessCertModeOrg(org) : { kind: 'phone', org: '', name: '' };
  if (mode.kind === 'refuse') { _reportRefused(mode.name); return; }   // (never offered to an Engineer)
  if (mode.kind !== 'cloud' && mode.kind !== 'solo') {
    openInfoSheet({ title: 'Business not found', message: 'This device doesn’t have this job’s business in its list yet. Open Settings → Account & Sync → Business, then try again.' });
    return;
  }
  // V171.1 (Peter's live test): a job locked before V170 and held only in the cloud
  // never gets the copy from a phone — the cloud makes it from the engineer's own
  // saved instruments (sync.js syncCertTester), written onto the job.
  if (!tester) {
    const tt = await syncCertTester(look.user, look.id, mode.org);
    if (tt.ok && tt.doc && tt.doc.tester && typeof tt.doc.tester === 'object' && !Array.isArray(tt.doc.tester)) {
      look.doc = tt.doc;
      tester = tt.doc.tester;
    } else if (tt.code === 'none') {
      openInfoSheet({ title: 'No tester to put on this job',
        message: `This job was finished before PATGo kept the tester’s details with it, and ${who === 'You' ? 'you have' : who + ' has'} no tester saved to the cloud it could have been. ${who === 'You' ? 'Add it' : 'Ask ' + who + ' to add it'} in Settings → Engineer & Tester, then try again.` });
      return;
    } else if (tt.needsUpdate) {
      openInfoSheet({ title: 'The cloud needs updating', message: 'The cloud hasn’t been set up to fill in an older job’s tester yet (supabase/v171-1-tester.sql). Nothing was made.' });
      return;
    } else { _reportStampRefused(tt, mode.name, who); return; }
  }
  if (typeof planGate === 'function' && !planGate({ businessId: mode.org })) return;   // V168: the job's business
  let bizRs = null;
  if (mode.kind === 'cloud') {
    const got = await businessCertFetch(mode.org);
    if (got.offline) { _reportNeedsSignal(mode.name); return; }
    if (!got.ok && !got.refused) { _reportCloudFailed(got.error); return; }
    // The cloud's word on the role, as the certificate is made.
    if (got.refused || !got.canMake) { _reportRefused(mode.name); return; }
    bizRs = normaliseReportSettings(got.settings);
  }
  if (!(bizRs || reportRs()).enabled) {
    openInfoSheet({ title: 'Certificates are switched off', message: `Certificates are switched off for ${mode.name}. Its Owner or Office switches them on: Certificates, then Certificate settings.` });
    return;
  }
  if (!reportEngineReady()) {
    showToast('Preparing report…');
    try { await loadReportEngine(); }
    catch (e) {
      openInfoSheet({ title: 'Couldn’t load the report engine',
        message: 'The PDF engine didn’t load. Close and reopen the app (reconnect once if you’re offline so it can refresh), then try again.' });
      return;
    }
  }
  // The job as the cloud holds it, copied for this certificate — the tester pinned
  // on it, so nothing here ever reads this phone's own instruments for it.
  let session;
  try { session = JSON.parse(JSON.stringify(doc)); } catch (e) { session = null; }
  if (!session || !Array.isArray(session.items)) { _reportCloudFailed(''); return; }
  session.tester = JSON.parse(JSON.stringify(tester));
  _reportRsUse = bizRs;
  const rs = reportRs();
  // The number — before building, and written onto the job (assign-once).
  if (rs.certEnabled && !session.certNo) {
    let no = '';
    if (mode.kind === 'cloud') {
      const t = await businessCertTake(mode.org, certPrefixOf(rs, session));
      if (!t.ok) {   // no number, no certificate
        _reportRsUse = null;
        if (t.offline) _reportNeedsSignal(mode.name);
        else if (t.refused) _reportRefused(mode.name);
        else _reportCloudFailed(t.error);   // nothing used up
        return;
      }
      no = certNoFormat(rs, session, t.n);
    } else {
      // 8A: a business of one numbers from this phone's counter (and tells the
      // cloud how far it got — V170). The copy isn't held here, so nothing else is saved.
      stampCertNumber(session);
      no = session.certNo || '';
    }
    if (no) {
      const st = await syncCertStamp(look.user, look.id, mode.org, no, false);
      if (!st.ok) { _reportRsUse = null; _reportStampRefused(st, mode.name, who); return; }
      session.certNo = st.certNo || no;   // a number already on the job is the one
      if (st.doc) look.doc = st.doc;
    }
  }
  _reportCloud = { holder: look.user, id: String(look.id), org: mode.org, key: look.key };
  let photoData = _emptyPhotoData(session.id);
  if (rs.showPhotos === true) {
    try { photoData = await collectReportPhotos(session); }
    catch (e) { console.error('Photo collection failed (non-fatal).', e); }
  }
  _setReportPhotoCache(photoData);
  if (photoData.hitCap && photoData.omitted > 0) showToast(`Report shows the first ${photoData.printed} of ${photoData.total} photos`);
  let pdf;
  try { pdf = buildReportDoc(session, photoData); }
  catch (e) {
    _reportRsUse = null; _reportCloud = null;
    openInfoSheet({ title: 'Couldn’t build the report', message: 'Something went wrong building the report. Please try again.' + (typeof faultCaught === 'function' ? faultCaught('report', e) : '') });
    return;
  }
  openReportPreview(pdf, session);
}

// 5A: the certificate left this device — the job in the cloud says so, and who.
// The look (if still open on it) shows the cloud's answer. A failure is said; the
// certificate itself is already saved or shared.
function _reportCloudMade(cloud, session) {
  if (cloud && cloud.combine) return (typeof combineMade === 'function') ? combineMade(cloud) : Promise.resolve(false);   // V183
  if (!cloud || typeof syncCertStamp !== 'function') return Promise.resolve(false);
  return syncCertStamp(cloud.holder, cloud.id, cloud.org, session && session.certNo ? session.certNo : '', true).then((res) => {
    const look = state.cloudLook;
    if (res.ok && res.doc && look && look.key === cloud.key && String(look.id) === cloud.id) {
      look.doc = res.doc;
      if (look.row) look.row = Object.assign({}, look.row, { certNo: res.certNo || look.row.certNo, redo: false });
      if (typeof renderCloudLookBody === 'function') renderCloudLookBody(look);
    }
    if (res.ok) {
      // V184: the lists put right from the answer, not read again.
      if (res.doc && typeof cloudRowsTake === 'function') { try { cloudRowsTake([{ u: cloud.holder, id: cloud.id, doc: res.doc }]); } catch (e) { /* the list next time */ } }
      return true;
    }
    showToast(res.offline ? 'No signal — the job doesn’t show the certificate as made yet' : 'Couldn’t mark the certificate as made on the job');
    return false;
  });
}

// v89 (4A): "N photos for this job are only in the cloud — download them for
// the certificate?" Resolves 'download' | 'without' | 'cancel'. Built on the
// feedback.js sheet like every other dialog; no inputs, no render(). Offline,
// Download isn't offered — it would only fail. Dismissing is Cancel.
function _reportCloudPhotoChoice(cloud, offline) {
  return new Promise((resolve) => {
    const n = cloud.length;
    const bytes = cloud.reduce((t, e) => t + (e.b || 0), 0);
    const size = bytes ? ` (about ${formatBytes(bytes)})` : '';
    const title = 'Photos in the cloud';
    const msg = offline
      ? `${n} photo${n === 1 ? '' : 's'} for this job ${n === 1 ? 'is' : 'are'} only in the cloud, and there\u2019s no signal to download ${n === 1 ? 'it' : 'them'}. You can make the report without ${n === 1 ? 'it' : 'them'}, or cancel and try again when you\u2019re connected.`
      : `${n} photo${n === 1 ? '' : 's'} for this job ${n === 1 ? 'is' : 'are'} only in the cloud${size}. Download ${n === 1 ? 'it' : 'them'} for the certificate? ${n === 1 ? 'It stays' : 'They stay'} on this device afterwards.`;
    const { sheet, backdrop, cleanup } = _openSheet(title);
    let settled = false;
    const finish = (v) => { if (settled) return; settled = true; cleanup(); resolve(v); };
    backdrop.addEventListener('click', () => finish('cancel'));
    sheet.innerHTML = `
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
        <button class="fail-close-btn" id="rcp-close" aria-label="Cancel">&times;</button>
      </div>
      <p class="sheet-scroll" style="margin:0 0 16px;font-size:0.875rem;line-height:1.5;color:var(--text-muted)">${escapeHTML(msg)}</p>
      <div class="sheet-pin" style="display:flex;flex-direction:column;gap:10px;margin-top:4px">
        ${offline ? '' : '<button class="btn-primary" id="rcp-download">Download and continue</button>'}
        <button class="btn-secondary" id="rcp-without">Without ${n === 1 ? 'it' : 'them'}</button>
        <button class="btn-secondary" id="rcp-cancel">Cancel</button>
      </div>
    `;
    document.body.appendChild(backdrop);
    document.body.appendChild(sheet);
    const on = (id, v) => { const el = document.getElementById(id); if (el) el.addEventListener('click', () => finish(v)); };
    on('rcp-download', 'download');
    on('rcp-without', 'without');
    on('rcp-cancel', 'cancel');
    on('rcp-close', 'cancel');
    if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);   // V123 (3A)
  });
}

// Preview modal (Q5=C): show the PDF with Share + Download + Close. Built
// directly in the DOM rather than through render() so it overlays the current
// screen without a view change.
// v35: adds a "Quick adjust" row that rebuilds the PDF in place when common
// settings are toggled, and an "Edit report settings" deep-link that returns here.
// v38: MULTI-PAGE PREVIEW. Previously an <iframe src="blob:"> that iOS only
// rendered page 1 of (hence the old "page 1 of N" note). Now, when the PDF.js
// engine can be loaded (pdfpreview.js — lazy, same-origin, SW-cached), every
// page is rendered to a stacked, scrollable column of <canvas> nodes. If the
// engine can't load (first-ever preview while offline), it falls back to the
// old single-page iframe + note, so it's never worse than before.
function openReportPreview(doc, session) {
  // Keep the live session id so the settings deep-link can rebuild this preview.
  const sessionId = session.id;
  // V171: a certificate for a job held in the cloud (produceCloudReport).
  const cloudJob = (_reportCloud && _reportCloud.id === session.id) ? _reportCloud : null;

  function pageCountOf(d) {
    try { return d.internal.getNumberOfPages(); } catch (e) { return 1; }
  }

  // Build (or rebuild) all the per-doc bits: blob, url, page count.
  let blob, url, pages;
  function refreshDocState(d) {
    blob = d.output('blob');
    url = URL.createObjectURL(blob);
    pages = pageCountOf(d);
  }
  refreshDocState(doc);

  const filename = reportFilename(session);
  const baseName = filename.replace(/\.pdf$/i, '');

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.id = 'report-preview-backdrop';
  backdrop.style.zIndex = '400';

  const sheet = document.createElement('div');
  sheet.className = 'report-preview-sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', 'Report preview');

  const rs = reportRs();

  // v35: quick-adjust toggle row. Each flips a reportSettings field, saves, and
  // rebuilds the PDF in place. Signature side only shown when a signature exists.
  function quickAdjustHTML() {
    const hasSig = session.combo ? !!session.combo.sig : !!((typeof signatureForCert === 'function') ? signatureForCert(session, rs) : rs.signature);   // V182
    const chip = (action, on, label) =>
      `<button class="qa-chip ${on ? 'on' : ''}" id="qa-chip-${action}" aria-pressed="${on ? 'true' : 'false'}" data-qa="${action}">${on ? icon('check') + ' ' : ''}${label}</button>`;
    return `
      <div class="report-qa-row">
        ${chip('fails', rs.showFails, 'List all items')}
        ${chip('calibration', rs.showCalibration, 'Calibration')}
        ${chip('signature', rs.declaration, 'Declaration')}
        ${chip('photos', rs.showPhotos, 'Photos')}
        ${chip('remedial', rs.showRemedial === true, 'Remedial actions')}
        ${hasSig ? chip('sigside', rs.signaturePosition === 'right', 'Signature right') : ''}
      </div>
    `;
  }

  // v38: the page-1-only note is only relevant in the iframe FALLBACK path now.
  // When canvases render, all pages are visible and no note is shown.
  function fallbackNoteHTML() {
    return pages > 1
      ? `<div class="report-page-note">Showing page 1 of ${pages} here. Connect to the internet once to enable the full multi-page preview; meanwhile tap <strong>Share / Save</strong> to view or send the full ${pages}-page report.</div>`
      : '';
  }

  // The view area starts as a "preparing…" placeholder. After the sheet mounts
  // we try the canvas renderer; on success it fills with pages, on failure we
  // swap in the iframe fallback (renderPreviewView below).
  function viewAreaHTML() {
    return `<div class="report-preview-view" id="report-preview-view">
        <div class="report-preview-loading" id="report-preview-loading">${waitHTML('Preparing preview…', 'disc')}</div>
      </div>`;
  }

  function buildSheetHTML() {
    return `
      <div class="report-preview-bar">
        <button class="btn-secondary" id="report-preview-close">Close</button>
        <span class="report-preview-title">Report preview</span>
        <button class="btn-primary" id="report-preview-share">Share / Save</button>
      </div>
      ${viewAreaHTML()}
      <div class="report-preview-fallback">
        <div class="report-qa-label">Quick adjust</div>
        ${quickAdjustHTML()}
        ${(_reportRsUse || _reportCloud || !settingsPageVisible('settingsReport')) ? '' : `<button class="btn-secondary report-edit-settings-btn" id="report-edit-settings">${icon('settings')} Edit report settings</button>`}
        <label class="label report-filename-label" for="report-filename-input">File name</label>
        <div class="report-filename-row">
          <input class="input report-filename-input" id="report-filename-input" value="${baseName.replace(/"/g, '&quot;')}" autocapitalize="off" autocomplete="off" spellcheck="false">
          <span class="report-filename-ext">.pdf</span>
        </div>
        <button class="btn-secondary" id="report-preview-download">Download PDF</button>
      </div>
    `;
  }

  // v38: render the current blob into the view area. Tries the multi-page canvas
  // path first (loading PDF.js lazily if needed); on any failure shows the
  // single-page iframe fallback. Token-guarded so a slow render that finishes
  // after a rebuild or close is discarded.
  let _renderToken = 0;
  function renderPreviewView() {
    const myToken = ++_renderToken;
    const view = document.getElementById('report-preview-view');
    if (!view) return;

    function showIframeFallback() {
      if (myToken !== _renderToken) return;
      view.innerHTML =
        `${fallbackNoteHTML()}` +
        `<iframe class="report-preview-frame" src="${url}" title="Report preview"></iframe>`;
    }

    if (typeof loadPdfJsEngine !== 'function' || typeof renderPdfPagesToContainer !== 'function') {
      showIframeFallback();
      return;
    }

    loadPdfJsEngine()
      .then(() => {
        if (myToken !== _renderToken) return;
        const pagesWrap = document.createElement('div');
        pagesWrap.className = 'report-preview-pages';
        pagesWrap.id = 'report-preview-pages';
        view.appendChild(pagesWrap);   // V205: "Preparing preview…" stays until the first page is drawn
        return renderPdfPagesToContainer(blob, pagesWrap, () => { const say = document.getElementById('report-preview-loading'); if (say) say.remove(); });
      })
      .then((count) => {
        if (myToken !== _renderToken) return;
        if (typeof count === 'number') pages = count;
      })
      .catch(() => { showIframeFallback(); });
  }

  sheet.innerHTML = buildSheetHTML();

  function currentFilename() {
    const inp = document.getElementById('report-filename-input');
    let n = inp ? inp.value : baseName;
    n = fileSafe(n);   // V87: same rule as reportFilename()
    if (!n) n = 'PAT Report';
    return `${n}.pdf`;
  }

  // Preserve the typed filename across an in-place rebuild.
  function currentBaseName() {
    const inp = document.getElementById('report-filename-input');
    return inp ? inp.value : baseName;
  }

  function cleanup() {
    _renderToken++;
    _reportRsUse = null;   // V170: the business's copy was for this certificate only
    _reportCloud = null;   // V171: so was the cloud job
    URL.revokeObjectURL(url);
    backdrop.remove();
    sheet.remove();
    if (typeof focusSheetClosed === 'function') focusSheetClosed();   // V123 (3A)
  }

  // v35: rebuild the PDF after a quick-adjust change, keeping the modal open and
  // the typed filename. Revokes the old blob URL first to avoid leaks.
  // V129 (2A): qaAction = the chip tapped. The rebuild replaces the sheet's
  // markup, so VoiceOver would drop to the top; it goes back on that chip.
  function rebuild(qaAction) {
    const keepName = currentBaseName();
    URL.revokeObjectURL(url);
    let d;
    try { d = buildReportDoc(session, (_reportPhotoCache.sessionId === session.id) ? _reportPhotoCache : null); }
    catch (e) { openInfoSheet({ title: 'Couldn\u2019t rebuild the report', message: 'Something went wrong rebuilding the report. Please try again.' + (typeof faultCaught === 'function' ? faultCaught('report', e) : '') }); return; }
    refreshDocState(d);
    sheet.innerHTML = buildSheetHTML();
    const inp = document.getElementById('report-filename-input');
    if (inp) inp.value = keepName;
    wireSheet();
    renderPreviewView();
    if (qaAction && typeof focusControl === 'function') {
      try { focusControl(document.getElementById('qa-chip-' + qaAction)); } catch (e) {}
    }
  }

  // v35: quick-adjust handler — flip the field, persist, rebuild.
  // v64: async, for the Photos chip only. Every other chip is a pure settings
  // flip and rebuilds instantly; switching photos ON for the first time in this
  // preview has to read and re-encode them first. ensureReportPhotos caches, so
  // toggling off and back on never re-encodes.
  async function onQuickAdjust(action) {
    // V170 (1A): a business's certificate — the chip changes this certificate
    // only (reportRs is the cloud's copy); never the business's settings.
    const q = reportRs();
    if (action === 'fails')        q.showFails = !q.showFails;
    else if (action === 'calibration') q.showCalibration = !q.showCalibration;
    else if (action === 'signature')   q.declaration = !q.declaration;
    else if (action === 'sigside')      q.signaturePosition = (q.signaturePosition === 'right') ? 'left' : 'right';
    else if (action === 'photos')       q.showPhotos = !q.showPhotos;
    else if (action === 'remedial')     q.showRemedial = !(q.showRemedial === true);   // V95 (7A)
    if (!_reportRsUse) saveReportSettings();
    if (action === 'photos' && q.showPhotos === true) {
      try { _setReportPhotoCache(await ensureReportPhotos(session)); }
      catch (e) { console.error('Photo collection failed (non-fatal).', e); }
    }
    rebuild(action);
  }

  // Wire all the sheet's controls (called on open and after each rebuild).
  function wireSheet() {
    document.getElementById('report-preview-close').addEventListener('click', cleanup);
    // V100 (2B): a certificate that leaves the phone is "made" — it stamps the
    // job's reportAt, which clears the not-exported reminder for a locked job.
    // Opening the preview alone does not; a cancelled share does not.
    // V171 (5A): a job from the cloud — written onto the job there, with who made it.
    const made = () => {
      const said = () => sayCard('tick', 'Certificate made', session.site || session.name || '');   // V220. Off: nothing, as before
      if (cloudJob) { Promise.resolve(_reportCloudMade(cloudJob, session)).then((ok) => { if (ok) said(); }, () => {}); return; }
      if (typeof noteReportMade === 'function') noteReportMade(session.id);
      said();
    };
    document.getElementById('report-preview-download').addEventListener('click', () => {
      triggerDownload(blob, currentFilename());
      made();
    });
    document.getElementById('report-preview-share').addEventListener('click', async () => {
      if (await shareOrDownloadReport(blob, currentFilename())) made();
    });
    // V129: wired by the ids the markup drew (qa-chip-<action>), read from the
    // markup itself so a new chip needs no list kept beside it — and so the
    // harness can press the same buttons the phone does.
    for (const m of String(sheet.innerHTML).matchAll(/id="qa-chip-([a-z]+)"/g)) {
      const qa = m[1];
      const btn = document.getElementById('qa-chip-' + qa);
      if (btn) btn.addEventListener('click', () => { onQuickAdjust(qa).catch(() => {}); });
    }
    // Deep-link to Report Settings, returning to a fresh preview afterwards.
    const editBtn = document.getElementById('report-edit-settings');
    if (editBtn) editBtn.addEventListener('click', () => {
      cleanup();
      state.reportPreviewReturnSessionId = sessionId;
      setView('settingsReport');
    });
  }

  backdrop.addEventListener('click', cleanup);
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  wireSheet();
  renderPreviewView();
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);   // V123 (3A)
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Share via the OS share sheet (mirrors shareOrDownloadCSV); fall back to a
// direct download where file-sharing isn't supported.
async function shareOrDownloadReport(blob, filename) {
  if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare && typeof File === 'function') {
    try {
      const file = new File([blob], filename, { type: 'application/pdf' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return true;
      }
    } catch (err) {
      if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) return false;   // V100: not shared
    }
  }
  triggerDownload(blob, filename);
  return true;
}
