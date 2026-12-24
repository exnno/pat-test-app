/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   151 — V204: certificate looks, and the Preview (certlook.js; R110).
     151a  the choice: absent until made; junk; who starts on what; templates; saved and shared.
     151b  Classic is untouched; Modern and Bold print everything Classic does.
     151c  a signature never alone; later pages; pale colours; nothing filled in.
     151d  the combined certificate.
     151e  the made-up job: your settings unsaved, SAMPLE, no number taken, nothing left borrowed.
     151f  the page: the picker, Preview, the panel beside the form.
     151g  without certlook.js; release V204.
   ⚠ CANNOT PROVE: how it looks. Real Chrome did; and 28 Classic certificates drew the same as V203's, operator for operator. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const { tap, html } = require('./103-v164.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function engine(rs) {
  const app = freshApp();
  for (const k of ['Blob', 'TextEncoder', 'TextDecoder', 'URL', 'atob', 'btoa']) app.sandbox[k] = globalThis[k];
  app.run(read('jspdf.umd.min.js')); app.run(read('jspdf.plugin.autotable.min.js'));
  set(app, rs); return app;
}
const set = (app, rs) => app.run(`state.reportSettings = normaliseReportSettings(${J(Object.assign({ enabled: true, companyName: 'Ashdown', companyAddress: 'Mill Lane', certEnabled: true, retestEnabled: true, retestMonths: 12, declarationText: 'ZZDECLARED' }, rs))}); state.readingsEnabled = true`);
const job = (n, x) => Object.assign({ id: 'j', name: 'Mill', site: 'Harwood \u2014 Mill House', date: '2026-12-22', engineer: 'Alex Reed', certNo: 'APT-7', locked: true, notes: 'ZZNOTE', tester: { make: 'Seaward', model: 'P250', serial: 'SN9', calDate: '2026-03-02', calCertNo: 'CAL-8', calDue: '2027-03-02' },
  items: Array.from({ length: n }, (_, i) => ({ id: 'i' + i, assetNo: String(101 + i), itemType: 'Kettle', location: 'Bay', result: i === 1 ? 'fail' : 'pass', notes: i === 1 ? 'Cut' : '' })) }, x);
// The words, and everything drawn, on each page of a real PDF.
function read_(raw) {
  const out = []; let at = 0;
  for (;;) {
    const a = raw.indexOf('stream\n', at); if (a < 0) break;
    const b = raw.indexOf('endstream', a); at = b + 9;
    let s = ''; try { s = zlib.inflateSync(Buffer.from(raw.slice(a + 7, b), 'latin1')).toString('latin1'); } catch (e) { continue; }
    if (/ Tf|Tj/.test(s)) out.push({ ops: s, words: Array.from(s.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)).map(m => m[1].replace(/\\([()\\])/g, '$1')).join('\n') });
  }
  return out;
}
const pages = (app, s) => read_(app.run(`buildReportDoc(${J(s)}, _emptyPhotoData('j')).output()`));
const all = (p) => p.map(x => x.words).join('\n');
const fill = (r, g, b) => [r, g, b].map(v => String(Math.round(v / 255 * 100) / 100).replace(/^0$/, '0.')).join(' ');
const styleOf = (app) => app.run('state.reportSettings.style');
const page = (app, v) => { app.run(`state.welcomeSeen = true; state.view = '${v || 'settingsReport'}'; render()`); return html(app); };

