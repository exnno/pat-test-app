/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   163 — V214: the solid edge under an iPhone's clock.
     163a  who has it, and who never does.
     163b  its colour: the page's, whatever is open over it (V214.1).
     163c  it follows the theme and nothing else, a new element each time.
     163d  the rules iOS needs, and what sits at the top.
     163e  release V214.
   ⚠ CANNOT PROVE: that iOS leaves the top alone. Only a real iPhone can (blur-test.html did). */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, withSession } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;

// A device: its window, the room kept at the top of the page, opened from the Home Screen or not.
function device(o = {}) {
  const app = freshApp(); withSession(app, {});
  app.run(`window.innerWidth = ${o.w || 402}; window.innerHeight = ${o.h || 812};
    Object.defineProperty(window.navigator, 'standalone', { value: ${o.home === undefined ? 'true' : J(o.home)}, configurable: true, writable: true });
    globalThis._cols = { '--bg': '#f3f4f6', '--card-bg': '#ffffff', '--backdrop': 'rgba(0,0,0,0.4)', '--tut-dim': 'rgba(15, 23, 42, 0.55)' };
    globalThis._open = [];
    document.body.children = [];   // the stand-in page finds only what was drawn as words: look for the strip among the body's own parts
    Object.defineProperty(document.body, 'firstChild', { get() { return this.children[0] || null; }, configurable: true });
    globalThis._byId = document.getElementById.bind(document); document.getElementById = (id) => id === 'top-strip' ? (document.body.children.find((c) => c.id === id) || null) : _byId(id);
    _topStrip = { colour: '' };
    getComputedStyle = window.getComputedStyle = (el) => ({ display: (el && el._shut) ? 'none' : 'block', paddingTop: el === document.body ? '${o.top || 0}px' : '0px', paddingBottom: '0px', getPropertyValue: (n) => _cols[n] || '' });
    globalThis._qs = document.querySelector.bind(document); globalThis._qsa = document.querySelectorAll.bind(document); document.querySelectorAll = (s) => /backdrop|tut-dim/.test(s) ? _open : _qsa(s);
    topStrip()`);
  return app;
}
const strip = (app) => app.run("(() => { const s = document.getElementById('top-strip'); return s ? [s.style.backgroundColor, s.className || ''] : null; })()");
const solid = (app) => app.run("document.body.classList.contains('top-solid')");
const LIGHT = '#f3f4f6', DARK = '#0f172a';

