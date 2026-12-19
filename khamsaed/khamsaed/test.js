import test from 'node:test'; import assert from 'node:assert/strict';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { createApp } from './server.js';
// LINE จำลอง: บันทึกทุกคำขอที่ระบบส่งออก
const calls = []; let pushStatus = 200;
const fake = http.createServer(async (q, s) => { const a = []; for await (const c of q) a.push(c); const b = Buffer.concat(a).toString(); if (q.url.endsWith('/content')) { s.writeHead(200, { 'content-type': 'image/jpeg' }); return s.end('JPEGDATA'); } if (q.url.endsWith('/count')) return s.end('{"count":40}'); calls.push({ url: q.url, body: b && JSON.parse(b), auth: q.headers.authorization, rk: q.headers['x-line-retry-key'] }); s.writeHead(/push|multicast/.test(q.url) ? pushStatus : 200); s.end('{}'); });
const ls = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ks')); const L = await ls(fake);
const app = createApp({ DATA_DIR: dir, LINE_API: L, LINE_DATA_API: L, LINE_CHANNEL_SECRET: 'sec', LINE_CHANNEL_ACCESS_TOKEN: 'tok', SIGNUP_CODE: 'INV', OWNER_EMAIL: 'own@x.co', OWNER_PASSWORD: 'ownerpass1' });
await app.owner(); const B = await ls(app.server); let n = 0;
const client = () => { let ck = ''; return async (m, u, b, h = {}) => { const r = await fetch(B + u, { method: m, headers: { cookie: ck, ...(b && { 'content-type': 'application/json' }), ...h }, body: b && (typeof b === 'string' ? b : JSON.stringify(b)) }); const c = r.headers.getSetCookie()[0]; if (c) ck = c.split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, h: r.headers }; }; };
const hook = async (ev, sig) => { const b = JSON.stringify({ events: [ev] }); const r = await fetch(B + '/webhook', { method: 'POST', body: b, headers: { 'x-line-signature': sig ?? crypto.createHmac('sha256', 'sec').update(b).digest('base64') } }); await app.idle(); return r.status; };
const say = async (text, uid = 'U1', group = 'G1', extra = {}) => { calls.length = 0; await hook({ type: 'message', webhookEventId: 'e' + ++n, replyToken: 'r' + n, source: group ? { type: 'group', groupId: group, userId: uid } : { type: 'user', userId: uid }, message: typeof text === 'string' ? { type: 'text', id: 'm' + n, text } : { id: 'm' + n, ...text }, ...extra }); return calls.flatMap(c => c.body?.messages || []).map(m => m.text).join('\n---\n'); };
const t1 = client(), t2 = client(); let room, a1, data; const load = async () => data = (await t1('GET', '/api/rooms/' + room)).j;
const due = d => app.addDay(app.today(), d) + 'T23:59';

