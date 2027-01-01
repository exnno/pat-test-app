/*!
 * PATGo PWA — config.js (constants & factories)
 * v86 (September 2026)
 * Copyright (c) 2026 Peter Birchley. All rights reserved.
 * Unauthorised use, reproduction, or distribution prohibited.
 * See LICENSE.txt for full terms.
 *
 * All app-wide constants and the small factories that build default objects:
 * version label, localStorage key names, caps, timeouts, feature-flag keys.
 * No state.
 *
 * v71: the long lists moved OUT to data.js — item types, fail reasons,
 * descriptions, CSV columns, reading-field tables, fail-reason tags, the
 * settings hub tables, the setup section table, the bug-report option lists,
 * the footer logo and the resistance-calculator tables. They are byte
 * identical there; only their address changed. Rule of thumb for where a new
 * value goes: a number or key you would TUNE lives here; a list you would EDIT
 * AN ENTRY OF lives in data.js.
 *
 * Loaded first; data.js loads immediately after, and everything else may
 * reference both. ⚠ Nothing at this file's TOP LEVEL may read a data.js name —
 * config.js runs before it. Inside a function body is fine (see
 * makeEmptyBugDraft, which reads three bug-report defaults from data.js).
 */

const APP_VERSION = 'V227';

const STORAGE_KEY = 'pat:sessions';
const ACTIVE_KEY = 'pat:active';
const ITEMS_KEY = 'pat:itemtypes';        // legacy (pre-v9). Read for migration.
const FAIL_REASONS_KEY = 'pat:failreasons';
const ENGINEER_KEY = 'pat:engineer';
const DESCRIPTIONS_KEY = 'pat:descriptions';
const SORT_KEY = 'pat:sort';
const THEME_KEY = 'pat:theme';            // v7: 'system' | 'light' | 'dark'
const TEXT_SIZE_KEY = 'pat:textsize';     // V121: 'standard' | 'large' | 'larger' (per phone, like the theme)
const TEXT_SIZES = ['standard', 'large', 'larger'];   // V121: anything else reads as 'standard'
// V196 (R102): the testing screen on a big screen — JSON {on, lay, left}, this device only
// (never synced, never in a backup). lay: how it sits when wider than tall.
const TABLET_KEY = 'pat:tablet';
const TABLET_LAYOUTS = ['c', 'a', 'b', 'd'];   // the first is what everyone starts with
const HAPTICS_KEY = 'pat:haptics';        // v7: '1' | '0'
const ITEM_PRESETS_KEY = 'pat:itempresets';     // v9: JSON [{id,name,items:[...]}]
const ACTIVE_PRESET_KEY = 'pat:activepreset';   // v9: preset id

// v11: new persistence keys.
//   LAST_BACKUP_KEY     — ISO timestamp of last successful JSON backup export.
//                         Drives the 7-day reminder banner on the Sessions list.
//   BACKUP_SNOOZE_KEY   — ISO timestamp until which the reminder is suppressed.
//                         Set to now + 24h when the user taps "Remind me later"
//                         or dismisses the banner.
//   CSV_COLUMNS_KEY     — JSON array of {id, header, visible} configuring the
//                         CSV export. See DEFAULT_CSV_COLUMNS in data.js.
//   TESTER_KEY, CAL_*   — Optional tester type + calibration info shown on the
//                         User Settings page. v12 update: these now also flow
//                         through to CSV exports via four new default-hidden
//                         columns. Toggle in Settings → CSV Columns.
// v12: WELCOME_KEY renamed from pat:v11welcome → pat:v12welcome. The new modal
//                  fires for everyone again. The old key (if present in storage
//                  from v11 users) is orphaned and harmless — we don't bother
//                  cleaning it up since it's a single string-valued flag.
// v13: tester split into manufacturer + model — two new keys replace
//                  TESTER_KEY. The old key is read once during migration
//                  (loadV11Settings) and its value is dumped into
//                  testerModel (since the existing field was free-form and
//                  the model name is the more specific bit users tend to
//                  recall). Old key is then cleared. WELCOME_KEY rolled
//                  forward to pat:v13welcome for the new modal.
const LAST_BACKUP_KEY = 'pat:lastbackup';
const BACKUP_SNOOZE_KEY = 'pat:backupsnooze';
const CSV_COLUMNS_KEY = 'pat:csvcolumns';
const TESTER_KEY = 'pat:tester';            // v13: legacy. Read for migration only.
const TESTER_MAKE_KEY = 'pat:testermake';   // v13
const TESTER_MODEL_KEY = 'pat:testermodel'; // v13
const CAL_DATE_KEY = 'pat:caldate';
const CAL_CERT_KEY = 'pat:calcert';
const CAL_DUE_KEY = 'pat:caldue';

// v66: multiple test instruments. The five keys above are NOT retired — they
// remain the persisted mirror of whichever instrument is ACTIVE, so the legacy
// load/save path in storage.js is untouched and old backups still restore.
// The list itself is the source of truth and lives here.
//   INSTRUMENTS_KEY        JSON array of { id, make, model, calDate,
//                          calCertNo, calDue }
//   ACTIVE_INSTRUMENT_KEY  the id of the instrument new jobs are stamped with
// ⚠ Absence of INSTRUMENTS_KEY means "pre-v66, migrate the flat fields". An
// EMPTY ARRAY means "the user deleted them all" — the two must stay
// distinguishable or emptying the list resurrects it on next launch. See
// loadInstruments() in instruments.js.
const INSTRUMENTS_KEY = 'pat:instruments';
const ACTIVE_INSTRUMENT_KEY = 'pat:activeinstrument';

// Cap on saved instruments (decision 6A). Enough for a sole trader with a spare
// and a loaner; keeps the list a list rather than a database.
const INSTRUMENTS_MAX = 5;
// v83 (decision 4A): INSTRUMENTS_MAX is the ADD BUTTON's limit and nothing
// else's. Two phones on one account can hold more than five between them, and
// once they sync each has the lot. Cutting the list at five when it loads would
// drop the sixth on every reopen, and the next sync would bring it straight
// back — a loop that never settles, and a delete nobody made. This ceiling is
// only a guard against a garbage value in storage or a hand-edited backup.
const INSTRUMENTS_STORED_MAX = 100;
// ---------- Welcome-modal "seen" key (v63: DERIVED, not version-named) ----------
//
// ⚠ READ THIS BEFORE ROLLING A WELCOME MODAL. It is now a ONE-LINE edit, in this
// file only. Nothing else in the codebase ever needs to change again.
//
// THE PROBLEM V63 FIXED. Up to v62 the key was a version-NAMED identifier
// (`V62_WELCOME_KEY`), and that identifier was written into SIX files: here,
// storage.js (reads it in load()), state.js (its matching flag), dispatch.js
// (passes it to dismissWelcome), boot.js (the integrity guard) and render-core.js
// (the modal gate). All six had to roll together, every single feature release.
//
// Land them out of step — one file not committed, or one still served from a
// stale service-worker cache — and storage.js referenced an identifier config.js
// no longer declared. A bare undeclared identifier throws a ReferenceError, it
// threw INSIDE load(), and nothing caught it. That is the V61 white screen.
// v61.2 added the boot guard, which helped, but it only moved the coupling from
// five files to six: a stale boot.js checks the OLD name, passes happily, and
// load() still throws.
//
// THE FIX. The identifier names are now FIXED FOREVER — `WELCOME_KEY` here,
// `state.welcomeSeen` in state.js. Only a string VALUE changes between releases,
// and a wrong string cannot throw. The worst a mismatch can now do is show or
// suppress a "what's new" modal. It can no longer stop the app opening.
//
// WELCOME_VERSION is deliberately its own constant rather than being derived from
// APP_VERSION, because most releases roll a version WITHOUT rolling a welcome —
// hotfixes and structural releases like V63 itself. Deriving from APP_VERSION
// would re-show the last modal to everyone who had already dismissed it, every
// time. So: bump this ONLY on a release that genuinely ships a new welcome, and
// leave it alone otherwise.
//
// TO ROLL A WELCOME: change WELCOME_VERSION below to the new release, and write
// the new copy in render-core.js. That is the whole job.
//
// v64 rolls it to 'V64' — the first roll under the v63 design, and it is the ONLY
// line that changes to do it (plus the copy in render-core.js). The key becomes
// 'pat:v64welcome'; nothing else in the codebase names a version.
const WELCOME_VERSION = 'V227';
const WELCOME_KEY = 'pat:' + WELCOME_VERSION.toLowerCase() + 'welcome';

// v47: how long (ms) to hold the quick-pick grid before the preset switcher
// sheet opens. Deliberately a single named constant so the threshold can be
// tuned in one edit.
// v58: dropped 2000 → 1000 for field testing. 2000ms was a long hold for touch
// and made the gesture feel unresponsive. The two guards that stop an accidental
// open are unchanged and independent of this number: the 12px drift slop in
// events.js aborts the timer if the finger moves (so scrolling can't trigger it),
// and the capture-phase click swallow eats the tap that follows a fired
// long-press. If 1000 proves too eager in the field, ~1400 is the next step down
// in aggression; ~600 is the usual long-press sweet spot if it still feels slow.
const QUICK_PICK_LONGPRESS_MS = 1000;

// v77: "Log again ×N" — hold the Copy-last button to add several more copies of
// the item just logged. Same hold threshold as the quick-pick grid on purpose:
// two gestures on one screen that behave differently would be a worse problem
// than either threshold being slightly wrong, so they share the constant above
// rather than getting one each.
//
// REPEAT_MAX_N caps the custom box. 20 is not a technical limit — a batch of 100
// would append fine — it is a damage limit. There is no undo for a batch append
// (Multi Pick has none either; you delete the rows from the Overview), so the
// cap exists so a mistyped "100" cannot bury a job. The preset buttons stay well
// under it; the box is for the occasional 12 or 15.
const REPEAT_MAX_N = 20;
const REPEAT_PRESET_COUNTS = [2, 3, 5, 10];

// ---------------------------------------------------------------------------
// v59: lifetime stats counter (the muted line under the Settings hub footer).
//
// THE DESIGN, in one paragraph, because the "why" is the whole point:
// the figure shown = LIVE (counted from the sessions currently in the app) plus
// ARCHIVED (a small persisted bucket). Nothing is counted per-item as it's
// logged. Instead, at the two — and only two — points where a session leaves the
// app for good (deleteSession, pruneOldSessions), that session's tallies are
// added into the bucket FIRST, then the session goes. That gives a running total
// that survives pruning without any of the failure modes a per-item counter has:
// no double-counting when an item is edited, no drift when a session is edited,
// and no gap for CSV-imported sessions (they simply appear in the live half).
// There are exactly four places state.sessions is reassigned — load, restore,
// prune, delete — and the latter two are the hooks, so no path is unaccounted
// for.
//
// Bucket shape: { items: int, fails: int, types: { 'Kettle': 12, … } }.
const PAT_STATS_KEY = 'pat:archivedStats';

// Cap on how many item-type names the archived bucket keeps. Only the top N by
// count are retained on write; the tail is dropped. A dropped entry can never
// win "most common" (it's by definition rarer than 50 others), and the cap stops
// a one-off typo'd item type living in localStorage forever.
const STATS_TYPE_MAP_MAX = 50;

// The starting bucket for a user who has never had one — also the shape the
// validator falls back to when stored data is missing or garbage. A factory, not
// a shared object, so callers can't mutate the default (same pattern as
// makeDefaultReportSettings).
function makeEmptyArchivedStats() {
  return { items: 0, fails: 0, types: {} };
}
// ---------------------------------------------------------------------------
// v60: one-tap bug report (Settings → Contact).
//
// WHY mailto AND NOT A NETWORK POST: the app is offline-first and engineers are
// usually in a plant room, a riser cupboard or a basement when something breaks
// — i.e. exactly where an HTTP POST would fail. A mailto: hands the composed
// message to the device's own mail client, which queues it in the outbox and
// sends it when signal returns. The bug report therefore cannot be lost by
// being offline, which is the whole point.
const BUG_REPORT_EMAIL = 'hello@patgo.co.uk';

// v71: BUG_REPORT_TYPES / _SEVERITIES / _REPRO and their three defaults moved
// to data.js. makeEmptyBugDraft() below still reads the defaults — safe because
// it reads them at call time, not at load time.

// Minimum characters in the description before Send unlocks. Stops a stray tap
// firing an empty report; low enough not to nag.
const BUG_REPORT_MIN_CHARS = 10;

