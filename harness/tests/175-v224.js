/* 175 — V224: the settings pages from the R125 drawings (r3 r4 r5 r7 s5 c7 c8 w1 w2 w2b).
     175a  the parts: a switch, a line that opens something, a Save.
     175b  Account & Sync: one page, opening with whether everything is safe.
     175c  How Syncing Works, and Send everything again asks first.
     175d  Business: a list that says how each thing is set.
     175e  Subscription: both prices in full; the tap goes straight to Stripe.
     175f  Multi Pick: only the ones you have, one at a time.
     175g  About, What's New, Privacy, and where the old parts went.
     175h  Diagnostics: hidden, true, and nothing of a customer's in it.
     175i  the switches that moved still work, and say one line.
     175j  release V224.
   ⚠ CANNOT PROVE: how it looks (Chrome did), or Stripe's own window (81).
   (c) 2026 Peter Birchley. All rights reserved. */
'use strict';
const fs = require('fs');
const path = require('path');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, withSession, withItem, tick } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;
const html = (app) => app.doc.getElementById('app').innerHTML;
const see = (app, view) => { app.run(`state.view = ${J(view)}; render()`); return html(app); };
const words = (h) => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
// Signed in, with the cloud mark saying what the test wants.
function account(kind, over) {
  const app = freshApp();
  app.run(`Object.assign(state.cloud, { status: 'signed-in', email: 'a<b>@x.co', plan: 'trial', trialEndsAt: new Date(Date.now() + 10 * 864e5).toISOString() }); cloudPagesUnlocked = () => true;
    globalThis.sum = Object.assign({ total: 3, upToDate: 3, waiting: 0, held: 0, phReady: true, phTotal: 4, phUp: 4, listTotal: 2, listUpToDate: 1, recTotal: 5, recUpToDate: 5, badHere: 0, badCloud: 0 }, ${J(over || {})});
    syncStatusSummary = () => sum; cloudMarkState = () => ({ kind: ${J(kind)}, n: 0 }); cloudMarkAsks = () => ['One thing changed in <two> places.']; cloudMarkLastWords = () => 'Last synced now'; renderSyncHeld = () => '<i id="held-here"></i>';`);
  return app;
}

