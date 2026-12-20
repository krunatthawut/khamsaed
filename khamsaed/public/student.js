{
const m = document.getElementById('m'), to = document.getElementById('toast'), P = location.pathname.split('/');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';'); let tm;
const api = async (method, u, body, type) => { let r; try { r = await fetch(u, { method, body, headers: body ? { 'content-type': type || 'application/json' } : {} }); } catch { throw Error('ส่งไม่สำเร็จ ตรวจอินเทอร์เน็ต หรือขนาดไฟล์ (ไม่เกิน 25 MB)'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || 'ระบบขัดข้อง'); return j; };
const th = s => new Date(s + '+07:00').toLocaleString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }) + ' น.';
const ROOM = P[1] === 'r' ? P[2] : null, LS = 'ks_' + ROOM, want = new URLSearchParams(location.search).get('a');
const get = () => { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } }, put = v => { try { v ? localStorage.setItem(LS, JSON.stringify(v)) : localStorage.removeItem(LS); } catch {} };
const ytId = u => (u.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/) || [])[1];
const I = { file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', drive: '<path d="M8 3h8l6 10-4 7H6l-4-7z"/><path d="M8 3l6 10h8M2 13h12l-4 7"/>', up: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', play: '<path d="M8 5v14l11-7z" fill="currentColor"/>' };
const ic = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;
// ย่อรูปจากมือถือก่อนส่ง (ด้านยาวไม่เกิน 1800px) ช่วยให้ส่งเร็วและประหยัดพื้นที่
const shrink = async f => { if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type) || f.size < 700 * 1024) return f;
  try { const b = await createImageBitmap(f), k = Math.min(1, 1800 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); return blob && blob.size < f.size ? new File([blob], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f; } catch { return f; } };
const ST = { todo: ['ยังไม่ส่ง', 'c-red'], checking: ['กำลังตรวจ', 'c-sky'], done: ['ตรวจแล้ว', 'c-ok'], redo: ['ครูให้แก้', 'c-amb'] };
let K = P[1] === 's' ? P[2] : get()?.key, info, D, tab = 'todo', buddy;
const toast = (t, mood) => { to.textContent = t; to.hidden = false; clearTimeout(tm); tm = setTimeout(() => to.hidden = true, 5000); if (mood) buddy?.react(mood, null, 2400); };
document.head.insertAdjacentHTML('beforeend', `<style>
.who{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:14px;align-items:center}
.seg{display:inline-flex;gap:4px;padding:5px;border-radius:999px;background:#fff;border:1px solid var(--line);box-shadow:var(--sh1);margin:22px 0 12px}.seg button{border:0;box-shadow:none;background:none;min-height:42px}.seg [aria-pressed=true]{color:#fff;background:linear-gradient(180deg,#6fd3ff,#0b97dc)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.6)}
details.as{padding:0;margin-bottom:12px;overflow:hidden}details.as>summary{list-style:none;cursor:pointer;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;padding:16px 18px}details.as>summary::-webkit-details-marker{display:none}
details.as[open]>summary{border-bottom:1px solid var(--line);background:#f8fcff}.ab{padding:18px;display:grid;gap:16px}
.mat{display:grid;gap:10px}.mi{display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px;align-items:center;padding:8px 10px;border:1px solid var(--line);border-radius:14px;background:#fff;text-decoration:none;color:inherit}.mi .mx{width:52px;height:52px;border-radius:12px;display:grid;place-items:center;color:#fff;background:#5d6b7d}.mi .mx svg{width:24px;height:24px}.mi .drive{background:#1a9f53}.mi .file{background:#0b97dc}
.mi b,.mi small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.yt{position:relative;display:block;width:100%;aspect-ratio:16/9;border-radius:14px;overflow:hidden;border:0;padding:0;background:#000;min-height:0}.yt img{width:100%;height:100%;object-fit:cover;opacity:.9}.yt span{position:absolute;inset:0;margin:auto;width:68px;height:48px;border-radius:14px;background:#e0202e;color:#fff;display:grid;place-items:center}.yt span svg{width:26px;height:26px}.yt iframe{width:100%;height:100%;border:0}
.mine{border:2px solid #cfe7f8;border-radius:18px;padding:16px;display:grid;gap:12px;background:#fbfeff}
.add{display:flex;flex-wrap:wrap;gap:10px}.files{display:grid;gap:6px}.files div{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 10px;border-radius:10px;background:var(--soft)}
</style>`);
const head = (t, mood, say) => { const el = document.createElement('div'); m.replaceChildren(el); return el; };
// ขั้น 1: รหัส
const askCode = err => { m.innerHTML = `<div class="card gl st" style="text-align:center;padding:28px;justify-items:center"><div id="k1"></div><h1>${esc(info.room)}</h1><p class="mut">ส่งงานกับน้องคำแสด · มี ${info.list.length} งานในห้องนี้</p><form id="fc" class="st" style="width:min(360px,100%);text-align:left"><label>รหัสประจำตัวนักเรียน<input id="code" required maxlength="30" autocomplete="off" inputmode="text" style="font:600 24px Prompt;letter-spacing:.08em;text-align:center"></label><p class="no" role="alert">${esc(err || '')}</p><button class="go big">ถัดไป</button></form><small>ใช้รหัสของตัวเองเท่านั้น งานที่ส่งจะบันทึกในชื่อเจ้าของรหัส</small></div>`;
  const k = Kham.mount(document.getElementById('k1'), { size: 130, mood: err ? 'sad' : 'welcome' }); k.say(err ? 'ลองตรวจรหัสอีกครั้งนะ' : 'สวัสดี! ใส่รหัสของหนูได้เลย', 4000);
  document.getElementById('fc').onsubmit = async e => { e.preventDefault(); const b = e.submitter; b.disabled = true; k.react('wait', null, 0); try { confirmMe(await api('POST', `/api/r/${ROOM}/who`, JSON.stringify({ code: document.getElementById('code').value }))); } catch (x) { askCode(x.message); } }; };
