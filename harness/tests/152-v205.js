/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   152 — V205: the polish list (R111).
     152a  the Certificates page's way to the certificate settings: who, where, and back again.
     152b  one word, "device", for whatever PATGo is on; the old names still find the pages.
     152c  the Jobs list: Sort's words; one tag for a certificate, the other badges kept.
     152d  every Settings row says what it is.
     152e  a report or a Preview is never a blank page while it is drawn.
     152f  the styles; release V205.
   ⚠ CANNOT PROVE: how it looks. Real Chrome did. */
'use strict';
const fs = require('fs'), path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp, withSession, withItem } = require('../fixture');
const { tap, html, BIG, ONE } = require('./103-v164.js').kit;
const { biz, TEAM, SOLO, world, dev, size } = require('./139-v194.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const certs = async (list, w, h) => { const app = await dev(w, h, list, world([], list)); app.run("state.reportSettings.enabled = true; state.jobsTab = 'cloud'; certsOpen()"); await tick(3); return app; };
const LINK = 'data-action="certs-settings"';

module.exports = async function () {
  await t.group('152a — Certificates: a way to its settings, for whoever may change them, and back again', async () => {
    const app = await certs(TEAM, 1440, 900);
    t.eq(app.state().view, 'certificates', 'on the page'); t.includes(html(app), 'Certificate settings</button>', 'a computer: a button in words');
    tap(app, 'certs-settings'); t.eq(app.state().view, 'settingsReport', 'it opens the settings with Look and Preview'); t.eq(app.fn('officeAt')(), 'rules', '…as the tab of Rules & Setup they are');
    t.ok(/data-action="back-to-settings">.*?Certificates<\/button>/.test(html(app)), '…with a way back, named');
    tap(app, 'back-to-settings'); t.eq(app.state().view, 'certificates', 'Back: the Certificates page'); t.eq(app.state().certsReturn, false, '…once');
    tap(app, 'certs-settings'); app.run("setView('settingsReportContent')"); t.eq(app.state().certsReturn, true, 'the other certificate tab: still on the way'); app.run('settingsBackNav()'); t.eq(app.state().view, 'certificates', '…and Save there comes back too');
    tap(app, 'certs-settings'); app.run("setView('businessRules'); _officeState().cert = true; setView('settingsReport')"); t.excludes(html(app), 'data-action="back-to-settings"', 'gone elsewhere since: no way back is offered'); app.run('settingsBackNav()'); t.eq(app.state().view, 'settingsReport', '…and Save stays where it was');
    const up = await certs(TEAM, 820, 1180); t.includes(html(up), 'Certificate settings</button>', 'an upright tablet: the same');
    const ph = await certs(TEAM, 390, 844); t.includes(html(ph), 'aria-label="Certificate settings"', 'a phone: a cog'); tap(ph, 'certs-settings'); t.eq(ph.state().view, 'settingsReport', '…opens them'); tap(ph, 'back-to-settings'); t.eq(ph.state().view, 'certificates', '…and Back returns');
    const solo = await certs(SOLO, 1440, 900); t.includes(html(solo), LINK, 'a sole trader'); tap(solo, 'certs-settings'); t.eq(solo.fn('officeAt')(), 'settings', '…in Settings: a business of one has no Rules & Setup'); tap(solo, 'back-to-settings'); t.eq(solo.state().view, 'certificates', '…and back');
    const off = await certs([biz(BIG, 'office', 3, { def: true })], 1440, 900); t.includes(html(off), LINK, 'the Office');
    for (const w of [1440, 390]) { const tl = await certs([biz(BIG, 'team_leader', 3, { def: true })], w, 900); t.eq(tl.state().view, 'certificates', 'a Team leader has the page'); t.excludes(html(tl), LINK, '…without the settings, which aren’t theirs'); tap(tl, 'certs-settings'); t.eq(tl.state().view, 'certificates', '…nor by a stray tap'); }
    const two = await certs([biz(BIG, 'owner', 3), biz(ONE, 'owner', 1, { def: true })], 1440, 900); two.run(`_officeState().org = ${J(BIG)}; render()`); t.excludes(html(two), LINK, 'another business than the main one on show: this device doesn’t hold its settings');
    const own = await certs([biz(BIG, 'owner', 3, { def: true }), biz(ONE, 'owner', 1)], 1440, 900); t.includes(html(own), LINK, 'the main one on show'); own.run(`_officeState().org = ${J(ONE)}; render()`); t.eq(own.fn('officeOrg')(), ONE, 'a business of one beside it'); t.excludes(html(own), LINK, '…isn’t offered the main one’s settings as its own');
    const no = await certs(TEAM, 390, 844); no.run("for (const k of Object.keys(globalThis)) if (/^_?(render)?[oO]ffice[A-Z]/.test(k)) globalThis[k] = undefined; render()"); t.eq(no.state().view, 'certificates', 'without office.js the page still draws'); t.excludes(html(no), LINK, '…with no cog');
  });

  await t.group('152b — one word for whatever it is on', () => {
    const left = [];
    for (const f of fs.readdirSync(APP_DIR).filter((x) => /\.js$/.test(x) && !/min\.js$|umd\.js$/.test(x))) read(f).split('\n').forEach((l, i) => { if (!/^\s*(\/\/|\*|\/\*|<!--)/.test(l) && /this phone|thisDevice\(|officeDevice\(/i.test(l)) left.push(f + ':' + (i + 1)); });
    t.eq(J(left), '[]', 'no words on a screen say “this phone”');
    const app = freshApp(); const titles = app.run("['settingsStorage','settingsReset','jobManager'].map(k => SETTINGS_PAGE_META[k].title).join('|') + '|' + SETTINGS_CATEGORIES.find(c => c.id === 'catApp').title"); t.eq(titles, 'Device Storage|Reset This Device|Jobs on This Device|Device & Display', 'the pages’ names');
    t.eq(app.run("['settingsStorage','settingsReset','jobManager'].every(k => /\\bphone\\b/.test(SETTINGS_PAGE_META[k].aliases))"), true, 'searching Settings for “phone” still finds them');
  });

  await t.group('152c — the Jobs list: Sort’s words, and one tag for a certificate', () => {
    const app = freshApp(); app.run('state.reportSettings.enabled = true');
    const a = withSession(app, { site: 'Mill' }).id; withItem(app, {}); const b = withSession(app, { site: 'Yard' }).id; withItem(app, {});
    app.run(`(() => { const s = state.sessions.find(x => x.id === ${J(a)}); s.locked = true; s.lockedAt = '2026-12-20T09:00:00.000Z'; s.certNo = 'BT-1'; s.reportAt = '2026-12-20T10:00:00.000Z'; state.view = 'sessions'; render(); })()`);
    const h = html(app); t.includes(h, '>Newest</option>', 'Sort: Newest'); t.excludes(h, 'Date (newest)', '…not cut off after “Date (newe”');
    t.includes(h, 'Certificate BT-1', 'its number'); t.excludes(h, 'title="Certificate made"', '…and not a second tag saying the same');
    app.run(`(() => { const s = state.sessions.find(x => x.id === ${J(a)}); delete s.certNo; render(); })()`); t.includes(html(app), 'title="Certificate made"', 'made with numbering off: the tag is the only sign, so it stays');
    app.run(`(() => { const s = state.sessions.find(x => x.id === ${J(a)}); s.certNo = 'BT-1'; delete s.reportAt; s.exportedAt = '2026-12-20T10:00:00.000Z'; render(); })()`); t.includes(html(app), 'title="Exported"', 'any other badge stays beside a number');
  });

  await t.group('152d — every Settings row says what it is', () => {
    const app = freshApp();
    t.eq(app.run("SETTINGS_CATEGORIES.filter(c => c.id !== 'catCloud').flatMap(c => c.pages).filter(p => p !== 'cloudStorage' && !settingsPageSubtitle(p)).join()"), '', 'none without a line');
    t.eq(app.run("state.readingsEnabled = false; state.scannerEnabled = true; settingsPageSubtitle('settingsReadings') + '|' + settingsPageSubtitle('settingsScanner')"), 'Off|On · scans go into the asset number', 'they say how it is set'); t.eq(app.run("state.readingsEnabled = true; state.scannerEnabled = false; settingsPageSubtitle('settingsReadings') + '|' + settingsPageSubtitle('settingsScanner')"), 'On · earth, insulation, leakage and polarity|Off', '…and follow it');
  });

  await t.group('152e — never a blank page while a report is drawn', async () => {
    const app = freshApp();
    app.run(`log = []; pdfjsLib = { GlobalWorkerOptions: { workerSrc: 'x' }, getDocument: () => ({ promise: Promise.resolve({ numPages: 2, getPage: (n) => Promise.resolve({ getViewport: () => ({ width: 100, height: 100 }), render: () => { log.push('draw ' + n + ' with ' + box.kids); return { promise: Promise.resolve() }; } }) }) }) };
      box = { kids: 0, clientWidth: 300, innerHTML: '', appendChild() { this.kids++; } }; cv = document.createElement; document.createElement = (k) => { const e = cv.call(document, k); e.getContext = () => ({}); return e; };`);
    await app.run("renderPdfPagesToContainer({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)) }, box, (n) => log.push('page ' + n + ' in, ' + box.kids))");
    t.eq(app.run("log.join('; ')"), 'draw 1 with 0; page 1 in, 1; draw 2 with 1; page 2 in, 2', 'each page goes in once drawn, and says so');
    const rep = read('report.js'), at = rep.indexOf("pagesWrap.id = 'report-preview-pages';"), part = rep.slice(at, at + 420); t.excludes(part, "view.innerHTML = ''", 'the report’s “Preparing preview…” isn’t wiped first'); t.includes(part, 'if (say) say.remove();', '…it goes with the first page');
    t.includes(read('certlook.js'), "getElementById('cert-preview-pages'), () => { say.remove(); })", 'the Preview’s too');
  });

  await t.group('152f — the styles; release V205', () => {
    const css = read('styles.css'), rule = (s) => { const i = css.indexOf(s + ' {'); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)); };
    t.includes(rule('.overview-jobdetails'), 'padding: 0 0 8px;', 'Overview’s boxes line up with its table'); t.includes(rule('.overview-action-row'), 'padding: 4px 0 10px;', '…and its buttons');
    t.excludes(rule('.settings-row-sub'), 'nowrap', 'a Settings row’s line is never cut'); t.includes(css, 'select:not([multiple]):not([size]) { -webkit-appearance: none; appearance: none;', 'one arrow for every drop-down'); t.includes(css, '.theme-force-dark select:not([multiple]):not([size]) { background-image:', '…lighter in dark'); t.includes(css, '.settings-section .btn-row { flex-wrap: wrap; }', 'two buttons too wide for the page go one above the other');
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V205V205', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v205';", 'cache key pat-v205');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Tidied up.</strong>', '…this one'); t.includes(copy, 'a button for your certificate settings.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V205', 'V204', 'V203']), 'About: three versions'); t.includes(help, 'Tidied up. The Certificates page has a button', 'V205’s line'); t.includes(help, 'Certificate looks, and a preview. Choose how', 'V204’s'); t.includes(help, 'Shared testers. A business can keep one list', '…and V203’s, the oldest');
  });
};
