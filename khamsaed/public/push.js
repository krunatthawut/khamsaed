// แจ้งเตือนบนเครื่อง (Web Push) ใช้ร่วมกันทั้งหน้าครูและหน้านักเรียน
window.KPush = (() => {
  const ok = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const reg = async () => { await navigator.serviceWorker.register('/sw.js'); return navigator.serviceWorker.ready; };
  const current = async () => { if (!ok()) return null; try { return await (await reg()).pushManager.getSubscription(); } catch { return null; } };
  const b64 = s => { const b = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
  const subscribe = async () => {
    if (!ok()) throw Error(ios && !standalone() ? 'IOS' : 'NOSUPPORT');
    const perm = await Notification.requestPermission(); if (perm !== 'granted') throw Error('DENIED');
    const r = await reg(); let s = await r.pushManager.getSubscription();
    if (!s) { const { key } = await (await fetch('/api/push/key')).json(); s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }); }
    return s.toJSON(); };
  const state = async flag => !ok() ? (ios && !standalone() ? 'ios' : 'no') : Notification.permission === 'denied' ? 'denied' : Notification.permission === 'granted' && (await current()) && localStorage.getItem(flag) === '1' ? 'on' : 'off';
  const why = m => ({ IOS: 'บน iPhone/iPad ให้แตะปุ่มแชร์ แล้วเลือก “เพิ่มไปยังหน้าจอโฮม” เปิดจากไอคอนนั้น แล้วกดเปิดแจ้งเตือนอีกครั้ง', DENIED: 'เครื่องนี้ปิดการแจ้งเตือนของเว็บนี้ไว้ เปิดได้ที่ตั้งค่าเว็บไซต์ (แตะรูปกุญแจข้างช่องที่อยู่เว็บ) แล้วลองอีกครั้ง', NOSUPPORT: 'เบราว์เซอร์นี้ยังไม่รองรับการแจ้งเตือน ลองเปิดด้วย Chrome, Edge, Firefox หรือ Safari รุ่นใหม่' })[m] || m;
  return { ok, ios, standalone, current, subscribe, state, why };
})();
