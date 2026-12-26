// ============== PATGo PWA — V174 — Jobs drift to the cloud ==============
// (c) 2026 Peter Birchley. All rights reserved.
//
// drift.js (roadmap Stage 13; R85 — Peter: "like iCloud naturally shifts stuff
// from device storage"; "we want to end up fairly quickly with just a few of the
// most recent jobs left on the phone, but the last 30 days still visible").
//
// OPTIONAL subsystem (MAP rule 6): every caller is typeof-guarded and nothing
// here can stop the app starting. Without it nothing drifts — V173 exactly.
//
// What drifts (1A 9A): a job of this phone's that is
//   • dated more than DRIFT_AGE_DAYS ago,
//   • finished — locked, a certificate made, or exported (Claude's call: an
//     export is the paperwork done too, as V100's jobPaperworkDone counts it),
//   • not being chased for a retest (the pull would bring it straight back —
//     sync.js _syncJobBelongs),
//   • not opened or brought onto this phone in the last DRIFT_SEEN_DAYS (2A),
//   • not the job on screen, not the example job,
//   • safe in the cloud — and checked AGAIN against the cloud's real contents at
//     the moment it comes off (rule 27): the same syncVerifyJobs + syncPruneFilter
//     path as V91's Remove from this phone, with no question asked.
// Up to DRIFT_PER_RUN per sync (11B), oldest first, at most every DRIFT_GAP_MS.
// Never signed out, never offline, never while the account is locked (Claude's
// call: a lapsed user keeps reading what is on the phone), never when switched
// off in Settings → Phone Storage (4A, on by default).
//
// A drifted job is removed exactly as Remove from this phone removes one
// (session.js removeJobsFromPhone): its photos go with it (5A), the pull leaves
// it in the cloud (SYNC_PRUNED_KEY), the Cloud tab brings it back.
// The Jobs list keeps the last DRIFT_SHOW_DAYS in view (10A) from a small summary
// (DRIFT_LIST_KEY) and says, once, how many moved (6A).

let _driftBusy = false;
let _driftLastAt = 0;

// ---- the switch (4A) --------------------------------------------------------------
function driftOn() {
  try { return localStorage.getItem(DRIFT_ON_KEY) !== '0'; } catch (e) { return true; }
}

function driftSetOn(on) {
  try { localStorage.setItem(DRIFT_ON_KEY, on ? '1' : '0'); } catch (e) { /* stays as it was */ }
  if (on) _driftLastAt = 0;   // turned back on: the next sync may drift at once
  render();
}

