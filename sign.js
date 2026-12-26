// ============== PATGo PWA — V182 — Signed by the engineer who tested ==============
// (c) 2026 Peter Birchley. All rights reserved.
//
// sign.js (roadmap Stage 16, O15 part 5, R82 3C; R91 — Peter, 19 Dec: 1A 2B 3A 4A 5B 6A 7B).
//
// OPTIONAL subsystem (MAP rule 6): every caller is typeof-guarded and nothing here can
// stop the app starting. Without it every certificate prints the business's signature — V181.
//
//   1A  a switch per business, off to start, with its certificate settings (signBy, set by
//       its Owner or Office). A business of one never sees it.
//   2B  no signature from the engineer → the business's prints, as before.
//   3A  drawn or uploaded once on Settings → Engineer & Tester. It follows the account.
//       Nobody else can add or change it: it lives in the person's own records.
//   4A  asked for at lock when there isn't one; "Lock without it" always works.
//   5B  it prints whatever engineer name the job carries.
//   6A  jobs already locked are never signed for anyone: unlock and lock again to sign.
//   7B  an office correction leaves it, and prints nothing about it.
//
// THE COPY IS MADE AT LOCK (signFreeze, beside instruments.js testerFreeze) into the job:
// `sig` {img, at}. The office's certificate is made from the job alone, and changing or
// removing the signature later never alters a job already signed.
// ⚠ Read only while the job is LOCKED (signatureForCert): a job opened up again is not
//   signed until it is locked again, and each lock copies afresh or takes the old one off.
// ⚠ A picture in every job: kept to thin ink on nothing, SIGN_MAX_CHARS at most. The
//   database refuses a bigger one, and one refused row stops a whole batch.

const SIGN_OUT_W = 420, SIGN_OUT_H = 124;   // 3 × the certificate's box, roughly
const SIGN_MAX_CHARS = 12000;
const _SIGN_WORK_MAX = 900;                 // the side an uploaded photo is read at

// ---- which businesses ask for it -------------------------------------------------------
function signLoad() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(SIGN_KEY) || 'null'); } catch (e) { raw = null; }
  const ok = raw && typeof raw === 'object' && !Array.isArray(raw);
  return { u: ok && typeof raw.u === 'string' ? raw.u : '',
    orgs: ok && Array.isArray(raw.orgs) ? raw.orgs.filter(businessValidId) : [],
    off: ok && Array.isArray(raw.off) ? raw.off.filter(businessValidId) : [] };   // V217
}
function _signSave(rec) {
  try { localStorage.setItem(SIGN_KEY, JSON.stringify(rec)); return true; } catch (e) { return false; }
}
// Does this business have its engineers sign? Its own Owner / Office on this phone go by
// the setting in front of them, which may not have been sent yet.
function signOn(org) {
  const b = org ? businessList().find(x => x.id === org) : null;
  if (!b || !(b.n > 1)) return false;
  const main = businessDefault();
  if (main && main.id === b.id && _bizCertEditor(b)) return (state.reportSettings || {}).signBy === 'engineer';
  const rec = signLoad();
  return rec.u === businessLoad().u && rec.orgs.indexOf(b.id) !== -1;
}
function signOnJob(sess) {
  if (!sess || typeof businessOfJob !== 'function' || sess[DEMO_SESSION_FLAG] || (typeof _tut !== 'undefined' && _tut)) return false;
  return signOn(businessOfJob(sess));
}
function _signName(sess) {
  const b = businessList().find(x => x.id === businessOfJob(sess));
  return b ? businessLabel(b) : 'the business';
}
// With the businesses (business.js businessRead). No V182 SQL, or a failed read, changes nothing.
function signRead(c, uid) {
  if (!uid || uid !== businessLoad().u) return Promise.resolve(false);
  return Promise.resolve(c.rpc('business_signing')).then((res) => {
    if (!res || res.error || !Array.isArray(res.data)) return false;
    const orgs = res.data.filter(businessValidId);
    const old = signLoad();
    if (old.u === uid && JSON.stringify(old.orgs) === JSON.stringify(orgs)) return false;
    _signSave({ u: uid, orgs, off: old.u === uid ? old.off : [] });
    if (state.view === 'overview' && typeof _syncRepaintApp === 'function') _syncRepaintApp();
    return true;
  });
}

