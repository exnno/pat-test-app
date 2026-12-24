// ============== PATGo PWA — V179 — A business's rules ==============
// (c) 2026 Peter Birchley. All rights reserved.
//
// rules.js (roadmap Stage 16, O15 part 3; R89 — Peter, 16 Dec: 1A 2A 3A 4A 5A 6A 7A 8A).
//
// OPTIONAL subsystem (MAP rule 6): every caller is typeof-guarded and nothing here can
// stop the app starting. Without it no job asks for anything more — V178.
//
//   1A  a rule ASKS ONCE and the engineer can carry on; the item is then marked.
//       ⚠ Nothing here may ever stop an item or a job being saved.
//   2A  test readings for everyone on the business's jobs, with the ones it needs
//       ticked; one switch turns them off, and everyone is back on their own setting.
//   3A  pass readings stay pre-filled, unless the business starts them blank.
//   4A  Copy last opens the readings sheet; Multi Pick, a tile and Log again log as
//       before, and those items are marked.
//   5A  a photo on every fail, asked for or not. Add photo is always there.
//   6A  a reason on every fail; a client AND a site on a new job.
//   7A  locking a job lists what's missing first; the office sees it too.
//   8A  the Owner, a Team leader and the Office set them.
//
// THE MARK. `miss` on an item (or a job): one letter per thing that was asked for and
// not there when it was saved — c no readings at all · e i l o the earth, insulation,
// leakage, polarity · p photo · f fail reason · (job) k client and site. Absent when
// nothing was, so an item is byte for byte V178's. ⚠ The letters only say what to look
// for: rulesItemGaps checks each against the item AS IT IS NOW and the rules AS THEY
// ARE NOW. A photo added later, an office correction, or a rule switched off clears it
// with nothing rewritten. An item saved before a rule has no letters: never marked.
//
// ⚠ FROZEN WHILE A JOB IS ON SCREEN (rulesForJob), as kit.js: what a button does must
//   not change under the person (rulesThaw: openSession, setView).
//
// Kept on the phone (RULES_KEY): the rules as last read, with the cloud's stamp. Using
// them needs no signal; changing them does. Never in a backup or a setup file.

const SIMPLE_UPDATE_WORDS = 'The cloud needs updating before the simpler mode works (the V181 database update).';
const RULES_UPDATE_WORDS = 'The cloud needs updating before business rules work (the V179 database update).';
const _RULES_MANAGE = ['owner', 'team_leader', 'office'];
const _RULES_NEED = 'You need a signal to change the rules.';
const RULES_READINGS = ['earth', 'insulation', 'leakage', 'polarity'];
const _RULES_LETTER = { earth: 'e', insulation: 'i', leakage: 'l', polarity: 'o' };
const _RULES_WORDS = { c: 'readings', e: 'earth reading', i: 'insulation reading', l: 'leakage reading', o: 'polarity', p: 'photo', f: 'fail reason', k: 'client and site' };
// V181: what the simpler engineer mode can hide (simple.js says what each is), and what is
// ticked until someone changes it — the database's _rules_doc says the same.
const RULES_HIDES = ['cert', 'reports', 'csv', 'import', 'clients', 'retest', 'lists', 'words', 'setup', 'delete', 'copy', 'renumber', 'calc'];
const RULES_HIDE_START = ['cert', 'reports', 'import', 'clients', 'retest', 'lists', 'setup', 'delete'];
const RULES_NONE = { readings: false, need: ['earth', 'insulation'], blank: false, earth: '0.15', photo: false, reason: false, place: false, simple: false, hide: RULES_HIDE_START, also: true };
// V187 (R96 4A): `also` — engineers see teammates' jobs at the same site (also.js). On unless
// switched off; not a rule (it asks for nothing), so rulesOf stays null when only it is set.
const ALSO_UPDATE_WORDS = 'The cloud needs updating before this can be switched off (the V187 database update).';

