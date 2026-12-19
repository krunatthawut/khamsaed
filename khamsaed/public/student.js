{
const m = document.getElementById('m'), to = document.getElementById('toast'), P = location.pathname.split('/');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';'); let tm;
const toast = t => { to.textContent = t; to.hidden = false; clearTimeout(tm); tm = setTimeout(() => to.hidden = true, 6000); };
const api = async (method, u, body, type) => { let r; try { r = await fetch(u, { method, body, headers: body ? { 'content-type': type || 'application/json' } : {} }); } catch { throw Error('ส่งไม่สำเร็จ ตรวจอินเทอร์เน็ต หรือขนาดไฟล์ (ไม่เกิน 25 MB)'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || 'ระบบขัดข้อง'); return j; };
const th = s => new Date(s + '+07:00').toLocaleString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
const ROOM = P[1] === 'r' ? P[2] : null, LS = 'ks_' + ROOM, want = new URLSearchParams(location.search).get('a');
const get = () => { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } }, put = v => { try { v ? localStorage.setItem(LS, JSON.stringify(v)) : localStorage.removeItem(LS); } catch {} };
let K = P[1] === 's' ? P[2] : get()?.key, me = get(), info;

// ขั้นที่ 1: ใส่รหัสประจำตัว
const askCode = err => { m.innerHTML = `<div class="box" style="padding:26px"><h1>${esc(info.room)}</h1><p class="mut">ส่งงานกับน้องคำแสด</p>${info.list.length ? `<p>งานในห้องนี้ ${info.list.length} งาน</p>` : ''}<form id="fc" class="st"><label>รหัสประจำตัวนักเรียน<input id="code" required maxlength="30" autocomplete="off" inputmode="text" autofocus style="font-size:22px;letter-spacing:.06em"></label><p class="no" role="alert">${esc(err || '')}</p><button class="go">ถัดไป</button></form></div><p class="mut" style="text-align:center">ใช้รหัสของตัวเองเท่านั้น งานที่ส่งจะบันทึกในชื่อเจ้าของรหัส</p>`;
  document.getElementById('fc').onsubmit = async e => { e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true; try { confirmMe(await api('POST', `/api/r/${ROOM}/who`, JSON.stringify({ code: document.getElementById('code').value }))); } catch (x) { askCode(x.message); } }; };
// ขั้นที่ 2: ยืนยันชื่อ กันส่งผิดคน
const confirmMe = who => { m.innerHTML = `<div class="box" style="padding:28px;text-align:center"><p class="mut">คุณคือ</p><p style="font:600 20px Prompt,sans-serif;margin-top:6px">เลขที่ ${who.no}</p><h1 class="wrap" style="font-size:30px">${esc(who.name)}</h1><p class="mut" style="margin-top:6px">ห้อง ${esc(info.room)}</p><div class="st" style="margin-top:18px"><button class="go" id="yes">ใช่ ฉันเอง</button><button id="nope">ไม่ใช่ กรอกรหัสใหม่</button></div></div>`;
  document.getElementById('yes').onclick = () => { me = who; K = who.key; put(who); draw(); }; document.getElementById('nope').onclick = () => askCode(); };

