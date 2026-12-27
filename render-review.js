/*!
 * PATGo PWA — render-review.js (review & manage screens)
 * v72 (August 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 */

// ============== PATGo PWA — v72 — Render: review screens ==============
// Overview (+ its body/refresh helpers), Edit Session, Retest Reminders, the
// Reports hub, and the shared photo-evidence markup. Extracted from
// render-core.js in V72. Every block below is BYTE IDENTICAL to its V71 form —
// the release is a move, not a rewrite. Proved by reassembly: the stripped
// render-core.js plus this block, joined at the original offset, hashes equal to
// the V71 render-core.js.
//
// The seam: render-core.js keeps `const app`, the render() dispatcher and the
// two screens an engineer lives in while working (Sessions, Entry). This file
// takes the screens you reach to review or manage work already logged. render()
// itself was not touched by the split.
//
// ⚠ This file declares NO top-level const/let, deliberately. Everything here is
// a function, so cross-file calls resolve at call time and the load position is
// a readability choice, not a correctness constraint (unlike data.js → state.js).
//
// ⚠ Cross-file coupling, both directions:
//   • renderEntry() (render-core.js) calls renderFailPhotoStripInner() and
//     renderPhotoStripSheet() from here — the photo markup is shared between the
//     entry screen's fail sheet and the Overview, which is why it stayed with
//     the Overview rather than being duplicated.
//   • dispatch.js calls refreshOverviewBody() and refreshOverviewSelection().
//   • session.js calls computeVisibleOverviewItems() and
//     renderFailPhotoStripInner().
// Boot probe for this file: `renderOverview` in requiredFns (boot.js).

function computeVisibleOverviewItems(sess) {
  const q = state.searchQuery.trim().toLowerCase();
  return sess.items
    .map((it, i) => ({ it, i }))
    .filter(x => state.showFailsOnly ? x.it.result === 'fail' : true)
    .filter(x => (state.showMissingOnly && typeof rulesHasGap === 'function') ? rulesHasGap(sess, x.it) : true)   // V179
    .filter(x => {
      if (!q) return true;
      const it = x.it;
      return (it.assetNo || '').toLowerCase().includes(q)
          || (it.location || '').toLowerCase().includes(q)
          || (it.itemType || '').toLowerCase().includes(q)
          || (it.notes || '').toLowerCase().includes(q);
    });
}

