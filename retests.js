/* PATGo — retests.js: the retest planner page (V190) and its phone side (V191). OPTIONAL SUBSYSTEM.
   (c) 2026 Peter Birchley. All rights reserved.

   R97 18A–23A (the page) and R99 (21 Dec, Peter: 1A–7A).
   - A "Retests" line in the Cloud tab (with the overdue + this month count) opens the page.
     Owner, Team leader and Office (a business of one: its Owner) — never an Engineer (9A).
   - One read (rpc retest_list: V189's retest_due + the latest mark per site + `off`), fresh
     for RETEST_FRESH_MS. V191: the last answer is kept on this device (RETESTS_KEY), so the
     page opens with no signal and says when it was read.
   - 3A the four counts (Overdue, This month, Next month, Booked) are Repeat sites only,
     and count what still needs doing: not in hand (a newer job, or one planned) and not
     marked. Past customers (not a Repeat site, due by now) are their own section with their own count.
   - 15A marks: Booked (4A: an optional date, which Plan it then starts on), Not now (a date
     to remind on), Declined (back next cycle), Lost (6A: hidden for good — the switch shows
     it — and the Repeat site tick left as it is). A mark belongs to the cycle it was made in
     (`due`): once a newer job moves the due month on, only Lost still applies.
   - Plan it: a team → V185's Plan a job, client, site and date filled; a sole trader (2A) →
     "Start a job", New job with the client and site filled.
   - 7A the site page edits contacts, Repeat site, period and notes with the same sheets as
     Settings → Clients (a business's list: places.js; your own: render-settings.js).
   - 5A on a computer the site page sits beside the table; narrower, the table folds two
     columns; narrower still it slides in over the table (styles.css .ret-*).

   V191 (R100, 21 Dec, Peter: 1A–7A; "Regular customer" is now "Repeat site" on screen — the
   stored names, `regular` and `r`, stay):
   - retestsMode() is the ONE answer to "do reminders go by the site or by the job here?".
       'local'    signed out, the tutorial, or no list read yet: the per-job tick, as V56 (7A)
       'planner'  Owner / Team leader / Office with the list on this device: the site's tick
       'none'     an Engineer only: neither (R97 9A; 4A: no banner for someone who can't act)
     ⚠ 'planner' waits for the first good answer, so a phone whose cloud hasn't the V191 SQL
     keeps its old reminders rather than showing nothing.
   - 4A the Jobs list's banner: overdue, this month and next month (V87's month before), on
     the switch each person already has (5A).
   - 6A a mark made with no signal waits here (`q`) and is sent first at the next run. It
     names the mark it was looking at (`seen`): someone else's newer one stays, and that is
     said (`told`) until OK. `ref`, the phone's own id, makes a second try the same mark.
   - 2A `off`: jobs ticked the old way that the list can't show, and why.
   - 3A the tick in Job settings is the job's site's (retestsTickHTML / retestsTickSet). */

const RETEST_FRESH_MS = 5 * 60 * 1000;
const RETEST_NOTE_MAX = 300;
const RETESTS_KEEP_MAX = 400000;   // characters of the copy kept on this device
const RETEST_MARK_KINDS = ['booked', 'notnow', 'declined', 'lost'];

let _ret = null;        // { uid, by: { [org]: { at, day, stamp, busy, data, failed, error, none } }, q, told, site: { key, busy, data, error }, edit }
let _retSheet = null;   // the mark sheet that is open: { close, busy }

function _retUid() { return (typeof _bizUid === 'function') ? _bizUid() : ''; }
function _retState() {
  const uid = _retUid();
  if (!_ret || _ret.uid !== uid) _ret = Object.assign({ uid, by: {}, q: [], told: [], site: null, edit: null }, _retLoad(uid));
  return _ret;
}
function _retUI() {
  if (!state.retests || typeof state.retests !== 'object') state.retests = { org: '', q: '', eng: '', reg: false, all: false, f: '', site: '', more: {} };
  return state.retests;
}
function _retOf(org) {
  const st = _retState();
  return st.by[org] || (st.by[org] = { at: 0, day: '', stamp: '', busy: false, data: null, failed: false, error: '' });
}
function _retToday() { return typeof reminderLocalDay === 'function' ? reminderLocalDay() : ''; }

// ---- kept on this phone (V191) ----------------------------------------------------------
// RETESTS_KEY { u, orgs: { [business]: { at, day, stamp, data } }, q: [mark waiting], told: [] }.
// Customers' contacts, so Reset and a handover take it with the work; never in a backup.
function _retClean(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.rows) || !/^\d{4}-\d{2}$/.test(String(d.month || ''))) return null;
  return { month: d.month, list: d.list === 'shared' ? 'shared' : 'own', rows: d.rows.filter(r => r && typeof r.id === 'string' && typeof r.due === 'string'),
    marks: (d.marks && typeof d.marks === 'object' && !Array.isArray(d.marks)) ? d.marks : {},
    off: (Array.isArray(d.off) ? d.off : []).filter(j => j && typeof j.id === 'string' && typeof j.u === 'string') };
}
function _retLoad(uid) {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(RETESTS_KEY) || 'null'); } catch (e) { raw = null; }
  const out = { by: {}, q: [], told: [] };
  if (!uid || !raw || typeof raw !== 'object' || raw.u !== uid) return out;
  const month = _retToday().slice(0, 7), orgs = raw.orgs && typeof raw.orgs === 'object' ? raw.orgs : {};
  Object.keys(orgs).forEach((org) => {
    const o = orgs[org], data = _retClean(o && o.data);
    if (!data) return;
    if (month > data.month) data.month = month;   // kept since last month: overdue is by today's
    out.by[org] = { at: Number(o.at) > 0 && Number(o.at) <= Date.now() ? Number(o.at) : 0, day: String(o.day || ''), stamp: typeof o.stamp === 'string' ? o.stamp : '', busy: false, data, failed: false, error: '' };
  });
  out.q = (Array.isArray(raw.q) ? raw.q : []).filter(q => q && typeof q.ref === 'string' && typeof q.o === 'string' && typeof q.site === 'string' && RETEST_MARK_KINDS.concat(['clear']).indexOf(q.k) !== -1);
  out.told = (Array.isArray(raw.told) ? raw.told : []).filter(t => t && typeof t.n === 'string');
  return out;
}
function _retSave() {
  const st = _retState(), orgs = {};
  if (!st.uid) return false;
  Object.keys(st.by).forEach((org) => { const x = st.by[org]; if (x.data) orgs[org] = { at: x.at, day: x.day, stamp: x.stamp, data: x.data }; });
  const put = (o) => { try { localStorage.setItem(RETESTS_KEY, JSON.stringify({ u: st.uid, orgs: o, q: st.q, told: st.told })); return true; } catch (e) { return false; } };
  // Room short, or a very long list: the marks waiting matter more than the copy.
  if (JSON.stringify(orgs).length <= RETESTS_KEEP_MAX && put(orgs)) return true;
  return put({});
}
// The marks still waiting, laid over what the cloud last said.
function _retOverlay(org) {
  const x = _retOf(org);
  if (!x.data) return;
  _retState().q.forEach((q) => {
    if (q.o !== org) return;
    if (q.k === 'clear') { delete x.data.marks[q.site]; return; }
    const m = { k: q.k, s: q.site, due: q.due, by: 'You', at: q.at, wait: true };
    if (q.on) m.on = q.on;
    if (q.note) m.n = q.note;
    x.data.marks[q.site] = m;
  });
}
// A business left, or no longer one of mine to plan for: its list off this phone.
function retestsKeep() {
  const st = _retState(), mine = retestsOrgs().map(b => b.id);
  if (!st.uid) return false;
  const gone = Object.keys(st.by).filter(o => st.by[o].data && mine.indexOf(o) === -1), q = st.q.filter(m => mine.indexOf(m.o) !== -1);
  if (!gone.length && q.length === st.q.length) return false;
  gone.forEach((o) => { delete st.by[o]; });
  st.q = q;
  _retSave();
  return true;
}

// ---- by the site, or by the job? (V191) --------------------------------------------------
let _retModeMemo = null;   // asked for every job card: worked out again only when something it rests on changed
function retestsMode() {
  if (typeof _tut !== 'undefined' && _tut) return 'local';
  if (typeof syncActive !== 'function' || !syncActive() || typeof businessList !== 'function') return 'local';
  let raw = null;
  try { raw = localStorage.getItem(BUSINESSES_KEY); } catch (e) { raw = null; }
  const st = _retState(), have = Object.keys(st.by).filter(o => st.by[o].data).sort().join(',');
  const key = st.uid + '|' + have + '|' + raw;
  if (_retModeMemo && _retModeMemo.key === key) return _retModeMemo.mode;
  let mode = 'local';
  try {
    const orgs = retestsOrgs();
    if (!businessList().length) mode = 'local';
    else if (!orgs.length) mode = 'none';
    else mode = orgs.every(b => st.by[b.id] && st.by[b.id].data) ? 'planner' : 'local';
  } catch (e) { return 'local'; }
  _retModeMemo = { key, mode };
  return mode;
}

