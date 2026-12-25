/* ============================================================
   Service worker — offline support for the vocabulary page
   Cache name is versioned: bump CACHE when the page changes.
   ============================================================ */
const CACHE = 'vocab-u7p2-v8';
const AUDIO_CACHE = 'vocab-u7p2-audio-v1';
const AUDIO_HOSTS = /^(api\.dictionaryapi\.dev|translate\.google\.com|dict\.youdao\.com)$/;
const CORE = [
  './vocab-unit7-part2.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(CORE.map((url) =>
      cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
    ));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE && k !== AUDIO_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Online pronunciation clips: cache-first so a word played once works offline.
  if (AUDIO_HOSTS.test(url.hostname) && req.method === 'GET') {
    event.respondWith((async () => {
      const cache = await caches.open(AUDIO_CACHE);
      const hit = await cache.match(url.href);
      if (hit) return hit;
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.status === 200) cache.put(url.href, fresh.clone());
        return fresh;
      } catch (err) {
        return Response.error();
      }
    })());
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Page navigations: network first (so edits show up), cache is the offline fallback.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          const cache = await caches.open(CACHE);
          cache.put(req, fresh.clone());
        }
        return fresh;
      } catch (err) {
        const cache = await caches.open(CACHE);
        return (await cache.match(req))
          || (await cache.match('./vocab-unit7-part2.html'))
          || Response.error();
      }
    })());
    return;
  }

  // Everything else: cache first, then network.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    try {
      const fresh = await fetch(req);
      if (fresh && fresh.ok) cache.put(req, fresh.clone());
      return fresh;
    } catch (err) {
      return Response.error();
    }
  })());
});

