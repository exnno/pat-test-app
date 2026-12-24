// ============== PATGo PWA — V181 — The simpler engineer mode ==============
// (c) 2026 Peter Birchley. All rights reserved.
//
// simple.js (roadmap Stage 16, O15 part 4; R90 — Peter, 17 Dec: 1A 2 4B 5A 7A).
//
// OPTIONAL subsystem (MAP rule 6): every caller is typeof-guarded and nothing here can
// stop the app starting. Without it nobody's PATGo hides anything — V180.
//
//   1A  who: the business's ENGINEERS. Someone who works purely for the firm (V180's
//       rule: their own business put aside, or none) has the whole phone simpler; someone
//       who pays for their own PATGo keeps every setting, and only the firm's jobs get
//       the simpler buttons. A Team leader keeps everything.
//   2   one switch per business, off to start; what it hides opens under it.
//   5A  a job with items in it isn't the engineer's to delete; an empty one always is.
//   7A  the Owner, a Team leader and the Office set it — beside the rules, in the same
//       row (rules.js: `simple`, `hide`).
//
// ⚠ NOTHING IS DELETED OR SWITCHED OFF, only not shown: every setting stays stored and
//   keeps its value. Off again, a new role, or leaving → it is all back by itself.
// ⚠ NEVER HERE: logging, photos, notes, Undo, Job settings, locking, the person's name
//   and instruments, Account, Sync, Business, Backup, storage, Reset, Help.
//
// Two questions, never mixed:
//   simpleHides(key)            the whole phone: every business this person works for
//                               (not one put aside) hides it.
//   simpleHidesOnJob(sess, key) one job: ITS business hides it. An engineer's own old
//                               job keeps its buttons (V180 10A).

// The list a–m Peter saw (17 Dec), in that order. Which start ticked: rules.js
// RULES_HIDE_START, the same as the database's.
const SIMPLE_THINGS = [
  { k: 'cert',     t: 'Certificate settings', s: 'Company & Branding, Certificate Content' },
  { k: 'reports',  t: 'Reports button', s: 'the office makes your certificates either way' },
  { k: 'csv',      t: 'CSV', s: 'Copy CSV, Share CSV and the CSV Columns page' },
  { k: 'import',   t: 'Import a job from CSV', s: '' },
  { k: 'clients',  t: 'Clients page', s: '' },
  { k: 'retest',   t: 'Retest reminders', s: 'engineers don’t see these now, ticked or not' },
  { k: 'lists',    t: 'Quick Pick, Fail Reasons and Multi Pick pages', s: 'each one only while the business shares its own' },
  { k: 'words',    t: 'Descriptions page', s: '' },
  { k: 'setup',    t: 'Export / Import Setup', s: '' },
  { k: 'delete',   t: 'Deleting a job with items in it', s: 'an empty job can always be deleted' },
  { k: 'copy',     t: 'Duplicate a job, or move items to another', s: '' },
  { k: 'renumber', t: 'Renumber', s: '' },
  { k: 'calc',     t: 'Resistance Calculator', s: '' },
];

// The settings page each one takes away. 'lists' also needs the business to share that
// kind (simplePageHidden).
const _SIMPLE_PAGES = {
  settingsReport: 'cert', settingsReportContent: 'cert', settingsCsv: 'csv', settingsClients: 'clients', settingsRetest: 'retest',
  settingsItems: 'lists', settingsFails: 'lists', settingsMultiPick: 'lists', settingsDescriptions: 'words', settingsSetup: 'setup', settingsCalculator: 'calc',
};

// Worked out once per change of the two stored records — the Jobs list asks for every card.
let _simpleMemo = { b: undefined, r: undefined, at: null };
function _simpleNow() {
  let b = null, r = null;
  try { b = localStorage.getItem(BUSINESSES_KEY); r = localStorage.getItem(RULES_KEY); } catch (e) { b = null; r = null; }
  if (_simpleMemo.at && _simpleMemo.b === b && _simpleMemo.r === r) return _simpleMemo.at;
  const at = { by: {}, works: [] };
  if (typeof businessList === 'function' && typeof _rulesRowOf === 'function') {
    businessList().forEach((x) => {
      const row = x.role === 'engineer' ? _rulesRowOf(x.id) : null;
      at.by[x.id] = row && row.d.simple ? row.d.hide : [];
      if (!businessIsAside(x)) at.works.push(x.id);
    });
  }
  _simpleMemo = { b, r, at };
  return at;
}
function _simpleTut() { return typeof _tut !== 'undefined' && !!_tut; }   // a tutorial shows the real screens, whole

function simpleHides(key) {
  if (_simpleTut()) return false;
  const now = _simpleNow();
  return now.works.length > 0 && now.works.every(id => now.by[id].indexOf(key) !== -1);
}
function simpleHidesOnJob(sess, key) {
  if (!sess || sess[DEMO_SESSION_FLAG] || _simpleTut() || typeof businessList !== 'function' || typeof _rulesJobOrg !== 'function') return false;
  const by = _simpleNow().by, org = _rulesJobOrg(sess);
  return Object.prototype.hasOwnProperty.call(by, org) && by[org].indexOf(key) !== -1;
}

