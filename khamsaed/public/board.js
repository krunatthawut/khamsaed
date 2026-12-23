// น้องคำแสด · กระดานหน้าห้องในห้อง 3D: เขียนร่วมกันแบบเรียลไทม์ จอฉายสื่อ (YouTube สไลด์ เอกสาร รูปภาพ) และเครื่องมือของครู
export const BW = 1920, BH = 720;
export const PAL = ['#0b2545', '#e0202e', '#0ea5e9', '#16a34a', '#f59e0b', '#7c3aed', '#ec4899', '#ffffff', '#111827', '#f97316', '#14b8a6', '#94a3b8'];
export const BGS = { white: 'ไวต์บอร์ด', green: 'กระดานดำ (เขียว)', grid: 'ตาราง', lines: 'เส้นบรรทัด', dots: 'จุดไข่ปลา' };
const FONT = 'Prompt, "Noto Sans Thai", sans-serif';
const inkCol = (c, bg) => c === 0 && bg === 'green' ? '#f8fafc' : PAL[c] || PAL[0];
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export const drawStroke = (g, s, bg) => { const P = s.p; g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = inkCol(s.c, bg); g.lineWidth = s.w;
  if (s.k === 'e') { g.globalCompositeOperation = 'destination-out'; g.strokeStyle = g.fillStyle = '#000'; }
  if (s.k === 'h') { g.globalAlpha = .33; g.lineCap = 'butt'; g.lineWidth = s.w; }
  if (s.k === 'p' || s.k === 'h' || s.k === 'e') {
    if (P.length <= 4) { g.beginPath(); g.arc(P[0], P[1], s.w / 2, 0, 7); g.fill(); }
    else { g.beginPath(); g.moveTo(P[0], P[1]); for (let i = 2; i < P.length - 2; i += 2) g.quadraticCurveTo(P[i], P[i + 1], (P[i] + P[i + 2]) / 2, (P[i + 1] + P[i + 3]) / 2); g.lineTo(P[P.length - 2], P[P.length - 1]); g.stroke(); } }
  else if (s.k === 'l' || s.k === 'a') { const [x1, y1, x2, y2] = P; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    if (s.k === 'a') { const a = Math.atan2(y2 - y1, x2 - x1), L = Math.max(18, s.w * 3.2); g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - L * Math.cos(a - .45), y2 - L * Math.sin(a - .45)); g.lineTo(x2 - L * Math.cos(a + .45), y2 - L * Math.sin(a + .45)); g.closePath(); g.fill(); } }
  else if (s.k === 'r') { const [x1, y1, x2, y2] = P; g.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); }
  else if (s.k === 'o') { const [x1, y1, x2, y2] = P; g.beginPath(); g.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.max(1, Math.abs(x2 - x1) / 2), Math.max(1, Math.abs(y2 - y1) / 2), 0, 0, 7); g.stroke(); }
  else if (s.k === 't') { g.font = `600 ${s.w}px ${FONT}`; g.textBaseline = 'top'; g.fillText(s.s || '', P[0], P[1]); }
  g.restore(); };

export const paintBg = (g, w, h, bg, img) => { const k = w / BW; g.setTransform(1, 0, 0, 1, 0, 0);
  if (bg === 'green') { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#24573f'); gr.addColorStop(1, '#1b4733'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.025)'; for (let i = 0; i < 900; i++) g.fillRect((i * 997) % w, (i * 613) % h, 3 * k + 1, 2 * k + 1); }
  else { g.fillStyle = '#fbfdff'; g.fillRect(0, 0, w, h); g.lineWidth = Math.max(1, 2 * k);
    if (bg === 'grid') { g.strokeStyle = 'rgba(14,165,233,.16)'; for (let x = 60; x < BW; x += 60) { g.beginPath(); g.moveTo(x * k, 0); g.lineTo(x * k, h); g.stroke(); } for (let y = 60; y < BH; y += 60) { g.beginPath(); g.moveTo(0, y * k); g.lineTo(w, y * k); g.stroke(); } }
    if (bg === 'lines') { g.strokeStyle = 'rgba(14,165,233,.22)'; for (let y = 90; y < BH; y += 72) { g.beginPath(); g.moveTo(0, y * k); g.lineTo(w, y * k); g.stroke(); } g.strokeStyle = 'rgba(224,32,46,.35)'; g.beginPath(); g.moveTo(110 * k, 0); g.lineTo(110 * k, h); g.stroke(); }
    if (bg === 'dots') { g.fillStyle = 'rgba(11,37,69,.2)'; for (let x = 48; x < BW; x += 48) for (let y = 48; y < BH; y += 48) { g.beginPath(); g.arc(x * k, y * k, 2.4 * k + .6, 0, 7); g.fill(); } } }
  if (img?.naturalWidth) { const s = Math.min(w / img.naturalWidth, h / img.naturalHeight) * .96, iw = img.naturalWidth * s, ih = img.naturalHeight * s; g.fillStyle = bg === 'green' ? 'rgba(255,255,255,.96)' : '#ffffff'; g.fillRect((w - iw) / 2 - 6 * k, (h - ih) / 2 - 6 * k, iw + 12 * k, ih + 12 * k); g.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih); } };

