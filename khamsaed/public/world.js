// น้องคำแสด · ห้องเรียน 3D: เดิน คุย อีโมต และใช้สิ่งของในห้องร่วมกับเพื่อนแบบเรียลไทม์ (three.js + Server-Sent Events)
import * as THREE from '/vendor/three.module.min.js';

const $ = s => document.querySelector(s), T = s => window.I18N?.t(s) ?? s;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const Q = new URLSearchParams(location.search), KEY = Q.get('k'), ROOM = Q.get('room'), TEACH = !KEY && !!ROOM;
const GM = window.Game;
const tname = n => /^(ครู|อาจารย์)/.test(n || '') ? n : T('ครู') + (n || '');
if (!KEY && !ROOM) location.replace('/s');
const base = TEACH ? `/api/rooms/${encodeURIComponent(ROOM)}/w` : `/api/w/${encodeURIComponent(KEY)}`;
const req = async (m, u, b) => { let r; try { r = await fetch(u, { method: m, headers: b ? { 'content-type': 'application/json' } : {}, body: b && JSON.stringify(b) }); } catch { throw Error('ติดต่อระบบไม่ได้ ตรวจอินเทอร์เน็ต'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || 'ระบบขัดข้อง'); return j; };
const post = (p, b) => req('POST', base + p, b);
let tm; const toast = t => { const x = $('#toast'); x.textContent = t; x.hidden = false; clearTimeout(tm); tm = setTimeout(() => x.hidden = true, 3800); };
$('#back').href = TEACH ? `/app#/r/${ROOM}/world` : `/s#/c/${KEY}`;
if (TEACH) { document.body.classList.add('teach'); $('#tbar').hidden = false; $('#tMod').href = `/app#/r/${ROOM}/world`; }
const touch = matchMedia('(pointer:coarse)').matches; if (touch) document.body.classList.add('touch');

// ---------- เสียง (สังเคราะห์ ไม่ต้องโหลดไฟล์) ----------
let AC = null, soundOn = true; try { soundOn = localStorage.getItem('ks_snd') !== '0'; } catch {}
const ac = () => { if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch {} if (AC?.state === 'suspended') AC.resume(); return AC; };
const tone = (f, d = .25, type = 'sine', v = .18, at = 0) => { if (!soundOn) return; const a = ac(); if (!a) return; const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + .02); };
const SFX = { pop: () => { tone(660, .08, 'sine', .12); tone(990, .1, 'sine', .08, .05); }, bell: () => { tone(1318, 1.6, 'sine', .2); tone(2637, 1.1, 'sine', .07); tone(1760, 1.3, 'sine', .05, .01); },
  heart: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .3, 'triangle', .1, i * .07)), star: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, .35, 'sine', .1, i * .06)),
  note: k => tone([262, 294, 330, 349, 392, 440, 494, 523][k] || 262, .9, 'triangle', .2), click: () => tone(1200, .04, 'square', .05), water: () => [400, 300, 500].forEach((f, i) => tone(f, .12, 'sine', .08, i * .08)) };
const setSnd = () => { $('#snd').textContent = soundOn ? '🔊' : '🔇'; $('#snd').setAttribute('aria-pressed', soundOn); };
$('#snd').onclick = () => { soundOn = !soundOn; try { localStorage.setItem('ks_snd', soundOn ? '1' : '0'); } catch {} setSnd(); if (soundOn) SFX.pop(); }; setSnd();
$('#fs').onclick = () => { const d = document; if (d.fullscreenElement) d.exitFullscreen?.(); else d.documentElement.requestFullscreen?.().catch(() => {}); };

// ---------- ฉาก ----------
const cv = $('#c'); let R;
const fail = (t, back = true) => { $('#load').innerHTML = `<div class="lk"><img src="/m/full.webp" alt="" width="110" style="animation:none"><b>${esc(T(t))}</b>${back ? `<a class="btn go" href="${$('#back').href}">${esc(T('กลับไปหน้าห้องเรียน'))}</a>` : ''}</div>`; $('#load').classList.remove('out'); };
try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: !touch || devicePixelRatio < 2, powerPreference: 'high-performance' }); } catch { fail('อุปกรณ์นี้ยังเปิดภาพ 3D ไม่ได้ ลองเปิดด้วย Chrome หรือ Safari รุ่นใหม่'); throw Error('webgl'); }
R.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2)); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
R.shadowMap.enabled = !touch; R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#d7f0ff');
const cam = new THREE.PerspectiveCamera(55, 1, .1, 80);
const hemi = new THREE.HemisphereLight('#ffffff', '#c5dcf0', 1.55); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff4e0', 2.1); sun.position.set(-9, 11, 4); sun.castShadow = !touch; Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 9, bottom: -9, near: 1, far: 30 }); sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0006; scene.add(sun);
const fill = new THREE.AmbientLight('#e6f4ff', .35); scene.add(fill);
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .72, metalness: 0, ...o });
const box = (w, h, d, mat, x = 0, y = 0, z = 0, p = scene) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
const ctex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy?.() > 4 ? 4 : 1; t.userData = { c, g, w, h }; return t; };
const redraw = (t, draw) => { const { g, w, h } = t.userData; g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
const FONT = '"Prompt","IBM Plex Sans Thai",sans-serif';
const wrap = (g, s, max) => { const out = []; let line = ''; for (const ch of Array.from(s)) { if (g.measureText(line + ch).width > max && line) { out.push(line); line = ch; } else line += ch; } if (line) out.push(line); return out; };
const W = 16, D = 12, H = 4, BX = 7.4, BZ = 5.4;
// พื้นไม้
const wood = ctex(1024, 1024, (g, w, h) => { const cols = ['#d9b384', '#d2a977', '#ddb98c', '#cfa472', '#d6ae7f']; for (let y = 0; y < 16; y++) { let x = -((y * 137) % 300); while (x < w) { const l = 220 + ((x * 7 + y * 31) % 180); g.fillStyle = cols[(y * 3 + Math.abs(x)) % 5]; g.fillRect(x, y * 64, l, 64); g.fillStyle = 'rgba(120,80,40,.18)'; g.fillRect(x, y * 64, 2, 64); x += l; } g.fillStyle = 'rgba(120,80,40,.22)'; g.fillRect(0, y * 64, w, 2); }
  g.globalAlpha = .07; for (let i = 0; i < 400; i++) { g.fillStyle = i % 2 ? '#7a4f22' : '#fff'; g.fillRect((i * 97) % w, (i * 53) % h, 60 + (i % 40), 1); } });
wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(3, 2.2);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M('#ffffff', { map: wood, roughness: .55 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.userData.floor = 1; scene.add(floor);
// ผนัง เพดาน บัวเชิงผนัง
const wallM = M('#f5f9fd', { roughness: .9 }), sideM = M('#e7f4ff', { roughness: .9 });
[[0, H / 2, -D / 2, 0, W, wallM], [0, H / 2, D / 2, Math.PI, W, wallM], [-W / 2, H / 2, 0, Math.PI / 2, D, sideM], [W / 2, H / 2, 0, -Math.PI / 2, D, sideM]].forEach(([x, y, z, r, w, m]) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, H), m); p.position.set(x, y, z); p.rotation.y = r; p.receiveShadow = true; scene.add(p); });
const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshBasicMaterial({ color: '#bfe3f7' })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.02; scene.add(ground);
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M('#ffffff')); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);
const baseM = M('#5d6b7d'); box(W, .14, .04, baseM, 0, .07, -D / 2 + .02); box(W, .14, .04, baseM, 0, .07, D / 2 - .02); box(.04, .14, D, baseM, -W / 2 + .02, .07, 0); box(.04, .14, D, baseM, W / 2 - .02, .07, 0);
const lampM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fffbe8', emissiveIntensity: 1.2 });
for (const x of [-4, 0, 4]) for (const z of [-2.5, 2.5]) { const l = new THREE.Mesh(new THREE.BoxGeometry(1.8, .05, .5), lampM); l.position.set(x, H - .03, z); scene.add(l); }
// หน้าต่าง (ผนังซ้าย)
const sky = ctex(512, 380, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5cc9ff'); gr.addColorStop(.7, '#c9efff'); gr.addColorStop(1, '#e8fbff'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, s] of [[90, 80, 1], [330, 120, 1.3], [450, 60, .8]]) { g.beginPath(); g.arc(x, y, 30 * s, 0, 7); g.arc(x + 34 * s, y - 10 * s, 36 * s, 0, 7); g.arc(x + 70 * s, y, 28 * s, 0, 7); g.fill(); }
  g.fillStyle = '#4ade80'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(i * 64, h - 10, 52 + (i % 3) * 14, 0, 7); g.fill(); } g.fillStyle = '#22c55e'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(i * 64 + 30, h + 10, 44, 0, 7); g.fill(); } });
const frameM = M('#ffffff', { roughness: .4 });
for (const z of [-3.4, 0, 3.4]) { const gl = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.7), new THREE.MeshBasicMaterial({ map: sky })); gl.position.set(-W / 2 + .02, 2.25, z); gl.rotation.y = Math.PI / 2; scene.add(gl);
  box(.1, .1, 2.5, frameM, -W / 2 + .05, 1.35, z); box(.1, .1, 2.5, frameM, -W / 2 + .05, 3.15, z); box(.1, 1.9, .1, frameM, -W / 2 + .05, 2.25, z - 1.2); box(.1, 1.9, .1, frameM, -W / 2 + .05, 2.25, z + 1.2); box(.08, 1.8, .06, frameM, -W / 2 + .05, 2.25, z); box(.22, .06, 2.5, frameM, -W / 2 + .1, 1.3, z); }