// How many recent runtime errors the in-memory catcher keeps (v60, decision
// 10A). IN MEMORY ONLY — never written to localStorage, so it cannot grow, cannot
// corrupt a save, and is gone on reload. Three is enough to show the original
// throw plus the fallout it caused.
const BUG_ERROR_BUFFER_MAX = 3;

// Hard cap on the assembled mailto: body. Mail clients vary in what length of
// mailto they'll accept; keeping the payload well under any of them matters more
// than carrying a long essay. The description is truncated, never the
// diagnostics, because the diagnostics are the part the user can't retype.
const BUG_REPORT_MAX_BODY = 4000;

// The empty report draft. A factory rather than a shared object (same reason as
// makeEmptyArchivedStats / makeDefaultReportSettings — callers mutate it freely,
// so they must each get their own). Lives HERE and not in bugreport.js because
// state.js seeds state.bugDraft from it at load time, and state.js runs long
// before bugreport.js is parsed; config.js is loaded first, so this is the only
// safe home for it.
function makeEmptyBugDraft() {
  return {
    type: BUG_REPORT_TYPE_DEFAULT,
    severity: BUG_REPORT_SEVERITY_DEFAULT,
    repro: BUG_REPORT_REPRO_DEFAULT,
    description: '',
    context: '',
    cacheName: ''
  };
}

// ---------------------------------------------------------------------------
// v60: leading zeros in asset numbers (decisions 6B / 7 / 8A).
//
// Cap on the digit width the auto-increment will pad to. Guards against a
// pathological stored value (e.g. a hand-edited backup claiming a width of
// 5000) turning every asset number into a wall of zeros. Real jobs use 3–4.
const ASSET_PAD_MAX = 12;

// V147 (3A): how long the "Renumbered N items · Undo" toast stays up, in ms —
// long enough to read the count and reach the button, short enough that the Undo
// can't be found much later meaning something else.
const RENUMBER_UNDO_MS = 8000;

// ---------------------------------------------------------------------------
// v61: cross-session asset history (decisions Q2A / Q3A / Q4A / Q5C).
//
// How many DIFFERENT jobs must contain the same asset number before the
// Sessions search offers the consolidated history view. Two is the point at
// which "open the job" stops being good enough — one job you can just open; two
// or more is when piecing the history together by hand starts to hurt.
const ASSET_HISTORY_MIN_JOBS = 2;

// Cap on how many past instances the history sheet renders. A pathological case
// (the same asset number typed onto hundreds of items) must not build a wall of
// DOM inside a bottom sheet on a phone. The sheet says so plainly when it trims.
const ASSET_HISTORY_MAX_ROWS = 60;

// ---------------------------------------------------------------------------
// v61: testing time (decisions Q7A / Q8A / Q9A / Q10 / Q11B).
//
// ⚠ THE CAPTURE/EXPOSURE SPLIT — READ THIS BEFORE TOUCHING item.ts.
//
// Before v61, the "Item Timestamps" setting (TIMESTAMPS_KEY) gated BOTH capture
// and display: with it off, no `ts` was ever written and the stored item shape
// was byte-for-byte what it had been before timestamps existed. That guarantee
// is deliberately GONE as of v61.
//
// From v61: `ts` is stamped on EVERY item's first log, always, regardless of the
// setting. The setting now gates EXPOSURE ONLY — whether the Time column appears
// in the CSV. Nothing else about it changed.
//
// WHY: testing time is computed from `ts`, and a derived figure nobody can see
// unless they found and enabled an unrelated setting years ago is not a feature.
// Capture is cheap (`ts` is codec-mapped to a single character in storage.js, so
// roughly 30 bytes an item — a thousand items is ~30 KB of a 5 MB budget) and it
// compounds: every day capture is on is another day of history to compute from.
//
// CONSEQUENCE worth knowing: someone who has always had Item Timestamps off and
// later switches it on will find the CSV Time column populated for everything
// logged since v61, not just from the moment they flipped it. That is an
// improvement, but it looks like the setting acted retrospectively — so it is
// called out in the v61 welcome copy and the handoff rather than left to
// surprise someone.

// A session whose first and last stamps fall on different calendar days doesn't
// have a meaningful elapsed time — a job reopened two days later would read
// "26h 14m", which is worse than useless. Past this many distinct days we label
// the span instead of timing it (decision Q9A).
const DURATION_MULTIDAY_MIN_DAYS = 2;

// Below this, elapsed time is noise rather than information (two items logged
// forty seconds apart). Shown as "under a minute" rather than "0m".
const DURATION_MIN_MS = 60 * 1000;
// v42: the opt-in demo session created on the FRESH onboarding path (decision
// 9A). Tagged with this flag on the session object so the app can label it as an
// example and the user knows it is safe to delete. It is a perfectly ordinary
// session in every other respect (rides through the codec, CSV, reports and
// backups unchanged — the flag is just an extra passthrough field).
const DEMO_SESSION_FLAG = 'isExample';
// V130 (2A): the v43 MOCK sign-in key is gone from the code (named nowhere).
// V79 retired the mock and load() deleted any leftover for 50 releases; nothing
// has ever read it since. Backups still carry no sign-in details at all (a
// backup is a file people email around — it must never hold a credential).
// Real sign-in state is owned by cloud.js; see CLOUD_* below.

// ---- v79: cloud environment -------------------------------------------------
// Which Supabase project this copy of the app talks to is decided by the HOST
// it is served from, never by a hardcoded switch — so the test build cannot
// reach production data even if every visual cue is ignored.
//
// ⚠ EXPLICIT LIST, UNKNOWN = OFF. Any host not named here (localhost, a preview
// URL, a copy someone has put up elsewhere) gets NO cloud at all: no library
// load, no sign-in, no network. Adding a host is a deliberate one-line edit.
//
// exnno.github.io is the TEST deploy (branch main). The product (branch
// Release) runs on workers.dev and has no project yet — its entry is empty, so
// cloud is off there until the Pro project exists. An empty url or key is the
// same as off; cloudAvailable() in cloud.js is the single place that decides.
const CLOUD_HOSTS = {
  'exnno.github.io': 'test',
  'pat-test-app.peterbirchley.workers.dev': 'prod',
};
const CLOUD_PROJECTS = {
  // The publishable key is DESIGNED to sit in public source; row-level security
  // on the server is what protects the data (see supabase/schema.sql).
  test: {
    url: 'https://wawxhlltbddkjkuyfake.supabase.co',
    publishableKey: 'sb_publishable_AWbG-DWBU1Z7mcasPIwT9g_eM-DfxRX',
  },
  prod: { url: '', publishableKey: '' },   // created at the Pro upgrade
};
const CLOUD_ENV = (typeof location !== 'undefined' && location && CLOUD_HOSTS[location.hostname]) || 'off';
const CLOUD = CLOUD_PROJECTS[CLOUD_ENV] || { url: '', publishableKey: '' };
// Where supabase-js keeps its sign-in session. Per-environment, so a test
// sign-in can never be mistaken for a production one. Owned by the library —
// the app only ever reads it (cloudBoot) or deletes it (sign-out fallback).
const CLOUD_AUTH_STORAGE_KEY = 'patgo:cloudAuth:' + CLOUD_ENV;
// V148 — THE LAUNCH SWITCH (spec 1A 2A 3A 4A 5A). Which environments need an
// account before the app is used: the product only. A host with no cloud has no
// wall whatever this says (cloud.js cloudWallOn — no cloud, nothing to sign in
// to), so the product site stays as it is until its Pro project exists and
// CLOUD_PROJECTS.prod gets its keys. The test site never walls anyone (1A):
// free users there carry on as before.
// ⚠ Peter's hard rule (22 Oct): no lack of signal may ever sign an engineer out
// or stop them working. So the wall is ONLY for a phone with no owner (V145's
// OWNER_KEY) — never for an owner whose login lapsed or was revoked (4A), and
// it is decided from what is stored on the phone, never from a network answer.
const REQUIRE_ACCOUNT = { prod: true, test: false };
// 1A: a per-phone way to see the wall on the test site — open the app once at
// …/pat-test-app/?wall (…/?wall=off to undo). '1' = on for this phone. Per
// device and for good, like CLOUD_UNLOCK_KEY: never in a backup or setup file.
// Reset: 'account' (Everything, as new); a takeover keeps it (the phone's own).
const WALL_TEST_KEY = 'pat:wallTest';

// v85 (decisions 1A/2A): the Cloud group in Settings sits behind an access code.
// ⚠ A CURTAIN, NOT A LOCK. The code is readable in this public file. It exists so
// free users on the shared test address are not walked into a sign-in page they
// cannot use. What actually protects the cloud is unchanged: nobody can create an
// account from the app (cloud.js shouldCreateUser: false) and the database rules
// (supabase/*.sql, isolation-test.sql). Remove the code at commercial launch.
// CLOUD_UNLOCK_KEY: '1' once the code has been entered on this phone, or once it
// has been signed in (cloud.js). Per device and for good (2A) — signing out does
// not clear it. NEVER in a backup or setup export: restoring onto a new phone must
// not open the curtain. Factory reset (own spec, BACKLOG) must clear it.
// V148 (5A): never asked for where the wall is on — getting past the wall IS
// signing in (cloud.js cloudPagesUnlocked).
const CLOUD_UNLOCK_KEY = 'pat:cloudUnlocked';
const CLOUD_ACCESS_CODE = '1111';
// V144: an account counts as made just now when its address was confirmed within
// this long of the sign-in (cloud.js cloudIsNewAccount — two server times).
const CLOUD_NEW_ACCOUNT_MS = 5 * 60 * 1000;

// V145 (Stage 13): ONE OWNER PER PHONE. OWNER_KEY = { id, email, at } — the
// account this phone's jobs and setup belong to. Stamped by the first account
// to sign in on a phone with no owner (8A: a free user's work carries across),
// or at V145's first run from the sign-in on the phone / the account it last
// synced to. Sync never runs as any other account (cloud.js cloudOwnerAllows,
// sync.js syncActive and _syncRun), and another account takes the phone over
// only once the owner's work is all in the cloud (1A, 2A — the handover, a
// level of reset.js). Per device: NEVER in a backup's data or a setup export
// (a backup records its account separately, backup.js). Reset: 'work' — and
// re-stamped from the reset's marker while someone is signed in.
const OWNER_KEY = 'pat:owner';
// V145 (Q6 — until the stats follow the account): the lifetime-stats bucket of
// each account that handed this phone over — { accountId: bucket } — so it
// comes back if that account signs in here again. Small (a bucket is three numbers and up to 50 names),
// capped at OWNER_STATS_MAX accounts. Per device, never backed up. Reset: 'work'.
// Retired when the stats follow the account through the cloud (roadmap).
const OWNER_STATS_KEY = 'pat:ownerStats';
const OWNER_STATS_MAX = 20;
// 4A: before a sign-out, one last sync — waited for at most this long, then
// whatever is still unsent is counted and the warning shows.
const CLOUD_SIGNOUT_SYNC_MS = 20000;

// ---- V127: the plan — trial end, grace, the lock (plan.js) -------------------
// PLAN_KEY: what this phone last learned about the signed-in account's plan, so
// the lock holds offline. One account at a time; another login ignores it.
// Shape (plan.js planNote): { uid, plan, trialEndsAt, lapsedAt (V143), lapsedSeenAt,
// serverAt, checkedAt, shownEnded, shownLastDay }. Per device, NEVER in a backup or a
// setup export (a restore must not carry one account's plan to another phone).
// Reset this phone: 'account'.
const PLAN_KEY = 'pat:plan';