// ---- the stored record -----------------------------------------------------------
// { u: account, stamp, rows: [{o, d, r, b, a}] }
let _rulesCache = { raw: undefined, rec: null };
let _rulesFrozen = null;   // { job, rules } while a job is on the test screen

// The rules in a row, every key in its own shape (R64).
function _rulesDoc(d) {
  const x = d && typeof d === 'object' && !Array.isArray(d) ? d : {};
  const earth = normaliseEarthLimit(x.earth);
  return { readings: x.readings === true, need: RULES_READINGS.filter(k => Array.isArray(x.need) && x.need.indexOf(k) !== -1), blank: x.blank === true,
    earth: earth.toFixed(2), photo: x.photo === true, reason: x.reason === true, place: x.place === true,
    simple: x.simple === true, hide: Array.isArray(x.hide) ? RULES_HIDES.filter(k => x.hide.indexOf(k) !== -1) : RULES_HIDE_START.slice(),
    also: x.also !== false };
}
function _rulesRow(r) {
  if (!r || typeof r !== 'object' || !businessValidId(r.o) || !r.d || typeof r.d !== 'object') return null;
  const out = { o: r.o, d: _rulesDoc(r.d), r: Number.isInteger(r.r) ? r.r : 0 };
  if (typeof r.b === 'string' && r.b) out.b = r.b.slice(0, 80);
  if (_bizIso(r.a)) out.a = r.a;
  return out;
}

function rulesLoad() {
  let raw = null;
  try { raw = localStorage.getItem(RULES_KEY); } catch (e) { raw = null; }
  if (_rulesCache.rec && _rulesCache.raw === raw) return _rulesCache.rec;
  let v = null;
  try { v = JSON.parse(raw || 'null'); } catch (e) { v = null; }
  const rec = { u: '', stamp: '', rows: [] };
  if (v && typeof v === 'object' && !Array.isArray(v) && typeof businessValidId === 'function') {
    rec.u = typeof v.u === 'string' ? v.u : '';
    rec.stamp = typeof v.stamp === 'string' ? v.stamp : '';
    rec.rows = (Array.isArray(v.rows) ? v.rows : []).map(_rulesRow).filter(Boolean);
  }
  _rulesCache = { raw, rec };
  return rec;
}
function _rulesSave(rec) {
  try { localStorage.setItem(RULES_KEY, JSON.stringify({ u: rec.u, stamp: rec.stamp, rows: rec.rows })); return true; }
  catch (e) { return false; }
  finally { _rulesCache = { raw: undefined, rec: null }; }
}

// The record, when it is the phone's owner's. business.js is optional too.
function _rulesMine() {
  if (typeof businessList !== 'function') return null;
  const rec = rulesLoad();
  return rec.u && rec.u === businessLoad().u ? rec : null;
}
function _rulesBiz(org) { return businessList().find(b => b.id === org) || null; }
function _rulesRowOf(org) {
  const rec = _rulesMine();
  return rec && _rulesBiz(org) ? rec.rows.find(r => r.o === org) || null : null;
}
function _rulesAny(d) { return d.readings || d.photo || d.reason || d.place; }

// What a business asks for, or null when it asks for nothing (or isn't mine any more).
function rulesOf(org) {
  const r = _rulesRowOf(org);
  return r && _rulesAny(r.d) ? r.d : null;
}

// ---- what a job asks for -----------------------------------------------------------
function rulesThaw() { _rulesFrozen = null; }

function _rulesJobOrg(sess) {
  if (businessValidId(sess.businessId)) return sess.businessId;
  const d = businessDefault();
  return d ? d.id : '';
}
function rulesForJob(sess) {
  if (!sess || sess[DEMO_SESSION_FLAG] || (typeof _tut !== 'undefined' && _tut)) return null;   // the example and the tutorials: never
  const onScreen = state.view === 'entry' && sess.id === state.activeId;
  if (onScreen && _rulesFrozen && _rulesFrozen.job === sess.id) return _rulesFrozen.rules;
  if (typeof businessList !== 'function') return null;
  const rules = rulesOf(_rulesJobOrg(sess));
  if (onScreen) _rulesFrozen = { job: sess.id, rules };
  return rules;
}

