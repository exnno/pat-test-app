/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   167 — V216.2: behind a pop-up in the middle of the page the dimming fades at both ends.
     167a  the two kinds in the middle, and the fade itself.
     167b  one from the bottom keeps the dark behind it.
     167c  the cache key.
   (V216.1, the clock dimming with the page, was never uploaded.) */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const css = () => read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const body = (sel) => { const c = css(), i = c.indexOf('\n' + sel + ' {'); return i < 0 ? '' : c.slice(i, c.indexOf('}', i)); };
// How dark at each px of a layer h tall: [strength, px].
const stops = (r, h) => { const foot = Number((r.match(/--dim-foot: (\d+)px;/) || [])[1]); return [...r.matchAll(/var\(--dim-a\) \* ([\d.]+)\)\) calc\((?:(100%) - var\(--dim-foot\)|var\(--dim-h\)) \* ([\d.]+)\)/g)].map((m) => [Number(m[1]), Math.round(m[2] ? h - foot * m[3] : 210 * m[3])]); };

module.exports = async function run() {
  const card = body('body.top-solid .modal-backdrop:has(+ #cloud-sheet)'), office = body('  body.top-solid.office-wide-on .modal-backdrop');
  await t.group('167a — V216.2: in the middle', () => {
    const s = stops(card, 800); t.eq(s.length, 14, 'the cloud’s card: a fade at each end');
    t.eq(J([s[0], s[6], s[7], s[13]]), J([[0, 0], [1, 210], [1, 680], [0, 800]]), 'nothing at the top, full round the card and well below it, nothing at the very foot');
    t.eq(J(s.slice(7).reverse().map((x) => x[0])), J(s.slice(0, 7).map((x) => x[0])), 'the two ends are the same'); t.ok(s.every((x, i) => !i || x[1] > s[i - 1][1]), 'each step further down than the last');
    t.eq(J(stops(office, 800)), J(s), 'the office’s, on a wide screen: the same');
    const c = css(), at = c.indexOf('\n  body.top-solid.office-wide-on .modal-backdrop {'); t.eq(c.slice(c.lastIndexOf('@media', at), at).trim(), '@media (min-width: 700px) {', '…from the width they move to the middle');
    t.includes(read('cloudmark.js'), "sheet.id = 'cloud-sheet';", 'the card is still called that');
  });
  await t.group('167b — V216.2: from the bottom', () => {
    const c = css(), i = c.indexOf('body.top-solid .modal-backdrop, body.top-solid .oj-backdrop'), r = c.slice(i, c.indexOf('}', i)); t.excludes(r, '100%', 'the dark goes right down behind it');
    t.excludes(c, '\n  body.top-solid .modal-backdrop {', '…on a wide screen too');
  });
  await t.group('167c — V216.2: the cache', () => { t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v216-2';", 'cache key pat-v216-2'); });
};