// ---- V149: every job knows its business (business.js) ----------------------
// BUSINESSES_KEY: the owner's businesses as last read from the cloud
// (my_businesses), so New job's "For:" works offline. Shape (business.js
// businessLoad): { u: uid, at: ms, list: [{ id, name, role, def, n }] }. Per
// device, NEVER in a backup or setup export; it follows the account: Reset
// 'account', and a takeover (V145) clears it. LAST_BUSINESS_KEY: the business
// this phone's last new job was for (1A — "starting on the last used"), per phone.
const BUSINESSES_KEY = 'pat:businesses';
const LAST_BUSINESS_KEY = 'pat:lastBusiness';
// V197 (R103 4A): each business's colour on this device — JSON { businessId: colour }, never synced
// or backed up; it goes with the account. Never green, red or amber: those are pass, fail and warning.
const BIZ_COLOUR_KEY = 'pat:bizColours';
const BIZ_COLOURS = ['blue', 'purple', 'cyan', 'pink', 'brown', 'grey'];
// How often a sync run re-reads the list (a reading run; fail-soft). The
// Business page reads on every open.
const BUSINESS_READ_MS = 6 * 60 * 60 * 1000;
// V150: also on every app start and every return to the front (business.js
// _bizReadOwed — sync.js's resume listener calls businessReadOwe), so someone
// added to a business sees it at once, not up to 6 hours later (~100 bytes).
// JOB_MOVES_KEY (V150): the latest move or move request for each of the owner's
// jobs, as last read from the cloud (my_job_moves) — what Job settings says
// ("Moved from … to …", "waiting for approval"). Shape (business.js
// businessMovesLoad): { u: uid, at: ms, list: [{ id, job, from, fromName, to,
// toName, st, at }] }. Per device, NEVER in a backup or setup export; Reset
// 'account', and a takeover clears it — like BUSINESSES_KEY.
const JOB_MOVES_KEY = 'pat:jobMoves';
// CERT_BIZ_KEY (V170, R81): where this phone stands with its MAIN business's
// certificate settings in the cloud (business.js businessCertLoad): { u: uid,
// o: the business, at: the cloud's updated_at last taken or sent, owe: this
// phone's edits not yet sent (Owner / Office), set: the hand-typed counter time
// last sent }. Bookkeeping only — the settings themselves are reportSettings.
// Per device, NEVER in a backup or setup export; Reset 'account', and a takeover
// clears it — like BUSINESSES_KEY.
const CERT_BIZ_KEY = 'pat:certBiz';
// DEPARTED_KEY (V163): the businesses this phone's account has left or been
// removed from (my_departures — supabase/v163-leaving.sql), with which of its jobs
// were theirs, whether its last delivery is open, what was cleared and whether
// it's been told. Shape (business.js businessDeparturesLoad): { u: uid, list:
// [{ id, name, kind, by, at, until, deliver, phase, jobs, removed, kept, told }] }.
// sync.js never sends those jobs outside the delivery. Per device, NEVER in a
// backup or setup export; Reset 'account', and a takeover clears it.
const DEPARTED_KEY = 'pat:departed';
// MIN_VERSION_KEY (V151): the oldest PATGo the cloud last said this account may
// sync with (my_min_version — supabase/v151-min-version.sql), as last read. Kept
// so a phone KNOWN to be too old stays stopped after a restart or a failed read;
// never known = no minimum (it fails open). Shape (sync.js _syncMinLoad):
// { u: uid, min: number, at: ms }. Per device, NEVER in a backup or setup
// export; Reset 'account', and a takeover clears it.
const MIN_VERSION_KEY = 'pat:minVersion';
// Read on every start and every return to the front, and otherwise at most this
// often (before a sync run). One small number (~50 bytes).
const SYNC_MIN_CHECK_MS = 60 * 60 * 1000;
// "Update now" with nothing waiting asks for the new version; if it arrives
// within this long it goes in at once (they asked), else at V124's safe moment.
const SYNC_VERSION_LOOK_MS = 20000;
// 3A: the account keeps everything for this many days after the trial (or the
// plan) ends. 4A: the Jobs list says when the trial ends from this many days out.
// ⚠ The SERVER's refusal (supabase/v143-enforcement.sql, can_upload) is set at
// 14 days = this grace + 7 days' catch-up (V143 2A): change them together.
const PLAN_GRACE_DAYS = 7;
// V144: the trial a new account starts with, for the welcome's words only — the
// real end date is the server's (trial_ends_at), read before the welcome shows.
// ⚠ The server sets it in supabase/schema.sql handle_new_user (interval '30
// days'): change them together.
const PLAN_TRIAL_DAYS = 30;
const PLAN_WARN_DAYS = 7;
// V143 (4A): a phone that hasn't read its plan for this many days is held as if
// locked until it reads it once (comped never). Every start online reads it.
const PLAN_CHECK_DAYS = 30;
// How long a fresh read of the plan lasts before the app reads it again when it
// comes back to the front (it is also read at every start, online).
const PLAN_REFRESH_MS = 6 * 60 * 60 * 1000;
// Renew now (10A). V142: signed in on a copy with a cloud, Renew now is the
// Subscribe choice (plan.js billingSubscribe) — paying is Stripe's own pages.
// Where there is no cloud it still opens PLAN_RENEW_URL, or an email to
// PLAN_RENEW_EMAIL while that is blank. The account's email is added as ?email=…
const PLAN_RENEW_URL = '';
const PLAN_RENEW_EMAIL = 'hello@patgo.co.uk';

// ---- V142: paying (plan.js; server: supabase/functions) ---------------------
// Stripe sends the payment window back to this page (next to index.html), which
// tells the app how it went and closes. Not in sw.js ASSETS (only ever opened
// online, in Stripe's window — as signin-done.html).
const BILLING_RETURN_PAGE = 'billing-done.html';
const BILLING_MSG = 'patgo-billing-return';   // the landing page sends this type
// Shown in the choice and on the Subscription page. The PRICE charged is the
// Stripe price the server is set up with (STRIPE_PRICE_YEAR / _MONTH): change
// both together. Not VAT-registered — no VAT (V142 round, 8).
const PLAN_PRICES = { year: '£60 a year', month: '£6 a month' };
// V169: seat billing (R65 7C; R80). A PAID SEAT is an Engineer or Team leader;
// the Owner is in the base price, Office is free. In pence, for the totals the
// app works out ("£6 + 2 × £3 = £12 a month"). The PRICE charged is Stripe's
// (STRIPE_PRICE_SEAT_MONTH / _YEAR on the server): change all three together,
// and the server's own copy in supabase/functions/_shared/billing.js (PENCE).
const PLAN_PENCE = { base: { month: 600, year: 6000 }, seat: { month: 300, year: 3000 } };
// After paying, how long to wait before each re-read of the plan, while
// Stripe's message reaches the database (usually a second or two).
const BILLING_CONFIRM_DELAYS = [0, 2000, 4000, 8000, 15000];
// The Terms of Service (website), for the Subscription page's refunds link.
const TERMS_URL = 'https://www.patgo.co.uk/terms.html';

// ---- V141: the privacy policy (Stage 12, C) ---------------------------------
// The full policy lives on the website (patgo.co.uk, DreamHost), not in this
// repo: Google's Branding page needs it at the homepage's own domain, and the
// website form is covered by the same page. About → Privacy shows a short
// summary and opens this in the browser (3A). The www form matches Contact's
// link, which is known to work. Change it here only — nothing else names it.
const PRIVACY_URL = 'https://www.patgo.co.uk/privacy.html';

// ---- v80/v81: sync (push and pull — see sync.js) ----------------------------
// SYNC_STATE_KEY: which account the phone last sent to, a fingerprint of every
// job as it was last sent, the jobs whose deletion was sent, when it last sent,
// and (v81) how far the pull has read. Local bookkeeping — NEVER in a backup: a
// restore onto another phone must send everything afresh, and read the cloud
// from the beginning, rather than believe it already has.
// SYNC_PRUNED_KEY: ids of jobs cleared from this phone that the cloud still
// keeps, so the pull does not bring them back. This one IS in backups.
// SYNC_HELD_KEY (v81): the jobs the pull would not apply on its own and is
// waiting on a decision for. Ids and counts only — never the cloud document,
// which is re-read from the server if the cloud copy is the one chosen. Not in
// backups: it describes a disagreement with a server, not anything of the
// engineer's, and on another phone it would be meaningless.
const SYNC_STATE_KEY = 'pat:syncState';     // v80: JSON {userId,sent,gone,lastPushAt}; v81 adds pulledAt,lastPullAt
const SYNC_PRUNED_KEY = 'pat:syncPruned';   // v80: JSON [{id,at}]
const SYNC_HELD_KEY = 'pat:syncHeld';       // v81: JSON [{id,at,reason,name,localItems,cloudItems}]; v82 adds kind + names
// v82: the record kinds that sync, through the `records` table (spec section 3).
// ⚠ Adding a kind here RESETS the records pull cursor on the next run (sync.js
// compares the list it last read with against this one), so the new kind is read
// from the beginning of the account rather than from wherever the old kinds had
// reached. Rows of the old kinds come round again and resolve as no work.
// v83: instruments, presets and one settings row (the tester in use, decision
// 1B) join them. The order here is only the order the push visits them in.
// v84: report templates join them (kind 'template'), one row per template.
const SYNC_RECORD_KINDS = ['client', 'site', 'instrument', 'preset', 'settings', 'template'];
// v83: the settings rows this version understands. Settings travel as separate
// small rows rather than one big one (V84 carries on in the same shape), so a
// row id this version does not know is somebody newer's and is left alone.
// ⚠ These ids are part of the cursor's tag, exactly like the kinds above: a
// later version that adds one reads the whole account again, so a row pushed
// before this phone understood it is never stranded behind the cursor.
const SYNC_INUSE_ID = 'settings_instrument';   // { id, instrumentId }
// v84: report settings (4A: one row, everything but the counter) and the
// certificate counter on its own (2A: highest wins, never asked). The counter
// is split out because every report produced moves it — inside the report row
// it would turn every report on one phone into a question on the other.
const SYNC_REPORT_ID = 'settings_report';        // { id, settings }
const SYNC_CERT_ID = 'settings_certcounter';     // { id, next, setAt }
// v86: general settings (decision 1A), one small row per group so a change to
// one group on one phone never collides with a change to another on the other.
//   WORK  — engineer name + the switches that change what gets recorded (item
//           times, test readings, Smart Quick Pick on/off, retest reminders).
//   FAILS — fail reasons and their reading tags (4A: asked when both changed).
//   DESC  — descriptions (3B): MERGED, never asked. A deletion travels because
//           the merge knows what both phones last agreed on (st.rec.descBase).
//   CSV / MULTIPICK — as the Settings pages of the same names.
//   SQP   — Smart Quick Pick's learned history (2B): merged, highest count per
//           location and item wins; never asked; a deliberate clear or rebuild
//           (SQP_RESET_KEY) beats both.
// Everything else stays on each phone: theme, haptics, sound, scanner, sort,
// filters, backup reminders, clear-old-jobs age, the preset in use (V83 7A).
const SYNC_WORK_ID = 'settings_work';              // { id, engineer, timestamps, readings, sqp, retest }
const SYNC_FAILS_ID = 'settings_fails';            // { id, reasons, tags }
const SYNC_DESC_ID = 'settings_descriptions';      // { id, list }
const SYNC_CSV_ID = 'settings_csv';                // { id, columns }
const SYNC_MULTIPICK_ID = 'settings_multipick';    // { id, enabled, slots }
const SYNC_SQP_ID = 'settings_sqp';                // { id, history, resetAt }
// V182: the person's own signature. The field is called `signature` on purpose: the
// database already refuses anything but a picture under that name (patgo_record_ok, V154).
const SYNC_SIGN_ID = 'settings_signature';         // { id, signature }
const SYNC_GENERAL_IDS = [SYNC_WORK_ID, SYNC_FAILS_ID, SYNC_DESC_ID, SYNC_CSV_ID, SYNC_MULTIPICK_ID, SYNC_SQP_ID, SYNC_SIGN_ID];
// Which open screens hold back which row: neither applied under it nor sent from
// it until the screen is left (the V84 Report-settings rule). Each of these
// either holds unsaved typing or writes every field back on Save.
const SYNC_GENERAL_VIEWS = {
  // V97 (3A): item times moved from settingsDisplay to settingsLogging.
  settings_work: ['settingsUser', 'settingsLogging', 'settingsReadings', 'settingsItems', 'settingsRetest'],
  settings_fails: ['settingsFails'],
  settings_descriptions: ['settingsDescriptions'],
  settings_csv: ['settingsCsv'],
  settings_multipick: ['settingsMultiPick'],
};
const SYNC_SETTINGS_IDS = [SYNC_INUSE_ID, SYNC_REPORT_ID, SYNC_CERT_ID].concat(SYNC_GENERAL_IDS);
// v86 (2B): when Smart Quick Pick's history was last cleared or rebuilt on this
// phone (ISO string, or absent). A deliberate reset beats "highest count wins",
// the counter's rule 15 shape. Per device; NOT in backups (a restore is not a
// reset). Factory reset must clear it.
const SQP_RESET_KEY = 'pat:sqpResetAt';
// v83: screens a sync repaint must wait to leave — each holds unsaved typing in
// fields that need not be focused (see _syncSafeToRepaint in sync.js).
// v84: + Report settings, whose toggles change state before Save is tapped.
// v86: + the general-settings pages (SYNC_GENERAL_VIEWS).
// V117 (1A): Report Settings is two pages now. Either one open = report settings
// open (unsaved toggles in state). Used by sync.js and the list below.
const REPORT_SETTINGS_VIEWS = ['settingsReport', 'settingsReportContent'];
const SYNC_NO_REPAINT_VIEWS = ['settingsInstrument', 'settingsItems', 'settingsUser', ...REPORT_SETTINGS_VIEWS,
  'settingsFails', 'settingsDescriptions', 'settingsCsv', 'settingsMultiPick', 'settingsDisplay',
  'settingsReadings', 'settingsRetest', 'settingsLogging', 'settingsStorage'];   // V97
