/*!
 * PATGo PWA — the office layout (V192–V195, R101)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== The office layout ==============
// For whoever RUNS a business (Owner, Team leader, Office, a sole trader) on a screen
// with room for it. OPTIONAL SUBSYSTEM (MAP rule 6): without this file every screen is
// the phone's, as before V192.
//
//   officeLevel()  'full'  1000px wide and up: the menu down the left, the Jobs table,
//                          the open job beside it.
//                  'mid'   a tablet held upright: a slim menu down the left, icons with small names (V221;
//                          under 740px the bar along the bottom, V193); the Jobs table, and the
//                          open job slides in over it.
//                  'phone' V193: the phone of somebody who ONLY does office work. The same
//                          bar; cards; a job opens as a sheet. No New job, none of the
//                          pages for testing.
//                  ''      everything else — a tester's phone (either way up), the practice job, and on a
//                          tablet or a computer an Engineer or anybody signed out. For those last two
//                          officePlain() is true (V221, R124 4A): the same menu with only their own
//                          pages. None of the office's own pages, tables or side panels: ask
//                          officeWide() for those, officeMenuSide() for "is there a menu down the side".
//
// Decided by the ROOM and the person, never the device. The testing screens (entry, the
// job's Overview, Job settings) are never framed: they use the whole screen.
// render() asks officeBeforeRender() first, officeFrameHTML() for the page, and
// officeAfterRender() last. The pages inside are the ones the phone has.
//
// V194: a page with room draws itself wide. It asks officeWide(); its table uses the Jobs
// table's own look (.oj-*), officeSplitHTML() puts what is open beside it, and a sheet that
// would come up from the bottom sits there instead: officeDockOpen().
// V198: People is a page of its own (people.js); what is the business's own is in Settings.
// V195: any other sheet is a pop-up in the middle of the page (styles.css, body.office-wide-on),
// the business's own pages share one heading (officeSetupHeadHTML), and Settings keeps its
// groups beside the page that is open (render-settings.js renderSettingsWideHTML).

const OFFICE_FULL_W = 1000;
const OFFICE_MID_W = 700;
const OFFICE_RAIL_W = 740;       // V221: the slim menu leaves the pages at least 650px
const OFFICE_MID_H = 600;        // a phone on its side is wide enough but never this tall
const OFFICE_UNFRAMED = ['entry', 'overview', 'editSession', 'tour'];
const OFFICE_ROLES = ['owner', 'team_leader', 'office'];

let _office = null;              // { uid, org, started, sort, dir, look, level } — memory; the business picked is OFFICE_KEY

function _officeState() {
  const uid = (typeof _syncCurrentUserId === 'function') ? (_syncCurrentUserId() || '') : '';
  if (!_office || _office.uid !== uid) {
    _office = { uid, org: _officeKept(uid), started: false, sort: 'date', dir: -1, lookTop: 0, level: '' };
  }
  return _office;
}
function _officeKept(uid) {
  try {
    const v = JSON.parse(localStorage.getItem(OFFICE_KEY) || 'null');
    return (v && uid && v.u === uid && typeof v.org === 'string') ? v.org : '';
  } catch (e) { return ''; }
}

// ---- who, and which business ----------------------------------------------------------

// Somebody who only does a firm's office work still has a business of their own from signing
// up. While it is unpaid and has no jobs here it is no business they run.
function _officeOwnIdle(b, list) {
  if (b.role !== 'owner' || Number(b.n) >= 2 || b.oj === true) return false;
  if (b.p === 'active' || b.p === 'comped') return false;
  if (!list.some(x => x && x.role === 'office')) return false;
  return !(state.sessions || []).some(s => s && !s[DEMO_SESSION_FLAG]);
}
// The businesses this person runs — the chooser's list.
function officeOrgs() {
  // V209: under a tutorial, who they were as it opened (tour.js openTutorial) — the practice stands on a new
  // phone's settings, signed in to nothing — and nobody but while its page is being drawn.
  if (typeof _tut !== 'undefined' && _tut) return _tut.framing ? (_tut.orgs || []) : [];
  if (typeof syncActive !== 'function' || !syncActive()) return [];
  if (typeof businessList !== 'function') return [];
  let list = [];
  try { list = businessList(); } catch (e) { list = []; }
  return list.filter(b => b && OFFICE_ROLES.indexOf(b.role) !== -1
    && !(typeof businessIsAside === 'function' && businessIsAside(b)) && !_officeOwnIdle(b, list));
}
function _officeIsTeam(b) { return !!b && (Number(b.n) >= 2 || b.oj === true); }
// The one being shown: what was picked on this device, else the main one if it has people,
// else the first that has, else whatever there is.
function officeOrg() {
  const list = officeOrgs(), st = _officeState();
  const hit = list.find(b => b.id === st.org) || list.find(b => b.def && _officeIsTeam(b)) || list.find(_officeIsTeam)
    || list.find(b => b.def) || list[0];
  return hit ? hit.id : '';
}
function _officeBiz() { const id = officeOrg(); return officeOrgs().find(b => b.id === id) || null; }
// The Cloud tab's word for it: a business with people by its id, a business of one 'mine'.
function officeScope() {
  const id = officeOrg();
  return (typeof cloudScopeChoices === 'function' && cloudScopeChoices().some(c => c.id === id)) ? id : 'mine';
}
// My Testing: everyone but somebody who only does office work.
function officeTests() {
  const all = (typeof businessList === 'function') ? businessList() : [];
  const run = officeOrgs();
  return all.some(b => b && (b.role === 'engineer' || b.role === 'team_leader')) || run.some(b => b.role === 'owner')
    || (state.sessions || []).some(s => s && !s[DEMO_SESSION_FLAG] && !s.locked);   // V193: work still to finish; finished jobs are under Jobs
}

function officeOrgPick(id) {
  if (!officeOrgs().some(b => b.id === id)) return;
  officeDockLeave(() => _officeOrgPick(id));   // V194: before anything changes, or a half-typed plan would be left beside another business's list
}
function _officeOrgPick(id) {
  const st = _officeState();
  st.org = id; st.choosing = false; st.binAll = false;
  officeKeyKeep(st.uid, { org: id });
  if (state.cloudLook) cloudLookClose();
  officeGo(/^(today|officeMore)$/.test(state.view) ? officeAt() : 'jobs');
}

// ---- how much room ---------------------------------------------------------------------

function officeLevel() {
  const w = (typeof window !== 'undefined' && window.innerWidth) || 0;
  const h = (typeof window !== 'undefined' && window.innerHeight) || 0;
  if (!officeOrgs().length) return '';
  if (w < OFFICE_MID_W || (w < OFFICE_FULL_W && h < OFFICE_MID_H)) return officeOnly() ? 'phone' : '';
  return w >= OFFICE_FULL_W ? 'full' : 'mid';
}
// V221 (R124 4A): a menu for whoever has none of the office's: an Engineer, or nobody signed in. Never round
// the practice (it stands on state of its own) or the sign-in page.
function officePlain() {
  if (typeof _tut !== 'undefined' && _tut) return false;
  const w = (typeof window !== 'undefined' && window.innerWidth) || 0, h = (typeof window !== 'undefined' && window.innerHeight) || 0;
  if (w < OFFICE_RAIL_W || (w < OFFICE_FULL_W && h < OFFICE_MID_H) || officeOrgs().length) return false;
  try { return !((typeof startShows === 'function' && startShows()) || setupShows()); } catch (e) { return true; }   // V225: nor round setup
}
// The menu is down the side (full or slim), not along the bottom and not missing. `lv`: the office level, for
// a tutorial that knows its own.
function officeSideAt(lv) { return lv === 'full' || (lv === 'mid' && ((typeof window !== 'undefined' && window.innerWidth) || 0) >= OFFICE_RAIL_W); }
function officeRail() { return ((typeof window !== 'undefined' && window.innerWidth) || 0) < OFFICE_FULL_W; }
function _officePlainOn() { return _officeState().plain === true && OFFICE_UNFRAMED.indexOf(state.view) === -1; }
function officeMenuSide() { return _officeFramed(); }
// What a turn of the tablet or a dragged window can change.
function _officeLayoutKey() { const lv = officeLevel(); return lv + '|' + officePlain() + '|' + (lv === 'mid' ? officeSideAt(lv) : officeRail()); }
// Somebody who runs a business from the office and never tests: no pages for testing (V193).
function officeOnly() { return officeOrgs().length > 0 && !officeTests(); }
const OFFICE_ONLY_HIDES = ['settingsItems', 'settingsFails', 'settingsDescriptions', 'settingsMultiPick', 'settingsReadings', 'settingsScanner', 'settingsCalculator', 'settingsLogging'];
function officePageHidden(pageId) { return OFFICE_ONLY_HIDES.indexOf(pageId) !== -1 && officeOnly(); }
// boot.js, once. A window made wider or a tablet turned: draw it again when that changes
// the layout — never over typing or an open sheet (sync.js knows).
function officeWatch() {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  window.addEventListener('resize', officeResized);
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') { document.addEventListener('keydown', officeKey); document.addEventListener('focusout', _officeLeftBox); }
}
function officeResized() {
  const st = _officeState();
  if (_officeLayoutKey() === st.layout) return false;
  if (OFFICE_UNFRAMED.indexOf(state.view) !== -1) return false;   // drawn when they come out
  if (!_officeMayRedraw()) return false;
  // V207 (l1): a page with boxes on it is drawn again too, and what was typed goes back in them.
  const typed = officeTypedTake();
  render();
  officeTypedPut(typed);
  return true;
}
// Never under a sheet, a signature being drawn or the cursor. (_syncSafeToRepaint also holds back whole
// pages because of their boxes; here the boxes are kept.)
function _officeMayRedraw() {
  if (state.signaturePadOpen || state.moveJob || state.moveTo || state.dupJob) return false;
  try {
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return false;
    if (document.querySelector('body > .bulk-sheet, body > .fail-sheet, body > .modal-backdrop')) return false;
  } catch (e) { /* no DOM to inspect */ }
  return true;
}
function officeTypedTake() {
  const out = {};
  try {
    document.querySelectorAll('#app input[id], #app textarea[id], #app select[id]').forEach((el) => {
      if (el.type !== 'file') out[el.id] = (el.type === 'checkbox' || el.type === 'radio') ? el.checked : el.value;
    });
  } catch (e) { /* no DOM */ }
  return out;
}
function officeTypedPut(typed) {
  for (const id of Object.keys(typed)) {
    const el = document.getElementById(id), v = typed[id];
    if (!el) continue;
    if (typeof v === 'boolean') { if (el.checked !== v) el.checked = v; } else if (el.value !== v) el.value = v;
  }
}
// The box is left: draw what the window's new size was waiting for. After the tap that left it has landed.
function _officeLeftBox() { if (_officeLayoutKey() !== _officeState().layout) setTimeout(officeResized, 400); }
// Esc shuts the business chooser, else the job beside the table — never while a sheet is over it.
function officeKey(e) {
  if (!e || e.key !== 'Escape' || !officeLevel()) return false;
  if (document.querySelector('.bulk-sheet, .fail-sheet, .modal-backdrop')) return false;
  if (_officeState().choosing) { officeChoose(); return true; }
  if (_dock) { officeDockClose(); return true; }   // V194
  if (state.cloudLook && state.cloudLook.panel) { officeLookClose(); return true; }
  if (state.view === 'people' && officeWide() && typeof peopleClose === 'function') return peopleClose();   // V198
  if (state.view === 'settingsClients' && officeWide() && state.clientsPage.expandedClientId) { state.clientsPage.expandedClientId = null; render(); return true; }   // V195
  return false;
}