// ---- who ------------------------------------------------------------------------------
function retestsOrgs() {
  if (typeof syncActive !== 'function' || !syncActive() || (typeof _tut !== 'undefined' && _tut)) return [];
  if (typeof businessList !== 'function') return [];
  let list = [];
  try { list = businessList(); } catch (e) { list = []; }
  return list.filter(b => b && ['owner', 'team_leader', 'office'].indexOf(b.role) !== -1
    && !(typeof businessIsAside === 'function' && businessIsAside(b)));
}
function retestsMay() { return retestsOrgs().length > 0; }
function retestsOrg() {
  const list = retestsOrgs(), ui = _retUI();
  if (list.some(b => b.id === ui.org)) return ui.org;
  const d = typeof businessDefault === 'function' ? businessDefault() : null;
  const hit = (d && list.find(b => b.id === d.id)) || list[0];
  return hit ? hit.id : '';
}
// A team plans through V185's Plan a job; a business of one starts a job (2A).
function retestsTeam(org) { return typeof assignChoices === 'function' && assignChoices().some(b => b.id === org); }

// ---- the read --------------------------------------------------------------------------
function retestsRead(org, force) {
  const x = _retOf(org);
  if (!org || x.busy) return Promise.resolve(false);
  if (!force && x.data && Date.now() - x.at < RETEST_FRESH_MS) return Promise.resolve(true);
  if (typeof _bizOffline === 'function' && _bizOffline()) { x.error = x.data ? 'No signal.' : 'No signal, so retests can’t be read just now.'; x.failed = true; _retPaint(); return Promise.resolve(false); }
  x.busy = true; x.error = ''; _retPaint();
  return retestsSend().then(() => (typeof _bizClient === 'function' ? _bizClient() : null))   // V191: what's waiting goes first
    .then((c) => c ? c.rpc('retest_list', { o: org, have: x.data ? x.stamp : '' }) : null)
    .then((res) => {
      const d = res && !res.error ? res.data : null, data = _retClean(d);
      if (data || (d && d.same === true && x.data)) {
        Object.assign(x, { at: Date.now(), day: _retToday(), failed: false, error: '' });
        if (data) { x.data = data; x.stamp = typeof d.stamp === 'string' ? d.stamp : ''; }
        _retOverlay(org);
        _retSave();
      } else {
        x.failed = true;
        x.error = /patgo_retest_role/.test(String((res && res.error && res.error.message) || '')) ? 'Only the Owner, a Team leader or the Office can see retests.'
          : (/retest_list/.test(String((res && res.error && res.error.message) || '')) ? 'The cloud needs updating for this page.' : 'Couldn’t read retests. Try again.');
      }
    })
    .catch(() => { x.failed = true; x.error = 'Couldn’t read retests. Try again.'; })
    .then(() => { x.busy = false; _retPaint(); return !x.failed; });
}

// V191: with the businesses (business.js) — every return to the app, but the list at most
// once a day by itself, and only for someone who has the banner on (5A).
function retestsOwed() { return _retState().q.length > 0; }
function retestsDaily() {
  retestsKeep();
  const today = _retToday();
  let run = retestsSend();
  if (!state.retestRemindersEnabled) return run;
  retestsOrgs().forEach((b) => {
    if (_retOf(b.id).day === today && _retOf(b.id).data) return;
    run = run.then(() => retestsRead(b.id, true)).then((ok) => { if (ok) _retJobsRepaint(); return ok; });
  });
  return run;
}
function _retJobsRepaint() {
  if (state.view === 'sessions' && state.jobsTab !== 'cloud' && !(state.newForm && state.newForm.show) && typeof _syncRepaintApp === 'function') _syncRepaintApp();
}

// ---- the marks waiting (V191 6A) --------------------------------------------------------
let _retSending = null;
function _retTell(st, q, why, m) {
  st.told = st.told.filter(t => !(t.o === q.o && t.site === q.site)).concat([{ o: q.o, site: q.site, n: q.n || 'A site', k: q.k, why, by: m ? String(m.by || '') : '', tk: m ? String(m.k || '') : '' }]).slice(-20);
  showToast(_retToldWords(st.told[st.told.length - 1]));
}
function _retToldWords(t) {
  const mine = String(_RET_MARK_WORDS[t.k] || 'mark');
  if (t.why !== 'changed') return `${t.n}: “${mine}” couldn’t be saved. The site isn’t on the list any more, or your role has changed.`;
  return t.tk ? `${t.n}: ${t.by || 'Someone'} marked it “${_RET_MARK_WORDS[t.tk] || t.tk}” before yours (“${mine}”) was sent. Theirs stays. Mark it again if yours should stand.`
    : `${t.n}: the mark you were changing was taken off before yours (“${mine}”) was sent. Mark it again if it should stand.`;
}
function _retPut(org, site, m) {
  const x = _retOf(org);
  if (!x.data) return;
  if (m && m.k && m.k !== 'clear') x.data.marks[site] = m; else delete x.data.marks[site];
  x.stamp = '';   // no longer what the cloud's stamp was for
}
function retestsSend() {
  if (_retSending) return _retSending;
  const st = _retState();
  if (!st.q.length || (typeof _bizOffline === 'function' && _bizOffline())) return Promise.resolve(false);
  let left = 200;
  const step = (c) => {
    const q = st.q[0];
    if (!q || _ret !== st || left-- <= 0) return true;
    return Promise.resolve(c.rpc('retest_mark_add', { o: q.o, site: q.site, k: q.k, due: q.due, on_d: q.on || null, note: q.note || '', ref: q.ref, seen: q.seen || null })).then((res) => {
      const d = res && !res.error ? res.data : null, msg = String((res && res.error && res.error.message) || '');
      const refused = /patgo_retest_(role|site|bad|full)/.test(msg);
      if (!refused && !(d && (d.mark || d.changed === true))) return false;   // no answer, no V191 SQL, signed out: it waits
      st.q = st.q.filter(w => w.ref !== q.ref);
      if (refused) { _retTell(st, q, 'refused', null); _retPut(q.o, q.site, null); _retOf(q.o).day = ''; }
      else if (d.changed === true) { _retTell(st, q, 'changed', d.mark); _retPut(q.o, q.site, d.mark); }
      else {
        // Changed again on this phone while this one was going: the new one follows it.
        st.q.forEach((w) => { if (w.o === q.o && w.site === q.site) w.seen = d.mark.id || null; });
        _retPut(q.o, q.site, d.mark);
      }
      _retOverlay(q.o);
      _retSave();
      return step(c);
    });
  };
  _retSending = Promise.resolve(_bizClient()).then((c) => step(c)).catch(() => false)
    .then((ok) => { _retSending = null; if (_ret === st) { _retPaint(); _retJobsRepaint(); } return ok; });
  return _retSending;
}
function retestsToldOK() { const st = _retState(); st.told = []; _retSave(); _retPaint(); }

// ---- the Jobs list's banner (V191 4A 5A) -------------------------------------------------
// Every business planned for, together: Repeat sites still to do, and jobs not on the list.
function retestsBannerCounts() {
  const out = { overdue: 0, month: 0, next: 0, off: 0, told: _retState().told.length, org: '' };
  retestsOrgs().forEach((b) => {
    const x = _retOf(b.id);
    if (!x.data) return;
    const c = retestsModel(x.data, { all: true }, _retToday()).counts, off = x.data.off.length;
    out.overdue += c.overdue; out.month += c.month; out.next += c.next; out.off += off;
    if (!out.org && (c.overdue || c.month || c.next || off)) out.org = b.id;
  });
  out.due = out.overdue + out.month + out.next;
  return out;
}
function retestsBannerHTML() {
  if (!state.retestRemindersEnabled || retestsMode() !== 'planner') return '';
  const c = retestsBannerCounts();
  if (!c.due && !c.off && !c.told) return '';
  const words = [c.overdue ? `${c.overdue} overdue` : '', c.month ? `${c.month} this month` : '', c.next ? `${c.next} next month` : '',
    c.off ? `${c.off} not on the list yet` : '', c.told ? `${c.told} mark${c.told === 1 ? '' : 's'} not saved` : ''].filter(Boolean).map(w => w.replace(/ /g, '\u00a0')).join(' · ');   // a count never splits from its words
  return `
    <div class="cal-banner ${c.overdue ? 'cal-overdue' : 'cal-due-soon'}" id="retests-banner" role="status">
      <span class="cal-banner-text">${icon('bell')} Retests: ${escapeHTML(words)}</span>
      <button class="cal-banner-action" data-action="retests-open" data-arg="phone">View</button>
    </div>`;
}

