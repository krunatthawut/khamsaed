// น้องคำแสด: เว็บครู + บอท LINE + ตัวตั้งเวลาทวง (Node 22.13+ ไม่ใช้ไลบรารีภายนอก)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const scrypt = promisify(crypto.scrypt);
const MB = 1024 * 1024, MAX_FILE = 25 * MB, MAX_FILES = 10;
const TONE = [
  ['น้องคำแสดมาตามงานแล้วจ้า', 'ยังรออยู่นะ', 'ส่งแล้วน้องคำแสดจะดีใจมากเลย'],
  ['แจ้งเตือนการส่งงานค่ะ', 'ยังไม่ได้รับงานจาก', 'หากติดปัญหา แจ้งคุณครูได้เลยนะคะ'],
  ['แจ้งเตือนงานค้างส่ง', 'ผู้ที่ยังไม่ส่ง', 'กรุณาส่งงานโดยเร็ว'],
];
const HELP = `พิมพ์สั่งน้องคำแสดได้เลย
• งาน = ดูงานที่ยังไม่ส่ง
• ส่ง 12 = ส่งงานหมายเลข 12 แล้วส่งรูปหรือไฟล์ตามมา
• เสร็จ = ส่งไฟล์ครบแล้ว
• คนค้าง = สรุปคนที่ยังไม่ส่ง (ในกลุ่ม)
• คะแนน / ลิงก์ = ใช้ในแชตส่วนตัวเท่านั้น
ครั้งแรกให้พิมพ์ ลงชื่อ ตามด้วยเลขที่ เช่น ลงชื่อ 12 ในกลุ่มห้อง`;

class Err extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const bad = (m, c = 400) => { throw new Err(c, m); };
const rnd = n => crypto.randomBytes(n).toString('base64url');
const code6 = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[crypto.randomInt(31)]).join('');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const same = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const str = (v, max, name, need = true) => { v = String(v ?? '').replace(/\u0000/g, '').trim(); if (need && !v) bad(`กรุณากรอก${name}`); if (v.length > max) bad(`${name}ยาวเกิน ${max} ตัวอักษร`); return v; };

