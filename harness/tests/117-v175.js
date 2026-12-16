/* PATGo harness — group 117: V175, the phone's Jobs list takes the Cloud tab's design.
   (c) 2026 Peter Birchley. All rights reserved.

   Round R86 (13 Dec, Peter — "1 B 2 C 3 A 4 A 5 A 6 A"): the card in the Cloud
   tab's row shape with the pass count kept (1B); Copy CSV / Share / Delete stay
   on every card (2C); months with counts when sorted by date (3A); the drift
   group stays its own section (4A — 116f); search stays this phone's, with a
   "Search the cloud for …" link under it (5A); the three dropdowns stay (6A).
   Layout only: no new storage, no SQL, no new file.

     117a  the card: site as the title with the date on the same line, the client
           first on the line below, then items · pass · fail; the three buttons.
     117b  the tag line: Locked / Certificate X, the export badge, the retest chip
           (below the tags); nothing for an unlocked, unexported job.
     117c  months with counts: newest first, oldest first, singular, "No date";
           a name sort and a search stay flat; the locked run says so when both
           kinds are on the list (v13's unlocked-first order is kept).
     117d  the link: signed in + a search → "Search the cloud for “…”", escaped,
           even with no phone match; not signed out, not with nothing typed;
           the tap puts the words in the Cloud tab and opens it.
     117e  stored text reaches the card only as text (title, client, certificate).
     117f  the narrow card: the title takes two lines then is cut, the date never
           wraps (the three buttons make the title line short — 2C).
     117j  release: V175; cache pat-v175; What's new one line; About V175 / V174 /
           V173 (V172 rolled off); no new script. */

'use strict';

const fs   = require('fs');
const path = require('path');
const t    = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, withSession, withItem } = require('../fixture');
const K = require('./28-safe-in-cloud.js').kit;
const { signedIn, tap, until, J } = K;

const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');

