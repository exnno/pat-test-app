// PATGo — (c) 2026 Peter Birchley. All rights reserved.
// Proprietary and confidential. See LICENSE.txt.
//
// also.js — V187 (roadmap Stage 16, R3; R96 — Peter, 20 Dec: 1A 2A 3A 4A 5A 6A, the defaults).
// Teammates' jobs at the same site. On a team job's Overview, one line says who else has
// been at this client and site lately — "Also here" — with their items, fails and runs of
// asset numbers, and who has a job planned there; a name opens that job look-only.
//
//   1A  same client and site, from the last 30 days
//   2A  a line on the job's Overview; a name opens their job in the look-only sheet
//   3A  items and results, never photos
//   4A  the business can switch it off (Business → Rules, rules.js `also`), on to start
//   5A  each teammate's runs of asset numbers — and a number on both shows straight away
//   6A  planned jobs not started yet: "Sam: planned, not started"
//
// OPTIONAL SUBSYSTEM (MAP rule 6): every call into it is typeof-guarded. Without it the
// Overview is V186's.
//
// ⚠ A LOOK, NEVER A COPY (V164's rule). One small read (rpc site_also) when a team job with a
//   place is shown, held in memory for ten minutes for that job and place, never stored,
//   synced or backed up. Nothing is read with no signal, in a business of one, for the example
//   job or a tutorial. The cloud decides who may see what: an Engineer still can't read
//   anyone's jobs; these two functions answer only for the place of a job the caller holds.
// ⚠ render() is synchronous (MAP rule 2): the line is drawn from what is held; the read fills
//   it in place (#also-line) when it lands, and only if that job is still on screen.

const ALSO_KEEP_MS = 10 * 60 * 1000;   // a read is good for ten minutes for its job and place
const ALSO_RETRY_MS = 60 * 1000;       // "not in the cloud yet": asked again after a minute
const ALSO_RUNS_SHOWN = 6;             // more runs than this: "and N more"

// { key, at, busy, data: {rows, plans} | null, none: '' | why nothing is shown }
let _also = null;

function _alsoTxt(v, max) { return (typeof v === 'string' || typeof v === 'number') ? String(v).trim().replace(/\s+/g, ' ').slice(0, max) : ''; }
// The place as the cloud matches it (supabase _site_key): capitals and spacing aside.
function alsoPlaceKey(site) { return _alsoTxt(site, 400).toLowerCase(); }

// The business a job is for, when it has other people in it — else ''.
function alsoJobOrg(sess) {
  if (!sess || typeof businessList !== 'function' || typeof businessValidId !== 'function') return '';
  let org = businessValidId(sess.businessId) ? sess.businessId : '';
  if (!org && typeof businessDefault === 'function') { const d = businessDefault(); org = d ? d.id : ''; }
  const b = org ? businessList().find(x => x && x.id === org) : null;
  return b && b.n > 1 ? org : '';
}
// 4A: on unless the business switched it off. No rules read yet: on (the cloud says if not).
function alsoOn(org) {
  if (typeof _rulesRowOf !== 'function') return true;
  const row = _rulesRowOf(org);
  return !row || !row.d || row.d.also !== false;
}
function _alsoAsks(sess) {
  if (!sess || sess[DEMO_SESSION_FLAG] || (typeof _tut !== 'undefined' && _tut)) return '';
  if (!alsoPlaceKey(sess.site)) return '';
  const uid = typeof cloudUserId === 'function' ? (cloudUserId() || '') : '';
  const org = alsoJobOrg(sess);
  if (!uid || !org || !alsoOn(org)) return '';
  return [uid, org, sess.id, alsoPlaceKey(sess.site)].join('|');
}

// ---- the read --------------------------------------------------------------------------
function _alsoFresh(key, now) {
  if (!_also || _also.key !== key) return false;
  if (_also.busy) return true;
  return now - _also.at < (_also.none === 'nojob' ? ALSO_RETRY_MS : ALSO_KEEP_MS);
}
// Never a toast or a sheet: a line that can't be drawn simply isn't.
function _alsoCall(name, args) {
  return Promise.resolve().then(() => _bizClient()).then((c) => c.rpc(name, args)).then((r) => {
    if (!r || r.error) throw (r && r.error) || new Error('no answer');
    return { ok: true, data: r.data };
  }).catch((e) => {
    const msg = String((e && (e.message || e.details)) || '');
    const m = /patgo_also_([a-z_]+)/.exec(msg);
    return { ok: false, code: m ? m[1] : '', err: e };
  });
}
function alsoRead(sess) {
  const key = _alsoAsks(sess);
  if (!key || typeof _bizClient !== 'function') return Promise.resolve(false);
  if (typeof _bizOffline === 'function' && _bizOffline()) return Promise.resolve(false);
  const now = Date.now();
  if (_alsoFresh(key, now)) return Promise.resolve(false);
  const mine = { key, at: now, busy: true, data: null, none: '' };
  _also = mine;
  return _alsoCall('site_also', { o: key.split('|')[1], mine: String(sess.id) }).then((res) => {
    if (_also !== mine) return false;
    mine.busy = false;
    mine.at = Date.now();
    if (res.ok && res.data && typeof res.data === 'object') mine.data = _alsoClean(res.data);
    else mine.none = res.code || 'error';
    _alsoPaint(sess.id);
    return !!mine.data;
  });
}

