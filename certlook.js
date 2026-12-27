// ============== PATGo PWA — V204 — Certificate looks, and the Preview ==============
// (c) 2026 Peter Birchley. All rights reserved.
//
// R110 (24 Dec 2026). Three looks for every certificate, chosen once with the certificate settings:
//   classic — report.js as it always was. NOTHING here is asked for it: byte for byte the same.
//   modern  — the combined certificate's look (combine.js, V183).
//   bold    — a band in the heading colour, coloured counts, PASS / FAIL in colour.
// And the Preview: a made-up job drawn with the settings on the page, saved or not. It never takes
// a certificate number, saves nothing, and says SAMPLE on every page.
//
// OPTIONAL (MAP rule 6): every call into this file is typeof-guarded. Without it: Classic, no Preview.
// The choice is reportSettings.style. ⚠ ABSENT until somebody chooses (sync rule 36): absent = classic.

const CERT_LOOK_NAMES = { classic: 'Classic', modern: 'Modern', bold: 'Bold' };
const CERT_LOOK_SAYS = { classic: 'The look PATGo has always had', modern: 'Counts in boxes, engineer and tester in a table', bold: 'A band of your colour, results in colour' };
const CERT_LOOK_TAIL = 4;             // register rows kept with a signature that would sit alone
// Said in the engineer's part of the page, not among the job's details.
const CERT_LOOK_KIT = ['Engineer', 'Test instrument', 'Tester serial no.', 'Tester calibrated', 'Calibration cert', 'Calibration due'];
const CERT_LOOK_PASS = [28, 120, 62], CERT_LOOK_FAIL = [176, 38, 38];

function certLookId(rs) { return rs && Object.prototype.hasOwnProperty.call(CERT_LOOK_NAMES, rs.style) ? rs.style : 'classic'; }
// What report.js asks: '' for Classic, or the look.
function certLookOf(rs) { const k = certLookId(rs); return k === 'classic' ? '' : k; }

// 4A: somebody who has never made a certificate starts on Modern, as certificates are first switched
// on. `was` = whether they were on. Anyone with one made, or a look chosen, is left alone.
function certLookFirst(rs, was) {
  if (!rs || rs.style || was) return;
  if (rs.certNextNumber > 1 || (state.sessions || []).some(s => s && (s.certNo || s.reportAt))) return;
  rs.style = 'modern';
}

// ---- drawing -------------------------------------------------------------------------------------
function _certInk(rgb) { return contrastColor(rgb)[0] === 0 ? [40, 40, 40] : rgb; }   // a pale colour can't be read on white
function _certColours(rs) { return { head: hexToRgb(rs.headerColor, [40, 40, 40]), accent: hexToRgb(rs.accentColor, [200, 200, 200]) }; }

