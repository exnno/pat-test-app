/*!
 * PATGo PWA
 * v23 (June 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== PATGo PWA — v23 — Render: settings ==============
// The settings screens that own a setting: the two-level hub, its search, every
// renderSettings* page with a write handler behind it, the earth-resistance
// calculator, and the photo export/import section of the Backup page.
//
// v73: the read-only help screens moved OUT to render-help.js — About (and its
// changelog), Glossary, Contact, the bug-report sheet markup and the cloud-prep
// stub pages. Those pages still call renderSettingsSubHeader() from this file.
// If you are looking for the About changelog, it is in render-help.js now.

// ===== Settings hub & sub-pages (v7) =====

// v32: live subtitle for a settings page row (the per-page count/status line).
// Extracted so both the category sub-list and search results can show it. Returns
// '' for pages with no dynamic status (their static blurb is used instead).
function settingsPageSubtitle(pageId) {
  switch (pageId) {
    case 'settingsUser': {
      const calSt = calibrationStatus();
      let s = state.engineer ? state.engineer : 'Engineer name';
      if (calSt && calSt.status === 'overdue') {
        s += ` · Cal overdue (${calSt.days} day${calSt.days === 1 ? '' : 's'})`;
      } else if (calSt && calSt.status === 'soon') {
        s += calSt.days === 0 ? ' · Cal due today' : ` · Cal due in ${calSt.days} day${calSt.days === 1 ? '' : 's'}`;
      }
      return s;
    }
    case 'settingsItems': {
      const activeP = activePreset();
      const itemCount = activeP ? activeP.items.length : 0;
      const presetCount = state.itemPresets.length;
      return activeP
        ? `${activeP.name} · ${itemCount} quick-pick${itemCount === 1 ? '' : 's'}${presetCount > 1 ? ` · ${presetCount} presets` : ''}`
        : 'No preset selected';
    }
    case 'settingsFails':
      return state.failReasons.length === 1 ? '1 quick-pick' : `${state.failReasons.length} quick-picks`;
    case 'settingsMultiPick': {
      const mpSlots = activeMultiPickSlots().length;
      return mpSlots === 0
        ? (state.multiPick.enabled ? 'On · none set up yet' : 'Off')
        : `${state.multiPick.enabled ? 'On' : 'Off'} · ${mpSlots} multi-pick${mpSlots === 1 ? '' : 's'}`;
    }
    case 'settingsDescriptions': {
      const typos = typeof typosFind === 'function' ? typosFind(state.descriptions).length : 0;   // V178
      return (state.descriptions.length === 1 ? '1 description' : `${state.descriptions.length} descriptions`)
        + (typos ? ` · ${typos} likely typo${typos === 1 ? '' : 's'}` : '');
    }
    case 'settingsDisplay': {
      const themeSummary = state.theme === 'system' ? 'System' : (state.theme === 'dark' ? 'Dark' : 'Light');
      const extras = [];
      if (state.textSize === 'large') extras.push('Large text');        // V121
      else if (state.textSize === 'larger') extras.push('Larger text');
      if (state.soundEnabled) extras.push('Sound on');
      return [themeSummary, state.hapticsEnabled ? 'Haptics on' : 'Haptics off', ...extras].join(' · ');
    }
    case 'settingsCsv': {
      const visibleCsv = state.csvColumns.filter(c => c.visible).length;
      const totalCsv = state.csvColumns.length;
      const csvCustomised = state.csvColumns.some((c, i) => {
        const d = DEFAULT_CSV_COLUMNS[i];
        return !d || d.id !== c.id || d.header !== c.header || d.visible !== c.visible;
      });
      return `${visibleCsv} of ${totalCsv} column${totalCsv === 1 ? '' : 's'} visible${csvCustomised ? ' · customised' : ''}`;
    }
    case 'settingsClients': {
      const clientCount = state.clients.length;
      const siteCount = state.sites.length;
      return (clientCount === 0 ? 'No clients yet'
        : `${clientCount} client${clientCount === 1 ? '' : 's'} · ${siteCount} site${siteCount === 1 ? '' : 's'}`)
        + (typeof placesSummary === 'function' ? placesSummary() : '');   // V176
    }
    case 'settingsReport': {
      const rs = state.reportSettings;
      return !rs.enabled ? 'Off' : (rs.companyName ? `On · ${rs.companyName}` : 'On · no company name set');
    }
    case 'settingsReportContent': {   // V117 (1A)
      const rs = state.reportSettings;
      const nt = (state.reportTemplates || []).length;
      return `Certificate numbers ${rs.certEnabled ? 'on' : 'off'} · ${nt === 0 ? 'no templates' : `${nt} template${nt === 1 ? '' : 's'}`}`;
    }
    case 'settingsRetest': {
      if (!state.retestRemindersEnabled) return 'Off';
      const n = (!retestsByJob() && typeof retestsBannerCounts === 'function') ? retestsBannerCounts().due : activeRetestCount();   // V191
      return n === 0 ? 'On · nothing due' : `On · ${n} due`;
    }
    case 'settingsBackup':  return 'Back up and restore your jobs, settings and photos';
    // V97 (1A): the storage page's row says how full this phone is.
    case 'settingsStorage': {
      try {
        const st = getStorageStats();
        return `${st.pct}% full`;
      } catch (e) { return 'Space used on this device'; }
    }
    case 'settingsLogging':
      return `Undo ${state.undoEnabled ? 'on' : 'off'} · Map pins ${state.mapPinEnabled ? 'on' : 'off'} · Item times ${state.timestampsEnabled ? 'on' : 'off'}`;
    case 'settingsReadings': return state.readingsEnabled ? 'On · earth, insulation, leakage and polarity' : 'Off';   // V205: these three had no line
    case 'settingsScanner':  return state.scannerEnabled ? 'On · scans go into the asset number' : 'Off';
    case 'photoManager':     return 'See, download or remove photos';
    case 'jobManager':       return 'See them, and take off what’s safe in the cloud';
    case 'settingsReminders': return reminderSettingsSummary();   // V100
    case 'settingsSetup':   return 'Share your setup to another device';
    case 'cloudStorage': {   // V108: the last figures read this app session, if any
      const cs = state.cloudStore;
      // V166: the account's own figures only — never a business's page's.
      if (cs && cs.ok && !cs.org && typeof cloudBytesText === 'function') return `About ${cloudBytesText((cs.jobs.bytes || 0) + (cs.photos.bytes || 0))} in the cloud`;
      return 'Space your jobs and photos take in the cloud';
    }
    case 'settingsReset':   return 'Clear this device, or start again as new';   // V106
    case 'settingsCalculator': return 'Earth continuity limit';
    case 'settingsAbout':   return `PATGo ${APP_VERSION}${typeof cloudVersionTag === 'function' ? cloudVersionTag() : ''}`;
    case 'settingsGlossary': {
      // v58: counted from the data so it can never disagree with the page.
      const n = GLOSSARY_GROUPS.reduce((sum, g) => sum + g.terms.length, 0);
      return `${n} terms explained`;
    }
    case 'settingsContact': return 'Get in touch';
    case 'settingsTutorials': return 'A practice job, setting up, and the cloud';   // V134 (6A); V135; V136
    // v85: the Cloud group's rows. Only ever painted once unlocked, so cloud.js
    // is present — still guarded, it is an optional subsystem (MAP rule 6).
    case 'cloudAccount': {
      const c = state.cloud || {};
      if (c.status === 'signed-in') return c.email ? `Signed in as ${c.email}` : 'Signed in';
      if (c.status === 'code-sent') return 'Waiting for the code from your email';
      return 'Not signed in';
    }
    case 'cloudSync': {
      if (!state.cloud || state.cloud.status !== 'signed-in') return 'Sign in first';
      if (typeof syncStatusSummary !== 'function') return '';
      try {
        const su = syncStatusSummary();
        if (su.held > 0) return `${su.held} waiting for an answer`;
        const toSend = su.waiting + (su.recTotal - su.recUpToDate)
          + (su.listTotal - su.listUpToDate) + (su.rpTotal - su.rpUpToDate)
          + ((su.gsTotal || 0) - (su.gsUpToDate || 0));   // v86
        return toSend > 0 ? `${toSend} to send` : 'Up to date';
      } catch { return ''; }
    }
    case 'cloudBusiness': {   // V149 (3A): business.js, optional
      if (!state.cloud || state.cloud.status !== 'signed-in') return 'Sign in first';
      try { return (typeof businessRowStatus === 'function' && businessRowStatus()) || 'Your business'; } catch { return 'Your business'; }
    }
    case 'cloudSubscription': {   // V142: the plan (plan.js, optional)
      if (!state.cloud || state.cloud.status !== 'signed-in') return 'Sign in first';
      try { return (typeof billingRowStatus === 'function' && billingRowStatus()) || 'Your plan'; } catch { return 'Your plan'; }
    }
    default: return '';
  }
}

// A single settings row button (used by category sub-lists and search results).
// `context` is an optional muted suffix (e.g. the category name in search results).
function settingsPageRowHTML(pageId, context) {
  const meta = SETTINGS_PAGE_META[pageId] || { icon: '', title: pageId };
  const sub = settingsPageSubtitle(pageId);
  const ctx = context ? `<span class="settings-row-context">${escapeHTML(context)}</span>` : '';
  return `
    <button class="settings-row" data-action="${meta.action || 'settings-page'}" data-arg="${pageId}" data-page="${pageId}">
      <span class="settings-row-icon">${icon(meta.icon)}</span>
      <div class="settings-row-text">
        <div class="settings-row-title">${escapeHTML(settingsTitleOf(pageId, meta.title))}${ctx}</div>
        ${sub ? `<div class="settings-row-sub">${escapeHTML(sub)}</div>` : ''}
      </div>
      <span class="settings-row-chevron">${icon('chevron-right')}</span>
    </button>`;
}

// v85: the Cloud group (catCloud) exists only on a copy of the app with a cloud,
// and its pages are searchable only once this phone is unlocked (decision 1A).
// Every other group and page is unaffected. Both read cloud.js through typeof
// guards: without cloud.js the group simply is not there.
function settingsCategoryVisible(cat) {
  // V181: a group whose every page is hidden goes too.
  if (cat && typeof simpleHides === 'function' && cat.id !== 'catCloud' && !settingsCategoryPages(cat).length) return false;
  if (!cat || cat.id !== 'catCloud') return true;
  return typeof cloudAvailable === 'function' && cloudAvailable();
}

function settingsPageSearchable(cat) {
  if (!cat || cat.id !== 'catCloud') return true;
  return typeof cloudPagesUnlocked === 'function' && cloudPagesUnlocked();
}

// V96 (4A): the hub's order. Account & Sync is first in SETTINGS_CATEGORIES and
// is drawn first only once this phone is unlocked; locked, it goes to the end so
// a free user on the test host meets their own settings first, not a code box.
function settingsCategoriesInOrder() {
  const shown = SETTINGS_CATEGORIES.filter(settingsCategoryVisible);
  const unlocked = typeof cloudPagesUnlocked === 'function' && cloudPagesUnlocked();
  if (unlocked) return shown;
  return shown.filter(c => c.id !== 'catCloud').concat(shown.filter(c => c.id === 'catCloud'));
}

// V96 (3A): a page row that only makes sense in some states. Jobs on this phone
// is a cloud screen (V91 5A) — the Backup page shows its button only while
// syncing, and so does the row. Manage photos is there whenever photos.js is.
function settingsPageVisible(pageId) {
  // V191: an Engineer has no retests to be reminded of (R97 9A) — the business plans them.
  if (pageId === 'settingsRetest' && typeof retestsMode === 'function' && retestsMode() === 'none') return false;
  // V181: hidden by the business this person is an engineer for (simple.js, optional).
  if (typeof simplePageHidden === 'function' && simplePageHidden(pageId)) return false;
  if (typeof officePageHidden === 'function' && officePageHidden(pageId)) return false;   // V193: somebody who only does office work
  if (pageId === 'jobManager') {
    return typeof syncActive === 'function' && syncActive() && typeof renderJobManager === 'function';
  }
  if (pageId === 'photoManager') return typeof renderPhotoManager === 'function';
  // V108 (1A): Cloud Storage, like Jobs on this phone, only while syncing.
  if (pageId === 'cloudStorage') {
    return typeof syncActive === 'function' && syncActive() && typeof renderCloudStorage === 'function';
  }
  // V149 (3A): the Business page lives in business.js, an optional subsystem.
  if (pageId === 'cloudBusiness') return typeof renderCloudBusiness === 'function';
  // V180: no plan of your own to look after while the firm's seat covers you — the
  // Account page has the way to one.
  if (pageId === 'cloudSubscription' && typeof businessAside === 'function' && businessAside()) return false;
  // V106: Reset This Phone lives in reset.js, an optional subsystem (MAP rule 6).
  if (pageId === 'settingsReset') return typeof renderSettingsReset === 'function';
  return !!SETTINGS_PAGE_META[pageId];
}

// V96: while locked, the Account & Sync row keeps saying what it is today —
// an invite-only test — so nobody expects to sign up from it.
function settingsCategoryBlurb(cat) {
  if (cat.id === 'catCloud' && !(typeof cloudPagesUnlocked === 'function' && cloudPagesUnlocked())) {
    return 'Invite-only test: your account, sync and subscription';
  }
  // V207 (c25): nothing promised that isn't there for this person.
  if (cat.id === 'catUser' && _settingsOfficeOnly()) return 'Your name and signature';
  if (cat.id === 'catCloud' && !settingsPageVisible('cloudSubscription')) return 'Your account and business, and syncing between phones';
  return (typeof simpleBlurb === 'function' && simpleBlurb(cat.id)) || cat.blurb;   // V181
}
// Somebody who only does office work has a name and a signature, and no tester.
function _settingsOfficeOnly() { return typeof officeOnly === 'function' && officeOnly(); }
function settingsTitleOf(id, title) { return (id === 'catUser' || id === 'settingsUser') && _settingsOfficeOnly() ? 'Your Name' : title; }

// The pages of a group that are drawn right now, in order.
function settingsCategoryPages(cat) {
  return cat ? cat.pages.filter(settingsPageVisible) : [];
}

// v32: the hub body (search results OR category list). Separated so the live
// search filter can re-render just this region, preserving focus on the search
// input (a full render() would blur it on every keystroke — the same reason
// the sessions list uses refreshSessionsListAreaOnly).
function renderSettingsHubBodyHTML() {
  const query = state.settingsSearchQuery.trim().toLowerCase();
  if (query) {
    const results = [];
    SETTINGS_CATEGORIES.forEach(cat => {
      if (!settingsPageSearchable(cat)) return;   // v85
      settingsCategoryPages(cat).forEach(pageId => {   // V96
        const meta = SETTINGS_PAGE_META[pageId];
        if (!meta) return;
        const hay = `${meta.title} ${meta.aliases || ''}`.toLowerCase();
        if (hay.includes(query)) results.push({ pageId, cat });
      });
    });
    return results.length
      ? `<div class="settings-list">${results.map(r => settingsPageRowHTML(r.pageId, r.cat.title)).join('')}</div>`
      : `<p class="muted settings-empty-search">No settings match "${escapeHTML(state.settingsSearchQuery.trim())}".</p>${typeof simpleNoteHTML === 'function' ? simpleNoteHTML() : ''}`;
  }
  if (settingsWideOn()) return settingsPaneHTML(settingsWideCategory());   // V195: the groups are down the side already
  return `<div class="settings-list">${settingsCategoriesInOrder().map(cat => `
      <button class="settings-row" data-action="settings-category" data-arg="${cat.id}">
        <span class="settings-row-icon">${icon(cat.icon)}</span>
        <div class="settings-row-text">
          <div class="settings-row-title">${escapeHTML(settingsTitleOf(cat.id, cat.title))}</div>
          <div class="settings-row-sub">${escapeHTML(settingsCategoryBlurb(cat))}</div>
        </div>
        <span class="settings-row-chevron">${icon('chevron-right')}</span>
      </button>`).join('')}</div>${typeof simpleNoteHTML === 'function' ? simpleNoteHTML() : ''}`;
}

// v32: the Settings hub — a list of CATEGORIES, with a search box that flattens
// to matching pages across all categories.
function renderSettingsHub() {
  const searchBox = `
    <div class="settings-search">
      <input aria-label="Search settings" type="search" id="settings-search-input" class="input settings-search-input"
        placeholder="Search settings" value="${escapeHTML(state.settingsSearchQuery)}"
        data-input-action="settings-search" autocapitalize="off" autocomplete="off" spellcheck="false">
    </div>`;

  return `
    <div class="screen">
      <header class="header-row">
        <button class="icon-btn" id="back-btn" data-action="overview-back" aria-label="Back">${icon('chevron-left')}</button>
        <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">Settings</div>
        <span style="width:40px"></span>
      </header>
      ${searchBox}
      <div id="settings-hub-body">${renderSettingsHubBodyHTML()}</div>
      <p class="settings-footer">PATGo ${APP_VERSION}${typeof cloudVersionTag === 'function' ? cloudVersionTag() : ''} · © 2026 Peter Birchley<br>${settingsWhereDataLives()}</p>
      ${renderStatsFooterHTML()}
    </div>
  `;
}

// ---- V195 (R101): Settings where there is room -------------------------------------------
// The groups stay down the side; the one picked, or the page open from it, is beside them.
// office.js officeFrameHTML hands over every Settings page as the phone draws it, so a page is
// the same page, with the same boxes, buttons and questions, whichever way it is shown.
function settingsWideOn() { return typeof officeWide === 'function' && (officeWide() || _officePlainOn()) && officeAt() === 'settings'; }   // V221: an Engineer and somebody signed out too
const SETTINGS_PAGE_PARENTS = { settingsInstrument: 'settingsUser', cloudDevices: 'cloudAccount' };
function settingsWideCategory() {
  const shown = settingsCategoriesInOrder(), v = SETTINGS_PAGE_PARENTS[state.view] || state.view;
  if (state.view === 'settings' || state.view === 'settingsCategory') return shown.find(c => c.id === state.settingsCategory) || shown[0];
  return shown.find(c => c.pages.indexOf(v) !== -1) || shown.find(c => c.id === state.settingsCategory) || null;
}
function _settingsCardHTML(title, rows, buttons, more) {   // more: V198, words under the rows
  return `
      <section class="td-card set-card"><h2 class="set-card-h">${title}</h2>
        ${rows.filter(r => r[1]).map(([k, v]) => `<div class="set-line"><span>${k}</span><span>${escapeHTML(v)}</span></div>`).join('')}
        ${more || ''}<div class="set-btns">${buttons.join('')}</div>
      </section>`;
}
// Account & Sync says how things stand, with the page behind each one tap away.
function _settingsAccountPaneHTML() {
  const c = state.cloud || {}, open = (page, words) => settingsPageVisible(page) ? `<button class="btn-secondary" id="set-open-${page}" data-action="office-settings-page" data-arg="${page}">${words}</button>` : '';
  let sync = {};
  try { sync = typeof syncStatusSummary === 'function' ? syncStatusSummary() : {}; } catch (e) { sync = {}; }
  const when = (v) => v ? new Date(v).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Never';
  const plan = settingsPageSubtitle('cloudSubscription'), biz = typeof _officeBiz === 'function' ? _officeBiz() : null;
  const s = biz && typeof businessSeatsFor === 'function' ? businessSeatsFor(biz.id) : null;
  // V198 (R104): the business's own details first — they had a page to themselves for three small boxes.
  const alone = biz && !(typeof peopleMay === 'function' && peopleMay(biz.id));
  const details = !settingsPageVisible('cloudBusiness') ? '' : alone ? _settingsCardHTML('Your Business', [['Name', businessLabel(biz)]], [open('cloudBusiness', 'See your business')])
    : (biz ? businessDetailsHTML(biz) : _settingsCardHTML('Business', [], [open('cloudBusiness', 'See your business')]));   // V221: an Engineer runs none, but is in one
  const account = _settingsCardHTML('Account', [['Signed in as', c.email || '(unknown)']],
    [open('cloudAccount', 'Account and password'), typeof renderCloudDevices === 'function' ? '<button class="btn-secondary" id="set-devices" data-action="office-settings-page" data-arg="cloudDevices">Your devices</button>' : '',
      '<button class="btn-secondary" id="set-signout" data-action="office-sign-out">Sign out</button>'])
    + _settingsCardHTML('Sync', [['Last sent', when(sync.lastPushAt)], ['Last checked', when(sync.lastPullAt)], ['Now', settingsPageSubtitle('cloudSync')]],
      [`<button class="btn-secondary" id="set-sync" data-action="sync-push"${state.sync && state.sync.busy ? ' disabled' : ''}>${state.sync && state.sync.busy ? 'Working…' : 'Sync now'}</button>`, open('cloudSync', 'See more')]);
  const subs = (settingsPageVisible('cloudSubscription') ? _settingsCardHTML('Subscription', [['Plan', plan === 'Your plan' ? '' : plan], ['Price', s && s.owner && s.billed ? businessBillWords(s.seats, s.every) : '']], [open('cloudSubscription', 'See your subscription')]) : '');
  return (typeof businessMyInvitesHTML === 'function' ? businessMyInvitesHTML() : '') + details + subs + account;
}
function settingsPaneHTML(cat) {
  if (!cat) return '';
  if (cat.id === 'catCloud' && typeof syncActive === 'function' && syncActive()) return _settingsAccountPaneHTML();
  if (cat.id === 'catCloud' && !(typeof cloudPagesUnlocked === 'function' && cloudPagesUnlocked())) return renderCloudLocked();   // V221: signed out has these pages too
  return `<h2 class="h2 set-pane-h">${escapeHTML(settingsTitleOf(cat.id, cat.title))}</h2>
      <p class="settings-category-blurb">${escapeHTML(settingsCategoryBlurb(cat))}</p>
      <div class="settings-list">${settingsCategoryPages(cat).map(id => settingsPageRowHTML(id)).join('')}</div>`;
}
function renderSettingsWideHTML(html) {
  const cat = settingsWideCategory(), hub = state.view === 'settings' || state.view === 'settingsCategory';
  const row = (c) => `<button class="set-nav-row${cat && c.id === cat.id ? ' is-on' : ''}" id="set-nav-${escapeHTML(c.id)}" data-action="office-settings-group" data-arg="${escapeHTML(c.id)}"${cat && c.id === cat.id ? ' aria-current="true"' : ''}>${icon(c.icon)}<span>${escapeHTML(settingsTitleOf(c.id, c.title))}</span></button>`;
  return `<div class="screen screen-wide set-wide">
      <header class="header office-head">${hub ? '<h1 class="h1" id="screen-title" tabindex="-1">Settings</h1>' : '<p class="h1">Settings</p>'}</header>
      ${officeChooserBarHTML()}
      <div class="settings-search"><input aria-label="Search settings" type="search" id="settings-search-input" class="input settings-search-input" placeholder="Search settings" value="${escapeHTML(state.settingsSearchQuery)}" data-input-action="settings-search" autocapitalize="off" autocomplete="off" spellcheck="false"></div>
      <div class="set-grid"><nav class="set-nav" aria-label="Settings">${settingsCategoriesInOrder().map(row).join('')}
          <p class="set-foot">PATGo ${APP_VERSION}<br>${settingsWhereDataLives()}</p>${renderStatsFooterHTML('set-foot')}</nav>
        <div class="set-main">${hub ? `<div id="settings-hub-body">${renderSettingsHubBodyHTML()}</div>` : html}</div></div>
    </div>`;
}
// A group from the side. Asks first when the page open has something not saved (V112).
function settingsWideGroup(id) {
  const go = () => { state.settingsSearchQuery = ''; settingsOpenCategory(id); };
  unsavedLeave(go, go);
}
// Typing in the box from a page beside it: the results take the page's place, the cursor stays.
function settingsWideSearch(v) {
  if (!settingsWideOn() || state.view === 'settings' || state.view === 'settingsCategory') return false;
  unsavedLeave(() => {
    state.settingsCategory = null; state.settingsSearchQuery = v;
    setView('settings');
    const box = document.getElementById('settings-search-input');
    if (box && typeof box.focus === 'function') { box.focus(); try { box.setSelectionRange(v.length, v.length); } catch (e) { /* it keeps its words */ } }
  });
  return true;
}

