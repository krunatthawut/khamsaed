// ทำให้ติดตั้งเป็นแอปได้ ไม่เก็บแคชข้อมูล เพื่อให้เห็นข้อมูลล่าสุดเสมอ
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
