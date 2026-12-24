/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   157 — V209.1, the hotfix (Peter, on his iPhone: "clipping and white boxes"; buttons under the card; the sample certificate's box resizing).
     157a  the dim: a flat path with a hole, never more than the screen and a little; two holes only while they don't touch.
     157b  the card stands clear by where it REALLY is: past an iPhone's clock and home bar.
     157c  the hole: opened, closed while a control isn't there, gone at the end.
     157d  the card fades in whole; the certificate's frame is one size.
   ⚠ CANNOT PROVE what a phone draws. Safari's engine was filmed, 30 frames a second, on V209 and on this. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;

module.exports = async function run() {
  await t.group('157a — V209.1: the dim', () => {
    const app = freshApp(), P = app.fn('tutDimPath'), h = { x: 10, y: 20, w: 100, h: 50, r: 14 };
    t.eq(P(390, 844, []), 'M0 0H510V964H0Z', 'closed: one sheet, 60 past each edge of the screen');
    const one = P(390, 844, [h]); t.eq(one, 'M0 0H510V964H0ZM84 80H156A14 14 0 0 1 170 94V116A14 14 0 0 1 156 130H84A14 14 0 0 1 70 116V94A14 14 0 0 1 84 80Z', 'a hole just where the box is'); t.eq((P(390, 844, [h, h]).match(/Z/g) || []).length, 3, 'two holes: two outlines');
    t.includes(P(390, 844, [{ x: 0, y: 0, w: 20, h: 10, r: 14 }]), 'A5 5 ', 'a small one: its corners no rounder than it can be');
    const css = read('styles.css'), rule = (s) => { const i = css.indexOf('\n' + s + ' {'); return css.slice(i, css.indexOf('}', i)); };
    t.includes(rule('.tut-dim'), `inset: -${app.run('TUT_BLEED')}px;`, 'the sheet and its outline reach as far as each other'); t.includes(read('tour.js'), 'fill-rule="evenodd"', 'a hole is a hole');
    ['.tut-dim', '.tut-ring', '.tut-card'].forEach((s) => { t.excludes(rule(s), 'transition', s + ': nothing about its place or size is animated'); t.excludes(rule(s), 'will-change', '…nor kept as a layer of its own'); });
  });

  await t.group('157b — V209.1: clear of the card on an iPhone', () => {
    const app = freshApp(), end = app.fn('tutCardEnd'), spot = app.fn('tutCardSpot'), ins = { top: 71, bottom: 46 };
    t.deepEq(end(560, 610, 200, 844, 'bottom'), { end: 'bottom', dy: 0 }, 'no home bar: clear, as before'); t.eq(end(560, 610, 200, 844, 'bottom', ins).end, 'top', 'a home bar: the card stands higher, so it would cover it: the other end');
    t.eq(end(225, 270, 200, 844, 'top').end, 'top', 'no clock: clear at the top'); t.eq(end(225, 270, 200, 844, 'top', ins).end, 'bottom', 'a clock: it isn’t');
    const x = end(560, 610, 500, 844, null, ins); t.eq([x.end, 610 - x.dy <= 844 - 46 - 500 - 12].join(), 'bottom,true', 'no room at either end: the page moves far enough to clear the card and the bar');
    const w = spot({ top: 60, bottom: 560, left: 300, right: 700 }, { w: 400, h: 200 }, 1180, 820, { end: 'bottom', side: '' }, { top: 30, bottom: 60 }); t.deepEq([w.end, w.side], ['bottom', 'r'], 'a tablet’s bar counts too');
    app.sandbox.getComputedStyle = (c) => (c.className.includes('top') ? { top: '71px', bottom: 'auto' } : { top: 'auto', bottom: '46px' }); app.run("getComputedStyle = globalThis.getComputedStyle; globalThis.__c = document.createElement('div'); __c.className = 'tut-card tut-card-side'; __c.style.left = '9px'");
    t.eq(app.run('JSON.stringify(_tutInsets(__c))'), J(ins), 'asked of the page itself'); t.eq(app.run('__c.className + __c.style.left'), 'tut-card tut-card-side9px', '…and the card left as it was');
  });

  await t.group('157c — V209.1: the hole', () => {
    const app = freshApp(); app.run("globalThis.sets = []; _tutDimSet = (h) => sets.push(h.map((x) => x.x)); globalThis.patches = []; _tutPatch = (h, a, b) => patches.push([h.x, a, b])");
    app.run("{ const was = document.getElementById.bind(document), els = {}; ['tut-ring', 'tut-dim'].forEach((id) => { els[id] = document.createElement('div'); els[id].id = id; document.body.appendChild(els[id]); }); globalThis.els = els; document.getElementById = (id) => (els[id] ? (els[id].gone ? null : els[id]) : was(id)); const drop = document.body.removeChild.bind(document.body); els['tut-ring'].parentNode = els['tut-dim'].parentNode = { removeChild: (e) => { e.gone = true; } }; }"); app.fn('openPractice')('sessions');
    const go = (h, now) => { app.sandbox.__h = h; app.run(`sets = []; patches = []; _tutHole(__h, ${!!now}, true)`); return [JSON.parse(app.run('JSON.stringify(sets)')), JSON.parse(app.run('JSON.stringify(patches)'))]; };
    const a = { x: 10, y: 10, w: 50, h: 50, r: 14 }, b = { x: 10, y: 200, w: 50, h: 50, r: 14 }, c = { x: 30, y: 220, w: 90, h: 50, r: 14 };
    t.deepEq(go(a, true), [[[10]], []], 'at once: there, nothing faded'); t.deepEq(go(b), [[[10, 10]], [[10, 0, 1], [10, 1, 0]]], 'on to another: the old one closes as the new one opens');
    t.deepEq(go(c), [[[30]], [[30, 1, 0]]], 'two that touch: only the new one (they would cancel out)'); t.deepEq(go(c), [[], []], 'the same place: nothing at all'); t.deepEq(go(null), [[[30]], [[30, 0, 1]]], 'closed: it fades shut');
    t.eq(app.run("document.getElementById('tut-ring').classList.contains('tut-ring-off')"), true, '…and no blue box');
    app.run("globalThis.holes = []; _tutHole = (h) => holes.push(h ? 1 : 0); globalThis.offs = 0; _tutDimOff = () => { offs++; }; _tutTarget = () => null; _tut.spot = { end: 'top', side: '' }; tutPlace(false)");
    t.eq(app.run('JSON.stringify([holes, offs, _tut.spot.end])'), '[[0],0,"top"]', 'its control isn’t there for the moment (a sheet has shut): all dim, not all bright, and the card stays'); app.run('state.tourStep = _tutSteps().length - 1; tutPlace(false)'); t.eq(app.run('offs'), 1, 'the last step: no dim'); app.fn('closeTour')();
    app.run('_tutRingRemove()'); t.eq(app.run("!!document.getElementById('tut-dim')"), false, 'closed: the dim goes too');
  });

  await t.group('157d — V209.1: the card, and the sample certificate’s frame', () => {
    const app = freshApp(); app.fn('openPractice')('sessions'); app.run("globalThis.fades = []; _tutFadeIn = (el, a, b, ms, low) => fades.push([a, low || 0]); globalThis.__c = document.createElement('div'); _tut.spot = { end: 'top', side: '' }");
    const at = (s, snap) => { app.sandbox.__s = s; app.run(`fades = []; _tutCardAt(__c, __s, ${!!snap})`); return JSON.parse(app.run('JSON.stringify(fades)')); };
    t.deepEq(at({ end: 'top', side: '' }), [], 'the same spot: it doesn’t stir'); t.deepEq(at({ end: 'bottom', side: '' }), [['none', 0]], 'the other end: it fades in there, and never flies'); t.deepEq(at({ end: 'top', side: '' }, true), [], 'turned round: there at once');
    const tour = read('tour.js'), css = read('styles.css'); t.includes(tour, "'none', 'none', TUT_TEXT_MS, 0.35)", 'new words never start from an empty card'); t.includes(tour, '_tut.cardIn !== state.tourStep', '…nor twice over when the card itself is coming in');
    const rule = css.slice(css.indexOf('.tut-page-wait, .tut-cert-pages .pdf-page-canvas {')).split('}')[0]; t.includes(rule, 'width: 100% !important; height: auto !important; aspect-ratio: 210 / 297;', 'the place kept for the page is the page’s own size'); t.excludes(css, 'tut-cert-up', 'the sheet doesn’t slide');
    app.run("globalThis.__s = { style: {} }; _tutCertSize(__s, 300, 844)"); t.eq(app.run('__s.style.height'), '544px', 'from under the card to the foot of the screen');
  });
};
