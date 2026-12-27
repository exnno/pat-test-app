// PATGo — (c) 2026 Peter Birchley. All rights reserved.
// Proprietary and confidential. See LICENSE.txt.
//
// certs.js — V184 (roadmap Stage 16; R93 — Peter, 20 Dec: 1A 2A 3A 4A 5A 6A 7A).
// The Certificates page: every certificate in one place, found by its number, client, site,
// engineer or date, combined ones included. Opened from a line in the Cloud tab.
//
// OPTIONAL SUBSYSTEM (MAP rule 6): every call into it is typeof-guarded. Without it the Cloud
// tab has no Certificates line, and nothing else changes.
//
// ⚠ WHAT IT DOWNLOADS (Peter: always the concern). An ordinary certificate is a job with a
// number or a "made" time, and the Cloud tab's list already holds both, so those cost nothing.
// Only a business's combined certificates are read — about 600 bytes each, and 14 bytes when
// nothing has changed (certs_combined's stamp). Searching never asks the cloud. Who made one
// is read on the tap, about 200 bytes. The job itself only when it is made again or opened.
// Memory only: no storage key, nothing on the phone once PATGo closes.
//
// PATGo keeps no PDFs (7A): a certificate is made again from its jobs as they are now, so the
// page says when a job has changed since.

const CERTS_STEP = 100;   // rows drawn at a time; Show more draws the next
// { uid, q, shown, comb: { business: { ok, loading, error, stamp, rows, more } } }
let _certs = null;
let _certSheet = null;    // { key, made, busy, error, close } — the one that is open

function _certsUid() { return (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : ''; }
function _certsState() {
  const uid = _certsUid();
  if (!_certs || _certs.uid !== uid) _certs = { uid, q: '', only: '', shown: CERTS_STEP, comb: {} };
  return _certs;
}

// 4A: a business's, for its Owner, a Team leader or the Office (the picker's own rule). Your
// own: anyone but someone who works purely as an engineer for other people's businesses.
function certsMay(scope) {
  if (typeof syncActive !== 'function' || !syncActive() || (typeof _tut !== 'undefined' && _tut)) return false;
  if (scope !== 'mine') return cloudScopeChoices().some(c => c.id === scope);
  const list = (typeof businessList === 'function') ? businessList() : [];
  return !list.length || list.some(b => CLOUD_SCOPE_ROLES.includes(b.role) && !(typeof businessIsAside === 'function' && businessIsAside(b)));
}
function certsLineHTML(scope) {
  if (!certsMay(scope)) return '';
  return `<button class="pm-look-link bin-line certs-line" id="certs-line" data-action="certs-open">${icon('file-text')} Certificates ${icon('chevron-right', 'ic-trail')}</button>`;
}

function certsOpen() {
  const st = _certsState();
  st.q = ''; st.only = ''; st.shown = CERTS_STEP;
  setView('certificates');
  certsLoad(false);
}
// V205 (4A): the way to the settings these are made with, for whoever may change them: the Owner or
// the Office of the business showing. The main one's are held here (V170); any other's are read from
// the cloud as they open (V206, business.js businessCertOpen). The Office's business is never the
// main one (V159), so until V206 they could not reach them at all.
function certsSettingsMay() {
  if (typeof officeCertMine !== 'function' || !settingsPageVisible('settingsReport')) return false;
  const wide = officeWide(), scope = cloudScope(), main = businessDefault();
  return officeCertMine(wide ? officeOrg() : scope === 'mine' ? (main ? main.id : '') : scope);
}
function certsSettingsOpen() {
  if (!certsSettingsMay()) return;
  const wide = officeWide(), scope = cloudScope(), main = businessDefault(), org = wide ? officeOrg() : scope === 'mine' ? (main ? main.id : '') : scope;
  return businessCertOpen(org, () => {
    // With room, a business with people has them as a tab of Rules & Setup; everybody else, in Settings.
    _officeState().cert = officeWide() && officeMay('rules');
    state.settingsCategory = null;
    setView('settingsReport');
    state.certsReturn = true;
    render();
  });
}
function certsBack() { goBack(() => { state.jobsTab = 'cloud'; setView('sessions'); }); }   // V224.1
function certsScopeSet(v) {
  _certsState().shown = CERTS_STEP;
  cloudScopeSet(v);
  certsLoad(false);
}
// The job list is the Cloud tab's, read again only by Refresh. The combined ones are asked for
// each time the page opens, with the stamp of what is held: usually "same".
function certsLoad(force) {
  const st = _certsState(), scope = cloudScope();
  cloudJobsLoad(force === true);
  if (scope === 'mine') { certsPaint(); return Promise.resolve(true); }
  const c = st.comb[scope] || (st.comb[scope] = { ok: false, loading: false, error: '', stamp: '', rows: [], more: false });
  if (c.loading) return Promise.resolve(false);
  c.loading = true; c.error = '';
  certsPaint();
  const held = c.stamp;
  return _combineCall('certs_combined', { org: scope, have: held }).then((res) => {
    c.loading = false;
    const d = res.data;
    if (res.ok && d && d.same === true && held && c.stamp === held) c.ok = true;
    else if (res.ok && d && Array.isArray(d.rows)) {
      Object.assign(c, { ok: true, stamp: typeof d.stamp === 'string' ? d.stamp : '', more: d.more === true, rows: d.rows.map(_certsCombRow).filter(Boolean) });
    } else if (res.ok) c.stamp = '';   // made one meanwhile: what is held is right, and is read whole next time
    else c.error = res.code === 'not_allowed' ? 'Only the business’s Owner, a Team leader or the Office can see its combined certificates.'
      : /hasn’t been set up/.test(res.error) ? 'The cloud hasn’t been set up to look up combined certificates yet (supabase/v184-certificates-page.sql).'
      : _bizOffline() ? 'No signal, so combined certificates can’t be read just now.'
      : (res.error || 'Couldn’t read the combined certificates.');
    certsPaint();
    return !c.error;
  });
}
// One row as the cloud sends it. An odd one is dropped, never guessed at.
function _certsCombRow(r) {
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !Array.isArray(r.jobs)) return null;
  const s = (v, n) => (typeof v === 'string' ? v : '').slice(0, n);
  return { id: r.id, no: s(r.no, 60), site: s(r.site, 400), sign: r.sign === 'own' ? 'own' : 'business', at: s(r.at, 40), made: s(r.made, 40), by: s(r.by, 80), role: s(r.role, 20),
    jobs: r.jobs.filter(j => Array.isArray(j) && typeof j[0] === 'string' && typeof j[1] === 'string' && safeId(j[1])).map(j => ({ u: j[0].toLowerCase(), id: j[1], who: s(j[2], 80), date: s(j[3], 10) })) };
}
// combine.js: one was made, or sent. Put in what is held; the stamp goes, so the next look
// reads it as the cloud has it.
function certsTake(org, x) {
  const c = _certsState().comb[org];
  if (!c || !c.ok) return;
  const was = c.rows.find(r => r.id === x.id);
  if (was) Object.assign(was, x, { at: was.at });
  else if (x.jobs) c.rows.unshift(Object.assign({ made: '', by: '', role: '' }, x));
  c.stamp = '';
  certsPaint();
}

