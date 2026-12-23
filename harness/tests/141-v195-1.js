/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   141 — V195.1: a banner or a sheet already showing doesn't slide in again at every redraw.
     141a  first shown: slides in; redrawn: carries on from where it was; closed and opened: slides in.
     141b  one sheet for another: the new one slides, the darkness behind stays; a clock put back is harmless.
     141c  logging an item keeps the update banner; the wall, the full redraw and the quick one all ask.
   ⚠ CANNOT PROVE: how it looks. Real Chrome did (390 and 1280): five redraws, five slides before, one after. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { populated } = require('../fixture');
const core = fs.readFileSync(path.join(APP_DIR, 'render-core.js'), 'utf8');

// What a redraw leaves in #app: new elements every time.
const node = (cls, id, label) => ({ className: cls, id: id || '', style: {}, getAttribute: (k) => k === 'aria-label' ? (label || null) : null });
function draw(app, at, ...els) {
  app.sandbox.__root = { querySelectorAll: (s) => els.filter((e) => s.split(',').some((c) => (' ' + e.className + ' ').includes(' ' + c.trim().slice(1) + ' '))) };
  app.run(`(() => { const was = Date.now; Date.now = () => ${at}; try { overlaysCarryOn(__root); } finally { Date.now = was; } })()`);
  return els.map((e) => e.style.animationDelay);
}
const T = 1800000000000;

module.exports = async function run() {
  await t.group('141a — V195.1: shown once, slides once', async () => {
    const app = populated();
    const set = () => [node('update-banner'), node('modal-backdrop', 'x-back'), node('fail-sheet preset-switch-sheet', '', 'Switch preset'), node('bulk-sheet', 'why')];
    t.deepEq(draw(app, T, ...set()), [undefined, undefined, undefined, undefined], 'first shown: each slides in');
    t.deepEq(draw(app, T + 100, ...set()), ['-100ms', '-100ms', '-100ms', '-100ms'], 'redrawn half way in: each carries on from there');
    t.deepEq(draw(app, T + 5000, ...set()), ['-5000ms', '-5000ms', '-5000ms', '-5000ms'], '…counted from when it first appeared, not the last redraw');
    draw(app, T + 6000);
    t.deepEq(draw(app, T + 7000, ...set()), [undefined, undefined, undefined, undefined], 'shut, then opened again: slides in');
  });
  await t.group('141b — V195.1: one sheet for another; a clock put back', async () => {
    const app = populated();
    draw(app, T, node('modal-backdrop', 'a-back'), node('fail-sheet', '', 'Readings'));
    t.deepEq(draw(app, T + 900, node('modal-backdrop', 'b-back'), node('fail-sheet', '', 'Log again')), ['-900ms', undefined], 'the new sheet slides, the darkness stays');
    t.deepEq(draw(app, T + 1000, node('modal-backdrop'), node('modal-backdrop'), node('fail-sheet', '', 'Log again')), ['-1000ms', undefined, '-100ms'], 'a second backdrop is its own');
    t.deepEq(draw(app, T - 60000, node('modal-backdrop'), node('modal-backdrop'), node('fail-sheet', '', 'Log again')), ['0ms', '0ms', '0ms'], 'a clock put back never holds one off the screen');
    app.sandbox.__bad = { querySelectorAll: () => { throw new Error('no'); } };
    t.eq(app.run('(() => { try { overlaysCarryOn(__bad); return "ok"; } catch (e) { return "threw"; } })()'), 'ok', 'it never breaks a redraw');
  });
  await t.group('141c — V195.1: the update banner stays through a logged item; every way #app is drawn asks', async () => {
    const app = populated();
    const s = app.state();
    s.activeId = s.sessions[0].id; s.view = 'entry'; s.cursor = s.sessions[0].items.length;
    s.updateAvailable = true; s.updateDismissed = false; s.updateVersion = 'V196';
    app.run('overlayCalls = 0; overlayWas = overlaysCarryOn; overlaysCarryOn = (r) => { overlayCalls += (r === document.getElementById("app")) ? 1 : 100; return overlayWas(r); }');
    app.fn('refreshEntryAfterLog')();
    const h = app.doc.getElementById('app').innerHTML;
    t.includes(h, 'id="update-refresh"', 'an item logged: the banner is still there'); t.includes(h, 'id="pass-btn"', '…with the testing screen');
    t.eq(app.run('overlayCalls'), 1, 'the quick redraw asks');
    app.fn('render')(); t.eq(app.run('overlayCalls'), 2, 'the full redraw asks');
    s.updateDismissed = true; app.fn('refreshEntryAfterLog')(); t.excludes(app.doc.getElementById('app').innerHTML, 'id="update-refresh"', 'put away with ×: not brought back');
    const wall = core.indexOf('app.innerHTML = wallHTML;');
    t.eq(core.slice(wall, wall + 80).includes('overlaysCarryOn(app)'), true, 'the wall asks too');
  });
};
