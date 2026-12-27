/*!
 * PATGo PWA — the Today page (V193, R101)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== Today ==============
// What is going on, for whoever RUNS a business (office.js officeOrgs): who is testing and
// where, what was done today, what waits for them, what is coming up. A computer opens on it;
// so does the phone of somebody who only does office work; an Owner's phone has it as a button
// in the Cloud tab (10A). OPTIONAL SUBSYSTEM (MAP rule 6), and it needs office.js: without
// either, a computer opens on Jobs, as in V192.
//
// ⚠ "Testing now" (9B) = not locked, worked on today, and heard from within TODAY_LIVE_MS by
//   the CLOUD's clock. A phone sends its work a few seconds after each save, but only with a
//   signal and PATGo open: no signal looks the same as stopped, so after the hour the page says
//   when it last heard and never guesses. Nobody's location is asked for or shown.
// ⚠ WHAT IT DOWNLOADS (Peter: always the concern). today_board: once a minute, only while the
//   page is on screen; the same as last time is about 60 bytes, else about 200 a job worked on
//   today. today_counts and the lists other pages already have (Planned Jobs, Retests, what
//   waits for approval): on opening, and every TODAY_SLOW_MS. Memory only: nothing is stored.
//
// The rules are all in todayModel(), which draws nothing. Painted in place (#today-area), so a
// minute's news never moves the page or drops the keyboard's place.

const TODAY_LIVE_MS = 60 * 60 * 1000;
const TODAY_TICK_MS = 60 * 1000;
const TODAY_SLOW_MS = 5 * 60 * 1000;
const TODAY_DAYS = 4;          // Coming up: this many days, then "and N more"
const TODAY_UPDATE_WORDS = 'The cloud hasn’t been set up for the Today page yet (supabase/v193-today.sql).';

let _today = null;             // { uid, org, by: { [business]: { board, stamp, at, skew, counts, slowAt, busy, error } } }
let _todayTimer = null, _todayWatched = false;

function _todayState() {
  const uid = (typeof _bizUid === 'function') ? _bizUid() : '';
  if (!_today || _today.uid !== uid) _today = { uid, org: '', by: {} };
  return _today;
}
function _todayOf(org) {
  const st = _todayState();
  return st.by[org] || (st.by[org] = { board: null, stamp: '', at: 0, skew: 0, counts: null, slowAt: 0, busy: false, error: '' });
}
function todayMay() { return typeof officeOrgs === 'function' && officeOrgs().length > 0; }
// The business shown: the office layout's own; on a tester's phone the one picked here, else
// the one the Cloud tab is showing.
function todayOrg() {
  if (!todayMay()) return '';
  if (officeLevel()) return officeOrg();
  const list = officeOrgs(), st = _todayState(), scope = cloudScope();
  if (list.some(b => b.id === st.org)) return st.org;
  return list.some(b => b.id === scope) ? scope : officeOrg();
}
function todayTeam(org) { return typeof cloudScopeChoices === 'function' && cloudScopeChoices().some(c => c.id === org); }
function todayOrgSet(v) { _todayState().org = String(v || ''); render(); }

function todayOpen() { if (!todayMay()) return; _todayState().org = ''; setView('today'); }
function todayBack() { goBack(() => { state.jobsTab = 'cloud'; setView('sessions'); }); }   // V224.1

// ---- reading ----------------------------------------------------------------------------------
function _todayErr(e) { return [e && e.message, e && e.code, e && e.hint, e && e.details].map(v => String(v || '')).join(' '); }
function _todayErrWords(t) {
  if (/today_(board|counts)/.test(t) && /PGRST202|Could not find the function|does not exist/i.test(t)) return TODAY_UPDATE_WORDS;
  if (/patgo_today_role/.test(t)) return 'Only the Owner, a Team leader or the Office can see this.';
  return 'Couldn’t reach the cloud.';
}
const _todayN = (v) => (typeof v === 'number' && isFinite(v) && v >= 0) ? Math.round(v) : 0;
const _todayText = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
// The board as the cloud says it. Anything PATGo couldn't have made is dropped (R64).
function _todayClean(d) {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(String(d.day || '')) || !Array.isArray(d.jobs)) return null;
  const jobs = d.jobs.filter(j => j && businessValidId(j.u) && typeof j.id === 'string' && safeId(j.id)).map(j => ({
    u: j.u, id: j.id, w: _todayText(j.w, 80) || 'Someone', s: _todayText(j.s, 250), g: _todayText(j.g, 40),
    n: _todayN(j.n), f: _todayN(j.f), ti: _todayN(j.ti), tf: _todayN(j.tf), at: Date.parse(j.at) || 0, lk: j.lk === true, la: Date.parse(j.la) || 0 }));
  const people = (Array.isArray(d.people) ? d.people : []).filter(p => p && businessValidId(p.u)).map(p => ({ u: p.u, n: _todayText(p.n, 80) || 'Someone' }));
  return { day: d.day, jobs, people };
}

function todayRead(org, force) {
  const st = _todayState(), x = _todayOf(org);
  if (!org || x.busy) return Promise.resolve(false);
  if (_bizOffline()) { x.error = 'No signal.'; todayPaint(); return Promise.resolve(false); }
  const slow = force || !x.slowAt || Date.now() - x.slowAt >= TODAY_SLOW_MS;
  x.busy = true;
  if (!x.board) todayPaint();
  return _bizClient().then((c) => c.rpc('today_board', { o: org, have: x.board ? x.stamp : '' }).then((res) => {
    const d = res && !res.error ? res.data : null, same = !!(d && d.same === true && x.board), board = same ? x.board : _todayClean(d);
    if (!board) throw (res && res.error) || new Error('no answer');
    const now = Date.parse(d.now);
    Object.assign(x, { board, at: Date.now(), skew: now ? now - Date.now() : 0, error: '' });
    if (!same) x.stamp = typeof d.stamp === 'string' ? d.stamp : '';
    return slow ? _todaySlow(c, st, org, force) : true;
  })).then(() => true, (e) => { x.error = _todayErrWords(_todayErr(e)); return false; })
    .then((ok) => { x.busy = false; if (_today === st) todayPaint(); return ok; });
}
// The rest: each on its own, so one that fails leaves the others.
function _todaySlow(c, st, org, force) {
  const x = _todayOf(org), quiet = (f) => { try { return Promise.resolve(f()).catch(() => false); } catch (e) { return Promise.resolve(false); } };
  const jobs = [quiet(() => c.rpc('today_counts', { o: org }).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (d && typeof d === 'object') x.counts = { cert: _todayN(d.cert), redo: _todayN(d.redo), open: _todayN(d.open), mi: _todayN(d.mi), mf: _todayN(d.mf) };
  }))];
  if (typeof retestsRead === 'function') jobs.push(quiet(() => retestsRead(org, force === true)));
  if (todayTeam(org)) {
    if (typeof assignListRead === 'function') jobs.push(quiet(() => { _assignState().org = org; return assignListRead(); }));
    if (typeof businessWaitingRead === 'function') jobs.push(quiet(() => businessWaitingRead(c, st.uid)));
    if (typeof businessDelRead === 'function') jobs.push(quiet(() => businessDelRead(c, st.uid)));
  }
  x.slowAt = Date.now();
  return Promise.all(jobs).then(() => { x.ready = true; return true; });
}
function todayRefresh() { return todayRead(todayOrg(), true); }

// Once a minute, only while the page is on screen. Leaving it stops the clock.
function todayTick() {
  if (state.view !== 'today') { clearInterval(_todayTimer); _todayTimer = null; return false; }
  try { if (document.visibilityState === 'hidden') return false; } catch (e) { /* showing */ }
  todayRead(todayOrg(), false);
  return true;
}
function _todayVisible() {
  if (state.view === 'today' && Date.now() - _todayOf(todayOrg()).at >= TODAY_TICK_MS) todayTick();
}
function _todayWatch() {
  if (!_todayTimer) {
    _todayTimer = setInterval(todayTick, TODAY_TICK_MS);
    if (_todayTimer && typeof _todayTimer.unref === 'function') _todayTimer.unref();   // the harness's clock; a browser's is a number
  }
  if (!_todayWatched && typeof document.addEventListener === 'function') { _todayWatched = true; document.addEventListener('visibilitychange', _todayVisible); }
}