// V200.1: a computer, whatever the size of its window. A tablet or a phone answers coarse.
function officeOnComputer() {
  try { return !!(window.matchMedia && window.matchMedia('(pointer: fine)').matches && window.matchMedia('(hover: hover)').matches); } catch (e) { return false; }
}
// boot.js, once, before the first screen (Peter, 24 Dec: "i just want it to open to today").
// load() goes back to the last unlocked job. On a computer, for anyone who has Today, start from
// the Jobs screen instead, which officeBeforeRender turns into Today. A phone or tablet still goes
// back to the job: it may have shut PATGo in the middle of testing. So does a map pin half added
// (V99). Only the screen changes: the job, and ACTIVE_KEY, are left as they were.
function officeOpenFresh() {
  if (state.view !== 'entry' || state.mapPinSheet || !officeOnComputer() || !officeMay('today')) return false;
  state.view = 'sessions';
  return true;
}

// ---- render()'s three calls ---------------------------------------------------------------

function officeBeforeRender() {
  const st = _officeState(), lv = officeLevel();
  st.level = lv; st.plain = officePlain(); st.layout = _officeLayoutKey();
  // The job beside the table keeps its place through a repaint.
  const side = (typeof document !== 'undefined') ? document.getElementById('office-side') : null;
  st.lookTop = side ? (side.scrollTop || 0) : 0;
  _officeDockBefore();   // V194
  if (!st.started && officeOrgs().length) {
    st.started = true;
    // 4: a computer opens on Today (V193), and so does any device of somebody who only does
    // office work. Once, as PATGo starts, and only from an untouched Jobs screen (a device with
    // no jobs of its own starts with New job's form open, empty); a tablet turned round later
    // stays where it was.
    const nf = state.newForm;
    if ((lv === 'full' || (lv && officeOnly()) || officeOnComputer()) && state.view === 'sessions' && !(nf.show && (nf.clientId || nf.site || nf.name)) && !state.sessionsSearchQuery) {
      state.jobsTab = 'cloud';
      if (officeMay('today')) { state.view = 'today'; if (typeof trailForget === 'function') trailForget(); }   // V225: signed in just now, Jobs was drawn first: it isn't where they came from
    }
  }
  // A page this layout hasn't got, after a turn of the tablet or a change of role.
  if (state.view === 'officeMore' && (!lv || officeSideAt(lv))) state.view = officeMay('today') ? 'today' : 'sessions';
  if (state.view === 'today' && !officeMay('today')) state.view = 'sessions';
  if (lv && state.view === 'sessions' && officeOnly()) state.jobsTab = 'cloud';
  if (lv) {
    // One business at a time: every page that can show several is on the one picked.
    if (!state.cloudJobs) _cloudReset();
    const cj = state.cloudJobs, want = officeScope(), org = officeOrg();
    if (cj.scope !== want && !cj.busy) { cj.scope = want; cj.person = ''; cj.selecting = false; cj.selected = {}; }
    if (typeof _retUI === 'function') _retUI().org = org;
    if (typeof _assignState === 'function' && want !== 'mine') _assignState().org = org;
  }
  const look = state.cloudLook;
  if (look && look.panel && !officeTakesLook(look)) cloudLookClose();   // moved on, or no room for it now
  _officeDockSettle();   // V194: the same for a sheet beside the list
  if (lv && officeJobsShown()) {
    const s = cloudScopeStatus();
    if (!s.ok && !s.loading && !s.error) setTimeout(() => { if (officeJobsShown()) cloudJobsLoad(false); }, 0);
  }
}

