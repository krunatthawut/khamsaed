// น้องคำแสด · รูปแบบการจัดโต๊ะ ใช้ทั้งหน้าครู (ภาพตัวอย่าง) และห้องเรียน 3D
// แต่ละที่นั่ง: x z (เมตร) และ ry ทิศที่นักเรียนหันหน้า (Math.PI = หันไปทางกระดาน) โต๊ะวางอยู่หน้าที่นั่งเสมอ
(() => {
  const PI = Math.PI, P = 0.95; // ระยะห่างโต๊ะที่วางชิดกัน
  const grid = (n, cols) => { const out = []; for (let i = 0; i < n; i++) out.push([i % cols, Math.floor(i / cols)]); return out; };
  const along = (n, segs) => { // กระจายที่นั่งไปตามเส้น แต่ละเส้นมี [x1,z1,x2,z2,ry]
    const L = segs.map(s => Math.hypot(s[2] - s[0], s[3] - s[1])), tot = L.reduce((a, b) => a + b, 0), out = []; let left = n;
    segs.forEach((s, i) => { const k = i === segs.length - 1 ? left : Math.max(1, Math.round(n * L[i] / tot)); left -= k; for (let j = 0; j < k; j++) { const t = (j + .5) / k; out.push({ x: s[0] + (s[2] - s[0]) * t, z: s[1] + (s[3] - s[1]) * t, ry: s[4] }); } });
    return out.slice(0, n); };
  const L = {
    rows: { th: 'แถวเดี่ยว', en: 'Rows', why: 'ทุกคนเห็นกระดานชัด เหมาะกับการบรรยาย สอบ และงานเดี่ยว', f: n => { const c = Math.min(8, Math.max(3, Math.ceil(Math.sqrt(n * 1.4)))); return grid(n, c).map(([i, j]) => ({ x: (i - (c - 1) / 2) * 1.6, z: j * 1.75, ry: PI })); } },
    pairs: { th: 'แถวคู่', en: 'Pairs', why: 'จับคู่คิดและช่วยกัน (Think-Pair-Share) ยังหันหน้าเข้ากระดาน', f: n => { const pc = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(n / 2 * 1.4)))); return grid(n, pc * 2).map(([i, j]) => { const p = Math.floor(i / 2), s = i % 2; return { x: (p - (pc - 1) / 2) * 2.7 + (s - .5) * P, z: j * 1.75, ry: PI }; }); } },
    groups4: { th: 'กลุ่ม 4 คน', en: 'Groups of 4', why: 'การเรียนรู้แบบร่วมมือ ทุกคนมีส่วนร่วมและพูดคุยได้ง่าย', f: n => { const g = Math.ceil(n / 4), c = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(g * 1.3)))), out = []; for (let i = 0; i < n; i++) { const k = Math.floor(i / 4), s = i % 4, gx = (k % c - (c - 1) / 2) * 3.6, gz = Math.floor(k / c) * 3.4, front = s < 2; out.push({ x: gx + (s % 2 - .5) * P, z: gz + (front ? -.9 : .9), ry: front ? 0 : PI }); } return out; } },
    groups6: { th: 'กลุ่ม 6 คน', en: 'Groups of 6', why: 'งานโครงงานกลุ่มใหญ่ แบ่งบทบาทได้หลากหลาย', f: n => { const g = Math.ceil(n / 6), c = Math.min(3, Math.max(2, Math.ceil(Math.sqrt(g * 1.3)))), out = []; for (let i = 0; i < n; i++) { const k = Math.floor(i / 6), s = i % 6, gx = (k % c - (c - 1) / 2) * 4.6, gz = Math.floor(k / c) * 3.4, front = s < 3; out.push({ x: gx + (s % 3 - 1) * P, z: gz + (front ? -.9 : .9), ry: front ? 0 : PI }); } return out; } },
    ushape: { th: 'ตัว U', en: 'U-shape', why: 'ทุกคนเห็นหน้ากัน เหมาะกับการอภิปรายทั้งห้อง ครูเดินถึงทุกคน', f: n => { const s = Math.max(3.5, n * P / 3), w = Math.max(4, n * P / 3 + 1); return along(n, [[-w / 2, 0, -w / 2, s, PI / 2], [-w / 2 + .9, s + .6, w / 2 - .9, s + .6, PI], [w / 2, s, w / 2, 0, -PI / 2]]); } },
    horseshoe: { th: 'เกือกม้าสองชั้น', en: 'Double U', why: 'แบบตัว U สำหรับห้องใหญ่ ยังเห็นหน้ากันและเห็นกระดาน', f: n => { const a = Math.ceil(n * .58), b = n - a, U = (k, w, s, z0) => along(k, [[-w / 2, z0, -w / 2, z0 + s, PI / 2], [-w / 2 + .9, z0 + s + .6, w / 2 - .9, z0 + s + .6, PI], [w / 2, z0 + s, w / 2, z0, -PI / 2]]); const wo = Math.max(7, a * P / 3 + 3); return [...U(a, wo, Math.max(4.5, a * P / 3), 0), ...U(b, wo - 3.6, Math.max(2.5, b * P / 3 - .5), .4)]; } },
    square: { th: 'สี่เหลี่ยมประชุม', en: 'Hollow square', why: 'ทุกเสียงเท่ากัน เหมาะกับการประชุมห้องและวงสนทนา', f: n => { const side = Math.max(3, n * P / 4 + .6), h = side / 2; return along(n, [[-h, -h, h, -h, 0], [h + .7, -h + .6, h + .7, h - .6, -PI / 2], [h, h + .2, -h, h + .2, PI], [-h - .7, h - .6, -h - .7, -h + .6, PI / 2]]).map(s => ({ ...s, z: s.z + h + .6 })); } },
    conference: { th: 'โต๊ะประชุมยาว', en: 'Conference', why: 'นั่งรอบโต๊ะเดียวกัน ร่วมกันทำงานชิ้นใหญ่ชิ้นเดียว', f: n => { const t = Math.ceil(n / 12), per = Math.ceil(n / t), out = []; for (let i = 0; i < n; i++) { const tb = Math.floor(i / per), j = i % per, r = Math.ceil(per / 2), side = j % 2, k = Math.floor(j / 2), cx = (tb - (t - 1) / 2) * 4; out.push({ x: cx + (side ? .9 : -.9), z: (k - (r - 1) / 2) * P + r * P / 2 + .5, ry: side ? -PI / 2 : PI / 2 }); } return out; } },
    facing: { th: 'หันหน้าเข้าหากัน', en: 'Debate', why: 'สองฝั่งหันหน้าคุยกัน เหมาะกับการโต้วาทีและแลกเปลี่ยนความคิด', f: n => { const r = Math.ceil(n / 4), out = []; for (let i = 0; i < n; i++) { const side = i % 2, k = Math.floor(i / 2), col = Math.floor(k / r), row = k % r, x = (side ? 1 : -1) * (1.6 + col * 1.6); out.push({ x, z: row * P + .6, ry: side ? -PI / 2 : PI / 2 }); } return out; } },
    chevron: { th: 'ก้างปลา', en: 'Chevron', why: 'เอียงเข้าหาครูและกระดาน เห็นทั้งครูและเพื่อนข้าง ๆ', f: n => { const c = Math.min(6, Math.max(2, Math.ceil(Math.sqrt(n * 1.2) / 2) * 2)); return grid(n, c).map(([i, j]) => { const side = i < c / 2 ? -1 : 1; return { x: (i - (c - 1) / 2) * 1.7 + side * .3, z: j * 1.8, ry: PI - side * .45 }; }); } },
    circle: { th: 'วงกลม', en: 'Circle', why: 'วงสนทนาและการเรียนรู้ทางสังคมอารมณ์ ทุกคนเท่าเทียมกัน', f: n => { const R = Math.max(2.4, n * P / (2 * PI) + .4); return Array.from({ length: n }, (_, i) => { const a = i / n * PI * 2; return { x: Math.sin(a) * R, z: Math.cos(a) * R + R + .8, ry: a + PI }; }); } },
  };
  // คำนวณที่นั่ง โต๊ะ และขนาดห้อง
  const plan = (key, n) => { const l = L[key] || L.groups4, s = l.f(Math.max(1, n)); let x1 = 1e9, x2 = -1e9, z1 = 1e9, z2 = -1e9;
    const desks = s.map(p => { const dx = Math.sin(p.ry) * .55, dz = Math.cos(p.ry) * .55; return { x: p.x + dx, z: p.z + dz, ry: p.ry }; });
    for (const p of [...s, ...desks]) { x1 = Math.min(x1, p.x); x2 = Math.max(x2, p.x); z1 = Math.min(z1, p.z); z2 = Math.max(z2, p.z); }
    const W = Math.max(16, Math.ceil(x2 - x1 + 6)), D = Math.max(12, Math.ceil(z2 - z1 + 8.5)), ox = -(x1 + x2) / 2, oz = -D / 2 + 4.6 - z1;
    const sh = p => ({ ...p, x: p.x + ox, z: p.z + oz });
    return { seats: s.map(sh), desks: desks.map(sh), W: W + (W % 2), D: D + (D % 2) }; };
  window.Layout = { L, plan };
})();