// กระดาน (หน้าห้อง)
let CFG = {}, MOODS = [], ME = null, myId = null, plantInfo = { stage: 0, n: 0 };
const boardT = ctex(1280, 512, () => {});
const drawBoard = () => redraw(boardT, (g, w, h) => { g.fillStyle = '#fbfdff'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(14,165,233,.08)'; g.lineWidth = 2; for (let y = 60; y < h; y += 60) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.fillStyle = '#0369a1'; g.font = `700 64px ${FONT}`; g.fillText(CFG.subject || CFG.name || T('ห้องเรียน 3D'), 56, 100); g.fillStyle = '#566a85'; g.font = `500 32px ${FONT}`; g.fillText([CFG.subject ? CFG.name : '', CFG.teacher ? tname(CFG.teacher) : ''].filter(Boolean).join(' · '), 58, 150);
  g.fillStyle = '#e0202e'; g.font = `600 34px ${FONT}`; g.fillText(T('งานถัดไป'), 58, 232); g.fillStyle = '#0b2545'; g.font = `600 44px ${FONT}`;
  if (CFG.next) { g.fillText(wrap(g, CFG.next.title, 1100)[0], 58, 290); g.fillStyle = '#566a85'; g.font = `500 30px ${FONT}`; g.fillText(T('ครบกำหนด') + ' ' + new Date(CFG.next.due + '+07:00').toLocaleString(window.LANG === 'en' ? 'en-GB' : 'th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }), 58, 336); } else { g.fillText(T('ยังไม่มีงานค้าง เย้!'), 58, 290); }
  const go = CFG.goal; if (go && !go.over) { g.fillStyle = '#16a34a'; g.font = `600 30px ${FONT}`; g.fillText('🎯 ' + wrap(g, go.title, 900)[0], 58, 410); rr(g, 58, 432, 760, 30, 15); g.fillStyle = '#e6eef6'; g.fill(); rr(g, 58, 432, Math.max(30, 760 * go.n / go.target), 30, 15); g.fillStyle = go.done ? '#16a34a' : '#0ea5e9'; g.fill(); g.fillStyle = '#0b2545'; g.font = `600 26px ${FONT}`; g.fillText(`${go.n}/${go.target}${go.done ? ' ✓' : ''}`, 840, 456); }
  g.font = `600 30px ${FONT}`; g.fillStyle = '#b45309'; if (CFG.star) g.fillText('🌟 ' + T('ดาวประจำสัปดาห์') + ': ' + CFG.star.name, 860, 232); });
box(6.6, 2.6, .08, M('#c3ced9', { metalness: .6, roughness: .3 }), 0, 2.1, -D / 2 + .05);
const board = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 2.35), new THREE.MeshStandardMaterial({ map: boardT, roughness: .35 })); board.position.set(0, 2.1, -D / 2 + .1); scene.add(board);
box(6.4, .07, .2, M('#c3ced9', { metalness: .6, roughness: .3 }), 0, .8, -D / 2 + .16);
// นาฬิกา
const clockT = ctex(256, 256, () => {}); const drawClock = () => redraw(clockT, (g) => { const d = new Date(Date.now() + 7 * 36e5), hh = d.getUTCHours() % 12, mm = d.getUTCMinutes(); g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.lineWidth = 12; g.strokeStyle = '#e0202e'; g.stroke();
  g.fillStyle = '#0b2545'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillRect(128 + Math.sin(a) * 96 - 4, 128 - Math.cos(a) * 96 - 4, 8, 8); } g.lineCap = 'round'; g.strokeStyle = '#0b2545';
  const hand = (a, l, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l); g.stroke(); }; hand((hh + mm / 60) / 12 * Math.PI * 2, 56, 10); hand(mm / 60 * Math.PI * 2, 86, 7); });
const clock = new THREE.Mesh(new THREE.CircleGeometry(.36, 40), new THREE.MeshBasicMaterial({ map: clockT, transparent: true })); clock.position.set(0, 3.65, -D / 2 + .03); scene.add(clock);
// โต๊ะครู ลูกโลก กริ่ง
const woodM = M('#c89463', { roughness: .5 }), woodD = M('#9c6b3f', { roughness: .55 }), metal = M('#cbd5e1', { metalness: .7, roughness: .3 });
const colliders = []; const solid = (x, z, w, d) => colliders.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2 });
box(2.6, .1, 1.05, woodM, 0, .88, -4.2); box(2.5, .8, .06, woodD, 0, .45, -3.72); box(.06, .82, 1, woodD, -1.25, .43, -4.2); box(.06, .82, 1, woodD, 1.25, .43, -4.2); solid(0, -4.2, 2.7, 1.15);
const globe = new THREE.Group(); globe.position.set(-.8, .93, -4.2); scene.add(globe); box(.06, .2, .06, metal, 0, .1, 0, globe);
const globeT = ctex(512, 256, (g, w, h) => { g.fillStyle = '#38bdf8'; g.fillRect(0, 0, w, h); g.fillStyle = '#4ade80'; for (const [x, y, rx, ry] of [[90, 90, 60, 40], [130, 170, 30, 50], [260, 80, 50, 30], [290, 150, 40, 60], [400, 100, 70, 45], [430, 190, 30, 20]]) { g.beginPath(); g.ellipse(x, y, rx, ry, .4, 0, 7); g.fill(); } });
const ball3 = new THREE.Mesh(new THREE.SphereGeometry(.2, 32, 16), M('#ffffff', { map: globeT, roughness: .4 })); ball3.position.y = .38; ball3.rotation.z = .4; ball3.castShadow = true; globe.add(ball3);
const bell = new THREE.Mesh(new THREE.SphereGeometry(.11, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#facc15', { metalness: .8, roughness: .25 })); bell.position.set(.8, .93, -4.2); bell.castShadow = true; scene.add(bell);
// โต๊ะนักเรียน 12 ตัว
const seats = []; const deskTop = M('#e8c99a', { roughness: .45 }), chairM = M('#0ea5e9', { roughness: .5 }), chairR = M('#e0202e', { roughness: .5 });
[-4.5, -1.5, 1.5, 4.5].forEach((x, i) => [-1.4, .8, 3].forEach((z, j) => { box(1.15, .06, .62, deskTop, x, .76, z); for (const [dx, dz] of [[-.5, -.25], [.5, -.25], [-.5, .25], [.5, .25]]) box(.05, .74, .05, metal, x + dx, .37, z + dz);
  const cm = (i + j) % 2 ? chairR : chairM; box(.46, .05, .44, cm, x, .46, z + .6); box(.46, .46, .05, cm, x, .72, z + .82); for (const [dx, dz] of [[-.2, .42], [.2, .42], [-.2, .78], [.2, .78]]) box(.04, .44, .04, metal, x + dx, .22, z + dz);
  solid(x, z, 1.2, .7); seats.push({ x, z: z + .55 }); }));
// ชั้นหนังสือ เปียโน ต้นไม้ พรม ประตู บอร์ด
const shelf = new THREE.Group(); shelf.position.set(-3.6, 0, D / 2 - .3); scene.add(shelf); box(2.4, 2, .45, M('#b07d4f'), 0, 1, 0, shelf).material = M('#b07d4f');
for (const y of [.35, .95, 1.55]) { box(2.25, .05, .42, M('#e9d5b7'), 0, y - .2, .02, shelf); let x = -1.05; while (x < 1.0) { const w = .07 + ((x * 100) % 7 + 7) % 7 * .012, h = .32 + ((x * 37) % 5 + 5) % 5 * .03; box(w, h, .3, M(['#e0202e', '#0ea5e9', '#facc15', '#16a34a', '#7c3aed', '#f97316', '#f1f5f9'][Math.floor((x + 2) * 13) % 7]), x + w / 2, y - .17 + h / 2, -.03, shelf); x += w + .015; } }
solid(-3.6, D / 2 - .3, 2.5, .6);
const piano = new THREE.Group(); piano.position.set(3.6, 0, D / 2 - .45); scene.add(piano); const pk = M('#111827', { roughness: .2, metalness: .3 });
box(1.7, 1.05, .55, pk, 0, .55, 0, piano); box(1.6, .06, .28, M('#f8fafc', { roughness: .3 }), 0, .8, -.38, piano); for (let i = 0; i < 10; i++) if (i % 7 !== 2 && i % 7 !== 6) box(.07, .05, .16, pk, -.72 + i * .16 + .08, .84, -.44, piano); box(1.7, .5, .05, pk, 0, 1.3, .2, piano); solid(3.6, D / 2 - .45, 1.8, .9);
const plant = new THREE.Group(); plant.position.set(-6.9, 0, 4.9); scene.add(plant); const pot = new THREE.Mesh(new THREE.CylinderGeometry(.42, .32, .6, 24), M('#c2410c', { roughness: .6 })); pot.position.y = .3; pot.castShadow = true; plant.add(pot);
const soil = new THREE.Mesh(new THREE.CircleGeometry(.4, 24), M('#5b3a1e')); soil.rotation.x = -Math.PI / 2; soil.position.y = .59; plant.add(soil); const leaves = new THREE.Group(); leaves.position.y = .6; plant.add(leaves); solid(-6.9, 4.9, .95, .95);
const leafM = M('#22c55e', { roughness: .5 }), leafD = M('#15803d', { roughness: .5 }), flowerM = M('#f43f5e', { roughness: .4 }), stemM = M('#65a30d');
const growPlant = st => { leaves.clear(); const s = .35 + st * .2, hgt = .3 + st * .32; const stem = new THREE.Mesh(new THREE.CylinderGeometry(.03 + st * .01, .05 + st * .012, hgt, 8), stemM); stem.position.y = hgt / 2; stem.castShadow = true; leaves.add(stem);
  const n = 3 + st * 3; for (let i = 0; i < n; i++) { const a = i * 2.4, r = .12 + (i / n) * .25 * s * 2, y = hgt * (.35 + .65 * i / n); const l = new THREE.Mesh(new THREE.SphereGeometry(.12 + st * .025, 10, 8), i % 2 ? leafM : leafD); l.scale.set(1.3, .55, .8); l.position.set(Math.cos(a) * r, y, Math.sin(a) * r); l.rotation.y = -a; l.castShadow = true; leaves.add(l); }
  if (st >= 3) for (let i = 0; i < st * 2; i++) { const a = i * 1.9 + .5, f = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), flowerM); f.position.set(Math.cos(a) * .3 * s, hgt * (.7 + (i % 3) * .1), Math.sin(a) * .3 * s); leaves.add(f); } };