function _officeOn() { return !!_officeState().level && OFFICE_UNFRAMED.indexOf(state.view) === -1; }
function _officeFramed() { return (_officeOn() && officeSideAt(_officeState().level)) || _officePlainOn(); }
function officeFrameHTML(html) {
  if (!_officeOn() && !_officePlainOn()) return html;
  return officeShellHTML(officeInsideHTML(html));
}
// The two halves of it, apart for the tutorials (tour.js, V209): what is inside is drawn from the
// practice, the menu round it from this device.
function officeInsideHTML(html) {
  return ((officeWide() || _officePlainOn()) && officeAt() === 'settings' && typeof renderSettingsWideHTML === 'function') ? renderSettingsWideHTML(html) : html;   // V195
}
function officeShellHTML(html) {
  // While jobs are being ticked their own bar is at the bottom, not this one.
  if (!_officeFramed()) return `<div class="office-barred">${officeSetupTabsHTML()}${html}</div>${html.indexOf('selection-bar') === -1 ? officeBarHTML() : ''}`;
  if (_officePlainOn()) return `<div class="office is-plain${officeRail() ? ' is-rail' : ''}">${officePlainNavHTML()}<div class="office-main">${html}</div></div>`;   // V221
  return `<div class="office${officeRail() ? ' is-rail' : ''}">${officeNavHTML()}<div class="office-main">${officeSetupTabsHTML()}${html}</div></div>`;
}

function officeAfterRender() {
  document.body.classList.toggle('office-on', _officeFramed());
  document.body.classList.toggle('office-rail-on', _officeFramed() && officeRail());   // V221
  document.body.classList.toggle('office-plain-on', _officePlainOn());
  document.body.classList.toggle('office-bar-on', _officeOn() && !_officeFramed());
  document.body.classList.toggle('office-wide-on', officeWide() || _officePlainOn());   // V195: pop-ups in the middle
  _officeDockAfter();   // V194
  if (typeof peopleAfterRender === 'function') peopleAfterRender();   // V198
  const look = state.cloudLook;
  if (!look || !look.panel) return;
  const body = document.getElementById('cloud-look-body');
  if (!body) return;
  body.addEventListener('click', cloudLookBodyClick);
  renderCloudLookBody(look);
  const side = document.getElementById('office-side');
  if (side) side.scrollTop = look.fresh ? 0 : _officeState().lookTop;
  look.fresh = false;
}

// ---- the menu ---------------------------------------------------------------------------------

// [key, words, icon, heading above it]
const OFFICE_MENU = [
  ['today', 'Today', 'calendar-check', ''],
  ['jobs', 'Jobs', 'briefcase', 'Work'],
  ['planned', 'Planned Jobs', 'clipboard-list', ''],
  ['retests', 'Retests', 'bell', ''],
  ['certs', 'Certificates', 'file-text', ''],
  ['clients', 'Clients &amp; Sites', 'building-2', 'Business'],
  ['people', 'People', 'user', ''],
  ['rules', 'Rules &amp; Setup', 'shield-check', ''],
  ['history', 'History', 'history', ''],   // V202
  ['settings', 'Settings', 'settings', ''],
];
const OFFICE_VIEW_KEYS = { plannedJobs: 'planned', retests: 'retests', retestReminders: 'retests', certificates: 'certs',
  recentlyDeleted: 'jobs', cloudStorage: 'jobs', settingsClients: 'clients', people: 'people', history: 'history',   // V198: the business's own details are Settings'
  businessRules: 'rules', businessKit: 'rules', businessWords: 'rules', businessTesters: 'rules', reports: 'testing' };
function officeAt() {
  // V221: somebody with no office pages is on one of their lists, their certificates, or a page of Settings.
  if (_officePlainOn()) return state.view === 'reports' ? 'certs' : state.view !== 'sessions' ? 'settings' : state.jobsTab === 'cloud' && typeof syncActive === 'function' && syncActive() ? 'jobs' : 'testing';
  if (state.view === 'today') return 'today';
  if (state.view === 'officeMore') return 'more';
  if (state.view === 'sessions') return state.jobsTab === 'cloud' ? 'jobs' : 'testing';
  if (officeSetupCert()) return 'rules';   // V195: opened from Rules and setup, it stays there
  return OFFICE_VIEW_KEYS[state.view] || 'settings';
}
function officeMay(key) {
  const b = _officeBiz();
  if (!b) return false;
  const team = officeScope() !== 'mine';
  if (key === 'today') return typeof renderToday === 'function';
  if (key === 'planned') return team && typeof assignOpen === 'function';
  if (key === 'retests') return typeof retestsOpen === 'function' && retestsMay();
  if (key === 'certs') return typeof certsOpen === 'function' && certsMay(officeScope());
  if (key === 'people') return typeof peopleMay === 'function' && peopleMay(officeOrg());   // V198: it knows a business of one has none
  if (key === 'history') return typeof historyMay === 'function' && historyMay(officeOrg());   // V202
  if (key === 'rules') return team && _officeSetup().length > 0;
  if (key === 'testing') return officeTests();
  return true;
}