// ---- the rules ----------------------------------------------------------------------------------
// { team, day, rows, idle, fig, wait, coming, later, booked } — see each part.
function todayModel(org) {
  const x = _todayOf(org), b = x.board, team = todayTeam(org), me = _todayState().uid, now = Date.now() + x.skew;
  const day = b ? b.day : reminderLocalDay(), c = x.counts;
  const plans = (team && typeof _assignOf === 'function') ? _assignOf(org).rows.filter(r => !r.st) : [];
  const out = { team, day, rows: [], idle: [], fig: null, wait: [], coming: [], later: 0, booked: [] };

  // Who is where: one line a job. Testing now, then not heard from, then not started, then finished.
  const RANK = { now: 0, quiet: 1, planned: 2, done: 3 };
  if (b) {
    const today = (ms) => !!ms && reminderLocalDay(ms) === day;
    for (const j of b.jobs) {
      const p = splitSiteSnapshot(j.s), kind = j.lk ? 'done' : (now - j.at < TODAY_LIVE_MS ? 'now' : 'quiet');
      out.rows.push(Object.assign({}, j, { key: j.u + '|' + j.id, kind, site: p.site || j.s || 'Untitled job', client: p.client || '', you: j.u === me, sort: j.lk ? j.la : j.at,
        finished: j.lk && today(j.la) }));
    }
    const here = new Set(b.jobs.map(j => j.id));
    if (team) for (const r of plans) {
      if (!r.u || r.d !== day || here.has(r.j)) continue;
      out.rows.push({ key: 'plan|' + r.id, kind: 'planned', u: r.u, w: _assignName(_assignOf(org), r.u), site: r.s, client: r.c, you: r.u === me, sort: 0 });
    }
    // V207 (c1): somebody is in one place at a time: the open job of theirs heard about last. Their
    // others were worked on within the hour, but not now.
    const last = new Map();
    for (const r of out.rows) if (r.kind === 'now' && !(last.get(r.u) && last.get(r.u).at >= r.at)) last.set(r.u, r);
    for (const r of out.rows) if (r.kind === 'now' && last.get(r.u) !== r) { r.kind = 'quiet'; r.earlier = true; }
    out.rows.sort((p, q) => RANK[p.kind] - RANK[q.kind] || q.sort - p.sort || (p.w < q.w ? -1 : p.w > q.w ? 1 : 0));
    const busy = new Set(out.rows.map(r => r.u));
    if (team) out.idle = b.people.filter(p => !busy.has(p.u)).map(p => p.u === me ? 'you' : p.n);
    const sum = (k) => b.jobs.reduce((n, j) => n + j[k], 0);
    out.fig = team
      ? [[new Set(out.rows.filter(r => r.kind === 'now').map(r => r.u)).size, 'testing now'], [out.rows.filter(r => r.finished).length, 'finished today'], [sum('ti'), 'items today'], [sum('tf'), 'fails today', true]]
      : [[sum('ti'), 'items today'], [sum('tf'), 'fails today', true], [c ? c.mi : null, 'items this month'], [c ? c.mf : null, 'fails this month', true]];
  }

  // Waiting for you: [how many, what (one), what (more), the button (one), (more), where].
  const add = (n, one, more, btn, btns, go) => { if (n > 0) out.wait.push({ n, words: n === 1 ? one : more, btn: n === 1 ? btn : btns, go }); };
  if (c) add(c.cert, 'job needs a certificate', 'jobs need a certificate', 'Make it', 'Make them', 'cert');
  if (team) {
    const mine = (f) => (typeof f === 'function') ? f().filter(w => w.org === org).length : 0;
    add(mine(typeof businessDelDecide === 'function' && businessDelDecide), 'delete request to approve', 'delete requests to approve', 'Look', 'Look', 'people');
    add(mine(typeof businessWaiting === 'function' && businessWaiting), 'job move to approve', 'job moves to approve', 'Look', 'Look', 'people');
    add(typeof testersDue === 'function' ? testersDue(org) : 0, 'tester due calibration', 'testers due calibration', 'Look', 'Look', 'testers');   // V203 (6A)
    add(plans.filter(r => !r.u).length, 'planned job with nobody on it', 'planned jobs with nobody on them', 'Choose', 'Choose', 'planned');
    add(plans.filter(r => r.u && r.d && r.d < day).length, 'planned job past its date, not started', 'planned jobs past their date, not started', 'Open', 'Open', 'planned');
  }
  if (c) add(c.redo, 'corrected job, certificate to make again', 'corrected jobs, certificates to make again', 'Open', 'Open', 'cert');
  const rt = (typeof _retOf === 'function' && typeof retestsModel === 'function') ? _retOf(org) : null, rm = rt && rt.data ? retestsModel(rt.data, { all: true }, day) : null;
  if (rm) add(rm.counts.overdue, 'repeat site overdue a retest', 'repeat sites overdue a retest', 'Open', 'Open', 'retests');
  if (c && !team) add(c.open, 'job from an earlier day not finished', 'jobs from earlier days not finished', 'Open', 'Open', 'open');

  // Coming up: a team's planned jobs by day; working on your own, the retests booked.
  const days = new Map();
  for (const r of plans) if (r.d && r.d > day) { if (!days.has(r.d)) days.set(r.d, []); days.get(r.d).push(r); }
  const list = Array.from(days.keys()).sort();
  out.coming = list.slice(0, TODAY_DAYS).map(d => ({ d, n: days.get(d).length, nobody: days.get(d).some(r => !r.u),
    who: Array.from(new Set(days.get(d).filter(r => r.u).map(r => _assignName(_assignOf(org), r.u)))) }));
  out.later = list.slice(TODAY_DAYS).reduce((n, d) => n + days.get(d).length, 0);
  if (rm && !team) {
    for (const k of Object.keys(rm.groups)) for (const r of rm.groups[k]) if (r.act === 'booked' && !r.next) out.booked.push({ id: r.id, n: r.n, c: r.c || '', on: r.mark.on || '' });
    out.booked.sort((p, q) => (p.on || '9') < (q.on || '9') ? -1 : (p.on || '9') > (q.on || '9') ? 1 : 0);
  }
  return out;
}

