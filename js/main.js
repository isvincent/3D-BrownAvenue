import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { STOPS, PHOTOS, MONTHS } from './content.js';
import { U } from './world/kit.js';
import { GEO } from './world/geo.js';
import { buildTerrain, buildSky, LINES, FUZHEN } from './world/terrain.js';
import { buildProps, avenueZ } from './world/props.js';
import { lineDist, MAT } from './world/kit.js';
import { rider, animate } from './world/people.js';
import { Voice } from './voice.js';
import { Audio } from './audio.js';
import { initUI } from './ui.js';

const $ = s => document.querySelector(s), gsap = window.gsap, V3 = THREE.Vector3, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const touch = matchMedia('(pointer:coarse)').matches, q = new URLSearchParams(location.search).get('q');
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const tier = q ? +q : touch ? (Math.min(innerWidth, innerHeight) < 600 ? 1 : 2) : (navigator.hardwareConcurrency || 4) >= 6 ? 3 : 2; // ?q=1..3 可手動指定畫質
const progress = (p, t) => { $('#load i').style.width = p + '%'; if (t) $('#load-t').textContent = t; }, frame = () => new Promise(r => setTimeout(r, 30));

let renderer; const canvas = $('#view');
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: tier > 1, powerPreference: 'high-performance', preserveDrawingBuffer: false }); }
catch { $('#load-t').textContent = '這台裝置無法啟動 WebGL 3D 繪圖，仍可閱讀交通、規範與必拍資訊。'; }

const S = { hour: 9.5, month: 10.7, sky: 'clear', wind: .8, clock: '09:30', weather: { temp: 26, hum: 74, wind: 2.4, live: false }, season: null, stop: 0, playing: false, line: -1, fps: 60, visited: new Set(), shots: new Set(JSON.parse(localStorage.getItem('shots') || '[]')), renderer };
const ticks = [], picks = [], displays = [], statics = [], X = { S, tier, statics, displays, tick: f => ticks.push(f), pick: (o, info) => { o.traverse(m => { m.userData.info = info; }); picks.push(o); } };
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, 1, .12, 9000); X.scene = scene;
let toastT; X.toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), 4200); };
X.sfx = (k, pos) => { if (pos && camera.position.distanceTo(pos) > 260) return; Audio.play(k); };

let controls, terrain, sky, sun, hemi, world, phys, rain;

// ── 環境：太陽、天空、季節、天氣 ──
const C = c => new THREE.Color(c), KEY = [ // hour, top, horizon, glow, sun, intensity, hemi
  [4.5, '#0b1530', '#1d2a48', '#2a3350', '#8198cc', .85, .6], [5.6, '#3a5a90', '#f0a878', '#ff9a5c', '#ffb27a', 1.1, .7], [7, '#3f82c4', '#dfe3d8', '#ffd9a0', '#ffe2b8', 2.9, 1.15], [10, '#2a74c0', '#cfe3ec', '#fff0d0', '#fff4e2', 3.7, 1.35], [14, '#2b76c2', '#d2e4ea', '#fff0d0', '#fff2dc', 3.6, 1.35], [16.4, '#3a78b8', '#f0ddb8', '#ffcf8a', '#ffd9a0', 3.2, 1.1], [17.7, '#48609c', '#f5a066', '#ff8a45', '#ffa25e', 2.0, .8], [18.6, '#27335f', '#b0647a', '#c95a55', '#c98a8a', .8, .65], [19.6, '#0b1430', '#1b2747', '#2a3350', '#8198cc', 1, .7], [21.5, '#060d22', '#121d38', '#1c2748', '#8198cc', 1, .7]];