// V96: the footer said "Data stored on this device only" even while signed in
// and syncing — wrong, and the first thing a paying customer would notice.
function settingsWhereDataLives() {
  const syncing = typeof syncActive === 'function' && syncActive();
  return syncing ? `Saved on this device and in your cloud account` : 'Saved on this device only';
}

// v59: the lifetime stats line, under the existing footer in the same muted
// style. Returns '' when there is nothing to show (a blank install), so a new
// user never sees "0 tested". Purely cosmetic — computeAppStats() returns null
// rather than throwing if anything is off, and this returns '' on null.
// V208: signed in, it is the account's, asked for as Settings opens (tested.js testedWant).
// ⚠ A tap opens Your testing, and nothing here may hint at it (4A): an easter egg.
function renderStatsFooterHTML(cls) {
  if (typeof testedWant === 'function') testedWant();
  return `<p class="${cls || 'settings-footer'} settings-stats" id="settings-stats" data-action="tested-open">${statsFooterWords()}</p>`;
}
function statsFooterWords() {
  const s = computeAppStats();
  if (!s) return '';
  const parts = [
    `${s.items} tested`,
    `${s.fails} failed (${s.failRate}%)`
  ];
  if (s.topType) parts.push(`Most common: ${escapeHTML(s.topType)}`);
  return parts.join(' · ');
}

// v32: a category sub-list — the pages within one category. Back returns to the
// hub. A muted blurb under the header explains the group (helper text).
function renderSettingsCategory() {
  const cat = SETTINGS_CATEGORIES.find(c => c.id === state.settingsCategory);
  // v85: the Cloud group is also bounced on a copy with no cloud.
  if (!cat || !settingsCategoryVisible(cat)) { // defensive: unknown category → bounce to hub
    state.view = 'settings';
    return renderSettingsHub();
  }
  // v85 (1A): until this phone is unlocked, the Cloud group shows the
  // access-code box (render-help.js) in place of its three rows.
  if (cat.id === 'catCloud' && !(typeof cloudPagesUnlocked === 'function' && cloudPagesUnlocked())) {
    return renderCloudLocked();
  }
  return `
    <div class="screen">
      <header class="header-row">
        <button class="icon-btn" id="back-to-settings-btn" data-action="back-to-settings" aria-label="Back">${icon('chevron-left')}</button>
        <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">${escapeHTML(cat.title)}</div>
        <span style="width:40px"></span>
      </header>
      <p class="settings-category-blurb">${escapeHTML(settingsCategoryBlurb(cat))}</p>
      <div class="settings-list">
        ${settingsCategoryPages(cat).map(pageId => settingsPageRowHTML(pageId)).join('')}
      </div>
    </div>
  `;
}

// V137 (1A 2A): the "Show me how ›" line under a page's title, on the pages a
// tutorial covers (tour.js tutShowMeHowHTML decides; '' everywhere else).
function settingsHowToHTML(view) {
  return (typeof tutShowMeHowHTML === 'function') ? tutShowMeHowHTML(view) : '';
}

function renderSettingsSubHeader(title) {
  // V195: the business's own pages share one heading, with their tabs, where there is room (office.js).
  if (typeof officeWide === 'function' && officeWide() && officeAt() === 'rules') return officeSetupHeadHTML('');
  return `
    <header class="header-row">
      <button class="icon-btn" id="back-to-settings-btn" data-action="back-to-settings" aria-label="Back">${icon('chevron-left')}</button>
      <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">${escapeHTML(title)}</div>
      <span style="width:40px"></span>
    </header>${typeof tutBizHowToHTML === 'function' ? tutBizHowToHTML() : ''}
  `;
}

function renderSettingsUser() {
  // v66: the single test instrument + calibration block that used to live here
  // became a LIST. Each entry opens its own editor screen
  // (renderSettingsInstrument in instruments.js), which is where the make/model,
  // the calibration fields and the new Clear links live. This page keeps only the
  // engineer name and the list itself.
  //
  // ⚠ The calibration chip is no longer built here — each row builds its own from
  // calibrationStatusFor(instrument), because with several instruments a single
  // global chip would be meaningless.
  return `
    <div class="screen">
      ${renderSettingsSubHeader(settingsTitleOf('settingsUser', 'Engineer & Tester'))}
      ${_settingsOfficeOnly() ? '' : settingsHowToHTML('settingsUser')}
      <div class="settings-section">
        <h2 class="h2">${_settingsOfficeOnly() ? 'Your name' : 'Engineer name'}</h2>
        ${_settingsOfficeOnly() ? '' : '<p class="muted">Used as the default for new jobs and shown on exported CSVs.</p>'}
        <input aria-label="Engineer name" class="input" id="settings-engineer" value="${escapeHTML(state.engineer)}" placeholder="Your name">
      </div>

      ${_settingsOfficeOnly() ? '' : `<div class="settings-section">
        <h2 class="h2">Test instruments</h2>
        <p class="muted">The PAT testers you use, and their calibration details. The one marked <strong>In use</strong> is recorded against every new job you start, and its details print on that job's certificate — even if you recalibrate or switch instrument later.</p>
        ${typeof renderInstrumentListHTML === 'function' ? renderInstrumentListHTML() : ''}
      </div>
      ${typeof testersNoteHTML === 'function' ? testersNoteHTML() : ''}`}
      ${typeof signSettingsHTML === 'function' ? signSettingsHTML() : ''}

      <button class="btn-primary" id="settings-user-save" data-action="settings-user-save" style="margin-top:24px">Save</button>
    </div>
  `;
}

