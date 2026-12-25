// น้องคำแสด: เว็บครู + บอท LINE + ตัวตั้งเวลาทวง (Node 22.13+ ไม่ใช้ไลบรารีภายนอก)
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import zlib from 'node:zlib';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const scrypt = promisify(crypto.scrypt);
const MB = 1024 * 1024, MAX_FILE = 25 * MB, MAX_MAT = 100 * MB, MAX_FILES = 10;
const TONE = [
  ['น้องคำแสดมาตามงานแล้วจ้า', 'ยังรออยู่นะ', 'ส่งแล้วน้องคำแสดจะดีใจมากเลย'],
  ['แจ้งเตือนการส่งงานค่ะ', 'ยังไม่ได้รับงานจาก', 'หากติดปัญหา แจ้งคุณครูได้เลยนะคะ'],
  ['แจ้งเตือนงานค้างส่ง', 'ผู้ที่ยังไม่ส่ง', 'กรุณาส่งงานโดยเร็ว'],
];
const HELP = `เมนูน้องคำแสด พิมพ์ในกลุ่มได้เลย
• งานวันนี้ = งานที่ครูสั่งวันนี้
• งาน = งานทั้งหมด
• ใกล้ส่ง = งานที่ครบกำหนดใน 3 วัน
• เลยกำหนด = งานที่เลยกำหนดแล้วยังมีคนค้าง
• งานค้าง = ใครยังไม่ส่งงานไหน
• สรุป = ภาพรวมของห้อง
• งาน 12 = รายละเอียดงานหมายเลข 12
• เช็ก 12 = งานค้างของเลขที่ 12 (พิมพ์รหัสประจำตัวหรือชื่อก็ได้)
• ตารางส่ง = งานที่ต้องส่งใน 7 วัน
• ทวง = ทวงทุกงานที่ยังมีคนค้าง (ทวง 12 = ทวงงานเดียว)
• ส่ง = ลิงก์ส่งงาน
แชตส่วนตัว: ผูก ตามด้วยรหัส แล้วพิมพ์ งานของฉัน`;

class Err extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const bad = (m, c = 400) => { throw new Err(c, m); };
const rnd = n => crypto.randomBytes(n).toString('base64url');
const code6 = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[crypto.randomInt(31)]).join('');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const same = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const str = (v, max, name, need = true) => { v = String(v ?? '').replace(/\u0000/g, '').trim(); if (need && !v) bad(`กรุณากรอก${name}`); if (v.length > max) bad(`${name}ยาวเกิน ${max} ตัวอักษร`); return v; };

