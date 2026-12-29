// MapLibre GL JS 真實地圖：內政部國土測繪中心正射影像／電子地圖＋ 3D 地形
import { STOPS, NEARBY } from './content.js';
let map, box, mode = 'photo';
const css = h => new Promise((ok, no) => { const e = document.createElement(h.endsWith('css') ? 'link' : 'script'); if (h.endsWith('css')) { e.rel = 'stylesheet'; e.href = h; } else e.src = h; e.onload = ok; e.onerror = no; document.head.append(e); });
export async function openMap(el, { onGo, status }) {
  box = el; if (map) { map.resize(); return map; } status('正在載入地圖…');
  try { await Promise.all([css('vendor/maplibre/maplibre-gl.css'), css('vendor/maplibre/maplibre-gl.js')]); } catch { status('地圖函式庫載入失敗，請重新整理頁面。'); return; }
  const wm = l => ({ type: 'raster', tiles: [`https://wmts.nlsc.gov.tw/wmts/${l}/default/GoogleMapsCompatible/{z}/{y}/{x}`], tileSize: 256, maxzoom: 19, attribution: '© 內政部國土測繪中心' });
  map = new maplibregl.Map({ container: el, center: [121.2125, 23.102], zoom: 14.1, pitch: 62, bearing: -72, maxPitch: 80, attributionControl: { compact: true }, style: { version: 8, sources: { photo: wm('PHOTO2'), emap: wm('EMAP5'), dem: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: '地形：Mapzen / AWS Terrain Tiles' } }, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#dfe8dc' } }, { id: 'photo', type: 'raster', source: 'photo' }, { id: 'emap', type: 'raster', source: 'emap', layout: { visibility: 'none' } }], terrain: { source: 'dem', exaggeration: 1.35 }, sky: { 'sky-color': '#7db4dc', 'horizon-color': '#eef3ee', 'fog-color': '#eef3ee', 'sky-horizon-blend': .6, 'horizon-fog-blend': .7, 'fog-ground-blend': .8 } } });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right'); map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
  map.once('load', async () => { status('');
    const { GEO } = await import('./world/geo.js'), LL = p => [p[0] / 30720 + 121.21, 23.105 - p[1] / 33222], line = l => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: l.map(LL) } });
    map.addSource('ctrl', { type: 'geojson', data: { type: 'FeatureCollection', features: [line(GEO.avenue), line(GEO.tiantang), line(GEO.jinxin2)] }, attribution: '© OpenStreetMap contributors' }); map.addLayer({ id: 'ctrl-b', type: 'line', source: 'ctrl', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#5d3a1f', 'line-width': 8 } }); map.addLayer({ id: 'ctrl', type: 'line', source: 'ctrl', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#f5b81f', 'line-width': 3.5 } }); });
  let bad = 0; map.on('error', () => { if (++bad === 4) status(navigator.onLine ? '部分圖磚暫時無法載入，請稍後再試。' : '目前離線，真實地圖需要網路。3D 導覽仍可使用。'); });
  const pin = (n, name, ll, text, id) => { const e = document.createElement('button'); e.className = 'pin'; e.type = 'button'; e.innerHTML = `<b>${n}</b><span>${name}</span>`; const c = document.createElement('div'); c.innerHTML = `<h3>${name}</h3><p>${text}</p><p><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${ll[1]},${ll[0]}">開啟 Google 地圖導航</a></p>`; if (id) { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = '在 3D 場景中查看'; b.onclick = () => onGo(id); c.append(b); } new maplibregl.Marker({ element: e, anchor: 'bottom' }).setLngLat(ll).setPopup(new maplibregl.Popup({ offset: 34, maxWidth: '280px' }).setDOMContent(c)).addTo(map); };
  STOPS.slice(1).forEach((s, i) => pin(i + 1, s.short, s.geo, s.lead, s.id)); NEARBY.filter(n => n.geo).forEach(n => pin('＋', n.name, n.geo, n.text)); return map;
}
export const setLayer = m => { mode = m; if (map) for (const l of ['photo', 'emap']) map.setLayoutProperty(l, 'visibility', l === m ? 'visible' : 'none'); };
let flying = 0;
export async function flyRoute(ids) { const id = ++flying; for (const s of ids) { const p = STOPS.find(x => x.id === s); if (id !== flying) return; map.flyTo({ center: p.geo, zoom: 16.4, pitch: 66, bearing: map.getBearing() + 28, duration: 4200, essential: true }); await new Promise(r => setTimeout(r, 5200)); } }
export const stopFly = () => { flying++; };
export const resetMap = () => { flying++; map?.flyTo({ center: [121.2125, 23.102], zoom: 14.1, pitch: 62, bearing: -72 }); };
