/*!
 * PATGo PWA
 * v22 (June 2026) · V98 site notes · V188 contacts, Regular customer · V189 names merged in · V200 no certificate needed
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== PATGo PWA — v22 — Clients & Sites ==============
// Clients & Sites (v19): data model + Settings -> Clients page actions.

// ---------- v19: Clients & Sites ----------
//
// Two flat arrays in a parent/child relationship. A client has a name; a site
// belongs to one client (by clientId) and has a name. These drive the New
// Session pickers and the Settings → Clients page. They are NEVER the source of
// truth for what a session records — each session keeps its own `site` text
// snapshot — so editing/deleting here can't corrupt saved work.

// Defensive loaders: any non-array or malformed entry collapses to a clean list,
// mirroring the SQP/Multi Pick approach so a corrupt key can't wedge the app.
function loadClients() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(CLIENTS_KEY) || 'null'); } catch {}
  if (!Array.isArray(raw)) return [];
  return raw
    .map(c => withPlaceLinks(withPlaceDetails({   // V188: the contact rides along (absent when empty)
      id: String(c && c.id || ''),
      name: String(c && c.name || '').trim(),
      // v43: cloud prep. Passthrough fields for future sync (userId for ownership,
      // lastModified timestamp). Defensive — old clients without these fields are fine.
      userId: (c && typeof c.userId === 'string') ? c.userId : null,
      lastModified: (c && typeof c.lastModified === 'string') ? c.lastModified : null
    }, c, false), c))   // V189: + aka / apart
    .filter(c => c.id && c.name);
}

function loadSites() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(SITES_KEY) || 'null'); } catch {}
  if (!Array.isArray(raw)) return [];
  // v26 (Q2=A): a site may now have an EMPTY clientId — an "Unassigned" site
  // not yet attached to a client. Previously such sites were dropped here; now
  // we keep them (clientId coerced to '') and surface them in an Unassigned
  // group on the Clients page, where they can be assigned to a client later.
  return raw
    .map(s => withPlaceLinks(withPlaceDetails(withSiteNotes({   // V188: contact, Regular, period
      id: String(s && s.id || ''),
      clientId: String(s && s.clientId || ''),
      name: String(s && s.name || '').trim(),
      // v43: cloud prep. Passthrough fields for future sync.
      userId: (s && typeof s.userId === 'string') ? s.userId : null,
      lastModified: (s && typeof s.lastModified === 'string') ? s.lastModified : null
    }, s && s.notes), s, true), s))   // V189: + aka / apart
    .filter(s => s.id && s.name);   // clientId no longer required
}

// ---------- V98: site notes ----------
// Door codes, difficult locations, reminders — kept on the SITE, shown in every
// job at that site, never copied into a job (O6) and never printed (4A).
// One normaliser for every way in: typing, load(), restore, the sync projection.
// ⚠ The key is ABSENT when the notes are empty (withSiteNotes deletes it), so a
// site without notes stays byte-for-byte its V97 self everywhere — the synced
// row's fingerprint included (sync rule 36). Never store `notes: ''`.
function normaliseSiteNotes(v) {
  if (typeof v !== 'string') return '';
  return v.replace(/\r\n?/g, '\n').trim().slice(0, SITE_NOTES_MAX).trim();
}

// Sets (or removes) the notes on a site object and returns it.
function withSiteNotes(site, raw) {
  if (!site) return site;
  const n = normaliseSiteNotes(raw);
  if (n) site.notes = n; else delete site.notes;
  return site;
}

function siteNotesOf(site) {
  return (site && typeof site.notes === 'string') ? site.notes : '';
}

// The saved site a job belongs to, or null. The job's site link first (set when
// the job was started, and re-set when Session settings changes the site — V98);
// then, for jobs without one (older jobs, CSV imports, a stale link), the site
// part of the job's own site text. Never creates anything.
// V176: a job of a business whose shared list is on looks there first (places.js,
// optional); a site that isn't on it still finds the person's own notes.
function siteForSession(sess) {
  if (!sess) return null;
  const shared = (typeof placesSiteForJob === 'function') ? placesSiteForJob(sess) : null;
  if (shared) return shared;
  const linked = sess.siteId ? siteById(sess.siteId) : null;
  if (linked) return linked;
  const parts = splitSiteSnapshot(sess.site);
  return siteForNames(parts.client, parts.site) || siteMovedFor(state.sites || [], parts.client, parts.site);   // V217
}

// The saved site for a typed client + site pair, resolved exactly as starting
// a job resolves it (startSession) — but read-only. Client only → no site.
function siteForNames(clientName, siteName) {
  const c = String(clientName || '').trim();
  const s = String(siteName || '').trim();
  if (!s) return null;
  if (c) {
    const client = findClientByName(c);
    return client ? findSiteByName(client.id, s) : null;
  }
  return findOrphanSiteByName(s);
}

// ---------- V188: contacts, Repeat site, the retest period ----------
// (V191: "Regular customer" is "Repeat site" on screen — Peter, 21 Dec. The stored name, `regular`, stays.)
// Round R97 (Peter, 21 Dec): 11A a contact name, phone and email on a client,
// and a site contact on a site — all optional; 12A a "Regular customer" tick
// on a site, 13A with its own retest period (1–120 months). Kept on the record:
//   contactName, contactPhone, contactEmail   — client and site
//   regular: true, every: N                    — site only; `every` only when Regular
// ⚠ Like V98's notes, every key is ABSENT when empty (withPlaceDetails deletes
// it), so a record without details stays byte-for-byte its V187 self — the
// synced row's fingerprint included (sync rule 36). Never store '' or false.
// ⚠ One cleaner for every way in (typing, load, restore, the sync projection,
// the shared list), matched to the database's _place_contact (V188 SQL): what
// one phone keeps, the cloud accepts. The shared list (places.js) uses the
// same short names in its rows: cn cp ce r e.
const PLACE_DETAIL_KEYS = [['cn', 'contactName'], ['cp', 'contactPhone'], ['ce', 'contactEmail']];

// A contact field cleaned; null = not acceptable (the cloud would refuse it).
//   'n' name (80), 'p' phone (40: digits, spaces and + ( ) - . only), 'm' email (120, one @).
function cleanContact(kind, v) {
  const t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  if (kind === 'n') return t.length <= CONTACT_NAME_MAX ? t : null;
  if (kind === 'p') return (t.length <= CONTACT_PHONE_MAX && /^[0-9 +().-]*$/.test(t)) ? t : null;
  if (kind === 'm') return (t.length <= CONTACT_EMAIL_MAX && (t === '' || /^[^@ ]+@[^@ ]+$/.test(t))) ? t : null;
  return null;
}

// A retest period in months, or 0 for none.
function cleanEvery(v) {
  const n = Number(v);
  return (Number.isInteger(n) && n >= 1 && n <= 120) ? n : 0;
}

// Sets (or removes) the details on a client or site object from `src` (any shape
// with the long names) and returns it. Anything not acceptable is left off — a
// corrupt store or backup collapses to "no details", never to bad data.
function withPlaceDetails(rec, src, isSite) {
  if (!rec) return rec;
  const s = (src && typeof src === 'object') ? src : {};
  [['n', 'contactName'], ['p', 'contactPhone'], ['m', 'contactEmail']].forEach(([k, key]) => {
    const v = typeof s[key] === 'string' ? cleanContact(k, s[key]) : null;   // only text is a contact (R64)
    if (v) rec[key] = v; else delete rec[key];
  });
  const every = cleanEvery(s.every);
  if (isSite && s.regular === true) {
    rec.regular = true;
    if (every) rec.every = every; else delete rec.every;
  } else { delete rec.regular; delete rec.every; }
  const cert = cleanCertNeed(s.certNeed, isSite);   // V200
  if (cert) rec.certNeed = cert; else delete rec.certNeed;
  return rec;
}

// The details as the forms hold them: { cn, cp, ce, r, e } ('' / false / 0 when unset).
function placeDetailsOf(rec) {
  const r = rec || {};
  const x = cleanCertNeed(r.certNeed, true);   // V200: only when it says something
  return Object.assign({ cn: r.contactName || '', cp: r.contactPhone || '', ce: r.contactEmail || '',
           r: r.regular === true, e: r.regular === true ? cleanEvery(r.every) : 0 }, x ? { x } : {});
}
function placeDetailsLong(d) {
  return { contactName: d.cn, contactPhone: d.cp, contactEmail: d.ce, regular: d.r === true, every: d.e, certNeed: d.x };
}

// ---------- V200: jobs that don't need a certificate ----------
// Round R106 (Peter, 24 Dec: 1A 2A 3A 4A 5A 6B). `certNeed` on a client ('no'), a site
// ('no', or 'yes' against its client) and a job ('no' / 'yes'); ABSENT when nothing is said
// (rule 36). 1A nothing is written into the jobs at a place: the answer is worked out here,
// each time it is asked for — the job's own, else its site's, else its client's, else needed.
// Somebody who doesn't make PDF reports at all has no job needing a certificate.
// ⚠ The database's today_counts repeats this rule (supabase/v200-no-certificate.sql) and
// retest_due's way of finding a job's site. Change both.
function cleanCertNeed(v, yesToo) { return v === 'no' || (v === 'yes' && yesToo) ? v : ''; }

// PDF reports switched off, for the business a job is of? Only where this device holds that
// business's settings: its own person's, or the main business's Owner or Office (V170).
// V217: for a business whose settings it doesn't hold (a Team leader's, or one that isn't the
// main one) the cloud says, by the rule Today counts by (sign.js); before, this device's own
// settings answered for it.
function certReportsOff(org) {
  const m = typeof businessCertModeOrg === 'function' && typeof businessDefault === 'function'
    ? businessCertModeOrg(org || ((businessDefault() || {}).id || '')) : null;
  if (m && m.kind === 'cloud') {
    const b = businessDefault();
    if (!(b && b.id === m.org && (b.role === 'owner' || b.role === 'office'))) return typeof signCertsOff === 'function' && signCertsOff(m.org);
  }
  if (state.reportSettings && state.reportSettings.enabled === true) return false;
  return !(m && m.kind === 'refuse');
}

// (x) → { need, none, own, place, off }: does this job need a certificate; if not, `none` is
// 'said' (by it, or by its site or client) or 'off' (nobody makes them here, so nothing is said
// about it on screen); what it says itself, and what its place says ('' nothing). `x` is a job, or a cloud list's row with `org`.
// One finder for a whole list: each business's places are looked through once.
function certNeedFinder() {
  const by = new Map();
  const load = (org) => {
    const v = typeof placesOf === 'function' && org ? placesOf(org) : null;
    let clients = [], sites = [];
    if (v && v.on) { clients = v.clients; sites = v.sites; }
    else {   // no shared list: the owner's own, which is only this person's when they are the owner
      const b = org && typeof businessList === 'function' ? businessList().find(q => q.id === org) : null;
      if (!b || b.role === 'owner') { clients = state.clients || []; sites = state.sites || []; }
    }
    const m = { any: clients.concat(sites).some(p => p.certNeed), off: certReportsOff(org), c: new Map(), s: new Map(), cn: new Map(), sn: new Map(), moved: sites.filter(s => Array.isArray(s.under)) };
    if (!m.any) return m;
    const name = (map, pre, p) => { map.set(pre + placeNameKey(p.name), p); };
    const aka = (map, pre, p) => { (p.aka || []).forEach(k => { if (!map.has(pre + k)) map.set(pre + k, p); }); };
    clients.forEach(c => { m.c.set(c.id, c); name(m.cn, '', c); }); clients.forEach(c => aka(m.cn, '', c));
    sites.forEach(s => { m.s.set(s.id, s); name(m.sn, (s.clientId || '') + '\n', s); }); sites.forEach(s => aka(m.sn, (s.clientId || '') + '\n', s));
    return m;
  };
  return (x) => {
    const j = x || {};
    let org = j.org || j.businessId || '';
    if (!org && typeof businessDefault === 'function') org = (businessDefault() || {}).id || '';
    if (!by.has(org)) by.set(org, load(org));
    const m = by.get(org), own = cleanCertNeed(j.certNeed, true);
    let place = '';
    if (m.any) {
      const q = splitSiteSnapshot(j.site), ck = placeNameKey(q.client), sk = placeNameKey(q.site);
      const c = ck ? m.cn.get(ck) : null;
      const s = m.s.get(j.siteId) || (sk && (!ck || c) ? m.sn.get((c ? c.id : '') + '\n' + sk) : null)
        || (m.moved.length ? siteMovedFor(m.moved, q.client, q.site) : null);   // V217
      const up = s ? m.c.get(s.clientId) : (m.c.get(j.clientId) || m.cn.get(ck || sk));
      place = cleanCertNeed(s && s.certNeed, true) || cleanCertNeed(up && up.certNeed) || '';
    }
    const said = own || place, need = (said || (m.off ? 'no' : 'yes')) !== 'no';
    return { need, none: need ? '' : said ? 'said' : 'off', own, place, off: m.off };
  };
}
// What to keep on a job so that it needs a certificate, or doesn't: nothing when its place
// says the same, so the job goes on following its place.
function certNeedToKeep(x, needed) {
  const a = certNeedFinder()(Object.assign({}, x, { certNeed: '' }));
  return (a.place || 'yes') === (needed ? 'yes' : 'no') ? '' : (needed ? 'yes' : 'no');
}

// ---------- V189: names merged in, and places kept apart ----------
// Round R98 (Peter, 21 Dec): 2A a merge never writes into a job — the name merged
// away is kept on the record that stays (`aka`, as compared: placeNameKey), so a job
// that still says the old name, a New job typed with it, and Rebuild all find the
// record that stayed. 25A "Keep apart" (`apart`: record ids) is never suggested again.
// The database does the same for a business's list (business_places aka / apart).
// ⚠ Both keys ABSENT when empty (rule 36), like notes and the details: a record that
// was never merged stays byte-for-byte its V188 self. Never store [] here.
// ⚠ Kept apart from withPlaceDetails on purpose: the forms rebuild the details from
// what was typed, and must never drop these.
const PLACE_AKA_MAX = 40, PLACE_APART_MAX = 200;
function placeNameKey(v) {   // as the database's _place_key: spacing and capitals aside
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, 120).trim().toLowerCase();
}
function withPlaceLinks(rec, src) {
  if (!rec) return rec;
  const s = (src && typeof src === 'object') ? src : {};
  const own = placeNameKey(rec.name);
  const aka = [], apart = [];
  (Array.isArray(s.aka) ? s.aka : []).forEach(v => {
    const k = typeof v === 'string' ? placeNameKey(v) : '';
    if (k && k !== own && aka.indexOf(k) === -1 && aka.length < PLACE_AKA_MAX) aka.push(k);
  });
  (Array.isArray(s.apart) ? s.apart : []).forEach(v => {
    const id = typeof v === 'string' ? v.trim().slice(0, 80) : '';
    if (id && id !== rec.id && apart.indexOf(id) === -1 && apart.length < PLACE_APART_MAX) apart.push(id);
  });
  // V217: the clients a site was under before it was moved, as compared ('' = it had none). Kept
  // as they are by a caller that doesn't name them. ABSENT when there are none, like the others.
  const under = [];
  ('under' in s ? (Array.isArray(s.under) ? s.under : []) : (Array.isArray(rec.under) ? rec.under : [])).forEach(v => {
    if (typeof v !== 'string') return;
    const k = placeNameKey(v);
    if (under.indexOf(k) === -1 && under.length < PLACE_AKA_MAX) under.push(k);
  });
  if (aka.length) rec.aka = aka.sort(); else delete rec.aka;
  if (under.length) rec.under = under.sort(); else delete rec.under;
  if (apart.length) rec.apart = apart; else delete rec.apart;
  return rec;
}
// V206: a new name, with the old one kept as a name it was known by, exactly as a merge keeps
// one. A job is never rewritten, so without this a client's earlier jobs stopped being its own
// and its sites dropped off Retests. The database's place_edit does the same for a business's list.
function placeRenamed(rec, name) {
  const was = placeNameKey(rec.name);
  rec.name = name;
  return withPlaceLinks(rec, { aka: [was].concat(rec.aka || []), apart: rec.apart });
}
// V217: a site to another client ('' = none), with every name its old client went by kept behind
// it: a job is never rewritten, so an older one still says "Old client — Site". The database's
// place_edit does the same for a business's list. ⚠ Asks for the old client, so before it goes.
function placeMoved(site, clientId) {
  const was = site.clientId ? clientById(site.clientId) : null, now = clientId ? clientById(clientId) : null;
  const names = (c) => c ? [placeNameKey(c.name)].concat(c.aka || []) : [''];
  const under = (site.under || []).concat(site.clientId && !was ? [] : names(was)), here = names(now);
  site.clientId = clientId || '';
  return withPlaceLinks(site, { aka: site.aka, apart: site.apart, under: under.filter(k => here.indexOf(k) === -1) });
}
// The site a job means by a client it was under before. ⚠ Only for finding a job's site, and only
// when its names find none: a new job typed that way is somewhere new.
function siteMovedFor(sites, clientName, siteName) {
  const c = placeNameKey(clientName), s = placeNameKey(siteName);
  return s ? placeFindNamed(sites.filter(x => Array.isArray(x.under) && x.under.indexOf(c) !== -1), s) : null;
}
// Is this the record for that name — its own, or one merged into it?
function placeNamed(rec, key) {
  return !!rec && !!key && (placeNameKey(rec.name) === key || (Array.isArray(rec.aka) && rec.aka.indexOf(key) !== -1));
}
// Its own name before a merged one: "Acme" finds Acme even when another took "acme" in.
function placeFindNamed(list, key) {
  if (!key) return null;
  return list.find(x => placeNameKey(x.name) === key) || list.find(x => placeNamed(x, key)) || null;
}

// What's wrong with a form's details, in words, or ''. Said before anything is saved.
function placeDetailsProblem(d) {
  if (!d) return '';
  if (cleanContact('n', d.cn) === null) return `Contact name: ${CONTACT_NAME_MAX} letters at most`;
  if (cleanContact('p', d.cp) === null) return 'Phone: numbers, spaces and + ( ) - only';
  if (cleanContact('m', d.ce) === null) return 'Email: that doesn’t look like an email address';
  return '';
}

// One line for a list row: "Jo Patel · 0115 496 0123", or ''.
function placeContactLine(rec) {
  const d = placeDetailsOf(rec);
  return [d.cn, d.cp || d.ce].filter(Boolean).join(' · ');
}

// The retest periods offered. A period already set that isn't one of these is offered too.
const PLACE_EVERY_CHOICES = [1, 2, 3, 4, 6, 12, 18, 24, 36, 48, 60];

// The details part of an add / edit sheet, the same on your own list and a business's.
//   d      the draft { cn, cp, ce, r, e }
//   site   a site (contact, Regular, period) or a client (contact only)
//   regular may the Regular tick and period be changed here (V188 26A: not an Engineer's)
function placeDetailsFormHTML(d, site, regular, loose) {
  const x = d || { cn: '', cp: '', ce: '', r: false, e: 0 };
  const who = site ? 'Site contact' : 'Contact';
  const choices = PLACE_EVERY_CHOICES.indexOf(x.e) === -1 && x.e ? PLACE_EVERY_CHOICES.concat([x.e]).sort((a, b) => a - b) : PLACE_EVERY_CHOICES;
  const every = x.e || (typeof defaultRetestMonths === 'function' ? defaultRetestMonths() : 12);
  return `
        <fieldset class="place-details" id="place-details">
          <legend class="label">${who} <span class="hint">(optional)</span></legend>
          <label class="label place-detail-label" for="pd-cn">Name</label>
          <input class="input" id="pd-cn" data-input-action="pd-cn" maxlength="${CONTACT_NAME_MAX}" value="${escapeHTML(x.cn)}" autocomplete="off" placeholder="${site ? 'e.g. Reception, caretaker' : 'e.g. Jo Patel, practice manager'}">
          <label class="label place-detail-label" for="pd-cp">Phone</label>
          <input class="input" id="pd-cp" type="tel" inputmode="tel" data-input-action="pd-cp" maxlength="${CONTACT_PHONE_MAX}" value="${escapeHTML(x.cp)}" autocomplete="off">
          <label class="label place-detail-label" for="pd-ce">Email</label>
          <input class="input" id="pd-ce" type="email" inputmode="email" data-input-action="pd-ce" maxlength="${CONTACT_EMAIL_MAX}" value="${escapeHTML(x.ce)}" autocomplete="off" autocapitalize="off">
        </fieldset>
        ${site && regular ? `
        <div class="place-regular">
          <div class="toggle-row">
            <div class="toggle-row-text"><div class="toggle-row-title">Repeat site</div>
            <div class="toggle-row-sub">Stays on the retest list until someone decides</div></div>
            <label class="toggle-switch">
              <input type="checkbox" id="pd-r" aria-label="Repeat site" data-change-action="pd-r"${x.r ? ' checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
          <div id="pd-e-wrap"${x.r ? '' : ' hidden'}>
          <label class="label place-detail-label" for="pd-e">Retest every</label>
          <select class="input" id="pd-e" data-change-action="pd-e">
            ${choices.map(n => `<option value="${n}"${n === every ? ' selected' : ''}>${n} month${n === 1 ? '' : 's'}</option>`).join('')}
          </select>
          </div>
        </div>` : ''}
        ${site && !regular && x.r ? `<p class="muted place-regular-said">Repeat site · every ${x.e || every} months</p>` : ''}${placeCertFormHTML(x, site, regular, loose)}`;
}

// V200: does a certificate go with the jobs here? A client: a switch. A site: as its client,
// or its own answer (`loose`: a site with no client, so there is nobody to follow).
function placeCertFormHTML(x, site, may, loose) {
  if (!may) return x.x === 'no' ? `<p class="muted place-regular-said">Jobs here don’t need a certificate</p>` : '';
  if (!site) return `
        <div class="place-regular"><div class="toggle-row">
            <div class="toggle-row-text"><div class="toggle-row-title">No certificates</div>
            <div class="toggle-row-sub">This client’s jobs don’t need one. A site or a job can still say it does.</div></div>
            <label class="toggle-switch"><input type="checkbox" id="pd-x" aria-label="No certificates" data-change-action="pd-x-client"${x.x === 'no' ? ' checked' : ''}><span class="toggle-slider"></span></label>
        </div></div>`;
  const opt = (v, w) => `<option value="${v}"${(x.x || '') === v ? ' selected' : ''}>${w}</option>`;
  return `
        <label class="label place-detail-label" for="pd-x">Certificates</label>
        <select class="input" id="pd-x" data-change-action="pd-x">${opt('', loose ? 'Needed' : 'Same as the client')}${loose && x.x !== 'yes' ? '' : opt('yes', 'Needed')}${opt('no', 'Not needed')}</select>`;
}

// A site row's "Regular" chip (both lists), or ''.
function placeRegularChipHTML(site) {
  const d = placeDetailsOf(site);
  return d.r ? `<span class="place-regular-chip" title="Repeat site${d.e ? ' · every ' + d.e + ' months' : ''}">Repeat</span>` : '';
}

// V200: said in both lists.
function placeCertWords(rec) { return rec && rec.certNeed === 'no' ? 'No certificates' : rec && rec.certNeed === 'yes' ? 'Certificates needed' : ''; }

// The open sheet's details draft: your own client or site sheet, else the shared list's.
function placeDetailsDraft() {
  const cp = state.clientsPage || {};
  if (cp.clientDialog && cp.clientDialog.mode) return cp.clientDialog.det || (cp.clientDialog.det = placeDetailsOf(null));
  if (cp.siteDialog && cp.siteDialog.mode) return cp.siteDialog.det || (cp.siteDialog.det = placeDetailsOf(null));
  const pd = (typeof _placesUI === 'function') ? _placesUI().dialog : null;
  if (pd) return pd.det || (pd.det = placeDetailsOf(null));
  return null;
}

// Typing into the sheet. ⚠ Never a render (the no-render rule): the sheet scrolls, and a
// repaint would take it back to the top and drop the keyboard. The Regular tick shows or
// hides the period in place; the period starts at what the select already shows.
function placeDetailSet(key, v) {
  const d = placeDetailsDraft();
  if (!d || ['cn', 'cp', 'ce', 'r', 'e', 'x'].indexOf(key) === -1) return;
  if (key === 'x') { const x = cleanCertNeed(v, true); if (x) d.x = x; else delete d.x; return; }   // V200
  if (key === 'r') {
    d.r = v === true;
    const sel = document.getElementById('pd-e'), wrap = document.getElementById('pd-e-wrap');
    if (d.r && !d.e) d.e = cleanEvery(sel && sel.value) || (typeof defaultRetestMonths === 'function' ? defaultRetestMonths() : 12);
    if (!d.r) d.e = 0;
    if (wrap) wrap.hidden = !d.r;
    return;
  }
  if (key === 'e') { d.e = cleanEvery(v); return; }
  d[key] = String(v == null ? '' : v);
}

// Write a site's notes from the Overview sheet. Returns true if they changed.
// Saving is the caller's (one save, then render).
function setSiteNotes(siteId, text) {
  const site = siteById(siteId);
  if (!site) return false;
  const before = siteNotesOf(site);
  withSiteNotes(site, text);
  return siteNotesOf(site) !== before;
}

// First-V19 seed. Each distinct existing session `site` string becomes a client
// with a single same-named site. Case-insensitive dedupe on the client name.
// Only writes if it actually creates something. No-op when there are no
// sessions or no usable site strings.
function seedClientsSitesFromSessions() {
  const seen = new Map();   // lowercased name -> client id
  const now = new Date().toISOString();
  let added = false;
  state.sessions.forEach(sess => {
    if (typeof placesOrgForJob === 'function' && placesOrgForJob(sess)) return;   // V176: that business's list has it
    const raw = String(sess && sess.site || '').trim();
    if (!raw) return;
    const key = raw.toLowerCase();
    if (seen.has(key)) return;
    const clientId = 'client_' + newId();
    // v43: add userId (null for now, set when synced) and lastModified timestamp
    state.clients.push({ id: clientId, name: raw, userId: null, lastModified: now });
    state.sites.push({ id: 'site_' + newId(), clientId, name: raw, userId: null, lastModified: now });
    seen.set(key, clientId);
    added = true;
  });
  if (added) save();
}

// Lookups + derived lists.
function clientById(id) { return state.clients.find(c => c.id === id) || null; }
function siteById(id) { return state.sites.find(s => s.id === id) || null; }
// v56: resolve a human client name for a session, for the retest reminders list.
// Prefers the structured clientId ref; returns '' when there's no distinct client
// (the caller then just shows the site/name). Defensive — sessions predating the
// structured refs simply have no clientId and return ''.
function clientNameForSession(sess) {
  if (!sess || !sess.clientId) return '';
  const c = clientById(sess.clientId);
  if (c) return c.name;
  return (typeof placesClientName === 'function') ? placesClientName(sess) : '';   // V176
}
function sitesForClient(clientId) {
  return state.sites
    .filter(s => s.clientId === clientId)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}
function sortedClients() {
  return state.clients
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

// v26 (Q2=A): sites with no client. Surfaced in an "Unassigned" group at the
// bottom of the Clients page, where each can be assigned to a client later.
function unassignedSites() {
  return state.sites
    .filter(s => !s.clientId)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

// v26: find an orphan (clientless) site by name, case-insensitive.
// V189: spacing and capitals aside (25A), and a name merged in counts (2A).
function findOrphanSiteByName(name) {
  return placeFindNamed(state.sites.filter(s => !s.clientId), placeNameKey(name));
}

// v26: ensure an orphan site exists (no client attached). Returns the existing
// orphan if one with that name already exists. Mutates state but does NOT
// save()/render() — caller decides. Used by the New Session "site, no client"
// path (Q1=A) and by CSV import of a site-only row (Q6=A).
function ensureOrphanSite(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  const existing = findOrphanSiteByName(trimmed);
  if (existing) return existing;
  const site = { id: 'site_' + newId(), clientId: '', name: trimmed };
  state.sites.push(site);
  return site;
}

// Find an existing client by name (case-insensitive), or null.
// V189: spacing and capitals aside (25A), and a name merged in counts (2A).
function findClientByName(name) {
  return placeFindNamed(state.clients, placeNameKey(name));
}
// Find an existing site by name within a client (case-insensitive), or null.
function findSiteByName(clientId, name) {
  if (!clientId) return null;
  return placeFindNamed(state.sites.filter(s => s.clientId === clientId), placeNameKey(name));
}

// Add helpers — return the existing record if the name already exists (so the
// New Session form's "save what I typed" path never creates duplicates). These
// mutate state but DO NOT save() or render() — the caller decides when.
function ensureClient(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  const existing = findClientByName(trimmed);
  if (existing) return existing;
  const client = { id: 'client_' + newId(), name: trimmed };
  state.clients.push(client);
  return client;
}
function ensureSite(clientId, name) {
  const trimmed = String(name || '').trim();
  if (!trimmed || !clientId) return null;
  const existing = findSiteByName(clientId, trimmed);
  if (existing) return existing;
  const site = { id: 'site_' + newId(), clientId, name: trimmed };
  state.sites.push(site);
  return site;
}

// V176: the client and site links for a job being made — by New job, Move to a new
// job, Duplicate and an import. The business's shared list when it is on (4A:
// anything new goes there, 1A), else the person's own, exactly as before:
//   • client + site → client created, site created under it
//   • client only   → client created, no site (a site can be added later)
//   • site only     → orphan site with no client (the Unassigned group)
function jobPlaceRefs(businessId, clientName, siteName) {
  const org = (typeof placesOrgOf === 'function') ? placesOrgOf(businessId) : '';
  if (org) return placesLearn(org, clientName, siteName);
  let clientRec = null, siteRec = null;
  if (clientName && siteName) {
    clientRec = ensureClient(clientName);
    if (clientRec) siteRec = ensureSite(clientRec.id, siteName);
  } else if (clientName) {
    clientRec = ensureClient(clientName);
  } else if (siteName) {
    siteRec = ensureOrphanSite(siteName);
  }
  return { clientId: clientRec ? clientRec.id : '', siteId: siteRec ? siteRec.id : '' };
}

// v20: Non-destructive rebuild of the Clients/Sites lists from every session's
// stored `site` snapshot. Unlike seedClientsSitesFromSessions() (which only
// runs once, on a totally empty install), this is a user-triggered action that
// ADDS any client/site found in the sessions that isn't already in the lists —
// without touching, renaming, or deleting anything already there. It catches
// sites that arrived via CSV import after the one-shot seed.
//
// Parsing: V19+ snapshots are "Client — Site" (em dash). We split on that to
// recover the two parts. Older/plain snapshots (no dash) are treated as a
// site-only entry, mirroring how such sessions display — added under a client
// of the same name so the pair is self-consistent (same shape the seed makes).
// Idempotent: ensureClient/ensureSite return existing records, so running it
// repeatedly never duplicates. Returns the count of new records added.
function rebuildClientsFromSessions() {
  let added = 0;
  state.sessions.forEach(sess => {
    if (typeof placesOrgForJob === 'function' && placesOrgForJob(sess)) return;   // V176: that business's list has it
    const snap = String(sess && sess.site || '').trim();
    if (!snap) return;
    let clientName, siteName;
    const dash = snap.indexOf(' — ');
    if (dash !== -1) {
      clientName = snap.slice(0, dash).trim();
      siteName = snap.slice(dash + 3).trim();
    } else {
      // Plain snapshot: client and site take the same name (seed convention).
      clientName = snap;
      siteName = snap;
    }
    if (!clientName) clientName = siteName;
    if (!siteName) siteName = clientName;
    const hadClient = !!findClientByName(clientName);
    const client = ensureClient(clientName);
    if (!client) return;
    if (!hadClient) added++;
    const hadSite = !!findSiteByName(client.id, siteName);
    ensureSite(client.id, siteName);
    if (!hadSite) added++;
  });
  if (added) save();
  return added;
}
// Falls back gracefully: both → "Client — Site"; one → that one; neither → ''.
// The em dash matches the placeholder style used elsewhere in the app.
function composeSiteSnapshot(clientName, siteName) {
  const c = String(clientName || '').trim();
  const s = String(siteName || '').trim();
  if (c && s) return `${c} — ${s}`;
  return c || s || '';
}

// v26 (Q5=A): split a stored `site` snapshot back into { client, site } for the
// CSV column split. A "Client — Site" snapshot (em dash) splits into its two
// parts. A plain snapshot (no dash) is treated as SITE-ONLY — site gets the
// text, client is left blank — matching how a site-only session (Q1=A) is now
// represented. This is display/export-only; it never mutates the session.
function splitSiteSnapshot(snapshot) {
  const snap = String(snapshot || '').trim();
  if (!snap) return { client: '', site: '' };
  const dash = snap.indexOf(' — ');
  if (dash !== -1) {
    return {
      client: snap.slice(0, dash).trim(),
      site: snap.slice(dash + 3).trim()
    };
  }
  return { client: '', site: snap };
}

// V207 (c26): where the page is, in the words on this screen: the office menu's own line, else the
// Settings group.
function clientsPath() {
  return typeof officeWide === 'function' && officeWide() ? 'Clients & Sites' : 'Settings → Clients & Retests';
}

// ----- Settings → Clients page actions -----
// All confirm-on-destructive, save() + render() at the end. Deleting a client
// also deletes its sites (after a count-aware confirm). None of this touches any
// session's stored `site` snapshot.

function addClientFromDialog() {
  const name = state.clientsPage.clientDialog.name.trim();
  if (!name) return;
  if (findClientByName(name)) {
    showToast('A client with that name already exists');
    return;
  }
  const det = state.clientsPage.clientDialog.det;   // V188: checked before anything is made
  const bad = placeDetailsProblem(det);
  if (bad) { showToast(bad); return; }
  const client = ensureClient(name);
  if (client && det) withPlaceDetails(client, placeDetailsLong(det), false);
  state.clientsPage.clientDialog = { mode: null, name: '', editingId: null };
  if (client) state.clientsPage.expandedClientId = client.id;
  save();
  render();
}

function renameClientFromDialog() {
  const { editingId, name } = state.clientsPage.clientDialog;
  const trimmed = name.trim();
  const client = clientById(editingId);
  if (!client || !trimmed) return;
  const clash = findClientByName(trimmed);
  if (clash && clash.id !== client.id) {
    showToast('A client with that name already exists');
    return;
  }
  // V188: the sheet edits the contact too. Absent (an older caller) = unchanged.
  const det = state.clientsPage.clientDialog.det;
  const bad = placeDetailsProblem(det);
  if (bad) { showToast(bad); return; }
  placeRenamed(client, trimmed);
  if (det) withPlaceDetails(client, placeDetailsLong(det), false);
  state.clientsPage.clientDialog = { mode: null, name: '', editingId: null };
  save();
  render();
}

function deleteClient(clientId) {
  const client = clientById(clientId);
  if (!client) return;
  const childSites = sitesForClient(clientId);
  const msg = childSites.length
    ? `Delete "${client.name}" and its ${childSites.length} site${childSites.length === 1 ? '' : 's'}? This only removes them from your client list — jobs you've already created keep their site name.`
    : `Delete "${client.name}"? This only removes it from your client list — jobs you've already created keep their site name.`;
  openConfirmSheet({
    title: 'Delete client?',
    message: msg,
    confirmLabel: 'Delete',
    onConfirm: () => {
      // v78: ledger BEFORE the filters (cross-cutting rule 5). Child site ids
      // are read from state here rather than from `childSites` captured when the
      // sheet opened, so a site added while the sheet was up is not missed.
      recordTombstone('client', clientId);
      state.sites.forEach(s => { if (s.clientId === clientId) recordTombstone('site', s.id); });
      state.clients = state.clients.filter(c => c.id !== clientId);
      state.sites = state.sites.filter(s => s.clientId !== clientId);
      if (state.clientsPage.expandedClientId === clientId) {
        state.clientsPage.expandedClientId = null;
      }
      save();
      render();
    }
  });
}

function addSiteFromDialog() {
  const { clientId, name } = state.clientsPage.siteDialog;
  const trimmed = name.trim();
  if (!clientId || !trimmed) return;
  if (findSiteByName(clientId, trimmed)) {
    showToast('That client already has a site with that name');
    return;
  }
  const det = state.clientsPage.siteDialog.det;   // V188: checked before anything is made
  const bad = placeDetailsProblem(det);
  if (bad) { showToast(bad); return; }
  const added = ensureSite(clientId, trimmed);
  withSiteNotes(added, state.clientsPage.siteDialog.notes);   // V98
  if (added && det) withPlaceDetails(added, placeDetailsLong(det), true);
  state.clientsPage.siteDialog = { mode: null, name: '', editingId: null, clientId: null };
  state.clientsPage.expandedClientId = clientId;
  save();
  render();
}

function renameSiteFromDialog() {
  const { editingId, name } = state.clientsPage.siteDialog;
  const trimmed = name.trim();
  const site = siteById(editingId);
  if (!site || !trimmed) return;
  const clash = findSiteByName(site.clientId, trimmed);
  if (clash && clash.id !== site.id) {
    showToast('That client already has a site with that name');
    return;
  }
  const det = state.clientsPage.siteDialog.det;   // V188: contact, Regular, period
  const bad = placeDetailsProblem(det);
  if (bad) { showToast(bad); return; }
  placeRenamed(site, trimmed);
  // V98: the sheet edits the notes too. Absent (an older caller) = unchanged.
  const notes = state.clientsPage.siteDialog.notes;
  if (typeof notes === 'string') withSiteNotes(site, notes);
  if (det) withPlaceDetails(site, placeDetailsLong(det), true);
  state.clientsPage.siteDialog = { mode: null, name: '', editingId: null, clientId: null };
  save();
  render();
}

function deleteSite(siteId) {
  const site = siteById(siteId);
  if (!site) return;
  openConfirmSheet({
    title: 'Delete site?',
    message: `Delete site "${site.name}"? This only removes it from your client list — jobs already created keep their site name.`,
    confirmLabel: 'Delete',
    onConfirm: () => {
      recordTombstone('site', siteId);   // v78: before the filter
      state.sites = state.sites.filter(s => s.id !== siteId);
      save();
      render();
    }
  });
}

// v26 (Q3=B): open the "assign / move site to a client" sheet. Works for an
// orphan site (assign it for the first time) and for an already-assigned site
// (move it to a different client). The sheet lets the user pick an existing
// client or type a new one.
function openSiteAssignDialog(siteId) {
  const site = siteById(siteId);
  if (!site) return;
  state.clientsPage.assignDialog = { siteId, name: '', clash: null };
  // Close any other open dialog so only one sheet shows at a time.
  state.clientsPage.clientDialog = { mode: null, name: '', editingId: null };
  state.clientsPage.siteDialog = { mode: null, name: '', editingId: null, clientId: null };
  render();
}

function cancelSiteAssignDialog() {
  state.clientsPage.assignDialog = { siteId: null, name: '', clash: null };
  render();
}

// v26 (Q3=B): first stage — resolve the typed target client and either complete
// the move immediately, or, if the target already has a same-named site, switch
// the sheet into the clash-choice stage (Q14=B). Reads the live input value via
// the caller (dispatch) which writes assignDialog.name before calling.
function commitSiteAssign() {
  const ad = state.clientsPage.assignDialog;
  const site = siteById(ad.siteId);
  const targetName = String(ad.name || '').trim();
  if (!site || !targetName) return;

  const targetClient = ensureClient(targetName);
  if (!targetClient) return;

  // No-op: already under this client.
  if (site.clientId === targetClient.id) {
    finishSiteAssign(targetClient.id);
    return;
  }

  const clash = findSiteByName(targetClient.id, site.name);
  if (clash && clash.id !== site.id) {
    // Switch the sheet to the three-way choice; nothing committed yet.
    state.clientsPage.assignDialog.clash = { targetClientId: targetClient.id };
    render();
    return;
  }

  // No clash → straightforward move.
  placeMoved(site, targetClient.id);   // V217
  finishSiteAssign(targetClient.id);
}

// v26 (Q14=B): clash resolvers, called from the clash-choice sheet buttons.
function resolveAssignMerge() {
  const ad = state.clientsPage.assignDialog;
  const site = siteById(ad.siteId);
  const targetId = ad.clash && ad.clash.targetClientId;
  if (!site || !targetId) return;
  // Drop the moving site; the target's existing same-named site stands.
  // v78: a merge IS a delete of the moving site as far as any other device is
  // concerned, so it earns a tombstone like any other removal.
  // V98: the moving site's notes are not thrown away with it. They join the
  // standing site's (kept as they are when identical), before the filter.
  const keep = findSiteByName(targetId, site.name);
  const mine = siteNotesOf(site);
  if (keep && mine) {
    const theirs = siteNotesOf(keep);
    if (!theirs) withSiteNotes(keep, mine);
    else if (theirs !== mine) withSiteNotes(keep, theirs + '\n\n' + mine);
  }
  // V188: nor are its details — each one the standing site hasn't got is filled from
  // the moving one; one it has is kept. A Regular tick is never lost by merging.
  if (keep) {
    const k = placeDetailsOf(keep), m = placeDetailsOf(site);
    withPlaceDetails(keep, placeDetailsLong({ cn: k.cn || m.cn, cp: k.cp || m.cp, ce: k.ce || m.ce,
      r: k.r || m.r, e: k.r ? k.e : m.e }), true);
  }
  if (keep) {   // V217: and its older jobs find the one that stays
    placeMoved(site, targetId);
    withPlaceLinks(keep, { aka: (keep.aka || []).concat(site.aka || []), apart: keep.apart, under: (keep.under || []).concat(site.under || []) });
  }
  recordTombstone('site', site.id);
  state.sites = state.sites.filter(s => s.id !== site.id);
  finishSiteAssign(targetId);
}

function resolveAssignKeepBoth() {
  const ad = state.clientsPage.assignDialog;
  const site = siteById(ad.siteId);
  const targetId = ad.clash && ad.clash.targetClientId;
  if (!site || !targetId) return;
  placeRenamed(site, nextFreeSiteName(targetId, site.name));   // V217: by its old name and its old client
  placeMoved(site, targetId);
  finishSiteAssign(targetId);
}

function finishSiteAssign(expandClientId) {
  state.clientsPage.assignDialog = { siteId: null, name: '', clash: null };
  if (expandClientId) state.clientsPage.expandedClientId = expandClientId;
  save();
  render();
}

// v26: given a desired site name that clashes within a client, return the next
// free "<name> (n)" variant not already used by that client (case-insensitive).
function nextFreeSiteName(clientId, baseName) {
  const base = String(baseName || '').trim();
  let n = 2;
  let candidate = `${base} (${n})`;
  while (findSiteByName(clientId, candidate)) {
    n++;
    candidate = `${base} (${n})`;
  }
  return candidate;
}

// v16: transient toast — a small auto-dismissing pill at the bottom of the
// screen. Appended directly to <body> (outside #app) so it survives the next
// render() (which rewrites #app and sweeps stray sheets/backdrops, but leaves
// .toast alone). Self-contained: replaces any existing toast, fades in, then
// removes itself after a short delay. No state needed.