// ---- words ---------------------------------------------------------------------------------------
const _todayDays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function _todayDate(iso, short) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return '';
  const wd = _todayDays[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()], mon = UK_MONTH_NAMES[+m[2] - 1] || '';
  return short ? `${wd.slice(0, 3)} ${+m[3]} ${mon.slice(0, 3)}` : `${wd} ${+m[3]} ${mon}`;
}
function _todayClock(ms) { return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
function _todayHeard(r, now) {
  if (r.kind === 'planned') return 'Nothing sent today';
  if (r.kind === 'done') return !r.la ? 'Finished' : `Finished ${r.finished ? 'at ' + _todayClock(r.la) : formatDate(reminderLocalDay(r.la))}`;
  if (r.kind === 'quiet') return `Last heard ${_todayClock(r.at)}`;
  const m = Math.max(0, Math.floor((now - r.at) / 60000));
  return m < 1 ? 'Last heard just now' : `Last heard ${m} min ago`;
}
const _TODAY_CHIPS = { now: ['is-good', 'Testing now'], quiet: ['', 'Not finished'], planned: ['is-warn', 'Not started'], done: ['is-accent', 'Finished'] };
function _todayInitials(name) {
  const w = String(name || '').trim().split(/\s+/).filter(Boolean);
  const ch = (t) => Array.from(t || '')[0] || '';
  return (w.length > 1 ? ch(w[0]) + ch(w[w.length - 1]) : ch(w[0])).toUpperCase() || '?';
}

// ---- drawing -----------------------------------------------------------------------------------------
function _todaySubText(org) {
  const x = _todayOf(org), lv = officeLevel(), small = lv === '' || lv === 'phone';
  const day = small ? _todayDate((x.board && x.board.day) || reminderLocalDay(), true) : '';
  if (x.error) return `${day ? day + '. ' : ''}${x.error}${x.at ? ` This is as read at ${_todayClock(x.at)}.` : ''}`;
  if (!x.at) return day || 'Reading the cloud…';
  const when = `${small ? 'u' : 'U'}pdated ${_todayClock(x.at)}`;
  return small ? `${day}, ${when}` : `${when}, as ${todayTeam(org) ? 'each phone last sent its work' : 'your work was last sent'}`;
}
function _todayRowHTML(r, i, now) {
  const [cls, chip] = r.earlier ? ['', 'Earlier today'] : _TODAY_CHIPS[r.kind], who = r.you ? `${r.w} (you)` : r.w;
  const items = r.kind === 'planned' ? 'Planned today' : `${r.n} item${r.n === 1 ? '' : 's'}${r.ti < r.n ? `<span class="td-sub">${r.ti} today</span>` : ''}`;
  const fails = r.kind === 'planned' ? '' : (r.f ? `<span class="fail-text">${r.f} fail${r.f === 1 ? '' : 's'}</span>` : '<span class="muted">No fails</span>');
  return `<button class="td-row" id="td-row-${i}" data-action="today-row" data-arg="${escapeHTML(r.key)}">
      <span class="td-face" aria-hidden="true">${escapeHTML(_todayInitials(r.w))}</span>
      <span class="td-who">${escapeHTML(who)}</span>
      <span class="td-place"><span class="td-site">${escapeHTML(r.client ? r.site + ', ' + r.client : r.site)}</span><span class="td-sub">${escapeHTML(_todayHeard(r, now))}</span></span>
      <span class="td-items">${items}</span><span class="td-fails">${fails}</span>
      <span class="td-chip"><span class="office-chip ${cls}">${chip}</span></span></button>`;
}
function _todayAreaHTML(org) {
  const x = _todayOf(org), m = todayModel(org), now = Date.now() + x.skew;
  const card = (id, title, body) => `<section class="td-card${m.team ? '' : ' td-solo'}" id="td-${id}" aria-labelledby="td-${id}-h"><h2 class="td-h" id="td-${id}-h">${title}</h2>${body}</section>`;
  const note = (w) => `<p class="muted td-note">${w}</p>`;
  const again = x.error ? `<button class="btn-secondary td-again" id="td-again" data-action="today-refresh">Try again</button>` : '';
  const fig = m.fig ? `<section class="td-figs" aria-label="Today in figures">${m.fig.map(([n, words, bad]) => `<div class="td-fig"><b${bad && n ? ' class="fail-text"' : ''}>${n === null ? '–' : n.toLocaleString('en-GB')}</b><span>${words}</span></div>`).join('')}</section>` : '';
  const wait = card('wait', 'Waiting for you', m.wait.length
    ? m.wait.map((w, i) => `<button class="td-wait" id="td-wait-${i}" data-action="today-wait" data-arg="${w.go}"><b>${w.n}</b><span>${w.words}</span><span class="td-go">${w.btn}</span></button>`).join('')
    : note(x.ready ? 'Nothing is waiting for you.' : (x.error ? 'Not read yet.' : 'Reading the cloud…')));
  const idle = m.idle.length ? note(`Nothing today: ${escapeHTML(m.idle.join(', '))}`) : '';
  const who = m.team ? card('who', 'Who is where', x.board ? (m.rows.length ? m.rows.map((r, i) => _todayRowHTML(r, i, now)).join('') : note('Nobody has sent any work today.')) + idle : note(x.error ? 'Not read yet.' : 'Reading the cloud…')) : '';
  const own = m.team ? '' : (m.rows.length ? card('who', 'Your jobs today', m.rows.map((r, i) => _todayRowHTML(r, i, now)).join('')) : '');
  const planned = (typeof _assignOf === 'function' && m.team) ? _assignOf(org) : null;
  const coming = !m.team || !planned ? '' : card('coming', 'Coming up', !planned.ok ? note(planned.error ? 'Not read yet.' : 'Reading the cloud…')
    : m.coming.length ? `<div class="td-days">${m.coming.map((d, i) => `<button class="td-day" id="td-day-${i}" data-action="today-wait" data-arg="planned"><b>${_todayDate(d.d, true)}</b><span>${d.n} job${d.n === 1 ? '' : 's'}</span>${d.who.length ? `<span class="td-sub">${escapeHTML(d.who.join(', '))}</span>` : ''}${d.nobody ? `<span class="td-sub fail-text">${d.who.length ? 'One with nobody yet' : 'Nobody yet'}</span>` : ''}</button>`).join('')}</div>${m.later ? note(`And ${m.later} more after that, in Planned Jobs.`) : ''}`
      : note('Nothing planned after today.'));
  const booked = m.team ? '' : card('booked', 'Retests booked', m.booked.length
    ? m.booked.slice(0, 5).map((r, i) => `<button class="td-book" id="td-book-${i}" data-action="today-site" data-arg="${escapeHTML(r.id)}"><span class="td-place"><span class="td-site">${escapeHTML(r.n)}</span><span class="td-sub">${escapeHTML(r.c)}</span></span><span>${r.on ? _todayDate(r.on, true) : 'No date'}</span></button>`).join('') + (m.booked.length > 5 ? note(`And ${m.booked.length - 5} more, in Retests.`) : '')
    : note('None booked.'));
  // Read down the page: what waits comes first. On a wide screen it sits to the right of who is where (styles.css).
  return `${again}${fig}<div class="td-grid">${wait}${who || booked}</div>${own}${coming}`;
}

function renderToday() {
  const org = todayOrg(), x = _todayOf(org), lv = officeLevel(), small = lv === '' || lv === 'phone', team = todayTeam(org), list = officeOrgs();
  _todayWatch();
  if (!x.busy && !x.error && Date.now() - x.at >= TODAY_TICK_MS) setTimeout(() => { if (state.view === 'today') todayRead(todayOrg(), false); }, 0);
  const title = small ? 'Today' : _todayDate((x.board && x.board.day) || reminderLocalDay());
  const plan = team ? (typeof assignEdit === 'function' ? '<button class="btn-primary td-plan" id="today-plan" data-action="today-plan">Plan a job</button>' : '')
    : (officeTests() ? '<button class="btn-primary td-plan" id="today-plan" data-action="today-new">New job</button>' : '');
  const pick = lv === '' && list.length > 1 ? `<label class="cloud-scope" for="today-scope"><span class="cloud-scope-label">Showing</span>
      <select class="cloud-scope-select" id="today-scope" data-change-action="today-scope" aria-label="Showing">${list.map(b => `<option value="${escapeHTML(b.id)}"${b.id === org ? ' selected' : ''}>${escapeHTML(businessLabel(b))}</option>`).join('')}</select></label>` : '';
  const b = typeof jobsBanners === 'function' ? jobsBanners() : null;
  const top = b && lv ? b.version + b.plan + b.invite + b.decided + b.left + b.seat + b.unreadable + b.storage + b.held : '';   // approvals waiting are a line of their own below
  return `<div class="screen screen-wide today-screen">
      <header class="td-head">${lv === '' || pageFrom() ? `<button class="icon-btn" data-action="today-back" aria-label="Back">${icon('chevron-left')}</button>` : ''}
        <div class="td-title"><div class="pt-name"><h1 class="h1" id="screen-title" tabindex="-1">${title}</h1>${pageHowHTML()}</div><p class="muted" id="today-sub" role="status">${escapeHTML(_todaySubText(org))}</p></div>
        <button class="icon-btn" id="today-refresh" data-action="today-refresh" aria-label="Read again">${icon('refresh-cw')}</button>
        ${lv && !officeMenuSide() && typeof cloudMarkHTML === 'function' ? cloudMarkHTML('') : ''}${plan}</header>
      ${officeChooserBarHTML()}${pick}${top}${lv && lv !== 'phone' ? officeCarryHTML() : ''}
      <div id="today-area">${_todayAreaHTML(org)}</div>
    </div>`;
}

// In place, and only what changed. Whatever had the keyboard keeps it.
function todayPaint() {
  if (typeof document === 'undefined' || state.view !== 'today') return false;
  const org = todayOrg(), area = document.getElementById('today-area'), sub = document.getElementById('today-sub');
  if (!area || !org) return false;
  const words = _todaySubText(org);
  if (sub && sub.textContent !== words) sub.textContent = words;
  const html = _todayAreaHTML(org);
  if (area._was === html) return false;
  const a = document.activeElement, held = a && a.id && a.id.indexOf('td-') === 0 ? a.id : '';
  area.innerHTML = html;
  area._was = html;
  const back = held ? document.getElementById(held) : null;
  if (back && typeof back.focus === 'function') { try { back.focus({ preventScroll: true }); } catch (e) { back.focus(); } }
  return true;
}

// ---- taps ---------------------------------------------------------------------------------------------
// The other pages go by their own "which business": it is this page's before they open.
function _todayPoint(org) {
  if (officeLevel()) return;   // office.js keeps every page on the one picked
  if (typeof _assignState === 'function') _assignState().org = org;
  if (!state.cloudJobs) _cloudReset();
  if (!state.cloudJobs.busy) { state.cloudJobs.scope = todayTeam(org) ? org : 'mine'; state.cloudJobs.person = ''; }
}
function todayWait(go) {
  const org = todayOrg();
  if (!org) return;
  _todayPoint(org);
  if (go === 'cert' || go === 'open') {
    if (!state.cloudJobs) _cloudReset();
    Object.assign(state.cloudJobs, { q: '', person: '', fails: false, selecting: false, selected: {}, lockf: go, lockMine: true });
    state.jobsTab = 'cloud';
    setView('sessions');
    cloudJobsLoad(false);
  } else if (go === 'people') { if (typeof peopleMay === 'function' && peopleMay(org)) peopleOpen(org); else { state.settingsCategory = null; setView('cloudBusiness'); } }   // V198
  else if (go === 'testers' && typeof testersOpen === 'function') testersOpen(org);   // V203
  else if (go === 'planned' && typeof assignOpen === 'function') { assignOpen(); if (!officeLevel()) assignScopeSet(org); }
  else if (go === 'retests' && typeof retestsOpen === 'function') { retestsOpen(''); if (!officeLevel()) retestsOrgSet(org); retestsFilter('overdue'); }
}
function todaySite(id) {
  const org = todayOrg();
  if (typeof retestsOpen !== 'function') return;
  retestsOpen('');
  if (!officeLevel()) retestsOrgSet(org);
  retestsSite(id);
}
function todayRow(key) {
  const org = todayOrg(), r = todayModel(org).rows.find(v => v.key === key);
  if (!r) return;
  if (r.kind === 'planned') { todayWait('planned'); return; }
  if (typeof _cloudLookStart !== 'function') return;
  const row = { key: 'today:' + r.key, user: r.u, id: r.id, title: r.site, client: r.client, date: '', photos: 0, items: r.n, fails: r.f, locked: r.lk, mine: r.you,
    onPhone: r.you && (state.sessions || []).some(s => String(s && s.id) === r.id), who: { user: r.u, name: r.w, left: !_todayOf(org).board.people.some(p => p.u === r.u), you: r.you } };
  _cloudLookStart(row, org, 'today');
  const look = state.cloudLook;
  if (typeof syncCloudJobPhotos !== 'function') return;
  return syncCloudJobPhotos(r.u, r.id).then((res) => {   // counted by their ids, as Planned Jobs does (assign.js assignJobLook)
    if (state.cloudLook !== look || !res.ok || !res.photos.length) return;
    look.row.photos = res.photos.length;
    renderCloudLookBody(look);
  });
}
function todayPlan() {
  const org = todayOrg();
  if (!org || typeof assignEdit !== 'function') return Promise.resolve(false);
  if (_bizOffline()) { showToast('You need a signal to plan a job for someone.'); return Promise.resolve(false); }
  _assignState().org = org;
  if (_assignOf(org).ok) { assignEdit(''); return Promise.resolve(true); }
  return assignListRead().then((ok) => { if (ok && state.view === 'today') assignEdit(''); else if (!ok) showToast('Couldn’t read Planned Jobs. Try again.'); return !!ok; });
}
function todayNew() {
  state.jobsTab = 'phone';
  setView('sessions');
  ACTIONS['new-session']();
}

// The Cloud tab's button on a tester's phone (10A). Its number: what waits for approval, which
// the phone already knows, so the badge never costs a read.
function todayLineHTML() {
  if (!todayMay() || officeLevel()) return '';
  const n = officeOrgs().reduce((t, b) => t + _officeWaiting(b.id), 0);
  return `<button class="pm-look-link bin-line certs-line" id="today-line" data-action="today-open">${icon('calendar-check')} Today<span class="office-count is-bad" id="today-count"${n ? '' : ' hidden'}>${n || ''}</span> ${icon('chevron-right', 'ic-trail')}</button>`;
}
