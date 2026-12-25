// น้องคำแสด · ห้องเรียน 3D: เดิน คุย แสดงท่าทางและสีหน้า แต่งตัวละคร และใช้ห้องเรียนร่วมกันแบบเรียลไทม์ (three.js + Server-Sent Events)
import * as THREE from '/vendor/three.module.min.js';
import { initBoardUI } from '/board.js';

const $ = s => document.querySelector(s), T = s => window.I18N?.t(s) ?? s;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const Q = new URLSearchParams(location.search), KEY = Q.get('k'), ROOM = Q.get('room'), TEACH = !KEY && !!ROOM;
const GM = window.Game, LY = window.Layout;
const tname = n => /^(ครู|อาจารย์)/.test(n || '') ? n : T('ครู') + (n || '');
if (!KEY && !ROOM) location.replace('/s');
const base = TEACH ? `/api/rooms/${encodeURIComponent(ROOM)}/w` : `/api/w/${encodeURIComponent(KEY)}`;
const req = async (m, u, b) => { let r; try { r = await fetch(u, { method: m, headers: b ? { 'content-type': 'application/json' } : {}, body: b && JSON.stringify(b) }); } catch { throw Error('ติดต่อระบบไม่ได้ ตรวจอินเทอร์เน็ต'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || 'ระบบขัดข้อง'); return j; };
const post = (p, b) => req('POST', base + p, b);
let tm; const toast = t => { const x = $('#toast'); x.textContent = t; x.hidden = false; clearTimeout(tm); tm = setTimeout(() => x.hidden = true, 3800); };
$('#back').href = TEACH ? `/app#/r/${ROOM}/world` : `/s#/c/${KEY}`;
// กระดานหน้าห้อง จอฉายสื่อ และโหมดสอน (ดู board.js)
const pname = id => { const av = people.get(id), r = CFG.roster.find(x => x[0] === id); return av ? (av.p.teacher ? tname(av.p.name) : `${av.p.no}. ${av.p.name}`) : r ? `${r[1]}. ${r[2]}` : id; };
const BD = initBoardUI({ $, T, esc, toast, TEACH, base, req, post,
  nameOf: id => pname(id),
  students: () => [...people.values()].filter(a => !a.p.teacher).map(a => ({ id: a.p.id, no: a.p.no, label: `${a.p.no}. ${a.p.name}` })).sort((a, b) => a.no - b.no),
  setCfg: b => req('PATCH', `/api/rooms/${ROOM}`, { board: b }),
  react: e => { const me = people.get(myId); if (me) burst(me.g.position, e, 4); },
  onOpen: o => { if (!o) return; closePanels(); if (TEACH) { const me = people.get(myId); if (me && Math.abs(me.g.position.z + D / 2) > 2) { walkTo = collide(new THREE.Vector3(Math.min(1.4, BOARD.w * .2), 0, -D / 2 + 1)); pendingAct = null; } } } });
if (TEACH) { document.body.classList.add('teach'); $('#tbar').hidden = false; $('#tMod').href = `/app#/r/${ROOM}/world`; }
const touch = matchMedia('(pointer:coarse)').matches; if (touch) document.body.classList.add('touch');

// ---------- เสียง (สังเคราะห์ ไม่ต้องโหลดไฟล์) และเสียงบรรยากาศ ----------
let AC = null, soundOn = true; try { soundOn = localStorage.getItem('ks_snd') !== '0'; } catch {}
const ac = () => { if (!AC) try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch {} if (AC?.state === 'suspended') AC.resume(); return AC; };
const tone = (f, d = .25, type = 'sine', v = .18, at = 0, dest) => { if (!soundOn) return; const a = ac(); if (!a) return; const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(dest || a.destination); o.start(t); o.stop(t + d + .02); };
const SFX = { pop: () => { tone(660, .08, 'sine', .12); tone(990, .1, 'sine', .08, .05); }, bell: () => { tone(1318, 1.6, 'sine', .2); tone(2637, 1.1, 'sine', .07); tone(1760, 1.3, 'sine', .05, .01); },
  heart: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .3, 'triangle', .1, i * .07)), star: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, .35, 'sine', .1, i * .06)),
  note: k => tone([262, 294, 330, 349, 392, 440, 494, 523][k] || 262, .9, 'triangle', .2), click: () => tone(1200, .04, 'square', .05), water: () => [400, 300, 500].forEach((f, i) => tone(f, .12, 'sine', .08, i * .08)) };
let amb = { kind: 'none', nodes: [], timer: 0 };
const ambStop = () => { amb.nodes.forEach(n => { try { n.stop?.(); n.disconnect(); } catch {} }); amb.nodes = []; clearInterval(amb.timer); };
const ambStart = kind => { ambStop(); amb.kind = kind; if (!soundOn || kind === 'none') return; const a = ac(); if (!a) return; const out = a.createGain(); out.gain.value = .5; out.connect(a.destination); amb.nodes.push(out);
  if (kind === 'rain') { const len = a.sampleRate * 2, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; const src = a.createBufferSource(); src.buffer = buf; src.loop = true; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; const g = a.createGain(); g.gain.value = .05; src.connect(f).connect(g).connect(out); src.start(); amb.nodes.push(src, f, g);
    amb.timer = setInterval(() => tone(1800 + Math.random() * 1500, .05, 'sine', .012, 0, out), 180); }
  else if (kind === 'birds') amb.timer = setInterval(() => { if (Math.random() < .5) return; const b = 2000 + Math.random() * 1500; for (let i = 0; i < 2 + Math.random() * 4; i++) tone(b + Math.random() * 600, .09, 'sine', .025, i * .11, out); }, 900);
  else if (kind === 'lofi') { const ch = [[262, 330, 392, 494], [220, 262, 330, 392], [175, 220, 262, 330], [196, 247, 294, 349]]; let i = 0; const play = () => { ch[i++ % 4].forEach(f => tone(f, 3.6, 'triangle', .018, 0, out)); tone(ch[(i + 3) % 4][0] / 2, 1.2, 'sine', .03, 0, out); }; play(); amb.timer = setInterval(play, 3600); } };
const setSnd = () => { $('#snd').textContent = soundOn ? '🔊' : '🔇'; $('#snd').setAttribute('aria-pressed', soundOn); };
$('#snd').onclick = () => { soundOn = !soundOn; try { localStorage.setItem('ks_snd', soundOn ? '1' : '0'); } catch {} setSnd(); if (soundOn) { SFX.pop(); ambStart(CFG.amb || 'none'); } else ambStop(); }; setSnd();
$('#fs').onclick = () => { const d = document; if (d.fullscreenElement) d.exitFullscreen?.(); else d.documentElement.requestFullscreen?.().catch(() => {}); };

// ---------- ตัวเรนเดอร์และแสง ----------
const cv = $('#c'); let R;
const fail = (t, back = true) => { $('#load').innerHTML = `<div class="lk"><img src="/m/full.webp" alt="" width="110" style="animation:none"><b>${esc(T(t))}</b>${back ? `<a class="btn go" href="${$('#back').href}">${esc(T('กลับไปหน้าห้องเรียน'))}</a>` : ''}</div>`; $('#load').classList.remove('out'); };
try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: !touch || devicePixelRatio < 2, powerPreference: 'high-performance' }); } catch { fail('อุปกรณ์นี้ยังเปิดภาพ 3D ไม่ได้ ลองเปิดด้วย Chrome หรือ Safari รุ่นใหม่'); throw Error('webgl'); }
R.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2)); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
R.shadowMap.enabled = !touch; R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#d7f0ff');
const cam = new THREE.PerspectiveCamera(55, 1, .1, 120);
const hemi = new THREE.HemisphereLight('#ffffff', '#c5dcf0', 1.55); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff4e0', 2.1); sun.castShadow = !touch; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0006; scene.add(sun, sun.target);
const fill = new THREE.AmbientLight('#e6f4ff', .35); scene.add(fill);
const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshBasicMaterial({ color: '#bfe3f7' })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.02; scene.add(ground);
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .72, metalness: 0, ...o });
const box = (w, h, d, mat, x = 0, y = 0, z = 0, p) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; (p || RG).add(m); return m; };
const ctex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData = { c, g, w, h }; return t; };
const redraw = (t, draw) => { const { g, w, h } = t.userData; g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
const FONT = '"Prompt","IBM Plex Sans Thai",sans-serif', EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const wrap = (g, s, max) => { const out = []; let line = ''; for (const ch of Array.from(String(s))) { if (g.measureText(line + ch).width > max && line) { out.push(line); line = ch; } else line += ch; } if (line) out.push(line); return out; };
const plane = (w, h, mat, x, y, z, ry = 0, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; (p || RG).add(m); return m; };

// ---------- บรรยากาศห้องเรียน (อ้างอิงแนวคิดการจัดสภาพแวดล้อมการเรียนรู้) ----------
const THEMES = {
  bright: { wall: '#f5f9fd', side: '#e7f4ff', accent: '#0ea5e9', chairs: ['#0ea5e9', '#e0202e'], hemi: 1.55, sun: 2.1, sc: '#fff4e0', bg: '#d7f0ff', desk: '#e8c99a', plants: 1 },
  calm: { wall: '#eef6f4', side: '#d6ebe6', accent: '#5eaaa8', chairs: ['#7fb8b4', '#a7c7e7'], hemi: 1.35, sun: 1.6, sc: '#ffe9cc', bg: '#d6ece8', desk: '#e9d8bf', plants: 2 },
  nature: { wall: '#f4f8ec', side: '#dcefcf', accent: '#16a34a', chairs: ['#65a30d', '#a16207'], hemi: 1.6, sun: 2.5, sc: '#fff2d6', bg: '#dff3d8', desk: '#d9b384', plants: 4 },
  focus: { wall: '#f7f7f5', side: '#efeee9', accent: '#64748b', chairs: ['#94a3b8', '#64748b'], hemi: 1.7, sun: 1.8, sc: '#ffffff', bg: '#e8edf2', desk: '#ece3d3', plants: 1 },
  creative: { wall: '#fff8ec', side: '#ffe9cf', accent: '#f97316', chairs: ['#f97316', '#8b5cf6', '#facc15', '#0ea5e9'], hemi: 1.6, sun: 2.2, sc: '#fff0d0', bg: '#ffeedd', desk: '#f3d7a7', plants: 2 } };
let CFG = { decor: [], roster: [], layout: 'groups4', theme: 'bright' }, MOODS = [], ME = null, myId = null, plantInfo = { stage: 0, n: 0 };
let W = 20, D = 16, BX = 9.4, BZ = 7.4, PLAN = null, BOARD = { w: 8.4, h: 3.15, y: 2.5, z: -7.9 }, SCREEN = { m: null, k: 0 }, seatMap = new Map(), LESSON = false, LOCKED = false;
const RG = new THREE.Group(); scene.add(RG);
let colliders = [], rings = [], acts = [], fade = [], seats = [];
const solid = (x, z, w, d) => colliders.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2 });
// ผืนผ้าใบที่ใช้ซ้ำ
const boardT = (() => { const t = new THREE.CanvasTexture(BD.tex.cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })(), screenT = ctex(1024, 400, () => {}), clockT = ctex(256, 256, () => {}), moodT = ctex(900, 620, () => {}), starT = ctex(512, 620, () => {});
const headImg = new Image(); headImg.src = '/m/head.webp';
const wood = ctex(1024, 1024, (g, w, h) => { const cols = ['#d9b384', '#d2a977', '#ddb98c', '#cfa472', '#d6ae7f']; for (let y = 0; y < 16; y++) { let x = -((y * 137) % 300); while (x < w) { const l = 220 + ((x * 7 + y * 31) % 180); g.fillStyle = cols[(y * 3 + Math.abs(x)) % 5]; g.fillRect(x, y * 64, l, 64); g.fillStyle = 'rgba(120,80,40,.18)'; g.fillRect(x, y * 64, 2, 64); x += l; } g.fillStyle = 'rgba(120,80,40,.22)'; g.fillRect(0, y * 64, w, 2); } });
wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
const sky = ctex(512, 380, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5cc9ff'); gr.addColorStop(.7, '#c9efff'); gr.addColorStop(1, '#e8fbff'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, s] of [[90, 80, 1], [330, 120, 1.3], [450, 60, .8]]) { g.beginPath(); g.arc(x, y, 30 * s, 0, 7); g.arc(x + 34 * s, y - 10 * s, 36 * s, 0, 7); g.arc(x + 70 * s, y, 28 * s, 0, 7); g.fill(); }
  g.fillStyle = '#4ade80'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(i * 64, h - 10, 52 + (i % 3) * 14, 0, 7); g.fill(); } g.fillStyle = '#22c55e'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(i * 64 + 30, h + 10, 44, 0, 7); g.fill(); } });
const blobT = ctex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(11,37,69,.35)'); gr.addColorStop(1, 'rgba(11,37,69,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
const metal = M('#cbd5e1', { metalness: .7, roughness: .3 }), lampM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fffbe8', emissiveIntensity: 1.2 });
BD.tex.onchange = () => { boardT.needsUpdate = true; };
const drawBoard = () => BD.tex.setInfo((g, W0, H0) => { const sc = H0 / 512, w = 1280, h = 512; g.translate((W0 - w * sc) / 2, 0); g.scale(sc, sc); if (BD.state.cfg.bg === 'green') { g.fillStyle = 'rgba(251,253,255,.94)'; rr(g, 20, 20, w - 40, h - 40, 26); g.fill(); }
  g.fillStyle = '#94a3b8'; g.font = `500 24px ${FONT}`; g.fillText('📋 ' + T(TEACH ? 'แตะกระดานเพื่อเขียน หรือเปิดสื่อบนจอ' : 'แตะกระดานเพื่อดูใกล้ ๆ'), 58, 488);
  g.fillStyle = '#0369a1'; g.font = `700 64px ${FONT}`; g.fillText(CFG.subject || CFG.name || T('ห้องเรียน 3D'), 56, 100); g.fillStyle = '#566a85'; g.font = `500 32px ${FONT}`; g.fillText([CFG.subject ? CFG.name : '', CFG.teacher ? tname(CFG.teacher) : ''].filter(Boolean).join(' · '), 58, 150);
  g.fillStyle = '#e0202e'; g.font = `600 34px ${FONT}`; g.fillText(T('งานถัดไป'), 58, 232); g.fillStyle = '#0b2545'; g.font = `600 44px ${FONT}`;
  if (CFG.next) { g.fillText(wrap(g, CFG.next.title, 1100)[0], 58, 290); g.fillStyle = '#566a85'; g.font = `500 30px ${FONT}`; g.fillText(T('ครบกำหนด') + ' ' + new Date(CFG.next.due + '+07:00').toLocaleString(window.LANG === 'en' ? 'en-GB' : 'th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }), 58, 336); } else g.fillText(T('ยังไม่มีงานค้าง เย้!'), 58, 290);
  const go = CFG.goal; if (go && !go.over) { g.fillStyle = '#16a34a'; g.font = `600 30px ${FONT}`; g.fillText('🎯 ' + wrap(g, go.title, 900)[0], 58, 410); rr(g, 58, 432, 760, 30, 15); g.fillStyle = '#e6eef6'; g.fill(); rr(g, 58, 432, Math.max(30, 760 * go.n / go.target), 30, 15); g.fillStyle = go.done ? '#16a34a' : '#0ea5e9'; g.fill(); g.fillStyle = '#0b2545'; g.font = `600 26px ${FONT}`; g.fillText(`${go.n}/${go.target}${go.done ? ' ✓' : ''}`, 840, 456); }
  g.font = `600 30px ${FONT}`; g.fillStyle = '#b45309'; if (CFG.star) g.fillText('🌟 ' + T('ดาวประจำสัปดาห์') + ': ' + CFG.star.name, 860, 232); });
let scrImg = { v: null, im: null };
const drawScreen = () => { const m = BD.state.media, on = m && m.kind !== 'img';
  if (on && m.img && scrImg.v !== m.v) { scrImg = { v: m.v, im: null }; const im = new Image(), v = m.v; im.onload = () => { if (scrImg.v === v) { scrImg.im = im; drawScreen(); } }; im.src = `${base}/mimg?v=${encodeURIComponent(v)}`; }
  redraw(screenT, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0f1d33'); gr.addColorStop(1, '#0b1220'); g.fillStyle = gr; g.fillRect(0, 0, w, h); if (!on) return;
    const im = scrImg.v === m.v && scrImg.im; if (im) { const s = Math.max(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * s, ih = im.naturalHeight * s; g.globalAlpha = .78; g.drawImage(im, (w - iw) / 2, (h - ih) / 2, iw, ih); g.globalAlpha = 1; }
    const sh = g.createLinearGradient(0, h * .45, 0, h); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.8)'); g.fillStyle = sh; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(224,32,46,.92)'; g.beginPath(); g.arc(w / 2, h / 2 - 20, 54, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(w / 2 - 16, h / 2 - 48); g.lineTo(w / 2 + 28, h / 2 - 20); g.lineTo(w / 2 - 16, h / 2 + 8); g.closePath(); g.fill();
    g.fillStyle = '#7dd3fc'; g.font = `600 26px ${FONT}`; g.fillText('📺 ' + T(BD.kindName(m.kind)), 30, 46); g.fillStyle = '#fff'; g.font = `600 34px ${FONT}`; g.fillText(wrap(g, m.title || T(BD.kindName(m.kind)), w - 60)[0] || '', 30, h - 64);
    g.fillStyle = 'rgba(255,255,255,.8)'; g.font = `500 24px ${FONT}`; g.fillText(T('แตะจอเพื่อดูพร้อมกัน'), 30, h - 26); }); };
const drawClock = () => redraw(clockT, (g) => { const d = new Date(Date.now() + 7 * 36e5), hh = d.getUTCHours() % 12, mm = d.getUTCMinutes(); g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.lineWidth = 12; g.strokeStyle = '#e0202e'; g.stroke();
  g.fillStyle = '#0b2545'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillRect(128 + Math.sin(a) * 96 - 4, 128 - Math.cos(a) * 96 - 4, 8, 8); } g.lineCap = 'round'; g.strokeStyle = '#0b2545';
  const hand = (a, l, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l); g.stroke(); }; hand((hh + mm / 60) / 12 * Math.PI * 2, 56, 10); hand(mm / 60 * Math.PI * 2, 86, 7); });
const drawMoodBoard = () => redraw(moodT, (g, w, h) => { g.fillStyle = '#d4a373'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < 300; i++) g.fillRect((i * 131) % w, (i * 71) % h, 4, 4);
  g.fillStyle = '#fff'; rr(g, 30, 24, w - 60, 78, 20); g.fill(); g.fillStyle = '#0b2545'; g.font = `700 44px ${FONT}`; g.fillText(T('ความรู้สึกวันนี้'), 56, 78);
  const list = MOODS.filter(m => m.mood); if (!list.length) { g.fillStyle = '#fff'; g.font = `500 34px ${FONT}`; g.fillText(T('ยังไม่มีใครแชร์ความรู้สึก'), 56, 200); }
  list.slice(0, 15).forEach((m, i) => { const x = 40 + (i % 3) * 280, y = 130 + Math.floor(i / 3) * 96; g.fillStyle = ['#fff7c2', '#e0f2fe', '#fee2e2', '#dcfce7'][i % 4]; g.save(); g.translate(x + 125, y + 40); g.rotate(((i * 37) % 7 - 3) * .012); rr(g, -125, -40, 250, 80, 10); g.fill(); g.fillStyle = '#0b2545'; g.font = `500 40px ${EMOJI}`; g.fillText(GM.MOOD[m.mood][0], -110, 14); g.font = `600 28px ${FONT}`; g.fillText(`${m.no}. ${m.name}`.slice(0, 14), -56, 12); g.restore(); }); });
const drawStar = () => redraw(starT, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fffbeb'); gr.addColorStop(1, '#fde68a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.textAlign = 'center';
  g.fillStyle = '#b45309'; g.font = `700 40px ${FONT}`; g.fillText('🌟 ' + T('ดาวประจำสัปดาห์'), w / 2, 70); const s = CFG.star;
  if (s) { const pc = petCanvas(s.pet); if (pc) g.drawImage(pc, w / 2 - 140, 100, 280, 250); g.fillStyle = '#0b2545'; g.font = `700 52px ${FONT}`; g.fillText(`${s.no}. ${s.name}`, w / 2, 420); g.font = `500 30px ${FONT}`; g.fillStyle = '#7c2d12'; wrap(g, s.note || '', 440).slice(0, 4).forEach((l, i) => g.fillText(l, w / 2, 480 + i * 40)); }
  else { g.fillStyle = '#92400e'; g.font = `500 32px ${FONT}`; g.fillText(T('ครูยังไม่ได้เลือก'), w / 2, 320); } });
