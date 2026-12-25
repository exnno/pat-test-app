/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   162 — V213: the testing screen holds still on a phone.
     162a  a completed item: its note is one line, its photos and pin beside it.
     162b  Multi Pick beside Copy last, Undo's arrow with it.
     162c  a long note: cut short, whole when tapped, never code; saving is as it was.
     162d  a tablet keeps its own; the rules that hold PASS still.
     162e  release V213.
   ⚠ CANNOT PROVE: that PASS is in the same place. Real Chrome did, on ten phone sizes. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, withSession } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const LONG = 'Loose plug, cable grip missing and the outer sheath is cut about 20 cm from the plug top,\ntaken out of use and handed to the site manager';

function at(o = {}) {
  const app = freshApp(); withSession(app, {});
  app.run(`window.innerWidth = ${o.w || 402}; window.innerHeight = ${o.h || 874}; _entrySeen = { w: 0, h: 0 }; photosSupported = () => true;
    state.undoEnabled = ${!!o.undo}; state.multiPick = { enabled: ${!!o.multi}, slots: [{ name: 'Desk', items: ['PC', 'Monitor'] }] }; state.mapPinEnabled = ${!!o.pin};
    activeSession().items = [{ id: 'aaaaaaaa1', assetNo: '1', location: 'Office', itemType: ${J(o.type || 'Bed')}, result: '${o.res || 'fail'}', notes: ${J(o.note || '')}, ts: '2026-12-25T10:00:00.000Z' }];
    state.view = 'entry'; state.cursor = ${o.fresh ? 1 : 0}; loadFormForCursor(); render()`);
  return app;
}
const html = (app) => app.run("document.getElementById('app').innerHTML");
const count = (s, x) => s.split(x).length - 1;