// V221: their own pages, by the names the phone's tabs have (jobsTabNames). Signed out: one list, Jobs.
function _officePlainPages() {
  const signed = typeof syncActive === 'function' && syncActive(), names = jobsTabNames();
  const out = [['testing', signed ? names.phone : 'Jobs', 'zap']];
  if (signed && typeof renderCloudJobsHTML === 'function') out.push(['jobs', names.cloud, 'briefcase']);
  if (jobsReportsMay()) out.push(['certs', 'Reports', 'file-text']);
  return out.concat([['settings', 'Settings', 'settings']]);
}
function officePlainNavHTML() {
  const at = officeAt();
  return `<nav class="office-nav" id="office-nav" aria-label="Main menu">
      <p class="office-logo" aria-label="PATGo"><span>PAT</span><span>Go</span></p>
      ${_officePlainPages().map(([key, words, ic]) => `<button class="office-link${at === key ? ' is-on' : ''}" id="office-go-${key}" data-action="office-go" data-arg="${key}"${at === key ? ' aria-current="page"' : ''}>${icon(ic)}<span>${escapeHTML(words)}</span></button>`).join('')}
      ${typeof cloudMarkHTML === 'function' ? cloudMarkHTML('menu') : ''}
    </nav>`;
}

// What waits in a business for someone who may decide it (V157's moves, V173's deletes).
function _officeWaiting(org) {
  const mv = (typeof businessWaiting === 'function') ? businessWaiting().filter(w => w.org === org).length : 0;
  const del = (typeof businessDelDecide === 'function') ? businessDelDecide().filter(w => w.org === org).length : 0;
  return mv + del;
}
// { n, bad } — only from what is already held; Retests asks for its list as its line does.
function officeCount(key) {
  const org = officeOrg();
  if (key === 'retests' && typeof retestsDueCount === 'function') {
    const x = _retOf(org);
    if (!x.busy && !x.failed && (!x.data || Date.now() - x.at >= RETEST_FRESH_MS)) setTimeout(() => retestsRead(org, false), 0);
    return { n: retestsDueCount(org) || 0, bad: true };
  }
  if (key === 'planned' && typeof _assignOf === 'function') return { n: _assignOf(org).rows.filter(r => !r.u && !r.st).length, bad: false };
  if (key === 'people') return { n: _officeWaiting(org), bad: true };
  return { n: 0, bad: false };
}
function _officeCountHTML(key) {
  const c = officeCount(key);
  return `<span class="office-count${c.bad ? ' is-bad' : ''}" id="office-count-${key}"${c.n ? '' : ' hidden'}>${c.n || ''}</span>`;
}
// A count that lands after the page was drawn (retests.js, assign.js) — Today shows them too.
function officeCountsPaint() {
  if (typeof document === 'undefined') return;
  if (typeof todayPaint === 'function') todayPaint();
  for (const key of ['retests', 'planned', 'people']) {
    const el = document.getElementById('office-count-' + key);
    if (!el) continue;
    const c = officeCount(key);
    el.textContent = c.n ? String(c.n) : '';
    el.hidden = !c.n;
  }
}

function officeNavHTML() {
  const at = officeAt(), b = _officeBiz(), list = officeOrgs(), st = _officeState();
  const role = (typeof correctionRoleText === 'function' && b) ? correctionRoleText(b.role).replace(/^ \(|\)$/g, '') : '';
  const name = b ? escapeHTML(businessLabel(b)) : '';
  const more = list.length > 1;
  const others = more ? list.filter(x => x.id !== b.id).reduce((n, x) => n + _officeWaiting(x.id), 0) : 0;
  const chooser = more
    ? `<button class="office-biz" id="office-biz" data-action="office-choose" aria-expanded="${st.choosing ? 'true' : 'false'}">
        <span class="office-biz-text"><b>${name}</b><span>${escapeHTML(role)}</span></span>${others ? `<span class="office-dot" role="img" aria-label="Something is waiting in another business"></span>` : ''}${icon('chevron-down')}</button>`
    : `<div class="office-biz is-one"><span class="office-biz-text"><b>${name}</b><span>${escapeHTML(role)}</span></span></div>`;
  const row = ([key, words, ic, head]) => {
    if (!officeMay(key)) return '';
    return `${head ? `<p class="office-h">${head}</p>` : ''}<button class="office-link${at === key ? ' is-on' : ''}" id="office-go-${key}" data-action="office-go" data-arg="${key}"${at === key ? ' aria-current="page"' : ''}>${icon(ic)}<span>${words}</span>${/^(retests|planned|people)$/.test(key) ? _officeCountHTML(key) : ''}</button>`;
  };
  const mine = officeMay('testing')
    ? `<button class="office-link office-testing-link${at === 'testing' ? ' is-on' : ''}" id="office-go-testing" data-action="office-go" data-arg="testing"${at === 'testing' ? ' aria-current="page"' : ''}>${icon('zap')}<span>My Testing</span></button>` : '';
  return `<nav class="office-nav" id="office-nav" aria-label="Main menu">
      <p class="office-logo" aria-label="PATGo"><span>PAT</span><span>Go</span></p>
      ${chooser}${st.choosing && more ? officeChooserHTML(list, b) : ''}
      ${OFFICE_MENU.map(row).join('')}
      ${mine}
      ${typeof cloudMarkHTML === 'function' ? cloudMarkHTML('menu') : ''}
    </nav>`;
}

// ---- V193: the bar along the bottom, and More -------------------------------------------------
// An upright tablet's menu, and the phone's of somebody who only does office work (R101 3, 6A).
const OFFICE_BAR = [['today', 'Today', 'calendar-check'], ['jobs', 'Jobs', 'briefcase'], ['planned', 'Planned', 'clipboard-list'], ['retests', 'Retests', 'bell'],
  ['testing', 'My Testing', 'zap'], ['more', 'More', 'menu']];
function officeBarHTML() {
  const here = officeAt(), at = OFFICE_BAR.some(b => b[0] === here) ? here : 'more';
  const count = { planned: 'planned', retests: 'retests', more: 'people' };
  return `<nav class="office-bar" id="office-bar" aria-label="Main menu">${OFFICE_BAR.filter(([k]) => k === 'more' || officeMay(k)).map(([k, words, ic]) =>
    `<button class="office-tab${at === k ? ' is-on' : ''}" id="office-go-${k}" data-action="office-go" data-arg="${k}"${at === k ? ' aria-current="page"' : ''}>${icon(ic)}<span>${words}</span>${count[k] ? _officeCountHTML(count[k]) : ''}</button>`).join('')}</nav>`;
}
// Which business, on the pages with no side menu: only for somebody who runs more than one.
function officeChooserBarHTML() {
  const lv = _officeState().level, list = officeOrgs();
  if (!lv || lv === 'full' || list.length < 2) return '';   // V221: the slim menu has no room for it either
  const b = _officeBiz(), st = _officeState(), others = list.filter(x => x.id !== b.id).reduce((n, x) => n + _officeWaiting(x.id), 0);
  return `<div class="office-pickbar"><button class="office-biz" id="office-biz" data-action="office-choose" aria-expanded="${st.choosing ? 'true' : 'false'}"><span class="office-biz-text"><b>${escapeHTML(businessLabel(b))}</b></span>${others ? '<span class="office-dot" role="img" aria-label="Something is waiting in another business"></span>' : ''}${icon('chevron-down')}</button>${st.choosing ? officeChooserHTML(list, b) : ''}</div>`;
}
function renderOfficeMore() {
  const b = _officeBiz(), role = b ? correctionRoleText(b.role).replace(/^ \(|\)$/g, '') : '';
  const line = ([key, words, ic]) => `<button class="office-more-line" id="office-more-${key}" data-action="office-go" data-arg="${key}">${icon(ic)}<span>${words}</span>${key === 'people' ? _officeCountHTML('people').replace('id="office-count-people"', '') : ''}${icon('chevron-right', 'ic-trail')}</button>`;
  const lines = (keys) => { const rows = OFFICE_MENU.filter(m => keys.indexOf(m[0]) !== -1 && officeMay(m[0])); return rows.length ? `<div class="office-more">${rows.map(line).join('')}</div>` : ''; };
  return `<div class="screen"><header class="header"><div><h1 class="h1" id="screen-title" tabindex="-1">More</h1><p class="muted office-more-sub">${escapeHTML(b ? [role, businessLabel(b)].filter(Boolean).join(' at ') : '')}</p></div></header>
    ${officeChooserBarHTML()}${lines(['certs', 'clients', 'people', 'rules', 'history'])}${lines(['settings'])}</div>`;
}