module.exports = async function run() {
  await t.group('175a — V224: the parts every settings page is made of', () => {
    const app = freshApp(), sw = app.fn('setSwitchHTML'), row = app.fn('setRowHTML'), save = app.fn('setSaveHTML');
    const on = sw({ id: 'x', title: 'T', sub: 'S', on: true }); t.includes(on, 'id="x" aria-label="T" data-change-action="x" checked', 'a switch: named for a screen reader, on'); t.excludes(sw({ id: 'x', title: 'T', sub: 'S' }), 'checked', 'off'); t.includes(sw({ id: 'x', action: 'y', title: 'T', sub: '' }), 'data-change-action="y"', 'its own action');
    const go = row({ title: 'T', action: 'a', arg: '"><i>', id: 'r' }); t.ok(/^<button class="set-row" id="r" data-action="a"/.test(go), 'a line that opens something is a button'); t.includes(go, 'data-arg="&quot;&gt;&lt;i&gt;"', '…what it hands on is text'); t.ok(/<svg[^]*<\/button>$/.test(go), '…with its arrow');
    const say = row({ title: 'T', sub: 'S' }); t.ok(/^<div/.test(say) && !/<svg/.test(say), 'one that only says something: no press, no arrow'); t.includes(row({ title: 'T', action: 'a', off: true }), ' disabled', 'busy: can’t be pressed');
    t.includes(save('s-save', 's-reset'), '>Put back the usual ones</button>', 'putting back is a link under Save'); t.excludes(save('s-save'), 'set-reset', '…only where there is something to put back');
    const css = read('styles.css').slice(read('styles.css').lastIndexOf('@@ V224')); t.ok(/\.set-row\s*\{[^}]*min-height:\s*(4[4-9]|5\d)px/.test(css), 'every line is tall enough to tap');
  });

  await t.group('175b — V224: Account & Sync is one page', () => {
    let app = account('ok'), h = see(app, 'cloudAccount');
    t.includes(h, 'id="sync-heading">Everything is safe</h2>', 'opens with how things stand'); t.includes(words(h), 'All 3 jobs are in the cloud. Last synced now.', '…in a line'); t.ok(h.indexOf('id="sync-status"') < h.indexOf('id="cloud-signed-in-email"'), '…before the account'); t.includes(h, 'a&lt;b&gt;@x.co', 'an address is text');
    t.includes(h, 'id="cloud-trial-left">', 'the plan, and what is left of the trial'); t.includes(h, 'data-action="sync-push"', 'one button'); t.excludes(h, 'sync-pull', '…not two');
    h = see(account('send', { upToDate: 1, waiting: 2, phUp: 3 }), 'cloudAccount'); t.includes(h, '>Still to send</h2>', 'some waiting'); t.includes(words(h), '1 of 3 jobs are in the cloud. 1 photo still to go.', '…counted');
    h = see(account('send'), 'cloudAccount'); t.includes(words(h), 'A few changes are still to go.', 'the jobs are up but something isn’t: said');
    h = see(account('off'), 'cloudAccount'); t.includes(h, '>No signal</h2>', 'no signal'); t.includes(words(h), 'Work is saved here and goes when you’re back.', '…and not to worry');
    h = see(account('ask'), 'cloudAccount'); t.includes(h, '>Something needs you</h2>', 'something to settle'); t.includes(h, 'changed in &lt;two&gt; places', '…what, as text'); t.includes(h, 'id="held-here"', '…and where to answer');
    h = see(account('ok', { held: 1 }), 'cloudAccount'); t.excludes(h, 'Everything is safe', 'a job held since the last look: never "safe"');
    app = account('ok'); app.run("state.cloud.plan = ''; planRecord = () => null; settingsPageVisible = () => true"); t.includes(see(app, 'cloudAccount'), 'id="cloud-plan-open" data-action="settings-page"', 'the plan not read yet: the way to it is still there');
    app = account('ok', { total: 0, upToDate: 0 }); t.includes(words(see(app, 'cloudAccount')), 'No jobs on this device yet.', 'none yet: said');
    t.eq(app.run("SETTINGS_CATEGORIES.find((c) => c.id === 'catCloud').pages.join()"), 'cloudAccount,cloudBusiness,cloudSubscription,cloudSync', 'the group’s pages');
    app.run('settingsWideOn = () => false'); app.fn('setView')('settings'); app.fn('settingsOpenCategory')('catCloud'); t.eq(app.run('state.view'), 'cloudAccount', 'a phone: the group opens the page itself');
    for (const p of ['cloudSync', 'cloudSubscription', 'cloudDevices', 'cloudBusiness']) { app.fn('setView')(p); app.fn('settingsBackNav')(); t.eq(app.run('state.view'), 'cloudAccount', `Back from ${p}: Account & Sync`); }
    app.fn('settingsBackNav')(); t.eq(app.run('state.view'), 'settings', '…and from there, Settings');
  });

  await t.group('175c — V224: How Syncing Works; Send everything again asks first', () => {
    const app = account('ok'), h = see(app, 'cloudSync'); t.includes(h, 'id="cloud-check"', 'Check the connection is here'); t.ok(/id="sync-counts"[^]*?All 3/.test(h) && /id="sync-list-counts"[^]*?1 of 2/.test(h), 'the counts, each on its line');
    t.includes(see(app, 'cloudAccount'), 'data-action="sync-resend-ask"', 'the way to send it all again');
    app.run("globalThis.sent = []; globalThis.asked = null; syncPush = (o) => sent.push(o); openConfirmSheet = (o) => { asked = o; }; ACTIONS['sync-resend-ask']()"); t.eq(app.run('sent.length'), 0, 'nothing goes until they say so'); t.includes(app.run('asked.message'), 'Nothing is lost or doubled', '…and it says what happens');
    app.run('asked.onConfirm()'); t.eq(app.run('JSON.stringify(sent)'), J([{ manual: true, force: true }]), 'yes: all of it');
  });

  await t.group('175d — V224: Business is a list', () => {
    const app = freshApp(), B = (o) => ({ id: 'b1', name: '<i>Co', role: 'owner', def: true, n: 4, ...o });
    app.run(`settingsPageVisible = () => true; peopleMay = () => true; historyMay = () => true; businessNewJobChoices = () => []; businessAside = () => null; businessSeatsFor = () => ({ owner: true, seats: 2, every: 'month', billed: true, plan: 'active', changes: [] });`);
    const card = (o, many) => app.fn('businessPageHTML')(B(o), 0, many); let h = card();
    t.includes(h, '&lt;i&gt;Co</h2>', 'a name is text'); t.includes(h, 'You’re the Owner', 'who you are'); t.ok(/data-action="people-open"[^]*?set-row-value">4</.test(h), 'People: how many'); t.ok(/Paid seats[^]*?£12 a month[^]*?set-row-value">2</.test(h), 'Paid seats: what it comes to, and how many'); t.includes(h, 'data-action="history-open"', 'History'); t.excludes(h, 'biz-leave', 'an Owner can’t leave');
    t.excludes(h, 'Your main business.', 'only one: nothing to say about which'); t.includes(card({}, true), 'Your main business.', 'two: said'); t.excludes(card({}, true), 'id="biz-main-0"', '…with nothing to make main'); t.includes(card({ def: false }, true), 'id="biz-main-0"', 'the other: can be'); t.excludes(card({ def: false, role: 'office' }, true), 'id="biz-main-0"', 'Office logs nothing, so no');
    h = card({ role: 'engineer', def: false }); t.excludes(h, 'biz-rename', 'an engineer can’t rename it'); t.includes(h, 'data-action="biz-leave"', '…but can leave'); app.run('peopleMay = () => false; historyMay = () => false; businessWaitingHTML = () => "<u>waits</u>"; businessPeopleHTML = () => ""'); h = card({ role: 'engineer' }); t.includes(h, '<u>waits</u>', 'no People page: who is here is on this one'); t.excludes(h, 'people-open', '…and no line to it'); t.excludes(h, 'history-open', 'nor History');
    app.run("businessSeatsFor = () => ({ owner: false, seats: 2 })"); t.eq(app.fn('businessSeatsHTML')(B(), 0), '', 'what it costs is the Owner’s alone'); t.eq(app.fn('businessSeatsOpen')('b1'), false, '…by any way in');
  });

  await t.group('175e — V224: Subscription, both prices in full', () => {
    const app = freshApp(); app.run('billingSeats = () => 0'); const pick = (e, d) => app.fn('planPickHTML')(e, d || ''); let y = pick('year'), m = pick('month');
    t.ok(y.includes('£60</strong> a year') && y.includes('The same as £5 a month') && y.includes('2 months free'), 'yearly'); t.ok(m.includes('£6</strong> a month') && !m.includes('2 months free'), 'monthly'); t.ok(/btn-primary[^>]*id="billing-year"/.test(y) && /btn-secondary[^>]*id="billing-month"/.test(m), 'one is the usual choice'); t.includes(pick('year', 'disabled'), 'data-arg="year" disabled', 'busy: neither can be pressed');
    app.run('billingSeats = () => 2'); y = pick('year'); m = pick('month'); t.ok(y.includes('£120</strong>') && y.includes('£60 for you, and 2 engineers or team leaders at £30'), 'seats: in the price, and how it’s made up'); t.ok(m.includes('£12</strong>') && m.includes('at £3'), '…monthly too'); app.run('billingSeats = () => 1'); t.includes(pick('month'), 'and 1 engineer or team leader at £3', 'one: said as one');
    app.run("globalThis.got = []; billingCheckout = (e) => got.push(e); ACTIONS['billing-choose']('month'); ACTIONS['billing-choose']('year'); ACTIONS['billing-choose']('zz')"); t.eq(app.run('got.join()'), 'month,year,year', 'the tap goes straight there, for the one tapped');
  });

  await t.group('175f — V224: Multi Pick', () => {
    const app = freshApp(); app.run("state.multiPick = { enabled: false, slots: [{ name: '<b>Desk', items: ['Lead', 'PC'], qp: 1 }, { name: '', items: ['Kettle'] }] }"); let h = see(app, 'settingsMultiPick');
    t.eq((h.match(/id="mp-row-/g) || []).length, 2, 'only the ones there are'); t.includes(h, '&lt;b&gt;Desk', 'a name is text'); t.includes(words(h), 'Lead, PC · Quick Pick, bottom right', 'what’s in it, and where its tile is'); t.ok(/mp-row-1[^]*?set-row-title">Kettle</.test(h), 'no name: its items'); t.excludes(h, 'mp-items', 'nothing to type in on the list');
    const sw = app.run("ACTIONS['multipick-enabled'] || CHANGE_ACTIONS['multipick-enabled']"); app.run('globalThis.saves = 0; { const was = save; save = () => { saves++; was(); }; }'); sw(true); t.eq(app.run('[state.multiPick.enabled, saves].join()'), 'true,1', 'the switch saves by itself');
    app.fn('multiPickEditOpen')('9'); t.eq(app.run('state.multiPickEdit'), null, 'one that isn’t there: nothing'); app.fn('multiPickEditOpen')('0'); h = html(app); t.includes(h, 'Change Multi-pick', 'one tapped: it, alone'); t.excludes(h, 'mp-row-', '…not the list'); t.includes(h, 'value="&lt;b&gt;Desk"', '…as it was'); t.includes(h, '<option value="1" selected>', '…its tile too');
    const type = (n, i, q) => { for (const [k, v] of [['mp-name', n], ['mp-items', i], ['mp-qp', q]]) app.doc.getElementById(k).value = v; };
    type('Desk', ' , ', '1'); app.fn('saveMultiPickSettings')(); t.eq(app.run('state.multiPickEdit'), 0, 'no items: not saved'); type('Desk', 'Lead\nPC, Monitor', '2'); app.fn('saveMultiPickSettings')(); t.eq(app.run('JSON.stringify(state.multiPick.slots[0])'), J({ name: 'Desk', items: ['Lead', 'PC', 'Monitor'], qp: 2 }), 'saved in its place'); t.eq(app.run('[state.multiPickEdit, state.view].join()'), ',settingsMultiPick', '…and back on the list');
    app.fn('multiPickEditOpen')('1'); app.run('globalThis.asked = null; openConfirmSheet = (o) => { asked = o; }'); app.fn('multiPickRemoveAsk')(); t.eq(app.run('state.multiPick.slots.length'), 2, 'Remove asks'); app.run('asked.onConfirm()'); t.eq(app.run('state.multiPick.slots.map((s) => s.name).join()'), 'Desk', '…then that one goes'); t.eq(app.run('state.multiPick.enabled'), true, '…and the switch stays');
    app.run("state.multiPick.slots = Array.from({ length: MULTIPICK_MAX_SLOTS }, (x, i) => ({ name: 'n' + i, items: ['a'] }))"); h = see(app, 'settingsMultiPick'); t.excludes(h, 'id="mp-add"', 'full: no Add'); t.includes(h, 'id="mp-full"', '…and it says why'); app.fn('multiPickEditOpen')('new'); t.eq(app.run('state.multiPickEdit'), null, '…by any way in');
    app.run("state.multiPick.slots = []"); t.includes(see(app, 'settingsMultiPick'), 'id="mp-none"', 'none: says what one is for'); app.fn('multiPickEditOpen')('new'); app.fn('setView')('settings'); t.eq(app.run('state.multiPickEdit'), null, 'left half way: the list next time');
  });

  await t.group('175g — V224: About, and where its parts went', () => {
    const app = freshApp(), h = see(app, 'settingsAbout'); t.includes(h, '<svg', 'the logo'); for (const p of ['settingsNews', 'settingsPrivacy', 'settingsContact']) t.includes(h, `data-arg="${p}"`, p + ' is a tap away'); t.ok(words(h).length < 700, 'and little else'); t.excludes(h, 'iagnostic', 'nothing says there is a hidden page');
    t.includes(see(app, 'settingsContact'), 'data-action="about-reload"', 'Reload is on Contact'); t.includes(see(app, 'settingsSetup'), 'first-time setup', 'first-time setup is with the other setup');
    for (const p of ['settingsNews', 'settingsPrivacy']) { app.fn('setView')('settingsAbout'); app.fn('setView')(p); app.fn('settingsBackNav')(); t.eq(app.run('state.view'), 'settingsAbout', `Back from ${p}: About`); }
  });

  await t.group('175h — V224: Diagnostics', async () => {
    const app = freshApp(), help = read('render-help.js'); t.ok(/data-action="diagnostics-open"/.test(help) && !app.run("Object.keys(SETTINGS_PAGE_META).join() + JSON.stringify(SETTINGS_CATEGORIES)").includes('iagnostic'), 'only from the self-test: in no list, and Search can’t find it'); for (const f of ['guide.js', 'tour.js']) if (fs.existsSync(path.join(APP_DIR, f))) t.excludes(read(f), 'iagnostics', f + ' doesn’t say it either');
    withSession(app, { site: 'ZZSECRET Ltd' }); withItem(app, { assetNo: '1' });
    app.run("caches = { keys: () => Promise.resolve([CACHE_NOW]) }; globalThis.CACHE_NOW = 'pat-' + APP_VERSION.toLowerCase(); syncActive = () => true; syncStatusSummary = () => ({ lastPushAt: '2026-12-27T10:42:00', lastPullAt: '' }); syncOwnerPending = () => ({ total: 1, jobs: 1 }); _syncCurrentUserId = () => 'u'");
    app.run(`_bugErrors.push({ kind: 'error', message: 'broke at ZZSECRET Ltd', where: 'csv.js:10', at: Date.now() }, { kind: 'error', message: 'broke at ZZSECRET Ltd', where: 'csv.js:10', at: Date.now() })`);
    const put = (c) => { app.run(`state.bugDraft = Object.assign(state.bugDraft || {}, { cacheName: ${J(c)} })`); return see(app, 'diagnostics'); }; let h = put('pat-' + app.run('APP_VERSION').toLowerCase());
    t.includes(words(h), 'up to date', 'this version'); t.includes(words(h), '27/12 at 10:42', 'last sent'); t.ok(/Last checked<\/span><strong>Never/.test(h), 'never: said'); t.includes(words(h), '1 change ', 'what waits'); t.includes(words(h), '2 times', 'the same problem twice is one line'); t.excludes(h, 'ZZSECRET', 'a customer’s name is never in it'); t.includes(words(put('pat-v1')), 'an older copy is running', 'an old copy: said'); t.includes(words(put('pat-v1, pat-' + app.run('APP_VERSION').toLowerCase())), 'up to date', 'both there, as while it changes over: not old');
    const plain = app.fn('diagnosticsPlain')(); t.ok(plain.includes('PATGo: ') && plain.includes('csv.js:10') && !plain.includes('ZZSECRET'), 'Copy it all: the same, and nothing of a customer’s');
    app.run("globalThis.toastWas = ''; showToast = (m) => { toastWas = m; }; navigator.clipboard = undefined"); t.eq(await app.run('diagnosticsCopy()'), false, 'no way to copy'); t.includes(app.run('toastWas'), 'Send to PATGo', '…so it says what else to do');
    app.run("syncActive = () => false"); t.includes(words(see(app, 'diagnostics')), 'Not signed in', 'signed out: said'); app.run("ACTIONS['diagnostics-open']()"); await tick(3); t.eq(app.run('state.view'), 'diagnostics', 'the link opens it');
  });

  await t.group('175i — V224: the wordy pages', () => {
    const app = freshApp(); for (const p of ['settingsScanner', 'settingsLogging', 'settingsReadings', 'settingsDisplay']) { const h = see(app, p); t.ok(h.includes('class="toggle-row"') && (p === 'settingsDisplay' || h.includes('<details')), `${p}: switches, with the rest a tap away`); const long = [...h.matchAll(/<div class="toggle-row-sub">([^<]*)</g)].map((m) => m[1]).filter((s) => s.length > 95); t.eq(J(long), '[]', `${p}: one line under each switch`); }
  });

  await t.group('175j — release V224', () => {
    const app = freshApp(); t.eq(J([app.run('APP_VERSION'), app.run('WELCOME_VERSION')]), J(['V224', 'V224']), 'the version, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v224-1';", 'cache key pat-v224-1');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), w = core.slice(i, core.indexOf('</ul>', i));
    t.eq((w.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(w, '<li><strong>Shorter settings.</strong>', '…this one'); t.includes(w, 'whether everything is safe.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V224', 'V223', 'V222']), 'three versions'); t.includes(help, 'Settings pages are shorter', 'V224’s line'); t.includes(help, 'Every page has the same top', 'V223’s'); t.includes(help, 'Finish job on a job&rsquo;s Overview', 'V222’s');
  });
};