// ---- the marks -----------------------------------------------------------------------
function _rulesPhotos(itemId) {
  if (!itemId) return 0;
  if (typeof photoCountForItemAll === 'function') return photoCountForItemAll(itemId);
  return typeof photoCountForItem === 'function' ? photoCountForItem(itemId) : 0;
}

// The readings a sheet should have and hasn't. `fields`: the boxes it showed. Polarity
// is a tick, on a Class I pass only — unticked on a fail may BE the fault.
function rulesReadingGaps(rules, mode, cls, draft, fields) {
  if (!rules || !rules.readings) return [];
  const d = draft || {};
  return rules.need.filter((k) => {
    if (k === 'polarity') return mode !== 'fail' && READING_POLARITY_CLASSES.indexOf(cls) !== -1 && d.polarity !== true;
    return (fields || []).indexOf(k) !== -1 && !String(d[k] == null ? '' : d[k]).trim();
  });
}

// Marks an item as it is saved. `photos`: how many it has or is about to; `fields`: the
// reading boxes its sheet showed (none: logged without the sheet).
function rulesMark(sess, item, photos, fields) {
  const rules = rulesForJob(sess);
  let m = '';
  if (rules) {
    const fail = item.result === 'fail', rd = item.readings;
    if (rules.readings) m += rd ? rulesReadingGaps(rules, item.result, rd.class, rd, fields).map(k => _RULES_LETTER[k]).join('') : 'c';
    if (rules.photo && fail && !photos) m += 'p';
    if (rules.reason && fail && !String(item.notes || '').trim()) m += 'f';
  }
  if (m) item.miss = m; else delete item.miss;
  return item;
}

// Still missing now, as letters. `photosOf(id)`: how many photos an item has — the
// cloud's look passes its own.
function rulesItemGaps(rules, item, photosOf) {
  if (!rules || !item || typeof item.miss !== 'string' || !item.miss) return [];
  const rd = item.readings && typeof item.readings === 'object' ? item.readings : null, fail = item.result === 'fail';
  const reading = (k) => rules.readings && rules.need.indexOf(k) !== -1 && !(rd && String(rd[k] || '').trim())
    && (!rd || !rd.class || (READING_FIELDS_BY_CLASS[rd.class] || []).indexOf(k) !== -1);
  const still = {
    c: () => rules.readings && !rd,
    e: () => reading('earth'), i: () => reading('insulation'), l: () => reading('leakage'),
    o: () => rules.readings && !fail && rules.need.indexOf('polarity') !== -1 && !(rd && rd.polarity === true)
      && (!rd || READING_POLARITY_CLASSES.indexOf(rd.class) !== -1),
    p: () => rules.photo && fail && !(photosOf || _rulesPhotos)(item.id),
    f: () => rules.reason && fail && !String(item.notes || '').trim(),
  };
  return Array.from(new Set(item.miss)).filter(c => Object.prototype.hasOwnProperty.call(still, c) && still[c]());
}
function rulesGapWords(gaps) { return gaps.length ? 'Missing: ' + gaps.map(c => _RULES_WORDS[c]).join(', ') : ''; }

// A new job about to be made with no client, or no site (6A): { what, business }, or null.
function rulesNewJobGap(client, site) {
  if ((client && site) || typeof businessList !== 'function') return null;
  const org = businessNewJobTarget() || (businessDefault() || {}).id, rules = rulesOf(org);
  return rules && rules.place ? { what: client ? 'site' : 'client', business: businessLabel(_rulesBiz(org)) } : null;
}
function _rulesJobGap(rules, sess) {
  if (!rules || !rules.place || sess.miss !== 'k') return '';
  const p = splitSiteSnapshot(sess.site || '');
  return p.client && p.site ? '' : 'No client and site on the job';
}