const poster = (title, lines, bg, fg, emoji) => ctex(600, 800, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.75)'; rr(g, 30, 30, w - 60, h - 60, 30); g.fill(); g.textAlign = 'center';
  g.font = `90px ${EMOJI}`; g.fillText(emoji, w / 2, 150); g.fillStyle = fg; g.font = `700 50px ${FONT}`; wrap(g, T(title), 500).forEach((l, i) => g.fillText(l, w / 2, 235 + i * 58)); g.textAlign = 'left'; g.font = `500 32px ${FONT}`; g.fillStyle = '#0b2545';
  let y = 340; lines.forEach(t => { wrap(g, '• ' + T(t), 480).forEach(l => { g.fillText(l, 66, y); y += 44; }); y += 10; }); });
const rulesT = poster('ข้อตกลงของห้องเรา', ['ฟังเมื่อเพื่อนพูด', 'ช่วยเหลือและให้กำลังใจกัน', 'พูดจาสุภาพทั้งในห้องและในแชต', 'ทำผิดพลาดได้ แล้วเรียนรู้ต่อ', 'ส่งงานตรงเวลา'], '#bae6fd', '#0369a1', '🤝');
const mindT = poster('ฉันยังทำไม่ได้… “ยัง”', ['ความพยายามทำให้สมองเติบโต', 'ความผิดพลาดคือส่วนหนึ่งของการเรียนรู้', 'ถามเมื่อไม่เข้าใจ คือความกล้า', 'เปรียบเทียบกับตัวเองเมื่อวาน'], '#fde68a', '#b45309', '🌱');
const calmSignT = ctex(512, 160, (g, w, h) => { g.fillStyle = '#ede9fe'; rr(g, 0, 0, w, h, 30); g.fill(); g.fillStyle = '#6d28d9'; g.font = `700 56px ${FONT}`; g.textAlign = 'center'; g.fillText('🫧 ' + T('มุมสงบใจ'), w / 2, 100); });
const exitT = ctex(256, 96, (g, w, h) => { g.fillStyle = '#16a34a'; rr(g, 0, 0, w, h, 18); g.fill(); g.fillStyle = '#fff'; g.font = `700 46px ${FONT}`; g.textAlign = 'center'; g.fillText(T('ทางออก'), w / 2, 64); });
const plateT = (no, name) => ctex(256, 72, (g, w, h) => { g.fillStyle = '#ffffff'; rr(g, 0, 0, w, h, 14); g.fill(); g.strokeStyle = '#cbd5e1'; g.lineWidth = 4; g.stroke(); g.fillStyle = '#0b2545'; g.font = `600 34px ${FONT}`; g.textAlign = 'center'; g.fillText(`${no}. ${name}`, w / 2, 48, 236); });
// ต้นไม้ของห้อง
const leafM = M('#22c55e', { roughness: .5 }), leafD = M('#15803d', { roughness: .5 }), flowerM = M('#f43f5e', { roughness: .4 }), stemM = M('#65a30d');
let leaves = new THREE.Group(), plantG = null;
const growPlant = st => { leaves.clear(); const s = .35 + st * .2, hgt = .3 + st * .32; const stem = new THREE.Mesh(new THREE.CylinderGeometry(.03 + st * .01, .05 + st * .012, hgt, 8), stemM); stem.position.y = hgt / 2; stem.castShadow = true; leaves.add(stem);
  const n = 3 + st * 3; for (let i = 0; i < n; i++) { const a = i * 2.4, r = .12 + (i / n) * .25 * s * 2, y = hgt * (.35 + .65 * i / n); const l = new THREE.Mesh(new THREE.SphereGeometry(.12 + st * .025, 10, 8), i % 2 ? leafM : leafD); l.scale.set(1.3, .55, .8); l.position.set(Math.cos(a) * r, y, Math.sin(a) * r); l.rotation.y = -a; l.castShadow = true; leaves.add(l); }
  if (st >= 3) for (let i = 0; i < st * 2; i++) { const a = i * 1.9 + .5, f = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), flowerM); f.position.set(Math.cos(a) * .3 * s, hgt * (.7 + (i % 3) * .1), Math.sin(a) * .3 * s); leaves.add(f); } };
const potPlant = (x, z, s = 1) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); RG.add(g); const p = new THREE.Mesh(new THREE.CylinderGeometry(.28, .22, .45, 16), M('#e7e5e4')); p.position.y = .22; p.castShadow = true; g.add(p);
  for (let i = 0; i < 7; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.2, 10, 8), i % 2 ? leafM : leafD); const a = i * .9; l.scale.set(.7, 1.4, .5); l.position.set(Math.cos(a) * .14, .7 + (i % 3) * .14, Math.sin(a) * .14); l.rotation.set(Math.cos(a) * .4, 0, Math.sin(a) * .4); l.castShadow = true; g.add(l); } return g; };
