/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   142 — V196: the testing screen fills a tablet or a computer (R102).
     142a  how much room: which sizes, upright or on its side; a phone never.
     142b  the classes: only on the testing screen, off again on every other page; the four layouts, left-handed.
     142c  how big; a turn changes it with nothing redrawn; an Android keyboard doesn't.
     142d  the screen's parts keep the phone's order; D's last items, safe text.
     142e  its settings: only where there is room; saved, read back, garbage; not in a backup; kept on a handover.
     142f  the styles never reach a phone.
     142g  release V196: What's new, About, cache; no SQL, no new script.
   ⚠ CANNOT PROVE: how it looks or that it fits. Real Chrome did: 14 sizes from 960x600 to 1920x950, four layouts,
   Standard and Larger text; five phone sizes pixel for pixel the same as V195.1. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, populated } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const ALL = ['en-fill', 'en-up', 'en-side', 'en-a', 'en-b', 'en-c', 'en-d', 'en-hand-l'];
const size = (app, w, h) => app.run(`window.innerWidth = ${w}; window.innerHeight = ${h};`);
const touch = (app) => app.run("window.matchMedia = (q) => ({ matches: q === '(pointer: coarse)', addEventListener() {}, addListener() {} })");
const cls = (app) => ALL.filter((c) => app.doc.body.classList.contains(c));
const unit = (app) => app.doc.body.style.getPropertyValue('--en-u') + ' ' + app.doc.body.style.getPropertyValue('--en-h');
const html = (app) => app.doc.getElementById('app').innerHTML;
function testing(w, h, tab) {
  const app = populated(), s = app.state();
  s.activeId = s.sessions[0].id; s.view = 'entry'; s.cursor = s.sessions[0].items.length;
  if (tab) s.tablet = Object.assign({ on: true, lay: 'c', left: false }, tab);
  size(app, w, h); app.fn('render')();
  return app;
}

