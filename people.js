/*!
 * PATGo PWA — the People page (V198, R104)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== People ==============
// Who is in the business, what each is doing and their work, for whoever RUNS it: the Owner, a
// Team leader or the Office (4A). An Engineer never gets it. A person opens beside the list on
// a computer, over it on an upright tablet, as a page of their own on a phone (5A): this month
// and last, what is planned for them, their newest jobs, and what may be done about them.
// OPTIONAL SUBSYSTEM (MAP rule 6), and it needs office.js: without either, the people are on the
// Business page in Settings (business.js businessPeopleHTML), as they were before V195.
//
// The business's own details (name, seats, leaving) are Settings' — render-settings.js.
//
// ⚠ Listed by name, never by a figure: this is for running a business, not a league table.
// ⚠ "Testing now" is Today's rule (V193 9B): not locked, worked on today, heard from within the
//   hour by the CLOUD's clock. After that it says when it last heard, never "stopped".
// ⚠ WHAT IT DOWNLOADS: people_summary when the page opens (about 200 bytes a person; the same as
//   last time, about 60), with the names, invites and approvals the Business page always read.
//   A person's ten newest jobs (about 2 KB) only when they are opened. No clock runs; Check again
//   reads it again. Memory only: nothing is stored.
// ⚠ Who may change a role or remove someone is business.js's word; the buttons here are its own.

const PEOPLE_LIVE_MS = 60 * 60 * 1000;
const PEOPLE_HOLD_MS = 60 * 1000;           // opened again within a minute: nothing is read
const PEOPLE_JOBS_FRESH_MS = 5 * 60 * 1000;
const PEOPLE_UPDATE_WORDS = 'The cloud hasn’t been set up for this page yet (supabase/v198-people.sql).';

let _people = null;   // { uid, org, sel, top, by: { [business]: { data, stamp, at, skew, busy, error, jobs: { [person]: { rows, at, busy, error } } } } }

function _peopleState() {
  const uid = (typeof _bizUid === 'function') ? _bizUid() : '';
  if (!_people || _people.uid !== uid) _people = { uid, org: '', sel: '', top: 0, by: {} };
  return _people;
}
function _peopleOf(org) {
  const st = _peopleState();
  return st.by[org] || (st.by[org] = { data: null, stamp: '', at: 0, skew: 0, busy: false, error: '', jobs: {} });
}

// ---- who, and which business ---------------------------------------------------------------
// The businesses with people in them that this person runs.
function peopleChoices() {
  if (typeof officeOrgs !== 'function' || typeof cloudScopeChoices !== 'function' || typeof officeStatus !== 'function') return [];
  const run = officeOrgs();
  return cloudScopeChoices().filter(c => run.some(b => b.id === c.id));
}
function peopleMay(org) { return peopleChoices().some(c => c.id === org); }
function peopleOrg() {
  const list = peopleChoices(), st = _peopleState();
  if (officeLevel()) { const org = officeOrg(); return list.some(c => c.id === org) ? org : ''; }
  if (list.some(c => c.id === st.org)) return st.org;
  const scope = cloudScope();
  return list.some(c => c.id === scope) ? scope : (list[0] ? list[0].id : '');
}
function peopleOpen(org) {
  if (!peopleChoices().length) return;
  const st = _peopleState();
  if (org) st.org = String(org);
  st.sel = '';
  state.settingsCategory = null;
  setView('people');
  peopleRead(peopleOrg(), false);
}
function peopleOrgSet(v) { const st = _peopleState(); st.org = String(v || ''); st.sel = ''; render(); peopleRead(peopleOrg(), false); }
function peopleBack() {
  const st = _peopleState();
  if (st.sel) { peopleClose(); return; }
  goBack(() => { state.jobsTab = 'cloud'; setView('sessions'); });   // V224.1
}

// ---- reading ---------------------------------------------------------------------------------
function _peopleErrWords(e) {
  const t = [e && e.message, e && e.code, e && e.hint, e && e.details].map(v => String(v || '')).join(' ');
  if (/people_(summary|jobs)/.test(t) && /PGRST202|Could not find the function|does not exist/i.test(t)) return PEOPLE_UPDATE_WORDS;
  if (/patgo_people_role/.test(t)) return 'Only the Owner, a Team leader or the Office can see this.';
  return 'Couldn’t reach the cloud.';
}
const _peopleN = (v) => (typeof v === 'number' && isFinite(v) && v >= 0) ? Math.round(v) : 0;
const _peopleText = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
const _peopleDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? v : '';
// The answer as the cloud says it. Anything PATGo couldn't have made is dropped (R64).
function _peopleClean(d) {
  if (!d || !/^\d{4}-\d{2}$/.test(String(d.month || '')) || !Array.isArray(d.people)) return null;
  const by = {};
  for (const p of d.people) {
    if (!p || !businessValidId(p.u)) continue;
    const l = (p.l && typeof p.l === 'object') ? p.l : null;
    by[p.u] = { u: p.u, n: _peopleText(p.n, 80), r: _peopleText(p.r, 20), gone: p.g === true, gd: _peopleDay(p.gd), t: _peopleN(p.t),
      j: _peopleN(p.j), i: _peopleN(p.i), f: _peopleN(p.f), pj: _peopleN(p.pj), pi: _peopleN(p.pi), pf: _peopleN(p.pf),
      last: l && Date.parse(l.ts) ? { ms: Date.parse(l.ts), at: Date.parse(l.at) || 0, s: _peopleText(l.s, 250), lk: l.lk === true } : null };
  }
  return { month: d.month, by };
}
function peopleRead(org, force) {
  const st = _peopleState(), x = _peopleOf(org);
  if (!org || x.busy || (!force && x.at && Date.now() - x.at < PEOPLE_HOLD_MS)) return Promise.resolve(false);
  if (_bizOffline()) { x.error = 'No signal.'; peoplePaint(); return Promise.resolve(false); }
  const quiet = (f) => { try { return Promise.resolve(f()).catch(() => false); } catch (e) { return Promise.resolve(false); } };
  x.busy = true;
  peoplePaint();
  return _bizClient().then((c) => Promise.all([
    // Each on its own: with no V198 SQL the names, invites and approvals are still there.
    c.rpc('people_summary', { o: org, have: x.data ? x.stamp : '' }).then((res) => {
      const d = res && !res.error ? res.data : null, same = !!(d && d.same === true && x.data), data = same ? x.data : _peopleClean(d);
      if (!data) throw (res && res.error) || new Error('no answer');
      const now = Date.parse(d.now);
      Object.assign(x, { data, skew: now ? now - Date.now() : 0, error: '' });
      if (!same) x.stamp = _peopleText(d.stamp, 64);
    }).catch((e) => { x.error = _peopleErrWords(e); }),
    quiet(() => businessTeamRead(c, st.uid)),
    quiet(() => businessWaitingRead(c, st.uid)),
    quiet(() => businessDelRead(c, st.uid)),
  ])).catch((e) => { x.error = _peopleErrWords(e); })
    .then(() => { x.busy = false; if (!x.error) x.at = Date.now(); if (_people === st) peoplePaint(); return !x.error; });
}
function peopleRefresh() {
  const org = peopleOrg(), sel = _peopleState().sel;
  if (sel) _peopleReadPerson(org, sel, true);
  return peopleRead(org, true);
}
// A person's own: their newest jobs, and the planned jobs this device doesn't hold yet.
function _peopleJobsOf(org, u) { const x = _peopleOf(org); return x.jobs[u] || (x.jobs[u] = { rows: null, at: 0, busy: false, error: '' }); }
function _peopleReadPerson(org, u, force) {
  const st = _peopleState(), k = _peopleJobsOf(org, u);
  if (typeof assignListRead === 'function' && typeof _assignOf === 'function') {
    const a = _assignOf(org);
    if (!a.loading && (force || !a.ok || Date.now() - a.at >= PEOPLE_JOBS_FRESH_MS)) { _assignState().org = org; assignListRead(); }
  }
  if (k.busy || (!force && k.at && Date.now() - k.at < PEOPLE_JOBS_FRESH_MS)) return Promise.resolve(false);
  if (_bizOffline()) { k.error = 'No signal.'; peoplePaint(); return Promise.resolve(false); }
  k.busy = true; k.error = '';
  peoplePaint();
  return _bizClient().then((c) => c.rpc('people_jobs', { o: org, u })).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (!d || !Array.isArray(d.jobs)) throw (res && res.error) || new Error('no answer');
    k.rows = d.jobs.filter(j => j && typeof j.id === 'string' && safeId(j.id)).map(j => Object.assign({ id: j.id, user: u,
      site: _peopleText(j.site, 250), name: _peopleText(j.name, 120), date: _peopleDay(j.date), engineer: _peopleText(j.engineer, 80),
      items: _peopleN(j.n_items), fails: _peopleN(j.n_fails), photos: _peopleN(j.photos), clientId: _peopleText(j.clientId, 80) }, _syncCertBits(j)));
    k.at = Date.now();
  }).catch((e) => { k.error = _peopleErrWords(e); }).then(() => { k.busy = false; if (_people === st) peoplePaint(); return !k.error; });
}
// Changed on this device: put right from the answer, never read again (rule 89).
function peopleJobTake(user, id, bits) {
  if (!_people) return;
  for (const org of Object.keys(_people.by)) {
    const k = _people.by[org].jobs[user];
    if (k && k.rows) for (const r of k.rows) if (r.id === String(id)) Object.assign(r, bits);
  }
}
function peopleJobGone(user, id) {
  if (!_people) return;
  for (const org of Object.keys(_people.by)) {
    const x = _people.by[org], k = x.jobs[user], n = k && k.rows ? k.rows.length : 0;
    if (!n) continue;
    k.rows = k.rows.filter(r => r.id !== String(id));
    const p = x.data && x.data.by[user];
    if (p && k.rows.length < n) p.t = Math.max(0, p.t - 1);
    k.at = 0;   // the next one down isn't held: read when they are next opened
  }
}

// ---- the rules -----------------------------------------------------------------------------------
// { month, here, left }: a line a person. The names, roles and emails are business.js's own (it
// hears of a change first); the figures are the summary's. `kind`: now, quiet, today, day, none.
function peopleModel(org) {
  const x = _peopleOf(org), by = x.data ? x.data.by : {}, me = _peopleState().uid, now = Date.now() + x.skew, day = reminderLocalDay(now);
  const team = businessTeam().people.filter(p => p.org === org), known = team.length > 0;
  const line = (u, p, s) => {
    const l = s && s.last, on = l ? reminderLocalDay(l.ms) : '', q = l ? splitSiteSnapshot(l.s) : {};
    const role = p ? p.role : (s && !s.gone && BUSINESS_ROLE_WORDS[s.r] ? s.r : '');
    return { u, p, role, name: (p && p.name) || (s && s.n) || '', you: u === me, email: (p && p.email) || '', left: !p && (known || !!(s && s.gone)), gd: s ? s.gd : '',
      figs: s ? { t: s.t, j: s.j, i: s.i, f: s.f, pj: s.pj, pi: s.pi, pf: s.pf } : null, on,
      at: l ? l.at : 0, site: l ? (q.site || l.s || 'Untitled job') : '', client: q.client || '',
      kind: !l ? 'none' : on !== day ? 'day' : l.lk ? 'today' : (now - l.at < PEOPLE_LIVE_MS ? 'now' : 'quiet') };
  };
  const rows = team.map(p => line(p.user, p, by[p.user]));
  for (const u of Object.keys(by)) if (!team.some(p => p.user === u)) rows.push(line(u, null, by[u]));
  const byName = (a, b) => (a.name || '\uffff').localeCompare(b.name || '\uffff', 'en-GB', { sensitivity: 'base' }) || (a.u < b.u ? -1 : 1);
  return { month: x.data ? x.data.month : '', here: rows.filter(r => !r.left).sort(byName), left: rows.filter(r => r.left && r.figs && r.figs.t).sort(byName) };
}
// Tests there at all: the Office doesn't (unless there is work of theirs from before).
function _peopleTests(r) { return r.left || r.role !== 'office' || !!(r.figs && r.figs.t); }

// ---- words ------------------------------------------------------------------------------------------
function _peopleMonth(ym, back) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  return m ? (UK_MONTH_NAMES[(+m[2] - 1 - (back || 0) + 12) % 12] || '') : '';
}
function _peopleName(r) { return r.name || (r.you ? 'Add your name' : 'No name yet'); }
function _peopleFirst(r) { return r.name ? r.name.trim().split(/\s+/)[0] : 'them'; }
function _peopleRole(r) { return r.left ? (r.gd ? 'Left ' + formatDate(r.gd) : 'Has left') : (BUSINESS_ROLE_WORDS[r.role] || ''); }
function _peopleWhen(r) {
  if (!_peopleTests(r)) return 'Doesn’t test';
  if (r.kind === 'none') return r.figs ? 'Nothing tested yet' : '–';
  if (r.kind === 'now') return 'Testing now';
  if (r.kind === 'quiet') return 'Last heard ' + new Date(r.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + ' today';
  if (r.kind === 'today') return 'Last tested today';
  const t = reminderLocalDay(Date.now() + _peopleOf(peopleOrg()).skew), y = new Date(t + 'T12:00:00Z');
  y.setUTCDate(y.getUTCDate() - 1);
  return 'Last tested ' + (y.toISOString().slice(0, 10) === r.on ? 'yesterday' : formatDate(r.on));
}
function _peoplePlace(r) { return !_peopleTests(r) || r.kind === 'none' ? '' : (r.client ? r.site + ', ' + r.client : r.site); }
function _peopleNum(r, k) {
  if (!r.figs || !_peopleTests(r)) return '<span class="muted">–</span>';
  const n = r.figs[k], w = n.toLocaleString('en-GB');
  return /f$/.test(k) && n ? `<span class="fail-text">${w}</span>` : w;
}
function _peopleFace(r) {
  const w = String(r.name || '').trim().split(/\s+/).filter(Boolean), ch = (t) => Array.from(t || '')[0] || '';
  return `<span class="td-face" aria-hidden="true">${escapeHTML((w.length > 1 ? ch(w[0]) + ch(w[w.length - 1]) : ch(w[0])).toUpperCase() || '?')}</span>`;
}
function _peopleStatusText(x) {
  const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (x.busy && !x.data) return 'Reading the cloud…';
  if (x.error) return x.error + (x.at ? ` This is as read at ${clock(x.at)}.` : '');
  const m = x.data ? _peopleMonth(x.data.month) : '';
  return (m ? `Jobs, items and fails are for ${m}. ` : '') + (x.at ? `Updated ${clock(x.at)}.` : '');
}

// ---- drawing ------------------------------------------------------------------------------------------
function _peopleRowHTML(r, sel) {
  const place = _peoplePlace(r), when = _peopleWhen(r), arg = escapeHTML(r.u);
  const now = r.left ? (r.on ? formatDate(r.on) : '–') : r.kind === 'now' ? '<span class="office-chip is-good">Testing now</span>' : `<span${_peopleTests(r) ? '' : ' class="muted"'}>${when}</span>`;
  return `<tr class="oj-row${sel ? ' is-sel' : ''}" data-action="people-pick" data-arg="${arg}">
      <td class="pp-name"><div class="pp-who">${_peopleFace(r)}<div><button class="oj-open" id="pp-row-${arg}" data-action="people-pick" data-arg="${arg}">${escapeHTML(_peopleName(r))}${r.you && r.name ? ' (you)' : ''}</button><div class="oj-sub">${escapeHTML(_peopleRole(r))}</div></div></div></td>
      <td class="pp-now">${now}${place ? `<div class="oj-sub">${escapeHTML(place)}</div>` : ''}</td>
      <td class="pp-n">${_peopleNum(r, 'j')}</td><td class="pp-n">${_peopleNum(r, 'i')}</td><td class="pp-n">${_peopleNum(r, 'f')}</td></tr>`;
}
function _peopleTableHTML(rows, sel, left) {
  const cols = [['pp-name', 'Name'], ['pp-now', left ? 'Last tested' : 'Now'], ['pp-n', 'Jobs'], ['pp-n', 'Items'], ['pp-n', 'Fails']];
  return `<table class="oj-table pp-table" id="${left ? 'people-left' : 'people-table'}">${officeThHTML(cols)}<tbody>${rows.map(r => _peopleRowHTML(r, r.u === sel)).join('')}</tbody></table>`;
}
function _peopleCardsHTML(rows, left) {
  return `<div class="pp-list" id="${left ? 'people-left' : 'people-table'}">${rows.map(r => {
    const place = _peoplePlace(r), f = r.figs, arg = escapeHTML(r.u);
    const when = r.kind === 'now' && !r.left ? '<span class="pp-live">Testing now</span>' : _peopleWhen(r);
    const n = (v, w) => `${v.toLocaleString('en-GB')} ${w}${v === 1 ? '' : 's'}`;
    return `<button class="pp-card" id="pp-row-${arg}" data-action="people-pick" data-arg="${arg}"><span class="pp-card-body"><b>${escapeHTML(_peopleName(r))}${r.you && r.name ? ' (you)' : ''}</b>
        <span class="oj-sub">${escapeHTML(_peopleRole(r))}</span><span class="oj-sub">${when}${place ? ': ' + escapeHTML(place) : ''}</span>
        ${f && (f.i || f.j) ? `<span class="oj-sub">${n(f.j, 'job')}, ${n(f.i, 'item')}${f.f ? `, <span class="fail-text">${n(f.f, 'fail')}</span>` : ''}</span>` : ''}</span>${icon('chevron-right')}</button>`;
  }).join('')}</div>`;
}
function _peopleInvitesHTML(org) {
  const list = businessTeam().invites.filter(v => v.org === org && v.st !== 'joined');   // V207: they are in the list above now
  if (!list.length) return '';
  return `<h2 class="h2 pp-h">Invites</h2><section class="td-card pp-invites" id="people-invites">${list.map((v, k) => {
    const when = v.st === 'waiting' ? (_bizUntil(v.until) ? ' until ' + _bizUntil(v.until) : '') : (_bizUntil(v.at) ? ' ' + _bizUntil(v.at) : '');
    return `<div class="op-line" id="biz-inv-0-${k}"><b>${escapeHTML(v.name)}, ${escapeHTML(BUSINESS_ROLE_WORDS[v.role])}</b><div class="oj-sub">${escapeHTML(v.email)}. ${escapeHTML(BUSINESS_INVITE_WORDS[v.st] + when)}</div>
        ${v.st === 'waiting' && v.cancel ? `<div class="op-btns"><button class="link-btn" data-action="biz-invite-share" data-arg="${escapeHTML(v.id)}">Share again</button><button class="link-btn danger" data-action="biz-invite-cancel" data-arg="${escapeHTML(v.id)}">Cancel invite</button></div>` : ''}</div>`;
  }).join('')}</section>`;
}

// A person: what is beside the list, and the whole page on a phone.
function _peoplePersonHTML(org, r) {
  const b = _bizOrg(org), k = _peopleJobsOf(org, r.u), tests = _peopleTests(r), f = r.figs, x = _peopleOf(org);
  const a = typeof _assignOf === 'function' ? _assignOf(org) : null, first = escapeHTML(_peopleFirst(r)), arg = escapeHTML(org + ':' + r.u);
  const plan = !r.left && r.role !== 'office' && typeof assignEdit === 'function'
    ? `<button class="btn-primary pp-plan" id="people-plan" data-action="people-plan" data-arg="${escapeHTML(r.u)}">Plan a job for ${r.you ? 'yourself' : first}</button>` : '';
  const month = x.data ? x.data.month : '', row = (w, ks, bold) => `<tr><td>${w}</td>${ks.map(c => `<td>${bold ? '<b>' : ''}${_peopleNum(r, c)}${bold ? '</b>' : ''}</td>`).join('')}</tr>`;
  const figs = tests && f ? `<table class="pp-figs" id="people-figs"><thead><tr><th scope="col"><span class="sr-only">Month</span></th><th scope="col">Jobs</th><th scope="col">Items</th><th scope="col">Fails</th></tr></thead>
      <tbody>${row(`This month <span class="oj-sub">${_peopleMonth(month)}</span>`, ['j', 'i', 'f'], true)}${row(`Last month <span class="oj-sub">${_peopleMonth(month, 1)}</span>`, ['pj', 'pi', 'pf'])}</tbody></table>` : '';
  const rows = a ? a.rows.filter(v => v.u === r.u && !v.st).sort((p, q) => (p.d || '9') < (q.d || '9') ? -1 : 1) : [];
  const planned = !tests || r.left || !a ? '' : `<h3 class="pp-sec">Planned${rows.length ? ` (${rows.length})` : ''}</h3>` + (rows.length
    ? `<div>${rows.slice(0, 5).map(v => `<button class="pp-job" data-action="people-planned" data-arg="${escapeHTML(v.id)}"><span><b>${escapeHTML(v.s)}</b><span class="oj-sub">${escapeHTML(v.c)}</span></span><span class="muted pp-when">${v.d ? formatDate(v.d) : 'Any day'}</span></button>`).join('')}</div>${rows.length > 5 ? `<p class="muted pp-note">And ${rows.length - 5} more, in Planned Jobs.</p>` : ''}`
    : `<p class="muted pp-note">${a.ok ? 'Nothing planned.' : a.error ? escapeHTML(a.error) : 'Reading the cloud…'}</p>`);
  const total = f ? f.t : 0, find = certNeedFinder();   // V200
  const jobs = !tests ? '' : `<h3 class="pp-sec">Jobs</h3>` + (k.rows && k.rows.length
    ? `<div id="people-jobs">${k.rows.map(j => { const v = _peopleJobRow(org, r, j, find), s = officeStatus(v);
        return `<button class="pp-job" data-action="people-job" data-arg="${escapeHTML(j.id)}"><span><b>${escapeHTML(v.title)}</b>${v.client ? `<span class="oj-sub">${escapeHTML(v.client)}</span>` : ''}<span class="oj-sub">${j.date ? escapeHTML(formatDate(j.date)) + ', ' : ''}${j.items} item${j.items === 1 ? '' : 's'}${j.fails ? `, <span class="fail-text">${j.fails} fail${j.fails === 1 ? '' : 's'}</span>` : ''}</span></span><span class="office-chip ${s.cls}">${escapeHTML(s.words)}</span></button>`; }).join('')}</div>
      <button class="pm-look-link pp-all" id="people-all" data-action="people-all" data-arg="${escapeHTML(r.u)}">See ${total > k.rows.length ? `all ${total.toLocaleString('en-GB')}` : 'them'} in Jobs ${icon('chevron-right', 'ic-trail')}</button>`
    : `<p class="muted pp-note" id="people-jobs-none">${k.error ? escapeHTML(k.error) : k.rows ? 'No jobs yet.' : 'Reading the cloud…'}</p>`);
  const p = r.p, may = !!(b && p) && businessMayRemove(b, p);
  const btns = r.you ? `<button class="link-btn" id="people-myname" data-action="biz-myname" data-arg="${escapeHTML(org)}">${r.name ? 'Change your name' : 'Add your name'}</button>`
    : (b && p && b.role === 'owner' && p.role !== 'owner' ? `<button class="link-btn" id="people-role" data-action="biz-role" data-arg="${arg}">Change role</button>` : '')
      + (may ? `<button class="link-btn danger" id="people-remove" data-action="biz-remove" data-arg="${arg}">Remove</button>` : '');
  const used = may ? `<p class="muted pp-note">Last used PATGo: <span id="people-used-${escapeHTML(org + '-' + r.u)}">${escapeHTML(businessUsedWords(_bizHeardOf(b, p)))}</span></p>` : '';
  return `${plan}${figs}${planned}${jobs}${used || btns ? `<div class="pp-foot">${used}<div class="op-btns">${btns}</div></div>` : ''}`;
}
function _peopleSub(r) {
  const seat = !r.left && businessPaidRole(r.role) ? ', paid seat' : '';
  return `${escapeHTML(_peopleRole(r) + seat)}${r.email ? `<br>${escapeHTML(r.email)}` : ''}`;
}
// A job of theirs as the Jobs list would hold it, so the look and its chip are the same.
function _peopleJobRow(org, r, j, find) {
  const q = splitSiteSnapshot(j.site);
  return Object.assign({}, j, { noCert: (find || certNeedFinder())(Object.assign({}, j, { org })).none, title: q.site || j.name || j.site || 'Untitled job', client: q.client || '', key: j.user + '|' + j.id, mine: r.you,
    onPhone: r.you && (state.sessions || []).some(s => String(s && s.id) === j.id), who: { user: r.u, name: r.name || j.engineer || 'Someone', left: r.left, you: r.you } });
}

function renderPeople() {
  const st = _peopleState(), org = peopleOrg(), x = _peopleOf(org), m = peopleModel(org), b = _bizOrg(org), lv = officeLevel(), wide = officeWide();
  const side = document.getElementById('people-side');
  st.top = side ? (side.scrollTop || 0) : 0;
  const all = m.here.concat(m.left), on = st.sel ? all.find(r => r.u === st.sel) : null;
  const again = `<button class="icon-btn page-again${x.busy ? ' is-busy' : ''}" id="people-refresh" data-action="people-refresh" aria-label="Read again"${x.busy ? ' disabled' : ''}>${icon('refresh-cw')}</button>`;
  const back = `<button class="icon-btn" id="people-back" data-action="people-back" aria-label="Back">${icon('chevron-left')}</button>`;
  if (on && !wide) {
    return `<div class="screen" id="people-page"><header class="td-head">${back}<div class="td-title"><h1 class="h1" id="screen-title" tabindex="-1">${escapeHTML(_peopleName(on))}</h1><p class="muted">${_peopleSub(on)}</p></div>${again}</header>
      <div class="pp-page" id="people-person">${_peoplePersonHTML(org, on)}</div></div>`;
  }
  const sub = `${businessLabel(b)}. ${m.here.length ? `${m.here.length} ${m.here.length === 1 ? 'person' : 'people'}.` : ''}`;
  const invite = businessMayInvite(b) ? `<button class="btn-primary ${wide ? 'office-head-btn' : 'pp-invite'}" id="biz-invite-0" data-action="biz-invite" data-arg="${escapeHTML(org)}">Invite someone</button>` : '';
  const list = (rows, left) => wide ? _peopleTableHTML(rows, st.sel, left) : _peopleCardsHTML(rows, left);
  const main = `${businessWaitingHTML(b, 0)}
      <p class="muted pp-status" id="people-status" role="status">${escapeHTML(_peopleStatusText(x))}</p>
      ${m.here.length ? list(m.here, false) : `<p class="muted pm-note" id="people-none">${x.busy ? 'Reading who’s here…' : 'Couldn’t read who’s here. Read again with a signal.'}</p>`}
      ${m.left.length ? `<h2 class="h2 pp-h">Left</h2>${list(m.left, true)}` : ''}
      ${_peopleInvitesHTML(org)}`;
  if (!wide) {
    const picks = lv === '' ? peopleChoices() : [];
    const pick = picks.length > 1 ? `<label class="cloud-scope" for="people-scope"><span class="cloud-scope-label">Showing</span>
      <select class="cloud-scope-select" id="people-scope" data-change-action="people-scope" aria-label="Showing">${picks.map(c => `<option value="${escapeHTML(c.id)}"${c.id === org ? ' selected' : ''}>${escapeHTML(c.label)}</option>`).join('')}</select></label>` : '';
    return `<div class="screen" id="people-page"><header class="td-head">${lv === '' || pageFrom() ? back : ''}<div class="td-title"><div class="pt-name"><h1 class="h1" id="screen-title" tabindex="-1">People</h1>${pageHowHTML()}</div><p class="muted" id="people-sub">${escapeHTML(sub)}</p></div>${again}</header>
      ${officeChooserBarHTML()}${pick}${invite}${main}</div>`;
  }
  // A job opened from a person takes the panel; shutting it is back to the person.
  const look = state.cloudLook && state.cloudLook.panel;
  const body = look ? officeSplitHTML(main) : `<div class="oj-wrap${on ? ' has-look' : ''}"><div class="oj-main">${main}</div>${on ? `<div class="oj-backdrop" data-action="people-close"></div>
      <aside class="oj-side" id="people-side" aria-labelledby="people-side-title"><div class="oj-side-head"><div><h2 class="oj-side-title" id="people-side-title" tabindex="-1">${escapeHTML(_peopleName(on))}</h2><p class="muted oj-side-sub">${_peopleSub(on)}</p></div>
        <button class="icon-btn-sm" id="people-close" data-action="people-close" aria-label="Close">${icon('x')}</button></div>${_peoplePersonHTML(org, on)}</aside>` : ''}</div>`;
  return `<div class="screen screen-wide" id="people-page">
      ${officeHeadHTML('People', `<p class="muted office-more-sub" id="people-sub">${escapeHTML(sub)}</p>`, again + invite)}
      ${body}</div>`;
}
// office.js, after the page is in: the person beside the list keeps their place.
function peopleAfterRender() {
  const side = state.view === 'people' ? document.getElementById('people-side') : null;
  if (side && _people && _people.top) side.scrollTop = _people.top;
}
// An answer landed. Nothing on the page is typed in, but a sheet over it may be.
function peoplePaint() {
  if (typeof document === 'undefined' || state.view !== 'people') return false;
  if (document.getElementById('name-sheet-input')) return false;
  const a = document.activeElement, held = a && a.id && /^(pp-row-|people-|biz-)/.test(a.id) ? a.id : '';
  render();
  const el = held ? document.getElementById(held) : null;
  if (el && typeof el.focus === 'function') { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
  return true;
}

// ---- taps ------------------------------------------------------------------------------------------------
function peoplePick(u) {
  const st = _peopleState(), org = peopleOrg(), m = peopleModel(org);
  if (!m.here.concat(m.left).some(r => r.u === u)) return;
  if (state.cloudLook && state.cloudLook.panel) cloudLookClose();   // a job of somebody else's was open
  st.sel = u; st.top = 0;
  const old = document.getElementById('people-side');
  if (old) old.scrollTop = 0;
  render();
  if (!officeWide() && typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  const t = document.getElementById(officeWide() ? 'people-side-title' : 'screen-title');
  if (t && typeof t.focus === 'function') { try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); } }
  _peopleReadPerson(org, u, false);
}
function peopleClose() {
  const st = _peopleState(), was = st.sel;
  if (!was) return false;
  st.sel = '';
  render();
  const el = document.getElementById('pp-row-' + was);
  if (el && typeof el.focus === 'function') el.focus();   // back to where they were in the list
  return true;
}
function _peopleOn() { const st = _peopleState(), m = peopleModel(peopleOrg()); return m.here.concat(m.left).find(r => r.u === st.sel) || null; }
function peopleJob(id) {
  const org = peopleOrg(), r = _peopleOn(), k = r ? _peopleJobsOf(org, r.u) : null, j = k && k.rows ? k.rows.find(v => v.id === id) : null;
  if (j && typeof _cloudLookStart === 'function') _cloudLookStart(_peopleJobRow(org, r, j), org, 'people');
}
// The Jobs page, everyone else's put aside.
function peopleAll(u) {
  const org = peopleOrg();
  if (!state.cloudJobs) _cloudReset();
  if (state.cloudJobs.busy) return;
  Object.assign(state.cloudJobs, { scope: org, q: '', person: u, fails: false, selecting: false, selected: {}, lockf: '', lockMine: false });
  state.jobsTab = 'cloud';
  setView('sessions');
  cloudJobsLoad(false);
}
function peoplePlan(u) {
  const org = peopleOrg();
  if (!org || typeof assignEdit !== 'function') return Promise.resolve(false);
  if (_bizOffline()) { showToast('You need a signal to plan a job for someone.'); return Promise.resolve(false); }
  _assignState().org = org;
  if (_assignOf(org).ok) { assignEdit('', { u }); return Promise.resolve(true); }
  return assignListRead().then((ok) => { if (ok && state.view === 'people') assignEdit('', { u }); else if (!ok) showToast('Couldn’t read Planned Jobs. Try again.'); return !!ok; });
}
// One already planned: changed on this page, in the same sheet Planned Jobs opens.
function peoplePlanned(id) {
  if (typeof assignEdit !== 'function') return;
  _assignState().org = peopleOrg();
  assignEdit(id);
}

// The Cloud tab's button on a tester's phone (5A).
function peopleLineHTML() {
  if (!peopleChoices().length || officeLevel()) return '';   // this order: with no office.js there is no officeLevel either
  return `<button class="pm-look-link bin-line certs-line" id="people-line" data-action="people-open">${icon('user')} People ${icon('chevron-right', 'ic-trail')}</button>`;
}