// The chooser: the businesses they run, with what waits in each; and, to say where that work
// is, the ones they only test for.
function officeChooserHTML(list, cur) {
  const rows = list.map(x => {
    const n = _officeWaiting(x.id), on = x.id === cur.id;
    const role = correctionRoleText(x.role).replace(/^ \(|\)$/g, '');
    return `<button class="office-pick${on ? ' is-on' : ''}" data-action="office-pick" data-arg="${escapeHTML(x.id)}"${on ? ' aria-current="true"' : ''}>
        <span class="office-biz-text"><b>${escapeHTML(businessLabel(x))}</b><span>${escapeHTML(role)}</span></span>
        ${on ? '<span class="office-chip is-accent">Showing now</span>' : (n ? `<span class="office-chip is-bad">${n} waiting</span>` : '')}</button>`;
  }).join('');
  const tests = businessList().filter(b => b && b.role === 'engineer');
  return `<div class="office-chooser" id="office-chooser">
      <p class="office-h">Businesses you run</p>${rows}
      ${tests.length ? `<p class="office-h">Businesses you test for</p><p class="office-for">${tests.map(b => escapeHTML(businessLabel(b))).join(', ')}<br><span class="muted">Their jobs are in My Testing.</span></p>` : ''}
    </div>`;
}
function officeChoose() { const st = _officeState(); st.choosing = !st.choosing; render(); }

// Everything in the menu. A page with unsaved changes asks first, as its Back does.
function officeGo(key) {
  const go = () => { _trailMenu = true; _officeGo(key); _trailMenu = false; };   // V224.1: the menu is still there to go back by
  officeDockLeave(() => unsavedLeave(go, go));   // V194: the plan being typed asks too
}
function _officeGo(key) {
  const plain = _officeState().plain;   // V221
  if (plain ? !_officePlainPages().some(p => p[0] === key) : (key !== 'jobs' && key !== 'more' && !officeMay(key))) return;
  const st = _officeState(), org = officeOrg();
  st.choosing = false; st.cert = false;
  if (key === 'jobs' || key === 'testing') {
    state.jobsTab = key === 'jobs' ? 'cloud' : 'phone';
    if (state.cloudJobs) { state.cloudJobs.selecting = false; state.cloudJobs.selected = {}; }
    setView('sessions');
  } else if (key === 'today') setView('today');
  else if (key === 'more') setView('officeMore');
  else if (key === 'planned') assignOpen();
  else if (key === 'retests') retestsOpen('');
  else if (key === 'certs' && plain) setView('reports');
  else if (key === 'certs') certsOpen();
  else if (key === 'clients') {
    const shared = typeof placesBusinesses === 'function' && placesBusinesses().some(b => b.id === org);
    state.settingsCategory = null;
    if (typeof placesOpenList === 'function') { placesOpenList(shared ? org : ''); } else setView('settingsClients');
  } else if (key === 'people') peopleOpen(org);   // V198
  else if (key === 'history') historyOpen(org);   // V202
  else if (key === 'rules') officeSetupGo(_officeSetup()[0][0]);
  else { state.settingsCategory = null; state.settingsSearchQuery = ''; setView('settings'); }
}

// Rules and setup: the business's own pages, side by side as tabs. [key, words, view, open]
function _officeSetup() {
  const org = officeOrg(), out = [];
  const wide = officeWide(), rules = typeof rulesOpen === 'function' && rulesMayManage(org);
  const kit = typeof kitOpen === 'function' && kitBusinesses().some(b => b.id === org);
  if (rules) out.push(['rules', 'Rules', 'businessRules', () => rulesOpen(org)]);
  // V195: with room, each thing has a tab of its own; a phone keeps the three pages it had.
  const part = (k, words) => out.push([k, words, 'businessKit', () => kitOpen(org, k)]);
  if (kit && wide) { part('qp', 'Quick Pick'); part('fails', 'Fail reasons'); } else if (kit) out.push(['kit', 'Quick Pick, fail reasons and Multi Pick', 'businessKit', () => kitOpen(org)]);
  if (typeof wordsOpen === 'function' && wordsBusinesses().some(b => b.id === org)) out.push(['words', 'Descriptions', 'businessWords', () => wordsOpen(org)]);
  if (kit && wide) part('multi', 'Multi Pick');
  if (typeof testersOpen === 'function' && testersBusinesses().some(b => b.id === org)) out.push(['testers', 'Testers', 'businessTesters', () => testersOpen(org)]);   // V203
  if (wide && officeCertMine(org)) for (const [k, words, view] of [['cert', 'Certificates', 'settingsReport'], ['content', 'Certificate content', 'settingsReportContent']]) out.push([k, words, view, () => businessCertOpen(org, () => { _officeState().cert = true; state.settingsCategory = null; setView(view); })]);
  if (rules && wide && typeof simpleRulesHTML === 'function') out.push(['screens', 'Engineer screens', 'businessRules', () => rulesOpen(org, 'screens')]);
  return out;
}
// The certificate settings: the main business's are held on this device (V170), any other's are read
// from the cloud as they open (V206). Offered to the Owner and the Office of the one picked.
function officeCertMine(org) {
  const b = (org && typeof businessList === 'function') ? businessList().find(x => x.id === org) : null;
  return !!b && typeof _bizCertEditor === 'function' && _bizCertEditor(b);
}
const OFFICE_CERT_VIEWS = ['settingsReport', 'settingsReportContent'];
function officeSetupCert() { return OFFICE_CERT_VIEWS.indexOf(state.view) !== -1 && _officeState().cert === true && officeWide() && officeCertMine(officeOrg()); }
// Which tab is lit.
function officeSetupAt() {
  if (state.view === 'businessRules') return rulesPart() === 'screens' ? 'screens' : 'rules';
  if (state.view === 'businessKit') return officeWide() ? kitPart() : 'kit';
  return { businessWords: 'words', businessTesters: 'testers', settingsReport: 'cert', settingsReportContent: 'content' }[state.view] || '';
}
// The heading the pages of Rules and setup share where there is room (render-settings.js
// renderSettingsSubHeader). `sub`: words of the page's own.
function officeSetupHeadHTML(sub) {
  const b = _officeBiz();
  return `<div class="office-setup-head">${officeHeadHTML('Rules & Setup', `<p class="muted office-more-sub">${escapeHTML(sub || (b ? 'How everyone works on jobs for ' + businessLabel(b) + '.' : ''))}</p>`, '',
    state.certsReturn ? { action: 'back-to-settings', words: 'Certificates' } : null)}${officeSetupTabsHTML(true)}</div>`;
}
function officeSetupGo(key) {
  const t = _officeSetup().find(x => x[0] === key);
  if (t) unsavedLeave(() => { _officeState().cert = false; t[3](); }, () => { _officeState().cert = false; t[3](); });
}
function officeSetupTabsHTML(inPage) {
  if (officeAt() !== 'rules' || (officeWide() && !inPage)) return '';   // V195: with room they are part of the page's heading
  const at = officeSetupAt();
  return `<div class="office-tabs" role="group" aria-label="Rules &amp; Setup">` + _officeSetup().map(([k, words]) =>
    `<button class="cloud-chip${k === at ? ' is-on' : ''}" id="office-tab-${k}" data-action="office-setup" data-arg="${k}" aria-pressed="${k === at ? 'true' : 'false'}">${escapeHTML(words)}</button>`).join('') + `</div>`;
}