function renderSettingsItems() {
  const presets = state.itemPresets;
  const active = activePreset();
  const presetOptions = presets.map(p =>
    `<option value="${escapeHTML(p.id)}"${p.id === state.activePresetId ? ' selected' : ''}>${escapeHTML(p.name)}</option>`
  ).join('');
  const canDelete = presets.length > 1;
  const presetCount = presets.length;
  const presetSummary = presetCount === 1 ? '1 preset' : `${presetCount} presets`;

  // v18: a short status line describing the learned history, so the Rebuild /
  // Clear buttons have context. Counts the learned locations.
  const sqpLocCount = Object.keys(state.sqpHistory || {}).length;
  const sqpHistoryNote = sqpLocCount === 0
    ? 'No history learned yet. Turning this on builds it from your existing jobs; it then keeps learning as you log items.'
    : `Learned from ${sqpLocCount} location${sqpLocCount === 1 ? '' : 's'}. Rebuild re-scans all your jobs; Clear empties it (re-enabling rebuilds it).`;

  // v9: presets dialog (rename / new) — uses the existing bulk-sheet bottom-sheet
  // pattern so it visually matches the bulk-edit-location dialog and the fail
  // picker. One input, two buttons.
  const dialog = state.presetDialog;
  const dialogModal = (dialog.mode === 'new' || dialog.mode === 'rename') ? `
    <div class="modal-backdrop" id="preset-backdrop" data-action="preset-dialog-cancel"></div>
    <div class="bulk-sheet" role="dialog" aria-label="${dialog.mode === 'new' ? 'New preset' : 'Rename preset'}">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">${dialog.mode === 'new' ? 'New preset' : 'Rename preset'}</h3>
        <button class="fail-close-btn" id="preset-dialog-cancel" data-action="preset-dialog-cancel" aria-label="Cancel">×</button>
      </div>
      <label class="label">Name</label>
      <input aria-label="Preset name" class="input" id="preset-dialog-input" data-input-action="preset-name" value="${escapeHTML(dialog.name)}" placeholder="e.g. Workshop, Office, Site visit" autofocus>
      <button class="btn-primary" id="preset-dialog-confirm" data-action="preset-dialog-confirm" style="margin-top:14px">${dialog.mode === 'new' ? 'Create' : 'Save'}</button>
    </div>
  ` : '';

  return `
    <div class="screen">
      ${renderSettingsSubHeader('Quick Pick Items')}
      ${settingsHowToHTML('settingsItems')}
      ${typeof kitNoteHTML === 'function' ? kitNoteHTML('p') : ''}

      <!-- v9: Presets picker. Switching here changes which list is edited below
           and which 9 items appear on the testing screen. Selection sticks
           globally until changed again. -->
      <div class="settings-section">
        <h2 class="h2">Preset</h2>
        <p class="muted">${escapeHTML(presetSummary)}. The selected preset is what shows on the testing screen.</p>
        <select aria-label="Preset" class="input" id="settings-preset-select" data-change-action="preset-switch">${presetOptions}</select>
        <div class="preset-actions-row">
          <button class="preset-action-btn" id="preset-new-btn" data-action="preset-new">+ New</button>
          <button class="preset-action-btn" id="preset-rename-btn" data-action="preset-rename">Rename</button>
          <button class="preset-action-btn preset-action-danger" id="preset-delete-btn" data-action="preset-delete"${canDelete ? '' : ' disabled'}>${icon('trash-2')} Delete</button>
        </div>
        <!-- v47: long-press shortcut tip. Tells the user about the hidden
             entry-screen gesture (there is no on-screen hint there by design). -->
        <p class="settings-tip">${icon('lightbulb')} <strong>Quick tip:</strong> on the testing screen, press and hold the row of quick-pick buttons for a couple of seconds to switch presets without coming back here. It only changes the buttons — it never logs anything.</p>
      </div>

      <div class="settings-section">
        <h2 class="h2">Items in "${escapeHTML(active ? active.name : '')}"</h2>
        <p class="muted">One per line. Up to 9. Appear as quick-tap buttons on the testing screen.</p>
        <textarea aria-label="Item types, one per line" class="textarea" id="settings-types" style="min-height:240px">${escapeHTML((active ? active.items : []).join('\n'))}</textarea>
      </div>

      <!-- v18: Smart Quick Pick. Reorders the quick-pick buttons on the entry
           screen so the types you most often log at the current location come
           first. Off by default — when off, buttons keep their plain order. The
           toggle persists instantly (own handler, not the Save button below,
           which only commits the items textarea / preset). -->
      <div class="settings-section">
        <h2 class="h2">Smart Quick Pick</h2>
        <p class="muted">Adapt the quick-pick buttons to the current Location — swapping in the item types you've most often tested there (even ones not in your preset) so they're one tap away. Your preset list is the default row whenever a location has no match. It never changes what a tap logs. Off by default.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Adapt buttons to location</div>
            <div class="toggle-row-sub">${state.sqpEnabled ? 'On' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="sqp-toggle" data-change-action="sqp-toggle" ${state.sqpEnabled ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
        <p class="muted" style="margin-top:12px;font-size:0.75rem">${sqpHistoryNote}</p>
        <div class="preset-actions-row" style="margin-top:8px">
          <button class="preset-action-btn" id="sqp-rebuild-btn" data-action="sqp-rebuild">${icon('rotate-cw')} Rebuild from my data</button>
          <button class="preset-action-btn preset-action-danger" id="sqp-clear-btn" data-action="sqp-clear">${icon('trash-2')} Clear history</button>
        </div>
      </div>

      <div class="btn-row" style="margin-top:24px">
        <button class="btn-secondary" id="settings-items-reset" data-action="settings-items-reset">${icon('rotate-ccw')} Reset to defaults</button>
        <button class="btn-primary" id="settings-items-save" data-action="settings-items-save">Save</button>
      </div>

      ${dialogModal}
    </div>
  `;
}

