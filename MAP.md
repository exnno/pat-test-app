# PATGo — Code Map (V227)

Routing only: which concern lives in which file, and the cross-file couplings you
cannot discover by reading one file. Read this to decide *what to open*.
(c) 2026 Peter Birchley. All rights reserved.

> **How to use this file.** Never view it whole. `sed -n '1,120p' MAP.md` for the
> cross-cutting rules and load order, then `sed` only the entries for the files
> in scope.
>
> **This file does NOT list functions.** Use `grep -n "^function \|^const " file.js`
> — live, accurate, cheap. Function inventories were removed in the v66 doc
> restructure because they cost ~25k tokens a session and went stale.
>
> **This file does NOT explain design decisions.** Durable reasoning lives in
> comments beside the code it describes; release history lives in
> `PAThandoff_vNN.md`. This file answers one question: *where does this live?*

---

## Cross-cutting rules — read before editing anything

These caused real bugs. Each is enforced in more than one file, so none of them
is discoverable from the file you happen to be editing.

1. **Duplicate top-level `const` across two loaded files = fatal `SyntaxError`**
   that kills the whole file (caused real data loss in the refactor). Duplicate
   top-level `function` declarations are **legal and silent** — last loaded wins.
   The boot integrity guard catches the first class, nothing catches the second.

2. **`render()` is synchronous and rebuilds `#app.innerHTML` wholesale.** Never
   make it async. Async data (photos) needs an in-memory index in `state` that
   `render()` can read synchronously.

3. **The no-render rule (v60.1).** A sheet **containing inputs** must not call
   `render()` while open — it tears down the focused field and drops the
   keyboard. Mutate the DOM in place instead. A **read-only** sheet (no inputs,
   nothing focusable) MAY render. Applies to: fail sheet, bug sheet, instrument
   editor, entry screen after a scan.

4. **Read a flag BEFORE the thing that clears it.** `loadFormForCursor()` clears
   staged photos and scan flags; several callers must capture the value into a
   local first. Two shipped bugs came from this exact ordering (v62.1 photos,
   v65 scan carry-forward).

5. **Sweep BEFORE you remove.** Cascades keyed off ids (photo deletes, stats
   archiving) must run before the `splice`/`filter`, or the ids are gone and the
   dependents are orphaned.

6. **Optional subsystems fail soft.** `photos.js`, `scanner.js`, `bugreport.js`,
   `cloud.js`, `sync.js`, `snapshots.js` (V105), `reset.js` (V106), `exportall.js` (V125), `plan.js` (V127), `business.js` (V149), `drift.js` (V174), `places.js` (V176), `kit.js` (V177), `words.js` (V178), `rules.js` (V179), `testers.js` (V203), `tested.js` (V208), `tourbiz.js` (V210), `cloudmark.js` (V211), `simple.js` (V181), `sign.js` (V182), `combine.js` (V183), `certlook.js` (V204), `certs.js` (V184), `assign.js` (V185), `also.js` (V187), `tidy.js` (V189), `retests.js` (V190), `office.js` (V192), `today.js` (V193), `people.js` (V198), `history.js` (V202), `motion.js` (V220), `faults.js` (V227) are `typeof`-guarded and try/catch-wrapped at their boot call sites. A missing
   or broken one must never stop the app starting or break the fail flow.

7. **Instrument fields on `state` are a MIRROR, not the truth.** Never read
   `state.testerMake` / `calDate` / `calCertNo` / `calDue` to decide what a
   certificate says — use `instrumentForSession(sess)` (instruments.js). Any code
   writing a flat field must call `adoptMirrorIntoInstruments()` after.

8. **Rolling a welcome modal = change `WELCOME_VERSION` (config.js) + write the
   copy (render-core.js).** (The About *changelog* is a separate thing and lives
   in **render-help.js** from v73.) Nothing else, ever. v70 made this literally true:
   `dismissWelcome()` moved from session.js to render-core.js, so every part of
   the welcome now sits in those two files. Harness 09c pins it there. The key and the state flag have
   permanent names. Version-named identifiers here caused the V61 white screen.

9. **Feature-flag polarity.** Default-ON flags read `!== false`; default-OFF flags
   read `=== true`. Copying the wrong neighbour silently switches a feature on for
   every existing user. `SCANNER_KEY`, `READINGS_CHECK_KEY` (V104), `SNAPSHOTS_KEY`
   (V105), `MOTION_KEY` (V220) and `FAULTS_ON_KEY` (V227) are the only default-ON flags read as `!== '0'` — a sixth needs adding to 07d's list. ⚠ `SCANNER_PAIRED_KEY` (v67) sits on the NEXT LINE in
   storage.js and is ordinary opt-in `=== '1'`. Harness-asserted both ways.

10. **`backupVersion` is 5.** Additive fields ride through encode/decode wholesale
    and do not spend a bump. Bump only for a genuinely incompatible schema change.

11. **`prompt()` / `confirm()` / `alert()` are banned** (unreliable in iOS PWAs).
    Use the `.bulk-sheet` dialogs in feedback.js.

12. **iOS keyframes.** CSS-variable `@keyframes` on freshly inserted
    `position:fixed` nodes silently fail — use literal values, inline styles,
    forced reflow, next-frame RAF.

13. **Sheet geometry is published, not assigned (v75).** `applyKeyboardInset()`
    (events.js) writes `--kb-inset` / `--sheet-max` / `--sheet-pad` /
    `--sheet-min-release` onto `<html>`; the sheet rules in styles.css read them
    with `var()` fallbacks. Nothing finds the open sheet. Two consequences:
    a sheet rule that OVERRIDES `max-height`/`min-height` opts itself OUT unless
    it also uses the var (`.bug-sheet`, `.wizard-sheet` do); and keyboard-down
    must REMOVE the properties, never set them to `0px`, or the fallback is
    shadowed and the no-keyboard case silently changes.

14. **A sheet child that can grow long must be marked `.sheet-scroll`, and
    anything BELOW it must be marked `.sheet-pin`.** The shell is capped with
    `overflow: hidden`, so an unmarked body clips instead of scrolling and takes
    whatever follows it — usually the buttons — with it. This is what broke V74's
    welcome modal and, from v33 until V76, the first-run wizard. Both halves are
    needed: the sheet is a flex column, so an unpinned sibling under a scroller is
    compressed away instead of clipped, which looks different and is just as bad.

    `.sheet-scroll` is now the ONLY sheet scroller in the stylesheet — V76 deleted
    `.wizard-body`'s private copy (it omitted `min-height: 0`, which is the whole
    defect: a flex child will not shrink below its content without it) and reduced
    `.bug-sheet-body` to its padding. Do not write a third. The only other flex
    scroller in the file is `.report-preview-view`, which is a full-screen view
    rather than a sheet.

    ⚠ `.sheet-pin` must be applied in the MARKUP, per site, never as
    `flex-shrink: 0` on the element's own class. The things needing pins include
    `.btn-primary`, `.input-big` and `.quick-grid`, all used all over the app
    outside sheets. Harness 12g fails if one of those rules grows a `flex-shrink`.

    Enforced by harness test 12: per-site assertions for the marked sites, plus
    12d, which parses the stylesheet and fails on ANY rule that declares
    `overflow-y: auto` with `flex: 1 1 auto` and no `min-height: 0` — including
    rules for sheets that do not exist yet.

    V110: harness 47 covers the other half — a sheet whose growing body was never
    marked has no CSS rule to inspect. Every sheet the finder (`harness/sheets.js`)
    sees must carry `.sheet-scroll` or be named in `harness/sheet-register.js`
    with the reason nothing in it grows. **A new sheet fails 47b until you decide
    which.** A register entry for a sheet that is gone, or now scrolls, fails 47c.

15. **Banned: locking body scroll while a sheet is open.** Same family as the
    `100dvh + overflow:hidden` layout rolled back in v12.1. Harness 11i asserts
    on the shipped source, comments stripped.

16. **One hold gesture implementation, and it is `attachHoldGesture()` in
    events.js.** A hold on an interactive control needs three things that are
    each easy to omit: a 12px drift slop so a scroll starting on the element does
    not fire it, a capture-phase swallow of the ONE click that follows a fired
    hold, and touch plus mouse. Wiring `el.ontouchstart` directly at a new site
    gets one or two of the three. There is exactly one `.ontouchstart =` in the
    whole app and harness 13n fails if a second appears.

    It is the ONLY one: utils.js's pointer-based `setupLongPress()` (no caller
    since the About long-press went) was removed in V109. A second is the
    defect (13n); extend this one instead.

    ⚠ A control carrying a hold must also declare `-webkit-touch-callout: none`
    and BOTH forms of `user-select: none` in styles.css, per site — iOS answers a
    hold on a text-bearing control by starting a text selection. There is no
    global rule doing this; adding a fourth hold site means adding those
    properties too. Harness 13m.

17. **Every storage key is classified for Reset this phone (V106).** A new
    `*_KEY` in config.js needs a row in reset.js `RESET_KEY_PLAN` (work /
    settings / account) or harness 43a goes red. The reset is PREFIX-SCOPED
    (`pat:`, and `patgo:` at the everything level): the test host shares its
    origin with PATGo Scan (`scan:` keys) — never a blanket clear of storage.
    A new IndexedDB database needs adding to `_resetDeleteDatabases` and
    `_resetClearStores` by hand (nothing enforces that one).

18. **Every cloud read names its owner (V111).** A read, update or delete of
    `sessions` / `records` / `photos` / `session_photo_counts` carries
    `.eq('user_id', uid)`; an upsert lands on `onConflict: 'user_id,id'`. Never
    rely on the database rules to narrow it: under V113's business rules an
    Owner, Team leader or Office login may READ other members' rows, and ids are
    unique per account only. All such calls live in sync.js today (cloud.js
    reads only `profiles`, by the login's own id). Harness 48a fails any new
    call without it, in any app file.

19. **A page with a Save button is guarded (V112).** Its Back must go through
    `unsavedLeave()` and the page must be listed in `UNSAVED_PAGES`
    (settings-actions.js) with the inputs its Save reads — or Back silently
    throws the typing away. Edits that live in STATE before Save (CSV moves, the
    Edit session draft) need a `slice` (+ `revert`); a page mixing instant saves
    (Report) compares with what is SAVED. Save lands via `settingsBackNav()`.
    Harness 49a fails a new Settings Save page that is not listed.

20. **Every icon goes through `icon(name)` (icons.js, V115).** Never type an
    emoji or a glyph (⬇ 🗑 › ☁ …) into markup again — harness 52c sweeps every
    screen for one. `icon()` returns HTML: never put it inside `escapeHTML()`
    or a `title=` / `aria-label` / `textContent` — put it beside the escaped
    words (`${icon('bell')} ${escapeHTML(label)}`). Plain-text places (PDF,
    CSV, copied text, confirm-sheet messages) keep plain characters. A new name
    must be added to `ICON_PATHS` (52a fails otherwise). Settings tables
    (data.js) hold Lucide NAMES, not emoji. Button rule (V115): an icon only where it
    helps spot the action. upload = export / share, download = import, cloud-download =
    from the cloud, trash-2 = delete / clear, rotate-ccw = back to defaults, rotate-cw =
    run again, refresh-cw = refresh; a button that opens another page has that page's icon
    and chevron-right; everything else, and red final confirms, plain words.

21. **Screen readers (V120).** Anything VoiceOver should SAY goes through
    `announce(text)` (feedback.js), which writes into `#sr-announcer` — the one
    live region, in index.html OUTSIDE `#app` so `render()` never rebuilds it.
    `showToast()` already calls it; never put `role="status"` on a freshly
    created element (VoiceOver often ignores a region born with its text).
    Every `<input>` / `<select>` / `<textarea>` needs a spoken name
    (`aria-label` matching its visible label, `aria-labelledby`, `<label for>`
    or a wrapping `<label>`) — harness 58e sweeps every screen for one. A tick or
    icon that is the ONLY sign of a state is `role="img"` with a label, never
    `aria-hidden`. The harness boot stands up `#sr-announcer` like `#app`.

22. **Text sizes are rem, never px (V121).** Settings → Theme & Sound → Text
    size scales the whole app through ONE number: `html { font-size }` in
    styles.css (Standard pinned 16px, `html.ts-large` 18.4px, `html.ts-larger`
    20.8px), switched by `applyTextSize()` (session.js) as a class on `<html>`.
    So every `font-size` — stylesheet AND inline `style=""` in scripts — is
    rem (px ÷ 16), and fixed icon sizes (`.ic` width/height) are rem too.
    Kept px on purpose, and listed in the comment above the html rule: five
    symbols in fixed-size marks (`.reading-polarity-box`, `.photo-thumb-remove`,
    `.pm-group-tick`, `.pm-tick`, `.jm-tick`) and the three `.text-size-sample-*`
    previews. Harness 59a sweeps every file a phone runs; a new fixed one goes
    in 59's FIXED list AND that comment. The PDF (jsPDF `fontSize`) and CSV are
    untouched by it. Pinch-zoom stays off (viewport `user-scalable=no`, 4A).

23. **Visible text says job, never session (V122).** Every word a phone can
    show — strings, markup, aria-labels, toasts, the tour, file names. Code
    names stay as they are (`state.sessions`, `'sessions'` view, `pat:sessions`,
    `data-action="edit-session"`, `#sessions-search`, sync `kind: 'session'`,
    the Supabase `sessions` table) — saved data and the cloud depend on them.
    Harness 60a sweeps every shipped script; history lines go in its ALLOW.

24. **Focus after a redraw (V123).** Every screen title carries
    `id="screen-title"` + `tabindex="-1"` (a `.site-name` div with
    `role="heading" aria-level="1"`, the Jobs `<h1>`, the tour's `<h2>`);
    `renderSettingsSubHeader()` gives one free. Harness 61a renders every view
    and fails one with zero or two. A sheet appended to `<body>` (not drawn by
    render) must call `focusSheetOpened(sheet)` once wired, and its own cleanup
    `focusSheetClosed()` (`_openSheet`'s cleanup already does) — 61g sweeps it.
    V129: a control whose own action swaps it for something else (+ New job →
    the form; Cancel → the button) names what took its place in
    `FOCUS_STAND_INS` (feedback.js), used only when the tapped control is gone.
    Markup rebuilt OUTSIDE render() puts focus back itself with `focusControl(el)`
    (report.js `rebuild(qaAction)`). A pick-one button group carries
    `aria-pressed` on every option — colour alone says nothing to VoiceOver — and
    an in-place repaint (`_applyBugSheetDOM`, `qpTileSyncDom`) must set it too.
    A new LOGGING action joins `FOCUS_LOG_ACTIONS` (feedback.js) or VoiceOver is
    left on a button a scanner can press. Never call `.focus()` on a text field
    from a redraw (keyboard). The decision runs in render()'s tail BEFORE
    `focusAssetForScan()`, so paired scanner mode still wins.

25. **The app reloads itself at ONE moment only (V124).** `updateSafeMoment()`
    (boot.js) is the definition: an update waiting, the page showing, the Jobs
    list, no New job typed in, no tour, no not-saved sheet, no search, no cloud
    select / delete / search, no push in flight, no sheet or backdrop in the
    DOM, no text box / textarea / select holding the cursor, untouched for
    `UPDATE_IDLE_MS`. ⚠ Anything new that can be OPEN or TYPED on the Jobs list
    must be added there AND to harness 62c's blocker list, or the app can reload
    under it. Everywhere else the banner, and the engineer taps Refresh (v61.2:
    the worker never skips waiting at install — 62e). A found update must never
    `render()` under a sheet or the cursor (`updateRepaint`, rule 3).
    V126: a worker taking over (`controllerchange`) reloads only a page that
    LOADED under a worker or ASKED for the update (`updateShouldReload`). A first
    visit is never reloaded by sw.js's `clients.claim()`; keep the claim (it is
    what makes a first visit work offline at once). Harness 64.

26. **The plan gate (V127).** Anything that STARTS a job, LOGS a test or MAKES a
    certificate asks `planGate()` (plan.js) first, as its first statement:
    `if (typeof planGate === 'function' && !planGate()) return;`. Today:
    session.js createSession, passClicked, failClicked, saveItem (the backstop),
    copyLastResult, repeatLastResult, moveItemsToNewJob, openDupJob;
    multipick.js multiPickFire, qpTileFire; report.js produceReport,
    reopenReportPreview; dispatch.js `new-session` (before the form). A new door
    in needs the line AND a 65b try, or a locked account walks straight through.
    ⚠ Never gate the engineer's own records: opening, deleting, Export
    everything (exportall.js builds certificates already made with
    `buildReportDoc` directly — keep it that way), backup, CSV, sync. plan.js
    fails OPEN everywhere (missing file, bad record, unknown plan = no lock).
    Harness 65. V143: `planLocked()` = locked OR held (`unchecked`, 4A: no plan
    read for PLAN_CHECK_DAYS) — the same doors, sheet "Plan check needed" (82b).

28. **The server's line (V143).** supabase/v143-enforcement.sql `can_upload()`
    refuses a business's uploads 14 days after its plan ended = PLAN_GRACE_DAYS
    (config.js) + 7 days' catch-up. ⚠ Change one, change both (82g checks the
    sum). The refusal says `patgo_plan_locked` (errcode 42501); sync.js
    `_syncIsPlanRefusal` keys on that word. A NEW UPLOAD PATH: its table needs
    `plan_guard` (or a storage policy calling `can_upload_files()` — a policy may
    not call a function closed to `authenticated`, or EVERY upload is refused),
    and its errors must reach `_syncNotePlanRefusal`.

27. **The stale-phone check (V128).** A phone learns of a delete made elsewhere
    only from its marker (`deleted = true` row). The server's clean-up job may
    clear markers older than `SYNC_MARKER_DAYS` (config.js) — never younger; the
    phone lists a table's ids in full when it has not seen it whole for
    `SYNC_STALE_DAYS` (keep it well below). Known-in-cloud and absent = deleted,
    fed to the pulls as a marker would be. ⚠ A NEW UPLOAD PATH (any upsert) must
    call `_syncNoteUploaded(table, ids)`, or a remembered check (one hour) can
    remove what was just sent back. ⚠ A NEW DELETABLE RECORD KIND goes in
    `_SYNC_DELETABLE_KINDS`. ⚠ A run while due always READS first (`reads`),
    whatever triggered it. Snapshot copy first (snapshots.js
    `snapshotBeforeCloudCheck`); no copy → ask. Harness 66.

29. **One owner per phone (V145).** `OWNER_KEY` (config.js) = the account the
    phone's jobs and setup belong to. Sync runs ONLY as the owner: cloud.js
    `cloudOwnerAllows` is checked by sync.js `syncActive` (no trigger fires) and
    by `_syncRun` against the LIVE session (the account a write is filed under).
    Every sign-in lands through `_cloudSignedIn` → `_cloudOwnerLanding`: no
    owner → the sync record's account (`_cloudOwnerFromSyncRecord`, V158), else
    adopted (8A) — V158: not while ownership is uncertain (`_cloudOwnerUncertain`:
    V152 kept a copy of an unreadable owner / sync record) with jobs on the phone,
    and not when the owner can't be SAVED with jobs (memory alone can't protect
    the next start); `cloudOwnerSet` holds the owner in memory BEFORE saving and
    `_cloudOwnerRetry` saves it later (cloudOwnerAllows, sign-out); another
    account → asked to take over if
    `syncOwnerPending(owner)` is 0 (2A, `state.cloud.handover`), else signed
    straight out (1A). ⚠ A NEW THING THAT SYNCS must be counted in sync.js
    `syncOwnerPending`, or a takeover can wipe it unsent (84b). ⚠ A NEW STORAGE
    KEY: `RESET_KEY_PLAN` (rule 17) AND, if it is this phone's own preference
    (doesn't sync), `RESET_HANDOVER_KEEP` — everything else of ours goes at a
    takeover. Harness 84, 97 (V158).

30. **A job's business (V149).** A job may carry `businessId` (business.js:
    "For:" on New job, only for someone in 2+ businesses). sync.js sends it as
    the row's `org_id` on upload (`_syncJobBusiness` — well-formed uuids only);
    the DATABASE keeps it on the FIRST insert only, and only for a member
    (supabase/v149-business-per-job.sql `org_stamp`), so no business = the
    default, as before. ⚠ ANYTHING THAT MAKES A JOB FROM A JOB (split,
    duplicate, a future import-into) copies `businessId`; ANYTHING THAT MOVES
    ITEMS BETWEEN JOBS compares session.js `moveToSameBusiness` (business.js
    `jobBusinessKey`: the default and "none" are one key) — at the pick AND at
    the moment of moving. Changing a job's business is V150's recorded,
    approved move — never an upload. Records and photo rows NEVER name a
    business (harness 50d). Harness 88.
    V150: the CLOUD'S COLUMN IS THE TRUTH. The move is rpc `move_job` (the only
    thing that changes org_id after insert — supabase/v150-business-move.sql);
    the pull lists each job's `org:org_id` and business.js
    `businessReconcileJobs` rewrites `businessId` in place (held jobs skipped).
    ⚠ businessId changes IN PLACE on jobs that aren't open — storage.js
    `_sessionSig` carries it, or the saved copy is reused and the change is
    lost on reload (found building V150). Harness 89.

31. **Unreadable saved data is never "nothing stored" (V152).** storage.js
    `storeGuardBoot()` runs in boot.js AFTER the integrity check and
    `resetRunPending()`, BEFORE `load()`: every stored value that exists but
    can't be read is copied byte for byte to `UNREADABLE_PREFIX + key`, read
    back, compared, and only then moved off its key; can't be done safely →
    nothing changed, boot's failed-load path with its own stop screen. `load()`
    also refuses unreadable jobs by itself (the backstop). ⚠ A NEW STORAGE KEY
    joins storage.js `STORE_JSON` (with its shape) or `STORE_TEXT` — harness 91a
    fails it otherwise, as 43a does for reset.js. ⚠ A JSON key's shape must be
    what its WRITER writes — a wrong shape sets good data aside on every start.
    Readers still default garbage as before; they just never see it now.
    Copies: Reset 'work' sweeps the prefix (reset.js), the higher levels and a
    takeover by the 'pat:' sweep; never backed up. Harness 91.

32. **Stored values reach the page only through escapeHTML; ids are checked on
    the way in (V154, audit finding 3).** Anything saved — a backup file or the
    cloud can carry it — goes into markup as `${escapeHTML(x)}`, attributes and
    text alike; formatDate()/capitalise() hand garbage back as is, so escape
    their result. ⚠ harness 93a (harness/markup-scan.js) fails any ${…} in markup
    that puts a record's field in raw; a genuine non-stored exception goes in
    93a's ALLOWED list with why. It can't see a field copied to a local first —
    escape at the point of insertion anyway.
    Ids: utils.js `safeId` / `jobIdsSafe` (letters, digits, `_`, `-`, ≤80; not
    the three Object names; a whole number ok; an item may have no id). A backup
    FILE with one fails → refused whole (backup.js, 2A); a cloud row → never
    brought down, noted in `st.bad` for the Sync page (sync.js pull, 3A) and
    refused by `_syncValidDoc` on every other way in; a job on the phone → kept,
    shown escaped, left out of `_syncSessions()` like an example job (never sent,
    its delete neither, 5A). Logo / signature: `safePicture` in
    `normaliseReportSettings` (storage.js) — the one path load, restore, setup
    and the cloud all take. ⚠ The patterns are ALSO the database's
    (supabase/v154-safe-ids.sql, schema.sql — CHECK constraints on sessions and
    records, 4A): change one, change both (harness 93f).

---

## Load order (index.html) — 38 first-party files

`config` → `data` → `state` → `utils` → `icons` → `storage` → `clients` → `instruments` → `sqp`
→ `multipick` → `feedback` → `bugreport` → `photos` → `csv` → `backup`
→ `snapshots` → `reset` → `session` → `settings-actions` → `setup` → `tour` → `onboarding` → `report`
→ `pdfpreview` → `exportall` → `render-core` → `render-review` → `render-settings` → `render-help`
→ `cloud` → `sync` → `plan` → `business` → `drift` → `places` → … → `also` → `tidy` (V189) → `retests` (V190) → `office` (V192) → `today` (V193) → `scanner` → `events` → `dispatch` → `boot`

⚠ `data` → `state` is the one adjacency in this chain that is NOT a readability
choice. `state.js` seeds `itemTypes`/`failReasons` from `DEFAULT_ITEM_TYPES` /
`DEFAULT_FAIL_REASONS` in its top-level initialiser, which runs at load, so
`data.js` must precede it. Harness 09h/09i, mutation M61.

`sw.js` ASSETS lists **41** `.js` entries: these 38 plus 3 lazy-loaded vendored
files (precached, not `<script>` tags): the jsPDF pair (report.js injects them)
and `supabase.umd.js` (cloud.js injects it, v79).
PDF.js is vendored but **not** precached (pdfpreview.js fetches it lazily).
V140: `signin-done.html` (no script tag, not in ASSETS — only ever opened online,
in the Google window; the SW caches it as it goes like any GET). See cloud.js.
V142: `billing-done.html` — the same, for Stripe's window (`?result=paid|cancelled|portal`
→ postMessage + BroadcastChannel `patgo-billing-return`, own origin). See plan.js.

`boot.js` runs on load and must be last. Every other position is a readability
choice, not a correctness constraint — cross-file calls resolve at call time, and
identifiers from later files (e.g. `uid`) are `typeof`-guarded where used early.

**Adding a file:** update `index.html` `<script>` chain AND `sw.js` ASSETS, and
upload the new file to GitHub **before** either of them. Also add ONE probe for
it to `bootIntegrityOK()` (boot.js) — without a probe, a file referenced but
never uploaded fails silently until a user taps something.
⚠ v71: the probe goes in `requiredFns` for a file with functions, but a
DATA-ONLY file needs a CONSTANT probe instead — top-level `const` never attaches
to `window`, so the `requiredFns` loop cannot see it whatever name you use.
Harness 09e/09f/09k/09l and mutations M54/M55/M64/M65 hold all of this.
⚠ EXCEPT an optional subsystem (rule 6): `photos.js`, `scanner.js`,
`bugreport.js`, `cloud.js`, `sync.js`, `snapshots.js` (V105), `reset.js` (V106), `exportall.js` (V125), `plan.js` (V127), `business.js` (V149), `drift.js` (V174), `places.js` (V176), `kit.js` (V177), `words.js` (V178), `rules.js` (V179), `testers.js` (V203), `simple.js` (V181), `sign.js` (V182), `combine.js` (V183), `certlook.js` (V204), `certs.js` (V184), `assign.js` (V185), `also.js` (V187), `tidy.js` (V189), `retests.js` (V190), `office.js` (V192), `today.js` (V193), `people.js` (V198), `history.js` (V202) are deliberately NOT probed — a probe would make a
missing optional file block boot, which is the opposite of the rule.

---

## Not shipped

