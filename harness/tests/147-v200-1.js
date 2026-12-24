/* PATGo — Copyright (c) 2026 Peter Birchley. All rights reserved.
   147 — V200.1: a computer opens on Today, not on the last unlocked job.
     147a  through the REAL start (boot.js), with an unlocked job left open: who gets Today, who gets the job back.
     147b  the job is left as it was; a map pin half added keeps its job; it only happens at the start.
   ⚠ CANNOT PROVE: what a real device answers to (pointer: fine). Chrome on a computer did. */
'use strict';
const t = require('../assert');
const { bootApp } = require('../load');
const { cloud, phone, localJob, seedBig, html, O, BIG, ONE } = require('./103-v164.js').kit;
const J = JSON.stringify;
const MOUSE = { '(pointer: fine)': true, '(hover: hover)': true }, TOUCH = { '(pointer: coarse)': true };
const biz = (id, role, n, o) => ({ id, name: id === BIG ? 'Big Co' : 'One Ltd', role, def: true, n, p: 'active', ...o });

// What a device's storage holds after an unlocked job was opened and PATGo shut, then PATGo started on it.
function left(list) {
  const srv = cloud(); seedBig(srv); const a = phone(srv, list);
  localJob(a, 'ZZOPEN', 'Open Site');
  a.run("state.activeId = 'ZZOPEN'; state.sessions.find(s => s.id === 'ZZOPEN').date = '2026-01-02'; save();");
  const out = JSON.parse(a.run("(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return JSON.stringify(o); })()"));
  out['pat:businesses'] = J({ u: O.id, at: Date.now(), list });
  return out;
}
function start(ls, w, h, media) {
  const app = bootApp({ localStorage: ls, navigator: { onLine: false }, matchMedia: media, innerWidth: w, innerHeight: h });
  app.state = () => app.refresh('state').state;
  return app;
}

module.exports = async function run() {
  await t.group('147a — V200.1: where PATGo opens with a job left open', async () => {
    const OWNER = [biz(BIG, 'owner', 3)], ls = left(OWNER);
    const at = (w, h, media, l) => start(l || { ...ls }, w, h, media).state().view;
    t.ok(ls[start({ ...ls }, 390, 844, TOUCH).run('ACTIVE_KEY')] === 'ZZOPEN', 'the fixture: a job left open');
    const pc = start({ ...ls }, 1440, 900, MOUSE);
    t.eq(pc.state().view, 'today', 'a computer: Today'); t.includes(html(pc), 'id="today-sub"', '…drawn');
    t.eq(at(820, 700, MOUSE), 'today', '…in a smaller window'); t.eq(at(420, 700, MOUSE), 'today', '…and one as narrow as a phone');
    t.eq(at(390, 844, TOUCH), 'entry', 'a phone goes back to the job'); t.eq(at(1180, 820, TOUCH), 'entry', '…and a tablet on its side: it may have shut PATGo half way');
    t.eq(at(1180, 820, { '(pointer: fine)': true }), 'entry', 'a pen, with nothing that hovers: not a computer');
    t.eq(at(1440, 900, MOUSE, left([biz(BIG, 'engineer', 3)])), 'entry', 'an Engineer has no Today: the job, as before');
    t.eq(at(1440, 900, MOUSE, left([biz(ONE, 'owner', 1)])), 'today', 'a sole trader: Today');
    const out = { ...ls }; delete out['pat:businesses']; t.eq(at(1440, 900, MOUSE, out), 'entry', 'no business known: as before');
  });

  await t.group('147b — V200.1: only the screen changes', async () => {
    const ls = left([biz(BIG, 'owner', 3)]), pc = start({ ...ls }, 1440, 900, MOUSE);
    t.eq(pc.state().activeId, 'ZZOPEN', 'still the job last open'); t.eq(pc.run('localStorage.getItem(ACTIVE_KEY)'), 'ZZOPEN', '…stored as it was');
    t.eq(pc.state().sessions.find(s => s.id === 'ZZOPEN').items.length > 0, true, '…its items there');
    pc.run("openSession('ZZOPEN')"); t.eq(pc.state().view, 'entry', 'opened: the testing screen'); pc.run('render()'); t.eq(pc.state().view, 'entry', '…and a redraw leaves it there');
    const pin = start({ ...ls }, 1440, 900, MOUSE); pin.run("state.view = 'entry'; state.mapPinSheet = { sessionId: 'ZZOPEN', itemId: 'x', text: '' }");
    t.eq(pin.fn('officeOpenFresh')(), false, 'a map pin half added keeps its job'); t.eq(pin.state().view, 'entry', '…on screen');
    pin.run("state.mapPinSheet = null; state.view = 'overview'"); t.eq(pin.fn('officeOpenFresh')(), false, 'any other screen is left alone'); t.eq(pin.state().view, 'overview', '…as it was');
  });
};