// ขั้น 2: ยืนยันชื่อ
const confirmMe = who => { m.innerHTML = `<div class="card gl st" style="text-align:center;padding:30px;justify-items:center"><div id="k2"></div><p class="mut">คุณคือ</p><p style="font:600 20px Prompt">เลขที่ ${who.no}</p><h1 class="wrap" style="font-size:clamp(26px,6vw,34px)">${esc(who.name)}</h1><p class="mut">ห้อง ${esc(info.room)}</p><div class="st" style="width:min(360px,100%);margin-top:6px"><button class="go big" id="yes">ใช่ ฉันเอง</button><button id="nope">ไม่ใช่ กรอกรหัสใหม่</button></div></div>`;
  Kham.mount(document.getElementById('k2'), { size: 120, mood: 'excited' }).say('ใช่หนูหรือเปล่า?', 4000);
  document.getElementById('yes').onclick = () => { K = who.key; put(who); draw(true); }; document.getElementById('nope').onclick = () => askCode(); };
// สื่อของครู
const mats = (a) => a.materials.map(x => { if (x.kind === 'youtube' && ytId(x.url)) return `<button class="yt" data-yt="${ytId(x.url)}" aria-label="เล่นวิดีโอ"><img src="https://i.ytimg.com/vi/${ytId(x.url)}/hqdefault.jpg" alt="" loading="lazy"><span>${ic('play')}</span></button>`;
  const href = x.kind === 'file' ? `/m/${x.id}?k=${K}` : x.url; return `<a class="mi" href="${esc(href)}" target="_blank" rel="noopener noreferrer"><span class="mx ${x.kind}">${ic(x.kind === 'file' ? 'file' : x.kind === 'drive' ? 'drive' : 'link')}</span><span style="min-width:0"><b>${esc(x.name || x.url)}</b><small>${x.kind === 'file' ? 'ไฟล์จากครู แตะเพื่อเปิด' : x.kind === 'drive' ? 'Google Drive' : esc(x.url)}</small></span></a>`; }).join('');
