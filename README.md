# PATGo

A portable appliance testing (PAT) app: fast on a phone in a plant room with no signal,
and a full office on a computer. For sole traders and for businesses with several engineers.

**Test site:** <https://exnno.github.io/pat-test-app> (this branch, `main`)
**Website:** <https://patgo.co.uk> · `hello@patgo.co.uk`

(c) 2026 Peter Birchley. All rights reserved. See `LICENSE.txt`: proprietary source,
published so it can be served, not for reuse.

---

## What it does

**Testing**
- Jobs for a client and site, items logged pass or fail in a tap or two: Quick Pick and
  Smart Quick Pick, Multi Pick, Copy last, a Bluetooth barcode scanner
- Fail reasons, test readings checked against the usual limits, photos, map pins
- Works with no signal, always. What is logged is on the device first
- Phone, tablet and computer layouts; light, dark and larger text

**Paperwork**
- PDF certificates in three looks, numbered, signed by the business or the engineer; combined
  certificates for several engineers at one site; CSV out and in
- Retests: what is due, who to ring, booked, declined, lost

**A business**
- Owner, Team leader, Engineer, Office. Today, Planned Jobs, People, History, Rules & Setup
- Shared clients and sites, presets, fail reasons, descriptions and testers
- Corrections and deletes with a trail; Recently Deleted for 30 days
- Work for more than one business from one account

**Keeping it safe**
- An account copies everything to the cloud (Supabase, London); finished jobs move off the device
  by themselves and come back with a tap
- Backup and restore, daily snapshots, Export everything, a setup file for another device

`FEATURES.md` is the full reference, one `##` section per capability. Don't read it whole:
`grep -n '^## ' FEATURES.md`, then `sed` the section.

---

## Stack

**No build step, no framework, no bundler, no `package.json`.** The files in the repo root are the
files the browser loads, so a fix can be made from a phone in GitHub's web page.

| | |
|---|---|
| Language | Plain HTML, CSS and JavaScript |
| On the device | `localStorage` for records; IndexedDB for photos and snapshots |
| Offline | A service worker (`sw.js`) that keeps every file |
| PDF | jsPDF 3.0.3 + AutoTable 5.0.2; preview by PDF.js 3.11.174 |
| Cloud | Supabase: Postgres with row rules, sign-in, photo storage, Edge Functions; supabase-js 2.116.0 |
| Payments | Stripe's own pages. No card details in PATGo |
| Email | Resend (sign-in codes, seat changes) |
| Hosting | `main` → GitHub Pages (test) · `Release` → Cloudflare (the product) |
| Tests | `harness/`: Node, no dependencies |

The libraries are kept in the repo and loaded when needed; their licences are in
`THIRD-PARTY-LICENSES.txt`.

Which cloud a site uses is decided by its address (`CLOUD_HOSTS`, `CLOUD_PROJECTS` in config.js).
A project with no key means no cloud, and no wall. On the product an account is required
(`REQUIRE_ACCOUNT`); the test site never asks.

---

## What is where

```
index.html            the script tags, in an order that matters
*.js                  62 first-party scripts, one concern each
styles.css            one stylesheet, by release, with an index of banners
sw.js                 the offline worker and its list of files (ASSETS)
*.min.js, *.umd.js    the libraries
signin-done.html, billing-done.html   where Google and Stripe send people back
supabase/schema.sql          the whole database, for a new project; safe to run again
supabase/vNNN-*.sql          one release's change, for a project that already exists
supabase/isolation-test.sql  two real accounts that must never see each other's work
supabase/close-account.sql   closing an account by hand
supabase/functions/          billing-checkout, billing-portal, billing-switch, billing-seats,
                             stripe-webhook, bin-files, fault-mail
harness/              the tests; harness/rig: the real app on a real Postgres
MAP.md                which concern is in which file, and what catches people out
FEATURES.md · BACKLOG.md
```

`MAP.md` comes first, before any edit. `config` and `data` load first, `boot` last, and it is the
only one that runs anything. `MAP.md` has the order and the reasons.

A new file goes in three places: its `<script>` in index.html, ASSETS in sw.js, and `MAP.md`.

---

## Working on it

Serve the folder over HTTP (a service worker won't start from `file://`):

```
python3 -m http.server 8000
```

```
node harness/run.js            # everything; must end "N passed, 0 failed"
node harness/run.js 04 06      # only matching test files
node harness/mutate.js M07     # break the app one way and see a test catch it
node harness/mutate.js         # all of them: hours, overnight
```

An aborted mutation is not a caught one, and a run killed for memory proves nothing.
See `harness/README.md`.

1. Read `MAP.md`'s cross-cutting rules, then the current handoff.
2. Fetch the live repo and compare. Code wins over documents.
3. Get the tests green before changing anything.

The rule that has cost real data: the same top-level `const` in two files stops a whole file
loading, and the app can then save defaults over somebody's settings. The harness checks for it.

---

## Releasing

Versions count up, `V227`, with the cache tag to match, `pat-v227`. One concern a release.

- `APP_VERSION` (config.js) and `CACHE_VERSION` (sw.js) together
- `WELCOME_VERSION` and its words (render-core.js) when there is something new to tell people
- About's "What's new" rolled: three versions (render-help.js)
- `MAP.md` right, `FEATURES.md` with a section, `BACKLOG.md` holding only what is open
- New tests in `harness/tests/`, with a mutation for each that names the group that catches it
- The mutations that move every release (M66, M82, M1222, M1238, M1259, M1277) re-aimed
- A database change: `supabase/vNNN-*.sql`, and the same text as the last section of schema.sql
- A changed Edge Function deployed to Supabase ("Verify JWT" off)

`backupVersion` changes only when an older PATGo couldn't read the file.

### Putting it live on the test site

In GitHub's web page, in this order: 1 the database change, if there is one, in Supabase ·
2 new scripts · 3 the other app files · 4 `index.html` · 5 `supabase/`, `harness/`, the documents ·
6 **`sw.js` last**, because it is what tells every device to update.

Check line 13 of `sw.js` on GitHub says the new version. Wait a minute, then close PATGo
completely and open it twice. If older versions mustn't sync any more, raise the minimum last,
once every device has updated: `update public.app_settings set min_version = NNN where id = 1;`

### Making it the product

A pull request from `main` into `Release` (capital R): base `Release`, compare `main`, create,
merge, never delete the branch. Cloudflare rebuilds in a minute or two. The product's database
gets its changes first. Never commit straight to `Release`.

### A hotfix

The cache tag only (`pat-v218-1`), not `APP_VERSION`.

---

**PATGo Scan** (`exnno/patgoscan`) is a separate barcode app for one client. Nothing is merged
between the two.
