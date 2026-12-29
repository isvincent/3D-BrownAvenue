import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { GEO } from './geo.js';
import { rng, U, NOISE, canvas, tex, ribbon, smooth, lineDist } from './kit.js';

const B = { x0: -760, z0: -920, w: 1600, d: 1600 }; // 遮罩貼圖涵蓋範圍
const RES = 4096;

// 水面倒影：天空漸層、雲、兩側山稜與太陽反光
const REFL = `
uniform vec3 uHorC,uTopC,uMtC,uSunC,uSunD;
vec3 mirror(vec3 p,vec3 n){vec3 rd=reflect(normalize(p-cameraPosition),n);rd.y=abs(rd.y);float l=length(rd.xz)+1e-4,el=rd.y/l,az=atan(rd.z,rd.x);vec3 c=mix(uHorC,uTopC,pow(smoothstep(0.,.7,rd.y),.5));float cl=smoothstep(.5,.85,fbm(rd.xz/(rd.y+.13)*1.15+uTime*.006)+.12);c=mix(c,mix(vec3(1.),uHorC,.5)*max(uHorC.b,.02)*1.1,cl*.5*smoothstep(.02,.2,rd.y));
float rg=(rd.x<0.?.36:.24)*smoothstep(.05,.6,abs(rd.x)/l)*(.62+.6*vn(vec2(az*7.,2.))+.12*vn(vec2(az*31.,5.)));c=mix(c,mix(uMtC,uHorC,.03+el*.35),(1.-smoothstep(rg-.018,rg+.018,el))*.9);c+=uSunC*pow(max(dot(rd,uSunD),0.),420.)*2.5;return c;}
`;
export const LINES = {};
for (const k of ['avenue', 'tiantang', 'jinxin2', 'canal', 'canalMain', 'rail']) LINES[k] = smooth(GEO[k], 3);
export const TOWN = [[90, -720], [240, -760], [420, -790], [470, -640], [400, -560], [180, -540], [80, -600]];

// 清空區（建物底座）：[x,z,半徑]
export const CLEAR = [[300, -694, 26], [362, -622, 24], [221, -650, 18], [324, 51, 9], [92, 40, 7], [257, 186, 14], [263, 239, 15], [299, 331, 17], [-170, 249, 6], [-119, 275, 4], [-87, 62, 6], [-38, 163, 5], [266, 158, 6], [285, 186, 9], [99, 59, 4], [398, -283, 6]];

// 季節表：月份 → 稻高、成熟度、水面、花、密度、稻葉色
const S = [ // m,h,ripe,flood,flower,dens,color
  [1, .25, 0, .35, .55, .55, '#8a9a4a'], [2, .24, 0, 1, 0, .5, '#7fae4c'], [3, .5, 0, .45, 0, .85, '#6fae3c'], [4, .8, 0, .05, 0, 1, '#4f9634'],
  [5, .95, .45, 0, 0, 1, '#93a93c'], [6, .95, 1, 0, 0, 1, '#d8ae3c'], [7, .3, .1, .9, 0, .5, '#8fb04c'], [8, .5, 0, .4, 0, .85, '#6db23a'],
  [9, .82, 0, .04, 0, 1, '#569c36'], [10, .95, .5, 0, 0, 1, '#a3ad3e'], [11, .95, 1, 0, 0, 1, '#e0b23c'], [12, .6, 0, 0, 1, .95, '#d9c22c'], [13, .25, 0, .35, .55, .55, '#8a9a4a']];
export function season(m) { m = ((m - 1) % 12 + 12) % 12 + 1; const i = Math.min(11, Math.floor(m) - 1), f = m - Math.floor(m), a = S[i], b = S[i + 1], L = (k) => a[k] + (b[k] - a[k]) * f; return { h: L(1), ripe: L(2), flood: L(3), flower: L(4), dens: L(5), color: new THREE.Color(a[6]).lerp(new THREE.Color(b[6]), f) }; }