// A whole job: { items: how many items are missing something, n, lines }. `n` counts
// the job's own gap too.
function rulesJobGaps(rules, sess, photosOf) {
  const count = {}, out = { items: 0, n: 0, lines: [] };
  if (!rules || !sess) return out;
  (Array.isArray(sess.items) ? sess.items : []).forEach((it) => {
    const g = rulesItemGaps(rules, it, photosOf);
    if (g.length) out.items++;
    g.forEach((c) => { count[c] = (count[c] || 0) + 1; });
  });
  const place = _rulesJobGap(rules, sess);
  if (place) out.lines.push(place);
  'ceilopf'.split('').filter(c => count[c])
    .forEach((c) => out.lines.push(`${count[c]} item${count[c] === 1 ? '' : 's'} with no ${_RULES_WORDS[c]}`));
  out.n = out.items + (place ? 1 : 0);
  return out;
}

// ---- asking -----------------------------------------------------------------------------
// A fail about to be saved: what it still lacks, as letters. Never asks for a photo on a
// phone that can't keep one.
function rulesFailGaps(sess, reason) {
  const rules = rulesForJob(sess), out = [];
  if (!rules) return out;
  const there = state.cursor < sess.items.length ? sess.items[state.cursor] : null;
  if (rules.reason && !reason && !String(state.form.notes || '').trim()) out.push('f');
  if (rules.photo && !(state.pendingPhotos || []).length && !(there && _rulesPhotos(there.id))
    && (typeof photosSupported !== 'function' || photosSupported())) out.push('p');
  return out;
}

// The fail sheet's last step (render-core.js renderEntry): no inputs, so it may render.
function rulesFailStepHTML(sess) {
  const gaps = rulesFailGaps(sess, state.failGapReason);
  const words = gaps.map(c => _RULES_WORDS[c]);
  const biz = businessLabel(_rulesBiz(_rulesJobOrg(sess)));
  return `
      <button class="fail-other-back" id="rules-fail-back" data-action="rules-fail-back">${icon('chevron-left')} Go back</button>
      <p class="rules-ask" id="rules-fail-ask">${words.length
    ? `<strong>No ${words.join(' or ')} yet.</strong> ${escapeHTML(biz)} asks for ${words.length === 2 ? 'both' : 'one'} on every fail. Nothing has been saved yet.`
    : '<strong>That’s everything.</strong> Nothing has been saved yet.'}</p>
      <button class="rules-save ${words.length ? 'btn-secondary' : 'fail-other-save'}" id="rules-fail-save" data-action="rules-fail-save">${words.length ? `Save without ${words.length === 2 ? 'them' : 'it'}` : 'Save fail'}</button>`;
}
function rulesFailBack() {
  state.failModalStage = state.failOtherText ? 'other' : 'reasons';
  state.failGapReason = null;
  render();
}
function rulesFailSave() { pickFailReason(state.failGapReason, true); }

// Before a job is locked (session.js): true when it asked, so the caller stops. Lock
// anyway runs `go`; Show me opens the job's list on the items in question.
function rulesLockAsk(sess, go) {
  const g = rulesJobGaps(rulesForJob(sess), sess);
  if (!g.n) return false;
  const choices = [{ label: 'Lock anyway', style: 'secondary', onPick: go }];
  choices.unshift({ label: 'Show me', style: 'primary', onPick: () => rulesShow(sess.id) });
  openChoiceSheet({ title: 'Something’s missing', message: `${businessLabel(_rulesBiz(_rulesJobOrg(sess)))} asks for these. The job isn’t locked yet.`, lines: g.lines, choices, cancelLabel: 'Cancel' });
  return true;
}
function rulesShow(id) {
  const s = state.sessions.find(x => x && x.id === id);
  if (!s) return;
  if (state.activeId !== id) openSession(id);
  setView('overview');
  state.searchQuery = ''; state.showFailsOnly = false;
  state.showMissingOnly = rulesJobGaps(rulesForJob(s), s).items > 0;
  render();
}