let envKey = '', envT = 0;
function setEnv(force) {
  const h = S.hour; let i = 1; while (i < KEY.length - 1 && KEY[i][0] < h) i++; const a = KEY[i - 1], b = KEY[i], f = clamp((h - a[0]) / (b[0] - a[0]), 0, 1), mix = k => C(a[k]).lerp(C(b[k]), f), num = k => a[k] + (b[k] - a[k]) * f;
  const night = clamp((h < 12 ? (6 - h) / .9 : (h - 18.1) / 1.1), 0, 1), w = S.sky, g = C('#a9b4b8').multiplyScalar(1 - night * .86);
  // 太陽：東(+x)升、南(+z)過中天、西(-x)落；夜間改為月光
  const ang = (h - 6) / 12 * Math.PI, dir = night > .6 ? new V3(.35, .75, .5) : new V3(Math.cos(ang), Math.max(.045, Math.sin(ang) * .92), .42); dir.normalize(); S.sun = dir; S.sunAlt = Math.asin(clamp(Math.sin(ang) * .9, -1, 1)) * 57.3;
  const over = w === 'rain' ? .82 : w === 'mist' ? .45 : 0, top = mix(1).lerp(g.clone().multiplyScalar(.72), over), hor = mix(2).lerp(g, over * .8); sky.u.uSun.value.copy(dir); sky.u.uTop.value.copy(top); sky.u.uHor.value.copy(hor); sky.u.uGlow.value.copy(mix(3)).multiplyScalar(1 - over); sky.u.uCloud.value = w === 'rain' ? 1.15 : w === 'mist' ? .75 : .5; U.uNight.value = night; U.uLeaf.value = .3 * Math.min(1, num(5) / 3.4) * (1 - night * .9);
  sun.color.copy(mix(4)); sun.intensity = num(5) * (1 - over * .85); hemi.color.copy(top).lerp(C('#ffffff'), .45); hemi.groundColor.copy(C('#5d5a38')).multiplyScalar(1 - night * .8); hemi.intensity = num(6) * (w === 'rain' ? .9 : .75); scene.environmentIntensity = .55; scene.fog.color.copy(hor).lerp(top, .12); scene.fog.density = w === 'mist' ? .0023 : w === 'rain' ? .0014 : .00026;
  sky.mistMat.color.copy(hor).lerp(C('#fff'), .5 * (1 - night)); sky.mistMat.opacity = w === 'mist' ? 1 : w === 'rain' ? .95 : h < 9 ? .85 : .42; terrain.G.uHorC.value.copy(hor); terrain.G.uTopC.value.copy(top); terrain.G.uMtC.value.copy(C('#37604a')).multiplyScalar(.05 + .85 * (1 - night) * Math.min(1, num(5) / 3)).lerp(hor, .05); terrain.G.uSunC.value.copy(mix(4)).multiplyScalar((1 - over) * (1 - night * .8)); terrain.G.uSunD.value.copy(dir); rain.visible = w === 'rain'; MAT.glass.emissiveIntensity = night * .95; MAT.lamp.emissiveIntensity = .15 + night * 3.2; renderer.toneMappingExposure = .98 + night * .2;
  const k = [Math.round(h * 5), w].join(); if (force || (k !== envKey && performance.now() - envT > 220)) { envKey = k; envT = performance.now(); sky.refresh(); }
  const hh = Math.floor(h), mm = Math.floor((h % 1) * 60); S.clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
X.setHour = (h, dur = 0) => { gsap.killTweensOf(S, 'hour'); if (dur) gsap.to(S, { hour: h, duration: dur, onUpdate: () => { setEnv(); ui.time(); } }); else { S.hour = h; setEnv(); ui.time(); } };
X.setMonth = (m, dur = 0) => { gsap.killTweensOf(S, 'month'); const up = () => { S.season = terrain.setSeason(S.month); if (!S.weather.live) { const t = [18, 19, 21.5, 24.3, 26.5, 28, 29, 28.7, 27.3, 25, 22.3, 19.2]; S.weather.temp = t[Math.floor(S.month) - 1]; S.weather.hum = 74 + Math.sin(S.month) * 4; } ui.time(); }; if (dur) gsap.to(S, { month: m, duration: dur, onUpdate: up }); else { S.month = m; up(); } };
X.setSky = w => { S.sky = w; S.wind = w === 'rain' ? 1.35 : w === 'mist' ? .35 : .8; U.uWind.value = S.wind; setEnv(true); ui.time(); };

// ── 粒子（茶水、水花、稻屑） ──
const PN = 260, pg = new THREE.BufferGeometry(), pp = new Float32Array(PN * 3).fill(-99), pc = new Float32Array(PN * 3), pv = Array.from({ length: PN }, () => ({ v: new V3(), l: 0, g: 1 })); let pi = 0; pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3)); const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: .06, vertexColors: true, transparent: true, opacity: .85 })); pts.frustumCulled = false; scene.add(pts);
X.burst = (p, col, n = 12, grav = 1) => { const c = C(col); for (let k = 0; k < n; k++) { const i = pi++ % PN, m = n > 5 ? 1 : .3; pp.set([p.x, p.y, p.z], i * 3); pc.set([c.r, c.g, c.b], i * 3); pv[i].v.set((Math.random() - .5) * 2.4 * m, Math.random() * 3 * m, (Math.random() - .5) * 2.4 * m); pv[i].l = 1.3; pv[i].g = grav; } pg.attributes.color.needsUpdate = true; };
ticks.push((t, dt) => { for (let i = 0; i < PN; i++) { const q = pv[i]; if (q.l <= 0) continue; q.l -= dt; q.v.y -= 9.8 * q.g * dt; pp[i * 3] += q.v.x * dt; pp[i * 3 + 1] = q.l > 0 ? pp[i * 3 + 1] + q.v.y * dt : -99; pp[i * 3 + 2] += q.v.z * dt; } pg.attributes.position.needsUpdate = true; });

