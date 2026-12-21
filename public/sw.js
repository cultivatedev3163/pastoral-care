// Service worker: shows reminders and nudges and opens the app when it is tapped.
// The push itself carries no data; the summary is fetched from the app when it arrives.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let title = 'Cultivate Church Hub';
    let body = 'See who to reach this week.';
    let url = '/care';
    let tag = 'weekly';
    try {
      const r = await fetch('/api/push/summary', { credentials: 'include' });
      if (r.ok) {
        const d = await r.json();
        title = d.title || title;
        body = d.body || body;
        url = d.url || url;
        tag = d.tag || tag;
      }
    } catch {}
    await self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag,
      data: { url },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = event.notification.data?.url || '/';
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) if ('focus' in c) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  })());
});
