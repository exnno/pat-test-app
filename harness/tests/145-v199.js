/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   145 — V199: the phone's Jobs screen redrawn: Testing / Business, one row of pages, Filter (R105).
     145a  the tabs' names and icons: who gets Business, who gets All Jobs; the pages in one row; what is where.
     145b  Filter: what it offers and to whom; a tap narrows the list behind it; Clear, close; in place; safe text.
     145c  the tags above the list; the count's words; nothing found.
     145d  the list last looked at is kept on this device, for this account; never by a look from elsewhere.
     145e  a business with nothing in it, not read yet, or no signal can still be left; Select from Filter.
     145f  the ways in from other places; the tutorial; the office's page as it was.
     145g  release V199: What's new, About, cache; no SQL, no new script; the icons.
   ⚠ CANNOT PROVE: how it looks. Real Chrome did, 320 to 1440. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { tick, freshApp } = require('../fixture');
const K = require('./103-v164.js').kit;
const { tap, until, html, O, ED, BIG, ONE, phone, cloud, seedBig, openCloud, openBig, pick, localJob } = K;
const { biz, TEAM, SOLO, world, dev } = require('./139-v194.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const sheet = (app) => app.fn('cloudFilterHTML')();
const click = (app, cf, arg) => { const b = { dataset: { cf, arg }, closest: () => b }; app.run('_cloudFilter.sheet').dispatchEvent({ type: 'click', target: b, defaultPrevented: false, preventDefault() {}, stopPropagation() {} }); };
const up = (app) => app.run('!!_cloudFilter');
const kept = (app) => JSON.parse(app.storage.getItem('pat:office') || 'null');
const tabs = (app) => (html(app).match(/class="jobs-tab[^>]*>[\s\S]*?<\/button>/g) || []).map((x) => x.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]*>|^[^>]*>/g, '').trim());
async function owner() { const srv = cloud(); seedBig(srv); const app = phone(srv); app.srv = srv; await openCloud(app); return app; }

module.exports = async function () {
  await t.group('145a — Testing / Business; the pages in one row; what is where', async () => {
    const app = await owner(), h = html(app);
    t.deepEq(tabs(app), ['Testing', 'Business'], 'somebody who runs a business'); t.eq((h.match(/role="tab" aria-selected="true" data-action="jobs-tab" data-arg="cloud"/) || []).length, 1, '…Business is lit');
    const eng = phone(cloud(), [{ id: BIG, name: 'Big Co', role: 'engineer', def: true, n: 3 }]); await openCloud(eng); t.deepEq(tabs(eng), ['Testing', 'All Jobs'], 'only an Engineer: All Jobs'); t.excludes(html(eng), 'class="cloud-pages"', '…and no row of pages');
    const nav = h.slice(h.indexOf('<nav class="cloud-pages"'), h.indexOf('</nav>'));
    t.deepEq((nav.match(/id="(\w+)-line"/g) || []).map((x) => x.slice(4, -6)), ['today', 'assign', 'retests', 'certs', 'people'], 'one row: Today, Planned, Retests, Certificates, People'); t.includes(nav, 'Planned<span class="pg-more"> Jobs</span>', 'Planned Jobs, shortened by the row alone');
    const at = (x) => h.indexOf(x); t.ok(at('</nav>') < at('id="cloud-search"') && at('id="cloud-search"') < at('id="cloud-filter-btn"') && at('id="cloud-filter-btn"') < at('id="cloud-list-area"') && at('id="cloud-list-area"') < at('class="cloud-foot"'), 'the row, search, Filter, the jobs, then Cloud Storage');
    t.ok(at('id="cloud-storage-line"') > at('class="cloud-foot"'), 'Cloud Storage under the last job'); app.run('binCountFor = () => ({ show: true, n: 2 }); render()'); t.ok(html(app).indexOf('id="bin-line"') > html(app).indexOf('class="cloud-foot"'), '…with Recently Deleted');
    for (const gone of ['cloud-scope-select', 'class="cloud-chips"', 'cloud-head']) t.excludes(h, gone, 'gone from the screen: ' + gone);
    app.run('state.cloudJobs.ok = false; state.cloudJobs.error = "No"; render()'); t.includes(html(app), 'id="certs-line"', 'the row is whole before the list is read'); t.includes(html(app), 'class="cloud-foot"', '…and Cloud Storage is there');
  });

  await t.group('145b — Filter', async () => {
    const app = await owner();
    tap(app, 'cloud-filter'); t.ok(up(app), 'opens'); t.eq(app.run("document.querySelectorAll('.cloud-filter-sheet').length"), 1, 'one sheet'); tap(app, 'cloud-filter'); t.eq(app.run("document.querySelectorAll('.cloud-filter-sheet').length"), 1, '…never two');
    let s = sheet(app); t.includes(s, 'class="sheet-scroll"', 'its choices scroll'); t.excludes(s, 'Tested by', 'your own jobs: nobody to pick'); t.includes(s, 'data-cf="lockf" data-arg="cert"', 'Needs certificate, for your own too (you run a business)'); t.includes(s, 'data-cf="clear" disabled', 'nothing on: Clear is off');
    click(app, 'scope', BIG); t.eq(app.fn('cloudScope')(), BIG, 'Big Co tapped'); t.includes(app.run('_cloudFilter.sheet.innerHTML'), 'Reading the cloud…', '…the sheet says it is being read'); await until(() => app.state().cloudJobs.biz && app.state().cloudJobs.biz.ok);
    t.includes(app.run('_cloudFilter.sheet.innerHTML'), 'Show 5 jobs', '…then how many, by itself'); s = sheet(app); t.includes(s, 'Tested by', 'a business: who tested'); t.includes(s, `data-cf="person" data-arg="${ED}" aria-pressed="false">Eddie<`, '…each by name');
    click(app, 'person', ED); t.eq(app.fn('cloudJobsModel')().shown, 2, 'Eddie: his two'); t.includes(app.run('_cloudFilter.sheet.innerHTML'), 'Show 2 jobs', '…said on the button'); t.excludes(html(app), 'ZZ Olive Works', '…the list behind follows');
    click(app, 'fails', ''); t.ok(app.state().cloudJobs.fails, 'Has fails'); click(app, 'lockf', 'open'); t.eq(app.state().cloudJobs.lockf, 'open', 'Not locked yet'); click(app, 'lockf', 'cert'); t.eq(app.state().cloudJobs.lockf, 'cert', '…or Needs certificate, never both');
    click(app, 'clear', ''); t.deepEq([app.state().cloudJobs.person, app.state().cloudJobs.fails, app.state().cloudJobs.lockf, app.fn('cloudScope')()], ['', false, '', BIG], 'Clear: all off, the business stays'); t.includes(html(app), 'ZZ Olive Works', '…the list too'); t.ok(up(app), '…and the sheet stays up');
    click(app, 'close', ''); t.notOk(up(app), 'Show: closes'); t.eq(app.run("document.querySelectorAll('.cloud-filter-sheet').length"), 0, '…and is gone'); tap(app, 'cloud-filter'); t.ok(up(app), 'opens again'); app.run("_cloudFilter.sheet"); app.run("document.querySelector('.modal-backdrop').click()"); t.notOk(up(app), 'a tap outside closes it, and it can be opened again');
    const eng = phone(cloud(), [{ id: BIG, name: 'Big Co', role: 'engineer', def: true, n: 3 }]); await openCloud(eng); s = sheet(eng); t.excludes(s, 'data-cf="lockf"', 'an Engineer: no certificate choices'); t.excludes(s, 'Whose jobs', '…nor anybody else’s jobs'); t.includes(s, 'data-cf="fails"', '…Has fails');
    app.run(`state.cloudJobs.biz.people[1].name = '<b>x'; businessLabel = () => '<i>Co'`); s = sheet(app); t.includes(s, '&lt;b&gt;x', 'names are text'); t.excludes(s, '<i>Co', '…a business’s too');
    app.run('state.cloudJobs.busy = "Working"'); tap(app, 'cloud-filter'); t.notOk(up(app), 'not while something is being done');
  });

  await t.group('145c — the tags, the count, nothing found', async () => {
    const app = await owner(); t.includes(html(app), '<b>Your jobs</b>, 3 jobs</p>', 'whose, and how many'); t.excludes(html(app), 'cloud-tags-on', 'nothing on: no tags'); t.ok(/aria-label="Read the list again \(checked \d\d:\d\d\)"/.test(html(app)), 'Read again says when it was read');
    await openBig(app); app.run(`Object.assign(state.cloudJobs, { person: ${J(ED)}, lockf: 'open', fails: true }); render()`); const tags = () => (html(app).match(/aria-label="Take off: [^"]+/g) || []).map((x) => x.slice(22));
    t.deepEq(tags(), ['Eddie', 'Not locked yet', 'Has fails'], 'each thing that is on'); t.includes(html(app), 'id="cloud-lockf-note"', '…with the note about no signal'); t.includes(html(app), ' of 2 jobs match', 'how many of how many');
    tap(app, 'cloud-lockf', 'open'); t.deepEq(tags(), ['Eddie', 'Has fails'], 'tapped off'); t.excludes(html(app), 'id="cloud-lockf-note"', '…its note too'); tap(app, 'cloud-fails'); tap(app, 'cloud-person', ''); t.deepEq(tags(), [], 'all off');
    app.run("state.cloudJobs.biz.jobs.forEach(j => { j.fails = 0; }); state.cloudJobs.fails = true; render()"); t.includes(html(app), 'No jobs with fails.', 'only Has fails on: says that'); app.run("state.cloudJobs.lockf = 'open'; render()"); t.includes(html(app), 'No cloud jobs match.', 'two things on: not blamed on one');
    const solo = phone(cloud(), [{ id: ONE, name: 'One Ltd', role: 'owner', def: true, n: 1 }]); await openCloud(solo); t.ok(/<p class="cloud-count">\d+ jobs?<\/p>/.test(html(solo)), 'nobody else’s to look at: just how many');
  });

  await t.group('145d — the list last looked at is kept (4A)', async () => {
    const app = await owner(); t.eq(app.fn('cloudScope')(), 'mine', 'nothing picked yet: your jobs'); pick(app, BIG); t.deepEq(kept(app), { u: O.id, s: BIG }, 'picked: kept, for this account');
    const later = () => { app.run('state.cloudJobs = null; _cloudReset()'); return app.fn('cloudScope')(); }; t.eq(later(), BIG, 'opened again: the business'); app.state().jobsTab = 'phone'; tap(app, 'jobs-tab', 'cloud'); await until(() => app.state().cloudJobs.biz && app.state().cloudJobs.biz.ok); t.includes(html(app), '<b>Big Co</b>, 5 jobs', '…and its list is the one read');
    app.storage.setItem('pat:office', J({ u: 'somebody-else', s: BIG })); t.eq(later(), 'mine', 'another account’s pick is not yours'); app.storage.setItem('pat:office', '{nonsense'); t.eq(later(), 'mine', 'unreadable: your jobs'); app.storage.setItem('pat:office', J({ u: O.id, s: 'gone' })); t.eq(later(), 'mine', 'a business you no longer run: your jobs');
    app.storage.setItem('pat:office', J({ u: O.id, org: ONE, s: 'mine' })); app.run('state.cloudJobs = null; _cloudReset()'); pick(app, BIG); t.deepEq(kept(app), { u: O.id, org: ONE, s: BIG }, 'the office layout’s business is left as it was'); app.fn('officeKeyKeep')(O.id, { org: BIG }); t.deepEq(kept(app), { u: O.id, org: BIG, s: BIG }, '…and the other way round');
    tap(app, 'jm-cloud-link'); t.eq(app.fn('cloudScope')(), 'mine', 'See them (your own old jobs): your jobs'); t.eq(kept(app).s, BIG, '…a look, so not kept');
    const wide = await dev(1440, 900, TEAM, world([], TEAM)); wide.run(`cloudScopeSet('mine')`); t.eq((kept(wide) || {}).s, undefined, 'a computer keeps its own way');
  });

  await t.group('145e — never stuck; Select', async () => {
    const app = await owner(); pick(app, BIG); await until(() => app.state().cloudJobs.biz.ok); app.run('state.cloudJobs.biz.jobs = []; render()'); t.includes(html(app), 'No jobs in this business yet.', 'a business with no jobs'); t.includes(html(app), 'data-action="cloud-filter"', '…can still be left');
    app.run("Object.assign(state.cloudJobs.biz, { ok: false, error: 'No signal' }); render()"); t.includes(html(app), 'class="cloud-whose">Big Co</b>', 'one that couldn’t be read: says whose'); t.includes(html(app), 'data-action="cloud-filter"', '…and can be left'); t.includes(sheet(app), '>Close</button>', '…the button claims no number');
    const eng = phone(cloud(), [{ id: BIG, name: 'Big Co', role: 'engineer', def: true, n: 3 }]); eng.run("state.view = 'sessions'; state.jobsTab = 'cloud'; state.cloudJobs = null; _cloudReset(); render()"); t.excludes(html(eng), 'data-action="cloud-filter"', 'nothing read and nothing to choose: no button');
    const me = await owner(); tap(me, 'cloud-filter'); t.includes(sheet(me), 'data-cf="select"', 'Select, for your own jobs in the cloud'); click(me, 'select', ''); t.notOk(up(me), 'closes'); t.ok(me.state().cloudJobs.selecting, '…and ticking starts'); const h = html(me); t.includes(h, 'data-action="cloud-select-toggle" >Done</button>', 'Done, where Filter was'); for (const x of ['class="cloud-pages"', 'data-action="cloud-filter"', 'class="cloud-foot"']) t.excludes(h, x, 'out of the way while ticking: ' + x);
    tap(me, 'cloud-select-toggle'); t.notOk(me.state().cloudJobs.selecting, 'Done: finished'); t.includes(html(me), 'data-action="cloud-filter"', '…Filter is back');
  });

  await t.group('145f — the ways in; the office’s page as it was', async () => {
    const app = await owner(); app.run("state.view = 'jobsOnPhone'"); t.includes(app.fn('renderJobManager') ? app.fn('renderJobManager')() : read('render-review.js'), 'See them in ', 'Jobs on This Phone points there'); t.eq(app.run('jobsTabNames().cloud'), 'Business', '…by its name');
    const tour = read('tour.js'); t.excludes(tour, '<strong>In the cloud</strong>', 'the tutorials don’t name a tab that has gone'); t.eq((tour.match(/Tap <strong>All Jobs<\/strong> \(it says <strong>Business<\/strong> if you run one\)/g) || []).length, 2, '…both say the new one');
    const wide = await dev(1440, 900, TEAM, world([], TEAM)); wide.run("officeGo('jobs')"); await tick(6); const w = html(wide); t.includes(w, 'office-pills', 'a computer keeps its own filters'); t.excludes(w, 'cloud-filter-btn', '…no Filter button'); t.excludes(w, 'cloud-count-row', '…and its own count');
  });

  await t.group('145g — release V199', async () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V199V199', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v199';", 'cache key pat-v199');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Jobs is tidier on a phone.</strong>', '…this one'); t.includes(copy, 'more jobs fit on the screen.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V199', 'V198', 'V197']), 'About: three versions'); t.includes(help, 'all behind one Filter button', 'V199’s line'); t.includes(help, 'The testing screen, certificates and CSVs haven', '…and V197’s, the oldest');
    t.eq(fs.readdirSync(path.join(APP_DIR, 'supabase')).filter((f) => /^v199/.test(f)).length, 0, 'no SQL');
    const app = freshApp(); for (const n of ['plug', 'calendar-check', 'list-filter']) t.ok(app.run(`icon('${n}')`).includes('<path'), 'the icon: ' + n); for (const f of ['today.js', 'office.js']) { t.includes(read(f), 'calendar-check', f + ': Today is a calendar'); t.excludes(read(f), "'activity'", '…never the pulse line'); }
  });
};
