// Dayspring service worker: makes the site installable and usable offline, and shows "we're live" notifications.
// Pages: network first (always fresh when online), saved copy when offline, else /offline/.
// Built files (/_astro/…, never change): cache first. Devotional data: network first, saved copy offline.
// Never cached: admin pages, /api/, sign-in, audio/video streams, anything that isn't a GET.
const VERSION = 'v2';
const PAGES = `ds-pages-${VERSION}`;
const ASSETS = `ds-assets-${VERSION}`;
const DATA = `ds-data-${VERSION}`;
const PRECACHE = ['/offline/', '/', '/learn/devotional/', '/live/', '/icon-192.png', '/icon-512.png', '/favicon.png', '/manifest.webmanifest'];
const PRECACHE_ASSETS = ['/app-opening-1.svg']; // the app's opening animation (AppSplash.astro)
const MAX_PAGES = 40;

self.addEventListener('install', (e) => {
  const save = (name, urls) => caches.open(name).then((c) => Promise.allSettled(urls.map((u) => c.add(new Request(u, { cache: 'reload' })))));
  e.waitUntil(Promise.all([save(PAGES, PRECACHE), save(ASSETS, PRECACHE_ASSETS)]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('ds-') && ![PAGES, ASSETS, DATA].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const PRIVATE = /^\/(Jay-of-clay-09|api|account|learn\/portal)(\/|$)/;
async function trim(name, max) {
  const c = await caches.open(name);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}
// keep: also save an answer that arrives after we gave up waiting, so the next visit has it.
async function networkFirst(req, cacheName, timeoutMs, keep) {
  const cache = await caches.open(cacheName);
  try {
    const net = fetch(req);
    if (keep) keep(net.then((r) => { if (r.ok && r.type !== 'opaqueredirect') return cache.put(req, r.clone()); }).catch(() => {}));
    const res = await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), timeoutMs))]);
    if (res.ok && res.type !== 'opaqueredirect') { if (!keep) cache.put(req, res.clone()); if (cacheName === PAGES) trim(PAGES, MAX_PAGES); }
    return res;
  } catch {
    const hit = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: cacheName === PAGES }));
    if (hit) return hit;
    throw new Error('offline');
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.headers.has('range')) return; // audio/video streaming

  if (url.origin === self.location.origin) {
    if (PRIVATE.test(url.pathname)) return;
    if (url.pathname.startsWith('/_astro/')) {
      event.respondWith(caches.open(ASSETS).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
      return;
    }
    if (req.mode === 'navigate') {
      // A slow connection gets 6 s before we fall back to the saved copy. Opening the installed app gets 2 s,
      // because until the page arrives the phone shows only its own still picture.
      const opening = url.searchParams.get('source') === 'app';
      event.respondWith(networkFirst(req, PAGES, opening ? 2000 : 6000, opening && ((p) => event.waitUntil(p))).catch(async () => (await caches.match('/offline/')) || new Response('You are offline.', { headers: { 'Content-Type': 'text/plain' } })));
      return;
    }
    if (/\.(png|jpe?g|webp|avif|svg|ico|woff2?)$/i.test(url.pathname)) {
      event.respondWith(caches.open(ASSETS).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
    }
    return;
  }
  // Supabase: keep the devotionals so today's (and the 2 before) can be read offline.
  if (url.hostname.endsWith('.supabase.co') && /\/rest\/v1\/devotionals/.test(url.pathname)) {
    event.respondWith(networkFirst(req, DATA, 6000));
  }
});

self.addEventListener('message', (e) => { if (e.data === 'skip-waiting') self.skipWaiting(); });

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data && event.data.text() }; }
  event.waitUntil(
    self.registration.showNotification(d.title || 'Dayspring Live', {
      body: d.body || 'We are live. Join us now.',
      icon: '/icon-192.png',
      badge: '/badge-72.png',
      tag: d.tag || 'live',
      renotify: true,
      data: { url: d.url || '/live/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/live/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if (c.url.startsWith(url) && 'focus' in c) return c.focus();
      return self.clients.openWindow(url);
    }),
  );
});