// ลูกบอล ลูกโลก กริ่ง (สร้างครั้งเดียว ย้ายตำแหน่งตามห้อง)
const ballT = ctex(256, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#e0202e' : '#0ea5e9'; g.beginPath(); g.arc(i * 34 + 16, (i % 2) * 60 + 34, 16, 0, 7); g.fill(); } });
const ball = new THREE.Mesh(new THREE.SphereGeometry(.22, 24, 16), M('#ffffff', { map: ballT, roughness: .45 })); ball.castShadow = true; scene.add(ball); const bv = new THREE.Vector3();
const globeT = ctex(512, 256, (g, w, h) => { g.fillStyle = '#38bdf8'; g.fillRect(0, 0, w, h); g.fillStyle = '#4ade80'; for (const [x, y, rx, ry] of [[90, 90, 60, 40], [130, 170, 30, 50], [260, 80, 50, 30], [290, 150, 40, 60], [400, 100, 70, 45], [430, 190, 30, 20]]) { g.beginPath(); g.ellipse(x, y, rx, ry, .4, 0, 7); g.fill(); } });
const globe = new THREE.Group(); scene.add(globe); { const st = new THREE.Mesh(new THREE.BoxGeometry(.06, .2, .06), metal); st.position.y = .1; globe.add(st); }
const ball3 = new THREE.Mesh(new THREE.SphereGeometry(.2, 32, 16), M('#ffffff', { map: globeT, roughness: .4 })); ball3.position.y = .38; ball3.rotation.z = .4; ball3.castShadow = true; globe.add(ball3);
const bell = new THREE.Mesh(new THREE.SphereGeometry(.11, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#facc15', { metalness: .8, roughness: .25 })); bell.castShadow = true; scene.add(bell);
let lightsOn = true, TH = THEMES.bright;
const setLights = on => { lightsOn = on; hemi.intensity = on ? TH.hemi : .45; sun.intensity = on ? TH.sun : .7; lampM.emissiveIntensity = on ? 1.2 : .05; scene.background.set(on ? TH.bg : '#9fb7cc'); };

// ---------- สร้างห้องตามรูปแบบโต๊ะ บรรยากาศ และของตกแต่ง ----------
const dispose = o => o.traverse(m => { if (m.isSprite) return; if (!m.geometry?.userData.shared) m.geometry?.dispose(); if (m.material && !m.userData.keep && !m.material.userData?.keep) [].concat(m.material).forEach(x => { if (![leafM, leafD, flowerM, stemM, metal, lampM].includes(x)) x.dispose(); }); });
// ---------- รอบ 9: ประเภทห้อง พื้น สีผนัง ของตกแต่ง ป้ายห้อง และสื่อบนผนัง ----------
const SCN = { class: { floor: 'wood' }, lab: { floor: 'tile', th: { wall: '#f4f8fb', side: '#e3eef6', accent: '#0891b2' } }, library: { floor: 'carpet', th: { wall: '#fbf6ee', side: '#f1e6d4', accent: '#b45309', desk: '#c89463' } },
  art: { floor: 'mat', th: { wall: '#fffaf2', side: '#fde9d4', accent: '#db2777' } }, music: { floor: 'carpet', th: { wall: '#f6f3ff', side: '#e9e3fb', accent: '#7c3aed' } }, garden: { floor: 'grass', th: { wall: '#e6f6ff', side: '#dff3e4', accent: '#16a34a', bg: '#cdeeff' } } };
const tint = (hex, k) => { const c = new THREE.Color(hex); const h = {}; c.getHSL(h); c.setHSL(h.h, h.s, Math.max(0, Math.min(1, h.l + k))); return '#' + c.getHexString(); };
const FLT = {}; const floorTex = k => FLT[k] ||= (() => { const t = ctex(512, 512, (g, w, h) => {
  if (k === 'tile') { g.fillStyle = '#eef2f6'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#f8fafc' : '#e2e8f0'; g.fillRect(i * 128 + 2, j * 128 + 2, 124, 124); } }
  else if (k === 'carpet') { g.fillStyle = '#9db7d1'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '30,58,95'},${Math.random() * .12})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }
  else if (k === 'grass') { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#7cc46a'); gr.addColorStop(1, '#5fae55'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 7000; i++) { g.strokeStyle = `rgba(${Math.random() < .5 ? '40,110,40' : '170,220,120'},${.25 + Math.random() * .3})`; const x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 4, y - 6 - Math.random() * 6); g.stroke(); } }
  else { const cols = ['#fca5a5', '#fde68a', '#86efac', '#93c5fd', '#c4b5fd', '#fdba74']; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = cols[(i * 3 + j * 2) % cols.length]; g.fillRect(i * 128, j * 128, 128, 128); g.strokeStyle = 'rgba(0,0,0,.08)'; g.lineWidth = 4; g.strokeRect(i * 128, j * 128, 128, 128); } }
}); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; })();
const wrapTxt = (g, txt, maxW) => { const seg = window.Intl?.Segmenter ? [...new Intl.Segmenter('th', { granularity: 'word' }).segment(txt)].map(x => x.segment) : [...txt]; const lines = []; let cur = '';
  for (const w of seg) { if (w === '\n') { lines.push(cur); cur = ''; continue; } if (g.measureText(cur + w).width > maxW && cur) { lines.push(cur); cur = w.trimStart(); } else cur += w; } if (cur) lines.push(cur); return lines; };
const PCOL = [['#0ea5e9', '#ffffff'], ['#e0202e', '#ffffff'], ['#16a34a', '#ffffff'], ['#f59e0b', '#1f2937'], ['#7c3aed', '#ffffff'], ['#0f172a', '#facc15'], ['#fdf2f8', '#9d174d'], ['#f8fafc', '#0f172a']];
const textPoster = (m, w = 512, h = 384) => ctex(w, h, (g) => { const [bg, fg] = PCOL[m.c || 0]; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; let y = 64;
  if (m.t) { g.font = `700 40px ${FONT}`; for (const l of wrapTxt(g, m.t, w - 60).slice(0, 2)) { g.fillText(l, w / 2, y); y += 48; } y += 8; g.fillRect(w / 2 - 60, y - 24, 120, 4); y += 20; }
  g.font = `500 30px ${FONT}`; const ls = wrapTxt(g, m.b || '', w - 60).slice(0, Math.floor((h - y) / 38)); for (const l of ls) { g.fillText(l, w / 2, y); y += 38; } });
const wmUrl = i => TEACH ? `/api/rooms/${ROOM}/w/wm/${i}` : `/api/w/${encodeURIComponent(KEY)}/wm/${i}`;
const extras = ({ HW, HD, H, W, D, dec, wins, WW, PX, BY, BHm, BWm, SC, MEDIA, A }) => {
  const sc = CFG.scene || 'class';
  // ของประจำห้องตามประเภท วางชิดผนังหน้าต่างใต้ขอบหน้าต่าง (ไม่บังทางเดิน)
  const along = (fn, step = 3.2) => { for (let z = -HD + 3.2; z < HD - 2.6; z += step) fn(-HW + .42, z); };
  if (sc === 'lab') { const bench = M('#e2e8f0', { roughness: .35 }), top = M('#334155', { roughness: .25 }), glass = ['#38bdf8', '#4ade80', '#f472b6', '#facc15'];
    along((x, z) => { box(.7, .9, 2.4, bench, x, .45, z); box(.78, .05, 2.5, top, x, .92, z); solid(x, z, .8, 2.5);
      for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, .22, 14), new THREE.MeshStandardMaterial({ color: glass[i], transparent: true, opacity: .75, roughness: .1 })); b.position.set(x + (i % 2 ? .12 : -.12), 1.06, z - .9 + i * .55); RG.add(b); }
      const ms = new THREE.Group(); ms.position.set(x, .95, z + .9); RG.add(ms); box(.18, .04, .22, top, 0, .02, 0, ms); box(.05, .3, .05, top, 0, .17, -.06, ms); const tb = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .22, 10), top); tb.position.set(0, .3, .02); tb.rotation.x = .4; ms.add(tb); }); }
  else if (sc === 'library') { const sh = M('#a0703f', { roughness: .6 }), cols = ['#e0202e', '#0ea5e9', '#facc15', '#16a34a', '#7c3aed', '#f97316'];
    along((x, z) => { box(.5, 1.15, 2.6, sh, x, .58, z); for (const y of [.32, .78]) { box(.46, .04, 2.5, M('#e9d5b7'), x + .02, y - .2, z); let zz = z - 1.15, k = 0; while (zz < z + 1.15) { const w = .07 + (k * 7 % 5) * .015; box(.3, .3 + (k * 3 % 4) * .03, w, M(cols[k % cols.length]), x + .04, y - .04, zz + w / 2); zz += w + .01; k++; } } solid(x, z, .6, 2.7); }, 3.4);
    for (const [x, z, c] of [[-HW + 1.6, HD - 3.6, '#f97316'], [-HW + 2.4, HD - 3.2, '#0ea5e9']]) { const bb = new THREE.Mesh(new THREE.SphereGeometry(.4, 16, 12), M(c, { roughness: 1 })); bb.scale.set(1, .55, 1); bb.position.set(x, .22, z); bb.castShadow = true; RG.add(bb); } }
  else if (sc === 'art') { const wd = M('#b07d4f', { roughness: .6 }), pal = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7'];
    along((x, z) => { const e = new THREE.Group(); e.position.set(x + .35, 0, z); e.rotation.y = Math.PI / 2; RG.add(e); for (const dx of [-.3, .3]) { const l = box(.04, 1.6, .04, wd, dx, .8, 0, e); l.rotation.z = dx > 0 ? -.08 : .08; } box(.04, 1.5, .04, wd, 0, .75, -.25, e);
      const cv = ctex(256, 200, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { g.fillStyle = pal[(i + Math.round(z)) % pal.length]; g.globalAlpha = .7; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 18 + Math.random() * 40, 0, 7); g.fill(); } g.globalAlpha = 1; });
      const c = plane(.8, .62, new THREE.MeshStandardMaterial({ map: cv, roughness: .8 }), 0, 1.25, .05, 0); e.remove(c); RG.remove(c); c.position.set(0, 1.25, .05); e.add(c); box(.86, .04, .1, wd, 0, .9, .05, e); solid(x + .35, z, .7, .9); }, 2.8);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.13, .11, .22, 16), M(pal[i])); b.position.set(-HW + 1.3 + i * .35, .11, HD - 3.4); RG.add(b); } }
  else if (sc === 'music') { const red = M('#dc2626', { roughness: .35 }), chrome = M('#cbd5e1', { metalness: .8, roughness: .25 }), dark = M('#1f2937', { roughness: .4 });
    const dr = new THREE.Group(); dr.position.set(-HW + 1.4, 0, -HD + 4); RG.add(dr); for (const [x, z, r, h] of [[0, 0, .32, .42], [.55, -.25, .2, .2], [-.5, -.25, .2, .2], [.3, .45, .22, .5]]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), red); d.position.set(x, .3 + h / 2, z); RG.add(d); dr.add(d); const sk = new THREE.Mesh(new THREE.CircleGeometry(r * .96, 20), M('#f8fafc')); sk.rotation.x = -Math.PI / 2; sk.position.set(x, .31 + h, z); dr.add(sk); }
    const cy = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .01, 20), M('#eab308', { metalness: .8, roughness: .3 })); cy.position.set(-.6, 1.05, .3); dr.add(cy); box(.02, .8, .02, chrome, -.6, .6, .3, dr); solid(-HW + 1.4, -HD + 4, 1.6, 1.4);
    A({ k: 'drum', x: -HW + 1.4, z: -HD + 4, r: 1.6, mesh: dr, label: 'ตีกลอง' });
    along((x, z) => { const xy = new THREE.Group(); xy.position.set(x + .1, 0, z); RG.add(xy); box(.5, .6, 1.4, dark, 0, .3, 0, xy); for (let i = 0; i < 8; i++) box(.4, .04, .14, M(`hsl(${i * 40},75%,55%)`), 0, .63, -.6 + i * .17, xy); solid(x + .1, z, .6, 1.5); A({ k: 'xylo', x: x + .9, z, r: 1.2, mesh: xy, label: 'เล่นระนาด' }); }, 6); }
  else if (sc === 'garden') { for (let z = -HD + 2.5; z < HD - 1.5; z += 2.6) { potPlant(-HW + .6, z, 1.15); potPlant(HW - .6, z + 1.3, .95); }
    const fl = ['#f472b6', '#facc15', '#fb7185', '#a78bfa']; for (let i = 0; i < 26; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), M(fl[i % 4])); f.position.set(-HW + .9 + Math.random() * .5, .1, -HD + 2 + Math.random() * (D - 3)); RG.add(f); }
    const mural = ctex(1024, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#bae6fd'); gr.addColorStop(1, '#e0f2fe'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#86c46e'; for (let x = 0; x < w; x += 90) { g.beginPath(); g.arc(x + 40, h + 10, 70 + (x % 3) * 18, Math.PI, 0); g.fill(); } g.fillStyle = '#fff'; for (const [x, y] of [[120, 60], [520, 40], [860, 70]]) { g.beginPath(); g.arc(x, y, 26, 0, 7); g.arc(x + 30, y - 10, 30, 0, 7); g.arc(x + 62, y, 24, 0, 7); g.fill(); } });
    plane(W - .2, 1.1, new THREE.MeshBasicMaterial({ map: mural }), 0, H - .6, HD - .02, Math.PI).material.userData = {}; }
  // ของตกแต่งเพิ่ม
  if (dec.has('lights')) { const cols = ['#fde047', '#f472b6', '#60a5fa', '#4ade80', '#fb923c'], bm = cols.map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6 }));
    const ring = (x1, z1, x2, z2) => { const n = Math.max(6, Math.round(Math.hypot(x2 - x1, z2 - z1) / .45)); for (let i = 0; i <= n; i++) { const t = i / n, b = new THREE.Mesh(new THREE.SphereGeometry(.045, 8, 6), bm[i % bm.length]); b.position.set(x1 + (x2 - x1) * t, H - .25 - Math.sin(t * Math.PI * (n / 6)) ** 2 * .18, z1 + (z2 - z1) * t); RG.add(b); } };
    ring(-HW + .15, -HD + .15, HW - .15, -HD + .15); ring(-HW + .15, HD - .15, HW - .15, HD - .15); ring(-HW + .15, -HD + .15, -HW + .15, HD - .15); ring(HW - .15, -HD + .15, HW - .15, HD - .15); }
  if (dec.has('bunting')) { const cols = ['#e0202e', '#0ea5e9', '#facc15', '#16a34a', '#a855f7'], n = Math.round(W / .5); for (let i = 0; i < n; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(.16, .3, 3), M(cols[i % 5], { side: THREE.DoubleSide })); const t = (i + .5) / n; f.position.set(-HW + W * t, H - .45 - Math.sin(t * Math.PI) * .25, -HD + 1.2 + (i % 2) * .02); f.rotation.set(Math.PI, 0, 0); f.scale.z = .15; RG.add(f); } }
  if (dec.has('rug')) { const rug = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(6, W * .4), 2.2), M('#ffffff', { map: ctex(512, 192, (g, w, h) => { g.fillStyle = TH.accent; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.fillRect(14, 14, w - 28, h - 28); g.fillStyle = TH.accent; g.globalAlpha = .18; for (let x = 30; x < w - 30; x += 40) for (let y = 30; y < h - 30; y += 40) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } }), roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, .012, -HD + 2.9); RG.add(rug); }
  // ป้ายชื่อห้องเหนือกระดาน
  const ban = (CFG.banner || '').trim(); if (ban) { const bt = ctex(1024, 128, (g, w, h) => { g.fillStyle = TH.accent; rr(g, 4, 4, w - 8, h - 8, 40); g.fill(); g.fillStyle = '#fff'; g.font = `700 64px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; let f = 64; while (g.measureText(ban).width > w - 80 && f > 30) { f -= 4; g.font = `700 ${f}px ${FONT}`; } g.fillText(ban, w / 2, h / 2 + 4); });
    const bw = Math.min(4.2, BWm * .62), bh = bw / 8, by = Math.min(H - bh / 2 - .08, BY + BHm / 2 + .36 + bh / 2); plane(bw, bh, new THREE.MeshBasicMaterial({ map: bt, transparent: true }), 0, by, -HD + .47); }
  // สื่อบนผนัง: ช่องระหว่างหน้าต่าง แล้วมุมผนังหน้า
  const slots = []; for (let i = 1; i < wins; i++) slots.push({ x: -HW + .04, z: -HD + D * i / wins, ry: Math.PI / 2 }); const fx = PX + 1.55; if (fx + .7 < HW - .4) { slots.push({ x: fx, z: -HD + .04, ry: 0 }); slots.push({ x: -fx, z: -HD + .04, ry: 0 }); }
  MEDIA.slice(0, slots.length).forEach((m, i) => { const sl = slots[i], g = new THREE.Group(); g.position.set(sl.x, 0, sl.z); g.rotation.y = sl.ry; RG.add(g); const pw = 1.35, ph = 1.0;
    box(pw + .1, ph + .1, .04, M(TH.accent, { roughness: .4 }), 0, 2.2, 0, g); const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .6 }), pm = plane(pw, ph, mat, 0, 0, 0, 0); RG.remove(pm); pm.position.set(0, 2.2, .03); g.add(pm);
    if (m.k === 'text') mat.map = textPoster(m); else { mat.map = ctex(256, 190, (g2, w, h) => { g2.fillStyle = '#f1f5f9'; g2.fillRect(0, 0, w, h); g2.fillStyle = '#94a3b8'; g2.font = `600 22px ${FONT}`; g2.textAlign = 'center'; g2.fillText(m.k === 'yt' ? '▶ YouTube' : m.k === 'link' ? '🔗' : '🖼️', w / 2, h / 2); });
      new THREE.TextureLoader().load(wmUrl(i), t => { t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.needsUpdate = true; }); if (m.k === 'yt') { const pl = new THREE.Mesh(new THREE.CircleGeometry(.16, 24), new THREE.MeshBasicMaterial({ color: '#e0202e' })); pl.position.set(0, 2.2, .045); g.add(pl); } }
    if (m.t && m.k !== 'text') { const lt = ctex(512, 72, (g2, w, h) => { g2.fillStyle = 'rgba(15,23,42,.85)'; rr(g2, 0, 0, w, h, 18); g2.fill(); g2.fillStyle = '#fff'; g2.font = `600 32px ${FONT}`; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(m.t.length > 26 ? m.t.slice(0, 25) + '…' : m.t, w / 2, h / 2 + 2); }); const lb = plane(pw, pw / 7, new THREE.MeshBasicMaterial({ map: lt, transparent: true }), 0, 0, 0, 0); RG.remove(lb); lb.position.set(0, 2.2 - ph / 2 - .16, .03); g.add(lb); }
    const wx = sl.x + Math.sin(sl.ry) * 1.3, wz = sl.z + Math.cos(sl.ry) * 1.3; A({ k: 'media', i, m, x: wx, z: wz, r: 1.8, far: 1, mesh: g, label: m.t || (m.k === 'text' ? 'อ่านป้าย' : 'ดูสื่อ') }); });
  window.__w3x = { slots: slots.length, media: Math.min(MEDIA.length, slots.length), scene: sc };
};
const buildRoom = () => {
  dispose(RG); RG.clear(); colliders = []; rings = []; acts = []; fade = []; seats = [];
  const SC = SCN[CFG.scene] || SCN.class; TH = { ...(THEMES[CFG.theme] || THEMES.bright), ...(SC.th || {}) }; if (/^#[0-9a-f]{6}$/i.test(CFG.wall || '')) TH = { ...TH, wall: CFG.wall, side: tint(CFG.wall, -.06) }; const n = Math.max(1, CFG.roster.length || 1), dec = new Set(CFG.decor || []), MEDIA = CFG.media || [], WW = MEDIA.length ? 1.5 : 2.3;
  PLAN = LY.plan(CFG.layout, n); W = PLAN.W; D = PLAN.D; BX = W / 2 - .6; BZ = D / 2 - .6; const HW = W / 2, HD = D / 2, H = W >= 20 ? 4.6 : 4, BWm = Math.min(10, Math.max(6.3, W * .42)), BHm = BWm * 720 / 1920, BY = .95 + BHm / 2; BOARD = { w: BWm, h: BHm, y: BY, z: -HD + .1 }; seatMap = new Map();
  const fk = CFG.floor && CFG.floor !== 'auto' ? CFG.floor : SC.floor, ftex = fk === 'wood' ? wood : floorTex(fk); ftex.repeat.set(W / (fk === 'wood' ? 5.5 : 4), D / (fk === 'wood' ? 5.5 : 4));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M('#ffffff', { map: ftex, roughness: fk === 'tile' ? .3 : fk === 'grass' || fk === 'carpet' ? .95 : .55 })); floor.material.userData = {}; floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.userData.floor = 1; RG.add(floor); FLOOR = floor;
  const wallM = M(TH.wall, { roughness: .9 }), sideM = M(TH.side, { roughness: .9 });
  [[0, -HD, 0, W, wallM], [0, HD, Math.PI, W, wallM], [-HW, 0, Math.PI / 2, D, sideM], [HW, 0, -Math.PI / 2, D, sideM]].forEach(([x, z, r, w, m]) => { const p = plane(w, H, m, x, H / 2, z, r); p.receiveShadow = true; });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M('#ffffff')); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; RG.add(ceil);
  const baseM = M('#5d6b7d'); box(W, .14, .04, baseM, 0, .07, -HD + .02); box(W, .14, .04, baseM, 0, .07, HD - .02); box(.04, .14, D, baseM, -HW + .02, .07, 0); box(.04, .14, D, baseM, HW - .02, .07, 0);
  box(W, .08, .03, M(TH.accent), 0, 1.1, -HD + .02); box(.03, .08, D, M(TH.accent), -HW + .02, 1.1, 0); box(.03, .08, D, M(TH.accent), HW - .02, 1.1, 0);
  for (let x = -HW + 3; x < HW - 1; x += 4) for (let z = -HD + 3; z < HD - 1; z += 5) { const l = new THREE.Mesh(new THREE.BoxGeometry(1.8, .05, .5), lampM); l.position.set(x, H - .03, z); RG.add(l); }
  sun.position.set(-HW - 3, 11, 4); sun.target.position.set(0, 0, 0); Object.assign(sun.shadow.camera, { left: -HW - 2, right: HW + 2, top: HD + 2, bottom: -HD - 2, near: 1, far: 40 }); sun.shadow.camera.updateProjectionMatrix(); sun.color.set(TH.sc);
  // หน้าต่าง (แสงธรรมชาติ)
  const frameM = M('#ffffff', { roughness: .4 }), wins = Math.max(3, Math.floor(D / 4));
  for (let i = 0; i < wins; i++) { const z = -HD + D * (i + .5) / wins; plane(WW, 1.7, new THREE.MeshBasicMaterial({ map: sky }), -HW + .02, 2.25, z, Math.PI / 2);
    box(.1, .1, WW + .2, frameM, -HW + .05, 1.35, z); box(.1, .1, WW + .2, frameM, -HW + .05, 3.15, z); box(.1, 1.9, .1, frameM, -HW + .05, 2.25, z - WW / 2 - .05); box(.1, 1.9, .1, frameM, -HW + .05, 2.25, z + WW / 2 + .05); box(.08, 1.8, .06, frameM, -HW + .05, 2.25, z); box(.22, .06, WW + .2, frameM, -HW + .1, 1.3, z);
    if (CFG.theme === 'calm') { const cur = M('#f8fafc', { transparent: true, opacity: .8, side: THREE.DoubleSide }); plane(.5, 2.1, cur, -HW + .12, 2.2, z - WW / 2 - .15, Math.PI / 2); plane(.5, 2.1, cur, -HW + .12, 2.2, z + WW / 2 + .15, Math.PI / 2); }
    if (TH.plants >= 2 && dec.has('plants')) potPlant(-HW + .45, z + (i % 2 ? .6 : -.6), .55).position.y = 0; }
  // กระดาน นาฬิกา
  box(BWm + .3, BHm + .25, .08, M('#c3ced9', { metalness: .6, roughness: .3 }), 0, BY, -HD + .05);
  const board = plane(BWm, BHm, new THREE.MeshStandardMaterial({ map: boardT, roughness: .35 }), 0, BY, -HD + .1); board.material.userData.keep = 1;
  box(BWm + .1, .07, .2, M('#c3ced9', { metalness: .6, roughness: .3 }), 0, BY - BHm / 2 - .14, -HD + .16);
  // จอฉายสื่อ: ม้วนลงหน้ากระดานเมื่อครูเปิดสื่อ
  const scr = new THREE.Group(); scr.position.set(0, BY + BHm / 2 + .24, -HD + .34); RG.add(scr); box(BWm + .45, .17, .2, M('#e2e8f0', { metalness: .45, roughness: .35 }), 0, 0, 0, scr);
  const sgeo = new THREE.PlaneGeometry(BWm * .97, BHm * 1.04); sgeo.translate(0, -BHm * 1.04 / 2 - .09, 0); const sm = new THREE.Mesh(sgeo, new THREE.MeshBasicMaterial({ map: screenT, toneMapped: false })); sm.material.userData.keep = 1; scr.add(sm);
  SCREEN = { m: sm, k: SCREEN.k }; sm.scale.y = Math.max(.001, SCREEN.k); sm.visible = SCREEN.k > .01;
  const clock = new THREE.Mesh(new THREE.CircleGeometry(.36, 40), new THREE.MeshBasicMaterial({ map: clockT, transparent: true })); clock.position.set(Math.min(HW - .7, BWm / 2 + .85), Math.min(H - .5, BY + BHm / 2 - .15), -HD + .03); RG.add(clock);
  const PX = Math.min(HW - .9, BWm / 2 + 2.05);
  if (dec.has('rules')) plane(1.2, 1.6, new THREE.MeshStandardMaterial({ map: rulesT, roughness: .7 }), PX, 2.1, -HD + .03);
  if (dec.has('mindset')) plane(1.2, 1.6, new THREE.MeshStandardMaterial({ map: mindT, roughness: .7 }), -PX, 2.1, -HD + .03);
  // โต๊ะครู
  const woodM = M('#c89463', { roughness: .5 }), woodD = M('#9c6b3f', { roughness: .55 }), tz = -HD + 2.1, DX = -Math.min(HW - 2.4, BWm / 2 + .1);
  box(2.6, .1, 1.05, woodM, DX, .88, tz); box(2.5, .8, .06, woodD, DX, .45, tz + .48); box(.06, .82, 1, woodD, DX - 1.25, .43, tz); box(.06, .82, 1, woodD, DX + 1.25, .43, tz); solid(DX, tz, 2.7, 1.15);
  globe.position.set(DX - .8, .93, tz); bell.position.set(DX + .8, .93, tz);
  // โต๊ะและเก้าอี้นักเรียน ครบตามจำนวน พร้อมป้ายชื่อ (ใช้ InstancedMesh ให้ลื่นแม้ห้องใหญ่)
  const nD = PLAN.desks.length, topG = new THREE.BoxGeometry(.9, .05, .58), legG = new THREE.BoxGeometry(.045, .74, .045), seatG = new THREE.BoxGeometry(.44, .05, .42), backG = new THREE.BoxGeometry(.44, .42, .05);
  const tops = new THREE.InstancedMesh(topG, M(TH.desk, { roughness: .45 }), nD), legs = new THREE.InstancedMesh(legG, metal, nD * 8), cs = new THREE.InstancedMesh(seatG, M('#ffffff', { roughness: .5 }), nD), cb = new THREE.InstancedMesh(backG, M('#ffffff', { roughness: .5 }), nD);
  [tops, legs, cs, cb].forEach(m => { m.castShadow = m.receiveShadow = true; RG.add(m); });
  const o = new THREE.Object3D(), col = new THREE.Color(); let li = 0;
  const put = (mesh, i, x, y, z, ry, sy = 1) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(1, sy, 1); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); };
  PLAN.desks.forEach((d, i) => { const s = PLAN.seats[i], fx = Math.sin(s.ry), fz = Math.cos(s.ry), rx = Math.cos(s.ry), rz = -Math.sin(s.ry);
    put(tops, i, d.x, .76, d.z, d.ry); for (const [a, b] of [[-.4, -.24], [.4, -.24], [-.4, .24], [.4, .24]]) put(legs, li++, d.x + rx * a + fx * b, .37, d.z + rz * a + fz * b, d.ry);
    const cx = s.x - fx * .05, cz = s.z - fz * .05; put(cs, i, cx, .46, cz, s.ry); put(cb, i, cx - fx * .22, .7, cz - fz * .22, s.ry); for (const [a, b] of [[-.19, -.18], [.19, -.18], [-.19, .18], [.19, .18]]) put(legs, li++, cx + rx * a + fx * b, .22, cz + rz * a + fz * b, s.ry, .6);
    col.set(TH.chairs[i % TH.chairs.length]); cs.setColorAt(i, col); cb.setColorAt(i, col);
    rings.push({ x: d.x, z: d.z, r: .4 }); const ro = CFG.roster[i];
    if (ro) { const pt = plateT(ro[1], ro[2]); const pm = new THREE.MeshBasicMaterial({ map: pt, transparent: true }); for (const side of [1, -1]) { const p = plane(.34, .095, pm, d.x + fx * .27 * side, .83, d.z + fz * .27 * side, s.ry + (side > 0 ? 0 : Math.PI)); p.renderOrder = 1; } }
    seats.push({ x: s.x, z: s.z, ry: s.ry, i, pid: ro?.[0] }); if (ro) seatMap.set(ro[0], seats[seats.length - 1]);
    acts.push({ k: 'sit', x: s.x - fx * .3, z: s.z - fz * .3, r: .75, label: ro?.[0] === myId ? 'นั่งที่ของฉัน' : 'นั่งที่โต๊ะ', seat: seats[seats.length - 1] }); });
  tops.instanceMatrix.needsUpdate = legs.instanceMatrix.needsUpdate = cs.instanceMatrix.needsUpdate = cb.instanceMatrix.needsUpdate = true; legs.count = li;
  // ผนังขวา: ประตู สวิตช์ไฟ ดาวประจำสัปดาห์ บอร์ดความรู้สึก
  const dz = -HD + 1.6, door = new THREE.Group(); door.position.set(HW - .04, 0, dz); RG.add(door); box(.06, 2.3, 1.15, M('#a16207', { roughness: .45 }), 0, 1.15, 0, door); box(.12, .06, .06, M('#cbd5e1', { metalness: .7, roughness: .3 }), -.06, 1.1, .42, door);
  plane(.7, .26, new THREE.MeshBasicMaterial({ map: exitT }), HW - .03, 2.6, dz, -Math.PI / 2).material.userData.keep = 1;
  const sw = box(.04, .26, .18, M('#f8fafc'), HW - .03, 1.35, dz + 1.3); box(.03, .1, .05, M('#0ea5e9'), HW - .06, 1.37, dz + 1.3);
  const sz = -HD + 4.6; box(.06, 1.62, 1.36, M('#d4a017', { metalness: .7, roughness: .25 }), HW - .04, 2.05, sz); const starB = plane(1.2, 1.45, new THREE.MeshStandardMaterial({ map: starT, roughness: .5 }), HW - .08, 2.05, sz, -Math.PI / 2); starB.material.userData.keep = 1;
  const mz = Math.max(sz + 2.6, Math.min(HD - 4.4, 0.4)); box(.06, 1.75, 2.5, M('#8b5e34'), HW - .04, 1.9, mz); const moodB = plane(2.35, 1.6, new THREE.MeshStandardMaterial({ map: moodT, roughness: .8 }), HW - .08, 1.9, mz, -Math.PI / 2); moodB.material.userData.keep = 1;
  // ผนังหลัง: ชั้นหนังสือ มุมอ่าน ผนังผลงาน เปียโน มุมสงบใจ ต้นไม้ของห้อง
  const shelf = new THREE.Group(); shelf.position.set(-HW + 4.2, 0, HD - .3); RG.add(shelf); box(2.4, 2, .45, M('#b07d4f'), 0, 1, 0, shelf);
  for (const y of [.35, .95, 1.55]) { box(2.25, .05, .42, M('#e9d5b7'), 0, y - .2, .02, shelf); let x = -1.05; while (x < 1.0) { const w = .07 + ((x * 100) % 7 + 7) % 7 * .012, h = .32 + ((x * 37) % 5 + 5) % 5 * .03; box(w, h, .3, M(['#e0202e', '#0ea5e9', '#facc15', '#16a34a', '#7c3aed', '#f97316', '#f1f5f9'][Math.floor((x + 2) * 13) % 7]), x + w / 2, y - .17 + h / 2, -.03, shelf); x += w + .015; } }
  solid(-HW + 4.2, HD - .3, 2.5, .6); fade.push(shelf);
  if (dec.has('reading')) { const rug = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), M('#ffffff', { map: ctex(512, 512, (g) => { for (let i = 7; i > 0; i--) { g.fillStyle = ['#fde68a', '#bae6fd', '#fecaca', '#bbf7d0', '#fde68a', '#bae6fd', '#fecaca'][i - 1]; g.beginPath(); g.arc(256, 256, i * 36, 0, 7); g.fill(); } }) })); rug.rotation.x = -Math.PI / 2; rug.position.set(-HW + 4, .012, HD - 2.4); rug.receiveShadow = true; RG.add(rug);
    for (const [x, c] of [[-1, '#f97316'], [.9, '#0ea5e9']]) { const cu = new THREE.Mesh(new THREE.SphereGeometry(.32, 16, 10), M(c, { roughness: .9 })); cu.scale.set(1, .45, 1); cu.position.set(-HW + 4 + x, .14, HD - 2.4); cu.castShadow = true; RG.add(cu); } }
  const pg = new THREE.Group(); pg.position.set(-HW + 1, 0, HD - 1.1); RG.add(pg); plantG = pg; const pot = new THREE.Mesh(new THREE.CylinderGeometry(.42, .32, .6, 24), M('#c2410c', { roughness: .6 })); pot.position.y = .3; pot.castShadow = true; pg.add(pot);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(.4, 24), M('#5b3a1e')); soil.rotation.x = -Math.PI / 2; soil.position.y = .59; pg.add(soil); leaves = new THREE.Group(); leaves.position.y = .6; pg.add(leaves); growPlant(plantInfo.stage); solid(-HW + 1, HD - 1.1, .95, .95); fade.push(pg);
  const piano = new THREE.Group(); piano.position.set(HW - 5.2, 0, HD - .45); RG.add(piano); const pk = M('#111827', { roughness: .2, metalness: .3 });
  box(1.7, 1.05, .55, pk, 0, .55, 0, piano); box(1.6, .06, .28, M('#f8fafc', { roughness: .3 }), 0, .8, -.38, piano); for (let i = 0; i < 10; i++) if (i % 7 !== 2 && i % 7 !== 6) box(.07, .05, .16, pk, -.72 + i * .16 + .08, .84, -.44, piano); box(1.7, .5, .05, pk, 0, 1.3, .2, piano); solid(HW - 5.2, HD - .45, 1.8, .9); fade.push(piano);
  if (dec.has('gallery')) { const gx1 = -HW + 6, gx2 = HW - 6.8, ids = CFG.gallery || [], k = Math.min(ids.length || 4, Math.max(2, Math.floor((gx2 - gx1) / 1.2)));
    for (let i = 0; i < k; i++) { const x = gx1 + (gx2 - gx1) * (i + .5) / k, y = i % 2 ? 2.4 : 2.0; box(1, .8, .04, M(TH.accent), x, y, HD - .03); const id = ids[i];
      const mat = new THREE.MeshBasicMaterial({ color: '#ffffff' }); plane(.9, .7, mat, x, y, HD - .06, Math.PI);
      if (id) new THREE.TextureLoader().load(TEACH ? `/file/${id}` : `/api/w/${encodeURIComponent(KEY)}/gimg/${id}`, t => { t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.needsUpdate = true; });
      else { mat.map = ctex(256, 200, (g, w, h) => { g.fillStyle = '#f1f5f9'; g.fillRect(0, 0, w, h); g.fillStyle = '#94a3b8'; g.font = `600 22px ${FONT}`; g.textAlign = 'center'; g.fillText(T('ผลงานของเรา'), w / 2, h / 2); }); } }
    const gt = ctex(512, 96, (g, w, h) => { g.fillStyle = TH.accent; rr(g, 0, 0, w, h, 20); g.fill(); g.fillStyle = '#fff'; g.font = `700 44px ${FONT}`; g.textAlign = 'center'; g.fillText('🖼️ ' + T('ผนังผลงานของเรา'), w / 2, 64); });
    plane(1.8, .34, new THREE.MeshBasicMaterial({ map: gt, transparent: true }), (gx1 + gx2) / 2, 3.1, HD - .04, Math.PI); }
  if (dec.has('calm')) { const cx = HW - 1.9, cz = HD - 1.9, cg = new THREE.Group(); cg.position.set(cx, 0, cz); RG.add(cg); fade.push(cg);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40), M('#ddd6fe', { roughness: .95 })); rug.rotation.x = -Math.PI / 2; rug.position.y = .013; cg.add(rug);
    for (const [x, z, c] of [[-.6, .2, '#a78bfa'], [.5, -.4, '#93c5fd'], [.4, .6, '#f9a8d4']]) { const bb = new THREE.Mesh(new THREE.SphereGeometry(.42, 18, 12), M(c, { roughness: 1 })); bb.scale.set(1, .6, 1); bb.position.set(x, .24, z); bb.castShadow = true; cg.add(bb); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.16, 16, 12), new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fde68a', emissiveIntensity: 1.4 })); lamp.position.set(.95, .9, .9); cg.add(lamp); box(.04, .8, .04, metal, .95, .4, .9, cg);
    plane(1.4, .44, new THREE.MeshBasicMaterial({ map: calmSignT, transparent: true }), HW - .03, 2.4, cz, -Math.PI / 2).material.userData.keep = 1;
    acts.push({ k: 'breath', x: cx - .3, z: cz - .3, r: 1.7, label: 'มุมสงบใจ: หายใจช้า ๆ' }); }
  if (dec.has('plants')) { potPlant(HW - .6, -HD + .6, .9); potPlant(-HW + .6, -HD + .6, .9); if (TH.plants >= 3) { potPlant(-HW + .6, 0, .8); potPlant(HW - .6, HD - 4, .8); } }
  if (CFG.theme === 'creative') { const cols = ['#e0202e', '#facc15', '#16a34a', '#0ea5e9', '#8b5cf6', '#f97316']; for (let z = -HD + 2; z < HD - 1; z += 3) for (let x = -HW + .5; x < HW; x += .7) { const f = new THREE.Mesh(new THREE.ConeGeometry(.18, .34, 3), M(cols[Math.abs(Math.floor(x * 3 + z)) % 6])); f.position.set(x, 3.6, z); f.rotation.x = Math.PI; f.rotation.y = Math.PI / 6; RG.add(f); } }
  solid(-HW + 1, HD - 1.1, .95, .95);
  // จุดที่ใช้งานได้
  const A = (o) => { acts.push(o); if (o.mesh) o.mesh.traverse(m => m.userData.act = o); return o; };
  extras({ HW, HD, H, W, D, dec, wins, WW, PX, BY, BHm, BWm, SC, MEDIA, A });
  A({ k: 'board', x: 0, z: -HD + 1.3, r: Math.max(2.2, BWm / 2), mesh: board, far: 1, label: TEACH ? 'เขียนกระดาน' : 'ดูกระดานใกล้ ๆ' }); A({ k: 'screen', x: 0, z: -HD + 1.3, r: .01, mesh: sm, far: 1, label: 'ดูจอ' }); A({ k: 'mood', x: HW - 1.4, z: mz, r: 2, mesh: moodB, label: 'บอร์ดความรู้สึก' }); A({ k: 'star', x: HW - 1.4, z: sz, r: 2, mesh: starB, label: 'ดาวประจำสัปดาห์' });
  A({ k: 'plant', x: -HW + 1.8, z: HD - 1.9, r: 1.6, mesh: pg, label: 'รดน้ำต้นไม้' }); A({ k: 'shelf', x: -HW + 4.2, z: HD - 1.1, r: 1.6, mesh: shelf, label: 'ชั้นหนังสือ' }); A({ k: 'piano', x: HW - 5.2, z: HD - 1.3, r: 1.6, mesh: piano, label: 'เล่นเปียโน' });
  A({ k: 'bell', x: DX + .8, z: tz + .9, r: 1.2, mesh: bell, label: 'กดกริ่ง' }); A({ k: 'globe', x: DX - .8, z: tz + .9, r: 1.2, mesh: globe, label: 'หมุนลูกโลก' }); if (!TEACH) A({ k: 'help', x: DX, z: tz + .9, r: 1, label: 'ขอความช่วยเหลือจากครู' });
  A({ k: 'lights', x: HW - 1, z: dz + 1.3, r: 1.1, mesh: sw, label: 'เปิดปิดไฟ' }); A({ k: 'door', x: HW - .9, z: dz, r: .9, mesh: door, label: 'ออกจากห้อง' }); A({ k: 'ball', x: 0, z: 0, r: 1.1, mesh: ball, label: 'เตะบอล', dyn: () => ball.position });
  fade.push(door); ball.position.set(-HW + 3, .22, 0); bv.set(0, 0, 0);
  scene.background.set(TH.bg); hemi.intensity = TH.hemi; sun.intensity = TH.sun; setLights(lightsOn); drawBoard(); drawScreen(); drawStar(); drawMoodBoard(); drawClock();
};
let FLOOR = null;

// ---------- ตัวละคร: แต่งตัวได้ ท่าทางและสีหน้าแบบเรียลไทม์ ----------
const SKIN = ['#fde2cf', '#f6cfb0', '#e8b48c', '#cf9468', '#a86b45'], HAIRC = ['#1b1512', '#3b2a20', '#6b4423', '#c89b5e', '#2f4f8f', '#d16ba5', '#6d4bb3'], TOPC = ['#e0202e', '#0ea5e9', '#16a34a', '#f59e0b', '#7c3aed', '#db2777', '#0f172a', '#f8fafc'];
const LOOKS = { hr: ['สั้นเกรียน', 'สั้นมีหน้าม้า', 'ยาวตรง', 'บ็อบ', 'แกละสองข้าง', 'หางม้า', 'ตั้งชี้', 'หยิกฟู'], top: { uni: 'ชุดนักเรียน', pe: 'ชุดพละ', scout: 'ชุดลูกเสือ', hoodie: 'เสื้อฮู้ด', tee: 'เสื้อยืด' }, bot: { shorts: 'กางเกงขาสั้น', pants: 'กางเกงขายาว', skirt: 'กระโปรง' },
  acc: { none: ['ไม่ใส่', 0], glasses: ['แว่นตา', 0], cap: ['หมวกแก๊ป', 0], band: ['ที่คาดผม', 0], bow: ['โบว์', 0], flower: ['มงกุฎดอกคำแสด', 2], cat: ['หูแมว', 3], phones: ['หูฟัง', 4], crown: ['มงกุฎทอง', 5] }, g: { m: 'ชาย', f: 'หญิง', x: 'ไม่ระบุ' } };
// สีหน้า: วาดลงผืนผ้าใบแล้วแปะหน้าศีรษะ
const faceCache = new Map();
const faceTex = (ex, blink) => { const k = ex + (blink ? '_b' : ''); if (faceCache.has(k)) return faceCache.get(k);
  const t = ctex(256, 256, (g) => { g.lineCap = 'round'; g.lineJoin = 'round'; const L = 88, Rx = 168, Y = 118, ink = '#2b1d16';
    const eye = (x, kind) => { g.fillStyle = ink; g.strokeStyle = ink; g.lineWidth = 9;
      if (kind === 'closed' || blink) { g.beginPath(); g.moveTo(x - 16, Y + 2); g.quadraticCurveTo(x, Y + 10, x + 16, Y + 2); g.stroke(); return; }
      if (kind === 'arc') { g.beginPath(); g.moveTo(x - 17, Y + 8); g.quadraticCurveTo(x, Y - 12, x + 17, Y + 8); g.stroke(); return; }
      if (kind === 'heart') { g.fillStyle = '#e0202e'; g.beginPath(); g.moveTo(x, Y + 16); g.bezierCurveTo(x - 30, Y - 4, x - 12, Y - 24, x, Y - 8); g.bezierCurveTo(x + 12, Y - 24, x + 30, Y - 4, x, Y + 16); g.fill(); return; }
      if (kind === 'line') { g.beginPath(); g.moveTo(x - 15, Y + 2); g.lineTo(x + 15, Y + 2); g.stroke(); return; }
      const big = kind === 'big'; g.beginPath(); g.ellipse(x, Y, big ? 17 : 13, big ? 22 : 18, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 5, Y - 7, big ? 6 : 5, 0, 7); g.fill(); g.beginPath(); g.arc(x - 5, Y + 6, 2.5, 0, 7); g.fill(); };
    const brow = (x, a, dy = 0) => { g.strokeStyle = ink; g.lineWidth = 7; g.beginPath(); g.moveTo(x - 16, Y - 34 + dy + a * 8); g.lineTo(x + 16, Y - 34 + dy - a * 8); g.stroke(); };
    const blush = (o = .45) => { g.fillStyle = `rgba(251,113,133,${o})`; for (const x of [L - 26, Rx + 26]) { g.beginPath(); g.ellipse(x, Y + 34, 20, 11, 0, 0, 7); g.fill(); } };
    const mouth = kind => { g.strokeStyle = '#7f1d1d'; g.fillStyle = '#9f1239'; g.lineWidth = 7; const mx = 128, my = 176;
      if (kind === 'smile') { g.beginPath(); g.moveTo(mx - 20, my - 4); g.quadraticCurveTo(mx, my + 14, mx + 20, my - 4); g.stroke(); }
      else if (kind === 'open') { g.beginPath(); g.moveTo(mx - 26, my - 8); g.quadraticCurveTo(mx, my + 34, mx + 26, my - 8); g.closePath(); g.fill(); g.fillStyle = '#fb7185'; g.beginPath(); g.ellipse(mx, my + 10, 11, 6, 0, 0, 7); g.fill(); }
      else if (kind === 'o') { g.beginPath(); g.ellipse(mx, my + 2, 11, 14, 0, 0, 7); g.fill(); }
      else if (kind === 'frown') { g.beginPath(); g.moveTo(mx - 20, my + 8); g.quadraticCurveTo(mx, my - 8, mx + 20, my + 8); g.stroke(); }
      else if (kind === 'flat') { g.beginPath(); g.moveTo(mx - 16, my + 2); g.lineTo(mx + 16, my + 2); g.stroke(); }
      else if (kind === 'wave') { g.beginPath(); g.moveTo(mx - 20, my); for (let i = 0; i < 4; i++) g.quadraticCurveTo(mx - 15 + i * 10, my + (i % 2 ? 8 : -8), mx - 10 + i * 10, my); g.stroke(); }
      else if (kind === 'side') { g.beginPath(); g.moveTo(mx - 4, my + 2); g.quadraticCurveTo(mx + 12, my + 8, mx + 24, my - 4); g.stroke(); } };
    const F = { neutral: () => { eye(L); eye(Rx); mouth('smile'); blush(.25); }, happy: () => { eye(L, 'arc'); eye(Rx, 'arc'); mouth('open'); blush(); }, laugh: () => { eye(L, 'closed'); eye(Rx, 'closed'); brow(L, -.4, 4); brow(Rx, .4, 4); mouth('open'); blush(.55); },
      love: () => { eye(L, 'heart'); eye(Rx, 'heart'); mouth('open'); blush(.6); }, wow: () => { eye(L, 'big'); eye(Rx, 'big'); brow(L, 0, -10); brow(Rx, 0, -10); mouth('o'); }, wink: () => { eye(L, 'arc'); eye(Rx); mouth('smile'); blush(); },
      sad: () => { eye(L); eye(Rx); brow(L, .6); brow(Rx, -.6); mouth('frown'); }, cry: () => { eye(L, 'closed'); eye(Rx, 'closed'); brow(L, .6); brow(Rx, -.6); mouth('frown'); g.fillStyle = 'rgba(56,189,248,.85)'; for (const x of [L, Rx]) { g.beginPath(); g.ellipse(x, Y + 34, 7, 18, 0, 0, 7); g.fill(); } },
      sleepy: () => { eye(L, 'line'); eye(Rx, 'line'); mouth('o'); }, angry: () => { eye(L); eye(Rx); brow(L, -.8, 6); brow(Rx, .8, 6); mouth('flat'); }, shy: () => { eye(L, 'arc'); eye(Rx, 'arc'); mouth('wave'); blush(.8); }, think: () => { eye(L); eye(Rx); brow(L, 0, -6); brow(Rx, .3, 2); mouth('side'); } };
    (F[ex] || F.neutral)(); });
  faceCache.set(k, t); return t; };
const EXPR = { wave: 'happy', wai: 'happy', bow: 'neutral', clap: 'happy', cheer: 'laugh', thumbs: 'wink', heart: 'love', laugh: 'laugh', think: 'think', hand: 'happy', point: 'happy', shrug: 'think', jump: 'happy', dance: 'happy', dance2: 'laugh', sad: 'sad', cry: 'cry', shy: 'shy', wow: 'wow', sleep: 'sleepy' };
const moodFace = m => ({ 1: 'happy', 2: 'neutral', 3: 'neutral', 4: 'sad', 5: 'sad' }[m] || 'neutral');
// ภาพหัวสัตว์เลี้ยง (ตัวละครที่ฟักได้) ลอยข้างตัว
const petCache = new Map(), petTex = new Map();
const petCanvas = code => { if (!headImg.complete || !headImg.naturalWidth) return null; const key = code || 'c1'; if (petCache.has(key)) return petCache.get(key);
  const c = document.createElement('canvas'); c.width = 262; c.height = 233; const g = c.getContext('2d'), ch = code === 'teacher' ? GM.byCode('c12') : GM.byCode(code); if (ch.f && 'filter' in g) g.filter = ch.f; g.drawImage(headImg, 0, 0, 262, 233); g.filter = 'none'; petCache.set(key, c);
  if (ch.acc) { const svg = (GM.head(ch.code, 10).match(/<svg class="kc-acc"[\s\S]*?<\/svg>/) || [''])[0].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/ class="kc-acc"| aria-hidden="true"/g, ''); const im = new Image(); im.onload = () => { g.drawImage(im, 0, 0, 262, 233); if (petTex.get(key)) petTex.get(key).needsUpdate = true; }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }
  return c; };
const petTexture = code => { const k = code || 'c1'; if (petTex.has(k)) return petTex.get(k); const c = petCanvas(code); if (!c) return null; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; petTex.set(k, t); return t; };
const sprite = (tex, h) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); const a = tex.image.width / tex.image.height; s.scale.set(h * a, h, 1); return s; };
const tagTex = p => ctex(512, 120, (g, w) => { const txt = p.teacher ? tname(p.name) : `${p.no}. ${p.name}`, lv = p.teacher ? '' : `Lv.${p.lv || 1}`; g.font = `600 46px ${FONT}`; const tw = Math.min(400, g.measureText(txt).width), bw = tw + (lv ? 96 : 0) + 56, x = (w - bw) / 2;
  rr(g, x, 14, bw, 84, 42); g.fillStyle = p.teacher ? 'rgba(254,243,199,.96)' : p.id === myId ? 'rgba(224,242,254,.96)' : 'rgba(255,255,255,.92)'; g.fill(); g.lineWidth = 5; g.strokeStyle = p.teacher ? '#f59e0b' : p.id === myId ? '#0ea5e9' : '#cbd5e1'; g.stroke();
  g.fillStyle = '#0b2545'; g.fillText(txt, x + 28, 72, 400); if (lv) { rr(g, x + 28 + tw + 12, 34, 84, 44, 22); g.fillStyle = '#fde68a'; g.fill(); g.fillStyle = '#7c2d12'; g.font = `700 28px ${FONT}`; g.fillText(lv, x + 28 + tw + 22, 66); } });
const emojiCache = new Map(); const emojiTex = (e, size = 128) => { const k = e + size; if (!emojiCache.has(k)) emojiCache.set(k, ctex(size, size, (g, w, h) => { g.font = `${Math.round(size * .78)}px ${EMOJI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, w / 2, h / 2 + 6); })); return emojiCache.get(k); };
const bubbleTex = (text, teacher) => { const c = document.createElement('canvas').getContext('2d'); c.font = `500 40px ${FONT}`; const lines = wrap(c, text, 560).slice(0, 3), w = Math.min(640, Math.max(...lines.map(l => c.measureText(l).width)) + 60), h = lines.length * 52 + 56;
  return ctex(w, h + 24, (g) => { rr(g, 4, 4, w - 8, h - 8, 30); g.fillStyle = teacher ? '#fffbeb' : '#ffffff'; g.fill(); g.lineWidth = 5; g.strokeStyle = teacher ? '#f59e0b' : '#7dd3fc'; g.stroke(); g.beginPath(); g.moveTo(w / 2 - 18, h - 6); g.lineTo(w / 2, h + 20); g.lineTo(w / 2 + 18, h - 6); g.fillStyle = teacher ? '#fffbeb' : '#fff'; g.fill(); g.fillStyle = '#0b2545'; g.font = `500 40px ${FONT}`; lines.forEach((l, i) => g.fillText(l, 30, 66 + i * 52)); }); };