// ---- Job settings: the job's site (V191 3A) -----------------------------------------------
// { org, site, shared } — or { why } when there's nothing to tick yet; null: not theirs to set.
function _retTickSite(sess) {
  if (!sess || sess[DEMO_SESSION_FLAG] || typeof businessOfJob !== 'function') return null;
  const org = businessOfJob(sess);
  if (!retestsOrgs().some(b => b.id === org)) return null;
  const site = siteForSession(sess), shared = typeof placesOn === 'function' && placesOn(org);
  if (!site) return { why: splitSiteSnapshot(sess.site).site && (sess.siteId || splitSiteSnapshot(sess.site).client) ? `This job’s site isn’t on your Clients list yet. Add it in ${clientsPath()}.` : 'Add a site to this job first. Retests go by the site.' };
  if (shared && site.shared !== org) return { why: `This job’s site isn’t on the business’s list yet. Add it in ${clientsPath()}.` };
  if (site.waiting) return { why: 'This site is new and hasn’t reached the cloud yet. It can be ticked once it has.' };
  return { org, site, shared };
}
function retestsTickHTML(sess) {
  const t = _retTickSite(sess);
  if (!t) return '';
  if (t.why) return `
        <div class="lock-toggle-row" id="retests-tick">
          <div class="lock-toggle-text"><div class="lock-toggle-title">${icon('bell')} Repeat site</div>
            <div class="lock-toggle-sub">${escapeHTML(t.why)}</div></div>
        </div>`;
  const d = placeDetailsOf(t.site), every = d.e || defaultRetestMonths();
  const due = d.r ? retestMonthLabel(sess.date, every) : '';
  const choices = PLACE_EVERY_CHOICES.indexOf(every) === -1 ? PLACE_EVERY_CHOICES.concat([every]).sort((a, b) => a - b) : PLACE_EVERY_CHOICES;
  return `
        <div class="lock-toggle-row" id="retests-tick">
          <div class="lock-toggle-text"><div class="lock-toggle-title">${icon('bell')} Repeat site</div>
            <div class="lock-toggle-sub">${d.r ? `${escapeHTML(t.site.name)} stays on the Retests list${due ? `. From this job, it’s due <strong>${escapeHTML(due)}</strong>` : ''}.` : `Keeps ${escapeHTML(t.site.name)} on the Retests list, so you’re reminded when it’s due.`}</div></div>
          <label class="toggle-switch">
            <input type="checkbox" id="retests-tick-on" aria-label="Repeat site" data-change-action="retests-tick"${d.r ? ' checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
        ${d.r ? `<label class="label" for="retests-tick-every">Retest every</label>
        <select class="input" id="retests-tick-every" data-change-action="retests-tick-every">${choices.map(n => `<option value="${n}"${n === every ? ' selected' : ''}>${n} month${n === 1 ? '' : 's'}</option>`).join('')}</select>
        <p class="muted" style="margin:6px 0 0;font-size:0.75rem">For the site, so every job there goes by it.</p>` : ''}`;
}
let _retTickBusy = false;
function retestsTickSet(on, months) {
  const sess = activeSession(), t = _retTickSite(sess);
  if (!t || t.why || _retTickBusy) { render(); return Promise.resolve(false); }
  const was = placeDetailsOf(t.site), e = on ? (cleanEvery(months) || was.e || (sess.retestTrack ? cleanEvery(sess.retestMonths) : 0) || defaultRetestMonths()) : 0;
  const stale = () => { const x = _retOf(t.org); x.at = 0; x.day = ''; x.failed = false; const r = x.data && x.data.rows.find(v => v.id === t.site.id); if (r) { if (on) { r.r = true; r.e = e; if (r.on) r.due = retestsMonthAdd(String(r.on).slice(0, 7), e) || r.due; } else { delete r.r; delete r.e; } x.stamp = ''; } _retSave(); };
  if (!t.shared) {
    withPlaceDetails(t.site, placeDetailsLong(Object.assign({}, was, { r: on, e })), true);
    save(); stale(); render();
    return Promise.resolve(true);
  }
  _retTickBusy = true;
  const d = { r: on, e: on ? e : null }, seen = { r: was.r ? true : null, e: was.r ? (was.e || null) : null };
  return _bizCall('place_details', { o: t.org, place: t.site.id, d, was: seen }, 'You need a signal to change a Repeat site on the shared list.').then((r) => {
    if (r && r.changed === true) showToast(`${(r.row && r.row.db) || 'Someone'} changed this site just now. Theirs is shown.`);
    if (r) stale();
    return (r ? placesRefresh() : Promise.resolve(false)).then(() => !!r && r.changed !== true);
  }).then((ok) => { _retTickBusy = false; render(); return ok; }, () => { _retTickBusy = false; render(); return false; });
}

// ---- months ------------------------------------------------------------------------------
function retestsMonthAdd(ym, n) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  if (!m) return '';
  const i = Number(m[1]) * 12 + Number(m[2]) - 1 + n;
  return `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`;
}
function retestsMonthName(ym, short) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  if (!m) return '';
  const name = UK_MONTH_NAMES[Number(m[2]) - 1] || '';
  return (short ? name.slice(0, 3) : name) + ' ' + m[1];
}

// ---- the model ---------------------------------------------------------------------------
// The mark that applies to a row today: Lost whatever the cycle; the others only in the
// cycle they were made in; Not now only until its date.
function retestMarkActive(m, r, today) {
  if (!m || RETEST_MARK_KINDS.indexOf(m.k) === -1) return '';
  if (m.k === 'lost') return 'lost';
  if (m.due !== r.due) return '';
  if (m.k === 'notnow') return (typeof m.on === 'string' && m.on > today) ? 'notnow' : '';
  return m.k;
}

function retestsModel(data, ui, today) {
  const out = { month: '', next: '', hidden: 0, soonest: null, counts: { overdue: 0, month: 0, next: 0, booked: 0, past: 0 },
    groups: { overdue: [], month: [], next: [], later: [], past: [] }, engineers: [], total: 0 };
  if (!data || !Array.isArray(data.rows)) return out;
  const month = data.month, next = retestsMonthAdd(month, 1);
  out.month = month; out.next = next;
  const q = String(ui.q || '').trim().toLowerCase(), eng = {};
  data.rows.forEach((r0) => {
    const m = data.marks ? data.marks[r0.id] : null;
    const act = retestMarkActive(m, r0, today);
    const regular = r0.r === true;
    if (!act && !r0.next && r0.due > month && !(out.soonest && out.soonest.due <= r0.due)) out.soonest = r0;   // V207 (c6)
    const bucket = regular ? (r0.due < month ? 'overdue' : (r0.due === month ? 'month' : (r0.due === next ? 'next' : 'later')))
      : (r0.due <= month ? 'past' : '');
    if (!bucket) return;
    const todo = !r0.next && !act;
    const r = Object.assign({}, r0, { mark: act ? m : null, act, bucket, todo });
    if (r.who) eng[r.who] = true;
    if (regular && todo && bucket !== 'later') out.counts[bucket]++;
    if (regular && act === 'booked' && !r.next) out.counts.booked++;
    if (bucket === 'past' && todo) out.counts.past++;
    if (act === 'declined' || act === 'lost' || act === 'notnow') { out.hidden++; if (!ui.all) return; }   // V207 (c7): Not now too, as its words say
    if (ui.eng && r.who !== ui.eng) return;
    if (ui.reg && !regular) return;
    if (ui.f === 'booked' ? !(regular && act === 'booked' && !r.next) : (ui.f && !(r.bucket === ui.f && todo))) return;
    if (q && [r.n, r.c, r.cn, r.cp, r.ce, r.ccn, r.ccp, r.cce, r.who].join(' ').toLowerCase().indexOf(q) === -1) return;
    out.groups[bucket].push(r);
    out.total++;
  });
  out.engineers = Object.keys(eng).sort((a, b) => a.localeCompare(b));
  return out;
}

// The overdue + this month count for the Cloud tab's line (Regular customers, still to do).
function retestsDueCount(org) {
  const x = _retOf(org);
  if (!x.data) return null;
  const c = retestsModel(x.data, { all: true }, typeof reminderLocalDay === 'function' ? reminderLocalDay() : '').counts;
  return c.overdue + c.month;
}

// ---- the Cloud tab's line ------------------------------------------------------------------
function retestsLineHTML() {
  if (!retestsMay()) return '';
  const org = retestsOrg(), x = _retOf(org);
  if (!x.busy && (!x.data || Date.now() - x.at >= RETEST_FRESH_MS) && !x.failed) setTimeout(() => retestsRead(org, false), 0);
  const n = retestsDueCount(org);
  return `<button class="pm-look-link bin-line certs-line" id="retests-line" data-action="retests-open">${icon('bell')} Retests<span class="retests-count" id="retests-count"${n ? '' : ' hidden'}>${n || ''}</span> ${icon('chevron-right', 'ic-trail')}</button>`;
}

