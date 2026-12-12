// usage: node osmraster.mjs lat lon half_m cell_m out.f32  -> N*N float32 building heights (row 0 = north edge, col 0 = west edge)
import { VectorTile } from '@mapbox/vector-tile'; import Pbf from 'pbf'; import fs from 'fs';
const [lat0, lon0, half, cell] = process.argv.slice(2, 6).map(Number); const out = process.argv[6]; const N = Math.round(2 * half / cell);
const D2R = Math.PI / 180, R = 6378137; const z = 14;
const lon2x = (lon) => (lon + 180) / 360 * 2 ** z, lat2y = (lat) => (1 - Math.log(Math.tan(lat * D2R) + 1 / Math.cos(lat * D2R)) / Math.PI) / 2 * 2 ** z;
const x2lon = (x) => x / 2 ** z * 360 - 180, y2lat = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / D2R;
const kE = D2R * R * Math.cos(lat0 * D2R), kN = D2R * R; const dlat = half / kN, dlon = half / kE;
const x0 = Math.floor(lon2x(lon0 - dlon)), x1 = Math.floor(lon2x(lon0 + dlon)), y0 = Math.floor(lat2y(lat0 + dlat)), y1 = Math.floor(lat2y(lat0 - dlat));
const tj = await (await fetch('https://tiles.openfreemap.org/planet')).json(); const url = tj.tiles[0];
const G = new Float32Array(N * N); let nb = 0;
function fill(poly, h) { // poly: [[e,n],...] rings; even-odd scanline
  let mnN = Infinity, mxN = -Infinity; for (const r of poly) for (const p of r) { mnN = Math.min(mnN, p[1]); mxN = Math.max(mxN, p[1]); }
  const j0 = Math.max(0, Math.floor((half - mxN) / cell)), j1 = Math.min(N - 1, Math.ceil((half - mnN) / cell));
  for (let j = j0; j <= j1; j++) { const n = half - (j + 0.5) * cell; const xs = [];
    for (const r of poly) for (let k = 0; k < r.length; k++) { const a = r[k], b = r[(k + 1) % r.length]; if ((a[1] > n) !== (b[1] > n)) xs.push(a[0] + (n - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
    xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) { const i0 = Math.max(0, Math.ceil((xs[k] + half) / cell - 0.5)), i1 = Math.min(N - 1, Math.floor((xs[k + 1] + half) / cell - 0.5)); for (let i = i0; i <= i1; i++) G[j * N + i] = Math.max(G[j * N + i], h); } } }
const jobs = []; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push([x, y]);
for (let q = 0; q < jobs.length; q += 8) await Promise.all(jobs.slice(q, q + 8).map(async ([x, y]) => {
  const r = await fetch(url.replace('{z}', z).replace('{x}', x).replace('{y}', y)); if (!r.ok) return; const vt = new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer())));
  const L = vt.layers.building; if (!L) return;
  for (let f = 0; f < L.length; f++) { const ft = L.feature(f); const h = +(ft.properties.render_height || ft.properties.height || 8); const ext = L.extent;
    const rings = ft.loadGeometry().map((ring) => ring.map((p) => { const lon = x2lon(x + p.x / ext), lat = y2lat(y + p.y / ext); return [(lon - lon0) * kE, (lat - lat0) * kN]; }));
    fill(rings, h); nb++; } }));
fs.writeFileSync(out, Buffer.from(G.buffer)); console.log('tiles', jobs.length, 'buildings', nb, 'N', N);