function renderOverviewBodyHTML(sess) {
  const visible = computeVisibleOverviewItems(sess);
  if (visible.length === 0) {
    if (state.searchQuery.trim()) return `<p class="muted">No items match your search.</p>`;
    if (state.showMissingOnly) return `<p class="muted">Nothing missing${state.showFailsOnly ? ' from the fails' : ''}. <button class="link-btn" data-action="rules-filter">Show all items</button></p>`;   // V179
    if (state.showFailsOnly) return `<p class="muted">No fails in this job.</p>`;
    // Genuinely empty session → rich empty state. No action button: the entry
    // controls to log the first item are right there on the screen.
    return emptyStateHTML('zap', 'No items logged yet',
      'Use the item buttons to log your first test for this job.');
  }
  const sel = state.selectionMode;
  // V201 (2A): Readings (when this job records them) and Notes, for a big screen. Drawn only
  // where one could show them, and hidden there until it does (.ov-big, styles.css).
  const big = typeof entryBigDevice === 'function' && entryBigDevice(), readings = big && jobReadingsOn(sess);
  const checkColHead = sel ? `<th class="th"></th>` : '';
  return `<div class="table-wrap">
    <table class="table">
      <thead><tr>
        ${checkColHead}
        <th class="th">#</th><th class="th">Location</th><th class="th">Item</th><th class="th">Result</th>${readings ? '<th class="th ov-big">Readings</th>' : ''}${big ? '<th class="th ov-big">Notes</th>' : ''}<th class="th"></th>
      </tr></thead>
      <tbody>
        ${visible.map(({ it, i }) => {
          const checked = sel && state.selectedIndices.includes(i);
          const checkCol = sel
            ? `<td class="td td-check"><input aria-label="Select item ${escapeHTML(String(it.assetNo))}" type="checkbox" data-change-action="row-select" data-arg="${i}" ${checked ? 'checked' : ''}></td>`
            : '';
          const actionCol = sel
            ? `<td class="td td-action"></td>`
            : `<td class="td td-action" data-action="delete-item" data-arg="${i}" data-del-item="${i}">${icon('trash-2')}</td>`;
          const rowAttr = sel ? `data-action="row-toggle" data-arg="${i}" data-row-toggle="${i}"` : `data-action="jump-to-item" data-arg="${i}" data-jump="${i}"`;
          const rowClass = sel && checked ? 'tr selected' : 'tr';
          // v17: when timestamps are on, show HH:MM subtly beneath the item
          // type. Items logged before the feature have no ts → no line, so the
          // column doesn't get a stray blank gap.
          const timeLine = (state.timestampsEnabled && it.ts)
            ? `<div class="item-time">${escapeHTML(formatTimeShort(it.ts))}</div>`
            : '';
          // v62: photo count on fail rows. Read SYNCHRONOUSLY from the in-memory
          // index (state.photoIndex) — render() cannot await IndexedDB. Before
          // the index has loaded, and for anyone with no photos, this is 0 and
          // the markup is empty, so the table is untouched for existing users.
          // In selection mode it renders as an inert span: tapping a row there
          // must toggle the selection, not open a sheet.
          // v89 (3A): photos only in the cloud count too, with a ☁ when any are
          // not on this phone. Signed out, it is this phone's photos, as before.
          const photoN = (it.result === 'fail' && it.id)
            ? ((typeof photoCountForItemAll === 'function') ? photoCountForItemAll(it.id) : photoCountForItem(it.id)) : 0;
          const photoCloudN = (photoN && typeof photoCloudOnlyCountForItem === 'function') ? photoCloudOnlyCountForItem(it.id) : 0;
          const photoMark = photoCloudN ? ' ' + icon('cloud') : '';
          const photoChip = !photoN ? ''
            : (sel
              ? `<span class="photo-chip is-static">${icon('camera')} ${photoN}${photoMark}</span>`
              : `<button class="photo-chip" data-action="photo-strip-open" data-arg="${escapeHTML(it.id)}" aria-label="View ${photoN} photo${photoN === 1 ? '' : 's'}${photoCloudN ? `, ${photoCloudN} in the cloud only` : ''}">${icon('camera')} ${photoN}${photoMark}</button>`);
          // V99 (6A, 9A): 📍 on any item with a map pin, switch on or off. Static —
          // tapping the row opens the item, where the pin is.
          const itPin = (typeof mapPinOf === 'function') ? mapPinOf(it) : '';
          const pinChip = itPin ? `<span class="pin-chip" title="${escapeHTML('///' + itPin)}" aria-label="Map pin ${escapeHTML(itPin)}">📍</span>` : '';
          return `
            <tr class="${rowClass}" ${rowAttr}>
              ${checkCol}
              <td class="td td-no">${escapeHTML(it.assetNo)}</td>
              <td class="td td-loc">${escapeHTML(it.location)}${it.result === 'fail' && it.notes ? `${it.location ? '<span class="td-why">. </span>' : ''}<span class="td-why why-fail">${escapeHTML(it.notes)}</span>` : ''}</td>
              <td class="td td-item">${escapeHTML(it.itemType)}${timeLine}${typeof rulesRowHTML === 'function' ? rulesRowHTML(sess, it) : ''}</td>
              <td class="td td-result ${escapeHTML(it.result || '')}">${escapeHTML(capitalise(String(it.result || '')))}${photoChip}${pinChip}</td>
              ${readings ? `<td class="td ov-big ov-read">${cloudLookReadingsText(it.readings).split(' · ').map(b => `<span>${b}</span>`).join(' ')}</td>` : ''}${big ? `<td class="td ov-big ov-note${it.result === 'fail' ? ' why-fail' : ''}">${escapeHTML(it.notes || '')}</td>` : ''}
              ${actionCol}
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  </div>`;
}

function renderOverview() {
  const sess = activeSession();
  if (!sess) { state.view = 'sessions'; return renderSessions(); }
  const passes = sess.items.filter(i => i.result === 'pass').length;
  const fails = sess.items.filter(i => i.result === 'fail').length;
  const hid = (key) => typeof simpleHidesOnJob === 'function' && simpleHidesOnJob(sess, key);   // V181 (simple.js, optional)
  const place = splitSiteSnapshot(sess.site);

  // V222 (x4): Search, Fails and Select stay under the bar as the items scroll.
  const filterRow = sess.items.length > 0 ? `
    <div class="overview-filters">
      <input aria-label="Search items" type="search" class="search-input" id="overview-search" data-input-action="overview-search" placeholder="Search items" value="${escapeHTML(state.searchQuery)}" autocomplete="off">
      <label class="ov-btn ov-fails">
        <input type="checkbox" id="fails-only-toggle" data-change-action="fails-only" ${state.showFailsOnly ? 'checked' : ''}>
        <span>Fails</span>
      </label>
      <button class="ov-btn" id="select-mode-btn" data-action="enter-selection">Select</button>
    </div>
  ` : '';

  // Header changes in selection mode
  let header;
  if (state.selectionMode) {
    const n = state.selectedIndices.length;
    header = `
      <header class="header-row header-sticky">
        <button class="icon-btn" id="cancel-selection-btn" data-action="cancel-selection" aria-label="Cancel selection">${icon('x')}</button>
        <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">${n} selected</div>
        <span style="width:40px"></span>
      </header>
    `;
  } else {
    // V222 (Peter: "make sure that on the overview page the top bar remains sticky so you can easily
    // get back settings search fails and select"). Back goes to the testing screen, so it says so;
    // the job's name takes the word's place once it has scrolled away (finish.js ovBarWatch).
    header = `
      <header class="header-row header-sticky ov-bar" id="ov-bar">
        <button class="ov-back" id="back-btn" data-action="overview-back" aria-label="Back to testing">${icon('chevron-left')}<span class="ov-back-word" aria-hidden="true">Testing</span></button>
        <div class="ov-mini" aria-hidden="true"><b>${escapeHTML(place.site || sess.name || place.client || 'Job')}</b><span>${sess.items.length} item${sess.items.length === 1 ? '' : 's'}${fails ? `, ${fails} fail` : ''}</span></div>
        <button class="icon-btn" id="edit-session-btn" data-action="edit-session" aria-label="Job settings">${icon('settings')}</button>
      </header>
    `;
  }

  // V222 (r1): words under the icons. The certificate is in the finished job's own box.
  const cert = state.reportSettings.enabled && !sess.locked && !(typeof businessCertHidden === 'function' && businessCertHidden(sess));
  const tile = (id, act, ic, words, label) => `<button class="ov-tile" id="${id}" data-action="${act}" data-arg="${escapeHTML(sess.id)}"${label ? ` aria-label="${label}"` : ''}>${icon(ic)}<span>${words}</span></button>`;
  const tiles = (state.selectionMode || !sess.items.length) ? '' : [
    cert ? tile('produce-report-btn', 'produce-report', 'file-text', 'Certificate', 'Produce report') : '',
    hid('csv') ? '' : tile('copy-btn', 'copy-current', 'clipboard-list', 'Copy CSV') + tile('export-btn', 'export-current', 'share', 'Share', 'Share CSV'),
    typeof historyOverviewHTML === 'function' ? historyOverviewHTML(sess) : '',
  ].join('');

  const selectAllRow = state.selectionMode ? `
    <div class="select-all-row">
      <button id="select-all-visible-btn" data-action="select-all-visible">Select all visible</button>
      <button id="clear-selection-btn" data-action="clear-selection">Clear</button>
    </div>
  ` : '';

  // v11: selection bar now shows "Edit selected ▾" instead of "Change location"
  // directly. Tapping it opens the bulk-edit menu sheet with four options:
  // Location, Type, Notes, Delete. The location flow still uses the existing
  // v10 bulkLocationDialogOpen path so we don't regress that codepath; the
  // other three are new and live entirely in state.bulkEdit.
  const selectionBar = state.selectionMode ? `
    <div class="selection-bar">
      <span class="selection-bar-count">${state.selectedIndices.length} selected</span>
      <button class="selection-bar-action" id="bulk-edit-menu-btn" data-action="bulk-menu-open" ${state.selectedIndices.length === 0 ? 'disabled' : ''}>Edit selected ${icon('chevron-down')}</button>
    </div>
  ` : '';

  // v11: bulk-edit menu sheet. Four options stacked vertically. Delete is
  // styled as a destructive action (red) and sits at the bottom to put more
  // distance between it and the safer edits above it.
  const bulkMenu = state.bulkEdit.menuOpen ? `
    <div class="modal-backdrop" id="bulk-menu-backdrop" data-action="bulk-menu-close"></div>
    <div class="bulk-sheet" role="dialog" aria-label="Edit selected items">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">Edit ${state.selectedIndices.length} item${state.selectedIndices.length === 1 ? '' : 's'}</h3>
        <button class="fail-close-btn" id="bulk-menu-close" data-action="bulk-menu-close" aria-label="Cancel">×</button>
      </div>
      <div class="bulk-menu-actions">
        <button class="bulk-menu-btn" data-action="bulk-edit-mode" data-arg="location" data-bulk-edit="location">Change location</button>
        <button class="bulk-menu-btn" data-action="bulk-edit-mode" data-arg="type" data-bulk-edit="type">Change type</button>
        <button class="bulk-menu-btn" data-action="bulk-edit-mode" data-arg="notes" data-bulk-edit="notes">Change notes</button>
        ${hid('renumber') ? '' : `<button class="bulk-menu-btn" id="bulk-renumber-btn" data-action="renumber-selected"${sess.locked ? ' disabled' : ''}>Renumber\u2026</button>${sess.locked ? `
        <p class="muted bulk-menu-note" id="bulk-renumber-note">Reopen the job to renumber.</p>` : ''}`}
        <button class="bulk-menu-btn danger" data-action="bulk-edit-mode" data-arg="delete" data-bulk-edit="delete">Delete selected</button>
        ${hid('copy') ? '' : `<button class="bulk-menu-btn bulk-menu-move" id="bulk-move-btn" data-action="move-job-open">Move to a new job\u2026</button>
        <button class="bulk-menu-btn bulk-menu-move-to" id="bulk-move-to-btn" data-action="move-to-open">Move to another job\u2026</button>`}
      </div>
    </div>
  ` : '';

  // v10/v11: location dialog — reuses the v10 path. Opened via the bulk-edit
  // menu (mode === 'location' OR legacy bulkLocationDialogOpen).
  const bulkDialog = state.bulkLocationDialogOpen ? `
    <div class="modal-backdrop" id="bulk-backdrop" data-action="bulk-cancel"></div>
    <div class="bulk-sheet" role="dialog" aria-label="Change location">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">Change location for ${state.selectedIndices.length} item${state.selectedIndices.length === 1 ? '' : 's'}</h3>
        <button class="fail-close-btn" id="bulk-cancel-btn" data-action="bulk-cancel" aria-label="Cancel">×</button>
      </div>
      <input aria-label="New location" class="input-big" id="bulk-location-input" data-input-action="bulk-location" value="${escapeHTML(state.bulkLocationValue)}" placeholder="New location" autofocus style="margin-bottom:14px">
      <button class="btn-primary" id="bulk-apply-btn" data-action="bulk-location-apply">Apply to ${state.selectedIndices.length} item${state.selectedIndices.length === 1 ? '' : 's'}</button>
    </div>
  ` : '';

  // v11: bulk-edit Type dialog. Shows the active preset's quick-picks above a
  // free-text input — same pattern as the entry screen but laid out for a
  // bottom sheet. Tapping a quick-pick fills the input.
  //
  // v76: the grid scrolls; the input and Apply button are pinned. ⚠ THIS IS THE
  // WORST OF THE THREE growth cases, for two reasons that compound. The grid is
  // EVERY item type in the active preset — the entry screen shows nine, a preset
  // can hold far more — and this sheet also puts the keyboard up, so it is
  // fighting the reduced --sheet-max at the same time. The pins go on the markup
  // and not on .input-big or .btn-primary, which are used all over the app.
  const typeQuickButtons = jobItemTypes(activeSession()).map(   // V177: the job's preset
    t =>
    `<button class="quick-btn" data-action="bulk-type-quick" data-arg="${escapeHTML(t)}" data-bulk-type-quick="${escapeHTML(t)}">${escapeHTML(t)}</button>`
  ).join('');
  const bulkTypeDialog = state.bulkEdit.mode === 'type' ? `
    <div class="modal-backdrop" id="bulk-type-backdrop" data-action="bulk-cancel"></div>
    <div class="bulk-sheet" role="dialog" aria-label="Change item type">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">Change type for ${state.selectedIndices.length} item${state.selectedIndices.length === 1 ? '' : 's'}</h3>
        <button class="fail-close-btn" id="bulk-type-cancel" data-action="bulk-cancel" aria-label="Cancel">×</button>
      </div>
      <div class="quick-grid sheet-scroll" style="margin-bottom:10px">${typeQuickButtons}</div>
      <input aria-label="New item type" class="input-big sheet-pin" id="bulk-type-input" data-input-action="bulk-type" value="${escapeHTML(state.bulkEdit.typeValue)}" placeholder="…or type custom" autocomplete="off" style="margin-bottom:14px">
      <button class="btn-primary sheet-pin" id="bulk-type-apply" data-action="bulk-type-apply">Apply to ${state.selectedIndices.length} item${state.selectedIndices.length === 1 ? '' : 's'}</button>
    </div>
  ` : '';

  // v11: bulk-edit Notes dialog. Two-mode (radio): Replace overwrites all
  // selected items' notes; Append concatenates the new text after a "; "
  // separator. Empty text is allowed only in Replace mode (clears notes).
  const bulkNotesDialog = state.bulkEdit.mode === 'notes' ? `
    <div class="modal-backdrop" id="bulk-notes-backdrop" data-action="bulk-cancel"></div>
    <div class="bulk-sheet" role="dialog" aria-label="Change notes">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">Change notes for ${state.selectedIndices.length} item${state.selectedIndices.length === 1 ? '' : 's'}</h3>
        <button class="fail-close-btn" id="bulk-notes-cancel" data-action="bulk-cancel" aria-label="Cancel">×</button>
      </div>
      <div class="bulk-notes-mode">
        <label class="bulk-notes-mode-opt">
          <input type="radio" name="bulk-notes-mode" value="replace" data-change-action="bulk-notes-mode" ${state.bulkEdit.notesMode !== 'append' ? 'checked' : ''}>
          <span><strong>Replace</strong> — overwrite existing notes</span>
        </label>
        <label class="bulk-notes-mode-opt">
          <input type="radio" name="bulk-notes-mode" value="append" data-change-action="bulk-notes-mode" ${state.bulkEdit.notesMode === 'append' ? 'checked' : ''}>
          <span><strong>Append</strong> — add to existing notes (separated by " ; ")</span>
        </label>
      </div>
      <textarea aria-label="Notes" class="input" id="bulk-notes-input" data-input-action="bulk-notes" rows="3" placeholder="${state.bulkEdit.notesMode === 'append' ? 'Text to append' : 'New notes (leave empty to clear)'}" style="margin-bottom:14px">${escapeHTML(state.bulkEdit.notesValue)}</textarea>
      <button class="btn-primary" id="bulk-notes-apply" data-action="bulk-notes-apply">Apply to ${state.selectedIndices.length} item${state.selectedIndices.length === 1 ? '' : 's'}</button>
    </div>
  ` : '';

  const stats = state.selectionMode ? '' : `<div class="progress ov-counts">${jobCountsHTML(sess.items.length, passes, fails, '')}</div>`;

  // V98 (2A, 3A): the site's notes, at the top of the job — door codes and the
  // like, read on arrival. They belong to the SITE (never copied into the job,
  // never printed — 4A), so they show and can be edited on a locked job too.
  // Hidden while selecting items, like the job details.
  const notesSite = state.selectionMode ? null : siteForSession(sess);
  const notesText = siteNotesOf(notesSite);
  const siteNotes = notesText ? `
      <button type="button" class="note-part" id="site-notes-card" data-action="site-notes-open">
        <b>This site</b><span class="site-notes-text">${escapeHTML(notesText)}</span>
      </button>` : '';
  // V222 (r1-5): the job's note and the site's, in one blue box, and only when there is one.
  const given = (!state.selectionMode && typeof assignOverviewHTML === 'function') ? assignOverviewHTML(sess) : '';
  const notes = given || siteNotes ? `<div class="note-box">${icon('clipboard-list')}<div class="note-parts">${given}${siteNotes}</div></div>` : '';
  const client = [place.site || sess.name ? place.client : '', formatDate(sess.date), sess.engineer || ''].filter(Boolean);
  const top = state.selectionMode ? '' : `
      <div class="ov-top">
        <h1 class="ov-name" id="screen-title" tabindex="-1">${escapeHTML(place.site || sess.name || place.client || 'Job')}</h1>
        <p class="ov-meta">${client.map(escapeHTML).join(' · ')}</p>
        ${typeof businessJobLineHTML === 'function' ? businessJobLineHTML(sess) : ''}
        ${stats}
        ${typeof alsoOverviewHTML === 'function' ? alsoOverviewHTML(sess) : ''}
        ${renderOverviewCorrectedHTML(sess)}
      </div>`;
  // The rules' list of what is missing is on the Finish check; its filter says here that it is on.
  const missing = state.showMissingOnly && !state.selectionMode ? `<p class="ov-only">Only items with something missing. <button class="link-btn" id="rules-filter" data-action="rules-filter">Show all items</button></p>` : '';

  return `
    <div class="screen">
      ${header}
      <!-- V201: .ov-cols / .ov-about / .ov-items only group what was here, in the order it was in. -->
      <div class="ov-cols"><div class="ov-about">
      ${heldOverviewHTML(sess)}
      ${top}
      ${typeof planJobLineHTML === 'function' ? planJobLineHTML(sess) : ''}
      ${notes}
      ${finishedBoxHTML(sess)}
      ${!sess.locked && !state.selectionMode && sess.items.length ? `<button class="btn-primary ov-finish" id="finish-btn" data-action="finish-job" data-arg="${escapeHTML(sess.id)}">Finish job</button>` : ''}
      ${tiles ? `<div class="ov-tiles">${tiles}</div>` : ''}
      </div><div class="ov-items">
      ${state.selectionMode ? '' : filterRow}
      ${missing}${selectAllRow}
      <div class="overview-body">${renderOverviewBodyHTML(sess)}</div>
      </div></div>
      ${selectionBar}
      ${bulkMenu}
      ${bulkDialog}
      ${renderPhotoStripSheet()}
      ${bulkTypeDialog}
      ${bulkNotesDialog}
      ${siteNotesSheetHTML()}
      ${renderMoveJobSheet(sess)}
      ${renderMoveToSheet(sess)}
    </div>
  `;
}

// V222 (Peter, on r1-3): what was on the Overview and isn't part of testing. The notes that print,
// the number for whoever types their own, and the site's notes. Outside the form: each is kept
// as it is left, as it was on the Overview.
function renderJobNotesCardHTML(sess) {
  const id = escapeHTML(sess.id), site = siteForSession(sess), text = String(sess.notes || '').trim();
  const no = certNoBoxShown(sess) && !sess.locked ? `
        <label class="label" for="session-cert-no">Certificate number</label>
        <input class="input" id="session-cert-no" data-change-action="session-cert-no" data-arg="${id}" value="${escapeHTML(sess.certNo || '')}" placeholder="Added when it’s made" autocapitalize="characters" autocomplete="off" spellcheck="false">` : '';
  const notes = sess.locked ? (text ? `<div id="ov-notes-read"><p class="label">Printed on the certificate</p><p class="ov-notes-text">${escapeHTML(sess.notes)}</p></div>` : '') : `
        <label class="label" for="session-notes">Notes to print on the certificate</label>
        <textarea class="textarea" id="session-notes" data-change-action="session-notes" data-arg="${id}" placeholder="e.g. No access to the plant room" rows="3">${escapeHTML(sess.notes || '')}</textarea>`;
  const at = site ? `<button type="button" class="btn-secondary" id="site-notes-add" data-action="site-notes-open">${siteNotesOf(site) ? 'Change the site notes' : 'Add site notes'}</button>
        <p class="muted dup-job-hint">Door codes and the like, shown at the top of every job at ${escapeHTML(site.name)}. Never printed.</p>` : '';
  return no || notes || at ? `<div class="card job-notes-card">${notes}${no}${at}</div>` : '';
}

// V98's sheet, on the Overview and in Job settings.
function siteNotesSheetHTML() {
  const sn = state.siteNotesSheet;
  if (!sn) return '';
  const snSite = (sn.org && typeof placesOf === 'function' ? placesOf(sn.org).sites.find(x => x.id === sn.siteId) : siteById(sn.siteId));   // V176
  return `
      <div class="modal-backdrop" id="site-notes-backdrop" data-action="site-notes-cancel" style="z-index:300"></div>
      <div class="bulk-sheet" style="z-index:301" role="dialog" aria-label="Site notes">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">Site notes</h3>
          <button class="fail-close-btn" id="site-notes-cancel" data-action="site-notes-cancel" aria-label="Cancel">×</button>
        </div>
        <p class="muted" style="margin:0 0 10px">${escapeHTML(snSite ? snSite.name : 'This site')} &middot; shown in every job here. ${sn.org ? 'Everyone in the business sees and can change these' : 'Only for you'} &mdash; never printed on a report.${sn.org && snSite && placesNoteLine(snSite) ? ' ' + escapeHTML(placesNoteLine(snSite)) + '.' : ''}</p>
        <textarea aria-label="Site notes" class="textarea site-notes-input" id="site-notes-input" data-input-action="site-notes-text" maxlength="${sn.org ? placesNotesLimit(sn.text) : SITE_NOTES_MAX}" rows="8" placeholder="e.g. Door code 1234. Keys from reception. Server room on the 2nd floor &mdash; ask for Dave.">${escapeHTML(sn.text || '')}</textarea>
        <button class="btn-primary" id="site-notes-save" data-action="site-notes-save" style="margin-top:12px">Save</button>
      </div>`;
}

// V101 (Stage 9, split): Move to a new job. Three steps in one sheet slot —
// 'form' (what is moving, then client + site, More details), 'confirm' (the
// "Are you sure?" — buttons only, so a repaint is allowed) and 'blocked' (why
// not). The form's fields write state on input (data-input-action) and the sheet
// never renders itself while open (MAP rule 3). Logic: session.js.
function renderMoveJobSheet(sess) {
  const m = state.moveJob;
  if (!m || !sess || String(m.from) !== String(sess.id)) return '';
  const head = (title) => `
      <div class="modal-backdrop" id="move-job-backdrop" data-action="move-job-close"></div>
      <div class="bulk-sheet move-job-sheet" role="dialog" aria-label="${escapeHTML(title)}">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
          <button class="fail-close-btn" id="move-job-close" data-action="move-job-close" aria-label="Cancel">\u00d7</button>
        </div>`;
  if (m.step === 'blocked') {
    return head('Can\u2019t move these items') + `
        <p class="move-job-why">${escapeHTML(m.why || '')}</p>
        <button class="btn-primary" id="move-job-ok" data-action="move-job-close">OK</button>
      </div>`;
  }
  const sum = moveJobSummary(sess, m.ids);
  const n = sum.n;
  const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  if (m.step === 'confirm') {
    const from = sess.site || sess.name || 'this job';
    const to = moveJobTitle(m.client, m.site);
    const bits = [plural(n, 'item')];
    if (sum.fails) bits.push(plural(sum.fails, 'fail'));
    if (sum.photos) bits.push(plural(sum.photos, 'photo'));
    const cert = (sess.certNo || sess.reportAt) ? `
        <p class="move-job-warn">${icon('triangle-alert')} A certificate has already been made for this job${sess.certNo ? ' (No. ' + escapeHTML(sess.certNo) + ')' : ''}. It lists these items \u2014 make it again after moving. This job keeps its certificate number; the new job gets its own.</p>` : '';
    const goes = (sum.photos || sum.pins) ? `
        <p class="muted move-job-note">Their ${[sum.photos ? 'photos' : '', sum.pins ? 'map pins' : ''].filter(Boolean).join(' and ')} go with them.</p>` : '';
    return head('Are you sure?') + `
        <p class="move-job-msg">Move ${escapeHTML(bits.join(' \u00b7 '))} from <strong>${escapeHTML(from)}</strong> to a new job for <strong>${escapeHTML(to)}</strong>?</p>${cert}${goes}
        <button class="btn-primary" id="move-job-go" data-action="move-job-go">Move ${plural(n, 'item')}</button>
        <button class="btn-secondary move-job-back" id="move-job-back" data-action="move-job-back">Back</button>
      </div>`;
  }
  // 'form'
  const rows = sum.items.map((it) => {
    const res = it.result === 'fail' ? '<span class="fail-text">FAIL</span>' : (it.result === 'pass' ? '<span class="pass-text">PASS</span>' : '');
    const ph = (typeof photoCountForItemAll === 'function') ? photoCountForItemAll(it.id) : 0;
    const bits = [it.assetNo, it.itemType, it.location].filter(x => x != null && String(x).trim() !== '').map(x => escapeHTML(String(x)));
    return `<li class="move-job-item"><span>${bits.join(' \u00b7 ') || '(no details)'}</span> ${res}${ph ? ' ' + icon('camera') + ph : ''}${mapPinOf(it) ? ' ' + icon('map-pin') : ''}</li>`;
  }).join('');
  const names = jobPlaceNames(activeSession());   // V176: the shared list when the job's business has one
  const clientOpts = names.clients
    .map(x => `<option value="${escapeHTML(x)}"></option>`).join('');
  const siteOpts = names.sites
    .map(x => `<option value="${escapeHTML(x)}"></option>`).join('');
  const tester = instrumentChoicesAny(activeSession()) ? `
            <label class="label" for="move-job-tester">Tester</label>
            <select class="input" id="move-job-tester" data-change-action="move-job-field" data-arg="instrumentId">
              ${instrumentOptionsHTML(activeSession(), m.instrumentId, 'The tester in use')}
            </select>` : '';
  const field = (id, key, label, extra) => `
            <label class="label" for="${id}">${label}</label>
            <input class="input" id="${id}" data-input-action="move-job-field" data-arg="${key}" value="${escapeHTML(m[key] || '')}" ${extra || ''}>`;
  return head(`Move ${plural(n, 'item')} to a new job`) + `
        <div class="sheet-scroll move-job-scroll">
          <p class="muted move-job-note">Moving:</p>
          <ul class="move-job-list">${rows}</ul>
          <label class="label" for="move-job-client">New job\u2019s client</label>
          <input class="input" id="move-job-client" data-input-action="move-job-field" data-arg="client" value="${escapeHTML(m.client || '')}" list="move-job-clients" autocomplete="off" placeholder="Client">
          <datalist id="move-job-clients">${clientOpts}</datalist>
          <label class="label" for="move-job-site">New job\u2019s site</label>
          <input class="input" id="move-job-site" data-input-action="move-job-field" data-arg="site" value="${escapeHTML(m.site || '')}" list="move-job-sites" autocomplete="off" placeholder="Site">
          <datalist id="move-job-sites">${siteOpts}</datalist>
          <details class="move-job-more">
            <summary>More details</summary>
            ${field('move-job-name', 'name', 'Job name', 'autocomplete="off"')}
            ${field('move-job-date', 'date', 'Date', 'type="date"')}
            ${field('move-job-engineer', 'engineer', 'Engineer', 'autocomplete="off"')}
            ${tester}
            ${field('move-job-prefix', 'prefix', 'Asset prefix', 'autocomplete="off" autocapitalize="characters"')}
            <p class="muted move-job-note">Copied from this job. Job notes, the certificate number and whether it’s finished stay here.</p>
          </details>
        </div>
        <p class="move-job-error" id="move-job-error" role="alert">${escapeHTML(m.error || '')}</p>
        <button class="btn-primary sheet-pin" id="move-job-continue" data-action="move-job-continue">Continue</button>
      </div>`;
}

// V103 (Stage 9B): Move to another job — an EXISTING one. Steps in one sheet
// slot: 'pick' (the jobs, a filter at MOVE_TO_FILTER_AT+ — typing hides rows in
// place), 'clash' (asset numbers already there, one card each: radios + a new
// number field — no render while open, MAP rule 3), 'confirm' (buttons only, so a
// repaint is allowed) and 'blocked'. Logic: session.js.
function renderMoveToSheet(sess) {
  const m = state.moveTo;
  if (!m || !sess || String(m.from) !== String(sess.id)) return '';
  const head = (title) => `
      <div class="modal-backdrop" id="move-to-backdrop" data-action="move-to-close"></div>
      <div class="bulk-sheet move-job-sheet move-to-sheet" role="dialog" aria-label="${escapeHTML(title)}">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
          <button class="fail-close-btn" id="move-to-close" data-action="move-to-close" aria-label="Cancel">\u00d7</button>
        </div>`;
  const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  if (m.step === 'blocked') {
    return head('Can\u2019t move these items') + `
        <p class="move-job-why">${escapeHTML(m.why || '')}</p>
        <button class="btn-primary" id="move-to-ok" data-action="move-to-close">OK</button>
      </div>`;
  }
  const sum = moveJobSummary(sess, m.ids);
  if (m.step === 'pick') {
    const jobs = moveToTargets(sess);
    const q = String(m.filter || '').trim().toLowerCase();
    let shown = 0;
    const rows = jobs.map((s) => {
      const hay = moveToHay(s);
      const hit = !q || hay.indexOf(q) !== -1;
      if (hit) shown++;
      const n = (s.items || []).length;
      const sub = [formatDate(s.date), plural(n, 'item')].filter(Boolean).join(' \u00b7 ');
      if (s.locked) {
        return `<li class="move-to-job is-locked" data-hay="${escapeHTML(hay)}"${hit ? '' : ' hidden'}>
            <span class="move-to-job-title">${icon('lock')} ${escapeHTML(moveToTitle(s))}</span>
            <span class="muted move-to-job-sub">${escapeHTML(sub)} \u00b7 Finished \u2014 reopen it first</span></li>`;
      }
      return `<li class="move-to-job" data-hay="${escapeHTML(hay)}"${hit ? '' : ' hidden'}>
            <button type="button" class="move-to-job-btn" data-action="move-to-pick" data-arg="${escapeHTML(String(s.id))}">
              <span class="move-to-job-title">${escapeHTML(moveToTitle(s))}</span>
              <span class="muted move-to-job-sub">${escapeHTML(sub)}</span>
            </button></li>`;
    }).join('');
    const filter = jobs.length > MOVE_TO_FILTER_AT ? `
          <input aria-label="Find a job" class="input move-to-filter" id="move-to-filter" type="search" data-input-action="move-to-filter" value="${escapeHTML(m.filter || '')}" placeholder="Find a job" autocomplete="off">` : '';
    return head(`Move ${plural(sum.n, 'item')} to\u2026`) + `
        <div class="sheet-scroll move-job-scroll">${filter}
          <ul class="move-to-list">${rows}</ul>
          <p class="muted move-job-note" id="move-to-none"${shown ? ' hidden' : ''}>No job matches.</p>
        </div>
      </div>`;
  }
  const target = (state.sessions || []).find(s => s && String(s.id) === String(m.to));
  if (!target) return '';
  const to = moveToTitle(target);
  if (m.step === 'clash') {
    const tItem = (id) => (target.items || []).find(it => it && String(it.id) === String(id));
    const sItem = (id) => (sess.items || []).find(it => it && String(it.id) === String(id));
    const side = (label, it) => {
      if (!it) return '';
      const res = it.result === 'fail' ? '<span class="fail-text">FAIL</span>' : (it.result === 'pass' ? '<span class="pass-text">PASS</span>' : '');
      const ph = (typeof photoCountForItemAll === 'function') ? photoCountForItemAll(it.id) : 0;
      const when = it.ts ? formatTimestampCSV(it.ts) : '';
      const bits = [it.itemType, it.location].filter(x => x != null && String(x).trim() !== '').map(x => escapeHTML(String(x)));
      return `<div class="move-to-side"><span class="move-to-side-label">${label}</span>
              <span>${bits.join(' \u00b7 ') || '(no details)'} ${res}${ph ? ' ' + icon('camera') + ph : ''}</span>
              ${when ? `<span class="muted move-to-side-when">${escapeHTML(when)}</span>` : ''}</div>`;
    };
    const opts = [
      ['leave', 'Leave it here'],
      ['keep', 'Keep the one already there (delete this one)'],
      ['replace', 'Use this one instead (delete the one there)'],
      ['renumber', 'Give it a new number']
    ];
    const cards = m.clashes.map((c, i) => {
      const it = sItem(c.id);
      if (!it) return '';
      return `<div class="move-to-card">
            <p class="move-to-card-no">${escapeHTML(String(it.assetNo))}</p>
            ${side('Moving', it)}
            ${side('Already in ' + escapeHTML(to), tItem(c.with))}
            <div class="move-to-opts" role="radiogroup">
              ${opts.map(([v, l]) => `<label class="move-to-opt"><input type="radio" name="move-to-c${i}" value="${v}" data-change-action="move-to-choice" data-arg="${escapeHTML(c.id)}"${c.choice === v ? ' checked' : ''}> ${l}</label>`).join('')}
            </div>
            <div class="move-to-new" id="move-to-new-${i}"${c.choice === 'renumber' ? '' : ' hidden'}>
              <label class="label" for="move-to-newno-${i}">New asset number</label>
              <input class="input" id="move-to-newno-${i}" data-input-action="move-to-newno" data-arg="${escapeHTML(c.id)}" value="${escapeHTML(c.newNo || '')}" autocomplete="off" autocapitalize="characters">
            </div>
          </div>`;
    }).join('');
    const all = m.clashes.length >= 3 ? `
          <div class="move-to-all"><span class="muted">Apply to all:</span>
            ${opts.filter(o => o[0] !== 'renumber').map(([v, l]) => `<button type="button" class="btn-secondary move-to-all-btn" data-action="move-to-all" data-arg="${v}">${escapeHTML(l.replace(/ \(.*\)$/, ''))}</button>`).join('')}
          </div>` : '';
    return head(`Already in ${to}`) + `
        <div class="sheet-scroll move-job-scroll">
          <p class="move-job-note">${m.clashes.length === 1 ? 'This asset number is' : 'These asset numbers are'} already in <strong>${escapeHTML(to)}</strong>. A job can\u2019t hold the same number twice \u2014 choose what happens to each.</p>${all}
          ${cards}
        </div>
        <p class="move-job-error" id="move-to-error" role="alert">${escapeHTML(m.error || '')}</p>
        <button class="btn-primary sheet-pin" id="move-to-continue" data-action="move-to-continue">Continue</button>
        <button class="btn-secondary move-job-back" id="move-to-back" data-action="move-to-back">Back</button>
      </div>`;
  }
  // 'confirm'
  const plan = moveToPlan(sess, target, m);
  const from = sess.site || sess.name || 'this job';
  const moving = plan.move;
  let fails = 0, photos = 0;
  for (const it of moving) {
    if (it.result === 'fail') fails++;
    photos += (typeof photoCountForItemAll === 'function') ? photoCountForItemAll(it.id) : 0;
  }
  const bits = [plural(moving.length, 'item')];
  if (fails) bits.push(plural(fails, 'fail'));
  if (photos) bits.push(plural(photos, 'photo'));
  const notes = [];
  const del = plan.delFrom.concat(plan.delTo);
  if (del.length) {
    const dp = del.reduce((t, id) => t + ((typeof photoCountForItemAll === 'function') ? photoCountForItemAll(id) : 0), 0);
    notes.push(`${plural(del.length, 'item')} will be deleted${dp ? ' (with ' + plural(dp, 'photo') + ')' : ''} \u2014 this can\u2019t be undone.`);
  }
  if (sess.certNo || sess.reportAt) {
    notes.push(`A certificate has already been made for this job${sess.certNo ? ' (No. ' + sess.certNo + ')' : ''}. It lists these items \u2014 make it again after moving.`);
  }
  if (target.certNo || target.reportAt) {
    notes.push(`A certificate has already been made for ${to}${target.certNo ? ' (No. ' + target.certNo + ')' : ''}. Make it again after the move to include these items.`);
  }
  const tFrom = instrumentDisplayName(instrumentForSession(sess));
  const tTo = instrumentDisplayName(instrumentForSession(target));
  if (tFrom !== tTo) {
    notes.push(`These items were logged with ${tFrom || 'no tester set'}; ${to} uses ${tTo || 'no tester set'}. Its certificate will show ${tTo || 'no tester'} for them.`);
  }
  const renum = Object.keys(plan.renumber).length;
  const left = [];
  if (renum) left.push(`${plural(renum, 'item')} will get a new asset number.`);
  if (sess.items.length - moving.length - plan.delFrom.length <= 0) left.push(`Every item leaves \u2014 ${from} will be left empty. Delete it from the Jobs list when you\u2019re ready.`);
  if (photos || moving.some(it => mapPinOf(it))) left.push('Their photos and map pins go with them.');
  return head('Are you sure?') + `
        <p class="move-job-msg">Move ${escapeHTML(bits.join(' \u00b7 '))} from <strong>${escapeHTML(from)}</strong> into <strong>${escapeHTML(to)}</strong>?</p>
        ${notes.map(x => `<p class="move-job-warn">${icon('triangle-alert')} ${escapeHTML(x)}</p>`).join('')}
        ${left.map(x => `<p class="muted move-job-note">${escapeHTML(x)}</p>`).join('')}
        <button class="btn-primary" id="move-to-go" data-action="move-to-go">Move ${plural(moving.length, 'item')}</button>
        <button class="btn-secondary move-job-back" id="move-to-back" data-action="move-to-back">Back</button>
      </div>`;
}

function refreshOverviewBody() {
  const sess = activeSession();
  if (!sess) return;
  const wrap = document.querySelector('.overview-body');
  if (!wrap) return;
  wrap.innerHTML = renderOverviewBodyHTML(sess);
}

// v24 (E7): selecting/deselecting a row in selection mode used to call full
// render(). The only things that change are all confined to the overview screen:
//   • the item rows (selected styling)           — inside .overview-body
//   • the header "N selected" count              — outside .overview-body
//   • the selection-bar count + its button's     — outside .overview-body
//     disabled state
// selectionMode itself does NOT change here (the body.has-selection-bar class is
// therefore stable), and no modal opens or closes — so a full render is overkill.
// This helper rebuilds the body (reusing refreshOverviewBody) and patches the two
// out-of-body counts in place via textContent / a disabled toggle. If any of the
// expected nodes is missing (e.g. we're somehow not in selection mode), it falls
// back to a full render() so there is never a path that leaves the screen stale.
function refreshOverviewSelection() {
  if (state.view !== 'overview' || !state.selectionMode) { render(); return; }
  const body = document.querySelector('.overview-body');
  if (!body) { render(); return; }
  refreshOverviewBody();
  const n = state.selectedIndices.length;
  // Header "N selected"
  const headerCount = document.querySelector('.header-row .site-name');
  if (headerCount) headerCount.textContent = `${n} selected`;
  // Selection-bar count + Edit-selected button disabled state
  const barCount = document.querySelector('.selection-bar-count');
  if (barCount) barCount.textContent = `${n} selected`;
  const editBtn = document.getElementById('bulk-edit-menu-btn');
  if (editBtn) editBtn.disabled = (n === 0);
}


// V146 (3A): the Job settings Client and Site suggestions — a plain <datalist>
// (fine on iOS for a simple typed pick, and no list of our own to tap past).
// Sites: the typed client's when it is a saved one, else every site, as the
// New Job form does (computeNfSiteSuggestions). Typing a client refreshes the
// site list in place (dispatch 'ef-client') — never a render (MAP rule 3).
function efClientOptionsHTML() {
  const org = (typeof placesOrgForJob === 'function') ? placesOrgForJob(activeSession()) : '';   // V176
  const list = org ? placesClientNames(org) : sortedClients().map(c => c.name);
  return list.map(n => `<option value="${escapeHTML(n)}"></option>`).join('');
}

// V176: every saved client and site name a job may be given (the Move and
// Duplicate sheets) — its business's shared list when that is on, else my own.
function jobPlaceNames(sess) {
  const copy = (typeof businessForCopy === 'function' && sess) ? businessForCopy(sess.businessId) : '';
  const org = (typeof placesOrgOf === 'function' && sess) ? placesOrgOf(copy) : '';
  if (org) return { clients: placesClientNames(org), sites: placesSiteNames(org, '') };
  return {
    clients: Array.from(new Set((state.clients || []).map(c => c && c.name).filter(Boolean))),
    sites: Array.from(new Set((state.sites || []).map(x => x && x.name).filter(Boolean))),
  };
}
function efSiteOptionsHTML(clientName) {
  const org = (typeof placesOrgForJob === 'function') ? placesOrgForJob(activeSession()) : '';   // V176
  if (org) return placesSiteNames(org, clientName).map(n => `<option value="${escapeHTML(n)}"></option>`).join('');
  const match = findClientByName(String(clientName || '').trim());
  const list = match ? sitesForClient(match.id) : (state.sites || []).slice();
  const seen = new Set();
  const names = [];
  list.forEach(st => {
    const key = String(st.name || '').toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    names.push(st.name);
  });
  names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  return names.map(n => `<option value="${escapeHTML(n)}"></option>`).join('');
}

// V200 (2A 3A): Job settings' "Needs a certificate". It starts as the job's site or client says;
// changed here, it is this job's own. An Engineer's job in a team is theirs to change until
// it's locked. Not shown where nobody makes certificates, or once this job has one.
function jobCertNeedMay(sess) { return !!sess && !(sess.locked && typeof businessCertHidden === 'function' && businessCertHidden(sess)); }
function renderJobCertNeedHTML(sess) {
  if (!sess || sess.certNo || reportAtMs(sess) !== null) return '';
  const a = certNeedFinder()(sess), f = state.editForm || {}, on = typeof f.cert === 'boolean' ? f.cert : a.need;
  if (a.off && !a.own && !a.place) return '';
  const sub = a.own ? 'Set for this job.' : a.place ? 'As its client or site says. Change it here for this job only.' : 'Switch off for a job that doesn’t need one.';
  return `
        <div class="lock-toggle-row" id="ef-cert-row">
          <div class="lock-toggle-text"><div class="lock-toggle-title">${icon('file-text')} Needs a certificate</div>
            <div class="lock-toggle-sub">${jobCertNeedMay(sess) ? sub : 'This job is finished, so the office changes this.'}</div></div>
          <label class="toggle-switch">
            <input type="checkbox" id="ef-cert" aria-label="Needs a certificate" data-change-action="ef-cert"${on ? ' checked' : ''}${jobCertNeedMay(sess) ? '' : ' disabled'}>
            <span class="toggle-slider"></span>
          </label>
        </div>`;
}

function renderEditSession() {
  const lockChecked = state.editForm.locked ? 'checked' : '';
  const sess = activeSession();
  // v56: per-session retest reminder control. Only shown when the feature is on.
  // Instant-apply (not part of the editForm draft) — flagging/unflagging and the
  // interval persist immediately via their own helpers, like the other toggles
  // that act directly on the session. The due date shown uses the session's
  // CURRENTLY-SAVED date; if the user is also editing the date above, the new due
  // date appears once they Save (the chip/banner recompute on the next render).
  // v61: testing time. ALWAYS shown when it can be computed — deliberately NOT
  // gated on the Item Timestamps setting (decision Q8A), because a derived
  // figure nobody can see unless they enabled an unrelated setting is not a
  // feature. The setting now gates the CSV Time column only.
  //
  // sessionDuration() returns null when there's nothing worth showing (fewer
  // than two timestamped items — e.g. any job logged before v61 with the setting
  // off), and this block then renders nothing at all rather than "0m". Same
  // omit-the-line pattern as the v59 stats footer.
  let durationBlock = '';
  const dur = sess ? sessionDuration(sess) : null;
  if (dur) {
    const sub = dur.multiDay
      ? 'This job was logged over more than one day, so there is no single elapsed time to show.'
      : 'From the first item logged to the last. It includes any breaks, so it is not time on tools.';
    durationBlock = `
      <div class="session-duration-row">
        <div class="session-duration-label">${icon('timer')} Testing time</div>
        <div class="session-duration-value">${escapeHTML(dur.text)}</div>
        <div class="session-duration-sub">${sub}</div>
      </div>
    `;
  }

  let retestBlock = '';
  if (sess && state.retestRemindersEnabled && !retestsByJob()) {
    retestBlock = typeof retestsTickHTML === 'function' ? retestsTickHTML(sess) : '';   // V191 (3A): the site's tick
  } else if (sess && retestShown(sess)) {
    const tracked = !!sess.retestTrack;
    if (!tracked) {
      retestBlock = `
        <div class="lock-toggle-row">
          <div class="lock-toggle-text">
            <div class="lock-toggle-title">${icon('bell')} Remind me to chase this for retest</div>
            <div class="lock-toggle-sub">Adds this job to your retest chase list so you're reminded to contact the customer and rebook when it's due. Use it for clients you want to win repeat work from.</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="ef-retest" data-change-action="ef-retest-toggle">
            <span class="toggle-slider"></span>
          </label>
        </div>
      `;
    } else {
      const months = Number(sess.retestMonths) || defaultRetestMonths();
      const dueStr = retestMonthLabel(sess.date, months);   // V87: "September 2027"
      const contact = sess.retestContact;
      let contactLine = '';
      if (contact && contact.status === 'booked') {
        contactLine = `<div class="lock-toggle-sub" style="margin-top:6px;color:var(--pass-word)">${icon('check')} Marked as rebooked${contact.at ? ' on ' + escapeHTML(formatDate(contact.at.slice(0, 10))) : ''}. Clear it below to chase again.</div>`;
      } else if (contact && contact.status === 'declined') {
        contactLine = `<div class="lock-toggle-sub" style="margin-top:6px;color:var(--text-muted)">Marked as declined${contact.at ? ' on ' + escapeHTML(formatDate(contact.at.slice(0, 10))) : ''} (lost the job). Clear it below to chase again.</div>`;
      }
      retestBlock = `
        <div class="lock-toggle-row">
          <div class="lock-toggle-text">
            <div class="lock-toggle-title">${icon('bell')} Retest reminder on</div>
            <div class="lock-toggle-sub">Due ${dueStr ? '<strong>' + escapeHTML(dueStr) + '</strong>' : '—'} (the month of this test + the interval below — a retest is due for the whole month). This job is on your chase list.</div>
            ${contactLine}
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="ef-retest" data-change-action="ef-retest-toggle" checked>
            <span class="toggle-slider"></span>
          </label>
        </div>
        <label class="label">Retest interval (months)</label>
        <input aria-label="Retest interval (months)" class="input" id="ef-retest-months" data-input-action="ef-retest-months" type="number" inputmode="numeric" min="1" max="120" value="${escapeHTML(String(months))}">
        <p class="muted" style="margin:6px 0 0;font-size:0.75rem">Captured from your default when you switched this on; change it here for this job only.</p>
      `;
    }
  }
  return `
    <div class="screen">
      <header class="header-row">
        <button class="icon-btn" id="cancel-edit-btn" data-action="edit-back" aria-label="Back">${icon('chevron-left')}</button>
        <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">Job settings</div>
        <span style="width:40px"></span>
      </header>
      <div class="card">
        <div class="es-cols"><div class="es-job">
        <!-- V146 (3A): client and site in their own boxes, joined on Save. -->
        <label class="label">Client</label>
        <input aria-label="Client" class="input" id="ef-client" list="ef-client-list" data-input-action="ef-client" value="${escapeHTML(state.editForm.client || '')}" placeholder="Optional" autocomplete="off">
        <datalist id="ef-client-list">${efClientOptionsHTML()}</datalist>
        <label class="label">Site</label>
        <input aria-label="Site" class="input" id="ef-site" list="ef-site-list" data-input-action="ef-site" value="${escapeHTML(state.editForm.site)}" autocomplete="off">
        <datalist id="ef-site-list">${efSiteOptionsHTML(state.editForm.client)}</datalist>
        <p class="muted" style="margin:6px 0 0;font-size:0.75rem">The client and site saved on this job. Changing them here changes only this job, not your Clients list.</p>
        <label class="label">Engineer</label>
        <input aria-label="Engineer" class="input" id="ef-engineer" data-input-action="ef-engineer" value="${escapeHTML(state.editForm.engineer)}">
        <label class="label">Job name</label>
        <input aria-label="Job name" class="input" id="ef-name" data-input-action="ef-name" value="${escapeHTML(state.editForm.name)}">
        <label class="label">Date</label>
        <input aria-label="Date" class="input input-date" id="ef-date" data-input-action="ef-date" type="date" value="${escapeHTML(state.editForm.date)}">
        <label class="label">Asset number prefix</label>
        <input aria-label="Asset number prefix" class="input" id="ef-prefix" data-input-action="ef-prefix" value="${escapeHTML(state.editForm.prefix)}">
        </div><div class="es-set">

        <!-- v8: lock toggle. When on, Pass/Fail/Copy on the testing screen are disabled.
             Bulk edit and item delete from the overview still work, so mistakes can be
             corrected without unlocking the whole session. -->
        <div class="lock-toggle-row">
          <div class="lock-toggle-text">
            <div class="lock-toggle-title">${icon('check')} Finished</div>
            <div class="lock-toggle-sub">No more items can be added. You can still correct one.</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="ef-locked" data-change-action="ef-locked" ${lockChecked}>
            <span class="toggle-slider"></span>
          </label>
        </div>
        ${typeof renderEditSessionInstrumentBlock === 'function' ? renderEditSessionInstrumentBlock() : ''}
        ${renderJobCertNeedHTML(sess)}
        ${retestBlock}
        ${durationBlock}
        </div></div>

        <div class="btn-row es-save">
          <button class="btn-secondary" id="ef-cancel" data-action="edit-cancel">Cancel</button>
          <button class="btn-primary" id="ef-save" data-action="edit-save">Save</button>
        </div>
      </div>
      <!-- V150: the job's business and Change… — only for someone in 2+ businesses
           (or a job with a move on record). Outside the form, like Duplicate. -->
      ${renderJobNotesCardHTML(sess)}
      ${typeof businessJobCardHTML === 'function' ? businessJobCardHTML(sess) : ''}
      <!-- V102 (1B): below Save/Cancel, so it never reads as part of the form. -->
      ${typeof simpleHidesOnJob === 'function' && simpleHidesOnJob(sess, 'copy') ? '' : `<div class="card dup-job-card">
        <button class="btn-secondary dup-job-open" id="ef-dup-btn" data-action="dup-job-open">Duplicate this job\u2026</button>
        <p class="muted dup-job-hint">A full copy \u2014 items, results, readings, notes and photos \u2014 as a new job.</p>
        <p class="move-job-error" id="ef-dup-error" role="alert"></p>
      </div>`}
    </div>
    ${siteNotesSheetHTML()}
    ${renderDupJobSheet(sess)}
    ${typeof renderBusinessMoveSheet === 'function' ? renderBusinessMoveSheet(sess) : ''}
  `;
}

// V102 (Stage 9, duplicate): one sheet slot, five steps — 'form' (client + site,
// More details; typing, so it never renders itself — MAP rule 3), 'confirm' (the
// "Are you sure?", buttons only), 'working' (fetching / copying; no buttons),
// 'partial' (cloud photos that couldn't be fetched: 4A) and 'blocked'. Shares
// the Move sheet's styles. Logic: session.js.
function renderDupJobSheet(sess) {
  const m = state.dupJob;
  if (!m || !sess || String(m.from) !== String(sess.id)) return '';
  const working = m.step === 'working';
  const head = (title) => `
      <div class="modal-backdrop" id="dup-job-backdrop" ${working ? '' : 'data-action="dup-job-close"'}></div>
      <div class="bulk-sheet move-job-sheet dup-job-sheet" role="dialog" aria-label="${escapeHTML(title)}">
        <div class="bulk-sheet-handle"></div>
        <div class="bulk-sheet-header">
          <span class="fail-close-spacer"></span>
          <h3 class="bulk-sheet-title">${escapeHTML(title)}</h3>
          ${working ? '<span class="fail-close-spacer"></span>' : '<button class="fail-close-btn" id="dup-job-close" data-action="dup-job-close" aria-label="Cancel">\u00d7</button>'}
        </div>`;
  const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  if (m.step === 'blocked') {
    return head('Can\u2019t duplicate this job') + `
        <p class="move-job-why">${escapeHTML(m.why || '')}</p>
        <button class="btn-primary" id="dup-job-ok" data-action="dup-job-close">OK</button>
      </div>`;
  }
  if (working) {
    return head('Duplicating\u2026') + `
        <p class="move-job-msg" id="dup-job-progress" role="status">Copying\u2026</p>
        <p class="muted move-job-note">Keep the app open until the copy opens.</p>
      </div>`;
  }
  if (m.step === 'partial') {
    return head('Some photos aren\u2019t here') + `
        <p class="move-job-msg">${escapeHTML(plural(m.failed || 0, 'photo'))} only in the cloud couldn\u2019t be fetched \u2014 check you\u2019re online and signed in. Duplicate without ${m.failed === 1 ? 'it' : 'them'}? The original keeps ${m.failed === 1 ? 'it' : 'them'} either way.</p>
        <button class="btn-primary" id="dup-job-without" data-action="dup-job-without">Duplicate without ${m.failed === 1 ? 'it' : 'them'}</button>
        <button class="btn-secondary move-job-back" id="dup-job-back" data-action="dup-job-back">Back</button>
      </div>`;
  }
  const sum = dupJobSummary(sess);
  if (m.step === 'confirm') {
    const from = sess.site || sess.name || 'this job';
    const to = moveJobTitle(m.client, m.site);
    const bits = [plural(sum.n, 'item')];
    if (sum.fails) bits.push(plural(sum.fails, 'fail'));
    if (sum.photos) bits.push(plural(sum.photos, 'photo') + (sum.bytes ? ' (about ' + formatBytes(sum.bytes) + ')' : ''));
    const cloud = sum.cloud ? `
        <p class="muted move-job-note">${escapeHTML(plural(sum.cloud, 'photo'))} ${sum.cloud === 1 ? 'is' : 'are'} only in the cloud and will be fetched first.</p>` : '';
    const space = sum.photos ? `
        <p class="muted move-job-note">The copied photos take up space again, on this device and in the cloud.</p>` : '';
    return head('Are you sure?') + `
        <p class="move-job-msg">Copy ${escapeHTML(bits.join(' \u00b7 '))} from <strong>${escapeHTML(from)}</strong> into a new job for <strong>${escapeHTML(to)}</strong>?</p>${cloud}${space}
        <p class="muted move-job-note">The copy is not finished or exported, and gets its own certificate number when you make one. Both jobs hold the same items until you remove what doesn\u2019t belong.</p>
        <button class="btn-primary" id="dup-job-go" data-action="dup-job-go">Duplicate</button>
        <button class="btn-secondary move-job-back" id="dup-job-back" data-action="dup-job-back">Back</button>
      </div>`;
  }
  // 'form'
  const names = jobPlaceNames(activeSession());   // V176: the shared list when the job's business has one
  const clientOpts = names.clients
    .map(x => `<option value="${escapeHTML(x)}"></option>`).join('');
  const siteOpts = names.sites
    .map(x => `<option value="${escapeHTML(x)}"></option>`).join('');
  const tester = instrumentChoicesAny(activeSession()) ? `
            <label class="label" for="dup-job-tester">Tester</label>
            <select class="input" id="dup-job-tester" data-change-action="dup-job-field" data-arg="instrumentId">
              ${instrumentOptionsHTML(activeSession(), m.instrumentId, 'The tester in use')}
            </select>` : '';
  const field = (id, key, label, extra) => `
            <label class="label" for="${id}">${label}</label>
            <input class="input" id="${id}" data-input-action="dup-job-field" data-arg="${key}" value="${escapeHTML(m[key] || '')}" ${extra || ''}>`;
  const what = [plural(sum.n, 'item')];
  if (sum.fails) what.push(plural(sum.fails, 'fail'));
  if (sum.photos) what.push(plural(sum.photos, 'photo'));
  return head('Duplicate this job') + `
        <div class="sheet-scroll move-job-scroll">
          <p class="muted move-job-note">Copying ${escapeHTML(what.join(' \u00b7 '))}, with everything on them.</p>
          <label class="label" for="dup-job-client">Copy\u2019s client</label>
          <input class="input" id="dup-job-client" data-input-action="dup-job-field" data-arg="client" value="${escapeHTML(m.client || '')}" list="dup-job-clients" autocomplete="off" placeholder="Client">
          <datalist id="dup-job-clients">${clientOpts}</datalist>
          <label class="label" for="dup-job-site">Copy\u2019s site</label>
          <input class="input" id="dup-job-site" data-input-action="dup-job-field" data-arg="site" value="${escapeHTML(m.site || '')}" list="dup-job-sites" autocomplete="off" placeholder="Site">
          <datalist id="dup-job-sites">${siteOpts}</datalist>
          <details class="move-job-more">
            <summary>More details</summary>
            ${field('dup-job-name', 'name', 'Job name', 'autocomplete="off"')}
            ${field('dup-job-date', 'date', 'Date', 'type="date"')}
            ${field('dup-job-engineer', 'engineer', 'Engineer', 'autocomplete="off"')}
            ${tester}
            ${field('dup-job-prefix', 'prefix', 'Asset prefix', 'autocomplete="off" autocapitalize="characters"')}
            <p class="muted move-job-note">Copied from this job, with its job notes.</p>
          </details>
        </div>
        <p class="move-job-error" id="dup-job-error" role="alert">${escapeHTML(m.error || '')}</p>
        <button class="btn-primary sheet-pin" id="dup-job-continue" data-action="dup-job-continue">Continue</button>
      </div>`;
}

// ============== V147 — the Renumber sheet ==============
// Opened from Edit selected → Renumber (the Overview) or "Renumber from here"
// (the entry screen); joined into the page by render() in render-core.js. Logic
// and the locked decisions: session.js (renumberPlan and friends).
//
// Two steps. 'form' HAS INPUTS (First new number; Up to on "from here"), so while
// it is open nothing may render (MAP rule 3): a refused Check writes its reason
// into #renumber-error in place, which is why that line is always in the markup.
// 'check' is buttons only, so it may repaint.
//
// The form step sits in a real <form> (as V139's sign-in boxes do) so the
// keyboard's Done key — and a scanner's Enter after scanning the first sticker —
// presses Check: implicit submission clicks the submit button, whose data-action
// runs like any tap; dispatch.js cancels the submit itself.
function renumberItemLine(it, i) {
  const bits = [it.assetNo || '—', it.itemType, it.location].map(s => String(s || '').trim()).filter(Boolean);
  return `Item ${i + 1} · ${bits.join(' · ')}`;
}

function renderRenumberSheet() {
  const r = state.renumber;
  const sess = activeSession();
  if (!r || !r.open || !sess) return '';
  const items = sess.items || [];
  const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  const head = (title) => `
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">${title}</h3>
        <button class="fail-close-btn" id="renumber-close" data-action="renumber-close" aria-label="Cancel">×</button>
      </div>`;

  if (r.step === 'check') {
    const rows = r.rows || [];
    // First two, a gap, the last — the whole list when it is short.
    const shown = rows.length <= 4 ? rows : [rows[0], rows[1], null, rows[rows.length - 1]];
    const lines = shown.map(x => x
      ? `<li><span>Item ${x.i + 1}</span><span>${escapeHTML(x.from || '—')} → <strong>${escapeHTML(x.to)}</strong></span></li>`
      : `<li class="renumber-gap" aria-hidden="true">…</li>`).join('');
    const exported = sess.exportedAt ? ' This job has been exported, so it will show as changed.' : '';
    return `
    <div class="modal-backdrop" id="renumber-backdrop" data-action="renumber-close"></div>
    <div class="bulk-sheet" role="dialog" aria-label="Renumber">${head(`Renumber ${plural(rows.length, 'item')}?`)}
      <ul class="renumber-list" id="renumber-list">${lines}</ul>
      <p class="muted renumber-from">Photos, readings and notes stay with their items.${exported}</p>
      <button class="btn-primary" id="renumber-apply" data-action="renumber-apply">Renumber ${plural(rows.length, 'item')}</button>
      <button class="btn-secondary" id="renumber-back" data-action="renumber-back" style="margin-top:10px">Back</button>
    </div>`;
  }

  let lead = '';
  let upTo = '';
  let title = 'Renumber';
  if (r.kind === 'from') {
    const from = items.findIndex((it, i) => _renumberKey(it, i) === r.fromKey);
    if (from < 0) return '';
    title = `Renumber from item ${from + 1}`;
    lead = `<p class="muted renumber-from" id="renumber-from-line">From ${escapeHTML(renumberItemLine(items[from], from))}</p>`;
    const to = Math.min(Math.max(r.toIdx, from), items.length - 1);
    const opts = [];
    for (let j = from; j < items.length; j++) {
      opts.push(`<option value="${j}"${j === to ? ' selected' : ''}>${escapeHTML(renumberItemLine(items[j], j))}${j === items.length - 1 ? ' (last)' : ''}</option>`);
    }
    upTo = `
      <label class="label" for="renumber-to">Up to</label>
      <select class="input" id="renumber-to" data-change-action="renumber-to" style="margin-bottom:14px">${opts.join('')}</select>`;
  } else {
    const n = (r.indices || []).length;
    title = `Renumber ${plural(n, 'item')}`;
    lead = `<p class="muted renumber-from" id="renumber-from-line">The selected items are numbered in the order they were logged.</p>`;
  }
  const err = r.error || '';
  return `
    <div class="modal-backdrop" id="renumber-backdrop" data-action="renumber-close"></div>
    <div class="bulk-sheet" role="dialog" aria-label="Renumber">${head(title)}
      <form class="renumber-form" id="renumber-form" novalidate>
      ${lead}
      <label class="label" for="renumber-first">First new number</label>
      <input class="input-big" id="renumber-first" data-input-action="renumber-first" value="${escapeHTML(r.first || '')}" placeholder="e.g. 1001" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" style="margin-bottom:14px">${upTo}
      <p class="renumber-error" id="renumber-error"${err ? '' : ' hidden'}>${escapeHTML(err)}</p>
      <button type="submit" class="btn-primary" id="renumber-check" data-action="renumber-check">Check</button>
      </form>
    </div>`;
}

// ============== PATGo PWA — v56 — Retest reminders ==============
// The commercial chase list: tracked jobs that are due (or overdue) for retest,
// most-urgent first, each with the customer to ring and one-tap resolution. This
// is the "sales headspace" screen — deliberately separate from the Sessions list
// (the testing workspace). Reached from the Sessions banner and from Settings →
// Retest Reminders. Gated by the master switch: if the feature is off we bounce
// to Sessions (defence-in-depth — the entry points are already hidden).
function renderRetestReminders() {
  if (!retestShown()) { state.view = 'sessions'; return renderSessions(); }
  const due = activeRetestReminders();

  // The contacted-action sheet (Booked / Declined / clear) for one row.
  let actionSheet = '';
  if (state.retestActionSessionId) {
    const s = state.sessions.find(x => x.id === state.retestActionSessionId);
    if (s) {
      const name = s.site || s.name || 'this job';
      actionSheet = `
        <div class="modal-backdrop" id="retest-action-backdrop" data-action="retest-action-close" style="z-index:300"></div>
        <div class="bulk-sheet" style="z-index:301" role="dialog" aria-label="Retest reminder action">
          <div class="bulk-sheet-handle"></div>
          <div class="bulk-sheet-header">
            <span class="fail-close-spacer"></span>
            <h3 class="bulk-sheet-title">${escapeHTML(name)}</h3>
            <button class="fail-close-btn" id="retest-action-close" data-action="retest-action-close" aria-label="Close">×</button>
          </div>
          <p style="margin:0 0 14px;font-size:0.875rem;line-height:1.5;color:var(--text)">Once you've contacted the customer, mark the outcome to clear this from your chase list.</p>
          <button class="btn-primary" style="margin-bottom:8px" data-action="retest-mark-booked" data-arg="${escapeHTML(s.id)}">${icon('check')} Rebooked — job won</button>
          <button class="btn-secondary" style="margin-bottom:8px" data-action="retest-mark-declined" data-arg="${escapeHTML(s.id)}">Declined — lost the job</button>
          <button class="btn-tertiary" data-action="retest-untrack" data-arg="${escapeHTML(s.id)}">Stop reminding me about this job</button>
        </div>
      `;
    }
  }

  let list;
  if (due.length === 0) {
    list = emptyStateHTML('bell', 'No retests due',
      'When a job you\'ve flagged comes due, it\'ll appear here so you can ring the customer and rebook. Flag a job under its Job settings.');
  } else {
    list = due.map(s => {
      const st = retestStatus(s);
      const dueStr = retestDueLabel(s);   // V87: the due MONTH, e.g. "September 2027"
      const chipCls = st === 'overdue' ? 'retest-chip-overdue'
        : (st === 'duesoon' ? 'retest-chip-soon' : 'retest-chip-upcoming');
      const chipLabel = retestChipLabel(st);
      const client = clientNameForSession(s);
      const titleLine = escapeHTML(s.site || s.name || 'Untitled job');
      const clientLine = (client && client !== (s.site || s.name)) ? `<div class="retest-row-client">${escapeHTML(client)}</div>` : '';
      const itemCount = Array.isArray(s.items) ? s.items.length : 0;
      return `
        <div class="session-card">
          <div class="session-info" data-action="open-session" data-arg="${escapeHTML(s.id)}" data-open="${escapeHTML(s.id)}">
            <div class="session-title">${titleLine}</div>
            ${clientLine}
            <div class="session-meta">Last tested ${escapeHTML(formatDate(s.date))} · ${itemCount} item${itemCount === 1 ? '' : 's'} · due ${dueStr || '—'}</div>
            <div class="session-export-row"><span class="retest-chip ${chipCls}">${icon('bell')} ${escapeHTML(chipLabel)}</span></div>
          </div>
          <button class="icon-btn-sm" data-action="retest-action-open" data-arg="${escapeHTML(s.id)}" aria-label="Mark contacted" title="Mark contacted">${icon('check')}</button>
        </div>
      `;
    }).join('');
  }

  return `
    <div class="screen">
      <header class="header-row">
        <button class="icon-btn" id="retest-back-btn" data-action="go-sessions" aria-label="Back">${icon('chevron-left')}</button>
        <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">Retest reminders</div>
        <button class="icon-btn" id="retest-settings-btn" data-action="settings-page" data-arg="settingsRetest" data-page="settingsRetest" aria-label="Retest settings">${icon('settings')}</button>
      </header>
      <div class="settings-section" style="margin-top:4px">
        <p class="muted" style="margin-top:0">Jobs you've flagged that are coming due for retest, most urgent first. Ring the customer to rebook, then mark each one done.</p>
      </div>
      <div class="sessions-list">${list}</div>
      ${actionSheet}
    </div>
  `;
}


// Top-level Reports area: pick a session to turn into a PDF report. Reached from
// the Sessions screen header (only when reportSettings.enabled) and linked to
// Report Settings. Reuses the session-card visual style from the sessions list.
// Gated entirely by the master switch: setView('reports') falls back to sessions
// if reporting is off (defence-in-depth — the entry buttons are already hidden).
function renderReports() {
  const rs = state.reportSettings;
  // Newest-first, same ordering basis as the sessions list default.
  const sorted = state.sessions.slice().sort((a, b) => {
    const da = Date.parse(a.date) || 0, db = Date.parse(b.date) || 0;
    return db - da;
  });

  const needsCompany = !rs.companyName && settingsPageVisible('settingsReport')
    ? `<div class="info-card" style="margin:0 0 12px"><p class="muted" style="margin:0">Tip: add your company name and logo in Company &amp; Branding so your reports are branded.</p></div>`
    : '';

  let list;
  if (sorted.length === 0) {
    list = emptyStateHTML('file-text', 'Nothing to report yet',
      'Once you\'ve logged a job, you can turn it into a PDF report here.');
  } else {
    // V171 (7B): an Engineer's jobs in a team are the office's to certify — not listed here.
    const mine = sorted.filter(s => !(typeof businessCertHidden === 'function' && businessCertHidden(s)));
    list = !mine.length ? emptyStateHTML('file-text', 'Nothing to report here',
      'The office makes the certificates for your business\u2019s jobs.') : mine.map(s => {
      const passes = s.items.filter(i => i.result === 'pass').length;
      const fails = s.items.filter(i => i.result === 'fail').length;
      const lockMark = s.locked ? `<span class="session-lock" title="Finished">${icon('check')}</span>` : '';
      const biz = typeof businessJobTagHTML === 'function' ? businessJobTagHTML(s) : '';   // V197
      return `
        <div class="session-card">
          <div class="session-info" data-action="produce-report" data-arg="${escapeHTML(s.id)}">
            <div class="session-title">${lockMark}${escapeHTML(s.site || s.name)}</div>
            <div class="session-meta">${escapeHTML(formatDate(s.date))} · ${s.items.length} item${s.items.length === 1 ? '' : 's'} · <span class="pass-text">${passes} pass</span> · <span class="fail-text">${fails} fail</span></div>
            ${biz ? `<div class="session-meta cloud-tags">${biz}</div>` : ''}
          </div>
          <button class="icon-btn-sm" data-action="produce-report" data-arg="${escapeHTML(s.id)}" aria-label="Produce report">${icon('file-text')}</button>
        </div>
      `;
    }).join('');
  }

  return `
    <div class="screen${typeof officeMenuSide === 'function' && officeMenuSide() ? ' jobs-room' : ''}">
      <header class="header-row">
        <button class="icon-btn" id="reports-back-btn" data-action="${state.reportsBack || 'go-sessions'}" aria-label="Back">${icon('chevron-left')}</button>
        <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">Reports</div>
        ${settingsPageVisible('settingsReport') ? `<button class="icon-btn" id="reports-settings-btn" data-action="settings-page" data-arg="settingsReport" data-page="settingsReport" aria-label="Company and Branding">${icon('settings')}</button>` : '<span style="width:40px"></span>'}
      </header>
      <div class="settings-section" style="margin-top:4px">
        <p class="muted" style="margin-top:0">Choose a job to produce a PDF Portable Appliance Test Report. You can preview it before sharing or saving.</p>
      </div>
      ${needsCompany}
      <div class="sessions-list">${list}</div>
    </div>
  `;
}

// ---------- v62: photo evidence markup ----------

// The contents of the fail sheet's photo row: thumbnails of anything staged so
// far, plus the Add button (or a "3 max" note once full).
//
// ⚠ This is rendered BOTH by the fail sheet's full render AND, on its own, by
// session.js's refreshFailPhotoStrip() writing straight into #fail-photo-strip.
// That is deliberate: it lets a photo appear while the "Other…" textarea is
// focused without a render() tearing the field down (the v60.1 rule). Keep it
// self-contained — it must produce valid markup with no surrounding context.
function renderFailPhotoStripInner() {
  // No IndexedDB (or the store failed to open) → no photo UI at all, rather
  // than a button that silently does nothing.
  if (typeof photosSupported === 'function' && !photosSupported()) return '';

  const photos = state.pendingPhotos || [];
  const cap = (typeof PHOTO_MAX_PER_ITEM === 'number') ? PHOTO_MAX_PER_ITEM : 3;

  const thumbs = photos.map((p, i) => `
    <span class="photo-thumb">
      <img src="${escapeHTML(p.url)}" alt="Photo ${i + 1}">
      <button class="photo-thumb-remove" data-action="fail-photo-remove" data-arg="${i}" aria-label="Remove photo ${i + 1}">×</button>
    </span>
  `).join('');

  const addControl = (photos.length >= cap)
    ? `<span class="photo-add-full">${cap} photo maximum</span>`
    : `<button class="photo-add-btn" id="fail-photo-pick-btn" data-action="fail-photo-pick">${icon('camera')} ${photos.length ? 'Add another' : 'Add photo'}</button>`;

  return thumbs + addControl;
}

// The photo strip sheet — viewing and managing the photos on an item that has
// already been logged. Reached from the 📷 chip in the Overview.
//
// Buttons only, no inputs, nothing focusable — so like the v61 asset-history
// sheet this one MAY be rebuilt by render(). The v60.1 no-render rule applies to
// sheets containing fields, which this is not.
function renderPhotoStripSheet() {
  if (!state.photoStripOpen) return '';

  const cap = (typeof PHOTO_MAX_PER_ITEM === 'number') ? PHOTO_MAX_PER_ITEM : 3;
  const photos = state.photoStripPhotos || [];
  const count = photos.length;

  let body;
  if (state.photoStripLoading && !count) {
    body = `<p class="muted photo-strip-loading">Loading photos…</p>`;
  } else if (!count) {
    body = `<p class="muted photo-strip-loading">No photos on this item.</p>`;
  } else {
    // v89 (2A): a photo only in the cloud is a tile with a ☁ — its preview once
    // fetched, a plain cloud until then. Tapping it downloads it.
    const tile = (p, i) => {
      if (!p.cloud) return `<img src="${escapeHTML(p.url)}" alt="Photo ${i + 1}" loading="lazy">`;
      const inner = p.url
        ? `<img src="${escapeHTML(p.url)}" alt="Photo ${i + 1}, in the cloud" loading="lazy">`
        : `<span class="photo-cloud-blank" aria-hidden="true">${icon('cloud')}</span>`;
      return `<button class="photo-cloud-tile${p.busy ? ' is-busy' : ''}" data-action="photo-download" data-arg="${escapeHTML(p.id)}" aria-label="Download photo ${i + 1}" ${p.busy ? 'disabled' : ''}>
              ${inner}
              <span class="photo-cloud-badge">${p.busy ? 'Downloading…' : icon('cloud-download') + ' Tap to download'}</span>
            </button>`;
    };
    body = `
      <div class="photo-strip-grid">
        ${photos.map((p, i) => `
          <figure class="photo-strip-item${p.cloud ? ' is-cloud' : ''}">
            ${tile(p, i)}
            <figcaption>
              <span class="photo-strip-size">${escapeHTML(formatBytes(p.bytes || 0))}${p.cloud ? ' · cloud' : ''}</span>
              <button class="photo-strip-delete" data-action="photo-delete" data-arg="${escapeHTML(p.id)}" aria-label="Delete photo ${i + 1}">Delete</button>
            </figcaption>
          </figure>
        `).join('')}
      </div>
    `;
  }
  const cloudTiles = photos.filter((p) => p.cloud);
  const cloudBytes = cloudTiles.reduce((n, p) => n + (p.bytes || 0), 0);
  const anyBusy = cloudTiles.some((p) => p.busy);
  const downloadAll = cloudTiles.length >= 2
    ? `<button class="photo-add-btn wide photo-download-all" data-action="photo-download-all" ${anyBusy ? 'disabled' : ''}>${icon('cloud-download')} Download all (${cloudTiles.length} · ${escapeHTML(formatBytes(cloudBytes))})</button>`
    : '';

  const addControl = (count >= cap)
    ? `<p class="muted photo-strip-note">${cap} photo maximum reached.</p>`
    : `<button class="photo-add-btn wide" id="photo-strip-add-btn" data-action="photo-strip-add" ${state.photoStripLoading ? 'disabled' : ''}>${icon('camera')} Add another photo</button>`;

  return `
    <div class="modal-backdrop" id="photo-strip-backdrop" data-action="photo-strip-close"></div>
    <!-- V130 (I): the scroller is the body, not the shell (MAP rule 14) — the
         header stays put and the buttons below are pinned, like every other
         sheet. Before, it worked only because .sheet-scroll sits later in the
         stylesheet than the shell's overflow:hidden. -->
    <div class="bulk-sheet" role="dialog" aria-label="Photos on this item">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">Photos${count ? ` (${count})` : ''}</h3>
        <button class="fail-close-btn" id="photo-strip-close" data-action="photo-strip-close" aria-label="Close">×</button>
      </div>
      <div class="sheet-scroll">${body}</div>
      <div class="sheet-pin">${downloadAll}${addControl}</div>
      <input type="file" id="photo-strip-file" data-change-action="photo-strip-file" accept="image/*" style="display:none">
    </div>
  `;
}

// ============== V90 (R18) — the photo manager screen ==============
// Settings → Backup → Manage photos. Markup only; the logic is in
// settings-actions.js (photoMgrModel and the photoMgr* actions). Read-only apart
// from two selects, so it may render freely (MAP rule 3). Previews are painted
// into #pm-t-<id> in place as they arrive; a render simply shows the cached one.
function _pmWhenUK(iso) {
  const d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return '';
  try {
    return d.toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
}

function _pmItemLabel(e) {
  const sess = (state.sessions || []).find((s) => s && String(s.id) === e.s);
  const it = sess && Array.isArray(sess.items) ? sess.items.find((x) => x && String(x.id) === e.i) : null;
  if (!it) return 'Photo';
  const bits = [it.assetNo, it.itemType, it.location].map((x) => String(x || '').trim()).filter(Boolean);
  return bits.length ? bits.join(' \u00b7 ') : 'Photo';
}

function _pmTile(e, pm, vis) {
  const sel = !!pm.selected[e.id];
  const url = photoThumbCached(e.id);
  const inner = url
    ? `<img src="${escapeHTML(url)}" alt="" loading="lazy">`
    : `<span class="pm-thumb-blank" aria-hidden="true">${icon(e.local ? 'camera' : 'cloud')}</span>`;
  const badge = !vis ? '' : (!e.local ? icon('cloud') + ' Cloud only' : (!e.cloud ? 'Not uploaded' : ''));
  const label = `${e.local ? 'Photo on this device' : 'Photo in the cloud'}${sel ? ', selected' : ''}`;
  return `<button class="pm-tile${sel ? ' is-selected' : ''}${e.local ? '' : ' is-cloud'}" data-action="pm-tile" data-arg="${escapeHTML(e.id)}" aria-label="${label}">
      <span class="pm-thumb" id="pm-t-${escapeHTML(e.id)}">${inner}</span>
      ${badge ? `<span class="pm-badge">${badge}</span>` : ''}
      ${pm.selecting ? `<span class="pm-tick" aria-hidden="true">${sel ? icon('check') : ''}</span>` : ''}
    </button>`;
}

function _pmPreviewSheet(m, pm) {
  const p = pm.preview;
  if (!p) return '';
  const e = m.byId.get(p.id);
  if (!e) return '';
  const vis = m.vis;
  const img = p.url
    ? `<img src="${escapeHTML(p.url)}" alt="Photo">`
    : `<span class="pm-thumb-blank">${p.loading ? 'Loading\u2026' : icon('cloud') + ' No preview yet'}</span>`;
  const where = !vis ? 'On this device'
    : (!e.local ? 'Only in the cloud' : (e.cloud ? 'On this device and in the cloud' : 'On this device \u00b7 not uploaded yet'));
  const job = [e.client, e.title, formatDate(e.date)].filter(Boolean).join(' \u00b7 ');
  const taken = _pmWhenUK(e.a);
  const lines = [
    job,
    [taken ? `Taken ${taken}` : '', e.b ? formatBytes(e.b) : ''].filter(Boolean).join(' \u00b7 '),
    where + (e.local ? '' : (e.onPhone ? '' : ' \u00b7 its job isn\u2019t on this device')),
  ].filter(Boolean);
  const btns = [];
  if (vis && !e.local && e.src === 'known' && e.onPhone) btns.push(`<button class="btn-primary" data-action="pm-download" data-arg="${escapeHTML(e.id)}">${icon('cloud-download')} Download</button>`);
  if (vis && e.local && e.cloud) btns.push(`<button class="btn-secondary" data-action="pm-remove" data-arg="${escapeHTML(e.id)}">Remove from device</button>`);
  if (e.locked) btns.push(`<p class="muted pm-note">${icon('lock')} This job is finished. Reopen it to delete its photos.</p>`);
  else if (e.local || vis) btns.push(`<button class="btn-danger" data-action="pm-delete" data-arg="${escapeHTML(e.id)}">${icon('trash-2')} ${vis ? 'Delete everywhere' : 'Delete'}</button>`);
  return `
    <div class="modal-backdrop" data-action="pm-preview-close"></div>
    <div class="bulk-sheet" role="dialog" aria-label="Photo">
      <div class="bulk-sheet-handle"></div>
      <div class="bulk-sheet-header">
        <span class="fail-close-spacer"></span>
        <h3 class="bulk-sheet-title">${escapeHTML(e.onPhone ? _pmItemLabel(e) : 'Photo')}</h3>
        <button class="fail-close-btn" data-action="pm-preview-close" aria-label="Close">&times;</button>
      </div>
      <div class="sheet-scroll">
        <div class="pm-preview-img">${img}</div>
        ${lines.map((l) => `<p class="muted pm-preview-line">${escapeHTML(l)}</p>`).join('')}
      </div>
      <div class="sheet-pin pm-preview-actions">${btns.join('')}</div>
    </div>
  `;
}

function renderPhotoManager() {
  const pm = state.photoMgr;
  const m = photoMgrModel();
  const vis = m.vis;
  const t = m.totals;
  const nSel = Object.keys(pm.selected || {}).filter((id) => m.byId.has(id)).length;
  const anything = m.byId.size > 0;
  const plural = (n) => `${n} photo${n === 1 ? '' : 's'}`;

  const header = `
    <header class="header-row">
      <button class="icon-btn" data-action="pm-back" aria-label="Back">${icon('chevron-left')}</button>
      <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">Manage Photos</div>
      ${anything ? `<button class="pm-select-btn" data-action="pm-select-toggle" ${pm.busy ? 'disabled' : ''}>${pm.selecting ? 'Done' : 'Select'}</button>` : '<span style="width:40px"></span>'}
    </header>`;

  // 3A: the cloud read is a tap, never automatic.
  const cl = pm.cloud;
  let look = '';
  if (vis) {
    if (cl && cl.loading) {
      look = `<p class="muted pm-note">Looking in the cloud\u2026</p>`;
    } else {
      // V90.1 (Peter): a small secondary link, not a big button — it is not a
      // sync, and each look reads the whole photo list. After a look, one line
      // says what it found beyond this phone's jobs.
      if (cl && cl.ok && cl.at) {
        const when = escapeHTML(new Date(cl.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
        const parts = [];
        if (t.awayN) parts.push(`${plural(t.awayN)} from ${t.awayJobs} job${t.awayJobs === 1 ? '' : 's'} not on this device`);
        if (t.orphanN) parts.push(`${plural(t.orphanN)} with no job`);
        const found = parts.length
          ? 'Found ' + parts.join(' \u00b7 ')
          : 'Nothing extra \u2014 every cloud photo belongs to a job on this device.';
        look = `
        <p class="pm-note pm-found" role="status">${found}</p>
        <p class="muted pm-note">Checked at ${when}${cl.capped ? ' \u00b7 very large account: the first 20,000 photos are shown' : ''} \u00b7 <button class="pm-look-link" data-action="pm-look">Look again</button></p>
`;
      } else {
        look = `
        <p class="muted pm-note">Photos of jobs not on this device? <button class="pm-look-link" data-action="pm-look">Look in the cloud</button></p>
`;
      }
      look += `        ${cl && cl.error ? `<p class="pm-note pm-error">${escapeHTML(cl.error)}</p>` : ''}`;
    }
  }

  const totals = `
    <div class="settings-section pm-totals">
      <div class="pm-total-row"><span>${icon('smartphone')} On this device</span><strong>${plural(t.phoneN)} \u00b7 ${escapeHTML(formatBytes(t.phoneB))}</strong></div>
      ${vis ? `<div class="pm-total-row"><span>${icon('cloud')} In the cloud${t.cloudAll ? '' : ' <span class="muted">(jobs on this device)</span>'}</span><strong>${plural(t.cloudN)} \u00b7 ${escapeHTML(formatBytes(t.cloudB))}</strong></div>` : ''}
      ${look}
    </div>`;

  const opt = (v, cur, label) => `<option value="${v}"${cur === v ? ' selected' : ''}>${label}</option>`;
  const controls = anything ? `
    <div class="list-controls">
      ${vis ? `<label class="control-field">
        <span class="control-label">Show</span>
        <select class="sort-select" data-change-action="pm-filter">
          ${opt('all', m.filter, 'All')}${opt('phone', m.filter, 'On this device')}${opt('cloud', m.filter, 'Cloud only')}${opt('notup', m.filter, 'Not uploaded yet')}
        </select>
      </label>` : ''}
      <label class="control-field">
        <span class="control-label">Sort jobs</span>
        <select class="sort-select" data-change-action="pm-sort">
          ${opt('newest', pm.sort, 'Newest')}${opt('oldest', pm.sort, 'Oldest')}${opt('space', pm.sort, 'Most space')}
        </select>
      </label>
    </div>` : '';

  const busy = pm.busy ? `<p class="pm-busy" id="pm-busy" role="status">${escapeHTML(pm.busy)}</p>` : '';

  let body;
  if (!m.total) {
    body = !anything
      ? emptyStateHTML('camera', 'No photos yet', 'Photos are added from the FAIL screen. They\u2019ll appear here, grouped by job.')
      : `<p class="muted pm-note">No photos match this filter.</p>`;
  } else {
    body = m.groups.map((g) => {
      const allSel = g.photos.every((e) => pm.selected[e.id]);
      const sub = g.orphan
        ? [`Their job was deleted, or never reached the cloud`, `${plural(g.photos.length)} \u00b7 ${formatBytes(g.bytes)}`]
        : [g.client, formatDate(g.date), `${plural(g.photos.length)} \u00b7 ${formatBytes(g.bytes)}`,
          // V146 (1A): a job whose name hasn't come yet says why.
          g.onPhone ? '' : (g.unnamed ? (pm.names && pm.names.loading ? 'finding its name\u2026' : 'its name shows when you\u2019re connected') : 'not on this device')];
      return `
        <section class="pm-group">
          <div class="pm-group-head">
            ${pm.selecting ? `<button class="pm-group-tick${allSel ? ' is-on' : ''}" data-action="pm-select-job" data-arg="${escapeHTML(g.key)}" aria-label="${allSel ? 'Deselect' : 'Select'} every photo in this job">${allSel ? icon('check') : ''}</button>` : ''}
            <div class="pm-group-text">
              <div class="pm-group-title">${g.locked ? `<span class="session-lock" title="Finished">${icon('check')}</span>` : ''}${escapeHTML(g.title)}</div>
              <div class="pm-group-sub">${escapeHTML(sub.filter(Boolean).join(' \u00b7 '))}</div>
            </div>
          </div>
          <div class="pm-grid">${g.shown.map((e) => _pmTile(e, pm, vis)).join('')}</div>
        </section>`;
    }).join('');
    if (m.more) body += `<button class="backup-action-btn pm-more" data-action="pm-more">Show more (${m.more} more)</button>`;
  }

  let bar = '';
  if (pm.selecting) {
    const sel = Object.keys(pm.selected || {}).map((id) => m.byId.get(id)).filter(Boolean);
    const bytes = sel.reduce((n, e) => n + (e.b || 0), 0);
    const canRemove = sel.some((e) => e.local && e.cloud);
    const canDown = sel.some((e) => !e.local && e.src === 'known' && e.onPhone);
    const canDel = sel.some((e) => !e.locked && (e.local || vis));
    const off = (ok) => (ok && !pm.busy) ? '' : 'disabled';
    bar = `
      <div class="selection-bar pm-bar">
        <span class="selection-bar-count">${nSel} selected${nSel ? ` \u00b7 ${escapeHTML(formatBytes(bytes))}` : ''}</span>
        ${vis ? `<button class="selection-bar-action pm-bar-btn" data-action="pm-remove" ${off(canRemove)}>Remove from device</button>
        <button class="selection-bar-action pm-bar-btn" data-action="pm-download" ${off(canDown)}>${icon('cloud-download')} Download</button>` : ''}
        <button class="selection-bar-action pm-bar-btn is-danger" data-action="pm-delete" ${off(canDel)}>${icon('trash-2')} ${vis ? 'Delete everywhere' : 'Delete'}</button>
      </div>`;
  }

  return `
    <div class="screen pm-screen">
      ${header}
      ${totals}
      ${controls}
      ${busy}
      ${body}
    </div>
    ${bar}
    ${_pmPreviewSheet(m, pm)}
  `;
}

// ============== V91 (roadmap Stage 4) — Jobs on this phone ==============
// Settings → Backup → Jobs on this phone (5A). Logic in settings-actions.js
// (jobMgr*, tidy*). Signed in only — signed out it is never linked; a stray
// visit shows a line saying so. 🛡 = on this phone AND safe in the cloud;
// ☁ stays "only in the cloud" (Peter, V91 4A — Stage 5 relies on it).

// The tidy-up block (8A/9A) — the offer's two actions, also shown at the top of
// this screen. '' when there is nothing to tidy.
function renderTidyBlock(m, cls) {
  if (!m || !m.active || (!m.jobs.length && !m.photos.length)) return '';
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const lines = [];
  if (m.jobs.length) {
    lines.push(`
        <div class="tidy-row">
          <span class="tidy-text">${pl(m.jobs.length, 'job')} older than ${pl(m.jobAge, 'month')} (${pl(m.jobItems, 'item')})</span>
          <button class="backup-action-btn tidy-btn" data-action="tidy-jobs">Remove from device</button>
        </div>`);
  }
  if (m.photos.length) {
    lines.push(`
        <div class="tidy-row">
          <span class="tidy-text">${pl(m.photos.length, 'photo')} older than ${pl(m.photoAge, 'month')} (${escapeHTML(formatBytes(m.photoBytes))})</span>
          <button class="backup-action-btn tidy-btn" data-action="tidy-photos">Remove from device</button>
        </div>`);
  }
  return `
      <div class="tidy-block ${cls || ''}">
        <p class="tidy-lead">Safe in the cloud and can come off this device:</p>
        ${lines.join('')}
      </div>`;
}

function renderJobManager() {
  const jm = state.jobMgr || {};
  const m = jobMgrModel();
  const header = `
    <header class="header-row">
      <button class="icon-btn" data-action="jm-back" aria-label="Back">${icon('chevron-left')}</button>
      <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">Jobs on This Device</div>
      ${m.active && m.counts.all ? `<button class="pm-select-btn" data-action="jm-select-toggle" ${jm.busy ? 'disabled' : ''}>${jm.selecting ? 'Done' : 'Select'}</button>` : '<span style="width:40px"></span>'}
    </header>`;
  if (!m.active) {
    return `
    <div class="screen jm-screen">
      ${header}
      <p class="muted pm-note">Sign in to the cloud to see which jobs are safe there.</p>
    </div>`;
  }

  const summary = `
    <div class="settings-section pm-totals">
      <div class="pm-total-row"><span>${icon('cloud-check')} Safe in the cloud</span><strong>${m.counts.safe} of ${m.counts.all}</strong></div>
      <p class="muted pm-note">A job can come off this device once the cloud copy matches it and all its photos are uploaded. It stays in the cloud and on your other phones, and you can bring it back.</p>
    </div>`;

  const tidy = renderTidyBlock(tidyModel(false), 'jm-tidy');

  const opt = (v, label) => `<option value="${v}"${m.filter === v ? ' selected' : ''}>${label}</option>`;
  const controls = m.counts.all ? `
    <div class="list-controls">
      <label class="control-field">
        <span class="control-label">Show</span>
        <select class="sort-select" data-change-action="jm-filter">
          ${opt('all', 'All')}${opt('safe', 'Safe in the cloud')}${opt('notyet', 'Not safe yet')}
        </select>
      </label>
    </div>` : '';

  const busy = jm.busy ? `<p class="pm-busy" id="jm-busy" role="status">${escapeHTML(jm.busy)}</p>` : '';

  let body;
  if (!m.counts.all) {
    body = `<p class="muted pm-note">No jobs on this device.</p>`;
  } else if (!m.rows.length) {
    body = `<p class="muted pm-note">No jobs match this filter.</p>`;
  } else {
    body = m.rows.map((x) => {
      const sel = !!(jm.selected || {})[x.id];
      const meta = [x.client, formatDate(x.date), `${x.items} item${x.items === 1 ? '' : 's'}`].filter(Boolean).join(' \u00b7 ');
      // V115: the photo count's camera is markup, so it joins after the escaped text.
      const photoBit = x.photos ? ` \u00b7 ${icon('camera')} ${x.photos}` : '';
      const status = x.r.safe
        ? `<span class="jm-status is-safe">${icon('cloud-check')} ${escapeHTML(syncSafetyText(x.r))}</span>`
        : `<span class="jm-status">${escapeHTML(syncSafetyText(x.r))}</span>`;
      const tick = jm.selecting
        ? `<span class="jm-tick${sel ? ' is-on' : ''}${x.removable ? '' : ' is-off'}" role="img" aria-label="${sel ? 'Selected' : (x.removable ? 'Not selected' : 'Can\u2019t be selected')}">${sel ? icon('check') : ''}</span>`
        : '';
      return `
        <div class="jm-row${sel ? ' is-selected' : ''}${jm.selecting && !x.removable ? ' is-dim' : ''}" data-action="jm-tap" data-arg="${escapeHTML(x.id)}">
          ${tick}
          <div class="jm-text">
            <div class="pm-group-title">${x.locked ? `<span class="session-lock" title="Finished">${icon('check')}</span>` : ''}${escapeHTML(x.title)}</div>
            <div class="pm-group-sub">${escapeHTML(meta)}${photoBit}</div>
            <div class="jm-status-row">${status}</div>
          </div>
        </div>`;
    }).join('');
  }

  // V93 (7A): cleared jobs live with every other cloud job — on the Jobs
  // screen's cloud tab. One path, not two.
  const cleared = `<p class="muted pm-note">Jobs you remove from this device stay in the cloud, with every older job. <button class="pm-look-link" data-action="jm-cloud-link">See them in ${icon(jobsTabNames().runs ? 'building-2' : 'layers')} ${jobsTabNames().cloud}</button> on the Jobs screen \u2014 tap one to bring it back.</p>`;

  let bar = '';
  if (jm.selecting) {
    const n = Object.keys(jm.selected || {}).filter((id) => m.byId.has(id)).length;
    bar = `
      <div class="selection-bar pm-bar">
        <span class="selection-bar-count">${n} selected</span>
        <button class="selection-bar-action pm-bar-btn" data-action="jm-remove" ${n && !jm.busy ? '' : 'disabled'}>Remove from device</button>
      </div>`;
  }

  return `
    <div class="screen jm-screen">
      ${header}
      ${summary}
      ${tidy}
      ${controls}
      ${busy}
      ${body}
      <div class="settings-section jm-cleared">
        <h2 class="h2">Cleared from this device</h2>
        ${cleared}
      </div>
    </div>
    ${bar}
  `;
}

// ============== V93 (roadmap Stage 5 part 2) — the "In the cloud" tab ==============
// Drawn by renderSessions() (render-core.js) when the cloud tab is chosen. Logic
// and model in settings-actions.js (cloudJobsModel). The search box sits OUTSIDE
// #cloud-list-area so typing refreshes the list without rebuilding the input
// (MAP rule 3).
// V164 (1A 2A 3A): one tab — your jobs or a business's, every job in the cloud with
// those also on this phone marked, a tap opens it look-only (openCloudLookSheet).
// V199 (R105): the tab is called Business (or All Jobs — jobsTabNames); the pages are a
// row of icons, everything that narrows the list is behind Filter.
// A person chip's words (plain text — chip() escapes them).
function cloudChipLabel(p) {
  if (!p) return '';
  return String(p.name || '') + (p.you ? ' (you)' : (p.left ? ' (left)' : ''));
}

// The pages opened from here: a line each — or, for whoever runs a business (V193, R101 10A),
// all of them in one row of icons, Today first (V199 1A). `scope` '': the list isn't read yet.
function renderCloudPagesHTML(scope) {
  const today = (typeof todayLineHTML === 'function') ? todayLineHTML() : '';
  // V199: the row is whole from the start (the page reads its own list), so nothing shifts under a thumb.
  const at = scope || (today ? cloudScope() : '');
  const certs = (at && typeof certsLineHTML === 'function') ? certsLineHTML(at) : '';
  const plan = (typeof assignLineHTML === 'function') ? assignLineHTML() : '';
  const ret = (typeof retestsLineHTML === 'function') ? retestsLineHTML() : '';
  const ppl = (typeof peopleLineHTML === 'function') ? peopleLineHTML() : '';   // V198 (5A)
  return today ? `<nav class="cloud-pages" aria-label="Pages">${today}${plan}${ret}${certs}${ppl}</nav>` : certs + plan + ret + ppl;
}

// ---- V199 (2A): Filter --------------------------------------------------------------------
// Everything that narrows the list is in one sheet; what is on shows above the list as a tag
// that takes it off. The sheet has no boxes to type in, so the list behind it is repainted
// with every tap (MAP rule 3).
function cloudFilterTags(m) {
  const cj = state.cloudJobs || {}, out = [];
  if (m.person && typeof officeLevel === 'function' && officeLevel()) { const p = m.people.find(x => x.user === m.person); out.push(['cloud-person', '', p ? cloudChipLabel(p) : '']); }
  if (m.lockf) out.push(['cloud-lockf', m.lockf, m.lockf === 'cert' ? 'Needs certificate' : 'Not finished']);
  if (cj.fails) out.push(['cloud-fails', '', 'Has fails']);
  return out;
}
function renderCloudTagsHTML(m) {
  const tags = cloudFilterTags(m);
  if (!tags.length) return '';
  const note = m.lockf === 'open' ? `<p class="muted pm-note cloud-lockf-note" id="cloud-lockf-note">A job finished with no signal shows here until that phone next syncs.</p>` : '';
  return `<div class="cloud-tags-on" role="group" aria-label="Filters on">${tags.map(([a, arg, w]) =>
    `<button class="cloud-chip is-on" data-action="${a}" data-arg="${escapeHTML(arg)}" aria-label="Take off: ${escapeHTML(w)}">${escapeHTML(w)} ${icon('x')}</button>`).join('')}</div>${note}`;
}
// V222 (s1): whose jobs, one tap: a row that scrolls sideways, on a phone with a business's list.
function renderCloudPeopleHTML(m) {
  if (m.people.length < 2 || (state.cloudJobs || {}).selecting || (typeof officeLevel === 'function' && officeLevel())) return '';
  const chip = (u, words) => `<button class="cloud-chip${m.person === u ? ' is-on' : ''}" data-action="cloud-person" data-arg="${escapeHTML(u)}" aria-pressed="${m.person === u ? 'true' : 'false'}">${escapeHTML(words)}</button>`;
  const first = new Map();
  m.people.forEach(p => { const k = String(p.name || '').split(' ')[0]; first.set(k, (first.get(k) || 0) + 1); });
  const short = (p) => p.you ? 'You' : first.get(String(p.name || '').split(' ')[0]) > 1 ? p.name : String(p.name || '').split(' ')[0];
  return `<div class="cloud-chips cloud-people" role="group" aria-label="Whose jobs">${chip('', 'Everyone')}${m.people.map(p => chip(p.user, short(p) + (p.left ? ' (left)' : ''))).join('')}</div>`;
}
// Who the list is of, and how much of it: "Birchley Testing, 214 jobs" / "3 of 214 jobs match".
function cloudCountHTML(m) {
  const cj = state.cloudJobs || {};
  const n = m.total.toLocaleString('en-GB') + (m.total === 1 ? ' job' : ' jobs');
  const words = (String(cj.q || '').trim() || cj.fails || m.lockf) ? `${m.shown.toLocaleString('en-GB')} of ${n} match` : n;
  const choices = cloudScopeChoices(), c = choices.find(x => x.id === m.scope);
  return choices.length ? `<b>${escapeHTML(c ? c.label : 'Your jobs')}</b>, ${words}` : words;
}

function openCloudFilterSheet() {
  const cj = state.cloudJobs;
  if (_cloudFilter || !cj || cj.busy || cj.selecting) return;
  const { sheet, backdrop, cleanup } = _openSheet('Filter');
  const close = () => { _cloudFilter = null; cleanup(); };
  sheet.classList.add('cloud-filter-sheet');
  _cloudFilter = { sheet, close };
  backdrop.addEventListener('click', () => { _cloudFilter = null; });
  sheet.addEventListener('click', cloudFilterClick);
  cloudFilterPaint();
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  focusSheetOpened(sheet);
}
function cloudFilterHTML() {
  const cj = state.cloudJobs || {}, m = cloudJobsModel(), st = cloudScopeStatus(), choices = cloudScopeChoices();
  const chip = (what, arg, words, on) => `<button class="cloud-chip${on ? ' is-on' : ''}" data-cf="${what}" data-arg="${escapeHTML(arg)}" aria-pressed="${on ? 'true' : 'false'}">${escapeHTML(words)}</button>`;
  const group = (head, chips) => `<h4 class="cf-h">${head}</h4><div class="cf-chips" role="group" aria-label="${head}">${chips.join('')}</div>`;
  const whose = choices.length ? group('Whose jobs', [chip('scope', 'mine', 'Your jobs', m.scope === 'mine')].concat(choices.map(c => chip('scope', c.id, c.label, m.scope === c.id)))) : '';
  const who = m.people.length > 1 ? group('Tested by', [chip('person', '', 'Everyone', !m.person)].concat(m.people.map(p => chip('person', p.user, cloudChipLabel(p), m.person === p.user)))) : '';
  const lock = (m.scope !== 'mine' || cloudRunsBusiness()) ? [chip('lockf', 'cert', 'Needs certificate', m.lockf === 'cert'), chip('lockf', 'open', 'Not finished', m.lockf === 'open')] : [];
  const only = group('Only show', lock.concat(chip('fails', '', 'Has fails', !!cj.fails)));
  const select = (st.ok && m.scope === 'mine' && m.cloudOnly) ? `<button class="btn-secondary cf-select" data-cf="select">Select jobs to bring back or delete</button>` : '';
  const show = st.ok ? `Show ${m.shown.toLocaleString('en-GB')} job${m.shown === 1 ? '' : 's'}` : (st.loading ? 'Reading the cloud…' : 'Close');
  return `<div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <button class="cf-clear" data-cf="clear"${cloudFilterTags(m).length ? '' : ' disabled'}>Clear</button>
      <h3 class="bulk-sheet-title">Filter</h3>
      <button class="fail-close-btn" data-cf="close" aria-label="Close">&times;</button>
    </div>
    <div class="sheet-scroll">${whose}${who}${only}${select}</div>
    <button class="btn-primary cf-show" data-cf="close">${show}</button>`;
}
// In place, keeping the scroll and the button that was tapped (VoiceOver's place).
function cloudFilterPaint() {
  if (!_cloudFilter) return;
  const sheet = _cloudFilter.sheet, box = sheet.querySelector('.sheet-scroll'), top = box ? box.scrollTop : 0;
  const was = (typeof document !== 'undefined' && document.activeElement && document.activeElement.dataset) ? document.activeElement.dataset : null;
  const cf = was && was.cf, arg = was && was.arg;
  sheet.innerHTML = cloudFilterHTML();
  const now = sheet.querySelector('.sheet-scroll');
  if (now && top) now.scrollTop = top;
  if (cf) for (const b of sheet.querySelectorAll('[data-cf]')) if (b.dataset.cf === cf && b.dataset.arg === arg) { b.focus(); break; }
}
function cloudFilterClick(e) {
  const b = e && e.target && e.target.closest ? e.target.closest('[data-cf]') : null;
  if (b && !b.disabled) cloudFilterTap(b.dataset.cf, b.dataset.arg || '');
}
function cloudFilterTap(what, arg) {
  if (!_cloudFilter) return;
  const cj = state.cloudJobs;
  if (what === 'close') { _cloudFilter.close(); return; }
  if (what === 'select') { _cloudFilter.close(); cloudJobsToggleSelecting(); return; }
  if (what === 'scope') cloudScopeSet(arg);
  else if (what === 'person') cloudPersonSet(arg);
  else if (what === 'lockf') cloudLockFilter(arg);
  else if (what === 'fails') cloudFailsToggle();
  else if (what === 'clear') { Object.assign(cj, { person: '', fails: false, lockf: '', lockMine: false }); render(); }
  cloudFilterPaint();
}

function renderCloudJobsHTML() {
  const cj = state.cloudJobs || {};
  const busy = cj.busy ? `<p class="pm-busy" id="cloud-busy" role="status">${escapeHTML(cj.busy)}</p>` : '';
  const m = cloudJobsModel();
  const st = (typeof cloudScopeStatus === 'function') ? cloudScopeStatus() : { ok: !!cj.ok, loading: !!cj.loading, error: cj.error || '' };
  // V109 (2A), V166 (1A), V172 (12): Cloud Storage, with the figures for the scope in force, and
  // Recently Deleted. V199 (3A): under the last job. Never beside the selection bar. Back from
  // Cloud Storage returns here: cloudStoreOpen notes 'sessions', and Jobs remembers its tab.
  const foot = cj.selecting ? '' : `<div class="cloud-foot">${typeof cloudStoreOpen === 'function' ? renderCloudStorageLineHTML(m.scope) : ''}${renderBinLineHTML('tab')}${typeof historyLineHTML === 'function' ? historyLineHTML() : ''}</div>`;
  const pages = cj.selecting ? '' : renderCloudPagesHTML(st.ok ? m.scope : '');
  // The button is there whenever it could change what is shown: a business with no jobs, or one
  // that couldn't be read, must still be left.
  const filterBtn = (m.total || cloudScopeChoices().length) ? `<button class="cloud-filter-btn" id="cloud-filter-btn" data-action="cloud-filter" aria-haspopup="dialog">${icon('list-filter')} Filter</button>` : '';
  if (!st.ok) {
    let msg;
    if (st.loading) msg = waitHTML('<p class="muted pm-note" role="status">Reading the cloud…</p>');
    else if (st.error) msg = `<p class="pm-note pm-error">${escapeHTML(st.error)}</p><button class="btn-secondary cloud-retry" data-action="cloud-refresh">Try again</button>`;
    else msg = `<p class="muted pm-note">Jobs that aren't on this device stay in the cloud. <button class="pm-look-link" data-action="cloud-refresh">Show them</button></p>`;
    const c = cloudScopeChoices().find(x => x.id === m.scope);
    const head = filterBtn ? `<div class="cloud-search-row"><b class="cloud-whose">${escapeHTML(c ? c.label : 'Your jobs')}</b>${filterBtn}</div>` : '';
    return `<div class="cloud-tab">${pages}${head}${msg}${foot}</div>`;
  }
  const right = cj.selecting ? `<button class="pm-select-btn cloud-select-btn" data-action="cloud-select-toggle" ${cj.busy ? 'disabled' : ''}>Done</button>` : filterBtn;
  const search = (m.total || right) ? `
    <div class="sessions-search-row cloud-search-row">
      ${m.total ? `<input aria-label="Search jobs in the cloud" type="search" class="search-input" id="cloud-search" data-input-action="cloud-search" placeholder="Client, site or certificate" value="${escapeHTML(cj.q || '')}" autocomplete="off">` : '<span class="cloud-whose"></span>'}
      ${right}
    </div>` : '';
  let bar = '';
  if (cj.selecting) {
    const n = Object.keys(cj.selected || {}).filter((id) => m.byId.has(id)).length;
    bar = `
      <div class="selection-bar pm-bar">
        <span class="selection-bar-count">${n} selected</span>
        <button class="selection-bar-action pm-bar-btn" data-action="cloud-bring" ${n && !cj.busy ? '' : 'disabled'}>Bring onto this device</button>
        <button class="selection-bar-action pm-bar-btn is-danger" data-action="cloud-delete" ${n && !cj.busy ? '' : 'disabled'}>${icon('trash-2')} Delete…</button>
      </div>`;
  }
  return `
    <div class="cloud-tab">
      ${pages}
      ${search}
      ${busy}
      ${renderCloudPeopleHTML(m)}
      ${renderCloudTagsHTML(m)}
      <div id="cloud-list-area">${renderCloudListAreaHTML(m)}</div>
      ${foot}
    </div>
    ${bar}`;
}