function retestsOpen(from) {
  const ui = _retUI();
  ui.from = from === 'phone' ? 'phone' : '';   // V191: Back goes where it was opened from
  if (ui.from) ui.org = retestsBannerCounts().org || ui.org;
  ui.q = ''; ui.f = ''; ui.site = ''; ui.more = {};
  setView('retests');
  retestsRead(retestsOrg(), false);
}
function retestsBack() { const ui = _retUI(); ui.site = ''; goBack(() => { state.jobsTab = ui.from === 'phone' ? 'phone' : 'cloud'; setView('sessions'); }); }   // V224.1
function retestsOrgSet(v) { const ui = _retUI(); ui.org = v; ui.site = ''; ui.eng = ''; render(); retestsRead(retestsOrg(), false); }
function retestsRefresh() { const org = retestsOrg(); _retOf(org).failed = false; retestsRead(org, true); }
function retestsFilter(k) { const ui = _retUI(); ui.f = ui.f === k ? '' : (['overdue', 'month', 'next', 'booked'].indexOf(k) !== -1 ? k : ''); _retPaint(true); }
function retestsToggle(k) { const ui = _retUI(); if (k === 'reg' || k === 'all') ui[k] = !ui[k]; _retPaint(true); }
function retestsEng(v) { _retUI().eng = String(v || ''); _retPaint(true); }
function retestsSearch(v) { _retUI().q = String(v || ''); _retPaint(true); }
function retestsMore(k) { const ui = _retUI(); ui.more[k] = !ui.more[k]; _retPaint(true); }

// ---- painting ------------------------------------------------------------------------------
// In place (the search box keeps its keyboard). The line's count in the Cloud tab too.
function _retPaint(listOnly) {
  if (typeof document === 'undefined') return;
  if (!listOnly && typeof officeCountsPaint === 'function') officeCountsPaint();   // V192: the office menu's
  const org = retestsOrg();
  if (state.view === 'sessions') {
    const el = document.getElementById('retests-count');
    if (el) { const n = retestsDueCount(org); el.textContent = n ? String(n) : ''; el.hidden = !n; }
    return;
  }
  if (state.view !== 'retests') return;
  const area = document.getElementById('retests-area');
  pageAgainPaint(_retOf(org).busy, _retOf(org).at);
  if (area) area.innerHTML = _retAreaHTML(org);
  if (listOnly) return;
  const side = document.getElementById('retests-site');
  if (side) side.innerHTML = _retSiteBodyHTML(org);
}

function renderRetests() {
  const ui = _retUI(), org = retestsOrg(), list = retestsOrgs(), st = _retState();
  // 7A: a sheet from Settings → Clients was open; once it closes, read the page again
  // (contacts, Regular, period may have changed), and give Settings → Clients its list back.
  const open = (state.placesUI && state.placesUI.dialog) || (state.clientsPage && ((state.clientsPage.siteDialog && state.clientsPage.siteDialog.mode) || (state.clientsPage.clientDialog && state.clientsPage.clientDialog.mode)));
  if (st.edit && !open) {
    if (st.edit.scope !== undefined && state.placesUI) state.placesUI.scope = st.edit.scope;
    const own = st.edit.kind === 'own';
    if (st.edit.site) _retRowTake(org, st.edit.site, own);
    st.edit = null;
    // V207 (c8): your own list is sent with the next sync, so a read before that brings the old month back.
    setTimeout(() => {
      const sent = own && typeof syncWhenIdle === 'function' && typeof syncPush === 'function' ? Promise.resolve(syncWhenIdle(() => syncPush({ pull: true }))).catch(() => null) : Promise.resolve();
      sent.then(() => retestsRead(org, true));
    }, 0);
  }
  const picker = list.length > 1 ? `
      <label class="cloud-scope" for="retests-scope">
        <span class="cloud-scope-label">For</span>
        <select class="cloud-scope-select" id="retests-scope" data-change-action="retests-scope" aria-label="For">${
          list.map(b => `<option value="${escapeHTML(b.id)}"${b.id === org ? ' selected' : ''}>${escapeHTML(businessLabel(b))}</option>`).join('')}</select>
      </label>` : '';
  const site = ui.site ? _retRow(org, ui.site) : null;
  const dialogs = st.edit ? ((st.edit.kind === 'places' && typeof _placesDialogHTML === 'function') ? _placesDialogHTML(org)
    : (typeof renderClientSiteDialogHTML === 'function' ? renderClientSiteDialogHTML() : '')) : '';
  // V194: with a menu there is no Back to press, and the title is the other pages' (office.js).
  const wide = typeof officeWide === 'function' && officeWide();
  const again = pageAgainHTML('retests-refresh', _retOf(org).busy, _retOf(org).at);
  return `<div class="screen screen-wide ret-screen">
    ${wide ? officeHeadHTML('Retests', '', again) : pageTopHTML({ title: 'Retests', back: 'retests-back', right: again })}
    ${picker}
    <div class="ret-wrap${site ? ' has-site' : ''}">
      <div class="ret-main">
        <div class="sessions-search-row cloud-search-row ret-search">
          <input aria-label="Search retests" type="search" class="search-input" id="retests-search" data-input-action="retests-search" placeholder="Search client, site or contact" value="${escapeHTML(ui.q)}" autocomplete="off">
          ${wide ? '' : filterBtnHTML('retests-filter-btn', 'retests-filter-open')}
        </div>
        <div id="retests-area">${_retAreaHTML(org)}</div>
      </div>
      ${site ? `<div class="ret-site-backdrop" data-action="retests-site-close"></div>
      <aside class="ret-site" id="retests-site" aria-label="Site">${_retSiteBodyHTML(org)}</aside>` : ''}
    </div>
    ${dialogs}
  </div>`;
}

// V207 (c8): a site just changed here is right on the page at once: its tick, how often, and so its month.
function _retRowTake(org, id, own) {
  const r = _retRow(org, id), site = own ? siteById(id) : (typeof placesOf === 'function' ? (placesOf(org).sites || []).find(s => s.id === id) : null);
  if (!r || !site) return;
  const d = placeDetailsOf(site);
  if (d.r) { r.r = true; r.e = d.e || r.e; if (d.e && r.on) r.due = retestsMonthAdd(String(r.on).slice(0, 7), d.e) || r.due; } else { delete r.r; delete r.e; }
  _retOf(org).stamp = '';
}
function _retRow(org, id) {
  const x = _retOf(org);
  return (x.data && x.data.rows.find(r => r.id === id)) || null;
}
function _retCount(k, n, label, on) {
  return `<button class="ret-count ret-count-${k}${n ? ' has-n' : ''}${on ? ' is-on' : ''}" data-action="retests-filter" data-arg="${k}" aria-pressed="${on ? 'true' : 'false'}"><strong>${n}</strong> ${label}</button>`;
}

function _retAreaHTML(org) {
  const x = _retOf(org), ui = _retUI();
  const again = '<button class="btn-secondary cloud-retry" data-action="retests-refresh">Try again</button>';
  if (!x.data) return x.busy || !x.error ? waitHTML('<p class="muted pm-note" role="status">Reading the cloud…</p>')
    : `<p class="pm-note pm-error" id="retests-error" role="status">${escapeHTML(x.error)}</p>${again}`;
  const today = typeof reminderLocalDay === 'function' ? reminderLocalDay() : '';
  const m = retestsModel(x.data, ui, today), c = m.counts;
  const wide = typeof officeWide === 'function' && officeWide();
  const engs = m.engineers.length > 1 ? `<label class="ret-eng"><span class="sr-only">Engineer last there</span><select class="input ret-select" id="retests-eng" data-change-action="retests-eng" aria-label="Engineer last there">
      <option value="">Engineer: anyone</option>${m.engineers.map(e => `<option value="${escapeHTML(e)}"${e === ui.eng ? ' selected' : ''}>${escapeHTML(e)}</option>`).join('')}</select></label>` : '';
  const chip = (k, label, on) => `<button class="cloud-chip${on ? ' is-on' : ''}" data-action="retests-toggle" data-arg="${k}" aria-pressed="${on ? 'true' : 'false'}">${label}</button>`;
  // V191: the kept copy says when it was read; what's waiting, and what couldn't be saved.
  const read = x.at ? ` This is the list as read on ${formatDate(_retDay(x.at))} at ${_retTime(x.at)}.` : '';
  const waits = _retState().q.filter(q => q.o === org).length;
  const told = _retState().told.filter(t => t.o === org);
  const said = (told.length ? `<div class="ret-told" id="retests-told" role="status">${told.map(t => `<p>${escapeHTML(_retToldWords(t))}</p>`).join('')}<button class="btn-secondary" data-action="retests-told-ok">OK</button></div>` : '')
    + (waits ? `<p class="muted pm-note" id="retests-waits" role="status">${waits} mark${waits === 1 ? '' : 's'} waiting for a signal.</p>` : '');
  const trouble = x.error || (typeof _bizOffline === 'function' && _bizOffline() ? 'No signal.' : '');
  const note = trouble ? `<p class="pm-note pm-error" role="status">${escapeHTML(trouble + read)}</p>` : (x.busy ? '<p class="muted pm-note" role="status">Reading again…</p>' : '');
  const head = `
    <div class="ret-counts" role="group" aria-label="Filter by">
      ${_retCount('overdue', c.overdue, 'overdue', ui.f === 'overdue')}${_retCount('month', c.month, 'this month', ui.f === 'month')}${_retCount('next', c.next, 'next month', ui.f === 'next')}${_retCount('booked', c.booked, 'booked', ui.f === 'booked')}
    </div>
    ${wide ? `<div class="ret-filters">${engs}${chip('reg', 'Repeat sites only', ui.reg)}${chip('all', `Show not now, declined and lost${m.hidden ? ` (${m.hidden})` : ''}`, ui.all)}</div>` : filterTagsHTML(_retTags(ui))}${note}${said}`;
  const sec = (k, title, cls) => m.groups[k].length ? `<h2 class="ret-h ret-h-${cls || k}">${escapeHTML(title)}, ${m.groups[k].length} site${m.groups[k].length === 1 ? '' : 's'}</h2>${wide ? _retTableHTML(org, m.groups[k]) : _retCardsHTML(org, m.groups[k])}` : '';
  const fold = (k, title) => {
    const n = m.groups[k].length;
    if (!n) return '';
    return ui.more[k] ? sec(k, title) + `<button class="pm-look-link ret-fold-btn" data-action="retests-more" data-arg="${k}">Hide ${escapeHTML(title)}</button>`
      : `<button class="btn-secondary ret-more" data-action="retests-more" data-arg="${k}">${escapeHTML(title)}, ${n} site${n === 1 ? '' : 's'}</button>`;
  };
  const off = (ui.f || ui.reg || ui.eng || ui.q || !x.data.off.length) ? '' : _retOffHTML(x.data.off);
  const body = [
    off,
    sec('overdue', 'Overdue'),
    sec('month', 'Due ' + retestsMonthName(m.month)),
    sec('next', 'Due ' + retestsMonthName(m.next)),
    fold('later', retestsMonthName(retestsMonthAdd(m.month, 2)) + ' onwards'),
    fold('past', `Past customers${c.past ? ' (' + c.past + ' due)' : ''}`)
  ].join('');
  const empty = !m.total && !off ? _retEmptyHTML(x, ui, m) : '';
  return head + body + empty;
}

