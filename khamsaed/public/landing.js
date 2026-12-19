{
const $ = s => document.querySelector(s);
const size = () => Math.min(300, Math.max(200, innerWidth * .26));
const hero = Kham.mount($('#hk'), { size: size(), mood: 'welcome' }); setTimeout(() => hero.say('สวัสดีค่ะครู! ให้หนูช่วยตามงานนะ', 4500), 700);
const cycle = ['happy', 'fun', 'excited', 'love'], lines = ['ทวงงานให้ทุกวันเลย!', 'ครูได้พักแล้วนะ', 'ส่งครบทุกคน เย้!', 'แตะหนูอีกสิ'];
let i = 0; setInterval(() => { if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return; hero.react(cycle[i % 4], lines[i % 4], 2400); i++; }, 7000);
document.querySelectorAll('.pk').forEach(el => { const k = Kham.mount(el, { size: 110, mood: el.dataset.mood, base: el.dataset.mood, rest: false }); el.parentElement.addEventListener('pointerenter', () => k.react('happy', 'หนูช่วยได้!', 1600)); });
const ck = Kham.mount($('#ck'), { size: 120 }); Kham.mount($('#fk'), { size: 150, mood: 'celebrate' });
const calc = () => { const n = +$('#n1').value, a = +$('#n2').value, m = +$('#n3').value, h = Math.round(n * a * m * 4 / 60);
  $('#o1').textContent = n + ' คน'; $('#o2').textContent = a + ' งาน'; $('#o3').textContent = m + ' นาที'; $('#hrs').textContent = h;
  $('#msg').textContent = h >= 40 ? 'เท่ากับทำงานเพิ่มอีกหนึ่งสัปดาห์เต็มทุกเดือน' : h >= 15 ? 'เวลาพอให้ได้พักทุกเย็นเลยนะ' : 'ทุกนาทีที่ได้คืนมีค่าเสมอ';
  return h; };
let last = calc(); ['n1', 'n2', 'n3'].forEach(id => $('#' + id).addEventListener('input', () => { const h = calc(); if (Math.abs(h - last) >= 3) { ck.react(h > last ? (h > 40 ? 'excited' : 'happy') : 'think', null, 1200); last = h; } }));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
