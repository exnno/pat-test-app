// Service worker — caches app shell for full offline use.
// (c) 2026 Peter Birchley. All rights reserved.
// Bump CACHE_VERSION when you change app files to force update.
//
// Per-version history lives in the PAThandoff_vNN.md docs, not here (v50: the
// v7–v39 changelog comment trail that had accumulated in this header was removed
// as part of the V50 cleanup — it duplicated the handoffs and drifted out of date).
//
// THE ONE RULE: bump CACHE_VERSION on every release (and update ASSETS below only
// when app files are added or removed). The cache key is what pulls a new build
// onto already-installed PWAs; shipping without bumping it strands users on the
// old version served from cache.
const CACHE_VERSION = 'pat-v227';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './config.js',
  './data.js',          // v71 — must stay directly after config.js, before state.js
  './state.js',
  './utils.js',
  './icons.js',             // V115
  './motion.js',            // V220
  './storage.js',
  './clients.js',
  './instruments.js',   // v66
  './sqp.js',
  './multipick.js',
  './feedback.js',
  './bugreport.js',
  './photos.js',
  './csv.js',
  './backup.js',
  './snapshots.js',     // V105
  './reset.js',         // V106
  './session.js',
  './settings-actions.js',   // v70
  './setup.js',
  './tour.js',
  './onboarding.js',        // v70
  // v51: jsPDF + autotable stay PRECACHED but are no longer in index.html's
  // <script> chain — report.js injects them lazily on first report (from this
  // cache, so reports work offline from first install). See loadReportEngine().
  './jspdf.umd.min.js',
  './jspdf.plugin.autotable.min.js',
  './report.js',
  './pdfpreview.js',
  './exportall.js',      // V125
  './render-core.js',
  './render-review.js',
  './render-settings.js',
  './render-help.js',
  './cloud.js',          // v79
  // v79: supabase-js, PRECACHED but not a <script> tag — cloud.js injects it
  // only when someone signs in (or already is). Precached so a signed-in
  // phone keeps working offline after an update, same reasoning as jsPDF.
  './supabase.umd.js',
  './sync.js',           // v80
  './plan.js',           // V127
  './business.js',       // V149
  './drift.js',          // V174
  './places.js',         // V176
  './kit.js',            // V177
  './words.js',          // V178
  './rules.js',          // V179
  './testers.js',        // V203
  './simple.js',         // V181
  './sign.js',           // V182
  './combine.js',        // V183
  './certlook.js',       // V204
  './certs.js',          // V184
  './assign.js',         // V185
  './also.js',           // V187
  './tidy.js',           // V189
  './retests.js',        // V190
  './office.js',         // V192
  './today.js',          // V193
  './people.js',         // V198
  './history.js',        // V202
  './tested.js',         // V208
  './finish.js',         // V222
  './cloudmark.js',      // V211
  './faults.js',         // V227
  './tourbiz.js',        // V210
  './scanner.js',
  './events.js',
  './dispatch.js',
  './boot.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  // V109: the browser-tab icon (the plug on its own, 16/32/48 px) and the
  // 180 px home-screen icon. Both live at the site root; precached so the tab
  // icon still shows offline.
  './favicon.ico',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    // V91.1: every file is fetched with cache: 'reload' — straight from the
    // server, never from the browser's own HTTP cache. ⚠ GitHub Pages lets
    // files be cached for ~10 minutes, so a phone that picked up a new sw.js
    // soon after a release could fill the NEW cache with the OLD files and stay
    // on the old version however often the key was bumped (found at V91: phone
    // on V90, incognito on V91).
    caches.open(CACHE_VERSION).then(cache =>
      cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' }))))
    // v61.2: the temporary install-time skipWaiting() used to recover from the
    // v61 deadlock has been REMOVED, deliberately. It has to go: with it in
    // place, every future update activates immediately, and the controllerchange
    // listener in boot.js reloads the page — so an engineer mid-job would have
    // the app reload under them. The update banner exists precisely so THEY
    // choose the moment. Waiting is the correct behaviour.
    //
    // What makes waiting safe again is the v61.2 boot.js: registerServiceWorker()
    // is now reachable even when load() throws, so a page can always register,
    // always receive the update, and always post SKIP_WAITING. The deadlock that
    // made the recovery necessary can no longer form.
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)))
    // claim() takes over a first-visit page too, so it works offline at once.
    // That fires controllerchange there as well; boot.js reloads only a page
    // that loaded under a worker or asked for the update (V126,
    // updateOnControllerChange) — a first visit is never reloaded.
    ).then(() => self.clients.claim())
  );
});

// App posts {type: 'SKIP_WAITING'} when the user taps the update banner.
// We then activate, which fires controllerchange in the page → page reloads.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  // V124 (3A): the page asks a WAITING worker which version it is, so the banner
  // can say "PATGo V124 is ready". The answer goes back on the port the page
  // sent; a page that sent none (or an older worker that never answers) just
  // shows the plain wording. The key is the one this worker was built with.
  if (event.data && event.data.type === 'GET_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ version: CACHE_VERSION });
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // V215: only PATGo's own files are ours to answer for. The cloud's reads used to come through here
  // too, looked for in the offline copy each time (never there) and then fetched just the same.
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  // V215: PATGo's own page is the offline copy whatever follows the ? in its address. An address with
  // something after it (back from a sign-in, a shared link) was asked of the network, and the whole
  // start waited: a blank screen for as long as a weak signal took. The page still reads its address.
  const home = new URL('./', self.location).pathname;
  const page = event.request.mode === 'navigate' && (url.pathname === home || url.pathname === home + 'index.html');
  event.respondWith(
    // V215: this version's own copy, opened by name. With no name every copy on the device was searched
    // for each of the 60-odd files, and while an update waits there are two.
    caches.open(CACHE_VERSION).then(c => c.match(event.request, page ? { ignoreSearch: true } : undefined)).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(resp => {
        // Cache same-origin successful GETs as we go
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE_VERSION).then(c => c.put(event.request, copy));
        }
        return resp;
      }).catch(() => cached);
    })
  );
});