// ---- where it shows ----------------------------------------------------------------------
// The job's Overview: a line when something's missing, with the filter.
function rulesOverviewHTML(sess) {
  if (state.selectionMode) return '';
  const g = rulesJobGaps(rulesForJob(sess), sess);
  if (!g.n) return '';
  return `<div class="info-card rules-card" id="rules-card">
      <p>${icon('triangle-alert')} <strong>Missing from this job</strong></p>
      <ul class="rules-lines">${g.lines.map(l => `<li>${escapeHTML(l)}</li>`).join('')}</ul>
      ${g.items ? `<button class="link-btn" id="rules-filter" data-action="rules-filter">${state.showMissingOnly ? 'Show all items' : 'Show only these items'}</button>` : ''}
    </div>`;
}
function rulesRowHTML(sess, item) {
  const w = rulesGapWords(rulesItemGaps(rulesForJob(sess), item));
  return w ? `<div class="item-miss">${escapeHTML(w)}</div>` : '';
}
function rulesHasGap(sess, item) { return rulesItemGaps(rulesForJob(sess), item).length > 0; }

// The test screen, on an item already logged: what it lacks and how to put it right.
function rulesEntryHTML(sess, item) {
  const gaps = rulesItemGaps(rulesForJob(sess), item);
  if (!gaps.length) return '';
  const how = sess.locked ? '' : (gaps.length === 1 && gaps[0] === 'p' ? ' Add it below.' : ` Tap ${item.result === 'fail' ? 'FAIL' : 'PASS'} again to add it.`);
  return `<p class="item-miss rules-entry" id="rules-entry">${escapeHTML(rulesGapWords(gaps) + '.' + how)}</p>`;
}

// The job being looked at in the cloud (7A): { head, of(item) }. Its photos are known
// only once shown; until then the mark made when the fail was logged stands.
function rulesLookParts(look) {
  const none = { head: '', of: () => '' };
  if (!look || !look.doc || typeof cloudLookFixOrg !== 'function') return none;
  const rules = rulesOf(cloudLookFixOrg(look));
  if (!rules) return none;
  const ph = look.ph && !look.ph.loading && Array.isArray(look.ph.list) ? look.ph.list : null;
  const photosOf = (id) => (ph ? ph.filter(p => p.item === String(id)).length : 0);
  const g = rulesJobGaps(rules, look.doc, photosOf);
  return { head: g.n ? `<div class="rules-look" id="rules-look"><p>${icon('triangle-alert')} <strong>Missing from this job</strong></p><ul class="rules-lines">${g.lines.map(l => `<li>${escapeHTML(l)}</li>`).join('')}</ul></div>` : '',
    of: (it) => { const w = rulesGapWords(rulesItemGaps(rules, it, photosOf)); return w ? `<div class="item-miss">${escapeHTML(w)}</div>` : ''; } };
}

// On Settings → Test Readings: whose jobs don't go by that switch.
function rulesNoteHTML() {
  if (typeof _tut !== 'undefined' && _tut) return '';
  if (!_rulesMine()) return '';
  return businessList().filter(b => (rulesOf(b.id) || {}).readings).map(b => `
      <div class="info-card kit-note">
        <p class="muted">Jobs for ${escapeHTML(businessLabel(b))} always record readings, whatever is set here.</p>
        <button class="link-btn" data-action="rules-open" data-arg="${escapeHTML(b.id)}">See its rules ›</button>
      </div>`).join('');
}
function rulesAnyReadings() { return !!_rulesMine() && businessList().some(b => (rulesOf(b.id) || {}).readings); }

