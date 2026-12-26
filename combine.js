// ============== PATGo PWA — V183 — The combined certificate ==============
// (c) 2026 Peter Birchley. All rights reserved.
//
// combine.js (roadmap Stage 16, R4; R92 — Peter, 19 Dec: 0A 1A 2A 3B 4A 5A 6A 7B 8B, 9A 10A 11A).
//
// OPTIONAL subsystem (MAP rule 6): every caller is typeof-guarded and nothing here can stop
// the app starting. Without it, ordinary certificates only — V182.
//
//   1A  the Owner, a Team leader or the Office, in a business of more than one.
//   2A  jobs for the same client and site, all locked: open one in the Cloud tab, tick the rest.
//   3B  one list in asset number order; engineers and equipment once, at the top.
//   4A  its own number from the business's series; a job keeps its own certificate's.
//   5A  remembered: the same jobs are always the same certificate and number.
//   6A  tested from the first date to the last; the retest from the first.
//   7B  signed once, by the business's signature or the maker's own (9A).
//   8B  the same asset number twice stops it, and says which items.
//   10A each engineer's every run of asset numbers ("100 to 148, 650 to 667, 702").
//
// Needs a signal: the cloud checks the jobs, numbers it and answers with the jobs it checked,
// in one step (supabase/v183-combined-certificates.sql combine_save) — so what is printed is
// what was checked. Nothing of them is kept on this phone; they go when the preview closes.
// The preview, photos, remedial pages and footer are report.js's own: the jobs are put
// together as one job-shaped thing (combineMerge, `combo`) and buildReportDoc hands it here.

const COMBINE_MAX = 40;        // jobs on one certificate (the database's limit too)
const COMBINE_RUNS_MAX = 12;   // more runs than this: the full list goes on the last page
const COMBINE_TAIL = 4;        // register rows kept with a signature that would sit alone

// ---- asset numbers ---------------------------------------------------------------------
function _combineTxt(v) { return (typeof v === 'string' || typeof v === 'number') ? String(v).trim().replace(/\s+/g, ' ') : ''; }
// "PAT-0104" → the letters before, the number, its digits. No digits at the end: n null.
function combineAsset(v) {
  const raw = _combineTxt(v);
  const m = /^(.*?)(\d{1,15})$/.exec(raw);
  return m ? { raw, pre: m[1].toLowerCase(), n: Number(m[2]), len: m[2].length } : { raw, pre: raw.toLowerCase(), n: null, len: 0 };
}
function combineOrder(a, b) {
  if (!a.raw !== !b.raw) return a.raw ? -1 : 1;          // no number: last
  if (a.pre !== b.pre) return a.pre < b.pre ? -1 : 1;
  if (a.n !== b.n) return (a.n === null ? -1 : a.n) - (b.n === null ? -1 : b.n);
  return a.len - b.len;
}
// Does b come straight after a? "099" → "100" and "99" → "100" do; "0100" → "101" doesn't.
function _combineNext(a, b) {
  return a.n !== null && b.n !== null && a.pre === b.pre && b.n === a.n + 1
    && (a.len === b.len || (String(a.n).length === a.len && String(b.n).length === b.len));
}
// Runs of the given items: never over a number that isn't among them, so a gap — tested by
// someone else, or by nobody — always shows. Items with no number are named one by one.
function combineRuns(items) {
  const list = items.map(it => ({ a: combineAsset(it.assetNo), it })).sort((x, y) => combineOrder(x.a, y.a));
  const out = [];
  let from = null, to = null;
  const end = () => { if (from) out.push(from === to ? from.raw : `${from.raw} to ${to.raw}`); from = to = null; };
  for (const { a, it } of list) {
    if (!a.raw) { end(); out.push(`${_combineTxt(it.itemType) || 'Item'} (no number)`); continue; }
    if (to && _combineNext(to, a)) { to = a; continue; }
    end(); from = to = a;
  }
  end();
  return out;
}
// 8B: every number on more than one item — [{ asset, at: ["Eddie: Kettle, Kitchen", …] }].
function combineTwice(jobs) {
  const seen = new Map();
  for (const j of jobs) {
    for (const it of (j.doc && Array.isArray(j.doc.items) ? j.doc.items : [])) {
      const raw = _combineTxt(it && it.assetNo), k = raw.toLowerCase();
      if (!k) continue;
      if (!seen.has(k)) seen.set(k, { asset: raw, at: [] });
      seen.get(k).at.push(`${j.who}: ${[_combineTxt(it.itemType) || 'Item', _combineTxt(it.location)].filter(Boolean).join(', ')}`);
    }
  }
  return Array.from(seen.values()).filter(x => x.at.length > 1).sort((x, y) => combineOrder(combineAsset(x.asset), combineAsset(y.asset)));
}

