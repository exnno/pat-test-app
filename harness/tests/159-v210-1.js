/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   159 — V210.1: three things Peter found in the business tutorials (25 Dec).
     159a  History, shared setup, Descriptions, Clients & Sites: the real button is lit and tapped, on every size.
     159b  a sheet that slides up: rolled, and the card placed, for where it will stop.
     159c  the harness: an app’s timers are let go after each file, and a run out of memory is never “caught”.
   ⚠ CANNOT PROVE: how the slide looks. Filmed in Chrome and WebKit. */
'use strict';
const t = require('../assert');
const { freshApp } = require('../fixture');
const { html, BIG } = require('./103-v164.js').kit;
const REAL = 'c1c1c1c1-0000-4000-8000-00000000000a';
const step = (app) => app.run('_tutSteps()[state.tourStep].key');
const on = (app) => app.run('_tutSteps()[state.tourStep].go ? tourSkip() : tourNext(); if (_tutTimer) _tutAdvance();');
function at(role, w, h, id, key) {
  const app = freshApp(); app.run(`window.innerWidth = ${w}; window.innerHeight = ${h};`);
  app.sandbox.__list = [{ id: BIG, name: 'Real Firm Ltd', role, def: true, n: 4, oj: false, p: 'active' }];
  app.run(`syncActive = () => true; businessLoad = () => ({ u: '${REAL}', at: 1, list: __list }); cloudUserId = () => '${REAL}'; _syncCurrentUserId = () => '${REAL}'; _bizClient = () => new Promise(() => {}); cloudClient = _bizClient; _office = null; state.welcomeSeen = true; state.view = 'settingsTutorials'; render();`);
  app.fn('openTutorial')(id, 'settingsTutorials'); for (let i = 0; i < 40 && step(app) !== key; i++) on(app); t.eq(step(app), key, 'at ' + key);
  return app;
}
const SIZES = [['phone', 'owner', 390, 844], ['more', 'office', 390, 844], ['more', 'owner', 720, 1000], ['full', 'owner', 820, 1180], ['full', 'owner', 1440, 900], ['phone', 'team_leader', 390, 844]];

