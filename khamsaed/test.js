import test from 'node:test'; import assert from 'node:assert/strict';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { createApp } from './server.js';
import zlib from 'node:zlib';
// LINE จำลอง: บันทึกทุกคำขอที่ระบบส่งออก
const calls = []; let pushStatus = 200, replyFail = false;
const fake = http.createServer(async (q, s) => { const a = []; for await (const c of q) a.push(c); const b = Buffer.concat(a).toString(); if (q.url.endsWith('/content')) { s.writeHead(200, { 'content-type': 'image/jpeg' }); return s.end('JPEGDATA'); } if (q.url.endsWith('/count')) return s.end('{"count":40}'); calls.push({ url: q.url, body: b && JSON.parse(b), auth: q.headers.authorization, rk: q.headers['x-line-retry-key'] }); s.writeHead(/push|multicast/.test(q.url) ? pushStatus : replyFail && /reply/.test(q.url) && b.includes('"flex"') ? 400 : 200); s.end('{}'); });
const ls = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
// Google จำลอง
const G = { n: 0, folders: [], uploads: [], files: new Map(), upFail: 0, revoked: 0 };
const gfake = http.createServer(async (q, s) => { const a = []; for await (const c of q) a.push(c); const body = Buffer.concat(a), u = new URL(q.url, 'http://x'), J = (o, st = 200, h = {}) => { s.writeHead(st, { 'content-type': 'application/json', ...h }); s.end(JSON.stringify(o)); };
  if (u.pathname === '/token') { const p = new URLSearchParams(body.toString()); if (p.get('grant_type') === 'authorization_code') { const tok = { access_token: 'at1', expires_in: 3600, refresh_token: 'rt1', scope: p.get('code') === 'noscope' ? 'openid email' : 'openid https://www.googleapis.com/auth/drive.file', id_token: 'x.' + Buffer.from(JSON.stringify({ email: 'kru@gmail.com' })).toString('base64url') + '.y' }; return J(tok); } return J({ access_token: 'at2', expires_in: 3600 }); }
  if (u.pathname === '/revoke') { G.revoked++; return J({}); }
  if (u.pathname === '/shot') { G.shots = (G.shots || 0) + 1; if (G.shots === 1) { s.writeHead(200, { 'content-type': 'image/gif' }); return s.end('GIF89a'); } s.writeHead(200, { 'content-type': 'image/jpeg' }); return s.end(Buffer.alloc(5000, 7)); }
  if (q.headers.authorization !== 'Bearer at1' && q.headers.authorization !== 'Bearer at2' && !u.pathname.startsWith('/session')) return J({ error: 'auth' }, 401);
  if (q.method === 'POST' && u.pathname === '/drive/v3/files') { const m = JSON.parse(body); const id = 'F' + ++G.n; G.folders.push({ id, ...m }); return J({ id }); }
  if (q.method === 'POST' && u.pathname === '/upload/drive/v3/files') { if (G.upFail) return J({ error: 'x' }, 500); const m = JSON.parse(body), n = ++G.n; G.uploads.push({ n, ...m, mime: q.headers['x-upload-content-type'] }); s.writeHead(200, { location: `${GURL}/session/${n}` }); return s.end(); }
  if (q.method === 'PUT' && u.pathname.startsWith('/session/')) { const id = 'D' + u.pathname.split('/')[2]; G.files.set(id, body); return J({ id, webViewLink: 'https://drive.google.com/file/d/' + id }); }
  if (u.pathname.startsWith('/thumbimg/')) { G.thumbs = (G.thumbs || 0) + 1; s.writeHead(200, { 'content-type': 'image/jpeg' }); return s.end('JPEGTHUMB'); }
  const m = u.pathname.match(/^\/drive\/v3\/files\/(\w+)$/); if (m && u.searchParams.get('fields') === 'thumbnailLink') return J({ thumbnailLink: `${GURL}/thumbimg/${m[1]}=s220` });
  if (m && u.searchParams.get('alt') === 'media') { if (!G.files.has(m[1])) return J({}, 404); s.writeHead(200, { 'content-type': 'application/octet-stream' }); return s.end(G.files.get(m[1])); }
  J({}, 404); });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ks')); const L = await ls(fake), GURL = await ls(gfake);
const app = createApp({ SHOT_URL: GURL + '/shot?u={u}', PREVIEW_ALLOW_PRIVATE: '1', DATA_DIR: dir, LINE_API: L, LINE_DATA_API: L, LINE_CHANNEL_SECRET: 'sec', LINE_CHANNEL_ACCESS_TOKEN: 'tok', SIGNUP_CODE: 'INV', GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'csec', GOOGLE_AUTH_URL: GURL + '/auth', GOOGLE_TOKEN_URL: GURL + '/token', GOOGLE_API: GURL, GOOGLE_REVOKE_URL: GURL + '/revoke', OWNER_EMAIL: 'own@x.co', OWNER_PASSWORD: 'ownerpass1', PUSH_ALLOW_ANY: '1' });
await app.owner(); const B = await ls(app.server); let n = 0;
const client = () => { let ck = ''; const f = async (m, u, b, h = {}) => { const r = await fetch(B + u, { method: m, headers: { cookie: ck, ...(b && { 'content-type': 'application/json' }), ...h }, body: b && (typeof b === 'string' ? b : JSON.stringify(b)) }); const c = r.headers.getSetCookie()[0]; if (c) ck = c.split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, h: r.headers }; }; f.ck = () => ck; return f; };
const hook = async (ev, sig) => { const b = JSON.stringify({ events: [ev] }); const r = await fetch(B + '/webhook', { method: 'POST', body: b, headers: { 'x-line-signature': sig ?? crypto.createHmac('sha256', 'sec').update(b).digest('base64') } }); await app.idle(); return r.status; };
const say = async (text, uid = 'U1', group = 'G1', extra = {}) => { calls.length = 0; await hook({ type: 'message', webhookEventId: 'e' + ++n, replyToken: 'r' + n, source: group ? { type: 'group', groupId: group, userId: uid } : { type: 'user', userId: uid }, message: typeof text === 'string' ? { type: 'text', id: 'm' + n, text } : { id: 'm' + n, ...text }, ...extra }); return calls.flatMap(c => c.body?.messages || []).map(m => m.text || JSON.stringify(m)).join('\n---\n'); };
const t1 = client(), t2 = client(); let room, a1, data; const load = async () => data = (await t1('GET', '/api/rooms/' + room)).j;
const due = d => app.addDay(app.today(), d) + 'T23:59';

