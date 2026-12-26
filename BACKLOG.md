# PATGo — Standing backlog

Work agreed but not yet scheduled. Carried across releases; the handoff points
here rather than restating it. Delete an item when it ships.
(c) 2026 Peter Birchley. All rights reserved.

---

## Next release

### Planned audits
- V180 (the paid seat rule): brief the audit on _own_aside / _main_to_seat and the membership triggers' recursion (main_only_one
  before, main_follows_seat after), seat_guard (existing rows never refused), plan_guard's one widening (records), and that
  billing_context and my_own_billing choose the same business (_billing_org).
- V169 (seat billing): brief the fourth audit on billing-seats (no-orders design, claim before email),
  billing-switch, and the seat_note trigger.
- V170 (business certificate): brief the fourth audit on cert_take (one UPDATE … RETURNING), the
  role checks in the four cert functions, _cert_row's seeding from the Owner's records, and the phone's
  send-before-take order (business.js businessCertRead).
- V171 (Office makes the certificate): brief the fourth audit on cert_stamp (SECURITY DEFINER — role in
  the JOB's business, locked only, assign-once, made), the number-before-build order in report.js
  produceCloudReport (take → stamp → build), that the job copy pins the tester (never the office phone's
  instruments), and _reportCloud's lifetime (set for the preview, cleared on close / every early return).
- V172 (Recently deleted): brief the fourth audit on bin_job (SECURITY DEFINER — the Owner for someone
  else's job, can_wipe for your own), bin_catch / bin_catch_photo (a push can never revive a binned job;
  its late work lands in the entry), the restrictive storage policy on binned files, bin_restore closing
  the entry BEFORE the rows go live, bin_purge / bin_forget emptying the doc and the bin-files Edge
  Function (service key, no orders taken), and the phone side: no session tombstone and never st.gone
  for a binned marker (sync.js _syncPull).
- V173 (delete requests): brief the fourth audit on ask_job_delete (role checked BEFORE the job is read —
  no existence probe), refuse_job_delete (the Owner, never the asker), bin_job re-made in V173 (closes a
  waiting request before the row turns marker), the delete_request_drop trigger (a job deleted / moved some
  other way), delete_requests (the Owner's rows only for live jobs in the business; the asker's own only),
  and the isolation test's whole-run seat clean-up (only this run's lines: same transaction moment).
- V174 (jobs drift to the cloud): brief the audit on driftAfterSync's order (verify → syncWhenIdle →
  candidates AGAIN → syncPruneFilter(verified) → summary BEFORE removeJobsFromPhone), that no Map from
  syncVerifyJobs means nothing drifts, and the summary list being keyed to the account.
- V178 (shared descriptions): brief the audit on _word_gate's lock held to commit (change numbers seen in order),
  _word_put's on-conflict rule (a fixed spelling stays off unless `again`, managers only), business_words' `had` / `all`
  logic, and the phone's overtaken-answer check in wordsRead.
- V177 (shared setup): brief the audit on business_kit's functions (V176's _place_gate, then one lock per
  business), `rev` (a save over a newer change writes nothing), the read's stamp, kitForJob's freeze on the test
  screen, and that session.js's five job… readers are the only way the test screen gets these lists.
- **Fourth GPT audit — PARKED until Peter renews his GPT subscription (R85 8B, 13 Dec).** V175 (the phone
  tab in the Cloud tab's design, R74) is built; the audit comes when Peter chooses, its fixes after.
- (Was:) **Fourth GPT audit after V174 — NEXT after jobs drift to the cloud** (R83 1A + O-a, 19 Nov: the
  team-jobs delete — V172 Recently deleted + the Owner's delete, V173 a Team leader's / Office's delete as
  a request — and jobs drifting to the cloud, V174, all come BEFORE it; V175 its fixes). (Was: after V171,
  V172 its fixes.) (Was: after V170, V171 its fixes.) Brief it that the second audit's finding 5 was
  fixed in V168 (refusals per business; photo files by their job's business).
  (Was: after V169, V170 its fixes — Peter, 13 Nov.)

### Next after V217
V217 = Five known faults and Supabase's warnings (R115 4A, 3A). SQL: v217-known-faults.sql (N1–N8), then min_version 217. Harness 168, M4506–M4538. **Next: V218, the final tidy; then the full test again, a clean overnight sweep and the production move.**

### V217 residuals (known, accepted)
- Supabase will still list: functions signed-in people may call (128 before V217; that is how PATGo works, each checks who is asking), tables with no rules (closed on purpose), pg_net in the public schema, two indexes not used yet, and leaked-password protection (needs the Pro plan).
- A site deleted, or a client deleted with its sites, leaves its jobs by their line, as before.
- A site moved before V217 has nothing behind it (none had been, on the test project).
- A job that left a device before V217 says Locked until that device has read the cloud's list.
- Certificates switched off is heard with the businesses: on opening, coming back, or every 6 hours.
- "Also here" and a combined certificate go by the job's line only: two jobs linked to one site but typed differently, and never tidied, are still two.
- M4163 (V206) was surviving unseen since V206, most likely hidden by the memory fault of V210.2: caught now.

### Next after V216
V216 = Bottom pop-ups swipe down (R120: 1A 2A 3A). No SQL, no new script. Harness 166, M4487–M4502. **Next: V217, five known faults + the database's warnings; V218, the final tidy.**

V216.2 = Behind a pop-up in the middle, the dimming fades at the top and the bottom (Peter, 26 Dec). Harness 167, M4503–M4505. V216.1 (the clock dimming with the page) was never uploaded.

### V216 residuals (known, accepted)
- Only a real iPhone shows how it feels. The distances are constants at the end of events.js.
- × closes at once, typed or not, as before.
- A list that reaches its top mid-swipe doesn't hand over to the pop-up: lift and swipe again.
- Choices made by tapping (Multi Pick tiles, say) aren't asked about, only boxes, a signature and a fail's photos.

### Next after V215
V215 = Speed: long lists drawn as they are reached, a leaner offline worker, a slow start that says so and is timed (R119: 1A, 2A "if a computer or tablet can see more it sees more", 3 left as it was, 4A). No SQL, no new script; one storage key. Harness 164, M4449–M4477. **Next: what About says after a slow opening on Peter's phone; V216, five known faults + the database's warnings; V217, the final tidy.**

V215.1 = The dimming behind pop-ups, side panels and tutorials fades in from the top, so no hard line under the clock (Peter, 26 Dec: 1A on his own screenshots). Harness 165, M4478–M4486. Live 26 Dec.

### V215.1 residuals (known, accepted)
- A side panel that slides in over a list on an upright iPad covers part of the clock's strip: not seen on a real one.
- The top of the page behind a pop-up is hardly dimmed; its controls still can't be tapped.

### V215 residuals (known, accepted)
- Why an opening sometimes takes a few seconds on a real iPhone isn't proven. If About shows the time going on the files, next try: the offline worker keeps PATGo's scripts as one file.
- The browser's own Find on a computer sees only the jobs drawn so far; PATGo's search sees them all.
- Every save still writes every job (30 ms with 100 jobs on a slowed computer).

### Next after V214
V214 = The cure for iOS's blur at the top, on every page (R118: 1B, then A on Peter's phone: V214.1, the clock's strip keeps one colour, as darkening with a pop-up looked wrong there). No SQL, no new script; blur-test.html is gone. Harness 163, M4427–M4448; M4410, M4411 retired. **Next: V215, speed; V216, five known faults + the database's warnings; V217, the final tidy.**

### V214 residuals (known, accepted)
- PATGo set to Dark on a phone set to Light (or the other way): iOS chooses the colour of the clock's digits; not seen yet.
- An iPhone turned on its side as PATGo opens may show a blank band at the top (WebKit bug 336512): Apple's.
- An icon added before V214 keeps the blur until people move to the live address (R116 4A).

### Next after V213
V213 = The testing screen holds still on a phone (R117: 1A 2A 3A 4A), and the hair of scroll on a new item is gone. The thin strip on blur-test.html was sharp on Peter's phone. No SQL, no new script. Harness 162, M4412–M4426. **Next: V214, the blur's cure on every page (status bar style + the thin strip); V215, speed; V216, five known faults + the database's warnings; V217, the final tidy.**

### V213 residuals (known, accepted)
- Three rows of Quick Pick names on two lines: about 13 px of scroll on a 402 px iPhone. PASS still doesn't move between items.
- Smart Quick Pick puts other names on the buttons at another location; if they take more lines, PASS moves then.
- A business's own line on a completed item about something missing (rules.js rulesEntryHTML), and the lock and sync banners, still take a line of their own.
- Opening a note, and the lists that drop down as you type, push things down while they're open.
- A mini, an SE and Larger words still need a scroll.

### Next after V212
V212 = The testing screen fits phones it didn't quite fit, by blank space alone (R116, Peter: 1A 2A 3A 4A; "the testing screen is sacred"); pages no longer slide on an iPhone; blur-test.html. No SQL, no new script. Harness 161, M4397–M4411. **Next: what the test page shows on Peter's phone decides the blur's cure in PATGo (index.html's status bar style + a solid strip), a small release of its own; V213, speed; V214, five known faults + the database's warnings; V215, the final tidy.** (The numbers in the V211 line below have each moved down one.)

### V212 residuals (known, accepted)
- iPhone 13 mini, SE and 8: Prev / New / Next still needs a scroll (50 px less). Large and Larger text the same on most phones. Shrinking buttons to cure it was turned down (1A).
- An iPhone 11 or Air fits a new item, so it is untouched, but a logged item still runs about 30 px over there.
- The clock and home bar sizes were added in Chrome, not seen on a real iPhone.
- An icon already on a Home Screen keeps the old status bar style: those get the blur's cure when people move to the live address (4A).

### Next after V211
V211.1 = What a tap on the cloud opens is the same dark card in the middle, not a sheet from the bottom (Peter). And the signal message was easily missed (Peter couldn't make it show): one that can't be seen now waits instead of being lost. Harness 160d and 160f, M4389–M4396.
V211 = The top of the phone's Jobs screen, and the cloud in place of the TEST line and the shields (R115). No SQL; one new script (cloudmark.js). Harness 160, M4338–M4388. **Next: V212, speed (the Jobs list draws every card, every save writes every job); V213, five known faults + the database's warnings; V214, the final tidy; then the full test again, a clean overnight sweep and the production move.** Wanted "at some point" (Peter, 25 Dec): an automatic error report. Later: a notice for free users that the free PATGo is ending.

### V211 residuals (known, accepted)
- "No signal" goes by the device's own word, or by two syncs in a row that never got through: weak signal can take up to a couple of minutes to show.
- A change of signal while testing isn't said afterwards; the cloud shows it on the way back to Jobs.
- The other pages on a phone (Settings, Overview, Certificates) have no cloud.
- The Sync page's own heading still says "Sync (test)": V214's wording pass.
- Not seen on a real iPhone or iPad, or in Safari.

### Next after V210
V210.2 = the right sw.js (V209's went up with V210.1), and the tests let go of each copy of the app they make (they reached 5 GB); a sweep run out of memory is NOT CHECKED, not caught. Harness 159c, M4336–M4337.
V210.1 = Peter's three from V210: the way to History, shared setup, Descriptions and Clients & Sites is lit and tapped on every size; the card no longer jumps as a sheet opens. Harness 159, M4324–M4335.
V210 = The seven tutorials for the business pages (R114 4A 5A 6A). No SQL; one new script (tourbiz.js). Harness 158, M4295–M4323 (M4314 retired). **Next: the order in PATGo_Teams_Plan.md. PATGuard import waits for a PATGuard file; the fourth GPT audit waits for Peter's subscription; then the production move, whenever Peter chooses.**

### V210 residuals (known, accepted)
- The smallest phone (320 px) with Larger text: on four or five steps the control and the card can't both fit, so part of the control is under the card. It can still be tapped, and Skip does it.
- Somebody who runs several businesses practises on one made-up one: the chooser isn't taught.
- An Owner opening "Jobs for you & testers" sees an engineer's screens, with no side menu.
- Opening a job from the business's list, and moving or deleting one, aren't taught.
- Not seen on a real iPhone or iPad, or in Safari itself.

### Next after V209
V209 = The tutorials, smooth and in the device's own layout (R114). No SQL. Harness 156, M4254–M4281. **Next: V210, the seven new tutorials (R114 4A): Today and the menu · Plan a job and give it out · Retests · Certificates, combined ones too · People and History · Rules and shared lists · Jobs for you and the business's testers.** Offered by `tutorialMay`, and by Show me how on the page itself (6A).

### V209 residuals (known, accepted)
- "Your Jobs list" and "Jobs in the cloud" show the phone's list to somebody who runs a business on a computer; V210's "Today and the menu" covers their Jobs table.
- V209.1 (hotfix, 24 Dec): Peter's iPhone showed white boxes, clipping and buttons under the card; repeated in WebKitGTK, filmed before and after. A small phone (375 x 667) with Larger text: Certificate Content step 7's list is taller than the space, so its foot is under the card.
- Not seen on a real iPhone or iPad, or in Safari.

### After V208
V208 = Lifetime stats per account (R113). supabase/v208-lifetime.sql. Harness 155, M4220–M4253. **Next: V209, the tutorials (made smooth; new ones for new features and computer / tablet), its own round.** PATGuard import is delayed until Peter has a PATGuard file; it must set `imp` on its items.

### V208 residuals (known, accepted)
- Items imported before V208 in jobs already deleted, or added to an existing job, can't be told apart: they still count.
- An old device's count comes out low when it never held some of the cloud's jobs (never high).
- A job deleted before it ever reached the cloud isn't counted once signed in.
- Items from jobs deleted before V208 have no dates: only in Lifetime.
- A change this device can't send (a job waiting for a decision) is missing until it goes.
- OWNER_STATS_KEY stays: a phone handed between accounts still keeps the old owner's count until they sign in again and it is offered.
- No isolation-test.sql check (the rig's scenarios cover who sees what).

### Next after V207
V207 = The full test, part 2 (R112): the other 39. No SQL. Harness 154, M4180–M4219. **Next: PATGuard CSV import (V208): needs one anonymised PATGuard export from Peter.** Then lifetime stats per account, then the tutorials.

### V207 residuals (known, accepted)
- DELETE is still typed to delete any locked job, with a certificate or not; only the warning's words changed.
- "Earlier today" goes by when a job was last heard from, not by the moment of its last item.
- Classic's later pages carry client, site and number in the top margin; nothing else on them moved, but a certificate of two pages or more is no longer the same file as before V207.
- A wide signature on the left still sits over "Signed:" as it always has; only a squarish one moves.
- The name typed on Engineer & Tester is saved (not just kept) when a tester is added, opened or chosen.
- The top of the numeric keypad has no letters: A9 as a starting number is for a computer, or pasted; on a phone use the prefix box.
- At 320 px with Larger text Overview's column headings are small (9 px) so the results fit.

### Next after V206
V206 = The full test, part 1 (R112): the seven urgent faults and what goes with them (18 of 57). supabase/v206-full-test.sql. Harness 153, M4139 on. **Next: V207, the other 39 (wording and looks, no SQL): b6 b7 b8 b9 b10 b12, c1 c5–c11 c13 c15–c26, l1–l11, y2. Then PATGuard import.**

### V206 residuals (known, accepted)
- A clash is weighed only when the office's corrections (and a certificate it made) are the cloud's only changes since this device last sent; anything else asks the old way.
- Another business's certificate settings need a signal, to open and to save; nothing is kept to send later.
- harness/rig hasn't been run from its new folder.

### Next after V205
V205 = The polish list of 16 Dec, and the way from Certificates to its settings (R111). No SQL. Harness 152, M4111 on. **Next: a full test of every page and combination (Peter, 24 Dec), its fixes, then PATGuard import.**

### V205 residuals (known, accepted; most are for the full test)
- Peter kept (R111): the bin on job cards and item rows, and Overview's three icons without words.
- Small places to tap (under 28 px high): Refresh, + Add site notes, Edit / Delete on a client, Sign it out, Change role / Remove on the Business page.
- Overview at 320 px with Larger text: the search box's own words are cut at the end; so are two Multi Pick boxes' at 390.
- "Clients & sites" and other buttons on the phone's Business page aren't in capitals as the page names are.
- "The certificate wasn't made (Couldn't send your jobs: no answer They're safe on this device.)" lacks a full stop.

### Next after V204
V204 = Certificate looks and the Preview (R110): certlook.js, report.js, combine.js. No SQL. Harness 151, M4073 on. **Next: the polish list of 16 Dec (R110 8A), its own small release, then PATGuard import.**

### V204 residuals (known, accepted)
- Classic can still leave a signature alone on a page, and splits "Polarity" in its heading: left byte for byte on purpose. The combined one splits it too.
- The end pages (photos, remedial actions) look the same in every look.
- Someone who switched certificates off before V204, with none made on that phone and numbers never used, comes back on Modern.
- A phone before V204 prints Classic whatever the business chose, and keeps the choice as it was.
- The Preview needs a signal the first time it is used on a device (PDF.js, as the certificate preview always has).
- At 320 px with Larger text the signature's Upload button runs 21 px off the page (older than V204; for the polish list).

### Next after V203
V203 = Shared testers (R109): testers.js, supabase/v203-testers.sql, harness 150, M4033–M4072. **Next: V204, certificate styles with a live sample preview.** Its own short round. Teams is complete with V203.

### V203 residuals (known, accepted)
- The CSV has no serial number column. The report preview's sample tester has none either.
- An open job whose tester is taken off the list keeps the details from when it was chosen, not a later calibration.
- The copy the Owner took and the engineer's own record are separate from then on: a change to one doesn't reach the other. The engineer's own is no longer warned about or offered on that business's jobs.
- An engineer with an unpaid business of their own beside the firm is counted as working purely for the firm (main business), so the Owner is shown their saved testers.
- Someone who had a tester and is moved to the Office, or leaves, has none; History names whoever moved them.
- No check in isolation-test.sql. No photo of a calibration certificate; no history of past calibrations but History's lines.
- Audit: brief it on _tester_gate, _testers_found (whose records it reads), tester_hold's `ago`, and cert_tester re-made.

### Next after V202
V202 = History (R108): history.js, supabase/v202-history.sql, harness 149, M4002–M4032. **Next: V203, shared testers and calibration dates.** Its own short round.

### V202 residuals (known, accepted)
- Photos added or taken off while a job is reopened aren't in the line about it.
- Quick Pick presets, fail reasons, Multi Pick and shared descriptions aren't in the history; nor are retest marks (they have their own, on the site's page) or adding a client or site.
- Before V202: corrections, the last certificate made in the cloud, deletes, requests, moves and people are carried in; renames, rules, settings and reopened jobs start from the day the SQL is run.
- A job reopened and locked again before the cloud heard is one line; one reopened on a phone that then never syncs is unknown.
- No export or email of it. No check in isolation-test.sql.
- Audit: brief it on history_session (runs on every job sync; its early return; the exception block), _history_gate, and that no function writes a line for a signed-in caller.

### Next after V201
V201 = Overview, New job and Job settings on a big screen (R107): session.js, render-review.js, render-core.js, render-settings.js, styles.css. No SQL, no new script or storage key. Harness 148 + M3986-M4001.
**Next: V202, history** (who changed what). Its own short round.

### V201 residuals (known, accepted)
- Overview, on its side, with a great deal about the job (every banner at once): that side scrolls by itself, and typing a certificate number there takes it back to its top.
- At 900 px wide with Larger text and readings on, the items table is a few pixels wider than its box and slides sideways.
- While New job is open the jobs list under it keeps the phone's width.
- The sheets opened from these pages are the size they were.

### V200.1 (24 Dec, no SQL)
A computer reopened the last unlocked job at every start (Peter: "i just want it to open to today"): Back never clears ACTIVE_KEY, and load() goes to it. office.js `officeOpenFresh`,
`officeOnComputer`; boot.js calls it before the first render. Harness 147 + M3978-M3985. Phones, tablets and Engineers still go back to the job. Today's Carry on is still for a job dated
today only: an older unlocked one is under My Testing.

### Next after V200
V200 = jobs that don't need a certificate (R106): clients.js (the rule), places.js, session.js, render-review.js, settings-actions.js, sync.js, office.js, people.js. One SQL file
(v200-no-certificate.sql — N1–N6), no new script or storage key. Harness 146 + M3944–M3977.
**Next: V201, Overview, New job and Job settings on tablets.** Its own short round.

### V200 residuals (known, accepted)
- An unlocked job on somebody else's phone can't be marked by the office until it is locked (it would clash with that phone's own copy). It isn't counted as waiting until then.
- A site's own answer isn't shown in the list of sites, only on its sheet; the client's is shown.
- No switch for a whole business (6B): a business that never makes certificates turns PDF reports off.
- The two-account isolation test has no V200 check; who may do what was proved in a real Postgres 16 instead.

### Next after V199
V199 = the phone's Jobs screen redrawn (R105): render-review.js, settings-actions.js, render-core.js, styles.css, icons.js. No SQL, no new script or storage key
(OFFICE_KEY gains `s`). Harness 145 + M3916-M3943.
**Next: V200, jobs that don't need a certificate** (R105 6A, locked 23 Dec): a "No certificates" tick on a client or site, "No certificate needed" on a single job; they leave
Needs certificate, the Jobs table's status and Today's count. One SQL file (today_counts, and where the ticks are kept). Then the phone's card can say "Needs certificate" (R105 5A).

### V199 residuals (known, accepted)
- A third tab holding the pages (mock-up C) is the way out if the row gets too full: five fit at 320 px, six would not with Larger text.
- "Has fails" on a phone is "With fails" in the office's table.
- Cloud Storage and Recently Deleted are a long scroll on a long list; Cloud Storage is also in Settings, Data.

### Next after V198
V198 = the People page (R104): people.js (new), business.js (the details cards), office.js, render-settings.js, render-core.js, render-review.js, settings-actions.js, assign.js, styles.css; page names in
capitals across the app. One SQL file (v198-people.sql — P1–P5), no storage key. Harness 144 + M3816–M3915.
**Next: V199, the phone's Cloud tab redesigned** (mock-ups first: Peter, 23 Dec, "a bit cluttered and needs rethinking"). Its own short round.

### V198 residuals (known, accepted)
- People has no clock: "Testing now" is as it was when the page was read (it says when). Today is the page that watches.
- "Last tested" looks at the twenty of a person's jobs the cloud heard about last: twenty old jobs corrected in a row would hide a newer one.
- A person's jobs are the ten newest; the rest are on the Jobs page. Taking one away by deleting doesn't bring the eleventh up until they are next opened.
- Paid seats in Settings say who only once the people have been read (People, or the Business page); until then the number alone.
- An Engineer who has never been given a name shows as "No name yet"; only they can add it.
- Retired with V195's page: M3455, M3627, M3651–M3653, M3657–M3660 (V198's own cover the same ground).

### Next after V197
V197 = which business a job is for (R103): business.js (the tag, colours, For buttons, same-site check, filter), session.js, render-core.js, render-review.js, drift.js, assign.js, styles.css.
No SQL, no new script; one storage key (BIZ_COLOUR_KEY, this device only). Harness 143 + M3735–M3815.
**Next: V198, a proper People page** (its own short round first): today's page is really the business's details; tap a person, see their jobs and work.

### V197 residuals (known, accepted)
- The testing screen doesn't name the business (R103 2B, Peter: it mustn't be affected). Raise it if a job is still done under the wrong one.
- Not marked: the asset history sheet, Jobs on this phone, Manage photos, Cloud storage, Certificates and the CSV import question.
- The same-site check knows only this device's jobs, the cloud list once it has been read, the last 30 days and Jobs for you.
- A job that left the phone before V197 has no tag until the cloud list has been read.
- Each device picks its own colours; the business can't set them for everyone.

### Next after V196
V196 = the testing screen on a big screen (R102): session.js (applyEntryFill), render-core.js (.en-* groups), render-settings.js, styles.css. No SQL, no new
script; one storage key (TABLET_KEY, this device only). Harness 142 + M3687–M3734.
**Next: V197, which business a job is for, shown wherever a job is** (Peter, 23 Dec: "you could work on the wrong one"). Its own short round first. Then V198 the People
page: tap a person, see their jobs and work; V199 the phone's Cloud tab redesigned; V200 Overview, New job and Job settings on tablets; then history, shared
testers, certificate styles with a live sample, PATGuard import, lifetime stats, tutorials.

### V196 residuals (known, accepted)
- On the smallest tablets on their side (960 x 600) Larger text scrolls a little; so does a saved fail with Multi Pick on, on some sizes.
- With fewer than nine item types the buttons stop growing at a limit, leaving room under them.
- The testing screen in the tutorials is still the phone's.
- Overview, New job and Job settings are still phone width: V200.
- The business can't set the layout for its engineers: each device picks its own.

### V195.1 (23 Dec, no SQL)
A banner or sheet already showing slid in again at every redraw (Peter: "very jittery update banners and popups"). render-core.js `overlaysCarryOn`; the
update banner also stays through a logged item. Harness 141 + M3676–M3686. Not covered: the tutorials' own jitter (their own release).

### Next after V195
V195 = the last of the office layout (R101 8A): office.js, business.js, places.js, rules.js, kit.js, render-settings.js, styles.css. No SQL, no new script,
no storage. Harness 140 + M3624–M3675.
**(Done, V196:) the testing screen on tablets.**
Then V197 history; V198 shared testers; V199 certificate styles; V200 PATGuard import; V201 lifetime stats.

### V195 residuals (known, accepted)
- "Last used PATGo" goes by when a device's sign-in was last refreshed, so it says the day, not the minute. The drawing had "2 min ago".
- It costs one small call for each person, once per visit (held 5 minutes).
- A job opened from Today is a pop-up in the middle, not a panel beside the page: Today's columns need the width.
- Words inside the ordinary Settings pages still say "phone" on a computer (Phone & Display, Backup, Sync); V199's polish list.
- The certificate tabs aren't offered for a business that isn't your main one: this device holds only the main one's settings (V170).
- Kit, descriptions and certificate pages keep their single column under the tabs.

### Next after V194
V194 = the office's other pages laid out wide (R101 8A): office.js (the dock, officeWide), assign.js, certs.js, render-review.js, retests.js (heading).
No SQL, no new script, no storage. Harness 139 + M3559–M3623.
**(Done, V195:) Business (People), Clients and sites, Rules and setup, Settings and the pop-ups laid out for a computer.**
Then V196 the testing screen on tablets (its own short round first); V197 history; V198 shared testers; V199 certificate styles; V200 PATGuard
import; V201 lifetime stats.

### V194 residuals (known, accepted)
- The headings of the new tables don't sort (as drawn); the Jobs table's do.
- A job opened from a certificate is a sheet over the page, so the certificate stays beside the table. Today's is still a sheet too: V195.
- That sheet's button still says "Open on this phone" on a computer: the pop-ups' wording is V195.
- Ticking jobs in Cloud storage (Select) uses the cards, as on Jobs.
- The number on the Recently deleted line counts every business's; the page shows the picked one's first.
- Changing business from the menu still goes to Jobs, not the page you were on (V192).

### Next after V193
V193 = the Today page (R101 4, 9B, 10A): today.js (new), the bar and More (office.js), jobsBanners (render-core.js), HOME_VIEWS (config.js); SQL
v193-today.sql (T1–T5). Harness 138 + M3497–M3558.
**(Done, V194:) Planned jobs, Certificates, Recently deleted, Cloud storage laid out wide.**
Then V195 Business, Settings, pop-ups; V196 the testing screen on tablets (its own short round first); V197 history; V198 shared testers; V199
certificate styles; V200 PATGuard import; V201 lifetime stats.

### V193 residuals (known, accepted)
- "Needs a certificate" on Today counts jobs locked in the last 30 days; the page it opens lists every one. Corrected ones: touched in the last 90 days.
- An item with no logged time (an import, or from before V61) never counts as today's.
- A job opened from Today is still the phone's sheet, not the panel beside a list: V195.
- Back on Settings and the pages under More goes to Jobs, not More.
- today_counts reads the business's last 90 days of jobs, every 5 minutes while the page is open: about 1 second for 1,500 big jobs (timed locally).
- No isolation-test lines for the two functions — proved by 25 scenario checks each way in the stand-in, as V190 and V191.
- A person with two jobs today has two lines.

### Next after V192
V192 = the office layout, part 1 (R101): office.js (new; side menu, Jobs table, the open job beside it); small gates elsewhere (MAP "office.js"). No SQL.
Harness 137 + M3432–M3496.
**(Done, V193:) the Today page (R101 4, 9B, 10A): a computer opens on it for whoever runs a business; Carry on at the top; "testing now" = heard from
within 1 HOUR; one SQL file; a Today button in the Cloud tab on a phone. With it: the Office-only person's phone (bottom bar Today / Jobs / Planned /
Retests / More), and that same bar on an upright tablet.** Model: Opus.
Then V194 Planned jobs, Certificates, Recently deleted, Cloud storage laid out wide; V195 Business, Settings, pop-ups; V196 the testing screen on
tablets (its own short round first); V197 history; V198 shared testers; V199 certificate styles; V200 PATGuard import; V201 lifetime stats.

### V192 residuals (known, accepted)
- The pages inside the menu (Planned jobs, Certificates, Clients, People, Settings) are the phone's, in a middle column with their Back arrow: V194, V195.
- Many "on this phone" wordings elsewhere (Settings, notices) still say phone on a computer: V195.
- A row isn't refreshed after a correction made in the open job until Refresh — as the cards were.
- A job sent before its business was recorded has no `org`, so it shows under whichever business of one is picked.
- The menu's pop-ups are still the phone's bottom sheets: V195.

### Next after V191
V191 = the planner on the phone (R100 1A–7A; "Regular customer" → "Repeat site"). No new script; retests.js and small gates elsewhere (MAP
"retests.js"); SQL v191-retest-phone.sql (G1–G6). Harness 136 + M3382–M3431.

### V191 residuals (known, accepted)
- Business → Rules' simpler mode still lists "Retest reminders": it hides nothing more now (engineers never see them signed in). Its line says so.
- An Engineer whose own business is put aside (V180) sees no reminders for their own older jobs either.
- `_retest_carry` runs on each `retest_list` and finds nothing once done; it reads the business's jobs, as retest_due does.
- A mark sent late carries the time it reached the cloud, not the time it was made.
- retest_mark and retest_page stay for V190 phones. A V190 phone's marks aren't checked against a newer one.
- "Stop reminding me" can't be undone; ticking the site as a Repeat site does the same job.
- No isolation-test lines for the new functions — proved by 34 scenario checks in the stand-in, as V190.
- Settings → Retest Reminders keeps its old title.

### Next after V190
V190 = the retest planner page (R97 18A–23A, R99 1A–7A). retests.js (new), assign.js (Plan a job filled in; the hook), settings-actions.js
and render-review.js (a past job looked at, look only), render-settings.js (the client / site sheets as a function), render-core.js, tidy.js
(Open Retests), dispatch.js, styles.css; SQL v190-retests.sql (F1–F6). Harness 135 + M3334–M3381.
**Next: V191 — the phone side of the planner (R99 1A): the Jobs list's retest banner and the Retest reminders screen become the planner
seen from the phone, its last copy kept for no signal, marks sent later; the phone's own reminders leave business jobs (R97 7A 9A).**
Then the office layout V192–V194. Short check against the code first: today's reminders are per-job (retestTrack / retestMonths in
the job doc, session.js retestStatus, render-review.js renderRetestReminders, render-core.js renderRetestBanner).