// V166 (1A): the Cloud Storage line. With figures: "214 jobs · 1,930 photos ·
// about 1.2 GB ›"; without (not read yet, no V166 SQL, a failed read): the plain
// link, as before. settings-actions.js _cloudLinePaint repaints it in place.
function cloudStorageLineLabel(f) {
  if (!f) return 'Cloud Storage';
  const pl = (n, w) => `${n.toLocaleString('en-GB')} ${w}${n === 1 ? '' : 's'}`;
  return `Cloud Storage: ${pl(f.jobs, 'job')}, ${pl(f.photos, 'photo')}, about ${cloudBytesText(f.bytes)}`;
}
function renderCloudStorageLineInner(f) {
  if (!f) return `${icon('cloud')} Cloud Storage ${icon('chevron-right', 'ic-trail')}`;
  const pl = (n, w) => `${n.toLocaleString('en-GB')} ${w}${n === 1 ? '' : 's'}`;
  // Each figure kept whole when the line wraps beside Select on a narrow phone.
  return `${icon('cloud')} <span class="cloud-storage-figures"><span class="cs-part">${escapeHTML(pl(f.jobs, 'job'))}</span> · <span class="cs-part">${escapeHTML(pl(f.photos, 'photo'))}</span> · <span class="cs-part">about ${escapeHTML(cloudBytesText(f.bytes))}</span></span> ${icon('chevron-right', 'ic-trail')}`;
}
function renderCloudStorageLineHTML(scope) {
  const f = (typeof cloudStorageLine === 'function') ? cloudStorageLine() : null;
  return `<button class="pm-look-link cloud-storage-link" id="cloud-storage-line" data-action="cs-open" data-arg="${escapeHTML(scope || 'mine')}" aria-label="${escapeHTML(cloudStorageLineLabel(f))}">${renderCloudStorageLineInner(f)}</button>`;
}

