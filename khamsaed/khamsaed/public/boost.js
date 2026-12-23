// น้องคำแสด · แรงจูงใจฝั่งนักเรียน: ห้องเรา (ห้อง 3D ดาวประจำสัปดาห์ เป้าหมายห้อง ต้นไม้ หัวใจถึงเพื่อน ขอความช่วยเหลือ)
// รางวัลของฉัน (คำชม หัวใจ เป้าหมายส่วนตัว แลกรางวัล) และการเลือกว่าใครเห็นความรู้สึก
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
  const call = async (method, u, body) => { let r; try { r = await fetch(u, { method, body: body && JSON.stringify(body), headers: body ? { 'content-type': 'application/json' } : {} }); } catch { throw Error('ส่งไม่สำเร็จ ตรวจอินเทอร์เน็ต'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || 'ระบบขัดข้อง'); return j; };
  const st = document.createElement('style'); st.textContent = `
.bx-world{position:relative;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;align-items:center;padding:22px;border-radius:24px;color:#fff;text-decoration:none;
background:radial-gradient(120% 140% at 100% 0,#7dd3fc 0,#0ea5e9 38%,#075985 100%);box-shadow:0 18px 40px -18px rgba(3,105,161,.65),inset 0 1px 0 rgba(255,255,255,.5)}
.bx-world::before{content:"";position:absolute;inset:0 0 55%;background:linear-gradient(180deg,rgba(255,255,255,.32),transparent);pointer-events:none}
.bx-world h3{color:#fff;font-size:22px}.bx-world p{opacity:.92;font-size:15px}.bx-world .go{position:relative}
.bx-cube{width:92px;height:92px;position:relative;transform-style:preserve-3d;animation:bxspin 9s linear infinite}
.bx-cube i{position:absolute;inset:0;border-radius:14px;border:2px solid rgba(255,255,255,.75);background:linear-gradient(135deg,rgba(255,255,255,.35),rgba(255,255,255,.06))}
.bx-cube i:nth-child(1){transform:translateZ(46px)}.bx-cube i:nth-child(2){transform:rotateY(90deg) translateZ(46px)}.bx-cube i:nth-child(3){transform:rotateY(180deg) translateZ(46px)}.bx-cube i:nth-child(4){transform:rotateY(-90deg) translateZ(46px)}.bx-cube i:nth-child(5){transform:rotateX(90deg) translateZ(46px);background:rgba(255,212,59,.5)}
@keyframes bxspin{from{transform:rotateX(-18deg) rotateY(0)}to{transform:rotateX(-18deg) rotateY(360deg)}}
@media (prefers-reduced-motion:reduce){.bx-cube{animation:none;transform:rotateX(-18deg) rotateY(30deg)}}
.bx-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px;align-items:start}
.bx-gold{display:flex;gap:12px;align-items:center;padding:12px 16px;border-radius:16px;color:#7c2d12;background:linear-gradient(180deg,#fff7c2,#fde68a);border:1px solid #f59e0b;box-shadow:0 0 0 4px rgba(253,230,138,.35);font-weight:600}
.bx-gold .e{font-size:28px;animation:bxpulse 1.4s ease-in-out infinite}@keyframes bxpulse{50%{transform:scale(1.18)}}
.bx-star{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px;align-items:center;background:linear-gradient(135deg,#fffbeb,#fff);border-color:#fcd34d}
.bx-bar{height:14px;border-radius:8px;background:#e6eef6;overflow:hidden;box-shadow:inset 0 1px 2px rgba(0,0,0,.08)}.bx-bar i{display:block;height:100%;border-radius:8px;background:linear-gradient(90deg,#38bdf8,#0ea5e9 60%,#16a34a);transition:width .8s cubic-bezier(.2,.8,.3,1)}
.bx-plant{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px;align-items:center}.bx-plant .pot{font-size:54px;line-height:1;filter:drop-shadow(0 6px 8px rgba(22,101,52,.25))}
.bx-chips{display:flex;flex-wrap:wrap;gap:8px}.bx-chips button{min-height:40px;padding:6px 12px}.bx-chips [aria-pressed=true]{color:#fff;border-color:#0b97dc;background:linear-gradient(180deg,#6fd3ff,#0b97dc)}
.bx-mates{display:flex;flex-wrap:wrap;gap:6px;max-height:220px;overflow:auto;padding:2px}.bx-mates label{display:inline-flex;gap:6px;align-items:center;padding:6px 10px;border:1px solid var(--line);border-radius:999px;background:#fff;cursor:pointer;font-size:14px;min-height:40px}
.bx-mates label:has(input:checked){border-color:#0b97dc;background:#e8f6ff;color:#0369a1;font-weight:600}.bx-mates input{width:18px;height:18px;margin:0}
.bx-fm{display:flex;flex-wrap:wrap;gap:8px}.bx-fm span{display:inline-flex;gap:6px;align-items:center;padding:6px 10px;border-radius:999px;background:#f1f7fd;border:1px solid var(--line);font-size:14px}
.bx-sticks{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px}.bx-stk{display:grid;justify-items:center;gap:2px;text-align:center;padding:12px 6px;border-radius:18px;background:linear-gradient(180deg,#fff,#f1f7fd);border:1px solid var(--line);position:relative}
.bx-stk .e{font-size:34px;line-height:1.1}.bx-stk b{font-size:13px;line-height:1.3}.bx-stk small{font-size:11px}.bx-stk.new::after{content:"ใหม่";position:absolute;top:6px;right:6px;font:700 10px Prompt,sans-serif;color:#fff;background:#e0202e;border-radius:999px;padding:1px 6px}
.bx-shop{display:grid;gap:8px}.bx-item{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:16px;background:#fff}.bx-item .e{font-size:24px}
.bx-vis{display:grid;gap:10px;margin-top:4px}.bx-vis .bx-chips button{font-size:14px}
.bx-pop{position:fixed;inset:0;z-index:80;display:grid;place-items:center;padding:20px;background:rgba(11,37,69,.45);backdrop-filter:blur(4px);animation:bxin .25s ease}
.bx-pop .in{width:min(420px,100%);display:grid;gap:12px;justify-items:center;text-align:center;padding:26px 22px;border-radius:28px;background:linear-gradient(180deg,#fff,#f1f9ff);box-shadow:0 30px 60px -20px rgba(3,105,161,.55)}
.bx-pop .e{font-size:76px;line-height:1;animation:bxpop .6s cubic-bezier(.2,1.6,.4,1)}@keyframes bxpop{from{transform:scale(.2) rotate(-30deg)}}@keyframes bxin{from{opacity:0}}
.bx-help{display:grid;gap:8px}.bx-help button{justify-content:flex-start;white-space:normal;text-align:left;min-height:48px;border-radius:16px}
.bx-sched{display:grid;gap:8px}.bx-sched>div{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px;align-items:center;padding:8px 10px;border-radius:14px;background:#f8fcff;border:1px solid var(--line)}.bx-sched .e{font-size:22px}
`; document.head.append(st);
  const G = window.Game, P = G.PRAISE, KU = G.KUDO, HE = G.HELP;
  let B = null, M = [], FM = [], ctx = {}, pgEdit = false;
  const plantPic = n => ['🌱', '🌿', '🪴', '🌳', '🌳', '🌸', '🌺'][Math.min(6, n)];
  const goalUnit = { subs: 'งานที่ส่ง', kudos: 'หัวใจ', mood: 'การเช็กอารมณ์', water: 'การรดน้ำ' };
  const load = async k => { ctx.K = k; const [b, m, f] = await Promise.all([call('GET', `/api/s/${k}/boost`).catch(() => null), call('GET', `/api/s/${k}/mates`).catch(() => ({ mates: [] })), call('GET', `/api/s/${k}/moods`).catch(() => ({ moods: [] }))]); B = b; M = m.mates; FM = f.moods; return B; };
  const goldBar = () => B?.gold && B.gold.until > Date.now() ? `<div class="bx-gold" role="status"><span class="e">⏰</span><span>ช่วงเวลาทองกำลังเปิด! ส่งงานตอนนี้ได้ EXP ×${B.gold.x} · เหลือ ${Math.max(1, Math.round((B.gold.until - Date.now()) / 6e4))} นาที</span></div>` : '';
  // ---------- แท็บห้องเรา ----------
  const classTab = (o) => { ctx = { ...ctx, ...o }; if (!B) return '<div class="card empty"><p>โหลดข้อมูลไม่ได้ ลองใหม่อีกครั้ง</p></div>';
    const g = B.goal, s = B.star, pl = B.plant;
    return `${goldBar()}<a class="bx-world" href="/world?k=${encodeURIComponent(ctx.K)}"><div class="st" style="gap:8px;position:relative"><h3>ห้องเรียน 3D</h3><p>เดินเล่นในห้อง คุยกับเพื่อน ส่งหัวใจ เตะบอล รดน้ำต้นไม้ และดูงานบนกระดาน</p><span class="btn go big" style="justify-self:start">เข้าห้อง 3D</span></div><div class="bx-cube" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div></a>
    <div class="bx-grid" style="margin-top:16px">
    ${s ? `<div class="card bx-star">${G.head(s.pet, 72)}<div><small style="color:#b45309;font-weight:700">🌟 ดาวประจำสัปดาห์</small><br><b style="font:600 20px Prompt,sans-serif" translate="no">${s.no}. ${esc(s.name)}</b>${s.note ? `<p class="mut wrap" translate="no">“${esc(s.note)}”</p>` : ''}</div></div>` : ''}
    ${g ? `<div class="card st"><div class="row sp"><h3>เป้าหมายของห้องเรา</h3>${g.done ? '<span class="chip c-ok">สำเร็จแล้ว!</span>' : `<span class="chip c-sky">ถึง ${esc(g.end.slice(8, 10))}/${esc(g.end.slice(5, 7))}</span>`}</div><b translate="no">${esc(g.title)}</b><div class="bx-bar"><i style="width:${Math.round(g.n / g.target * 100)}%"></i></div><small class="mut"><span>${goalUnit[g.kind]}</span> ${g.n}/${g.target}${g.reward ? ` · รางวัล: <span translate="no">${esc(g.reward)}</span>` : ''}${g.xp ? ` · ทุกคนได้ +${g.xp} EXP` : ''}</small><small class="mut">ช่วยกันทั้งห้อง ทุกคนมีส่วนร่วม</small></div>` : ''}
    <div class="card st"><div class="row sp"><h3>ความรู้สึกเพื่อนวันนี้</h3><small class="mut">เห็นเฉพาะที่เพื่อนเลือกแชร์</small></div>${FM.length ? `<div class="bx-fm">${FM.map(f => `<span translate="no">${G.MOOD[f.mood][0]} ${f.no}. ${esc(f.name)}</span>`).join('')}</div><small class="mut">ถ้าเพื่อนรู้สึกไม่ดี ลองส่งหัวใจให้กำลังใจกัน</small>` : '<small class="mut">ยังไม่มีเพื่อนแชร์ความรู้สึกกับคุณวันนี้</small>'}</div>
    <div class="card st bx-plant"><span class="pot" aria-hidden="true">${plantPic(pl.stage)}</span><div class="st" style="gap:8px"><h3>ต้นไม้ของห้องเรา</h3><small class="mut">รดน้ำวันละครั้ง ต้นไม้โตขึ้นเมื่อทั้งห้องช่วยกัน · อีก ${pl.next} ครั้งถึงขั้นต่อไป</small><button class="sky" data-bx="water" ${B.watered ? 'disabled' : ''}>${B.watered ? 'วันนี้รดน้ำแล้ว' : '💧 รดน้ำ'}</button></div></div>
    ${B.kudosOn ? `<div class="card st"><div class="row sp"><h3>ส่งหัวใจให้เพื่อน</h3><span class="chip ${B.kudos.left ? 'c-sky' : 'c-sil'}">เหลือ ${B.kudos.left}/3 ดวง</span></div>
      <label>เพื่อน<select id="bxto"><option value="">เลือกเพื่อน</option>${M.map(m => `<option value="${m.no}" translate="no">${m.no}. ${esc(m.name)}</option>`).join('')}</select></label>
      <div class="bx-chips" role="group" aria-label="เหตุผล">${Object.entries(KU).map(([k, [e, n]], i) => `<button type="button" data-bxk="${k}" aria-pressed="${i === 0}">${e} ${n}</button>`).join('')}</div>
      <button class="go" data-bx="kudo" ${B.kudos.left ? '' : 'disabled'}>💖 ส่งหัวใจ</button><small class="mut">ชื่นชมเพื่อนจากเรื่องดีที่เพื่อนทำ เพื่อนได้ +3 EXP</small></div>` : ''}
    <div class="card st"><h3>อยากให้ครูช่วย</h3>${B.help ? `<div class="soft"><b>ครูได้รับเรื่องของคุณแล้ว</b><br><small class="mut"><span>${HE[B.help.kind]?.[1] || ''}</span> · <span>ครูจะติดต่อกลับนะ</span></small></div>` : ''}
      <div class="bx-help">${Object.entries(HE).map(([k, [e, n]]) => `<button type="button" data-bx="help" data-k="${k}"><span style="font-size:22px">${e}</span>${n}</button>`).join('')}</div><small class="mut">🔒 เรื่องนี้เห็นเฉพาะครูของวิชานี้ เพื่อนไม่เห็น</small></div>
    </div>`; };
  // ---------- รางวัลของฉัน (ในแท็บของฉัน) ----------
  const meTab = () => { if (!B) return ''; const sc = B.sched, pg = pgEdit && B.pgoal ? { ...B.pgoal, done: true } : B.pgoal, newP = B.praises.filter(p => !p.seen).length;
    const icon = k => k === 'neg' ? '🎟️' : '🎁';
    return `${goldBar()}<div class="card st"><div class="row sp"><h3>คำชมจากครู</h3>${newP ? `<span class="chip c-red">ใหม่ ${newP}</span>` : ''}</div>${B.praises.length ? `<div class="bx-sticks">${B.praises.map(p => `<div class="bx-stk ${p.seen ? '' : 'new'}"><span class="e">${P[p.kind]?.[0] || '⭐'}</span><b>${P[p.kind]?.[1] || ''}</b>${p.msg ? `<small class="mut wrap" translate="no">${esc(p.msg)}</small>` : ''}${p.xp ? `<small style="color:#16a34a;font-weight:700">+${p.xp} EXP</small>` : ''}</div>`).join('')}</div>` : '<small class="mut">ตั้งใจเรียนต่อไป แล้วสติกเกอร์คำชมจะมาอยู่ตรงนี้</small>'}</div>
    <div class="card st"><div class="row sp"><h3>หัวใจจากเพื่อน</h3><span class="chip c-sky">💖 ${B.kudos.n}</span></div>${B.kudos.recent.length ? B.kudos.recent.map(k => `<div class="row" style="gap:8px"><span style="font-size:20px">${KU[k.kind]?.[0] || '💖'}</span><span><b translate="no">${k.no ? k.no + '. ' + esc(k.name) : ''}</b> ${KU[k.kind]?.[1] ? 'ชมว่า' + KU[k.kind][1] : ''}</span></div>`).join('') : '<small class="mut">ยังไม่มีหัวใจ ลองเป็นคนแรกที่ส่งหัวใจให้เพื่อนดูสิ</small>'}</div>
    <div class="card st"><div class="row sp"><h3>เป้าหมายของฉัน</h3>${B.pdone ? `<span class="chip c-ok">ทำสำเร็จ ${B.pdone} ครั้ง</span>` : ''}</div>
      ${pg && !pg.done ? `<div class="soft"><small class="mut">กำลังทำ</small><br><b class="wrap" translate="no">${esc(pg.text)}</b></div><label>ทำได้แล้ว! ได้เรียนรู้อะไรบ้าง (ไม่บังคับ)<textarea id="bxref" rows="2" maxlength="300"></textarea></label><div class="row"><button class="go" data-bx="pdone">ทำสำเร็จแล้ว +5 EXP</button><button class="ghost" data-bx="pedit">เปลี่ยนเป้าหมาย</button></div>`
        : `${pg?.done && !pgEdit ? `<small class="mut">ล่าสุด: <span translate="no">${esc(pg.text)}</span> ✓</small>` : ''}<label>ตั้งเป้าหมายเล็ก ๆ ของตัวเอง<input id="bxpg" maxlength="140" placeholder="เช่น ส่งงานก่อนกำหนดทุกงานในสัปดาห์นี้"></label><div class="row"><button class="sky" data-bx="pgoal">ตั้งเป้าหมาย</button>${pgEdit && B.pgoal && !B.pgoal.done ? '<button class="ghost" data-bx="pcancel">ยกเลิก</button>' : ''}</div>`}
      <small class="mut">เป้าหมายที่เลือกเองช่วยให้เก่งขึ้นในแบบของตัวเอง</small></div>
    ${sc ? `<div class="card st"><h3>โบนัสในห้องนี้</h3><div class="bx-sched">${sc.fr ? `<div><span class="e">📦</span><span>ส่งครบทุก ${sc.fr.n} งาน รับโบนัส +${sc.fr.xp} EXP<div class="bx-bar" style="margin-top:6px"><i style="width:${sc.fr.at / sc.fr.n * 100}%"></i></div><small class="mut">อีก ${sc.fr.n - sc.fr.at} งาน</small></span></div>` : ''}${sc.vr ? '<div><span class="e">🍀</span><span>ส่งงานแต่ละครั้งมีลุ้นได้ดาวนำโชค</span></div>' : ''}${sc.streak != null ? `<div><span class="e">🔥</span><span>ส่งตรงเวลาต่อเนื่อง ${sc.streak} งาน · ครบ 3, 5, 10 งานได้โบนัส</span></div>` : ''}<div><span class="e">🤗</span><span>ส่งช้าไม่ถูกหัก EXP มาส่งเมื่อพร้อมได้เสมอ</span></div></div></div>` : ''}
    ${B.game && B.rewards.length ? `<div class="card st"><div class="row sp"><h3>แลกรางวัล</h3><span class="chip c-sil">มี ${B.have} EXP</span></div><div class="bx-shop">${B.rewards.map(w => `<div class="bx-item"><span class="e">${icon(w.kind)}</span><b class="wrap" translate="no">${esc(w.title)}</b><button class="${B.have >= w.cost ? 'go' : ''}" data-bx="redeem" data-id="${w.id}" ${B.have >= w.cost ? '' : 'disabled'}>${w.cost} EXP</button></div>`).join('')}</div>
      ${B.mine.length ? `<small class="mut">ที่แลกไว้: ${B.mine.map(x => `<span translate="no">${esc(x.title)}</span> (${x.status === 'wait' ? 'รอครูมอบ' : x.status === 'given' ? 'ได้รับแล้ว' : 'ครูคืน EXP'})`).join(' · ')}</small>` : ''}<small class="mut">แลกรางวัลใช้ EXP ที่สะสมไว้ เลเวลไม่ลด</small></div>` : ''}`; };
  // ---------- ป๊อปอัปเมื่อมีคำชมหรือหัวใจใหม่ ----------
  const popup = () => { if (!B) return; if (document.querySelector('.tr-o')) return setTimeout(popup, 1200); const p = B.praises.filter(x => !x.seen), k = B.kudos.recent.filter(x => !x.seen); if (!p.length && !k.length) return;
    const first = p[0], o = document.createElement('div'); o.className = 'bx-pop';
    o.innerHTML = `<div class="in" role="dialog" aria-label="มีกำลังใจมาถึง">${first ? `<span class="e">${P[first.kind]?.[0] || '⭐'}</span><h2>ครูชมว่า “${P[first.kind]?.[1] || ''}”</h2>${first.msg ? `<p class="wrap" translate="no">${esc(first.msg)}</p>` : ''}` : `<span class="e">💖</span><h2>เพื่อนส่งหัวใจให้คุณ</h2>`}
      <p class="mut">${p.length > 1 ? `คำชมใหม่ ${p.length} ชิ้น · ` : ''}${k.length ? `หัวใจจากเพื่อน ${k.length} ดวง` : ''}</p><button class="go big" data-x>ขอบคุณ!</button></div>`;
    document.body.append(o); window.Kham?.burst?.(o); ctx.buddy?.react?.('celebrate', 'มีคนเห็นความตั้งใจของหนูด้วย!', 2600);
    const close = () => { o.remove(); call('POST', `/api/s/${ctx.K}/seen`).catch(() => {}); B.praises.forEach(x => x.seen = 1); B.kudos.recent.forEach(x => x.seen = 1); };
    o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-x]')) close(); }); o.querySelector('button').focus(); };
  // ---------- ใครเห็นความรู้สึก ----------
  const VK = 'ks_vis', SK = 'ks_share', store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
  let visC = [];
  const visUI = (classes) => { visC = classes; const v = store(VK) || 'teacher';
    return `<div class="bx-vis"><b style="font-size:15px">ใครเห็นความรู้สึกนี้ได้บ้าง</b><div class="bx-chips" role="radiogroup" aria-label="ใครเห็นได้">${Object.entries(G.VIS).map(([k, [e, n]]) => `<button type="button" role="radio" data-vis="${k}" aria-pressed="${v === k}" aria-checked="${v === k}">${e} ${n}</button>`).join('')}</div><div id="bxpick" ${v === 'pick' ? '' : 'hidden'}></div><small class="mut" id="bxvn">${visNote(v)}</small></div>`; };
  const visNote = v => v === 'teacher' ? 'มีแค่ครูกับคุณที่เห็น' : v === 'pick' ? 'ครูและเพื่อนที่คุณติ๊กเลือกเห็นแค่รูปอากาศ ข้อความถึงครูยังเป็นความลับ' : 'ครูและเพื่อนในห้องเห็นแค่รูปอากาศ ข้อความถึงครูยังเป็นความลับ';
  const fillPick = async () => { const box = document.getElementById('bxpick'); if (!box || box.dataset.ok) return; box.innerHTML = '<small class="mut">กำลังโหลดรายชื่อเพื่อน…</small>'; const saved = store(SK) || {};
    const lists = await Promise.all(visC.map(c => call('GET', `/api/s/${c.key}/mates`).then(r => [c, r.mates]).catch(() => [c, []])));
    box.innerHTML = lists.map(([c, l]) => `<div class="st" style="gap:6px">${visC.length > 1 ? `<small style="font-weight:600" translate="no">${esc(c.label)}</small>` : ''}<div class="bx-mates" data-key="${esc(c.key)}">${l.map(m => `<label translate="no"><input type="checkbox" value="${m.no}" ${(saved[c.key] || []).includes(m.no) ? 'checked' : ''}>${m.no}. ${esc(m.name)}</label>`).join('') || '<small class="mut">ยังไม่มีเพื่อนในห้องนี้</small>'}</div></div>`).join(''); box.dataset.ok = 1; };
  const visBind = root => { root.querySelectorAll('[data-vis]').forEach(b => b.onclick = () => { root.querySelectorAll('[data-vis]').forEach(x => { x.setAttribute('aria-pressed', x === b); x.setAttribute('aria-checked', x === b); }); store(VK, b.dataset.vis); const p = document.getElementById('bxpick'); if (p) { p.hidden = b.dataset.vis !== 'pick'; if (!p.hidden) fillPick(); } const n = document.getElementById('bxvn'); if (n) n.textContent = visNote(b.dataset.vis); });
    if ((store(VK) || 'teacher') === 'pick') fillPick(); };
  const visVal = () => { const vis = document.querySelector('[data-vis][aria-pressed=true]')?.dataset.vis || 'teacher', share = {};
    if (vis === 'pick') { document.querySelectorAll('.bx-mates').forEach(x => share[x.dataset.key] = [...x.querySelectorAll('input:checked')].map(i => +i.value)); store(SK, { ...(store(SK) || {}), ...share }); }
    return { vis, share }; };
  const visDone = (v, share) => v === 'pick' ? `ครูและเพื่อน ${share?.length || 0} คนที่คุณเลือกเห็น` : v === 'class' ? 'ครูและเพื่อนทั้งห้องเห็น' : 'มีแค่ครูกับคุณที่เห็น';
  // ---------- ปุ่มต่าง ๆ ----------
  document.addEventListener('click', async e => { const b = e.target.closest('[data-bx],[data-bxk]'); if (!b || !ctx.K) return; const t = ctx.toast || (() => {});
    if (b.dataset.bxk) { b.parentElement.querySelectorAll('[data-bxk]').forEach(x => x.setAttribute('aria-pressed', x === b)); return; }
    const a = b.dataset.bx, K = ctx.K; b.disabled = true;
    try {
      if (a === 'water') { const r = await call('POST', `/api/s/${K}/water`); t(`รดน้ำแล้ว! ต้นไม้ของห้องได้รับน้ำ ${r.n} ครั้ง`, 'happy'); }
      else if (a === 'kudo') { const no = document.getElementById('bxto')?.value; if (!no) { b.disabled = false; return t('เลือกเพื่อนก่อนนะ', 'think'); } const kind = document.querySelector('[data-bxk][aria-pressed=true]')?.dataset.bxk || 'kind'; await call('POST', `/api/s/${K}/kudo`, { no: +no, kind }); t('ส่งหัวใจแล้ว เพื่อนต้องดีใจแน่ ๆ', 'love'); }
      else if (a === 'help') { const k = b.dataset.k, d = document.getElementById('hd') || document.body.appendChild(Object.assign(document.createElement('dialog'), { id: 'hd' }));
        d.innerHTML = `<form class="st" method="dialog"><div class="row sp"><h2>${HE[k][0]} ${HE[k][1]}</h2><button class="icon ghost" value="x" aria-label="ปิด">✕</button></div><label>เล่าให้ครูฟังสั้น ๆ (ไม่บังคับ)<textarea id="bxhn" rows="3" maxlength="300"></textarea></label><small class="mut">🔒 เฉพาะครูของวิชานี้เห็น ถ้าเป็นเรื่องฉุกเฉิน บอกครูหรือผู้ใหญ่ที่อยู่ใกล้ทันที</small><div class="row end"><button value="x">ยกเลิก</button><button class="go" value="ok">ส่งถึงครู</button></div></form>`;
        d.showModal(); b.disabled = false; d.onclose = async () => { if (d.returnValue !== 'ok') return; try { await call('POST', `/api/s/${K}/help`, { kind: k, note: document.getElementById('bxhn').value }); t('ส่งถึงครูแล้ว ครูจะติดต่อกลับนะ', 'love'); ctx.refresh?.(); } catch (x) { t(x.message, 'sad'); } }; return; }
      else if (a === 'pgoal') { await call('POST', `/api/s/${K}/pgoal`, { text: document.getElementById('bxpg').value }); t('ตั้งเป้าหมายแล้ว สู้ ๆ!', 'excited'); pgEdit = false; }
      else if (a === 'pcancel') { pgEdit = false; b.disabled = false; return ctx.rerender?.(); }
      else if (a === 'pedit') { pgEdit = true; b.disabled = false; return ctx.rerender?.(); }
      else if (a === 'pdone') { await call('POST', `/api/s/${K}/pgoal/done`, { reflect: document.getElementById('bxref')?.value || '' }); t('เก่งมาก! ทำเป้าหมายสำเร็จ +5 EXP', 'celebrate'); }
      else if (a === 'redeem') { const w = B.rewards.find(x => x.id === +b.dataset.id); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'แตะอีกครั้งเพื่อแลก'; b.disabled = false; return; } await call('POST', `/api/s/${K}/redeem`, { id: w.id }); t('แลกแล้ว รอครูมอบรางวัลนะ', 'celebrate'); }
      await load(K); ctx.refresh?.();
    } catch (x) { t(x.message, 'sad'); b.disabled = false; } });
  window.Boost = { load, classTab, meTab, popup, visUI, visBind, visVal, visDone, get data() { return B; }, set: o => { ctx = { ...ctx, ...o }; } };
})();