// ---- what the page shows -------------------------------------------------------------------
// Whether a job says something has happened to it since `at` (when the certificate was made).
function _certsSince(j, at) {
  const t = Date.parse(at || '');
  if (!Number.isFinite(t)) return '';
  if (Date.parse(j.cor || '') > t) return 'Corrected since';
  if (!j.locked) return 'Not finished, so it may have changed since';
  if (Date.parse(j.lk || '') > t) return 'Finished after this was made, so it may have changed';
  return '';
}
// Your own jobs as this phone has them: newer than a list read earlier, and free.
function _certsLocal(scope) {
  const m = new Map();
  for (const s of (state.sessions || [])) {
    if (!s || s[DEMO_SESSION_FLAG] || !(s.certNo || s.reportAt)) continue;
    if (scope !== 'mine' && businessOfJob(s) !== scope) continue;
    m.set(String(s.id), Object.assign({ site: s.site || '', name: s.name || '', date: s.date || '', clientId: s.clientId || '', engineer: s.engineer || '',
      items: (s.items || []).length, fails: (s.items || []).filter(i => i && i.result === 'fail').length }, _syncCertBits(_syncCertPicks(s))));
  }
  return m;
}
function _certsMonth(d) {
  if (!/^\d{4}-\d{2}/.test(d)) return '';
  return formatMonthIndex(parseInt(d.slice(0, 4), 10) * 12 + parseInt(d.slice(5, 7), 10) - 1);
}
function certsModel() {
  const st = _certsState(), cj = state.cloudJobs || {}, scope = cloudScope(), me = st.uid;
  const biz = scope !== 'mine' && cj.biz && cj.biz.org === scope ? cj.biz : null;
  const status = cloudScopeStatus(), comb = scope === 'mine' ? null : st.comb[scope] || null;
  const local = _certsLocal(scope), people = new Map(((biz && biz.people) || []).map(p => [p.user, p.name]));
  const source = (scope === 'mine' ? (cj.uid === me ? (typeof officeMine === 'function' ? officeMine(cj.jobs || []) : cj.jobs) : []) : (biz && biz.uid === me ? biz.jobs : [])) || [];
  const jobs = new Map();
  for (const j of source) {
    const mine = scope === 'mine' || j.user === me, here = mine ? local.get(String(j.id)) : null;
    if (here) local.delete(String(j.id));
    jobs.set(`${String(scope === 'mine' ? me : j.user).toLowerCase()}/${j.id}`, Object.assign({}, j, here || {}, { user: scope === 'mine' ? me : j.user, mine }));
  }
  for (const [id, s] of local) jobs.set(`${me.toLowerCase()}/${id}`, Object.assign({ photos: 0 }, s, { id, user: me, mine: true }));   // not on the list yet
  const onPhone = new Set((state.sessions || []).map(s => String(s && s.id)));
  const all = [];
  for (const j of jobs.values()) {
    const split = splitSiteSnapshot(j.site), own = j.mine && j.clientId && typeof clientById === 'function' ? clientById(j.clientId) : null;
    j.title = split.site || j.name || j.site || 'Untitled job';
    j.client = (own && own.name) || split.client || '';
    j.onPhone = j.mine && onPhone.has(String(j.id));
    j.key = cloudRowKey(j, scope);
    j.who = scope === 'mine' ? null : { user: j.user, name: people.get(j.user) || j.engineer || 'Someone', left: !people.has(j.user), you: j.user === me };
    if (!j.certNo && !j.rep) continue;
    all.push({ kind: 'job', key: 'j:' + j.key, no: j.certNo, title: j.title, client: j.client, from: j.date, to: j.date, made: j.rep,
      who: [j.engineer || (j.who && j.who.name) || ''].filter(Boolean), items: j.items, job: j, changed: _certsSince(j, j.rep) });
  }
  for (const c of (comb ? comb.rows : [])) {
    const split = splitSiteSnapshot(c.site), dates = c.jobs.map(j => j.date).filter(Boolean).sort();
    const on = c.jobs.map((j) => {
      const row = jobs.get(`${j.u}/${j.id}`) || null;
      // 6A: the newest certificate this job is on that was sent, if that isn't this one.
      const newer = comb.rows.find(x => x !== c && x.made && Date.parse(x.at) > Date.parse(c.at) && x.jobs.some(y => y.u === j.u && y.id === j.id)) || null;
      return Object.assign({}, j, { row, newer, gone: !row && status.ok && !status.capped, since: row ? _certsSince(row, c.made) : '' });
    });
    const gone = on.filter(j => j.gone).length, open = on.filter(j => j.row && !j.row.locked).length, newer = on.map(j => j.newer).find(Boolean) || null;
    all.push({ kind: 'combined', key: 'c:' + c.id, no: c.no, title: split.site || c.site || 'Combined certificate', client: split.client || '', from: dates[0] || '', to: dates[dates.length - 1] || '',
      made: c.made, who: Array.from(new Set(c.jobs.map(j => j.who).filter(Boolean))), items: on.every(j => j.row && Number.isFinite(j.row.items)) ? on.reduce((n, j) => n + j.row.items, 0) : null,
      cert: c, jobs: on, newer, gone, open, changed: (c.made && (gone || on.some(j => j.since))) ? (gone ? 'A job on it has gone from the cloud' : 'Changed since') : '' });
  }
  all.sort((a, b) => (b.to || '').localeCompare(a.to || '') || (b.made || '').localeCompare(a.made || '') || a.key.localeCompare(b.key));
  // 2A: every word typed is somewhere in it: "acme december", "BT-0041", "16/12/2026".
  const words = st.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (c) => {
    const ds = Array.from(new Set([c.from, c.to].concat(c.jobs ? c.jobs.map(j => j.date) : []))).filter(Boolean);
    const hay = [c.no, c.client, c.title, c.job ? c.job.name : '', c.who.join(' '), c.job && c.job.who ? c.job.who.name : '', c.kind === 'combined' ? 'combined' : '',
      ds.map(d => `${d} ${formatDate(d)} ${_certsMonth(d)}`).join(' ')].join(' ').toLowerCase();
    return words.every(w => hay.includes(w));
  };
  // V223: Filter, on a phone. ⚠ Asked for only where its button is, or a list would be short with nothing to say why.
  const only = typeof officeWide === 'function' && officeWide() ? '' : st.only;
  const kind = (c) => only === 'unsent' ? !c.made : only === 'changed' ? !!c.changed : only === 'combined' ? c.kind === 'combined' : true;
  const rows = all.filter(c => kind(c) && (!words.length || hit(c)));
  return { scope, status, comb, total: all.length, rows, words: words.length, only, byKey: new Map(all.map(c => [c.key, c])) };
}

