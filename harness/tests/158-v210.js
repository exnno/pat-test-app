/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   158 — V210: the seven tutorials for the business pages (R114 4A 5A 6A), on a made-up business.
     158a  who is offered which.
     158b  the practice and the real thing kept apart: each page's memory, storage, the cloud, even when a page throws.
     158c  every step of every one, for each part and size: its control is on the page, the words are there, nothing real shows.
     158d  what the steps do, and Back.
     158e  Show me how, from each page it teaches.
     158f  where a long sheet or panel is rolled to.
     158g  release V210.
   ⚠ CANNOT PROVE: that the box sits on the control and the card never covers it. Real Chrome did. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp } = require('../fixture');
const { html, BIG } = require('./103-v164.js').kit;
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const REAL = 'c1c1c1c1-0000-4000-8000-00000000000a';
const step = (app) => app.run('_tutSteps()[state.tourStep].key');
const on = (app) => app.run('_tutSteps()[state.tourStep].go ? tourSkip() : tourNext(); if (_tutTimer) _tutAdvance();');
function to(app, key) { for (let i = 0; i < 40 && step(app) !== key; i++) on(app); t.eq(step(app), key, 'at ' + key); }
// Signed in, in one business: `role`, `n` people. Anything sent to the cloud is counted.
function person(role, n, w, h) {
  const app = freshApp();
  app.run(`window.innerWidth = ${w || 390}; window.innerHeight = ${h || 844};`);
  app.sandbox.__list = [{ id: BIG, name: 'Real Firm Ltd', role, def: true, n, oj: false, p: 'active' }];
  app.run(`globalThis.asked = 0; syncActive = () => true; businessLoad = () => ({ u: '${REAL}', at: 1, list: __list }); cloudUserId = () => '${REAL}'; _syncCurrentUserId = () => '${REAL}';
    _bizClient = () => { asked++; return new Promise(() => {}); }; cloudClient = _bizClient; _office = null; state.welcomeSeen = true; state.view = 'settingsTutorials'; render();`);
  return app;
}
const offered = (app) => app.run("TUTORIALS.filter((d) => d.biz && tutorialMay(d)).map((d) => d.id).join()");
const VARS = ['_today', '_assign', '_ret', '_certs', '_people', '_history', '_bizTeam', '_office', '_testersSetup', '_combine', '_dock', '_assignSheet', '_certSheet', '_retSheet'];