// v82 (decision 6A): the "What's different?" sheet lists at most this many
// items per section, then says how many more there are.
const SYNC_DIFF_LIST_MAX = 20;
const SYNC_DEBOUNCE_MS = 5000;      // quiet time after the last save before a push
const SYNC_BOOT_DELAY_MS = 3000;    // after the first paint, not during it
const SYNC_RESUME_DELAY_MS = 1000;  // app reopened / signal back
const SYNC_BATCH_ROWS = 25;         // rows per upload request…
const SYNC_BATCH_BYTES = 400000;    // …or roughly this much JSON, whichever first
// v81.2: bumped when the way a job is fingerprinted changes, so old
// fingerprints are dropped rather than silently mismatching for ever.
const SYNC_HASH_V = 2;
// v88: photos go up a few per run, oldest first, while the app is open (a web
// app cannot upload once closed). The rest wait for the next run; the idle
// backstop and every save/navigation bring one round. Deletes go in batches.
const SYNC_PHOTOS_PER_RUN = 25;
const SYNC_PHOTO_DELETE_BATCH = 50;
// V89 (10A, R17): photos come DOWN on request only. The phone learns which photos
// are in the cloud from their small rows (read by cursor, like jobs); an image
// comes down only on a tap (strip, "Download all", or the certificate prompt).
// A preview (1A) is a small JPEG uploaded beside each photo at
// {user_id}/{photo_id}_t.jpg — about 1/25th of the photo — so a cloud-only photo
// can be SEEN without downloading it. Opening the strip is the request for its
// previews. Previews made per run (backfill of photos already up): SYNC_THUMBS_PER_RUN.
const SYNC_THUMB_PX = 240;
const SYNC_THUMB_QUALITY = 0.6;
const SYNC_THUMBS_PER_RUN = 50;
// Photo rows for jobs that arrived after the photo cursor passed them (a job
// brought in later): fetched by job id, this many ids per request.
const SYNC_PHOTO_NEED_BATCH = 50;
// V90 (R18): the photo manager (Settings → Data → Manage Photos).
// PHOTO_MGR_PAGE tiles are shown at a time; "Show more" at the bottom
// adds another page — a grid of hundreds never builds, reads or fetches at once.
// "Look in the cloud" (3A) reads the photos table — rows only, never images —
// SYNC_BROWSE_PAGE rows per request, up to SYNC_BROWSE_MAX, then the names of
// the jobs not on this phone, SYNC_PHOTO_NEED_BATCH ids per request.
const PHOTO_MGR_PAGE = 48;
const SYNC_BROWSE_PAGE = 1000;
const SYNC_BROWSE_MAX = 20000;
const SYNC_PULL_PAGE = 200;         // v81: rows per pull request, then page again
// v83.1: the pager's version. A cursor saved under an older one is cleared once
// (sync.js _syncLoad), because V81–V83 could step over rows at a page edge.
const SYNC_PAGER_V = 2;
// V91 (Stage 4, 1A/2A): "safe in the cloud". st.conf[jobId] = the fingerprint of
// the job's cloud copy as the pull last READ it. A job is safe when that equals
// the phone's copy and every photo is known in the cloud. SYNC_CONF_V marks the
// bookkeeping version: a stored state without it has never recorded a read, so
// its jobs cursor is cleared ONCE (2A) and every job is read back — rows this
// phone already has resolve as no work (the V83.1 re-read, jobs only).
const SYNC_CONF_V = 1;
// V93 (Stage 5 part 2, R21/R22 — 1A). Which jobs come down to a phone that does
// not hold them: a job dated within the last SYNC_WINDOW_DAYS days, or one whose
// retest chase has started (2A). A FIXED rule, applied every time the pull meets
// a job this phone hasn't got — not only on a fresh phone. Everything else stays
// in the cloud and is one tap away on the Jobs screen's "In the cloud" tab.
const SYNC_WINDOW_DAYS = 30;
// V93 (8A): the cloud list read for the Jobs screen's "In the cloud" tab — rows
// per request, and the most it will read (said on screen if reached).
const SYNC_CLOUD_PAGE = 1000;
const SYNC_CLOUD_MAX = 20000;
// V107 (Stage 5 part 3, 4B): deleting jobs from the cloud tab asks for the word
// typed when this many or more are chosen, or when any has a certificate.
const CLOUD_DELETE_WORD = 'DELETE';
const CLOUD_DELETE_TYPE_AT = 5;
// V108 (Stage 5 part 3, 3A): Settings → Data → Cloud Storage lists this many of
// the account's biggest jobs (the job plus its photos).
const CLOUD_STORAGE_TOP = 10;
// v81.2 (decision 2D). Reading is driven by what the engineer DOES — every
// screen change is a moment they might be expecting the other phone's work —
// with a slow backstop for standing still. The interval matters far more than
// the payload: an empty pull is ~2 KB, but each request wakes the cellular
// modem and holds it in a high-power state for several seconds afterwards.
// Poll every 30s and the radio never idles at all; at two minutes it does.
const SYNC_NAV_THROTTLE_MS = 20000;   // at most one read per 20s of tapping about
const SYNC_IDLE_MS = 120000;          // …and one anyway if nothing has run in 2 min
const SYNC_IDLE_CHECK_MS = 20000;     // how often that is checked (no network unless due)
// v81: the cursor before a phone has ever pulled. A phone upgrading from V80
// has no cursor, so its first pull reads the whole account — every job it
// pushed comes back, matches its own fingerprint, and resolves as no work.
const SYNC_PULL_EPOCH = '1970-01-01T00:00:00.000Z';
// V128 (Stage 12, clean-up job — phone side; 1A 2A 3A 4A 5A). A phone learns of a
// delete made elsewhere only from the small "deleted" row (marker) it leaves. The
// scheduled clean-up job will remove markers older than SYNC_MARKER_DAYS, so a
// phone that has not seen every row of a table for SYNC_STALE_DAYS first lists
// that table's ids in full: anything it knows was in the cloud and is now not
// there at all was deleted, and is treated exactly as a marker would be (3A).
// ⚠ SYNC_MARKER_DAYS IS THE SERVER'S RULE, written here so the two sit side by
// side: the clean-up job must never remove a marker younger than it, and
// SYNC_STALE_DAYS must stay well below it — the gap is the margin for clocks.
const SYNC_MARKER_DAYS = 365;
const SYNC_STALE_DAYS = 274;          // ≈ 9 months (2A)
const SYNC_CHECK_PAGE = 500;          // ids per request — under the server's 1000-row cap
const SYNC_CHECK_MEMO_MS = 3600000;   // a finished check is reused for an hour (runs held open by a question)
// V133 (Stage 12, the clean-up job part 1 — 4A). PHONE_KEY: this phone's private
// id and when it last told the cloud which version it runs — shape
// { id, v, u, at, tried } (sync.js _syncPhoneReport). The clean-up job
// (supabase/v133-cleanup.sql) holds back an account's old markers while any
// phone signed in to it has not reported V133 or later. Per device, NEVER in a
// backup or a setup export (a restore onto another phone would make two phones
// one). Reset this phone: 'account' — it goes with the sign-in.
const PHONE_KEY = 'pat:phone';
const PHONE_REPORT_MS = 86400000;     // same version and account: at most daily
const PHONE_RETRY_MS = 3600000;       // a report that failed: again after an hour
const SYNC_DAY_MS = 86400000;
// v33: First-run wizard "seen" flag. Set once the wizard is completed OR skipped,
// so it never reappears. Distinct from the welcome modal key: a genuinely-new
// install gets the WIZARD (gated by this key + an empty-install test); an
// upgrading user fails the empty-install test and gets the V33 welcome modal
// instead. The two are mutually exclusive — never both. "Run first-time setup
// again" (Help) simply clears this key and re-renders.
const ONBOARD_KEY = 'pat:onboardedV33';

// v30: PDF Reports. A single object under REPORT_SETTINGS_KEY holds every
// report-configuration field plus the optional company logo (base64). Stored as
// one readable JSON blob (one read, one write — matches the storage principle;
// the logo is the only sizeable part and it's capped on upload). Included in
// JSON backups. Old backups without it restore with REPORT_SETTINGS_DEFAULTS.
//
// MASTER SWITCH: `enabled` gates BOTH report entry points (the top-level Reports
// hub control on the Sessions screen, and the "Produce Report" button on the
// session Overview). Default OFF for EVERYONE — including upgrading users — so a
// freshly set-up employee phone can't generate an unbranded/half-configured
// report before the lead has been into Report Settings, configured branding, and
// deliberately switched reporting on. Nothing about reports is visible until then.
//
// RETEST: there is NO default retest period (the IET 5th Edition deliberately
// removed fixed intervals in favour of risk assessment). When retestEnabled is
// on, retestMonths must be set by the user; the report prints
// "Recommended retest by <test date + retestMonths>" with a note that it is a
// guidance figure, not a legal requirement.
//
// DECLARATION: free text the tester is comfortable certifying. Seeded with a
// sensible default the user can overwrite with their own wording.
const REPORT_SETTINGS_KEY = 'pat:reportsettings';
// v36: saved report templates — named full snapshots of reportSettings the user
// can apply/switch between. Stored as its own key (array). Additive; round-trips
// through backup + setup. Applying a template overwrites the live reportSettings
// (including logo/signature/colours/cert prefix — C1=B: a template is a complete
// report identity), so the UI confirms before applying.
const REPORT_TEMPLATES_KEY = 'pat:reporttemplates';

const REPORT_DECLARATION_DEFAULT =
  'Tested in accordance with the IET Code of Practice for In-Service Inspection ' +
  'and Testing of Electrical Equipment.';

// v31: PDF report filename pattern. The default reproduces the exact pre-v31
// filename (PAT_Report_<site>_<date>) so upgrading users see no change unless
// they opt in by editing it. Tokens are substituted then the whole string is
// sanitised to a safe filename by reportFilename() in report.js.
// ⚠ V87: deliberately NOT changed, although the output now uses spaces and a
// day-first date. This string is part of the synced report row, and the V84
// "nothing made" rule compares against the defaults — changing it would make
// every untouched phone look customised to a V86 phone. fileSafe() turns its
// underscores into spaces instead.
const REPORT_FILENAME_DEFAULT = 'PAT_Report_{site}_{date}';

// The insertable tokens offered as tappable chips on the Report Settings page.
const REPORT_FILENAME_TOKENS = ['{site}', '{client}', '{date}', '{engineer}'];

// v71: SETTINGS_CATEGORIES and SETTINGS_PAGE_META moved to data.js.

// v35: report colour defaults reproduce the exact pre-v35 look — dark grey
// header band, mid-grey dividers. Stored as hex strings on reportSettings.
const REPORT_DEFAULT_HEADER_COLOR = '#282828';   // was the hardcoded [40,40,40]
const REPORT_DEFAULT_ACCENT_COLOR = '#c8c8c8';   // was the hardcoded line draw 200

// Preset colour themes offered on the Report Settings page (plus a free hex
// picker for each colour). 'Classic' = the historic default look. Each theme
// sets both the header band and the accent. id is stable; label is shown.
const REPORT_COLOR_THEMES = [
  { id: 'classic',  label: 'Classic grey', header: '#282828', accent: '#c8c8c8' },
  { id: 'navy',     label: 'Navy',         header: '#1f3a5f', accent: '#3d6ea5' },
  { id: 'forest',   label: 'Forest green', header: '#1f4d2e', accent: '#4a8c63' },
  { id: 'burgundy', label: 'Burgundy',     header: '#5e1f2e', accent: '#a5546a' },
  { id: 'teal',     label: 'Teal',         header: '#14504f', accent: '#3f9c9a' }
];

