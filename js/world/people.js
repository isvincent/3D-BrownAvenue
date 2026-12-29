import * as THREE from 'three';
import { Kit, rng } from './kit.js';

const SKIN = '#d9a27c', SKIN2 = '#c58a62';
// 建立可動人物：以少量合併網格組成，四肢各有獨立關節
export function person(look = {}) {
  const L = { shirt: '#4c7fa8', pants: '#39424e', hat: 'none', hair: 'short', shoes: '#33302c', ...look }, sk = L.old ? SKIN2 : SKIN, hair = L.old ? '#8f8d88' : '#1f1916';
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const part = (parent, x, y, z, fn) => { const g = new THREE.Group(); g.position.set(x, y, z); const k = new Kit(); fn(k); k.build(g); parent.add(g); return g; };
  const hips = part(body, 0, .92, 0, k => { k.cap(.112, .1, 0, .01, 0, L.pants, { rz: Math.PI / 2, sz: .92 }); });
  const torso = part(hips, 0, .06, 0, k => {
    k.geo(new THREE.CylinderGeometry(.185, .15, .46, 16), 0, .27, 0, L.shirt, { sz: .66 }); k.ball(.186, 0, .49, 0, L.shirt, { sy: .5, sz: .68 }); k.cyl(.155, .152, .05, 0, .045, 0, '#2b2622', { sz: .7 });
    k.cyl(.052, .062, .12, 0, .59, .005, sk); for (const s of [-1, 1]) k.ball(.07, s * .185, .47, 0, L.shirt); for (let i = 0; i < 4; i++) k.ball(.008, 0, .13 + i * .09, .104 + i * .006, '#f2eee4', { seg: 6, seg2: 4, sz: .5 }); for (const s of [-1, 1]) k.box(.075, .02, .05, s * .038, .545, .062, L.shirt, { rz: s * -.5, rx: .7 });
    if (L.apron) k.box(.27, .46, .02, 0, .16, .125, L.apron);
    if (L.bag) { k.box(.28, .36, .15, 0, .3, -.19, L.bag); k.box(.2, .14, .05, 0, .22, -.28, L.bag); }
  });
  const head = part(torso, 0, .64, 0, k => {
    k.ball(.112, 0, .125, .005, sk, { sy: 1.2, sz: 1.04, seg: 20, seg2: 16 }); k.ball(.075, 0, .055, .03, sk, { sy: .75 }); k.ball(.019, 0, .115, .121, sk, { sy: 1.2 });
    for (const s of [-1, 1]) { k.ball(.018, s * .042, .145, .099, '#fbfaf7', { sy: .72, sz: .6 }); k.ball(.0105, s * .042, .145, .109, '#241712', { seg: 8, seg2: 6 }); k.box(.036, .007, .01, s * .043, .172, .107, hair, { rz: -s * .12 }); k.ball(.024, s * .113, .12, 0, sk, { sx: .45 }); k.ball(.02, s * .06, .095, .092, '#d98d74', { sz: .4, sy: .6 }); }
    k.box(.044, .008, .012, 0, .068, .108, '#9c4a41'); if (L.old) k.torus(.024, .003, -.042, .145, .112, '#444', { seg: 14 }).torus(.024, .003, .042, .145, .112, '#444', { seg: 14 });
    if (L.hair !== 'none') { k.geo(new THREE.SphereGeometry(.123, 20, 12, 0, 6.3, 0, 1.55), 0, .15, -.012, hair, { sy: 1.14, sz: 1.05, rx: -.28 }); if (L.hair === 'long') k.box(.2, .25, .06, 0, .03, -.09, hair).ball(.1, 0, -.09, -.09, hair, { sz: .35 }); if (L.hair === 'pony') k.cap(.034, .2, 0, .06, -.165, hair, { rx: .3 }); if (L.hair === 'bun') k.ball(.058, 0, .2, -.13, hair); }
    const y = .2; if (L.hat === 'straw') { k.geo(new THREE.ConeGeometry(.31, .17, 24, 1, true), 0, y + .09, 0, '#d8b974'); k.geo(new THREE.ConeGeometry(.3, .15, 24, 1, true).scale(-1, 1, 1), 0, y + .085, 0, '#a98848'); for (let i = 1; i < 4; i++) k.torus(.075 * i, .004, 0, y + .175 - i * .0415, 0, '#b08f4d', { rx: Math.PI / 2 }); }
    if (L.hat === 'cap' || L.hat === 'police') { const c = L.hat === 'police' ? '#1f2f4a' : '#c8452f'; k.geo(new THREE.SphereGeometry(.128, 18, 10, 0, 6.3, 0, 1.5), 0, y - .035, 0, c); k.cyl(.1, .11, .012, 0, y - .015, .1, c, { sz: .95 }); }
    if (L.hat === 'bucket' || L.hat === 'flower') { const c = L.hat === 'flower' ? '#c96f86' : '#b9aa82'; k.cyl(.098, .128, .12, 0, y + .04, 0, c, { seg: 20 }); k.geo(new THREE.CylinderGeometry(.13, .2, .05, 20, 1, true), 0, y - .03, 0, c); if (L.hat === 'flower') for (let i = 0; i < 7; i++) k.ball(.018, Math.cos(i * .9) * .124, y + .03 + (i % 2) * .03, Math.sin(i * .9) * .124, '#fff0c4', { seg: 6, seg2: 4 }); }
    if (L.hat === 'chef') { k.cyl(.12, .115, .09, 0, y + .03, 0, '#fff'); k.ball(.135, 0, y + .1, 0, '#fff', { sy: .5 }); }
    if (L.hat === 'beret') k.ball(.14, .02, y + .02, -.01, '#8a2f38', { sy: .36, rz: -.12 }); if (L.hat === 'helmet') { k.geo(new THREE.SphereGeometry(.142, 18, 10, 0, 6.3, 0, 1.5), 0, y - .05, 0, '#f0f0ea', { sz: 1.2 }); for (const s of [-1, 0, 1]) k.box(.018, .02, .24, s * .055, y + .072, 0, '#d8542f'); }
  });
  const arm = s => { const up = part(torso, s * .2, .47, 0, k => { k.geo(new THREE.CylinderGeometry(.055, .045, .28, 12), 0, -.14, 0, L.shirt).ball(.055, 0, 0, 0, L.shirt).ball(.044, 0, -.28, 0, L.shirt); }); const lo = part(up, 0, -.28, 0, k => { k.geo(new THREE.CylinderGeometry(.038, .029, .24, 10), 0, -.12, 0, sk); k.ball(.043, 0, -.265, .005, sk, { sz: .7, sy: 1.25 }); k.cap(.012, .035, s * -.035, -.255, .025, sk, { rz: s * -.5 }); }); up.rotation.z = s * .09; return { up, lo }; };
  const leg = s => { const up = part(hips, s * .085, -.04, 0, k => { k.geo(new THREE.CylinderGeometry(.082, .062, .42, 12), 0, -.2, 0, L.pants).ball(.063, 0, -.42, 0, L.pants).ball(.082, 0, 0, 0, L.pants); }); const lo = part(up, 0, -.42, 0, k => { k.geo(new THREE.CylinderGeometry(.062, .05, .38, 12), 0, -.19, 0, L.pants); k.box(.095, .075, .235, 0, -.42, .045, L.shoes); k.ball(.048, 0, -.42, .16, L.shoes, { sy: .72 }); }); return { up, lo }; };
  const P = { root, body, hips, torso, head, aL: arm(-1), aR: arm(1), lL: leg(-1), lR: leg(1), phase: Math.random() * 6, pose: 'idle', scale: L.scale || 1 }; root.scale.setScalar(P.scale); return P;
}
const set = (j, x, z) => { j.rotation.x = x; if (z !== undefined) j.rotation.z = z; };
export function animate(P, t, dt, speed = 0) {
  const p = P.phase + t, b = Math.sin(p * 1.7) * .012; P.torso.position.y = .06 + b * .4; P.torso.rotation.set(0, 0, 0); P.hips.position.y = .92; P.hips.rotation.x = 0; P.head.rotation.set(Math.sin(p * .6) * .05, Math.sin(p * .43) * .28, 0);
  set(P.aL.up, .04 + b, -.09); set(P.aR.up, .04 - b, .09); set(P.aL.lo, -.15); set(P.aR.lo, -.15); for (const l of [P.lL, P.lR]) { set(l.up, 0); set(l.lo, 0); }
  const pose = P.talk > 0 ? 'talk' : P.pose; if (P.talk > 0) P.talk -= dt;
  if (pose === 'wave' || (pose === 'talk' && P.talk > 3.2)) { set(P.aR.up, -.25, 2.5); set(P.aR.lo, -.3 , Math.sin(p * 7) * .38); }
  else if (pose === 'talk') { const g = Math.sin(p * 3.1); set(P.aR.up, -.55 + g * .22, .18); set(P.aR.lo, -1.05 + Math.sin(p * 4.3) * .3); set(P.aL.up, -.35 - g * .15, -.15); set(P.aL.lo, -.8); P.head.rotation.x = Math.sin(p * 5) * .05; P.head.rotation.y = 0; }
  else if (pose === 'photo') { set(P.aL.up, -1.15, .22); set(P.aR.up, -1.15, -.22); set(P.aL.lo, -1.25); set(P.aR.lo, -1.25); P.head.rotation.set(.05, 0, 0); }
  else if (pose === 'wash') { const s = Math.sin(p * 5); P.hips.position.y = .42; set(P.lL.up, -2.0, -.16); set(P.lR.up, -2.0, .16); set(P.lL.lo, 2.35); set(P.lR.lo, 2.35); P.torso.rotation.x = .75; set(P.aL.up, -.85 + s * .25); set(P.aR.up, -.85 - s * .25); set(P.aL.lo, -.35 - s * .2); set(P.aR.lo, -.35 + s * .2); P.head.rotation.x = -.35; }
  else if (pose === 'drink') { const k = Math.max(0, Math.sin(p * .8)); set(P.aR.up, -.7 - k * .55, -.1); set(P.aR.lo, -1.2 - k * .75); P.head.rotation.x = -k * .22; }
  else if (pose === 'sit') { P.hips.position.y = .5; for (const l of [P.lL, P.lR]) { set(l.up, -1.5); set(l.lo, 1.5); } set(P.aL.up, -.45); set(P.aR.up, -.45); set(P.aL.lo, -.7); set(P.aR.lo, -.7); }
  else if (pose === 'walk') { const w = p * 5.2 * Math.max(.6, speed), s = Math.sin(w), c = Math.cos(w); set(P.lL.up, -s * .52); set(P.lR.up, s * .52); set(P.lL.lo, Math.max(0, c) * .85 + .05); set(P.lR.lo, Math.max(0, -c) * .85 + .05); set(P.aL.up, s * .45); set(P.aR.up, -s * .45); set(P.aL.lo, -.4); set(P.aR.lo, -.4); P.hips.position.y = .905 + Math.abs(c) * .025; P.head.rotation.y = Math.sin(p * .4) * .15; }
  else if (pose === 'ride') { const a = P.crank || 0; P.hips.position.y = 1.0; P.hips.rotation.x = .12; P.torso.rotation.x = .32; for (const [l, o] of [[P.lL, 0], [P.lR, Math.PI]]) { const fy = Math.sin(a + o), fz = Math.cos(a + o); const tx = .2 + fz * .17, ty = -.67 + fy * .17, d = Math.min(.83, Math.hypot(tx, ty)), h1 = .42, h2 = .42, k = Math.acos(Math.max(-1, Math.min(1, (h1 * h1 + h2 * h2 - d * d) / (2 * h1 * h2)))), base = Math.atan2(tx, -ty), i = Math.acos(Math.max(-1, Math.min(1, (h1 * h1 + d * d - h2 * h2) / (2 * h1 * d)))); set(l.up, -(base + i) - .12); set(l.lo, Math.PI - k); } set(P.aL.up, -1.2, .05); set(P.aR.up, -1.2, -.05); set(P.aL.lo, -.28); set(P.aR.lo, -.28); P.head.rotation.x = -.28; P.head.rotation.y = Math.sin(p * .5) * .2; }
}

