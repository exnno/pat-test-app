/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   169 — V218: the final tidy (R115 2A 4A 5A).
     169a  "(test)" beside the cloud pages' headings on the test site, never on the product.
     169b  what a backup holds, signed in and signed out.
     169c  the Glossary: offline, clearing, backups, and the words of a business.
     169d  one name for the testing screen, and "device" on the buttons that take things off it.
     169e  every "Settings → …" on a screen names a group and a page that exist.
     169f  no function that nothing uses.
     169g  release V218. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const FILES = fs.readdirSync(APP_DIR).filter((f) => f.endsWith('.js') && !/\.min\.js$|\.umd\.js$/.test(f));
// The code without its comments, near enough: whole-line ones, <!-- --> ones, and one after code when no quote follows it.
const bare = (f) => read(f).replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\*[\s\S]*?\*\//gm, '').split('\n')
  .filter((l) => !/^\s*(\/\/|\*)/.test(l)).map((l) => l.replace(/\s\/\/ (?!.*[`'"]).*$/, '')).join('\n');
const page = (app, view) => { app.state().view = view; app.fn('render')(); return app.run("document.getElementById('app').innerHTML").replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '); };

module.exports = async function run() {
  await t.group('169a — V218: the cloud pages say (test) only on the test site', () => {
    const word = (host) => freshApp({ hostname: host }).fn('cloudTestWord')();
    t.eq(word('exnno.github.io'), ' (test)', 'the test site'); t.eq(word('pat-test-app.peterbirchley.workers.dev'), '', 'the product'); t.eq(word('example.com'), '', 'anywhere else');
    const help = bare('render-help.js');
    t.includes(help, '<h2>Your PATGo account${cloudTestWord()}</h2>', 'the Account page asks'); t.includes(help, '<h2>Sync${cloudTestWord()}</h2>', 'the Sync page asks');
    t.eq((help.match(/\(test\)/g) || []).length, 1, 'and nothing else in there says it'); t.excludes(help, 'cloud test', 'nor "the cloud test"'); t.excludes(help, 'master copy', 'this device isn’t called the master copy');
  });

  await t.group('169b — V218: what a backup holds', () => {
    const app = freshApp(); let h = page(app, 'settingsBackup');
    t.includes(h, 'the only copy if this device is lost', 'signed out: this is the only copy'); t.excludes(h, 'only in the cloud aren’t in it', '…and nothing about a cloud');
    app.run('syncActive = () => true'); h = page(app, 'settingsBackup');
    t.includes(h, 'Jobs kept only in the cloud aren’t in it.', 'signed in: what it leaves out'); t.excludes(h, 'the only copy', '…and it isn’t the only one');
  });

  await t.group('169c — V218: the Glossary', () => {
    const g = page(freshApp(), 'settingsGlossary');
    t.excludes(g, 'not on a server', 'it doesn’t say nothing is on a server'); t.includes(g, 'Signed in, it’s copied to the cloud when there’s a signal. Signed out, this device has the only copy', 'Offline, both ways');
    t.includes(g, 'jobs kept only in the cloud aren’t in it', 'Backup'); t.includes(g, 'Signed out, only jobs you’ve exported can be cleared, and they’re gone for good.', 'Clearing old jobs');
    for (const w of ['Working as a business', 'Owner, Team leader, Engineer, Office', 'Planned job', 'Combined certificate', 'Recently Deleted']) t.includes(g, w, w);
  });

  await t.group('169d — V218: one name for one thing', () => {
    const bad = []; for (const f of FILES) for (const w of [/\b(test|entry) screen\b/i, /Remove from phone/, /Settings › /]) { const m = bare(f).match(w); if (m) bad.push(f + ': ' + m[0]); }
    t.eq(J(bad), '[]', 'no older name left on a screen'); t.includes(bare('render-settings.js'), 'Show on testing screen', 'the testing screen');
    t.eq((bare('render-review.js').match(/>Remove from device</g) || []).length, 5, 'five buttons take things off this device');
    const app = freshApp(); app.run('cloudRunsBusiness = () => true'); t.eq(app.run('jobsTabNames().cloud'), 'Business', 'the tab’s own name');
    t.includes(bare('settings-actions.js'), 'back from ${jobsTabNames().cloud} on the Jobs screen.', '…is what a job comes back from');
  });

  await t.group('169e — V218: every path to a Settings page is a real one', () => {
    const app = freshApp(), groups = app.run('JSON.stringify(SETTINGS_CATEGORIES.map((c) => c.title))'), pages = app.run('JSON.stringify(Object.values(SETTINGS_PAGE_META).map((p) => p.title))');
    const G = JSON.parse(groups), P = JSON.parse(pages), bad = []; let n = 0;
    for (const f of FILES) {
      const s = bare(f).replace(/&rarr;|\\u2192/g, '→').replace(/&amp;/g, '&').replace(/<\/?strong>/g, '');
      for (const m of s.matchAll(/Settings → ([A-Z][^→\n]{0,60})(?:→ ([A-Z][^→\n]{0,60}))?/g)) {
        n++; const g = G.find((x) => m[1].startsWith(x));
        if (!g || (m[2] && !m[2].startsWith('See its testers') && !P.some((x) => m[2].startsWith(x)))) bad.push(f + ': ' + m[0].slice(0, 60));
      }
    }
    t.ok(n > 25, 'there are plenty to check (' + n + ')'); t.eq(J(bad), '[]', 'each one leads somewhere');
  });

  await t.group('169f — V218: nothing left over', () => {
    const all = FILES.map(bare).join('\n') + read('index.html'), count = {}; for (const m of all.matchAll(/[A-Za-z_$][\w$]*/g)) count[m[0]] = (count[m[0]] || 0) + 1;
    const kept = ['parseStoredSessions', 'retestsForget'];   // only the tests use these two: they stand in for a start
    const lone = []; for (const f of FILES) for (const m of bare(f).matchAll(/^(?:async )?function\*? ([\w$]+)/gm)) if (count[m[1]] === 1 && !kept.includes(m[1])) lone.push(f + ' ' + m[1]);
    t.eq(J(lone), '[]', 'every function is used by something');
    const css = read('styles.css'); for (const c of ['.cloud-pages-menu', '.jm-back-btn', '.op-role', '.op-seat', '.op-used', '.op-act', '.op-cards']) t.excludes(css, c, c + ' is gone');
    t.eq(J(['dim-test.html', 'supabase/v190-retests-plain.sql'].filter((f) => read('sw.js').includes(f))), '[]', 'nor kept offline');
  });

  await t.group('169g — release V218', () => {
    t.eq(freshApp().run('APP_VERSION'), 'V218', 'APP_VERSION'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v218';", 'cache key pat-v218');
    const help = read('render-help.js');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V218', 'V217', 'V216']), 'About: three versions'); t.includes(help, 'Every page, help topic and tutorial read through and brought up to date.', 'V218’s line');
  });
};