// ---- the Jobs page -------------------------------------------------------------------------------

// The business's jobs are on screen and drawn as the table (ticking jobs uses the cards).
function officeJobsShown() {
  return state.view === 'sessions' && cloudTabActive() && !!officeLevel();
}
// Its search and filters are the office's (settings-actions.js cloudJobsModel asks).
function officeFiltersOn() { return officeJobsShown() && !(state.cloudJobs && state.cloudJobs.selecting); }
function officeTableOn() { return officeFiltersOn() && officeLevel() !== 'phone'; }

const OFFICE_COLS = [
  ['date', 'Date', (r) => r.date || ''],
  ['site', 'Site', (r) => (r.title + ' ' + r.client).toLowerCase()],
  ['who', 'Engineer', (r) => (r.who ? r.who.name : '').toLowerCase()],
  ['items', 'Items', (r) => Number(r.items) || 0],
  ['fails', 'Fails', (r) => Number(r.fails) || 0],
  ['status', 'Status', (r) => officeStatus(r).rank],
];
// One thing said about a job: what it needs first, else where it has got to. "Needs
// certificate" here is exactly the filter's own rule (settings-actions.js cloudJobsModel).
// V207 (l2): a number with a hyphen in it stays in one piece: "Certificate" may sit above "BT-0001".
function officeWhole(words) { return escapeHTML(words).replace(/\S*-\S*/g, (w) => `<span class="nw">${w}</span>`); }
function officeStatus(r) {
  if (r.locked !== true) return { words: 'Not finished', cls: '', rank: 2 };
  if (r.redo || r.combRedo) return { words: 'Certificate to make again', cls: 'is-warn', rank: 0 };
  if (r.certNo) return { words: 'Certificate ' + r.certNo, cls: 'is-accent', rank: 3 };
  if (jobRowCertDone(r)) return { words: 'Certificate made', cls: 'is-accent', rank: 3 };   // V193: numbering switched off
  if (r.combDone || r.comb) return { words: 'Combined ' + (r.comb || 'certificate'), cls: 'is-accent', rank: 3 };
  if (r.noCert) return { words: r.noCert === 'off' ? 'Finished' : 'No certificate needed', cls: '', rank: 3 };   // V200
  return { words: 'Needs certificate', cls: 'is-warn', rank: 1 };
}
// A business of one is 'mine' to the Cloud tab: every job of this person's, whoever for. Under
// the chooser only that business's are shown, and the rest are one tap away (cloudJobsModel).
function officeMine(jobs) {
  const st = _officeState();
  st.other = 0;
  if (!_officeOn() || businessList().length < 2) return jobs;
  const org = officeOrg(), own = jobs.filter(j => !j.org || j.org === org);
  st.other = jobs.length - own.length;
  return st.allMine ? jobs : own;
}
function officeMineToggle() { const st = _officeState(); st.allMine = !st.allMine; render(); }
function officeRows(m) {
  const st = _officeState(), rows = [];
  for (const g of m.groups) for (const r of g.rows) rows.push(r);
  const col = OFFICE_COLS.find(c => c[0] === st.sort) || OFFICE_COLS[0], val = col[2];
  const keyed = rows.map((r, i) => [val(r), i, r]);
  // Equal ones stay newest first, whichever way the column runs.
  keyed.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0) * st.dir || a[1] - b[1]);
  return keyed.map(k => k[2]);
}
function officeSort(k) {
  const st = _officeState();
  if (!OFFICE_COLS.some(c => c[0] === k)) return;
  if (st.sort === k) st.dir = -st.dir;
  else { st.sort = k; st.dir = (k === 'site' || k === 'who' || k === 'status') ? 1 : -1; }   // A first; the biggest and the newest first
  refreshCloudListAreaOnly();
}

function officeTableHTML(m) {
  const st = _officeState(), all = officeRows(m);
  const cols = OFFICE_COLS.filter(c => c[0] !== 'who' || m.scope !== 'mine');
  const sel = (state.cloudLook && state.cloudLook.panel) ? state.cloudLook.key : '';
  const head = cols.map(([k, words]) => {
    const on = st.sort === k;
    return `<th scope="col" class="oj-${k}" aria-sort="${on ? (st.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button class="oj-sort${on ? ' is-on' : ''}" data-action="office-sort" data-arg="${k}">${words}${on ? icon(st.dir > 0 ? 'chevron-up' : 'chevron-down') : ''}</button></th>`;
  }).join('');
  const line = (r) => {
    const s = officeStatus(r), n = r.items == null ? '' : r.items, f = r.fails == null ? '' : r.fails;
    const who = r.who ? (r.who.you ? 'You' : r.who.name) + (r.who.left ? ' (left)' : '') : '';
    const cell = {
      date: escapeHTML(formatDate(r.date)),
      site: `<button class="oj-open" data-action="cloud-tap" data-arg="${escapeHTML(r.key)}">${escapeHTML(r.title)}</button>
        <div class="oj-sub">${escapeHTML(r.client || '')}</div>${m.scope === 'mine' && st.allMine && r.org ? `<div class="oj-sub">${businessTagHTML(r.org)}</div>` : ''}
        <div class="oj-sub oj-fold">${[who ? escapeHTML(who) : '', n === '' ? '' : `${n} item${n === 1 ? '' : 's'}`, f ? `<span class="fail-text">${f} fail${f === 1 ? '' : 's'}</span>` : ''].filter(Boolean).join(' · ')}</div>`,
      who: escapeHTML(who),
      items: String(n),
      fails: f ? `<span class="fail-text">${f}</span>` : String(f),
      status: `<span class="office-chip ${s.cls}">${officeWhole(s.words)}</span>${r.onPhone ? `<div class="oj-sub">On this device</div>` : ''}`,
    };
    return `<tr class="oj-row${r.key === sel ? ' is-sel' : ''}" data-action="cloud-tap" data-arg="${escapeHTML(r.key)}">` + cols.map(([k]) => `<td class="oj-${k}">${cell[k]}</td>`).join('') + '</tr>';
  };
  // V215: drawn as it is reached (render-core.js listDraw); the "Show 200 more" button is gone.
  const body = listDraw('table', JSON.stringify([cloudListKey(m), st.sort, st.dir, !!st.allMine]), all.length, (i) => line(all[i]));
  return `<table class="oj-table" id="office-jobs"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>${listTailHTML('table')}`;
}

