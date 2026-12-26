/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   166 — V216: a bottom pop-up swipes down.
     166a  how far, how fast; let go early or interrupted, it goes back.
     166b  a list scrolls first; sideways is nobody's.
     166c  a rolling tap still taps; a drag never does.
     166d  something typed: asked, for a swipe and a tap outside.
     166e  the ones left alone, and the ones that need an answer.
     166f  release V216.
   ⚠ CANNOT PROVE: how it feels, or that an iPhone keeps the page still. Real Chrome with real touches did the rest. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const wait = () => new Promise((r) => setTimeout(r, 15));

// One pop-up made of plain parts, 400 px tall, and a finger. o: action (its backdrop's), body (made on <body>), list ({ top }), field, canvas, id.
function pop(o = {}) {
  const app = freshApp();
  app.run(`globalThis._o = ${J(o)}; globalThis._shut = 0; globalThis._taps = 0; globalThis._asked = [];
    openConfirmSheet = (x) => _asked.push(x);
    window.matchMedia = () => ({ matches: true });   // no movement: it shuts at once
    getComputedStyle = window.getComputedStyle = (n) => ({ overflowY: n.over || 'visible' });
    globalThis._part = (cls, up) => ({ cls, className: cls, style: {}, parentElement: up || null, isConnected: true, scrollHeight: 10, clientHeight: 10, scrollTop: 0, tagName: 'DIV', type: '', at: {},
      classList: { contains(c) { return cls.split(' ').includes(c); } }, getAttribute(k) { return this.at[k] || null; },
      matches(s) { return s.split(',').some((q) => { q = q.trim(); return q[0] === '.' ? this.classList.contains(q.slice(1)) : q[0] === '[' ? !!this.at[q.slice(1, -1)] : q === this.tagName.toLowerCase(); }); },
      closest(s) { for (let n = this; n; n = n.parentElement) if (n.matches(s)) return n; return null; } });
    globalThis._back = _part('modal-backdrop'); if (_o.action !== false) _back.at['data-action'] = 'x'; if (_o.body) _back.parentNode = document.body; _back.click = () => { _shut++; };
    globalThis._sheet = _part('bulk-sheet'); _sheet.id = _o.id || ''; _sheet.at['aria-label'] = 'One'; _sheet.offsetHeight = 400; _sheet.previousElementSibling = _back; _back.nextElementSibling = _sheet;
    globalThis._list = _part('sheet-scroll', _sheet); if (_o.list) { _list.over = 'auto'; _list.scrollHeight = 900; _list.clientHeight = 200; _list.scrollTop = _o.list.top; }
    globalThis._btn = _part('b', _list); _btn.tagName = _o.canvas ? 'CANVAS' : 'BUTTON'; _btn.click = () => { _taps++; };
    globalThis._box = { id: 'box', type: 'text', value: 'Office' };
    _sheet.querySelectorAll = () => _o.field ? [_box] : []; _sheet.querySelector = (s) => (s === 'canvas' && _o.canvas) ? _btn : null;
    globalThis._there = [_sheet]; globalThis._q = document.querySelectorAll.bind(document); document.querySelectorAll = (s) => s === '.bulk-sheet, .fail-sheet' ? _there : _q(s);
    globalThis._clock = 1000; Date.now = () => _clock;
    globalThis._ev = (type, x, y) => ({ type, target: _btn, cancelable: true, no: 0, preventDefault() { this.no++; }, touches: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] });
    // The finger: down at 100,300, through each [dx, dy], ms between them; 'end' how it leaves.
    globalThis._go = (path, ms, end) => { sheetTouchStart(_ev('touchstart', 100, 300)); let no = 0; path.forEach(([x, y]) => { _clock += ms; const e = _ev('touchmove', 100 + x, 300 + y); sheetTouchMove(e); no += e.no; }); globalThis._mid = _sheet.style.transform || ''; const e = _ev(end || 'touchend'); sheetTouchEnd(e); return [no, e.no]; };`);
  app.go = async (p, ms = 100, end) => { const r = app.run(`JSON.stringify(_go(${J(p)}, ${ms}, ${J(end || '')}))`); await wait(); return JSON.parse(r); };
  app.shut = () => app.run('_shut'); app.at = () => app.run("_sheet.style.transform || ''");
  return app;
}
const down = (n) => [[0, 5], [0, 12], [0, n / 2], [0, n]];