function maskCanvas(size) {
  const k = size / B.w, X = x => (x - B.x0) * k, Z = z => (z - B.z0) * k;
  return canvas(size, size, c => {
    // R=田區色差 G=稻田 B=泥地/水泥
    c.fillStyle = 'rgb(110,0,0)'; c.fillRect(0, 0, size, size);
    const r = rng(7), ang = .19; c.save(); c.translate(X(0), Z(0)); c.rotate(ang * 1);
    for (let z = -1200; z < 900; z += 17) { let x = -1200 + r() * 20; while (x < 1200) { const w = 30 + r() * 34; c.fillStyle = `rgb(${60 + r() * 150 | 0},255,0)`; c.fillRect((x + .45) * k, (z + .45) * k, (w - .9) * k, 16.1 * k); x += w; } }
    c.restore();
    const path = (l, w, col) => { c.strokeStyle = col; c.lineWidth = w * k; c.lineJoin = c.lineCap = 'round'; c.beginPath(); l.forEach((p, i) => i ? c.lineTo(X(p[0]), Z(p[1])) : c.moveTo(X(p[0]), Z(p[1]))); c.stroke(); };
    // 小鎮
    c.beginPath(); TOWN.forEach((p, i) => i ? c.lineTo(X(p[0]), Z(p[1])) : c.moveTo(X(p[0]), Z(p[1]))); c.closePath(); c.fillStyle = 'rgb(120,0,90)'; c.fill();
    // 大坡池岸
    c.beginPath(); GEO.lake.forEach((p, i) => i ? c.lineTo(X(p[0]), Z(p[1])) : c.moveTo(X(p[0]), Z(p[1]))); c.closePath(); c.fillStyle = 'rgb(90,0,0)'; c.fill(); c.lineWidth = 34 * k; c.strokeStyle = 'rgb(90,0,0)'; c.lineJoin = 'round'; c.stroke();
    for (const q of GEO.roads) path(q.slice(1), q[0] === 1 ? 5.4 : 9, 'rgb(105,0,0)');
    path(LINES.avenue, 8.4, 'rgb(105,0,0)'); path(LINES.tiantang, 7, 'rgb(105,0,0)'); path(LINES.jinxin2, 7.4, 'rgb(105,0,0)');
    path(LINES.canalMain, 5.4, 'rgb(105,0,0)'); path(LINES.canal, 5, 'rgb(105,0,0)'); path(LINES.rail, 13, 'rgb(130,0,120)'); path(FUZHEN, 7.5, 'rgb(105,0,0)');
    for (const [x, z, R] of CLEAR) if (R) { c.fillStyle = 'rgb(120,0,150)'; c.beginPath(); c.arc(X(x), Z(z), R * k, 0, 7); c.fill(); }
  });
}
export const FUZHEN = smooth([[113, -118], [104, -58], [94, -8], [92, 38], [91, 55.5]], 2); // 浮圳（示意線形）

// 沿湖外圍取一圈點（各方位最遠岸線再外擴 e 公尺），避免步道與樹落在水中
export function lakeRing(e, n = 30) { const cx = 468, cz = -405, P = GEO.lake, r = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; let m = 0; for (let j = 0; j < P.length; j++) { const p = P[j], q = P[(j + 1) % P.length]; for (let f = 0; f < 1; f += .2) { const x = p[0] + (q[0] - p[0]) * f - cx, z = p[1] + (q[1] - p[1]) * f - cz, d = Math.atan2(z, x) - a; if (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < .16) m = Math.max(m, Math.hypot(x, z)); } } r.push(m); } return r.map((m, i) => { const a = i / n * Math.PI * 2, s = Math.max(m, (r[(i + 1) % n] + r[(i + n - 1) % n]) / 2) + e; return [cx + Math.cos(a) * s, cz + Math.sin(a) * s]; }); }