// V217: which businesses this person helps run make no certificates (PDF reports off), so their
// jobs aren't said to need one. Asked only where this device doesn't hold the settings itself:
// a Team leader's business, or one that isn't the main one. No V217 SQL changes nothing.
function _signOffAsks() {
  const main = businessDefault();
  return businessList().filter(b => b.n > 1 && CLOUD_SCOPE_ROLES.indexOf(b.role) !== -1 && !(main && main.id === b.id && _bizCertEditor(b)));
}
function signCertsOff(org) {
  const rec = signLoad();
  return rec.u === businessLoad().u && rec.off.indexOf(org) !== -1;
}
function signOffRead(c, uid) {
  if (!uid || uid !== businessLoad().u || !_signOffAsks().length) return Promise.resolve(false);
  return Promise.resolve(c.rpc('business_certs_off')).then((res) => {
    if (!res || res.error || !Array.isArray(res.data) || uid !== businessLoad().u) return false;
    const off = res.data.filter(businessValidId), old = signLoad(), mine = old.u === uid;
    if (mine && JSON.stringify(old.off) === JSON.stringify(off)) return false;
    _signSave({ u: uid, orgs: mine ? old.orgs : [], off });
    if (typeof _syncRepaintApp === 'function') _syncRepaintApp();
    return true;
  });
}

// ---- the copy in a job -------------------------------------------------------------------
function signatureOfJob(doc) {
  const s = doc && doc.sig;
  return (s && typeof s === 'object' && !Array.isArray(s)) ? safePicture(s.img) : '';
}
// Every lock: the signature as it is now, or none. Beside testerFreeze, at each place a
// person locks a job. Never for a job locked by a departure (business.js _bizDepSettle).
function signFreeze(sess, when) {
  if (!sess) return false;
  const img = signOnJob(sess) ? safePicture(state.mySignature) : '';
  if (!img) { delete sess.sig; return false; }
  sess.sig = { img, at: String(when || new Date().toISOString()) };
  return true;
}
// What the certificate prints (report.js). rs: the settings it is being made with.
function signatureForCert(sess, rs) {
  const theirs = (rs && typeof rs.signature === 'string') ? rs.signature : '';
  if (!rs || rs.signBy !== 'engineer' || !sess) return theirs;
  if (sess.locked) return signatureOfJob(sess) || theirs;
  // Not locked: it is this phone's own job, made here before its engineer locked it.
  return (signOnJob(sess) && safePicture(state.mySignature)) || theirs;
}

// ---- asked for at lock (4A) ----------------------------------------------------------------
function signLockNeeds(sess) { return signOnJob(sess) && !safePicture(state.mySignature); }
// True: the question is up, and `go` locks the job when it is answered.
function signLockAsk(sess, go) {
  if (!signLockNeeds(sess)) return false;
  const name = _signName(sess);
  openChoiceSheet({
    title: 'Add your signature?',
    message: `${name} has the engineer who tested sign its certificates. Draw yours once and it goes on every job you lock. Without it, ${name}’s own signature is used. The job isn’t locked yet.`,
    choices: [
      { label: 'Add my signature', style: 'primary', onPick: () => signPadOpen(go) },
      { label: 'Lock without it', style: 'secondary', onPick: go },
    ],
    cancelLabel: 'Cancel',
  });
  return true;
}