module.exports = async function run() {
  await t.group('163a — V214: who has the strip', () => {
    for (const [name, o, want] of [
      ['an iPhone icon added since V214', {}, true], ['an iPad', { w: 1180, h: 788 }, true], ['an iPad upright', { w: 820, h: 1148 }, true],
      ['an older icon: room kept for the clock inside the page', { h: 874, top: 62 }, false], ['Safari itself', { home: false }, false], ['Android or a computer', { home: null }, false], ['an iPhone on its side', { w: 812, h: 402 }, false],
    ]) { const app = device(o); t.eq(solid(app), want, name); t.eq(!!strip(app), want, want ? '…has it' : '…has none'); t.eq(app.run("document.documentElement.style.getPropertyValue('--win-h')") || '', want ? `${o.h || 812}px` : '', want ? '…and the page is as tall as its window' : '…and nothing else of it'); }
    const turned = device(); turned.run('window.innerWidth = 812; window.innerHeight = 402; topStrip()'); t.eq([solid(turned), strip(turned)].join(), 'false,', 'turned on its side: it goes');
    turned.run('window.innerWidth = 402; window.innerHeight = 812; topStrip()'); t.eq(strip(turned)[0], LIGHT, '…and comes back');
    const odd = device(); odd.run("getComputedStyle = window.getComputedStyle = () => { throw new Error('no'); }; topStrip(); render()"); t.eq(solid(odd), false, 'a browser that can’t say: no strip, and PATGo carries on');
  });

  await t.group('163b — V214.1: one colour, whatever opens', () => {
    const app = device(); t.eq(strip(app).join('|'), `${LIGHT}|`, 'the page’s own');
    app.run('globalThis._first = document.getElementById("top-strip"); _open = [document.createElement("div")]; topStrip(); render()'); t.eq(strip(app).join('|'), `${LIGHT}|`, 'a pop-up open: the same'); t.eq(app.run('document.getElementById("top-strip") === _first'), true, '…the same one, untouched');
    app.run("_cols['--bg'] = ''; topStrip()"); t.eq(strip(app)[0], LIGHT, 'a colour it can’t read is never guessed at');
  });

  await t.group('163c — V214: it keeps up with the theme', () => {
    const app = device(); app.run("globalThis._first = document.getElementById('top-strip'); _cols['--bg'] = ' #0f172a'; topStrip()"); t.eq(strip(app)[0], DARK, 'dark');
    t.eq(app.run('document.getElementById("top-strip") === _first'), false, 'a new colour is a new element (iOS holds on to an old one’s)'); t.eq(app.run('_first.parentNode ? 1 : 0'), 0, '…and the old one is gone'); t.eq(app.run('document.body.firstChild === document.getElementById("top-strip")'), true, 'it is first on the page');
    const w = device(); w.run("globalThis._eyes = []; globalThis.MutationObserver = window.MutationObserver = class { constructor(f) { this.f = f; } observe(el, o) { _eyes.push([el === document.documentElement ? 'html' : 'other', JSON.stringify(o), this.f]); } }; initTopStrip()");
    t.eq(w.run('_eyes.map((e) => e[0] + e[1]).join(" ")'), 'html{"attributes":true,"attributeFilter":["class"]}', 'only the theme is watched, never the page'); w.run("_cols['--bg'] = '#0f172a'; _eyes[0][2]()"); t.eq(strip(w)[0], DARK, '…and heard');
    const no = device({ home: false }); no.run("globalThis._n = 0; globalThis.MutationObserver = window.MutationObserver = class { observe() { _n++; } }; initTopStrip()"); t.eq(no.run('_n'), 0, 'anywhere else nothing is watched');
    t.ok(/applyTheme\(state\.theme\);\napplyTextSize\(state\.textSize\);[^\n]*\ninitTopStrip\(\);/.test(read('boot.js')), 'it starts once the theme is on, before the first page');
  });

  await t.group('163d — V214: the rules', () => {
    const page = read('index.html').replace(/<!--[\s\S]*?-->/g, ''), css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
    t.excludes(page, 'status-bar-style', 'PATGo no longer asks for the style that blurs'); t.includes(page, 'viewport-fit=cover', '…and is otherwise set up as it was'); t.includes(page, 'name="apple-mobile-web-app-capable" content="yes"', '…an app of its own');
    const rule = (css.match(/\n#top-strip \{([^}]*)\}/) || [])[1] || '';
    t.eq(rule.trim(), 'position: fixed; top: 0; left: 0; right: 0; height: 12px; z-index: 30;', 'fixed, the full width, 12 px, able to take a touch'); t.excludes(css, 'top-strip-over', '…and never over a pop-up’s dimming (V214.1)');
    t.includes(css, 'body.top-solid .entry-screen .header-row .icon-btn { position: relative; z-index: 31; }', 'the testing screen’s two buttons are in front of it');
    for (const r of (css.match(/[^{}]*top-solid[^{}]*\{/g) || [])) t.ok(r.replace('{', '').split(',').every((x) => x.trim().startsWith('body.top-solid')), `${r.trim()} only there`);
    t.includes(css, 'body.top-solid .header-row.header-sticky { top: 6px; }', 'Overview’s bar stops below it'); t.includes(css, 'body.top-solid .update-banner { top: 12px; }', 'so does the update bar'); t.includes(css, 'body.top-solid.has-update-banner .office-nav { padding-top: calc(4rem + 12px); }', '…with its room kept');
    t.eq((css.match(/100vh/g) || []).length, (css.match(/var\(--win-h, 100vh\)/g) || []).length, 'no page is measured by 100vh alone, which iOS gets wrong here'); t.ok(!/100dvh/.test(css), '…and never 100dvh (v12.1)');
    t.excludes(read('sw.js'), 'blur-test', 'the test page was never part of PATGo');
  });

  await t.group('163e — release V214', () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V214V214', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v214-1';", 'cache key pat-v214-1 (the hotfix)');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>A clear top on iPhone and iPad.</strong>', '…this one'); t.includes(copy, 'removing it can remove jobs that aren’t in the cloud yet.</li>', '…to its end: keep the icon you have');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V214', 'V213', 'V212']), 'About: three versions'); t.includes(help, 'The top of the screen is no longer blurred', 'V214’s line'); t.includes(help, 'The testing screen holds still on a phone.', 'V213’s as it was'); t.includes(help, 'The testing screen fits phones where Prev, New and Next were cut off', 'V212’s as it was');
  });
};
