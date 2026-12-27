/* 174-v223.js — V223 (R125): one top for every page, empty pages, cards on Planned Jobs, Retests
   and Jobs on This Device, one Filter sheet.
     174a  the top of a page: Back, the title, the ?, the arrow; the arrow turns and says when.
     174b  an empty page says what comes next; a search that finds nothing doesn't pretend it's empty.
     174c  Planned Jobs: the note itself; one card for a site with several engineers.
     174d  Retests: cards on a phone, the table on a computer; colour only for what's due; Filter.
     174e  Certificates: Filter, on a phone alone; the way to make one.
     174f  Jobs on This Device: the Jobs screen's cards; how things stand; nothing to choose between.
     174g  release V223.
   ⚠ CANNOT PROVE: how it looks (Chrome did, at 320, 390, 820 and 1200, light and dark).
   (c) 2026 Peter Birchley. All rights reserved. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, withSession, withItem, tick } = require('../fixture');
const V = require('./130-v185.js').kit, R = require('./135-v190.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const html = (app) => app.doc.getElementById('app').innerHTML;

module.exports = async function run() {
  await t.group('174a — V223: the top of a page', () => {
    const app = freshApp(), top = (o) => app.run(`state.view = 'settingsFails'; pageTopHTML(${J(o)})`);
    let h = top({ title: 'A <b>', back: 'go-sessions', backArg: 'x', backId: 'bk', right: '<i id="r"></i>' });
    t.ok(/^<header class="header-row page-top">\s*<button class="icon-btn" id="bk" data-action="go-sessions" data-arg="x" aria-label="Back">/.test(h), 'Back first'); t.includes(h, 'role="heading" aria-level="1" tabindex="-1">A &lt;b&gt;</div>', 'the title, as text, the page’s heading'); t.ok(h.indexOf('id="r"') > h.indexOf('screen-title'), 'its own buttons after it');
    t.excludes(h, 'tut-howto', 'no tutorial teaches this page: no ?'); h = app.run("state.view = 'settingsItems'; pageTopHTML({ title: 'T' })"); t.includes(h, 'data-arg="items"', 'one that is taught has it'); t.excludes(h, 'aria-label="Back"', 'nowhere to go back to: no Back');
    t.excludes(app.run("pageTopHTML({ title: 'T', how: false })"), 'tut-howto', '…not when the page stands in for another');
    for (const f of fs.readdirSync(APP_DIR).filter((x) => /^[a-z-]+\.js$/.test(x))) { const n = (read(f).match(/<header class="header-row">/g) || []).length; t.eq(n, f === 'render-core.js' ? 1 : 0, `${f}: only the testing screen draws a top of its own`); }
    app.run("document.getElementById('app').innerHTML = pageAgainHTML('bin-refresh', false, 0)"); const el = app.doc.getElementById('page-again');
    t.includes(html(app), 'aria-label="Read again"', 'never read: no time'); app.fn('pageAgainPaint')(true, 0); t.ok(el.classList.contains('is-busy'), 'being read: it turns'); app.fn('pageAgainPaint')(false, new Date(2026, 11, 27, 9, 5).getTime()); t.notOk(el.classList.contains('is-busy'), '…and stops'); t.eq(el.getAttribute('aria-label'), 'Read again (last read 09:05)', '…and says when');
    t.eq(app.run('_pageAgainWords("nonsense")'), 'Read again', 'a time that can’t be read is left out');
    const css = read('styles.css'); t.includes(css, '@media (prefers-reduced-motion: reduce) { .page-again.is-busy .ic { animation: none;', 'Reduce Motion: it doesn’t turn'); t.excludes(css.slice(css.indexOf('@@ V223')), '.entry-screen', 'nothing for the testing screen');
  });

  await t.group('174b — V223: an empty page', () => {
    const app = freshApp(); let h = app.run("emptyStateHTML('bell', 'None <i>', 'Body', 'Go', 'go-sessions', 'x-empty')");
    t.includes(h, 'id="x-empty"', 'can be found'); t.includes(h, 'None &lt;i&gt;', 'text'); t.includes(h, 'data-action="go-sessions">Go</button>', 'a button, without a plus'); t.excludes(app.run("emptyStateHTML('bell', 'A', 'B')"), '<button', 'none when there’s nothing to do');
    h = app.run("businessList = () => []; binEmptyHTML()"); t.includes(h, 'Nothing deleted', 'Recently Deleted'); t.includes(h, '30 days', '…says what happens there');
    app.run("syncActive = () => true; _syncCurrentUserId = () => 'u'; cloudScopeStatus = () => ({ ok: true, loading: false, error: '', at: 1 }); cloudScope = () => 'mine'; state.cloudJobs = { uid: 'u', ok: true, jobs: [] }; state.sessions = []; state.reportSettings.enabled = true; state.view = 'certificates'");
    h = app.fn('_certsAreaHTML')(); t.includes(h, 'No certificates yet', 'Certificates'); t.includes(h, 'data-action="certs-make">Make one from a job</button>', '…and the way to the first'); t.includes(h, 'Finish a job', '…in the words the app uses');
    app.run("jobsReportsMay = () => false"); t.excludes(app.fn('_certsAreaHTML')(), 'certs-make', 'not for somebody who makes none');
    app.run("cloudScopeStatus = () => ({ ok: true, loading: true, error: '', at: 0 })"); h = app.fn('_certsAreaHTML')(); t.excludes(h, 'No certificates yet', 'still reading: not called empty'); t.includes(h, 'Reading the cloud…', '…it says so');
  });

  await t.group('174c — V223: Planned Jobs', async () => {
    const D = V.day(3), N = 'Ring <Dave> first';
    const srv = V.cloud([V.row(1, { s: 'Mill', d: D, n: N }), V.row(2, { s: 'Mill', d: D, u: undefined, n: N }), V.row(3, { s: 'Dock', d: D, n: 'One' }), V.row(4, { s: 'Dock', d: D, n: 'Two', u: undefined }), V.row(5, { s: 'Lone', n: 'Gate' })]);
    const app = await V.planned(srv), a = V.part(app, 'assign-area'), site = (s) => a.split('assign-site"').find((x) => x.includes(`>${s}<`)).split('<h3')[0];
    t.eq((site('Mill').match(/plan-note/g) || []).length, 1, 'the same note for everyone: said once'); t.includes(site('Mill'), 'Ring &lt;Dave&gt; first', '…as text'); t.eq((site('Dock').match(/plan-note/g) || []).length, 2, 'different ones: each beside its own');
    t.ok(/<button class="session-card[^"]*plan-card[^"]*" data-action="assign-edit"[^]*?>Lone<[^]*?Gate/.test(a), 'one alone: the whole card is the button, its note in it'); t.excludes(a, 'Has a note', 'never only that there is one');
    t.eq((a.match(/There’s no alert yet/g) || []).length, 1, 'how an engineer hears of it: once, at the end'); t.includes(html(app), 'data-action="assign-edit" data-arg="">Plan a job<', 'Plan a job'); t.includes(html(app), 'id="page-again"', 'the arrow');
    const eng = freshApp(); eng.run(`assignMine = () => [{ id: 'g1', o: 'x', v: 1, c: 'Acme', s: 'Mill', b: 'Olive', d: '2020-01-01', n: 'Ring <Dave>' }]; assignLoad = () => ({ seen: {} })`); const g = eng.fn('assignGroupHTML')(); t.ok(/>Mill<[^]*?Acme · from Olive[^]*?>New<[^]*?Planned date has passed[^]*?plan-note[^]*?Ring &lt;Dave&gt;/.test(g), 'the engineer’s own card: from whom, and the note itself');
  });

  await t.group('174d — V223: Retests', async () => {
    const srv = R.cloud('owner'), app = await R.opened(srv), area = () => R.area(app), card = (n) => area().split('ret-card').find((x) => x.includes(`>${n}<`)) || '';
    t.excludes(area(), '<table', 'a phone: cards'); t.ok(/>Unit 1<[^]*?Due Nov 2026[^]*?Last tested 12\/11\/2025[^]*?142 items[^]*?139 pass[^]*?3 fail/.test(card('Unit 1')), 'site, when it’s due, last tested, what was found'); t.excludes(card('Unit 2'), 'fail<', 'no fails: not said');
    t.includes(card('Unit 1'), 'Not planned yet', 'nobody has it'); t.includes(card('Unit 1'), 'data-action="retests-plan"', '…one button'); t.ok(/jc-face[^>]*>S<[^]*?Sam, <span class="ret-day">05\/01\/2027/.test(card('High Street')), 'planned: who, and the day');
    app.run("_retRow(retestsOrg(), 's3').next.who = '<b>x'; _retPaint()"); t.includes(card('High Street'), '&lt;b&gt;x', 'a name is text');
    t.ok(/ret-count-overdue has-n/.test(area()) && /ret-count-booked"/.test(area()), 'colour only where there is something');
    t.includes(html(app), 'data-action="retests-filter-open"', 'Filter'); app.fn('retestsFilterOpen')(); t.ok(app.run('!!_cloudFilter'), 'opens the one sheet'); app.fn('_retFilterTap')('eng', 'Tom'); t.excludes(area(), '>Unit 1<', 'Tom’s alone'); t.includes(area(), 'aria-label="Take off: Tom"', '…and it says so'); t.includes(app.run('_cloudFilter.html()'), 'data-cf="eng" data-arg="Tom" aria-pressed="true"', '…lit in the sheet');
    app.run("ACTIONS['retests-eng-off']()"); t.includes(area(), '>Unit 1<', 'its tag takes it off'); app.fn('_retFilterTap')('reg'); app.fn('_retFilterTap')('all'); t.eq((area().match(/Take off: /g) || []).length, 2, 'two on: two tags'); app.fn('_retFilterTap')('eng', 'Tom'); app.fn('_retFilterTap')('clear'); t.excludes(area(), 'Take off: ', 'Clear: all of it'); app.run('_cloudFilter.close()');
    app.run('officeWide = () => true; _retPaint()'); t.includes(area(), '<table class="ret-table"', 'a computer: the table'); t.includes(area(), 'id="retests-eng"', '…with its choices on the page'); t.excludes(area(), 'ret-card', '…and no cards');
  });

  await t.group('174e — V223: Certificates, and Filter', () => {
    const app = freshApp();
    app.run(`syncActive = () => true; _syncCurrentUserId = () => 'u'; cloudScopeStatus = () => ({ ok: true, loading: false, error: '', at: 1 }); cloudScope = () => 'mine'; state.sessions = []; state.reportSettings.enabled = true; state.view = 'certificates';
      state.cloudJobs = { uid: 'u', ok: true, jobs: [{ id: 'a', site: 'Mill', date: '2026-12-01', certNo: 'N-1', rep: '2026-12-01T10:00:00Z', items: 1, locked: true }, { id: 'b', site: 'Dock', date: '2026-12-02', certNo: 'N-2', items: 1, locked: true }] }`);
    const area = () => app.fn('_certsAreaHTML')(); t.ok(area().includes('N-1') && area().includes('N-2'), 'both'); t.includes(area(), 'id="certs-make"', 'the way to make one, under them');
    app.fn('certsOnly')('unsent'); t.ok(!area().includes('N-1') && area().includes('N-2'), 'Not sent yet'); t.includes(area(), '1 of 2 certificates match', '…how many of how many'); t.includes(area(), 'aria-label="Take off: Not sent yet"', '…and a tag'); t.excludes(area(), 'id="certs-make"', '…nothing else in the way');
    app.fn('certsOnly')('combined'); t.includes(area(), 'No certificates match.', 'none: one line'); t.excludes(area(), 'No certificates yet', '…never "none yet"');
    app.run('officeWide = () => true'); t.eq(app.run('certsModel().rows.length'), 2, 'a computer has no Filter button: nothing is held back'); app.run('officeWide = () => false');
    app.fn('certsOnly')('combined'); t.eq(app.run('certsModel().rows.length'), 2, 'tapped again: off'); app.fn('certsOnly')('zz'); t.eq(app.run('_certsState().only'), '', 'nothing else is taken'); app.fn('certsOnly')('unsent'); app.run('certsLoad = () => 0; setView = () => 0; certsOpen()'); t.eq(app.run('_certsState().only'), '', 'opened afresh: everything');
    app.fn('certsFilterOpen')(); const was = app.run('_cloudFilter.sheet'); app.fn('certsFilterOpen')(); t.ok(app.run('_cloudFilter.sheet') === was, 'one sheet at a time'); const b = { dataset: { cf: 'close', arg: '' }, closest: () => b }; app.fn('cloudFilterClick')({ target: b }); t.eq(app.run('_cloudFilter'), null, 'Show closes it');
  });

  await t.group('174f — V223: Jobs on This Device', () => {
    const app = freshApp(); withSession(app, { site: 'Mill' }); withItem(app, { assetNo: '1', result: 'pass' }); withItem(app, { assetNo: '2', result: 'fail' });
    app.run("state.sessions.push(Object.assign(JSON.parse(JSON.stringify(state.sessions[0])), { id: 'two', site: 'Dock', locked: true })); state.reportSettings.enabled = true; state.view = 'jobManager'; globalThis.ok2 = true; syncSafetyText = (r) => r.safe ? 'Safe in the cloud' : 'Not sent yet'; syncJobsSafety = () => ({ map: new Map(state.sessions.map((s) => [String(s.id), { safe: s.id !== 'two' || ok2 }])) }); tidyModel = () => null; _jmReset()");
    const page = () => app.fn('renderJobManager')(); let h = page();
    t.includes(h, 'All 2 are safe in the cloud', 'how things stand'); t.eq((h.match(/session-card cloud-card job-card phone-card/g) || []).length, 2, 'the Jobs screen’s own cards'); t.ok(/>Mill<[^]*?2 items[^]*?1 pass[^]*?1 fail[^]*?Not finished[^]*?Safe in the cloud/.test(h), 'what each says'); t.includes(h, 'data-action="delete-session"', '…and its icons'); t.excludes(h, 'data-action="jm-filter"', 'all the same: nothing to choose'); t.includes(h, 'data-action="card-cert"', '…the certificate question too');
    app.run('ok2 = false'); h = page(); t.includes(h, '1 of 2 safe in the cloud', 'one isn’t: said'); t.includes(h, 'data-action="jm-filter" data-arg="notyet"', '…and can be picked out'); app.run("ACTIONS['jm-filter']('notyet')"); h = page(); t.ok(h.includes('>Dock<') && !h.includes('>Mill<'), '…on its own');
    app.run("ok2 = true"); t.includes(page(), 'data-action="jm-filter" data-arg="all"', 'a filter still on can always be taken off'); app.run("ACTIONS['jm-filter']('all'); ok2 = false; state.jobMgr.selecting = true"); h = page();
    t.eq((h.match(/data-action="jm-tap"/g) || []).length, 2, 'Select: a tap ticks'); t.excludes(h, 'data-action="delete-session"', '…and the icons go'); t.excludes(h, 'data-action="card-cert"', '…every one'); t.eq((h.match(/is-dim/g) || []).length, 1, 'one that can’t come off is dimmed');
    app.run('state.jobMgr.selecting = false; state.sessions = []'); h = page(); t.includes(h, 'No jobs on this device', 'none: said'); t.excludes(h, 'jm-select-toggle', '…nothing to select');
  });

  await t.group('174g — release V223', () => {
    const app = freshApp(); t.eq(J([app.run('APP_VERSION'), app.run('WELCOME_VERSION')]), J(['V223', 'V223']), 'the version, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v223';", 'cache key pat-v223');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), w = core.slice(i, core.indexOf('</ul>', i));
    t.eq((w.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(w, '<li><strong>Tidier pages.</strong>', '…this one'); t.includes(w, 'shows you how a page works.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V223', 'V222', 'V221']), 'About: three versions'); t.includes(help, 'Every page has the same top', 'V223’s line'); t.includes(help, 'Finish job on a job&rsquo;s Overview', 'V222’s'); t.includes(help, 'everybody now has the menu down the side', 'V221’s');
  });
};