### V190 residuals (known, accepted)
- _retest_links (the site page's jobs) repeats retest_due's own matching (harness 135e compares the key line). One shared function
  would be tidier: a later SQL release could make retest_due use it.
- A mark belongs to the cycle it was made in (`due`); Booked / Not now / Declined lapse when a newer job moves the due month on —
  by design. Lost applies until taken off.
- The site page's "Change the client's contact" edits the client; everything else (rename, move, delete) stays on Settings → Clients.
- On a business's shared list, editing from the site page needs the list on the phone (Settings → Clients opened once); it says so.
- A sole trader's "Start a job here" fills New job's client and site; it doesn't carry a Booked date (New job has no planned date).
- No isolation-test lines for the four retest_* functions — proved by 23 scenario checks in the stand-in instead.

### Next after V189
V189 = every job linked to its site + "Tidy your sites" + the cloud's due list (R98 1A–6A). tidy.js (new), clients.js, places.js,
sync.js, backup.js, bugreport.js, render-settings.js, dispatch.js; SQL v189-site-links.sql (E1–E6). Harness 134 + M3292–M3333.
**Next: V190 — the retest planner page (R97 18A–23A; the mock-up), then the office layout V191–V193.** Short check against the code
first: the planner reads retest_due (V189) and adds marks (15A) in their own table — a new SQL file.

### V189 residuals (known, accepted)
- Two records on your own list that differ only in spacing aren't joined by themselves — Tidy offers them (25A is kept for new ones).
- An older PATGo that edits a merged record sends it back without its merged names — the deploy raises the cloud's minimum to V189.
- A team whose jobs have no place yet stays without a shared list until someone adds a client (as V176).
- Filling a team's list borrows the Owner's details only where the names match exactly (capitals and spacing aside).
- A phone holding a note for a site merged away meanwhile is told the site is no longer on the list (V176's words) — the note isn't moved.
- The due line counts every site; which are "Past customers" vs the main list is V190's page (R97 12A).
- No isolation-test lines for places_merge / places_apart / retest_due — proved by 50 scenario checks in the stand-in instead.

### Next after V188
V188 = contacts, Regular customer and the retest period on clients and sites (R97 10A 11A 12A 13A 26A 27A — the first of the
split; Peter: "proper business and client management"). clients.js, places.js, sync.js, backup.js, bugreport.js, render-settings.js,
dispatch.js; SQL v188-place-details.sql (D1–D6). Harness 133 + M3244–M3291, isolation 51a. Carries the V187 "Also here" fix.
**Next: V189 — link every job to its site record + "Tidy your sites" (25A) + the cloud's due list; then V190 the planner page.**
Its own short round first: what the due list reads for a business of one (the owner's records) vs a team (business_places).

### V188 residuals (known, accepted)
- On a business's list the contact, Regular and period need a signal (notes still don't). Said plainly when there's none.
- An older PATGo that edits a client sends it back without its contact — the deploy raises the cloud's minimum to V188 once both
  phones are updated (app_settings.min_version), so none is left syncing.
- Merging a moved site (Assign → Merge) keeps the standing site's details and fills only what it lacks — not covered by a test.
- A clash on the shared sheet shows theirs and asks you to change it again; it doesn't keep both (contacts aren't free text).
- A phone number isn't checked for being real — only digits, spaces and + ( ) - . (the cloud checks the same).

### Next after V187
V187 = teammates' jobs at the same site (R96: all defaults). also.js (new), rules.js, render-review.js, settings-actions.js, dispatch.js; SQL
v187-teammates-site.sql (V1–V7). Harness 132 + M3203–M3243, isolation 50a.
**Next: V188, the retest planner for the whole business.** A short round first (draft in PATGo_Teams_Plan.md).

### V187 residuals (known, accepted)
- Needs a signal. With none the box isn't shown; it doesn't say why.
- The job has to have reached the cloud once (its first sync) before the cloud can answer for its place; until then nothing shows and it asks
  again after a minute.
- "Same place" is the job's one line, Client — Site, capitals and spacing aside. A site typed differently ("Unit 4" / "Unit Four") isn't the same.
  The shared site list (V176) makes this rare in a team.
- The asset numbers come down in full (a few KB for a big job) so the phone can draw the runs and spot a clash. At most 30 jobs.
- A number on both is pointed out on the job's page only, not while logging (R96 5A: its own release if wanted).
- An Owner / Team leader opening one from Also here gets the pure look; to correct it they open it from the Cloud tab as before.

- Found by V187's touched-file sweep, pre-existing (survives on V186's code too): M3046 (V184, settings-actions.js — "your own list takes
  someone else's": 129b doesn't reach the `u === me` branch). A test-only fix of its own, not placed.

### Planned audits — add for V187
- V187 (teammates' jobs): brief the audit on _also_gate (member check before any job is read; "the same place" is that of a job the CALLER
  holds), _also_counts (the 30 days by the job's own date text), site_also_job applying the same test, and that no read rule was loosened.

### Next after V186
V186 = several engineers on one site (R95: 1A 2A; start from last time dropped, no Seen mark). assign.js, styles.css; no SQL. Harness 131 + M3178–M3201.
**Next: V187, engineers see teammates' jobs at the same site (R3, look-only).** A short round first (draft in PATGo_Teams_Plan.md).

### V186 residuals (known, accepted)
- A site group is found by client + site + day, so two separate visits planned for the same day at one site show as one group. Each job is still its own.
- Half saved, the saved ones can't be changed from the sheet (they're marked Saved); changing one is done from Planned jobs.
- Saved one call at a time, so a team of ten is ten calls (about 330 bytes each). Fine at this size; one batch call would want SQL.
- No "Seen" mark (Peter, R95 7B). Raise if wanted.

### Next after V185
V185 = the office gives out jobs (R94: 1A 2A 3B 4A 5B 6A 7A 8A). assign.js, SQL v185-give-out-jobs.sql. Harness 130 + M3088–M3170, isolation 49a.
**Next: V186, assigned jobs part 2 — what is left of it:** several engineers on one site (one job each, made together), and start from last
time (the last job's items, no results). Give it to someone else, take it back, and a leaver's jobs were built in V185. A short round first.

### V185 residuals (known, accepted)
- No alert until Stage 14. The engineer hears at PATGo's next start, return to the front, or 6 hours.
- The office can't see whether the engineer's phone has the job yet, nor that a phone on an older PATGo never shows it. (V186 round: no Seen mark, 7B.)
- Given to someone else while the first engineer was already working with no signal: both have a job for that site. Nothing is lost; the
  office deletes one, or combines them.
- Opened with nothing logged, it is on that phone only. The office still sees Not started.
- V185.2 (Peter, 20 Dec): a started one has a green Started badge and opens the look-only job; the others say Not started; Refresh on the page. M3171–M3177.
- Choosing a preset needs the business to share its presets (V177). One taken off since is ignored.
- Cancelled ones are kept in the cloud (who, when), for V190's history. Nothing shows them yet.
- Two accounts' worth of one id: an engineer whose job was swapped away keeps the old id; the new engineer's has a new one, so they never meet.
- Harness 25l (Delete all photos) failed once in five full runs: a fixed wait (`tick(20)`), like group 26's. The same test-only fix would do both.
- Audit brief: `assigned_started` (what can mark a row started), `assigned_let_go`, the new id on every change of person, `assign_save`'s retry.

### Next after V184
V184 = the Certificates page (R93: 1A–7A). certs.js, SQL v184-certificates-page.sql. Harness 129 + M3026–M3087, isolation 48a.
V185 followed (above).
**For later (5A, Peter 20 Dec — "add it on the list"):** type an asset number, find its certificate. The search has to run in the
database (an rpc that answers with the few jobs that match), never by downloading jobs to look inside them. Its own release.

### V184 residuals (known, accepted)
- Ordinary certificates are as fresh as the Cloud tab's list (Refresh reads it again); this phone's own jobs are always current.
- A job deleted from the cloud takes its ordinary certificate off the page. It's back if the job is put back.
- A certificate number given before V100 with no "made" time is listed without one.
- "Locked after this was made" can show for a certificate made before its job was locked, even if nothing changed.
- Only the newest 1,000 combined certificates are listed, and it says so.
- Without the V184 SQL, an older combined certificate made again takes its jobs back, as in V183.
- ⚠ Re-running v183-combined-certificates.sql puts the older combine_save back: run v184-certificates-page.sql again after.
- Harness group 26 (photos down) fails about 1 full run in 5, a different letter each time (26a, 26c, 26d, 26f): V183's code does the
  same. Its tests wait a fixed moment (`tick(30)`) instead of for the result. A test-only fix of its own; run it again meanwhile.
- Audit brief: certs_combined (role before anything is read); combine_save's "newer" rule; `on` in its answer.

### Next after V183
V183 = the combined certificate (R92). combine.js, SQL v183-combined-certificates.sql. Harness 128 + M2965–M3025, isolation 47a.
V184 followed (above).

### V183 residuals (known, accepted)
- Closed without Download or Share, the jobs say "not sent yet" and the number stays theirs for next time.
- It prints each job as the cloud has it: changes a phone hasn't sent yet aren't on it.
- A job unlocked and locked again counts as changed, even if nothing was. A phone with its clock far out could get this wrong.
- Made again, it uses the business's settings as they are now, as an ordinary certificate does.
- A job on an older combined certificate and a newer one names only the newer. The older is found on V184's page.
- Testing time (off to start) isn't printed on a combined one.
- Two different items with no asset number can't be told apart in the list; each engineer's are named at the top.
- A phone before V183 shows none of it, and nothing there is wrong: it keeps what the cloud wrote on the job.
- Audit brief: combine_save (role first; the row locks; the number under cert_settings' lock), combine_made's `at`.

### V182.1 (hotfix) — an engineer deletes in a team
F1 A, F2 A (Peter, 19 Dec). SQL v182-1-engineer-deletes.sql. Harness 127 + M2932–M2964. Closes V113's "a refused cloud delete".
Residuals (accepted):
- A phone still on V182 or older: a photo on an open job and an empty job now go; a job with items, or a photo on a locked
  job, still holds that phone up until it updates.
- When a photo was taken off is the phone's word (photos_drop's `at`), as the lock's own time is.
- A delete settled after the event ('asked') carries no reason, and the toast can't name the job.
- The Cloud tab's Select → Delete still tells an Engineer only the owner can; the job itself, opened, offers the Ask.
V183, the combined certificate (R92), followed (above).

### Next after V182
V182 = certificates signed by the engineer who tested (R91: 1A 2B 3A 4A 5B 6A 7B). sign.js, SQL v182-signatures.sql. Harness 126 +
M2855–M2931. **Business setup (O15) is complete with it.** Next is Peter's pick: the rest of Teams v1 (R3 teammates' same-site
jobs, R4 the combined certificate, a refused cloud delete on an Engineer's phone) or Teams v2. Either needs a round: Opus.

### V182 residuals (known, accepted)
- Without the engineer's, the business's signature prints above the engineer's name (2B), and an engineer's own prints under
  whatever name was typed on the job (5B). Peter chose both after being told.
- A certificate corrected by the office after signing says nothing about it (7B); the app still marks it as corrected.
- A phone that hasn't heard the switch go on (start, return, every 6 hours) locks unsigned: the Overview says so; lock again.
- A V181 phone locks unsigned; unlocking and locking a signed job there leaves the older copy in it. A V181 Owner's phone
  applying a template switches it off. Raise the minimum once V182 is live.
- The Owner can read an engineer's saved signature through the cloud (as every settings row, V113); nobody can change it.
- An upload is kept as dark ink only: a blue signature prints black. A photo with a heavy shadow across it may not be read.
- Audit brief: signFreeze's three callers, signatureForCert (locked only), patgo_job_ok, business_signing (ids only).

### Next after V181
V181 = the simpler engineer mode (R90: 1A 2 4B 5A 7A, a–m). simple.js, SQL v181-simpler-mode.sql. Harness 125 + M2798–M2854.
V182 followed (above).

### V181 residuals (known, accepted)
- It hides, it doesn't forbid: an engineer on a phone before V181 sees everything, and the cloud refuses nothing for it.
- An engineer can still delete every item in a job and then the empty job (deleting an item is never hidden).
- Remove from this phone goes with the bin on a job with items; Jobs on This Phone (Settings → Data) still has it, and finished
  jobs still drift to the cloud by themselves.
- Hiding the Quick Pick Items page takes the Smart Quick Pick switch on it too: it stays as that person left it.
- Retests hidden on the whole phone hide the chase on the person's own old jobs too; they come back with the pages.
- Glossary and tutorials still describe what may be hidden.

### Next after V180
V180 = the paid seat rule (R90: 8C 9A 10A 11A). No new script; SQL v180-paid-seat.sql. Harness 124 + M2751–M2796.
V181 followed (above): the simpler engineer mode.

### V180.1 (18 Dec) — database only
Someone whose own plan ended over 14 days ago couldn't leave a business or be removed (since V163: their settings move back to
their own business and plan_guard refused it). Found by a sandbox run of V180's checklist. Fixed inside v180-paid-seat.sql (run it
again; T7) and schema.sql; isolation 43d; M2797.

