/*!
 * PATGo PWA
 * V220 (December 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== PATGo PWA — V220 — The animations ==============
// The plug from the logo, moving: the opening (once a day), the loaders (where PATGo is already
// waiting for something), the tick (a job locked, a certificate made) and the GO arrow (sending).
// Agreed with Peter on mock-ups, 26 Dec 2026 (R123; PATGo_Animations.md in the Claude project).
//
// Optional (MAP rule 6): every call into it is typeof-guarded; without it, with the switch off, or
// with the device set to reduce motion, PATGo shows the plain words it always did.
//
// ⚠ NOTHING on the testing screen, ever: no opening over a job, no card there.
// ⚠ Nothing here is ever waited for. The opening lies over a page that is already drawn and
//   working; a loader goes the moment the thing arrives; a card lets every tap through.
// ⚠ No numbers and no word PASS in a picture, so none can be taken for a result.
// ⚠ Loaded right after icons.js, so a slow start has it for the rest of the files. `state` isn't
//   filled in yet then: _moOn asks the stored switch itself until it is.

const MO_WAIT_MS = 500;          // R123 6A: a wait shorter than this shows nothing
const MO_CARD_MS = 1700;         // the tick has landed by 1.1 s
const MO_OPEN_S = 2.05;          // when the page starts to show through
const MO_OPEN_CAP_MS = 4500;     // gone by then whatever happens
const MO_LOOP_MAX_MS = 60000;    // a picture nobody is getting an answer to stands still

let _moKit = null;               // the drawing, made the first time it is needed
let _moLive = [];                // { cv, kind, start, dark }
let _moFrame = 0;
let _moSince = {};               // kind → { at, seen }: a page redrawn mid-wait carries on
let _moOpenEnd = null;           // finishes the opening early

function _moOn() {
  try {
    if (typeof Path2D !== 'function' || typeof requestAnimationFrame !== 'function') return false;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    if (localStorage.getItem(MOTION_KEY) === '0') return false;
    return state.motionEnabled !== false;
  } catch (e) { return false; }
}
function _moDark() {
  const cl = document.documentElement.classList;
  if (cl.contains('theme-force-dark')) return true;
  if (cl.contains('theme-force-light')) return false;
  try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; }
}

// ---- the drawing (as agreed on "PATGo in motion": change nothing here without a new picture) ------
function _moDraw() {
  if (_moKit) return _moKit;
  const BLUE = '#1e80f9', GREEN = '#17c04d', CX = 252.7, CY = 180;
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => cl((t - a) / (b - a));
  const io = (k) => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, out = (k) => 1 - Math.pow(1 - k, 3), inn = (k) => k * k * k;
  const back = (k, s = 1.6) => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2);
  const mix = (a, b, k) => 'rgb(' + [1, 3, 5].map((i) => Math.round(lerp(parseInt(a.substr(i, 2), 16), parseInt(b.substr(i, 2), 16), k))).join() + ')';
  // A polygon with rounded corners: [x, y, before, after].
  const rp = (v) => {
    const o = [];
    v.forEach((p, i) => {
      const a = v[(i + v.length - 1) % v.length], b = v[(i + 1) % v.length], ra = p[2] || 0, rb = p[3] === undefined ? ra : p[3];
      if (!ra) { o.push([p[0], p[1]]); return; }
      const u = (q, r) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) * r / d, p[1] + (q[1] - p[1]) * r / d]; };
      const s = u(a, ra), e = u(b, rb), c1 = u(a, ra * .45), c2 = u(b, rb * .45), n = ra > 8 ? 14 : 4;
      for (let j = 0; j <= n; j++) { const k = j / n, m = 1 - k; o.push([0, 1].map((z) => m * m * m * s[z] + 3 * m * m * k * c1[z] + 3 * m * k * k * c2[z] + k * k * k * e[z])); }
    });
    return o;
  };
  const dense = (l) => { const o = []; l.forEach((p, i) => { const q = l[(i + 1) % l.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3)); for (let j = 0; j < n; j++) o.push([lerp(p[0], q[0], j / n), lerp(p[1], q[1], j / n)]); }); return o; };
  const P2 = (...ls) => { const p = new Path2D(); ls.forEach((l) => { l.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); p.closePath(); }); return p; };
  const BODY = rp([[224.9, 111.2, 22], [280.5, 111.2, 22], [334.5, 246.2, 46, 42], [170.9, 246.2, 42, 46]]);
  const ROUND = dense(BODY);
  const PINS = [[245.8, 138, 259.7, 169.1], [215.5, 197.8, 233.8, 216.8], [271.3, 197.8, 289.6, 216.8]];
  const COL = [P2(rp([[231.4, 245.5], [273.8, 245.5], [271.5, 255, 1.5], [233.8, 255, 1.5]])), P2(rp([[234, 257.4, 1], [271.1, 257.4, 1], [269.3, 266, 1.5], [235.6, 266, 1.5]])), P2(rp([[236.5, 268.4, 1], [268.5, 268.4, 1], [266.7, 277, 1.5], [238.2, 277, 1.5]]))];
  const STUB = new Path2D('M243.2 276H261.6V284.2Q252 285.5 243.2 289.6Z');
  const LP = new Path2D('M72.8 112H148C173 112 188.6 128 188.6 155C188.6 186 168 209 138 209H97.5L92.3 268.8H59.2ZM103.6 140.8L100.2 180.4H136.5C148 180.4 157.4 170.5 157.4 158.5C157.4 148 150.5 140.8 141 140.8Z');
  const LT = P2(rp([[317, 111.3, 2], [447.4, 111.3, 2], [447.4, 144, 2], [401.7, 144], [391.2, 269.5, 2], [356.6, 269.5, 2], [366.6, 144], [316, 144, 2]]));
  const LG = new Path2D('M200.4 291.2L197 316H120C97 316 79.6 334 79.6 357C79.6 374 90 385 109 385H155C160 385 162.5 382 163 378.5L165.4 361.1H115.5L119 339.4H193.3L184 397C182.7 405 178 409.6 169 409.6H100C71 409.6 53.3 391 53.3 361C53.3 320 83 291.2 122 291.2Z');
  const LO = new Path2D('M273 290.5H304C332 290.5 350.5 307 350.5 336C350.5 379 322 410.3 281 410.3H250C221 410.3 203.3 392 203.3 362C203.3 321 233 290.5 273 290.5ZM271.7 316.7C248 316.7 231 333 231 357C231 374 241 384.3 258 384.3H283C306 384.3 323.3 365 323.3 342C323.3 326 313 316.7 297 316.7Z');
  const HEAD = P2(rp([[413.5, 303.5, 7], [473.5, 356, 5], [397, 412.5, 8], [407.8, 384], [411.5, 373.5], [414, 365], [416.8, 353], [418.7, 343.6], [420.3, 333.3]]));
  const TAILS = [[[364.8, 333.6, 2], [421, 333.3], [419, 343.6], [364.8, 342, 2]], [[364, 354.8, 2], [417.5, 353], [415, 365], [361.4, 363.3, 2]], [[354.4, 376.4, 2], [412.4, 373.5], [408, 384.1], [350.8, 384.1, 2]]].map((v) => P2(rp(v)));
  const poly = (c, q, f) => { c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fillStyle = f; c.fill(); };
  const edge = (c, f, w = .8) => { c.strokeStyle = f; c.lineWidth = w; c.lineJoin = 'round'; c.stroke(); };
  const area = (q) => q.reduce((s, p, i) => { const n = q[(i + 1) % q.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0);
  const box = (c, x, y, w, h, r, f) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else { rp([[x, y, r], [x + w, y, r], [x + w, y + h, r], [x, y + h, r]]).forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); } c.fillStyle = f; c.fill(); };   // roundRect: iOS 16 on

  // The plug as a solid thing. No depth, no pins out, no turn = exactly the logo's A.
  const plug = (c, o) => {
    const { x = CX, y = CY, s = 1, yaw = 0, pin = 0, depth = 0, cord = 0, pulse = -1 } = o;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), D = 560;
    const pr = (px, py, z) => { const X = px - CX, Y = py - CY, a = X * cy + z * sy, b = -X * sy + z * cy, k = D / (D - b); return [CX + a * k, CY + Y * k]; };
    c.save(); c.translate(x, y); c.scale(s, s); c.translate(-CX, -CY);
    const facing = cy > 0, dep = depth * 30, side = mix('#1e80f9', '#0a3f99', .62);
    c.save(); const mid = pr(CX, 262, -dep / 2); c.translate(mid[0] - CX, mid[1] - 262); c.fillStyle = BLUE;
    const lead = cord > 0 ? new Path2D(`M243.2 276H261.6V${284.2 + cord}Q252 ${285.5 + cord} 243.2 ${289.6 + cord}Z`) : STUB; c.fill(lead);
    COL.forEach((p) => c.fill(p));
    if (pulse >= 0) { c.save(); c.clip(lead); const yy = 246 + pulse * (60 + cord), g = c.createLinearGradient(0, yy - 26, 0, yy + 8); g.addColorStop(0, 'rgba(74,232,134,0)'); g.addColorStop(.75, 'rgba(74,232,134,1)'); g.addColorStop(1, 'rgba(74,232,134,0)'); c.fillStyle = g; c.fillRect(230, yy - 26, 45, 34); c.restore(); }
    c.restore();
    const drawPins = () => PINS.forEach((r, i) => {
      const L = pin * (i ? 52 : 64), a = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
      if (L > .5) [0, 1, 2, 3].forEach((j) => { const A = a[j], B = a[(j + 1) % 4], q = [pr(...A, 0), pr(...B, 0), pr(...B, L), pr(...A, L)]; if (area(q) > 0) { poly(c, q, ['#a9bbd8', '#c3d1e8', '#7c93b8', '#93a9cb'][j]); edge(c, c.fillStyle, .4); } });
      const q = a.map((p) => pr(...p, L)); c.beginPath(); const w = 1.8, ce = pr((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, L);
      q.forEach((p, j) => { const X = p[0] + Math.sign(ce[0] - p[0]) * w / 2, Y = p[1] + Math.sign(ce[1] - p[1]) * w / 2; if (j) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.closePath();
      const e = cl(L / 30); if (e > 0) edge(c, mix('#ffffff', '#7f97bd', e), w + 1.6 * e); c.fillStyle = '#fff'; c.fill(); edge(c, '#fff', w * (1 - e * .5));
    });
    const F = BODY.map((p) => pr(...p, 0)), B = BODY.map((p) => pr(...p, -dep));
    if (!facing) drawPins();
    if (dep > .3) { poly(c, facing ? B : F, side); edge(c, side); for (let i = 0; i < F.length; i++) { const j = (i + 1) % F.length; poly(c, [F[i], F[j], B[j], B[i]], side); edge(c, side); } }
    poly(c, facing ? F : B, BLUE);
    if (!facing) { c.save(); const g = pr(CX, CY, -dep); c.translate(g[0], g[1]); c.scale(Math.abs(cy) * .72, .72); c.translate(-CX, -CY); c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 3; c.stroke(P2(BODY)); c.restore(); }
    if (facing) drawPins();
    c.restore();
  };
  const arrow = (c, dx, stretch = 0, al = 1) => {
    c.save(); c.translate(dx, 0); c.globalAlpha = al; c.fillStyle = GREEN; c.fill(HEAD);
    TAILS.forEach((p, i) => { const w = 1 + stretch * [.5, .9, .7][i]; c.save(); c.translate(416, 0); c.scale(w, 1); c.translate(-416, 0); const x0 = [364, 361, 351][i], g = c.createLinearGradient(x0, 0, x0 + 26, 0); g.addColorStop(0, 'rgba(23,192,77,.55)'); g.addColorStop(1, GREEN); c.fillStyle = g; c.fill(p); c.restore(); });
    c.restore();
  };
  const ring = (c, x, y, r, a, w, col = BLUE) => { if (a <= 0) return; c.save(); c.globalAlpha = a; c.beginPath(); c.arc(x, y, r, 0, 7); c.strokeStyle = col; c.lineWidth = w; c.stroke(); c.restore(); };
  const burst = (c, t, a) => {
    const k = seg(t, a, a + .5); if (k <= 0) return; const e = back(k, 1.3), z = lerp(.6, 1, out(k)); c.save(); c.globalAlpha = cl(k * 5);
    for (const [p, mx, my, dx, dy, f] of [[LP, 124, 190, 129, 10, BLUE], [LT, 382, 190, -129, 10, BLUE], [LG, 127, 350, 126, -110, GREEN], [LO, 277, 350, -25, -110, GREEN]]) { c.save(); c.translate(mx + dx * (1 - e), my + dy * (1 - e)); c.scale(z, z); c.translate(-mx, -my); c.fillStyle = f; c.fill(p, 'evenodd'); c.restore(); }
    c.restore();
  };
  const shoot = (c, t, a) => { const m = seg(t, a, a + .52); if (m > 0) { c.save(); c.beginPath(); c.moveTo(353, 280); c.lineTo(560, 280); c.lineTo(560, 430); c.lineTo(330, 430); c.lineTo(348, 384); c.closePath(); c.clip(); arrow(c, -125 * (1 - back(m, 1.9)), (1 - m) * 1.2); c.restore(); } };
  const tickAt = (c, x, y, m, R = 14) => { const e = back(m, 2.4); c.save(); c.translate(x, y); c.scale(e * R / 13, e * R / 13); c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.arc(0, 0, 13, 0, 7); c.fillStyle = GREEN; c.fill(); c.beginPath(); c.moveTo(-5.5, .5); c.lineTo(-1.5, 4.5); c.lineTo(6, -4.5); c.strokeStyle = '#fff'; c.lineWidth = 3.8; c.stroke(); c.restore(); };
  // Three reading lines, each ending in a tick. One lap is a second and a half.
  const lines = (c, u, x, w, ys, base, lw) => {
    const fade = 1 - seg(u, 1.32, 1.48);
    ys.forEach((y, i) => {
      const k = seg(u, .02 + i * .34, .26 + i * .34), m = seg(u, .24 + i * .34, .38 + i * .34); c.save(); c.globalAlpha = fade; c.lineCap = c.lineJoin = 'round';
      c.strokeStyle = base; c.lineWidth = lw * .55; c.beginPath(); c.moveTo(x, y + 9); c.lineTo(x + w, y + 9); c.stroke();
      if (k > 0) { c.beginPath(); for (let q = 0; q <= k * 50; q++) { const z = q / 50, Y = i === 0 ? y + 8 - 17 * (1 - Math.exp(-z * 7)) : i === 1 ? y + 8 - 18 * cl((z - .15) * 7) : y - 1 - 8 * Math.sin(z * 19); if (q) c.lineTo(x + w * z, Y); else c.moveTo(x, Y); } c.strokeStyle = BLUE; c.lineWidth = lw; c.stroke(); }
      if (m > 0) tickAt(c, x + w + 24, y, m); c.restore();
    });
  };
  const mini = (c, t, d, X, Y, S) => {
    c.save(); c.translate(X, Y); c.scale(S, S); c.translate(-180, -160);
    const f = d ? '#4a6296' : '#1b2c52', on = seg(t, .6, .7), j = t > .58 ? Math.exp(-(t - .58) * 16) * Math.sin((t - .58) * 70) * 4 : 0; c.translate(0, j);
    box(c, 136, 170, 88, 94, 20, f); box(c, 88, 46, 184, 140, 24, f); box(c, 96, 54, 168, 124, 17, '#0a1428'); c.globalAlpha = on; box(c, 96, 54, 168, 124, 17, '#eef5ff'); c.globalAlpha = 1;
    c.save(); c.translate(180, 220); c.scale(.5, .5); c.translate(-CX, -CY); c.fillStyle = '#0a1428'; PINS.forEach((r) => c.fillRect(r[0] - 2, r[1] - 2, r[2] - r[0] + 4, r[3] - r[1] + 4)); c.restore();
    if (t > .65) lines(c, (t - .65) % 1.5, 112, 98, [80, 117, 154], '#c3d4ee', 6);
    const a = out(seg(t, 0, .16)), b = io(seg(t, .14, .46)), h = inn(seg(t, .46, .58));
    plug(c, { x: 180, y: lerp(lerp(300, 228, a), 220, b), s: lerp(lerp(.4, .82, a), .7, b) - h * .2, yaw: b * Math.PI, pin: 1 - h * .95, depth: 1, cord: 56 }); c.restore();
  };
  const arc = (c, x, y, R, a, b, f) => { c.beginPath(); c.arc(x, y, R, a, b); c.strokeStyle = f; c.lineWidth = R * .075; c.lineCap = 'round'; c.stroke(); };
  const spin = (c, x, y, R, t, d) => { arc(c, x, y, R, 0, 7, d ? '#24365e' : '#d3dff0'); const a = t / 1.5 * Math.PI * 2 - Math.PI / 2; arc(c, x, y, R, a - 1.7, a, BLUE); };
  const bare = (c, t, d, X, Y, S) => { c.save(); c.translate(X, Y); c.scale(S, S); const u = t % 1.5, q = .03 * Math.sin(cl(u / .16) * Math.PI); plug(c, { x: -62, y: -10, s: .8 + q }); lines(c, u, 10, 76, [-46, -5, 36], d ? '#33476f' : '#cbd9ef', 7); c.restore(); };

  // kind → its own box [x, y, w, h], and the drawing. `len`: seconds until it stands still; none = goes round.
  _moKit = {
    seg, io,
    // The plug and its lines: reading the cloud, a slow start.
    read: { v: [16, 26, 248, 248], draw(c, t, d) { spin(c, 140, 150, 118, t, d); bare(c, t, d, 140, 150, 118 / 162); } },
    // The small tester: a certificate or a file being made. On a disc of its own where the page behind is grey.
    test: { v: [16, 26, 248, 248], draw(c, t, d) { spin(c, 140, 150, 118, t, d); c.save(); c.beginPath(); c.arc(140, 150, 112, 0, 7); c.clip(); mini(c, t, d, 140, 152.4, 118 / 160); c.restore(); } },
    disc: { v: [2, 12, 276, 276], draw(c, t, d) { c.fillStyle = d ? '#0f172a' : '#fff'; c.beginPath(); c.arc(140, 150, 136, 0, 7); c.fill(); _moKit.test.draw(c, t, d); } },
    // The three pins join up into a tick.
    tick: { v: [102, 60, 300, 260], len: 1.7, draw(c, t) {
      const k = io(seg(t, .45, .95)), R = 78, cy = 184;
      if (t < .45) { const q = Math.sin(seg(t, .2, .45) * Math.PI) * .06; plug(c, { s: 1 - q }); return; }
      const r = seg(t, .95, 1.5); ring(c, CX, cy, R + out(r) * 42, r > 0 ? (1 - r) * .7 : 0, 7 * (1 - r) + 1, GREEN);
      c.save(); const pop = t > .95 ? 1 + .07 * Math.exp(-(t - .95) * 7) * Math.cos((t - .95) * 22) : 1; c.translate(CX, cy); c.scale(pop, pop); c.translate(-CX, -cy);
      c.save(); c.globalAlpha = 1 - seg(t, .45, .65); c.fillStyle = BLUE; c.translate(0, -30 * seg(t, .45, .65)); COL.forEach((p) => c.fill(p)); c.fill(STUB); c.restore();
      poly(c, ROUND.map((p) => { const a = Math.atan2(p[1] - 190, p[0] - CX); return [lerp(p[0], CX + Math.cos(a) * R, k), lerp(p[1], cy + Math.sin(a) * R, k)]; }), mix(BLUE, GREEN, k));
      const tp = [[CX + 34, cy - 25], [CX - 36, cy + 3], [CX - 10, cy + 28]];
      PINS.forEach((p, i) => { const w = lerp(p[2] - p[0], 15, k), h = lerp(p[3] - p[1], 15, k), x = lerp((p[0] + p[2]) / 2, tp[i][0], k), y = lerp((p[1] + p[3]) / 2, tp[i][1], k); box(c, x - w / 2, y - h / 2, w, h, lerp(2, 7.4, k), '#fff'); });
      const l = seg(t, .85, 1.15); if (l > 0) { c.strokeStyle = '#fff'; c.lineWidth = 15; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(...tp[1]); const a = cl(l * 3), b = cl((l - .33) * 1.5); c.lineTo(lerp(tp[1][0], tp[2][0], a), lerp(tp[1][1], tp[2][1], a)); if (b) c.lineTo(lerp(tp[2][0], tp[0][0], b), lerp(tp[2][1], tp[0][1], b)); c.stroke(); }
      c.restore();
    } },
    // The GO arrow, shooting through. A canvas wider than its box shows more of the way.
    send: { v: [310, 260, 200, 190], draw(c, t) {
      const u = t % 1.1; c.save(); const i = back(seg(u, 0, .42), 1.3), o = inn(seg(u, .72, 1.1)); c.translate(410, 355); c.scale(1.35, 1.35); c.translate(-411, -356);
      arrow(c, -150 * (1 - i) + 170 * o, (1 - seg(u, 0, .4)) * 1.2 + o * 1.4, cl(seg(u, 0, .14)) * (1 - seg(u, .95, 1.1))); c.restore();
    } },
    // Two seconds: the plug comes in straight on, plugs into the glass, PAT and GO come out of it, the arrow last.
    open: { v: [-120, -120, 752, 752], len: 2.3, draw(c, s0) {
      const t = s0 * 1.1, a = out(seg(t, 0, .45)), b = io(seg(t, .45, .75)), h = inn(seg(t, .75, .93)), r = io(seg(t, 1.08, 1.45)), H = .93, p = 1 - r;
      const s = lerp(lerp(.3, 1.15, a) - b * .24 + h * 1.0, 1, r), hit = t > H ? Math.exp(-(t - H) * 14) * Math.sin((t - H) * 70) * 5 * p : 0;
      for (const q of [0, .09]) { const k = seg(t, H + q, H + q + .6); if (k > 0) ring(c, CX, CY + 45, 90 + out(k) * 230, (1 - k) * .5, 10 * (1 - k) + 1); }
      burst(c, t, 1.2); shoot(c, t, 1.68);
      plug(c, { y: lerp(lerp(320, CY + 50, a), CY, r) + hit, s, pin: p * (1 + .7 * h), depth: p, cord: 46 * p, pulse: t > .95 && t < 1.25 ? seg(t, .95, 1.22) : -1 });
    } },
  };
  return _moKit;
}

function _moPaint(cv, kind, t, dark) {
  const k = _moDraw()[kind], w = cv.clientWidth, h = cv.clientHeight, d = Math.min(window.devicePixelRatio || 1, 2);
  if (!k || !w || !h) return;
  const W = Math.round(w * d), H = Math.round(h * d);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const c = cv.getContext('2d'), [x, y, vw, vh] = k.v, s = Math.min(w / vw, h / vh) * d;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
  c.setTransform(s, 0, 0, s, W / 2 - (x + vw / 2) * s, H / 2 - (y + vh / 2) * s);
  k.draw(c, Math.max(0, t), dark);
}
// One clock for every picture on the page; it stops when there are none.
function _moStep(now) {
  _moFrame = 0;
  _moLive = _moLive.filter((a) => {
    if (!a.cv.isConnected) return false;
    try {
      const t = (now - a.start) / 1000, k = _moDraw()[a.kind];
      _moPaint(a.cv, a.kind, t, a.dark);
      if (_moSince[a.kind]) _moSince[a.kind].seen = now;
      if (k.len) return t < k.len;
      if (now - a.from < (Number(a.cv.getAttribute('data-max')) || MO_LOOP_MAX_MS)) return true;
      if (a.kind === 'send') _moPaint(a.cv, a.kind, .55, a.dark);   // at rest, not caught half way off
      return false;
    } catch (e) { console.error('An animation stopped (non-fatal).', e); return false; }
  });
  if (_moLive.length) _moFrame = requestAnimationFrame(_moStep);
}
function _moPlay(cv, kind, start, dark) {
  const now = performance.now();
  _moLive = _moLive.filter((a) => a.cv !== cv).concat([{ cv, kind, start: start === undefined ? now : start, from: now, dark: !!dark }]);
  if (!_moFrame) _moFrame = requestAnimationFrame(_moStep);
}

// ---- pictures inside a page ---------------------------------------------------------------------
// Pages are written as text and rewritten at will, so a picture starts itself: its box fades in
// (styles.css mo-in) and that beginning is heard here. Nothing looks for pictures otherwise.
function _moStarted(ev) {
  if (ev && ev.animationName === 'boot-wait') { _moBootWait(); return; }
  if (!ev || ev.animationName !== 'mo-in') return;
  const cv = ev.target && ev.target.querySelector ? ev.target.querySelector('canvas.mo-cv') : null;
  if (!cv) return;
  const kind = cv.getAttribute('data-mo'), s = _moSince[kind];
  _moPlay(cv, kind, kind === 'send' ? 0 : (s ? s.at + MO_WAIT_MS : undefined), cv.hasAttribute('data-dark') || _moDark());
}
// The words of a wait (`html`, as PATGo always had them) with the picture over them. Nothing for
// the first half second; a page redrawn meanwhile carries on where it was.
function moWaitHTML(html, kind) {
  if (!_moOn()) return html;
  const now = performance.now();
  let s = _moSince[kind];
  if (!s || now - s.seen > 1000) s = _moSince[kind] = { at: now, seen: now };
  s.seen = now;
  return `<div class="mo-wait is-${kind}" style="animation-delay:${Math.round(Math.max(0, s.at + MO_WAIT_MS - now))}ms"><canvas class="mo-cv" data-mo="${kind}" aria-hidden="true"></canvas>${html}</div>`;
}
// A small picture in place of an icon, on the dark cloud card or the menu's foot. '' = use the icon.
// `ms`: how long it goes round before it rests; on a pop-up somebody is reading, a few seconds.
function moPicHTML(kind, cls, ms) {
  if (!_moOn()) return '';
  return `<span class="mo-pic is-${kind}${cls ? ' ' + cls : ''}" aria-hidden="true"><canvas class="mo-cv" data-mo="${kind}" data-dark${ms ? ` data-max="${ms}"` : ''}></canvas></span>`;
}

// ---- the card -----------------------------------------------------------------------------------
// `kind` tick or send. In the middle on a phone or an upright tablet, and for an Engineer; in the corner
// beside the office's full menu, where one comes after another. False = not shown: the caller says it the plain way.
function moCard(kind, title, words) {
  if (!_moOn() || state.view === 'entry' || document.visibilityState === 'hidden') return false;
  if (typeof _tut !== 'undefined' && _tut) return false;
  if (document.querySelector('.bulk-sheet') || document.querySelector('.fail-sheet')) return false;   // a question is up
  document.querySelectorAll('body > .cloud-note').forEach((el) => el.remove());
  const el = document.createElement('div');
  el.className = 'cloud-note mo-card is-' + kind + (document.body.classList.contains('office-wide-on') && !document.body.classList.contains('office-rail-on') && !document.body.classList.contains('office-plain-on') ? ' mo-corner' : '');
  el.setAttribute('aria-hidden', 'true');   // spoken through the announcer, as every toast is (V120)
  el.innerHTML = `<canvas class="mo-cv"></canvas><div class="mo-words"><b>${escapeHTML(title)}</b>${words ? `<span>${escapeHTML(words)}</span>` : ''}</div>`;
  announce(words ? `${title}. ${words}` : title);
  document.body.appendChild(el);
  void el.offsetWidth;
  el.classList.add('is-on');
  const cv = el.querySelector('canvas');
  if (cv) _moPlay(cv, kind, undefined, true);
  setTimeout(() => { el.classList.remove('is-on'); setTimeout(() => el.remove(), 300); }, MO_CARD_MS);
  return true;
}

// ---- the opening ---------------------------------------------------------------------------------
// The first time PATGo is opened that day, and only when it opens on the Jobs list or Today (R123 3A:
// a day that began on a job has it at the next opening that doesn't). The first page (sign in, create an
// account) has it every time. boot.js calls it once, straight after the first draw.
function _moOpenKind() {
  if (!_moOn() || document.visibilityState === 'hidden' || windowGone()) return '';
  let last = null, again = false;
  try { last = localStorage.getItem(OPENED_KEY); } catch (e) { return ''; }
  try { again = sessionStorage.getItem('patgo-restart') === '1'; sessionStorage.removeItem('patgo-restart'); } catch (e) { /* no session store: as a fresh start */ }
  if (again) return '';
  // V225 (r6): the first page has it every time PATGo is opened, and it ends as that page's logo.
  if (startShows()) return 'first';
  if (last === todayISO()) return '';
  if (!state.onboardedV33Seen) return last || (state.sessions || []).length ? '' : 'first';
  if (HOME_VIEWS.indexOf(state.view) === -1 || state.migrationPrompt.show || state.saveFailure) return '';
  return 'day';
}
// Where the logo goes at the end: its place on the page, or nowhere (it grows a little and fades).
function _moOpenHome(kind) {
  const el = document.querySelector(kind === 'first' ? '.start-first .patgo-logo' : '.office-logo');
  const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  if (!r || !r.width || r.top < 0 || r.bottom > window.innerHeight) return null;
  if (kind === 'first') {
    // The page's logo is cropped close (icons.js, 432 x 314 from 50, 104); the drawing is the middle of 512 x 512.
    const u = r.width / 432;
    return { x: r.left + (256 - 50) * u, y: r.top + (256 - 104) * u, w: 512 * u };
  }
  return { x: r.left + r.height, y: r.top + r.height / 2, w: r.height * 2 };
}
function moOpening() {
  const kind = _moOpenKind();
  if (!kind) return false;
  try { localStorage.setItem(OPENED_KEY, todayISO()); } catch (e) { return false; }   // not kept: it would play every time
  const el = document.createElement('div');
  el.id = 'mo-open'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<div class="mo-open-bg"></div><canvas class="mo-cv"></canvas>';
  document.body.appendChild(el);
  const cv = el.querySelector('canvas'), bg = el.querySelector('.mo-open-bg');
  let t = 0, last = 0, gone = false, home, cap = 0;
  // V225: the first page's own logo waits for this one to land on it, or two are seen crossing.
  const own = kind === 'first' ? document.querySelector('.start-first .patgo-logo') : null;
  if (own) own.style.opacity = '0';
  const skip = () => end(true);
  const end = (soon) => {
    if (gone) return;
    gone = true; _moOpenEnd = null;
    if (own) own.style.opacity = '';
    clearTimeout(cap);
    document.removeEventListener('keydown', skip, true);
    el.classList.add('is-off');   // fades, and lets taps through
    setTimeout(() => { el.remove(); if (typeof updateTryLater === 'function') updateTryLater(); }, soon ? 140 : 260);
  };
  _moOpenEnd = end;
  el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); skip(); });   // the tap is the skip, never a button underneath
  document.addEventListener('keydown', skip, true);
  cap = setTimeout(() => end(true), MO_OPEN_CAP_MS);
  const step = (now) => {
    if (gone) return;
    try {
      // PATGo is still getting ready underneath: a frame it held up is not a frame lost.
      t += last ? Math.min((now - last) / 1000, .05) : 0; last = now;
      const { seg, io } = _moDraw(), out = seg(t, MO_OPEN_S, MO_OPEN_S + .55);
      _moPaint(cv, 'open', t, false);
      if (t >= MO_OPEN_S) {
        if (home === undefined) home = _moOpenHome(kind);
        const r = cv.getBoundingClientRect ? { w: cv.clientWidth, x: window.innerWidth / 2, y: (el.clientHeight || window.innerHeight) / 2 + (el.offsetTop || 0) } : null;
        if (home && r) {
          const k = io(out), z = 1 + (home.w * 752 / 512 / r.w - 1) * k;
          cv.style.transform = `translate(-50%, -50%) translate(${(home.x - r.x) * k}px, ${(home.y - r.y) * k}px) scale(${z})`;
          if (own && t >= MO_OPEN_S + .55) own.style.opacity = '';
          bg.style.opacity = String(1 - io(seg(out, .1, .9)));
          cv.style.opacity = String(1 - seg(t, MO_OPEN_S + .55, MO_OPEN_S + .75));
          if (t >= MO_OPEN_S + .75) { end(false); return; }
        } else { cv.style.transform = `translate(-50%, -50%) scale(${1 + .12 * out})`; end(false); return; }
      }
    } catch (e) { console.error('The opening stopped (non-fatal).', e); end(true); return; }
    requestAnimationFrame(step);
  };
  try { _moPaint(cv, 'open', 0, false); } catch (e) { end(true); return false; }
  requestAnimationFrame(step);
  return true;
}
function moOpeningOn() { return !!_moOpenEnd; }

// ---- the switch (Settings → Theme & Sound) ---------------------------------------------------------
function setMotion(on) {
  state.motionEnabled = !!on;
  save();
  render();
}

// ---- loaded --------------------------------------------------------------------------------------
// The words of a slow start (index.html .boot-wait) come in after half a second; the picture comes with
// them. ⚠ Nothing is drawn, measured or made before that: an ordinary start pays only for reading this file.
function _moBootWait() {
  const p = document.querySelector('.boot-wait');
  if (!p || !_moOn() || p.querySelector('canvas')) return;
  p.insertAdjacentHTML('afterbegin', '<canvas class="mo-cv" aria-hidden="true"></canvas>');
  _moPlay(p.querySelector('canvas'), 'read', undefined, _moDark());
}
try {
  document.addEventListener('animationstart', _moStarted, true);
  if (performance.now() > 1000) _moBootWait();   // so slow that the words are there already
} catch (e) { /* the words alone, as before */ }
