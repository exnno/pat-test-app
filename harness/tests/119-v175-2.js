/* PATGo harness — group 119: V175.2 (hotfix) — what V175.1 missed (Peter, 16 Dec).
   (c) 2026 Peter Birchley. All rights reserved.

   "i dont see the business name just the site" / "and in the on this phone tab" /
   "i want to keep the pass count too so we have some continuity".

     119a  one job, three places (phone card, cloud group, Cloud tab): the same title
           and the same second line — client · items · pass · fail — for a job with a
           client and a site, a client alone, and a site alone.
     119b  the Cloud tab's passes are items less fails; nothing made up when the cloud
           gives no figure.
     119c  the stylesheet: the phone card's title line has the full width, the buttons
           under it; the tick is no taller than the title's line. (The layout itself is
           looked at and measured in headless Chrome — a headless DOM has no widths.)
     119d  release: cache pat-v175-2. */

'use strict';

const fs   = require('fs');
const path = require('path');
const t    = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp } = require('../fixture');

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const metaOf = (html) => (html.match(/<div class="session-meta">([\s\S]*?)<\/div>/) || [])[1];
const titleOf = (html) => (html.match(/<span class="cloud-title-text">([\s\S]*?)<\/span>/) || [])[1];

module.exports = async function () {
  /* ------------------------------------------------------------------ 119a */
  await t.group('119a — the same job reads the same on the phone, in the cloud group and in the Cloud tab', () => {
    const cases = [
      ['Prestige — Market Hall', 'Prestige', 'Market Hall', 'Prestige · '],
      ['Golf Club', 'Golf Club', 'Golf Club', 'Golf Club · '],   // a job for a client alone
      ['Test — Test', 'Test', 'Test', 'Test · '],
      ['Split Site', '', 'Split Site', ''],                      // no client saved: none shown
    ];
    for (const [site, client, title, lead] of cases) {
      const app = freshApp();
      app.run(`state.clients = ${JSON.stringify(client ? [{ id: 'c1', name: client }] : [])};
        state.sessions = [{ id: 'zz119', name: 'Job 1', site: ${JSON.stringify(site)}, clientId: ${JSON.stringify(client ? 'c1' : '')}, date: '2026-11-20',
          items: [{ id: 'a', result: 'pass' }, { id: 'b', result: 'pass' }, { id: 'c', result: 'fail' }] }];`);
      const want = lead + '3 items · <span class="pass-text">2 pass</span> · <span class="fail-text">1 fail</span>';
      const phone = app.fn('renderSessionsListAreaHTML')();
      const group = app.run(`syncActive = () => true; (() => { const s = _driftSummary(state.sessions[0], '2026-12-16'); driftShown = () => [s]; return driftGroupHTML(); })()`);
      const cloud = app.run(`(() => { syncActive = () => true; _cloudReset(); state.cloudJobs.ok = true;
        state.cloudJobs.jobs = [{ id: 'zz119', site: state.sessions[0].site, name: 'Job 1', date: '2026-11-20', clientId: state.sessions[0].clientId, items: 3, fails: 1, photos: 0 }];
        return renderCloudRowHTML(cloudJobsModel().groups[0].rows[0], state.cloudJobs); })()`);
      for (const [where, html] of [['phone', phone], ['cloud group', group], ['Cloud tab', cloud]]) {
        t.eq(titleOf(html), title, `${site} (${where}): the title`);
        t.eq(metaOf(html), want, `${site} (${where}): the second line`);
      }
    }
  });

  /* ------------------------------------------------------------------ 119b */
  await t.group('119b — the Cloud tab’s pass count: items less fails; none when the cloud gives no figure', () => {
    const app = freshApp();
    const row = (o) => metaOf(app.fn('renderCloudRowHTML')(Object.assign({ key: 'k', id: 'k', title: 'S', client: 'C', date: '2026-11-20', photos: 0 }, o), {}));
    t.includes(row({ items: 46, fails: 0 }), '46 pass</span> · <span class="fail-text">0 fail</span>', 'no fails: all pass, and 0 fail as on the phone');
    t.eq(row({ items: null, fails: null }), 'C', 'no figures from the cloud: none shown');
    t.excludes(row({ items: 2, fails: 3 }), 'pass', 'figures that don’t add up: no pass count');
  });

  /* ------------------------------------------------------------------ 119c */
  await t.group('119c — the stylesheet: the title has the card’s width, the buttons sit below it', () => {
    const css = read('styles.css');
    t.ok(/\.phone-card \{ display: grid;/.test(css), 'the phone card is a grid');
    t.ok(/\.phone-card \.session-info \{ grid-area: 1 \/ 1 \/ 2 \/ -1;/.test(css), 'the info block spans the whole card — the title is not squeezed by the buttons');
    t.ok(/\.phone-card \.session-info > :not\(\.session-title\) \{ margin-right: 130px; \}/.test(css), 'the lines under the title stop short of the buttons');
    t.ok(/\.phone-card > \.icon-btn-sm \{[^}]*align-self: end;[^}]*position: relative;/.test(css), 'the buttons: bottom right, above the info block so they take their own taps');
    t.ok(/\.phone-card \.session-title \+ \.session-meta:last-child \{ min-height: 40px; \}/.test(css), 'a card with one line under the title leaves room for a button');
    t.ok(/\.cloud-card \.session-title \.jm-tick \{ width: 20px; height: 20px;/.test(css), 'the tick fits the title’s line');
  });

  /* ------------------------------------------------------------------ 119d */
  await t.group('119d — release: cache pat-v175-2', () => {
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v175-2';", 'cache key pat-v175-2');
  });
};