growPlant(0);
const rug = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), M('#ffffff', { map: ctex(512, 512, (g) => { for (let i = 7; i > 0; i--) { g.fillStyle = ['#fde68a', '#bae6fd', '#fecaca', '#bbf7d0', '#fde68a', '#bae6fd', '#fecaca'][i - 1]; g.beginPath(); g.arc(256, 256, i * 36, 0, 7); g.fill(); } }) })); rug.rotation.x = -Math.PI / 2; rug.position.set(-5.4, .012, 2.6); rug.receiveShadow = true; scene.add(rug);
const door = new THREE.Group(); door.position.set(W / 2 - .04, 0, 4.4); scene.add(door); box(.06, 2.3, 1.15, M('#a16207', { roughness: .45 }), 0, 1.15, 0, door); box(.12, .06, .06, M('#cbd5e1', { metalness: .7, roughness: .3 }), -.06, 1.1, -.42, door);
const exitT = ctex(256, 96, (g, w, h) => { g.fillStyle = '#16a34a'; rr(g, 0, 0, w, h, 18); g.fill(); g.fillStyle = '#fff'; g.font = `700 46px ${FONT}`; g.textAlign = 'center'; g.fillText(T('ทางออก'), w / 2, 64); });
const exitS = new THREE.Mesh(new THREE.PlaneGeometry(.7, .26), new THREE.MeshBasicMaterial({ map: exitT })); exitS.position.set(W / 2 - .03, 2.6, 4.4); exitS.rotation.y = -Math.PI / 2; scene.add(exitS);
const moodT = ctex(900, 620, () => {}); const drawMoodBoard = () => redraw(moodT, (g, w, h) => { g.fillStyle = '#d4a373'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < 300; i++) g.fillRect((i * 131) % w, (i * 71) % h, 4, 4);
  g.fillStyle = '#fff'; rr(g, 30, 24, w - 60, 78, 20); g.fill(); g.fillStyle = '#0b2545'; g.font = `700 44px ${FONT}`; g.fillText(T('ความรู้สึกวันนี้'), 56, 78);
  const list = MOODS.filter(m => m.mood); if (!list.length) { g.fillStyle = '#fff'; g.font = `500 34px ${FONT}`; g.fillText(T('ยังไม่มีใครแชร์ความรู้สึก'), 56, 200); }
  list.slice(0, 15).forEach((m, i) => { const x = 40 + (i % 3) * 280, y = 130 + Math.floor(i / 3) * 96; g.fillStyle = ['#fff7c2', '#e0f2fe', '#fee2e2', '#dcfce7'][i % 4]; g.save(); g.translate(x + 125, y + 40); g.rotate(((i * 37) % 7 - 3) * .012); rr(g, -125, -40, 250, 80, 10); g.fill(); g.fillStyle = '#0b2545'; g.font = `500 40px sans-serif`; g.fillText(GM.MOOD[m.mood][0], -110, 14); g.font = `600 28px ${FONT}`; g.fillText(`${m.no}. ${m.name}`.slice(0, 14), -56, 12); g.restore(); }); });
box(.06, 1.75, 2.5, M('#8b5e34'), W / 2 - .04, 1.9, 0); const moodB = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.6), new THREE.MeshStandardMaterial({ map: moodT, roughness: .8 })); moodB.position.set(W / 2 - .08, 1.9, 0); moodB.rotation.y = -Math.PI / 2; scene.add(moodB);
const headImg = new Image(); headImg.src = '/m/head.webp'; const fullImg = new Image(); fullImg.src = '/m/full.webp';
const starT = ctex(512, 620, () => {}); const drawStar = () => redraw(starT, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fffbeb'); gr.addColorStop(1, '#fde68a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.textAlign = 'center';
  g.fillStyle = '#b45309'; g.font = `700 40px ${FONT}`; g.fillText('🌟 ' + T('ดาวประจำสัปดาห์'), w / 2, 70); const s = CFG.star;
  if (s) { if (petCanvas(s.pet)) g.drawImage(petCanvas(s.pet), w / 2 - 140, 100, 280, 250); g.fillStyle = '#0b2545'; g.font = `700 52px ${FONT}`; g.fillText(`${s.no}. ${s.name}`, w / 2, 420); g.font = `500 30px ${FONT}`; g.fillStyle = '#7c2d12'; wrap(g, s.note || '', 440).slice(0, 4).forEach((l, i) => g.fillText(l, w / 2, 480 + i * 40)); }
  else { g.fillStyle = '#92400e'; g.font = `500 32px ${FONT}`; g.fillText(T('ครูยังไม่ได้เลือก'), w / 2, 320); } });
box(.06, 1.62, 1.36, M('#d4a017', { metalness: .7, roughness: .25 }), W / 2 - .04, 2.05, -3.2); const starB = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.45), new THREE.MeshStandardMaterial({ map: starT, roughness: .5 })); starB.position.set(W / 2 - .08, 2.05, -3.2); starB.rotation.y = -Math.PI / 2; scene.add(starB);
const sw = box(.04, .26, .18, M('#f8fafc'), W / 2 - .03, 1.35, 2.2); box(.03, .1, .05, M('#0ea5e9'), W / 2 - .06, 1.37, 2.2);
const fade = [shelf, piano, door, plant];
// ลูกบอล
const ballT = ctex(256, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#e0202e' : '#0ea5e9'; g.beginPath(); g.arc(i * 34 + 16, (i % 2) * 60 + 34, 16, 0, 7); g.fill(); } });
const ball = new THREE.Mesh(new THREE.SphereGeometry(.22, 24, 16), M('#ffffff', { map: ballT, roughness: .45 })); ball.castShadow = true; ball.position.set(2.2, .22, 4.4); scene.add(ball); const bv = new THREE.Vector3();

// ---------- ตัวละคร ----------
const petCache = new Map();
const petCanvas = code => { if (!headImg.complete || !headImg.naturalWidth) return null; const key = code || 'c1'; if (petCache.has(key)) return petCache.get(key).c;
  const c = document.createElement('canvas'); c.width = 262; c.height = 233; const g = c.getContext('2d'), ch = code === 'teacher' ? GM.byCode('c12') : GM.byCode(code); if (ch.f && 'filter' in g) g.filter = ch.f; g.drawImage(headImg, 0, 0, 262, 233); g.filter = 'none';
  const e = { c, ok: !ch.acc }; petCache.set(key, e);
  if (ch.acc) { const svg = (GM.head(ch.code, 10).match(/<svg class="kc-acc"[\s\S]*?<\/svg>/) || [''])[0].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/ class="kc-acc"| aria-hidden="true"/g, ''); const im = new Image(); im.onload = () => { g.drawImage(im, 0, 0, 262, 233); e.ok = true; petTex.get(key) && (petTex.get(key).needsUpdate = true); }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }
  return c; };
const petTex = new Map(); const petTexture = code => { const k = code || 'c1'; if (petTex.has(k)) return petTex.get(k); const c = petCanvas(code); if (!c) return null; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; petTex.set(k, t); return t; };
const sprite = (tex, h) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); const a = tex.image.width / tex.image.height; s.scale.set(h * a, h, 1); return s; };
const tagTex = p => ctex(512, 120, (g, w, h) => { g.font = `600 46px ${FONT}`; const txt = p.teacher ? tname(p.name) : `${p.no}. ${p.name}`, lv = p.teacher ? '' : `Lv.${p.lv || 1}`; g.font = `600 46px ${FONT}`; const tw = Math.min(400, g.measureText(txt).width), lw = lv ? 96 : 0, bw = tw + lw + 56, x = (w - bw) / 2;
  rr(g, x, 14, bw, 84, 42); g.fillStyle = p.teacher ? 'rgba(254,243,199,.96)' : p.id === myId ? 'rgba(224,242,254,.96)' : 'rgba(255,255,255,.92)'; g.fill(); g.lineWidth = 5; g.strokeStyle = p.teacher ? '#f59e0b' : p.id === myId ? '#0ea5e9' : '#cbd5e1'; g.stroke();
  g.fillStyle = '#0b2545'; g.fillText(txt, x + 28, 72, 400); if (lv) { rr(g, x + 28 + tw + 12, 34, 84, 44, 22); g.fillStyle = '#fde68a'; g.fill(); g.fillStyle = '#7c2d12'; g.font = `700 28px ${FONT}`; g.fillText(lv, x + 28 + tw + 22, 66); } });