async function draw() {
  let d; try { d = await api('GET', '/api/s/' + K); } catch (x) { if (ROOM) { put(null); K = null; return askCode('กรุณายืนยันตัวตนอีกครั้ง'); } throw x; }
  const need = d.list.filter(a => !a.status || a.status === 'redo');
  const card = a => { const late = d.now > a.due, can = a.status !== 'graded' && (!late || a.late_ok), links = (a.links || '').split('\n').filter(Boolean);
    return `<section class="box" id="a${a.id}"${String(a.id) === want ? ' style="outline:3px solid #38bdf8"' : ''}><div><h3 class="wrap">#${a.id} ${esc(a.title)}</h3><small>กำหนดส่ง ${th(a.due)} · เต็ม ${esc(a.max)} คะแนน${late && !a.status ? ' · <span class="no">เลยกำหนดแล้ว</span>' : ''}</small></div>${a.detail ? `<p class="wrap" style="white-space:pre-wrap">${esc(a.detail)}</p>` : ''}
    ${a.status ? `<p class="${a.status === 'redo' ? 'no' : 'ok'}">${a.status === 'graded' ? `ได้ ${esc(a.score)} จาก ${esc(a.max)} คะแนน` : a.status === 'redo' ? 'ครูให้แก้แล้วส่งใหม่' : `ส่งแล้ว ${th(a.at)} รอครูตรวจ`}</p>` : ''}${a.feedback ? `<pre>${esc(a.feedback)}</pre>` : ''}
    ${a.files.map(f => `<a class="wrap" target="_blank" rel="noopener" href="/file/${f.id}?k=${K}">ไฟล์: ${esc(f.name)}</a>`).join('')}${links.map(u => `<a class="wrap" target="_blank" rel="noopener noreferrer" href="${esc(u)}">ลิงก์: ${esc(u)}</a>`).join('')}${a.text ? `<pre>${esc(a.text)}</pre>` : ''}
    ${can ? `<form data-id="${a.id}" class="st"><label>แนบไฟล์ ไฟล์ชนิดใดก็ได้ ไม่เกินไฟล์ละ 25 MB<input type="file" multiple></label><label>ลิงก์ เช่น Google Drive, Canva, YouTube (บรรทัดละลิงก์)<textarea data-k="link" rows="2" placeholder="https://"></textarea></label><label>คำตอบหรือข้อความถึงครู<textarea data-k="text" rows="3" maxlength="5000"></textarea></label><button class="go">${a.status ? 'ส่งเพิ่ม' : 'ส่งงาน'}ในชื่อ ${esc(d.name)}</button></form>` : a.status ? '' : '<p class="no">ปิดรับแล้ว</p>'}</section>`; };
  m.innerHTML = `<div class="box row sp" style="padding:14px 18px"><div><small>กำลังส่งงานในชื่อ</small><br><b class="wrap" style="font-size:18px">เลขที่ ${d.no} ${esc(d.name)}</b><br><small>ห้อง ${esc(d.room)}</small></div>${ROOM ? '<button id="out">ไม่ใช่ฉัน</button>' : ''}</div>
  <h2 style="margin-top:26px">${need.length ? `ยังไม่ส่ง ${need.length} งาน` : 'ส่งครบแล้ว เก่งมาก!'}</h2>${need.map(card).join('')}${d.list.length > need.length ? '<h2 style="margin-top:32px">ส่งแล้ว</h2>' + d.list.filter(a => !need.includes(a)).reverse().map(card).join('') : ''}`;
  document.getElementById('out')?.addEventListener('click', () => { put(null); K = null; me = null; askCode(); });
  if (want) document.getElementById('a' + want)?.scrollIntoView({ block: 'start' });
}
m.onsubmit = async e => { const f = e.target; if (!f.dataset.id) return; e.preventDefault(); const id = f.dataset.id, fs = [...f.querySelector('input[type=file]').files], links = f.querySelector('[data-k=link]').value.split(/\s+/).filter(Boolean), t = f.querySelector('[data-k=text]').value.trim(), b = f.querySelector('button');
  if (!fs.length && !links.length && !t) return toast('แนบไฟล์ ใส่ลิงก์ หรือพิมพ์คำตอบก่อนนะ');
  const bad = links.find(u => !/^https?:\/\/\S+$/i.test(u)); if (bad) return toast('ลิงก์ต้องขึ้นต้นด้วย https:// : ' + bad.slice(0, 60));
  const big = fs.find(x => x.size > 26214400); if (big) return toast(big.name + ' ใหญ่เกิน 25 MB ลองอัปขึ้น Google Drive แล้วส่งเป็นลิงก์แทน');
  b.disabled = true; let n = 0; const all = fs.length + links.length + (t ? 1 : 0);
  try { for (const x of fs) { b.textContent = `กำลังส่ง ${++n}/${all}`; await api('POST', `/api/s/${K}/${id}/file?name=${encodeURIComponent(x.name.slice(-120))}`, x, x.type || 'application/octet-stream'); }
    for (const u of links) { b.textContent = `กำลังส่ง ${++n}/${all}`; await api('POST', `/api/s/${K}/${id}/link`, JSON.stringify({ url: u })); }
    if (t) await api('POST', `/api/s/${K}/${id}/text`, JSON.stringify({ text: t })); await draw(); toast('ส่งงานเรียบร้อย ขอบคุณนะ');
  } catch (er) { await draw().catch(() => {}); toast((n > 1 ? `ส่งได้บางส่วน · ` : '') + er.message); } };
const start = async () => {
  if (P[1] === 'c') return api('POST', '/api/checkin', JSON.stringify({ id: P[2], tok: P[3] })).then(d => m.innerHTML = `<div class="box" style="text-align:center"><h1 class="ok">เช็กชื่อแล้ว</h1><p>เลขที่ ${d.no} ${esc(d.name)}</p></div>`, e => m.innerHTML = `<div class="box"><h1>ยังเช็กชื่อไม่ได้</h1><p>${esc(e.message)}</p></div>`);
  if (ROOM) { info = await api('GET', '/api/r/' + ROOM); document.title = 'ส่งงาน ' + info.room + ' · น้องคำแสด'; if (!info.open) return m.innerHTML = '<div class="box"><h1>ห้องนี้ปิดรับงานชั่วคราว</h1><p>แจ้งครูได้เลย</p></div>'; if (!K) return askCode(); }
  await draw();
};
start().catch(e => m.innerHTML = `<div class="box"><h1>เปิดไม่ได้</h1><p>${esc(e.message)}</p></div>`);
}
