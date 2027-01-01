# PATGo — Standing backlog

What is still open, and what is known and accepted. Delete an item when it ships.
Everything finished, and every release's own notes from V66 to V217, was moved out at
V218; it is kept as `PATGo_Backlog_History_1.md`
in the Claude project, never in this repo. A comment that says "BACKLOG V139" means that.
(c) 2026 Peter Birchley. All rights reserved.

---

## Next

1. The free users' notice and move (its end date and the new address first).
2. A clean overnight mutation sweep: the first whole one since V210.2 stopped a run that
   ran out of memory from counting as "caught".
3. The production move (`PATGo_Launch_Checklist.md` in the Claude project).

## Must exist, with a date on it

- **90-day deletion of lapsed accounts (R8).** The privacy policy promises it. Not built.
  Needed before any paying account has been lapsed 90 days; until then by hand with
  `supabase/close-account.sql`, the Stripe subscription cancelled first.
- **Closing an account by email** is by hand, promised within 30 days.
- **Deleting jobs at 7 years (R7).** Nothing to delete until 2033.
- **The free site's notice.** Free users need telling, inside PATGo, that it ends and how to
  move. An app's data belongs to its web address, so they carry it by backup and restore.

## Wanted, not placed

- **PATGuard CSV import.** Waits for one anonymised PATGuard export. Any importer sets
  `imp: true` on its items (V208), or they count as tested.
- **Fourth GPT audit.** Parked until Peter renews GPT. What to brief it on is below.
- **Type an asset number, find its certificate** (Peter, 20 Dec). Searched in the database by a
  function that answers with the few jobs that match, never by downloading jobs.
- **Push notifications** (after launch): a job given out, a retest due.
- **Customer retest emails** (after launch, R97 16A). **Larger firms with several teams** (after launch).
- **Sticker roll reminder** (Peter, 28 Oct): optional; a roll size (250 / 500 / 1000), and after that many
  numbers the asset box asks for the new roll's first one.
- **Visual-only tick** (postponed, V94): a small tick on the Asset number line, a "Visual only"
  certificate column only when used. Peter worried about the testing screen.
- **Several engineers' asset numbers clashing, said while logging** (R96 5A). Today it is on the job's page.
- **Scan into Location or Item type.** Liked, not a priority.
- **A weekly or batch PDF export.** Waits for a tester to ask.
- **A phone's own Delete everywhere through Recently Deleted** (O19). Today it is for good, and says so.
- **Hide the member list from Engineers** (O11). Raise if wanted.
- **A third tab for the business pages** (R105 C), if the row of buttons gets too full.
- **A serial number column in the CSV** (V203).

## Test-only fixes

- Groups 25l, 26, 67b, 83b, 86d and 130a fail now and then on a busy machine: they wait a fixed
  moment, or count calls while the Retests list's own read lands. Run again; then wait for the
  thing itself.
- Known survivors, older than this list: M749, M1847, M2300, M2328, M3046, M3542, M3635.
- isolation-test.sql has no check for V188 to V217's functions; each was proved in a real Postgres 16.
- harness/rig hasn't been run whole from its own folder.

## Known and accepted

Things somebody could notice. Each was looked at and left.

**On any device**
- Create an account and Sign in on a new device don't ask for the test site's access code; Account & Sync still does (V225; the code goes at launch).
- A new account that closes PATGo on the password page, before choosing one, carries on at setup; it can sign in with a code, or set one on Account & Sync (V144, V225).
- Diagnostics shows problems since PATGo was opened, not earlier ones: they are kept in memory only (V224; the automatic report will keep them).
- The four numbers on Retests count what still needs arranging, so a planned site isn't in them though it is in the list below (V190's rule, kept in V223).
- In dark, the two buttons at the top of the testing screen keep their grey boxes: that screen is left alone (V223).
- Certificates' Filter is on a phone only; a computer has the menu's business chooser and the search (V223).
- Sharing the CSV of somebody else's job may need a second tap on Share: the job is read from the cloud first (V222).

**On a tablet or a computer**
- An Engineer's tutorials, and a signed-out person's, still show the phone's layout (V221).

**On a phone**
- The day's opening waits for a start on the Jobs list: somebody whose last job is always left unlocked
  comes back to that job each time and doesn't see it (V220, R123 3A).
- A mini, an SE and Larger words still need a short scroll on the testing screen; so do three rows of
  two-line Quick Pick names. PASS doesn't move between items.