// What came back, every value in its own shape (R64): anything else is dropped.
function _alsoClean(d) {
  const rows = (Array.isArray(d.rows) ? d.rows : []).filter(r => r && typeof r === 'object'
      && typeof r.u === 'string' && /^[0-9a-f-]{36}$/i.test(r.u) && typeof r.id === 'string' && r.id && r.id.length <= 120)
    .slice(0, 30).map(r => ({ u: r.u, id: r.id, who: _alsoTxt(r.who, 80) || 'Someone',
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')) ? r.date : '',
      items: Number.isInteger(r.items) && r.items > 0 ? r.items : 0, fails: Number.isInteger(r.fails) && r.fails > 0 ? r.fails : 0,
      locked: r.locked === true,
      assets: (Array.isArray(r.assets) ? r.assets : []).map(a => _alsoTxt(a, 40)).filter(Boolean).slice(0, 5000) }));
  const plans = (Array.isArray(d.plans) ? d.plans : []).filter(p => p && typeof p === 'object').slice(0, 30)
    .map(p => ({ who: _alsoTxt(p.who, 80) || 'Someone', on: /^\d{4}-\d{2}-\d{2}$/.test(String(p.on || '')) ? p.on : '' }));
  return { rows, plans };
}

// ---- the line --------------------------------------------------------------------------
// 5A: runs as the combined certificate writes them (combine.js), when it's there.
function alsoRuns(assets) {
  if (!assets.length) return [];
  if (typeof combineRuns === 'function') return combineRuns(assets.map(a => ({ assetNo: a })));
  return assets.slice();
}
// Asset numbers on my job that a teammate's job here has too (capitals and spacing aside).
function alsoClashes(sess, rows) {
  const mine = new Map();
  (Array.isArray(sess.items) ? sess.items : []).forEach(it => {
    const a = _alsoTxt(it && it.assetNo, 40);
    if (a) mine.set(a.toLowerCase(), a);
  });
  const out = [];
  rows.forEach(r => r.assets.forEach(a => {
    const k = a.toLowerCase();
    if (mine.has(k) && out.indexOf(mine.get(k)) === -1) out.push(mine.get(k));
  }));
  return out;
}
function _alsoRowHTML(r, i, today) {
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const runs = alsoRuns(r.assets);
  const shown = runs.slice(0, ALSO_RUNS_SHOWN).join(', ') + (runs.length > ALSO_RUNS_SHOWN ? `, and ${runs.length - ALSO_RUNS_SHOWN} more` : '');
  const when = r.date && r.date !== today ? ' · ' + formatDate(r.date) : '';
  return `<li class="also-row">
        <button class="also-who" data-action="also-open" data-arg="${i}" aria-label="Look at ${escapeHTML(r.who)}’s job">${escapeHTML(r.who)}</button><span class="also-counts">, ${pl(r.items, 'item')}${r.fails ? ` · <span class="fail-text">${pl(r.fails, 'fail')}</span>` : ''}${r.locked ? ' · locked' : ''}${escapeHTML(when)}</span>
        ${shown ? `<span class="also-runs muted">${escapeHTML(shown)}</span>` : ''}
      </li>`;
}
function _alsoBodyHTML(sess) {
  const d = _also && _also.data;
  if (!d || (!d.rows.length && !d.plans.length)) return '';
  const today = typeof todayISO === 'function' ? todayISO() : '';
  const plans = d.plans.map(p => `<li class="also-row also-plan"><span>${escapeHTML(p.who)}: planned, not started${p.on ? ' · ' + escapeHTML(formatDate(p.on)) : ''}</span></li>`).join('');
  const clash = alsoClashes(sess, d.rows);
  const clashHTML = clash.length
    ? `<span class="also-clash fail-text" id="also-clash">${icon('triangle-alert')} On a teammate’s job here too: ${escapeHTML(clash.slice(0, 8).join(', '))}${clash.length > 8 ? `, and ${clash.length - 8} more` : ''}</span>` : '';
  return `<span class="site-notes-head">${icon('map-pin')} Also here</span>
        <ul class="also-list">${d.rows.map((r, i) => _alsoRowHTML(r, i, today)).join('')}${plans}</ul>${clashHTML}
        <span class="site-notes-more">Tap a name to look at their job. Nothing is kept on this device.</span>`;
}
// The Overview's line (render-review.js). Always the box when this job could have one, so a
// read that lands has somewhere to go; empty (and hidden) until it has something to say.
function alsoOverviewHTML(sess) {
  const key = state.selectionMode ? '' : _alsoAsks(sess);
  if (!key) return '';
  alsoRead(sess);
  if (!_also || _also.key !== key) return '';   // nothing read and nothing asked (no signal): no box
  const body = _alsoBodyHTML(sess);
  return `<div class="site-notes-card site-notes-card-static also-card" id="also-line"${body ? '' : ' hidden'}>${body}</div>`;
}
function _alsoPaint(jobId) {
  if (state.view !== 'overview' || state.activeId !== jobId) return;
  const el = document.getElementById('also-line');
  const sess = (typeof activeSession === 'function') ? activeSession() : null;
  if (!el || !sess || sess.id !== jobId) return;
  const body = _alsoBodyHTML(sess);
  el.innerHTML = body;
  el.hidden = !body;
}

