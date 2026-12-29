// 離線快取：網站程式採網路優先（更新立即生效），函式庫與圖示採快取優先。
const V = 'brown-avenue-v1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'js/main.js', 'js/ui.js', 'js/content.js', 'js/voice.js', 'js/audio.js', 'js/map.js', 'js/world/geo.js', 'js/world/kit.js', 'js/world/terrain.js', 'js/world/flora.js', 'js/world/people.js', 'js/world/props.js', 'js/world/physics.js', 'vendor/three/three.module.min.js', 'vendor/three/three.core.min.js', 'vendor/three/addons/OrbitControls.js', 'vendor/three/addons/BufferGeometryUtils.js', 'vendor/gsap/gsap.min.js', 'vendor/tone/Tone.js', 'vendor/rapier/rapier.mjs', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; // 地圖圖磚與天氣一律走網路
  const put = r => { if (r.ok) { const c = r.clone(); caches.open(V).then(q => q.put(e.request, c)); } return r; }, cached = () => caches.match(e.request, { ignoreSearch: true });
  if (/\/(vendor|icons)\//.test(u.pathname)) e.respondWith(cached().then(r => r || fetch(e.request).then(put)));
  else e.respondWith(fetch(e.request).then(put).catch(() => cached().then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