// ── 鏡頭 ──
let cine = null, drifting = false; const tgt = new V3();
function fly(p, t, dur = 2.6, done) {
  cine?.kill(); const a = camera.position.clone(), b = new V3(...p), c = controls.target.clone(), d = new V3(...t), dist = a.distanceTo(b), lift = Math.min(170, Math.max(0, dist - 60) * .28); if (reduce) dur = Math.min(dur, .01); else dur = clamp(dur + dist / 260, 1.2, 5.6); const o = { k: 0 }; controls.enabled = false;
  cine = gsap.to(o, { k: 1, duration: dur, ease: 'power2.inOut', onUpdate: () => { const k = o.k, s = Math.sin(Math.PI * k); camera.position.lerpVectors(a, b, k); camera.position.y += lift * s; controls.target.lerpVectors(c, d, k); camera.lookAt(controls.target); }, onComplete: () => { cine = null; controls.enabled = true; controls.update(); done?.(); } });
}
function drift(p, t, dur) { cine?.kill(); const a = camera.position.clone(), c = controls.target.clone(), o = { k: 0 }; if (reduce) return; cine = gsap.to(o, { k: 1, duration: dur, ease: 'sine.inOut', onUpdate: () => { camera.position.lerpVectors(a, new V3(...p), o.k); controls.target.lerpVectors(c, new V3(...t), o.k); }, onComplete: () => { cine = null; } }); drifting = true; }
const stopCine = () => { if (cine) { cine.kill(); cine = null; controls.enabled = true; } drifting = false; };

// ── 導覽 ──
let tourId = 0;
X.go = async (i, { play = S.playing, from = 0, move = true } = {}) => {
  i = clamp(i, 0, STOPS.length - 1); const id = ++tourId, s = STOPS[i], change = i !== S.stop || move; Voice.stop(); if (S.biking) X.bike(false); X.endTalk(); S.stop = i; S.line = -1; S.visited.add(i); S.playing = play; ui.stop(s, i); caption(''); document.body.classList.toggle('narrating', play); Audio.duck(play);
  if (change) { fly(s.cams[0].p, s.cams[0].t, 1.8); if (S.sky !== 'rain' && Math.abs(S.hour - s.hour) > .2) X.setHour(s.hour, 2.4); }
  if (!play) return; await new Promise(r => setTimeout(r, change ? 1500 : 100)); let shot = 0;
  for (let l = from; l < s.lines.length; l++) { if (id !== tourId) return; S.line = l; ui.line(l); caption(s.lines[l]); const w = Math.min(s.cams.length - 1, Math.floor(l / s.lines.length * s.cams.length)); if (w !== shot && move && !S.userMoved) { shot = w; fly(s.cams[w].p, s.cams[w].t, 3); } const ok = await Voice.say(s.lines[l]); if (id !== tourId || !ok) return; await new Promise(r => setTimeout(r, 280)); }
  if (id !== tourId) return; caption(''); S.line = -1; ui.line(-1); await new Promise(r => setTimeout(r, 1200)); if (id !== tourId) return;
  if (i < STOPS.length - 1) { S.userMoved = false; X.go(i + 1, { play: true }); } else { X.pause(); X.toast('導覽完成。歡迎繼續自由探索，或騎上單車逛逛。'); }
};
X.pause = () => { tourId++; Voice.stop(); S.playing = false; Audio.duck(false); caption(''); document.body.classList.remove('narrating'); ui.stop(STOPS[S.stop], S.stop); };
X.toggle = () => { if (S.playing) { S.resume = Math.max(0, S.line); X.pause(); } else { S.userMoved = false; X.go(S.stop, { play: true, from: S.resume || 0, move: true }); S.resume = 0; } };
X.speakFrom = l => { S.userMoved = true; X.go(S.stop, { play: true, from: l, move: false }); };
function caption(t) { const c = $('#caption'); if (t) c.textContent = t; c.classList.toggle('show', !!t); }

