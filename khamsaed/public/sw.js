// ทำให้ติดตั้งเป็นแอปได้ ไม่เก็บแคชข้อมูล เพื่อให้เห็นข้อมูลล่าสุดเสมอ และรับแจ้งเตือนบนเครื่อง (Web Push)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'น้องคำแสด', body: e.data?.text() || '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'น้องคำแสด', { body: d.body || '', icon: d.icon || '/icon-192.png', badge: '/icon-192.png', tag: d.tag || undefined, renotify: !!d.tag, requireInteraction: !!d.urgent, data: { url: d.url || '/' }, lang: 'th' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil((async () => { const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const same = all.find(c => new URL(c.url).pathname === new URL(url).pathname) || all.find(c => c.url.startsWith(self.location.origin));
    if (same) { await same.focus(); if (same.url !== url && 'navigate' in same) try { await same.navigate(url); } catch {} return; }
    await self.clients.openWindow(url); })());
});
