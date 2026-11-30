// Dayspring service worker: shows "we're live" notifications and opens the live page.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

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