// ── 對話 ──
let talkP = null;
X.talk = P => { if (S.playing) X.pause(); if (S.biking) X.bike(false); talkP = P; document.body.classList.add('talking'); const d = P.data, r = P.root.position, a = Math.atan2(camera.position.x - r.x, camera.position.z - r.z), k = P.scale; P.lookAt = camera.position; fly([r.x + Math.sin(a) * 3.2, r.y + 1.55 * k + .15, r.z + Math.cos(a) * 3.2], [r.x, r.y + (d.pose === 'wash' ? .8 : 1.2 * k), r.z], 1); ui.talk(d, t => X.answer(t)); X.answer(d.say); };
X.answer = async t => { if (!talkP) return; const P = talkP; P.talk = 3 + t.length * .22; $('#talk p').textContent = t; Audio.duck(true); await Voice.say(t); if (talkP === P) P.talk = Math.min(P.talk, .3); Audio.duck(false); };
X.endTalk = () => { if (!talkP) { $('#talk').hidden = true; document.body.classList.remove('talking'); return; } talkP.talk = 0; talkP = null; Voice.stop(); Audio.duck(false); $('#talk').hidden = true; document.body.classList.remove('talking'); };

// ── 騎單車 ──
let me = null; const keys = {}, stick = { x: 0, y: 0 };
X.bike = (on = !S.biking) => {
  if (on === !!S.biking) return; if (on) { if (S.playing) X.pause(); X.endTalk(); if (S.finder) X.finder(null); stopCine(); if (!me) { me = rider({ shirt: '#f5b81f', pants: '#2a3a4a', bag: '#c0242c' }, '#1f7a45'); me.g.traverse(m => { if (m.isMesh) m.castShadow = true; }); scene.add(me.g); me.trip = 0; } const near = STOPS[S.stop].id, st = { avenue: [120, -Math.PI / 2 + .184], tree: [-150, -Math.PI / 2 + .184], heaven: null }[near]; if (st) { me.x = st[0]; me.z = avenueZ(st[0]) + 1.2; me.ry = st[1]; } else if (near === 'heaven') { me.x = 25.8; me.z = 73; me.ry = -.9; } else { me.x = 258; me.z = avenueZ(258) + .4; me.ry = -Math.PI / 2 + .184; }
    me.v = 0; me.g.visible = true; S.biking = true; X.player = me; const b = new V3(-Math.sin(me.ry), 0, -Math.cos(me.ry)); fly([me.x + b.x * 5.4, 2.7, me.z + b.z * 5.4], [me.x, 1.35, me.z], .8); X.toast(touch ? '用右下搖桿騎乘，拖曳畫面可環顧四周。' : '用 W A S D 或方向鍵騎乘，拖曳畫面可環顧四周，空白鍵按鈴。'); canvas.focus({ preventScroll: true }); }
  else { S.biking = false; X.player = null; me.g.visible = false; $('#warn').hidden = true; }
  document.body.classList.toggle('riding', S.biking); $('#ride').hidden = !S.biking; resize(); $('#stick').hidden = !(S.biking && touch); $('#b-bike').setAttribute('aria-pressed', S.biking);
};
addEventListener('keydown', e => { if (e.target.matches?.('input,select,textarea') || $('#page').open) return; keys[e.code] = 1; if (S.biking && /Arrow|Space/.test(e.code)) { e.preventDefault(); if (e.code === 'Space') Audio.play('bell'); return; } if (S.biking && e.code === 'Escape') return X.bike(false); if (S.finder && e.code === 'Escape') return X.finder(null); if (e.code === 'Escape') return X.endTalk(); if (!S.biking && $('#start').classList.contains('off')) { if (e.code === 'ArrowRight') X.next(1); else if (e.code === 'ArrowLeft') X.next(-1); else if (e.code === 'Space' && !e.target.matches?.('button')) { e.preventDefault(); X.toggle(); } } }); addEventListener('keyup', e => { keys[e.code] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
{ const s = $('#stick'), mv = e => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; s.firstElementChild.style.transform = `translate(${x * 38}px,${y * 38}px)`; }; s.addEventListener('pointerdown', e => { s.setPointerCapture(e.pointerId); mv(e); }); s.addEventListener('pointermove', e => { if (s.hasPointerCapture(e.pointerId)) mv(e); }); const up = () => { stick.x = stick.y = 0; s.firstElementChild.style.transform = ''; }; s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up); }
let warnState = '';
ticks.push((t, dt) => {
  if (!S.biking) return; const f = clamp((keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - stick.y, -1, 1), s = clamp((keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0) - stick.x * .9, -1, 1), field = terrain.isField(me.x, me.z); const max = field ? 1.1 : 8.1; // 8.1 m/s ≒ 29 km/h，可刻意超速以觸發提醒
  me.v += (f > .05 ? f * 2.4 : f < -.05 ? f * 6 : -.7 * Math.sign(me.v) * Math.min(1, Math.abs(me.v))) * dt; me.v = clamp(me.v, -1.2, me.v > max ? Math.max(max, me.v - 9 * dt) : max); const turn = s * dt * clamp(Math.abs(me.v) * .6, 0, 1.15) * (1.25 - Math.abs(me.v) * .07) * Math.sign(me.v || 1); me.ry += turn; const nx = me.x + Math.sin(me.ry) * me.v * dt, nz = me.z + Math.cos(me.ry) * me.v * dt; const block = Math.hypot(nx - 266, nz - 158) < 3.4 || Math.hypot(nx + 170, nz - 249) < .9 || lineDist(nx, nz, FUZHEN) < 3.2 || lineDist(nx, nz, LINES.canalMain) < 1.7 && lineDist(nx, nz, LINES.jinxin2) > 2.6 && !terrain.roads.some(r => lineDist(nx, nz, r[1]) < 2.4); const ox = me.x, oz = me.z; if (block) me.v *= -.3; else { me.x = nx; me.z = nz; } const d = Math.hypot(me.x - ox, me.z - oz); me.trip += d;
  me.g.position.set(me.x, field ? .02 + Math.sin(t * 24) * .02 : .06, me.z); me.g.rotation.set(0, me.ry, -s * clamp(me.v * .035, 0, .2), 'YXZ'); me.move(d * Math.sign(me.v)); animate(me.P, t, dt);
  if (!cine) { const dx = me.x - ox, dz = me.z - oz; camera.position.x += dx; camera.position.z += dz; controls.target.set(me.x, 1.35, me.z); if (!drag && me.v > .5) { const off = camera.position.clone().sub(controls.target), want = Math.atan2(-Math.sin(me.ry), -Math.cos(me.ry)), cur = Math.atan2(off.x, off.z); let df = want - cur; df = Math.atan2(Math.sin(df), Math.cos(df)); off.applyAxisAngle(new V3(0, 1, 0), df * Math.min(1, dt * 1.5)); camera.position.copy(controls.target).add(off); } }
  const kmh = Math.abs(me.v) * 3.6, w = field ? '請勿騎入稻田，回到道路上' : kmh > 25 ? '超過 25 公里，請減速' : ''; if (w !== warnState) { warnState = w; $('#warn').hidden = !w; $('#warn').textContent = w; if (w) Audio.play('warn'); } ui.ride(kmh, me);
});

// ── 取景拍照 ──
X.finder = p => { S.finder = p; document.body.classList.toggle('finding', !!p); $('#finder').hidden = !p; resize(); if (!p) return; if (S.playing) X.pause(); if (S.biking) X.bike(false); X.endTalk(); $('#finder p').textContent = p.tip || '拖曳調整構圖，滾輪或雙指縮放。'; if (p.cam) { X.setMonth(p.month, 1.4); X.setSky('clear'); X.setHour(p.hour, 1.6); fly(p.cam.p, p.cam.t, 1.6); } };
X.shoot = () => { renderer.render(scene, camera); const w = canvas.width, h = canvas.height, fr = $('.fr').getBoundingClientRect(), k = w / innerWidth, c = document.createElement('canvas'); c.width = fr.width * k; c.height = fr.height * k; c.getContext('2d').drawImage(canvas, fr.left * k, fr.top * k, c.width, c.height, 0, 0, c.width, c.height); document.body.classList.add('flash'); setTimeout(() => document.body.classList.remove('flash'), 500); Audio.play('shutter'); c.toBlob(b => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `伯朗大道-${S.finder?.name || '隨拍'}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/jpeg', .92); if (S.finder?.id) { S.shots.add(S.finder.id); try { localStorage.setItem('shots', JSON.stringify([...S.shots])); } catch { } } X.toast(`已拍下照片，必拍點完成 ${S.shots.size} / ${PHOTOS.length}`); };
// 產生必拍點縮圖（直接由 3D 場景即時算圖）
X.thumbs = async (each) => { if (X.thumbCache) return X.thumbCache.forEach((u, i) => each(i, u)); X.thumbCache = []; const W = 480, H = 320, rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, colorSpace: THREE.SRGBColorSpace }), cam = new THREE.PerspectiveCamera(48, W / H, .12, 9000), keep = { h: S.hour, m: S.month, w: S.sky }; const buf = new Uint8Array(W * H * 4), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d'); S.busy = true;
  for (let i = 0; i < PHOTOS.length; i++) { const p = PHOTOS[i]; S.month = p.month; S.season = terrain.setSeason(p.month); S.hour = p.hour; S.sky = 'clear'; setEnv(true); cam.position.set(...p.cam.p); cam.lookAt(...p.cam.t); cam.updateMatrixWorld(); follow(cam.position, new V3(...p.cam.t)); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf); renderer.setRenderTarget(null); const im = ctx.createImageData(W, H), e = renderer.toneMappingExposure; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4; for (let c = 0; c < 3; c++) im.data[b + c] = TM[Math.min(255, buf[a + c])]; im.data[b + 3] = 255; } ctx.putImageData(im, 0, 0); const u = cv.toDataURL('image/jpeg', .85); X.thumbCache.push(u); each(i, u); await frame(); }
  rt.dispose(); S.hour = keep.h; S.month = keep.m; S.sky = keep.w; S.season = terrain.setSeason(S.month); setEnv(true); S.busy = false; };
// 離屏算圖不套用 tone mapping，這裡以查表近似主畫面的曲線
const TM = Array.from({ length: 256 }, (_, i) => { const l = Math.pow(i / 255, 2.2) * .9, y = l * (2.51 * l + .03) / (l * (2.43 * l + .59) + .14); return clamp(Math.pow(y, 1 / 2.2) * 255 * 1.02, 0, 255) | 0; });

function follow(cp, tp) { const d = new V3().subVectors(tp, cp); d.y = 0; const L = d.length() || 1; d.divideScalar(L); terrain.G.uCenter.value.set(cp.x + d.x * 26, cp.z + d.z * 26); const c = tier > 1 ? 46 : 34, a = Math.min(L, c * .8), high = clamp(cp.y / 30, 0, 1), r = c + high * 75; const cam = sun.shadow.camera; if (Math.abs(cam.right - r) > 4) { cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.updateProjectionMatrix(); } const st = r * 2 / sun.shadow.mapSize.x * 4, x = Math.round((cp.x + d.x * a * (1 + high)) / st) * st, z = Math.round((cp.z + d.z * a * (1 + high)) / st) * st; sun.target.position.set(x, 0, z); sun.position.set(x, 0, z).addScaledVector(S.sun, 220); sun.target.updateMatrixWorld(); }

// ── 指標互動：點擊、懸停、拖曳剛體 ──
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), plane = new THREE.Plane(), hitP = new V3(); let drag = false, down = null, grab = null, hover = null, hoverT = 0;
const cast = e => { ptr.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ptr, camera); ray.far = 160; const near = picks.filter(o => o.visible); const h = ray.intersectObjects(near, true).find(i => i.object.userData.info); return h && { info: h.object.userData.info, p: h.point }; };
function bindPointer() {
  canvas.addEventListener('pointerdown', e => { if (!e.isPrimary) { down = null; return; } drag = true; down = { x: e.clientX, y: e.clientY, t: performance.now() }; const h = cast(e); if (h?.info.grab && phys) { grab = h.info.grab; controls.enabled = false; phys.hold(grab); plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new V3()).negate(), h.p); canvas.setPointerCapture(e.pointerId); canvas.classList.add('grab'); $('#tip').hidden = true; Audio.play('wood'); } else canvas.classList.add('grab'); }, true);
  canvas.addEventListener('pointermove', e => { if (grab) { ptr.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ptr, camera); if (ray.ray.intersectPlane(plane, hitP)) phys.moveTo(hitP); return; } if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 && !S.userMoved) { S.userMoved = true; stopCine(); } if (drag || touch || performance.now() - hoverT < 70) return; hoverT = performance.now(); const h = cast(e), tip = $('#tip'); hover = h?.info; canvas.classList.toggle('hot', !!h); tip.hidden = !h; if (h) { tip.textContent = h.info.label; tip.style.left = clamp(e.clientX, 130, innerWidth - 130) + 'px'; tip.style.top = Math.max(60, e.clientY) + 'px'; } });
  const up = e => { drag = false; canvas.classList.remove('grab'); if (grab) { phys.drop(); grab = null; controls.enabled = true; down = null; return; } if (e.type === 'pointerup' && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 && performance.now() - down.t < 500) { const h = cast(e); if (h?.info.act) h.info.act(); else if (h && touch) X.toast(h.info.label); } down = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { $('#tip').hidden = true; }); canvas.addEventListener('wheel', () => { S.userMoved = true; stopCine(); }, { passive: true });
}

// ── 全景標籤 ──
const lab = STOPS.slice(1).map((s, i) => { const b = document.createElement('button'); b.textContent = s.short; b.tabIndex = -1; b.onclick = () => X.go(i + 1); $('#labels').append(b); const c = s.cams[0].t; return { b, p: new V3(s.id === 'avenue' ? 60 : c[0], s.id === 'tree' ? 11 : 9, s.id === 'avenue' ? avenueZ(60) : c[2]) }; }), pv3 = new V3();
function labels() { const show = camera.position.y > 24 && !S.finder && !S.biking; for (const l of lab) { pv3.copy(l.p).project(camera); const d = camera.position.distanceTo(l.p), ok = show && pv3.z < 1 && Math.abs(pv3.x) < .97 && pv3.y < .8 && pv3.y > -.8 && d < 1100; l.b.style.display = ok ? '' : 'none'; if (ok) l.b.style.transform = `translate(${((pv3.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - pv3.y) / 2 * innerHeight - 16).toFixed(1)}px) translate(-50%,-100%) scale(${clamp(1.05 - d / 1500, .72, 1).toFixed(2)})`; } }

X.next = d => { S.resume = 0; S.userMoved = false; X.go(S.stop + d); }; X.overview = () => { S.resume = 0; S.userMoved = false; if (S.finder) X.finder(null); X.go(0, { play: false }); };
X.resetItems = () => { phys?.reset(); X.toast('稻草捲、果箱與三角錐已回到原位。'); };
const ui = initUI(X, Voice, Audio); X.ui = ui;

// ── 即時天氣（Open-Meteo，不需金鑰；失敗時使用月份示意值） ──
X.loadWeather = async () => { try { const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=23.10&longitude=121.21&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,precipitation,cloud_cover&wind_speed_unit=ms&timezone=Asia%2FTaipei', { signal: AbortSignal.timeout(9000) }); const c = (await r.json()).current; S.weather = { temp: c.temperature_2m, hum: c.relative_humidity_2m, wind: c.wind_speed_10m, dir: c.wind_direction_10m, rain: c.precipitation, cloud: c.cloud_cover, time: c.time.slice(11), live: true }; } catch { S.weather.live = false; } };

function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 62 : 48; const open = w > 940 && h > 520 && $('#card').classList.contains('open') && !S.finder && !S.biking; camera.setViewOffset(w, h, open ? $('#card').offsetWidth / 2 - 40 : 0, 0, w, h); camera.updateProjectionMatrix(); }
X.relayout = resize;
async function boot() {
  if (!renderer) { ui.fallback(); return; }
  S.dpr = Math.min(devicePixelRatio || 1, tier > 2 ? 1.75 : tier > 1 ? 1.5 : 1.3); renderer.setPixelRatio(S.dpr); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; scene.fog = new THREE.FogExp2('#cfe3ec', .00026);
  controls = new OrbitControls(camera, canvas); Object.assign(controls, { enableDamping: true, dampingFactor: .07, minDistance: 1.6, maxDistance: 900, maxPolarAngle: Math.PI * .6, zoomSpeed: .9, rotateSpeed: .62, screenSpacePanning: false }); camera.position.set(330, 40, 330); controls.target.set(100, 0, 150); X.controls = controls; X.camera = camera;
  hemi = new THREE.HemisphereLight('#fff', '#555', 1); scene.add(hemi); sun = new THREE.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(tier > 2 ? 3072 : tier > 1 ? 2048 : 1024); sun.shadow.camera.near = 20; sun.shadow.camera.far = 480; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; scene.add(sun, sun.target);
  { const n = tier > 1 ? 5000 : 2200, p = new Float32Array(n * 6), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const x = (Math.random() - .5) * 70, y = Math.random() * 30, z = (Math.random() - .5) * 70; p.set([x, y, z, x + .05, y + .75, z], i * 6); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.LineBasicMaterial({ color: '#c8d6dc', transparent: true, opacity: .38, fog: false }); m.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', 'vec3 transformed=position;float k=floor(position.x*7.)*.13;float yy=position.y-mod(uTime*19.+k*30.,30.);transformed.y=yy<0.?yy+30.:yy;'); }; rain = new THREE.LineSegments(g, m); rain.frustumCulled = false; rain.visible = false; scene.add(rain); }
  progress(12, '正在鋪設稻田與水圳…'); await frame(); terrain = buildTerrain(scene, tier); X.terrain = terrain; progress(38, '正在堆疊中央山脈與雲層…'); await frame(); sky = buildSky(scene, renderer); S.season = terrain.setSeason(S.month); resize(); setEnv(true);
  progress(55, '正在搭建車站、穀倉與村莊…'); await frame(); world = buildProps(X); progress(80, '正在請大家就定位…'); await frame(); bindPointer(); ui.time(); ui.stop(STOPS[0], 0); follow(camera.position, controls.target); renderer.compile(scene, camera); progress(94, '最後整理…'); await frame(); addEventListener('resize', resize); renderer.setAnimationLoop(loop); progress(100); document.body.classList.add('ready'); $('#load-t').textContent = ''; for (const b of ['#s-auto', '#s-free']) $(b).disabled = false;
  import('./world/physics.js').then(m => m.buildPhysics(X)).then(p => { phys = p; X.phys = p; }).catch(e => console.warn('物理引擎未載入', e)); X.loadWeather(); setInterval(X.loadWeather, 15 * 60e3);
}
let last = performance.now(), T = 0, dispT = 0, audT = 0, slow = 0, orbitA = 0;
function loop(now) {
  const dt = Math.min(.05, (now - last) / 1000), real = (now - last) / 1000; last = now; if (S.busy || document.hidden) return; T += dt; U.uTime.value = T; S.fps += (1 / Math.max(.001, real) - S.fps) * .04;
  if (T > 5 && S.fps < 27) { slow += real; if (slow > 2.5 && S.dpr > .75) { S.dpr = Math.max(.75, S.dpr * .82); renderer.setPixelRatio(S.dpr); resize(); slow = 0; if (S.dpr < 1 && terrain.cards) { for (const c of terrain.cards) c.geometry.instanceCount = Math.floor(c.geometry.instanceCount * .75); } } } else slow = 0;
  if (!$('#start').classList.contains('off') && !reduce) { orbitA = T * .02; camera.position.set(330 + Math.sin(orbitA) * 60, 17, 262 - orbitA * 30); controls.target.set(70, 14, 190); camera.lookAt(controls.target); }
  terrain.canalN.offset.y -= dt * .55; terrain.lakeN.offset.x += dt * .012; terrain.lakeN.offset.y += dt * .008; for (const m of sky.mist) { m.position.z += dt * 2.2; if (m.position.z > 1300) m.position.z = -1600; } sky.sky.position.copy(camera.position); rain.position.set(camera.position.x, Math.max(0, camera.position.y - 12), camera.position.z);
  for (const f of ticks) f(T, dt); if (!cine && controls.enabled) { if (S.playing && !S.userMoved && !reduce) { const o = camera.position.clone().sub(controls.target).applyAxisAngle(new V3(0, 1, 0), dt * .012); camera.position.copy(controls.target).add(o); } controls.update(); } const tp = controls.target; if (camera.position.y < .5) camera.position.y = .5; if (!cine) { tp.x = clamp(tp.x, -600, 680); tp.z = clamp(tp.z, -850, 460); tp.y = clamp(tp.y, 0, 40); }
  follow(camera.position, tp); if (now - dispT > 160) { dispT = now; for (const d of displays) if (camera.position.distanceToSquared(d.getWorldPosition(pv3)) < 5000) d.userData.redraw(T); const a = Math.atan2(tp.x - camera.position.x, -(tp.z - camera.position.z)); $('#needle').style.transform = `rotate(${-a}rad)`; S.heading = (a * 57.3 + 360) % 360; }
  if (now - audT > 600) { audT = now; const c = camera.position, w = Math.min(lineDist(c.x, c.z, GEO.canalMain), lineDist(c.x, c.z, FUZHEN), Math.hypot(c.x - 324, c.z - 51), Math.hypot(c.x - 440, c.z + 340) - 40); Audio.update({ wind: S.wind, water: clamp(1 - w / 26, 0, 1) * clamp(1 - c.y / 40, 0, 1), train: S.train?.speed > 5 ? clamp(1 - lineDist(c.x, c.z, GEO.rail) / 120, 0, 1) : 0, night: U.uNight.value, rain: S.sky === 'rain', field: terrain.isField(c.x, c.z) ? 1 : .5, high: clamp(c.y / 100, 0, 1) }); }
  labels(); renderer.render(scene, camera);
}
X.enter = auto => { Audio.start(); $('#start').classList.add('off'); document.body.classList.remove('booting'); setTimeout(() => { $('#start').hidden = true; }, 800); camera.position.set(330, 40, 330); X.go(0, { play: auto }); };
X.debug = { scene, camera, S, ticks, get phys() { return phys; } }; if (new URLSearchParams(location.search).has('debug')) window.X = X;
boot().catch(e => { console.error(e); $('#load-t').textContent = '3D 場景啟動失敗，請重新整理頁面，或改用最新版 Chrome、Edge、Safari。'; });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !new URLSearchParams(location.search).has('nosw')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