// ---- drawing it ------------------------------------------------------------------------------
// The certificate's own pad (render-core.js), for the person: state.signaturePadFor 'mine'.
let _signGo = null;   // what waits for the signature: the lock (V183: or a combined certificate)
let _signNo = '';     // …and what to say if it's cancelled
// Engineer & Tester holds a name being typed: a repaint puts it back, still unsaved.
function _signRender() {
  const was = document.getElementById('settings-engineer');
  const typed = was ? was.value : null;
  render();
  const now = typed === null ? null : document.getElementById('settings-engineer');
  if (now && now.value !== typed) now.value = typed;
}
function signPadOpen(go, cancelled) {
  _signGo = typeof go === 'function' ? go : null;
  _signNo = cancelled || 'The job isn’t locked yet';
  state.signatureError = '';
  state.signaturePadFor = 'mine';
  state.signaturePadOpen = true;
  state.signaturePadHasInk = false;
  _signRender();
}
function _signPadShut() {
  state.signaturePadOpen = false;
  state.signaturePadHasInk = false;
  state.signaturePadFor = '';
  const go = _signGo;
  _signGo = null;
  return go;
}
function signPadCancel() {
  const go = _signPadShut();
  _signRender();
  if (go) showToast(_signNo);
}
function signPadSave(canvas) {
  const img = signFromSource(canvas, canvas.width, canvas.height);
  if (!img || !_signKeep(img)) { showToast(state.signatureError || 'Sign in the box first'); return; }
  const go = _signPadShut();
  _signRender();
  if (go) go(); else showToast('Signature saved');
}
function signRemove() {
  openConfirmSheet({
    title: 'Remove your signature?',
    message: 'Jobs you lock from now on won’t carry it. Jobs already locked keep the one they have.',
    confirmLabel: 'Remove', danger: true,
    onConfirm: () => { _signKeep(''); _signRender(); },
  });
}
function signUpload(file) {
  state.signatureError = '';
  if (!file) return;
  const no = (why) => { state.signatureError = why; _signRender(); };
  if (!/^image\/(png|jpeg)$/.test(file.type)) { no('Please choose a PNG or JPEG picture.'); return; }
  const reader = new FileReader();
  reader.onload = (e) => {
    const pic = new Image();
    pic.onload = () => {
      const img = signFromSource(pic, pic.width, pic.height);
      if (img && _signKeep(img)) { _signRender(); showToast('Signature saved'); return; }
      no(state.signatureError || 'Couldn’t find a signature in that picture. Sign in dark pen on plain white paper, and take the photo close up.');
    };
    pic.onerror = () => no('Couldn’t read that picture.');
    pic.src = e.target.result;
  };
  reader.onerror = () => no('Couldn’t read that file.');
  reader.readAsDataURL(file);
}
// Kept at once (no Save to tap), and sent with the next sync.
function _signKeep(img) {
  try { localStorage.setItem(MY_SIGNATURE_KEY, img); }
  catch (e) { state.signatureError = 'This device is full, so the signature couldn’t be saved.'; return false; }
  state.mySignature = img;
  state.signatureError = '';
  if (typeof syncNoteSave === 'function') { try { syncNoteSave(); } catch (e) { console.error('Sync trigger failed (non-fatal).', e); } }
  return true;
}

// ---- from a drawing or a photo to thin ink -----------------------------------------------------
// The paper's brightness: what most of an opaque picture is. null = see-through (drawn).
function signPaper(d) {
  const n = d.length / 4, hist = new Array(256).fill(0);
  let clear = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) clear++;
    else hist[_signLum(d, i)]++;
  }
  if (!n || clear > n * 0.05) return null;
  let seen = 0;
  for (let v = 255; v >= 0; v--) { seen += hist[v]; if (seen >= n * 0.3) return v; }
  return 0;
}
function _signLum(d, i) { return Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); }
// Rewrites d as one dark ink over nothing, in four strengths (which is what keeps the
// file small). Returns where the ink is, or null: none, or too much to be a signature.
function signInk(d, w, h, paper) {
  const white = paper === null ? 255 : paper;
  let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const dark = Math.max(0, Math.min(1, (white - 35 - _signLum(d, i)) / 70));
      const a = Math.round(dark * (d[i + 3] / 255) * 3) * 85;
      d[i] = d[i + 1] = d[i + 2] = a ? 17 : 0;
      d[i + 3] = a;
      if (a >= 170) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
  }
  if (n < 30 || n > w * h * 0.35) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
