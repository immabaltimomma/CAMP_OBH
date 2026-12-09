/* CAMP OBH service worker.

   Two jobs:
   1. Keep the app shell on the device so it opens with no signal at all.
   2. Keep the last good copy of the reference data a person needs at the
      resort: the schedule, their own itinerary, the packing list, the trip
      information and the Field Trips.

   Anything that changes data goes to the network only. If the network is
   not there, the request fails loudly and the app says the change was not
   saved, which is the honest answer. */

// Bumped when the shell changes, so installed copies pick up the new logo
// instead of serving the old one from cache forever.
const VERSION = 'camp-obh-v31';
const SHELL = `${VERSION}-shell`;
const DATA = `${VERSION}-data`;

const SHELL_FILES = [
  '/',
  '/css/app.css',
  '/js/app.js',
  '/js/api.js',
  '/js/util.js',
  '/js/ui/form-error.js',
  '/js/core/queue.js',
  '/js/ui/stamp.js',
  '/js/ui/now-strip.js',
  '/js/ui/merit.js',
  '/js/ui/photo-crop.js',
  '/js/ui/camp.js',
  '/js/art.js',
  '/js/views/gate.js',
  '/js/views/home.js',
  '/js/views/schedule.js',
  '/js/views/crew.js',
  '/js/views/trip/index.js',
  '/js/views/trip/fieldtrips.js',
  '/js/views/trip/packing.js',
  '/js/views/trip/flights.js',
  '/js/views/trip/info.js',
  '/js/views/more.js',
  '/js/views/admin/index.js',
  '/js/views/admin/overview.js',
  '/js/views/admin/schedule.js',
  '/js/views/admin/roster.js',
  '/js/views/admin/notices.js',
  '/js/views/admin/content.js',
  '/js/views/admin/trip.js',
  '/js/views/admin/data.js',
  '/js/views/admin/badges.js',
  '/js/views/install.js',
  '/js/views/fantasy.js',
  '/js/views/admin-fantasy.js',
  '/manifest.webmanifest',
  '/icons/badge.webp',
  '/icons/mark.webp',
  '/icons/badges/campfire.webp',
  '/icons/badges/cenote.webp',
  '/icons/badges/night-owl.webp',
  '/icons/badges/setlist.webp',
  '/icons/badges/agave.webp',
  '/icons/badges/palms.webp',
  '/icons/badges/traveler.webp',
  '/icons/badges/sunburst.webp',
  '/icons/icon-32.png',
  '/fonts/shrikhand-latin-400-normal.woff2',
  '/fonts/barlow-condensed-latin-500-normal.woff2',
  '/fonts/barlow-condensed-latin-600-normal.woff2',
  '/fonts/barlow-condensed-latin-700-normal.woff2',
  '/fonts/figtree-latin-400-normal.woff2',
  '/fonts/figtree-latin-500-normal.woff2',
  '/fonts/figtree-latin-700-normal.woff2',
];

/* Read-only endpoints worth having on the device at the resort. */
const CACHEABLE_API = [
  '/api/bootstrap',
  '/api/home',
  '/api/state',
  '/api/schedule',
  '/api/itinerary',
  '/api/packing',
  '/api/trip-info',
  '/api/fieldtrips',
  '/api/announcements',
  '/api/crew',
  '/api/flights',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // addAll fails the whole install if one file 404s, so add them one by one.
    await Promise.all(SHELL_FILES.map((url) =>
      cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => !name.startsWith(VERSION))
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;             // never cache writes

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // CSV exports and photos are never cached as app data.
  if (url.pathname.startsWith('/api/admin/export')) return;

  if (url.pathname.startsWith('/img/')) {
    event.respondWith(cacheFirst(request, DATA));
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    if (CACHEABLE_API.includes(url.pathname)) {
      event.respondWith(networkFirst(request));
    }
    return;                                          // everything else: network
  }

  // App shell navigation: serve the shell so deep links work offline.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch {
        const cache = await caches.open(SHELL);
        return (await cache.match('/')) || Response.error();
      }
    })());
    return;
  }

  event.respondWith(cacheFirst(request, SHELL));
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    return hit || Response.error();
  }
}

async function networkFirst(request) {
  const cache = await caches.open(DATA);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const hit = await cache.match(request);
    if (hit) {
      // Tell the app this is the last good copy, not live data.
      const headers = new Headers(hit.headers);
      headers.set('x-camp-offline', '1');
      return new Response(await hit.blob(), { status: 200, headers });
    }
    throw err;
  }
}