// ---- the page --------------------------------------------------------------------------------
// The search box is an input: typing, and anything landing, paints #certs-area only (MAP rule 3).
function renderCertificates() {
  const st = _certsState(), busy = certsBusy(), again = pageAgainHTML('certs-refresh', busy.on, busy.at);
  if (typeof officeWide === 'function' && officeWide()) {   // V194: a table, with the open one beside it
    return `<div class="screen screen-wide certs-screen">
      ${officeHeadHTML('Certificates', '', again + (certsSettingsMay() ? `<button class="btn-secondary office-head-btn" id="certs-settings" data-action="certs-settings">${icon('settings')} Certificate settings</button>` : ''))}
      ${officeSplitHTML(`<div class="office-search"><input aria-label="Search certificates" type="search" class="search-input" id="certs-search" data-input-action="certs-search" placeholder="Number, client, site, engineer or date" value="${escapeHTML(st.q)}" autocomplete="off"></div>
      <div id="certs-area">${_certsAreaHTML()}</div>`)}
    </div>`;
  }
  return `<div class="screen certs-screen">
    ${pageTopHTML({ title: 'Certificates', back: 'certs-back', right: again + (certsSettingsMay() ? `<button class="icon-btn" id="certs-settings" data-action="certs-settings" aria-label="Certificate settings" title="Certificate settings">${icon('settings')}</button>` : '') })}
    <div class="sessions-search-row cloud-search-row">
      <input aria-label="Search certificates" type="search" class="search-input" id="certs-search" data-input-action="certs-search" placeholder="Number, client, site or date" value="${escapeHTML(st.q)}" autocomplete="off">
      ${filterBtnHTML('certs-filter-btn', 'certs-filter')}
    </div>
    <div id="certs-area">${_certsAreaHTML()}</div>
  </div>`;
}
// Being read, the list of jobs or the combined ones; and when the list last was.
function certsBusy() {
  const s = cloudScopeStatus(), c = _certsState().comb[cloudScope()];
  return { on: !!s.loading || !!(c && c.loading), at: s.at };
}
// ---- V223 (c2): Filter, as on Business: whose (the picker's old job), and which ones -------------
const CERTS_ONLY = [['unsent', 'Not sent yet'], ['changed', 'Changed since'], ['combined', 'Combined']];
function certsOnly(k) { const st = _certsState(); st.only = st.only === k || !CERTS_ONLY.some(o => o[0] === k) ? '' : k; st.shown = CERTS_STEP; certsPaint(); }
function certsFilterOpen() { filterSheetOpen(_certsFilterHTML, _certsFilterTap); }
function _certsFilterHTML() {
  const m = certsModel(), choices = cloudScopeChoices(), n = m.rows.length;
  const whose = choices.length ? cfGroup('Whose certificates', [cfChip('scope', 'mine', 'Your jobs', m.scope === 'mine')].concat(choices.map(c => cfChip('scope', c.id, c.label, m.scope === c.id)))) : '';
  return cfSheetHTML(!!m.only, whose + cfGroup('Only show', CERTS_ONLY.map(([k, w]) => cfChip('only', k, w, m.only === k))),
    m.status.ok ? `Show ${n.toLocaleString('en-GB')} certificate${n === 1 ? '' : 's'}` : (m.status.loading ? 'Reading the cloud…' : 'Close'));
}
function _certsFilterTap(what, arg) {
  if (what === 'scope') certsScopeSet(arg);
  else if (what === 'only') certsOnly(arg);
  else if (what === 'clear') certsOnly('');
}
function certsPaint() {
  if (typeof document === 'undefined' || state.view !== 'certificates') return;
  const b = certsBusy();
  pageAgainPaint(b.on, b.at);
  const el = document.getElementById('certs-area');
  if (el) el.innerHTML = _certsAreaHTML();
  if (_certSheet && !_certSheet.busy) _certsSheetPaint();
}
function certsSearch(v) {
  const st = _certsState();
  st.q = String(v || ''); st.shown = CERTS_STEP;
  certsPaint();
}
function certsMore() { _certsState().shown += CERTS_STEP; certsPaint(); }