const GEO = { head: new THREE.SphereGeometry(.3, 32, 22), face: new THREE.SphereGeometry(.303, 32, 20, Math.PI / 2 - .95, 1.9, Math.PI / 2 - .78, 1.45), hair: new THREE.SphereGeometry(.322, 28, 16, 0, Math.PI * 2, 0, Math.PI * .5), torso: new THREE.CapsuleGeometry(.22, .3, 6, 16), upper: new THREE.CapsuleGeometry(.065, .17, 4, 10), fore: new THREE.CapsuleGeometry(.058, .17, 4, 10), hand: new THREE.SphereGeometry(.068, 12, 10), thigh: new THREE.CapsuleGeometry(.085, .2, 4, 10), shin: new THREE.CapsuleGeometry(.075, .2, 4, 10), shoe: new THREE.BoxGeometry(.13, .08, .22), hit: new THREE.BoxGeometry(.8, 1.9, .8) };
// โครงตัวละคร: ข้อต่อไหล่ ศอก สะโพก เข่า หมุนได้ เพื่อทำท่าทางเหมือนคนจริง
const buildBody = (p, look) => { const L = look || {}, teacher = !!p.teacher, body = new THREE.Group(), sc = teacher ? 1.1 : 1, fem = L.g === 'f', masc = L.g === 'm';
  const skin = M(SKIN[L.sk ?? 1], { roughness: .55 }), hairM = M(HAIRC[L.hc ?? 0], { roughness: .5 }), tc = TOPC[L.tc ?? 1];
  const topCol = { uni: '#ffffff', pe: tc, scout: '#b59b6d', hoodie: tc, tee: tc }[L.top || 'uni'], botCol = L.top === 'scout' ? '#8b7448' : L.top === 'pe' ? '#1e293b' : '#1f2a44';
  const shirt = M(teacher && L.top === 'uni' ? '#1e3a8a' : topCol, { roughness: .6 }), pants = M(botCol, { roughness: .7 }), shoeM = M('#0f172a', { roughness: .5 }), sock = M('#ffffff');
  body.scale.setScalar(sc); const J = {};
  const torso = new THREE.Mesh(GEO.torso, shirt); torso.position.y = .87; torso.scale.set(masc ? 1.08 : fem ? .94 : 1, 1, .9); torso.castShadow = true; body.add(torso);
  if (L.top === 'uni' || !L.top) { const col = new THREE.Mesh(new THREE.TorusGeometry(.12, .025, 6, 16, Math.PI), M('#ffffff')); col.position.set(0, 1.1, .1); col.rotation.set(Math.PI / 2.4, 0, Math.PI); body.add(col);
    if (fem) { const bow = new THREE.Mesh(new THREE.ConeGeometry(.06, .12, 4), M('#1e3a8a')); bow.position.set(0, 1.06, .21); bow.rotation.z = Math.PI / 2; body.add(bow); const b2 = bow.clone(); b2.rotation.z = -Math.PI / 2; b2.position.x = .0; body.add(b2); }
    else { const tie = new THREE.Mesh(new THREE.BoxGeometry(.05, .16, .02), M(teacher ? '#e0202e' : '#1e3a8a')); tie.position.set(0, .98, .215); body.add(tie); }
    const em = new THREE.Mesh(new THREE.CircleGeometry(.03, 12), M('#0ea5e9')); em.position.set(.1, 1.0, .21); body.add(em); }
  if (L.top === 'scout') { const sc2 = new THREE.Mesh(new THREE.ConeGeometry(.12, .22, 3), M('#dc2626')); sc2.position.set(0, 1.0, .19); sc2.rotation.set(-.2, 0, Math.PI); body.add(sc2); }
  if (L.top === 'hoodie') { const hood = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), shirt); hood.position.set(0, 1.1, -.17); hood.rotation.x = -1.2; body.add(hood); }
  if (L.top === 'pe') { const st = new THREE.Mesh(new THREE.TorusGeometry(.225, .015, 6, 24), M('#ffffff')); st.position.y = .98; st.rotation.x = Math.PI / 2; body.add(st); }
  // ขา
  const leg = side => { const hip = new THREE.Group(); hip.position.set(side * .1, .62, 0); body.add(hip); const th = new THREE.Mesh(GEO.thigh, L.bot === 'pants' ? pants : L.bot === 'shorts' ? pants : skin); th.position.y = -.14; th.castShadow = true; hip.add(th);
    if (L.bot === 'shorts') { th.scale.set(1.15, .75, 1.15); th.position.y = -.1; const sk2 = new THREE.Mesh(GEO.thigh, skin); sk2.scale.set(.85, .6, .85); sk2.position.y = -.2; hip.add(sk2); }
    const knee = new THREE.Group(); knee.position.y = -.29; hip.add(knee); const sh = new THREE.Mesh(GEO.shin, L.bot === 'pants' ? pants : skin); sh.position.y = -.14; sh.castShadow = true; knee.add(sh);
    if (L.bot !== 'pants') { const so = new THREE.Mesh(new THREE.CylinderGeometry(.078, .078, .1, 10), sock); so.position.y = -.25; knee.add(so); }
    const shoe = new THREE.Mesh(GEO.shoe, shoeM); shoe.position.set(0, -.31, .04); shoe.castShadow = true; knee.add(shoe); return [hip, knee]; };
  [J.hipP, J.kneeP] = leg(1); [J.hipN, J.kneeN] = leg(-1);
  if (L.bot === 'skirt') { const sk = new THREE.Mesh(new THREE.CylinderGeometry(.2, .32, .3, 18, 1, true), M('#1e3a8a', { side: THREE.DoubleSide, roughness: .8 })); sk.position.y = .56; sk.castShadow = true; body.add(sk); }
  else { const pv = new THREE.Mesh(new THREE.CylinderGeometry(.21, .2, .14, 16), pants); pv.position.y = .63; body.add(pv); }
  // แขน
  const arm = side => { const sh = new THREE.Group(); sh.position.set(side * (masc ? .3 : .27), 1.07, 0); body.add(sh); const up = new THREE.Mesh(GEO.upper, shirt); up.position.y = -.12; up.castShadow = true; sh.add(up);
    const el = new THREE.Group(); el.position.y = -.25; sh.add(el); const fo = new THREE.Mesh(GEO.fore, L.top === 'hoodie' || teacher ? shirt : skin); fo.position.y = -.11; fo.castShadow = true; el.add(fo); const hd = new THREE.Mesh(GEO.hand, skin); hd.position.y = -.24; el.add(hd);
    const th = new THREE.Mesh(new THREE.CapsuleGeometry(.02, .05, 3, 6), skin); th.position.set(side * -.05, -.2, .03); th.visible = false; el.add(th); return [sh, el, th]; };
  [J.shP, J.elP, J.thumbP] = arm(1); [J.shN, J.elN] = arm(-1);
  // ศีรษะ ใบหน้า ผม เครื่องประดับ
  const head = new THREE.Group(); head.position.y = 1.47; body.add(head); J.head = head; const hm = new THREE.Mesh(GEO.head, skin); hm.castShadow = true; head.add(hm);
  for (const x of [-.29, .29]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(.06, 10, 8), skin); ear.position.set(x, -.02, 0); head.add(ear); }
  const faceM = new THREE.MeshBasicMaterial({ map: faceTex('neutral'), transparent: true, depthWrite: false }); faceM.userData.keep = 1; const face = new THREE.Mesh(GEO.face, faceM); face.renderOrder = 2; head.add(face); J.face = face;
  const hr = L.hr ?? 1, cap = new THREE.Mesh(GEO.hair, hairM); cap.rotation.x = -.32; cap.position.set(0, .03, -.03); cap.castShadow = true; head.add(cap);
  const hb = (geo, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => { const m = new THREE.Mesh(geo, hairM); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.x = rx; m.castShadow = true; head.add(m); return m; };
  if (hr === 1 || hr === 3 || hr === 2) hb(new THREE.SphereGeometry(.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, .13, .17, 1.35, .55, .7, .6);
  if (hr === 2) hb(new THREE.BoxGeometry(.56, .6, .14), 0, -.18, -.22, 1, 1, 1, .08);
  if (hr === 3) { hb(new THREE.SphereGeometry(.2, 14, 10), -.22, -.08, -.02, .7, 1.1, 1); hb(new THREE.SphereGeometry(.2, 14, 10), .22, -.08, -.02, .7, 1.1, 1); hb(new THREE.SphereGeometry(.24, 14, 10), 0, -.06, -.16, 1.2, 1, .8); }
  if (hr === 4) for (const x of [-.34, .34]) { hb(new THREE.SphereGeometry(.09, 10, 8), x, .08, -.06); hb(new THREE.CapsuleGeometry(.08, .26, 4, 8), x * 1.08, -.16, -.08); }
  if (hr === 5) { hb(new THREE.SphereGeometry(.08, 10, 8), 0, .12, -.3); hb(new THREE.CapsuleGeometry(.08, .34, 4, 8), 0, -.12, -.36, 1, 1, 1, .25); }
  if (hr === 6) for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const s = hb(new THREE.ConeGeometry(.07, .2, 6), Math.cos(a) * .15, .3, Math.sin(a) * .15 - .03); s.rotation.set(Math.sin(a) * .5, 0, -Math.cos(a) * .5); }
  if (hr === 7) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, b = (i % 3) * .3; hb(new THREE.SphereGeometry(.1, 10, 8), Math.cos(a) * .27 * Math.cos(b), .12 + Math.sin(b) * .2, Math.sin(a) * .27 * Math.cos(b) - .04); }
  if (hr === 0) cap.scale.set(.98, .9, .98);
  const accM = c => M(c, { roughness: .4, metalness: c === '#facc15' ? .7 : 0 }), acc = L.acc || 'none';
  if (acc === 'glasses') { const gm = M('#0f172a'); for (const x of [-.1, .1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.065, .012, 6, 18), gm); r.position.set(x, .01, .3); head.add(r); } const br = new THREE.Mesh(new THREE.BoxGeometry(.06, .012, .012), gm); br.position.set(0, .03, .31); head.add(br); }
  if (acc === 'cap') { const c1 = new THREE.Mesh(new THREE.SphereGeometry(.325, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), accM(tc)); c1.position.y = .05; head.add(c1); const brim = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .02, 20, 1, false, -Math.PI / 2, Math.PI), accM(tc)); brim.position.set(0, .07, .26); head.add(brim); }
  if (acc === 'band') { const b = new THREE.Mesh(new THREE.TorusGeometry(.3, .025, 6, 30, Math.PI), accM(tc)); b.position.set(0, .06, -.02); b.rotation.set(0, Math.PI / 2, Math.PI / 2 - .2); head.add(b); }
  if (acc === 'bow') for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(.07, .14, 4), accM('#f472b6')); c.position.set(.18 + s * .07, .27, .05); c.rotation.z = s * Math.PI / 2; head.add(c); }
  if (acc === 'flower') for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, f = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), accM(i % 2 ? '#e0202e' : '#f97316')); f.position.set(Math.cos(a) * .25, .2, Math.sin(a) * .25 - .02); head.add(f); }
  if (acc === 'cat') for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(.08, .16, 4), accM(HAIRC[L.hc ?? 0])); e.position.set(s * .17, .3, -.02); e.rotation.z = -s * .3; head.add(e); const i2 = new THREE.Mesh(new THREE.ConeGeometry(.045, .1, 4), accM('#fda4af')); i2.position.set(s * .17, .29, .01); i2.rotation.z = -s * .3; head.add(i2); }
  if (acc === 'phones') { const b = new THREE.Mesh(new THREE.TorusGeometry(.31, .022, 6, 24, Math.PI), accM('#0f172a')); b.rotation.z = 0; b.position.y = .02; head.add(b); for (const s of [-1, 1]) { const cp = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .06, 14), accM(tc)); cp.rotation.z = Math.PI / 2; cp.position.set(s * .31, .0, 0); head.add(cp); } }
  if (acc === 'crown') { const cr = new THREE.Mesh(new THREE.CylinderGeometry(.16, .14, .1, 6, 1, true), accM('#facc15')); cr.position.y = .32; head.add(cr); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, sp = new THREE.Mesh(new THREE.ConeGeometry(.03, .08, 4), accM('#facc15')); sp.position.set(Math.cos(a) * .15, .4, Math.sin(a) * .15); head.add(sp); } }
  if (teacher && acc === 'none') { const gm = M('#0f172a'); for (const x of [-.1, .1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.065, .012, 6, 18), gm); r.position.set(x, .01, .3); head.add(r); } }
  J.body = body; J.sc = sc; return J; };