export function buildTerrain(scene, tier) {
  const size = tier > 1 ? RES : 2048, mc = maskCanvas(size), mask = tex(mc, false); mask.colorSpace = THREE.NoColorSpace; mask.flipY = false; mask.anisotropy = 16;
  const small = canvas(1024, 1024, (c) => c.drawImage(mc, 0, 0, 1024, 1024)).getContext('2d').getImageData(0, 0, 1024, 1024).data;
  const isField = (x, z) => { const i = Math.floor((x - B.x0) / B.w * 1024), j = Math.floor((z - B.z0) / B.d * 1024); return i >= 0 && j >= 0 && i < 1024 && j < 1024 && small[(j * 1024 + i) * 4 + 1] > 128; };
  const G = { uMask: { value: mask }, uCol: { value: new THREE.Color() }, uRipe: { value: 0 }, uFlood: { value: 0 }, uFlower: { value: 0 }, uH: { value: 1 }, uDens: { value: 1 }, uCenter: { value: new THREE.Vector2() }, uHorC: { value: new THREE.Color() }, uTopC: { value: new THREE.Color() }, uMtC: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSunD: { value: new THREE.Vector3(0, 1, 0) } };
  const common = `uniform sampler2D uMask;uniform vec3 uCol;uniform float uRipe,uFlood,uFlower,uTime,uWind;varying vec3 vW;` + NOISE;
  // 地面
  const gm = new THREE.MeshStandardMaterial({ roughness: 1 });
  gm.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + common + 'float gWet;vec3 gN;' + REFL)
      .replace('#include <color_fragment>', `
      vec2 muv=(vW.xz-vec2(${B.x0}.,${B.z0}.))/vec2(${B.w}.,${B.d}.); vec4 mk=texture2D(uMask,clamp(muv,.001,.999)); if(muv.x<0.||muv.y<0.||muv.x>1.||muv.y>1.){mk=vec4(.4,smoothstep(.45,.5,vn(vW.xz*.02)),0.,1.);}
      float fd=1.-smoothstep(14.,90.,length(vW-cameraPosition));float n1=fbm(vW.xz*.35),n2=mix(.5,vn(vW.xz*3.1),fd*.8+.2),n3=mix(.5,vn(vW.xz*11.),fd);
      vec3 grass=mix(vec3(.12,.19,.045),vec3(.24,.29,.09),n1)*(.7+.5*n3);
      vec3 dirt=mix(vec3(.30,.255,.19),vec3(.46,.42,.35),n1)*(.8+.35*n3);
      vec3 mud=mix(vec3(.115,.085,.055),vec3(.2,.155,.1),n2);
      float g=gust(vW.xz,uTime)*uWind; float dist=length(vW-cameraPosition);
      vec3 rice=uCol*(.72+mk.r*.5)*(.8+.28*n2+.3*g*(1.-uFlood)); rice=mix(rice,vec3(.85,.68,.05)*(.8+.4*n2),uFlower*step(.35,mk.r)*.8);
      float cover=mix(1.,.16+.5*smoothstep(60.,420.,dist),uFlood); rice=mix(mud,rice,cover); rice*=mix(.55,1.,smoothstep(12.,90.,dist));
      vec3 base=mix(grass,dirt,smoothstep(.2,.55,mk.b)); base=mix(base,rice,smoothstep(.35,.65,mk.g));
      gWet=uFlood*smoothstep(.5,.8,mk.g)*(1.-.35*step(.62,mk.r)); vec3 vd=normalize(cameraPosition-vW); float fr=pow(1.-max(vd.y,0.),4.);
      gWet*=(1.-cover*.45)*(.3+.7*fr)*(1.-smoothstep(300.,900.,dist)); gN=normalize(vec3((vn(vW.xz*1.6+uTime*.5)-.5)*.045*uWind,1.,(vn(vW.zx*1.4-uTime*.4)-.5)*.045*uWind)); diffuseColor.rgb=base;`)
      .replace('#include <opaque_fragment>', 'if(gWet>.01)outgoingLight=mix(outgoingLight,mirror(vW,gN),gWet);\n#include <opaque_fragment>');
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000, 60, 60).rotateX(-Math.PI / 2), gm); ground.receiveShadow = true; scene.add(ground);

  // 稻株：跟隨視點循環取樣的 instanced 卡片
  const atlas = tex(canvas(1024, 512, (c, w, h) => {
    const r = rng(3), blade = (x, y0, len, bend, wd, col) => { c.strokeStyle = col; c.lineCap = 'round'; const ex = x + bend, ey = y0 - len; for (let i = 0; i < 9; i++) { const a = i / 9, b = (i + 1) / 9, q = t => [x + bend * t * t, y0 - len * (1.25 * t - .25 * t * t)]; c.lineWidth = wd * (1 - a * .85); c.beginPath(); c.moveTo(...q(a)); c.lineTo(...q(b)); c.stroke(); } return [ex, ey]; };
    const g = (v) => `rgb(${v},${v},${v})`;
    for (let k = 0; k < 3; k++) {
      const cx = 171 + k * 341; c.save(); c.beginPath(); c.rect(cx - 168, 0, 336, 512); c.clip();
      for (let i = 0; i < 74; i++) { const t = r() * 2 - 1; blade(cx + t * 92, h + 4, 210 + r() * 240 * (1 - Math.abs(t) * .25), t * 58 + (r() - .5) * 95, 7 + r() * 5, g(120 + r() * 135 | 0)); }
      if (k === 1) for (let i = 0; i < 30; i++) { const x = cx + (r() * 2 - 1) * 105, y = 60 + r() * 130, d = r() < .5 ? -1 : 1; for (let j = 0; j < 17; j++) { const a = j / 17, px = x + d * 48 * a, py = y + a * a * 92; c.fillStyle = `rgb(255,${205 + r() * 40 | 0},${120 + r() * 50 | 0})`; c.beginPath(); c.ellipse(px + (r() - .5) * 9, py, 4.6, 8, d * .5, 0, 7); c.fill(); } }
      if (k === 2) for (let i = 0; i < 150; i++) { const x = cx + (r() + r() - 1) * 140, y = 22 + r() * r() * 250; for (let p = 0; p < 4; p++) { c.fillStyle = `rgb(255,${225 + r() * 30 | 0},${r() * 60 | 0})`; c.beginPath(); c.arc(x + Math.cos(p * 1.57) * 5, y + Math.sin(p * 1.57) * 5, 5, 0, 7); c.fill(); } }
      c.restore();
    }
  }), false); atlas.generateMipmaps = true;
  function rice(count, L, w, spread) {
    const g = new THREE.InstancedBufferGeometry(), base = []; for (const a of [.3, .3 + Math.PI / 2]) { const p = new THREE.PlaneGeometry(1, 1, 1, 2).translate(0, .5, 0).rotateY(a); base.push(p); }
    const m = mergeGeometries(base); g.index = m.index; for (const k of ['position', 'uv']) g.setAttribute(k, m.attributes[k]); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(m.attributes.position.count).fill([0, 1, 0]).flat(), 3));
    const n = Math.round(Math.sqrt(count)), o = new Float32Array(n * n * 4), r = rng(99); for (let i = 0; i < n * n; i++) { o[i * 4] = ((i % n) + r() * spread) / n; o[i * 4 + 1] = (Math.floor(i / n) + r() * spread) / n; o[i * 4 + 2] = r(); o[i * 4 + 3] = r() * 6.28; }
    g.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n * n;
    const mt = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: .42, side: THREE.DoubleSide });
    mt.onBeforeCompile = s => {
      Object.assign(s.uniforms, G, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aO;uniform float uH,uDens;uniform vec2 uCenter;varying float vHt;varying float vG;varying float vRnd;varying float vFl;' + common)
        .replace('#include <uv_vertex>', `#include <uv_vertex>
        vec2 wp=mod(aO.xy*${L.toFixed(1)}-uCenter,${L.toFixed(1)})-${(L / 2).toFixed(1)}+uCenter; vec2 mu=(wp-vec2(${B.x0}.,${B.z0}.))/${B.w}.; vec4 mk=texture2D(uMask,mu);
        float ok=step(.9,mk.g)*step(aO.z,uDens)*(1.-smoothstep(${(L * .40).toFixed(1)},${(L * .5).toFixed(1)},length(wp-uCenter))); vRnd=mk.r;
        float fl=step(.35,mk.r)*step(fract(aO.z*7.),uFlower); vFl=fl; float col=fl>.5?2.:(fract(aO.z*13.)<uRipe*1.1?1.:0.); vMapUv=vec2((uv.x*.96+.02+col)/3.,uv.y);`)
        .replace('#include <begin_vertex>', `float c0=cos(aO.w),s0=sin(aO.w); vec3 transformed=position; float hh=uH*(.82+.36*fract(aO.z*31.))*ok; transformed.xz=mat2(c0,-s0,s0,c0)*transformed.xz*${w.toFixed(2)}*(.55+.45*uH)*step(.01,ok); transformed.y*=hh;
        vG=gust(wp,uTime)*uWind; float b=position.y*position.y; transformed.xz+=wp+b*hh*vec2(-.34,.14)*(vG*1.2+.25*sin(uTime*2.3+wp.x*.7+wp.y*.4+aO.w)*uWind); transformed.y-=b*hh*vG*.16; vHt=position.y; vW=transformed;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHt;varying float vG;varying float vRnd;varying float vFl;' + common)
        .replace('#include <map_fragment>', `vec4 tx=texture2D(map,vMapUv); diffuseColor.a=tx.a; float gr=max(tx.r-tx.b,0.)*2.2; vec3 rc=uCol*(.8+vRnd*.45)*mix(.38,1.22,vHt)*(.45+tx.r*.75)*(1.+.42*vG); if(vFl>.5){rc=mix(vec3(.2,.33,.08)*tx.r*1.3*mix(.4,1.,vHt),vec3(.98,.78,.03),smoothstep(.3,.7,gr*.6));}else{rc=mix(rc,mix(uCol*1.5,vec3(.92,.62,.2)*(.7+.5*vHt),smoothstep(.2,.8,uRipe)),clamp(gr,0.,1.)*.65);} diffuseColor.rgb=rc;`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
    };
    const mesh = new THREE.Mesh(g, mt); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh); return mesh;
  }
  const cards = tier > 2 ? [rice(78000, 96, .78, .95), rice(48000, 340, 2.3, .95)] : tier > 1 ? [rice(42000, 78, .84, .95), rice(24000, 250, 2.3, .95)] : [rice(15000, 52, .92, .95), rice(9000, 170, 2.6, .95)];

  // 道路
  const asphalt = tex(canvas(256, 512, (c, w, h) => { const r = rng(5); c.fillStyle = '#6b6c69'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const v = 70 + r() * 90 | 0; c.fillStyle = `rgba(${v},${v},${v - 4},.35)`; c.fillRect(r() * w, r() * h, 2, 2); } c.strokeStyle = 'rgba(40,40,40,.35)'; for (let i = 0; i < 6; i++) { c.beginPath(); let x = r() * w, y = r() * h; c.moveTo(x, y); for (let j = 0; j < 8; j++) c.lineTo(x += (r() - .5) * 40, y += r() * 30); c.stroke(); } }));
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
  const concrete = tex(canvas(256, 256, (c, w, h) => { const r = rng(8); c.fillStyle = '#a5a299'; c.fillRect(0, 0, w, h); for (let i = 0; i < 6000; i++) { const v = 130 + r() * 70 | 0; c.fillStyle = `rgba(${v},${v - 2},${v - 10},.3)`; c.fillRect(r() * w, r() * h, 2, 2); } c.fillStyle = 'rgba(60,58,50,.5)'; c.fillRect(0, 0, w, 3); })); concrete.wrapS = concrete.wrapT = THREE.RepeatWrapping;
  const mk = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: .92, polygonOffset: true, polygonOffsetFactor: -(o.p || 1), polygonOffsetUnits: -(o.p || 1) });
  const add = (gs, m) => { const q = new THREE.Mesh(mergeGeometries(gs), m); q.receiveShadow = true; scene.add(q); return q; };
  const RW = [0, 3.2, 5.4, 6.6], roads = GEO.roads.map(q => [q[0], smooth(q.slice(1), 5)]);
  add(roads.filter(q => q[0] > 1).map((q, i) => ribbon(q[1], RW[q[0]], .035 + i * .0002, 0, .15)), mk(asphalt)); add(roads.filter(q => q[0] === 1).map((q, i) => ribbon(q[1], 3.2, .022 + i * .0001, 0, .25)), mk(concrete));
  add([ribbon(LINES.avenue, 5.4, .05, 0, .12), ribbon(LINES.jinxin2, 4.4, .046, 0, .14)], mk(asphalt, { p: 2 })); add([ribbon(LINES.tiantang, 3.8, .054, 0, .25)], mk(concrete, { p: 3 }));
  const white = new THREE.MeshStandardMaterial({ color: '#e9e8e0', roughness: .8, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  const lines = [ribbon(LINES.avenue, .12, .062, 2.45), ribbon(LINES.avenue, .12, .062, -2.45)]; for (const q of roads) if (q[0] > 1) for (const s of [1, -1]) lines.push(ribbon(q[1], .12, .055, s * (RW[q[0]] / 2 - .25))); add(lines, white);
  const yellow = new THREE.MeshStandardMaterial({ color: '#e0a21c', roughness: .8, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }); add(roads.filter(q => q[0] > 1).flatMap(q => [ribbon(q[1], .1, .055, .1), ribbon(q[1], .1, .055, -.1)]), yellow);

  // 水面
  const wn = tex(canvas(256, 256, (c, w, h) => { const d = c.createImageData(w, h), f = (x, y) => Math.sin(x * .0491 * 2 + Math.sin(y * .0491) * 2) + Math.sin(y * .0491 * 3 + Math.sin(x * .0491 * 2) * 1.5) * .6 + Math.sin((x + y) * .0491 * 5) * .25; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = f(x + 1, y) - f(x - 1, y), b = f(x, y + 1) - f(x, y - 1), i = (y * w + x) * 4; d.data[i] = 128 + a * 130; d.data[i + 1] = 128 + b * 130; d.data[i + 2] = 255; d.data[i + 3] = 255; } c.putImageData(d, 0, 0); }), false); wn.wrapS = wn.wrapT = THREE.RepeatWrapping;
  const canalMat = new THREE.MeshStandardMaterial({ color: '#4d7f78', roughness: .08, metalness: .15, normalMap: wn, normalScale: new THREE.Vector2(.45, .45) });
  const lakeN = wn.clone(); lakeN.wrapS = lakeN.wrapT = THREE.RepeatWrapping; lakeN.repeat.set(.09, .09);
  const lakeMat = new THREE.MeshStandardMaterial({ color: '#2c4a40', roughness: 1 });
  lakeMat.onBeforeCompile = s => { Object.assign(s.uniforms, U, G); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;uniform float uTime,uWind;' + NOISE + REFL).replace('#include <normal_fragment_maps>', 'float ld=length(vWP-cameraPosition);vec2 w1=vWP.xz*.9+uTime*vec2(.35,.2),w2=vWP.zx*2.3-uTime*vec2(.3,.45);float am=.085*uWind*(.35+fbm(vWP.xz*.05+uTime*.02))/(1.+ld*.012);vec3 wn=vec3((vn(w1)-.5)+(vn(w2)-.5)*.6,1./max(am,.001)*.5,(vn(w1+7.)-.5)+(vn(w2+9.)-.5)*.6);wn=normalize(wn);').replace('#include <opaque_fragment>', 'float lf=.35+.65*pow(1.-max(normalize(cameraPosition-vWP).y,0.),3.);outgoingLight=mix(outgoingLight,mirror(vWP,wn),lf);\n#include <opaque_fragment>'); };
  const lake = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(GEO.lake.map(p => new THREE.Vector2(p[0], -p[1])))).rotateX(-Math.PI / 2), lakeMat); lake.position.y = .07; lake.receiveShadow = true; scene.add(lake);
  add([ribbon(LINES.canalMain, 2.4, .1, 0, .3), ribbon(LINES.canal, 1.9, .1, 0, .3)], canalMat);
  const bank = []; for (const [l, w] of [[LINES.canalMain, 2.4], [LINES.canal, 1.9]]) for (const s of [1, -1]) { bank.push(ribbon(l, .3, .3, s * (w / 2 + .15), .3)); for (const q of [0, .3]) { const g = ribbon(l, .01, 0, s * (w / 2 + q)), p = g.attributes.position; for (let i = 1; i < p.count; i += 2) p.setY(i, .3); bank.push(g); } } const bm = mk(concrete); bm.side = THREE.DoubleSide; add(bank, bm);
  // 大坡池環湖步道
  const rim = smooth(lakeRing(9), 4, true); add([ribbon(rim, 2.6, .05, 0, .3)], mk(concrete, { p: 2 }));

  // 山脈
  const mGeo = (x0, x1, z0, z1, nx, nz, hmax, seed, side) => {
    const g = new THREE.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position, col = new Float32Array(p.count * 3), r = rng(seed), ox = r() * 99, c = new THREE.Color(); const H = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }, N = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (H(i, j) * (1 - a) + H(i + 1, j) * a) * (1 - b) + (H(i, j + 1) * (1 - a) + H(i + 1, j + 1) * a) * b; };
    const ridge = (x, y) => { let s = 0, a = .55, w = 1; for (let i = 0; i < 6; i++) { let n = 1 - Math.abs(N(x, y) * 2 - 1); n *= n * w; w = Math.min(1, n * 1.8); s += n * a; x = x * 2.07 + 5; y = y * 2.07 + 3; a *= .5; } return s; };
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) + .5, v = p.getY(i) + .5, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * v, e = Math.min(1, side > 0 ? u : 1 - u), rise = Math.pow(Math.min(1, e * 1.25), .85) * Math.min(1, (1 - e) * 6 + .25), rg = ridge(x * .00115 + ox, z * .00098), h = Math.max(-4, ((1 - Math.exp(-1.55 * rg)) * .98 + .1) * rise * hmax - (e < .06 ? 6 : 0)); p.setXYZ(i, x, h, z); const t = h / hmax; c.setRGB(.045 + t * .06, .115 + t * .05, .045 + t * .1).multiplyScalar(.75 + N(x * .05, z * .05) * .6); col.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals(); return g;
  };
  const mm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), seg = tier > 1 ? 1 : .6;
  mm.onBeforeCompile = s => { s.uniforms.uLeaf = U.uLeaf; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLeaf;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*uLeaf*1.1;'); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=(.5+.6*fbm(vWP.xz*.022))*(.6+.8*fbm(vWP.xz*.11+vWP.y*.07));'); };
  for (const a of [[-2700, -760, -2600, 2400, 90 * seg | 0, 190 * seg | 0, 860, 11, -1], [760, 2100, -2600, 2400, 70 * seg | 0, 190 * seg | 0, 430, 23, 1]]) { const m = new THREE.Mesh(mGeo(...a), mm); scene.add(m); }

  return { G, ground, isField, cards, canalN: wn, lakeN, roads, lakeMat, canalMat,
    setSeason(m) { const s = season(m); G.uCol.value.copy(s.color); G.uRipe.value = s.ripe; G.uFlood.value = s.flood; G.uFlower.value = s.flower; G.uH.value = Math.max(.2, s.h); G.uDens.value = s.dens; return s; } };
}

export function buildSky(scene, renderer) {
  const u = { uSun: { value: new THREE.Vector3() }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uCloud: { value: .5 }, uTime: U.uTime, uNight: U.uNight, uEnv: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u, vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vD;uniform vec3 uSun,uTop,uHor,uGlow;uniform float uCloud,uTime,uNight,uEnv;${NOISE}
    void main(){vec3 d=normalize(vD);float y=max(d.y,0.);vec3 c=mix(uHor,uTop,pow(smoothstep(0.,.7,y),.5));float s=max(dot(d,uSun),0.);
    c+=uGlow*(pow(s,6.)*.32+pow(s,48.)*.5); c+=vec3(1.,.93,.78)*(smoothstep(.9994,.9999,s)*14.+pow(s,900.)*.5)*(1.-uNight)*(1.-uEnv);
    if(d.y>.01){vec2 p=d.xz/(d.y+.13);float f=fbm(p*1.15+uTime*.006)+.35*fbm(p*4.3-uTime*.01)-.17;float cl=smoothstep(1.-uCloud*.7,1.32-uCloud*.6,f+.18);float lit=smoothstep(.2,.9,fbm(p*1.15+uSun.xz*.25+uTime*.006));vec3 cc=mix(mix(vec3(1.02),uGlow*1.1+.2,.35),uHor*.72,lit*.6)*mix(1.,.09,uNight);c=mix(c,cc,cl*smoothstep(.01,.16,d.y)*.92);
      if(uNight>.2){vec2 q=floor(d.xz/(d.y+.35)*190.);float st=step(.9965,h21(q));c+=st*uNight*(1.-cl)*(.4+.6*h21(q+3.));}}
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 20), mat); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  const envScene = new THREE.Scene(), envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), mat); envScene.add(envSky); const pm = new THREE.PMREMGenerator(renderer); let rt = null;
  const refresh = () => { u.uEnv.value = 1; const n = pm.fromScene(envScene, 0, .1, 100); u.uEnv.value = 0; scene.environment = n.texture; rt && rt.dispose(); rt = n; };
  // 山嵐
  const ct = tex(canvas(512, 128, (c, w, h) => { const r = rng(12); for (let i = 0; i < 90; i++) { const x = 60 + r() * (w - 120), y = h * .55 + (r() - .5) * 40, R = 14 + r() * 30, g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); } }));
  const mist = [], r = rng(31), mist0 = new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, opacity: .8 }); for (let i = 0; i < 16; i++) { const west = i < 11, m = new THREE.Mesh(new THREE.PlaneGeometry(700 + r() * 600, 90 + r() * 70), mist0); m.position.set(west ? -930 - r() * 260 : 900 + r() * 200, 95 + r() * 120, -1500 + r() * 2700); m.rotation.y = west ? Math.PI / 2 : -Math.PI / 2; scene.add(m); mist.push(m); }
  return { sky, u, refresh, mist, mistMat: mist0 };
}
