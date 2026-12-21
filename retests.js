/* PATGo — retests.js: the retest planner page (V190). OPTIONAL SUBSYSTEM.
   (c) 2026 Peter Birchley. All rights reserved.

   R97 18A–23A (the page) and R99 (21 Dec, Peter: 1A–7A).
   - A "Retests" line in the Cloud tab (with the overdue + this month count) opens the page.
     Owner, Team leader and Office (a business of one: its Owner) — never an Engineer (9A).
   - One read (rpc retest_page: V189's retest_due + the latest mark per site), held in
     memory for RETEST_FRESH_MS. Nothing is stored, synced or backed up. Needs a signal.
   - 3A the four counts (Overdue, This month, Next month, Booked) are Regular customers only,
     and count what still needs doing: not in hand (a newer job, or one planned) and not
     marked. Past customers (not Regular, due by now) are their own section with their own count.
   - 15A marks: Booked (4A: an optional date, which Plan this then starts on), Not now (a date
     to remind on), Declined (back next cycle), Lost (6A: hidden for good — the switch shows
     it — and the Regular tick left as it is). A mark belongs to the cycle it was made in
     (`due`): once a newer job moves the due month on, only Lost still applies.
   - Plan this: a team → V185's Plan a job, client, site and date filled; a sole trader (2A) →
     "Start a job here", New job with the client and site filled.
   - 7A the site page edits contacts, Regular, period and notes with the same sheets as
     Settings → Clients (a business's list: places.js; your own: render-settings.js).
   - 5A on a computer the site page sits beside the table; narrower, the table folds two
     columns; narrower still it slides in over the table (styles.css .ret-*). */

const RETEST_FRESH_MS = 5 * 60 * 1000;
const RETEST_NOTE_MAX = 300;
const RETEST_MARK_KINDS = ['booked', 'notnow', 'declined', 'lost'];

let _ret = null;        // { uid, by: { [org]: { at, busy, data, failed, error } }, site: { key, busy, data, error }, edit }
let _retSheet = null;   // the mark sheet that is open: { close, busy }