module.exports = async function run() {
  await t.group('162a — V213: a completed item adds no line of its own', () => {
    const a = html(at({ note: 'Loose plug', pin: true })), line = a.slice(a.indexOf('<div class="note-line">'), a.indexOf('class="pass-fail-row"'));
    t.excludes(a, 'id="f-notes"', 'the note’s box isn’t open'); t.ok(/id="show-notes-btn"[^>]*>.*Loose plug<\/button>/.test(line), 'the note is on the line where Add note is'); t.includes(line, 'aria-label="Note: Loose plug. Tap to change it"', '…and is read out as a note');
    t.includes(line, 'id="entry-photo-btn" data-action="photo-strip-open"', 'Add a photo is on that line'); t.includes(line, 'id="entry-pin-btn" data-action="map-pin-open"', '…and the map pin');
    t.eq(count(a, 'id="entry-photo-btn"'), 1, 'one photo link'); t.excludes(a, 'entry-aux-row', 'no row for them under PASS'); t.excludes(a, 'class="entry-photo-btn"', '…nor a button');
    t.ok(a.indexOf('id="pass-btn"') > a.indexOf('id="entry-photo-btn"') && a.indexOf('id="copy-last-btn"') > a.indexOf('id="pass-btn"'), 'Copy last is straight under PASS');
    const p = html(at({ res: 'pass' })); t.excludes(p, 'entry-photo-btn', 'a pass has no photo link, as before'); t.includes(p, ' Add note</button>', 'no note: Add note'); t.includes(p, 'id="renumber-from-btn"', 'Renumber is still there'); t.includes(p, 'id="del-item-btn"', '…and the bin');
    const n = html(at({ fresh: true })); t.includes(n, ' Add note</button>', 'a new item: Add note'); t.excludes(n, 'note-extras', '…and nothing beside it');
  });

  await t.group('162b — V213: Multi Pick beside Copy last', () => {
    const both = html(at({ undo: true, multi: true })), row = both.slice(both.indexOf('copy-undo-row has-multi'), both.indexOf('class="nav-row"'));
    t.ok(row.indexOf('id="copy-last-btn"') > 0 && row.indexOf('id="undo-btn"') > row.indexOf('id="copy-last-btn"') && row.indexOf('id="multipick-btn"') > row.indexOf('id="undo-btn"'), 'Copy last, Undo, Multi Pick on one row'); t.eq(count(both, 'id="multipick-btn"'), 1, 'once');
    t.includes(row, 'aria-label="Undo the last item logged"', 'Undo still says what it does'); t.includes(row, '<span class="undo-word">Undo</span>', '…its word is there to hide');
    t.includes(row, 'Copy last <span class="cl-in">(<span class="cl-name">Bed</span> · Fail)</span>', 'only the item’s name gives way, never its result');
    const alone = html(at({ multi: true })); t.includes(alone, 'copy-undo-row has-multi', 'without Undo too'); t.excludes(alone, 'id="undo-btn"', '…and no Undo then');
    const none = html(at({})); t.excludes(none, 'copy-undo-row', 'neither: Copy last has the row'); t.includes(none, 'Copy last result', '…with its full words'); t.excludes(html(at({ undo: true })), 'has-multi', 'Undo alone: V94’s row');
    t.includes(html(at({ type: '<b>x</b>', fresh: true })), '<span class="cl-name">&lt;b&gt;x&lt;/b&gt;</span>', 'a name is only ever words');
    const app = at({ multi: true, fresh: true }); app.run("ACTIONS['multipick-open']()"); t.eq(app.run('state.multiPickSheetOpen'), true, 'it opens its sheet from there');
  });

  await t.group('162c — V213: a long note', () => {
    const app = at({ note: LONG }), a = html(app); t.includes(a, 'from the plug top, taken out of use', 'one line, whatever returns are in it'); t.excludes(a, 'id="f-notes"', 'shut');
    app.run("ACTIONS['show-notes']()"); const b = html(app); t.includes(b, 'id="f-notes"', 'a tap opens it'); t.includes(b, 'plug top,\ntaken out of use', '…the whole of it, returns and all'); t.includes(b, 'rows="5"', '…in a box that shows it all'); t.includes(b, 'note-extras', '…its photos still beside it');
    app.run("render()"); t.includes(html(app), 'id="f-notes"', 'it stays open while you’re on the item'); app.run("loadFormForCursor(); render()"); t.excludes(html(app), 'id="f-notes"', 'come back to the item: shut again');
    t.eq(app.run('state.form.notes'), LONG, 'shut or open, what is saved is the note as typed'); t.eq(app.run('activeSession().items[0].notes'), LONG, '…and looking changes nothing');
    const n = at({ fresh: true }); n.run("ACTIONS['show-notes']()"); t.includes(html(n), 'rows="2"', 'Add note on a new item: the box as it was'); n.run("state.form.notes = 'Typing'; render()"); t.includes(html(n), 'id="f-notes"', '…and it doesn’t shut under your typing');
    const bad = html(at({ note: '<img src=x onerror=alert(1)>"' })); t.excludes(bad, '<img src=x', 'a note is only ever words'); t.includes(bad, '&lt;img src=x', '…shown as typed');
    t.includes(html(at({ note: 'x'.repeat(2000) })), 'x'.repeat(2000), 'nothing is cut but on the screen'); const huge = at({ note: 'x'.repeat(2000) }); huge.run("ACTIONS['show-notes']()"); t.includes(html(huge), 'rows="6"', 'a very long one: six lines, then it scrolls inside');
  });

  await t.group('162d — V213: a tablet keeps its own; the rules', () => {
    for (const [name, w, h] of [['upright', 820, 1180], ['on its side', 1180, 820], ['a small one', 744, 1133], ['a computer', 1440, 900]]) {
      const app = at({ w, h, note: 'Loose plug', pin: true, multi: true, undo: true }), a = html(app);
      t.includes(a, 'id="f-notes"', `${name}: the note’s box is open`); t.includes(a, 'entry-aux-row', '…photos and pin have their row'); t.excludes(a, 'note-line', '…no note line'); t.excludes(a, 'has-multi', '…'); t.ok(a.indexOf('id="multipick-btn"') > a.indexOf('class="nav-row"'), '…Multi Pick at the foot'); t.eq(app.run("document.body.classList.contains('en-still')"), false, '…no class');
    }
    const off = at({ w: 820, h: 1180, note: 'Loose plug' }); off.run("state.tablet = { on: false }; render()"); t.includes(html(off), 'id="f-notes"', 'a tablet with Fill the screen off: as it was too'); t.eq(off.run("document.body.classList.contains('en-still')"), false, '…no class');
    const ph = at({}); t.eq(ph.run("document.body.classList.contains('en-still')"), true, 'a phone has it'); ph.run("state.view = 'overview'; render()"); t.eq(ph.run("document.body.classList.contains('en-still')"), false, '…on this screen only');
    const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
    t.includes(css, 'body.en-still .progress-row .del-icon-top { margin-top: -12px; margin-bottom: -12px; }', 'the bin takes no height'); t.includes(css, 'body.en-still .renumber-link { position: absolute; right: 0;', 'Renumber is on the heading’s line'); t.includes(css, 'body.en-still .en-det { position: relative; }', '…of the right box');
    t.includes(css, 'body.en-tight .entry-screen { padding-top: 6px; padding-bottom: 0; }', 'no gap at the foot to scroll by');
    t.ok(!/en-still[^{]*\.(pass-btn|fail-btn|quick-btn|input-big|nav-btn)/.test(css), 'PASS, FAIL, Quick Pick, the boxes and Prev / New / Next aren’t touched');
  });

  await t.group('162e — release V213', () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V213V213', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v213';", 'cache key pat-v213');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>The testing screen holds still.</strong>', '…this one'); t.includes(copy, 'and Multi Pick is beside Copy last.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V213', 'V212', 'V211']), 'About: three versions'); t.includes(help, 'The testing screen holds still on a phone.', 'V213’s line'); t.includes(help, 'The testing screen fits phones where Prev, New and Next were cut off', 'V212’s as it was'); t.includes(help, 'The Jobs screen has a new top.', 'V211’s as it was');
  });
};