// One job row — the same in every scope (3A): the site (or job name), the date;
// the client and counts; then who (a business), the certificate or lock, and
// "On this phone".
function renderCloudRowHTML(j, cj) {
  const on = !!(cj.selected || {})[j.key], key = escapeHTML(j.key);
  const known = Number.isFinite(j.items) && Number.isFinite(j.fails) && j.items >= j.fails;
  const photos = j.photos ? `<span class="photo-text">${icon('camera')} ${j.photos}</span>` : '';
  const own = cloudScope() === 'mine', office = own && typeof businessCertHidden === 'function' && businessCertHidden({ businessId: j.org });
  const combined = (j.comb || j.combDone) && !j.combRedo ? `<div class="jc-note">Combined certificate${j.comb ? ' ' + escapeHTML(j.comb) : ''}</div>` : '';
  const reports = !!state.reportSettings.enabled && !office;
  const b = (what, ic, label) => `<button class="icon-btn-sm" data-action="cloud-card" data-arg="${what}|${key}" aria-label="${label}" title="${label}">${icon(ic)}</button>`;
  // V120: the tick is the only sign of selection, so VoiceOver reads it.
  const tick = (cj.selecting && !j.onPhone) ? `<span class="jm-tick${on ? ' is-on' : ''}" role="img" aria-label="${on ? 'Selected' : 'Not selected'}">${on ? icon('check') : ''}</span>` : '';
  return jobCardHTML({
    cls: `biz-card${on ? ' is-selected' : ''}${j.locked ? ' locked' : ''}${j.onPhone ? ' is-on-phone' : ''}`,
    open: `data-action="cloud-tap" data-arg="${key}"`, lead: tick, title: j.title, date: j.date, client: j.client || '',
    biz: typeof businessTagHTML === 'function' ? businessTagHTML(j.org || (own ? '' : cloudScope())) : '',
    counts: jobCountsHTML(j.items, known ? j.items - j.fails : NaN, j.fails, photos),
    who: j.who ? jobWhoHTML(j.who.name, j.who.you, j.who.left) : '',
    state: jobStateHTML(j, office, cj.selecting || !reports ? null : { action: 'cloud-card-ask', arg: j.key }),
    extra: combined + (cj.selecting && j.onPhone ? `<div class="jc-note cloud-onphone">${icon('smartphone')} On this device</div>` : ''),
    btns: cj.selecting ? [] : [reports ? b('cert', 'file-text', 'Certificate') : '', b('share', 'share', 'Share CSV'), b('bin', 'trash-2', 'Delete')],
  });
}