// Factory (not a shared object) so callers always get an independent copy —
// mirrors the DEFAULT_CSV_COLUMNS.map(...) deep-copy pattern used elsewhere
// (that table is in data.js since v71).
// V95: the remedial section's action line, editable in Report settings.
const REPORT_REMEDIAL_ACTION_DEFAULT =
  'Failed items have been withdrawn from use and labelled as failed. Repair or replace before further use.';

// V204 (R110): the certificate's look, reportSettings.style. NOT among the defaults below: absent
// until somebody chooses (sync rule 36), and absent is Classic. Drawn by certlook.js.
const REPORT_LOOKS = ['classic', 'modern', 'bold'];

function makeDefaultReportSettings() {
  return {
    enabled:          false,   // master switch — OFF for everyone (see note above)
    companyName:      '',
    companyAddress:   '',
    logo:             '',      // base64 data URL, downscaled <=600px on upload
    reportTitle:      'Portable Appliance Test Report',
    showEngineer:     true,
    showInstrument:   true,    // v66: sources instrumentForSession(session)
    showCalibration:  true,    // v66: sources instrumentForSession(session)
    retestEnabled:    false,
    retestMonths:     null,    // no default (Q10=B); required when retestEnabled
    showFails:        true,    // false = passes-only register
    // v54: print the test-reading columns (earth Ω / insulation MΩ / leakage mA /
    // class, plus the Class I polarity tick) on the appliance register. Default
    // true — but it only has any effect when the Test Readings feature itself is
    // ON (state.readingsEnabled) AND at least one item actually carries that
    // reading, so for anyone not using readings nothing changes. Rides the
    // reportSettings blob — additive, no backupVersion bump.
    showReadings:     true,
    // v48: print the "· PATGo {version}" app credit in the PDF footer. Default
    // true = the footer reads exactly as before the rename (now with the new
    // name). false = the footer shows just the generated date/time. Rides
    // through backup + setup as part of the reportSettings blob — additive, no
    // backupVersion bump.
    showAppCredit:    true,
    // v49: print the small PATGo logo mark next to the footer app-credit text.
    // Default true = on for everyone (decision Q1). It is SUBORDINATE to
    // showAppCredit (decision Q2): the logo only draws when showAppCredit is
    // also on, so the credit toggle is the single off-switch for all PATGo
    // footer branding. Additive, rides the reportSettings blob, no backupVersion
    // bump.
    showFooterLogo:   true,
    // v61: print the testing time (first item logged → last item logged) in the
    // job-details block. Default FALSE — deliberately the opposite of the other
    // "show" flags here (decision Q11=B). The certificate is client-facing, and
    // "this job took 3h 12m" tells a customer how fast you worked; adding that to
    // everyone's existing certificate without asking would be a silent change to
    // their output. Opt in from Report settings → What to include. Read with
    // `=== true` (storage.js) rather than `!== false`, so a saved settings blob
    // from before v61 backfills to OFF, not ON.
    showDuration:     false,
    // v64: print the photographic evidence appendix after the declaration.
    // Default FALSE — opt-in, the same posture as showDuration and for the same
    // reason (decision Q6A). Anyone who has been taking photos since V62 has a
    // certificate they are already sending to clients; quietly adding four pages
    // of photographs to it would be a silent change to their output. The V64
    // welcome modal tells them the switch exists. Read with `=== true`
    // (storage.js) so a pre-v64 settings blob backfills to OFF, not ON.
    showPhotos:       false,
    // V95 (S7, 5B 6A): the remedial actions section at the END of the report —
    // every fail with its reason; with photos on, it is also where a fail's
    // photos print (6A: each fail once). OFF by default, `=== true` in
    // storage.js, same posture as showDuration/showPhotos. The action line is
    // its own switch (5B "optional like everything else"), on by default but
    // only drawn while the section is. ⚠ Sync rule 36: _syncReportProjection
    // drops these three while they hold their defaults, so an untouched V95
    // phone's report row hashes exactly as on V94 (nothing re-sent, no holds,
    // V84 5A "nothing made" still true).
    showRemedial:     false,
    remedialActionOn: true,
    remedialActionText: REPORT_REMEDIAL_ACTION_DEFAULT,
    declaration:      true,    // print the declaration/signature line
    declarationText:  REPORT_DECLARATION_DEFAULT,
    // v34: optional signature image (base64 PNG data URL, downscaled <=400px on
    // capture — drawn on-screen OR uploaded; both end up as the same data URL).
    // Prints on the declaration line when `declaration` is on AND a signature
    // exists; otherwise the blank ruled "Signed:" line shows exactly as before.
    // signaturePosition: which side of the declaration block the signature sits
    // ('left' | 'right'; default 'left', above the existing rule). Round-trips
    // through backup + setup for free as part of the reportSettings blob.
    signature:        '',
    signaturePosition:'left',
    // v35: report colours. headerColor = the register table's header band fill
    // (hex). accentColor = title underline rule, section dividers, and the totals
    // line (hex). Header TEXT colour is auto-chosen (white/black) for contrast at
    // render time — not stored. Defaults reproduce the exact pre-v35 look (dark
    // grey header, grey dividers). Additive strings on the blob → round-trip
    // through backup + setup for free; validated in normaliseReportSettings.
    headerColor:      REPORT_DEFAULT_HEADER_COLOR,
    accentColor:      REPORT_DEFAULT_ACCENT_COLOR,
    // v36: certificate numbers. OFF by default (opt-in) — when off, nothing
    // about the report changes and no numbers are assigned to sessions. When on,
    // the first time a report is produced for a session it's stamped with a
    // number built from certPrefix + a zero-padded counter (certNextNumber,
    // certPadding), optionally including {year}. The stamped value lives on the
    // SESSION (session.certNo) so re-previewing reuses it — see report.js.
    certEnabled:      false,
    certPrefix:       '',      // e.g. 'BPS-' or 'BPS-{year}-'
    certNextNumber:   1,       // the next counter value to assign
    certPadding:      4,       // zero-pad width, e.g. 4 → 0001
    // v31: PDF filename pattern. Tokens {site} {client} {date} {engineer} plus
    // free text; substituted + sanitised by reportFilename(). Seeded to the exact
    // pre-v31 behaviour so nothing changes unless the user edits it.
    reportFilenamePattern: REPORT_FILENAME_DEFAULT
  };
}

// v36: starter report templates (C4=yes). Each is a full reportSettings snapshot
// (C1=B) under a friendly name. Seeded on first run when the user has no
// templates yet. "Standard" reproduces the defaults; "Client summary" is a
// passes-only, lighter variant. Branding fields (logo/signature) start empty —
// the user's saved templates will carry their own once they save from live
// settings. Returns fresh independent copies (deep via the defaults factory).
function makeStarterReportTemplates() {
  const standard = makeDefaultReportSettings();
  standard.enabled = true;
  const summary = makeDefaultReportSettings();
  summary.enabled = true;
  summary.reportTitle = 'PATGo Summary';
  summary.showFails = false;        // passes-only register
  summary.showInstrument = false;   // lighter client-facing copy
  return [
    { id: 'tpl_standard', name: 'Standard', settings: standard },
    { id: 'tpl_summary',  name: 'Client summary', settings: summary }
  ];
}

// v30: logo upload constraint — longest edge downscaled to this many px before
// base64 storage, to keep localStorage and JSON backups sane.
const REPORT_LOGO_MAX_PX = 600;

// v34: signature downscale constraint — longest edge capped to this many px
// before base64 storage (drawn or uploaded). Signatures are smaller than logos,
// so a tighter cap keeps localStorage + JSON backups lean.
const REPORT_SIGNATURE_MAX_PX = 400;

// ---------- v62: photo evidence (fails only) ----------
// Photos are stored in IndexedDB (see photos.js), NOT localStorage, so these
// caps protect the device's disk and the photo export file size — not the ~5MB
// localStorage budget the rest of the app lives in.

// How many photos one item may carry. Three covers the real evidence case for a
// fail — the plug, the rating label, the damage — without letting one item
// become a photo album. Enforced in the UI *and* in photoAdd(), so a double-tap
// on a slow device can't push a fourth in behind the check.
const PHOTO_MAX_PER_ITEM = 3;

// Longest edge, in pixels, after downscaling. 1280 is enough to read a rating
// plate or show a scorched plug clearly, and lands around 150-250KB per photo at
// the quality below. Twenty fails with three photos each is roughly 12MB — fine
// for IndexedDB, and a photo export file that still moves over email.
const PHOTO_MAX_PX = 1280;

// JPEG quality. 0.7 is the point where artefacts stop being visible on a phone
// screen for photographic content. Note JPEG, not PNG: the logo and signature
// paths use PNG to preserve transparency, which a photo has none of, and PNG
// would be several times larger here.
const PHOTO_JPEG_QUALITY = 0.7;

// Photo export/import bundle marker + version. Deliberately a DIFFERENT kind
// string from the backup ('pat-backup') and the setup bundle ('pat-setup') so
// the file-kind guard can reject a photo file imported as a backup and vice
// versa, exactly as setup.js already does for its own bundle.
const PHOTO_BUNDLE_KIND = 'pat-photos';
const PHOTO_BUNDLE_VERSION = 1;

// Soft warning threshold for the photo export. Past this, the export confirm
// warns about the file size before building it, because a 60MB attachment is a
// surprise worth having in advance rather than after a two-minute encode.
const PHOTO_EXPORT_WARN_BYTES = 25 * 1024 * 1024;

// ---------------------------------------------------------------------------
// v64: photographic evidence appendix on the PDF certificate.
//
// Photos are STORED at PHOTO_MAX_PX (1280px) because the on-screen strip and any
// future upload want the detail. The certificate does not: three photos across a
// portrait A4 page is a printed slot about 165pt wide, so anything past ~500px is
// resolution nobody will ever see. They are therefore RE-ENCODED at build time,
// smaller, and the size is chosen from how many the job has (decision Q8A).
//
// WHY A LADDER AND NOT A FIXED SIZE + A HARD CAP: a hard cap silently drops a big
// job's evidence, which is the one thing a photo appendix must not do. Shrinking
// instead of dropping means every photo still prints; a fifty-fail job just gets
// smaller pictures. Even the bottom rung is over 170dpi at the printed size, which
// is fine for "this plug top is cracked".
const REPORT_PHOTO_TIERS = [
  { upTo: 24,       maxPx: 640, quality: 0.65 },   // ~45KB each  → ~1.1MB
  { upTo: 60,       maxPx: 512, quality: 0.60 },   // ~30KB each  → ~1.8MB
  { upTo: Infinity, maxPx: 400, quality: 0.55 }    // ~18KB each  → ~2.7MB at the ceiling
];

// The absolute ceiling (decision Q9A). 150 photos is fifty failed items carrying
// three shots each — a very large job. A ceiling has to exist somewhere: past it
// the PDF stops being something an iOS share sheet will handle, and a certificate
// that cannot be sent has failed at the only job it has. When it bites, the report
// says so LOUDLY — a boxed notice on the FIRST appendix page (not buried on page
// fifty) and a second line at the end. See _appendPhotoPages in report.js.
const REPORT_PHOTO_HARD_MAX = 150;

// Photos across one row of the appendix. Three fits the per-item cap exactly, so
// one item's evidence is always one row.
const REPORT_PHOTO_COLS = 3;

// Pick the encode tier for a given photo count.
function reportPhotoTierFor(count) {
  const n = Number(count) || 0;
  for (let i = 0; i < REPORT_PHOTO_TIERS.length; i++) {
    if (n <= REPORT_PHOTO_TIERS[i].upTo) return REPORT_PHOTO_TIERS[i];
  }
  return REPORT_PHOTO_TIERS[REPORT_PHOTO_TIERS.length - 1];
}

// v71: PATGO_FOOTER_LOGO (the base64 footer PNG) moved to data.js. It was 5 KB
// on one line and the single biggest reason config.js was expensive to read.