function _retUid() { return (typeof _bizUid === 'function') ? _bizUid() : ''; }
function _retState() {
  const uid = _retUid();
  if (!_ret || _ret.uid !== uid) _ret = { uid, by: {}, site: null, edit: null };
  return _ret;
}
function _retUI() {
  if (!state.retests || typeof state.retests !== 'object') state.retests = { org: '', q: '', eng: '', reg: false, all: false, f: '', site: '', more: {} };
  return state.retests;
}
function _retOf(org) {
  const st = _retState();
  return st.by[org] || (st.by[org] = { at: 0, busy: false, data: null, failed: false, error: '' });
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
  if (typeof _bizOffline === 'function' && _bizOffline()) { x.error = 'No signal, so retests can’t be read just now.'; x.failed = true; _retPaint(); return Promise.resolve(false); }
  x.busy = true; x.error = ''; _retPaint();
  return Promise.resolve(typeof _bizClient === 'function' ? _bizClient() : null)
    .then((c) => c ? c.rpc('retest_page', { o: org }) : null)
    .then((res) => {
      const d = res && !res.error ? res.data : null;
      if (d && typeof d === 'object' && Array.isArray(d.rows) && typeof d.month === 'string') {
        Object.assign(x, { at: Date.now(), data: { month: d.month, list: d.list === 'shared' ? 'shared' : 'own', rows: d.rows.filter(r => r && typeof r.id === 'string' && typeof r.due === 'string'),
          marks: (d.marks && typeof d.marks === 'object' && !Array.isArray(d.marks)) ? d.marks : {} }, failed: false, error: '' });
      } else {
        x.failed = true;
        x.error = /patgo_retest_role/.test(String((res && res.error && res.error.message) || '')) ? 'Only the Owner, a Team leader or the Office can see retests.'
          : (/retest_page/.test(String((res && res.error && res.error.message) || '')) ? 'The cloud needs updating for this page.' : 'Couldn’t read retests. Try again.');
      }
    })
    .catch(() => { x.failed = true; x.error = 'Couldn’t read retests. Try again.'; })
    .then(() => { x.busy = false; _retPaint(); return !x.failed; });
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
  const out = { month: '', next: '', counts: { overdue: 0, month: 0, next: 0, booked: 0, past: 0 },
    groups: { overdue: [], month: [], next: [], later: [], past: [] }, engineers: [], total: 0 };
  if (!data || !Array.isArray(data.rows)) return out;
  const month = data.month, next = retestsMonthAdd(month, 1);
  out.month = month; out.next = next;
  const q = String(ui.q || '').trim().toLowerCase(), eng = {};
  data.rows.forEach((r0) => {
    const m = data.marks ? data.marks[r0.id] : null;
    const act = retestMarkActive(m, r0, today);
    const regular = r0.r === true;
    const bucket = regular ? (r0.due < month ? 'overdue' : (r0.due === month ? 'month' : (r0.due === next ? 'next' : 'later')))
      : (r0.due <= month ? 'past' : '');
    if (!bucket) return;
    const todo = !r0.next && !act;
    const r = Object.assign({}, r0, { mark: act ? m : null, act, bucket, todo });
    if (r.who) eng[r.who] = true;
    if (regular && todo && bucket !== 'later') out.counts[bucket]++;
    if (regular && act === 'booked' && !r.next) out.counts.booked++;
    if (bucket === 'past' && todo) out.counts.past++;
    if ((act === 'declined' || act === 'lost') && !ui.all) return;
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

function retestsOpen() {
  const ui = _retUI();
  ui.q = ''; ui.f = ''; ui.site = ''; ui.more = {};
  setView('retests');
  retestsRead(retestsOrg(), false);
}
function retestsBack() { _retUI().site = ''; state.jobsTab = 'cloud'; setView('sessions'); }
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
  const org = retestsOrg();
  if (state.view === 'sessions') {
    const el = document.getElementById('retests-count');
    if (el) { const n = retestsDueCount(org); el.textContent = n ? String(n) : ''; el.hidden = !n; }
    return;
  }
  if (state.view !== 'retests') return;
  const area = document.getElementById('retests-area');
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
    st.edit = null;
    setTimeout(() => retestsRead(org, true), 0);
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
  return `<div class="screen screen-wide ret-screen">
    <header class="header-row">
      <button class="icon-btn" data-action="retests-back" aria-label="Back">${icon('chevron-left')}</button>
      <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">Retests</div>
      <button class="icon-btn" data-action="retests-refresh" aria-label="Read again">${icon('refresh-cw')}</button>
    </header>
    ${picker}
    <div class="ret-wrap${site ? ' has-site' : ''}">
      <div class="ret-main">
        <div class="sessions-search-row cloud-search-row ret-search">
          <input aria-label="Search retests" type="search" class="search-input" id="retests-search" data-input-action="retests-search" placeholder="Search client, site or contact" value="${escapeHTML(ui.q)}" autocomplete="off">
        </div>
        <div id="retests-area">${_retAreaHTML(org)}</div>
      </div>
      ${site ? `<div class="ret-site-backdrop" data-action="retests-site-close"></div>
      <aside class="ret-site" id="retests-site" aria-label="Site">${_retSiteBodyHTML(org)}</aside>` : ''}
    </div>
    ${dialogs}
  </div>`;
}

function _retRow(org, id) {
  const x = _retOf(org);
  return (x.data && x.data.rows.find(r => r.id === id)) || null;
}
function _retCount(k, n, label, on) {
  return `<button class="ret-count ret-count-${k}${on ? ' is-on' : ''}" data-action="retests-filter" data-arg="${k}" aria-pressed="${on ? 'true' : 'false'}"><strong>${n}</strong> ${label}</button>`;
}

function _retAreaHTML(org) {
  const x = _retOf(org), ui = _retUI();
  const again = '<button class="btn-secondary cloud-retry" data-action="retests-refresh">Try again</button>';
  if (!x.data) return x.busy || !x.error ? '<p class="muted pm-note" role="status">Reading the cloud…</p>'
    : `<p class="pm-note pm-error" id="retests-error" role="status">${escapeHTML(x.error)}</p>${again}`;
  const today = typeof reminderLocalDay === 'function' ? reminderLocalDay() : '';
  const m = retestsModel(x.data, ui, today), c = m.counts;
  const engs = m.engineers.length > 1 ? `<label class="ret-eng"><span class="sr-only">Engineer last there</span><select class="input ret-select" id="retests-eng" data-change-action="retests-eng" aria-label="Engineer last there">
      <option value="">Engineer: anyone</option>${m.engineers.map(e => `<option value="${escapeHTML(e)}"${e === ui.eng ? ' selected' : ''}>${escapeHTML(e)}</option>`).join('')}</select></label>` : '';
  const chip = (k, label, on) => `<button class="cloud-chip${on ? ' is-on' : ''}" data-action="retests-toggle" data-arg="${k}" aria-pressed="${on ? 'true' : 'false'}">${label}</button>`;
  const note = x.error ? `<p class="pm-note pm-error" role="status">${escapeHTML(x.error)}</p>` : (x.busy ? '<p class="muted pm-note" role="status">Reading again…</p>' : '');
  const head = `
    <div class="ret-counts" role="group" aria-label="Filter by">
      ${_retCount('overdue', c.overdue, 'Overdue', ui.f === 'overdue')}${_retCount('month', c.month, 'This month', ui.f === 'month')}${_retCount('next', c.next, 'Next month', ui.f === 'next')}${_retCount('booked', c.booked, 'Booked', ui.f === 'booked')}
    </div>
    <div class="ret-filters">${engs}${chip('reg', 'Regular only', ui.reg)}${chip('all', 'Show declined and lost', ui.all)}</div>${note}`;
  const sec = (k, title, cls) => m.groups[k].length ? `<h2 class="ret-h ret-h-${cls || k}">${escapeHTML(title)}</h2>${_retTableHTML(org, m.groups[k])}` : '';
  const fold = (k, title) => {
    const n = m.groups[k].length;
    if (!n) return '';
    return ui.more[k] ? sec(k, title) + `<button class="pm-look-link ret-fold-btn" data-action="retests-more" data-arg="${k}">Hide ${escapeHTML(title.toLowerCase())}</button>`
      : `<button class="btn-secondary ret-more" data-action="retests-more" data-arg="${k}">${escapeHTML(title)} · ${n} site${n === 1 ? '' : 's'}</button>`;
  };
  const body = [
    sec('overdue', 'Overdue'),
    sec('month', 'Due this month · ' + retestsMonthName(m.month)),
    sec('next', 'Due next month · ' + retestsMonthName(m.next)),
    fold('later', retestsMonthName(retestsMonthAdd(m.month, 2)) + ' onwards'),
    fold('past', `Past customers (not regular)${c.past ? ' · ' + c.past + ' due' : ''}`)
  ].join('');
  const empty = !m.total ? `<p class="muted pm-note" id="retests-empty">${x.data.rows.length ? 'Nothing matches.' : 'No retests yet. A site shows here once it has a locked job.'}</p>` : '';
  return head + body + empty;
}

function _retStatus(r) {
  const nx = r.next;
  if (nx) {
    const on = nx.on ? ' · ' + formatDate(nx.on) : '';
    return nx.k === 'started' ? { cls: 'started', text: `Started · ${nx.who || 'Someone'}${on}` } : { cls: 'planned', text: `Planned · ${nx.who || 'Someone'}${on}` };
  }
  const mk = r.mark;
  if (r.act === 'booked') return { cls: 'booked', text: 'Booked' + (mk.on ? ' · ' + formatDate(mk.on) : ''), by: mk };
  if (r.act === 'notnow') return { cls: 'notnow', text: 'Not now · ' + formatDate(mk.on), by: mk };
  if (r.act === 'declined') return { cls: 'declined', text: 'Declined', by: mk };
  if (r.act === 'lost') return { cls: 'lost', text: 'Lost customer', by: mk };
  return { cls: 'todo', text: 'Not contacted' };
}
function _retByLine(mk) { return mk && mk.by ? `${mk.by}${mk.at ? ' · ' + formatDate(String(mk.at).slice(0, 10)) : ''}` : ''; }
function _retContact(r) {
  const name = r.cn || r.ccn || '', phone = r.cp || r.ccp || '', mail = r.ce || r.cce || '';
  return { name, phone, mail };
}
function _retPlanBtn(org, r, small) {
  const cls = small ? ' ret-plan-sm' : '';
  if (r.next) return (r.next.k === 'planned' && retestsTeam(org)) ? `<button class="btn-secondary ret-plan${cls}" data-action="retests-open-plan">Open plan</button>` : '';
  if (r.act === 'lost') return '';
  return `<button class="btn-primary ret-plan${cls}" data-action="retests-plan" data-arg="${escapeHTML(r.id)}">${retestsTeam(org) ? 'Plan this' : 'Start a job here'}</button>`;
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
        <div class="ret-sub">${escapeHTML(r.c || 'No client')}${r.r === true ? ' · <span class="ret-reg">Regular</span>' : ''}</div>
        <div class="ret-sub ret-fold">${escapeHTML([ct.name, ct.phone || ct.mail].filter(Boolean).join(' · ') || 'No contact')}</div></td>
      <td class="ret-c-last"><div>${escapeHTML(formatDate(r.on))}</div><div class="ret-sub">${escapeHTML(r.who || '')}<span class="ret-fold"> · ${r.items || 0} items · ${fails}</span></div></td>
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
  const jobs = !info ? '' : (info.data ? (info.data.jobs.length ? info.data.jobs.map((j, i) => `<button class="ret-job" data-action="retests-job" data-arg="${i}"><span>${escapeHTML(formatDate(j.on))} · ${escapeHTML(j.who || 'Someone')}${j.lk ? '' : ' · not locked'}</span><span class="ret-sub">${j.items || 0} items · ${j.fails || 0} fail${j.fails === 1 ? '' : 's'}</span></button>`).join('') : '<p class="muted pm-note">No jobs found here.</p>')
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
    <div class="ret-sec ret-reg-line"><b>${r.r === true ? 'Regular customer' : 'Not a regular customer'}</b>${r.r === true && r.e ? ` · every ${r.e} month${r.e === 1 ? '' : 's'}` : ''}</div>
    <div class="ret-sec"><p class="ret-lbl">Site notes</p>${notes ? `<div class="ret-notes">${escapeHTML(notes)}</div>` : '<p class="muted pm-note">None.</p>'}</div>
    ${edit ? `<div class="ret-edit"><button class="btn-secondary" data-action="retests-edit" data-arg="s">${icon('pencil')} Change site contact, Regular and notes</button>${r.cid ? '<button class="pm-look-link" data-action="retests-edit" data-arg="c">Change the client’s contact</button>' : ''}</div>` : ''}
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
  const help = { booked: 'The customer has agreed to a retest. A date is optional; Plan this then starts on it.',
    notnow: 'Hide it until a date, then it comes back.', declined: 'Off the list until the next retest is due.',
    lost: 'Off the list for good. “Show declined and lost” still shows it, and the mark can be taken off.' }[k];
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

function _retMarkCall(me, org, r, k, on, note) {
  if (typeof _bizOffline === 'function' && _bizOffline()) { if (me) return Promise.resolve(_retSay('You need a signal for this. Nothing has been saved.')); showToast('You need a signal for this.'); return Promise.resolve(false); }
  if (me) { me.busy = true; _retSay(''); const b = document.getElementById('ret-mark-save'); if (b) { b.disabled = true; b.textContent = 'Saving…'; } }
  return Promise.resolve(_bizClient()).then((c) => c.rpc('retest_mark', { o: org, site: r.id, k, due: r.due, on_d: on, note })).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (!d || d.k !== k) throw (res && res.error) || new Error('no answer');
    const x = _retOf(org);
    if (x.data) { if (k === 'clear') delete x.data.marks[r.id]; else x.data.marks[r.id] = d; }
    const st = _retState();
    if (st.site && st.site.key === org + '|' + r.id && st.site.data) st.site.data.marks.unshift(d);
    _retPaint();
    return true;
  }).catch((e) => {
    const msg = String((e && e.message) || '');
    const words = /patgo_retest_role/.test(msg) ? 'Only the Owner, a Team leader or the Office can do this.'
      : (/patgo_retest_site/.test(msg) ? 'This site isn’t on the list any more. Read the page again.' : 'Couldn’t save. Try again.');
    if (me) { me.busy = false; const b = document.getElementById('ret-mark-save'); if (b) { b.disabled = false; b.textContent = 'Save'; } return _retSay(words); }
    showToast(words);
    return false;
  });
}

// ---- Plan this / Start a job here / a past job ----------------------------------------------
function retestsPlan(id) {
  const org = retestsOrg(), r = _retRow(org, id || _retUI().site);
  if (!r) return Promise.resolve(false);
  const today = typeof reminderLocalDay === 'function' ? reminderLocalDay() : '';
  const act = _retOf(org).data ? retestMarkActive(_retOf(org).data.marks[r.id], r, today) : '';
  const booked = act === 'booked' ? (_retOf(org).data.marks[r.id].on || '') : '';
  if (retestsTeam(org) && typeof assignEdit === 'function') {
    _assignState().org = org;
    const go = () => assignEdit('', { c: r.c || '', s: r.n, d: booked });
    if (_assignOf(org).ok) { go(); return Promise.resolve(true); }
    return assignListRead().then((ok) => { if (ok && state.view === 'retests') go(); else if (!ok) showToast('Couldn’t read Planned jobs. Try again.'); return !!ok; });
  }
  // 2A: a sole trader starts the job — New job with the client and site filled in.
  if (!state.newForm || !ACTIONS['new-session']) return Promise.resolve(false);
  _retUI().site = '';
  state.newForm.clientId = r.c || '';
  state.newForm.site = r.n;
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
    if (!held || typeof placesEdit !== 'function') { showToast('This phone hasn’t got that list yet. Open Settings → Clients once, then try again.'); return; }
    const ui = _placesUI();
    st.edit = { kind: 'places', scope: ui.scope };
    ui.scope = org;
    placesEdit(id);
    return;
  }
  const action = kind === 'c' ? 'client-rename' : 'site-rename';
  if ((kind === 'c' ? !clientById(id) : !siteById(id)) || !ACTIONS[action]) { showToast('That isn’t on this phone’s list.'); return; }
  st.edit = { kind: 'own' };
  ACTIONS[action](id);
}

function retestsForget() { _ret = null; }