// V207 (c6): an empty page says why, what comes next, and how a site gets here.
function _retEmptyHTML(x, ui, m) {
  if (!x.data.rows.length) return emptyStateHTML('bell', 'No retests yet', 'A site joins by itself once it has a finished job, and shows here when it’s due again.', '', '', 'retests-empty');
  if (ui.q || ui.f || ui.reg || ui.eng) return '<p class="muted pm-note" id="retests-empty">Nothing matches.</p>';
  const s = m.soonest;
  return emptyStateHTML('bell', 'Nothing is due yet', `${s ? `Next is ${s.n || 'a site'}, in ${retestsMonthName(s.due)}. ` : ''}Tick Repeat site on a site under ${clientsPath().replace(/<[^>]+>/g, '')} and it stays on this list.`, '', '', 'retests-empty');
}
// V223 (s4): on a phone, what narrows the list is behind Filter, as on Business; what is on shows as a tag.
function _retTags(ui) {
  return [ui.eng ? ['retests-eng-off', '', ui.eng] : null, ui.reg ? ['retests-toggle', 'reg', 'Repeat sites only'] : null, ui.all ? ['retests-toggle', 'all', 'Not now, declined and lost too'] : null].filter(Boolean);
}
function retestsFilterOpen() { if (_retOf(retestsOrg()).data) filterSheetOpen(_retFilterHTML, _retFilterTap); }
function _retFilterHTML() {
  const ui = _retUI(), x = _retOf(retestsOrg()), m = retestsModel(x.data, ui, reminderLocalDay());
  const eng = m.engineers.length > 1 ? cfGroup('Last tested by', [cfChip('eng', '', 'Anyone', !ui.eng)].concat(m.engineers.map(e => cfChip('eng', e, e, ui.eng === e)))) : '';
  return cfSheetHTML(_retTags(ui).length, eng + cfGroup('Only show', [cfChip('reg', '', 'Repeat sites', ui.reg)])
    + cfGroup('Show as well', [cfChip('all', '', `Not now, declined and lost${m.hidden ? ` (${m.hidden})` : ''}`, ui.all)]), `Show ${m.total} site${m.total === 1 ? '' : 's'}`);
}
function _retFilterTap(what, arg) {
  if (what === 'eng') retestsEng(arg);
  else if (what === 'reg' || what === 'all') retestsToggle(what);
  else if (what === 'clear') { Object.assign(_retUI(), { eng: '', reg: false, all: false }); _retPaint(true); }
}
// One site: the job card's shape, what was found last time, and one clear button. The rest (who to
// ring, the marks, its past jobs) is on the site's own page, a tap away.
function _retCardsHTML(org, rows) {
  const sel = _retUI().site;
  return rows.map((r) => {
    const s = _retStatus(r), by = _retByLine(s.by), nx = r.next, id = escapeHTML(r.id), items = Number(r.items) || 0, fails = Number(r.fails) || 0;
    const first = (n) => String(n || 'Someone').split(' ')[0];
    const when = nx && (nx.k === 'started' ? 'started' : nx.on ? escapeHTML(formatDate(nx.on)) : 'any day');
    const how = nx ? jobWhoHTML(nx.who, false, false, `${escapeHTML(first(nx.who))}, <span class="ret-day">${when}</span>`)
      : `<span class="job-state ret-says-${s.cls}">${escapeHTML(s.text)}</span>${by ? `<span class="jc-note">${escapeHTML(by)}</span>` : ''}`;
    return `<div class="session-card cloud-card job-card ret-card${r.id === sel ? ' is-selected' : ''}">
      <div class="session-info" data-action="retests-site" data-arg="${id}">
        <div class="jc-top">
          <div class="jc-name"><button class="ret-site-btn session-title" data-action="retests-site" data-arg="${id}">${escapeHTML(r.n)}</button><div class="jc-client">${escapeHTML(r.c || 'No client')}</div></div>
          <div class="jc-right"><span class="cloud-date">Due ${escapeHTML(retestsMonthName(r.due, true))}</span></div>
        </div>
        <div class="jc-low"><div class="jc-client">Last tested ${escapeHTML(formatDate(r.on))}</div><div class="session-meta jc-counts">${jobCountsHTML(items, Math.max(0, items - fails), fails, '')}</div></div>
      </div>
      <div class="ret-foot"><div class="ret-how">${how}</div>${_retPlanBtn(org, r, true)}</div>
    </div>`;
  }).join('');
}
function _retDay(at) { const d = new Date(at); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function _retTime(at) { const d = new Date(at); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

// V191 (2A): jobs ticked for a reminder before V191 that the list can't show, and why.
function _retOffHTML(list) {
  const why = (j) => j.why === 'lock' ? 'Finish the job and its site joins the list.'
    : (j.why === 'list' ? `Its site isn’t on the Clients list. Add it in ${clientsPath()}.`
      : (j.lk ? 'It has no site. Reopen it, add one in Job settings, then finish it again.' : 'It has no site. Add one in Job settings, then finish the job.'));
  return `<h2 class="ret-h" id="retests-off">Not on the list yet</h2>
    <p class="muted pm-note">Jobs you asked to be reminded about that need something first.</p>
    ${list.map((j, i) => `<div class="ret-off">
      <div class="ret-off-text"><b>${escapeHTML(j.n || 'No name')}</b>
        <div class="ret-sub">${escapeHTML(formatDate(j.on))} · ${escapeHTML(j.who || 'Someone')} · due ${escapeHTML(retestsMonthName(j.due))}</div>
        <div class="ret-sub">${escapeHTML(why(j))}</div></div>
      <div class="ret-off-btns"><button class="btn-secondary" data-action="retests-off-open" data-arg="${i}">Open</button>
        <button class="pm-look-link" data-action="retests-off-drop" data-arg="${i}">Stop reminding me</button></div>
    </div>`).join('')}`;
}
function _retOffRow(i) { const x = _retOf(retestsOrg()); return (x.data && x.data.off[Number(i)]) || null; }
function retestsOffOpen(i) {
  const j = _retOffRow(i), org = retestsOrg();
  if (!j) return;
  if (j.u === _retUid() && state.sessions.some(s => s.id === j.id)) { openSession(j.id); return; }
  if (typeof _cloudLookStart !== 'function') return;
  _cloudLookStart({ key: 'retest:' + j.u + '/' + j.id, user: j.u, id: j.id, title: j.n || '', client: '', date: j.on, mine: false, onPhone: false,
    photos: 0, locked: !!j.lk, who: { name: j.who || 'Someone' }, retest: { org } }, org, 'retest');
}
function retestsOffDrop(i) {
  const j = _retOffRow(i), org = retestsOrg();
  if (!j) return Promise.resolve(false);
  return _bizCall('retest_tick_off', { o: org, holder: j.u, job: j.id }, 'You need a signal for this.').then((r) => {
    if (r === null) return false;
    const x = _retOf(org);
    if (x.data) { x.data.off = x.data.off.filter(v => v !== j); x.stamp = ''; _retSave(); }
    _retPaint();
    showToast('No more reminders for that job');
    return true;
  });
}

function _retStatus(r) {
  const nx = r.next;
  if (nx) {
    const on = nx.on ? ', ' + formatDate(nx.on) : '';
    return nx.k === 'started' ? { cls: 'started', text: `Started, ${nx.who || 'Someone'}${on}` } : { cls: 'planned', text: `Planned, ${nx.who || 'Someone'}${on}` };
  }
  const mk = r.mark;
  if (r.act === 'booked') return { cls: 'booked', text: 'Booked' + (mk.on ? ', ' + formatDate(mk.on) : ''), by: mk };
  if (r.act === 'notnow') return { cls: 'notnow', text: 'Not now, until ' + formatDate(mk.on), by: mk };
  if (r.act === 'declined') return { cls: 'declined', text: 'Declined', by: mk };
  if (r.act === 'lost') return { cls: 'lost', text: 'Lost customer', by: mk };
  return { cls: 'todo', text: 'Not planned yet' };
}
function _retByLine(mk) { return mk && mk.wait ? 'You · waiting for a signal' : mk && mk.by ? `${mk.by}${mk.at ? ' · ' + formatDate(String(mk.at).slice(0, 10)) : ''}` : ''; }
function _retContact(r) {
  const name = r.cn || r.ccn || '', phone = r.cp || r.ccp || '', mail = r.ce || r.cce || '';
  return { name, phone, mail };
}
function _retPlanBtn(org, r, small) {
  const cls = small ? ' ret-plan-sm' : '';
  if (r.next) return (r.next.k === 'planned' && retestsTeam(org)) ? `<button class="btn-secondary ret-plan${cls}" data-action="retests-open-plan">Open plan</button>` : '';
  if (r.act === 'lost') return '';
  return `<button class="btn-primary ret-plan${cls}" data-action="retests-plan" data-arg="${escapeHTML(r.id)}">${retestsTeam(org) ? 'Plan it' : 'Start a job'}</button>`;
}

function _retTableHTML(org, rows) {
  const sel = _retUI().site;
  const tr = rows.map((r) => {
    const s = _retStatus(r), ct = _retContact(r), by = _retByLine(s.by);
    const contact = ct.name || ct.phone || ct.mail ? `<div>${escapeHTML(ct.name || ct.phone || ct.mail)}</div>${ct.name && (ct.phone || ct.mail) ? `<div class="ret-sub">${escapeHTML(ct.phone || ct.mail)}</div>` : ''}` : '<span class="ret-sub">No contact</span>';
    const fails = `${r.fails || 0} fail${r.fails === 1 ? '' : 's'}`;
    return `<tr class="ret-row${r.id === sel ? ' is-sel' : ''}" data-action="retests-site" data-arg="${escapeHTML(r.id)}">
      <td class="ret-c-due"><b>${escapeHTML(retestsMonthName(r.due, true))}</b></td>
      <td class="ret-c-site"><button class="ret-site-btn" data-action="retests-site" data-arg="${escapeHTML(r.id)}">${escapeHTML(r.n)}</button>
        <div class="ret-sub">${escapeHTML(r.c || 'No client')}${r.r === true ? ' · <span class="ret-reg">Repeat</span>' : ''}</div>
        <div class="ret-sub ret-fold">${escapeHTML([ct.name, ct.phone || ct.mail].filter(Boolean).join(' · ') || 'No contact')}</div></td>
      <td class="ret-c-last"><div>${escapeHTML(formatDate(r.on))}</div><div class="ret-sub">${escapeHTML(r.who || '')}<span class="ret-fold"> · ${r.items || 0} item${r.items === 1 ? '' : 's'} · ${fails}</span></div></td>
      <td class="ret-c-items"><div>${r.items || 0}</div><div class="ret-sub">${fails}</div></td>
      <td class="ret-c-contact">${contact}</td>
      <td class="ret-c-status"><span class="ret-chip ret-chip-${s.cls}">${escapeHTML(s.text)}</span>${by ? `<div class="ret-sub">${escapeHTML(by)}</div>` : ''}</td>
      <td class="ret-c-act">${_retPlanBtn(org, r, true)}</td>
    </tr>`;
  }).join('');
  return `<div class="ret-table-wrap"><table class="ret-table">
    <thead><tr><th scope="col" class="ret-c-due">Due</th><th scope="col" class="ret-c-site">Client and site</th><th scope="col" class="ret-c-last">Last tested</th>
      <th scope="col" class="ret-c-items">Items</th><th scope="col" class="ret-c-contact">Contact</th><th scope="col" class="ret-c-status">Status</th><th scope="col" class="ret-c-act"><span class="sr-only">Plan</span></th></tr></thead>
    <tbody>${tr}</tbody></table></div>`;
}

// ---- the site page -------------------------------------------------------------------------
function retestsSite(id) {
  const ui = _retUI(), org = retestsOrg();
  if (!_retRow(org, id)) return;
  ui.site = id;
  render();
  retestsSiteRead(org, id, false);
  if (typeof document !== 'undefined') { const el = document.getElementById('retests-site'); if (el && el.focus) { el.setAttribute('tabindex', '-1'); el.focus(); } }
}
function retestsSiteClose() { _retUI().site = ''; render(); }

function retestsSiteRead(org, id, force) {
  const st = _retState(), key = org + '|' + id;
  if (st.site && st.site.key === key && (st.site.busy || (st.site.data && !force))) return Promise.resolve(true);
  if (typeof _bizOffline === 'function' && _bizOffline()) { st.site = { key, busy: false, data: null, error: 'No signal, so this site’s jobs can’t be read just now.' }; _retPaint(); return Promise.resolve(false); }
  const me = st.site = { key, busy: true, data: st.site && st.site.key === key ? st.site.data : null, error: '' };
  _retPaint();
  return Promise.resolve(_bizClient()).then((c) => c.rpc('retest_site', { o: org, site: id })).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (d && Array.isArray(d.jobs) && Array.isArray(d.marks)) me.data = { jobs: d.jobs.filter(j => j && typeof j.id === 'string'), marks: d.marks.filter(m => m && typeof m.k === 'string') };
    else me.error = 'Couldn’t read this site’s jobs.';
  }).catch(() => { me.error = 'Couldn’t read this site’s jobs.'; }).then(() => { me.busy = false; if (st.site === me) _retPaint(); return !me.error; });
}