// v31: Export/Import Setup. A "setup" is a shareable bundle of CONFIGURATION
// only — no sessions, no clients/sites, no learned SQP history, no backup
// timers. The use case is "make a second device (or a new employee phone) match
// this one's setup". It deliberately overlaps the backup serialisation (same
// per-field shapes, validated through the same normalisers on import) but is a
// SEPARATE file kind so a backup can never be imported as a setup, or vice
// versa (which would silently wipe sessions). The file carries:
//   kind:        "pat-setup"   — identity marker, checked on import
//   setupVersion: 1            — bundle schema version
//   label:        "<name>"     — user-given name, shown in the import confirm
//   sections:     { ... }      — only the ticked groups (progressive-disclosure)
const SETUP_KIND = 'pat-setup';
const SETUP_BUNDLE_VERSION = 1;
// v71: SETUP_SECTIONS moved to data.js. The two constants above stay here —
// they are the bundle's format identity, checked on import, not data.


// v19: Clients & Sites. A two-level model so one client can have several sites.
//   CLIENTS_KEY — JSON array [{ id, name }].
//   SITES_KEY   — JSON array [{ id, clientId, name }]; each site belongs to
//                 exactly one client (clientId references CLIENTS_KEY).
// Both stored readable/long-key (small next to item data, and human-readable in
// backups, matching the backup principle). On first V19 load the lists are
// SEEDED from existing sessions' plain `site` strings — each distinct site
// string becomes a client with one same-named site — so returning users aren't
// faced with empty pickers. These lists drive the New Session form's Client and
// Site pickers and the Settings → Clients management page. They are convenience
// data only: a session always stores its own `site` TEXT snapshot, so editing or
// deleting a client/site never alters any saved session, CSV, or import.
const CLIENTS_KEY = 'pat:clients';          // v19: JSON [{id,name}]
const SITES_KEY = 'pat:sites';              // v19: JSON [{id,clientId,name}]

// V98 (Stage 8): site notes — door codes, difficult locations, reminders. A
// site MAY carry `notes` (plain text, at most SITE_NOTES_MAX characters). The key
// is ABSENT when there are none, so a site without notes keeps its V97 shape in
// storage, in backups and in the synced row (sync rule 36). Private to the
// engineer: never on a certificate or a CSV (4A).
const SITE_NOTES_MAX = 1000;
// V188: a client's or site's contact (clients.js cleanContact), the same limits as the
// database's (_place_contact, supabase/v188-place-details.sql).
const CONTACT_NAME_MAX = 80;
const CONTACT_PHONE_MAX = 40;
const CONTACT_EMAIL_MAX = 120;

// v78: sync prep. THE DELETION LEDGER — a record of what the engineer has
// deleted, kept after the record itself is gone.
//
// Sync cannot work without it. On a pull, a record the server has and this
// device does not is indistinguishable from a record this device deleted, so
// without a ledger every delete is undone by the next sync.
//
// Deliberately a SEPARATE list rather than a `deleted` flag on the record. A
// flag means every read path in the app — session lists, client and site
// pickers, CSV export, report generation, SQP source lists — has to remember to
// filter it out, and the single one that gets forgotten shows the engineer a
// client they deleted last month. The ledger keeps deleted records out of state
// entirely, exactly as today, so no read path changes at all.
const TOMBSTONES_KEY = 'pat:tombstones';    // v78: JSON [{kind,id,at}]
const TOMBSTONE_RETAIN_DAYS = 90;

// v18: Smart Quick Pick. An OPT-IN feature (default OFF) that reorders the
// entry-screen quick-pick buttons so the item types you've most often logged at
// the current Location float to the front. It NEVER adds, removes, or hides
// buttons and never changes what a tap logs — it only changes their order. When
// off (the default), the grid renders in its plain preset order exactly as
// before, so existing users see no change until they turn it on.
//
//   SQP_ENABLED_KEY — '1' | '0', default '0'. Gates the whole feature.
//   SQP_HISTORY_KEY — JSON object mapping a normalised location string to a
//                     { itemType: count } tally:
//                       { "server room": { "PC": 4, "Monitor": 3 }, ... }
//                     Built once from all existing sessions when first enabled
//                     (or via the Rebuild button), then incremented on every new
//                     item logged. Stored readable/long-key (not codec-shortened)
//                     — it's small next to item data and benefits from being
//                     human-readable in backups, matching the backup principle.
const SQP_ENABLED_KEY = 'pat:sqpenabled';   // v18: '1' | '0', default '0'
const SQP_HISTORY_KEY = 'pat:sqphistory';   // v18: JSON { loc: { type: count } }

// v53: Test Readings. A single on/off flag gating the WHOLE feature. Default
// OFF — when off, the entry screen, the item data shape, the CSV and the backup
// are byte-for-byte identical to V52: no readings sheet, no `readings` key ever
// written to an item. Only an explicit '1' turns it on; absent/'0'/garbage all
// read as off (same convention as SQP/timestamps). The readings DATA lives on
// each item under item.readings (see normaliseItemReadings in utils.js) and
// rides through backup/restore inside `sessions` — additive, NO backupVersion
// bump (an old backup simply has items without the key; a new backup's readings
// are ignored wholesale by an older app). The cloud schema (future) will mirror
// item.readings, which is why it's a clean self-contained object of as-typed
// text values, not parsed numbers.
const READINGS_KEY = 'pat:readingsenabled';   // v53: '1' | '0', default '0'
// V104 (S10): the readings check. ⚠ DEFAULTS ON (7A) — only an explicit '0'
// turns it off, the same absent-means-on reading as SCANNER_KEY. save() always
// writes '1'/'0', so switching it off persists. It only does anything while
// READINGS_KEY is on.
const READINGS_CHECK_KEY = 'pat:readingscheck';
// V104 (S10, 2A): the engineer's earth-continuity ceiling in ohms, stored as a
// string. Unreadable or out of range reads back as READING_EARTH_LIMIT_DEFAULT
// (data.js) through normaliseEarthLimit (utils.js).
const READINGS_EARTH_LIMIT_KEY = 'pat:readingsearthlimit';

// ---------------------------------------------------------------------------
// v65: HID barcode scanner ("keyboard wedge").
//
// ⚠ NOTE THE DEFAULT IS **ON**, and note that it is read differently from every
// other flag here. The others are `=== '1'` (opt-in). This one is `!== '0'`, so
// an absent key means ON. That is deliberate: with no scanner paired the
// feature is entirely inert — nothing on any screen changes, and the only code
// that runs is a keydown listener that discards everything a human types. There
// is nothing to opt in to. Defaulting it off would instead mean the one
// engineer who does own a scanner has to find a setting they have no reason to
// look for. The toggle exists to switch it OFF if it ever misbehaves, and to
// give the test box somewhere to live.
const SCANNER_KEY = 'pat:scanner';       // v65: '1' | '0', DEFAULT ON (absent = on)

// v67: SCANNER PAIRED MODE. Separate from SCANNER_KEY above, and DEFAULT OFF
// (`=== '1'`, the ordinary opt-in shape — see rule 9 in MAP.md). SCANNER_KEY
// says "accept scans if any arrive", which is safe for everyone and therefore
// on by default. THIS key says "a scanner is physically paired right now", and
// it changes the entry screen: the asset box takes focus by itself so a scan
// lands without a tap. That is exactly wrong for the engineer with no scanner —
// a focused field on every entry screen — so it must be opted into, and it must
// be a second switch rather than a redefinition of the first.
const SCANNER_PAIRED_KEY = 'pat:scannerPaired';   // v67: '1' | '0', DEFAULT OFF

// v67: which speed preset the burst test uses. See SCAN_GAP_PRESETS below.
const SCAN_SPEED_KEY = 'pat:scanSpeed';           // v67: 'strict'|'normal'|'relaxed'

// v69: THE APOSTROPHE DATA REPAIR (defect D5). Two keys.
//
// Background: titleCase() runs at SAVE time only. Every location and item type
// stored under V68.1 or earlier kept the mangled `Bob'S Office` form, and the
// autocomplete offered it straight back — so on a FIXED build, tapping a
// suggestion wrote the old bad string into a brand-new item. The bug outlived
// its own fix through the suggestion list. Hence a one-time rewrite of stored
// data, which is the first time this app has done such a thing.
//
// REPAIR_DONE_KEY is the run-once latch. Its value is the APP_VERSION that ran
// the repair, not '1' — so if a future release ever needs to re-run a repair it
// can compare versions instead of inventing a second key. Absent means never run.
const REPAIR_DONE_KEY = 'pat:apostropheRepair';     // v69: APP_VERSION string

// REPAIR_UNDO_KEY holds the pre-repair values of ONLY the strings that changed,
// as [{s: sessionId, i: itemIndex, f: 'location'|'itemType', v: oldValue}] plus
// preset entries as {p: presetId, x: itemIndex, v: oldValue}.
//
// ⚠ Why a diff and not a full backup: a real file export can't run here. See
// backup.js downloadBackup() — it fires a synthetic anchor click, which needs a
// user gesture and on iOS opens the share sheet. Nothing silent is possible at
// boot. Storing only the changed strings costs a few KB instead of megabytes,
// needs no gesture, and makes undo one tap rather than find-the-file-and-restore.
// Off-device safety is covered separately: a repair that changed anything trips
// the existing 7-day backup reminder, which already knows how to nag with a
// gesture behind it.
const REPAIR_UNDO_KEY = 'pat:apostropheRepairUndo'; // v69: JSON array, or absent

// The speed test, which is the whole safety mechanism (see scanner.js header).
// A wedge scanner emits characters ~5–20ms apart; a fast human typist is
// ~80–150ms.
//
// ⚠ v67 RAISED THE DEFAULT FROM 40ms TO 60ms, and made it choosable. 40 was set
// from the spec sheet, not from a scanner: the first real device (a NETUM C750
// over Bluetooth HID on iOS) had bursts rejected, and a rejected burst is
// invisible — the app simply does nothing, which looks identical to a scanner
// that is not connected at all. The preset exists because we cannot measure
// every scanner from here, and waiting for a release to change one number is a
// bad way to debug a device that is in someone's hand.
//
// ⚠⚠ v74 RAISED ALL THREE AGAIN — 40/60/90 became 60/90/150 — after a second
// HID scanner was measured emitting characters 100–115ms apart. Every preset
// PATGo had rejected it, on every setting, silently.
//
// ⚠ WHY THE PRESET VALUES MOVED AND NOT SCAN_SPEED_DEFAULT. Changing the default
// would have fixed nobody. saveSettings() (storage.js) writes SCAN_SPEED_KEY
// unconditionally on every settings save, so every phone that has ever opened
// Settings already holds an explicit 'normal' and never consults the default
// again. Moving the NUMBERS behind the names is what reaches an existing fleet
// without anyone touching a setting. The same reasoning applies to any future
// tuning value you are tempted to change via its default.
//
// 'relaxed' at 150ms genuinely overlaps a very fast typist and is a diagnostic
// setting, not a recommendation — the settings page says so. Two things keep the
// exposure small: SCAN_MIN_LENGTH below, and the focus rule in _scanTarget()
// (scanner.js), which declines outright while any OTHER text field is focused.
const SCAN_GAP_PRESETS = { strict: 60, normal: 90, relaxed: 150 };
const SCAN_SPEED_DEFAULT = 'normal';

// How long a silence ends a burst. Doubles as the fallback terminator for a
// scanner configured to send no suffix at all.
//
// ⚠⚠ THIS WAS A FLAT CONSTANT (SCAN_END_MS = 120) UNTIL v74, AND THAT WAS A BUG
// WITH NOTHING IN THE CODE TO SAY SO. There are two independent ceilings on a
// burst: the gap preset judges whether it was fast enough to be a scan, and this
// one decides where one burst ends and the next begins. A gap above THIS wipes
// the buffer and starts over. So a flat 120 silently capped how far any preset
// could ever be relaxed: raise the preset past it and the burst stops failing as
// "too slow" and starts failing as "too short", because the buffer restarts on
// every single character and a one-character burst is what reaches the length
// check. Worse rather than better, from a change that looks correct.
//
// THE INVARIANT: the end-of-burst window must ALWAYS exceed the gap limit in
// force. Hence a derivation rather than a number — see scanEndMs() in
// scanner.js, which is `active gap limit + pad, floored`. Widening a preset now
// widens the boundary with it, permanently and without a second edit.
//
// The floor only bites the strict preset (60 + 70 = 130, already above it); it
// exists so that a future preset lower than 50ms cannot produce a window so
// tight that a scanner's own inter-character jitter splits its burst.
const SCAN_END_PAD_MS = 70;
const SCAN_END_FLOOR_MS = 120;

