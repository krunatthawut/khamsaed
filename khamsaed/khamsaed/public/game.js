// ของใช้ร่วมของระบบเกม: ตัวละครสะสม เลเวล ป้าย อารมณ์ (ใช้ทั้งหน้าครูและหน้านักเรียน)
(() => {
  const sp = (x, y, r = 14, c = '#ffd43b') => `<path d="M${x} ${y - r}l${r * .28} ${r * .72} ${r * .72} ${r * .28}-${r * .72} ${r * .28}-${r * .28} ${r * .72}-${r * .28}-${r * .72}-${r * .72}-${r * .28} ${r * .72}-${r * .28}z" fill="${c}" stroke="#fff" stroke-width="3"/>`;
  const ACC = {
    glasses: '<g stroke="#3b1a12" stroke-width="9" fill="rgba(255,255,255,.2)"><circle cx="193" cy="330" r="47"/><circle cx="330" cy="330" r="47"/><path d="M240 325 Q262 310 283 325" fill="none"/></g>',
    beret: '<g transform="rotate(-16 150 66)"><ellipse cx="150" cy="70" rx="98" ry="40" fill="#2b2f6b"/><ellipse cx="150" cy="58" rx="84" ry="26" fill="#3b3f8f"/><circle cx="150" cy="28" r="13" fill="#2b2f6b"/></g>',
    phones: '<path d="M78 320 C66 40 458 40 446 320" stroke="#0b2545" stroke-width="22" fill="none" stroke-linecap="round"/><rect x="48" y="272" width="60" height="104" rx="26" fill="#38bdf8" stroke="#0b2545" stroke-width="9"/><rect x="416" y="272" width="60" height="104" rx="26" fill="#38bdf8" stroke="#0b2545" stroke-width="9"/>',
    goggles: '<rect x="132" y="288" width="260" height="86" rx="40" fill="rgba(125,211,252,.38)" stroke="#334155" stroke-width="10"/><path d="M262 292 V370" stroke="#334155" stroke-width="8"/><g transform="translate(418 360)"><path d="M10 0h30v24l28 54a10 10 0 0 1-9 14H-9a10 10 0 0 1-9-14l28-54z" fill="#a7f3d0" stroke="#065f46" stroke-width="6"/><circle cx="24" cy="70" r="7" fill="#10b981"/></g>',
    band: '<path d="M96 236 Q262 190 428 236 L428 276 Q262 230 96 276 Z" fill="#0ea5e9" stroke="#075985" stroke-width="6"/><path d="M104 256 Q262 211 420 256" stroke="#fff" stroke-width="8" fill="none"/><circle cx="440" cy="380" r="26" fill="#facc15" stroke="#a16207" stroke-width="6"/><path d="M430 330 L440 356 L450 330" stroke="#e0202e" stroke-width="10" fill="none"/>',
    halo: `<ellipse cx="262" cy="-8" rx="124" ry="26" fill="none" stroke="#ffd43b" stroke-width="15" opacity=".95"/><ellipse cx="262" cy="-8" rx="124" ry="26" fill="none" stroke="#fff7c2" stroke-width="5"/>${sp(90, 120, 16)}${sp(440, 90, 12)}`,
    wizard: `<path d="M150 118 L298 -176 L384 118 Z" fill="#6d28d9" stroke="#4c1d95" stroke-width="9" stroke-linejoin="round"/><ellipse cx="266" cy="120" rx="156" ry="30" fill="#5b21b6"/>${sp(250, 0, 16)}${sp(310, 60, 12)}${sp(220, 80, 10)}`,
    night: `${sp(60, 100, 16, '#fde68a')}${sp(470, 60, 12, '#fde68a')}${sp(450, 210, 9, '#fde68a')}<path d="M70 230 a36 36 0 1 0 30 -58 a28 28 0 1 1 -30 58z" fill="#fde68a"/>`,
    tiara: '<path d="M184 74 L212 18 L238 62 L262 2 L286 62 L312 18 L340 74 Z" fill="#eef2f7" stroke="#94a3b8" stroke-width="7" stroke-linejoin="round"/><circle cx="262" cy="42" r="11" fill="#38bdf8"/><circle cx="214" cy="56" r="7" fill="#f9a8d4"/><circle cx="310" cy="56" r="7" fill="#f9a8d4"/>',
    silver: `${sp(70, 80, 18, '#e2e8f0')}${sp(460, 140, 14, '#e2e8f0')}${sp(420, 20, 10, '#fff')}`,
    gold: `<path d="M166 70 L198 -14 L234 42 L262 -34 L290 42 L326 -14 L358 70 Z" fill="#facc15" stroke="#a16207" stroke-width="9" stroke-linejoin="round"/><circle cx="262" cy="22" r="12" fill="#ef4444"/>${sp(60, 90, 18)}${sp(470, 70, 14)}`,
  };
  const CH = [
    ['c1', 'คำแสดคลาสสิก', 1, '', ''], ['c2', 'คำแสดนักอ่าน', 1, 'glasses', ''], ['c3', 'คำแสดศิลปิน', 1, 'beret', ''], ['c4', 'คำแสดนักดนตรี', 1, 'phones', ''],
    ['c5', 'คำแสดนักวิทย์', 2, 'goggles', ''], ['c6', 'คำแสดนักกีฬา', 2, 'band', ''], ['c7', 'คำแสดนางฟ้า', 2, 'halo', ''],
    ['c8', 'คำแสดพ่อมด', 3, 'wizard', ''], ['c9', 'คำแสดราตรี', 3, 'night', 'brightness(.78) saturate(1.15) hue-rotate(-8deg)'], ['c10', 'คำแสดเจ้าหญิง', 3, 'tiara', ''],
    ['c11', 'คำแสดเงินยวง', 4, 'silver', 'grayscale(1) brightness(1.12) contrast(1.06)'], ['c12', 'คำแสดทองคำ', 4, 'gold', 'sepia(1) saturate(2.6) hue-rotate(-10deg) brightness(1.04)'],
  ].map(([code, name, r, acc, f]) => ({ code, name, r, acc, f }));
  const RAR = { 1: ['ธรรมดา', '#64748b', '#e2e8f0'], 2: ['หายาก', '#0369a1', '#bae6fd'], 3: ['พิเศษ', '#7c3aed', '#ddd6fe'], 4: ['ตำนาน', '#b45309', '#fde68a'] };
  const byCode = c => CH.find(x => x.code === c) || CH[0];
  const svgAcc = ch => ch.acc ? `<svg class="kc-acc" viewBox="0 0 524 466" aria-hidden="true">${ACC[ch.acc]}</svg>` : '';
  // หัวตัวละคร ใช้เป็นรูปประจำตัว
  const head = (code, size = 48, opt = {}) => { const ch = byCode(code || 'c1');
    return `<span class="kc ${opt.lock ? 'lock' : ''} r${ch.r}" style="--s:${size}px" ${opt.title !== false ? `title="${ch.name}"` : ''}><span class="kc-in" style="${ch.f ? `filter:${ch.f}` : ''}"><img src="/m/head.webp" alt="" draggable="false" loading="lazy">${svgAcc(ch)}</span></span>`; };
  // แต่งตัวมาสคอตเต็มตัว (Kham.make)
  const dress = (k, code) => { const ch = byCode(code); const el = k.el || k; el.querySelectorAll('.kc-acc').forEach(x => x.remove()); for (const s of el.querySelectorAll('.ks-head,.ks-body,.ks-alt')) s.style.filter = ch.f || ''; if (ch.acc) el.querySelector('.ks-head')?.insertAdjacentHTML('beforeend', svgAcc(ch)); return ch; };
  const LV = ['เมล็ดคำแสด', 'ต้นกล้า', 'ใบอ่อน', 'ดอกตูม', 'ดอกแรกแย้ม', 'ดอกบาน', 'ช่อคำแสด', 'ต้นคำแสดใหญ่', 'สวนคำแสด', 'ตำนานคำแสด'];
  const lvName = l => LV[Math.min(LV.length, Math.max(1, l)) - 1];
  const BADGE = { first: ['🌱', 'ส่งงานชิ้นแรก', 'ส่งงานครั้งแรกในห้องนี้'], five: ['✋', 'ส่งครบ 5 งาน', 'ส่งงานแล้ว 5 ชิ้น'], ten: ['🏆', 'ส่งครบ 10 งาน', 'ส่งงานแล้ว 10 ชิ้น'], early: ['🐦', 'นกน้อยตื่นเช้า', 'ส่งงานก่อนกำหนดอย่างน้อย 1 วัน'], streak3: ['🔥', 'ตรงเวลา 3 งานติด', 'ส่งตรงเวลาต่อเนื่อง 3 งาน'], allin: ['✅', 'ไม่มีงานค้าง', 'ส่งครบทุกงานที่ได้รับ'], mood7: ['🌈', 'ใจดีทุกวัน', 'เช็กอารมณ์ครบ 7 วัน'], collector: ['📒', 'นักสะสม', 'สะสมตัวละครครบ 5 แบบ'], legend: ['👑', 'ผู้ครองทองคำ', 'ได้คำแสดทองคำ'], star: ['⭐', 'ดาวจากครู', 'ครูให้ดาวพิเศษ'] };
  const MOOD = { 1: ['☀️', 'สดใส'], 2: ['🌤️', 'ดี'], 3: ['☁️', 'เฉยๆ'], 4: ['🌧️', 'ไม่ค่อยดี'], 5: ['⛈️', 'แย่มาก'] };
  const XPK = { sub: 'ส่งงาน', ontime: 'ส่งตรงเวลา', early: 'ส่งล่วงหน้า', mood: 'เช็กอารมณ์', bonus: 'ดาวจากครู', hatch: 'ฟักไข่', gold: 'ช่วงเวลาทอง', lucky: 'ดาวนำโชค', fr: 'โบนัสส่งครบชุด', streak: 'ตรงเวลาต่อเนื่อง', goal: 'เป้าหมายห้องสำเร็จ', praise: 'คำชมจากครู', kudo: 'หัวใจจากเพื่อน', give: 'ส่งหัวใจให้เพื่อน', redeem: 'แลกรางวัล', pgoal: 'เป้าหมายของฉันสำเร็จ', water: 'รดน้ำต้นไม้ของห้อง' };
  // สติกเกอร์คำชม (เสริมแรงทางบวกแบบเจาะจงพฤติกรรม) หัวใจจากเพื่อน และเรื่องที่ขอความช่วยเหลือได้
  const PRAISE = { effort: ['💪', 'ขยันตั้งใจ'], kind: ['💖', 'มีน้ำใจ'], idea: ['💡', 'ความคิดสร้างสรรค์'], grow: ['🌱', 'พัฒนาขึ้นมาก'], focus: ['🎯', 'มีสมาธิ'], brave: ['🦁', 'กล้าแสดงออก'], team: ['🤝', 'ทำงานเป็นทีม'], neat: ['✨', 'งานเรียบร้อย'], star: ['🌟', 'ดาวประจำสัปดาห์'] };
  const KUDO = { help: ['🤲', 'ช่วยเหลือฉัน'], kind: ['💗', 'ใจดี'], smart: ['⭐', 'เก่งมาก'], fun: ['😄', 'ทำให้ยิ้มได้'], team: ['🤝', 'เพื่อนร่วมทีมที่ดี'] };
  const HELP = { basic: ['🍞', 'ไม่สบาย หิว หรือเหนื่อย'], safe: ['🛡️', 'มีเรื่องไม่สบายใจ หรือถูกแกล้ง'], study: ['📘', 'เรียนไม่เข้าใจ อยากให้ครูช่วย'], talk: ['💬', 'อยากคุยกับครู'] };
  const VIS = { teacher: ['🔒', 'ครูเท่านั้น'], pick: ['👥', 'ครูและเพื่อนที่เลือก'], class: ['🏫', 'ครูและเพื่อนทั้งห้อง'] };
  const EMO = { wave: ['👋', 'โบกมือ'], wai: ['🙏', 'ไหว้'], bow: ['🙇', 'โค้ง'], clap: ['👏', 'ปรบมือ'], cheer: ['🙌', 'เย้!'], thumbs: ['👍', 'ยกนิ้ว'], heart: ['💖', 'หัวใจ'], laugh: ['😂', 'หัวเราะ'], think: ['🤔', 'คิด'], hand: ['✋', 'ยกมือ'], point: ['👉', 'ชี้'], shrug: ['🤷', 'ยักไหล่'], jump: ['🦘', 'กระโดด'], dance: ['💃', 'เต้น'], dance2: ['🕺', 'เต้นมันส์'], sad: ['😔', 'เศร้า'], cry: ['😭', 'ร้องไห้'], shy: ['☺️', 'เขิน'], wow: ['😮', 'ว้าว'], sleep: ['😴', 'ง่วง'] };
  const FACE = { f_happy: ['😊', 'ยิ้ม'], f_laugh: ['😆', 'ขำ'], f_love: ['😍', 'ปลื้ม'], f_wow: ['😲', 'ตกใจ'], f_wink: ['😉', 'ขยิบตา'], f_think: ['🧐', 'สงสัย'], f_shy: ['😳', 'เขินอาย'], f_sad: ['😢', 'เสียใจ'], f_sleepy: ['🥱', 'ง่วงนอน'], f_angry: ['😤', 'หงุดหงิด'] };
  const css = `.kc{--s:48px;position:relative;display:inline-grid;place-items:end center;width:var(--s);height:var(--s);flex:none;border-radius:50%;background:radial-gradient(circle at 50% 38%,#fff 0,#e0f2fe 55%,#bae6fd);box-shadow:0 0 0 2px #fff,0 3px 8px rgba(11,37,69,.18);overflow:visible}
.kc.r2{background:radial-gradient(circle at 50% 38%,#fff,#bae6fd 55%,#38bdf8)}.kc.r3{background:radial-gradient(circle at 50% 38%,#fff,#ddd6fe 55%,#a78bfa)}.kc.r4{background:radial-gradient(circle at 50% 38%,#fffbeb,#fde68a 50%,#f59e0b);box-shadow:0 0 0 2px #fff,0 0 14px rgba(245,158,11,.7)}
.kc-in{position:relative;width:92%;aspect-ratio:524/466;margin-bottom:6%}.kc-in img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.kc-acc{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.ks-head .kc-acc{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.kc.lock{background:#e6eef6}.kc.lock .kc-in{filter:brightness(0) opacity(.18)!important}
.bdg{display:grid;justify-items:center;gap:4px;text-align:center;padding:12px 6px;border-radius:16px;background:#fff;border:1px solid var(--line)}.bdg .e{font-size:30px;line-height:1}.bdg b{font-size:13px;line-height:1.3}.bdg small{font-size:11px;color:var(--mut);line-height:1.3}.bdg.off{opacity:.42;filter:grayscale(1)}
.xpbar{height:12px;border-radius:6px;background:#e6eef6;overflow:hidden;box-shadow:inset 0 1px 2px rgba(0,0,0,.08)}.xpbar i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,#ffd43b,#f59e0b 55%,#e0202e);transition:width .8s cubic-bezier(.2,.8,.3,1)}
.lvchip{display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:999px;font:700 12px Prompt,sans-serif;color:#7c2d12;background:linear-gradient(180deg,#fff7c2,#fde68a);border:1px solid #f59e0b}`;
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  window.Game = { CH, RAR, byCode, head, dress, lvName, BADGE, MOOD, XPK, PRAISE, KUDO, HELP, VIS, EMO, FACE };
})();