// ---- reading ------------------------------------------------------------------------------
// With the businesses (business.js businessRead). A project without the V179 SQL, or a
// failed read, changes nothing. Resolves whether anything changed.
function rulesRead(c, uid) {
  if (!uid || uid !== businessLoad().u) return Promise.resolve(false);
  const old = rulesLoad();
  return Promise.resolve(c.rpc('business_rules', { have: old.u === uid ? old.stamp : '' })).then((res) => {
    const d = res && !res.error ? res.data : null;
    if (!d || typeof d !== 'object' || d.same === true || !Array.isArray(d.rows)) return false;
    const rows = d.rows.map(_rulesRow).filter(Boolean);
    const mode = (list) => JSON.stringify(list.filter(r => r.d.simple).map(r => [r.o, r.d.hide]));
    const simpler = mode(rows) !== mode(old.u === uid ? old.rows : []);
    _rulesSave({ u: uid, stamp: typeof d.stamp === 'string' ? d.stamp : '', rows });
    _rulesRepaint(simpler);
    return true;
  });
}
// Only the businesses I'm in. ⚠ The stamp goes with a row taken off, as kitKeep.
function rulesKeep() {
  const rec = rulesLoad();
  if (!rec.u) return false;
  const mine = rec.u === businessLoad().u ? new Set(businessList().map(b => b.id)) : new Set();
  const rows = rec.rows.filter(r => mine.has(r.o));
  if (rows.length === rec.rows.length) return false;
  _rulesSave({ u: rec.u, stamp: '', rows });
  return true;
}
// Never the test screen (it is frozen there), nor under the earth limit being typed.
function _rulesRepaint(simpler) {
  // V181: what the simpler mode hides shows on these too — never over a New job being typed.
  const also = simpler && ['sessions', 'overview', 'settings', 'settingsCategory'].indexOf(state.view) !== -1
    && !(state.view === 'sessions' && state.newForm && state.newForm.show);
  if (!also && ['businessRules', 'cloudBusiness'].indexOf(state.view) === -1) return;
  const at = typeof document !== 'undefined' ? document.activeElement : null;
  if (at && at.id === 'rules-earth') return;
  if (typeof _syncRepaintApp === 'function') _syncRepaintApp(); else render();
}
function rulesRefresh() {
  const uid = _bizUid();
  if (!uid) return Promise.resolve(false);
  return _bizClient().then((c) => rulesRead(c, uid)).catch(() => false);
}

// ---- the page: one business's rules ---------------------------------------------------------
function rulesMayManage(org) { const b = _rulesBiz(org); return !!b && _RULES_MANAGE.indexOf(b.role) !== -1; }
function _rulesUI() {
  if (!state.rulesUI || typeof state.rulesUI !== 'object') state.rulesUI = { org: '', from: '', busy: false };
  return state.rulesUI;
}
function rulesOpen(org, part) {
  const ui = _rulesUI();
  if (!businessValidId(org)) return;
  if (state.view !== 'businessRules') ui.from = state.view;
  ui.org = org; ui.part = part === 'screens' ? 'screens' : '';
  setView('businessRules');
}
function rulesBack() { const from = _rulesUI().from; setView(from === 'settingsReadings' || from === 'settings' ? from : 'cloudBusiness'); }   // V181: + the Settings note

// V195 (office.js): with room, the simpler PATGo for engineers is a tab of its own. '' = the whole page.
function rulesPart() { return _rulesUI().part || ''; }

function _rulesSummary(d) {
  return [d.readings ? 'test readings' : '', d.photo ? 'a photo on every fail' : '', d.reason ? 'a reason on every fail' : '', d.place ? 'a client and site on every job' : ''].filter(Boolean).join(' · ');
}
// The Business page's card: one that has rules, or one with other people that I can set.
function rulesBizHTML(b, i) {
  if (!b || !businessList().some(x => x.id === b.id)) return '';
  const row = _rulesRowOf(b.id), d = row && (_rulesAny(row.d) || row.d.simple || !row.d.also) ? row.d : null;
  if (!d && !(b.n > 1 && rulesMayManage(b.id))) return '';
  const asks = d ? _rulesSummary(d) : '';
  const words = [asks ? 'Asks for: ' + asks : '', d && d.simple ? 'Simpler PATGo for engineers: on' : '',
    d && !d.also ? 'Teammates’ jobs at the same site: off' : ''].filter(Boolean);
  return `
        <div class="places-biz" id="biz-rules-${i}">
          <p class="muted">${d ? words.map(escapeHTML).join('<br>') : 'No rules yet. Ask for test readings, a photo on every fail, or a client and site on every job, or make PATGo simpler for engineers.'}</p>
          <button class="backup-action-btn" data-action="rules-open" data-arg="${escapeHTML(b.id)}">Rules ›</button>
        </div>`;
}