- An icon added before V214 keeps iOS's blur at the top until people move to the live address.
- PATGo set to Dark on a phone set to Light, or the other way: iOS picks the colour of the clock's digits.
- An iPhone turned on its side as PATGo opens may show a blank band at the top (Apple's, WebKit 336512).
- Now and then an opening takes a few seconds on a real iPhone. Not explained; About on the test site
  says where the time went.
- 320 px with Larger text: part of a control can sit under the tutorial's card; Overview's headings are small.

**Signal and the cloud**
- Weak signal can take a couple of minutes to show as "No signal". Only the Jobs screen has the cloud.
- What a business changes (rules, lists, planned jobs, switches) is heard on opening, on coming back, or
  every 6 hours. There is no alert.
- Contacts, Repeat site, planning, combined certificates and the Office's certificate settings need a signal.
- A device signed out from another one keeps what it had sent and holds the rest until it signs in again.
- A phone that never comes online again keeps what it had. Nothing reaches into a phone.

**The error report (V227)**
- Signed out, nothing is sent (agreed, 1A); a PATGo too broken to open again never sends its last one.
- An iPhone says neither its model nor its iOS, so its reports say iPhone, Safari's version and the screen's size.
- A count is roughly devices a day, not people, and never whose.
- An error that comes back after being fixed is counted, not emailed again, unless it has been gone 90 days.
- Supabase's own logs still see an address for a while (a day on Free, seven on Pro), as for everything sent.

**Certificates**
- A certificate made again after V226 has darker words in its tables than the copy sent before (R125 p2).
- The declaration keeps its own grey (V226).
- The paid seats email shows PATGo's normal prices: a founder's discount isn't in its total (V169, V226).
- PATGo keeps no PDFs: a certificate is made again from the job and the settings as they are now.
- A number taken and then not used (signal lost half way) is a gap, never a repeat.
- A job unlocked and locked again counts as changed, even when nothing was.
- Classic can leave a signature alone on a page: left as it is on purpose, so old ones don't change.
- Past 150 photos a report prints the first 150 and says the full set is "on the testing device", which
  may not be so once the job has moved to the cloud. Changing it changes what customers receive: ask first.
- An uploaded signature is kept as dark ink only: blue prints black.

**Sites and retests**
- Two names for one site that nobody has tidied are two sites, for "Also here" and combined certificates.
- A mark (Booked, Not now, Declined) belongs to the round it was made in; Lost stays until taken off.
- A site moved before V217 has nothing behind it.

**Businesses**
- The simpler mode hides, it doesn't forbid; the database refuses nothing for it.
- A few sole traders sharing one business at £6 + £3 each isn't stopped (Peter, 17 Dec).
- A new job dated back on purpose gets past the paid seat rule.
- History starts at V202 for renames, rules, settings and reopened jobs. Shared Quick Pick lists aren't in it.
- "Last used PATGo" on People says the day, not the minute.

**Lifetime stats**
- Low at worst, never high: jobs deleted before V208 count from the device that held most of them.

**The database's own warnings**
- Functions that signed-in people may call (that is how PATGo works, each checks who is asking), tables
  with no rules (closed on purpose), pg_net in the public schema, and leaked-password protection, which
  needs the Pro plan.

## What to brief the fourth audit on

- Money: billing-seats (takes no orders, claims before it emails), billing-switch, `seat_note`,
  `_billing_org` (checkout and the Subscription page choose the same business).
- Who may write: `_own_aside` / `_main_to_seat` and the membership triggers; `seat_guard`; `plan_guard`'s one
  widening for records; `can_upload_file`.
- Deleting: `bin_job`, `bin_catch`, `bin_restore`'s order, bin-files, `ask_job_delete` (role before the job is read),
  `job_drop` / `photos_drop`; the phone's no-tombstone rule; drift's order (verify, wait, choose again, check, remove).
- Certificates: `cert_take` / `_cert_next` / `cert_given`, `cert_stamp`, `combine_save` (role, locks, number under
  cert_settings' lock), `cert_tester`, `signFreeze`'s callers.
- Shared lists: `_word_gate`'s lock held to the commit, `kit_save` / `rules_save`'s rev, `places_merge`, `_job_link`.
- Looks: `site_also`, `retest_job`, `people_jobs`, `today_board`, `history_session` (runs on every job sync).
- Corrections: `correct_job`, `syncFoldCorrections`.

## Decided against

Kept so they aren't argued again.

| Idea | Why not |
|---|---|
| Camera barcode scanning | Holding the camera open flattens a phone that is already out all day. The Bluetooth scanner costs it nothing (V68) |
| "Start from last time" | Peter: it makes you blinkered against new items (R95) |
| Retest periods per item | "Fundamentally this is how everyone works": one period per site (R97 14A) |
| A "Seen" mark on planned jobs | R95 7B |
| Approving new descriptions | It has to be frictionless (R88) |
| Asset number already used at this site | A new number for every item; the same-job check is enough (V95) |
| A default preset per site | Smart Quick Pick does it without changing buttons on a one-off visit |
| Links to certificates for clients | Sending a file is simpler and what people expect |
| An in-app keypad | V68. Dead |
| Dimming the clock's part in step with a pop-up | Seven test pages filmed on Peter's phone; iOS fades it in its own time (V216.1) |
| Keeping each job's stored text between saves | Could miss a change inside an older job, for about 2 ms (V215) |
| An automatic file backup | iOS needs a tap. It can't be built |

## Standing lessons

1. **Test the character the device sends (V68).** iOS types ’ (U+2019), not '. Anything from a keyboard, a paste or
   a scanner needs one assertion in the bytes it really sends.
2. **For anything whose job is to fail safely, drive the failure (V68).** When two mechanisms can show the same
   thing, the assertion names which one did.
3. **An edit inside nested data doesn't clear a cache keyed on its container (V69).** Name which path, fast or
   cached, the test is on.
4. **What can reject must be able to say why, and hardware needs hardware (V67).**
5. **A killed test run proves nothing (V195, V210.2).** Never overlap the suite, the mutations and Chrome.