module.exports = async function run() {
  await t.group('158a — V210: who is offered which (5A)', () => {
    const ALL = 'today,plan,retests,certs,people,rules';
    t.eq(offered(person('owner', 4)), ALL + ',foryou', 'an Owner of a team, who tests as well: all seven');
    t.eq(offered(person('team_leader', 4)), ALL + ',foryou', 'a Team leader: the same'); t.eq(offered(person('office', 4)), ALL, 'the Office: not Jobs for you, they don’t test');
    t.eq(offered(person('engineer', 4)), 'foryou', 'an Engineer: that one alone'); t.eq(offered(person('owner', 1)), 'today,retests,certs', 'a sole trader: the three pages they have');
    const out = person('owner', 4); out.run('syncActive = () => false'); t.eq(offered(out), '', 'signed out: none');
    let h = person('owner', 4).fn('renderSettingsTutorials')(); t.ok(h.indexOf('tutorials-forbiz-list') > -1 && h.indexOf('tutorials-biz-list') > h.indexOf('tutorials-cloud-list'), 'their own two headings on the Tutorials page'); t.includes(h, 'Running your business', '…one of them');
    h = freshApp().fn('renderSettingsTutorials')(); t.excludes(h, 'Running your business', 'nobody in a business: no such heading'); t.excludes(h, 'Testing for a business', '…nor the other');
    const app = person('owner', 1); app.fn('openTutorial')('today', 'settingsTutorials'); t.eq(app.run('_tutNextDef().id'), 'retests', 'Next tutorial: the next one they have'); app.run('state.tourStep = _tutSteps().length - 1'); app.fn('tutNextTutorial')(); t.deepEq([app.run('_tut.id'), app.run('_tut.biz.team')], ['retests', false], '…still as a sole trader');
    const team = person('team_leader', 4); team.fn('openTutorial')('today', 'settingsTutorials'); team.run('state.tourStep = _tutSteps().length - 1'); team.fn('tutNextTutorial')(); t.deepEq([team.run('_tut.id'), team.run('_tut.biz.team'), team.run('_tut.biz.role')], ['plan', true, 'team_leader'], 'a Team leader’s next one: still a Team leader’s');
  });

  await t.group('158b — V210: the practice and the real thing kept apart', () => {
    for (const id of ['today', 'plan', 'retests', 'certs', 'people', 'rules', 'foryou']) {
      const app = person('owner', 4); app.run(`globalThis.kept = {}; ${VARS.map((v) => `kept.${v} = ${v} = { real: '${v}' };`).join(' ')} _office = kept._office = null; _dock = kept._dock = null; localStorage.setItem('pat:people-test', 'x');`);
      const store = J(app.sandbox.localStorage._data || {}), fns = app.run('[render, setView, officeOrgs, placesOf, _openSheet, businessLoad, _bizClient]'), asked = app.run('asked');
      app.fn('openTutorial')(id, 'settingsTutorials'); while (app.run('state.tourStep < _tutSteps().length - 1')) on(app);
      t.eq(app.run(VARS.filter((v) => v !== '_office').map((v) => `(${v} === kept.${v} ? '' : '${v} ')`).join('+')), '', `${id}: every page’s own memory is the same object as before`);
      t.ok(app.run('[render, setView, officeOrgs, placesOf, _openSheet, businessLoad, _bizClient]').every((f, i) => f === fns[i]), '…and every stand-in put back'); t.eq(app.run("localStorage.getItem('pat:people-test')"), 'x', '…storage can be read again');
      t.eq(app.run('asked'), asked, '…the cloud never asked'); t.eq(J(app.sandbox.localStorage._data || {}), store, '…nothing stored'); t.eq(app.run("Object.prototype.hasOwnProperty.call(document.body, 'appendChild')"), person('owner', 4).run("Object.prototype.hasOwnProperty.call(document.body, 'appendChild')"), '…the page takes sheets as before');
    }
    const app = person('owner', 4); app.fn('openTutorial')('people', 'settingsTutorials'); app.run("globalThis.mine = _people = { real: 1 }; TUT_BIZ_VIEWS.sessions = () => { throw new Error('no'); }; globalThis.threw = ''; try { _tutScreenHTML(); } catch (e) { threw = e.message; }");
    t.deepEq([app.run('threw'), app.run('_people === mine'), app.run("localStorage.getItem('pat:none') === null && syncActive() && businessList()[0].name")], ['no', true, 'Real Firm Ltd'], 'a page that throws: everything is put back all the same');
    const shut = person('owner', 4); shut.fn('openTutorial')('plan', 'settingsTutorials'); to(shut, 'who'); shut.run("TUT_BIZ_SHEETS.plan = () => { throw new Error('no'); }; const _was = _openSheet; globalThis.was_ = _was; render()"); t.eq(shut.run('_openSheet === was_'), true, 'a sheet that throws: put back too'); t.includes(html(shut), 'Planned Jobs', '…and the page is still drawn');
  });

  await t.group('158b — V210: …and nothing gets out while one is drawn', () => {
    const app = person('owner', 4); app.fn('openTutorial')('today', 'settingsTutorials'); app.run("globalThis.asked = 0; globalThis.real = { render, setView, save, _bizClient, cloudClient, showToast }; globalThis.same = _tutDraw(() => { _bizClient(); cloudClient(); return Object.keys(real).filter((k) => globalThis[k] === real[k]).join(); })");
    t.eq(app.run('asked'), 0, 'the cloud asked in the middle of a draw: it goes nowhere'); t.eq(app.run('same'), '', 'drawing, moving, saving, messages: all stood in for'); t.eq(app.run('Object.keys(real).every((k) => globalThis[k] === real[k])'), true, '…and themselves again after');
    app.run("localStorage.setItem('pat:kept', 'real')"); t.eq(app.run("_tutDraw(() => localStorage.getItem('pat:kept'))"), null, 'what this device keeps can’t be read in one'); t.eq(app.run("localStorage.getItem('pat:kept')"), 'real', '…and can after');
  });

  await t.group('158c — V210: every step, for each part and size', () => {
    const wants = { today: 7, plan: 11, retests: 10, certs: 10, people: 11, rules: 13, foryou: 12 };
    for (const [role, n, w, h] of [['owner', 4, 390, 844], ['owner', 4, 1440, 900], ['owner', 4, 820, 1180], ['office', 4, 390, 844], ['team_leader', 4, 1180, 820], ['owner', 1, 390, 844], ['owner', 1, 1440, 900], ['engineer', 4, 390, 844]]) {
      const ids = offered(person(role, n, w, h)).split(',').filter(Boolean), bad = [];
      for (const id of ids) {
        const app = person(role, n, w, h); app.fn('openTutorial')(id, 'settingsTutorials'); const total = app.run('_tutSteps().length');
        if (role === 'owner' && n === 4 && w === 390) t.eq(total, wants[id], `${id}: ${wants[id]} steps`);
        for (let i = 0; i < 30; i++) {
          const page = html(app).split('id="tut-card"')[0], s = app.run('(() => { const s = _tutSteps()[state.tourStep]; return { k: s.key, t: [s.target, s.wide || ""].join(","), text: _tutStepText(s) }; })()');
          const ids_ = (s.t.match(/#[\w-]+/g) || []).map((x) => x.slice(1)), cls = (s.t.match(/\.[a-z][\w-]+/g) || []).map((x) => x.slice(1)), args = (s.t.match(/data-(arg|tut-action)="([^"]+)"/g) || []);
          // The stand-in page has no selectors: one of the ids, classes or names the step goes by is in the markup.
          // (Nor does it build a sheet's inner parts, so a certificate's own buttons can't be seen here; Chrome saw them.)
          if (s.t !== ',' && !ids_.some((x) => page.includes(`id="${x}"`)) && !cls.some((x) => new RegExp(`class="[^"]*\\b${x}\\b`).test(page)) && !args.some((x) => page.includes(x)) && !/simple|cert-again|combine-/.test(s.t)) bad.push(`${id}/${s.k} no control`);
          if (!s.text || /undefined|NaN|\[object/.test(s.text + page)) bad.push(`${id}/${s.k} words`);
          if (page.includes('Real Firm')) bad.push(`${id}/${s.k} something real`); if (/\sdata-action="(?!tut-)/.test(page)) bad.push(`${id}/${s.k} can be tapped`);
          if (app.run('state.tourStep') >= app.run('_tutSteps().length') - 1) break;
          on(app);
        }
        if (step(app) !== 'done') bad.push(id + ' never ends'); if (app.run('_tutSteps().length') !== total) bad.push(id + ' was renumbered');
      }
      t.deepEq(bad, [], `${role}, ${n === 1 ? 'on their own' : 'a team'}, ${w} wide: ${ids.length} tutorials`);
    }
    let app = person('owner', 4, 1440, 900); app.fn('openTutorial')('today', 'settingsTutorials'); t.includes(html(app), 'id="office-nav"', 'a computer: the menu round it'); t.includes(html(app), 'Practice PAT Services', '…the made-up business’s'); to(app, 'menu');
    app.run('window.innerWidth = 820; window.innerHeight = 1180; _tutOnMove()'); t.eq(app.run('_tutSteps().length'), 8, 'turned round half way: the same steps'); t.includes(app.run('_tutStepText(_tutSteps()[state.tourStep])'), 'along the bottom', '…and the words say where the menu is now');
    app.run('window.innerWidth = 390; window.innerHeight = 844; _tutOnMove()'); t.eq(app.run('_tutSteps().length'), 8, 'made as narrow as a phone, with no menu at all: still the same steps');
    app = person('office', 4); app.fn('openTutorial')('certs', 'settingsTutorials'); t.eq(app.run('_tut.st.view'), 'officeMore', 'the Office’s phone: Certificates is under More'); t.includes(app.run('_tutStepText(_tutSteps()[0])'), 'This is <strong>More</strong>', '…which it says');
  });

  await t.group('158d — V210: what the steps do, and Back', () => {
    let app = person('owner', 4); app.fn('openTutorial')('plan', 'settingsTutorials'); const rows = () => app.run("_tut.biz.vars._assign.by[TUT_ORG].rows.length"), arg = () => app.run('_tut.biz.sheetArg');
    to(app, 'who'); t.includes(html(app), 'id="tut-biz-sheet"', 'Plan a job: its own sheet, in the practice'); t.includes(html(app), 'Jamie Cole', '…the made-up people in it'); on(app); t.eq(arg().who.length, 2, 'two ticked'); on(app); t.eq([arg().c, arg().s, arg().who.length].join(), 'Practice Ltd,Head Office,2', 'client and site in, and still ticked');
    app.fn('tourBack')(); t.deepEq([step(app), arg().c, arg().who.length], ['where', undefined, 2], 'Back: the client is out again, the ticks are kept'); to(app, 'save'); const n = rows(); on(app); t.deepEq([rows() - n, app.run('_tut.biz.sheet'), step(app)], [2, '', 'given'], 'saved: one each, and the sheet shuts');
    app.fn('tourBack')(); t.deepEq([rows() - n, app.run('_tut.biz.sheet')], [0, 'plan'], 'Back: neither, and the sheet is open again'); on(app); t.eq(rows() - n, 2, 'on again: two, not four');
    app = person('owner', 4); app.fn('openTutorial')('retests', 'settingsTutorials'); to(app, 'save'); const mark = () => app.run("(_tut.biz.vars._ret.by[TUT_ORG].data.marks[TUT_RET_SITE] || {}).k || ''"); t.eq(mark(), '', 'not marked yet'); on(app); t.eq(mark(), 'booked', 'Save: Booked'); t.includes(html(app), 'Booked ·', '…and the page says so'); app.fn('tourBack')(); t.eq(mark(), '', 'Back: not');
    app = person('owner', 4); app.fn('openTutorial')('certs', 'settingsTutorials'); to(app, 'open'); t.includes(html(app), '1 of 3 certificates match', 'the search finds one'); on(app); t.eq(app.run('_tut.biz.sheet'), 'cert', 'it opens'); to(app, 'tick'); t.eq(app.run('Object.keys(_tut.biz.sheetArg.on || { a: 1 }).length'), 1, 'Combined certificate: one job ticked'); on(app); t.eq(app.run('Object.keys(_tut.biz.sheetArg.on).length'), 2, '…then two');
    app = person('owner', 4); app.fn('openTutorial')('rules', 'settingsTutorials'); to(app, 'photo'); on(app); t.eq(app.run('_tut.biz.rules.d.photo'), true, 'the switch goes on'); app.fn('tourBack')(); t.eq(app.run('_tut.biz.rules.d.photo'), false, 'Back: off');
    app = person('engineer', 4); app.fn('openTutorial')('foryou', 'settingsTutorials'); t.includes(html(app), 'Jobs for you', 'an engineer’s Jobs list with one given'); to(app, 'start'); on(app); t.deepEq([app.run('_tut.st.view'), app.run('_tut.st.sessions[0].site'), app.run('_tut.st.form.assetNo')], ['entry', 'Mill Lane School — Sports Hall', '2001'], 'Start job: the testing screen, the site and number in');
    to(app, 'take'); on(app); t.eq(app.run('_tut.biz.testers.filter((r) => r.h === TUT_ME).length'), 1, 'I have this one: it’s theirs'); t.includes(html(app), 'You have it', '…and says so');
    const own = person('owner', 4); own.fn('openTutorial')('today', 'settingsTutorials'); const board = own.run("(() => { const b = _tut.biz.vars._today.by[TUT_ORG].board, d = new Date(); d.setHours(0, 0, 0, 0); return b.jobs.every((j) => j.at >= d.getTime()); })()"); t.eq(board, true, 'Today’s made-up work is from today, however early it is opened');
  });

  await t.group('158e — V210: Show me how, on the page itself (6A)', () => {
    const PAGES = { today: 'today', plannedJobs: 'plan', retests: 'retests', certificates: 'certs', people: 'people', history: 'people', businessRules: 'rules', businessKit: 'rules', businessWords: 'rules', businessTesters: 'foryou' }, START = { today: 'figs', plannedJobs: 'list', retests: 'counts', certificates: 'list', people: 'list', history: 'line', businessRules: 'intro', businessKit: 'kit', businessWords: 'wordlist', businessTesters: 'testers' };
    for (const [view, id] of Object.entries(PAGES)) {
      const app = person('owner', 4); app.run(`state.view = '${view}'`); t.includes(app.fn('tutBizHowToHTML')(), `data-arg="${id}"`, `${view}: offered`); app.fn('tutShowMeHow')(id); t.deepEq([app.run('_tut.id'), step(app), app.run('_tut.fromPage')], [id, START[view], true], '…and it starts at that page’s part');
      const at = app.run('_tut.st.view'); t.eq(at, view, '…on that page'); t.eq(app.run('_tutNextDef()'), null, '…ending with Finish');
    }
    const eng = person('engineer', 4); eng.run("state.view = 'businessRules'"); t.eq(eng.fn('tutBizHowToHTML')(), '', 'an Engineer reading the rules: not offered'); eng.run("state.view = 'settingsReport'"); t.eq(eng.fn('tutBizHowToHTML')(), '', 'a page with its own link: not twice');
    for (const f of ['office.js', 'render-settings.js', 'today.js', 'assign.js', 'retests.js', 'certs.js', 'people.js', 'history.js']) t.eq((read(f).match(/typeof tutBizHowToHTML === 'function' \? tutBizHowToHTML\(\) : ''/g) || []).length, 1, `${f}: asked for once, and only if it is there`);
    const app = person('owner', 4); app.run("state.view = 'people'"); app.fn('tutShowMeHow')('rules'); t.eq(app.run('state.tourOpen'), false, 'a stale tap for another page: nothing');
  });

  await t.group('158f — V210: where a long sheet or panel is rolled to', () => {
    const by = freshApp().fn('tutRollBy'), S = (top, h, t0, foot, card, vh) => { const d = by(top, top + h, t0, foot, card, vh); return top - d; };
    t.eq(S(900, 40, 150, 760, 190, 844), 435, 'below what shows: brought to the middle'); t.eq(S(-300, 40, 150, 760, 190, 844), 435, 'above it: the same');
    t.eq(S(400, 60, 120, 560, 320, 640), 425, 'a small screen: into the bigger space the card leaves'); t.eq(S(400, 700, 120, 560, 200, 640), 132, 'taller than the space: its top');
  });

  await t.group('158g — release V210', () => {
    t.eq(freshApp().run('APP_VERSION + WELCOME_VERSION'), 'V210V210', 'APP_VERSION, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v210-1';", 'cache key pat-v210-1'); t.includes(read('sw.js'), "'./tourbiz.js',", 'the new script is kept for no signal');
    const index = read('index.html'); t.ok(index.indexOf('src="tourbiz.js"') > index.indexOf('src="tested.js"') && index.indexOf('src="tourbiz.js"') < index.indexOf('src="dispatch.js"'), '…and loads after the pages it draws');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), copy = core.slice(i, core.indexOf('</ul>', i));
    t.eq((copy.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(copy, '<li><strong>Seven new tutorials.</strong>', '…this one');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V210', 'V209', 'V208']), 'About: three versions'); t.includes(help, 'Seven new tutorials for businesses', 'V210’s line'); t.includes(help, 'The tutorials are smoother and easier to follow.', 'V209’s as it was'); t.includes(help, 'at the foot of Settings, now follows your account', 'V208’s as it was');
  });
};