const emojiTex = (e, size = 128) => ctex(size, size, (g, w, h) => { g.font = `${Math.round(size * .78)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, w / 2, h / 2 + 6); });
const bubbleTex = (text, teacher) => { const c = document.createElement('canvas').getContext('2d'); c.font = `500 40px ${FONT}`; const lines = wrap(c, text, 560).slice(0, 3), w = Math.min(640, Math.max(...lines.map(l => c.measureText(l).width)) + 60), h = lines.length * 52 + 56;
  return ctex(w, h + 24, (g) => { rr(g, 4, 4, w - 8, h - 8, 30); g.fillStyle = teacher ? '#fffbeb' : '#ffffff'; g.fill(); g.lineWidth = 5; g.strokeStyle = teacher ? '#f59e0b' : '#7dd3fc'; g.stroke(); g.beginPath(); g.moveTo(w / 2 - 18, h - 6); g.lineTo(w / 2, h + 20); g.lineTo(w / 2 + 18, h - 6); g.fillStyle = teacher ? '#fffbeb' : '#fff'; g.fill(); g.fillStyle = '#0b2545'; g.font = `500 40px ${FONT}`; lines.forEach((l, i) => g.fillText(l, 30, 66 + i * 52)); }); };
const SKIN = ['#f9d7bd', '#f0c6a2', '#e0ae84', '#c98d5f'], HAIR = ['#1f1a17', '#2b1f19', '#3b2a20', '#111827'], ACC = ['#e0202e', '#0ea5e9', '#f59e0b', '#16a34a', '#7c3aed', '#db2777'];
const geo = { torso: new THREE.CapsuleGeometry(.25, .3, 6, 14), limb: new THREE.CapsuleGeometry(.075, .32, 4, 8), leg: new THREE.CapsuleGeometry(.09, .3, 4, 8), head: new THREE.SphereGeometry(.31, 28, 20), hair: new THREE.SphereGeometry(.33, 28, 16, 0, Math.PI * 2, 0, Math.PI * .55), eye: new THREE.SphereGeometry(.045, 12, 8), cheek: new THREE.CircleGeometry(.045, 16), mouth: new THREE.TorusGeometry(.05, .014, 6, 14, Math.PI), shoe: new THREE.BoxGeometry(.14, .08, .22), tie: new THREE.BoxGeometry(.08, .2, .03), hit: new THREE.BoxGeometry(.8, 1.9, .8) };
const blobT = ctex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(11,37,69,.35)'); gr.addColorStop(1, 'rgba(11,37,69,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
const people = new Map(), hits = [];
const makeAv = p => { const s = p.teacher ? 3 : (p.no || 1) * 7 + 3, g = new THREE.Group(), body = new THREE.Group(); g.add(body); const sc = p.teacher ? 1.12 : 1; body.scale.setScalar(sc);
  const shirt = M(p.teacher ? '#1e3a8a' : '#ffffff', { roughness: .6 }), pants = M(p.teacher ? '#334155' : '#1f2a44'), skin = M(SKIN[s % 4], { roughness: .55 }), hair = M(HAIR[s % 4], { roughness: .5 }), acc = M(p.teacher ? '#f59e0b' : ACC[s % 6]);
  const torso = new THREE.Mesh(geo.torso, shirt); torso.position.y = .82; torso.castShadow = true; body.add(torso); const tie = new THREE.Mesh(geo.tie, acc); tie.position.set(0, .95, .245); body.add(tie);
  const mk = (gm, mat, x, y, pivotY, ox = 0) => { const pv = new THREE.Group(); pv.position.set(x, pivotY, 0); const m = new THREE.Mesh(gm, mat); m.position.set(ox, y - pivotY, 0); m.castShadow = true; pv.add(m); body.add(pv); return pv; };
  const legL = mk(geo.leg, pants, -.11, .3, .56), legR = mk(geo.leg, pants, .11, .3, .56); for (const l of [legL, legR]) { const sh = new THREE.Mesh(geo.shoe, M('#0f172a')); sh.position.set(0, -.5, .04); l.add(sh); }
  const armL = mk(geo.limb, shirt, -.33, .82, 1.02), armR = mk(geo.limb, shirt, .33, .82, 1.02); for (const a of [armL, armR]) { const h = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), skin); h.position.y = -.42; a.add(h); }
  const head = new THREE.Group(); head.position.y = 1.4; body.add(head); const hm = new THREE.Mesh(geo.head, skin); hm.castShadow = true; head.add(hm);
  const hr = new THREE.Mesh(geo.hair, hair); hr.rotation.x = -.35; hr.position.set(0, .03, -.02); head.add(hr); if (s % 3 === 1) { const bun = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), hair); bun.position.set(0, .2, -.26); head.add(bun); }
  if (s % 3 === 2) for (const x of [-.27, .27]) { const t = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), hair); t.position.set(x, -.05, -.12); head.add(t); }
  for (const x of [-.1, .1]) { const e = new THREE.Mesh(geo.eye, M('#111827', { roughness: .2 })); e.position.set(x, .02, .28); head.add(e); const hl = new THREE.Mesh(new THREE.SphereGeometry(.013, 6, 6), new THREE.MeshBasicMaterial({ color: '#fff' })); hl.position.set(x + .015, .04, .32); head.add(hl); const ck = new THREE.Mesh(geo.cheek, new THREE.MeshBasicMaterial({ color: '#fda4af', transparent: true, opacity: .7 })); ck.position.set(x * 1.7, -.07, .265); head.add(ck); }
  const mouth = new THREE.Mesh(geo.mouth, M('#9f1239')); mouth.rotation.z = Math.PI; mouth.position.set(0, -.09, .29); head.add(mouth);
  if (p.teacher) { const gl = new THREE.Mesh(new THREE.TorusGeometry(.07, .012, 6, 16), M('#0f172a')); for (const x of [-.1, .1]) { const q = gl.clone(); q.position.set(x, .02, .3); head.add(q); } }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = .01; g.add(blob);
  const tag = sprite(tagTex(p), .3); tag.position.y = 2.05 * sc; g.add(tag);
  let pet = null; const pt = petTexture(p.teacher ? 'teacher' : p.pet); if (pt && (p.pet || p.teacher)) { pet = sprite(pt, .42); pet.position.set(.6, 1.5, 0); g.add(pet); }
  const hb = new THREE.Mesh(geo.hit, new THREE.MeshBasicMaterial({ visible: false })); hb.position.y = .95; hb.userData.pid = p.id; g.add(hb); hits.push(hb);
  g.position.set(p.x, 0, p.z); g.rotation.y = p.ry || 0; scene.add(g);
  return { p, g, body, legs: [legL, legR], arms: [armL, armR], head, tag, pet, hb, tgt: new THREE.Vector3(p.x, 0, p.z), ry: p.ry || 0, a: p.a || 'idle', ph: Math.random() * 6, emo: null, emT: 0, bub: null, bubT: 0, mood: null, fx: [] }; };
const setMood = (av, m) => { if (av.mood) { av.g.remove(av.mood); av.mood = null; } if (!m) return; av.mood = sprite(emojiTex(GM.MOOD[m][0]), .34); av.mood.position.y = 2.42 * (av.p.teacher ? 1.12 : 1); av.g.add(av.mood); };
const addP = p => { if (people.has(p.id)) return people.get(p.id); const av = makeAv(p); people.set(p.id, av); const m = MOODS.find(x => x.id === p.id); if (m) setMood(av, m.mood); return av; };
const delP = id => { const av = people.get(id); if (!av) return; scene.remove(av.g); hits.splice(hits.indexOf(av.hb), 1); people.delete(id); };
const online = () => { $('#online').textContent = T('ออนไลน์') + ' ' + people.size; };
const bubble = (id, text, teacher) => { const av = people.get(id); if (!av) return; if (av.bub) av.g.remove(av.bub); av.bub = sprite(bubbleTex(text, teacher), .5); av.bub.position.y = 2.62 * (av.p.teacher ? 1.12 : 1) + (av.mood ? .3 : 0); av.g.add(av.bub); av.bubT = 6; };
const emote = (id, e) => { const av = people.get(id); if (!av) return; if (av.emo) av.g.remove(av.emo); av.emo = sprite(emojiTex(GM.EMO[e]?.[0] || '✨'), .6); av.emo.position.y = 2.9; av.g.add(av.emo); av.emK = e; av.emT = 2.6; if (e === 'heart') hearts(av.g.position, av.g.position); };
// อนุภาค: หัวใจและประกายดาว
const parts = [];
const burst = (pos, e, n = 10) => { const tx = emojiTex(e, 64); for (let i = 0; i < n; i++) { const s = sprite(tx, .28); s.position.set(pos.x, 1.4, pos.z); scene.add(s); parts.push({ s, v: new THREE.Vector3((Math.random() - .5) * 2.4, 2 + Math.random() * 1.6, (Math.random() - .5) * 2.4), t: 1.4 }); } };
const hearts = (from, to) => { const tx = emojiTex('💖', 64); for (let i = 0; i < 7; i++) { const s = sprite(tx, .3); s.position.set(from.x, 1.5, from.z); scene.add(s); parts.push({ s, from: from.clone(), to: to.clone(), t: 1.4 + i * .08, T: 1.4 + i * .08, arc: 1 + Math.random() }); } };

// ---------- การควบคุม ----------
const keys = new Set(); let camYaw = 0, camH = 3.0, camD = innerWidth < innerHeight ? 5.4 : 6.4, joy = { x: 0, y: 0 }, walkTo = null, pendingAct = null, sitting = false;
const typing = () => document.activeElement?.matches('input,textarea');
addEventListener('keydown', e => { if (typing()) { if (e.key === 'Escape') document.activeElement.blur(); return; } const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { keys.add(k); walkTo = null; if (k.startsWith('arrow')) e.preventDefault(); }
  if (k === 'e' || k === ' ') { if (near) { e.preventDefault(); doAct(near); } } if (k === 'enter') { e.preventDefault(); openChat(true); $('#ci').focus(); } if (k === 'escape') { closePanels(); } });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
// จอยสติ๊ก
{ const j = $('#joy'), k = j.firstElementChild; let id = null, cx = 0, cy = 0; const end = () => { id = null; joy = { x: 0, y: 0 }; k.style.transform = ''; };
  j.addEventListener('pointerdown', e => { id = e.pointerId; j.setPointerCapture(id); const r = j.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; walkTo = null; move(e); }); const move = e => { if (e.pointerId !== id) return; let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy), mx = 48; if (l > mx) { dx *= mx / l; dy *= mx / l; } k.style.transform = `translate(${dx}px,${dy}px)`; joy = { x: dx / mx, y: -dy / mx }; };
  j.addEventListener('pointermove', move); j.addEventListener('pointerup', end); j.addEventListener('pointercancel', end); }
// ลากเพื่อหมุนกล้อง แตะเพื่อเดินหรือใช้สิ่งของ บีบหรือหมุนล้อเพื่อซูม
const ptrs = new Map(); let pinch = 0, downAt = 0, downXY = null;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 1) { downAt = performance.now(); downXY = { x: e.clientX, y: e.clientY }; } if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } ac(); });
cv.addEventListener('pointermove', e => { const o = ptrs.get(e.pointerId); if (!o) return; const dx = e.clientX - o.x, dy = e.clientY - o.y; o.x = e.clientX; o.y = e.clientY;
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); camD = Math.max(3, Math.min(10, camD * pinch / d)); pinch = d; return; }
  if (downXY && Math.hypot(e.clientX - downXY.x, e.clientY - downXY.y) > 6) { camYaw -= dx * .006; camH = Math.max(1.6, Math.min(7.5, camH + dy * .012)); } });
const up = e => { const was = ptrs.has(e.pointerId); ptrs.delete(e.pointerId); if (!was || ptrs.size) return; if (downXY && Math.hypot(e.clientX - downXY.x, e.clientY - downXY.y) < 7 && performance.now() - downAt < 450) tap(e.clientX, e.clientY); downXY = null; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); downXY = null; });
cv.addEventListener('wheel', e => { e.preventDefault(); camD = Math.max(3, Math.min(10, camD + e.deltaY * .004)); }, { passive: false });
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const tap = (x, y) => { ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam);
  const h = ray.intersectObjects([...hits, ...acts.filter(a => a.mesh).map(a => a.mesh), floor], true)[0]; if (!h) return; let o = h.object; while (o && !o.userData.pid && !o.userData.act && !o.userData.floor) o = o.parent; if (!o) return;
  if (o.userData.pid) return personCard(o.userData.pid);
  if (o.userData.act) { const a = o.userData.act; if (dist2(a) < a.r * a.r) return doAct(a); walkTo = new THREE.Vector3(a.x, 0, a.z); pendingAct = a; return; }
  walkTo = h.point.clone(); walkTo.y = 0; pendingAct = null; marker(walkTo); };
const mk = new THREE.Mesh(new THREE.RingGeometry(.18, .26, 32), new THREE.MeshBasicMaterial({ color: '#0ea5e9', transparent: true, opacity: .9, depthWrite: false })); mk.rotation.x = -Math.PI / 2; mk.visible = false; scene.add(mk); let mkT = 0;
const marker = p => { mk.position.set(p.x, .02, p.z); mk.visible = true; mkT = .8; };
const collide = (p, r = .3) => { p.x = Math.max(-BX, Math.min(BX, p.x)); p.z = Math.max(-BZ, Math.min(BZ, p.z));
  for (const c of colliders) { const cx = Math.max(c.x1, Math.min(p.x, c.x2)), cz = Math.max(c.z1, Math.min(p.z, c.z2)), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d < r) { if (d > 1e-4) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; } else { const o = [p.x - c.x1, c.x2 - p.x, p.z - c.z1, c.z2 - p.z], i = o.indexOf(Math.min(...o)); if (i === 0) p.x = c.x1 - r; else if (i === 1) p.x = c.x2 + r; else if (i === 2) p.z = c.z1 - r; else p.z = c.z2 + r; } } } return p; };

// ---------- สิ่งของที่ใช้ได้ ----------
const acts = []; const act = (o) => { acts.push(o); if (o.mesh) o.mesh.userData.act = o; return o; };
const dist2 = a => { const m = people.get(myId); return m ? (m.g.position.x - a.x) ** 2 + (m.g.position.z - a.z) ** 2 : 1e9; };
act({ k: 'board', x: 0, z: -3.2, r: 2.2, mesh: board, label: 'ดูกระดาน' });
act({ k: 'mood', x: 6.6, z: 0, r: 2, mesh: moodB, label: 'บอร์ดความรู้สึก' });
act({ k: 'star', x: 6.6, z: -3.2, r: 2, mesh: starB, label: 'ดาวประจำสัปดาห์' });
act({ k: 'plant', x: -6.1, z: 4.1, r: 1.6, mesh: plant, label: 'รดน้ำต้นไม้' });
act({ k: 'shelf', x: -3.6, z: 4.8, r: 1.7, mesh: shelf, label: 'ชั้นหนังสือ' });
act({ k: 'piano', x: 3.6, z: 4.6, r: 1.7, mesh: piano, label: 'เล่นเปียโน' });
act({ k: 'bell', x: .8, z: -3.3, r: 1.3, mesh: bell, label: 'กดกริ่ง' });
act({ k: 'globe', x: -.8, z: -3.3, r: 1.3, mesh: globe, label: 'หมุนลูกโลก' });
if (!TEACH) act({ k: 'help', x: 0, z: -3.3, r: 1.1, label: 'ขอความช่วยเหลือจากครู' });
act({ k: 'lights', x: 7, z: 2.2, r: 1.3, mesh: sw, label: 'เปิดปิดไฟ' });
act({ k: 'door', x: 7.1, z: 4.4, r: .95, mesh: door, label: 'ออกจากห้อง' });
act({ k: 'ball', x: 0, z: 0, r: 1.2, mesh: ball, label: 'เตะบอล', dyn: () => ball.position });
seats.forEach((s, i) => act({ k: 'sit', i, x: s.x, z: s.z + .25, r: .85, label: 'นั่งที่โต๊ะ', seat: s }));
let near = null, lightsOn = true;
const setLights = on => { lightsOn = on; hemi.intensity = on ? 1.55 : .45; sun.intensity = on ? 2.1 : .7; lampM.emissiveIntensity = on ? 1.2 : .05; scene.background.set(on ? '#d7f0ff' : '#9fb7cc'); };
const nearest = () => { let best = null, bd = 1e9; for (const a of acts) { if (a.dyn) { const p = a.dyn(); a.x = p.x; a.z = p.z; } const d = dist2(a); if (d < a.r * a.r && d < bd) { bd = d; best = a; } } return best; };
const panel = (html, cls = '') => { const d = $('#pn'); d.className = cls; d.innerHTML = `<div class="st">${html}</div>`; if (!d.open) d.showModal(); d.querySelector('[data-x]')?.addEventListener('click', () => d.close()); return d; };
const head = (t) => `<div class="row sp"><h2>${t}</h2><button class="icon ghost" data-x aria-label="ปิด">✕</button></div>`;
const classLink = TEACH ? `/app#/r/${ROOM}` : `/s#/c/${KEY}`;
const doAct = async a => { pendingAct = null; const me = people.get(myId); SFX.click();
  try {
    if (a.k === 'board') { const n = CFG.next, g = CFG.goal; panel(`${head('กระดานหน้าห้อง')}${n ? `<div class="soft"><small class="mut">งานถัดไป</small><br><b translate="no">${esc(n.title)}</b><br><small>ครบกำหนด ${esc(new Date(n.due + '+07:00').toLocaleString(window.LANG === 'en' ? 'en-GB' : 'th-TH', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }))}</small></div>` : '<p>ยังไม่มีงานค้าง</p>'}${g && !g.over ? `<div><b>🎯 <span translate="no">${esc(g.title)}</span></b><div class="xpbar" style="margin:6px 0"><i style="width:${g.n / g.target * 100}%"></i></div><small class="mut">${g.n}/${g.target}${g.reward ? ' · ' + esc(g.reward) : ''}</small></div>` : ''}<a class="btn go" href="${classLink}">${TEACH ? 'ไปหน้างานของห้อง' : 'ไปส่งงาน'}</a>`); }
    else if (a.k === 'mood') { const l = MOODS.filter(m => m.mood); panel(`${head('บอร์ดความรู้สึก')}${l.length ? `<div class="row" style="gap:6px">${l.map(m => `<span class="chip c-sil" translate="no">${GM.MOOD[m.mood][0]} ${m.no}. ${esc(m.name)}${TEACH && m.vis ? ' · ' + GM.VIS[m.vis][0] : ''}</span>`).join('')}</div>` : '<p class="mut">ยังไม่มีใครแชร์ความรู้สึกกับคุณวันนี้</p>'}<small class="mut">${TEACH ? 'ครูเห็นทุกคน เพื่อนเห็นเฉพาะที่เจ้าของเลือกแชร์' : 'แต่ละคนเลือกเองว่าจะให้ใครเห็น ข้อความถึงครูเป็นความลับเสมอ'}</small>${TEACH ? '' : `<a class="btn sky" href="${classLink}">แชร์ความรู้สึกของฉัน</a>`}`); }
    else if (a.k === 'star') { const s = CFG.star; panel(`${head('ดาวประจำสัปดาห์')}${s ? `<div class="row" style="gap:14px">${GM.head(s.pet, 80)}<div><b style="font:600 22px Prompt,sans-serif" translate="no">${s.no}. ${esc(s.name)}</b>${s.note ? `<p class="mut" translate="no">“${esc(s.note)}”</p>` : ''}</div></div>` : '<p class="mut">ครูยังไม่ได้เลือกดาวประจำสัปดาห์นี้</p>'}${s && !TEACH && s.id !== +myId.slice(1) ? '<button class="go" data-kudo-star>💖 ส่งหัวใจแสดงความยินดี</button>' : ''}`).querySelector('[data-kudo-star]')?.addEventListener('click', () => sendKudo(s.no, 'smart')); }
    else if (a.k === 'plant') { if (TEACH) return panel(`${head('ต้นไม้ของห้อง')}<p>นักเรียนรดน้ำแล้ว ${plantInfo.n} ครั้ง · ขั้นที่ ${plantInfo.stage}/6</p>`); const r = await req('POST', `/api/s/${KEY}/water`); SFX.water(); toast(T('รดน้ำแล้ว! ต้นไม้ได้รับน้ำ') + ' ' + r.n + ' ' + T('ครั้ง')); }
    else if (a.k === 'shelf') panel(`${head('ชั้นหนังสือ')}<p>ประกาศ เอกสาร และสื่อจากครูอยู่ในหน้าวิชา</p><a class="btn sky" href="${classLink}">เปิดหน้าวิชา</a>`);
    else if (a.k === 'piano') { const d = panel(`${head('เปียโน')}<div class="keys">${['โด', 'เร', 'มี', 'ฟา', 'ซอล', 'ลา', 'ที', 'โด'].map((n, i) => `<button data-k="${i}">${n}</button>`).join('')}</div><small class="mut">เพื่อนในห้องได้ยินด้วยนะ</small>`); let last = 0; d.querySelectorAll('[data-k]').forEach(b => b.onpointerdown = () => { const k = +b.dataset.k; SFX.note(k); if (performance.now() - last > 120) { last = performance.now(); post('/act', { o: 'piano', k }).catch(() => {}); } }); }
    else if (a.k === 'bell') { SFX.bell(); ring(); post('/act', { o: 'bell' }).catch(() => {}); }
    else if (a.k === 'globe') { spin = 3; post('/act', { o: 'globe' }).catch(() => {}); }
    else if (a.k === 'lights') { setLights(!lightsOn); post('/act', { o: 'lights', k: lightsOn ? 1 : 0 }).catch(() => {}); }
    else if (a.k === 'door') location.href = $('#back').href;
    else if (a.k === 'help') helpDlg();
    else if (a.k === 'ball') { if (!me) return; const dx = ball.position.x - me.g.position.x, dz = ball.position.z - me.g.position.z, l = Math.hypot(dx, dz) || 1; kick(dx / l * 6, dz / l * 6); }
    else if (a.k === 'sit' && me) { me.g.position.set(a.seat.x, 0, a.seat.z); me.ry = Math.PI; sitting = true; me.a = 'sit'; sendMove(true); }
  } catch (x) { toast(T(x.message)); } };
const helpDlg = () => { const d = panel(`${head('อยากให้ครูช่วย')}<div class="kd">${Object.entries(GM.HELP).map(([k, [e, n]]) => `<button data-h="${k}">${e} ${n}</button>`).join('')}</div><label>เล่าให้ครูฟังสั้น ๆ (ไม่บังคับ)<textarea id="hn" rows="2" maxlength="300"></textarea></label><small class="mut">🔒 เห็นเฉพาะครูของวิชานี้</small>`);
  d.querySelectorAll('[data-h]').forEach(b => b.onclick = async () => { try { await req('POST', `/api/s/${KEY}/help`, { kind: b.dataset.h, note: $('#hn').value }); d.close(); toast(T('ส่งถึงครูแล้ว ครูจะติดต่อกลับนะ')); SFX.heart(); } catch (x) { toast(T(x.message)); } }); };
let ringT = 0, spin = 0; const ring = () => { ringT = 1; };
const kick = (vx, vz) => { bv.set(vx, 0, vz); post('/act', { o: 'ball', x: ball.position.x, z: ball.position.z, vx, vz }).catch(() => {}); };
const sendKudo = async (no, kind) => { try { const r = await req('POST', `/api/s/${KEY}/kudo`, { no, kind }); toast(T('ส่งหัวใจแล้ว') + ` (${T('เหลือ')} ${r.left})`); $('#pn').close(); } catch (x) { toast(T(x.message)); } };
const personCard = id => { const av = people.get(id); if (!av) return; const p = av.p, mine = id === myId, m = MOODS.find(x => x.id === id), sid = p.teacher ? null : +id.slice(1);
  const d = panel(`${head(p.teacher ? esc(tname(p.name)) : `${p.no}. ${esc(p.name)}`)}<div class="row" style="gap:14px">${GM.head(p.teacher ? 'c12' : p.pet, 76)}<div>${p.teacher ? '<span class="chip c-amb">ครูประจำวิชา</span>' : `<span class="lvchip">Lv.${p.lv || 1}</span> ${GM.lvName(p.lv || 1)}`}${m?.mood ? `<br><small>${GM.MOOD[m.mood][0]} วันนี้รู้สึก${GM.MOOD[m.mood][1]}</small>` : ''}</div></div>
    ${!TEACH && !mine && !p.teacher && CFG.kudos_on ? `<b>ส่งหัวใจให้เพื่อน</b><div class="kd">${Object.entries(GM.KUDO).map(([k, [e, n]]) => `<button data-kd="${k}">${e} ${n}</button>`).join('')}</div>` : ''}
    ${TEACH && !p.teacher ? `<b>ชมทันที (+5 EXP)</b><div class="kd">${Object.entries(GM.PRAISE).filter(([k]) => k !== 'star').map(([k, [e, n]]) => `<button data-pr="${k}">${e} ${n}</button>`).join('')}</div><div class="row"><button class="ghost" data-mute="10">พักแชต 10 นาที</button><button class="ghost" data-mute="0">ยกเลิกพักแชต</button></div>` : ''}
    ${mine ? `<b>อีโมตของฉัน</b><div class="kd">${Object.entries(GM.EMO).map(([k, [e, n]]) => `<button data-em="${k}">${e} ${n}</button>`).join('')}</div>` : ''}`);
  d.querySelectorAll('[data-kd]').forEach(b => b.onclick = () => sendKudo(p.no, b.dataset.kd));
  d.querySelectorAll('[data-em]').forEach(b => b.onclick = () => { d.close(); sendEmote(b.dataset.em); });
  d.querySelectorAll('[data-pr]').forEach(b => b.onclick = async () => { try { await req('POST', `/api/rooms/${ROOM}/praise`, { ids: [sid], kind: b.dataset.pr, xp: 5 }); toast(T('ส่งคำชมแล้ว')); d.close(); } catch (x) { toast(T(x.message)); } });
  d.querySelectorAll('[data-mute]').forEach(b => b.onclick = async () => { try { await req('POST', `/api/rooms/${ROOM}/mute`, { student_id: sid, minutes: +b.dataset.mute }); toast(T(+b.dataset.mute ? 'พักแชตแล้ว' : 'ยกเลิกการพักแชตแล้ว')); d.close(); } catch (x) { toast(T(x.message)); } }); };
$('#act').onclick = () => near && doAct(near);
// อีโมต
$('#emop').innerHTML = Object.entries(GM.EMO).map(([k, [e, n]]) => `<button data-e="${k}" role="menuitem" aria-label="${n}">${e}<small>${n}</small></button>`).join('');
$('#emo').onclick = () => { const o = $('#emop').hidden; closePanels(); $('#emop').hidden = !o; $('#emo').setAttribute('aria-expanded', o); };
let lastEm = 0; const sendEmote = e => { if (performance.now() - lastEm < 900) return; lastEm = performance.now(); emote(myId, e); post('/act', { o: 'emote', e }).catch(x => toast(T(x.message))); };
$('#emop').onclick = e => { const b = e.target.closest('[data-e]'); if (!b) return; sendEmote(b.dataset.e); $('#emop').hidden = true; $('#emo').setAttribute('aria-expanded', false); };
// แชต
let muted = 0, unread = 0; const chatEl = $('#msgs');
const QUICK = ['สวัสดี 👋', 'เก่งมาก!', 'ช่วยหน่อยได้ไหม', 'ไปกันเถอะ', 'ขอบคุณนะ 🙏', 'ส่งงานแล้ว ✅'];
$('#quick').innerHTML = QUICK.map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('');
const chatState = () => { const off = !TEACH && (!CFG.chat_on || muted > Date.now()); $('#ci').disabled = off; $('#cf button').disabled = off; $('#quick').hidden = off; const n = $('#chatoff'); n.hidden = !off;
  n.textContent = !CFG.chat_on ? T('ครูปิดแชตอยู่ตอนนี้ ใช้อีโมตทักทายเพื่อนได้นะ') : muted > Date.now() ? T('ครูพักการแชตของเธอไว้ถึง') + ' ' + new Date(muted).toLocaleTimeString(window.LANG === 'en' ? 'en-GB' : 'th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }) : '';
  if (TEACH) { $('#tChat').setAttribute('aria-pressed', !!CFG.chat_on); $('#tChat').textContent = '💬 ' + T(CFG.chat_on ? 'แชต: เปิด' : 'แชต: ปิด'); } };
const addMsg = (m, quiet) => { if (chatEl.querySelector(`[data-id="${m.id}"]`)) return; const mine = m.sid === myId, el = document.createElement('div'); el.className = 'msg' + (mine ? ' me' : '') + (m.sid === 't' ? ' t' : ''); el.dataset.id = m.id;
  el.innerHTML = `<span><b translate="no">${esc(m.who)}</b><br><span translate="no">${esc(m.text)}</span></span>${!TEACH && !mine && m.sid !== 't' ? `<button class="rp" data-rp="${m.id}" aria-label="รายงานข้อความนี้" title="รายงานข้อความนี้">⚑</button>` : ''}`;
  chatEl.append(el); while (chatEl.children.length > 80) chatEl.firstChild.remove(); chatEl.scrollTop = chatEl.scrollHeight;
  if (!quiet) { bubble(m.sid, m.text, m.sid === 't'); if ($('#chat').hidden && !mine) { unread++; $('#unread').hidden = false; $('#unread').textContent = unread; SFX.pop(); } } };
chatEl.onclick = async e => { const b = e.target.closest('[data-rp]'); if (!b) return; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = T('รายงาน?'); return; } try { await post('/report', { id: +b.dataset.rp }); b.textContent = '✓'; b.disabled = true; toast(T('ส่งรายงานถึงครูแล้ว ขอบคุณที่ช่วยดูแลห้องนะ')); } catch (x) { toast(T(x.message)); } };
const openChat = show => { closePanels('chat'); $('#chat').hidden = !show; $('#chatb').setAttribute('aria-expanded', show); if (show) { unread = 0; $('#unread').hidden = true; chatEl.scrollTop = chatEl.scrollHeight; } };
$('#chatb').onclick = () => openChat($('#chat').hidden); $('#chx').onclick = () => openChat(false);
const say = async text => { text = text.trim(); if (!text) return; try { await post('/chat', { text }); $('#ci').value = ''; } catch (x) { toast(T(x.message)); } };
$('#cf').onsubmit = e => { e.preventDefault(); say($('#ci').value); }; $('#quick').onclick = e => { const b = e.target.closest('[data-q]'); if (b) say(b.dataset.q); };
const closePanels = keep => { if (keep !== 'chat') { $('#chat').hidden = true; $('#chatb').setAttribute('aria-expanded', false); } $('#emop').hidden = true; $('#emo').setAttribute('aria-expanded', false); };
// แถบเครื่องมือครู
if (TEACH) {
  $('#tSay').onclick = () => { const d = panel(`${head('ประกาศถึงทุกคน')}<form id="sf" class="st"><input id="st" maxlength="160" required placeholder="เช่น อีก 5 นาทีมารวมกันหน้ากระดาน"><button class="go">ประกาศ</button></form>`); d.querySelector('#sf').onsubmit = async e => { e.preventDefault(); try { await post('/say', { text: $('#st').value }); d.close(); } catch (x) { toast(T(x.message)); } }; setTimeout(() => $('#st').focus(), 50); };
  $('#tGather').onclick = () => post('/gather', {}).then(() => toast(T('เรียกทุกคนมารวมแล้ว'))).catch(x => toast(T(x.message)));
  $('#tChat').onclick = async () => { try { await req('PATCH', `/api/rooms/${ROOM}`, { chat_on: !CFG.chat_on }); } catch (x) { toast(T(x.message)); } };
}
// วิธีเล่น
const helpPanel = () => panel(`${head('วิธีเล่นในห้อง 3D')}<ul class="st" style="margin:0;padding-left:20px">
  <li><b>เดิน</b> ${touch ? 'ใช้จอยสติ๊กมุมซ้ายล่าง หรือแตะพื้นที่อยากไป' : 'กด W A S D หรือลูกศร กด Shift ค้างเพื่อวิ่ง หรือคลิกพื้นที่อยากไป'}</li>
  <li><b>มองรอบ ๆ</b> ${touch ? 'ลากนิ้วบนจอ บีบสองนิ้วเพื่อซูม' : 'ลากเมาส์บนจอ หมุนล้อเมาส์เพื่อซูม'}</li>
  <li><b>ใช้สิ่งของ</b> เดินเข้าใกล้กระดาน ต้นไม้ เปียโน โต๊ะ แล้วกดปุ่มสีแดง${touch ? '' : ' หรือกด E'}</li>
  <li><b>ทักทายเพื่อน</b> แตะตัวเพื่อนเพื่อส่งหัวใจ กดปุ่ม 😀 เพื่ออีโมต</li><li><b>คุยกัน</b> ปุ่ม 💬 (เมื่อครูเปิดแชต) เห็นข้อความไม่เหมาะสม กด ⚑ เพื่อแจ้งครู</li></ul>
  <small class="mut">ครูเห็นทุกข้อความ แชตถูกเก็บไว้ 30 วัน พูดจาสุภาพและใจดีกับเพื่อนนะ</small><button class="go" data-x>เข้าใจแล้ว</button>`);
$('#hlp').onclick = helpPanel;

// ---------- เชื่อมต่อแบบเรียลไทม์ ----------
let es, lastSent = 0, sentIdle = true, lastPos = '';
const sendMove = force => { const me = people.get(myId); if (!me) return; const now = performance.now(), a = me.a, s = `${me.g.position.x.toFixed(2)},${me.g.position.z.toFixed(2)},${me.ry.toFixed(2)},${a}`; if (s === lastPos) return; if (!force && now - lastSent < 140) return; lastSent = now; lastPos = s; post('/move', { x: me.g.position.x, z: me.g.position.z, ry: me.ry, a }).catch(() => {}); };
const banner = (text, by) => { const b = $('#banner'); b.innerHTML = `${esc(text)}${by ? `<small>${esc(tname(by))}</small>` : ''}`; b.hidden = false; clearTimeout(b._t); b._t = setTimeout(() => b.hidden = true, 9000); SFX.bell(); };
let goldUntil = 0, goldX = 2; const goldBar = () => { const g = $('#gold'); if (goldUntil > Date.now()) { g.hidden = false; g.textContent = `⏰ ${T('ช่วงเวลาทอง')} EXP ×${goldX} · ${T('เหลือ')} ${Math.ceil((goldUntil - Date.now()) / 6e4)} ${T('นาที')}`; } else g.hidden = true; };
const applyCfg = c => { CFG = c; $('#rname').textContent = c.subject || c.name; $('#rsub').textContent = [c.subject ? c.name : '', c.teacher ? tname(c.teacher) : ''].filter(Boolean).join(' · '); document.title = `${c.subject || c.name} · ${T('ห้องเรียน 3D')}`;
  if (c.plant) { plantInfo = c.plant; growPlant(c.plant.stage); } if (c.gold) { goldUntil = c.gold.until; goldX = c.gold.x; } else goldUntil = 0; goldBar(); drawBoard(); drawStar(); chatState(); };
const handle = ev => { switch (ev.t) {
  case 'hello': { myId = ev.me; ME = ev.mine; muted = ev.muted || 0; MOODS = ev.moods || []; for (const id of [...people.keys()]) delP(id); ev.ppl.forEach(addP); applyCfg(ev.cfg); drawMoodBoard(); chatEl.innerHTML = ''; ev.chat.forEach(m => addMsg(m, true)); online(); $('#net').hidden = true;
    if (!started) start(); break; }
  case 'join': addP(ev.p); online(); if (ev.p.id !== myId) SFX.pop(); break;
  case 'leave': delP(ev.id); online(); break;
  case 'pos': for (const [id, x, z, ry, a] of ev.p) { if (id === myId) continue; const av = people.get(id); if (!av) continue; av.tgt.set(x, 0, z); av.ry = ry; av.a = a; } break;
  case 'emote': if (ev.id !== myId) emote(ev.id, ev.e); break;
  case 'chat': addMsg(ev.m); break;
  case 'hide': chatEl.querySelector(`[data-id="${ev.id}"]`)?.remove(); for (const av of people.values()) if (av.bub) { av.g.remove(av.bub); av.bub = null; } break;
  case 'cfg': applyCfg(ev.cfg); break;
  case 'closed': es.close(); fail('ครูปิดห้องเรียน 3D ไว้ตอนนี้'); break;
  case 'muted': muted = ev.until; chatState(); if (ev.until) toast(T('ครูพักการแชตของเธอไว้ชั่วคราว')); break;
  case 'say': banner(ev.text, ev.by); break;
  case 'gather': { const me = people.get(myId); if (me && !TEACH) { const i = [...people.keys()].indexOf(myId), a = i * 2.39996, r = 1.2 + .35 * Math.sqrt(i); walkTo = collide(new THREE.Vector3(ev.x + Math.cos(a) * r, 0, ev.z + 1.4 + Math.sin(a) * r * .6)); sitting = false; banner(T('ครูเรียกทุกคนมารวมกัน')); } break; }
  case 'mood': { const m = MOODS.find(x => x.id === ev.id); if (ev.mood) { if (m) m.mood = ev.mood; else { const p = people.get(ev.id)?.p; MOODS.push({ id: ev.id, no: p?.no, name: p?.name || '', mood: ev.mood }); } } else if (m) m.mood = null; const av = people.get(ev.id); if (av) setMood(av, ev.mood); drawMoodBoard(); break; }
  case 'praise': { const av = people.get(ev.id); if (av) { burst(av.g.position, GM.PRAISE[ev.kind]?.[0] || '⭐', 12); emote(ev.id, 'wow'); } if (ev.id === myId) { banner(T('ครูชมว่า') + ' “' + T(GM.PRAISE[ev.kind]?.[1] || '') + '” ' + (GM.PRAISE[ev.kind]?.[0] || '')); SFX.star(); } break; }
  case 'kudo': { const a = people.get(ev.from), b = people.get(ev.to); if (b) hearts(a ? a.g.position : b.g.position, b.g.position); if (ev.to === myId) { toast(T('มีเพื่อนส่งหัวใจให้คุณ') + ' ' + (GM.KUDO[ev.kind]?.[0] || '💖')); SFX.heart(); } break; }
  case 'plant': plantInfo = ev; growPlant(ev.stage); { const av = people.get(ev.by); if (av) burst(plant.position, '💧', 8); } break;
  case 'fx': if (ev.by === myId) break; if (ev.o === 'bell') { SFX.bell(); ring(); } else if (ev.o === 'piano') SFX.note(ev.k); else if (ev.o === 'globe') spin = 3; else if (ev.o === 'lights') setLights(!!ev.k); break;
  case 'ball': if (ev.by !== myId) { ball.position.set(ev.x, .22, ev.z); bv.set(ev.vx, 0, ev.vz); } break;
  case 'gold': goldUntil = ev.until; goldX = ev.x || 2; goldBar(); if (ev.until) banner(T('ช่วงเวลาทองเริ่มแล้ว! ส่งงานตอนนี้ได้ EXP') + ' ×' + goldX); break;
  case 'help': if (TEACH) toast(T('มีนักเรียนขอความช่วยเหลือ') + ` (${T('เลขที่')} ${ev.no})`); break;
  case 'report': if (TEACH) toast(T('มีรายงานข้อความใหม่ ดูได้ที่ ดูแลแชต')); break; } };
const connect = () => { es = new EventSource(base + '/stream'); es.onmessage = e => { try { handle(JSON.parse(e.data)); } catch (x) { console.error(x); } };
  es.onerror = async () => { if (es.readyState === 2) { try { const ctl = new AbortController(), r = await fetch(base + '/stream', { signal: ctl.signal }); if (r.ok) { ctl.abort(); setTimeout(connect, 2000); return; } const j = await r.json().catch(() => ({})); fail(j.error || 'เข้าห้องไม่ได้ ลองใหม่อีกครั้ง'); } catch { setTimeout(connect, 3000); } } else $('#net').hidden = false; }; };

// ---------- วนเฟรม ----------
let started = false, last = performance.now(), clockT0 = 0;
const v = new THREE.Vector3(), camPos = new THREE.Vector3(), look = new THREE.Vector3();
const angLerp = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
const animate = (av, dt, moving, run) => { av.ph += dt * (run ? 13 : 9) * (moving ? 1 : 0); const [lL, lR] = av.legs, [aL, aR] = av.arms; const sit = av.a === 'sit';
  const sw = moving ? Math.sin(av.ph) * (run ? .9 : .6) : 0; lL.rotation.x = sit ? -1.5 : sw; lR.rotation.x = sit ? -1.5 : -sw; aL.rotation.set(sit ? -.5 : -sw * .8, 0, .08); aR.rotation.set(sit ? -.5 : sw * .8, 0, -.08);
  av.body.position.y = sit ? -.12 : moving ? Math.abs(Math.sin(av.ph)) * .05 : Math.sin(performance.now() / 700 + av.ph) * .008; av.body.rotation.y = 0; av.head.rotation.set(0, 0, 0); av.g.position.y = 0;
  if (av.emT > 0) { av.emT -= dt; const t = 2.6 - av.emT, k = av.emK;
    if (k === 'wave') aR.rotation.set(0, 0, -2.6 + Math.sin(t * 14) * .35); else if (k === 'hand') aR.rotation.set(0, 0, -2.95); else if (k === 'clap') { const c = Math.sin(t * 22) * .25; aL.rotation.set(-1.3, 0, -.35 + c); aR.rotation.set(-1.3, 0, .35 - c); }
    else if (k === 'jump') av.g.position.y = Math.abs(Math.sin(t * 7)) * .55; else if (k === 'dance') { av.body.rotation.y = Math.sin(t * 9) * .7; aL.rotation.z = 2.4 + Math.sin(t * 9) * .4; aR.rotation.z = -2.4 + Math.sin(t * 9) * .4; av.g.position.y = Math.abs(Math.sin(t * 9)) * .12; }
    else if (k === 'laugh') { av.body.position.y += Math.abs(Math.sin(t * 20)) * .05; av.head.rotation.x = -.2; } else if (k === 'think') { aR.rotation.set(-2.3, 0, .4); av.head.rotation.z = .15; } else if (k === 'wow') av.head.scale.setScalar(1 + Math.sin(Math.min(t, .6) / .6 * Math.PI) * .18); else if (k === 'sleep') av.head.rotation.z = .35; else if (k === 'heart') { aL.rotation.set(0, 0, 2.6); aR.rotation.set(0, 0, -2.6); }
    if (av.emo) { av.emo.position.y = 2.9 + Math.sin(t * 4) * .06; av.emo.material.opacity = Math.min(1, av.emT * 2); } if (av.emT <= 0 && av.emo) { av.g.remove(av.emo); av.emo = null; av.head.scale.setScalar(1); } }
  if (av.pet) av.pet.position.y = 1.5 + Math.sin(performance.now() / 500 + av.ph) * .07;
  if (av.bubT > 0) { av.bubT -= dt; if (av.bub) av.bub.material.opacity = Math.min(1, av.bubT); if (av.bubT <= 0 && av.bub) { av.g.remove(av.bub); av.bub = null; } } };
const frame = () => { requestAnimationFrame(frame); const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now; const me = people.get(myId);
  if (me) { let ix = 0, iz = 0; if (!typing()) { if (keys.has('w') || keys.has('arrowup')) iz += 1; if (keys.has('s') || keys.has('arrowdown')) iz -= 1; if (keys.has('a') || keys.has('arrowleft')) ix -= 1; if (keys.has('d') || keys.has('arrowright')) ix += 1; } ix += joy.x; iz += joy.y;
    const run = keys.has('shift') || Math.hypot(joy.x, joy.y) > .95; let dir = null;
    if (Math.hypot(ix, iz) > .12) { const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw); dir = v.set(rx * ix + fx * iz, 0, rz * ix + fz * iz); walkTo = null; pendingAct = null; }
    else if (walkTo) { dir = v.set(walkTo.x - me.g.position.x, 0, walkTo.z - me.g.position.z); if (dir.length() < .12 || (pendingAct && dist2(pendingAct) < (pendingAct.r * .8) ** 2)) { const pa = pendingAct; walkTo = null; dir = null; if (pa) doAct(pa); } }
    if (dir) { sitting = false; const l = Math.min(1, dir.length()); dir.normalize(); const sp = (run ? 5.2 : 3.2) * (walkTo ? 1 : Math.max(.35, l)); const p = me.g.position.clone().addScaledVector(dir, sp * dt); const before = me.g.position.clone(); me.g.position.copy(collide(p)); if (walkTo && before.distanceTo(me.g.position) < sp * dt * .2) walkTo = null; me.ry = Math.atan2(dir.x, dir.z); me.a = run ? 'run' : 'walk'; sendMove(); sentIdle = false;
      const bd = Math.hypot(ball.position.x - me.g.position.x, ball.position.z - me.g.position.z); if (bd < .5 && now - (kick.t || 0) > 300) { kick.t = now; kick(dir.x * (run ? 7 : 4.5), dir.z * (run ? 7 : 4.5)); } }
    else { me.a = sitting ? 'sit' : 'idle'; if (!sentIdle) { sentIdle = true; sendMove(true); } }
    me.g.rotation.y = angLerp(me.g.rotation.y, me.ry, 1 - Math.exp(-dt * 14)); animate(me, dt, !!dir, run);
    camPos.set(me.g.position.x + Math.sin(camYaw) * camD, camH * camD / 6.4 + .4, me.g.position.z + Math.cos(camYaw) * camD); camPos.y = Math.min(H - .25, camPos.y);
    cam.position.lerp(camPos, 1 - Math.exp(-dt * 7)); look.set(me.g.position.x - Math.sin(camYaw) * 1.2, 1.1, me.g.position.z - Math.cos(camYaw) * 1.2); cam.lookAt(look);
    const n = nearest(); if (n !== near) { near = n; const b = $('#act'); b.hidden = !n; if (n) b.innerHTML = `${touch ? '' : '<kbd>E</kbd>'}${esc(T(n.label))}`; } }
  for (const [id, av] of people) { if (id === myId) continue; const d = av.g.position.distanceTo(av.tgt); av.g.position.lerp(av.tgt, 1 - Math.exp(-dt * 9)); av.g.rotation.y = angLerp(av.g.rotation.y, av.ry, 1 - Math.exp(-dt * 10)); animate(av, dt, d > .03 && av.a !== 'sit' && av.a !== 'idle' || d > .25, av.a === 'run'); }
  // ลูกบอล
  if (bv.lengthSq() > .0004) { ball.position.addScaledVector(bv, dt); const k = Math.exp(-dt * 1.3); bv.multiplyScalar(k); const r = .22;
    if (Math.abs(ball.position.x) > W / 2 - r) { ball.position.x = Math.sign(ball.position.x) * (W / 2 - r); bv.x *= -.7; } if (Math.abs(ball.position.z) > D / 2 - r) { ball.position.z = Math.sign(ball.position.z) * (D / 2 - r); bv.z *= -.7; }
    for (const c of colliders) if (ball.position.x > c.x1 - r && ball.position.x < c.x2 + r && ball.position.z > c.z1 - r && ball.position.z < c.z2 + r) { const o = [ball.position.x - (c.x1 - r), c.x2 + r - ball.position.x, ball.position.z - (c.z1 - r), c.z2 + r - ball.position.z], i = o.indexOf(Math.min(...o)); if (i < 2) { bv.x *= -.7; ball.position.x = i ? c.x2 + r : c.x1 - r; } else { bv.z *= -.7; ball.position.z = i === 3 ? c.z2 + r : c.z1 - r; } }
    ball.rotation.x += bv.z * dt / r; ball.rotation.z -= bv.x * dt / r; }
  for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.t -= dt; if (q.from) { const u = 1 - Math.max(0, q.t) / q.T; q.s.position.lerpVectors(q.from, q.to, u); q.s.position.y = 1.4 + Math.sin(u * Math.PI) * q.arc + .4; } else { q.v.y -= 4 * dt; q.s.position.addScaledVector(q.v, dt); } q.s.material.opacity = Math.min(1, q.t * 2); if (q.t <= 0) { scene.remove(q.s); parts.splice(i, 1); } }
  if (me) for (const o of fade) { const p = o.getWorldPosition(v), mp = me.g.position, cx = cam.position.x - mp.x, cz = cam.position.z - mp.z, L = Math.hypot(cx, cz) || 1, t = ((p.x - mp.x) * cx + (p.z - mp.z) * cz) / L, dd = Math.abs((p.x - mp.x) * cz - (p.z - mp.z) * cx) / L, hide = (t > .6 && t < L + .5 && dd < 1.6) || Math.hypot(p.x - cam.position.x, p.z - cam.position.z) < 4.2;
    if (hide !== !!o.userData.faded) { o.userData.faded = hide; o.traverse(m => { if (m.material && !m.userData.act) { m.material.transparent = hide; m.material.opacity = hide ? .22 : 1; m.material.depthWrite = !hide; } }); } }
  if (spin > 0) { spin -= dt; ball3.rotation.y += dt * 9 * Math.min(1, spin); } else ball3.rotation.y += dt * .2;
  if (ringT > 0) { ringT -= dt * 1.5; bell.rotation.z = Math.sin(ringT * 30) * .3 * ringT; }
  if (mkT > 0) { mkT -= dt; mk.material.opacity = mkT; mk.scale.setScalar(1 + (.8 - mkT)); if (mkT <= 0) mk.visible = false; }
  if (now - clockT0 > 20000) { clockT0 = now; drawClock(); goldBar(); }
  R.render(scene, cam); };
const resize = () => { R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = innerWidth < innerHeight ? 68 : 55; cam.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();
const start = () => { started = true; $('#load').classList.add('out'); setTimeout(() => $('#load').remove(), 600); try { if (!localStorage.getItem('ks_w3help')) { localStorage.setItem('ks_w3help', '1'); setTimeout(helpPanel, 700); } } catch {} cv.focus(); };
addEventListener('langchange', () => { drawBoard(); drawStar(); drawMoodBoard(); chatState(); });
// รอฟอนต์และรูปมาสคอตก่อนวาดป้ายชื่อ แล้วเริ่มเชื่อมต่อ
Promise.race([Promise.all([document.fonts?.load(`600 40px Prompt`), new Promise(r => headImg.complete ? r() : (headImg.onload = headImg.onerror = r))]), new Promise(r => setTimeout(r, 2500))]).finally(() => { drawClock(); drawBoard(); drawStar(); drawMoodBoard(); connect(); frame(); });
window.__w3 = { scene, people, get me() { return people.get(myId); }, cam, R, setYaw: y => camYaw = y, setCam: (h, d) => { camH = h; camD = d; } };
