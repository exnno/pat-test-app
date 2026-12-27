/*!
 * PATGo PWA — finish.js (finishing a job, and the one job card)
 * V222 (December 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== V222: finishing a job, and the one job card ==============
// Round R125 (Peter, 26 Dec): "its actually quite complicated to lock a job at the moment but
// thats one of the key steps jobs need to say theyre done"; "use the jobs card that we've just
// said ... i dont see why this should deviate from that".
//
// "Finished" is what a person reads; `locked` / `lockedAt` is what is kept, as it always was.
// ⚠ Finishing stops NEW items only (session.js passClicked and the rest): items can still be
// corrected from the Overview, so nothing here may say that a finished job can't change.
//
// Needs, at run time only: session.js (_lockJob), clients.js (certNeedFinder), rules.js,
// sign.js, testers.js, instruments.js, combine.js, feedback.js (_openSheet).

// ---- the card -----------------------------------------------------------------------------
// One card for Jobs, Business and the 30 days in the cloud. The right-hand column holds the date
// and the business and never gives its place to a long name on the left (Peter, on c10-4).
// `title`, `client` and `date` come as they are kept; the rest is HTML already escaped.
function jobCardHTML(c) {
  const btns = (c.btns || []).filter(Boolean);
  return `
        <div class="session-card cloud-card job-card${c.cls ? ' ' + c.cls : ''}">
          <div class="session-info" ${c.open}>
            <div class="jc-top">
              <div class="jc-name"><div class="session-title cloud-title">${c.lead || ''}<span class="cloud-title-text">${escapeHTML(c.title)}</span></div>${c.client ? `<div class="jc-client">${escapeHTML(c.client)}</div>` : ''}</div>
              <div class="jc-right"><span class="cloud-date">${escapeHTML(formatDate(c.date))}</span>${c.biz || ''}</div>
            </div>
            <div class="jc-low${btns.length ? ' jc-b' + btns.length : ''}">
              <div class="session-meta jc-counts">${c.counts}</div>
              ${c.who || ''}
              ${c.state ? `<div class="jc-state">${c.state}</div>` : ''}
              ${c.extra || ''}
            </div>
          </div>
          ${btns.length ? `<div class="jc-btns">${btns.join('')}</div>` : ''}
        </div>`;
}
function jobCountsHTML(items, passes, fails, photos) {
  const out = [];
  if (Number.isFinite(items)) out.push(`<span>${items} item${items === 1 ? '' : 's'}</span>`);
  if (Number.isFinite(passes)) out.push(`<span class="pass-text">${passes} pass</span>`);
  if (fails) out.push(`<span class="fail-text">${fails} fail</span>`);
  if (photos) out.push(photos);
  return out.join(' ');
}
// Whose job it is, on a list of more than one person's. `says`: words in place of the name, HTML already escaped (V223).
function jobWhoHTML(name, you, left, says) {
  const n = String(name || 'Someone'), ini = n.split(/\s+/).filter(Boolean).map(x => x[0]).slice(0, 2).join('').toUpperCase();
  return `<div class="jc-who${you ? ' is-you' : ''}"><span class="jc-face" aria-hidden="true">${escapeHTML(ini)}</span><span>${says || escapeHTML(you ? 'You' : n) + (left ? ' (left)' : '')}</span></div>`;
}
// What the job has got to. `r` a list's row or a job's bits (settings-actions.js jobCertWords);
// `ask` { action, arg }: "needs certificate" is a button that asks what to do about it.
function jobStateHTML(r, office, ask) {
  if (!r || r.locked !== true) return '<span class="job-state">Not finished</span>';
  if (r.redo || r.combRedo) return `<span class="job-state is-need">${icon('check')} Finished, certificate to make again</span>`;
  if (r.certNo) return `<span class="job-state is-done">${icon('check')} Finished, ${escapeHTML(r.certNo)}</span>`;
  const w = jobCertWords(r, office), need = w === JOB_NEEDS_CERT;
  const inner = `${icon('check')} ${escapeHTML(w)}`;
  if (need && ask) return `<button type="button" class="job-state is-need" data-action="${ask.action}" data-arg="${escapeHTML(ask.arg)}">${inner}</button>`;
  return `<span class="job-state${need ? ' is-need' : w === 'Finished, certificate made' ? ' is-done' : ''}">${inner}</span>`;
}

// ---- "Finished, needs certificate", tapped --------------------------------------------------
// Peter, on c10: "need to find a way to mark doesnt need certificate easier too. not all jobs
// need them." `o`: { title, sub, make, none, site } — each a function, or absent where it can't be.
function certAskSheet(o) {
  const { sheet, backdrop, cleanup } = _openSheet(o.title);
  sheet.id = 'cert-ask';
  const row = (k, ic, head, sub) => `<button type="button" class="ask-row" data-ask="${k}">${icon(ic)}<span><b>${head}</b><span class="ask-sub">${sub}</span></span></button>`;
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <h3 class="bulk-sheet-title ask-title">${escapeHTML(o.title)}</h3>
    <p class="muted ask-lead">${escapeHTML(o.sub)}</p>
    <div class="sheet-scroll ask-rows">
      ${o.make ? row('make', 'file-text', 'Make the certificate', 'Opens it ready to check and send') : ''}
      ${o.none ? row('none', 'check', 'This job doesn’t need one', 'It stops asking for this job') : ''}
      ${o.site ? row('site', 'check', 'This site never needs one', 'For this job and every other one there') : ''}
    </div>
    <button type="button" class="btn-secondary" data-ask="close">Cancel</button>`;
  sheet.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-ask]') : null;
    if (!b) return;
    const k = b.dataset.ask;
    cleanup();
    if (k !== 'close' && typeof o[k] === 'function') o[k]();
  });
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
}
function certAskWords(on) { return `Finished${on ? ' ' + formatDate(String(on).slice(0, 10)) : ''}, needs a certificate`; }
function cardCertAsk(id) {
  const s = (state.sessions || []).find(x => x && x.id === id);
  if (!s) return;
  const p = splitSiteSnapshot(s.site), site = siteCertOffTarget(s);
  certAskSheet({ title: p.site || s.name || p.client || 'This job', sub: certAskWords(s.lockedAt),
    make: () => { produceReport(id).catch(() => {}); },
    none: jobCertNeedMay(s) ? () => jobNeedSet(id, false) : null,
    site: site ? () => siteCertOff(s, site) : null });
}
// This job needs a certificate, or doesn't (V200's answer, kept only when its site says otherwise).
function jobNeedSet(id, needed) {
  const s = (state.sessions || []).find(x => x && x.id === id);
  if (!s) return false;
  if (!jobCertNeedMay(s)) { showToast('This job is finished, so the office changes this.'); return false; }
  _jobNeedKeep(s, needed);
  save(); render();
  showToast(needed ? 'This job needs a certificate' : 'No certificate needed for this job');
  return true;
}
function _jobNeedKeep(s, needed) {
  const keep = certNeedToKeep(s, needed);
  if (keep) s.certNeed = keep; else delete s.certNeed;
  delete s.certNeedBy;
  if (typeof _invalidateSessionEncoding === 'function') _invalidateSessionEncoding(s);
}
// The saved site this job is at, when this person may say it never needs a certificate.
function siteCertOffTarget(sess) {
  const site = siteForSession(sess);
  if (!site || !jobCertNeedMay(sess)) return null;
  if (!site.shared) return site;
  return !site.waiting && typeof placesMayManage === 'function' && placesMayManage(site.shared) ? site : null;
}
function siteCertOff(sess, site) {
  const id = sess && sess.id;
  const done = () => {
    const s = (state.sessions || []).find(x => x && x.id === id);
    if (s && certNeedFinder()(s).need) _jobNeedKeep(s, false);   // it had said that it does need one
    save(); render();
    showToast(`${site.name} won’t ask for certificates`);
    return true;
  };
  if (!site.shared) {
    const mine = siteById(site.id);
    if (!mine) return Promise.resolve(false);
    mine.certNeed = 'no';
    return Promise.resolve(done());
  }
  const d = { kind: 's', name: site.name, det: {} };
  return _placesDetailsSend(site.shared, site.id, { d: { x: 'no' }, was: { x: site.certNeed || null } }, d).then((r) => {
    if (r === 'clash') { showToast('Someone changed this site just now. Try again.'); return placesRefresh().then(() => false); }
    if (r !== true) return false;
    return placesRefresh().then(done);
  });
}

// ---- finishing ------------------------------------------------------------------------------
// What the check says, one line each: { ok, head, sub, show }. Pure but for the stores it reads.
function finishChecks(sess) {
  const items = (sess.items || []).filter(Boolean), out = [];
  const seen = new Map();
  items.forEach(it => { const k = String(it.assetNo == null ? '' : it.assetNo).trim().toLowerCase(); if (k) seen.set(k, (seen.get(k) || 0) + 1); });
  const twice = Array.from(seen.values()).filter(n => n > 1).length;
  const runs = typeof combineRuns === 'function' ? combineRuns(items) : [];
  const range = runs.slice(0, 2).join(', ') + (runs.length > 2 ? ' and more' : '');
  out.push({ ok: !twice, head: `${items.length} item${items.length === 1 ? '' : 's'}`,
    sub: [range, twice ? `${twice} number${twice === 1 ? '' : 's'} used more than once` : 'none repeated'].filter(Boolean).join(', ') });
  const fails = items.filter(it => it.result === 'fail'), bare = fails.filter(it => !String(it.notes || '').trim()).length;
  if (fails.length) out.push({ ok: !bare, head: `${fails.length} fail${fails.length === 1 ? '' : 's'}`,
    sub: bare ? `${bare} ${bare === 1 ? 'has' : 'have'} no reason yet` : 'Each has its reason', show: bare ? 'fails' : '' });
  let gaps = { n: 0, items: 0, lines: [] };
  try { if (typeof rulesJobGaps === 'function') gaps = rulesJobGaps(rulesForJob(sess), sess); } catch (e) { /* the rules never stop a job */ }
  if (gaps.n) out.push({ ok: false, head: 'Missing from this job', sub: gaps.lines.join('. '), show: 'gaps' });
  const inst = typeof instrumentForSession === 'function' ? instrumentForSession(sess) : null;
  const name = inst ? [inst.make, inst.model].filter(Boolean).join(' ') || inst.name || '' : '';
  const cal = inst && typeof calibrationStatusFor === 'function' ? calibrationStatusFor(inst) : null;
  const words = !cal ? 'no calibration date saved' : cal.status === 'overdue' ? 'calibration overdue' : cal.status === 'soon' ? `calibration due in ${cal.days} day${cal.days === 1 ? '' : 's'}` : 'in calibration';
  out.push({ ok: !!name && !!cal && cal.status !== 'overdue', head: 'Tester', sub: name ? `${name}, ${words}` : 'None saved for this job' });
  return out;
}
// Whether the check asks about a certificate: not where nobody makes them, one is already made,
// or the answer isn't this person's.
function finishAsksCert(sess) {
  if (sess.certNo || reportAtMs(sess) !== null || !jobCertNeedMay(sess)) return false;
  const a = certNeedFinder()(sess);
  return !(a.off && !a.own && !a.place);
}
// ⚠ The sheet has a box to type in: it never calls render() while it is up (MAP rule 3).
function finishOpen(id) {
  const s = (state.sessions || []).find(x => x && x.id === id);
  if (!s || s.locked || !(s.items || []).length) return;
  const p = splitSiteSnapshot(s.site), checks = finishChecks(s), asks = finishAsksCert(s);
  const need = asks && certNeedFinder()(s).need, office = typeof businessCertHidden === 'function' && businessCertHidden(s);
  const show = checks.find(c => c.show), note = String(s.notes || '');
  const { sheet, backdrop, cleanup } = _openSheet('Finish this job');
  sheet.id = 'finish-sheet';
  const place = [p.site || s.name, p.client].filter(Boolean).join(', ');
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <h3 class="bulk-sheet-title ask-title">Finish this job?</h3>
    <p class="muted ask-lead">${escapeHTML(place)}</p>
    <div class="sheet-scroll">
      <ul class="fin-checks">${checks.map(c => `<li class="${c.ok ? 'is-ok' : 'is-look'}">${c.ok ? icon('check') : '<span class="fin-mark" role="img" aria-label="Look at this">!</span>'}<span><b>${escapeHTML(c.head)}</b><span class="ask-sub">${escapeHTML(c.sub)}</span></span></li>`).join('')}</ul>
      ${asks ? `<div class="fin-cert">
        <label class="fin-need"><span><b>Needs a certificate</b><span class="ask-sub">${office ? 'The office makes it once you finish' : 'Switch off if this job doesn’t'}</span></span>
          <span class="toggle-switch"><input type="checkbox" id="fin-need"${need ? ' checked' : ''}><span class="toggle-slider"></span></span></label>
        <div class="fin-note" id="fin-note-row"${need ? '' : ' hidden'}>
          <button type="button" class="link-btn" id="fin-note-open"${note ? ' hidden' : ''}>Add a note to print on it</button>
          <div id="fin-note-box"${note ? '' : ' hidden'}><label class="label" for="fin-note">Printed on the certificate</label>
          <textarea class="textarea" id="fin-note" rows="3" placeholder="e.g. No access to the plant room">${escapeHTML(note)}</textarea></div>
        </div></div>` : ''}
      <p class="muted fin-say">No more items can be added once it’s finished. You can still correct one, or reopen the job.</p>
    </div>
    <div class="sheet-pin fin-btns">
      <button type="button" class="btn-primary" id="fin-go">Finish job</button>
      ${show ? `<button type="button" class="btn-secondary" id="fin-show">${show.show === 'gaps' ? 'Show what’s missing' : 'See the fails'}</button>` : ''}
      <button type="button" class="btn-tertiary" id="fin-no">Not yet</button>
    </div>`;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  const el = (k) => document.getElementById(k);
  const tick = el('fin-need'), box = el('fin-note');
  const keep = () => {   // what was typed here is the job's, whichever way the sheet is left
    const j = (state.sessions || []).find(x => x && x.id === id);
    if (j && box && box.value !== String(j.notes || '')) saveSessionNotes(id, box.value);
  };
  if (tick) tick.addEventListener('change', () => { el('fin-note-row').hidden = !tick.checked; });
  if (box) { box.addEventListener('change', keep); el('fin-note-open').addEventListener('click', () => { el('fin-note-open').hidden = true; el('fin-note-box').hidden = false; box.focus(); }); }
  el('fin-no').addEventListener('click', () => { keep(); cleanup(); });
  if (show) el('fin-show').addEventListener('click', () => {
    keep(); cleanup();
    if (show.show === 'gaps') { rulesShow(id); return; }
    if (state.activeId !== id) openSession(id);
    setView('overview'); state.searchQuery = ''; state.showMissingOnly = false; state.showFailsOnly = true; render();
  });
  el('fin-go').addEventListener('click', () => {
    keep();
    const want = tick ? tick.checked : null;
    cleanup();
    finishGo(id, want);
  });
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
}
// The rules' question was on the sheet; the signature's (V182) is still its own.
function finishGo(id, need) {
  const s = (state.sessions || []).find(x => x && x.id === id);
  if (!s || s.locked) return false;
  if (typeof need === 'boolean' && jobCertNeedMay(s) && certNeedFinder()(s).need !== need) { _jobNeedKeep(s, need); save(); }
  const go = () => {
    const j = (state.sessions || []).find(x => x && x.id === id);
    const office = !!j && typeof businessCertHidden === 'function' && businessCertHidden(j) && certNeedFinder()(j).none !== 'said';
    if (_lockJob(id, office ? 'The office makes its certificate.' : '')) render();
  };
  if (typeof signLockAsk === 'function' && signLockAsk(s, go)) return true;
  go();
  return true;
}

// ---- a finished job, on its Overview ----------------------------------------------------------
function finishedWhen(iso) {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms), t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const p = (n) => String(n).padStart(2, '0'), day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  return (day === todayISO() ? 'Today' : formatDate(day)) + ' at ' + t;
}
function finishedBoxHTML(sess) {
  if (!sess || !sess.locked || state.selectionMode) return '';
  const office = typeof businessCertHidden === 'function' && businessCertHidden(sess), on = !!state.reportSettings.enabled && !office;
  const me = typeof _syncCurrentUserId === 'function' ? (_syncCurrentUserId() || '') : '';
  const a = certNeedFinder()(sess), byLine = certMadeLineText(sess, me), comb = typeof combineJobText === 'function' ? combineJobText(sess) : '';
  const made = !!sess.certNo || !!byLine || reportAtMs(sess) !== null, redo = made && (jobCorrectedSinceCertificate(sess) || jobRelockedSinceCertificate(sess));
  const say = [], btns = [];
  if (redo) say.push(`${jobCorrectedSinceCertificate(sess) ? 'Corrected' : 'Reopened'} since its certificate was made. Make it again.`);
  else if (byLine) say.push(byLine);
  else if (sess.certNo) say.push(`Certificate ${sess.certNo}`);
  else if (made) say.push('Certificate made');
  if (comb) say.push(comb);
  if (!made && !comb && combinedAtMs(sess) === null) {
    const by = a.own && sess.certNeedBy && typeof sess.certNeedBy === 'object' ? String(sess.certNeedBy.name || '') : '';
    if (a.none === 'said') say.push(`No certificate needed${by ? `, set by ${by}` : ''}`);
    else if (office) say.push('The office makes its certificate');
  }
  const signed = typeof signOnJob === 'function' && signOnJob(sess) ? signLineText(sess, businessOfJob(sess)) : '';
  if (signed) say.push(signed);
  if (on) {
    const again = made || comb;
    const no = !again && a.none === 'said';
    btns.push(`<button type="button" class="${redo || (!again && !no) ? 'btn-primary' : 'btn-secondary'}" id="produce-report-btn" data-action="produce-report" data-arg="${escapeHTML(sess.id)}">${redo ? 'Make the certificate again' : made ? 'Open the certificate' : no ? 'Make one anyway' : 'Make certificate'}</button>`);
    if (!again && !no && !a.off && jobCertNeedMay(sess)) btns.push(`<button type="button" class="btn-secondary" id="finish-need" data-action="finish-need" data-arg="${escapeHTML(sess.id)}">Doesn’t need a certificate</button>`);
  }
  return `<section class="fin-box${redo ? ' is-redo' : ''}" id="finished-box" aria-label="Finished">
      <div class="fin-top">${icon('check')}<div class="fin-words"><b>Finished</b>${finishedWhen(sess.lockedAt) ? `<span>${escapeHTML(finishedWhen(sess.lockedAt))}</span>` : ''}</div>
        <button type="button" class="fin-reopen" id="finish-reopen" data-action="unlock-session">Reopen</button></div>
      ${say.map(w => `<p class="fin-line">${escapeHTML(w)}</p>`).join('')}
      ${btns.join('')}
    </section>`;
}

// ---- the lines above the jobs -------------------------------------------------------------------
// One at a time, the rest behind "2 more" (r2). `list`: each notice's own HTML, worst first.
function noticesHTML(list) {
  const all = (list || []).filter(x => String(x || '').trim());
  if (all.length < 2) return all.join('');
  const open = state.noticesOpen === true || (typeof _tut !== 'undefined' && !!_tut), n = all.length - 1;
  return `<div class="notices${open ? ' is-open' : ''}" id="notices">${open ? all.join('') : all[0]}<button type="button" class="notices-more" id="notices-more" data-action="notices-more" aria-expanded="${open ? 'true' : 'false'}">${open ? 'Show less' : `${n} more notice${n === 1 ? '' : 's'}`} ${icon(open ? 'chevron-up' : 'chevron-down')}</button></div>`;
}

// ---- the Overview's top bar -----------------------------------------------------------------------
// The job's name moves into the bar once it has scrolled past it (x4). Watched, never measured.
let _ovEye = null;
function ovBarWatch() {
  if (_ovEye) { _ovEye.disconnect(); _ovEye = null; }
  if (state.view !== 'overview' || typeof IntersectionObserver !== 'function') return;
  const name = document.getElementById('screen-title'), bar = document.getElementById('ov-bar');
  if (!name || !bar || !name.classList.contains('ov-name')) return;
  _ovEye = new IntersectionObserver((seen) => {
    const e = seen[seen.length - 1];
    bar.classList.toggle('is-past', !e.isIntersecting && e.boundingClientRect.top < 120);
  }, { rootMargin: '-56px 0px 0px 0px' });
  _ovEye.observe(name);
}

// ---- the icons on a card in the Business tab --------------------------------------------------------
// Your own job on this device: exactly what its card on the Testing tab does. Anything else is read
// from the cloud first (the job opens), and then does what was tapped, by that job's own rules.
function cloudCardGo(what, key) {
  const row = cloudJobsModel().byId.get(String(key));
  if (!row) return;
  if (row.mine && row.onPhone) {
    const s = (state.sessions || []).find(x => x && String(x.id) === String(row.id));
    if (s && what === 'cert') { produceReport(s.id).catch(() => {}); return; }
    if (s && what === 'share') { shareOrDownloadCSV(s); return; }
    if (s && what === 'need') { jobNeedSet(s.id, false); return; }
    if (s && what === 'bin') { ACTIONS['delete-session'](s.id, null, { stopPropagation() {} }); return; }
  }
  if (what === 'cert' && !row.locked) {
    const who = row.who && !row.who.you ? row.who.name : '';
    openInfoSheet({ title: 'Not finished yet', message: `${who ? who + ' is' : 'You’re'} still working on this job. Its certificate can be made once it’s finished.` });
    return;
  }
  cloudLookOpen(key);
  if (state.cloudLook) { state.cloudLook.then = what; if (!state.cloudLook.loading) cloudLookThen(state.cloudLook); }
}
function cloudCardAsk(key) {
  const m = cloudJobsModel(), row = m.byId.get(String(key));
  if (!row) return;
  const org = row.org || (m.scope === 'mine' ? '' : m.scope);
  const site = org && typeof placesOn === 'function' && placesOn(org) && placesMayManage(org) ? placesFind(org, row.client || '', row.title || '').site : null;
  certAskSheet({ title: row.title, sub: certAskWords(row.lk || ''), make: () => cloudCardGo('cert', key), none: () => cloudCardGo('need', key),
    site: site && !site.waiting ? () => _placesDetailsSend(org, site.id, { d: { x: 'no' }, was: { x: site.certNeed || null } }, { kind: 's', name: site.name, det: {} })
      .then((r) => { if (r === true) { showToast(`${site.name} won’t ask for certificates`); return placesRefresh(); } if (r === 'clash') showToast('Someone changed this site just now. Try again.'); return false; }) : null });
}
// The job has been read: do what was tapped on its card, once.
function cloudLookThen(look) {
  const what = look && look.then;
  if (!what || look.loading) return;
  look.then = '';
  if (!look.doc) return;   // couldn't be read: the job says why
  if (what === 'share') { cloudLookShare(); return; }
  if (what === 'bin') {
    const b = cloudLookBinState(look);
    if (b.can) cloudLookDelete(); else showToast(b.why || 'Only the business owner can delete this job.');
    return;
  }
  const fx = cloudLookFixState(look);
  if (!fx.can) { showToast(fx.why || 'Only the Owner, a Team leader or the Office can do this.'); return; }
  if (what === 'cert') cloudLookCert();
  else if (what === 'need') cloudLookNeedTap();
}
// The CSV of a job read from the cloud. Nothing is marked as exported: it isn't this device's job.
function cloudLookShare() {
  const look = state.cloudLook;
  if (!look || !look.doc || look.loading) return Promise.resolve(false);
  return shareOrDownloadCSV(Object.assign({}, look.doc, { items: Array.isArray(look.doc.items) ? look.doc.items : [] }));
}
