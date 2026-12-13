self.addEventListener('push', (event) => {
  let id;
  try { id = event.data?.json()?.id; } catch { /* Ordinary alert if the payload is missing. */ }
  event.waitUntil(self.registration.showNotification('Safe Conn', {
    body: 'You have new activity.',
    icon: '/apple-icon.png',
    tag: typeof id === 'string' ? id : 'safe-conn-activity',
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL('/notifications', self.location.origin).href;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window' });
    const existing = tabs.find((tab) => tab.url === target);
    if (existing) await existing.focus();
    else await self.clients.openWindow(target);
  })());
});