// v67: after a scan commits, ignore any further terminator arriving inside this
// window. TWO cases, and v65 only covered the first:
//   1. The silence timer committed and the scanner's Enter caught up late.
//   2. The scanner is set to CR+LF and sends TWO Enters (the NETUM C750 has a
//      one-barcode shortcut for exactly this, so it is a realistic setup, not a
//      theoretical one). The first commits the scan; the second used to sail
//      straight through onto whatever was underneath.
const SCAN_DOUBLE_TERMINATOR_MS = 250;

// Length bounds. The minimum stops a stray double-keypress being read as a
// scan; the maximum only rejects a runaway (a stuck key), not long barcodes —
// 64 characters is far beyond any asset label.
const SCAN_MIN_LENGTH = 3;
const SCAN_MAX_LENGTH = 64;

// How many recent scans the settings test box shows. v67 raised 5 → 8: the log
// now records REJECTED bursts too, so a diagnostic session fills it faster and
// the useful comparison (three good scans then a bad one) needs more room.
const SCANNER_TEST_LOG_MAX = 8;

// v71: the v53 equipment-class and reading-field tables (READING_CLASSES,
// READING_CLASS_DEFAULT, READING_FIELDS_BY_CLASS, READING_FIELD_META,
// READING_POLARITY_CLASSES) moved to data.js.


// v53: fail-reason → reading-field "type tag". On a FAIL the chosen reason's tag
// decides which single reading box the sheet shows:
//   'earth' | 'insulation' | 'leakage' → that one box, blank
//   'visual'                           → no electrical box (the reason IS the record)
// The DEFAULT reasons are pre-tagged here so the feature works out of the box
// with zero setup. CUSTOM reasons the user adds default to 'visual' (we don't
// know what they evidence) and can be re-tagged on Settings → Fails. Tags live
// in their own parallel store (FAIL_REASON_TAGS_KEY) keyed by the reason TEXT,
// so the existing failReasons array (a plain string list) is unchanged and old
// backups/setups keep restoring exactly as before.
const FAIL_REASON_TAGS_KEY = 'pat:failreasontags';   // v53: JSON { "<reason>": "earth|insulation|leakage|visual" }
// v71: READING_FAIL_TAGS, READING_FAIL_TAG_DEFAULT and
// DEFAULT_FAIL_REASON_TAGS moved to data.js. The storage key stays here.

// v27: Smart Quick Pick ordering-quality tuning. These shape how the learned
// history is matched and scored against a typed location — no storage change,
// they only affect how the existing history is read.
//   SQP_PARTIAL_WEIGHT — a learned bucket whose key only shares a WORD with the
//     typed location (not an exact match) contributes at this fraction of its
//     tally, so the location you actually typed dominates over neighbours that
//     merely share a word. Exact bucket matches always count full (weight 1).
//   SQP_SWAP_IN_MIN — a learned type must have at least this combined score at
//     the location to be eligible to "swap in" (displace a preset button). Stops
//     a one-off oddity from shoving a preset staple out of the row.
//   SQP_STAPLE_DEFENCE — a preset button with at least this learned score at the
//     location is a proven staple and is NEVER displaced by a swap-in.
const SQP_PARTIAL_WEIGHT = 0.5;   // v27: half weight for word-overlap (non-exact) matches
const SQP_SWAP_IN_MIN = 2;        // v27: min score here for a non-preset type to swap in
const SQP_STAPLE_DEFENCE = 2;     // v27: preset button at/above this score is protected

// v17: Sound feedback (opt-in audio confirmation). Stored as '1'|'0', default
// OFF ('0'). Distinct from haptics — this plays a short Web Audio tone on
// pass/fail/copy. Added because iOS 26.5 patched the <input switch> haptic
// trick the app relied on, leaving newer iPhones with no in-app vibration.
// Sound (plus the always-on visual flash) is the replacement confirmation
// channel for those devices, but it's off until the user turns it on.
const SOUNDFX_KEY = 'pat:soundfx';          // v17: '1' | '0', default '0'

// V115 (14B) "Classic emoji icons" switch — retired V116; its key name and
// load()'s clean-up of it removed V130 (2A). Nothing names it any more.

// v17: Item timestamps. Stored as '1'|'0', default OFF ('0'). When ON, each
// item gets a `ts` (ISO string) stamped the moment it's first saved, shown in
// the Overview (HH:MM beneath the item type) and available as a CSV column.
// When OFF, no new stamps are written and existing ones are hidden everywhere.
// Timestamps were deliberately dropped back in v15; this is an opt-in revival,
// so existing users see no change unless they enable it.
const TIMESTAMPS_KEY = 'pat:timestamps';    // v17: '1' | '0', default '0'

// V94 (15A, 16B): the ↶ Undo button beside Copy last. PER PHONE (a personal
// habit — and keeping it out of the synced settings_work row means no row
// changes shape). '1' | '0', default OFF: only an explicit '1' turns it on.
// Not synced; in backups and setup exports like Sound. Factory reset (Stage 10)
// must clear it.
const UNDO_KEY = 'pat:undo';

// V99 (Stage 8 part 2): MAP PIN — a fail's what3words address (1A: pasted, never
// worked out by the app; that needs what3words' paid service with a key in
// public source). Stored on the ITEM as `pin` = 'word.word.word' (no slashes,
// lower case), ABSENT when none (3A, sync rule 36). Never in notes.
// MAP_PIN_KEY: the switch, PER PHONE (8A), '1' | '0', default OFF — only an
// explicit '1' turns it on. It hides only the ways of ADDING a pin (the 📍
// button and the offer after a fail); pins already on items always show,
// export and print (9A). In backups and setup exports like Undo. Factory reset
// (Stage 10) must clear it at the settings level.
const MAP_PIN_KEY = 'pat:mapPin';
// MAP_PIN_OPEN_KEY: { s: sessionId, i: itemId, at: ms } written the moment the
// engineer taps "Open what3words" — iOS may reload a home-screen app while it is
// in the background, and boot (mapPinResume) reopens the pin sheet on that item.
// Cleared whenever the sheet closes. Older than MAP_PIN_OPEN_MAX_MS = ignored.
// Per phone, never in backups. Factory reset must clear it (data level).
const MAP_PIN_OPEN_KEY = 'pat:mapPinOpen';
const MAP_PIN_OPEN_MAX_MS = 2 * 60 * 60 * 1000;
// The offer after a fail is logged (5A): how long the "📍 Add map pin" pill stays.
const MAP_PIN_OFFER_MS = 4000;
// V101 (Stage 9, split): the "Moved 12 items to … · Open" pill after a move (11A).
const MOVE_OFFER_MS = 6000;
// V101 (8A): a job remembers which items moved out of it, and to which job
// (`movedOut`, {itemId: jobId}), so another phone can take the smaller job without
// the "fewer items" question. Bounded; the oldest entries go first.
const MOVED_OUT_MAX = 5000;
// V154 (3A): at most this many cloud jobs remembered as "couldn't be brought down
// safely" (sync.js st.bad) — only for the Sync page's count.
const SYNC_BAD_MAX = 200;
// V103 (Stage 9B, 2A): the job picker shows a filter box above this many jobs.
const MOVE_TO_FILTER_AT = 8;
const W3W_HOME_URL = 'https://what3words.com/';
// V99.1: open the what3words APP straight away — its own documented link
// (developer.what3words.com, "Mobile linking to the what3words app"), at the
// phone's current position. V99 opened the website with window.open: from a
// home-screen app iOS shows that in a browser panel, the site hands over to the
// app, and coming back left a BLANK panel to close first (Peter, 5 Oct).
const W3W_APP_URL = 'w3w://show?currentlocation';
// No sign of leaving the app this long after the tap → what3words is not on
// this phone (or iOS's "Open in what3words?" was cancelled): offer the website.
const W3W_APP_WAIT_MS = 2500;

// V100 (Stage 8 part 3): IN-APP REMINDERS — banners on the Jobs screen, never
// notifications (Stage 14 adds those, server-side). All three timings are PER
// PHONE (8A) in one JSON object under REMINDERS_KEY, every value a string:
//   exportAfter — 'off' | '1h' | '4h' | 'morning': how long after a job is
//                 LOCKED before "not exported" shows (3A: off by default).
//   unlockedAt  — 'off' | '16'…'20': the hour of the day after which "jobs still
//                 unlocked" shows (4A: off by default).
//   backupDays  — 'off' | '3' | '7' | '14' | '30': the backup reminder (5A). '7'
//                 is what the app always did, so nothing changes until changed.
// In backups and setup exports like Undo (normaliseReminders on the way in).
// Factory reset (Stage 10) must clear it at the settings level.
const REMINDERS_KEY = 'pat:reminders';
const REMINDER_EXPORT_CHOICES = ['off', '1h', '4h', 'morning'];
const REMINDER_UNLOCKED_CHOICES = ['off', '16', '17', '18', '19', '20'];
// V171 (8B): an Engineer in a team can't switch "jobs still unlocked" off —
// left at Off, it comes on at this hour for the team's jobs.
const UNLOCKED_TEAM_DEFAULT = '17';
const REMINDER_BACKUP_CHOICES = ['off', '3', '7', '14', '30'];
// 'morning' = this hour on the calendar day after the lock, phone's own clock.
const REMINDER_MORNING_HOUR = 8;
// REMINDER_QUIET_KEY: { exp: 'yyyy-mm-dd', unl: 'yyyy-mm-dd' } — the LOCAL day a
// banner's × was tapped; it stays away for the rest of that day (6A). A nag timer:
// per phone, NOT in backups or setup exports. Factory reset must clear it.
const REMINDER_QUIET_KEY = 'pat:reminderQuiet';
// The job's own lock time is `lockedAt` (ISO), written by saveSessionEdits when a
// job becomes locked and removed when it is unlocked — ABSENT otherwise (sync rule
// 36), so no job's fingerprint moves on upgrade (1A: jobs locked before V100 have
// none and never remind). `reportAt` (ISO) is stamped when a certificate PDF is
// downloaded or shared from the preview (2B: a certificate made after locking
// counts as exported). Both in the job document, which Stage 14's server reads.

// V100: the 100th version. The welcome opens with a one-off "100" moment, About
// can replay it, and seven taps on About's title run "PATGo tests itself" (9A,
// 10A). Both write NOTHING, anywhere (11A), and skip the animation when iPhone's
// Reduce Motion is on. Taps more than this far apart start the count again.
const EGG_TAPS = 7;
const EGG_TAP_GAP_MS = 1500;
// The self-test's readings, in order, and its steps: 0…3 that reading is being
// taken; 4 all done; EGG_STICKER_STEP the PASS sticker; EGG_FINAL the certificate.
const EGG_ROWS = [
  ['Visual inspection', 'No damage'],
  ['Earth continuity', '0.01 \u03a9'],
  ['Insulation resistance', '>299 M\u03a9'],
  ['Polarity', 'Correct'],
];
const EGG_STICKER_STEP = EGG_ROWS.length + 1;
const EGG_FINAL = EGG_ROWS.length + 2;
const PARTY_SPARKS = 14;

// v16: Multi Pick. A single GLOBAL set of up to 6 named, ordered item-type
// sequences, plus a show/hide toggle for the entry-screen button. Stored as one
// JSON object under MULTIPICK_KEY:
//   { enabled: bool, slots: [ { name: string, items: [string, ...] }, ... ] }
// "enabled" gates the full-width Multi Pick button on the entry screen (default
// off — the feature is niche, only worth it on certain jobs). Each slot, when
// tapped, logs its items as PASS in order, auto-numbered, using the current
// Location field. Not tied to the item presets — one set shared everywhere.
// Slots with no items are dropped on save and never shown in the sheet.
const MULTIPICK_KEY = 'pat:multipick';
const MULTIPICK_MAX_SLOTS = 6;
// V94 (7, 13A): a multi-pick may also sit in the Quick Pick grid as a tile —
// `qp` on the slot (1 | 2 | 3; absent = not on the grid). Slot 1 is the bottom
// row's RIGHT cell, 2 the middle, 3 the left. Stored on the multi-pick itself so
// it syncs with it (13A); a slot without `qp` is byte-identical to V93's shape.
// ⚠ Mixed versions: a V93 phone that SAVES Multi Pick settings sends the row
// without `qp`, and every V94 phone takes that (one-sided change) — tiles gone.
const QP_TILE_SLOTS = 3;