const _RULES_NEED_WORDS = { earth: 'Earth continuity', insulation: 'Insulation', leakage: 'Leakage', polarity: 'Polarity' };

function renderBusinessRules() {
  const ui = _rulesUI(), org = ui.org, b = typeof businessList === 'function' ? _rulesBiz(org) : null;
  if (!b) {
    return `
    <div class="screen" id="rules-page">
      ${renderSettingsSubHeader('Rules')}
      ${emptyStateHTML('briefcase', 'Nothing to show', 'You’re not in that business on this device any more.')}
    </div>`;
  }
  const row = _rulesRowOf(org), d = row ? row.d : RULES_NONE, manage = rulesMayManage(org), name = escapeHTML(businessLabel(b));
  const off = manage && !ui.busy ? '' : ' disabled';
  const toggle = (key, title, sub, on) => `
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">${title}</div>
            <div class="toggle-row-sub">${sub}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="rules-${key}" aria-label="${title}" data-change-action="rules-set" data-arg="${key}"${on ? ' checked' : ''}${off}>
            <span class="toggle-slider"></span>
          </label>
        </div>`;
  const day = row ? _bizDay(row.a) : '';
  // V195: two columns where there is room, and Engineer screens on its own tab.
  const wide = typeof officeWide === 'function' && officeWide(), screens = wide && rulesPart() === 'screens';
  const col = (n) => wide ? (n ? '</div><div class="rules-col">' : '<div class="rules-cols"><div class="rules-col">') : '';
  const simple = typeof simpleRulesHTML === 'function' ? simpleRulesHTML(d, manage, name, off, toggle) : '';
  if (screens) return `
    <div class="screen" id="rules-page">
      ${renderSettingsSubHeader('Rules')}
      ${simple}
    </div>`;
  return `
    <div class="screen" id="rules-page">
      ${renderSettingsSubHeader('Rules')}
      <div class="settings-section">
        <p class="muted" style="margin-top:0" id="rules-intro">What jobs for ${name} ask for. PATGo asks once and ${manage ? 'the engineer' : 'you'} can always carry on — the item is then marked, and locking the job lists what’s missing. Items already logged aren’t marked.</p>
        ${row && row.b ? `<p class="muted rules-by" id="rules-by">Last changed by ${escapeHTML(row.b)}${day ? ' · ' + escapeHTML(day) : ''}</p>` : ''}
      </div>
      ${col(0)}<div class="settings-section">
        <h2 class="h2">Test readings</h2>
        ${toggle('readings', 'Readings on every item', d.readings ? 'On for everyone' : 'Off — everyone uses their own setting', d.readings)}
        ${d.readings ? `
        <p class="muted rules-sub">Ask when these are blank. The class is always recorded, and boxes not ticked can still be filled in.</p>
        ${RULES_READINGS.map(k => `
        <label class="rules-tick"><input type="checkbox" id="rules-need-${k}" data-change-action="rules-need" data-arg="${k}"${d.need.indexOf(k) !== -1 ? ' checked' : ''}${off}> <span>${_RULES_NEED_WORDS[k]}${k === 'polarity' ? ' <span class="muted">— Class I passes</span>' : ''}</span></label>`).join('')}
        ${toggle('blank', 'Start pass readings blank', d.blank ? 'Each reading is typed in' : 'Filled in with typical values, to check or change', d.blank)}
        <label class="reading-field-label" for="rules-earth">Earth continuity limit (Ω)</label>
        <input class="input" id="rules-earth" data-change-action="rules-earth" value="${escapeHTML(d.earth)}" inputmode="decimal" autocomplete="off"${off}>
        <p class="muted">Used on these jobs in place of each person’s own, to point out a PASS reading that’s over. Between 0.10 and 0.50.</p>` : ''}
      </div>
      ${col(1)}<div class="settings-section">
        <h2 class="h2">Fails</h2>
        ${toggle('photo', 'Ask for a photo on every fail', d.photo ? 'Asked for on every fail' : 'Optional — Add photo is still there on every fail', d.photo)}
        ${toggle('reason', 'Ask for a reason on every fail', d.reason ? 'Asked for on every fail' : 'Optional', d.reason)}
      </div>
      <div class="settings-section">
        <h2 class="h2">New jobs</h2>
        ${toggle('place', 'Ask for a client and a site', d.place ? 'Both asked for' : 'One of them is enough', d.place)}
      </div>
      ${wide ? '' : simple}
      <div class="settings-section" id="rules-also-section">
        <h2 class="h2">Teammates’ jobs</h2>
        ${toggle('also', 'See teammates’ jobs at the same site', d.also ? 'On — a job’s page says who else has been there in the last 30 days, look only, no photos' : 'Off — nobody sees anyone else’s jobs from their own', d.also)}
      </div>${wide ? '</div></div>' : ''}
    </div>`;
}