// '' when there is no signature in it.
function signFromSource(src, w, h) {
  try {
    const make = (cw, ch) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; return c; };
    const k = Math.min(1, _SIGN_WORK_MAX / Math.max(w, h));
    const work = make(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
    const wx = work.getContext('2d');
    wx.drawImage(src, 0, 0, work.width, work.height);
    const px = wx.getImageData(0, 0, work.width, work.height);
    const at = signInk(px.data, work.width, work.height, signPaper(px.data));
    if (!at) return '';
    wx.putImageData(px, 0, 0);
    let s = Math.min(1, SIGN_OUT_W / at.w, SIGN_OUT_H / at.h);
    for (let go = 0; go < 8; go++, s *= 0.8) {
      const out = make(Math.max(1, Math.round(at.w * s)), Math.max(1, Math.round(at.h * s)));
      const ox = out.getContext('2d');
      ox.drawImage(work, at.x, at.y, at.w, at.h, 0, 0, out.width, out.height);
      const op = ox.getImageData(0, 0, out.width, out.height);
      signInk(op.data, out.width, out.height, null);
      ox.putImageData(op, 0, 0);
      const img = safePicture(out.toDataURL('image/png'));
      if (img && img.length <= SIGN_MAX_CHARS) return img;
    }
  } catch (e) { console.error('Signature not read (non-fatal).', e); }
  return '';
}

// ---- where it shows ------------------------------------------------------------------------------
// Settings → Engineer & Tester: only for someone a business asks, or who has one.
function signSettingsHTML() {
  if (typeof _tut !== 'undefined' && _tut) return '';
  const asks = (typeof businessList === 'function' ? businessList() : []).filter(b => b.role !== 'office' && signOn(b.id)).map(b => businessLabel(b));
  const img = safePicture(state.mySignature);
  if (!asks.length && !img) return '';
  const who = asks.length ? `Certificates for ${asks.join(' and ')} are signed by the engineer who tested. ` : '';
  return `
      <div class="settings-section" id="my-signature">
        <h2 class="h2">Your signature</h2>
        <p class="muted">${escapeHTML(who)}Yours is copied into each job when you lock it. Only you can add or change it, and a change never alters jobs already locked.</p>
        ${img ? `<div class="report-sig-preview"><img src="${escapeHTML(img)}" alt="Your signature" style="max-width:200px;max-height:70px;display:block;margin:8px 0;border-radius:6px;background:#fff;padding:4px"></div>` : ''}
        <div class="btn-row">
          <button class="preset-action-btn" id="my-sign-draw" data-action="sign-draw">${icon('signature')} ${img ? 'Draw again' : 'Draw signature'}</button>
          <button class="preset-action-btn" id="my-sign-upload" data-action="sign-upload">${icon('upload')} Upload picture</button>
        </div>
        ${img ? `<button class="preset-action-btn preset-action-danger" id="my-sign-remove" data-action="sign-remove" style="margin-top:8px">${icon('trash-2')} Remove signature</button>` : ''}
        ${state.signatureError ? `<p class="pm-note pm-error" id="my-sign-error" role="status">${escapeHTML(state.signatureError)}</p>` : ''}
        <input type="file" id="my-signature-file" data-change-action="my-signature-file" accept="image/png,image/jpeg" style="display:none">
      </div>`;
}
// Company & Branding → Signature: the switch (1A). '' unless the main business is a team's.
function signSwitchMay() {
  if (typeof businessDefault !== 'function') return false;
  const b = businessDefault();
  return !!b && !!_bizUid() && b.n > 1 && _bizCertEditor(b);
}
function signSetBy(on) {
  if (!signSwitchMay()) return;
  captureReportTextInputs();
  if (on) state.reportSettings.signBy = 'engineer'; else delete state.reportSettings.signBy;
  saveReportSettings();
  render();
}
// One line on a locked job: whose signature its certificate carries.
function signLineText(doc, org) {
  if (!doc || !doc.locked || !signOn(org)) return '';
  return signatureOfJob(doc) ? 'Signed by the engineer' : 'Not signed by the engineer. The business’s signature is used.';
}
function signOverviewHTML(sess) {
  if (!sess || state.selectionMode || !signOnJob(sess)) return '';
  const w = signLineText(sess, businessOfJob(sess));
  return w ? `<p class="muted cert-made-line" id="sign-line">${icon('signature')} ${escapeHTML(w)}</p>` : '';
}