// v15: Sessions-list filter persistence. Two independent filters that combine
// (AND) and sit beside the Sort control. Both default to 'all'.
//   SESSION_FILTER_KEY — export-state filter:
//       'all' | 'unexported' | 'exported' | 'modified'
//       ('unexported' here means status === 'none' — never exported; 'modified'
//        is its own option, distinct from 'unexported'.)
//   LOCK_FILTER_KEY    — lock-state filter: 'all' | 'unlocked' | 'locked'
const SESSION_FILTER_KEY = 'pat:sessionfilter';
const LOCK_FILTER_KEY = 'pat:lockfilter';

// v14: prune-age setting (months). Sessions that are BOTH exported AND older
// than this many months are surfaced as a prune suggestion inside the storage
// indicator on the Backup & Restore page. User-editable there. Default 12.
const PRUNE_AGE_KEY = 'pat:pruneagemonths';
const PRUNE_AGE_DEFAULT = 12;

// v12: calibration status thresholds for the User Settings chip + hub subtitle.
// CAL_DUE_SOON_DAYS — when the next-due date is within this many days from
//                     today, show an amber "Due in N days" chip.
// Anything past the due date is shown as red "Overdue · N days" regardless.
const CAL_DUE_SOON_DAYS = 30;

const BACKUP_REMINDER_DAYS = 7;

// V87 (S13, 3A): storage headroom. The app's main storage (localStorage) holds
// roughly 5 MB and the browser will not report how much is left, so the app adds
// it up itself (getStorageStats, storage.js). At WARN the Backup page's bar turns
// amber with a note; at BANNER a banner on the Jobs screen says so, once a day
// until dismissed. Photos live in separate storage and don't count toward this.
const STORAGE_WARN_PCT = 60;
const STORAGE_BANNER_PCT = 80;
// ISO day (yyyy-mm-dd) the Jobs-screen storage banner was last dismissed. Per
// device, a nag timer — NOT in backups or setup exports. Factory reset must clear it.
const STORAGE_BANNER_KEY = 'pat:storageBannerDay';

// V105 (S14, 7A): daily snapshots (snapshots.js). ⚠ DEFAULTS ON — only an
// explicit '0' turns them off, the same absent-means-on reading as SCANNER_KEY
// (MAP rule 9). Backed up; NOT synced (it is about this phone's storage).
const SNAPSHOTS_KEY = 'pat:snapshots';
// ISO day the last daily snapshot was refused (usually a full phone); removed
// on the next success. Per device, a status note only — NOT in backups or setup
// exports. Factory reset must clear it.
const SNAPSHOT_FAIL_KEY = 'pat:snapshotFailDay';

// V152 (audit finding 1): saved data that couldn't be read when PATGo opened
// (storeGuardBoot, storage.js). Each unreadable value is copied, byte for byte,
// to UNREADABLE_PREFIX + its own key, checked, and only then removed from its
// key — so nothing PATGo writes afterwards can land on it. UNREADABLE_KEY is the
// note of what was kept: JSON {at, keys, seen}. Per device: never backed up,
// never synced. Reset: 'work' (reset.js also sweeps the prefix at that level).
const UNREADABLE_KEY = 'pat:unreadable';
const UNREADABLE_PREFIX = 'pat:unreadable:';

// V106 (Stage 10 part 2): Reset this phone (reset.js). Present only between the
// confirm tap and the next boot finishing the job: JSON {level, cert, at}. Read
// by reset.js resetRunPending() BEFORE load(), then removed. Never backed up,
// never synced. Every other key's fate on a reset is in reset.js RESET_KEY_PLAN
// — a new storage key added here must be classified there too (harness 43a).
const RESET_PENDING_KEY = 'pat:resetPending';

// V91 (Stage 4, O4 — 8A/9A): the tidy-up offer. Signed in only.
// PHOTO_AGE_KEY — photos taken more than this many months ago, known to be in
//   the cloud, are offered for removal from THIS phone (they come back with a
//   tap). Per device, like PRUNE_AGE_KEY; 1–120, default 3.
// TIDY_OFFER_KEY — ISO day the Jobs-screen offer was last shown-and-answered.
//   It comes back TIDY_OFFER_DAYS later. Per device, a nag timer — NOT in
//   backups or setup exports. Factory reset must clear it.
const PHOTO_AGE_KEY = 'pat:photoAgeMonths';
const PHOTO_AGE_DEFAULT = 3;
const TIDY_OFFER_KEY = 'pat:tidyOfferDay';
const TIDY_OFFER_DAYS = 30;

// V174 (R85, roadmap Stage 13): jobs drift to the cloud (drift.js). Signed in only.
// DRIFT_ON_KEY — '0' = off; anything else (or nothing) = on (4A: on by default).
//   Per device, read as !== '0' like the scanner flag. Reset: 'settings'.
// DRIFT_SEEN_KEY — {jobId: 'YYYY-MM-DD'} the day a job was last opened or brought
//   onto this phone (2A): it stays DRIFT_SEEN_DAYS after. Per device. Reset: 'work'.
// DRIFT_LIST_KEY — {u: account id, jobs: [{id, at, t, c, d, n, f, cert, lk}]} a
//   small summary of each job that drifted, shown on the Jobs list while the job
//   is dated within DRIFT_SHOW_DAYS (10A) — never the job itself. Reset: 'work'.
// DRIFT_NOTE_KEY — the Jobs-list line (6A): how many drifted since it was last
//   dismissed, as a number. Reset: 'work'.
// None of the four is in backups or setup exports, nor synced.
const DRIFT_ON_KEY = 'pat:driftOn';
const DRIFT_SEEN_KEY = 'pat:driftSeen';
const DRIFT_LIST_KEY = 'pat:driftList';
const DRIFT_NOTE_KEY = 'pat:driftNote';
const DRIFT_AGE_DAYS = 7;          // 9A: dated more than this many days ago
const DRIFT_SEEN_DAYS = 30;        // 2A: opened / brought back within this many days stays
const DRIFT_SHOW_DAYS = 30;        // 10A: the Jobs list's "Last 30 days — in the cloud"
const DRIFT_PER_RUN = 25;          // 11B: jobs per sync, oldest first
const DRIFT_GAP_MS = 10 * 60 * 1000;   // at most one drift step this often (its own save starts a sync)
const BACKUP_SNOOZE_HOURS = 24;

// V176 (R87, roadmap Stage 16): each business's shared client and site list
// (places.js). JSON {u: account id, at, rows: the cloud's entries, q: what this phone
// has still to send}. Customers' details, so Reset: 'work'; a takeover clears it.
// Never in a backup or a setup file; the cloud holds it (business_places).
const PLACES_KEY = 'pat:places';

// V177 (R88, roadmap Stage 16): each business's shared presets, fail reasons and
// multi-picks (kit.js). JSON {u: account id, stamp: the cloud's mark of what is held,
// rows: the cloud's entries, pick: {business: the preset this phone last chose}}.
// Reset: 'work', like the shared lists — read again at the next sync. Never in a
// backup or a setup file; the cloud holds it (business_kit).
const KIT_KEY = 'pat:kit';

// V178 (R88, roadmap Stage 16): each business's shared descriptions (words.js). JSON
// {u: account id, orgs: {business: {n: the last change held, rows}}, q: words still to
// send, ok: pairs the person said are both right (typos)}. Reset: 'work' — read again
// at the next sync. Never in a backup or a setup file; the cloud holds it (business_words).
const WORDS_KEY = 'pat:words';

// V179 (R89, roadmap Stage 16): each business's rules — what its jobs ask for (rules.js).
// JSON {u: account id, stamp: the cloud's mark of what is held, rows}. Reset: 'work', like
// the shared lists. Never in a backup or a setup file; the cloud holds it (business_rules).
const RULES_KEY = 'pat:rules';

// V203 (R109): each business's testers (testers.js). JSON {u: account id, stamp: the cloud's
// mark of what is held, rows, q: "I have this one" said with no signal}. Reset: 'work'. Never
// in a backup or a setup file; the cloud holds it (business_testers).
const TESTERS_KEY = 'pat:testers';

// V208 (R113): the account's lifetime figures as last heard (tested.js). JSON {u: account id,
// seeded: this device has offered its own old count, at: this device's clock just before it
// asked, d: the answer}. Reset: 'work'. Never in a backup; the cloud holds it (tested_mine).
const TESTED_KEY = 'pat:tested';

// V182 (R91, roadmap Stage 16): which of my businesses have the engineer who tested sign
// (sign.js). JSON {u: account id, orgs}. Reset: 'work', like the rules — read again at the
// next sync. Never in a backup or a setup file; the cloud holds it (business_signing).
const SIGN_KEY = 'pat:signing';

// V185 (R94, roadmap Stage 17): jobs the office has given this phone's owner and they
// haven't started (assign.js). JSON {u: account id, stamp: the cloud's mark of what is held,
// rows, seen: {row: the version looked at}}. Customers' details, so Reset: 'work' — read
// again at the next sync. Never in a backup or a setup file; the cloud holds it (assigned_jobs).
const ASSIGN_KEY = 'pat:assigned';
// V182 (3A): this person's own signature — a picture as text, '' = none. Theirs like the
// engineer name: synced (SYNC_SIGN_ID), in a backup, never in a setup file.
const MY_SIGNATURE_KEY = 'pat:mySignature';
// V191: the Retests list as last read, and marks made with no signal (retests.js). JSON {u:
// account id, orgs: {business: {at, day, stamp, data}}, q: [marks waiting], told: [marks the
// cloud didn't take]}. Customers' contacts, so Reset: 'work'. Never in a backup or a setup file.
const RETESTS_KEY = 'pat:retests';
// V206: which window PATGo is being used in, as text (storage.js windowClaim). Made again at every
// start, so never in a backup.
const WINDOW_KEY = 'pat:window';
// V215: how long PATGo's last 20 openings took on this device (boot.js startNote), as text:
// when,total,page,files in thousandths of a second, one opening after another with | between.
// Text on purpose, so nothing in it can ever hold a start up. Never in a backup.
const STARTS_KEY = 'pat:starts';
// V220 (R123): the animations (motion.js). The switch, '1' | '0', on to start; and the day the opening
// last played on this device, as YYYY-MM-DD. The switch is in a backup and a setup file; the day never.
const MOTION_KEY = 'pat:motion';
const OPENED_KEY = 'pat:opened';
// V227: when PATGo goes wrong (faults.js). The switch, '1' | '0', on to start: in a backup and a setup
// file. And the last few problems on this device with what is still to be sent, JSON { list, q, sent }:
// never a name or a number out of a job, and never in a backup. faults.js reads it with care, so nothing
// in it can hold a start up.
const FAULTS_ON_KEY = 'pat:faultsOn';
const FAULTS_KEY = 'pat:faults';
// V192: the business being shown in the office layout on this device { u, org } (office.js).
const OFFICE_KEY = 'pat:office';
// V193: the screens PATGo opens on. What waits for "the Jobs list" to be quiet (an update going in,
// a line appearing) is as welcome on Today, which has nothing to type in.
const HOME_VIEWS = ['sessions', 'today'];

// v56: Retest reminders — the commercial "chase the customer to rebook" tool.
// This is NOT a compliance due-date display; it's a business-development worklist
// for solo/commercial engineers who own the client relationship. It is gated TWICE
// so it never becomes noise:
//   1. RETEST_REMINDERS_KEY — master feature switch, OFF by default. While off,
//      nothing about reminders appears anywhere (no banner, no per-session control,
//      no view). Subcontract-only and non-commercial users never see it.
//   2. Per-session opt-in (session.retestTrack) — a reminder exists ONLY because the
//      engineer flagged THAT job as worth chasing. Defaults off per session. This is
//      what makes the list trustworthy: lost jobs, one-offs and subcontract work are
//      simply never flagged (or flagged then resolved). See session.js retest helpers.
// Urgency (V87 — by MONTH, see session.js retestStatus): a retest is due for a
// whole calendar month. "Due next month" from the 1st of the month before, "Due
// this month" during it, "Overdue" from the 1st of the month after. The v56 day
// windows (RETEST_DUE_SOON_DAYS 60 / RETEST_UPCOMING_DAYS 90) were deleted in V87.
const RETEST_REMINDERS_KEY = 'pat:retestReminders';   // '1' = feature on; absent/anything else = off

// v71: the file used to end with the built-in default lists (item types, fail
// reasons, descriptions, CSV columns) and the resistance-calculator tables.
// All of it is now in data.js, byte identical.

