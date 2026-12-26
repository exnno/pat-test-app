/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   171 — V220: the animations and the update card (R123 1A–6A).
     171a  the switch: off, Reduce Motion or an old browser = PATGo's plain words.
     171b  a wait: nothing for half a second, and a redraw carries on.
     171c  when the opening plays.
     171d  the opening is never in the way: a tap skips it and touches nothing; an update and the cloud's card wait.
     171e  the cards: never on the testing screen, never over a question; a toast when they can't be shown.
     171f  the update card: once, with its words settled, clear of the clock's strip.
     171g  where they are, and are not.
     171h  release V220.
   The drawing itself can't be run here (no canvas): it is looked at in Chrome. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp, withSession, withItem } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const RM = '(prefers-reduced-motion: reduce)';

/* A browser that can draw, as far as motion.js can tell. `clock` is the page's, in ms; `step()` is a frame. */
function moving(opts) {
  const app = freshApp(opts), w = { clock: 5000, frames: [] };
  app.sandbox.Path2D = function () { return new Proxy({}, { get: () => () => {} }); };
  app.sandbox.performance = { now: () => w.clock };
  app.sandbox.requestAnimationFrame = (fn) => { w.frames.push(fn); return w.frames.length; };
  const ctx = new Proxy({}, { get: (o, k) => k in o ? o[k] : () => ({ addColorStop() {} }), set: (o, k, v) => { o[k] = v; return true; } });
  const make = app.doc.createElement.bind(app.doc);
  app.doc.createElement = (tag) => {
    const el = make(tag), cv = { style: {}, clientWidth: 400, clientHeight: 400, isConnected: true, getContext: () => ctx, getAttribute: () => null, getBoundingClientRect: () => ({}) }, bg = { style: {} };
    const q = el.querySelector.bind(el); el.cv = cv;
    el.querySelector = (s) => s === 'canvas' ? cv : s === '.mo-open-bg' ? bg : q(s);
    return el;
  };
  w.step = (ms) => { w.clock += ms; const f = w.frames; w.frames = []; f.forEach((fn) => fn(w.clock)); };
  app.w = w;
  app.kids = (test) => app.doc.body.children.filter(test);
  app.cards = () => app.kids((c) => /mo-card/.test(c.className));
  app.toasts = () => app.kids((c) => /^toast/.test(c.className)).map((c) => c.textContent);
  app.over = () => app.kids((c) => c.id === 'mo-open')[0];
  return app;
}
const ready = (app) => app.run("state.onboardedV33Seen = true; state.welcomeSeen = true; state.view = 'sessions'; state.migrationPrompt.show = false; state.saveFailure = null");