// ---- the calls ---------------------------------------------------------------------------
const _COMBINE_WHY = {
  signed_out: () => 'Sign in first.',
  not_allowed: () => 'Only the business’s Owner, a Team leader or the Office can make one.',
  solo: () => 'A combined certificate is for a business with more than one person.',
  nosite: () => 'This job has no site, so there’s nothing to match it with. Correct the site first.',
  gone: (w) => `${w} isn’t in the cloud any more.`,
  moved: (w) => `${w} has moved to another business.`,
  unlocked: (w) => `${w} has been unlocked. It can go on the certificate once it’s locked again.`,
  site: (w) => `${w} is no longer for the same client and site.`,
  tester: (w) => `${w} was locked before PATGo kept the tester’s details with it, and no tester is saved to the cloud it could have been. Ask the engineer to add it in Settings → Engineer & Tester, then try again.`,
  plan: () => 'This business’s plan has ended, so the cloud isn’t taking changes to its jobs.',
  bad: () => 'The cloud couldn’t read that. Please close this and try again.',
};
// Never rejects: { ok, data, code, n, error }.
function _combineCall(name, args) {
  const out = { ok: false, data: null, code: '', n: 0, error: '' };
  if (_bizOffline()) { out.error = 'You need a signal for this. Nothing was made.'; return Promise.resolve(out); }
  return Promise.resolve().then(() => _bizClient()).then((c) => c.rpc(name, args)).then((r) => {
    if (!r || r.error) throw (r && r.error) || new Error('no answer');
    out.ok = true; out.data = r.data;
    return out;
  }).catch((e) => {
    const msg = String((e && (e.message || e.details)) || '');
    const m = /patgo_combine_([a-z_]+)(?::(\d+))?/.exec(msg);
    if (m) { out.code = m[1]; out.n = Number(m[2]) || 0; }
    else if (/patgo_plan_locked/.test(msg)) out.code = 'plan';
    else if ((e && (e.code === 'PGRST202' || e.code === '42883')) || /Could not find the function/i.test(msg)) {
      out.error = 'The cloud hasn’t been set up for combined certificates yet (supabase/v183-combined-certificates.sql). Nothing was made.';
    } else out.error = (typeof syncErrorMessage === 'function') ? syncErrorMessage(e) : 'Couldn’t reach the cloud.';
    return out;
  });
}
function _combineWhy(res, rows) {
  const w = _COMBINE_WHY[res.code];
  if (!w) return res.error || 'Couldn’t reach the cloud. Nothing was made.';
  const r = rows && res.n ? rows[res.n - 1] : null;
  return w(r ? `${r.who}’s job${r.date ? ' of ' + formatDate(r.date) : ''}` : 'This job');
}

// ---- on a job (4A 5A) ------------------------------------------------------------------------
// "On combined certificate 1234", who sent it, and whether the job has changed since.
function combineJobText(doc) {
  const c = doc && doc.combined;
  if (!c || typeof c !== 'object' || Array.isArray(c) || !c.id) return '';
  const no = _combineTxt(c.no).slice(0, 60);
  const made = combinedAtMs(doc) === null ? ', not sent yet'
    : `, made by ${_combineTxt(c.name).slice(0, 80) || 'someone'}${correctionRoleText(c.role)}${correctionWhen(c.at) ? ', ' + correctionWhen(c.at) : ''}`;
  return `On ${no ? 'combined certificate ' + no : 'a combined certificate'}${made}.${jobCombinedStale(doc) ? ' This job has changed since: make it again.' : ''}`;
}
function combineOverviewHTML(sess) {
  const w = (sess && !state.selectionMode) ? combineJobText(sess) : '';
  return w ? `<p class="cert-made-line${jobCombinedStale(sess) ? ' cloud-redo' : ''}" id="combine-line">${icon('layers')} <span>${escapeHTML(w)}</span></p>` : '';
}
// 1A: offered in the look-only job to those who may correct it, in a team.
function combineMay(look) {
  if (typeof cloudLookFixState !== 'function' || !cloudLookFixState(look).can) return false;
  return businessCertModeOrg(cloudLookFixOrg(look)).kind === 'cloud';
}
function combineLookHTML(look) {
  if (!combineMay(look)) return '';
  const w = combineJobText(look.doc);
  return `<button class="btn-secondary cloud-cert-btn" id="combine-btn" data-look="combine">${icon('layers')} Combined certificate…</button>`
    + (w ? `<p class="${jobCombinedStale(look.doc) ? 'cloud-redo' : 'muted'} pm-note" id="combine-line">${escapeHTML(w)}</p>` : '');
}

// ---- choosing the jobs (2A 7B) -----------------------------------------------------------------
// The sheet's own state, memory only: { org, name, look, rows, cert, on, own, rs, busy, error, twice }.
let _combine = null;
function _combineKey(r) { return String(r.user).toLowerCase() + '/' + String(r.id); }