module.exports = async function run() {
  await t.group('159a — V210.1: on to the next page the way it is really reached', () => {
    // [tutorial, step, page it goes to, then per size: the page it is on, the button lit, words]
    const WAYS = [
      ['people', 'history', 'history', { phone: ['sessions', 'history-line', 'right at the bottom'], more: ['officeMore', 'office-more-history', 'under More'], full: ['people', 'office-go-history', 'in the menu'] }],
      ['rules', 'page', 'businessRules', { phone: ['cloudBusiness', 'biz-rules-0', 'Account &amp; Sync → Business'], more: ['officeMore', 'office-more-rules', 'This is <strong>More</strong>'], full: ['sessions', 'office-go-rules', 'in the menu'] }],
      ['rules', 'tokit', 'businessKit', { phone: ['cloudBusiness', 'biz-kit-0', 'Account &amp; Sync → Business'], more: ['businessRules', 'office-tab-', 'at the top'], full: ['businessRules', 'office-tab-qp', 'at the top'] }],
      ['rules', 'words', 'businessWords', { phone: ['cloudBusiness', 'biz-words-0', 'same Business page'], more: ['businessKit', 'office-tab-words', 'along the top'], full: ['businessKit', 'office-tab-words', 'along the top'] }],
      ['rules', 'toclients', 'settingsClients', { phone: ['cloudBusiness', 'biz-places-0', 'on the Business page'], more: ['officeMore', 'office-more-clients', 'under More'], full: ['businessWords', 'office-go-clients', 'in the menu'] }]
    ];
    for (const [id, key, to, by] of WAYS) for (const [size, role, w, h] of SIZES) {
      const app = at(role, w, h, id, key), [view, btn, words] = by[size], who = `${id}/${key}, ${role} ${w} wide`;
      const s = app.run('(() => { const s = _tutSteps()[state.tourStep]; return { go: s.go, sel: s.target + "," + s.wide, text: _tutStepText(s) }; })()');
      t.eq(app.run('_tut.st.view'), view, `${who}: on ${view}`); t.includes(html(app).split('id="tut-card"')[0], `id="${btn}`, '…its button is there'); t.includes(s.sel, '#' + btn, '…and is what’s lit');
      t.includes(s.text, words, '…the words say where'); t.eq(s.go, true, '…it waits for the tap'); on(app); t.eq(app.run('_tut.st.view'), to, '…which goes there');
      app.fn('tourBack')(); t.deepEq([step(app), app.run('_tut.st.view')], [key, view], '…and Back comes back');
    }
    t.includes(at('owner', 390, 844, 'people', 'history').run('_tut.st.jobsTab'), 'cloud', 'the Business tab, not This Device');
    t.includes(at('owner', 820, 1180, 'rules', 'tokit').run('_tutStepText(_tutSteps()[state.tourStep])'), '<strong>Quick Pick</strong>', 'a tablet’s tab says Quick Pick'); t.includes(at('office', 390, 844, 'rules', 'tokit').run('_tutStepText(_tutSteps()[state.tourStep])'), 'Quick Pick, fail reasons and Multi Pick', '…a phone’s the longer words');
  });

  await t.group('159b — V210.1: a sheet still rising', () => {
    const app = freshApp(); app.run(`_tut = { spot: { end: 'bottom', side: '' }, biz: {} }; window.innerHeight = 844; window.innerWidth = 390; const _get = document.getElementById; document.getElementById = (id) => id === 'tut-card' ? { offsetHeight: 200 } : _get.call(document, id);
      globalThis.roll = (up) => { const box = { scrollTop: 0, scrollHeight: 1200, clientHeight: 500, querySelector: () => null, getBoundingClientRect: () => ({ top: 200 + up, bottom: 760 + up }) };
        const el = { closest: (q) => /sheet-scroll/.test(q) ? box : null, getBoundingClientRect: () => ({ top: 260 + up - box.scrollTop, bottom: 400 + up - box.scrollTop }) }; _tutRoll(el, {}, true, up); return Math.round(box.scrollTop); };
      globalThis.DOMMatrixReadOnly = function (s) { this.m42 = Number(s); }; globalThis.getComputedStyle = (x) => ({ transform: x.y });`);
    const still = app.run('roll(0)'); t.eq(app.run('roll(700)'), still, 'rolled the same amount as when it has stopped'); t.eq(app.run('roll(120)'), still, '…from anywhere on the way');
    t.deepEq([app.run("_tutToRise({ y: '640' })"), app.run("_tutToRise({ y: '0' })"), app.run("_tutToRise({ y: 'none' })")], [640, 0, 0], 'how far it has to go');
    app.run('globalThis.DOMMatrixReadOnly = undefined'); t.eq(app.run("_tutToRise({ y: '640' })"), 0, 'a browser that can’t say: 0');
    const ins = "{ top: 0, bottom: 0 }"; t.eq(app.run(`_tutOverSpot(260, 400, { w: 360, h: 200 }, 390, 844, ${ins}).end`), 'bottom', 'a control high up: the card stays at the bottom'); t.eq(app.run(`_tutOverSpot(700, 760, { w: 360, h: 200 }, 390, 844, ${ins}).end`), 'top', 'one low down: the top');
    // The whole of it: a rising sheet, and which ends the card is put at before and after it stops.
    const p = app.run(`(() => { const ends = [], rise = { y: 640 }; let done; const sheet = { getAnimations: () => rise.y ? [{ playState: 'running', finished: { catch: () => ({ then: (f) => f() }) } }] : [] };
      const el = { classList: { add() {} }, closest: (q) => /fail-sheet/.test(q) ? sheet : null, getBoundingClientRect: () => ({ top: 260 + rise.y, bottom: 400 + rise.y, left: 0, width: 300, height: 140 }) };
      globalThis.DOMMatrixReadOnly = function () { this.m42 = rise.y; }; state.tourOpen = true; state.tourStep = 0; _tut.steps = [{ key: 'x', target: '#x' }]; _tutSteps = () => _tut.steps; _tutTarget = () => el; _tutRing = () => ({ classList: { toggle() {} } }); _tutInsets = () => (${ins}); _tutBeside = () => null; _tutHole = () => {}; _tutCardAt = (c, s) => { ends.push(s.end); _tut.spot = s; };
      document.getElementById = (id) => id === 'tut-card' ? { offsetHeight: 200, offsetWidth: 360 } : null; tutPlace(false); rise.y = 0; tutPlace(false); return ends.join(); })()`);
    t.eq(p, 'bottom,bottom', 'the card is put once, at the end it will be at');
  });

  // Last in the file: it lets go of every timer the groups above left.
  await t.group('159c — V210.2: the tests let go of what they made', async () => {
    const stubs = require('../stubs'), { bootApp } = require('../load'), fs = require('fs'), path = require('path'), { APP_DIR } = require('../load');
    stubs.releaseTimers(); const app = bootApp(); t.ok(app.run('typeof setInterval') === 'function', 'an app starts'); app.run('globalThis.n = 0; setInterval(() => { n++; }, 5); setTimeout(() => { n += 100; }, 5); globalThis.off = setTimeout(() => { n += 1000; }, 5); clearTimeout(off);');
    await new Promise((r) => setTimeout(r, 60)); const n = app.run('n'); t.ok(n > 100 && n < 1000, 'its timers run, and one put off doesn’t');
    t.ok(stubs.releaseTimers() > 0, 'let go'); const at = app.run('n'); await new Promise((r) => setTimeout(r, 40)); t.eq(app.run('n'), at, '…and none runs again'); t.eq(stubs.releaseTimers(), 0, '…with none left');
    const src = (f) => fs.readFileSync(path.join(APP_DIR, 'harness', f), 'utf8'); t.includes(src('run.js'), 'await mod();\n    releaseTimers();', 'after every test file');
    const mut = src('mutate.js'), tail = mut.slice(mut.indexOf('\nfunction main() {')); t.includes(tail, "if (/heap out of memory/.test(out)) ranOut = true;", 'the sweep hears of a run that ran out of memory'); t.includes(tail, '    if (ranOut) {\n      aborted.push(m);', '…and says it wasn’t checked');
  });
};
