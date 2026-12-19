// น้องคำแสด: มาสคอตที่ขยับได้ หัวกับตัวแยกกัน มีกะพริบตา สีหน้า และเอฟเฟกต์ตามอารมณ์
(() => {
  const W = 524, HH = 466, BT = 446, BH = 524; // ขนาดภาพต้นฉบับ: หัว 524x466, ตัวเริ่มที่ y=446 สูง 524
  const SKIN = '#fdccb8', INK = '#3b1a12';
  const EYE = [[193, 330], [330, 330]], MOUTH = [261, 399];
  const patch = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${SKIN}" filter="url(#kf)"/>`;
  const both = f => EYE.map(([x, y]) => f(x, y)).join('');
  // ชิ้นส่วนใบหน้าที่วางทับภาพจริง
  const FACE = {
    blink: both((x, y) => patch(x, y, 38, 36) + `<path d="M${x - 34},${y + 2} Q${x},${y + 16} ${x + 34},${y + 2}" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/>`),
    joy: both((x, y) => patch(x, y, 38, 36) + `<path d="M${x - 30},${y + 10} Q${x},${y - 22} ${x + 30},${y + 10}" stroke="${INK}" stroke-width="7" fill="none" stroke-linecap="round"/>`),
    half: both((x, y) => `<clipPath id="c${x}"><rect x="${x - 40}" y="${y - 40}" width="80" height="38"/></clipPath><ellipse cx="${x}" cy="${y}" rx="38" ry="36" fill="${SKIN}" clip-path="url(#c${x})"/><path d="M${x - 34},${y - 2} Q${x},${y + 4} ${x + 34},${y - 2}" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/>`),
    frown: patch(...MOUTH, 33, 24) + `<path d="M${MOUTH[0] - 20},${MOUTH[1] + 8} Q${MOUTH[0]},${MOUTH[1] - 8} ${MOUTH[0] + 20},${MOUTH[1] + 8}" stroke="#a3332b" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    flat: patch(...MOUTH, 33, 24) + `<path d="M${MOUTH[0] - 16},${MOUTH[1] + 2} L${MOUTH[0] + 16},${MOUTH[1] + 2}" stroke="#a3332b" stroke-width="6" stroke-linecap="round"/>`,
    wavy: patch(...MOUTH, 33, 24) + `<path d="M${MOUTH[0] - 24},${MOUTH[1] + 2} q6,-7 12,0 t12,0 t12,0 t12,0" stroke="#a3332b" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    oh: patch(...MOUTH, 33, 24) + `<ellipse cx="${MOUTH[0]}" cy="${MOUTH[1] + 2}" rx="11" ry="14" fill="#8c1d1d"/><ellipse cx="${MOUTH[0]}" cy="${MOUTH[1] + 8}" rx="7" ry="6" fill="#e86a6a"/>`,
    blush: `<ellipse cx="172" cy="382" rx="26" ry="13" fill="#ff7b8a" opacity=".45" filter="url(#kb)"/><ellipse cx="352" cy="382" rx="26" ry="13" fill="#ff7b8a" opacity=".45" filter="url(#kb)"/>`,
  };
  // อารมณ์: สีหน้า, ท่าทาง, เอฟเฟกต์, คำพูดตัวอย่าง
  const MOODS = {
    idle: { face: [], fx: '' },
    welcome: { face: ['blush'], fx: 'spark', say: ['สวัสดีค่ะ!', 'ยินดีต้อนรับนะ'] },
    happy: { face: ['joy', 'blush'], fx: 'spark', say: ['เย้!', 'เยี่ยมไปเลย!'] },
    fun: { face: ['joy'], fx: 'note', say: ['สนุกจัง~', 'ลาลาลา~'] },
    excited: { face: ['oh', 'blush'], fx: 'star', say: ['ว้าว!', 'ตื่นเต้นจัง!'] },
    love: { face: ['joy', 'blush'], fx: 'heart', say: ['ขอบคุณนะ!', 'น่ารักที่สุด'] },
    shy: { face: ['joy', 'blush'], fx: 'heart', turn: 'shy', say: ['เขินจัง~', 'อย่ามองนานสิ'] },
    spin: { face: ['joy', 'blush'], fx: 'spark', turn: 'spin', say: ['หมุนให้ดู!', 'ตึ่งโป๊ะ!'] },
    celebrate: { face: ['joy', 'blush'], fx: 'confetti', turn: 'spin', say: ['ส่งครบแล้ว เก่งมาก!', 'ฉลองกัน!'] },
    wait: { face: ['flat'], fx: 'dots', say: ['รอแป๊บนะ...', 'กำลังทำให้อยู่'] },
    think: { face: ['flat'], fx: 'q', say: ['อืม...', 'ขอคิดก่อนนะ'] },
    stressed: { face: ['wavy'], fx: 'sweat', say: ['แย่แล้ว ยังค้างอยู่เลย!', 'รีบหน่อยนะ!'] },
    sad: { face: ['frown'], fx: 'tear', say: ['เสียใจจัง...', 'ไม่เป็นไรนะ ลองใหม่'] },
    tired: { face: ['half', 'flat'], fx: 'zzz', say: ['เหนื่อยจัง...', 'พักก่อนนะ'] },
    down: { face: ['half', 'frown'], fx: 'cloud', say: ['ท้อจัง...', 'สู้ต่อนะ'] },
    surprised: { face: ['oh'], fx: 'bang', say: ['อ๊ะ!', 'จริงเหรอ!'] },
  };
  const TAP = ['happy', 'fun', 'excited', 'love', 'surprised', 'welcome', 'spin', 'shy'];
  // ภาพมุมอื่นสำหรับหมุนตัว: s=ข้าง, b=หลัง, m=ข้างกลับด้าน, f=หน้า
  const TURN = { spin: 'sbmf', shy: 'sb..........mf' };
  ['side', 'back'].forEach(n => { const i = new Image(); i.src = `/m/${n}.webp`; });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = `
.ks{--w:200px;position:relative;width:var(--w);height:calc(var(--w)*970/524);user-select:none;-webkit-user-select:none;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.ks *{pointer-events:none}.ks:focus-visible{outline:3px solid #38bdf8;outline-offset:4px;border-radius:24px}
.ks-sh{position:absolute;left:18%;right:18%;bottom:-2%;height:5%;border-radius:50%;background:radial-gradient(closest-side,rgba(3,60,110,.28),transparent);animation:ks-sh 3.2s ease-in-out infinite}
.ks-bob{position:absolute;inset:0;transform-origin:50% 100%;animation:ks-breathe 3.2s ease-in-out infinite}
.ks-head{position:absolute;left:0;top:0;width:100%;height:calc(var(--w)*${HH}/${W});transform-origin:50% 96%;animation:ks-sway 5s ease-in-out infinite;z-index:1}
.ks-head img,.ks-head svg{position:absolute;inset:0;width:100%;height:100%}
.ks-body{position:absolute;left:0;top:calc(var(--w)*${BT}/${W});width:100%;height:calc(var(--w)*${BH}/${W});z-index:2}
.ks-fx{position:absolute;inset:-10% -20% 40%;z-index:3;overflow:visible}
.ks-fx i{position:absolute;display:block;font-style:normal;animation:ks-rise 1.6s ease-out forwards}
.ks-say{position:absolute;z-index:4;left:50%;top:-6px;transform:translate(-50%,-100%) scale(.6);opacity:0;transition:.25s cubic-bezier(.3,1.6,.5,1);background:#fff;color:#0b2545;font:600 15px/1.35 Prompt,"IBM Plex Sans Thai",sans-serif;padding:9px 14px;border-radius:16px;white-space:nowrap;max-width:240px;box-shadow:0 8px 24px -8px rgba(3,60,110,.4),inset 0 -2px 0 #e3edf7;border:1px solid #d6e4f2}
.ks-say::after{content:"";position:absolute;left:50%;bottom:-8px;margin-left:-8px;border:8px solid transparent;border-bottom:0;border-top-color:#fff}
.ks-say.on{opacity:1;transform:translate(-50%,-100%) scale(1)}
.ks-say.wrap{white-space:normal;width:max-content}
.ks[data-mood=happy] .ks-bob,.ks[data-mood=celebrate] .ks-bob{animation:ks-jump .55s cubic-bezier(.3,1.5,.5,1) 3}
.ks[data-mood=celebrate] .ks-bob{animation:ks-jump .55s cubic-bezier(.3,1.5,.5,1) 2}
.ks-alt{position:absolute;left:50%;top:0;height:100%;width:auto;max-width:none;transform:translateX(-50%);opacity:0;z-index:3}.ks.turn .ks-head,.ks.turn .ks-body{opacity:0}.ks.turn .ks-alt{opacity:1}
.ks[data-mood=welcome] .ks-bob{animation:ks-wave .7s ease-in-out 3}
.ks[data-mood=fun] .ks-bob{animation:ks-wiggle .5s ease-in-out 4}
.ks[data-mood=excited] .ks-bob{animation:ks-hop .28s ease-in-out 6}
.ks[data-mood=love] .ks-head{animation:ks-tilt 1.2s ease-in-out 2}
.ks[data-mood=surprised] .ks-bob{animation:ks-pop .4s ease-out 1}
.ks[data-mood=stressed] .ks-bob{animation:ks-shake .12s linear 12}
.ks[data-mood=wait] .ks-head,.ks[data-mood=think] .ks-head{transform:rotate(-8deg);animation:none;transition:transform .4s}
.ks[data-mood=sad] .ks-head{transform:rotate(7deg) translateY(3%);animation:none;transition:transform .5s}
.ks[data-mood=sad] .ks-bob{transform:scaleY(.97);animation:none;transition:transform .5s}
.ks[data-mood=tired] .ks-head{animation:ks-nod 2.4s ease-in-out infinite}
.ks[data-mood=tired] .ks-bob{animation:ks-breathe 4.5s ease-in-out infinite}
.ks[data-mood=down] .ks-head{transform:rotate(10deg) translateY(5%);animation:none;transition:transform .6s}
.ks[data-mood=down] .ks-bob{transform:scaleY(.95);filter:saturate(.65);animation:none;transition:.6s}
@keyframes ks-breathe{50%{transform:scaleY(1.018) scaleX(.995)}}
@keyframes ks-sh{50%{transform:scaleX(.94);opacity:.85}}
@keyframes ks-sway{0%,100%{transform:rotate(-1.5deg)}50%{transform:rotate(1.5deg)}}
@keyframes ks-jump{0%,100%{transform:translateY(0) scale(1)}15%{transform:scale(1.04,.93)}45%{transform:translateY(-14%) scale(.97,1.04)}75%{transform:translateY(0) scale(1.03,.96)}}
@keyframes ks-spin{0%{transform:translateY(0) rotateY(0)}45%{transform:translateY(-16%) rotateY(180deg)}85%{transform:translateY(0) rotateY(360deg)}92%{transform:scale(1.05,.94) rotateY(360deg)}100%{transform:rotateY(360deg)}}
@keyframes ks-wave{0%,100%{transform:rotate(0)}30%{transform:rotate(-7deg)}70%{transform:rotate(7deg)}}
@keyframes ks-wiggle{0%,100%{transform:translateX(0) rotate(0)}25%{transform:translateX(-4%) rotate(-4deg)}75%{transform:translateX(4%) rotate(4deg)}}
@keyframes ks-hop{50%{transform:translateY(-6%) scale(.98,1.03)}}
@keyframes ks-tilt{50%{transform:rotate(-10deg)}}
@keyframes ks-pop{0%{transform:scale(1)}40%{transform:scale(1.1,.92)}100%{transform:scale(1)}}
@keyframes ks-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-2.5%)}75%{transform:translateX(2.5%)}}
@keyframes ks-nod{0%,60%,100%{transform:rotate(3deg)}75%{transform:rotate(14deg) translateY(4%)}}
@keyframes ks-rise{0%{opacity:0;transform:translateY(10px) scale(.5)}20%{opacity:1;transform:translateY(0) scale(1)}100%{opacity:0;transform:translateY(-60px) scale(.9) rotate(var(--r,0deg))}}
@keyframes ks-fall{0%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(60px)}}
@keyframes ks-burst{0%{opacity:1;transform:translate(0,0) rotate(0)}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(540deg)}}
@media (prefers-reduced-motion:reduce){.ks *,.ks{animation:none!important;transition:none!important}}
.ks-buddy{position:fixed;z-index:30;right:max(10px,env(safe-area-inset-right));bottom:max(10px,env(safe-area-inset-bottom));display:flex;align-items:flex-end;gap:6px;pointer-events:none}
.ks-buddy .ks{--w:74px;pointer-events:auto;filter:drop-shadow(0 8px 12px rgba(3,60,110,.3))}
.ks-buddy .ks-say{left:auto;right:84px;top:auto;bottom:62%;transform:translateY(0) scale(.6);transform-origin:100% 100%;white-space:normal;width:max-content;max-width:min(260px,calc(100vw - 110px));pointer-events:auto}
.ks-buddy .ks-say.on{transform:none}
.ks-buddy .ks-say::after{left:auto;right:-14px;bottom:14px;margin:0;border:8px solid transparent;border-right:0;border-left-color:#fff}
.ks-buddy .ks-say .h{display:block;font-size:13px;color:#0369a1;margin-bottom:2px}
@media(max-width:600px){.ks-buddy .ks{--w:60px}.ks-buddy .ks-say{right:66px;font-size:14px}}
`;
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  const fxShape = {
    spark: c => `<svg viewBox="0 0 20 20" width="22" height="22"><path d="M10 0l2.6 7.4L20 10l-7.4 2.6L10 20l-2.6-7.4L0 10l7.4-2.6z" fill="${c || '#ffd43b'}" stroke="#fff" stroke-width="1"/></svg>`,
    star: () => fxShape.spark('#38bdf8'),
    heart: () => '<svg viewBox="0 0 20 18" width="22" height="20"><path d="M10 17S1 11 1 5.5A4.5 4.5 0 0 1 10 3a4.5 4.5 0 0 1 9 2.5C19 11 10 17 10 17z" fill="#ff4d6d" stroke="#fff" stroke-width="1.2"/></svg>',
    note: () => '<b style="font:700 24px serif;color:#0ea5e9;text-shadow:0 2px 0 #fff">♪</b>',
    q: () => '<b style="font:800 30px Prompt,sans-serif;color:#0369a1;text-shadow:0 2px 0 #fff">?</b>',
    bang: () => '<b style="font:800 30px Prompt,sans-serif;color:#e0202e;text-shadow:0 2px 0 #fff">!</b>',
    zzz: () => '<b style="font:800 20px Prompt,sans-serif;color:#5d7290">Z</b>',
    dots: () => '<b style="font:800 26px Prompt,sans-serif;color:#0ea5e9">•</b>',
    sweat: () => '<svg viewBox="0 0 16 22" width="16" height="22"><path d="M8 0C8 0 0 10 0 14a8 8 0 0 0 16 0C16 10 8 0 8 0z" fill="#7dd3fc" stroke="#fff" stroke-width="1.2"/></svg>',
    tear: () => '<svg viewBox="0 0 16 22" width="12" height="17"><path d="M8 0C8 0 0 10 0 14a8 8 0 0 0 16 0C16 10 8 0 8 0z" fill="#60c3f5"/></svg>',
    cloud: () => '<svg viewBox="0 0 60 34" width="58" height="34"><path d="M14 32a12 12 0 0 1 0-24 16 16 0 0 1 30 2 11 11 0 0 1 2 22z" fill="#9aa7b6" opacity=".85"/></svg>',
  };
  function emit(el, kind) {
    const fx = el.querySelector('.ks-fx'); if (!fx || reduce && kind !== 'tear') return;
    if (kind === 'confetti') { for (let i = 0; i < 26; i++) { const c = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 90; c.style.cssText = `left:50%;top:40%;width:8px;height:12px;border-radius:2px;background:${['#e0202e', '#0ea5e9', '#ffd43b', '#c3ccd8', '#22c55e'][i % 5]};--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d - 30}px;animation:ks-burst 1.3s cubic-bezier(.2,.8,.4,1) forwards`; fx.append(c); setTimeout(() => c.remove(), 1400); } return; }
    if (kind === 'tear') { [[33, 62], [64, 62]].forEach(([x, y], i) => { const c = document.createElement('i'); c.innerHTML = fxShape.tear(); c.style.cssText = `left:${x}%;top:${y}%;animation:ks-fall 1.4s ease-in ${i * .3}s forwards;opacity:0`; fx.append(c); setTimeout(() => c.remove(), 2200); }); return; }
    const spots = { sweat: [[80, 30]], cloud: [[30, 0]], zzz: [[78, 22], [86, 10], [94, -2]], dots: [[60, 8], [70, 8], [80, 8]], q: [[82, 10]], bang: [[82, 8]] }[kind] || [[10, 30], [86, 22], [20, 6], [76, 2], [50, -6]];
    spots.forEach(([x, y], i) => { const c = document.createElement('i'); c.innerHTML = (fxShape[kind] || fxShape.spark)(); c.style.cssText = `left:${x}%;top:${y}%;--r:${(Math.random() - .5) * 40}deg;animation-delay:${i * .15}s;opacity:0`; fx.append(c); setTimeout(() => c.remove(), 1800 + i * 150); });
  }
  function make(opt = {}) {
    const el = document.createElement('div'); el.className = 'ks'; el.tabIndex = 0; el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'น้องคำแสด');
    if (opt.size) el.style.setProperty('--w', typeof opt.size === 'number' ? opt.size + 'px' : opt.size);
    el.innerHTML = `<div class="ks-sh"></div><div class="ks-bob"><div class="ks-head"><img src="/m/head.webp" alt="" draggable="false"><svg viewBox="0 0 ${W} ${HH}" aria-hidden="true"><defs><filter id="kf" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter><filter id="kb"><feGaussianBlur stdDeviation="6"/></filter></defs><g class="ks-face"></g><g class="ks-lid"></g></svg></div><img class="ks-body" src="/m/body.webp" alt="" draggable="false"><img class="ks-alt" alt="" draggable="false"></div><div class="ks-fx"></div><div class="ks-say" role="status" aria-live="polite"></div>`;
    let mood = 'idle', tSay, tMood, tBlink, tTurn;
    const alt = () => el.querySelector('.ks-alt');
    const turn = seq => { clearInterval(tTurn); el.classList.remove('turn'); if (reduce || !seq) return; let i = 0; tTurn = setInterval(() => { const c = seq[i++]; if (c === undefined || c === 'f') { clearInterval(tTurn); el.classList.remove('turn'); return; } if (c !== '.') { alt().src = `/m/${c === 'b' ? 'back' : 'side'}.webp`; alt().style.transform = `translateX(-50%) scaleX(${c === 'm' ? -1 : 1})`; el.classList.add('turn'); } }, 110); };
    const face = el.querySelector('.ks-face'), lid = el.querySelector('.ks-lid'), say = el.querySelector('.ks-say');
    const setFace = m => face.innerHTML = (MOODS[m]?.face || []).map(k => FACE[k]).join('');
    const blink = () => { clearTimeout(tBlink); tBlink = setTimeout(() => { if (!document.hidden && !['happy', 'love', 'celebrate', 'tired', 'down'].includes(mood)) { lid.innerHTML = FACE.blink; setTimeout(() => lid.innerHTML = '', 140); } blink(); }, 2500 + Math.random() * 3500); };
    const api = {
      el,
      mood(m, ms = 2600) { if (!MOODS[m]) m = 'idle'; mood = m; el.dataset.mood = m; setFace(m); el.querySelector('.ks-bob').style.animation = 'none'; void el.offsetWidth; el.querySelector('.ks-bob').style.animation = ''; if (MOODS[m].fx) emit(el, MOODS[m].fx); turn(TURN[MOODS[m].turn]); clearTimeout(tMood); if (ms && opt.rest !== false) tMood = setTimeout(() => api.mood(opt.base || 'idle', 0), ms); return api; },
      say(text, ms = 3500) { clearTimeout(tSay); if (!text) { say.classList.remove('on'); return api; } say.innerHTML = text; say.classList.toggle('wrap', text.length > 24); say.classList.add('on'); if (ms) tSay = setTimeout(() => say.classList.remove('on'), ms); return api; },
      react(m, text, ms) { api.mood(m, ms); const s = text ?? (MOODS[m]?.say || [])[Math.random() * 2 | 0]; if (s) api.say(s, ms ? ms + 600 : 3500); return api; },
    };
    el.addEventListener('click', () => (opt.onTap || (() => api.react(TAP[Math.random() * TAP.length | 0])))());
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && mood === (opt.base || 'idle')) api.mood('happy', 1400); });
    api.mood(opt.mood || 'idle', opt.mood && opt.mood !== 'idle' ? 2600 : 0); blink();
    return api;
  }
  // ผู้ช่วยลอยมุมจอ
  let buddy;
  const Kham = {
    make, MOODS: Object.keys(MOODS),
    mount(host, opt) { const k = make(opt); host.replaceChildren(k.el); return k; },
    buddy(tips = []) {
      if (buddy) return buddy; const wrap = document.createElement('div'); wrap.className = 'ks-buddy';
      let i = 0; const k = make({ size: 74, onTap: () => { const t = Kham.tips[i++ % Math.max(1, Kham.tips.length)]; k.react(t?.[1] || TAP[i % TAP.length], t ? `<span class="h">น้องคำแสดแนะนำ</span>${t[0]}` : null, 0); k.say(t ? `<span class="h">น้องคำแสดแนะนำ</span>${t[0]}` : 'แตะฉันเพื่อดูคำแนะนำนะ', 6000); } });
      wrap.append(k.el); document.body.append(wrap); Kham.tips = tips; buddy = k; return k;
    },
    tips: [],
  };
  window.Kham = Kham;
})();