// V215: what the cloud's list is showing. Another answer starts it from the top again.
function cloudListKey(m) {
  const cj = state.cloudJobs || {};
  return JSON.stringify([m.scope, String(cj.q || '').trim(), !!cj.fails, m.lockf || '', m.person || '']);
}
function renderCloudListAreaHTML(model) {
  const cj = state.cloudJobs || {};
  const m = model || cloudJobsModel();
  const st = (typeof cloudScopeStatus === 'function') ? cloudScopeStatus() : { at: cj.at, capped: cj.capped };
  const when = st.at ? escapeHTML(new Date(st.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })) : '';
  const filtered = String(cj.q || '').trim() || cj.fails || m.lockf;
  const pl = (n) => `${n} job${n === 1 ? '' : 's'}`;
  const count = filtered ? `${m.shown} of ${pl(m.total)} match` : `${pl(m.total)} in the cloud`;
  // V199: on a phone, whose they are and how many, with Read again as an icon; the office's page as it was.
  const phone = !(typeof officeLevel === 'function' && officeLevel());
  const head = (phone ? `<div class="cloud-count-row"><p class="cloud-count">${cloudCountHTML(m)}</p><button class="cloud-again" data-action="cloud-refresh" aria-label="Read the list again (checked ${when})">${icon('refresh-cw')}</button></div>`
    : `<p class="muted pm-note cloud-count">${count} · checked ${when} · <button class="pm-look-link" data-action="cloud-refresh" aria-label="Read the cloud list again">${icon('refresh-cw')} Refresh</button></p>`) +
    (st.capped ? `<p class="muted pm-note">Showing the first ${SYNC_CLOUD_MAX.toLocaleString('en-GB')} jobs.</p>` : '');
  if (!m.total) return head + `<p class="muted pm-note">${m.scope === 'mine' ? 'No jobs in the cloud yet.' : 'No jobs in this business yet.'}</p>`;
  if (!m.shown) {
    const none = (m.lockf === 'cert' && !cj.fails && !String(cj.q || '').trim()) ? 'No jobs waiting for a certificate.'
      : (m.lockf === 'open' && !cj.fails && !String(cj.q || '').trim()) ? 'Every job here is finished.'
      : (cj.fails && !m.lockf && !String(cj.q || '').trim()) ? 'No jobs with fails.' : 'No cloud jobs match.';
    return head + `<p class="muted pm-note">${none}</p>`;
  }
  if (typeof officeTableOn === 'function' && officeTableOn()) return head + officeTableHTML(m);   // V192: room for a table
  // V215: drawn as they are reached (render-core.js listDraw).
  const rows = [], heads = {};
  m.groups.forEach((g) => { heads[rows.length] = `<h3 class="cloud-month">${escapeHTML(g.label)} <span class="cloud-month-n">· ${pl(g.rows.length)}</span></h3>`; rows.push(...g.rows); });
  return head + listDraw('cloud', cloudListKey(m), rows.length, (i) => (heads[i] || '') + renderCloudRowHTML(rows[i], state.cloudJobs || {})) + listTailHTML('cloud');
}