function simplePageHidden(pageId) {
  const key = Object.prototype.hasOwnProperty.call(_SIMPLE_PAGES, pageId) ? _SIMPLE_PAGES[pageId] : '';
  if (!key || !simpleHides(key)) return false;
  if (key !== 'lists') return true;
  // Its own page only once the business shares that kind: until then the person's own
  // list is what their jobs use.
  return typeof kitOf === 'function' && _simpleNow().works.every((id) => {
    const kit = kitOf(id);
    return !!kit && (pageId === 'settingsItems' ? kit.presets.length > 0 : pageId === 'settingsFails' ? !!kit.fails : kit.multi.length > 0);
  });
}

// A job nobody on this phone can make paperwork for: the certificate is the office's
// (V171) and the CSV is hidden. It never counts as "not yet exported".
function simpleNoPaperwork(sess) {
  return simpleHidesOnJob(sess, 'csv') && typeof businessCertHidden === 'function' && businessCertHidden(sess);
}

// The bin on a job (5A): gone from one with items. Said, if it's asked for anyway.
function simpleKeepsJob(sess) {
  return !!sess && (sess.items || []).length > 0 && simpleHidesOnJob(sess, 'delete');
}
function simpleDeleteStop(sess) {
  if (!simpleKeepsJob(sess)) return false;
  showToast(`Ask ${businessLabel(_rulesBiz(_rulesJobOrg(sess)))} to delete this one`);
  return true;
}

// ---- Settings: said, so nobody hunts for a page that isn't there -------------------------
function simpleNoteHTML() {
  if (_simpleTut()) return '';
  const now = _simpleNow();
  if (!now.works.length || !now.works.every(id => now.by[id].length > 0)) return '';
  const names = now.works.map(id => businessLabel(_rulesBiz(id)));
  const who = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
  return `
      <div class="info-card simple-note" id="simple-note">
        <p class="muted">${escapeHTML(who)} ${names.length > 1 ? 'keep' : 'keeps'} PATGo simple for engineers, so some settings aren’t shown. Nothing of yours is deleted.</p>
        <button class="link-btn" data-action="rules-open" data-arg="${escapeHTML(now.works[0])}">See what’s hidden ›</button>
      </div>`;
}

// A group's line names only what is still in it. '' = as it always was.
function simpleBlurb(catId) {
  const gone = (p) => simplePageHidden(p);
  if (catId === 'catReports' && gone('settingsReport')) return 'The CSV export';
  if (catId === 'catClients' && gone('settingsClients')) return 'Reminders to rebook your clients';
  if (catId === 'catClients' && gone('settingsRetest')) return 'Your clients and sites';
  if (catId === 'catTesting' && (gone('settingsItems') || gone('settingsFails') || gone('settingsDescriptions'))) return 'Test readings, the scanner and the tools you use while testing';
  if (catId === 'catData' && gone('settingsSetup')) return 'Backups, space on this device, photos, and resetting this device';
  return '';
}

// ---- on the business's Rules page (rules.js renderBusinessRules) ---------------------------
function simpleRulesHTML(d, manage, name, off, toggle) {
  const hidden = SIMPLE_THINGS.filter(x => d.hide.indexOf(x.k) !== -1);
  const ticks = SIMPLE_THINGS.map(x => `
        <label class="rules-tick"><input type="checkbox" id="simple-hide-${x.k}" data-change-action="simple-hide" data-arg="${x.k}"${d.hide.indexOf(x.k) !== -1 ? ' checked' : ''}${off}> <span>${escapeHTML(x.t)}${x.s ? ` <span class="muted">— ${escapeHTML(x.s)}</span>` : ''}</span></label>`).join('');
  const list = hidden.length
    ? `<p class="muted rules-sub">Not shown to engineers:</p><ul class="rules-lines" id="simple-list">${hidden.map(x => `<li>${escapeHTML(x.t)}</li>`).join('')}</ul>`
    : '<p class="muted rules-sub">Nothing is hidden at the moment.</p>';
  return `
      <div class="settings-section" id="simple-section">
        <h2 class="h2">Simpler PATGo for engineers</h2>
        ${toggle('simple', 'Hide what engineers don’t need', d.simple ? 'On for engineers' : 'Off — engineers see everything', d.simple)}
        ${d.simple ? (manage ? `
        <p class="muted rules-sub">Ticked = hidden. Nothing is deleted: untick it and it’s back.</p>${ticks}` : list) : ''}
        <p class="muted" id="simple-who">Team leaders see everything. An engineer who pays for their own PATGo keeps all their settings, and only jobs for ${name} are simpler.</p>
      </div>`;
}

function simpleHide(key, on) {
  const row = _rulesRowOf(_rulesUI().org), had = row ? row.d.hide : RULES_NONE.hide, rest = had.filter(k => k !== key);
  if (RULES_HIDES.indexOf(key) === -1) return Promise.resolve(false);
  return _rulesPut({ hide: on ? rest.concat(key) : rest });
}