Object.values(GEO).forEach(g => g.userData.shared = 1);
const people = new Map(), hits = [];
const makeAv = p => { const g = new THREE.Group(); const J = buildBody(p, p.look);
  g.add(J.body); const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobT, transparent: true, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = .01; g.add(blob);
  const tag = sprite(tagTex(p), .3); tag.position.y = 2.08 * J.sc; g.add(tag);
  let pet = null; const pt = petTexture(p.teacher ? 'teacher' : p.pet); if (pt && (p.pet || p.teacher)) { pet = sprite(pt, .42); pet.position.set(.62, 1.55, 0); g.add(pet); }
  const hb = new THREE.Mesh(GEO.hit, new THREE.MeshBasicMaterial({ visible: false })); hb.position.y = .95; hb.userData.pid = p.id; g.add(hb); hits.push(hb);
  g.position.set(p.x, 0, p.z); g.rotation.y = p.ry || 0; scene.add(g);
  return { p, g, J, tag, pet, hb, tgt: new THREE.Vector3(p.x, 0, p.z), ry: p.ry || 0, a: p.a || 'idle', ph: Math.random() * 6, emo: null, emK: null, emT: 0, emDur: 0, face: null, faceT: 0, blinkT: 2 + Math.random() * 3, bub: null, bubT: 0, mood: null, pose: {} }; };
const restyle = (av, look) => { av.p.look = look; av.g.remove(av.J.body); dispose(av.J.body); av.J = buildBody(av.p, look); av.g.add(av.J.body); av.pose = {}; };
const setMood = (av, m) => { if (av.mood) { av.g.remove(av.mood); av.mood = null; } av.moodV = m || null; if (!m) return; av.mood = sprite(emojiTex(GM.MOOD[m][0]), .34); av.mood.position.y = 2.45 * av.J.sc; av.g.add(av.mood); };
const addP = p => { if (people.has(p.id)) return people.get(p.id); const av = makeAv(p); people.set(p.id, av); const m = MOODS.find(x => x.id === p.id); if (m) setMood(av, m.mood); return av; };
const delP = id => { const av = people.get(id); if (!av) return; scene.remove(av.g); dispose(av.g); hits.splice(hits.indexOf(av.hb), 1); people.delete(id); };
const online = () => { $('#online').textContent = T('ออนไลน์') + ' ' + people.size; };
const bubble = (id, text, teacher) => { const av = people.get(id); if (!av) return; if (av.bub) av.g.remove(av.bub); av.bub = sprite(bubbleTex(text, teacher), .5); av.bub.position.y = 2.66 * av.J.sc + (av.mood ? .3 : 0); av.g.add(av.bub); av.bubT = 6; };
const emote = (id, e) => { const av = people.get(id); if (!av) return; const face = e.startsWith('f_'); const em = face ? GM.FACE[e] : GM.EMO[e];
  if (av.emo) av.g.remove(av.emo); av.emo = sprite(emojiTex(em?.[0] || '✨'), .55); av.emo.position.y = 2.95; av.g.add(av.emo); av.emoT = 2.4;
  if (face) { av.face = e.slice(2); av.faceT = 7; } else { av.emK = e; av.emT = 0; av.emDur = /dance/.test(e) ? 7 : e === 'sleep' ? 6 : 3.2; av.face = EXPR[e]; av.faceT = av.emDur; }
  if (e === 'heart' || e === 'f_love') burst(av.g.position, '💖', 6); if (e === 'cheer') burst(av.g.position, '🎉', 8); if (e === 'sleep') burst(av.g.position, '💤', 3); };
// อนุภาค
const parts = [];
const burst = (pos, e, n = 10) => { const tx = emojiTex(e, 64); for (let i = 0; i < n; i++) { const s = sprite(tx, .28); s.position.set(pos.x, 1.5, pos.z); scene.add(s); parts.push({ s, v: new THREE.Vector3((Math.random() - .5) * 2.4, 2 + Math.random() * 1.6, (Math.random() - .5) * 2.4), t: 1.4 }); } };
const hearts = (from, to) => { const tx = emojiTex('💖', 64); for (let i = 0; i < 7; i++) { const s = sprite(tx, .3); s.position.set(from.x, 1.5, from.z); scene.add(s); parts.push({ s, from: from.clone(), to: to.clone(), t: 1.4 + i * .08, T: 1.4 + i * .08, arc: 1 + Math.random() }); } };

// ---------- ท่าทาง: คำนวณท่าเป้าหมายแล้วค่อย ๆ เปลี่ยน ให้นุ่มนวลเหมือนคนจริง ----------
const S = Math.sin, PI = Math.PI;
const poseOf = (av, moving, run, t) => { const P = { shPx: 0, shPz: .08, elP: -.15, shNx: 0, shNz: -.08, elN: -.15, hipP: 0, kneeP: 0, hipN: 0, kneeN: 0, bx: 0, by: 0, bz: 0, lift: 0, hx: 0, hy: 0, hz: 0, thumb: 0 };
  const ph = av.ph, br = S(performance.now() / 900 + ph) * .02;
  if (av.a === 'squat' || av.a === 'sneak') { const s = av.a === 'sneak' ? S(ph) * .3 : 0; Object.assign(P, { hipP: -1.35 - s, hipN: -1.35 + s, kneeP: 2.1, kneeN: 2.1, lift: -.36, bx: .32, shPx: -.6, shNx: -.6, elP: -.9, elN: -.9, hx: -.25 }); }
  else if (av.a === 'prone' || av.a === 'crawl') { const s = av.a === 'crawl' ? S(ph) : 0; Object.assign(P, { bx: 1.42, lift: .12, hx: -1.1, shPx: -2.7 + s * .5, shNx: -2.7 - s * .5, elP: -.2, elN: -.2, shPz: .25, shNz: -.25, hipP: s * .25, hipN: -s * .25, kneeP: .15 + Math.max(0, s) * .5, kneeN: .15 + Math.max(0, -s) * .5 }); }
  else if (av.a === 'sit') { Object.assign(P, { hipP: -1.45, hipN: -1.45, kneeP: 1.45, kneeN: 1.45, lift: -.17, shPx: -.75, shNx: -.75, elP: -.75, elN: -.75, shPz: -.05, shNz: .05 }); }
  else if (moving) { const a = run ? .85 : .55, s = S(ph); Object.assign(P, { hipP: -s * a, hipN: s * a, kneeP: Math.max(0, S(ph + PI / 2)) * a * 1.2, kneeN: Math.max(0, S(ph - PI / 2)) * a * 1.2, shPx: s * a * .9, shNx: -s * a * .9, elP: -.35 - (run ? .5 : 0), elN: -.35 - (run ? .5 : 0), lift: Math.abs(S(ph)) * (run ? .06 : .035), bx: run ? .12 : .03 }); }
  else { P.hx = br; P.lift = br * .3; }
  const k = av.emK; if (k && !moving && av.a !== 'sit' || (k && av.a === 'sit' && /wave|hand|clap|thumbs|cheer|think|point|heart/.test(k))) { const e = av.emT, f = Math.min(1, e * 4), q = x => x * f;
    switch (k) {
      case 'wave': P.shPz = q(2.5); P.shPx = 0; P.elP = q(0); P.shPz += S(e * 11) * .28 * f; P.hz = -.12; break;
      case 'hand': P.shPx = q(-2.95); P.shPz = q(.15); P.elP = -.1; break;
      case 'wai': P.shPx = q(-.55); P.shNx = q(-.55); P.shPz = q(-.42); P.shNz = q(.42); P.elP = q(-1.95); P.elN = q(-1.95); P.hx = q(.28); P.bx = q(.12); break;
      case 'bow': P.bx = q(.55 * Math.min(1, S(Math.min(e, 2.4) / 2.4 * PI) * 1.4)); P.hx = q(.2); P.shPx = q(.25); P.shNx = q(.25); break;
      case 'clap': { const c = S(e * 16) * .18; P.shPx = q(-1.1); P.shNx = q(-1.1); P.shPz = q(-.45 + c); P.shNz = q(.45 - c); P.elP = q(-.6); P.elN = q(-.6); break; }
      case 'cheer': P.shPz = q(2.6); P.shNz = q(-2.6); P.elP = q(-.2); P.elN = q(-.2); P.lift = Math.abs(S(e * 7)) * .25; P.hx = -.15; break;
      case 'thumbs': P.shPx = q(-1.15); P.elP = q(-1.1); P.shPz = q(-.15); P.thumb = 1; P.hz = .08; break;
      case 'heart': P.shPz = q(2.3); P.shNz = q(-2.3); P.elP = q(-.2); P.elN = q(-.2); P.shPx = q(-.35); P.shNx = q(-.35); P.hz = S(e * 3) * .12; break;
      case 'laugh': P.shPx = q(-.55); P.shNx = q(-.55); P.elP = q(-1.5); P.elN = q(-1.5); P.shPz = q(-.35); P.shNz = q(.35); P.hx = q(-.25) + S(e * 18) * .06; P.lift = Math.abs(S(e * 14)) * .05; P.bx = S(e * 14) * .05; break;
      case 'think': P.shPx = q(-1.05); P.shPz = q(-.25); P.elP = q(-2.25); P.shNx = q(-.3); P.shNz = q(.5); P.elN = q(-1.6); P.hz = q(.18); P.hy = q(.15); break;
      case 'point': P.shPx = q(-1.5); P.elP = 0; P.shPz = q(-.1); P.hy = q(-.1); break;
      case 'shrug': P.shPz = q(.5); P.shNz = q(-.5); P.elP = q(-1.5); P.elN = q(-1.5); P.shPx = q(-.25); P.shNx = q(-.25); P.hz = q(.2); P.lift = q(.02); break;
      case 'jump': { const j = Math.abs(S(e * 6)); P.lift = j * .55; P.shPz = 2.2 * j; P.shNz = -2.2 * j; P.hipP = P.hipN = -j * .5; P.kneeP = P.kneeN = j * .9; break; }
      case 'dance': { const d = S(e * 7); P.by = d * .6; P.bz = d * .1; P.shPz = 1.6 + d * .8; P.shNz = -1.6 + d * .8; P.elP = -.8; P.elN = -.8; P.lift = Math.abs(S(e * 7)) * .12; P.hipP = d * .3; P.hipN = -d * .3; P.kneeP = Math.max(0, d) * .5; P.kneeN = Math.max(0, -d) * .5; break; }
      case 'dance2': { const d = S(e * 9), u = S(e * 4.5); P.by = e * 3 % (PI * 2) * (Math.floor(e / 2) % 2 ? 1 : 0); P.shPz = u > 0 ? 2.6 : .4; P.shNz = u > 0 ? -.4 : -2.6; P.lift = Math.abs(d) * .2; P.hipP = d * .4; P.hipN = -d * .4; P.kneeP = Math.abs(d) * .6; P.kneeN = Math.abs(d) * .6; P.hz = d * .15; break; }
      case 'sad': P.hx = q(.45); P.bx = q(.12); P.shPz = q(.02); P.shNz = q(-.02); P.lift = q(-.02); break;
      case 'cry': P.shPx = q(-1.2); P.shNx = q(-1.2); P.shPz = q(-.35); P.shNz = q(.35); P.elP = q(-2.0); P.elN = q(-2.0); P.hx = q(.3) + S(e * 20) * .03; P.bx = q(.1); break;
      case 'shy': P.shPx = q(.35); P.shNx = q(.35); P.shPz = q(-.3); P.shNz = q(.3); P.elP = q(-.5); P.elN = q(-.5); P.hx = q(.3); P.hz = q(.2); P.by = S(e * 3) * .15; P.hipP = Math.max(0, S(e * 6)) * -.3; P.kneeP = Math.max(0, S(e * 6)) * .6; break;
      case 'wow': P.shPz = q(1.0); P.shNz = q(-1.0); P.elP = q(-.9); P.elN = q(-.9); P.shPx = q(-.4); P.shNx = q(-.4); P.hx = q(-.2); P.lift = e < .5 ? S(e / .5 * PI) * .25 : 0; break;
      case 'sleep': P.hx = q(.35); P.hz = q(.3) + S(e * 1.5) * .05; P.shPx = q(-.6); P.shNx = q(-.6); P.elP = q(-1.9); P.elN = q(-1.9); P.shPz = q(-.4); P.shNz = q(.4); break; } }
  return P; };
