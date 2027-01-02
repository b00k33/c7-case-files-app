// C7 Case Files — service worker. App-shell cache so the installed app
// opens instantly and works offline (the DATA already lives in IndexedDB /
// the data folder — this only caches the app's own code).
//
// PUSH LAW (learned the hard way on Book33): bump CACHE_VERSION on EVERY
// push to the deploy repo, or installed phones keep running the old code
// silently. The version string is the whole update mechanism.
//
// BUILD STAMP — bump this comment's number EVERY deploy too, in lockstep
// with js/version.js (found live, 2026-09-21): the browser's own
// update-check byte-diffs THIS FILE ONLY — it never re-fetches or diffs
// anything pulled in through importScripts() below. A deploy that only
// changed js/version.js (v122 through v126, five in a row) left sw.js's
// own bytes identical release over release, so `updatefound` never fired
// and her installed app silently kept running v121's code the whole
// time — it looked like the update mechanism worked because it happens
// to also fire whenever a deploy happens to touch the SHELL array below
// (a new page file), which masked how dead it otherwise was.
// build: c7-v271
importScripts('js/version.js'); // the single version number; bump it there
const CACHE_VERSION = self.C7_VERSION;

const SHELL = [
  './',
  'index.html',
  'manifest.json',
  'css/tokens.css',
  'css/app.css',
  'js/main.js',
  'js/db.js',
  'js/store.js',
  'js/ui.js',
  'js/sync.js',
  'js/config.js',
  'js/assets.js',
  'js/profile-parse.js',
  'js/lookup.js',
  'js/wiki-lookup.js',
  'js/names.js',
  'js/lifemap.js',
  'js/story-art.js',
  'js/life-events.js',
  'js/media.js',
  'js/version.js',
  'js/schema.sql',
  'js/numerology.js',
  'js/chinese.js',
  'js/western.js',
  'js/relations.js',
  'js/stats.js',
  'js/indicators.js',
  'js/pages/dashboard.js',
  'js/pages/subject.js',
  'js/pages/evidence.js',
  'js/pages/board.js',
  'js/pages/relations.js',
  'js/pages/patterns.js',
  'js/pages/import.js',
  'js/pages/review.js',
  'js/pages/fun.js',
  'js/tree.js',
  'js/person-dates.js',
  'js/pages/cases.js',
  'js/pages/family.js',
  'js/pages/people.js',
  'js/pages/people-animals.js',
  'js/pages/people-sheet.js',
  'js/sheet-rows.js',
  'js/occ-stats.js',
  'js/wealth.js',
  'js/study.js',
  'js/continents.js',
  'js/pages/sources.js',
  'packs/sources.json',
  'packs/study-people.json',
  'packs/wiki-gender.json',
  'packs/wiki-nat.json',
  'js/pages/wealth.js',
  'packs/wiki-wealth.json',
  'js/wiki-pack.js',
  'packs/wiki-people.json',
  'packs/wiki-companies.json',
  'packs/wiki-families.json',
  'js/wiki-families.js',
  'js/my-list.js',
  'js/privacy.js',
  'js/animal-groups.js',
  'js/pages/fashion.js',
  'js/pages/shelf.js',
  'js/pages/inspo.js',
  'js/pages/learn.js',
  'js/learn-parse.js',
  'js/date-options.js',
  'js/pages/event.js',
  'js/pages/series.js',
  'js/pages/company.js',
  'js/company-facts.js',
  'js/pages/questions.js',
  'js/pages/commercial.js',
  'js/milestone-kinds.js',
  'js/milestone-parse.js',
  'js/works.js',
  'js/pages/relationship.js',
  'js/profile-widgets.js',
  'js/new-person-flow.js',
  'vendor/sql-wasm.js',
  'vendor/sql-wasm.wasm',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's own HTTP cache: GitHub Pages sends
  // max-age=600, so without it a new version installed within ten minutes of
  // the last visit stored the OLD copy of a changed file under the new
  // version name and served it until the next release (found 2026-11-11:
  // her Chrome on v228 still ran v227's lifemap.js)
  e.waitUntil(caches.open(CACHE_VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
  // do NOT skipWaiting here — the app shows an "Update ready" chip and the
  // user chooses when to switch. Never reload over her work.
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      // ONLY our own old caches. Cache storage is origin-wide and Book33
      // lives on this origin too — deleting non-c7 caches would wipe
      // another app's offline shell (and its worker doing the same is
      // exactly how c7's cache got eaten on 2026-09-01).
      Promise.all(keys.filter((k) => k.startsWith('c7-') && k !== CACHE_VERSION && k !== 'c7-share' && k !== 'c7-outside').map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
  warmFonts().catch(() => {}); // never inside waitUntil: activation must not wait on the network
});

// The app's own lettering, every alphabet of it, is fetched once so a name in another script still reads
// the same with no signal (v269). Quiet: a failure only means the next online load tries again.
async function warmFonts() {
  const shell = (await caches.match('./index.html')) || (await caches.match('./'));
  if (!shell) return;
  const m = /href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/.exec(await shell.text());
  if (!m) return;
  const css = await (await fetch(m[1].replace(/&amp;/g, '&'))).text();
  const cache = await caches.open('c7-outside');
  const urls = new Set();
  for (const block of css.split('@font-face')) {
    if (!/font-family:\s*'Open Sans'/.test(block)) continue;
    const u = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/.exec(block);
    if (u) urls.add(u[1]);
  }
  await Promise.all([...urls].map(async (u) => { if (await cache.match(u)) return; const r = await fetch(u); if (r.ok) await cache.put(u, r); }));
}

self.addEventListener('message', (e) => {
  if (e.data === 'c7-skip-waiting') self.skipWaiting();
});

// Android share sheet → "Case Files": the OS POSTs the shared images here.
// Stash them in a small cache and bounce to the app, which drains the
// stash into the evidence inbox. (Book33 does the same for .ics files.)
const SHARE_CACHE = 'c7-share';
const OUTSIDE_CACHE = 'c7-outside'; // fonts and the sync library, kept across versions
self.addEventListener('fetch', (e) => {
  if (e.request.method === 'POST' && new URL(e.request.url).pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      try {
        const fd = await e.request.formData();
        const files = fd.getAll('images').filter((f) => f && f.size);
        const cache = await caches.open(SHARE_CACHE);
        let i = 0;
        for (const f of files) {
          await cache.put(
            `${self.registration.scope}__share__/${Date.now()}-${i++}`,
            new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(f.name || 'shared-image') } })
          );
        }
      } catch (err) { /* nothing shared or unreadable — still open the app */ }
      return Response.redirect('./?shared=1#/evidence', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // The lettering and the sync library come from two public hosts. Once fetched they are kept, so the app
  // looks the same and sync can start with no signal (her pick 2027-01-02: "Works with no internet").
  // Nothing else cross-origin is touched: her data and sign in never pass through here.
  if (url.origin !== location.origin) {
    const keep = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'
      || (url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith('/npm/@supabase/supabase-js'));
    if (!keep) return;
    e.respondWith(caches.open(OUTSIDE_CACHE).then(async (cache) => {
      const hit = await cache.match(e.request);
      if (hit) { fetch(e.request).then((res) => { if (res && (res.ok || res.type === 'opaque')) cache.put(e.request, res); }).catch(() => {}); return hit; }
      const res = await fetch(e.request);
      if (res && (res.ok || res.type === 'opaque')) cache.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  // ignoreSearch only for page navigations ("./?fresh=…" must still find the
  // shell); for scripts/assets a query string is a deliberate cache-bust and
  // must reach the network
  e.respondWith(
    caches.match(e.request, { ignoreSearch: e.request.mode === 'navigate' }).then((hit) => hit || fetch(e.request))
  );
});
