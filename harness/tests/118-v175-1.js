/* PATGo harness — group 118: V175.1 (hotfix), after Peter's phone screenshots (16 Dec).
   (c) 2026 Peter Birchley. All rights reserved.

   Peter: the shield sat above the title; "(1 in cloud)" split with "cloud)" alone on a
   line; the cloud group's cards looked like another design (dashed, title cut off);
   a long name in the Cloud tab ran under the date; "keep the pass count too".
   Styling plus the cloud group's card — no storage change beyond one optional number.

     118a  the cloud group's card: the phone card's lines — site as the title with
           the date on the title line; the client first on line 2; items · pass · fail;
           a job moved before the pass count was kept has no pass figure (never "0").
     118b  the moved-job summary keeps the pass count; an old record loads without it.
     118c  the stylesheet: the title/date rules are on every .cloud-card (the Cloud tab
           too); the shield and the cloud icon sit level with the title's first line;
           the photo count stays whole; the cloud group's card is solid.
     118d  release: APP_VERSION stays V175 (a hotfix); the cache key is 119d's. */

'use strict';

const fs   = require('fs');
const path = require('path');
const t    = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp } = require('../fixture');

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');

module.exports = async function () {
  /* ------------------------------------------------------------------ 118a */
  await t.group('118a — the cloud group’s card: client line, items · pass · fail, date beside the title', () => {
    const app = freshApp();
    app.run(`syncActive = () => true; driftShown = () => [
      { id: 'a1', t: 'Mickleover Services — Bunkers Hill Care Home', c: 'Mickleover Services', d: '2026-11-30', n: 683, f: 2, p: 680, cert: '', lk: true },
      { id: 'a2', t: 'Corner Shop', c: '', d: '2026-11-29', n: 5, f: 0, p: null, cert: '0007', lk: true },
      { id: 'a3', t: 'Acme — <b>Depot</b>', c: '', d: '2026-11-28', n: 3, f: 1, p: 2, cert: '', lk: false },
      { id: 'a4', t: 'Hilltop', c: 'Hilltop', d: '2026-11-27', n: 1, f: 0, p: 1, cert: '', lk: false },
    ]`);
    const html = app.fn('driftGroupHTML')();
    const card = (id) => { const i = html.indexOf(`data-arg="${id}"`); return html.slice(i, html.indexOf('</div>\n        </div>', i)); };
    const a1 = card('a1');
    t.includes(a1, '<div class="session-title cloud-title">', 'title line is the Cloud tab’s');
    t.includes(a1, '<span class="cloud-title-text">Bunkers Hill Care Home</span><span class="cloud-date">30/11/2026</span>', 'the site is the title; the date sits on that line');
    t.includes(a1, '<div class="session-meta">Mickleover Services · 683 items · <span class="pass-text">680 pass</span> · <span class="fail-text">2 fail</span></div>', 'client first, then items · pass · fail');
    t.includes(a1, 'Locked', '…the lock tag');
    const a2 = card('a2');
    t.includes(a2, '<div class="session-meta">5 items · <span class="fail-text">0 fail</span></div>', 'moved before the pass count was kept: no pass figure');
    t.excludes(a2, '0 pass', '…and never a made-up 0');
    t.includes(a2, 'Certificate 0007', '…the certificate tag');
    const a3 = card('a3');
    t.includes(a3, '<span class="cloud-title-text">&lt;b&gt;Depot&lt;/b&gt;</span>', 'stored text arrives as text');
    t.includes(a3, 'Acme · 3 items', 'the client from the snapshot when none was stored');
    t.includes(card('a4'), '<div class="session-meta">Hilltop · 1 item · ', 'a client the same as the site is still on line 2, as in the Cloud tab (V175.2)');
    t.excludes(html, 'border-style: dashed', 'no inline style');
  });

  /* ------------------------------------------------------------------ 118b */
  await t.group('118b — the moved-job summary keeps the pass count; an old record still loads', () => {
    const app = freshApp();
    app.run(`state.sessions.push({ id: 'z9', name: 'J', site: 'Acme — Depot', date: '2026-11-01', items: [
      { result: 'pass' }, { result: 'pass' }, { result: 'fail' }, { result: 'pass' } ], locked: true })`);
    const sum = app.run(`_driftSummary(state.sessions.find(x => x.id === 'z9'), '2026-12-16')`);
    t.eq(sum.n, 4, 'four items'); t.eq(sum.f, 1, 'one fail'); t.eq(sum.p, 3, 'three pass');
    app.storage.setItem('pat:driftList', JSON.stringify({ u: 'u1', jobs: [
      { id: 'o1', at: '2026-12-01', t: 'Old', c: '', d: '2026-11-20', n: 4, f: 1, cert: '', lk: false },
      { id: 'o2', at: '2026-12-01', t: 'New', c: '', d: '2026-11-21', n: 4, f: 1, p: 3, cert: '', lk: false }] }));
    const jobs = app.fn('_driftListLoad')().jobs;
    t.eq(jobs[0].p, 3, 'an old record: the pass count is items less fails (V175.2)');
    t.eq(jobs[1].p, 3, 'a new record keeps it');
  });

  /* ------------------------------------------------------------------ 118c */
  await t.group('118c — the stylesheet: wrapping on every cloud card; shield level; photo count whole; solid card', () => {
    const css = read('styles.css');
    t.ok(/\.cloud-card \.cloud-title-text \{[^}]*-webkit-line-clamp: 2;/.test(css), 'the title: two lines then cut — on every cloud card, so the Cloud tab’s long names no longer run under the date');
    t.ok(/\.cloud-card \.cloud-date \{[^}]*white-space: nowrap;/.test(css), 'the date never wraps — on every cloud card');
    t.ok(/\.phone-card \.session-safe, \.cloud-card \.drift-cloud \{[^}]*align-self: flex-start;[^}]*height: 1\.25rem;/.test(css), 'the shield and the cloud icon sit level with the title’s first line');
    t.ok(/\.cloud-card \.photo-text, \.cloud-card \.pass-text, \.cloud-card \.fail-text \{ white-space: nowrap; \}/.test(css), 'the photo count stays whole when the line wraps');
    t.ok(/\.drift-card \{ opacity: 0\.88; \}/.test(css), 'the cloud group’s card is solid, not dashed');
    t.excludes(css, '.drift-card { opacity: 0.88; border-style: dashed; }', '…the dashed border is gone');
  });

  /* ------------------------------------------------------------------ 118d */
  await t.group('118d — release: APP_VERSION stays V175 (a hotfix)', () => {
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION'), 'V175', 'APP_VERSION still V175');
    const idx = read('index.html');
    t.eq((idx.match(/<script src="drift\.js"/g) || []).length, 1, 'no new script');
  });
};