const animate = (av, dt, moving, run) => { av.ph += dt * (run ? 13 : 9) * (moving ? 1 : 0); const J = av.J; if (av.emK) { av.emT += dt; if (av.emT > av.emDur || moving) { av.emK = null; } }
  const P = poseOf(av, moving, run), k = 1 - Math.exp(-dt * 14), L = (o, prop, v) => { o[prop] += (v - o[prop]) * k; };
  L(J.shP.rotation, 'x', P.shPx); L(J.shP.rotation, 'z', P.shPz); L(J.elP.rotation, 'x', P.elP); L(J.shN.rotation, 'x', P.shNx); L(J.shN.rotation, 'z', P.shNz); L(J.elN.rotation, 'x', P.elN);
  L(J.hipP.rotation, 'x', P.hipP); L(J.kneeP.rotation, 'x', P.kneeP); L(J.hipN.rotation, 'x', P.hipN); L(J.kneeN.rotation, 'x', P.kneeN);
  L(J.body.rotation, 'x', P.bx); L(J.body.rotation, 'z', P.bz); L(J.body.rotation, 'y', P.by); L(J.body.position, 'y', P.lift); L(J.head.rotation, 'x', P.hx); L(J.head.rotation, 'y', P.hy); L(J.head.rotation, 'z', P.hz); J.thumbP.visible = P.thumb > 0;
  if (av.pet) { const pb = av.petY ??= av.pet.position.y, pf = av.a === 'prone' || av.a === 'crawl' ? .3 : av.a === 'squat' || av.a === 'sneak' ? .68 : 1; av.pet.position.y += (pb * pf - av.pet.position.y) * k; }
  if (av.tag) { const base = av.tagY ??= av.tag.position.y, f = av.a === 'prone' || av.a === 'crawl' ? .4 : av.a === 'squat' || av.a === 'sneak' ? .72 : 1; av.tag.position.y += (base * f - av.tag.position.y) * k; }
  // สีหน้า: ตามท่าทาง ตามอารมณ์ที่แชร์ไว้ และกะพริบตาเป็นระยะ
  if (av.faceT > 0) av.faceT -= dt; av.blinkT -= dt; const blink = av.blinkT < 0 && av.blinkT > -.13; if (av.blinkT < -.13) av.blinkT = 2.5 + Math.random() * 3.5;
  const ex = av.faceT > 0 && av.face ? av.face : av.a === 'sit' && false ? 'neutral' : moodFace(av.moodV), tex = faceTex(ex, blink && !['happy', 'laugh', 'sleepy', 'cry', 'shy'].includes(ex));
  if (J.face.material.map !== tex) J.face.material.map = tex;
  if (av.pet) av.pet.position.y = 1.55 + S(performance.now() / 500 + av.ph) * .07;
  if (av.emo) { av.emoT -= dt; av.emo.position.y = 2.95 + S(av.emoT * 4) * .06; av.emo.material.opacity = Math.min(1, av.emoT * 2); if (av.emoT <= 0) { av.g.remove(av.emo); av.emo = null; } }
  if (av.bubT > 0) { av.bubT -= dt; if (av.bub) av.bub.material.opacity = Math.min(1, av.bubT); if (av.bubT <= 0 && av.bub) { av.g.remove(av.bub); av.bub = null; } } };

// ---------- การควบคุม ----------
let stance = 'stand', jumpT = 0; const keys = new Set(); let camYaw = 0, camH = 3.0, camD = innerWidth < innerHeight ? 5.4 : 6.4, joy = { x: 0, y: 0 }, walkTo = null, pendingAct = null, sitting = false, editing = false;
const typing = () => document.activeElement?.matches('input,textarea,select');
addEventListener('keydown', e => { if (!$('#bd').hidden || !$('#th').hidden || $('#md').open) { keys.clear(); return; } if (typing()) { if (e.key === 'Escape') document.activeElement.blur(); return; } const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { keys.add(k); walkTo = null; if (k.startsWith('arrow')) e.preventDefault(); }
  if (k === 'e' && near) { e.preventDefault(); doAct(near); } if (k === ' ') { e.preventDefault(); doJump(); } if (k === 'c') setStance(stance === 'squat' ? 'stand' : 'squat'); if (k === 'z' || k === 'x') setStance(stance === 'prone' ? 'stand' : 'prone'); if (k === 'enter') { e.preventDefault(); openChat(true); $('#ci').focus(); } if (k === 'escape') closePanels(); if (/^[1-9]$/.test(k)) sendEmote(Object.keys(GM.EMO)[+k - 1]); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
{ const j = $('#joy'), kn = j.firstElementChild; let id = null, cx = 0, cy = 0; const end = () => { id = null; joy = { x: 0, y: 0 }; kn.style.transform = ''; };
  const move = e => { if (e.pointerId !== id) return; let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy), mx = 48; if (l > mx) { dx *= mx / l; dy *= mx / l; } kn.style.transform = `translate(${dx}px,${dy}px)`; joy = { x: dx / mx, y: -dy / mx }; };
  j.addEventListener('pointerdown', e => { id = e.pointerId; j.setPointerCapture(id); const r = j.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; walkTo = null; move(e); }); j.addEventListener('pointermove', move); j.addEventListener('pointerup', end); j.addEventListener('pointercancel', end); }
const ptrs = new Map(); let pinch = 0, downAt = 0, downXY = null;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 1) { downAt = performance.now(); downXY = { x: e.clientX, y: e.clientY }; } if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } ac(); });
cv.addEventListener('pointermove', e => { const o = ptrs.get(e.pointerId); if (!o) return; const dx = e.clientX - o.x, dy = e.clientY - o.y; o.x = e.clientX; o.y = e.clientY;
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); camD = Math.max(2.6, Math.min(12, camD * pinch / d)); pinch = d; return; }
  if (downXY && Math.hypot(e.clientX - downXY.x, e.clientY - downXY.y) > 6) { camYaw -= dx * .006; camH = Math.max(1.4, Math.min(8, camH + dy * .012)); } });
const up = e => { const was = ptrs.has(e.pointerId); ptrs.delete(e.pointerId); if (!was || ptrs.size) return; if (downXY && Math.hypot(e.clientX - downXY.x, e.clientY - downXY.y) < 7 && performance.now() - downAt < 450) tap(e.clientX, e.clientY); downXY = null; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); downXY = null; });
cv.addEventListener('wheel', e => { e.preventDefault(); camD = Math.max(2.6, Math.min(12, camD + e.deltaY * .004)); }, { passive: false });
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const tap = (x, y) => { if (editing) return; ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam);
  const h = ray.intersectObjects([...hits, ...acts.filter(a => a.mesh).map(a => a.mesh), FLOOR].filter(Boolean), true)[0]; if (!h) return; let o = h.object; while (o && !o.userData.pid && !o.userData.act && !o.userData.floor) o = o.parent; if (!o) return;
  if (o.userData.pid) return personCard(o.userData.pid);
  if (o.userData.act) { const a = o.userData.act; if (a.dyn) { const p = a.dyn(); a.x = p.x; a.z = p.z; } if (dist2(a) < a.r * a.r || a.far || LOCKED) return doAct(a); walkTo = new THREE.Vector3(a.x, 0, a.z); pendingAct = a; return; }
  if (LOCKED) return toast(T('ตอนนี้ครูกำลังสอน นั่งประจำที่ก่อนนะ'));
  walkTo = h.point.clone(); walkTo.y = 0; pendingAct = null; marker(walkTo); };
const mk = new THREE.Mesh(new THREE.RingGeometry(.18, .26, 32), new THREE.MeshBasicMaterial({ color: '#0ea5e9', transparent: true, opacity: .9, depthWrite: false })); mk.rotation.x = -Math.PI / 2; mk.visible = false; scene.add(mk); let mkT = 0;
const marker = p => { mk.position.set(p.x, .02, p.z); mk.visible = true; mkT = .8; };
const collide = (p, r = .3) => { p.x = Math.max(-BX, Math.min(BX, p.x)); p.z = Math.max(-BZ, Math.min(BZ, p.z));
  for (const c of colliders) { const cx = Math.max(c.x1, Math.min(p.x, c.x2)), cz = Math.max(c.z1, Math.min(p.z, c.z2)), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d < r) { if (d > 1e-4) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; } else { const o = [p.x - c.x1, c.x2 - p.x, p.z - c.z1, c.z2 - p.z], i = o.indexOf(Math.min(...o)); if (i === 0) p.x = c.x1 - r; else if (i === 1) p.x = c.x2 + r; else if (i === 2) p.z = c.z1 - r; else p.z = c.z2 + r; } } }
  for (const c of rings) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r * .8; if (d < m && d > 1e-4) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; } } return p; };

// ---------- ใช้สิ่งของในห้อง ----------
const dist2 = a => { const m = people.get(myId); return m ? (m.g.position.x - a.x) ** 2 + (m.g.position.z - a.z) ** 2 : 1e9; };
let near = null;
const nearest = () => { let best = null, bd = 1e9; for (const a of acts) { if (a.dyn) { const p = a.dyn(); a.x = p.x; a.z = p.z; } const d = dist2(a); if (d < a.r * a.r && d < bd) { bd = d; best = a; } } return best; };
const panel = (html, cls = '') => { const d = $('#pn'); d.className = cls; d.innerHTML = `<div class="st">${html}</div>`; if (!d.open) d.showModal(); return d; };
$('#pn').addEventListener('click', e => { const d = $('#pn'), r = d.getBoundingClientRect(), out = e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); if (e.target.closest('[data-x]') || out) d.close(); });
const head = t => `<div class="row sp"><h2>${t}</h2><button class="icon ghost" data-x aria-label="ปิด">✕</button></div>`;
const classLink = TEACH ? `/app#/r/${ROOM}` : `/s#/c/${KEY}`;
let ringT = 0, spin = 0;
const doAct = async a => { pendingAct = null; const me = people.get(myId); SFX.click();
  try {
    if (LOCKED && !['board', 'screen', 'help', 'mood', 'star'].includes(a.k)) return toast(T('ตอนนี้ครูกำลังสอน ตั้งใจเรียนก่อนนะ แล้วค่อยเล่นตอนพัก'));
    if (a.k === 'board') BD.open();
    else if (a.k === 'screen') { if (BD.state.media && BD.state.media.kind !== 'img') BD.theater(true); else BD.open(); }
    else if (a.k === 'mood') { const l = MOODS.filter(m => m.mood); panel(`${head('บอร์ดความรู้สึก')}${l.length ? `<div class="row" style="gap:6px">${l.map(m => `<span class="chip c-sil" translate="no">${GM.MOOD[m.mood][0]} ${m.no}. ${esc(m.name)}${TEACH && m.vis ? ' · ' + GM.VIS[m.vis][0] : ''}</span>`).join('')}</div>` : '<p class="mut">ยังไม่มีใครแชร์ความรู้สึกกับคุณวันนี้</p>'}<small class="mut">${TEACH ? 'ครูเห็นทุกคน เพื่อนเห็นเฉพาะที่เจ้าของเลือกแชร์' : 'แต่ละคนเลือกเองว่าจะให้ใครเห็น ข้อความถึงครูเป็นความลับเสมอ'}</small>${TEACH ? '' : `<a class="btn sky" href="${classLink}">แชร์ความรู้สึกของฉัน</a>`}`); }
    else if (a.k === 'star') { const s = CFG.star; panel(`${head('ดาวประจำสัปดาห์')}${s ? `<div class="row" style="gap:14px">${GM.head(s.pet, 80)}<div><b style="font:600 22px Prompt,sans-serif" translate="no">${s.no}. ${esc(s.name)}</b>${s.note ? `<p class="mut" translate="no">“${esc(s.note)}”</p>` : ''}</div></div>` : '<p class="mut">ครูยังไม่ได้เลือกดาวประจำสัปดาห์นี้</p>'}${s && !TEACH && 's' + s.id !== myId ? '<button class="go" data-kudo-star>💖 ส่งหัวใจแสดงความยินดี</button>' : ''}`).querySelector('[data-kudo-star]')?.addEventListener('click', () => sendKudo(s.no, 'smart')); }
    else if (a.k === 'plant') { if (TEACH) return panel(`${head('ต้นไม้ของห้อง')}<p>นักเรียนรดน้ำแล้ว ${plantInfo.n} ครั้ง · ขั้นที่ ${plantInfo.stage}/6</p>`); const r = await req('POST', `/api/s/${KEY}/water`); SFX.water(); toast(T('รดน้ำแล้ว! ต้นไม้ได้รับน้ำ') + ' ' + r.n + ' ' + T('ครั้ง')); }
    else if (a.k === 'shelf') panel(`${head('ชั้นหนังสือ')}<p>ประกาศ เอกสาร และสื่อจากครูอยู่ในหน้าวิชา</p><a class="btn sky" href="${classLink}">เปิดหน้าวิชา</a>`);
    else if (a.k === 'media') { const m = a.m, link = m.k === 'link' || m.k === 'yt' || m.k === 'img' ? m.u : null;
      panel(`${head(esc(m.t || T(m.k === 'text' ? 'ป้ายความรู้' : 'สื่อจากครู')))}${m.k === 'text' ? `<div class="wmt" style="background:${PCOL[m.c || 0][0]};color:${PCOL[m.c || 0][1]}" translate="no">${esc(m.b || '')}</div>` : `<img class="wmi" src="${wmUrl(a.i)}" alt="">`}
        ${link ? `<a class="btn sky" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${m.k === 'yt' ? '▶ ' + T('ดูวิดีโอ') : T('เปิดลิงก์')}</a>` : ''}`, 'wide'); }
    else if (a.k === 'drum') { const d = panel(`${head('กลองชุด')}<div class="keys">${[['ตูม', 70, 'sine'], ['แทก', 180, 'triangle'], ['ฉิ่ง', 900, 'square'], ['ฉาบ', 1400, 'sawtooth']].map(([n, f, w], i) => `<button data-d="${i}" data-f="${f}" data-w="${w}">${n}</button>`).join('')}</div>`); d.querySelectorAll('[data-d]').forEach(b => b.onpointerdown = () => tone(+b.dataset.f, b.dataset.w === 'sine' ? .35 : .12, b.dataset.w, .25)); }
    else if (a.k === 'xylo') { const d = panel(`${head('ระนาด')}<div class="keys">${['โด', 'เร', 'มี', 'ฟา', 'ซอล', 'ลา', 'ที', 'โด'].map((n, i) => `<button data-k="${i}" style="background:hsl(${i * 40},75%,88%)">${n}</button>`).join('')}</div>`); d.querySelectorAll('[data-k]').forEach(b => b.onpointerdown = () => tone([523, 587, 659, 698, 784, 880, 988, 1046][+b.dataset.k], .5, 'triangle', .2)); }
    else if (a.k === 'piano') { const d = panel(`${head('เปียโน')}<div class="keys">${['โด', 'เร', 'มี', 'ฟา', 'ซอล', 'ลา', 'ที', 'โด'].map((n, i) => `<button data-k="${i}">${n}</button>`).join('')}</div><small class="mut">เพื่อนในห้องได้ยินด้วยนะ</small>`); let last = 0; d.querySelectorAll('[data-k]').forEach(b => b.onpointerdown = () => { const k = +b.dataset.k; SFX.note(k); if (performance.now() - last > 120) { last = performance.now(); post('/act', { o: 'piano', k }).catch(() => {}); } }); }
    else if (a.k === 'bell') { SFX.bell(); ringT = 1; post('/act', { o: 'bell' }).catch(() => {}); }
    else if (a.k === 'globe') { spin = 3; post('/act', { o: 'globe' }).catch(() => {}); }
    else if (a.k === 'lights') { setLights(!lightsOn); post('/act', { o: 'lights', k: lightsOn ? 1 : 0 }).catch(() => {}); }
    else if (a.k === 'door') location.href = $('#back').href;
    else if (a.k === 'help') helpDlg();
    else if (a.k === 'breath') { panel(`${head('มุมสงบใจ')}<div id="breath"><div class="orb"></div><b id="bt">หายใจเข้า</b><small class="mut">ทำตามวงกลม: หายใจเข้า 4 วินาที กลั้น 4 วินาที หายใจออก 6 วินาที</small></div><small class="mut">รู้สึกไม่สบายใจ คุยกับครูได้เสมอที่โต๊ะครู หรือแท็บ ห้องเรา → อยากให้ครูช่วย</small>`); const bt = $('#bt'), t0 = performance.now(), loop = () => { if (!$('#pn').open || !$('#bt')) return; const s = ((performance.now() - t0) / 1000) % 14; bt.textContent = T(s < 4 ? 'หายใจเข้า' : s < 8 ? 'กลั้นไว้' : 'หายใจออกช้า ๆ'); requestAnimationFrame(loop); }; loop(); if (me) emote(myId, 'f_happy'); }
    else if (a.k === 'ball') { if (!me) return; const dx = ball.position.x - me.g.position.x, dz = ball.position.z - me.g.position.z, l = Math.hypot(dx, dz) || 1; kick(dx / l * 6, dz / l * 6); }
    else if (a.k === 'sit' && me) { const s = a.seat; me.g.position.set(s.x - Math.sin(s.ry) * .08, 0, s.z - Math.cos(s.ry) * .08); me.ry = s.ry; me.g.rotation.y = s.ry; sitting = true; me.a = 'sit'; sendMove(true); }
  } catch (x) { toast(T(x.message)); } };
const helpDlg = () => { const d = panel(`${head('อยากให้ครูช่วย')}<div class="kd">${Object.entries(GM.HELP).map(([k, [e, n]]) => `<button data-h="${k}">${e} ${n}</button>`).join('')}</div><label>เล่าให้ครูฟังสั้น ๆ (ไม่บังคับ)<textarea id="hn" rows="2" maxlength="300"></textarea></label><small class="mut">🔒 เห็นเฉพาะครูของวิชานี้</small>`);
  d.querySelectorAll('[data-h]').forEach(b => b.onclick = async () => { try { await req('POST', `/api/s/${KEY}/help`, { kind: b.dataset.h, note: $('#hn').value }); d.close(); toast(T('ส่งถึงครูแล้ว ครูจะติดต่อกลับนะ')); SFX.heart(); } catch (x) { toast(T(x.message)); } }); };