function combineOpen(look) {
  if (_combine || !combineMay(look)) return Promise.resolve(false);
  return _combineStart(look, cloudLookFixOrg(look), null);
}
// V184 (3A): one on the Certificates page, made again — the same sheet, its own jobs ticked.
// first: a job on it, { user, id, key }, read for the site; cert: { no, sign, jobs: [{ u, id }] }.
function combineAgain(org, cert, first) {
  if (_combine || !cert || !first || businessCertModeOrg(org).kind !== 'cloud') return Promise.resolve(false);
  return _combineStart({ user: first.user, id: String(first.id), key: first.key, row: null, doc: null }, org, cert);
}
function _combineStart(look, org, want) {
  const mode = businessCertModeOrg(org);
  if (typeof planGate === 'function' && !planGate({ businessId: org })) return Promise.resolve(false);
  const me = { org, name: mode.name, look, first: String(look.user).toLowerCase() + '/' + String(look.id),
    rows: [], cert: null, want, on: {}, own: false, rs: null, busy: 'Reading the jobs at this site…', error: '', twice: [] };
  _combine = me;
  const { sheet, backdrop, cleanup } = _openSheet('Combined certificate');
  me.close = () => { if (_combine === me) _combine = null; cleanup(); };
  backdrop.addEventListener('click', () => { if (_combine === me) _combine = null; });
  backdrop.style.zIndex = '302'; sheet.style.zIndex = '303';   // over the look-only job
  sheet.classList.add('combine-sheet');
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">Combined certificate</h3>
      <button class="fail-close-btn" id="combine-close" aria-label="Close">&times;</button>
    </div>
    <div class="sheet-scroll" id="combine-body"></div>
    <div class="sheet-pin" id="combine-foot"></div>`;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  document.getElementById('combine-close').addEventListener('click', () => me.close());
  sheet.addEventListener('click', (e) => {
    let el = e && e.target;
    if (el && !(el.dataset && el.dataset.combine) && typeof el.closest === 'function') el = el.closest('[data-combine]');
    const act = el && el.dataset ? el.dataset.combine : '';
    if (act && _combine === me) combineTap(act, el.dataset.arg);
  });
  _combinePaint();
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
  return Promise.all([
    _combineCall('combine_list', { holder: look.user, job: String(look.id), org }),
    businessCertFetch(org),
  ]).then(([res, set]) => {
    if (_combine !== me) return false;
    me.busy = '';
    if (!res.ok) me.error = _combineWhy(res, null);
    else if (!set.ok) me.error = set.refused ? _COMBINE_WHY.not_allowed() : (set.offline ? 'You need a signal for this.' : set.error);
    else if (!set.canMake) me.error = _COMBINE_WHY.not_allowed();
    else {
      me.rs = normaliseReportSettings(set.settings);
      if (!me.rs.enabled) me.error = `Certificates are switched off for ${mode.name}. Its Owner or Office switches them on: Certificates, then Certificate settings.`;
      else _combineTake(me, res.data);
    }
    _combinePaint();
    return !me.error;
  });
}
function _combineTake(me, data) {
  const d = (data && typeof data === 'object') ? data : {};
  me.rows = (Array.isArray(d.rows) ? d.rows : []).filter(r => r && typeof r === 'object' && typeof r.user === 'string' && safeId(String(r.id)))
    .map(r => ({ user: r.user, id: String(r.id), key: _combineKey(r), who: _combineTxt(r.who) || 'Someone', name: _combineTxt(r.name), date: /^\d{4}-\d{2}-\d{2}/.test(r.date) ? r.date.slice(0, 10) : '',
      items: Number(r.items) || 0, fails: Number(r.fails) || 0, locked: r.locked === true, cert: _combineTxt(r.cert), comb: _combineTxt(r.comb), other: _combineTxt(r.other) }));   // V217: other, the site's name on that job when it isn't this one's
  me.site = _combineTxt(d.site);
  me.on = { [me.first]: true };
  const c = me.want || d.cert;   // V184: the one asked for, whatever its jobs are on now
  me.cert = (c && typeof c === 'object' && Array.isArray(c.jobs)) ? { no: _combineTxt(c.no), keys: c.jobs.map(j => _combineKey({ user: j.u, id: j.id })) } : null;
  if (me.cert) {
    me.own = c.sign === 'own';
    for (const r of me.rows) if (r.locked && me.cert.keys.includes(r.key)) me.on[r.key] = true;
  }
}
function _combineOn() { return _combine ? _combine.rows.filter(r => r.locked && _combine.on[r.key]) : []; }
// The jobs ticked are exactly the ones on the certificate this job is on: made again.
function _combineSame() {
  const m = _combine, on = _combineOn().map(r => r.key);
  return !!(m && m.cert) && on.length === m.cert.keys.length && on.every(k => m.cert.keys.includes(k));
}
function combineTap(act, arg) {
  const m = _combine;
  if (!m || m.busy) return;
  if (act === 'row') {
    const r = m.rows.find(x => x.key === arg);
    if (!r || !r.locked || r.key === m.first) return;
    m.on[r.key] = !m.on[r.key];
    m.error = ''; m.twice = [];
  } else if (act === 'own' || act === 'business') m.own = act === 'own';
  else if (act === 'go') { combineGo(); return; }
  _combinePaint();
  const el = document.getElementById(act === 'row' ? 'combine-row-' + m.rows.findIndex(x => x.key === arg) : 'combine-' + act);
  if (el && typeof focusControl === 'function') { try { focusControl(el); } catch (e) { /* only focus */ } }
}

function _combineRowHTML(r, i) {
  const m = _combine, on = !!m.on[r.key] && r.locked, first = r.key === m.first;
  const pl = `${r.items} item${r.items === 1 ? '' : 's'}${r.fails ? `, ${r.fails} fail${r.fails === 1 ? '' : 's'}` : ''}`;
  const more = [!r.locked ? 'Not locked yet' : (first ? 'The job you opened' : ''), r.cert ? 'Certificate ' + r.cert : '', r.comb ? 'On combined ' + r.comb : '', r.other ? 'Called ' + r.other : ''].filter(Boolean).join(' · ');
  return `<button class="jm-row combine-row${on ? ' is-selected' : ''}${r.locked ? '' : ' is-dim'}" id="combine-row-${i}" data-combine="row" data-arg="${escapeHTML(r.key)}" aria-pressed="${on}" ${r.locked && !first ? '' : 'aria-disabled="true"'}>
      <span class="jm-tick${on ? ' is-on' : (r.locked ? '' : ' is-off')}" aria-hidden="true">${on ? icon('check') : ''}</span>
      <span class="combine-row-text"><strong>${escapeHTML(r.who)}</strong> · ${escapeHTML(r.date ? formatDate(r.date) : 'No date')}<br>
        <span class="muted">${escapeHTML(pl)}${more ? ' · ' + escapeHTML(more) : ''}</span></span>
    </button>`;
}
// Painted whole on each tap: nothing in it is typed into (MAP rule 3).
function _combinePaint() {
  const m = _combine, body = document.getElementById('combine-body'), foot = document.getElementById('combine-foot');
  if (!m || !body || !foot) return;
  const err = m.error ? `<p class="pm-note pm-error" id="combine-error" role="status">${escapeHTML(m.error)}</p>` : '';
  if (!m.rows.length) {
    body.innerHTML = m.busy ? `<p class="muted pm-note" role="status">${escapeHTML(m.busy)}</p>` : err;
    foot.innerHTML = '';
    return;
  }
  const on = _combineOn(), items = on.reduce((n, r) => n + r.items, 0), same = _combineSame();
  const gone = m.cert ? m.cert.keys.filter(k => !m.rows.some(r => r.key === k && r.locked)).length : 0;
  const twice = m.twice.length ? `<div class="combine-twice" id="combine-twice" role="status"><p><strong>The same asset number is on more than one item.</strong> Each item needs its own before the jobs can go on one certificate. Open the job and tap Correct.</p>
      <ul>${m.twice.slice(0, 20).map(x => `<li><strong>${escapeHTML(x.asset)}</strong>: ${escapeHTML(x.at.join('; '))}</li>`).join('')}</ul>${m.twice.length > 20 ? `<p>And ${m.twice.length - 20} more.</p>` : ''}</div>` : '';
  const pick = (v, label, isOn) => `<button class="cloud-chip${isOn ? ' is-on' : ''}" id="combine-${v}" data-combine="${v}" aria-pressed="${isOn}">${label}</button>`;
  const own = safePicture(state.mySignature);
  const note = m.own ? (own ? 'Your signature from Settings prints, with your name.' : 'You haven’t added a signature yet. You’ll draw it next, and it’s kept for other times.')
    : (m.rs && m.rs.signature ? `${m.name}’s signature prints.` : `${m.name} has no signature saved, so there’s a line to sign by hand.`);
  body.innerHTML = `
    <p class="muted pm-note">Tick the jobs at <strong>${escapeHTML(m.site)}</strong> to go on one certificate. Jobs need to be locked first.</p>
    <div role="group" aria-label="Jobs at this site">${m.rows.map(_combineRowHTML).join('')}</div>
    ${m.rows.length < 2 ? '<p class="muted pm-note" id="combine-alone">This is the only job at this client and site, so there’s nothing to combine it with.</p>' : ''}
    <h4 class="combine-h">Signed by</h4>
    <div class="cloud-chips" role="group" aria-label="Signed by">${pick('business', 'The business', !m.own)}${pick('own', 'Me', m.own)}</div>
    <p class="muted pm-note">${escapeHTML(note)}</p>
    ${twice}${err}`;
  const label = m.cert && m.cert.no ? m.cert.no : '';
  const what = m.busy ? m.busy : (on.length < 2 ? 'Tick at least two jobs.'
    : on.length > COMBINE_MAX ? `${COMBINE_MAX} jobs at most.`
    : `${on.length} jobs, ${items} item${items === 1 ? '' : 's'}. ` + (same ? `The same certificate${label ? ' ' + label : ''}, made again.`
      : m.cert ? `Different jobs from ${label ? 'certificate ' + label : 'before'}, so it’s a new certificate${m.rs.certEnabled ? ' with its own number' : ''}.`
      : (m.rs.certEnabled ? 'It takes the next certificate number.' : '')))
    + (gone && !m.busy ? ` ${gone === 1 ? 'One job' : gone + ' jobs'} on it ${gone === 1 ? 'has' : 'have'} since been unlocked, deleted or changed site.` : '');
  foot.innerHTML = `<p class="muted pm-note" id="combine-what" role="status">${escapeHTML(what)}</p>
    <button class="btn-primary" id="combine-go" data-combine="go" ${m.busy || on.length < 2 || on.length > COMBINE_MAX ? 'disabled' : ''}>${same ? 'Make it again' : 'Make certificate'}</button>`;
  const bad = document.getElementById(m.twice.length ? 'combine-twice' : 'combine-error');   // seen, on a small phone
  if (bad && (m.twice.length || m.error) && typeof bad.scrollIntoView === 'function') bad.scrollIntoView({ block: 'nearest' });
}

// ---- making it ---------------------------------------------------------------------------------
async function combineGo() {
  const m = _combine;
  if (!m || m.busy || !m.rs) return false;
  const rows = _combineOn();
  if (rows.length < 2 || rows.length > COMBINE_MAX) return false;
  // 9A: their own, and none saved — drawn first. The pad is on the page, under the sheets.
  if (m.own && !safePicture(state.mySignature)) {
    if (typeof signPadOpen !== 'function') { m.error = 'Your signature can’t be added on this device just now.'; _combinePaint(); return false; }
    const x = document.getElementById('cloud-look-close');
    m.close();
    if (x) x.click();
    signPadOpen(() => { _combine = Object.assign(m, { close: () => { _combine = null; } }); combineGo(); }, 'The certificate wasn’t made');
    return false;
  }
  const say = (w) => { if (_combine !== m) return; m.busy = ''; m.error = w; if (document.getElementById('combine-body')) _combinePaint(); else { _combine = null; openInfoSheet({ title: 'Certificate not made', message: w }); } };
  m.error = ''; m.twice = []; m.busy = 'Making the certificate…';
  _combinePaint();
  if (!document.getElementById('combine-body')) showToast(m.busy);
  if (!reportEngineReady()) {   // before the number is taken
    try { await loadReportEngine(); }
    catch (e) { say('The PDF engine didn’t load. Close and reopen PATGo, then try again.'); return false; }
  }
  const jobs = rows.map(r => ({ u: r.user, id: r.id }));
  // The {year} in the number is the year testing finished.
  const last = rows.map(r => r.date).filter(Boolean).sort().pop() || '';
  const pad = Number.isFinite(parseInt(m.rs.certPadding, 10)) ? parseInt(m.rs.certPadding, 10) : 4;
  const args = { org: m.org, jobs, prefix: certNoFormat(Object.assign({}, m.rs, { certPadding: 1 }), { date: last }, 0).slice(0, -1),
    pad: Math.min(12, Math.max(0, pad)), numbered: m.rs.certEnabled === true, own: m.own, looking: false };
  const res = await _combineCall('combine_save', args);
  if (_combine !== m) return false;
  if (res.code === 'twice') {   // 8B: which ones
    const l = await _combineCall('combine_save', Object.assign({}, args, { looking: true }));
    const got = l.ok ? combineTwice(_combineJobs(l.data)) : [];
    m.twice = got;
    say(got.length ? '' : 'The same asset number is on more than one item. Each needs its own number first.');
    return false;
  }
  const list = res.ok ? _combineJobs(res.data) : [];
  if (!res.ok || list.length !== rows.length) { say(res.ok ? 'The cloud’s answer couldn’t be read. Please try again.' : _combineWhy(res, rows)); return false; }
  const d = res.data, own = m.own;
  // V217: jobs that call one site by two names print under the list's name, from the cloud.
  const site = _combineTxt(d.site) || _combineTxt(list[0].doc.site);
  const session = combineMerge(list, { id: String(d.id), site, no: _combineTxt(d.no), signed: String(d.signed || ''),
    sig: own ? safePicture(state.mySignature) : (typeof m.rs.signature === 'string' ? m.rs.signature : ''), own,
    by: own ? _combineTxt(d.name) : (_combineTxt(m.rs.companyName) || m.name) });
  _reportRsUse = m.rs;
  _reportCloud = { id: session.id, org: m.org, key: m.look.key, combine: String(d.id), read: String(d.read || ''), parts: list.map(j => ({ holder: j.u, id: j.id })) };
  let pdf = null;
  try {
    let photos = _emptyPhotoData(session.id);
    if (m.rs.showPhotos === true) {
      try { photos = await collectReportPhotos(session); } catch (e) { console.error('Photo collection failed (non-fatal).', e); }
    }
    _setReportPhotoCache(photos);
    if (photos.hitCap && photos.omitted > 0) showToast(`Report shows the first ${photos.printed} of ${photos.total} photos`);
    pdf = buildReportDoc(session, photos);
  } catch (e) { console.error('Combined certificate not built.', e); }
  if (_combine !== m || !pdf) {
    _reportRsUse = null; _reportCloud = null;
    say(`Something went wrong building it.${session.certNo ? ' Its number, ' + session.certNo + ', is kept for when you try again.' : ''}`);
    return false;
  }
  m.close();
  openReportPreview(pdf, session);
  _combineTold(d, list, m);
  return true;
}
function _combineJobs(data) {
  return ((data && Array.isArray(data.jobs)) ? data.jobs : []).filter(j => j && typeof j.u === 'string' && j.doc && typeof j.doc === 'object' && Array.isArray(j.doc.items))
    .map(j => ({ u: j.u, id: String(j.id), who: _combineTxt(j.who) || 'Someone', doc: j.doc, on: j.on !== false }));
}
// The job still open behind it, the lists and the Certificates page: they now say which
// certificate. V184: from the cloud's own answer, which has the jobs in it — nothing is read
// again (it was every job in the business, twice). on = false: the job is on a newer one that
// was sent, and goes on naming that (6A).
let _combineSent = null;   // { id, org, no, jobs } — the one in the preview, for when it is sent
function _combineTold(d, list, m) {
  const n = list.length, id = String(d.id), no = _combineTxt(d.no);
  const jobs = list.filter(j => j.on).map((j) => {
    const was = (j.doc.combined && typeof j.doc.combined === 'object' && String(j.doc.combined.id) === id) ? j.doc.combined : {};
    return { u: j.u, id: j.id, doc: Object.assign({}, j.doc, { combined: Object.assign({}, was, { id, no, n }) }) };
  });
  _combineSent = { id, org: m.org, no, name: _combineTxt(d.name), jobs };
  _combineShow(jobs);
  if (typeof certsTake === 'function') certsTake(m.org, { id, no, site: _combineTxt(d.site) || _combineTxt(list[0].doc.site), sign: m.own ? 'own' : 'business', at: String(d.signed || ''),
    jobs: list.map(j => ({ u: String(j.u).toLowerCase(), id: j.id, who: j.who, date: typeof j.doc.date === 'string' ? j.doc.date : '' })) });
}
function _combineShow(jobs) {
  const look = state.cloudLook, mine = look && jobs.find(j => String(j.id) === String(look.id) && String(j.u).toLowerCase() === String(look.user).toLowerCase());
  if (mine && look.doc) { look.doc = mine.doc; if (typeof renderCloudLookBody === 'function') renderCloudLookBody(look); }
  if (typeof cloudRowsTake === 'function') { try { cloudRowsTake(jobs); } catch (e) { /* the list next time */ } }
}
// Downloaded or shared (report.js _reportCloudMade).
function combineMade(cloud) {
  return _combineCall('combine_made', { cert: cloud.combine, at: cloud.read || null }).then((res) => {
    if (!res.ok) { showToast('Couldn’t mark the jobs as certificated. Share it again when you have signal.'); return false; }
    const s = _combineSent && _combineSent.id === String(cloud.combine) ? _combineSent : null;
    if (s) {
      const b = businessList().find(x => x.id === s.org), by = { at: cloud.read || new Date().toISOString(), name: s.name, role: b ? b.role : '' };
      for (const j of s.jobs) Object.assign(j.doc.combined, by);
      _combineShow(s.jobs);
      if (typeof certsTake === 'function') certsTake(s.org, { id: s.id, made: by.at, by: by.name, role: by.role });
    }
    return true;
  });
}

// ---- the jobs as one ------------------------------------------------------------------------------
// Job-shaped, so the file name, photos and remedial pages work as they do for a job. Item ids
// carry their job's place: two phones' ids could be the same.
function _combineTester(g) { return [g.tester.name, g.tester.serial ? 'Serial ' + g.tester.serial : ''].filter(Boolean).join('\n'); }   // V203
function combineMerge(jobs, o) {
  const items = [], groups = [], dates = [], notes = [];
  jobs.forEach((j, k) => {
    const doc = j.doc, t = (doc.tester && typeof doc.tester === 'object') ? doc.tester : {};
    const s = (v) => _combineTxt(v);
    const tester = { name: [s(t.make), s(t.model)].filter(Boolean).join(' '), calDate: s(t.calDate), calCertNo: s(t.calCertNo), calDue: s(t.calDue) };
    if (s(t.serial)) tester.serial = s(t.serial);   // V203
    const key = JSON.stringify([j.u, j.who.toLowerCase(), tester]);
    let g = groups.find(x => x.key === key);
    if (!g) { g = { key, who: j.who, tester, items: [], dates: [] }; groups.push(g); }
    const d = /^\d{4}-\d{2}-\d{2}/.test(doc.date) ? doc.date.slice(0, 10) : '';
    if (d) { dates.push(d); g.dates.push(d); }
    if (s(doc.notes)) notes.push({ who: j.who, text: String(doc.notes).trim() });
    for (const it of doc.items) {
      if (!it || typeof it !== 'object') continue;
      const x = Object.assign({}, it, { id: `${k}:${it.id}` });
      items.push(x); g.items.push(x);
    }
  });
  const order = new Map(items.map(it => [it, combineAsset(it.assetNo)]));
  items.sort((a, b) => combineOrder(order.get(a), order.get(b)));
  dates.sort();
  for (const g of groups) { g.dates.sort(); g.runs = combineRuns(g.items); }
  const names = Array.from(new Set(groups.map(g => g.who)));
  return { id: 'combined:' + o.id, site: o.site || jobs[0].doc.site, date: dates[dates.length - 1] || '', engineer: names.join(', '), locked: true,
    certNo: o.no, items, combo: { groups, notes, from: dates[0] || '', to: dates[dates.length - 1] || '', sig: o.sig, own: o.own, by: o.by, signed: o.signed } };
}
function _combineDates(a, b) { return !a ? '' : (a === b || !b ? formatDate(a) : `${formatDate(a)} to ${formatDate(b)}`); }

// ---- the PDF ------------------------------------------------------------------------------------
// buildReportDoc hands a `combo` here. ⚠ Synchronous, like it.
// A signature never sits alone on a page: if it would, it is all built again with the last few
// rows of the register held back to go with it.
function combineBuildDoc(session, photoData) {
  const out = _combineBuild(session, photoData, 0);
  return out.alone ? _combineBuild(session, photoData, COMBINE_TAIL).doc : out.doc;
}
function _combineBuild(session, photoData, tail) {
  const JsPDF = getJsPDF();
  if (!JsPDF) throw new Error('PDF engine not loaded');
  const rs = reportRs(), c = session.combo;
  const readingCols = rs.showReadings !== false ? _reportReadingCols(session) : [];   // the jobs' own readings, whatever this device's switch (V171)
  const anyNotes = session.items.some(it => _combineTxt(it.notes));
  const doc = new JsPDF({ unit: 'pt', format: 'a4', orientation: (4 + (anyNotes ? 1 : 0) + readingCols.length) > 6 ? 'landscape' : 'portrait', compress: true });
  const parts = splitSiteSnapshot(session.site);
  const site = parts.site || session.site || '';
  try { doc.setProperties(reportDocProperties(session, rs)); } catch (e) { /* only the file's own title */ }
  const pageW = doc.internal.pageSize.getWidth(), pageH = doc.internal.pageSize.getHeight(), margin = 40;
  const headerRgb = hexToRgb(rs.headerColor, [40, 40, 40]);
  const head = { fillColor: headerRgb, textColor: contrastColor(headerRgb) };
  const bold = typeof certLookCombined === 'function' && certLookCombined(rs);   // V204 (5A): Classic and Modern are as V183
  const table = (opts, rows, result) => runAutoTable(doc, bold ? certLookTable('bold', rs, opts, rows, result) : opts);
  let y = bold ? 0 : _drawReportTop(doc, rs, margin, pageW);

  const pairs = [];
  if (rs.certEnabled && session.certNo) pairs.push(['Certificate no', session.certNo]);
  if (parts.client) pairs.push(['Client', parts.client]);
  pairs.push(['Site', site]);
  if (c.from) pairs.push([c.from === c.to ? 'Test date' : 'Tested', _combineDates(c.from, c.to)]);
  const due = (rs.retestEnabled && rs.retestMonths && c.from) ? retestMonthLabel(c.from, rs.retestMonths) : '';   // 6A: from the earliest
  if (due) pairs.push(['Recommended retest', due]);
  if (bold) y = certLookCombinedStart(doc, rs, { margin, pageW, session, pairs });
  else {
  doc.setFontSize(10); doc.setFont(undefined, 'normal');
  y = _drawReportDetails(doc, pairs, margin, pageW, y) - 10;

  // Three figures.
  const tested = session.items.length, failed = session.items.filter(i => i.result === 'fail').length;
  const gap = 10, boxW = (pageW - margin * 2 - gap * 2) / 3;
  [['Items tested', tested], ['Passed', tested - failed], ['Failed', failed]].forEach(([label, n], i) => {
    const x = margin + i * (boxW + gap);
    doc.setFillColor(246, 247, 249); doc.setDrawColor(222, 225, 230);
    doc.rect(x, y, boxW, 40, 'FD');
    doc.setFont(undefined, 'normal'); doc.setFontSize(8.5); doc.setTextColor(95);
    doc.text(label, x + 10, y + 14);
    doc.setFont(undefined, 'bold'); doc.setFontSize(16);
    if (i === 2 && n) doc.setTextColor(170, 30, 30); else doc.setTextColor(20);
    doc.text(String(n), x + 10, y + 32);
  });
  doc.setTextColor(0); doc.setDrawColor(0);
  y += 40 + 24;
  }

  const title = (words) => { doc.setFont(undefined, 'bold'); doc.setFontSize(11); doc.text(words, margin, y); y += 6; };
  const room = (need) => { if (y + need > pageH - 46) { doc.addPage(); y = margin + 10; } };

  // 3B 10A: who tested what, and with which tester — once.
  const eng = rs.showEngineer !== false, inst = rs.showInstrument === true, cal = rs.showCalibration === true;
  const long = c.groups.filter(g => g.runs.length > COMBINE_RUNS_MAX);
  const cols = [];
  if (eng) cols.push(['Engineer', g => g.who]);
  cols.push(['Asset numbers', g => long.includes(g) ? 'Listed on the last page' : g.runs.join(', ')]);
  cols.push(['Items', g => String(g.items.length)], ['Tested', g => _combineDates(g.dates[0], g.dates[g.dates.length - 1])]);
  if (inst) cols.push(['Test instrument', _combineTester]);
  if (cal) cols.push(['Calibration', g => [g.tester.calDate ? 'Calibrated ' + formatDate(g.tester.calDate) : '', g.tester.calDue ? 'Due ' + formatDate(g.tester.calDue) : '',
    g.tester.calCertNo ? 'Cert ' + g.tester.calCertNo : ''].filter(Boolean).join('\n')]);
  title(inst || cal ? (eng ? 'Engineers and test equipment' : 'Test equipment') : (eng ? 'Engineers' : 'Testing'));
  const ai = eng ? 1 : 0;
  table({ startY: y, head: [cols.map(x => x[0])], body: c.groups.map(g => cols.map(x => pdfSafe(x[1](g)))),
    margin: { left: margin, right: margin }, styles: { fontSize: 8.5, cellPadding: 4 }, headStyles: head, rowPageBreak: 'avoid',
    columnStyles: { [ai]: { cellWidth: (pageW - margin * 2) * (cols.length > 4 ? 0.3 : 0.45) }, [ai + 1]: { halign: 'center', cellWidth: 38 } } }, null, -1);
  y = doc.lastAutoTable.finalY + 20;

  if (c.notes.length) {
    room(40); title('Notes'); y += 8;
    doc.setFont(undefined, 'normal'); doc.setFontSize(9); doc.setTextColor(60);
    for (const n of c.notes) {
      for (const line of doc.splitTextToSize(pdfSafe((eng ? n.who + ': ' : '') + n.text), pageW - margin * 2)) {
        if (y > pageH - 46) { doc.addPage(); y = margin + 10; doc.setFont(undefined, 'normal'); doc.setFontSize(9); doc.setTextColor(60); }
        doc.text(line, margin, y); y += 12;
      }
      y += 2;
    }
    doc.setTextColor(0); y += 8;
  }

  // One register, in asset number order (combineMerge).
  const columns = [['Asset ID', it => it.assetNo], ['Description', it => it.itemType], ['Location', it => it.location], ['Result', it => csvResultLabel(it.result)]]
    .concat(readingCols.map(r => [r.header, r.value]), anyNotes ? [['Notes', it => it.notes]] : []);
  const columnStyles = {};
  readingCols.forEach((r, i) => { columnStyles[4 + i] = { halign: 'center', cellWidth: (r.header === 'Class' || r.header === 'Polarity') ? 38 : 66 }; });
  const rows = rs.showFails ? session.items : session.items.filter(i => i.result !== 'fail');
  const register = (list) => table({ startY: y, head: [columns.map(x => pdfSafe(x[0]))],
    body: list.length ? list.map(it => columns.map(x => pdfSafe(x[1](it)))) : [columns.map(() => '')],
    margin: { left: margin, right: margin }, styles: { fontSize: 9, cellPadding: 4 }, columnStyles, headStyles: head, rowPageBreak: 'avoid',
    didParseCell: (d) => {
      if (d.section === 'body' && rs.showFails && list[d.row.index] && list[d.row.index].result === 'fail') {
        d.cell.styles.fillColor = [250, 224, 224]; d.cell.styles.textColor = [120, 20, 20];
      }
    } }, list, 3);
  const keep = Math.min(tail, rows.length), first = rows.slice(0, rows.length - keep), last = rows.slice(rows.length - keep);
  room(70); title('Items');
  if (first.length || !last.length) register(first);
  if (last.length) { doc.addPage(); y = margin; register(last); }

  // 7B 9A: signed once. The date is the day it was first made, and stays (Claude's call).
  if (rs.declaration) {
    doc.setPage(doc.internal.getNumberOfPages());
    const words = doc.setFontSize(9) && doc.splitTextToSize(String(rs.declarationText || ''), pageW - margin * 2);
    const headroom = c.sig ? 50 : 0;
    let dy = doc.lastAutoTable.finalY + 30;
    if (dy + words.length * 12 + 24 + headroom + 16 > pageH - 46) {
      if (!tail && rows.length) return { doc, alone: true };
      doc.addPage(); dy = margin + 10;
    }
    doc.setFont(undefined, 'italic'); doc.setTextColor(80);
    doc.text(words, margin, dy);
    dy += words.length * 12 + 24 + headroom;
    doc.setTextColor(0); doc.setFont(undefined, 'normal'); doc.setFontSize(10);
    if (c.sig) {
      try {
        const p = doc.getImageProperties(c.sig), r = Math.min(150 / p.width, 44 / p.height), right = rs.signaturePosition === 'right';
        // Someone's own is trimmed to its ink: on the line after "Signed:" (report.js, V182).
        doc.addImage(c.sig, 'PNG', right ? pageW - margin - p.width * r : margin + (c.own || sigSquare(p.width, p.height) ? 44 : 0), dy - p.height * r - (c.own ? (right ? 12 : 1) : 2), p.width * r, p.height * r);
      } catch (e) { /* a bad signature never blocks the report */ }
    }
    doc.text('Signed: ____________________________', margin, dy);
    if (c.by) doc.text(pdfSafe(c.by), margin, dy + 16);
    const on = isNaN(Date.parse(c.signed)) ? new Date() : new Date(c.signed), p2 = (n) => String(n).padStart(2, '0');
    doc.text(`Date: ${formatDate(`${on.getFullYear()}-${p2(on.getMonth() + 1)}-${p2(on.getDate())}`)}`, pageW - margin - 150, dy);
  }

  const photos = photoData || (_reportPhotoCache.sessionId === session.id ? _reportPhotoCache : null);
  try {
    if (_remedialWanted(session)) _appendRemedialPages(doc, session, _photoAppendixWanted(photos) ? photos : null, margin, headerRgb);
    else if (_photoAppendixWanted(photos)) _appendPhotoPages(doc, session, photos, margin, headerRgb);
  } catch (e) { console.error('The end pages failed (non-fatal).', e); }

  if (long.length) {
    doc.addPage(); y = margin + 12;
    title('Asset numbers tested by each engineer'.replace(eng ? '' : ' by each engineer', ''));
    table({ startY: y, head: [(eng ? ['Engineer'] : ['Test instrument']).concat('Items', 'Asset numbers')],
      body: long.map(g => [pdfSafe(eng ? g.who : _combineTester(g)), String(g.items.length), pdfSafe(g.runs.join(', '))]), margin: { left: margin, right: margin },
      styles: { fontSize: 9, cellPadding: 4 }, headStyles: head, columnStyles: { 0: { cellWidth: 110 }, 1: { cellWidth: 40, halign: 'center' } } }, null, -1);
  }

  // The client and the number at the top of every later page, then the footer.
  const strip = [[parts.client, site].filter(Boolean).join(', '), (rs.certEnabled && session.certNo) ? 'Certificate ' + session.certNo : ''];
  for (let p = 2; p <= doc.internal.getNumberOfPages(); p++) {
    doc.setPage(p);
    doc.setFont(undefined, 'normal'); doc.setFontSize(8); doc.setTextColor(110);
    doc.text(doc.splitTextToSize(pdfSafe(strip[0]), pageW - margin * 2 - 170)[0] || '', margin, 26);
    if (strip[1]) doc.text(pdfSafe(strip[1]), pageW - margin, 26, { align: 'right' });
    doc.setTextColor(0);
  }
  _drawReportFooter(doc, margin, pageW);
  return { doc, alone: false };
}
