{
const $ = s => document.querySelector(s);
const size = () => Math.min(300, Math.max(210, innerWidth * .25));
// ครูยังไม่เข้าระบบ: น้องคำแสดยังอยู่ในไข่ เขย่าๆ รอออกมา
const egg = Kham.egg($('#hk'), { size: size() }); setTimeout(() => egg.say('สวัสดีค่ะครู! หนูกำลังจะออกมาช่วยตามงานนะ', 4500), 900);
document.querySelectorAll('a[href="/app#signup"]').forEach(a => { a.addEventListener('pointerenter', () => egg.eager(true)); a.addEventListener('pointerleave', () => egg.eager(false)); a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || matchMedia('(prefers-reduced-motion: reduce)').matches) return; e.preventDefault(); egg.hatch().then(() => location.href = a.href); }); });
document.querySelectorAll('.pk').forEach(el => { const k = Kham.mount(el, { size: 110, mood: el.dataset.mood, base: el.dataset.mood, rest: false }); el.parentElement.addEventListener('pointerenter', () => k.react('happy', 'หนูช่วยได้!', 1600)); });
const ck = Kham.mount($('#ck'), { size: 120 });
const fin = Kham.egg($('#fk'), { size: 150, lines: ['แตะหนูสิ!', 'สมัครแล้วหนูออกมาเลย'] }); new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { setTimeout(() => fin.hatch(), 600); o.disconnect(); } }, { threshold: .6 }).observe($('#fk'));
const calc = () => { const n = +$('#n1').value, a = +$('#n2').value, m = +$('#n3').value, h = Math.round(n * a * m * 4 / 60);
  $('#o1').textContent = n + ' คน'; $('#o2').textContent = a + ' งาน'; $('#o3').textContent = m + ' นาที'; $('#hrs').textContent = h;
  $('#msg').textContent = h >= 40 ? 'เท่ากับทำงานเพิ่มอีกหนึ่งสัปดาห์เต็มทุกเดือน' : h >= 15 ? 'เวลาพอให้ได้พักทุกเย็นเลยนะ' : 'ทุกนาทีที่ได้คืนมีค่าเสมอ';
  return h; };
let last = calc(); ['n1', 'n2', 'n3'].forEach(id => $('#' + id).addEventListener('input', () => { const h = calc(); if (Math.abs(h - last) >= 3) { ck.react(h > last ? (h > 40 ? 'excited' : 'happy') : 'think', null, 1200); last = h; } }));
$('#yr').textContent = new Date().getFullYear();
const L = $('#lang'); const setL = () => L.querySelector('span').textContent = (window.LANG || 'th') === 'th' ? 'EN' : 'TH'; setL(); L.addEventListener('click', () => { window.I18N?.set((window.LANG || 'th') === 'th' ? 'en' : 'th'); setL(); calc(); });
// ถ้าครูเข้าระบบอยู่แล้ว ปุ่มด้านบนพาไปหน้าครูเลย
fetch('/api/me').then(r => r.ok && r.json()).then(me => { if (!me) return; document.querySelectorAll('.nav .login').forEach(a => a.remove()); const b = $('.nav .go'); b.textContent = 'ไปหน้าครู'; b.href = '/app'; }).catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