// The top of page 1 in Bold. Returns the y to go on from.
function _certBoldTop(doc, rs, margin, pageW, certNo) {
  const c = _certColours(rs), on = contrastColor(c.head);
  let logo = null;
  if (rs.logo) {
    try {
      const p = doc.getImageProperties(rs.logo), r = Math.min(132 / p.width, 52 / p.height);
      logo = { w: p.width * r, h: p.height * r };
    } catch (e) { logo = null; }
  }
  const room = pageW - margin * 2 - (logo ? logo.w + 28 : 0);
  doc.setFont(undefined, 'bold'); doc.setFontSize(15);
  const name = rs.companyName ? doc.splitTextToSize(pdfSafe(rs.companyName), room) : [];
  doc.setFont(undefined, 'normal'); doc.setFontSize(9);
  const addr = [];
  String(rs.companyAddress || '').split('\n').forEach(l => { if (l.trim()) addr.push(...doc.splitTextToSize(pdfSafe(l.trim()), room)); });
  const textH = name.length * 17 + addr.length * 12;
  const inner = Math.max(textH, logo ? logo.h + 12 : 0), bandH = inner ? inner + 40 : 22;
  doc.setFillColor(c.head[0], c.head[1], c.head[2]); doc.rect(0, 0, pageW, bandH, 'F');
  doc.setFillColor(c.accent[0], c.accent[1], c.accent[2]); doc.rect(0, bandH, pageW, 4, 'F');
  if (logo) {
    const y = (bandH - logo.h - 12) / 2;
    // A white plate: a logo made for white paper would be lost on the band.
    try { doc.setFillColor(255, 255, 255); doc.roundedRect(margin, y, logo.w + 16, logo.h + 12, 4, 4, 'F'); doc.addImage(rs.logo, 'PNG', margin + 8, y + 6, logo.w, logo.h); } catch (e) { /* a bad logo never blocks the report */ }
  }
  doc.setTextColor(on[0], on[1], on[2]);
  let y = (bandH - textH) / 2 + 13;
  doc.setFont(undefined, 'bold'); doc.setFontSize(15);
  name.forEach(l => { doc.text(l, pageW - margin, y, { align: 'right' }); y += 17; });
  doc.setFont(undefined, 'normal'); doc.setFontSize(9);
  if (name.length) y -= 2;
  addr.forEach(l => { doc.text(l, pageW - margin, y, { align: 'right' }); y += 12; });
  y = bandH + 34;
  const ink = _certInk(c.head);
  doc.setTextColor(ink[0], ink[1], ink[2]); doc.setFont(undefined, 'bold'); doc.setFontSize(19);
  doc.splitTextToSize(pdfSafe(rs.reportTitle || 'Portable Appliance Test Report'), pageW - margin * 2).forEach(l => { doc.text(l, margin, y); y += 21; });
  doc.setFont(undefined, 'normal'); doc.setFontSize(10); doc.setTextColor(90);
  if (certNo) { doc.text(doc.splitTextToSize('Certificate ' + pdfSafe(certNo), pageW - margin * 2), margin, y - 4); y += 12; }
  doc.setTextColor(0);
  return y + 8;
}

// Small label over its value, three to a row. A long value wraps in its own column.
function _certBoldGrid(doc, pairs, margin, pageW, y) {
  const w = (pageW - margin * 2) / 3;
  for (let i = 0; i < pairs.length; i += 3) {
    let most = 1;
    pairs.slice(i, i + 3).forEach((p, k) => {
      doc.setFont(undefined, 'normal'); doc.setFontSize(8); doc.setTextColor(100);
      doc.text(p[0], margin + k * w, y);
      doc.setFont(undefined, 'bold'); doc.setFontSize(10.5); doc.setTextColor(25);
      const lines = doc.splitTextToSize(pdfSafe(p[1]) || ' ', w - 12);
      lines.forEach((l, n) => doc.text(l, margin + k * w, y + 14 + n * 12.5));
      most = Math.max(most, lines.length);
    });
    y += 21 + most * 12.5;
  }
  doc.setTextColor(0);
  return y;
}

// The counts: Modern's plain boxes, Bold's coloured ones with the retest month beside them.
function _certCounts(doc, look, rs, n, margin, pageW, y, retest) {
  const full = pageW - margin * 2, gap = 10;
  if (look === 'modern') {
    const w = (full - gap * 2) / 3;
    [['Items tested', n.tested], ['Passed', n.tested - n.failed], ['Failed', n.failed]].forEach(([label, v], i) => {
      const x = margin + i * (w + gap);
      doc.setFillColor(246, 247, 249); doc.setDrawColor(222, 225, 230); doc.rect(x, y, w, 40, 'FD');
      doc.setFont(undefined, 'normal'); doc.setFontSize(8.5); doc.setTextColor(95); doc.text(label, x + 10, y + 14);
      doc.setFont(undefined, 'bold'); doc.setFontSize(16);
      if (i === 2 && v) doc.setTextColor(170, 30, 30); else doc.setTextColor(20);
      doc.text(String(v), x + 10, y + 32);
    });
    doc.setDrawColor(0);
  } else {
    const c = _certColours(rs), w = retest ? 86 : (full - gap * 2) / 3;
    const boxes = [[String(n.tested), 'tested', c.head, w], [String(n.tested - n.failed), 'passed', CERT_LOOK_PASS, w], [String(n.failed), 'failed', n.failed ? CERT_LOOK_FAIL : [110, 118, 130], w]];
    if (retest) boxes.push([retest, 'recommended retest', c.accent, full - (w + gap) * 3]);
    let x = margin;
    boxes.forEach(([v, label, fill, bw]) => {
      const on = contrastColor(fill);
      doc.setFillColor(fill[0], fill[1], fill[2]); doc.roundedRect(x, y, bw, 42, 4, 4, 'F');
      doc.setTextColor(on[0], on[1], on[2]);
      doc.setFont(undefined, 'bold'); doc.setFontSize(16); doc.text(v, x + 10, y + 20);
      doc.setFont(undefined, 'normal'); doc.setFontSize(8.5); doc.text(label, x + 10, y + 34);
      x += bw + gap;
    });
  }
  doc.setTextColor(0);
  return y + 42;
}

