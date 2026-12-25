#!/usr/bin/env node
/* PATGo test harness — entry point
   (c) 2026 Peter Birchley. All rights reserved.

   NOT shipped. Excluded from index.html and from sw.js ASSETS.

   Usage:
     node harness/run.js              run every standing test
     node harness/run.js 03 05        run only matching test files

   Add a release's own assertions as harness/tests/NN-name.js and they are
   picked up automatically. Do NOT delete them at the end of the release —
   the whole point of this folder is that the next release inherits them. */

'use strict';

const fs   = require('fs');
const path = require('path');
const t    = require('./assert');
const { releaseTimers } = require('./stubs');

const TEST_DIR = path.join(__dirname, 'tests');

async function main() {
  const REAL_DATE_NOW = Date.now;
  const filter = process.argv.slice(2);
  const files = fs.readdirSync(TEST_DIR)
    .filter(f => f.endsWith('.js'))
    .sort()
    .filter(f => !filter.length || filter.some(x => f.includes(x)));

  if (!files.length) {
    console.error('No test files matched.');
    process.exit(2);
  }

  console.log(`PATGo harness — ${files.length} test file${files.length === 1 ? '' : 's'}`);

  // PATGO_BAIL=1 (set by mutate.js for a mutation run): stop after the first
  // test FILE that has a failure. A mutation run only needs to know whether
  // anything failed, so the rest of the suite is wasted time once something
  // has. Files still run in their usual order — never reordered — so a bail
  // run can only stop sooner, never fail differently. Never set for a normal run.
  const bail = process.env.PATGO_BAIL === '1';
  for (const f of files) {
    const mod = require(path.join(TEST_DIR, f));
    await mod();
    releaseTimers();   // V210.2: or every app the file made is kept to the end (stubs.js)
    // V193: the app under test shares the HOST's Date (stubs.js), so a test file that stops the clock and doesn't start it again
    // stops it for every file after it. Twice so far (V125, V193): the second time the suite was red for a while, and a red suite
    // scores every mutation as caught. Put right, and said as a failure against the file that did it.
    if (Date.now !== REAL_DATE_NOW) {
      Date.now = REAL_DATE_NOW;
      await t.group(`${f} — leaves the clock as it found it`, async () => { t.ok(false, 'Date.now was left replaced: put it back when the file ends (see 138)'); });
    }
    if (bail && t.failures.length) break;
  }

  const failed = t.report();
  process.exit(failed ? 1 : 0);
}

main().catch(e => {
  console.error('\nHARNESS CRASHED — this is a harness defect until proven otherwise.');
  console.error(e.stack || e.message);
  process.exit(3);
});
