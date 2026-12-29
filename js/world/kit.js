import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 所有共用 shader uniform（風、時間、夜晚程度）
export const U = { uTime: { value: 0 }, uWind: { value: 1 }, uNight: { value: 0 }, uLeaf: { value: .2 } };

export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
float gust(vec2 p,float t){return smoothstep(.38,.78,fbm(p*.035+vec2(-t*.11,t*.05)));}
`;

// 為標準材質加上世界座標雜訊，讓大面積牆面與地面不會死板
function grime(mat, amt = .22) {
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvWP=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;\n#else\nvWP=(modelMatrix*vec4(position,1.)).xyz;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float gq=fbm(vWP.xz*1.7+vWP.y*2.1)*.6+vn(vWP.xy*7.+vWP.z*7.)*.4; diffuseColor.rgb*=${(1 - amt * .6).toFixed(2)}+${(amt * 1.2).toFixed(2)}*gq;`);
  };
  return mat;
}
export const MAT = {
  solid: grime(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86 })),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .55 }),
  glass: new THREE.MeshStandardMaterial({ color: '#33505a', roughness: .07, metalness: .5, emissive: '#ffc87a', emissiveIntensity: 0 }),
  lamp: new THREE.MeshStandardMaterial({ color: '#fff2d6', emissive: '#ffd694', emissiveIntensity: .15 })
};

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color();

// Kit：收集基本幾何體並依材質合併，讓細節很多但 draw call 很少
export class Kit {
  constructor() { this.stack = [new THREE.Matrix4()]; this.bins = {}; }
  at(x, y, z, ry, fn) { const m = new THREE.Matrix4().makeRotationY(ry || 0).setPosition(x, y, z); this.stack.push(this.stack.at(-1).clone().multiply(m)); fn(this); this.stack.pop(); return this; }
  geo(g, x, y, z, color, o = {}) {
    g = g.index ? g.toNonIndexed() : g;
    E.set(o.rx || 0, o.ry || 0, o.rz || 0); Q.setFromEuler(E);
    M.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(o.sx || 1, o.sy || 1, o.sz || 1)).premultiply(this.stack.at(-1));
    g.applyMatrix4(M); g.deleteAttribute('uv'); g.deleteAttribute('uv1');
    const n = g.attributes.position.count, a = new Float32Array(n * 3); C.set(color || '#fff');
    for (let i = 0; i < n; i++) { a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    (this.bins[o.mat || 'solid'] ||= []).push(g); return this;
  }
  box(w, h, d, x, y, z, c, o) { return this.geo(new THREE.BoxGeometry(w, h, d), x, y, z, c, o); }
  cyl(rt, rb, h, x, y, z, c, o = {}) { return this.geo(new THREE.CylinderGeometry(rt, rb, h, o.seg || 12, 1, !!o.open), x, y, z, c, o); }
  ball(r, x, y, z, c, o = {}) { return this.geo(new THREE.SphereGeometry(r, o.seg || 14, o.seg2 || 10), x, y, z, c, o); }
  torus(r, t, x, y, z, c, o = {}) { return this.geo(new THREE.TorusGeometry(r, t, 7, o.seg || 28, o.arc || Math.PI * 2), x, y, z, c, o); }
  cap(r, l, x, y, z, c, o = {}) { return this.geo(new THREE.CapsuleGeometry(r, l, 5, 10), x, y, z, c, o); }
  // 兩點之間的桿件
  rod(a, b, r, c, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const g = new THREE.CylinderGeometry(o.r2 ?? r, r, L, o.seg || 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    A.add(B).multiplyScalar(.5); return this.geo(g, A.x, A.y, A.z, c, { mat: o.mat });
  }
  // 雙斜屋頂（屋脊沿 x）
  gable(w, d, h, x, y, z, c, o = {}) {
    const t = o.t || .18, s = Math.atan2(h, d / 2), L = Math.hypot(h, d / 2) + (o.eave ?? .5);
    for (const k of [1, -1]) this.box(w + (o.over ?? .8), t, L, x, y + h / 2 - (o.eave ?? .5) / 2 * Math.sin(s), z + k * (d / 4 + (o.eave ?? .5) / 2 * Math.cos(s)), c, { rx: k * s });
    if (o.wall) { const sh = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]); for (const k of [1, -1]) this.geo(new THREE.ExtrudeGeometry(sh, { depth: .15, bevelEnabled: false }), x + k * w / 2 - .08, y, z, o.wall, { ry: Math.PI / 2 }); }
    return this;
  }
  build(parent, o = {}) {
    const grp = new THREE.Group();
    for (const k in this.bins) { const m = new THREE.Mesh(mergeGeometries(this.bins[k]), MAT[k]); m.castShadow = o.cast !== false; m.receiveShadow = true; grp.add(m); }
    this.bins = {}; parent && parent.add(grp); return grp;
  }
}