const kick = (vx, vz) => { bv.set(vx, 0, vz); post('/act', { o: 'ball', x: ball.position.x, z: ball.position.z, vx, vz }).catch(() => {}); };
const sendKudo = async (no, kind) => { try { const r = await req('POST', `/api/s/${KEY}/kudo`, { no, kind }); toast(T('ส่งหัวใจแล้ว') + ` (${T('เหลือ')} ${r.left})`); $('#pn').close(); } catch (x) { toast(T(x.message)); } };
const personCard = id => { const av = people.get(id); if (!av) return; const p = av.p, mine = id === myId, m = MOODS.find(x => x.id === id), sid = p.teacher ? null : +id.slice(1);
  if (mine) return openEditor();
  const d = panel(`${head(p.teacher ? esc(tname(p.name)) : `${p.no}. ${esc(p.name)}`)}<div class="row" style="gap:14px">${GM.head(p.teacher ? 'c12' : p.pet, 76)}<div>${p.teacher ? '<span class="chip c-amb">ครูประจำวิชา</span>' : `<span class="lvchip">Lv.${p.lv || 1}</span> ${GM.lvName(p.lv || 1)}`}${m?.mood ? `<br><small>${GM.MOOD[m.mood][0]} วันนี้รู้สึก${GM.MOOD[m.mood][1]}</small>` : ''}</div></div>
    ${!TEACH && !p.teacher && CFG.kudos_on ? `<b>ส่งหัวใจให้เพื่อน</b><div class="kd">${Object.entries(GM.KUDO).map(([k, [e, n]]) => `<button data-kd="${k}">${e} ${n}</button>`).join('')}</div>` : ''}
    <b>ทักทาย</b><div class="kd">${['wave', 'wai', 'heart', 'thumbs'].map(k => `<button data-em="${k}">${GM.EMO[k][0]} ${GM.EMO[k][1]}</button>`).join('')}</div>
    ${TEACH && !p.teacher ? `<b>ชมทันที (+5 EXP)</b><div class="kd">${Object.entries(GM.PRAISE).filter(([k]) => k !== 'star').map(([k, [e, n]]) => `<button data-pr="${k}">${e} ${n}</button>`).join('')}</div><div class="row"><button class="ghost" data-mute="10">พักแชต 10 นาที</button><button class="ghost" data-mute="0">ยกเลิกพักแชต</button></div>` : ''}`);
  d.querySelectorAll('[data-kd]').forEach(b => b.onclick = () => sendKudo(p.no, b.dataset.kd));
  d.querySelectorAll('[data-em]').forEach(b => b.onclick = () => { d.close(); const me = people.get(myId); if (me) me.ry = Math.atan2(av.g.position.x - me.g.position.x, av.g.position.z - me.g.position.z); sendEmote(b.dataset.em); });
  d.querySelectorAll('[data-pr]').forEach(b => b.onclick = async () => { try { await req('POST', `/api/rooms/${ROOM}/praise`, { ids: [sid], kind: b.dataset.pr, xp: 5 }); toast(T('ส่งคำชมแล้ว')); d.close(); } catch (x) { toast(T(x.message)); } });
  d.querySelectorAll('[data-mute]').forEach(b => b.onclick = async () => { try { await req('POST', `/api/rooms/${ROOM}/mute`, { student_id: sid, minutes: +b.dataset.mute }); toast(T(+b.dataset.mute ? 'พักแชตแล้ว' : 'ยกเลิกการพักแชตแล้ว')); d.close(); } catch (x) { toast(T(x.message)); } }); };
$('#act').onclick = () => near && doAct(near);
// ท่าทางและสีหน้า
$('#emop').innerHTML = `<h4>ท่าทาง (กด 1–9 บนคีย์บอร์ดได้)</h4><div class="eg">${Object.entries(GM.EMO).map(([k, [e, n]]) => `<button data-e="${k}" role="menuitem" aria-label="${n}">${e}<small>${n}</small></button>`).join('')}</div><h4>สีหน้า</h4><div class="eg">${Object.entries(GM.FACE).map(([k, [e, n]]) => `<button data-e="${k}" role="menuitem" aria-label="${n}">${e}<small>${n}</small></button>`).join('')}</div>`;
$('#emo').onclick = () => { const o = $('#emop').hidden; closePanels(); $('#emop').hidden = !o; $('#emo').setAttribute('aria-expanded', o); };
const LESSON_EMO = ['hand', 'thumbs', 'clap', 'think', 'wow', 'heart', 'laugh', 'point', 'f_happy', 'f_laugh', 'f_love', 'f_wow', 'f_think', 'f_shy', 'f_wink'];
let lastEm = 0; const sendEmote = e => { if (!e || performance.now() - lastEm < 700) return; if (LOCKED && !LESSON_EMO.includes(e)) return toast(T('ตอนนี้ครูกำลังสอน ใช้ท่ายกมือหรือปรบมือได้นะ')); lastEm = performance.now(); if (sitting && !/wave|hand|clap|thumbs|cheer|think|point|heart|^f_/.test(e)) { sitting = false; const me = people.get(myId); if (me) me.a = 'idle'; } emote(myId, e); post('/act', { o: 'emote', e }).catch(x => toast(T(x.message))); };
$('#emop').onclick = e => { const b = e.target.closest('[data-e]'); if (!b) return; sendEmote(b.dataset.e); };

// ---------- แต่งตัวละคร ----------
let draft = null, saved = null;
const lockLv = k => LOOKS.acc[k][1];
const editorHTML = () => { const L = draft, me = people.get(myId), lv = TEACH ? 99 : me?.p.lv || 1, sw = (k, list) => list.map((c, i) => `<button class="sw" data-ek="${k}" data-v="${i}" aria-pressed="${L[k] === i}" aria-label="${k} ${i + 1}" style="background:${c}"></button>`).join(''),
    op = (k, obj) => Object.entries(obj).map(([v, l]) => { const lab = Array.isArray(l) ? l[0] : l, need = Array.isArray(l) ? l[1] : 0, lock = need > lv; return `<button data-ek="${k}" data-v="${v}" aria-pressed="${String(L[k]) === v}" ${lock ? 'disabled' : ''}>${esc(T(lab))}${lock ? `<small>Lv.${need}</small>` : ''}</button>`; }).join('');
  return `<div class="row sp"><h3>แต่งตัวละคร</h3><button class="icon ghost" data-ex aria-label="ปิด">✕</button></div><div class="eb">
    <div><h4>ตัวตนของฉัน</h4><p class="note">ค่าเริ่มต้นตามคำนำหน้าชื่อ เลือกได้ตามที่เธอเป็น ทุกตัวเลือกใช้ได้กับทุกคน</p><div class="opts">${op('g', LOOKS.g)}</div></div>
    <div><h4>สีผิว</h4><div class="opts">${sw('sk', SKIN)}</div></div><div><h4>ทรงผม</h4><div class="opts">${op('hr', Object.fromEntries(LOOKS.hr.map((l, i) => [i, l])))}</div></div><div><h4>สีผม</h4><div class="opts">${sw('hc', HAIRC)}</div></div>
    <div><h4>ชุด</h4><div class="opts">${op('top', LOOKS.top)}</div></div><div><h4>สีเสื้อและหมวก</h4><div class="opts">${sw('tc', TOPC)}</div></div><div><h4>ท่อนล่าง</h4><div class="opts">${op('bot', LOOKS.bot)}</div></div>
    <div><h4>เครื่องประดับ</h4><p class="note">ส่งงานสะสม EXP เพื่อปลดล็อกของพิเศษ</p><div class="opts">${op('acc', LOOKS.acc)}</div></div></div>
    <div class="row sp"><button class="ghost" data-erand>🎲 สุ่ม</button><div class="row"><button data-ex>ยกเลิก</button><button class="go" data-esave>บันทึก</button></div></div>`; };
const openEditor = () => { const me = people.get(myId); if (!me) return; if (LOCKED) return toast(T('ตอนนี้ครูกำลังสอน แต่งตัวตอนพักนะ')); closePanels(); saved = { ...me.p.look }; draft = { ...me.p.look }; editing = true; const ed = $('#edit'); ed.innerHTML = editorHTML(); ed.hidden = false; $('#dress').setAttribute('aria-expanded', true); sitting = false; me.a = 'idle'; emote(myId, 'f_happy'); };
const closeEditor = keep => { const me = people.get(myId); if (!keep && me && saved) restyle(me, saved); editing = false; $('#edit').hidden = true; $('#dress').setAttribute('aria-expanded', false); };
$('#dress').onclick = () => editing ? closeEditor(false) : openEditor();
$('#edit').addEventListener('click', async e => { const me = people.get(myId); if (!me) return; const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ek) { const k = b.dataset.ek, v = ['g', 'top', 'bot', 'acc'].includes(k) ? b.dataset.v : +b.dataset.v; draft[k] = v; if (k === 'g') draft.bot = { m: 'shorts', f: 'skirt', x: 'pants' }[v]; restyle(me, { ...draft }); $('#edit').innerHTML = editorHTML(); SFX.click(); return; }
  if ('erand' in b.dataset) { const r = n => Math.floor(Math.random() * n), lv = TEACH ? 99 : me.p.lv || 1, accs = Object.keys(LOOKS.acc).filter(k => lockLv(k) <= lv); Object.assign(draft, { sk: r(5), hr: r(8), hc: r(7), tc: r(8), top: Object.keys(LOOKS.top)[r(5)], bot: Object.keys(LOOKS.bot)[r(3)], acc: accs[r(accs.length)] }); restyle(me, { ...draft }); $('#edit').innerHTML = editorHTML(); return; }
  if ('ex' in b.dataset) return closeEditor(false);
  if ('esave' in b.dataset) { b.disabled = true; try { const r = await post('/look', draft); saved = r.look; restyle(me, r.look); closeEditor(true); toast(T('บันทึกแล้ว เพื่อน ๆ เห็นชุดใหม่ของเธอแล้ว')); SFX.star(); emote(myId, 'cheer'); post('/act', { o: 'emote', e: 'cheer' }).catch(() => {}); } catch (x) { toast(T(x.message)); b.disabled = false; } } });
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
const closePanels = keep => { if (keep !== 'chat') { $('#chat').hidden = true; $('#chatb').setAttribute('aria-expanded', false); } $('#emop').hidden = true; $('#emo').setAttribute('aria-expanded', false); if (editing) closeEditor(false); };
// แถบเครื่องมือครู
if (TEACH) {
  $('#tSay').onclick = () => { const d = panel(`${head('ประกาศถึงทุกคน')}<form id="sf" class="st"><input id="st" maxlength="160" required placeholder="เช่น อีก 5 นาทีมารวมกันหน้ากระดาน"><button class="go">ประกาศ</button></form>`); d.querySelector('#sf').onsubmit = async e => { e.preventDefault(); try { await post('/say', { text: $('#st').value }); d.close(); } catch (x) { toast(T(x.message)); } }; setTimeout(() => $('#st').focus(), 50); };
  $('#tGather').onclick = () => post('/gather', {}).then(() => toast(T('เรียกทุกคนมารวมแล้ว'))).catch(x => toast(T(x.message)));
  $('#tChat').onclick = async () => { try { await req('PATCH', `/api/rooms/${ROOM}`, { chat_on: !CFG.chat_on }); } catch (x) { toast(T(x.message)); } };
  $('#tLay').innerHTML = Object.entries(LY.L).map(([k, v]) => `<option value="${k}">🪑 ${esc(v.th)}</option>`).join('');
  $('#tTheme').innerHTML = [['bright', 'สดใสสมดุล'], ['calm', 'สงบ ผ่อนคลาย'], ['nature', 'ธรรมชาติ'], ['focus', 'ตั้งใจเรียน'], ['creative', 'สร้างสรรค์']].map(([k, l]) => `<option value="${k}">🎨 ${l}</option>`).join('');
  $('#tLay').onchange = e => req('PATCH', `/api/rooms/${ROOM}`, { layout: e.target.value }).catch(x => toast(T(x.message)));
  $('#tTheme').onchange = e => req('PATCH', `/api/rooms/${ROOM}`, { theme: e.target.value + ':' + (CFG.amb || 'none') }).catch(x => toast(T(x.message)));
}
// กระโดด ย่อตัว หมอบ (ส่งท่าให้เพื่อนเห็นผ่านตำแหน่ง ส่วนกระโดดส่งเป็นท่าทาง)
let lastJump = 0; const doJump = () => { if (LOCKED || editing) return; if (sitting) { sitting = false; const me = people.get(myId); if (me) me.a = 'idle'; } if (stance !== 'stand') return setStance('stand'); if (jumpT > 0) return; jumpT = .6; SFX.pop?.();
  if (performance.now() - lastJump > 700) { lastJump = performance.now(); post('/act', { o: 'emote', e: 'jump' }).catch(() => {}); } };
