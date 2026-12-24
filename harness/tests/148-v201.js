/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   148 — V201: Overview, New job and Job settings on a big screen (R107).
     148a  which page, how much room, the switch; off again everywhere else.
     148b  the items: Notes, and Readings only when the job records them; never drawn on a phone; safe text.
     148c  the parts keep the phone's order; every group is closed; Save is outside the columns.
     148d  the styles never reach a phone; the switch's words.
     148e  release V201.
   ⚠ CANNOT PROVE: how it looks. Real Chrome did: five big sizes, Larger text, dark; and three phone sizes
   pixel for pixel the same as V200.1 on all three pages. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, populated } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const html = (app) => app.doc.getElementById('app').innerHTML;
const cls = (app) => ['en-fill', 'bf-fill', 'bf-up', 'bf-side', 'bf-over', 'bf-set', 'bf-new'].filter((c) => app.doc.body.classList.contains(c)).join(' ');
const show = (app, v) => { app.run(v === 'editSession' ? "state.view = 'overview'; render(); enterEditForTest()" : `state.view = '${v}'; render()`); };
function dev(w, h) {
  const app = populated(), s = app.state(); s.activeId = s.sessions[0].id; s.newForm.show = false;
  app.run(`window.innerWidth = ${w}; window.innerHeight = ${h}; enterEditForTest = () => { ACTIONS['edit-session'](); }`);
  return app;
}
const kids = (h, open) => { const i = h.indexOf(open), re = /<(\/?)div\b[^>]*>/g; re.lastIndex = i; let n = 0, m; while ((m = re.exec(h))) { n += m[1] ? -1 : 1; if (!n) return h.slice(i, m.index); } return ''; };