function _certTitle(doc, words, margin, y) { doc.setFont(undefined, 'bold'); doc.setFontSize(11); doc.setTextColor(0); doc.text(words, margin, y); return y + 6; }

// How a table looks. `result` = the Result column (-1 for none), `rows` the items in it.
function certLookTable(look, rs, opts, rows, result) {
  if (look !== 'bold') return opts;
  const c = _certColours(rs), ink = _certInk(c.head);
  return Object.assign({}, opts, {
    theme: 'plain',
    styles: Object.assign({}, opts.styles, { textColor: [30, 30, 30], lineColor: [226, 229, 234], lineWidth: { bottom: 0.6 } }),
    headStyles: { textColor: ink, fontStyle: 'bold', lineColor: c.accent, lineWidth: { bottom: 1.6 } },
    didParseCell: (d) => {
      const it = d.section === 'body' && rows ? rows[d.row.index] : null;
      if (!it) return;
      const fail = it.result === 'fail';
      if (fail && rs.showFails) d.cell.styles.fillColor = [253, 240, 240];
      if (d.column.index === result) {
        d.cell.styles.fontStyle = 'bold';
        d.cell.styles.textColor = fail ? CERT_LOOK_FAIL : it.result === 'pass' ? CERT_LOOK_PASS : [30, 30, 30];
      }
    },
  });
}

// An ordinary job's page 1 down to the register (report.js buildReportDoc). `pairs` as Classic would print them.
function certLookStart(doc, look, rs, o) {
  const { margin, pageW, session } = o, pageH = doc.internal.pageSize.getHeight();
  const n = { tested: session.items.length, failed: session.items.filter(i => i.result === 'fail').length };
  const get = (k) => { const p = o.pairs.find(x => x[0] === k); return p ? p[1] : ''; };
  let y;
  if (look === 'bold') {
    y = _certBoldTop(doc, rs, margin, pageW, get('Certificate no'));
    y = _certBoldGrid(doc, o.pairs.filter(p => p[0] !== 'Certificate no' && p[0] !== 'Recommended retest'), margin, pageW, y);
    y = _certCounts(doc, look, rs, n, margin, pageW, y, get('Recommended retest')) + 18;
  } else {
    y = _drawReportTop(doc, rs, margin, pageW);
    doc.setFontSize(10); doc.setFont(undefined, 'normal');
    y = _drawReportDetails(doc, o.pairs.filter(p => CERT_LOOK_KIT.indexOf(p[0]) === -1), margin, pageW, y) - 10;
    y = _certCounts(doc, look, rs, n, margin, pageW, y, '') + 22;
    const kit = o.pairs.filter(p => CERT_LOOK_KIT.indexOf(p[0]) !== -1);
    if (kit.length) {
      const tester = [get('Test instrument'), get('Tester serial no.') ? 'Serial ' + get('Tester serial no.') : ''].filter(Boolean).join('\n');
      const cal = [get('Tester calibrated') ? 'Calibrated ' + get('Tester calibrated') : '', get('Calibration due') ? 'Due ' + get('Calibration due') : '', get('Calibration cert') ? 'Cert ' + get('Calibration cert') : ''].filter(Boolean).join('\n');
      const cols = [['Engineer', get('Engineer')], ['Test instrument', tester], ['Calibration', cal]].filter(x => x[1]);
      const head = _certColours(rs).head;
      y = _certTitle(doc, !get('Engineer') ? 'Test equipment' : (tester || cal) ? 'Engineer and test equipment' : 'Engineer', margin, y);
      runAutoTable(doc, { startY: y, head: [cols.map(x => x[0])], body: [cols.map(x => pdfSafe(x[1]))], margin: { left: margin, right: margin },
        styles: { fontSize: 8.5, cellPadding: 4, textColor: REPORT_INK }, headStyles: { fillColor: head, textColor: contrastColor(head) }, rowPageBreak: 'avoid' });
      y = doc.lastAutoTable.finalY + 20;
    }
  }
  const notes = String(session.notes || '').trim();
  if (notes) {
    const font = () => { doc.setFont(undefined, 'normal'); doc.setFontSize(9); doc.setTextColor(60); };
    y = _certTitle(doc, 'Notes', margin, y) + 8; font();
    doc.splitTextToSize(pdfSafe(notes), pageW - margin * 2).forEach(l => {
      if (y > pageH - 46) { doc.addPage(); y = margin + 10; font(); }
      doc.text(l, margin, y); y += 12;
    });
    doc.setTextColor(0); y += 10;
  }
  if (y > pageH - 120) { doc.addPage(); y = margin + 10; }
  return look === 'modern' ? _certTitle(doc, 'Items', margin, y) : y - 6;
}