### harness/ — the committed test harness
Stub layer, load-order runner, fixtures, standing assertions, mutation runner.
NOT in `index.html`, NOT in `sw.js` ASSETS — test 01c fails if either changes.
**Touch to:** validate a release (`node harness/run.js`, `node harness/mutate.js`),
or add this release's assertions and mutations. Never delete from `tests/`.
**Coupling:** derives load order from `index.html`; source-guards `report.js`,
`csv.js` and the flat-field writers (rule 7); asserts rules 1, 8, 9, 11, 14, 15, 16, 18.
V154: `markup-scan.js` — finds every ${…} in a markup template that puts a
stored field in raw (group 93a, rule 32). Not a test file; required by 93.
⚠ v77: the stub's `dispatchEvent` now fires `on<type>` PROPERTY handlers as well
as `addEventListener` registrations, the way a real element does. Without it a
property-bound handler could only be tested by hand-calling it — the V67
"listener never bound" blind spot. Do not narrow it back.
⚠ Two mutations are anchored on text that ROLLS every release and abort silently
if not re-pointed: **M66** (`APP_VERSION` in config.js) and **M82** (the oldest
About changelog entry). (M772, the cache key, is anchored on the stable
`'pat-v` prefix since V110 and never needs it.) Re-point both as part of the release, and treat a non-zero
abort count as a failed run — an aborted mutation is not a caught one.
⚠ V95: pull fixtures date their jobs with `RECENT_DATE` (fixture.js). V93's
30-day window makes a fixed date a time bomb — group 17 went red on 2 Oct with
no code change. Fixed OLD dates stay only where a test means an old job.
⚠ v88: the fake IndexedDB now completes a transaction AFTER its requests and
filters index lookups by key. Before V88 every photo READ in the harness came
back empty — no test had ever read a photo back. Do not revert either.
⚠ V105: the fake IndexedDB keeps ONE namespace of store names across every
database (so `snapshots` must never share a store name with `photos`), and a
database opens asynchronously at boot — a test that seeds the snapshot store
must `await snapshotsLoad()` first or the upgrade replaces what it seeded (42).
⚠ V106: the fake IndexedDB records deleted database NAMES (`indexedDB._deleted`)
and the fake `location.reload()` counts calls (`location._reloads`). Its
`clear()` lands at once where a real one lands on completion — a test asking
"was the clear FINISHED before X" must defer it itself (43e, M724).
⚠ V105: every restore applies AFTER the safety copy is kept (an async step), so
a restore test awaits a tick after confirming (03f/03f2/03i, 41f).
⚠ V105: a test restores a FILE with `await restoreFile(app, file)` (fixture.js),
which waits for the read to finish (a new sheet on screen, max 2 s). Never a fixed
`tick(5)`: the stub awaits a real Blob read, and under load 5 ms flaked 03f and let
03h pass vacuously.
⚠ V107: group 44's fake applies a PATCH (supabase-js `update`) to the rows its
filters match and answers its `select`; the older fakes (16–43) still answer a
PATCH with 204 and change nothing — a test of an UPDATE must use 44's.
⚠ V108: group 45's fake (44's, extended) answers `doc_bytes` (the JSON's byte
length) and the view's `b`, and `srv.noV108` answers "column does not exist".
⚠ V109: group 46 copies 45's helpers and taps the cloud tab's DRAWN button
(`tapRendered` reads its data-action from the markup). 46d keeps only the
setupLongPress check since V110.
⚠ V110: release pins live in the newest group (47f). `sheets.js` = the sheet
finder (a small JS scanner: which template a sheet sits in, where a statement
ends — it follows `${var}` and top-level helper calls into the body). Keys are
`file · aria-label`, or `file · fn()` for a templated label (+ ` #2`).
`sheet-register.js` = the sheets with no scroller and why. Groups 47a–47e.
⚠ V111: release pins live in 48f. Group 48 copies 45's helpers with the fake
keyed on (user_id, id) like the real primary key, and NO rules applied — it
returns every account's rows, the widest read V113 allows (an Owner). A test of
"only my rows" seeds a second account's rows (`MATE`) where an unfiltered read
would take them. 48a's chain reader (`readChain`) skips comments between links.
⚠ V112: release pins live in 49k. Group 49 "paints" a page: render() (real
wiring), then fills the registered inputs with what the browser would show (the
stub does not parse value=/checked=), then `unsavedAfterRender()`; 49b proves
render() takes the read itself. The guard's question is found as the body child
with aria-label "Save your changes?" (choice-sheet ids linger in the registry).
⚠ V113: Group 50 reads the SQL files' TEXT; the rules themselves are proved by
the SQL files' own checks and isolation-test.sql. (50e and 49k retired at V114.)
⚠ V114: Group 51 draws every Settings page (one job, retest reminders on) and reads
its visible text; 51e allows "session" only in the screen names listed in NAMED.
M836 and M772 are anchored on stable prefixes — only M66/M82 need re-pointing
(and M846, re-aimed at each welcome's first line).
⚠ V117: release pins live in 54e (53d retired; 52h keeps only icons.js load/probe). Group 52
compares against the app's OWN `icon(name)` output (`app.fn('icon')('camera')`),
never a pasted SVG — so the expected text follows icons.js. 52c draws every view
and Settings page and fails on any old glyph; it proves itself by swapping in an
emoji-drawing icon() (`app.run`). 52g retired V116. load.js bridges ICON_PATHS.
⚠ V108 harness amendment — mutate.js speed-ups: a mutation's own test file (named
in its `why`, e.g. "(45a)") runs alone first, trusted only if it passed alone on
unmutated code; otherwise the full suite runs with PATGO_BAIL=1 (run.js stops after
the first failing FILE, never reorders). `--full` = the old behaviour (every failing
group listed). Guarded by 01i, M761–M763.
⚠ V110: every mutation's `why` names the test group that catches it ("(47b)") —
01j fails on a group that does not exist, 01k on any mutation without one (all
783 had one proved at V110 — the old 376 by running the named file alone with
the break in place). Every mutation's `from` is unique in its file (the 11
repeats were re-anchored in V110).
⚠ V130 DEFENCE 3: the runner aborts a mutation whose `from` occurs anything but
exactly once (`anchorCount`, mutate.js), and 01l checks every anchor the same
way in the normal run — no hand scan. Under a mutation run 01l counts on the
CLEAN tree (`PATGO_PRISTINE`, set by the runner), never the mutated copy. A
mutation that targets harness/mutate.js itself must start its `from` with
"\n" (the definition's own text would otherwise be a second copy). 01m, M1177–M1179.
See `harness/README.md`.

---
⚠ V125: the stub environment hands the vm the HOST's `Date`, so a test that
replaces `Date.now` changes it for every later group — group 08 now puts it back
(try/finally). stubs.js gained `TextEncoder`/`TextDecoder`, and `StubBlob.size`
counts bytes for byte parts.

## Files

### config.js (~830 ln) — constants & factories
All `*_KEY` localStorage names, `APP_VERSION`, `WELCOME_VERSION`/`WELCOME_KEY`,
tuning constants, caps, timeouts, feature-flag keys, `REPORT_COLOR_THEMES`,
`makeDefaultReportSettings()`, `makeStarterReportTemplates()`,
`makeEmptyBugDraft()`, `makeEmptyArchivedStats()`, `reportPhotoTierFor()`.
**Touch to:** add a storage key, change a tuning number, bump the version, roll a
welcome. To change a default LIST, go to data.js.
**Coupling:** ⚠ `makeEmptyBugDraft()` must live here, not bugreport.js —
`state.js` seeds from it at load time, long before bugreport.js parses.
⚠ v71: config.js loads BEFORE data.js, so nothing at this file's top level may
read a data.js name. Inside a function body is fine and is what
`makeEmptyBugDraft()` does. Harness 09j, mutation M66.
⚠ v74: `SCAN_GAP_PRESETS` values are the ONLY way to retune scanning for an
existing fleet. `saveSettings()` writes `SCAN_SPEED_KEY` on every settings save,
so every phone holds an explicit preset name and never reads
`SCAN_SPEED_DEFAULT` again — changing a DEFAULT reaches nobody but a fresh
install. Applies to any tuning value with a stored counterpart. Mutation M85.
V141: `PRIVACY_URL` — the privacy policy's address. The policy itself is on the
WEBSITE (patgo.co.uk, DreamHost), not in this repo. Drawn only by render-help.js
(About → Privacy); 80b fails if any other app file writes the address out.
V148: `REQUIRE_ACCOUNT` is per environment (`{ prod: true, test: false }`) — read only by
cloud.js `cloudWallOn`; `WALL_TEST_KEY` (?wall, per phone; reset.js 'account', kept by a
takeover). Flipping the product on needs nothing here: its Pro keys in `CLOUD_PROJECTS.prod`.
Rules 8, 9, 10 above all originate here.

### data.js (~440 ln) — static tables and lists
Split out of config.js in V71, byte identical. Built-in defaults
(`DEFAULT_ITEM_TYPES`, `DEFAULT_FAIL_REASONS`, `DEFAULT_DESCRIPTIONS`,
`DEFAULT_CSV_COLUMNS`), the v53 reading-field tables and fail-reason tags, the
V104 readings-check limits (`READING_LIMITS`, `READING_EARTH_LIMIT_*`),
`SETTINGS_CATEGORIES` + `SETTINGS_PAGE_META` (single source of truth for the
Settings hub, sub-lists, search aliases and back-nav), `SETUP_SECTIONS`, the
bug-report option lists, `PATGO_FOOTER_LOGO`, `CSA_RESISTANCE`/`CALC_LENGTHS`.
**Touch to:** change a default list, add a Settings page, retag a fail reason,
edit the calculator tables.
⚠ v85: `catCloud` holds the three cloud pages. Its visibility
and searchability are filtered in **render-settings.js**
(`settingsCategoryVisible` / `settingsPageSearchable`), its lock in **cloud.js**.
⚠ V96: groups and titles redone; view ids and category ids UNCHANGED (deep links,
SYNC_GENERAL_VIEWS, SYNC_NO_REPAINT_VIEWS untouched). Hub order is NOT the array
order: `settingsCategoriesInOrder` (render-settings.js) puts catCloud last while
locked. A page meta may carry `action` (row opens through that ACTIONS entry —
photoManager `pm-open`, jobManager `jm-open`, V108 cloudStorage `cs-open`); its visibility is
`settingsPageVisible` (render-settings.js). 33b: every SETTINGS_PAGE_META key must
sit in exactly one group. A renamed page also needs its `renderSettingsSubHeader`
title changed and the old name kept in `aliases`.
**Coupling:** ⚠ must load immediately after config.js and BEFORE state.js — see
the load-order note above. Contains NO functions, deliberately, which is why its
boot probe is a constant. Nothing here touches storage or the DOM.

### state.js (~430 ln) — the global `state` object
The single `let state = {…}` runtime shape. Persisted fields, UI transients,
in-memory caches and mirrors.
**Touch to:** add a runtime state field.
**Coupling:** transient sheet flags are cleared by `setView` and
`loadFormForCursor` (session.js) — a new transient needs adding there or it
survives navigation. Derived mirrors (`photoIndex`, `photoBytes`, the instrument
flat fields) are never saved, backed up or validated. Rule 7 applies.

### icons.js (~120 ln) — line icons — NEW V115
`ICON_PATHS` (Lucide SVG children, only those used) and `icon(name, cls)`.
Lucide ISC notice in its header; full notices in THIRD-PARTY-LICENSES.txt.
**Touch to:** add or swap an icon (rule 20).
**Coupling:** none at call time (V116: Classic emoji switch 14B retired; V130
removed its key name, load()'s delete and the reset row — named nowhere, 53b).
Probed in boot.js (`'icon'`). Sizes and colours per context in styles.css (`@@ icons`).

### utils.js (~265 ln) — pure helpers, no state access
Formatting, escaping, colour, asset-number splitting/padding, boundary validators for item readings, `newId()`. V104: the readings
check's pure half — read the typed shorthand, the limit for a reading + class,
"definitely outside?", the earth-ceiling normaliser (used by storage, backup,
sync, dispatch, settings).
**Touch to:** add a stateless helper.
⚠ v78: `newId()` (crypto.randomUUID, uid()-shaped fallback) is the ONLY way a
NEW record gets an id. Minting sites: clients.js ×5, session.js ×5 (session,
items ×3, preset), storage.js ×2 (seeded presets), photos.js, instruments.js.
`uid()` (session.js) still exists and still works — which is exactly why a
revert to it is invisible. Ids already stored are never rewritten.
**Coupling:** none by design — nothing here reads `state`.
⚠ V154: `safeId` / `jobIdsSafe` / `safePicture` (+ `SAFE_ID_RE`, `SAFE_PICTURE_RE`)
— rule 32. Callers: backup.js (restore), sync.js (`_syncSessions`, pull,
`_syncValidDoc`, tombstone push), storage.js `normaliseReportSettings`. Same
patterns as supabase/v154-safe-ids.sql.
⚠ v75: `focusInSheet()` is the ONE way anything inside a bottom sheet takes
focus (`preventScroll`, try/catch fallback to bare `focus()`). Callers:
feedback.js ×2, dispatch.js (`fail-other-input`), settings-actions.js ×2.
NOT for fields outside a sheet — dispatch.js's `f-notes` is on the entry screen
and deliberately keeps a plain `focus()`. scanner.js keeps its own v67 guard.
⚠ `titleCase()` is NOT display-only: it runs on locations and item types at save
time, so its output reaches certificates and CSV exports.
⚠ v69: `repairApostropheCase()` is titleCase's INVERSE and the only function in
the app that lowercases a user-typed letter. It is guarded on the preceding word
not being all-caps (`BOB'S` is deliberate, `Bob'S` is the bug) and on a
single-letter suffix (`O'Brien` untouched). Callers: storage.js repair pass only.
⚠⚠ **THERE IS MORE THAN ONE APOSTROPHE CHARACTER.** iOS smart punctuation types
U+2019 (’), NOT U+0027 ('). v68 matched only U+0027 and was therefore broken on
every phone while passing every test — because test files are ASCII source.
titleCase() in utils.js accepts three (U+0027, U+2019, U+02BC).
Any test touching apostrophes MUST assert against U+2019, not a bare `'`.
Harness 06e2 loops all three; mutations M40/M41. Fixed v68.1.
⚠ V87: `fileSafe()` + `fileDateUK()` build EVERY file name the app writes
(report.js, csv.js `csvFilename`, backup.js, photos.js, setup.js) — spaces, not
underscores; DD-MM-YYYY. `retestMonthLabel()` / `monthIndexAfter()` /
`formatMonthIndex()` are the ONE retest-by-month arithmetic (session.js,
report.js, render-review.js). UK-only app: any locale date format names 'en-GB'
(harness 24b sweeps every first-party file).

### storage.js (~770 ln) — persistence boundary
The key-shortening codec (`SESSION_KEY_MAP`, `ITEM_KEY_MAP`), `load`/`save` and
the per-area save paths, the shared boundary validators
(`normaliseReportSettings`, `normaliseArchivedStats`), storage stats.
**Touch to:** change how data is stored, loaded or migrated.
**⚠ Data-integrity zone — backup round-trip after every edit.**
⚠ v78: the TOMBSTONE LEDGER (`state.tombstones`, TOMBSTONES_KEY) lives here —
`normaliseTombstones` / `parseTombstones` / `purgeTombstones` / `recordTombstone`,
plus TOMBSTONE_KINDS. Deleted records are kept OUT of state entirely (no
`deleted` flag on any record), so NO read path filters them — that is the design
and 14g fails if a flag ever appears. `recordTombstone()` does NOT save, and is
always called BEFORE the removal (cross-cutting rule 5). Callers: clients.js ×4
(deleteClient + its site cascade, deleteSite, resolveAssignMerge), session.js ×2
(deleteSession, deletePreset), instruments.js ×1 (deleteInstrument, v83),
settings-actions.js ×1 (deleteReportTemplate, v84). Prune deliberately does NOT record — decision C,
settled V80: clearing is local, the cloud keeps the job (sync.js remembers the
id in SYNC_PRUNED_KEY instead). sync.js READS the ledger (every synced kind).
⚠ v80: `saveSessions()` carries the ONE sync line (`syncNoteSave`, guarded and
wrapped). Every session save passes through it — keep it cheap.
⚠⚠ v69: `_encodedSessionCache` reuses a session's encoding when the items ARRAY
REFERENCE and `_sessionSig()` are unchanged — and the sig covers item COUNT, not
item CONTENTS. Anything that edits strings INSIDE existing item objects must call
`_invalidateSessionEncoding(sess)` or the stale encoding is written back and the
edit silently un-happens on reload. Only bites NON-ACTIVE sessions (the active
one always re-encodes fresh), which is why it is easy to miss in a test.
⚠ v83: `_sessionSig()` now includes `instrumentId` and the PRESENCE of
`instrumentSnapshot`. Without it, deleteInstrument's in-place freeze never reached
disk for non-active jobs (bug present v66–V82; 19a, M226). Any NEW session-level
field written in place on non-active jobs must join the sig.
⚠ v69 (D5): `runApostropheRepair()` / `apostropheRepairUndoCount()` /
`undoApostropheRepair()` — one-time rewrite of stored locations, item types and
preset entries, latched on `REPAIR_DONE_KEY`, undo diff in `REPAIR_UNDO_KEY`.
Called from boot.js after `load()`, before the first `render()`.
**Coupling:** ⚠ ordering inside `load()`/`save()` matters and is harness-asserted
— `loadInstruments()` runs **after** the legacy tester keys (migration source);
`saveInstruments()` runs **before** writing them (a prune re-syncs the mirror).
Unlisted fields pass through the codec untouched, which is why additive fields
need no map entry. Rules 9 and 10 live here.
⚠ V87 (4A): a refused write is CAUGHT, not thrown. `saveSessions()`,
`saveSettings()` (guard around `_saveSettingsWrites()`), `saveSqpHistory()`,
`saveDescriptions()` → `_noteSaveFailure()` sets `state.saveFailure`; render-core's
`renderSaveFailSheet()` shows it. Only a successful `saveSessions()` clears it
(`_noteSaveOk`). The ~40 other direct writes are caught by dispatch.js's action
catch via `_isQuotaError()`. A new saver on the logging hot path must be guarded
the same way (24e found saveSqpHistory). Also here: `checkStorageProtection()`
(S12, paints #storage-protect IN PLACE, never render) and
`storageBannerDue()`/`dismissStorageBanner()` (S13, STORAGE_BANNER_KEY).
⚠ V152: the UNREADABLE-DATA GUARD lives here (rule 31) — `STORE_JSON` /
`STORE_TEXT` / `STORE_OTHER` classify every key; `storeReadValue`,
`storeUnreadableKeys`, `storeGuardBoot`, and the kept-copy helpers the Jobs banner
(render-core `renderUnreadableBanner`), the Backup page (render-settings) and
dispatch (`unreadable-*`) use. `parseStoredSessions()` stays tolerant on
purpose; `load()` checks the value with `storeReadValue` first.
⚠ v84: `saveReportSettings()` / `saveReportTemplates()` arm the sync trigger;
`saveSettings()` writes report settings through the plain `_writeReportSettings()`
so it never does (sync.js calls it after a pull). `reportSettings.certSetAt` =
when the counter was last typed by hand ('' never).

### clients.js (~517 ln) — clients & sites
⚠ V200 (R106): **does a job need a certificate?** One rule, `certNeedFinder()` here: the job's own `certNeed`, else its site's, else its client's, else yes.
Ask it, never `certNo` / `locked` alone; make ONE finder for a whole list. `none` = 'said' or 'off' (PDF reports off: say "Locked", not "No certificate needed").
The words: settings-actions.js `jobCertWords` (cards), office.js `officeStatus` (table), both reading a row's `noCert`. ⚠ supabase `today_counts` (v200 file) repeats the rule in SQL: change both.
Set by: the client / site sheets (`placeCertFormHTML`, x in the short names), Job settings (render-review.js `renderJobCertNeedHTML` → session.js `saveSessionEdits`), the look (`cloudLookNeedTap` → sync.js `syncCertNeed` → `cert_need`).
`certNeedBy` {at, name, role} is written only by the cloud; the holder's own change removes it. Harness 146.
CRUD, lookups, the site snapshot compose/split used by CSV, assign/move flows.
Orphan sites (empty clientId) are legal. The person's OWN list only — a business's shared
list is places.js. ⚠ V176: a job being made gets its client / site links from `jobPlaceRefs(businessId,
client, site)` — never call ensureClient / ensureSite / ensureOrphanSite for a job directly, or a
business's place lands in someone's own list. `siteForSession` may answer a SHARED site (`.shared` = the
business's id): save its notes with placesSetNotes, never setSiteNotes.
V189: `withPlaceLinks` (aka / apart, ABSENT when empty) and `placeNameKey` (as the database's _place_key); find*ByName match
by that key and by aka (`placeFindNamed`) — so a merged-away name never comes back via ensure* (New job, Rebuild, CSV). tidy.js merges.
**Touch to:** change how clients/sites are stored or managed.
**Coupling:** `load()`/`save()` in storage.js call in. `splitSiteSnapshot` is
csv.js's dependency. Delete/rename confirms route through feedback.js sheets.
V98: site notes — `normaliseSiteNotes`/`withSiteNotes` are the ONE normaliser
(load, the site sheet, the Overview sheet, backup.js restore, sync.js
`_syncRecordDoc`). ⚠ The `notes` key is ABSENT when empty — never `notes: ''`
(sync rule 36; harness 35a/35b). `siteForSession` (link, then the site text) and
`siteForNames` (read-only, as startSession resolves) are read by render-review.js
(Overview card), render-core.js (New Job form), dispatch.js and session.js
(`saveSessionEdits` re-links `siteId`). report.js and csv.js must never read notes
(35k).
V188: contacts, Regular, period — `cleanContact` / `withPlaceDetails` are the ONE cleaner (load, both sheets,
backup.js restore, sync.js `_syncRecordDoc`, places.js rows), matched to the SQL's `_place_contact`; limits in
config.js CONTACT_*_MAX. Keys ABSENT when empty (contactName/Phone/Email; site `regular: true`, `every` only with it).
`placeDetailsFormHTML` is the ONE form, used by render-settings.js and places.js; `placeDetailSet` writes the open
sheet's draft (`det`: clientDialog / siteDialog / places dialog) — never a render (the sheets scroll). Harness 133.

### instruments.js (~665 ln) — test instruments & calibration
The instrument list, which is active, and **which instrument a given job's
certificate names**. Owns the three-tier resolution (`instrumentForSession`:
stamped id → frozen snapshot → active), calibration status, the mirror sync
helpers, CRUD, and its own settings/editor markup.
**Touch to:** anything about instruments, calibration status, or which instrument
a certificate names.
**Coupling:** ⚠ Rule 7. `report.js`, `csv.js` and the UI must all resolve through
`instrumentForSession()`. `deleteInstrument()` freezes `session.instrumentSnapshot`
onto referencing sessions **before** removing (rule 5), through
`freezeInstrumentOntoJobs()` — v83: **sync.js** calls the same helper for a remote
delete; never give either path its own copy. v83: `deleteInstrument()` records an
`instrument` tombstone. `INSTRUMENTS_MAX` is the Add button's cap only; load and
restore cap at `INSTRUMENTS_STORED_MAX` (config.js, decision 4A).
`restoreInstrumentsFromBackup()` is shared by backup.js and setup.js and depends
on the caller having restored the flat fields first.
Renders its own screens here rather than in render-settings — deliberate, and the
editor screen is intentionally absent from `SETTINGS_CATEGORIES`.

V170 (6A): `testerFreeze` copies the tester into `sess.tester` at every lock (session.js
`lockFromReopenWarning` and `saveSessionEdits` — after the stamp — and business.js `_bizDepSettle`);
`testerFreezeLocked` at boot (boot.js, after the apostrophe repair). `instrumentForSession` reads
`sess.tester` first while locked. ⚠ storage.js `_sessionSig` carries `tester.at` (it is rewritten).

### sqp.js (~286 ln) — Smart Quick Pick
Location→item-type learning, scoring, ordering, history persistence.
**Touch to:** change how the quick-pick row adapts to location.
**Coupling:** tuning constants in config.js. Toasts via feedback.js; confirms in
dispatch.js. ⚠ v86: `clearSqpHistory`/`rebuildSqpHistory` stamp `SQP_RESET_KEY`
(`markSqpReset`) — sync.js lets a later reset beat the merged counts.
v94: `unrecordSqpUsage` is `recordSqpUsage`'s reverse — called only by Undo
(session.js `undoLastLog`).

### multipick.js (~290 ln) — Multi Pick + its Quick Pick tiles (v94)
Slot config, the batch-log fire path, settings save. v94: a multi-pick's `qp`
(1|2|3) puts it on the Quick Pick grid as a tile — `qpTiles`, `qpTileSelect`,
`qpTileClear`, `qpTileFire` (PASS with a tile), `mpQpPicked` (settings clash).
**Touch to:** change the multi-pick sheet, its settings, or the tiles.
**Coupling (v94):** the tile is drawn by **render-core.js** `renderEntry` (types
sliced to 9 − tiles; CSS places tiles on row 3); selected in `state.form.qpTile`,
which `loadFormForCursor` does not rebuild (so it clears like the item type);
cleared by **dispatch.js** `quick-pick` and **events.js** f-type input / type
suggestion; **session.js** `passClicked` branches to `qpTileFire` BEFORE
`validateBeforeSave`; `failClicked` refuses. `qp` must survive the
normaliser here AND **sync.js** `_syncGeneralNormalise` / `_syncApplyGeneral` /
`_syncGeneralDiffs` (13A). Every batch path calls `noteLastLog` (Undo).
**Coupling:** computes asset numbers via `nextAssetNo()` and clears the scan
carry-forward flags before `loadFormForCursor()` (rule 4). Stamps `ts`
unconditionally since v77 — see the session.js entry.
**⚠ Not the same feature as "Log again ×N"** (session.js): Multi Pick fires a
fixed MIXED list of types as passes; ×N repeats ONE item, whatever its result.

### feedback.js (~715 ln) — screen-reader announcer, focus after a redraw, toast, dialogs, haptic / flash / sound
`announce` (V120, rule 21), the V123 focus pass (rule 24: `focusNoteTap`,
`focusBeforeRender`, `focusAfterRender`, `focusSheetOpened/Closed`,
`focusMarkLogged`; V129 `FOCUS_STAND_INS`, `focusStandIn`, `focusControl`), `showToast`, the shared `.bulk-sheet` dialog builders (`openConfirmSheet`,
`openNameSheet`, `openInfoSheet`, v91 `openChoiceSheet` — two or more choices +
Cancel; V145 `noCancel` drops the Cancel when a choice says it), feedback channels.
V147: `showActionToast` — a toast with one button (the renumber's Undo): spoken
via `announce`, NOT aria-hidden (the button must be reachable), own listener on
the button (it lives on <body>, outside #app's delegation); `_toastGone` runs its
`onGone` when it times out or ANY later toast (showToast too) pushes it off.
**Touch to:** change feedback channels, toasts, spoken messages, or the shared dialogs.
**Coupling:** rule 11 — every destructive confirm in the app routes here. No
state, no re-render. Loads before everything that toasts. Rule 21: `announce`
writes `#sr-announcer` (index.html); session.js `loggedAnnouncement` supplies
the line spoken after one item is logged (saveItem, copyLastResult).
V123: called from render-core.js (render top + tail, refreshEntryAfterLog),
dispatch.js (click + change), session.js `noteLastLog`, and the body sheets in
reset.js, report.js, render-review.js, render-help.js, settings-actions.js.

### bugreport.js (~330 ln) — one-tap problem reporting
Global error capture, device diagnostics, the mailto report builder.
**Touch to:** change what's collected, the report format, or the error catcher.
**⚠ THE PRIVACY RULE: diagnostics carry COUNTS AND FLAGS ONLY** — never client
names, sites, asset numbers, locations, item types, notes or cert numbers. Check
any new field against this; the harness asserts it.
**Coupling:** sheet MARKUP is `renderBugSheet()` in render-help.js — moved there
from render-settings.js in v73 (render files own markup); logic is here. Rule 3 applies to the sheet.
`initErrorCapture()` is called once from boot.js (rule 6). Known limit: boot.js
loads last, so a parse-time failure in an earlier file predates these handlers —
covered by the boot integrity guard instead.
v68: captured error TEXT is the one field the privacy rule can't cover by
construction, so `_scrubCustomerData()` redacts known customer strings at
report-build time. ⚠ It FAILS CLOSED — an incomplete term list withholds the
message rather than passing it through. Do not add a raw-text fallback.

### photos.js (~990 ln) — photo evidence store
**The app's only IndexedDB code.** Record store, count index, image processing,
object-URL tracking, the separate photo export/import bundle.
**Touch to:** anything about photo storage, processing, or the photo export file.
**Coupling:** rule 2 — `render()` reads `photoCountForItem()` off the in-memory
index only. Rule 5 — four removal paths in session.js cascade here. Rule 6 —
everything fails soft; nothing here may break the fail flow. `sessionId` is
denormalised onto each record so deleting a job sweeps in one indexed lookup.
Photos are **not** in the JSON backup (separate file) — backup.js carries only an
informational count.
⚠ v88: `state.photoMeta` (photo id → job, item, size, time) is the mirror
**sync.js** reads to upload; `photoMetaReady` gates it (and the prune guard).
Every add/delete must keep BOTH mirrors in step.
⚠ V101: a photo's job (`sessionId` / meta `s`) is the job HOLDING its item —
`photoItemJobs` + `photosSettleJobs` re-label after a move (session.js), after a
pull that changed jobs (sync.js) and at boot (boot.js). A path that moves items
between jobs must end in `photosSettleJobs`, or deleting the old job sweeps them.
⚠ V102: `photosCopyForItems(itemMap, jobId)` (duplicate) writes NEW photos (new
ids, the copy's item + job) in ONE readwrite transaction — reads and puts share
it, so it is all or nothing. The caller (session.js `_dupJobCommit`) makes the
job only after it resolves ok. Mirror/index updated only after `oncomplete`.
⚠ v90: `photosRemoveQuiet(ids, keepPreview)` is also the manager's "Remove from
phone" (known-in-cloud only, caller checks); notes nothing either way.
⚠ v89: cloud-only lookups (`photoCloudOnlyForItem`, `photoCountForItemAll`,
`photoCountsForSession`, `photoCloudOnlyForSession`) read **sync.js**'s
`state.photoCloud`, memoised on `photoMetaV`/`photoCloudV`/ledger — every meta
change must go through `_photoMetaPut`/`_photoMetaDrop` or reassign the object.
Shown only while signed in to `state.photoCloudUser`. Consumers: render-core.js
(jobs list, entry button), render-review.js (chip, strip), session.js (strip,
fail→pass, cap), report.js (4A prompt). `photoAddFromCloud` keeps the cloud id
(never re-uploaded); `photosRemoveQuiet` notes nothing. Engineer deletes (one photo, an
item, fail→pass) call `_photoNoteGone` → ledger kind 'photo' (storage.js
`saveTombstones`) + sync.js `syncNotePhotosGone`. `photosDeleteForSessions`,
`photosDeleteAll`, `photosClearUploaded` NEVER note (V80 C, 5A) — harness 25h/25l,
M363/M368. The wipe action (dispatch.js) branches on `syncActive()`.

### csv.js (~665 ln) — CSV build + import
Cell resolution per column, export/share/copy, import parsing and conflict flow.
V115: the share glyph (SHARE_ICON_SVG) moved to icons.js as `icon('share', 'share-icon')`.
**Touch to:** change CSV columns, export, or import parsing.
**Coupling:** column list from config.js; `splitSiteSnapshot` from clients.js;
instrument columns via `instrumentForSession()` (rule 7, source-guarded in the
harness). Import learns new clients/sites into clients.js.

### backup.js (~530 ln) — backup / restore
`buildBackup`, restore, the export reminder/snooze logic.
**Touch to:** change the JSON backup shape or restore path.
⚠ V105: the restore is ONE routine, `applyBackupData(data, opts)`, used by a
backup file AND a snapshot (snapshots.js) — never write a second.
`opts.markExported` is true for a file, false for a snapshot (a copy on the same
phone is not a backup). Both go through `restoreWithSafetyCopy()`, which keeps a
"before restore" snapshot first and ASKS if that copy is refused (harness 42f,
M688/M689). The apply therefore runs a moment after the confirm, not inside it.
**⚠ Keep old-backup compatibility; bump `backupVersion` only for a genuine
incompatible change (rule 10).**
⚠ v79: NO sign-in data in a backup, ever; restore ignores a V43 `authUser`
block (harness 15d, M134).
⚠ v81: `pat:syncHeld` is NOT in backups (nor is the pull cursor) — it records a
disagreement with a server, not the engineer's work (17o).
⚠ v80: `syncPruned` rides in the backup (via sync.js `syncPrunedList`, omitted
when empty) and is MERGED on restore (`syncPrunedMerge`), never replaced. The
sync fingerprints (SYNC_STATE_KEY) are NEVER in a backup. Harness 16j.
**Coupling:** restores through the SAME validators as `load()`
(`normaliseReportSettings`, `normaliseArchivedStats`, `normaliseItemReadings`,
`normaliseSessionRetest`, `restoreInstrumentsFromBackup`, V100
`normaliseReminders` — session.js) — never write a second validator. V100: the
backup interval comes from `backupReminderDays()` ('off' silences even
"never backed up"); `BACKUP_REMINDER_DAYS` is only the default. ⚠ Instruments restore **after** the flat fields. Boolean flags restore
only when the backup actually holds a boolean (absence ≠ off).
⚠ V145 (7A): `buildBackup` carries `owner` {id, email} (`backupOwnerField`, from
cloud.js `cloudOwner`; absent when unowned). `backupRestoreVerdict` decides a FILE
restore before any question: another account's → refused (info sheet); none
recorded on a phone with an account → asked first ("Restore into …?"); a phone
with no account → adopts the backup's (`cloudOwnerSet` after the apply). A
snapshot restore is the phone's own — not checked. Harness 84e.

### snapshots.js (~410 ln) — daily snapshots (V105, S14) — OPTIONAL SUBSYSTEM
V128: `snapshotBeforeCloudCheck` — slot `before-cloud-check` (kind 'before',
label "Before the cloud check"), called by sync.js before the stale-phone check
removes anything; resolves 'saved' / 'unsupported', rejects on a refused write.
Once a day (first open, or the app coming back to the front) keeps exactly what a
backup file holds in its own IndexedDB database `patgo-snapshots` (store
`snapshots`), only when the work changed since the newest copy; keeps 7 plus one
"before restore" safety copy. Restore / Save as file from the Backup page.
**Touch to:** change when or how many copies are kept, the Backup page's
snapshot section (`snapshotsSectionHTML`), or the safety copy.
**Coupling:** restores through backup.js `applyBackupData` (never its own
apply). Started from boot.js INSIDE the good-load block, after the first render
(`snapshotsBoot`), so a failed load is never kept. The Backup page
(render-settings.js) includes the section only if this file loaded; dispatch.js
wires `snapshot-restore`, `snapshot-save`, `snapshots-toggle`, all typeof-guarded.
Switch `SNAPSHOTS_KEY` default ON (rule 9) — backed up, NOT synced;
`SNAPSHOT_FAIL_KEY` is a per-device note, never backed up.
⚠ WRITE FIRST, THEN PRUNE: the oldest copy is deleted only after the new one
has committed (42e, M679). ⚠ The signature leaves out `exportedAt` and
`lastBackupAt` or "nothing changed" never matches (M682). ⚠ Photos are never in
a snapshot (4A). ⚠ `_snapCache` holds the records WITH json so Save as file runs
synchronously inside the tap. ⚠ The safety copy is taken even with the daily
switch OFF — it exists only when a restore is about to replace everything.
⚠ Reset this phone (V106, reset.js) clears this store live and deletes the
database at boot; the reset reaches `_snapTx`/`_snapCache` directly.

### reset.js (~540 ln) — Reset this phone (V106, Stage 10 pt 2) + the takeover (V145) — OPTIONAL SUBSYSTEM
Three levels: work / + settings / + everything (sign-in). V145: a fourth,
`RESET_HANDOVER`, never on the page — cloud.js `cloudHandoverGo` → `resetHandover`
(stashes the old owner's stats in OWNER_STATS_KEY, `_resetLive` with an owner +
carry in the marker). Its wipe keeps `RESET_HANDOVER_KEEP` (this phone's own
preferences), 'patgo:' (the new login), What's-new markers; `_resetAfterWipe`
(both passes) re-stamps the owner and returns the new owner's stashed stats;
`resetTakeCarry` hands boot the new account's next step. OWNER_KEY is 'account':
only Everything frees a phone. The page
(`renderSettingsReset`, last row in Data), the confirm sheet (`resetOpen`,
typed RESET, deleted/kept overview from `resetOverview`), the wipe
(`_resetWipeLocal`, table `RESET_KEY_PLAN` — rule 17) and the boot pass
(`resetRunPending`).
**Touch to:** change what a level deletes, the confirm's wording, or the page.
**Coupling:** TWO PASSES — the live page neutralises `save`/`saveSessions`/
`saveSettings`/`render`, writes `RESET_PENDING_KEY` (config.js), wipes, clears
the photo store (`photosDeleteAll`) and snapshot store (`_snapTx`), WAITS for
both, then reloads; boot.js calls `resetRunPending()` after the integrity check
and BEFORE `load()`, wipes again (anything a late sync wrote back) and deletes
both databases. Settings level writes the certificate numbering back
(`certEnabled/certNextNumber/certPrefix/certPadding`, 8B) as a bare object that
`normaliseReportSettings` fills. Everything level calls cloud.js `cloudSignOut`
first. Overview reads sync.js `syncJobsSafety` (4A warning) and photos.js
`photoStatsSync`. Route: render-core.js (falls back to Backup); row visibility:
render-settings.js `settingsPageVisible`; tap: dispatch.js `reset-open`.
⚠ Local only: sync bookkeeping and the tombstone ledger go at EVERY level, so the
phone is a fresh phone to sync (R21 brings 30 days back) and no delete can be
sent. ⚠ `SQP_RESET_KEY` is removed, never re-stamped — a new stamp would clear
Smart Quick Pick on the other phone. ⚠ The input is not focused on open — the
keyboard would cover the overview.

### setup.js (~260 ln) — export/import Setup bundle
Config-only shareable bundle: presets & lists / report settings / CSV columns /
tester & calibration / app preferences.
**Touch to:** change what a shared setup carries or the bundle format.
**⚠ Config-only — must never read or write sessions, clients, sites or stats.**
**Coupling:** applies sections through the same validators as backup restore.
File-kind guard rejects a backup imported as a setup and vice versa.

### tour.js (~2150 ln) — the tutorials: the practice job, the Settings tutorials, your jobs & the cloud, Show me how — V134, V134.1, V135, V136, V137, V138
`TUTORIALS` (V135 — the list: `practice` + five Settings ones, each with its own
steps array; `_tutSteps()` / `_tutDef()` = the open one's), `TUT_STEPS` (the practice
job's 21), the practice state (`TUT_FRESH` = a new phone's state taken at
load, + `TUT_FROM_PHONE` for the sample certificate), `_tutDraw()` (swaps the
practice into `state`, draws, puts the real values back in `finally`; storage
writes refused meanwhile), `_tutInert()` (practice markup can't reach ACTIONS or
the keyboard), the practice's own log / copy / fail actions, the sample
certificate (`buildReportDoc` + pdfpreview, never `stampCertNumber`), the box
(`#tut-ring` on `<body>`, `tutPlace`; `tutCardEnd` picks the card's end — the page
stays still, V134.1) and the card; V134.1: practice photos (`_tutPhotoPick`, a file
box on `<body>`, object URLs only), three example presets + the hold (events.js
`attachHoldGesture`), free practice (`tutFree`, `tutFreeTap` — the practice's own
versions of the everyday taps). V135: Settings tutorials start from
`_tutSettingsState` (a new phone — nothing copied from this one), draw the real
Settings pages (`TUT_SETTINGS_VIEWS`), fill examples on tap, pick logo / signature
into the practice only (`_tutPickImage`, `_tutAddPicture`), save through the
practice's own functions (never the page's save handler), end on the result
(`_tutSampleJob` + the sample certificate, or the testing screen); `box: 'row' |
'section'` frames a toggle row / page section. V136: three cloud tutorials
(`cloud: true`, `group: 'cloud'`) start from `_tutCloudState` — a pretend
signed-in phone with sample jobs (`_tutPhoneJobs`) and cloud-only jobs
(`_tutCloudOnlyJobs`); `_tutDraw` also swaps `TUT_CLOUD_STUBS` in for the draw
(cloudAvailable, cloudPagesUnlocked, syncStatusSummary, syncHeldList,
syncJobsSafety, planBannerHTML) and puts the real ones back in `finally`; the
practice's sync records live on `_tut.sync` / `_tut.held`. `_tutNextDef` stays
within a heading (`_tutGroup`); `box: 'card'` frames a job card. V137: a
TUTORIALS entry's `page` is the page it teaches; that page draws
`tutShowMeHowHTML(view)` under its title (render-settings.js `settingsHowToHTML`
on Engineer & Tester, Quick Pick Items, Backup & Restore, both Report halves;
render-help.js on Sync); `tutShowMeHow` opens it with `fromPage` (Finish only —
`_tutNextDef` null) through settings-actions.js `unsavedLeave(go, go)`. Never
drawn while a tutorial is open. V138: opened `fromPage`, `_tutSteps()` leaves out
the walk steps (`TUT_WALK_KEYS` — step keys `group` / `page`) and `openTutorial`
runs them first so the practice starts on the page; a step's `fromPage` text
replaces its own (`_tutStepText`) — the six done steps. ⚠ A new walk step in a
page tutorial must use one of those keys, or it shows from the page too (77a).
V209: render-core.js's tour branch calls `tutPaint(app)`: the first paint is whole, after that
only `#tut-practice`'s contents (when they differ) and the card's words change. V209.1: NOTHING FLIES.
The dim is `#tut-dim`, a screen-sized path with a hole (`tutDimPath`, `_tutHole`); a hole closes as the
next opens, only opacity is animated. `_tutInsets` asks the page how far from the edges the card stands
(an iPhone's clock and home bar), and every placing goes by it. `_tutCertSize` = the sample's sheet.
⚠ Never animate the place or size of anything as big as the screen, and never a giant shadow: iPhones
drop pieces of it (white boxes). `_tutBody` puts the practice's own layout classes on `<body>` (session.js `applyEntryFill`, office.js's
three) before the paint. `_tutBeside` / `tutCardSpot` / `tutCardEnd` choose where the card goes, and
keep it where it is while that is clear. `tourBack` puts back the copy of the practice taken as each
step was shown (`_tutMark`, `_tut.trail`). The office menu round the practice: office.js
`officeInsideHTML` (drawn from the practice) in `officeShellHTML` (drawn from this device, `_tutShell`);
officeOrgs() answers under a tutorial only while `_tut.framing`. A step's `wide` = its target when
Settings has its groups down the side. `tutorialMay(d)` = is it offered (simple.js, office.js).
⚠ A page move by the tutorial goes through `_tutScrollBy` / `_tutScrollTop` / `_tutGlide`, or its scroll
event is taken for the reader's own. ⚠ TUT_BLEED = `.tut-dim`'s inset in styles.css.
Transient, never persisted.
**Touch to:** change a step, its words or its target; how the box moves.
**Coupling:** ⚠ draws the REAL `renderSessions` / `renderEntry` /
`renderOverview` (render-core.js, render-review.js) and, V135, the real Settings
pages (render-settings.js, instruments.js `renderSettingsInstrument`) — a renamed id
or class used as a step `target` breaks the step (harness 72d, 74d). ⚠ A Settings
tutorial must never call a page's real save / add / export handler (74c).
⚠ V136: the Jobs list, cloud tab and Sync page read the PHONE's sync records
through sync.js / cloud.js / plan.js functions, not `state` — a new such read
in those screens must join `TUT_CLOUD_STUBS`, or the practice shows this
phone's own numbers or held jobs (75b, 75c). Draws the real `renderCloudSync`
(render-help.js) and `renderCloudJobsHTML` (render-review.js); cloud-tab
targets: `.jobs-tab`, `.cloud-card`, `#cloud-search`, `.cloud-select-btn`,
`.sync-held-row` (75d).
⚠ `_tutInert` renames `snapshots-block` — snapshots.js paints live Restore buttons
into that id later. Routed by `render()`'s tour
branch, which then calls `tutAfterRender()`. Actions `tut-*` (V137 `tut-show-me-how`), `open-practice`,
`open-tour`, `tut-free`, V135 `open-tutorial`, `tut-next-tutorial` (dispatch.js). ⚠ Practice photos must be cleared from the
practice form BEFORE `loadFormForCursor()` — its `discardPendingPhotos()` calls
photos.js `photoReleaseObjectUrls()`, which lets go of the PHONE's photo previews. Entry points: setup's finish (onboarding.js
`openTour()`), Settings → Help → Tutorials (render-help.js). `state.tourOpen`
is read by boot.js (update safe moment) and plan.js (prompts). Styles:
styles.css `@@ tour` (`--tut-dim` in the three theme blocks).

### report.js (~1190 ln) — PDF certificates
Lazy-loads the vendored jsPDF + AutoTable, builds the document, the preview
modal, filename tokens, share/download. The preview's quick-adjust chips are
wired by their ids (`qa-chip-<action>`, read from the markup — V129) and put
focus back on the chip after a rebuild (rule 24).
**Touch to:** change report layout/content, reading columns, orientation, or how
the PDF is previewed, shared, named or coloured.
**⚠ THE ASYNC BOUNDARY.** `buildReportDoc` is **synchronous** and has three call
sites, two of them sync. Photos (IndexedDB) are read and re-encoded once, up
front, in the async `produceReport`, and passed in. **Never make `buildReportDoc`
async and never let it touch the database.**
**⚠ The footer pass must run LAST**, after every page exists — it captures
`pageCount`. Running it earlier gives a photo report footers reading "Page 1 of 2"
on a 4-page document.
**Coupling:** rule 7 for instrument fields. Reading columns mirror the CSV
emit-only-if-used rule. v84: `stampCertNumber` skips any number already on a
job in `state.sessions` (jobs synced from the other phone included). V87: `reportDocProperties()` (pure) builds the PDF's
title/author, set right after `new JsPDF` inside the sync build; file names go
through utils `fileSafe`/`fileDateUK`; the retest line is a MONTH. Every `addImage` is try/caught — a bad image never blocks
a report.
V89: `produceReport` asks about cloud-only photos (`_reportCloudPhotoChoice`,
built on **feedback.js** `_openSheet`) BEFORE `stampCertNumber` — Cancel must
cost no number (M388) — and downloads through **sync.js** `syncPhotoDownload`.
V95: the END of the document is one of two sections — `_appendRemedialPages`
when `_remedialWanted` (it carries the photos too), else `_appendPhotoPages`.
Both draw through the shared `_photoGeom` / `_drawPhotoGroups` / omit-notice
helpers; change photo block layout there, once.
V100: the preview's Download and (successful) Share call **session.js**
`noteReportMade(session.id)` — a certificate that leaves the phone stamps the
job's `reportAt`; `shareOrDownloadReport` returns false on a cancelled share.

V170 (R81): `reportRs()` = the settings THIS certificate is built from — `_reportRsUse` (a
team's business settings from the cloud, set in `produceReport`, cleared on any early return and in the
preview's `cleanup`) else state.reportSettings. Every build read goes through it; the chips flip it and
save only when it's the phone's. `produceReport` asks **business.js** `businessCertMode` (refuse / cloud /
solo / phone), `businessCertFetch`, `businessCertTake`; `certNoFormat` formats both counters.
⚠ The cloud number is taken AFTER the photo question (Cancel costs nothing) and never for a job with one.

V171 (R82): `produceCloudReport(look)` — a certificate for a job read from the cloud (settings-actions.js
`cloudLookCert`, from the look-only sheet). `_reportCloud` = { holder, id, org, key } while its preview is
open (cleared in `cleanup`): `collectReportPhotos` then reads the cloud (`_reportCloudPhotoRecords` → sync.js
`syncCloudJobPhotos` / `syncCloudLookPhoto`), `buildReportDoc` prints readings whatever this phone's switch,
no Edit settings button, and Download / Share call `_reportCloudMade` (sync.js `syncCertStamp` made=true)
instead of session.js `noteReportMade`. The job copy pins `tester` (or the job's instrumentSnapshot) — ⚠
never this phone's instruments. Number: business.js `businessCertModeOrg` → cloud `businessCertTake` / solo
`stampCertNumber`, then `syncCertStamp(cert)` BEFORE the build; the answer's certNo is the one printed.

### pdfpreview.js (~135 ln) — multi-page preview rasteriser
Lazy-loads vendored PDF.js, renders each page to a stacked canvas, DPR-capped,
sequential for iOS memory.
**Touch to:** change preview rasterising, the lazy load, or the PDF.js version.
**Coupling:** throws on parse failure so report.js falls back to its iframe view.

### exportall.js (~480 ln) — Export everything (V125, Stage 12) — OPTIONAL SUBSYSTEM
One zip of everything on THIS phone: backup, a CSV per job with items, the
certificates already made, the photo file (tick), Read me. Own STORE-only zip
writer (`exportAllZip`, `exportAllCrc32`). Base for lapse handling (R8).
**Touch to:** change what goes in the zip, its names/folders, or its sheets.
**Coupling:** reuses backup.js `buildBackup`, csv.js `buildCSV`/`csvFilename`,
report.js `buildReportDoc`/`reportFilename`/`collectReportPhotos`/
`_emptyPhotoData`/`loadReportEngine`/`triggerDownload`, photos.js
`buildPhotoBundle`/`photoStatsSync`, feedback.js `_openSheet`. Backup & Restore
(render-settings.js) draws the section only if this file loaded; dispatch.js
`export-all` typeof-guarded. Search alias in data.js `settingsBackup`.
⚠ NEVER `stampCertNumber` (3A — only jobs with `certNo`/`reportAt`, no number
issued) and NEVER `markSessionExported` (5A); a completed save calls backup.js
`markBackupExported` (the zip is a backup). ⚠ iOS: share only from the ready
sheet's tap — after a long build the starting tap has expired (NotAllowedError).
⚠ Cloud-only jobs/photos are never fetched (4A). Harness 63, M1032–M1060.

### session.js (~2560 ln) — sessions and items
V149 (rule 30): `createSession` records `businessId` (business.js `businessNewJobPick`); split
(`moveItemsToNewJob`) and duplicate (`_dupJobBuild`) copy it; Move to another job lists only
`moveToSameBusiness` targets and re-checks at the moment of moving. setView reads the
Business page (`businessRefresh`).
V121: `applyTextSize` / `normaliseTextSize` sit beside `applyTheme` (rule 22). Text size is per phone like the
theme: storage (pat:textsize), backup, setup prefs, reset row, bug-report line — never synced.
⚠ V104 readings check: `readingsCarry` (a PASS sheet's readings across "Change to
FAIL") is read-then-cleared ONLY in `openReadingsSheet` (rule 4); dropped by
`closeReadingsSheetState` (so `readingsChangeToFail` sets it AFTER that call) and
by `cancelFailModal`.
Session/item lifecycle, form and cursor, validation, suggestions,
⚠ V87: retest reminders are by MONTH — `retestStatus(sess, now)` buckets
('upcoming' = due next month, 'duesoon' = due this month, 'overdue' from the 1st
of the month after; names kept from v56 for the CSS/filter). No stored due date.
sorting/filtering, presets, selection + bulk edit, export state and pruning,
retest reminders, lifetime stats, asset history, testing duration, readings
sheet lifecycle, photo staging/commit.
⚠ **v70 split it.** Settings saves, report settings, signature capture, cert
numbers and templates → `settings-actions.js`. First-run wizard and demo seed →
`onboarding.js`. `dismissWelcome()` → `render-core.js`. Bodies byte identical.
**Touch to:** session and item logic changes.
**Coupling:** the busiest file in the app —
- `setView` and `loadFormForCursor` clear transient overlays; new transients must
  be added there (rules 3, 4).
- V147: renumbering — `renumberPlan` (the rules), `openRenumberSelected` /
  `openRenumberFrom`, `renumberCheck`, `applyRenumber`, `undoRenumber`; state in
  `state.renumber` (+ `renumberClosed()`, its shut shape) and `state.renumberUndo`.
  ⚠ Items held by id (`_renumberKey`), never index — the Overview pull can swap the
  job object. ⚠ Numbers rewritten IN PLACE: `_renumberTouched` drops the saved
  encoding (storage.js reuse rule) as well as marking an export dirty. The sheet:
  **render-review.js** `renderRenumberSheet`, joined in **render-core.js**
  `render()` (closes itself off entry/overview or on another job); the link:
  render-core.js `renderEntry`; Undo: **feedback.js** `showActionToast`;
  **dispatch.js** renumber-* (click), 'renumber-first' (input), 'renumber-to' (change).
- V146 (4A): every suggestion list matches through `suggestKey` (ends trimmed,
  runs of spaces as one) — the two in **render-core.js** (`computeNfClient/Site
  Suggestions`) call it too. (3A) Job settings' draft holds `client` and `site`
  APART; `editFormSiteText` joins them for `editFormDirty` and `saveSessionEdits`
  (which also re-links `clientId`). **render-review.js** draws the two boxes +
  datalists (`efClientOptionsHTML`/`efSiteOptionsHTML`); **dispatch.js**
  'ef-client' refreshes the site datalist in place; **settings-actions.js**
  `UNSAVED_PAGES.editSession` lists `#ef-client`. (2A) `lockFromReopenWarning`
  ← **render-core.js** popup's Lock job ('reopen-lock').
- Four removal paths cascade to photos.js and two archive stats before removing
  (rule 5).
- Append paths (`saveItem`, `copyLastResult`, `repeatLastResult`, `multiPickFire`,
  `seedDemoSession`) stamp `ts` unconditionally; **edit branches must never
  stamp** — `ts` means "first logged". ⚠ v77 fixed `multiPickFire`, which was
  missed when v61 changed this rule and still gated CAPTURE on
  `state.timestampsEnabled`. The setting gates exposure only. Harness 13k,
  mutations M115/M116.
- ⚠ `repeatLastResult()` (v77, "Log again ×N") is modelled on `multiPickFire`,
  NOT on `copyLastResult` beside it: it always APPENDS (copy-last overwrites at
  the cursor, which for a batch would destroy N−1 rows), ignores the form's asset
  box, and CARRIES the source item's notes because a fail's reason lives there.
  Mutations M110–M114.
- `state.sessions` is reassigned in exactly four places: load, restore, prune,
  delete. Any new removal path needs the same hooks. v91: `removeJobsFromPhone`
  (take jobs off this phone, the cloud keeps them — stats archive, photo sweep,
  `syncNotePruned`, then filter) is the signed-in clear; callers re-check safety
  first. `unarchiveSessionStats` is its reverse (sync.js `syncBringBack`).
- v91: `deleteSessionAsk` (the 🗑 on a card, via dispatch `delete-session`) —
  signed in: **feedback.js** `openChoiceSheet` → remove from this phone
  (**settings-actions.js** `jobsRemoveAsk`) or `deleteEverywhereAsk` (second
  confirm) → `deleteSession`. `pruneOldSessions` signed in → `jobMgrOpen`.
- v94 Undo: every APPEND path (`saveItem`, `copyLastResult`,
  `repeatLastResult`, **multipick.js** `multiPickFire` / `qpTileFire`) calls
  `noteLastLog`; edit branches don't. `undoAvailable` re-checks at the tap (still
  last, unchanged — JSON snapshot). `undoLastLog` sweeps photos BEFORE the splice
  (rule 5) and calls **sqp.js** `unrecordSqpUsage`. `openSession` clears
  `state.lastLog`. A new append path must call `noteLastLog` or Undo takes back
  the item BEFORE it. v94 `locationCountInJob` feeds **render-core.js**
  `locationCountText`.
- `captureWizardStep()` is the last legacy writer of the instrument flat mirror
  and calls `adoptMirrorIntoInstruments()` (rule 7).
- V99 map pins (item field `pin`): `mapPinOf` is the one reader (**render-core**,
  **render-review**, **csv.js**, **report.js** call it); `setItemMapPin` the one
  writer (replaces the item object + `_invalidateSessionEncoding`). Never from the
  fail sheet. `failToPassAsk` drops it via `state.form.dropPin` (read in
  `saveItem` before `loadFormForCursor`); `copyLastResult` overwrite clears it.
  `mapPinResume` is called by **boot.js** before the first render;
  `mapPinOfferShow` appends into #app AFTER `refreshEntryAfterLog`.
  V99.1: `mapPinOpenW3w` opens the APP (`W3W_APP_URL`, location.href — never
  window.open, which leaves a blank panel); `_mapPinWatchLeave` offers the
  website (`mapPinOpenW3wWeb`) only if the page never hid or lost focus.
- V131 the Jobs list's export state (block after `markSessionDirty`):
  `jobDoneStatus` / `jobIsDone` — a clean CSV OR a certificate after locking
  (`jobPaperworkDone`, below) — drive the nudge (`unexportedSessionCount`), the
  badges (**render-core.js**) and the Status filter (`sessionMatchesControlFilters`).
  V167: `jobCorrectedSinceCertificate` (correctedAt — written only by the cloud's
  correct_job — after reportAt) → status 'corrected', not paperwork-done; sync.js
  `_syncRedo` uses it on the cloud row's two picks.
  `exportStatus` stays CSV-only for pruning (`prunableSessions`) and the
  "Already exported" pop-up (`requestOpenSession`) — a PDF can't be imported
  back. `reviewUnexported` sets the transient 'notdone' filter (storage load
  drops it, as `remindexport`). `markSessionNotExported` (CSV mark only) via
  `unmarkFromReopenWarning`, which relies on `openSession`'s save().
  `bulkExportUnexported` (csv.js) retired V131.
- V100 reminders (block after `reviewUnexported`): `normaliseReminders` (the one
  normaliser — storage, backup, setup, settings-actions), `backupReminderDays`
  (**backup.js** `shouldShowBackupReminder`), `isExportReminderJob` /
  `exportReminderDue` / `unlockedReminderDue` (**render-core.js**
  `renderReminderBanners`), `reviewReminder` / `quietReminder` (dispatch).
  `lockedAt` is written ONLY by `saveSessionEdits` (on the change to locked) and
  removed by it and `unlockActiveSession` — a new lock/unlock path must do the
  same. `noteReportMade` (called by **report.js** preview Download/Share) stamps
  `reportAt` by id. Both fields are in `_sessionSig` (**storage.js**). Read
  `lockedAt` only through `lockedAtMs` (ignores it on an unlocked job). The
  `remindexport` and V131 `notdone` list filters are transient (storage load drops them).
  `setView` clears `state.partyOpen` / `state.egg` (**render-help.js**).
- V102 duplicate (block after the move, before "Edit-session flow"): `state.dupJob`
  (cleared by `setView`; a copy under way still finishes). `openDupJob` refuses
  while `editFormDirty` (Job settings has unsaved typing — message in place,
  no render). `duplicateJob` → cloud-only photos via **sync.js**
  `syncPhotoDownload` (failures → step 'partial') → `_dupJobCommit`: items copied
  FIRST (new ids, `copyOf` = first original's id), then **photos.js**
  `photosCopyForItems`, then the job (`_dupJobBuild`). Unchanged client + site
  (`client0`/`site0`) keep the original's title and links; changed ones go
  through ensureClient/ensureSite like createSession.
- V102 lifetime stats: `tallySessions(sessions, alreadyCounted)` counts each
  `statsKeyOf(it)` once (`copyOf` || id). `archiveSessionStats` /
  `unarchiveSessionStats` pass `statsKeysStaying(going)` — keys still held by
  other jobs (by job ID), so a copy's partner is never archived twice. Any new
  path that copies items must set `copyOf`, or stats double.
- V101 move to a new job (block before "Edit-session flow"): `openMoveJob` captures
  the selection as item IDS in `state.moveJob` (cleared by `exitSelectionMode`, so
  by `setView`); `moveJobBlockReason` (locked, all items) is checked on open AND at
  the moment of moving with the ids looked up again; `moveItemsToNewJob` is the only
  writer of `movedOut` on a job (rule 36 — absent until used, bounded by
  `MOVED_OUT_MAX`), then calls **photos.js** `photosSettleJobs` and **sync.js**
  `syncNoteMoved`. Items MOVE (ids unchanged): photos are found and deleted by item
  id alone — a copy with the same ids would share them. Markup:
  **render-review.js** `renderMoveJobSheet`. `moveOfferShow` appends into #app
  after the render, like `mapPinOfferShow`.
- V103 move into an EXISTING job (block after V101's move, before V102's duplicate):
  `state.moveTo` (cleared by `exitSelectionMode`). `moveToClashes` uses
  `findDuplicateAssetIndex` (the per-job asset rule); `moveToPlan` is the one place
  the choices become moves/deletes/renumbers — render (confirm) and
  `moveItemsToExistingJob` both call it. The move re-checks lock, items AND the
  clash set before acting; deletes sweep photos first (rule 5). `moveItemsToExistingJob`
  is the second writer of `movedOut` (`_moveOutAfter`, V101's rule) and drops
  arriving ids from the TARGET's `movedOut`. Markup: **render-review.js**
  `renderMoveToSheet`; offer reuses `moveOfferShow`.
**Note:** `state.view` is set directly from ~14 places, so per-render concerns
(scroll reset) live in `render()` via `_lastRenderedView`, not in `setView`.

### settings-actions.js (~2250 ln) — the write half of the Settings screens + the photo manager (v90) + jobs on this phone (v91) + the Jobs screen's cloud tab (v93) + Cloud Storage (V108) — NEW v70
Per-page saves, Report Settings — both V117 halves (text, logo, filename tokens), signature capture
(draw and upload), CSV column ordering, Export/Import Setup UI handlers, the
editable list settings (item types, fail reasons, descriptions) and the
appearance/feedback toggles. Job notes, certificate-number override and report
templates live here too — saved from the same screens, same shape.
⚠ v84: `applyReportTemplate` keeps the live `certNextNumber`/`certSetAt` (3A);
`captureReportTextInputs` stamps `certSetAt` only when the counter box really
changed; `deleteReportTemplate` records a `template` tombstone and saves via
save() (18r: nothing outside storage/sync calls saveSettings()).
**Touch to:** change what a Settings screen SAVES. To change how one is drawn,
go to render-settings.js; to change a default, config.js.
⚠ V146 (1A): the photo manager's open reads its away jobs' names (`_pmNameJobs` →
**sync.js** `syncJobNames`) into `pm.names` (memory only; `_pmReset` drops it);
`_pmJobInfo` names from the look (`pm.cloud`) first, then `pm.names`. An unnamed
group carries `unnamed` — **render-review.js** says its name comes with signal.
⚠ V112: the unsaved-changes guard (`UNSAVED_PAGES`, `unsavedAfterRender` — called
from render()'s tail in render-core.js — `unsavedLeave`, `unsavedRevert`) and
`settingsBackNav()` (Back's navigation, moved from dispatch.js; every page Save
ends with it). Rule 19. V137: `unsavedLeave(nav, then)` — `then` is where Save
leads instead (tour.js Show me how); `unsavedSaveThen` arms `_unsavedThen`, which
`settingsBackNav()` takes FIRST. ⚠ A new guarded page's Save must still end in
`settingsBackNav()`, or Show me how's Save never opens the tutorial (76c).
**Coupling:** `saveReportSettingsForm()` reads the DOM, so any re-render must
call `captureReportTextInputs()` first or unsaved text is lost (dispatch.js
depends on this). `setTheme` delegates to `applyTheme` (session.js). Extracted
from session.js in v70, byte identical.
⚠ V96: `settingsOpenCategory` (a one-page group opens its page, settingsCategory
null so Back → hub) and `mgrNoteReturn`/`mgrGoBack` (Back from Manage photos /
Jobs on this phone returns to the view that opened it; dispatch `pm-open`/`jm-open`
note it, as does session.js's tidy offer before `jobMgrOpen`).
⚠ v90: also the PHOTO MANAGER's logic (`photoMgr*`, `_pm*`): `photoMgrModel()`
(synchronous — render() calls it) merges **photos.js** `state.photoMeta`,
**sync.js** `state.photoCloud` and the in-memory look (`state.photoMgr.cloud`).
⚠ V95: `descRenameApply` edits items IN PLACE in jobs that are not open — it must
call **storage.js** `_invalidateSessionEncoding` per touched job (sync spec §6
trap, M503). Locked jobs are never touched. V95.1: `descDeleteAsk` (list only) via
**feedback.js** `openNameSheet`'s optional `onDelete` — other name sheets unchanged.
Actions reuse existing paths only: `photosRemoveQuiet(ids, true)`,
`syncPhotoDownload`, `photoDelete`/`photoDeleteCloudOnly`,
`syncPhotoKnowForDelete`. 8A: nothing on a locked job is deleted. Markup is
`renderPhotoManager()` in **render-review.js**; actions `pm-*` in **dispatch.js**;
**session.js** `setView()` calls `photoMgrLeave()` on any other view.
⚠ v91: JOBS ON THIS PHONE and the tidy-up offer (`jobMgr*`, `_jm*`, `tidy*`,
`jobsRemoveAsk`, `savePhotoAge`). `jobMgrModel()`/`tidyModel()` are synchronous
(render() calls them) over **sync.js** `syncJobsSafety`. EVERY removal goes
through `jobsRemoveAsk`: sync first when online → `syncPruneFilter` (fresh) →
v92 `syncVerifyJobs` (real contents; online only; a failed read stops) →
confirm → `syncWhenIdle` → re-check with the same map → **session.js** `removeJobsFromPhone`.
Old photos → `photosRemoveQuiet`. Offer timer TIDY_OFFER_KEY (`tidyOfferDue`/
`tidyOfferAnswered`). Markup `renderJobManager()`/`renderTidyBlock()` in
**render-review.js**; banner `renderTidyBanner()` in **render-core.js**; Phone
Storage page block (V97, was Backup) in **render-settings.js**; actions `jm-*`, `tidy-*`,
`photo-age-save` in **dispatch.js**; `setView()` calls `jobMgrLeave()`.
v93: the Cleared section is a link (`jobMgrCloudLink`, `jm-cloud-link`) to the cloud tab.
⚠ V199 (R105): what narrows the phone's list is in the Filter sheet (render-review.js `openCloudFilterSheet`, `cloudFilterTap`; the open
sheet is `_cloudFilter` here). A new filter goes in `cloudFilterHTML` AND `cloudFilterTags`, or it is on with nothing to say so.
`_cloudListPaint` repaints the sheet too. `state.cloudJobs.scope` '' = what was last picked on this device (`_cloudScopeKept`, in
OFFICE_KEY as `s`): ask `cloudScope()`, never the field. OFFICE_KEY has two writers' fields (org, s): write it by `officeKeyKeep`.
The office layout keeps its own filters (office.js `officeFilterHTML`). Harness 145.
⚠ v93: THE "IN THE CLOUD" TAB (`cloudJobs*`, `_cloud*`, `jobsTabSet`,
`cloudTabActive`). `state.jobsTab` / `state.cloudJobs` (state.js, transient).
`cloudJobsLoad` → **sync.js** `syncCloudList` (memory only; kept for the session,
re-read on ⟳, a different account, or `stale` — set by **session.js**
`removeJobsFromPhone`). `cloudJobsModel()` is synchronous (render calls it):
V164 — every job in the scope (jobs on this phone too, `onPhone`, never tickable),
person / Fails only / search, month groups; rows keyed `cloudRowKey` (id for Your
jobs; `user|id` in a business — ids are unique per person only). ⚠ V164 SCOPE:
`cj.scope` 'mine' | a business id, only while in `cloudScopeChoices()` (business.js
list: Owner/Team leader/Office, n ≥ 2; never inside a tutorial — `_tut`);
`cloudScope()` is what decides. A business's list is `cj.biz` (memory only) from
**sync.js** `syncBusinessList` — a LOOK (rule 45's one exception; harness 48a/103c).
Tap → `cloudLookOpen` (look-only sheet, `state.cloudLook`, memory only) →
**sync.js** `syncCloudJob(user, id, org)`; `cloudLookBring` (own jobs only) →
`_cloudBring` → `syncBringBack` → `requestOpenSession`. Select → several (Your jobs).
⚠ V165: a business is also offered with ONE member when the stored list says `oj`
(someone else's jobs held) — **business.js** `businessOthersRead` / `businessOthersApply`
(rpc business_others_jobs, read with the businesses; carried between reads by
`businessFromRows`, never from another account). Photos in the look: `look.ph`
(memory only) — `cloudLookPhotosShow` → **sync.js** `syncCloudJobPhotos` (rows, by the
job's person) → `syncCloudLookPhoto` (preview / full, a Blob) → object URLs, all revoked
by `cloudLookClose` (`_cloudLookDropPhotos`). Never photos.js, state.photoCloud or storage.
The sheet's photo buttons go through ONE click listener on #cloud-look-body (`data-look`). The search
box is an input: `cloudJobsSearch` → `refreshCloudListAreaOnly` (render-review.js),
never render(). Markup `renderCloudJobsHTML`/`renderCloudListAreaHTML` in
**render-review.js**, drawn by **render-core.js** `renderSessions`; actions
`jobs-tab`, `cloud-*` (+ input `cloud-search`) in **dispatch.js**.
⚠ V107: CLOUD DELETE (`cloudDeleteOverview`, `cloudDeleteConfirmMatches`,
`cloudJobsDeleteSelected`, `_cloudDelete`). Select → Delete… → **render-review.js**
`openCloudDeleteSheet` → **sync.js** `syncCloudDelete`. Word `CLOUD_DELETE_WORD`
at `CLOUD_DELETE_TYPE_AT`+ jobs or any locked/certificated (config.js). Deleted ids
drop off `cj.jobs` without a re-read; a re-read only after `missing`/error.
V108: `cloudDeleteOverview(ids, pool)` — `pool` names the jobs when the caller
isn't the cloud tab (Cloud Storage); omitted, the cloud tab as before.
⚠ V108: CLOUD STORAGE (`cloudStore*`, `_cloudStore*`), view `cloudStorage`,
`state.cloudStore` (memory only, created on first open). `cloudStoreOpen` notes its
own return (`cs.ret`, from `_MGR_RETURN_VIEWS`) and reads every open →
**sync.js** `syncCloudStorage`. `cloudStoreModel()` synchronous: `onPhone` from
`state.sessions` at draw time; `selected` NEVER holds a phone job (the one guard;
sync's `skipped` is the backstop). Delete… → `cloudDeleteOverview(sel, rows)` →
**render-review.js** `openCloudDeleteSheet` → `syncCloudDelete` → re-read inside
`syncWhenIdle` (after the follow-up run that removes the photos — M749).
⚠ V166: `cs.org` — the same page for a BUSINESS (opened from the Cloud tab's line,
`cs-open` with the business id; `cloudStoreOpen` accepts only a `cloudScopeChoices`
id, else your own). `_cloudStoreBizModel` (people, biggest jobs keyed person|id),
`cloudStoreLook` → `_cloudLookStart(row, org, 'store')` (V164's look-only sheet;
`look.from` 'store' → Bring returns to the Jobs screen first). Look only: Select /
Delete guarded by `cs.org`; `cloudStoreScopeOk()` ends it when the role goes.
→ **sync.js** `syncBusinessStorage(org, true)`. The page's read feeds the tab's
line (`_cloudStoreToLine`). render-settings.js's Data summary: own figures only.
⚠ V166: the CLOUD STORAGE LINE — `cj.store` / `cj.biz.store` {uid, jobs, photos},
read WITH the list (`_cloudLineLoad` in cloudJobsLoad / _cloudBizLoad; again
after a cloud-tab delete, in syncWhenIdle) → **sync.js** `syncMyStorage` /
`syncBusinessStorage(org, false)`; `cloudStorageLine()` for the scope in force
(never another account's); lands IN PLACE (`_cloudLinePaint` → #cloud-storage-line,
**render-review.js** `renderCloudStorageLineInner`) — never render() (MAP rule 3).
`'cloudStorage'` is in `_MGR_RETURN_VIEWS` (Manage Photos returns to it) and
`mgrGoBack` re-reads on arriving there. Actions `cs-*` in **dispatch.js**.
⚠ V167: OFFICE CORRECTIONS — `state.cloudFix` {look, item, from, busy, error}
(memory only) from the look-only job: `cloudLookFixState(look)` (someone else's
LOCKED job in a `cloudScopeChoices` business), `cloudFixCurrent` / `cloudFixNormalise`
/ `cloudFixChanges` / `cloudFixCheck` (pure: only what changed, with what it was;
class empties readings it hasn't; reason for result / readings; a fail's notes),
`cloudFixSave` → **sync.js** `syncCorrectJob` → `_cloudFixFollow` (look row + list
rows: fails, `redo`). `_cloudLookRead(look)` is the look's read (open, and after a
refusal). The sheet has inputs: never render() while open (MAP rule 3).
Sheet + trail in **render-review.js**; `CLOUD_FIX_LABELS` read there too.
V167.1: your OWN job too — `look.jobOrg` (sync.js `syncCloudJob`'s `org`, the cloud's
answer) + `cloudFixOwnOk(org)` (stored list role ∈ CLOUD_SCOPE_ROLES — a solo owner
included; never in a tutorial); `cloudLookFixOrg(look)` names it to the rpc; on this
phone a sync is started (`syncPushSoon(0, {pull})`).
⚠ V172: DELETE FROM THE LOOK — `cloudLookBinState(look)` {show, can, own, why}: someone else's
job → stored list role 'owner' of `look.org` only (a TL / Office request is V173); your own
held only in the cloud → `look.jobOrg`'s role ∈ CLOUD_SCOPE_ROLES or a business of one (the
cloud's can_wipe), through `syncCloudDelete` (this phone's bookkeeping); on this phone → never.
`cloudLookDelete` re-checks, `cloudLookBinOverview` feeds V107's `openCloudDeleteSheet` (+ who,
open), `_cloudLookBinGo` → `_cloudBinDrop` (cj.jobs, cj.biz.jobs, cs.top). RECENTLY DELETED
(section at the END of the file): `state.binList` {rows, busy, ret, …} memory only; `binOpen`
(ret from BIN_RETURN_VIEWS) / `binBack` / `binLoad` / `binModel` / `binRestore` / `binForgetAsk`
(openConfirmSheet) → `binForget` → `_binAfter`; `state.binCount` read with the Cloud tab's list
(`binCountLoad`, `binCountFor` — `missing` = no V172 SQL → links hidden). Harness 114d–114e.
V173: someone else's job, a TL / Office → `{…, ask: true}` → `cloudLookDelete` hands to business.js
`businessDelAsk` (one waiting request per job — never a second); the Owner with a request waiting →
`o.request` on the sheet; `cloudLookAskCancel` / `cloudLookDelRefuse` (data-look ask-cancel /
del-refuse). `_cloudLookBinGo` success → `businessDelRefresh` (bin_job answers the request).

### onboarding.js — first-time setup — NEW v70, two pages since V225
startShows / setupShows (which page is due, asked by render(), boot, plan, office, session, motion), the two pages (renderSetup) and what they take. See "V225". ⚠ captureWizardStep writes the instrument mirror (rule 7).

### render-core.js (~1890 ln) — dispatcher + the logging screens
Owns `const app` and the `render()` dispatcher.
⚠ V104 readings check: the readings sheet's limit notes are ALWAYS in the DOM
(hidden when fine) because typing repaints them in place (`refreshReadingNote`,
called from session.js `setReadingsField`, rule 3). Which readings are over is
session.js `readingsOverLimit`; the confirm step replaces the sheet when
`readingsSheetStage === 'confirm'`. Sessions list, entry screen,
empty states, welcome modal AND its `dismissWelcome()` handler (moved here
v70 — see rule 8), first-run wizard markup, signature pad, calibration banner,
retest/backup banners, asset-history sheet, import conflict/summary modals,
client/site suggestion markup, tour route.
**Touch to:** change the Sessions list, the entry screen, or any modal render()
emits. V175: the phone's job card is the Cloud tab's row shape (`cloud-card phone-card`, shared
classes in styles.css); `phoneListHeads` (V215) adds month headings; the cloud-search link's action is
`searchCloudFromPhone` (settings-actions.js). For Overview / Edit Session / Reports / Retest reminders, go to
render-review.js.
**Coupling:** `render()` calls `bindFocusFields()` (events.js) after setting
`innerHTML`. V123 (rule 24): `focusBeforeRender()` first thing, `focusAfterRender()`
in the tail before `focusAssetForScan()` (also in the tour's early return and in
`refreshEntryAfterLog`, as `'logged'`). The Quick Pick grid carries
`aria-pressed`; its in-place repaints (dispatch 'quick-pick', events f-type,
multipick tiles) keep it in step. Rules 2, 3 and 8 all bite here. `refreshEntryAfterLog` must set
`_lastRenderHadModal` from live sheet state, not a constant. Sheets that hold
inputs get targeted refresh helpers; read-only sheets may render.
The **calibration banner is ONE banner** covering the worst instrument with
"+N more", never stacked.
⚠ v72: `renderEntry()` calls `renderFailPhotoStripInner()` and
`renderPhotoStripSheet()`, which now live in **render-review.js**.
⚠ v85: the dispatcher paints the three cloud views only when
`cloudPagesUnlocked()` (cloud.js); otherwise `renderCloudLocked()`. The V43 About
long-press is gone (V109 removed the dead `setupLongPress`).
⚠ V199: the two tabs are **Testing | Business** (All Jobs for somebody who runs no business). Never write a
tab's name in words: `jobsTabNames()` (settings-actions.js). "The Cloud tab" in this file is that second tab.
⚠ v93: `renderSessions()` draws the "On this phone | ☁ In the cloud" tabs when
`syncActive()`; the cloud tab returns early with **render-review.js**
`renderCloudJobsHTML()` (no banners, no new-session form there).
⚠ V100: `renderReminderBanners()` (Jobs screen, reads **session.js** reminder
logic at render — nothing scheduled); the Status filter offers `remindexport`
while the not-exported reminder is on. The welcome's top is **render-help.js**
`v100HeroHTML()`; `render()`'s finalHTML carries `renderPartyModal()` and
`renderEggSheet()` (render-help.js) and its tail calls `partyAfterRender()`.
⚠ v94: the entry screen's location count (`#loc-count`, `locationCountText`) is
repainted in place by `refreshLocationCountOnly()` from **events.js** location
blur / suggestion pick (no render). Multi Pick tiles + `failDisabled` + the
Copy last / ↶ Undo row (`state.undoEnabled`) are built here — the tile block
must read `sess.locked`, not `isLocked` (declared later: TDZ).
⚠ V148: `render()` draws the launch wall (render-help.js `renderAccountWall`) INSTEAD of
the screen when cloud.js `cloudWallShows()`, after the tutorial's early return and
before the view chain — `updateBannerHTML()` (the V124 banner, now its own function) on
top; `_lastRenderedView = 'wall'`; any throw draws the app (fails open).
`renderSessions` adds cloud.js `cloudSignedOutBannerHTML()` when plan.js has no line.

### render-review.js (~1680 ln) — review & manage screens — NEW v72
Overview (+ `computeVisibleOverviewItems`, `renderOverviewBodyHTML`,
`refreshOverviewBody`, `refreshOverviewSelection`), Edit Session, Retest
Reminders, the Reports hub, and the shared photo-evidence markup
(`renderFailPhotoStripInner`, `renderPhotoStripSheet`).
**Touch to:** change the Overview, edit-session, retest reminders or reports
screens, or the fail-sheet/overview photo strip. (V150: Job settings draws
business.js's Business card and Change… sheet — the logic and words live there.)
**Coupling:** reached only through `render()`'s dispatcher — NOT through the
dispatch.js ACTIONS table, so 09d's generic guard is blind to these; 09m–09q
cover them instead. `dispatch.js` calls `refreshOverviewBody()` /
`refreshOverviewSelection()`; `session.js` calls `computeVisibleOverviewItems()`
/ `renderFailPhotoStripInner()`; `render-core.js` (renderEntry) calls both photo
helpers. Declares NO top-level bindings, so its load position is free.
V147: `renderRenumberSheet()` (+ `renumberItemLine`) — the Renumber sheet; NOT
drawn by renderOverview: render-core.js `render()` joins it, because the entry
screen opens it too. Form step has inputs (rule 3: session.js writes a refusal
into `#renumber-error` in place); it sits in a real <form> so Done / a scanner's
Enter presses Check. Edit selected's "Renumber…" button lives in renderOverview.
`renderRetestReminders()` bounces to the sessions list when the retest feature
is off — any test of it must turn the flag on first.
v90.1: "Look in the cloud" is a small `.pm-look-link`, not a button; after a
look one line says what it found (`totals.awayN/awayJobs/orphanN` from the model).
v90: `renderPhotoManager()` (view `photoManager`, reached from Phone Storage (V97);
render-core falls back to Phone Storage if it is missing). Previews are
painted into `#pm-t-<id>` in place by settings-actions.js, not by render.
v91: `renderJobManager()` (view `jobManager`, same fallback) and
`renderTidyBlock()` (also used by render-settings.js's Phone Storage page).
v93: `renderCloudJobsHTML()`, `renderCloudListAreaHTML()` and
`refreshCloudListAreaOnly()` — the Jobs screen's cloud tab (called from
render-core.js, model in settings-actions.js). V109: its top row (`.cloud-head`)
carries `cs-open` (Cloud Storage) in every state but selecting; Back returns to
the tab because 'sessions' is in `_MGR_RETURN_VIEWS` (settings-actions.js).
V166: it is the Cloud Storage LINE (`renderCloudStorageLineHTML(scope)`, data-arg
'mine' or the business id; figures from settings-actions.js `cloudStorageLine`),
in every scope; `renderCloudStorageBusiness(cs)` is the page for a business.
V167: the look-only job carries Correct (data-look fix / fix-job → settings-actions
`cloudFixOpen`); `openCloudFixSheet` (z 302/303, over the look; its sheet kept on
the fix, non-enumerable) / `paintCloudFixState` / `closeCloudFixSheet`; the trail
`renderJobCorrectionsHTML(doc)` (look AND Overview — `renderOverviewCorrectedHTML`,
`openCorrectionsSheet` via `corrections-open`); a row's `redo` tag. No top-level
binding here (09p): role words are `correctionRoleText()`.
V173: `renderCloudLookAskHTML(look)` (asker: waiting + Take back / refused + Ask again — from
business.js `businessDelFor`), the Owner's request row in `renderCloudLookBinHTML`; `openCloudDeleteSheet`
o.ask (reason input `cloud-ask-reason-input`, no DELETE word, onYes(typed, reason)) and o.request line.
V172: `renderCloudLookBinHTML(look)` (the look's foot; data-look bin → `cloudLookDelete`);
`openCloudDeleteSheet` now says Recently deleted for 30 days (+ o.who, o.open — 3B);
`renderBinLineHTML(where)` ('tab' — only when the count > 0, else a hidden placeholder;
'store' — always) + `_binLinePaint` (in place); `renderRecentlyDeleted()` — view
'recentlyDeleted' (render-core.js routes it, signed in only; dispatch bin-open / bin-back /
bin-refresh / bin-restore / bin-forget).
V98: the Overview's title bar is `.header-row.header-sticky` (styles.css; both the
normal and selection headers). The site-notes card and its sheet
(`state.siteNotesSheet`, cleared by setView) are drawn here; the sheet holds an
input, so it is never re-rendered while typing (rule 3) — its text lives in state.
Boot probe: `renderOverview` in `requiredFns`.
V101: `renderMoveJobSheet(sess)` (Move to a new job — form / confirm / blocked),
drawn from `renderOverview`; logic in session.js. The form holds inputs: never
re-rendered while typing, its fields write `state.moveJob` on input; sync.js
`_syncSafeToRepaint` refuses while `state.moveJob` is set.
V102: `renderDupJobSheet(sess)` (Duplicate — form / confirm / working / partial /
blocked), drawn from `renderEditSession` after its "Duplicate this job…" card
(below Save/Cancel, `#ef-dup-error` for the unsaved-changes line). Same rules as
Move's sheet; reuses the `.move-job-*` styles; `_syncSafeToRepaint` refuses while
`state.dupJob` is set.
V103: `renderMoveToSheet(sess)` (Move to another job — pick / clash / confirm /
blocked), drawn from `renderOverview` after V101's. Pick and clash hold inputs (the
filter, new numbers, radios): updated in place, never re-rendered while open;
`_syncSafeToRepaint` refuses while `state.moveTo` is set. Styles `.move-to-*`.
V107: `openCloudDeleteSheet(o, onYes)` — the review before a cloud delete (cloud
tab Select → Delete…), drawn on body like reset.js's sheet (holds the DELETE box:
never re-rendered while open). Overview from settings-actions.js
`cloudDeleteOverview`; reuses `.reset-*` styles plus `.cloud-del-*`. The button
re-checks the word on the tap; the action checks it again (44i, M737/M738).
V108: `renderCloudStorage()` (view `cloudStorage`; **render-core.js** falls back to
Phone Storage when signed out or missing) and `cloudBytesText(b)` (formatBytes +
GB; also used by render-settings.js's row subtitle). No inputs — may render.

### render-settings.js (~1765 ln) — settings screens that own a setting
V190: `renderClientSiteDialogHTML()` — the client / site add & edit sheets, drawn by Settings → Clients AND retests.js (7A); one copy.
The two-level Settings hub, its search, every `renderSettings*` sub-page with a
write handler behind it, `renderSettingsSubHeader()`, the earth-resistance
calculator, `renderPhotoBackupSection()` (photo FILES, inside Backup & Restore)
and `renderPhotoStorageSection()` (Manage Photos + clear, inside Phone Storage).
**Touch to:** change any Settings page that changes a setting.
**Coupling:** category structure and search aliases live in **data.js** (moved
from config.js in v71), not here.
⚠ V117: Report Settings is TWO views drawn by one function —
`renderSettingsReport(part)`: 'settingsReport' = Company & Branding (kept id: the
preview deep-link, report.js, lands here), 'settingsReportContent' = Certificate
Content. One Save (`saveReportSettingsForm`) saves the whole object; capture must
skip fields not on screen. "A report page is open" = `REPORT_SETTINGS_VIEWS`
(config.js) — used by SYNC_NO_REPAINT_VIEWS, sync.js reportOpen ×2,
UNSAVED_PAGES (settings-actions.js) has both views. Scanner test-log markup lives in **scanner.js**
(it repaints without a render). Bug sheet logic lives in **bugreport.js**.
Instrument settings live in **instruments.js**. The stats footer reads
`computeAppStats()` (session.js) and returns `''` when null.
⚠ V114/V122: Settings quotes screens by their on-screen names — "Jobs"
(render-core.js h1), "Job settings" (render-review.js button AND the screen it
opens), "New job" (render-core.js h2). Renaming any of those = update the text
here and in render-help.js's Glossary too; 51b goes red until you do.
⚠ v73: About, Glossary, Contact, the bug-sheet markup and the cloud stubs left
for **render-help.js**, and those pages still call `renderSettingsSubHeader()`
from here. The About changelog is no longer in this file.
V105: the Backup page's "Daily snapshots" section is a shell here; its inside is
`snapshotsSectionHTML()` (snapshots.js), painted in place into `#snapshots-block`.
V100: `renderSettingsReminders()` (view `settingsReminders`, Phone & Display) and
`reminderSettingsSummary()`; labels in `REMINDER_LABELS`, values validated by
**session.js** `normaliseReminders`, written by **settings-actions.js**
`setReminder`.
V108: Data's Cloud Storage row (`settingsPageVisible` — syncing only, like Jobs
on this phone), its subtitle (last figures this session, `cloudBytesText`), and a
"☁️ Cloud Storage ›" button on Phone Storage (signed in). The page is render-review.js.
⚠ v85: the hub hides the Cloud group where there is no cloud; search skips its
pages and the group paints `renderCloudLocked()` (render-help.js) until
`cloudPagesUnlocked()` (cloud.js).
⚠ V96: hub order (`settingsCategoriesInOrder`), per-page visibility
(`settingsPageVisible`, `settingsCategoryPages` — used by the list AND search),
the locked catCloud blurb (`settingsCategoryBlurb`) and the footer
(`settingsWhereDataLives`, reads `syncActive()`) live here. Opening a group is
`settingsOpenCategory` in **settings-actions.js**. Row subtitles for the three cloud pages read
`state.cloud` and `syncStatusSummary()` (sync.js), typeof-guarded.
⚠ V97: Backup & Restore (`settingsBackup`) = copies only; Phone Storage
(`settingsStorage`, `renderSettingsStorage`) = space (protection slot
`#storage-protect` painted in place by storage.js, meter, prune/tidy, ages,
photo clear). Logging Options (`settingsLogging`) = Undo + item times; item times
sync (settings_work), so the view is in `SYNC_GENERAL_VIEWS` and
`SYNC_NO_REPAINT_VIEWS` (config.js). A new page that owns a synced setting must
join both lists. Ways in: `storage-banner-open`, `save-fail-clear` (dispatch.js);
manager Back `_MGR_RETURN_VIEWS` (settings-actions.js).

### render-help.js (~1190 ln) — help, about & cloud pages — NEW v73 (V139: Account's password cards; V140: Google; V144: the Create card; V148: the wall)
About (+ the rolling 3-version changelog), Tutorials (V134 — starts tour.js's
practice job; V135 lists tour.js `TUTORIALS`' Settings ones), Glossary (page + the
`GLOSSARY_GROUPS` data array), Contact, `renderBugSheet()` markup, and the three
cloud pages, reached from Settings → Cloud (v85; the About long-press is gone)
plus `renderCloudLocked()`, the access-code box shown until the phone is
unlocked. Account is real (logic in **cloud.js**); Sync is real from v80
(logic in **sync.js**); Subscription is real from V142 (`renderCloudSubscription`
draws plan.js `billingView()`; Account's plan line links to it). v82: `renderSyncHeld()`
groups jobs and clients & sites, and `openSyncDiffSheet()` builds the read-only
comparison sheet via feedback.js `_openSheet()`. v83: a third group, instruments &
presets (`listRow`, incl. the tester-in-use card and per-field `diffs`); the Sync
page shows an instruments & presets count and the tester in use.
**Touch to:** roll the About changelog, add or reword a glossary term, change the
Contact page or the bug sheet's markup, or work on the cloud stubs.
**Coupling:** reached only through `render()`'s dispatcher — NOT through the
dispatch.js ACTIONS table, so 09d's generic guard is blind to these; 09r–09w
cover them instead. Calls `renderSettingsSubHeader()` back across the seam into
render-settings.js. `renderBugSheet()` is markup only — its logic and state are
in **bugreport.js**, and it returns `''` unless `state.bugSheetOpen`. Declares
ONE top-level binding, `GLOSSARY_GROUPS`, read only inside a function body, so
its load position is free (09u — V100's egg constants live in **config.js**, its
tap count and timer in `state`).
V100: the 100 moment (`v100HeroHTML` — also called by **render-core.js**'s welcome;
`renderPartyModal`, `partyOpen`, `partyAfterRender` — called at the end of
`render()`) and "PATGo tests itself" (`aboutTitleTapped`, `eggOpen`/`eggClose`,
`renderEggSheet`, painted in place by `_eggPaint`). Write nothing (11A). Both
overlays are added to `render()`'s finalHTML in **render-core.js**. Animation is
CSS transitions started from script (rule 12).
Boot probe: `renderSettingsAbout` in `requiredFns`.
V141: About → Privacy is a SUMMARY of the website's privacy policy plus a plain
`<a target="_blank">` to it (config.js `PRIVACY_URL`; no data-action — the browser
opens it). ⚠ Keep the summary and the policy saying the same thing: change one,
change the other. Harness 80a–80e, M1380–M1392.
V148: `renderCloudAccount`'s password form and signed-out cards are their own functions
(`cloudPasswordFormHTML`, `cloudSignedOutCardsHTML` — taken out unchanged, the page
byte-identical to V147's) so `renderAccountWall` (the launch wall, drawn by
**render-core.js** `render()` when cloud.js `cloudWallShows()`) shows the SAME cards.
⚠ Change a card in one place only. Harness 87b, 87e.

### cloud.js (~1260 ln) — cloud sign-in — NEW v79, password V139, Google V140, sign-up V144, one owner per phone V145, the launch switch V148, signed out from another device V161, one owner decision V162
Sign-in (Supabase): email + password (V139) or an emailed code (v79); session state in `state.cloud`, the TEST strip
and version tag, lazy load of `supabase.umd.js`. v85: the Cloud access code —
`cloudPagesUnlocked()`, `cloudUnlock()`, `CLOUD_UNLOCK_KEY` (config.js; per
device, never backed up), remembered on code entry and on any sign-in. Sign-in ONLY — nothing syncs.
**Touch to:** change sign-in, the Account page's behaviour, cloud errors, or add
the next cloud step (sync lives in `sync.js`, not here).
⚠ v80: `cloudUserId()` (sync reads it) and a guarded `syncPushSoon(0)` after a
successful sign-in.
**Coupling:** environment comes from **config.js** (`CLOUD_HOSTS` →
`CLOUD_ENV`/`CLOUD`, `CLOUD_AUTH_STORAGE_KEY`) — host decides, unknown = off.
Reuses `_injectScriptOnce` from **report.js**. Account page markup lives in
**render-help.js**; strip in **render-core.js** `render()`; version tag also in
**render-settings.js**; actions in **dispatch.js** (all typeof-guarded);
`cloudBoot()` in **boot.js** after `load()`, before first render.
⚠ Every async result lands through `_cloudRepaint()` — never call `render()` from
a cloud promise directly (rules 2/3). ⚠ Signed out = no library, no request;
harness 15b fails otherwise. ⚠ The server side (tables, RLS) is in
`supabase/*.sql`, NOT tested by the harness — `isolation-test.sql` every release.
Not probed at boot (optional subsystem). Harness 15a–15k, mutations M130–M141.
V127: `_cloudReadStoredSession()` also returns `issuedAt` (server time, plan.js);
`cloudCheckConnection` hands the profile row to `planNote()` (typeof-guarded).
V139: password sign-in. Both routes land through `_cloudSignedIn` + `_cloudAfterSignIn`
(unlock, profile read, push+pull) — never give one route its own copy. Forgot = the code
sign-in with `state.cloud.forgot`, then the "Choose a new password" card (`pwOpen`);
⚠ never Supabase's reset LINK (opens in Safari, not the installed app). The password
rule `cloudPasswordProblem` / `CLOUD_PASSWORD_HINT` must match the dashboard (min 8,
letters and digits). ⚠ A password is read from its box at request time only — never
state, storage or backup (78b). Card markup in **render-help.js** `renderCloudAccount`
(real `<form>`s, iPhone autocomplete hints); dispatch.js `handleDelegatedSubmit` cancels
every submit. Harness 78a–78d, M1344–M1357.
V140: Google. `cloudGoogleSignIn` / `cloudGoogleConnect` → `_cloudGoogleStart` opens a
window ⚠ synchronously inside the tap (iOS blocks a later one), then points it at
`signInWithOAuth` / `linkIdentity` (implicit flow — the client's default; don't switch
to PKCE without re-proving V139's routes). Google returns to **signin-done.html**
(`CLOUD_GOOGLE_RETURN_PAGE`; must be in Supabase's Redirect URLs), which posts the
#fragment to the opener (and a BroadcastChannel) and closes. `_cloudGoogleOnMessage`
→ `cloudGoogleReturn` (own origin, a tap waiting, not busy) → `setSession` → sign-in
lands through `_cloudSignedIn` as the others; Connect only updates `state.cloud.google`.
Disconnect (asked in place: `googleOff`) unlinks then refreshes the session, because
boot reads the connected address from the stored session (`_cloudGoogleEmail`).
Dashboard: Google provider ON, "Allow manual linking" ON, sign-ups OFF (3A).
Harness 79a–79e, M1358–M1379.
V144: SIGN-UP. `state.cloud.signup` = the Create card (and its code step) is showing;
`cloudCodeOptions(create)` is the one place the code request is built — ⚠ sign-in is
`shouldCreateUser: false`, ONLY the Create card creates (+ `data.terms_accepted_at`).
`cloudVerifyCode` while creating: `cloudIsNewAccount(user)` (two SERVER times:
confirmed vs last sign-in, within CLOUD_NEW_ACCOUNT_MS) → password card with `pwNew`
(no Cancel) + `welcome: 'due'`; an old account → `welcome: 'had'` (a line said after
the plan read, which clears the message). Google: a new account → `welcome: 'due'`.
`cloudMaybeWelcome()` (after the password save, and at the end of `_cloudAfterSignIn`)
calls plan.js `planShowWelcome` (guarded). Dashboard: "Allow new users to sign up" ON;
"Confirm signup" email template shows `{{ .Token }}`. Harness 83a–83c, M1486–M1514.
V145: ONE OWNER PER PHONE (rule 29). Section "V145: one owner per phone" after
`cloudUserId`: `cloudOwner` (memoised; `cloudOwnerSet` clears it), `cloudOwnerAllows`,
`cloudOwnerName`, `cloudPendingWords`, `_cloudOwnerLanding` (from `_cloudSignedIn`,
which now RETURNS whether the sign-in stands — callers apply their pwOpen / welcome
only then, else carry them in `state.cloud.handover.after`). `_cloudAfterSignIn`
stops while refused or asked (no profile read, no sync, no welcome). `cloudBoot`:
`_cloudOwnerFirstRun` (signed in → that account; else SYNC_STATE_KEY's userId),
then a stored login that isn't the owner's is dropped. `_cloudSweepLogin` (storage)
/ `_cloudForgetLogin` (+ the library). Section "V145: signing out (4A) and the
takeover (2A)" before the access code: `cloudSignOutAsk` (the button: one last
`syncPush` via `syncWhenIdle`, CLOUD_SIGNOUT_SYNC_MS at most, then
`cloudSignOutWarn` — feedback.js `openChoiceSheet` with `noCancel`),
`cloudHandoverGo` (counts AGAIN, then reset.js `resetHandover`),
`cloudHandoverCancel`, `cloudHandoverLanded` (boot, after the restart: reset.js
`resetTakeCarry`). Card markup: render-help.js `#cloud-handover`. Harness 84.
V148: THE LAUNCH SWITCH. Section "V148: the launch switch" before the render helpers:
`cloudWallOn` (config.js `REQUIRE_ACCOUNT[CLOUD_ENV]` — the product only — or
`WALL_TEST_KEY`, set by `cloudWallTestFromUrl` from ?wall / ?wall=off, called first in
`cloudBoot`; no cloud = false), `cloudWallShows` (no owner and not signed in, or a new
account's `pwOpen`+`pwNew`), `cloudSignedOutOwner` (wall on + owner + not signed in),
`cloudSignedOutBannerHTML` (the Jobs line), `cloudWallCreate` / `cloudWallSignIn` /
`cloudWallBack` (`state.wallStage`). ⚠ PETER'S RULE: decided only from what the phone
holds — never a network answer, never for a phone with an owner. `cloudPagesUnlocked`
is true wherever the wall is on (5A). Readers: **render-core.js** `render()` (the wall,
before the view chain) and `renderSessions` (the line); **plan.js** `_planOwnerUid`;
**boot.js** `updateSafeMoment`. Harness 87, M1637–M1660.
V161: SIGNED OUT FROM ANOTHER DEVICE. Section before `_cloudOwnerFirstRun`: `cloudClient()`
passes `global.fetch = _cloudFetch`, so EVERY library request (rest, rpc, storage, auth)
goes through it; a non-ok answer whose body carries `patgo_signed_out` (the database's
pre-request / photo rule — supabase/v161-signed-out.sql) for the token stored now →
`cloudSignedOutElsewhere()` (once: signed-in only) → `_cloudForgetLogin`,
`_cloudSignedOutPatch(CLOUD_SIGNED_OUT_ELSEWHERE_WORDS)` (shared with `cloudSignOut`),
toast. ⚠ The one cloud promise that repaints any view: gated by **sync.js**
`_syncSafeToRepaint` (stricter than `_cloudRepaint`; typeof-guarded). Readers of the
words: **sync.js** `syncErrorMessage`, **business.js** `businessTeamError`. The caller
still gets its own error. Owner untouched (V145 holds the jobs). Harness 100, M1951–M1967.
V162: ONE OWNER DECISION (third audit, 1). `_cloudOwnerResolve(uid, addr)` is the ONLY place a
phone gets an owner from a login: owner record → sync record (`_cloudOwnerFromSyncRecord`) →
refuse if jobs + `_cloudOwnerUncertain` → adopt only once `cloudOwnerSet` SAVES (jobs here).
Returns '' or the refusal words (`CLOUD_OWNER_UNCERTAIN_WORDS` / `CLOUD_OWNER_FULL_WORDS`);
sets `_cloudAdoptRefused`. Callers: `_cloudOwnerLanding` (sign-in) and `_cloudOwnerFirstRun`
(start, stored login only; signed out = sync record only) → `cloudBoot` → `_cloudOwnerRefuse`.
⚠ Never add an owner-setting path beside it — V161's start did and drifted (adopted B's
saved login over A's sync record). `cloudOwnerHeld()` (no owner + jobs + refused or uncertain)
→ `cloudWallShows` false: the wall never covers jobs no account may take (PETER'S RULE);
`cloudOwnerAllows` refuses everyone while `_cloudAdoptRefused`. SQL: `patgo_check_request`'s
`detail` MUST carry `status` AND `headers` (PostgREST parses both as required; without
headers → 500 PGRST121) — supabase/v162-signed-out-fix.sql; harness/pgrst-raise.js is the
PostgREST port the harness crosses. Harness 101, M1970–M1985.

### sync.js (~5600 ln) — cloud sync, PUSH AND PULL — v80–v93, V101 moves, V107 cloud delete, V108 cloud storage read, V128 stale-phone check, V145 owner, V149 job business, V151 minimum app version, V153 held in memory, V163 a business left, V164 the business view, V168 refusals per business
⚠ V168 (finding 5): a plan refusal is remembered PER BUSINESS (`_syncPlanRefusedKeys`: '' main, an
id, '?' a delete, '*' unknown → all). 2+ businesses (`_syncPlanMulti`): `_syncSkip` (this run's held
keys, recomputed after the push) — the push batches ONE business per batch (`_syncBizKey` =
business.js `jobBusinessKey`), a refused batch is noted and its business's other batches skipped;
records wait while '' is refused; photos (deletes and uploads) skip / note by their job's business.
ONE business: exactly V143 (any refusal pauses all — `_syncPausedAll`). `syncPlanRefusedFor(key)`
(plan.js lines); `syncPlanChecked` lets go each business plan.js `planLockedFor` says may work.
`syncPlanPausedWords` names them. Harness 108d; 82c (one business).
⚠ V164: `syncBusinessList(org)` — the ONE read of the synced tables that does not name an
account (rule 45): a business's jobs by org_id, keyset paged by (user_id, id)
(`_syncKeysetAfter`; a page edge not a uuid + safeId is never put in a filter — capped),
names from rpc business_people, photo counts per person. Its result goes ONLY to the Cloud
tab's memory (settings-actions.js `cj.biz`) — never to the pull, the sync state, storage or a
push. Harness 48a allows exactly this function; 103c proves nothing lands. `syncCloudJob(user,
id, org)` — one doc for the look-only sheet, named by its person (rule 45), checked like any
cloud doc, never kept.
⚠ V163: a business this account has LEFT (business.js DEPARTED_KEY) — `_syncSessions` leaves its
jobs out once its last delivery is over (`businessDepartedHeldIds`; one refused row fails the whole
batch, so every later sync would stop); its tombstones and photo deletes are never sent
(`businessDepartedAnyIds`); `_syncKnownIds` drops them (else the full listing calls them deleted
elsewhere, or comes back empty and stops every sync); `_syncPhotoMoves` skips them.
`_syncRunAs` reads the departures FIRST (`businessDeparturesMaybeRead`) and finishes a delivery
after the photos (`businessDeliveryFinish`); a refusal by the row rules / patgo_left_business owes
a departures read. `_syncJobBusiness` names the MAIN business (stored list) for a job with none —
so a job made for a business that removed you is delivered there or refused, never filed in your
own. `syncJobsSafety(fresh, list)` / `_syncPhotoJobs(list)` / `_syncPhotosPendingByJob(st, list)`
take an optional job list (3B judges a business left's jobs). Harness 102.
⚠ V151: `_syncRun` reads the minimum (`syncMinVersionRead` — rpc `my_min_version`, at most
every SYNC_MIN_CHECK_MS, at once after a start or a return: `_syncMinOwed` / `syncMinOwe`
from the resume listener) BEFORE anything else, then stops (stage 'version') when
`syncTooOld(uid)`; the run itself is `_syncRunAs` (split out unchanged). MIN_VERSION_KEY
{u, min, at} — a failed read keeps what was known; never known = open. ⚠ V153: what DECIDES
is `_syncMinHeld` (memory, per account) via `_syncMinFor(u)`; the stored key is only a new
start's copy until its read — never read the key directly to decide (a full phone can't
write it). `_syncMinSave` sets the held answer BEFORE the write. One read in flight is
shared (`_syncMinReading`). `syncDataClient()` calls `syncMinVersionRead` first (1A) —
it decides whether a read is due. ⚠ Every ON-REQUEST
cloud call (held answers, diff, photo thumb / download / look, job names, cloud tab, Cloud
Storage, bring back, cloud delete, verify) goes through `syncDataClient()`, never
`cloudClient()` — a new one must too (business.js `_bizClient`). Section "V151: the minimum
app version" before the V133 phone report: the words (team / solo — `businessList` n ≥ 2),
`syncVersionBannerHTML(where)` (render-core.js Jobs list, render-help.js Sync page),
`syncVersionUpdate` (dispatch `version-update`; boot.js `showUpdateBanner` puts in an update
arriving within SYNC_VERSION_LOOK_MS of the tap — state.sync.versionLookAt). Harness 90a–90d;
M1737–M1761.
⚠ V149 (rule 30): `_syncPushHalf` adds `org_id` to a job row from `_syncJobBusiness(s)`
(well-formed uuid only — one bad value would fail the batch); records / photo rows never.
A reading run ends with business.js `businessMaybeRead` (after the phone report; never rejects).
⚠ V150 (rule 30): `_SYNC_JOB_LIST_COLS` reads `org:org_id`; `_syncPull` collects it per listed
job (`orgs`) and, after the pages, calls `businessReconcileJobs(orgs, uid)` (held jobs removed
first); a change sets `changed`, so the push half sends the corrected doc. The resume
(visibilitychange) listener calls `businessReadOwe()` before its reading run.
⚠ V145 (rule 29): `syncActive` and `_syncRun` (stage 'owner', before anything is
read) refuse any account but the phone's owner. `syncOwnerPending(ownerId)`
(section before `syncSafetyText`) counts the owner's unsent jobs / photos /
other from the STORED bookkeeping (works while another account is signed in) —
it mirrors the three pushes' "would send" tests; keep them in step.
⚠ V128 (rule 27): section "the stale-phone check" before the push.
`syncCheckDue` (per table: jobs / rec / ph; `seenAllAt` = when a pull last
decided every row, cursor as stand-in) → `_syncCheckRun` (memo 1 h) →
`_syncStaleCheck` (keyset id lists, paged to an EMPTY page; empty list = failed
read) → `_syncCheckGone` → `_syncCheckSafetyCopy` (snapshots.js). `_syncRun`
passes `chk` {jobs, rec, ph, ask, at} to `_syncPull`, `_syncRecordsHalf` →
`_syncPullRecords`, `_syncPhotosHalf` → `_syncPhotoRowsPull`; each records its
table's `seenAllAt` only when unblocked. `_syncStateFor` starts a NEW account's
state seen-whole. Held "deleted-elsewhere" with no row at all → "use the cloud"
deletes (syncHeldResolve, `_syncHeldResolveRecord`).
⚠ V143 (rule 28): section "the server refusing a locked business's changes" before
`syncErrorMessage`. A refusal (`_syncIsPlanRefusal`: the word, or a bare row-level
refusal while plan.js says locked) → `_syncNotePlanRefusal` → `_syncPlanRefusedUid`
(per account, memory only). Noted from the jobs push (syncPush), records
(`records.error`) and photos (fail-soft catch). While `syncPlanRefused()`: `_syncRun`'s
`paused` — reads only (no records/jobs/photos up); Sync now (`manual`) tries once.
Cleared by plan.js `planNote` → `syncPlanChecked(true)` → `syncPushSoon`. Harness 82c.
⚠ V111: every table read names its owner — rule 18 (comment above
`_syncCurrentUserId`; harness 48).
V104: the settings_work row also carries `readingsCheck` (default ON — read
`!== false`) and `earthLimit` (normaliseEarthLimit); normalise / record / valid /
apply / diffs all list them.
Jobs (sessions) both ways while signed in. Change detection is a per-job
FINGERPRINT of what was last sent (SYNC_STATE_KEY, per account) — no edit
timestamp exists, so pull compares hashes, not times. Deletes (session
tombstones) send an emptied row both directions. Prune guard
(`syncPruneFilter`) + cleared-ids list (SYNC_PRUNED_KEY). v81: pull cursor
(`st.pulledAt`), held jobs awaiting a decision (SYNC_HELD_KEY), re-send set
(`st.resend`), `syncHeldResolve`. Sync page logic.
⚠ V101 (split): `_syncMovedOut` / `_syncMoveDestReady` / `_syncFetchMoveDests`
relax the fewer-items guard ONLY when every missing item is in the cloud doc's
`movedOut` and each job they went to is here, cleared, or fetched live in the same
page — then it comes down first (`_syncTakeJob`, window ignored). `st.ph.mv`
{photoId: jobId} queues cloud rows to re-point (`_syncPhotoMoves`, after the rows
pull, before deletes); the rows pull keeps an `mv` job over the row's. Written by
`syncNoteMoved` (session.js, via `syncWhenIdle`) and the pull's moved-out path
(`_syncNoteMovedInState`).
⚠ V103: a destination ON this phone is ready only when `_syncDestHolds` — its
local copy holds every item sent to it, or its own `movedOut` sends it on. A
stale copy (move into an EXISTING job) waits; the next run settles it.
`_syncMoveDestReady` takes `moves.to`.
**Touch to:** change what syncs, when, or how; add record kinds or photos.
**Coupling:** asks **cloud.js** who is signed in (`cloudAvailable`,
`cloudUserId`, `cloudClient`). Triggers: **storage.js** `saveSessions()` (one
line), **cloud.js** after sign-in, **boot.js** `syncBoot()` after `cloudBoot()`.
v81.1: EVERY trigger pulls before it pushes, the save debounce included — a push
must only ever follow a look (17m, M171). v81.2 adds two more: `syncNoteNav()`
from **dispatch.js**, on a real `state.view` change only, throttled; and an idle
backstop (`_syncIdleCheck`) that skips when hidden or offline. Prune guard/note called from **session.js** `pruneOldSessions()`;
backup hooks in **backup.js**; page markup in **render-help.js**
`renderCloudSync()` + `renderSyncHeld()`; actions `sync-push`,
`sync-resend-all`, `sync-pull`, `sync-keep-phone`, `sync-keep-cloud` in
**dispatch.js**. v81 WRITES APP DATA: adds, replaces and removes
`state.sessions`, and on a remote delete duplicates **session.js**
`deleteSession()`'s three sweeps (`archiveSessionStats`,
`photosDeleteForSessions`, `recordTombstone`) — deliberately, because
deleteSession ends in save()+render(). Keep the two in step (17f).
⚠ The hash is captured when the row is BUILT, not after upload (16f, M148).
⚠ Results land through `_syncRepaint()` — Sync page only, never over a focused
field (rules 2/3). ⚠ An applied row REPLACES the session object; it is never
edited in place (storage.js v69 encoding-cache trap, 17l, M170).
⚠ v81.2: FINGERPRINTS ARE CANONICAL (`_syncCanonical`). The `doc` column is
jsonb and Postgres re-sorts its keys, so hashing `JSON.stringify` output makes a
phone see its own pushed job as changed. The row is still SENT as
`JSON.stringify` — wire format and fingerprint are different jobs and must not
share a variable (M184). `SYNC_HASH_V` in **config.js** guards the stored
fingerprints; bump it whenever the calculation changes.
⚠ v81.2: pull results repaint the CURRENT screen (`_syncRepaintApp`), guarded by
`_syncSafeToRepaint()` and deferred to `_syncFlushRepaint()` when a field is
focused or a sheet is open. Push results still repaint only the Sync page.
⚠ v81.3: "on screen" is `state.activeId === id && state.view === 'entry'`.
activeId alone is NOT on screen — it survives going back to the jobs list (the
app remembers your last job). Leaving the job a change waits for is never
throttled in `syncNoteNav` (17x, M193, M194).
⚠ v81.4: `syncApplyWaiting()` ("Update now" on the entry screen's waiting line,
action `sync-apply-waiting`) sets `_syncAllowOpen` for ONE run and clears it
however the run ends (M195). Updates only — never deletes (M196).
⚠ v81.1: the job on screen (`state.activeId`) is JUDGED like any other — only
its APPLYING is deferred (`defer()`), and `state.sync.waiting` tells
**render-core.js** `syncWaitingBanner()` to say so. V81 skipped it before
deciding, so it was never held, so the push overwrote the other device's work.
Deciding and applying are different things; do not collapse them (17q, M180).
⚠ Held and push are mutually exclusive: nothing held is sent, and nothing in
`resend` is re-held. Break either half and the job can never sync again
(M173, M176).
⚠ v82: CLIENTS AND SITES through the `records` table (`SYNC_RECORD_KINDS`,
**config.js**). Own bookkeeping in `st.rec` (sent/gone/resend keyed by id, one
cursor, `kinds` — a changed kind list resets the cursor). `_syncRecordsHalf`
runs FIRST in a reading run only, and is fail-soft on its own: a records error
never stops jobs, and a failed records pull means no records push. Writes
`state.clients`/`state.sites` and saves via **storage.js** `saveSettings()`
directly (not save(), which would re-arm the trigger). ⚠ Hash the PROJECTION
(`_syncRecordDoc`), never the stored object — loadClients adds null fields on
reload (M198). Remote client delete does NOT cascade; `_syncTidyOrphanSites()`
moves dangling sites to Unassigned after a CLEAN pull only (4A). No trigger
change: every client/site write goes through save() → saveSessions() →
syncNoteSave, and 18r fails if anything else calls saveSettings().
⚠ v82: held entries carry `kind` (absent = job, V81). Clear/note are kind-aware;
the jobs push respects only kind 'session' holds. Page/dispatch key is
`syncHeldKey()`: bare id for a job, `client/<id>` / `site/<id>` for a record.
`syncJobDiff()` (pure, display text) + `syncHeldDiff()` (fetch on tap, action
`sync-held-diff`) → **render-help.js** `openSyncDiffSheet()`. The fetched doc is
never stored.
⚠ v83: INSTRUMENTS, PRESETS, TESTER IN USE through `records` (kinds
`instrument`, `preset`, `settings`). Writes `state.instruments` /
`state.activeInstrumentId` (then **instruments.js** `syncActiveInstrumentMirror`,
rule 7) and `state.itemPresets` (then **session.js**
`syncItemTypesFromActivePreset`, only if the preset in use changed). The
settings kind is ONE virtual row, `SYNC_INUSE_ID` (config.js), built from state
by `_syncRecordList` — every add/replace/delete path special-cases it; it is
decided LAST in a pull (`decideInUse`), agreement tracked in `st.rec.inUse`.
Cursor tag = kinds + `SYNC_SETTINGS_IDS` (`_syncRecordKindsTag`).
⚠ A remote instrument delete queues the frozen copy in `st.rec.freeze`;
`_syncFreezePending()` writes it from `_syncRun` AFTER the jobs pull (and at
`syncBoot`). Freezing earlier makes jobs the other phone already froze look
edited on both sides (19d, M231). The freeze itself is **instruments.js**
`freezeInstrumentOntoJobs()` — ONE helper for local and remote delete (19w).
⚠ `out.skip` = what the pull deferred (instrument open in the editor, a waiting
tester-in-use row); the records push skips it (M237). `_syncSafeToRepaint()`
also refuses `SYNC_NO_REPAINT_VIEWS` (config.js).
⚠ v84: REPORT SETTINGS, CERT COUNTER, TEMPLATES. Two more settings rows —
`SYNC_REPORT_ID` (report settings minus the counter, `decideReport`) and
`SYNC_CERT_ID` (the counter, `decideCert`: later `certSetAt` wins, else higher;
never held) — and kind `template` (`state.reportTemplates`). All hashed through
`_syncReportProjection` (normalised, counter stripped). 5A `_syncNothingMade`:
defaults / untouched starters / counter at 1 are never pushed while unsent.
While a report page is open (`REPORT_SETTINGS_VIEWS`, V117: either half) the two report rows are neither applied
nor pushed. Held cards: group 'rp' (`_syncRecordGroup(kind, id)`). Pull saves
through `_syncSaveLists()` — never `saveReportSettings()`/`saveReportTemplates()`,
which arm the trigger (21q, M292).
⚠ v86: GENERAL SETTINGS. Six more settings rows (`SYNC_GENERAL_IDS`, config.js),
each a projection (`_syncGeneralNormalise`) built fresh from state
(`_syncGeneralRecord`). WORK / FAILS / CSV / MULTIPICK: `decideGeneral` (records
rules + 5A, held with `_syncGeneralDiffs`). DESC: `decideDesc`, three-way merge
against `st.rec.descBase` (the list both last agreed — set only on equality or
after a send), never held. SQP: `decideSqp`, highest count wins, a later
`SQP_RESET_KEY` beats it, never held, never counted. ⚠ Both merged rows TAKE the
cloud's copy when only the cloud moved — merging then re-sends this phone's
order for ever (23f, M313). Open screens hold rows back (`SYNC_GENERAL_VIEWS`).
⚠ v94: the MULTIPICK row carries a slot's `qp` (Quick Pick tile) ONLY when set —
normalise, apply and diffs all three; a config with no tiles hashes as on V93.
Sync page group 'gs'. Couples to: storage.js (`readingTagForReason`,
`ensureAllCsvColumns`, `saveSettings`), sqp.js (`normaliseSqpHistory`,
`bumpSqpHistoryVersion`, `invalidateSqpRow`, `buildSqpHistory`), multipick.js
(`normaliseMultiPickConfig`), data.js defaults.
⚠ v88: PHOTOS UP, one way (`_syncPhotosHalf`, end of file). Runs LAST in a
reading run, after the jobs push; fail-soft on its own. File to Storage
(`{uid}/{photoId}.jpg`) THEN the `photos` row; `st.ph.sent[id] = {s, i}` only
after both (M355/M356). Candidates via `_syncPhotoJobs()` (reads photos.js
`state.photoMeta`): job syncs and is in `st.sent`, item still in it. Deletes:
ledger 'photo' entries + photos of jobs in `st.gone` — row marked deleted, file
removed, forgotten only after both. Prune guard (`syncPruneFilter`) also needs
every photo up (`_syncPhotosPendingByJob`).
⚠ v89: PHOTOS DOWN, rows only (`_syncPhotoRowsPull`, first step of the photos
half; own cursor `st.ph.pulledAt`, V83.1 pager shape). `st.ph.sent` now means
KNOWN in the cloud (own uploads + rows for jobs on this phone), entries
`{s, i, b?, t?, a?}`. Rows for jobs not here are skipped (R17); `st.ph.need`
(pushed by `_syncPull`'s add branch and `syncHeldResolve`) fetches them by job.
Deleted row → **photos.js** `photosRemoveQuiet` (no ledger). Deletes go to
anything known (5A), file AND `{uid}/{id}_t.jpg`. Previews: `_syncThumbUpload`
(photo → preview → row with `thumb`), `_syncThumbBackfill`. `_syncSave` points
`state.photoCloud` at `st.ph.sent` (`_syncPhotoCloudPoint`). Images come down
ONLY via `syncPhotoDownload` (session.js strip, report.js prompt); previews only
via `syncPhotoThumb` (strip open).
⚠ v90: the photo manager's entry points (callers: **settings-actions.js**).
`syncPhotoBrowse` = "Look in the cloud": photos rows (keyset by id) + five
`doc->>` fields of jobs NOT on this phone; returns data, writes NOTHING (rule 24).
V146 (1A): `syncJobNames(ids)` = the same five fields for named ids only — the
manager's open (`_pmNameJobs`) names its away jobs. Both share `_syncBrowseJobOf`.
`syncPhotoKnowForDelete` adds found photos to `st.ph.sent` so the normal delete
step takes them — it waits for `_syncRunning` (a run saves its own `st` and would
overwrite it). `syncPhotoThumb(id, hint)` accepts a found row's `{t}`.
⚠ v91: SAFE IN THE CLOUD. `st.conf[jobId]` = hash of the cloud copy as the
pull last READ it (set in `_syncPull` for every valid live row; deleted/
unreadable clear it; trimmed to jobs on the phone). `SYNC_CONF_V` (config.js):
a state without it clears the jobs cursor once. `syncJobsSafety(fresh)` —
held / unsent / photos / checking / safe; `fresh=false` reuses a hash while
**storage.js** `_encodedSessionCache` reuses the encoding (reads that const and
`_sessionSig` — keep their reuse test and this one identical). `syncPruneFilter`
is now safety-based (always fresh). `syncWhenIdle(fn)`. `_syncSafetyRepaint`
after every run repaints `sessions`/`jobManager` when the safe set moved.
`syncBringBack` (reads the rows, adds through `_syncTakeRows`/`_syncTakeJob`
like a pull-add, sets conf, `ph.need`, leaves the cleared list, and — v93 —
**session.js** `unarchiveSessionStats` ONLY for jobs that were cleared).
⚠ v92: THE LIGHTER PULL. `sessions.fp` (server column + `sessions_fp_guard`
trigger in **supabase/schema.sql**) = `syncHash(_syncCanonical(doc))`, sent by the
push in the same row. `_syncPull` pages read `_SYNC_JOB_LIST_COLS` (no doc);
`needsDoc` picks rows the fp can't settle, fetched by id (`_SYNC_JOB_DOC_COLS`)
before the page is decided; a light row reaches `decide` with no doc — every
doc-reading branch must be a needsDoc "yes" (the `!doc` guards). A blank fp =
download (V91 phones). `_syncConfirmPushed` reads id+fp after the push → conf
(4A). `syncVerifyJobs(ids)` reads real docs for **settings-actions.js**
`jobsRemoveAsk`; `syncPruneFilter(targets, verified)` (3B). Records untouched.
⚠ v92.1: `_syncPushHalf` FORGETS a session tombstone (ledger + saveTombstones)
when the job is live, or its SYNC_PRUNED entry is newer — a stale tombstone
fired on Remove from phone and emptied the cloud copy. `syncNotePruned` moves
an existing entry's date on. Harness 29g–29i, M447–M451.
⚠ v93: THE WINDOW (R21/R22). A job with no local copy and no tombstone comes down
only if `_syncJobBelongs(_syncPicks(row))`: dated within SYNC_WINDOW_DAYS
(config.js), an unreadable date, or `_syncRetestDue` (**session.js**
`retestStatus`). The list carries `_SYNC_JOB_PICKS` (date, retest fields as
`doc->>`); `needsDoc` and `decide` both check it — a light row MUST keep the
picks. Nothing is stored about jobs left behind (the cloud is the list).
`_syncRetestLook` runs in `_syncRun` after the jobs pull, once per calendar
month (`st.rtMonth`), fail-soft. `syncCloudList` (replaces `syncClearedLook`)
reads `_SYNC_CLOUD_JOB_COLS` incl. server columns `n_items`/`n_fails` and the
view `session_photo_counts` (**supabase/v93-archive.sql**). Harness 30a–30i,
M452–M474.
⚠ V107: `syncCloudDelete(ids)` — jobs NOT on this phone, from the cloud tab
(**settings-actions.js** `_cloudDelete`). HOLDS THE RUN LOCK itself (sets
`_syncRunning` to its own promise, inside `syncWhenIdle`), then: photo rows read →
sessions UPDATE (doc {}, fp null, deleted true; live rows only, `select('id')` says
which) → for those only: forget sent/conf/resend/held + SYNC_PRUNED entry, photos
into `st.ph.sent` + 'photo' tombstones → **photos.js** `photosDeleteForSessions`
→ release → a READING run (the photo half only runs in those). Never a session
tombstone or `st.gone` (a job back live would lose its photos). Rows before photos
— never the other order. Harness 44a–44i, M726–M739.
⚠ V108: `syncCloudStorage()` — Cloud Storage's read, LISTS only (R17): `id,doc_bytes`
for every live job (sizePage), the view with `b` (bytesPage), then
`_SYNC_CLOUD_JOB_COLS` for the CLOUD_STORAGE_TOP biggest only (one `in` request).
Server columns from **supabase/v108-storage.sql**; "column does not exist"
(42703) → `needsUpdate`. Memory only. Harness 45a–45d, M740–M745, M758.
⚠ V166: `syncMyStorage()` (rpc my_storage) and `syncBusinessStorage(org, full)`
(business_storage; full: + business_people names, fail-soft, + business_biggest_jobs)
— **supabase/v166-storage.sql**, SECURITY INVOKER (they count only what the reader
may read). RPCs, not table reads: rule 45 / 48a untouched. Missing function
(PGRST202 / 42883) → `needsUpdate`. Memory only. Harness 105a–105e, M2061–M2078.
⚠ V172 (Recently deleted): every Cloud-tab / Cloud Storage delete is `syncCloudDelete` →
`_syncCloudDeleteRun` → rpc bin_job per job (**supabase/v172-recently-deleted.sql**): the cloud
keeps the job + photo FILES 30 days, marks the photo rows, leaves the deleted marker whose doc
is only {binnedAt, binnedBy, binnedRole}. No photo tombstones any more; no V172 SQL → needsUpdate,
nothing deleted (never the old update). The pull reads who from `_SYNC_JOB_BIN_PICKS` (doc
fields, no column — ⚠ the light row passed to `decide` must carry binBy/binRole) → `_syncBinOf`.
A binned marker: clean copy → `_syncApplyRemoteDelete(id, true)` — NO session tombstone and
NEVER st.gone (the photo half deletes the files of st.gone jobs) — `out.binned` → the toast
(`_syncBinNotice`) and the Sync line; unsent work → resolved, not held: the push sends it and
the cloud's bin_catch keeps it in the bin entry (O-d). A restored row is a job from the cloud
(the V93 window). `syncBinJob(holder, id, org)` (someone else's — the Owner), `syncBinList`,
`syncBinRestore(n)` (+ a reading run), `syncBinForget(n)`; refusals `patgo_bin_*` →
SYNC_BIN_CODES. Harness 114a–114c, 114f; 44 re-aimed; M2305–M2324.
⚠ V167: `syncCorrectJob(holder, id, org, changes, reason)` — rpc correct_job
(**supabase/v167-corrections.sql**, SECURITY DEFINER: the ONLY way anyone changes a
job they don't hold; it checks role / own / locked / fields / `from` / reason itself).
Refusals `patgo_correct_*` → `code` (SYNC_FIX_CODES only); missing → `needsUpdate`.
Touches nothing on this phone. `_SYNC_CLOUD_JOB_COLS` + rep / cor picks →
`_syncRedo` (row.redo). Harness 106a–106f, M2079–M2104.
Not probed at boot (optional subsystem). Harness 16a–16n, 17a–17z, 18a–18r,
19a–19w, 20a–20f2, 21a–21q, 23a–23l, 25a–25n, 26a–26q, 27a–27m, 28a–28i and
29a–29i and 30a–30i, mutations M142–M295, M306–M325, M355–M395, M396–M418, M419–M434, M436–M451, M452–M474.

### plan.js (~1000 ln) — the plan: trial end, grace, the lock, paying — NEW V127 — OPTIONAL SUBSYSTEM

**V180.** billingOwn(): whose plan the Subscription page is about when the main business is somebody else's — must agree
with the database's `_billing_org` (billing_context → the payment functions).
What the signed-in account's plan means on this phone: `planStatus()` (pure:
none / paid / trial / ending / grace / locked), the record (PLAN_KEY, per
account, never backed up), `planGate()` (rule 26), the Jobs list line and the
Account page line (`planBannerHTML` / `planAccountHTML`), the two sheets
(`planMaybePrompt`, once each per ending, Jobs list only), Renew now
(`planRenew` → PLAN_RENEW_URL or the email), and `planRefresh()` (its own
profiles row, `.eq('id', uid)`).
**Touch to:** change grace/warning lengths (config.js constants), the words, what
the lock blocks (rule 26), or paying (V142, below).
**Coupling:** constants in **config.js** (`PLAN_*`); signed-in id and the stored
sign-in's server issue time from **cloud.js** (`cloudUserId`,
`_cloudReadStoredSession().issuedAt`); cloud.js `cloudCheckConnection` feeds
`planNote()`; quiet-moment helpers `_updateSheetOpen` / `_updateFieldHeld` from
**boot.js**; `openChoiceSheet` (feedback.js); `exportAllOpen` (exportall.js);
banner placed by **render-core.js** `renderSessions`, account line by
**render-help.js**; `plan-renew` in **dispatch.js**; `planBoot()` from boot.js
after the first render, good load only. Reset: PLAN_KEY is 'account' (reset.js).
⚠ Loads AFTER sync.js: sync.js must follow cloud.js directly (16n).
⚠ Time = max(phone clock, server time seen); the phone clock never ratchets the
record (65h). ⚠ The visibility hook only when signed in (16a counts listeners).
Harness 65a–65i, 65f; mutations M1073–M1108.
V142: PAYING. `billingSubscribe` (the choice: PLAN_PRICES.year first) → `billingCheckout`
/ `billingManage(flow)` → `_billStart`: ⚠ the window opens SYNCHRONOUSLY in the tap, then
`cloudClient().functions.invoke('billing-checkout' | 'billing-portal')` and the window goes
to the Stripe URL (only `checkout.`/`billing.stripe.com`). Back via **billing-done.html**
→ `billingReturned` (own origin, only while `state.billing.pending`) → `_billConfirm` re-reads
`my_billing` (BILLING_CONFIRM_DELAYS) until the DATABASE says paid — never trust the window.
`billingRead` (rpc `my_billing`) also feeds `planNote`, so paying lifts the lock at once.
`state.billing` is in memory, per uid (`_bill`). `planRenew` → the choice (or the card form
when past_due) while `billingAvailable()`; the email only where there is no cloud.
`billingView()` = the Subscription page's words (markup: render-help.js); `billingRowStatus()`
= the Settings row (render-settings.js). Opened → `setView` (session.js) calls `billingRead`.
Actions in **dispatch.js**: billing-subscribe / -manage / -card / -cancel-wait (guarded).
Server: **supabase/functions/** (below). Harness 81a–81c, 81e; M1393–M1420.
V143: ENFORCEMENT. Record keeps `lapsedAt` (server's lapsed_at — all three reads: planRefresh /
cloud.js `cloudCheckConnection` read `profiles` with `select('*')`; `billingRead` passes it);
`planStatus` = `_planPhase` + `unchecked` (PLAN_CHECK_DAYS, never comped/locked). Held →
`planShowUnchecked` / Check now (`planCheckNow`, `plan-check` in **dispatch.js**). ⚠ Mutual
coupling with **sync.js** (rule 28): `planNote` → `syncPlanChecked(!planLocked())`;
`planLineText` reads `syncPlanRefused()`; sync.js calls `_planRepaint`. Each typeof-guarded.
Harness 82a–82c; M1440–M1477.
V144: the welcome (`planShowWelcome`, called by **cloud.js** `cloudMaybeWelcome`) and the
thank-you (`planShowThanks`), both `_planHappySheet` (feedback.js `_openSheet`; style
`.plan-happy-body` in styles.css). Thank-you OWED = `thanksDue` in the PLAN_KEY record
(set by `billingReturned('paid')`, carried by `planNote`), shown by `planMaybeThank` once
the record reads paid: `_billConfirm` / `billingRead` on the Subscription page, else
`planMaybePrompt` on the Jobs list. `planTrialDaysLeft` / `planTrialWords` = the Account
line (render-help.js). ⚠ PLAN_TRIAL_DAYS (config.js) must match handle_new_user's 30 days
(83e). Harness 83b–83d, M1515–M1525.
V148 (4A): `planRecord` falls back to `_planOwnerUid()` — the owner's record while
**cloud.js** `cloudSignedOutOwner()` (wall on only; the test site is unchanged).
`_planSignedOut()` turns the line's button, the Account line and the two sheets' first
choice into Sign in (`settings-page` → cloudAccount). Harness 87d, M1652–M1655.
V168 (per-business lock, 5A 6A): someone in 2+ businesses (`_planMulti`) — `planStatusFor(job |
{businessId} | id)` = the job's business's plan (business.js stored `p/te/la`) with the ACCOUNT
record's checkedAt (30-day hold); unknown → `planCurrent()`. ONE business: always the account
record (a payment updates it first). `planGate(job)` (null = account): every gate site passes its
job — session.js (save/pass/fail/copy/repeat/move/dup), multipick.js, report.js, createSession
`{businessId: businessNewJobTarget()}`, dispatch new-session `{businessId: businessForInitial()}`.
`planShowLockedFor(b)` names it (Owner+main Renew / Owner non-main Business page / member Check
now). 6A: `planNagBusiness()` (owned, and jobs here or n≥2, worst state) drives `planBannerHTML`,
`planAccountHTML`, `_planMaybePromptFor` (keyed id:lockAt); `planJobLineHTML(sess)` = the job's
quiet line (render-review.js Overview). `planRefresh` and `billingRead` also call business.js
`businessPlansRead`. ⚠ sync.js `syncPlanRefusedFor` / `syncPlanChecked` (per business). Harness
108a–108c; M2113–M2152.
V169 (seats, 3A 4A): `billingSeats()` = the MAIN business's paid seats (business.js
`businessSeatsFor`, Owner only); `billingPriceWords(every, n)` = the price with seats
(config.js PLAN_PENCE) — Subscribe's choice, the subscribed title. `billingRead` also calls
`businessSeatsRead`. Switch (3A): `billingSwitchStart` (sheet; not past_due / cancelling —
billingView actions `toYear` / `toMonth`, buttons in render-help.js) → `billingSwitch` →
function `billing-switch` (no window) → `billingRead`. Harness 109c; M2175–M2180.
V169.1: the Stripe wait ends by itself — `_billWatch` (window seen closed, 1 s), `_billOnBack` (focus /
pageshow / visible, after BILL_BACK_MS; never 'switch'); the button says Done. Harness 110b.

### business.js (~1,580 ln) — every job knows its business; V150 moving one; V155 invites + people; V156 devices; V157 approvals — NEW V149 — OPTIONAL SUBSYSTEM

**V180 — the paid seat rule (R90).** businessAside() / businessIsAside(b): the person's own business put aside, worked
out from the stored list alone (role, n, p). ⚠ Any list of businesses offered for NEW work goes through businessHoldable().
⚠ A job with no businessId is the MAIN business's, and the cloud now moves the main one by itself: _bizMainMoved (called by
businessFromRows) names such jobs for the old one first. A new job made FROM a job asks businessAsideStop(sess).
The same rule in the database: supabase/v180-paid-seat.sql `_own_aside` — change one, change both.
The owner's businesses (BUSINESSES_KEY `{u, at, list}`, read via rpc `my_businesses`),
New job's "For:" (`businessForHTML` / `businessNewJobPick`, LAST_BUSINESS_KEY — 2+ only),
the compare key (`jobBusinessKey`, rule 30), and the Business page
(`renderCloudBusiness`, `businessRefresh`, `businessRename` → `openNameSheet` →
rpc `set_business_name`, Owner only).
V168: each business's own plan — rpc `my_business_plans` → `businessPlansApply` (p/te/la on each
stored business; a missing one forgets its plan) → `syncPlanChecked` + `_planRepaint`; read in
`businessRead` and by plan.js. 5A: `businessLockedForNew` (plan.js `planLockedFor`) greys an
ended business in For: (unless all have ended), `businessForInitial` skips it,
`businessNewJobTarget` = the pick without recording it (the Start gate). Harness 108b, 108d.
V169 (seat billing): rpc `business_seats` → `businessSeatsFromRows` (memory `_bizSeats`, never
stored) — read LAST in `businessRead`. Paid = `businessPaidRole` (Engineer / Team leader).
Words: `businessSeatCostWords` / `businessRoleCostTag` / `businessInviteCostLine` (invite),
`businessRoleChangeTag` (Change role), `businessRemoveSeatLine` (Remove), `businessSeatsHTML`
(the Owner's block in the card), `businessSeatChangeWords` (⚠ keep in step with
supabase/functions/_shared/billing.js `seatChangeWords` — the email). 4B: `businessSeatNews` /
`businessSeatNewsBannerHTML` (render-core.js Jobs list, after leftBanner) / `businessSeatsSeen`
(rpc `seats_seen`; dispatch `biz-seats-seen`). `_bizCall` → `businessSeatsNudge()` (function
`billing-seats`, fire and forget) after any BUSINESS_SEAT_CALLS step. Harness 109a–109b;
M2153–M2174.
**Touch to:** change who is asked For:, the page's words, how often the list is read
(BUSINESS_READ_MS), or the V150 move (Change… / approval) — it belongs here.
**Coupling:** keys in **config.js**; sync.js calls `businessMaybeRead(c, uid)` on
READING runs (last, never rejects) and sends `businessId` (rule 30); session.js
`createSession` / split / `_dupJobBuild` / `moveToSameBusiness`; render-core.js draws
For: (`${typeof businessForHTML…}`) and routes `cloudBusiness` (fallback: Account page);
dispatch.js `nf-business` (change, no repaint), `nf-submit` reads `#nf-business`,
`biz-refresh` / `biz-rename`; data.js catCloud + SETTINGS_PAGE_META (icon `briefcase`,
icons.js); render-settings.js `settingsPageVisible` / subtitle (`businessRowStatus`);
setView (session.js) reads on every open. Reset: both keys 'account'; a takeover
clears both (not in RESET_HANDOVER_KEEP). ⚠ The list is the phone OWNER's whatever the
sign-in (sync runs only as the owner). ⚠ `_bizRepaint` never paints under the name
sheet. Harness 88a–88f; M1661–M1695.
V150 (second half of the file): the list is OWED on every start and return to the front
(`_bizReadOwed`, `businessReadOwe`); `businessRead` also reads rpc `my_job_moves` →
JOB_MOVES_KEY (`businessMovesLoad` / `businessMoveFor`, then `businessMovesSweep` drops a
waiting request whose job is locked / certified); `businessReconcileJobs` (rule 30);
Job settings' card (`businessJobCardHTML`, drawn by render-review.js `renderEditSession`)
and the Change… sheet (state.bizMove — `businessMoveOpen/Pick/Back/Go/Close`,
`renderBusinessMoveSheet`; buttons only, so it renders itself) → rpc `move_job`
('moved' | 'waiting'; `patgo_move_gone` = not in the cloud → changes here only);
Cancel request → rpc `cancel_job_move`. **Coupling:** dispatch.js `biz-move-*` and
`edit-session` (→ `businessJobSettingsOpened`); session.js setView clears state.bizMove;
state.js declares it; reset.js JOB_MOVES_KEY 'account'; storage.js `_sessionSig`
(businessId). Harness 89a–89f; M1697–M1736.
V151: every cloud call here goes through `_bizClient()` (sync.js `syncDataClient` — a phone
below the minimum app version reads and writes no businesses or moves).
V155 (third part of the file): invites, roles, people — memory only, nothing stored.
`businessRead` also reads rpc `my_invites` (`_bizMine`; a change repaints the Jobs list via
`_bizJobsRepaint`); `businessRefresh` also reads `business_people` + `business_invites`
(`_bizTeam`). Sheets: invite (role choice for an Owner → name → address, `openNameSheet`
inputType 'email') → rpc `invite_member` → Share (`navigator.share`, else clipboard, else
info sheet); `cancel_invite`; Join (asks "main business?") → `accept_invite(i, make_main)`;
`decline_invite`; `set_member_role` (Owner); `set_my_member_name`; `set_main_business`.
Errors → `businessTeamError` words. `BUSINESS_OFFER` must match the SQL's `_may_offer` (94f).
⚠ The rpcs return `business_id`, never `org_id` (50d: only sync.js names org_id).
**Coupling:** dispatch.js `biz-invite*` / `biz-join` / `biz-decline` / `biz-role` /
`biz-myname` / `biz-main`; render-core.js draws `businessInviteBannerHTML` on the Jobs
list (phone tab); feedback.js `openNameSheet` inputType; plan.js `planIsMember` reads
`businessDefault()` (8A); styles.css `.biz-*`. Harness 94a–94f; M1825–M1855.
V156 (fourth part): devices — memory only (`_bizDev`). Your devices page
(`renderCloudDevices`, view `cloudDevices`, reached from the Account page's
`#cloud-devices-open`; Back = settings-page cloudAccount, not back-to-settings) reads rpc
`my_devices`; Sign it out → confirm → rpc `sign_out_device`. ⚠ These use `_bizDevClient()`
= cloudClient(), NOT `_bizClient()` — account-level, works below the minimum (R61).
`_bizCall`'s catch hands `patgo_phones_behind` / `patgo_your_phones_behind` to
`businessHeldUp` (invite → `business_devices_behind(o)`, Join → `my_devices` behind only),
which names them on `openChoiceSheet` (feedback.js `opts.lines`); unreadable → V155 words.
`BUSINESS_DEVICE_KINDS` must match the SQL's `_device_kind` (95f).
**Coupling:** render-core.js routes `cloudDevices` (unlocked only); session.js setView reads
on open; render-help.js `renderCloudAccount` draws the button; dispatch.js `dev-refresh` /
`dev-signout`; styles.css `.dev-*`, `.choice-sheet-lines`. Harness 95a–95f; M1856–M1883.
V157 (fifth part): the Approve / Refuse screen — memory only (`_bizWait`). `businessRead`
also reads rpc `business_waiting_moves` (after `my_invites`; a change repaints the Jobs list
and the Business page). The section sits in each card (`businessWaitingHTML`, approver roles
only); Jobs list lines `businessWaitingBannerHTML` (approver, See → cloudBusiness) and
`businessDecidedBannerHTML` (the asker, once — `tell` on JOB_MOVES_KEY entries, set by
`businessMovesFromRows` when a request this phone knew as waiting comes back moved / refused;
OK → `businessMovesTold`). Approve / Refuse → `openConfirmSheet` → `_bizCall('decide_job_move')`
(through `_bizClient`, the minimum version) → re-read. `patgo_move_stale` detail
'status|name|you' → `businessStaleWords` (via `businessTeamError`). `businessMoveLine` names
who decided (`by`, from my_job_moves `decided_name`).
**Coupling:** render-core.js draws `waitBanner` / `decidedBanner` after the invite line;
dispatch.js `biz-approve` / `biz-refuse` / `biz-told`; styles.css `.biz-wait*`.
Harness 96a–96f; M1884–M1914.
V159: Office never HOLDS a job. `businessHoldable` (every business but Office) feeds For:
(`businessNewJobChoices`), Change… (`businessMoveTargets`) and the starting choice;
`businessChoices` (all) still decides whether the Job settings card shows. A job made from
a job → `businessForCopy` (session.js split + `_dupJobBuild`). Office card line
`businessOfficeLine`; no Make main there. Join as Office → `openConfirmSheet` (no main
question); Change role to Office → `businessRoleOfficeAsk` → `businessRoleSet`. The database
enforces it all: supabase/v159-office.sql (org_stamp re-files, move_job / decide, Join,
Change role, Make main). Harness 98a–98f; M1924–M1937.
V160: Join rechecks the business's phones (database: supabase/v160-join.sql — accept_invite,
own phones then org_phones_behind → `patgo_team_phones_behind`). `_bizCall` sends that code
on accept_invite to an info sheet (`_bizTeamBehind`, `businessJoinTeamBehindWords` — the
business named, no device read); `_bizHeldUp` (V156's device sheet) never matches it.
Harness 99a–99f; M1938–M1950.
V163 (sixth part): leaving and removing. DEPARTED_KEY {u, list} (config.js; reset 'account';
storage.js unreadable-key list) — `businessDeparturesLoad/Save` (held in memory first),
`businessDeparturesFromRows` (rpc `my_departures`: the cloud's job ids + this phone's —
businessId, or no businessId while the departed business was main by the stored list, so
`businessRead` reads the departures BEFORE `my_businesses`; marks only never-sent jobs).
Phases deliver → settle → done. ⚠ sync.js reads it: `businessDepartedHeldIds` (left out of
_syncSessions — every phase but an open, unexpired delivery), `businessDepartedAnyIds` (no job or
photo delete ever sent; out of the full listing's "known"). `businessDeparturesMaybeRead` runs at
the START of every sync run (owed at start / resume / after a refusal; every run while a departure
is open; else BUSINESS_READ_MS). `businessDeliveryFinish` runs after the run's photos: an open
delivery with nothing left to send → rpc `finish_delivery`; then `_bizDepSettle` (3B: removes the
shield-safe jobs via session.js `removeJobsFromPhone`, locks the rest). 5B: `_bizDepTellSoon`
(sheet on the Jobs list only, at a safe moment; session.js setView calls it) and
`businessDepartedBannerHTML` (render-core.js `leftBanner`). Read-only: `businessJobLeft` /
`businessJobLeftLine` — session.js `saveSessionEdits` and `unlockActiveSession`,
`businessMoveBlockReason`, `businessJobCardHTML`. Remove (`businessMayRemove` = BUSINESS_OFFER;
`businessRemoveStart` → rpc `member_devices` → choice sheet → `businessRemoveGo`, deliver flag) and
Leave (`businessLeaveStart` → rpc `leave_business` → a sync run). Words: patgo_member_gone,
patgo_owner_leave. Database: supabase/v163-leaving.sql. Harness 102a–102f; M1986–M2018.

V170 (R81) — the business's certificate: `CERT_BIZ_KEY` (config.js) via `businessCertLoad/Save`;
`businessCertReadOnly` (render-settings.js `renderSettingsReport`); `businessCertMode` /
`businessCertFetch` / `businessCertTake` (report.js); `businessCertNoteSave` (storage.js
`saveReportSettings` — Owner / Office edits owed); `businessCertRead` chained LAST in `businessRead`
(send owed → `cert_seen` for a business of one → `business_cert` → apply via storage.js
`_writeReportSettings`, ⚠ never saveReportSettings — that owes it back). Database:
supabase/v170-certificates.sql. Harness 111a–111f; M2212–M2246.

V171 (R82): `businessCertModeOrg(id)` (businessCertMode by a business id — report.js produceCloudReport);
`businessCertHidden(sess)` (an Engineer in a team — render-review.js Overview / Reports list, session.js
reminders), `businessReportsHidden()` (render-core.js Reports button), `businessTeamEngineer()` (session.js
`unlockedReminderAt` — 8B, render-settings.js reminders page). session.js `lockJobFinishAsk` / `lockJobFinish`
(dispatch 'finish-lock'). settings-actions.js `cloudLockFilter` + `cloudJobsModel` lockf (dispatch
'cloud-lockf'). render-review.js `renderOverviewCertHTML`, `certMadeLineText`, `renderCloudLockChipsHTML`.
Database: supabase/v171-office-certs.sql (`cert_stamp`). Harness 112a–112g; M2247–M2296.
V171.1: a cloud job with no tester copy → sync.js `syncCertTester` (rpc `cert_tester`, supabase/v171-1-tester.sql —
the HOLDER's saved instruments) before anything else is asked. Harness 113a–113c; M2297–M2304.
V173 (R84): DELETE REQUESTS — section at the END of the file. `_bizDel` {u, decide, mine, told} memory
only, read by `businessDelRead` (rpc `delete_requests`, in `businessRead`'s chain); refusals told once
(`businessDelTell` → rpc `delete_requests_told`). Owner: `businessDelWaitingRowsHTML` inside
`businessWaitingHTML` (+ the banner counts them); `businessDelApprove` → render-review
`openCloudDeleteSheet` → sync.js `syncBinJob` (bin_job closes the request); `businessDelRefuse` →
rpc `refuse_job_delete`. Asker: `businessDelAsk` / `businessDelCancel` (rpc ask_job_delete /
cancel_job_delete via `_bizCall`). Words in `businessTeamError` (patgo_delreq_*). Database:
supabase/v173-delete-requests.sql. Harness 115a–115j; M2351–M2386.

### drift.js (~330 ln) — jobs drift to the cloud — NEW V174 — OPTIONAL SUBSYSTEM
Which jobs leave the phone by themselves (`driftCandidates`: >DRIFT_AGE_DAYS old, `driftFinished`,
not a chased retest, not seen in DRIFT_SEEN_DAYS, not on screen, safe), the step (`driftAfterSync`:
gap → syncVerifyJobs → syncWhenIdle → candidates AGAIN + syncPruneFilter(verified) → `_driftRecord`
→ session.js `removeJobsFromPhone`), the seen map (`driftTouch`), the summary list (`driftShown`,
`driftForget`), the Jobs list's line + group (`driftNoteHTML`, `driftGroupHTML`), the look
(`driftOpen` → settings-actions.js `_cloudLookStart(row,'mine','drift')`), Phone Storage's switch
(`driftSectionHTML`, `driftSetOn`).
**Touch to:** change what drifts, how fast, what the Jobs list says about it, or the switch.
**Coupling:** keys + DRIFT_* in **config.js**; started by sync.js `syncPush` (after a good run,
none queued); `driftTouch` from session.js `openSession` and sync.js `_syncTakeJob`; settings-actions.js
`tidyModel` (`out.drift` → photos only, 7A), `cloudLookBring` / `_cloudLookRead` (`look.from 'drift'`);
render-core.js line (after tidyBanner) + group (end of `renderSessionsListAreaHTML`; replaces
"No jobs yet" when all drifted); render-settings.js Phone Storage (`drifting` hides the job age);
dispatch.js `drift-open`, `drift-note-dismiss`, change `drift-toggle`; plan.js `planLocked`;
reset.js (ON 'settings' + handover keep; SEEN/LIST/NOTE 'work'); storage.js guard classes.
⚠ Rule 27: no Map from syncVerifyJobs → nothing drifts. ⚠ The summary is written BEFORE the
removal (rule 5). ⚠ The list is keyed to the account (`u`) — another's never shows.
Harness 116a–116j; M2387–M2425. Tests 25 / 28 boot with drift OFF (they test V91 by hand).

### places.js (~690 ln) — one shared client and site list per business — NEW V176 — OPTIONAL SUBSYSTEM
The lists as last read + what's still to send (PLACES_KEY `{u, at, rows, q}`), one business's list as shown
(`placesOf` — rows with `q` laid over; parsed once per stored string), whose list a job uses (`placesOrgOf` /
`ForJob` / `ForNew` — '' = the person's own), adding by starting a job (`placesLearn`), notes
(`placesSetNotes`, `_placesJoin`), sending (`placesSend`: in order, the store re-read at every step), reading
(`placesRead`), leaving (`placesKeep`), Settings → Clients' shared page and sheets (`renderPlacesPage`).
**Touch to:** change the shared list, its page, who may do what on the phone, or how notes are kept.
**Coupling:** clients.js `jobPlaceRefs` / `siteForSession` / `clientNameForSession`, the seed and Rebuild (skip
its jobs); render-core.js New job's suggestions, notes and hint; render-review.js `jobPlaceNames`, `ef…OptionsHTML`,
the site-notes card and sheet (`siteNotesSheet.org`); session.js `saveSessionEdits`, setView clears its sheets;
business.js `businessRead` (read LAST; `placesKeep` right after the list), `businessMaybeRead` (sends what's
owed), `businessTeamError` → `placesErrorWords`, the card; csv.js; bugreport.js (names scrubbed); reset.js
'work'; storage.js guard; state.js `placesUI`; dispatch.js `places-…`. Uses business.js's `_bizCall` / `_bizClient`.
⚠ A list is ON only once it has an entry — off, everything is V175. ⚠ A note is never cut or dropped silently:
`w` = what it was written over; too long when joined → `hold`. ⚠ Everything answers "off" without business.js.
SQL: supabase/v176-shared-lists.sql. Harness 120a–120j; M2474–M2531.
V188: rows carry `cn cp ce r e` (+ `db da`) through clients.js `withPlaceDetails`; the sheet sends changes with rpc
`place_details` (`placesDetailDiff` → `{d, was}`; a clash puts theirs back in the sheet); an Engineer sets a site's contact
only (26A — the form gets `regular = manage`). Details need a signal; notes still don't. Share carries them.
SQL: supabase/v188-place-details.sql (re-makes `business_places()` and `places_share` — re-running v176 puts the old back).
Harness 133c–133d.

### kit.js (~550 ln) — a business's shared presets, fail reasons and multi-picks — NEW V177 — OPTIONAL SUBSYSTEM
The lists as last read (KIT_KEY `{u, stamp, rows, pick}`; parsed once per stored string), one business's setup
(`kitOf`), what a job uses (`kitForJob`), the preset in use (`kitPresetOf` / `kitPick`), reading (`kitRead` — the stamp
goes with it, "same" = nothing sent), leaving (`kitKeep`), the Shared setup page (view `businessKit`,
`renderBusinessKit`), its add / edit and Share sheets, the Business card and the line on the person's own pages.
**Touch to:** change the shared setup, its page, or who may do what with it on the phone.
**Coupling:** session.js `jobPresets` / `jobItemTypes` / `jobFailReasons` / `jobReasonTag` / `jobMultiPick` — the ONLY way
the test screen, fail sheet and bulk Type get these lists (never state.itemTypes / failReasons / multiPick, which are the
person's own); render-core.js (entry, switcher, fail sheet, readings sheet, the view route), render-review.js (bulk Type),
multipick.js `jobMultiPickSlots` (`activeMultiPickSlots` = the own ones), sqp.js (the frozen row's key), session.js
`switchPresetFromSheet` / `stripFailReasons`; openSession and setView `kitThaw`; business.js `businessRead` (`kitKeep`
right after the list, `kitRead` last), `businessTeamError` → `kitErrorWords`, the card; settings-actions.js
`settingsBackNav` → `kitBack`; bugreport.js, reset.js 'work', storage.js guard, state.js `kitUI`, dispatch.js `kit-…`.
⚠ FROZEN while a job is on the test screen: tiles and sheet rows name a multi-pick by number. ⚠ Each of the three is on
by itself. ⚠ `kitKeep` clears the stamp with the rows. Never under a tutorial or on the example job.
SQL: supabase/v177-shared-setup.sql (who may: V176's `_place_gate`). Harness 121a–121j; M2532–M2604.

### words.js (~730 ln) — a business's shared descriptions, and likely typos — NEW V178 — OPTIONAL SUBSYSTEM
The lists as last read (WORDS_KEY `{u, orgs: {business: {n, rows}}, q, ok}`; parsed once per stored string), one list
(`wordsOf`), what a job uses (`wordsForJob`), a new word (`wordsLearn` → `q` → `wordsSend`), reading only what is newer
(`wordsRead` — `n` goes with it), leaving (`wordsKeep`), the Shared descriptions page (view `businessWords`), the Business
card, the line on the own page. And the typo finder (`typosFind`: TYPO_KNOWN + data.js DEFAULT_DESCRIPTIONS), its card
(`typosHTML`) on the own page and the shared one.
**Touch to:** change the shared descriptions, what counts as a typo (add a real word to TYPO_KNOWN), or who may fix.
**Coupling:** session.js `jobDescriptions` (the lists `computeSuggestions` uses, in order) and `addDescriptionIfNew(desc,
sess)` (⚠ pass the job, or the word goes on the person's own list; an import passes none on purpose); multipick.js;
business.js `businessRead` (`wordsKeep` after the list, `wordsRead` last), `businessMaybeRead` (owed words),
`businessTeamError` → `wordsErrorWords`, the card; render-settings.js `renderSettingsDescriptions` + the row's subtitle;
render-core.js (the route); settings-actions.js `settingsBackNav` → `wordsBack`, `descRenameAsk` / `descFilter` (reused);
bugreport.js, reset.js 'work', storage.js guard, state.js `wordsUI`, dispatch.js `words-…` / `typo-…`.
⚠ Nothing here speaks or asks during a job. ⚠ A fixed spelling is remembered (`[key, null, what it became]`) so it is
neither suggested from anyone's own list nor sent again. ⚠ `ok` (It's right) is kept signed in or not.
SQL: supabase/v178-shared-descriptions.sql (who may: V176's `_place_gate`). Harness 122a–122j; M2605–M2673.

### rules.js (~471 ln) — a business's rules — NEW V179 — OPTIONAL SUBSYSTEM
What a business's jobs ask for (R89). RULES_KEY {u, stamp, rows}; `rulesOf` (null = asks for nothing), `rulesForJob`
(FROZEN while the job is on the test screen — thawed by openSession and setView, held by renderEntry), the marks
(`rulesMark` writes `miss`; `rulesItemGaps` / `rulesJobGaps` judge it NOW), asking (`rulesFailGaps`, `rulesLockAsk`,
`rulesNewJobGap`), where it shows (`rulesOverviewHTML`, `rulesRowHTML`, `rulesEntryHTML`, `rulesLookParts`), the Rules page
(view `businessRules`), reading (`rulesRead` / `rulesKeep`).
Coupling: session.js `jobReadingsOn` / `jobReadingsRule` / `jobReadingsCheck` / `jobReadingsBlank` (⚠ ask these, never
state.readingsEnabled, for anything about ONE job — csv.js, report.js and the asset history do), `_markMissing` (every path
that logs an item: saveItem, copyLastResult, repeatLastResult, multipick.js ×2), `readingsSheetFields` / `readingsSheetGaps`,
`pickFailReason(reason, without)`, `commitReadingsSheet(true | 'without')`, `_lockJob` (all but Job settings' own),
saveSessionEdits; render-core.js (fail sheet stage 'missing', readings sheet stage 'missing'); render-review.js; business.js
`businessRead` (last), `businessTeamError`, the card; settings-actions.js `settingsBackNav`.
⚠ Nothing here may stop an item or a job being saved (R89 1A). ⚠ `miss` is letters, never words; absent when nothing is missing.
⚠ Copy last with readings asked for goes out to the sheet and comes back (`state.readingsCopy`).

**V181.** The same row also holds the simpler engineer mode (`simple`, `hide`; RULES_HIDES / RULES_HIDE_START — the database's
`_rules_doc` says the same list, harness 125f). ⚠ It is not a rule: rulesOf stays null when only the mode is on.
**V187.** And `also` (teammates' jobs, also.js): on unless `false`, the page's last section. Not a rule either. ⚠ `_rules_doc` and
`rules_save` were re-made whole in V187's SQL (re-running v179 / v181 puts the older back — run v187 again after).

### simple.js (~160 ln) — the simpler engineer mode — NEW V181 — OPTIONAL SUBSYSTEM
What a business hides from its engineers (R90). Nothing stored of its own: worked out from BUSINESSES_KEY and RULES_KEY, kept
until either changes. ⚠ Two questions, never mixed: `simpleHides(key)` — the whole phone (every business worked for, not one put
aside, hides it) — for pages, Import, Reports, retests; `simpleHidesOnJob(sess, key)` — that JOB's business — for any button on a job.
Coupling: render-settings.js `settingsPageVisible` (`simplePageHidden` — ⚠ any link to a settings page asks settingsPageVisible
first), `settingsCategoryVisible`, `settingsCategoryBlurb`, the hub's note; session.js `retestShown(sess)` (⚠ ask this, never
state.retestRemindersEnabled, for anything SHOWN), `deleteSessionAsk`, the not-exported count and list; render-core.js (the card,
New job row, Reports, Renumber from here, Edit presets); render-review.js (Overview, Edit selected, Job settings, Reports page);
places.js; report.js; rules.js (the section on the Rules page); bugreport.js.
⚠ Hides, never switches off or deletes. ⚠ A tutorial shows everything. 'lists' hides a page only while the business shares that kind.
Harness 125; M2798–M2854.

### An Engineer's deletes in a team (V182.1) — no file of its own
⚠ The cloud refuses them (`wipe_guard`) and one refused row fails its batch. sync.js `_syncAsksToDelete()` (an Engineer in
any business of 2+, or a refusal heard) → `_syncPushHalf` hands its job deletes to `_syncJobDrops` (rpc `job_drop`), and
`_syncPhotosHalf` its photo deletes to rpc `photos_drop`; never put either back in a batch. The bin: session.js
`deleteSessionAsk` → business.js `businessDelAsksOwner` / `businessDelAskOwn` (V173's sheet); the look: settings-actions.js
`cloudLookBinState`. Harness 127; M2932–M2964.

### sign.js (~294 ln) — signed by the engineer who tested — NEW V182 — OPTIONAL SUBSYSTEM
A business's certificates carry the signature of the engineer who locked the job (R91). SIGN_KEY {u, orgs} (which of my
businesses ask — `signOn`, `signRead`), MY_SIGNATURE_KEY / state.mySignature (the person's own), the copy in a job: `sig`
{img, at} (`signFreeze`, beside testerFreeze; `signatureForCert` is what prints). The switch is `signBy` in reportSettings,
there ONLY when on (storage.js `normaliseReportSettings`).
Coupling: session.js `lockAskFirst` (⚠ every lock a person makes asks through it: the rules' question, then the signature's),
`_lockJob`, saveSessionEdits; report.js buildReportDoc and the preview's chips; render-core.js's pad (state.signaturePadFor
'mine' → signPadSave / signPadCancel, through settings-actions.js saveDrawnSignature / closeSignaturePad); sync.js
(SYNC_SIGN_ID, a general settings row; `_syncSafeToRepaint` holds under the pad; `sig` in the both-changed SKIP); storage.js
`_sessionSig` (sig.at), `keepSignBy` (⚠ a template or setup file never turns the switch on or off); render-settings.js (both
pages); render-review.js (the Overview's line, the look's); business.js businessRead (last); backup.js.
⚠ `sig` is read only while the job is LOCKED, and each lock writes it afresh or takes it off. Never signed for anyone: not at
boot, not by a departure, not in a duplicate. ⚠ SIGN_MAX_CHARS stays under the database's 20,000 (patgo_job_ok): one refused
job stops a batch. ⚠ Never in a setup file. ⚠ A repaint of Engineer & Tester goes through `_signRender` (the name being typed).
Harness 126; M2855–M2931.

### combine.js (~549 ln) — the combined certificate — NEW V183 — OPTIONAL SUBSYSTEM
Several locked jobs at one client and site, one certificate (R92). The button: render-review.js renderCloudLookBody →
`combineLookHTML`; the sheet (memory only, `_combine`): `combineOpen`, `combineTap`, `_combinePaint`; `combineGo` → rpc
`combine_save` (checks, numbers, writes on the jobs and ANSWERS WITH THEM — what prints is what was checked) → `combineMerge`
(one job-shaped `session` with `combo`) → report.js buildReportDoc hands it to `combineBuildDoc`. Asset runs: `combineRuns`.
Coupling: report.js (`_reportCloud.parts` → the photos of each job; `.combine` → `combineMade`; `_drawReportTop`,
`_drawReportDetails`, `_drawReportFooter`, `_reportReadingCols` are SHARED with ordinary certificates); session.js
`combinedAtMs` / `jobCombinedStale` (core, not here: the list rows and paperwork use them without it); sync.js
`_SYNC_CLOUD_JOB_COLS` + `_syncComb`, `combined` in the both-changed SKIP; settings-actions.js cloudJobsModel (Needs
certificate, search); sign.js signPadOpen(go, cancelled); business.js businessCertModeOrg / businessCertFetch.
⚠ A job's `combined` {id, no, n, at, by, name, role} is written ONLY by the cloud; `at` = when the jobs were READ, so a
correction while the preview is open still shows. ⚠ Its own certNo and reportAt are never touched (4A). ⚠ The SET of jobs is the
certificate: same jobs, same number. ⚠ combineBuildDoc is synchronous and may build twice (a signature never alone).
Harness 128; M2965–M3025.
V184: `combineAgain(org, cert, first)` opens the same sheet from the Certificates page (`_combine.want`: that certificate's own
jobs are ticked, whatever they are on now). ⚠ Nothing is read again after one is made or sent: `_combineTold` / `combineMade` put
the look, the lists (settings-actions.js `cloudRowsTake`) and certs.js (`certsTake`) right from combine_save's answer; `on: false`
on a job there = it stays on a newer certificate.

### certs.js (~430 ln) — the Certificates page — NEW V184 — OPTIONAL SUBSYSTEM
View 'certificates' (render-core.js routes it, `certsMay` first, else the Jobs screen); the line in the Cloud tab is `certsLineHTML`
(render-review.js renderCloudJobsHTML); dispatch certs-open / -back / -refresh / -tap / -more, input certs-search, change certs-scope.
`certsModel()` works it all out: ordinary certificates from the Cloud tab's own lists (state.cloudJobs) with this phone's jobs laid
over, combined ones from rpc `certs_combined`. `certsTap` → the sheet (`_certSheet`, read-only); `certsAgain`, `certsJob`.
⚠ DOWNLOADS: opening must never read the job list when it is held, and typing must never call the cloud (harness 129b counts).
⚠ The search box: anything landing paints `#certs-area` only (`certsPaint`) — settings-actions.js `_cloudListPaint` does it for the
lists. Memory only: `_certs` (per account), no storage key.
Coupling: sync.js `_syncCertBits` (what a list row says about certificates; rep / cor / lk kept on it), `syncCertMadeBy`;
settings-actions.js cloudScope*, cloudJobsLoad, `_cloudLookStart`, cloudLookFixState; report.js produceCloudReport / produceReport;
combine.js `_combineCall`, `combineAgain`. SQL v184-certificates-page.sql (certs_combined; combine_save RE-MADE).
Harness 129; M3026–M3087.

### assign.js (~745 ln) — the office gives out jobs — NEW V185 (V186: several at once, site groups) — OPTIONAL SUBSYSTEM
Two halves: Jobs for you (the engineer: `assignGroupHTML`, `assignLook`, `assignStart`) and Planned jobs (the office: view
`plannedJobs`, `assignOpen`, `assignEdit`, `assignSave`). Opened from the Cloud tab (`assignLineHTML`).
⚠ A planned job is a cloud row (`assigned_jobs`), NOT a job, until Start makes one under the row's id. `sess.given` marks it; until
`given.s` it is `assignWaiting()`: left out of `_syncSessions`, the unlocked reminder and the bin.
⚠ `assignStart` writes New job's fields itself: a field added to `createSession` goes there too (harness 130c compares them).
Coupling: session.js (`_markMissing` → `assignStarted`; `deleteSessionAsk`; `unlockedReminderDue`; the move), csv.js (merge),
sync.js (`_syncSessions`; the pull → `assignYield`; the diff's SKIP), business.js (`businessRead`, `businessTeamError`, `_bizCall`),
places.js, kit.js (`kitPick`), settings-actions.js (`cloudScopeChoices` = who may), feedback.js (`_openSheet`), certs' styles.
⚠ `given.n` is never printed: no file that prints or exports may read `.given` (harness 130g).
V186: a NEW plan ticks people (`_assignSaveNew`, one `assign_save` each, ids by `_assignIdFor` so a retry is never a second
job); a planned one keeps the single choice (`assignSave` → `_assignCall`). Ticks are found by id (`me.people`), never by class:
the harness DOM can't query classes inside a sheet. `assignGroups` = the page's site groups (client + site + day). No SQL.
V190: `assignEdit(id, pre)` — `pre` { c, s, d } fills a NEW plan (retests.js Plan this); `assignPaint` first calls `retestsAfterPlan`.

### also.js (~200 ln) — teammates' jobs at the same site — NEW V187 — OPTIONAL SUBSYSTEM
"Also here" on a team job's Overview (R3, R96): who else has a job at this place in the last 30 days (items, fails, runs of asset
numbers, a number on both), who has one planned; a name opens it look-only. `alsoOverviewHTML` (render-review.js Overview) → `alsoRead`
(rpc `site_also`, held 10 min in memory per account / business / job / place — `_also`) → `_alsoPaint` fills #also-line in place.
`alsoOpen` → settings-actions.js `_cloudLookStart(row, org, 'also')`; `_cloudLookRead` reads `from: 'also'` through `alsoReadJob` (rpc
`site_also_job`); render-review.js `renderCloudLookBody` makes it a pure look (`pure`: no correct, certificate, delete or photos).
⚠ The place is the job's ONE line, `sess.site` = "Client — Site" (clients.js composeSiteSnapshot); the cloud matches it by
`_site_key`, like the combined certificate. A planned job's client + site are joined the same way there.
⚠ A look, never a copy: nothing stored, synced or backed up. The switch is rules.js `also` (on unless false; NOT a rule —
rulesOf stays null); `alsoOn` reads it. Uses combine.js `combineRuns` when loaded; business.js `_bizClient` / `_bizOffline`.
Harness 132; M3203–M3243.
V188: `alsoJobsSent(ids)` — sync.js `_syncPushHalf` calls it when jobs land; a `nojob` hold for one of them is let go
and read again at once (133f).

### tidy.js (~380 ln) — Tidy your sites, and the cloud's due list — NEW V189 — OPTIONAL SUBSYSTEM
R98 (1A–6A). Near-matches (3A: `tidyNear` / `tidyLoose` / `tidyPairs`) on the list the phone holds — my own (state.clients / state.sites)
or a business's (places.js `placesOf`); `tidySectionHTML(org)` (due line + "Tidy your sites (N)") and `tidySheetHTML(org)` on
Settings → Clients (render-settings.js own page, places.js `renderPlacesPage`); `state.tidy` = { org, pick, busy } (buttons only — may render).
Own list merged HERE (`tidyMergeOwn` / `_tidyFoldOwn`: records + tombstones, synced as ever); a business's via rpc `places_merge` /
`places_apart` (business.js `_bizCall`, needs a signal; `placesRefresh` after). 4A `tidyMay`: own list anyone; shared `placesMayManage`.
6A `tidyDueLine` → `tidyDueKick` (rpc `retest_due`, memory only, 5 min) → `_tidyDueRepaint` (in place; never a render under an open sheet).
⚠ 2A: a merge NEVER writes into a job. The name merged away goes on the place that stays: clients.js `withPlaceLinks` (aka / apart,
absent when empty — rule 36; carried by loadClients/loadSites, sync.js `_syncRecordDoc`, backup.js restore) and business_places.aka / apart
(places.js `_placesRow` ak / ap). clients.js find*ByName and places.js `placesFind` / `_placesNamed` look in aka, so old jobs, New job,
Rebuild and a phone's queued adds land on the place that stayed. The database: `_place_put` (aka), `retest_due` (link, then name / aka).
Harness 134; M3292–M3333.
V190: under the due line, "Open Retests" (`retests-open`, when retests.js says `retestsMay()`).

### today.js (~420 ln) — the Today page — NEW V193 — OPTIONAL SUBSYSTEM (needs office.js)
R101 4 / 9B / 10A. View 'today' (render-core.js; `todayMay` = officeOrgs). HOME_VIEWS (config.js) = the two screens PATGo opens on: anything that
waits for "the Jobs list" to be quiet (boot.js update, business.js lines, plan.js sheets) asks HOME_VIEWS, not 'sessions'.
- The rules are ALL in `todayModel(org)`, which draws nothing. Painted in place (`todayPaint`, #today-area; focus kept by id `td-…`);
  office.js `officeCountsPaint` calls it, so Planned jobs and Retests landing repaint it.
- Reads: rpc `today_board` each minute while on screen (stamp → "same"); `today_counts`, assigned_list, retest_list and the approvals on opening and
  every TODAY_SLOW_MS. Memory only. ⚠ "Testing now" goes by the cloud's clock (`skew`), never the device's.
- ⚠ today_counts repeats the Needs certificate rule (settings-actions.js cloudJobsModel + `jobRowCertDone`, session.js jobCombinedStale /
  jobCorrectedSinceCertificate) in SQL: change one, change both.
- Which business: the office layout's; at level '' `_todayPoint` hands this page's to the page a tap opens.
- `jobsBanners()` (render-core.js) = the lines above the jobs, shared by renderSessions and this page.
- The phone's button: `todayLineHTML` in render-review.js `renderCloudPagesHTML` (with it, the Cloud tab's page links are one row of icons, V199).
Harness 138. CSS: the V193 block.

### certlook.js (~420 ln) — certificate looks, and the Preview — NEW V204 — OPTIONAL SUBSYSTEM (report.js; combine.js)
- R110. reportSettings.style: classic / modern / bold. ⚠ ABSENT until chosen (rule 36), absent = Classic. Not in makeDefaultReportSettings. No SQL: cert_settings carries it.
- Classic is report.js alone. ⚠ Every line for a look in buildReportDoc is behind `look`; a change to Classic's drawing must be made for certLookStart too if it should show there (new detail pair: Bold prints any; Modern puts the six in CERT_LOOK_KIT in its table).
- combine.js: Classic and Modern are its own drawing; Bold goes through certLookCombinedStart / certLookTable.
- `tail`: rows held back so a signature is never alone (the looks only). buildReportDoc calls itself once.
- 4A: certLookFirst (report-enabled in dispatch.js, wizardNextStep, applyReportTemplate). Templates: keepLook (storage.js).
- Preview: certSampleDoc borrows _reportRsUse / _reportCloud and puts them back. ⚠ Never stampCertNumber. The panel is ONE node put back by render's tail (certPanelAfterRender) in #cert-form; typing reaches it from dispatch.js handleDelegatedInput.
Harness 151. CSS: the V204 block.

### testers.js (~480 ln) — a business's testers — NEW V203 — OPTIONAL SUBSYSTEM (business.js; instruments.js)
- R109. View 'businessTesters' (render-core.js, with the other business pages); ways in: Settings → Business (testersBizHTML), Engineer & Tester (testersNoteHTML), Rules & Setup's tab (office.js), Today, the calibration banner.
- A business's tester has the SAME shape and lives in the SAME field as the person's own: sess.instrumentId. ⚠ Anything that finds a job's tester goes through instrumentForSession; never findInstrument alone. ⚠ Whatever sets instrumentId calls testerStamp (a job just made) or testerSnap (an id already chosen), so the job keeps its copy.
- instrumentInUse(sess) = the business's one this person has, else activeInstrument(). The three pickers share instrumentOptionsHTML (instruments.js).
- `q` = "I have this one" said with no signal, laid over by testersOf; sent as seconds ago, never the phone's clock. Sent by businessRead / businessMaybeRead.
- ⚠ `serial` on any tester is ABSENT when blank (makeInstrument, instrumentSnapshotOf, _syncRecordDoc): or every tester would be sent again.
- SQL: supabase/v203-testers.sql. cert_tester (V171.1) is re-made there. Its history trigger is `tester_history`, not history_*: V202's checks count those. A new kind of line: historyWords and 150g.
Harness 150. CSS: the V203 block.

### history.js (~330 ln) — History: who changed what — NEW V202 — OPTIONAL SUBSYSTEM (needs office.js for the page; business.js)
- The page (view 'history'; historyMay = runs a business with people) and one job's sheet (historyJobMay = runs its business, a business of one too). Look only; memory only.
- Every line is written by the cloud's triggers (supabase/v202-history.sql). ⚠ A new kind of line: the SQL's `k`, historyWords' case, and 149c's list. ⚠ A new certificate setting: a name in HISTORY_CERT_WORDS (149c fails without). A new rule: HISTORY_RULE_WORDS.
- ⚠ What counts as a change to a job is _history_slim (SQL): a new thing a certificate prints goes there too.
- Wired in: office.js (menu, More, OFFICE_LOOK_VIEWS), render-core.js (the view), render-review.js (under the last job; the open job's foot; Overview), settings-actions.js (bring / delete from 'history'), dispatch.js.
- The sheet is outside #app: its Show more has its own listener.

### people.js (~410 ln) — the People page — NEW V198 — OPTIONAL SUBSYSTEM (needs office.js)
R104. View 'people' (render-core.js; `peopleMay(peopleOrg())`). Who: `peopleChoices()` = businesses they RUN (officeOrgs) with people in them (cloudScopeChoices); never an Engineer.
- The rules are in `peopleModel(org)`, which draws nothing: names, roles and emails from business.js `businessTeam()`, figures from rpc `people_summary`; someone not in the team
  is under Left while the business holds jobs of theirs. Listed by name, never by a figure. "Testing now" goes by the cloud's clock (`skew`), as Today's.
- Reads: on opening (held a minute; stamp → "same"), Read again, never on a clock; `people_jobs` and member_devices for a person when they are opened. Memory only.
- A person (`_peopleState().sel`): `_peoplePersonHTML`, drawn in .oj-side on a wide screen, as a page otherwise. Buttons are business.js's own (biz-role, biz-remove, biz-myname, biz-invite…).
- Their jobs: rows made like the Jobs list's (`_peopleJobRow`), opened by `_cloudLookStart(row, org, 'people')` → the panel (OFFICE_LOOK_VIEWS). Put right by settings-actions.js
  `cloudRowsTake` → `peopleJobTake` and `_cloudBinDrop` → `peopleJobGone`; assign.js `assignPaint` and business.js `_bizRepaint` redraw the page.
- ⚠ With no office.js there is no officeLevel: ask `peopleChoices()` first (137g, 139g, 144a).
- The business's OWN details are business.js `businessDetailsHTML(b)` (V198): cards at the top of Settings → Account & Sync (render-settings.js `_settingsAccountPaneHTML`), and by
  themselves on view 'cloudBusiness' on a wide screen (`renderBusinessDetails`). A phone, or a business of one, keeps renderCloudBusiness's cards; its people and approvals are
  drawn there only when `peopleMay` is false. Harness 144. CSS: the V198 block.

### office.js (~700 ln) — the office layout — NEW V192 — OPTIONAL SUBSYSTEM
- V200.1: where PATGo opens on a computer: `officeOpenFresh` (boot.js, once, after mapPinResume, before the first render) then `officeBeforeRender`. storage.js load() chooses the last unlocked job first. Harness 147.
R101. For whoever RUNS a business, by the room on screen (`officeLevel()`: 'full' >= 1000 wide / 'mid' >= 700x600 / 'phone' V193, only for `officeOnly()` / ''). One page of its own, More (view 'officeMore', V193):
otherwise it frames the pages there are. 'mid' and 'phone' have the bar along the bottom (`officeBarHTML`), not on OFFICE_UNFRAMED or while ticking. render-core.js calls `officeBeforeRender` (tab, business, reads) → `officeFrameHTML` (the menu) → `officeAfterRender`
(fills the open job). NEVER framed: OFFICE_UNFRAMED (entry, overview, editSession, tour).
- Menu lines: OFFICE_MENU, who gets each `officeMay`, which is lit OFFICE_VIEW_KEYS. ⚠ a new view needs a line there or it lights Settings.
  Counts: `officeCount`; retests.js `_retPaint` and assign.js `assignPaint` call `officeCountsPaint`.
- One business at a time: `officeOrg()`, picked in OFFICE_KEY 'pat:office' { u, org } (reset.js 'work'). Every full render points cloudJobs.scope,
  `_retUI().org` and `_assignState().org` at it. A business of one is the Cloud tab's 'mine' — `officeMine` drops other businesses' jobs from it
  (settings-actions.js cloudJobsModel AND certs.js both go through it); it needs `org` on each row (sync.js syncCloudList, only with 2+ businesses).
- The Jobs table: `officeTableHTML`, drawn by render-review.js renderCloudListAreaHTML when `officeTableOn()` (not while ticking jobs). Its rows come
  from cloudJobsModel, so filters and search are the cards' own.
- The open job: state.cloudLook with `panel: true`, body = render-review.js renderCloudLookBody, taps = `cloudLookBodyClick` (shared with the
  sheet). `officeTakesLook` says table or sheet; a look with `from` (another page's) keeps its sheet. Leaving the page closes it.
- V205: whatever PATGo is on is "this device" in every word on a screen, never this phone / tablet / computer (152b fails otherwise).
- V194 — the other pages, wide: a page asks `officeWide()` ('full' / 'mid', never the testing screens) and draws itself in its OWN file: assign.js
  `_assignTableHTML`, certs.js `_certsTableHTML`, render-review.js `_binWideHTML` / `_storeWideHTML`, retests.js (its heading only). Shared:
  `officeHeadHTML`, `officeThHTML`, `officeSplitHTML`, the `.oj-*` table styles (the fold and width rules come with them).
- V194 — the dock: a sheet drawn beside the list (`officeDockOpen`, _dock = { view, key, label, el, backdrop, me, drop, dirty }). Its live element
  is MOVED into #office-dock-slot after every render, so its inputs survive (MAP rule 3 doesn't bite there). ⚠ It is NOT `.bulk-sheet`, so the "is a
  sheet open" checks don't see it: a repaint under it is fine. ⚠ Anything new that replaces it or leaves the page goes through `officeDockLeave`
  (asks when `dirty()`); one that is closed by the program calls the sheet's own `me.close`. No room now → it turns back into the sheet.
  A look goes in the same place for OFFICE_LOOK_VIEWS (Planned jobs, Cloud storage); never both.
- V195 — the last pages, wide: (People: people.js since V198; last used = business.js `_bizHeard`, memory), places.js `renderPlacesWide` ('' = your own
  list; open client = state.clientsPage.expandedClientId; `placesWidePaint` repaints the table and side only; dates from tidy.js `tidyDueBySite`; own-list
  sheets = render-settings.js `renderClientsDialogHTML`), rules.js / kit.js (one tab's worth: `rulesPart`, `kitPart`).
- V195 — Rules and setup: tabs `_officeSetup`, heading `officeSetupHeadHTML`, put in by render-settings.js `renderSettingsSubHeader` for any page whose
  `officeAt()` is 'rules'. ⚠ settingsReport / settingsReportContent are under it only while `_officeState().cert` (opened from the tab); `_officeGo` clears it.
- V195 — Settings: `officeFrameHTML` hands every page that lights Settings to render-settings.js `renderSettingsWideHTML`, which draws the phone's page
  beside the groups. ⚠ A page opened from another page needs a line in SETTINGS_PAGE_PARENTS, or no group is lit.
- V201 — Overview, Job settings and New job on a big screen: session.js `bigPage` + `applyEntryFill` (bf-* classes on <body>, V196's room, switch and --en-u); styles.css @@ V201 (every rule starts body.bf-, or it reaches a phone: 148d).
  Markup only GROUPED: .ov-about / .ov-items (render-review.js), .es-job / .es-set / .es-save, .nf-where / .nf-what (render-core.js). A new part of one of these pages goes inside a group. Harness 148.
- V196 — the testing screen on a big screen: session.js `applyEntryFill` puts en-* classes on <body> (render-core.js calls it before EVERY write of #app; boot.js on
  resize, no redraw). ⚠ renderEntry's markup is the same for everyone: a new part goes inside .en-det / .en-type / .en-more / .en-act and needs a look in all four
  layouts. ⚠ New CSS must start body.en-fill / en-up / en-side, or it reaches phones (142f). Settings: render-settings.js `renderTabletSettingsHTML`. Harness 142.
- V195.1 — render-core.js `overlaysCarryOn(app)`: after EVERY write of #app's innerHTML (full, wall, after a log), or banners and sheets slide in again. Harness 141.
- V197 — which business a job is for: business.js "V197 (R103)". `businessTagHTML(id)` / `businessJobTagHTML(sess)` = the name in its colour (no bubble: Peter), '' when there's nothing to
  say (one business, the example job, a tutorial, V180's put-aside case): a new place a job shows calls one of them. ⚠ Never on the testing screen (143g), a certificate
  or a CSV. Colours: `businessColours()` (BIZ_COLOUR_KEY, this device), .biz-c-* at the end of styles.css, each in three places (light, dark by the device, dark picked).
- V197 — New job's For is buttons: `businessNewJobPicked()` '' = none chosen; `businessNewJobAsk()` = Start must wait. ⚠ `businessNewJobTarget()` still answers with the
  last used one before a choice (the plan gate needs one): anything that shows a business's data on the form asks `businessNewJobAsk()` first (places.js does).
  `createSession(without, other)`: second = the same-site question answered. state.bizFilter is never saved. drift.js summaries keep `b`. Harness 143.
- V195 — pop-ups: `body.office-wide-on` (officeAfterRender) puts .bulk-sheet / .fail-sheet in the middle, CSS only, from 700px. Off on testing screens.
- (V205: `thisDevice()` and `officeDevice()` are gone.)
CSS: styles.css, the V192 block at the end, then V194's, V195's. Harness 137, 139, 140 (window.innerWidth is 390 by default, so every other group sees a phone).

### retests.js (~900 ln) — the retest planner page — NEW V190 — OPTIONAL SUBSYSTEM
R97 18A–23A, R99 1A–7A. View 'retests' (render-core.js routes it, `retestsMay` first, else the Jobs screen); the line in the Cloud tab is
`retestsLineHTML` (render-review.js renderCloudJobsHTML, both branches), with the overdue + this month count painted in place (#retests-count).
Who: `retestsOrgs` = Owner / Team leader / Office, never put aside (a business of one: its Owner). One read, rpc `retest_page` (V189's
retest_due + `marks`), memory only per account (`_ret`, RETEST_FRESH_MS); the site page reads rpc `retest_site` (jobs + marks).
`retestsModel` is the ONE place the page's rules live: buckets by month, the four counts (3A: Regular, still to do — no `next`, no mark),
`retestMarkActive` (Lost always; others only in their own `due` cycle; Not now until its date). Painting is in place (`_retPaint`): the
search box keeps its keyboard; filters and taps may render (buttons only).
Marks: `retestsMarkOpen` → a DOM sheet (_openSheet, inputs: never a render while open) → rpc `retest_mark` (k, due = the row's cycle,
on_d, note); `retestsUnmark` sends k 'clear'. The answer is laid into `_ret` at once.
Plan this (`retestsPlan`): a team (assign.js `assignChoices` has the org) → `assignEdit('', { c, s, d })` after `assignListRead`; a sole
trader → New job's form filled (`ACTIONS['new-session']`). assign.js `assignPaint` calls `retestsAfterPlan` (read again → "Planned").
A past job: `retestsJob` → settings-actions.js `_cloudLookStart(row, org, 'retest')`; `_cloudLookRead` reads through `retestsReadJob`
(rpc retest_job); render-review.js treats `from: 'retest'` as a pure look (like 'also').
7A edits: `retestsEdit` opens Settings → Clients' own sheets OVER this page — a shared list: places.js `placesEdit` (with
`_placesUI().scope` set to the org, put back when the sheet closes); your own: dispatch `site-rename` / `client-rename`, drawn by
render-settings.js `renderClientSiteDialogHTML` (also Settings → Clients' own). renderRetests notices the sheet closed (`_ret.edit`)
and reads the page again.
⚠ Layout (5A) is CSS only (styles.css `.ret-*`): ≥1000px side by side (grid, sticky panel); 1000–1279px with the site page, and 700–999px
always, Items and Contact fold into `.ret-fold` lines; <1000px the panel is a fixed drawer with `.ret-site-backdrop`; <700px cards.
SQL v190-retests.sql: retest_marks (RLS on, no grants), _retest_gate, _retest_site_ok, retest_mark, retest_page, _retest_links (⚠ repeats
retest_due's matching), retest_site, retest_job. Harness 135; M3334–M3381.
**V191 (R100) — the phone side, in the same file.** `retestsMode()` is the ONE answer to "by the site or by the job?": 'local' (signed out,
tutorial, or no list on this phone yet), 'planner', 'none' (an Engineer only). session.js `retestsByJob()` wraps it (safe without retests.js) —
ask that before showing or acting on `retestTrack`: `retestShown`, the two job copies, drift.js `_driftChased`, sync.js `_syncRetestDue` /
`_syncRetestLook`, render-core.js `renderRetestBanner`, render-review.js Job settings, render-settings.js `renderSettingsRetest`.
Kept: RETESTS_KEY { u, orgs: { id: { at, day, stamp, data } }, q, told } (`_retLoad` / `_retSave`; Reset 'work'; never backed up). The page's read is
now rpc `retest_list` (retest_page + `off` + stamp; same stamp → { same }). `retestsDaily` runs at the end of business.js businessRead (once a
day, switch on); `retestsOwed` / `retestsSend` in businessMaybeRead.
Marks: rpc `retest_mark_add` with `ref` (the phone's id) and `seen` (the cloud's mark it was looking at). No signal → `q`, one per site, laid over
the data by `_retOverlay` with `wait: true`. ⚠ `_retPut` clears the stamp: what's held is no longer what the cloud's stamp was for.
Job settings: `retestsTickHTML` / `retestsTickSet` (own list: withPlaceDetails; shared: rpc place_details).
⚠ On screen it is "Repeat site"; stored names (`regular`, `every`, r, e) are V188's.
SQL v191-retest-phone.sql: retest_marks.ref, retest_ticks (which old ticks were carried or taken off), _retest_ticked, _retest_carry, retest_list,
retest_tick_off, retest_mark_add. Harness 136; M3382–M3431.

### scanner.js (~470 ln) — HID barcode scanner
A wedge scanner pairs as a Bluetooth **keyboard** and types the barcode. This
file watches for bursts too fast to be human and routes the result. Burst state is
module-level `let`, never `state` — it is the last ~100ms of keyboard.
**Touch to:** change scan detection, timing, where scans are accepted, the
diagnostic log, or paired-mode focus.
**⚠ CHARACTER KEYS ARE NEVER `preventDefault`ed — ONLY THE TERMINATOR.** At the
moment a character arrives we don't yet know if the burst is a scan. Characters
land wherever they were going *and* are copied to the buffer; only the terminator
judges the burst, and a confirmed scan overwrites the target field **wholesale**,
cleaning up what the characters did on the way past. Do not optimise this into
swallowing keys early — it is the reason normal typing cannot break.
**⚠ OVERWRITE, NEVER APPEND** (the asset box is pre-filled).
**⚠ `e.repeat` is excluded** — a held key auto-repeats at machine speed.
**⚠ v67: TRUE MODIFIERS SKIP, EVERYTHING ELSE RESETS.** `SCAN_MODIFIER_KEYS` keys
pass through without ending the burst (a Shift keydown used to destroy a barcode
containing capitals). Any OTHER non-single-character key must still drop the
whole burst: skipping a key that did produce a character delivers a plausible
SHORT asset number, which is worse than no scan. Asymmetric on purpose.
**⚠⚠ v74: TWO TIMING CEILINGS, AND THE SECOND MUST EXCEED THE FIRST.**
`scanMaxGapMs()` judges whether the burst was fast enough; `scanEndMs()` decides
where one burst ENDS. `scanEndMs()` is DERIVED (`gap limit + SCAN_END_PAD_MS`,
floored at `SCAN_END_FLOOR_MS`) — it was a flat `SCAN_END_MS = 120` until v74 and
that silently capped every preset: above it a burst restarts on each character
and fails as "too short" instead of "too slow", so RAISING a preset made things
worse. Do not reintroduce a constant. Harness 08z/08z2/08z4, mutations M86/M87.
**⚠ v74: THE POISON WINDOW.** `_scanPoisonUntil` — after a burst is dropped by an
unreadable key, collection is refused until the keyboard is silent for a full
`scanEndMs()`, and the window SLIDES (each character re-arms it). Without it the
tail of an interrupted scan formed a plausible SHORT asset number and reached a
certificate. Armed on the unreadable-key path ONLY, never on the `_scanTarget()`
bail (which fires constantly during ordinary typing). Harness 08y–08y5,
mutations M83/M84/M88.
**⚠ v67: A REJECTED BURST MUST NOT BE SILENT.** `_scanVerdict()` returns numbers
and a reason, not a boolean, and `_scanLogBurst()` records rejections on the
settings test page — but ONLY there (`ctx.kind === 'test'`), or a human typing on
the entry screen fills the log. `_scanIntoTest()` must NOT write the log too.
**Coupling:** accepts scans in three targets only (`#f-asset`, `#sessions-search`,
`#scanner-test`) and bails everywhere else, including with any entry sheet open or
a locked job. Delivery is a targeted DOM write (rule 3). Bound once from boot.js
(rule 6). The settings PAGE is in render-settings.js; the post-scan asset
carry-forward is in session.js. `scanMaxGapMs()` resolves `state.scanSpeed`
against `SCAN_GAP_PRESETS` (config) fresh on every burst — an unknown preset must
fall back, never resolve to `undefined`.
`focusAssetForScan()` (v67, paired mode) is called by **`render()` AND
`refreshEntryAfterLog()`** in render-core.js, typeof-guarded at both. Both are
required: the second is what fixed "the scan after a PASS goes nowhere". It
routes through `_scanTarget()` so it inherits every bail-out, and it `select()`s
as well as focusing — the selection is what makes an *unrecognised* scan replace
rather than append.

### events.js (~490 ln) — focus-sensitive binding, per render
Direct binds for the four focus-sensitive fields only (`nf-client`, `nf-site`,
`f-location`, `f-type` — V146: `f-type` empties on focus like `f-location`, and
restores `state.form.itemType` + the lit quick button on an empty blur), the three suggestion dropdowns, the two hold gestures
and the shared `attachHoldGesture()` helper behind them, the sheet drag guard,
the suggestion click swallow. Plus (v75, and NOT per-render) the keyboard-inset
publisher.
**Touch to:** change one of those four fields, their dropdowns, either hold
gesture, the drag guard, the click swallow or how sheets react to the on-screen
keyboard.
**⚠ v77: both holds go through `attachHoldGesture()`** — the quick-pick grid
(preset switcher) and `copy-last-btn` ("Log again ×N"). See cross-cutting rule 16
before adding a third; do not bind `ontouchstart` at a site.
**⚠ Suggestions commit on `pointerdown`, not `click`** (a click races the blur
teardown and iOS loses the tap), **and `armClickSwallow()` must stay** — a touch
tap still fires a ghost `click` afterwards that lands on whatever is underneath.
Don't reintroduce an `onclick` here and don't remove the swallow.
**⚠ The swallow disarms on the next `pointerdown` (v70.1)** and that ordering is
load-bearing: the document listener is capture-phase so it runs BEFORE the
button's own handler arms it. Arm from capture and the guard cancels itself.
**⚠ All three dropdowns paint through `paintSuggestionList()` (v70.1)** — identity
skip plus shrink hysteresis. `fromTyping` is passed only from `oninput`/`onfocus`;
picks, blur-hides and dispatch.js's quick-pick paint instantly.
**⚠ `initKeyboardInset()` / `applyKeyboardInset()` (v75) are the odd pair in this
file** — everything else here is per-render, these are once-at-boot and never
re-run. They bind BOTH `resize` and `scroll` on `window.visualViewport`: iOS
fires scroll, not resize, when it shifts the view to reveal a focused field, and
binding only resize leaves the sheet correctly sized in the wrong place. No
`visualViewport` → returns before binding, nothing is ever written, v74 CSS
stands. See cross-cutting rule 13 for the contract with styles.css.
**⚠ V87: `initSuggestionDismissGuards()` (once-at-boot)** closes the three lists
on a pointerdown OUTSIDE their wrap (capture, never preventDefault) and when the
visual viewport grows back past KB_MIN_INSET_PX (Android hides the keyboard
without a blur). A new dropdown joins `SUGGEST_WRAPS` or it won't close.
**Coupling:** called from `render()` and `refreshEntryAfterLog()`.
`initSheetDragGuard()`, `initSuggestionClickSwallow()`, `initKeyboardInset()`
and `initSuggestionDismissGuards()` are bound once from boot.js. `applyKeyboardInset()` is consumed entirely by
styles.css — no JS reads its output. `sheetDragMoved` is read by dispatch.js's preset picker. Both hold callbacks read
and write `state` and call `render()`. Everything else
is delegated in dispatch.js — these stay direct because focus/blur/pointer timing
can't be safely delegated.

### dispatch.js (~1470 ln) — delegated event handling
Three registries attached once to `#app` at boot: `ACTIONS` (click, ancestor-walk
by `data-action`/`data-arg`), `INPUT_ACTIONS` (`data-input-action`),
`CHANGE_ACTIONS` (`data-change-action`). V139: `handleDelegatedSubmit` cancels every
`<form>` submit (the cloud sign-in forms; Go = a click on the submit button, which
carries the data-action) — a form must never navigate.
**Touch to:** add or route any delegated click / input / change handler.
V112: `back-to-settings` and `edit-back` (Edit session's arrow) route through
`unsavedLeave()` (settings-actions.js); `edit-cancel` stays a plain discard.
**Coupling:** only the four focus-sensitive fields and the two hold gestures are
**not** here (events.js). Text-input actions must not `render()` on keystroke.
File inputs must clear `el.value` immediately or re-choosing the same file fires
nothing. `handleDelegatedClick` returns early when no ancestor carries
`data-action`, which is why plain `<a>` links work inside `#app`.
⚠ v69 (D4): the action call is wrapped — a throw inside any action (including the
`render()` it triggers) is caught here and recovered to the Sessions list. This is
the post-boot half of the v16.1 net, which covers the FIRST render only. Assert
this through `handleDelegatedClick`, never through `render()` directly.

### boot.js (~670 ln) — startup, RUNS ON LOAD, must load LAST
Service-worker registration and update banner, `bootIntegrityOK()`, the boot tail,
the crash fallback screens, the v69 one-time data repair call.
V124: update delivery — looks on launch / return to the front / hourly (riding
a touch), the safe moment (rule 25), asking the waiting worker its version.
V126: `updateOnControllerChange` / `updateShouldReload` — reload only a page
that loaded under a worker (`_updateHadController`, read once at boot) or sent
SKIP_WAITING (`_updateAsked`, set in `applyUpdate`). sw.js activate claims.
**Touch to:** change the startup sequence, the SW update banner or the integrity
guard. **Coupling (V124):** render-core.js draws the banner
(`state.updateVersion`, `updateDismissed`) and calls `updateTryLater()` in
render()'s tail; sw.js answers `GET_VERSION`; dispatch.js `update-refresh` /
`update-dismiss`. V151: `showUpdateBanner` puts the update straight in when the person
tapped Update now (sync.js) within SYNC_VERSION_LOOK_MS — never under a sheet or field;
62e allows exactly that second `applyUpdate()` caller. The update listeners read `state` through `_updateState()` —
they run on a broken load too (D1). V99: `mapPinResume()` (session.js) runs before the first
`loadFormForCursor()`/`render()` — it may set the active job, view and cursor.
V105: `snapshotsBoot()` runs after the first render, inside the good-load block,
typeof-guarded and NOT probed (snapshots.js is optional — rule 6).
V106: `resetRunPending()` (reset.js) runs after the integrity check and BEFORE
`load()` — typeof-guarded, NOT probed. Missing reset.js = no wipe (safe).
V152: `storeGuardBoot()` (storage.js, rule 31) runs inside load()'s try, just
before it; an error carrying `.storeUnreadable` paints its own stop screen
("Some saved data couldn't be read", Save a copy wired by addEventListener —
initDelegation never ran) instead of the update screen.
**Coupling:** the integrity guard verifies the critical cross-file functions
loaded before any storage write and skips `load()`/`render()`/`save()` if not —
this is the guard against the duplicate-`const` data-loss class (rule 1).
⚠ v70: the guard is ONE PROBE PER SCRIPT FILE, not a list of important
functions. Adding a script file means adding a probe — see "Adding a file".
⚠ v71: a data-only file gets a CONSTANT probe, not a `requiredFns` entry, and
the data.js probe must stay ABOVE the `state` check — data.js failing takes
state.js's initialiser with it, so checked the other way round the guard throws
(D1's mechanism) and the console blames the wrong file. Harness 09k/09l.
⚠ v68 (D1): `bootIntegrityOK()` CAN THROW — `typeof state` hits a TDZ binding
when config.js fails to parse. Its call site is wrapped and a throw counts as a
FAILED check. Never call it bare in an `if`; the throw escapes and the recovery
screen never paints (white screen). Two "Update needed" screens exist and read
almost identically — the guard's says "load completely", the v61.2 load() net
says "finish updating". Harness 02c depends on that wording to tell them apart.

⚠ **Two independent nets, not one.** Even if the guard were wrong, the load()
try/catch below no-ops `save()` and `render()` and paints its own screen. That
redundancy is deliberate — do not remove either on the grounds the other covers
it.
Boot tail order matters: error capture first, then delegation, drag guard, click
swallow, scanner, then `load()` → `applyTheme` → `loadFormForCursor`/`render` in a
try/catch, then `photoIndexLoad()` **after** the first paint. Every optional init
is `typeof`-guarded and wrapped (rule 6).
⚠ `_crashReportLink()` **deliberately duplicates** part of bugreport.js — these
screens appear when the app has failed to load, so they must not depend on
another file having parsed. Don't "DRY" this.

---

## Not code, but read the same way

- `styles.css` (~95KB, 3578 ln) — **has a section index as of v68.** Ordered by
  the release that added each block, NOT by screen, so one area can appear in
  several places. 49 banner lines carry the token `@@`.
  `grep -n '^/\* @@' styles.css` lists every section; `grep -n '^/\* @@ settings'`
  narrows; then `sed` the region. The index block at the top of the file lists
  all sections in file order.
  ⚠ Do NOT reorder the file to match the index — several rules depend on being
  overridden by a later block. The banners describe the order, they don't
  license changing it.
  ⚠ V118: text colours are MEASURED. Harness 55 reads the three theme blocks
  (`:root, .theme-force-light`, the dark media block, `.theme-force-dark`) and
  fails any text colour under 4.5:1 on its surfaces; the two dark blocks must
  match token for token. Change a colour in one dark block → change the other.
  ⚠ V119: WORDS vs BUTTONS. Green/red/blue text uses `--pass-word` /
  `--fail-word` / `--accent-word`; `--pass` / `--fail` / `--accent` are for
  buttons, icons, borders, fills. Harness 56c fails any `color:` rule on a
  button colour unless its selector is in 56's BRAND_KEPT (icons + 26px+
  display text — written 1.625rem+ since V121). New icon on a brand colour → add it there; new word → use a
  -word token. Same for inline `style="color:…"` in scripts (feedback.js,
  render-review.js, render-settings.js carry three).
  ⚠ V121: every font-size is rem (MAP rule 22); the text-size scale is the
  block just above `* { box-sizing }` near the top.
- `index.html` (~3KB) — the `<script>` chain, `#app`, and (V120) `#sr-announcer` + `lang="en-GB"`. Small enough to read whole. Viewport keeps `user-scalable=no` (V121 4A).
- `sw.js` (~4KB) — `CACHE_VERSION` + `ASSETS`; V124: answers `GET_VERSION` on the port sent (the banner's version). Read whole.
- `supabase.umd.js` — vendored supabase-js (MIT). NEVER read or grep it (218 KB,
  one minified line — it floods context). Exclude it: `grep --exclude=supabase.umd.js`.
- `supabase/schema.sql`, `supabase/isolation-test.sql` — server side (v79). Pasted
  into the Supabase SQL editor by hand; not loaded by the app. `schema.sql` is the
  whole server for a NEW project; `supabase/v92-fingerprint.sql` and
  `supabase/v93-archive.sql`, `supabase/v108-storage.sql` and
  `supabase/v113-organisations.sql` are the paste-once changes for an existing
  one (they check themselves, F1–F3, A1–A5, B1–B5, O1–O9).
  Harness 29e, 30i, 45j and 50a–50c read them.
  ⚠ V113: schema.sql must carry every line of v113-organisations.sql between its
  "businesses" and "self-check" banners (50b) — a new project = an upgraded one.
  ⚠ V113: no app file may name `org_id` (50d) — the database stamps it (2A).
  Policies call the `security definer` helpers (`my_role`, `can_read_org`,
  `can_wipe`, `can_read_photo_file`, `can_wipe_photo_file`); never write a policy
  that reads `memberships` under its own rules (recursion). ⚠ Same-event
  triggers fire in NAME order: `org_stamp` must sort before `wipe_guard`.
  ⚠ v93: `session_photo_counts` is a VIEW — it must stay `security_invoker`
  (isolation 8a–8d), or it counts every account's photos. V108 added `b` (bytes)
  as its LAST column — a replaced view may only gain columns at the end.
  V142: `supabase/v142-billing.sql` (self-checks B1–B6; schema.sql carries every line
  between its "the business's plan" and "self-check" banners — 81g). The PLAN lives on
  `organisations`; each member's `profiles.plan` / `trial_ends_at` is a COPY of their
  default business (triggers `org_plan_to_members`, `member_plan_copy`, and
  `profile_plan_up` for a hand edit) — phones still read profiles. ⚠ The Stripe ids are
  NOT granted to `authenticated` (column grants): never `grant select on organisations`
  whole again. `billing_apply` = Stripe's word → plan (comped kept; a trial never cut
  short; an old subscription never ends a live one). Isolation 18a–18f.
  V143: `supabase/v143-enforcement.sql` (self-checks C1–C6 + C3b; schema.sql carries every
  line between "when a paid plan lapsed" and "self-check" — 82g). `organisations.lapsed_at`
  stamped by trigger `org_lapsed_at` (entering lapsed; cleared otherwise), copied to
  `profiles.lapsed_at` by V142's copy triggers (now with the date), in `my_billing`.
  `can_upload(org)` (rule 28) → `plan_guard` BEFORE INSERT/UPDATE on sessions / records /
  photos (⚠ name sorts after `org_stamp`); storage add/change policies → `can_upload_files()`
  (security definer; the only one granted to `authenticated`). Dashboard / server (no
  auth.uid()) never refused. Isolation 19a–19h (B lapsed for the test, put back).
  ⚠ Re-running v142-billing.sql AFTER V143 puts back V142's copy triggers and my_billing
  (no date) — run v143-enforcement.sql again after it.
  `supabase/close-account.sql` (V142 round) — the account-closure procedure; refuses
  team accounts. ⚠ From V142: cancel the Stripe subscription first (step 2).
  V151: `supabase/v151-min-version.sql` (self-checks V1–V4; schema.sql ENDS with exactly
  its statements — 90f). `app_settings` (one row: `min_version`, `invite_phone_days`) and
  `app_min_overrides` (one account's raise — the test aid `v151-test-min-version.sql`),
  both closed to the app; `my_min_version()` (signed in); `app_min_version_for(u)` and
  `org_phones_behind(o)` (the invite check: members' phones reported older, or sign-ins
  never reported, in the window) closed. Nothing refuses by version (1A). Isolation 22a–22e.
  ⚠ Raise `min_version` only to a version already live.
- `supabase/v183-combined-certificates.sql` (V183) — table `combined_certs` (closed), combine_list, combine_save, combine_made;
  `_site_key` (capitals and spacing aside), `_combine_may`. Takes numbers from V170's counter under its row lock. Re-makes nothing.
  Needs V170's, V171.1's, V172's. schema.sql's LAST section (harness 128g). Isolation 47a.
- `supabase/v182-1-engineer-deletes.sql` (V182.1) — `job_drop`, `photos_drop` (an Engineer's deletes, settled one at a
  time, never an error); RE-MAKES `wipe_guard`, `can_wipe_photo_file` (V113's) and `ask_job_delete` (V173's: an Engineer
  about their own) ⚠ re-running v113's or v173's file puts those back: run this one again after. V183's section
  follows it (127g). Isolation 46a.
- `supabase/v182-signatures.sql` (V182) — business_signing (which of my businesses have the engineer sign); RE-MAKES
  `patgo_job_ok` (+ a job's `sig` is a small picture) ⚠ re-running v154's file puts the old one back: run this one again after.
  No table. Needs V154's and V170's. schema.sql's LAST section (harness 126i).
- `supabase/v181-simpler-mode.sql` (V181) — RE-MAKES `_rules_doc` and `rules_save` (+ `simple`, `hide`; a phone before V181 leaves
  them as they are) ⚠ re-running v179's file puts the old ones back: run this one again after. V182's section follows it (harness 125f).
- `supabase/v180-paid-seat.sql` (V180) — the paid seat rule: memberships.seat_since; _own_aside, _seat_org, _main_to_seat;
  triggers seat_since_set, main_only_one, main_follows_seat (memberships), main_follows_plan (organisations), plan_guard_seat
  (sessions); my_own_billing. RE-MAKES set_main_business, plan_guard, billing_context ⚠ re-running v142, v143, v155, v159 or
  v169's file puts an old one back: run this one again after. V181's section follows it (harness 124f).
- `supabase/v179-business-rules.sql` (V179) — business_rules (closed; rpcs business_rules, rules_save). Needs V176's
  `_place_gate`. V180's section follows it (harness 123g).
- `supabase/v178-shared-descriptions.sql` (V178) — business_words (closed; rpcs business_words, words_add, words_fix,
  words_remove, words_share, words_stop). Needs V176's `_place_gate`. V179's section follows it (harness 122g).
- `supabase/v177-shared-setup.sql` (V177) — business_kit (closed; rpcs business_kit, kit_save, kit_usual,
  kit_remove, kit_share). Needs V176's `_place_gate`. V178's section follows it (harness 121g).
- `supabase/v176-shared-lists.sql` (V176) — business_places (closed; rpcs business_places, place_add,
  place_notes, place_edit, place_remove, places_share). V177's section follows it (harness 120g).
- `supabase/v173-delete-requests.sql` (V173) — job_delete_requests (closed; rpcs ask_job_delete,
  cancel_job_delete, refuse_job_delete, delete_requests, delete_requests_told), trigger
  delete_request_drop on sessions, bin_job re-made (closes a waiting request). Self-checks L1–L6;
  schema.sql ENDS with its section (115g). Isolation 38a–38c; ⚠ isolation-test.sql removes every
  seat line of its own run at the end (seat0 … `at = now()`) — never widen it to others' lines.
- `supabase/functions/bin-files/index.js` (V172) — ONE self-contained file (no imports; pasted
  into the dashboard): deletes the photo files of jobs gone for good from Recently deleted
  (`bin_files_due` → Storage DELETE in batches of 100 → `bin_files_done`), service key only,
  "Verify JWT" OFF. Asked by the database (`bin_files_nudge`, pg_net) when bin_settings.files_url
  is set. Harness 114g imports it in Node.
- `supabase/functions/` (V142) — the Edge Functions (Deno, plain JS, no packages):
  `billing-checkout`, `billing-portal`, `stripe-webhook` (+ V169 `billing-seats`,
  `billing-switch`), each a one-line `index.js`
  serving a maker from `_shared/billing.js` (all the logic). Deployed with "Verify JWT"
  OFF (they check the caller themselves / Stripe's signature). Secrets in Supabase:
  STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_MONTH, STRIPE_PRICE_YEAR,
  optional APP_ORIGINS. ⚠ The webhook always re-reads the subscription from Stripe.
  ⚠ A `sb_secret_` key goes on `apikey` only. Harness 81d imports `_shared/billing.js`
  in Node with a pretend Stripe + database; M1421–M1434.
  V169: secrets STRIPE_PRICE_SEAT_MONTH / _YEAR, RESEND_API_KEY (optional EMAIL_FROM).
  `seatsRun` makes Stripe's seat line = the DATABASE's count (`billing_seats_due`), claims
  changes (`billing_seats_told` returns ids) before emailing the Owner (Resend), records
  (`billing_seats_record`, `billing_seats_result` — V169.1: Resend's reason kept). The webhook records Stripe's seat count;
  `subscriptionFacts(sub, seatIds)` reads the BASE line's interval. ⚠ PENCE (server) =
  PLAN_PENCE (config.js) = Stripe's prices. Harness 109d; M2181–M2197.
  V169 SQL: `supabase/v169-seats.sql` (E1–E7; schema.sql's LAST section — 109e). Trigger
  `seat_note` on memberships → `seat_changes` (closed); `billing_settings.seats_url` +
  pg_cron `patgo-seats` (`seats_nudge`, pg_net, every 10 min while owed). App reads:
  `business_seats()`, `seats_seen(o)`. Isolation 34a–34c.
- `manifest.webmanifest` — icons, name, display mode.
- Icons (V109): `favicon.ico` (the plug alone, 16/32/48 — browser tab) and
  `apple-touch-icon.png` (180, home screen) are linked in **index.html** and
  precached in **sw.js** ASSETS; `icon-192/512.png` are the manifest's.
  `patgo-mark-128.png` is not used by the app. Harness 46c.

## V205 — the polish list (R111). No SQL, no new script, no storage key
- certs.js `certsSettingsMay` / `certsSettingsOpen` — the way to the certificate settings (office.js `officeCertMine`: the main business's Owner / Office). `state.certsReturn`: Back and Save return to Certificates (settings-actions.js `settingsBackNav`; office.js `officeSetupHeadHTML` draws the way back); session.js `setView` drops it on any other page.
- pdfpreview.js `renderPdfPagesToContainer(blob, container, onPage)` — a page goes in once drawn. Callers: report.js, certlook.js.
- styles.css @@ V205 — ⚠ every `select` has the app's own arrow: a new select needs no arrow of its own, and a class that sets `background` whole is outweighed on purpose.
- ⚠ A new Settings page needs a line in `settingsPageSubtitle` (152d).

## V206 — what the full test found, part 1 (R112). supabase/v206-full-test.sql (K1–K8); no new script; one storage key (WINDOW_KEY, reset 'work', never in a backup)
- One window: storage.js `windowClaim` (boot.js, before anything is read) / `windowMine` / `windowGone`. ⚠ Anything new that writes jobs, settings or sync state straight to localStorage asks `windowMine()` first.
- `todayISO()` is the device's calendar day (session.js `reminderLocalDay`). ⚠ Never `toISOString().slice(0, 10)` for a day.
- Certificate settings of a business that isn't the main one: business.js `businessCertOpen(org, go)` / `businessCertLeave` / `businessCertOtherSave`. ⚠ While `state.certFor` is set, `state.reportSettings` is ANOTHER business's: what stores, syncs or backs up asks storage.js `ownReportSettings()`. setView puts it back.
- Next number: report.js `certNextLowest`, `certPrefixOf`; business.js `certNextAsk` (rpc cert_lowest); the cloud's `_cert_next` steps over a used one. settings-actions.js `saveReportSettingsForm` may finish later than its call.
- Office correction + an engineer's changes: sync.js `syncFoldCorrections` (only when the corrections are provably the cloud's only difference), `syncUndoCorrections`; a held job's `fix`; render-help.js `syncFixWho` / `syncFixLine`. ⚠ A new field correct_job may change needs nothing here, but a new way the cloud writes a locked job makes it fall back to asking.
- "Certificate to make again" = corrected OR locked again since: session.js `jobRelockedSinceCertificate`, sync.js `_syncRedo`, settings-actions.js `cloudJobsModel`, SQL today_counts. Change all together.
- session.js `assetNoKey` — one asset number, whatever its capitals: the test screen, a correction, an import.
- harness/rig/ — the test rig. Not run by run.js.

## V207 — what the full test found, part 2 (R112). No SQL, no new script, no storage key
- A job waiting for a decision: render-core.js `heldJobs` / `heldJobsBannerHTML` (in `jobsBanners().held`: Jobs list, office Jobs, Today) / `heldOverviewHTML`. One that joins by itself (`fix.wait`) is left out.
- render-review.js `cloudLookTitlePaint`: the open job's heading (sheet or office side) after a correction; `_cloudFixFollow` remakes row.title / client.
- settings-actions.js `certNextPreview` / `certNextLive`: the next number as typed, display only. ⚠ Anything that redraws a certificate settings page calls `captureReportTextInputs()` first (templates do now).
- assign.js `_assignPerson`: a name from the planned list's people, else business.js `businessTeam()` (somebody moved to the Office).
- today.js: one 'now' row a person; the others `kind: 'quiet', earlier: true`.
- retests.js: `_retRowTake` puts a changed site right at once; ⚠ your OWN list must be sent (`syncPush({ pull: true })`: without pull a run right after a save sends no records) before the page is read again. `hidden` / `soonest` on the model.
- clients.js `clientsPath()`: the words for where Clients is. ⚠ Never write "Settings → Clients".
- session.js createSession: the starting number goes through `splitAssetNo` (A9 = prefix A, 9).
- instruments.js `engineerNameKeep()` before Engineer & Tester is left or redrawn.
- render-settings.js `settingsTitleOf` / `_settingsOfficeOnly`: somebody who only does office work has "Your Name", no testers.
- reset.js `resetUnsent()`; backup.js `BACKUP_VERSION` (a higher one is refused).
- report.js: `certLookLater(…, to)` runs for Classic too, on the certificate's own later pages; page 1 is untouched. `sigSquare`: shared with combine.js.
- office.js: a changed window redraws pages with boxes, keeping what was typed (`officeTypedTake` / `Put`); `_officeMayRedraw`, not `_syncSafeToRepaint`; tried again when a box is left. `officeWhole`: numbers unsplit.

---

## V208 — lifetime stats follow the account (R113). supabase/v208-lifetime.sql; one script (tested.js); one storage key (TESTED_KEY)

tested.js (after history.js) — the account's figures as last heard + items logged here since (`testedFigures`), the asking (`testedWant` from the line's own drawing → `testedRead`: note the time, send, `tested_seed` once, `tested_mine`), Your testing (`testedOpen`).
- session.js `computeAppStats` asks `testedFigures` first; null (signed out, never heard, no tested.js) → V59's live + archived.
- ⚠ Imported = `itemImported(sess, it)` (session.js): `imp: true` (csv.js) or no `ts` in a job still called "Imported: …". The SQL's `_tested_tally` has the same rule: change both. A new importer (PATGuard) must set `imp`.
- ⚠ The line (`renderStatsFooterHTML`, render-settings.js; phone hub and the wide layout's `.set-nav`) is an EASTER EGG: no role, icon, underline or pointer, no word of it in Help / About / What's new (155d).
- ⚠ Never add the cloud's figure to state.archivedStats: a job that left this device is in both.
- SQL: `tested_note` triggers on sessions and job_bin → one line a job in tested_jobs, kept when the job goes. A fault there is a warning, never a refused job.

## V210 — the tutorials for the business pages (R114 4A–6A). One script (tourbiz.js); no SQL, no storage key
tourbiz.js (after every page it draws, before scanner.js; optional) — the made-up business (`tutBizMake`), its seven step lists, `TUTORIALS_BIZ` pushed onto tour.js's `TUTORIALS`. tour.js holds only the hooks: `_tut.biz`, `_tut.level`, `_tut.steps`, `_tutRoll`.
- A draw swaps three more things than V134's: each page's own `let` memory (`TUT_BIZ_VARS`), functions (`tutBizStubs`) and `localStorage.getItem`. All put back in `_tutDraw`'s `finally`.
- ⚠ A business page that gains a new top-level `let` it draws from needs a line in `TUT_BIZ_VARS`; one that asks a new function about the account needs a stand-in, or the real business shows in the practice (158b, 158c).
- ⚠ The cloud's stand-in must never answer (`_tutNever`): what followed would run with the real state back.
- ⚠ `_tutBizCatch` builds a page's sheet by its real function (`assignEdit`, `certsTap`, `retestsMarkOpen`, `_combineStart`, `assignLook`). Renaming a sheet's ids or those functions: look at `TUT_BIZ_SHEETS`.
- ⚠ A business page's heading or button ids are step targets: grep tourbiz.js before renaming one.
- `has` on a step = who sees it, settled as it opens (`_tut.steps`); `when` = passed over if its control isn't there. `also` on a tutorial = other pages it teaches and the step Show me how starts at.
- V210.1: a step that goes on to another page is `_tutBizNext` (lit and tapped); the step before runs `_tutBizPath(key)`, which moves the practice to where that page's button really is (phone: Settings' Business page or the Business tab; bar: More; computer: stays). Sheet still rising: `_tutToRise`, `_tutOverSpot`.
- "Show me how" on these pages: `tutBizHowToHTML`, from office.js `officeHeadHTML`, render-settings.js `renderSettingsSubHeader` and each phone heading.

## V215 — long lists drawn as they are reached; the start (R119). No SQL or script; one key, STARTS_KEY (text)
render-core.js `listDraw` / `listTailHTML` / `listGrow` / `listWatch`; three lists use it: 'phone' (renderSessionsListAreaHTML), 'cloud' (renderCloudListAreaHTML), 'table' (office.js officeTableHTML).
- ⚠ A list on the page may be short of jobs. Never count, tick or find jobs by reading the page: ask the model.
- ⚠ Whatever rewrites a list's markup outside render() calls `listWatch()` after, or the list stops where it is.
- ⚠ A new filter or sort goes in that list's key (the `key` in renderSessionsListAreaHTML, `cloudListKey`), or it starts part way down.
- No IntersectionObserver (the harness) = every row. A test of the short list brings its own (164).
- ⚠ Saving was looked at and LEFT: keeping each job's stored text would miss a change made inside an older job's own parts (readings, corrections) for about 2 ms.
- sw.js: this version's cache by name; only PATGo's own files; PATGo's page whatever follows the ?. boot.js `startNote` / `startWords`: the last 20 openings' times, in About on the test site only.

## V227 — the automatic error report. supabase/v227-fault-report.sql; one script (faults.js); one Edge Function (fault-mail); two storage keys (FAULTS_ON_KEY, FAULTS_KEY)
faults.js (after cloudmark.js; optional) — every failure bugreport.js `recordBugError` keeps is handed to `faultNote`: cleaned (`faultClean`), kept (the last ten, for Diagnostics), queued if signed in and switched on, sent by `faultSend` two seconds later, or 20 s after the next opening (`faultBoot`), or when signal returns. The same fault once a day a device.
- ⚠ **Anonymous, for good.** No account, business, name, job or device id, and the day, never the time. A new thing sent = `faultDevice()` / the rpc's `r`, the SQL's own list (it drops what it doesn't know), 179d's lists, the Privacy page's *What's sent*, and the policy on the website.
- ⚠ What counts: `tap`, `start`, `read`, `save`, `report`, `export`; and `error` / `promise` only when thrown by PATGo's own file (`bugErrorOwn`) and not for want of signal.
- A new place that catches a failure and says so: `+ (typeof faultCaught === 'function' ? faultCaught('report', e) : '')` on the end of its message. It records it and answers " PATGo has been told.", or '' when nothing is sent. A tap that fails is dispatch.js's own → `faultSay()`.
- `kinds` are in two places: faults.js / its callers, and fault_report's list.
- `_scrubCustomerData` looks for every name on the device now (was the 800 longest), and the person's and the business's own.
- FAULTS_KEY is in storage.js STORE_OTHER: it can never hold a start up. The switch is in a backup, never a setup file (that goes to other people).
- SQL: `faults` (one row a different fault: `n`, `told`), `fault_seen` (each report, 90 days, 500 a day), `fault_mail` (address, last sent). `faults_tick` hourly (cron patgo-faults) lets go of old ones and asks fault-mail, whose address is worked out from bin_settings.files_url. ⚠ auth.uid() is asked once, to let them in, and never written.
- `supabase/functions/fault-mail/index.js`: one self-contained file, "Verify JWT" OFF. One email an hour at most, a fault once ever.
- To read them: `select * from public.faults order by last_on desc, n desc;` then `select on_day, v, page, took, d from public.fault_seen where sig = '…';`
- feedback.js `showActionToast(…, title)`: a heading in bold (`.toast-titled`). sync.js `state.sync.took` / `tookSent`: how long the last look and the last send took, this opening only (Diagnostics).
- harness/rig/v227-scenarios.sql.

## V226 — the certificate, the paid seats email, the testing screen's messages (R125). No SQL, script or storage key; one Edge Function (billing-seats)
- report.js `REPORT_INK`: the words in every certificate table, in combine.js and certlook.js too. ⚠ A new table on a certificate says `textColor: REPORT_INK`, or autoTable prints it pale grey. Bold's register has its own (certLookTable).
- The foot says "PATGo", never a version.
- feedback.js `toastPlace()`: a message sits above `#f-asset` whenever that box is on show (the practice job too), else at the bottom. It measures; overlaysCarryOn asks again after every redraw. ⚠ Rename that id and messages go back over Prev / New / Next.
- supabase/functions/_shared/billing.js `seatEmailHTML`: ⚠ names are typed by people, so `_esc` on each. `text` stays beside it: a fact changed in one is changed in both. The logo is inside the file and travels with the email (`content_id`). A 400 or 422 from Resend sends the plain words instead.

## V225 — the first page, sign in, two setup pages (R125). No SQL, script or storage key
- Two whole pages that own #app, like the tutorial: render-core.js `_firstPageDraw` asks onboarding.js `startShows()` (render-help.js renderAccountWall: the launch wall, and the same page before launch on a device with no owner, not set up) then `setupShows()` (renderSetup). `_lastRenderedView` is 'wall', 'setup1' or 'setup2' while one is on show.
- ⚠ They hold boxes and can be redrawn at any moment: what is typed is put back by `_firstPageDraw`, on the same page only. Nothing keeps a password anywhere else.
- ⚠ cloud.js `_cloudRepaint` must redraw the first page too (`_cloudOnStartPage`). From V148 to V224 it didn't: a refused password or a code just sent left it on "Signing in…" / "Sending…" for good.
- cloud.js `startLanded()` = signed in on it. An account that was there: `onboardingDone()`, no save() (⚠ a blank device's settings must never go up over the account's), `state.arriving` until its first read is done. A new one (`pwNew`, or welcome 'due') goes on to setup; its welcome waits for finishOnboarding or tour.js closeTour.
- `state.startPw`: a forgotten password being chosen there. cloudPasswordOpen (Account & Sync) clears it.
- `state.startSkipped`: '' / true ("Use it without an account"; never while cloudWallShows()) / 'again' (setup run again).
- The cards are still cloudSignedOutCardsHTML / cloudPasswordFormHTML, shared with Account & Sync; `page` = true drops the box and heading.
- motion.js: 'first' plays every time PATGo opens on the first page; that page's own logo is hidden until the drawing lands on it.
- ⚠ harness: a test's device starts PAST setup; `firstRun: true` gives a blank one (load.js). harness/rig/gate.js answers an emailed code: 123456.

## V224.1 — one way back (hotfix; no SQL, script or storage key)
- session.js, above setView: `goBack(otherwise)` is what EVERY Back, and every Save that closes its page, calls. `otherwise` = where to go when nothing came before. ⚠ Never write a Back that names its page (176g fails).
- render() calls `trailMove(y)` on every draw, so a page opened by setView or by setting state.view is heard of alike. A new page needs nothing. The place returned to has its group, Jobs tab and scroll.
- Jobs clears the trail. The menu (`_trailMenu`, office.js officeGo) opens a page with no Back; Settings' groups beside the page (`_trailBeside`) and Rules & Setup's tabs aren't steps. A practice isn't on it.
- `_trailOk(e)` passes over what can't be shown any more: a page now hidden, a job gone, the business's pages once signed out.
- officeHeadHTML draws a computer's Back by itself when `pageFrom()` says there is one.
- The Overview's Back says Testing and goes there, so the testing screen's Back passes over the Overview.
- harness/rig/back.js: every link by a real tap, then that page's own Back.

## V224 — the settings pages (R125). No SQL, script or storage key
- render-settings.js: a settings page is made of `setSwitchHTML` (a switch, ONE line under it), `setMoreHTML` (the rest, a tap away), `setRowHTML` (a line; with an `action` it opens something and has an arrow) and `setSaveHTML` (Save, and putting things back as a link). ⚠ What goes in as title / sub / value is HTML: escape a typed name where you hand it in. ⚠ A redraw shuts a <details>: nothing that must be seen goes inside one.
- render-help.js: view `cloudAccount` is **Account & Sync**, one page: accountStatusHTML (is everything safe, Sync now, held jobs) + accountBodyHTML. The phone's catCloud group opens it; on a computer accountBodyHTML(true) is in the pane beside the groups. `accountOnScreen()` = can it be seen, for anything that repaints it. View `cloudSync` is now *How Syncing Works*: counts, long words, Check the connection. ⚠ Held jobs are answered on cloudAccount, never cloudSync.
- ⚠ A held job never reads "Everything is safe": accountStatusHTML asks syncStatusSummary().held as well as the cloud mark (a tutorial's mark doesn't know).
- `_settingsParentNav`: a page's parent, only for when nothing came before it (V224.1). SETTINGS_PAGE_PARENTS says which group is lit.
- business.js businessPageHTML: the Business page is rows; places / rules / kit / words / testers each give theirs (`…BizHTML`). Paid seats' detail is a pop-up (businessSeatsOpen).
- Subscription: planPickHTML shows both prices; `billing-choose` goes straight to billingCheckout. `billingSubscribe` (the pop-up) is still used by the lock screens.
- multipick.js: `state.multiPickEdit` = the one open (its number, or 'new'); null = the list. The switch saves by itself.
- About is a logo and three rows; What's New (settingsNews: the three-version list lives here), Privacy (settingsPrivacy). Reload is on Contact, first-time setup on Export / Import Setup.
- bugreport.js **Diagnostics**: ⚠ hidden on purpose: seven taps on About's logo, then the link once the self-test ends. Never in Help, What's New, Search or a tutorial (175h). Anything it shows goes through _scrubCustomerData.

## V223 — one top for every page, empty pages, cards on the lists (R125). No SQL, script or storage key
- render-core.js `pageTopHTML({ title, back, backArg, backId, right, how })` draws the top of every page but the testing screen, the Overview, the tabs of Jobs and Today / People / History (`.td-head`) and the office's (office.js officeHeadHTML). ⚠ 174a fails on a `<header class="header-row">` anywhere else. Settings pages go through renderSettingsSubHeader.
- The **?** is tour.js tutShowMeHowHTML(state.view), asked for by pageHowHTML: a tutorial's `page` or `also` is all a page needs. `how: false` where one page stands in for another (the access code).
- **The arrow:** `pageAgainHTML(action, busy, at)`, id `page-again`. ⚠ A page repainted in place must call `pageAgainPaint(busy, at)` in its paint, or the arrow never stops. No "Checked at … Refresh" lines.
- `emptyStateHTML(icon, title, body, action words, action, id)`: for a page with nothing in it yet. ⚠ A search or filter that finds nothing is one grey line instead.
- **Filter:** `filterSheetOpen(html, tap)` (render-review.js) is the one sheet for Business, Certificates and Retests; build it with cfSheetHTML / cfGroup / cfChip, the button with filterBtnHTML, what is on with filterTagsHTML. The Testing tab's has drop-downs and is still its own (V222).
- `phoneJobCardHTML(sess, { certFind, … })` (render-core.js) is a job on this device as the one card: Testing, Jobs on This Device, Reports. `open`, `lead`, `extra`, `btns`, `cls` change it for another page.
- assign.js: `.plan-card` is a card that is one button; `.assign-site` one card with a `.plan-row` each. `_assignNoteHTML` is the note in both places.
- retests.js: `_retCardsHTML` on a phone, `_retTableHTML` where officeWide().
- ⚠ `.jc-counts` runs over the icons' column on purpose (the icons sit lower): never put anything tall in it.

## V222 — finishing a job, the one job card, the simpler Overview (R125). One script (finish.js); no SQL, no storage key
finish.js (NOT optional: boot.js asks for it) — the card, the certificate question, Finish job, the finished box, the notices, the icons on somebody else's job.
- ⚠ People read "finished"; what is stored is still `locked` / `lockedAt`. Finishing stops NEW items only (items can still be corrected on the Overview), so no words may say a finished job can't change.
- `jobCardHTML({open, title, client, biz, date, counts, who, state, btns…})` is the ONLY job card: Jobs, Business, drift.js. The date and business have a column of their own on the right, however long the site. A new list of jobs uses it.
- `finishOpen` → the sheet (`finishChecks`: numbers repeated, fails with no reason, the tester, the business's rules) → `finishGo` → session.js `_lockJob`. The lock switch and lockJobFinish(Ask) are gone. The sheet has inputs: it never calls render().
- `jobNeedSet` / `siteCertOff`: "needs certificate" tapped on a card: this job, or the site for good (certNeed, V200).
- The Overview shows ONLY what the job has: name, counts, Finish or the finished box, buttons, search, items; one blue box (given-to-you note, then site notes) when there is one; a teammate's line; the business if there are two or more. Job notes, certificate number, site notes live in Job settings (`renderJobNotesCardHTML`).
- `noticesHTML([…])` shows the first and "N more notices". `state.noticesOpen`, `state.jobsFilterOpen`: this visit only.
- The cloud job (`renderCloudLookBody`) is drawn like the Overview. `cloudCardGo` / `cloudCardAsk` / `cloudLookThen`: an icon on somebody else's card reads the job first, then does it. Certificate only once finished; the bin follows cloudLookBinState.
- `.why-fail` = why an item failed, in --fail-word. Never on a pass's note.
- `ov-bar` is sticky and `.overview-filters` sticks under it: change one's height and look at the other (`ovBarWatch`).
- bugreport.js `recordBugError(kind, …)`: dispatch.js's caught taps and boot.js's failed start are kept too, for Report a problem only. Nothing sends itself.

## V221 — the testing screen's place; a menu down the side for everybody (R124). No SQL, no storage key, no new script
- events.js `entryPlace…`: touch only. The first box tapped notes where the page is; `entryPlaceSettle` goes back, in one step, once nobody is in a box, the keyboard is down, no finger is down (or lifted in the last 350 ms) and no pop-up is open, and folds the note box in the same draw. ⚠ Never on the box being left: PASS would move under the finger. render() calls `entryPlaceAfterRender` (a box drawn away never says it was left).
- office.js: ask `officeMenuSide()` for "is there a menu down the side" (the page then has no tabs, cog or cloud of its own), `officeWide()` for the office's own wide pages, `officeRail()` for slim. `officePlain()` = an Engineer or nobody signed in, from 740 wide: `officeLevel()` stays '' for them, so nothing of the office's opens. Body classes: office-on, office-rail-on, office-plain-on.
- ⚠ 700–739 wide keeps V193's bar and More (tests use 720 × 1000 for it). `_officeLayoutKey` says when a turn needs a redraw.
- ⚠ A tutorial knows its own level: `officeSideAt(_tut.level)`, never officeMenuSide(). An Engineer's or a signed-out person's tutorials stay in the phone's layout.
- styles.css `.jobs-room .sessions-list`: cards side by side, 296px or more. A list drawn in anything but `.sessions-list` stays one under another.

## V220 — the animations, the update card (R123). One script (motion.js); no SQL; two storage keys (MOTION_KEY, OPENED_KEY)
motion.js (straight after icons.js; optional) — the drawing (`_moDraw`: read / test / disc / tick / send / open, as agreed on the mock-ups), one frame loop (`_moStep`), the opening (`moOpening`, boot.js calls it once after the first render), the card (`moCard`), pictures inside a page (`moWaitHTML`, `moPicHTML`).
- Everywhere else calls utils.js: `waitHTML(html, kind)` round the words of a wait, `sayCard(kind, title, words, toast)` for something finished or on its way. Off, Reduce Motion, an old browser or no motion.js → the old words, the old toast.
- ⚠ NOTHING on the testing screen: moCard refuses there, `_moOpenKind` only answers on HOME_VIEWS, and 171g fails if renderEntry calls any of it.
- ⚠ A picture in written markup starts itself: its BOX has the `mo-in` animation (styles.css) and motion.js hears `animationstart`. The animation goes on the box round the canvas, never on the canvas. The half second is the box's animation-delay; `_moSince` carries it over a redraw.
- ⚠ An ordinary start pays only for reading the file: draw, measure or make nothing at load (V219 and V220 open in the same time). `.boot-wait`'s own animation starts the slow-start picture.
- ⚠ sayCard shows a moment later (setTimeout 0): the pop-up just answered is still on the page when it is called.
- ⚠ While the opening plays: `moOpeningOn()` holds an update (updateSafeMoment) and the cloud's card (cloudNoteMay). PATGo restarting itself leaves `patgo-restart` in sessionStorage so it isn't taken for an opening.
- ⚠ .update-banner FADES where it stands, 18px down under body.top-solid, and never crosses #top-strip: iOS takes the clock's colour from what is there. It waits for the new version's name (`state.updateNaming`, `_updateBannerUp`), 600 ms at most.
- A layer over the whole page starts at top: 12px under body.top-solid (#mo-open too).

## V219 — what the second full test found (R122). supabase/v219-client-list.sql; no script or storage key
- **A team's client list** starts and grows in the database: trigger `places_from_job` on sessions. ⚠ It runs on every job sent, so its first two lines must stay first; it swallows its own faults, so a job is never refused. Empty list → `_places_seed` (all jobs), unless History has a `place_gone` for that business (emptied on purpose) → this job's place only. A place known by any name (`_place_at`) is left alone. The app's own `place_add` is as it was.
- `certNoBoxShown(sess)` (render-review.js) and setSessionCertNo: an Engineer on a firm's job can only take a number off.
- `cloudFixNotesAsk` (settings-actions.js) asks before cloudFixSave sends. openChoiceSheet's `over` = a z-index, for a question asked from the correction sheet (303).
- `_assignSameFirst` / `me.sameOk` (assign.js): yes to one clash; a different one asks again.
- The first-run fill of your own list (`seedClientsSitesFromSessions`) IS rebuildClientsFromSessions, and only runs when neither list was ever saved.
- ⚠ About's hidden taps: `_aboutTaps(which, open)`. Never named on a screen, in Help or in What's new.
- harness/rig has look/kit.js (what a page looks like, measured), h.js + tut.js (journeys, every tutorial).

## V218 — the final tidy (R115). No SQL, script or storage key
- ⚠ Words on a screen: "testing screen" (never test or entry screen), "this device", "Settings → Group → Page". 169d and 169e fail otherwise; 169e checks every path against data.js, so a renamed page finds its own mentions.
- ⚠ A function nothing uses fails 169f. Two are kept for the tests: parseStoredSessions, retestsForget. Every reset and takeover reloads the page, so nothing needs a "forget what's in memory" call.
- `cloudTestWord()` (render-help.js): " (test)" on the Account and Sync headings, on the test site only. Never write "(test)" into a page.
- A backup holds what is on the DEVICE: jobs kept only in the cloud aren't in it, and the Backup page, the Glossary and Export everything say so.
- BACKLOG.md holds open items only; its past is `PATGo_Backlog_History_1.md` in the Claude project.

## V217 — five known faults, the database's warnings (R115). supabase/v217-known-faults.sql; no script or storage key
- **A site moved to another client**: `under` on a site (own record and business_places; `un` in the cloud's rows), every name its old client went by, '' = it had none, ABSENT when none. clients.js `placeMoved` (the only way to change a site's client), `siteMovedFor` (asked last, by siteForSession, placesSiteForJob, certNeedFinder). ⚠ Only for finding a job's site: jobPlaceRefs / placesFind / _place_put never ask, so a new job typed the old way is a new site. ⚠ withPlaceLinks keeps `under` when its caller doesn't name it, unlike aka / apart. The SQL's four readers (retest_due, _retest_links, today_counts, _place_at) repeat the rule: change all.
- **One place, several names**: `_place_lines(o, line)` = every line that means that place; site_also, site_also_job, combine_list, combine_save ask it. By the line, never the job's link. A certificate of jobs with two names prints `_place_now`, the list's; `site` in combine_save's answer.
- **A corrected site** relinks the job (`_job_link`, new places added as New job does). The change carries `l` {c, s}, the links before; sync.js syncFoldCorrections puts them back before comparing. ⚠ Anything else correct_job ever changes beside the field itself must be in the change too, or an engineer's own work is asked about.
- **Certificate numbers**: `cert_given` holds one given out without moving the counter (another year's). _cert_high reads it.
- **Who makes no certificates**: `business_certs_off` → SIGN_KEY `off` (sign.js signOffRead / signCertsOff), asked only where this device doesn't hold the settings. ⚠ Same rule as today_counts' off_: change both.
- **A drifted job's card** (drift.js `_driftTag`): the cloud list's row when held, else `k` in its summary (_syncCertPicks), by jobCertTagHTML.
- ⚠ Re-running v167, v183, v184, v187, v189, v190, v200 or v206's SQL → run v217-known-faults.sql again after.

## V216 — bottom pop-ups swipe down (R120). No SQL, script or storage key
events.js, at its end: `initSheetSwipe()` (boot.js), one set of touch listeners on the document for every `.bulk-sheet` / `.fail-sheet`. `sheetForget()` is called by overlaysCarryOn and focusSheetClosed.
- Closing = a tap on that pop-up's own backdrop. ⚠ A backdrop inside #app that must not close has NO data-action: then the pop-up springs back and shows no bar. One on <body> always closes.
- ⚠ Typed or changed = its boxes differ from when they were first touched (kept by pop-up id or aria-label, and by box id), ink on a signature, or photos staged on a fail. A new kind of unsaved thing in a pop-up needs a line in `sheetTyped`. A search box is type="search", or it counts.
- ⚠ The first moves are refused (or an iPhone scrolls the page behind), so a finger that moved under 10 px has its tap given back by `_sheetTap`. Never touch-action on the pop-up itself.
- Left alone: the office's middle pop-ups, the dock, the cloud's card, a tutorial's, a canvas, a drop-down, the box being typed in.

## V215.1 — the dimming fades in from the clock's strip (hotfix). No SQL, script or storage key
styles.css @@ V215.1; tour.js `tutFadeHTML`, `_tutDimSet`, `_tutPatch`. Only under `body.top-solid`; every other device has the flat dimming.
- V216.2: behind a pop-up in the middle of the page it fades at the bottom too, over the last 120 px (`--dim-foot`): the cloud's card (`:has(+ #cloud-sheet)`) and the office's (`office-wide-on`, 700 px). ⚠ A new middle pop-up goes in that list.
- ⚠ Dimming the clock's part in step with the page was tried (seven test pages filmed on Peter's phone, 26 Dec) and dropped: iOS fades it in its own time. Don't start it again without reading the handoff.
- ⚠ A new layer that dims the whole page (anything painted `var(--backdrop)`) goes in @@ V215.1's list (165a fails without) and starts at `top: 12px`: over the strip, iOS may stop finding it.
- ⚠ `--dim-a`, `--tut-rgb`, `--tut-a` repeat `--backdrop` and `--tut-dim` in all three theme blocks: change both (165b). The tutorials' 120 px is in TUT_FADE_H and `.tut-patch`: change both (165c).

## V214 — the solid edge under an iPhone's clock (R118). No SQL, script or storage key
index.html no longer asks for `black-translucent`; session.js `topStrip()` puts one element, `#top-strip` (12 px, first in <body>), and `top-solid` on <body>; `initTopStrip()` (boot.js) watches the theme. styles.css @@ V214.
- Only in an app opened from an iPhone's or iPad's Home Screen where iOS keeps no room at the top of the page (icons added since V214). An older icon, Android and computers: nothing at all.
- ⚠ iOS finds it 4 px down in the middle: never `pointer-events: none`, never thinner than 11 px, nothing else in front there. Nothing drawn in the top 12 px of any page (the testing screen's two buttons are in front of it, z 31 over 30).
- ⚠ V214.1: its colour is the page's and never changes but with the theme. iOS recolours the clock's part in its own time, so anything timed with a pop-up looks wrong on a real iPhone.
- ⚠ Never `100vh` on its own: `var(--win-h, 100vh)`. iOS gives 100vh too tall there. ⚠ Something fixed or sticky at the very top needs a `body.top-solid` line starting it at 12 px.

## V213 — the testing screen holds still on a phone (R117). No SQL, script or storage key
session.js `entryStill()` (shorter side under 600 px, not a filled screen) → `en-still` on <body>; render-core.js renderEntry asks it too: `.note-line`, `.note-extras`, `.has-multi`. styles.css @@ V213.
- ⚠ PASS sits in the same place on every item. Anything new shown only on a COMPLETED item goes on a line that is there anyway (the count's, the Asset number heading's, the note's), never on one of its own.
- `form.noteOpen` = Add note / the note was tapped ('show-notes'); loadFormForCursor makes a form without it, so the note is shut again. `form.showNotes` still means "has a note, or is having one typed". What is saved is form.notes, open or shut.
- ⚠ `#entry-photo-btn` and `#entry-pin-btn` are `.note-link` on a phone and `.entry-photo-btn` on a tablet: find them by id.
- ⚠ A real iPhone draws this screen about 11 px taller than Chrome: ENTRY_NEEDS has it in; add it to anything measured in Chrome.

## V212 — the testing screen on a phone it doesn't quite fit (R116). No SQL, script or storage key
session.js `applyEntryFill` puts `en-tight` on <body> (`entryTight`, `entryEdges`, ENTRY_NEEDS); styles.css @@ V212 makes the gaps smaller.
- ⚠ The testing screen is sacred (Peter). BLANK SPACE ONLY: no rule there may touch a button's or box's own size, words or order (161c). ⚠ By the phone's and the words' size, never by what is on the screen, or PASS moves from one item to the next.
- ⚠ Something new on the testing screen for everyone changes what an ordinary item needs: measure again and put ENTRY_NEEDS right. entryEdges is read each time on purpose: iOS can say 0 as it opens.
- `.screen` min-height is 100vh LESS the safe areas (body pads by them). A plain 100vh makes every page slide on an iPhone.

## V211 — the top of the Jobs screen, and the cloud (R115). One script (cloudmark.js); no SQL, no storage key
cloudmark.js (after tested.js; optional) — which cloud (`cloudMarkState`: look / ok / send / off / ask), drawing it (`cloudMarkHTML`), the card in the middle (`_cloudMarkSay`, `cloudNoteShow`, `cloudNoteMay`), "Last synced" (`cloudMarkLastWords`), the pop-up a tap opens (`cloudMarkOpen`, `cloudSheetHTML`; V211.1: `#cloud-sheet` in styles.css makes it the card's twin, dark in both themes: no theme colours inside it).
- Coupling: sync.js `syncOwnerPending(uid, quick)` (what is left; `quick` reuses fingerprints, NEVER for a takeover), `state.sync.netFails` / `authFail` (set by syncPush's own ending, from the words it chose), `cloudMarkSoon` called there and at the end of render(). boot.js `cloudMarkBoot`.
- ⚠ A page being drawn never works the state out: `cloudMarkHTML` draws the last answer, `cloudMarkSoon` asks after. ⚠ `#cloud-mark` is once a page: the menu's foot at 'full' (office.js), the header otherwise. ⚠ A card only on a page with `#cloud-mark`, never the testing screen.
- ⚠ A new reason only a person can settle: a line in `cloudMarkAsks`, or the cloud shows a tick over it.
- render-core.js renderSessions: signed in with no office level, `.jobs-tabs` IS the title; `#screen-title` is an sr-only heading. `jobsReportsMay` = may this person use the Reports list; its button is gone where Business has Certificates, and certs.js `certs-make` is the way there (`state.reportsBack`).
- Gone: the TEST strip (cloud.js), the shield on job cards. A practice (tour.js) works its cloud out from its own sample jobs.