### V180 residuals (known, accepted)
- The cloud tells a new job from an old one by its date (a job carries no "made at"): one back-dated on purpose gets through.
- A job made for the person's own business on a phone that hadn't heard for more than a day is refused, and that business's other
  jobs wait with it (the firm's carry on). Job settings → Change… moves it to the firm, or subscribing sends it.
- A V179 phone still offers "For"; a new job picked for their own there is refused after a day. Raise the minimum once V180 is live.
- An Owner can approve moving a firm's job out to an engineer's own business that's put aside (asked from an older phone).
- A few sole traders sharing one business at £6 + £3 each isn't stopped (Peter told, 17 Dec; left alone).
- ~~businessReportsHidden still looks at every business, the one put aside too~~ — V181 (b) hides the button instead.
- ⚠ Supabase dashboard: editing an engineer's row in `profiles` (plan) changes their MAIN business's plan (V113) — now the firm's.
  Give someone a free plan on their own row in `organisations`.

### Next after V179
V179 = the business's rules (R89: 1A 2A 3A 4A 5A 6A 7A 8A). rules.js, SQL v179-business-rules.sql. Harness 123 + M2674–M2750.
V180 followed (above): the simpler engineer mode's round put the paid seat rule first.

### V179 residuals (known, accepted)
- A photo deleted later doesn't bring the mark back; only a save does.
- The look-only job knows which item has which photo only once Show photos is tapped; until then the mark from when the fail
  was logged stands (a photo added since still reads as missing there).
- A copied fail (Copy last, Log again) isn't asked for its photo: it's marked.
- The Cloud tab's list doesn't count what's missing; the opened job does.
- An older phone (V178 or before) asks for nothing and marks nothing; editing a marked item there leaves its old mark.
- Audit brief: rules never reach the database's own checks (by design, 1A); `rules_save`'s rev + lock; `miss` is read through a
  fixed set of letters only.

### Next after V178
V178 = the shared descriptions list + likely typos (R88: 1C 3A 4A 8A, 9 no approval; 16 Dec: "use both lists" — the
business's first, then the person's own). words.js, SQL v178-shared-descriptions.sql. Harness 122 + M2605–M2673.
V179 followed (above).

### V178 residuals (known, accepted)
- An older phone (V177 or before) goes on adding new words to the person's own list until it updates.
- "It's right" is remembered per phone, not synced; a change of account or a Reset forgets it.
- The typo finder knows English PAT words only; a slip that is itself a real word (Lead / Lede apart) isn't seen.
- Two unknown words nearly alike: which is the odd one is judged from this phone's jobs only.
- Others see a new word when their phone next reads the business (start, return, every 6 hours), not at once.
- A word refused for good (the list full or no longer shared) is let go without a word; the item is logged regardless.

### Next after V177
V177 = business setup part 1 (R88, 16 Dec: 0A 1C 2A 3A 4A 5A 6B 7B 8A): shared presets, fail reasons, multi-picks.
V178 followed (below).

### V177 residuals (known, accepted)
- An older phone (V176 or before) goes on using the person's own lists on the business's jobs until it updates.
- A preset switched to is remembered per phone, not synced (5A).
- Smart Quick Pick's learned items are the person's own (6B), so two engineers' rows can differ at the same place.
- "Use theirs instead" closes the sheet on their version; what was typed is let go (it was asked for).

### Next after V172
V172 = Recently deleted + the Owner deletes a business's job (R83, 19 Nov: "1A 2C 3B 4A 5A 6A+B 7A", then
"0 defaults, 8A 9B 10A 11A 12 both"; built in Opus). SQL: supabase/v172-recently-deleted.sql (job_bin,
bin_settings, bin_job / bin_list / bin_restore / bin_forget, bin_catch / bin_catch_photo, the binned-files
policy, bin_purge hourly, bin_files_due / _done for the Edge Function; K1–K6; isolation 37a–37c);
supabase/functions/bin-files/index.js (NEW). sync.js (the pull's binned marker; syncCloudDelete → bin_job;
syncBinJob / List / Restore / Forget), settings-actions.js (the look's Delete; Recently deleted at the end),
render-review.js, render-core.js, dispatch.js, styles.css. Harness 114 + M2305–M2350; 44 / 45 re-aimed.
**Next — V173: a Team leader's or the Office's delete as a request the Owner approves or refuses** (R83 O-b:
the job stays, marked "Delete requested by …", the Owner sees it like a move request, refused → the asker
told; the database's can_wipe for others' jobs tightened to match — today bin_job already refuses them).
Then V174 jobs drift to the cloud (own short round: the age, the pace, a switch, the words — R74: the phone
tab then takes the Cloud tab's design), the fourth audit, V175 its fixes.

### Next after V173
V173 = delete requests (R84, 21 Nov: "1A 2A 3A 4A 5A 6A 7A 8A"; built in Opus). SQL:
supabase/v173-delete-requests.sql (job_delete_requests; ask / cancel / refuse / delete_requests / told; the drop
trigger; bin_job re-made; L1–L6; isolation 38a–38c + the whole-run seat clean-up). business.js (section at the
end), settings-actions.js, render-review.js, render-core.js, render-help.js, dispatch.js, config.js, styles.css.
Harness 115 + M2351–M2386; 111f / 114d / 114h / 114j moved on.
**Next — V174: jobs drift to the cloud** (own short round first: the age, the pace, a switch, the words — R74:
the phone tab then takes the Cloud tab's design). Then the fourth audit, V175 its fixes.

### Next after V174
V174 = jobs drift to the cloud (R85, 13 Dec: "1A 2A 3B 4A 5A 6A 7A 8B", "9A 10A 11B"; built in Opus). No SQL.
drift.js (NEW, optional), config.js, sync.js, session.js, settings-actions.js, render-core.js, render-settings.js,
render-help.js, dispatch.js, reset.js, storage.js, styles.css, index.html, sw.js. Harness 116 + M2387–M2425;
25 / 28 boot with drift off; 112g / 115j moved on; M2386 retired (V173's What's new rolled).
**Next — V175: the phone tab takes the Cloud tab's design** (R74; own round first). The fourth audit is parked
until Peter renews GPT (R85 8B).

### Next after V175
V175 = the phone's Jobs list takes the Cloud tab's design (R86, 13 Dec: "1 B 2 C 3 A 4 A 5 A 6 A"; built in
Sonnet 5.5). No SQL, no new file. render-core.js, settings-actions.js, dispatch.js, styles.css, render-help.js,
config.js, sw.js. Harness 117 + M2426–M2457; 75d / 114j / 116j moved on; M66 / M82 / M846 / M1221 / M1222 / M1238 /
M1277 / M1803 re-aimed.
**Next:** the fourth GPT audit is PARKED until Peter renews GPT (O20) — not scheduled. Otherwise: shared client
and site lists per business (O13 — done, V176) with business setup (O15 — part 1 done, V177), teammates' same-site jobs (R3), the combined
certificate (R4), then Teams v2.

### V175 residuals (known, accepted)
- A month can come twice on a date sort (v13 keeps unfinished jobs above locked ones); the second says "locked".
- The "Last 30 days — in the cloud" group is not in the months (R86 4A): the filters can't sort a summary, which
  has no export status.
- Searching this phone does not search the drift summaries (R86 5A): the link goes to the Cloud tab.
- (Closed by V175.2) A client-only job hid its client on the phone while the Cloud tab showed it: now shown everywhere.
- V175.2: a job with no client saved has no name on line 2 — none is made up (add it in Job settings → Client).

### V174 residuals (known, accepted)
- The offline guard at the top of driftAfterSync is a second guard: syncVerifyJobs already answers null with
  no signal, and no Map means nothing drifts — no mutation of its own (as V173's M2379).
- A job that drifted more than 30 days after its date isn't summarised (it would never show) — it is on the
  Cloud tab like any old job.
- The group's summary is as the job was when it drifted; a correction made in the cloud since shows when the
  job is opened (the look reads the cloud).
- A phone that never syncs after V174 (signed out) keeps everything — as before.

### V173 residuals (known, accepted)
- A request on a job that later moves back into the business stays closed (dropped) — ask again.
- The asker sees a refusal for 30 days (then it drops off their look); the trail is kept for good.
- The Owner approving from the Business page sees the request's figures as read with the list (items,
  photos, certificate); the delete itself re-checks the job (gone / moved → said, nothing deleted).
- The 90 seat lines left in the TEST project by earlier isolation runs need the one-off clean-up in the V173
  deploy steps (the test no longer adds any).

### V172 residuals (known, accepted)
- A phone's own Delete job (9B) still deletes from the cloud at once — not via Recently deleted. Could follow.
- Restore brings a job back onto its engineer's phone only if it belongs there (the V93 window — recent, or
  a retest due); an older one stays in the cloud, as any cloud job. The toast says "if it's a recent job".
- A phone on V171 or older that had the job: an unchanged copy goes as before; a changed copy asks
  "deleted on another phone" (it can't tell a binned marker); after a restore it asks "deleted here". The
  minimum-version setting (V151) can move people on.
- A V171 (or older) phone's Cloud-tab delete still sends the old permanent update on the V172 database — it
  can't be told from a phone's own Delete job (9B). Update phones (raise the minimum once V172 is live).
- An engineer who deleted the job on their own phone while it was in Recently deleted: the Owner can still
  put it back (the Owner decides).
- The photo files of a job gone for good wait until bin_settings.files_url is set and bin-files deployed —
  until then they are counted (files_left) and nothing is lost or exposed (only the bin's own rules reach them).
- PGlite stand-in: isolation 23c / 27a / 27b fail there on V171's schema too (the join flow needs the hosted
  auth) — not V172.

### Next after V171
V171 = Office makes the certificate from the cloud; Finish & lock; the office's chips (R82, 19 Nov:
"1A 2A 3A 4A 5A 6B 7B", then "8 A B C"; built in Opus). SQL: supabase/v171-office-certs.sql (cert_stamp;
G1–G5; isolation 36a–36c). report.js (V171 section: produceCloudReport, _reportCloud, _reportCloudMade,
_reportCloudPhotoRecords), sync.js (syncCertStamp; certMade in the diff's SKIP), business.js
(businessCertModeOrg, businessCertHidden, businessReportsHidden, businessTeamEngineer), session.js
(lockJobFinishAsk / lockJobFinish, the two reminders), settings-actions.js (cloudLookCert, cloudLockFilter),
render-review.js (the button, the Overview card / line, the chips), render-settings.js, render-core.js,
dispatch.js, config.js (UNLOCKED_TEAM_DEFAULT), styles.css. Harness 112 + M2247–M2296.
**Next — the fourth GPT audit; V172 its fixes.** Then (after V172): shared client / site lists (O13) with
business setup (O15 — where the per-engineer signature, R82 3C, belongs), the combined certificate (R4),
teammates' same-site jobs (R3), a team-jobs delete (R76 4A).

### V171 residuals (known, accepted)
- The signature is the business's (3A) — one signature on every certificate, whoever tested. A per-engineer
  signature copied at lock (3C) goes with business setup (O15).
- (V171.1 fixed: a job locked before V170 held only in the cloud now gets its tester copy from the cloud —
  cert_tester.) An engineer with no instrument saved to the cloud at all: "Ask them to add it". With two or
  more saved and none in use, the cloud doesn't guess — the same message.
- Two people making the same job's certificate at the same moment: both print the job's one number (the
  cloud's answer wins); the second's take is an unused number (a gap in the series, never a repeat).
- A number taken from the cloud when the write onto the job then fails (no signal mid-way, unlocked since)
  is unused — a gap, never a repeat.
- "Made" failing after Download / Share (no signal): said in a toast; the job shows its number but not
  "made" until the certificate is made again.
- The forced unlocked reminder can still be hidden for the day with its × (as every reminder).
- "Not locked yet" reads the cloud: a job locked on site with no signal shows there until that phone syncs
  (the chip says so).
- The office's own readings switch no longer decides a cloud certificate's readings; on the office's OWN
  jobs (made on its phone) it still does, as before.

### Next after V170
V170 = the business's certificate (R81, 18 Nov: "0B 1A 2B 3 4A 5C 6A", then "7 … 8A"; built in Opus).
SQL: supabase/v170-certificates.sql (cert_settings, _cert_row, business_cert, cert_settings_save,
cert_take, cert_seen; F1–F5; isolation 35a–35c). business.js (V170 section: businessCertMode / Fetch /
Take / Read / NoteSave / ReadOnly, CERT_BIZ_KEY), report.js (reportRs, _reportRsUse, certNoFormat, the
gate and cloud number in produceReport, the chips), instruments.js (testerFreeze, testerFreezeLocked,
instrumentForSession), session.js / business.js (the three lock sites), storage.js (_sessionSig,
saveReportSettings hook, STORE_JSON), boot.js, render-settings.js, config.js, reset.js, sync.js (SKIP).
Harness 111 + M2212–M2246.
**Next — V171:** Office (and Owner / Team leader) make the certificate for a job held only in the
cloud — from the business view's look-only job: built from the cloud copy (items, photos from the cloud,
the job's frozen tester), the number from cert_take, and the number and reportAt written back onto the
engineer's job (a definer function like V167's correct_job; the engineer's phone takes it at next sync).
Decide at its round: whose signature prints when Office makes it (V170 keeps the signature with the
business's settings — 1A); whether the Engineer's produce button hides in a team (V170: it explains).
Then the fourth GPT audit; V172 its fixes.

### V170 residuals (known, accepted)
- Until V171, in a team only the Owner / a Team leader can certify — and only jobs on their own phone.
  Accepted (R81 7): no live team business except Peter's own.
- The signature is part of the business's settings (1A) — the same signature on every certificate.
- Whether a business is "of one" comes from the phone's business list (re-read at app start, every
  return to the front, the Business page). A phone that hasn't seen someone join keeps numbering
  offline until its next read; cert_seen then moves the business's counter past what it issued, so
  numbers never repeat — but the joiner's first cloud number may come from a counter that was moved
  only after that read.
- An Engineer's own synced report-settings row (from their other phone) can briefly put their old
  settings back on a phone until the next business read; certificates aren't made by Engineers (5C).
- Export everything rebuilds certificates from the phone's settings (for a team member, the copy of
  the business's — as of the last read).
- The manual certificate-number box on Job settings still lets anyone type a number on their own job.
- A solo Owner's certificate also re-sends the settings with the counter tell (the stamp saves the
  settings) — one small write; nothing else sees it.
- cert_seen only moves forward: a solo Owner who types a LOWER next number keeps it on the phone,
  but the business's counter stays at the higher one if people join.
- PGlite proof: the V170 functions against the real organisations / memberships / records tables
  and my_role / org_size, not the whole schema; isolation 35a–35c is the hosted check.

### Next after V169
V169 = seat billing (R65 7C; round 14 Nov 1A–4A; round 18 Nov R80 "1 A 2 A 3 A 4 B 5 A"; built in Opus).
SQL: supabase/v169-seats.sql (seat_changes + trigger seat_note, billing_seats_due / _record / _told /
_result, billing_context + seats, business_seats, seats_seen, billing_settings.seats_url + cron
patgo-seats → seats_nudge (pg_net); E1–E7; isolation 34a–34c). Server: supabase/functions/_shared/billing.js
(seatPlan, seatProration, seatsRun / makeSeats, switchRefusal / switchParams / makeSwitch, seatEmail,
sendEmail; checkout's seat line; the webhook records the seat count) + billing-seats/ and billing-switch/
(new). App: business.js (V169 section), plan.js (billingSeats, billingPriceWords, billingSwitchStart /
billingSwitch), render-help.js (switch buttons), render-core.js (seat line), dispatch.js, config.js
(PLAN_PENCE), styles.css. Harness 109 + M2153–M2197.
**Locked 18 Nov (R80):** 1A the database writes every change; the server puts Stripe right at once and the
database asks every 10 minutes while anything is owed · 2A yearly: the part-year charged that day ("if they
join in month 10 it's pro rata for the 2 months"), credit on leaving · 3A monthly ↔ yearly inside PATGo
("so people can change and don't feel locked in") · 4B the Owner emailed about every change ("it's a money
thing") + the Jobs line for someone else's · 5A founders = a Stripe discount code (nothing built).
Claude's calls: an invite costs nothing until joined; comped never touches Stripe; existing subscriptions get
the seat line the first time they have a paid seat; a failed payment as before; the trial (not subscribed):
changes recorded "no bill", no email; the Owner's own changes are emailed too but make no Jobs line;
Stripe's billing page: plan changes OFF (deploy step) — it can't move two lines together.
**Next — V170:** the certificate per business (numbering, branding, Office makes it — R77 8A; who may make
certificates; a frozen copy of the tester's details at lock). Its own spec round (Opus). Then the fourth GPT
audit, V171 its fixes.

### V169 residuals (known, accepted)
- V169.1: coming back to PATGo while the Stripe window is still open (after 3 s) ends the wait; a payment
  finished afterwards still lands (webhook) but the "Payment done — thank you" line isn't shown that time.
- V169.1: Resend refused the test project's first seat email — "This API key is not authorized to send emails
  from patgo.co.uk" (the key's domain). Put right in Resend / EMAIL_FROM; the waiting email then goes.
- The seat price lives in three places that must agree: Stripe's two seat prices, config.js PLAN_PENCE and
  billing.js PENCE (109d pins the last two equal). Changing a price = all three.
- The Jobs line (4B) shows changes someone else made since Got it, within 30 days and the newest 20; an older
  one is on the email only.
- An untold change over 7 days old is never emailed (past news) — the count is still put right.
- The email's "about" amounts are not shown: Stripe computes the exact part-month / part-year (its receipt
  says it). The email says how it's charged, not the pence.
- billing-seats takes no orders and has no sign-in check (Verify JWT off): anyone calling it only makes it
  re-read what's owed. Each call costs one database read when nothing is owed.
- seats_url is set by hand once per project (billing_settings) — blank = only the phone's nudge works.
- Switching while past_due or set to end is refused (turn it back on / update the card first).
- A business whose Owner isn't the main business's owner pays through its own main business (V142 rule —
  unchanged); the Business page shows its seats regardless.
- The PGlite proof stands in for pg_cron / pg_net (a recorded call, not a real request); the hosted project's
  pg_net is Peter's step 3 check (the cron row) and the live test.

### Next after V168
V168 = each business on its own plan (Peter 11 Nov; round 14 Nov 0B 5A 6A; built in Opus) + the
second audit's finding 5. SQL: supabase/v168-business-plans.sql (my_business_plans, can_upload_file and
the two photo-file rules; D1–D5; isolation 33a–33c, 19e now the file of a photo row). plan.js
(`planStatusFor`, `planLockedFor`, `planGate(job)`, `planShowLockedFor`, `planNagBusiness`,
`_planMaybePromptFor`, `planJobLineHTML`), business.js (`businessPlansApply/Read`, p/te/la,
`businessLockedForNew`, `businessNewJobTarget`, the greyed For:), sync.js (refusals per business —
`_syncPlanRefusedKeys`, `_syncSkip`, one business per batch, photos per job's business,
`syncPlanRefusedFor`), the 13 gate sites, render-review.js (the job's line), styles.css.
Harness 108 + M2113–M2152.
**Locked at the round (14 Nov):** 0B — seat billing is its own release, V169: 1A part-month charged on
the next bill (credit when someone leaves); 2A a seat costs from joining / being made Engineer or Team
leader (Office frees it); 3A anyone allowed to invite may add a seat — the invite sheet says "+£3 a
month", the Owner sees the count and total on the Business page; 4A any number free in the trial, the
count at the day of subscribing. Then V170 the certificate per business (was V169 — below), the fourth
GPT audit after V170, V171 its fixes. 7B: Stage 15 (tablet / laptop) after Teams v2, before launch;
every Office screen still checked at desktop width meanwhile.
**Founders (Peter, 14 Nov — for the V169 round):** "comped" (free, unlimited seats) is Peter's own
only. Every other founder pays a small fee with a discounted seat fee too — a Stripe discount on the
subscription (base and seat prices together) or founder prices; ask at V169.
**Next — V169:** seat billing (above) — its own spec round (Opus: billing / database rules / Stripe).

### Next after V167
V167 = Office corrections (O12; round 1A 2C 3A 4A 5A 6A 7A 8A, 14 Nov; built in Opus). SQL:
supabase/v167-corrections.sql (correct_job; C1–C5; isolation 32a–32c). settings-actions.js (`cloudFix*`,
`cloudLookFixState`, `_cloudLookRead`), sync.js (`syncCorrectJob`, `_syncRedo`, the list's rep / cor picks),
render-review.js (the sheet, the trail, the Overview card), session.js (`jobCorrectedSinceCertificate`,
status 'corrected'), render-core.js (badge), dispatch.js, styles.css. Harness 106 + M2079–M2104.
**Next — V168:** (done — see Next after V168.) Then V170 (was V169)
certificate numbering per business — now also: Office makes the certificate (Peter, 14 Nov: in a firm
with several engineers the office does the paperwork), who may make certificates (a role rule), and a
frozen copy of the tester's details taken when the job is locked (today a job points at the engineer's
tester, so a recalibration since would print the new date). The fourth GPT audit after V169, V170 its fixes.
After V170: O13 shared lists, the combined certificate, same-site view, a team-jobs delete — and O15
(new, Peter 14 Nov): business setup — what a business presets and locks for its engineers (shared item
types / presets / clients, required fields, a simpler engineer mode). Settle with O13.
Peter (14 Nov): Office works on a computer as much as a phone — every Office screen must work well at
desktop width. The tablet / laptop layout (Stage 15) may need to come before launch — raise at V168.

V167.1 (hotfix, 14 Nov — Peter's live test: "I can correct someone else's job but not my own that exists in the
cloud"; 1A 2A 3A 4A): your own locked job too — Your jobs and the business view; Owner / Team leader / Office of
the job's business (solo owners included); also on this phone (a sync is started). supabase/v167-corrections.sql
amended (run again — no own refusal; C3); sync.js (`syncCloudJob` → org), settings-actions.js (`cloudFixOwnOk`,
`cloudLookFixOrg`, own toasts), render-review.js (intro), sw.js pat-v167-1. Harness 107 + M2105–M2112; M2080,
M2099 re-aimed; 50d (one more org_id read).

### V168 residuals (known, accepted)
- A NEW photo file (no photo row yet) is let in while ANY of the person's businesses may upload —
  the file goes up before its row (v89 order). Its ROW is still refused by its own business
  (plan_guard), so the photo never joins a locked business's job; the phone sends no file for a
  business already refused. The rare orphan file is overwritten on the retry after renewal.
- can_upload_file's "nobody signed in" branch is belt-and-braces: with nobody signed in no
  membership matches either (the broken-copy run found it equivalent) — kept for readability.
- A delete of a job no longer on the phone is '?' (its business isn't known here): refused, it waits
  until the next plan read that lets the account work, then is tried again.
- The per-business lock is for someone in two or more businesses. One business goes by the account
  record exactly as before (a payment updates it first, so a lone business never waits on a second read).
- billingRead's business-plans read (a payment lifting one business's lock at once) is not driven by a
  harness test of its own — planRefresh's is (108d); both call the same businessPlansRead.
- An Owner whose own business isn't main renews by making it main first (the Subscription page and
  Stripe look after the MAIN business — V142). Seat billing (V169) can revisit.
- Not checked per mutation that each V168 mutation fails ONLY group 108 (the hint path runs 108 first);
  the full sweep on the Mac is the check.

### V167 residuals (known, accepted)
- V167.1: correcting your own job that is also on another of your phones with unsent changes there asks
  "both changed" on that phone, as for a teammate's.
- An engineer who unlocked the job on their phone and changed it before their phone synced is asked
  "both changed" (V81); "keep this phone's" would send their copy over the correction — the trail is lost
  with it. Rare (3A: corrections are for locked jobs); a held card that names the correction is a later fix.
- The certificate PDF doesn't mention corrections (V169 decides what a business's certificate says).
- A business's Biggest jobs (Cloud Storage) doesn't show the make-again tag; the look does.
- Not proved here: a real phone / a real computer browser; the hosted project (deploy steps).

### Next after V166 (done — V167 took Office corrections)
V166 = how much is stored — the Cloud tab's line and a business's Cloud Storage (round 1A 2A 3A 4A 5A 6A,
14 Nov, all defaults; built in Opus). SQL: supabase/v166-storage.sql (K1–K4; isolation 31a–31c). sync.js
(`syncMyStorage`, `syncBusinessStorage`), settings-actions.js (the line `_cloudLineLoad` / `cloudStorageLine`,
`cs.org`, `_cloudStoreBizModel`, `cloudStoreLook`, `_cloudLookStart`), render-review.js (the line,
`renderCloudStorageBusiness`), render-settings.js, dispatch.js, styles.css. Harness 105 + M2061–M2078.
**Next — V167:** Office corrections (O12) — its own spec round (Opus). Then V168 seat billing + per-business
lock (finding 5), V169 certificate numbering per business; the fourth GPT audit after V169, V170 its fixes.
After V170 (R76 4A): a team-jobs delete from a business's Biggest jobs (Owner / Team leader / Office).

### V166 residuals (known, accepted)
- The line is as fresh as the last list read (⟳ or a new pick); a delete from Cloud Storage's own page
  updates it through the page's re-read; Bring onto this phone doesn't change cloud figures.
- A business's page shows the ten biggest jobs (CLOUD_STORAGE_TOP; the function allows up to 50).
- A person with photos but no live jobs in the business (photos of a deleted job) still has a line —
  they take space. A leaver whose jobs carry no engineer name is "Someone · left".
- Your own page is still the V108 read (paged lists); the line's own read is one rpc. They agree except
  when the page is capped (20,000 jobs) — then the line keeps its own figures.
- Not proved here: a real phone; the hosted project (deploy steps). Headless Chrome at 390 px stands in.

### Next after V165 (done — V166 took the storage review)
V165 = a business holding someone else's jobs (the V164 gap from Peter's live test) + photos inside the
look-only job (round 1A 2A 3A, 14 Nov; built in Fable). SQL: supabase/v165-business-jobs.sql (J1–J3).
business.js (`oj`, businessOthersRead/Apply), settings-actions.js (picker rule, `cloudLook*Photo*`, delete
review), sync.js (`syncCloudJobPhotos`, `syncCloudLookPhoto`), render-review.js, styles.css. Harness 104 +
M2040–M2060.
**Next — V166 (3A):** the storage line / photo storage review in the Cloud tab (its own spec round).
Then V167 Office corrections (O12), V168 seat billing + per-business lock (finding 5), V169 certificate
numbering per business. Shared client / site lists (O13) move after V170 with the combined certificate (R4)
and teammates' same-site view (R3) (Claude, 14 Nov — the window can't hold them).
Offered to Peter (14 Nov): a full Fable audit of the whole app once V165 is live — his call.

### V165 residuals (known, accepted)
- At most 200 photos per job in the look (SYNC_LOOK_PHOTOS_MAX); previews one at a time.
- The "others' jobs" answer is as fresh as the last business read (every start / return to the front).
- A look sheet left open when the phone is signed out from another device keeps what it shows until closed.
- Fable's check of V164 (14 Nov): the member-count gap (fixed here); the delete review naming a job now on
  the phone (fixed here); the old-phone rule was first reported missing on the business read — it is NOT
  missing (every on-request read goes through syncDataClient, which stops a phone below the minimum).

### Next after V164 (done — V165 took the gap and photos)
V164 = the one Cloud tab and the business view (Teams v1; round 1A 2A 3A 4A 5A, 14 Nov). settings-actions.js
(scope, `cloudScopeChoices`, model, look-only `cloudLook*`), render-review.js (picker, chips, rows, look
sheet), sync.js (`syncBusinessList` — rule 45's one exception — and `syncCloudJob`), dispatch.js,
tour.js (practice cloud lists the phone's three), styles.css, icons.js (eye). No SQL. Harness 103 +
M2019–M2039; 48a's one exception; 30f/30g/28g/46a/50d/75d follow 2A. M464 retired.
**Next — V165 (5A, Peter 14 Nov):** inside the look-only job — photos opened on tap (the cloud's photo
files, read by the job's business — V113 7A), and the storage line / photo storage review in the Cloud
tab. Peter: keep the phone tab's layout in step once jobs drift to the cloud on their own (one design).
Model: Peter has Fable usage to spend — offered after V164 (see the handoff).
Then (V166–V169): Office corrections (O12), seat billing + per-business lock (with the second audit's
finding 5), certificate numbering per business, shared client / site lists (O13). The combined
certificate (R4) and teammates' same-site view (R3) move after V170 (Claude, 14 Nov — the window can't
hold them; the business view took "seeing teammates' jobs" forward).

### V164 residuals (known, accepted)
- The business list is read whole (paged) on each pick and ⟳ — at most SYNC_CLOUD_MAX jobs; a very
  large business would want server-side search. Fine for teams of this size.
- A leaver's name is the job's own engineer field (business_people lists current members only).
- Photos: counts only in V164 (5A → V165).
- Not proved here: a real browser pass on a phone (no device browser reachable this session — a
  headless Chrome pass at 390 px stands in), and the hosted project (the deploy steps).

### Next after V163 (done — V164 took the business view forward; Office corrections → V166)
V163 = leaving and removing a member (R5; round 1A 2A 3B 4C 5B 6A). SQL supabase/v163-leaving.sql
(departures, may_hold, org_stamp, remove_member / leave_business / member_devices /
my_departures / finish_delivery, the photo-file rule; schema.sql's last section). business.js
fifth→sixth part (departures, delivery, settle, sheet, Remove / Leave); sync.js (held jobs, the
departures read first, the delivery finished, the main business named); session.js guards.
Isolation 29a–29e. Harness 102 + M1986–M2018 (M1994 retired in the build — a dead second guard).
**Next (model: Opus — database rules):** Office corrections (O12), then seat billing + the
per-business lock (with the second audit's finding 5). The fourth GPT audit after V169 (V170 its fixes).

### V163 residuals (known, accepted)
- A phone that never comes online again keeps what it had — nothing reaches into a phone.
- A leaver with two phones: the first to connect delivers and finishes; the second, later, finds
  the window shut — its unsent work stays read-only there.
- Removed while on V162 (before updating): if that phone read the business list again first, a
  never-sent job made for the old main business can't be told apart — it is refused (never
  filed in their own business) and stays on the phone, sendable only if invited back.
- A kept (read-only) job is locked on the phone only; the lock goes up if they're invited back.
- Clients, sites and other lists follow the leaver (a row can be in one business only; the phone
  holds them anyway). Shared lists per business are their own release.
- Photos of the business's jobs on the leaver's phone go with their jobs (removeJobsFromPhone);
  photos the leaver took for a kept job stay with it.
- Not proved here: a real browser pass of the remove sheet and the leaver's sheet (no browser
  reachable this session); the hosted project (the deploy steps).

### Next after V162 (done — V163)
V162 = the third audit's findings 1 and 2 (a fix release). cloud.js: ONE owner decision
(`_cloudOwnerResolve`) for the sign-in landing and the start — the start no longer adopts a
saved login over the sync record, nor while ownership is uncertain or the owner can't be saved
(jobs here); `cloudOwnerHeld` keeps the wall off jobs no account may take. SQL: the refusal's
detail carries `headers` (PostgREST requires it; without it 500 PGRST121 and the phone never
signed out) — supabase/v162-signed-out-fix.sql for a project that ran V161; schema.sql and
v161-signed-out.sql corrected. Harness 101 + harness/pgrst-raise.js (PostgREST's parser,
ported) + M1970–M1985. Finding 3 (billing on a run-out sign-in): not reachable in PATGo —
Supabase Auth writes not_after only for SAML SSO sessions; see V162 residuals.
**Next (model: Opus — database rules / leaving):** leaving / removing (was planned as V162 —
now V163). Then Office corrections, seat billing + per-business lock (with audit finding 5).

### V162 residuals (known, accepted)
- Live check outstanding: the real-token test (handoff checklist) is the only proof the hosted
  PostgREST answers 401 patgo_signed_out; the harness crosses a port of its parser.
- Product (wall on), owner can't be saved, jobs, no sync record: the wall stands aside for the
  run that refused, but after a restart (login gone, nothing recorded — the phone is full) the
  wall shows again over those jobs; "Save a copy first" still works from the wall. Needs a phone
  too full to write ~100 bytes AND an owner never recorded — not seen; a persistent marker
  can't be written on a full phone.
- A held phone (uncertain, jobs) shows its reason on the Account page only (no Jobs-list line).
- Billing (third audit, 3): Supabase Auth's /auth/v1/user checks the session row exists but
  not not_after / time-box / inactivity (upstream auth.go maybeLoadUserOrSession; CheckValidity
  only on refresh and the admin middleware). not_after is only ever written for SAML SSO, which
  PATGo doesn't use, so V161's Data API rule and billing agree in practice. If Peter ever turns
  on time-boxed or inactivity-limited sessions (Pro), neither V161's rule nor billing enforces
  them until the access token runs out (≤1 h) — revisit then.

### Next after V161 (done — V162 took the audit's fixes; leaving / removing → V163)
V161 = a signed-out device loses cloud access at once (R68 finding 3; round 1A–3A, the
defaults). SQL supabase/v161-signed-out.sql (pre-request `patgo_check_request` + restrictive
photo rule; + schema.sql's last section). cloud.js (`_cloudFetch`, `cloudSignedOutElsewhere`,
`_cloudSignedOutPatch`), sync.js / business.js words. Isolation 28a–28d. Harness 100 +
M1951–M1967. The second audit's findings 1–4 are now all fixed; finding 5 goes with seat billing.
**Next (model: Opus — database rules / leaving):** V162 leaving / removing. Then Office
corrections, seat billing + per-business lock (with audit finding 5). Peter plans a third
audit after V161 — tell it finding 5 is known and scheduled.

### V161 residuals (known, accepted)
- Asking for a photo file that doesn't exist still answers "not found" on a gone sign-in
  (the rule is only weighed against a file that's there) — true either way, nothing to misread.
- A V160-or-older phone refused shows its old "Your sign-in has lapsed" words and stays
  signed in until it updates (test phones only).
- A photo-file refusal's body is Storage's own; if a future Storage hides the code, that
  step just fails and the next job request (always the Data API) signs the phone out.
- If the hosted pre-request ever misbehaves, the cloud refuses everyone: the three undo
  lines are at the top of v161-signed-out.sql.
- Re-running an older SQL file does not undo V161 (the check is its own function and its
  own rule) — unlike V160's Join.

### Next after V160
V160 = Join rechecks the business's phones (R68 finding 4; round 1A–4A, the defaults). SQL
supabase/v160-join.sql (accept_invite; + schema.sql's last section). business.js (`_bizCall`
branch, `_bizTeamBehind`, `businessJoinTeamBehindWords`, a `businessTeamError` line).
Isolation 27a–27c. Harness 99 + M1938–M1950; 98f's release checks → 99f.
**Next (model: Opus — database rules / security):** V161 a signed-out device loses cloud
access at once (4A: token stays 1 h), V162 leaving / removing. Then Office corrections,
seat billing + per-business lock (with audit finding 5).

### V160 residuals (known, accepted)
- The check holds at the moment of joining only: a teammate can sign in an old phone a
  minute later. The lasting protection is V161 plus the minimum version (V151).
- The joiner isn't told which device or whose — by design (2A). The Owner finds it on a
  refused invite or Account → Your devices.
- Nothing is recorded for the business when a Join is held up (3A).
- A V159 phone that gets this refusal shows the generic "didn't go through" words — only
  test phones are affected, and they update to V160.
- Re-running v155-invites.sql or v159-office.sql puts the older Join back: run
  v160-join.sql again after.

### Next after V159
V159 = Office never holds a job (R68 3A, R69; round 1A–4A, the defaults). business.js
(`businessHoldable`, `businessNewJobChoices`, `businessMoveTargets`, `businessForCopy`, the
Office card line, Join / Change role words) + session.js (copies). SQL supabase/v159-office.sql
(+ schema.sql). Isolation 26a–26e. Harness 98 + M1924–M1937; 97d's release checks → 98f.
**Next (model: Opus — database rules):** V160 Join rechecks the business's phones, V161 a
signed-out device loses cloud access at once, V162 leaving / removing. Then Office
corrections, seat billing + per-business lock (with audit finding 5).

### V159 residuals (known, accepted)
- A job started on a phone before its holder became Office there, but never sent, lands in
  their main business when it is sent (1A) — the phone follows quietly; Job settings shows it.
- A job already in an Office business (3A) can still be duplicated / split; the copy goes to
  the main business (2A). Moving the original out still needs someone else's approval (V150).
- The database can't tell logging from other edits inside a job you hold: "finish what you'd
  started" is the app's rule only.
- Re-running v150-business-move.sql or v155-invites.sql puts older functions back: run
  v159-office.sql again after.
- The Office role's words on Change role ("sees the whole team's jobs") run ahead of the
  app: seeing teammates' jobs is a later Teams release.

### Next after V158
V158 = a phone's jobs stay with their account (R68 1A 2A — the second GPT audit, finding 1).
cloud.js only: owner held in memory before saving (+ `_cloudOwnerRetry`); the sync record's
account at every landing; uncertain (V152's kept copy, no account) + jobs → nobody; owner
can't be saved + jobs → sign-in refused. Harness 97 + M1915–M1923; 96e's release checks → 97d.
**Next (model: Opus):** the rest of the audit, one release each (R68):
- V159 Office never holds a job (app + SQL): Office businesses out of For: / Make main /
  Change…; the database re-files an Office member's first upload to their main business (as
  for a non-member), refuses Make main and `move_job` to an Office business, and drops an
  approval whose asker is now Office there. 3A: a person changed to Office finishes their
  started jobs. Word the rule "Office never HOLDS a job" — R69: an assigned job is created in
  the engineer's name (held by them, owned by the business), so assigning stays possible.
- V160 Join rechecks the business's phones (`accept_invite` + `org_phones_behind`), joiner's
  own words, the invite stays waiting.
- Then V162 leaving / removing a member (was V158). Office corrections (text fields, finished
  jobs, "edited by") its own release after V162, before seat billing.
- Seat billing + the per-business lock (before launch) now also takes audit finding 5:
  refusals remembered per business, photo files judged by the job's business (not the main
  one), a mixed-business sync test.

### V158 residuals (known, accepted)
- Owner held in memory only (full phone, no jobs at sign-in) and jobs then logged and the
  login lost before there is room: the next start has no owner. Room is needed to save the
  jobs too, and the stored login (V145 first run) or the sync record name the owner in
  every other case.
- Delete in Backup & Restore removes V152's kept copy — the evidence. After that an
  ownerless phone is treated as never owned (8A). Accepted: Delete is a deliberate tap.

### Next after V157
V157 = the Approve / Refuse screen (Peter 11 Nov, R67: 1A 2A 3A 4A 5A, the defaults).
business.js fifth part (`_bizWait`, memory only; `tell` / `by` on JOB_MOVES_KEY entries).
SQL supabase/v157-approvals.sql (+ schema.sql): `business_waiting_moves`, `my_job_moves`
remade with `decided_name`, `decide_job_move` gives a finished request's detail. Isolation
25a–25e. Harness 96 + M1884–M1914; 95e's release checks → 96e.
**Next (model: Opus — database rules):** V158 leaving / removing a member (R5: the jobs stay
with the business, the login stays; what the leaver's phone does with its copies — and a
leaver's waiting move requests). Seat billing + the per-business lock — its own release
before launch. O11 unchanged.

### V157 residuals (known, accepted)
- Two approvers tapping at the same moment: the second gets "Someone has already decided
  this one." without a name (V150's row lock answers before V157's check can).
- The asker's Jobs line only appears for a request this phone saw waiting. A request decided
  before the phone ever read it (e.g. asked on another phone) shows on Job settings only.
- The approvals list is read on start / return and on the Business page, not live: a
  request made while the app is open shows at the next return or Check again.
- A job deleted from the cloud while waiting still lists (no site words); approving it says
  it stays put (V150 drops it).

### Next after V156
V156 = devices that hold up invites (Peter 11 Nov, "defaults", R66: 1A only signed-in devices
count; 2A the refusal names them, Sign out for your own; 3A Account → Your devices).
business.js fourth part (memory only); feedback.js `openChoiceSheet` `opts.lines`. SQL
supabase/v156-devices.sql (+ schema.sql). Isolation 24a–24e. Harness 95 + M1856–M1883.
**Next (model: Opus — database rules):** V157 the Approve / Refuse screen (job_moves waiting
from a business the reader `can_read_org`; `decide_job_move` ready; where it lives — the
Business page, a Jobs line for an approver). Then V158 leaving / removing a member (R5).
Seat billing + the per-business lock — its own release before launch. O11 unchanged.

### V156 residuals (known, accepted)
- A device signed out keeps syncing until its current access token runs out (up to an hour):
  the database checks the token, not the sign-in list. The old-phone check clears at once.
- The device's kind comes from the browser line it signed in with: an iPad in desktop mode
  says "Mac"; a home-screen PATGo on iPhone says "iPhone".
- Re-running v151-min-version.sql or v155-invites.sql puts the old checks back — the V156
  file says to run it again after either.
- "Never synced" is equivalent to "an older PATGo" in the database's test (no version =
  too old) — the broken-copy run found that clause equivalent; kept for readability.
- Dates on Your devices follow the phone's date setting (06/11/2026), like the rest of PATGo.

### Next after V155 (done — V156 took devices; Approve / Refuse → V157)
V155 = invites, roles and the people in a business (Peter 11 Nov: 0A 1A 2A 3A 4A 5A 6A 7C
8A; names typed at invite; a paid seat anywhere = never locked). business.js third part
(memory only): `my_invites` with the list (Jobs line), `business_people` / `business_invites`
on the page, the invite / Join / Decline / Cancel / role / name / Make main sheets; plan.js
`planIsMember` (8A) + billingRead takes my_billing's `cover`; sync.js member paused words;
feedback.js `openNameSheet` inputType 'email'. SQL supabase/v155-invites.sql (+ schema.sql):
invites, memberships.name, the rpcs, `plan_cover` / `plan_cover_refresh` (profile copy =
best plan of all businesses; `patgo.plan_copy` stops profile_plan_up pushing it up).
Isolation 23a–23h. Harness 94 + M1825–M1855; 93e's release checks → 94e.
**Next (model: Opus — database rules):** V156 the Approve / Refuse screen (job_moves waiting
from a business the reader `can_read_org`; `decide_job_move` ready). Then V157 leaving /
removing a member (R5) + what the leaver's phone does. Seat billing (7C: £6 incl. Owner +
£3 per extra Engineer / Team leader; Office free) with **the per-business lock** (Peter
11 Nov: each job covered by its own business's plan — a member's own lapsed business
locks only its own jobs) — its own release before launch.
**Possible switch (6A, Peter 11 Nov):** let the Owner hide what Engineers see of the
member list (names / roles) — not built; raise if wanted.

### V155 residuals (known, accepted)
- Until the per-business lock: a member whose OWN business has ended may have a job of
  that business refused by the cloud, which pauses the phone's sending (V143) — the
  team's jobs too — until a read clears it. Can't happen for real before seat billing
  (nothing is charged on the test project).
- The invite is matched to the sign-in's email address exactly (confirmed only). Someone
  who signs in with another address (Google with a different email) won't see it — the
  invite sheet and Share message both say "this exact address".
- A joiner who just signed in on a phone that hasn't synced yet counts as "too old" (V151
  residual): Join says to wait a minute and try again.
- `set_member_role`'s "never your own" guard is belt-and-braces: the Owner's own row is
  refused anyway as an Owner (the broken-copy run found that mutation equivalent).
- Names: an Owner's own name starts blank until they set it ("You — add your name").
- 25l (photos, Delete all signed in) failed once in a full run under load and passed alone
  on V154 and V155 and in the next full run — timing, not V155.

### Next after V154
V154 = ids checked on the way in, stored values escaped (audit finding 3 — Peter 8 Nov:
1A–5A, all defaults). utils.js `safeId` / `jobIdsSafe` / `safePicture`; backup.js refuses
a bad file whole; sync.js: pull sets a bad cloud job aside (`st.bad`, Sync page line),
`_syncValidDoc` refuses it, `_syncSessions` leaves a bad local job out (never sent, nor its
delete); storage.js `normaliseReportSettings` drops a non-picture logo / signature; 34
escapes in render-core / render-review / render-settings. SQL: supabase/v154-safe-ids.sql
(+ schema.sql) — CHECK constraints `sessions_safe_ids`, `records_safe_pictures`, added only
over a clean cloud. Harness 93 + markup-scan.js + M1801–M1824; 92c's release checks → 93e;
90f "ends with" → "carries"; M144 re-anchored.
**Next:** V155 (Opus) invites + roles with the Approve / Refuse screen — raise the minimum
to 155 in its deploy steps once V155 is live. The audit's three findings are all fixed.

### V154 residuals (known, accepted)
- 93a sees a stored field put straight into markup; it can't see one copied into a plain
  local first and that local put in raw. V154's sweep traced every such local by hand
  (none raw); rule 32 says escape at the point of insertion.
- A crafted backup can still carry odd values in fields that aren't ids or pictures (a
  number where text belongs, say) — shown escaped, but a renderer that assumes a string
  could fail on it (e.g. `capitalise` on a number — V154 wraps those it touched in
  String()). Not script; a shape check of the whole job on restore is its own release.
- Photo rows (`photos.id`, `session_id`, `item_id`) and client / site / instrument ids
  have no database rule: every place they reach the page already escapes them (93a).
- `st.bad` remembers at most SYNC_BAD_MAX (200) cloud jobs for the Sync page's count.

### Next after V153
V153 = the minimum app version held in memory (audit finding 2 — Peter 7 Nov: 1A 2A).
sync.js only: `_syncMinHeld` per account decides (`_syncMinFor`), set before the stored
write; `syncDataClient()` reads the minimum first (shared, once per start / return).
Harness 92 + M1793–M1800; 91e's release checks → 92c; five V151 mutations re-anchored.
**Next:** ✅ V154 built 8 Nov; then V155 invites.

### V153 residuals (known, accepted — 2A)
- A full phone that couldn't store "too old", restarted where the read then fails (weak
  signal): it goes by the older stored answer until a read succeeds (V151's fail-open).
  The data requests nearly always fail in that state too; V155's invite check is the
  cloud-side guard.

### Next after V152
V152 = saved data that can't be read is kept safe (audit finding 1 — Peter 6 Nov: 1C 2B).
storage.js: STORE_JSON / STORE_TEXT / STORE_OTHER classify every key; storeGuardBoot()
before load() copies each unreadable value to UNREADABLE_PREFIX + key, checks it, moves it
off; load() refuses unreadable jobs itself. boot.js: the stop screen when it can't be done
safely. The Jobs banner, the Backup page section, unreadable-* actions; reset.js sweeps the
copies at the work level. Also: V151's tests read the version from config.js (N / N + 1);
main's hand-made 'pat-v151.1' replaced by pat-v152. Harness 91 + M1767–M1792; 90e's
release checks → 91e.
**Next, the audit order (Peter 6 Nov, 3A):**
- ✅ V153 built 7 Nov (see "Next after V153").
- ✅ V154 built 8 Nov (see "Next after V154").
- **V155:** invites + roles with the Approve / Refuse screen (was V152 — see below).

### V152 residuals (known, accepted)
- The check is per stored VALUE. A broken entry inside a readable value (one client
  without a name, one item that isn't an object) is still dropped by its reader as before.
- A very large unreadable value on a nearly full phone can't be copied → the stop screen.
  Save a copy is then the way out; there is no in-app repair.
- (V158 closed this one: an unreadable owner record no longer leaves the phone for the next
  sign-in to adopt — the sync record's account, or nobody while there are jobs.)
- Restoring from the kept copy itself isn't offered (it's unreadable by definition) —
  daily snapshots or a backup are the way back; the copy is for us to look at.

### Next after V151
V151 = the minimum app version (Peter 6 Nov: 0A 1A 2A 3A 4A). SQL supabase/v151-min-version.sql:
app_settings (min_version 151, invite_phone_days 60), app_min_overrides (one account's raise —
the test aid v151-test-min-version.sql), my_min_version(), app_min_version_for(), and
org_phones_behind() for invites. sync.js: the minimum read before anything in a run
(hourly; at once after a start / return), stage 'version' → nothing read or sent;
syncDataClient() gates every on-request call (business.js _bizClient); the Update PATGo
line (Jobs list + Sync page, team / solo words) with Update now; boot.js puts an update in
when it arrives within 20 s of the tap. Isolation 22a–22e. Harness 90 + M1737–M1766;
89e's release checks → 90e.
**Next (model: Opus — database rules + security): invites + roles with the Approve /
Refuse screen — now V155, after the audit fixes (V152–V154).** Its round decides: how an invite reaches someone (an address to sign in
with / a code / an email sent by a server function), who may invite (Owner, Team leader,
Office — R58), the roles offered, accept / decline, the invite refused while
org_phones_behind(business) > 0 (and whether the invitee's own phones count), raising the
minimum to 152 at its deploy, the approvers' list of waiting moves (decide_job_move is
ready), leaving / removing a member, and team pricing (O10) before anyone can be charged.
Then shared client lists per business, certificate numbering per business, … (Stage 16).

### V151 residuals (known, accepted)
- A phone older than V151 can't stop itself: below the minimum it keeps syncing. The
  invite check (V152) counts such phones, and the database refuses nothing by version (1A).
- A phone signs in, then reports its version only at the end of its first sync — until
  then the invite check counts it as unknown (too old). Harmless: invites wait a moment.
- Raising the minimum above the newest version live leaves every phone stopped with
  nothing to update to — only ever raise it to a version already live (said in the SQL).
- The test aid's 999999 can't be met: Update now says "Looking for the update…" and then
  the line again. Run the aid with 'undo' to finish.
- The phone's clock decides the hourly re-read; a clock wound forward or back only makes
  it read sooner (now < at counts as stale).

### Next after V150
V150 = moving a job to another business (Peter 5–6 Nov: 0A 1A 2A 3A 4A). business.js:
the list owed on every start / return to the front; Job settings' Business card and
Change… sheet → rpc move_job (moved at once out of a business you own; a waiting request
out of a team — 2A); Cancel request; JOB_MOVES_KEY from rpc my_job_moves (the line, 1A);
a waiting request dropped if its job is locked / certified; businessReconcileJobs — the
cloud's org_id wins (3A). sync.js reads org:org_id on the job list. storage.js
_sessionSig carries businessId. SQL supabase/v150-business-move.sql (+ the test aid
v150-test-decide-move.sql; the V149 undo clears the test team's records). Isolation
21a–21h. Harness 89 + M1697–M1736; 88e's release checks → 89e.
**Next (model: Opus — database rules + security): invites + roles with the Approve /
Refuse screen** (decide_job_move is already there for it), then the minimum app version
(moved here by 0A: below it a phone stops syncing and says "Update PATGo to keep working
with your team"; invites refused while any phone in the business used in the last 60
days is below it — 5A), shared client lists per business, certificate branding /
numbering per business, … (roadmap Stage 16).

### V150 residuals (known, accepted)
- Nobody can approve from a phone until invites (4A): the test aid does it by hand.
- A waiting request is only seen by its asker — the approvers' list comes with the
  Approve screen (the database already lets Owner / Team leader / Office read it).
- A job locked while its request waits is dropped at the asker's next read (start,
  return, Job settings) or by the database at approval once the lock has uploaded —
  whichever is first; in between the request still shows as waiting.
- The cloud's business wins quietly (3A): a job moved by an approval elsewhere just
  shows its new business on Job settings; no note.
- Moving the job's photos changes their rows' updated_at, so other phones re-read those
  rows once (metadata only — no image is downloaded).
- Re-running supabase/v149-business-per-job.sql after V150 would put back V149's stamp
  and every move would fail ("the move did not take"); isolation 21a names it.

### Next after V149
V149 = every job knows its business (Peter 2 and 5 Nov: 0A 1A 2A 3A 4A 5A 6A — 0A split
the locked V149 in two). business.js (NEW, optional): the owner's businesses
(BUSINESSES_KEY, rpc my_businesses), For: on New job (2+ only, last used —
LAST_BUSINESS_KEY), the Business page (Owner names it, rpc set_business_name).
sync.js sends a job's businessId as org_id on upload; session.js: split / duplicate keep
it, Move to another job only within one business. SQL supabase/v149-business-per-job.sql
(+ the test aid and its undo); isolation 20a–20h (+ V113's seed and 9b adjusted).
Harness 88 + M1661–M1695; 87e's release checks → 88e.
**Next: V150 — Change… (the move) and the minimum app version** (locked 5 Nov):
- Job settings "Business: X · Change…" — your own job, unlocked, no certificate number,
  member of both; recorded (who, when, from → to); photos move with the job. Out of a
  team business it waits for approval (2A): the Owner of the business it is leaving moves
  without asking; Team leader, Office and Engineer need someone ELSE (Owner / Team leader
  / Office) to approve — the job stays put, "Move to X waiting for approval". V150 = the
  request + the database rule; the Approve / Refuse screen comes with invites.
  ⚠ The database is the truth for a job's business from V150: the move rewrites org_id
  (an rpc, never an upload — org_stamp still refuses an upload's change) and the phone
  must READ the column back (today a job's `businessId` lives in its doc; a membership
  lost between choosing and uploading files the job under the default while the doc
  still names the other — reconcile from the column).
- The minimum app version: below it a phone stops syncing and says "Update PATGo to keep
  working with your team"; invites refused while any phone in the business, used in the
  last 60 days (5A), is below it (phones table, V133).
Then invites + roles (with the Approve screen), shared client lists per business,
certificate branding / numbering per business, … (roadmap Stage 16).
**PATGuard import (Peter's spec in the project, 2 Nov)** — after Teams, before charging.

### V149 residuals (known, accepted)
- A job's business lives in the job (`businessId`, synced in its doc) AND in the cloud
  column; the column wins. They differ only if the person left the business between New
  job and the first upload (the database files it under the default) — V150 reads the
  column back.
- Nobody is in two businesses until invites exist; For: is proved with the test aid
  (supabase/v149-test-second-business.sql) only.
- The Business page shows what the phone last read when there's no signal (said on the page).
- Clients, sites and presets are the default business's (4A) — a team job's client is
  still in the engineer's own list until shared lists per business.

### Next after V148
V148 = the launch switch, built and dormant (Peter 2 Nov: 1A 2A 3A 4A 5A, all defaults).
(The rest moved to Next after V149.)

### V148 residuals (known, accepted)
- A signed-out owner whose plan was NEVER read has no record, so no lock or 30-day hold
  (V127's "never read = no hold"). Rare: the wall's sign-in reads the plan at once.
- The wall isn't proven on a real iPhone yet (Peter: open …/?wall once in the installed app).
- ?wall is in the address only for that one open; the setting stays on the phone.

### Next after V147
V147 = renumbering asset numbers (Peter 28–29 Oct: 7C 7b A; 1A 2A 3A 4A 5A). session.js
(renumberPlan, openRenumberSelected/From, renumberCheck, applyRenumber, undoRenumber,
_renumberTouched), render-review.js (renderRenumberSheet; Renumber… in Edit selected),
render-core.js (the link; the sheet joined in render(); What's new), feedback.js
(showActionToast), dispatch.js, state.js, config.js (RENUMBER_UNDO_MS), styles.css,
render-help.js, sw.js. Harness 86 + M1600–M1636; 85e's release checks → 86e; M1599 retired.
**Next:** the launch switch (see "Next after V145" below; Peter's no-signal rule stands),
the production move, R8. Then the sticker roll reminder (below) if wanted.

### V147 residuals (known, accepted)
- "Renumber from here" is simply absent on a locked job (the lock banner says why);
  Edit selected shows Renumber… greyed with "Unlock the job to renumber."
- The Up to list is a native picker — on a 500-item job it is a long wheel.
- Other jobs are not checked for a clash (by design: a new number every year — S4).
- Undo lasts 8 s (RENUMBER_UNDO_MS) and goes if another message pops up first.
- The check sheet shows positions ("Item 3") like the entry screen; the Overview's
  # column shows asset numbers.

### Next after V146
V146 = Peter's field bug list (28 Oct: 0A 1A 2A 3A 4A 5A 6A 8A). session.js (suggestKey
for all four lists, copyLastResult fail notes, Job settings client/site split +
editFormSiteText + clientId re-link, lockFromReopenWarning), events.js (f-type empties on
focus), render-core.js (Lock job on the Already exported popup; nf lists via suggestKey;
What's new), render-review.js (Client + Site boxes + datalists; the unnamed heading),
settings-actions.js (_pmNameJobs, pm.names), sync.js (syncJobNames, _syncBrowseJobOf),
dispatch.js, state.js, tour.js + styles.css (the tutorial motion). Harness 85 + M1564–M1599.
**Next (V147, renumbering asset numbers — Peter 28 Oct: 7C 7b A; workflow still to work
through):** Peter's framing: "renumber from item X to item Z sequentially starting with Y"
(the 500-sticker roll he forgot to change). 7C = both entry points: Overview → Edit
selected → Renumber (the selected items, in logged order) and a per-item "Renumber from
here"; the X-to-Z range is the shape to settle at the spec. 7b A: a new number already on
another item in the same job is refused, naming the item. Leading zeros carry as typed;
locked jobs can't be renumbered. ⚠ It rewrites asset numbers — undo / confirm wording,
sync of item edits, asset history, an exported job going "modified", photos keyed by
item id (unaffected) — all for the spec.
**Then:** the launch switch (was V146 — see "Next after V145" below; Peter's no-signal
rule stands), the production move, R8.
- **Sticker roll reminder (Peter 28 Oct, 7c → backlog):** an optional Settings → "Sticker
  roll size" (off / 250 / 500 / 1000): after that many numbers since a new start was typed
  or scanned, the asset box asks "New roll? Type its first number." Counts across jobs on
  the phone. Own small spec.

### V146 residuals (known, accepted)
- A Multi Pick tile cleared by typing in the description box stays cleared if the typing
  is then deleted (5A puts back the type, not the tile — typing over a tile gives it up).
- Job settings' Client/Site suggestions are a native <datalist> (iOS shows them above the
  keyboard), not the New Job form's own list — fine for a typed pick, per the skill.
- The tutorial card's slide is checked in Chromium (frame by frame) — on an iPhone it
  should be smoother still (transforms run on the graphics chip), but only Peter's phone
  can confirm the old jerkiness is gone.

### Next after V145
V145 = one owner per phone (Stage 13; Peter 22 Oct: 1A 2A 3A 4A 5A 7A 8A). config.js
(OWNER_KEY, OWNER_STATS_KEY, CLOUD_SIGNOUT_SYNC_MS), cloud.js (the owner, the landing,
the boot check, cloudSignOutAsk / Warn, the takeover), sync.js (syncActive + _syncRun
guards, syncOwnerPending), reset.js (the handover level, the stats kept aside, the
carry), backup.js (owner, backupRestoreVerdict), render-help.js (the takeover card, the
Sign out button's words), feedback.js (openChoiceSheet noCancel), state.js, dispatch.js,
tour.js (the drawn phone's owner). Harness 84 + M1531–M1563; 83e retired → 84e.
**Next (the launch switch — own spec round; V148 or later since V146 became the bug-fix release):** REQUIRE_ACCOUNT (a sign-in / create
wall; a free user's local jobs go up with the first sign-in — under the V145 owner
stamp), the access code out, the free site retired. ⚠ PETER'S HARD RULE (22 Oct): once the
app is sign-in only, it must NEVER sign you out, or wall you off, because there's no
signal — an engineer must always be able to work. Today (V145): cloud.js `cloudBoot` signs
out only when ONLINE and the server says the login is gone; offline nothing changes, and
supabase-js keeps a session whose refresh fails for want of signal. The launch switch must keep that
and add: the wall shows only to a phone with NO owner (never to an owner whose login
lapsed — they keep working and are asked to sign in again when there's signal), and a
login the server revokes while the engineer is mid-job never stops the job. Prove it in
the harness with the stand-in server offline / refusing refresh.
**Then:** the production move (Pro project from schema.sql, Auth / Google / sign-up
settings, live Stripe; CLOUD_PROJECTS.prod); R8 90-day deletion.
**Own releases, specced, not scheduled (Peter 22 Oct):**
- **Lifetime stats follow the account (Q6)** — "your lifetime of testing across PATGo on
  any device". Needs a cloud home (SQL + Sync Spec section): the figure = every job in the
  account's cloud (live) + a per-account tally of jobs DELETED (a server trigger adds a
  job's tallies as its row is emptied, so no phone can miss it), with copies counted once
  (V102's copyOf rule, server side). Seed: each phone's archive bucket less the jobs the
  cloud still holds (SYNC_PRUNED_KEY) — decide at the spec whether every phone's seed
  adds or only the first. Retires OWNER_STATS_KEY. Spec round questions in the roadmap.
- **Jobs drift from the phone to the cloud over time (Peter's note on 3A)** — like iCloud's
  optimised storage: jobs safe in the cloud and not needed (outside the window, no retest
  due, not opened lately) leave the phone on their own, a few at a time, so a phone never
  builds up a huge store and signing in / switching phones stays quick. Uses V91's "safe
  in the cloud" and V93's window; the cloud tab brings any back. Own spec (how old, how
  many at once, a setting to turn it off, what the Jobs list says).

### V145 residuals (known, accepted)
- A phone that never synced and is signed out has no owner: whoever signs in first adopts
  its work (8A — a free user's case; on Peter's test phones, any account).
- A job held for its owner waits for that account on THAT phone; it can't move to another
  phone except by a backup.
- Phones used with several accounts before V145 may already hold mixed jobs — V145 can't
  tell whose a job was; the first run stamps the account last synced.
- "Not yet in the cloud" counts what the push confirmed (V80's fingerprint), not V91's
  read-back — a confirmed upload is in the cloud.
- The old owner's lifetime figures are kept aside on THAT phone only (up to 20 accounts)
  until the stats release.
- A phone stamped at V145's first run from its sync record knows the account, not its
  address — the words say "the account this phone belongs to" until it signs in.
- A refused sign-in still happened on the server (its last sign-in time moves); nothing
  else is read or written.
- Backups made before V145 carry no account: asked about, not refused.
- Setup-bundle import is unchanged — copying setup between accounts is deliberate.
- Shared phones: one owner at a time ("sync before switching"); separate storage per
  account stays Stage 16 (teams).

### Next after V144
V144 = sign-up (Stage 13; Peter 21 Oct: 0A 1A 2A 3A 4A 5A 6A 7A 8A). cloud.js (the
Create card's code request — cloudCodeOptions; cloudIsNewAccount; pwNew; the welcome
hand-off), render-help.js (the Create card, the offer, the password step, days left),
plan.js (planShowWelcome, planShowThanks / planMaybeThank, thanksDue in the plan record,
planTrialDaysLeft / planTrialWords), state.js, config.js (CLOUD_NEW_ACCOUNT_MS,
PLAN_TRIAL_DAYS), dispatch.js, styles.css. Harness 83 + M1486–M1530; 82e retired → 83e.
**Next (then V145; the launch switch moved to V146):** an account required to use the app
(REQUIRE_ACCOUNT — a sign-in / create wall, what a free user's local jobs do), the
access code out, the free site retired; then the production project + live Stripe (a
guided dashboard session + a small config release); R8 90-day deletion.

### V144 residuals (known, accepted)
- Google can't carry the Terms date (no `data` on that route): a Google-made account
  has the line on the card, not the date on the account. Its created_at is the record.
- A new account closed before its password is chosen (app quit, phone off) has no
  password; next time it signs in by emailed code and can set one from Account. The
  "no Cancel" holds only while the app is open.
- A new account is told apart from an old one by two server times (confirmed vs last
  sign-in, 5 minutes). An account started on the Create card and never finished, then
  finished days later, counts as new — rightly: it has no password yet.
- The Terms date is the phone's clock (the account's created_at is the server's).
- One trial per email address: a new address gets a new 30-day trial (no card), as any
  free trial. Accepted at £6.
- Resend: 100 emails a day on the current plan — re-check before V145 opens sign-up to
  everyone.
- The welcome shows once, to the phone that made the account (memory only).

### Next after V143
V143 = enforcement (Stage 13; Peter 21 Oct: 1A 2A 3A 4A 5A). supabase/v143-enforcement.sql
(lapsed_at on the business + profile copies; can_upload / plan_guard on sessions, records,
photos; photo-file policies via can_upload_files); plan.js (lapsedAt, the 30-day hold,
Check now); sync.js (the refusal → paused, reads only); cloud.js (select('*')). Harness 82
+ M1440–M1485; 81e retired → 82e.
**Next:** sign-up + the launch switch (REQUIRE_ACCOUNT, shouldCreateUser, access code off,
free site retired — roadmap Stage 13); live Stripe keys / prices / webhook on the production
project; R8 90-day deletion (before any paying account is 90 days lapsed).

### V143 residuals (known, accepted)
- No trusted clock offline: winding the phone's clock back can stretch the 30-day check, as
  it can a trial's end (the floor is the server time last seen — V127's rule).
- No warning before the 30-day hold (Claude's call — it lifts the moment the phone reads its
  plan, and every start online reads it). A job in progress is held too, as with the lock (9A).
- A paused phone hears it may send again only at a plan read: every start online, back to
  the front after 6 hours, sign-in, Check connection, opening Subscription, or paying.
- A photo FILE refused by storage carries no word of ours: counted as the plan only when the
  phone already knows the account is locked; otherwise the generic line.
- V142 and older phones show the generic "Couldn't send your jobs: …" line with the
  database's words when refused (locked accounts only).
- A delete made on a locked phone after the line waits on the phone (the cloud keeps the
  job) until renewal — the customer-first way round.
- Re-running v142-billing.sql after V143 puts back V142's copy triggers and my_billing (no
  date): run v143-enforcement.sql again after it.
- Still open from V127: signing out removes the lock and the free site needs no account —
  closed at launch.

### Next after V142
V142 = paying (Stage 13; pricing 1B 2 3A 4A 5A 6A 7A 8; build 0A 1A 2A 3A 4A 5A
6A 7A). plan.js billing* (the choice, the window, the return, the page's words);
render-help.js the Subscription page + Account's plan line; billing-done.html
(new, non-script); supabase/v142-billing.sql (plan on the business, copies on
profiles, Stripe columns hidden from the app, billing_apply, billing_events);
supabase/functions/ (billing-checkout, billing-portal, stripe-webhook). Harness 81
+ M1393–M1439; 80e retired → 81e.
**Next (V143, enforcement — 0A):** the server refusing a lapsed account's
uploads; the 30-day-offline question (lock a phone that hasn't read its plan for
30 days?); then sign-up + the launch switch (REQUIRE_ACCOUNT, shouldCreateUser,
access code off, free site retired).

### V142 residuals (known, accepted)
- Stripe test mode on the test site only. Live keys, live prices and the live
  webhook go on the PRODUCTION project at launch (same four secrets).
- The R8 90-day deletion (privacy policy) is still not built — needed before any
  paying account is 90 days lapsed. close-account.sql is the hand procedure.
- A `lapsed` from Stripe counts its 7 days' grace from when each PHONE hears of
  it (V127 2A); the server keeps no lapsed date. Fine for now; enforcement (V143)
  may want one.
- Team billing: only the Owner subscribes; a member sees "the owner looks after
  it". Seats and pricing per engineer are Teams v1.
- Stripe Checkout and the billing page are Stripe's own screens — branded in
  Stripe's settings (logo, colour), not by the app.
- terms.html (website) section 5 still says "Settings → Cloud → Account" for the
  billing page — should be "Settings → Account & Sync → Subscription".
- The real round trip (Stripe's window inside the installed iPhone app) can only
  be seen on a phone — first item of the test list.

### Next after V141
V141 = Stage 12's C (Peter 21 Oct: 0A 1A 2A 3A 4A + peter@patgo.co.uk alongside
hello@). Claude drafted the privacy policy — WEBSITE file privacy.html for
patgo.co.uk (DreamHost), NOT in this repo; it replaces the July waitlist page.
App: About → Privacy = a short summary + "Read the full privacy policy"
(config.js `PRIVACY_URL`, opens in the browser); Contact's bug-report note no
longer says job data stays on the phone; search finds About by "privacy".
Harness 80 + M1380–M1392; 79e retired → 80e. No SQL.
**Publish the Google app** once the page is live (Google Auth Platform →
Branding: app name, support email, homepage https://www.patgo.co.uk, privacy
https://www.patgo.co.uk/privacy.html, authorised domain patgo.co.uk — NO logo,
which would start brand verification; then Audience → Publish app).
**Next (Peter's order): D Stage 13 pricing round + Stripe account.** The
policy's Payments line must be rewritten before payments go live.

### V141 residuals (known, accepted) — promises the policy makes that need work
- ⚠ The policy says lapsed accounts are deleted 90 days after lapsing and jobs
  after 7 years. Neither is built (the clean-up job's R8/R7 parts — R8 after
  billing). R8 must exist, or be done by hand, before any paying account can be
  90 days lapsed. R7 has nothing to do until 2033.
- ⚠ Closing an account by email (4A, within 30 days) is done BY HAND, and the
  database refuses to delete a login that still has work (V113 5A). A written
  close-an-account procedure (or a one-file SQL helper) is needed before the
  first request — removes photos' storage files, rows, memberships, then the
  login. Not built.
- "If your business needs written terms" — the processor terms (Stage 12,
  non-code) need writing before someone asks.
- The ICO registration line is a commented placeholder in privacy.html — add
  the number once the fee is paid.
- The in-app summary and the website policy are two copies of the same facts.
  The app's copy is pinned by 80a; the website's is not checked by anything.
  Change one, change the other.
- The landing page's own copy (index.html on DreamHost) was not seen this round
  — it may still say there is no account or upload. Check it when uploading.

### Next after V140
V140 = Google sign-in (Stage 13, B; Peter 21 Oct: 1A 2A 3A, 4→A — Connect Google
brought in because his main account is a Yahoo address; Q5 dropped: the cloud
only runs on the test copy anyway). cloud.js `cloudGoogleSignIn` /
`cloudGoogleConnect` / `cloudGoogleReturn` / `cloudGoogleDisconnect`; the window
opens inside the tap; Google returns to signin-done.html (new, non-script) which
posts the session to the app; implicit flow. render-help.js: Continue with
Google + "or" on the sign-in card; Connect / Google: address + Disconnect on the
signed-in card. Harness 79 + M1358–M1379; 78e retired → 79e. No SQL.
**Next (Peter's order): C About/Privacy from the privacy terms (waits on the
policy) — and with it, PUBLISH the Google app (Google Auth Platform → Branding:
homepage patgo.co.uk + privacy policy URL, then Audience → Publish). Until then
Google sign-in is in Testing: only Google accounts on its Test users list can use
it. → D Stage 13 pricing round + Stripe account.**
**At the Supabase Pro + production move:** production project needs the same
Google setup — Google provider ON (the same client, plus production's callback
URL in the Google client's redirect URIs), "Allow manual linking" ON, the
product site's signin-done.html in Redirect URLs. Consider the custom-domain
add-on so Google's screen says patgo rather than …supabase.co.

### V140 residuals (known, accepted)
- ⚠ The real test is the installed iPhone app: does Google accept the window
  (no `disallowed_useragent`), and does it come back and close? If the window
  can't reach the app, the landing page says "You can close this window and go
  back to PATGo" and nothing is signed in — then we look at alternatives.
- If the Google window is closed without finishing, the app keeps waiting until
  Cancel (iOS doesn't reliably say a window closed). The card says Cancel.
- Google's screen names the Supabase address (…supabase.co), not PATGo, until
  the custom-domain add-on.
- Testing mode: each tester's Google address must be on the Test users list.

### Next after V139
V139 = password sign-in (Stage 13, A; Peter 20 Oct: 1A 2A 3A 4B 5A). cloud.js
`cloudPasswordSignIn` / `cloudForgotPassword` / `cloudPasswordSave`, both sign-in
routes through `_cloudSignedIn` + `_cloudAfterSignIn`; Forgot = emailed code then
"Choose a new password" (never the reset link); rule 8+ with a letter and a
number (`cloudPasswordProblem`, matches the dashboard); no current password.
render-help.js Account cards in real forms; dispatch.js `handleDelegatedSubmit`.
Harness 78 + M1344–M1357; 77e retired → 78e. No SQL.
**Next (Peter's order): B Google sign-in (Google Cloud OAuth setup first) → C
About/Privacy from the privacy terms (waits on the policy) → D Stage 13 pricing
round + Stripe account.**
**At the Supabase Pro + production move:** turn on leaked-password protection
(HaveIBeenPwned — Pro only), and set the production project's Email provider the
same as test (sign-ups off, minimum 8, letters and digits, secure password change
OFF, require current password OFF).

### V139 residuals (known, accepted)
- Peter 21 Oct: all sign-in paths work on the live V139. Still unseen: whether Safari offers to save the password
  (its call, not ours — the forms and hints are in place), Passwords autofill on
  the sign-in card, the strong-password suggestion on "New password", and Go.
- Changing the password does not sign the account's other phones out (Supabase
  keeps their sessions). Fine for testers; revisit with teams.
- No "you have no password yet" hint: the app can't tell (Supabase doesn't say).
  A hand-made account without one gets "don't match… tap Forgot password".

### Next after V138
V138 = Show me how starts on the page (V137's residuals; Peter 20 Oct: 1A 2A
3A, all defaults). tour.js: opened `fromPage`, `_tutSteps()` leaves out the walk
steps (`TUT_WALK_KEYS` = step keys `group`, `page`) and `openTutorial` runs
their `run`s first, so the practice stands exactly where the walk leaves it
(1A); a done step's `fromPage` words replace "Next up…" — Finish brings you
back to this page (2A, the six page tutorials). From Tutorials unchanged.
Scroll left alone (3A — the link is at the top). Harness 77 + M1336–M1343;
76f retired → 77e.
**Next (Peter's order, 20 Oct): A password sign-in (V139, done) → B Google
sign-in → C About/Privacy from the privacy terms (waits on the policy) → D
Stage 13 pricing round + Stripe account.**

### V138 residuals (known, accepted)
- Not yet seen on a real iPhone: a tutorial opening straight onto the page
  (the first box on the page's own control), and the new last card.
- V137's "a Settings tutorial starts on the Settings list from its page" — fixed
  (1A). V137's "the page comes back at the top" — closed, nothing to restore
  (3A: the link is at the top).
- A walk step added later to a page tutorial must use the key `group` or
  `page`, or it shows from the page too (MAP tour.js ⚠, 77a catches it).

### Next after V137
V137 = Show me how on Settings pages (Stage 12; Peter 18 Oct: 0A, all defaults
1A–6A). tour.js `tutShowMeHowHTML` / `tutShowMeHow` (a TUTORIALS entry's `page`
is the page it teaches; the Sync tutorial gained `page: 'cloudSync'`); drawn by
render-settings.js `settingsHowToHTML` on five pages and render-help.js on Sync.
Opened with `fromPage` → Finish only. Typing goes through settings-actions.js
`unsavedLeave(go, go)`; Save then the tutorial through `unsavedSaveThen` /
`_unsavedThen` (settingsBackNav takes it first). Return markers untouched.
Harness 76 + M1319–M1335; 75f retired → 76f; 74a now compares with a tutorial
open (the link is never drawn inside one).
**Next:** Stage 12's last code item is About/Privacy from the privacy terms —
waits on Peter's privacy policy. Then Stage 13 (pricing + Stripe account first;
password + Google sign-in could come forward). Testers this week.

### V137 residuals (known, accepted)
- Not yet seen on a real iPhone: the line under each title at Larger text, and
  the Save / Discard question opening the tutorial straight after.
- A Settings tutorial still starts on the Settings list even when opened from
  its page (as from Tutorials) — the walk there is part of what it teaches.
- The page comes back scrolled to the top after a tutorial (a tutorial starts
  at the top; the link is at the top too).

### Next after V136
V136 = Tutorials, part 3 — your jobs & the cloud (Stage 12; Peter 18 Oct: all
defaults 1A–9A). tour.js: three tutorials (`jobs`, `cloud`, `sync`; `group:
'cloud'`, `cloud: true`) on a pretend signed-in phone (`_tutCloudState`: three
sample jobs, five cloud-only); `_tutDraw` swaps `TUT_CLOUD_STUBS` in for the
draw so the phone's own sync records are never read; Push / Check / Bring are
the practice's own. Tutorials page: second heading (render-help.js). Backup's
Export everything card fuller. Harness 75 + M1297–M1318; 74f retired → 75f.
**Next:** Stage 12's remainder — maybe the "Show me how ›" link on each covered
Settings page (V135 10A, V136 9A deferred); About/Privacy from the privacy
terms. Testers this week: the tutorials are their first stop.

### V136 residuals (known, accepted)
- Not yet seen on a real iPhone: the asset history sheet in the practice, the
  cloud tab's selection bar at the bottom, the Sync page's long scroll to the
  held job.
- What's different? and the two answers on the held job are look-only (6A) —
  the comparison sheet needs the cloud copy, which the practice doesn't have.
- The Jobs list tutorial's reminder steps show only where the banners show
  (they always do on the practice phone; a `when` guard keeps the step honest
  if a reminder's rules change).
- A new read of the phone's sync records in the Jobs list / cloud tab / Sync
  page must join `TUT_CLOUD_STUBS` (MAP tour.js ⚠), or the practice shows it.

### Next after V135
V135 = Tutorials, part 2 — the Settings tutorials (Stage 12; Peter 18 Oct: all
defaults 1A–10A). tour.js: `TUTORIALS` (practice + engineer, branding, content,
items, backup), each its own steps; Settings ones start from
`_tutSettingsState` (a new phone), draw the real Settings pages
(`TUT_SETTINGS_VIEWS`), fill examples on tap, logo / signature pickers into the
practice only, practice-only saves, end on the result, Finish / Next tutorial.
Tutorials page lists them (render-help.js). Harness 74 + M1278–M1296; 72f, 73f
retired → 74f.
**Next (1A):** V136 — the rest a newcomer needs (own spec round): Jobs list
tabs, the cloud tab, sync, Export everything; the Tutorials page lists them.
Maybe then (10A deferred): a "Show me how ›" link on each covered Settings page.

### V135 residuals (known, accepted)
- Not yet seen on a real iPhone: the logo / signature pickers in the practice,
  the box on long Settings pages (Company & Branding and Certificate Content
  scroll to reach Save), the New preset sheet.
- Drawing a signature isn't in the tutorial (the draw pad is a separate sheet
  the practice doesn't draw) — the card says you can draw it; the step offers
  Upload image.
- Engineer & Tester ends on the sample certificate, not the New job form (the
  form shows your name but not the instrument — the certificate shows both).
- Backup & Restore's Export everything and snapshot steps show only where the
  app has them (both optional files); the step is passed otherwise.
- Settings tutorials start as a new phone, so they never show your own
  settings (4A, by design).

### Next after V134
V134 = Tutorials, part 1 — the practice job (Stage 12; Peter 18 Oct: 1A 2A 3B
4A 5A 6A 7A). tour.js rewritten: the practice draws the REAL renderSessions /
renderEntry / renderOverview from its own state (`_tutDraw`, storage refused
meanwhile, everything put back in `finally`); a blue box (`#tut-ring`) glides
between targets; 19 steps; sample certificate from `buildReportDoc` (no
`stampCertNumber`). Settings → Help → Tutorials (render-help.js), setup's
finish offers it, About points to it. The V42 picture slides retired. Harness
72 + M1240–M1261; 71f → 72f; M935, M966, M1214 retired.
**Next (1A):** V135 — the Settings tutorials (own spec round: which pages —
likely Engineer & Tester, Company & Branding, Certificate Content, Quick Pick
Items, Backup & Restore). Reuse the engine: `_tutDraw` with the real
renderSettings* functions. ⚠ Settings pages hold typing and Save guards (R37) —
the practice must never call a real save handler; their inputs are readonly in
the practice, so "do" steps there are taps only. Then V136 — the rest a
newcomer needs (Jobs list tabs, cloud tab, sync, Export everything) and the
Tutorials page grows to list them. The online tutorial / demo video (landing
page) is Peter's, non-code.

### V134.1 (hotfix, 18 Oct — Peter: 0A 1A 2A 3A 4A)
Peter's iPhone run of V134: the photo and presets steps did nothing when
tried, the page jumped at every step, and the end left a dot. Fixed in
tour.js / styles.css (dispatch.js `tut-free`): practice photos (camera, object
URLs, never stored); three example presets + a hold step (the app's own
`attachHoldGesture`) + Tap Kitchen → 21 steps; the page stays still
(`tutCardEnd` — the card moves; scroll only for a control off the screen, e.g.
PASS on an SE); no box or dim on the last step; free practice. Harness 73 +
M1262–M1277. Cache pat-v134-1; APP_VERSION / What's new unchanged.
Residuals: free practice has no typing (asset, location, notes, Other…) — a
blank location is filled with the practice's; on iPhone a home-screen app can
occasionally restart while the camera is open (as in the real app) — the
practice simply starts again; free practice's Jobs list shows only the
practice job.

### V134 residuals (known, accepted)
- Not yet seen on a real iPhone: the glide, the card at the far end, the flash
  and sound after PASS / Copy, VoiceOver reading the card (the practice screen
  itself is hidden from VoiceOver; Skip does any tap). In the checklist.
- The practice uses a new phone's settings (the starting Quick Pick items,
  readings / Smart Quick Pick / Multi Pick / Undo off) so every step works the
  same for everyone — not the engineer's own presets. By design (2A: identical
  screens, predictable steps).
- A signed-in phone may show its own cloud tabs or plan line on the practice
  Jobs list — whatever its real Jobs list shows (those read the sign-in, not the
  practice). Harmless; nothing in the practice reaches the cloud.
- The sample certificate needs the report files, which the app keeps after its
  first online start; if they can't load, step 18 says so and moves on.
- ~~The "hold Quick Pick for presets" step only shows the grid~~ — V134.1: it
  takes the hold and opens the real preset sheet.

### Next after V133
V133 = the clean-up job, part 1 (Stage 12; Peter 17 Oct: 1A 2A 3A 4A 5A 6A).
supabase/v133-cleanup.sql: `phones` table (own rows only), `cleanup_settings`
(mode report|clear, marker_days ≥ 365, phone_days 730, min_version 133),
`cleanup_runs` (one line per run), `run_cleanup(check_only)` (security
definer, never deletes from sessions), pg_cron "patgo-cleanup" Sun 02:17 UTC.
Phone: sync.js `_syncPhoneReport` (PHONE_KEY). Harness 71 + M1224–M1239.
**D and E dropped for good** (Peter 17 Oct: "done enough … a fringe
feature") — not offered again unless he asks.
**Next:** Peter opens the cloud to a few testers (week of 19 Oct) while other
bits are built. Still to come for the clean-up job: R8 lapsed-account deletion
(after billing) and R7 7-year retention (nothing until 2033) — both need photo
FILES removed, which SQL can't do (Supabase blocks storage deletes from SQL):
that part is a server function. Then Stage 13 Stripe (pricing, Stripe account
first).

### V133 residuals (known, accepted)
- Held-back rule is by sign-in: a phone OLDER than V128 that was signed OUT
  when markers were cleared, and signs back in later, could send a deleted
  client/site/photo row back once. Nobody runs pre-V128 now; testers start on
  V133+. Job markers are never cleared, so jobs are not affected.
- A sign-in idle for more than 2 years (phone_days) no longer holds its
  account. V128+ phones protect themselves (the stale-phone check) anyway.
- Peter's own old browser sign-ins (Mac tests, Guest windows) hold his account
  until they report V133 or are signed out — the cleanup_runs line names the
  account. Harmless in report mode.
- Stage 16 carry: the minimum-version check before the first invite can now
  read `phones` (V133+ phones report; older ones show as "not reported").
- The job's notice "schema pg_temp does not exist, skipping" on a fresh
  connection is cosmetic.

### Next after V132
V132 = C — a long company name / address on the certificate's top-right
block (V119.1 residual). Checked first: it overflowed (wide logo: name past
~53 chars hit the logo; no logo: past ~72 ran off the page). Peter 16 Oct:
1A wrap onto right-aligned lines, title moves down; 2A room measured against
the logo actually drawn. report.js header band only. Harness group 70 (real
jsPDF) + M1215–M1223; 69f → 70f; M1176, M1212, M1213 retired. Welcome rolled.
**Next:** D (more focus stand-ins) and E (the 21 status banners) stay parked
for Peter's real-iPhone VoiceOver run-through. Then the clean-up job (server)
and Stage 13 Stripe.

### V132 residuals (known, accepted)
- A very long name AND address make the header taller, so the title and the
  details move down the page (1A — nothing is shrunk). Ordinary headers are
  unchanged.
- The company name / address fields still have no length limit; with wrapping
  none is needed.

### Next after V131
V131 = A — certificates count as exported (Peter 16 Oct: 1A 2A 3A 4A 5A, plus
the undo he asked for in the same round: 6B 7A 8A 9A). session.js
`jobDoneStatus` / `jobIsDone` (clean CSV OR certificate after locking — the
reminder's `jobPaperworkDone`) drive the nudge, badges and Status filter; the
nudge shows the jobs ('notdone', transient) — `bulkExportUnexported` retired;
"Mark as not exported" on the "Already exported" pop-up (CSV mark only).
Pruning and the pop-up stay CSV-only. Harness group 69 + M1191–M1214; 68f →
69f; M1154, M1175, M1190 retired. Welcome rolled.
C shipped V132 (above).

### V131 residuals (known, accepted)
- A certificate made BEFORE locking still doesn't count (1A — the reminder's
  rule). Lock, then make the certificate. An unlocked job with a certificate
  shows "Reopened since certificate" even if it was never locked — the phone
  can't tell the two apart (unlocking drops the lock time).
- A job locked before V100 has no lock time, so its certificate never counts:
  export its CSV, or unlock and lock it again and remake the certificate.
- "Mark as not exported" is only on the "Already exported" message (6B), which
  shows for an UNLOCKED job with a CSV export. A locked job exported by mistake
  shows ✓ Exported until it is unlocked and opened.
- The export mark, lock time and certificate time ride the job to the cloud
  (the whole job is sent), so a job's ✓ follows it to another phone — and
  "Mark as not exported" is a change to the job: signed in, the next sync sends
  it, as an export does.
- "Still to export" is a transient filter, like "Locked, not exported": a
  reload returns to All.

### Next after V130
V130 = housekeeping + an honest Privacy note — the stragglers round, part 1
(Peter 16 Oct: order "housekeeping + B, then A, then C; leave D and E";
spec 1B 2A 3A 4A 5A). DEFENCE 3: mutate.js `anchorCount` — the runner aborts
an anchor found other than exactly once; 01l checks every anchor in the
normal run (on the clean tree via `PATGO_PRISTINE`), 01m guards the runner.
PAT_AUTH_KEY and ICONS_CLASSIC_KEY gone (config, load(), reset rows); 15e and
53b pin that nothing names them. `_MGR_RETURN_VIEWS` without settingsBackup.
About → Privacy rewritten (4A). Photos sheet: scroller on its body, buttons
pinned. Harness group 68 + M1177–M1190; M135, M873, M1107 retired; 67f → 68f;
M82 drops 15j. No welcome (5A).
**Next: V131 = A — certificates count as exported** for the Jobs list's
"N jobs not yet exported" line and the ✓ badges (V100 residual; Peter works by
PDF). Own spec round — the main question is what tapping the nudge does now
(today it bulk-exports CSVs). **Then C** — a long company name / address on
the certificate's top-right block (V119.1 residual): check first, fix only if
it overflows. Parked (Peter, 16 Oct): D (more focus stand-ins) and E (the 21
status banners) — wait for Peter's real-iPhone VoiceOver run-through.
Then the clean-up job (server) and Stage 13 Stripe.

### V130 residuals (known, accepted)
- The Privacy note is a stopgap (4A): it says nothing about where the cloud
  is held or for how long — the privacy + processor terms replace it.
- A phone that somehow skipped V79–V129 keeps its old mock-key or emoji-switch
  entry in storage for good. Inert: nothing names them; Factory reset removes
  every key regardless. No real phone is in that state.
- A mutation aimed at harness/mutate.js must start its `from` with "\n" (MAP
  harness note) — its own definition is otherwise a second copy and it aborts.
- The Photos sheet change is visible only with enough photos to scroll: the
  title now stays put and the two buttons stay below the photos.
- Found in V130's per-file run, PRE-EXISTING (survives on V129 too): M433
  (removal does not sync first) SURVIVED — 28d counted pull page requests, and
  a background sync started by the test's own edit lands one during the wait.
  28d now proves ORDER (the pull's page before the job's check read); M433
  caught. If Peter's V128/V129 sweeps showed it, this is why.

### Next after V129
V129 = VoiceOver's leftovers from V123 (Peter 15 Oct: 0B, then 1A 2A 3A 4A —
"finish off the straggly bits so we are tidy before server code and stripe").
feedback.js `FOCUS_STAND_INS` / `focusStandIn` / `focusControl` (MAP rule 24);
report.js quick-adjust chips wired by id, focus back after `rebuild(qaAction)`;
aria-pressed on six pick-one groups (+ `_applyBugSheetDOM` in place). Harness
group 67 + M1156–M1176; 66f split (release checks → 67f); M1072, M1137 retired.
Next (Peter, 15 Oct): a STRAGGLERS round — gather the small open items from the
residual lists below into one short queue and let Peter pick which are worth a
release, before the clean-up job (server) and Stage 13 Stripe. V123's
VoiceOver leftovers are closed by V129 (its residuals list below is history).

### V129 residuals (known, accepted)
- Not yet heard with VoiceOver on a real iPhone by Claude: the harness proves
  where focus goes and what is pressed; headless Chromium proved the chips and
  the form heading take focus with no scroll and no console errors. Peter's
  run-through (4A) covers V123 and V129 together.
- Stand-ins exist for + New job and its Cancel only. Any other control that
  swaps itself for something else on the same screen still lands on the screen
  title; add it to `FOCUS_STAND_INS` when found.
- The sort / status / lock filters are native lists (select) — VoiceOver reads
  their value already; untouched.
- Own certificate colours (no theme matching): no theme chip pressed — correct,
  none is chosen.

### Next after V128
V128 = the stale-phone check (Stage 12, the clean-up job's phone side; Peter
14 Oct: 0A 1A 2A 3A 4A 5A). sync.js section "the stale-phone check" (MAP rule
27); snapshots.js `snapshotBeforeCloudCheck`. Harness group 66 +
M1109–M1154; 65f split (release checks → 66f); M1060, M1106 retired; nine
anchors re-aimed (M149 M164 M205 M207 M208 M265 M266 M376 M463); fixtures in
17 18 19 20 21 23 38 write up-to-date states (fixture.js `syncCurrent`).
Next candidates: the clean-up job itself (server — an Edge Function on a
schedule; own spec round, with the questions below); Stage 13 Stripe (needs a
Stripe account and a price from Peter); V123's VoiceOver leftovers; Tutorials
(PN); About/Privacy once the terms exist.
For the clean-up job's spec round (raised by V128):
- It must never clear a marker younger than SYNC_MARKER_DAYS (365) — the
  phone's 274-day check depends on it. Keep the number in config.js and the
  server job together.
- R7 (7-year retention): to a stale phone, a row removed for age looks
  deleted, so an unchanged job that old would be removed from the phone too.
  Decide whether retention should reach phones (probably yes — 7 years) or
  leave a marker instead of removing the row.
- A phone that knows nothing in the cloud (a restored backup on a new sign-in,
  a reset sync state) re-sends every job it holds; after markers are cleared,
  a deleted job comes back without a question (today its marker asks). Options:
  keep job markers for good (they are ~200 bytes), or refuse such uploads
  server-side.

### V128 residuals (known, accepted)
- An account whose EVERY row was deleted elsewhere over a year ago reads as an
  empty list, which the check treats as a failed read: that phone's sync waits
  with "That check couldn't finish". Way out: Reset this phone (sync starts
  fresh). Rare by construction; safer than believing an empty answer.
- A photo still on this phone whose cloud row is gone stays noted as in the
  cloud (1A: nothing removed from the phone, never re-sent). It shows as safe.
- A job gone from the cloud while open on screen waits until it is left, like
  any delete arriving (7A).
- A run held open by a question uses the check it made up to an hour earlier.
- The server job does not exist yet, so on today's servers the check only
  ever finds rows missing for some other reason (none expected). Proven
  against the fake server and in a browser, not on a real iPhone or real
  Supabase — the keyset paging relies on Postgres ordering text the same way
  for ORDER BY and `>` (it does, by one collation).

### Next after V127
V127 = your plan: trial end, grace, the lock (Stage 12, R8 phone side; Peter
14 Oct: 0A 2A 3A 4A 5B 6 8B 9A 10A 11A). New optional file plan.js; the gate
on every way to start a job, log a test or make a certificate (MAP rule 26).
Harness group 65 + M1073–M1108; 64f → 65f; M1030 (V124's About line) and
M1071 (V126's welcome) retired.
Decided for launch (Peter, 14 Oct — roadmap): the product site requires an
account AND a subscription, through Cloudflare; the free GitHub site is
removed or made private. Those close the two holes below.
Next candidates: Renew to a payment page (Stage 13 — Stripe; set
PLAN_RENEW_URL, and the webhook sets `active`/`lapsed`); server-side refusal of
a lapsed account's uploads (RLS — with Stage 13); the account-required gate on
the product site + sign-up (launch release); V123's VoiceOver leftovers;
Tutorials (PN). Outstanding (Peter): Supabase Pro + production project, ICO
fee, privacy + processor terms.

### V127 residuals (known, accepted)
- Signing out removes the lock (no account, no plan), and the free site needs
  no account. Closed at launch, not before (Peter's launch plan above).
- The phone enforces it; the database does not yet. A locked phone still syncs
  (on purpose: nothing new can be logged, and the cloud copy stays current);
  a modified copy of the app could log and upload. Stage 13 adds the server
  side.
- Locked also refuses EDITING an item through the entry screen (saveItem is
  the backstop for both). Job settings edits, deletes, moves to an existing
  job, CSV import and Restore are not refused — they are the engineer's own
  records coming and going.
- No sheet at the moment of locking: the Jobs list line says it, and any
  refused tap explains. The logging screen itself shows no line — opening a
  job looks normal until a button is tapped.
- The start-up sheet waits for a quiet Jobs list: a phone with no jobs opens on
  the New job form, so its sheet shows at the next return to the front.
- Renewing lifts the lock at the next plan read: every start online, back to
  the front after 6 hours, sign-in, or Settings → Cloud → Check connection.
  Until Stripe, that is Peter setting the plan in Supabase.
- A phone that has never read its plan (signed in on V126, offline since) has
  no record and no lock until its first read online.
- Not run on a real iPhone by Claude. Renew's email uses the same mailto
  route as the problem report (proven on iOS).

### Next after V126
V126 = a first visit never reloads itself (Stage 12; Peter 14 Oct, 0A 1A 2B).
The V125 residual below, fixed: a service-worker takeover reloads only a page
that loaded under a worker or asked for the update (boot.js
`updateShouldReload`); sw.js still claims. One-line What's new (2B). Harness
group 64 + M1061–M1072; 63f → 64f (exportall's standing checks kept as 63g);
M992 retired; the service-worker stub now records and dispatches listeners
(`opts.navigator.swController` = loaded under a worker). Next candidates
(unchanged): lapse handling (R8 — needs an SQL decision on what "lapsed" means
before Stripe: the app only reads `plan` / `trial_ends_at`); V123's VoiceOver
leftovers; Tutorials (PN). Outstanding (Peter): Supabase Pro + production
project, ICO fee, privacy + processor terms.

### V126 residuals (known, accepted)
- Not run on a real iPhone by Claude. Headless Chromium with a real service
  worker: V125 navigated twice on a first visit, V126 once (controlled, no
  console errors); Refresh after an update on a first-visit page reloaded into
  it; an update put in from a second tab reloaded both tabs.
- A first-visit page left open while ANOTHER tab puts an update in is not
  reloaded (it never loaded under a worker and never asked). It keeps running
  the page it fetched from the network; its next open is on the new version.
  Two tabs of a brand-new install, one updating within the same visit — rare.

### Next after V125
V125 = Export everything (Stage 12; Peter 14 Oct, 0A 1A 2A 3A 4A 5A 6A).
Settings → Backup & Restore, top: one zip of everything on THIS phone — backup,
a CSV per job, the certificates already made (same numbers, none issued), the
photo file (tick, on), Read me. Not "exported" (5A); a completed save resets
the backup reminder. New file exportall.js (optional). Harness group 63 +
M1032–M1060; 62f → 63f; M968 retired; group 08's clock leak fixed. **V125 is
the first release delivered by V124's self-update** — the deploy step is "open
the app on the Jobs list and leave it a few seconds". Next candidates: lapse
handling (R8 — the warning and export offer; the deletion itself is the
scheduled clean-up job, server code); V123's VoiceOver leftovers; Tutorials
(PN). Outstanding (Peter): Supabase Pro + production project, ICO fee, privacy
+ processor terms.

### V125 residuals (known, accepted)
- Not run on a real iPhone by Claude. Headless Chromium made a real zip with
  real jsPDF certificates (see the handoff); the Files app, the share sheet and
  iPhone memory are Peter's checklist.
- The photo file is built whole in memory, as Export photos always has been. A
  phone with a very large photo store could run short: untick photos and use
  Export photos on its own; a streamed photo folder could come later.
- Certificates are rebuilt from the job and the report settings as they are
  NOW. A job edited after its certificate went to the client comes out as it is
  now, with its old number. Said in the Read me.
- Certificates show only the photos on this phone (4A); cloud-only photos are
  not fetched.
- Store-only zip, no Zip64: past 4 GB or 65,535 files it refuses ("Couldn't
  make the file") rather than writing a broken one. Far beyond any real phone.
- A big file may be too large to email — the ready sheet says to save it to
  Files or a cloud drive.
- ✅ FIXED V126. Found in the V125 browser check, PRE-EXISTING (not V125): on the very first
  visit the new worker's `clients.claim()` fires `controllerchange`, and
  boot.js reloads the page once (~1 s in, during the setup wizard). Harmless so
  far — nothing is typed yet — but a fresh install shouldn't reload. Fix idea:
  only reload on `controllerchange` when the page already had a controller
  (or after a SKIP_WAITING we sent). Its own small release; needs a spec line.

### Next after V124
V124 = friendlier updates (Stage 12; Peter 14 Oct, 0A 1A 2A 3A 4A). The app
looks for a new version on launch, on every return to the front (once a minute
at most) and hourly while in use (riding a touch — no timer); it puts the
update in by itself only at the safe moment on the Jobs list (MAP rule 25),
elsewhere the banner names the version and the engineer taps Refresh. No
switch (4A). Harness group 62 + M993–M1030; 61f → 62f; M955 retired. **From
V125 the deploy step is "open the app on the Jobs list and leave it a few
seconds"** — V124 itself arrives the old way. Next candidates: "Export
everything" (backup + every CSV + every certificate PDF — the base for lapse
handling, R8); V123's VoiceOver leftovers. Outstanding (Peter): Supabase Pro +
production project, ICO fee, privacy + processor terms.

### V124 residuals (known, accepted)
- Not seen on a real iPhone by Claude. The harness proves when it looks and
  when it reloads; headless Chromium proved the real worker answers its version
  and the banner names it (see the handoff). What iOS does on return from the
  background is Peter's checklist from V125 on.
- GitHub Pages' CDN keeps a file for ~10 minutes, so a look in the first
  minutes after a commit can still be told "nothing new". The deploy wait stays.
- × hides the banner until the next update is found or the app reloads; the
  update itself still goes in at the safe moment (2A).
- A search typed on the Jobs list blocks the self-update until it is cleared
  (nothing typed is ever thrown away) — the banner still shows.
- If SKIP_WAITING is sent and the reload never comes (the worker died), the
  safe moment won't try again this app session; Refresh still works.
- Harness: group 08's fake clock (`Date.now` replaced for the scanner tests)
  is never put back, so every later group runs on it — found when 62's "never
  touched" (0) read as 2 s ago. 62 and boot.js now treat 0 as never; group 08
  should restore the real clock (its own small harness fix, no app change).
  **Fixed V125**: group 08 restores the real `Date.now` (try/finally); 63a checks.

### Next after V123
V123 = VoiceOver keeps its place — focus after a redraw (V120 4A; Peter 14 Oct,
1A 2A 3A 4A). Same screen → the tapped control; new screen → its title
(#screen-title, MAP rule 24); sheet opens → its title; closes → its opener;
anything that logs → the screen title, never the button (2A). Quick Pick and
Multi Pick tiles carry aria-pressed (4A). Harness group 61 + M969–M992;
60f → 61f. **Stage 12's accessibility work is complete.** Outstanding (Peter):
Supabase Pro + production project, ICO fee, privacy + processor terms.

### V123 residuals (known, accepted)
- Not checked with VoiceOver on a real iPhone by Claude: the harness proves
  where focus goes; headless Chromium proved no ring after a tap, a ring for a
  keyboard Tab, no scroll jump, no console errors. Peter's checklist covers
  VoiceOver itself. If iOS reads the title but not "Logged: …" after PASS, the
  next step is a longer announcer delay (60ms now).
- + New job opens the form in place and its button goes, so VoiceOver lands on
  the Jobs title (control gone → heading), not on the form's "New job" heading.
  One swipe down. Could special-case later.
- The certificate preview's quick-adjust chips rebuild the preview in place
  (report.js rebuild), outside render(): focus is not put back on the chip.
- Other pick-one buttons (status filters, segment switches other than Text
  size) still show their chosen state by colour only — 4B, not taken.
- Android Chrome focuses a tapped button natively; a REFUSED PASS (no type or
  location) leaves focus on PASS there, as before V123 (no redraw happens).
- A redraw nobody tapped for, with nothing focused before it (a sync, a
  timer), leaves VoiceOver where it is — deliberately.

### Next after V122
V122 = Sessions are now called Jobs — the V114 4B rename (Peter 14 Oct,
1A 2A 3A 4A 5A). Every visible word says job; list "Jobs", "+ New job",
"Job settings" (button and screen); nameless jobs "Job N", saved names left
alone; "session" kept as a hidden search word + one Glossary line. Code names,
storage keys and the cloud table unchanged (MAP rule 23). Harness group 60 +
M956–M968; M907 retired. **Next: V123 focus after redraw** (V120 4A — agreed
14 Oct to follow straight on; the screen headings it lands on are now final).
Outstanding (Peter): Supabase Pro + production project, ICO fee, privacy +
processor terms.

### V122 residuals (known, accepted)
- Jobs already saved as "Session N" keep that name (4A) — it shows on the
  list, the certificate and the CSV file name. Rename by hand in Job settings.
- Code comments still say session in many places (not visible; left alone).
- The About changelog's V122 line and the What's new sheet say "Sessions are
  now called Jobs" — allowed history (60a ALLOW, 51e EXPLAINS); the About line
  rolls off at V125, and 51e's allowance should go with it.

### Next after V121
V121 = the accessibility pass, part 4 of 4 — the last: text size (Peter 14 Oct,
1A 2A 3A 4A 5A). Settings → Theme & Sound → Text size: Standard / Large /
Larger (100/115/130%); Standard identical to V120 (px → rem proved
byte-for-byte). Pinch-zoom left off (4A). Harness group 59 + M937–M955; 58f's
release lines → 59f; M897 retired. **The accessibility pass is done.** Next
candidates: the focus-after-redraw release (V120 4A) if wanted before launch;
the Jobs rename (4B). Outstanding (Peter): Supabase Pro + production project,
ICO fee, privacy + processor terms.

### V121 residuals (known, accepted)
- Not seen on a real iPhone by Claude: measured in a headless phone-sized
  browser (see the handoff's entry-screen check). Peter's checklist covers it.
- Five symbols stay fixed (the ticks on job/photo tiles, the photo ✕, the
  polarity box) — they sit in fixed-size circles.
- The iPhone's own Settings → Larger Text is not followed (1A chose the in-app
  setting; 1C "Match my iPhone" was the offered alternative if wanted later).
- Pinch-zoom still blocked (4A). If ever allowed: the notes box and two
  other 15px fields must go to 16px first or iOS zooms on every tap into them.
- Fixed-height boxes (date fields 44px, icon buttons 40–44px) don't grow; text
  inside them grows. Measured fine at Larger on the screens checked.

### Next after V120
V120 = the accessibility pass, part 3: screen readers (Peter 13 Oct, 1A 2A 3A
4A 5A). Invisible to sighted use (Peter asked; confirmed). One announcer
(#sr-announcer) speaks every pop-up; one item logged speaks "Logged: Kettle,
pass. Item 14."; 74 unnamed fields named; the job-select ticks read; en-GB.
Harness group 58 + M917–M936; 56e and 57d's release lines → 58f; M916
retired. **Next: V121 text size and zoom** (fixed px + `user-scalable=no`), the
last of the pass. Outstanding (Peter): Supabase Pro + production project, ICO
fee, privacy + processor terms.

### V120 residuals (known, accepted)
- **Focus after a redraw (4A, backlogged):** most taps rebuild #app, so
  VoiceOver's cursor goes back to the top of the screen. Fixing it means
  putting focus back on the tapped control or the screen heading on every
  render — touches nearly every screen; its own release, after V121.
- Not checked with VoiceOver on a real iPhone by Claude — the harness proves
  the markup and the announcer's timing, not what iOS reads. Peter's checklist
  covers it; if the polite announcer is not read on logging, the next step is
  a longer delay before the text lands (60ms now), not role="alert".
- The 21 role="status" banners rendered inside #app (backup, reminders, lock,
  calibration…) are unchanged. They are rebuilt with the screen, so VoiceOver
  may read them on arrival or not at all; they were not reported.
- The 143 existing aria-labels were not re-audited one by one — the V120 sweep
  (58e) checks every FIELD has a name, not that every existing label is apt.
- Batches speak only the existing pop-up ("Added 5 items — Desk PC setup",
  "Added 3 more") — no type or result detail (2A covered single items).
- The Quick Pick buttons' selected state (which type is chosen) is shown by
  colour only; not in 3A's scope (fields + ticks). Candidate for the focus
  release.
- Tour example screens: role="img" with "Example screen: <slide title>"; their
  pretend fields are excluded from 58e by class (tour-input).

### V119.1 hotfix (13 Oct, Peter 1B 2B 3A 4B)
CSV Site column always just the site (1B); certificate details wrap in their
column (3A); file name {site} unchanged (2B). Cache pat-v119-1 only. Harness
group 57 + M910–M916. **V120 is still the screen-reader pass** (4B), then V121
text size.
Residuals: with the Client column hidden (default) the client is not in a CSV
at all, and re-importing that file makes a site with no client (1B, accepted —
show the Client column to keep it). A single unbroken word wider than its
column is split mid-word by jsPDF (rare). The company name/address block at the
top right of the certificate was not changed — not reported, not checked for
very long text.

### Next after V119
V119 = the accessibility pass, part 2: coloured words (Peter 13 Oct, 1A 2A
3A 4A 5A 6A 7A). The pass is now four releases (1A): contrast greys (V118),
coloured words (V119), **screen-reader announcements and labels (V120), then
text size and zoom (V121).** Words have their own shades (--pass-word /
--fail-word / --accent-word); buttons, icons and borders keep --pass / --fail
/ --accent (2A, 3A). Harness group 56 + M898–M909; 55e → 56e. The six V118
known defects are gone (55d no longer measures button colours as text). No
welcome (6A). Outstanding (Peter): Supabase Pro + production project, ICO fee,
privacy + processor terms.

### V119 residuals (known, accepted)
- Icons and large display text keep the brand colours (3A): the dark Settings
  icons are 3.98:1 on cards (icons need 3:1). Listed in harness 56's
  BRAND_KEPT; a new icon on a brand colour must be added there or 56c fails.
- Light green words on the yellow warning card are the tightest pair, ~5.0:1
  (fine). Dark red and blue are tightest on the grey note box / blue tint, 4.63.
- The PASS button itself (V118 4C) is unchanged: dark 2.28:1, accepted.
- Text size (fixed px, user-scalable=no) — V121, last of the pass.
- ~~M82's 15j tag (V118 residual) still stands~~ — dropped V130.

### Next after V118
V118 = the accessibility pass, part 1: contrast (Peter 13 Oct, 1A 2A 3A 4C 5A
6A, then A). Both greys pass 4.5:1 on every text surface in both themes (light
#545c6b / #656e7c, dark #bcc6d5 / #a2aebe); the PASS button left (4C); no
welcome (5A); harness group 55 measures every text colour from the live
stylesheet (6A); M891–M897; 54e → 55e. **Next: the rest of the pass (2A) —
screen-reader announcements and labels, then text size and zoom — plus the
coloured words below (A: "V119").** ⚠ For V119's round: the coloured words
are contrast and the announcements are markup — one concern each says two
releases; offer the split. Outstanding (Peter): Supabase Pro + production
project, ICO fee, privacy + processor terms.

### V118 residuals (known, accepted)
- ~~Coloured words short of 4.5:1~~ — FIXED V119 (word shades, group 56).
- The PASS button itself (4C): white on green is 3.30:1 light (passes for its
  large bold label) and 2.28:1 dark (doesn't). Accepted by Peter.
- ~~`var(--muted)` used twice, never defined~~ — FIXED V119 (5A, now --text-muted).
- Text size: every font size is fixed px (302 of them) and index.html's viewport
  has `user-scalable=no`, so neither the iPhone's Larger Text nor pinch-zoom
  works. That is the last release of the pass (the entry screen's room is the
  risk).
- ~~M82's tags say 15j, but 15j cannot see its break~~ — TAG DROPPED V130 (09w and
  the release group catch it).

### Next after V117
V117 = the Settings page split (Peter 12 Oct, 1A 2A 3A 4B 5B): Report Settings
→ Company & Branding + Certificate Content; Quick Pick Items left alone (2A); the
preview's Edit report settings still opens the first half (3A); a short welcome
anyway (4B); the Logging group's 8 rows left as they are (5B — offered as a
second group split, declined). Harness group 54 + 21r, M879–M890; 51g retired;
53d → 54e. **Next: the rest of Stage 12.** Outstanding (Peter): Supabase Pro +
production project, ICO fee, privacy + processor terms (and the About/Privacy
wording from them).

### V117 residuals (known, accepted)
- The certificate preview's "Edit report settings" and the Reports list's
  settings button both open Company & Branding (3A); what to include is one row
  further, on Certificate Content.
- The Logging group still has 8 rows (5B). If it grows again, the split offered
  in the V117 round was: Quick Pick & Lists / Testing Tools.
- The two halves share the Save button's id and action (settings-report-save);
  49a counts it twice on purpose.

### V116 residuals (known, accepted)
- ~~`ICONS_CLASSIC_KEY` stays in config.js only for load()'s delete~~ — REMOVED V130
  (2A), with PAT_AUTH_KEY, both reset rows and both clean-ups; 53b / 15e pin it.
- 52c's "the sweep can see an emoji" control now swaps icon() for a stand-in
  (it used the switch). Same proof, no app code needed for it.

### Earlier: V115
V115 = line icons app-wide (spec 8A 9A 12A 13A 14B, round 1A 2A 3A 4A): one new
file icons.js + icon(name); every emoji used as an icon is a Lucide line icon;
Settings icons in --accent; button rule applied; banners icon-first outside the
escaped words; empty states grey, wizard blue; temporary Classic emoji switch;
welcome rolled; harness 52, M851–M872.
V116 removed the Classic emoji switch (above).

### V115 residuals (known, accepted)
- ~~Classic emoji icons (14B) approximate~~ — moot: switch removed in V116.
- Delete buttons not on the spec's list stay plain words: the photo strip's
  small Delete on each thumbnail, Overview's "Delete selected", and red final
  confirms (as the rule says). Trash added to In the cloud's Delete… and Manage
  Photos' preview Delete, the same kind as the listed ones.
- The share glyph is Lucide's current share (path drawn slightly differently
  from the v10 copy) — same shape at phone size.
- Descriptions draws a pencil per row (~140 small SVGs, ~45 KB of markup on that
  page). Fine on a phone; if it ever feels slow, one shared <symbol> + <use> is
  the fix, not a return to emoji.
- The walkthrough (tour) mock screens follow the new icons, including the
  backup mock's arrows.
- Plain-text places keep characters by design: PDF certificate (polarity ✓ →
  "Yes" on the PDF), CSV, copied/emailed text, tooltips, confirm messages.

### ~~V115 — line icons across the whole app~~ — SHIPPED IN V115 (locked spec kept below for reference)
Decisions: 8A line icons replace emoji used as icons, whole app, own release ·
9A/12A Lucide (ISC; keep its licence notice in the icons file) · 10A V114 changed
no icons · 13A Settings-list icons in --accent (#2563eb / #3b82f6) · 14B a
"Classic emoji" switch in Theme & Sound for V115 ONLY — remove at V116 unless
someone needs it.
Build: one new file (icons.js) holding the SVGs used + one helper (icon(name));
every icon goes through it, so 14B is the helper choosing emoji vs SVG. Icons
take currentColor. Button words never change meaning; icons aria-hidden. The
existing SHARE_ICON_SVG (csv.js) is already Lucide-style — fold it in. New file
→ index.html + sw.js ASSETS, load order before render files.
Button rule (from the V114 round): icon only where it helps spot the action —
upload = export/share/upload, download = import/download, cloud-download =
from the cloud, trash-2 = delete/remove/clear, rotate-ccw = reset to defaults,
rotate-cw = rebuild/run again, refresh-cw = refresh/reload; a button that opens
another page shows that page's icon + chevron-right; everything else plain
words; red final-confirm buttons plain. Changes vs today: "＋ New" → "+ New";
"✎ Rename" → plain; CSV Columns Reset gains its icon; Backup & Restore and photo
export/import arrows swapped (export = upload, import = download); Jobs on This
Phone / Manage Photos (×2) / Retest Reminders / Account buttons gain ›; Clients'
three Delete + Report templates Delete + Manage Photos / Cloud Storage Delete gain
trash; Manage Photos "Download" gains cloud-download; "Save current settings as
template…" loses its icon (💾 is Backup's); "Remove from phone" stays plain.
Swap list (emoji → Lucide), from the "PATGo Icon Sets" comparison page:
Pages: ☁️ cloud · 👤 user · ⚡ zap · ⚠️ triangle-alert · 🔬 gauge · 🧰 layers ·
📝 list · 🏷️ scan-barcode · 📄 file-text · 📊 table · 🏢 building-2 · 🔔 bell ·
🎨 palette · ⏰ alarm-clock · ⚙️ settings · 🧮 calculator · 💾 database (Data
group) / save (Backup & Restore) · 📦 hard-drive · 🧹 eraser · 🖼 images ·
🛡 shield-check · 🔁 arrow-left-right · ℹ️ info · 📖 book-open · ✉️ mail ·
🔄 refresh-cw · 💳 credit-card.
Actions: ⬆ upload · ⬇ download · ☁ cloud-download · 🗑 trash-2 · ↺ rotate-ccw ·
↻ rotate-cw · ✎ pencil · ✍ signature · ＋ plus · ↶ undo-2 · ⎘ copy ·
📋 clipboard-list · 📷 camera · 📍 map-pin · 🔍 search · ⏭ skip-forward · share.
Marks: 🔒 lock · ✓ check · ✗ ✕ x · 🕘 history · ⏱ timer · 💡 lightbulb ·
▦ layout-grid · 📱 📲 smartphone. One-offs: 🐞 bug · 🧭 compass · ✨ sparkles ·
🎉 party-popper. Chevrons: ‹ chevron-left · › chevron-right · ▾ ⌄ ▼ chevron-down
· ▲ chevron-up. Stay as text: → in sentences, ≤ ≥ Ω, ● ○ (bug sheet dot);
PASS/FAIL colours unchanged.
Spec round (12 Oct, Peter "1A 2A 3A 4A"): 1A icon at the start of a banner or
note, same colour as the words (toasts had none); 2A empty states large line
icon, soft grey; 3A wizard large line icons in PATGo blue; 4A "Classic emoji
icons" with "Shows the emoji the app used before V115. Temporary — it goes in a
later update unless you need it."

### ~~Settings pages too crowded — split before launch~~ — DONE V117 (Report Settings split; Quick Pick Items left, 2A)
Report Settings (long: company, logo, colours, file name, numbers, templates,
what to include, retest, declaration, signature) and Quick Pick Items (presets +
items + Smart Quick Pick). Structural release of its own (no behaviour change),
next — V117 (Peter, V116 3A), before launch. 5A: Smart Quick Pick's switch stays with Quick Pick
Items whatever the split.

### V114 residuals (known, accepted)
- ~~The app outside Settings still says session in places~~ — DONE V122 (every
  visible word says job; Settings, the Glossary and 51b followed).
- ~~About → Privacy still says the app makes no network calls~~ — STOPGAP V130 (4A):
  honest about the cloud copy and the update check; the terms still replace it.
- The About changelog's V112 line says "Edit session" — history, left as written;
  it rolls off at V115.
- Data defaults (item types, fail reasons, CSV column headers) keep their Title
  Case — they are the engineer's own lists and certificate text, not Settings
  headings.

### From the V113 round (Peter, 11 Oct) — for Stage 16/17, not before
- **Office editing.** Owner, Team leader and Office will need to EDIT others'
  jobs. Not in V113 (6A): it arrives with the audit trail (Stage 17), as one
  more rule; nothing in V113's structure changes for it.
- **Engineer mistakes.** Engineers can't delete from the cloud in a team (12A).
  Peter: "if they make a mistake with a job we may have to think about that" —
  an engineer can still edit their own job (fix items, remove items); only
  wiping the whole job / a photo is refused. Stage 16 decides what the phone
  does when refused (likely: off this phone only, cloud copy kept, the owner
  told) and whether a single photo removed mid-job counts as a wipe.
- **Assigned, pre-filled jobs.** Peter envisages office / team leader / owner
  creating jobs, part pre-populated, and assigning them to engineers — the
  roadmap's Stage 17 "office-prepared jobs". Needs: a job created by one person
  for another (today a row's writer is its owner — `user_id`), so the spec round
  decides whose `user_id` an assigned job carries and how the engineer gets to
  write to it.
- **Leavers (R5).** A leaver's membership is ended, never their login deleted
  (they may have their own business — 3C). Their phone still holds local copies
  of the business's jobs and its sync will be refused for them: Stage 16 decides
  what that phone does.

### From the V112 browser test (11 Oct) — backlogged at 6A
- **About / Privacy wording is out of date.** About says "Nothing is uploaded,
  no account needed"; Privacy says "The app makes no network calls after the
  initial install". Both untrue for a signed-in (sync) user. Write the final
  wording from the privacy + processor terms (outstanding), not twice
  (render-help.js, settings About).
- **CSV import "Merge into existing session" appends every row, duplicates and
  all** (csv.js `commitImportedSession`): importing the same file twice doubles
  the job, with repeated asset numbers on the certificate. At least warn ("N of
  these match items already in this job").
- Smaller, seen in the same test (not specced): the job card's "3 fail" wraps to
  a second line at 375 px; copying the CSV to the clipboard marks a job
  "Exported"; the branding step's company placeholder reads "e.g. Birchley PAT
  Services"; the merge does not update the job's `lastModified`; tapping outside
  the Site notes sheet discards typed notes without asking (2B, not taken);
  Settings Save buttons sit at the bottom of long pages (1C — fold into the
  settings menu redo).

### V113 residuals (known, accepted)
- Only the database knows about businesses. The phone has no team screens, no
  "working for…" choice (Stage 16), and every person has exactly one business.
- A refused cloud delete (an Engineer in a business of more than one) has no
  phone handling yet: the sync would report an error each run. Cannot happen
  until Stage 16 adds a second member.
- An Engineer can still empty their own job by EDITING it (remove its items);
  only the delete itself is guarded. Edits of that kind are the audit trail's
  job (Stage 17).
- Records (clients, sites, presets…) are not delete-guarded: they are the
  person's own lists until Stage 16 makes clients and sites the business's.
- A photo FILE's delete is judged by its photo row's business, or the person's
  default business when no row names it (paths carry no business). Fine while
  everyone has one business; revisit with "working for…".
- The isolation test does not add photo files (Supabase won't let SQL remove
  them), so the file DELETE guard is checked by v113's O9 (the rule is there)
  and was proved in a local Postgres, not by isolation-test.sql.
- Each read rule calls a small database function per row. Fine at today's
  volumes; Stage 12/13 should measure a big account's pull on Pro.
- A login with no work left still leaves its (now empty) business behind when
  deleted — harmless; Stage 12's clean-up job can remove empty businesses.

### V112 residuals (known, accepted)
- The guard covers the on-screen Back arrow only. Leaving by "Refresh" on the
  update banner, or the app being closed, still drops unsaved typing (a
  standalone PWA has no browser Back; nothing else leaves these pages).
- On Report Settings the template sheets, logo and signature save instantly as
  before; Discard keeps them (they are already saved). Discard re-reads saved
  settings, so it also drops any in-memory-only report change made elsewhere
  before the page was opened (none known).
- Multi Pick's Quick Pick tile pickers are compared as shown; a value fixed up by
  the page's own clash rule (`mpQpPicked`) counts as a change, which it is.
- Group 49 fills boxes as the browser would (the stub does not parse values);
  the paint wiring itself is proved by 49b and by M797.

### V111 residuals (known, accepted)
- ⚠ A phone that never updates past V110 still reads owner-blind. Harmless
  while every business has one member; once Stage 16 lets a second member in,
  an Owner's V110 phone would pull the team's jobs as its own. Stage 16 (or
  Stage 13) needs a minimum-version check before the first invite.
- Upserts are checked for `onConflict: 'user_id,id'` only; that the row
  carries `user_id: uid` is left to the rules' write check (V113 keeps writes
  own-only, so a wrong owner is refused, not stored).
- 48 proves the phone against a server that applies NO rules (the widest read).
  The V113 rules themselves are proved only by `isolation-test.sql`.
- Photo FILES are fetched by path `{uid}/…` — already this account's own; no
  filter needed, and none is checked.

### V110 residuals (known, accepted)
- Every mutation now names its group (01k) — all 376 untagged ones were proved
  by running the named file alone with the break in place. Timed: the named file
  alone takes under a second for most (median 0.8 s, 90% under 2.5 s). Slowest:
  M132 (15x), ~60 s, because group 15 waits out timeouts — still no slower than
  the whole suite. M133 is tagged 15c, not the 45 file the search found first
  (45 catches it only by timing out, 3+ minutes).
- The register's reasons are a person's reading of the markup; 47 only checks
  each sheet has one. A listed sheet that later gains a list or user text passes
  until someone re-reads its reason (the register's header says so).
- The sheet finder reads `${var}` and helper calls one way only; a sheet whose
  scroller lives in a variable assigned in ANOTHER function would read as
  unmarked (fails safe — 47b goes red, it never goes green wrongly).
- Re-anchoring moved three mutations onto the copy their names describe
  (M150 the job upload, M263 the jobs pager, M300 the code box). The copies they
  used to break are now broken by nothing: `syncVerifyJobs`' error check
  (sync.js) and `settingsCategoryBlurb`'s locked line (render-settings.js);
  the records pager's dedupe is still M264's.
- ~~DEFENCE 3 (the runner refusing a repeated anchor) is still not built~~ — BUILT
  V130 (1B): runner aborts, 01l checks every anchor in the normal run.

### V109 residuals (known, accepted)
- The tab icon is checked by eye only (46c proves the file holds 16/32/48 and is
  wired and precached, not how it looks).
- The new home-screen icon reaches only phones that add PATGo to the home screen
  afresh; existing installs keep the icon they were given.
- `patgo-mark-128.png` (uploaded with the icon set, July) is not used by the app;
  left in place — it may serve the landing page.

### V108 residuals (known, accepted)
- Not yet tested on real phones or against the real database. The V108 SQL's own
  checks (B1–B5) and isolation 8d cover the server side.
- Sizes are approximate: a job is measured as its text (`doc::text`, the database
  stores it compressed); photos at full size, previews (~10 KB each) not counted;
  the deleted-marker rows (~200 bytes each) not counted.
- Photos with no live job (a crash mid-delete, a phone that never synced again)
  count in the photo total but belong to no job in the list; Manage Photos →
  Look in the cloud → "Photos with no job" finds them.
- Biggest jobs are judged by the job plus its photos; a job brought onto the phone
  since the read moves to "on this phone" at once (worked out at draw time).
- Reads every open: ~50 bytes a job + one row per job with photos. At SYNC_CLOUD_MAX
  (20,000 jobs) it says the totals are from the first 20,000.
- A delete from Cloud Storage re-reads after the follow-up sync run; if that run
  fails to remove the photos, the figures still count them (honest), and the next
  run removes them.
- ~~Placement: a link from the cloud tab~~ — DONE in V109 (2A, 3A: both ways in).
- Harness 25l failed once while the mutation probe ran under heavy load (M753's
  run; the same mutation re-run alone: 45i only). Green on every plain run —
  a timing sensitivity to watch in the full sweep.

### V107 residuals (known, accepted)
- Not yet tested on real phones (two-phone: delete on one, the other syncs).
- Order is rows first, photos second. A closed app or lost signal in the moment
  between the job update and the bookkeeping leaves that job's photos in the
  cloud with no job; Manage Photos → Look in the cloud → "Photos with no job"
  lists them for Delete everywhere.
- A phone that had CHANGED a deleted job and answers "keep this phone's copy"
  keeps its items, not its photos — the cloud photos were deleted, and that
  phone's rows pull removes its local copies as it does after any delete
  everywhere today.
- The review's counts come from the list as last read (⟳ Refresh re-reads).
- Deleted jobs and photos leave a small "deleted" marker row each (~200 bytes)
  so phones that were offline learn of it — see "Cloud — clear old delete
  markers" below.

### Cloud — "Save a backup file of these first" before a cloud delete (V107 5B — backlog only, NOT on the roadmap)
Peter, V107 round: put in the backlog, not the roadmap, so it doesn't delay
launch. A button on the cloud delete review that downloads the chosen jobs and
saves them as a backup file. Needs every job's contents downloaded (egress, R17)
and a backup writer for jobs that aren't on the phone.

### Cloud — clear old delete markers (Peter's question, V107 round) — belongs in Stage 12's clean-up job
Every delete leaves a marker row (jobs: emptied doc, deleted true; photos: the row,
deleted true — the files themselves are removed). ~200 bytes each; 10,000 ≈ 2 MB,
against 500 MB free / 8 GB Pro. They exist so a phone that was offline learns of
a delete; removed too early, that phone keeps its copy and could send it back.
Plan: Stage 12's scheduled clean-up job (already server code for R7/R8) also
removes markers older than ~12 months, AND phones gain a guard — one that hasn't
synced for longer than that re-checks every job it holds against the cloud
instead of trusting its fingerprints. Not a version of its own.

### From the V106 harness amendment (8 Oct) — carried in at V107
- ~~11 mutations anchor on text that occurs more than once~~ — RE-ANCHORED IN
  V110 (5B). ~~Still open: make the runner abort on a non-unique anchor
  (DEFENCE 3)~~ — BUILT V130 (1B).
- ~~The 10 s preview guard in _syncThumbUpload (sync.js) has no test of its own~~ —
  TESTED V130 (68d, M1186–M1188).
- ~~Option: mutate.js stops each suite at the first failure~~ — DONE as the V108
  harness amendment (10 Oct): bail after the first failing test file, plus the
  mutation's own test file run first. Measured: V108's 24 mutations ~20 min → 28 s;
  an older batch without group hints (M30x) 6.5 min → 1.9 min. `--full` keeps
  the old behaviour. ~~Further speed-up: add the test group to the `why` of the
  ~380 older mutations~~ — DONE IN V110 (see V110 residuals for the ones left).
- Option: move run-mutations.sh into harness/ so it versions with the repo.

### V106 residuals (known, accepted)
- Reset is local only. A signed-in phone after "Clear my work" is a fresh phone
  to sync: the last 30 days (and retests being chased) come back with clients and
  sites; older jobs stay in the cloud until opened. Removing work from the CLOUD
  is Stage 5 part 3.
- Settings that sync (presets, instruments, report setup, templates, tester in
  use) come back after "Clear work and settings" while signed in — said on the
  confirm. Per-phone settings (theme, sound, switches) do not.
- Claude's calls at the build: certificate numbering kept at the settings level
  includes prefix and padding, not only the counter; the cloud access code goes
  only at "Everything"; the RESET box is not focused on open (the keyboard would
  cover the overview).
- Reset deletes the two IndexedDB databases it knows (photos, snapshots) by
  name. A future database must be added to reset.js by hand — MAP rule 17.
- deleteDatabase at boot can be "blocked" by a connection still open elsewhere
  (another tab). The live page has already emptied both stores, so only empty
  databases can linger; they go once the other tab closes.
- Not tested on a real iPhone: the reload after the reset, and typing RESET with
  iOS auto-capitals (any case is accepted either way).

### V105 residuals (known, accepted)
- Restoring (a file or a snapshot) while signed in goes through sync exactly as
  restoring a backup file always has — V105 changes nothing there and did not
  re-test it. By the fingerprint rules (sync.js header) a restored job that
  differs from what this phone last sent reads as this phone's own change; jobs
  made after the copy and already in the cloud are not removed from it. Snapshots
  are aimed at phones that never sign in. V106's reset sidesteps the question by
  wiping the sync bookkeeping (a reset phone is a fresh phone); restores do not.
- A snapshot is taken on the first open of the (UTC) day — `todayISO()`, as the
  storage banner — so between midnight and 1am in summer it counts as yesterday.
- Snapshots live inside the app: deleting PATGo from the home screen, or the phone
  clearing its storage, takes them too. They don't stop the backup reminder.
- The safety copy is taken even with Daily snapshots switched off (Claude's call,
  flagged at the build) — say if the switch should cover it too.

### V104 residuals (known, accepted)
- A V103 phone doesn't carry the readings check settings in the settings_work
  row: if it saves its settings, the other phone's switch and earth limit go back
  to the defaults (on, 0.15 Ω). Test phones, upgraded together.
- The check runs on the readings sheet only (6A). Items already saved over a
  limit aren't marked on Review — backlog below if wanted.
- Earth is checked against one ceiling, not 0.1 Ω + R for the item's actual lead
  (2A). A per-item lead picker (length + size → exact limit) is backlog.
- "Change to FAIL" carries every reading typed on the PASS sheet, so a fail whose
  reason shows one box still saves the others (as typed, as the pass would have).
- Comma decimals ("0,5") are not read — silent, never guessed.

### V103 residuals (known, accepted)
- A V102 or older phone still treats a target job already on it as ready (no
  `_syncDestHolds`): if the original lands before the target, the moved items are
  briefly missing there until the target's row arrives. Test phones, upgraded
  together.
- Deletes from the clash step ("Keep the one already there" / "Use this one
  instead") look like ordinary deletes to another phone: if it holds the job
  whole, it may ask the "fewer items" question once, as deleting by hand does.
- An empty original after a merge (4B) stays on the Jobs list until deleted by
  hand; it still has its certificate number and `movedOut`.
- Asset numbers are matched exactly, as the per-job duplicate check always has
  (no trimming or case-folding).

### V102 residuals (known, accepted)
- A V101 phone shows a duplicated job's items twice in its own lifetime count
  (it doesn't read `copyOf`). Test phones only, upgraded together.
- Cloud-only photos fetched for a duplicate stay on the phone under the ORIGINAL
  too (that is how they are copied); clear them from the photo manager if space
  matters.
- CSV "Import as duplicate" (v30s) makes items without `copyOf`, so its copies
  still count twice — pre-existing, unchanged.
- Asset numbers repeat across the original and the copy until one is trimmed (S4
  is not built; the same-job duplicate check is per job).

### V101 residuals (known, accepted)
- A phone on V100 or older treats a moved-out job as before: the "fewer items"
  question. Answering "keep this phone's copy" puts the moved items back into the
  original, so they exist in two jobs and share photos by item id. Test phones
  only, upgraded together.
- A phone that applied a moved-out job while the job the items went to was
  CLEARED from it (on the cleared list) leaves those items in the cloud only —
  reached from the ☁ tab, as any cleared job.
- Photo rows of moved items on ANOTHER phone's IndexedDB are re-labelled when that
  phone applies the moved-out job (photosSettleJobs after a changed pull) — or at
  its next start-up. A phone still holding the original whole (held question)
  keeps them under the original until answered.
- `movedOut` keeps entries until the item comes back into the job; bounded at
  MOVED_OUT_MAX (5000) per job, oldest first.
- Lifetime stats are unchanged by a move; asset history (V61) shows each item under
  the job that now holds it.
- Stage 14 / Teams: a job made by a move has no `lockedAt` or `reportAt` (it was
  never locked or certified); the original keeps its own.

### V100 residuals (known, accepted)
- Reminders are worked out when the Jobs screen is drawn. A phone left open on
  the Jobs screen past the time shows the banner at the next repaint, not on the
  minute. Notifications while closed are Stage 14.
- (Closed V131: the "not yet exported" line, badges and Status filter now
  count a certificate made after locking, as the reminder does.)
- A V99 phone that RE-locks a job doesn't stamp a new lock time (it keeps an old
  one left from an earlier lock, or none). Test phones only, upgraded together.
- A certificate made BEFORE locking doesn't count (a job could change in between)
  — make it again after locking, or export the CSV.
- "Locked, not exported" is a transient filter: a reload returns to All.
- The 100 moment's sparks and the egg's steps are CSS transitions started from
  script (MAP rule 12); only a real iPhone proves they play. If they don't, the
  finished picture still shows.

### V99 residuals (known, accepted)
- How iOS asks for permission is not involved (no GPS), but how a home-screen app
  returns from Safari/what3words is: if iOS keeps the app alive, the sheet is
  simply still open; if it reloads, `mapPinResume` reopens it. Only a real phone
  proves both.
- V99.1: the what3words app is opened by its own link. Unproven on a phone:
  whether iOS asks "Open in what3words?" first (harmless — it counts as
  leaving), and what a phone WITHOUT the app shows (expected: nothing, then the
  website offer after 2.5 s).
- The Paste button relies on iOS's own "Paste" bubble; if the phone refuses,
  the app says "Long-press the box and choose Paste".
- 5A risk accepted: the offer covers the job title for ~4 s (nothing to tap there).
- A pin kept on a PASS (fail → PASS, Keep) shows on the Overview and in the CSV
  but never prints (Remedial actions lists fails only).
- A V98 phone that EDITS a pinned item keeps the pin (whole-item spread). A V98
  phone receiving a CSV row with Map pin shown keeps the column (unknown ids are
  kept) and exports it blank — harmless.
- The hidden Map pin column's POSITION does not sync while hidden.

### V98 residuals (known, accepted)
- The sticky Overview bar sits under the "new version" banner when that shows
  (rare, cosmetic).
- Jobs whose site text was edited BEFORE V98 keep their old site link, so they
  show the old site's notes until the site text is edited again.
- 5A: a V97 phone that edits a site sends it back without its notes and V98
  phones take that. Test phones only — upgrade both together.

### S10 readings check — SCHEDULED V104 (Peter has his CoP copy, V102 round; was parked at V96)
Spec drafted at the V96 round, not answered: 1 leakage 5 mA all classes (5th ed.)
vs 3.5 mA; 2 earth with the cord unknown — warn above 0.5 Ω (A) / 0.3 Ω (B) / no
check (C); 3 PASS sheet only vs also FAIL; 4 warning sheet with Log as FAIL (tagged
reason) / Keep PASS / Change the reading vs warning only; 5 note a kept PASS or
not; 6 switch: none / synced in settings_work (rule 36) / per phone; 7 symbols
(<, >, ≥) warn only when definitely outside. Limits found from training/maker
sources: insulation Class I ≥1 MΩ, Class II ≥2 MΩ, Class III 0.25 MΩ (least sure);
earth (0.1 + R) Ω with tolerance leeway, older kit up to 0.5 Ω; leakage 5 mA.
Peter to confirm against the book (and whether the 4th-ed 0.3 MΩ heating figure
survives). Readings off → no check. The switch lands in Logging → Test Readings.

### Settings redo part 3 (Stage 7) — the look pass — DONE V114 (wording + capitals); icons → V115; page splits → backlog above
V97 did part 2 (Backup & Restore split, Phone Storage, Logging Options, About copy).
Left: emoji icons and casing inside pages (e.g. "Clear photos from this phone",
section headings), and whether Smart Quick Pick on/off should leave Quick Pick
Items. Not chosen yet — Peter decides whether it is worth a release.
Other crowded pages seen, not split: Report Settings (long), Quick Pick Items
(presets + items + SQP).

### V97 residuals (known, accepted)
- Phone Storage's row subtitle reads getStorageStats() each time the Data list or
  search draws it — same figure the Jobs banner reads; cheap at today's sizes.
- ~~33f still opens the photo manager from Backup & Restore~~ — FIXED V130 (3A): 33f
  opens from Phone Storage; settingsBackup left `_MGR_RETURN_VIEWS` (68b).

### Visual inspection tick (PN) — postponed at V94 (11D)
Peter worried it would harm the entry screen. Placements offered at the V94 round:
A a chip on the Asset number label line (recommended — no new space); B hold PASS
for "Pass — visual only" (hidden, passes only); C mark items afterwards in Overview
select mode (no entry-screen change; could add to A); D per item type in the preset
(automatic, but edges towards S9). If revived: 4A (a "Visual only" certificate
column only when used + a hidden CSV column, import reads it) and 5A (PASS skips the
readings sheet) were the proposals. Stored as an item field only when ticked.

### V95 residuals (known, accepted)
- The fail → PASS sheet recognises a fail reason only as it is NOW in the fail
  reasons list; a reason since renamed, or typed through "Other…", is offered as
  "Clear the notes" instead (2B asks either way).
- A description fix changes jobs on this phone only. A job only in the cloud keeps
  the old spelling until it is brought down and fixed again.
- Smart Quick Pick history keeps the old spelling (renaming its keys would fight
  the highest-count merge); the new spelling learns from scratch.
- A V94 phone opening Report settings after a V95 phone switched remedial on shows
  "Other settings: Different" on a held card (it has no label for the field).
- Bulk "change to PASS" does not exist (1A, Peter: not needed); every fail → PASS
  change is one item and one sheet.

### V94 residuals (known, accepted)
- Undo of a fail whose staged photos are still being written (a tap within a
  moment of saving) could leave that photo without its item. The confirm sheet
  makes this a two-tap race; not seen in the harness.
- A V93 phone that SAVES Multi Pick settings sends the row without tiles and every
  V94 phone takes it (13A, accepted — test phones only).
- Smart Quick Pick: an undo's decrement can be outvoted by the merge when both
  phones moved (highest count wins) — harmless.
- The location count can wrap the item readout onto two lines on a narrow phone
  with the 🗑 showing (accepted at the spec round).
- ~~S4 is V95~~ — not built; see "S4" in the feature backlog (V95 round).

### V93 residuals (known, accepted)
- Search, asset history (V61) and the certificate-number skip see jobs on this
  phone only. The synced counter is the real guard against reused numbers.
  Stage 3's "asset ID already used" (S4) will need the cloud.
- A fresh phone's lifetime stats count only what is on it.
- A tracked job brought down by the retest look and removed again comes back the
  next month while its chase is on (until booked or declined) — by design.
- The cloud list is read whole on opening the tab (8A, ~200 bytes a job); at
  SYNC_CLOUD_MAX (20,000) it stops and says so.
- A job's date is editable; the window uses it as stored.
- Storage view and permanent cloud delete: Stage 5 part 3 (optional, not chosen at V94).

### V92.1 (fixed — data loss)
- A job shown 🛡, removed from the phone, was emptied in the cloud by a stale
  session tombstone (job once deleted here, then brought back). Fixed in the
  push. Cloud copies emptied before V92.1 are not recoverable (Free tier, no
  backups) unless a phone or a JSON backup still holds them.
- V93 checked the paths that read absence: tombstones (the window skips jobs
  deleted here; Bring back of one live elsewhere lets rule 32 forget it), photo
  rows (rule 24 via `_syncTakeJob`), held entries (none for jobs left in the
  cloud), `conf` (trimmed as before), stats (cleared only).

### V92 residuals (known, accepted)
- A row with a BLANK fingerprint at the cursor's boundary (the newest batch,
  re-read every run by the V83.1 pager) is downloaded again each run until any
  newer row is written. Only rows written by a V91 phone are blank; the first
  V92 push moves the boundary past them. Before V92 every boundary row came down
  every run.
- 🛡 from the list trusts the fingerprint the writing phone sent (2A, 3B). The
  contents are compared only at removal. A jsonb round trip that altered a doc
  would show as safe until someone tried to remove it — then it stays.
- Existing rows keep a blank fingerprint until they next change (no backfill);
  blank only means "download it if it's read".
- The removal check downloads each job being removed (3B) — a large tidy-up of
  many jobs is one download of each, once.

### V91 residuals (known, accepted)
- No signal: removal trusts the last read-back (3A). A job deleted everywhere on
  another phone since then is removed here too — which is what that phone asked.
- A job brought back whose instrument was deleted since prints the tester in
  use (same as any job pulled from another phone — V83 tier 3).
- Bring back lists cleared jobs by name only; no item count (it would mean
  downloading the job).
- A cleared job's `st.conf` entry is dropped on the next pull; its photos stay
  known (`ph.sent`), so the photo manager still shows them as in the cloud.
- Signed-out users see the V91 welcome sheet, which says nothing changed for them.

### V90 residuals (known, accepted)
- "Look in the cloud" reads rows and job names only while the manager is open;
  nothing is kept, so every look reads again (3A). Accounts over 20,000 photos
  see the first 20,000 (said on screen).
- Before a phone's first sync on an account the manager shows phone photos only
  (same rule as V89's badges).
- Photos of a job not on this phone can be seen and deleted, not downloaded (4A)
  — they come with their job in Stage 5.
- A photo found by the look and deleted is removed on the next sync, not at
  once. Offline, it waits like any other delete.
- Local previews are made one at a time on the phone (canvas); a big page on an
  old phone fills in over a few seconds. A photo that won't decode stays a 📷.
- No "remove photos older than X" offer — goes with Stage 4's clear-old-jobs
  offer (O4, Peter 10A).
- Harness: 25a waited one tick for the photo store and failed twice under a full
  run while building V90; it now waits up to a second (harness defect, not app).

### V89 residuals (known, accepted)
- A phone keeps photo records only for jobs it holds. A job brought back by a
  path other than the pull or "Use the cloud's copy" (none today; Stage 5's
  archive will be one) must push its id onto `st.ph.need`, or its photos stay
  unseen until the next full read.
- Previews are made on the phone from the stored photo. Photos cleared from
  every phone before V89 get one only after someone downloads them.
- A photo the phone can't decode gets no preview; retried next session only.
- A V88 phone on the account: uploads without previews, deletes only what it
  uploaded, never removes a copy deleted elsewhere. Test phones only.
- Download on mobile data is not limited (iPhone can't say whether it's on
  Wi-Fi); the tile and the certificate prompt show the size first.
- Turning Photos ON from the report preview's quick-adjust chip does not ask
  about cloud photos; it prints what is on the phone (the prompt runs at
  "Produce report").
- The Sync page's photo line counts photos of jobs on this phone only.

### V88 residuals (known, accepted)
- ~~A phone deletes only the cloud photos IT uploaded~~ — V89 (5A): any phone
  that knows a cloud photo can delete it. A job deleted while NO phone knows its
  photos still leaves them — Stage 5's review-and-delete path is the tidy-up.
- Uploads happen only while the app is open (web apps can't upload closed), on
  any signal: an iPhone won't say whether it's on Wi-Fi.
- A V87 phone on the same account neither uploads photos nor deletes them.
  Test phones only; both go to V88.
- A photo whose job is held for a decision waits until the question is answered.
- Photo mirror unreadable (IndexedDB broken): while signed in, nothing can be
  cleared as old. Sign out to clear, or fix the store.
- Photo deletes write the ledger directly (`saveTombstones`); a refused write is
  logged and the entry rides the next save().

### V87 residuals (known, accepted)
- Android description list (field report): fixed on the likeliest cause — the
  keyboard hid without a blur — NOT reproduced on hardware. If it recurs, get
  the phone model/Android version and what was on screen.
- Date pickers (`<input type="date">`) display in the phone's own format; the
  app cannot change that. Stored and printed dates are UK.
- Refused writes: sessions/settings/SQP/descriptions savers are guarded; the
  other ~40 direct writes are covered only when they happen inside a TAP (the
  dispatcher's catch). Writes from timers or async paths (sync pull saves,
  photo callbacks, reminder stamps) still throw to the console — the next tap's
  save shows the sheet. Guard any new hot-path saver explicitly.
- Storage % counts UTF-16 (2 bytes/char) against ~5 MB — conservative on
  browsers that count characters. Unchanged from v11.
- Protection status is asked fresh each launch, never stored.
- Day-first file names don't sort by date in a folder (Peter's choice, V87).

### Cloud track — V93: fresh phone + the cloud tab; next field batch A
V78 ledger → V79 sign-in → V80 push → V81–V81.4 pull → V82 clients + sites →
V83 instruments + presets + tester in use → V83.1 pager fix → V84 report
settings + templates + certificate counter → V85 the cloud pages moved to
Settings → Cloud (code 1111, remembered per phone) → **V86** general settings
(engineer + switches, fail reasons, descriptions, CSV, Multi Pick, Smart Quick
Pick history) → V87 field release → **V88** photos UP (one way, isolation 4c/4d +
7a–7d) → **V89** photos DOWN, only when asked (rows, previews, ☁ tiles,
certificate prompt, deletes from any phone; isolation 4e/4f) → **V90** the
photo manager (Settings → Backup → Manage photos: phone + cloud, Look in the
cloud, remove from phone, download, delete everywhere, orphans; no SQL) →
**V91** safe in the cloud (read-back fingerprint, 🛡, Jobs on this phone, remove
/ bring back, tidy-up offer, two-step delete everywhere; no SQL) → **V92** the
lighter pull (`sessions.fp`) → **V93** the 30-day window, the monthly retest look
and the Jobs screen's ☁ In the cloud tab (counts columns + photo-count view;
isolation 8a–8c). Next (roadmap v4.6): Stage 5 part 3 (storage view / permanent
delete) if wanted, then field batch A.
Every cloud release runs `supabase/isolation-test.sql` (all PASS) before
promotion to `Release` — all PASS at V84 incl. 6a–6d. V85 changed no SQL.

### Cloud — V85 residuals (known, accepted)
- The access code is readable in public source (config.js). A curtain for free
  users on the shared test address, not protection — that stays
  `shouldCreateUser: false` + RLS. Remove the code at commercial launch.
- Free users on the GitHub Pages address now SEE a "Cloud" row (1A); it asks
  for a code they don't have. Accepted by Peter at V85.
- ~~`setupLongPress` (utils.js) has no caller~~ — REMOVED in V109 (13n now
  guards that it stays gone).

### Cloud — V86 residuals (known, accepted)
- Two phones that both change the descriptions list's ORDER (not its contents)
  before syncing: this phone's order wins the merge. Contents are never lost.
- A description edited in Settings (same text, different spelling) is a removal
  plus an addition to the merge, like any other.
- Smart Quick Pick history merges by the higher count, so counts converge on the
  busier phone rather than adding up. It is a ranking hint, not a tally.
- A clear or rebuild on a phone that is signed OUT is still stamped, so it wins
  on the next sign-in. Restoring a backup is not a reset.
- Setup import and backup restore replace fail reasons, descriptions, CSV and
  Multi Pick wholesale; with the other phone unchanged that simply goes up.
- A V85 phone ignores the six new rows (unknown settings ids) — it neither
  receives nor sends them until it updates.

### Cloud — V89 photos down must carry these (next)
- Nothing downloads automatically (R17 / 10A): pull photo ROWS only (no image),
  show "N photos in the cloud" on the job / strip, fetch on a tap.
- Read the photos table by cursor (rule 10, rule 14 multi-page); a deleted row
  removes the local photo; a row for an item not in the job is ignored.
- What a report does with a photo not downloaded (spec round question).
- Photos cleared locally (5A) come back only on request, never on open.
- Footprint measured at V88: 13 photos = 3.22 MB (~250 KB each).

### Cloud — V84 residuals (known, accepted)
- Two phones BOTH offline stamping a certificate at the same moment can issue
  the same number: the stamp only skips numbers on jobs the phone already has.
  The counter row is written by a plain upsert (no SQL change), so a slower
  phone can briefly put a lower number in the cloud; the next run of the
  further-on phone puts it back (21i). A server-side "max" would need SQL.
- Setup import and backup restore replace the template list wholesale without
  tombstones, so a template dropped that way comes back from the cloud on the
  next read. Delete it in the app to make it stick.
- An untouched starter template deleted on a phone that has never sent it,
  while the cloud does not have it either, stays on the other phones.
- A phone still on V83 applying a template still rewinds its own counter (the
  fix is V84). Once it updates, the higher cloud number wins, so no harm lasts.
- Report settings the cloud has from a NEWER version keep their extra fields
  here (`normaliseReportSettings` carries unknown keys through) — so an older
  V84 phone editing them does not strip anything. Opposite of clients (below).

### Cloud — V83 residuals (known, accepted)
- A job whose instrument is not on this phone and has no frozen copy still
  prints the tester in use (tier 3). V83 closes it by order — instruments read
  before jobs — leaving only a held instrument or a phone still on V82 (6A).
- Rare false question: a job the other phone edited AND froze, whose freeze
  happened while it was open on screen here (deferred) or while the jobs read
  failed, can come back as changed on both. It is asked, never lost.
- A blank instrument that jobs reference (kept by pruneBlankInstruments) is
  never sent — nameless records are unreadable by design.
- Same tester / same "Default" preset made on two phones separately = two
  entries to tidy by hand (3A; 5A only covers an untouched starter).
- (V83.1) Commit-order window: `updated_at` is when a write STARTED, not when it
  committed. A write that starts first but commits after a later one could be
  stepped over by a phone reading in between. Needs two of one account's
  devices writing within milliseconds of each other while a third reads.
  Accepted; revisit (read a few seconds behind the mark) only if ever seen.
- (V83.1) A read stops without moving if more rows share one timestamp than a
  page holds (200). Impossible while upload batches are 25 rows; the compound
  (updated_at, id) cursor is the fix if batches ever grow.

### Cloud — an older phone strips fields it doesn't know (V82 note)
Records sync a projection (`_syncRecordDoc`). A later version that adds a client
field must add it there AND in loadClients/loadSites; until every phone has
that version, an older phone that EDITS the record sends it back without the
field. Receiving is harmless. Worth remembering before adding anything to a
client (address, contact).

### Cloud — photos on a second device (V81 note; V88 up; V89 down on request — CLOSED)
A job pulled onto a second device now shows its photos as ☁ tiles with previews;
each comes down on a tap. Offline, or signed out, it still fails soft.

### ~~Cloud — permanent delete of cleared jobs (Peter, V80 spec)~~ — SHIPPED IN V107
Cloud tab → Select → Delete…; drops the id from SYNC_PRUNED_KEY as planned below.
Clearing old jobs leaves them in the cloud archive (5A). Peter wants a way to
delete them from the cloud too, at some point. Pull now exists, so the blocker
is gone — what is still missing is a view of what the cloud holds. Would send an
emptied deleted row, as a job delete does, and must also drop the id from
SYNC_PRUNED_KEY or the row is skipped for ever.

### Cloud — sync timestamps are "noticed", not "edited" (V80 note, closed V81)
`last_modified` on the server is the push time, because sessions have no edit
timestamp. V81 does NOT compare them: the fingerprint decides instead, so the
stamp is display only. Keep the note — anything added later that reaches for a
timestamp comparison is reaching for a value that does not mean what it says.

### Harness — three mutation anchors were stale through V78
M66/M82 (rolling anchors) and M110 (the V77 data-loss mutation, broken by
V78's uid()→newId()) all aborted in V78 and proved nothing. Re-pointed in V79;
15j now fails the suite if M66/M82 aren't re-pointed. Lesson: run the FULL
mutate every release (detached — it outlasts one 300 s command).


### ~~Log again ×N + two hold-gesture fixes~~ — SHIPPED IN V77
The "Log this item ×N" item below is now built, as a hold on Copy-last exactly as
the proposed resolution said. Plus the two reported defects: the quick-pick grid
never carried the selection suppression that the About-title hold has had inline
since v43, and the "⚙ Edit presets" deep link left no return marker so Back
climbed into Settings. Both hold gestures now share `attachHoldGesture()`; harness
13n refuses a third hand-rolled one. See MAP rule 16.

⚠ Found and fixed in passing: `multiPickFire` still gated timestamp CAPTURE on
`state.timestampsEnabled`. v61 changed that rule — the setting gates exposure only
— and Multi Pick was missed at the time, so six releases of Multi Pick items
carry no `ts` for anyone with the setting off. Not recoverable retrospectively.
Harness 13k asserts both batch paths with the setting explicitly OFF, which is the
case nothing had ever driven.

### ~~Documentation hygiene — the two READMEs~~ — SHIPPED IN V77
`README.md` (repo root) was a stale copy of `harness/README.md` — the same
document in two places, already drifted by one release (V76's "zero aborts"
paragraph landed in one of them only). The root README now describes the APP:
what it does, the stack and why there is no build step, repo layout and load
order, how to run it and the harness, the release checklist and the deploy order.
`harness/README.md` keeps the harness. They are different documents now and must
not be re-synced.

### ~~Sheet-scroller audit + fix — the V75 spill-over~~ — SHIPPED IN V76
The audit ran across all 30 sheet render sites and the fix followed in the same
release. Found: three sheets whose body grows from USER DATA with no scroller
(fail-reason picker, Multi Pick, bulk Change type), one half-done (preset
switcher, list marked but the Edit button under it unpinned), three
caller-supplied copy sheets in `feedback.js`, and one genuine defect — the
first-run wizard's `.wizard-body` hand-rolled the scroller and omitted
`min-height: 0`, so it never scrolled and the shell clipped its buttons, from
v33 until V76.

Root cause recorded because it outlives the instances: there were THREE scroller
implementations (`.sheet-scroll`, `.bug-sheet-body`, `.wizard-body`), so a sheet
could opt out of the rule by accident. V76 collapsed them to one and added
`.sheet-pin` for the sibling-below half. See MAP.md rule 14.

Deliberately NOT changed, and still true: the Photos sheet carries `.sheet-scroll`
on the SHELL rather than a body child — it works only because that rule sits later
in the stylesheet than the shell's `overflow: hidden`, and its header scrolls away
with the content. Correct by coincidence. Photo count is capped so it cannot grow
unboundedly; tidy it if that sheet is ever touched for another reason.
→ TIDIED V130: the scroller is the body, the buttons are pinned (68c, M1184–M1185).

### ~~General sheet-markup guard — the part of the audit not built~~ — SHIPPED IN V110
Built as harness 47 + `harness/sheets.js` + `harness/sheet-register.js`. 44
sheets found; 25 scroll, 19 registered with reasons, 1 gap fixed (Log again's
notes preview). The spec notes below are kept for the reasoning.


**V110 — spec LOCKED at the V109 round (Peter, 10 Oct: defaults).** Split from the
housekeeping release (1A) so it rides alone.
- 5A: a REGISTER in the harness. The guard finds every sheet (`.bulk-sheet` /
  `.fail-sheet` markup, `_openSheet(` callers); each must use `.sheet-scroll` or be
  named in the register with a one-line reason ("two buttons, fixed wording"). A
  new sheet fails the run until someone decides. No app file changes for the
  guard itself. (Not B — a marker attribute on ~25 sheets in six files; not C — a
  "builds a list" guess, which misses caller text.)
- 6A: a real gap it finds (a body that can grow, no scroller) is fixed in V110 when
  the fix is only adding the existing `.sheet-scroll` class; each named in the
  handoff and the test checklist. Anything bigger → its own release.
- Rough first pass at the V109 round: ~45 sheet sites, about half with no scroller
  in their markup — most expected to be fixed confirms. Harness 12d catches any CSS rule that hand-rolls a scroller
without `min-height: 0`, which covers sheets nobody has written yet. What it does
NOT catch is a new sheet whose growing body is never marked at all — there is no
rule to inspect, because the mistake is an absence.

The shape would be a source guard that parses every `.fail-sheet`/`.bulk-sheet`
block in the render files and asserts each contains either a `.sheet-scroll` child
or a body that cannot grow. That needs the markup parsed rather than grepped.

⚠ Why this was left out of V76 rather than bolted on: "can this body grow" is a
judgement about DATA, not a property visible in the markup — a `<p>` of fixed copy
and a `<p>` of caller-supplied text look identical. A guard that guesses wrong in
the permissive direction goes green while proving nothing, which is the exact
hollow-assertion shape the harness exists to prevent. It wants its own spec round,
starting with how the test decides "can grow" without being told per site.

### ~~V75 — bottom sheets versus the on-screen keyboard~~ — SHIPPED
Sheets now measure `window.visualViewport` and publish four custom properties to
`<html>` which the sheet CSS reads, so no sheet has to be found or hooked.
`.bug-sheet` and `.wizard-sheet` had to opt in explicitly (they override the
shell's caps) — and the wizard's `min-height: 72vh` FLOOR was the sharper trap of
the two. Keyboard-down removes the properties rather than zeroing them, which is
what preserves the `var()` fallbacks. `focusInSheet()` closes the `preventScroll`
gap the scanner had documented since V67. Body-scroll lock deliberately NOT done
(v12.1 ban). Welcome modal scroller folded in. See FEATURES.md and
PAThandoff_v75.md. Harness 11a–11m, mutations M89–M96.

### ~~V74 — scanner timing and the poison window~~ — SHIPPED
Both scanner items from the PATGo Scan findings file. The poison window
(`_scanPoisonUntil`) stops the tail of an interrupted burst being read as a scan
of its own; the end-of-burst boundary became derived (`scanEndMs()`) instead of a
flat `SCAN_END_MS = 120`, which had been silently capping every preset. Presets
40/60/90 → 60/90/150. See FEATURES.md and PAThandoff_v74.md.

### The structural queue is CLOSED as of V73
V70 session.js ✓, V71 config.js ✓, V72 render-core.js ✓, V73 render-settings.js ✓.
Peter's V70 instruction — every structural release before any new feature — is
now discharged. Features from here.

⚠ One honest note for whoever picks this up: `session.js` is now the largest file
in the app at ~2,160 lines, larger than anything that was split. It was NOT
scheduled, deliberately — Peter's call at V73 was to close the queue and move to
features. Raise it again only if a session.js change becomes painful in
practice, and never fold it into a feature release.

### ~~V73 — split render-settings.js~~ — SHIPPED
369 lines / 21 KB out to `render-help.js`: About (+ the rolling changelog),
Glossary (+ `GLOSSARY_GROUPS`), Contact, the bug-sheet markup and the three
cloud-prep stubs. `render-settings.js` 1,746 → 1,377 lines, 103 KB → 81 KB
(−21%). Byte identical, proved by reassembly (SHA-256 match against V72).
⚠ The seam split the Settings screens by whether they OWN a setting: everything
in render-help.js is read-only reference with no write handler behind it. That
is the line to keep if either file is ever split again.
⚠ Coupling created, one-way and invisible from either file alone: every page in
render-help.js calls `renderSettingsSubHeader()`, which stayed in
render-settings.js. Mutation M79 covers the silent-duplicate hazard.
⚠ The About changelog moved. It is in **render-help.js** now, and README's
release-process line was corrected to say so.
Harness 09r–09w, mutations M76–M82. M66 and M73 had to be re-pointed — both were
anchored on lines this release moved, and both correctly ABORTED rather than
passing.

### ~~V72 — split render-core.js~~ — SHIPPED
658 lines / 36 KB out to `render-review.js` (Overview + its body/refresh
helpers, Edit Session, Retest Reminders, Reports hub, shared photo markup).
`render-core.js` 2,278 → 1,620 lines, 125 KB → 88 KB (−29%). Byte identical,
proved by reassembly (SHA-256 match against the shipped V71 file).
⚠ `render()` was NOT edited — that was the whole point of picking this seam, and
MAP rule 2 survives untouched. The one edit to render-core.js outside the
extraction was its banner comment.
⚠ The coupling this created runs BOTH ways: `renderEntry()` stayed in
render-core.js and calls the two photo helpers that left. Harness 09m–09q,
mutations M69–M75.

### ~~V71 — split the data tables out of config.js~~ — SHIPPED
285 lines / 24 KB out to `data.js`, byte identical, proved by reassembly.
`config.js` 1,086 → 831 lines, 71 KB → 49 KB. Two seams named in the old plan
were deliberately NOT taken: `makeDefaultReportSettings()` and
`makeStarterReportTemplates()` stayed, because config keeps its factories.
⚠ The load-order constraint turned out to be the whole risk of the release:
`data.js` must sit between `config.js` and `state.js`. Harness 09g–09l,
mutations M61–M68.

### ~~V70 — split session.js~~ — SHIPPED
807 lines out (27%): `settings-actions.js` (604) and `onboarding.js` (193),
plus `dismissWelcome()` to render-core.js. Byte-identity proved by reassembly.
`session.js` 2,972 → 2,162 lines.

### ~~V68 — in-app keypad~~ — DEAD, do not revive
The NETUM C750's double-click-trigger shortcut covers Peter's typing in the
field, which was the stated condition for this item existing at all. Confirmed
on real hardware, August 2026. The ⌨ button it would have replaced was itself
removed in V68 for the same reason: it could not work while a scanner was
connected, and the "Scanner paired" toggle already covers the disconnected case.

---

## Defects found by the harness — ALL CLOSED as of V69

### ~~D1. Boot integrity guard throws instead of returning false~~ — FIXED V68
Call site wrapped; a throw now counts as a failed check. ⚠ The trap that made
this survive review is recorded in `MAP.md` (boot.js entry) and in the code
comment: `typeof` is safe on an UNDECLARED identifier but NOT on a declared,
uninitialised one. Harness 02c, mutations M34/M35.

### ~~D2. `titleCase()` capitalises after an apostrophe~~ — FIXED V68.1
V68's fix matched only the ASCII apostrophe (U+0027) and so did nothing on a
real phone, where iOS smart punctuation types U+2019. V68.1 accepts U+0027,
U+2019 and U+02BC, and preserves whichever the user typed.
Harness 06e2 (loops all three), mutations M36/M37/M40/M41.
⚠ Pre-V68.1 stored values are NOT repaired — see D5.

### ~~D3. Captured error text copied verbatim into the bug email~~ — FIXED V68
`_scrubCustomerData()` redacts known customer strings at report-build time and
FAILS CLOSED. Harness 05f/05g/05h, mutations M38/M39.

### ~~D4. A post-boot render throw is not covered by the v16.1 net~~ — FIXED V69
Closed by reading rather than by an on-device repro, which was never obtainable:
reproducing it needs a render bug you do not already have. `handleDelegatedClick`
called the action bare, so a throw escaped. It never showed as a blank screen —
`render()` assigns `#app.innerHTML` in ONE statement at the end, so a throw while
building leaves the old screen up and the tap just does nothing. The damage was
the mismatch: the action had already set `state.view`, so state and screen
disagreed and the next tap ran the wrong screen's actions. Now caught and
recovered to the Sessions list. Harness 07i, mutations M50/M51.
⚠ The `known()` list is now EMPTY. Keep it that way, or find out why not.

### ~~D5. Locations and item types saved before V68.1 are still mangled~~ — FIXED V69
One-time repair pass over item locations, item types and preset entries, run at
boot after `load()` and latched on `REPAIR_DONE_KEY`. `repairApostropheCase()`
is guarded two ways: the word before the apostrophe must not be all-caps
(`BOB'S OFFICE` is deliberate and survives), and the suffix must be a single
letter (`O'Brien`, `Sant'Angelo` untouched). Undo is a diff of changed strings
in `REPAIR_UNDO_KEY`, surfaced as a button on the Backup page.
Harness 06e3–06e6, mutations M42–M49.

⚠ A real file backup could NOT be taken before the rewrite: `downloadBackup()`
fires a synthetic anchor click, which needs a user gesture and on iOS opens the
share sheet — nothing silent is possible at boot. The on-device undo diff plus
tripping the existing 7-day backup reminder is the substitute. **Any future
data-rewrite release faces the same constraint — do not spec an automatic file
export, it cannot be built.**

---

## Standing lesson from V69 — the shared cache that made the repair a no-op

The V69 repair edits strings INSIDE existing item objects. `serialiseSessions()`
reuses a cached encoding when the items array reference and `_sessionSig()` are
unchanged — and the sig covers item COUNT, not item CONTENTS. All three checks
passed, so the repaired data would have been written back from the stale
encoding and the entire release would have silently un-happened on reload.

Two things generalise:

> **An in-place edit to nested data does not invalidate a cache keyed on the
> container.** Before editing anything below the level a cache is keyed at, find
> out what is memoising it.

And the harder half — the first test of this passed against the broken code,
because the repaired job was the ACTIVE one, and the active session always
re-encodes fresh. The immune case looked like the normal case:

> **When a mechanism has a fast path and a cached path, a test that only
> exercises the fast path proves nothing about the cached one.** Name which path
> the fixture is on. At boot the repair walks every job while at most one is
> active, so old jobs — the cached path — are the real case.

A third, from the same run: `StubElement` had no `nodeType`, and
`handleDelegatedClick` bails on `el.nodeType === 1`. Every delegated-click test
written against a constructed element returned before reaching the action and
passed in both directions. Fixed in `stubs.js`. This is the third instance of
the "path that cannot execute headlessly" shape — check for it by mutation, not
by reading.

## Standing lesson from V68 — test the CHARACTER THE DEVICE SENDS, and the failure mode

V68 shipped a `titleCase()` fix for the apostrophe bug with 421 green assertions
and a mutation suite behind it. It did not work on a single iPhone. iOS smart
punctuation types U+2019 (’); the fix matched only U+0027 ('). Every test was a
JavaScript string literal in an ASCII source file, so every test used the one
character the device never produces. **The tests and the app agreed with each
other and both were wrong about reality.**

The rule, and it is stronger than "drive the real path":

> **Where input comes from a device, the test must use the bytes the device
> actually sends — not the bytes that are convenient to type in a source file.**

Applies beyond apostrophes: smart quotes (“ ”), en/em dashes inserted by
autocorrect, non-breaking spaces pasted from other apps, and the scanner's own
character set. If a value can arrive from a keyboard, a paste or a scanner,
at least one assertion must use the real-world encoding of it.

The second half of the V68 lesson still stands, and the two are the same shape —
a check that agrees with itself while missing the real case:

1. `bootIntegrityOK()` returned false correctly in every case anyone tried —
   the one case that mattered made it throw instead.
2. The first D3 scrub redacted correctly whenever it had a term list. With no
   list it passed the raw text through, which is the case it existed for.
3. The first D1 test asserted a recovery screen appeared. It did — but the
   *wrong* one, painted by a different net, so an inverting mutation survived.

> **For anything whose job is to fail safely, the test must drive the FAILURE,
> not the success.** And when two mechanisms can produce the same visible
> outcome, the assertion has to name which one produced it.

## Standing lesson from V67 — hardware features need hardware

V65's scanner support was specced, built, validated and shipped without a device
ever touching it, and it did not work at all. The harness had no keydown coverage
whatsoever, so nothing went red. The failure was invisible from the outside — a
rejected burst and an unpaired scanner look identical — which is why it presented
as three unrelated bugs and took a release to diagnose.

Two rules out of it, both already applied:
1. **A mechanism that can reject must be able to say why.** Any future
   silent-discard path (timing, validation, a guard that bails) needs a
   diagnostic surface before it ships, not after a user reports it.
2. **Do not ship a hardware-dependent feature as "done" without the hardware.**
   Ship it flagged as unvalidated, and say so in the handoff.

---

## Token efficiency (agreed in the V66 doc restructure)

### ~~1. Split session.js~~ — SHIPPED V70
See the V70 entry above for the method, which is the template for items 2 and 4.
Two seams the original plan named were NOT used and are still available if
session.js needs splitting again: retest reminders (~185 ln) and the readings
sheet lifecycle (~160 ln). Both are genuinely session logic and coupled to
sorting/filtering, which is why the settings/onboarding tail went first instead.

### ~~2. Split render-core.js and render-settings.js~~ — SHIPPED V72 / V73
render-core.js: 2,278 → 1,620 lines (V72). `const app` and the `render()`
dispatcher stayed put and render() was not edited at all, which is what made a
658-line move safe in one release.
render-settings.js: 1,746 → 1,377 lines (V73), the help screens out to
render-help.js. One file per release; no behaviour change folded in alongside.
The whole token-efficiency splitting programme is complete.

### ~~3. Section index for styles.css~~ — SHIPPED V68
49 `@@` banner comments plus a header index block.
`grep -n '^/\* @@' styles.css` lists every section. Insert-only: proved
comment-only by stripping the banners back out and byte-comparing against the
original. ⚠ The file was NOT reordered to match the index and must not be —
several rules depend on being overridden by a later block.

### ~~4. Split the data tables out of config.js~~ — SHIPPED V71
See the V71 entry above. Two corrections to what this item used to say, kept
because both were wrong in ways that would have cost time:
- It listed "glossary groups" among config.js's big tables. `GLOSSARY_GROUPS`
  has always lived in `render-settings.js` — it is part of the V73 split, not
  this one.
- The load-order warning named the wrong dependency. `state.js` does not seed
  from config's FACTORIES at load; it seeds `itemTypes`/`failReasons` from the
  default LISTS, which is exactly what moved. That is what made the ordering
  load-bearing rather than cosmetic.

### ~~5. A persistent smoke harness~~ — SHIPPED
`harness/` — stub layer, load-order runner, fixtures, 345 standing assertions
across 7 test files, and a 20-mutation runner. Each release now **extends** it
rather than recreating it. See `harness/README.md`.

### ~~6. Documentation hygiene~~ — DONE
`REFACTOR_PLAN_v21.md`, `PATGo_V61_V62_Roadmap.md` and `PAThandoff_v67.md` are
all out of the project.

Old `PAThandoff_vNN.md` files are already pruned — only the latest should remain.
Keep it that way: only the latest is ever read, and older ones invite expensive
wrong reads. **Remove `PAThandoff_v70.md` from the project once V71 is deployed.**

---

## Feature backlog
- Readings check, from V104: mark already-saved PASS items with a reading
  outside its limit on Review (6B, not taken); a lead picker on the readings sheet
  so earth is checked against the exact 0.1 Ω + R (2C, not taken).

Consolidated here from the V66 handoff roadmap and the V61/V62 roadmap, so it
survives those documents being archived.

| Item | Status |
|---|---|
| Home-screen shortcuts | Liked ("big yes"), never scheduled. Android/desktop only — revisit if an Android tester appears |
| ~~"Log this item ×N"~~ | **SHIPPED V77.** Built exactly as the proposed resolution said — a hold on Copy-last, no new control. Counts +2/+3/+5/+10 or a custom number capped at 20 |
| Weekly/batch PDF export | Parked pending a direct tester ask — good idea, but wanted from testers before committing time |
| Per-instrument "in service" toggle | Only if overdue calibration nags on a retired instrument prove annoying in practice |
| ~~Sheet-scroller audit~~ | **SHIPPED V76.** The general sheet-markup guard followed in V110 |
| S4 asset ID already used at this site | **Very low priority, considered not needed (Peter, V95 round).** Peter gives every item a new number, and the same-job duplicate check already blocks repeats within a job. If a customer who numbers each site from 1 asks: a phone-only check against same-site jobs in the last 30 days needs no SQL (V95 round option B); a cloud-wide check would need a generated `asset_nos` column |
| Scan into other fields (location, item type) | **Liked, not a priority (Peter, V102 round).** Raised implicitly by V67. Currently a scan is refused when any other text field has focus (the deliberate V65 "known limit"). Only worth revisiting if Peter starts labelling locations |

### Discussed and NOT proceeding
Kept so these don't get re-raised and re-argued from scratch.

| Idea | Why not |
|---|---|
| Camera barcode scanning | **Decided against, V68.** Holding the camera open to decode barcodes is continuous processing on a device already running a full day in the field, and the battery cost is real, not theoretical. The HID scanner path works on real hardware and costs the phone nothing. Revisit only if a tester without a scanner asks for it directly |
| Site-level default presets | Overlaps what Smart Quick Pick already does. Auto-apply can silently change buttons on a one-off visit to a familiar site |
| Client-facing report permalinks | Sending a file is simpler and matches what people expect from a certificate |
| Cross-device history / sync | No local equivalent is possible — there is no "other device" for a single-phone PWA. Cloud-only |

Revisit any of these only if tester feedback, a repeated request, or Cloud
starting changes the calculus — don't rebuild the reasoning from nothing.

---

## Product backlog (not features, not token efficiency)

- Complete the `app.patgo.co.uk` custom-domain migration once all testers have
  confirmed JSON backups. ⚠ PWA data is origin-bound — never migrate first.
- Cold-user testing: phone handed over, three appliances, one certificate, no
  intervention. Needed before any documentation or tour rebuild.
- `backupVersion` bump to 6 — reserved for a genuinely incompatible schema
  change. Not yet triggered.