module.exports = async function run() {
  await t.group('142a — V196: how much room there is', async () => {
    const room = freshApp().fn('entryRoom');
    for (const [w, h, want] of [[390, 844, ''], [430, 932, ''], [844, 390, ''], [932, 430, ''], [600, 960, ''], [699, 1100, ''], [700, 900, 'up'], [744, 1133, 'up'], [1024, 1366, 'up'], [800, 899, ''],
      [900, 600, 'side'], [899, 700, ''], [1180, 599, ''], [1180, 820, 'side'], [1920, 950, 'side'], [900, 900, 'up'], [0, 0, '']]) t.eq(room(w, h), want, `${w} by ${h}: ${want || 'the phone’s'}`);
  });
  await t.group('142b — V196: the classes, on the testing screen and nowhere else', async () => {
    t.deepEq(cls(testing(390, 844)), [], 'a phone: none');
    t.deepEq(cls(testing(844, 390)), [], 'a phone on its side: none');
    const app = testing(1180, 820); t.deepEq(cls(app), ['en-fill', 'en-side', 'en-c'], 'on its side: the first layout');
    for (const v of ['overview', 'sessions', 'settings']) { app.state().view = v; app.fn('render')(); t.deepEq(cls(app), [], v + ': none'); app.state().view = 'entry'; app.fn('render')(); t.eq(cls(app).length, 3, '…and back'); }
    for (const k of ['a', 'b', 'c', 'd']) t.deepEq(cls(testing(1180, 820, { lay: k })), ['en-fill', 'en-side', 'en-' + k], 'layout ' + k);
    t.deepEq(cls(testing(1180, 820, { lay: 'b', left: true })), ['en-fill', 'en-side', 'en-b', 'en-hand-l'], 'left-handed');
    t.deepEq(cls(testing(820, 1180, { lay: 'b', left: true })), ['en-fill', 'en-up'], 'upright: one column, whatever is picked');
    t.deepEq(cls(testing(1180, 820, { on: false })), [], 'switched off: the phone’s');
    const core = read('render-core.js');
    for (const p of ['app.innerHTML = renderTour();', 'app.innerHTML = wallHTML;', 'app.innerHTML = finalHTML;']) { const i = core.indexOf(p); t.includes(core.slice(i - 110, i), 'applyEntryFill();', 'every way a page is drawn sets them: ' + p.slice(16)); }
  });
  await t.group('142c — V196: how big; turned round; the keyboard', async () => {
    t.eq(unit(testing(1180, 820)), '1 820px', 'the size it was drawn at');
    t.eq(unit(testing(820, 1180)), '1 1180px', '…and upright');
    t.eq(unit(testing(1024, 768)), '0.87 768px', 'a smaller tablet: smaller'); t.eq(unit(testing(1366, 1024)), '1.16 1024px', 'a larger one: bigger');
    t.eq(unit(testing(960, 600)), '0.73 600px', 'by the tighter of the two'); t.eq(unit(testing(3000, 2000)), '1.45 2000px', 'never past a limit'); t.eq(unit(testing(700, 900)), '0.76 900px', 'the smallest upright');
    const big = testing(1180, 820); big.state().textSize = 'larger'; big.fn('render')(); t.eq(unit(big), '0.88 820px', 'Larger text: a little less, so it still fits');
    big.state().textSize = 'large'; big.fn('render')(); t.eq(unit(big), '0.94 820px', '…and Large');

    const app = testing(820, 1180); touch(app);
    const before = html(app); let drawn = 0; app.run('drawn = 0; renderWas = render; render = function () { drawn++; return renderWas(); }');
    size(app, 1180, 820); app.sandbox.window.dispatchEvent ? app.run("window.dispatchEvent({ type: 'resize' })") : app.fn('applyEntryFill')();
    app.fn('applyEntryFill')(); drawn = app.run('drawn');
    t.deepEq(cls(app), ['en-fill', 'en-side', 'en-c'], 'turned on its side: the halves'); t.deepEq([drawn, html(app) === before], [0, true], '…with nothing redrawn, so nothing typed is lost');
    t.includes(read('boot.js'), "window.addEventListener('resize', applyEntryFill);", 'a turn is heard');
    size(app, 1180, 410); app.fn('applyEntryFill')(); t.deepEq([cls(app), unit(app)], [['en-fill', 'en-side', 'en-c'], '1 820px'], 'the keyboard up: held');
    app.fn('render')(); t.eq(unit(app), '1 820px', '…through a redraw too');
    size(app, 820, 1180); app.fn('applyEntryFill')(); t.deepEq([cls(app), unit(app)], [['en-fill', 'en-up'], '1 1180px'], 'turned back: upright');
    const pc = testing(1180, 820); size(pc, 1180, 500); pc.fn('applyEntryFill')(); t.deepEq(cls(pc), [], 'a computer’s window made short: the phone’s screen');
  });
  await t.group('142d — V196: the same parts in the phone’s order; D’s last items', async () => {
    const app = testing(390, 844), h = html(app);
    const order = ['class="en-cols"', 'class="en-form"', 'class="en-det"', 'id="f-location"', 'class="en-type"', 'id="quick-grid"', 'class="en-more"', 'id="f-type"', 'class="en-act"', 'id="pass-btn"', 'id="fail-btn"', 'id="copy-last-btn"', 'id="prev-btn"'].map((x) => h.indexOf(x));
    t.ok(order.every((n, i) => n > -1 && (!i || n > order[i - 1])), 'each part where it was: ' + J(order));
    const body = h.slice(h.indexOf('class="screen entry-screen"')); t.eq((body.match(/<div\b/g) || []).length <= (body.match(/<\/div>/g) || []).length, true, 'every group is closed');
    t.excludes(h, 'en-last', 'no last items on a phone');
    t.excludes(html(testing(390, 844, { lay: 'd' })), 'en-last', '…not even with that layout picked');
    t.excludes(html(testing(1180, 820)), 'en-last', '…nor in the other layouts');
    const d = testing(1180, 820, { lay: 'd' }), s = d.state().sessions[0];
    s.items = Array.from({ length: 10 }, (_, i) => ({ id: 'x' + i, assetNo: String(100 + i), location: 'L', itemType: i === 9 ? '<b>Kettle' : 'Lead', result: i === 8 ? 'fail' : (i === 7 ? '"><i>' : 'pass'), notes: '' }));
    d.state().cursor = 10; d.fn('render')();
    const list = html(d).slice(html(d).indexOf('class="en-last"'), html(d).indexOf('</section>'));
    t.eq((list.match(/<li>/g) || []).length, 8, 'the last eight'); t.ok(list.indexOf('>109<') > -1 && list.indexOf('>109<') < list.indexOf('>108<') && !list.includes('>101<'), '…newest first');
    t.includes(list, '&lt;b&gt;Kettle', 'safe text'); t.includes(list, '<i class="fail-text">Fail</i>', 'a fail says so'); t.excludes(list, '"><i>"', 'an odd result says nothing'); t.eq((list.match(/<i class=/g) || []).length, 7, '…and only that one');
    t.excludes(list, 'data-action', 'to look at, not to tap');
    s.items = []; d.state().cursor = 0; d.fn('render')(); t.includes(html(d), 'Nothing logged yet', 'an empty job says so');
    size(d, 820, 1180); d.fn('render')(); t.includes(html(d), 'en-last', 'upright it is there but not shown, ready for a turn');
    d.state().tablet.on = false; d.fn('render')(); t.excludes(html(d), 'en-last', 'switched off: gone');
  });
  await t.group('142e — V196: its settings', async () => {
    const page = (app) => { app.state().view = 'settingsDisplay'; app.fn('render')(); return html(app); };
    t.excludes(page(testing(390, 844)), 'tablet-settings', 'a phone hasn’t got them');
    const mini = testing(500, 1100); mini.run('window.screen = { width: 820, height: 1180 }'); t.includes(page(mini), 'tablet-settings', 'a tablet sharing its screen has');
    const app = testing(1180, 820); let h = page(app);
    t.eq((h.match(/data-action="tablet-layout"/g) || []).length, 4, 'four layouts'); t.eq((h.match(/data-action="tablet-layout" data-arg="c" aria-pressed="true"/g) || []).length, 1, 'the first is picked');
    app.run("ACTIONS['tablet-layout']('b')"); h = html(app); t.includes(h, 'data-arg="b" aria-pressed="true"', 'picked: said'); t.includes(h, 'data-arg="c" aria-pressed="false"', '…and the other isn’t');
    app.run("CHANGE_ACTIONS['tablet-left'](true)"); t.eq(app.run("localStorage.getItem('pat:tablet')"), J({ on: true, lay: 'b', left: true }), 'kept on this device'); t.includes(html(app), 'tab-pic-b is-left', 'the drawings swap too');
    app.run("CHANGE_ACTIONS['tablet-on'](false)"); t.excludes(html(app), 'tablet-layout', 'off: only the switch is left'); t.eq(app.state().tablet.lay, 'b', '…and what was picked is remembered');
    app.state().tablet = null; app.fn('load')(); t.deepEq(app.state().tablet, { on: false, lay: 'b', left: true }, 'read back when PATGo starts');
    app.run("localStorage.setItem('pat:tablet', '{\"on\":\"x\",\"lay\":\"z\",\"left\":1}')"); app.fn('load')(); t.deepEq(app.state().tablet, { on: true, lay: 'c', left: false }, 'garbage: as new');
    app.run("localStorage.removeItem('pat:tablet')"); app.fn('load')(); t.deepEq(app.state().tablet, { on: true, lay: 'c', left: false }, 'nothing stored: on');
    app.run("ACTIONS['tablet-layout']('zz')"); t.eq(app.state().tablet.lay, 'c', 'never a layout there isn’t');
    t.excludes(read('backup.js') + read('setup.js') + read('sync.js'), 'tablet', 'this device only: not in a backup, a setup file or the cloud');
    t.eq(app.run("RESET_HANDOVER_KEEP.indexOf('TABLET_KEY') > -1"), true, 'the device’s, so another account signing in leaves it');
    const full = testing(1180, 820); full.run("showToast = (m) => { said = m; }; localStorage.setItem = () => { throw new Error('full'); }; ACTIONS['tablet-layout']('a')"); t.includes(full.run('said'), 'couldn’t be saved', 'storage full: said'); t.eq(full.state().tablet.lay, 'a', '…and used until PATGo is closed');
  });
  await t.group('142f — V196: the styles never reach a phone', async () => {
    const css = read('styles.css'), block = css.slice(css.indexOf('@@ V196')).replace(/\/\*[\s\S]*?\*\//g, '');
    const sels = (block.slice(block.indexOf('*/') + 2).match(/[^{}]+(?=\{)/g) || []).join(',').split(',').map((x) => x.trim()).filter(Boolean);
    t.ok(sels.length > 60, 'the block was read');
    t.deepEq(sels.filter((x) => !/^body\.en-(fill|up|side)/.test(x) && !/^\.tab-/.test(x)), ['.en-last'], 'all but one wait for a class a phone never gets');
    t.includes(block, '.en-last { display: none; }', '…and that one hides'); t.excludes(block, '100dvh', 'never the layout that trapped the keyboard (v12.1)');
    t.includes(block, 'body.en-fill #app { min-height:', 'a least height, so more on it scrolls');
    t.ok(/body\.en-side\.en-hand-l \.en-cols \{[^}]*"act form"/.test(block), 'left-handed: the halves swap'); t.ok(/en-c\.en-hand-l \.en-cols \{[^}]*"type det" "type more" "act act"/.test(block), '…and in the first layout');
  });
  await t.group('142g — release V196: What’s new, About, cache; no SQL, no new script', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V196V196', 'APP_VERSION, and What’s new rolled (a feature release)');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v196';", 'cache key pat-v196');
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>A testing screen that fills a tablet.</strong>', '…this one'); t.includes(copy, 'Phones haven’t changed.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V196', 'V195', 'V194']), 'About: three versions'); t.includes(help, 'low down with the last items you logged above them', 'About: V196’s line');
    t.eq(fs.readdirSync(path.join(APP_DIR, 'supabase')).filter((f) => /^v196/.test(f)).length, 0, 'no SQL');
    t.includes(read('bugreport.js'), "'fill='", 'a bug report says which layout');
  });
};