// Whose certificate it is, at the top of every later page. Before the footer pass.
// `to`: the last page to write on; 0 for them all.
function certLookLater(doc, rs, session, margin, pageW, to) {
  const parts = splitSiteSnapshot(session.site), site = parts.site || session.site || session.name || '';
  for (let p = 2; p <= (to || doc.internal.getNumberOfPages()); p++) {
    doc.setPage(p);
    doc.setFont(undefined, 'normal'); doc.setFontSize(8); doc.setTextColor(110);
    doc.text(doc.splitTextToSize(pdfSafe([parts.client, site].filter(Boolean).join(', ')), pageW - margin * 2 - 170)[0] || '', margin, 26);
    if (rs.certEnabled && session.certNo) doc.text('Certificate ' + pdfSafe(session.certNo), pageW - margin, 26, { align: 'right' });
    doc.setTextColor(0);
  }
}

// The combined certificate in Bold (combine.js). Classic and Modern are its own drawing (5A).
function certLookCombined(rs) { return certLookOf(rs) === 'bold'; }
function certLookCombinedStart(doc, rs, o) {
  const y = _certBoldTop(doc, rs, o.margin, o.pageW, (o.pairs.find(p => p[0] === 'Certificate no') || [])[1]);
  const retest = (o.pairs.find(p => p[0] === 'Recommended retest') || [])[1] || '';
  const g = _certBoldGrid(doc, o.pairs.filter(p => p[0] !== 'Certificate no' && p[0] !== 'Recommended retest'), o.margin, o.pageW, y);
  const items = o.session.items;
  return _certCounts(doc, 'bold', rs, { tested: items.length, failed: items.filter(i => i.result === 'fail').length }, o.margin, o.pageW, g, retest) + 22;
}

