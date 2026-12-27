/* Standing test — V226: certificates print darker, the paid seats email, the testing screen's messages (R125, p1 p2 p3 t1)
   (c) 2026 Peter Birchley. All rights reserved.
   NOT shipped. Excluded from index.html and from sw.js ASSETS.
     178a  the foot of a certificate names no version; every table's words are dark, in every look; a real PDF.
     178b  the message: above the Asset number box, never off the top, wherever that box is; every other place as before.
     178c  the email: the change, the total, how it is charged; names as text; the plain words kept.
     178d  the email goes out with its logo; if it is refused for its look, the plain words go.
     178e  release V226.
   ⚠ CANNOT PROVE: how it looks. Real Chrome did: nine certificates against V225's, operation for operation
   (only the table words' grey and the foot differ), and the testing screen at nine sizes. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const t = require('../assert');
const { APP_DIR } = require('../load');
const { freshApp, withSession } = require('../fixture');
const read = (f) => fs.readFileSync(path.join(APP_DIR, f), 'utf8');
const J = JSON.stringify;

function engine(style) {
  const app = freshApp();
  for (const k of ['Blob', 'TextEncoder', 'TextDecoder', 'URL', 'atob', 'btoa']) app.sandbox[k] = globalThis[k];
  app.run(read('jspdf.umd.min.js')); app.run(read('jspdf.plugin.autotable.min.js'));
  app.run(`state.reportSettings = normaliseReportSettings(${J(Object.assign({ enabled: true, companyName: 'Ashdown', certEnabled: true, declaration: false, showFails: true, showRemedial: true, showInstrument: true, showCalibration: true, showEngineer: true }, style ? { style } : {}))})`);
  return app;
}
const items = (n) => Array.from({ length: n }, (_, i) => ({ id: 'i' + i, assetNo: String(101 + i), itemType: 'Kettle', location: 'Bay', result: i === 1 ? 'fail' : 'pass', notes: i === 1 ? 'Cut' : '' }));
const job = () => ({ id: 'j', name: 'Mill', site: 'Harwood \u2014 Mill House', date: '2026-12-22', engineer: 'Alex', certNo: 'APT-7', locked: true, tester: { make: 'Seaward', model: 'P250', calDate: '2026-01-02' }, items: items(6) });
function drawn(app, code) {
  const raw = app.run(`(${code}).output()`); let out = '', at = 0;
  for (;;) { const a = raw.indexOf('stream\n', at); if (a < 0) break; const b = raw.indexOf('endstream', a); at = b + 9; try { out += zlib.inflateSync(Buffer.from(raw.slice(a + 7, b), 'latin1')).toString('latin1') + '\n'; } catch (e) { /* a font or a picture */ } }
  return out;
}
async function server() { return import('data:text/javascript;base64,' + Buffer.from(read('supabase/functions/_shared/billing.js')).toString('base64')); }