module.exports = async function run() {
  await t.group('171a — V220: the switch', () => {
    const W = '<p>Reading the cloud…</p>', app = moving();
    t.ok(app.fn('waitHTML')(W).includes('canvas'), 'on to start: a picture with the words'); t.includes(app.fn('waitHTML')(W), W, '…which are still there');
    app.fn('setMotion')(false); t.eq(app.fn('waitHTML')(W), W, 'switched off: the words, exactly as they were'); t.eq(app.storage._snapshot()['pat:motion'], '0', '…and kept'); t.eq(app.run('_moOpenKind()'), '', '…no opening'); t.eq(app.fn('moPicHTML')('send'), '', '…the cloud’s own icon');
    const again = moving({ localStorage: { 'pat:motion': '0' } }); t.eq(again.state().motionEnabled, false, 'still off when PATGo opens again'); again.fn('setMotion')(true); t.eq(again.storage._snapshot()['pat:motion'], '1', '…and on again');
    const calm = moving({ matchMedia: { [RM]: true } }); t.eq(calm.fn('waitHTML')(W), W, 'a device set to reduce motion: the words'); t.eq(calm.state().motionEnabled, true, '…the switch left alone');
    const old = freshApp(); t.eq(old.fn('waitHTML')(W), W, 'a browser that can’t draw them: the words');
    app.run("state.view = 'settingsDisplay'; render()"); const page = app.doc.getElementById('app').innerHTML; t.includes(page, 'data-change-action="motion"', 'the switch is on Theme & Sound'); t.excludes(page.slice(page.indexOf('id="motion-toggle"'), page.indexOf('id="motion-toggle"') + 140), 'checked', '…drawn as off');
    const b = moving(); b.fn('setMotion')(false); const kept = JSON.parse(b.run('JSON.stringify(buildBackup ? buildBackup() : {})')); t.eq(kept.motionEnabled, false, 'in a backup');
  });

  await t.group('171b — V220: a wait', () => {
    const app = moving(), delay = (k) => Number(/animation-delay:(\d+)ms/.exec(app.fn('waitHTML')('<p>x</p>', k))[1]);
    t.eq(delay(), 500, 'nothing for the first half second'); app.w.clock += 200; t.eq(delay(), 300, 'the page drawn again meanwhile: what is left of it'); app.w.clock += 700; t.eq(delay(), 0, '…and once it is there, it doesn’t go away again');
    app.w.clock += 1500; t.eq(delay(), 500, 'another wait, later: its own half second'); t.eq(delay('test'), 500, 'each kind its own');
    t.includes(app.fn('waitHTML')('<p>x</p>'), 'data-mo="read"', 'reading the cloud: the plug and its lines');
    // Started by the page itself: the box's own fade beginning.
    const cv = { getAttribute: () => 'read', hasAttribute: () => false, isConnected: true, clientWidth: 0 }; app.w.frames = [];
    app.fn('_moStarted')({ animationName: 'fade-in', target: { querySelector: () => cv } }); t.eq(app.w.frames.length, 0, 'any other fade starts nothing'); app.fn('_moStarted')({ animationName: 'mo-in', target: { querySelector: () => cv } }); t.eq(app.w.frames.length, 1, 'its own starts the picture');
    cv.isConnected = false; app.w.step(16); app.w.step(16); t.eq(app.w.frames.length, 0, 'the page moved on: nothing keeps running');
  });

  await t.group('171c — V220: when the opening plays', () => {
    const today = freshApp().run('todayISO()'), kind = (set, ls) => { const a = moving({ localStorage: ls || {} }); ready(a); a.run(set || ''); return a.run('_moOpenKind()'); };
    t.eq(kind(), 'day', 'the first time that day, on the Jobs list'); t.eq(kind('', { 'pat:opened': today }), '', 'once a day'); t.eq(kind('', { 'pat:opened': '2020-01-01' }), 'day', 'another day: again');
    t.eq(kind("state.view = 'today'"), 'day', 'on Today, on a computer'); t.eq(kind("state.view = 'entry'"), '', 'opened on a job: never'); t.eq(kind("state.view = 'overview'"), '', 'nor on any other page');
    t.eq(kind("sessionStorage.setItem('patgo-restart', '1')"), '', 'PATGo restarting itself for an update isn’t opening it'); const a = moving(); ready(a); a.run("sessionStorage.setItem('patgo-restart', '1'); _moOpenKind()"); t.eq(a.run('_moOpenKind()'), 'day', '…the next one is');
    t.eq(kind('state.onboardedV33Seen = false'), 'first', 'the very first time: over the setup'); t.eq(kind('state.onboardedV33Seen = false', { 'pat:opened': '2020-01-01' }), '', 'setup run again: not a first time');
    t.eq(kind('cloudWallShows = () => true'), 'first', 'the sign-in page, first ever'); t.eq(kind('cloudWallShows = () => true', { 'pat:opened': '2020-01-01' }), '', 'signed out later: straight to signing in');
    t.eq(kind("state.saveFailure = { at: 1 }"), '', 'something wrong to tell them: that first');
    t.includes(read('boot.js'), "sessionStorage.setItem('patgo-restart', '1'); } catch (e) { /* the opening may play */ }   // V220: PATGo restarting itself isn't opening it (motion.js)\n  window.location.reload();", 'said just before the restart');
    const b = read('boot.js'); t.ok(b.indexOf('  render();\n  startNote();') < b.indexOf('moOpening();') && b.indexOf('moOpening();') > 0, 'after the page is drawn and timed, so it never holds it up');
  });

  await t.group('171d — V220: the opening is never in the way', async () => {
    const app = moving(); ready(app); app.run('state.newForm.show = false; render()'); t.eq(app.fn('moOpening')(), true, 'it plays'); const el = app.over(); t.ok(el, 'over the page'); t.eq(app.storage._snapshot()['pat:opened'], app.run('todayISO()'), 'noted for today'); t.ok(app.run('document.getElementById("app").innerHTML').includes('new-session'), '…the page already drawn underneath');
    t.eq(app.run('moOpeningOn()'), true, 'known to be playing');
    app.run("state.updateAvailable = true; state.pendingWorker = {}"); t.eq(app.run('updateSafeMoment()'), false, 'an update waits for it'); app.doc.register('cloud-mark'); t.eq(app.run('cloudNoteMay()'), false, 'so does the cloud’s card');
    let stopped = 0; el.dispatchEvent({ type: 'click', preventDefault() { stopped++; }, stopPropagation() { stopped++; } }); t.eq(stopped, 2, 'a tap skips it, and goes no further'); t.includes(el.className, 'is-off', '…at once'); t.eq(app.run('moOpeningOn()'), false, '…and it is over');
    t.eq(app.run('updateSafeMoment()'), true, 'the update may go in now'); t.eq(app.run('cloudNoteMay()'), true, '…and the card'); await new Promise((r) => setTimeout(r, 200)); t.notOk(app.over(), 'gone from the page');
    t.eq(app.fn('moOpening')(), false, 'not a second time');
    const b = moving(); ready(b); b.fn('moOpening')(); for (let i = 0; i < 200 && !/is-off/.test(b.over().className); i++) b.w.step(16); t.includes(b.over().className, 'is-off', 'left alone, it ends by itself'); t.ok(b.w.clock - 5000 < 2400, '…in about two seconds');
    const c = moving(); ready(c); c.fn('moOpening')(); c.w.step(16); c.w.step(3000); t.excludes(c.over().className, 'is-off', 'a long hold-up while PATGo gets ready: it carries on where it was');
    const d = moving(); ready(d); d.run("localStorage.setItem = () => { throw new Error('full') }"); t.eq(d.fn('moOpening')(), false, 'a day that can’t be kept: it doesn’t play, or it would every time');
  });

  await t.group('171e — V220: the cards', async () => {
    const go = async (set, a) => { const app = moving(); ready(app); app.run('render(); ' + (set || '')); app.fn('sayCard')(...(a || ['tick', 'Job locked', 'A & B <Ltd>', 'Job locked'])); await tick(4); return app; };
    let app = await go(); t.eq(app.cards().length, 1, 'a card'); t.eq(app.toasts().length, 0, '…and no toast as well'); t.includes(app.cards()[0].innerHTML, 'A &amp; B &lt;Ltd&gt;', 'names as text'); t.excludes(app.cards()[0].className, 'mo-corner', 'in the middle, where people test');
    app = await go("document.body.classList.add('office-wide-on')"); t.includes(app.cards()[0].className, 'mo-corner', 'in the corner beside the office’s menu');
    app = await go("state.view = 'entry'"); t.eq(J([app.cards().length, app.toasts()]), J([0, ['Job locked']]), 'the testing screen: never; the plain message');
    app = await go("openInfoSheet({ title: 'A question', message: 'x' })"); t.eq(J([app.cards().length, app.toasts()]), J([0, ['Job locked']]), 'something open: the plain message');
    app = await go('setMotion(false)'); t.eq(J([app.cards().length, app.toasts()]), J([0, ['Job locked']]), 'switched off: as it always was'); app = await go('setMotion(false)', ['tick', 'Certificate made', 'x', '']); t.eq(app.toasts().length, 0, '…and where nothing was said, nothing is');
    app = moving(); ready(app); withSession(app, { site: 'Acme — Unit 1' }); withItem(app, { result: 'pass' }); const id = app.run('activeSession().id'); app.run("state.activeId = null; state.view = 'sessions'; render()");
    app.run(`openInfoSheet({ title: 'A question', message: 'x' }); _lockJob('${id}')`); app.kids((c) => /bulk-sheet|modal-backdrop/.test(c.className)).slice().forEach((c) => app.doc.body.removeChild(c)); await tick(4);
    t.eq(app.cards().length, 1, 'locked from a pop-up on its way out: the card still comes'); t.includes(app.cards()[0].innerHTML, '<b>Job locked</b>', '…saying so');
    const s = read('session.js'), r = read('report.js'); t.includes(s, "if (sess.locked && !wasLocked) sayCard('tick', 'Job locked', sess.site || sess.name || '');", 'locked in Job settings too'); t.includes(r, "Promise.resolve(_reportCloudMade(cloudJob, session)).then((ok) => { if (ok) said(); }, () => {}); return;", 'one made in the cloud: only once the cloud has it');
    t.includes(read('assign.js'), "if (gave) sayCard('send', gave, base.s, gave);", 'a job given out'); t.includes(read('business.js'), "title: 'Invite sent', pic: 'send',", 'an invite: on its own pop-up, which has its price on it');
    app = moving(); app.run("openChoiceSheet({ title: 'T', pic: 'send', message: 'm', choices: [] })"); t.ok(app.kids((c) => /bulk-sheet/.test(c.className))[0].innerHTML.includes('data-mo="send"'), 'the arrow on it');
  });

  await t.group('171f — V220: the update card', async () => {
    const app = freshApp(); app.run("render()"); const html = () => app.run('document.getElementById("app").innerHTML'), up = () => app.doc.body.classList.contains('has-update-banner'); let port = null;
    app.sandbox.MessageChannel = function () { port = this.port1 = { onmessage: null }; this.port2 = {}; }; const w = { postMessage() {} };
    app.fn('showUpdateBanner')(w); t.excludes(html(), 'class="update-banner"', 'not before its words are known'); t.notOk(up(), '…and no room made for it'); app.run('render()'); t.excludes(html(), 'class="update-banner"', '…nor by a redraw meanwhile');
    port.onmessage({ data: { version: 'pat-v221' } }); t.includes(html(), 'PATGo V221 is ready', 'there once, with its version'); t.ok(up(), '…and its room');
    const c = freshApp(); c.run('render()'); c.sandbox.MessageChannel = app.sandbox.MessageChannel; c.fn('showUpdateBanner')(w); c.run('state.updateDismissed = true'); port.onmessage({ data: { version: 'pat-v221' } }); t.notOk(c.doc.body.classList.contains('has-update-banner'), 'closed before its name came: no room made for a card that isn’t there');
    const b = freshApp(); b.run('render()'); b.sandbox.MessageChannel = app.sandbox.MessageChannel; b.fn('showUpdateBanner')(w); await new Promise((r) => setTimeout(r, 750)); t.includes(b.run('document.getElementById("app").innerHTML'), 'New version ready', 'no answer: it doesn’t wait for ever');
    const css = read('styles.css'), rule = css.slice(css.indexOf('\n.update-banner {'), css.indexOf('}', css.indexOf('\n.update-banner {'))); t.includes(rule, 'animation: fade-in', 'it fades where it stands'); t.excludes(css, 'slide-down', '…never slides over the strip iOS reads the clock’s colour from'); t.includes(css, 'body.top-solid .update-banner { top: 18px; }', '…and stands clear of it');
    t.includes(css, 'body.top-solid #mo-open { top: 12px; }', 'the opening too');
  });

  await t.group('171g — V220: where they are, and are not', () => {
    const idx = read('index.html'), at = (f) => idx.indexOf(`src="${f}"`); t.ok(at('icons.js') < at('motion.js') && at('motion.js') < at('storage.js'), 'early, so a slow start has its picture'); t.includes(read('sw.js'), "'./motion.js',", 'kept for no signal');
    const core = read('render-core.js'), entry = core.slice(core.indexOf('function renderEntry('), core.indexOf('\nfunction ', core.indexOf('function renderEntry(') + 10)); t.ok(entry.length > 500, 'the testing screen’s own drawing'); t.ok(!/waitHTML|moPic|sayCard|mo-cv/.test(entry), '…has none of it');
    for (const [f, n] of [['assign.js', 1], ['certs.js', 1], ['history.js', 1], ['office.js', 1], ['retests.js', 1], ['render-review.js', 6], ['report.js', 1], ['certlook.js', 1], ['exportall.js', 1]]) t.eq((read(f).match(/waitHTML\(/g) || []).length, n, f);
    const others = fs.readdirSync(APP_DIR).filter((f) => /\.js$/.test(f) && !/umd|min\.js|^motion\.js$/.test(f)).filter((f) => /(?<!typeof )\bmo(Card|Opening|WaitHTML|PicHTML|OpeningOn)\(/.test(read(f)) && !/typeof mo/.test(read(f))); t.eq(J(others), '[]', 'PATGo works without the file');
    const app = moving(); app.run("syncActive = () => true; _cmark = { kind: 'send', n: 1 }"); t.includes(app.fn('cloudMarkHTML')('menu'), 'data-mo="send"', 'the menu’s foot: the arrow while there is something to send'); t.excludes(app.fn('cloudMarkHTML')(''), 'data-mo', '…not on the phone’s small cloud'); app.run("_cmark = { kind: 'ok', n: 0 }"); t.excludes(app.fn('cloudMarkHTML')('menu'), 'data-mo', '…and the cloud again once it’s safe');
    app.run("state.sync.busy = true; cloudMarkState = () => ({ kind: 'send', n: 1 })"); t.includes(app.fn('cloudSheetHTML')(), 'data-mo="send"', 'Send now: the arrow while it goes'); app.run("state.sync.busy = false; cloudMarkState = () => ({ kind: 'ok', n: 0 })"); t.excludes(app.fn('cloudSheetHTML')(), 'data-mo', 'opened with everything safe: just the cloud'); app.run('_cmSentHere = true'); t.includes(app.fn('cloudSheetHTML')(), 'data-mo="tick"', '…after sending from there: the tick');
  });

  await t.group('171h — release V220', () => {
    const app = freshApp(); t.eq(J([app.run('APP_VERSION'), app.run('WELCOME_VERSION')]), J(['V220', 'V220']), 'the version, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v220';", 'cache key pat-v220');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), w = core.slice(i, core.indexOf('</ul>', i));
    t.eq((w.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(w, '<li><strong>PATGo has come to life.</strong>', '…this one'); t.includes(w, 'Theme &amp; Sound.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V220', 'V219', 'V218']), 'About: three versions'); t.includes(help, 'Animations made from the PATGo plug', 'V220’s line'); t.includes(help, 'client list now starts with its first job, whoever does it', 'V219’s'); t.includes(help, 'Every page, help topic and tutorial read through and brought up to date.', 'V218’s');
  });
};