// ---- 2A: opening one -------------------------------------------------------------------
// The look-only sheet the office uses (settings-actions.js), read through site_also_job:
// nothing to correct, delete, certify or bring onto this phone, and no photos (3A).
function alsoOpen(i) {
  const sess = (typeof activeSession === 'function') ? activeSession() : null;
  const d = _also && _also.data;
  const r = d && sess && _also.key === _alsoAsks(sess) ? d.rows[Number(i)] : null;
  if (!r || typeof _cloudLookStart !== 'function') return;
  const parts = typeof splitSiteSnapshot === 'function' ? splitSiteSnapshot(sess.site) : { client: '', site: sess.site };
  const row = { key: 'also:' + r.u + '/' + r.id, user: r.u, id: r.id, title: parts.site || parts.client || 'Job',
    client: parts.site ? parts.client : '', date: r.date, mine: false, onPhone: false, photos: 0,
    locked: r.locked, who: { name: r.who }, also: { org: _also.key.split('|')[1], mine: String(sess.id) } };
  _cloudLookStart(row, row.also.org, 'also');
}
// The look's read, for settings-actions.js _cloudLookRead: the same answer shape as
// syncCloudJob — { ok, doc, org } or { offline | gone | error }.
function alsoReadJob(look) {
  const a = look && look.row && look.row.also;
  if (!a) return Promise.resolve({ ok: false, error: 'Couldn’t read this job.' });
  return _alsoCall('site_also_job', { o: a.org, mine: a.mine, holder: look.user, job: look.id }).then((res) => {
    if (res.ok && res.data && res.data.doc && typeof res.data.doc === 'object' && !Array.isArray(res.data.doc)) {
      return { ok: true, doc: res.data.doc, org: typeof res.data.org === 'string' ? res.data.org : '' };
    }
    if (res.code === 'gone' || res.code === 'nojob') return { ok: false, gone: true };
    if (res.code === 'off') return { ok: false, error: 'The business has switched off seeing teammates’ jobs.' };
    return { ok: false, error: (typeof syncErrorMessage === 'function' && !res.code) ? syncErrorMessage(res.err) : 'Couldn’t read this job.' };
  });
}
function alsoForget() { _also = null; }

// V188 (Peter, 21 Dec — "Also here" was slow on the second phone): a brand-new job is
// refused `nojob` until its first sync, and then waited ALSO_RETRY_MS. When a sync run
// has just sent the job whose line is waiting for exactly that, the hold is let go and
// it asks again at once — painting in place when it lands (no render: a sheet may be open).
function alsoJobsSent(ids) {
  if (!_also || _also.busy || _also.none !== 'nojob' || !Array.isArray(ids)) return false;
  const jobId = _also.key.split('|')[2];
  if (ids.map(String).indexOf(jobId) === -1) return false;
  _also = null;
  const sess = (typeof activeSession === 'function') ? activeSession() : null;
  if (state.view === 'overview' && sess && String(sess.id) === jobId) alsoRead(sess);
  return true;
}