async function draw(first) {
  try { D = await api('GET', '/api/s/' + K); } catch (x) { if (ROOM) { put(null); K = null; return askCode('กรุณายืนยันตัวตนอีกครั้ง'); } throw x; }
  const todo = D.list.filter(a => a.status === 'todo' || a.status === 'redo'), sent = D.list.filter(a => !todo.includes(a)), late = todo.filter(a => D.now > a.due);
  const list = tab === 'todo' ? todo : sent;
  const card = a => { const [sl, sc] = ST[a.status], closed = a.status === 'todo' && D.now > a.due && !a.late_ok, can = a.status !== 'done' && !closed, links = (a.links || '').split('\n').filter(Boolean);
    return `<details class="card as" id="a${a.id}" ${String(a.id) === want || (todo.length === 1 && tab === 'todo') ? 'open' : ''}><summary><div style="min-width:0">${a.topic ? `<small style="color:var(--sky-d);font-weight:600">${esc(a.topic)}</small><br>` : ''}<b class="wrap" style="font-size:17px">${esc(a.title)}</b><br><small>กำหนดส่ง ${th(a.due)}${a.status === 'todo' && D.now > a.due ? ' · <span class="no">เลยกำหนด</span>' : ''}</small></div><span class="chip ${sc}">${sl}</span></summary>
    <div class="ab">${a.detail ? `<p class="wrap" style="white-space:pre-wrap">${esc(a.detail)}</p>` : ''}${a.materials.length ? `<div class="mat">${mats(a)}</div>` : ''}
    <div class="mine"><div class="row sp"><h3>งานของฉัน</h3><span class="chip ${sc}">${sl}</span></div>${a.status === 'redo' && a.feedback ? `<div class="soft"><b>ครูฝากบอก</b><p class="wrap" style="white-space:pre-wrap">${esc(a.feedback)}</p></div>` : ''}
    ${a.files.length || links.length || a.text ? `<div class="mat">${a.files.map(f => `<a class="mi" target="_blank" rel="noopener" href="/file/${f.id}?k=${K}"><span class="mx file">${ic('file')}</span><span style="min-width:0"><b>${esc(f.name)}</b><small>ส่งแล้ว</small></span></a>`).join('')}${links.map(u => `<a class="mi" target="_blank" rel="noopener noreferrer" href="${esc(u)}"><span class="mx">${ic('link')}</span><span style="min-width:0"><b>${esc(u)}</b><small>ลิงก์ที่ส่ง</small></span></a>`).join('')}${a.text ? `<pre>${esc(a.text)}</pre>` : ''}</div>${a.at ? `<small>ส่งล่าสุด ${th(a.at)}</small>` : ''}` : ''}
    ${a.status === 'done' ? '<p class="ok">ครูตรวจงานนี้แล้ว</p>' : a.status === 'checking' ? '<p class="mut">ครูได้รับงานแล้ว กำลังตรวจ ส่งเพิ่มได้ถ้าลืมอะไร</p>' : ''}
    ${can ? `<form data-id="${a.id}" class="st"><div class="add"><button type="button" data-pick>${ic('up')}เลือกไฟล์</button><input type="file" multiple hidden></div><div class="files"></div><label>ลิงก์ เช่น Google Drive, Canva, YouTube (บรรทัดละลิงก์)<textarea data-k="link" rows="2" placeholder="https://"></textarea></label><label>คำตอบหรือข้อความถึงครู<textarea data-k="text" rows="3" maxlength="5000"></textarea></label><button class="go big">${a.status === 'todo' || a.status === 'redo' ? 'ส่งงาน' : 'ส่งเพิ่ม'}ในชื่อ ${esc(D.name)}</button></form>` : closed ? '<p class="no">งานนี้ปิดรับแล้ว</p>' : ''}</div></div></details>`; };
  m.innerHTML = `<div class="card gl who"><div id="wk"></div><div><small>กำลังส่งงานในชื่อ</small><br><b class="wrap" style="font:600 19px Prompt">เลขที่ ${D.no} ${esc(D.name)}</b><br><small>ห้อง ${esc(D.room)}</small></div>${ROOM ? '<button id="out">ไม่ใช่ฉัน</button>' : ''}</div>
  <div class="seg" role="group" aria-label="เลือกรายการ"><button data-tab="todo" aria-pressed="${tab === 'todo'}">ต้องส่ง ${todo.length}</button><button data-tab="sent" aria-pressed="${tab === 'sent'}">ส่งแล้ว ${sent.length}</button></div>
  ${list.length ? list.map(card).join('') : `<div class="card empty"><div id="ek"></div><h3>${tab === 'todo' ? 'ส่งครบทุกงานแล้ว เก่งมาก!' : 'ยังไม่ได้ส่งงาน'}</h3></div>`}`;
  Kham.mount(document.getElementById('wk'), { size: 54 });
  if (document.getElementById('ek')) Kham.mount(document.getElementById('ek'), { size: 120, mood: tab === 'todo' ? 'celebrate' : 'wait', base: tab === 'todo' ? 'happy' : 'wait', rest: false });
  document.getElementById('out')?.addEventListener('click', () => { put(null); K = null; askCode(); });
  if (first) { if (!todo.length) buddy.react('celebrate', 'ส่งครบทุกงานแล้ว เก่งมาก!', 2500); else if (late.length) buddy.react('stressed', `มีงานเลยกำหนด ${late.length} งาน รีบส่งนะ!`, 2600); else buddy.react('welcome', `มีงานต้องส่ง ${todo.length} งานนะ สู้ๆ!`, 2400); }
  if (want && first) document.getElementById('a' + want)?.scrollIntoView({ block: 'start' });
  Kham.tips = [['แตะที่งานเพื่อดูรายละเอียดและส่งงาน', 'happy'], ['ไฟล์ใหญ่เกิน 25 MB ให้อัปขึ้น Google Drive แล้วส่งเป็นลิงก์', 'think'], ['ส่งแล้วครูจะเห็นทันที สถานะจะเป็น กำลังตรวจ', 'fun']];
}
m.addEventListener('click', e => { const p = e.target.closest('[data-pick]'); if (p) return p.nextElementSibling.click(); const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; draw(); } const y = e.target.closest('[data-yt]'); if (y) y.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${y.dataset.yt}?autoplay=1" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen title="วิดีโอ"></iframe>`; });
m.addEventListener('change', e => { if (e.target.type !== 'file') return; const f = [...e.target.files]; e.target.closest('form').querySelector('.files').innerHTML = f.map(x => `<div><span class="wrap">${esc(x.name)}</span><small>${(x.size / 1048576).toFixed(1)} MB</small></div>`).join(''); if (f.length) buddy.react('happy', `เลือก ${f.length} ไฟล์แล้ว`, 1500); });
m.onsubmit = async e => { const f = e.target; if (!f.dataset.id) return; e.preventDefault(); const id = f.dataset.id, fs = [...f.querySelector('input[type=file]').files], links = f.querySelector('[data-k=link]').value.split(/\s+/).filter(Boolean), t = f.querySelector('[data-k=text]').value.trim(), b = f.querySelector('button.go');
  if (!fs.length && !links.length && !t) return toast('เลือกไฟล์ ใส่ลิงก์ หรือพิมพ์คำตอบก่อนนะ', 'think');
  const bad = links.find(u => !/^https?:\/\/\S+$/i.test(u)); if (bad) return toast('ลิงก์ต้องขึ้นต้นด้วย https://', 'sad');
  const big = fs.find(x => x.size > 26214400 && !/^image\//.test(x.type)); if (big) return toast(big.name + ' ใหญ่เกิน 25 MB ลองอัปขึ้น Google Drive แล้วส่งเป็นลิงก์แทน', 'sad');
  b.disabled = true; let n = 0; const all = fs.length + links.length + (t ? 1 : 0); buddy.react('wait', 'กำลังส่งให้นะ...', 0);
  try { for (let x of fs) { b.textContent = `กำลังส่ง ${++n}/${all}`; x = await shrink(x); await api('POST', `/api/s/${K}/${id}/file?name=${encodeURIComponent(x.name.slice(-120))}`, x, x.type || 'application/octet-stream'); }
    for (const u of links) { b.textContent = `กำลังส่ง ${++n}/${all}`; await api('POST', `/api/s/${K}/${id}/link`, JSON.stringify({ url: u })); }
    if (t) await api('POST', `/api/s/${K}/${id}/text`, JSON.stringify({ text: t })); tab = 'sent'; await draw(); document.getElementById('a' + id)?.setAttribute('open', ''); toast('ส่งงานเรียบร้อย ครูได้รับแล้ว', 'celebrate'); buddy.say('ส่งงานแล้ว เก่งมาก!', 3500);
  } catch (er) { await draw().catch(() => {}); toast((n > 1 ? 'ส่งได้บางส่วน · ' : '') + er.message, 'sad'); } };
const start = async () => {
  buddy = Kham.buddy();
  if (P[1] === 'c') { m.innerHTML = '<div class="card empty"><div id="ck"></div><h1 id="ct">กำลังเช็กชื่อ…</h1><p id="cm"></p></div>'; const k = Kham.mount(document.getElementById('ck'), { size: 130, mood: 'wait' });
    return api('POST', '/api/checkin', JSON.stringify({ id: P[2], tok: P[3] })).then(d => { document.getElementById('ct').textContent = 'เช็กชื่อแล้ว'; document.getElementById('cm').textContent = `เลขที่ ${d.no} ${d.name}`; k.react('celebrate', 'มาเรียนแล้ว เย้!', 0); }, e => { document.getElementById('ct').textContent = 'ยังเช็กชื่อไม่ได้'; document.getElementById('cm').textContent = e.message; k.react('sad', null, 0); }); }
  if (ROOM) { info = await api('GET', '/api/r/' + ROOM); document.title = 'ส่งงาน ' + info.room + ' · น้องคำแสด'; document.getElementById('rn').textContent = info.room; document.getElementById('home').href = location.pathname; if (!info.open) return m.innerHTML = '<div class="card empty"><h1>ห้องนี้ปิดรับงานชั่วคราว</h1><p>แจ้งครูได้เลย</p></div>'; if (!K) return askCode(); }
  await draw(true);
};
start().catch(e => m.innerHTML = `<div class="card empty"><h1>เปิดไม่ได้</h1><p>${esc(e.message)}</p></div>`);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