// The Jobs list as the app paints it, phone tab.
function page(app) {
  app.run('state.view = "sessions"; state.jobsTab = "phone"; state.activeId = null; render();');
  return app.doc.getElementById('app').innerHTML;
}
// One job through the real createSession / saveItem path, then its date and lock set.
function mk(app, o) {
  withSession(app, { site: o.site, client: o.client === undefined ? '' : o.client });
  const id = String(app.fn('activeSession')().id);
  for (let i = 0; i < (o.pass === undefined ? 1 : o.pass); i++) withItem(app, { assetNo: 'ZZ117P' + id.slice(-4) + i, result: 'pass' });
  for (let i = 0; i < (o.fail || 0); i++) withItem(app, { assetNo: 'ZZ117F' + id.slice(-4) + i, result: 'fail' });
  app.run(`(() => { const s = state.sessions.find(x => x.id === ${J(id)});
    ${o.date !== undefined ? `s.date = ${J(o.date)};` : ''}
    ${o.locked ? 's.locked = true;' : ''}
    ${o.certNo ? `s.certNo = ${J(o.certNo)};` : ''} })()`);
  app.run('state.activeId = null; state.view = "sessions";');
  return id;
}
// The card for one job, from its title up to the next card.
function cardOf(markup, needle) {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  const start = markup.lastIndexOf('<div class="session-card', at);
  const next = markup.indexOf('<div class="session-card', at);
  return markup.slice(start, next < 0 ? markup.length : next);
}
const headings = (markup) => (markup.match(/<h3 class="cloud-month phone-month">[\s\S]*?<\/h3>/g) || [])
  .map(h => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').replace(/&middot;/g, '·').trim());

module.exports = async function () {
  /* ------------------------------------------------------------------ 117a */
  await t.group('117a — the card: the site and its date on one line, the client below, the counts, the three buttons (1B 2C)', () => {
    const app = freshApp();
    mk(app, { site: 'Branch Surgery', client: 'Riverside Dental', date: '2026-11-15', pass: 2, fail: 1 });
    mk(app, { site: 'Hilltop Cafe', date: '2026-11-10', pass: 1 });
    const shown = page(app);
    const a = cardOf(shown, 'Branch Surgery');
    t.includes(a, '<div class="session-title cloud-title"><span class="cloud-title-text">Branch Surgery</span><span class="cloud-date">', 'the title line: the site, then the date');
    t.excludes(a, 'Riverside Dental — Branch', '…the client is not in the title (it moved down a line)');
    t.includes(a, '<div class="session-meta">Riverside Dental · 3 items · <span class="pass-text">2 pass</span> · <span class="fail-text">1 fail</span></div>', 'the second line: client · items · pass · fail (the pass count kept, 1B)');
    t.ok(a.indexOf('cloud-date') < a.indexOf('session-meta'), '…the date is on the title line, above the counts');
    t.includes(a, 'session-card cloud-card phone-card', 'it is the Cloud tab’s card class, plus the phone’s own');
    const b = cardOf(shown, 'Hilltop Cafe');
    t.includes(b, '<div class="session-meta">1 item · <span class="pass-text">1 pass</span>', 'no client: the line starts with the count, singular');
    // The three buttons stay on every card (2C), each with its own action.
    for (const act of ['copy-session', 'export-session', 'delete-session']) {
      t.eq((shown.match(new RegExp('data-action="' + act + '"', 'g')) || []).length, 2, `${act}: on both cards`);
    }
    t.includes(a, 'aria-label="Copy CSV"', '…Copy CSV');
    t.includes(a, 'aria-label="Share CSV"', '…Share');
    t.includes(a, 'aria-label="Delete"', '…Delete');
    t.includes(a, 'data-action="open-session"', 'the info block still opens the job');
    // A job with no site falls back to its name, then a plain word.
    const app2 = freshApp();
    const nid = mk(app2, { site: 'ZZ117NOSITE', date: '2026-11-01' });
    app2.run(`(() => { const s = state.sessions.find(x => x.id === ${J(nid)}); s.site = ''; s.name = 'Evening round'; })()`);
    t.includes(page(app2), '<span class="cloud-title-text">Evening round</span>', 'no site: the job’s name is the title');
    app2.run(`(() => { const s = state.sessions.find(x => x.id === ${J(nid)}); s.name = ''; })()`);
    t.includes(page(app2), '<span class="cloud-title-text">Untitled job</span>', '…and with no name either, a plain word');
    // A job for a client alone: its site IS the client's name — shown once.
    const app3 = freshApp();
    mk(app3, { site: '', client: 'Solo Client', date: '2026-11-01', pass: 2 });
    const solo = cardOf(page(app3), 'Solo Client');
    t.includes(solo, '<span class="cloud-title-text">Solo Client</span>', 'a client-only job: the client is the title');
    t.includes(solo, '<div class="session-meta">Solo Client · 2 items · ', '…and on the line below too, as in the Cloud tab (V175.2)');
  });

  /* ------------------------------------------------------------------ 117b */
  await t.group('117b — the tag line: Locked / Certificate, the export badge, the retest chip (1B)', () => {
    const app = freshApp();
    mk(app, { site: 'ZZOPEN117', date: '2026-11-01' });
    mk(app, { site: 'ZZLOCK117', date: '2026-11-02', locked: true });
    mk(app, { site: 'ZZCERT117', date: '2026-11-03', locked: true, certNo: 'PAT-2026-0099' });
    let shown = page(app);
    const open = cardOf(shown, 'ZZOPEN117'), lock = cardOf(shown, 'ZZLOCK117'), cert = cardOf(shown, 'ZZCERT117');
    t.excludes(open, 'cloud-tags', 'an open job with nothing exported has no tag line');
    t.excludes(open, 'session-lock-tag', '…and no lock tag');
    t.includes(lock, '<div class="session-meta cloud-tags"><span class="cloud-cert session-lock-tag" title="Locked">', 'a locked job: the tag line starts with its lock');
    t.ok(/session-lock-tag[^>]*>[\s\S]*?<\/svg>\s*Locked<\/span>/.test(lock), '…and says Locked');
    t.ok(/session-lock-tag[^>]*>[\s\S]*?<\/svg>\s*Certificate PAT-2026-0099<\/span>/.test(cert), 'a certificate: its number');
    t.excludes(cert, '>Locked</span>', '…instead of plain Locked');
    t.excludes(lock, '<span class="session-lock"', 'the old lock prefix on the title is gone');
    // The export badge sits in the tag line (not on a row of its own). The status
    // function is the app's own; here it is told what to say, so only WHERE it
    // shows is under test.
    app.run("jobDoneStatus = () => 'exported'");
    shown = page(app);
    const x = cardOf(shown, 'ZZLOCK117');
    const tags = x.slice(x.indexOf('cloud-tags'));
    t.ok(tags.indexOf('session-lock-tag') > -1 && tags.indexOf('export-badge exported') > tags.indexOf('session-lock-tag'), 'Exported: in the tag line, after the lock');
    t.excludes(x, 'session-export-row"><span class="export-badge', '…not on a row of its own');
    app.run("jobDoneStatus = () => 'modified'");
    t.includes(cardOf(page(app), 'ZZOPEN117'), '<div class="session-meta cloud-tags"><span class="export-badge modified"', 'Modified since export: the first tag when nothing is locked');
    // The retest chip stays on its own row, below the tags.
    app.run("jobDoneStatus = () => 'exported'; state.retestRemindersEnabled = true; retestStatus = () => 'overdue'");
    const r = cardOf(page(app), 'ZZLOCK117');
    t.includes(r, 'retest-chip retest-chip-overdue', 'the retest chip is there');
    t.ok(r.indexOf('retest-chip') > r.indexOf('export-badge'), '…below the tag line');
    t.includes(r, '<div class="session-export-row"><span class="retest-chip', '…on its own row');
  });

  /* ------------------------------------------------------------------ 117c */
  await t.group('117c — months with counts when sorted by date; flat otherwise; the locked run says so (3A)', () => {
    const app = freshApp();
    mk(app, { site: 'ZZM-A', date: '2026-12-20' });
    mk(app, { site: 'ZZM-B', date: '2026-12-03' });
    mk(app, { site: 'ZZM-C', date: '2026-11-15' });
    mk(app, { site: 'ZZM-D', date: '2026-09-01' });
    app.run('state.sort = "date_desc"');
    let shown = page(app);
    t.deepEq(headings(shown), ['December 2026 · 2 jobs', 'November 2026 · 1 job', 'September 2026 · 1 job'], 'newest first: each month with its count, one job singular');
    t.ok(shown.indexOf('ZZM-A') > shown.indexOf('December 2026') && shown.indexOf('ZZM-C') > shown.indexOf('November 2026') && shown.indexOf('ZZM-D') > shown.indexOf('September 2026'), '…each job under its own month');
    t.ok(shown.indexOf('ZZM-B') < shown.indexOf('November 2026'), '…December’s second job is still December’s');
    app.run('state.sort = "date_asc"');
    shown = page(app);
    t.deepEq(headings(shown), ['September 2026 · 1 job', 'November 2026 · 1 job', 'December 2026 · 2 jobs'], 'oldest first: the months run the other way');
    app.run('state.sort = "name_asc"');
    shown = page(app);
    t.deepEq(headings(shown), [], 'sorted by name: a flat list, no months');
    t.ok(shown.indexOf('ZZM-A') > -1 && shown.indexOf('ZZM-D') > shown.indexOf('ZZM-A'), '…the jobs are there, by name');
    app.run('state.sort = "name_desc"');
    t.deepEq(headings(page(app)), [], 'name, Z–A: flat too');
    app.run('state.sort = "date_desc"; state.sessionsSearchQuery = "ZZM-"');
    shown = page(app);
    t.deepEq(headings(shown), [], 'a search: flat, as before');
    t.eq((shown.match(/class="session-card/g) || []).length, 4, '…every match listed');
    app.run('state.sessionsSearchQuery = ""');
    // A job with no date.
    mk(app, { site: 'ZZM-NODATE', date: '' });
    t.ok(headings(page(app)).indexOf('No date · 1 job') > -1, 'a job with no date has its own heading');

    // Unlocked jobs stay above locked ones (v13). A month can then come twice —
    // the locked run says so.
    const two = freshApp();
    mk(two, { site: 'ZZL-OPEN1', date: '2026-12-10' });
    mk(two, { site: 'ZZL-OPEN2', date: '2026-12-05' });
    mk(two, { site: 'ZZL-LOCK1', date: '2026-12-12', locked: true });
    mk(two, { site: 'ZZL-LOCK2', date: '2026-10-01', locked: true });
    two.run('state.sort = "date_desc"');
    shown = page(two);
    t.deepEq(headings(shown), ['December 2026 · 2 jobs', 'December 2026 · locked · 1 job', 'October 2026 · locked · 1 job'],
      'unlocked first, then the locked ones: December twice, the second marked locked');
    t.ok(shown.indexOf('ZZL-OPEN2') < shown.indexOf('ZZL-LOCK1'), '…an open job is never listed below a locked one (v13)');
    // All locked: nothing to tell apart, nothing said.
    const lockedOnly = freshApp();
    mk(lockedOnly, { site: 'ZZL-ONLY1', date: '2026-12-10', locked: true });
    mk(lockedOnly, { site: 'ZZL-ONLY2', date: '2026-12-02', locked: true });
    t.deepEq(headings(page(lockedOnly)), ['December 2026 · 2 jobs'], 'only locked jobs: a plain month, no "locked"');
    // Filters apply first; the months group what is left.
    two.run('state.lockFilter = "locked"');
    t.deepEq(headings(page(two)), ['December 2026 · 1 job', 'October 2026 · 1 job'], 'a filter narrows the list, then the months count what shows');
    two.run('state.lockFilter = "all"');
    // The three dropdowns are unchanged (6A).
    const ctl = page(two);
    for (const id of ['sort-select', 'status-filter', 'lock-filter']) t.includes(ctl, `id="${id}"`, `the ${id} dropdown is still there (6A)`);
    t.excludes(ctl, 'class="cloud-chip', 'no chips on the phone list (6A)');
  });

  /* ------------------------------------------------------------------ 117d */
  await t.group('117d — "Search the cloud for …": signed in only, with words typed; the tap carries them to the Cloud tab (5A)', async () => {
    const out = freshApp();
    mk(out, { site: 'ZZFIND117', date: '2026-11-01' });
    out.run('state.sessionsSearchQuery = "ZZFIND117"');
    t.excludes(page(out), 'search-cloud', 'signed out: no link (there is no cloud tab)');
    out.fn('searchCloudFromPhone')();
    t.eq(out.run('state.jobsTab'), 'phone', '…and the action does nothing signed out');

    const app = await signedIn();
    mk(app, { site: 'ZZFIND117', date: '2026-11-01' });
    app.run('state.sessionsSearchQuery = ""');
    t.excludes(page(app), 'search-cloud', 'signed in, nothing typed: no link');
    app.run('state.sessionsSearchQuery = "ZZFIND117"');
    let shown = page(app);
    t.includes(shown, '<button type="button" class="cloud-search-link" id="search-cloud-btn" data-action="search-cloud">', 'a search: the link is under the results');
    t.ok(/Search the cloud for &ldquo;ZZFIND117&rdquo;/.test(shown), '…naming the words typed');
    t.ok(shown.indexOf('ZZFIND117</span>') < shown.indexOf('search-cloud-btn'), '…after the matching job');
    // No phone match: the link is the way on.
    app.run('state.sessionsSearchQuery = "nothing-on-this-phone"');
    shown = page(app);
    t.includes(shown, 'No jobs or items match', 'no match on the phone…');
    t.includes(shown, 'Search the cloud for &ldquo;nothing-on-this-phone&rdquo;', '…the link still offers the cloud');
    // Typed words are text, not markup.
    app.run('state.sessionsSearchQuery = "<b>x</b>"');
    shown = page(app);
    t.includes(shown, 'Search the cloud for &ldquo;&lt;b&gt;x&lt;/b&gt;&rdquo;', 'a typed "<b>" is shown as text');
    t.excludes(shown, 'for &ldquo;<b>x', '…never as markup');
    // The tap.
    app.run('state.sessionsSearchQuery = "  ZZFIND117  "');
    page(app);
    tap(app, 'search-cloud');
    t.eq(app.run('state.jobsTab'), 'cloud', 'the tap opens the Cloud tab');
    t.eq(app.run('state.cloudJobs.q'), 'ZZFIND117', '…with the words in its search (trimmed)');
    await until(() => app.run('!!(state.cloudJobs && state.cloudJobs.ok)'));
    t.eq(app.run('state.cloudJobs.q'), 'ZZFIND117', '…and the read of the cloud keeps them');
    t.eq(app.run('state.sessionsSearchQuery'), '  ZZFIND117  ', 'the phone’s own search is left as it was');
    // Already on the Cloud tab (not reachable from the link): the action only repaints.
    app.fn('searchCloudFromPhone')();
    t.eq(app.run('state.jobsTab'), 'cloud', 'again: still the Cloud tab');
    // Nothing typed: the action does nothing.
    app.run('state.jobsTab = "phone"; state.sessionsSearchQuery = "   "; state.cloudJobs.q = "keep"');
    app.fn('searchCloudFromPhone')();
    t.eq(app.run('state.jobsTab'), 'phone', 'only spaces typed: nothing happens');
    t.eq(app.run('state.cloudJobs.q'), 'keep', '…and the Cloud tab’s own search is left alone');
  });

  /* ------------------------------------------------------------------ 117e */
  await t.group('117e — stored text reaches the card as text (title, client, certificate, month)', () => {
    const app = freshApp();
    mk(app, { site: '<img src=x onerror=1>', client: '<b>Co</b>', date: '2026-11-01', locked: true, certNo: '<i>9</i>' });
    const shown = page(app);
    t.excludes(shown, '<img src=x', 'a hostile site is not markup');
    t.excludes(shown, '<b>Co</b>', '…nor a hostile client');
    t.excludes(shown, '<i>9</i>', '…nor a certificate number');
    t.includes(shown, '&lt;img src=x onerror=1&gt;', '…the site is shown as text');
    t.includes(shown, 'Certificate &lt;i&gt;9&lt;/i&gt;', '…and so is the certificate number');
    const bad = freshApp();
    mk(bad, { site: 'ZZE-BAD', date: '<u>2026</u>' });
    const sh = page(bad);
    t.excludes(sh, '<u>2026</u>', 'a hostile date is not markup');
  });

  /* ------------------------------------------------------------------ 117f */
  await t.group('117f — the narrow card: the title takes two lines then is cut, the date never wraps (2C)', () => {
    const css = read('styles.css');
    t.ok(/\.cloud-card \.cloud-title-text \{[^}]*-webkit-line-clamp: 2;[^}]*overflow: hidden;/.test(css), 'the title: at most two lines, then cut (a long site is still readable on a narrow phone)');
    t.ok(/\.cloud-card \.session-title \{[^}]*white-space: normal;/.test(css), '…the title line may wrap (the base rule keeps one line)');
    t.ok(/\.cloud-card \.cloud-date \{[^}]*white-space: nowrap;/.test(css), 'the date: one line, never wrapped');
    t.ok(/@media \(max-width: 359px\) \{\s*\.cloud-card \.cloud-title-text \{ -webkit-line-clamp: 3; line-clamp: 3; \}/.test(css), 'on the narrowest phones (under 360 px) the title may take three lines');
    t.ok(!/\.cloud-card \.session-title \{[^}]*flex-wrap: wrap/.test(css), '…and the title line never wraps its parts — the shield stays beside the name (V175.2)');
    t.ok(/\.cloud-card \.session-title \{ display: flex;/.test(css), 'the title line is a row (title left, date right)');
    t.ok(/\.cloud-title-text \{[^}]*flex: 1 1 auto;[^}]*min-width: 0;/.test(css), '…the title may shrink (min-width 0) so the date keeps its place');
    t.includes(css, '.cloud-search-link {', 'the cloud-search link has its own style');
    // Every class the new markup uses is styled.
    for (const c of ['phone-card', 'phone-month', 'cloud-search-link']) t.includes(css, '.' + c, `.${c} is in the stylesheet`);
  });

  /* ------------------------------------------------------------------ 117j */
  await t.group('117j — release: V175, cache pat-v175, What’s new one line, About V175 / V174 / V173, no new script', () => {
    const rel = freshApp();
    t.eq(rel.run('APP_VERSION'), 'V175', 'APP_VERSION V175');
    t.eq(rel.run('WELCOME_VERSION'), 'V175', 'What’s new rolled (a feature release)');
    t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v175-2';", 'cache key pat-v175-2 (V175.2, a hotfix on V175 — 119d)');
    const core = read('render-core.js');
    const at = core.indexOf('<ul class="welcome-list sheet-scroll">');
    const sheetCopy = core.slice(at, core.indexOf('</ul>', at));
    t.eq((sheetCopy.match(/<li>/g) || []).length, 1, 'What’s new: one line');
    t.includes(sheetCopy, '<li><strong>The Jobs list now looks like the Cloud tab.</strong>', '…the Jobs list looks like the Cloud tab');
    t.includes(sheetCopy, 'carry the same words to the cloud with one tap.</li>', '…and the cloud search');
    const help = read('render-help.js');
    const x = help.indexOf('<p><strong>V175</strong>'), y = help.indexOf('<p><strong>V174</strong>'), z = help.indexOf('<p><strong>V173</strong>');
    t.ok(x > -1 && y > x && z > y, 'About: V175, V174, V173');
    t.eq((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).length, 3, 'About: three versions');
    t.excludes(help, '<p><strong>V172</strong>', 'V172 rolled off');
    t.excludes(help, 'Recently deleted: a job deleted from the cloud waits there for 30 days', '…its line too');
    t.includes(help, 'The Jobs list on this phone now looks like the Cloud tab', 'About: V175’s line');
    t.includes(help, 'Delete requests: a Team leader or the Office can ask the business owner to delete someone&rsquo;s job', 'About: V173’s line, the oldest');
    t.includes(read('dispatch.js'), "'search-cloud':", 'the new action is wired in dispatch');
    const idx = read('index.html');
    t.eq((idx.match(/<script src="drift\.js"/g) || []).length, 1, 'no new script: drift.js is still the newest');
  });
};
