// ทัวร์แนะนำทีละขั้น: ส่องไฟไปที่ปุ่มจริงบนหน้า พร้อมคำอธิบายจากน้องคำแสด
(() => {
  const css = `.tr-o{position:fixed;inset:0;z-index:80;pointer-events:none}.tr-o .sp{position:fixed;border-radius:16px;box-shadow:0 0 0 9999px rgba(8,30,55,.62),0 0 0 4px #ffd43b,0 0 24px 6px rgba(255,212,59,.6);transition:all .35s cubic-bezier(.2,.8,.3,1);pointer-events:none}
.tr-o .bx{position:fixed;width:min(340px,calc(100vw - 24px));pointer-events:auto;display:grid;gap:10px;padding:16px 16px 14px;border-radius:20px;background:#fff;box-shadow:0 20px 50px rgba(0,0,0,.3);transition:top .35s,left .35s}
.tr-o .bx .hd{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px;align-items:center}.tr-o .bx .hd img{width:46px;height:46px;object-fit:contain}.tr-o .bx b{font:600 17px/1.35 Prompt,sans-serif;color:#0b2545}.tr-o .bx p{margin:0;color:#33496a;line-height:1.6;font-size:15px}
.tr-o .bx .ft{display:flex;align-items:center;gap:8px}.tr-o .bx .ft small{margin-right:auto;color:#64748b}.tr-o .bx button{min-height:40px;padding:0 14px}
.tr-o .dots{display:flex;gap:4px}.tr-o .dots i{width:7px;height:7px;border-radius:50%;background:#cbd5e1}.tr-o .dots i.on{background:#0ea5e9;width:18px;border-radius:4px}
@media (prefers-reduced-motion:reduce){.tr-o .sp,.tr-o .bx{transition:none}}`;
  let st = 0; const once = () => { if (st++) return; const s = document.createElement('style'); s.textContent = css; document.head.append(s); };
  const seen = k => { try { return !!localStorage.getItem('ks_tour_' + k); } catch { return true; } }, mark = k => { try { localStorage.setItem('ks_tour_' + k, '1'); } catch {} };
  function start(key, steps, { force } = {}) {
    if (!force && seen(key)) return; if (!force && document.querySelector('dialog[open]')) { const w = setInterval(() => { if (!document.querySelector('dialog[open]')) { clearInterval(w); start(key, steps); } }, 800); return; } const list = steps.filter(s => !s.el || document.querySelector(s.el)); if (!list.length) return; once(); mark(key);
    document.querySelector('.tr-o')?.remove(); const o = document.createElement('div'); o.className = 'tr-o'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.innerHTML = '<div class="sp"></div><div class="bx" aria-live="polite"></div>'; document.body.append(o);
    const sp = o.querySelector('.sp'), bx = o.querySelector('.bx'); let i = 0;
    const place = () => { const s = list[i], el = s.el && document.querySelector(s.el); let r = el?.getBoundingClientRect();
      if (r && (r.top < 70 || r.bottom > innerHeight - 20)) { el.scrollIntoView({ block: 'center' }); r = el.getBoundingClientRect(); }
      const pad = 8; if (r) Object.assign(sp.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px', opacity: 1 }); else Object.assign(sp.style, { left: innerWidth / 2 + 'px', top: innerHeight / 2 + 'px', width: '0px', height: '0px' });
      const bw = bx.offsetWidth, bh = bx.offsetHeight; let top, left;
      if (!r) { top = (innerHeight - bh) / 2; left = (innerWidth - bw) / 2; } else { top = r.bottom + 18 + bh < innerHeight ? r.bottom + 18 : r.top - bh - 18 > 8 ? r.top - bh - 18 : Math.max(8, innerHeight - bh - 12); left = Math.min(Math.max(12, r.left + r.width / 2 - bw / 2), innerWidth - bw - 12); }
      Object.assign(bx.style, { top: top + 'px', left: left + 'px' }); };
    const draw = () => { const s = list[i], E = window.LANG === 'en', en = E && s.en; bx.setAttribute('translate', en ? 'no' : 'yes'); bx.innerHTML = `<div class="hd"><img src="/face.png" alt=""><b>${en ? s.en[0] : s.title}</b></div><p>${en ? s.en[1] : s.text}</p><div class="ft"><div class="dots">${list.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div><small>${i + 1}/${list.length}</small>${i ? `<button class="ghost" data-b>${E ? 'Back' : 'ย้อน'}</button>` : `<button class="ghost" data-x>${E ? 'Skip' : 'ข้าม'}</button>`}<button class="go" data-n>${i === list.length - 1 ? (E ? 'Got it' : 'เข้าใจแล้ว') : (E ? 'Next' : 'ถัดไป')}</button></div>`; requestAnimationFrame(place); bx.querySelector('[data-n]').focus(); };
    const end = () => { o.remove(); removeEventListener('resize', place); removeEventListener('keydown', key_); };
    const key_ = e => { if (e.key === 'Escape') end(); if (e.key === 'ArrowRight') bx.querySelector('[data-n]')?.click(); };
    bx.addEventListener('click', e => { if (e.target.closest('[data-x]')) end(); else if (e.target.closest('[data-b]')) { i--; draw(); } else if (e.target.closest('[data-n]')) { if (++i >= list.length) end(); else draw(); } });
    addEventListener('resize', place); addEventListener('keydown', key_); draw();
  }
  window.Tour = { start, seen, reset: k => { try { localStorage.removeItem('ks_tour_' + k); } catch {} } };
})();