// The notes live on the list the phone already holds (never in the due list).
function _retNotes(org, x, id) {
  if (x.data && x.data.list === 'shared') {
    const v = typeof placesOf === 'function' ? placesOf(org) : null, s = v && v.sites ? v.sites.find(p => p.id === id) : null;
    return s ? String(s.notes || '') : '';
  }
  const s = typeof siteById === 'function' ? siteById(id) : null;
  return s && typeof siteNotesOf === 'function' ? siteNotesOf(s) : '';
}
function retestsMayEdit(org) {
  const x = _retOf(org);
  if (!x.data) return false;
  if (x.data.list === 'shared') return typeof placesMayManage === 'function' && placesMayManage(org);
  const b = retestsOrgs().find(v => v.id === org);
  return !!b && b.role === 'owner';   // a business of one's list is its Owner's own records
}

const _RET_MARK_WORDS = { booked: 'Booked', notnow: 'Not now', declined: 'Declined', lost: 'Lost customer', clear: 'Mark taken off' };
function _retSiteBodyHTML(org) {
  const ui = _retUI(), x = _retOf(org), r = _retRow(org, ui.site);
  if (!r) return '';
  const today = typeof reminderLocalDay === 'function' ? reminderLocalDay() : '';
  const act = retestMarkActive(x.data.marks[r.id], r, today), mk = act ? x.data.marks[r.id] : null;
  const row = Object.assign({}, r, { act, mark: mk });
  const s = _retStatus(row), st = _retState(), info = st.site && st.site.key === org + '|' + r.id ? st.site : null;
  const month = x.data.month, late = r.due < month, now = r.due === month;
  const src = { site: 'this site’s own', job: 'set on the last job', business: 'the business’s', 'default': 'the usual' }[r.src] || 'the usual';
  const tel = (p) => `<a href="tel:${escapeHTML(String(p).replace(/[^0-9+]/g, ''))}">${icon('smartphone')} ${escapeHTML(p)}</a>`;
  const mail = (e) => `<a href="${escapeHTML(_retMailto(e, r))}">${icon('mail')} ${escapeHTML(e)}</a>`;
  const person = (n, p, e, who) => (n || p || e) ? `<div class="ret-contact"><div><b>${escapeHTML(n || who)}</b>${n ? ` <span class="ret-sub">· ${escapeHTML(who)}</span>` : ''}</div>${p || e ? `<div class="ret-contact-links">${p ? tel(p) : ''}${e ? mail(e) : ''}</div>` : ''}</div>` : '';
  const contacts = person(r.cn, r.cp, r.ce, 'site contact') + person(r.ccn, r.ccp, r.cce, 'client contact');
  const edit = retestsMayEdit(org);
  const notes = _retNotes(org, x, r.id);
  const marks = RETEST_MARK_KINDS.map(k => `<button class="btn-secondary ret-mark-btn${act === k ? ' is-on' : ''}" data-action="retests-mark" data-arg="${k}">${k === 'notnow' ? 'Not now…' : (k === 'booked' ? 'Booked…' : (k === 'lost' ? 'Lost…' : 'Declined…'))}</button>`).join('');
  const jobs = !info ? '' : (info.data ? (info.data.jobs.length ? info.data.jobs.map((j, i) => `<button class="ret-job" data-action="retests-job" data-arg="${i}"><span>${escapeHTML(formatDate(j.on))} · ${escapeHTML(j.who || 'Someone')}${j.lk ? '' : ' · not finished'}</span><span class="ret-sub">${j.items || 0} item${j.items === 1 ? '' : 's'} · ${j.fails || 0} fail${j.fails === 1 ? '' : 's'}</span></button>`).join('') : '<p class="muted pm-note">No jobs found here.</p>')
    : (info.busy ? '<p class="muted pm-note" role="status">Reading the cloud…</p>' : `<p class="pm-note pm-error" role="status">${escapeHTML(info.error)}</p><button class="pm-look-link" data-action="retests-site-again">Try again</button>`));
  const history = info && info.data && info.data.marks.length ? info.data.marks.map(h => `<div class="ret-hist"><b>${escapeHTML(_RET_MARK_WORDS[h.k] || h.k)}</b>${h.on ? ` · ${h.k === 'notnow' ? 'remind ' : ''}${escapeHTML(formatDate(h.on))}` : ''} · ${escapeHTML(h.by || 'Someone')}${h.at ? ', ' + escapeHTML(formatDate(String(h.at).slice(0, 10))) : ''}${h.n ? ` — “${escapeHTML(h.n)}”` : ''}</div>`).join('') : '';
  return `
    <div class="ret-site-head">
      <div class="ret-site-title"><h2 class="ret-site-name">${escapeHTML(r.n)}</h2><div class="ret-sub">${escapeHTML(r.c || 'No client')}</div></div>
      <button class="icon-btn" data-action="retests-site-close" aria-label="Close">${icon('x')}</button>
    </div>
    <div class="ret-due-box${late ? ' is-late' : (now ? ' is-now' : '')}">
      <p class="ret-lbl">${late ? 'Retest overdue' : (now ? 'Retest due this month' : 'Retest due')} · ${escapeHTML(retestsMonthName(r.due))}</p>
      <div class="ret-sub">From ${escapeHTML(formatDate(r.on))} · every ${r.m} month${r.m === 1 ? '' : 's'} (${escapeHTML(src)})</div>
      <div><span class="ret-chip ret-chip-${s.cls}">${escapeHTML(s.text)}</span>${s.by ? ` <span class="ret-sub">${escapeHTML(_retByLine(s.by))}</span>` : ''}${mk && mk.n ? `<div class="ret-sub">“${escapeHTML(mk.n)}”</div>` : ''}</div>
      ${_retPlanBtn(org, row, false)}
      ${r.next ? '' : `<div class="ret-marks">${marks}</div>`}
      ${act ? '<button class="pm-look-link" data-action="retests-unmark">Take this mark off</button>' : ''}
    </div>
    <div class="ret-sec"><p class="ret-lbl">Contacts</p>${contacts || '<p class="muted pm-note">No contact yet.</p>'}</div>
    <div class="ret-sec ret-reg-line"><b>${r.r === true ? 'Repeat site' : 'Not a repeat site'}</b>${r.r === true && r.e ? ` · every ${r.e} month${r.e === 1 ? '' : 's'}` : ''}</div>
    <div class="ret-sec"><p class="ret-lbl">Site notes</p>${notes ? `<div class="ret-notes">${escapeHTML(notes)}</div>` : '<p class="muted pm-note">None.</p>'}</div>
    ${edit ? `<div class="ret-edit"><button class="btn-secondary" data-action="retests-edit" data-arg="s">${icon('pencil')} Change site contact, Repeat site and notes</button>${r.cid ? '<button class="pm-look-link" data-action="retests-edit" data-arg="c">Change the client’s contact</button>' : ''}</div>` : ''}
    <div class="ret-sec"><p class="ret-lbl">Jobs here</p>${jobs}</div>
    ${history ? `<div class="ret-sec"><p class="ret-lbl">Retest history</p>${history}</div>` : ''}`;
}

