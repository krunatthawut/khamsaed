{
const m = document.getElementById('m'), to = document.getElementById('toast'), P = location.pathname.split('/');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';'); let tm;
const toast = t => { to.textContent = t; to.hidden = false; clearTimeout(tm); tm = setTimeout(() => to.hidden = true, 6000); };
const api = async (method, u, body, type) => { let r; try { r = await fetch(u, { method, body, headers: body ? { 'content-type': type || 'application/json' } : {} }); } catch { throw Error('ส่งไม่สำเร็จ ตรวจอินเทอร์เน็ตหรือขนาดไฟล์ (ไม่เกิน 25 MB)'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || 'ระบบขัดข้อง'); return j; };
const th = s => new Date(s).toLocaleString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const K = P[2], open = new Set();
async function draw() {
  const d = await api('GET', '/api/s/' + K), need = d.list.filter(a => !a.status || a.status === 'redo');
  const card = a => { const late = d.now > a.due, can = a.status !== 'graded' && (!late || a.late_ok);
    return `<section class="box"><div><h3 class="wrap">${esc(a.title)}</h3><small>กำหนดส่ง ${th(a.due)}${late && !a.status ? ' · เลยกำหนดแล้ว' : ''}</small></div>${a.detail ? `<p class="wrap" style="white-space:pre-wrap">${esc(a.detail)}</p>` : ''}
    ${a.status ? `<p class="${a.status === 'redo' ? 'no' : 'ok'}">${a.status === 'graded' ? `ได้ ${esc(a.score)} จาก ${esc(a.max)} คะแนน` : a.status === 'redo' ? 'ครูให้แก้แล้วส่งใหม่' : 'ส่งแล้ว รอครูตรวจ'}</p>` : ''}${a.feedback ? `<pre>${esc(a.feedback)}</pre>` : ''}${a.files.map(f => `<a class="wrap" target="_blank" rel="noopener" href="/file/${f.id}?k=${K}">${esc(f.name)}</a>`).join('')}${a.text ? `<pre>${esc(a.text)}</pre>` : ''}
    ${can ? `<form data-id="${a.id}" class="st"><label>แนบรูปหรือไฟล์ (ไฟล์ละไม่เกิน 25 MB)<input type="file" multiple id="f${a.id}"></label><label>หรือพิมพ์คำตอบ<textarea rows="3" maxlength="5000" id="t${a.id}"></textarea></label><button class="go">${a.status ? 'ส่งเพิ่ม' : 'ส่งงาน'}</button></form>` : a.status ? '' : '<p class="no">ปิดรับแล้ว</p>'}</section>`; };
  m.innerHTML = `<h1 class="wrap">${esc(d.name)}</h1><p class="mut">เลขที่ ${d.no} · ห้อง ${esc(d.room)}</p><h2 style="margin-top:24px">${need.length ? `ยังไม่ส่ง ${need.length} งาน` : 'ส่งครบแล้ว เก่งมาก!'}</h2>${need.map(card).join('')}${d.list.length > need.length ? '<h2 style="margin-top:32px">ส่งแล้ว</h2>' + d.list.filter(a => !need.includes(a)).reverse().map(card).join('') : ''}<p class="mut">ลิงก์นี้เป็นของหนูคนเดียว อย่าส่งต่อให้ใคร</p>`;
}
m.onsubmit = async e => { e.preventDefault(); const f = e.target, id = f.dataset.id, fs = [...f.querySelector('input').files], t = f.querySelector('textarea').value.trim(), b = f.querySelector('button'); if (!fs.length && !t) return toast('เลือกไฟล์หรือพิมพ์คำตอบก่อนนะ');
  b.disabled = true; let n = 0; try { for (const x of fs) { if (x.size > 26214400) throw Error(x.name + ' ใหญ่เกิน 25 MB'); b.textContent = `กำลังส่ง ${n + 1}/${fs.length}`; await api('POST', `/api/s/${K}/${id}/file?name=${encodeURIComponent(x.name.slice(-120))}`, x, x.type || 'application/octet-stream'); n++; } if (t) await api('POST', `/api/s/${K}/${id}/text`, JSON.stringify({ text: t })); await draw(); toast('ส่งงานเรียบร้อย'); }
  catch (er) { if (n) await draw().catch(() => {}); else { b.disabled = false; b.textContent = 'ส่งงาน'; } toast((n ? `ส่งได้ ${n} ไฟล์ · ` : '') + er.message); } };
if (P[1] === 'c') api('POST', '/api/checkin', JSON.stringify({ id: P[2], tok: P[3] })).then(d => m.innerHTML = `<h1 class="ok">เช็กชื่อแล้ว</h1><p>เลขที่ ${d.no} ${esc(d.name)}</p>`, e => m.innerHTML = `<h1>ยังเช็กชื่อไม่ได้</h1><p>${esc(e.message)}</p>`);
else draw().catch(e => m.innerHTML = `<h1>เปิดไม่ได้</h1><p>${esc(e.message)}</p>`);
}