export function createApp(env = process.env) {
  const cfg = {
    base: (env.BASE_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, ''),
    secret: env.LINE_CHANNEL_SECRET || '', token: env.LINE_CHANNEL_ACCESS_TOKEN || '',
    api: env.LINE_API || 'https://api.line.me', data: env.LINE_DATA_API || 'https://api-data.line.me',
    dir: path.resolve(env.DATA_DIR || path.join(DIR, 'data')), signup: env.SIGNUP_CODE || '',
    trial: Number(env.TRIAL_DAYS || 30), quota: Number(env.STORAGE_MB || 2048) * MB, oa: env.LINE_OA_ID || '',
  };
  const files = path.join(cfg.dir, 'files'); fs.mkdirSync(files, { recursive: true });
  const db = new DatabaseSync(path.join(cfg.dir, 'khamsaed.db'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS teachers(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pw TEXT NOT NULL, owner INT DEFAULT 0, paid_until TEXT NOT NULL, created TEXT);
  CREATE TABLE IF NOT EXISTS sessions(h TEXT PRIMARY KEY, teacher_id INT REFERENCES teachers ON DELETE CASCADE, exp INT);
  CREATE TABLE IF NOT EXISTS rooms(id INTEGER PRIMARY KEY, teacher_id INT NOT NULL REFERENCES teachers ON DELETE CASCADE, name TEXT, group_id TEXT UNIQUE, link_code TEXT UNIQUE, join_code TEXT UNIQUE, members INT DEFAULT 0, mode TEXT DEFAULT 'auto', days TEXT DEFAULT '1,0', time TEXT DEFAULT '17:00', tone INT DEFAULT 0, who TEXT DEFAULT 'no');
  CREATE TABLE IF NOT EXISTS students(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, no INT, name TEXT, uid TEXT, key TEXT UNIQUE, UNIQUE(room_id,uid), UNIQUE(room_id,no));
  CREATE TABLE IF NOT EXISTS assignments(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, title TEXT, detail TEXT, due TEXT, max REAL, late_ok INT DEFAULT 1, created TEXT);
  CREATE TABLE IF NOT EXISTS subs(id INTEGER PRIMARY KEY, assignment_id INT NOT NULL REFERENCES assignments ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, text TEXT DEFAULT '', status TEXT DEFAULT 'sent', score REAL, feedback TEXT DEFAULT '', at TEXT, UNIQUE(assignment_id,student_id));
  CREATE TABLE IF NOT EXISTS files(id INTEGER PRIMARY KEY, sub_id INT REFERENCES subs ON DELETE CASCADE, disk TEXT UNIQUE, name TEXT, mime TEXT, size INT);
  CREATE TABLE IF NOT EXISTS attendance(room_id INT REFERENCES rooms ON DELETE CASCADE, date TEXT, student_id INT REFERENCES students ON DELETE CASCADE, status TEXT, PRIMARY KEY(date,student_id));
  CREATE TABLE IF NOT EXISTS qr(id TEXT PRIMARY KEY, room_id INT REFERENCES rooms ON DELETE CASCADE, date TEXT, secret TEXT, exp INT);
  CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY, room_id INT REFERENCES rooms ON DELETE CASCADE, assignment_id INT REFERENCES assignments ON DELETE CASCADE, kind TEXT, at TEXT, push_at TEXT, dm INT DEFAULT 0, state TEXT DEFAULT 'wait', via TEXT, sent_at TEXT, tries INT DEFAULT 0, err TEXT, rkey TEXT);
  CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY, at INT);
  CREATE TABLE IF NOT EXISTS collect(uid TEXT PRIMARY KEY, assignment_id INT REFERENCES assignments ON DELETE CASCADE, until INT);
  CREATE TABLE IF NOT EXISTS pending(mid TEXT PRIMARY KEY, uid TEXT, name TEXT, at INT);
  CREATE INDEX IF NOT EXISTS o1 ON outbox(state,push_at); CREATE INDEX IF NOT EXISTS s1 ON students(uid);
  UPDATE outbox SET state='wait' WHERE state='busy';`);
  const cache = new Map();
  const q = s => { let p = cache.get(s); if (!p) cache.set(s, p = db.prepare(s)); return p; };
  const one = (s, ...a) => q(s).get(...a), all = (s, ...a) => q(s).all(...a), run = (s, ...a) => q(s).run(...a);
  const tx = f => { db.exec('BEGIN IMMEDIATE'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };

  // เวลาไทย เก็บเป็นข้อความ YYYY-MM-DDTHH:MM:SS
  const clock = { skew: 0 }, ms = () => Date.now() + clock.skew;
  const now = (add = 0) => new Date(ms() + 7 * 36e5 + add).toISOString().slice(0, 19);
  const today = () => now().slice(0, 10);
  const addDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const th = s => new Intl.DateTimeFormat('th-TH', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(s.slice(0, 10) + 'T00:00:00Z')) + ' ' + s.slice(11, 16) + ' น.';
  const isDate = d => /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z')) && addDay(d, 0) === d;

  const hash = async pw => { const s = rnd(16); return s + '.' + (await scrypt(pw, s, 32)).toString('base64url'); };
  const check = async (pw, h) => { const [s, k] = h.split('.'); return same((await scrypt(pw, s, 32)).toString('base64url'), k); };
  const active = t => t.paid_until >= today();
  const rm = list => list.forEach(f => fs.rm(path.join(files, f.disk), { force: true }, () => {}));

  // ---------- LINE ----------
  const line = async (url, body, headers = {}) => {
    if (!cfg.token) throw Object.assign(new Error('ยังไม่ได้ตั้งค่า LINE'), { status: 0 });
    const r = await fetch(url, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(30000), headers: { authorization: 'Bearer ' + cfg.token, ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error(`LINE ${r.status} ${(await r.text()).slice(0, 200)}`), { status: r.status });
    return r;
  };
  const msg = (text, qr) => ({ type: 'text', text: text.slice(0, 4900), ...(qr?.length && { quickReply: { items: qr.slice(0, 13).map(([l, t]) => ({ type: 'action', action: { type: 'message', label: l.slice(0, 20), text: t } })) } }) });
  const missing = a => all(`SELECT s.* FROM students s LEFT JOIN subs b ON b.student_id=s.id AND b.assignment_id=? WHERE s.room_id=? AND (b.id IS NULL OR b.status='redo') ORDER BY s.no`, a.id, a.room_id);
  const todo = st => all(`SELECT a.*, b.status FROM assignments a LEFT JOIN subs b ON b.assignment_id=a.id AND b.student_id=? WHERE a.room_id=? AND (b.id IS NULL OR b.status='redo') ORDER BY a.due`, st.id, st.room_id);
  const when = a => { const n = Math.round((Date.parse(a.due.slice(0, 10)) - Date.parse(today())) / 864e5); return now() > a.due ? (n ? `เลยกำหนด ${-n} วัน` : 'เลยกำหนดแล้ว') : n === 0 ? 'ครบกำหนดวันนี้' : n === 1 ? 'ครบกำหนดพรุ่งนี้' : `เหลืออีก ${n} วัน`; };
  const whoText = (room, m) => room.who === 'n' ? `${m.length} คน` : room.who === 'name' ? m.map(s => s.name).join(', ') : 'เลขที่ ' + m.map(s => s.no).join(', ');
  const newText = a => `มีงานใหม่จ้า\n#${a.id} ${a.title}${a.detail ? '\n' + a.detail.slice(0, 1500) : ''}\nส่งภายใน ${th(a.due)}\nคะแนนเต็ม ${a.max}\n\nวิธีส่ง: พิมพ์ ส่ง ${a.id} แล้วส่งรูปหรือไฟล์ตามมา`;
  const remindText = (room, a, m = missing(a)) => { const t = TONE[room.tone] || TONE[0]; return `${t[0]}\n#${a.id} ${a.title}\nกำหนดส่ง ${th(a.due)} (${when(a)})\n${t[1]}: ${whoText(room, m)}\n${t[2]}\n\nพิมพ์ ส่ง ${a.id} เพื่อส่งงาน`; };

  const queue = (room, a, kind, at) => {
    const dm = kind === 'remind' && room.mode === 'dm' ? 1 : 0;
    let push = dm || room.mode === 'push' ? at : null;
    if (room.mode === 'auto') { // รอส่งฟรี 2 ชม. ก่อน และไม่ push ช่วง 21:00-06:00
      push = new Date(Date.parse(at + 'Z') + 2 * 36e5).toISOString().slice(0, 19); const h = push.slice(11, 13);
      if (h >= '21') push = addDay(push.slice(0, 10), 1) + 'T07:00:00'; else if (h < '06') push = push.slice(0, 10) + 'T07:00:00';
    }
    run('INSERT INTO outbox(room_id,assignment_id,kind,at,push_at,dm,rkey) VALUES(?,?,?,?,?,?,?)', room.id, a.id, kind, at, push, dm, crypto.randomUUID());
  };
  const schedule = (room, a) => {
    run(`DELETE FROM outbox WHERE assignment_id=? AND kind='remind' AND state='wait' AND at>?`, a.id, now());
    for (const d of room.days.split(',').filter(Boolean)) { const at = `${addDay(a.due.slice(0, 10), -Number(d))}T${room.time}:00`; if (at > now()) queue(room, a, 'remind', at); }
  };
  const compose = o => {
    const room = one('SELECT * FROM rooms WHERE id=?', o.room_id), a = one('SELECT * FROM assignments WHERE id=?', o.assignment_id);
    if (!active(one('SELECT * FROM teachers WHERE id=?', room.teacher_id)) || o.at < now(-3 * 864e5)) return null;
    if (o.kind === 'new') return { room, a, text: newText(a) };
    const m = missing(a); return m.length ? { room, a, m, text: remindText(room, a, m) } : null;
  };
  const sent = (o, via) => {
    run(`UPDATE outbox SET state='sent',via=?,sent_at=?,err=NULL WHERE id=?`, via, now(), o.id);
    if (o.kind === 'remind') run(`UPDATE outbox SET state='skip' WHERE assignment_id=? AND kind='remind' AND state='wait' AND at<=?`, o.assignment_id, now());
  };
  // ข้อความที่ถึงเวลาแล้ว ฝากไปกับ reply (ไม่กินโควตา push)
  const takeDue = room => {
    const out = [], seen = new Set();
    for (const o of all(`SELECT * FROM outbox WHERE room_id=? AND state='wait' AND dm=0 AND at<=? ORDER BY kind,at DESC`, room.id, now())) {
      const c = compose(o), k = o.kind + o.assignment_id;
      if (!c || seen.has(k)) { run(`UPDATE outbox SET state='skip' WHERE id=?`, o.id); continue; }
      if (out.length === 3) break;
      seen.add(k); run(`UPDATE outbox SET state='busy' WHERE id=?`, o.id); out.push({ o, m: msg(c.text) });
    }
    return out;
  };
  let ticking = false;
  const tick = async () => {
    if (ticking) return; ticking = true;
    try {
      run('DELETE FROM events WHERE at<?', ms() - 3 * 864e5); run('DELETE FROM pending WHERE at<?', ms() - 36e5); run('DELETE FROM sessions WHERE exp<?', ms()); run('DELETE FROM qr WHERE exp<?', ms());
      if (!cfg.token) return;
      for (const { id } of all(`SELECT id FROM outbox WHERE state='wait' AND push_at<=? ORDER BY at LIMIT 50`, now())) {
        const o = one(`SELECT * FROM outbox WHERE id=? AND state='wait'`, id); if (!o) continue;
        const c = compose(o); if (!c) { run(`UPDATE outbox SET state='skip' WHERE id=?`, id); continue; }
        let to = c.room.group_id, url = '/v2/bot/message/push', text = c.text;
        if (o.dm) {
          to = c.m.map(s => s.uid).filter(Boolean); url = '/v2/bot/message/multicast';
          text = remindText({ ...c.room, who: 'n' }, c.a, c.m).replace(/\n[^\n]*: \d+ คน\n/, '\nหนูยังไม่ได้ส่งงานนี้นะ\n');
          if (!to.length) { run(`UPDATE outbox SET dm=0,push_at=NULL,err='ยังไม่มีคนค้างที่ลงชื่อกับบอท จึงรอส่งในกลุ่มแทน' WHERE id=?`, id); continue; }
        }
        if (!to) { run(`UPDATE outbox SET push_at=NULL,err='ยังไม่ได้ผูกกลุ่ม LINE' WHERE id=?`, id); continue; }
        run(`UPDATE outbox SET state='busy' WHERE id=?`, id);
        try { await line(cfg.api + url, { to, messages: [msg(text)] }, { 'x-line-retry-key': o.rkey }); sent(o, o.dm ? 'dm' : 'push'); }
        catch (e) {
          if (e.status === 409) { sent(o, o.dm ? 'dm' : 'push'); continue; } // LINE รับคำขอนี้ไปแล้ว
          const stop = e.status === 429 || (e.status >= 400 && e.status < 500) || o.tries >= 4;
          run(`UPDATE outbox SET state='wait',dm=CASE WHEN ? THEN 0 ELSE dm END,tries=tries+1,push_at=?,err=? WHERE id=?`, stop ? 1 : 0, stop ? null : now(5 * 6e4), e.status === 429 ? 'โควตาข้อความ LINE เต็ม จึงรอส่งฟรีเมื่อมีคนพิมพ์ในกลุ่ม' : e.message.slice(0, 200), id);
        }
      }
    } finally { ticking = false; }
  };

  // ---------- รับงาน ----------
  const openSub = (st, a) => {
    if (a.room_id !== st.room_id) bad('ไม่พบงานนี้', 404);
    const b = one('SELECT * FROM subs WHERE assignment_id=? AND student_id=?', a.id, st.id);
    if (b?.status === 'graded') bad('ครูตรวจงานนี้แล้ว ถ้าต้องการแก้ให้แจ้งครู');
    if (!a.late_ok && now() > a.due) bad('งานนี้ปิดรับแล้ว');
    if (!active(one('SELECT t.* FROM teachers t JOIN rooms r ON r.teacher_id=t.id WHERE r.id=?', a.room_id))) bad('ห้องนี้ปิดใช้งานชั่วคราว แจ้งครูได้เลย');
    return b;
  };
  const touch = (st, a, text) => {
    const b = openSub(st, a);
    if (!b) return Number(run('INSERT INTO subs(assignment_id,student_id,text,at) VALUES(?,?,?,?)', a.id, st.id, text || '', now()).lastInsertRowid);
    run(`UPDATE subs SET status='sent',at=?,text=? WHERE id=?`, now(), text ? (b.text ? b.text + '\n' + text : text).slice(0, 10000) : b.text, b.id); return b.id;
  };
  const roomFor = (st, a) => {
    openSub(st, a);
    if (one('SELECT count(*) n FROM files f JOIN subs b ON b.id=f.sub_id WHERE b.assignment_id=? AND b.student_id=?', a.id, st.id).n >= MAX_FILES) bad(`แนบได้ไม่เกิน ${MAX_FILES} ไฟล์ต่องาน`);
    if (one('SELECT coalesce(sum(f.size),0) n FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments x ON x.id=b.assignment_id JOIN rooms r ON r.id=x.room_id WHERE r.teacher_id=(SELECT teacher_id FROM rooms WHERE id=?)', a.room_id).n > cfg.quota) bad('พื้นที่เก็บไฟล์ของครูเต็มแล้ว แจ้งครูได้เลย');
  };
  const store = async (stream, st, a, name, mime) => {
    roomFor(st, a);
    const disk = rnd(18), p = path.join(files, disk), out = fs.createWriteStream(p, { flags: 'wx' }); let size = 0;
    try {
      for await (const c of stream) { size += c.length; if (size > MAX_FILE) bad('ไฟล์ใหญ่เกิน 25 MB'); if (!out.write(c)) await new Promise((r, j) => { out.once('drain', r); out.once('error', j); }); }
      await new Promise((r, j) => { out.once('error', j); out.end(r); });
      if (!size) bad('ไฟล์ว่างเปล่า');
      tx(() => { roomFor(st, a); const id = touch(st, a); run('INSERT INTO files(sub_id,disk,name,mime,size) VALUES(?,?,?,?,?)', id, disk, name.slice(0, 120), mime.slice(0, 80), size); });
    } catch (e) { out.destroy(); fs.rm(p, { force: true }, () => {}); throw e; }
  };
  const fromLine = async (mid, name, st, a) => {
    const r = await line(`${cfg.data}/v2/bot/message/${encodeURIComponent(mid)}/content`);
    if (r.status === 202) bad('LINE ยังเตรียมไฟล์ไม่เสร็จ ลองส่งใหม่อีกครั้ง');
    const mime = (r.headers.get('content-type') || 'application/octet-stream').split(';')[0];
    await store(r.body, st, a, name || `รูปงาน.${mime === 'image/png' ? 'png' : 'jpg'}`, mime);
  };

  // ---------- บอท ----------
  const bot = async ev => {
    const src = ev.source || {}, uid = src.userId, group = src.type === 'group' ? src.groupId : null, dm = src.type === 'user';
    let room = group && one('SELECT * FROM rooms WHERE group_id=?', group);
    const out = [], say = (t, qr) => out.push(msg(t, qr));
    if (ev.type === 'leave' && group) { run('UPDATE rooms SET group_id=NULL,members=0 WHERE group_id=?', group); return; }
    const me = () => room && uid ? one('SELECT * FROM students WHERE room_id=? AND uid=?', room.id, uid) : null;
    const mine = () => uid ? all('SELECT s.*,r.name room FROM students s JOIN rooms r ON r.id=s.room_id WHERE s.uid=?', uid) : [];
    const who = () => group ? [me()].filter(Boolean) : mine();
    const askName = () => say(group ? 'ยังไม่รู้จักหนูเลย พิมพ์ ลงชื่อ ตามด้วยเลขที่ เช่น ลงชื่อ 12 ก่อนนะ' : 'ยังไม่รู้จักหนูเลย ไปพิมพ์ ลงชื่อ ตามด้วยเลขที่ ในกลุ่มห้องก่อนนะ');
    if (ev.type === 'join') say('สวัสดี น้องคำแสดมาช่วยตามงานแล้ว\nคุณครูกรุณาพิมพ์ ผูกห้อง ตามด้วยรหัสจากหน้าเว็บ เช่น ผูกห้อง ABC234');
    if (ev.type === 'follow') say('สวัสดี เราน้องคำแสดนะ\n' + HELP);
    if (ev.type === 'message') {
      const m = ev.message, t = m.type === 'text' ? m.text.trim().replace(/\s+/g, ' ') : ''; let x;
      const col = uid && one('SELECT c.until,a.* FROM collect c JOIN assignments a ON a.id=c.assignment_id WHERE c.uid=?', uid);
      const open = col && col.until > ms() && (!group || col.room_id === room?.id) ? col : null;
      const stOf = a => one('SELECT * FROM students WHERE room_id=? AND uid=?', a.room_id, uid);
      const got = (st, a) => { const n = one('SELECT count(*) n FROM files f JOIN subs b ON b.id=f.sub_id WHERE b.assignment_id=? AND b.student_id=?', a.id, st.id).n; say(`ได้รับงาน #${a.id} ของ${st.name}แล้ว${n ? ` รวม ${n} ไฟล์` : ''}${now() > a.due ? ' (ส่งหลังกำหนด)' : ''}\nมีอีกก็ส่งต่อได้ ครบแล้วพิมพ์ เสร็จ`); };
      if ((x = t.match(/^ผูกห้อง ([a-z0-9]{6})$/i)) && group) {
        const r = one('SELECT * FROM rooms WHERE link_code=?', x[1].toUpperCase());
        if (room) say(`กลุ่มนี้ผูกกับห้อง ${room.name} อยู่แล้ว ถ้าจะเปลี่ยนให้ยกเลิกในหน้าเว็บก่อน`);
        else if (!r) say('รหัสไม่ถูกต้อง หรือถูกใช้ไปแล้ว ดูรหัสล่าสุดในหน้าเว็บนะ');
        else {
          let n = 0; try { n = (await (await line(`${cfg.api}/v2/bot/group/${group}/members/count`)).json()).count || 0; } catch {}
          run('UPDATE rooms SET group_id=?,members=?,link_code=? WHERE id=?', group, n, code6(), r.id); room = one('SELECT * FROM rooms WHERE id=?', r.id);
          say(`ผูกกับห้อง ${r.name} เรียบร้อย\nนักเรียนทุกคนพิมพ์ ลงชื่อ ตามด้วยเลขที่ของตัวเอง เช่น ลงชื่อ 12`);
        }
      } else if ((x = t.match(/^ลงชื่อ (?:([a-z0-9]{6}) )?(\d{1,3})$/i)) && uid) {
        const r = room || (x[1] && one('SELECT * FROM rooms WHERE join_code=?', x[1].toUpperCase()));
        const s = r && one('SELECT * FROM students WHERE room_id=? AND no=?', r.id, Number(x[2])), cur = r && one('SELECT * FROM students WHERE room_id=? AND uid=?', r.id, uid);
        if (!r) say(group ? 'กลุ่มนี้ยังไม่ได้ผูกกับห้องเรียน' : 'พิมพ์ในกลุ่มห้องได้เลย หรือใส่รหัสห้องด้วย เช่น ลงชื่อ ABC234 12');
        else if (!s) say(`ไม่มีเลขที่ ${x[2]} ในห้อง ${r.name}`);
        else if (cur) say(cur.id === s.id ? 'หนูลงชื่อไว้แล้ว' : `หนูลงชื่อเป็นเลขที่ ${cur.no} ไว้แล้ว ถ้าผิดให้ครูยกเลิกในหน้าเว็บ`);
        else if (s.uid) say(`เลขที่ ${s.no} มีคนลงชื่อแล้ว ถ้าไม่ใช่หนู ให้แจ้งครู`);
        else { run('UPDATE students SET uid=? WHERE id=?', uid, s.id); say(`เลขที่ ${s.no} ${s.name} ลงชื่อแล้ว\nพิมพ์ งาน เพื่อดูงานที่ต้องส่ง`); }
      } else if (/^(งาน|งานค้าง|เช็[กค]งาน)$/.test(t) && (room || dm)) {
        const me = who(); if (!me.length) askName(); else {
          const list = me.flatMap(s => todo(s).map(a => ({ ...a, room: s.room })));
          say(list.length ? (group ? `งานค้างของ${me[0].name}` : 'งานที่ยังไม่ส่ง') + '\n' + list.slice(0, 20).map(a => `#${a.id} ${a.title}${me.length > 1 ? ` (${a.room})` : ''}\n   ${a.status === 'redo' ? 'ครูให้แก้ · ' : ''}${when(a)}`).join('\n') + `\n\nพิมพ์ ส่ง ${list[0].id} เพื่อส่งงาน` : 'ส่งครบแล้ว เก่งมาก!', list.map(a => [`ส่ง #${a.id}`, `ส่ง ${a.id}`]));
        }
      } else if ((x = t.match(/^ส่ง ?#?(\d{1,9})$/)) && (room || dm) && uid) {
        const a = one('SELECT * FROM assignments WHERE id=?', Number(x[1])), st = a && (!group || a.room_id === room.id) && stOf(a);
        if (!who().length) askName(); else if (!st) say(`ไม่พบงานหมายเลข ${x[1]} ของหนู พิมพ์ งาน เพื่อดูรายการ`);
        else try {
          openSub(st, a); run('INSERT OR REPLACE INTO collect VALUES(?,?,?)', uid, a.id, ms() + 10 * 6e4);
          const pend = dm ? all('SELECT * FROM pending WHERE uid=? ORDER BY at', uid) : [];
          for (const p of pend) { await fromLine(p.mid, p.name, st, a); run('DELETE FROM pending WHERE mid=?', p.mid); }
          if (pend.length) got(st, a); else say(`ส่งรูปหรือไฟล์งาน #${a.id} ${a.title} มาได้เลย ภายใน 10 นาที${group ? '\nถ้าไม่อยากให้เพื่อนเห็น ส่งในแชตส่วนตัวกับน้องคำแสดได้' : ''}`);
        } catch (e) { if (!(e instanceof Err)) console.error(e.message); say(e instanceof Err ? e.message : 'ดึงไฟล์จาก LINE ไม่สำเร็จ ลองส่งใหม่อีกครั้ง'); }
      } else if (t === 'เสร็จ' && open) {
        run('DELETE FROM collect WHERE uid=?', uid); const st = stOf(open);
        say(one('SELECT 1 FROM subs WHERE assignment_id=? AND student_id=? AND status<>?', open.id, st?.id ?? 0, 'redo') ? `ส่งงาน #${open.id} เรียบร้อย ขอบคุณนะ` : 'ยังไม่ได้รับไฟล์เลย พิมพ์ ส่ง ตามด้วยหมายเลขงานเพื่อเริ่มใหม่นะ');
      } else if (/^(คนค้าง|ใครค้าง)$/.test(t) && room) {
        const l = all('SELECT * FROM assignments WHERE room_id=? ORDER BY due DESC LIMIT 10', room.id).map(a => [a, missing(a)]).filter(y => y[1].length);
        say(l.length ? 'สรุปคนที่ยังไม่ส่ง\n' + l.map(([a, y]) => `#${a.id} ${a.title}: ${whoText(room, y)}`).join('\n') : 'ไม่มีงานค้าง เก่งมากทุกคน!');
      } else if (/^(คะแนน|ลิง[กค]์)$/.test(t) && (room || dm)) {
        if (group) say('พิมพ์ในแชตส่วนตัวกับน้องคำแสดนะ เพื่อนจะได้ไม่เห็น');
        else { const l = mine(); if (!l.length) askName(); else if (t !== 'คะแนน') say('ลิงก์ส่วนตัว ห้ามส่งต่อให้ใคร\n' + l.map(s => `${s.room}: ${cfg.base}/s/${s.key}`).join('\n')); else { const g = l.flatMap(s => all(`SELECT a.title,a.max,b.score,b.feedback FROM subs b JOIN assignments a ON a.id=b.assignment_id WHERE b.student_id=? AND b.status='graded' ORDER BY a.due DESC LIMIT 15`, s.id)); say(g.length ? g.map(y => `${y.title}: ${y.score ?? '-'}/${y.max}${y.feedback ? '\n   ' + y.feedback.slice(0, 150) : ''}`).join('\n') : 'ยังไม่มีงานที่ครูตรวจ'); } }
      } else if (/^(วิธีใช้|ช่วยเหลือ|เมนู)$/.test(t) && (room || dm)) say(HELP);
      else if ((m.type === 'image' || m.type === 'file') && uid && (open || dm)) {
        if (open) { const st = stOf(open); try { if (!st) bad('ไม่พบชื่อหนูในห้องนี้'); await fromLine(m.id, m.fileName, st, open); run('UPDATE collect SET until=? WHERE uid=?', ms() + 10 * 6e4, uid); got(st, open); } catch (e) { if (!(e instanceof Err)) console.error(e.message); say(e instanceof Err ? e.message : 'ดึงไฟล์จาก LINE ไม่สำเร็จ ลองส่งใหม่อีกครั้ง'); } }
        else { const l = mine().flatMap(todo); if (!mine().length) askName(); else if (!l.length) say('ไม่มีงานค้างแล้ว'); else { run('INSERT OR IGNORE INTO pending VALUES(?,?,?,?)', m.id, uid, m.fileName || null, ms()); say('ไฟล์นี้เป็นของงานไหน เลือกได้เลย\n' + l.slice(0, 13).map(a => `#${a.id} ${a.title}`).join('\n'), l.map(a => [`#${a.id} ${a.title}`, `ส่ง ${a.id}`])); } }
      } else if (dm && t && open) { const st = stOf(open); try { if (!st) bad('ไม่พบชื่อหนูในห้องนี้'); touch(st, open, t.slice(0, 5000)); got(st, open); } catch (e) { if (!(e instanceof Err)) throw e; say(e.message); } }
      else if (dm) say(HELP);
    }
    const due = room && ev.replyToken ? takeDue(room) : [];
    const messages = [...out, ...due.map(d => d.m)].slice(0, 5);
    if (!messages.length || !ev.replyToken) return;
    try { await line(cfg.api + '/v2/bot/message/reply', { replyToken: ev.replyToken, messages }); due.forEach(d => sent(d.o, 'reply')); }
    catch (e) { due.forEach(d => run(`UPDATE outbox SET state='wait' WHERE id=?`, d.o.id)); console.error('ตอบกลับไม่สำเร็จ:', e.message); }
  };
  const chains = new Map(); // ทำงานทีละข้อความต่อคน/กลุ่ม เพื่อให้ลำดับไม่สลับ
  const enqueue = ev => {
    const id = ev.webhookEventId; if (id && !run('INSERT OR IGNORE INTO events VALUES(?,?)', id, ms()).changes) return;
    if (ev.mode === 'standby') return;
    const k = ev.source?.userId || ev.source?.groupId || '-', p = (chains.get(k) || Promise.resolve()).then(() => bot(ev)).catch(e => console.error('บอทผิดพลาด:', e));
    chains.set(k, p); p.finally(() => chains.get(k) === p && chains.delete(k));
  };
  const idle = async () => { while (chains.size) await Promise.all(chains.values()); };

  // ---------- เว็บ ----------
  const readBody = async (req, max) => { const a = []; let n = 0; for await (const c of req) { n += c.length; if (n > max) bad('ข้อมูลใหญ่เกินไป', 413); a.push(c); } return Buffer.concat(a); };
  const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(c => c.length === 2));
  const setCookie = (n, v, age) => `${n}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${cfg.base.startsWith('https') ? '; Secure' : ''}`;
  const hits = new Map();
  const limit = (k, n, span) => { const h = (hits.get(k) || []).filter(t => t > Date.now() - span); if (h.length >= n) bad('ลองบ่อยเกินไป พักสักครู่แล้วลองใหม่', 429); h.push(Date.now()); hits.set(k, h); if (hits.size > 5e4) hits.clear(); };
  const getT = req => { const s = cookies(req).sid; return s ? one('SELECT t.* FROM sessions s JOIN teachers t ON t.id=s.teacher_id WHERE s.h=? AND s.exp>?', sha(s), ms()) : null; };
  const myRoom = (t, id) => one('SELECT * FROM rooms WHERE id=? AND teacher_id=?', Number(id), t.id) || bad('ไม่พบห้องนี้', 404);
  const myA = (t, id) => one('SELECT a.* FROM assignments a JOIN rooms r ON r.id=a.room_id WHERE a.id=? AND r.teacher_id=?', Number(id), t.id) || bad('ไม่พบงานนี้', 404);
  const mySt = (t, id) => one('SELECT s.* FROM students s JOIN rooms r ON r.id=s.room_id WHERE s.id=? AND r.teacher_id=?', Number(id), t.id) || bad('ไม่พบนักเรียน', 404);
  const byKey = k => one('SELECT s.*,r.name room FROM students s JOIN rooms r ON r.id=s.room_id WHERE s.key=?', k) || bad('ลิงก์นี้ใช้ไม่ได้แล้ว ขอลิงก์ใหม่จากครู', 404);
  const filesOf = (w, v) => all(`SELECT f.disk FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments a ON a.id=b.assignment_id WHERE ${w}=?`, v);
  const addStudents = (room, names) => { if (!Array.isArray(names)) bad('รายชื่อไม่ถูกต้อง'); let n = one('SELECT coalesce(max(no),0) n FROM students WHERE room_id=?', room).n; names = names.map(x => str(x, 80, 'ชื่อนักเรียน', false)).filter(Boolean); if (n + names.length > 200) bad('ห้องละไม่เกิน 200 คน'); for (const x of names) run('INSERT INTO students(room_id,no,name,key) VALUES(?,?,?,?)', room, ++n, x, rnd(18)); };
  const aIn = b => { const due = String(b.due || '') + ':00'; if (!/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d:00$/.test(due) || !isDate(due.slice(0, 10))) bad('กำหนดส่งไม่ถูกต้อง'); const max = Number(b.max); if (!(max >= 0 && max <= 1000)) bad('คะแนนเต็มต้องอยู่ระหว่าง 0 ถึง 1000'); return [str(b.title, 120, 'ชื่องาน'), str(b.detail, 3000, 'รายละเอียด', false), due, max, b.late_ok === false ? 0 : 1]; };
  const login = (t, res) => { const s = rnd(32); run('INSERT INTO sessions VALUES(?,?,?)', sha(s), t.id, ms() + 30 * 864e5); res.setHeader('set-cookie', setCookie('sid', s, 30 * 86400)); return pub(t); };
  const pub = t => ({ name: t.name, email: t.email, owner: !!t.owner, paid_until: t.paid_until, active: active(t), line: !!(cfg.token && cfg.secret), oa: cfg.oa, base: cfg.base });
  const qrTok = (s, step) => crypto.createHmac('sha256', s).update(String(step)).digest('hex').slice(0, 16), step = () => Math.floor(ms() / 1e4);

  const R = []; const on = (m, p, f, o = {}) => R.push({ m, re: new RegExp('^' + p.replace(/:n/g, '(\\d+)').replace(/:k/g, '([\\w-]+)') + '$'), f, ...o });
  on('POST', '/api/signup', async ({ b, res, ip }) => {
    limit('su' + ip, 10, 36e5); const email = str(b.email, 200, 'อีเมล').toLowerCase(), name = str(b.name, 80, 'ชื่อ'), pw = String(b.password || '');
    if (cfg.signup && !same(cfg.signup, String(b.code || ''))) bad('รหัสเชิญไม่ถูกต้อง'); if (!/^\S+@\S+\.\S+$/.test(email)) bad('อีเมลไม่ถูกต้อง'); if (pw.length < 8 || pw.length > 200) bad('รหัสผ่านต้องยาวอย่างน้อย 8 ตัว');
    const h = await hash(pw); if (one('SELECT 1 FROM teachers WHERE email=?', email)) bad('อีเมลนี้สมัครแล้ว ลองเข้าสู่ระบบ');
    run('INSERT INTO teachers(email,name,pw,paid_until,created) VALUES(?,?,?,?,?)', email, name, h, addDay(today(), cfg.trial), now()); return login(one('SELECT * FROM teachers WHERE email=?', email), res);
  });
  on('POST', '/api/login', async ({ b, res, ip }) => { const email = String(b.email || '').trim().toLowerCase(); limit('li' + ip, 60, 9e5); limit('le' + email, 10, 9e5); const t = one('SELECT * FROM teachers WHERE email=?', email), ok = await check(String(b.password || '').slice(0, 200), t?.pw || 'x.y'); if (!t || !ok) bad('อีเมลหรือรหัสผ่านไม่ถูกต้อง'); return login(t, res); });
  on('POST', '/api/logout', ({ req, res }) => { const s = cookies(req).sid; if (s) run('DELETE FROM sessions WHERE h=?', sha(s)); res.setHeader('set-cookie', setCookie('sid', '', 0)); return {}; });
  on('GET', '/api/config', () => ({ invite: !!cfg.signup, trial: cfg.trial }));
  const T = { t: 1 }, W = { t: 1, w: 1 };
  on('GET', '/api/me', ({ t }) => pub(t), T);
  on('POST', '/api/password', async ({ t, b, req }) => { if (!await check(String(b.old || '').slice(0, 200), t.pw)) bad('รหัสผ่านเดิมไม่ถูกต้อง'); if (String(b.password || '').length < 8 || b.password.length > 200) bad('รหัสผ่านต้องยาวอย่างน้อย 8 ตัว'); run('UPDATE teachers SET pw=? WHERE id=?', await hash(b.password), t.id); run('DELETE FROM sessions WHERE teacher_id=? AND h<>?', t.id, sha(cookies(req).sid)); return {}; }, T);
  on('GET', '/api/rooms', ({ t }) => all('SELECT r.id,r.name,(SELECT count(*) FROM students WHERE room_id=r.id) n FROM rooms r WHERE teacher_id=? ORDER BY r.id', t.id), T);
  on('POST', '/api/rooms', ({ t, b }) => tx(() => { const id = Number(run('INSERT INTO rooms(teacher_id,name,link_code,join_code) VALUES(?,?,?,?)', t.id, str(b.name, 60, 'ชื่อห้อง'), code6(), code6()).lastInsertRowid); addStudents(id, b.students || []); return { id }; }), W);
  on('GET', '/api/rooms/:n', ({ t, p }) => {
    const r = myRoom(t, p[0]);
    return { ...r, group_id: undefined, linked: !!r.group_id, students: all('SELECT id,no,name,key,uid IS NOT NULL linked FROM students WHERE room_id=? ORDER BY no', r.id),
      assignments: all('SELECT * FROM assignments WHERE room_id=? ORDER BY due DESC', r.id).map(a => ({ ...a, text: remindText(r, a), news: newText(a) })),
      subs: all('SELECT b.id,b.assignment_id a,b.student_id s,b.status,b.score,b.at,b.text,b.feedback FROM subs b JOIN assignments a ON a.id=b.assignment_id WHERE a.room_id=?', r.id),
      files: all('SELECT f.id,f.sub_id,f.name,f.mime FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments a ON a.id=b.assignment_id WHERE a.room_id=?', r.id),
      outbox: all(`SELECT o.id,o.kind,o.at,o.push_at,o.state,o.via,o.sent_at,o.err,a.title FROM outbox o JOIN assignments a ON a.id=o.assignment_id WHERE o.room_id=? AND o.state<>'skip' ORDER BY coalesce(o.sent_at,o.at) DESC LIMIT 40`, r.id) };
  }, T);
  on('PATCH', '/api/rooms/:n', ({ t, p, b }) => {
    const r = myRoom(t, p[0]), n = { ...r };
    if ('name' in b) n.name = str(b.name, 60, 'ชื่อห้อง'); if (['free', 'auto', 'push', 'dm'].includes(b.mode)) n.mode = b.mode; if (['no', 'name', 'n'].includes(b.who)) n.who = b.who; if ([0, 1, 2].includes(Number(b.tone))) n.tone = Number(b.tone);
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time || '')) n.time = b.time; if (Array.isArray(b.days)) n.days = [...new Set(b.days.map(Number))].filter(d => [-3, -1, 0, 1, 2, 3].includes(d)).join(',');
    tx(() => { run('UPDATE rooms SET name=?,mode=?,who=?,tone=?,time=?,days=? WHERE id=?', n.name, n.mode, n.who, n.tone, n.time, n.days, r.id); if (n.mode === 'free') run(`UPDATE outbox SET push_at=NULL,dm=0 WHERE room_id=? AND state='wait'`, r.id); all('SELECT * FROM assignments WHERE room_id=?', r.id).forEach(a => schedule(n, a)); }); return {};
  }, W);
  on('POST', '/api/rooms/:n/unlink', async ({ t, p }) => { const r = myRoom(t, p[0]); run('UPDATE rooms SET group_id=NULL,members=0 WHERE id=?', r.id); if (r.group_id) await line(`${cfg.api}/v2/bot/group/${r.group_id}/leave`, {}).catch(() => {}); return {}; }, T);
  on('DELETE', '/api/rooms/:n', ({ t, p }) => { const r = myRoom(t, p[0]), f = filesOf('a.room_id', r.id); run('DELETE FROM rooms WHERE id=?', r.id); rm(f); return {}; }, T);
  on('POST', '/api/rooms/:n/students', ({ t, p, b }) => tx(() => { addStudents(myRoom(t, p[0]).id, b.names); return {}; }), W);
  on('PATCH', '/api/students/:n', ({ t, p, b }) => { const s = mySt(t, p[0]); if ('name' in b) run('UPDATE students SET name=? WHERE id=?', str(b.name, 80, 'ชื่อ'), s.id); if (b.no) { const n = Number(b.no); if (!Number.isInteger(n) || n < 1 || n > 999) bad('เลขที่ไม่ถูกต้อง'); if (one('SELECT 1 FROM students WHERE room_id=? AND no=? AND id<>?', s.room_id, n, s.id)) bad('เลขที่นี้มีแล้ว'); run('UPDATE students SET no=? WHERE id=?', n, s.id); } if (b.unlink) run('UPDATE students SET uid=NULL WHERE id=?', s.id); if (b.newkey) run('UPDATE students SET key=? WHERE id=?', rnd(18), s.id); return {}; }, W);
  on('DELETE', '/api/students/:n', ({ t, p }) => { const s = mySt(t, p[0]), f = filesOf('b.student_id', s.id); run('DELETE FROM students WHERE id=?', s.id); rm(f); return {}; }, T);
  on('POST', '/api/rooms/:n/assignments', ({ t, p, b }) => tx(() => { const r = myRoom(t, p[0]); const id = Number(run('INSERT INTO assignments(room_id,title,detail,due,max,late_ok,created) VALUES(?,?,?,?,?,?,?)', r.id, ...aIn(b), now()).lastInsertRowid), a = one('SELECT * FROM assignments WHERE id=?', id); if (b.announce !== false) queue(r, a, 'new', now()); schedule(r, a); return { id }; }), { ...W, after: 1 });
  on('PATCH', '/api/assignments/:n', ({ t, p, b }) => tx(() => { const a = myA(t, p[0]); run('UPDATE assignments SET title=?,detail=?,due=?,max=?,late_ok=? WHERE id=?', ...aIn(b), a.id); schedule(myRoom(t, a.room_id), one('SELECT * FROM assignments WHERE id=?', a.id)); return {}; }), W);
  on('DELETE', '/api/assignments/:n', ({ t, p }) => { const a = myA(t, p[0]), f = filesOf('a.id', a.id); run('DELETE FROM assignments WHERE id=?', a.id); rm(f); return {}; }, T);
  on('POST', '/api/assignments/:n/remind', ({ t, p }) => { const a = myA(t, p[0]), r = myRoom(t, a.room_id); if (!missing(a).length) bad('งานนี้ส่งครบทุกคนแล้ว'); if (!r.group_id && r.mode !== 'dm') bad('ยังไม่ได้ผูกกลุ่ม LINE ใช้ปุ่มคัดลอกแทนได้'); if (!one(`SELECT 1 FROM outbox WHERE assignment_id=? AND kind='remind' AND state IN('wait','busy') AND at<=?`, a.id, now())) queue(r, a, 'remind', now()); return {}; }, { ...W, after: 1 });
  on('POST', '/api/assignments/:n/grade', ({ t, p, b }) => {
    const a = myA(t, p[0]), s = mySt(t, b.student); if (s.room_id !== a.room_id) bad('ไม่พบนักเรียน', 404);
    if (b.status === 'none') { const f = all('SELECT f.disk FROM files f JOIN subs b ON b.id=f.sub_id WHERE b.assignment_id=? AND b.student_id=?', a.id, s.id); run('DELETE FROM subs WHERE assignment_id=? AND student_id=?', a.id, s.id); rm(f); return {}; }
    if (!['sent', 'graded', 'redo'].includes(b.status)) bad('สถานะไม่ถูกต้อง');
    const sc = b.score === '' || b.score == null ? null : Number(b.score); if (sc !== null && !(sc >= 0 && sc <= a.max)) bad(`คะแนนต้องอยู่ระหว่าง 0 ถึง ${a.max}`); if (b.status === 'graded' && sc === null) bad('กรุณาใส่คะแนน');
    run(`INSERT INTO subs(assignment_id,student_id,status,score,feedback,at) VALUES(?,?,?,?,?,?) ON CONFLICT(assignment_id,student_id) DO UPDATE SET status=excluded.status,score=excluded.score,feedback=excluded.feedback`, a.id, s.id, b.status, sc, str(b.feedback, 2000, 'ความเห็น', false), now()); return {};
  }, W);
  on('GET', '/api/rooms/:n/attendance/(\\d{4}-\\d\\d-\\d\\d)', ({ t, p }) => { const r = myRoom(t, p[0]); return Object.fromEntries(all('SELECT student_id,status FROM attendance WHERE room_id=? AND date=?', r.id, p[1]).map(x => [x.student_id, x.status])); }, T);
  on('PUT', '/api/rooms/:n/attendance/(\\d{4}-\\d\\d-\\d\\d)', ({ t, p, b }) => tx(() => { const r = myRoom(t, p[0]); if (!isDate(p[1])) bad('วันที่ไม่ถูกต้อง'); for (const [id, s] of Object.entries(b)) { if (mySt(t, id).room_id !== r.id) bad('ไม่พบนักเรียน'); if (!s) run('DELETE FROM attendance WHERE date=? AND student_id=?', p[1], Number(id)); else if ('plsa'.includes(s) && s.length === 1) run('INSERT OR REPLACE INTO attendance VALUES(?,?,?,?)', r.id, p[1], Number(id), s); } return {}; }), W);
  on('POST', '/api/rooms/:n/qr', ({ t, p }) => { const id = rnd(9); run('INSERT INTO qr VALUES(?,?,?,?,?)', id, myRoom(t, p[0]).id, today(), rnd(24), ms() + 36e5); return { id }; }, W);
  on('GET', '/api/qr/:k', ({ t, p }) => { const x = one('SELECT q.* FROM qr q JOIN rooms r ON r.id=q.room_id WHERE q.id=? AND r.teacher_id=? AND q.exp>?', p[0], t.id, ms()) || bad('QR หมดอายุแล้ว', 404); return { url: `${cfg.base}/c/${x.id}/${qrTok(x.secret, step())}`, left: 1e4 - ms() % 1e4, n: one(`SELECT count(*) n FROM attendance WHERE room_id=? AND date=? AND status='p'`, x.room_id, x.date).n }; }, T);
  on('POST', '/api/checkin', ({ b, req }) => {
    const x = one('SELECT * FROM qr WHERE id=? AND exp>?', String(b.id), ms()); if (!x || ![0, 1, 2].some(i => same(qrTok(x.secret, step() - i), String(b.tok)))) bad('QR หมดอายุแล้ว สแกนใหม่อีกครั้ง');
    const s = (cookies(req).stu || '').split('.').map(k => one('SELECT * FROM students WHERE key=? AND room_id=?', k, x.room_id)).find(Boolean); if (!s) bad('เครื่องนี้ยังไม่รู้จักหนู เปิดลิงก์ส่วนตัวก่อนหนึ่งครั้ง แล้วสแกนใหม่');
    run(`INSERT INTO attendance VALUES(?,?,?,'p') ON CONFLICT DO NOTHING`, x.room_id, x.date, s.id); return { name: s.name, no: s.no };
  });
  on('GET', '/api/rooms/:n/export.csv', ({ t, p, res }) => {
    const r = myRoom(t, p[0]), as = all('SELECT * FROM assignments WHERE room_id=? ORDER BY due', r.id), m = new Map(all('SELECT b.* FROM subs b JOIN assignments a ON a.id=b.assignment_id WHERE a.room_id=?', r.id).map(b => [b.assignment_id + '_' + b.student_id, b]));
    const c = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    const rows = [['เลขที่', 'ชื่อ', ...as.map(a => `${a.title} (${a.max})`), 'รวม', 'มา', 'สาย', 'ลา', 'ขาด']];
    for (const s of all('SELECT * FROM students WHERE room_id=? ORDER BY no', r.id)) { const g = as.map(a => m.get(a.id + '_' + s.id)), at = all('SELECT status,count(*) n FROM attendance WHERE student_id=? GROUP BY status', s.id), n = k => at.find(x => x.status === k)?.n || 0; rows.push([s.no, s.name, ...g.map(b => !b ? 'ยังไม่ส่ง' : b.status === 'graded' ? b.score : b.status === 'redo' ? 'ให้แก้' : 'รอตรวจ'), g.reduce((x, b) => x + (b?.status === 'graded' ? b.score : 0), 0), n('p'), n('l'), n('s'), n('a')]); }
    res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="scores.csv"; filename*=UTF-8''${encodeURIComponent('คะแนน ' + r.name.replace(/[\\/]/g, '-') + '.csv')}` }); res.end('\ufeff' + rows.map(x => x.map(c).join(',')).join('\r\n'));
  }, T);
  const own = t => t.owner || bad('ไม่มีสิทธิ์', 403);
  on('GET', '/api/owner', ({ t }) => { own(t); return all('SELECT id,name,email,paid_until,created,(SELECT count(*) FROM rooms WHERE teacher_id=t.id) rooms FROM teachers t ORDER BY id DESC'); }, T);
  on('POST', '/api/owner/:n/extend', ({ t, p, b }) => { own(t); const x = one('SELECT * FROM teachers WHERE id=?', Number(p[0])) || bad('ไม่พบบัญชี', 404), d = Number(b.days); if (!Number.isInteger(d) || Math.abs(d) > 3660) bad('จำนวนวันไม่ถูกต้อง'); run('UPDATE teachers SET paid_until=? WHERE id=?', addDay(d > 0 && x.paid_until < today() ? today() : x.paid_until, d), x.id); return {}; }, T);
  on('POST', '/api/owner/:n/reset', async ({ t, p }) => { own(t); const pw = rnd(9); if (!run('UPDATE teachers SET pw=? WHERE id=? AND owner=0', await hash(pw), Number(p[0])).changes) bad('ไม่พบบัญชี', 404); run('DELETE FROM sessions WHERE teacher_id=?', Number(p[0])); return { password: pw }; }, T);
  // นักเรียน
  on('GET', '/api/s/:k', ({ p }) => { const s = byKey(p[0]); return { name: s.name, no: s.no, room: s.room, now: now(), list: all(`SELECT a.id,a.title,a.detail,a.due,a.max,a.late_ok,b.id sub,b.status,b.score,b.feedback,b.text,b.at FROM assignments a LEFT JOIN subs b ON b.assignment_id=a.id AND b.student_id=? WHERE a.room_id=? ORDER BY a.due`, s.id, s.room_id).map(a => ({ ...a, files: a.sub ? all('SELECT id,name FROM files WHERE sub_id=?', a.sub) : [] })) }; });
  const sA = (s, id) => one('SELECT * FROM assignments WHERE id=? AND room_id=?', Number(id), s.room_id) || bad('ไม่พบงานนี้', 404);
  on('POST', '/api/s/:k/:n/text', ({ p, b }) => { const s = byKey(p[0]); limit('st' + s.id, 60, 36e5); touch(s, sA(s, p[1]), str(b.text, 5000, 'ข้อความ')); return {}; });
  on('POST', '/api/s/:k/:n/file', async ({ p, req, url }) => { const s = byKey(p[0]), a = sA(s, p[1]); limit('sf' + s.id, 100, 36e5); await store(req, s, a, str(url.searchParams.get('name'), 120, 'ชื่อไฟล์'), req.headers['content-type'] || 'application/octet-stream'); return {}; }, { raw: 1 });
  on('GET', '/file/:n', ({ p, req, res, url }) => {
    const f = one('SELECT f.*,b.student_id,r.teacher_id FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments a ON a.id=b.assignment_id JOIN rooms r ON r.id=a.room_id WHERE f.id=?', Number(p[0])), k = url.searchParams.get('k');
    if (!f || !(getT(req)?.id === f.teacher_id || (k && one('SELECT id FROM students WHERE key=?', k)?.id === f.student_id))) bad('ไม่พบไฟล์', 404);
    const inline = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'].includes(f.mime), st = fs.createReadStream(path.join(files, f.disk));
    st.once('error', () => { if (!res.headersSent) res.writeHead(404); res.end(); }); st.once('open', () => { res.writeHead(200, { 'content-type': inline ? f.mime : 'application/octet-stream', 'content-length': f.size, 'cache-control': 'private, max-age=3600', 'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}` }); st.pipe(res); });
  });
  const mime = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png' };
  const page = (res, f) => { const p = path.join(DIR, 'public', f); res.writeHead(200, { 'content-type': mime[f.split('.').pop()], 'cache-control': f.endsWith('png') ? 'max-age=86400' : 'no-cache' }); res.end(fs.readFileSync(p)); };
  const pages = { '/': 'index.html', '/app': 'app.html', '/privacy': 'privacy.html' }, assets = new Set(['app.js', 'student.js', 'style.css', 'qrcode.js', 'mascot.png', 'face.png']);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), P = url.pathname;
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer'); res.setHeader('x-frame-options', 'DENY');
    res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try {
      if (P === '/healthz') return res.end('ok');
      if (P === '/webhook' && req.method === 'POST') {
        const raw = await readBody(req, 2 * MB), sig = req.headers['x-line-signature'] || '';
        if (!cfg.secret || !same(crypto.createHmac('sha256', cfg.secret).update(raw).digest('base64'), sig)) { res.writeHead(401); return res.end(); }
        const evs = JSON.parse(raw).events || []; res.end('OK'); evs.forEach(enqueue); return;
      }
      if (req.method === 'GET') {
        if (pages[P]) return page(res, pages[P]); if (assets.has(P.slice(1))) return page(res, P.slice(1));
        const s = P.match(/^\/s\/([\w-]{24})$/); if (s) { if (one('SELECT 1 FROM students WHERE key=?', s[1])) res.setHeader('set-cookie', setCookie('stu', [s[1], ...(cookies(req).stu || '').split('.').filter(k => k && k !== s[1])].slice(0, 10).join('.'), 180 * 86400)); return page(res, 'student.html'); }
        if (/^\/c\/[\w-]+\/\w+$/.test(P)) return page(res, 'student.html');
      } else { const o = req.headers.origin; if (o && ![req.headers.host, new URL(cfg.base).host].includes(URL.canParse(o) ? new URL(o).host : '')) bad('คำขอไม่ถูกต้อง', 403); }
      for (const r of R) {
        const m = r.m === req.method && P.match(r.re); if (!m) continue;
        const t = r.t ? getT(req) || bad('กรุณาเข้าสู่ระบบ', 401) : null; if (r.w && !active(t)) bad('หมดอายุการใช้งาน ต่ออายุเพื่อแก้ไขข้อมูลต่อ', 402);
        let b = {}; if (!r.raw && req.method !== 'GET') { const raw = await readBody(req, MB); try { b = raw.length ? JSON.parse(raw) : {}; } catch { bad('ข้อมูลไม่ถูกต้อง'); } if (!b || typeof b !== 'object') bad('ข้อมูลไม่ถูกต้อง'); }
        const v = await r.f({ t, b, p: m.slice(1), req, res, url, ip: String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',').pop().trim() });
        if (r.after) tick().catch(e => console.error(e));
        if (v !== undefined) { res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(v)); } return;
      }
      bad('ไม่พบหน้านี้', 404);
    } catch (e) { if (!(e instanceof Err)) console.error(e); if (res.headersSent) return res.end(); res.writeHead(e.code >= 400 && e.code < 600 ? e.code : 500, { 'content-type': 'application/json; charset=utf-8', connection: 'close' }); res.end(JSON.stringify({ error: e instanceof Err ? e.message : 'ระบบขัดข้อง ลองใหม่อีกครั้ง' })); }
  });
  const owner = async () => { if (!env.OWNER_EMAIL || !env.OWNER_PASSWORD) return; if (env.OWNER_PASSWORD.length < 8) throw new Error('OWNER_PASSWORD ต้องยาวอย่างน้อย 8 ตัว'); const e = env.OWNER_EMAIL.trim().toLowerCase(); if (!one('SELECT 1 FROM teachers WHERE owner=1 AND email=?', e)) run(`INSERT INTO teachers(email,name,pw,owner,paid_until,created) VALUES(?,'เจ้าของระบบ',?,1,'2099-12-31',?)`, e, await hash(env.OWNER_PASSWORD), now()); };
  return { server, db, cfg, clock, tick, idle, owner, now, addDay, today };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createApp(); await app.owner();
  const port = Number(process.env.PORT || 3000);
  app.server.listen(port, () => console.log(`น้องคำแสดพร้อมแล้วที่ ${app.cfg.base} (พอร์ต ${port}) · LINE: ${app.cfg.token && app.cfg.secret ? 'ตั้งค่าแล้ว' : 'ยังไม่ได้ตั้งค่า'}`));
  const timer = setInterval(() => app.tick().catch(e => console.error(e)), 30000);
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => { clearInterval(timer); app.server.close(); await app.idle(); app.db.close(); process.exit(0); });
}