// ผืนกระดานหนึ่งผืน (ใช้ทั้งพื้นผิวในฉาก 3D และหน้าจอขยาย) เก็บเส้นทั้งหมดและวาดเพิ่มทีละเส้น
export const makeBoard = (w, h) => { const cv = mk(w, h), ink = mk(w, h), bgc = mk(w, h), k = w / BW; let strokes = [], bg = 'white', img = null, info = null;
  const comp = () => { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bgc, 0, 0); if (!strokes.length && !img && info) { g.save(); info(g, w, h); g.restore(); } g.drawImage(ink, 0, 0); B.onchange?.(); };
  const rebg = () => paintBg(bgc.getContext('2d'), w, h, bg, img);
  const reink = () => { const g = ink.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(k, 0, 0, k, 0, 0); for (const s of strokes) drawStroke(g, s, bg); };
  const B = { cv, k, get strokes() { return strokes; }, get bg() { return bg; }, get img() { return img; },
    set(list) { strokes = (list || []).slice(); reink(); comp(); },
    add(s) { if (strokes.some(o => o.id === s.id)) return; strokes.push(s); const g = ink.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); drawStroke(g, s, bg); comp(); },
    remove(ids) { const set = new Set(ids); const n = strokes.length; strokes = strokes.filter(o => !set.has(o.id)); if (strokes.length !== n) { reink(); comp(); } },
    setBg(b) { if (b === bg) return; bg = b; rebg(); reink(); comp(); }, setImg(im) { img = im; rebg(); comp(); }, setInfo(f) { info = f; comp(); }, redraw() { rebg(); reink(); comp(); } };
  rebg(); comp(); return B; };