test('สมัครและเข้าสู่ระบบ', async () => {
  assert.equal((await t1('POST', '/api/signup', { email: 'a@x.co', name: 'ครูเอ', password: 'password1', code: 'no', consent: true })).s, 400);
  assert.match((await t1('POST', '/api/signup', { email: 'a@x.co', name: 'ครูเอ', password: 'password1', code: 'INV' })).j.error, /ยอมรับ/);
  assert.equal((await t1('POST', '/api/signup', { email: 'a@x.co', name: 'ครูเอ', password: 'password1', code: 'INV', consent: true })).s, 200);
  assert.equal((await t2('POST', '/api/signup', { email: 'b@x.co', name: 'ครูบี', password: 'password1', code: 'INV', consent: true, school: 'โรงเรียนบี' })).s, 200);
  assert.equal((await client()('POST', '/api/login', { email: 'a@x.co', password: 'wrong' })).s, 400);
  assert.equal((await client()('GET', '/api/rooms')).s, 401);
  assert.equal((await t1('POST', '/api/rooms', { name: 'x' }, { origin: 'https://evil.example' })).s, 403);
});
test('สร้างห้อง นำเข้ารายชื่อ และครูคนอื่นเข้าไม่ได้', async () => {
  room = (await t1('POST', '/api/rooms', { name: 'ม.2/1' })).j.id;
  const imp = await t1('POST', `/api/rooms/${room}/students`, { rows: [{ no: 1, code: '1001', name: 'ต้นกล้า ใจดี' }, { no: 2, code: '1002', name: 'ใบข้าว' }, { no: 3, code: '1003', name: '=SUM(1)' }] }); assert.deepEqual(imp.j, { add: 3, upd: 0 });
  assert.match((await t1('POST', `/api/rooms/${room}/students`, { rows: [{ no: 1, code: '9', name: 'x' }] })).j.error, /เลขที่ 1 ซ้ำ/);
  assert.match((await t1('POST', `/api/rooms/${room}/students`, { rows: [{ code: '7', name: 'a' }, { code: '7', name: 'b' }] })).j.error, /ซ้ำ/);
  assert.deepEqual((await t1('POST', `/api/rooms/${room}/students`, { rows: [{ no: 2, code: '1001', name: 'ต้นกล้า ใจดีมาก' }, { no: 1, code: '1002', name: 'ใบข้าว' }] })).j, { add: 0, upd: 2 }, 'สลับเลขที่ได้');
  await t1('POST', `/api/rooms/${room}/students`, { rows: [{ no: 1, code: '1001', name: 'ต้นกล้า ใจดีมาก' }, { no: 2, code: '1002', name: 'ใบข้าว' }] });
  await load(); assert.equal(data.students.length, 3); assert.equal(data.students[0].code, '1001'); assert.equal(data.students[0].name, 'ต้นกล้า ใจดีมาก'); assert.ok(data.key);
  for (const [m, u] of [['GET', '/api/rooms/' + room], ['DELETE', '/api/rooms/' + room], ['PATCH', '/api/students/' + data.students[0].id], ['GET', `/api/rooms/${room}/export.csv`]]) assert.equal((await t2(m, u, m === 'PATCH' ? { name: 'x' } : undefined)).s, 404);
});
test('webhook ปฏิเสธลายเซ็นปลอมและข้อความซ้ำ', async () => {
  assert.equal(await hook({ type: 'join' }, 'bad'), 401); await say('เมนู', 'U1', null); assert.equal(calls.length, 1); assert.equal(calls[0].auth, 'Bearer tok');
  calls.length = 0; await hook({ type: 'message', webhookEventId: 'e' + n, replyToken: 'z', source: { type: 'user', userId: 'U1' }, message: { type: 'text', text: 'เมนู' } }); assert.equal(calls.length, 0);
});
test('ผูกกลุ่ม และบอทให้ลิงก์ส่งงาน', async () => {
  assert.match(await say('ผูกห้อง AAAAAA'), /ไม่ถูกต้อง/); assert.match(await say('ผูกห้อง ' + data.link_code), new RegExp('เรียบร้อย[\\s\\S]*/r/' + data.key)); await load(); assert.ok(data.linked); assert.equal(data.members, 40); const lc = (await t1('POST', '/api/me/line')).j.code; assert.match(await say('ครู ' + lc), /ผูก LINE นี้กับครู/); assert.ok((await t1('GET', '/api/me')).j.lineMe);
  assert.match(await say('ส่ง'), new RegExp('/r/' + data.key)); assert.match(await say('งาน'), /ยังไม่มีงาน/); assert.equal(await say('คุยเล่นกัน'), ''); assert.equal(await say({ type: 'image' }), '', 'รูปในกลุ่มไม่ตอบ');
});
test('สั่งงาน: ประกาศพร้อมลิงก์ ฝากไปกับข้อความตอบกลับ ครั้งเดียว', async () => {
  calls.length = 0; a1 = (await t1('POST', `/api/rooms/${room}/assignments`, { title: 'งานหนึ่ง', due: due(2), max: 10 })).j.id; await app.tick(); assert.equal(calls.length, 0);
  const ann = await say('สวัสดี'); assert.match(ann, new RegExp('งานใหม่[\\s\\S]*/r/' + data.key + '\\?a=' + a1)); assert.match(ann, /"type":"flex"/); assert.match(calls[0].url, /reply/); assert.equal(await say('สวัสดี'), '');
  assert.match(await say('งาน'), /carousel[\s\S]*งานหนึ่ง[\s\S]*ส่งแล้ว 0\/3 คน/); assert.match(await say('งาน ' + a1), /ยังไม่ส่ง: เลขที่ 1, 2, 3/); assert.match(await say('งาน 99999'), /ไม่พบงาน/);
});
test('คำสั่งใหม่: งานวันนี้ ใกล้ส่ง เลยกำหนด สรุป เช็กรายคน เมนู ปุ่มลัด', async () => {
  const menu = await say('เมนู'); for (const w of ['งานวันนี้', 'ใกล้ส่ง', 'เลยกำหนด', 'งานค้าง', 'สรุปห้อง', 'เช็กงานของฉัน', 'ขอลิงก์ส่งงาน']) assert.ok(menu.includes(w), w); assert.match(menu, /quickReply/);
  assert.match(await say('งานวันนี้'), /งานที่ครูสั่งวันนี้[\s\S]*งานหนึ่ง/); assert.match(await say('ใกล้ส่ง'), /งานใกล้ครบกำหนด[\s\S]*งานหนึ่ง/); assert.match(await say('เลยกำหนด'), /ไม่มีงานเลยกำหนดค้าง/);
  assert.match(await say('งานค้าง'), /สรุปคนที่ยังไม่ส่ง/); assert.match(await say('ใครไม่ส่ง'), /สรุปคนที่ยังไม่ส่ง/); assert.match(await say('สรุป'), /ส่งงานแล้วรวม 0%/);
  assert.match(await say('เช็ก'), /เช็ก 12/); assert.match(await say('เช็ก 1'), /ต้นกล้า ใจดีมาก[\s\S]*ยังไม่ส่ง 1 งาน/); assert.match(await say('เช็ก 1002'), /ใบข้าว/); assert.match(await say('รหัส 1003'), /SUM/);
  assert.match(await say('เช็ก ต้นกล้า'), /ต้นกล้า ใจดีมาก/); assert.match(await say('ชื่อ ไม่มีคนนี้'), /ไม่พบ/); assert.match(await say('2'), /ใบข้าว/); assert.equal(await say('999'), '');
});
let k1;
test('นักเรียนส่งงานทางเว็บด้วยรหัสประจำตัว', async () => {
  const st = client(); assert.equal((await st('GET', '/r/' + data.key)).s, 200); assert.equal((await st('GET', '/api/r/' + data.key)).j.list.length, 1);
  assert.equal((await st('POST', `/api/r/${data.key}/who`, { code: '9999' })).s, 400); const w = (await st('POST', `/api/r/${data.key}/who`, { code: ' 1001 ' })).j; assert.equal(w.name, 'ต้นกล้า ใจดีมาก'); k1 = w.key;
  assert.equal((await fetch(`${B}/api/s/${k1}/${a1}/file?name=a.pdf`, { method: 'POST', body: 'PDF', headers: { 'content-type': 'application/pdf' } })).status, 200);
  assert.equal((await st('POST', `/api/s/${k1}/${a1}/link`, { url: 'javascript:alert(1)' })).s, 400);
  assert.equal((await st('POST', `/api/s/${k1}/${a1}/link`, { url: 'https://drive.google.com/x' })).s, 200);
  assert.equal((await st('POST', `/api/s/${k1}/${a1}/text`, { text: 'ทำครบ' })).s, 200);
  await load(); assert.equal(data.subs.length, 0, 'แนบแล้วแต่ยังไม่กดส่ง ครูยังไม่เห็นงาน'); assert.equal(data.editing.length, 1); assert.equal((await st('GET', '/api/s/' + k1)).j.list[0].status, 'draft');
  assert.equal((await st('POST', `/api/s/${k1}/${a1}/turnin`)).s, 200);
  const k2 = (await st('POST', `/api/r/${data.key}/who`, { code: '1002' })).j.key; assert.equal((await st('POST', `/api/s/${k2}/${a1}/turnin`)).s, 400, 'ยังไม่แนบอะไร ส่งไม่ได้'); await st('POST', `/api/s/${k2}/${a1}/text`, { text: 'ส่งค่ะ' }); await st('POST', `/api/s/${k2}/${a1}/turnin`);
  const me = (await st('GET', '/api/s/' + k1)).j.list[0]; assert.equal(me.links, 'https://drive.google.com/x'); assert.equal(me.files.length, 1);
  await load(); assert.equal(data.subs.length, 2); const f = data.files[0].id; assert.equal((await t1('GET', '/file/' + f)).j, 'PDF'); assert.equal((await t2('GET', '/file/' + f)).s, 404);
  assert.equal((await client()('GET', `/file/${f}?k=${k2}`)).s, 404); assert.equal((await client()('GET', `/file/${f}?k=${k1}`)).s, 200);
});
test('การ์ดไม่ผ่าน: ตอบเป็นข้อความแทน', async () => {
  replyFail = true; const out = await say('งาน'); replyFail = false; assert.equal(calls.length, 2); assert.equal(calls[1].body.messages[0].type, 'text'); assert.match(calls[1].body.messages[0].text, /ส่งงานที่\n.*\/r\//); assert.match(JSON.stringify(calls[1].body.messages), /อัปเดตการส่งงาน.*เลขที่ 1, 2 ส่งแล้ว/);
});
test('ทวงทั้งหมด ตารางส่ง อัปเดตการส่ง ฉลองส่งครบ และแชตส่วนตัว', async () => {
  assert.doesNotMatch(await say('สวัสดี'), /อัปเดตการส่งงาน/, 'อัปเดตครั้งเดียว');
  assert.match(await say('ทวง'), /ทวงงาน[\s\S]*ส่งงานเลย/); assert.match(await say('ทวง ' + a1), /ยังรออยู่นะ: เลขที่ 3/); assert.match(await say('ตารางส่ง'), /ตารางส่งงาน[\s\S]*งานหนึ่ง/);
  const one = (await t1('POST', '/api/assignments', { rooms: [room], title: 'งานเดี่ยว', due: due(1), max: 5, assign_all: false, students: [data.students[0].id], announce: false })).j.id;
  await client()('POST', `/api/s/${k1}/${one}/text`, { text: 'เสร็จ' }); await client()('POST', `/api/s/${k1}/${one}/turnin`); await new Promise(r => setTimeout(r, 30)); assert.match(await say('ครับ'), /ส่งครบทุกคนแล้ว/);
  await t1('DELETE', '/api/assignments/' + one);
  assert.match(await say('งานของฉัน', 'U9', null), /ผูก LINE กับรหัสนักเรียนก่อน/); assert.match(await say('ผูก 1001', 'U9', null), /เลขที่ 1/); assert.match(await say('งานของฉัน', 'U9', null), /ต้นกล้า ใจดีมาก/);
  assert.match(await say('ผูกฉัน 1002', 'U8'), /เลขที่ 2/);
});
test('ทวงอัตโนมัติ: รอฟรีก่อน แล้ว push เมื่อครบ 2 ชม.', async () => {
  const at = Date.parse(app.addDay(app.today(), 1) + 'T17:00:30+07:00'); app.clock.skew = at - Date.now(); calls.length = 0; await app.tick(); assert.equal(calls.length, 0);
  app.clock.skew += 2 * 36e5; await app.tick(); assert.equal(calls.length, 1); assert.match(calls[0].url, /push/); assert.equal(calls[0].body.to, 'G1'); assert.ok(calls[0].rk); const m0 = calls[0].body.messages[0]; assert.equal(m0.type, 'flex'); assert.match(m0.altText, /ยังรออยู่นะ: เลขที่ 3/); assert.match(JSON.stringify(m0), /\/r\//);
  await app.tick(); assert.equal(calls.length, 1, 'ห้ามทวงซ้ำ');
});
test('ไม่ push กลางดึก', async () => { await load(); assert.ok(data.outbox.every(o => !o.push_at || (o.push_at.slice(11, 13) >= '06' && o.push_at.slice(11, 13) < '21'))); });
test('โควตาเต็ม: กลับไปรอส่งฟรี', async () => {
  app.clock.skew += 24.1 * 36e5; pushStatus = 429; calls.length = 0; await app.tick(); assert.equal(calls.length, 1); await app.tick(); assert.equal(calls.length, 1); await load(); assert.ok(data.outbox.some(o => /โควตา/.test(o.err || ''))); pushStatus = 200;
  assert.match(await say('ครับ'), /ยังรออยู่นะ/); assert.match(calls[0].url, /reply/);
});
test('ตรวจ ให้แก้ ส่งใหม่', async () => {
  const s = data.students[0]; assert.equal((await t1('POST', `/api/assignments/${a1}/grade`, { student: s.id, status: 'graded', score: 11 })).s, 400);
  await t1('POST', `/api/assignments/${a1}/grade`, { student: s.id, status: 'redo', feedback: 'แก้ข้อ 2' }); const st = client(); assert.equal((await st('GET', '/api/s/' + k1)).j.list[0].status, 'redo'); assert.equal((await st('POST', `/api/s/${k1}/${a1}/text`, { text: 'แก้แล้ว' })).s, 200);
  assert.equal((await t1('POST', `/api/assignments/${a1}/grade`, { student: s.id, status: 'graded', score: 9 })).s, 409, 'ยังไม่กดส่งใหม่ ครูตรวจไม่ได้'); assert.equal((await st('POST', `/api/s/${k1}/${a1}/turnin`)).s, 200);
  await t1('POST', `/api/assignments/${a1}/grade`, { student: s.id, status: 'graded', score: 9, feedback: 'ดีมาก' }); assert.equal((await st('POST', `/api/s/${k1}/${a1}/text`, { text: 'x' })).s, 400); const fin = (await st('GET', '/api/s/' + k1)).j.list[0]; assert.equal(fin.status, 'done'); assert.equal(fin.score, undefined); assert.equal(fin.feedback, '', 'นักเรียนไม่เห็นคะแนนและความเห็นเมื่อตรวจแล้ว');
});
test('สื่อแนบ หัวข้อ เลือกนักเรียน และสั่งหลายห้อง', async () => {
  const up = await fetch(`${B}/api/materials?name=${encodeURIComponent('ใบงาน.pdf')}`, { method: 'POST', body: 'MAT', headers: { 'content-type': 'application/pdf', cookie: t1.ck() } }).then(r => r.json()); assert.ok(up.id);
  assert.equal((await t1('POST', '/api/assignments', { rooms: [room], title: 'x', due: due(3), max: 5, materials: [{ kind: 'youtube', url: 'https://evil.example/v' }] })).s, 400);
  const room2 = (await t1('POST', '/api/rooms', { name: 'ม.2/2' })).j.id; await t1('POST', `/api/rooms/${room2}/students`, { rows: [{ code: '2001', name: 'ข้าวปุ้น' }] });
  assert.equal((await t2('POST', '/api/assignments', { rooms: [room], title: 'x', due: due(3), max: 5 })).s, 404);
  const multi = (await t1('POST', '/api/assignments', { rooms: [room, room2], title: 'ใบงานพืช', topic: 'บทที่ 1 พืช', due: due(3), max: 10, announce: false, materials: [{ id: up.id }, { kind: 'youtube', url: 'https://youtu.be/abc' }, { kind: 'drive', url: 'https://drive.google.com/file/d/1' }, { kind: 'link', url: 'https://example.com' }] })).j; assert.equal(multi.ids.length, 2);
  await load(); const A = data.assignments.find(a => a.id === multi.ids[0]); assert.equal(A.materials.length, 4); assert.equal(data.topics[0].name, 'บทที่ 1 พืช'); assert.equal(A.topic_id, data.topics[0].id);
  const r2 = (await t1('GET', '/api/rooms/' + room2)).j, A2 = r2.assignments[0]; assert.equal(A2.materials.length, 4); const f1 = A.materials.find(m => m.kind === 'file'), f2 = A2.materials.find(m => m.kind === 'file'); assert.notEqual(f1.id, f2.id);
  assert.equal((await client()('GET', `/m/${f1.id}?k=${k1}`)).j, 'MAT'); assert.equal((await client()('GET', `/m/${f1.id}?k=${r2.students[0].key}`)).s, 404); assert.equal((await t2('GET', '/m/' + f1.id)).s, 404);
  const sel = (await t1('POST', '/api/assignments', { rooms: [room], title: 'เฉพาะบางคน', due: due(3), max: 5, assign_all: false, students: [data.students[1].id], announce: false })).j.id;
  assert.equal((await t1('POST', '/api/assignments', { rooms: [room, room2], title: 'y', due: due(3), max: 5, assign_all: false, students: [data.students[1].id] })).s, 400);
  const c1 = client(); assert.ok(!(await c1('GET', '/api/s/' + k1)).j.list.some(a => a.id === sel), 'คนที่ไม่ได้รับมอบหมายไม่เห็นงาน'); assert.equal((await c1('POST', `/api/s/${k1}/${sel}/text`, { text: 'x' })).s, 404);
  assert.match(await say('งาน ' + sel), /ยังไม่ส่ง: เลขที่ 2"/);
  assert.equal((await t1('PATCH', '/api/assignments/' + multi.ids[0], { title: 'ใบงานพืช', due: due(3), max: 10, topic: 'บทที่ 2', materials: [{ kind: 'link', url: 'https://example.com' }] })).s, 200);
  await load(); assert.equal(data.assignments.find(a => a.id === multi.ids[0]).materials.length, 1); assert.equal((await client()('GET', `/m/${f1.id}?k=${k1}`)).s, 404);
});
test('ส่งงานแบบ Classroom: ร่าง ส่ง ยกเลิกการส่ง ลบไฟล์/ลิงก์/ข้อความ ส่งใหม่ และครูเห็นแบบเรียลไทม์', async () => {
  await load(); const s = (await t1('POST', `/api/rooms/${room}/students`, { rows: [{ no: 40, code: '4040', name: 'ด.ญ. แก้งาน ได้เสมอ' }] }), await load(), data.students.find(x => x.code === '4040')), k = s.key, c = client(), up = (n, b) => fetch(`${B}/api/s/${k}/${aid}/file?name=${n}`, { method: 'POST', body: b, headers: { 'content-type': 'application/pdf' } });
  const aid = (await t1('POST', '/api/assignments', { rooms: [room], title: 'งานแก้ไขได้', due: due(2), max: 10, announce: false })).j.id;
  const E = await sseOpen('/api/events', t1.ck()); await E.wait(e => e.t === 'hello'); const E2 = await sseOpen('/api/events', t2.ck()); await E2.wait(e => e.t === 'hello');
  assert.equal((await fetch(`${B}/api/events`)).status, 401, 'ต้องเข้าสู่ระบบครู');
  assert.equal((await up('v1.pdf', 'V1')).status, 200); await c('POST', `/api/s/${k}/${aid}/link`, { url: 'https://canva.com/a' }); await c('POST', `/api/s/${k}/${aid}/text`, { text: 'ร่างแรก' });
  const mine = async () => (await c('GET', '/api/s/' + k)).j.list.find(x => x.id === aid);
  let m = await mine(); assert.equal(m.status, 'draft'); assert.equal(m.files.length, 1); await load(); assert.ok(!data.subs.some(b => b.a === aid), 'ครูยังไม่เห็นร่าง');
  const x0 = (await c('GET', `/api/s/${k}/game`)).j.xp;
  assert.equal((await c('POST', `/api/s/${k}/${aid}/turnin`)).s, 200); const ev = await E.wait(e => e.t === 'sub' && e.kind === 'turnin' && e.a === aid); assert.equal(ev.s, s.id); assert.equal(ev.room, room); assert.equal(ev.no, s.no);
  await load(); assert.equal(data.subs.find(b => b.a === aid && b.s === s.id).status, 'sent'); assert.ok((await c('GET', `/api/s/${k}/game`)).j.xp > x0, 'ได้ EXP เมื่อกดส่ง');
  assert.equal((await c('POST', `/api/s/${k}/${aid}/link`, { url: 'https://canva.com/b' })).s, 409, 'ส่งแล้วต้องยกเลิกการส่งก่อนแก้'); assert.equal((await up('v2.pdf', 'V2')).status, 409);
  const fid = m.files[0].id, disk = app.db.prepare('SELECT disk FROM files WHERE id=?').get(fid).disk; assert.equal((await c('DELETE', `/api/s/${k}/${aid}/file/${fid}`)).s, 409);
  assert.equal((await c('POST', `/api/s/${k}/${aid}/unsubmit`)).s, 200); await E.wait(e => e.t === 'sub' && e.kind === 'unsubmit' && e.a === aid);
  m = await mine(); assert.equal(m.status, 'draft'); assert.equal(m.files.length, 1, 'ยกเลิกการส่งแล้วไฟล์ยังอยู่'); assert.equal((await c('GET', `/api/s/${k}/game`)).j.xp, x0, 'ยกเลิกแล้ว EXP ของงานนี้คืน');
  await load(); assert.ok(!data.subs.some(b => b.a === aid), 'ครูเห็นเป็นยังไม่ส่ง'); assert.ok(data.editing.some(([a, st]) => a === aid && st === s.id));
  assert.equal((await c('POST', `/api/s/${k}/${aid}/unsubmit`)).s, 409);
  assert.equal((await c('DELETE', `/api/s/${k}/${aid}/file/999999`)).s, 404); assert.notEqual((await client()('DELETE', `/api/s/${data.students[0].key}/${aid}/file/${fid}`)).s, 200, 'ลบไฟล์ของคนอื่นไม่ได้');
  assert.equal((await c('DELETE', `/api/s/${k}/${aid}/file/${fid}`)).s, 200); await new Promise(r => setTimeout(r, 50)); assert.ok(!fs.existsSync(path.join(dir, 'files', disk)), 'ลบไฟล์ออกจากเครื่องจริง');
  assert.equal((await c('POST', `/api/s/${k}/${aid}/unlink`, { url: 'https://nope' })).s, 404); assert.equal((await c('POST', `/api/s/${k}/${aid}/unlink`, { url: 'https://canva.com/a' })).s, 200);
  assert.equal((await c('POST', `/api/s/${k}/${aid}/text`, { text: '', replace: true })).s, 200); m = await mine(); assert.equal(m.files.length + (m.links ? 1 : 0) + (m.text ? 1 : 0), 0);
  assert.equal((await c('POST', `/api/s/${k}/${aid}/turnin`)).s, 400, 'ไม่มีงานแนบ ส่งไม่ได้');
  await up('v2.pdf', 'V2'); await c('POST', `/api/s/${k}/${aid}/text`, { text: 'ฉบับแก้', replace: true }); await c('POST', `/api/s/${k}/${aid}/text`, { text: 'ฉบับแก้ล่าสุด', replace: true });
  assert.equal((await c('POST', `/api/s/${k}/${aid}/turnin`)).s, 200); m = await mine(); assert.equal(m.status, 'checking'); assert.equal(m.text, 'ฉบับแก้ล่าสุด'); assert.deepEqual(m.files.map(f => f.name), ['v2.pdf']);
  await t1('POST', `/api/assignments/${aid}/grade`, { student: s.id, status: 'graded', score: 8 }); await E.wait(e => e.t === 'sub' && e.kind === 'grade' && e.a === aid);
  assert.equal((await c('POST', `/api/s/${k}/${aid}/unsubmit`)).s, 400, 'ครูตรวจแล้ว ยกเลิกการส่งไม่ได้');
  await t1('POST', `/api/assignments/${aid}/grade`, { student: s.id, status: 'redo', feedback: 'เพิ่มบทสรุป' }); m = await mine(); assert.equal(m.status, 'redo'); assert.equal(m.feedback, 'เพิ่มบทสรุป');
  await c('POST', `/api/s/${k}/${aid}/text`, { text: 'มีบทสรุปแล้ว', replace: true }); m = await mine(); assert.equal(m.status, 'draft'); assert.equal(m.feedback, 'เพิ่มบทสรุป', 'ยังเห็นคำแนะนำของครูตอนแก้');
  await c('POST', `/api/s/${k}/${aid}/turnin`); await load(); assert.equal(data.subs.find(b => b.a === aid && b.s === s.id).status, 'sent');
  await t1('POST', `/api/assignments/${aid}/grade`, { student: s.id, status: 'none' }); await c('POST', `/api/s/${k}/${aid}/done`); assert.equal((await mine()).status, 'checking'); assert.equal((await c('POST', `/api/s/${k}/${aid}/unsubmit`)).s, 200); assert.equal((await mine()).status, 'todo', 'ยกเลิก “ทำแล้ว” กลับเป็นต้องส่ง');
  const past = (await t1('POST', '/api/assignments', { rooms: [room], title: 'ปิดรับแล้ว', due: due(1), max: 5, announce: false, late_ok: false })).j.id; await c('POST', `/api/s/${k}/${past}/done`); app.db.prepare('UPDATE assignments SET due=? WHERE id=?').run('2020-01-01T00:00:00', past);
  assert.equal((await c('POST', `/api/s/${k}/${past}/unsubmit`)).s, 400, 'เลยกำหนดและปิดรับแล้ว ยกเลิกการส่งไม่ได้');
  assert.ok(!E2.ev.some(e => e.t === 'sub'), 'ครูคนอื่นไม่ได้รับเหตุการณ์ของห้องนี้'); E.close(); E2.close();
  await t1('DELETE', '/api/assignments/' + aid); await t1('DELETE', '/api/assignments/' + past); await t1('DELETE', '/api/students/' + s.id);
});
// บริการ push จำลอง: ถอดรหัสข้อความตามมาตรฐาน RFC 8291 และตรวจลายเซ็น VAPID เพื่อยืนยันว่าเครื่องจริงจะอ่านได้
const PUSHED = [];
const mkSub = async (path_) => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); const auth = crypto.randomBytes(16); return { e, auth, sub: { endpoint: PUSH + path_, keys: { p256dh: e.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } }; };
const SUBS = new Map(); let PUSH;
{ const srv = http.createServer((req, res) => { const ch = []; req.on('data', c => ch.push(c)); req.on('end', () => { const buf = Buffer.concat(ch), who = SUBS.get(req.url); if (req.url === '/gone') { res.writeHead(410); return res.end(); }
    try { const salt = buf.subarray(0, 16), idlen = buf[20], asPub = buf.subarray(21, 21 + idlen), ct = buf.subarray(21 + idlen), uaPub = who.e.getPublicKey(), hk = (sa, ikm, info, l) => Buffer.from(crypto.hkdfSync('sha256', ikm, sa, info, l));
      const ikm = hk(who.auth, who.e.computeSecret(asPub), Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]), 32), d = crypto.createDecipheriv('aes-128-gcm', hk(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), hk(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12));
      d.setAuthTag(ct.subarray(-16)); const pt = Buffer.concat([d.update(ct.subarray(0, -16)), d.final()]); assert.equal(pt.at(-1), 2);
      const [, t, k] = req.headers.authorization.match(/^vapid t=([^,]+), k=(.+)$/), [h, pl, sig] = t.split('.'), pub = Buffer.from(k, 'base64url');
      const ok = crypto.verify('sha256', Buffer.from(h + '.' + pl), { key: crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url'));
      PUSHED.push({ to: req.url, msg: JSON.parse(pt.subarray(0, -1).toString('utf8')), vapid: ok, aud: JSON.parse(Buffer.from(pl, 'base64url')).aud, enc: req.headers['content-encoding'], ttl: req.headers.ttl }); res.writeHead(201); res.end();
    } catch (e) { PUSHED.push({ to: req.url, err: e.message }); res.writeHead(400); res.end(); } }); }); PUSH = await ls(srv); srv.unref(); }
const waitPush = async (f, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const x = PUSHED.find(f); if (x) return x; await new Promise(r => setTimeout(r, 25)); } return null; };
test('แจ้งเตือนบนเครื่อง (Web Push) เข้ารหัสถูกต้อง และนักเรียนเห็นโพสต์/งาน/ผลตรวจแบบเรียลไทม์', async () => {
  await load(); await t1('POST', `/api/rooms/${room}/students`, { rows: [{ no: 41, code: '4141', name: 'ด.ช. แจ้งเตือน ไว' }] }); await load(); const s = data.students.find(x => x.code === '4141'), c = client();
  const key = (await c('GET', '/api/push/key')).j.key; assert.equal(Buffer.from(key, 'base64url').length, 65);
  const S1 = await mkSub('/s1'); SUBS.set('/s1', S1); const T1 = await mkSub('/t1'); SUBS.set('/t1', T1);
  assert.equal((await c('POST', `/api/s/${s.key}/push`, { sub: { endpoint: 'ftp://x', keys: S1.sub.keys } })).s, 400); assert.equal((await c('POST', `/api/s/${s.key}/push`, { sub: { endpoint: S1.sub.endpoint, keys: { p256dh: 'x', auth: 'y' } } })).s, 400);
  assert.equal((await c('POST', `/api/s/${s.key}/push`, { sub: S1.sub })).s, 200); assert.equal((await c('POST', `/api/s/${s.key}/push`, { sub: S1.sub })).s, 200, 'สมัครซ้ำไม่เพิ่มแถว'); assert.equal(app.db.prepare('SELECT count(*) n FROM pushsubs WHERE who=?').get('s' + s.id).n, 1);
  assert.equal((await t1('POST', '/api/me/push', { sub: T1.sub })).s, 200); assert.equal((await t1('POST', '/api/me/push/test')).j.sent, 1); const tp = await waitPush(x => x.to === '/t1'); assert.ok(tp.vapid, 'ลายเซ็น VAPID ถูกต้อง'); assert.equal(tp.enc, 'aes128gcm'); assert.equal(tp.msg.title, '🔔 น้องคำแสด'); assert.equal(tp.aud, PUSH);
  const E = await sseOpen(`/api/s/${s.key}/events`); await E.wait(e => e.t === 'hello');
  const pid = (await t1('POST', '/api/posts', { rooms: [room], body: 'พรุ่งนี้สอบย่อยบทที่ 2 นะ' })).j.id; assert.equal((await E.wait(e => e.t === 'post')).id, pid);
  const pp = await waitPush(x => x.to === '/s1' && x.msg.title.startsWith('📢')); assert.match(pp.msg.body, /สอบย่อย/); assert.equal(pp.msg.url, '/s');
  const aid = (await t1('POST', '/api/assignments', { rooms: [room], title: 'งานแจ้งเตือน', due: due(1), max: 4, announce: false })).j.id; assert.equal((await E.wait(e => e.t === 'asg' && e.id === aid)).title, 'งานแจ้งเตือน'); assert.ok(await waitPush(x => x.to === '/s1' && x.msg.title.includes('งานแจ้งเตือน')));
  app.db.prepare('UPDATE assignments SET created=?,due=? WHERE id=?').run('2020-01-01T00:00:00', app.now(12 * 36e5), aid); PUSHED.length = 0; await app.jobs();
  const rm_ = await waitPush(x => x.to === '/s1' && x.msg.title.startsWith('⏰')); assert.ok(rm_, 'เตือนก่อนครบกำหนด 1 วัน'); PUSHED.length = 0;
  await c('POST', `/api/s/${s.key}/${aid}/text`, { text: 'เสร็จแล้ว' }); await c('POST', `/api/s/${s.key}/${aid}/turnin`); const tpush = await waitPush(x => x.to === '/t1' && x.msg.title.startsWith('📥')); assert.match(tpush.msg.body, /แจ้งเตือน ไว ส่ง “งานแจ้งเตือน”/); assert.equal(tpush.msg.url, `/app#/r/${room}/a/${aid}`);
  await t1('POST', `/api/assignments/${aid}/grade`, { student: s.id, status: 'redo', feedback: 'เพิ่มตัวอย่าง' }); assert.equal((await E.wait(e => e.t === 'sub' && e.kind === 'redo')).a, aid); assert.match((await waitPush(x => x.to === '/s1' && x.msg.title.startsWith('✏️'))).msg.body, /เพิ่มตัวอย่าง/);
  await t1('POST', `/api/assignments/${aid}/comments`, { student: s.id, body: 'ดูตัวอย่างในหน้า 12 นะ' }); await E.wait(e => e.t === 'cm' && e.a === aid); assert.ok(await waitPush(x => x.to === '/s1' && x.msg.title.startsWith('💬')));
  const TE = await sseOpen('/api/events', t1.ck()); await TE.wait(e => e.t === 'hello');
  assert.equal((await c('GET', `/api/s/${s.key}`)).j.list.find(x => x.id === aid).cm.u, 1, 'นักเรียนมีความเห็นที่ยังไม่อ่าน 1');
  const cl = (await c('GET', `/api/s/${s.key}/${aid}/comments`)).j.list; assert.equal(cl.length, 1); assert.equal(cl[0].by, 't'); assert.equal((await c('GET', `/api/s/${s.key}`)).j.list.find(x => x.id === aid).cm.u, 0, 'อ่านแล้ว');
  assert.equal((await c('POST', `/api/s/${s.key}/${aid}/comments`, { body: '' })).s, 400); await c('POST', `/api/s/${s.key}/${aid}/comments`, { body: 'ได้ครับ จะแก้ตามนี้' });
  assert.equal((await TE.wait(e => e.t === 'cm' && e.s === s.id)).body, 'ได้ครับ จะแก้ตามนี้'); assert.ok(await waitPush(x => x.to === '/t1' && x.msg.title.startsWith('💬')));
  await load(); assert.deepEqual(data.cms.find(([a, st]) => a === aid && st === s.id), [aid, s.id, 2, 1]); assert.equal((await t1('GET', `/api/assignments/${aid}/comments?s=${s.id}`)).j.list.length, 2); await load(); assert.equal(data.cms.find(([a, st]) => a === aid && st === s.id)[3], 0);
  assert.equal((await t2('GET', `/api/assignments/${aid}/comments?s=${s.id}`)).s, 404, 'ครูคนอื่นอ่านไม่ได้');
  const h = (await t1('GET', `/api/assignments/${aid}/history?s=${s.id}`)).j.list.map(x => x.kind); assert.deepEqual(h, ['turnin', 'redo']);
  await c('POST', `/api/s/${s.key}/${aid}/turnin`); await c('POST', `/api/s/${s.key}/${aid}/unsubmit`); await c('POST', `/api/s/${s.key}/${aid}/turnin`);
  const sh = (await t1('GET', `/api/students/${s.id}/history`)).j; const row = sh.rows.find(x => x.id === aid); assert.equal(row.turnins, 3); assert.equal(row.unsubmits, 1); assert.equal(row.late, false); assert.ok(sh.stats.assigned >= 1);
  await load(); assert.deepEqual(data.hist.find(([a, st]) => a === aid && st === s.id).slice(2), [3, 1, 0]);
  SUBS.set('/gone', S1); await c('POST', `/api/s/${s.key}/push`, { sub: { ...S1.sub, endpoint: PUSH + '/gone' } }); await t1('POST', '/api/posts', { rooms: [room], body: 'ทดสอบลบที่หมดอายุ' }); await new Promise(r => setTimeout(r, 300));
  assert.equal(app.db.prepare('SELECT count(*) n FROM pushsubs WHERE endpoint=?').get(PUSH + '/gone').n, 0, 'เครื่องที่ยกเลิกแล้ว (410) ถูกลบออก');
  assert.equal((await c('DELETE', `/api/s/${s.key}/push`, { endpoint: S1.sub.endpoint })).s, 200); assert.equal(app.db.prepare('SELECT count(*) n FROM pushsubs WHERE who=?').get('s' + s.id).n, 0);
  assert.ok(!PUSHED.some(x => x.err), 'ทุกข้อความถอดรหัสได้'); E.close(); TE.close(); await t1('DELETE', '/api/assignments/' + aid); await t1('DELETE', '/api/students/' + s.id);
});
test('เกณฑ์ให้คะแนน (rubric) ใช้ซ้ำได้ และตรวจต่อเนื่องด้วยคะแนนจากเกณฑ์', async () => {
  await load(); const s = data.students[0], c = client();
  const bad1 = await t1('POST', '/api/rubrics', { name: 'ว่าง', crit: [] }); assert.equal(bad1.s, 400);
  const rb = (await t1('POST', '/api/rubrics', { name: 'รายงาน 10 คะแนน', crit: [{ n: 'เนื้อหา', d: 'ถูกต้อง ครบถ้วน', lv: [{ l: 'ดีมาก', p: 6 }, { l: 'ดี', p: 4 }, { l: 'ปรับปรุง', p: 2 }] }, { n: 'การนำเสนอ', lv: [{ l: 'ดีมาก', p: 4 }, { l: 'พอใช้', p: 2 }] }] })).j; assert.equal(rb.total, 10);
  assert.equal((await t2('GET', '/api/rubrics')).j.length, 0, 'เกณฑ์เป็นของครูแต่ละคน'); assert.equal((await t2('PUT', `/api/assignments/${a1}/rubric`, { rubric: rb.id })).s, 404);
  const aid = (await t1('POST', '/api/assignments', { rooms: [room], title: 'รายงานใช้เกณฑ์', due: due(3), max: 5, announce: false })).j.id;
  assert.equal((await t1('PUT', `/api/assignments/${aid}/rubric`, { rubric: rb.id })).j.max, 10); await load(); const A = data.assignments.find(x => x.id === aid); assert.equal(A.max, 10); assert.equal(A.rubric.crit.length, 2);
  await t1('PATCH', `/api/rubrics/${rb.id}`, { name: 'รายงาน (แก้)', crit: [{ n: 'อย่างเดียว', lv: [{ l: 'ผ่าน', p: 1 }] }] }); await load(); assert.equal(data.assignments.find(x => x.id === aid).rubric.crit.length, 2, 'แก้ต้นแบบไม่กระทบงานที่แนบไปแล้ว');
  const sl = (await c('GET', '/api/s/' + s.key)).j.list.find(x => x.id === aid); assert.deepEqual(sl.rubric.crit[0].lv, ['ดีมาก', 'ดี', 'ปรับปรุง'], 'นักเรียนเห็นเกณฑ์ (ไม่เห็นคะแนน)'); assert.ok(!JSON.stringify(sl.rubric).includes('"p"'));
  await c('POST', `/api/s/${s.key}/${aid}/text`, { text: 'รายงาน' }); await c('POST', `/api/s/${s.key}/${aid}/turnin`);
  assert.equal((await t1('POST', `/api/assignments/${aid}/grade`, { student: s.id, status: 'graded', rubric: [0] })).s, 400); assert.equal((await t1('POST', `/api/assignments/${aid}/grade`, { student: s.id, status: 'graded', rubric: [9, 0] })).s, 400);
  const g = (await t1('POST', `/api/assignments/${aid}/grade`, { student: s.id, status: 'graded', rubric: [1, 0], feedback: 'ดี' })).j; assert.equal(g.score, 8); await load(); const b = data.subs.find(x => x.a === aid && x.s === s.id); assert.equal(b.score, 8); assert.equal(b.rubric, '[1,0]');
  assert.equal((await t1('POST', `/api/assignments/${aid}/grade`, { student: s.id, status: 'graded', rubric: [1, 0], score: 9 })).j.score, 9, 'ครูปรับคะแนนเองได้');
  await t1('PUT', `/api/assignments/${aid}/rubric`, { rubric: null }); await load(); assert.equal(data.assignments.find(x => x.id === aid).rubric, null);
  await t1('DELETE', `/api/rubrics/${rb.id}`); assert.equal((await t1('GET', '/api/rubrics')).j.length, 0); await t1('DELETE', '/api/assignments/' + aid);
});
test('งานกลุ่มแบบ Microsoft Teams: แบ่งกลุ่ม ส่งงานชิ้นเดียวทั้งกลุ่ม ตรวจครั้งเดียวได้ทุกคน', async () => {
  await t1('POST', `/api/rooms/${room}/students`, { rows: [51, 52, 53, 54].map(n => ({ no: n, code: 'g' + n, name: `ด.ญ. กลุ่ม ${n}` })) }); await load();
  const [m1, m2, m3, m4] = [51, 52, 53, 54].map(n => data.students.find(x => x.no === n)), c = client();
  assert.equal((await t1('POST', `/api/rooms/${room}/gsets`, { name: 'ซ้ำ', groups: [{ name: 'A', members: [m1.id] }, { name: 'B', members: [m1.id] }] })).s, 400, 'คนเดียวอยู่สองกลุ่มไม่ได้');
  const gs = (await t1('POST', `/api/rooms/${room}/gsets`, { name: 'กลุ่มโครงงาน', groups: [{ name: 'ทีมเหยี่ยว', members: [m1.id, m2.id, m3.id] }, { name: 'ทีมนกฮูก', members: [m4.id] }] })).j; assert.equal(gs.groups.length, 2); assert.deepEqual(gs.groups[0].members, [m1.id, m2.id, m3.id]);
  assert.equal((await t2('GET', `/api/rooms/${room}/gsets`)).s, 404); assert.equal((await t1('POST', '/api/assignments', { rooms: [room], title: 'x', due: due(3), max: 10, announce: false, gset: gs.id, assign_all: false, students: [m1.id] })).s, 400, 'งานกลุ่มต้องมอบหมายทั้งห้อง');
  const aid = (await t1('POST', '/api/assignments', { rooms: [room], title: 'โครงงานกลุ่ม', due: due(3), max: 20, announce: false, gset: gs.id })).j.id;
  const E3 = await sseOpen(`/api/s/${m3.key}/events`); await E3.wait(e => e.t === 'hello');
  assert.equal((await fetch(`${B}/api/s/${m2.key}/${aid}/file?name=poster.pdf`, { method: 'POST', body: 'POSTER', headers: { 'content-type': 'application/pdf' } })).status, 200); await E3.wait(e => e.t === 'sub' && e.kind === 'group');
  const v3 = (await c('GET', '/api/s/' + m3.key)).j.list.find(x => x.id === aid); assert.equal(v3.files.length, 1, 'เพื่อนในกลุ่มเห็นไฟล์เดียวกัน'); assert.equal(v3.status, 'draft'); assert.equal(v3.group.name, 'ทีมเหยี่ยว'); assert.equal(v3.group.members.length, 3);
  assert.equal((await client()('GET', `/file/${v3.files[0].id}?k=${m3.key}`)).j, 'POSTER', 'เพื่อนในกลุ่มเปิดไฟล์ได้'); assert.equal((await client()('GET', `/file/${v3.files[0].id}?k=${m4.key}`)).s, 404, 'กลุ่มอื่นเปิดไม่ได้');
  const v4 = (await c('GET', '/api/s/' + m4.key)).j.list.find(x => x.id === aid); assert.equal(v4.files.length, 0); assert.equal(v4.status, 'todo');
  await c('POST', `/api/s/${m3.key}/${aid}/turnin`); await load();
  for (const m of [m1, m2, m3]) assert.equal(data.subs.find(x => x.a === aid && x.s === m.id)?.status, 'sent', `สมาชิก ${m.no} ส่งแล้วด้วย`); assert.ok(!data.subs.find(x => x.a === aid && x.s === m4.id));
  for (const m of [m1, m2, m3]) assert.ok(app.db.prepare(`SELECT 1 FROM xp WHERE student_id=? AND ref=? AND kind='sub'`).get(m.id, String(aid)) || !app.db.prepare('SELECT game_on FROM rooms WHERE id=?').get(room).game_on, 'ทุกคนได้ EXP');
  assert.equal((await t1('PUT', `/api/gsets/${gs.id}`, { name: 'แก้', groups: [{ name: 'A', members: [m1.id] }] })).s, 400, 'มีงานส่งแล้ว แก้กลุ่มไม่ได้'); assert.equal((await t1('DELETE', `/api/gsets/${gs.id}`)).s, 400);
  await t1('POST', `/api/assignments/${aid}/grade`, { student: m2.id, status: 'graded', score: 17, feedback: 'ทำงานเป็นทีมดีมาก' }); await load();
  for (const m of [m1, m2, m3]) assert.equal(data.subs.find(x => x.a === aid && x.s === m.id).score, 17, 'ตรวจครั้งเดียวได้ทุกคนในกลุ่ม'); await E3.wait(e => e.t === 'sub' && e.kind === 'graded');
  assert.equal((await c('POST', `/api/s/${m1.key}/${aid}/unsubmit`)).s, 400, 'ตรวจแล้วยกเลิกไม่ได้');
  const hl = (await t1('GET', `/api/assignments/${aid}/history?s=${m1.id}`)).j.list; assert.ok(hl.some(x => x.kind === 'turnin' && x.no === 53), 'ประวัติบอกว่าใครในกลุ่มเป็นคนส่ง');
  E3.close(); await t1('DELETE', '/api/assignments/' + aid); assert.equal((await t1('DELETE', `/api/gsets/${gs.id}`)).s, 200); for (const m of [m1, m2, m3, m4]) await t1('DELETE', '/api/students/' + m.id);
});
test('สำรองข้อมูลอัตโนมัติ และหน้าสุขภาพระบบสำหรับเจ้าของ', async () => {
  const o = client(); await o('POST', '/api/login', { email: 'own@x.co', password: 'ownerpass1' }); assert.equal((await t1('GET', '/api/owner/health')).s, 403);
  const bk = (await o('POST', '/api/owner/backup')).j; assert.equal(bk.ok, 1); assert.ok(bk.size > 100);
  const h = (await o('GET', '/api/owner/health')).j; assert.equal(h.backup.name, bk.name); assert.ok(h.backups.length >= 1); assert.ok(h.db > 0); assert.ok(h.counts.teachers >= 2);
  const dl = await fetch(`${B}/api/owner/backup/${bk.name.replace('.db.gz', '')}`, { headers: { cookie: o.ck() } }); assert.equal(dl.status, 200); const raw = zlib.gunzipSync(Buffer.from(await dl.arrayBuffer())); assert.equal(raw.subarray(0, 15).toString(), 'SQLite format 3', 'ไฟล์สำรองเปิดเป็นฐานข้อมูลได้');
  assert.equal((await fetch(`${B}/api/owner/backup/${bk.name.replace('.db.gz', '')}`, { headers: { cookie: t1.ck() } })).status, 403);
  assert.equal(await (await fetch(B + '/healthz')).text(), 'ok');
});
test('อัปโหลดผ่านเว็บ จำกัดขนาด', async () => {
  const k = data.students[2].key, up = b => fetch(`${B}/api/s/${k}/${a1}/file?name=a.html`, { method: 'POST', body: b, headers: { 'content-type': 'text/html' } }).then(r => r.status, () => 'ตัดการเชื่อมต่อ');
  assert.equal(await up('<script>1</script>'), 200); assert.notEqual(await up(Buffer.alloc(26 * 1024 * 1024)), 200); await client()('POST', `/api/s/${k}/${a1}/turnin`); await load(); const f = data.files.find(x => x.name === 'a.html'); const r = await t1('GET', '/file/' + f.id); assert.match(r.h.get('content-disposition'), /^attachment/); assert.equal(r.h.get('content-type'), 'application/octet-stream');
});
test('Google Drive: เชื่อมบัญชี งานลงไดรฟ์ครู เปิดไฟล์ สำรองลงระบบ และยกเลิก', async () => {
  const go = (u, extra = '') => fetch(B + u, { redirect: 'manual', headers: { cookie: t1.ck() + extra } });
  const st = await go('/oauth/google/start'); assert.equal(st.status, 302); const loc = new URL(st.headers.get('location')); assert.equal(loc.searchParams.get('client_id'), 'cid'); assert.match(loc.searchParams.get('scope'), /drive\.file/); assert.equal(loc.searchParams.get('access_type'), 'offline');
  const state = loc.searchParams.get('state'), gst = `; gst=${state}`;
  assert.match((await go('/oauth/google/callback?code=good&state=wrong', gst)).headers.get('location'), /err=state/);
  assert.match((await go(`/oauth/google/callback?code=noscope&state=${state}`, gst)).headers.get('location'), /err=scope/);
  assert.match((await go(`/oauth/google/callback?code=good&state=${state}`, gst)).headers.get('location'), /ok=1/);
  const me = (await t1('GET', '/api/me')).j; assert.equal(me.drive.email, 'kru@gmail.com'); assert.ok(me.drive.ok); assert.ok(me.drive.root); const row = app.db.prepare('SELECT g_refresh FROM teachers WHERE email=?').get('a@x.co'); assert.ok(!row.g_refresh.includes('rt1'), 'เก็บ token แบบเข้ารหัส');
  const sk = data.students[2].key; assert.equal((await client()('POST', `/api/s/${sk}/${a1}/unsubmit`)).s, 200); const up = await fetch(`${B}/api/s/${sk}/${a1}/file?name=${encodeURIComponent('รายงาน.pdf')}`, { method: 'POST', body: 'DRIVEPDF', headers: { 'content-type': 'application/pdf' } }); assert.equal(up.status, 200);
  await client()('POST', `/api/s/${sk}/${a1}/turnin`); const u1 = G.uploads.at(-1); assert.match(u1.name, /^3 .* - รายงาน\.pdf$/); const af = G.folders.find(f => f.id === u1.parents[0]); assert.match(af.name, new RegExp('#' + a1)); const rf = G.folders.find(f => f.id === af.parents[0]); assert.equal(rf.name, 'ม.2/1'.replace('/', '-')); assert.equal(G.folders.find(f => f.id === rf.parents[0]).name, 'น้องคำแสด');
  await load(); const df = data.files.find(f => f.drive_link); assert.ok(df); assert.equal((await t1('GET', '/file/' + df.id)).j, 'DRIVEPDF'); assert.equal((await client()('GET', `/file/${df.id}?k=${sk}`)).j, 'DRIVEPDF'); assert.equal((await t2('GET', '/file/' + df.id)).s, 404);
  assert.ok(data.assignments.find(a => a.id === a1).folder, 'มีลิงก์โฟลเดอร์งาน'); assert.equal(df.d, 1, 'บอกว่าไฟล์อยู่ใน Drive');
  const th1 = await fetch(`${B}/thumb/${df.id}`, { headers: { cookie: t1.ck() } }); assert.equal(th1.status, 200); assert.equal(th1.headers.get('content-type'), 'image/jpeg'); assert.equal(await th1.text(), 'JPEGTHUMB');
  await fetch(`${B}/thumb/${df.id}`, { headers: { cookie: t1.ck() } }); assert.equal(G.thumbs, 1, 'ภาพตัวอย่างเก็บแคชไว้ ไม่ดึงซ้ำ'); assert.equal((await fetch(`${B}/thumb/${df.id}?k=${sk}`)).status, 200, 'นักเรียนเจ้าของงานดูได้');
  assert.equal((await t2('GET', '/thumb/' + df.id)).s, 404, 'ครูคนอื่นดูไม่ได้'); assert.equal((await fetch(`${B}/thumb/${df.id}`)).status, 404);
  const mat = await fetch(`${B}/api/materials?name=ใบงาน.pdf`, { method: 'POST', body: 'MATD', headers: { 'content-type': 'application/pdf', cookie: t1.ck() } }).then(r => r.json()); assert.ok(mat.drive);
  const aid = (await t1('POST', '/api/assignments', { rooms: [room], title: 'มีสื่อในไดรฟ์', due: due(4), max: 5, announce: false, materials: [{ id: mat.id }] })).j.id; await load(); const m = data.assignments.find(a => a.id === aid).materials[0]; assert.ok(m.drive_link); assert.equal((await client()('GET', `/m/${m.id}?k=${k1}`)).j, 'MATD');
  await client()('POST', `/api/s/${sk}/${a1}/unsubmit`); G.upFail = 1; const before = fs.readdirSync(dir + '/files').length; assert.equal((await fetch(`${B}/api/s/${sk}/${a1}/file?name=b.pdf`, { method: 'POST', body: 'LOCAL', headers: { 'content-type': 'application/pdf' } })).status, 200, 'ไดรฟ์ล่ม นักเรียนยังส่งได้'); G.upFail = 0; assert.equal(fs.readdirSync(dir + '/files').length, before + 1); await client()('POST', `/api/s/${sk}/${a1}/turnin`);
  assert.equal((await t1('POST', '/api/google/disconnect')).s, 200); assert.equal(G.revoked, 1); assert.equal((await t1('GET', '/api/me')).j.drive, null);
  await t1('DELETE', '/api/assignments/' + aid);
});
test('บัญชีครู: เปลี่ยนชื่อ โรงเรียน รูปโปรไฟล์ ภาษา', async () => {
  const me = (await t1('PATCH', '/api/me', { name: 'ครูเอใหม่', school: 'โรงเรียนเอ', lang: 'en' })).j; assert.equal(me.name, 'ครูเอใหม่'); assert.equal(me.school, 'โรงเรียนเอ'); assert.equal(me.lang, 'en');
  assert.equal((await t1('POST', '/api/me/avatar', 'not image', { 'content-type': 'image/png' })).s, 400);
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'); const av = (await fetch(B + '/api/me/avatar', { method: 'POST', body: png, headers: { 'content-type': 'image/png', cookie: t1.ck() } }).then(r => r.json())).avatar; assert.match(av, /^\/avatar\/av/);
  const g = await fetch(B + av); assert.equal(g.status, 200); assert.equal(g.headers.get('content-type'), 'image/png'); assert.equal((await fetch(B + '/avatar/av' + 'x'.repeat(20) + '.png')).status, 404);
  assert.equal((await t1('GET', '/api/me')).j.avatar, av);
});
test('โพสต์ประกาศ แนบไฟล์ ปักหมุด แจ้ง LINE และนักเรียนเห็น', async () => {
  const mat = await fetch(`${B}/api/materials?name=notes.pdf`, { method: 'POST', body: 'PDFPOST', headers: { 'content-type': 'application/pdf', cookie: t1.ck() } }).then(r => r.json());
  const pid = (await t1('POST', '/api/posts', { rooms: [room], body: 'พรุ่งนี้สอบย่อยบทที่ 2', materials: [{ id: mat.id }, { kind: 'link', url: 'https://example.com/quiz' }], announce: true })).j.id; assert.ok(pid);
  assert.match(await say('สวัสดี'), /ประกาศ[\s\S]*สอบย่อย/);
  await load(); const p = data.posts.find(x => x.id === pid); assert.equal(p.materials.length, 2);
  const st = (await client()('GET', '/api/s/' + k1)).j; assert.equal(st.posts[0].body, 'พรุ่งนี้สอบย่อยบทที่ 2'); assert.equal(st.teacher, 'ครูเอใหม่'); const fm = st.posts[0].materials.find(m => m.kind === 'file');
  assert.equal((await client()('GET', `/m/${fm.id}?k=${k1}`)).j, 'PDFPOST'); assert.equal((await t2('GET', `/m/${fm.id}`)).s, 404);
  assert.equal((await t1('PATCH', '/api/posts/' + pid, { pinned: true })).s, 200); await load(); assert.equal(data.posts[0].pinned, 1);
  assert.equal((await t2('DELETE', '/api/posts/' + pid)).s, 404);
});
test('รีโพสต์: นำโพสต์และงานจากห้องหนึ่งไปอีกห้อง พร้อมสำเนาไฟล์', async () => {
  const r2 = (await t1('POST', '/api/rooms', { name: 'ม.2/2', students: [{ no: 1, code: '1001', name: 'ต้นกล้า ใจดีมาก' }] })).j.id;
  const lib = (await t1('GET', '/api/library')).j; assert.ok(lib.posts.length); assert.ok(lib.assignments.length);
  const src = lib.posts[0]; const np = (await t1('POST', '/api/repost', { kind: 'post', id: src.id, rooms: [r2] })).j.id; assert.ok(np);
  const d2 = (await t1('GET', '/api/rooms/' + r2)).j; assert.equal(d2.posts[0].body, src.body); assert.equal(d2.posts[0].materials.length, 2);
  const withMat = lib.assignments.find(a => a.files) || lib.assignments[0];
  assert.match((await t1('POST', '/api/repost', { kind: 'assignment', id: withMat.id, rooms: [r2] })).j.error, /กำหนดส่ง/);
  const na = (await t1('POST', '/api/repost', { kind: 'assignment', id: withMat.id, rooms: [r2], due: due(5), announce: false })).j.id; const d3 = (await t1('GET', '/api/rooms/' + r2)).j; const a = d3.assignments.find(x => x.id === na); assert.equal(a.title, withMat.title); assert.equal(a.materials.length, withMat.files);
  assert.equal((await t2('POST', '/api/repost', { kind: 'post', id: src.id, rooms: [r2] })).s, 404);
  globalThis.room2 = r2;
});
test('นักเรียนเข้าด้วยรหัสประจำตัว: พบทุกห้องของตัวเอง และเลือกโรงเรียนเมื่อรหัสซ้ำ', async () => {
  const c = client(); const f = (await c('POST', '/api/find', { code: '1001' })).j; assert.equal(f.classes.length, 2); assert.ok(f.classes.every(x => x.name === 'ต้นกล้า ใจดีมาก')); assert.ok(f.classes[0].teacher);
  const hub = (await c('POST', '/api/hub', { keys: f.classes.map(x => x.key) })).j; assert.equal(hub.classes.length, 2);
  assert.equal((await c('POST', '/api/find', { code: 'nope' })).s, 404);
  const rb = (await t2('POST', '/api/rooms', { name: 'ป.6', students: [{ no: 1, code: '1001', name: 'คนอื่น' }] })).j.id;
  const pk = (await c('POST', '/api/find', { code: '1001' })).j; assert.equal(pk.pick.length, 2); assert.ok(!JSON.stringify(pk).includes('คนอื่น'));
  const g = pk.pick.find(x => x.label === 'โรงเรียนบี'); const only = (await c('POST', '/api/find', { code: '1001', group: g.id })).j; assert.equal(only.classes.length, 1); assert.equal(only.classes[0].name, 'คนอื่น');
  await t1('PATCH', '/api/rooms/' + globalThis.room2, { archived: true }); const pk2 = (await c('POST', '/api/find', { code: '1001', group: pk.pick.find(x => x.id !== g.id).id })).j; assert.equal(pk2.classes.length, 1);
  assert.equal((await t1('GET', '/api/rooms')).j.find(x => x.id === globalThis.room2).archived, 1); await t2('DELETE', '/api/rooms/' + rb);
});
test('นักเรียนกดทำแล้วโดยไม่แนบไฟล์ และยกเลิกได้', async () => {
  const aid = (await t1('POST', `/api/rooms/${room}/assignments`, { title: 'สอบออนไลน์', due: due(3), max: 10, announce: false })).j.id;
  assert.equal((await client()('POST', `/api/s/${k1}/${aid}/done`)).s, 200);
  let st = (await client()('GET', '/api/s/' + k1)).j.list.find(a => a.id === aid); assert.equal(st.status, 'checking'); assert.equal(st.mark, 1);
  await load(); assert.equal(data.subs.find(b => b.a === aid).mark, 1);
  assert.equal((await client()('POST', `/api/s/${k1}/${aid}/undo`)).s, 200); st = (await client()('GET', '/api/s/' + k1)).j.list.find(a => a.id === aid); assert.equal(st.status, 'todo');
  await t1('DELETE', '/api/assignments/' + aid);
});
test('แดชบอร์ดครู และจัดการห้อง: ตั้งชื่อ วิชา สี', async () => {
  assert.equal((await t1('PATCH', '/api/rooms/' + room, { name: 'ม.2/1 ห้องเรียนพิเศษ', subject: 'วิทยาศาสตร์', color: 3 })).s, 200); assert.equal((await t1('PATCH', '/api/rooms/' + room, { color: 99 })).s, 400);
  const d = (await t1('GET', '/api/dashboard')).j; assert.ok(d.rooms.find(r => r.name === 'ม.2/1 ห้องเรียนพิเศษ' && r.subject === 'วิทยาศาสตร์' && r.color === 3)); assert.ok(d.students >= 3); assert.ok(Array.isArray(d.upcoming)); assert.ok(Array.isArray(d.recent)); assert.ok(!d.rooms.find(r => r.id === globalThis.room2), 'ห้องที่เก็บแล้วไม่แสดง');
});
test('PDPA: ขอสำเนาข้อมูล', async () => {
  const r = await fetch(B + '/api/me/export', { headers: { cookie: t1.ck() } }); assert.equal(r.status, 200); assert.match(r.headers.get('content-disposition'), /attachment/); const j = await r.json(); assert.equal(j.account.email, 'a@x.co'); assert.ok(j.rooms[0].students.length); assert.ok(!JSON.stringify(j).includes('"pw"'));
});
test('เกม: ส่งงานได้ EXP ตรงเวลาได้เพิ่ม ฟักไข่ ได้ตัวละคร ป้าย และยกเลิกแล้ว EXP หาย', async () => {
  const c = client(), early = (await t1('POST', `/api/rooms/${room}/assignments`, { title: 'งานเกม', due: due(5), max: 10, announce: false })).j.id;
  const g0 = (await c('GET', `/api/s/${k1}/game`)).j; assert.ok(g0.on); assert.equal(g0.egg, 40);
  await c('POST', `/api/s/${k1}/${early}/done`); let g = (await c('GET', `/api/s/${k1}/game`)).j; assert.equal(g.xp - g0.xp, 20, 'ส่ง 10 + ตรงเวลา 5 + ล่วงหน้า 5');
  await c('POST', `/api/s/${k1}/${early}/done`); assert.equal((await c('GET', `/api/s/${k1}/game`)).j.xp, g.xp, 'ส่งซ้ำไม่ได้ EXP ซ้ำ');
  await c('POST', `/api/s/${k1}/${early}/undo`); assert.equal((await c('GET', `/api/s/${k1}/game`)).j.xp, g0.xp);
  await c('POST', `/api/s/${k1}/${early}/done`); g = (await c('GET', `/api/s/${k1}/game`)).j; assert.ok(g.badges.includes('first')); assert.ok(g.badges.includes('early'));
  if (g.have < 40) { const sid = data.students.find(x => x.key === k1).id; assert.equal((await t1('POST', `/api/students/${sid}/bonus`, { amount: 99 })).s, 400); await t1('POST', `/api/students/${sid}/bonus`, { amount: 40, reason: 'ช่วยเพื่อน' }); }
  const h = (await c('POST', `/api/s/${k1}/hatch`)).j; assert.match(h.code, /^c\d+$/); g = (await c('GET', `/api/s/${k1}/game`)).j; assert.equal(g.pets.length, 1); assert.equal(g.pet, h.code); assert.ok(g.badges.includes('star') || g.xp >= 40);
  while ((await c('GET', `/api/s/${k1}/game`)).j.have >= 40) await c('POST', `/api/s/${k1}/hatch`);
  assert.match((await c('POST', `/api/s/${k1}/hatch`)).j.error, /พลังงาน/);
  assert.equal((await c('POST', `/api/s/${k1}/pet`, { code: 'c99' })).s, 400);
  assert.equal(g.seats.length, data.students.length); assert.equal(g.rank, null, 'ปิดอันดับเป็นค่าเริ่มต้น');
  await t1('PATCH', '/api/rooms/' + room, { rank_show: true }); g = (await c('GET', `/api/s/${k1}/game`)).j; assert.ok(g.rank.length); assert.ok(!g.rank.some(x => /\s/.test(x.name)), 'แสดงแค่ชื่อต้น');
  await t1('PATCH', '/api/rooms/' + room, { game_on: false }); assert.match((await c('POST', `/api/s/${k1}/hatch`)).j.error, /ปิดระบบเกม/); await t1('PATCH', '/api/rooms/' + room, { game_on: true });
  await t1('DELETE', '/api/assignments/' + early);
});
test('เช็กอารมณ์: ส่งทุกห้อง ครูเห็นในห้องเรียนเสมือนและแดชบอร์ด วันละครั้งได้ EXP', async () => {
  const c = client(), keys = (await c('POST', '/api/find', { code: '1001' })).j.classes?.map(x => x.key) || [k1];
  assert.equal((await c('POST', '/api/mood', { keys, mood: 9 })).s, 400);
  const x0 = (await c('GET', `/api/s/${k1}/game`)).j.xp; assert.ok((await c('POST', '/api/mood', { keys, mood: 5, note: 'ไม่สบาย' })).j.n >= 1);
  await c('POST', '/api/mood', { keys, mood: 4 }); const g = (await c('GET', `/api/s/${k1}/game`)).j; assert.equal(g.xp - x0, 2, 'วันละครั้ง'); assert.equal(g.mood.mood, 4);
  const v = (await t1('GET', `/api/rooms/${room}/game`)).j; assert.equal(v.moods[3], 1); assert.ok(v.students.find(s => s.mood === 4)); assert.ok(v.race.length); assert.ok(v.students.every(s => ['miss', 'sent', 'graded', 'redo'].includes(s.status)));
  assert.equal((await t2('GET', `/api/rooms/${room}/game`)).s, 404);
  const d = (await t1('GET', '/api/dashboard')).j; assert.ok(d.care.find(x => x.mood === 4));
  await t1('PATCH', '/api/rooms/' + room, { mood_on: false }); assert.equal((await c('POST', '/api/mood', { keys: [k1], mood: 1 })).j.n, 0); await t1('PATCH', '/api/rooms/' + room, { mood_on: true });
  const hub = (await c('POST', '/api/hub', { keys: [k1] })).j.classes[0]; assert.equal(hub.mood, 4); assert.ok(hub.game.level >= 1);
});
test('ฉบับร่าง: เก็บงานและโพสต์ไว้ก่อน ไฟล์ไม่ถูกลบ ครูเปิดไฟล์ที่เพิ่งแนบได้ นักเรียนไม่เห็น', async () => {
  const mat = await fetch(`${B}/api/materials?name=slides.pptx`, { method: 'POST', body: 'PPTX', headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', cookie: t1.ck() } }).then(r => r.json());
  assert.equal((await t1('GET', '/m/' + mat.id)).j, 'PPTX', 'ครูเปิดไฟล์ที่ยังไม่ได้โพสต์ได้'); assert.equal((await t2('GET', '/m/' + mat.id)).s, 404); assert.equal((await client()('GET', `/m/${mat.id}?k=${k1}`)).s, 404);
  const d = (await t1('POST', '/api/drafts', { kind: 'assignment', rooms: [room], data: { title: 'งานร่าง', mats: [{ id: mat.id, kind: 'file', name: 'slides.pptx' }], due: due(4) } })).j; assert.equal(d.title, 'งานร่าง');
  assert.equal(app.db.prepare('SELECT draft_id FROM materials WHERE id=?').get(mat.id).draft_id, d.id);
  assert.ok(!(await client()('GET', '/api/s/' + k1)).j.list.some(a => a.title === 'งานร่าง'), 'นักเรียนไม่เห็นฉบับร่าง');
  assert.equal((await t2('PATCH', '/api/drafts/' + d.id, { kind: 'assignment', rooms: [room], data: {} })).s, 404); assert.equal((await t2('GET', '/api/drafts')).j.length, 0);
  assert.equal((await t1('PATCH', '/api/drafts/' + d.id, { kind: 'assignment', rooms: [room], data: { title: 'งานร่าง 2', mats: d.data.mats } })).j.title, 'งานร่าง 2');
  const aid = (await t1('POST', '/api/assignments', { rooms: [room], title: 'งานร่าง 2', due: due(4), max: 5, announce: false, materials: [{ id: mat.id }] })).j.id; await t1('DELETE', '/api/drafts/' + d.id);
  assert.equal((await t1('GET', '/api/drafts')).j.length, 0); const m = app.db.prepare('SELECT assignment_id,draft_id FROM materials WHERE id=?').get(mat.id); assert.equal(m.assignment_id, aid); assert.equal(m.draft_id, null);
  const pd = (await t1('POST', '/api/drafts', { kind: 'post', rooms: [room], data: { body: 'ประกาศร่าง' } })).j; assert.equal(pd.kind, 'post'); await t1('DELETE', '/api/drafts/' + pd.id);
  assert.equal((await t1('POST', '/api/drafts', { kind: 'x', rooms: [room] })).s, 400); await t1('DELETE', '/api/assignments/' + aid);
});
const sseOpen = async (url, ck) => { const ac = new AbortController(), r = await fetch(B + url, { headers: ck ? { cookie: ck } : {}, signal: ac.signal }), ev = [];
  if (r.status !== 200) return { status: r.status, ev, close: () => ac.abort() };
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
  (async () => { try { for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const d = buf.slice(0, i).split('\n').filter(l => l.startsWith('data: ')).map(l => l.slice(6)).join(''); buf = buf.slice(i + 2); if (d) ev.push(JSON.parse(d)); } } } catch {} })();
  const wait = async (f, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const e = ev.find(f); if (e) return e; await new Promise(z => setTimeout(z, 15)); } throw new Error('ไม่ได้รับเหตุการณ์ที่รอ'); };
  return { status: 200, ev, wait, close: () => ac.abort() }; };