module.exports = async function run() {
  await t.group('178a — V226: the certificate', () => {
    for (const style of ['', 'modern', 'bold']) {
      const app = engine(style), name = style || 'classic', one = drawn(app, `buildReportDoc(${J(job())}, _emptyPhotoData('j'))`);
      t.ok(/\(Generated \d\d\/\d\d\/\d{4} \S+ PATGo\) Tj/.test(one), `${name}: the foot says PATGo, and no version`); t.excludes(one, app.run('APP_VERSION'), '…nowhere on it');
      t.excludes(one, '0.314 g', `${name}: no words in a table in the pale grey, register, tester or remedial actions`); t.includes(one, 'Remedial', '(it has them)'); t.ok(one.includes(style === 'bold' ? '0.99 0.94 0.94 rg' : '0.471 0.078 0.078 rg'), 'a failed row is still red');
      // (The declaration has a grey of its own, the same 80, and keeps it: left off here.)
      const both = drawn(app, `buildReportDoc(combineMerge([{ u: 1, who: 'Eddie', doc: ${J(Object.assign(job(), { notes: 'x' }))} }, { u: 2, who: 'Tom', doc: ${J(Object.assign(job(), { items: items(3).map((x) => Object.assign(x, { assetNo: x.assetNo.replace('1', '9') })) }))} }], { id: 'c', site: 'Harwood \u2014 Mill House', no: 'C-1', sig: '', own: false, by: 'P', signed: '2026-12-22' }), null)`);
      t.excludes(both, '0.314 g', `${name}: the combined one the same`); t.includes(both, 'Eddie', '(drawn)');
    }
    t.eq((read('combine.js').match(/textColor: REPORT_INK/g) || []).length, 3, 'all three tables of a combined one, the long asset number list too');
    const off = engine(''); off.run('state.reportSettings.showAppCredit = false'); t.excludes(drawn(off, `buildReportDoc(${J(job())}, _emptyPhotoData('j'))`), 'PATGo', 'the credit switched off: no PATGo, as before');
  });

  await t.group('178b — V226: where a message goes', () => {
    const app = freshApp(); app.run('globalThis.real = document.getElementById.bind(document); globalThis.stand = {}; document.getElementById = (id) => stand[id] || real(id)');
    const put = (box, card) => app.run(`stand = ${box ? `{ 'f-asset': { getBoundingClientRect: () => (${J(box)}) } }` : '{}'}; ${card ? `stand['tut-card'] = { getBoundingClientRect: () => (${J(card)}) };` : ''}`);
    const toast = () => app.doc.body.children.filter((c) => /^toast/.test(c.className)).pop();
    const at = (e) => [/toast-item/.test(e.className), e.style.getPropertyValue('--toast-y'), e.style.getPropertyValue('--toast-x'), e.style.getPropertyValue('--toast-w')];
    put({ top: 120, left: 14, width: 362 }); app.fn('showToast')('Hello'); let e = toast(); e.offsetHeight = 35; app.fn('toastPlace')();
    t.eq(J(at(e)), J([true, '82px', '195px', '362px']), 'its foot 3 px above the box, in the middle of it, no wider');
    put({ top: 20, left: 14, width: 362 }); app.fn('toastPlace')(); t.eq(at(e)[1], '8px', 'scrolled past: at the top, never off it');
    app.run('window.visualViewport = { offsetTop: 90 }'); app.fn('toastPlace')(); t.eq(at(e)[1], '98px', 'the keyboard has pushed the page up: at the top of what is seen'); app.run('window.visualViewport = null');
    put({ top: 120, left: 14, width: 362 }, { top: 60, bottom: 300 }); app.fn('toastPlace')(); t.eq(at(e)[0], false, 'a tutorial’s card is there: the old place'); put({ top: 120, left: 14, width: 362 }, { top: 500, bottom: 700 }); app.fn('toastPlace')(); t.eq(at(e)[0], true, '…somewhere else: this one');
    put(null); app.run("state.view = 'sessions'; render()"); t.eq(at(e)[0], false, 'another screen drawn while it shows: the old place');
    put({ top: 120, left: 14, width: 362 }); app.run('render()'); t.eq(at(e)[0], true, '…and back');
    put({ top: 120, left: 14, width: 0 }); app.fn('toastPlace')(); t.eq(at(e)[0], false, 'a box that isn’t on show: the old place');
    put({ top: 120, left: 14, width: 362 }); app.fn('showActionToast')('Renumbered', 'Undo', () => {}, 50); t.eq(at(toast())[0], true, 'one with a button: the same');
    const css = read('styles.css'), rule = (/\n\.toast\.toast-item \{([^}]*)\}/.exec(css) || [])[1] || '';
    t.includes(rule, 'top: max(calc(8px + env(safe-area-inset-top)), var(--toast-y, 0px))', 'clear of the clock'); t.includes(rule, 'bottom: auto', '…not stretched'); t.ok(css.includes('body:has(.bulk-sheet, .fail-sheet) .toast { top:'), 'a pop-up’s own rule is the stronger one, as before');
    const a = freshApp(); withSession(a, { site: 'X' }); a.run("state.view = 'entry'; render()"); t.includes(a.doc.getElementById('app').innerHTML, 'id="f-asset"', 'the testing screen has that box');
  });

  await t.group('178c — V226: the paid seats email', async () => {
    const B = await server(), at = '2026-12-26T10:00:00Z';
    const ch = (person, a, b, by, self) => ({ id: 1, at, person, role_from: a, role_to: b, by_user: 'x', by_name: by, user_id: self ? 'x' : 'y' });
    const mail = (seats, changes, every = 'month', status = 'active', more = {}) => B.seatEmail(Object.assign({ name: 'Acme', seats, changes, owner_name: 'Peter B', period_end: '2027-01-10T00:00:00Z' }, more), every, status);
    let h = mail(3, [ch('Eddie Marsh', null, 'engineer', '', true)]).html;
    for (const w of ['Your paid seats are now 3</h1>', '<strong>Eddie Marsh</strong> joined as Engineer<br>', '>26/12/2026, 1 seat added<', '>3 engineers and team leaders</td>', '>£6</td>', '>£9</td>', '>Each month</td>', '>£15</td>', 'The part of this month for the new seat is added to your next bill.', 'src="cid:patgo-logo"', 'under Settings, Account &amp; Sync, Business']) t.includes(h, w, w);
    h = mail(1, [ch('Jo', 'engineer', null, 'Sam')], 'year').html; t.includes(h, 'You now have 1 paid seat</h1>', 'one'); t.includes(h, '>1 engineer or team leader</td>', '…said as one'); t.includes(h, 'Sam removed <strong>Jo</strong><br>', 'who did it'); t.includes(h, '1 seat freed', '…freed'); t.includes(h, 'The unused part of this year for the freed seat is taken off your next bill.', '…and credited'); t.includes(h, '>£90</td>', 'yearly prices');
    h = mail(0, [ch('Jo', 'engineer', 'office', 'Sam')]).html; t.includes(h, 'You have no paid seats now</h1>', 'none'); t.excludes(h, 'team leaders</td>', '…no line for them'); t.includes(h, 'Sam made <strong>Jo</strong> Office<br>', 'moved to the Office');
    h = mail(2, [ch('Jo', null, 'engineer', 'Sam'), ch('Al', 'engineer', null, 'Sam')], 'year').html; t.includes(h, 'The rest of this year for a new seat is charged today. The unused part of a freed one is taken off your next bill.', 'both ways at once');
    h = mail(2, [ch('Jo', null, 'engineer', 'Sam'), ch('Al', null, 'engineer', 'Sam')], 'year').html; t.includes(h, 'for the new seats is charged today', 'two');
    h = mail(2, [ch('Jo', null, 'engineer', 'Sam')], 'month', 'trialing').html; t.includes(h, 'Your first payment, on 10 Jan 2027, counts the seats you have that day.', 'the trial: nothing charged yet'); t.excludes(h, 'next bill', '…and no talk of a bill');
    const bad = mail(1, [ch('<img src=x>$&', null, 'engineer', '<b>Sam')], 'month', 'active', { name: 'A<script>' }); t.includes(bad.html, '&lt;b&gt;Sam added <strong>&lt;img src=x&gt;$&amp;</strong> as Engineer', '⚠ names are text'); t.excludes(bad.html, '<script', '…the business’s too'); t.excludes(bad.html, '<img src=x', '…never a tag');
    t.includes(bad.text, 'Paid seats now: 1.', 'the plain words are still there'); t.includes(mail(1, [ch('', null, 'engineer', 'Sam')]).html, '<strong>Someone</strong>', 'nobody’s name known');
    const png = Buffer.from(B.EMAIL_LOGO.content, 'base64'); t.eq(png.slice(1, 4).toString() + png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), 'PNG288x209', 'the logo is a whole picture');
  });

  await t.group('178d — V226: sending it', async () => {
    const B = await server(); const go = async (codes, msg) => { const sent = []; const r = await B.sendEmail({ env: (k) => k === 'RESEND_API_KEY' ? 'k' : '', fetch: async (u, i) => { sent.push(JSON.parse(i.body)); const c = codes[sent.length - 1]; return new Response(c === 200 ? '{}' : '{"message":"no"}', { status: c }); } }, 'o@x.co', msg); return { r, sent }; };
    const msg = B.seatEmail({ name: 'Acme', seats: 1, changes: [] }, 'month', 'active');
    let o = await go([200], msg); t.eq(o.sent.length, 1, 'sent once'); t.eq(o.sent[0].html, msg.html, 'laid out'); t.eq(o.sent[0].text, msg.text, '…with the plain words too'); t.eq(J([o.sent[0].attachments[0].content_id, o.sent[0].attachments.length]), J(['patgo-logo', 1]), '…and its logo inside it');
    for (const c of [400, 422]) { o = await go([c, 200], msg); t.eq(J([o.r.ok, o.sent.length, 'html' in o.sent[1], 'attachments' in o.sent[1], o.sent[1].text === msg.text]), J([true, 2, false, false, true]), `refused (${c}): the plain words go instead`); }
    o = await go([500], msg); t.eq(J([o.r.ok, o.sent.length]), J([false, 1]), 'Resend down: left for the next run, not sent twice'); o = await go([422, 422], msg); t.eq(J([o.r.ok, o.sent.length]), J([false, 2]), 'refused both ways: said, and stopped');
    o = await go([200], { subject: 's', text: 'x' }); t.eq('html' in o.sent[0], false, 'a plain email is as it was');
  });

  await t.group('178e — release V226', () => {
    const app = freshApp(); t.eq(J([app.run('APP_VERSION'), app.run('WELCOME_VERSION')]), J(['V226', 'V226']), 'the version, and What’s new rolled'); t.includes(read('sw.js'), "const CACHE_VERSION = 'pat-v226';", 'cache key pat-v226');
    const help = read('render-help.js'), core = read('render-core.js'), i = core.indexOf('<ul class="welcome-list sheet-scroll">'), w = core.slice(i, core.indexOf('</ul>', i));
    t.eq((w.match(/<li>/g) || []).length, 1, 'What’s new: one line'); t.includes(w, '<li><strong>Certificates are easier to read.</strong>', '…this one'); t.includes(w, 'clear of the buttons.</li>', '…to its end');
    t.eq(J((help.match(/<p><strong>V\d+<\/strong> &middot;/g) || []).map((x) => x.slice(11, 15))), J(['V226', 'V225', 'V224']), 'three versions'); t.includes(help, 'The words in a certificate&rsquo;s tables are darker', 'V226’s line'); t.includes(help, 'starts with creating an account or signing in', 'V225’s'); t.includes(help, 'Settings pages are shorter', 'V224’s');
  });
};