// ---- choosing one (Company & Branding) -------------------------------------------------------------
function _certLookThumb(k, rs) {
  const h = safeHexColor(rs.headerColor, '#282828'), a = safeHexColor(rs.accentColor, '#c8c8c8');
  const bar = (x, y, w, hh, f) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="${f}"/>`;
  const rows = (y, n, lines) => Array.from({ length: n }, (_, i) => lines ? bar(6, y + i * 7 + 5, 58, 0.8, '#d5d9e0') + bar(8, y + i * 7 + 1, 26, 2, '#8b93a1') + bar(48, y + i * 7 + 1, 9, 2, i === 2 ? '#b02626' : '#1c783e')
    : bar(6, y + i * 7, 58, 6, i === 2 ? '#fae0e0' : i % 2 ? '#ffffff' : '#f0f1f4') + bar(8, y + i * 7 + 2, 26, 2, '#8b93a1') + bar(46, y + i * 7 + 2, 11, 2, '#8b93a1')).join('');
  let s = '';
  if (k === 'bold') s = bar(0, 0, 70, 17, h) + bar(0, 17, 70, 1.5, a) + bar(6, 5, 16, 8, '#fff') + bar(6, 23, 34, 4, h) + bar(6, 32, 12, 8, h) + bar(20, 32, 12, 8, '#1c783e') + bar(34, 32, 12, 8, '#b02626') + bar(48, 32, 16, 8, a) + bar(6, 48, 58, 1.2, a) + rows(51, 6, true);
  else {
    s = bar(6, 6, 14, 7, '#9aa3b2') + bar(42, 6, 22, 3, '#5b6472') + bar(6, 17, 34, 4, '#30363f') + bar(6, 24, 58, 0.9, a) + bar(6, 28, 24, 2, '#8b93a1') + bar(38, 28, 24, 2, '#8b93a1');
    s += k === 'modern' ? [6, 26, 46].map(x => `<rect x="${x}" y="34" width="18" height="8" fill="#f6f7f9" stroke="#cfd4dc" stroke-width=".7"/>`).join('') + bar(6, 46, 58, 4, h) + bar(6, 50, 58, 5, '#f0f1f4') + bar(6, 59, 58, 5, h) + rows(64, 4)
      : bar(6, 32, 24, 2, '#8b93a1') + bar(38, 32, 24, 2, '#8b93a1') + bar(6, 38, 30, 2.5, h) + bar(6, 44, 58, 6, h) + rows(50, 6);
  }
  return `<svg class="cl-thumb" viewBox="0 0 70 96" aria-hidden="true"><rect width="70" height="96" fill="#fff"/>${s}</svg>`;
}
function certLookPickerHTML() {
  const rs = state.reportSettings, at = certLookId(rs);
  return `<div class="settings-section" id="cert-look">
        <h2 class="h2">Look</h2>
        <p class="muted">How your certificates are laid out. It works with any of the colours below${(typeof businessDefault === 'function' && (businessDefault() || {}).n > 1) ? ', and it’s the same for everyone in the business' : ''}. A certificate made again prints in the look chosen now.</p>
        <div class="cl-row" role="group" aria-label="Certificate look">${Object.keys(CERT_LOOK_NAMES).map(k =>
          `<button type="button" class="cl-card${k === at ? ' is-on' : ''}" id="cert-look-${k}" data-action="cert-look" data-arg="${k}" aria-pressed="${k === at ? 'true' : 'false'}">${_certLookThumb(k, rs)}<span class="cl-name">${CERT_LOOK_NAMES[k]}</span><span class="cl-says">${CERT_LOOK_SAYS[k]}</span></button>`).join('')}</div>
      </div>`;
}
// Saved as it is tapped, as the colour themes are.
function certLookPick(k) {
  if (!Object.prototype.hasOwnProperty.call(CERT_LOOK_NAMES, k)) return;
  captureReportTextInputs();
  state.reportSettings.style = k;
  saveReportSettings();
  render();
}

// ---- the made-up job (7A) --------------------------------------------------------------------------
const CERT_SAMPLE_ID = 'certificate-sample';
function certSampleSession(rs) {
  const kinds = ['Kettle', 'Monitor', 'PC', 'Extension Lead', 'Printer', 'Desk Fan', 'Laptop Charger', 'Microwave', 'Fridge', 'Toaster'];
  const rooms = ['Kitchen', 'Office 1', 'Office 2', 'Reception', 'Workshop'], two = ['PC', 'Kettle', 'Microwave', 'Fridge', 'Toaster'];
  const readings = !!state.readingsEnabled || (typeof rulesAnyReadings === 'function' && rulesAnyReadings());
  const start = new Date(todayISO() + 'T09:00:00').getTime(), items = [];
  for (let i = 0; i < 30; i++) {
    const kind = kinds[(i * 7 + 3) % kinds.length], fail = i === 6 || i === 19, one = two.indexOf(kind) !== -1;
    const it = { id: 'sample' + i, assetNo: String(101 + i), itemType: kind, location: rooms[Math.floor(i / 6)], result: fail ? 'fail' : 'pass', notes: fail ? (i === 6 ? 'Damaged plug' : 'Cable cut') : '', ts: new Date(start + i * 240000).toISOString() };
    if (readings) it.readings = one ? { class: 'I', earth: '0.0' + (3 + i % 5), insulation: '>299', polarity: true } : { class: 'II', insulation: '>299' };
    items.push(it);
  }
  const s = { id: CERT_SAMPLE_ID, name: 'Mill House', site: 'Harwood Lettings \u2014 Mill House', date: todayISO(), engineer: state.engineer || 'Alex Reed', notes: '', items };
  const mine = (typeof activeInstrument === 'function') ? activeInstrument() : null;
  if (!mine || !(mine.make || mine.model)) Object.assign(s, { locked: true, tester: { make: 'Example', model: 'Tester 200', calDate: String(Number(s.date.slice(0, 4)) - 1) + s.date.slice(4, 8) + '28', calCertNo: 'CAL-1234', calDue: s.date.slice(0, 8) + '28' } });
  if (rs.certEnabled) s.certNo = certNoFormat(rs, s, rs.certNextNumber);   // shown, never taken
  return s;
}
let _certSamplePic = null;
function _certSamplePhotos(rs, s) {
  const none = _emptyPhotoData(s.id);
  if (rs.showPhotos !== true) return none;
  try {
    if (!_certSamplePic) {
      const c = document.createElement('canvas'); c.width = 480; c.height = 360;
      const g = c.getContext('2d');
      g.fillStyle = '#dfe3e9'; g.fillRect(0, 0, 480, 360); g.fillStyle = '#7b8494'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.fillText('Your photo here', 240, 190);
      _certSamplePic = { dataUrl: c.toDataURL('image/jpeg', 0.8), w: 480, h: 360 };
    }
  } catch (e) { return none; }
  return { sessionId: s.id, groups: [{ item: s.items[6], photos: [_certSamplePic] }], total: 1, printed: 1, omitted: 0, hitCap: false };
}
// The PDF of it. Synchronous, like buildReportDoc: the two borrowed settings are back before anything else runs.
function certSampleDoc() {
  const rs = normaliseReportSettings(state.reportSettings), s = certSampleSession(rs);
  const was = _reportRsUse, cloud = _reportCloud;
  let doc;
  try {
    _reportRsUse = rs; _reportCloud = { id: s.id };   // its readings print whatever this device's switch (V171)
    doc = buildReportDoc(s, _certSamplePhotos(rs, s));
  } finally { _reportRsUse = was; _reportCloud = cloud; }
  for (let p = 1; p <= doc.internal.getNumberOfPages(); p++) {
    doc.setPage(p);
    const w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight();
    doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: 0.1 }));
    doc.setFont(undefined, 'bold'); doc.setFontSize(110); doc.setTextColor(60);
    const half = doc.getTextWidth('SAMPLE') / 2 * Math.SQRT1_2;
    doc.text('SAMPLE', w / 2 - half + 28, h / 2 + half + 28, { angle: 45 });
    doc.restoreGraphicsState(); doc.setTextColor(0);
  }
  return doc;
}
// Its pages, drawn into `box` (which must be on the page: a page is as wide as its box).
function _certSampleInto(box, onPage) {
  return loadReportEngine().then(() => loadPdfJsEngine()).then(() => renderPdfPagesToContainer(certSampleDoc().output('blob'), box, onPage));
}
const CERT_SAMPLE_FAILED = 'The preview couldn’t be drawn. It needs a signal the first time it’s used; after that it works without one.';

// ---- Preview: over the page -------------------------------------------------------------------------
function certPreviewOpen() {
  if (document.getElementById('cert-preview')) return;
  captureReportTextInputs();   // what's typed, as Save would read it. Nothing is saved.
  const sheet = document.createElement('div');
  sheet.id = 'cert-preview'; sheet.className = 'report-preview-sheet';
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Preview');
  sheet.innerHTML = `<div class="report-preview-bar"><button class="btn-secondary" id="cert-preview-close">Close</button><span class="report-preview-title">Preview</span><span class="cl-bar-end"></span></div>
    <div class="report-preview-view"><div class="report-preview-loading" id="cert-preview-say" role="status">${waitHTML('Preparing preview…', 'disc')}</div><div class="report-preview-pages" id="cert-preview-pages"></div></div>
    <p class="cl-foot">A made-up job with your settings${unsavedChanges() ? ', including what you haven’t saved' : ''}. No certificate number is used.</p>`;
  document.body.appendChild(sheet);
  document.getElementById('cert-preview-close').addEventListener('click', certPreviewClose);
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
  const say = document.getElementById('cert-preview-say');
  return _certSampleInto(document.getElementById('cert-preview-pages'), () => { say.remove(); }).then(() => { say.remove(); }, (e) => {
    console.error('Preview failed (non-fatal).', e);
    say.textContent = CERT_SAMPLE_FAILED;
  });
}
function certPreviewClose() {
  const s = document.getElementById('cert-preview');
  if (!s) return;
  s.remove();
  if (typeof focusSheetClosed === 'function') focusSheetClosed();
}
// Beside Save, on both certificate pages.
function certPreviewButtonHTML() {
  return `<button type="button" class="btn-secondary cl-preview-btn" id="cert-preview-btn" data-action="cert-preview">${icon('eye')} Preview</button>`;
}

// ---- Preview: beside the form, where there is room (6A) -----------------------------------------------
// render() rewrites the page, so the panel is one node kept here and put back after each paint. It is
// drawn off to the side and swapped in whole: never blank while it catches up.
const CERT_PANEL_ROOM = 820;
const CERT_PANEL_WAIT = 450;   // after the last key
let _certPanel = null;         // { node, sig, timer, run }

function _certPanelForm() { return REPORT_SETTINGS_VIEWS.indexOf(state.view) !== -1 ? document.getElementById('cert-form') : null; }
function certPanelAfterRender() {
  const form = _certPanelForm();
  if (!form || !form.parentElement || !(form.parentElement.clientWidth >= CERT_PANEL_ROOM)) {
    if (form) form.classList.remove('cl-side');
    if (_certPanel) { clearTimeout(_certPanel.timer); if (_certPanel.node.parentNode) _certPanel.node.remove(); if (!form) _certPanel = null; }
    return;
  }
  if (!_certPanel) {
    const node = document.createElement('aside');
    node.className = 'cl-panel'; node.setAttribute('aria-label', 'Preview');
    node.innerHTML = `<div class="cl-panel-head"><h2 class="h2">Preview</h2><button type="button" class="link-btn" id="cert-panel-big" data-action="cert-preview">Full size</button></div>
      <p class="cl-panel-say" role="status">Preparing preview…</p><div class="cl-panel-pages"></div><p class="cl-foot">A made-up job. It changes as you type, and no certificate number is used.</p>`;
    _certPanel = { node, sig: '', timer: null, run: 0 };
  }
  form.classList.add('cl-side');
  form.appendChild(_certPanel.node);
  certPanelDraw();
}
function certPanelTyped() {
  if (!_certPanel || !_certPanelForm()) return;
  clearTimeout(_certPanel.timer);
  _certPanel.timer = setTimeout(() => { if (_certPanelForm()) { captureReportTextInputs(); certPanelDraw(); } }, CERT_PANEL_WAIT);
}
function certPanelDraw() {
  const p = _certPanel;
  if (!p || !p.node.parentNode) return Promise.resolve(false);
  const width = p.node.clientWidth;
  const sig = JSON.stringify([normaliseReportSettings(state.reportSettings), state.engineer, width]);
  if (sig === p.sig) return Promise.resolve(false);
  p.sig = sig;
  const run = ++p.run, old = p.node.querySelector('.cl-panel-pages'), say = p.node.querySelector('.cl-panel-say');
  const next = document.createElement('div');
  next.className = 'cl-panel-pages cl-drawing';
  p.node.appendChild(next);
  return _certSampleInto(next).then(() => {
    if (_certPanel !== p || run !== p.run) { next.remove(); return false; }
    next.classList.remove('cl-drawing'); old.replaceWith(next); say.textContent = '';
    return true;
  }, (e) => {
    next.remove();
    if (_certPanel === p && run === p.run) { p.sig = ''; if (!old.firstChild) say.textContent = CERT_SAMPLE_FAILED; }
    console.error('Preview failed (non-fatal).', e);
    return false;
  });
}
if (typeof window !== 'undefined' && window.addEventListener) {
  let t = null;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { try { certPanelAfterRender(); } catch (e) { /* only the panel */ } }, 200); });
}