// One change: the whole set goes, naming the one it began from. Someone else's newer
// change is never gone over — theirs comes back, is shown, and it's said.
function _rulesPut(change) {
  const ui = _rulesUI(), org = ui.org;
  if (ui.busy || !rulesMayManage(org)) { render(); return Promise.resolve(false); }
  const row = _rulesRowOf(org);
  const doc = _rulesDoc(Object.assign({}, row ? row.d : RULES_NONE, change));
  ui.busy = true;
  render();
  return _bizCall('rules_save', { o: org, doc, was: row ? row.r : null }, _RULES_NEED).then((r) => {
    ui.busy = false;
    const got = r ? _rulesRow(r.row) : null, rec = rulesLoad();
    if (got && got.o === org && rec.u === businessLoad().u) {
      // ⚠ No stamp: it named the rows before this one.
      _rulesSave({ u: rec.u, stamp: '', rows: rec.rows.filter(x => x.o !== org).concat(got) });
    }
    // V181: a cloud without its SQL drops the two new keys and answers as if all was well.
    if (r && r.changed === false && ('simple' in change || 'hide' in change) && !(r.row && r.row.d && 'simple' in r.row.d)) { showToast(SIMPLE_UPDATE_WORDS); render(); return false; }
    // V187: the same for `also`.
    if (r && r.changed === false && 'also' in change && !(r.row && r.row.d && 'also' in r.row.d)) { showToast(ALSO_UPDATE_WORDS); render(); return false; }
    if (r && r.changed === true) showToast(`${got && got.b ? got.b : 'Someone'} changed the rules just before you — here they are now`);
    render();
    return !!r && r.changed === false;
  }, () => { ui.busy = false; render(); return false; });
}
function rulesSet(key, on) {
  if (['readings', 'blank', 'photo', 'reason', 'place', 'simple', 'also'].indexOf(key) === -1) return Promise.resolve(false);
  return _rulesPut({ [key]: on === true });
}
function rulesNeed(key, on) {
  const row = _rulesRowOf(_rulesUI().org), need = (row ? row.d.need : RULES_NONE.need).filter(k => k !== key);
  return _rulesPut({ need: on ? need.concat(key) : need });
}
function rulesEarth(v) {
  const n = Number(String(v == null ? '' : v).replace(',', '.').trim());
  if (!isFinite(n) || n < 0.1 || n > 0.5) { showToast('Between 0.10 and 0.50'); render(); return Promise.resolve(false); }
  return _rulesPut({ earth: n.toFixed(2) });
}

// The database's refusals in plain words (business.js businessTeamError). '' = not ours.
function rulesErrorWords(t) {
  const s = String(t || '');
  if (/(rules_save|business_rules)/.test(s) && /PGRST202|Could not find the function|does not exist/i.test(s)) return RULES_UPDATE_WORDS;
  if (/patgo_rules_/.test(s)) return 'That didn’t go through — check it and try again.';
  return '';
}