test('สมัครและเข้าสู่ระบบ', async () => {
  assert.equal((await t1('POST', '/api/signup', { email: 'a@x.co', name: 'ครูเอ', password: 'password1', code: 'no' })).s, 400);
  assert.equal((await t1('POST', '/api/signup', { email: 'a@x.co', name: 'ครูเอ', password: 'password1', code: 'INV' })).s, 200);
  assert.equal((await t2('POST', '/api/signup', { email: 'b@x.co', name: 'ครูบี', password: 'password1', code: 'INV' })).s, 200);
  assert.equal((await client()('POST', '/api/login', { email: 'a@x.co', password: 'wrong' })).s, 400);
  assert.equal((await client()('GET', '/api/rooms')).s, 401);
  assert.equal((await t1('POST', '/api/rooms', { name: 'x' }, { origin: 'https://evil.example' })).s, 403);
});
test('สร้างห้อง และครูคนอื่นเข้าไม่ได้', async () => {
  room = (await t1('POST', '/api/rooms', { name: 'ม.2/1', students: ['ต้นกล้า', 'ใบข้าว', '=SUM(1)'] })).j.id; await load(); assert.equal(data.students.length, 3);
  for (const [m, u] of [['GET', '/api/rooms/' + room], ['DELETE', '/api/rooms/' + room], ['PATCH', '/api/students/' + data.students[0].id], ['GET', `/api/rooms/${room}/export.csv`]]) assert.equal((await t2(m, u, m === 'PATCH' ? { name: 'x' } : undefined)).s, 404);
});
test('webhook ปฏิเสธลายเซ็นปลอมและข้อความซ้ำ', async () => {
  assert.equal(await hook({ type: 'join' }, 'bad'), 401); await say('เมนู', 'U1', null); assert.equal(calls.length, 1); assert.equal(calls[0].auth, 'Bearer tok');
  calls.length = 0; await hook({ type: 'message', webhookEventId: 'e' + n, replyToken: 'z', source: { type: 'user', userId: 'U1' }, message: { type: 'text', text: 'เมนู' } }); assert.equal(calls.length, 0);
});
test('ผูกกลุ่มและลงชื่อ', async () => {
  assert.match(await say('ผูกห้อง AAAAAA'), /ไม่ถูกต้อง/); assert.match(await say('ผูกห้อง ' + data.link_code), /เรียบร้อย/); await load(); assert.ok(data.linked); assert.equal(data.members, 40);
  assert.match(await say('งาน'), /ลงชื่อ/); assert.match(await say('ลงชื่อ 1'), /ต้นกล้า ลงชื่อแล้ว/); assert.match(await say('ลงชื่อ 1', 'U2'), /มีคนลงชื่อแล้ว/); assert.match(await say('ลงชื่อ 2'), /เลขที่ 1 ไว้แล้ว/); assert.match(await say('ลงชื่อ 2', 'U2'), /ใบข้าว/); assert.equal(await say('คุยเล่นกัน'), '');
});
test('สั่งงาน: ประกาศฝากไปกับข้อความตอบกลับ ครั้งเดียว', async () => {
  calls.length = 0; a1 = (await t1('POST', `/api/rooms/${room}/assignments`, { title: 'งานหนึ่ง', due: due(2), max: 10 })).j.id; await app.tick(); assert.equal(calls.length, 0);
  assert.match(await say('สวัสดี'), /มีงานใหม่จ้า/); assert.match(calls[0].url, /reply/); assert.equal(await say('สวัสดี'), '');
});
test('ส่งงานทางกลุ่มและแชตส่วนตัว', async () => {
  assert.equal(await say({ type: 'image' }), '', 'รูปคุยเล่นในกลุ่มต้องไม่ถูกเก็บ');
  assert.match(await say('ส่ง ' + a1), /ส่งรูปหรือไฟล์/); assert.match(await say({ type: 'image' }), /รวม 1 ไฟล์/); assert.match(await say({ type: 'file', fileName: 'งาน.pdf' }), /รวม 2 ไฟล์/); assert.match(await say('เสร็จ'), /เรียบร้อย/);
  assert.match(await say({ type: 'image' }, 'U2', null), /ของงานไหน/); assert.match(await say('ส่ง ' + a1, 'U2', null), /รวม 1 ไฟล์/);
  assert.match(await say('ลิงก์'), /ส่วนตัว/); assert.doesNotMatch(await say('ลิงก์'), /\/s\//); assert.match(await say('ลิงก์', 'U1', null), /\/s\//);
  await load(); assert.equal(data.subs.length, 2); const f = data.files[0].id; assert.equal((await t1('GET', '/file/' + f)).j, 'JPEGDATA'); assert.equal((await t2('GET', '/file/' + f)).s, 404);
  assert.equal((await client()('GET', `/file/${f}?k=${data.students[1].key}`)).s, 404); assert.equal((await client()('GET', `/file/${f}?k=${data.students[0].key}`)).s, 200);
});
test('ทวงอัตโนมัติ: รอฟรีก่อน แล้ว push เมื่อครบ 2 ชม.', async () => {
  const at = Date.parse(app.addDay(app.today(), 1) + 'T17:00:30+07:00'); app.clock.skew = at - Date.now(); calls.length = 0; await app.tick(); assert.equal(calls.length, 0);
  app.clock.skew += 2 * 36e5; await app.tick(); assert.equal(calls.length, 1); assert.match(calls[0].url, /push/); assert.equal(calls[0].body.to, 'G1'); assert.ok(calls[0].rk); assert.match(calls[0].body.messages[0].text, /ยังรออยู่นะ: เลขที่ 3\n/);
  await app.tick(); assert.equal(calls.length, 1, 'ห้ามทวงซ้ำ');
});
test('ไม่ push กลางดึก', async () => { await load(); assert.ok(data.outbox.every(o => !o.push_at || (o.push_at.slice(11, 13) >= '06' && o.push_at.slice(11, 13) < '21'))); });
test('โควตาเต็ม: กลับไปรอส่งฟรี', async () => {
  app.clock.skew += 24.1 * 36e5; pushStatus = 429; calls.length = 0; await app.tick(); assert.equal(calls.length, 1); await app.tick(); assert.equal(calls.length, 1); await load(); assert.ok(data.outbox.some(o => /โควตา/.test(o.err || ''))); pushStatus = 200;
  assert.match(await say('ครับ'), /ยังรออยู่นะ/); assert.match(calls[0].url, /reply/);
});
test('ทวงส่วนตัว ส่งเฉพาะคนค้าง', async () => {
  await t1('PATCH', '/api/rooms/' + room, { mode: 'dm' }); const a = (await t1('POST', `/api/rooms/${room}/assignments`, { title: 'งานสอง', due: due(5), max: 5, announce: false })).j.id;
  await t1('POST', `/api/assignments/${a}/grade`, { student: data.students[0].id, status: 'graded', score: 5 }); calls.length = 0; await t1('POST', `/api/assignments/${a}/remind`); await new Promise(r => setTimeout(r, 100)); assert.match(calls[0].url, /multicast/); assert.deepEqual(calls[0].body.to, ['U2']); assert.match(calls[0].body.messages[0].text, /หนูยังไม่ได้ส่งงานนี้นะ/);
});
test('ตรวจ ให้แก้ ส่งใหม่ และดูคะแนน', async () => {
  const s = data.students[0]; assert.equal((await t1('POST', `/api/assignments/${a1}/grade`, { student: s.id, status: 'graded', score: 11 })).s, 400);
  await t1('POST', `/api/assignments/${a1}/grade`, { student: s.id, status: 'redo', feedback: 'แก้ข้อ 2' }); assert.match(await say('งาน'), /ครูให้แก้/); const st = client(); assert.equal((await st('POST', `/api/s/${s.key}/${a1}/text`, { text: 'แก้แล้ว' })).s, 200);
  await t1('POST', `/api/assignments/${a1}/grade`, { student: s.id, status: 'graded', score: 9, feedback: 'ดีมาก' }); assert.equal((await st('POST', `/api/s/${s.key}/${a1}/text`, { text: 'x' })).s, 400); assert.match(await say('คะแนน', 'U1', null), /9\/10\n\s+ดีมาก/);
});
test('อัปโหลดผ่านเว็บ จำกัดขนาด', async () => {
  const k = data.students[2].key, up = b => fetch(`${B}/api/s/${k}/${a1}/file?name=a.html`, { method: 'POST', body: b, headers: { 'content-type': 'text/html' } }).then(r => r.status, () => 'ตัดการเชื่อมต่อ');
  assert.equal(await up('<script>1</script>'), 200); assert.notEqual(await up(Buffer.alloc(26 * 1024 * 1024)), 200); await load(); const f = data.files.find(x => x.name === 'a.html'); const r = await t1('GET', '/file/' + f.id); assert.match(r.h.get('content-disposition'), /^attachment/); assert.equal(r.h.get('content-type'), 'application/octet-stream');
});
test('เช็กชื่อด้วย QR ที่หมุน', async () => {
  const q = (await t1('POST', `/api/rooms/${room}/qr`)).j.id, u = (await t1('GET', '/api/qr/' + q)).j.url.split('/'), s = client(), body = { id: q, tok: u.at(-1) };
  assert.equal((await s('POST', '/api/checkin', body)).s, 400); await s('GET', '/s/' + data.students[0].key); assert.equal((await s('POST', '/api/checkin', body)).j.name, 'ต้นกล้า'); app.clock.skew += 40000; assert.equal((await s('POST', '/api/checkin', body)).s, 400);
  assert.equal((await t1('GET', `/api/rooms/${room}/attendance/${app.today()}`)).j[data.students[0].id], 'p');
});
test('ส่งออกคะแนน กันสูตรแฝง', async () => { const c = (await t1('GET', `/api/rooms/${room}/export.csv`)).j; assert.match(c, /"1","ต้นกล้า"/); assert.match(c, /"'=SUM/); });
test('หมดอายุแล้วแก้ไม่ได้ เจ้าของต่ออายุได้', async () => {
  const o = client(); await o('POST', '/api/login', { email: 'own@x.co', password: 'ownerpass1' }); const id = (await o('GET', '/api/owner')).j.find(x => x.email === 'a@x.co').id; assert.equal((await t1('GET', '/api/owner')).s, 403);
  await o('POST', `/api/owner/${id}/extend`, { days: -100 }); assert.equal((await t1('POST', '/api/rooms', { name: 'y' })).s, 402); assert.equal((await t1('GET', '/api/rooms')).s, 200); await o('POST', `/api/owner/${id}/extend`, { days: 30 }); assert.equal((await t1('POST', '/api/rooms', { name: 'y' })).s, 200);
});
test('ลบห้องแล้วไฟล์หายจริง', async () => { assert.ok(fs.readdirSync(dir + '/files').length); await t1('DELETE', '/api/rooms/' + room); await new Promise(r => setTimeout(r, 200)); assert.equal(fs.readdirSync(dir + '/files').length, 0); assert.equal((await client()('GET', '/api/s/' + data.students[0].key)).s, 404); });
test.after(() => { app.server.close(); app.server.closeAllConnections(); fake.close(); fake.closeAllConnections(); app.db.close(); fs.rmSync(dir, { recursive: true }); });