// 單車
export function bicycle(color = '#c8452f', opt = {}) {
  const g = new THREE.Group(), k = new Kit(), R = .33, m = { mat: 'metal' };
  const A = [0, .34, -.52], Bb = [0, .3, -.06], St = [0, .82, -.2], Hd = [0, .8, .36], Hb = [0, .62, .42], F = [0, .34, .55];
  for (const [a, b, r] of [[Bb, St, .017], [St, Hd, .017], [Bb, Hb, .02], [Hd, Hb, .02]]) k.rod(a, b, r, color, m); for (const s of [-1, 1]) { k.rod([s * .045, A[1], A[2]], Bb, .01, color, m).rod([s * .045, A[1], A[2]], St, .009, color, m).rod([s * .045, F[1], F[2]], [s * .03, Hb[1], Hb[2]], .011, color, m); }
  k.rod(St, [0, .93, -.23], .013, '#c9ccd0', m).rod(Hd, [0, .98, .31], .013, '#c9ccd0', m).rod([-.28, 1.02, .22], [.28, 1.02, .22], .012, '#c9ccd0', m).rod([-.28, 1.02, .22], [-.28, 1.0, .1], .016, '#222').rod([.28, 1.02, .22], [.28, 1.0, .1], .016, '#222').rod([0, .98, .31], [0, 1.02, .22], .014, '#c9ccd0', m);
  k.ball(.1, 0, .95, -.24, '#26221f', { sy: .4, sz: 1.35, sx: .8 }); k.box(.26, .17, .2, 0, .88, .56, '#8a6a42').box(.22, .02, .17, 0, .965, .56, '#4b3922'); k.torus(.08, .008, .03, .3, -.06, '#777', { ry: Math.PI / 2, mat: 'metal' }); k.ball(.03, 0, .74, .5, '#fff5d0'); k.box(.05, .035, .02, 0, .66, -.42, '#c3241d');
  for (const s of [0, 1]) k.geo(new THREE.TorusGeometry(R + .035, .016, 5, 18, 1.9), 0, .34, s ? .55 : -.52, color, { ry: Math.PI / 2, rx: 0, sx: 1, rz: 0 });
  k.build(g); const wheel = z => { const w = new THREE.Group(), q = new Kit(); q.torus(R, .021, 0, 0, 0, '#1c1c1c', { ry: Math.PI / 2, seg: 30 }).torus(R - .028, .009, 0, 0, 0, '#c9ccd0', { ry: Math.PI / 2, seg: 30, mat: 'metal' }).cyl(.022, .022, .09, 0, 0, 0, '#aaa', { rz: Math.PI / 2, mat: 'metal' }); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; q.rod([(i % 2 ? .02 : -.02), 0, 0], [0, Math.cos(a) * (R - .03), Math.sin(a) * (R - .03)], .0022, '#dfe2e4', { seg: 3, mat: 'metal' }); } q.build(w); w.position.set(0, .34, z); g.add(w); return w; };
  g.userData.wheels = [wheel(-.52), wheel(.55)]; const cr = new THREE.Group(), q = new Kit(); q.box(.018, .17, .025, .06, .085, 0, '#bbb', { mat: 'metal' }).box(.018, .17, .025, -.06, -.085, 0, '#bbb', { mat: 'metal' }).box(.09, .02, .07, .11, .17, 0, '#222').box(.09, .02, .07, -.11, -.17, 0, '#222'); q.build(cr); cr.position.set(0, .3, -.06); g.add(cr); g.userData.crank = cr; return g;
}
export function spin(b, d) { const a = d / .34; for (const w of b.userData.wheels) w.rotation.x += a; b.userData.crank.rotation.x += a * .42; }
export function rider(look, color) { const g = new THREE.Group(), b = bicycle(color), P = person({ hat: 'helmet', ...look }); P.pose = 'ride'; P.root.position.set(0, .02, -.2); g.add(b, P.root); return { g, b, P, move(d) { spin(b, d); P.crank = Math.PI / 2 - b.userData.crank.rotation.x; } }; }

// 白鷺鷥
export function egret() {
  const g = new THREE.Group(), k = new Kit(); k.ball(.16, 0, .5, 0, '#fbfbf8', { sz: 1.9, sy: .8, rx: -.25 }).rod([0, .55, .22], [0, .74, .3], .035, '#fbfbf8').rod([0, .74, .3], [0, .93, .27], .028, '#fbfbf8').ball(.048, 0, .95, .3, '#fbfbf8', { sz: 1.4 }).rod([0, .945, .35], [0, .93, .5], .012, '#d9a322', { r2: .002 }); for (const s of [-1, 1]) k.rod([s * .05, .42, 0], [s * .05, 0, .02], .009, '#25221e'); k.ball(.008, .03, .96, .33, '#111').ball(.008, -.03, .96, .33, '#111'); k.build(g);
  const wing = s => { const w = new THREE.Group(), q = new Kit(); q.box(.5, .014, .24, s * .25, 0, 0, '#fff').box(.34, .01, .17, s * .62, 0, -.03, '#f4f4ef', { ry: s * .2 }); q.build(w); w.position.set(s * .09, .56, 0); g.add(w); return w; }; g.userData.wings = [wing(-1), wing(1)]; return g;
}