// ---- days ---------------------------------------------------------------------------
function _driftDayMinus(today, days) {
  const d = new Date(String(today) + 'T00:00:00Z');
  if (isNaN(d.getTime())) return '';
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

const _DRIFT_DAY = /^\d{4}-\d{2}-\d{2}$/;

// ---- seen (2A): the day each job was last opened or brought onto this phone ---------
function _driftSeenLoad() {
  try {
    const v = JSON.parse(localStorage.getItem(DRIFT_SEEN_KEY) || '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out = {};
    for (const k of Object.keys(v)) if (_DRIFT_DAY.test(String(v[k]))) out[k] = v[k];
    return out;
  } catch (e) { return {}; }
}

function driftTouch(id) {
  if (id === null || id === undefined || id === '') return;
  const today = todayISO();
  const seen = _driftSeenLoad();
  if (seen[String(id)] === today) return;
  seen[String(id)] = today;
  // Forget what is past the window — a job older than it is no different from
  // one never opened, so the map never grows past a month of opening.
  const cut = _driftDayMinus(today, DRIFT_SEEN_DAYS);
  for (const k of Object.keys(seen)) if (seen[k] < cut) delete seen[k];
  try { localStorage.setItem(DRIFT_SEEN_KEY, JSON.stringify(seen)); } catch (e) { /* only a memory */ }
}

// ---- which jobs may drift ------------------------------------------------------------
function driftFinished(s) {
  if (!s) return false;
  if (s.locked) return true;
  if (typeof reportAtMs === 'function' && reportAtMs(s) != null) return true;
  return typeof exportStatus === 'function' && exportStatus(s) === 'exported';
}

function _driftChased(s, now) {
  if (!s || !s.retestTrack || typeof retestStatus !== 'function') return false;
  if (!retestsByJob()) return false;   // V191: the Retests list chases the site; the old job needn't stay
  const st = retestStatus(s, now);
  return st === 'upcoming' || st === 'duesoon' || st === 'overdue';
}

// Can drift run at all on this phone right now? (Display and run alike.)
function driftActive() {
  if (!driftOn()) return false;
  if (typeof syncActive !== 'function' || !syncActive()) return false;
  if (typeof planLocked === 'function') {
    try { if (planLocked()) return false; } catch (e) { return false; }
  }
  return true;
}

// The jobs that would drift now, oldest first, at most DRIFT_PER_RUN. Pure but
// for reading state and the seen map. `fresh` as syncJobsSafety.
function driftCandidates(fresh, now) {
  if (!driftActive()) return [];
  const safety = (typeof syncJobsSafety === 'function') ? syncJobsSafety(!!fresh) : null;
  if (!safety) return [];
  const today = (now instanceof Date) ? reminderLocalDay(now.getTime()) : todayISO();
  const ageCut = _driftDayMinus(today, DRIFT_AGE_DAYS);
  const seenCut = _driftDayMinus(today, DRIFT_SEEN_DAYS);
  if (!ageCut || !seenCut) return [];
  const seen = _driftSeenLoad();
  const onScreen = (state.view === 'entry') ? state.activeId : null;
  const out = [];
  for (const s of (state.sessions || [])) {
    if (!s || s.id === onScreen || (typeof DEMO_SESSION_FLAG !== 'undefined' && s[DEMO_SESSION_FLAG])) continue;
    if (!_DRIFT_DAY.test(String(s.date || '')) || !(s.date < ageCut)) continue;   // when in doubt, it stays
    if (!driftFinished(s)) continue;
    if (_driftChased(s, now)) continue;
    const seenDay = seen[String(s.id)];
    if (seenDay && seenDay >= seenCut) continue;
    const r = safety.map.get(String(s.id));
    if (!r || !r.safe) continue;
    out.push(s);
  }
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return out.slice(0, DRIFT_PER_RUN);
}

// ---- the summary list (10A) ------------------------------------------------------------
function _driftListLoad() {
  try {
    const v = JSON.parse(localStorage.getItem(DRIFT_LIST_KEY) || 'null');
    if (!v || typeof v !== 'object' || !Array.isArray(v.jobs)) return { u: '', jobs: [] };
    const jobs = v.jobs.filter(j => j && (typeof j.id === 'string' || typeof j.id === 'number') && _DRIFT_DAY.test(String(j.d || '')))
      .map(j => ({ id: String(j.id), at: String(j.at || ''), t: String(j.t || ''), c: String(j.c || ''), d: String(j.d),
        n: Number.isFinite(j.n) ? j.n : 0, f: Number.isFinite(j.f) ? j.f : 0, p: _driftPass(j), cert: String(j.cert || ''), lk: !!j.lk,
        b: /^[0-9a-f-]{36}$/i.test(String(j.b || '')) ? String(j.b) : '',   // V197: the business it is for
        k: j.k && typeof j.k === 'object' && !Array.isArray(j.k) ? j.k : null }));   // V217: what its certificate line goes by
    return { u: String(v.u || ''), jobs };
  } catch (e) { return { u: '', jobs: [] }; }
}

// V175.2: a job moved before V175.1 has no pass count stored. An item is a pass or a
// fail and nothing else, so it is the rest of them (null when the figures don't add up).
function _driftPass(j) {
  if (Number.isFinite(j.p)) return j.p;
  return Number.isFinite(j.n) && Number.isFinite(j.f) && j.n >= j.f ? j.n - j.f : null;
}

function _driftListSave(list) {
  try {
    if (list.jobs.length) localStorage.setItem(DRIFT_LIST_KEY, JSON.stringify(list));
    else localStorage.removeItem(DRIFT_LIST_KEY);
  } catch (e) { /* display only */ }
}

function _driftSummary(s, today) {
  const items = s.items || [];
  return {
    id: String(s.id), at: today, t: String(s.site || s.name || 'Untitled job'),
    c: (typeof clientNameForSession === 'function') ? String(clientNameForSession(s) || '') : '',
    d: String(s.date), n: items.length, f: items.filter(i => i && i.result === 'fail').length,
    p: items.filter(i => i && i.result === 'pass').length,   // V175.1: the pass count, as on the phone's card
    cert: String(s.certNo || ''), lk: !!s.locked,
    b: (typeof businessOfJob === 'function') ? businessOfJob(s) : '',   // V197
    k: Object.assign((typeof _syncCertPicks === 'function') ? _syncCertPicks(s) : {}, { clientId: s.clientId }),   // V217
  };
}

// V217: what its card says about its certificate, by the Jobs list's own rule: the cloud's list
// when this device has read it (somebody may have made one since), else what the job said as it
// went. One that went before V217 kept too little to say: Locked, until the list is read.
function _driftTag(j, row, find) {
  if (typeof jobCertTagHTML !== 'function' || !(row || (j.k && typeof _syncCertBits === 'function'))) {
    return j.cert ? `<span class="cloud-cert">${icon('lock')} Certificate ${escapeHTML(j.cert)}</span>`
      : (j.lk ? `<span class="cloud-cert">${icon('lock')} Locked</span>` : '');
  }
  const r = row ? Object.assign({}, row) : Object.assign({ site: j.t, clientId: j.k.clientId }, _syncCertBits(j.k));
  if (!r.org) r.org = j.b;
  if (r.certNo) return `<span class="cloud-cert">${icon('lock')} Certificate ${escapeHTML(r.certNo)}</span>`;
  return jobCertTagHTML(Object.assign(r, { noCert: find(r).none }), typeof businessCertHidden === 'function' && businessCertHidden({ businessId: r.org }));
}

// What the Jobs list shows: this account's, dated within DRIFT_SHOW_DAYS, not
// back on this phone. Newest first. Read-only (render calls it).
function driftShown(now) {
  if (typeof syncActive !== 'function' || !syncActive()) return [];
  const me = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  const list = _driftListLoad();
  if (!me || list.u !== me) return [];
  const today = (now instanceof Date) ? reminderLocalDay(now.getTime()) : todayISO();
  const cut = _driftDayMinus(today, DRIFT_SHOW_DAYS);
  const here = new Set((state.sessions || []).map(s => String(s && s.id)));
  // V197: one moved before this release has no business kept — the cloud list says, once read.
  const cj = state.cloudJobs, orgs = new Map(cj && cj.ok && cj.uid === me ? cj.jobs.map(j => [j.id, j.org || '']) : []);
  return list.jobs.filter(j => j.d >= cut && !here.has(j.id)).map(j => (j.b ? j : Object.assign(j, { b: orgs.get(j.id) || '' })))
    .sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
}

// A job the cloud no longer has (deleted, moved) — off the list.
function driftForget(id) {
  const list = _driftListLoad();
  const kept = list.jobs.filter(j => j.id !== String(id));
  if (kept.length === list.jobs.length) return;
  list.jobs = kept;
  _driftListSave(list);
}

function _driftRecord(going, me, today) {
  const list = _driftListLoad();
  const cut = _driftDayMinus(today, DRIFT_SHOW_DAYS);
  // Another account's list goes (a takeover clears it anyway — belt and braces).
  const keep = (list.u === me) ? list.jobs.filter(j => j.d >= cut) : [];
  const ids = new Set(going.map(s => String(s.id)));
  const jobs = keep.filter(j => !ids.has(j.id));
  // Only jobs within the window are worth a line (7 to 30 days old) — an older
  // one would never show.
  for (const s of going) if (String(s.date) >= cut) jobs.push(_driftSummary(s, today));
  _driftListSave({ u: me, jobs });
}

// ---- the line (6A) ---------------------------------------------------------------------
function driftNoteCount() {
  try {
    const n = parseInt(localStorage.getItem(DRIFT_NOTE_KEY) || '0', 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch (e) { return 0; }
}

function _driftNoteAdd(n) {
  try { localStorage.setItem(DRIFT_NOTE_KEY, String(driftNoteCount() + n)); } catch (e) { /* only a line */ }
}

function driftNoteDismiss() {
  try { localStorage.removeItem(DRIFT_NOTE_KEY); } catch (e) { /* only a line */ }
  render();
}

// ---- the run ------------------------------------------------------------------------------
// Called by sync.js after every sync run that finished well (syncPush). Returns
// a promise of how many drifted (0 when nothing ran). Never throws.
function driftAfterSync() {
  if (_driftBusy) return Promise.resolve(0);
  if (Date.now() - _driftLastAt < DRIFT_GAP_MS) return Promise.resolve(0);
  if (typeof _syncOffline === 'function' && _syncOffline()) return Promise.resolve(0);
  const first = driftCandidates(true);
  if (!first.length || typeof syncVerifyJobs !== 'function' || typeof syncPruneFilter !== 'function') return Promise.resolve(0);
  _driftBusy = true;
  _driftLastAt = Date.now();
  const ids = first.map(s => String(s.id));
  return syncVerifyJobs(ids).then((verified) => {
    // ⚠ Rule 27: no check against the cloud's real contents, no drift.
    if (!(verified instanceof Map)) return 0;
    return syncWhenIdle(() => {
      // ⚠ At the moment of removing: still a candidate (not opened meanwhile,
      // not on screen, switch still on) AND still exactly what the cloud holds.
      const still = new Set(driftCandidates(true).map(s => String(s.id)));
      const targets = (state.sessions || []).filter(s => s && ids.indexOf(String(s.id)) !== -1 && still.has(String(s.id)));
      if (!targets.length) return 0;
      const g = syncPruneFilter(targets, verified);
      if (!g.active || !g.clear.length) return 0;
      const me = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
      // MAP rule 5: the summary is written BEFORE the jobs go — after, they're gone.
      _driftRecord(g.clear, me, todayISO());
      const n = removeJobsFromPhone(g.clear.map(s => s.id));
      if (n) {
        _driftNoteAdd(n);
        if (state.view === 'sessions' && typeof _syncRepaintApp === 'function') _syncRepaintApp();
      }
      return n;
    });
  }, () => 0).then((n) => { _driftBusy = false; return n || 0; }, (e) => {
    _driftBusy = false;
    console.error('Drift step failed (non-fatal).', e);
    return 0;
  });
}

// ---- opening a drifted job (10A): the Cloud tab's look-only job -------------------------
function driftOpen(id) {
  const j = driftShown().find(x => x.id === String(id));
  if (!j || typeof _cloudLookStart !== 'function') return;
  const row = { key: j.id, id: j.id, mine: true, onPhone: false, title: j.t, client: j.c, date: j.d,
    items: j.n, fails: j.f, certNo: j.cert, locked: j.lk, org: j.b };
  _cloudLookStart(row, 'mine', 'drift');
}

// ---- the Jobs list ---------------------------------------------------------------------------
function driftNoteHTML() {
  const n = driftNoteCount();
  if (!n || typeof syncActive !== 'function' || !syncActive()) return '';
  const words = `${n} older job${n === 1 ? '' : 's'} moved to the cloud to keep this device light — one tap brings any back.`;
  return `
    <div class="backup-banner drift-banner" id="drift-note" role="status">
      <div class="backup-banner-body">
        <div class="backup-banner-text">${icon('cloud')} ${escapeHTML(words)}</div>
        <div class="backup-banner-actions">
          <button class="backup-banner-action primary" id="drift-note-cloud" data-action="jm-cloud-link">See them</button>
        </div>
      </div>
      <button class="backup-banner-dismiss" id="drift-note-dismiss" data-action="drift-note-dismiss" aria-label="Got it">×</button>
    </div>`;
}

function driftGroupHTML() {
  const forBiz = typeof businessJobFilter === 'function' ? businessJobFilter() : '';   // V197: one we can't place still shows
  const jobs = driftShown().filter(j => !forBiz || !j.b || j.b === forBiz);
  if (!jobs.length) return '';
  const cj = state.cloudJobs, me = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';   // V217
  const rows = new Map(cj && cj.ok && me && cj.uid === me ? cj.jobs.map(r => [String(r.id), r]) : []), find = certNeedFinder();
  const cards = jobs.map((j) => {
    // V175.1: the same lines as the phone's card — client; items · pass · fail.
    const dsplit = (typeof splitSiteSnapshot === 'function') ? splitSiteSnapshot(j.t) : { client: '', site: j.t };
    const dtitle = dsplit.site || j.t;
    const dclient = j.c || dsplit.client;
    const meta = [dclient ? escapeHTML(dclient) : '', `${j.n} item${j.n === 1 ? '' : 's'}`,
      j.p !== null && j.p !== undefined ? `<span class="pass-text">${j.p} pass</span>` : '',
      `<span class="fail-text">${j.f} fail</span>`].filter(Boolean).join(' · ');
    const tag = _driftTag(j, rows.get(j.id), find);   // V217
    const biz = typeof businessTagHTML === 'function' ? businessTagHTML(j.b) : '';   // V197
    return `
        <div class="session-card cloud-card drift-card">
          <div class="session-info" data-action="drift-open" data-arg="${escapeHTML(j.id)}">
            <div class="session-title cloud-title"><span class="drift-cloud" aria-label="In the cloud">${icon('cloud')}</span><span class="cloud-title-text">${escapeHTML(dtitle)}</span><span class="cloud-date">${escapeHTML(formatDate(j.d))}</span></div>
            <div class="session-meta">${meta}</div>
            ${biz || tag ? `<div class="session-meta cloud-tags">${biz}${tag}</div>` : ''}
          </div>
        </div>`;
  }).join('');
  return `
    <div class="drift-group" id="drift-group">
      <h2 class="drift-head">Last ${DRIFT_SHOW_DAYS} days &mdash; in the cloud</h2>
      <p class="muted drift-sub">Moved off this device to keep it light. Tap one to see it or bring it back.</p>
      ${cards}
    </div>`;
}

// ---- Settings → Phone Storage (4A) ------------------------------------------------------------
function driftSectionHTML() {
  const on = driftOn();
  return `
      <div class="settings-section" id="drift-section">
        <h2 class="h2">Move old jobs to the cloud</h2>
        <p class="muted">Finished jobs more than ${DRIFT_AGE_DAYS} days old move off this device by themselves, a few at a time, once they're safe in the cloud. The last ${DRIFT_SHOW_DAYS} days still show on the Jobs list, and one tap brings any job back. Jobs you've opened in the last ${DRIFT_SEEN_DAYS} days, unfinished jobs and retests being chased stay put. On by default.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Move old jobs to the cloud</div>
            <div class="toggle-row-sub">${on ? 'On' : 'Off'} &middot; this device only</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="drift-toggle" data-change-action="drift-toggle" ${on ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>`;
}
