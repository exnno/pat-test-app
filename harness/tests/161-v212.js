/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   161 — V212: the testing screen on a phone it doesn't quite fit; pages that slid.
     161a  which phones: by size and words, only where it didn't fit; never another page.
     161b  never by what is on the screen, nor by a keyboard.
     161c  the rules: blank space only.
     161d  the blur's test page stands alone, and PATGo's own top edge is as it was.
     161e  release V212.
   ⚠ CANNOT PROVE: that it fits. Real Chrome did, at eleven phone sizes with an iPhone's
     clock and home bar added. The blur itself: only a real iPhone. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, withSession } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;

// A phone: its window, the clock's room, the home bar's room, the words' size.
function phone(w, h, top, bottom, words) {
  const app = freshApp(); withSession(app, {});
  app.run(`window.innerWidth = ${w}; window.innerHeight = ${h}; _entrySeen = { w: 0, h: 0 }; state.textSize = '${words || 'standard'}';
    getComputedStyle = window.getComputedStyle = (el) => el === document.body ? { paddingTop: '${top}px', paddingBottom: '${bottom}px', getPropertyValue: () => '' } : { getPropertyValue: () => '' };
    state.view = 'entry'; render()`);
  return app;
}
const tight = (app) => app.run("document.body.classList.contains('en-tight')");