function _certsName(c) { return c.no ? c.no : 'No number'; }
function _certsDates(c) { return !c.to ? '' : (c.from === c.to ? formatDate(c.to) : `${formatDate(c.from)} to ${formatDate(c.to)}`); }
function _certsAreaHTML() {
  const m = certsModel(), st = _certsState(), s = m.status;
  const again = '<button class="btn-secondary cloud-retry" data-action="certs-refresh">Try again</button>';
  if (!s.ok && !m.total) {
    return s.loading ? waitHTML('<p class="muted pm-note" role="status">Reading the cloud…</p>') : `<p class="pm-note pm-error" role="status">${escapeHTML(s.error || 'The cloud hasn’t been read yet.')}</p>${again}`;
  }
  const pl = (n) => `${n.toLocaleString('en-GB')} certificate${n === 1 ? '' : 's'}`;
  const c = m.comb, notes = [];
  if (s.error && !s.loading) notes.push(`<p class="pm-note pm-error">${escapeHTML(s.error)}</p>`);
  if (c && c.error) notes.push(`<p class="pm-note pm-error" id="certs-comb-error">${escapeHTML(c.error)}</p>`);
  if (c && c.more) notes.push('<p class="muted pm-note">Only the newest 1,000 combined certificates are here.</p>');
  const wide = typeof officeWide === 'function' && officeWide();
  const whose = cloudScopeChoices().find(v => v.id === m.scope), some = m.words || m.only;
  const n = some ? `${m.rows.length.toLocaleString('en-GB')} of ${pl(m.total)} match` : pl(m.total);
  const count = `<p class="muted pm-note cloud-count" role="status">${!wide && cloudScopeChoices().length ? `<b>${escapeHTML(whose ? whose.label : 'Your jobs')}</b>, ` : ''}${n}</p>`;
  const tags = m.only ? filterTagsHTML([['certs-only', m.only, CERTS_ONLY.find(o => o[0] === m.only)[1]]]) : '';
  // V211: from a job on this device, for whoever makes certificates here.
  const make = !wide && jobsReportsMay();
  if (!m.total) {
    if (s.loading) return notes.join('') + waitHTML('<p class="muted pm-note" role="status">Reading the cloud…</p>');
    return (wide ? '' : count) + notes.join('') + emptyStateHTML('file-text', 'No certificates yet', 'Finish a job, then make its certificate. They all collect here, ready to find or send again.', make ? 'Make one from a job' : '', 'certs-make', 'certs-none');
  }
  const head = tags + count + notes.join('');
  if (!m.rows.length) return head + '<p class="muted pm-note" id="certs-none">No certificates match.</p>';
  const left = m.rows.length - st.shown;
  const more = left > 0 ? `<button class="btn-secondary certs-more" id="certs-more" data-action="certs-more">Show ${Math.min(left, CERTS_STEP)} more</button>` : '';
  if (wide) return head + _certsTableHTML(m, m.rows.slice(0, st.shown)) + more;   // V194
  let last = null, out = '';
  for (const x of m.rows.slice(0, st.shown)) {
    const label = _certsMonth(x.to) || 'No date';
    if (label !== last) { out += `<h3 class="cloud-month">${escapeHTML(label)}</h3>`; last = label; }
    out += _certsRowHTML(x);
  }
  return head + out + more + (make && !some ? '<button class="btn-secondary certs-make" id="certs-make" data-action="certs-make">Make one from a job on this device</button>' : '');
}
// V194: one thing said about each: what needs doing, else what it is.
function certsStatus(c) {
  const jobs = c.kind === 'combined' ? `Combined, ${c.jobs.length} jobs` : '';
  if (c.changed) return { words: /may have/.test(c.changed) ? 'May have changed' : 'Changed since', cls: 'is-warn', sub: jobs };
  if (c.kind === 'combined') return { words: jobs, cls: 'is-accent', sub: c.newer ? _certsNewer(c) : (c.made ? '' : 'Not sent yet') };
  return { words: c.made ? 'Sent' : 'Not sent yet', cls: '', sub: '' };   // V207 (c21)
}
function _certsTableHTML(m, rows) {
  const open = officeDockKey('certificates'), solo = m.scope === 'mine';
  const cols = [['oj-date oc-no', 'Number'], ['oj-site', 'Site'], ['oc-when', 'Tested'], ['oj-who', 'Engineer'], ['oj-status', 'Status']].filter(c => !solo || c[0] !== 'oj-who');
  const line = (c) => {
    const s = certsStatus(c), key = escapeHTML(c.key), who = c.who.slice(0, 3).join(', ') + (c.who.length > 3 ? ` and ${c.who.length - 3} more` : '');
    return `<tr class="oj-row${c.key === open ? ' is-sel' : ''}" data-action="certs-tap" data-arg="${key}">
        <td class="oj-date oc-no"><button class="oj-open" data-action="certs-tap" data-arg="${key}">${escapeHTML(_certsName(c))}</button></td>
        <td class="oj-site"><b>${escapeHTML(c.title)}</b><div class="oj-sub">${escapeHTML(c.client)}</div><div class="oj-sub oj-fold">${escapeHTML([_certsDates(c), solo ? '' : who].filter(Boolean).join(' · '))}</div></td>
        <td class="oc-when">${escapeHTML(_certsDates(c))}</td>
        ${solo ? '' : `<td class="oj-who">${escapeHTML(who)}</td>`}
        <td class="oj-status">${s.words ? `<span class="office-chip ${s.cls}">${escapeHTML(s.words)}</span>` : ''}${s.sub ? `<div class="oj-sub">${escapeHTML(s.sub)}</div>` : ''}</td>
      </tr>`;
  };
  return `<table class="oj-table" id="certs-table">${officeThHTML(cols)}<tbody>${rows.map(line).join('')}</tbody></table>`;
}
function _certsRowHTML(c) {
  const tags = [];
  if (c.kind === 'combined') tags.push(`<span class="cloud-cert">${icon('layers')} Combined, ${c.jobs.length} jobs</span>`);
  if (!c.made) tags.push('<span class="cloud-cert">Not sent yet</span>');
  if (c.newer) tags.push(`<span class="cloud-cert">${escapeHTML(_certsNewer(c))}</span>`);
  if (c.changed) tags.push(`<span class="cloud-redo">${icon('pencil')} ${escapeHTML(c.changed)}</span>`);
  const meta = [c.client, c.who.slice(0, 3).join(', ') + (c.who.length > 3 ? ` and ${c.who.length - 3} more` : ''), Number.isFinite(c.items) ? `${c.items} item${c.items === 1 ? '' : 's'}` : ''].filter(Boolean);
  return `<button class="session-card cloud-card certs-card" data-action="certs-tap" data-arg="${escapeHTML(c.key)}">
      <span class="session-info">
        <span class="certs-no">${escapeHTML(_certsName(c))}<span class="cloud-date">${escapeHTML(formatDate(c.to))}</span></span>
        <span class="certs-title">${escapeHTML(c.title)}</span>
        ${meta.length ? `<span class="session-meta">${escapeHTML(meta.join(' · '))}</span>` : ''}
        ${tags.length ? `<span class="session-meta cloud-tags">${tags.join('')}</span>` : ''}
      </span>
    </button>`;
}
function _certsNewer(c) { return `${c.jobs.every(j => j.newer === c.newer) ? 'Its jobs are' : 'A job on it is'} now on ${c.newer.no || 'a newer one'}`; }

