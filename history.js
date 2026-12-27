/*!
 * PATGo PWA — History (V202, R108)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== History: who changed what ==============
// Two places (1A): a page for a business with people in it, newest first, by person or by kind;
// and on each job, a sheet with that job's own. For whoever RUNS the business: the Owner, a Team
// leader or the Office (2A). A sole trader has each job's, and no page. An Engineer has neither.
// OPTIONAL SUBSYSTEM (MAP rule 6): without it nothing is drawn and the cloud goes on keeping it.
//
// ⚠ LOOK ONLY. Every line is written by the cloud's own triggers (supabase/v202-history.sql);
//   nothing here, or anywhere in PATGo, can add, change or remove one.
// ⚠ WHAT IT DOWNLOADS (Peter, 24 Dec: "is this going to clog up data?"): 40 lines a page, about
//   17 KB, only when the page is opened, a filter changed, or Show more tapped. No clock runs.
//   Memory only: nothing is stored on this device.
// ⚠ Every word in a line came from the cloud and was once typed by somebody: escaped here.
// ⚠ A kind of line this version doesn't know (a newer cloud) is said as "Something changed",
//   never dropped: a history with silent holes in it is worse than none.

const HISTORY_HOLD_MS = 60 * 1000;   // opened again within a minute: nothing is read
const HISTORY_UPDATE_WORDS = 'The cloud hasn’t been set up for this yet (supabase/v202-history.sql).';
const HISTORY_GROUPS = [['', 'Everything'], ['job', 'Jobs'], ['cert', 'Certificates'], ['people', 'People'], ['place', 'Clients and sites'], ['setup', 'Rules and settings']];
const HISTORY_FIELDS = { date: 'Date', engineer: 'Engineer', client: 'Client', repeat: 'Repeat site', cert: 'Certificates', contact: 'Contact' };
const HISTORY_RULE_WORDS = { readings: 'Test readings', need: 'Readings needed', blank: 'Pass readings start blank', earth: 'Earth limit', photo: 'A photo on every fail', reason: 'A reason on every fail',
  place: 'A client and site on a new job', simple: 'Simpler PATGo for engineers', hide: 'Hidden from engineers', also: 'Teammates’ jobs at the same site' };
const HISTORY_CERT_WORDS = { enabled: 'PDF reports', companyName: 'Company name', companyAddress: 'Company address', logo: 'Logo', reportTitle: 'Title', showEngineer: 'Show the engineer', showInstrument: 'Show the tester',
  showCalibration: 'Show calibration', retestEnabled: 'Retest date', retestMonths: 'Retest months', showFails: 'Show fails', showReadings: 'Show readings', showAppCredit: 'Made with PATGo line', showFooterLogo: 'Footer logo', showDuration: 'Show how long it took',
  showPhotos: 'Show photos', showRemedial: 'Remedial work', remedialActionOn: 'Remedial wording', remedialActionText: 'Remedial wording', declaration: 'Declaration', declarationText: 'Declaration wording', signature: 'Signature', signaturePosition: 'Signature position',
  style: 'Look', headerColor: 'Heading colour', accentColor: 'Second colour', certEnabled: 'Certificate numbers', certPrefix: 'Number prefix', certPadding: 'Number length', reportFilenamePattern: 'File name', signBy: 'Signed by' };

const HISTORY_TESTER_WORDS = { make: 'Manufacturer', model: 'Model', serial: 'Serial number', calDate: 'Last calibrated', calCertNo: 'Calibration certificate', calDue: 'Calibration due' };   // V203

let _history = null;   // { uid, org, who, g, x: { key, rows, more, people, at, busy, error, open } }

function _historyState() {
  const uid = (typeof _bizUid === 'function') ? _bizUid() : '';
  if (!_history || _history.uid !== uid) _history = { uid, org: '', who: '', g: '', x: null };
  return _history;
}

// ---- who, and which business ------------------------------------------------------------------
// The businesses with people in them that this person runs: the ones with a page.
function historyChoices() {
  if (typeof officeOrgs !== 'function' || typeof cloudScopeChoices !== 'function') return [];
  const run = officeOrgs();
  return cloudScopeChoices().filter(c => run.some(b => b.id === c.id));
}
function historyMay(org) { return historyChoices().some(c => c.id === org); }
function historyOrg() {
  const list = historyChoices(), st = _historyState();
  if (officeLevel()) { const org = officeOrg(); return list.some(c => c.id === org) ? org : ''; }
  if (list.some(c => c.id === st.org)) return st.org;
  const scope = cloudScope();
  return list.some(c => c.id === scope) ? scope : (list[0] ? list[0].id : '');
}
// One job's: whoever runs its business, a business of one included.
function historyJobMay(org) {
  if (typeof syncActive !== 'function' || !syncActive()) return false;
  return typeof cloudFixOwnOk === 'function' && cloudFixOwnOk(org);
}
function historyOpen(org) {
  if (!historyChoices().length) return;
  const st = _historyState();
  if (org) st.org = String(org);
  st.who = ''; st.g = '';
  state.settingsCategory = null;
  setView('history');
  historyRead(false);
}
function historyBack() { goBack(() => { state.jobsTab = 'cloud'; setView('sessions'); }); }   // V224.1
function historyFilter(what, v) {
  const st = _historyState();
  if (what === 'org') { st.org = String(v || ''); st.who = ''; } else if (what === 'who') st.who = String(v || ''); else st.g = String(v || '');
  render();
  historyRead(false);
}

// ---- reading ----------------------------------------------------------------------------------------
function _historyErrWords(e) {
  const t = [e && e.message, e && e.code, e && e.hint, e && e.details].map(v => String(v || '')).join(' ');
  if (/history_(list|of)/.test(t) && /PGRST202|Could not find the function|does not exist/i.test(t)) return HISTORY_UPDATE_WORDS;
  if (/patgo_history_role/.test(t)) return 'Only the Owner, a Team leader or the Office can see this.';
  return 'Couldn’t reach the cloud.';
}
const _historyMs = (t) => Date.parse(String(t || '').replace(/(\.\d{3})\d+/, '$1')) || 0;   // the cloud's microseconds: Safari won't read them
const _historyText = (v, max) => (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') ? String(v).slice(0, max) : '';
// The answer's lines. One with no place in the order, or no time, isn't a line (R64).
function _historyClean(rows) {
  if (!Array.isArray(rows)) return null;
  return rows.filter(r => r && typeof r === 'object' && Number.isSafeInteger(r.n) && _historyMs(r.at)).map(r => ({
    n: r.n, ms: _historyMs(r.at), b: businessValidId(r.b) ? r.b : '', w: _historyText(r.w, 80), r: _historyText(r.r, 20), g: _historyText(r.g, 10), k: _historyText(r.k, 20),
    u: businessValidId(r.u) ? r.u : '', j: typeof r.j === 'string' && safeId(r.j) ? r.j : '', t: _historyText(r.t, 250), d: r.d && typeof r.d === 'object' && !Array.isArray(r.d) ? r.d : {}, live: r.live === true }));
}
function _historyKey() { const st = _historyState(); return [historyOrg(), st.who, st.g].join('|'); }
function _historyOf() {
  const st = _historyState(), key = _historyKey();
  if (!st.x || st.x.key !== key) st.x = { key, rows: null, more: false, people: st.x && st.x.key.split('|')[0] === key.split('|')[0] ? st.x.people : [], at: 0, busy: false, error: '', open: {} };
  return st.x;
}
function historyRead(force, more) {
  const st = _historyState(), org = historyOrg(), x = _historyOf();
  if (!org || x.busy || (more && !(x.rows && x.rows.length)) || (!more && !force && x.at && Date.now() - x.at < HISTORY_HOLD_MS)) return Promise.resolve(false);
  if (_bizOffline()) { x.error = 'No signal.'; historyPaint(); return Promise.resolve(false); }
  x.busy = true; x.error = '';
  historyPaint();
  const last = more ? x.rows[x.rows.length - 1].n : null;
  return _bizClient().then((c) => c.rpc('history_list', { o: org, who: st.who || null, g: st.g, last })).then((res) => {
    const d = res && !res.error ? res.data : null, rows = d ? _historyClean(d.rows) : null;
    if (!rows) throw (res && res.error) || new Error('no answer');
    x.rows = more ? x.rows.concat(rows) : rows;
    x.more = d.more === true;
    if (!more) { x.at = Date.now(); x.people = (Array.isArray(d.people) ? d.people : []).filter(p => p && businessValidId(p.u)).map(p => ({ u: p.u, w: _historyText(p.w, 80) || 'No name yet' })); }
  }).catch((e) => { x.error = _historyErrWords(e); }).then(() => { x.busy = false; if (_history === st && st.x === x) historyPaint(); return !x.error; });
}

// ---- words -----------------------------------------------------------------------------------------------
function _historyRole(r) { return typeof correctionRoleText === 'function' ? correctionRoleText(r).replace(/^ \(|\)$/g, '') : ''; }
function _historyField(f) { return HISTORY_FIELDS[f] || (typeof CLOUD_FIX_LABELS === 'object' && CLOUD_FIX_LABELS[f]) || f; }
function _historyVal(f, v) {
  const t = _historyText(v, 120);
  if (f === 'readings.polarity') return t === 'true' ? 'ticked' : 'not ticked';
  if (f === 'repeat') return t ? `every ${t} month${t === '1' ? '' : 's'}` : 'not a Repeat site';
  if (f === 'cert') return t === 'no' ? 'not needed' : t === 'yes' ? 'needed' : 'as usual';
  if (!t) return '(blank)';
  if (f === 'date') return formatDate(t);
  return f === 'result' ? capitalise(t) : `‘${t}’`;
}
const _historyN = (n, w) => `${Number(n).toLocaleString('en-GB')} ${w}${Number(n) === 1 ? '' : 's'}`;
// What changed in a job, a line each: values, then items added and taken away.
function _historyJobLines(d) {
  const out = [], c = Array.isArray(d.c) ? d.c.filter(e => e && typeof e === 'object') : [], list = (a, n) => { const l = (Array.isArray(a) ? a : []).map(v => _historyText(v, 40) || 'no number'); return l.join(', ') + (n > l.length ? ` and ${n - l.length} more` : ''); };
  for (const e of c) { const f = _historyText(e.f, 40); out.push(`${'a' in e ? `Item ${_historyText(e.a, 40) || '?'}, ` : ''}${_historyField(f)}: ${_historyVal(f, e.x)} → ${_historyVal(f, e.y)}`); }
  if (d.n > c.length) out.push(`And ${_historyN(d.n - c.length, 'more change')}.`);
  if (d.an) out.push(`${_historyN(d.an, 'item')} added: ${list(d.a, d.an)}`);
  if (d.gn) out.push(`${_historyN(d.gn, 'item')} taken off: ${list(d.g, d.gn)}`);
  return out;
}
function _historySetLines(d, words) {
  return (Array.isArray(d.ch) ? d.ch : []).filter(e => e && typeof e === 'object').map((e) => {
    const f = _historyText(e.f, 60), name = words[f] || f, say = (v) => { const t = _historyText(v, 120); return t === 'true' ? 'on' : t === 'false' ? 'off' : t ? `‘${t}’` : '(blank)'; };
    if (Array.isArray(e.x) || Array.isArray(e.y)) {
      const was = (Array.isArray(e.x) ? e.x : []).map(String), now = (Array.isArray(e.y) ? e.y : []).map(String);
      const word = (k) => { const s = f === 'hide' && typeof SIMPLE_THINGS !== 'undefined' ? SIMPLE_THINGS.find(q => q.k === k) : null; return s ? s.t : f === 'need' ? _historyField('readings.' + k) : k; };
      const on = now.filter(k => !was.includes(k)).map(word), off = was.filter(k => !now.includes(k)).map(word);
      return `${name}: ${[on.length ? 'added ' + on.join(', ') : '', off.length ? 'took off ' + off.join(', ') : ''].filter(Boolean).join('; ') || 'changed'}`;
    }
    return 'x' in e || 'y' in e ? `${name}: ${say(e.x)} → ${say(e.y)}` : `${name}: changed`;
  });
}
// { say what was done (after the name), on the thing it was done to, lines the detail }. Plain text.
function historyWords(r) {
  const d = r.d, w = _historyText(d.w, 250) || 'someone', no = d.no ? ` ${_historyText(d.no, 60)}` : '', role = (v) => _historyRole(_historyText(v, 20)) || 'member';
  const job = (say, lines) => ({ say, on: r.t || 'A job', lines: lines || [] }), some = (say, lines) => ({ say, on: '', lines: lines || [] });
  const why = d.why ? [`Reason: ${_historyText(d.why, 300)}`] : [], cert = no ? [`It was on certificate${no}.`] : [];
  const said = d.said && Date.parse(d.said) ? [`Done ${correctionWhen(d.said)}, and reached the cloud later.`] : [];
  switch (r.k) {
    case 'corrected': return job('corrected a job', why.concat(_historyJobLines(d)));
    case 'reopened': return job('reopened a finished job', cert);
    case 'relocked': { const l = _historyJobLines(d); return job(d.off ? 'reopened a job and finished it again' : 'finished a reopened job', said.concat(d.off ? cert : [], l.length ? l : ['Nothing on it was different.'])); }
    case 'changed': return job('changed a finished job', _historyJobLines(d));
    case 'need': return job(d.v === 'no' ? 'marked a job as needing no certificate' : 'marked a job as needing a certificate');
    case 'asked': return job('asked to delete a job', why);
    case 'refused': return job(`refused ${w}’s request to delete a job`);
    case 'taken': return job('took back a request to delete a job');
    case 'binned': return job('deleted a job', [d.i ? `${_historyN(d.i, 'item')}. It went to Recently Deleted.` : 'It went to Recently Deleted.'].concat(cert));
    case 'restored': return job('put back a deleted job');
    case 'gone': return r.b ? job('deleted a job for good') : { say: 'A deleted job went for good after its 30 days', on: r.t || 'A job', lines: [], alone: true };
    case 'deleted': return job('deleted a job from their own device', [d.i ? `${_historyN(d.i, 'item')}. Deleted for good.` : 'Deleted for good.'].concat(cert));
    case 'move_ask': return job('asked to move a job to another business');
    case 'moved': return job(d.way === 'in' ? 'moved a job here from another business' : 'moved a job to another business');
    case 'move_no': return job('refused to let a job move to another business');
    case 'planned': { const on = d.on ? [`For ${formatDate(_historyText(d.on, 10))}.`] : [], from = _historyText(d.fw, 80);   // V206: handed on or taken back isn't planned anew
      return job(from && d.w ? `moved a planned job from ${from} to ${w}` : from ? `took a planned job back from ${from}` : d.up ? `gave a planned job to ${w}` : d.w ? `planned a job for ${w}` : 'planned a job, nobody chosen yet', on); }
    case 'plan': return job('changed a planned job');
    case 'plan_off': return job('cancelled a planned job');
    case 'cert': return job(`made ${no ? 'certificate' + no : 'a certificate'}${d.again ? ' again' : ''}`, said);
    case 'combined': return job(`made combined certificate${no}${d.again ? ' again' : ''}`, d.i ? [`From ${_historyN(d.i, 'job')}.`] : []);
    case 'invited': return some(`invited ${w} (${role(d.y)})`);
    case 'uninvited': return some(`cancelled ${w}’s invite`);
    case 'declined': return some('declined their invite');
    case 'joined': return d.u && d.u === r.b ? some(`joined as ${role(d.y)}`) : { say: `${w} joined as ${role(d.y)}`, on: '', lines: [], alone: true };
    case 'role': return some(`changed ${w} from ${role(d.x)} to ${role(d.y)}`);
    case 'left': return some('left the business');
    case 'removed': return some(`removed ${w} (${role(d.y)})`);
    case 'place': { const ch = (Array.isArray(d.ch) ? d.ch : []).filter(e => e && typeof e === 'object'), kind = d.s === 'client' ? 'client' : 'site';
      return { say: ch.length === 1 && ch[0].f === 'name' ? `renamed a ${kind}` : `changed a ${kind}`, on: d.c ? `${w}, ${_historyText(d.c, 120)}` : w,
        lines: ch.map(e => { const f = _historyText(e.f, 20); return f === 'contact' || f === 'notes' ? `${_historyField(f)} changed` : `${f === 'name' ? 'Name' : _historyField(f)}: ${_historyVal(f, e.x)} → ${_historyVal(f, e.y)}`; }) }; }
    case 'place_gone': return { say: `removed a ${d.s === 'client' ? 'client' : 'site'} from the list`, on: d.c ? `${w}, ${_historyText(d.c, 120)}` : w, lines: [] };
    case 'merged': return { say: `merged two ${d.s === 'client' ? 'clients' : 'sites'}`, on: d.c ? `${w}, ${_historyText(d.c, 120)}` : w, lines: [`${_historyText(d.x, 250)} is now part of ${w}.`] };
    case 'rules': return some('changed the business’s rules', _historySetLines(d, HISTORY_RULE_WORDS));
    case 'tester_new': return { say: 'added a tester', on: _historyTester(d), lines: d.y ? [`${_historyText(d.y, 80)} has it.`] : [] };   // V203
    case 'tester_gone': return { say: 'took a tester off the list', on: _historyTester(d), lines: [] };
    case 'tester': return { say: 'changed a tester', on: _historyTester(d), lines: (Array.isArray(d.ch) ? d.ch : []).filter(e => e && typeof e === 'object').map((e) => {
      const f = _historyText(e.f, 20), v = (x) => { const t = _historyText(x, 120); return !t ? '(blank)' : /^cal(Date|Due)$/.test(f) ? formatDate(t) : `‘${t}’`; };
      return `${HISTORY_TESTER_WORDS[f] || f}: ${v(e.x)} → ${v(e.y)}`; }) };
    case 'tester_held': return { say: d.u && d.u === r.b ? 'took a tester' : d.y ? `gave ${_historyText(d.y, 80)} a tester` : 'marked a tester as with nobody', on: _historyTester(d), lines: d.x ? [`${_historyText(d.x, 80)} had it before.`] : [] };
    case 'numbered': return job(d.id ? `gave a combined certificate its number,${no}` : `gave a job its certificate number,${no}`, ['Not downloaded or sent then.']);   // V206
    case 'certnum': return some('changed the next certificate number', [`${_historyText(d.x, 12)} → ${_historyText(d.y, 12)}`]);
    case 'certset': return d.first === true ? some('set up the certificates') : some('changed the certificate settings', _historySetLines(d, HISTORY_CERT_WORDS));
  }
  return some('changed something this version of PATGo doesn’t know about');
}
// V203: a tester, by name and serial number.
function _historyTester(d) { const sn = _historyText(d.sn, 60); return (_historyText(d.w, 170) || 'A tester') + (sn ? ` (${sn})` : ''); }
function _historyWho(r) { return r.b && r.b === _historyState().uid ? 'You' : (r.w || (r.b ? 'Someone' : 'PATGo')); }

// ---- drawing ---------------------------------------------------------------------------------------------------
function _historyTime(ms) { return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
function _historyDay(day) {
  const y = new Date(); y.setDate(y.getDate() - 1);
  return day === reminderLocalDay(Date.now()) ? 'Today' : day === reminderLocalDay(y.getTime()) ? 'Yesterday' : formatDate(day);
}
// `job`: in one job's own list, where the job needn't be named or opened.
function _historyLineHTML(r, open, job) {
  const q = historyWords(r), who = _historyWho(r), role = who === 'You' ? '' : _historyRole(r.r), few = q.lines.length > 4 && !open ? q.lines.slice(0, 3) : q.lines, n = q.lines.length - few.length;
  const more = n ? `<button type="button" class="pm-look-link hy-more" id="hy-more-${r.n}" data-action="history-lines" data-arg="${r.n}">Show ${n} more</button>` : '';
  const go = !job && r.live && r.u && r.j ? `<button type="button" class="pm-look-link hy-open" id="hy-open-${r.n}" data-action="history-job-open" data-arg="${r.n}">Open job ${icon('chevron-right', 'ic-trail')}</button>` : '';
  return `<li class="hy-line" id="hy-${r.n}"><span class="hy-time">${_historyTime(r.ms)}</span><div class="hy-body">
      <p class="hy-say">${q.alone ? `<b>${escapeHTML(q.say)}</b>` : `<b>${escapeHTML(who)}</b>${role ? ` <span class="muted">(${escapeHTML(role)})</span>` : ''} ${escapeHTML(q.say)}`}</p>
      ${q.on && !job ? `<p class="hy-on">${escapeHTML(q.on)}</p>` : ''}${few.length ? `<ul class="hy-what">${few.map(l => `<li>${escapeHTML(l)}</li>`).join('')}</ul>` : ''}${more}${go}</div></li>`;
}
function _historyListHTML(rows, open, job) {
  let day = '', out = '';
  for (const r of rows) {
    const on = reminderLocalDay(r.ms);
    if (on !== day) { out += `${day ? '</ul>' : ''}<h2 class="hy-day">${escapeHTML(_historyDay(on))}</h2><ul class="hy-list">`; day = on; }
    out += _historyLineHTML(r, !!open[r.n], job);
  }
  return out + (day ? '</ul>' : '');
}
function renderHistory() {
  const st = _historyState(), org = historyOrg(), x = _historyOf(), wide = officeWide(), lv = officeLevel(), b = _bizOrg(org);
  const again = `<button class="icon-btn page-again${x.busy ? ' is-busy' : ''}" id="history-refresh" data-action="history-refresh" aria-label="Read again"${x.busy ? ' disabled' : ''}>${icon('refresh-cw')}</button>`;
  const pick = (id, label, list, on) => `<select class="input hy-pick" id="${id}" data-change-action="${id}" aria-label="${label}">${list.map(([v, w]) => `<option value="${escapeHTML(v)}"${v === on ? ' selected' : ''}>${escapeHTML(w)}</option>`).join('')}</select>`;
  const people = x.people.map(p => [p.u, p.w + (p.u === st.uid ? ' (you)' : '')]);
  if (st.who && !people.some(p => p[0] === st.who)) people.push([st.who, 'Somebody']);
  const picks = `<div class="hy-picks">${lv === '' && historyChoices().length > 1 ? pick('history-scope', 'Business', historyChoices().map(c => [c.id, c.label]), org) : ''}${pick('history-kind', 'What to show', HISTORY_GROUPS, st.g)}${pick('history-who', 'Whose changes', [['', 'Everyone']].concat(people), st.who)}</div>`;
  const note = x.error ? `<p class="pm-note pm-error" id="history-error" role="status">${escapeHTML(x.error)}${x.rows ? ' This is as last read.' : ''}</p>` : '';
  const rows = x.rows || [];
  const body = rows.length ? `<div class="hy-days" id="history-list">${_historyListHTML(rows, x.open, false)}</div>`
    : x.busy ? waitHTML('<p class="muted pm-note" id="history-none" role="status">Reading the cloud…</p>') : (x.rows && !st.who && !st.g ? emptyStateHTML('history', 'Nothing yet', 'Changes to finished jobs, sites, rules and people show here as they happen.', '', '', 'history-none')
      : `<p class="muted pm-note" id="history-none" role="status">${x.rows ? 'Nothing matches.' : ''}</p>`);
  const more = x.more ? `<button class="btn-secondary hy-next" id="history-more" data-action="history-more"${x.busy ? ' disabled' : ''}>${x.busy ? 'Reading…' : 'Show more'}</button>` : '';
  const main = `${picks}${note}${body}${more}<p class="muted pp-note hy-foot">Kept for 7 years. Nobody can change it. Testing a job isn’t listed, only what changes once it’s been finished.</p>`;
  const sub = `<p class="muted office-more-sub" id="history-sub">${escapeHTML(businessLabel(b))}. Who changed what.</p>`;
  if (wide) return `<div class="screen screen-wide" id="history-page">${officeHeadHTML('History', sub, again)}${officeSplitHTML(main)}</div>`;
  return `<div class="screen" id="history-page"><header class="td-head">${lv === '' || pageFrom() ? `<button class="icon-btn" id="history-back" data-action="history-back" aria-label="Back">${icon('chevron-left')}</button>` : ''}<div class="td-title"><div class="pt-name"><h1 class="h1" id="screen-title" tabindex="-1">History</h1>${pageHowHTML()}</div>${sub}</div>${again}</header>${officeChooserBarHTML()}${main}</div>`;
}
// An answer landed: this page only, and the focus kept (nothing on it is typed in).
function historyPaint() {
  if (typeof document === 'undefined' || state.view !== 'history') return false;
  const a = document.activeElement, held = a && a.id && /^(hy-|history-)/.test(a.id) ? a.id : '';
  render();
  const el = held ? document.getElementById(held) : null;
  if (el && typeof el.focus === 'function') { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
  return true;
}
function historyLines(n) {
  _historyOf().open[n] = true;
  historyPaint();
}
// The job a line is about: the business's own look, in the panel on a computer.
function historyJobOpen(n) {
  const org = historyOrg(), x = _historyOf(), r = (x.rows || []).find(v => String(v.n) === String(n));
  if (!r || !r.live || typeof _cloudLookStart !== 'function') return;
  const q = splitSiteSnapshot(r.t), me = r.u === _historyState().uid, p = x.people.find(v => v.u === r.u), team = businessTeam().people.find(v => v.org === org && v.user === r.u);
  _cloudLookStart({ key: 'history:' + r.n, user: r.u, id: r.j, title: q.site || r.t || 'Untitled job', client: q.client || '', date: '', photos: 0, mine: me,
    onPhone: me && (state.sessions || []).some(s => String(s && s.id) === r.j), who: { user: r.u, name: (team && team.name) || (p && p.w) || 'Someone', left: false, you: me } }, org, 'history');
  const look = state.cloudLook;
  if (typeof syncCloudJobPhotos !== 'function') return;
  return syncCloudJobPhotos(r.u, r.j).then((res) => {   // counted, as Today does
    if (state.cloudLook !== look || !res.ok || !res.photos.length) return;
    look.row.photos = res.photos.length;
    renderCloudLookBody(look);
  });
}

// ---- one job's own -----------------------------------------------------------------------------------------------
let _historyJob = null;   // { org, u, id, rows, busy, error, open, el }

function historyJobSheet(org, user, id) {
  if (!historyJobMay(org) || !user || !id || typeof _openSheet !== 'function') return Promise.resolve(false);
  const { sheet, backdrop, cleanup } = _openSheet('History of this job');
  const h = _historyJob = { org, u: user, id: String(id), rows: null, busy: true, error: '', open: {}, el: null };
  backdrop.style.zIndex = '302'; sheet.style.zIndex = '303';   // over the look-only job
  sheet.id = 'history-sheet';
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header"><span class="fail-close-spacer"></span><h3 class="bulk-sheet-title">History of this job</h3><button class="fail-close-btn" id="history-close" aria-label="Close">&times;</button></div>
    <div class="sheet-scroll hy-days" id="history-job"></div>
    <div class="sheet-pin"><button class="btn-secondary" id="history-done" style="width:100%">Close</button></div>`;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  h.el = document.getElementById('history-job');
  const shut = () => { if (_historyJob === h) _historyJob = null; cleanup(); };
  backdrop.addEventListener('click', shut);
  for (const k of ['history-close', 'history-done']) { const el = document.getElementById(k); if (el) el.addEventListener('click', shut); }
  // The sheet is outside #app: its one button is heard here (dispatch.js listens inside the app).
  if (h.el) h.el.addEventListener('click', (e) => { const b = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-action="history-lines"]') : null; if (b) { h.open[b.dataset.arg] = true; _historyJobPaint(); } });
  _historyJobPaint();
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
  const done = (error) => { h.busy = false; h.error = error || ''; if (_historyJob === h) _historyJobPaint(); return !error; };
  if (_bizOffline()) return Promise.resolve(done('No signal. The history is in the cloud.'));
  return _bizClient().then((c) => c.rpc('history_of', { o: org, holder: user, job: h.id })).then((res) => {
    h.rows = _historyClean(res && !res.error && res.data ? res.data.rows : null);
    if (!h.rows) throw (res && res.error) || new Error('no answer');
    return done('');
  }).catch((e) => done(_historyErrWords(e)));
}
function _historyJobPaint() {
  const h = _historyJob;
  if (!h || !h.el) return;
  h.el.innerHTML = h.busy ? '<p class="muted pm-note" role="status">Reading the cloud…</p>' : h.error ? `<p class="pm-note pm-error" role="status">${escapeHTML(h.error)}</p>`
    : h.rows.length ? _historyListHTML(h.rows, h.open, true) : '<p class="muted pm-note" role="status">Nothing has changed on this job since it was finished.</p>';
}
// On the open cloud job and on Overview: one line, no read until it is tapped.
function historyLookHTML(look) {
  const org = look && look.row ? (look.row.mine ? look.jobOrg || look.org : look.org) : '';
  return org && historyJobMay(org) ? `<button type="button" class="ov-tile" id="hy-look" data-look="history" aria-label="History of this job">${icon('history')}<span>History</span></button>` : '';
}
function historyLookOpen(look) { return look && look.row ? historyJobSheet(look.row.mine ? look.jobOrg || look.org : look.org, look.user, look.id) : Promise.resolve(false); }
function historyOverviewHTML(sess) {
  if (!sess || state.selectionMode) return '';
  if (typeof _tut !== 'undefined' && _tut) return '';
  if (typeof businessOfJob !== 'function') return '';
  return historyJobMay(businessOfJob(sess)) ? `<button type="button" class="ov-tile" id="hy-overview" data-action="history-overview" aria-label="History of this job">${icon('history')}<span>History</span></button>` : '';
}
function historyOverviewOpen() {
  const sess = (typeof activeSession === 'function') ? activeSession() : null;
  return sess ? historyJobSheet(businessOfJob(sess), _historyState().uid, sess.id) : Promise.resolve(false);
}

// The Business tab's line on a phone, under the last job beside Cloud Storage.
function historyLineHTML() {
  if (!historyChoices().length || officeLevel()) return '';   // this order: with no office.js there is no officeLevel either
  return `<button class="pm-look-link bin-line" id="history-line" data-action="history-open">${icon('history')} History ${icon('chevron-right', 'ic-trail')}</button>`;
}