module.exports = async function run() {
  await t.group('151a — the choice', () => {
    const app = freshApp(), norm = (x) => app.fn('normaliseReportSettings')(x);
    t.eq('style' in norm({}), false, 'nothing chosen: no key, so nothing is sent again'); t.eq('style' in app.fn('makeDefaultReportSettings')(), false, '…nor among the defaults'); t.eq('style' in norm({ style: 'fancy' }), false, 'junk: dropped'); t.eq(norm({ style: 'bold' }).style, 'bold', 'kept');
    const of = (x) => app.fn('certLookOf')(x); t.deepEq([of({}), of({ style: 'classic' }), of({ style: 'modern' }), of({ style: 'constructor' }), of(null)], ['', '', 'modern', '', ''], 'absent, junk and Classic are Classic');
    const on = (prep) => { const a = freshApp(); a.run(`state.sessions = []; state.reportSettings = makeDefaultReportSettings(); ${prep || ''}`); a.run("CHANGE_ACTIONS['report-enabled'](true)"); return a; };
    t.eq(styleOf(on()), 'modern', 'first time switched on: Modern (4A)'); t.eq(JSON.parse(on().run('localStorage.getItem(REPORT_SETTINGS_KEY)')).style, 'modern', '…saved');
    t.eq(styleOf(on("state.reportSettings.certNextNumber = 9")), undefined, 'numbers used before: left on Classic'); t.eq(styleOf(on("state.sessions = [{ id: 'a', items: [], reportAt: '2026-01-01T00:00:00Z' }]")), undefined, '…or a certificate made'); t.eq(styleOf(on("state.reportSettings.style = 'bold'")), 'bold', '…or a look chosen'); t.eq(styleOf(on('state.reportSettings.enabled = true')), undefined, '…or on already');
    const back = on('state.reportSettings.enabled = true'); back.run("CHANGE_ACTIONS['report-enabled'](false); CHANGE_ACTIONS['report-enabled'](true)"); t.eq(styleOf(back), 'classic', 'off and on again: still Classic');
    const wiz = freshApp(); wiz.run('state.sessions = []; state.reportSettings = makeDefaultReportSettings(); state.wizardStep = 4; state.wizardReportsOn = true; wizardNextStep()'); t.eq(styleOf(wiz), 'modern', 'switched on in the first-time setup: Modern');
    const tp = freshApp(); tp.sandbox.openConfirmSheet = (o) => o.onConfirm(); tp.run("state.reportSettings = normaliseReportSettings({ enabled: true, style: 'bold' }); state.reportTemplates = [{ id: 'old', name: 'Old', settings: { enabled: true } }]; applyReportTemplate('old')"); t.eq(styleOf(tp), 'bold', 'a template from before the looks leaves it alone');
    tp.run("state.reportSettings = normaliseReportSettings({ enabled: true }); saveCurrentAsTemplate('Mine'); state.reportSettings.style = 'bold'; applyReportTemplate(state.reportTemplates[1].id)"); t.eq(styleOf(tp), 'classic', '…one saved now carries its own, Classic too');
    const h = (x) => app.run(`JSON.stringify(_syncReportProjection(${J(x)}))`); t.eq(h({ enabled: true }).includes('style'), false, 'sync: nothing until chosen'); t.includes(h({ style: 'bold' }), '"style":"bold"', '…then it goes'); t.includes(app.run("state.reportSettings.style = 'bold'; JSON.stringify(_bizCertSettings())"), '"style":"bold"', 'and with the business’s');
    t.includes(read('sync.js'), "['style', 'Look']", 'named when two phones differ'); t.eq(app.run('HISTORY_CERT_WORDS.style'), 'Look', '…and in History');
  });

  await t.group('151b — Classic untouched; the others print what it prints', () => {
    const app = engine({}), s = job(12), classic = pages(app, s); set(app, { style: 'classic' }); t.eq(J(pages(app, s)), J(classic), 'Classic chosen is Classic untouched');
    t.includes(classic[0].words, 'Items tested: 12    Passed: 11    Failed: 1', '…its own line of counts'); t.excludes(all(pages(engine({}), job(60))), 'Certificate APT-7', '…and no line on later pages, as ever');
    const must = ['Ashdown', 'Mill Lane', 'Portable Appliance Test Report', 'APT-7', 'Harwood', 'Mill House', '22/12/2026', 'Alex Reed', 'Seaward P250', 'SN9', '02/03/2026', 'CAL-8', '02/03/2027', 'December 2027', 'ZZNOTE', 'Asset ID', '101', '112', 'Cut', 'ZZDECLARED', 'Page 1 of 1'];
    for (const k of ['modern', 'bold']) { set(app, { style: k }); const p = pages(app, s), w = all(p); for (const x of must) t.includes(w, x, `${k}: ${x}`); t.eq(p.length, 1, k + ': one page'); t.includes(w, '\n11\n', k + ': the passes counted'); t.notEq(J(p), J(classic), k + ': not Classic');
      set(app, { style: k, showEngineer: false, showInstrument: false, showCalibration: false, showFails: false }); const q = all(pages(app, s)); for (const x of ['Alex Reed', 'Seaward', 'SN9', 'CAL-8', 'Cut', '\n102\n']) t.excludes(q, x, `${k}, switched off: no ${x.trim()}`); t.excludes(q, 'test equipment', k + ': no empty table'); }
    set(app, { style: 'modern' }); t.includes(all(pages(app, s)), 'Engineer and test equipment', 'Modern: the engineer’s part'); for (const x of ['Seaward P250', 'CAL-8']) t.eq(all(pages(app, s)).split(x).length - 1, 1, `…${x} said once`); set(app, { style: 'modern', showInstrument: false, showCalibration: false }); t.includes(all(pages(app, s)), 'Engineer\n', '…named for what is in it'); t.excludes(all(pages(app, s)), 'and test equipment', '…only');
    set(app, { style: 'bold', headerColor: '#ff0000' }); const b = pages(app, s)[0].ops; t.eq(b.split('0.11 0.471 0.243 rg').length - 1, 11, 'Bold: every pass in green'); t.eq(b.split('0.69 0.149 0.149 rg').length - 1, 1, '…the fail in red');
    set(app, { style: 'bold' }); const r = job(12); r.items.forEach((i) => { i.readings = { class: 'I', earth: '0.05', polarity: true }; }); t.includes(all(pages(app, r)), 'Polarity', 'readings, and its heading in one piece');
  });

  await t.group('151c — signatures, later pages, odd settings', () => {
    const app = engine({ signature: PNG });
    for (const k of ['modern', 'bold']) { set(app, { style: k, signature: PNG }); let held = 0; for (let n = 14; n < 36; n++) { const p = pages(app, job(n)), last = p[p.length - 1].words; if (!last.includes('Signed:') || !last.includes('Asset ID')) t.ok(false, `${k}, ${n} items: the signature is alone`); if (p.length > 1 && !p[0].words.includes('\n' + (101 + n - 5) + '\n') === false && !p[0].words.includes('\n' + (101 + n - 4) + '\n')) held++; const w = all(p); for (let i = 0; i < n; i++) if (w.split('\n').filter(x => x === String(101 + i)).length !== 1) t.ok(false, `${k}, ${n} items: ${101 + i} isn’t there once`); }
      t.ok(held > 0, k + ': the last four go with it'); const p = pages(app, job(60)); t.includes(p[1].words, 'Harwood, Mill House', k + ': whose it is, on page 2'); t.includes(p[1].words, 'Certificate APT-7', '…and its number'); set(app, { style: k, certEnabled: false }); t.excludes(all(pages(app, job(60))), 'APT-7', '…unless numbers are off'); }
    set(app, { style: 'bold', headerColor: '#ffee00', accentColor: '#ffffff' }); t.excludes(pages(app, job(3))[0].ops, 'BT\n/F2 19 Tf\n21.85 TL\n1. 0.93 0. rg', 'a pale colour is never used for words on white'); t.deepEq(app.fn('_certInk')([255, 238, 0]), [40, 40, 40], '…dark grey instead'); t.deepEq(app.fn('_certInk')([31, 58, 95]), [31, 58, 95], '…a dark one is');
    for (const k of ['modern', 'bold']) { set(app, { style: k, companyName: '', companyAddress: '', logo: '', retestEnabled: false, declaration: false }); t.eq(pages(app, job(0, { notes: '', site: 'X' })).length, 1, k + ': nothing filled in, no items'); set(app, { style: k, logo: 'data:image/png;base64,AAAA' }); t.includes(all(pages(app, job(2))), 'ZZDECLARED', k + ': a bad logo never stops it'); set(app, { style: k }); const p = pages(app, job(3, { notes: 'Long. '.repeat(2500) })); t.ok(p.length > 2 && all(p).includes('103'), k + ': very long notes run onto more pages'); }
  });

  await t.group('151d — the combined certificate', () => {
    const mk = (app) => read_(app.run(`buildReportDoc(combineMerge([{ u: 'a', id: '1', who: 'Ed', doc: ${J(job(5))} }, { u: 'b', id: '2', who: 'Tom', doc: Object.assign(${J(job(2))}, { items: [{ id: 'q', assetNo: '900', itemType: 'Fan', result: 'pass' }] }) }], { id: 'c', no: 'BC-1', signed: '2026-12-22T10:00:00Z', sig: '', own: false, by: 'Ashdown' }), null).output()`));
    const app = engine({}), was = J(mk(app)); set(app, { style: 'modern' }); t.eq(J(mk(app)), was, 'Classic or Modern: as it was'); set(app, { style: 'bold' }); const b = mk(app); t.notEq(J(b), was, 'Bold follows');
    for (const x of ['Certificate BC-1', 'Engineers and test equipment', 'Ed', 'Tom', '101 to 105', '900', 'recommended retest', 'December 2027', 'ZZDECLARED', 'Ed: ZZNOTE']) t.includes(all(b), x, 'Bold: ' + x);
    const main = b[0].ops; t.includes(main, '0.11 0.47 0.24 rg', '…results in colour');
  });

  await t.group('151e — the made-up job', () => {
    const app = engine({ style: 'bold', certPrefix: 'APT-', certNextNumber: 41 }); app.run("state.sessions = []; saveReportSettings()"); const before = app.run('localStorage.getItem(REPORT_SETTINGS_KEY)');
    app.run("state.reportSettings.companyName = 'Not saved yet'; _reportRsUse = null; _reportCloud = null"); app.sandbox.navigator = app.sandbox.navigator || {};
    const p = read_(app.run('certSampleDoc().output()')), w = all(p);
    t.includes(w, 'Not saved yet', 'with what isn’t saved'); t.includes(w, 'APT-0041', 'the next number shown'); t.eq(app.run('state.reportSettings.certNextNumber'), 41, '…never taken'); t.eq(app.run('localStorage.getItem(REPORT_SETTINGS_KEY)'), before, '…nothing saved'); t.eq(app.run('state.sessions.length'), 0, '…no job made');
    t.ok(p.every(x => x.words.includes('SAMPLE')), 'SAMPLE on every page'); t.includes(w, '\n30\n', '30 items'); t.includes(w, '\n2\n', '…2 fails'); t.includes(w, 'Earth', 'readings, being on');
    t.eq(app.run('[_reportRsUse, _reportCloud].every(x => x === null)'), true, 'what it borrowed is back'); app.run("_reportRsUse = { a: 1 }; const _r = buildReportDoc; buildReportDoc = () => { throw new Error('no'); }; try { certSampleDoc(); } catch (e) {} buildReportDoc = _r;"); t.eq(app.run('_reportRsUse.a'), 1, '…even when the drawing fails'); app.run('_reportRsUse = null');
    app.run('state.readingsEnabled = false'); t.excludes(all(read_(app.run('certSampleDoc().output()'))), 'Earth', 'readings off: none'); t.includes(w, 'Example Tester 200', 'no tester of your own: a made-up one');
    app.run("state.instruments = [makeInstrument({ id: 'm', make: 'Kew', model: '9' })]; state.activeInstrumentId = 'm'"); t.includes(all(read_(app.run('certSampleDoc().output()'))), 'Kew 9', '…yours when you have one');
    t.excludes(read('certlook.js').replace(/\/\/.*/g, ''), 'stampCertNumber', 'it can’t take a number');
  });

  await t.group('151f — the page', async () => {
    const app = freshApp(); app.run("state.reportSettings = normaliseReportSettings({ enabled: true })"); let h = page(app);
    t.includes(h, 'id="cert-look-classic" data-action="cert-look" data-arg="classic" aria-pressed="true"', 'nothing chosen: Classic is lit'); t.includes(h, 'id="cert-preview-btn"', 'Preview beside Save'); t.excludes(h, 'See a sample', '…called Preview (Peter)'); t.includes(page(app, 'settingsReportContent'), 'id="cert-preview-btn"', '…on both pages');
    page(app); tap(app, 'cert-look', 'bold'); t.eq(styleOf(app), 'bold', 'tapped'); t.eq(JSON.parse(app.run('localStorage.getItem(REPORT_SETTINGS_KEY)')).style, 'bold', '…and saved'); t.includes(html(app), 'data-arg="bold" aria-pressed="true"', '…and lit'); app.fn('certLookPick')('junk'); t.eq(styleOf(app), 'bold', 'junk: nothing');
    app.run("state.reportSettings.headerColor = '\"><i>'"); t.excludes(page(app), '"><i>', 'a colour is only ever a colour');
    app.run("businessCertReadOnly = () => 'Big Co'"); h = page(app); t.excludes(h, 'cert-look', 'an Engineer in a team: no choice'); t.excludes(h, 'cert-preview-btn', '…no Preview');
    // The panel: one node, kept through a repaint, only where there is room.
    const pc = freshApp(); pc.run(`state.reportSettings = normaliseReportSettings({ enabled: true }); globalThis._drawn = []; _certSampleInto = (box) => { _drawn.push(state.reportSettings.companyName); return globalThis._wait || Promise.resolve(); };
      globalThis._mk = (w) => { const f = document.createElement('div'); f.classList = { s: new Set(), add(x) { this.s.add(x); }, remove(x) { this.s.delete(x); } }; f.parentElement = { clientWidth: w }; f.kids = []; f.appendChild = (n) => { f.kids.push(n); n.parentNode = f; }; return f; };
      globalThis._node = () => { const d = (c) => ({ className: c, firstChild: 1, textContent: '', classList: { remove() {} }, replaceWith() {}, remove() { this.gone = true; } }); return { pages: d('p'), say: d('s'), clientWidth: 400, setAttribute() {}, appendChild(n) { this.last = n; }, querySelector(q) { return /say/.test(q) ? this.say : this.pages; }, remove() { this.parentNode = null; } }; };`);
    pc.run("state.view = 'settingsReport'; const _ce = document.createElement; document.createElement = (n) => n === 'aside' ? _node() : _ce.call(document, n)");
    const at = (w) => pc.run(`globalThis._f = _mk(${w}); _certPanelForm = () => state.view === 'settingsReport' ? _f : null; certPanelAfterRender()`);
    at(600); t.eq(pc.run('_certPanel === null && !_f.classList.s.has("cl-side")'), true, 'a phone: no panel'); at(1100); await tick(3); t.eq(pc.run('_f.classList.s.has("cl-side") && _f.kids[0] === _certPanel.node'), true, 'room: beside the form'); t.eq(pc.run('_drawn.length'), 1, '…drawn');
    pc.run('globalThis._n = _certPanel.node'); at(1100); await tick(3); t.eq(pc.run('_f.kids[0] === _n'), true, 'a repaint: the same panel put back'); t.eq(pc.run('_drawn.length'), 1, '…not drawn again for nothing');
    pc.run("state.reportSettings.companyName = 'New'"); at(1100); await tick(3); t.eq(pc.run('_drawn.join()'), ',New', 'something changed: drawn');
    pc.run("captureReportTextInputs = () => { state.reportSettings.companyName = 'Typed'; }; globalThis.setTimeout = (f) => { globalThis._go = f; return 1; }; certPanelTyped()"); t.eq(pc.run('_drawn.length'), 2, 'typing: not on every key'); pc.run('_go()'); await tick(3); t.eq(pc.run('_drawn[2]'), 'Typed', '…a moment after the last');
    const late = pc.run("(() => { let ok; _wait = new Promise(r => { ok = r; }); state.reportSettings.companyName = 'A'; const a = certPanelDraw(); _wait = Promise.resolve(); state.reportSettings.companyName = 'B'; const b = certPanelDraw(); return b.then(() => { ok(); return a; }); })()"); t.eq(await late, false, 'an older drawing finishing late is thrown away');
    pc.run("state.view = 'settings'; certPanelAfterRender()"); t.eq(pc.run('_certPanel'), null, 'left the page: gone'); t.includes(read('dispatch.js'), "if (typeof certPanelTyped === 'function') certPanelTyped();", 'every key reaches it');
    const pv = freshApp(); pv.run("state.reportSettings = normaliseReportSettings({ enabled: true }); globalThis._cap = 0; const _cr = captureReportTextInputs; captureReportTextInputs = () => { _cap++; _cr(); }; _certSampleInto = () => Promise.reject(new Error('x'))"); page(pv); pv.run('_cap = 0; unsavedChanges = () => false'); pv.sandbox.console = Object.assign({}, console, { error() {} }); tap(pv, 'cert-preview'); await tick(3); t.ok(pv.run('_cap') > 0, 'Preview reads what is typed first'); t.includes(read('certlook.js'), 'say.textContent = CERT_SAMPLE_FAILED;', 'it couldn’t be drawn: said');
  });

  await t.group('151g — without certlook.js; release V204', () => {
    const no = engine({ style: 'bold' }); no.run("for (const k of Object.keys(globalThis)) if (/^_?cert(Look|Sample|Panel|Preview)/.test(k)) globalThis[k] = undefined"); t.includes(all(pages(no, job(4))), 'Items tested: 4    Passed: 3    Failed: 1', 'without it: Classic'); t.includes(page(no), 'id="settings-report-save"', '…the page still draws and saves'); t.eq(no.run("(() => { try { ACTIONS['cert-look']('bold'); ACTIONS['cert-preview'](); CHANGE_ACTIONS['report-enabled'](true); return 'quiet'; } catch (e) { return String(e); } })()"), 'quiet', '…every button quiet');
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V204V204', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v204';", 'cache key pat-v204'); t.includes(read('sw.js'), "'./certlook.js'", 'kept for no signal'); t.includes(read('index.html'), '<script src="certlook.js"></script>', 'loaded');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Certificate looks.</strong>', '…this one'); t.includes(copy, 'until you change them.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V204', 'V203', 'V202']), 'About: three versions'); t.includes(help, 'Certificate looks, and a preview. Choose how', 'V204’s line'); t.includes(help, 'Shared testers. A business can keep one list', 'V203’s'); t.includes(help, 'It is kept for 7 years and nobody can change it', '…and V202’s, the oldest');
  });
};