// ---- one certificate (3A): its details, and Make it again ------------------------------------
function certsTap(key) {
  const c = certsModel().byKey.get(String(key));
  const dock = typeof officeDocks === 'function' && officeDocks('certificates');   // V194: beside the table
  if (!c || (_certSheet && !(_certSheet.dock && dock && !_certSheet.busy && _certSheet.key !== c.key))) return;
  if (_certSheet) officeDockLeave(() => {});
  const { sheet, backdrop, cleanup } = _openSheet('Certificate');
  const me = { key: c.key, made: null, busy: false, error: '' };
  me.close = () => { const d = me.dock; if (_certSheet === me) _certSheet = null; if (d) officeDockShut(d); cleanup(); };
  // What opens over it: a sheet makes way, one beside the table stays where it is.
  me.over = () => { if (!me.dock) { me.close(); return; } me.busy = false; _certsSheetPaint(); };
  _certSheet = me;
  backdrop.addEventListener('click', () => { if (_certSheet === me) _certSheet = null; });
  sheet.classList.add('combine-sheet');
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">${escapeHTML(c.no ? 'Certificate ' + c.no : (c.kind === 'combined' ? 'Combined certificate' : 'Certificate'))}</h3>
      <button class="fail-close-btn" id="cert-close" aria-label="Close">&times;</button>
    </div>
    <div class="sheet-scroll" id="cert-body"></div>
    <div class="sheet-pin" id="cert-foot"></div>`;
  if (dock) {
    me.dock = { view: 'certificates', key: c.key, label: 'Certificate', el: sheet, backdrop, me, drop: () => me.close() };
    officeDockOpen(me.dock);
  } else {
    document.body.appendChild(backdrop);
    document.body.appendChild(sheet);
  }
  document.getElementById('cert-close').addEventListener('click', () => me.close());
  sheet.addEventListener('click', (e) => {
    let el = e && e.target;
    if (el && !(el.dataset && el.dataset.cert) && typeof el.closest === 'function') el = el.closest('[data-cert]');
    const act = el && el.dataset ? el.dataset.cert : '';
    if (_certSheet !== me || me.busy) return;
    if (act === 'again') certsAgain();
    else if (act === 'job') certsJob(el.dataset.arg);
  });
  _certsSheetPaint();
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
  if (c.kind === 'job' && c.made && !c.job.onPhone && typeof syncCertMadeBy === 'function') {
    syncCertMadeBy(c.job.user, c.job.id).then((m) => { if (_certSheet === me && m) { me.made = m; _certsSheetPaint(); } });
  }
}
// "Made by Cath (Office), 19 Nov 2026, 14:02". certMade is written only when it is made from
// the cloud, so one made later on a phone has an older certMade: then only the time is known.
function _certsMadeText(c, m) {
  if (!c.made) return c.kind === 'combined' ? 'Not sent yet. It has its number, and nobody has downloaded or shared it.' : '';
  const at = correctionWhen(c.made);
  if (c.kind === 'combined') return `Made by ${c.cert.by || 'someone'}${correctionRoleText(c.cert.role)}${at ? ', ' + at : ''}`;
  const by = m && Math.abs(Date.parse(m.at) - Date.parse(c.made)) < 2000 && typeof m.name === 'string' ? m.name.trim().slice(0, 80) : '';
  return by ? `Made by ${by}${correctionRoleText(m.role)}${at ? ', ' + at : ''}` : `Made ${at}`;
}
// '' when it can be made again, else why not.
function _certsCant(c) {
  if (c.kind === 'job') return c.job.locked || c.job.onPhone ? '' : 'The job isn’t finished. It can be made again once it is.';
  if (typeof combineAgain !== 'function') return 'Combined certificates can’t be made on this device just now.';
  if (businessCertModeOrg(cloudScope()).kind !== 'cloud') return 'A combined certificate can only be made in a business with more than one person.';
  if (!c.jobs.every(j => j.row) && !c.gone) return 'The jobs on it haven’t been read yet.';
  if (c.gone) return `${c.gone === 1 ? 'A job' : c.gone + ' jobs'} on it ${c.gone === 1 ? 'is' : 'are'} no longer in the cloud, so it can’t be made again.`;
  if (c.open) return `${c.open === 1 ? 'A job' : c.open + ' jobs'} on it ${c.open === 1 ? 'isn’t' : 'aren’t'} finished. It can be made again once ${c.open === 1 ? 'it is' : 'they are'}.`;
  return '';
}
function _certsSheetPaint() {
  const me = _certSheet, body = document.getElementById('cert-body'), foot = document.getElementById('cert-foot');
  if (!me || !body || !foot) return;
  const c = certsModel().byKey.get(me.key);
  if (!c) { body.innerHTML = '<p class="muted pm-note">This certificate isn’t on the list any more.</p>'; foot.innerHTML = ''; return; }
  const fact = (k, v) => v ? `<div class="certs-fact"><dt>${k}</dt><dd>${escapeHTML(v)}</dd></div>` : '';
  const one = (j, row, since, newer) => `<button class="jm-row combine-row" data-cert="job" data-arg="${escapeHTML(j)}" ${row ? '' : 'aria-disabled="true"'}>
      <span class="combine-row-text"><strong>${escapeHTML(row ? row.name0 : 'Someone')}</strong>${row && row.date ? ' · ' + escapeHTML(formatDate(row.date)) : ''}<br>
        <span class="muted">${escapeHTML(row && row.meta || '')}</span>${since ? `<br><span class="cloud-redo">${escapeHTML(since)}</span>` : ''}${newer ? `<br><span class="muted">${escapeHTML(newer)}</span>` : ''}</span>
      ${row && !row.gone ? icon('chevron-right', 'ic-trail') : ''}</button>`;
  const meta = (r) => !r ? '' : [Number.isFinite(r.items) ? `${r.items} item${r.items === 1 ? '' : 's'}` : '', r.fails ? `${r.fails} fail${r.fails === 1 ? '' : 's'}` : '', r.onPhone ? `on this device` : ''].filter(Boolean).join(' · ');
  const jobs = c.kind === 'job'
    ? one(c.job.key, { name0: c.who[0] || c.title, date: c.job.date, meta: meta(c.job) }, c.changed, '')
    : c.jobs.map(j => one(j.row ? j.row.key : '', { name0: j.who || 'Someone', date: j.date, meta: j.gone ? 'No longer in the cloud' : meta(j.row), gone: !j.row }, j.since,
      j.newer ? `Now on ${j.newer.no ? 'certificate ' + j.newer.no : 'a newer certificate'}` : '')).join('');
  const why = _certsCant(c);
  body.innerHTML = `${me.dock && c.changed ? `<p class="office-warn" id="cert-warn">${escapeHTML(c.changed.replace(/ since$/, ' since this was made'))}.</p>` : ''}<dl class="certs-facts">${fact('Client', c.client)}${fact('Site', c.title)}${fact(c.from === c.to ? 'Test date' : 'Tested', _certsDates(c))}${
    c.kind === 'combined' ? fact('Engineers', c.who.join(', ')) : fact('Engineer', c.who[0] || '')}</dl>
    <p class="muted pm-note" id="cert-made">${escapeHTML(_certsMadeText(c, me.made))}</p>
    ${c.newer ? `<p class="pm-note" id="cert-newer">${escapeHTML(_certsNewer(c))}. You can still make this one again; its jobs stay on the newer one.</p>` : ''}
    <h4 class="combine-h">${c.kind === 'combined' ? `${c.jobs.length} jobs` : 'The job'}</h4>
    <div class="certs-jobs">${jobs}</div>
    ${me.error ? `<p class="pm-note pm-error" id="cert-error" role="status">${escapeHTML(me.error)}</p>` : ''}`;
  const now = c.kind === 'job' ? 'the job as it is now' : 'the jobs as they are now';   // 7A
  const note = why || (c.changed ? `Made again, it shows ${now}, changes included.` : `Made again, it ${c.no ? 'keeps its number and ' : ''}shows ${now}.`);
  foot.innerHTML = `<p class="muted pm-note" id="cert-why">${escapeHTML(note)}</p>
    <button class="btn-primary" id="cert-again" data-cert="again" ${why || me.busy ? 'disabled' : ''}>${icon('file-text')} ${me.busy ? 'Making the certificate…' : 'Make it again'}</button>`;
}

// A job on it, look-only: the Cloud tab's own sheet.
function certsJob(key) {
  const me = _certSheet, c = me && certsModel().byKey.get(me.key);
  const row = !c || !key ? null : (c.kind === 'job' ? c.job : (c.jobs.find(j => j.row && j.row.key === key) || {}).row);
  if (!row) return;
  const scope = cloudScope();
  me.over();
  _cloudLookStart(row, scope, 'certs');
}
// 3A 6A: a combined one opens its own sheet with its jobs ticked; an ordinary one is made by the
// phone that has the job, else from the cloud — exactly as the look-only job does (V171).
async function certsAgain() {
  const me = _certSheet, c = me && certsModel().byKey.get(me.key);
  if (!c || me.busy || _certsCant(c)) return false;
  const scope = cloudScope();
  if (c.kind === 'combined') {
    me.over();
    const r = c.jobs[0].row;
    return combineAgain(scope, { no: c.no, sign: c.cert.sign, jobs: c.cert.jobs }, { user: r.user, id: r.id, key: r.key });
  }
  if (c.job.onPhone) { me.over(); return produceReport(c.job.id).then(() => true, () => false); }
  const say = (w) => { if (_certSheet !== me) return false; me.busy = false; me.error = w; _certsSheetPaint(); return false; };
  me.busy = true; me.error = ''; _certsSheetPaint();
  const look = { key: c.job.key, scope, user: c.job.user, id: String(c.job.id), org: scope === 'mine' ? '' : scope, row: c.job, from: 'certs', loading: false, error: '', doc: null };
  const res = await syncCloudJob(look.user, look.id, look.org);
  if (_certSheet !== me) return false;
  if (!res.ok) {
    return say(res.offline ? 'You need a signal for this. Nothing was made.' : res.moved ? 'This job has moved to another business.'
      : res.gone ? 'This job isn’t in the cloud any more.' : (res.error || 'Couldn’t reach the cloud. Nothing was made.'));
  }
  look.doc = res.doc; look.jobOrg = res.org || '';
  const fx = cloudLookFixState(look);
  if (!fx.can) return say(fx.why || 'This certificate can’t be made from here.');
  me.over();
  return produceCloudReport(look).then(() => true, () => false);
}