// ---- V164 (2A): the look-only job --------------------------------------------------
// A tall sheet over the Cloud tab: what the list knows at once, the job's items
// when the read lands (renderCloudLookBody, in place). No inputs — a repaint
// underneath can't hurt it. Nothing read here is kept: closing forgets it.
// V207 (b10): the heading of the open job, after a correction gave it another site, client or name.
function cloudLookTitlePaint(look) {
  if (!look || state.cloudLook !== look || !look.row) return;
  const r = look.row, sheet = document.getElementById('cloud-look-sheet');
  const title = document.getElementById('office-side-title') || (sheet && sheet.querySelector('.bulk-sheet-title'));
  const sub = document.getElementById('office-side-sub') || (sheet && sheet.querySelector('.cloud-look-sub'));
  if (title) title.textContent = r.title;
  if (sub) sub.textContent = [r.client || '', formatDate(r.date)].filter(Boolean).join(' · ');
}
function openCloudLookSheet(look) {
  if (typeof _openSheet !== 'function' || !look || !look.row) return;
  if (typeof officeTakesLook === 'function' && officeTakesLook(look)) { officeLookShow(look); return; }   // V192: beside the table
  const old = document.getElementById('cloud-look-sheet');
  if (old && old.parentNode) { const b = old.previousElementSibling; old.remove(); if (b && b.classList.contains('modal-backdrop')) b.remove(); }
  const r = look.row;
  const { sheet, backdrop, cleanup } = _openSheet('Job in the cloud');
  const close = () => { if (typeof cloudLookClose === 'function') cloudLookClose(); cleanup(); };
  backdrop.addEventListener('click', () => { if (typeof cloudLookClose === 'function') cloudLookClose(); });
  sheet.id = 'cloud-look-sheet';
  sheet.classList.add('cloud-look-sheet');
  const sub = [r.client ? escapeHTML(r.client) : '', escapeHTML(formatDate(r.date))].filter(Boolean).join(' · ');
  let action = '';
  if (r.mine) {
    action = r.onPhone
      ? `<button class="btn-primary" id="cloud-look-bring" style="flex:1">Open on this device</button>`
      : `<button class="btn-primary" id="cloud-look-bring" style="flex:1">${icon('download')} Bring onto this device</button>`;
  }
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">${escapeHTML(r.title)}</h3>
      <button class="fail-close-btn" id="cloud-look-close" aria-label="Close">&times;</button>
    </div>
    <p class="muted cloud-look-sub">${sub}</p>
    <div class="sheet-scroll cloud-look-body" id="cloud-look-body"></div>
    <p class="muted cloud-look-note" id="cloud-look-note" hidden>Look only. Nothing here can be changed.</p>
    ${action ? `<div class="sheet-pin" style="display:flex;margin-top:8px">${action}</div>` : ''}`;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  const x = document.getElementById('cloud-look-close');
  const bring = document.getElementById('cloud-look-bring');
  if (x) x.addEventListener('click', close);
  if (bring) bring.addEventListener('click', () => { cleanup(); if (typeof cloudLookBring === 'function') cloudLookBring(); });
  // V165: the photo buttons live in the body, which is rebuilt as things land —
  // one listener on the body itself (the sheet is outside #app's dispatcher).
  const bodyEl = document.getElementById('cloud-look-body');
  if (bodyEl) { bodyEl.addEventListener('click', cloudLookBodyClick); bodyEl.addEventListener('input', cloudLookFind); }
  renderCloudLookBody(look);
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
}

// A tap inside the job's body — the sheet's, and V192's panel beside the table (office.js).
function cloudLookBodyClick(e) {
  let el = e && e.target;
  if (el && !(el.dataset && el.dataset.look) && typeof el.closest === 'function') el = el.closest('[data-look]');
  const act = el && el.dataset ? el.dataset.look : '';
  if (act === 'photos' && typeof cloudLookPhotosShow === 'function') cloudLookPhotosShow();
  else if (act === 'photo' && typeof cloudLookPhotoOpen === 'function') cloudLookPhotoOpen(el.dataset.arg);
  else if (act === 'photo-back' && typeof cloudLookPhotoBack === 'function') cloudLookPhotoBack();
  else if (act === 'fix' && typeof cloudFixOpen === 'function') cloudFixOpen(el.dataset.arg);   // V167
  else if (act === 'fix-job' && typeof cloudFixOpen === 'function') cloudFixOpen('');
  else if (act === 'share') cloudLookShare();   // V222
  else if (act === 'fails') { state.cloudLook.fails = !state.cloudLook.fails; renderCloudLookBody(state.cloudLook); }
  else if (act === 'history' && typeof historyLookOpen === 'function') historyLookOpen(state.cloudLook);   // V202
  else if (act === 'need' && typeof cloudLookNeedTap === 'function') cloudLookNeedTap();   // V200
  else if (act === 'cert' && typeof cloudLookCert === 'function') cloudLookCert();   // V171
  else if (act === 'combine' && typeof combineOpen === 'function') combineOpen(state.cloudLook);   // V183
  else if (act === 'bin' && typeof cloudLookDelete === 'function') cloudLookDelete();   // V172
  else if (act === 'ask-cancel' && typeof cloudLookAskCancel === 'function') cloudLookAskCancel();   // V173 (3A)
  else if (act === 'del-refuse' && typeof cloudLookDelRefuse === 'function') cloudLookDelRefuse();   // V173 (2A)
}

// V222: the look's own search. The body is drawn again with each letter, so the box is given back.
function cloudLookFind(e) {
  const look = state.cloudLook, el = e && e.target;
  if (!look || !el || el.id !== 'cloud-look-find') return;
  look.q = el.value;
  const at = el.selectionStart;
  renderCloudLookBody(look);
  const now = document.getElementById('cloud-look-find');
  if (now) { now.focus({ preventScroll: true }); try { now.setSelectionRange(at, at); } catch (x) { /* a search box may refuse */ } }
}

// The readings of one item, as words — only the ones it has.
function cloudLookReadingsText(rd) {
  if (!rd || typeof rd !== 'object') return '';
  const bits = [];
  if (rd.class) bits.push(`Class ${rd.class}`);
  if (rd.earth) bits.push(`Earth ${rd.earth} Ω`);
  if (rd.insulation) bits.push(`Insulation ${rd.insulation} MΩ`);
  if (rd.leakage) bits.push(`Leakage ${rd.leakage} mA`);
  if (rd.polarity === true) bits.push('Polarity ✓');
  return bits.map(b => escapeHTML(String(b))).join(' · ');
}

// V165 (2A): the photos part of the look. Before the tap: "Show photos (N)".
// After: the previews, each named by its item's asset number; a preview the
// cloud doesn't have is a plain tile that still opens the photo.
function renderCloudLookPhotosHTML(look, items) {
  const r = look.row;
  const ph = look.ph;
  const pl = (n) => `${n} photo${n === 1 ? '' : 's'}`;
  if (!ph) {
    if (!r.photos) return '';
    const err = look.phError ? `<p class="pm-note pm-error" role="status">${escapeHTML(look.phError)}</p>` : '';
    return `<div class="cloud-look-photos" id="cloud-look-photos">${err}
      <button class="btn-secondary cloud-look-show" data-look="photos">${icon('camera')} Show photos (${r.photos})</button>
      <p class="muted cloud-look-photos-note">They load from the cloud when you tap, and aren&rsquo;t kept on this device.</p></div>`;
  }
  if (ph.loading) return `<div class="cloud-look-photos" id="cloud-look-photos"><p class="muted pm-note" role="status">Reading the photos\u2026</p></div>`;
  if (!ph.list.length) return `<div class="cloud-look-photos" id="cloud-look-photos"><p class="muted pm-note">No photos in the cloud for this job.</p></div>`;
  const assetOf = new Map(items.map(it => [String(it.id), String(it.assetNo == null ? '' : it.assetNo)]));
  const tiles = ph.list.map((p) => {
    const asset = assetOf.get(p.item) || '';
    const label = asset ? `Photo of item ${asset}` : 'Photo';
    const inner = p.url ? `<img src="${escapeHTML(p.url)}" alt="">`
      : `<span class="cloud-look-tile-wait">${p.tried ? icon('camera') : '\u2026'}</span>`;
    return `<button class="cloud-look-tile" data-look="photo" data-arg="${escapeHTML(p.id)}" aria-label="${escapeHTML(label)}">${inner}${asset ? `<span class="cloud-look-tile-cap">${escapeHTML(asset)}</span>` : ''}</button>`;
  }).join('');
  return `<div class="cloud-look-photos" id="cloud-look-photos"><p class="cloud-look-counts">${pl(ph.list.length)}</p><div class="cloud-look-grid">${tiles}</div></div>`;
}

function renderCloudLookBody(look) {
  const body = document.getElementById('cloud-look-body');
  if (!body || !look || state.cloudLook !== look) return;
  // V165: one photo, full size — in place of the job until Back.
  if (look.ph && look.ph.open) {
    const o = look.ph.open;
    const pic = o.loading ? `<p class="muted pm-note" role="status">Opening the photo\u2026</p>`
      : (o.url ? `<img class="cloud-look-full" id="cloud-look-full" src="${escapeHTML(o.url)}" alt="Photo">`
        : `<p class="pm-note pm-error" role="status">${escapeHTML(o.error || 'Couldn\u2019t open this photo.')}</p>`);
    body.innerHTML = `<button class="pm-look-link cloud-look-back" data-look="photo-back">${icon('chevron-left')} Back to the job</button>${pic}`;
    return;
  }
  const r = look.row;
  // V187 (2A 3A): a teammate's job opened from "Also here" — look only: nothing to correct,
  // certify or delete, and no photos.
  const pure = look.from === 'also' || look.from === 'retest';   // V190: from the Retests page, the same
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const biz = typeof businessTagHTML === 'function' ? businessTagHTML(look.org || look.jobOrg || r.org || '') : '';   // V197
  const redo = look.doc ? jobCorrectedSinceCertificate(look.doc) || jobRelockedSinceCertificate(look.doc) : !!r.redo;   // V167, V206
  const you = !!(r.mine || (r.who && r.who.you));
  const head = `<div class="look-top">${r.who ? jobWhoHTML(r.who.name, r.who.you, r.who.left) : ''}${biz}${r.onPhone ? '<span class="look-here">On this device too</span>' : `<span class="look-here">${you ? 'Not on this device' : 'In the cloud'}</span>`}</div>`;
  if (look.loading) { body.innerHTML = head + `<p class="muted pm-note" role="status">Reading the job…</p>`; return; }
  if (look.error || !look.doc) { body.innerHTML = head + `<p class="pm-note pm-error" role="status">${escapeHTML(look.error || 'Couldn’t read this job.')}</p>`; return; }
  const doc = look.doc;
  const items = Array.isArray(doc.items) ? doc.items.filter(it => it && typeof it === 'object') : [];
  const fails = items.filter(it => it.result === 'fail').length;
  // V167: who may correct it, and the trail of what has been.
  const fx = (!pure && typeof cloudLookFixState === 'function') ? cloudLookFixState(look) : { show: false, can: false, why: '' };
  const note = document.getElementById('cloud-look-note');
  if (note) note.hidden = !pure;   // V222: a job that can be corrected says so above its items; one that can't says why
  // V222 (x1): the same page as your own job's Overview: counts, Finished, the icons, the items.
  const madeLine = certMadeLineText(doc, ''), nd = fx.can && typeof cloudLookNeed === 'function' ? cloudLookNeed(look) : null;   // V171, V200
  const signed = (fx.can && typeof signLineText === 'function' && typeof cloudLookFixOrg === 'function') ? signLineText(doc, cloudLookFixOrg(look)) : '';   // V182
  const comb = fx.can && typeof combineMay === 'function' && combineMay(look) ? combineJobText(doc) : '';   // V183
  const done = doc.locked === true, needs = !!nd && nd.need && !madeLine;
  const say = [redo ? `${jobCorrectedSinceCertificate(doc) ? 'Corrected' : 'Reopened'} since its certificate was made. Make it again.` : madeLine || (doc.certNo ? 'Certificate ' + doc.certNo : nd ? (nd.none === 'said' ? 'No certificate needed' : nd.need ? 'Needs a certificate' : '') : ''), comb, signed].filter(Boolean);
  const box = !done ? `<p class="look-open" id="cloud-fix-why">${escapeHTML(fx.show && fx.why ? fx.why : 'Not finished')}</p>`
    : `<section class="fin-box${redo ? ' is-redo' : ''}" aria-label="Finished"><div class="fin-top">${icon('check')}<div class="fin-words"><b>Finished</b>${finishedWhen(doc.lockedAt) ? `<span>${escapeHTML(finishedWhen(doc.lockedAt))}</span>` : ''}</div></div>
        ${say.map(w => `<p class="fin-line">${escapeHTML(w)}</p>`).join('')}
        ${fx.can ? `<button class="${redo || needs ? 'btn-primary' : 'btn-secondary'} cloud-cert-btn" id="cloud-cert-btn" data-look="cert">${redo ? 'Make the certificate again' : doc.certNo || madeLine ? 'Open the certificate' : 'Make certificate'}</button>` : ''}
        ${nd && nd.set ? `<button class="btn-secondary cloud-need-btn" id="cloud-need-btn" data-look="need"${look.needBusy ? ' disabled' : ''}>${look.needBusy ? 'Saving…' : nd.need ? 'Doesn’t need a certificate' : 'It does need a certificate'}</button>` : ''}
      </section>`;
  const tile = (id, act, ic, words) => `<button class="ov-tile" id="${id}" data-look="${act}">${icon(ic)}<span>${words}</span></button>`;
  const tiles = pure ? '' : [
    fx.can && typeof combineMay === 'function' && combineMay(look) ? tile('combine-btn', 'combine', 'layers', 'Combine') : '',
    fx.can ? tile('cloud-fix-job', 'fix-job', 'pencil', 'Correct') : '',
    items.length ? tile('cloud-share-btn', 'share', 'share', 'Share') : '',
    typeof historyLookHTML === 'function' ? historyLookHTML(look) : ''].join('');
  const fixHead = box + (tiles ? `<div class="ov-tiles">${tiles}</div>` : '');
  const trail = renderJobCorrectionsHTML(doc, items);
  const extra = [];
  if (doc.name && doc.name !== r.title) extra.push(`<li>Job: ${escapeHTML(String(doc.name))}</li>`);
  if (doc.engineer && !r.who) extra.push(`<li>Engineer: ${escapeHTML(String(doc.engineer))}</li>`);
  if (typeof assignLookLine === 'function') extra.push(assignLookLine(doc));   // V185 (7A)
  const counts = `<p class="cloud-look-counts ov-counts" id="cloud-look-counts">${jobCountsHTML(items.length, items.filter(it => it.result === 'pass').length, fails, r.photos ? `<span class="photo-text">${icon('camera')} ${r.photos}</span>` : '')}</p>`;
  const photosHTML = pure ? '' : renderCloudLookPhotosHTML(look, items);
  const binHTML = pure ? '' : renderCloudLookBinHTML(look);   // V172
  const facts = extra.length ? `<ul class="cloud-look-facts">${extra.join('')}</ul>` : '';
  if (!items.length) { body.innerHTML = head + counts + facts + fixHead + `<p class="muted pm-note">No items logged in this job.</p>` + photosHTML + trail + binHTML; return; }
  const gaps = (typeof rulesLookParts === 'function') ? rulesLookParts(look) : { head: '', of: () => '' };   // V179 (7A)
  const q = String(look.q || '').trim().toLowerCase();
  const seen = items.filter(it => (!look.fails || it.result === 'fail')
    && (!q || [it.assetNo, it.itemType, it.location, it.notes].some(v => String(v == null ? '' : v).toLowerCase().includes(q))));
  const rows = seen.map((it) => {
    const result = String(it.result || ''), rd = cloudLookReadingsText(it.readings), no = escapeHTML(String(it.assetNo == null ? '' : it.assetNo));
    const inner = `<span class="cloud-look-asset">${no}</span>
          <span class="cloud-look-what">${escapeHTML(String(it.itemType || ''))}<span class="cloud-look-loc">${escapeHTML(String(it.location || ''))}${it.notes ? `${it.location ? '. ' : ''}<span class="cloud-look-notes${it.result === 'fail' ? ' why-fail' : ''}">${escapeHTML(String(it.notes))}</span>` : ''}</span>
          ${rd ? `<span class="cloud-look-rd">${rd}</span>` : ''}${gaps.of(it)}</span>
          <span class="td-result ${escapeHTML(result)}">${escapeHTML(capitalise(result))}</span>`;
    return `<li class="cloud-look-item${result === 'fail' ? ' is-fail' : ''}">${fx.can
      ? `<button class="cloud-look-line cloud-fix-btn" data-look="fix" data-arg="${escapeHTML(String(it.id))}" aria-label="Correct item ${no}, ${escapeHTML(String(it.itemType || ''))}, ${escapeHTML(result)}">${inner}${icon('chevron-right')}</button>`
      : `<div class="cloud-look-line">${inner}</div>`}</li>`;
  }).join('');
  const find = `<div class="overview-filters look-find"><input type="search" class="search-input" id="cloud-look-find" aria-label="Search items" placeholder="Search items" value="${escapeHTML(look.q || '')}" autocomplete="off">
      <button class="ov-btn${look.fails ? ' is-on' : ''}" data-look="fails" aria-pressed="${look.fails ? 'true' : 'false'}">Fails</button></div>${fx.can ? '<p class="muted look-tip">Tap an item to correct it</p>' : ''}`;
  body.innerHTML = head + counts + facts + fixHead + gaps.head + find + (rows ? `<ul class="cloud-look-items" id="cloud-look-items">${rows}</ul>` : '<p class="muted pm-note" id="cloud-look-items">No items match.</p>') + photosHTML + trail + binHTML;
}

// V172 (2C 3B 7A): Delete, at the foot of the look-only job — for the Owner (anyone's
// job in the business) or for your own job held only in the cloud. It goes to
// Recently Deleted for 30 days. Nothing for anyone else.
// V173 (R84): a Team leader or the Office asks instead (the request's state shown,
// with Take back while it waits); the Owner sees a waiting request — who, when, why —
// with Refuse beside the delete (which approves it).
function _cloudLookDelWhen(at) {
  const ms = Date.parse(String(at || '').replace(/(\.\d{3})\d+/, '$1'));
  if (!isFinite(ms)) return '';
  const d = new Date(ms), p = (k) => String(k).padStart(2, '0');
  return formatDate(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`);
}
function renderCloudLookAskHTML(look) {
  const r = (typeof businessDelFor === 'function') ? businessDelFor(look.user, look.id).mine : null;
  if (r && r.status === 'waiting') {
    const day = _cloudLookDelWhen(r.at);
    return `<div class="cloud-bin-row cloud-ask-row" id="cloud-bin-row">
      <p class="cloud-ask-state" id="cloud-ask-state">You asked the business owner to delete this job${day ? ' &middot; ' + escapeHTML(day) : ''}. Nothing changes until they decide.</p>
      ${r.reason ? `<p class="muted pm-note" id="cloud-ask-reason">&ldquo;${escapeHTML(r.reason)}&rdquo;</p>` : ''}
      <button class="btn-secondary cloud-ask-cancel" id="cloud-ask-cancel" data-look="ask-cancel">Take back request</button>
    </div>`;
  }
  const refused = (r && r.status === 'refused')
    ? `<p class="cloud-ask-state cloud-ask-refused" id="cloud-ask-state">Delete refused by ${escapeHTML(r.byName || 'the owner')}${escapeHTML(correctionRoleText(r.byRole))}${_cloudLookDelWhen(r.decidedAt) ? ' &middot; ' + escapeHTML(_cloudLookDelWhen(r.decidedAt)) : ''}</p>`
    : '';
  return `<div class="cloud-bin-row cloud-ask-row" id="cloud-bin-row">${refused}
      <button class="btn-secondary cloud-bin-btn" id="cloud-bin-btn" data-look="bin" ${look.askBusy ? 'disabled' : ''}>${icon('trash-2')} ${look.askBusy ? 'Asking\u2026' : 'Ask to delete this job\u2026'}</button>
      <p class="muted pm-note">The business owner decides. Until then nothing changes.</p>
    </div>`;
}
function renderCloudLookBinHTML(look) {
  const bs = (typeof cloudLookBinState === 'function') ? cloudLookBinState(look) : { show: false };
  if (!bs.show || !bs.can) return '';
  if (bs.ask) return renderCloudLookAskHTML(look);
  const open = look && look.doc && look.doc.locked !== true;
  const rq = (!bs.own && typeof businessDelFor === 'function') ? businessDelFor(look.user, look.id).decide : null;
  if (rq) {   // V173 (1A): the Owner, a request waiting
    const day = _cloudLookDelWhen(rq.at);
    return `<div class="cloud-bin-row cloud-req-row" id="cloud-bin-row">
      <p class="cloud-ask-state" id="cloud-req-state">Delete requested by ${escapeHTML(rq.who || 'someone')}${escapeHTML(correctionRoleText(rq.role))}${day ? ' &middot; ' + escapeHTML(day) : ''}</p>
      ${rq.reason ? `<p class="muted pm-note" id="cloud-req-reason">&ldquo;${escapeHTML(rq.reason)}&rdquo;</p>` : ''}
      <div style="display:flex;gap:8px">
        <button class="btn-secondary cloud-bin-btn" id="cloud-bin-btn" data-look="bin" style="flex:1" ${look.binBusy ? 'disabled' : ''}>${icon('trash-2')} ${look.binBusy ? 'Deleting\u2026' : 'Approve\u2026'}</button>
        <button class="btn-secondary" id="cloud-req-refuse" data-look="del-refuse" style="flex:1">Refuse</button>
      </div>
      <p class="muted pm-note">${open ? 'Not finished yet. ' : ''}Approved, it goes to Recently Deleted for 30 days, where you can put it back.</p>
    </div>`;
  }
  return `<div class="cloud-bin-row" id="cloud-bin-row">
      <button class="btn-secondary cloud-bin-btn" id="cloud-bin-btn" data-look="bin" ${look.binBusy ? 'disabled' : ''}>${icon('trash-2')} ${look.binBusy ? 'Deleting\u2026' : 'Delete this job\u2026'}</button>
      <p class="muted pm-note">${open ? 'Not finished yet. ' : ''}It goes to Recently Deleted for 30 days, where the business owner can put it back.</p>
    </div>`;
}