module.exports = async function run() {
  const realNow = Date.now;
  await t.group('166a — V216: how far, how fast', async () => {
    let a = pop(); await a.go(down(160)); t.eq(a.shut(), 1, 'pulled well down: it closes, by its own backdrop');
    a = pop(); await a.go(down(80)); t.eq(a.shut(), 0, 'a little way, slowly: it stays'); t.eq(a.run('_mid'), 'translateY(70px)', '…having followed the finger'); t.eq(a.at(), '', '…and is back where it was');
    a = pop(); await a.go(down(80), 20); t.eq(a.shut(), 1, 'the same way, quickly: a flick closes it');
    a = pop(); await a.go(down(26), 5); t.eq(a.shut(), 0, 'but not a twitch');
    a = pop(); await a.go(down(300), 100, 'touchcancel'); t.eq(a.shut() + a.at(), '0', 'interrupted: it goes back'); 
    a = pop(); await a.go([[0, 20], [0, 250], [0, 20]]); t.eq(a.shut(), 0, 'pulled down, then put back: it stays');
    a = pop(); await a.go([[0, -5], [0, -80]]); t.eq(a.shut() + a.run('_mid'), '0', 'up does nothing');
  });

  await t.group('166b — V216: a list first', async () => {
    let a = pop({ list: { top: 40 } }), r = await a.go(down(200)); t.eq(a.shut(), 0, 'part way down a list: the list scrolls'); t.eq(r[0], 0, '…and nothing of it is refused');
    a = pop({ list: { top: 0 } }); await a.go(down(200)); t.eq(a.shut(), 1, 'at its top: the pop-up goes');
    a = pop({ list: { top: 0 } }); r = await a.go([[0, -6], [0, -90]]); t.eq(r[0], 0, 'at its top, going up: the list scrolls');
    a = pop(); r = await a.go([[0, -6], [0, -90]]); t.eq(r[0], 2, 'no list at all: the page behind is kept still');
    a = pop(); r = await a.go([[8, 2], [90, 200]]); t.eq(a.shut() + ' ' + r[0], '0 0', 'sideways: not ours, wherever it goes next');
  });

  await t.group('166c — V216: taps', async () => {
    let a = pop(), r = await a.go([[1, 5]]); t.eq(a.run('_taps'), 1, 'a thumb that rolled 5 px: still a tap, once'); t.eq(r[1], 1, '…the browser’s own refused, so never twice');
    a = pop(); r = await a.go([]); t.eq(a.run('_taps') + ' ' + r[1], '0 0', 'a still one is left to the browser');
    a = pop(); r = await a.go(down(60)); t.eq(a.run('_taps') + ' ' + r[1], '0 1', 'a drag that began on a button never presses it');
    a = pop({ list: { top: 0 } }); await a.go([[0, 4]]); t.eq(a.run('_taps'), 1, 'the same in a list');
  });

  await t.group('166d — V216: something typed', async () => {
    let a = pop({ field: true }); a.run('sheetNote(_sheet)'); await a.go(down(200)); t.eq(a.shut() + ' ' + a.run('_asked.length'), '1 0', 'a box only looked at: it closes');
    a = pop({ field: true }); a.run("sheetNote(_sheet); _box.value = 'Office 2'; sheetNote(_sheet)"); await a.go(down(200)); t.eq(a.shut(), 0, 'typed in: it stays'); t.eq(a.at(), '', '…back in its place'); t.eq(a.run('_asked[0].title + _asked[0].confirmLabel'), 'Close without saving?Discard', '…and asks');
    a.run('_asked[0].onConfirm()'); t.eq(a.shut(), 1, 'Discard closes it');
    a.run("_box.value = 'Office'"); t.eq(a.run('sheetTyped(_sheet)'), false, 'put back as it was: nothing to lose');
    a.run("_box.value = 'Kitchen'; _there = []; sheetForget(); _there = [_sheet]"); t.eq(a.run('sheetTyped(_sheet)'), false, 'closed and opened again with other words in it: nothing typed yet');
    a = pop({ canvas: true }); a.run('state.signaturePadHasInk = true'); t.eq(a.run('sheetTyped(_sheet)'), true, 'a signature drawn counts');
    const tap = (typed, sure) => { const b = pop({ field: true }); return b.run(`(() => { const on = {}; const was = document.addEventListener; document.addEventListener = (k, f) => { (on[k] = on[k] || []).push(f); }; initSheetSwipe(); document.addEventListener = was; sheetNote(_sheet); if (${typed}) _box.value = 'x';
      let no = 0; const hear = () => on.click.forEach((f) => f({ target: _back, stopPropagation() { no++; }, preventDefault() {} })); if (${sure}) { _back.click = hear; _sheetShut(_back); } else hear(); return no + ' ' + _asked.length; })()`); };
    t.eq(tap(true, false), '1 1', 'a tap outside asks too'); t.eq(tap(false, false), '0 0', '…only when something was typed'); t.eq(tap(true, true), '0 0', '…and never of the closing tap itself');
    t.ok(/_overlayShown = seen;\n    sheetForget\(\);/.test(read('render-core.js')) && /function focusSheetClosed\(\) \{\n  sheetForget\(\);/.test(read('feedback.js')), 'forgotten whichever way it closed');
  });

  await t.group('166e — V216: the ones left alone', async () => {
    let a = pop({ action: false }); await a.go(down(300)); t.eq(a.shut(), 0, 'one that needs an answer stays'); t.eq(a.run('_mid'), 'translateY(36px)', '…having given a little');
    a = pop({ action: false, body: true }); await a.go(down(200)); t.eq(a.shut(), 1, 'one made on the page itself closes');
    for (const [name, o, js] of [['a tutorial’s', {}, 'state.tourOpen = true'], ['the cloud’s card', { id: 'cloud-sheet' }, ''], ['a signature being drawn', { canvas: true }, ''], ['the office’s, in the middle of a wide screen', {}, "document.body.classList.add('office-wide-on'); window.innerWidth = 1200"]]) {
      a = pop(o); if (js) a.run(js); const r = await a.go(down(250)); t.eq(a.shut() + ' ' + r[0], '0 0', name);
    }
    t.ok(/initSheetDragGuard\(\);\ninitSheetSwipe\(\);/.test(read('boot.js')), 'started once, at boot');
  });

  await t.group('166f — release V216', () => {
    const css = read('styles.css'); t.includes(css, '#app .modal-backdrop:not([data-action]) + .bulk-sheet .bulk-sheet-handle, #app .modal-backdrop:not([data-action]) + .fail-sheet .fail-sheet-handle { visibility: hidden; }', 'no bar on one that can’t be pulled'); t.includes(css, '.modal-backdrop { touch-action: none; }', 'the page stays still behind the dimming');
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V216V216', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v216", 'cache key pat-v216 (V216.2: 167c)');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Swipe pop-ups down.</strong>', '…this one'); t.includes(copy, 'PATGo asks before losing it.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V216', 'V215', 'V214']), 'About: three versions'); t.includes(help, 'A long list scrolls first, then the pop-up moves once the list is at its top.', 'V216’s line'); t.includes(help, 'draw the jobs you can see and bring in the rest as you scroll', 'V215’s as it was'); t.includes(help, 'The top of the screen is no longer blurred', 'V214’s as it was');
  });
  Date.now = realNow;
};
