// Service worker: shows the Monday reminder and opens the app when it is tapped.
// The push itself carries no data; the summary is fetched from the app when it arrives.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let title = 'Cultivate Church Hub';
    let body = 'See who to reach this week.';
    try {
      const r = await fetch('/api/push/summary', { credentials: 'include' });
      if (r.ok) ({ title, body } = await r.json());
    } catch {}
    await self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: 'weekly',
      data: { url: '/' },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) if ('focus' in c) { c.navigate('/'); return c.focus(); }
    return self.clients.openWindow('/');
  })());
});