// ---- V167 (5A): the trail of corrections ------------------------------------------
// A job's `corrections` (written only by the cloud's correct_job): newest first —
// who, their role, when, the reason, and each change old → new, by item. Shared
// by the look-only job (Office) and the job's Overview on the holder's phone.
// Everything in it came from the cloud: escaped, and a malformed entry is skipped.
// ' (Office)' etc. — '' for a role PATGo doesn't have. A function, not a table:
// render-review.js declares no top-level bindings (harness 09p).
function correctionRoleText(r) {
  const t = r === 'owner' ? 'Owner' : r === 'team_leader' ? 'Team leader' : r === 'office' ? 'Office' : r === 'engineer' ? 'Engineer' : '';
  return t ? ` (${t})` : '';
}
function correctionValueText(field, v) {
  if (field === 'readings.polarity') return v === true ? 'ticked' : 'not ticked';
  const t = (typeof v === 'string' || typeof v === 'number') ? String(v) : '';
  if (!t) return '(blank)';
  if (field === 'result') return capitalise(t);
  return `‘${t}’`;
}
function correctionWhen(at) {
  const d = new Date(String(at || ''));
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// V171 (5A): who made the job's certificate, when it wasn't you — "Certificate
// BT-2026-041 made by Cath (Office), 19 Nov 2026, 14:02". Written only by the
// cloud's cert_stamp; me = this account (that line is not shown for your own).
// '' for nothing to say. Plain text: the caller escapes it.
function certMadeLineText(doc, me) {
  const m = doc && doc.certMade;
  if (!m || typeof m !== 'object' || Array.isArray(m)) return '';
  if (me && m.by === me) return '';
  const when = correctionWhen(m.at);
  const name = (typeof m.name === 'string' && m.name.trim()) ? m.name.trim().slice(0, 80) : 'Someone';
  const no = (typeof m.no === 'string' && m.no) ? ' ' + m.no.slice(0, 60) : '';
  return `Certificate${no} made by ${name}${correctionRoleText(m.role)}${when ? ', ' + when : ''}`;
}
function renderJobCorrectionsHTML(doc, items) {
  const list = (doc && Array.isArray(doc.corrections)) ? doc.corrections.filter(e => e && typeof e === 'object' && Array.isArray(e.changes)) : [];
  if (!list.length) return '';
  const labels = (typeof CLOUD_FIX_LABELS === 'object') ? CLOUD_FIX_LABELS : {};
  const entries = list.slice(-50).reverse().map((e) => {
    const who = `<strong>${escapeHTML(String(e.name || 'Someone'))}</strong>${escapeHTML(correctionRoleText(e.role))}`;
    const when = correctionWhen(e.at);
    const ch = e.changes.filter(c => c && typeof c === 'object' && typeof c.field === 'string').map((c) => {
      const where = (c.item != null && c.item !== '') ? `Item ${escapeHTML(String(c.asset == null || c.asset === '' ? '?' : c.asset))} · ` : '';
      const label = escapeHTML(labels[c.field] || c.field);
      return `<li>${where}${label}: ${escapeHTML(correctionValueText(c.field, c.from))} → ${escapeHTML(correctionValueText(c.field, c.to))}</li>`;
    }).join('');
    const why = (typeof e.reason === 'string' && e.reason) ? `<div class="cfx-why">Reason: ${escapeHTML(e.reason)}</div>` : '';
    return `<li class="cfx-entry"><div class="cfx-who">${who}${when ? ` · ${escapeHTML(when)}` : ''}</div>${why}<ul class="cfx-changes">${ch}</ul></li>`;
  }).join('');
  return `<section class="cfx-trail" id="cfx-trail"><h4 class="cfx-trail-h">${icon('pencil')} Corrections (${list.length})</h4><ul class="cfx-list">${entries}</ul></section>`;
}

// ---- V167 (2C 6A 7A): the correction sheet ------------------------------------------
// Over the look-only job. Has inputs — never render() while open (MAP rule 3);
// everything it shows changes in place (paintCloudFixState). It sits above the
// look sheet (z 302 / 303). Works the same on a phone and a computer: the
// bulk-sheet is centred at 560 px, and the boxes go two across when there's room.
function _cfxId(f) { return 'cfx-' + f.replace('.', '-'); }
function _cfxText(f, label, v, opts) {
  const o = opts || {};
  const max = f === 'notes' ? 1000 : (f.indexOf('readings.') === 0 ? 40 : 200);
  // Readings stay free text (</>/≥ shorthand — data.js READING_FIELD_META), so no
  // number keyboard.
  const box = f === 'notes'
    ? `<textarea class="textarea" id="${_cfxId(f)}" rows="3" maxlength="${max}">${escapeHTML(v)}</textarea>`
    : `<input class="input" id="${_cfxId(f)}" value="${escapeHTML(v)}" maxlength="${max}" autocomplete="off">`;
  // A unit keeps its case (labels are upper-cased: mA, not MA).
  const unit = o.unit ? ` <span class="cfx-unit">(${escapeHTML(o.unit)})</span>` : '';
  return `<div class="cfx-field${o.wide ? ' cfx-wide' : ''}"${o.rk ? ` data-rk="${o.rk}"` : ''}><label class="label" for="${_cfxId(f)}">${escapeHTML(label)}${unit}</label>${box}</div>`;
}
function openCloudFixSheet(fix) {
  if (typeof _openSheet !== 'function' || !fix || !fix.look) return;
  const look = fix.look, v = fix.from;
  const { sheet, backdrop, cleanup } = _openSheet(fix.item ? 'Correct an item' : 'Correct the job');
  backdrop.style.zIndex = '302';
  sheet.style.zIndex = '303';
  sheet.id = 'cloud-fix-sheet';
  sheet.classList.add('cloud-fix-sheet');
  backdrop.id = 'cloud-fix-backdrop';
  backdrop.addEventListener('click', () => { if (typeof cloudFixClose === 'function') cloudFixClose(); });
  const it = fix.item ? ((look.doc.items || []).find(x => x && String(x.id) === fix.item) || {}) : null;
  const who = (look.row && look.row.who && look.row.who.name) ? look.row.who.name : '';
  const title = fix.item ? `Correct item ${escapeHTML(String(it.assetNo == null ? '' : it.assetNo))}` : 'Correct the job';
  let form;
  if (fix.item) {
    const opt = (val, label, cur) => `<option value="${val}"${cur === val ? ' selected' : ''}>${label}</option>`;
    const cls = v['readings.class'];
    form = `
      <div class="cfx-grid">
        ${_cfxText('assetNo', 'Asset number', v.assetNo)}
        ${_cfxText('itemType', 'Description', v.itemType)}
        ${_cfxText('location', 'Location', v.location)}
        <div class="cfx-field"><label class="label" for="cfx-result">Result</label>
          <select class="input" id="cfx-result">${opt('pass', 'Pass', v.result)}${opt('fail', 'Fail', v.result)}</select></div>
      </div>
      <h4 class="cfx-h">Readings</h4>
      <div class="cfx-grid">
        <div class="cfx-field"><label class="label" for="cfx-readings-class">Class</label>
          <select class="input" id="cfx-readings-class">${opt('', 'None', cls)}${opt('I', 'Class I', cls)}${opt('II', 'Class II', cls)}${opt('III', 'Class III', cls)}</select></div>
        ${_cfxText('readings.earth', 'Earth continuity', v['readings.earth'], { rk: 'earth', unit: 'Ω' })}
        ${_cfxText('readings.insulation', 'Insulation', v['readings.insulation'], { rk: 'insulation', unit: 'MΩ' })}
        ${_cfxText('readings.leakage', 'Leakage', v['readings.leakage'], { rk: 'leakage', unit: 'mA' })}
        <div class="cfx-field cfx-tick" data-rk="polarity"><label class="filter-toggle"><input type="checkbox" id="cfx-readings-polarity"${v['readings.polarity'] ? ' checked' : ''}> <span>Polarity checked</span></label></div>
      </div>
      ${_cfxText('notes', 'Notes (on a fail, its reason)', v.notes, { wide: true })}`;
  } else {
    // V206: two boxes. As one line, a client was lost when its long dash was typed as a hyphen.
    const p = splitSiteSnapshot(v.site);
    form = `<div class="cfx-grid">${_cfxText('client', 'Client', p.client)}${_cfxText('site', 'Site', p.site)}${_cfxText('name', 'Job name', v.name)}</div>`;
  }
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">${title}</h3>
      <button class="fail-close-btn" id="cloud-fix-cancel-x" aria-label="Cancel">&times;</button>
    </div>
    <div class="sheet-scroll cloud-fix-body">
      <p class="muted cfx-intro">${look.row && look.row.mine
        ? 'Your own job. The change is kept in the job with your name, and your phones get it at their next sync.'
        : `${who ? `${escapeHTML(who)}&rsquo;s job.` : ''} Your change is kept in the job with your name, and their phone gets it the next time it syncs.`}</p>
      ${form}
      <div class="cfx-field cfx-wide"><label class="label" for="cfx-reason">Reason for the change</label>
        <input class="input" id="cfx-reason" maxlength="300" autocomplete="off" placeholder="${fix.item ? 'Needed when a result or reading changes' : 'Optional'}"></div>
    </div>
    <div class="sheet-pin">
      <p class="pm-note pm-error" id="cloud-fix-error" role="status"${fix.error ? '' : ' hidden'}>${escapeHTML(fix.error || '')}</p>
      <div style="display:flex;gap:10px;margin-top:8px">
        <button class="btn-secondary" id="cloud-fix-cancel">Cancel</button>
        <button class="btn-primary" id="cloud-fix-save" style="flex:1">Save correction</button>
      </div>
    </div>`;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  const close = () => { if (typeof cloudFixClose === 'function') cloudFixClose(); cleanup(); };
  // Kept on the correction itself (not enumerable: never in a JSON copy of state),
  // so closeCloudFixSheet() finds this sheet without looking it up.
  Object.defineProperty(fix, '_sheet', { value: sheet, writable: true, configurable: true, enumerable: false });
  Object.defineProperty(fix, '_cleanup', { value: cleanup, writable: true, configurable: true, enumerable: false });
  for (const id of ['cloud-fix-cancel', 'cloud-fix-cancel-x']) {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', close);
  }
  const save = document.getElementById('cloud-fix-save');
  if (save) save.addEventListener('click', () => {
    if (typeof cloudFixSave === 'function') cloudFixSave(readCloudFixValues(fix), (document.getElementById('cfx-reason') || {}).value || '');
  });
  const clsSel = document.getElementById('cfx-readings-class');
  if (clsSel) clsSel.addEventListener('change', () => cloudFixShowReadings(clsSel.value));
  if (fix.item) cloudFixShowReadings(v['readings.class']);
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
}
// Only the reading boxes the class has (data.js), as the phone's readings sheet.
function cloudFixShowReadings(cls) {
  const sheet = document.getElementById('cloud-fix-sheet');
  if (!sheet) return;
  const keep = (READING_FIELDS_BY_CLASS[cls] || []).slice();
  if (READING_POLARITY_CLASSES.indexOf(cls) !== -1) keep.push('polarity');
  for (const k of ['earth', 'insulation', 'leakage', 'polarity']) {
    const el = sheet.querySelector(`[data-rk="${k}"]`);
    if (el) el.hidden = !!cls && keep.indexOf(k) === -1;
  }
}
function readCloudFixValues(fix) {
  const val = (f) => { const el = document.getElementById(_cfxId(f)); return el ? String(el.value == null ? '' : el.value) : ''; };
  const out = {};
  const fields = fix.item ? CLOUD_FIX_ITEM_FIELDS : CLOUD_FIX_JOB_FIELDS;
  for (const f of fields) {
    if (f === 'readings.polarity') { const el = document.getElementById(_cfxId(f)); out[f] = !!(el && el.checked); }
    else out[f] = val(f);
  }
  if (!fix.item) Object.assign(out, cloudFixSiteOf(fix.from.site, val('client'), out.site));
  return out;
}
// V206: the two boxes as the one line a job keeps. Untouched, the line stays exactly as it was. A
// long dash typed inside the client's name would be taken for the join, so it becomes a hyphen.
function cloudFixSiteOf(was, client, site) {
  const p = splitSiteSnapshot(was), c = String(client || '').trim().replace(/\s*—\s*/g, ' - '), s = String(site || '').trim();
  if (c === p.client && s === p.site) return { site: was };
  return { site: composeSiteSnapshot(c, s), clientOnly: !!c && !s };
}
// Busy / the error line — in place.
function paintCloudFixState(fix) {
  const err = document.getElementById('cloud-fix-error');
  if (err) { err.textContent = fix.error || ''; err.hidden = !fix.error; }
  const save = document.getElementById('cloud-fix-save');
  if (save) { save.disabled = !!fix.busy; save.textContent = fix.busy ? 'Saving…' : 'Save correction'; }
}
// V207 (c9): the message under the form had covered the very box it asks for.
function cloudFixReasonShow() {
  const el = document.getElementById('cfx-reason');
  if (!el) return;
  if (el.scrollIntoView) el.scrollIntoView({ block: 'center' });
  if (el.focus) el.focus();
}
function closeCloudFixSheet() {
  const fix = state.cloudFix;
  if (fix && typeof fix._cleanup === 'function') { const c = fix._cleanup; fix._cleanup = null; c(); }
}

// ---- V171 (8A 5A): the certificate on the holder's phone ----------------------------
// An Engineer in a team (7B: no Produce report): an unlocked job with items offers
// Finish & lock (8A); a locked one says the office makes it. Any job whose
// certificate someone else made from the cloud says who and when (5A).
// V219 (R122 2A): the number box on Overview. Not for an Engineer on a firm's job: the office makes its
// certificate, and a number typed here took the job off "Needs certificate" with none made. One typed
// before V219 still shows, so it can be taken off (setSessionCertNo takes nothing else from them).
function certNoBoxShown(sess) {
  if (!state.reportSettings.certEnabled) return false;
  if (typeof businessCertHidden !== 'function' || !businessCertHidden(sess)) return true;
  return !!sess.certNo && !sess.certMade && reportAtMs(sess) === null && combinedAtMs(sess) === null;
}

// ---- V167: the trail on the holder's phone ------------------------------------------
// The job's Overview names the latest correction; a tap opens the whole trail
// (read-only, no inputs — a repaint underneath is harmless).
function renderOverviewCorrectedHTML(sess) {
  const list = (sess && Array.isArray(sess.corrections)) ? sess.corrections.filter(e => e && typeof e === 'object') : [];
  if (!list.length || state.selectionMode) return '';
  const last = list[list.length - 1];
  const who = escapeHTML(String(last.name || 'Someone') + correctionRoleText(last.role));
  const when = correctionWhen(last.at);
  // V222: a line under the counts; that its certificate is to make again is in the finished box.
  return `<button type="button" class="ov-line" id="cfx-card" data-action="corrections-open">Corrected by ${who}${when ? `, ${escapeHTML(when)}` : ''} ${icon('chevron-right')}</button>`;
}
function openCorrectionsSheet() {
  const sess = (typeof activeSession === 'function') ? activeSession() : null;
  if (!sess || typeof _openSheet !== 'function') return;
  const trail = renderJobCorrectionsHTML(sess, sess.items || []);
  if (!trail) return;
  const { sheet, backdrop, cleanup } = _openSheet('Corrections');
  sheet.id = 'corrections-sheet';
  sheet.classList.add('corrections-sheet');
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">Corrections</h3>
      <button class="fail-close-btn" id="corrections-close" aria-label="Close">&times;</button>
    </div>
    <div class="sheet-scroll">
      <p class="muted cfx-intro">Made in the cloud by your business&rsquo;s owner, a team leader or the office. This device took them at its last sync.</p>
      ${trail}
    </div>
    <div class="sheet-pin"><button class="btn-secondary" id="corrections-done" style="width:100%">Close</button></div>`;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  for (const id of ['corrections-close', 'corrections-done']) {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', cleanup);
  }
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);
}