export function createApp(env = process.env) {
  // เก็บข้อผิดพลาดล่าสุดไว้ให้เจ้าของระบบดูในหน้าผู้ดูแล
  const ERRS = globalThis.__ksErrs ||= []; if (!globalThis.__ksErrWrap) { globalThis.__ksErrWrap = 1; const o = console.error; console.error = (...x) => { if (!/ExperimentalWarning/.test(String(x[0]))) ERRS.push({ at: new Date().toISOString(), m: x.map(v => v?.stack || String(v)).join(' ').slice(0, 400) }); if (ERRS.length > 100) ERRS.shift(); o(...x); }; }
  const cfg = {
    base: (env.BASE_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, ''),
    secret: env.LINE_CHANNEL_SECRET || '', token: env.LINE_CHANNEL_ACCESS_TOKEN || '',
    api: env.LINE_API || 'https://api.line.me', data: env.LINE_DATA_API || 'https://api-data.line.me',
    dir: path.resolve(env.DATA_DIR || path.join(DIR, 'data')), signup: env.SIGNUP_CODE || '',
    trial: Number(env.TRIAL_DAYS || 30), quota: Number(env.STORAGE_MB || 2048) * MB, oa: env.LINE_OA_ID || '',
    gId: env.GOOGLE_CLIENT_ID || '', gSecret: env.GOOGLE_CLIENT_SECRET || '',
    gAuth: env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth', gToken: env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
    shot: env.SHOT_URL === 'off' ? '' : env.SHOT_URL || 'https://s0.wp.com/mshots/v1/{u}?w=800&h=600', pushSub: env.PUSH_SUBJECT || '', pushAny: env.PUSH_ALLOW_ANY === '1', backupKeep: Number(env.BACKUP_KEEP_DAYS || 14),
    gApi: env.GOOGLE_API || 'https://www.googleapis.com', gRevoke: env.GOOGLE_REVOKE_URL || 'https://oauth2.googleapis.com/revoke',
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
  for (const m of ['ALTER TABLE students ADD COLUMN code TEXT', 'ALTER TABLE rooms ADD COLUMN key TEXT', "ALTER TABLE subs ADD COLUMN links TEXT DEFAULT ''", 'ALTER TABLE assignments ADD COLUMN topic_id INT', 'ALTER TABLE assignments ADD COLUMN assign_all INT DEFAULT 1', 'ALTER TABLE teachers ADD COLUMN suspended INT DEFAULT 0', 'ALTER TABLE teachers ADD COLUMN last_seen TEXT', 'ALTER TABLE rooms ADD COLUMN notify_sent INT DEFAULT 1', 'ALTER TABLE rooms ADD COLUMN notify_done INT DEFAULT 1', 'ALTER TABLE rooms ADD COLUMN digest_at TEXT', 'ALTER TABLE teachers ADD COLUMN g_refresh TEXT', 'ALTER TABLE teachers ADD COLUMN g_email TEXT', 'ALTER TABLE teachers ADD COLUMN g_ok INT DEFAULT 0']) try { db.exec(m); } catch {}
  db.exec(`CREATE TABLE IF NOT EXISTS topics(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, name TEXT, UNIQUE(room_id,name));
  CREATE TABLE IF NOT EXISTS assignees(assignment_id INT NOT NULL REFERENCES assignments ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, PRIMARY KEY(assignment_id,student_id));
  CREATE TABLE IF NOT EXISTS materials(id INTEGER PRIMARY KEY, teacher_id INT REFERENCES teachers ON DELETE CASCADE, assignment_id INT REFERENCES assignments ON DELETE CASCADE, kind TEXT, url TEXT, name TEXT, disk TEXT, mime TEXT, size INT DEFAULT 0, at INT);
  CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
  CREATE TABLE IF NOT EXISTS gfolders(teacher_id INT REFERENCES teachers ON DELETE CASCADE, k TEXT, fid TEXT, PRIMARY KEY(teacher_id,k));`);
  for (const m of ['ALTER TABLE files ADD COLUMN drive_id TEXT', 'ALTER TABLE files ADD COLUMN drive_link TEXT', 'ALTER TABLE materials ADD COLUMN drive_id TEXT', 'ALTER TABLE materials ADD COLUMN drive_link TEXT']) try { db.exec(m); } catch {}
  db.exec(`CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, body TEXT, pinned INT DEFAULT 0, created TEXT, edited TEXT);`);
  for (const m of ['ALTER TABLE teachers ADD COLUMN avatar TEXT', 'ALTER TABLE teachers ADD COLUMN school TEXT', 'ALTER TABLE teachers ADD COLUMN lang TEXT', 'ALTER TABLE teachers ADD COLUMN consent_at TEXT', 'ALTER TABLE rooms ADD COLUMN archived INT DEFAULT 0', 'ALTER TABLE rooms ADD COLUMN color INT DEFAULT 0', 'ALTER TABLE rooms ADD COLUMN subject TEXT', 'ALTER TABLE materials ADD COLUMN post_id INT REFERENCES posts ON DELETE CASCADE', 'ALTER TABLE subs ADD COLUMN mark INT DEFAULT 0', 'ALTER TABLE outbox ADD COLUMN post_id INT REFERENCES posts ON DELETE CASCADE']) try { db.exec(m); } catch {}
  db.exec(`CREATE TABLE IF NOT EXISTS xp(id INTEGER PRIMARY KEY, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, kind TEXT, amount INT, ref TEXT, note TEXT, at TEXT, UNIQUE(student_id,kind,ref));
  CREATE TABLE IF NOT EXISTS pets(id INTEGER PRIMARY KEY, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, code TEXT, at TEXT);
  CREATE TABLE IF NOT EXISTS moods(student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, date TEXT, mood INT, note TEXT, at TEXT, PRIMARY KEY(student_id,date));
  CREATE INDEX IF NOT EXISTS xs ON xp(student_id); CREATE INDEX IF NOT EXISTS ps ON pets(student_id);`);
  for (const m of ['ALTER TABLE rooms ADD COLUMN game_on INT DEFAULT 1', 'ALTER TABLE rooms ADD COLUMN mood_on INT DEFAULT 1', 'ALTER TABLE rooms ADD COLUMN rank_show INT DEFAULT 0', 'ALTER TABLE students ADD COLUMN pet TEXT']) try { db.exec(m); } catch {}
  db.exec('CREATE TABLE IF NOT EXISTS drafts(id INTEGER PRIMARY KEY, teacher_id INT NOT NULL REFERENCES teachers ON DELETE CASCADE, kind TEXT, title TEXT, rooms TEXT, data TEXT, updated TEXT)');
  try { db.exec('ALTER TABLE materials ADD COLUMN draft_id INT REFERENCES drafts ON DELETE SET NULL'); } catch {}
  db.exec('CREATE INDEX IF NOT EXISTS sk ON students(code); CREATE INDEX IF NOT EXISTS pr ON posts(room_id);');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS sc ON students(room_id,code); CREATE UNIQUE INDEX IF NOT EXISTS rk ON rooms(key);');
  db.exec(`CREATE TABLE IF NOT EXISTS praises(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, kind TEXT, msg TEXT, xp INT DEFAULT 0, at TEXT, seen INT DEFAULT 0);
  CREATE TABLE IF NOT EXISTS kudos(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, from_id INT REFERENCES students ON DELETE CASCADE, to_id INT NOT NULL REFERENCES students ON DELETE CASCADE, kind TEXT, at TEXT, seen INT DEFAULT 0);
  CREATE TABLE IF NOT EXISTS cgoals(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, kind TEXT, title TEXT, target INT, start TEXT, end TEXT, reward TEXT, xp INT DEFAULT 0, done_at TEXT, created TEXT);
  CREATE TABLE IF NOT EXISTS pgoals(id INTEGER PRIMARY KEY, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, text TEXT, reflect TEXT, done_at TEXT, at TEXT);
  CREATE TABLE IF NOT EXISTS helps(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, kind TEXT, note TEXT, at TEXT, closed_at TEXT);
  CREATE TABLE IF NOT EXISTS rewards(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, title TEXT, cost INT, kind TEXT DEFAULT 'pos', active INT DEFAULT 1, created TEXT);
  CREATE TABLE IF NOT EXISTS redeems(id INTEGER PRIMARY KEY, reward_id INT NOT NULL REFERENCES rewards ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, cost INT, status TEXT DEFAULT 'wait', at TEXT, done_at TEXT);
  CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, student_id INT REFERENCES students ON DELETE CASCADE, who TEXT, text TEXT, raw TEXT, masked INT DEFAULT 0, hidden INT DEFAULT 0, at TEXT);
  CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, chat_id INT NOT NULL REFERENCES chat ON DELETE CASCADE, by_id INT REFERENCES students ON DELETE CASCADE, reason TEXT, at TEXT, closed_at TEXT, UNIQUE(chat_id,by_id));
  CREATE TABLE IF NOT EXISTS mutes(room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, until INT, PRIMARY KEY(room_id,student_id));
  CREATE TABLE IF NOT EXISTS plants(room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, date TEXT, PRIMARY KEY(student_id,date));
  CREATE TABLE IF NOT EXISTS previews(url TEXT PRIMARY KEY, title TEXT, image TEXT, site TEXT, ok INT, at INT);
  CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, assignment_id INT NOT NULL REFERENCES assignments ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, by TEXT NOT NULL, body TEXT NOT NULL, at TEXT NOT NULL, seen INT DEFAULT 0);
  CREATE INDEX IF NOT EXISTS comments_as ON comments(assignment_id,student_id);
  CREATE TABLE IF NOT EXISTS subhist(id INTEGER PRIMARY KEY, assignment_id INT NOT NULL REFERENCES assignments ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, kind TEXT NOT NULL, at TEXT NOT NULL, by TEXT, note TEXT);
  CREATE INDEX IF NOT EXISTS subhist_as ON subhist(assignment_id,student_id);
  CREATE TABLE IF NOT EXISTS rubrics(id INTEGER PRIMARY KEY, teacher_id INT NOT NULL REFERENCES teachers ON DELETE CASCADE, name TEXT NOT NULL, crit TEXT NOT NULL, at INT);
  CREATE TABLE IF NOT EXISTS gsets(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, name TEXT NOT NULL, at INT);
  CREATE TABLE IF NOT EXISTS sgroups(id INTEGER PRIMARY KEY, set_id INT NOT NULL REFERENCES gsets ON DELETE CASCADE, name TEXT NOT NULL, no INT);
  CREATE TABLE IF NOT EXISTS gmembers(set_id INT NOT NULL REFERENCES gsets ON DELETE CASCADE, group_id INT NOT NULL REFERENCES sgroups ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, PRIMARY KEY(set_id,student_id));
  CREATE TABLE IF NOT EXISTS pushsubs(id INTEGER PRIMARY KEY, who TEXT NOT NULL, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, teacher_id INT REFERENCES teachers ON DELETE CASCADE, student_id INT REFERENCES students ON DELETE CASCADE, at INT, fails INT DEFAULT 0, UNIQUE(endpoint,who));
  CREATE TABLE IF NOT EXISTS reminded(assignment_id INT NOT NULL REFERENCES assignments ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, PRIMARY KEY(assignment_id,student_id));
  CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT);
  CREATE TABLE IF NOT EXISTS roomt(room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, teacher_id INT NOT NULL REFERENCES teachers ON DELETE CASCADE, role TEXT NOT NULL DEFAULT 'co', at TEXT, PRIMARY KEY(room_id,teacher_id));
  CREATE INDEX IF NOT EXISTS roomt_t ON roomt(teacher_id);
  CREATE TABLE IF NOT EXISTS bpts(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, delta INT NOT NULL, reason TEXT, by_id INT, at TEXT);
  CREATE INDEX IF NOT EXISTS bpts_s ON bpts(student_id);
  CREATE TABLE IF NOT EXISTS tinvites(code TEXT PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, by_id INT, exp INT);
  CREATE TABLE IF NOT EXISTS gcols(id INTEGER PRIMARY KEY, room_id INT NOT NULL REFERENCES rooms ON DELETE CASCADE, name TEXT, max REAL, cat TEXT, pos INT DEFAULT 0, at TEXT);
  CREATE TABLE IF NOT EXISTS gscores(col_id INT NOT NULL REFERENCES gcols ON DELETE CASCADE, student_id INT NOT NULL REFERENCES students ON DELETE CASCADE, score REAL, PRIMARY KEY(col_id,student_id));
  CREATE TABLE IF NOT EXISTS boards(room_id INTEGER PRIMARY KEY REFERENCES rooms ON DELETE CASCADE, ink TEXT, media TEXT, disk TEXT, at INT);
  CREATE INDEX IF NOT EXISTS ch1 ON chat(room_id,id); CREATE INDEX IF NOT EXISTS pr1 ON praises(student_id); CREATE INDEX IF NOT EXISTS ku1 ON kudos(to_id); CREATE INDEX IF NOT EXISTS ku2 ON kudos(room_id,at); CREATE INDEX IF NOT EXISTS hp1 ON helps(room_id); CREATE INDEX IF NOT EXISTS pl1 ON plants(room_id);`);
  for (const m of ['ALTER TABLE rooms ADD COLUMN wcfg TEXT', 'ALTER TABLE rooms ADD COLUMN gb TEXT', 'ALTER TABLE assignments ADD COLUMN rubric TEXT', 'ALTER TABLE assignments ADD COLUMN gset_id INT', 'ALTER TABLE subs ADD COLUMN rubric TEXT', 'ALTER TABLE rooms ADD COLUMN bcfg TEXT', 'ALTER TABLE teachers ADD COLUMN line_uid TEXT', 'ALTER TABLE teachers ADD COLUMN line_code TEXT', 'ALTER TABLE teachers ADD COLUMN look TEXT', 'ALTER TABLE rooms ADD COLUMN bot_cmds TEXT', 'ALTER TABLE rooms ADD COLUMN layout TEXT', 'ALTER TABLE rooms ADD COLUMN theme TEXT', 'ALTER TABLE rooms ADD COLUMN decor TEXT', 'ALTER TABLE students ADD COLUMN look TEXT', "ALTER TABLE moods ADD COLUMN vis TEXT DEFAULT 'teacher'", 'ALTER TABLE moods ADD COLUMN share TEXT', 'ALTER TABLE rooms ADD COLUMN fr_n INT DEFAULT 0', 'ALTER TABLE rooms ADD COLUMN fr_xp INT DEFAULT 10', 'ALTER TABLE rooms ADD COLUMN vr_p INT DEFAULT 0', 'ALTER TABLE rooms ADD COLUMN vr_xp INT DEFAULT 8', 'ALTER TABLE rooms ADD COLUMN streak_on INT DEFAULT 1', 'ALTER TABLE rooms ADD COLUMN gold_until INT DEFAULT 0', 'ALTER TABLE rooms ADD COLUMN gold_x INT DEFAULT 2', 'ALTER TABLE rooms ADD COLUMN star_id INT', 'ALTER TABLE rooms ADD COLUMN star_note TEXT', 'ALTER TABLE rooms ADD COLUMN star_at TEXT', 'ALTER TABLE rooms ADD COLUMN chat_on INT DEFAULT 0', 'ALTER TABLE rooms ADD COLUMN world_on INT DEFAULT 1', 'ALTER TABLE rooms ADD COLUMN kudos_on INT DEFAULT 1']) try { db.exec(m); } catch {}
  db.exec("INSERT OR IGNORE INTO roomt(room_id,teacher_id,role,at) SELECT id,teacher_id,'owner',NULL FROM rooms");
  for (const { id } of db.prepare('SELECT id FROM rooms WHERE key IS NULL').all()) db.prepare('UPDATE rooms SET key=? WHERE id=?').run(rnd(12), id);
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
  const active = t => !!t && !t.suspended && t.paid_until >= today();
  const setting = (k, d) => one('SELECT v FROM settings WHERE k=?', k)?.v ?? d;
  const signupMode = () => setting('signup', cfg.signup ? 'invite' : 'open'), inviteCode = () => setting('code', cfg.signup), trialDays = () => Number(setting('trial', cfg.trial));
  const rm = list => list.filter(f => f.disk).forEach(f => fs.rm(path.join(files, f.disk), { force: true }, () => {}));

  // ---------- LINE ----------
  const line = async (url, body, headers = {}) => {
    if (!cfg.token) throw Object.assign(new Error('ยังไม่ได้ตั้งค่า LINE'), { status: 0 });
    const r = await fetch(url, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(30000), headers: { authorization: 'Bearer ' + cfg.token, ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error(`LINE ${r.status} ${(await r.text()).slice(0, 200)}`), { status: r.status });
    return r;
  };
  const msg = (text, qr) => ({ type: 'text', text: text.slice(0, 4900), ...(qr?.length && { quickReply: { items: qr.slice(0, 13).map(([l, t]) => ({ type: 'action', action: { type: 'message', label: l.slice(0, 20), text: t } })) } }) });
  const missing = a => all(`SELECT s.* FROM students s LEFT JOIN subs b ON b.student_id=s.id AND b.assignment_id=? WHERE s.room_id=? AND (b.id IS NULL OR b.status IN ('redo','draft')) AND (? OR s.id IN (SELECT student_id FROM assignees WHERE assignment_id=?)) ORDER BY s.no`, a.id, a.room_id, a.assign_all === 0 ? 0 : 1, a.id);
  const targets = a => a.assign_all === 0 ? one('SELECT count(*) n FROM assignees WHERE assignment_id=?', a.id).n : one('SELECT count(*) n FROM students WHERE room_id=?', a.room_id).n;
  const when = a => { const n = Math.round((Date.parse(a.due.slice(0, 10)) - Date.parse(today())) / 864e5); return now() > a.due ? (n ? `เลยกำหนด ${-n} วัน` : 'เลยกำหนดแล้ว') : n === 0 ? 'ครบกำหนดวันนี้' : n === 1 ? 'ครบกำหนดพรุ่งนี้' : `เหลืออีก ${n} วัน`; };
  const whoText = (room, m) => room.who === 'n' ? `${m.length} คน` : room.who === 'name' ? m.map(s => s.name).join(', ') : 'เลขที่ ' + m.map(s => s.no).join(', ');
  const roomUrl = (room, a) => `${cfg.base}/r/${room.key}${a ? '?a=' + a.id : ''}`;
  const newText = (a, room) => `มีงานใหม่จ้า\n#${a.id} ${a.title}${a.detail ? '\n' + a.detail.slice(0, 1500) : ''}\nส่งภายใน ${th(a.due)}\nคะแนนเต็ม ${a.max}\n\nส่งงานที่\n${roomUrl(room, a)}`;
  const remindText = (room, a, m = missing(a)) => { const t = TONE[room.tone] || TONE[0]; return `${t[0]}\n#${a.id} ${a.title}\nกำหนดส่ง ${th(a.due)} (${when(a)})\n${t[1]}: ${whoText(room, m)}\n${t[2]}\n\nส่งงานที่\n${roomUrl(room, a)}`; };
  // ---------- การ์ด LINE (Flex Message) ----------
  const Tx = (text, o = {}) => ({ type: 'text', text: String(text).slice(0, 2000) || ' ', wrap: true, ...o });
  const chip = (label, value, color = '#0B2545') => ({ type: 'box', layout: 'vertical', flex: 1, backgroundColor: '#EEF6FD', cornerRadius: '12px', paddingAll: '10px', contents: [Tx(label, { size: 'xxs', color: '#5D7290' }), Tx(value, { size: 'sm', weight: 'bold', color })] });
  const bar = pct => ({ type: 'box', layout: 'vertical', backgroundColor: '#E3EEF8', height: '10px', cornerRadius: '5px', contents: [{ type: 'box', layout: 'vertical', backgroundColor: '#0EA5E9', height: '10px', cornerRadius: '5px', width: `${Math.max(3, Math.min(100, Math.round(pct)))}%`, contents: [{ type: 'filler' }] }] });
  const tag = (text, color) => ({ type: 'box', layout: 'baseline', contents: [{ type: 'text', text, size: 'xs', weight: 'bold', color: '#FFFFFF', flex: 0 }], backgroundColor: color, cornerRadius: '20px', paddingStart: '10px', paddingEnd: '10px', paddingTop: '3px', paddingBottom: '3px' });
  const btn = (label, act, primary) => ({ type: 'button', style: primary ? 'primary' : 'secondary', color: primary ? '#E0202E' : '#E8EEF5', height: 'sm', action: act.startsWith('http') ? { type: 'uri', label, uri: act } : { type: 'message', label, text: act } });
  const bubble = ({ img, tagText, tagColor, title, lines = [], chips = [], pct, foot = [], size = 'mega' }) => ({ type: 'bubble', size,
    hero: { type: 'image', url: `${cfg.base}/line/${img}.jpg`, size: 'full', aspectRatio: '2:1', aspectMode: 'cover' },
    body: { type: 'box', layout: 'vertical', spacing: 'md', paddingAll: '18px', contents: [{ type: 'box', layout: 'horizontal', contents: [tag(tagText, tagColor), { type: 'filler' }] }, Tx(title, { size: size === 'kilo' ? 'md' : 'lg', weight: 'bold', color: '#0B2545' }), ...lines, ...(chips.length ? [{ type: 'box', layout: 'horizontal', spacing: 'sm', contents: chips }] : []), ...(pct == null ? [] : [bar(pct)])] },
    ...(foot.length && { footer: { type: 'box', layout: 'vertical', spacing: 'sm', paddingAll: '14px', contents: foot } }) });
  const FB = new WeakMap(), fbk = (m, t) => (FB.set(m, t), m), plain = ms => ms.map(m => FB.has(m) ? { ...msg(FB.get(m)), ...(m.quickReply && { quickReply: m.quickReply }) } : m);
  const flex = (altText, contents, fb) => { const m = { type: 'flex', altText: altText.replace(/\s+/g, ' ').slice(0, 390), contents }; FB.set(m, fb || altText); return m; };
  const prog = a => { const n = targets(a), m = missing(a).length; return { n, m, pct: n ? (n - m) / n * 100 : 0 }; };
  const tName = a => a.topic_id ? one('SELECT name FROM topics WHERE id=?', a.topic_id)?.name : null;
  const cardNew = (room, a, fb) => flex(`งานใหม่ ${a.title} ส่งภายใน ${th(a.due)}`, bubble({ img: 'new', tagText: 'งานใหม่', tagColor: '#0EA5E9', title: a.title,
    lines: [...(tName(a) ? [Tx(tName(a), { size: 'xs', color: '#0369A1', weight: 'bold' })] : []), ...(a.detail ? [Tx(a.detail.slice(0, 300), { size: 'sm', color: '#4A5D76', maxLines: 5 })] : [])],
    chips: [chip('กำหนดส่ง', th(a.due)), chip('คะแนนเต็ม', String(a.max))], foot: [btn('ส่งงาน', roomUrl(room, a), 1), btn('ดูรายละเอียด', `งาน ${a.id}`)] }), fb);
  const cardRemind = (room, a, m = missing(a), fb) => { const t = TONE[room.tone] || TONE[0], p = prog(a);
    return flex(`${t[0]} ${a.title} ${t[1]}: ${whoText(room, m)}`, bubble({ img: 'remind', tagText: 'ทวงงาน', tagColor: '#E0202E', title: a.title,
      lines: [Tx(t[0], { size: 'sm', weight: 'bold', color: '#C8161D' })], chips: [chip('กำหนดส่ง', th(a.due)), chip('สถานะ', when(a), now() > a.due ? '#C8161D' : '#0B2545')], pct: p.pct,
      foot: [Tx(`ส่งแล้ว ${p.n - p.m}/${p.n} คน · ${t[1]}: ${whoText(room, m)}`, { size: 'sm', color: '#0B2545' }), Tx(t[2], { size: 'xs', color: '#5D7290' }), btn('ส่งงานเลย', roomUrl(room, a), 1)] }), fb); };
  const cardDetail = (room, a) => { const m = missing(a), p = prog(a), closed = !a.late_ok && now() > a.due;
    return flex(`#${a.id} ${a.title} กำหนดส่ง ${th(a.due)} ยังไม่ส่ง ${m.length} คน`, bubble({ img: m.length ? 'list' : 'done', tagText: closed ? 'ปิดรับแล้ว' : m.length ? `งาน #${a.id}` : 'ส่งครบแล้ว', tagColor: closed ? '#5D7290' : m.length ? '#0EA5E9' : '#11743A', title: a.title,
      lines: a.detail ? [Tx(a.detail.slice(0, 400), { size: 'sm', color: '#4A5D76', maxLines: 6 })] : [], chips: [chip('กำหนดส่ง', th(a.due)), chip('คะแนนเต็ม', String(a.max))], pct: p.pct,
      foot: [Tx(m.length ? `ยังไม่ส่ง: ${whoText(room, m)}` : 'ส่งครบทุกคนแล้ว เก่งมาก!', { size: 'sm' }), btn('ส่งงาน', roomUrl(room, a), 1)] }), `#${a.id} ${a.title}\nกำหนดส่ง ${th(a.due)} (${when(a)})\nยังไม่ส่ง: ${m.length ? whoText(room, m) : 'ไม่มี'}\n\nส่งงานที่\n${roomUrl(room, a)}`); };
  const cardList = (room, list, head = 'งานของห้อง') => flex(`${head} ${room.name} ${list.length} งาน`, { type: 'carousel', contents: list.slice(0, 10).map(a => { const p = prog(a);
    return bubble({ size: 'kilo', img: p.m ? 'list' : 'done', tagText: when(a), tagColor: now() > a.due ? '#C8161D' : '#0EA5E9', title: `#${a.id} ${a.title}`, lines: [Tx(`ส่งแล้ว ${p.n - p.m}/${p.n} คน`, { size: 'sm', color: '#4A5D76' })], pct: p.pct, foot: [btn('ส่งงาน', roomUrl(room, a), 1), btn('รายละเอียด', `งาน ${a.id}`)] }); }) });
  const cardLink = room => flex(`ส่งงานห้อง ${room.name}: ${roomUrl(room)}`, bubble({ img: 'new', tagText: 'ส่งงาน', tagColor: '#0EA5E9', title: `ส่งงานห้อง ${room.name}`, lines: [Tx('เปิดลิงก์ ใส่รหัสประจำตัว ตรวจชื่อให้ถูก แล้วกดส่งได้เลย', { size: 'sm', color: '#4A5D76' })], foot: [btn('เปิดหน้าส่งงาน', roomUrl(room), 1)] }));
  const cardMissing = (room, l) => flex('สรุปคนที่ยังไม่ส่ง', bubble({ img: l.length ? 'remind' : 'done', tagText: l.length ? 'คนค้าง' : 'เยี่ยมมาก', tagColor: l.length ? '#E0202E' : '#11743A', title: l.length ? 'สรุปคนที่ยังไม่ส่ง' : 'ไม่มีงานค้างเลย เก่งมากทุกคน!',
    lines: l.slice(0, 8).map(([a, y]) => ({ type: 'box', layout: 'vertical', backgroundColor: '#F4F8FC', cornerRadius: '10px', paddingAll: '10px', contents: [Tx(`#${a.id} ${a.title}`, { size: 'sm', weight: 'bold' }), Tx(whoText(room, y), { size: 'xs', color: '#C8161D' })] })),
    foot: [btn('ส่งงาน', roomUrl(room), 1)] }));
  const row = (t, d) => ({ type: 'box', layout: 'horizontal', spacing: 'md', contents: [Tx(t, { size: 'sm', weight: 'bold', color: '#0369A1', flex: 2 }), Tx(d, { size: 'sm', color: '#4A5D76', flex: 5 })] });
  const grid = (...rows) => rows.map(r => ({ type: 'box', layout: 'horizontal', spacing: 'sm', contents: r.map(([l, t, p]) => ({ ...btn(l, t, p), flex: 1 })) }));
  const cardHelp = room => fbk(flex('เมนูน้องคำแสด', bubble({ img: 'list', tagText: 'เมนู', tagColor: '#0EA5E9', title: room ? `เมนูห้อง ${room.name}` : 'สวัสดี เราน้องคำแสดนะ',
    lines: room ? [Tx('แตะปุ่มด้านล่าง หรือพิมพ์คำสั่งเองก็ได้', { size: 'sm', color: '#4A5D76' }), { type: 'box', layout: 'vertical', backgroundColor: '#FFF4E0', cornerRadius: '12px', paddingAll: '10px', contents: [Tx('เช็กงานค้างของตัวเอง', { size: 'sm', weight: 'bold', color: '#9A5300' }), Tx('พิมพ์ เช็ก ตามด้วยเลขที่ รหัสประจำตัว หรือชื่อ เช่น เช็ก 12', { size: 'xs', color: '#9A5300' })] }]
      : [Tx('เชิญเราเข้ากลุ่ม LINE ของห้อง แล้วคุณครูพิมพ์ ผูกห้อง ตามด้วยรหัสจากหน้าเว็บ', { size: 'sm', color: '#4A5D76' }), Tx('นักเรียน: พิมพ์ ผูก ตามด้วยรหัสประจำตัว แล้วพิมพ์ งานของฉัน เพื่อดูสถานะงานแบบส่วนตัว', { size: 'sm', color: '#0369A1', weight: 'bold' })],
    foot: room ? grid([['งานวันนี้', 'งานวันนี้', 1], ['งานทั้งหมด', 'งาน']], [['ใกล้ส่ง', 'ใกล้ส่ง'], ['ตารางส่ง 7 วัน', 'ตารางส่ง']], [['งานค้าง', 'งานค้าง'], ['เลยกำหนด', 'เลยกำหนด']], [['ทวงทั้งหมด', 'ทวง', 1], ['สรุปห้อง', 'สรุป']], [['เช็กงานของฉัน', 'เช็ก'], ['ขอลิงก์ส่งงาน', 'ส่ง']]) : [btn('เปิดเว็บน้องคำแสด', cfg.base, 1)] })), HELP);
  const cardHelpS = room => { const l = roomCmds(room).filter(k => CMD_LABEL[k] && k !== 'menu'), rows = []; for (let i = 0; i < l.length; i += 2) rows.push(l.slice(i, i + 2).map((k, j) => [CMD_LABEL[k][0], CMD_LABEL[k][1], !i && !j ? 1 : 0]));
    return fbk(flex('เมนูนักเรียน', bubble({ img: 'list', tagText: 'เมนู', tagColor: '#0EA5E9', title: `เมนูห้อง ${room.name}`, lines: [Tx('คำสั่งที่นักเรียนใช้ได้ในกลุ่มนี้ แตะปุ่มได้เลย', { size: 'sm', color: '#4A5D76' }), Tx('พิมพ์ซ้ำ ๆ น้องคำแสดจะไม่ตอบนะ จะได้ไม่รบกวนเพื่อน', { size: 'xs', color: '#9A5300' })], foot: rows.length ? grid(...rows) : [btn('เปิดหน้าส่งงาน', roomUrl(room), 1)] })), 'คำสั่งที่ใช้ได้: ' + l.map(k => CMD_LABEL[k][1]).join(', ')); };
  const cardEmpty = (room, title = 'ตอนนี้ยังไม่มีงาน', text = 'ครูสั่งงานเมื่อไร น้องคำแสดจะประกาศในกลุ่มให้ทันที') => fbk(flex(title, bubble({ img: 'done', tagText: 'ว่างจ้า', tagColor: '#11743A', title, lines: [Tx(text, { size: 'sm', color: '#4A5D76' })], foot: grid([['งานทั้งหมด', 'งาน'], ['เมนู', 'เมนู']]) })), `${title}\n${text}`);
  const cardNotFound = (room, n) => fbk(flex(`ไม่พบงานหมายเลข ${n}`, bubble({ img: 'list', tagText: 'ไม่พบงาน', tagColor: '#5D7290', title: `ไม่พบงานหมายเลข ${n}`, lines: [Tx('ลองดูหมายเลขงานจากรายการทั้งหมดอีกครั้งนะ', { size: 'sm', color: '#4A5D76' })], foot: [btn('ดูงานทั้งหมด', 'งาน', 1)] })), `ไม่พบงานหมายเลข ${n} ในห้องนี้ พิมพ์ งาน เพื่อดูรายการ`);
  const cardHello = () => fbk(flex('สวัสดี น้องคำแสดมาช่วยตามงานแล้ว', bubble({ img: 'new', tagText: 'สวัสดี', tagColor: '#E0202E', title: 'น้องคำแสดมาช่วยตามงานแล้ว!', lines: [Tx('คุณครูพิมพ์ ผูกห้อง ตามด้วยรหัส 6 ตัวจากหน้าตั้งค่าของห้องในเว็บ เช่น ผูกห้อง ABC234', { size: 'sm', color: '#4A5D76' })], foot: [btn('เปิดเว็บน้องคำแสด', cfg.base + '/app', 1)] })), 'สวัสดี น้องคำแสดมาช่วยตามงานแล้ว\nคุณครูกรุณาพิมพ์ ผูกห้อง ตามด้วยรหัสจากหน้าเว็บ เช่น ผูกห้อง ABC234');
  // งานของนักเรียนคนหนึ่ง (บอกแค่สถานะ ไม่บอกคะแนน)
  const mine = st => all(`SELECT a.*,CASE WHEN b.status='draft' THEN NULL ELSE b.status END status FROM assignments a LEFT JOIN subs b ON b.assignment_id=a.id AND b.student_id=? WHERE a.room_id=? AND (a.assign_all<>0 OR EXISTS(SELECT 1 FROM assignees x WHERE x.assignment_id=a.id AND x.student_id=?)) ORDER BY a.due`, st.id, st.room_id, st.id);
  const SL = { todo: ['ยังไม่ส่ง', '#C8161D'], redo: ['ครูให้แก้', '#9A5300'], sent: ['กำลังตรวจ', '#0369A1'], graded: ['ตรวจแล้ว', '#11743A'] };
  const cardStudent = (room, st) => { const l = mine(st), pend = l.filter(a => !a.status || a.status === 'redo'), n = l.length - pend.length;
    const line_ = a => { const [t, c] = SL[a.status || 'todo']; return { type: 'box', layout: 'vertical', backgroundColor: '#F4F8FC', cornerRadius: '10px', paddingAll: '10px', contents: [{ type: 'box', layout: 'horizontal', contents: [Tx(`#${a.id} ${a.title}`, { size: 'sm', weight: 'bold', flex: 4 }), Tx(t, { size: 'xs', weight: 'bold', color: c, align: 'end', flex: 2 })] }, Tx(`กำหนดส่ง ${th(a.due)} · ${when(a)}`, { size: 'xxs', color: '#5D7290' })] }; };
    return fbk(flex(`เลขที่ ${st.no} ${st.name}: ค้าง ${pend.length} งาน`, bubble({ img: pend.length ? 'remind' : 'done', tagText: `เลขที่ ${st.no}`, tagColor: pend.length ? '#E0202E' : '#11743A', title: st.name,
      lines: [Tx(pend.length ? `ยังไม่ส่ง ${pend.length} งาน · ส่งแล้ว ${n}/${l.length}` : l.length ? `ส่งครบทุกงานแล้ว ${n}/${l.length} เก่งมาก!` : 'ยังไม่มีงานที่ได้รับมอบหมาย', { size: 'sm', weight: 'bold', color: pend.length ? '#C8161D' : '#11743A' }), ...pend.slice(0, 8).map(line_)], pct: l.length ? n / l.length * 100 : null,
      foot: [btn(pend.length ? 'ส่งงานเลย' : 'เปิดหน้าส่งงาน', roomUrl(room, pend[0]), 1)] })), `เลขที่ ${st.no} ${st.name}\n` + (pend.length ? pend.map(a => `#${a.id} ${a.title} (${when(a)})`).join('\n') : 'ส่งครบแล้ว') + `\n\nส่งงานที่\n${roomUrl(room)}`); };
  const cardAsk = (look = true) => look ? fbk(flex('เช็กงานของฉัน', bubble({ img: 'list', tagText: 'เช็กงานของฉัน', tagColor: '#0EA5E9', title: 'อยากรู้ว่าค้างงานอะไร?', lines: [Tx('พิมพ์ เช็ก ตามด้วยอย่างใดอย่างหนึ่ง', { size: 'sm', color: '#4A5D76' }), row('เลขที่', 'เช็ก 12'), row('รหัส', 'เช็ก 20251'), row('ชื่อ', 'เช็ก ภูผา')], foot: grid([['งานทั้งหมด', 'งาน'], ['เมนู', 'เมนู']]) })), 'พิมพ์ เช็ก ตามด้วยเลขที่ รหัสประจำตัว หรือชื่อ เช่น เช็ก 12')
    : fbk(flex('เช็กงานของฉัน', bubble({ img: 'list', tagText: 'เช็กงานของฉัน', tagColor: '#0EA5E9', title: 'ผูก LINE กับรหัสของเธอก่อนนะ', lines: [Tx('พิมพ์ ผูกฉัน ตามด้วยรหัสประจำตัวครั้งเดียว แล้วพิมพ์ เช็ก ได้ทุกครั้ง', { size: 'sm', color: '#4A5D76' }), row('ตัวอย่าง', 'ผูกฉัน 20251'), Tx('หรือเปิดหน้าส่งงานแล้วใส่รหัส จะเห็นงานทุกวิชา', { size: 'xs', color: '#5D7290' })], foot: [btn('เปิดหน้าส่งงาน', cfg.base + '/s', 1)] })), 'พิมพ์ ผูกฉัน ตามด้วยรหัสประจำตัว แล้วพิมพ์ เช็ก เพื่อดูงานของเธอ');
  const cardPick = (q, l) => fbk(flex(`พบ ${l.length} คนที่ชื่อมีคำว่า ${q}`, bubble({ img: 'list', tagText: 'เลือกคน', tagColor: '#0EA5E9', title: `พบ ${l.length} คน เลือกให้หน่อยนะ`, foot: l.slice(0, 6).map(st => btn(`${st.no}. ${st.name}`.slice(0, 20), `เช็ก ${st.no}`)) })), `พบหลายคน พิมพ์ เช็ก ตามด้วยเลขที่:\n` + l.map(st => `${st.no}. ${st.name}`).join('\n'));
  const cardSummary = room => { const as = all('SELECT * FROM assignments WHERE room_id=?', room.id); let tot = 0, got = 0, late = 0; for (const a of as) { const p = prog(a); tot += p.n; got += p.n - p.m; if (now() > a.due && p.m) late++; }
    const open_ = as.filter(a => now() <= a.due).length, n = one('SELECT count(*) n FROM students WHERE room_id=?', room.id).n;
    return fbk(flex(`สรุปห้อง ${room.name}`, bubble({ img: 'list', tagText: 'สรุปห้อง', tagColor: '#0EA5E9', title: `ห้อง ${room.name}`, chips: [chip('นักเรียน', `${n} คน`), chip('งานทั้งหมด', `${as.length} งาน`)], lines: [{ type: 'box', layout: 'horizontal', spacing: 'sm', contents: [chip('เปิดรับอยู่', `${open_} งาน`), chip('เลยกำหนดค้าง', `${late} งาน`, late ? '#C8161D' : '#11743A')] }, Tx(`ส่งงานแล้วรวม ${tot ? Math.round(got / tot * 100) : 0}% (${got}/${tot} ชิ้น)`, { size: 'sm', weight: 'bold' })], pct: tot ? got / tot * 100 : 0, foot: grid([['งานค้าง', 'งานค้าง', 1], ['ใกล้ส่ง', 'ใกล้ส่ง']]) })), `สรุปห้อง ${room.name}: งาน ${as.length} · ส่งแล้ว ${got}/${tot} · เลยกำหนดค้าง ${late}`); };
  const findSt = (room, q, kind) => { q = q.trim().replace(/^#/, ''); const S = all('SELECT * FROM students WHERE room_id=? ORDER BY no', room.id);
    if (kind !== 'name' && /^\d+$/.test(q)) { const byNo = S.find(s => s.no === Number(q)), byCode = S.find(s => (s.code || '').toLowerCase() === q.toLowerCase()); return kind === 'code' ? [byCode].filter(Boolean) : kind === 'no' ? [byNo].filter(Boolean) : [q.length <= 3 ? byNo || byCode : byCode || byNo].filter(Boolean); }
    const c = S.find(s => s.code && s.code.toLowerCase() === q.toLowerCase()); if (c) return [c];
    const k = q.replace(/\s/g, ''); return k.length < 2 ? [] : S.filter(s => s.name.replace(/\s/g, '').includes(k)); };
  const cardSent = (room, groups, fb) => fbk(flex(fb, bubble({ img: 'new', tagText: 'อัปเดตการส่งงาน', tagColor: '#11743A', title: 'มีเพื่อนส่งงานแล้ว!', lines: groups.slice(0, 6).map(v => ({ type: 'box', layout: 'vertical', backgroundColor: '#E3F8EC', cornerRadius: '10px', paddingAll: '10px', contents: [Tx(`#${v.a.id} ${v.a.title}`, { size: 'sm', weight: 'bold' }), Tx(`เลขที่ ${v.no.join(', ')} ส่งแล้ว`, { size: 'xs', color: '#0D6D37' }), Tx(`ยังเหลือ ${missing(v.a).length} คน`, { size: 'xxs', color: '#5D7290' })] })), foot: grid([['ส่งงานบ้าง', roomUrl(room), 1], ['ใครยังไม่ส่ง', 'งานค้าง']]) })), fb);
  const cardDone = (room, a) => fbk(flex(`ส่งครบทุกคนแล้ว: ${a.title}`, bubble({ img: 'done', tagText: 'ส่งครบแล้ว', tagColor: '#11743A', title: `${a.title}`, lines: [Tx(`ห้อง ${room.name} ส่งครบทุกคนแล้ว เก่งมาก! น้องคำแสดภูมิใจในทุกคนเลย`, { size: 'md', weight: 'bold', color: '#11743A' })], pct: 100, foot: grid([['ดูงานอื่น', 'งาน', 1], ['เมนู', 'เมนู']]) })), `ห้อง ${room.name} ส่ง ${a.title} ครบทุกคนแล้ว เก่งมาก!`);
  const DAY = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const cardWeek = (room, l) => { const g = new Map(); for (const a of l) { const d = a.due.slice(0, 10); if (!g.has(d)) g.set(d, []); g.get(d).push(a); }
    const lab = d => d === today() ? 'วันนี้' : d === addDay(today(), 1) ? 'พรุ่งนี้' : `${DAY[new Date(d + 'T00:00:00Z').getUTCDay()]} ${Number(d.slice(8))}`;
    return fbk(flex(`ตารางส่งงาน 7 วัน ห้อง ${room.name}`, bubble({ img: 'list', tagText: 'ตารางส่ง 7 วัน', tagColor: '#0EA5E9', title: `ตารางส่งงาน ห้อง ${room.name}`, lines: l.length ? [...g].slice(0, 7).map(([d, as]) => ({ type: 'box', layout: 'horizontal', spacing: 'md', backgroundColor: d === today() ? '#FFE8EA' : '#F4F8FC', cornerRadius: '10px', paddingAll: '10px', contents: [Tx(lab(d), { size: 'sm', weight: 'bold', color: d === today() ? '#C8161D' : '#0369A1', flex: 2 }), { type: 'box', layout: 'vertical', flex: 5, contents: as.map(a => Tx(`#${a.id} ${a.title} · ${a.due.slice(11, 16)} น.`, { size: 'xs' })) }] })) : [Tx('7 วันข้างหน้ายังไม่มีงานต้องส่ง', { size: 'sm', color: '#4A5D76' })], foot: grid([['งานทั้งหมด', 'งาน', 1], ['งานค้าง', 'งานค้าง']]) })),
      'ตารางส่งงาน 7 วัน\n' + ([...g].map(([d, as]) => `${lab(d)}: ` + as.map(a => `#${a.id} ${a.title}`).join(', ')).join('\n') || 'ยังไม่มีงานต้องส่ง')); };
  const remindAll = room => all('SELECT * FROM assignments WHERE room_id=? ORDER BY due', room.id).filter(a => missing(a).length && (a.late_ok || now() <= a.due)).slice(0, 10);
  const cardRemindAll = (room, l) => l.length === 1 ? cardRemind(room, l[0], missing(l[0]), remindText(room, l[0])) : fbk(flex(`ทวงงาน ${l.length} งาน ห้อง ${room.name}`, { type: 'carousel', contents: l.map(a => cardRemind(room, a).contents) }), l.map(a => remindText(room, a)).join('\n\n').slice(0, 4800));
  // คำสั่ง LINE: ครูใช้ได้ทุกคำสั่ง นักเรียนใช้ได้เฉพาะที่ครูอนุญาต (กันการกดเล่นจนรบกวนกลุ่ม)
  const CMDS = ['menu', 'list', 'today', 'soon', 'week', 'late', 'detail', 'link', 'mine', 'bind', 'missing', 'remind', 'summary', 'lookup'], CMD_DEF = ['menu', 'list', 'soon', 'week', 'link', 'mine', 'bind'];
  const CMD_LABEL = { menu: ['เมนู', 'เมนู'], list: ['งานทั้งหมด', 'งาน'], today: ['งานวันนี้', 'งานวันนี้'], soon: ['ใกล้ส่ง', 'ใกล้ส่ง'], week: ['ตารางส่ง', 'ตารางส่ง'], late: ['เลยกำหนด', 'เลยกำหนด'], link: ['ส่งงาน', 'ส่ง'], mine: ['เช็กงานของฉัน', 'เช็ก'], missing: ['งานค้าง', 'งานค้าง'], remind: ['ทวงทั้งหมด', 'ทวง'], summary: ['สรุปห้อง', 'สรุป'] };
  const roomCmds = r => { try { const l = JSON.parse(r?.bot_cmds || 'null'); return Array.isArray(l) ? l.filter(x => CMDS.includes(x)) : CMD_DEF; } catch { return CMD_DEF; } };
  const cmdOf = t => /^ผูกห้อง /i.test(t) || /^ครู [a-z0-9]{6}$/i.test(t) ? 'admin' : /^(เมนู|วิธีใช้|ช่วยเหลือ|help|คำสั่ง)$/i.test(t) ? 'menu' : /^(งาน|งานทั้งหมด|เช็[กค]งาน|ดูงาน)$/.test(t) ? 'list' : /^(งานวันนี้|วันนี้|งานใหม่)$/.test(t) ? 'today'
    : /^(ใกล้ส่ง|ใกล้กำหนด|งานใกล้ส่ง|ส่งพรุ่งนี้)$/.test(t) ? 'soon' : /^(เลยกำหนด|งานเลยกำหนด|เกินกำหนด)$/.test(t) ? 'late' : /^(งาน|ส่ง|ส่งงาน) ?#?\d{1,9}$/.test(t) ? 'detail' : /^(งานค้าง|คนค้าง|ใครค้าง|ใครไม่ส่ง|ใครยังไม่ส่ง)$/.test(t) ? 'missing'
    : /^(ทวง|ทวงงาน|ทวงทั้งหมด|ทวงเลย)( ?#?\d{1,9})?$/.test(t) ? 'remind' : /^(ตารางส่ง|ตาราง|ตารางงาน|สัปดาห์นี้)$/.test(t) ? 'week' : /^ผูก(ฉัน)? ?\S{1,30}$/.test(t) ? 'bind' : /^(สรุป|ภาพรวม|สรุปห้อง)$/.test(t) ? 'summary'
    : /^(ส่ง|ส่งงาน|ลิง[กค]์|ลิง[กค]์ส่งงาน)$/.test(t) ? 'link' : /^(เช็[กค]|เช็[กค]งานของฉัน|งานของฉัน|ของฉัน|ตรวจสอบ)$/.test(t) ? 'mine' : /^(เช็[กค]|ค้น|หา|ตรวจสอบ|งานของ|เลขที่|รหัส|ชื่อ) ?.{1,60}$/.test(t) || /^\d{1,12}$/.test(t) ? 'lookup' : null;
  const spam = new Map(); // กันกดรัว: คนละไม่เกิน 4 คำสั่งต่อ 10 นาที และคำสั่งเดิมในกลุ่มเดียวกันซ้ำภายใน 90 วินาทีจะไม่ตอบ
  const spamOk = (group, uid, t) => { const n = ms(), k1 = 'u' + group + uid, k2 = 'c' + group + t, a = (spam.get(k1) || []).filter(x => n - x < 6e5); if (a.length >= 4 || (spam.get(k2) || 0) > n - 9e4) return false; a.push(n); spam.set(k1, a); spam.set(k2, n); if (spam.size > 5000) spam.clear(); return true; };
  const QRfor = (room, isT) => (isT ? Object.keys(CMD_LABEL) : roomCmds(room).filter(k => CMD_LABEL[k])).slice(0, 13).map(k => ({ type: 'action', action: { type: 'message', label: CMD_LABEL[k][0], text: CMD_LABEL[k][1] } }));
  const QR = [['เมนู', 'เมนู'], ['งานวันนี้', 'งานวันนี้'], ['งานค้าง', 'งานค้าง'], ['ใกล้ส่ง', 'ใกล้ส่ง'], ['ตารางส่ง', 'ตารางส่ง'], ['ทวงทั้งหมด', 'ทวง'], ['เช็กงานของฉัน', 'เช็ก'], ['ส่งงาน', 'ส่ง']].map(([l, t]) => ({ type: 'action', action: { type: 'message', label: l, text: t } }));

  const postText = (room, p) => `ประกาศจากครู ห้อง ${room.name}\n${p.body.slice(0, 3000)}\n\nดูในห้องเรียน\n${roomUrl(room)}`;
  const cardPost = (room, p, fb) => flex(`ประกาศ: ${p.body}`, bubble({ img: 'list', tagText: 'ประกาศ', tagColor: '#E0202E', title: `ห้อง ${room.name}`, lines: [Tx(p.body.slice(0, 600), { size: 'sm', color: '#0B2545', maxLines: 12 }), ...(one('SELECT count(*) n FROM materials WHERE post_id=?', p.id).n ? [Tx(`มีไฟล์แนบ ${one('SELECT count(*) n FROM materials WHERE post_id=?', p.id).n} รายการ`, { size: 'xs', color: '#0369A1', weight: 'bold' })] : [])], foot: [btn('เปิดห้องเรียน', roomUrl(room), 1)] }), fb);
  const queuePost = (room, p) => run(`INSERT INTO outbox(room_id,post_id,kind,at,push_at,rkey) VALUES(?,?,'post',?,?,?)`, room.id, p.id, now(), room.mode === 'push' ? now() : null, crypto.randomUUID());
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
    if (o.kind === 'post') { const p = one('SELECT * FROM posts WHERE id=?', o.post_id); if (!p) return null; const text = postText(room, p); return { room, a: null, text, card: cardPost(room, p, text) }; }
    if (o.kind === 'new') return { room, a, text: newText(a, room), card: cardNew(room, a, newText(a, room)) };
    if (o.kind === 'sent') { const l = all(`SELECT a.id,a.title,s.no FROM subs b JOIN students s ON s.id=b.student_id JOIN assignments a ON a.id=b.assignment_id WHERE a.room_id=? AND b.status NOT IN ('redo','draft') AND b.at>? ORDER BY a.id,s.no`, room.id, room.digest_at || o.at.slice(0, 10)); if (!l.length || !room.notify_sent) return null; const g = new Map(); for (const x of l) { if (!g.has(x.id)) g.set(x.id, { a: one('SELECT * FROM assignments WHERE id=?', x.id), no: [] }); g.get(x.id).no.push(x.no); } const text = 'อัปเดตการส่งงาน\n' + [...g.values()].map(v => `#${v.a.id} ${v.a.title}: เลขที่ ${v.no.join(', ')} ส่งแล้ว`).join('\n'); return { room, a, text, card: cardSent(room, [...g.values()], text) }; }
    if (o.kind === 'done') return room.notify_done && !missing(a).length && targets(a) ? { room, a, text: `ห้อง ${room.name} ส่ง ${a.title} ครบทุกคนแล้ว เก่งมาก!`, card: cardDone(room, a) } : null;
    const m = missing(a); return m.length ? { room, a, m, text: remindText(room, a, m), card: cardRemind(room, a, m, remindText(room, a, m)) } : null;
  };
  const sent = (o, via) => {
    if (o.kind === 'sent') run('UPDATE rooms SET digest_at=? WHERE id=?', now(), o.room_id);
    run(`UPDATE outbox SET state='sent',via=?,sent_at=?,err=NULL WHERE id=?`, via, now(), o.id);
    if (o.kind === 'remind') run(`UPDATE outbox SET state='skip' WHERE assignment_id=? AND kind='remind' AND state='wait' AND at<=?`, o.assignment_id, now());
  };
  // ข้อความที่ถึงเวลาแล้ว ฝากไปกับ reply (ไม่กินโควตา push)
  const takeDue = room => {
    const out = [], seen = new Set();
    for (const o of all(`SELECT * FROM outbox WHERE room_id=? AND state='wait' AND dm=0 AND at<=? ORDER BY kind,at DESC`, room.id, now())) {
      const c = compose(o), k = o.kind + (o.assignment_id ?? 'p' + o.post_id);
      if (!c || seen.has(k)) { run(`UPDATE outbox SET state='skip' WHERE id=?`, o.id); continue; }
      if (out.length === 3) break;
      seen.add(k); run(`UPDATE outbox SET state='busy' WHERE id=?`, o.id); out.push({ o, m: c.card || msg(c.text) });
    }
    return out;
  };
  let jobT = 0;
  const jobs = async () => { if (Date.now() - jobT < 55e3) return; jobT = Date.now();
    // เตือนนักเรียนก่อนครบกำหนด 1 วัน (เฉพาะคนที่ยังไม่ส่งและเปิดแจ้งเตือนไว้ ไม่ใช้โควตา LINE)
    for (const a of all('SELECT * FROM assignments WHERE due>? AND due<=? AND created<=?', now(), now(864e5), now(-2 * 36e5))) {
      const ids = asgSt(a).filter(id => !one(`SELECT 1 FROM subs WHERE assignment_id=? AND student_id=? AND status IN ('sent','graded')`, a.id, id) && !one('SELECT 1 FROM reminded WHERE assignment_id=? AND student_id=?', a.id, id) && one('SELECT 1 FROM pushsubs WHERE student_id=?', id));
      if (!ids.length) continue; for (const id of ids) run('INSERT OR IGNORE INTO reminded VALUES(?,?)', a.id, id);
      const r = one('SELECT name,subject FROM rooms WHERE id=?', a.room_id); pushTo({ students: ids }, { title: '⏰ ใกล้ครบกำหนดส่งแล้ว', body: `“${clip(a.title, 60)}” · ${r.subject || r.name} · ส่ง ${th(a.due)}`, tag: 'due' + a.id, url: '/s', urgent: true }); }
    // สำรองฐานข้อมูลวันละครั้งหลังตี 2 เวลาไทย เก็บย้อนหลังตาม BACKUP_KEEP_DAYS (ค่าเริ่มต้น 14 วัน)
    const bk = JSON.parse(kvGet('backup') || 'null'), h = new Date(Date.now() + 7 * 36e5).getUTCHours();
    if (cfg.backupKeep > 0 && h >= 2 && bk?.day !== today() && !(bk && !bk.ok && bk.ts > Date.now() - 36e5)) await backup().catch(() => {}); };
  let ticking = false;
  const tick = async () => {
    if (ticking) return; ticking = true;
    try {
      run('DELETE FROM events WHERE at<?', ms() - 3 * 864e5); run('DELETE FROM pending WHERE at<?', ms() - 36e5); run('DELETE FROM sessions WHERE exp<?', ms()); run('DELETE FROM qr WHERE exp<?', ms()); run('DELETE FROM moods WHERE date<?', addDay(today(), -90)); run('DELETE FROM chat WHERE at<?', now(-30 * 864e5)); run('DELETE FROM mutes WHERE until<?', ms()); run('DELETE FROM praises WHERE at<?', now(-365 * 864e5)); run('DELETE FROM kudos WHERE at<?', now(-365 * 864e5)); run('DELETE FROM helps WHERE closed_at<?', now(-180 * 864e5)); run('DELETE FROM plants WHERE date<?', addDay(today(), -365)); run('DELETE FROM pgoals WHERE at<?', now(-365 * 864e5)); run('DELETE FROM previews WHERE at<?', ms() - 30 * 864e5); rm(all('SELECT disk FROM materials WHERE assignment_id IS NULL AND post_id IS NULL AND draft_id IS NULL AND at<? AND disk IS NOT NULL', ms() - 864e5)); run('DELETE FROM materials WHERE assignment_id IS NULL AND post_id IS NULL AND draft_id IS NULL AND at<?', ms() - 864e5);
      try { await jobs(); } catch (e) { console.error('งานเบื้องหลัง:', e.message); }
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
        try { try { await line(cfg.api + url, { to, messages: [o.dm ? msg(text) : c.card || msg(text)] }, { 'x-line-retry-key': o.rkey }); } catch (e) { if (e.status !== 400 || !c.card) throw e; console.error('การ์ดไม่ผ่าน ส่งเป็นข้อความแทน:', e.message); await line(cfg.api + url, { to, messages: [msg(text)] }); } sent(o, o.dm ? 'dm' : 'push'); }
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
    if (a.room_id !== st.room_id || (a.assign_all === 0 && !one('SELECT 1 FROM assignees WHERE assignment_id=? AND student_id=?', a.id, st.id))) bad('ไม่พบงานนี้', 404);
    const b = one('SELECT * FROM subs WHERE assignment_id=? AND student_id=?', a.id, st.id);
    if (b?.status === 'graded') bad('ครูตรวจงานนี้แล้ว ถ้าต้องการแก้ให้แจ้งครู');
    if (!a.late_ok && now() > a.due) bad('งานนี้ปิดรับแล้ว');
    if (!active(one('SELECT t.* FROM teachers t JOIN rooms r ON r.teacher_id=t.id WHERE r.id=?', a.room_id))) bad('ห้องนี้ปิดใช้งานชั่วคราว แจ้งครูได้เลย');
    return b;
  };
  const notify = a => { const room = one('SELECT * FROM rooms WHERE id=?', a.room_id); if (!room?.group_id) return;
    if (room.notify_sent && !one(`SELECT 1 FROM outbox WHERE room_id=? AND kind='sent' AND state IN('wait','busy')`, room.id)) run(`INSERT INTO outbox(room_id,assignment_id,kind,at,push_at,rkey) VALUES(?,?,'sent',?,NULL,?)`, room.id, a.id, now(), crypto.randomUUID());
    if (room.notify_done && !missing(a).length && !one(`SELECT 1 FROM outbox WHERE assignment_id=? AND kind='done'`, a.id)) queue(room, a, 'done', now()); };
  // ---------- เกม: EXP ไข่ ตัวละคร ป้าย ----------
  const XP = { sub: 10, ontime: 5, early: 5, mood: 2 }, EGG = 40;
  const CHARS = [['c1', 1], ['c2', 1], ['c3', 1], ['c4', 1], ['c5', 2], ['c6', 2], ['c7', 2], ['c8', 3], ['c9', 3], ['c10', 3], ['c11', 4], ['c12', 4]], WEIGHT = { 1: 12, 2: 10, 3: 5.5, 4: 2.75 };
  const gameOn = roomId => !!one('SELECT game_on FROM rooms WHERE id=?', roomId)?.game_on;
  const award = (stId, kind, ref, amount, note) => run('INSERT OR IGNORE INTO xp(student_id,kind,amount,ref,note,at) VALUES(?,?,?,?,?,?)', stId, kind, amount, String(ref), note || null, now());
  const earnSub = (st, a) => { if (!gameOn(st.room_id)) return; award(st.id, 'sub', a.id, XP.sub); if (now() <= a.due) award(st.id, 'ontime', a.id, XP.ontime); if (now() <= new Date(Date.parse(a.due + 'Z') - 864e5).toISOString().slice(0, 19)) award(st.id, 'early', a.id, XP.early); boostSub(st, a); };
  const unearn = (stId, aid) => run(`DELETE FROM xp WHERE student_id=? AND ref=? AND kind IN ('sub','ontime','early','gold','lucky')`, stId, String(aid));
  const levelOf = x => Math.floor((Math.sqrt(1 + 8 * Math.max(0, x) / 25) - 1) / 2) + 1, lvXp = l => 25 * (l - 1) * l / 2;
  const purse = stId => { const r = one(`SELECT coalesce(sum(CASE WHEN amount>0 THEN amount END),0) earned, coalesce(-sum(CASE WHEN amount<0 THEN amount END),0) spent FROM xp WHERE student_id=?`, stId); return { earned: r.earned, spent: r.spent, have: r.earned - r.spent }; };
  const badgesOf = (st) => { const subs = all(`SELECT a.due,b.at,b.status FROM subs b JOIN assignments a ON a.id=b.assignment_id WHERE b.student_id=? AND b.status NOT IN ('redo','draft') ORDER BY a.due`, st.id), k = all('SELECT kind,count(*) n FROM xp WHERE student_id=? GROUP BY kind', st.id), n = x => k.find(y => y.kind === x)?.n || 0;
    const pend = mine(st).filter(a => !a.status || a.status === 'redo').length, total = mine(st).length, pets = all('SELECT DISTINCT code FROM pets WHERE student_id=?', st.id).map(p => p.code);
    let run_ = 0, best = 0; for (const a of all(`SELECT a.id,a.due,(SELECT 1 FROM xp WHERE student_id=? AND kind='ontime' AND ref=CAST(a.id AS TEXT)) ok FROM assignments a WHERE a.room_id=? AND (a.assign_all<>0 OR EXISTS(SELECT 1 FROM assignees x WHERE x.assignment_id=a.id AND x.student_id=?)) AND a.due<=? ORDER BY a.due`, st.id, st.room_id, st.id, now())) { run_ = a.ok ? run_ + 1 : 0; best = Math.max(best, run_); }
    return [['first', subs.length >= 1], ['five', subs.length >= 5], ['ten', subs.length >= 10], ['early', n('early') >= 1], ['streak3', best >= 3], ['allin', total >= 3 && !pend], ['mood7', n('mood') >= 7], ['collector', pets.length >= 5], ['legend', pets.includes('c12')], ['star', n('bonus') >= 1]].filter(b => b[1]).map(b => b[0]); };
  // แนบงาน = ร่าง (ครูยังไม่เห็น) จนกว่านักเรียนกด “ส่งงาน” แบบ Google Classroom ถ้าส่งแล้วต้อง “ยกเลิกการส่ง” ก่อนจึงแก้ได้
  const EDIT = ['draft', 'redo'], SENT_MSG = 'ส่งงานนี้แล้ว ถ้าจะแก้หรือแนบใหม่ กด “ยกเลิกการส่ง” ก่อน';
  const touch = (st, a, text, replace) => {
    const b = openSub(st, a); if (b && !EDIT.includes(b.status)) bad(SENT_MSG, 409);
    if (!b) return Number(run(`INSERT INTO subs(assignment_id,student_id,text,status) VALUES(?,?,?,'draft')`, a.id, st.id, text || '').lastInsertRowid);
    run(`UPDATE subs SET status='draft',text=? WHERE id=?`, replace ? text || '' : text ? (b.text ? b.text + '\n' + text : text).slice(0, 10000) : b.text, b.id); return b.id;
  };
  const hasWork = b => !!(b.text || b.links || one('SELECT 1 FROM files WHERE sub_id=?', b.id));
  // ---------- แจ้งครูแบบเรียลไทม์ (หน้าเว็บครูอัปเดตเองเมื่อนักเรียนส่ง ยกเลิกการส่ง หรือครูตรวจจากอีกเครื่อง) ----------
  const tl = new Map();
  const tpub = (roomId, ev) => { const line = `data: ${JSON.stringify({ room: roomId, ...ev })}\n\n`; for (const tid of all('SELECT teacher_id FROM roomt WHERE room_id=?', roomId).map(x => x.teacher_id)) { const set = tl.get(tid); if (set) for (const res of set) { try { res.write(line); } catch {} } } };
  const subEv = (st, a, kind) => queueMicrotask(() => { try { tpub(a.room_id, { t: 'sub', kind, a: a.id, s: st.id, no: st.no, name: st.name, title: a.title }); } catch (e) { console.error(e.message); } });
  // ---------- Web Push (RFC 8291 aes128gcm + VAPID RFC 8292) ใช้ crypto ของ Node ไม่ต้องลงแพ็กเกจเพิ่ม ----------
  const kvGet = k => one('SELECT v FROM kv WHERE k=?', k)?.v, kvSet = (k, v) => run('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v);
  const vapid = (() => { let v = kvGet('vapid'); if (!v) { const e = crypto.createECDH('prime256v1'); e.generateKeys(); const d = e.getPrivateKey(); v = JSON.stringify({ pub: e.getPublicKey().toString('base64url'), priv: Buffer.concat([Buffer.alloc(32 - d.length), d]).toString('base64url') }); kvSet('vapid', v); }
    const o = JSON.parse(v), pub = Buffer.from(o.pub, 'base64url'); return { pub: o.pub, key: crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: o.priv, x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' }) }; })();
  const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/;
  const hk = (salt, ikm, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, len));
  const pushEnc = (sub, text) => { const ua = Buffer.from(sub.p256dh, 'base64url'), auth = Buffer.from(sub.auth, 'base64url'), e = crypto.createECDH('prime256v1'); e.generateKeys(); const asPub = e.getPublicKey(), salt = crypto.randomBytes(16);
    const ikm = hk(auth, e.computeSecret(ua), Buffer.concat([Buffer.from('WebPush: info\0'), ua, asPub]), 32), cek = hk(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), nonce = hk(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
    const c = crypto.createCipheriv('aes-128-gcm', cek, nonce), body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text, 'utf8'), Buffer.from([2])])), c.final(), c.getAuthTag()]), rs = Buffer.alloc(4); rs.writeUInt32BE(4096); return Buffer.concat([salt, rs, Buffer.from([65]), asPub, body]); };
  const vapidAuth = ep => { const j = o => Buffer.from(JSON.stringify(o)).toString('base64url'), h = j({ typ: 'JWT', alg: 'ES256' }), p = j({ aud: new URL(ep).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: cfg.pushSub || (cfg.base.startsWith('https://') ? cfg.base : 'mailto:admin@khamsaed.app') });
    return `vapid t=${h}.${p}.${crypto.sign('sha256', Buffer.from(h + '.' + p), { key: vapid.key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}, k=${vapid.pub}`; };
  const pushOne = async (s, msg) => { try {
      const r = await fetch(s.endpoint, { method: 'POST', signal: AbortSignal.timeout(15000), headers: { authorization: vapidAuth(s.endpoint), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(msg.ttl || 86400), urgency: msg.urgent ? 'high' : 'normal' }, body: pushEnc(s, JSON.stringify(msg)) });
      if (r.status === 404 || r.status === 410) run('DELETE FROM pushsubs WHERE id=?', s.id); else if (!r.ok) { run('UPDATE pushsubs SET fails=fails+1 WHERE id=?', s.id); if (s.fails >= 9) run('DELETE FROM pushsubs WHERE id=?', s.id); } else if (s.fails) run('UPDATE pushsubs SET fails=0 WHERE id=?', s.id); return r.status;
    } catch { try { run('UPDATE pushsubs SET fails=fails+1 WHERE id=?', s.id); } catch {} return 0; } };
  const pushSend = async (where, msg) => { const ids = (where.students || []).map(Number).filter(Boolean), list = where.room ? all('SELECT p.* FROM pushsubs p JOIN roomt x ON x.teacher_id=p.teacher_id WHERE x.room_id=?', where.room) : where.teacher ? all('SELECT * FROM pushsubs WHERE teacher_id=?', where.teacher) : ids.length ? all(`SELECT * FROM pushsubs WHERE student_id IN (${ids.join(',')})`) : [];
    let n = 0; for (let i = 0; i < list.length; i += 20) n += (await Promise.all(list.slice(i, i + 20).map(x => pushOne(x, msg)))).filter(x => x >= 200 && x < 300).length; return n; };
  const pushTo = (where, msg) => { setImmediate(() => pushSend(where, { icon: '/icon-192.png', ...msg }).catch(e => console.error('ส่งแจ้งเตือนไม่สำเร็จ:', e.message))); };
  const clip = (t, n = 110) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  // ---------- หน้านักเรียนอัปเดตสด ----------
  const sl = new Map();
  const spub = (ids, ev) => { const line = `data: ${JSON.stringify(ev)}\n\n`; for (const id of ids) for (const res of sl.get(Number(id)) || []) { try { res.write(line); } catch {} } };
  const roomSt = rid => all('SELECT id FROM students WHERE room_id=?', rid).map(x => x.id);
  const asgSt = a => a.assign_all !== 0 ? roomSt(a.room_id) : all('SELECT student_id id FROM assignees WHERE assignment_id=?', a.id).map(x => x.id);
  // ---------- ประวัติการส่ง ----------
  const hist = (a, sid, kind, by, note) => run('INSERT INTO subhist(assignment_id,student_id,kind,at,by,note) VALUES(?,?,?,?,?,?)', a.id, sid, kind, now(), by || null, note == null ? null : String(note).slice(0, 200));
  // ---------- งานกลุ่ม: ทุกคนในกลุ่มใช้งานชิ้นเดียวกัน (เก็บที่ตัวแทนกลุ่ม แล้วสะท้อนสถานะไปทุกคน) ----------
  const groupIds = (a, sid) => { if (!a.gset_id) return [sid]; const g = one('SELECT group_id FROM gmembers WHERE set_id=? AND student_id=?', a.gset_id, sid); return g ? all('SELECT student_id FROM gmembers WHERE group_id=? ORDER BY student_id', g.group_id).map(x => x.student_id) : [sid]; };
  const grp = (s, a) => { const ids = groupIds(a, s.id), rep = ids[0] === s.id ? s : one('SELECT s.*,r.name room FROM students s JOIN rooms r ON r.id=s.room_id WHERE s.id=?', ids[0]); return { rep, ids }; };
  const mirror = (a, g) => { if (g.ids.length < 2) return; const b = one('SELECT * FROM subs WHERE assignment_id=? AND student_id=?', a.id, g.rep.id);
    for (const id of g.ids) { if (id === g.rep.id) continue;
      if (!b) run('DELETE FROM subs WHERE assignment_id=? AND student_id=? AND NOT EXISTS (SELECT 1 FROM files f WHERE f.sub_id=subs.id)', a.id, id);
      else run(`INSERT INTO subs(assignment_id,student_id,status,score,feedback,at,mark,rubric,text,links) VALUES(?,?,?,?,?,?,?,?,'','') ON CONFLICT(assignment_id,student_id) DO UPDATE SET status=excluded.status,score=excluded.score,feedback=excluded.feedback,at=excluded.at,mark=excluded.mark,rubric=excluded.rubric`, a.id, id, b.status, b.score, b.feedback, b.at, b.mark, b.rubric); } };
  const teamEv = (a, g, s0) => { if (g.ids.length > 1) spub(g.ids.filter(i => i !== s0.id), { t: 'sub', a: a.id, kind: 'group', by: s0.name }); };
  const studentOf = id => one('SELECT s.*,r.name room FROM students s JOIN rooms r ON r.id=s.room_id WHERE s.id=?', id);
  const usage = tid => one('SELECT coalesce(sum(f.size),0) n FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments x ON x.id=b.assignment_id JOIN rooms r ON r.id=x.room_id WHERE r.teacher_id=?', tid).n + one('SELECT coalesce(sum(size),0) n FROM materials WHERE teacher_id=?', tid).n;
  const saveDisk = async (stream, max) => {
    const disk = rnd(18), p = path.join(files, disk), out = fs.createWriteStream(p, { flags: 'wx' }); let size = 0;
    try { for await (const c of stream) { size += c.length; if (size > max) bad(`ไฟล์ใหญ่เกิน ${max / MB} MB`); if (!out.write(c)) await new Promise((r, j) => { out.once('drain', r); out.once('error', j); }); } await new Promise((r, j) => { out.once('error', j); out.end(r); }); if (!size) bad('ไฟล์ว่างเปล่า'); return { disk, size }; }
    catch (e) { out.destroy(); fs.rm(p, { force: true }, () => {}); throw e; }
  };
  // ---------- Google Drive ของครู (สิทธิ์ drive.file: เห็นเฉพาะไฟล์ที่แอปสร้าง) ----------
  const ekey = () => crypto.createHash('sha256').update('khamsaed-drive:' + cfg.gSecret).digest();
  const enc = v => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', ekey(), iv), d = Buffer.concat([c.update(v, 'utf8'), c.final()]); return [iv, c.getAuthTag(), d].map(b => b.toString('base64url')).join('.'); };
  const dec = v => { const [iv, tag, d] = v.split('.').map(x => Buffer.from(x, 'base64url')), c = crypto.createDecipheriv('aes-256-gcm', ekey(), iv); c.setAuthTag(tag); return Buffer.concat([c.update(d), c.final()]).toString('utf8'); };
  const driveOn = t => !!(cfg.gId && t?.g_refresh && t.g_ok);
  const gTokens = new Map();
  const gTok = async t => {
    const c = gTokens.get(t.id); if (c && c.exp > Date.now()) return c.tok;
    const r = await fetch(cfg.gToken, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: cfg.gId, client_secret: cfg.gSecret, refresh_token: dec(t.g_refresh), grant_type: 'refresh_token' }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { if (j.error === 'invalid_grant' || r.status === 400 || r.status === 401) { run('UPDATE teachers SET g_ok=0 WHERE id=?', t.id); gTokens.delete(t.id); } throw Object.assign(new Error('Google: ' + (j.error || r.status)), { drive: 1 }); }
    gTokens.set(t.id, { tok: j.access_token, exp: Date.now() + ((j.expires_in || 3600) - 120) * 1000 }); return j.access_token;
  };
  const gReq = async (t, url, o = {}) => { const r = await fetch(url, { ...o, signal: AbortSignal.timeout(o.long ? 120000 : 30000), headers: { authorization: 'Bearer ' + await gTok(t), ...(o.headers || {}) } }); if (!r.ok) throw Object.assign(new Error(`Drive ${r.status} ${(await r.text()).slice(0, 160)}`), { status: r.status, drive: 1 }); return r; };
  const FOLDER = 'application/vnd.google-apps.folder', clean = n => String(n).replace(/[\\/]/g, '-').slice(0, 100);
  const folder = async (t, k, name, parent) => {
    const f = one('SELECT fid FROM gfolders WHERE teacher_id=? AND k=?', t.id, k)?.fid; if (f) return f;
    const pid = parent ? await parent() : 'root';
    const j = await (await gReq(t, `${cfg.gApi}/drive/v3/files?fields=id`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: clean(name), mimeType: FOLDER, parents: [pid] }) })).json();
    run('INSERT OR REPLACE INTO gfolders VALUES(?,?,?)', t.id, k, j.id); return j.id;
  };
  const rootF = t => folder(t, 'root', 'น้องคำแสด');
  const roomF = (t, room) => folder(t, 'r' + room.id, room.name, () => rootF(t));
  const asgF = (t, room, a) => folder(t, 'a' + a.id, `#${a.id} ${a.title}`, () => roomF(t, room));
  const matF = t => folder(t, 'm', 'สื่อที่แนบในงาน', () => rootF(t));
  const readAll = async (stream, max) => { const a = []; let n = 0; for await (const c of stream) { n += c.length; if (n > max) bad(`ไฟล์ใหญ่เกิน ${max / MB} MB`); a.push(c); } if (!n) bad('ไฟล์ว่างเปล่า'); return Buffer.concat(a); };
  const gUpload = async (t, where, name, mime, buf, again = true) => {
    try {
      const init = await gReq(t, `${cfg.gApi}/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink`, { method: 'POST', headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': mime, 'x-upload-content-length': String(buf.length) }, body: JSON.stringify({ name: clean(name), parents: [await where()] }) });
      const r = await fetch(init.headers.get('location'), { method: 'PUT', signal: AbortSignal.timeout(180000), headers: { 'content-type': mime }, body: buf });
      if (!r.ok) throw Object.assign(new Error(`Drive upload ${r.status}`), { status: r.status, drive: 1 }); return await r.json();
    } catch (e) { if (again && e.status === 404) { run('DELETE FROM gfolders WHERE teacher_id=?', t.id); return gUpload(t, where, name, mime, buf, false); } throw e; }
  };
  // ชนิดไฟล์ที่เปิดดูในเบราว์เซอร์ได้เลย (รูป PDF วิดีโอ เสียง) ที่เหลือให้ดาวน์โหลด
  const INLINE = /^(image\/(jpeg|png|gif|webp)|application\/pdf|video\/(mp4|webm|quicktime|ogg)|audio\/(mpeg|mp4|aac|ogg|wav|x-m4a|webm))$/;
  const gSend = async (res, t, f, req) => {
    const range = INLINE.test(f.mime) && /^bytes=\d*-\d*$/.test(req?.headers.range || '') ? req.headers.range : null;
    let r; try { r = await gReq(t, `${cfg.gApi}/drive/v3/files/${encodeURIComponent(f.drive_id)}?alt=media`, { long: 1, ...(range && { headers: { range } }) }); } catch (e) { bad(e.status === 404 ? 'ไม่พบไฟล์ใน Google Drive ของครู ไฟล์อาจถูกลบหรือย้ายไปแล้ว' : 'เปิดไฟล์จาก Google Drive ไม่ได้ ลองใหม่อีกครั้ง', 404); }
    const inline = INLINE.test(f.mime), h = k => r.headers.get(k);
    res.writeHead(r.status === 206 ? 206 : 200, { 'content-type': inline ? f.mime : 'application/octet-stream', 'cache-control': 'private, max-age=3600', 'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`, ...(inline && { 'accept-ranges': 'bytes' }), ...(h('content-length') && { 'content-length': h('content-length') }), ...(h('content-range') && { 'content-range': h('content-range') }) });
    Readable.fromWeb(r.body).on('error', () => res.destroy()).pipe(res);
  };
  const roomFor = (st, a) => {
    openSub(st, a);
    const b = one('SELECT status FROM subs WHERE assignment_id=? AND student_id=?', a.id, st.id); if (b && !EDIT.includes(b.status)) bad(SENT_MSG, 409);
    if (one('SELECT count(*) n FROM files f JOIN subs b ON b.id=f.sub_id WHERE b.assignment_id=? AND b.student_id=?', a.id, st.id).n >= MAX_FILES) bad(`แนบได้ไม่เกิน ${MAX_FILES} ไฟล์ต่องาน`);
    const t = one('SELECT t.* FROM teachers t JOIN rooms r ON r.teacher_id=t.id WHERE r.id=?', a.room_id); if (!driveOn(t) && usage(t.id) > cfg.quota) bad('พื้นที่เก็บไฟล์ของครูเต็มแล้ว แจ้งครูได้เลย');
  };
  const store = async (stream, st, a, name, mime) => {
    roomFor(st, a);
    const room = one('SELECT * FROM rooms WHERE id=?', a.room_id), t = one('SELECT * FROM teachers WHERE id=?', room.teacher_id);
    if (driveOn(t)) { // ลง Drive ของครู ถ้าไม่ได้ จะเก็บในระบบแทน นักเรียนส่งได้เสมอ
      const buf = await readAll(stream, MAX_FILE);
      try { const g = await gUpload(t, () => asgF(t, room, a), `${st.no} ${st.name} - ${name}`, mime, buf); tx(() => { roomFor(st, a); const id = touch(st, a); run('INSERT INTO files(sub_id,disk,name,mime,size,drive_id,drive_link) VALUES(?,?,?,?,?,?,?)', id, null, name.slice(0, 120), mime.slice(0, 80), buf.length, g.id, g.webViewLink || null); }); return; }
      catch (e) { if (e instanceof Err) throw e; console.error('ส่งเข้า Google Drive ไม่สำเร็จ เก็บในระบบแทน:', e.message); stream = Readable.from([buf]); }
    }
    const disk = rnd(18), p = path.join(files, disk), out = fs.createWriteStream(p, { flags: 'wx' }); let size = 0;
    try {
      for await (const c of stream) { size += c.length; if (size > MAX_FILE) bad('ไฟล์ใหญ่เกิน 25 MB'); if (!out.write(c)) await new Promise((r, j) => { out.once('drain', r); out.once('error', j); }); }
      await new Promise((r, j) => { out.once('error', j); out.end(r); });
      if (!size) bad('ไฟล์ว่างเปล่า');
      tx(() => { roomFor(st, a); const id = touch(st, a); run('INSERT INTO files(sub_id,disk,name,mime,size) VALUES(?,?,?,?,?)', id, disk, name.slice(0, 120), mime.slice(0, 80), size); });
    } catch (e) { out.destroy(); fs.rm(p, { force: true }, () => {}); throw e; }
  };


  // ---------- บอท (ตอบคำถามในกลุ่ม ส่วนการส่งงานทำบนเว็บ) ----------
  const bot = async ev => {
    const src = ev.source || {}, group = src.type === 'group' ? src.groupId : null, dm = src.type === 'user';
    let room = group && one('SELECT * FROM rooms WHERE group_id=?', group);
    const out = [], say = (t, qr) => out.push(msg(t, qr)), isT = !!(room && src.userId && one('SELECT 1 FROM teachers t JOIN roomt x ON x.teacher_id=t.id WHERE x.room_id=? AND t.line_uid=?', room.id, src.userId));
    if (ev.type === 'leave' && group) { run('UPDATE rooms SET group_id=NULL,members=0 WHERE group_id=?', group); return; }
    if (ev.type === 'join') out.push(cardHello());
    if (ev.type === 'follow') out.push(cardHelp(null));
    if (ev.type === 'message' && ev.message?.type === 'text') {
      let t = ev.message.text.trim().replace(/\s+/g, ' '), x; const ck = cmdOf(t);
      if ((x = t.match(/^ครู ([a-z0-9]{6})$/i))) { const tc = one('SELECT * FROM teachers WHERE line_code=?', x[1].toUpperCase()); if (tc && src.userId) { run('UPDATE teachers SET line_uid=NULL WHERE line_uid=?', src.userId); run('UPDATE teachers SET line_uid=?,line_code=NULL WHERE id=?', src.userId, tc.id); say(`ผูก LINE นี้กับครู${tc.name} แล้ว\nตอนนี้ใช้ได้ทุกคำสั่งในกลุ่มของห้องคุณครู ส่วนนักเรียนใช้ได้เฉพาะคำสั่งที่ครูอนุญาต`); } else if (!room || isT) say('รหัสครูไม่ถูกต้อง ดูรหัสใหม่ที่หน้า บัญชีของฉัน ในเว็บนะ'); t = ''; }
      else if (room && ck && ck !== 'admin' && !isT && (!roomCmds(room).includes(ck) || !spamOk(group, src.userId || '', t))) { if (!roomCmds(room).includes(ck) && !one('SELECT line_uid FROM teachers WHERE id=?', room.teacher_id).line_uid && (spam.get('h' + group) || 0) < ms() - 6 * 36e5) { spam.set('h' + group, ms()); say('คำสั่งนี้สำหรับคุณครู\nคุณครูผูก LINE ของตัวเองได้ที่เว็บ หน้า บัญชีของฉัน → ผูก LINE ของครู แล้วจะใช้ได้ทุกคำสั่ง ส่วนนักเรียนพิมพ์ เมนู เพื่อดูคำสั่งที่ใช้ได้'); } t = ''; }
      if ((x = t.match(/^ผูกห้อง ([a-z0-9]{6})$/i)) && group) {
        const r = one('SELECT * FROM rooms WHERE link_code=?', x[1].toUpperCase());
        if (room) say(`กลุ่มนี้ผูกกับห้อง ${room.name} อยู่แล้ว ถ้าจะเปลี่ยนให้ยกเลิกในหน้าเว็บก่อน`);
        else if (!r) say('รหัสไม่ถูกต้อง หรือถูกใช้ไปแล้ว ดูรหัสล่าสุดในหน้าเว็บนะ');
        else {
          let n = 0; try { n = (await (await line(`${cfg.api}/v2/bot/group/${group}/members/count`)).json()).count || 0; } catch {}
          run('UPDATE rooms SET group_id=?,members=?,link_code=? WHERE id=?', group, n, code6(), r.id); room = one('SELECT * FROM rooms WHERE id=?', r.id);
          say(`ผูกกับห้อง ${r.name} เรียบร้อย\nพิมพ์ งาน, ส่ง หรือ คนค้าง เพื่อถามน้องคำแสดได้เลย`); out.push(cardLink(room));
        }
      } else if ((room || dm) && /^(เมนู|วิธีใช้|ช่วยเหลือ|help|คำสั่ง)$/i.test(t)) out.push(room && !isT ? cardHelpS(room) : cardHelp(room));
      else if (room && /^(งาน|งานทั้งหมด|เช็[กค]งาน|ดูงาน)$/.test(t)) {
        const l = all('SELECT * FROM assignments WHERE room_id=? ORDER BY (due<?) , CASE WHEN due<? THEN -julianday(due) ELSE julianday(due) END LIMIT 10', room.id, now(), now()), n = one('SELECT count(*) n FROM assignments WHERE room_id=?', room.id).n;
        out.push(l.length ? fbk(cardList(room, l, n > 10 ? `งาน 10 จาก ${n} งาน ห้อง` : 'งานทั้งหมด ห้อง'), `งานของห้อง ${room.name}\n` + l.map(a => `#${a.id} ${a.title} (${when(a)})`).join('\n') + `\n\nส่งงานที่\n${roomUrl(room)}`) : cardEmpty(room));
      } else if (room && /^(งานวันนี้|วันนี้|งานใหม่)$/.test(t)) {
        const l = all('SELECT * FROM assignments WHERE room_id=? AND substr(created,1,10)=? ORDER BY due LIMIT 10', room.id, today());
        out.push(l.length ? fbk(cardList(room, l, 'งานที่ครูสั่งวันนี้ ห้อง'), 'งานวันนี้\n' + l.map(a => `#${a.id} ${a.title} ส่ง ${th(a.due)}`).join('\n') + `\n\nส่งงานที่\n${roomUrl(room)}`) : cardEmpty(room, 'วันนี้ครูยังไม่ได้สั่งงาน', 'ถ้ามีงานใหม่ น้องคำแสดจะประกาศในกลุ่มทันที'));
      } else if (room && /^(ใกล้ส่ง|ใกล้กำหนด|งานใกล้ส่ง|ส่งพรุ่งนี้)$/.test(t)) {
        const l = all('SELECT * FROM assignments WHERE room_id=? AND due>=? AND due<=? ORDER BY due LIMIT 10', room.id, now(), now(3 * 864e5));
        out.push(l.length ? fbk(cardList(room, l, 'งานใกล้ครบกำหนด ห้อง'), 'งานใกล้ส่ง\n' + l.map(a => `#${a.id} ${a.title} (${when(a)})`).join('\n')) : cardEmpty(room, 'ไม่มีงานที่ใกล้ครบกำหนด', 'ภายใน 3 วันนี้ยังไม่มีงานต้องรีบส่ง'));
      } else if (room && /^(เลยกำหนด|งานเลยกำหนด|เกินกำหนด)$/.test(t)) {
        const l = all('SELECT * FROM assignments WHERE room_id=? AND due<? ORDER BY due DESC', room.id, now()).filter(a => missing(a).length).slice(0, 10);
        out.push(l.length ? fbk(cardList(room, l, 'งานเลยกำหนดที่ยังค้าง ห้อง'), 'งานเลยกำหนด\n' + l.map(a => `#${a.id} ${a.title} ค้าง ${missing(a).length} คน`).join('\n')) : cardEmpty(room, 'ไม่มีงานเลยกำหนดค้างเลย', 'ทุกคนส่งงานที่เลยกำหนดครบแล้ว เยี่ยมมาก!'));
      } else if (room && (x = t.match(/^(งาน|ส่ง|ส่งงาน) ?#?(\d{1,9})$/))) {
        const a = one('SELECT * FROM assignments WHERE id=? AND room_id=?', Number(x[2]), room.id);
        out.push(a ? cardDetail(room, a) : cardNotFound(room, x[2]));
      } else if (room && /^(งานค้าง|คนค้าง|ใครค้าง|ใครไม่ส่ง|ใครยังไม่ส่ง)$/.test(t)) {
        const l = all('SELECT * FROM assignments WHERE room_id=? ORDER BY due DESC LIMIT 10', room.id).map(a => [a, missing(a)]).filter(y => y[1].length);
        out.push(fbk(cardMissing(room, l), l.length ? 'สรุปคนที่ยังไม่ส่ง\n' + l.map(([a, y]) => `#${a.id} ${a.title}: ${whoText(room, y)}`).join('\n') + `\n\nส่งงานที่\n${roomUrl(room)}` : 'ไม่มีงานค้าง เก่งมากทุกคน!'));
      } else if (room && /^(ทวง|ทวงงาน|ทวงทั้งหมด|ทวงเลย)$/.test(t)) { const l = remindAll(room); out.push(l.length ? cardRemindAll(room, l) : cardEmpty(room, 'ไม่มีงานให้ทวงเลย', 'ทุกคนส่งงานที่ยังเปิดรับครบแล้ว เก่งมาก!')); }
      else if (room && (x = t.match(/^(?:ทวง|ทวงงาน|ทวงเลย) ?#?(\d{1,9})$/))) { const a = one('SELECT * FROM assignments WHERE id=? AND room_id=?', Number(x[1]), room.id); out.push(!a ? cardNotFound(room, x[1]) : missing(a).length ? cardRemind(room, a, missing(a), remindText(room, a)) : cardDone(room, a)); }
      else if (room && /^(ตารางส่ง|ตาราง|ตารางงาน|สัปดาห์นี้)$/.test(t)) out.push(cardWeek(room, all('SELECT * FROM assignments WHERE room_id=? AND due>=? AND due<? ORDER BY due', room.id, now(), addDay(today(), 7) + 'T00:00:00')));
      else if (room && (x = t.match(/^ผูกฉัน ?(\S{1,30})$/))) { const st = findSt(room, x[1], 'code')[0]; if (!st) out.push(msg(`ไม่พบรหัส ${x[1]} ในห้องนี้`)); else if (!src.userId) out.push(msg('ผูกบัญชีไม่ได้ ลองใหม่อีกครั้ง')); else { run('UPDATE students SET uid=NULL WHERE room_id=? AND uid=?', room.id, src.userId); run('UPDATE students SET uid=? WHERE id=?', src.userId, st.id); out.push(msg(`ผูก LINE กับเลขที่ ${st.no} ${st.name} แล้ว\nแชตส่วนตัวกับน้องคำแสดแล้วพิมพ์ งานของฉัน เพื่อดูสถานะงานได้ทุกเมื่อ`)); } }
      else if (room && /^(สรุป|ภาพรวม|สรุปห้อง)$/.test(t)) out.push(cardSummary(room));
      else if (room && /^(ส่ง|ส่งงาน|ลิง[กค]์|ลิง[กค]์ส่งงาน)$/.test(t)) out.push(cardLink(room));
      else if (room && /^(เช็[กค]|เช็[กค]งานของฉัน|งานของฉัน|ของฉัน|ตรวจสอบ)$/.test(t)) { const me = src.userId && one('SELECT * FROM students WHERE room_id=? AND uid=?', room.id, src.userId); out.push(me && !isT ? cardStudent(room, me) : cardAsk(isT || roomCmds(room).includes('lookup'))); }
      else if (room && ((x = t.match(/^(?:เช็[กค]|ค้น|หา|ตรวจสอบ|งานของ) ?(.{1,60})$/)) || (x = t.match(/^(เลขที่|รหัส|ชื่อ) ?(.{1,60})$/)) && (x = [x[0], x[2], { 'เลขที่': 'no', 'รหัส': 'code', 'ชื่อ': 'name' }[x[1]]]))) {
        const l = findSt(room, x[1], x[2]);
        out.push(l.length === 1 ? cardStudent(room, l[0]) : l.length ? cardPick(x[1], l) : fbk(flex('ไม่พบนักเรียน', bubble({ img: 'list', tagText: 'ไม่พบ', tagColor: '#5D7290', title: `ไม่พบ "${x[1]}" ในห้องนี้`, lines: [Tx('ลองพิมพ์ เช็ก ตามด้วยเลขที่ รหัสประจำตัว หรือชื่อเล่นที่ครูบันทึกไว้', { size: 'sm', color: '#4A5D76' })], foot: grid([['เมนู', 'เมนู']]) })), `ไม่พบ ${x[1]} ในห้องนี้`));
      } else if (room && /^\d{1,12}$/.test(t)) { const l = findSt(room, t); if (l.length === 1) out.push(cardStudent(room, l[0])); }
      else if (dm && (x = t.match(/^ผูก(?:ฉัน)? ?(\S{1,30})$/))) { const l = all('SELECT * FROM students WHERE lower(code)=lower(?)', x[1]); if (l.length !== 1) out.push(msg(l.length ? 'รหัสนี้มีหลายห้อง ให้พิมพ์ ผูกฉัน ตามด้วยรหัส ในกลุ่ม LINE ของห้องแทนนะ' : `ไม่พบรหัส ${x[1]} ลองพิมพ์ใหม่อีกครั้ง`)); else { run('UPDATE students SET uid=NULL WHERE room_id=? AND uid=?', l[0].room_id, src.userId); run('UPDATE students SET uid=? WHERE id=?', src.userId, l[0].id); out.push(msg(`ผูก LINE กับเลขที่ ${l[0].no} ${l[0].name} แล้ว พิมพ์ งานของฉัน เพื่อดูสถานะงาน`)); } }
      else if (dm && /^(งาน|งานของฉัน|สถานะ|สถานะงาน|คะแนน|เช็[กค])$/.test(t)) { const l = all('SELECT * FROM students WHERE uid=?', src.userId); if (!l.length) out.push(fbk(flex('ผูก LINE กับรหัสนักเรียนก่อนนะ', bubble({ img: 'list', tagText: 'ผูกบัญชี', tagColor: '#0EA5E9', title: 'ผูก LINE กับรหัสนักเรียนก่อนนะ', lines: [Tx('พิมพ์ ผูก ตามด้วยรหัสประจำตัว เช่น ผูก 20251 แล้วพิมพ์ งานของฉัน เพื่อดูสถานะงานได้ทุกเมื่อ แบบส่วนตัว', { size: 'sm', color: '#4A5D76' })], foot: [] })), 'พิมพ์ ผูก ตามด้วยรหัสประจำตัว เช่น ผูก 20251')); else for (const st of l.slice(0, 4)) out.push(cardStudent(one('SELECT * FROM rooms WHERE id=?', st.room_id), st)); }
      else if (dm) out.push(cardHelp(null));
    }
    const due = room && ev.replyToken ? takeDue(room) : [];
    const messages = [...out, ...due.map(d => d.m)].slice(0, 5);
    if (room && messages.length) { const q = QRfor(room, isT); if (q.length) messages[messages.length - 1].quickReply = { items: q }; }
    if (!messages.length || !ev.replyToken) return;
    try { try { await line(cfg.api + '/v2/bot/message/reply', { replyToken: ev.replyToken, messages }); } catch (e) { if (e.status !== 400) throw e; console.error('การ์ดไม่ผ่าน ส่งเป็นข้อความแทน:', e.message); await line(cfg.api + '/v2/bot/message/reply', { replyToken: ev.replyToken, messages: plain(messages) }); } due.forEach(d => sent(d.o, 'reply')); }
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
  const getT = req => { const s = cookies(req).sid, t = s ? one('SELECT t.* FROM sessions s JOIN teachers t ON t.id=s.teacher_id WHERE s.h=? AND s.exp>? AND t.suspended=0', sha(s), ms()) : null; if (t && (t.last_seen || '') < now(-6e5)) run('UPDATE teachers SET last_seen=? WHERE id=?', now(), t.id); return t; };
  const myRoom = (t, id) => one('SELECT r.* FROM rooms r JOIN roomt x ON x.room_id=r.id WHERE r.id=? AND x.teacher_id=?', Number(id), t.id) || bad('ไม่พบห้องนี้', 404);
  const ownRoom = (t, id) => { const r = myRoom(t, id); if (r.teacher_id !== t.id) bad('เฉพาะครูเจ้าของห้องเท่านั้น', 403); return r; };
  const canRoom = (tid, roomId) => !!(tid && roomId && one('SELECT 1 FROM roomt WHERE room_id=? AND teacher_id=?', roomId, tid));
  const roomTeachers = roomId => all('SELECT teacher_id FROM roomt WHERE room_id=?', roomId).map(x => x.teacher_id);
  const myA = (t, id) => one('SELECT a.* FROM assignments a JOIN rooms r ON r.id=a.room_id WHERE a.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(id), t.id) || bad('ไม่พบงานนี้', 404);
  const mySt = (t, id) => one('SELECT s.* FROM students s JOIN rooms r ON r.id=s.room_id WHERE s.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(id), t.id) || bad('ไม่พบนักเรียน', 404);
  const byKey = k => one('SELECT s.*,r.name room FROM students s JOIN rooms r ON r.id=s.room_id WHERE s.key=?', k) || bad('ลิงก์นี้ใช้ไม่ได้แล้ว ขอลิงก์ใหม่จากครู', 404);
  const filesOf = (w, v) => all(`SELECT f.disk FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments a ON a.id=b.assignment_id WHERE ${w}=?`, v);
  const matsOf = (w, v) => all(`SELECT m.disk FROM materials m JOIN assignments a ON a.id=m.assignment_id WHERE m.disk IS NOT NULL AND ${w}=?`, v);
  const importStudents = (roomId, list) => {
    if (!Array.isArray(list)) bad('รายชื่อไม่ถูกต้อง');
    const rows = list.map(x => typeof x === 'string' ? { name: x } : (x || {})).map((r, i) => ({ i: i + 1, name: str(r.name, 120, 'ชื่อนักเรียน', false), code: str(r.code, 30, 'รหัสประจำตัว', false), no: r.no === '' || r.no == null ? null : Number(r.no) })).filter(r => r.name || r.code);
    const cur = all('SELECT * FROM students WHERE room_id=?', roomId), byCode = new Map(cur.filter(x => x.code).map(x => [x.code.toLowerCase(), x]));
    const seen = new Set(), plan = [];
    for (const r of rows) {
      if (!r.name) bad(`แถวที่ ${r.i}: ไม่มีชื่อ`);
      if (r.no !== null && !(Number.isInteger(r.no) && r.no >= 1 && r.no <= 999)) bad(`แถวที่ ${r.i}: เลขที่ไม่ถูกต้อง`);
      const k = r.code.toLowerCase(); if (k && seen.has(k)) bad(`รหัส ${r.code} ซ้ำกันในรายชื่อ`); if (k) seen.add(k);
      plan.push({ ...r, old: k ? byCode.get(k) : null });
    }
    const touched = new Set(plan.filter(p => p.old).map(p => p.old.id)), keep = cur.filter(x => !touched.has(x.id));
    if (keep.length + plan.length > 300) bad('ห้องละไม่เกิน 300 คน');
    const used = new Map(keep.map(x => [x.no, `มีอยู่แล้ว (${x.name})`]));
    for (const p of plan) { if (p.no === null && p.old) p.no = p.old.no; if (p.no === null) continue; if (used.has(p.no)) bad(`เลขที่ ${p.no} ซ้ำ: ${used.get(p.no)}`); used.set(p.no, `ซ้ำกันในรายชื่อ (${p.name})`); }
    let n = 0; for (const p of plan) if (p.no === null) { while (used.has(++n)); p.no = n; used.set(n, 1); }
    for (const p of plan) if (p.old) run('UPDATE students SET no=? WHERE id=?', -p.old.id, p.old.id);
    let add = 0, upd = 0;
    for (const p of plan) if (p.old) { run('UPDATE students SET no=?,name=? WHERE id=?', p.no, p.name, p.old.id); upd++; } else { run('INSERT INTO students(room_id,no,name,code,key) VALUES(?,?,?,?,?)', roomId, p.no, p.name, p.code || null, rnd(18)); add++; }
    return { add, upd };
  };
  const stuCookie = (req, k) => setCookie('stu', [k, ...(cookies(req).stu || '').split('.').filter(x => x && x !== k)].slice(0, 10).join('.'), 180 * 86400);
  const aIn = b => { const due = String(b.due || '') + ':00'; if (!/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d:00$/.test(due) || !isDate(due.slice(0, 10))) bad('กำหนดส่งไม่ถูกต้อง'); const max = Number(b.max); if (!(max >= 0 && max <= 1000)) bad('คะแนนเต็มต้องอยู่ระหว่าง 0 ถึง 1000'); return [str(b.title, 120, 'ชื่องาน'), str(b.detail, 3000, 'รายละเอียด', false), due, max, b.late_ok === false ? 0 : 1]; };
  const login = (t, res) => { const s = rnd(32); run('INSERT INTO sessions VALUES(?,?,?)', sha(s), t.id, ms() + 30 * 864e5); res.setHeader('set-cookie', setCookie('sid', s, 30 * 86400)); return pub(t); };
  const pub = t => ({ lineMe: !!t.line_uid, name: t.name, email: t.email, school: t.school || '', lang: t.lang || 'th', avatar: t.avatar ? '/avatar/' + t.avatar : null, created: t.created, owner: !!t.owner, paid_until: t.paid_until, active: active(t), line: !!(cfg.token && cfg.secret), oa: cfg.oa, base: cfg.base, google: !!(cfg.gId && cfg.gSecret), drive: t.g_refresh ? { email: t.g_email, ok: !!t.g_ok, root: one(`SELECT fid FROM gfolders WHERE teacher_id=? AND k='root'`, t.id)?.fid || null } : null });
  const qrTok = (s, step) => crypto.createHmac('sha256', s).update(String(step)).digest('hex').slice(0, 16), step = () => Math.floor(ms() / 1e4);

  const R = []; const on = (m, p, f, o = {}) => R.push({ m, re: new RegExp('^' + p.replace(/:n/g, '(\\d+)').replace(/:k/g, '([\\w-]+)') + '$'), f, ...o });
  on('POST', '/api/signup', async ({ b, res, ip }) => {
    limit('su' + ip, 10, 36e5); const email = str(b.email, 200, 'อีเมล').toLowerCase(), name = str(b.name, 80, 'ชื่อ'), pw = String(b.password || '');
    if (signupMode() === 'closed') bad('ตอนนี้ปิดรับสมัครชั่วคราว'); if (signupMode() === 'invite' && !same(inviteCode() || '', String(b.code || ''))) bad('รหัสเชิญไม่ถูกต้อง'); if (!/^\S+@\S+\.\S+$/.test(email)) bad('อีเมลไม่ถูกต้อง'); if (pw.length < 8 || pw.length > 200) bad('รหัสผ่านต้องยาวอย่างน้อย 8 ตัว'); if (b.consent !== true) bad('กรุณายอมรับข้อตกลงและนโยบายความเป็นส่วนตัว');
    const h = await hash(pw); if (one('SELECT 1 FROM teachers WHERE email=?', email)) bad('อีเมลนี้สมัครแล้ว ลองเข้าสู่ระบบ');
    run('INSERT INTO teachers(email,name,pw,paid_until,created,consent_at,lang,school) VALUES(?,?,?,?,?,?,?,?)', email, name, h, addDay(today(), trialDays()), now(), now(), b.lang === 'en' ? 'en' : 'th', str(b.school, 120, 'ชื่อโรงเรียน', false)); return login(one('SELECT * FROM teachers WHERE email=?', email), res);
  });
  on('POST', '/api/login', async ({ b, res, ip }) => { const email = String(b.email || '').trim().toLowerCase(); limit('li' + ip, 60, 9e5); limit('le' + email, 10, 9e5); const t = one('SELECT * FROM teachers WHERE email=?', email), ok = await check(String(b.password || '').slice(0, 200), t?.pw || 'x.y'); if (!t || !ok) bad('อีเมลหรือรหัสผ่านไม่ถูกต้อง'); if (t.suspended) bad('บัญชีนี้ถูกระงับ ติดต่อผู้ดูแลระบบ'); return login(t, res); });
  on('POST', '/api/logout', ({ req, res }) => { const s = cookies(req).sid; if (s) run('DELETE FROM sessions WHERE h=?', sha(s)); res.setHeader('set-cookie', setCookie('sid', '', 0)); return {}; });
  on('GET', '/api/config', () => ({ invite: signupMode() === 'invite', closed: signupMode() === 'closed', trial: trialDays() }));
  const T = { t: 1 }, W = { t: 1, w: 1 };
  on('GET', '/api/me', ({ t }) => pub(t), T);
  on('POST', '/api/me/line', ({ t }) => { let c; do c = code6(); while (one('SELECT 1 FROM teachers WHERE line_code=?', c)); run('UPDATE teachers SET line_code=? WHERE id=?', c, t.id); return { code: c, oa: cfg.oa }; }, T);
  on('DELETE', '/api/me/line', ({ t }) => { run('UPDATE teachers SET line_uid=NULL,line_code=NULL WHERE id=?', t.id); return {}; }, T);
  on('POST', '/api/password', async ({ t, b, req }) => { if (!await check(String(b.old || '').slice(0, 200), t.pw)) bad('รหัสผ่านเดิมไม่ถูกต้อง'); if (String(b.password || '').length < 8 || b.password.length > 200) bad('รหัสผ่านต้องยาวอย่างน้อย 8 ตัว'); run('UPDATE teachers SET pw=? WHERE id=?', await hash(b.password), t.id); run('DELETE FROM sessions WHERE teacher_id=? AND h<>?', t.id, sha(cookies(req).sid)); return {}; }, T);
  on('GET', '/api/rooms', ({ t }) => all(`SELECT r.id,r.name,r.subject,r.color,r.archived,r.key,r.teacher_id,(SELECT count(*) FROM posts WHERE room_id=r.id) posts,r.group_id IS NOT NULL linked,(SELECT count(*) FROM students WHERE room_id=r.id) n,(SELECT count(*) FROM assignments WHERE room_id=r.id) a,(SELECT count(*) FROM subs b JOIN assignments x ON x.id=b.assignment_id WHERE x.room_id=r.id AND b.status='sent') w FROM rooms r JOIN roomt x ON x.room_id=r.id WHERE x.teacher_id=? ORDER BY r.archived, r.id`, t.id).map(r => ({ ...r, co: r.teacher_id !== t.id })), T);
  on('POST', '/api/rooms', ({ t, b }) => tx(() => { const id = Number(run('INSERT INTO rooms(teacher_id,name,link_code,join_code,key) VALUES(?,?,?,?,?)', t.id, str(b.name, 60, 'ชื่อห้อง'), code6(), code6(), rnd(12)).lastInsertRowid); run("INSERT INTO roomt(room_id,teacher_id,role,at) VALUES(?,?,'owner',?)", id, t.id, now()); importStudents(id, b.students || []); return { id }; }), W);
  on('GET', '/api/rooms/:n', ({ t, p }) => {
    const r = myRoom(t, p[0]);
    return { ...r, group_id: undefined, linked: !!r.group_id, bot_cmds: roomCmds(r), cmd_all: CMDS, board: bcfgOf(r), students: all('SELECT id,no,name,code,key FROM students WHERE room_id=? ORDER BY no', r.id),
      topics: all('SELECT id,name FROM topics WHERE room_id=? ORDER BY name', r.id),
      posts: all('SELECT * FROM posts WHERE room_id=? ORDER BY pinned DESC, id DESC', r.id).map(x => ({ ...x, materials: all('SELECT id,kind,url,name,mime,size,drive_link FROM materials WHERE post_id=?', x.id) })),
      assignments: all('SELECT * FROM assignments WHERE room_id=? ORDER BY due DESC', r.id).map(a => ({ ...a, rubric: rubOf(a), who: a.assign_all === 0 ? all('SELECT student_id FROM assignees WHERE assignment_id=?', a.id).map(x => x.student_id) : null, materials: all('SELECT id,kind,url,name,mime,size,drive_link FROM materials WHERE assignment_id=?', a.id), folder: one(`SELECT fid FROM gfolders WHERE teacher_id=? AND k=?`, t.id, 'a' + a.id)?.fid || null, text: remindText(r, a), news: newText(a, r) })),
      gsets: all('SELECT * FROM gsets WHERE room_id=? ORDER BY id DESC', r.id).map(gsetOut),
      own: r.teacher_id === t.id, teachers: teachersOf(r.id),
      bsum: Object.fromEntries(all('SELECT student_id s,sum(delta) n,sum(delta>0) p,sum(delta<0) m FROM bpts WHERE room_id=? GROUP BY student_id', r.id).map(x => [x.s, [x.n, x.p, x.m]])),
      gb: gbOf(r), gcols: all('SELECT id,name,max,cat,pos FROM gcols WHERE room_id=? ORDER BY pos,id', r.id),
      gscores: all('SELECT g.col_id c,g.student_id s,g.score FROM gscores g JOIN gcols c ON c.id=g.col_id WHERE c.room_id=?', r.id).map(x => [x.c, x.s, x.score]),
      attsum: Object.fromEntries(all(`SELECT student_id s,sum(status='p') p,sum(status='l') l,sum(status='s') x,sum(status='a') a FROM attendance WHERE room_id=? GROUP BY student_id`, r.id).map(x => [x.s, [x.p, x.l, x.x, x.a]])),
      hist: all(`SELECT h.assignment_id a,h.student_id s,sum(h.kind IN ('turnin','done')) n,sum(h.kind='unsubmit') u,max(CASE WHEN h.kind IN ('turnin','done') AND h.note='late' THEN 1 ELSE 0 END) l FROM subhist h JOIN assignments x ON x.id=h.assignment_id WHERE x.room_id=? GROUP BY h.assignment_id,h.student_id`, r.id).map(x => [x.a, x.s, x.n, x.u, x.l]),
      cms: all(`SELECT c.assignment_id a,c.student_id s,count(*) n,sum(c.by='s' AND c.seen=0) u FROM comments c JOIN assignments x ON x.id=c.assignment_id WHERE x.room_id=? GROUP BY c.assignment_id,c.student_id`, r.id).map(x => [x.a, x.s, x.n, x.u || 0]),
      editing: all(`SELECT b.assignment_id a,b.student_id s FROM subs b JOIN assignments a ON a.id=b.assignment_id WHERE a.room_id=? AND b.status='draft'`, r.id).map(x => [x.a, x.s]),
      subs: all(`SELECT b.id,b.assignment_id a,b.student_id s,b.status,b.score,b.at,b.text,b.links,b.feedback,b.mark,b.rubric FROM subs b JOIN assignments a ON a.id=b.assignment_id WHERE a.room_id=? AND b.status<>'draft'`, r.id),
      files: all(`SELECT f.id,f.sub_id,f.name,f.mime,f.size,f.drive_link,f.drive_id IS NOT NULL d FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments a ON a.id=b.assignment_id WHERE a.room_id=? AND b.status<>'draft'`, r.id),
      outbox: all(`SELECT o.id,o.kind,o.at,o.push_at,o.state,o.via,o.sent_at,o.err,a.title FROM outbox o JOIN assignments a ON a.id=o.assignment_id WHERE o.room_id=? AND o.state<>'skip' ORDER BY coalesce(o.sent_at,o.at) DESC LIMIT 40`, r.id) };
  }, T);
  on('PATCH', '/api/rooms/:n', ({ t, p, b }) => {
    const r = myRoom(t, p[0]), n = { ...r };
    if ('name' in b) n.name = str(b.name, 60, 'ชื่อห้อง'); if ('subject' in b) run('UPDATE rooms SET subject=? WHERE id=?', str(b.subject, 80, 'ชื่อวิชา', false), r.id); if ('color' in b) { const c = Number(b.color); if (!(Number.isInteger(c) && c >= 0 && c < 12)) bad('สีไม่ถูกต้อง'); run('UPDATE rooms SET color=? WHERE id=?', c, r.id); } if ('archived' in b) run('UPDATE rooms SET archived=? WHERE id=?', b.archived ? 1 : 0, r.id); if ('layout' in b) run('UPDATE rooms SET layout=? WHERE id=?', LAYOUTS.includes(b.layout) ? b.layout : bad('รูปแบบโต๊ะไม่ถูกต้อง'), r.id); if ('theme' in b) { const [th, am = 'none'] = String(b.theme).split(':'); if (!THEMES.includes(th) || !AMB.includes(am)) bad('บรรยากาศไม่ถูกต้อง'); run('UPDATE rooms SET theme=? WHERE id=?', th + ':' + am, r.id); } if ('wcfg' in b) run('UPDATE rooms SET wcfg=? WHERE id=?', JSON.stringify(wcfgIn(r, b.wcfg)), r.id); if ('decor' in b) run('UPDATE rooms SET decor=? WHERE id=?', JSON.stringify((Array.isArray(b.decor) ? b.decor : []).filter(x => DECOR.includes(x))), r.id); if ('board' in b) setBcfg(r, b.board); if ('bot_cmds' in b) run('UPDATE rooms SET bot_cmds=? WHERE id=?', JSON.stringify((Array.isArray(b.bot_cmds) ? b.bot_cmds : []).filter(x => CMDS.includes(x))), r.id); for (const k of ['game_on', 'mood_on', 'rank_show', 'chat_on', 'world_on', 'kudos_on']) if (k in b) run(`UPDATE rooms SET ${k}=? WHERE id=?`, b[k] ? 1 : 0, r.id); if (['chat_on', 'world_on', 'kudos_on', 'game_on', 'name', 'subject', 'color', 'layout', 'theme', 'decor', 'board'].some(k => k in b)) queueMicrotask(() => liveCfg(r.id)); if (['free', 'auto', 'push'].includes(b.mode)) n.mode = b.mode; if (['no', 'name', 'n'].includes(b.who)) n.who = b.who; if ([0, 1, 2].includes(Number(b.tone))) n.tone = Number(b.tone);
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time || '')) n.time = b.time; if (Array.isArray(b.days)) n.days = [...new Set(b.days.map(Number))].filter(d => [-3, -1, 0, 1, 2, 3].includes(d)).join(',');
    tx(() => { if ('notify_sent' in b) n.notify_sent = b.notify_sent ? 1 : 0; if ('notify_done' in b) n.notify_done = b.notify_done ? 1 : 0; run('UPDATE rooms SET name=?,mode=?,who=?,tone=?,time=?,days=?,notify_sent=?,notify_done=? WHERE id=?', n.name, n.mode, n.who, n.tone, n.time, n.days, n.notify_sent, n.notify_done, r.id); if (n.mode === 'free') run(`UPDATE outbox SET push_at=NULL,dm=0 WHERE room_id=? AND state='wait'`, r.id); all('SELECT * FROM assignments WHERE room_id=?', r.id).forEach(a => schedule(n, a)); }); return {};
  }, W);
  on('POST', '/api/rooms/:n/unlink', async ({ t, p }) => { const r = myRoom(t, p[0]); run('UPDATE rooms SET group_id=NULL,members=0 WHERE id=?', r.id); if (r.group_id) await line(`${cfg.api}/v2/bot/group/${r.group_id}/leave`, {}).catch(() => {}); return {}; }, T);
  on('DELETE', '/api/rooms/:n', ({ t, p }) => { const r = ownRoom(t, p[0]), f = [...filesOf('a.room_id', r.id), ...matsOf('a.room_id', r.id), ...all('SELECT m.disk FROM materials m JOIN posts po ON po.id=m.post_id WHERE po.room_id=? AND m.disk IS NOT NULL', r.id), ...all('SELECT disk FROM boards WHERE room_id=? AND disk IS NOT NULL', r.id)]; inkC.delete(r.id); run('DELETE FROM rooms WHERE id=?', r.id); rm(f); return {}; }, T);
  on('POST', '/api/rooms/:n/students', ({ t, p, b }) => tx(() => importStudents(myRoom(t, p[0]).id, b.rows || b.names)), W);
  on('PATCH', '/api/students/:n', ({ t, p, b }) => { const s = mySt(t, p[0]); if ('name' in b) run('UPDATE students SET name=? WHERE id=?', str(b.name, 120, 'ชื่อ'), s.id); if ('code' in b) { const c = str(b.code, 30, 'รหัสประจำตัว', false) || null; if (c && one('SELECT 1 FROM students WHERE room_id=? AND lower(code)=lower(?) AND id<>?', s.room_id, c, s.id)) bad('รหัสนี้มีในห้องแล้ว'); run('UPDATE students SET code=? WHERE id=?', c, s.id); } if (b.no) { const n = Number(b.no); if (!Number.isInteger(n) || n < 1 || n > 999) bad('เลขที่ไม่ถูกต้อง'); if (one('SELECT 1 FROM students WHERE room_id=? AND no=? AND id<>?', s.room_id, n, s.id)) bad('เลขที่นี้มีแล้ว'); run('UPDATE students SET no=? WHERE id=?', n, s.id); } if (b.unlink) run('UPDATE students SET uid=NULL WHERE id=?', s.id); if (b.newkey) run('UPDATE students SET key=? WHERE id=?', rnd(18), s.id); return {}; }, W);
  on('DELETE', '/api/students/:n', ({ t, p }) => { const s = mySt(t, p[0]), f = filesOf('b.student_id', s.id); run('DELETE FROM students WHERE id=?', s.id); rm(f); return {}; }, T);
  const YT = /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i, GD = /^https?:\/\/(drive|docs)\.google\.com\//i;
  const topicId = (room, name) => { name = str(name, 60, 'หัวข้อ', false); if (!name) return null; run('INSERT OR IGNORE INTO topics(room_id,name) VALUES(?,?)', room, name); return one('SELECT id FROM topics WHERE room_id=? AND name=?', room, name).id; };
  // สื่อของงาน: ลิงก์ (link/youtube/drive) หรือไฟล์ที่อัปโหลดไว้แล้ว ({id})
  const matIn = (t, list) => { if (!Array.isArray(list || [])) bad('สื่อแนบไม่ถูกต้อง'); list = list || []; if (list.length > 20) bad('แนบได้ไม่เกิน 20 รายการ');
    return list.map(m => { if (m?.id) return { id: Number(m.id) }; const kind = ['link', 'youtube', 'drive'].includes(m?.kind) ? m.kind : 'link', url = str(m?.url, 1000, 'ลิงก์'); if (!/^https?:\/\/\S+$/i.test(url) || !URL.canParse(url)) bad('ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://'); if (kind === 'youtube' && !YT.test(url)) bad('ลิงก์ YouTube ไม่ถูกต้อง'); if (kind === 'drive' && !GD.test(url)) bad('ลิงก์ Google Drive ไม่ถูกต้อง'); return { kind, url, name: str(m?.name, 200, 'ชื่อ', false) }; }); };
  const attach = (t, aid, mats, copy, col = 'assignment_id') => { for (const m of mats) {
    if (!m.id) { run(`INSERT INTO materials(teacher_id,${col},kind,url,name,at) VALUES(?,?,?,?,?,?)`, t.id, aid, m.kind, m.url, m.name, ms()); continue; }
    const x = one('SELECT m.* FROM materials m LEFT JOIN posts po ON po.id=m.post_id LEFT JOIN assignments a ON a.id=m.assignment_id WHERE m.id=? AND (m.teacher_id=? OR coalesce(po.room_id,a.room_id) IN (SELECT room_id FROM roomt WHERE teacher_id=?))', m.id, t.id, t.id) || bad('ไม่พบไฟล์แนบ ลองอัปโหลดใหม่');
    if (x[col] === aid) continue;
    if (!copy && x.assignment_id == null && x.post_id == null) { run(`UPDATE materials SET ${col}=?,draft_id=NULL WHERE id=?`, aid, x.id); continue; }
    if (x.kind !== 'file') { run(`INSERT INTO materials(teacher_id,${col},kind,url,name,at) VALUES(?,?,?,?,?,?)`, t.id, aid, x.kind, x.url, x.name, ms()); continue; }
    if (x.drive_id) { run(`INSERT INTO materials(teacher_id,${col},kind,name,mime,size,drive_id,drive_link,at) VALUES(?,?,?,?,?,?,?,?,?)`, x.teacher_id, aid, 'file', x.name, x.mime, x.size, x.drive_id, x.drive_link, ms()); continue; }
    const disk = rnd(18); fs.copyFileSync(path.join(files, x.disk), path.join(files, disk)); run(`INSERT INTO materials(teacher_id,${col},kind,name,disk,mime,size,at) VALUES(?,?,?,?,?,?,?,?)`, t.id, aid, 'file', x.name, disk, x.mime, x.size, ms());
  } };
  const who = (room, b) => { if (b.assign_all !== false) return null; const ids = [...new Set((Array.isArray(b.students) ? b.students : []).map(Number))]; if (!ids.length) bad('เลือกนักเรียนอย่างน้อย 1 คน'); for (const id of ids) if (!one('SELECT 1 FROM students WHERE id=? AND room_id=?', id, room)) bad('ไม่พบนักเรียนที่เลือก'); return ids; };
  const gsetFor = (t, r, b, nRooms, sel) => { if (!b.gset) return null; if (nRooms > 1) bad('งานกลุ่มสั่งได้ทีละห้อง'); if (sel) bad('งานกลุ่มต้องมอบหมายให้นักเรียนทั้งห้อง'); const g = myGset(t, b.gset); if (g.room_id !== r.id) bad('ชุดกลุ่มนี้ไม่ใช่ของห้องนี้'); return g.id; };
  const createA = (t, b) => tx(() => {
    const rooms = [...new Set((Array.isArray(b.rooms) ? b.rooms : []).map(Number))].map(id => myRoom(t, id)); if (!rooms.length) bad('เลือกห้องอย่างน้อย 1 ห้อง'); if (rooms.length > 30) bad('เลือกได้ไม่เกิน 30 ห้อง');
    if (b.assign_all === false && rooms.length > 1) bad('เลือกนักเรียนบางคนได้เมื่อสั่งงานห้องเดียว');
    const f = aIn(b), mats = matIn(t, b.materials), ids = [];
    rooms.forEach((r, n) => {
      const sel = who(r.id, b), gs = gsetFor(t, r, b, rooms.length, sel), id = Number(run('INSERT INTO assignments(room_id,title,detail,due,max,late_ok,created,topic_id,assign_all,gset_id) VALUES(?,?,?,?,?,?,?,?,?,?)', r.id, ...f, now(), topicId(r.id, b.topic), sel ? 0 : 1, gs).lastInsertRowid);
      for (const s of sel || []) run('INSERT INTO assignees VALUES(?,?)', id, s);
      attach(t, id, mats, n > 0); const a = one('SELECT * FROM assignments WHERE id=?', id); if (b.announce !== false) queue(r, a, 'new', now()); schedule(r, a); ids.push(id);
      const who_ = asgSt(a); queueMicrotask(() => spub(who_, { t: 'asg', id, title: a.title })); pushTo({ students: who_ }, { title: `📝 งานใหม่${a.gset_id ? ' (งานกลุ่ม)' : ''}: ${clip(a.title, 60)}`, body: `${r.subject || r.name} · ส่ง ${th(a.due)}`, tag: 'a' + id, url: '/s' });
    }); return { id: ids[0], ids };
  });
  on('POST', '/api/assignments', ({ t, b }) => createA(t, b), { ...W, after: 1 });
  on('POST', '/api/rooms/:n/assignments', ({ t, p, b }) => createA(t, { ...b, rooms: [p[0]] }), { ...W, after: 1 });
  on('PATCH', '/api/assignments/:n', ({ t, p, b }) => tx(() => {
    const a = myA(t, p[0]), r = myRoom(t, a.room_id), sel = who(r.id, b), mats = matIn(t, b.materials), keep = new Set(mats.filter(m => m.id).map(m => m.id));
    if ('gset' in b) { const gs = gsetFor(t, r, b, 1, sel); if ((gs || null) !== (a.gset_id || null) && one(`SELECT 1 FROM subs WHERE assignment_id=? AND status<>'draft'`, a.id)) bad('มีนักเรียนส่งงานนี้แล้ว เปลี่ยนเป็นงานกลุ่มหรืองานเดี่ยวไม่ได้'); run('UPDATE assignments SET gset_id=? WHERE id=?', gs, a.id); }
    run('UPDATE assignments SET title=?,detail=?,due=?,max=?,late_ok=?,topic_id=?,assign_all=? WHERE id=?', ...aIn(b), topicId(r.id, b.topic), sel ? 0 : 1, a.id); queueMicrotask(() => spub(asgSt(a), { t: 'asg', id: a.id, edit: 1 }));
    run('DELETE FROM assignees WHERE assignment_id=?', a.id); for (const s of sel || []) run('INSERT INTO assignees VALUES(?,?)', a.id, s);
    const gone = all('SELECT id,disk FROM materials WHERE assignment_id=?', a.id).filter(m => !keep.has(m.id)); for (const m of gone) run('DELETE FROM materials WHERE id=?', m.id); rm(gone.filter(m => m.disk));
    attach(t, a.id, mats, false); schedule(r, one('SELECT * FROM assignments WHERE id=?', a.id)); return {};
  }), W);
  on('POST', '/api/materials', async ({ t, req, url }) => { const name = str(url.searchParams.get('name'), 200, 'ชื่อไฟล์'), mime = String(req.headers['content-type'] || 'application/octet-stream').slice(0, 80); let src = req;
    if (driveOn(t)) { const buf = await readAll(req, MAX_MAT); try { const g = await gUpload(t, () => matF(t), name, mime, buf); const id = Number(run('INSERT INTO materials(teacher_id,kind,name,mime,size,drive_id,drive_link,at) VALUES(?,?,?,?,?,?,?,?)', t.id, 'file', name, mime, buf.length, g.id, g.webViewLink || null, ms()).lastInsertRowid); return { id, name, size: buf.length, mime, drive: 1 }; } catch (e) { if (e instanceof Err) throw e; console.error('สื่อเข้า Drive ไม่สำเร็จ เก็บในระบบแทน:', e.message); src = Readable.from([buf]); } }
    if (usage(t.id) > cfg.quota) bad('พื้นที่เก็บไฟล์เต็มแล้ว เชื่อม Google Drive เพื่อเก็บไฟล์ในไดรฟ์ของคุณ'); const { disk, size } = await saveDisk(src, MAX_MAT); const id = Number(run('INSERT INTO materials(teacher_id,kind,name,disk,mime,size,at) VALUES(?,?,?,?,?,?,?)', t.id, 'file', name, disk, mime, size, ms()).lastInsertRowid); return { id, name, size, mime }; }, { ...W, raw: 1 });
  on('PATCH', '/api/topics/:n', ({ t, p, b }) => { const x = one('SELECT tp.* FROM topics tp JOIN rooms r ON r.id=tp.room_id WHERE tp.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(p[0]), t.id) || bad('ไม่พบหัวข้อ', 404); const n = str(b.name, 60, 'ชื่อหัวข้อ'); if (one('SELECT 1 FROM topics WHERE room_id=? AND name=? AND id<>?', x.room_id, n, x.id)) bad('มีหัวข้อนี้แล้ว'); run('UPDATE topics SET name=? WHERE id=?', n, x.id); return {}; }, W);
  on('DELETE', '/api/topics/:n', ({ t, p }) => { const x = one('SELECT tp.* FROM topics tp JOIN rooms r ON r.id=tp.room_id WHERE tp.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(p[0]), t.id) || bad('ไม่พบหัวข้อ', 404); run('UPDATE assignments SET topic_id=NULL WHERE topic_id=?', x.id); run('DELETE FROM topics WHERE id=?', x.id); return {}; }, T);
  on('DELETE', '/api/assignments/:n', ({ t, p }) => { const a = myA(t, p[0]), f = [...filesOf('a.id', a.id), ...matsOf('a.id', a.id)], w = asgSt(a); run('DELETE FROM assignments WHERE id=?', a.id); rm(f); spub(w, { t: 'asg', id: a.id, del: 1 }); return {}; }, T);
  on('POST', '/api/assignments/:n/remind', ({ t, p }) => { const a = myA(t, p[0]), r = myRoom(t, a.room_id); if (!missing(a).length) bad('งานนี้ส่งครบทุกคนแล้ว'); if (!r.group_id && r.mode !== 'dm') bad('ยังไม่ได้ผูกกลุ่ม LINE ใช้ปุ่มคัดลอกแทนได้'); if (!one(`SELECT 1 FROM outbox WHERE assignment_id=? AND kind='remind' AND state IN('wait','busy') AND at<=?`, a.id, now())) queue(r, a, 'remind', now()); return {}; }, { ...W, after: 1 });
  const rubOf = a => { try { return a.rubric ? JSON.parse(a.rubric) : null; } catch { return null; } };
  on('POST', '/api/assignments/:n/grade', ({ t, p, b }) => tx(() => {
    const a = myA(t, p[0]), s0 = mySt(t, b.student); if (s0.room_id !== a.room_id) bad('ไม่พบนักเรียน', 404); const g = grp(s0, a), s = g.rep;
    if (b.status === 'none') { const f = all('SELECT f.disk FROM files f JOIN subs b ON b.id=f.sub_id WHERE b.assignment_id=? AND b.student_id IN (' + g.ids.join(',') + ')', a.id); for (const id of g.ids) { run('DELETE FROM subs WHERE assignment_id=? AND student_id=?', a.id, id); unearn(id, a.id); hist(a, id, 'deleted', 't'); } rm(f); subEv(s0, a, 'grade'); spub(g.ids, { t: 'sub', a: a.id, kind: 'none' }); return {}; }
    if (!['sent', 'graded', 'redo'].includes(b.status)) bad('สถานะไม่ถูกต้อง');
    if (one(`SELECT 1 FROM subs WHERE assignment_id=? AND student_id=? AND status='draft'`, a.id, s.id)) bad(`${s0.no}. ${s0.name} ยกเลิกการส่งงานนี้แล้ว กำลังแก้ไข รอให้นักเรียนกดส่งอีกครั้งก่อนตรวจ`, 409);
    let sc = b.score === '' || b.score == null ? null : Number(b.score), rub = null; const R = rubOf(a);
    if (R && Array.isArray(b.rubric)) { if (b.rubric.length !== R.crit.length) bad('เกณฑ์ไม่ตรงกับงานนี้ ลองเปิดหน้าใหม่');
      rub = b.rubric.map((v, i) => v == null || v === '' ? null : Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) < R.crit[i].lv.length ? Number(v) : bad('ระดับคะแนนไม่ถูกต้อง'));
      if (sc === null && rub.some(v => v !== null)) sc = rub.reduce((x, v, i) => x + (v === null ? 0 : R.crit[i].lv[v].p), 0); }
    if (sc !== null && !(sc >= 0 && sc <= a.max)) bad(`คะแนนต้องอยู่ระหว่าง 0 ถึง ${a.max}`); if (b.status === 'graded' && sc === null) bad('กรุณาใส่คะแนน');
    const prev = one('SELECT status FROM subs WHERE assignment_id=? AND student_id=?', a.id, s.id)?.status, fb = str(b.feedback, 2000, 'ความเห็น', false);
    for (const id of g.ids) { run(`INSERT INTO subs(assignment_id,student_id,status,score,feedback,at,rubric) VALUES(?,?,?,?,?,?,?) ON CONFLICT(assignment_id,student_id) DO UPDATE SET status=excluded.status,score=excluded.score,feedback=excluded.feedback,rubric=excluded.rubric`, a.id, id, b.status, sc, fb, now(), rub ? JSON.stringify(rub) : null);
      if (b.status !== prev || b.status === 'graded') hist(a, id, { graded: 'graded', redo: 'redo', sent: 'received' }[b.status], 't', b.status === 'graded' ? sc : b.status === 'redo' ? clip(fb, 120) : null); }
    subEv(s0, a, 'grade');
    if (b.status !== prev && b.status !== 'sent') { spub(g.ids, { t: 'sub', a: a.id, kind: b.status, title: a.title }); pushTo({ students: g.ids }, b.status === 'graded' ? { title: '✅ ครูตรวจงานแล้ว', body: `“${clip(a.title, 70)}” ตรวจเรียบร้อยแล้ว`, tag: 'g' + a.id, url: '/s' } : { title: '✏️ ครูส่งงานกลับให้แก้', body: `“${clip(a.title, 60)}”${fb ? ' · ' + clip(fb, 80) : ''}`, tag: 'g' + a.id, url: '/s', urgent: true }); }
    return { score: sc };
  }), W);
  on('GET', '/api/rooms/:n/attendance/(\\d{4}-\\d\\d-\\d\\d)', ({ t, p }) => { const r = myRoom(t, p[0]); return Object.fromEntries(all('SELECT student_id,status FROM attendance WHERE room_id=? AND date=?', r.id, p[1]).map(x => [x.student_id, x.status])); }, T);
  on('PUT', '/api/rooms/:n/attendance/(\\d{4}-\\d\\d-\\d\\d)', ({ t, p, b }) => tx(() => { const r = myRoom(t, p[0]); if (!isDate(p[1])) bad('วันที่ไม่ถูกต้อง'); for (const [id, s] of Object.entries(b)) { if (mySt(t, id).room_id !== r.id) bad('ไม่พบนักเรียน'); if (!s) run('DELETE FROM attendance WHERE date=? AND student_id=?', p[1], Number(id)); else if ('plsa'.includes(s) && s.length === 1) run('INSERT OR REPLACE INTO attendance VALUES(?,?,?,?)', r.id, p[1], Number(id), s); } return {}; }), W);
  on('POST', '/api/rooms/:n/qr', ({ t, p }) => { const id = rnd(9); run('INSERT INTO qr VALUES(?,?,?,?,?)', id, myRoom(t, p[0]).id, today(), rnd(24), ms() + 36e5); return { id }; }, W);
  on('GET', '/api/qr/:k', ({ t, p }) => { const x = one('SELECT q.* FROM qr q JOIN rooms r ON r.id=q.room_id WHERE q.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?) AND q.exp>?', p[0], t.id, ms()) || bad('QR หมดอายุแล้ว', 404); return { url: `${cfg.base}/c/${x.id}/${qrTok(x.secret, step())}`, left: 1e4 - ms() % 1e4, n: one(`SELECT count(*) n FROM attendance WHERE room_id=? AND date=? AND status='p'`, x.room_id, x.date).n }; }, T);
  on('POST', '/api/checkin', ({ b, req }) => {
    const x = one('SELECT * FROM qr WHERE id=? AND exp>?', String(b.id), ms()); if (!x || ![0, 1, 2].some(i => same(qrTok(x.secret, step() - i), String(b.tok)))) bad('QR หมดอายุแล้ว สแกนใหม่อีกครั้ง');
    const s = (cookies(req).stu || '').split('.').map(k => one('SELECT * FROM students WHERE key=? AND room_id=?', k, x.room_id)).find(Boolean); if (!s) bad('เครื่องนี้ยังไม่รู้จักหนู เปิดลิงก์ส่งงานของห้องแล้วใส่รหัสประจำตัวก่อน แล้วสแกนใหม่');
    run(`INSERT INTO attendance VALUES(?,?,?,'p') ON CONFLICT DO NOTHING`, x.room_id, x.date, s.id); return { name: s.name, no: s.no };
  });
  // ===== คะแนนความประพฤติ (ให้/หักคะแนน) =====
  const ptsOf = sid => { const x = one('SELECT coalesce(sum(delta),0) n,count(*) c FROM bpts WHERE student_id=?', sid); return x.c ? { n: x.n, recent: all('SELECT delta d,reason,at FROM bpts WHERE student_id=? ORDER BY id DESC LIMIT 8', sid) } : null; };
  on('POST', '/api/rooms/:n/points', ({ t, p, b }) => tx(() => { const r = myRoom(t, p[0]), d = Number(b.delta); if (!Number.isInteger(d) || !d || Math.abs(d) > 10) bad('คะแนนต้องอยู่ระหว่าง -10 ถึง +10 และไม่เป็น 0');
    const ids = [...new Set((Array.isArray(b.students) ? b.students : []).map(Number))].slice(0, 80); if (!ids.length) bad('เลือกนักเรียนอย่างน้อย 1 คน');
    const ok = all(`SELECT id FROM students WHERE room_id=? AND id IN (${ids.map(() => '?').join(',')})`, r.id, ...ids).map(x => x.id); if (ok.length !== ids.length) bad('ไม่พบนักเรียนบางคน', 404);
    const why = str(b.reason, 60, 'เหตุผล', false), at = now(), out = []; limit('bp' + t.id, 600, 36e5);
    for (const sid of ok) out.push(Number(run('INSERT INTO bpts(room_id,student_id,delta,reason,by_id,at) VALUES(?,?,?,?,?,?)', r.id, sid, d, why, t.id, at).lastInsertRowid));
    spub(ok, { t: 'pts', d, reason: why }); tpub(r.id, { t: 'pts' });
    return { ids: out, bsum: Object.fromEntries(all(`SELECT student_id s,sum(delta) n,sum(delta>0) p,sum(delta<0) m FROM bpts WHERE room_id=? AND student_id IN (${ok.map(() => '?').join(',')}) GROUP BY student_id`, r.id, ...ok).map(x => [x.s, [x.n, x.p, x.m]])) }; }), W);
  on('GET', '/api/rooms/:n/points', ({ t, p, url }) => { const r = myRoom(t, p[0]), sid = Number(url.searchParams.get('s')) || 0;
    return all(`SELECT b.id,b.student_id s,b.delta,b.reason,b.at,coalesce(t.name,'') by_name FROM bpts b LEFT JOIN teachers t ON t.id=b.by_id WHERE b.room_id=? ${sid ? 'AND b.student_id=?' : ''} ORDER BY b.id DESC LIMIT 200`, r.id, ...(sid ? [sid] : [])); }, T);
  on('DELETE', '/api/points/:n', ({ t, p }) => { const x = one('SELECT b.* FROM bpts b JOIN rooms r ON r.id=b.room_id WHERE b.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(p[0]), t.id) || bad('ไม่พบรายการนี้', 404);
    run('DELETE FROM bpts WHERE id=?', x.id); spub([x.student_id], { t: 'pts', d: 0 }); tpub(x.room_id, { t: 'pts' }); return {}; }, W);
  // ===== ครูร่วมสอน =====
  const teachersOf = roomId => all(`SELECT t.id,t.name,t.email,t.avatar,x.role FROM roomt x JOIN teachers t ON t.id=x.teacher_id WHERE x.room_id=? ORDER BY x.role='owner' DESC, x.at`, roomId).map(x => ({ ...x, avatar: x.avatar ? '/avatar/' + x.avatar : null }));
  const addCo = (r, x, by) => { if (one('SELECT 1 FROM roomt WHERE room_id=? AND teacher_id=?', r.id, x.id)) bad(`${x.name} อยู่ในห้องนี้แล้ว`);
    if (one('SELECT count(*) n FROM roomt WHERE room_id=?', r.id).n >= 10) bad('ห้องหนึ่งมีครูได้สูงสุด 10 คน');
    run("INSERT INTO roomt(room_id,teacher_id,role,at) VALUES(?,?,'co',?)", r.id, x.id, now()); tpub(r.id, { t: 'teachers' });
    pushTo({ teacher: x.id }, { title: '👩‍🏫 คุณได้เป็นครูร่วมสอน', body: `${clip(by.name, 40)} เพิ่มคุณเข้าห้อง “${clip(r.name, 50)}”`, tag: 'co' + r.id, url: `/app#/r/${r.id}` }); };
  on('GET', '/api/rooms/:n/teachers', ({ t, p }) => teachersOf(myRoom(t, p[0]).id), T);
  on('POST', '/api/rooms/:n/teachers', ({ t, p, b }) => { const r = ownRoom(t, p[0]), em = str(b.email, 200, 'อีเมล').toLowerCase(); limit('co' + t.id, 30, 36e5);
    const x = one('SELECT * FROM teachers WHERE lower(email)=? AND suspended=0', em) || bad('ยังไม่มีบัญชีครูที่ใช้อีเมลนี้ ส่งลิงก์เชิญให้สมัครแล้วกดเข้าร่วมแทน', 404);
    addCo(r, x, t); return teachersOf(r.id); }, W);
  on('POST', '/api/rooms/:n/tinvite', ({ t, p }) => { const r = ownRoom(t, p[0]); run('DELETE FROM tinvites WHERE room_id=? OR exp<?', r.id, ms()); const code = rnd(18);
    run('INSERT INTO tinvites VALUES(?,?,?,?)', code, r.id, t.id, ms() + 7 * 864e5); return { url: `${cfg.base}/app#/tjoin/${code}`, exp: ms() + 7 * 864e5 }; }, W);
  on('DELETE', '/api/rooms/:n/tinvite', ({ t, p }) => { const r = ownRoom(t, p[0]); run('DELETE FROM tinvites WHERE room_id=?', r.id); return {}; }, W);
  on('GET', '/api/tjoin/:k', ({ t, p }) => { const v = one('SELECT v.*,r.name room,o.name owner FROM tinvites v JOIN rooms r ON r.id=v.room_id JOIN teachers o ON o.id=r.teacher_id WHERE v.code=? AND v.exp>?', p[0], ms()) || bad('ลิงก์เชิญหมดอายุหรือถูกยกเลิกแล้ว ขอลิงก์ใหม่จากครูเจ้าของห้อง', 404);
    return { room: v.room, owner: v.owner, id: v.room_id, joined: canRoom(t.id, v.room_id) }; }, T);
  on('POST', '/api/tjoin/:k', ({ t, p }) => { const v = one('SELECT * FROM tinvites WHERE code=? AND exp>?', p[0], ms()) || bad('ลิงก์เชิญหมดอายุหรือถูกยกเลิกแล้ว ขอลิงก์ใหม่จากครูเจ้าของห้อง', 404);
    const r = one('SELECT * FROM rooms WHERE id=?', v.room_id); if (!canRoom(t.id, r.id)) addCo(r, t, one('SELECT * FROM teachers WHERE id=?', r.teacher_id)); return { id: r.id }; }, W);
  on('DELETE', '/api/rooms/:n/teachers/:n', ({ t, p }) => { const r = myRoom(t, p[0]), tid = Number(p[1]);
    if (tid === r.teacher_id) bad('เอาครูเจ้าของห้องออกไม่ได้'); if (tid !== t.id && r.teacher_id !== t.id) bad('เฉพาะครูเจ้าของห้องเท่านั้น', 403);
    if (!run('DELETE FROM roomt WHERE room_id=? AND teacher_id=?', r.id, tid).changes) bad('ไม่พบครูคนนี้ในห้อง', 404); tpub(r.id, { t: 'teachers' }); return { left: tid === t.id }; }, T);
  // ===== สมุดคะแนนรวมทั้งเทอม =====
  const GB0 = { cats: [], map: {}, zero: 1, scale: 'th8' };
  function gbOf(r) { try { return { ...GB0, ...JSON.parse(r.gb || '{}') }; } catch { return { ...GB0 }; } }
  on('PUT', '/api/rooms/:n/gb', ({ t, p, b }) => {
    const r = myRoom(t, p[0]), ids = new Set();
    const cats = (Array.isArray(b.cats) ? b.cats : []).slice(0, 12).map((c, i) => { const id = /^[a-z0-9]{1,8}$/.test(c?.id) && !ids.has(c.id) ? c.id : 'c' + rnd(4).toLowerCase().replace(/[^a-z0-9]/g, 'x'); ids.add(id);
      const w = Number(c?.w); if (!(w >= 0 && w <= 100)) bad(`น้ำหนักหมวดที่ ${i + 1} ต้องอยู่ระหว่าง 0 ถึง 100`); return { id, name: str(c?.name, 40, `ชื่อหมวดที่ ${i + 1}`), w, ...(c?.src === 'att' && { src: 'att' }) }; });
    if (cats.filter(c => c.src === 'att').length > 1) bad('มีหมวดคะแนนเข้าเรียนได้หมวดเดียว');
    const okA = new Set(all('SELECT id FROM assignments WHERE room_id=?', r.id).map(x => 'a' + x.id)), okC = new Set([...cats.filter(c => !c.src).map(c => c.id), 'x']), map = {};
    for (const [k, v] of Object.entries(b.map && typeof b.map === 'object' ? b.map : {})) if (okA.has(k) && okC.has(v)) map[k] = v;
    const gb = { cats, map, zero: b.zero ? 1 : 0, scale: b.scale === 'none' ? 'none' : 'th8' };
    tx(() => { run('UPDATE rooms SET gb=? WHERE id=?', JSON.stringify(gb), r.id); for (const c of all('SELECT id,cat FROM gcols WHERE room_id=?', r.id)) if (c.cat && !okC.has(c.cat)) run('UPDATE gcols SET cat=NULL WHERE id=?', c.id); });
    tpub(r.id, { t: 'gb' }); return gb;
  }, W);
  const myCol = (t, id) => one('SELECT c.* FROM gcols c JOIN rooms r ON r.id=c.room_id WHERE c.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(id), t.id) || bad('ไม่พบคอลัมน์คะแนนนี้', 404);
  const colIn = (b, r) => { const max = Number(b.max); if (!(max > 0 && max <= 1000)) bad('คะแนนเต็มต้องอยู่ระหว่าง 1 ถึง 1000');
    const cat = b.cat == null || b.cat === '' ? null : gbOf(r).cats.some(c => c.id === b.cat && !c.src) || b.cat === 'x' ? b.cat : bad('ไม่พบหมวดคะแนนนี้'); return { name: str(b.name, 60, 'ชื่อคอลัมน์'), max, cat }; };
  on('POST', '/api/rooms/:n/gcols', ({ t, p, b }) => { const r = myRoom(t, p[0]), c = colIn(b, r);
    if (one('SELECT count(*) n FROM gcols WHERE room_id=?', r.id).n >= 60) bad('เพิ่มคอลัมน์คะแนนได้สูงสุด 60 คอลัมน์ต่อห้อง');
    const id = Number(run('INSERT INTO gcols(room_id,name,max,cat,pos,at) VALUES(?,?,?,?,(SELECT coalesce(max(pos),0)+1 FROM gcols WHERE room_id=?),?)', r.id, c.name, c.max, c.cat, r.id, now()).lastInsertRowid);
    tpub(r.id, { t: 'gb' }); return one('SELECT id,name,max,cat,pos FROM gcols WHERE id=?', id); }, W);
  on('PATCH', '/api/gcols/:n', ({ t, p, b }) => { const c0 = myCol(t, p[0]), r = one('SELECT * FROM rooms WHERE id=?', c0.room_id), c = colIn({ name: c0.name, max: c0.max, cat: c0.cat, ...b }, r);
    const over = one('SELECT max(score) m FROM gscores WHERE col_id=?', c0.id).m; if (over != null && over > c.max) bad(`มีคะแนนที่บันทึกไว้แล้วสูงสุด ${over} คะแนนเต็มต้องไม่น้อยกว่านี้`);
    run('UPDATE gcols SET name=?,max=?,cat=? WHERE id=?', c.name, c.max, c.cat, c0.id); tpub(r.id, { t: 'gb' }); return one('SELECT id,name,max,cat,pos FROM gcols WHERE id=?', c0.id); }, W);
  on('DELETE', '/api/gcols/:n', ({ t, p }) => { const c = myCol(t, p[0]); run('DELETE FROM gcols WHERE id=?', c.id); tpub(c.room_id, { t: 'gb' }); return {}; }, W);
  // ใส่คะแนนทีละช่องจากสมุดคะแนน (เงียบ ไม่ล้างความเห็นเดิม)
  on('PUT', '/api/rooms/:n/gscore', ({ t, p, b }) => tx(() => {
    const r = myRoom(t, p[0]), s0 = mySt(t, b.student); if (s0.room_id !== r.id) bad('ไม่พบนักเรียน', 404);
    const sc = b.score === '' || b.score == null ? null : Number(b.score);
    if (b.col) { const c = myCol(t, b.col); if (c.room_id !== r.id) bad('ไม่พบคอลัมน์คะแนนนี้', 404); if (sc !== null && !(sc >= 0 && sc <= c.max)) bad(`คะแนนต้องอยู่ระหว่าง 0 ถึง ${c.max}`);
      if (sc === null) run('DELETE FROM gscores WHERE col_id=? AND student_id=?', c.id, s0.id); else run('INSERT INTO gscores VALUES(?,?,?) ON CONFLICT(col_id,student_id) DO UPDATE SET score=excluded.score', c.id, s0.id, sc);
      tpub(r.id, { t: 'gb' }); return { col: c.id, student: s0.id, score: sc }; }
    const a = myA(t, b.a); if (a.room_id !== r.id) bad('ไม่พบงานนี้', 404); if (sc !== null && !(sc >= 0 && sc <= a.max)) bad(`คะแนนต้องอยู่ระหว่าง 0 ถึง ${a.max}`);
    if (a.assign_all === 0 && !one('SELECT 1 FROM assignees WHERE assignment_id=? AND student_id=?', a.id, s0.id)) bad('นักเรียนคนนี้ไม่ได้รับมอบหมายงานนี้');
    const g = grp(s0, a), cur = one('SELECT * FROM subs WHERE assignment_id=? AND student_id=?', a.id, g.rep.id);
    if (cur?.status === 'draft') bad(`${s0.no}. ${s0.name} ยกเลิกการส่งงานนี้แล้ว กำลังแก้ไข รอให้นักเรียนกดส่งอีกครั้งก่อนตรวจ`, 409);
    if (sc === null) { if (!cur || cur.status !== 'graded') return { a: a.id, student: s0.id, score: null };
      const empty = !cur.text && !cur.links && !cur.mark && !one('SELECT 1 FROM files WHERE sub_id=?', cur.id);
      for (const id of g.ids) { if (empty) run('DELETE FROM subs WHERE assignment_id=? AND student_id=?', a.id, id); else run(`UPDATE subs SET status='sent',score=NULL WHERE assignment_id=? AND student_id=?`, a.id, id); hist(a, id, empty ? 'deleted' : 'received', 't'); }
      subEv(s0, a, 'grade'); return { a: a.id, student: s0.id, score: null }; }
    const first = cur?.status !== 'graded';
    for (const id of g.ids) { run(`INSERT INTO subs(assignment_id,student_id,status,score,at) VALUES(?,?,'graded',?,?) ON CONFLICT(assignment_id,student_id) DO UPDATE SET status='graded',score=excluded.score`, a.id, id, sc, now()); hist(a, id, 'graded', 't', sc); }
    subEv(s0, a, 'grade');
    if (first) { spub(g.ids, { t: 'sub', a: a.id, kind: 'graded', title: a.title }); pushTo({ students: g.ids }, { title: '✅ ครูตรวจงานแล้ว', body: `“${clip(a.title, 70)}” ตรวจเรียบร้อยแล้ว`, tag: 'g' + a.id, url: '/s' }); }
    return { a: a.id, student: s0.id, score: sc };
  }), W);
  // ภาพตัวอย่างไฟล์ใน Google Drive (PDF, Word, PowerPoint, วิดีโอ) เก็บแคชไว้ในเครื่อง
  const thumbs = path.join(cfg.dir, 'thumbs'); fs.mkdirSync(thumbs, { recursive: true });
  on('GET', '/thumb/:n', async ({ p, req, res, url }) => {
    const f = one('SELECT f.*,b.student_id,b.assignment_id,r.teacher_id,r.id room_id FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments a ON a.id=b.assignment_id JOIN rooms r ON r.id=a.room_id WHERE f.id=?', Number(p[0])), k = url.searchParams.get('k'), ks = k && one('SELECT id FROM students WHERE key=?', k)?.id;
    if (!f || !(canRoom(getT(req)?.id, f.room_id) || (ks && (ks === f.student_id || groupIds(one('SELECT * FROM assignments WHERE id=?', f.assignment_id), ks).includes(f.student_id))))) bad('ไม่พบไฟล์', 404);
    if (!f.drive_id) bad('ไม่มีภาพตัวอย่าง', 404);
    const fp = path.join(thumbs, sha(f.drive_id).slice(0, 32) + '.jpg'), out = buf => { res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': buf.length, 'cache-control': 'private, max-age=86400' }); res.end(buf); };
    try { return out(fs.readFileSync(fp)); } catch {}
    const t = one('SELECT * FROM teachers WHERE id=?', f.teacher_id); if (!driveOn(t)) bad('ไม่มีภาพตัวอย่าง', 404);
    limit('th' + f.teacher_id, 300, 36e5);
    let buf; try { const j = await (await gReq(t, `${cfg.gApi}/drive/v3/files/${encodeURIComponent(f.drive_id)}?fields=thumbnailLink`)).json();
      if (!j.thumbnailLink) bad('ไม่มีภาพตัวอย่าง', 404);
      const u = new URL(j.thumbnailLink); if (!/(^|\.)(googleusercontent\.com|google\.com)$/.test(u.hostname) && !(cfg.gApi.startsWith('http://') && u.origin === new URL(cfg.gApi).origin)) bad('ไม่มีภาพตัวอย่าง', 404);
      const r = await gReq(t, j.thumbnailLink.replace(/=s\d+$/, '=s640')); if (!/^image\//.test(r.headers.get('content-type') || '')) bad('ไม่มีภาพตัวอย่าง', 404);
      buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 3e6) bad('ไม่มีภาพตัวอย่าง', 404);
    } catch (e) { if (e instanceof Err) throw e; bad('ไม่มีภาพตัวอย่าง', 404); }
    try { fs.writeFileSync(fp, buf); } catch {} out(buf);
  });
  on('GET', '/api/rooms/:n/export.csv', ({ t, p, res }) => {
    const r = myRoom(t, p[0]), as = all('SELECT * FROM assignments WHERE room_id=? ORDER BY due', r.id), m = new Map(all('SELECT b.* FROM subs b JOIN assignments a ON a.id=b.assignment_id WHERE a.room_id=?', r.id).map(b => [b.assignment_id + '_' + b.student_id, b]));
    const c = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    const rows = [['เลขที่', 'รหัสประจำตัว', 'ชื่อ-นามสกุล', ...as.map(a => `${a.title} (${a.max})`), 'รวม', 'มา', 'สาย', 'ลา', 'ขาด']];
    for (const s of all('SELECT * FROM students WHERE room_id=? ORDER BY no', r.id)) { const g = as.map(a => m.get(a.id + '_' + s.id)), at = all('SELECT status,count(*) n FROM attendance WHERE student_id=? GROUP BY status', s.id), n = k => at.find(x => x.status === k)?.n || 0; rows.push([s.no, s.code, s.name, ...g.map(b => !b || b.status === 'draft' ? 'ยังไม่ส่ง' : b.status === 'graded' ? b.score : b.status === 'redo' ? 'ให้แก้' : 'รอตรวจ'), g.reduce((x, b) => x + (b?.status === 'graded' ? b.score : 0), 0), n('p'), n('l'), n('s'), n('a')]); }
    res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="scores.csv"; filename*=UTF-8''${encodeURIComponent('คะแนน ' + r.name.replace(/[\\/]/g, '-') + '.csv')}` }); res.end('\ufeff' + rows.map(x => x.map(c).join(',')).join('\r\n'));
  }, T);
  const own = t => t.owner || bad('ไม่มีสิทธิ์', 403);
  on('GET', '/oauth/google/start', ({ t, res }) => {
    if (!cfg.gId || !cfg.gSecret) bad('ผู้ดูแลระบบยังไม่ได้ตั้งค่า Google', 400); const st = rnd(24);
    const q = new URLSearchParams({ client_id: cfg.gId, redirect_uri: cfg.base + '/oauth/google/callback', response_type: 'code', scope: 'openid email https://www.googleapis.com/auth/drive.file', access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state: st, login_hint: t.g_email || t.email });
    res.writeHead(302, { location: `${cfg.gAuth}?${q}`, 'set-cookie': setCookie('gst', st, 900), 'cache-control': 'no-store' }); res.end();
  }, T);
  on('GET', '/oauth/google/callback', async ({ req, res, url }) => {
    const back = q => { res.writeHead(302, { location: '/app#/drive?' + q, 'set-cookie': setCookie('gst', '', 0), 'cache-control': 'no-store' }); res.end(); };
    const t = getT(req); if (!t) return back('err=login');
    const st = cookies(req).gst; if (!st || !same(st, url.searchParams.get('state') || '')) return back('err=state');
    if (url.searchParams.get('error') || !url.searchParams.get('code')) return back('err=denied');
    let j; try { const r = await fetch(cfg.gToken, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: url.searchParams.get('code'), client_id: cfg.gId, client_secret: cfg.gSecret, redirect_uri: cfg.base + '/oauth/google/callback', grant_type: 'authorization_code' }) }); j = await r.json(); if (!r.ok) throw new Error(j.error); } catch (e) { console.error('เชื่อม Google ไม่สำเร็จ:', e.message); return back('err=token'); }
    if (!String(j.scope || '').includes('/auth/drive.file')) return back('err=scope');
    if (!j.refresh_token) return back('err=token');
    let email = ''; try { email = JSON.parse(Buffer.from(String(j.id_token).split('.')[1], 'base64url')).email || ''; } catch {}
    run('UPDATE teachers SET g_refresh=?,g_email=?,g_ok=1 WHERE id=?', enc(j.refresh_token), email.slice(0, 200), t.id); run('DELETE FROM gfolders WHERE teacher_id=?', t.id);
    gTokens.set(t.id, { tok: j.access_token, exp: Date.now() + ((j.expires_in || 3600) - 120) * 1000 });
    try { await rootF(one('SELECT * FROM teachers WHERE id=?', t.id)); } catch (e) { console.error('สร้างโฟลเดอร์ใน Drive ไม่สำเร็จ:', e.message); }
    back('ok=1');
  });
  on('POST', '/api/google/disconnect', async ({ t }) => { if (t.g_refresh) { try { await fetch(cfg.gRevoke + '?token=' + encodeURIComponent(dec(t.g_refresh)), { method: 'POST', signal: AbortSignal.timeout(10000), headers: { 'content-type': 'application/x-www-form-urlencoded' } }); } catch {} } run('UPDATE teachers SET g_refresh=NULL,g_email=NULL,g_ok=0 WHERE id=?', t.id); run('DELETE FROM gfolders WHERE teacher_id=?', t.id); gTokens.delete(t.id); return {}; }, T);
  on('GET', '/api/owner/overview', ({ t }) => { own(t); const c = q => one(q).n;
    return { teachers: c('SELECT count(*) n FROM teachers WHERE owner=0'), active: c(`SELECT count(*) n FROM teachers WHERE owner=0 AND suspended=0 AND paid_until>='${today()}'`), rooms: c('SELECT count(*) n FROM rooms'), linked: c('SELECT count(*) n FROM rooms WHERE group_id IS NOT NULL'), students: c('SELECT count(*) n FROM students'), assignments: c('SELECT count(*) n FROM assignments'), subs: c('SELECT count(*) n FROM subs'), subs7: c(`SELECT count(*) n FROM subs WHERE at>='${now(-7 * 864e5)}'`), bytes: c('SELECT coalesce(sum(size),0) n FROM files') + c('SELECT coalesce(sum(size),0) n FROM materials'), quota: cfg.quota, line: !!(cfg.token && cfg.secret), google: !!cfg.gId, drives: c('SELECT count(*) n FROM teachers WHERE g_ok=1'), signup: signupMode(), code: inviteCode() || '', trial: trialDays(),
      days: all(`SELECT substr(at,1,10) d, count(*) n FROM subs WHERE at>=? GROUP BY d ORDER BY d`, now(-13 * 864e5).slice(0, 10)) }; }, T);
  on('GET', '/api/owner', ({ t }) => { own(t); return all('SELECT id,name,email,paid_until,created,last_seen,suspended,owner,(SELECT count(*) FROM rooms WHERE teacher_id=t.id) rooms,(SELECT count(*) FROM students s JOIN rooms r ON r.id=s.room_id WHERE r.teacher_id=t.id) students,(SELECT count(*) FROM assignments a JOIN rooms r ON r.id=a.room_id WHERE r.teacher_id=t.id) assignments FROM teachers t ORDER BY owner DESC, id DESC').map(x => ({ ...x, bytes: usage(x.id) })); }, T);
  const tch = id => one('SELECT * FROM teachers WHERE id=?', Number(id)) || bad('ไม่พบบัญชี', 404);
  on('POST', '/api/owner/:n/extend', ({ t, p, b }) => { own(t); const x = tch(p[0]); if (b.until) { if (!isDate(String(b.until))) bad('วันที่ไม่ถูกต้อง'); run('UPDATE teachers SET paid_until=? WHERE id=?', b.until, x.id); return {}; } const d = Number(b.days); if (!Number.isInteger(d) || Math.abs(d) > 3660) bad('จำนวนวันไม่ถูกต้อง'); run('UPDATE teachers SET paid_until=? WHERE id=?', addDay(d > 0 && x.paid_until < today() ? today() : x.paid_until, d), x.id); return {}; }, T);
  on('POST', '/api/owner/:n/suspend', ({ t, p, b }) => { own(t); const x = tch(p[0]); if (x.owner) bad('ระงับบัญชีเจ้าของระบบไม่ได้'); run('UPDATE teachers SET suspended=? WHERE id=?', b.on ? 1 : 0, x.id); if (b.on) run('DELETE FROM sessions WHERE teacher_id=?', x.id); return {}; }, T);
  on('POST', '/api/owner/:n/reset', async ({ t, p }) => { own(t); const pw = rnd(9); if (!run('UPDATE teachers SET pw=? WHERE id=? AND owner=0', await hash(pw), Number(p[0])).changes) bad('ไม่พบบัญชี', 404); run('DELETE FROM sessions WHERE teacher_id=?', Number(p[0])); return { password: pw }; }, T);
  on('DELETE', '/api/owner/:n', ({ t, p }) => { own(t); const x = tch(p[0]); if (x.owner) bad('ลบบัญชีเจ้าของระบบไม่ได้'); const f = [...all('SELECT f.disk FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments a ON a.id=b.assignment_id JOIN rooms r ON r.id=a.room_id WHERE r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', x.id), ...all('SELECT disk FROM materials WHERE teacher_id=? AND disk IS NOT NULL', x.id)]; run('DELETE FROM teachers WHERE id=?', x.id); rm(f); return {}; }, T);
  on('PUT', '/api/owner/settings', ({ t, b }) => { own(t); if (!['open', 'invite', 'closed'].includes(b.signup)) bad('รูปแบบการสมัครไม่ถูกต้อง'); const code = str(b.code, 40, 'รหัสเชิญ', false), trial = Number(b.trial); if (b.signup === 'invite' && !code) bad('กรุณาตั้งรหัสเชิญ'); if (!Number.isInteger(trial) || trial < 0 || trial > 365) bad('วันทดลองต้องอยู่ระหว่าง 0 ถึง 365');
    for (const [k, v] of [['signup', b.signup], ['code', code], ['trial', String(trial)]]) run('INSERT INTO settings VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v); return {}; }, T);
  // นักเรียน
  const stat = b => !b ? 'todo' : b.status === 'graded' ? 'done' : b.status === 'redo' ? 'redo' : b.status === 'draft' ? 'draft' : 'checking';
  // ---------- ความเห็นส่วนตัวในงาน (ครู ↔ นักเรียนรายคน แบบ private comment) ----------
  const cmList = (aid, sid) => all('SELECT id,by,body,at FROM comments WHERE assignment_id=? AND student_id=? ORDER BY id', aid, sid);
  on('GET', '/api/s/:k/:n/comments', ({ p }) => { const s = byKey(p[0]), a = sA(s, p[1]); run(`UPDATE comments SET seen=1 WHERE assignment_id=? AND student_id=? AND by='t'`, a.id, s.id); return { list: cmList(a.id, s.id) }; });
  on('POST', '/api/s/:k/:n/comments', ({ p, b }) => { const s = byKey(p[0]), a = sA(s, p[1]); limit('cm' + s.id, 40, 36e5); const body = str(b.body, 1000, 'ความเห็น'), at = now();
    const id = Number(run(`INSERT INTO comments(assignment_id,student_id,by,body,at) VALUES(?,?,'s',?,?)`, a.id, s.id, body, at).lastInsertRowid);
    tpub(a.room_id, { t: 'cm', a: a.id, s: s.id, no: s.no, name: s.name, title: a.title, body: clip(body, 80) }); const r = one('SELECT teacher_id,name FROM rooms WHERE id=?', a.room_id);
    pushTo({ room: a.room_id }, { title: `💬 ${s.no}. ${s.name}`, body: `${clip(body, 90)} · ${clip(a.title, 40)}`, tag: `cm${a.id}-${s.id}`, url: `/app#/r/${a.room_id}/a/${a.id}?s=${s.id}` }); return { id, at }; });
  on('GET', '/api/assignments/:n/comments', ({ t, p, url }) => { const a = myA(t, p[0]), s = mySt(t, url.searchParams.get('s')); if (s.room_id !== a.room_id) bad('ไม่พบนักเรียน', 404); run(`UPDATE comments SET seen=1 WHERE assignment_id=? AND student_id=? AND by='s'`, a.id, s.id); return { list: cmList(a.id, s.id) }; }, T);
  on('POST', '/api/assignments/:n/comments', ({ t, p, b }) => { const a = myA(t, p[0]), s = mySt(t, b.student); if (s.room_id !== a.room_id) bad('ไม่พบนักเรียน', 404); limit('tcm' + t.id, 300, 36e5); const body = str(b.body, 1000, 'ความเห็น'), at = now();
    const id = Number(run(`INSERT INTO comments(assignment_id,student_id,by,body,at) VALUES(?,?,'t',?,?)`, a.id, s.id, body, at).lastInsertRowid);
    spub([s.id], { t: 'cm', a: a.id, title: a.title }); pushTo({ students: [s.id] }, { title: '💬 ครูตอบความเห็นในงาน', body: `“${clip(a.title, 50)}”: ${clip(body, 80)}`, tag: 'cm' + a.id, url: '/s' }); return { id, at }; }, W);
  // ---------- เกณฑ์ให้คะแนน (rubric) ใช้ซ้ำได้ ----------
  const rubIn = b => { const name = str(b.name, 80, 'ชื่อเกณฑ์'), c = Array.isArray(b.crit) ? b.crit : []; if (!c.length || c.length > 12) bad('เกณฑ์ต้องมี 1 ถึง 12 ข้อ');
    const crit = c.map(x => { const lv = Array.isArray(x?.lv) ? x.lv : []; if (!lv.length || lv.length > 6) bad('แต่ละข้อมีระดับได้ 1 ถึง 6 ระดับ');
      return { n: str(x.n, 80, 'หัวข้อการประเมิน'), d: String(x.d || '').trim().slice(0, 300), lv: lv.map(l => { const p = Number(l?.p); if (!(p >= 0 && p <= 1000)) bad('คะแนนแต่ละระดับต้องอยู่ระหว่าง 0 ถึง 1000'); return { l: str(l.l, 60, 'ชื่อระดับ'), p }; }) }; });
    return { name, crit }; };
  const rubTotal = R => R.crit.reduce((x, c) => x + Math.max(...c.lv.map(l => l.p)), 0);
  const rubOut = r => { const R = { name: r.name, crit: JSON.parse(r.crit) }; return { id: r.id, ...R, total: rubTotal(R) }; };
  const myRub = (t, id) => one('SELECT * FROM rubrics WHERE id=? AND teacher_id=?', Number(id), t.id) || bad('ไม่พบเกณฑ์นี้', 404);
  on('GET', '/api/rubrics', ({ t }) => all('SELECT * FROM rubrics WHERE teacher_id=? ORDER BY id DESC', t.id).map(rubOut), T);
  on('POST', '/api/rubrics', ({ t, b }) => { if (one('SELECT count(*) n FROM rubrics WHERE teacher_id=?', t.id).n >= 200) bad('มีเกณฑ์ครบ 200 ชุดแล้ว ลบชุดที่ไม่ใช้ก่อน'); const R = rubIn(b); return rubOut(one('SELECT * FROM rubrics WHERE id=?', Number(run('INSERT INTO rubrics(teacher_id,name,crit,at) VALUES(?,?,?,?)', t.id, R.name, JSON.stringify(R.crit), ms()).lastInsertRowid))); }, W);
  on('PATCH', '/api/rubrics/:n', ({ t, p, b }) => { const r = myRub(t, p[0]), R = rubIn(b); run('UPDATE rubrics SET name=?,crit=? WHERE id=?', R.name, JSON.stringify(R.crit), r.id); return rubOut(one('SELECT * FROM rubrics WHERE id=?', r.id)); }, W);
  on('DELETE', '/api/rubrics/:n', ({ t, p }) => { run('DELETE FROM rubrics WHERE id=?', myRub(t, p[0]).id); return {}; }, W);
  on('PUT', '/api/assignments/:n/rubric', ({ t, p, b }) => tx(() => { const a = myA(t, p[0]);
    if (b.rubric == null) { run('UPDATE assignments SET rubric=NULL WHERE id=?', a.id); return { rubric: null }; }
    const R = b.rubric === 'own' ? rubIn(b) : (() => { const r = myRub(t, b.rubric); return { name: r.name, crit: JSON.parse(r.crit) }; })(), tot = rubTotal(R);
    if (tot > 1000) bad('คะแนนรวมของเกณฑ์ต้องไม่เกิน 1000'); run('UPDATE assignments SET rubric=?,max=CASE WHEN ? THEN ? ELSE max END WHERE id=?', JSON.stringify(R), b.setMax === false ? 0 : 1, tot, a.id);
    spub(asgSt(a), { t: 'asg', id: a.id, edit: 1 }); return { rubric: R, max: b.setMax === false ? a.max : tot }; }), W);
  // ---------- แบ่งกลุ่ม (ใช้กับงานกลุ่ม ส่งงานชิ้นเดียวกันทั้งกลุ่ม) ----------
  const gsetOut = g => ({ id: g.id, name: g.name, groups: all('SELECT id,name,no FROM sgroups WHERE set_id=? ORDER BY no,id', g.id).map(x => ({ ...x, members: all('SELECT m.student_id FROM gmembers m JOIN students s ON s.id=m.student_id WHERE m.group_id=? ORDER BY s.no', x.id).map(y => y.student_id) })), used: one('SELECT count(*) n FROM assignments WHERE gset_id=?', g.id).n });
  const myGset = (t, id) => one('SELECT g.* FROM gsets g JOIN rooms r ON r.id=g.room_id WHERE g.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(id), t.id) || bad('ไม่พบชุดกลุ่มนี้', 404);
  const gsetSave = (r, setId, b) => { const gs = Array.isArray(b.groups) ? b.groups : []; if (gs.length < 1 || gs.length > 60) bad('มีได้ 1 ถึง 60 กลุ่ม'); const seen = new Set();
    run('DELETE FROM sgroups WHERE set_id=?', setId);
    gs.forEach((g, i) => { const mem = [...new Set((Array.isArray(g.members) ? g.members : []).map(Number))]; const gid = Number(run('INSERT INTO sgroups(set_id,name,no) VALUES(?,?,?)', setId, str(g.name || `กลุ่ม ${i + 1}`, 40, 'ชื่อกลุ่ม'), i + 1).lastInsertRowid);
      for (const sid of mem) { if (seen.has(sid)) bad('นักเรียนหนึ่งคนอยู่ได้กลุ่มเดียว'); if (!one('SELECT 1 FROM students WHERE id=? AND room_id=?', sid, r.id)) bad('ไม่พบนักเรียนในห้องนี้'); seen.add(sid); run('INSERT INTO gmembers(set_id,group_id,student_id) VALUES(?,?,?)', setId, gid, sid); } }); };
  on('GET', '/api/rooms/:n/gsets', ({ t, p }) => all('SELECT * FROM gsets WHERE room_id=? ORDER BY id DESC', myRoom(t, p[0]).id).map(gsetOut), T);
  on('POST', '/api/rooms/:n/gsets', ({ t, p, b }) => tx(() => { const r = myRoom(t, p[0]); if (one('SELECT count(*) n FROM gsets WHERE room_id=?', r.id).n >= 50) bad('ห้องนี้มีชุดกลุ่มครบ 50 ชุดแล้ว'); const id = Number(run('INSERT INTO gsets(room_id,name,at) VALUES(?,?,?)', r.id, str(b.name, 60, 'ชื่อชุดกลุ่ม'), ms()).lastInsertRowid); gsetSave(r, id, b); return gsetOut(one('SELECT * FROM gsets WHERE id=?', id)); }), W);
  on('PUT', '/api/gsets/:n', ({ t, p, b }) => tx(() => { const g = myGset(t, p[0]), r = myRoom(t, g.room_id); if (one(`SELECT 1 FROM subs b JOIN assignments a ON a.id=b.assignment_id WHERE a.gset_id=? AND b.status<>'draft'`, g.id)) bad('มีงานกลุ่มที่ส่งแล้ว แก้สมาชิกกลุ่มไม่ได้ สร้างชุดกลุ่มใหม่แทน');
    run('UPDATE gsets SET name=? WHERE id=?', str(b.name, 60, 'ชื่อชุดกลุ่ม'), g.id); gsetSave(r, g.id, b); return gsetOut(one('SELECT * FROM gsets WHERE id=?', g.id)); }), W);
  on('DELETE', '/api/gsets/:n', ({ t, p }) => { const g = myGset(t, p[0]); if (one('SELECT 1 FROM assignments WHERE gset_id=?', g.id)) bad('ชุดกลุ่มนี้ใช้กับงานอยู่ เปลี่ยนงานเป็นงานเดี่ยวหรือลบงานก่อน'); run('DELETE FROM gsets WHERE id=?', g.id); return {}; }, W);
  // ---------- ประวัติการส่ง และความสม่ำเสมอ ----------
  on('GET', '/api/assignments/:n/history', ({ t, p, url }) => { const a = myA(t, p[0]), s = mySt(t, url.searchParams.get('s')); if (s.room_id !== a.room_id) bad('ไม่พบนักเรียน', 404); const ids = groupIds(a, s.id);
    return { list: all(`SELECT h.kind,h.at,h.by,h.note,h.student_id s,st.no,st.name FROM subhist h JOIN students st ON st.id=h.student_id WHERE h.assignment_id=? AND h.student_id IN (${ids.join(',')}) ORDER BY h.id`, a.id).filter((x, i, l) => ids.length < 2 || x.by !== 't' || i === 0 || !(l[i - 1].by === 't' && l[i - 1].at === x.at && l[i - 1].kind === x.kind)) }; }, T);
  on('GET', '/api/students/:n/history', ({ t, p }) => { const s = mySt(t, p[0]), N = now();
    const as = all(`SELECT a.id,a.title,a.due,a.late_ok,b.status,b.at FROM assignments a LEFT JOIN subs b ON b.assignment_id=a.id AND b.student_id=? WHERE a.room_id=? AND (a.assign_all<>0 OR EXISTS(SELECT 1 FROM assignees x WHERE x.assignment_id=a.id AND x.student_id=?)) ORDER BY a.due DESC`, s.id, s.room_id, s.id);
    const ev = all(`SELECT h.assignment_id a,h.kind,h.at,h.note,h.by FROM subhist h WHERE h.student_id=? ORDER BY h.id DESC LIMIT 300`, s.id), first = new Map(); for (const e of [...ev].reverse()) if (['turnin', 'done'].includes(e.kind) && !first.has(e.a)) first.set(e.a, e.at);
    const rows = as.map(a => { const sent = a.status && a.status !== 'draft' && a.status !== 'redo', f = first.get(a.id) || (sent ? a.at : null), n = ev.filter(e => e.a === a.id && ['turnin', 'done'].includes(e.kind)).length, u = ev.filter(e => e.a === a.id && e.kind === 'unsubmit').length;
      return { id: a.id, title: a.title, due: a.due, status: !a.status || a.status === 'draft' ? (a.due < N ? 'missing' : 'todo') : a.status, first: f, last: sent ? a.at : null, late: !!(f && f > a.due), turnins: n, unsubmits: u }; });
    const due = rows.filter(r => r.due < N || r.status !== 'todo' && r.status !== 'missing'), sentN = due.filter(r => r.first).length;
    return { student: { id: s.id, no: s.no, name: s.name }, stats: { assigned: rows.length, due: due.length, sent: sentN, ontime: due.filter(r => r.first && !r.late).length, late: due.filter(r => r.late).length, missing: rows.filter(r => r.status === 'missing').length, unsubmits: rows.reduce((x, r) => x + r.unsubmits, 0), rate: due.length ? Math.round(due.filter(r => r.first && !r.late).length / due.length * 100) : null }, rows, events: ev.slice(0, 60) }; }, T);
  // ---------- แจ้งเตือนบนเครื่อง ----------
  const subIn = b => { const x = b?.sub || {}, ep = String(x.endpoint || ''), k = x.keys || {}, p256 = String(k.p256dh || '').replace(/=+$/, ''), au = String(k.auth || '').replace(/=+$/, '');
    if (!URL.canParse(ep) || ep.length > 1000 || !(ep.startsWith('https://') || (cfg.pushAny && ep.startsWith('http://')))) bad('การแจ้งเตือนไม่ถูกต้อง'); if (!cfg.pushAny && !PUSH_HOSTS.test(new URL(ep).hostname)) bad('เบราว์เซอร์นี้ใช้บริการแจ้งเตือนที่ระบบยังไม่รองรับ');
    if (!/^[\w-]{86,88}$/.test(p256) || !/^[\w-]{21,24}$/.test(au)) bad('การแจ้งเตือนไม่ถูกต้อง'); return [ep, p256, au]; };
  const subSave = (who, tid, sid, b) => { const [ep, p256, au] = subIn(b); run('INSERT INTO pushsubs(who,endpoint,p256dh,auth,teacher_id,student_id,at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(endpoint,who) DO UPDATE SET p256dh=excluded.p256dh,auth=excluded.auth,fails=0,at=excluded.at', who, ep, p256, au, tid, sid, ms()); return { ok: 1 }; };
  on('GET', '/api/push/key', () => ({ key: vapid.pub }));
  on('POST', '/api/me/push', ({ t, b }) => { limit('ps' + t.id, 30, 36e5); return subSave('t' + t.id, t.id, null, b); }, T);
  on('DELETE', '/api/me/push', ({ t, b }) => { run('DELETE FROM pushsubs WHERE who=? AND endpoint=?', 't' + t.id, String(b.endpoint || '')); return {}; }, T);
  on('POST', '/api/me/push/test', async ({ t }) => { limit('pt' + t.id, 10, 36e5); return { sent: await pushSend({ teacher: t.id }, { title: '🔔 น้องคำแสด', body: 'การแจ้งเตือนบนเครื่องนี้ใช้งานได้แล้ว', icon: '/icon-192.png', url: '/app', tag: 'test' }) }; }, T);
  on('POST', '/api/s/:k/push', ({ p, b }) => { const s = byKey(p[0]); limit('sps' + s.id, 30, 36e5); return subSave('s' + s.id, null, s.id, b); });
  on('DELETE', '/api/s/:k/push', ({ p, b }) => { const s = byKey(p[0]); run('DELETE FROM pushsubs WHERE who=? AND endpoint=?', 's' + s.id, String(b.endpoint || '')); return {}; });
  on('POST', '/api/s/:k/push/test', async ({ p }) => { const s = byKey(p[0]); limit('spt' + s.id, 10, 36e5); return { sent: await pushSend({ students: [s.id] }, { title: '🔔 น้องคำแสด', body: 'เปิดการแจ้งเตือนแล้ว ครูโพสต์หรือสั่งงานจะเด้งบอกทันที', icon: '/icon-192.png', url: '/s', tag: 'test' }) }; });
  // ---------- ช่องอัปเดตสดของนักเรียน ----------
  on('GET', '/api/s/:k/events', ({ p, req, res }) => { const s = byKey(p[0]); res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no', connection: 'keep-alive' }); res.write('retry: 3000\n\ndata: {"t":"hello"}\n\n');
    let set = sl.get(s.id); if (!set) sl.set(s.id, set = new Set()); if (set.size >= 6) { const o = set.values().next().value; set.delete(o); try { o.end(); } catch {} } set.add(res);
    const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 25000); hb.unref?.(); req.on('close', () => { clearInterval(hb); set.delete(res); if (!set.size) sl.delete(s.id); }); });
  // ---------- สุขภาพระบบ และสำรองข้อมูลอัตโนมัติ (เจ้าของระบบ) ----------
  const bkDir = path.join(cfg.dir, 'backups'); fs.mkdirSync(bkDir, { recursive: true });
  const bkList = () => fs.readdirSync(bkDir).filter(f => /^khamsaed-\d{4}-\d\d-\d\d(-\d{6})?\.db\.gz$/.test(f)).sort().reverse().map(f => ({ name: f, size: fs.statSync(path.join(bkDir, f)).size }));
  const backup = async (tag) => { const day = today(), name = `khamsaed-${day}${tag ? '-' + new Date().toISOString().slice(11, 19).replace(/:/g, '') : ''}.db.gz`, tmp = path.join(bkDir, `tmp-${rnd(8)}.db`);
    try { db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`); await pipeline(fs.createReadStream(tmp), zlib.createGzip({ level: 6 }), fs.createWriteStream(path.join(bkDir, name)));
      const size = fs.statSync(path.join(bkDir, name)).size; let drive = null;
      const o = one('SELECT * FROM teachers WHERE owner=1 AND g_refresh IS NOT NULL ORDER BY id LIMIT 1'); if (o && driveOn(o)) { try { await gUpload(o, () => folder(o, 'bk', 'สำรองข้อมูลระบบ', () => rootF(o)), name, 'application/gzip', fs.readFileSync(path.join(bkDir, name))); drive = 1; } catch (e) { console.error('ส่งสำรองข้อมูลขึ้น Drive ไม่สำเร็จ:', e.message); drive = 0; } }
      const keep = bkList(), cut = addDay(day, -cfg.backupKeep); for (const f of keep) if (f.name.slice(9, 19) < cut) fs.rmSync(path.join(bkDir, f.name), { force: true });
      const info = { day, at: now(), ts: Date.now(), name, size, ok: 1, drive }; kvSet('backup', JSON.stringify(info)); return info;
    } catch (e) { console.error('สำรองข้อมูลไม่สำเร็จ:', e.message); const info = { day, at: now(), ts: Date.now(), ok: 0, err: e.message.slice(0, 200) }; kvSet('backup', JSON.stringify(info)); throw e; } finally { fs.rmSync(tmp, { force: true }); } };
  const started = Date.now();
  on('GET', '/api/owner/health', ({ t }) => { own(t); const sz = f => { try { return fs.statSync(path.join(cfg.dir, f)).size; } catch { return 0; } }, mem = process.memoryUsage();
    return { uptime: Math.round((Date.now() - started) / 1000), node: process.version, mem: { rss: mem.rss, heap: mem.heapUsed }, db: sz('khamsaed.db') + sz('khamsaed.db-wal'), backup: JSON.parse(kvGet('backup') || 'null'), backups: bkList().slice(0, 20), errors: ERRS.slice(-30).reverse(),
      live: { teachers: [...tl.values()].reduce((x, s) => x + s.size, 0), students: [...sl.values()].reduce((x, s) => x + s.size, 0), worlds: live.size }, push: one('SELECT count(*) n FROM pushsubs').n, counts: { teachers: one('SELECT count(*) n FROM teachers').n, rooms: one('SELECT count(*) n FROM rooms').n, students: one('SELECT count(*) n FROM students').n, subs: one('SELECT count(*) n FROM subs').n } }; }, T);
  on('POST', '/api/owner/backup', async ({ t }) => { own(t); limit('bk' + t.id, 20, 36e5); return await backup(true); }, T);
  on('GET', '/api/owner/backup/:k', ({ t, p, res }) => { own(t); const f = bkList().find(x => x.name.startsWith(p[0] + '.') || x.name === p[0] + '.db.gz') || bad('ไม่พบไฟล์สำรอง', 404);
    res.writeHead(200, { 'content-type': 'application/gzip', 'content-length': f.size, 'content-disposition': `attachment; filename="${f.name}"`, 'cache-control': 'no-store' }); fs.createReadStream(path.join(bkDir, f.name)).pipe(res); }, T);
  on('GET', '/api/events', ({ t, req, res }) => { res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no', connection: 'keep-alive' }); res.write('retry: 3000\n\ndata: {"t":"hello"}\n\n');
    let set = tl.get(t.id); if (!set) tl.set(t.id, set = new Set()); if (set.size >= 12) { const o = set.values().next().value; set.delete(o); try { o.end(); } catch {} } set.add(res);
    const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 25000); hb.unref?.(); req.on('close', () => { clearInterval(hb); set.delete(res); if (!set.size) tl.delete(t.id); }); }, T);
  on('GET', '/api/s/:k', ({ p }) => { const s = byKey(p[0]), r = one('SELECT r.*,t.name teacher,t.avatar FROM rooms r JOIN teachers t ON t.id=r.teacher_id WHERE r.id=?', s.room_id); return { name: s.name, no: s.no, room: s.room, subject: r.subject || '', color: r.color || 0, teacher: r.teacher, avatar: r.avatar ? '/avatar/' + r.avatar : null, roomKey: r.key, now: now(), pts: ptsOf(s.id),
    posts: all('SELECT id,body,pinned,created,edited FROM posts WHERE room_id=? ORDER BY pinned DESC, id DESC LIMIT 100', s.room_id).map(x => ({ ...x, materials: all('SELECT id,kind,url,name,mime FROM materials WHERE post_id=?', x.id) })),
    list: all(`SELECT a.id,a.title,a.detail,a.due,a.max,a.late_ok,a.created,a.rubric,a.gset_id,a.room_id,a.assign_all,tp.name topic,b.id sub,b.status,b.feedback,b.text,b.links,b.at,b.mark FROM assignments a LEFT JOIN topics tp ON tp.id=a.topic_id LEFT JOIN subs b ON b.assignment_id=a.id AND b.student_id=? WHERE a.room_id=? AND (a.assign_all<>0 OR EXISTS(SELECT 1 FROM assignees x WHERE x.assignment_id=a.id AND x.student_id=?)) ORDER BY a.due`, s.id, s.room_id, s.id).map(a => { let x = a; const gi = a.gset_id ? groupIds(a, s.id) : [s.id];
      if (gi[0] !== s.id) { const rb = one('SELECT id sub,status,feedback,text,links,at,mark FROM subs WHERE assignment_id=? AND student_id=?', a.id, gi[0]); x = { ...a, sub: rb?.sub ?? null, status: rb?.status ?? null, feedback: rb?.feedback ?? null, text: rb?.text ?? null, links: rb?.links ?? null, at: rb?.at ?? null, mark: rb?.mark ?? null }; }
      const R = rubOf(a), cm = one(`SELECT count(*) n, sum(by='t' AND seen=0) u FROM comments WHERE assignment_id=? AND student_id=?`, a.id, s.id), gn = a.gset_id && one('SELECT sg.name FROM gmembers m JOIN sgroups sg ON sg.id=m.group_id WHERE m.set_id=? AND m.student_id=?', a.gset_id, s.id);
      return { ...x, gset_id: undefined, room_id: undefined, assign_all: undefined, rubric: R ? { name: R.name, crit: R.crit.map(c => ({ n: c.n, d: c.d, lv: c.lv.map(l => l.l) })) } : null, group: gn ? { name: gn.name, members: all(`SELECT no,name FROM students WHERE id IN (${gi.join(',')}) ORDER BY no`) } : null, cm: { n: cm.n, u: cm.u || 0 },
        status: stat(x.sub && x), feedback: ['redo', 'draft'].includes(x.status) ? x.feedback : '', files: x.sub ? all('SELECT id,name,mime FROM files WHERE sub_id=?', x.sub) : [], materials: all('SELECT id,kind,url,name,mime FROM materials WHERE assignment_id=?', a.id) }; }) }; });
  const sA = (s, id) => one('SELECT * FROM assignments a WHERE id=? AND room_id=? AND (assign_all<>0 OR EXISTS(SELECT 1 FROM assignees x WHERE x.assignment_id=a.id AND x.student_id=?))', Number(id), s.room_id, s.id) || bad('ไม่พบงานนี้', 404);
  on('GET', '/api/r/:k', ({ p }) => { const r = one('SELECT * FROM rooms WHERE key=?', p[0]) || bad('ไม่พบห้องนี้ ขอลิงก์ใหม่จากครู', 404); return { room: r.name, open: active(one('SELECT * FROM teachers WHERE id=?', r.teacher_id)), now: now(), list: all('SELECT id,title,due FROM assignments WHERE room_id=? ORDER BY due', r.id) }; });
  on('POST', '/api/r/:k/who', ({ p, b, req, res, ip }) => {
    limit('wh' + ip, 40, 6e5); const r = one('SELECT * FROM rooms WHERE key=?', p[0]) || bad('ไม่พบห้องนี้', 404), c = String(b.code ?? '').trim().slice(0, 30); if (!c) bad('กรุณาใส่รหัสประจำตัวนักเรียน');
    const s = one('SELECT * FROM students WHERE room_id=? AND lower(code)=lower(?)', r.id, c) || bad(`ไม่พบรหัส ${c} ในห้อง ${r.name} ตรวจรหัสอีกครั้ง หรือแจ้งครู`);
    res.setHeader('set-cookie', stuCookie(req, s.key)); return { no: s.no, name: s.name, key: s.key };
  });
  on('POST', '/api/s/:k/:n/link', ({ p, b }) => tx(() => {
    const s = byKey(p[0]), a = sA(s, p[1]); limit('sl' + s.id, 60, 36e5); const u = str(b.url, 1000, 'ลิงก์'); if (!/^https?:\/\/\S+$/i.test(u) || !URL.canParse(u)) bad('ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://');
    const g = grp(s, a), id = touch(g.rep, a), L = (one('SELECT links FROM subs WHERE id=?', id).links || '').split('\n').filter(Boolean); if (!L.includes(u)) { if (L.length >= 10) bad('แนบลิงก์ได้ไม่เกิน 10 ลิงก์ต่องาน'); L.push(u); }
    run('UPDATE subs SET links=? WHERE id=?', L.join('\n'), id); mirror(a, g); teamEv(a, g, s); return {};
  }));
  const turnIn = (s0, a, mark) => { const g = grp(s0, a), s = g.rep, b = openSub(s, a);
    if (b && !EDIT.includes(b.status)) { if (mark && b.status === 'sent') { run('UPDATE subs SET mark=1 WHERE id=?', b.id); mirror(a, g); } return { already: 1 }; }
    const work = !!b && hasWork(b); if (!mark && !work) bad('ยังไม่มีงานที่แนบ เลือกไฟล์ ใส่ลิงก์ หรือพิมพ์คำตอบก่อนนะ');
    if (!b) run(`INSERT INTO subs(assignment_id,student_id,status,mark,at) VALUES(?,?,'sent',1,?)`, a.id, s.id, now()); else run(`UPDATE subs SET status='sent',at=?,mark=CASE WHEN ? THEN 1 ELSE mark END WHERE id=?`, now(), mark ? 1 : 0, b.id);
    const late = now() > a.due; hist(a, s0.id, work ? 'turnin' : 'done', 's' + s0.id, late ? 'late' : null);
    for (const id of g.ids) earnSub(id === s.id ? s : studentOf(id), a); mirror(a, g); teamEv(a, g, s0);
    queueMicrotask(() => { try { notify(a); } catch (e) { console.error(e.message); } }); subEv(s0, a, 'turnin');
    const r = one('SELECT teacher_id,name FROM rooms WHERE id=?', a.room_id); pushTo({ room: a.room_id }, { title: late ? '📥 มีงานส่ง (ส่งช้า)' : '📥 มีงานส่งใหม่', body: `${s0.no}. ${s0.name} ส่ง “${clip(a.title, 60)}” · ${r.name}`, tag: 'sub' + a.id, url: `/app#/r/${a.room_id}/a/${a.id}` }); return {}; };
  const unsubmit = (s0, a, soft) => { const g = grp(s0, a), s = g.rep, b = one('SELECT * FROM subs WHERE assignment_id=? AND student_id=?', a.id, s.id);
    if (b?.status === 'graded') bad('ครูตรวจงานนี้แล้ว ถ้าต้องการแก้ให้แจ้งครู'); if (!b || b.status !== 'sent') { if (soft) return {}; bad('งานนี้ยังไม่ได้ส่ง', 409); }
    if (!a.late_ok && now() > a.due) bad('เลยกำหนดส่งแล้ว ยกเลิกการส่งไม่ได้ เพราะจะส่งใหม่ไม่ได้ ถ้าต้องแก้ให้แจ้งครู'); openSub(s, a);
    const empty = !hasWork(b); if (empty) run('DELETE FROM subs WHERE id=?', b.id); else run(`UPDATE subs SET status='draft',mark=0 WHERE id=?`, b.id);
    for (const id of g.ids) unearn(id, a.id); mirror(a, g); teamEv(a, g, s0); hist(a, s0.id, 'unsubmit', 's' + s0.id); subEv(s0, a, 'unsubmit'); return { empty }; };
  on('POST', '/api/s/:k/:n/done', ({ p }) => tx(() => { const s = byKey(p[0]); limit('sd' + s.id, 60, 36e5); return turnIn(s, sA(s, p[1]), true); }));
  on('POST', '/api/s/:k/:n/turnin', ({ p }) => tx(() => { const s = byKey(p[0]); limit('ti' + s.id, 60, 36e5); return turnIn(s, sA(s, p[1]), false); }));
  on('POST', '/api/s/:k/:n/unsubmit', ({ p }) => tx(() => { const s = byKey(p[0]); limit('us' + s.id, 20, 864e5); return unsubmit(s, sA(s, p[1])); }));
  on('POST', '/api/s/:k/:n/undo', ({ p }) => tx(() => { const s = byKey(p[0]); limit('us' + s.id, 20, 864e5); return unsubmit(s, sA(s, p[1]), true); }));
  const editSub = (s0, a) => { const g = grp(s0, a), b = openSub(g.rep, a); if (!b || !EDIT.includes(b.status)) bad(b ? SENT_MSG : 'ยังไม่มีงานที่แนบ', 409); if (b.status === 'redo') run(`UPDATE subs SET status='draft' WHERE id=?`, b.id); b.g = g; return b; };
  on('DELETE', '/api/s/:k/:n/file/:n', async ({ p }) => { const s = byKey(p[0]), a = sA(s, p[1]); limit('rf' + s.id, 120, 36e5); let f;
    tx(() => { const b = editSub(s, a); f = one('SELECT * FROM files WHERE id=? AND sub_id=?', Number(p[2]), b.id) || bad('ไม่พบไฟล์นี้', 404); run('DELETE FROM files WHERE id=?', f.id); mirror(a, b.g); teamEv(a, b.g, s); });
    if (f.disk) fs.rm(path.join(files, f.disk), { force: true }, () => {});
    if (f.drive_id) { const t = one('SELECT t.* FROM teachers t JOIN rooms r ON r.teacher_id=t.id WHERE r.id=?', a.room_id); if (driveOn(t)) gReq(t, `${cfg.gApi}/drive/v3/files/${encodeURIComponent(f.drive_id)}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ trashed: true }) }).catch(e => console.error('ย้ายไฟล์ลงถังขยะใน Drive ไม่สำเร็จ:', e.message)); }
    return {}; });
  on('POST', '/api/s/:k/:n/unlink', ({ p, b }) => tx(() => { const s = byKey(p[0]), a = sA(s, p[1]); limit('rf' + s.id, 120, 36e5); const sb = editSub(s, a), u = String(b.url || ''), L = (sb.links || '').split('\n').filter(Boolean);
    if (!L.includes(u)) bad('ไม่พบลิงก์นี้', 404); run('UPDATE subs SET links=? WHERE id=?', L.filter(x => x !== u).join('\n'), sb.id); mirror(a, sb.g); teamEv(a, sb.g, s); return {}; }));
  // นักเรียนเข้าด้วยรหัสประจำตัว: หาว่าอยู่ห้องไหนบ้าง (ห้องของครูทุกคน)
  const classRow = k => one(`SELECT s.id,s.key,s.name,s.no,s.room_id,s.pet,r.game_on,r.mood_on,r.name room,r.subject,r.color,t.name teacher,t.avatar,coalesce(t.school,'') school FROM students s JOIN rooms r ON r.id=s.room_id JOIN teachers t ON t.id=r.teacher_id WHERE s.key=? AND r.archived=0 AND t.suspended=0 AND t.paid_until>=?`, k, today());
  const classOut = c => { const l = mine({ id: c.id, room_id: c.room_id }), pend = l.filter(a => !a.status || a.status === 'redo'), next = pend.filter(a => a.due >= now())[0];
    return { key: c.key, name: c.name, no: c.no, room: c.room, subject: c.subject || '', color: c.color || 0, teacher: c.teacher, avatar: c.avatar ? '/avatar/' + c.avatar : null, school: c.school, total: l.length, todo: pend.length, late: pend.filter(a => a.due < now()).length, next: next ? { title: next.title, due: next.due } : null, posts: one('SELECT count(*) n FROM posts WHERE room_id=?', c.room_id).n, game: c.game_on ? { level: levelOf(purse(c.id).earned), pets: all('SELECT code,count(*) n FROM pets WHERE student_id=? GROUP BY code', c.id), pet: c.pet } : null, moodOn: !!c.mood_on, mood: one('SELECT mood FROM moods WHERE student_id=? AND date=?', c.id, today())?.mood ?? null }; };
  on('POST', '/api/find', ({ b, req, res, ip }) => {
    limit('fd' + ip, 30, 6e5); const c = String(b.code ?? '').trim().slice(0, 30); if (!c) bad('กรุณาใส่รหัสประจำตัวนักเรียน');
    let rows = all(`SELECT s.key,t.id tid,coalesce(t.school,'') school,t.name teacher FROM students s JOIN rooms r ON r.id=s.room_id JOIN teachers t ON t.id=r.teacher_id WHERE lower(s.code)=lower(?) AND r.archived=0 AND t.suspended=0 AND t.paid_until>=? ORDER BY r.id`, c, today());
    if (!rows.length) bad(`ไม่พบรหัส ${c} ตรวจรหัสอีกครั้ง หรือแจ้งครูให้เพิ่มรหัสในรายชื่อ`, 404);
    const gid = x => x.school ? 's:' + x.school.toLowerCase() : 't:' + x.tid, groups = [...new Map(rows.map(x => [gid(x), x.school || `ห้องของครู${x.teacher}`])).entries()];
    if (groups.length > 1 && !b.group) return { pick: groups.map(([id, label]) => ({ id, label })) };
    if (b.group) rows = rows.filter(x => gid(x) === b.group); if (!rows.length) bad('ไม่พบห้องเรียน', 404);
    const keys = rows.map(x => x.key); res.setHeader('set-cookie', setCookie('stu', [...new Set([...keys, ...(cookies(req).stu || '').split('.').filter(Boolean)])].slice(0, 20).join('.'), 180 * 86400));
    return { classes: keys.map(classRow).filter(Boolean).map(classOut) };
  });
  on('POST', '/api/hub', ({ b }) => ({ classes: [...new Set((Array.isArray(b.keys) ? b.keys : []).map(String).filter(k => /^[\w-]{10,40}$/.test(k)))].slice(0, 30).map(classRow).filter(Boolean).map(classOut), now: now() }));
  // เกมของนักเรียน
  const seatsOf = (roomId, a) => all('SELECT s.id,s.no,s.pet FROM students s WHERE s.room_id=? ORDER BY s.no', roomId).map(x => ({ no: x.no, pet: x.pet, assigned: !a || a.assign_all !== 0 || !!one('SELECT 1 FROM assignees WHERE assignment_id=? AND student_id=?', a.id, x.id), done: !!a && !!one(`SELECT 1 FROM subs WHERE assignment_id=? AND student_id=? AND status<>'redo'`, a.id, x.id) }));
  const focusA = roomId => one('SELECT * FROM assignments WHERE room_id=? AND due>=? ORDER BY due LIMIT 1', roomId, now()) || one('SELECT * FROM assignments WHERE room_id=? ORDER BY due DESC LIMIT 1', roomId);
  const rankOf = roomId => all(`SELECT s.id,s.no,s.name,s.pet,coalesce((SELECT sum(amount) FROM xp WHERE student_id=s.id AND amount>0),0) xp FROM students s WHERE s.room_id=? ORDER BY xp DESC, s.no`, roomId);
  on('GET', '/api/s/:k/game', ({ p }) => { const s = byKey(p[0]), r = one('SELECT * FROM rooms WHERE id=?', s.room_id), pu = purse(s.id), lv = levelOf(pu.earned), a = focusA(r.id), rk = rankOf(r.id);
    const tot = all('SELECT * FROM assignments WHERE room_id=?', r.id).reduce((x, y) => { const q = prog(y); return [x[0] + q.n, x[1] + q.n - q.m]; }, [0, 0]);
    return { on: !!r.game_on, moodOn: !!r.mood_on, xp: pu.earned, have: pu.have, egg: EGG, level: lv, from: lvXp(lv), to: lvXp(lv + 1), pet: s.pet, pets: all('SELECT code,count(*) n,min(at) at FROM pets WHERE student_id=? GROUP BY code', s.id), badges: r.game_on ? badgesOf(s) : [],
      log: all('SELECT kind,amount,note,at FROM xp WHERE student_id=? ORDER BY id DESC LIMIT 12', s.id), mood: (m => m ? { mood: m.mood, note: m.note, vis: m.vis || 'teacher', share: (() => { try { return JSON.parse(m.share || '[]').map(id => one('SELECT no FROM students WHERE id=?', id)?.no).filter(x => x != null); } catch { return []; } })() } : null)(one('SELECT mood,note,vis,share FROM moods WHERE student_id=? AND date=?', s.id, today())),
      seats: seatsOf(r.id, a), focus: a ? { id: a.id, title: a.title, due: a.due } : null, me: s.no, classPct: tot[0] ? Math.round(tot[1] / tot[0] * 100) : null,
      rank: r.rank_show && r.game_on ? rk.slice(0, 10).map((x, i) => ({ i: i + 1, no: x.no, name: x.name.replace(/^(ด\.ช\.|ด\.ญ\.|นาย|นางสาว|เด็กชาย|เด็กหญิง)\s*/, '').split(/\s+/)[0], xp: x.xp, level: levelOf(x.xp), pet: x.pet })) : null, myRank: rk.findIndex(x => x.id === s.id) + 1, of: rk.length }; });
  on('POST', '/api/s/:k/hatch', ({ p }) => tx(() => { const s = byKey(p[0]); if (!gameOn(s.room_id)) bad('ห้องนี้ปิดระบบเกม'); limit('ht' + s.id, 30, 36e5); if (purse(s.id).have < EGG) bad(`ต้องมีพลังงานอย่างน้อย ${EGG} EXP`);
    const pool = CHARS.flatMap(([c, r]) => [[c, WEIGHT[r]]]), sum = pool.reduce((x, y) => x + y[1], 0); let t = crypto.randomInt(1e6) / 1e6 * sum, code = pool[0][0]; for (const [c, w] of pool) { if ((t -= w) <= 0) { code = c; break; } }
    award(s.id, 'hatch', rnd(9), -EGG); const first = !one('SELECT 1 FROM pets WHERE student_id=? AND code=?', s.id, code); run('INSERT INTO pets(student_id,code,at) VALUES(?,?,?)', s.id, code, now()); if (!s.pet) run('UPDATE students SET pet=? WHERE id=?', code, s.id); return { code, first }; }));
  on('POST', '/api/s/:k/pet', ({ p, b }) => { const s = byKey(p[0]), c = String(b.code || ''); if (c && !one('SELECT 1 FROM pets WHERE student_id=? AND code=?', s.id, c)) bad('ยังไม่มีตัวละครนี้'); run('UPDATE students SET pet=? WHERE id=?', c || null, s.id); return {}; });
  // เช็กอารมณ์ประจำวัน (ส่งไปทุกห้องที่เครื่องนี้รู้จัก)
  on('POST', '/api/mood', ({ b, ip }) => { limit('md' + ip, 60, 36e5); const m = Number(b.mood); if (!(Number.isInteger(m) && m >= 1 && m <= 5)) bad('เลือกอารมณ์ก่อนนะ'); const note = str(b.note, 200, 'ข้อความ', false);
    const vis = ['teacher', 'pick', 'class'].includes(b.vis) ? b.vis : 'teacher', sh = b.share && typeof b.share === 'object' ? b.share : {}, done = [];
    let n = 0; tx(() => { for (const k of [...new Set((Array.isArray(b.keys) ? b.keys : []).map(String))].slice(0, 30)) { const s = one('SELECT s.*,r.mood_on FROM students s JOIN rooms r ON r.id=s.room_id WHERE s.key=?', k); if (!s?.mood_on) continue;
      const ids = vis === 'pick' ? [...new Set((Array.isArray(sh[k]) ? sh[k] : []).map(Number))].slice(0, 60).map(no => one('SELECT id FROM students WHERE room_id=? AND no=? AND id<>?', s.room_id, no, s.id)?.id).filter(Boolean) : [];
      const v = vis === 'pick' && !ids.length ? 'teacher' : vis, share = v === 'pick' ? JSON.stringify(ids) : null;
      run('INSERT INTO moods(student_id,date,mood,note,at,vis,share) VALUES(?,?,?,?,?,?,?) ON CONFLICT(student_id,date) DO UPDATE SET mood=excluded.mood,note=excluded.note,at=excluded.at,vis=excluded.vis,share=excluded.share', s.id, today(), m, note || null, now(), v, share); if (gameOn(s.room_id)) award(s.id, 'mood', today(), XP.mood); n++; done.push([s, { mood: m, vis: v, share }]); } });
    for (const [s, row] of done) { castMood(s, row); goalOf(s.room_id); } return { n }; });
  // ห้องเรียนเสมือนของครู
  on('GET', '/api/rooms/:n/game', ({ t, p, url }) => { const r = myRoom(t, p[0]), aid = Number(url.searchParams.get('a')) || null, a = aid ? myA(t, aid) : focusA(r.id), d = today();
    const st = all('SELECT * FROM students WHERE room_id=? ORDER BY no', r.id).map(s => { const pu = purse(s.id), m = one('SELECT mood,note,vis FROM moods WHERE student_id=? AND date=?', s.id, d), b = a && one('SELECT status,mark FROM subs WHERE assignment_id=? AND student_id=?', a.id, s.id);
      return { id: s.id, no: s.no, name: s.name, pet: s.pet, xp: pu.earned, level: levelOf(pu.earned), pets: one('SELECT count(DISTINCT code) n FROM pets WHERE student_id=?', s.id).n, badges: r.game_on ? badgesOf(s).length : 0, mood: m?.mood ?? null, note: m?.note || '', vis: m?.vis || 'teacher', assigned: !a || a.assign_all !== 0 || !!one('SELECT 1 FROM assignees WHERE assignment_id=? AND student_id=?', a.id, s.id), status: b && b.status !== 'draft' ? (b.status === 'redo' ? 'redo' : b.status === 'graded' ? 'graded' : 'sent') : 'miss' }; });
    const race = all('SELECT r.* FROM rooms r JOIN roomt x ON x.room_id=r.id WHERE x.teacher_id=? AND r.archived=0', t.id).map(x => { const as = all('SELECT * FROM assignments WHERE room_id=? AND created>=?', x.id, now(-14 * 864e5)); let n = 0, g = 0; for (const y of as) { const q = prog(y); n += q.n; g += q.n - q.m; } return { id: x.id, name: x.name, color: x.color || 0, pct: n ? Math.round(g / n * 100) : null }; }).sort((x, y) => (y.pct ?? -1) - (x.pct ?? -1));
    return { game_on: !!r.game_on, mood_on: !!r.mood_on, rank_show: !!r.rank_show, focus: a ? { id: a.id, title: a.title, due: a.due } : null, students: st, moods: [1, 2, 3, 4, 5].map(m => st.filter(s => s.mood === m).length), race }; }, T);
  on('POST', '/api/students/:n/bonus', ({ t, p, b }) => { const s = mySt(t, p[0]), n = Number(b.amount); if (!(Number.isInteger(n) && n >= 1 && n <= 50)) bad('ให้ได้ครั้งละ 1 ถึง 50 EXP'); if (!gameOn(s.room_id)) bad('ห้องนี้ปิดระบบเกม'); award(s.id, 'bonus', rnd(9), n, str(b.reason, 80, 'เหตุผล', false)); return { xp: purse(s.id).earned }; }, W);
  // ฉบับร่าง: เก็บงานหรือโพสต์ที่ยังไม่เผยแพร่ นักเรียนไม่เห็น ไม่ประกาศใน LINE
  const draftOut = d => ({ id: d.id, kind: d.kind, title: d.title, rooms: JSON.parse(d.rooms || '[]'), data: JSON.parse(d.data || '{}'), updated: d.updated });
  const saveDraft = (t, b, id) => { if (!['assignment', 'post'].includes(b.kind)) bad('ประเภทไม่ถูกต้อง'); const data = JSON.stringify(b.data ?? {}); if (data.length > 60000) bad('ฉบับร่างยาวเกินไป');
    const rs = [...new Set((Array.isArray(b.rooms) ? b.rooms : []).map(Number))].filter(x => canRoom(t.id, x)); if (!rs.length) bad('เลือกห้องอย่างน้อย 1 ห้อง');
    const title = String(b.kind === 'post' ? b.data?.body : b.data?.title || '').trim().slice(0, 120) || 'ไม่มีชื่อ';
    if (id) run('UPDATE drafts SET title=?,rooms=?,data=?,updated=? WHERE id=?', title, JSON.stringify(rs), data, now(), id); else id = Number(run('INSERT INTO drafts(teacher_id,kind,title,rooms,data,updated) VALUES(?,?,?,?,?,?)', t.id, b.kind, title, JSON.stringify(rs), data, now()).lastInsertRowid);
    for (const m of (Array.isArray(b.data?.mats) ? b.data.mats : []).filter(m => m?.id)) run('UPDATE materials SET draft_id=? WHERE id=? AND teacher_id=? AND assignment_id IS NULL AND post_id IS NULL', id, Number(m.id), t.id);
    return draftOut(one('SELECT * FROM drafts WHERE id=?', id)); };
  const myDraft = (t, id) => one('SELECT * FROM drafts WHERE id=? AND teacher_id=?', Number(id), t.id) || bad('ไม่พบฉบับร่าง', 404);
  on('GET', '/api/drafts', ({ t }) => all('SELECT * FROM drafts WHERE teacher_id=? ORDER BY updated DESC', t.id).map(draftOut), T);
  on('POST', '/api/drafts', ({ t, b }) => saveDraft(t, b), W);
  on('PATCH', '/api/drafts/:n', ({ t, p, b }) => saveDraft(t, b, myDraft(t, p[0]).id), W);
  on('DELETE', '/api/drafts/:n', ({ t, p }) => { run('DELETE FROM drafts WHERE id=?', myDraft(t, p[0]).id); return {}; }, T);
  // โพสต์ประกาศ (ไม่ใช่งาน)
  const createPost = (t, b, copyMats) => tx(() => {
    const rooms = [...new Set((Array.isArray(b.rooms) ? b.rooms : []).map(Number))].map(id => myRoom(t, id)); if (!rooms.length) bad('เลือกห้องอย่างน้อย 1 ห้อง'); if (rooms.length > 30) bad('เลือกได้ไม่เกิน 30 ห้อง');
    const body = str(b.body, 5000, 'ข้อความ'), mats = matIn(t, b.materials), ids = [];
    rooms.forEach((r, n) => { const id = Number(run('INSERT INTO posts(room_id,body,pinned,created) VALUES(?,?,?,?)', r.id, body, b.pinned ? 1 : 0, now()).lastInsertRowid); attach(t, id, mats, copyMats || n > 0, 'post_id'); if (b.announce) queuePost(r, one('SELECT * FROM posts WHERE id=?', id)); ids.push(id);
      const st_ = roomSt(r.id); queueMicrotask(() => spub(st_, { t: 'post', id })); pushTo({ students: st_ }, { title: `📢 ประกาศใหม่ · ${r.subject || r.name}`, body: clip(body, 120), tag: 'p' + r.id, url: '/s' }); });
    return { id: ids[0], ids };
  });
  const myPost = (t, id) => one('SELECT p.* FROM posts p JOIN rooms r ON r.id=p.room_id WHERE p.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(id), t.id) || bad('ไม่พบโพสต์', 404);
  on('POST', '/api/posts', ({ t, b }) => createPost(t, b), { ...W, after: 1 });
  on('PATCH', '/api/posts/:n', ({ t, p, b }) => tx(() => { const x = myPost(t, p[0]);
    if ('pinned' in b && Object.keys(b).length === 1) { run('UPDATE posts SET pinned=? WHERE id=?', b.pinned ? 1 : 0, x.id); return {}; }
    const mats = matIn(t, b.materials), keep = new Set(mats.filter(m => m.id).map(m => m.id));
    run('UPDATE posts SET body=?,pinned=?,edited=? WHERE id=?', str(b.body, 5000, 'ข้อความ'), b.pinned ? 1 : 0, now(), x.id); queueMicrotask(() => spub(roomSt(x.room_id), { t: 'post', id: x.id, edit: 1 }));
    const gone = all('SELECT id,disk FROM materials WHERE post_id=?', x.id).filter(m => !keep.has(m.id)); for (const m of gone) run('DELETE FROM materials WHERE id=?', m.id); rm(gone); attach(t, x.id, mats, false, 'post_id'); return {}; }), W);
  on('DELETE', '/api/posts/:n', ({ t, p }) => { const x = myPost(t, p[0]), f = all('SELECT disk FROM materials WHERE post_id=? AND disk IS NOT NULL', x.id); run('DELETE FROM posts WHERE id=?', x.id); rm(f); spub(roomSt(x.room_id), { t: 'post', id: x.id, del: 1 }); return {}; }, T);
  // คลังของครู: โพสต์และงานจากทุกห้อง เพื่อนำมาโพสต์ซ้ำ
  on('GET', '/api/library', ({ t }) => ({
    posts: all('SELECT p.id,p.body,p.created,r.id room_id,r.name room,(SELECT count(*) FROM materials WHERE post_id=p.id) files FROM posts p JOIN rooms r ON r.id=p.room_id WHERE r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?) ORDER BY p.id DESC LIMIT 200', t.id),
    assignments: all('SELECT a.id,a.title,a.detail,a.max,a.due,a.created,tp.name topic,r.id room_id,r.name room,(SELECT count(*) FROM materials WHERE assignment_id=a.id) files FROM assignments a JOIN rooms r ON r.id=a.room_id LEFT JOIN topics tp ON tp.id=a.topic_id WHERE r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?) ORDER BY a.id DESC LIMIT 200', t.id) }), T);
  on('POST', '/api/repost', ({ t, b }) => {
    if (b.kind === 'post') { const x = myPost(t, b.id); return createPost(t, { rooms: b.rooms, body: x.body, announce: b.announce, materials: all('SELECT id FROM materials WHERE post_id=?', x.id) }, true); }
    if (b.kind === 'assignment') { const a = myA(t, b.id); return createA(t, { rooms: b.rooms, title: a.title, detail: a.detail, max: a.max, late_ok: !!a.late_ok, topic: b.topic ?? tName(a) ?? '', due: b.due, announce: b.announce, materials: all('SELECT id FROM materials WHERE assignment_id=?', a.id) }); }
    bad('ประเภทไม่ถูกต้อง');
  }, { ...W, after: 1 });
  // แดชบอร์ดครู
  on('GET', '/api/dashboard', ({ t }) => {
    const rooms = all('SELECT r.* FROM rooms r JOIN roomt x ON x.room_id=r.id WHERE x.teacher_id=? AND r.archived=0 ORDER BY r.id', t.id), N = now(); let tot = 0, got = 0, late = 0;
    const per = rooms.map(r => { const as = all('SELECT * FROM assignments WHERE room_id=?', r.id); let rt = 0, rg = 0, rl = 0; for (const a of as) { const p = prog(a); rt += p.n; rg += p.n - p.m; if (a.due < N) rl += p.m; } tot += rt; got += rg; late += rl;
      return { id: r.id, name: r.name, subject: r.subject || '', color: r.color || 0, students: one('SELECT count(*) n FROM students WHERE room_id=?', r.id).n, assignments: as.length, rate: rt ? Math.round(rg / rt * 100) : null, wait: one(`SELECT count(*) n FROM subs b JOIN assignments a ON a.id=b.assignment_id WHERE a.room_id=? AND b.status='sent'`, r.id).n, late: rl, linked: !!r.group_id }; });
    const ids = rooms.map(r => r.id), IN = ids.length ? ids.join(',') : '0';
    return { now: N, rooms: per, students: per.reduce((x, r) => x + r.students, 0), assignments: per.reduce((x, r) => x + r.assignments, 0), rate: tot ? Math.round(got / tot * 100) : null, wait: per.reduce((x, r) => x + r.wait, 0), late,
      upcoming: all(`SELECT a.*,r.name room FROM assignments a JOIN rooms r ON r.id=a.room_id WHERE a.room_id IN (${IN}) AND a.due>=? AND a.due<=? ORDER BY a.due LIMIT 12`, N, addDay(today(), 7) + 'T23:59:59').map(a => { const p = prog(a); return { id: a.id, room_id: a.room_id, room: a.room, title: a.title, due: a.due, sent: p.n - p.m, total: p.n }; }),
      recent: all(`SELECT b.at,b.status,b.mark,s.name,s.no,a.id aid,a.title,r.id room_id,r.name room FROM subs b JOIN students s ON s.id=b.student_id JOIN assignments a ON a.id=b.assignment_id JOIN rooms r ON r.id=a.room_id WHERE r.id IN (${IN}) AND b.status IN ('sent','redo') AND b.at IS NOT NULL ORDER BY b.at DESC LIMIT 12`),
      care: all(`SELECT s.no,s.name,m.mood,m.note,r.id room_id,r.name room FROM moods m JOIN students s ON s.id=m.student_id JOIN rooms r ON r.id=s.room_id WHERE r.id IN (${IN}) AND m.date=? AND m.mood>=4 ORDER BY m.mood DESC`, today()),
      helps: all(`SELECT h.id,h.kind,h.note,h.at,s.no,s.name,r.id room_id,r.name room FROM helps h JOIN students s ON s.id=h.student_id JOIN rooms r ON r.id=h.room_id WHERE r.id IN (${IN}) AND h.closed_at IS NULL ORDER BY h.id DESC LIMIT 30`),
      days: all(`SELECT substr(b.at,1,10) d, count(*) n FROM subs b JOIN assignments a ON a.id=b.assignment_id WHERE a.room_id IN (${IN}) AND b.status<>'draft' AND b.at>=? GROUP BY d ORDER BY d`, addDay(today(), -13)) };
  }, T);
  // บัญชีของครู
  on('PATCH', '/api/me', ({ t, b }) => { if ('name' in b) run('UPDATE teachers SET name=? WHERE id=?', str(b.name, 80, 'ชื่อ'), t.id); if ('school' in b) run('UPDATE teachers SET school=? WHERE id=?', str(b.school, 120, 'ชื่อโรงเรียน', false), t.id); if (['th', 'en'].includes(b.lang)) run('UPDATE teachers SET lang=? WHERE id=?', b.lang, t.id); return pub(one('SELECT * FROM teachers WHERE id=?', t.id)); }, T);
  on('POST', '/api/me/avatar', async ({ t, req }) => { const type = String(req.headers['content-type'] || ''); if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) bad('รองรับรูป JPG PNG หรือ WebP');
    const buf = await readAll(req, 2 * MB), sig = buf.subarray(0, 12).toString('hex'); if (!(sig.startsWith('ffd8ff') || sig.startsWith('89504e47') || (sig.startsWith('52494646') && buf.subarray(8, 12).toString() === 'WEBP'))) bad('ไฟล์นี้ไม่ใช่รูปภาพ');
    const disk = 'av' + rnd(15) + '.' + type.split('/')[1]; fs.writeFileSync(path.join(files, disk), buf); if (t.avatar) rm([{ disk: t.avatar }]); run('UPDATE teachers SET avatar=? WHERE id=?', disk, t.id); return { avatar: '/avatar/' + disk }; }, { ...T, raw: 1 });
  on('DELETE', '/api/me/avatar', ({ t }) => { if (t.avatar) rm([{ disk: t.avatar }]); run('UPDATE teachers SET avatar=NULL WHERE id=?', t.id); return {}; }, T);
  on('GET', '/avatar/(av[\\w-]{20}\\.(?:jpeg|png|webp))', ({ p, res }) => { if (!one('SELECT 1 FROM teachers WHERE avatar=?', p[0])) bad('ไม่พบรูป', 404); const b = fs.readFileSync(path.join(files, p[0])); res.writeHead(200, { 'content-type': 'image/' + p[0].split('.').pop(), 'content-length': b.length, 'cache-control': 'public, max-age=31536000, immutable' }); res.end(b); });
  // PDPA: ขอสำเนาข้อมูล และลบบัญชี
  on('GET', '/api/me/export', ({ t, res }) => { const rooms = all('SELECT * FROM rooms WHERE teacher_id=?', t.id);
    const data = { exported_at: now(), account: { name: t.name, email: t.email, school: t.school, created: t.created, consent_at: t.consent_at, paid_until: t.paid_until, google_drive: t.g_email || null },
      rooms: rooms.map(r => ({ name: r.name, subject: r.subject, created_students: undefined, students: all('SELECT id,no,code,name FROM students WHERE room_id=? ORDER BY no', r.id), topics: all('SELECT id,name FROM topics WHERE room_id=?', r.id), posts: all('SELECT id,body,created,edited FROM posts WHERE room_id=?', r.id),
        assignments: all('SELECT id,title,detail,due,max,created,topic_id FROM assignments WHERE room_id=?', r.id).map(a => ({ ...a, submissions: all('SELECT student_id,status,score,feedback,text,links,mark,at FROM subs WHERE assignment_id=?', a.id).map(x => ({ ...x, files: all('SELECT f.name,f.mime,f.size FROM files f JOIN subs b ON b.id=f.sub_id WHERE b.assignment_id=? AND b.student_id=?', a.id, x.student_id) })) })),
        attendance: all('SELECT date,student_id,status FROM attendance WHERE room_id=? ORDER BY date', r.id), xp: all('SELECT x.student_id,x.kind,x.amount,x.note,x.at FROM xp x JOIN students s ON s.id=x.student_id WHERE s.room_id=?', r.id), characters: all('SELECT p.student_id,p.code,p.at FROM pets p JOIN students s ON s.id=p.student_id WHERE s.room_id=?', r.id), moods: all('SELECT m.student_id,m.date,m.mood,m.note,m.vis FROM moods m JOIN students s ON s.id=m.student_id WHERE s.room_id=?', r.id), chat_30_days: all('SELECT student_id,who,text,raw,hidden,at FROM chat WHERE room_id=?', r.id), praises: all('SELECT student_id,kind,msg,xp,at FROM praises WHERE room_id=?', r.id), kudos: all('SELECT from_id,to_id,kind,at FROM kudos WHERE room_id=?', r.id), help_requests: all('SELECT student_id,kind,note,at,closed_at FROM helps WHERE room_id=?', r.id), personal_goals: all('SELECT g.student_id,g.text,g.reflect,g.done_at,g.at FROM pgoals g JOIN students s ON s.id=g.student_id WHERE s.room_id=?', r.id), class_goals: all('SELECT title,kind,target,start,end,reward,done_at FROM cgoals WHERE room_id=?', r.id), rewards: all('SELECT id,title,cost,kind FROM rewards WHERE room_id=?', r.id), redeems: all('SELECT x.reward_id,x.student_id,x.cost,x.status,x.at FROM redeems x JOIN rewards w ON w.id=x.reward_id WHERE w.room_id=?', r.id) })) };
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="khamsaed-data-${today()}.json"` }); res.end(JSON.stringify(data, null, 2)); }, T);
  on('POST', '/api/me/delete', async ({ t, b, res }) => { if (t.owner) bad('ลบบัญชีเจ้าของระบบไม่ได้'); if (!await check(String(b.password || '').slice(0, 200), t.pw)) bad('รหัสผ่านไม่ถูกต้อง');
    const f = [...all('SELECT f.disk FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments a ON a.id=b.assignment_id JOIN rooms r ON r.id=a.room_id WHERE r.teacher_id=?', t.id), ...all('SELECT disk FROM materials WHERE teacher_id=? AND disk IS NOT NULL', t.id), ...(t.avatar ? [{ disk: t.avatar }] : [])];
    if (t.g_refresh) { try { await fetch(cfg.gRevoke + '?token=' + encodeURIComponent(dec(t.g_refresh)), { method: 'POST', signal: AbortSignal.timeout(10000) }); } catch {} }
    for (const r of all('SELECT group_id FROM rooms WHERE teacher_id=? AND group_id IS NOT NULL', t.id)) line(`${cfg.api}/v2/bot/group/${r.group_id}/leave`, {}).catch(() => {});
    run('DELETE FROM teachers WHERE id=?', t.id); rm(f); res.setHeader('set-cookie', setCookie('sid', '', 0)); return {}; }, T);
  on('POST', '/api/s/:k/:n/text', ({ p, b }) => tx(() => { const s = byKey(p[0]); limit('st' + s.id, 60, 36e5); const r = !!b.replace, a = sA(s, p[1]), g = grp(s, a); touch(g.rep, a, r && !String(b.text ?? '').trim() ? '' : str(b.text, 5000, 'ข้อความ'), r); mirror(a, g); teamEv(a, g, s); return {}; }));
  on('POST', '/api/s/:k/:n/file', async ({ p, req, url }) => { const s = byKey(p[0]), a = sA(s, p[1]); limit('sf' + s.id, 100, 36e5); const g = grp(s, a); await store(req, g.rep, a, str(url.searchParams.get('name'), 120, 'ชื่อไฟล์'), req.headers['content-type'] || 'application/octet-stream'); tx(() => mirror(a, g)); teamEv(a, g, s); return {}; }, { raw: 1 });
  on('GET', '/m/:n', ({ p, req, res, url }) => {
    const f = one('SELECT m.*,r.id room_id,coalesce(a.assign_all,1) assign_all,m.teacher_id FROM materials m LEFT JOIN assignments a ON a.id=m.assignment_id LEFT JOIN posts po ON po.id=m.post_id LEFT JOIN rooms r ON r.id=coalesce(a.room_id,po.room_id) WHERE m.id=? AND (m.disk IS NOT NULL OR m.drive_id IS NOT NULL)', Number(p[0])), k = url.searchParams.get('k'), st = k && one('SELECT * FROM students WHERE key=?', k);
    if (!f || !(getT(req)?.id === f.teacher_id || canRoom(getT(req)?.id, f.room_id) || (st && f.room_id && st.room_id === f.room_id && (f.assign_all !== 0 || one('SELECT 1 FROM assignees WHERE assignment_id=? AND student_id=?', f.assignment_id, st.id))))) bad('ไม่พบไฟล์', 404);
    return f.drive_id ? gSend(res, one('SELECT * FROM teachers WHERE id=?', f.teacher_id), f, req) : send(res, f, req);
  });
  on('GET', '/file/:n', ({ p, req, res, url }) => {
    const f = one('SELECT f.*,b.student_id,b.assignment_id,r.teacher_id,r.id room_id FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments a ON a.id=b.assignment_id JOIN rooms r ON r.id=a.room_id WHERE f.id=?', Number(p[0])), k = url.searchParams.get('k'), ks = k && one('SELECT id FROM students WHERE key=?', k)?.id;
    if (!f || !(canRoom(getT(req)?.id, f.room_id) || (ks && (ks === f.student_id || groupIds(one('SELECT * FROM assignments WHERE id=?', f.assignment_id), ks).includes(f.student_id))))) bad('ไม่พบไฟล์', 404);
    return f.drive_id ? gSend(res, one('SELECT * FROM teachers WHERE id=?', f.teacher_id), f, req) : send(res, f, req);
  });
  function send(res, f, req) { const inline = INLINE.test(f.mime), m = inline && /^bytes=(\d*)-(\d*)$/.exec(req?.headers.range || '');
    let a = 0, z = f.size - 1, part = false;
    if (m && (m[1] || m[2])) { if (m[1]) { a = Number(m[1]); if (m[2]) z = Math.min(z, Number(m[2])); } else a = Math.max(0, f.size - Number(m[2]));
      if (a > z || a >= f.size) { res.writeHead(416, { 'content-range': `bytes */${f.size}` }); return res.end(); } part = true; }
    const st = fs.createReadStream(path.join(files, f.disk), f.size ? { start: a, end: z } : {});
    st.once('error', () => { if (!res.headersSent) res.writeHead(404); res.end(); }); st.once('open', () => { res.writeHead(part ? 206 : 200, { 'content-type': inline ? f.mime : 'application/octet-stream', 'content-length': part ? z - a + 1 : f.size, 'cache-control': 'private, max-age=3600', 'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`, ...(inline && { 'accept-ranges': 'bytes' }), ...(part && { 'content-range': `bytes ${a}-${z}/${f.size}` }) }); st.pipe(res); }); }
  const mime = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', webmanifest: 'application/manifest+json' };
  const page = (res, f) => { const p = path.join(DIR, 'public', f); res.writeHead(200, { 'content-type': mime[f.split('.').pop()], 'cache-control': /\.(png|jpg|webp)$/.test(f) ? 'public, max-age=86400' : f.startsWith('vendor/') ? 'public, max-age=604800' : 'no-cache' }); res.end(fs.readFileSync(p)); };
  const pages = { '/': 'index.html', '/app': 'app.html', '/privacy': 'privacy.html', '/terms': 'terms.html', '/s': 'student.html', '/student': 'student.html', '/world': 'world.html' }, assets = new Set(fs.readdirSync(path.join(DIR, 'public'), { recursive: true }).map(f => f.split(path.sep).join('/')).filter(f => /\.(m?js|css|png|jpg|webp|webmanifest)$/.test(f)));

  // ---------- พรีวิวลิงก์ผลงาน (ดึงภาพปกของหน้าเว็บ แบบปลอดภัย ไม่เข้าเครือข่ายภายใน) ----------
  const privIp = ip => { if (net.isIPv4(ip)) { const [a, b] = ip.split('.').map(Number); return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224; }
    const x = ip.toLowerCase(); return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80') || (x.startsWith('::ffff:') && privIp(x.slice(7))); };
  const safeLookup = (host, opt, cb) => dns.lookup(host, { all: true }, (e, list) => { if (e) return cb(e); if (!env.PREVIEW_ALLOW_PRIVATE && list.some(a => privIp(a.address))) return cb(Object.assign(new Error('blocked'), { code: 'EBLOCKED' })); const a = list[0]; opt?.all ? cb(null, list) : cb(null, a.address, a.family); });
  const safeGet = (u, max, hops = 4) => new Promise((ok, no) => { let url; try { url = new URL(u); } catch { return no(new Error('bad url')); } if (!/^https?:$/.test(url.protocol) || (url.port && !['80', '443'].includes(url.port) && !env.PREVIEW_ALLOW_PRIVATE)) return no(new Error('bad url'));
    const rq = (url.protocol === 'https:' ? https : http).get(url, { lookup: safeLookup, timeout: 6000, headers: { 'user-agent': 'Mozilla/5.0 (compatible; KhamsaedPreview/1.0; +https://khamsaed.app)', accept: 'text/html,image/*;q=0.9,*/*;q=0.5', 'accept-language': 'th,en;q=0.8' } }, r => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) { r.resume(); return hops ? safeGet(new URL(r.headers.location, url).href, max, hops - 1).then(ok, no) : no(new Error('redirects')); }
      if (r.statusCode !== 200) { r.resume(); return no(new Error('status ' + r.statusCode)); } const parts = []; let n = 0;
      r.on('data', c => { n += c.length; if (n > max) { r.destroy(); if (/text\/html/.test(r.headers['content-type'] || '')) ok({ type: r.headers['content-type'], body: Buffer.concat(parts), url: url.href }); else no(new Error('too big')); } else parts.push(c); }); r.on('end', () => ok({ type: r.headers['content-type'] || '', body: Buffer.concat(parts), url: url.href })); r.on('error', no); });
    rq.on('timeout', () => rq.destroy(new Error('timeout'))); rq.on('error', no); });
  const ent = s => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).trim();
  const metaOf = (h, k) => { for (const re of [new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']+)`, 'i'), new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${k}["']`, 'i')]) { const m = h.match(re); if (m) return ent(m[1]); } return ''; };
  const driveId = u => (u.match(/(?:drive|docs)\.google\.com\/(?:file\/d\/|document\/d\/|presentation\/d\/|spreadsheets\/d\/|drawings\/d\/|forms\/d\/(?:e\/)?|open\?id=)([\w-]{20,})/) || [])[1];
  const ytOf = u => (u.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/) || [])[1];
  // ภาพหน้าจอเว็บไซต์ (เมื่อเว็บไม่มีภาพหน้าปก เช่น GitHub Pages) ตั้ง SHOT_URL=off เพื่อปิด
  const shotOf = u => cfg.shot && !ytOf(u) && !driveId(u) ? cfg.shot.replace('{u}', encodeURIComponent(u)) : '';
  const isShot = img => !!cfg.shot && img.startsWith(cfg.shot.split('{u}')[0]);
  const preview = async u => { const c = one('SELECT * FROM previews WHERE url=?', u); if (c && c.at > ms() - 7 * 864e5) { if (!c.image && shotOf(u)) { c.image = shotOf(u); run('UPDATE previews SET image=? WHERE url=?', c.image, u); } return c; }
    let host = ''; try { host = new URL(u).hostname.replace(/^www\./, ''); } catch { bad('ลิงก์ไม่ถูกต้อง'); } let o = { url: u, title: '', image: '', site: host, ok: 0, at: ms() };
    const yt = ytOf(u), did = driveId(u);
    if (yt) o = { ...o, image: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`, site: 'YouTube', ok: 1 };
    else if (did) o = { ...o, image: `https://drive.google.com/thumbnail?id=${did}&sz=w640`, site: /docs\.google\.com\/document/.test(u) ? 'Google Docs' : /presentation/.test(u) ? 'Google Slides' : /spreadsheets/.test(u) ? 'Google Sheets' : /forms/.test(u) ? 'Google Forms' : 'Google Drive', ok: 1 };
    if (!yt) try { const r = await safeGet(u, 600 * 1024);
      if (/^image\//.test(r.type)) o = { ...o, image: r.url, ok: 1 };
      else if (/html/.test(r.type)) { const h = r.body.toString('utf8'), img = metaOf(h, 'og:image') || metaOf(h, 'twitter:image') || metaOf(h, 'og:image:url'); o.title = (metaOf(h, 'og:title') || ent((h.match(/<title[^>]*>([^<]{1,300})/i) || [])[1])).slice(0, 200); o.site = (metaOf(h, 'og:site_name') || o.site).slice(0, 80); if (img && !did) { try { o.image = new URL(img, r.url).href; } catch {} } o.ok = 1; }
    } catch {}
    if (!o.image) o.image = shotOf(u);
    run('INSERT INTO previews(url,title,image,site,ok,at) VALUES(?,?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET title=excluded.title,image=excluded.image,site=excluded.site,ok=excluded.ok,at=excluded.at', o.url, o.title, o.image, o.site, o.ok, o.at); return o; };
  on('GET', '/api/preview', async ({ t, url }) => { const u = String(url.searchParams.get('u') || '').slice(0, 1500); if (!/^https?:\/\//i.test(u)) bad('ลิงก์ไม่ถูกต้อง'); limit('pv' + t.id, 300, 36e5); const o = await preview(u);
    return { title: o.title, site: o.site, img: o.image ? '/api/pimg?u=' + encodeURIComponent(o.url) : null, shot: isShot(o.image || '') }; }, T);
  on('GET', '/api/pimg', async ({ t, url, res }) => { const o = one('SELECT * FROM previews WHERE url=?', String(url.searchParams.get('u') || '')); if (!o?.image) bad('ไม่พบภาพ', 404); limit('pi' + t.id, 600, 36e5);
    let r; try { r = await safeGet(o.image, 4 * MB); } catch { bad('โหลดภาพไม่ได้', 404); } if (!/^image\/(png|jpe?g|gif|webp|avif)/.test(r.type)) bad('ไม่ใช่รูปภาพ', 404);
    if (isShot(o.image) && (/gif/.test(r.type) || r.body.length < 3000)) { res.writeHead(202, { 'cache-control': 'no-store', 'retry-after': '5' }); return res.end(); } // ภาพหน้าจอยังสร้างไม่เสร็จ
    res.writeHead(200, { 'content-type': r.type.split(';')[0], 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' }); res.end(r.body); }, T);
  // ---------- แรงจูงใจ: ทฤษฎีการเสริมแรงของสกินเนอร์ + ลำดับขั้นความต้องการของมาสโลว์ ----------
  const PRAISE = ['effort', 'kind', 'idea', 'grow', 'focus', 'brave', 'team', 'neat', 'star'], KUDO = ['help', 'kind', 'smart', 'fun', 'team'], HELPK = ['basic', 'safe', 'study', 'talk'], GOALK = ['subs', 'kudos', 'mood', 'water'];
  const firstName = n => String(n || '').replace(/^(ด\.ช\.|ด\.ญ\.|นาย|นางสาว|เด็กชาย|เด็กหญิง)\s*/, '').split(/\s+/)[0] || String(n || '');
  const roomOf = s => one('SELECT * FROM rooms WHERE id=?', s.room_id);
  const luck = (key, sid, aid) => crypto.createHash('sha256').update(`${key}:${sid}:${aid}`).digest().readUInt32BE(0) / 2 ** 32 * 100;
  const streakOf = st => { let n = 0; for (const x of all(`SELECT x.ref,(SELECT 1 FROM xp y WHERE y.student_id=x.student_id AND y.kind='ontime' AND y.ref=x.ref) ok FROM xp x WHERE x.student_id=? AND x.kind='sub' ORDER BY x.id DESC LIMIT 40`, st.id)) { if (!x.ok) break; n++; } return n; };
  const subCount = st => one(`SELECT count(*) n FROM xp WHERE student_id=? AND kind='sub'`, st.id).n;
  // ตารางการเสริมแรง: อัตราส่วนคงที่ (FR) อัตราส่วนแปรผัน (VR) ต่อเนื่อง (streak) และช่วงเวลาทอง (กำหนดช่วงเวลาโดยครู)
  const boostSub = (st, a) => { queueMicrotask(() => { try { goalOf(st.room_id); } catch {} }); const r = roomOf(st); if (!r?.game_on) return;
    if (r.gold_until > ms()) award(st.id, 'gold', a.id, XP.sub * Math.max(1, (r.gold_x || 2) - 1), 'ช่วงเวลาทอง');
    if (r.vr_p > 0 && luck(r.key, st.id, a.id) < r.vr_p) award(st.id, 'lucky', a.id, r.vr_xp || 8, 'ดาวนำโชค');
    if (r.fr_n > 0) { const n = subCount(st); if (n && n % r.fr_n === 0) award(st.id, 'fr', `${r.fr_n}:${n}`, r.fr_xp || 10, `ส่งครบ ${n} งาน`); }
    if (r.streak_on) { const s = streakOf(st); if ([3, 5, 10, 15, 20, 30].includes(s)) award(st.id, 'streak', `${s}:${a.id}`, s >= 10 ? 15 : s >= 5 ? 10 : 5, `ตรงเวลา ${s} งานติด`); } };
  const goalProg = g => { const e = g.end + 'T23:59:59', s = g.start + 'T00:00:00';
    return g.kind === 'kudos' ? one('SELECT count(*) n FROM kudos WHERE room_id=? AND at BETWEEN ? AND ?', g.room_id, s, e).n
      : g.kind === 'mood' ? one('SELECT count(*) n FROM moods m JOIN students x ON x.id=m.student_id WHERE x.room_id=? AND m.date BETWEEN ? AND ?', g.room_id, g.start, g.end).n
      : g.kind === 'water' ? one('SELECT count(*) n FROM plants WHERE room_id=? AND date BETWEEN ? AND ?', g.room_id, g.start, g.end).n
      : one(`SELECT count(*) n FROM subs b JOIN assignments a ON a.id=b.assignment_id WHERE a.room_id=? AND b.status NOT IN ('redo','draft') AND b.at BETWEEN ? AND ?`, g.room_id, s, e).n; };
  const goalOf = roomId => { const g = one('SELECT * FROM cgoals WHERE room_id=? ORDER BY id DESC LIMIT 1', roomId); if (!g) return null; const n = goalProg(g);
    if (n >= g.target && !g.done_at && today() <= g.end) { run('UPDATE cgoals SET done_at=? WHERE id=?', now(), g.id); g.done_at = now(); if (g.xp > 0 && gameOn(roomId)) for (const x of all('SELECT id FROM students WHERE room_id=?', roomId)) award(x.id, 'goal', g.id, g.xp, g.title); }
    if (!g.done_at && today() > addDay(g.end, 7)) return null;
    return { id: g.id, kind: g.kind, title: g.title, target: g.target, n: Math.min(n, g.target), start: g.start, end: g.end, reward: g.reward || '', xp: g.xp, done: !!g.done_at, over: today() > g.end }; };
  const starOf = r => { if (!r.star_id || !r.star_at || r.star_at < now(-8 * 864e5)) return null; const s = one('SELECT id,no,name,pet FROM students WHERE id=? AND room_id=?', r.star_id, r.id); return s ? { id: s.id, no: s.no, name: firstName(s.name), full: s.name, pet: s.pet, note: r.star_note || '', at: r.star_at } : null; };
  const plantOf = roomId => { const n = one('SELECT count(*) n FROM plants WHERE room_id=?', roomId).n, size = one('SELECT count(*) n FROM students WHERE room_id=?', roomId).n, per = Math.max(4, Math.ceil(size * .6)); return { n, stage: Math.min(6, Math.floor(n / per)), next: per - n % per, per }; };
  const S = x => ({ id: x.id, no: x.no, name: x.name, pet: x.pet });
  on('GET', '/api/rooms/:n/boost', ({ t, p }) => { const r = myRoom(t, p[0]), st = all('SELECT id,no,name,pet FROM students WHERE room_id=? ORDER BY no', r.id), d14 = now(-14 * 864e5), d = today();
    const praised = new Map(all('SELECT student_id,count(*) n FROM praises WHERE room_id=? AND at>=? GROUP BY student_id', r.id, d14).map(x => [x.student_id, x.n])), kud = new Map(all('SELECT to_id,count(*) n FROM kudos WHERE room_id=? AND at>=? GROUP BY to_id', r.id, d14).map(x => [x.to_id, x.n]));
    const moods = new Map(all('SELECT m.student_id,m.mood FROM moods m JOIN students s ON s.id=m.student_id WHERE s.room_id=? AND m.date=?', r.id, d).map(x => [x.student_id, x.mood]));
    const helps = all('SELECT h.id,h.kind,h.note,h.at,s.id sid,s.no,s.name,s.pet FROM helps h JOIN students s ON s.id=h.student_id WHERE h.room_id=? AND h.closed_at IS NULL ORDER BY h.id DESC', r.id);
    const pg = all('SELECT g.id,g.text,g.reflect,g.done_at,g.at,s.id sid,s.no,s.name,s.pet FROM pgoals g JOIN students s ON s.id=g.student_id WHERE s.room_id=? ORDER BY g.id DESC LIMIT 300', r.id), cur = new Map(); for (const g of pg) if (!cur.has(g.sid)) cur.set(g.sid, g);
    const rep = one('SELECT count(*) n FROM reports rp JOIN chat c ON c.id=rp.chat_id WHERE c.room_id=? AND rp.closed_at IS NULL', r.id).n, has = (s, f) => helps.some(h => h.sid === s.id && f(h.kind));
    const goalOk = s => { const g = cur.get(s.id); return g && (!g.done_at || g.done_at >= d14); };
    const maslow = [
      { k: 'body', n: st.filter(s => moods.get(s.id) === 5 || has(s, k => k === 'basic')).length, of: st.length, list: st.filter(s => moods.get(s.id) === 5 || has(s, k => k === 'basic')).map(S), bad: true },
      { k: 'safe', n: st.filter(s => moods.get(s.id) === 4 || has(s, k => k !== 'basic')).length + rep, of: st.length, list: st.filter(s => moods.get(s.id) === 4 || has(s, k => k !== 'basic')).map(S), bad: true, reports: rep },
      { k: 'love', n: st.filter(s => kud.get(s.id)).length, of: st.length, list: st.filter(s => !kud.get(s.id)).map(S) },
      { k: 'esteem', n: st.filter(s => praised.get(s.id)).length, of: st.length, list: st.filter(s => !praised.get(s.id)).map(S) },
      { k: 'self', n: st.filter(goalOk).length, of: st.length, list: st.filter(s => !goalOk(s)).map(S) }];
    return { cfg: { game_on: !!r.game_on, fr_n: r.fr_n, fr_xp: r.fr_xp, vr_p: r.vr_p, vr_xp: r.vr_xp, streak_on: !!r.streak_on, gold_until: r.gold_until > ms() ? r.gold_until : 0, gold_x: r.gold_x || 2, kudos_on: !!r.kudos_on }, now: ms(), maslow, star: starOf(r), goal: goalOf(r.id), plant: plantOf(r.id),
      students: st.map(s => ({ ...S(s), praise: praised.get(s.id) || 0, kudos: kud.get(s.id) || 0, mood: moods.get(s.id) ?? null, goal: cur.get(s.id) ? { text: cur.get(s.id).text, done: !!cur.get(s.id).done_at } : null })),
      helps: helps.map(h => ({ id: h.id, kind: h.kind, note: h.note || '', at: h.at, student: { id: h.sid, no: h.no, name: h.name, pet: h.pet } })),
      rewards: all(`SELECT w.*,(SELECT count(*) FROM redeems x WHERE x.reward_id=w.id) used FROM rewards w WHERE w.room_id=? ORDER BY w.active DESC, w.cost`, r.id),
      redeems: all(`SELECT x.id,x.status,x.cost,x.at,w.title,w.kind,s.id sid,s.no,s.name,s.pet FROM redeems x JOIN rewards w ON w.id=x.reward_id JOIN students s ON s.id=x.student_id WHERE w.room_id=? ORDER BY x.status='wait' DESC, x.id DESC LIMIT 60`, r.id),
      praises: all('SELECT p.id,p.kind,p.msg,p.xp,p.at,p.seen,s.no,s.name FROM praises p JOIN students s ON s.id=p.student_id WHERE p.room_id=? ORDER BY p.id DESC LIMIT 40', r.id),
      kudos: all('SELECT k.kind,k.at,a.no fno,a.name fname,b.no tno,b.name tname FROM kudos k LEFT JOIN students a ON a.id=k.from_id JOIN students b ON b.id=k.to_id WHERE k.room_id=? ORDER BY k.id DESC LIMIT 40', r.id),
      pgoals: pg.slice(0, 60).map(g => ({ id: g.id, text: g.text, reflect: g.reflect || '', done_at: g.done_at, at: g.at, no: g.no, name: g.name })) }; }, T);
  on('PATCH', '/api/rooms/:n/boost', ({ t, p, b }) => { const r = myRoom(t, p[0]), set = (k, v) => run(`UPDATE rooms SET ${k}=? WHERE id=?`, v, r.id), int = (v, lo, hi, m) => { const n = Number(v); if (!(Number.isInteger(n) && n >= lo && n <= hi)) bad(m); return n; };
    if ('fr_n' in b) set('fr_n', int(b.fr_n, 0, 20, 'จำนวนงานต้องอยู่ระหว่าง 0 ถึง 20')); if ('fr_xp' in b) set('fr_xp', int(b.fr_xp, 1, 50, 'EXP ต้องอยู่ระหว่าง 1 ถึง 50'));
    if ('vr_p' in b) set('vr_p', int(b.vr_p, 0, 60, 'โอกาสต้องอยู่ระหว่าง 0 ถึง 60%')); if ('vr_xp' in b) set('vr_xp', int(b.vr_xp, 1, 50, 'EXP ต้องอยู่ระหว่าง 1 ถึง 50'));
    if ('streak_on' in b) set('streak_on', b.streak_on ? 1 : 0); if ('kudos_on' in b) { set('kudos_on', b.kudos_on ? 1 : 0); liveCfg(r.id); } if ('gold_x' in b) set('gold_x', int(b.gold_x, 2, 3, 'ตัวคูณต้องเป็น 2 หรือ 3'));
    if ('gold_min' in b) { const m = int(b.gold_min, 0, 180, 'ระยะเวลาต้องอยู่ระหว่าง 0 ถึง 180 นาที'); set('gold_until', m ? ms() + m * 6e4 : 0); cast(r.id, { t: 'gold', until: m ? ms() + m * 6e4 : 0, x: one('SELECT gold_x FROM rooms WHERE id=?', r.id).gold_x }); }
    return {}; }, W);
  on('POST', '/api/rooms/:n/praise', ({ t, p, b }) => { const r = myRoom(t, p[0]), kind = PRAISE.includes(b.kind) ? b.kind : bad('เลือกสติกเกอร์คำชมก่อน'), msg = str(b.msg, 200, 'คำชม', false), xp = Number(b.xp) || 0; if (!(Number.isInteger(xp) && xp >= 0 && xp <= 20)) bad('EXP ต้องอยู่ระหว่าง 0 ถึง 20');
    const ids = b.all ? all('SELECT id FROM students WHERE room_id=?', r.id).map(x => x.id) : [...new Set((Array.isArray(b.ids) ? b.ids : []).map(Number))]; if (!ids.length) bad('เลือกนักเรียนอย่างน้อย 1 คน');
    let n = 0; tx(() => { for (const id of ids.slice(0, 200)) { const s = one('SELECT * FROM students WHERE id=? AND room_id=?', id, r.id); if (!s) continue; const pid = Number(run('INSERT INTO praises(room_id,student_id,kind,msg,xp,at) VALUES(?,?,?,?,?,?)', r.id, s.id, kind, msg || null, xp, now()).lastInsertRowid); if (xp && r.game_on) award(s.id, 'praise', pid, xp, msg || null); n++; cast(r.id, { t: 'praise', id: 's' + s.id, kind }); } }); return { n }; }, W);
  on('POST', '/api/rooms/:n/star', ({ t, p, b }) => { const r = myRoom(t, p[0]); if (!b.student_id) { run('UPDATE rooms SET star_id=NULL,star_note=NULL,star_at=NULL WHERE id=?', r.id); liveCfg(r.id); return {}; }
    const s = one('SELECT * FROM students WHERE id=? AND room_id=?', Number(b.student_id), r.id) || bad('ไม่พบนักเรียน', 404), note = str(b.note, 160, 'เหตุผล', false);
    tx(() => { run('UPDATE rooms SET star_id=?,star_note=?,star_at=? WHERE id=?', s.id, note || null, now(), r.id); const pid = Number(run('INSERT INTO praises(room_id,student_id,kind,msg,xp,at) VALUES(?,?,?,?,?,?)', r.id, s.id, 'star', note || null, r.game_on ? 10 : 0, now()).lastInsertRowid); if (r.game_on) award(s.id, 'praise', pid, 10, 'ดาวประจำสัปดาห์'); });
    liveCfg(r.id); return {}; }, W);
  on('POST', '/api/rooms/:n/goal', ({ t, p, b }) => { const r = myRoom(t, p[0]), kind = GOALK.includes(b.kind) ? b.kind : 'subs', title = str(b.title, 100, 'ชื่อเป้าหมาย'), target = Number(b.target), days = Number(b.days) || 7, xp = Number(b.xp) || 0;
    if (!(Number.isInteger(target) && target >= 1 && target <= 10000)) bad('เป้าหมายต้องเป็นตัวเลข 1 ถึง 10000'); if (!(Number.isInteger(days) && days >= 1 && days <= 60)) bad('ระยะเวลาต้องอยู่ระหว่าง 1 ถึง 60 วัน'); if (!(Number.isInteger(xp) && xp >= 0 && xp <= 30)) bad('EXP รางวัลต้องอยู่ระหว่าง 0 ถึง 30');
    run('INSERT INTO cgoals(room_id,kind,title,target,start,end,reward,xp,created) VALUES(?,?,?,?,?,?,?,?,?)', r.id, kind, title, target, today(), addDay(today(), days - 1), str(b.reward, 120, 'รางวัล', false) || null, xp, now()); liveCfg(r.id); return { goal: goalOf(r.id) }; }, W);
  on('DELETE', '/api/rooms/:n/goal', ({ t, p }) => { const r = myRoom(t, p[0]); run('DELETE FROM cgoals WHERE room_id=? AND done_at IS NULL', r.id); run(`UPDATE cgoals SET end=? WHERE room_id=? AND end>=?`, addDay(today(), -8), r.id, today()); liveCfg(r.id); return {}; }, T);
  on('POST', '/api/rooms/:n/rewards', ({ t, p, b }) => { const r = myRoom(t, p[0]), cost = Number(b.cost); if (!(Number.isInteger(cost) && cost >= 5 && cost <= 500)) bad('ราคาต้องอยู่ระหว่าง 5 ถึง 500 EXP'); if (one('SELECT count(*) n FROM rewards WHERE room_id=?', r.id).n >= 30) bad('มีรางวัลได้สูงสุด 30 รายการ');
    return { id: Number(run('INSERT INTO rewards(room_id,title,cost,kind,created) VALUES(?,?,?,?,?)', r.id, str(b.title, 80, 'ชื่อรางวัล'), cost, b.kind === 'neg' ? 'neg' : 'pos', now()).lastInsertRowid) }; }, W);
  const myReward = (t, id) => one('SELECT w.* FROM rewards w JOIN rooms r ON r.id=w.room_id WHERE w.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(id), t.id) || bad('ไม่พบรางวัล', 404);
  on('PATCH', '/api/rewards/:n', ({ t, p, b }) => { const w = myReward(t, p[0]); if ('active' in b) run('UPDATE rewards SET active=? WHERE id=?', b.active ? 1 : 0, w.id); if ('title' in b) run('UPDATE rewards SET title=? WHERE id=?', str(b.title, 80, 'ชื่อรางวัล'), w.id); return {}; }, W);
  on('DELETE', '/api/rewards/:n', ({ t, p }) => { const w = myReward(t, p[0]); tx(() => { for (const x of all(`SELECT * FROM redeems WHERE reward_id=? AND status='wait'`, w.id)) run(`DELETE FROM xp WHERE student_id=? AND kind='redeem' AND ref=?`, x.student_id, String(x.id)); run('DELETE FROM rewards WHERE id=?', w.id); }); return {}; }, T);
  on('PATCH', '/api/redeems/:n', ({ t, p, b }) => { const x = one('SELECT x.* FROM redeems x JOIN rewards w ON w.id=x.reward_id JOIN rooms r ON r.id=w.room_id WHERE x.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(p[0]), t.id) || bad('ไม่พบคำขอ', 404); if (x.status !== 'wait') bad('จัดการคำขอนี้ไปแล้ว');
    tx(() => { if (b.status === 'given') run(`UPDATE redeems SET status='given',done_at=? WHERE id=?`, now(), x.id); else if (b.status === 'no') { run(`UPDATE redeems SET status='no',done_at=? WHERE id=?`, now(), x.id); run(`DELETE FROM xp WHERE student_id=? AND kind='redeem' AND ref=?`, x.student_id, String(x.id)); } else bad('สถานะไม่ถูกต้อง'); }); return {}; }, W);
  on('PATCH', '/api/helps/:n', ({ t, p }) => { const h = one('SELECT h.* FROM helps h JOIN rooms r ON r.id=h.room_id WHERE h.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(p[0]), t.id) || bad('ไม่พบคำขอ', 404); run('UPDATE helps SET closed_at=? WHERE id=?', now(), h.id); return {}; }, T);
  // ฝั่งนักเรียน
  const mates = s => all('SELECT id,no,name,pet FROM students WHERE room_id=? AND id<>? ORDER BY no', s.room_id, s.id).map(x => ({ no: x.no, name: firstName(x.name), pet: x.pet }));
  on('GET', '/api/s/:k/mates', ({ p }) => ({ mates: mates(byKey(p[0])) }));
  on('GET', '/api/s/:k/boost', ({ p }) => { const s = byKey(p[0]), r = roomOf(s), d = today(), given = one('SELECT count(*) n FROM kudos WHERE from_id=? AND substr(at,1,10)=?', s.id, d).n, n = subCount(s), pg = one('SELECT * FROM pgoals WHERE student_id=? ORDER BY id DESC LIMIT 1', s.id);
    return { game: !!r.game_on, kudosOn: !!r.kudos_on, now: ms(), have: purse(s.id).have,
      praises: all('SELECT id,kind,msg,xp,at,seen FROM praises WHERE student_id=? ORDER BY id DESC LIMIT 20', s.id),
      kudos: { n: one('SELECT count(*) n FROM kudos WHERE to_id=?', s.id).n, left: Math.max(0, 3 - given), recent: all('SELECT k.id,k.kind,k.at,k.seen,a.no,a.name FROM kudos k LEFT JOIN students a ON a.id=k.from_id WHERE k.to_id=? ORDER BY k.id DESC LIMIT 10', s.id).map(x => ({ id: x.id, kind: x.kind, at: x.at, seen: x.seen, no: x.no, name: firstName(x.name) })) },
      goal: goalOf(r.id), star: starOf(r), plant: plantOf(r.id), watered: !!one('SELECT 1 FROM plants WHERE student_id=? AND date=?', s.id, d),
      rewards: all('SELECT id,title,cost,kind FROM rewards WHERE room_id=? AND active=1 ORDER BY cost', r.id), mine: all('SELECT x.id,x.status,x.cost,x.at,w.title FROM redeems x JOIN rewards w ON w.id=x.reward_id WHERE x.student_id=? ORDER BY x.id DESC LIMIT 10', s.id),
      pgoal: pg ? { id: pg.id, text: pg.text, reflect: pg.reflect || '', done: !!pg.done_at, at: pg.at } : null, pdone: one('SELECT count(*) n FROM pgoals WHERE student_id=? AND done_at IS NOT NULL', s.id).n,
      help: one('SELECT kind,at FROM helps WHERE student_id=? AND closed_at IS NULL ORDER BY id DESC LIMIT 1', s.id) || null,
      gold: r.game_on && r.gold_until > ms() ? { until: r.gold_until, x: r.gold_x || 2 } : null,
      sched: r.game_on ? { fr: r.fr_n ? { n: r.fr_n, xp: r.fr_xp, at: n % r.fr_n } : null, vr: r.vr_p > 0, streak: r.streak_on ? streakOf(s) : null } : null }; });
  on('POST', '/api/s/:k/seen', ({ p }) => { const s = byKey(p[0]); run('UPDATE praises SET seen=1 WHERE student_id=?', s.id); run('UPDATE kudos SET seen=1 WHERE to_id=?', s.id); return {}; });
  on('POST', '/api/s/:k/kudo', ({ p, b }) => { const s = byKey(p[0]), r = roomOf(s); if (!r.kudos_on) bad('ครูปิดการส่งหัวใจในห้องนี้'); const kind = KUDO.includes(b.kind) ? b.kind : 'kind', to = one('SELECT * FROM students WHERE room_id=? AND no=?', s.room_id, Number(b.no)) || bad('ไม่พบเพื่อนคนนี้', 404);
    if (to.id === s.id) bad('ส่งหัวใจให้ตัวเองไม่ได้นะ'); if (one('SELECT count(*) n FROM kudos WHERE from_id=? AND substr(at,1,10)=?', s.id, today()).n >= 3) bad('วันนี้ส่งหัวใจครบ 3 ดวงแล้ว พรุ่งนี้ส่งใหม่ได้');
    if (one('SELECT 1 FROM kudos WHERE from_id=? AND to_id=? AND substr(at,1,10)=?', s.id, to.id, today())) bad('วันนี้ส่งหัวใจให้เพื่อนคนนี้แล้ว ลองส่งให้เพื่อนคนอื่นบ้าง');
    const id = Number(run('INSERT INTO kudos(room_id,from_id,to_id,kind,at) VALUES(?,?,?,?,?)', s.room_id, s.id, to.id, kind, now()).lastInsertRowid); if (r.game_on) { award(to.id, 'kudo', id, 3, firstName(s.name)); award(s.id, 'give', today() + ':' + to.id, 1); } goalOf(s.room_id);
    cast(s.room_id, { t: 'kudo', from: 's' + s.id, to: 's' + to.id, kind }); return { left: Math.max(0, 3 - one('SELECT count(*) n FROM kudos WHERE from_id=? AND substr(at,1,10)=?', s.id, today()).n) }; });
  on('POST', '/api/s/:k/redeem', ({ p, b }) => tx(() => { const s = byKey(p[0]), w = one('SELECT * FROM rewards WHERE id=? AND room_id=? AND active=1', Number(b.id), s.room_id) || bad('ไม่พบรางวัลนี้', 404); if (!gameOn(s.room_id)) bad('ห้องนี้ปิดระบบเกม'); limit('rd' + s.id, 10, 864e5);
    if (one(`SELECT count(*) n FROM redeems WHERE student_id=? AND status='wait'`, s.id).n >= 3) bad('รอครูมอบรางวัลที่แลกไว้ก่อนนะ'); if (purse(s.id).have < w.cost) bad(`ต้องมีพลังงานอย่างน้อย ${w.cost} EXP`);
    const id = Number(run('INSERT INTO redeems(reward_id,student_id,cost,at) VALUES(?,?,?,?)', w.id, s.id, w.cost, now()).lastInsertRowid); award(s.id, 'redeem', id, -w.cost, w.title); return { id }; }));
  on('POST', '/api/s/:k/pgoal', ({ p, b }) => { const s = byKey(p[0]); limit('pg' + s.id, 10, 864e5); const cur = one('SELECT * FROM pgoals WHERE student_id=? AND done_at IS NULL', s.id), text = str(b.text, 140, 'เป้าหมาย');
    if (cur) run('UPDATE pgoals SET text=? WHERE id=?', text, cur.id); else run('INSERT INTO pgoals(student_id,text,at) VALUES(?,?,?)', s.id, text, now()); return {}; });
  on('POST', '/api/s/:k/pgoal/done', ({ p, b }) => { const s = byKey(p[0]), g = one('SELECT * FROM pgoals WHERE student_id=? AND done_at IS NULL', s.id) || bad('ยังไม่มีเป้าหมายที่กำลังทำ'); run('UPDATE pgoals SET done_at=?,reflect=? WHERE id=?', now(), str(b.reflect, 300, 'สิ่งที่ได้เรียนรู้', false) || null, g.id); if (gameOn(s.room_id)) award(s.id, 'pgoal', g.id, 5, g.text); return {}; });
  on('POST', '/api/s/:k/help', ({ p, b }) => { const s = byKey(p[0]); limit('hp' + s.id, 5, 864e5); const kind = HELPK.includes(b.kind) ? b.kind : 'talk'; run('INSERT INTO helps(room_id,student_id,kind,note,at) VALUES(?,?,?,?,?)', s.room_id, s.id, kind, str(b.note, 300, 'ข้อความ', false) || null, now()); castT(s.room_id, { t: 'help', no: s.no, kind }); return {}; });
  on('POST', '/api/s/:k/water', ({ p }) => { const s = byKey(p[0]); if (one('SELECT 1 FROM plants WHERE student_id=? AND date=?', s.id, today())) bad('วันนี้รดน้ำแล้ว พรุ่งนี้มาใหม่นะ'); run('INSERT INTO plants(room_id,student_id,date) VALUES(?,?,?)', s.room_id, s.id, today()); if (gameOn(s.room_id)) award(s.id, 'water', today(), 1); goalOf(s.room_id); const pl = plantOf(s.room_id); cast(s.room_id, { t: 'plant', ...pl, by: 's' + s.id }); return pl; });
  // ความรู้สึกที่เพื่อนเห็นได้ (ตามที่เจ้าของเลือก)
  const canSee = (m, viewerId) => m.vis === 'class' || (m.vis === 'pick' && (() => { try { return JSON.parse(m.share || '[]').includes(viewerId); } catch { return false; } })());
  const moodsFor = s => all(`SELECT x.id,x.no,x.name,m.mood,m.vis,m.share FROM moods m JOIN students x ON x.id=m.student_id WHERE x.room_id=? AND m.date=? AND x.id<>? AND m.vis IN ('class','pick')`, s.room_id, today(), s.id).filter(m => canSee(m, s.id)).map(m => ({ id: 's' + m.id, no: m.no, name: firstName(m.name), mood: m.mood, vis: m.vis }));
  on('GET', '/api/s/:k/moods', ({ p }) => ({ moods: moodsFor(byKey(p[0])) }));

  // ---------- ห้องเรียนโลกเสมือน 3D: ตำแหน่ง แชต อีโมต (ส่งแบบ Server-Sent Events) ----------
  const BAD = [/เหี้ย|เหี่ย|เหื้ย|เชี่ย|เชี้ย|เฮี้ย/g, /สัส|ไอ้สัด|อีสัด|สัดหมา|หน้าสัด/g, /ควย|คว๊ย|ค ว ย/g, /เย็ด|เย็ส/g, /แม่ง|แม่มึง|พ่อมึง|มึง/g, /กู(?![\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]|เกิ|เก)/g, /ส้นตีน|ตีนตบ/g, /กะหรี่|กระหรี่|ดอกทอง|อีดอก|ร่าน|ระยำ|จัญไร|ชาติหมา|ไอ้เวร|อีเวร|ไอ้ควาย|อีควาย|หน้าหี|หีแตก|ปัญญาอ่อน|อีบ้า|ไอ้บ้า|ไอ้โง่|อีโง่|ไอ้อ้วน|อีอ้วน|ไอ้ดำ|อีดำ/g,
    /f+u+c+k+\w*|f\*+ck|sh[i1!]t+|b[i1!]tch\w*|a+s+s+h+o+l+e+|d[i1]ck|pussy|cunt|bastard|motherf\w*|\bwtf\b|\bstfu\b|\bfk\b|idiot|stupid|retard\w*|\bkys\b/gi];
  const PII = [/(https?:\/\/|www\.)\S+/gi, /\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, /(\+?66|0)[\s-]?\d{1,2}[\s-]?\d{3}[\s-]?\d{3,4}/g, /(line\s*id|ไลน์ไอดี|ไอดีไลน์|แอดไลน์)\s*[:：]?\s*\S+/gi];
  const scrub = s => { let t = s, m = 0; for (const re of BAD) t = t.replace(re, x => { m = 1; return '*'.repeat([...x].length); }); for (const re of PII) t = t.replace(re, () => { m = 1; return '•••'; }); return { text: t, masked: m }; };
  const live = new Map(), W3 = { x: 16, z: 16 };
  const L = rid => { let x = live.get(rid); if (!x) live.set(rid, x = { conns: new Set(), ppl: new Map() }); return x; };
  const sse = (c, o) => { try { c.res.write(`data: ${JSON.stringify(o)}\n\n`); } catch {} };
  const cast = (rid, o, f) => { const x = live.get(rid); if (x) for (const c of x.conns) if (!f || f(c)) sse(c, o); };
  const castT = (rid, o) => cast(rid, o, c => c.teacher);
  const wpub = p => ({ look: p.look, id: p.id, no: p.no, name: p.name, pet: p.pet, teacher: !!p.teacher, x: p.x, z: p.z, ry: p.ry, a: p.a, lv: p.lv });
  const clamp = (v, m) => Math.max(-m, Math.min(m, Number(v) || 0));
  const chatOut = (c, full) => ({ id: c.id, who: c.who, sid: c.student_id ? 's' + c.student_id : 't', text: c.text, at: c.at, ...(full ? { raw: c.raw, masked: !!c.masked, hidden: !!c.hidden } : {}) });
  const worldCfg = r => ({ ...wcfgOf(r), layout: LAYOUTS.includes(r.layout) ? r.layout : 'groups4', theme: THEMES.includes((r.theme || '').split(':')[0]) ? r.theme.split(':')[0] : 'bright', amb: AMB.includes((r.theme || '').split(':')[1]) ? r.theme.split(':')[1] : 'none', decor: decorOf(r),
    roster: all('SELECT id,no,name FROM students WHERE room_id=? ORDER BY no', r.id).map(x => ['s' + x.id, x.no, firstName(x.name)]),
    gallery: decorOf(r).includes('gallery') ? all(`SELECT f.id FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments a ON a.id=b.assignment_id WHERE a.room_id=? AND b.status='graded' AND f.mime LIKE 'image/%' ORDER BY f.id DESC LIMIT 8`, r.id).map(x => x.id) : [],
    board: bcfgOf(r), chat_on: !!r.chat_on, kudos_on: !!r.kudos_on, world_on: !!r.world_on, game_on: !!r.game_on, name: r.name, subject: r.subject || '', color: r.color || 0, star: starOf(r), goal: goalOf(r.id), plant: plantOf(r.id), gold: r.game_on && r.gold_until > ms() ? { until: r.gold_until, x: r.gold_x || 2 } : null,
    next: one('SELECT title,due FROM assignments WHERE room_id=? AND due>=? ORDER BY due LIMIT 1', r.id, now()) || null, teacher: one('SELECT name FROM teachers WHERE id=?', r.teacher_id)?.name || '' });
  const liveCfg = rid => { const x = live.get(rid); if (!x) return; const r = one('SELECT * FROM rooms WHERE id=?', rid); cast(rid, { t: 'cfg', cfg: worldCfg(r) }); if (!r.world_on) cast(rid, { t: 'closed' }, c => !c.teacher); };
  const mutedUntil = (rid, sid) => { const m = one('SELECT until FROM mutes WHERE room_id=? AND student_id=?', rid, sid); return m && m.until > ms() ? m.until : 0; };
  const recent = rid => all('SELECT * FROM chat WHERE room_id=? AND hidden=0 ORDER BY id DESC LIMIT 40', rid).reverse().map(c => chatOut(c));
  const stream = (res, r, me, hello) => {
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no', connection: 'keep-alive' }); res.write('retry: 3000\n\n');
    const x = L(r.id), c = { res, id: me.id, teacher: !!me.teacher, sid: me.sid }; let p = x.ppl.get(me.id);
    if (!p) { p = { ...me, x: me.teacher ? 0 : 5.6 + (Math.random() - .5) * 1.6, z: me.teacher ? -3.4 : 4.2 + (Math.random() - .5) * 1.2, ry: Math.PI, a: 'idle', n: 0, moved: 0 }; x.ppl.set(me.id, p); cast(r.id, { t: 'join', p: wpub(p) }); }
    p.n++; x.conns.add(c); sse(c, { t: 'hello', me: me.id, ppl: [...x.ppl.values()].map(wpub), cfg: worldCfg(r), chat: recent(r.id), board: bHello(r.id, c), ...hello });
    res.on('close', () => { x.conns.delete(c); if (--p.n <= 0) { x.ppl.delete(me.id); cast(r.id, { t: 'leave', id: me.id }); if (me.teacher) setLesson(r.id, 0, 'left'); else if (x.hands?.delete(me.id)) castHands(r.id); } if (!x.conns.size) { live.delete(r.id); const b = inkC.get(r.id); if (b && !b.timer) inkC.delete(r.id); } }); };
  const pulse = setInterval(() => { for (const [rid, x] of live) { const mv = [...x.ppl.values()].filter(p => p.moved); if (mv.length) { for (const p of mv) p.moved = 0; cast(rid, { t: 'pos', p: mv.map(p => [p.id, +p.x.toFixed(2), +p.z.toFixed(2), +p.ry.toFixed(2), p.a]) }); } } }, 120); pulse.unref?.();
  const keep = setInterval(() => { for (const x of live.values()) for (const c of x.conns) { try { c.res.write(': k\n\n'); } catch {} } }, 15000); keep.unref?.();
  const EMO = ['wave', 'wai', 'bow', 'clap', 'cheer', 'thumbs', 'heart', 'laugh', 'think', 'hand', 'point', 'shrug', 'jump', 'dance', 'dance2', 'sad', 'cry', 'shy', 'wow', 'sleep', 'f_happy', 'f_laugh', 'f_love', 'f_wow', 'f_sad', 'f_wink', 'f_sleepy', 'f_angry', 'f_shy', 'f_think'];
  // ตัวละครในห้อง 3D: เพศเริ่มต้นตามคำนำหน้าชื่อ นักเรียนเปลี่ยนเองได้ทุกอย่าง (เคารพความหลากหลายทางเพศ)
  const LOOK = { g: ['m', 'f', 'x'], top: ['uni', 'pe', 'scout', 'hoodie', 'tee'], bot: ['shorts', 'pants', 'skirt'], acc: ['none', 'glasses', 'cap', 'band', 'bow', 'flower', 'cat', 'phones', 'crown'] }, ACC_LV = { flower: 2, cat: 3, phones: 4, crown: 5 };
  const sexOf = n => /^\s*(ด\.?ช\.?|เด็กชาย|นาย|mr\.?|master)\s*/i.test(n || '') ? 'm' : /^\s*(ด\.?ญ\.?|เด็กหญิง|นางสาว|น\.ส\.|นาง|miss|mrs\.?|ms\.?)\s*/i.test(n || '') ? 'f' : 'x';
  const lookDef = (name, seed) => { const g = sexOf(name); return { g, sk: seed % 5, hr: g === 'm' ? [0, 1, 6][seed % 3] : g === 'f' ? [2, 3, 4, 5][seed % 4] : [1, 7][seed % 2], hc: [0, 0, 1, 2][seed % 4], top: 'uni', tc: seed % 8, bot: g === 'm' ? 'shorts' : g === 'f' ? 'skirt' : 'pants', acc: 'none' }; };
  const lookOf = (raw, name, seed) => { const d = lookDef(name, seed); try { const o = JSON.parse(raw || 'null'); return o ? { ...d, ...o } : d; } catch { return d; } };
  const lookIn = (b, lv, teacher) => { const n = (v, hi) => Number.isInteger(+v) && +v >= 0 && +v <= hi ? +v : bad('ค่าการแต่งตัวไม่ถูกต้อง'), pick = (v, l) => l.includes(v) ? v : bad('ค่าการแต่งตัวไม่ถูกต้อง');
    const o = { g: pick(b.g, LOOK.g), sk: n(b.sk, 4), hr: n(b.hr, 7), hc: n(b.hc, 6), top: pick(b.top, LOOK.top), tc: n(b.tc, 7), bot: pick(b.bot, LOOK.bot), acc: pick(b.acc || 'none', LOOK.acc) };
    if (!teacher && ACC_LV[o.acc] > lv) bad(`ปลดล็อกเมื่อถึงเลเวล ${ACC_LV[o.acc]}`); return o; };
  const LAYOUTS = ['rows', 'pairs', 'groups4', 'groups6', 'ushape', 'horseshoe', 'square', 'conference', 'facing', 'chevron', 'circle'], THEMES = ['bright', 'calm', 'nature', 'focus', 'creative'], DECOR = ['rules', 'mindset', 'gallery', 'calm', 'reading', 'plants', 'lights', 'bunting', 'rug'], AMB = ['none', 'rain', 'birds', 'lofi'];
  // ห้อง 3D: ประเภทห้อง สีผนัง พื้น ป้ายห้อง และสื่อบนผนัง
  const SCENES = ['class', 'lab', 'library', 'art', 'music', 'garden'], FLOORS = ['auto', 'wood', 'tile', 'carpet', 'grass', 'mat'], WMK = ['img', 'link', 'yt', 'text', 'mat'];
  const wcfgOf = r => { let w = {}; try { w = JSON.parse(r.wcfg || '{}') || {}; } catch {} return { scene: SCENES.includes(w.scene) ? w.scene : 'class', wall: /^#[0-9a-f]{6}$/i.test(w.wall || '') ? w.wall : '', floor: FLOORS.includes(w.floor) ? w.floor : 'auto', banner: String(w.banner || '').slice(0, 60), media: Array.isArray(w.media) ? w.media.slice(0, 8) : [] }; };
  const wcfgIn = (r, b) => { const cur = wcfgOf(r), o = { ...cur }; if (!b || typeof b !== 'object') bad('ข้อมูลไม่ถูกต้อง');
    if ('scene' in b) o.scene = SCENES.includes(b.scene) ? b.scene : bad('ไม่พบประเภทห้องนี้'); if ('wall' in b) o.wall = b.wall === '' ? '' : /^#[0-9a-f]{6}$/i.test(b.wall) ? b.wall.toLowerCase() : bad('สีผนังไม่ถูกต้อง');
    if ('floor' in b) o.floor = FLOORS.includes(b.floor) ? b.floor : bad('ไม่พบแบบพื้นนี้'); if ('banner' in b) o.banner = str(b.banner, 60, 'ป้ายห้อง', false);
    if ('media' in b) { if (!Array.isArray(b.media) || b.media.length > 8) bad('ใส่สื่อบนผนังได้สูงสุด 8 ชิ้น');
      o.media = b.media.map((m, i) => { const k = WMK.includes(m?.k) ? m.k : bad(`สื่อชิ้นที่ ${i + 1} ไม่ถูกต้อง`), t = str(m.t, 80, 'ชื่อสื่อ', k !== 'text'), x = { k, t };
        if (k === 'text') { x.b = str(m.b, 240, 'ข้อความบนป้าย'); x.c = Number.isInteger(m.c) && m.c >= 0 && m.c < 8 ? m.c : 0; }
        else if (k === 'mat') { const mm = one(`SELECT m.id FROM materials m LEFT JOIN posts po ON po.id=m.post_id LEFT JOIN assignments a ON a.id=m.assignment_id WHERE m.id=? AND coalesce(po.room_id,a.room_id)=? AND m.kind='file' AND m.mime LIKE 'image/%'`, Number(m.m), r.id) || bad(`ไม่พบรูปในสื่อชิ้นที่ ${i + 1}`); x.m = mm.id; }
        else { const u = str(m.u, 1000, 'ลิงก์'); if (!/^https:\/\//i.test(u)) bad(`ลิงก์ของสื่อชิ้นที่ ${i + 1} ต้องขึ้นต้นด้วย https://`); if (k === 'yt' && !ytOf(u)) bad(`สื่อชิ้นที่ ${i + 1} ไม่ใช่ลิงก์ YouTube`); x.u = u; }
        return x; }); }
    return o; };
  const wmDir = path.join(cfg.dir, 'wm'); fs.mkdirSync(wmDir, { recursive: true });
  const wmSend = async (r, i, res) => { const m = wcfgOf(r).media[Number(i)]; if (!m || m.k === 'text') bad('ไม่พบภาพ', 404);
    if (m.k === 'mat') { const f = one('SELECT * FROM materials WHERE id=?', m.m) || bad('ไม่พบภาพ', 404); return f.drive_id ? gSend(res, one('SELECT * FROM teachers WHERE id=?', f.teacher_id), f) : send(res, f); }
    let src = m.k === 'yt' ? `https://i.ytimg.com/vi/${ytOf(m.u)}/hqdefault.jpg` : m.k === 'img' ? m.u : (await preview(m.u)).image; if (!src) bad('ไม่พบภาพ', 404);
    const fp = path.join(wmDir, sha(src).slice(0, 32)); try { const buf = fs.readFileSync(fp); res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400' }); return res.end(buf); } catch {}
    let x; try { x = await safeGet(src, 4 * MB); } catch { bad('โหลดภาพไม่ได้', 404); } if (!/^image\/(png|jpe?g|gif|webp)/.test(x.type) || (isShot(src) && (/gif/.test(x.type) || x.body.length < 3000))) bad('โหลดภาพไม่ได้', 404);
    try { fs.writeFileSync(fp, x.body); } catch {} res.writeHead(200, { 'content-type': x.type.split(';')[0], 'cache-control': 'private, max-age=86400' }); res.end(x.body); };
  const decorOf = r => { try { const d = JSON.parse(r.decor || 'null'); return Array.isArray(d) ? d.filter(x => DECOR.includes(x)) : ['rules', 'mindset', 'calm', 'reading', 'plants']; } catch { return ['rules', 'mindset', 'calm', 'reading', 'plants']; } };
  const doMove = (rid, id, b) => { const p = live.get(rid)?.ppl.get(id); if (!p) bad('ยังไม่ได้เข้าห้อง', 409); if (id !== 't' && live.get(rid).lesson) return { lesson: 1 }; p.x = clamp(b.x, W3.x); p.z = clamp(b.z, W3.z); p.ry = Number(b.ry) % (Math.PI * 2) || 0; p.a = ['idle', 'walk', 'run', 'sit', 'squat', 'sneak', 'prone', 'crawl'].includes(b.a) ? b.a : 'idle'; p.moved = 1; return {}; };
  const doAct = (rid, id, b) => { if (!live.get(rid)?.ppl.get(id)) bad('ยังไม่ได้เข้าห้อง', 409); const les = id !== 't' && !!live.get(rid).lesson;
    if (b.o === 'emote') { if (!EMO.includes(b.e)) bad('ไม่รู้จักท่านี้'); if (les && !LESSON_EMO.includes(b.e)) bad('ตอนนี้ครูกำลังสอน ใช้ท่ายกมือหรือปรบมือได้นะ', 409); cast(rid, { t: 'emote', id, e: b.e }); }
    else if (b.o === 'react') { if (!REACT.includes(b.e)) bad('ไม่รู้จักอีโมจินี้'); cast(rid, { t: 'react', id, e: b.e }); }
    else if (les) bad('ตอนนี้ครูกำลังสอน ตั้งใจเรียนก่อนนะ แล้วค่อยเล่นตอนพัก', 409);
    else if (b.o === 'ball') cast(rid, { t: 'ball', by: id, x: clamp(b.x, W3.x), z: clamp(b.z, W3.z), vx: clamp(b.vx, 12), vz: clamp(b.vz, 12) });
    else if (b.o === 'bell' || b.o === 'piano' || b.o === 'lights' || b.o === 'globe') cast(rid, { t: 'fx', by: id, o: b.o, k: Number.isInteger(b.k) ? b.k % 12 : 0 });
    else bad('ไม่รู้จักการกระทำนี้'); return {}; };

  // ---------- กระดานหน้าห้อง: เขียนร่วมกัน เปิดจอฉายสื่อ โหมดสอน (นักเรียนนั่งประจำที่) ----------
  const BW = 1920, BH = 720, BKIND = ['p', 'h', 'e', 't', 'l', 'a', 'r', 'o'], BGS = ['white', 'green', 'grid', 'lines', 'dots'], DRAWS = ['off', 'pick', 'all'];
  const LESSON_EMO = ['hand', 'thumbs', 'clap', 'think', 'wow', 'heart', 'laugh', 'point', 'f_happy', 'f_laugh', 'f_love', 'f_wow', 'f_think', 'f_shy', 'f_wink'], REACT = ['😂', '👏', '😮', '❤️', '🔥', '🤔', '👍', '🎉'];
  const bcfgOf = r => { let o = {}; try { o = JSON.parse(r.bcfg || '{}') || {}; } catch {} return { draw: DRAWS.includes(o.draw) ? o.draw : 'pick', bg: BGS.includes(o.bg) ? o.bg : 'white', seat: o.seat !== 0 }; };
  const setBcfg = (r, b) => { if (!b || typeof b !== 'object') bad('ค่ากระดานไม่ถูกต้อง'); const o = bcfgOf(r);
    if ('draw' in b) o.draw = DRAWS.includes(b.draw) ? b.draw : bad('ค่ากระดานไม่ถูกต้อง'); if ('bg' in b) o.bg = BGS.includes(b.bg) ? b.bg : bad('ค่ากระดานไม่ถูกต้อง'); if ('seat' in b) o.seat = !!b.seat;
    run('UPDATE rooms SET bcfg=? WHERE id=?', JSON.stringify({ ...o, seat: o.seat ? 1 : 0 }), r.id); r.bcfg = JSON.stringify({ ...o, seat: o.seat ? 1 : 0 }); return o; };
  const inkC = new Map();
  const inkOf = rid => { let b = inkC.get(rid); if (!b) { const row = one('SELECT * FROM boards WHERE room_id=?', rid); let ink = [], media = null; try { ink = JSON.parse(row?.ink || '[]'); } catch {} try { media = JSON.parse(row?.media || 'null'); } catch {}
    b = { ink: Array.isArray(ink) ? ink : [], media, disk: row?.disk || null, timer: null }; b.seq = b.ink.reduce((m, o) => Math.max(m, o.id || 0), 0); b.pts = b.ink.reduce((n, o) => n + (o.p?.length || 0), 0); inkC.set(rid, b); } return b; };
  const inkFlush = rid => { const b = inkC.get(rid); if (!b) return; if (b.timer) { clearTimeout(b.timer); b.timer = null; }
    try { run('INSERT INTO boards(room_id,ink,media,disk,at) VALUES(?,?,?,?,?) ON CONFLICT(room_id) DO UPDATE SET ink=excluded.ink,media=excluded.media,disk=excluded.disk,at=excluded.at', rid, JSON.stringify(b.ink), JSON.stringify(b.media), b.disk, ms()); } catch {} };
  const inkSave = rid => { const b = inkC.get(rid); if (!b || b.timer) return; b.timer = setTimeout(() => { b.timer = null; inkFlush(rid); if (!live.get(rid)) inkC.delete(rid); }, 1200); b.timer.unref?.(); };
  const mediaPub = m => m && { kind: m.kind, id: m.id, src: m.src, url: m.kind === 'link' ? m.url : undefined, title: m.title || '', img: !!(m.disk || m.img), page: m.page || 1, play: m.play || null, v: m.v };
  const handsOf = x => [...(x?.hands || new Map()).entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id);
  const castHands = rid => { const x = live.get(rid); cast(rid, { t: 'hands', ids: handsOf(x) }); };
  const bHello = (rid, c) => { const x = live.get(rid), b = inkOf(rid); return { ink: b.ink, media: mediaPub(b.media), lesson: !!x?.lesson, pens: [...(x?.pens || [])], hands: handsOf(x), now: ms() }; };
  const setLesson = (rid, on, why) => { const x = live.get(rid); if (!x || !!x.lesson === !!on) return false; x.lesson = on ? ms() : 0; if (!on && x.hands?.size) { x.hands.clear(); castHands(rid); } cast(rid, { t: 'lesson', on: !!on, why }); return true; };
  const autoLesson = r => { if (bcfgOf(r).seat) setLesson(r.id, 1, 'board'); };
  const canDraw = (r, sid) => { const d = bcfgOf(r).draw; return d === 'all' || (d === 'pick' && !!live.get(r.id)?.pens?.has(sid)); };
  const strokeIn = (s, by, teacher) => { if (!s || typeof s !== 'object' || !BKIND.includes(s.k)) bad('เส้นไม่ถูกต้อง');
    const c = Number.isInteger(s.c) && s.c >= 0 && s.c < 12 ? s.c : bad('สีไม่ถูกต้อง'), w = Number.isInteger(s.w) && s.w >= 1 && s.w <= 90 ? s.w : bad('ขนาดเส้นไม่ถูกต้อง'), p = Array.isArray(s.p) ? s.p : bad('เส้นไม่ถูกต้อง');
    const need = s.k === 't' ? 2 : ['l', 'a', 'r', 'o'].includes(s.k) ? 4 : 0;
    if ((need && p.length !== need) || (!need && (p.length < 2 || p.length > 2400 || p.length % 2)) || !p.every((v, i) => Number.isInteger(v) && v >= -60 && v <= (i % 2 ? BH : BW) + 60)) bad('เส้นไม่ถูกต้อง');
    const o = { k: s.k, c, w, p, by }; if (s.k === 't') { const tx = str(s.s, 120, 'ข้อความ'); o.s = teacher ? tx : scrub(tx).text; } return o; };
  const addInk = (r, by, s, teacher) => { const b = inkOf(r.id), o = strokeIn(s, by, teacher); if (b.ink.length >= 3000 || b.pts + o.p.length > 160000) bad('กระดานเต็มแล้ว ให้ครูล้างกระดานก่อนนะ', 409);
    o.id = ++b.seq; b.ink.push(o); b.pts += o.p.length; inkSave(r.id); cast(r.id, { t: 'ink', s: o }); if (teacher) autoLesson(r); return { id: o.id }; };
  const dropInk = (r, f) => { const b = inkOf(r.id), ids = []; b.ink = b.ink.filter(o => { if (f(o)) { ids.push(o.id); b.pts -= o.p.length; return false; } return true; }); if (ids.length) { inkSave(r.id); cast(r.id, { t: 'unink', ids }); } return { n: ids.length }; };
  const undoInk = (r, by) => { const b = inkOf(r.id); for (let i = b.ink.length - 1; i >= 0; i--) if (b.ink[i].by === by) { const id = b.ink[i].id; return dropInk(r, o => o.id === id); } return { n: 0 }; };
  const mediaSet = (r, m) => { const b = inkOf(r.id), old = b.disk; if (old && m?.disk !== old) { rm([{ disk: old }]); b.disk = null; } if (m?.disk) b.disk = m.disk; b.media = m ? { ...m, v: rnd(6), at: ms() } : null; inkFlush(r.id); cast(r.id, { t: 'media', m: mediaPub(b.media) }); if (m) autoLesson(r); return { m: mediaPub(b.media) }; };
  const mediaOf = async (t, r, b) => {
    if (b.mat != null) { const m = one('SELECT m.* FROM materials m LEFT JOIN posts po ON po.id=m.post_id LEFT JOIN assignments a ON a.id=m.assignment_id WHERE m.id=? AND m.teacher_id IS NOT NULL AND ? > 0 AND (po.room_id=? OR a.room_id=?)', Number(b.mat), t.id, r.id, r.id) || bad('ไม่พบสื่อนี้', 404);
      if (m.kind !== 'file') b = { url: m.url }; else if (m.disk && /^image\//.test(m.mime || '')) return { kind: 'img', mat: m.id, title: m.name }; else if (m.drive_link) b = { url: m.drive_link }; else bad('เปิดบนจอได้เฉพาะรูปภาพ ลิงก์ YouTube Google Slides Docs Drive และ Canva'); }
    const url = str(b.url, 1500, 'ลิงก์'); if (!/^https?:\/\/[^\s]+$/i.test(url)) bad('ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://');
    let pv = null; try { pv = await preview(url); } catch {} const title = (pv?.title || '').slice(0, 160), img = !!pv?.image;
    const yt = ytOf(url); if (yt) { let tt = title; if (!tt) try { const o = await safeGet(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + yt)}`, 64 * 1024); tt = String(JSON.parse(o.body.toString('utf8')).title || '').slice(0, 160); } catch {} const st = Number((url.match(/[?&#](?:t|start)=(\d+)/) || [])[1] || 0); return { kind: 'yt', id: yt, url, title: tt, img: true, play: { on: false, t: Math.min(st, 86400), at: ms() } }; }
    let m = url.match(/docs\.google\.com\/presentation\/d\/(e\/)?([\w-]{20,})/); if (m) return { kind: 'slides', id: (m[1] || '') + m[2], url, title, img, page: 1 };
    m = url.match(/docs\.google\.com\/(document|spreadsheets|drawings)\/d\/(e\/)?([\w-]{20,})/); if (m) return { kind: 'gdoc', src: `https://docs.google.com/${m[1]}/d/${m[2] || ''}${m[3]}/${m[2] ? 'pub?embedded=true' : 'preview'}`, url, title, img };
    m = url.match(/docs\.google\.com\/forms\/d\/e\/([\w-]{20,})/); if (m) return { kind: 'gdoc', src: `https://docs.google.com/forms/d/e/${m[1]}/viewform?embedded=true`, url, title, img };
    m = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{20,})/); if (m) return { kind: 'gdoc', src: `https://drive.google.com/file/d/${m[1]}/preview`, url, title, img };
    m = url.match(/canva\.com\/design\/([\w-]+)\/([\w-]+)/); if (m) return { kind: 'gdoc', src: `https://www.canva.com/design/${m[1]}/${m[2]}/view?embed`, url, title, img };
    if (pv?.image && (pv.image === url || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url))) return { kind: 'img', url, title: title || url.split('/').pop().slice(0, 80) };
    return { kind: 'link', url, title: title || url.replace(/^https?:\/\//, '').slice(0, 80), img }; };
  const mcache = new Map();
  const mimg = async (r, res) => { const m = inkOf(r.id).media || bad('ไม่พบภาพ', 404); let type, body;
    const disk = m.disk || (m.mat && one('SELECT disk,mime FROM materials WHERE id=?', m.mat));
    if (disk) { const d = typeof disk === 'string' ? { disk, mime: m.mime } : disk; type = d.mime || 'image/jpeg'; try { body = fs.readFileSync(path.join(files, d.disk)); } catch { bad('ไม่พบภาพ', 404); } }
    else { const u = m.kind === 'img' ? m.url : one('SELECT image FROM previews WHERE url=?', m.url)?.image; if (!u) bad('ไม่พบภาพ', 404); let c = mcache.get(u);
      if (!c || c.at < ms() - 6e5) { const g = await safeGet(u, 8 * MB).catch(() => bad('โหลดภาพไม่ได้', 404)); if (!/^image\/(jpeg|png|webp|gif)/.test(g.type)) bad('ไม่ใช่ไฟล์ภาพ', 404); c = { type: g.type.split(';')[0], body: g.body, at: ms() }; mcache.set(u, c); if (mcache.size > 30) mcache.delete(mcache.keys().next().value); }
      type = c.type; body = c.body; }
    res.writeHead(200, { 'content-type': type, 'cache-control': 'private, max-age=600', 'x-content-type-options': 'nosniff' }); res.end(body); };
  const IMG_SIG = { 'image/jpeg': [0xff, 0xd8], 'image/png': [0x89, 0x50], 'image/webp': [0x52, 0x49], 'image/gif': [0x47, 0x49] };
  on('POST', '/api/w/:k/ink', ({ p, b }) => { const { s, r, id } = wStu(p[0]); if (!live.get(r.id)?.ppl.get(id)) bad('ยังไม่ได้เข้าห้อง', 409); limit('ink' + s.id, 240, 6e4);
    if (b.op === 'undo') return undoInk(r, id); if (!canDraw(r, id)) bad('ตอนนี้ครูยังไม่เปิดให้เขียนกระดาน ยกมือขอครูก่อนนะ', 403); return addInk(r, id, b.s, false); });
  on('POST', '/api/rooms/:n/w/ink', ({ t, p, b }) => { const r = myRoom(t, p[0]); limit('tink' + t.id, 900, 6e4);
    if (b.op === 'undo') return undoInk(r, 't'); if (b.op === 'clear') return dropInk(r, () => true); if (b.op === 'clearS') return dropInk(r, o => o.by !== 't'); if (b.op === 'clearOf') return dropInk(r, o => o.by === String(b.id)); return addInk(r, 't', b.s, true); }, T);
  on('POST', '/api/rooms/:n/w/lesson', ({ t, p, b }) => { const r = myRoom(t, p[0]); if (!live.get(r.id)?.ppl.get('t')) bad('เข้าห้องเรียน 3D ก่อนนะ', 409); setLesson(r.id, !!b.on, 'teacher'); return { on: !!live.get(r.id).lesson }; }, T);
  on('POST', '/api/rooms/:n/w/pen', ({ t, p, b }) => { const r = myRoom(t, p[0]), x = live.get(r.id) || bad('เข้าห้องเรียน 3D ก่อนนะ', 409), id = String(b.id || '');
    if (!/^s\d+$/.test(id) || !one('SELECT 1 FROM students WHERE id=? AND room_id=?', Number(id.slice(1)), r.id)) bad('ไม่พบนักเรียน', 404); x.pens ||= new Set();
    if (b.on) { x.pens.add(id); if (x.hands?.delete(id)) castHands(r.id); } else x.pens.delete(id); cast(r.id, { t: 'pens', ids: [...x.pens], by: b.on ? id : null }); return { ids: [...x.pens] }; }, T);
  on('POST', '/api/w/:k/hand', ({ p, b }) => { const { s, r, id } = wStu(p[0]), x = live.get(r.id); if (!x?.ppl.get(id)) bad('ยังไม่ได้เข้าห้อง', 409); limit('hd' + s.id, 30, 6e4); x.hands ||= new Map();
    if (b.up) { if (!x.hands.has(id)) x.hands.set(id, ms()); } else x.hands.delete(id); castHands(r.id); return { up: x.hands.has(id) }; });
  on('POST', '/api/rooms/:n/w/hand', ({ t, p, b }) => { const r = myRoom(t, p[0]), x = live.get(r.id); if (b.all) x?.hands?.clear(); else x?.hands?.delete(String(b.id || '')); castHands(r.id); return {}; }, T);
  on('POST', '/api/rooms/:n/w/media', async ({ t, p, b }) => { const r = myRoom(t, p[0]); limit('md' + t.id, 120, 6e4); const bd = inkOf(r.id);
    if (b.off) return mediaSet(r, null);
    if (b.ctl) { const m = bd.media; if (!m || m.kind !== 'yt') bad('ยังไม่ได้เปิดวิดีโอ', 409); m.play = { on: !!b.ctl.on, t: Math.max(0, Math.min(86400, Number(b.ctl.t) || 0)), at: ms() }; inkSave(r.id); cast(r.id, { t: 'mplay', play: m.play }); return { play: m.play }; }
    if (b.page != null) { const m = bd.media; if (!m || m.kind !== 'slides') bad('ยังไม่ได้เปิดสไลด์', 409); const pg = Number(b.page); if (!Number.isInteger(pg) || pg < 1 || pg > 999) bad('เลขหน้าไม่ถูกต้อง'); m.page = pg; inkSave(r.id); cast(r.id, { t: 'mpage', page: m.page }); return { page: m.page }; }
    return mediaSet(r, await mediaOf(t, r, b)); }, T);
  on('POST', '/api/rooms/:n/w/mupload', async ({ t, p, req, url }) => { const r = myRoom(t, p[0]), type = String(req.headers['content-type'] || '').split(';')[0]; limit('mu' + t.id, 60, 36e5);
    if (!IMG_SIG[type]) bad('รองรับรูป JPG PNG WebP หรือ GIF'); const buf = await readBody(req, 8 * MB); if (!IMG_SIG[type].every((v, i) => buf[i] === v)) bad('ไฟล์นี้ไม่ใช่รูปภาพ');
    const disk = 'bd' + rnd(15) + '.' + type.split('/')[1]; fs.writeFileSync(path.join(files, disk), buf); return mediaSet(r, { kind: 'img', disk, mime: type, title: str(url.searchParams.get('name') || 'รูปภาพ', 120, 'ชื่อไฟล์').replace(/\.[a-z0-9]{2,5}$/i, '') }); }, { ...T, raw: 1 });
  on('GET', '/api/rooms/:n/w/mats', ({ t, p }) => { const r = myRoom(t, p[0]);
    return all(`SELECT m.id,m.kind,m.url,m.name,m.mime,coalesce(po.body,a.title) src FROM materials m LEFT JOIN posts po ON po.id=m.post_id LEFT JOIN assignments a ON a.id=m.assignment_id WHERE ? > 0 AND (po.room_id=? OR a.room_id=?) AND (m.kind!='file' OR (m.disk IS NOT NULL AND m.mime LIKE 'image/%') OR m.drive_link IS NOT NULL) ORDER BY m.id DESC LIMIT 60`, t.id, r.id, r.id).map(m => ({ ...m, src: String(m.src || '').slice(0, 60) })); }, T);
  on('GET', '/api/w/:k/mimg', async ({ p, res }) => { const { r } = wStu(p[0]); await mimg(r, res); });
  on('GET', '/api/rooms/:n/w/mimg', async ({ t, p, res }) => { await mimg(myRoom(t, p[0]), res); }, T);
  const postChat = (r, who, sid, text) => { const raw = str(text, 140, 'ข้อความ'), c = scrub(raw), id = Number(run('INSERT INTO chat(room_id,student_id,who,text,raw,masked,at) VALUES(?,?,?,?,?,?,?)', r.id, sid, who, c.text, c.masked ? raw : null, c.masked, now()).lastInsertRowid);
    cast(r.id, { t: 'chat', m: chatOut(one('SELECT * FROM chat WHERE id=?', id)) }); return { id, masked: !!c.masked }; };
  const wStu = k => { const s = byKey(k), r = roomOf(s); if (!r.world_on) bad('ครูปิดห้องเรียนโลกเสมือนไว้', 403); return { s, r, id: 's' + s.id }; };
  on('GET', '/api/w/:k/stream', ({ p, res }) => { const { s, r, id } = wStu(p[0]); limit('ws' + s.id, 40, 6e4);
    stream(res, r, { id, sid: s.id, no: s.no, name: firstName(s.name), pet: s.pet, lv: levelOf(purse(s.id).earned), look: lookOf(s.look, s.name, s.no * 7 + 3) }, { moods: moodsFor(s), muted: mutedUntil(r.id, s.id), mine: { no: s.no, name: firstName(s.name), mood: one('SELECT mood,vis FROM moods WHERE student_id=? AND date=?', s.id, today()) || null } }); });
  const setLook = (rid, id, look) => { const p = live.get(rid)?.ppl.get(id); if (p) p.look = look; cast(rid, { t: 'look', id, look }); return { look }; };
  on('POST', '/api/w/:k/look', ({ p, b }) => { const { s, r, id } = wStu(p[0]); limit('lk' + s.id, 30, 36e5); const look = lookIn(b, levelOf(purse(s.id).earned), false); run('UPDATE students SET look=? WHERE id=?', JSON.stringify(look), s.id); return setLook(r.id, id, look); });
  on('POST', '/api/rooms/:n/w/look', ({ t, p, b }) => { const r = myRoom(t, p[0]), look = lookIn(b, 99, true); run('UPDATE teachers SET look=? WHERE id=?', JSON.stringify(look), t.id); return setLook(r.id, 't', look); }, T);
  on('GET', '/api/w/:k/wm/:n', async ({ p, res }) => { const { r } = wStu(p[0]); limit('wm' + r.id, 2000, 36e5); return wmSend(r, p[1], res); });
  on('GET', '/api/rooms/:n/w/wm/:n', async ({ t, p, res }) => wmSend(myRoom(t, p[0]), p[1], res), T);
  on('GET', '/api/w/:k/gimg/:n', ({ p, res }) => { const { r } = wStu(p[0]); if (!decorOf(r).includes('gallery')) bad('ไม่พบภาพ', 404);
    const f = one(`SELECT f.*,r.teacher_id FROM files f JOIN subs b ON b.id=f.sub_id JOIN assignments a ON a.id=b.assignment_id JOIN rooms r ON r.id=a.room_id WHERE f.id=? AND a.room_id=? AND b.status='graded' AND f.mime LIKE 'image/%'`, Number(p[1]), r.id) || bad('ไม่พบภาพ', 404);
    return f.drive_id ? gSend(res, one('SELECT * FROM teachers WHERE id=?', f.teacher_id), f, req) : send(res, f, req); });
  on('POST', '/api/w/:k/move', ({ p, b }) => { const { r, id } = wStu(p[0]); return doMove(r.id, id, b); });
  on('POST', '/api/w/:k/act', ({ p, b }) => { const { s, r, id } = wStu(p[0]); limit('wa' + s.id, 40, 1e4); return doAct(r.id, id, b); });
  on('POST', '/api/w/:k/chat', ({ p, b }) => { const { s, r } = wStu(p[0]); if (!r.chat_on) bad('ครูปิดแชตอยู่ตอนนี้', 403); const mu = mutedUntil(r.id, s.id); if (mu) bad('ครูพักการแชตของเธอไว้ชั่วคราว', 403); limit('wc' + s.id, 1, 1500); limit('wm' + s.id, 20, 6e4); return postChat(r, `${s.no}. ${firstName(s.name)}`, s.id, b.text); });
  on('POST', '/api/w/:k/report', ({ p, b }) => { const { s, r } = wStu(p[0]), c = one('SELECT * FROM chat WHERE id=? AND room_id=?', Number(b.id), r.id) || bad('ไม่พบข้อความ', 404); if (c.student_id === s.id) bad('รายงานข้อความของตัวเองไม่ได้'); limit('rp' + s.id, 20, 36e5);
    run('INSERT OR IGNORE INTO reports(chat_id,by_id,reason,at) VALUES(?,?,?,?)', c.id, s.id, str(b.reason, 100, 'เหตุผล', false) || null, now()); castT(r.id, { t: 'report', id: c.id }); return {}; });
  // ครูในโลกเสมือน
  on('GET', '/api/rooms/:n/w/stream', ({ t, p, res }) => { const r = myRoom(t, p[0]);
    stream(res, r, { id: 't', teacher: 1, no: 0, name: t.name, pet: 'teacher', lv: 0, look: lookOf(t.look, t.name.replace(/^ครู\s*/, ''), 3) }, { moods: all(`SELECT x.id,x.no,x.name,m.mood,m.vis FROM moods m JOIN students x ON x.id=m.student_id WHERE x.room_id=? AND m.date=?`, r.id, today()).map(m => ({ id: 's' + m.id, no: m.no, name: firstName(m.name), mood: m.mood, vis: m.vis })), muted: 0, mine: { teacher: true, name: t.name } }); }, T);
  on('POST', '/api/rooms/:n/w/move', ({ t, p, b }) => doMove(myRoom(t, p[0]).id, 't', b), T);
  on('POST', '/api/rooms/:n/w/act', ({ t, p, b }) => doAct(myRoom(t, p[0]).id, 't', b), T);
  on('POST', '/api/rooms/:n/w/chat', ({ t, p, b }) => postChat(myRoom(t, p[0]), /^(ครู|อาจารย์)/.test(t.name) ? t.name : 'ครู' + t.name, null, b.text), T);
  on('POST', '/api/rooms/:n/w/say', ({ t, p, b }) => { const r = myRoom(t, p[0]); cast(r.id, { t: 'say', text: str(b.text, 160, 'ประกาศ'), by: t.name }); return {}; }, T);
  on('POST', '/api/rooms/:n/w/gather', ({ t, p }) => { const r = myRoom(t, p[0]), me = live.get(r.id)?.ppl.get('t'); cast(r.id, { t: 'gather', x: me?.x ?? 0, z: me?.z ?? -2.5 }); return {}; }, T);
  on('GET', '/api/rooms/:n/chat', ({ t, p, url }) => { const r = myRoom(t, p[0]), before = Number(url.searchParams.get('before')) || 1e15;
    const items = all('SELECT c.*,(SELECT count(*) FROM reports x WHERE x.chat_id=c.id) reports,(SELECT count(*) FROM reports x WHERE x.chat_id=c.id AND x.closed_at IS NULL) open FROM chat c WHERE c.room_id=? AND c.id<? ORDER BY c.id DESC LIMIT 100', r.id, before);
    return { chat_on: !!r.chat_on, world_on: !!r.world_on, kudos_on: !!r.kudos_on, online: live.get(r.id) ? [...live.get(r.id).ppl.values()].map(wpub) : [],
      items: items.map(c => ({ ...chatOut(c, true), reports: c.reports, open: c.open })), more: items.length === 100,
      reports: all('SELECT x.id,x.reason,x.at,x.chat_id,c.text,c.raw,c.who,c.student_id,b.no bno,b.name bname FROM reports x JOIN chat c ON c.id=x.chat_id LEFT JOIN students b ON b.id=x.by_id WHERE c.room_id=? AND x.closed_at IS NULL ORDER BY x.id DESC', r.id),
      mutes: all('SELECT m.student_id,m.until,s.no,s.name FROM mutes m JOIN students s ON s.id=m.student_id WHERE m.room_id=? AND m.until>?', r.id, ms()) }; }, T);
  on('PATCH', '/api/chat/:n', ({ t, p, b }) => { const c = one('SELECT c.* FROM chat c JOIN rooms r ON r.id=c.room_id WHERE c.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(p[0]), t.id) || bad('ไม่พบข้อความ', 404); run('UPDATE chat SET hidden=? WHERE id=?', b.hidden ? 1 : 0, c.id); if (b.hidden) { run('UPDATE reports SET closed_at=? WHERE chat_id=? AND closed_at IS NULL', now(), c.id); cast(c.room_id, { t: 'hide', id: c.id }); } return {}; }, T);
  on('POST', '/api/reports/:n/close', ({ t, p }) => { const x = one('SELECT x.* FROM reports x JOIN chat c ON c.id=x.chat_id JOIN rooms r ON r.id=c.room_id WHERE x.id=? AND r.id IN (SELECT room_id FROM roomt WHERE teacher_id=?)', Number(p[0]), t.id) || bad('ไม่พบรายงาน', 404); run('UPDATE reports SET closed_at=? WHERE id=?', now(), x.id); return {}; }, T);
  on('POST', '/api/rooms/:n/mute', ({ t, p, b }) => { const r = myRoom(t, p[0]), s = one('SELECT * FROM students WHERE id=? AND room_id=?', Number(b.student_id), r.id) || bad('ไม่พบนักเรียน', 404), m = Number(b.minutes) || 0; if (!(Number.isInteger(m) && m >= 0 && m <= 7 * 1440)) bad('ระยะเวลาไม่ถูกต้อง');
    if (m) run('INSERT INTO mutes(room_id,student_id,until) VALUES(?,?,?) ON CONFLICT(room_id,student_id) DO UPDATE SET until=excluded.until', r.id, s.id, ms() + m * 6e4); else run('DELETE FROM mutes WHERE room_id=? AND student_id=?', r.id, s.id);
    cast(r.id, { t: 'muted', until: m ? ms() + m * 6e4 : 0 }, c => c.sid === s.id); return {}; }, T);
  const castMood = (s, row) => { const x = live.get(s.room_id); if (!x) return; for (const c of x.conns) sse(c, { t: 'mood', id: 's' + s.id, mood: c.teacher || c.sid === s.id || canSee(row, c.sid) ? row.mood : null }); };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), P = url.pathname;
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer'); res.setHeader('x-frame-options', 'DENY');
    res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' data: blob: https://i.ytimg.com; frame-src 'self' https://www.youtube-nocookie.com https://docs.google.com https://drive.google.com https://www.canva.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'self'; base-uri 'none'; form-action 'self'");
    try {
      if (P === '/healthz') { try { one('SELECT 1 x'); return res.end('ok'); } catch { res.writeHead(503); return res.end('db error'); } }
      if (P === '/webhook' && req.method === 'POST') {
        const raw = await readBody(req, 2 * MB), sig = req.headers['x-line-signature'] || '';
        if (!cfg.secret || !same(crypto.createHmac('sha256', cfg.secret).update(raw).digest('base64'), sig)) { res.writeHead(401); return res.end(); }
        const evs = JSON.parse(raw).events || []; res.end('OK'); evs.forEach(enqueue); return;
      }
      if (req.method === 'GET') {
        if (pages[P]) return page(res, pages[P]); if (assets.has(P.slice(1))) return page(res, P.slice(1));
        const s = P.match(/^\/s\/([\w-]{24})$/); if (s) { if (one('SELECT 1 FROM students WHERE key=?', s[1])) res.setHeader('set-cookie', stuCookie(req, s[1])); return page(res, 'student.html'); }
        if (/^\/r\/[\w-]{12,}$/.test(P)) return page(res, 'student.html');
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
  return { server, db, cfg, clock, tick, idle, owner, now, addDay, today, jobs: () => { jobT = 0; return jobs(); } };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createApp(); await app.owner();
  const port = Number(process.env.PORT || 3000);
  app.server.listen(port, () => console.log(`น้องคำแสดพร้อมแล้วที่ ${app.cfg.base} (พอร์ต ${port}) · LINE: ${app.cfg.token && app.cfg.secret ? 'ตั้งค่าแล้ว' : 'ยังไม่ได้ตั้งค่า'}`));
  const timer = setInterval(() => app.tick().catch(e => console.error(e)), 30000);
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => { clearInterval(timer); app.server.close(); await app.idle(); app.db.close(); process.exit(0); });
}