module.exports = async function run() {
  await t.group('148a — V201: which page, how much room, the switch', async () => {
    const side = dev(1180, 820), up = dev(820, 1180), ph = dev(390, 844), low = dev(844, 390);
    for (const [v, k] of [['overview', 'over'], ['editSession', 'set']]) {
      show(side, v); t.eq(cls(side), 'bf-fill bf-side bf-' + k, v + ' on its side'); show(up, v); t.eq(cls(up), 'bf-fill bf-up bf-' + k, '…upright');
      show(ph, v); t.eq(cls(ph), '', '…a phone: nothing'); show(low, v); t.eq(cls(low), '', '…nor on its side');
    }
    t.eq(side.doc.body.style.getPropertyValue('--en-u'), '1', 'the size it was drawn at, on its side'); t.eq(up.doc.body.style.getPropertyValue('--en-u'), '1', '…and upright');
    side.state().newForm.show = true; show(side, 'sessions'); t.eq(cls(side), 'bf-fill bf-side bf-new', 'New job, open');
    side.run("syncActive = () => true; state.jobsTab = 'cloud'; applyEntryFill()"); t.eq(cls(side), '', '…not on the Business tab'); side.run("syncActive = () => false; applyEntryFill()"); t.eq(cls(side), 'bf-fill bf-side bf-new', '…a tab left over from when signed in doesn’t count');
    side.run("state.jobsTab = 'phone'; state.newForm.show = false; render()"); t.eq(cls(side), '', 'New job shut: the Jobs list as it was');
    for (const v of ['settings', 'sessions']) { show(side, 'overview'); show(side, v); t.eq(cls(side), '', v + ': none left on'); }
    show(side, 'entry'); t.eq(cls(side), 'en-fill', 'the testing screen: its own only'); show(side, 'overview'); t.eq(cls(side), 'bf-fill bf-side bf-over', '…and none of its left on Overview');
    side.run('window.innerWidth = 820; window.innerHeight = 1180; applyEntryFill()'); t.eq(cls(side), 'bf-fill bf-up bf-over', 'turned round: at once, nothing redrawn');
    side.run('setTablet({ on: false })'); t.eq(cls(side), '', 'Fill the screen off: the phone’s'); show(side, 'editSession'); t.eq(cls(side), '', '…Job settings too');
  });
  await t.group('148b — V201: Notes and Readings', async () => {
    const app = dev(1180, 820); app.run("state.readingsEnabled = true; Object.assign(activeSession().items[0], { notes: '<b>Damaged</b>', readings: { class: 'I', earth: '0.08' } })"); show(app, 'overview');
    let h = html(app); t.includes(h, '>Readings</th>', 'readings on: the column'); t.includes(h, '<span>Class I</span> <span>Earth 0.08 Ω</span>', '…what was measured'); t.includes(h, '>Notes</th>', 'Notes'); t.includes(h, 'ov-note">&lt;b&gt;Damaged&lt;/b&gt;</td>', '…as text');
    const count = (x) => { const r = x.slice(x.indexOf('<tbody>')); const row = r.slice(r.indexOf('<tr'), r.indexOf('</tr>')); return [(x.match(/<th /g) || []).length, (row.match(/<td /g) || []).length]; };
    t.deepEq(count(h), [7, 7], 'a cell under every heading');
    app.run('state.readingsEnabled = false; render()'); h = html(app); t.excludes(h, 'Readings</th>', 'readings off: no column'); t.excludes(h, 'Earth 0.08', '…though the item has some'); t.includes(h, '>Notes</th>', '…Notes stays'); t.deepEq(count(h), [6, 6], '…still a cell each');
    app.run('jobReadingsRule = () => true; render()'); t.includes(html(app), 'Readings</th>', 'the business asks for readings on this job: the column');
    app.run('enterSelectionMode ? 0 : 0; state.selectionMode = true; render()'); t.deepEq(count(html(app)), [8, 8], 'ticking items: a cell each too');
    const ph = dev(390, 844); ph.run('window.screen = { width: 390, height: 844 }; state.readingsEnabled = true'); show(ph, 'overview'); t.excludes(html(ph), 'ov-big', 'a phone doesn’t draw them'); t.deepEq(count(html(ph)), [5, 5], '…its five as before');
  });
  await t.group('148c — V201: the same parts, in the phone’s order', async () => {
    const app = dev(390, 844), order = (h, l) => { const at = l.map((x) => h.indexOf(x)); return at.every((n, i) => n > -1 && (!i || n > at[i - 1])) || J(at); };
    show(app, 'overview'); let h = html(app); t.eq(order(h, ['class="ov-cols"', 'class="ov-about"', 'class="progress"', 'id="edit-session-btn"', 'id="session-notes"', 'class="ov-items"', 'id="overview-search"', 'class="overview-body"']), true, 'Overview');
    t.excludes(kids(h, '<div class="ov-about">'), 'overview-body', 'the job’s side is closed before the items'); t.includes(kids(h, '<div class="ov-items">'), '</table>', '…the items in theirs');
    show(app, 'editSession'); h = html(app); t.eq(order(h, ['class="es-job"', 'id="ef-client"', 'id="ef-prefix"', 'class="es-set"', 'id="ef-locked"', 'class="btn-row es-save"', 'id="ef-save"', 'id="ef-dup-btn"']), true, 'Job settings');
    const cols = kids(h, '<div class="es-cols">'); t.includes(cols, 'id="ef-locked"', 'the two columns'); t.excludes(cols, 'id="ef-save"', '…Save outside them'); t.excludes(kids(h, '<div class="es-job">'), 'ef-locked', '…the first one closed');
    app.state().newForm.show = true; show(app, 'sessions'); h = html(app); t.eq(order(h, ['class="nf-where"', 'id="nf-client"', 'id="nf-site"', 'id="nf-place-hint"', 'class="nf-what"', 'id="nf-engineer"', 'id="nf-start"', 'id="nf-submit"', 'id="sessions-list-area"']), true, 'New job');
    t.excludes(kids(h, '<div class="card nf-card">'), 'sessions-list-area', '…its card closed before the list'); t.excludes(kids(h, '<div class="nf-where">'), 'nf-engineer', '…and the first column');
  });
  await t.group('148d — V201: a phone is out of reach; the switch says what it covers', async () => {
    const css = read('styles.css'), i = css.indexOf('/* @@ V201 (R107)'), part = css.slice(i, css.indexOf('/* ================= @@ V197', i)).replace(/\/\*[\s\S]*?\*\//g, '');
    const sels = part.split('}').map((r) => r.split('{')[0].trim()).filter(Boolean).flatMap((s) => s.split(',').map((x) => x.trim()));
    t.ok(sels.length > 40, 'the section was read'); t.deepEq(sels.filter((s) => !/^body\.bf-(fill|over|set|new|up|side)\b/.test(s)), ['.ov-big'], 'every style needs a big screen, but the one that hides the extra columns');
    t.includes(part, '.ov-big { display: none; }', '…hidden'); t.includes(part, 'body.bf-set .es-save { position: fixed;', 'Save and Cancel always in view'); t.includes(part, 'body.bf-set #app > .screen { padding-bottom: calc(110px', '…with nothing left under them');
    t.excludes(part, 'overflow: hidden', 'never a page that can’t scroll (v12.1)');
    const app = dev(1180, 820); t.includes(app.fn('renderTabletSettingsHTML')(), 'Makes the testing screen, Overview, New job and Job settings fill a tablet or a computer.', 'Settings says so'); t.includes(app.fn('renderTabletSettingsHTML')(), 'The testing screen, when it is wider', '…and the layouts are the testing screen’s');
  });
  await t.group('148e — release V201', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V201V201', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v201';", 'cache key pat-v201');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>More pages fill a tablet or a computer.</strong>', '…this one'); t.includes(copy, 'Phones haven&rsquo;t changed.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V201', 'V200', 'V199']), 'About: three versions'); t.includes(help, 'Overview, New job and Job settings fill a tablet or a computer.', 'V201’s line'); t.includes(help, 'A computer now opens on Today', '…V200.1’s with it'); t.includes(help, 'all behind one Filter button', '…and V199’s, the oldest');
    t.eq(fs.readdirSync(path.join(APP_DIR, 'supabase')).filter((f) => /^v201/.test(f)).length, 0, 'no SQL');
  });
};