// 16A: Email opens the phone's mail app, filled in. Nothing is sent by PATGo.
function _retMailto(addr, r) {
  const subject = `PAT testing retest — ${r.c ? r.c + ', ' : ''}${r.n}`;
  const body = `Hello,\n\nYour PAT testing at ${r.n}${r.c ? ' (' + r.c + ')' : ''} was last done on ${formatDate(r.on)} and is due again in ${retestsMonthName(r.due)}.\n\nPlease let us know a date that suits you.\n\nThank you`;
  return `mailto:${encodeURIComponent(addr).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function retestsSiteAgain() { const org = retestsOrg(); retestsSiteRead(org, _retUI().site, true); }

// ---- marks -------------------------------------------------------------------------------
function retestsMarkOpen(k) {
  const org = retestsOrg(), r = _retRow(org, _retUI().site);
  if (!r || _retSheet || RETEST_MARK_KINDS.indexOf(k) === -1 || typeof _openSheet !== 'function') return;
  const title = { booked: 'Booked', notnow: 'Not now', declined: 'Declined this time', lost: 'Lost customer' }[k];
  const help = { booked: 'The customer has agreed to a retest. A date is optional' + (retestsTeam(org) ? '; Plan it then starts on it.' : '.'),   // V207 (c24)
    notnow: 'Hide it until a date, then it comes back.', declined: 'Off the list until the next retest is due.',
    lost: 'Off the list for good. “Show not now, declined and lost” still shows it, and the mark can be taken off.' }[k];
  const { sheet, backdrop, cleanup } = _openSheet(title);
  const me = { busy: false, close: () => { if (_retSheet === me) _retSheet = null; cleanup(); } };
  _retSheet = me;
  backdrop.addEventListener('click', () => { if (_retSheet === me) _retSheet = null; });
  const date = k === 'booked' || k === 'notnow';
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
      <button class="fail-close-btn" id="ret-mark-close" aria-label="Close">&times;</button>
    </div>
    <div class="sheet-scroll" id="ret-mark-body">
      <p class="muted pm-note">${escapeHTML(r.n)}${r.c ? ' · ' + escapeHTML(r.c) : ''}. ${escapeHTML(help)}</p>
      ${date ? `<label class="label" for="ret-mark-date">${k === 'notnow' ? 'Remind me on' : 'Booked for <span class="hint">(optional)</span>'}</label>
      <input class="input input-date" id="ret-mark-date" type="date">` : ''}
      <label class="label" for="ret-mark-note">Note <span class="hint">(optional)</span></label>
      <textarea class="textarea" id="ret-mark-note" rows="3" maxlength="${RETEST_NOTE_MAX}" placeholder="e.g. Closed for a refit, ring in January"></textarea>
    </div>
    <div class="sheet-pin"><p class="pm-note pm-error" id="ret-mark-error" role="status" hidden></p><button class="btn-primary" id="ret-mark-save">Save</button></div>`;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  document.getElementById('ret-mark-close').addEventListener('click', () => me.close());
  document.getElementById('ret-mark-save').addEventListener('click', () => retestsMarkSave(k));
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
}

function _retSay(words) {
  const el = typeof document !== 'undefined' ? document.getElementById('ret-mark-error') : null;
  if (el) { el.textContent = words; el.hidden = !words; }
  return false;
}

function retestsMarkSave(k) {
  const me = _retSheet, org = retestsOrg(), r = _retRow(org, _retUI().site);
  if (!me || me.busy || !r) return Promise.resolve(false);
  const el = (id) => document.getElementById(id);
  const on = (k === 'booked' || k === 'notnow') && el('ret-mark-date') ? String(el('ret-mark-date').value || '') : '';
  const note = String((el('ret-mark-note') && el('ret-mark-note').value) || '').trim().slice(0, RETEST_NOTE_MAX);
  const today = typeof reminderLocalDay === 'function' ? reminderLocalDay() : '';
  if (k === 'notnow' && !/^\d{4}-\d{2}-\d{2}$/.test(on)) return Promise.resolve(_retSay('Pick the date to be reminded on.'));
  if (k === 'notnow' && on <= today) return Promise.resolve(_retSay('Pick a date after today.'));
  if (on && !/^\d{4}-\d{2}-\d{2}$/.test(on)) return Promise.resolve(_retSay('That date isn’t right.'));
  return _retMarkCall(me, org, r, k, on || null, note).then((ok) => { if (ok) { me.close(); showToast(k === 'booked' ? 'Marked as booked' : (k === 'notnow' ? `Hidden until ${formatDate(on)}` : (k === 'lost' ? 'Marked as a lost customer' : 'Marked as declined'))); } return ok; });
}