// The filters, one at a time but Fails, which goes with any of them.
function officeFilterHTML(m) {
  const cj = state.cloudJobs || {}, on = m.lockf || '';
  const pill = (k, words, is) => `<button class="cloud-chip${is ? ' is-on' : ''}" data-action="office-filter" data-arg="${k}" aria-pressed="${is ? 'true' : 'false'}">${words}</button>`;
  return `<div class="cloud-chips office-pills" role="group" aria-label="Show">${pill('all', 'All', !on && !cj.fails)}${pill('cert', 'Needs certificate', on === 'cert')}${pill('open', 'Not finished', on === 'open')}${pill('fails', 'With fails', !!cj.fails)}</div>`;
}
function officeFilter(k) {
  if (!state.cloudJobs) _cloudReset();
  const cj = state.cloudJobs;
  if (k === 'all') { cj.lockf = ''; cj.fails = false; }
  else if (k === 'fails') cj.fails = !cj.fails;
  else if (k === 'cert' || k === 'open') cj.lockf = cj.lockf === k ? '' : k;
  render();
}

// Unfinished work on this device from today: one tap back to it.
function officeCarryHTML() {
  if (!officeMay('testing')) return '';
  const day = reminderLocalDay();
  const s = (state.sessions || []).filter(x => x && !x[DEMO_SESSION_FLAG] && !x.locked && x.date === day && (x.items || []).length).pop();
  if (!s) return '';
  const n = s.items.length;
  return `<div class="office-carry" id="office-carry"><span><b>Carry on: ${escapeHTML(s.site || s.name || 'your job')}</b><br><span class="muted">${n} item${n === 1 ? '' : 's'} so far, on this device</span>${businessJobLineHTML(s)}</span>
      <button class="btn-primary" data-action="open-session" data-arg="${escapeHTML(s.id)}">Carry on</button></div>`;
}

// The whole Jobs page. `top`: the lines that go above everything (render-core.js).
function officeJobsHTML(top) {
  const cj = state.cloudJobs || {}, m = cloudJobsModel(), st = cloudScopeStatus();
  const low = officeLevel() === 'phone';   // V193: a phone's links go under the list
  const links = `<div class="office-links">${renderBinLineHTML('tab')}${typeof cloudStoreOpen === 'function' ? `<button class="pm-look-link bin-line" id="office-storage" data-action="cs-open" data-arg="${escapeHTML(m.scope)}">${icon('cloud')} Cloud Storage ${icon('chevron-right', 'ic-trail')}</button>` : ''}</div>`;
  let main;
  if (!st.ok) {
    main = st.error ? `<p class="pm-note pm-error" role="status">${escapeHTML(st.error)}</p><button class="btn-secondary cloud-retry" data-action="cloud-refresh">Try again</button>`
      : waitHTML('<p class="muted pm-note" role="status">Reading the cloud…</p>');
  } else {
    const people = m.people.length > 1 ? `<select class="input office-person" id="office-person" data-change-action="office-person" aria-label="Engineer"><option value="">Everyone</option>${m.people.map(p =>
      `<option value="${escapeHTML(p.user)}"${m.person === p.user ? ' selected' : ''}>${escapeHTML(cloudChipLabel(p))}</option>`).join('')}</select>` : '';
    const search = `<div class="office-search"><input aria-label="Search jobs in the cloud" type="search" class="search-input" id="cloud-search" data-input-action="cloud-search" placeholder="Search client, site or certificate…" value="${escapeHTML(cj.q || '')}" autocomplete="off">${people}</div>`;
    const select = (m.scope === 'mine' && m.cloudOnly) ? `<button class="pm-select-btn" data-action="cloud-select-toggle" ${cj.busy ? 'disabled' : ''}>Select</button>` : '';
    main = `${search}<div class="office-filters">${officeFilterHTML(m)}${select}</div>
      ${cj.busy ? `<p class="pm-busy" id="cloud-busy" role="status">${escapeHTML(cj.busy)}</p>` : ''}
      <div id="cloud-list-area">${renderCloudListAreaHTML(m)}</div>
      ${m.scope === 'mine' && _officeState().other ? `<button class="pm-look-link office-other" data-action="office-mine">${_officeState().allMine ? 'Hide the jobs you tested for other businesses' : `Show ${_officeState().other} more you tested for other businesses`}</button>` : ''}`;
  }
  return `<div class="screen screen-wide office-jobs">
      <header class="header"><h1 class="h1" id="screen-title" tabindex="-1">Jobs</h1>${low ? '' : links}${!officeMenuSide() && typeof cloudMarkHTML === 'function' ? cloudMarkHTML('') : ''}</header>
      ${officeChooserBarHTML()}${top || ''}${officeMay('today') ? '' : officeCarryHTML()}
      ${officeSplitHTML(main)}${low ? links : ''}
    </div>`;
}
// The list with the open job beside it ('full'), or over it ('mid' and a narrow 'full').
// V194: or the page's own sheet (officeDockOpen) — never both.
function officeSplitHTML(main) {
  const look = state.cloudLook, dock = _dock && _dock.view === state.view, on = dock || !!(look && look.panel);
  const side = dock ? `<div class="oj-backdrop" data-action="office-dock-close"></div><aside class="oj-side office-dock-slot" id="office-dock-slot" aria-label="${escapeHTML(_dock.label || 'Details')}"></aside>`
    : (on ? `<div class="oj-backdrop" data-action="office-look-close"></div>${officeLookHTML(look)}` : '');
  return `<div class="oj-wrap${on ? ' has-look' : ''}"><div class="oj-main">${main}</div>${side}</div>`;
}

// ---- V194: the other pages, wide -----------------------------------------------------------------