export function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; }
export function tex(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export const FONT = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';

// 文字看板（回傳 Mesh，可指定中文直書或橫書）
export function sign(lines, w, h, { bg = '#5d3a1f', fg = '#fff', border = '#fff', px = 256, vertical = false, size, emissive = 0, radius = .06 } = {}) {
  if (w / h > 2.4 && px < 512) px = 512; if (w / h > 5) px = 1024;
  const H = Math.round(px * h / w * 2), W = px * 2;
  const c = canvas(W, H, x => {
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    if (border) { x.strokeStyle = border; const u = Math.min(W, H * 2.6); x.lineWidth = u * .018; const p = u * .035; x.beginPath(); x.roundRect(p, p, W - p * 2, H - p * 2, u * radius); x.stroke(); }
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    lines = [].concat(lines);
    if (vertical) { const s = size ? size * W : Math.min(W * .62, H * .86 / lines[0].length); x.font = `900 ${s}px ${FONT}`; [...lines[0]].forEach((ch, i) => x.fillText(ch, W / 2, H / 2 + (i - (lines[0].length - 1) / 2) * s * 1.12)); }
    else { const n = lines.length, s0 = Math.min(H * .74 / n, W); lines.forEach((l, i) => { let s = s0 * (i && n > 1 ? .62 : .84); x.font = `900 ${s}px ${FONT}`; const m = x.measureText(l).width; if (m > W * .88) { s *= W * .88 / m; x.font = `900 ${s}px ${FONT}`; } x.fillText(l, W / 2, H * (i + .5) / n + (n > 1 ? (i ? -H * .05 : H * .04) : 0)); }); }
  });
  const t = tex(c), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .6, emissive: '#fff', emissiveMap: t, emissiveIntensity: emissive }));
  return m;
}

// 動態顯示器：draw(ctx,w,h,t) 會被定期呼叫
export function display(w, h, px, draw) {
  const c = canvas(px, Math.round(px * h / w), () => {}), t = tex(c), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  m.userData.redraw = time => { draw(c.getContext('2d'), c.width, c.height, time); t.needsUpdate = true; }; m.userData.redraw(0); return m;
}

// 沿折線的路面緞帶
export function smooth(pts, step = 3, closed = false) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])), closed, 'centripetal'); const L = c.getLength();
  return c.getSpacedPoints(Math.max(2, Math.round(L / step))).map(p => [p.x, p.z]);
}
export function ribbon(pts, width, y = .04, off = 0, vScale = 1) {
  const pos = [], uv = [], idx = [], nor = []; let L = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (i) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    for (const s of [-1, 1]) { const o = off + s * width / 2; pos.push(pts[i][0] - dz * o, y, pts[i][1] + dx * o); uv.push((s + 1) / 2, L * vScale); nor.push(0, 1, 0); }
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
export function segDist(px, pz, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz); }
export function lineDist(px, pz, l) { let m = 1e9; for (let i = 1; i < l.length; i++) m = Math.min(m, segDist(px, pz, l[i - 1], l[i])); return m; }