module.exports = async function run() {
  await t.group('161a — V212: which phones have the smaller gaps', () => {
    for (const [name, w, h, top, bottom, words, want] of [
      ['Peter’s phone', 402, 874, 62, 34, 'standard', true], ['an iPhone 14', 390, 844, 47, 34, 'standard', true], ['a mini', 375, 812, 50, 34, 'standard', true], ['an SE', 375, 667, 20, 0, 'standard', true],
      ['Peter’s phone once the clock has its own room', 402, 812, 0, 34, 'standard', true],
      ['a Pro Max', 440, 956, 62, 34, 'standard', false], ['a Plus', 430, 932, 59, 34, 'standard', false], ['an iPhone 11', 414, 896, 48, 34, 'standard', false], ['an Android phone', 412, 867, 0, 0, 'standard', false],
      ['a Pro Max, Large words', 440, 956, 62, 34, 'large', false], ['a Plus, Large words', 430, 932, 59, 34, 'large', true], ['an Android phone, Large words', 412, 867, 0, 0, 'large', true], ['a Pro Max, Larger words', 440, 956, 62, 34, 'larger', true],
      ['a phone on its side', 844, 390, 0, 21, 'standard', false], ['an upright tablet', 820, 1180, 24, 20, 'larger', false], ['a tablet on its side', 1180, 820, 24, 20, 'larger', false], ['a small tablet, filled', 744, 900, 24, 20, 'larger', false],
    ]) t.eq(tight(phone(w, h, top, bottom, words)), want, `${name}: ${want ? 'smaller gaps' : 'as it was'}`);
    const app = phone(402, 874, 62, 34);
    for (const v of ['overview', 'sessions', 'settings']) { app.run(`state.view = '${v}'; render()`); t.eq(tight(app), false, `off again on ${v}`); }
    app.run("state.view = 'entry'; render()"); t.eq(tight(app), true, '…and back on');
    const odd = phone(402, 874, 62, 34); odd.run("getComputedStyle = window.getComputedStyle = () => { throw new Error('no'); }; render()"); t.eq(odd.run('state.view'), 'entry', 'a browser that can’t say its edges still shows the screen');
  });

  await t.group('161b — V212: nothing moves from one item to the next', () => {
    const app = phone(402, 874, 62, 34), big = phone(440, 956, 62, 34);
    for (const [a, want] of [[app, true], [big, false]]) for (const set of ['state.cursor = 0', 'state.form.showNotes = true', 'state.undoEnabled = true', "state.multiPick = { enabled: true, slots: [{ name: 'x', items: ['PC'] }] }", "activeSession().locked = true", "state.itemTypes = ['PC']"]) { a.run(`${set}; render()`); t.eq(tight(a), want, `${want ? 'smaller' : 'as it was'} whatever is on it: ${set}`); }
    const pix = phone(412, 867, 0, 0); pix.run("window.matchMedia = () => ({ matches: true, addEventListener() {}, addListener() {} }); render(); window.innerHeight = 520; applyEntryFill()");
    t.eq(tight(pix), false, 'an Android keyboard makes the window shorter: the gaps stay as they were');
  });

  await t.group('161c — V212: blank space only', () => {
    const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = css.match(/[^{}]*en-tight[^{}]*\{[^}]*\}/g) || [];
    t.eq(rules.length, 8, 'eight rules');
    for (const r of rules) {
      const sel = r.slice(0, r.indexOf('{')).trim(), body = r.slice(r.indexOf('{') + 1, -1);
      t.ok(sel.startsWith('body.en-tight'), `${sel}: only there`); t.excludes(sel, ',', '…one thing each');
      t.ok(body.split(';').map((x) => x.trim()).filter(Boolean).every((x) => /^(margin|padding)-(top|bottom): /.test(x)), '…gaps and nothing else');
      if (/padding/.test(body)) t.ok(/(\.entry-screen|\.header-row)$/.test(sel), '…and never the inside of a button or a box');
    }
    const loose = (css.match(/[^{}]*\{/g) || []).map((x) => x.trim()).filter((x) => x.startsWith('.entry-screen')); t.deepEq(loose, [], 'no rule of its own for every phone');
    t.includes(css, 'body.en-tight.has-update-banner .entry-screen { padding-top: 4rem; }', 'the update banner keeps its room');
    t.includes(css, '.pass-btn { padding: 26px 0;', 'PASS as it was'); t.includes(css, '.fail-btn { padding: 26px 0;', 'FAIL as it was'); t.includes(css, '.quick-btn { padding: 14px 4px;', 'Quick Pick as it was'); t.includes(css, '.nav-btn { display: inline-flex; align-items: center; gap: 4px; padding: 10px 14px;', 'Prev, New and Next as they were');
    t.ok(/\n\.screen \{[^}]*min-height: calc\(100vh - env\(safe-area-inset-top, 0px\) - env\(safe-area-inset-bottom, 0px\)\); \}/.test(css), 'a page is as tall as the room there is, so it doesn’t slide'); t.ok(!/\.screen \{[^}]*overflow/.test(css), '…and nothing is locked (v12.1)');
    const html = phone(402, 874, 62, 34).run("document.getElementById('app').innerHTML"), other = phone(440, 956, 62, 34).run("document.getElementById('app').innerHTML"); t.eq(html, other, 'the same page is drawn for both');
    t.ok(['f-asset', 'f-location', 'quick-grid', 'f-type', 'show-notes-btn', 'pass-btn', 'fail-btn', 'copy-last-btn', 'prev-btn', 'skip-new-btn', 'next-btn'].map((id) => html.indexOf(`id="${id}"`)).every((x, i, a) => x > 0 && (!i || x > a[i - 1])), 'everything in the order it was');
  });

  await t.group('161d — V212: the blur’s test page', () => {
    const p = read('blur-test.html'), live = p.replace(/<!--[\s\S]*?-->/g, '');
    t.excludes(live, 'status-bar-style', 'it doesn’t ask for the style that blurs'); t.includes(live, 'viewport-fit=cover', '…otherwise set up as PATGo is'); t.ok(/#strip \{ position: fixed; top: 0; left: 0; right: 0;[^}]*background-color: var\(--bg\)/.test(live), 'a solid strip at the very top'); t.excludes(live, 'backdrop-filter', '…plain');
    t.excludes(live, 'src=', 'it loads nothing of PATGo’s'); t.excludes(live, '<link', '…not its styles or its manifest'); t.ok(!/localStorage|sessionStorage|indexedDB|serviceWorker|fetch\(|XMLHttp|cookie/.test(live), '…and stores, reads and sends nothing');
    t.excludes(read('sw.js'), 'blur-test', 'PATGo doesn’t keep it'); t.excludes(read('index.html'), 'blur-test', '…or lead to it');
    t.includes(read('index.html'), 'name="apple-mobile-web-app-status-bar-style" content="black-translucent"', 'PATGo’s own top edge is as it was (3A)');
  });

  await t.group('161e — release V212', () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V212V212', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v212';", 'cache key pat-v212');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>The testing screen fits more phones.</strong>', '…this one'); t.includes(copy, 'every button is the same size and in the same order.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V212', 'V211', 'V210']), 'About: three versions'); t.includes(help, 'The testing screen fits phones where Prev, New and Next were cut off', 'V212’s line'); t.includes(help, 'The Jobs screen has a new top.', 'V211’s as it was'); t.includes(help, 'Seven new tutorials for businesses', 'V210’s as it was');
  });
};