test('ความรู้สึก: เลือกได้ว่าให้ครูเท่านั้น เพื่อนที่เลือก หรือทั้งห้องเห็น', async () => {
  await load(); const [s1, s2, s3] = data.students, c = client(), friends = k => c('GET', `/api/s/${k}/moods`).then(r => r.j.moods);
  assert.ok((await c('GET', `/api/s/${s1.key}/mates`)).j.mates.every(m => m.no !== s1.no && !/\s/.test(m.name)));
  await c('POST', '/api/mood', { keys: [s1.key], mood: 2 }); assert.equal((await friends(s2.key)).length, 0, 'ค่าเริ่มต้นครูเห็นคนเดียว');
  await c('POST', '/api/mood', { keys: [s1.key], mood: 1, vis: 'pick', share: { [s1.key]: [s2.no] } });
  assert.equal((await friends(s2.key))[0]?.mood, 1); assert.equal((await friends(s3.key)).length, 0, 'คนที่ไม่ได้เลือกไม่เห็น');
  let g = (await c('GET', `/api/s/${s1.key}/game`)).j; assert.equal(g.mood.vis, 'pick'); assert.deepEqual(g.mood.share, [s2.no]);
  await c('POST', '/api/mood', { keys: [s1.key], mood: 3, note: 'ข้อความถึงครู', vis: 'class' }); const f = await friends(s3.key); assert.equal(f[0].mood, 3); assert.equal(f[0].note, undefined, 'ข้อความถึงครูไม่ไปถึงเพื่อน');
  await c('POST', '/api/mood', { keys: [s1.key], mood: 3, vis: 'pick', share: {} }); assert.equal((await c('GET', `/api/s/${s1.key}/game`)).j.mood.vis, 'teacher', 'เลือกเพื่อนแต่ไม่ได้เลือกใคร = ครูเท่านั้น');
  assert.equal((await t1('GET', `/api/rooms/${room}/game`)).j.students.find(x => x.id === s1.id).mood, 3, 'ครูเห็นเสมอ');
});
test('แรงจูงใจ: คำชม ตารางเสริมแรง หัวใจจากเพื่อน เป้าหมายห้อง แลกรางวัล เป้าหมายส่วนตัว ขอความช่วยเหลือ และพีระมิดมาสโลว์', async () => {
  await load(); const [s1, s2] = data.students, c = client(), xp = async k => (await c('GET', `/api/s/${k}/game`)).j.xp;
  assert.equal((await t2('GET', `/api/rooms/${room}/boost`)).s, 404);
  let x0 = await xp(s1.key); assert.equal((await t1('POST', `/api/rooms/${room}/praise`, { ids: [s1.id], kind: 'grow', msg: 'พัฒนาขึ้นมาก', xp: 5 })).j.n, 1); assert.equal(await xp(s1.key) - x0, 5);
  assert.equal((await t1('POST', `/api/rooms/${room}/praise`, { ids: [s1.id], kind: 'zzz' })).s, 400);
  let b = (await c('GET', `/api/s/${s1.key}/boost`)).j; assert.equal(b.praises[0].kind, 'grow'); assert.equal(b.praises[0].seen, 0); await c('POST', `/api/s/${s1.key}/seen`); assert.equal((await c('GET', `/api/s/${s1.key}/boost`)).j.praises[0].seen, 1);
  // FR ทุก 1 งาน + ช่วงเวลาทอง
  await t1('PATCH', `/api/rooms/${room}/boost`, { fr_n: 1, fr_xp: 7, gold_min: 10, gold_x: 2 }); assert.equal((await t1('PATCH', `/api/rooms/${room}/boost`, { vr_p: 99 })).s, 400);
  const aid = (await t1('POST', `/api/rooms/${room}/assignments`, { title: 'งานเสริมแรง', due: due(5), max: 10, announce: false })).j.id;
  x0 = await xp(s2.key); await c('POST', `/api/s/${s2.key}/${aid}/done`); const got = await xp(s2.key) - x0; assert.ok(got >= 20 + 10 + 7, `ได้ ${got}: ส่ง+ตรงเวลา+ล่วงหน้า+ทอง+FR`);
  await c('POST', `/api/s/${s2.key}/${aid}/undo`); assert.equal(await xp(s2.key) - x0, 7, 'ยกเลิกแล้ว EXP ช่วงทองหาย เหลือ FR ที่ได้ไปแล้ว'); await t1('PATCH', `/api/rooms/${room}/boost`, { fr_n: 0, gold_min: 0 });
  assert.ok((await c('GET', `/api/s/${s1.key}/boost`)).j.gold === null);
  // หัวใจจากเพื่อน + เป้าหมายห้อง
  const goal = (await t1('POST', `/api/rooms/${room}/goal`, { kind: 'kudos', title: 'ห้องเราใจดี', target: 1, days: 7, reward: 'ดูหนังด้วยกัน', xp: 4 })).j.goal; assert.equal(goal.n, 0);
  assert.equal((await c('POST', `/api/s/${s1.key}/kudo`, { no: s1.no })).s, 400, 'ให้ตัวเองไม่ได้');
  x0 = await xp(s2.key); assert.equal((await c('POST', `/api/s/${s1.key}/kudo`, { no: s2.no, kind: 'help' })).j.left, 2); assert.equal(await xp(s2.key) - x0, 3 + 4, 'หัวใจ 3 + รางวัลเป้าหมายห้อง 4');
  assert.equal((await c('POST', `/api/s/${s1.key}/kudo`, { no: s2.no })).s, 400, 'วันละครั้งต่อเพื่อนหนึ่งคน');
  b = (await c('GET', `/api/s/${s2.key}/boost`)).j; assert.equal(b.kudos.n, 1); assert.equal(b.kudos.recent[0].kind, 'help'); assert.ok(b.goal.done);
  await t1('PATCH', `/api/rooms/${room}/boost`, { kudos_on: false }); assert.match((await c('POST', `/api/s/${s1.key}/kudo`, { no: data.students[2].no })).j.error, /ปิด/); await t1('PATCH', `/api/rooms/${room}/boost`, { kudos_on: true });
  // แลกรางวัล (token economy) และคืน EXP เมื่อครูไม่อนุมัติ
  const wid = (await t1('POST', `/api/rooms/${room}/rewards`, { title: 'ยกเว้นการบ้าน 1 ข้อ', cost: 5, kind: 'neg' })).j.id; assert.equal((await t1('POST', `/api/rooms/${room}/rewards`, { title: 'แพงไป', cost: 9999 })).s, 400);
  const have0 = (await c('GET', `/api/s/${s1.key}/boost`)).j.have, rid = (await c('POST', `/api/s/${s1.key}/redeem`, { id: wid })).j.id; assert.ok(rid); assert.equal((await c('GET', `/api/s/${s1.key}/boost`)).j.have, have0 - 5);
  assert.equal((await t2('PATCH', '/api/redeems/' + rid, { status: 'no' })).s, 404); await t1('PATCH', '/api/redeems/' + rid, { status: 'no' }); assert.equal((await c('GET', `/api/s/${s1.key}/boost`)).j.have, have0, 'คืน EXP');
  // เป้าหมายส่วนตัว + ขอความช่วยเหลือ + ดาวประจำสัปดาห์
  await c('POST', `/api/s/${s1.key}/pgoal`, { text: 'อ่านหนังสือวันละ 10 นาที' }); x0 = await xp(s1.key); await c('POST', `/api/s/${s1.key}/pgoal/done`, { reflect: 'อ่านได้ทุกวัน' }); assert.equal(await xp(s1.key) - x0, 5); assert.equal((await c('POST', `/api/s/${s1.key}/pgoal/done`, {})).s, 400);
  await c('POST', `/api/s/${s1.key}/help`, { kind: 'safe', note: 'มีเรื่องไม่สบายใจ' }); assert.equal((await c('GET', `/api/s/${s1.key}/boost`)).j.help.kind, 'safe');
  await t1('POST', `/api/rooms/${room}/star`, { student_id: s2.id, note: 'ช่วยเพื่อนทุกวัน' }); assert.equal((await c('GET', `/api/s/${s1.key}/boost`)).j.star.no, s2.no);
  await c('POST', `/api/s/${s1.key}/water`); assert.equal((await c('POST', `/api/s/${s1.key}/water`)).s, 400, 'รดน้ำวันละครั้ง');
  const v = (await t1('GET', `/api/rooms/${room}/boost`)).j; assert.deepEqual(v.maslow.map(m => m.k), ['body', 'safe', 'love', 'esteem', 'self']);
  assert.ok(v.maslow[1].list.some(s => s.id === s1.id), 'คนที่ขอความช่วยเหลืออยู่ในขั้นความปลอดภัย'); assert.ok(!v.maslow[3].list.some(s => s.id === s1.id), 'ได้รับคำชมแล้ว'); assert.ok(!v.maslow[2].list.some(s => s.id === s2.id), 'ได้รับหัวใจแล้ว');
  assert.equal(v.helps[0].note, 'มีเรื่องไม่สบายใจ'); assert.ok((await t1('GET', '/api/dashboard')).j.helps.length); await t1('PATCH', '/api/helps/' + v.helps[0].id); assert.equal((await t1('GET', `/api/rooms/${room}/boost`)).j.helps.length, 0);
  assert.equal(v.plant.n, 1); await t1('DELETE', '/api/assignments/' + aid);
});
test('โลกเสมือน 3D: เข้าห้องแบบเรียลไทม์ เดิน อีโมต และแชตที่ครูคุมได้เต็มที่', async () => {
  await load(); const [s1, s2] = data.students, c = client();
  const T = await sseOpen(`/api/rooms/${room}/w/stream`, t1.ck()); assert.equal(T.status, 200); assert.equal((await sseOpen(`/api/rooms/${room}/w/stream`, t2.ck())).status, 404);
  const A = await sseOpen(`/api/w/${s1.key}/stream`); const h = await A.wait(e => e.t === 'hello'); assert.equal(h.me, 's' + s1.id); assert.ok(h.ppl.some(p => p.id === 't')); assert.equal(h.cfg.chat_on, false, 'แชตปิดเป็นค่าเริ่มต้น');
  await T.wait(e => e.t === 'join' && e.p.id === 's' + s1.id);
  await c('POST', `/api/w/${s1.key}/move`, { x: 2, z: 99, ry: 1, a: 'walk' }); const pos = await T.wait(e => e.t === 'pos' && e.p.some(q => q[0] === 's' + s1.id)); assert.ok(pos.p.find(q => q[0] === 's' + s1.id)[2] <= 16, 'เดินออกนอกห้องไม่ได้');
  await c('POST', `/api/w/${s1.key}/act`, { o: 'emote', e: 'wave' }); await T.wait(e => e.t === 'emote' && e.e === 'wave'); assert.equal((await c('POST', `/api/w/${s1.key}/act`, { o: 'hack' })).s, 400);
  assert.equal((await c('POST', `/api/w/${s1.key}/chat`, { text: 'สวัสดี' })).s, 403);
  await t1('PATCH', '/api/rooms/' + room, { chat_on: true }); await A.wait(e => e.t === 'cfg' && e.cfg.chat_on);
  const m = (await c('POST', `/api/w/${s1.key}/chat`, { text: 'ไอ้เหี้ย โทรมา 081-234-5678 นะ fuck' })).j; assert.ok(m.masked);
  const got = await A.wait(e => e.t === 'chat' && e.m.id === m.id); assert.ok(!/เหี้ย|5678|fuck/.test(got.m.text), got.m.text); assert.equal(got.m.raw, undefined, 'นักเรียนไม่เห็นข้อความดิบ');
  assert.equal((await c('POST', `/api/w/${s1.key}/chat`, { text: 'ส่งรัวๆ' })).s, 429, 'กันสแปม');
  const B2 = await sseOpen(`/api/w/${s2.key}/stream`); await B2.wait(e => e.t === 'hello'); assert.ok((await B2.wait(e => e.t === 'hello')).chat.some(x => x.id === m.id));
  await c('POST', `/api/w/${s2.key}/report`, { id: m.id, reason: 'คำหยาบ' }); await T.wait(e => e.t === 'report');
  let ch = (await t1('GET', `/api/rooms/${room}/chat`)).j; assert.match(ch.items.find(x => x.id === m.id).raw, /เหี้ย/, 'ครูเห็นข้อความจริง'); assert.equal(ch.reports.length, 1); assert.ok(ch.online.length >= 3);
  await t1('PATCH', '/api/chat/' + m.id, { hidden: true }); await B2.wait(e => e.t === 'hide' && e.id === m.id); assert.equal((await t1('GET', `/api/rooms/${room}/chat`)).j.reports.length, 0);
  await t1('POST', `/api/rooms/${room}/mute`, { student_id: s1.id, minutes: 10 }); await A.wait(e => e.t === 'muted' && e.until > 0); assert.equal(B2.ev.filter(e => e.t === 'muted').length, 0, 'แจ้งเฉพาะคนที่ถูกพัก');
  await new Promise(z => setTimeout(z, 1600)); assert.match((await c('POST', `/api/w/${s1.key}/chat`, { text: 'ขอโทษครับ' })).j.error, /พัก/);
  await t1('POST', `/api/rooms/${room}/mute`, { student_id: s1.id, minutes: 0 });
  await t1('POST', `/api/rooms/${room}/w/say`, { text: 'มารวมกันหน้ากระดาน' }); await B2.wait(e => e.t === 'say'); await t1('POST', `/api/rooms/${room}/w/chat`, { text: 'ครูมาแล้ว' }); await B2.wait(e => e.t === 'chat' && e.m.sid === 't');
  await c('POST', '/api/mood', { keys: [s1.key], mood: 1, vis: 'pick', share: { [s1.key]: [s2.no] } }); assert.equal((await B2.wait(e => e.t === 'mood' && e.id === 's' + s1.id && e.mood === 1)).mood, 1); assert.equal((await T.wait(e => e.t === 'mood' && e.mood === 1)).mood, 1);
  await c('POST', '/api/mood', { keys: [s1.key], mood: 2, vis: 'teacher' }); assert.equal((await B2.wait(e => e.t === 'mood' && e.id === 's' + s1.id && e.mood === null)).mood, null, 'เปลี่ยนเป็นครูเท่านั้น เพื่อนไม่เห็นแล้ว');
  A.close(); await T.wait(e => e.t === 'leave' && e.id === 's' + s1.id);
  await t1('PATCH', '/api/rooms/' + room, { world_on: false }); await B2.wait(e => e.t === 'closed'); assert.equal((await sseOpen(`/api/w/${s2.key}/stream`)).status, 403); await t1('PATCH', '/api/rooms/' + room, { world_on: true, chat_on: false });
  B2.close(); T.close();
  app.db.prepare(`UPDATE chat SET at='2000-01-01T00:00:00'`).run(); await app.tick(); assert.equal(app.db.prepare('SELECT count(*) n FROM chat').get().n, 0, 'เก็บแชต 30 วัน');
});
test('LINE: นักเรียนใช้ได้เฉพาะคำสั่งที่ครูอนุญาต และกดรัวแล้วบอทไม่ตอบ', async () => {
  await load(); assert.equal(await say('ทวง', 'U9'), '', 'ทวงเป็นคำสั่งครู'); assert.equal(await say('คนค้าง', 'U9'), ''); assert.equal(await say('เช็ก 2', 'U9'), '', 'ดูงานของเพื่อนไม่ได้');
  assert.notEqual(await say('ใกล้ส่ง', 'U9'), ''); assert.equal(await say('ใกล้ส่ง', 'U8'), '', 'คำสั่งเดิมซ้ำใน 90 วินาที');
  const m = await say('เมนู', 'U7'); assert.match(m, /เมนูนักเรียน|คำสั่งที่ใช้ได้/); assert.doesNotMatch(m, /"text":"ทวง"/);
  for (const c of ['งาน', 'ตารางส่ง', 'ส่ง', 'เช็ก']) await say(c, 'U6'); assert.equal(await say('วิธีใช้', 'U6'), '', 'คนละไม่เกิน 4 คำสั่งใน 10 นาที');
  assert.notEqual(await say('ทวง', 'U1'), '', 'ครูใช้ได้ทุกคำสั่ง'); assert.notEqual(await say('คนค้าง', 'U1'), '');
  await t1('PATCH', '/api/rooms/' + room, { bot_cmds: ['menu'] }); assert.deepEqual((await t1('GET', '/api/rooms/' + room)).j.bot_cmds, ['menu']); assert.equal(await say('ตาราง', 'U5'), '');
  await t1('PATCH', '/api/rooms/' + room, { bot_cmds: ['menu', 'list', 'today', 'soon', 'week', 'late', 'detail', 'link', 'mine', 'bind', 'missing', 'remind', 'summary', 'lookup'] });
});
test('พรีวิวลิงก์ผลงาน: ดึงชื่อและภาพปก กันเครือข่ายภายใน', async () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
  const srv = http.createServer((q, r) => { if (q.url === '/p.png') { r.writeHead(200, { 'content-type': 'image/png' }); return r.end(png); } if (q.url === '/go') { r.writeHead(302, { location: '/page' }); return r.end(); } if (q.url === '/plain') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<html><head><title>งานเที่ยวสวนสัตว์</title></head><body>hi</body></html>'); } r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end('<html><head><title>x</title><meta property="og:title" content="แผนผังความคิด &amp; สรุป"><meta content="/p.png" property="og:image"></head></html>'); });
  await new Promise(z => srv.listen(0, z)); const u = `http://127.0.0.1:${srv.address().port}/go`;
  const r = (await t1('GET', '/api/preview?u=' + encodeURIComponent(u))).j; assert.equal(r.title, 'แผนผังความคิด & สรุป'); assert.ok(r.img);
  const im = await fetch(B + r.img, { headers: { cookie: t1.ck() } }); assert.equal(im.headers.get('content-type'), 'image/png');
  assert.equal((await fetch(B + r.img)).status, 401);
  assert.equal((await t1('GET', '/api/preview?u=' + encodeURIComponent('file:///etc/passwd'))).s, 400);
  const yt = (await t1('GET', '/api/preview?u=' + encodeURIComponent('https://youtu.be/dQw4w9WgXcQ'))).j; assert.equal(yt.site, 'YouTube'); assert.equal(yt.shot, false);
  // เว็บที่ไม่มีภาพปก (เช่น GitHub Pages) ใช้ภาพหน้าจอเว็บแทน
  const plain = `http://127.0.0.1:${srv.address().port}/plain`, sp = (await t1('GET', '/api/preview?u=' + encodeURIComponent(plain))).j; assert.equal(sp.shot, true); assert.ok(sp.img);
  let si = await fetch(B + sp.img, { headers: { cookie: t1.ck() } }); assert.equal(si.status, 202, 'ภาพยังสร้างไม่เสร็จ ให้ลองใหม่'); assert.equal(si.headers.get('cache-control'), 'no-store');
  si = await fetch(B + sp.img, { headers: { cookie: t1.ck() } }); assert.equal(si.status, 200); assert.equal(si.headers.get('content-type'), 'image/jpeg');
  srv.close();
});
test('ห้อง 3D: เพศเริ่มต้นตามคำนำหน้า แต่งตัวเองได้ ครูจัดโต๊ะและบรรยากาศ', async () => {
  await load(); const [s1] = data.students, c = client(), oldName = s1.name;
  app.db.prepare('UPDATE students SET name=? WHERE id=?').run('ด.ญ. ทดสอบ ใจดี', s1.id);
  const A = await sseOpen(`/api/w/${s1.key}/stream`), h = await A.wait(e => e.t === 'hello'), me = h.ppl.find(p => p.id === 's' + s1.id);
  assert.equal(me.look.g, 'f'); assert.equal(me.look.bot, 'skirt'); assert.equal(h.cfg.layout, 'groups4'); assert.equal(h.cfg.roster.length, data.students.length);
  const T = await sseOpen(`/api/rooms/${room}/w/stream`, t1.ck()); await T.wait(e => e.t === 'hello');
  const look = { g: 'x', sk: 2, hr: 7, hc: 3, top: 'hoodie', tc: 4, bot: 'pants', acc: 'glasses' };
  assert.equal((await c('POST', `/api/w/${s1.key}/look`, look)).j.look.g, 'x'); assert.equal((await T.wait(e => e.t === 'look')).look.top, 'hoodie');
  assert.match((await c('POST', `/api/w/${s1.key}/look`, { ...look, acc: 'crown' })).j.error, /เลเวล 5/); assert.equal((await c('POST', `/api/w/${s1.key}/look`, { ...look, top: 'bikini' })).s, 400);
  await t1('PATCH', '/api/rooms/' + room, { layout: 'ushape', theme: 'nature:rain', decor: ['gallery', 'calm'] }); const cf = (await A.wait(e => e.t === 'cfg' && e.cfg.layout === 'ushape')).cfg; assert.equal(cf.theme, 'nature'); assert.equal(cf.amb, 'rain'); assert.deepEqual(cf.decor, ['gallery', 'calm']);
  assert.equal((await t1('PATCH', '/api/rooms/' + room, { layout: 'pyramid' })).s, 400);
  await c('POST', `/api/w/${s1.key}/act`, { o: 'emote', e: 'wai' }); await T.wait(e => e.t === 'emote' && e.e === 'wai');
  A.close(); T.close(); await t1('PATCH', '/api/rooms/' + room, { layout: 'groups4', theme: 'bright:none' }); app.db.prepare('UPDATE students SET name=?,look=NULL WHERE id=?').run(oldName, s1.id);
});
test('กระดาน 3D: สิทธิ์เขียน ยกมือแล้วครูเชิญ โหมดสอนห้ามเดินเล่น จอฉายสื่อ', async () => {
  await load(); const [s1, s2] = data.students, c = client(), W = `/api/rooms/${room}/w`, st = { k: 'p', c: 0, w: 8, p: [10, 10, 40, 60, 80, 90] };
  const A = await sseOpen(`/api/w/${s1.key}/stream`), h = await A.wait(e => e.t === 'hello'); assert.deepEqual(h.board.ink, []); assert.equal(h.board.lesson, false); assert.equal(h.cfg.board.draw, 'pick'); assert.ok(h.board.now);
  const T = await sseOpen(`${W}/stream`, t1.ck()); await T.wait(e => e.t === 'hello');
  assert.equal((await c('POST', `/api/w/${s1.key}/ink`, { s: st })).s, 403, 'ยังไม่ได้รับเชิญ เขียนไม่ได้');
  for (const b of [{ ...st, k: 'x' }, { ...st, p: [1, 2, 3] }, { ...st, p: [99999, 1] }, { ...st, c: 99 }, { ...st, w: 0 }, { k: 't', c: 0, w: 40, p: [1, 1] }, { k: 'r', c: 0, w: 4, p: [1, 2] }]) assert.equal((await t1('POST', `${W}/ink`, { s: b })).s, 400);
  const r1 = await t1('POST', `${W}/ink`, { s: st }); assert.ok(r1.j.id); assert.equal((await A.wait(e => e.t === 'ink')).s.by, 't');
  assert.equal((await A.wait(e => e.t === 'lesson')).on, true, 'ครูเขียนกระดานแล้วเริ่มโหมดสอนอัตโนมัติ');
  assert.equal((await c('POST', `/api/w/${s1.key}/move`, { x: 1, z: 1, ry: 0, a: 'walk' })).j.lesson, 1);
  assert.equal((await c('POST', `/api/w/${s1.key}/act`, { o: 'ball', x: 0, z: 0, vx: 1, vz: 1 })).s, 409); assert.equal((await c('POST', `/api/w/${s1.key}/act`, { o: 'piano', k: 1 })).s, 409);
  assert.equal((await c('POST', `/api/w/${s1.key}/act`, { o: 'emote', e: 'dance' })).s, 409); assert.equal((await c('POST', `/api/w/${s1.key}/act`, { o: 'emote', e: 'hand' })).s, 200);
  assert.equal((await c('POST', `/api/w/${s1.key}/act`, { o: 'react', e: '👏' })).s, 200); assert.equal((await c('POST', `/api/w/${s1.key}/act`, { o: 'react', e: '💩' })).s, 400);
  await c('POST', `/api/w/${s1.key}/hand`, { up: true }); assert.deepEqual((await T.wait(e => e.t === 'hands' && e.ids.length)).ids, ['s' + s1.id]);
  assert.equal((await t1('POST', `${W}/pen`, { id: 's999999', on: true })).s, 404); assert.equal((await t2('POST', `${W}/pen`, { id: 's' + s1.id, on: true })).s, 404, 'ครูห้องอื่นสั่งไม่ได้');
  await t1('POST', `${W}/pen`, { id: 's' + s1.id, on: true }); await A.wait(e => e.t === 'pens' && e.by === 's' + s1.id); assert.deepEqual((await T.wait(e => e.t === 'hands' && !e.ids.length)).ids, [], 'เชิญแล้วลดมือให้');
  const sid = (await c('POST', `/api/w/${s1.key}/ink`, { s: { k: 't', c: 1, w: 40, p: [100, 100], s: 'โทรหาเรา 0812345678' } })).j.id; assert.ok(!/0812345678/.test((await T.wait(e => e.t === 'ink' && e.s.id === sid)).s.s), 'ข้อความของนักเรียนผ่านตัวกรอง');
  assert.equal((await c('POST', `/api/w/${s2.key}/ink`, { s: st })).s, 409, 'ต้องอยู่ในห้องก่อน');
  assert.equal((await c('POST', `/api/w/${s1.key}/ink`, { op: 'undo' })).j.n, 1); assert.deepEqual((await T.wait(e => e.t === 'unink')).ids, [sid]);
  await c('POST', `/api/w/${s1.key}/ink`, { s: st }); assert.equal((await t1('POST', `${W}/ink`, { op: 'clearS' })).j.n, 1);
  await new Promise(r => setTimeout(r, 1500)); assert.equal(JSON.parse(app.db.prepare('SELECT ink FROM boards WHERE room_id=?').get(room).ink).length, 1, 'บันทึกกระดานลงฐานข้อมูล');
  assert.equal((await t1('PATCH', '/api/rooms/' + room, { board: { draw: 'all', bg: 'green', seat: false } })).s, 200); const cf = (await A.wait(e => e.t === 'cfg' && e.cfg.board.bg === 'green')).cfg.board; assert.deepEqual(cf, { draw: 'all', bg: 'green', seat: false });
  assert.equal((await t1('PATCH', '/api/rooms/' + room, { board: { bg: 'pink' } })).s, 400); assert.equal((await t1('GET', '/api/rooms/' + room)).j.board.draw, 'all');
  await t1('POST', `${W}/pen`, { id: 's' + s1.id, on: false }); assert.equal((await c('POST', `/api/w/${s1.key}/ink`, { s: st })).s, 200, 'ทุกคนเขียนได้');
  assert.equal((await t1('POST', `${W}/lesson`, { on: false })).j.on, false); await A.wait(e => e.t === 'lesson' && !e.on && e.why === 'teacher'); assert.equal((await c('POST', `/api/w/${s1.key}/act`, { o: 'bell' })).s, 200);
  assert.equal((await t1('POST', `${W}/media`, { url: 'https://youtu.be/dQw4w9WgXcQ?t=75' })).j.m.kind, 'yt'); const m1 = (await A.wait(e => e.t === 'media')).m; assert.equal(m1.id, 'dQw4w9WgXcQ'); assert.equal(m1.play.t, 75);
  await new Promise(r => setTimeout(r, 300)); assert.equal(A.ev.filter(e => e.t === 'lesson' && e.on).length, 1, 'ปิดเริ่มสอนอัตโนมัติแล้ว จะไม่เริ่มเอง');
  await t1('POST', `${W}/media`, { ctl: { on: true, t: 80 } }); assert.equal((await A.wait(e => e.t === 'mplay')).play.on, true); assert.equal((await t1('POST', `${W}/media`, { page: 2 })).s, 409);
  assert.equal((await t1('POST', `${W}/media`, { url: 'javascript:alert(1)' })).s, 400);
  assert.equal((await t1('POST', `${W}/media`, { url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view' })).j.m.src, 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/preview');
  assert.equal((await t1('POST', `${W}/media`, { url: 'https://www.canva.com/design/DAF123abc/xyz789/view' })).j.m.src, 'https://www.canva.com/design/DAF123abc/xyz789/view?embed');
  assert.equal((await t1('POST', `${W}/media`, { url: 'https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit' })).j.m.kind, 'slides'); await t1('POST', `${W}/media`, { page: 3 }); assert.equal((await A.wait(e => e.t === 'mpage')).page, 3);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  assert.equal((await fetch(`${B}${W}/mupload?name=x.png`, { method: 'POST', headers: { cookie: t1.ck(), 'content-type': 'image/png' }, body: Buffer.from('not an image') })).status, 400);
  const up = await (await fetch(`${B}${W}/mupload?name=แผนภาพ.png`, { method: 'POST', headers: { cookie: t1.ck(), 'content-type': 'image/png' }, body: png })).json(); assert.equal(up.m.kind, 'img'); assert.equal(up.m.title, 'แผนภาพ');
  const disk = app.db.prepare('SELECT disk FROM boards WHERE room_id=?').get(room).disk; assert.ok(fs.existsSync(path.join(dir, 'files', disk)));
  const im = await fetch(`${B}/api/w/${s1.key}/mimg`); assert.equal(im.status, 200); assert.equal(im.headers.get('content-type'), 'image/png');
  await t1('POST', `${W}/media`, { off: 1 }); assert.equal((await A.wait(e => e.t === 'media' && !e.m)).m, null); assert.ok(!fs.existsSync(path.join(dir, 'files', disk)), 'ปิดจอแล้วลบรูปที่อัปโหลด'); assert.equal((await fetch(`${B}/api/w/${s1.key}/mimg`)).status, 404);
  await t1('POST', `${W}/lesson`, { on: true }); await A.wait(e => e.t === 'lesson' && e.on && e.why === 'teacher'); T.close(); assert.equal((await A.wait(e => e.t === 'lesson' && !e.on && e.why === 'left')).why, 'left', 'ครูออกจากห้องแล้วจบโหมดสอน');
  await t1('POST', `${W}/ink`, { op: 'clear' }); await t1('PATCH', '/api/rooms/' + room, { board: { draw: 'pick', bg: 'white', seat: true } }); A.close();
});
test('เช็กชื่อด้วย QR ที่หมุน', async () => {
  const q = (await t1('POST', `/api/rooms/${room}/qr`)).j.id, u = (await t1('GET', '/api/qr/' + q)).j.url.split('/'), s = client(), body = { id: q, tok: u.at(-1) };
  assert.equal((await s('POST', '/api/checkin', body)).s, 400); await s('POST', `/api/r/${data.key}/who`, { code: '1001' }); assert.equal((await s('POST', '/api/checkin', body)).j.name, 'ต้นกล้า ใจดีมาก'); app.clock.skew += 40000; assert.equal((await s('POST', '/api/checkin', body)).s, 400);
  assert.equal((await t1('GET', `/api/rooms/${room}/attendance/${app.today()}`)).j[data.students[0].id], 'p');
});
test('สมุดคะแนนรวมทั้งเทอม: หมวดถ่วงน้ำหนัก คอลัมน์สอบ ใส่คะแนนในช่อง', async () => {
  await load(); const [s1, s2] = data.students, c = client();
  const aid = (await t1('POST', '/api/assignments', { rooms: [room], title: 'ใบงานสมุดคะแนน', due: due(2), max: 10, announce: false })).j.id;
  assert.equal((await t1('PUT', `/api/rooms/${room}/gb`, { cats: [{ id: 'k', name: 'เก็บ', w: 120 }] })).s, 400);
  assert.equal((await t1('PUT', `/api/rooms/${room}/gb`, { cats: [{ name: 'ก', w: 10, src: 'att' }, { name: 'ข', w: 10, src: 'att' }] })).s, 400, 'คะแนนเข้าเรียนได้หมวดเดียว');
  const gb = (await t1('PUT', `/api/rooms/${room}/gb`, { cats: [{ id: 'k', name: 'คะแนนเก็บ', w: 60 }, { id: 'f', name: 'ปลายภาค', w: 30 }, { id: 'at', name: 'เข้าเรียน', w: 10, src: 'att' }], map: { ['a' + aid]: 'k', a999999: 'k', ['a' + a1]: 'nope' }, zero: true })).j;
  assert.deepEqual(Object.keys(gb.map), ['a' + aid], 'ไม่รับงานของห้องอื่นหรือหมวดที่ไม่มี'); assert.equal(gb.cats[2].src, 'att'); assert.equal((await t2('PUT', `/api/rooms/${room}/gb`, { cats: [] })).s, 404);
  assert.equal((await t1('POST', `/api/rooms/${room}/gcols`, { name: 'สอบปลายภาค', max: 0 })).s, 400); assert.equal((await t1('POST', `/api/rooms/${room}/gcols`, { name: 'x', max: 10, cat: 'at' })).s, 400, 'คอลัมน์ใส่ในหมวดเข้าเรียนไม่ได้');
  const col = (await t1('POST', `/api/rooms/${room}/gcols`, { name: 'สอบปลายภาค', max: 40, cat: 'f' })).j; assert.equal(col.cat, 'f');
  assert.equal((await t1('PUT', `/api/rooms/${room}/gscore`, { col: col.id, student: s1.id, score: 41 })).s, 400);
  assert.equal((await t1('PUT', `/api/rooms/${room}/gscore`, { col: col.id, student: s1.id, score: 30 })).j.score, 30); await t1('PUT', `/api/rooms/${room}/gscore`, { col: col.id, student: s2.id, score: 20 });
  assert.equal((await t1('PATCH', `/api/gcols/${col.id}`, { max: 25 })).s, 400, 'ลดคะแนนเต็มต่ำกว่าคะแนนที่มีไม่ได้'); assert.equal((await t2('PUT', `/api/rooms/${room}/gscore`, { col: col.id, student: s1.id, score: 1 })).s, 404);
  // คะแนนงานจากสมุดคะแนน: ไม่ล้างความเห็นเดิม
  await c('POST', `/api/s/${s1.key}/${aid}/text`, { text: 'คำตอบ' }); await c('POST', `/api/s/${s1.key}/${aid}/turnin`);
  await t1('POST', `/api/assignments/${aid}/grade`, { student: s1.id, status: 'redo', feedback: 'แก้ข้อ 2' });
  assert.equal((await t1('PUT', `/api/rooms/${room}/gscore`, { a: aid, student: s1.id, score: 11 })).s, 400);
  assert.equal((await t1('PUT', `/api/rooms/${room}/gscore`, { a: aid, student: s1.id, score: 8 })).j.score, 8);
  await load(); let b = data.subs.find(x => x.a === aid && x.s === s1.id); assert.equal(b.status, 'graded'); assert.equal(b.score, 8); assert.equal(b.feedback, 'แก้ข้อ 2', 'ความเห็นเดิมยังอยู่'); assert.equal(b.text, 'คำตอบ');
  await t1('PUT', `/api/rooms/${room}/gscore`, { a: aid, student: s2.id, score: 6 }); await load(); assert.equal(data.subs.find(x => x.a === aid && x.s === s2.id).status, 'graded', 'ให้คะแนนงานบนกระดาษได้');
  await t1('PUT', `/api/rooms/${room}/gscore`, { a: aid, student: s2.id, score: '' }); await load(); assert.ok(!data.subs.find(x => x.a === aid && x.s === s2.id), 'ล้างคะแนนงานที่ไม่ได้ส่งในระบบ = ลบออก');
  await t1('PUT', `/api/rooms/${room}/gscore`, { a: aid, student: s1.id, score: null }); await load(); b = data.subs.find(x => x.a === aid && x.s === s1.id); assert.equal(b.status, 'sent', 'งานที่ส่งมาแล้วกลับเป็นรอตรวจ'); assert.equal(b.text, 'คำตอบ');
  assert.equal(data.gb.cats.length, 3); assert.equal(data.gcols.length, 1); assert.ok(data.gscores.some(([cc, ss, v]) => cc === col.id && ss === s1.id && v === 30)); assert.equal(typeof data.attsum, 'object');
  // ลบหมวด → คอลัมน์ที่อยู่หมวดนั้นกลับเป็นค่าเริ่มต้น
  await t1('PUT', `/api/rooms/${room}/gb`, { cats: [{ id: 'k', name: 'คะแนนเก็บ', w: 100 }], map: {}, zero: false }); await load(); assert.equal(data.gcols[0].cat, null); assert.equal(data.gb.zero, 0);
  await t1('DELETE', `/api/gcols/${col.id}`); await load(); assert.equal(data.gcols.length, 0); assert.equal(data.gscores.length, 0);
  await t1('PUT', `/api/rooms/${room}/gb`, { cats: [] }); await t1('DELETE', '/api/assignments/' + aid);
});
test('วิดีโอเปิดดูในเว็บได้ และเลื่อนดูได้ (Range)', async () => {
  await load(); const s = data.students[0], c = client(), aid = (await t1('POST', '/api/assignments', { rooms: [room], title: 'คลิปนำเสนอ', due: due(2), max: 5, announce: false })).j.id;
  const vid = Buffer.from('0123456789ABCDEFGHIJ'); assert.equal((await fetch(`${B}/api/s/${s.key}/${aid}/file?name=clip.mp4`, { method: 'POST', body: vid, headers: { 'content-type': 'video/mp4' } })).status, 200); await c('POST', `/api/s/${s.key}/${aid}/turnin`);
  await load(); const f = data.files.find(x => x.name === 'clip.mp4'); assert.equal(f.d, 0);
  let r = await fetch(`${B}/file/${f.id}`, { headers: { cookie: t1.ck() } }); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'video/mp4'); assert.match(r.headers.get('content-disposition'), /^inline/); assert.equal(r.headers.get('accept-ranges'), 'bytes');
  r = await fetch(`${B}/file/${f.id}`, { headers: { cookie: t1.ck(), range: 'bytes=5-9' } }); assert.equal(r.status, 206); assert.equal(r.headers.get('content-range'), 'bytes 5-9/20'); assert.equal(await r.text(), '56789');
  r = await fetch(`${B}/file/${f.id}`, { headers: { cookie: t1.ck(), range: 'bytes=-4' } }); assert.equal(await r.text(), 'GHIJ');
  r = await fetch(`${B}/file/${f.id}`, { headers: { cookie: t1.ck(), range: 'bytes=50-' } }); assert.equal(r.status, 416);
  r = await fetch(`${B}/file/${f.id}?k=${s.key}`, { headers: { range: 'bytes=0-1' } }); assert.equal(r.status, 206);
  assert.equal((await fetch(`${B}/thumb/${f.id}`, { headers: { cookie: t1.ck() } })).status, 404, 'ไฟล์ในเครื่องไม่มีภาพจาก Drive');
  await t1('DELETE', '/api/assignments/' + aid);
});
test('ครูร่วมสอน: เพิ่มด้วยอีเมลหรือลิงก์เชิญ เห็นห้องและตรวจงานได้ ลบห้องไม่ได้', async () => {
  const t3 = client(); assert.equal((await t3('POST', '/api/signup', { email: 'co@x.co', name: 'ครูซี', password: 'password1', code: 'INV', consent: true })).s, 200);
  assert.equal((await t3('GET', '/api/rooms/' + room)).s, 404, 'ยังไม่ได้เป็นครูร่วม');
  assert.equal((await t1('POST', `/api/rooms/${room}/teachers`, { email: 'nobody@x.co' })).s, 404);
  const ts = (await t1('POST', `/api/rooms/${room}/teachers`, { email: 'CO@x.co' })).j; assert.equal(ts.length, 2); assert.equal(ts[0].role, 'owner'); assert.equal(ts[1].name, 'ครูซี');
  assert.equal((await t1('POST', `/api/rooms/${room}/teachers`, { email: 'co@x.co' })).s, 400, 'เพิ่มซ้ำไม่ได้');
  const rs = (await t3('GET', '/api/rooms')).j; assert.ok(rs.some(r => r.id === room && r.co), 'ห้องขึ้นในรายการของครูร่วม');
  const d = (await t3('GET', '/api/rooms/' + room)).j; assert.equal(d.own, false); assert.equal(d.teachers.length, 2);
  const aid = (await t3('POST', '/api/assignments', { rooms: [room], title: 'งานจากครูร่วม', due: due(2), max: 5, announce: false })).s; assert.equal(aid, 200, 'ครูร่วมสั่งงานได้');
  const lib = (await t3('GET', '/api/library')).j; assert.ok(lib.assignments.some(x => x.room_id === room), 'คลังงานเห็นงานของห้องร่วม');
  assert.equal((await t3('POST', `/api/rooms/${room}/teachers`, { email: 'b@x.co' })).s, 403, 'ครูร่วมเชิญคนอื่นไม่ได้');
  assert.equal((await t3('DELETE', '/api/rooms/' + room)).s, 403, 'ครูร่วมลบห้องไม่ได้');
  // ลิงก์เชิญ
  assert.equal((await t3('POST', `/api/rooms/${room}/tinvite`)).s, 403); const inv = (await t1('POST', `/api/rooms/${room}/tinvite`)).j; const code = inv.url.split('/tjoin/')[1]; assert.ok(code.length >= 16);
  assert.equal((await t2('GET', '/api/tjoin/' + code)).j.joined, false); assert.equal((await t2('POST', '/api/tjoin/' + code)).j.id, room); assert.equal((await t2('GET', '/api/rooms/' + room)).s, 200);
  assert.equal((await t2('GET', '/api/tjoin/nope-nope-nope-nope')).s, 404);
  // ออกเอง / เจ้าของเอาออก
  const me3 = d.teachers.find(x => x.name === 'ครูซี').id, owner = d.teachers.find(x => x.role === 'owner').id;
  assert.equal((await t3('DELETE', `/api/rooms/${room}/teachers/${owner}`)).s, 400);
  assert.equal((await t3('DELETE', `/api/rooms/${room}/teachers/${me3}`)).j.left, true); assert.equal((await t3('GET', '/api/rooms/' + room)).s, 404);
  const t2id = (await t1('GET', `/api/rooms/${room}/teachers`)).j.find(x => x.email === 'b@x.co').id; await t1('DELETE', `/api/rooms/${room}/teachers/${t2id}`); assert.equal((await t2('GET', '/api/rooms/' + room)).s, 404);
  await t1('DELETE', `/api/rooms/${room}/tinvite`); assert.equal((await t2('POST', '/api/tjoin/' + code)).s, 404, 'ยกเลิกลิงก์แล้วใช้ไม่ได้');
});
test('ให้/หักคะแนนความประพฤติ นักเรียนเห็นคะแนนของตัวเอง', async () => {
  await load(); const [s1, s2] = data.students;
  assert.equal((await t1('POST', `/api/rooms/${room}/points`, { students: [s1.id], delta: 0 })).s, 400); assert.equal((await t1('POST', `/api/rooms/${room}/points`, { students: [s1.id], delta: 11 })).s, 400);
  assert.equal((await t2('POST', `/api/rooms/${room}/points`, { students: [s1.id], delta: 1 })).s, 404);
  let r = (await t1('POST', `/api/rooms/${room}/points`, { students: [s1.id, s2.id], delta: 2, reason: 'ช่วยเพื่อน' })).j; assert.equal(r.ids.length, 2); assert.equal(r.bsum[s1.id][0], 2);
  r = (await t1('POST', `/api/rooms/${room}/points`, { students: [s1.id], delta: -1, reason: 'คุยในห้อง' })).j; assert.deepEqual(r.bsum[s1.id], [1, 1, 1]);
  const h = (await t1('GET', `/api/rooms/${room}/points?s=${s1.id}`)).j; assert.equal(h.length, 2); assert.equal(h[0].reason, 'คุยในห้อง');
  const me = (await client()('GET', '/api/s/' + s1.key)).j; assert.equal(me.pts.n, 1); assert.equal(me.pts.recent[0].d, -1);
  await t1('DELETE', '/api/points/' + h[0].id); await load(); assert.equal(data.bsum[s1.id][0], 2, 'ยกเลิกรายการได้');
  for (const x of (await t1('GET', `/api/rooms/${room}/points`)).j) await t1('DELETE', '/api/points/' + x.id);
});
test('ห้อง 3D: ประเภทห้อง สีผนัง พื้น ป้าย และสื่อบนผนัง', async () => {
  assert.equal((await t1('PATCH', '/api/rooms/' + room, { wcfg: { scene: 'moon' } })).s, 400); assert.equal((await t1('PATCH', '/api/rooms/' + room, { wcfg: { wall: 'red' } })).s, 400);
  assert.equal((await t1('PATCH', '/api/rooms/' + room, { wcfg: { media: [{ k: 'img', u: 'http://x.co/a.png' }] } })).s, 400, 'ต้องเป็น https');
  assert.equal((await t1('PATCH', '/api/rooms/' + room, { wcfg: { media: [{ k: 'yt', u: 'https://example.com' }] } })).s, 400);
  assert.equal((await t1('PATCH', '/api/rooms/' + room, { wcfg: { media: Array(9).fill({ k: 'text', t: 'x', b: 'y' }) } })).s, 400);
  assert.equal((await t1('PATCH', '/api/rooms/' + room, { wcfg: { scene: 'lab', wall: '#FFEEDD', floor: 'tile', banner: 'ห้องแห่งการค้นพบ', media: [{ k: 'text', t: 'วัฏจักรน้ำ', b: 'ระเหย ควบแน่น ฝนตก', c: 2 }, { k: 'yt', u: 'https://youtu.be/dQw4w9WgXcQ', t: 'คลิป' }] } })).s, 200);
  const d = (await t1('GET', '/api/rooms/' + room)).j, w = JSON.parse(d.wcfg); assert.equal(w.scene, 'lab'); assert.equal(w.wall, '#ffeedd'); assert.equal(w.media.length, 2); assert.equal(w.media[0].c, 2);
  await t1('PATCH', '/api/rooms/' + room, { wcfg: { floor: 'grass' } }); assert.equal(JSON.parse((await t1('GET', '/api/rooms/' + room)).j.wcfg).scene, 'lab', 'แก้บางค่าไม่ทับค่าอื่น');
  assert.equal((await t1('PATCH', '/api/rooms/' + room, { decor: ['rules', 'lights', 'bunting', 'rug', 'nope'] })).s, 200); assert.deepEqual(JSON.parse((await t1('GET', '/api/rooms/' + room)).j.decor), ['rules', 'lights', 'bunting', 'rug']);
  assert.equal((await t1('GET', `/api/rooms/${room}/w/wm/0`)).s, 404, 'ป้ายข้อความไม่มีภาพ');
  await t1('PATCH', '/api/rooms/' + room, { wcfg: { scene: 'class', wall: '', floor: 'auto', banner: '', media: [] }, decor: ['rules', 'mindset', 'calm', 'reading', 'plants'] });
});
test('ส่งออกคะแนน กันสูตรแฝง', async () => { const c = (await t1('GET', `/api/rooms/${room}/export.csv`)).j; assert.match(c, /"1","1001","ต้นกล้า ใจดีมาก"/); assert.match(c, /"'=SUM/); });
test('หมดอายุแล้วแก้ไม่ได้ เจ้าของต่ออายุได้', async () => {
  const o = client(); await o('POST', '/api/login', { email: 'own@x.co', password: 'ownerpass1' }); const id = (await o('GET', '/api/owner')).j.find(x => x.email === 'a@x.co').id; assert.equal((await t1('GET', '/api/owner')).s, 403);
  await o('POST', `/api/owner/${id}/extend`, { days: -100 }); assert.equal((await t1('POST', '/api/rooms', { name: 'y' })).s, 402); assert.equal((await t1('GET', '/api/rooms')).s, 200); await o('POST', `/api/owner/${id}/extend`, { days: 30 }); assert.equal((await t1('POST', '/api/rooms', { name: 'y' })).s, 200);
});
test('ผู้ดูแลระบบ: ภาพรวม ระงับ ตั้งค่าการสมัคร', async () => {
  const o = client(); await o('POST', '/api/login', { email: 'own@x.co', password: 'ownerpass1' }); const ov = (await o('GET', '/api/owner/overview')).j; assert.ok(ov.teachers >= 2 && ov.students >= 3);
  const b = (await o('GET', '/api/owner')).j.find(x => x.email === 'b@x.co'); await o('POST', `/api/owner/${b.id}/suspend`, { on: true }); assert.equal((await t2('GET', '/api/rooms')).s, 401); assert.match((await client()('POST', '/api/login', { email: 'b@x.co', password: 'password1' })).j.error, /ระงับ/);
  await o('POST', `/api/owner/${b.id}/suspend`, { on: false }); assert.equal((await client()('POST', '/api/login', { email: 'b@x.co', password: 'password1' })).s, 200);
  await o('PUT', '/api/owner/settings', { signup: 'closed', code: '', trial: 14 }); assert.match((await client()('POST', '/api/signup', { email: 'c@x.co', name: 'c', password: 'password1' })).j.error, /ปิดรับสมัคร/);
  await o('PUT', '/api/owner/settings', { signup: 'open', code: '', trial: 14 }); assert.equal((await client()('POST', '/api/signup', { email: 'c@x.co', name: 'c', password: 'password1', consent: true })).s, 200);
  const c = (await o('GET', '/api/owner')).j.find(x => x.email === 'c@x.co'); assert.equal(c.paid_until, app.addDay(app.today(), 14)); assert.equal((await o('DELETE', '/api/owner/' + c.id)).s, 200); assert.equal((await t1('GET', '/api/owner/overview')).s, 403);
});
test('PDPA: ลบบัญชีตัวเอง ต้องใส่รหัสผ่าน', async () => {
  const c = client(); await c('POST', '/api/signup', { email: 'del@x.co', name: 'ลบ', password: 'password1', consent: true }); await c('POST', '/api/rooms', { name: 'ชั่วคราว' });
  assert.equal((await c('POST', '/api/me/delete', { password: 'wrong' })).s, 400); assert.equal((await c('POST', '/api/me/delete', { password: 'password1' })).s, 200);
  assert.equal((await client()('POST', '/api/login', { email: 'del@x.co', password: 'password1' })).s, 400);
});
test('ลบห้องแล้วไฟล์หายจริง', async () => { assert.ok(fs.readdirSync(dir + '/files').length); for (const x of (await t1('GET', '/api/rooms')).j) await t1('DELETE', '/api/rooms/' + x.id); await new Promise(r => setTimeout(r, 200)); assert.deepEqual(fs.readdirSync(dir + '/files').filter(f => !f.startsWith('av')), []); assert.equal((await client()('GET', '/api/s/' + k1)).s, 404); assert.equal((await client()('GET', '/api/r/' + data.key)).s, 404); });
test.after(() => { app.server.close(); app.server.closeAllConnections(); fake.close(); fake.closeAllConnections(); gfake.close(); gfake.closeAllConnections(); app.db.close(); fs.rmSync(dir, { recursive: true }); });