function renderSettingsFails() {
  // v53: when Test Readings is on, show a per-reason "what does this failure
  // measure?" tag below the list. The tag decides which reading box the fail
  // sheet shows (earth / insulation / leakage), or none for a visual failure.
  // Tags are keyed by the reason TEXT and stored separately from the list, so a
  // reason keeps its tag across edits as long as its text is unchanged. We show
  // a row per CURRENTLY SAVED reason; after editing the text, Save first, then
  // the tag rows refresh to match. Hidden entirely when the feature is off, so
  // engineers who don't use readings never see this.
  let tagsSection = '';
  if (state.readingsEnabled) {
    const tagLabel = { visual: 'Visual only', earth: 'Earth continuity (Ω)', insulation: 'Insulation (MΩ)', leakage: 'Leakage (mA)' };
    const rows = (state.failReasons || []).map(reason => {
      const current = readingTagForReason(reason);
      const opts = READING_FAIL_TAGS.map(t =>
        `<option value="${escapeHTML(t)}" ${t === current ? 'selected' : ''}>${escapeHTML(tagLabel[t] || t)}</option>`
      ).join('');
      return `
        <div class="reason-tag-row">
          <span class="reason-tag-name">${escapeHTML(reason)}</span>
          <select aria-label="What ${escapeHTML(reason)} measures" class="sort-select reason-tag-select" data-change-action="fail-reason-tag" data-reason="${escapeHTML(reason)}">${opts}</select>
        </div>
      `;
    }).join('');
    tagsSection = `
      <div class="settings-section">
        <h2 class="h2">What each failure measures</h2>
        <p class="muted">When Test Readings is on, this decides which reading box appears after you pick a fail reason. Pick <strong>Visual only</strong> for damage-type failures with no electrical reading. New reasons start as Visual only — change them here after saving.</p>
        ${rows || '<p class="muted">Save your reasons above to tag them.</p>'}
      </div>
    `;
  }
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Fail Reasons')}
      ${typeof kitNoteHTML === 'function' ? kitNoteHTML('f') : ''}
      <div class="settings-section">
        <h2 class="h2">Fail reasons</h2>
        <p class="muted">One per line. Up to 6. Shown when you tap FAIL.</p>
        <textarea aria-label="Fail reasons, one per line" class="textarea" id="settings-reasons" style="min-height:200px">${escapeHTML(state.failReasons.join('\n'))}</textarea>
      </div>
      <div class="btn-row" style="margin-top:24px">
        <button class="btn-secondary" id="settings-fails-reset" data-action="settings-fails-reset">${icon('rotate-ccw')} Reset to defaults</button>
        <button class="btn-primary" id="settings-fails-save" data-action="settings-fails-save">Save</button>
      </div>
      ${tagsSection}
    </div>
  `;
}

// V104 (S10): the readings check — shown on the Test Readings page only while
// readings are on. A switch (default ON, 7A) and, while it's on, the earth
// ceiling (2A). The limits themselves are READING_LIMITS (data.js) and are not
// editable — they're the CoP's, not a preference.
function renderSettingsReadingsCheck() {
  const on = state.readingsCheckEnabled !== false;
  const earth = normaliseEarthLimit(state.readingsEarthLimit).toFixed(2);
  return `
      <div class="settings-section">
        <h2 class="h2">Check readings</h2>
        <p class="muted">When a PASS reading is outside the usual limit, a note appears under the box and you're asked once before it saves as a pass. It never fails anything for you. A reading typed as "&lt;5" or "≥19.99" is only flagged when it's definitely outside.</p>
        <p class="muted">Usual limits (IET Code of Practice, 5th edition): insulation at least 1.0 MΩ for Class I and 2.0 MΩ for Class II; leakage at most 5 mA. Class III isn't checked.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Check against usual limits</div>
            <div class="toggle-row-sub">${on ? 'On' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="readings-check-toggle" data-change-action="readings-check-toggle" ${on ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
        ${on ? `
        <label class="reading-field-label" for="readings-earth-limit">Earth continuity limit (Ω)</label>
        <input class="input" id="readings-earth-limit" data-change-action="readings-earth-limit" value="${earth}" inputmode="decimal" autocomplete="off">
        <p class="muted">The real limit is 0.1 Ω plus the lead's own resistance, which depends on the lead. Set the highest reading you'd pass without checking — 0.15 suits a typical 2 m lead. Between 0.10 and 0.50.</p>` : ''}
      </div>`;
}

// v53: Test Readings settings page. A single master toggle (default OFF) plus a
// plain-language explanation of what turning it on does. Lives in the Testing
// Setup category. The toggle persists instantly via its own change handler (like
// the SQP/MultiPick toggles), not a Save button.
function renderSettingsReadings() {
  const on = !!state.readingsEnabled;
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Test Readings')}
      ${typeof rulesNoteHTML === 'function' ? rulesNoteHTML() : ''}
      <div class="settings-section">
        <h2 class="h2">Record test readings</h2>
        <p class="muted">Off by default. When on, tapping PASS or saving a FAIL opens a short sheet to record the equipment class (I, II or III) and the relevant readings — earth continuity, insulation resistance and leakage. Pass readings are pre-filled with typical values, so it's still just a tap if you're happy with them. Leave this off and the testing screen works exactly as before.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Record readings</div>
            <div class="toggle-row-sub">${on ? 'On' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="readings-toggle" data-change-action="readings-toggle" ${on ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
      ${on ? `
      <div class="settings-section">
        <h2 class="h2">A few things to know</h2>
        <p class="muted">The equipment class decides which boxes appear — Class II has no earth continuity, Class III is insulation only. You can tag each fail reason (on the Fail Reasons page) so the right box shows when something fails. Readings are optional even when this is on — an empty box just records no value.</p>
        <p class="muted">To include readings in your CSV export, turn the reading columns on under Settings → Reports &amp; Exports → CSV Columns. Readings show on the PDF certificate too — switch them on or off under Certificate Content → What to include.</p>
      </div>
      ${renderSettingsReadingsCheck()}` : ''}
    </div>
  `;
}

// v65: Barcode Scanner. Two jobs — an off switch, and a place to prove the
// scanner is actually talking to the app. The second is the more important of
// the two: a wedge scanner has no on-screen button and nothing to press, so
// without this page the only way to find out whether it works is to try it on a
// real job. The test box takes a scan anywhere on this page (you don't have to
// tap into it first) and shows exactly what arrived, character count included,
// which is how you spot a scanner that's adding a prefix or clipping a digit.
function renderSettingsScanner() {
  const on = !!state.scannerEnabled;
  const paired = !!state.scannerPaired;
  const speed = Object.prototype.hasOwnProperty.call(SCAN_GAP_PRESETS, state.scanSpeed)
    ? state.scanSpeed : SCAN_SPEED_DEFAULT;
  const speedOptions = [
    ['strict',  'Strict',  'Fewest false positives. Try this only if hand-typing is ever mistaken for a scan.'],
    ['normal',  'Normal',  'The default, and the right setting for almost everyone.'],
    ['relaxed', 'Relaxed', 'For a slow scanner or a flaky Bluetooth link. Wide enough that fast typing in the asset box could occasionally be read as a scan — use it to get a stubborn scanner working, then try Normal again.'],
  ];
  const speedNote = (speedOptions.find(o => o[0] === speed) || speedOptions[1])[2];

  return `
    <div class="screen">
      ${renderSettingsSubHeader('Barcode Scanner')}
      <div class="settings-section">
        <h2 class="h2">Scan asset labels</h2>
        <p class="muted">If you have a Bluetooth barcode scanner that pairs with your phone as a keyboard — sometimes called a "wedge" or HID scanner — the app will pick up what it sends. On the testing screen a scan fills in the asset number; on the Jobs screen it searches for that asset, so you can see where it was last tested.</p>
        <p class="muted">Leave this on even if you don't own a scanner — it does nothing at all until one is paired. Typing a number by hand is unaffected: the app tells a scanner apart from a person by how fast the characters arrive, so nothing you type can be mistaken for a scan.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Accept barcode scans</div>
            <div class="toggle-row-sub">${on ? 'On' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="scanner-toggle" data-change-action="scanner-toggle" ${on ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>

      ${on ? `
      <div class="settings-section">
        <h2 class="h2">Hands-free mode</h2>
        <p class="muted">Turn this on when you actually have a scanner paired. The asset number box then takes the cursor by itself on the testing screen and again after every PASS or FAIL, so you can scan the next appliance without tapping anything first. The on-screen keyboard is kept out of the way while it's on.</p>
        <p class="muted">Leave it off if you don't carry a scanner — otherwise you'd get a box with the cursor already in it on every item, for no reason.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Scanner paired</div>
            <div class="toggle-row-sub">${paired ? 'On — asset box takes the cursor' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="scanner-paired-toggle" data-change-action="scanner-paired-toggle" ${paired ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
        ${paired ? `<p class="muted">While this is on, the app keeps the on-screen keyboard away from the asset box. If you need to type a number by hand and your scanner isn't with you, turn this switch back off. See "Typing while a scanner is connected" below.</p>` : ''}
      </div>

      <div class="settings-section">
        <h2 class="h2">Test your scanner</h2>
        <p class="muted">Scan any barcode while this page is open. Every burst appears below — including ones the app decided were <em>not</em> a scan, with the reason. That's the quickest way to tell a scanner that isn't connected from one that's sending too slowly.</p>
        <input aria-label="Scanner test box" class="input-big" id="scanner-test" placeholder="Scan a label…" autocomplete="off" inputmode="none">
        <div class="scanner-log" id="scanner-test-log">${renderScannerTestLogHTML()}</div>
      </div>

      <div class="settings-section">
        <h2 class="h2">Scan speed</h2>
        <p class="muted">The app spots a scanner by how quickly the characters arrive. If the test above says "too slow", move this one notch down the list and scan again.</p>
        <select aria-label="Scan speed" class="input" id="scan-speed" data-change-action="scan-speed">
          ${speedOptions.map(o => `<option value="${o[0]}"${o[0] === speed ? ' selected' : ''}>${escapeHTML(o[1])} — ${SCAN_GAP_PRESETS[o[0]]}ms</option>`).join('')}
        </select>
        <p class="muted" style="margin-top:8px">${escapeHTML(speedNote)}</p>
      </div>

      <div class="settings-section">
        <h2 class="h2">Typing while a scanner is connected</h2>
        <p class="muted">When a Bluetooth scanner is paired, your phone treats it as the keyboard and hides the on-screen one — in every app, not just this one. That's the phone's decision and no app can override it.</p>
        <p class="muted">Most scanners can bring the keyboard back themselves. On a NETUM, double-click the scanner's trigger button and the keyboard pops up without scanning anything; there's also a setup barcode in the manual that does the same. Check your manual for "show iOS keyboard".</p>
        <p class="muted">If the scanner is switched off, flat or out of range and you just want to type, turn the <strong>Scanner paired</strong> switch above off. That's what's holding the keyboard back, and turning it off releases the asset box straight away. Turn it on again when the scanner is back.</p>
      </div>

      <div class="settings-section">
        <h2 class="h2">If nothing appears</h2>
        <p class="muted">Check the scanner is paired in your phone's Bluetooth settings and shows as connected. Most scanners have a setup barcode in their manual for "HID" or "keyboard" mode — if yours is set to a different mode it won't type anything.</p>
        <p class="muted">If scans show up in the test box as "Rejected", the scanner is talking to the app and the settings just need adjusting — try the scan speed above. If nothing appears at all, it's the pairing.</p>
        <p class="muted">A scan replaces whatever is in the asset box rather than adding to it, so you never need to clear it first.</p>
      </div>` : ''}
    </div>
  `;
}

function renderSettingsMultiPick() {
  const enabled = !!(state.multiPick && state.multiPick.enabled);
  const slots = state.multiPick.slots || [];

  // Always render MULTIPICK_MAX_SLOTS fixed rows, pre-filled from the stored
  // slots in order. Empty rows save as empty and are dropped on save. This keeps
  // the editor predictable (no add/remove buttons to fiddle with on mobile).
  const slotRows = [];
  for (let i = 0; i < MULTIPICK_MAX_SLOTS; i++) {
    const s = slots[i] || { name: '', items: [] };
    const seqValue = (s.items || []).join(', ');
    // V94 (7): which Quick Pick tile, if any. A plain <select> (fine on iOS);
    // choosing a slot here clears it from any other row (mp-qp → mpQpPicked).
    const qpOpts = [['', 'Not on Quick Pick'], ['1', 'Slot 1 — bottom right'], ['2', 'Slot 2 — bottom middle'], ['3', 'Slot 3 — bottom left']]
      .map(([v, label]) => `<option value="${v}"${String(s.qp || '') === v ? ' selected' : ''}>${label}</option>`).join('');
    slotRows.push(`
      <div class="mp-slot">
        <div class="mp-slot-head">Multi-pick ${i + 1}</div>
        <input aria-label="Multi-pick ${i + 1} name" class="input mp-slot-name" value="${escapeHTML(s.name || '')}" placeholder="Name (optional) — e.g. Desk PC setup">
        <input aria-label="Multi-pick ${i + 1} items, separated by commas" class="input mp-slot-seq" value="${escapeHTML(seqValue)}" placeholder="Lead, AC Adapter, Lead, PC, Lead, Monitor">
        <label class="mp-slot-qp-label">Quick Pick tile
          <select class="input mp-slot-qp" data-change-action="mp-qp">${qpOpts}</select>
        </label>
      </div>
    `);
  }

  return `
    <div class="screen">
      ${renderSettingsSubHeader('Multi Pick')}
      ${typeof kitNoteHTML === 'function' ? kitNoteHTML('m') : ''}

      <div class="settings-section">
        <h2 class="h2">Multi Pick button</h2>
        <p class="muted">Multi Pick logs a fixed list of items as PASS, in order, with a single tap — handy on jobs with lots of identical setups, and easy to leave off when you don't need it. This switch shows or hides the Multi Pick button near the bottom of the testing screen; Quick Pick tiles (below) work either way.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Show on testing screen</div>
            <div class="toggle-row-sub" id="multipick-enabled-sub">${enabled ? 'On' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="multipick-enabled" data-change-action="multipick-enabled" ${enabled ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>

      <div class="settings-section">
        <h2 class="h2">Your multi-picks</h2>
        <p class="muted">For each one, type the item types you want logged, <strong>separated by commas</strong>, in the order they should be added. Add a name to label the button, or leave it blank to show the list itself. Leave a multi-pick's items blank to hide it. Up to ${MULTIPICK_MAX_SLOTS}.</p>
        <div class="mp-example">Example — items <strong>Lead, AC Adapter, Lead, PC, Lead, Monitor</strong> log six passes in that order, each on whatever location is in the testing screen's Location field.</div>
        ${slotRows.join('')}
        <p class="muted">${icon('lightbulb')} <strong>Quick Pick tile</strong> (optional): puts that multi-pick on the bottom row of the Quick Pick buttons. Tap the tile, then <strong>PASS</strong> — the whole list is logged, the first item taking the asset number on screen. Each tile takes one button's place, so your preset shows one fewer item type per tile.</p>
      </div>

      <!-- v77: discoverability for the "Log again ×N" hold. Placed here, on the
           page about logging several items at once, for the same reason the v47
           preset tip sits on the Quick Pick Items page: the person reading this
           is exactly the person who wants it, and a gesture with no visible
           control is otherwise findable only from a welcome modal they have
           already dismissed. Multi Pick is for a fixed MIXED list; this is for a
           run of the SAME item, which is why they are different features and why
           saying so here is useful rather than noise. -->
      <p class="settings-tip">${icon('lightbulb')} <strong>Quick tip:</strong> for a run of the <em>same</em> item — ten identical desk lamps, say — you don't need a multi-pick. Log the first one, then press and hold <strong>Copy last result</strong> on the testing screen and choose how many more to add.</p>

      <button class="btn-primary" id="settings-multipick-save" data-action="settings-multipick-save" style="margin-top:24px">Save</button>
    </div>
  `;
}

function renderSettingsDescriptions() {
  // V95 (3A): a tappable list — tap a description to fix its spelling, and the
  // fix can carry into logged items (descRenameAsk). The old text box stays as
  // "Edit as text" for adding, deleting and pasting in bulk.
  if (state.descTextMode) {
    return `
    <div class="screen">
      ${renderSettingsSubHeader('Descriptions')}
      <div class="settings-section">
        <h2 class="h2">Edit as text</h2>
        <p class="muted">One description per line. Add lines to seed autocomplete, or delete lines you don't want. To fix a spelling on items you've already logged, use the list instead.</p>
        <textarea aria-label="Descriptions, one per line" class="textarea" id="settings-descriptions" style="min-height:280px">${escapeHTML(state.descriptions.join('\n'))}</textarea>
      </div>
      <div class="btn-row" style="margin-top:24px">
        <button class="btn-secondary" data-action="desc-list-mode">Back to list</button>
        <button class="btn-primary" id="settings-descriptions-save" data-action="settings-descriptions-save">Save</button>
      </div>
      <div class="btn-row" style="margin-top:12px">
        <button class="btn-secondary" id="settings-descriptions-reset" data-action="settings-descriptions-reset">${icon('rotate-ccw')} Reset to defaults</button>
      </div>
    </div>
  `;
  }
  const rows = state.descriptions.map((d, i) =>
    `<button class="desc-row" data-action="desc-edit" data-arg="${i}" data-desc="${escapeHTML(d.toLowerCase())}"><span class="desc-row-text">${escapeHTML(d)}</span><span class="desc-row-edit">${icon('pencil')}</span></button>`
  ).join('');
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Descriptions')}
      ${typeof wordsNoteHTML === 'function' ? wordsNoteHTML() : ''}
      ${typeof typosHTML === 'function' ? typosHTML(state.descriptions, 'own') : ''}
      <div class="settings-section">
        <h2 class="h2">Saved descriptions</h2>
        <p class="muted">Item types you've typed into the custom field. Tap one to fix its spelling — you can also fix it on items already logged in unfinished jobs.</p>
        ${state.descriptions.length > 12 ? `<input aria-label="Find a description" class="input" id="desc-filter" data-input-action="desc-filter" placeholder="Find a description" autocomplete="off" style="margin-bottom:10px">` : ''}
        <div class="desc-list">${rows || '<p class="muted">No saved descriptions yet.</p>'}</div>
      </div>
      <div class="btn-row" style="margin-top:24px">
        <button class="btn-secondary" data-action="desc-text-mode">Edit as text</button>
      </div>
    </div>
  `;
}

// V196 (R102 2, 3A, 5A, 6A): the testing screen on a big screen. Only on a device that has one.
// The little drawings are the four layouts: t the item types, p PASS, f FAIL, l the last items.
const TABLET_LAYOUT_WORDS = {
  c: ['PASS and FAIL along the bottom', 'Details on one side, item types on the other'],
  a: ['Tall PASS and FAIL', 'Side by side, the height of the screen'],
  b: ['PASS above FAIL', 'Both the width of their half'],
  d: ['PASS and FAIL low down', 'The last items you logged above them']
};
function renderTabletSettingsHTML() {
  if (typeof entryBigDevice !== 'function' || !entryBigDevice()) return '';
  const tab = normaliseTablet(state.tablet);
  return `
      <div class="settings-section" id="tablet-settings">
        <h2 class="h2">Tablet and computer</h2>
        <p class="muted">Makes the testing screen, Overview, New job and Job settings fill a tablet or a computer. This device only.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Fill the screen</div>
            <div class="toggle-row-sub">${tab.on ? 'On' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="tablet-toggle" aria-label="Fill the screen" data-change-action="tablet-on" ${tab.on ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
        ${tab.on ? `<p class="muted" style="margin-top:14px">The testing screen, when it is wider than it is tall:</p>
        <div class="theme-options tab-lays">
          ${TABLET_LAYOUTS.map(k => `
            <button class="theme-option tab-lay" data-action="tablet-layout" data-arg="${k}" aria-pressed="${tab.lay === k ? 'true' : 'false'}">
              <span class="theme-option-radio ${tab.lay === k ? 'checked' : ''}"></span>
              <span class="tab-pic tab-pic-${k}${tab.left ? ' is-left' : ''}" aria-hidden="true"><i class="t"></i>${k === 'd' ? '<i class="l"></i>' : ''}<i class="p"></i><i class="f"></i></span>
              <span class="tab-words"><span class="theme-option-label">${TABLET_LAYOUT_WORDS[k][0]}</span><span class="tab-sub">${TABLET_LAYOUT_WORDS[k][1]}</span></span>
            </button>`).join('')}
        </div>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Left-handed</div>
            <div class="toggle-row-sub">${tab.left ? 'On' : 'Off'}: swaps the two sides of the testing screen</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="tablet-left-toggle" aria-label="Left-handed" data-change-action="tablet-left" ${tab.left ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>` : ''}
      </div>`;
}

function renderSettingsDisplay() {
  const themes = [
    { key: 'system', label: 'System', sub: 'Match device appearance' },
    { key: 'light', label: 'Light', sub: '' },
    { key: 'dark', label: 'Dark', sub: '' }
  ];
  // V121: each label is drawn at the size it gives (.text-size-sample-*, fixed px).
  const textSizes = [
    { key: 'standard', label: 'Standard' },
    { key: 'large', label: 'Large' },
    { key: 'larger', label: 'Larger' }
  ];
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Theme & Sound')}
      <div class="settings-section">
        <h2 class="h2">Theme</h2>
        <p class="muted">Choose how the app looks.</p>
        <div class="theme-options">
          ${themes.map(t => `
            <button class="theme-option" data-action="set-theme" data-arg="${t.key}" data-set-theme="${t.key}" aria-pressed="${state.theme === t.key ? 'true' : 'false'}">
              <span class="theme-option-radio ${state.theme === t.key ? 'checked' : ''}"></span>
              <span class="theme-option-label">${escapeHTML(t.label)}</span>
              ${t.sub ? `<span class="theme-option-sub">${escapeHTML(t.sub)}</span>` : ''}
            </button>
          `).join('')}
        </div>
      </div>

      <div class="settings-section">
        <h2 class="h2">Text size</h2>
        <p class="muted">Makes the words bigger on every screen of PATGo. Certificates and CSV files stay the same.</p>
        <div class="theme-options">
          ${textSizes.map(t => `
            <button class="theme-option" data-action="set-text-size" data-arg="${t.key}" data-set-text-size="${t.key}" aria-pressed="${state.textSize === t.key ? 'true' : 'false'}">
              <span class="theme-option-radio ${state.textSize === t.key ? 'checked' : ''}"></span>
              <span class="theme-option-label text-size-sample-${t.key}">${escapeHTML(t.label)}</span>
            </button>
          `).join('')}
        </div>
      </div>

      ${renderTabletSettingsHTML()}
      ${typeof businessColoursHTML === 'function' ? businessColoursHTML() : ''}
      ${typeof setMotion !== 'function' ? '' : `<div class="settings-section">
        <h2 class="h2">Animations</h2>
        <p class="muted">The PATGo plug as you open it for the first time each day, while something is loading, and when a job is finished, a certificate is made or work is sent. Never on the testing screen. Tap the opening to skip it. If your device is set to reduce motion, they&rsquo;re off already.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Show animations</div>
            <div class="toggle-row-sub">${state.motionEnabled ? 'On' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="motion-toggle" data-change-action="motion" aria-label="Show animations" ${state.motionEnabled ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>`}
      <div class="settings-section">
        <h2 class="h2">Haptics</h2>
        <p class="muted">Vibration on pass, fail, and copy actions. Turn off if you find it distracting or if it's too aggressive on your device.</p>
        <p class="muted" style="margin-top:8px">Note: iPhones on iOS 26.5 or later no longer allow apps like this one to trigger vibration from the web. On those phones the on-screen flash still confirms every action, and you can switch on Sound feedback below for an audible cue.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Haptic feedback</div>
            <div class="toggle-row-sub">${state.hapticsEnabled ? 'On' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="haptics-toggle" data-change-action="haptics" ${state.hapticsEnabled ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>

      <div class="settings-section">
        <h2 class="h2">Sound feedback</h2>
        <p class="muted">Play a short tone on pass, fail, and copy actions — a different tone for each. Useful where vibration isn't available (newer iPhones) or when you want an audible confirmation. Off by default.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Sound on pass / fail / copy</div>
            <div class="toggle-row-sub">${state.soundEnabled ? 'On' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="sound-toggle" data-change-action="sound" ${state.soundEnabled ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>

    </div>
  `;
}

// V97 (3A): Logging Options — Undo (a logging habit, per phone) and item times
// (synced in settings_work), moved out of Phone & Display, which is now only
// what is genuinely this phone's: theme, haptics, sound. The view is in
// SYNC_GENERAL_VIEWS settings_work and SYNC_NO_REPAINT_VIEWS (config.js): a pull
// must not apply or repaint item times while this page is open.
function renderSettingsLogging() {
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Logging Options')}
      <div class="settings-section">
        <h2 class="h2">Undo button</h2>
        <p class="muted">Puts <strong>${icon('undo-2')} Undo</strong> beside Copy last on the testing screen. It takes back the last item you logged — or the whole batch from Log again or Multi Pick — after asking. Only the most recent, and only while those items are untouched. This device only.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Show Undo</div>
            <div class="toggle-row-sub">${state.undoEnabled ? 'On' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="undo-toggle" data-change-action="undo" ${state.undoEnabled ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>

      <div class="settings-section">
        <h2 class="h2">Map pins for fails</h2>
        <p class="muted">Puts <strong>${icon('map-pin')} Add map pin</strong> on a failed item, and offers it for a few seconds after you log a fail. Open what3words, copy the three words for where the item is, come back and paste them. Pins show on the Overview, print with each fail under Remedial actions on the report, and can go in a Map pin column (Settings &rarr; Reports &amp; Exports &rarr; CSV Columns). Turning this off only hides the button &mdash; pins already added still show and print. This device only.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Map pins</div>
            <div class="toggle-row-sub">${state.mapPinEnabled ? 'On' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="map-pin-toggle" data-change-action="map-pin-enabled" ${state.mapPinEnabled ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>

      <div class="settings-section">
        <h2 class="h2">Item timestamps</h2>
        <p class="muted">Shows the time each item was first logged. When on, the time appears beneath the item in a job's Overview and a Time column becomes available for CSV export (switch it on under Settings → Reports &amp; Exports → CSV Columns). Since V61 the app records item times on every job whether this is on or not, so switching it on will show times for everything logged from V61 onwards — not only from the moment you switch it. This setting decides what you see and export, nothing else.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Record item times</div>
            <div class="toggle-row-sub">${state.timestampsEnabled ? 'On' : 'Off'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="timestamps-toggle" data-change-action="timestamps" ${state.timestampsEnabled ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
    </div>
  `;
}

// V87 (S12, 2C): the protection status line. Also painted IN PLACE by
// checkStorageProtection() (storage.js) into #storage-protect when the browser
// answers, so it must stay a pure function of state.storageProtection.
function storageProtectionHTML() {
  const v = state.storageProtection;
  if (v === 'protected') {
    return `<p class="muted"><strong style="color:var(--pass-word)">${icon('check')} Protected.</strong> This device won't clear PATGo's data to free up space. Keep exporting backups &mdash; protection doesn't cover a lost or broken device.</p>`;
  }
  if (v === 'not') {
    return `<p class="muted"><strong>Not protected.</strong> If this device runs short of space, it may clear PATGo's data. Using the app from its home-screen icon helps it decide to keep it. Until then, export backups regularly.</p>
        <button class="backup-action-btn" id="storage-protect-btn" data-action="storage-protect">Protect my data</button>`;
  }
  if (v === 'unsupported') {
    return `<p class="muted">This browser doesn't say whether it keeps PATGo's data when space runs short. Export backups regularly.</p>`;
  }
  return `<p class="muted">Checking&hellip;</p>`;
}

// V97 (1A): Backup & Restore holds COPIES only — the backup file, restore, the
// photo files, and the v69 apostrophe undo. Everything about SPACE (protection,
// the meter, clearing old jobs, the ages, clearing photos) is Phone Storage,
// renderSettingsStorage below.
function renderSettingsBackup() {
  // v69 (D5, Q4-A'): the apostrophe repair's undo. Shown only while a snapshot
  // exists, so the page is unchanged for anyone whose data needed no repair and
  // for everyone once they've moved on. Deliberately placed directly under
  // Export, because "put it back" and "save a copy first" are the same thought.
  const undoCount = (typeof apostropheRepairUndoCount === 'function') ? apostropheRepairUndoCount() : 0;
  const undoRepairBlock = undoCount > 0 ? `
      <div class="settings-section">
        <h2 class="h2">Apostrophe correction</h2>
        <p class="muted">This update corrected ${undoCount} saved location${undoCount === 1 ? '' : 's'} and item type${undoCount === 1 ? '' : 's'} where an apostrophe had put a stray capital in the middle of a word &mdash; for example "Bob'S Office" is now "Bob's Office". If any of them looked better the way they were, you can put them all back.</p>
        <button class="backup-action-btn" id="repair-undo-btn" data-action="repair-undo">Undo the correction</button>
      </div>
  ` : '';
  // V105 (S14): Daily snapshots. The inner part is snapshotsSectionHTML()
  // (snapshots.js), painted IN PLACE into #snapshots-block when the database
  // answers. Left out entirely if snapshots.js is missing (MAP rule 6).
  const snapshotsBlock = (typeof snapshotsSectionHTML === 'function') ? `
      <div class="settings-section">
        <h2 class="h2">Daily snapshots</h2>
        <p class="muted">Once a day, PATGo quietly keeps a copy of your jobs and settings on this device &mdash; the last ${typeof SNAPSHOT_KEEP === 'number' ? SNAPSHOT_KEEP : 7} days you changed something. You don't need to do anything. They're for undoing a mistake, not for a lost device: they live inside the app, so keep exporting backups too. Photos aren't included.</p>
        <div id="snapshots-block">${snapshotsSectionHTML()}</div>
      </div>
  ` : '';
  // V125 (6A): Export everything — top of the page. exportall.js is optional
  // (MAP rule 6): the section is left out if it didn't load.
  const exportAllBlock = (typeof exportAllOpen === 'function') ? `
      <div class="settings-section">
        <h2 class="h2">Export everything</h2>
        <p class="muted">One zip file of everything on <strong>this device</strong>: the backup, a spreadsheet for every job, every certificate already made, and your photos if you want them.</p>
        <button class="backup-action-btn primary" id="export-all-btn" data-action="export-all">${icon('upload')} Export everything (.zip)</button>
      </div>
  ` : '';
  // V152 (audit finding 1, 2B): data PATGo couldn't read, kept safe when it
  // opened (storage.js). Top of the page — while it's here it is the reason the
  // engineer came. Only while a copy is kept.
  let unreadableBlock = '';
  try {
    const kept = (typeof storeUnreadableKept === 'function') ? storeUnreadableKept() : [];
    if (kept.length) {
      const note = storeUnreadableNote();
      const when = note.at ? ` on ${escapeHTML(formatDate(note.at.slice(0, 10)))}` : '';
      const work = storeUnreadableHasWork(kept);
      unreadableBlock = `
      <div class="settings-section unreadable-section" id="unreadable-section">
        <h2 class="h2">Data PATGo couldn\u2019t read</h2>
        <p class="muted">When PATGo opened${when}, it couldn\u2019t read ${escapeHTML(storeUnreadableWords(kept))}. ${kept.length === 1 ? 'It\u2019s' : 'They\u2019re'} kept safe on this device exactly as ${kept.length === 1 ? 'it was' : 'they were'}, and PATGo started without ${kept.length === 1 ? 'it' : 'them'}.</p>
        <p class="muted">${work
          ? 'To get your work back, restore your most recent daily snapshot or backup below. If neither has it, save a copy and send it to us with Report a problem.'
          : 'PATGo went back to its standard setup for this. Restore a daily snapshot or a backup below if you want yours back.'}</p>
        <button class="backup-action-btn" id="unreadable-save" data-action="unreadable-save">${icon('upload')} Save a copy (.json)</button>
        <button class="backup-action-btn danger" id="unreadable-delete" data-action="unreadable-delete">${icon('trash-2')} Delete the kept copy</button>
      </div>`;
    }
  } catch (e) { unreadableBlock = ''; }
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Backup & Restore')}
      ${settingsHowToHTML('settingsBackup')}
      ${unreadableBlock}
      ${exportAllBlock}
      <div class="settings-section">
        <h2 class="h2">Backup</h2>
        <p class="muted" id="backup-words">${typeof syncActive === 'function' && syncActive() ? 'Save every job on this device, and all your settings, as one file. Jobs kept only in the cloud aren’t in it. Your account keeps a copy of your work too, so this is a second one that’s yours alone.' : 'Save every job on this device, and all your settings, as one file. Keep it somewhere safe — it’s the only copy if this device is lost or its data is cleared.'}</p>
        <button class="backup-action-btn primary" id="backup-export-btn" data-action="backup-export">${icon('upload')} Export backup (.json)</button>
      </div>

      ${undoRepairBlock}

      <div class="settings-section">
        <h2 class="h2">Restore</h2>
        <p class="muted">Import a previously exported backup file. <strong>This will replace all current data on this device.</strong> You'll be asked to confirm before anything is overwritten.</p>
        <input type="file" id="backup-import-file" data-change-action="backup-import-file" accept="application/json,.json" style="display:none">
        <button class="backup-action-btn danger" id="backup-import-btn" data-action="backup-import">${icon('download')} Import backup (.json)</button>
      </div>

      ${snapshotsBlock}

      ${renderPhotoBackupSection()}

      <p class="muted" style="margin:4px 16px 16px;font-size:0.75rem">Running out of space? See Settings → Data → Device Storage.</p>
    </div>
  `;
}

// V97 (1A, 2A): Phone Storage — space on this phone. Split out of Backup &
// Restore. The storage banner and the "not saved" sheet's Clear old jobs land
// here (dispatch.js), and Manage Photos / Jobs on This Phone return here when
// opened from it (settings-actions.js _MGR_RETURN_VIEWS).
function renderSettingsStorage() {
  const stats = getStorageStats();
  // v62: photos live in IndexedDB, NOT in the ~5MB localStorage budget the bar
  // above measures, so they are reported as their own line and deliberately do
  // NOT feed the percentage bar. Rolling them in would make the bar lie in both
  // directions — it would show 400% for a normal photo user, and it would imply
  // deleting photos frees the space the sessions blob is running out of.
  const photoStats = (typeof photoStatsSync === 'function') ? photoStatsSync() : { count: 0, bytes: 0 };
  // V87 (S13, 3A): amber from STORAGE_WARN_PCT (was 70), red from
  // STORAGE_BANNER_PCT (was 90) — the same point the Jobs-screen banner appears.
  const barClass = stats.pct >= STORAGE_BANNER_PCT ? 'danger' : (stats.pct >= STORAGE_WARN_PCT ? 'warn' : '');
  const fullNote = stats.pct >= STORAGE_WARN_PCT ? `
          <p class="storage-full-note" style="margin-top:10px;font-size:0.8125rem;color:var(--warn-soft-text)"><strong>Getting full (${stats.pct}%).</strong> Export a backup, then clear old jobs below to make room. When it's full, new items can't be saved.</p>` : '';
  // v14: prune suggestion — sessions exported AND older than the threshold.
  const prunable = prunableSessions();
  const ageMonths = state.pruneAgeMonths || PRUNE_AGE_DEFAULT;
  // V91 (Stage 4, 7A): signed in, old jobs are cleared when they're safe in the
  // cloud (exported or not), from Jobs on this phone — plus old photos (9A).
  const cloudOn = (typeof syncActive === 'function' && syncActive() && typeof renderJobManager === 'function');
  const tidyM = cloudOn && typeof tidyModel === 'function' ? tidyModel(false) : null;
  // V174 (7A): jobs drifting to the cloud by themselves — the age-in-months for
  // jobs has nothing left to do, so only the photo age shows (drift.js, optional).
  const drifting = !!(tidyM && tidyM.drift);
  const nothingYet = drifting ? 'No old photos are ready to come off this device right now.'
    : `Nothing older than ${ageMonths} month${ageMonths === 1 ? '' : 's'} is ready to come off this device right now.`;
  const pruneBlock = cloudOn ? `
          ${renderTidyBlock(tidyM, 'backup-tidy') || `<p class="muted" style="margin-top:10px;font-size:0.75rem">${nothingYet}</p>`}
          <button class="backup-action-btn" id="jobs-manage-btn" data-action="jm-open" style="margin-top:10px">${icon('smartphone')} Jobs on This Device ${icon('chevron-right', 'ic-trail')}</button>
          ${typeof renderCloudStorage === 'function' ? `<button class="backup-action-btn" id="cloud-storage-btn" data-action="cs-open" style="margin-top:6px">${icon('cloud')} Cloud Storage ${icon('chevron-right', 'ic-trail')}</button>` : ''}
  ` : prunable.length > 0 ? `
          <div class="prune-suggestion">
            <p class="prune-suggestion-text">${prunable.length} exported job${prunable.length === 1 ? '' : 's'} older than ${ageMonths} month${ageMonths === 1 ? '' : 's'} can be cleared to free space.</p>
            <button class="backup-action-btn" id="prune-review-btn" data-action="prune-review">Review &amp; clear…</button>
          </div>
  ` : `<p class="muted" style="margin-top:10px;font-size:0.75rem">No exported jobs older than ${ageMonths} month${ageMonths === 1 ? '' : 's'} to clear right now.</p>`;
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Device Storage')}
      <div class="settings-section">
        <h2 class="h2">Keep this app's data</h2>
        <div id="storage-protect">${storageProtectionHTML()}</div>
      </div>

      <div class="settings-section">
        <h2 class="h2">Space used</h2>
        <div class="storage-card">
          <div class="storage-stat"><span class="storage-stat-label">Jobs</span><span class="storage-stat-value">${stats.sessions}</span></div>
          <div class="storage-stat"><span class="storage-stat-label">Items recorded</span><span class="storage-stat-value">${stats.items.toLocaleString()}</span></div>
          <div class="storage-stat"><span class="storage-stat-label">Storage used</span><span class="storage-stat-value">${formatBytes(stats.bytes)}</span></div>
          <div class="storage-stat"><span class="storage-stat-label">Approx. limit</span><span class="storage-stat-value">~5 MB</span></div>
          ${photoStats.count ? `
          <div class="storage-stat"><span class="storage-stat-label">Photos</span><span class="storage-stat-value">${photoStats.count} · ${escapeHTML(formatBytes(photoStats.bytes))}</span></div>` : ''}
          <div class="storage-bar-wrap"><div class="storage-bar ${barClass}" style="width:${stats.pct}%"></div></div>
          ${fullNote}
          <p class="muted" style="margin-top:10px;font-size:0.75rem">Browsers cap local data at around 5 MB. Export a backup and clear old jobs before you get close to the limit.</p>
          ${pruneBlock}
        </div>
      </div>

      ${cloudOn && typeof driftSectionHTML === 'function' ? driftSectionHTML() : ''}

      <div class="settings-section">
        <h2 class="h2">${drifting ? 'Clear old photos after' : 'Clear old jobs after'}</h2>
        ${drifting ? '' : `<p class="muted">${cloudOn
          ? 'When a job is safe in the cloud and older than this, it\'ll be offered for removing from this device. The cloud keeps it. Nothing is ever removed without your confirmation.'
          : 'When a job has been exported and is older than this, it\'ll be offered for clearing above. Nothing is ever deleted without your confirmation.'}</p>
        <label class="label">Age in months</label>
        <input aria-label="Clear old jobs after, age in months" class="input" id="prune-age-input" type="number" inputmode="numeric" min="1" max="120" value="${ageMonths}">
        <div class="btn-row">
          <button class="btn-primary" id="prune-age-save" data-action="prune-age-save">Save</button>
        </div>`}
        ${cloudOn ? `
        <label class="label" style="margin-top:${drifting ? '0' : '14px'}">Photos older than (months)</label>
        <p class="muted" style="font-size:0.75rem;margin:0 0 6px">Photos in the cloud older than this are offered for removing from this device. A tap brings any of them back.</p>
        <input aria-label="Photos older than (months)" class="input" id="photo-age-input" type="number" inputmode="numeric" min="1" max="120" value="${state.photoAgeMonths || PHOTO_AGE_DEFAULT}">
        <div class="btn-row">
          <button class="btn-primary" id="photo-age-save" data-action="photo-age-save">Save</button>
        </div>` : ''}
      </div>

      ${renderPhotoStorageSection()}
    </div>
  `;
}

// ---------- v31: Export / Import Setup (lives on the Backup page) ----------
// Share your CONFIGURATION (presets, report settings, CSV columns, tester/cal,
// app preferences) as a small file so another device can match this one — no
// sessions are included or touched. Export uses progressive disclosure: a single
// "Share setup" button, with a collapsed "Choose what to include" list beneath
// (all on by default, so the common path is one tap). Import reads the bundle,
// confirms, and replaces only the sections it carries.
function renderSetupSection() {
  const inc = state.setupInclude || {};
  const open = !!state.setupIncludeOpen;
  const rows = SETUP_SECTIONS.map(sec => `
        <label class="setup-include-row">
          <input type="checkbox" data-change-action="setup-include-toggle" data-arg="${escapeHTML(sec.id)}" ${inc[sec.id] ? 'checked' : ''}>
          <span class="setup-include-text">
            <span class="setup-include-name">${escapeHTML(sec.label)}</span>
            <span class="setup-include-hint">${escapeHTML(sec.hint)}</span>
          </span>
        </label>`).join('');
  const errBlock = state.setupError
    ? `<p class="muted" style="color:#c0392b;margin-top:8px;font-size:0.8125rem">${escapeHTML(state.setupError)}</p>` : '';
  return `
      <div class="settings-section">
        <h2 class="h2">Share setup</h2>
        <p class="muted">Send your configuration to another phone or a new engineer so it's set up just like this one. This shares <strong>settings only</strong> — your jobs, clients and sites are never included.</p>
        <button class="backup-action-btn primary" id="setup-share-btn" data-action="setup-share">${icon('upload')} Share setup…</button>
        <button class="setup-disclose" data-action="setup-include-toggle-open" aria-expanded="${open ? 'true' : 'false'}">
          ${icon(open ? 'chevron-down' : 'chevron-right')} Choose what to include
        </button>
        ${open ? `<div class="setup-include-list">${rows}</div>` : ''}
        ${errBlock}
      </div>

      <div class="settings-section">
        <h2 class="h2">Import setup</h2>
        <p class="muted">Load a setup file from another device. This replaces the matching settings on this device (you'll see exactly what before it's applied). <strong>Your jobs are not touched.</strong></p>
        <input type="file" id="setup-import-file" data-change-action="setup-import-file" accept="application/json,.json" style="display:none">
        <button class="backup-action-btn" id="setup-import-btn" data-action="setup-import">${icon('download')} Import setup (.json)</button>
      </div>
  `;
}

// v33: Export / Import Setup now has its own page in the Data category (it used
// to be appended to the Backup page). The page body is the same self-contained
// `renderSetupSection()` block, just wrapped in a screen + standard sub-header.
function renderSettingsSetup() {
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Export / Import Setup')}
      <p class="muted" style="margin:0 16px 4px">Copy this device's configuration to another phone or a new engineer. <strong>Settings only</strong> — jobs, clients and sites are never shared.</p>
      ${renderSetupSection()}
    </div>
  `;
}


// Controls the column order, visibility, and header text used by buildCSV().
// Layout for each row: ↑ button, ↓ button, visibility checkbox, header text
// input, plus a "(default: X)" hint when the header has been customised. The
// up/down arrows are the primary reorder mechanism — they work reliably on
// iOS PWA where drag-and-drop is unreliable. The list re-renders on every
// arrow tap (via moveCsvColumn), which preserves user-edited but not yet
// saved header text by reading the DOM first.
//
// Save validates that at least one column is visible. Reset restores the
// defaults via resetCsvColumnsSettings().
//
// Changes here only affect exports; the in-app screens (entry, overview,
// edit) are unaffected by column hiding / renaming.
function renderSettingsCsv() {
  const cols = state.csvColumns;
  const rowsHtml = cols.map((c, i) => {
    const isFirst = i === 0;
    const isLast = i === cols.length - 1;
    const def = defaultHeaderFor(c.id);
    const hint = (c.header && c.header !== def)
      ? `<span class="csv-col-default-hint">Default: ${escapeHTML(def)}</span>`
      : '';
    return `
      <div class="csv-col-row" data-col-id="${escapeHTML(c.id)}">
        <div class="csv-col-row-top">
          <div class="csv-col-arrows">
            <button class="csv-col-arrow" data-action="csv-up" data-arg="${escapeHTML(c.id)}" data-csv-up="${escapeHTML(c.id)}" ${isFirst ? 'disabled' : ''} aria-label="Move up">${icon('chevron-up')}</button>
            <button class="csv-col-arrow" data-action="csv-down" data-arg="${escapeHTML(c.id)}" data-csv-down="${escapeHTML(c.id)}" ${isLast ? 'disabled' : ''} aria-label="Move down">${icon('chevron-down')}</button>
          </div>
          <label class="csv-col-vis-label">
            <input type="checkbox" class="csv-col-visible" ${c.visible ? 'checked' : ''}>
            <span>Show</span>
          </label>
        </div>
        <label class="label csv-col-header-label">Header text</label>
        <input aria-label="Header text for ${escapeHTML(def)}" class="input csv-col-header" value="${escapeHTML(c.header || def)}" placeholder="${escapeHTML(def)}">
        ${hint}
      </div>
    `;
  }).join('');

  return `
    <div class="screen">
      ${renderSettingsSubHeader('CSV Columns')}
      <div class="settings-section">
        <p class="muted" style="margin-top:0">Customise the columns on exported CSV files. Reorder with the arrows, untick "Show" to hide a column entirely, or edit the header text. These changes only affect the exported file — the app screens are unchanged.</p>
        <div class="csv-cols-list">${rowsHtml}</div>
      </div>

      <button class="btn-primary" id="settings-csv-save" data-action="settings-csv-save" style="margin-top:8px">Save</button>
      <button class="btn-secondary" id="settings-csv-reset" data-action="settings-csv-reset" style="margin-top:8px;width:100%">${icon('rotate-ccw')} Reset to defaults</button>
    </div>
  `;
}

// ---------- v56: Retest Reminders settings page ----------
// The master switch for the commercial chase-list feature, plus a plain-language
// explanation of what it does and the honest limitation that "reminders" means
// in-app surfacing (no phone notifications — those are a future PAT Cloud thing).
// When on, the per-session flag appears under each session's Edit screen, the
// "Retest due" filter appears on the Sessions list, and a banner surfaces due
// jobs. The active count is shown so the user can jump straight to the list.
// V191 (5A 7A): signed in, the same switch decides whether the Jobs list shows what's due from
// the Retests page; the per-job words below are for a phone that isn't signed in.
function renderSettingsRetest() {
  const on = state.retestRemindersEnabled;
  if (!retestsByJob()) {
    const may = typeof retestsMay === 'function' && retestsMay();
    return `
    <div class="screen">
      ${renderSettingsSubHeader('Retest Reminders')}
      ${may ? `<div class="settings-section">
        <h2 class="h2">Retests</h2>
        <p class="muted">PATGo works out when each site is due from its latest finished job. Tick a site as a <strong>Repeat site</strong> and it stays on the Retests list until you book it or say otherwise.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Show retests that are due</div>
            <div class="toggle-row-sub">${on ? 'On — on the Jobs list: overdue, this month and next month' : 'Off — Retests is still in ' + jobsTabNames().cloud}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="retest-reminders-toggle" aria-label="Show retests that are due" data-change-action="retest-reminders-toggle" ${on ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
        <button class="btn-primary" data-action="retests-open" data-arg="phone" style="width:100%;margin-top:12px">Open Retests</button>
      </div>
      <div class="settings-section">
        <h2 class="h2">How it works</h2>
        <p class="muted">Tick Repeat site in ${escapeHTML(clientsPath())}, on the site’s page in Retests, or in a job’s settings while this switch is on. A retest is due for a whole month, and shows from the 1st of the month before.</p>
        <p class="muted" style="margin-top:8px">With no signal you see the list as it was last read, and any marks you make are sent when there’s a signal.</p>
      </div>` : `<div class="settings-section"><p class="muted" style="margin:0">Your business looks after retests. The work comes to you as planned jobs.</p></div>`}
    </div>`;
  }
  const activeCount = on ? activeRetestCount() : 0;
  const defMonths = defaultRetestMonths();
  const viewLink = (on && activeCount > 0) ? `
      <div class="settings-section">
        <button class="btn-primary" data-action="open-retest-reminders" style="width:100%">View ${activeCount} retest reminder${activeCount === 1 ? '' : 's'}</button>
      </div>
  ` : '';
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Retest Reminders')}
      <div class="settings-section">
        <h2 class="h2">Retest reminders</h2>
        <p class="muted">A chase list to help you win repeat work. Flag a job you'd like to rebook, and when it comes due the app reminds you to contact the customer and book the retest. Built for solo and commercial engineers who own the client relationship.</p>
        <div class="toggle-row">
          <div class="toggle-row-text">
            <div class="toggle-row-title">Enable retest reminders</div>
            <div class="toggle-row-sub">${on ? 'On' : 'Off — the feature is hidden everywhere'}</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="retest-reminders-toggle" data-change-action="retest-reminders-toggle" ${on ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
      ${on ? `
      <div class="settings-section">
        <h2 class="h2">How it works</h2>
        <p class="muted">Open any job, tap <strong>Job settings</strong>, and switch on <strong>Remind me to chase this for retest</strong>. Only the jobs you flag appear on your chase list — so subcontract work and one-offs never clutter it.</p>
        <p class="muted" style="margin-top:8px">A retest is due for a whole month: a job tested on 30 September with a 12-month interval is due <strong>September</strong> the following year. The interval is taken from your Certificate Content default (currently <strong>${defMonths} month${defMonths === 1 ? '' : 's'}</strong>) at the moment you flag it, and you can change it per job.</p>
        <p class="muted" style="margin-top:8px">The job joins your chase list on the <strong>1st of the month before</strong> it's due, so you have a full month to ring the customer. A banner appears on your Jobs screen and the job shows a ${icon('bell')} chip: <em>due next month</em>, <em>due this month</em>, then <em>overdue</em> from the 1st of the month after.</p>
        <p class="muted" style="margin-top:8px">When you've contacted the customer, mark the job <strong>Rebooked</strong> or <strong>Declined</strong> to clear it from the list.</p>
      </div>
      <div class="settings-section">
        <p class="muted" style="margin:0"><strong>Note:</strong> reminders show inside the app when you open it — they aren't push notifications to your phone.</p>
      </div>
      ` : ''}
      ${viewLink}
    </div>
  `;
}
// ---------- V100: Reminders (Phone & Display — 7A) ----------
// Three per-phone choices, each a plain <select> that saves on change. Words
// shared by the page and the row summary live in REMINDER_LABELS so the two
// can't disagree.
const REMINDER_LABELS = {
  exportAfter: { off: 'Off', '1h': '1 hour after finishing', '4h': '4 hours after finishing', morning: 'The next morning (8am)' },
  unlockedAt: { off: 'Off', '16': 'From 4pm', '17': 'From 5pm', '18': 'From 6pm', '19': 'From 7pm', '20': 'From 8pm' },
  backupDays: { off: 'Off', '3': 'Every 3 days', '7': 'Every 7 days', '14': 'Every 14 days', '30': 'Every 30 days' },
};
function reminderSettingsSummary() {
  const r = normaliseReminders(state.reminders);
  const on = [];
  if (r.exportAfter !== 'off') on.push('Not exported');
  if (unlockedReminderAt().at !== 'off') on.push('Unfinished jobs');   // V171 (8B): always on for a team's Engineer
  const backup = r.backupDays === 'off' ? 'Backups off' : `Backups every ${r.backupDays} days`;
  return (on.length ? on.join(' · ') + ' · ' : '') + backup;
}
function _reminderSelect(id, field, action, list, label, value) {
  const r = normaliseReminders(state.reminders);
  const cur = value == null ? r[field] : value;
  const opts = list.map(v => `<option value="${v}"${cur === v ? ' selected' : ''}>${escapeHTML(REMINDER_LABELS[field][v])}</option>`).join('');
  // V120: the heading above is not a <label>, so the select carries its own spoken name.
  return `<select class="input" id="${id}" aria-label="${escapeHTML(label || '')}" data-change-action="${action}">${opts}</select>`;
}
// V171 (8B): an Engineer in a team picks the time, but not Off — the office
// can only make a job's certificate once it's locked.
function _reminderUnlockedHTML() {
  const team = (typeof businessTeamEngineer === 'function') ? businessTeamEngineer() : '';
  if (!team) return _reminderSelect('remind-unlocked', 'unlockedAt', 'remind-unlocked', REMINDER_UNLOCKED_CHOICES, 'Jobs not finished');
  const at = unlockedReminderAt().at;
  return _reminderSelect('remind-unlocked', 'unlockedAt', 'remind-unlocked', REMINDER_UNLOCKED_CHOICES.filter(v => v !== 'off'), 'Jobs not finished', at) +
    `<p class="muted pm-note" id="remind-unlocked-team">Always on in ${escapeHTML(team)} &mdash; the office makes each job&rsquo;s certificate once it&rsquo;s finished.</p>`;
}
function renderSettingsReminders() {
  return `
    <div class="screen">
      ${renderSettingsSubHeader('Reminders')}
      <div class="settings-section">
        <h2 class="h2">Finished but not exported</h2>
        <p class="muted">A reminder on the Jobs screen when a job you've finished still has no certificate and no CSV export. Making the certificate (Download or Share from the preview) or exporting the CSV clears it. Jobs finished before this version don't count.</p>
        ${_reminderSelect('remind-export', 'exportAfter', 'remind-export', REMINDER_EXPORT_CHOICES, 'Finished but not exported')}
      </div>
      <div class="settings-section">
        <h2 class="h2">Jobs not finished</h2>
        <p class="muted">From this time each day, a reminder on the Jobs screen if any job on this device is not finished &mdash; a nudge to finish the day's work.</p>
        ${_reminderUnlockedHTML()}
      </div>
      <div class="settings-section">
        <h2 class="h2">Backup reminder</h2>
        <p class="muted">How often the Jobs screen reminds you to export a backup file.</p>
        ${_reminderSelect('remind-backup', 'backupDays', 'remind-backup', REMINDER_BACKUP_CHOICES, 'Backup reminder')}
      </div>
      <div class="settings-section">
        <p class="muted" style="margin:0 0 10px">Reminders show inside the app when you open it &mdash; they aren't notifications on your phone. Each one's &times; hides it for the rest of the day. These settings are for this device only.</p>
        ${settingsPageVisible('settingsRetest') ? `<button class="btn-secondary" style="width:100%" data-action="settings-page" data-arg="settingsRetest">${icon('bell')} Retest reminders ${icon('chevron-right', 'ic-trail')}</button>` : ''}
      </div>
    </div>
  `;
}

// V190: the client and site add / edit sheets, as a function — Settings → Clients draws it,
// and so does the Retests page's site page (7A: change them there, the same rules).
function renderClientSiteDialogHTML() {
  const cd = state.clientsPage.clientDialog;
  const sd = state.clientsPage.siteDialog;
  let dialog = '';
  if (cd.mode) {
    const title = cd.mode === 'add' ? 'Add client' : 'Edit client';   // V188: name + contact
    dialog = `
      <div class="modal-backdrop" id="client-dialog-backdrop" data-action="client-dialog-cancel" style="z-index:300"></div>
      <div class="bulk-sheet" style="z-index:301" role="dialog" aria-label="${title}">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">${title}</h3>
          <button class="fail-close-btn" id="client-dialog-cancel" data-action="client-dialog-cancel" aria-label="Cancel">×</button>
        </div>
        <div class="sheet-scroll" id="client-dialog-body">
        <label class="label">Client name</label>
        <input aria-label="Client name" class="input" id="client-dialog-input" data-input-action="client-name" value="${escapeHTML(cd.name)}" placeholder="e.g. Acme Ltd" autofocus>
        ${placeDetailsFormHTML(cd.det, false, true)}
        </div>
        <button class="btn-primary" id="client-dialog-confirm" data-action="client-dialog-confirm" style="margin-top:14px">${cd.mode === 'add' ? 'Add' : 'Save'}</button>
      </div>
    `;
  } else if (sd.mode) {
    const title = sd.mode === 'add' ? 'Add site' : 'Edit site';   // V98: name + notes
    const parent = sd.mode === 'add' ? clientById(sd.clientId) : (siteById(sd.editingId) ? clientById(siteById(sd.editingId).clientId) : null);
    const parentLine = parent ? `<p class="muted" style="margin:0 0 12px">Client: ${escapeHTML(parent.name)}</p>` : '';
    dialog = `
      <div class="modal-backdrop" id="site-dialog-backdrop" data-action="site-dialog-cancel" style="z-index:300"></div>
      <div class="bulk-sheet" style="z-index:301" role="dialog" aria-label="${title}">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">${title}</h3>
          <button class="fail-close-btn" id="site-dialog-cancel" data-action="site-dialog-cancel" aria-label="Cancel">×</button>
        </div>
        <div class="sheet-scroll" id="site-dialog-body">
        ${parentLine}
        <label class="label">Site name</label>
        <input aria-label="Site name" class="input" id="site-dialog-input" data-input-action="site-name" value="${escapeHTML(sd.name)}" placeholder="e.g. Unit 4, Head Office" autofocus>
        <label class="label" style="margin-top:12px">Site notes <span class="hint">(optional &mdash; only for you, never printed)</span></label>
        <textarea aria-label="Site notes (optional)" class="textarea" id="site-dialog-notes" data-input-action="site-dialog-notes" maxlength="${SITE_NOTES_MAX}" rows="4" placeholder="Door codes, difficult locations, reminders">${escapeHTML(sd.notes || '')}</textarea>
        ${placeDetailsFormHTML(sd.det, true, true, !parent)}
        </div>
        <button class="btn-primary" id="site-dialog-confirm" data-action="site-dialog-confirm" style="margin-top:14px">${sd.mode === 'add' ? 'Add' : 'Save'}</button>
      </div>
    `;
  }
  return dialog;
}

// Bottom-sheet dialogs (one at a time). Client add/rename, then site add/rename, then Move.
// V195: a function of its own — the wide page (places.js renderPlacesWide) draws them too.
function renderClientsDialogHTML() {
  let dialog = '';
  const ad = state.clientsPage.assignDialog;
  const clientSite = renderClientSiteDialogHTML();   // V190: also drawn over the Retests page (retests.js)
  if (clientSite) {
    dialog = clientSite;
  } else if (ad.siteId) {
    // v26 (Q3=B): assign / move a site to a client. Two stages in one sheet:
    // (1) pick/type the target client; (2) if a same-named site already exists
    // under that client, a Merge / Keep both / Cancel choice (Q14=B).
    const movingSite = siteById(ad.siteId);
    const movingName = movingSite ? movingSite.name : '';
    if (ad.clash) {
      const target = clientById(ad.clash.targetClientId);
      const keepName = movingSite ? nextFreeSiteName(ad.clash.targetClientId, movingSite.name) : '';
      dialog = `
        <div class="modal-backdrop" id="assign-dialog-backdrop" data-action="site-assign-cancel" style="z-index:300"></div>
        <div class="bulk-sheet" style="z-index:301" role="dialog" aria-label="Site name clash">
          <div class="bulk-sheet-handle"></div>
          <div class="bulk-sheet-header">
            <span class="fail-close-spacer"></span>
            <h3 class="bulk-sheet-title">Name already used</h3>
            <button class="fail-close-btn" data-action="site-assign-cancel" aria-label="Cancel">×</button>
          </div>
          <p class="muted" style="margin:0 0 14px">${escapeHTML(target ? target.name : 'That client')} already has a site called "${escapeHTML(movingName)}". What would you like to do?</p>
          <button class="btn-primary" data-action="site-assign-merge" style="margin-bottom:10px">Merge into the existing site</button>
          <button class="btn-secondary" data-action="site-assign-keepboth" style="margin-bottom:10px">Keep both — rename to "${escapeHTML(keepName)}"</button>
          <button class="link-btn" data-action="site-assign-cancel">Cancel</button>
        </div>
      `;
    } else {
      dialog = `
        <div class="modal-backdrop" id="assign-dialog-backdrop" data-action="site-assign-cancel" style="z-index:300"></div>
        <div class="bulk-sheet" style="z-index:301" role="dialog" aria-label="Assign site to client">
          <div class="bulk-sheet-handle"></div>
          <div class="bulk-sheet-header">
            <span class="fail-close-spacer"></span>
            <h3 class="bulk-sheet-title">Assign "${escapeHTML(movingName)}"</h3>
            <button class="fail-close-btn" data-action="site-assign-cancel" aria-label="Cancel">×</button>
          </div>
          <label class="label">Client</label>
          <input aria-label="Client" class="input" id="assign-dialog-input" value="${escapeHTML(ad.name)}" placeholder="Type or pick a client" list="assign-client-list" autofocus>
          <datalist id="assign-client-list">
            ${sortedClients().map(c => `<option value="${escapeHTML(c.name)}"></option>`).join('')}
          </datalist>
          <button class="btn-primary" data-action="site-assign-confirm" style="margin-top:14px">Assign</button>
        </div>
      `;
    }
  }
  return dialog;
}

// Lists clients; tapping a client expands it to show its sites with add /
// rename / delete. Add / rename use a bottom-sheet (the same .bulk-sheet
// pattern used elsewhere) so the flow matches the rest of the app and works
// reliably on iOS PWA. Deleting confirms first (and a client delete warns about
// its sites). Nothing here changes any saved session's stored site text.
function renderSettingsClients() {
  // V176: a business's shared list, when that is the one picked (places.js, optional).
  const shared = (typeof placesScope === 'function') ? placesScope() : '';
  if (typeof officeWide === 'function' && officeWide() && typeof renderPlacesWide === 'function') return renderPlacesWide(shared);   // V195: a table
  if (shared) return renderPlacesPage(shared);
  const clients = sortedClients();

  const emptyState = clients.length === 0
    ? emptyStateHTML('building-2', 'No clients yet',
        'Add a client below, then add the sites you test at — they\'ll appear as quick picks when you start a new job.')
    : '';

  const listHtml = clients.map(c => {
    const expanded = state.clientsPage.expandedClientId === c.id;
    const sites = sitesForClient(c.id);
    const siteCount = sites.length;
    const sub = [siteCount === 0 ? 'No sites' : `${siteCount} site${siteCount === 1 ? '' : 's'}`, placeCertWords(c), placeContactLine(c)].filter(Boolean).join(' · ');   // V188: + the contact

    // V98.1: the 📝 goes BEFORE the name — .client-site-name ends in an ellipsis,
    // so a marker after a long name was cut off (found by Peter on a real phone).
    const sitesBlock = expanded ? `
      <div class="client-sites">
        ${sites.length ? sites.map(s => `
          <div class="client-site-row">
            <span class="client-site-main"><span class="client-site-name">${siteNotesOf(s) ? `<span class="site-notes-mark" title="Has site notes">${icon('list')}</span> ` : ''}${escapeHTML(s.name)}</span>${placeRegularChipHTML(s)}</span>
            <div class="client-site-actions">
              <button class="link-btn" data-action="site-assign" data-arg="${escapeHTML(s.id)}">Move</button>
              <button class="link-btn" data-action="site-rename" data-arg="${escapeHTML(s.id)}" data-site-rename="${escapeHTML(s.id)}">Edit</button>
              <button class="link-btn danger" data-action="site-delete" data-arg="${escapeHTML(s.id)}" data-site-delete="${escapeHTML(s.id)}">${icon('trash-2')} Delete</button>
            </div>
          </div>
        `).join('') : `<p class="muted" style="margin:4px 0 8px">No sites for this client yet.</p>`}
        <button class="btn-secondary client-add-site-btn" data-action="site-add" data-arg="${escapeHTML(c.id)}" data-site-add="${escapeHTML(c.id)}">+ Add site</button>
      </div>
    ` : '';

    return `
      <div class="client-card${expanded ? ' expanded' : ''}">
        <button class="client-head" data-action="client-toggle" data-arg="${escapeHTML(c.id)}" data-client-toggle="${escapeHTML(c.id)}">
          <span class="client-head-text">
            <span class="client-head-name">${escapeHTML(c.name)}</span>
            <span class="client-head-sub">${escapeHTML(sub)}</span>
          </span>
          <span class="client-head-chevron">${icon(expanded ? 'chevron-down' : 'chevron-right')}</span>
        </button>
        <div class="client-head-actions">
          <button class="link-btn" data-action="client-rename" data-arg="${escapeHTML(c.id)}" data-client-rename="${escapeHTML(c.id)}">Edit</button>
          <button class="link-btn danger" data-action="client-delete" data-arg="${escapeHTML(c.id)}" data-client-delete="${escapeHTML(c.id)}">${icon('trash-2')} Delete</button>
        </div>
        ${sitesBlock}
      </div>
    `;
  }).join('');

  // v26 (Q2=A / Q11=A): sites with no client, grouped under "Unassigned" at the
  // bottom. Each offers "Assign to client…" (Q3=B). Rename/Delete still apply.
  const orphans = unassignedSites();
  const unassignedHtml = orphans.length ? `
    <div class="client-card unassigned-card">
      <div class="client-head client-head-static">
        <span class="client-head-text">
          <span class="client-head-name">Unassigned</span>
          <span class="client-head-sub">${orphans.length} site${orphans.length === 1 ? '' : 's'} with no client</span>
        </span>
      </div>
      <div class="client-sites">
        ${orphans.map(s => `
          <div class="client-site-row">
            <span class="client-site-main"><span class="client-site-name">${siteNotesOf(s) ? `<span class="site-notes-mark" title="Has site notes">${icon('list')}</span> ` : ''}${escapeHTML(s.name)}</span>${placeRegularChipHTML(s)}</span>
            <div class="client-site-actions">
              <button class="link-btn" data-action="site-assign" data-arg="${escapeHTML(s.id)}">Assign to client…</button>
              <button class="link-btn" data-action="site-rename" data-arg="${escapeHTML(s.id)}" data-site-rename="${escapeHTML(s.id)}">Edit</button>
              <button class="link-btn danger" data-action="site-delete" data-arg="${escapeHTML(s.id)}" data-site-delete="${escapeHTML(s.id)}">${icon('trash-2')} Delete</button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  ` : '';

  const dialog = renderClientsDialogHTML();

  // v20: rebuild-from-sessions action. Only worth showing when there are
  // sessions to scan. Non-destructive (adds missing clients/sites; never edits
  // or removes existing ones), so safe to offer alongside the manual list.
  const rebuildBlock = state.sessions.length ? `
    <div class="settings-section">
      <button class="preset-action-btn" id="clients-rebuild-btn" data-action="clients-rebuild">${icon('rotate-cw')} Rebuild from my jobs</button>
      <p class="muted" style="margin:8px 0 0;font-size:0.75rem">Scans every saved job and adds any client or site that isn't already listed. Useful after importing jobs. It only adds — it never changes or removes what's here.</p>
    </div>
  ` : '';

  return `
    <div class="screen">
      ${renderSettingsSubHeader('Clients')}
      ${typeof placesPickerHTML === 'function' ? placesPickerHTML() : ''}
      <div class="settings-section">
        <p class="muted" style="margin-top:0">Your clients and the sites you test at. These appear as quick picks on the New job screen. Editing or deleting here never changes jobs you've already saved.</p>
        <button class="btn-primary" id="client-add-btn" data-action="client-add" style="margin-top:4px">+ Add client</button>
      </div>
      ${typeof tidySectionHTML === 'function' ? tidySectionHTML('') : ''}
      ${emptyState}
      <div class="clients-list">${listHtml}${unassignedHtml}</div>
      ${rebuildBlock}
      ${dialog}
      ${typeof tidySheetHTML === 'function' ? tidySheetHTML('') : ''}
    </div>
  `;
}

function renderSettingsReport(part) {
  const rs = state.reportSettings;
  // V170 (R81 1A 2B): in a business of more than one, the certificate is the
  // business's — only its Owner and Office change it. An Engineer or Team leader
  // sees why, and no form (business.js businessCertReadOnly).
  const roBiz = (typeof businessCertReadOnly === 'function') ? businessCertReadOnly() : '';
  if (roBiz) {
    return `
      <div class="screen">
        ${renderSettingsSubHeader(part === 'content' ? 'Certificate Content' : 'Company & Branding')}
        <p class="muted" id="cert-biz-ro">Certificates for ${escapeHTML(roBiz)} are set by its Owner or Office, so every certificate the business makes looks the same and is numbered in one series. Ask them if something needs changing.</p>
      </div>`;
  }
  // Reusable toggle-row builder matching the SQP / Multi Pick markup. `id` is the
  // checkbox id (and its data-change-action). `on` is current state.
  const toggle = (id, title, on, sub) => `
    <div class="toggle-row">
      <div class="toggle-row-text">
        <div class="toggle-row-title">${escapeHTML(title)}</div>
        <div class="toggle-row-sub">${escapeHTML(sub || (on ? 'On' : 'Off'))}</div>
      </div>
      <label class="toggle-switch">
        <input type="checkbox" id="${id}" data-change-action="${id}" ${on ? 'checked' : ''}>
        <span class="toggle-slider"></span>
      </label>
    </div>`;

  // Logo preview (if set) with a Remove button; otherwise a file picker.
  const logoBlock = rs.logo
    ? `<div class="report-logo-preview"><img src="${escapeHTML(rs.logo)}" alt="Company logo" style="max-width:160px;max-height:80px;display:block;margin:8px 0;border-radius:6px"></div>
       <button class="preset-action-btn preset-action-danger" id="report-logo-remove" data-action="report-logo-remove">${icon('trash-2')} Remove logo</button>`
    : `<button class="preset-action-btn" id="report-logo-pick-btn" data-action="report-logo-pick">${icon('upload')} Upload logo</button>`;
  const logoError = state.reportSettingsError
    ? `<p class="muted" style="color:#c0392b;margin-top:8px;font-size:0.75rem">${escapeHTML(state.reportSettingsError)}</p>`
    : '';

  // v36: live preview of the next certificate number from the current prefix +
  // counter + padding (matches the stamping logic in report.js).
  const certPreview = certNextPreview(rs);

  // v36: saved templates list — each row applies / renames / deletes. Empty
  // state nudges the user to save their first one.
  const templatesBlock = (state.reportTemplates && state.reportTemplates.length)
    ? `<div class="template-list">${state.reportTemplates.map(t => `
        <div class="template-row">
          <span class="template-name">${escapeHTML(t.name)}</span>
          <span class="template-actions">
            <button class="preset-action-btn" data-action="report-template-apply" data-arg="${escapeHTML(t.id)}">Apply</button>
            <button class="preset-action-btn" data-action="report-template-rename" data-arg="${escapeHTML(t.id)}">Rename</button>
            <button class="preset-action-btn preset-action-danger" data-action="report-template-delete" data-arg="${escapeHTML(t.id)}">${icon('trash-2')} Delete</button>
          </span>
        </div>`).join('')}</div>`
    : `<p class="muted" style="font-style:italic">No templates yet.</p>`;

  const retestMonthsVal = rs.retestMonths == null ? '' : String(rs.retestMonths);

  // v34: signature block. Preview + Replace/Remove when set; Draw + Upload
  // buttons when not. The position segmented control only shows when a signature
  // exists (no point choosing a side for nothing).
  const sigBlock = rs.signature
    ? `<div class="report-sig-preview"><img src="${escapeHTML(rs.signature)}" alt="Signature" style="max-width:200px;max-height:70px;display:block;margin:8px 0;border-radius:6px;background:#fff;padding:4px"></div>
       <div class="btn-row">
         <button class="preset-action-btn" data-action="signature-draw">${icon('signature')} Draw again</button>
         <button class="preset-action-btn" data-action="signature-upload">${icon('upload')} Upload</button>
       </div>
       <button class="preset-action-btn preset-action-danger" data-action="signature-remove" style="margin-top:8px">${icon('trash-2')} Remove signature</button>`
    : `<div class="btn-row">
         <button class="preset-action-btn" data-action="signature-draw">${icon('signature')} Draw signature</button>
         <button class="preset-action-btn" data-action="signature-upload">${icon('upload')} Upload image</button>
       </div>`;
  const sigPositionControl = (rs.signature || (rs.signBy === 'engineer' && typeof signSwitchMay === 'function' && signSwitchMay()))   // V182: the engineers' print on that side too
    ? `<label class="label" style="margin-top:12px">Position on the report</label>
       <div class="sig-position-row">
         <button class="sig-position-btn ${rs.signaturePosition !== 'right' ? 'active' : ''}" aria-pressed="${rs.signaturePosition !== 'right' ? 'true' : 'false'}" data-action="signature-position" data-arg="left">Left</button>
         <button class="sig-position-btn ${rs.signaturePosition === 'right' ? 'active' : ''}" aria-pressed="${rs.signaturePosition === 'right' ? 'true' : 'false'}" data-action="signature-position" data-arg="right">Right</button>
       </div>`
    : '';

  // V117 (1A): the one long page is now two — Company & Branding (this view,
  // 'settingsReport', kept so the preview's deep-link and Back are unchanged, 3A)
  // and Certificate Content ('settingsReportContent'). Every section is moved
  // byte-for-byte from the V116 page. Both halves edit the same
  // state.reportSettings and share one Save (saveReportSettingsForm), which saves
  // the WHOLE object; the other half's fields are just not on screen, so
  // captureReportTextInputs leaves them alone (it guards every lookup).
  // ⚠ "A report settings page is open" = REPORT_SETTINGS_VIEWS (config.js), never
  // the 'settingsReport' view alone — sync must hold off on BOTH halves.
  if (part === 'content') {
    return `
      <div class="screen" id="cert-form">
        ${renderSettingsSubHeader('Certificate Content')}
        ${typeof businessCertWhoseHTML === 'function' ? businessCertWhoseHTML() : ''}
      ${settingsHowToHTML('settingsReportContent')}

        <div class="settings-section">
          <h2 class="h2">What to include</h2>
          ${toggle('report-show-engineer', 'Engineer name', rs.showEngineer)}
          ${toggle('report-show-instrument', 'Test instrument', rs.showInstrument)}
          ${toggle('report-show-calibration', 'Calibration details', rs.showCalibration)}
          ${toggle('report-show-fails', 'List failed items', rs.showFails, rs.showFails ? 'All items listed' : 'Passes only')}
          ${(state.readingsEnabled || (typeof rulesAnyReadings === 'function' && rulesAnyReadings())) ? toggle('report-show-readings', 'Test readings', rs.showReadings, rs.showReadings ? 'Readings columns shown when recorded' : 'Readings kept off the certificate') : ''}
          ${toggle('report-show-duration', 'Testing time', rs.showDuration, rs.showDuration ? 'Prints how long the job took' : 'Kept off the certificate')}
          ${toggle('report-show-photos', 'Photos', rs.showPhotos, rs.showPhotos ? 'Photo pages added after the declaration' : 'Kept off the certificate')}
          ${rs.showPhotos ? `<p class="muted" style="margin-left:16px">Any photos you've taken are added at the end of the report, under the asset they belong to. The certificate itself doesn't change. Photos are made smaller for printing so the file stays small enough to send — on a very big job they're made smaller still, and past 150 photos the report says clearly that not all of them are shown.</p>` : ''}
          ${toggle('report-show-remedial', 'Remedial actions', rs.showRemedial, rs.showRemedial ? 'Every fail listed at the end of the report' : 'Kept off the certificate')}
          ${rs.showRemedial ? `<div style="margin-left:16px">
            <p class="muted">A section at the end listing every failed item with its reason. Fails with a photo are shown with it when Photos is on (the photos then appear here, not on separate photo pages); the rest are listed together. Nothing is added to a job with no fails.</p>
            ${toggle('report-remedial-action', 'Action line', rs.remedialActionOn !== false, rs.remedialActionOn !== false ? 'Printed under the heading' : 'Hidden')}
            ${rs.remedialActionOn !== false ? `<textarea aria-label="Remedial action line" class="textarea" id="report-remedial-text" style="min-height:70px">${escapeHTML(rs.remedialActionText || '')}</textarea>` : ''}
          </div>` : ''}
          ${toggle('report-declaration', 'Declaration line', rs.declaration)}
          ${toggle('report-show-appcredit', 'PATGo credit line', rs.showAppCredit, rs.showAppCredit ? 'Shown at the foot of the report' : 'Hidden')}
          <div style="margin-left:16px${rs.showAppCredit ? '' : ';opacity:.5'}">
            ${toggle('report-show-footerlogo', 'Show PATGo logo', rs.showFooterLogo, rs.showFooterLogo ? 'Small logo beside the credit line' : 'Text only')}
          </div>
        </div>

        <div class="settings-section">
          <h2 class="h2">Recommended retest</h2>
          <p class="muted">Optional. When on, the report shows the month the retest is due (the month of the test plus the months below &mdash; for example <strong>September 2027</strong>). This is a guidance figure for your client — the IET Code of Practice sets no fixed interval and recommends a risk-based assessment.</p>
          ${toggle('report-retest-enabled', 'Show recommended retest', rs.retestEnabled)}
          <label class="label" style="margin-top:12px">Retest period (months)</label>
          <input aria-label="Retest period (months)" class="input" id="report-retest-months" type="number" inputmode="numeric" min="1" max="120" value="${escapeHTML(retestMonthsVal)}" placeholder="e.g. 12"${rs.retestEnabled ? '' : ' disabled style="opacity:.5"'}>
        </div>

        <div class="settings-section">
          <h2 class="h2">Declaration text</h2>
          <p class="muted">Printed above the signature line when the declaration is on. Edit to your own wording.</p>
          <textarea aria-label="Declaration text" class="textarea" id="report-declaration-text" style="min-height:90px">${escapeHTML(rs.declarationText)}</textarea>
        </div>

        <div class="settings-section">
          <h2 class="h2">PDF file name</h2>
          <p class="muted">Sets the name each report file is saved with. Tap a chip to insert a detail that fills in automatically for each job. You can still rename any single report just before sharing it.</p>
          <input aria-label="PDF file name" class="input" id="report-filename-pattern" value="${escapeHTML(rs.reportFilenamePattern || REPORT_FILENAME_DEFAULT)}" placeholder="${escapeHTML(REPORT_FILENAME_DEFAULT)}" autocapitalize="off" autocomplete="off" spellcheck="false">
          <div class="filename-token-chips">
            ${REPORT_FILENAME_TOKENS.map(t =>
              `<button type="button" class="filename-token-chip" data-action="report-filename-token" data-arg="${escapeHTML(t)}">${escapeHTML(t.replace(/[{}]/g, ''))}</button>`
            ).join('')}
          </div>
          <p class="muted" style="font-size:0.75rem;margin-top:6px">Underscores become spaces, characters a file name can't hold are left out, and the date is written day first &mdash; for example <code>PAT Report Office 28-09-2026.pdf</code>.</p>
        </div>

        <div class="settings-section">
          <h2 class="h2">Certificate numbers</h2>
          <p class="muted">Optional. When on, each job gets a unique certificate number the first time you produce its report — built from your prefix and a counter. The number is kept with that job, so re-generating the report always shows the same number.</p>
          ${toggle('report-cert-enabled', 'Use certificate numbers', rs.certEnabled)}
          <div${rs.certEnabled ? '' : ' style="opacity:.5"'}>
            <label class="label" style="margin-top:12px">Prefix</label>
            <input aria-label="Certificate number prefix" class="input" id="report-cert-prefix" data-input-action="report-cert-live" value="${escapeHTML(rs.certPrefix || '')}" placeholder="e.g. BPS- or BPS-{year}-" autocapitalize="characters" autocomplete="off" spellcheck="false"${rs.certEnabled ? '' : ' disabled'}>
            <p class="muted" style="font-size:0.75rem;margin-top:4px">Use <code>{year}</code> to insert the test year, e.g. <code>BPS-{year}-</code> → <code>BPS-2026-0001</code>.</p>
            <div class="cert-number-row">
              <div>
                <label class="label">Digits</label>
                <input aria-label="Certificate number digits" class="input" id="report-cert-padding" data-input-action="report-cert-live" type="number" inputmode="numeric" min="0" max="10" value="${escapeHTML(String(rs.certPadding))}"${rs.certEnabled ? '' : ' disabled'}>
              </div>
              <div>
                <label class="label">Next number</label>
                <input aria-label="Next certificate number" class="input" id="report-cert-next" data-input-action="report-cert-live" type="number" inputmode="numeric" min="1" value="${escapeHTML(String(rs.certNextNumber))}"${rs.certEnabled ? '' : ' disabled'}>
              </div>
            </div>
            ${state.reportCertBad ? `<p class="pm-note pm-error" id="report-cert-bad" role="alert">${escapeHTML(state.reportCertBad)}</p>` : ''}
            <p class="muted" style="font-size:0.75rem;margin-top:8px">Next certificate will look like: <strong id="report-cert-looks">${escapeHTML(certPreview)}</strong></p>
          </div>
        </div>

        <div class="settings-section">
          <h2 class="h2">Templates</h2>
          <p class="muted">Save your current report settings as a named template, then switch between them. Applying a template replaces all your report settings on both pages — including the logo, signature, colours and look on Company &amp; Branding.</p>
          ${templatesBlock}
          <button class="preset-action-btn" data-action="report-template-save-new" style="margin-top:10px">Save current settings as template…</button>
        </div>

        <div class="cl-save">${typeof certPreviewButtonHTML === 'function' ? certPreviewButtonHTML() : ''}<button class="btn-primary" id="settings-report-save" data-action="settings-report-save" style="margin-top:8px">Save</button></div>
      </div>
    `;
}
  return `
    <div class="screen" id="cert-form">
      ${renderSettingsSubHeader('Company & Branding')}
      ${typeof businessCertWhoseHTML === 'function' ? businessCertWhoseHTML() : ''}
      ${settingsHowToHTML('settingsReport')}

      <div class="settings-section">
        <h2 class="h2">Reports</h2>
        <p class="muted">Turn on to make PDF certificates from your jobs. While it's off nothing offers to make one, so a new device can't send a certificate before it's set up here.</p>
        ${toggle('report-enabled', 'Enable reports', rs.enabled)}
      </div>

      <div class="settings-section">
        <h2 class="h2">Company details</h2>
        <p class="muted">Printed in the report header. All optional.</p>
        <label class="label">Company name</label>
        <input aria-label="Company name" class="input" id="report-company-name" value="${escapeHTML(rs.companyName)}" placeholder="e.g. Birchley PAT Services">
        <label class="label">Address</label>
        <textarea aria-label="Company address" class="textarea" id="report-company-address" style="min-height:80px" placeholder="Optional — printed under the company name">${escapeHTML(rs.companyAddress)}</textarea>
        <label class="label">Logo</label>
        <p class="muted" style="font-size:0.75rem;margin-top:0">A PNG or JPEG. Large images are scaled down automatically.</p>
        ${logoBlock}
        ${logoError}
        <input type="file" id="report-logo-file" data-change-action="report-logo-file" accept="image/png,image/jpeg" style="display:none">
      </div>

      <div class="settings-section">
        <h2 class="h2">Report title</h2>
        <input aria-label="Report title" class="input" id="report-title" value="${escapeHTML(rs.reportTitle)}" placeholder="Portable Appliance Test Report">
      </div>

      ${typeof certLookPickerHTML === 'function' ? certLookPickerHTML() : ''}

      <div class="settings-section">
        <h2 class="h2">Colours</h2>
        <p class="muted">Choose a theme for the report's table header and accent lines, or set your own colours. The header text switches between black and white automatically so it stays readable.</p>
        <div class="report-theme-row">
          ${REPORT_COLOR_THEMES.map(t => {
            const active = (rs.headerColor === t.header && rs.accentColor === t.accent);
            return `<button type="button" class="report-theme-chip ${active ? 'active' : ''}" aria-pressed="${active ? 'true' : 'false'}" data-action="report-theme" data-arg="${t.id}">
              <span class="report-theme-swatch" style="background:${t.header}"></span>
              <span class="report-theme-swatch" style="background:${t.accent}"></span>
              <span class="report-theme-label">${escapeHTML(t.label)}</span>
            </button>`;
          }).join('')}
        </div>
        <div class="report-color-pickers">
          <label class="report-color-field">
            <span>Header band</span>
            <input type="color" id="report-header-color" data-change-action="report-header-color" value="${escapeHTML(rs.headerColor || REPORT_DEFAULT_HEADER_COLOR)}">
          </label>
          <label class="report-color-field">
            <span>Accent</span>
            <input type="color" id="report-accent-color" data-change-action="report-accent-color" value="${escapeHTML(rs.accentColor || REPORT_DEFAULT_ACCENT_COLOR)}">
          </label>
        </div>
      </div>

      <div class="settings-section">
        <h2 class="h2">Signature</h2>
        <p class="muted">Optional. Add your signature and it prints on the declaration line of every report. Draw it on screen, or upload a PNG/JPEG image. The blank signing line is used if you don't add one.</p>
        ${typeof signSwitchMay === 'function' && signSwitchMay() ? toggle('sign-by', 'Signed by the engineer who tested', rs.signBy === 'engineer', rs.signBy === 'engineer' ? 'Their own signature prints. The one below is used when they haven’t added one' : 'Off. The signature below prints on every certificate') : ''}
        ${sigBlock}
        ${sigPositionControl}
        <input type="file" id="report-signature-file" data-change-action="report-signature-file" accept="image/png,image/jpeg" style="display:none">
      </div>

      <div class="cl-save">${typeof certPreviewButtonHTML === 'function' ? certPreviewButtonHTML() : ''}<button class="btn-primary" id="settings-report-save" data-action="settings-report-save" style="margin-top:8px">Save</button></div>
    </div>
  `;
}

// V117 (1A): the second half of the old Report Settings page.
function renderSettingsReportContent() { return renderSettingsReport('content'); }

function computeEarthLimit(csaKey, lengthM) {
  const r = CSA_RESISTANCE[csaKey];
  if (r === undefined) return null;
  const limit = 0.1 + (lengthM * r);
  return limit;
}

function formatLengthOption(m) {
  // Show whole-metre values without decimals, sub-metre with the fractional value.
  return Number.isInteger(m) ? `${m} m` : `${m} m`;
}

function renderSettingsCalculator() {
  const csaOptions = Object.keys(CSA_RESISTANCE).map(k =>
    `<option value="${k}"${state.calcCsa === k ? ' selected' : ''}>${k} mm²</option>`
  ).join('');

  const lengthOptions = CALC_LENGTHS.map(L =>
    `<option value="${L}"${Number(state.calcLength) === L ? ' selected' : ''}>${formatLengthOption(L)}</option>`
  ).join('');

  const limit = computeEarthLimit(state.calcCsa, Number(state.calcLength));
  const limitText = limit === null ? '—' : `${limit.toFixed(2)} Ω`;
  const r = CSA_RESISTANCE[state.calcCsa];
  const workings = r === undefined ? '' :
    `(0.1 + (${state.calcLength} × ${r})) Ω`;

  return `
    <div class="screen">
      ${renderSettingsSubHeader('Resistance Calculator')}

      <div class="settings-section">
        <h2 class="h2">Earth continuity limit</h2>
        <p class="muted">For a Class I appliance, the earth continuity limit is (0.1 + R) Ω, where R is the resistance of the protective conductor in the supply cable. Values from IET Code of Practice Table V1.1.</p>

        <label class="label">CSA (cable cross-section)</label>
        <select aria-label="Cable cross-section (CSA)" class="input" id="calc-csa" data-change-action="calc-csa">${csaOptions}</select>

        <label class="label">Length</label>
        <select aria-label="Cable length" class="input" id="calc-length" data-change-action="calc-length">${lengthOptions}</select>

        <div class="calc-result-card">
          <div class="calc-result-label">Earth limit</div>
          <div class="calc-result-value">${limitText}</div>
          <div class="calc-result-formula">${workings}</div>
        </div>
      </div>

      <div class="info-card" style="margin-top:20px">
        <p class="muted">High readings are often down to test procedure rather than the appliance — contact resistance on the plug, test-lead resistance not nulled, or fortuitous contact with unearthed metalwork. Clean the earth pin, null the leads, and use the high-current (hard) test where possible.</p>
      </div>
    </div>
  `;
}

// ---------- v62: photo export / import (lives on the Backup page) ----------
//
// A SEPARATE file from the main backup, by decision 7A. The copy here is
// deliberately blunt about that: the single most damaging misunderstanding this
// feature can produce is someone believing their normal backup carries their
// photos, discovering otherwise only after they've lost the phone.
//
// The section hides itself entirely when the device can't store photos, rather
// than offering buttons that can't work.
// V97 (1A): the photo FILES (export / import) — Backup & Restore.
function renderPhotoBackupSection() {
  if (typeof photosSupported === 'function' && !photosSupported()) return '';
  const stats = (typeof photoStatsSync === 'function') ? photoStatsSync() : { count: 0, bytes: 0 };

  const exportBlock = stats.count
    ? `<button class="backup-action-btn primary" id="photo-export-btn" data-action="photo-export">${icon('upload')} Export photos (.json)</button>
       <p class="muted" style="margin-top:8px;font-size:0.75rem">${stats.count} photo${stats.count === 1 ? '' : 's'} on this device · about ${escapeHTML(formatBytes(Math.round(stats.bytes * 1.37)))} as a file.</p>`
    : `<p class="muted" style="font-size:0.75rem">No photos on this device yet. Photos are added from the FAIL screen.</p>`;

  return `
      <div class="settings-section">
        <h2 class="h2">Photos</h2>
        <p class="muted"><strong>Photos are not included in your backup.</strong> They're far too large for it — putting them in would risk the backup itself failing to save. Export them separately and keep both files together.</p>
        ${exportBlock}
        <input type="file" id="photo-import-file" data-change-action="photo-import-file" accept="application/json,.json" style="display:none">
        <button class="backup-action-btn" id="photo-import-btn" data-action="photo-import" style="margin-top:10px">${icon('download')} Import photos (.json)</button>
        <p class="muted" style="margin-top:8px;font-size:0.75rem">Importing adds to what's already here — it never replaces your jobs. Restore your backup first, then import photos.</p>
      </div>
  `;
}

// V97 (1A): photos as SPACE — the manager and clearing them. Phone Storage.
function renderPhotoStorageSection() {
  if (typeof photosSupported === 'function' && !photosSupported()) return '';
  const stats = (typeof photoStatsSync === 'function') ? photoStatsSync() : { count: 0, bytes: 0 };
  // V90 (Peter, V90 round): the label says what the button does. Signed in it
  // only clears photos already in the cloud (V88 5A — the cloud keeps them);
  // signed out it really deletes, so it keeps the word "Delete". Same condition
  // as the photo-wipe action in dispatch.js.
  const clears = (typeof syncActive === 'function' && syncActive());
  const wipeBlock = stats.count
    ? `<button class="backup-action-btn danger" id="photo-wipe-btn" data-action="photo-wipe" style="margin-top:10px">${icon('trash-2')} ${clears ? 'Clear photos from this device' : 'Delete all photos'}</button>`
    : '';
  // V90 (R18): the photo manager. Signed out it shows this phone's photos.
  const manageBlock = (typeof renderPhotoManager === 'function')
    ? `<button class="backup-action-btn primary" id="photo-manage-btn" data-action="pm-open">${icon('images')} Manage Photos ${icon('chevron-right', 'ic-trail')}</button>`
    : '';
  if (!manageBlock && !wipeBlock) return '';
  return `
      <div class="settings-section">
        <h2 class="h2">Photos</h2>
        <p class="muted">${stats.count ? `${stats.count} photo${stats.count === 1 ? '' : 's'} on this device · ${escapeHTML(formatBytes(stats.bytes))}.` : 'No photos on this device.'} Photos are kept apart from the space above, so clearing them doesn't make room for jobs.</p>
        ${manageBlock}
        ${wipeBlock}
      </div>
  `;
}