// ---------- หน้าจอกระดานขยาย + เครื่องมือ + จอฉายสื่อ ----------
export const initBoardUI = ctx => {
  const { $, T, esc, toast, TEACH, base, req, post, onOpen } = ctx;
  const tex = makeBoard(2048, 768), view = makeBoard(BW, BH), all = [tex, view];
  let S = { ink: [], media: null, cfg: { draw: 'pick', bg: 'white', seat: true }, lesson: false, pens: [], hands: [] }, skew = 0, myId = null;
  const can = () => TEACH || S.cfg.draw === 'all' || (S.cfg.draw === 'pick' && S.pens.includes(myId));
  const imgCache = { v: null, im: null };
  const mediaImgUrl = m => `${base}/mimg?v=${encodeURIComponent(m?.v || '')}`;
  const loadImg = () => { const m = S.media; if (!m || m.kind !== 'img') { if (imgCache.im) { imgCache.v = null; imgCache.im = null; all.forEach(b => b.setImg(null)); } return; }
    if (imgCache.v === m.v) return; imgCache.v = m.v; const im = new Image(); im.onload = () => { if (imgCache.v !== m.v) return; imgCache.im = im; all.forEach(b => b.setImg(im)); }; im.onerror = () => toast(T('โหลดรูปบนกระดานไม่ได้')); im.src = mediaImgUrl(m); };

  // ----- DOM -----
  const el = $('#bd'); el.innerHTML = `<div class="bdin">
    <div class="bh"><b>📋 <span>กระดานหน้าห้อง</span></b><span class="chip c-sky" id="bdst"></span><span class="sp1"></span>
      ${TEACH ? '' : '<button class="ghost" id="bdHand" aria-pressed="false">✋ ยกมือ</button>'}
      <button class="icon ghost" id="bdZoom" aria-label="ขยายกระดาน" aria-pressed="false">🔍</button><button class="icon ghost" id="bdX" aria-label="ปิดกระดาน">✕</button></div>
    <div class="bmain"><div class="bwrap" id="bdw"><div class="bpad" id="bdp"><canvas id="bdc" width="${BW}" height="${BH}" aria-label="กระดาน"></canvas><canvas id="bdl" width="${BW}" height="${BH}" aria-hidden="true"></canvas><input id="bdt" maxlength="120" hidden aria-label="พิมพ์ข้อความลงกระดาน" placeholder="พิมพ์แล้วกด Enter"></div></div>
      ${TEACH ? '<aside class="bside" id="bds"></aside>' : ''}</div>
    <div class="btools" id="bdtools"></div>
    <p class="mut bhint" id="bdhint"></p></div>`;
  const cv = $('#bdc'), live = $('#bdl'), lg = live.getContext('2d'), wrap = $('#bdw'), pad = $('#bdp'), tin = $('#bdt');
  view.onchange = () => { const g = cv.getContext('2d'); g.drawImage(view.cv, 0, 0); };
  const TOOLS = [['p', '✏️', 'ปากกา'], ['h', '🖍️', 'ไฮไลต์'], ['e', '🧽', 'ยางลบ'], ['l', '📏', 'เส้นตรง'], ['a', '➡️', 'ลูกศร'], ['r', '⬜', 'สี่เหลี่ยม'], ['o', '⭕', 'วงกลม'], ['t', '🔤', 'ข้อความ'], ['m', '✋', 'เลื่อนดู']];
  const SIZES = { p: [4, 8, 16], h: [24, 40, 64], e: [28, 56, 90], l: [4, 8, 16], a: [4, 8, 16], r: [4, 8, 16], o: [4, 8, 16], t: [36, 56, 84] };
  let tool = 'p', color = 0, size = 1, zoom = false;
  const toolsHTML = () => `<div class="tg" role="toolbar" aria-label="เครื่องมือ">${TOOLS.map(([k, i, n]) => `<button class="tb${tool === k ? ' on' : ''}" data-tool="${k}" aria-pressed="${tool === k}" title="${n}"><span aria-hidden="true">${i}</span><small>${n}</small></button>`).join('')}</div>
    <div class="tg" role="group" aria-label="สี">${PAL.slice(0, 10).map((c, i) => `<button class="sw${color === i ? ' on' : ''}" data-col="${i}" aria-pressed="${color === i}" aria-label="สี ${i + 1}" style="--c:${i === 0 && S.cfg.bg === 'green' ? '#f8fafc' : c}"></button>`).join('')}</div>
    <div class="tg" role="group" aria-label="ขนาด">${[0, 1, 2].map(i => `<button class="sz${size === i ? ' on' : ''}" data-size="${i}" aria-pressed="${size === i}" aria-label="ขนาด ${['เล็ก', 'กลาง', 'ใหญ่'][i]}"><i style="width:${6 + i * 6}px;height:${6 + i * 6}px"></i></button>`).join('')}
      <button class="tb" data-do="undo" title="ย้อนเส้นล่าสุดของฉัน"><span aria-hidden="true">↶</span><small>ย้อน</small></button></div>`;
  const status = () => { const st = $('#bdst'), d = S.cfg.draw;
    st.textContent = TEACH ? (d === 'all' ? 'นักเรียนเขียนได้ทุกคน' : d === 'pick' ? `เขียนได้เฉพาะคนที่ครูเชิญ (${S.pens.length})` : 'นักเรียนดูอย่างเดียว') : can() ? 'เธอเขียนกระดานได้' : 'ดูอย่างเดียว';
    st.className = 'chip ' + (can() ? 'c-sky' : 'c-sil'); const h = $('#bdHand'); if (h) { const up = S.hands.includes(myId); h.setAttribute('aria-pressed', up); h.textContent = up ? '✋ ลดมือ' : '✋ ยกมือ'; h.hidden = can(); }
    $('#bdtools').hidden = !can(); $('#bdtools').innerHTML = can() ? toolsHTML() : '';
    $('#bdhint').textContent = can() ? (innerWidth < innerHeight ? 'หมุนจอเป็นแนวนอนจะเขียนได้ถนัดขึ้น' : 'เขียนด้วยนิ้ว ปากกา หรือเมาส์ ทุกคนในห้องเห็นทันที') : S.cfg.draw === 'off' ? 'ตอนนี้ครูเปิดให้ดูอย่างเดียว' : 'อยากเขียน กด ✋ ยกมือ แล้วรอครูเชิญนะ';
    live.style.cursor = can() ? (tool === 'm' ? 'grab' : tool === 't' ? 'text' : 'crosshair') : 'default'; live.style.pointerEvents = can() || zoom ? 'auto' : 'none'; if (TEACH) side(); };

  // ----- เขียน -----
  const toB = e => { const r = live.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * BW), Math.round((e.clientY - r.top) / r.height * BH)]; };
  let cur = null, panS = null;
  const preview = () => { lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, BW, BH); if (!cur) return; if (cur.k === 'e') { lg.save(); lg.strokeStyle = 'rgba(148,163,184,.55)'; lg.lineWidth = cur.w; lg.lineCap = lg.lineJoin = 'round'; lg.beginPath(); const P = cur.p; lg.moveTo(P[0], P[1]); for (let i = 2; i < P.length; i += 2) lg.lineTo(P[i], P[i + 1]); lg.stroke(); lg.restore(); } else drawStroke(lg, cur, S.cfg.bg); };
  const pending = new Set();
  const send = async s => { pending.add(s); try { const j = await post('/ink', { s }); s.id = j.id; } catch (x) { toast(T(x.message)); } finally { pending.delete(s); } };
  const commit = s => { const P = s.p, isPath = s.k === 'p' || s.k === 'h' || s.k === 'e';
    if (isPath && P.length > 2400) { for (let i = 0; i < P.length; i += 2398) { const part = P.slice(i, i + 2400); if (part.length >= 2) send({ ...s, p: part }); } } else send(s); };
  live.addEventListener('pointerdown', e => { if (!can() && !zoom) return; if (tool === 'm' || !can()) { panS = { x: e.clientX, y: e.clientY, sl: wrap.scrollLeft, st: wrap.scrollTop }; live.setPointerCapture(e.pointerId); return; }
    if (e.button > 0) return; e.preventDefault(); const [x, y] = toB(e);
    if (tool === 't') { openText(x, y); return; }
    live.setPointerCapture(e.pointerId); const w = SIZES[tool][size]; cur = { k: tool, c: color, w, p: ['p', 'h', 'e'].includes(tool) ? [x, y] : [x, y, x, y] }; preview(); });
  live.addEventListener('pointermove', e => { if (panS) { wrap.scrollLeft = panS.sl - (e.clientX - panS.x); wrap.scrollTop = panS.st - (e.clientY - panS.y); return; } if (!cur) return;
    const evs = e.getCoalescedEvents?.() || [e]; for (const ev of evs) { const [x, y] = toB(ev);
      if (['p', 'h', 'e'].includes(cur.k)) { const P = cur.p, lx = P[P.length - 2], ly = P[P.length - 1]; if (Math.hypot(x - lx, y - ly) >= 3) P.push(x, y); } else { cur.p[2] = x; cur.p[3] = y; } } preview(); });
  const up = () => { if (panS) { panS = null; return; } if (!cur) return; const s = cur; cur = null; preview(); if (!['p', 'h', 'e'].includes(s.k) && Math.hypot(s.p[2] - s.p[0], s.p[3] - s.p[1]) < 6) return; commit(s); };
  live.addEventListener('pointerup', up); live.addEventListener('pointercancel', () => { cur = null; panS = null; preview(); });
  const openText = (x, y) => { const r = live.getBoundingClientRect(), k = r.width / BW; tin.hidden = false; tin.value = ''; tin.style.left = (x * k) + 'px'; tin.style.top = (y * k) + 'px'; tin.style.fontSize = Math.max(14, SIZES.t[size] * k) + 'px'; tin.style.color = inkCol(color, S.cfg.bg); tin.dataset.x = x; tin.dataset.y = y; setTimeout(() => tin.focus(), 0); };
  tin.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); const s = tin.value.trim(); tin.hidden = true; if (s) commit({ k: 't', c: color, w: SIZES.t[size], p: [+tin.dataset.x, +tin.dataset.y], s }); } else if (e.key === 'Escape') { e.stopPropagation(); tin.hidden = true; } });
  tin.addEventListener('blur', () => { if (!tin.hidden && tin.value.trim()) tin.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); tin.hidden = true; });
  $('#bdtools').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tool) tool = b.dataset.tool; else if (b.dataset.col) color = +b.dataset.col; else if (b.dataset.size) size = +b.dataset.size;
    else if (b.dataset.do === 'undo') { post('/ink', { op: 'undo' }).then(j => { if (!j.n) toast(T('ยังไม่มีเส้นของเธอให้ย้อน')); }).catch(x => toast(T(x.message))); return; }
    status(); });
  $('#bdZoom').onclick = () => { zoom = !zoom; el.classList.toggle('zoom', zoom); $('#bdZoom').setAttribute('aria-pressed', zoom); if (zoom && !can()) tool = 'm'; status(); fit(); };
  $('#bdX').onclick = () => close();
  const hand = up => post('/hand', { up }).catch(x => toast(T(x.message)));
  if (!TEACH) $('#bdHand').onclick = () => hand(!S.hands.includes(myId));
  const fit = () => { const sideW = TEACH && innerWidth > 900 ? 300 : 0, aw = Math.min(innerWidth - 24 - sideW, 1500), ah = innerHeight - (can() ? (innerWidth < 1100 ? 290 : 240) : 150); let w = Math.min(aw, ah * BW / BH); w = Math.max(260, w); pad.style.width = (zoom ? w * 2 : w) + 'px'; };
  addEventListener('resize', () => { if (!el.hidden) { fit(); status(); } });
  addEventListener('keydown', e => { if (el.hidden) return; if (e.key === 'Escape' && tin.hidden) { e.stopPropagation(); close(); } if ((e.ctrlKey || e.metaKey) && e.key === 'z' && can()) { e.preventDefault(); post('/ink', { op: 'undo' }).catch(() => {}); } }, true);
  const open = () => { el.hidden = false; document.body.classList.add('bdopen'); view.onchange(); status(); fit(); onOpen?.(true); };
  const close = () => { el.hidden = true; tin.hidden = true; cur = null; preview(); document.body.classList.remove('bdopen'); onOpen?.(false); };

  // ----- แผงของครู -----
  let mats = null, confirmClr = '';
  const nm = id => ctx.nameOf(id);
  const side = force => { const s = $('#bds'); if (!s) return; const d = S.cfg.draw, ppl = ctx.students(), key = JSON.stringify([S.lesson, S.cfg, S.hands, S.pens, S.media?.v, S.media?.title, confirmClr, ppl.map(p => p.id)]); if (!force && key === side.key) return; side.key = key;
    s.innerHTML = `<section><button class="${S.lesson ? 'red' : 'go'} wide" data-t="lesson">${S.lesson ? '⏹ จบการสอน (ปล่อยให้เดินได้)' : '🎓 เริ่มสอน (นักเรียนนั่งประจำที่)'}</button>
      <label class="ck"><input type="checkbox" data-t="seat" ${S.cfg.seat ? 'checked' : ''}> เริ่มสอนอัตโนมัติเมื่อครูเขียนหรือเปิดจอ</label></section>
      <section><b>✋ ยกมือ (${S.hands.length})</b>${S.hands.length ? S.hands.map(id => `<div class="pr"><span>${esc(nm(id))}</span><button class="sky" data-t="pen" data-id="${id}">เชิญเขียน</button><button class="ghost" data-t="down" data-id="${id}" aria-label="ลดมือ">ลดมือ</button></div>`).join('') + '<button class="ghost wide" data-t="downAll">ลดมือทุกคน</button>' : '<small class="mut">ยังไม่มีใครยกมือ</small>'}</section>
      <section><b>ใครเขียนกระดานได้</b><div class="seg">${[['off', 'ครูคนเดียว'], ['pick', 'คนที่ครูเชิญ'], ['all', 'ทุกคน']].map(([k, n]) => `<button data-t="draw" data-v="${k}" aria-pressed="${d === k}">${n}</button>`).join('')}</div>
        ${d === 'pick' ? `${S.pens.map(id => `<div class="pr"><span>🖊️ ${esc(nm(id))}</span><button class="ghost" data-t="unpen" data-id="${id}">เลิกเขียน</button></div>`).join('')}
        <div class="row"><select id="bdInv" aria-label="เลือกนักเรียนที่จะเชิญ"><option value="">เชิญนักเรียน…</option>${ppl.filter(p => !S.pens.includes(p.id)).map(p => `<option value="${p.id}">${esc(p.label)}</option>`).join('')}</select></div>` : ''}</section>
      <section><b>📺 จอฉายสื่อ</b>${S.media ? `<div class="pr"><span>${esc(kindName(S.media.kind))}: ${esc(S.media.title || '')}</span></div><div class="row"><button class="ghost" data-t="theater">เปิดดู</button><button class="red" data-t="moff">ปิดจอ</button></div>` : ''}
        <button class="sky wide" data-t="media">${S.media ? 'เปลี่ยนสื่อ' : '＋ เปิดสื่อบนจอ / ใส่รูปบนกระดาน'}</button></section>
      <section><b>พื้นกระดาน</b><select data-t="bg" aria-label="พื้นกระดาน">${Object.entries(BGS).map(([k, n]) => `<option value="${k}" ${S.cfg.bg === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <div class="row"><button class="ghost" data-t="clearS">${confirmClr === 'clearS' ? 'แตะอีกครั้งเพื่อยืนยัน' : 'ลบเส้นของนักเรียน'}</button><button class="ghost" data-t="clear">${confirmClr === 'clear' ? 'แตะอีกครั้งเพื่อล้าง' : 'ล้างกระดาน'}</button></div>
        <button class="ghost wide" data-t="save">⬇️ บันทึกภาพกระดาน</button></section>`; };
  const kindName = k => ({ yt: 'วิดีโอ YouTube', slides: 'Google Slides', gdoc: 'เอกสาร', img: 'รูปบนกระดาน', link: 'ลิงก์' })[k] || 'สื่อ';
  if (TEACH) $('#bds').addEventListener('click', async e => { const b = e.target.closest('[data-t]'); if (!b || b.tagName === 'SELECT' || b.type === 'checkbox') return; const t = b.dataset.t; b.disabled = true;
    try {
      if (t === 'lesson') await post('/lesson', { on: !S.lesson });
      else if (t === 'pen' || t === 'unpen') await post('/pen', { id: b.dataset.id, on: t === 'pen' });
      else if (t === 'down') await post('/hand', { id: b.dataset.id }); else if (t === 'downAll') await post('/hand', { all: 1 });
      else if (t === 'draw') await ctx.setCfg({ draw: b.dataset.v });
      else if (t === 'clear' || t === 'clearS') { if (confirmClr !== t) { confirmClr = t; clearTimeout(side.ct); side.ct = setTimeout(() => { confirmClr = ''; side(true); }, 5000); side(); return; } confirmClr = ''; await post('/ink', { op: t }); toast(T(t === 'clear' ? 'ล้างกระดานแล้ว' : 'ลบเส้นของนักเรียนแล้ว')); }
      else if (t === 'media') return mediaDlg();
      else if (t === 'moff') await post('/media', { off: 1 });
      else if (t === 'theater') { close(); theater(true); }
      else if (t === 'save') { const a = document.createElement('a'); a.download = `กระดาน-${new Date().toISOString().slice(0, 10)}.png`; a.href = view.cv.toDataURL('image/png'); a.click(); }
    } catch (x) { toast(T(x.message)); } finally { b.disabled = false; } });
  if (TEACH) $('#bds').addEventListener('change', async e => { const t = e.target.dataset.t || e.target.id; try {
      if (t === 'bg') await ctx.setCfg({ bg: e.target.value }); else if (t === 'seat') await ctx.setCfg({ seat: e.target.checked }); else if (t === 'bdInv' && e.target.value) await post('/pen', { id: e.target.value, on: true });
    } catch (x) { toast(T(x.message)); } });

  // ----- เลือกสื่อ (ครู) -----
  const md = $('#md');
  const mediaDlg = async () => { md.innerHTML = `<div class="st"><div class="row sp"><h2>เปิดสื่อบนจอ</h2><button class="icon ghost" data-mx aria-label="ปิด">✕</button></div>
    <form id="mdf" class="st"><label>วางลิงก์<input name="url" type="url" required placeholder="https://youtu.be/… หรือ Google Slides / Docs / Drive / Canva / ลิงก์รูป" autocomplete="off"></label><button class="go">📺 เปิดบนจอ</button></form>
    <small class="mut">วิดีโอ YouTube ดูพร้อมกันทั้งห้อง (ครูกดเล่น หยุด เลื่อน นักเรียนตามอัตโนมัติ) · สไลด์ครูเปลี่ยนหน้าให้ทุกคน · ไฟล์ใน Google Drive ต้องตั้งให้ “ทุกคนที่มีลิงก์ดูได้”</small>
    <div class="row"><label class="btn sky">🖼️ อัปโหลดรูปขึ้นกระดาน<input type="file" id="mdu" accept="image/jpeg,image/png,image/webp,image/gif" hidden></label></div>
    <div id="mdl"><small class="mut">กำลังโหลดสื่อจากงานและประกาศของห้องนี้…</small></div></div>`; md.showModal();
    try { mats ||= await req('GET', `${base}/mats`); } catch { mats = []; }
    const list = $('#mdl'); if (list) list.innerHTML = mats.length ? `<b>สื่อที่เคยแนบในห้องนี้</b><div class="mdl">${mats.map(m => `<button class="ghost" data-mat="${m.id}"><span>${m.kind === 'file' ? '🖼️' : /youtu/.test(m.url || '') ? '▶️' : '🔗'} ${esc(m.name || m.url || '')}</span><small class="mut">${esc(m.src || '')}</small></button>`).join('')}</div>` : '<small class="mut">ยังไม่มีสื่อที่แนบไว้ในงานหรือประกาศของห้องนี้</small>'; };
  md.addEventListener('click', async e => { if (e.target.closest('[data-mx]') || e.target === md) return md.close(); const b = e.target.closest('[data-mat]'); if (!b) return; b.disabled = true;
    try { await post('/media', { mat: +b.dataset.mat }); md.close(); } catch (x) { toast(T(x.message)); b.disabled = false; } });
  md.addEventListener('submit', async e => { e.preventDefault(); const f = e.target, btn = f.querySelector('button'); btn.disabled = true; btn.textContent = T('กำลังเปิด…');
    try { await post('/media', { url: f.url.value.trim() }); md.close(); } catch (x) { toast(T(x.message)); } finally { btn.disabled = false; btn.textContent = '📺 ' + T('เปิดบนจอ'); } });
  md.addEventListener('change', async e => { if (e.target.id !== 'mdu') return; const f = e.target.files[0]; if (!f) return; if (f.size > 8 * 1024 * 1024) return toast(T('รูปใหญ่เกิน 8 MB'));
    try { const r = await fetch(`${base}/mupload?name=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'content-type': f.type }, body: f }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || 'อัปโหลดไม่สำเร็จ'); md.close(); toast(T('ใส่รูปบนกระดานแล้ว เขียนทับได้เลย')); }
    catch (x) { toast(T(x.message)); } });

  // ----- จอฉายสื่อ: ดูพร้อมกันทั้งห้อง -----
  const th = $('#th'), pill = $('#thpill'); let ytF = null, ytInfo = { t: 0, st: -1 }, lastSent = 0, muted = !TEACH, thOpen = false, mini = false;
  const YT = 'https://www.youtube-nocookie.com';
  const ytCmd = (func, args = []) => { try { ytF?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: 'ks', channel: 'widget' }), YT); } catch {} };
  const want = () => { const p = S.media?.play; if (!p) return { on: false, t: 0 }; return { on: p.on, t: p.t + (p.on ? Math.max(0, (Date.now() + skew - p.at) / 1000) : 0) }; };
  const follow = hard => { if (TEACH || !ytF || S.media?.kind !== 'yt') return; const w = want(); if (hard || Math.abs(ytInfo.t - w.t) > 2.5) ytCmd('seekTo', [w.t, true]); ytCmd(w.on ? 'playVideo' : 'pauseVideo'); };
  addEventListener('message', e => { if (e.origin !== YT || !ytF || e.source !== ytF.contentWindow) return; let d; try { d = JSON.parse(e.data); } catch { return; }
    if (d.event === 'onReady') { if (TEACH) { const w = want(); if (w.t) ytCmd('seekTo', [w.t, true]); } else follow(true); if (muted) ytCmd('mute'); }
    if (d.event === 'infoDelivery' && d.info) { if (typeof d.info.currentTime === 'number') ytInfo.t = d.info.currentTime; if (typeof d.info.playerState === 'number') stateChange(d.info.playerState); }
    if (d.event === 'onStateChange') stateChange(d.info); });
  const stateChange = st => { if (st === ytInfo.st) return; ytInfo.st = st; if (!TEACH) return; if (st === 1 || st === 2) { const now = Date.now(); if (now - lastSent < 400) return; lastSent = now; post('/media', { ctl: { on: st === 1, t: ytInfo.t } }).catch(() => {}); } };
  setInterval(() => { if (!ytF) return; if (TEACH && ytInfo.st === 1) { const w = want(); if (Math.abs(w.t - ytInfo.t) > 3 && Date.now() - lastSent > 1500) { lastSent = Date.now(); post('/media', { ctl: { on: true, t: ytInfo.t } }).catch(() => {}); } } else if (!TEACH && thOpen) follow(false); }, 3000);
  const slideSrc = m => `https://docs.google.com/presentation/d/${m.id}/embed?start=false&loop=false&delayms=60000&rm=minimal&slide=${m.page || 1}`;
  const renderTh = () => { const m = S.media, v = $('#thv'); ytF = null; ytInfo = { t: 0, st: -1 };
    if (!m || m.kind === 'img') { v.innerHTML = ''; return; }
    $('#tht').textContent = m.title || kindName(m.kind);
    if (m.kind === 'yt') { const st = Math.floor(want().t); v.innerHTML = `<iframe id="thf" title="${esc(m.title || 'YouTube')}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" src="${YT}/embed/${encodeURIComponent(m.id)}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1&controls=${TEACH ? 1 : 0}&disablekb=${TEACH ? 0 : 1}&mute=${muted ? 1 : 0}&start=${st}&origin=${encodeURIComponent(location.origin)}"></iframe>${TEACH ? '' : '<div class="thblock" aria-hidden="true"></div>'}`;
      ytF = $('#thf'); ytF.addEventListener('load', () => { ytF?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'ks', channel: 'widget' }), YT); setTimeout(() => { if (!TEACH) follow(true); if (muted) ytCmd('mute'); }, 900); }); }
    else if (m.kind === 'slides') v.innerHTML = `<iframe id="thf" title="${esc(m.title || 'Google Slides')}" allowfullscreen src="${slideSrc(m)}"></iframe>`;
    else if (m.kind === 'gdoc') v.innerHTML = `<iframe id="thf" title="${esc(m.title || 'เอกสาร')}" allowfullscreen src="${esc(m.src)}"></iframe>`;
    else if (m.kind === 'link') v.innerHTML = `<div class="thlink">${m.img ? `<img src="${mediaImgUrl(m)}" alt="">` : '<div class="ic" aria-hidden="true">🔗</div>'}<b>${esc(m.title || '')}</b><small class="mut">${esc(m.url || '')}</small><a class="btn go" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">เปิดลิงก์ในแท็บใหม่</a><small class="mut">เว็บนี้ฝังในจอไม่ได้ ทุกคนกดเปิดดูเองได้</small></div>`;
    ctl(); };
  const ctl = () => { const m = S.media; $('#thpg').hidden = !(TEACH && m?.kind === 'slides'); if (m?.kind === 'slides') $('#thpn').textContent = T('หน้า') + ' ' + (m.page || 1);
    $('#thMute').hidden = TEACH || m?.kind !== 'yt'; $('#thMute').textContent = muted ? '🔇 ' + T('แตะเพื่อเปิดเสียง') : '🔊 ' + T('ปิดเสียง'); $('#thOff').hidden = !TEACH;
    pill.hidden = !(m && m.kind !== 'img' && (!thOpen || mini)); if (!pill.hidden) pill.innerHTML = `📺 <span>${esc(T('กำลังฉาย'))}:</span> <b>${esc(m.title || kindName(m.kind))}</b> <small>${esc(T('แตะเพื่อดู'))}</small>`; };
  th.innerHTML = `<div class="thin"><div class="thh"><b id="tht"></b><span class="sp1"></span><span id="thpg" class="row" hidden><button class="icon ghost" data-th="prev" aria-label="สไลด์ก่อนหน้า">◀</button><span id="thpn"></span><button class="icon ghost" data-th="next" aria-label="สไลด์ถัดไป">▶</button></span>
      <button class="icon ghost" data-th="fs" aria-label="เต็มจอ">⛶</button><button class="icon ghost" data-th="mini" aria-label="ย่อจอ">—</button><button class="red" id="thOff" data-th="off" hidden>ปิดจอ</button></div>
    <div class="thv" id="thv"></div>
    <div class="thr"><button class="go" id="thMute" data-th="mute" hidden></button><span class="sp1"></span><span class="rx" role="group" aria-label="ส่งความรู้สึก">${['😂', '👏', '😮', '❤️', '🔥', '🤔', '👍', '🎉'].map(e => `<button class="icon ghost" data-rx="${e}" aria-label="${e}">${e}</button>`).join('')}</span></div><div class="fly" id="thfly" aria-hidden="true"></div></div>`;
  let lastRx = 0;
  th.addEventListener('click', async e => { const r = e.target.closest('[data-rx]'); if (r) { if (Date.now() - lastRx < 600) return; lastRx = Date.now(); fly(r.dataset.rx); ctx.react?.(r.dataset.rx); post('/act', { o: 'react', e: r.dataset.rx }).catch(x => toast(T(x.message))); return; }
    const b = e.target.closest('[data-th]'); if (!b) return; const k = b.dataset.th;
    try {
      if (k === 'mini') { mini = true; th.hidden = true; ctl(); }
      else if (k === 'off') await post('/media', { off: 1 });
      else if (k === 'fs') { const v = $('#thv'); if (document.fullscreenElement) document.exitFullscreen?.(); else (v.requestFullscreen || v.webkitRequestFullscreen)?.call(v); }
      else if (k === 'mute') { muted = !muted; ytCmd(muted ? 'mute' : 'unMute'); if (!muted) { ytCmd('setVolume', [100]); follow(true); } ctl(); }
      else if (k === 'prev' || k === 'next') await post('/media', { page: Math.max(1, (S.media?.page || 1) + (k === 'next' ? 1 : -1)) });
    } catch (x) { toast(T(x.message)); } });
  pill.onclick = () => theater(true);
  const fly = e => { const f = $('#thfly'); if (th.hidden) return; const s = document.createElement('span'); s.textContent = e; s.style.left = (10 + Math.random() * 80) + '%'; f.append(s); setTimeout(() => s.remove(), 2600); };
  const theater = on => { const m = S.media; if (on && (!m || m.kind === 'img')) { if (m?.kind === 'img') open(); return; }
    thOpen = !!on; mini = false; th.hidden = !on; document.body.classList.toggle('thopen', !!on); if (on && !$('#thf') && m.kind !== 'link') renderTh(); else if (on && m.kind === 'link' && !$('#thv').innerHTML) renderTh(); ctl(); };

  // ----- รับสถานะจากเซิร์ฟเวอร์ -----
  const setMedia = (m, auto) => { const prev = S.media; S.media = m; loadImg(); if (!m) { thOpen = false; th.hidden = true; $('#thv').innerHTML = ''; ytF = null; document.body.classList.remove('thopen'); ctl(); if (!el.hidden) status(); return; }
    if (m.kind === 'img') { theater(false); th.hidden = true; $('#thv').innerHTML = ''; ytF = null; if (auto && !TEACH) open(); ctl(); return; }
    const changed = !prev || prev.v !== m.v; if (changed) { $('#thv').innerHTML = ''; ytF = null; if (thOpen || auto) { renderTh(); theater(true); } } ctl(); if (!el.hidden) status(); };
  const api = {
    tex, view, open, close, theater, get state() { return S; }, can, get open_() { return !el.hidden; },
    hello(b, me, now) { myId = me; skew = (now || Date.now()) - Date.now(); S = { ...S, ink: b.ink || [], lesson: !!b.lesson, pens: b.pens || [], hands: b.hands || [] }; all.forEach(x => x.set(S.ink)); setMedia(b.media, false); if (!el.hidden) status(); },
    cfg(c) { if (!c) return; const bgCh = c.bg !== S.cfg.bg; S.cfg = { ...S.cfg, ...c }; if (bgCh) all.forEach(x => x.setBg(S.cfg.bg)); if (!el.hidden) status(); },
    ink(s) { all.forEach(x => x.add(s)); }, unink(ids) { all.forEach(x => x.remove(ids)); },
    media(m) { setMedia(m, true); }, mplay(p) { if (S.media) { S.media.play = p; follow(true); } }, mpage(n) { if (S.media) { S.media.page = n; const f = $('#thf'); if (f && S.media.kind === 'slides') f.src = slideSrc(S.media); ctl(); } },
    lesson(on) { S.lesson = on; if (!el.hidden) status(); }, pens(ids) { S.pens = ids; if (!el.hidden) status(); }, hands(ids) { S.hands = ids; if (!el.hidden) status(); },
    react(e) { fly(e); }, refresh() { if (!el.hidden) status(); }, kindName, mediaDlg };
  return api; };