// V107 (Stage 5 part 3): the review before a cloud delete. `o` is
// settings-actions.js cloudDeleteOverview(); `onYes(typed)` does the delete and
// checks the word again itself (the disabled button is only a hint).
// Each job is named with its counts and certificate; what goes, that other
// phones lose it too, and that no copy is kept (5A) are said plainly. The word
// box appears only when o.needWord (4B). Drawn on body; never render() while
// open — it has an input (MAP rule 3). The box is not focused on open: the
// keyboard would cover the list (as reset.js).
function openCloudDeleteSheet(o, onYes) {
  if (typeof _openSheet !== 'function' || !o || !o.n) return;
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const word = (typeof CLOUD_DELETE_WORD === 'string') ? CLOUD_DELETE_WORD : 'DELETE';
  const rows = o.jobs.map((j) => {
    const bits = [j.client ? escapeHTML(j.client) : '', escapeHTML(formatDate(j.date))];
    if (typeof j.items === 'number') bits.push(pl(j.items, 'item'));
    if (j.photos) bits.push(`${icon('camera')} ${j.photos}`);
    return `<li><strong>${escapeHTML(j.title || j.site || j.name || 'Untitled job')}</strong><br><span class="muted">${bits.filter(Boolean).join(' \u00b7 ')}</span>` +
      (j.who ? `<br><span class="cloud-del-who">Engineer: ${escapeHTML(j.who)}</span>` : '') +   // V172 (6A)
      (j.certNo ? `<br><span class="cloud-del-cert">Certificate ${escapeHTML(j.certNo)}</span>` : (j.locked ? `<br><span class="cloud-del-cert">Finished</span>` : '')) + `</li>`;
  }).join('');
  const totals = [pl(o.n, 'job'), pl(o.items, 'item')];
  if (o.photos) totals.push(pl(o.photos, 'photo'));
  const certLine = o.certJobs
    ? `<p class="reset-warn" id="cloud-del-certs">&#9888; ${o.n === 1 ? 'This job has' : o.certJobs === 1 ? 'One of these has' : `${o.certJobs} of these have`} a certificate${o.certs.length ? ` (${escapeHTML(o.certs.join(', '))})` : ''}. Once ${o.certJobs === 1 ? 'it&rsquo;s' : 'they&rsquo;re'} gone for good, so is your record of ${o.certJobs === 1 ? 'that test' : 'those tests'}.</p>`
    : '';
  // V172 (3B): a job not locked yet — its engineer may still be on it.
  const openLine = o.open
    ? `<p class="reset-warn" id="cloud-del-open">&#9888; Not finished yet &mdash; ${o.who ? escapeHTML(o.who) + ' may' : 'someone may'} still be working on it. ${o.who ? 'Their' : 'The'} phone takes it off at its next sync; anything it hasn&rsquo;t sent yet is kept with the deleted job.</p>`
    : '';
  const yesLabel = o.ask ? 'Ask the owner' : `Yes, delete ${o.n === 1 ? 'this job' : pl(o.n, 'job')}`;
  // V173 (1A 7A): the Owner approving a request sees who asked and why.
  const reqLine = (o.request && o.request.who)
    ? `<p class="reset-note cloud-del-req" id="cloud-del-req">${escapeHTML(o.request.who)} asked to delete it${o.request.reason ? `: &ldquo;${escapeHTML(o.request.reason)}&rdquo;` : '.'}</p>`
    : '';
  const { sheet, backdrop, cleanup } = _openSheet(o.ask ? 'Ask to delete' : 'Delete from the cloud');
  sheet.classList.add('reset-sheet', 'cloud-del-sheet');
  sheet.innerHTML = `
    <div class="bulk-sheet-handle"></div>
    <div class="bulk-sheet-header">
      <span class="fail-close-spacer"></span>
      <h3 class="bulk-sheet-title">${o.ask ? 'Ask the owner to delete this job?' : 'Delete from the cloud &mdash; are you sure?'}</h3>
      <button class="fail-close-btn" id="cloud-del-cancel" aria-label="Cancel">&times;</button>
    </div>
    <div class="sheet-scroll reset-overview">
      ${reqLine}${o.ask ? '' : openLine}${certLine}
      <h4 class="reset-h reset-h-gone">${o.ask ? 'Asking about' : 'To Recently Deleted'} &mdash; ${escapeHTML(totals.join(' \u00b7 '))}</h4>
      <ul class="reset-list reset-list-gone cloud-del-list" id="cloud-del-jobs">${rows}</ul>
      ${o.ask ? '' : `<p class="reset-note">${o.n === 1 ? 'It goes' : 'They go'} from the cloud list and from any phone that has ${o.n === 1 ? 'it' : 'them'}, at ${o.n === 1 ? 'its' : 'their'} next sync &mdash; with ${o.photosKnown ? 'the photos' : 'any photos'}.</p>
      <p class="reset-note" id="cloud-del-bin">${o.n === 1 ? 'It waits' : 'They wait'} in Recently Deleted for 30 days, where the business owner can put ${o.n === 1 ? 'it' : 'them'} back.</p>
      <p class="reset-final" id="cloud-del-final">After 30 days ${o.n === 1 ? 'it&rsquo;s' : 'they&rsquo;re'} gone for good, with ${o.n === 1 ? 'its' : 'their'} photos.</p>`}
    </div>
    <div class="sheet-pin">
      ${o.ask ? `<p class="reset-note" id="cloud-ask-note">Nothing changes until the business owner decides. If they approve, it goes to Recently Deleted for 30 days.</p>
      <label class="label" for="cloud-ask-reason-input">Why? (optional)</label>
      <input class="input" id="cloud-ask-reason-input" autocomplete="off" maxlength="${(typeof BUSINESS_DEL_REASON_MAX === 'number') ? BUSINESS_DEL_REASON_MAX : 120}" placeholder="e.g. a duplicate job">` : ''}
      ${o.needWord ? `<label class="label" for="cloud-del-input">Type ${word} to confirm</label>
      <input class="input" id="cloud-del-input" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="12" placeholder="${word}">` : ''}
      <div style="display:flex;gap:10px;margin-top:12px">
        <button class="btn-secondary" id="cloud-del-no">Cancel</button>
        <button class="${o.ask ? 'btn-primary' : 'btn-danger'}" id="cloud-del-yes" style="flex:1" ${o.needWord ? 'disabled' : ''}>${escapeHTML(yesLabel)}</button>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  const inp = document.getElementById('cloud-del-input');
  const yes = document.getElementById('cloud-del-yes');
  const x = document.getElementById('cloud-del-cancel');
  const no = document.getElementById('cloud-del-no');
  if (x) x.addEventListener('click', cleanup);
  if (no) no.addEventListener('click', cleanup);
  const sync = () => {
    if (yes && o.needWord) yes.disabled = !(typeof cloudDeleteConfirmMatches === 'function' && cloudDeleteConfirmMatches(inp ? inp.value : ''));
  };
  if (inp) { inp.addEventListener('input', sync); inp.addEventListener('keyup', sync); }
  if (yes) yes.addEventListener('click', () => {
    const typed = inp ? inp.value : '';
    if (o.needWord && !(typeof cloudDeleteConfirmMatches === 'function' && cloudDeleteConfirmMatches(typed))) { sync(); return; }
    const why = document.getElementById('cloud-ask-reason-input');   // V173 (7A)
    const reason = why ? why.value : '';
    cleanup();   // first: the delete repaints the Jobs screen
    onYes(typed, reason);
  });
  if (typeof focusSheetOpened === 'function') focusSheetOpened(sheet);   // V123 (3A)
}

// ---- V172 (12 — both): the way to Recently Deleted ----------------------------------
// On the Cloud tab only while something is in it (no clutter — R74); on Cloud
// Storage always. Hidden when the cloud has no V172 SQL yet. Repainted in place
// when the count lands (_binLinePaint) — never render(): the search box may be up.
function renderBinLineHTML(where) {
  const f = (typeof binCountFor === 'function') ? binCountFor() : { show: false, n: null };
  if (!f.show || typeof binOpen !== 'function') return '';
  if (where === 'tab' && !(f.n > 0)) return `<span id="bin-line" data-where="tab" hidden></span>`;
  const n = (f.n > 0) ? ` <span class="bin-count">${escapeHTML(String(f.n))}</span>` : '';
  return `<button class="pm-look-link bin-line" id="bin-line" data-where="${where === 'tab' ? 'tab' : 'store'}" data-action="bin-open" aria-label="Recently Deleted${f.n > 0 ? ', ' + f.n + (f.n === 1 ? ' job' : ' jobs') : ''}">${icon('trash-2')} Recently Deleted${n} ${icon('chevron-right', 'ic-trail')}</button>`;
}
function _binLinePaint() {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('bin-line');
  if (!el) return;
  const html = renderBinLineHTML(el.dataset ? el.dataset.where : 'store');
  if (!html) { el.remove(); return; }
  const t = document.createElement('div');
  t.innerHTML = html;
  const fresh = t.firstElementChild || t.firstChild;
  if (fresh && el.parentNode) el.parentNode.replaceChild(fresh, el);
}

// ---- V172 (6B 10A 11A): the Recently Deleted page ------------------------------------
// Markup only; settings-actions.js binModel() works it out, sync.js syncBinList()
// reads it. No inputs — render() may run while it is up (MAP rule 3).
function renderRecentlyDeleted() {
  const bl = state.binList || {};
  const header = `
    <header class="header-row">
      <button class="icon-btn" data-action="bin-back" aria-label="Back">${icon('chevron-left')}</button>
      <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">Recently Deleted</div>
      <span style="width:40px"></span>
    </header>`;
  const intro = `<p class="muted pm-note bin-intro">Jobs deleted from the cloud wait here for 30 days. Put one back and it&rsquo;s in the cloud again &mdash; and back on its engineer&rsquo;s phone at their next sync, if it&rsquo;s a recent job. After 30 days it&rsquo;s gone for good, with its photos.</p>`;
  const when = bl.at ? escapeHTML(new Date(bl.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })) : '';
  if (typeof officeWide === 'function' && officeWide()) return _binWideHTML(bl, when);   // V194
  if (!bl.ok) {
    const body = bl.loading
      ? waitHTML('<p class="muted pm-note" role="status">Reading the cloud…</p>')
      : `${bl.error ? `<p class="pm-note pm-error" id="bin-error">${escapeHTML(bl.error)}</p>` : ''}<button class="btn-secondary cloud-retry" data-action="bin-refresh">Try again</button>`;
    return `<div class="screen bin-screen">${header}${intro}${body}</div>`;
  }
  const m = binModel();
  const checked = bl.loading
    ? `<p class="muted pm-note" role="status">Reading the cloud…</p>`
    : `<p class="muted pm-note">Checked ${when} · <button class="pm-look-link" data-action="bin-refresh" aria-label="Read Recently Deleted again">${icon('refresh-cw')} Refresh</button></p>`;
  if (!m.rows.length) return `<div class="screen bin-screen">${header}${intro}${checked}<p class="muted pm-note" id="bin-empty">${binEmptyWords()}</p></div>`;
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const cards = m.rows.map((r) => {
    const meta = [r.client ? escapeHTML(r.client) : '', r.date ? escapeHTML(formatDate(r.date)) : ''];
    if (!r.you && r.engineer) meta.push(escapeHTML(r.engineer));
    if (m.several && r.orgName) meta.push(escapeHTML(r.orgName));
    const counts = [pl(r.items, 'item')];
    if (r.fails) counts.push(`<span class="fail-text">${pl(r.fails, 'fail')}</span>`);
    if (r.photos) counts.push(`<span class="photo-text">${icon('camera')} ${r.photos}</span>`);
    const role = (typeof syncBinRoleText === 'function') ? syncBinRoleText(r.byRole) : '';
    const by = r.byYou ? 'you' : (escapeHTML(r.byName || 'someone') + (role ? ` (${escapeHTML(role)})` : ''));
    const days = r.days === null ? '' : (r.days <= 1 ? 'goes for good within a day' : `${r.days} days left`);
    const at = r.at ? escapeHTML(formatDate(r.at.slice(0, 10))) : '';
    const n = escapeHTML(String(r.n));
    return `
      <div class="session-card cloud-card bin-card" id="bin-card-${n}">
        <div class="session-info">
          <div class="session-title cloud-title"><span class="cloud-title-text">${escapeHTML(r.title)}</span></div>
          <div class="session-meta">${meta.filter(Boolean).concat(counts).join(' · ')}</div>
          ${r.certNo ? `<div class="session-meta cloud-tags"><span class="cloud-cert">${icon('lock')} Certificate ${escapeHTML(r.certNo)}</span></div>` : ''}
          <div class="session-meta bin-by">Deleted by ${by}${at ? ' · ' + at : ''}${days ? ' · ' + escapeHTML(days) : ''}</div>
        </div>
        ${r.busy ? `<p class="pm-busy" role="status">${escapeHTML(r.busy)}</p>` : `
        ${!r.can ? '<p class="muted pm-note bin-owner">Only the Owner can put it back.</p>' : `<div class="bin-actions">
          <button class="btn-secondary bin-restore" data-action="bin-restore" data-arg="${n}">${icon('rotate-ccw')} Put back</button>
          <button class="pm-look-link bin-forget" data-action="bin-forget" data-arg="${n}">Delete now&hellip;</button>
        </div>`}`}
      </div>`;
  }).join('');
  return `<div class="screen bin-screen">${header}${intro}${checked}<div class="settings-section" id="bin-list">${cards}</div></div>`;
}

// V194: the same page with room for a table (office.js officeWide).
function _binWideHTML(bl, when) {
  const again = `<button class="pm-look-link" data-action="bin-refresh" aria-label="Read Recently Deleted again">${icon('refresh-cw')} Refresh</button>`;
  const head = officeHeadHTML('Recently Deleted', `<p class="muted">Jobs deleted from the cloud wait here for 30 days, then go for good with their photos. One put back is in the cloud again, and back on its engineer’s phone at their next sync if it’s a recent job.</p>`, '',
    { action: 'bin-back', words: bl.ret === 'cloudStorage' ? 'Cloud Storage' : (bl.ret === 'sessions' ? 'Jobs' : 'Back') });
  const page = (body) => `<div class="screen screen-wide bin-screen">${head}${body}</div>`;
  if (!bl.ok) return page(bl.loading ? waitHTML('<p class="muted pm-note" role="status">Reading the cloud…</p>')
    : `${bl.error ? `<p class="pm-note pm-error" id="bin-error">${escapeHTML(bl.error)}</p>` : ''}<button class="btn-secondary cloud-retry" data-action="bin-refresh">Try again</button>`);
  const m = binModel(), rows = officeBinRows(m.rows), st = _officeState();
  const checked = bl.loading ? '<p class="muted pm-note" role="status">Reading the cloud…</p>' : `<p class="muted pm-note">Checked ${when} · ${again}</p>`;
  const others = st.binOther ? `<button class="pm-look-link office-other" id="bin-others" data-action="bin-others">${st.binAll ? 'Hide the ones from your other businesses' : `Show ${st.binOther} more from your other businesses`}</button>` : '';
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const line = (r) => {
    const n = escapeHTML(String(r.n)), role = (typeof syncBinRoleText === 'function') ? syncBinRoleText(r.byRole) : '';
    const what = [pl(r.items, 'item'), r.fails ? `<span class="fail-text">${pl(r.fails, 'fail')}</span>` : '', r.photos ? pl(r.photos, 'photo') : '', r.certNo ? `Certificate ${escapeHTML(r.certNo)}` : ''].filter(Boolean).join(' · ');
    return `<tr id="bin-row-${n}">
        <td class="oj-date ob-job"><b>${escapeHTML(r.title)}</b><div class="oj-sub">${escapeHTML(r.client || 'No client')}${st.binAll && m.several && r.orgName ? ' · ' + escapeHTML(r.orgName) : ''}</div><div class="oj-sub">${what}</div><div class="oj-sub ob-fold">${escapeHTML(['Tested', r.date ? formatDate(r.date) : '', r.you ? 'by you' : (r.engineer ? 'by ' + r.engineer : '')].filter(Boolean).join(' '))}</div></td>
        <td class="ob-when">${r.date ? escapeHTML(formatDate(r.date)) : ''}<div class="oj-sub">${r.you ? 'You' : escapeHTML(r.engineer || '')}</div></td>
        <td class="ob-by">${r.byYou ? 'You' : escapeHTML(r.byName || 'Someone') + (role ? ` (${escapeHTML(role)})` : '')}<div class="oj-sub">${r.at ? escapeHTML(formatDate(r.at.slice(0, 10))) : ''}</div></td>
        <td class="ob-left">${r.days === null ? '' : (r.days <= 1 ? '<span class="fail-text">Within a day</span>' : `${r.days} days`)}</td>
        <td class="ob-act">${r.busy ? `<p class="pm-busy" role="status">${escapeHTML(r.busy)}</p>` : !r.can ? '<p class="muted bin-owner">Only the Owner can put it back</p>' : `<div class="ob-btns"><button class="btn-secondary bin-restore" data-action="bin-restore" data-arg="${n}" aria-label="Put back ${escapeHTML(r.title)}">Put back</button>
          <button class="pm-look-link bin-forget" data-action="bin-forget" data-arg="${n}" aria-label="Delete ${escapeHTML(r.title)} now">Delete now…</button></div>`}</td>
      </tr>`;
  };
  return page(checked + (rows.length ? `<table class="oj-table" id="bin-table">${officeThHTML([['oj-date ob-job', 'Job'], ['ob-when', 'Tested'], ['ob-by', 'Deleted by'], ['ob-left', 'Time left'], ['ob-act', '<span class="sr-only">Put back or delete</span>']])}<tbody>${rows.map(line).join('')}</tbody></table>`
    : `<p class="muted pm-note" id="bin-empty">${binEmptyWords()}</p>`) + others);
}

// The cloud search's partial refresh — the input itself is left alone.
function refreshCloudListAreaOnly() {
  const wrap = document.getElementById('cloud-list-area');
  if (!wrap) return;
  wrap.innerHTML = renderCloudListAreaHTML();
  listWatch();   // V215
}

// V108 (Stage 5 part 3, second half): Settings → Data → Cloud Storage. Markup
// only; settings-actions.js cloudStoreModel() works it out and sync.js
// syncCloudStorage() reads it. Figures, no limit (2A); the biggest jobs (3A)
// with ☁ / "on this phone"; Select → Delete… for cloud-only ones, through V107's
// openCloudDeleteSheet (4A); Manage Photos (5A). No inputs — render() may run
// while it is up (MAP rule 3).
// Cloud figures can pass 1 GB (formatBytes stops at MB, which suits a phone).
function cloudBytesText(b) {
  const n = (typeof b === 'number' && isFinite(b) && b > 0) ? b : 0;
  if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return formatBytes(n);
}

function renderCloudStorage() {
  const cs = state.cloudStore || {};
  if (!cs.selecting && typeof officeWide === 'function' && officeWide()) return _storeWideHTML(cs);   // V194 (ticking jobs uses the cards)
  if (cs.org) return renderCloudStorageBusiness(cs);   // V166
  const m = cloudStoreModel();
  const about = (b) => 'about ' + cloudBytesText(b || 0);
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const header = `
    <header class="header-row">
      <button class="icon-btn" data-action="cs-back" aria-label="Back">${icon('chevron-left')}</button>
      <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">Cloud Storage</div>
      ${cs.ok && m.selectable ? `<button class="pm-select-btn" data-action="cs-select-toggle" ${cs.busy ? 'disabled' : ''}>${cs.selecting ? 'Done' : 'Select'}</button>` : '<span style="width:40px"></span>'}
    </header>`;
  const busy = cs.busy ? `<p class="pm-busy" id="cs-busy" role="status">${escapeHTML(cs.busy)}</p>` : '';
  const err = cs.error ? `<p class="pm-note pm-error" id="cs-error">${escapeHTML(cs.error)}</p>` +
    (cs.needsUpdate ? `<p class="muted pm-note" id="cs-needs-update">It’s a one-off step on the cloud’s side (the V108 database update). Nothing on this device is affected.</p>` : '') : '';
  if (!cs.ok) {
    const body = cs.loading
      ? waitHTML('<p class="muted pm-note" role="status">Reading the cloud…</p>')
      : `${err}<button class="btn-secondary cloud-retry" data-action="cs-refresh">Try again</button>`;
    return `<div class="screen cs-screen">${header}${body}</div>`;
  }
  const when = cs.at ? escapeHTML(new Date(cs.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })) : '';
  const checked = cs.loading
    ? `<p class="muted pm-note cs-checked" role="status">Reading the cloud…</p>`
    : `<p class="muted pm-note cs-checked">Checked ${when} · <button class="pm-look-link" data-action="cs-refresh" aria-label="Read the cloud again">${icon('refresh-cw')} Refresh</button></p>`;
  const totals = `
    <div class="settings-section pm-totals" id="cs-totals">
      <div class="pm-total-row"><span>${icon('clipboard-list')} Jobs</span><strong>${escapeHTML(m.jobs.n.toLocaleString('en-GB'))} · ${escapeHTML(about(m.jobs.bytes))}</strong></div>
      <div class="pm-total-row"><span>${icon('camera')} Photos</span><strong>${escapeHTML(m.photos.n.toLocaleString('en-GB'))} · ${escapeHTML(about(m.photos.bytes))}</strong></div>
      <div class="pm-total-row cs-total"><span>${icon('cloud')} In the cloud</span><strong>${escapeHTML(about(m.total))}</strong></div>
      ${cs.capped ? `<p class="muted pm-note">Counted from the first ${SYNC_CLOUD_MAX.toLocaleString('en-GB')} jobs — there is more than this.</p>` : ''}
      ${checked}
      <p class="muted pm-note">Sizes are approximate. Photos are counted at full size. This device’s own space is on Device Storage.</p>
      <button class="backup-action-btn" id="cs-photos-btn" data-action="cs-photos" ${cs.busy ? 'disabled' : ''}>${icon('images')} Manage Photos ${icon('chevron-right', 'ic-trail')}</button>
      ${renderBinLineHTML('store')}
    </div>`;
  const sel = cs.selected || {};
  const cards = m.rows.map((j) => {
    const on = !!sel[j.id] && !j.onPhone;
    const counts = [];
    if (typeof j.items === 'number') counts.push(pl(j.items, 'item'));
    if (j.photos) counts.push(`<span class="photo-text">${icon('camera')} ${j.photos}</span>`);
    const meta = [j.client ? escapeHTML(j.client) : '', escapeHTML(formatDate(j.date))].concat(counts).filter(Boolean).join(' · ');
    const where = j.onPhone
      ? `<span class="cs-where">on this device</span>`
      : `<span class="session-cloud" title="Only in the cloud" aria-label="Only in the cloud">${icon('cloud')}</span>`;
    const tick = cs.selecting && !j.onPhone ? `<span class="jm-tick${on ? ' is-on' : ''}" role="img" aria-label="${on ? 'Selected' : 'Not selected'}">${on ? icon('check') : ''}</span>` : '';
    const parts = j.photoBytes ? ` <span class="muted">(job ${escapeHTML(cloudBytesText(j.bytes))} + photos ${escapeHTML(cloudBytesText(j.photoBytes))})</span>` : '';
    return `
        <div class="session-card cloud-card cs-card${on ? ' is-selected' : ''}${j.locked ? ' locked' : ''}${j.onPhone ? ' cs-on-phone' : ''}" data-id="${escapeHTML(j.id)}">
          <div class="session-info" data-action="cs-tap" data-arg="${escapeHTML(j.id)}">
            <div class="session-title">${tick}${j.onPhone ? '' : where}${j.locked ? `<span class="session-lock" title="Finished">${icon('check')}</span>` : ''}${escapeHTML(j.title)}</div>
            <div class="session-meta">${meta}</div>
            <div class="session-meta cs-size"><strong>${escapeHTML(about(j.total))}</strong>${parts}${j.onPhone ? ' · ' + where : ''}</div>
            ${j.certNo ? `<div class="session-meta cloud-cert">Certificate ${escapeHTML(j.certNo)}</div>` : ''}
          </div>
        </div>`;
  }).join('');
  const top = m.rows.length ? `
    <div class="settings-section" id="cs-top">
      <h2 class="h2">Biggest jobs</h2>
      ${cards}
      <p class="muted pm-note">Only jobs that aren’t on this device can be deleted here. A job on this device is deleted from your Testing list (${icon('trash-2')} → Delete everywhere).</p>
    </div>` : `<p class="muted pm-note">No jobs in the cloud yet.</p>`;
  let bar = '';
  if (cs.selecting) {
    const pick = m.rows.filter(r => m.selected.indexOf(r.id) !== -1);
    const bytes = pick.reduce((n, r) => n + (r.total || 0), 0);
    bar = `
      <div class="selection-bar pm-bar">
        <span class="selection-bar-count">${pick.length} selected${pick.length ? ` · ${escapeHTML(about(bytes))}` : ''}</span>
        <button class="selection-bar-action pm-bar-btn is-danger" data-action="cs-delete" ${pick.length && !cs.busy ? '' : 'disabled'}>${icon('trash-2')} Delete…</button>
      </div>`;
  }
  return `
    <div class="screen cs-screen">
      ${header}
      ${busy}
      ${err}
      ${totals}
      ${top}
    </div>
    ${bar}`;
}

// V194: Cloud Storage with room for tables, a business's or your own. The same figures, the same
// actions: your own has Select and Manage Photos; a business's jobs open beside it, look only.
function _storeWideHTML(cs) {
  const m = cloudStoreModel(), team = !!cs.org, when = cs.at ? escapeHTML(new Date(cs.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })) : '';
  const again = `<button class="pm-look-link" data-action="cs-refresh" aria-label="Read the cloud again">${icon('refresh-cw')} Refresh</button>`;
  const sub = !cs.ok ? '' : `<p class="muted cs-checked" role="status">${cs.loading ? 'Reading the cloud…' : `Checked ${when} · ${again}`}</p>`;
  const right = cs.ok && !team ? `<div class="office-links"><button class="pm-look-link" id="cs-photos-btn" data-action="cs-photos" ${cs.busy ? 'disabled' : ''}>${icon('images')} Manage Photos ${icon('chevron-right', 'ic-trail')}</button>${m.selectable ? `<button class="pm-select-btn" data-action="cs-select-toggle" ${cs.busy ? 'disabled' : ''}>Select</button>` : ''}</div>` : '';
  const head = officeHeadHTML('Cloud Storage', sub, right, { action: 'cs-back', words: cs.ret === 'sessions' ? 'Jobs' : 'Back' });
  const err = cs.error ? `<p class="pm-note pm-error" id="cs-error">${escapeHTML(cs.error)}</p>${cs.needsUpdate ? `<p class="muted pm-note" id="cs-needs-update">It’s a one-off step on the cloud’s side (the ${team ? 'V166' : 'V108'} database update). Nothing on this device is affected.</p>` : ''}` : '';
  const page = (body) => `<div class="screen screen-wide cs-screen">${head}${cs.busy ? `<p class="pm-busy" id="cs-busy" role="status">${escapeHTML(cs.busy)}</p>` : ''}${err}${body}</div>`;
  if (!cs.ok) return page(cs.loading ? waitHTML('<p class="muted pm-note" role="status">Reading the cloud…</p>')
    : ((typeof cloudStoreScopeOk === 'function' && !cloudStoreScopeOk()) ? '' : '<button class="btn-secondary cloud-retry" data-action="cs-refresh">Try again</button>'));
  const num = (n) => (n || 0).toLocaleString('en-GB'), size = (b) => escapeHTML(cloudBytesText(b || 0));
  const fig = (b, words) => `<div class="td-fig"><b>${b}</b><span>${words}</span></div>`;
  const figs = `<section class="td-figs cs-figs" id="cs-totals" aria-label="In the cloud">${fig(num(m.jobs.n), 'jobs, ' + size(m.jobs.bytes))}${fig(num(m.photos.n), 'photos, ' + size(m.photos.bytes))}${fig(size(m.total), 'in the cloud')}</section>
    ${cs.capped ? `<p class="muted pm-note">Counted from the first ${SYNC_CLOUD_MAX.toLocaleString('en-GB')} jobs — there is more than this.</p>` : ''}`;
  const look = state.cloudLook, open = look && look.panel ? look.key : '';
  const people = team && m.people.length ? `<section id="cs-people"><h2 class="h2">People</h2><table class="oj-table">${officeThHTML([['oj-date cs-name', 'Name'], ['', 'Jobs'], ['', 'Photos'], ['', 'Space']])}<tbody>${m.people.map(p =>
    `<tr><td class="oj-date cs-name"><b>${escapeHTML(p.you ? 'You' : p.name)}</b>${p.left ? '<div class="oj-sub">Left</div>' : ''}</td><td>${num(p.jobs)}</td><td>${num(p.photos)}</td><td>${size(p.total)}</td></tr>`).join('')}</tbody></table></section>` : '';
  const line = (j) => {
    const under = [j.client, team ? (j.who.you ? 'You' : j.who.name) + (j.who.left ? ' (left)' : '') : '', formatDate(j.date)].filter(Boolean).map(escapeHTML).join(' · ');
    const on = j.onPhone ? `<div class="oj-sub">On this device</div>` : '', act = team ? ` data-action="cs-look" data-arg="${escapeHTML(j.key)}"` : '';
    return `<tr class="${team ? 'oj-row' : ''}${team && j.key === open ? ' is-sel' : ''}"${act}><td class="oj-date cs-job">${team ? `<button class="oj-open"${act}>${escapeHTML(j.title)}</button>` : `<b>${escapeHTML(j.title)}</b>`}<div class="oj-sub">${under}</div>${on}</td><td>${num(j.photos)}</td><td>${size(j.total)}</td></tr>`;
  };
  const top = m.rows.length ? `<section id="cs-top"><h2 class="h2">Biggest jobs</h2><table class="oj-table">${officeThHTML([['oj-date cs-job', 'Job'], ['cs-n', 'Photos'], ['cs-n', 'Space']])}<tbody>${m.rows.map(line).join('')}</tbody></table>
      <p class="muted pm-note">${team ? 'Click a job to look at it. Nothing in the business can be deleted from here.' : `Only jobs that aren’t on this device can be deleted here: Select, then Delete.`}</p></section>` : `<p class="muted pm-note">No jobs ${team ? 'in this business' : 'in the cloud'} yet.</p>`;
  return page(`${figs}${officeSplitHTML(`<div class="cs-tables${people ? ' is-two' : ''}">${people}${top}</div>`)}
    <p class="muted pm-note">Sizes are approximate. Photos are counted at full size.</p>${renderBinLineHTML('store')}`);
}

// V166 (2A 3A 4A): Cloud Storage for a BUSINESS — opened from the Cloud tab's line
// while "[Business] · everyone" is showing. The total, a line per person (you,
// a name, or a leaver marked "left"), and the biggest jobs with the person on
// each; a tap opens the job look-only. Look only (4A): no Select, no Delete, no
// Manage Photos. No inputs — render() may run while it is up (MAP rule 3).
function renderCloudStorageBusiness(cs) {
  const m = cloudStoreModel();
  const about = (b) => 'about ' + cloudBytesText(b || 0);
  const pl = (n, w) => `${(n || 0).toLocaleString('en-GB')} ${w}${n === 1 ? '' : 's'}`;
  const header = `
    <header class="header-row">
      <button class="icon-btn" data-action="cs-back" aria-label="Back">${icon('chevron-left')}</button>
      <div class="site-name" id="screen-title" role="heading" aria-level="1" tabindex="-1">Cloud Storage</div>
      <span style="width:40px"></span>
    </header>
    ${m.label ? `<p class="muted pm-note cs-scope" id="cs-scope">${icon('building-2')} ${escapeHTML(m.label)} · everyone</p>` : ''}`;
  const err = cs.error ? `<p class="pm-note pm-error" id="cs-error">${escapeHTML(cs.error)}</p>` +
    (cs.needsUpdate ? `<p class="muted pm-note" id="cs-needs-update">It’s a one-off step on the cloud’s side (the V166 database update). Nothing on this device is affected.</p>` : '') : '';
  if (!cs.ok) {
    const body = cs.loading
      ? waitHTML('<p class="muted pm-note" role="status">Reading the cloud…</p>')
      : `${err}${(typeof cloudStoreScopeOk === 'function' && !cloudStoreScopeOk()) ? '' : `<button class="btn-secondary cloud-retry" data-action="cs-refresh">Try again</button>`}`;
    return `<div class="screen cs-screen cs-business">${header}${body}</div>`;
  }
  const when = cs.at ? escapeHTML(new Date(cs.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })) : '';
  const checked = cs.loading
    ? `<p class="muted pm-note cs-checked" role="status">Reading the cloud…</p>`
    : `<p class="muted pm-note cs-checked">Checked ${when} · <button class="pm-look-link" data-action="cs-refresh" aria-label="Read the cloud again">${icon('refresh-cw')} Refresh</button></p>`;
  const totals = `
    <div class="settings-section pm-totals" id="cs-totals">
      <div class="pm-total-row"><span>${icon('clipboard-list')} Jobs</span><strong>${escapeHTML(m.jobs.n.toLocaleString('en-GB'))} · ${escapeHTML(about(m.jobs.bytes))}</strong></div>
      <div class="pm-total-row"><span>${icon('camera')} Photos</span><strong>${escapeHTML(m.photos.n.toLocaleString('en-GB'))} · ${escapeHTML(about(m.photos.bytes))}</strong></div>
      <div class="pm-total-row cs-total"><span>${icon('cloud')} In the cloud</span><strong>${escapeHTML(about(m.total))}</strong></div>
      ${checked}
      <p class="muted pm-note">Sizes are approximate. Photos are counted at full size.</p>
    </div>`;
  const people = m.people.length ? `
    <div class="settings-section pm-totals" id="cs-people">
      <h2 class="h2">People</h2>
      ${m.people.map(p => `
        <div class="pm-total-row cs-person${p.left ? ' is-left' : ''}">
          <span><span class="cs-person-name">${escapeHTML(p.you ? 'You' : p.name)}${p.left ? ' · left' : ''}</span>
            <span class="muted cs-person-counts">${escapeHTML(pl(p.jobs, 'job'))} · ${escapeHTML(pl(p.photos, 'photo'))}</span></span>
          <strong>${escapeHTML(about(p.total))}</strong>
        </div>`).join('')}
    </div>` : '';
  const cards = m.rows.map((j) => {
    const counts = [];
    if (typeof j.items === 'number') counts.push(pl(j.items, 'item'));
    if (j.photos) counts.push(`<span class="photo-text">${icon('camera')} ${j.photos}</span>`);
    const meta = [j.client ? escapeHTML(j.client) : '', escapeHTML(formatDate(j.date))].concat(counts).filter(Boolean).join(' · ');
    const who = `<span class="cloud-who${j.who.left ? ' is-left' : ''}">${escapeHTML(j.who.you ? 'You' : j.who.name)}${j.who.left ? ' · left' : ''}</span>`;
    const parts = j.photoBytes ? ` <span class="muted">(job ${escapeHTML(cloudBytesText(j.bytes))} + photos ${escapeHTML(cloudBytesText(j.photoBytes))})</span>` : '';
    return `
        <div class="session-card cloud-card cs-card${j.locked ? ' locked' : ''}${j.onPhone ? ' cs-on-phone' : ''}">
          <div class="session-info" data-action="cs-look" data-arg="${escapeHTML(j.key)}">
            <div class="session-title">${j.locked ? `<span class="session-lock" title="Finished">${icon('check')}</span>` : ''}${escapeHTML(j.title)}</div>
            <div class="session-meta">${meta}</div>
            <div class="session-meta cs-size"><strong>${escapeHTML(about(j.total))}</strong>${parts}</div>
            <div class="session-meta cloud-tags">${who}${j.onPhone ? `<span class="cloud-onphone">${icon('smartphone')} On this device</span>` : ''}</div>
          </div>
        </div>`;
  }).join('');
  const top = m.rows.length ? `
    <div class="settings-section" id="cs-top">
      <h2 class="h2">Biggest jobs</h2>
      ${cards}
      <p class="muted pm-note">Tap a job to look at it. Nothing in the business can be deleted from here.</p>
    </div>` : `<p class="muted pm-note">No jobs in this business yet.</p>`;
  return `
    <div class="screen cs-screen cs-business">
      ${header}
      ${err}
      ${totals}
      ${people}
      ${top}
    </div>`;
}