const setStance = st => { if (LOCKED && !TEACH) return toast(T('ตอนนี้ครูกำลังสอน นั่งประจำที่ก่อนนะ')); if (editing) return; stance = st; if (st !== 'stand') sitting = false; sentIdle = false; const me = people.get(myId); if (me && !me.a.match(/walk|run|sneak|crawl/)) me.a = st === 'squat' ? 'squat' : st === 'prone' ? 'prone' : 'idle'; sendMove(true);
  document.querySelectorAll('#moves [data-mv]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mv === st)); };
document.addEventListener('click', e => { const b = e.target.closest('#moves [data-mv]'); if (!b) return; e.preventDefault(); const v = b.dataset.mv; if (v === 'jump') doJump(); else setStance(stance === v ? 'stand' : v); b.blur(); });
const helpPanel = () => panel(`${head('วิธีเล่นในห้อง 3D')}<ul class="st" style="margin:0;padding-left:20px">
  <li><b>เดิน</b> ${touch ? 'ใช้จอยสติ๊กมุมซ้ายล่าง หรือแตะพื้นที่อยากไป' : 'กด W A S D หรือลูกศร กด Shift ค้างเพื่อวิ่ง หรือคลิกพื้นที่อยากไป'}</li>
  <li><b>กระโดด ย่อตัว หมอบ</b> ${touch ? 'แตะปุ่ม 🦘 🧎 🐢 เหนือจอยสติ๊ก' : 'กด Space กระโดด กด C ย่อตัว กด Z หมอบคลาน กดซ้ำเพื่อยืนขึ้น'}</li>
  <li><b>มองรอบ ๆ</b> ${touch ? 'ลากนิ้วบนจอ บีบสองนิ้วเพื่อซูม' : 'ลากเมาส์บนจอ หมุนล้อเมาส์เพื่อซูม'}</li>
  <li><b>ใช้สิ่งของ</b> เดินเข้าใกล้กระดาน โต๊ะของเธอ ต้นไม้ เปียโน มุมสงบใจ แล้วกดปุ่มสีแดง${touch ? '' : ' หรือกด E'}</li>
  <li><b>กระดานและจอ</b> ${TEACH ? 'กด 🖊️ กระดาน เพื่อเขียนและเชิญนักเรียนขึ้นเขียน กด 📺 จอ เพื่อเปิดวิดีโอ สไลด์ เอกสาร หรือใส่รูปบนกระดาน กด 🎓 เริ่มสอน ให้นักเรียนนั่งประจำที่' : 'แตะกระดานหรือปุ่ม 📋 เพื่อดูใกล้ ๆ ถ้าครูเชิญจะเขียนได้ เมื่อครูเปิดจอ ดูพร้อมกันและส่งอีโมจิได้'}</li>
  <li><b>ตอนครูสอน</b> ${TEACH ? 'นักเรียนเดิน เล่นของ และแต่งตัวไม่ได้ ยกมือ ✋ ปรบมือ และส่งอีโมจิได้ ครูเห็นคนยกมือที่ปุ่มกระดาน' : 'ทุกคนนั่งประจำที่โต๊ะของตัวเอง อยากถามหรืออยากเขียนกด ✋ ยกมือ แล้วรอครูเรียกนะ'}</li>
  <li><b>แต่งตัว</b> กดปุ่ม 👕 หรือแตะตัวเอง เลือกทรงผม ชุด และเครื่องประดับ</li>
  <li><b>ท่าทางและสีหน้า</b> กดปุ่ม 😀 แตะตัวเพื่อนเพื่อทักทายหรือส่งหัวใจ</li><li><b>คุยกัน</b> ปุ่ม 💬 (เมื่อครูเปิดแชต) เห็นข้อความไม่เหมาะสม กด ⚑ เพื่อแจ้งครู</li></ul>
  <small class="mut">ครูเห็นทุกข้อความ แชตถูกเก็บไว้ 30 วัน พูดจาสุภาพและใจดีกับเพื่อนนะ</small><button class="go" data-x>เข้าใจแล้ว</button>`);
$('#hlp').onclick = helpPanel;

// ---------- เชื่อมต่อแบบเรียลไทม์ ----------
let es, lastSent = 0, sentIdle = true, lastPos = '', roomKey = '';
const sendMove = force => { const me = people.get(myId); if (!me) return; const now = performance.now(), a = me.a, s = `${me.g.position.x.toFixed(2)},${me.g.position.z.toFixed(2)},${me.ry.toFixed(2)},${a}`; if (s === lastPos) return; if (!force && now - lastSent < 140) return; lastSent = now; lastPos = s; post('/move', { x: me.g.position.x, z: me.g.position.z, ry: me.ry, a }).catch(() => {}); };
// ---------- โหมดสอน: นักเรียนนั่งประจำที่ ยกมือ ดูกระดาน ----------
const seatOf = id => { if (seatMap.has(id)) return seatMap.get(id); const free = seats.filter(s => !s.pid || !people.has(s.pid)), studs = [...people.keys()].filter(k => k !== 't' && !seatMap.has(k)).sort(); const i = studs.indexOf(id); return i >= 0 ? free[i % Math.max(1, free.length)] : null; };
let preCam = null;
const setLesson = (on, why, quiet) => { const was = LESSON; LESSON = !!on; LOCKED = LESSON && !TEACH; BD.lesson(LESSON); document.body.classList.toggle('lesson', LESSON);
  $('#emop').querySelectorAll('[data-e]').forEach(b => b.disabled = LOCKED && !LESSON_EMO.includes(b.dataset.e));
  if (LOCKED && !was) { closePanels(); if (editing) closeEditor(false); walkTo = null; pendingAct = null; const me = people.get(myId), st = seatOf(myId);
    if (me && st) { me.g.position.set(st.x - Math.sin(st.ry) * .08, 0, st.z - Math.cos(st.ry) * .08); me.ry = st.ry; me.g.rotation.y = st.ry; me.a = 'sit'; sitting = true; preCam = { camD }; camYaw = Math.atan2(me.g.position.x, me.g.position.z + D / 2); camD = Math.min(camD, 3.2); } }
  if (!LOCKED && was && !TEACH) { if (preCam) camD = preCam.camD; preCam = null; if (!quiet) toast(T('ครูจบการสอนแล้ว ลุกเดินได้ตามสบาย')); sendMove(true); }
  if (LESSON && !was && !quiet) banner(T(TEACH ? 'เริ่มสอนแล้ว นักเรียนทุกคนนั่งประจำที่' : 'ครูเริ่มสอนแล้ว นั่งประจำที่ ตั้งใจเรียนนะ'));
  if (TEACH) { $('#tLesson').setAttribute('aria-pressed', LESSON); $('#tLesson').textContent = LESSON ? '⏹ ' + T('จบการสอน') : '🎓 ' + T('เริ่มสอน'); if (LESSON && !was && !quiet && why === 'board') toast(T('เริ่มโหมดสอนให้อัตโนมัติ นักเรียนนั่งประจำที่แล้ว')); }
  lbar(); };
const setHands = (ids, quiet) => { const prev = BD.state.hands || []; BD.hands(ids);
  for (const [id, av] of people) { const up = ids.includes(id); if (up === !!av.handUp) continue; av.handUp = up; if (av.hsp) { av.g.remove(av.hsp); av.hsp = null; } if (up) { av.hsp = sprite(emojiTex('✋'), .5); av.hsp.position.y = 3.3; av.g.add(av.hsp); } }
  if (TEACH) { const n = ids.length, b = $('#tHands'); b.hidden = !n; b.textContent = '✋' + n; if (!quiet) { const nu = ids.filter(i => !prev.includes(i)); if (nu.length) { SFX.pop(); toast('✋ ' + nu.map(pname).join(', ') + ' ' + T('ยกมือ')); } } }
  lbar(); };
const lbar = () => { const b = $('#lbar'); if (!b) return; b.hidden = TEACH || !LESSON; if (b.hidden) return; const up = (BD.state.hands || []).includes(myId), pen = BD.can(), m = BD.state.media;
  $('#lbHand').setAttribute('aria-pressed', up); $('#lbHand').textContent = up ? '✋ ' + T('ลดมือ') : '✋ ' + T('ยกมือ'); $('#lbHand').hidden = pen; $('#lbScreen').hidden = !(m && m.kind !== 'img'); $('#lbTxt').textContent = T(pen ? 'ครูเชิญเธอเขียนกระดาน' : 'ครูกำลังสอน · นั่งประจำที่'); };
$('#lbHand').onclick = () => post('/hand', { up: !(BD.state.hands || []).includes(myId) }).catch(x => toast(T(x.message)));
$('#lbBoard').onclick = () => BD.open(); $('#lbScreen').onclick = () => BD.theater(true); $('#bdb').onclick = () => BD.open();
if (TEACH) { $('#tLesson').onclick = () => post('/lesson', { on: !LESSON }).catch(x => toast(T(x.message))); $('#tBoard').onclick = () => BD.open(); $('#tScreen').onclick = () => BD.state.media && BD.state.media.kind !== 'img' ? BD.theater(true) : BD.mediaDlg(); }
const banner = (text, by) => { const b = $('#banner'); b.innerHTML = `${esc(text)}${by ? `<small>${esc(tname(by))}</small>` : ''}`; b.hidden = false; clearTimeout(b._t); b._t = setTimeout(() => b.hidden = true, 9000); SFX.bell(); };
let goldUntil = 0, goldX = 2; const goldBar = () => { const g = $('#gold'); if (goldUntil > Date.now()) { g.hidden = false; g.textContent = `⏰ ${T('ช่วงเวลาทอง')} EXP ×${goldX} · ${T('เหลือ')} ${Math.ceil((goldUntil - Date.now()) / 6e4)} ${T('นาที')}`; } else g.hidden = true; };
const applyCfg = c => { const prevAmb = CFG.amb; CFG = c; BD.cfg(c.board); $('#rname').textContent = c.subject || c.name; $('#rsub').textContent = [c.subject ? c.name : '', c.teacher ? tname(c.teacher) : ''].filter(Boolean).join(' · '); document.title = `${c.subject || c.name} · ${T('ห้องเรียน 3D')}`;
  if (c.plant) plantInfo = c.plant; if (c.gold) { goldUntil = c.gold.until; goldX = c.gold.x; } else goldUntil = 0; goldBar();
  const key = [c.layout, c.theme, (c.decor || []).join(','), c.roster.map(r => r[0] + r[2]).join(','), (c.gallery || []).join(','), c.scene, c.wall, c.floor, c.banner, JSON.stringify(c.media || [])].join('|'); if (key !== roomKey) { roomKey = key; buildRoom(); for (const av of people.values()) { av.g.position.copy(collide(av.g.position.clone())); av.tgt.copy(av.g.position); } } else { growPlant(plantInfo.stage); drawBoard(); drawStar(); }
  if (TEACH) { $('#tLay').value = c.layout; $('#tTheme').value = c.theme; } if (prevAmb !== c.amb && started) ambStart(c.amb); chatState(); };
const spawn = () => { const me = people.get(myId); if (!me) return; if (TEACH) { me.g.position.set(0, 0, -D / 2 + 2.6); me.ry = 0; camYaw = 0; } else { me.g.position.set(W / 2 - 2.8 + (Math.random() - .5), 0, -D / 2 + 2.9 + Math.random() * .8); me.ry = -Math.PI / 2; camYaw = Math.PI / 2 + .3; } collide(me.g.position); me.g.rotation.y = me.ry; sendMove(true); };
const handle = ev => { switch (ev.t) {
  case 'hello': { myId = ev.me; ME = ev.mine; muted = ev.muted || 0; MOODS = ev.moods || []; for (const id of [...people.keys()]) delP(id); applyCfg(ev.cfg); ev.ppl.forEach(addP); drawMoodBoard(); if (ev.board) { BD.hello(ev.board, ev.me, ev.board.now); setHands(ev.board.hands || [], true); setLesson(ev.board.lesson, 'hello', true); drawScreen(); } chatEl.innerHTML = ''; ev.chat.forEach(m => addMsg(m, true)); online(); $('#net').hidden = true;
    if (!started) { spawn(); start(); } break; }
  case 'join': addP(ev.p); online(); if (ev.p.id !== myId) SFX.pop(); break;
  case 'leave': delP(ev.id); online(); break;
  case 'pos': for (const [id, x, z, ry, a] of ev.p) { if (id === myId) continue; const av = people.get(id); if (!av) continue; av.tgt.set(x, 0, z); av.ry = ry; av.a = a; } break;
  case 'emote': if (ev.id !== myId) emote(ev.id, ev.e); break;
  case 'look': { const av = people.get(ev.id); if (av && !(ev.id === myId && editing)) restyle(av, ev.look); break; }
  case 'chat': addMsg(ev.m); break;
  case 'hide': chatEl.querySelector(`[data-id="${ev.id}"]`)?.remove(); for (const av of people.values()) if (av.bub) { av.g.remove(av.bub); av.bub = null; } break;
  case 'cfg': applyCfg(ev.cfg); break;
  case 'closed': es.close(); fail('ครูปิดห้องเรียน 3D ไว้ตอนนี้'); break;
  case 'muted': muted = ev.until; chatState(); if (ev.until) toast(T('ครูพักการแชตของเธอไว้ชั่วคราว')); break;
  case 'say': banner(ev.text, ev.by); break;
  case 'ink': BD.ink(ev.s); break;
  case 'unink': BD.unink(ev.ids); break;
  case 'media': { const had = BD.state.media; BD.media(ev.m); drawScreen(); lbar(); if (ev.m && ev.m.kind === 'img' && !TEACH) toast(T('ครูใส่รูปบนกระดานแล้ว')); else if (!ev.m && had && !TEACH) toast(T('ครูปิดจอแล้ว')); break; }
  case 'mplay': BD.mplay(ev.play); break;
  case 'mpage': BD.mpage(ev.page); break;
  case 'lesson': setLesson(ev.on, ev.why); break;
  case 'pens': { const was = BD.state.pens.includes(myId); BD.pens(ev.ids); if (!TEACH && ev.by === myId) { banner(T('ครูเชิญเธอเขียนกระดาน')); BD.open(); } else if (!TEACH && was && !ev.ids.includes(myId)) toast(T('ครูปิดปากกาของเธอแล้ว ขอบคุณที่ช่วยเขียนนะ')); lbar(); break; }
  case 'hands': setHands(ev.ids); break;
  case 'react': if (ev.id !== myId) { BD.react(ev.e); const av = people.get(ev.id); if (av) burst(av.g.position, ev.e, 3); } break;
  case 'gather': { const me = people.get(myId); if (me && !TEACH) { const i = [...people.keys()].indexOf(myId), a = i * 2.39996, r = 1.2 + .35 * Math.sqrt(i); walkTo = collide(new THREE.Vector3(ev.x + Math.cos(a) * r, 0, ev.z + 1.4 + Math.sin(a) * r * .6)); sitting = false; banner(T('ครูเรียกทุกคนมารวมกัน')); } break; }
  case 'mood': { const m = MOODS.find(x => x.id === ev.id); if (ev.mood) { if (m) m.mood = ev.mood; else { const p = people.get(ev.id)?.p; MOODS.push({ id: ev.id, no: p?.no, name: p?.name || '', mood: ev.mood }); } } else if (m) m.mood = null; const av = people.get(ev.id); if (av) setMood(av, ev.mood); drawMoodBoard(); break; }
  case 'praise': { const av = people.get(ev.id); if (av) { burst(av.g.position, GM.PRAISE[ev.kind]?.[0] || '⭐', 12); emote(ev.id, 'f_love'); } if (ev.id === myId) { banner(T('ครูชมว่า') + ' “' + T(GM.PRAISE[ev.kind]?.[1] || '') + '” ' + (GM.PRAISE[ev.kind]?.[0] || '')); SFX.star(); } break; }
  case 'kudo': { const a = people.get(ev.from), b = people.get(ev.to); if (b) { hearts(a ? a.g.position : b.g.position, b.g.position); emote(ev.to, 'f_love'); } if (ev.to === myId) { toast(T('มีเพื่อนส่งหัวใจให้คุณ') + ' ' + (GM.KUDO[ev.kind]?.[0] || '💖')); SFX.heart(); } break; }
  case 'plant': plantInfo = ev; growPlant(ev.stage); if (plantG) burst(plantG.position, '💧', 8); break;
  case 'fx': if (ev.by === myId) break; if (ev.o === 'bell') { SFX.bell(); ringT = 1; } else if (ev.o === 'piano') SFX.note(ev.k); else if (ev.o === 'globe') spin = 3; else if (ev.o === 'lights') setLights(!!ev.k); break;
  case 'ball': if (ev.by !== myId) { ball.position.set(ev.x, .22, ev.z); bv.set(ev.vx, 0, ev.vz); } break;
  case 'gold': goldUntil = ev.until; goldX = ev.x || 2; goldBar(); if (ev.until) banner(T('ช่วงเวลาทองเริ่มแล้ว! ส่งงานตอนนี้ได้ EXP') + ' ×' + goldX); break;
  case 'help': if (TEACH) toast(T('มีนักเรียนขอความช่วยเหลือ') + ` (${T('เลขที่')} ${ev.no})`); break;
  case 'report': if (TEACH) toast(T('มีรายงานข้อความใหม่ ดูได้ที่ ดูแลแชต')); break; } };
const connect = () => { es = new EventSource(base + '/stream'); es.onmessage = e => { try { handle(JSON.parse(e.data)); } catch (x) { console.error(x); } };
  es.onerror = async () => { if (es.readyState === 2) { try { const ctl = new AbortController(), r = await fetch(base + '/stream', { signal: ctl.signal }); if (r.ok) { ctl.abort(); setTimeout(connect, 2000); return; } const j = await r.json().catch(() => ({})); fail(j.error || 'เข้าห้องไม่ได้ ลองใหม่อีกครั้ง'); } catch { setTimeout(connect, 3000); } } else $('#net').hidden = false; }; };

// ---------- วนเฟรม ----------
let started = false, last = performance.now(), clockT0 = 0;
const v = new THREE.Vector3(), camPos = new THREE.Vector3(), look = new THREE.Vector3(), wp = new THREE.Vector3();
const angLerp = (a, b, t) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
const frame = () => { requestAnimationFrame(frame); const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now; const me = people.get(myId);
  if (me) { let ix = 0, iz = 0; if (LOCKED) { walkTo = null; if (stance !== 'stand') { stance = 'stand'; jumpT = 0; me.g.position.y = 0; } const st = seatOf(myId); if (st) { me.g.position.set(st.x - Math.sin(st.ry) * .08, 0, st.z - Math.cos(st.ry) * .08); me.ry = st.ry; } sitting = true; } if (!typing() && !editing && !LOCKED) { if (keys.has('w') || keys.has('arrowup')) iz += 1; if (keys.has('s') || keys.has('arrowdown')) iz -= 1; if (keys.has('a') || keys.has('arrowleft')) ix -= 1; if (keys.has('d') || keys.has('arrowright')) ix += 1; ix += joy.x; iz += joy.y; }
    const run = keys.has('shift') || Math.hypot(joy.x, joy.y) > .95; let dir = null;
    if (Math.hypot(ix, iz) > .12) { const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw); dir = v.set(rx * ix + fx * iz, 0, rz * ix + fz * iz); walkTo = null; pendingAct = null; }
    else if (walkTo && !editing) { dir = v.set(walkTo.x - me.g.position.x, 0, walkTo.z - me.g.position.z); if (dir.length() < .12 || (pendingAct && dist2(pendingAct) < (pendingAct.r * .8) ** 2)) { const pa = pendingAct; walkTo = null; dir = null; if (pa) doAct(pa); } }
    if (dir) { sitting = false; const l = Math.min(1, dir.length()); dir.normalize(); const sp = (stance === 'prone' ? 1.1 : stance === 'squat' ? 1.7 : run ? 5.2 : 3.2) * (walkTo ? 1 : Math.max(.35, l)); const p = me.g.position.clone().addScaledVector(dir, sp * dt); const before = me.g.position.clone(); me.g.position.copy(collide(p)); if (walkTo && before.distanceTo(me.g.position) < sp * dt * .2) walkTo = null; me.ry = Math.atan2(dir.x, dir.z); me.a = stance === 'squat' ? 'sneak' : stance === 'prone' ? 'crawl' : run ? 'run' : 'walk'; sendMove(); sentIdle = false;
      const bd = Math.hypot(ball.position.x - me.g.position.x, ball.position.z - me.g.position.z); if (bd < .5 && now - (kick.t || 0) > 300) { kick.t = now; kick(dir.x * (run ? 7 : 4.5), dir.z * (run ? 7 : 4.5)); } }
    else { me.a = sitting ? 'sit' : stance === 'squat' ? 'squat' : stance === 'prone' ? 'prone' : 'idle'; if (!sentIdle) { sentIdle = true; sendMove(true); } }
    if (jumpT > 0) { jumpT = Math.max(0, jumpT - dt); me.g.position.y = jumpT ? Math.sin((1 - jumpT / .6) * Math.PI) * .8 : 0; }
    me.g.rotation.y = angLerp(me.g.rotation.y, me.ry, 1 - Math.exp(-dt * 14)); animate(me, dt, !!dir, run && stance === 'stand');
    if (editing) { const fy = me.g.rotation.y, wide = innerWidth > 700, dd = wide ? 2.6 : 3.9, sd = wide ? .9 : 0; camPos.set(me.g.position.x + Math.sin(fy) * dd + Math.cos(fy) * sd, wide ? 1.55 : 1.5, me.g.position.z + Math.cos(fy) * dd - Math.sin(fy) * sd); look.set(me.g.position.x + Math.cos(fy) * (wide ? .5 : 0), wide ? 1.05 : -.55, me.g.position.z - Math.sin(fy) * (wide ? .5 : 0)); }
    else if (LOCKED) { camPos.set(me.g.position.x + Math.sin(camYaw) * camD, 2.45, me.g.position.z + Math.cos(camYaw) * camD); look.set(me.g.position.x - Math.sin(camYaw) * 7, BOARD.y * .82, me.g.position.z - Math.cos(camYaw) * 7); }
    else { camPos.set(me.g.position.x + Math.sin(camYaw) * camD, Math.min(3.75, camH * camD / 6.4 + .4), me.g.position.z + Math.cos(camYaw) * camD); look.set(me.g.position.x - Math.sin(camYaw) * 1.2, (stance === 'prone' ? .45 : stance === 'squat' ? .75 : 1.1) + me.g.position.y * .6, me.g.position.z - Math.cos(camYaw) * 1.2); }
    cam.position.lerp(camPos, 1 - Math.exp(-dt * (editing ? 5 : 7))); cam.lookAt(look);
    const n = editing || LOCKED ? null : nearest(); if (n !== near) { near = n; const b = $('#act'); b.hidden = !n; if (n) b.innerHTML = `${touch ? '' : '<kbd>E</kbd>'}${esc(T(n.label))}`; }
    for (const o of fade) { o.getWorldPosition(wp); const mp = me.g.position, cx = cam.position.x - mp.x, cz = cam.position.z - mp.z, L = Math.hypot(cx, cz) || 1, t = ((wp.x - mp.x) * cx + (wp.z - mp.z) * cz) / L, dd = Math.abs((wp.x - mp.x) * cz - (wp.z - mp.z) * cx) / L, hide = (t > .6 && t < L + .5 && dd < 1.6) || Math.hypot(wp.x - cam.position.x, wp.z - cam.position.z) < 3.2;
      if (hide !== !!o.userData.faded) { o.userData.faded = hide; o.traverse(m => { if (m.material && !m.isSprite) { m.material.transparent = hide; m.material.opacity = hide ? .22 : 1; m.material.depthWrite = !hide; } }); } } }
  for (const [id, av] of people) { const dc = cam.position.distanceTo(av.g.position), show = dc > 2.6 && !(LOCKED && !av.p.teacher && dc < 7); if (av.tag.visible !== show) av.tag.visible = show; }
  for (const [id, av] of people) { if (av.handUp && av.emK !== 'hand') { av.emK = 'hand'; av.emT = .3; av.emDur = 1e9; } else if (!av.handUp && av.emK === 'hand' && av.emDur > 100) av.emK = null; }
  { const on = BD.state.media && BD.state.media.kind !== 'img' ? 1 : 0, k0 = SCREEN.k; SCREEN.k += (on - SCREEN.k) * (1 - Math.exp(-dt * 3)); if (Math.abs(on - SCREEN.k) < .002) SCREEN.k = on; if (SCREEN.m && SCREEN.k !== k0) { SCREEN.m.scale.y = Math.max(.001, SCREEN.k); SCREEN.m.visible = SCREEN.k > .01; const f = 1 - .42 * SCREEN.k; hemi.intensity = (lightsOn ? TH.hemi : .45) * f; sun.intensity = (lightsOn ? TH.sun : .7) * f; lampM.emissiveIntensity = (lightsOn ? 1.2 : .05) * (1 - .75 * SCREEN.k); } }
  for (const [id, av] of people) { if (id === myId) continue; if (LESSON && !av.p.teacher) { const st = seatOf(id); if (st) { av.tgt.set(st.x - Math.sin(st.ry) * .08, 0, st.z - Math.cos(st.ry) * .08); av.ry = st.ry; av.a = 'sit'; } } const d = av.g.position.distanceTo(av.tgt); av.g.position.lerp(av.tgt, 1 - Math.exp(-dt * 9)); av.g.rotation.y = angLerp(av.g.rotation.y, av.ry, 1 - Math.exp(-dt * 10)); animate(av, dt, (d > .03 && !['sit', 'idle', 'squat', 'prone'].includes(av.a)) || d > .25, av.a === 'run'); }
  if (bv.lengthSq() > .0004) { ball.position.addScaledVector(bv, dt); bv.multiplyScalar(Math.exp(-dt * 1.3)); const r = .22;
    if (Math.abs(ball.position.x) > W / 2 - r) { ball.position.x = Math.sign(ball.position.x) * (W / 2 - r); bv.x *= -.7; } if (Math.abs(ball.position.z) > D / 2 - r) { ball.position.z = Math.sign(ball.position.z) * (D / 2 - r); bv.z *= -.7; }
    for (const c of colliders) if (ball.position.x > c.x1 - r && ball.position.x < c.x2 + r && ball.position.z > c.z1 - r && ball.position.z < c.z2 + r) { const o = [ball.position.x - (c.x1 - r), c.x2 + r - ball.position.x, ball.position.z - (c.z1 - r), c.z2 + r - ball.position.z], i = o.indexOf(Math.min(...o)); if (i < 2) { bv.x *= -.7; ball.position.x = i ? c.x2 + r : c.x1 - r; } else { bv.z *= -.7; ball.position.z = i === 3 ? c.z2 + r : c.z1 - r; } }
    for (const c of rings) { const dx = ball.position.x - c.x, dz = ball.position.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-4) { const nx = dx / d, nz = dz / d, dot = bv.x * nx + bv.z * nz; if (dot < 0) { bv.x -= 1.7 * dot * nx; bv.z -= 1.7 * dot * nz; } ball.position.x = c.x + nx * m; ball.position.z = c.z + nz * m; } }
    ball.rotation.x += bv.z * dt / r; ball.rotation.z -= bv.x * dt / r; }
  for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.t -= dt; if (q.from) { const u = 1 - Math.max(0, q.t) / q.T; q.s.position.lerpVectors(q.from, q.to, u); q.s.position.y = 1.4 + Math.sin(u * Math.PI) * q.arc + .4; } else { q.v.y -= 4 * dt; q.s.position.addScaledVector(q.v, dt); } q.s.material.opacity = Math.min(1, q.t * 2); if (q.t <= 0) { scene.remove(q.s); q.s.material.dispose(); parts.splice(i, 1); } }
  if (spin > 0) { spin -= dt; ball3.rotation.y += dt * 9 * Math.min(1, spin); } else ball3.rotation.y += dt * .2;
  if (ringT > 0) { ringT -= dt * 1.5; bell.rotation.z = Math.sin(ringT * 30) * .3 * ringT; }
  if (mkT > 0) { mkT -= dt; mk.material.opacity = mkT; mk.scale.setScalar(1 + (.8 - mkT)); if (mkT <= 0) mk.visible = false; }
  if (now - clockT0 > 20000) { clockT0 = now; drawClock(); goldBar(); }
  R.render(scene, cam); };
const resize = () => { R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = innerWidth < innerHeight ? 68 : 55; cam.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();
const start = () => { started = true; $('#load').classList.add('out'); setTimeout(() => $('#load').remove(), 600); try { if (!localStorage.getItem('ks_w3help2')) { localStorage.setItem('ks_w3help2', '1'); setTimeout(helpPanel, 700); } } catch {} cv.focus();
  const go = () => { ambStart(CFG.amb || 'none'); removeEventListener('pointerdown', go); removeEventListener('keydown', go); }; addEventListener('pointerdown', go); addEventListener('keydown', go); };
addEventListener('langchange', () => { drawBoard(); drawStar(); drawMoodBoard(); chatState(); });
Promise.race([Promise.all([document.fonts?.load(`600 40px Prompt`), new Promise(r => headImg.complete ? r() : (headImg.onload = headImg.onerror = r))]), new Promise(r => setTimeout(r, 2500))]).finally(() => { buildRoom(); connect(); frame(); });
window.__w3 = { BD, get lesson() { return LESSON; }, get locked() { return LOCKED; }, seatOf: id => seatOf(id), get screenK() { return SCREEN.k; }, get board() { return BOARD; }, scene, people, get me() { return people.get(myId); }, get myId() { return myId; }, get acts() { return acts; }, get near() { return near; }, get cfg() { return CFG; }, get W() { return W; }, get D() { return D; }, cam, R, setYaw: y => camYaw = y, setCam: (h, d) => { camH = h; camD = d; }, openEditor, doAct: k => doAct(acts.find(a => a.k === k)), personCard, emote: e => sendEmote(e) };