// Room for a table: the menu down the side, or a tablet held upright. Not a phone, whoever's it is.
function officeWide() { return _officeOn() && /^(full|mid)$/.test(_officeState().level); }
// The top of a wide page. `back`: where it was opened from, for a page the menu has no line for.
// V224.1: opened from another page, not the menu → a way back to it.
function officeHeadHTML(title, sub, right, back) {
  if (!back && pageFrom()) back = { action: state.view === 'people' ? 'people-leave' : officeAt() === 'rules' ? 'back-to-settings' : 'page-back', words: 'Back' };
  return `${back ? `<button class="pm-look-link office-back" data-action="${back.action}">${icon('chevron-left')} ${escapeHTML(back.words)}</button>` : ''}
    <header class="header office-head"><div class="td-title"><div class="pt-name"><h1 class="h1" id="screen-title" tabindex="-1">${escapeHTML(title)}</h1>${pageHowHTML()}</div>${sub || ''}</div>${right || ''}</header>
    ${officeChooserBarHTML()}`;
}
function officeThHTML(cols) { return `<thead><tr>${cols.map(([cls, words]) => `<th scope="col" class="${cls}"><span class="oj-h">${words}</span></th>`).join('')}</tr></thead>`; }

// A sheet beside the list. The sheet's own element is what is shown — moved into the page, and
// moved again into each new drawing of it — so a repaint never loses what has been typed in it.
// { view, key: the row it is for, label, el, backdrop, me: the sheet's own record, drop: shut it,
//   dirty: () => something typed and not saved }
let _dock = null;
function officeDocks(view) { return state.view === view && officeWide(); }
function officeDockKey(view) { return (_dock && _dock.view === view) ? _dock.key : ''; }
function officeDockOpen(d) {
  _officeDockDrop();
  if (state.cloudLook && state.cloudLook.panel) cloudLookClose();
  d.el.classList.remove('bulk-sheet');
  d.el.classList.add('office-dock');
  d.el.style.zIndex = '';
  d.el.setAttribute('role', 'group');
  d.el.removeAttribute('aria-modal');
  _dock = d;
  render();
}
// The sheet shutting itself: saved, cancelled, or its own cross.
function officeDockShut(d) {
  if (_dock !== d) return;
  _dock = null;
  render();
}
function _officeDockDrop() { const d = _dock; _dock = null; if (d) d.drop(); }
// Anything that would take its place asks first when something has been typed. `then` repaints.
function officeDockLeave(then) {
  const d = _dock;
  let typed = false;
  try { typed = !!(d && d.dirty && d.dirty()); } catch (e) { typed = true; }
  const go = () => { if (_dock === d) _officeDockDrop(); then(); };
  if (!typed) { go(); return; }
  openConfirmSheet({ title: 'Leave without saving?', message: 'What you typed here hasn’t been saved.', confirmLabel: 'Leave it', cancelLabel: 'Keep editing', onConfirm: go });
}
function officeDockClose() { if (_dock) officeDockLeave(() => render()); }

// Recently Deleted holds every business's; the chooser's comes first, the rest one tap away.
function officeBinRows(rows) {
  const st = _officeState(), org = officeOrg(), own = rows.filter(r => !r.org || r.org === org);
  st.binOther = rows.length - own.length;
  return st.binAll ? rows : own;
}
function officeBinToggle() { const st = _officeState(); st.binAll = !st.binAll; render(); }

function _officeDockBefore() {
  const d = _dock, slot = d ? document.getElementById('office-dock-slot') : null, a = d ? document.activeElement : null;
  if (!d) return;
  if (slot) d.top = slot.scrollTop || 0;
  d.at = null;
  if (a && typeof d.el.contains === 'function' && d.el.contains(a)) {
    d.at = { el: a };
    try { d.at.from = a.selectionStart; d.at.to = a.selectionEnd; } catch (e) { /* a date box has no place to keep */ }
  }
}
// Gone to another page: shut. Same page with no room now (a window made narrow): it becomes the
// sheet it would have been, with everything typed still in it.
function _officeDockSettle() {
  const d = _dock;
  if (!d) return;
  if (d.view !== state.view) { _officeDockDrop(); return; }
  if (officeWide()) return;
  _dock = null;
  d.me.dock = null;
  d.el.classList.remove('office-dock');
  d.el.classList.add('bulk-sheet');
  d.el.style.zIndex = '301';
  d.el.setAttribute('role', 'dialog');
  d.el.setAttribute('aria-modal', 'true');
  document.body.appendChild(d.backdrop);
  document.body.appendChild(d.el);
}
function _officeDockAfter() {
  const d = _dock;
  if (!d) return;
  const slot = document.getElementById('office-dock-slot');
  if (!slot) { _officeDockDrop(); return; }   // the page wasn't drawn after all
  slot.appendChild(d.el);
  slot.scrollTop = d.top || 0;
  if (d.at) {
    try { d.at.el.focus({ preventScroll: true }); if (typeof d.at.from === 'number') d.at.el.setSelectionRange(d.at.from, d.at.to); } catch (e) { /* it keeps its words */ }
    d.at = null;
  }
}

// ---- the open job, beside the table --------------------------------------------------------------
// The look-only job (settings-actions.js _cloudLookStart) with the sheet's own body
// (render-review.js renderCloudLookBody) — the same buttons, the same rules. Only a job opened
// from the Jobs table, (V194) from Planned Jobs or Cloud Storage, or (V198) from a person: any other keeps its sheet.
const OFFICE_LOOK_VIEWS = { planned: 'plannedJobs', store: 'cloudStorage', people: 'people', history: 'history' };   // V198: a person's job; V202: a line's
function officeTakesLook(look) {
  if (!look) return false;
  return look.from ? (OFFICE_LOOK_VIEWS[look.from] === state.view && officeWide()) : officeTableOn();
}
function officeLookShow(look) {
  _officeDockDrop();   // V194
  look.panel = true;
  look.fresh = true;
  render();
  const x = document.getElementById('office-side-title');
  if (x && typeof x.focus === 'function') { try { x.focus({ preventScroll: true }); } catch (e) { x.focus(); } }
}
function officeLookClose() {
  const look = state.cloudLook;
  if (!look || !look.panel) return;
  cloudLookClose();
  render();
}
function officeLookHTML(look) {
  const r = look.row;
  const sub = [r.client ? escapeHTML(r.client) : '', escapeHTML(formatDate(r.date))].filter(Boolean).join(' · ');
  const bring = r.mine ? `<button class="btn-secondary" id="cloud-look-bring" data-action="office-look-bring">${r.onPhone ? `Open on this device` : `${icon('download')} Bring onto this device`}</button>` : '';
  return `<aside class="oj-side" id="office-side" aria-labelledby="office-side-title">
      <div class="oj-side-head"><div><h2 class="oj-side-title" id="office-side-title" tabindex="-1">${escapeHTML(r.title)}</h2><p class="muted oj-side-sub" id="office-side-sub">${sub}</p></div>
        <button class="icon-btn-sm" id="office-side-close" data-action="office-look-close" aria-label="Close job">${icon('x')}</button></div>
      <div class="cloud-look-body" id="cloud-look-body"></div>
      ${bring}
    </aside>`;
}
function officeLookBring() { if (state.cloudLook && state.cloudLook.panel) cloudLookBring(); }