function retestsUnmark() {
  const org = retestsOrg(), r = _retRow(org, _retUI().site);
  if (!r) return Promise.resolve(false);
  return _retMarkCall(null, org, r, 'clear', null, '').then((ok) => { if (ok) showToast('Mark taken off'); return ok; });
}

// V191 6A: `seen` is the cloud's mark this phone is looking at. Someone else's newer one is
// never gone over unseen: it comes back, is shown, and Save again then goes over it.
// With no signal the mark waits (q) — one per site: a second change replaces the first.
function _retMarkCall(me, org, r, k, on, note) {
  const st = _retState(), x = _retOf(org), cur = x.data ? x.data.marks[r.id] : null;
  const held = st.q.find(q => q.o === org && q.site === r.id) || null;
  const seen = held ? (held.seen || null) : ((cur && cur.id) || null);
  const what = JSON.stringify([k, on, note, seen]);
  if (me && me.what !== what) { me.what = what; me.ref = newId(); }   // the same thing tried again: the same mark
  const ref = me ? me.ref : newId();
  if (held || (typeof _bizOffline === 'function' && _bizOffline())) {
    const before = st.q, marked = x.data ? x.data.marks[r.id] : undefined;
    st.q = st.q.filter(q => q !== held);
    // Nothing the cloud knows of to take off: the waiting one just goes — unless it is on its way.
    if (k !== 'clear' || seen || _retSending) st.q = st.q.concat([{ ref, o: org, site: r.id, n: r.n, k, due: r.due, on, note, seen, at: _retToday() }]);
    if (k === 'clear' && x.data) delete x.data.marks[r.id];
    x.stamp = '';
    _retOverlay(org);
    if (!_retSave()) {   // no room on the phone: never say it was kept
      st.q = before;
      if (x.data) { if (marked) x.data.marks[r.id] = marked; else delete x.data.marks[r.id]; }
      if (me) return Promise.resolve(_retSay('This device is out of space. Nothing has been saved.'));
      showToast('This device is out of space. Nothing has been saved.');
      return Promise.resolve(false);
    }
    _retPaint();
    retestsSend();
    return Promise.resolve(true);
  }
  const undo = () => { me.busy = false; const b = document.getElementById('ret-mark-save'); if (b) { b.disabled = false; b.textContent = 'Save'; } };
  if (me) { me.busy = true; _retSay(''); const b = document.getElementById('ret-mark-save'); if (b) { b.disabled = true; b.textContent = 'Saving…'; } }
  return Promise.resolve(_bizClient()).then((c) => c.rpc('retest_mark_add', { o: org, site: r.id, k, due: r.due, on_d: on, note, ref, seen })).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (d && d.changed === true) {
      _retPut(org, r.id, d.mark || null); _retSave(); _retPaint();
      const said = d.mark ? `${d.mark.by || 'Someone'} marked this “${_RET_MARK_WORDS[d.mark.k] || d.mark.k}” just now. ` : 'That mark was taken off just now. ';
      if (me) { undo(); return _retSay(said + 'Save again if yours should stand.'); }
      showToast(said + 'Nothing has been changed.');
      return false;
    }
    if (!d || !d.mark || d.mark.k !== k) throw (res && res.error) || new Error('no answer');
    _retPut(org, r.id, d.mark); _retSave();
    if (st.site && st.site.key === org + '|' + r.id && st.site.data) st.site.data.marks.unshift(d.mark);
    _retPaint();
    return true;
  }).catch((e) => {
    const msg = String((e && e.message) || '');
    const words = /patgo_retest_role/.test(msg) ? 'Only the Owner, a Team leader or the Office can do this.'
      : (/patgo_retest_site/.test(msg) ? 'This site isn’t on the list any more. Read the page again.' : 'Couldn’t save. Try again.');
    if (me) { undo(); return _retSay(words); }
    showToast(words);
    return false;
  });
}

// ---- Plan it / Start a job / a past job ----------------------------------------------
function retestsPlan(id) {
  const org = retestsOrg(), r = _retRow(org, id || _retUI().site);
  if (!r) return Promise.resolve(false);
  const today = typeof reminderLocalDay === 'function' ? reminderLocalDay() : '';
  const act = _retOf(org).data ? retestMarkActive(_retOf(org).data.marks[r.id], r, today) : '';
  const booked = act === 'booked' ? (_retOf(org).data.marks[r.id].on || '') : '';
  if (retestsTeam(org) && typeof assignEdit === 'function') {
    if (typeof _bizOffline === 'function' && _bizOffline()) { showToast('You need a signal to plan a job for someone.'); return Promise.resolve(false); }   // V191
    _assignState().org = org;
    const go = () => assignEdit('', { c: r.c || '', s: r.n, d: booked });
    if (_assignOf(org).ok) { go(); return Promise.resolve(true); }
    return assignListRead().then((ok) => { if (ok && state.view === 'retests') go(); else if (!ok) showToast('Couldn’t read Planned Jobs. Try again.'); return !!ok; });
  }
  // 2A: a sole trader starts the job — New job with the client and site filled in.
  if (!state.newForm || !ACTIONS['new-session']) return Promise.resolve(false);
  _retUI().site = '';
  state.newForm.clientId = r.c || '';
  state.newForm.site = r.n;
  state.newForm.businessId = org;   // V197: the page's own business, chosen already
  state.jobsTab = 'phone';
  setView('sessions');
  ACTIONS['new-session']();
  return Promise.resolve(true);
}
function retestsOpenPlan() { if (typeof assignOpen === 'function') { _retUI().site = ''; assignOpen(); } }
// assign.js tells the page a plan was saved: read again so the row says "Planned".
function retestsAfterPlan() { if (state.view === 'retests') retestsRead(retestsOrg(), true); }

function retestsJob(i) {
  const org = retestsOrg(), st = _retState(), r = _retRow(org, _retUI().site);
  const j = r && st.site && st.site.key === org + '|' + r.id && st.site.data ? st.site.data.jobs[Number(i)] : null;
  if (!j || typeof _cloudLookStart !== 'function') return;
  const row = { key: 'retest:' + j.u + '/' + j.id, user: j.u, id: j.id, title: r.n, client: r.c || '', date: j.on, mine: false, onPhone: false,
    photos: 0, locked: !!j.lk, who: { name: j.who || 'Someone' }, retest: { org } };
  _cloudLookStart(row, org, 'retest');
}
// The look's read, for settings-actions.js _cloudLookRead — syncCloudJob's answer shape.
function retestsReadJob(look) {
  const org = look && look.row && look.row.retest ? look.row.retest.org : '';
  if (!org) return Promise.resolve({ ok: false, error: 'Couldn’t read this job.' });
  return Promise.resolve(_bizClient()).then((c) => c.rpc('retest_job', { o: org, holder: look.user, job: look.id })).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (d && d.doc && typeof d.doc === 'object' && !Array.isArray(d.doc)) return { ok: true, doc: d.doc, org: typeof d.org === 'string' ? d.org : '' };
    if (/patgo_retest_gone/.test(String((res && res.error && res.error.message) || ''))) return { ok: false, gone: true };
    return { ok: false, error: 'Couldn’t read this job.' };
  }).catch(() => ({ ok: false, error: 'Couldn’t reach the cloud. Try again.' }));
}

// 7A: the same sheets as Settings → Clients, opened over this page.
function retestsEdit(kind) {
  const org = retestsOrg(), x = _retOf(org), r = _retRow(org, _retUI().site);
  if (!r || !retestsMayEdit(org)) return;
  const id = kind === 'c' ? r.cid : r.id;
  if (!id) return;
  const st = _retState();
  if (x.data.list === 'shared') {
    const v = typeof placesOf === 'function' ? placesOf(org) : null;
    const held = v && ((v.sites || []).some(p => p.id === id) || (v.clients || []).some(p => p.id === id));
    if (!held || typeof placesEdit !== 'function') { showToast(`This device hasn’t got that list yet. Open ${clientsPath()} once, then try again.`); return; }
    const ui = _placesUI();
    st.edit = { kind: 'places', scope: ui.scope, site: r.id };
    ui.scope = org;
    placesEdit(id);
    return;
  }
  const action = kind === 'c' ? 'client-rename' : 'site-rename';
  if ((kind === 'c' ? !clientById(id) : !siteById(id)) || !ACTIONS[action]) { showToast('That isn’t on this device’s list.'); return; }
  st.edit = { kind: 'own', site: r.id };
  ACTIONS[action](id);
}

function retestsForget() { _ret = null; _retModeMemo = null; }
