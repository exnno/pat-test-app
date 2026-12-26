/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   165 — V215.1: the dimming behind a pop-up fades in from the clock's strip.
     165a  every layer that dims the page, only where the strip is, below the strip.
     165b  the fade: nothing at the strip, full strength after it, the theme's own strength.
     165c  the tutorials' dimming and its patches.
     165d  what sits at the top; About.
   ⚠ CANNOT PROVE: that an iPhone keeps the clock's colour still while a pop-up opens. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const css = () => read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const STEPS = [0, 0.074, 0.259, 0.5, 0.741, 0.926, 1];
// The rule whose selector list holds this one.
const rule = (sel) => (css().match(/[^{}]+\{[^{}]*\}/g) || []).filter((r) => r.split('{')[0].split(',').some((s) => s.trim() === sel)).map((r) => r.split('{')[1]).join(' ');
// A fade worked out: [strength 0–1, px down the screen] for each stop.
function fade(r, a) {
  const y = parseFloat((r.match(/--dim-y: (\d+)px/) || [0, 0])[1]), h = parseFloat((r.match(/--dim-h: (\d+)px/) || [])[1]);
  return [...r.matchAll(/calc\(var\((--[a-z]+-a)\) \* ([\d.]+)\) *\) calc\(12px - var\(--dim-y\) \+ var\(--dim-h\) \* ([\d.]+)\)/g)].map((m) => { t.eq(m[1], a, 'its own strength'); return [Number(m[2]), Math.round(12 - y + h * Number(m[3])) + y]; });
}

module.exports = async function run() {
  await t.group('165a — V215.1: every layer that dims the page', () => {
    const dims = (css().match(/[^{}]+\{[^{}]*background: var\(--backdrop\)[^{}]*\}/g) || []).map((r) => r.split('{')[0].trim().split(/[\s]+/).pop());
    t.eq([...new Set(dims)].sort().join(' '), '.modal-backdrop .oj-backdrop .ret-site-backdrop', 'the layers there are: a new one needs a line in @@ V215.1');
    for (const d of new Set(dims)) { const r = rule('body.top-solid ' + d); t.includes(r, 'top: 12px !important', d + ' starts below the strip, so iOS still finds it'); t.ok(/background: linear-gradient\(to bottom, .*!important/.test(r.replace(/\n/g, ' ')), d + ' fades'); }
    t.includes(rule('.modal-backdrop'), 'inset: 0;', 'without the strip: the whole page'); t.includes(rule('.modal-backdrop'), 'background: var(--backdrop);', '…evenly, as before');
  });

  await t.group('165b — V215.1: the fade', () => {
    const f = fade(rule('body.top-solid .modal-backdrop'), '--dim-a'); t.eq(J(f.map((x) => x[0])), J(STEPS), 'from nothing to full, gently at both ends'); t.eq(J([f[0][1], f[6][1]]), J([12, 222]), 'from the strip’s foot to 222 px down the screen');
    t.ok(f.every((x, i) => !i || x[1] > f[i - 1][1]), 'each step further down than the last');
    const c = css(), v = (n) => (c.match(new RegExp(`${n}: ([^;]+);`, 'g')) || []).map((x) => x.split(': ')[1].slice(0, -1));
    t.eq(J(v('--backdrop')), J(v('--dim-a').map((a) => `rgba(0,0,0,${a})`)), 'as strong as the flat one, in each theme'); t.eq(J(v('--tut-dim')), J(v('--tut-rgb').map((r, i) => `rgba(${r}, ${v('--tut-a')[i]})`)), 'the tutorials’ too'); t.eq(v('--dim-a').length, 3, 'light, dark, and dark chosen');
  });

  await t.group('165c — V215.1: the tutorials', () => {
    const app = freshApp(), h = app.run('tutFadeHTML()'); t.eq(app.run('TUT_BLEED'), 60, 'the sheet starts 60 px above the screen'); t.includes(h, 'gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="72" y2="192"', '…so the fade starts at the strip’s foot');
    t.eq(J([...h.matchAll(/stop-color:var\(--tut-dim\);stop-opacity:([\d.]+)/g)].map((m) => Number(m[1]))), J(STEPS), 'the same steps');
    const f = fade(rule('body.top-solid .tut-patch'), '--tut-a'); t.eq(J(f.map((x) => x[0])), J(STEPS), 'the patches: the same'); t.eq(f[6][1] - f[0][1], app.run('TUT_FADE_H'), '…over the same distance, or a patch would show as a box');
    const set = (on) => app.run(`(() => { document.body.classList.toggle('top-solid', ${on}); const was = document.getElementById, p = { style: { fill: 'x' }, setAttribute() {} }; document.getElementById = (id) => id === 'tut-dim' ? { querySelector: () => p } : was.call(document, id); _tutDimSet([]); document.getElementById = was; return p.style.fill; })()`);
    t.eq(set(true), 'url(#tut-fade)', 'with the strip: it fades'); t.eq(set(false), '', 'without: flat, as before');
    const y = app.run(`(() => { const was = document.getElementById; let got = null; document.getElementById = (id) => id === 'tut-dim' ? { appendChild(p) { got = p.style.cssText; } } : was.call(document, id); try { _tutPatch({ x: 5, y: 90, w: 50, h: 40, r: 8 }, 0, 1); } catch (e) {} document.getElementById = was; return got; })()`);
    t.includes(y, 'top:150px;', 'a patch sits in the sheet'); t.includes(y, '--dim-y:90px;', '…and fades by where it is on the screen'); t.includes(read('tour.js'), "height=\"100%\">' + tutFadeHTML() + '<path", 'the sheet carries the fade');
  });

  await t.group('165d — V215.1: the top, and About', () => {
    t.includes(rule('body.top-solid:has(.modal-backdrop) .entry-screen .header-row .icon-btn'), 'pointer-events: none;', 'Back and Overview can’t be tapped above a pop-up’s dimming'); t.includes(rule('body.top-solid .report-preview-bar'), 'background: var(--bg);', 'the certificate preview’s bar is the clock’s colour');
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v215-1';", 'cache key pat-v215-1'); t.includes(read('render-help.js'), 'no longer ends in a hard line under the clock', 'About says so');
  });
};
