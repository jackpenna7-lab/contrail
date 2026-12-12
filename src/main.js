'use strict';
// =======================================================================================
// Contrail — live flight tracker (2D map, flight card, ACARS, airports, alerts)
// =======================================================================================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const D2R = Math.PI / 180, R2D = 180 / Math.PI, NM = 1852, FT = 0.3048, KT = 0.514444;
const isPhone = () => window.matchMedia('(max-width:760px)').matches;
const store = {
  get(k, d) { try { const v = localStorage.getItem('contrail.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('contrail.' + k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } },
};
const S = {
  quality: store.get('quality', /iPhone|iPad|Android/i.test(navigator.userAgent) ? 'low' : 'high'),
  proxy: store.get('proxy', ''),
  apiKey: store.get('apiKey', ''),
  demo: false,
  trails: store.get('trails', false),
  labels: store.get('labels', true),
  mapStyle: store.get('mapStyle', 'dark'),
};
function toast(msg, ms = 2600) { try { console.log('toast: ' + msg); } catch (e) {}
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
function hav(lat1, lon1, lat2, lon2) {
  const a = Math.sin((lat2 - lat1) * D2R / 2) ** 2 + Math.cos(lat1 * D2R) * Math.cos(lat2 * D2R) * Math.sin((lon2 - lon1) * D2R / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a)));
}
function destPoint(lat, lon, brg, dist) {
  const d = dist / 6371000, b = brg * D2R, p1 = lat * D2R, l1 = lon * D2R;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [p2 * R2D, ((l2 * R2D + 540) % 360) - 180];
}
function gcPath(a, b, n = 96) {
  const [la1, lo1, la2, lo2] = [a[0] * D2R, a[1] * D2R, b[0] * D2R, b[1] * D2R];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2));
  if (!d) return [[a[1], a[0]], [b[1], b[0]]];
  const out = [];
  let prev = null;
  for (let i = 0; i <= n; i++) {
    const f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2);
    const y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2);
    const z = A * Math.sin(la1) + B * Math.sin(la2);
    let lon = Math.atan2(y, x) * R2D; const lat = Math.atan2(z, Math.sqrt(x * x + y * y)) * R2D;
    if (prev != null) { while (lon - prev > 180) lon -= 360; while (lon - prev < -180) lon += 360; }
    prev = lon; out.push([lon, lat]);
  }
  return out;
}
const flagOf = (iso) => (iso && /^[A-Z]{2}$/i.test(iso)) ? String.fromCodePoint(...iso.toUpperCase().split('').map((c) => 127397 + c.charCodeAt(0))) : '';
const REG_COUNTRY = [['N', 'US', 'United States'], ['C-', 'CA', 'Canada'], ['G-', 'GB', 'United Kingdom'], ['D-', 'DE', 'Germany'], ['F-', 'FR', 'France'], ['PH-', 'NL', 'Netherlands'], ['EI-', 'IE', 'Ireland'], ['EC-', 'ES', 'Spain'], ['I-', 'IT', 'Italy'], ['HB-', 'CH', 'Switzerland'], ['OE-', 'AT', 'Austria'], ['SE-', 'SE', 'Sweden'], ['LN-', 'NO', 'Norway'], ['OY-', 'DK', 'Denmark'], ['OH-', 'FI', 'Finland'], ['CS-', 'PT', 'Portugal'], ['TC-', 'TR', 'Türkiye'], ['A6-', 'AE', 'UAE'], ['A7-', 'QA', 'Qatar'], ['HZ-', 'SA', 'Saudi Arabia'], ['4X-', 'IL', 'Israel'], ['9V-', 'SG', 'Singapore'], ['B-', 'CN', 'China'], ['JA', 'JP', 'Japan'], ['HL', 'KR', 'South Korea'], ['VH-', 'AU', 'Australia'], ['ZK-', 'NZ', 'New Zealand'], ['XA-', 'MX', 'Mexico'], ['PR-', 'BR', 'Brazil'], ['PT-', 'BR', 'Brazil'], ['PP-', 'BR', 'Brazil'], ['CC-', 'CL', 'Chile'], ['LV-', 'AR', 'Argentina'], ['HK-', 'CO', 'Colombia'], ['VT-', 'IN', 'India'], ['ET-', 'ET', 'Ethiopia'], ['ZS-', 'ZA', 'South Africa'], ['SU-', 'EG', 'Egypt'], ['9H-', 'MT', 'Malta'], ['M-', 'IM', 'Isle of Man'], ['VP-B', 'BM', 'Bermuda'], ['OK-', 'CZ', 'Czechia'], ['SP-', 'PL', 'Poland'], ['YL-', 'LV', 'Latvia'], ['LY-', 'LT', 'Lithuania'], ['HA-', 'HU', 'Hungary'], ['9A-', 'HR', 'Croatia'], ['SX-', 'GR', 'Greece'], ['EW-', 'BY', 'Belarus'], ['UR-', 'UA', 'Ukraine'], ['RA-', 'RU', 'Russia']];
function countryFromReg(r) { if (!r) return null; for (const [p, iso, n] of REG_COUNTRY) if (r.toUpperCase().startsWith(p)) return { iso, name: n }; return null; }
const fmtInt = (n) => (n == null || isNaN(n)) ? '—' : Math.round(n).toLocaleString('en-US');
// smooth animated numbers: one shared rAF loop, ease-out over 700 ms, tabular digits so nothing jiggles
const TW = new Map(); let twRaf = 0;
function tween(el, v, fmt = fmtInt, ms = 700) {
  if (!el) return; if (v == null || isNaN(v)) { TW.delete(el); el.textContent = '—'; el._v = null; return; }
  const from = el._v == null || !el.isConnected ? v : (TW.has(el) ? TW.get(el).cur : el._v); el._v = v;
  if (Math.abs(from - v) < 1e-9 || document.hidden) { TW.delete(el); el.textContent = fmt(v); return; }
  TW.set(el, { from, to: v, t0: performance.now(), ms, fmt, cur: from });
  if (!twRaf) twRaf = requestAnimationFrame(twStep);
}
function twStep(now) { twRaf = 0;
  for (const [el, t] of TW) { const k = Math.max(0, Math.min(1, (now - t.t0) / t.ms)), e = 1 - Math.pow(1 - k, 3); t.cur = t.from + (t.to - t.from) * e; el.textContent = t.fmt(t.cur); if (k >= 1 || !el.isConnected) TW.delete(el); }
  if (TW.size) twRaf = requestAnimationFrame(twStep); }
const CARD = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], card = (d) => CARD[Math.round(((d % 360) + 360) % 360 / 45) % 8];
const ago = (ts) => { const s = Math.max(0, (Date.now() - ts) / 1000); return s < 60 ? Math.round(s) + 's ago' : s < 3600 ? Math.round(s / 60) + 'm ago' : Math.round(s / 3600) + 'h ago'; };

// ------------------------------------------------------------------------------------
// Network: ADS-B sources and CORS fallbacks
// ------------------------------------------------------------------------------------
let localProxy = false;
const PROXIES = [
  { id: 'direct', label: '', wrap: (u) => u, ok: (u) => !/adsb\.lol|adsb\.fi/.test(u) },
  { id: 'local', label: 'local proxy', wrap: (u) => './proxy?url=' + encodeURIComponent(u), ok: () => localProxy },
  { id: 'custom', label: 'your proxy', wrap: (u) => S.proxy.includes('{url}') ? S.proxy.replace('{url}', encodeURIComponent(u)) : S.proxy + encodeURIComponent(u), ok: () => !!S.proxy },
  { id: 'corsdev', label: 'via cors.dev', wrap: (u) => 'https://proxy.cors.dev/?url=' + encodeURIComponent(u) },
  { id: 'corslol', label: 'via cors.lol', wrap: (u) => 'https://api.cors.lol/?url=' + encodeURIComponent(u) },
  { id: 'allorigins', label: 'via allorigins', wrap: (u) => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u) },
];
let proxyOrder = PROXIES.map((p) => p.id);
async function fetchT(url, ms = 9000, opt = {}) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  const { cache = 'no-store', ...options } = opt;
  try { const r = await fetch(url, { ...options, signal: ac.signal, cache }); if (!r.ok) throw new Error('HTTP ' + r.status); return r; } finally { clearTimeout(t); }
}
// d14: live-feed fetch + JSON parse + trimming runs in a Web Worker, so multi-MB sweep/OpenSky responses never block a frame
const FEED_W = (() => { try {
  const src = `const KEEP = ['hex','flight','r','t','desc','ownOp','year','lat','lon','alt_baro','alt_geom','gs','track','true_heading','baro_rate','geom_rate','squawk','emergency','category','dbFlags','mach','ias','tas','wd','ws','oat','nav_altitude_mcp','nav_heading','rssi','type','seen_pos'];
  const trim = (L) => { const out = []; for (const a of L || []) { if (a.lat == null || a.lon == null) continue; const o = {}; for (const k of KEEP) if (a[k] !== undefined) o[k] = a[k]; out.push(o); } return out; };
  onmessage = async (e) => { const { id, url, ms } = e.data; const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
    try { const r = await fetch(url, { signal: ac.signal, cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json();
      if (Array.isArray(j.states)) { const now = Date.now(); j.list = j.states.filter((x) => x[5] != null && x[6] != null).map((x) => ({ hex: x[0], flight: x[1] || '', lat: x[6], lon: x[5], alt_baro: x[8] ? 'ground' : x[7] != null ? Math.round(x[7] * 3.28084) : undefined, alt_geom: x[13] != null ? Math.round(x[13] * 3.28084) : undefined, gs: x[9] != null ? x[9] * 1.94384 : 0, track: x[10], baro_rate: x[11] != null ? x[11] * 196.85 : 0, squawk: x[14], seen_pos: Math.max(0, now / 1000 - (x[3] || x[4] || now / 1000)) })); delete j.states; }
      if (j.ac) j.ac = trim(j.ac); if (j.aircraft) j.aircraft = trim(j.aircraft);
      postMessage({ id, j }); } catch (err) { postMessage({ id, err: String(err && err.message || err) }); } finally { clearTimeout(t); } };`;
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); const P = new Map(); let n = 0;
  w.onmessage = (e) => { const p = P.get(e.data.id); if (!p) return; P.delete(e.data.id); e.data.err ? p[1](new Error(e.data.err)) : p[0](e.data.j); };
  return { get: (url, ms) => new Promise((ok, bad) => { const id = ++n; P.set(id, [ok, bad]); w.postMessage({ id, url: new URL(url, location.href).href, ms }); }) };
} catch (e) { return null; } })();
let lastVia = '';
async function fetchCors(url, ms = 9000) {
  let err;
  for (const id of proxyOrder) {
    const p = PROXIES.find((x) => x.id === id);
    if (p.ok && !p.ok(url)) continue;
    try {
      const j = FEED_W ? await FEED_W.get(p.wrap(url), ms) : await (await fetchT(p.wrap(url), ms)).json();
      if (proxyOrder[0] !== id) proxyOrder = [id, ...proxyOrder.filter((x) => x !== id)];
      lastVia = p.label; return j;
    } catch (e) { err = e; }
  }
  throw err || new Error('all sources failed');
}
const ADSB = {
  lol: (lat, lon, nm) => `https://api.adsb.lol/v2/point/${lat.toFixed(3)}/${lon.toFixed(3)}/${Math.round(nm)}`,
  fi: (lat, lon, nm) => `https://opendata.adsb.fi/api/v2/lat/${lat.toFixed(3)}/lon/${lon.toFixed(3)}/dist/${Math.round(nm)}`,
};
// both free live feeds in parallel, merged by ICAO24: for each aircraft keep the record with the freshest position
async function fetchArea(lat, lon, nm) {
  const [A, B] = await Promise.allSettled([fetchCors(ADSB.lol(lat, lon, nm)), fetchCors(ADSB.fi(lat, lon, nm))]);
  const m = new Map(), src = [];
  const add = (list, name) => { src.push(name); for (const a of list || []) { const h = (a.hex || '').toLowerCase(); /* keep '~': TIS-B/ADS-R track ids are NOT ICAO addresses and must never merge with a real airframe */ if (!h || a.lat == null) continue; const p = m.get(h);
      if (!p || (a.seen_pos ?? 99) < (p.seen_pos ?? 99)) m.set(h, { ...(p || {}), ...a, flight: (a.flight || '').trim() || (p && p.flight) || '' }); } };
  if (A.status === 'fulfilled') add(A.value.ac, 'adsb.lol'); if (B.status === 'fulfilled') add(B.value.aircraft || B.value.ac, 'adsb.fi');
  if (!src.length) throw (A.reason || B.reason || new Error('no live feed'));
  return { list: [...m.values()], src: src.join(' + '), now: Date.now() };
}

// ------------------------------------------------------------------------------------
// Worldwide sweep: free feeds only answer 250 NM circles, so walk a grid over every region with
// traffic (round-robin across adsb.lol and adsb.fi, ~1.5 req/s), plus OpenSky's anonymous global
// snapshot every 10 min when it is reachable. Everything is merged/deduped by ICAO hex in AC.
// ------------------------------------------------------------------------------------
const SWEEP_REGIONS = [ // [latS, latN, lonW, lonE]
  [24, 62, -128, -64], [17, 33, -118, -80], [44, 70, -170, -128], [8, 24, -92, -60], // N America, Mexico/Gulf, Alaska/W Canada, Caribbean/C America
  [35, 66, -12, 42], [27, 38, -18, 36], [55, 70, 5, 32], // Europe, Med/N Africa, Nordics
  [12, 42, 34, 62], [6, 36, 66, 92], [38, 56, 44, 90], // Middle East, India, Central Asia
  [18, 46, 98, 146], [-10, 18, 94, 128], [46, 62, 56, 140], // East Asia, SE Asia, Russia
  [-45, -10, 112, 156], [-48, -34, 165, 179], // Australia, NZ
  [-40, 12, -82, -34], [-56, -40, -76, -58], // S America
  [-36, 36, -18, 52], // Africa
  [40, 62, -60, -10], [20, 40, -70, -20], // N Atlantic tracks
  [20, 58, 146, 180], [20, 58, -180, -128], // N Pacific
  [-20, 20, -180, -140], // Hawaii/Pacific
];
const SWEEP = (() => { const out = []; for (const [s0, n0, w0, e0] of SWEEP_REGIONS) for (let la = s0 + 3; la <= n0; la += 7.2) { const st = 7.2 / Math.max(0.25, Math.cos(la * D2R)); for (let lo = w0 + st / 2; lo <= e0; lo += st) out.push([la, lo]); } return out; })();
let sweepI = 0, sweepOn = true, sweepStats = { done: 0, total: SWEEP.length, last: 0, opensky: null };
async function sweepStep(provider) {
  if (!sweepOn || S.demo || document.hidden) return;
  const [la, lo] = SWEEP[sweepI++ % SWEEP.length];
  try {
    const j = await fetchCors(provider === 'fi' ? ADSB.fi(la, lo, 250) : ADSB.lol(la, lo, 250), 12000);
    const list = j.ac || j.aircraft || []; const now = Date.now();
    ingest(list, now, false, true); sweepStats.done++; sweepStats.last = now;
  } catch (e) { /* skip this cell this lap */ }
}
function startSweep() {
  // full speed only through Contrail's own local relay (Mac app / serve.py); public CORS relays get a gentle 1-in-4 pace
  let n = 0; const gate = () => localProxy || (n++ % 4 === 0);
  setInterval(() => gate() && sweepStep('lol'), 650);
  setTimeout(() => setInterval(() => gate() && sweepStep('fi'), 1100), 600);
  const os = async () => {
    if (S.demo || document.hidden) return;
    try {
      const j = await fetchCors('https://opensky-network.org/api/states/all', 30000); const now = Date.now();
      const list = j.list || (j.states || []).filter((x) => x[5] != null && x[6] != null).map((x) => ({ hex: x[0], flight: x[1] || '', lat: x[6], lon: x[5], alt_baro: x[8] ? 'ground' : x[7] != null ? Math.round(x[7] * 3.28084) : undefined, alt_geom: x[13] != null ? Math.round(x[13] * 3.28084) : undefined, gs: x[9] != null ? x[9] * 1.94384 : 0, track: x[10], baro_rate: x[11] != null ? x[11] * 196.85 : 0, squawk: x[14], seen_pos: Math.max(0, now / 1000 - (x[3] || x[4] || now / 1000)) }));
      ingest(list, now, false, true, true); sweepStats.opensky = { n: list.length, at: now };
    } catch (e) { sweepStats.opensky = { n: 0, err: String(e.message || e).slice(0, 60), at: Date.now() }; }
  };
  setTimeout(os, 4000); setInterval(os, 600000);
}

// ------------------------------------------------------------------------------------
// Aircraft store with dead-reckoning
// ------------------------------------------------------------------------------------
const AC = new Map();
let selected = null, follow = false, isolate = false, replay = null;
function ingest(list, fetchedAt, demo, global, coarse) {
  const seen = new Set();
  for (const a of list) {
    if (a.lat == null || a.lon == null) continue;
    const hex = (a.hex || '').toLowerCase(); // '~xxxxxx' (non-ICAO TIS-B) stays a separate record
    if (!hex) continue;
    seen.add(hex);
    let o = AC.get(hex);
    // one aircraft = one live record: position, altitude, track and callsign are always taken together from the freshest fix
    const tfix = a.tpos ? a.tpos : fetchedAt - (a.seen_pos || 0) * 1000;
    if (Date.now() - tfix > 120000) continue;     // positions older than 2 min are not "live"
    if (o && o.tfix && tfix < o.tfix) continue; // d17: any older or out-of-order fix (other feed / global sweep / snapshot) is dropped: positions only move forward in time
    if (o && o.tfix && tfix === o.tfix) { o.seen = Date.now(); continue; } // same fix again from another source
    if (o && coarse && Date.now() - o.seen < 60000 && !o.coarse) continue; // a coarse global snapshot never overwrites a local fix
    if (!o) { o = { hex, trail: [], first: Date.now() }; AC.set(hex, o); }
    o.global = !!global; o.coarse = !!coarse;
    const ground = a.alt_baro === 'ground';
    const fl = (a.flight || '').trim(); if (fl && o.flight && fl !== o.flight) { o.route = null; o._rawRoute = null; o.trail = []; } // callsign changed: new flight, drop old route/trail
    Object.assign(o, {
      flight: (a.flight || '').trim() || o.flight || '', r: a.r || o.r, t: a.t || o.t, desc: a.desc || o.desc, ownOp: a.ownOp || o.ownOp, year: a.year || o.year,
      lat: a.lat, lon: a.lon, tfix, ground,
      alt: ground ? 0 : (typeof a.alt_baro === 'number' ? a.alt_baro : (a.alt_geom || 0)),
      altGeom: a.alt_geom, gs: a.gs || 0, track: a.track != null ? a.track : (a.true_heading != null ? a.true_heading : o.track || 0),
      vr: a.baro_rate != null ? a.baro_rate : (a.geom_rate || 0), squawk: a.squawk, emergency: a.emergency, cat: a.category,
      mil: !!(a.dbFlags & 1), demo: !!demo, seen: Date.now(), mach: a.mach, ias: a.ias, tas: a.tas, wd: a.wd, ws: a.ws, oat: a.oat, navAlt: a.nav_altitude_mcp, navHdg: a.nav_heading,
      rssi: a.rssi, msgType: a.type,
    });
    const last = o.trail[o.trail.length - 1];
    if (!last || last[0] !== a.lon || last[1] !== a.lat) { o.trail.push([a.lon, a.lat, o.alt, tfix]); if (o.trail.length > 600) o.trail.shift(); }
  }
  // expire
  const now = Date.now();
  for (const [k, o] of AC) if (now - o.tfix > (o.global ? 150000 : 75000) && !(o === selected && now - o.tfix < 240000)) { if (o === selected) continue; AC.delete(k); }
  return seen;
}
function predict(o, now = Date.now()) {
  if (o.ground && o.gs < 2) return [o.lon, o.lat];
  const dt = Math.min(60, Math.max(0, (now - o.tfix) / 1000)); // dead-reckon at most 60 s past the last real fix
  const [la, lo] = destPoint(o.lat, o.lon, o.track || 0, (o.gs || 0) * KT * dt);
  return [lo, la];
}
// d17: flight phase from live data only. 'Landing'/'Approach' are only ever said near the feed's DESTINATION while descending;
// near the origin a low aircraft is departing. Without a verified route we never claim an airport.
function phaseOf(o) {
  if (!o) return ''; if (o.ground) return o.gs > 50 ? 'Takeoff/landing roll' : o.gs > 3 ? 'Taxiing' : 'Parked';
  const vr = o.vr || 0, alt = o.alt || 0, rt = o.route; const dO = rt && rt.origin ? hav(o.lat, o.lon, rt.origin.latitude, rt.origin.longitude) : null, dD = rt && rt.destination ? hav(o.lat, o.lon, rt.destination.latitude, rt.destination.longitude) : null;
  if (dD != null && dD < 25000 && vr < -200 && alt < 4000 && (dO == null || dD < dO)) return 'Landing';
  if (dD != null && dD < 90000 && vr < -200 && alt < 12000 && (dO == null || dD < dO)) return 'Approach';
  if (dO != null && dO < 60000 && vr > 200 && (dD == null || dO < dD)) return 'Departing';
  return vr > 300 ? 'Climbing' : vr < -300 ? 'Descending' : 'Cruising';
}
const isEmerg = (o) => ['7500', '7600', '7700'].includes(o.squawk) || (o.emergency && o.emergency !== 'none');

// ------------------------------------------------------------------------------------
// Map
// ------------------------------------------------------------------------------------
const startView = store.get('view', { c: [-87.9, 41.97], z: 8.2 });
let map;
async function buildStyle(kind) {
  if (kind === 'satellite') {
    return {
      version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sources: {
        sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
        openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      },
      layers: [{ id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': -0.35, 'raster-brightness-max': 0.85, 'raster-contrast': 0.05 } }],
    };
  }
  const r = await fetchT('https://tiles.openfreemap.org/styles/dark', 12000, { cache: 'default' });
  const st = await r.json();
  for (const l of st.layers) {
    if (l.id === 'background') l.paint['background-color'] = '#070708';
    if (l.id === 'water') l.paint['fill-color'] = '#161618';
    if (l.id === 'aeroway-area') l.paint['fill-color'] = '#0f0f11';
    if (l.id === 'aeroway-runway') { l.paint['line-color'] = '#3a3a3d'; }
    if (l.id === 'aeroway-taxiway') { l.paint['line-color'] = '#26262a'; l.minzoom = 11; }
    if (l.type === 'symbol' && l.paint && l.paint['text-color'] === 'rgb(101,101,101)') l.paint['text-color'] = '#7c7c80';
  }
  return st;
}
function planeIcon(size, fill, stroke) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  const s = size / 64; g.translate(size / 2, size / 2); g.scale(s, s);
  g.beginPath();
  // top-down airliner silhouette, nose up
  g.moveTo(0, -29); g.bezierCurveTo(3, -29, 3.6, -24, 3.6, -19); g.lineTo(3.6, -6); g.lineTo(27, 6); g.lineTo(27, 10); g.lineTo(3.6, 4);
  g.lineTo(3, 18); g.lineTo(11, 24); g.lineTo(11, 27); g.lineTo(0, 24.5); g.lineTo(-11, 27); g.lineTo(-11, 24); g.lineTo(-3, 18);
  g.lineTo(-3.6, 4); g.lineTo(-27, 10); g.lineTo(-27, 6); g.lineTo(-3.6, -6); g.lineTo(-3.6, -19); g.bezierCurveTo(-3.6, -24, -3, -29, 0, -29); g.closePath();
  g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = 2.2; g.strokeStyle = stroke; g.stroke(); }
  return g.getImageData(0, 0, size, size);
}
function initMap(style) {
  map = new maplibregl.Map({ container: 'map', style, center: startView.c, zoom: startView.z, attributionControl: { compact: true }, maxPitch: 70, dragRotate: true, fadeDuration: 0 });
  let trafficStarted = false;
  const startTraffic = () => { if (trafficStarted) return; trafficStarted = true; tick(); scheduleFetch(0); if (!location.hash.includes('nosweep')) setTimeout(startSweep, 2500); };
  map.on('style.load', () => { if (!map.getSource('ac')) addLayers(); startTraffic(); });
  map.on('load', () => { if (!map.getSource('ac')) addLayers(); tick(); startTraffic(); });
  map.on('styledata', () => { if (map.isStyleLoaded() && !map.getSource('ac')) addLayers(); });
  map.on('moveend', () => { const c = map.getCenter(); store.set('view', { c: [c.lng, c.lat], z: map.getZoom() }); scheduleFetch(400); $('#r-north').style.transform = ''; });
  map.on('rotate', () => { $('#r-north').style.transform = `rotate(${-map.getBearing()}deg)`; });
  map.on('click', (e) => {
    const f = map.queryRenderedFeatures([[e.point.x - 12, e.point.y - 12], [e.point.x + 12, e.point.y + 12]], { layers: ['ac-icons'] });
    if (f.length) select(f[0].properties.hex); else if (selected && !isPhone()) { /* keep */ }
  });
  map.on('styleimagemissing', (e) => { if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); });
  map.on('mouseenter', 'ac-icons', () => (map.getCanvas().style.cursor = 'pointer'));
  map.on('mouseleave', 'ac-icons', () => (map.getCanvas().style.cursor = ''));
}
function addLayers() {
  if (map.getLayer('ac-labels')) return;
  const img = (n, d, o) => { if (!map.hasImage(n)) map.addImage(n, d, o); };
  img('plane', planeIcon(64, '#f5f5f7', 'rgba(0,0,0,.65)'), { pixelRatio: 2 });
  img('plane-g', planeIcon(64, '#8e8e93', 'rgba(0,0,0,.65)'), { pixelRatio: 2 });
  img('plane-sel', planeIcon(64, '#ffffff', '#000'), { pixelRatio: 1.45 });
  img('plane-em', planeIcon(64, '#ff453a', '#000'), { pixelRatio: 1.6 });
  const hasOMT = !!map.getSource('openmaptiles');
  const _al = map.addLayer.bind(map), _as = map.addSource.bind(map);
  const map_ = { addLayer: (l, b) => { if (!map.getLayer(l.id)) _al(l, b); }, addSource: (id, s) => { if (!map.getSource(id)) _as(id, s); }, getLayer: (id) => map.getLayer(id) };
  addLayersInner(map_, hasOMT);
}
function addLayersInner(map, hasOMT) {
  if (hasOMT) {
    const before = map.getLayer('road_area_pier') ? 'road_area_pier' : undefined;
    map.addLayer({ id: 'rwy-center', type: 'line', source: 'openmaptiles', 'source-layer': 'aeroway', minzoom: 12, filter: ['==', ['get', 'class'], 'runway'], paint: { 'line-color': 'rgba(255,255,255,.55)', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 16, 1.5], 'line-dasharray': [6, 6] } }, before);
    map.addLayer({ id: 'rwy-edge', type: 'line', source: 'openmaptiles', 'source-layer': 'aeroway', minzoom: 9, filter: ['==', ['get', 'class'], 'runway'], paint: { 'line-color': 'rgba(235,235,240,.85)', 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 9, 1, 12, 2, 16, 3], 'line-gap-width': ['interpolate', ['exponential', 1.5], ['zoom'], 9, 0.5, 12, 4, 16, 40] } }, before);
    map.addLayer({ id: 'twy-label', type: 'symbol', source: 'openmaptiles', 'source-layer': 'aeroway', minzoom: 13, filter: ['all', ['==', ['get', 'class'], 'taxiway'], ['has', 'ref']], layout: { 'text-field': ['get', 'ref'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'symbol-placement': 'line-center', 'text-rotation-alignment': 'viewport' }, paint: { 'text-color': '#e8c34e', 'text-halo-color': '#000', 'text-halo-width': 1.4 } });
    map.addLayer({ id: 'rwy-label', type: 'symbol', source: 'openmaptiles', 'source-layer': 'aeroway', minzoom: 12, filter: ['all', ['==', ['get', 'class'], 'runway'], ['has', 'ref']], layout: { 'text-field': ['get', 'ref'], 'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'symbol-placement': 'line', 'text-letter-spacing': 0.1 }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#000', 'text-halo-width': 1.6 } });
    map.addLayer({ id: 'apt-label', type: 'symbol', source: 'openmaptiles', 'source-layer': 'aerodrome_label', minzoom: 8, layout: { 'text-field': ['case', ['has', 'iata'], ['concat', ['get', 'name'], '\n(', ['get', 'iata'], ')'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 8, 10, 13, 12.5], 'text-max-width': 12, 'text-offset': [0, 1.2] }, paint: { 'text-color': '#d1d1d6', 'text-halo-color': '#000', 'text-halo-width': 1.5 } });
  }
  map.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'route', type: 'line', source: 'route', paint: { 'line-color': 'rgba(255,255,255,.55)', 'line-width': 1.6, 'line-dasharray': [1.2, 2.2] } });
  map.addSource('trails', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'trails', type: 'line', source: 'trails', paint: { 'line-color': ['case', ['get', 'sel'], '#ffffff', 'rgba(255,255,255,.28)'], 'line-width': ['case', ['get', 'sel'], 2.4, 1.1], 'line-opacity': 0.9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  // worldwide overview below zoom 4: GPU-clustered points (MapLibre supercluster) instead of thousands of rotated icons
  map.addSource('acg', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, cluster: true, clusterMaxZoom: 3, clusterRadius: 34 });
  map.addLayer({ id: 'acg-dot', type: 'circle', source: 'acg', maxzoom: 4, filter: ['!', ['has', 'point_count']], paint: { 'circle-radius': 2.2, 'circle-color': 'rgba(255,255,255,.85)', 'circle-stroke-width': 0 } });
  map.addLayer({ id: 'acg-cl', type: 'circle', source: 'acg', maxzoom: 4, filter: ['has', 'point_count'], paint: { 'circle-radius': ['interpolate', ['linear'], ['get', 'point_count'], 2, 9, 50, 15, 400, 24], 'circle-color': 'rgba(255,255,255,.14)', 'circle-stroke-color': 'rgba(255,255,255,.55)', 'circle-stroke-width': 1 } });
  map.addLayer({ id: 'acg-n', type: 'symbol', source: 'acg', maxzoom: 4, filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 10.5, 'text-allow-overlap': true }, paint: { 'text-color': '#fff' } });
  map.addSource('ac', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'ac-halo', type: 'circle', source: 'ac', filter: ['==', ['get', 'sel'], true], paint: { 'circle-radius': 22, 'circle-color': 'rgba(255,255,255,.10)', 'circle-stroke-color': 'rgba(255,255,255,.55)', 'circle-stroke-width': 1 } });
  map.addLayer({
    id: 'ac-icons', type: 'symbol', source: 'ac',
    layout: { 'icon-image': ['case', ['get', 'em'], 'plane-em', ['get', 'sel'], 'plane-sel', ['get', 'gnd'], 'plane-g', 'plane'], 'icon-rotate': ['get', 'rot'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 3, 0.42, 8, 0.62, 13, 0.9], 'symbol-sort-key': ['case', ['get', 'sel'], 2, 0] },
  });
  map.addLayer({
    id: 'ac-labels', type: 'symbol', source: 'ac', minzoom: 7.5, filter: ['any', ['get', 'sel'], ['get', 'lbl']],
    layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 10.5, 'text-offset': [0, 1.55], 'text-anchor': 'top', 'text-allow-overlap': false, 'text-optional': true },
    paint: { 'text-color': ['case', ['get', 'sel'], '#ffffff', 'rgba(235,235,245,.72)'], 'text-halo-color': '#000', 'text-halo-width': 1.3 },
  });
}
let lastDraw = 0, lastFeatN = 0, lastCluster = 0;
function tick() {
  requestAnimationFrame(tick);
  const now = performance.now();
  if (document.body.classList.contains('mode3d') || document.hidden) return; // 2D map is hidden: no work
  const interval = (lastFeatN > 6000 ? 900 : lastFeatN > 2500 ? 400 : S.quality === 'low' ? 250 : 120);
  if (now - lastDraw < interval || !map || !map.getSource('ac')) return;
  lastDraw = now;
  drawAircraft();
}
function drawAircraft() {
  const t = Date.now();
  const b = map.getBounds(); const pad = 0.5;
  const w = b.getWest() - pad, e = b.getEast() + pad, s = b.getSouth() - pad, n = b.getNorth() + pad;
  const feats = [], trails = [];
  let rp = null;
  if (replay) {
    const f = Math.min(1, (performance.now() - replay.t0) / replay.dur);
    const tr = replay.trail; const i = Math.min(tr.length - 2, Math.floor(f * (tr.length - 1)));
    const u = f * (tr.length - 1) - i;
    const a = tr[i], c = tr[i + 1] || a;
    rp = [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, Math.atan2((c[0] - a[0]) * Math.cos(a[1] * D2R), c[1] - a[1]) * R2D];
    if (f >= 1) { replay = null; $$('[data-act=replay]').forEach((x) => x.classList.remove('on')); }
  }
  const low = map.getZoom() < 4;
  if (low && Date.now() - lastCluster > 4000 && map.getSource('acg')) {
    lastCluster = Date.now(); const pts = [];
    for (const o of AC.values()) { if (isolate && o !== selected) continue; const [lo, la] = predict(o, t); pts.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [lo, la] }, properties: { g: o.ground ? 1 : 0 } }); }
    map.getSource('acg').setData({ type: 'FeatureCollection', features: pts });
  }
  for (const o of AC.values()) {
    const sel = o === selected;
    if (isolate && !sel) continue;
    if (low && !sel) continue;
    let [lo, la] = predict(o, t);
    let rot = o.track || 0;
    if (sel && rp) { lo = rp[0]; la = rp[1]; rot = rp[2]; }
    if (!sel && (lo < w || lo > e || la < s || la > n)) continue;
    o.plon = lo; o.plat = la;
    feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [lo, la] }, properties: { hex: o.hex, rot, sel, em: !!isEmerg(o), gnd: !!o.ground, lbl: S.labels, label: (o.flight || o.r || o.hex.toUpperCase()) + (sel ? '' : '') } });
    if ((S.trails || sel) && o.trail.length > 1) trails.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: sel && rp ? o.trail.map((p) => [p[0], p[1]]) : [...o.trail.map((p) => [p[0], p[1]]), [lo, la]] }, properties: { sel } });
  }
  lastFeatN = feats.length; if (!low && lastCluster) { lastCluster = 0; map.getSource('acg') && map.getSource('acg').setData({ type: 'FeatureCollection', features: [] }); }
  map.getSource('ac').setData({ type: 'FeatureCollection', features: feats });
  map.getSource('trails').setData({ type: 'FeatureCollection', features: trails });
  if (selected && follow && !map.isMoving() && !rp) map.easeTo({ center: [selected.plon, selected.plat], duration: 400, easing: (x) => x });
  if (selected) updateLiveStats();
}

// ------------------------------------------------------------------------------------
// Fetch loop
// ------------------------------------------------------------------------------------
let fetchTimer = null, fetching = false, failCount = 0, lastCount = 0, srcName = '';
function scheduleFetch(ms) { clearTimeout(fetchTimer); fetchTimer = setTimeout(doFetch, ms); }
// no status bar (removed in d13): feed state is kept for Settings, and only a real outage surfaces, once, as a toast
function setSrc(state, text) { const prev = setSrc.state; setSrc.state = state; setSrc.text = text; document.body.dataset.feed = state;
  const f = $('#s-feed'); if (f) f.textContent = text; if (state === 'err' && prev !== 'err' && /unreachable|failed/.test(text)) toast(text, 4000); }
async function doFetch() {
  if (fetching) return scheduleFetch(800);
  fetching = true;
  const period = S.quality === 'low' ? 9000 : 6000;
  try {
    let lat, lon, nm;
    if (document.body.classList.contains('mode3d') && window.C3D && window.C3D.center) { [lat, lon] = window.C3D.center(); nm = 60; }
    else {
      const c = map.getCenter(); lat = c.lat; lon = c.lng;
      const b = map.getBounds(); nm = Math.min(250, Math.max(25, hav(lat, lon, b.getNorth(), b.getEast()) / NM * 1.05));
    }
    if (S.demo) throw new Error('demo');
    const r = await fetchArea(lat, lon, nm);
    if (S.demo) throw new Error('demo');
    const now = Date.now();
    for (const [k, o] of AC) if (o.demo) AC.delete(k);
    ingest(r.list, now);
    // keep the selected aircraft fresh even outside the area
    if (selected && !r.list.some((a) => a.hex === selected.hex)) {
      try { const j = await fetchCors(`https://api.adsb.lol/v2/hex/${selected.hex}`); ingest(j.ac || [], Date.now()); } catch (e) { /* ignore */ }
    }
    failCount = 0; lastCount = r.list.length; srcName = r.src + (lastVia ? ' ' + lastVia : '');
    setSrc('live', `Live · ${srcName} · ${fmtInt(AC.size)} aircraft worldwide`);
    checkAlertsLocal();
  } catch (e) {
    failCount++;
    setSrc('err', failCount >= 2 ? 'Live feed unreachable — no aircraft shown until it returns' : 'Live feed slow — retrying…');
  } finally { fetching = false; scheduleFetch(period); }
}

// (no simulated/demo traffic: Contrail only ever shows real live ADS-B aircraft)

// ------------------------------------------------------------------------------------
// Enrichment: route / aircraft DB / ACARS
// ------------------------------------------------------------------------------------
const LOGOS = new Set('AAA,AAB,AAC,AAD,AAE,AAF,AAH,AAJ,AAL,AAM,AAN,AAP,AAQ,AAR,AAS,AAU,AAV,AAW,AAX,AAY,AAZ,ABA,ABB,ABD,ABF,ABG,ABJ,ABK,ABL,ABN,ABP,ABQ,ABR,ABS,ABT,ABU,ABV,ABW,ABX,ABY,ABZ,ACA,ACC,ACD,ACG,ACI,ACL,ACN,ACP,ACV,ACW,ACX,ADA,ADB,ADC,ADE,ADH,ADL,ADM,ADN,ADO,ADR,ADV,ADY,ADZ,AEA,AEB,AED,AEE,AEG,AEH,AEJ,AEL,AEN,AEO,AEP,AER,AES,AEU,AEW,AEY,AFA,AFE,AFF,AFG,AFL,AFM,AFP,AFQ,AFR,AFS,AFU,AFV,AFW,AGD,AGF,AGG,AGM,AGP,AGS,AGT,AGU,AGV,AHA,AHE,AHF,AHK,AHO,AHT,AHU,AHW,AHX,AHY,AIA,AIB,AIC,AIE,AIF,AIH,AIJ,AIP,AIQ,AIT,AIW,AIZ,AJA,AJB,AJD,AJF,AJH,AJI,AJJ,AJK,AJM,AJO,AJP,AJQ,AJT,AJU,AJV,AJX,AJY,AJZ,AKC,AKF,AKJ,AKK,AKL,AKN,AKT,AKU,AKX,ALD,ALE,ALF,ALH,ALI,ALJ,ALK,ALM,ALN,ALV,ALX,ALY,ALZ,AMA,AMB,AMC,AMF,AMI,AMJ,AMK,AMP,AMQ,AMT,AMU,AMV,AMX,AMY,ANA,ANB,ANC,AND,ANE,ANG,ANH,ANK,ANO,ANQ,ANR,ANS,ANT,ANV,ANX,ANZ,AOA,AOC,AOD,AOE,AOG,AOJ,AOS,AOU,AOV,APC,APD,APF,APG,APJ,APK,APL,APN,APV,APX,APZ,AQO,AQS,ARA,ARB,ARC,ARE,ARG,ARH,ARJ,ARK,ARL,ARM,ARN,ARQ,ARR,ART,ARU,ARV,ARZ,ASA,ASD,ASE,ASF,ASH,ASI,ASJ,ASK,ASL,ASM,ASO,ASP,ASQ,ASR,AST,ASV,ATA,ATB,ATC,ATE,ATL,ATN,ATO,ATT,ATU,ATV,ATW,ATX,ATY,AUA,AUB,AUC,AUD,AUF,AUI,AUK,AUL,AUN,AUP,AUR,AUT,AUU,AUV,AUZ,AVA,AVD,AVJ,AVK,AVL,AVN,AVP,AVQ,AVR,AVV,AVW,AVX,AWB,AWC,AWE,AWG,AWH,AWI,AWK,AWL,AWM,AWN,AWQ,AWS,AWT,AWU,AWY,AXA,AXB,AXC,AXE,AXK,AXL,AXM,AXY,AYB,AYC,AYG,AYH,AYS,AYT,AYY,AZA,AZD,AZE,AZF,AZG,AZH,AZI,AZJ,AZL,AZM,AZN,AZP,AZQ,AZS,AZU,AZW,AZY,BAE,BAF,BAJ,BAL,BAN,BAR,BAV,BAW,BAY,BBA,BBB,BBC,BBD,BBF,BBG,BBI,BBK,BBN,BBO,BBR,BBT,BBW,BBX,BCC,BCF,BCG,BCI,BCJ,BCS,BCT,BCV,BCY,BDA,BDF,BDI,BDJ,BDN,BDR,BDS,BDV,BDX,BEC,BEE,BEG,BEH,BEK,BEL,BEN,BER,BEV,BEY,BFC,BFD,BFF,BFG,BFL,BFO,BFT,BFW,BFX,BFY,BGA,BGB,BGE,BGH,BGM,BGN,BGR,BGT,BGX,BGY,BHA,BHK,BHL,BHP,BHR,BHS,BHZ,BIA,BIC,BID,BIE,BIG,BIL,BIO,BJC,BJK,BJU,BJV,BKA,BKB,BKE,BKF,BKK,BKN,BKO,BKP,BKS,BKT,BKV,BKY,BLC,BLD,BLE,BLF,BLG,BLI,BLJ,BLK,BLL,BLM,BLQ,BLR,BLS,BLT,BLU,BLV,BLW,BLX,BLY,BMA,BME,BMG,BMJ,BML,BMR,BMS,BMT,BMW,BNA,BNB,BND,BNF,BNG,BNH,BNI,BNJ,BNL,BNO,BNY,BNZ,BOA,BOB,BOE,BOF,BOG,BOH,BOL,BON,BOO,BOS,BOT,BOV,BOX,BPA,BPH,BPO,BPS,BQA,BQB,BRA,BRC,BRE,BRG,BRH,BRI,BRJ,BRK,BRL,BRM,BRO,BRQ,BRS,BRT,BRU,BRX,BRZ,BSC,BSG,BSJ,BSK,BSO,BST,BSX,BSY,BTB,BTH,BTI,BTK,BTL,BTM,BTN,BTQ,BTU,BTV,BTX,BTZ,BUC,BUE,BUF,BUG,BUR,BVL,BVR,BVT,BWA,BWD,BWH,BWI,BWJ,BWL,BWM,BXA,BXH,BXJ,BYA,BYC,BYF,BYG,BYK,BYR,BYS,BYT,BZE,BZQ,BZY,CAA,CAD,CAH,CAI,CAJ,CAK,CAL,CAN,CAO,CAT,CAV,CAW,CAY,CAZ,CBA,CBF,CBG,CBH,CBI,CBJ,CBM,CBN,CBW,CBX,CCA,CCB,CCC,CCD,CCE,CCG,CCJ,CCM,CCR,CCS,CDA,CDC,CDG,CDN,CDP,CDQ,CDR,CDX,CDY,CEB,CEC,CEF,CEG,CEL,CEO,CES,CEU,CEY,CEZ,CFE,CFF,CFG,CFH,CFL,CFR,CFS,CFV,CGE,CGF,CGH,CGL,CGN,CGO,CGR,CGZ,CHB,CHG,CHH,CHI,CHJ,CHQ,CHR,CHS,CHY,CHZ,CIA,CIB,CIG,CIL,CIM,CIN,CIP,CIU,CIV,CJA,CJE,CJL,CJM,CJR,CJT,CJX,CJZ,CKK,CKL,CKS,CLA,CLB,CLD,CLF,CLG,CLH,CLJ,CLN,CLO,CLP,CLS,CLU,CLW,CLX,CMA,CMD,CME,CMI,CMP,CMS,CMV,CNA,CND,CNF,CNK,CNP,CNS,CNT,CNW,COA,COB,COL,CON,COO,COT,COV,COW,COY,CPA,CPD,CPE,CPI,CPJ,CPN,CPP,CPR,CPS,CPU,CPV,CPZ,CQH,CQN,CRA,CRC,CRE,CRF,CRK,CRL,CRN,CRQ,CRR,CSA,CSB,CSC,CSG,CSH,CSI,CSN,CSQ,CSS,CST,CSV,CSW,CSZ,CTB,CTE,CTF,CTK,CTN,CTV,CTW,CUA,CUB,CUH,CUK,CUL,CVC,CVD,CVE,CVK,CVU,CVZ,CWA,CWC,CWG,CWS,CWY,CXA,CXB,CXE,CXI,CXM,CXN,CXP,CYC,CYF,CYL,CYO,CYP,CYT,CYZ,DAB,DAE,DAF,DAH,DAL,DAN,DAO,DAP,DAR,DAT,DAV,DAZ,DBB,DBC,DBV,DCH,DCM,DCS,DCT,DCV,DCW,DCX,DEA,DEC,DEJ,DET,DFC,DFL,DGP,DGX,DHA,DHC,DHE,DHK,DHL,DHR,DHV,DHX,DIG,DIS,DJA,DJB,DJC,DJR,DJT,DKH,DKN,DLA,DLH,DLI,DLN,DLU,DLX,DLY,DMA,DMB,DMD,DMJ,DML,DMN,DMR,DMS,DNC,DND,DNE,DNM,DNU,DNV,DNY,DOB,DOC,DOK,DOM,DOP,DOR,DOS,DOW,DPH,DPJ,DPS,DQA,DRF,DRK,DRM,DRU,DRZ,DSM,DSO,DST,DSV,DTA,DTH,DTO,DTR,DUK,DUV,DVR,DWG,DWI,DWT,DXT,DYA,DYE,DYM,DYN,DZR,EAA,EAB,EAD,EAF,EAG,EAI,EAK,EAL,EAO,EAP,EAT,EAU,EAV,EAW,EAX,EBF,EBS,EBV,ECA,ECB,ECC,ECO,EDC,EDG,EDR,EDV,EDW,EDY,EEF,EEL,EES,EEU,EEZ,EFA,EFC,EFD,EFF,EFG,EFT,EFX,EFY,EGF,EGJ,EGL,EGS,EGW,EHN,EHR,EIA,EIN,EIS,EJA,EJE,EJM,EJO,EJT,EJU,EKA,EKG,EKY,ELA,ELB,ELC,ELE,ELF,ELG,ELH,ELJ,ELK,ELL,ELN,ELO,ELP,ELT,ELW,ELY,ELZ,EMB,EML,EMM,EMT,EMU,EMZ,ENF,ENJ,ENK,ENT,ENW,ENY,ENZ,EOA,EOK,EPA,EPC,EPI,EPJ,EPR,EQA,EQX,ERA,ERF,ERG,ERK,ERN,ERO,ERT,ERY,ESC,ESD,ESG,ESJ,ESK,ESP,ESR,ESS,EST,ESW,ETA,ETD,ETH,ETI,ETJ,ETP,ETR,ETV,EUC,EUL,EUP,EUS,EUW,EVA,EVE,EVJ,EVK,EVL,EVP,EVQ,EVX,EVY,EWA,EWE,EWF,EWG,EWL,EWR,EWS,EXA,EXC,EXD,EXH,EXJ,EXM,EXN,EXP,EXS,EXT,EXU,EXV,EXY,EXZ,EYC,EYT,EZA,EZB,EZD,EZE,EZR,EZS,EZX,EZY,EZZ,FAB,FAC,FAD,FAG,FAH,FAJ,FAM,FAO,FAP,FAQ,FAT,FBA,FBB,FBC,FBD,FBG,FBO,FBR,FBS,FBU,FBX,FBY,FCA,FCB,FCG,FCH,FCJ,FCK,FCM,FCX,FDA,FDB,FDJ,FDK,FDN,FDP,FDR,FDS,FDT,FDU,FDX,FDY,FDZ,FEA,FEE,FEG,FEI,FEN,FET,FEX,FFC,FFD,FFE,FFI,FFL,FFM,FFT,FFV,FFY,FGC,FGD,FGR,FGS,FGW,FHG,FHM,FHV,FHY,FIA,FIE,FIH,FIN,FIS,FIX,FIZ,FJB,FJE,FJI,FJK,FJL,FJM,FJO,FJR,FJW,FKL,FLA,FLB,FLE,FLG,FLI,FLJ,FLO,FLP,FLU,FLZ,FMA,FMC,FMF,FMG,FMI,FML,FNA,FNF,FNG,FNI,FNK,FNL,FNM,FNO,FNR,FNS,FNX,FOA,FOB,FOC,FOF,FOH,FOM,FOO,FOP,FOR,FOX,FPA,FPC,FPG,FPI,FPK,FPO,FPY,FQA,FRA,FRB,FRE,FRF,FRG,FRH,FRL,FRX,FSC,FSE,FSF,FSH,FSJ,FSK,FSQ,FSS,FST,FSY,FTA,FTC,FTD,FTH,FTK,FTL,FTN,FTO,FTR,FTY,FTZ,FVJ,FVK,FVS,FWI,FWK,FWL,FWZ,FXI,FXL,FXO,FXP,FXR,FXT,FXW,FXX,FYD,FYG,FYJ,FYL,FYS,FYW,FZA,FZW,GAA,GAB,GAC,GAF,GAG,GAI,GAJ,GAK,GAL,GAM,GAP,GAR,GAW,GBA,GBB,GBG,GBJ,GBL,GBQ,GCA,GCC,GCI,GCK,GCL,GCM,GCR,GCS,GCT,GCW,GCY,GDA,GDB,GDC,GDE,GDG,GDS,GDY,GEC,GEL,GER,GES,GEX,GFA,GFD,GFE,GFF,GFM,GGG,GGN,GGO,GGT,GHK,GHN,GHS,GHT,GIA,GIE,GIN,GJA,GJE,GJI,GJM,GJS,GJT,GJW,GKS,GKY,GLA,GLG,GLH,GLJ,GLO,GLP,GLR,GLV,GLX,GMA,GMD,GMI,GMN,GMR,GMS,GMT,GNF,GNJ,GNX,GNY,GNZ,GOI,GOJ,GOM,GOT,GOW,GOZ,GPD,GPL,GPM,GRA,GRB,GRD,GRF,GRL,GRM,GRN,GRP,GRR,GRV,GRX,GSE,GSF,GSH,GSI,GSJ,GSM,GSO,GSS,GST,GSW,GSY,GTA,GTH,GTI,GTR,GTS,GTV,GTW,GUG,GUM,GUN,GUY,GWC,GWG,GWI,GWL,GWR,GWZ,GXA,GZP,GZQ,GZR,HAB,HAF,HAG,HAI,HAK,HAL,HAN,HAT,HAX,HAY,HBH,HBI,HBN,HBR,HCC,HCF,HCG,HCK,HCR,HCT,HCX,HDA,HDL,HDM,HDR,HEE,HEF,HEH,HEL,HEM,HEP,HER,HES,HET,HEZ,HFD,HFJ,HFL,HFM,HFR,HFY,HGB,HGD,HGG,HGO,HGR,HGT,HHE,HHN,HHP,HHS,HIA,HIB,HIM,HJL,HJT,HKC,HKE,HKJ,HKO,HKR,HKS,HLA,HLC,HLF,HLG,HLI,HLK,HLL,HLP,HLR,HLU,HLW,HLY,HMA,HMB,HME,HMF,HMJ,HNA,HND,HNJ,HNL,HNW,HNX,HOC,HOG,HON,HOP,HOT,HPK,HPL,HPN,HPP,HQO,HRE,HRF,HRM,HRN,HRT,HRV,HRY,HRZ,HSE,HSG,HSH,HSI,HSK,HSM,HSO,HSR,HST,HSV,HSY,HSZ,HTA,HTG,HTH,HTK,HTL,HTM,HTP,HTS,HTU,HTY,HUE,HUN,HVK,HVN,HWA,HWG,HWH,HWK,HWS,HXA,HYA,HYD,HYH,HYP,HYR,HYS,HYT,HZS,IAC,IAD,IAE,IAF,IAM,IAN,IAR,IAT,IAW,IAX,IAY,IBB,IBE,IBJ,IBK,IBR,IBS,IBT,IBX,IBZ,ICC,ICE,ICF,ICJ,ICL,ICN,ICP,ICV,IDA,IDE,IDX,IEI,IEK,IFA,IFC,IFG,IFI,IFJ,IFL,IFM,IGA,IGO,IGR,IGY,IHC,IHE,IHO,IHP,IIA,IIL,IJM,IJW,IKA,IKM,IKN,IKR,ILD,ILE,ILI,ILM,ILN,ILU,IMC,IMD,IMJ,IMP,IMS,IMX,INC,INI,INJ,INR,INU,IOF,IOS,IPM,IPO,IRA,IRB,IRC,IRG,IRK,IRL,IRM,IRO,ISK,ISL,ISN,ISR,ISS,ISV,ITC,ITE,ITI,ITL,ITM,ITN,ITY,IWL,IWY,IXR,IYE,IZA,IZG,IZM,JAA,JAB,JAC,JAD,JAE,JAF,JAG,JAI,JAL,JAP,JAR,JAS,JAT,JAV,JAW,JBA,JBC,JBD,JBE,JBR,JBU,JBW,JCB,JCC,JCI,JCL,JCO,JCS,JCT,JCY,JDB,JDI,JDL,JEC,JED,JEF,JEI,JEM,JES,JET,JEX,JFA,JFE,JFL,JFU,JFY,JGA,JGJ,JGL,JGO,JIA,JIT,JIV,JJA,JJP,JKA,JKH,JKK,JKN,JKR,JKT,JLA,JLG,JLJ,JLK,JLL,JLN,JMA,JME,JMK,JML,JMP,JMS,JNA,JNH,JNL,JNS,JNY,JOC,JOS,JOY,JPB,JPJ,JPL,JPN,JPR,JPT,JPV,JRE,JRH,JRT,JSA,JSH,JSI,JSM,JSN,JSO,JSP,JSR,JST,JSX,JSY,JTA,JTB,JTC,JTE,JTF,JTG,JTI,JTL,JTM,JTN,JTR,JTW,JTY,JTZ,JUB,JUP,JUR,JUS,JUT,JVE,JWX,JYH,JYR,JZA,JZR,JZZ,KAB,KAC,KAE,KAI,KAL,KAM,KAO,KAP,KAR,KAS,KAT,KAV,KAY,KAZ,KBA,KBD,KBN,KBV,KBX,KBZ,KCE,KCU,KDA,KEA,KEE,KEM,KEN,KER,KEW,KFB,KFC,KFE,KFK,KFR,KFS,KGB,KGL,KGS,KHA,KHF,KHH,KHK,KHO,KHV,KII,KIP,KIS,KIW,KJA,KJD,KKK,KLC,KLD,KLJ,KLM,KLS,KMA,KME,KMF,KMI,KMK,KMR,KMW,KMZ,KNA,KND,KNE,KNM,KOB,KOC,KOM,KON,KOR,KOW,KPA,KPH,KQA,KRN,KRP,KSA,KSF,KSJ,KST,KSZ,KTA,KTK,KTR,KTU,KUG,KUP,KUR,KWX,KXP,KYB,KYE,KZN,KZR,KZS,KZU,LAA,LAE,LAF,LAL,LAM,LAN,LAO,LAP,LAQ,LAS,LAT,LAU,LAV,LBD,LBF,LBN,LBO,LBR,LBT,LBY,LCB,LCI,LCO,LCT,LCV,LCY,LDA,LDE,LDG,LDM,LDX,LEA,LED,LEJ,LEK,LEM,LEP,LER,LET,LEU,LEX,LFA,LFG,LFI,LFK,LFO,LGA,LGC,LGF,LGL,LGT,LGW,LHA,LHB,LHC,LHK,LHM,LHT,LIA,LIB,LID,LIL,LIM,LIP,LIZ,LJB,LJC,LJM,LJY,LKH,LKN,LKR,LKY,LLC,LLG,LLI,LLK,LLL,LLM,LLN,LLP,LLR,LLT,LLW,LLX,LLY,LMD,LMJ,LMO,LMS,LMU,LNE,LNI,LNK,LNQ,LNX,LOD,LOF,LOG,LOT,LPA,LPE,LPR,LQS,LRC,LRE,LRK,LRN,LRQ,LRS,LSA,LSC,LSE,LSI,LSJ,LSK,LSL,LSM,LSO,LSV,LSY,LTA,LTC,LTD,LTG,LTR,LTU,LUC,LUG,LUR,LUV,LVN,LVR,LVT,LVW,LWA,LWG,LWI,LXA,LXC,LXG,LXJ,LXM,LXP,LXR,LYB,LYC,LYD,LYF,LYM,LYN,LYX,LZB,LZF,LZR,MAA,MAB,MAC,MAD,MAE,MAF,MAG,MAI,MAJ,MAL,MAR,MAS,MAU,MAV,MAX,MAY,MBA,MBB,MBE,MBG,MBK,MBL,MCA,MCD,MCE,MCG,MCJ,MCK,MCM,MCR,MCS,MDA,MDF,MDG,MDH,MDI,MDJ,MDK,MDL,MDM,MDO,MDP,MDT,MDV,MDW,MDX,MEA,MEC,MED,MEE,MEG,MEJ,MEM,MEN,MEP,MES,MEV,MFB,MFC,MFG,MFT,MGB,MGD,MGE,MGF,MGH,MGL,MGP,MGR,MGV,MGX,MHF,MHK,MHO,MHQ,MHV,MHY,MIM,MIR,MIX,MJE,MJF,MJS,MJT,MKA,MKB,MKE,MKL,MKR,MKU,MLA,MLD,MLE,MLH,MLI,MLM,MLN,MLR,MLT,MMA,MMD,MMH,MMI,MML,MMM,MMO,MMX,MMZ,MNA,MNB,MNE,MNG,MNM,MNO,MNP,MNS,MNT,MNU,MOD,MOK,MON,MOO,MOV,MOZ,MPE,MPF,MPH,MPJ,MPK,MPS,MQT,MRJ,MRR,MRS,MRW,MRY,MSA,MSC,MSD,MSF,MSI,MSJ,MSK,MSL,MSM,MSP,MSR,MSS,MST,MSU,MSY,MTC,MTJ,MTL,MTN,MTO,MTS,MTU,MUC,MUI,MUL,MUT,MVE,MVJ,MVK,MVP,MWA,MWG,MWL,MWM,MWS,MXD,MXM,MXN,MXS,MXU,MXY,MYA,MYD,MYI,MYM,MYP,MYT,MYU,MYW,MYX,MZT,NAA,NAB,NAC,NAD,NAE,NAF,NAG,NAI,NAK,NAL,NAN,NAO,NAT,NAV,NAX,NAY,NBA,NBO,NBT,NCA,NCB,NCG,NCR,NCT,NDA,NDL,NDY,NEA,NEF,NEG,NEJ,NEL,NEP,NEW,NFA,NFE,NFT,NFX,NFY,NGB,NGE,NGF,NGK,NGL,NGT,NHC,NHD,NHE,NHG,NHK,NHV,NHX,NHZ,NIA,NIG,NIM,NIN,NIT,NJE,NJJ,NJM,NJS,NJU,NKH,NKL,NKP,NKS,NLA,NLH,NLI,NLS,NLU,NLV,NLY,NMA,NMB,NMD,NMG,NOA,NOC,NOD,NOF,NOH,NOJ,NOK,NOR,NOS,NOU,NOV,NOW,NOY,NOZ,NPR,NPT,NQN,NRC,NRD,NRG,NRL,NRR,NRS,NRW,NSE,NSH,NSK,NSO,NSP,NSR,NSS,NSW,NSZ,NTA,NTB,NTF,NTG,NTH,NTJ,NTV,NTX,NUA,NUB,NUK,NUM,NUR,NUS,NVA,NVD,NVP,NVQ,NVR,NVY,NWC,NWG,NWK,NWL,NWS,NXA,NXU,NYB,NYT,NYX,NZA,NZM,OAE,OAG,OAL,OAN,OAR,OAS,OAV,OAW,OAZ,OBS,OBT,OCA,OCL,OCN,ODA,OEA,OES,OEW,OEY,OFK,OFM,OGN,OHK,OHY,OJT,OKA,OKC,OKS,OKT,OLA,OLC,OLS,OLY,OMA,OMB,OMD,OME,OMI,OMS,ONA,ONE,ONG,ONI,ONS,ONT,ONX,ONY,OPJ,OPM,OPS,OPT,ORB,ORC,ORE,ORJ,ORN,ORO,ORT,ORZ,OST,OSU,OTA,OTC,OTF,OTJ,OTK,OTT,OUL,OVA,OVD,OWE,OWT,OXF,OYA,OYO,OZJ,OZT,OZW,PAA,PAC,PAF,PAG,PAJ,PAL,PAM,PAO,PAQ,PAS,PAV,PBA,PBB,PBD,PBN,PBR,PBU,PBW,PCF,PCH,PCI,PCM,PCO,PCP,PDA,PDG,PDT,PDU,PDV,PDY,PEA,PEC,PEF,PEG,PEI,PEL,PEN,PEO,PER,PEV,PEX,PFA,PFL,PFO,PFR,PFS,PFY,PFZ,PGA,PGC,PGG,PGJ,PGN,PGS,PGT,PHA,PHB,PHE,PHJ,PHM,PHN,PHT,PHV,PIA,PIC,PIP,PJF,PJR,PJS,PJV,PJZ,PKR,PKW,PLC,PLF,PLM,PLR,PLS,PLZ,PMT,PMX,PNC,PNK,PNO,PNP,PNR,PNX,PNY,POE,POL,POM,PON,POS,POT,PPD,PPJ,PPL,PPM,PPS,PPT,PPU,PRD,PRE,PRF,PRG,PRI,PRQ,PRS,PRT,PRU,PRW,PRX,PSC,PSG,PSK,PST,PSU,PSV,PTA,PTB,PTG,PTH,PTI,PTJ,PTR,PUA,PUE,PUF,PUL,PUN,PUV,PVA,PVD,PVG,PVJ,PVL,PVN,PVS,PVV,PWA,PWC,PWD,PWF,PWY,PXG,PXR,PXT,PYA,PYN,QAF,QAH,QAJ,QAV,QAZ,QBA,QCL,QDA,QFA,QFX,QFY,QGA,QHD,QJE,QJT,QLK,QNK,QNR,QNT,QNZ,QQE,QSC,QSM,QTR,QXE,QZR,RAB,RAC,RAE,RAG,RAM,RAO,RAP,RAT,RAX,RAY,RAZ,RBA,RBD,RBG,RBI,RBU,RBY,RCA,RCC,RCD,RCF,RCH,RCJ,RCT,RCX,RDA,RDF,RDJ,RDK,RDL,RDN,RDS,RDW,REA,RED,REE,REG,REJ,REM,REN,RER,RES,REU,REV,REX,RFI,RFJ,RFR,RFZ,RGA,RGE,RGK,RGL,RGN,RGR,RHC,RHD,RHH,RHK,RIH,RII,RIO,RIS,RIT,RIX,RJA,RJB,RJC,RJD,RJR,RJZ,RKA,RKH,RKM,RKS,RKT,RLA,RLB,RLC,RLE,RLH,RLI,RLJ,RLK,RLO,RLS,RLT,RLU,RLX,RLY,RLZ,RME,RMK,RMV,RMY,RNA,RNG,RNI,RNV,ROA,ROI,ROJ,ROK,ROM,RON,ROS,ROT,ROU,ROW,ROX,ROY,RPA,RPB,RPH,RPN,RPP,RPS,RPX,RQT,RRB,RRE,RRF,RRL,RRM,RRR,RRV,RSB,RSI,RSJ,RSM,RSP,RSU,RSV,RSW,RSX,RSY,RTD,RTI,RTL,RTM,RTN,RTO,RTY,RTZ,RUC,RUN,RUS,RUT,RVE,RVF,RVJ,RVL,RVP,RVQ,RVR,RWA,RWD,RWL,RWZ,RXA,RXC,RXP,RXX,RYA,RYL,RYR,RYS,RYT,RYW,RZA,RZJ,RZO,SAA,SAF,SAH,SAI,SAJ,SAK,SAL,SAN,SAO,SAQ,SAR,SAS,SAT,SAV,SAW,SAY,SAZ,SBA,SBB,SBE,SBG,SBH,SBI,SBK,SBM,SBO,SBS,SBT,SBU,SBW,SCA,SCJ,SCL,SCM,SCN,SCO,SCQ,SCR,SCT,SCU,SCW,SCX,SCZ,SDA,SDE,SDG,SDK,SDM,SDR,SDU,SEH,SEJ,SEK,SEP,SET,SEV,SEW,SEY,SFE,SFK,SFR,SFS,SFW,SFX,SFY,SFZ,SGA,SGB,SGD,SGF,SGL,SGO,SGP,SGQ,SGR,SGT,SHD,SHE,SHF,SHH,SHI,SHM,SHO,SHP,SHU,SHW,SIA,SIB,SID,SIF,SIL,SIN,SIO,SIQ,SIS,SIT,SIV,SIX,SIY,SJA,SJB,SJD,SJE,SJG,SJJ,SJK,SJM,SJN,SJO,SJS,SJT,SJV,SJX,SJY,SKH,SKJ,SKP,SKU,SKV,SKW,SKX,SKY,SKZ,SLI,SLJ,SLK,SLL,SLM,SLN,SLR,SLS,SMC,SME,SMF,SMG,SMP,SMR,SMU,SMW,SMY,SNA,SNC,SND,SNG,SNJ,SNR,SNX,SNZ,SOA,SOL,SON,SOO,SOP,SOR,SOU,SOV,SOW,SOY,SPD,SPG,SPM,SPO,SPR,SPW,SQA,SQC,SQH,SQM,SQP,SQS,SQU,SRA,SRB,SRE,SRK,SRN,SRO,SRP,SRQ,SRR,SRU,SRY,SSE,SSF,SSJ,SSN,SSP,SSQ,SSR,SST,SSV,SSZ,STB,STC,STE,STH,STJ,STK,STL,STP,STQ,STR,STT,STV,STW,STY,SUA,SUD,SUE,SUI,SUP,SUQ,SUS,SUT,SUV,SUW,SUY,SVA,SVB,SVF,SVI,SVK,SVL,SVR,SVS,SVW,SVY,SWA,SWB,SWC,SWE,SWG,SWJ,SWM,SWN,SWO,SWP,SWQ,SWR,SWT,SWU,SWV,SWW,SWY,SWZ,SXD,SXF,SXI,SXM,SXN,SXR,SXS,SXZ,SYA,SYB,SYD,SYG,SYL,SYM,SYN,SYP,SYR,SYU,SYW,SYZ,SZA,SZF,SZL,SZN,SZS,TAA,TAC,TAE,TAG,TAH,TAI,TAJ,TAK,TAM,TAN,TAO,TAP,TAR,TAT,TAX,TAY,TBA,TBC,TBJ,TBL,TBM,TBN,TBQ,TBS,TBZ,TCB,TCF,TCI,TCJ,TCN,TCQ,TCR,TCU,TCV,TCW,TCX,TDA,TDB,TDK,TDM,TDR,TDS,TDT,TEA,TEC,TEK,TEM,TES,TEU,TEW,TEX,TFB,TFF,TFL,TFR,TFT,TFX,TFY,TGG,TGM,TGN,TGT,TGU,TGV,TGW,TGZ,THA,THD,THK,THO,THS,THT,THU,THY,TIB,TIC,TIE,TIG,TIN,TIS,TIV,TIW,TIX,TJA,TJB,TJD,TJJ,TJK,TJS,TJT,TKC,TKI,TKJ,TKK,TLB,TLG,TLI,TLK,TLM,TLP,TLT,TMA,TMB,TMD,TMG,TMI,TMN,TMR,TMT,TMW,TNA,TNM,TNO,TNR,TNU,TNY,TOA,TOK,TOM,TOP,TOR,TOS,TOW,TOY,TPA,TPC,TPG,TPJ,TPS,TPU,TQN,TQQ,TRA,TRD,TRE,TRF,TRH,TRJ,TRK,TRL,TRQ,TRS,TRV,TSC,TSD,TSG,TSH,TSK,TSM,TSO,TSW,TTJ,TTK,TTL,TTN,TTV,TTW,TTX,TUA,TUB,TUD,TUG,TUI,TUL,TUN,TUP,TUS,TUX,TUY,TVE,TVF,TVJ,TVL,TVP,TVQ,TVR,TVS,TWB,TWC,TWF,TWG,TWI,TWJ,TWN,TWT,TWY,TXA,TXB,TXC,TXH,TXP,TXZ,TYA,TYJ,TYR,TYT,TYW,TZS,UAE,UAG,UAI,UAL,UAR,UBA,UBD,UBE,UBG,UBT,UCA,UCB,UCC,UCG,UCR,UDC,UDN,UEA,UEE,UFA,UGA,UGD,UGS,UHC,UHI,UHL,UIA,UIT,UJC,UJS,UJX,UKA,UKL,UKM,UKN,UKR,ULA,ULC,ULG,ULH,ULR,ULS,UMB,UMK,UNA,UNC,UNE,UNQ,UNX,UNY,UPS,UQA,URF,URG,URI,URJ,URN,URO,URR,URS,USC,USR,USW,UTA,UTH,UTN,UTP,UTX,UTY,UVT,UWD,UYA,UZB,VAA,VAG,VAJ,VAL,VAP,VAR,VAS,VAW,VBB,VBW,VCA,VCC,VCG,VCH,VCJ,VCN,VCV,VCY,VDA,VDC,VDR,VEC,VES,VET,VFC,VFS,VGF,VGO,VGU,VGV,VGX,VHC,VHS,VIB,VID,VIK,VIL,VIM,VIP,VIR,VIS,VIT,VIV,VIZ,VJA,VJC,VJG,VJS,VJT,VKA,VKG,VKH,VLB,VLC,VLF,VLG,VLH,VLI,VLJ,VLK,VLM,VLN,VLU,VLZ,VME,VMO,VMP,VND,VNE,VNL,VNX,VOC,VOE,VOI,VOL,VOR,VOS,VOZ,VPA,VPC,VPE,VPX,VQI,VRD,VRE,VRG,VRH,VRR,VSB,VSL,VSR,VSV,VTA,VTB,VTE,VTI,VTM,VTS,VTU,VUE,VUK,VVA,VVB,VVC,VVD,VVF,VVV,VWA,VXP,VXS,VYR,WAA,WAF,WAJ,WAK,WAL,WAR,WAU,WAV,WAZ,WBR,WCC,WCD,WCM,WCO,WCP,WDE,WDK,WDL,WDR,WEA,WEJ,WEW,WEY,WFC,WFL,WGN,WGP,WGT,WHE,WHG,WHH,WHS,WHT,WHZ,WIA,WIF,WIG,WJA,WJE,WJM,WJT,WKT,WLB,WLC,WLL,WLM,WLR,WLT,WLX,WMA,WMN,WMT,WMU,WNE,WNI,WOA,WOF,WOL,WON,WOW,WPH,WPR,WPT,WRC,WRF,WRT,WSG,WSN,WSP,WSR,WST,WSW,WTJ,WTL,WTN,WUA,WUK,WVU,WVZ,WWA,WWC,WWI,WWP,WYC,WZA,WZM,WZZ,XAA,XAE,XAI,XAK,XAR,XAU,XAX,XBO,XCA,XCH,XER,XFX,XGN,XGO,XJC,XJE,XLF,XLJ,XLK,XLR,XLS,XLT,XME,XNS,XOJ,XPE,XRC,XRO,XSM,XSN,XSR,XTJ,XXD,XXS,XXV,YAK,YEL,YET,YXA,YZR,ZAV,ZOM'.split(','));
const cache = { route: new Map(), acdb: new Map(), fi: new Map(), acarsId: new Map() };
function airlineCode(o) {
  const cs = (o.flight || '').toUpperCase();
  const m = cs.match(/^([A-Z]{3})\d/);
  if (m) return CALLSIGN_ALIAS[m[1]] || m[1];
  return null;
}
function liveryFor(o) {
  const code = airlineCode(o);
  if (code && LIVERIES[code]) return { code, ...LIVERIES[code] };
  if (o.ownOp) { const op = o.ownOp.toUpperCase(); for (const [k, v] of Object.entries(LIVERIES)) if (op.includes(v.n.toUpperCase().split(' (')[0])) return { code: k, ...v }; }
  if (o.mil) return { code: 'MIL', ...LIVERIES.RCH, n: 'Military' };
  if (BIZ_TYPES.test(o.t || '')) return { code: null, ...BIZJET_GENERIC };
  return { code: null, ...GENERIC_LIVERY };
}
// Routes are looked up by CALLSIGN, which is a schedule key, not a live record: airlines reuse flight numbers and the
// public databases lag (e.g. adsbdb said ENY3595 = DCA→RSW and SWA2695 = OAK→BUR while both were over Chicago).
// So: prefer adsb.lol's community route set (multi-leg, kept current by feeders), fall back to adsbdb, cache for 20 min,
// and ALWAYS check the route against the live track (routeFit) before showing it; a mismatch is flagged, never drawn.
const apNorm = (a) => a && { iata_code: a.iata || a.iata_code, icao_code: a.icao || a.icao_code, name: a.name, municipality: a.location || a.municipality, latitude: +(a.lat ?? a.latitude), longitude: +(a.lon ?? a.longitude) };
async function getRoute(cs) {
  cs = (cs || '').trim().toUpperCase(); if (!cs || !/^[A-Z0-9]{3,8}$/.test(cs)) return null;
  const c = cache.route.get(cs); if (c && Date.now() - c.at < 1200000) return c.v;
  let v = null;
  try { const r = await fetchT(`https://vrs-standing-data.adsb.lol/routes/${cs.slice(0, 2)}/${cs}.json`, 7000); const j = await r.json();
    const aps = (j._airports || []).map(apNorm).filter((a) => a && isFinite(a.latitude)); if (aps.length >= 2) v = { src: 'adsb.lol routes', legs: aps, origin: aps[0], destination: aps[aps.length - 1], airline: null, callsign: cs }; } catch (e) { v = null; }
  if (!v) try { const r = await fetchT('https://api.adsbdb.com/v0/callsign/' + encodeURIComponent(cs), 8000); const j = await r.json(); const f = j.response && j.response.flightroute;
    if (f && f.origin && f.destination) v = { src: 'adsbdb', legs: [apNorm(f.origin), apNorm(f.destination)], origin: apNorm(f.origin), destination: apNorm(f.destination), airline: f.airline || null, callsign: cs }; } catch (e) { v = null; }
  cache.route.set(cs, { v, at: Date.now() }); return v;
}
// geometric check of a callsign route against the live position/track: pick the leg the aircraft is actually on
function routeFit(o, route) {
  if (!route || !route.legs || o.lat == null) return null; let best = null;
  for (let i = 0; i + 1 < route.legs.length; i++) { const a = route.legs[i], b = route.legs[i + 1];
    const L = hav(a.latitude, a.longitude, b.latitude, b.longitude), dA = hav(a.latitude, a.longitude, o.lat, o.lon), dB = hav(o.lat, o.lon, b.latitude, b.longitude);
    const detour = dA + dB - L; // 0 on the great circle; grows with cross-track error
    // d17: near an airport, only accept the leg that fits what the aircraft is doing: leaving A (climbing / on the ground) or arriving at B (descending).
    // Previously a multi-leg route X→ORD→CAE matched leg X→ORD for an aircraft climbing out of ORD, so it was shown "arriving" in Chicago.
    const low = o.ground || o.alt < 15000, vr = o.vr || 0;
    const nearA = dA < 45000 && low && (o.ground || vr > -300) && dA < dB, nearB = dB < 45000 && low && (o.ground || vr < 300) && dB < dA;
    const near = nearA || nearB;
    const brgB = (Math.atan2(Math.sin((b.longitude - o.lon) * D2R) * Math.cos(b.latitude * D2R), Math.cos(o.lat * D2R) * Math.sin(b.latitude * D2R) - Math.sin(o.lat * D2R) * Math.cos(b.latitude * D2R) * Math.cos((b.longitude - o.lon) * D2R)) * R2D + 360) % 360;
    const turn = Math.abs(((o.track || 0) - brgB + 540) % 360 - 180);
    const ok = near || (detour < Math.max(60000, L * 0.12) && (turn < 75 || dB < 80000 || o.gs < 60));
    const score = detour / Math.max(L, 1);
    const sticky = o.route && o.route.origin === a && o.route.destination === b ? 0.5 : 1; // keep the leg we already matched unless another fits clearly better
    if (ok && (!best || score * sticky < best.score)) best = { a, b, score: score * sticky, i }; }
  return best;
}
async function getAcdb(hex) {
  if (cache.acdb.has(hex)) return cache.acdb.get(hex);
  let v = null;
  try { const r = await fetchT('https://api.adsbdb.com/v0/aircraft/' + hex, 8000); const j = await r.json(); v = j.response && j.response.aircraft || null; } catch (e) { v = null; }

  cache.acdb.set(hex, v); return v;
}
async function getFi(hex) {
  if (cache.fi.has(hex)) return cache.fi.get(hex);
  let v = null;
  try { const j = await fetchCors('https://opendata.adsb.fi/api/v2/hex/' + hex, 8000); v = (j.aircraft || j.ac || [])[0] || null; } catch (e) { v = null; }
  cache.fi.set(hex, v); return v;
}
// ACARS (airframes.io, keyless public API; CORS-enabled)
const AF = 'https://api.airframes.io';
function afHeaders() { return S.apiKey ? { headers: { 'X-API-KEY': S.apiKey } } : {}; }
async function acarsFor(o) {
  const hex = o.hex.toUpperCase();
  let id = cache.acarsId.get(hex);
  if (id === undefined) {
    try { const r = await fetchT(`${AF}/airframes/icao/${hex}`, 9000, afHeaders()); const j = await r.json(); id = j && j.id || null; } catch (e) { id = null; }
    cache.acarsId.set(hex, id);
  }
  if (!id) return { msgs: [], note: 'This airframe is not in the airframes.io database yet.' };
  const r = await fetchT(`${AF}/airframes/${id}`, 12000, afHeaders()); const j = await r.json();
  const fl = (j.flights || []).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const recent = fl.filter((f) => Date.now() - Date.parse(f.updatedAt) < 36 * 3600e3).slice(0, 2);
  let msgs = [];
  for (const f of recent) {
    try { const rr = await fetchT(`${AF}/flights/${f.id}`, 12000, afHeaders()); const jj = await rr.json(); msgs = msgs.concat((jj.messages || []).map((m) => ({ ...m, _flight: jj.flight }))); } catch (e) { /* skip */ }
  }
  msgs.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
  const lastSeen = fl[0] ? fl[0].updatedAt : null;
  return { msgs, lastSeen, flights: fl.length, tail: j.tail };
}

// ------------------------------------------------------------------------------------
// Flight panel
// ------------------------------------------------------------------------------------
const ICON = {
  replay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 8v4l2.5 2"/></svg>',
  cube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="m12 2.5 8.5 4.8v9.4L12 21.5l-8.5-4.8V7.3z"/><path d="M12 12v9.5M12 12l8.5-4.7M12 12 3.5 7.3"/></svg>',
  follow: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5 20 21l-8-4.2L4 21z"/></svg>',
  isolate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  msg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  plane: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>',
};
let panelMode = null, panelToken = 0;
function openPanel(html, mode) {
  panelMode = mode; const p = $('#panel'); $('#pbody').innerHTML = html; p.classList.add('show');
  document.body.classList.add('sheet');
  if (isPhone()) { p.classList.remove('full'); p.classList.toggle('peek-tab', mode !== 'flight'); }
  $('#pbody').scrollTop = 0;
}
function closePanel() { $('#panel').classList.remove('show', 'full'); document.body.classList.remove('sheet'); panelMode = null; }
function deselect() {
  selected = null; follow = false; isolate = false; replay = null;
  if (map && map.getSource('route')) map.getSource('route').setData({ type: 'FeatureCollection', features: [] });
  if (panelMode === 'flight') { closePanel(); setTab('map'); }
}
function select(hex, opts = {}) {
  const o = AC.get(hex); if (!o) return;
  selected = o; follow = !!opts.follow; isolate = false; replay = null;
  setTab('map', true);
  renderFlight(o);
  if (opts.fly) map.flyTo({ center: [o.lon, o.lat], zoom: Math.max(map.getZoom(), 8), duration: 900 });
  if (window.C3D && document.body.classList.contains('mode3d')) window.C3D.setTarget(o);
}
function sparkline(canvas, data, color) {
  const dpr = devicePixelRatio || 1; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return;
  canvas.width = w * dpr; canvas.height = h * dpr; const g = canvas.getContext('2d'); g.scale(dpr, dpr);
  if (data.length < 2) { g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(0, h - 2); g.lineTo(w, h - 2); g.stroke(); return; }
  const mn = Math.min(...data), mx = Math.max(...data), rg = mx - mn || 1;
  g.beginPath(); data.forEach((v, i) => { const x = i / (data.length - 1) * w, y = h - 3 - (v - mn) / rg * (h - 6); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.strokeStyle = color; g.lineWidth = 1.6; g.lineJoin = 'round'; g.stroke();
  const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, 'rgba(255,255,255,.18)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fillStyle = grd; g.fill();
}
function typeName(o, db) { return TYPE_NAMES[o.t] || (db && db.manufacturer && db.type ? `${db.manufacturer} ${db.type}` : (o.desc ? o.desc.replace(/\b(\w)(\w*)/g, (m, a, b) => a + b.toLowerCase()) : (o.t || 'Unknown type'))); }
function renderFlight(o) {
  const tok = ++panelToken;
  const lv = liveryFor(o);
  const cs = o.flight || o.r || o.hex.toUpperCase();
  const code = lv.code || airlineCode(o);
  const em = isEmerg(o);
  const html = `
  <div class="fc rv" style="--i:0">
    <div class="fhead">
      <div class="alogo" id="f-logo">${code && LOGOS.has(code) ? `<img alt="" src="https://raw.githubusercontent.com/airframesio/data/master/images/airlines/logos/${code}.png" onerror="this.remove()">` : ''}<span>${esc((code || '').slice(0, 3))}</span></div>
      <div class="fhead-t"><div class="cs">${esc(cs)}${em ? ` <span class="sq em">${esc(o.squawk)}</span>` : ''}${o.demo ? ' <span class="demo-tag">DEMO</span>' : ''}</div><div class="al" id="f-airline">${esc(lv.n || o.ownOp || (o.mil ? 'Military' : 'Private / unknown operator'))}</div></div>
      <button class="close" id="f-close" aria-label="Close">${ICON.close}</button>
    </div>
    <div class="hero" id="f-hero"><div class="hero-glow"></div><div class="hero-img" id="f-heroimg">${silhouette(o, lv)}</div></div>
  </div>
  <div class="card glossy rv" style="--i:1" id="f-route"><div class="route"><div class="ap"><b>···</b><small>&nbsp;</small></div><div class="mid"></div><div class="ap r"><b>···</b><small>&nbsp;</small></div></div></div>
  <div class="stats rv" style="--i:2">
    <div class="st"><canvas class="spk" id="f-altspk"></canvas><small>Altitude</small><div class="v"><b id="f-alt">—</b><u id="f-altu">ft</u></div><i id="f-vr" class="pill"></i></div>
    <div class="st"><canvas class="spk" id="f-gsspk"></canvas><small>Ground speed</small><div class="v"><b id="f-spd">—</b><u>kt</u></div><i id="f-mach"></i></div>
    <div class="st sm"><small>Heading</small><div class="v"><b id="f-hdg">—</b><u class="deg">°</u><span class="cmp" id="f-cmp"><svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" stroke-opacity=".25"/><path d="M12 3.5 15 13h-6z" fill="currentColor"/></svg></span></div><i id="f-hdgc"></i></div>
    <div class="st sm"><small>Aircraft</small><div class="v"><b id="f-typ">${esc(o.t || '—')}</b></div><i id="f-typn">${esc(typeName(o))}</i></div>
  </div>
  <div class="actions rv" style="--i:3">
    <button data-act="3d" class="primary">${ICON.cube}<span>3D</span></button><button data-act="follow" class="${follow ? 'on' : ''}">${ICON.follow}<span>Follow</span></button><button data-act="replay">${ICON.replay}<span>Replay</span></button><button data-act="isolate" class="${isolate ? 'on' : ''}">${ICON.isolate}<span>Isolate</span></button>
  </div>
  <section class="sec rv" style="--i:4"><div class="sec-h">${ICON.msg}<span>Messages</span><span class="n" id="f-acn"><span class="skel" style="width:46px;height:12px;display:inline-block"></span></span></div><div id="f-acl"></div></section>
  <details class="card glossy more rv" style="--i:5"><summary><span>More</span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg></summary>
    <dl class="dl" id="f-dl"><dt>Registration</dt><dd id="f-reg">${esc(o.r || '—')}</dd><dt>Country</dt><dd id="f-cty">—</dd><dt>Built</dt><dd id="f-age">—</dd><dt>Live</dt><dd id="f-live"></dd></dl>
    <div id="f-extra"></div>
  </details>`;
  openPanel(html, 'flight');
  $('#f-close').onclick = deselect;
  $$('.actions button').forEach((b) => b.onclick = () => action(b.dataset.act, b));
  updateLiveStats(true);
  heroPreview(o, lv, tok);
  (async () => {
    const [route, db] = await Promise.all([o.demo ? null : getRoute(o.flight), o.demo || o.hex[0] === '~' ? null : getAcdb(o.hex)]);
    if (tok !== panelToken) return;
    if (route && route.airline && route.airline.name) $('#f-airline').textContent = route.airline.name;
    o._rawRoute = route; renderRoute(o, route);
    $('#f-typn').textContent = typeName(o, db); if (!o.t && db && db.icao_type) $('#f-typ').textContent = db.icao_type;
    const reg = o.r || (db && db.registration) || '—'; $('#f-reg').textContent = reg;
    const cty = db && db.registered_owner_country_iso_name ? { iso: db.registered_owner_country_iso_name, name: db.registered_owner_country_name } : countryFromReg(reg);
    $('#f-cty').textContent = cty ? `${flagOf(cty.iso)} ${cty.name || cty.iso}` : '—';
    const fi = o.demo || o.hex[0] === '~' ? null : await getFi(o.hex);
    if (tok !== panelToken) return;
    const yr = (fi && fi.year) || o.year;
    if (yr) { const age = new Date().getFullYear() - Number(yr); $('#f-age').textContent = `${yr}${age > 0 ? ` · ${age} yr` : ''}`; }
    const dl = [['ICAO address', o.hex.toUpperCase()], ['Squawk', o.squawk || '—'], ['Operator (registry)', (db && db.registered_owner) || (fi && fi.ownOp) || o.ownOp || '—'], ['3D livery', lv.generic ? 'Generic (no airline match)' : lv.n]];
    $('#f-extra').innerHTML = `<dl class="dl">${dl.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${db && db.url_photo ? `<a class="photolink" href="${esc(db.url_photo)}" target="_blank" rel="noreferrer">View a photo of this aircraft ↗</a>` : ''}<p class="muted src">Positions: ${o.demo ? 'simulated demo data' : 'live ADS-B/MLAT via ' + esc(srcName || 'adsb.lol')} · Route & aircraft: adsbdb · Messages: airframes.io</p>`;
    updateLiveStats(true);
  })();
  loadAcars(o, tok);
}
// transparent cut-out render of the actual 3D model + livery (lazy: loads the 3D engine in the background)
const heroCache = new Map();
const buildId = '__CONTRAIL_BUILD_ID__';
let runtime3DLoad;
const runtimeScripts = new Map();
function load3DScript(src) {
  if (runtimeScripts.has(src)) return runtimeScripts.get(src);
  const pending = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => { script.remove(); reject(new Error(`Could not load ${src}`)); };
    document.head.appendChild(script);
  }).catch((e) => { runtimeScripts.delete(src); throw e; });
  runtimeScripts.set(src, pending);
  return pending;
}
function load3D() {
  if (window.C3D) return window.start3D();
  if (!runtime3DLoad) runtime3DLoad = (async () => {
    await load3DScript(`runtime3d-data.js?v=${buildId}`);
    await load3DScript(`view3d.js?v=${buildId}`);
    return window.start3D();
  })().catch((e) => { runtime3DLoad = null; throw e; });
  return runtime3DLoad;
}
async function heroPreview(o, lv, tok) {
  const key = (o.t || 'gen') + '|' + (lv.code || lv.n || 'gen') + (lv.generic ? '|' + (o.r || '') : '');
  const put = (url) => { const el = $('#f-heroimg'); if (!el || tok !== panelToken) return; el.innerHTML = `<img alt="" src="${url}" class="cut">`; requestAnimationFrame(() => el.classList.add('in')); };
  if (heroCache.has(key)) return put(heroCache.get(key));
  const canGL = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })();
  if (!canGL || !window.C3D) return;
  await new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 900 }) : setTimeout(r, 300)));
  if (tok !== panelToken) return;
  try {
    const url = await window.start3D().then(() => window.C3D.preview(o, lv));
    if (url) { heroCache.set(key, url); put(url); }
  } catch (e) { console.warn('preview', e); }
}
function silhouette(o, lv) {
  const c = (lv.tail && lv.tail.c && lv.tail.c[0]) || '#ddd';
  return `<svg viewBox="0 0 320 120" width="86%"><defs><linearGradient id="bd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#b8bcc2"/></linearGradient></defs>
  <path d="M28 70c0-8 10-14 26-15l200-3c18 0 30 5 36 12l6 6-6 4c-8 4-18 6-36 6H60c-20 0-32-3-32-10z" fill="url(#bd)"/>
  <path d="M236 56l34-38h18l-14 40z" fill="${esc(c)}"/><path d="M120 72l70 26h16l-44-28z" fill="#c9ccd1"/><rect x="128" y="76" width="34" height="12" rx="6" fill="#9ea3aa"/>
  <path d="M40 62h220" stroke="${esc(lv.belly || '#ccc')}" stroke-width="3" opacity=".6"/><text x="70" y="66" font-family="-apple-system,Inter,sans-serif" font-size="9" font-weight="700" fill="${esc(lv.tc || '#333')}">${esc(lv.title || '')}</text></svg><span class="cred">${o.demo ? 'Demo aircraft' : 'No photo found · illustration'}</span>`;
}
function renderRoute(o, route) {
  const el = $('#f-route'); if (!el) return;
  if (!route) { el.innerHTML = `<div class="route"><div class="ap"><b>—</b><small>Origin</small></div><div class="mid"></div><div class="ap r"><b>—</b><small>Destination</small></div></div><div class="route-note"><span>${o.demo ? 'Demo flight — no route' : 'Route unknown for this callsign'}</span></div>`; map.getSource('route').setData({ type: 'FeatureCollection', features: [] }); return; }
  const fit = routeFit(o, route);
  if (!fit) { el.innerHTML = `<div class="route"><div class="ap"><b>—</b><small>Origin</small></div><div class="mid"></div><div class="ap r"><b>—</b><small>Destination</small></div></div><div class="route-note warn"><span>Route not shown: the published route for ${esc(route.callsign || o.flight)} (${esc(route.legs.map((x) => x.iata_code || x.icao_code).join('→'))}) doesn't match where this aircraft is flying.</span></div>`; map.getSource('route').setData({ type: 'FeatureCollection', features: [] }); o.route = null; return; }
  const a = fit.a, b = fit.b;
  const total = hav(a.latitude, a.longitude, b.latitude, b.longitude), done = hav(a.latitude, a.longitude, o.lat, o.lon);
  const pct = Math.max(0.03, Math.min(0.97, done / (total || 1)));
  el.innerHTML = `<div class="route"><div class="ap"><b>${esc(a.iata_code || a.icao_code)}</b><small>${esc(a.municipality || a.name || '')}</small></div>
  <div class="mid"><div class="track"><div class="fill" style="width:${(pct * 100).toFixed(1)}%"></div><div class="dot" style="left:${(pct * 100).toFixed(1)}%">${ICON.plane.replace('fill="currentColor"', 'fill="#fff" style="transform:rotate(90deg)"')}</div></div></div>
  <div class="ap r"><b>${esc(b.iata_code || b.icao_code)}</b><small>${esc(b.municipality || b.name || '')}</small></div></div>
  <div class="route-note"><span>${fmtInt((total - done) / NM)} nm to go</span><span title="${esc(a.name)} → ${esc(b.name)} (${esc(route.src)}; checked against the live track)">${Math.round(pct * 100)}% · matches track</span></div>`;
  map.getSource('route').setData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: gcPath([a.latitude, a.longitude], [o.lat, o.lon]) }, properties: {} }, { type: 'Feature', geometry: { type: 'LineString', coordinates: gcPath([o.lat, o.lon], [b.latitude, b.longitude]) }, properties: {} }] });
  o.route = { ...route, origin: a, destination: b };
}
function updateLiveStats(force) {
  const o = selected; if (!o || panelMode !== 'flight') return;
  const now = Date.now(); if (!force && now - (updateLiveStats._t || 0) < 1000) return; updateLiveStats._t = now;
  const spd = $('#f-spd'), alt = $('#f-alt'); if (!spd) return;
  tween(spd, o.gs);
  if (o.ground) { TW.delete(alt); alt._v = null; alt.textContent = 'Ground'; } else tween(alt, o.alt);
  const au = $('#f-altu'); if (au) au.hidden = !!o.ground;
  const vr = $('#f-vr'); if (vr) { const st = o.ground ? 'gnd' : !o.vr || Math.abs(o.vr) < 200 ? 'lvl' : o.vr > 0 ? 'up' : 'dn'; vr.className = 'pill ' + st;
    vr.textContent = phaseOf(o) + (st === 'gnd' || st === 'lvl' ? '' : ' · ' + (st === 'up' ? '↑ ' : '↓ ') + fmtInt(Math.abs(o.vr)) + ' ft/min'); }
  const mc = $('#f-mach'); if (mc) mc.textContent = (o.mach ? 'Mach ' + o.mach.toFixed(2) + ' · ' : '') + fmtInt(o.gs * 1.852) + ' km/h';
  o.hGs = pushHist(o.hGs, o.gs);
  if (force || now - (updateLiveStats._sp || 0) > 2000) { updateLiveStats._sp = now; // faint trend lines behind the big numbers
    const ta = (o.trail || []).slice(-40).map((p) => p[2] || 0); const ca = $('#f-altspk'), cg = $('#f-gsspk');
    if (ca && ta.length > 1) sparkline(ca, ta, o.vr > 200 ? 'rgba(48,209,88,.75)' : o.vr < -200 ? 'rgba(255,159,10,.75)' : 'rgba(255,255,255,.55)');
    if (cg && o.hGs.length > 1) sparkline(cg, o.hGs, 'rgba(100,170,255,.7)'); }
  const hd = $('#f-hdg'); if (hd) { tween(hd, ((o.track || 0) % 360 + 360) % 360); const c = $('#f-cmp'); if (c) c.style.transform = `rotate(${o.track || 0}deg)`; const hc = $('#f-hdgc'); if (hc) hc.textContent = 'Heading ' + card(o.track || 0); }
  if (o._rawRoute && now - (o._rfT || 0) > 30000) { o._rfT = now; renderRoute(o, o._rawRoute); } // d17: re-check the leg against the live track as the flight progresses
  const lv = $('#f-live');
  if (lv) lv.textContent = `track ${fmtInt(o.track)}° · seen ${ago(o.tfix)}`;
}
function pushHist(h, v) { h = h || []; if (h.length === 0 || h._t == null || Date.now() - h._t > 4000) { h.push(v || 0); h._t = Date.now(); if (h.length > 50) h.shift(); } return h; }
async function loadAcars(o, tok) {
  const n = () => $('#f-acn'), l = () => $('#f-acl');
  if (o.demo) { n().textContent = 'demo'; l().innerHTML = '<div class="empty">Demo aircraft — no real messages.<br><span>Contrail never invents datalink messages for real flights.</span></div>'; return; }
  try {
    const r = await acarsFor(o);
    if (tok !== panelToken) return;
    const live = acarsBuf.filter((m) => m.airframe && m.airframe.icao && m.airframe.icao.toLowerCase() === o.hex);
    const seenK = new Set(); const all = [...live, ...r.msgs].filter((m) => { const k = (m.timestamp || '').slice(0, 19) + '|' + (m.text || m.data || '') + '|' + m.label; if (seenK.has(k)) return false; seenK.add(k); return true; });
    const withText = all.filter((m) => m.text || m.data);
    n().innerHTML = withText.length ? `<span class="live-dot"></span>${withText.length}` : '0';
    if (!withText.length) { l().innerHTML = `<div class="empty">No datalink messages heard from ${esc(r.tail || o.r || 'this aircraft')} in the last 36 h${r.lastSeen ? ` · last activity ${ago(Date.parse(r.lastSeen))}` : ''}.<br><span>Depends on volunteer receivers near its route.</span></div>`; return; }
    withText.sort((a, b) => { const da = decodeAcars(a), db = decodeAcars(b); return (acarsScore(db, b) >= 24) - (acarsScore(da, a) >= 24) || (acarsCoded(da) - acarsCoded(db)) || (a.timestamp < b.timestamp ? 1 : -1); });
    const show = (k) => { l().innerHTML = withText.slice(0, k).map((mm, i) => acarsCard(mm, i, true)).join('') + (withText.length > k ? `<button class="showall">Show ${withText.length - k} more</button>` : ''); wireAcars(l()); queueArt(l()); const b = l().querySelector('.showall'); if (b) b.onclick = () => show(k + 20); };
    show(4);
  } catch (e) {
    if (tok !== panelToken) return;
    n().textContent = 'unavailable'; l().innerHTML = `<p class="muted">Couldn’t reach airframes.io (${esc(e.message)}). It allows ~60 requests/min without a key; add a key in Settings if you have one.</p>`;
  }
}
function acarsCard(m, i = 0, compact = false) {
  const d = decodeAcars(m); const ts = Date.parse(m.timestamp);
  const flight = m.flightNumber || m._flight || ''; const tail = m.tail || (m.airframe && m.airframe.tail) || '';
  const via = m.sourceType ? String(m.sourceType).toUpperCase() : '';
  const hex = m.airframe && m.airframe.icao || '';
  const hl = acarsHeadline(d, m); const tone = acarsTone(d, m); const plain = acarsPlain(d, m); const sum = plain.replace(/^In plain English: /, '');
  const F = Object.fromEntries(d.fields);
  const from = m.departingAirport && /^[A-Z]{3,4}$/.test(m.departingAirport) ? m.departingAirport : (F.Route || '').split(' → ')[0] || '';
  const to = m.destinationAirport && /^[A-Z]{3,4}$/.test(m.destinationAirport) ? m.destinationAirport : (F.Route || '').split(' → ')[1] || '';
  const tm = isNaN(ts) ? '' : new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const meta = [['From → To', from || to ? `${from || '—'} → ${to || '—'}` : ''], ['Time', tm], ['Flight', flight], ['Tail', tail]].filter(([, x]) => x);
  const extra = d.fields.filter(([k]) => k !== 'Route').map(([k, v]) => [k === 'Clearance' ? 'Instruction' : k, k === 'Clearance' ? plainInstruction(v) : v]);
  const tag = { red: 'Needs attention', yellow: 'Routine', green: 'Crew note' }[tone];
  return `<article class="acard t-${tone} rv" data-id="${esc(String(m.id || ""))}" style="--i:${Math.min(i, 12)};--ac:${d.k.c}" data-art="${esc(hex)}|${esc(flight)}|${esc(tail)}">
    <div class="aart"></div>
    <button class="ahead" aria-expanded="false"><span class="aic">${acIcon(d.k.ic)}</span><span class="at"><b>${esc(hl)}</b><span class="asum">${esc(sum)}</span><span class="who"><i class="tone">${tag}</i>${!compact && flight ? esc(flight) + ' · ' : ''}${esc(d.k.t)}</span></span><time title="${esc(new Date(ts).toLocaleString())}">${ago(ts)}</time><svg class="chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg></button>
    <div class="abody"><div class="ain">
      <p class="aplain"><small>In plain English</small>${esc(sum)}</p>
      ${meta.length ? `<dl class="ameta">${meta.map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>` : ''}
      ${d.body ? `<blockquote>${esc(d.body)}</blockquote>` : ''}
      ${extra.length ? `<div class="rawh">Message details</div><dl class="ameta dec">${extra.map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>` : ''}
      <p class="adesc"><b>${esc(d.k.t)}.</b> ${esc(d.k.d)}</p>
      ${d.raw ? `<details class="rawd"><summary>Original message${d.label ? ` · label ${esc(d.label)}` : ''}${via ? ` · ${esc(via)}` : ''}</summary><pre class="rawp">${esc(d.raw)}</pre></details>` : `<div class="rawnote">No text${d.label ? ` · label ${esc(d.label)}` : ''}${via ? ` · ${esc(via)}` : ''}</div>`}
      ${!compact && hex ? `<button class="aopen" data-hex="${esc(hex)}">Show this flight</button>` : ''}
    </div></div>
  </article>`;
}
// faded plane render behind each card: real type from the live feed or adsbdb, livery from the flight's airline
const artQ = []; let artBusy = false;
function queueArt(root) { if (!window.C3D) return; root.querySelectorAll('.acard[data-art]').forEach((c, i) => { if (i < 24 && !c.dataset.artq) { c.dataset.artq = 1; artQ.push(c); } }); pumpArt(); }
async function pumpArt() {
  if (artBusy || !window.C3D) return; artBusy = true;
  try {
    while (artQ.length) {
      const c = artQ.shift(); if (!c.isConnected) continue;
      const [hex0, flight, tail] = c.dataset.art.split('|'); const hex = (hex0 || '').toLowerCase();
      let o = hex && AC.get(hex);
      if (!o) { const db = hex ? await getAcdb(hex) : null; const fl = (flight || '').replace(/\s/g, ''); const iata = fl.match(/^([A-Z0-9]{2})(\d+)/);
        o = { hex, t: db && db.icao_type || '', r: tail || (db && db.registration) || '', flight: (iata && IATA2ICAO[iata[1]] ? IATA2ICAO[iata[1]] + iata[2] : fl), ownOp: db && db.registered_owner || '' }; }
      if (!o.t) continue;
      const lv = liveryFor(o); const key = (o.t || 'gen') + '|' + (lv.code || lv.n || 'gen') + (lv.generic ? '|' + (o.r || '') : '');
      let url = heroCache.get(key);
      if (!url) { try { await window.start3D(); url = await window.C3D.preview(o, lv); if (url) heroCache.set(key, url); } catch (e) { url = null; } }
      if (url && c.isConnected) { const a = c.querySelector('.aart'); a.innerHTML = `<img alt="" src="${url}">`; requestAnimationFrame(() => a.classList.add('in')); }
    }
  } finally { artBusy = false; }
}
function wireAcars(root) {
  root.querySelectorAll('.acard .ahead').forEach((h) => h.onclick = (e) => { e.stopPropagation(); const c = h.closest('.acard'); const on = !c.classList.contains('open'); c.classList.toggle('open', on); h.setAttribute('aria-expanded', on); });
}
function action(a, btn) {
  const o = selected; if (!o) return;
  if (a === 'follow') { follow = !follow; btn.classList.toggle('on', follow); if (follow) map.easeTo({ center: [o.plon || o.lon, o.plat || o.lat], zoom: Math.max(map.getZoom(), 9) }); }
  if (a === 'isolate') { isolate = !isolate; btn.classList.toggle('on', isolate); }
  if (a === 'replay') {
    if (o.trail.length < 3) { toast('Replay builds up while Contrail watches this flight — try again in a minute.'); return; }
    replay = { trail: o.trail.slice(), t0: performance.now(), dur: Math.min(20000, 3000 + o.trail.length * 150) }; btn.classList.add('on');
    const bb = o.trail.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [999, 999, -999, -999]);
    map.fitBounds([[bb[0], bb[1]], [bb[2], bb[3]]], { padding: isPhone() ? 60 : { left: 420, right: 80, top: 100, bottom: 80 }, maxZoom: 12, duration: 700 });
    toast(`Replaying ${o.trail.length} positions captured since you opened Contrail`);
  }
  if (a === '3d') enter3D();
}

// ------------------------------------------------------------------------------------
// Tabs: ACARS / Airports / Alerts
// ------------------------------------------------------------------------------------
let tab = 'map';
function setTab(t, silent) {
  tab = t; $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  if (silent) return;
  if (t === 'map') { if (selected) renderFlight(selected); else closePanel(); }
  if (t === 'acars') renderAcarsTab();
  if (t === 'airports') renderAirports();
  if (t === 'alerts') renderAlerts();
}
let acarsBuf = [], acarsFilter = 'all', acarsTimer = null, acarsErr = '';
// airframes.io has no history paging, but it filters by label: rotate the latest-all query with label sets that carry
// most human free text (H1 crew/dispatch, 5Z/C1/RA/10-12 airline text, AA/BA CPDLC) to find more readable messages.
const AF_QUERIES = ['', 'labels=5Z,C1,RA,10,11,12,3E,4N,15,20,2Z,37,7A,80,83', 'labels=H1', 'labels=AA,BA,A0,A9,B9,5U,5D'];
let afQ = 0, acarsKeepMerged = false;
async function pollAcars() {
  clearTimeout(acarsTimer);
  const qs = tab === 'acars' ? AF_QUERIES : [AF_QUERIES[afQ++ % AF_QUERIES.length]];
  const got = await Promise.allSettled(qs.map((q) => fetchT(`${AF}/messages?limit=100${q ? '&' + q : ''}`, 12000, afHeaders()).then((r) => r.json())));
  const ids = new Set(acarsBuf.map((m) => m.id)); let ok = 0;
  for (const g of got) if (g.status === 'fulfilled' && Array.isArray(g.value)) { ok++; for (const m of g.value) if (!ids.has(m.id)) { ids.add(m.id); acarsBuf.push(m); } } else if (g.status === 'rejected') acarsErr = g.reason && g.reason.message || 'error';
  if (ok) acarsErr = '';
  // keep the rare readable / serious messages across sessions (real messages, real timestamps) so the best ones accumulate
  try { const keep = JSON.parse(localStorage.getItem('contrail.acarsKeep') || '[]'); const kid = new Set(keep.map((m) => m.id)); let ch = false;
    for (const m of acarsBuf) { if (kid.has(m.id) || !m.text) continue; const d = decodeAcars(m); if (acarsHuman(d) || acarsTone(d, m) === 'red') { keep.push({ id: m.id, timestamp: m.timestamp, text: m.text, label: m.label, tail: m.tail, flightNumber: m.flightNumber, departingAirport: m.departingAirport, destinationAirport: m.destinationAirport, sourceType: m.sourceType, airframe: m.airframe && { icao: m.airframe.icao, tail: m.airframe.tail }, _kept: 1 }); kid.add(m.id); ch = true; } }
    if (ch) localStorage.setItem('contrail.acarsKeep', JSON.stringify(keep.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1)).slice(0, 250)));
    if (!acarsKeepMerged) { acarsKeepMerged = true; for (const m of keep) if (!ids.has(m.id)) { ids.add(m.id); acarsBuf.push(m); } }
  } catch (e) { /* storage full or blocked */ }
  acarsBuf.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1)); acarsBuf = acarsBuf.filter((m, i) => i < 1500 || m._kept);
  if (tab === 'acars' && panelMode === 'acars') renderAcarsList();
  acarsTimer = setTimeout(pollAcars, tab === 'acars' ? 20000 : 45000);
}
function renderAcarsTab() {
  openPanel(`<div class="ph rv" style="--i:0">Messages</div><p class="psub rv" style="--i:1">Live aircraft text messages (ACARS) heard by volunteer receivers. Contrail explains common aviation terms; some private airline codes can’t be translated.</p>
  <div class="chips rv" style="--i:2" id="acchips"><button data-f="all">Best first</button><button data-f="red"><i class="dot r"></i>Needs attention</button><button data-f="green"><i class="dot g"></i>Crew note</button><button data-f="yellow"><i class="dot y"></i>Routine</button><button data-f="view">In view</button></div>
  <label class="field" style="margin-top:0"><input id="acq" placeholder="Search flight, aircraft, or message"></label><div id="aclist"></div>`, 'acars');
  $$('#acchips button').forEach((b) => { b.classList.toggle('on', b.dataset.f === acarsFilter); b.onclick = () => { acarsFilter = b.dataset.f; $$('#acchips button').forEach((x) => x.classList.toggle('on', x === b)); renderAcarsList(); }; });
  $('#acq').oninput = renderAcarsList;
  renderAcarsList(); pollAcars();
}
function renderAcarsList() {
  const el = $('#aclist'); if (!el) return;
  const q = ($('#acq') && $('#acq').value || '').toUpperCase();
  if (!acarsBuf.length) { el.innerHTML = acarsErr ? `<p class="muted">airframes.io unreachable: ${esc(acarsErr)}</p>` : '<div class="skel" style="height:60px;margin:8px 0"></div><div class="skel" style="height:60px"></div>'; return; }
  const seen = new Set(); let L = [];
  for (const m of acarsBuf) { const k = (m.text || m.data || '') + '|' + (m.tail || '') + '|' + m.label; if (m.text && seen.has(k)) continue; seen.add(k); const d = decodeAcars(m); L.push({ m, d, tone: acarsTone(d, m), coded: acarsCoded(d), sc: acarsScore(d, m), t: Date.parse(m.timestamp) || 0 }); }
  if (acarsFilter === 'view') L = L.filter((x) => x.m.airframe && AC.has(String(x.m.airframe.icao || '').toLowerCase()));
  if (['red', 'yellow', 'green'].includes(acarsFilter)) L = L.filter((x) => x.tone === acarsFilter);
  if (q) L = L.filter((x) => [x.m.flightNumber, x.m.tail, x.m.text, x.m.label].some((y) => y && String(y).toUpperCase().includes(q)));
  // interesting first (serious + human free text), then readable routine, newest first inside each tier; coded data collapsed
  const tier = (x) => (x.sc >= 24 ? 0 : x.coded ? 2 : 1);
  L.sort((a, b) => tier(a) - tier(b) || b.t - a.t);
  const main = L.filter((x) => !x.coded).slice(0, 80), coded = L.filter((x) => x.coded);
  const nH = L.filter((x) => acarsHuman(x.d)).length;
  const openIds = new Set([...el.querySelectorAll('.acard.open')].map((c) => c.dataset.id)); const codedOpen = !!el.querySelector('.acoded[open]'); const st = el.closest('.pbody, #panel') ; const sc = st ? st.scrollTop : 0; const fresh = !el.children.length;
  el.innerHTML = (main.map((x, i) => acarsCard(x.m, i, false)).join('') || '<div class="empty">Nothing matches yet.</div>')
    + (coded.length ? `<details class="acoded"><summary>Automatic messages · ${coded.length} updates</summary>${coded.slice(0, 40).map((x, i) => acarsCard(x.m, i, false)).join('')}</details>` : '')
    + `<p class="muted src">Updated ${ago(Date.parse(acarsBuf[0].timestamp))} · ${acarsBuf.length} messages loaded · ${nH} readable · ${coded.length} automatic</p>`;
  if (codedOpen) { const dd = el.querySelector('.acoded'); if (dd) dd.open = true; }
  if (!fresh) { el.querySelectorAll('.acard.rv').forEach((c) => c.classList.remove('rv')); el.querySelectorAll('.acard').forEach((c) => { if (openIds.has(c.dataset.id)) { c.classList.add('open'); c.querySelector('.ahead').setAttribute('aria-expanded', true); } }); if (st) st.scrollTop = sc; }
  queueArt(el);
  wireAcars(el);
  $$('#aclist [data-hex]').forEach((d) => d.onclick = async () => {
    const hex = d.dataset.hex.toLowerCase(); if (!hex) return toast('That message has no aircraft address.');
    if (AC.has(hex)) return select(hex, { fly: true });
    try { const j = await fetchCors(`https://api.adsb.lol/v2/hex/${hex}`); const s = ingest(j.ac || [], Date.now()); if (s.has(hex)) return select(hex, { fly: true }); } catch (e) { /* */ }
    toast('That aircraft isn’t broadcasting a position right now.');
  });
}
function renderAirports() {
  const c = map.getCenter();
  const L = AIRPORTS.map((a) => ({ a, d: hav(c.lat, c.lng, a[4], a[5]) })).sort((x, y) => x.d - y.d);
  openPanel(`<div class="ph">Airports</div><p class="psub">Nearest major airports to the map. Open one to see runways and taxiway labels from OpenStreetMap, or jump into the 3D airport view.</p>
  <div class="card" style="padding:4px">${L.slice(0, 40).map(({ a, d }) => `<div class="li" data-i="${a[0]}"><div class="code">${a[2]}</div><div><b style="font-size:14px;font-weight:600">${esc(a[2])}</b><small>${esc(a[3])} · ${a[0]} · ${fmtInt(d / NM)} nm</small></div><div class="go"><button class="mini" data-3d="${a[0]}">3D</button></div></div>`).join('')}</div>`, 'airports');
  $$('#pbody .li').forEach((el) => el.onclick = (e) => {
    const a = AIRPORTS.find((x) => x[0] === el.dataset.i);
    if (e.target.dataset['3d']) { enter3D({ airport: a }); return; }
    map.flyTo({ center: [a[5], a[4]], zoom: 13.4, duration: 1200 }); if (isPhone()) $('#panel').classList.remove('full', 'peek-tab'), closePanel();
  });
  $$('#pbody .li .code').forEach((x) => (x.textContent = AIRPORTS.find((a) => a[0] === x.parentElement.dataset.i)[1]));
}
let alertList = [], alertsAt = 0;
async function fetchAlerts() {
  const out = [];
  for (const sq of ['7700', '7600', '7500']) {
    try { const j = await fetchCors(`https://api.adsb.lol/v2/sqk/${sq}`, 9000); for (const a of j.ac || []) out.push(a); } catch (e) { /* */ }
  }
  alertList = out; alertsAt = Date.now();
  $('#alertdot').hidden = !out.length;
  if (panelMode === 'alerts') renderAlerts(true);
}
function checkAlertsLocal() { const any = [...AC.values()].some((o) => isEmerg(o) && !o.demo); if (any) $('#alertdot').hidden = false; }
function renderAlerts(noFetch) {
  if (!noFetch && Date.now() - alertsAt > 60000) fetchAlerts();
  const SQ = { '7700': 'General emergency', '7600': 'Radio failure', '7500': 'Unlawful interference' };
  const items = alertList.length ? alertList : [];
  openPanel(`<div class="ph">Alerts</div><p class="psub">Aircraft squawking an emergency code worldwide right now (live from adsb.lol). Squawks are sometimes set by mistake or briefly during testing.</p>
  <div class="card" style="padding:4px">${items.length ? items.map((a) => `<div class="li" data-hex="${esc(a.hex)}"><span class="sq em">${esc(a.squawk)}</span><div><b style="font-size:14px">${esc((a.flight || a.r || a.hex).trim())}</b><small>${esc(SQ[a.squawk] || '')} · ${esc(a.t || '')} · ${a.alt_baro === 'ground' ? 'on ground' : fmtInt(a.alt_baro) + ' ft'}</small></div><div class="go">›</div></div>`).join('') : `<p class="muted" style="padding:10px">${alertsAt ? 'No emergency squawks right now. ' : 'Checking…'}</p>`}</div>
  <p class="muted">7700 = emergency · 7600 = lost radio · 7500 = hijack</p>`, 'alerts');
  $$('#pbody .li').forEach((el) => el.onclick = () => { const a = alertList.find((x) => x.hex === el.dataset.hex); ingest([a], Date.now()); select(a.hex, { fly: true }); });
}

// ------------------------------------------------------------------------------------
// Search
// ------------------------------------------------------------------------------------
let resIdx = 0, resItems = [];
function doSearch() {
  const q = $('#q').value.trim().toUpperCase(); const R = $('#results');
  if (!q) { R.classList.remove('show'); return; }
  const items = [];
  for (const o of AC.values()) {
    if ([o.flight, o.r, o.hex.toUpperCase(), o.t].some((x) => x && x.toUpperCase().includes(q))) items.push({ k: 'ac', o });
    if (items.length > 8) break;
  }
  for (const a of AIRPORTS) if (a[0] === q || a[1] === q || a[2].toUpperCase().includes(q) || a[3].toUpperCase().includes(q)) { items.push({ k: 'ap', a }); if (items.length > 14) break; }
  items.push({ k: 'global', q });
  resItems = items; resIdx = 0;
  R.innerHTML = items.map((it, i) => it.k === 'ac' ? `<div class="res" data-i="${i}"><div class="ic">${ICON.plane}</div><div><b>${esc(it.o.flight || it.o.r || it.o.hex)}</b><small>${esc(it.o.r || '')} · ${esc(it.o.t || '')} · ${it.o.ground ? 'ground' : fmtInt(it.o.alt) + ' ft'}</small></div></div>`
    : it.k === 'ap' ? `<div class="res" data-i="${i}"><div class="ic">${esc(it.a[1])}</div><div><b>${esc(it.a[2])}</b><small>${esc(it.a[3])} · ${it.a[0]}</small></div></div>`
    : `<div class="res" data-i="${i}"><div class="ic">⌕</div><div><b>Search worldwide for “${esc(q)}”</b><small>Callsign, registration or ICAO hex (adsb.lol)</small></div></div>`).join('');
  R.classList.add('show'); hiRes();
  $$('#results .res').forEach((el) => el.onclick = () => pickRes(+el.dataset.i));
}
function hiRes() { $$('#results .res').forEach((el, i) => el.classList.toggle('on', i === resIdx)); }
async function pickRes(i) {
  const it = resItems[i]; $('#results').classList.remove('show'); $('#q').blur();
  if (!it) return;
  if (it.k === 'ac') select(it.o.hex, { fly: true });
  if (it.k === 'ap') map.flyTo({ center: [it.a[5], it.a[4]], zoom: 13.4, duration: 1200 });
  if (it.k === 'global') {
    const q = it.q.replace(/\s/g, '');
    const urls = /^[0-9A-F]{6}$/.test(q) ? [`https://api.adsb.lol/v2/hex/${q}`] : [`https://api.adsb.lol/v2/callsign/${q}`, `https://api.adsb.lol/v2/reg/${q}`];
    toast('Searching…');
    for (const u of urls) {
      try { const j = await fetchCors(u); const l = (j.ac || []).filter((a) => a.lat != null); if (l.length) { ingest(l, Date.now()); select(l[0].hex, { fly: true }); toast('Found ' + (l[0].flight || l[0].r || l[0].hex).trim()); return; } } catch (e) { /* */ }
    }
    toast('Not found in live traffic right now.');
  }
}

// ------------------------------------------------------------------------------------
// Settings
// ------------------------------------------------------------------------------------
function openSettings() {
  const q = S.quality;
  $('#sheetin').innerHTML = `<div class="row"><h2>Settings</h2><button class="close" id="s-x">${ICON.close}</button></div>
  <h4>3D quality</h4><div class="seg" id="s-q" style="background:rgba(255,255,255,.06);display:inline-flex"><button data-q="low">Low</button><button data-q="high">High</button><button data-q="ultra">Ultra</button></div>
  <h4>Ocean renderer</h4><div class="seg" id="s-oc" style="background:rgba(255,255,255,.06);display:inline-flex"><button data-v="auto">web-ocean (WebGPU)</button><button data-v="webgl">WebGL (lighter)</button></div><p class="muted" style="font-size:12px;margin:6px 0 0">If the ocean looks blank or stutters, switch to WebGL. Applies next time you open Ocean.</p>
  <p class="muted">Low is tuned for iPhone (lower resolution, fewer clouds and nearby planes). Ultra adds volumetric cloud puffs, contrails, shadows and bloom.</p>
  <h4>Photorealistic 3D</h4><div class="row"><span class="muted" style="flex:1" id="s-gt3d-note">Google Photorealistic 3D Tiles (via Cesium ion) replace the map terrain in 3D when a token is set up for serve.py.</span><div class="seg" id="s-gt3d" style="background:rgba(255,255,255,.06)"><button data-v="1">On</button><button data-v="0">Off</button></div></div>
  <div class="row"><span class="muted" style="flex:1">With 3D tiles on, Google supplies buildings, roads and layout; grass, trees, water, ocean and planes are Contrail's own models. Overlay the downloaded city and landmark models on the tiles too:</span><div class="seg" id="s-lmgt" style="background:rgba(255,255,255,.06)"><button data-v="1">On</button><button data-v="0">Off</button></div></div>
  <h4>Cockpit view</h4><div class="row"><span class="muted" style="flex:1">The Boeing 757 flight deck is used for every aircraft. The 787 Dreamliner deck is an optional variant with the same live displays.</span><div class="seg" id="s-ckv" style="background:rgba(255,255,255,.06)"><button data-v="757">757</button><button data-v="787">787</button></div></div>
  <h4>Live data</h4><div class="row"><span class="muted" style="flex:1" id="s-feed">Real live ADS-B only (adsb.lol + adsb.fi merged by ICAO address). No simulated aircraft.</span></div>
  <label class="field"><span>Optional CORS proxy for ADS-B (e.g. your own Cloudflare Worker). Use {url} as placeholder or a prefix.</span><input id="s-proxy" placeholder="https://my-proxy.example/?url=" value="${esc(S.proxy)}"></label>
  <label class="field"><span>airframes.io API key (optional — the public feed works without one)</span><input id="s-key" placeholder="not needed" value="${esc(S.apiKey)}"></label>
  <h4>About the data</h4><div class="credits">Positions: live ADS-B only, from <a href="https://adsb.lol" target="_blank">adsb.lol</a> (ODbL) and <a href="https://adsb.fi" target="_blank">adsb.fi</a> merged by ICAO address (freshest fix wins; OpenSky for the far-away global snapshot). No simulated aircraft, ever. Browsers block these feeds cross-origin, so Contrail goes through a CORS relay: your local <code>serve.py</code> if running, otherwise public relays (cors.lol, allorigins) which only see the map coordinates requested. Routes: <a href="https://github.com/adsblol/vrs-standing-data" target="_blank">adsb.lol community route set</a>, then <a href="https://www.adsbdb.com" target="_blank">adsbdb.com</a>; a route is only drawn when it matches the aircraft's live position and track. Aircraft: adsbdb.com. Photos: airport-data.com. ACARS: <a href="https://airframes.io" target="_blank">airframes.io</a>.<br>
  Map: © <a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © OpenMapTiles © OpenStreetMap contributors. Imagery: Esri World Imagery (Esri, Maxar, Earthstar Geographics). Elevation: Mapzen/AWS Terrain Tiles.<br>
  Airliners: Boeing 737 MAX 8 and Korean Air Boeing 747SP from CGTrader (the 747SP is an editorial-licence model, kept for private use), baked in Blender 5.2 LTS. Ground crew and GSE (CC0): tevy.dev (pushback tug, baggage tractor and carts, fuel truck, airstair truck, fire engine, road worker), 3DAssets.dev (belt loaders, catering, GPU, de-icing, dolly, ULD, air-start, water and lavatory trucks, chocks and cones, marshaller and wands, pilot, crew figures, ops pickup) and Quaternius (worker).<br>
  Photorealistic 3D: <b>Google Photorealistic 3D Tiles</b> via <a href="https://cesium.com/platform/cesium-ion/" target="_blank">Cesium ion</a> (asset 2275207), shown with the Google and data-provider credits in the 3D view; switches on when a Cesium ion token is configured for <code>serve.py</code>. Rendered with <a href="https://github.com/NASA-AMMOS/3DTilesRendererJS" target="_blank">3DTilesRendererJS</a> (NASA-AMMOS, Apache-2.0). Water bodies: OpenMapTiles water polygons. Ground textures: <a href="https://ambientcg.com" target="_blank">ambientCG</a> 4K (CC0).<br>
  Cockpit: based on <a href="https://sketchfab.com/3d-models/boeing-757-200-icelandair-cockpit-1cb8f8109cb145849282ad703a652859" target="_blank">"Boeing 757-200 Icelandair Cockpit"</a> by <a href="https://sketchfab.com/VTX_car" target="_blank">VTX</a>, licensed <a href="http://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank">CC BY-NC-SA 4.0</a> (textures recompressed, live displays added; non-commercial personal use). Optional 787 deck: CGTrader “Boeing 787 Dreamliner cockpit” (converted in Blender 5.2; personal use).<br>
  Airports (ORD, JAX, SFO, ATL, LAX, JFK): built in Blender 5.2 from OpenStreetMap aeroway data (© OpenStreetMap contributors, ODbL) with Contrail's airport kit: markings, jet bridges, airfield lighting and parked GSE over the 3D tiles; pavement, terminals and masts too when tiles are off. Cloud cards: rendered in Blender from Heidi's CGTrader “cloud alpha masked” volume.<br>
  3D aircraft: <a href="https://github.com/amvlab/aircraft-models" target="_blank">amvlab aircraft-models</a> (CC BY 4.0; re-painted at runtime) and <a href="https://github.com/Flightradar24/fr24-3d-models" target="_blank">Flightradar24 fr24-3d-models</a> (GPL-2.0, from FlightGear). Ocean & sky: <a href="https://github.com/Noniv/web-ocean" target="_blank">web-ocean</a> by Maksymilian Dendura (MIT), modified for embedding. three.js (MIT), MapLibre GL (BSD).<br>
  Real places in 3D: CGTrader models placed at their real locations (personal use): Eiffel Tower, Burj Khalifa, 30 St Mary Axe, Louvre Pyramid, Vatican (photogrammetry), London and Midtown New York (blender-osm, © OpenStreetMap contributors), Lower Manhattan (two models), San Francisco skyline and a Maiden Lane building, Heron Quays, Miami skyline, three Paris buildings (Rue de Rivoli, Bd Haussmann, Bd de Sébastopol), Arunachala hill (Thiruvannamalai), and the Dubai Creek Harbour <i>concept</i> masterplan at its real site (unbuilt design, not today's skyline). The <b>Dubai hotel</b> on Jumeirah Beach Road (Jumeirah 1) is a generic CGTrader hotel model, not a real building. Extra 3D cloud shapes: three CGTrader cloud models.<br>
  Liveries are hand-made approximations of real paint schemes, not official artwork. Contrail is a personal, unpublished app; it is not affiliated with any airline or with FlightDeck.</div>`;
  $('#sheet').classList.add('show');
  const mark = () => { $$('#s-oc button').forEach((b) => b.classList.toggle('on', b.dataset.v === store.get('ocean', 'auto'))); $$('#s-q button').forEach((b) => b.classList.toggle('on', b.dataset.q === S.quality));  };
  mark();
  $$('#s-oc button').forEach((b) => b.onclick = () => { store.set('ocean', b.dataset.v); mark(); });
  const gtMark = () => $$('#s-gt3d button').forEach((x) => x.classList.toggle('on', +x.dataset.v === (store.get('gt3d', true) ? 1 : 0)));
  { const ckMark = () => $$('#s-ckv button').forEach((x) => x.classList.toggle('on', x.dataset.v === store.get('ckv', '757'))); $$('#s-ckv button').forEach((b) => b.onclick = () => { store.set('ckv', b.dataset.v); ckMark(); toast(b.dataset.v === '787' ? '787 Dreamliner cockpit' : '757 cockpit (default)', 1500); }); ckMark(); }
  { const lmMark = () => $$('#s-lmgt button').forEach((x) => x.classList.toggle('on', +x.dataset.v === (store.get('lmgt', false) ? 1 : 0))); $$('#s-lmgt button').forEach((b) => b.onclick = () => { store.set('lmgt', !!+b.dataset.v); lmMark(); }); lmMark(); }
  $$('#s-gt3d button').forEach((b) => b.onclick = () => { store.set('gt3d', !!+b.dataset.v); gtMark(); toast('Photorealistic 3D ' + (+b.dataset.v ? 'on' : 'off'), 1600); }); gtMark();
  fetch('./ion/status', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).catch(() => null).then((j) => { const n = $('#s-gt3d-note'); if (n) n.textContent = j && j.enabled ? 'Google Photorealistic 3D Tiles via Cesium ion — token found, active in 3D.' : 'Google Photorealistic 3D Tiles: no Cesium ion token found by serve.py, so 3D uses the map terrain.'; });
  $$('#s-q button').forEach((b) => b.onclick = () => { S.quality = b.dataset.q; store.set('quality', S.quality); mark(); if (window.C3D) window.C3D.setQuality(S.quality); });
  $('#s-proxy').onchange = (e) => { S.proxy = e.target.value.trim(); store.set('proxy', S.proxy); scheduleFetch(0); };
  $('#s-key').onchange = (e) => { S.apiKey = e.target.value.trim(); store.set('apiKey', S.apiKey); };
  $('#s-x').onclick = () => $('#sheet').classList.remove('show');
  $('#sheet').onclick = (e) => { if (e.target.id === 'sheet') $('#sheet').classList.remove('show'); };
}

// ------------------------------------------------------------------------------------
// 3D bridge
// ------------------------------------------------------------------------------------
async function enter3D(opts = {}) {
  if (!opts.airport && !selected) {
    // nearest airport to map centre
    const c = map.getCenter(); opts.airport = AIRPORTS.slice().sort((a, b) => hav(c.lat, c.lng, a[4], a[5]) - hav(c.lat, c.lng, b[4], b[5]))[0];
    if (hav(c.lat, c.lng, opts.airport[4], opts.airport[5]) > 300000) opts.airport = null;
    if (!opts.airport) { toast('Select a flight or zoom to an airport first.'); return; }
  }
  const canGL = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
  if (!canGL) { toast('3D needs WebGL, which isn’t available here — staying in 2D.'); return; }
  document.body.classList.add('mode3d'); $$('#dim button').forEach((b) => b.classList.toggle('on', b.dataset.d === '3'));
  try {
    if (!window.C3D) { $('#load3dtext').textContent = 'Loading 3D engine…'; $('#load3d').style.opacity = 1; await load3D(); }
    await window.C3D.open({ target: opts.airport ? null : selected, airport: opts.airport, ctx: CTX });
  } catch (e) {
    console.error(e); exit3D(); toast('3D failed to start (' + e.message + '). Staying in 2D.', 4200);
  }
}
function exit3D() {
  document.body.classList.remove('mode3d'); $$('#dim button').forEach((b) => b.classList.toggle('on', b.dataset.d === '2'));
  if (window.C3D) window.C3D.close();
  if (selected) map.jumpTo({ center: [selected.plon || selected.lon, selected.plat || selected.lat] });
}
const CTX = { AC, predict, phaseOf, acdb: (hex) => getAcdb(hex), liveryFor, airlineCode, select: (hex) => select(hex), get selected() { return selected; }, S, toast, store, hav, destPoint, fetchT, AIRPORTS, exit: exit3D, isPhone, esc, fmtInt, tween, card };

// ------------------------------------------------------------------------------------
// UI wiring
// ------------------------------------------------------------------------------------
function wire() {
  $$('#tabs button').forEach((b) => b.onclick = () => { if (document.body.classList.contains('mode3d')) exit3D(); setTab(b.dataset.tab === tab && b.dataset.tab !== 'map' ? 'map' : b.dataset.tab); });
  $('#q').oninput = doSearch;
  $('#q').onkeydown = (e) => { if (e.key === 'ArrowDown') { resIdx = Math.min(resItems.length - 1, resIdx + 1); hiRes(); e.preventDefault(); } if (e.key === 'ArrowUp') { resIdx = Math.max(0, resIdx - 1); hiRes(); e.preventDefault(); } if (e.key === 'Enter') pickRes(resIdx); if (e.key === 'Escape') { $('#results').classList.remove('show'); $('#q').blur(); } };
  $('#q').onblur = () => setTimeout(() => $('#results').classList.remove('show'), 200);
  addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#q').focus(); $('#q').select(); } if (e.key === 'Escape' && !$('#q').matches(':focus')) { if (document.body.classList.contains('mode3d')) exit3D(); else deselect(); } });
  $('#gear').onclick = openSettings;
  $('#brand').onclick = () => { if (document.body.classList.contains('mode3d')) exit3D(); };
  $('#zin').onclick = () => map.zoomIn(); $('#zout').onclick = () => map.zoomOut();
  $('#r-north').onclick = () => map.easeTo({ bearing: 0, pitch: 0 });
  $('#r-loc').onclick = () => { if (!navigator.geolocation) return toast('Location not available'); navigator.geolocation.getCurrentPosition((p) => map.flyTo({ center: [p.coords.longitude, p.coords.latitude], zoom: 9 }), () => toast('Location permission denied')); };
  const tg = (id, key) => { const b = $(id); b.classList.toggle('on', S[key]); b.onclick = () => { S[key] = !S[key]; store.set(key, S[key]); b.classList.toggle('on', S[key]); lastDraw = 0; toast((key === 'trails' ? 'Trails ' : 'Labels ') + (S[key] ? 'on' : 'off'), 1200); }; };
  tg('#r-trails', 'trails'); tg('#r-labels', 'labels');
  $('#r-layers').onclick = async () => { S.mapStyle = S.mapStyle === 'dark' ? 'satellite' : 'dark'; store.set('mapStyle', S.mapStyle); toast(S.mapStyle === 'dark' ? 'Dark map' : 'Satellite (Esri World Imagery)', 1400); map.setStyle(await buildStyle(S.mapStyle)); };
  $('#r-zen').onclick = () => document.body.classList.toggle('zen');
  $$('#dim button').forEach((b) => b.onclick = () => (b.dataset.d === '3' ? enter3D() : exit3D()));
  // bottom sheet drag (phone)
  const grab = $('#grab'), P = $('#panel'); let y0 = null, startFull = false;
  grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; startFull = P.classList.contains('full'); grab.setPointerCapture(e.pointerId); });
  grab.addEventListener('pointerup', (e) => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null; if (Math.abs(dy) < 8) P.classList.toggle('full'); else if (dy < -30) P.classList.add('full'); else if (dy > 30) { if (startFull) P.classList.remove('full'); else if (panelMode === 'flight') deselect(); else { closePanel(); setTab('map', true); } } });
  $('#pbody').addEventListener('scroll', () => { if (isPhone() && $('#pbody').scrollTop > 10) P.classList.add('full'); }, { passive: true });
}

async function boot() {
  wire();
  const host = location.hostname.toLowerCase();
  const localHost = host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host === '::1' || /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  if (location.protocol.startsWith('http') && localHost) { try { const r = await fetchT('./proxy?ping=1', 2500); localProxy = (await r.text()).includes('contrail'); } catch (e) { localProxy = false; } }
  if (typeof maplibregl === 'undefined') { setSrc('err', 'Map library failed to load — check your connection'); return; }
  let style;
  try { style = await buildStyle(S.mapStyle); } catch (e) { style = await buildStyle('satellite'); }
  initMap(style);
  console.log('PERF boot-js t=' + (performance.now() / 1000).toFixed(2) + 's');
  try { map.once('load', () => console.log('PERF map-load t=' + (performance.now() / 1000).toFixed(2) + 's')); map.once('idle', () => console.log('PERF map-idle t=' + (performance.now() / 1000).toFixed(2) + 's')); } catch (e) {}
  { const iv = setInterval(() => { if (AC.size) { clearInterval(iv); console.log('PERF first-traffic t=' + (performance.now() / 1000).toFixed(2) + 's n=' + AC.size); } }, 100); }
  pollAcars();
  setTimeout(fetchAlerts, 4000);
  const hp = new URLSearchParams(location.hash.slice(1));
  S.demo = false;
  if (hp.get('q') && /^(low|high|ultra)$/.test(hp.get('q'))) { S.quality = hp.get('q'); store.set('quality', S.quality); }
  if (hp.get('tour')) runTour();
  if (hp.get('sel')) { const want = hp.get('sel'); const iv = setInterval(() => { const o = [...AC.values()].find((x) => x.flight === want || x.hex === want || (want === 'auto' && !x.ground && x.alt > 20000)); if (o) { clearInterval(iv); select(o.hex, { fly: false }); if (hp.get('3d')) enter3D(); } }, 800); }
}
// automated visual tour (used by the Mac app's --tour flag): snapshots via the native bridge
async function runTour() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const native = (name, payload) => { try { window.webkit.messageHandlers[name].postMessage(payload); } catch (e) {} };
  const snap = async (n, cap3d) => {
    const st = window.C3D && C3D.debug ? { ocean: C3D.debug().oceanState, cam: C3D.debug().camMode, scene: C3D.debug().scene, osm: C3D.debug().osm } : {};
    console.log('TOUR snap ' + n + ' ' + JSON.stringify(st));
    native('snap', n);
    if (cap3d && window.C3D) { try { const r = await C3D.capture(); console.log('TOUR capture ' + n + ' ' + JSON.stringify({ ocean: r.ocean, oceanState: r.oceanState, err: r.err })); if (r.url) native('saveimg', { name: n + '-3d', url: r.url }); } catch (e) { console.log('TOUR capture failed ' + e); } }
    await wait(2000);
  };
  const ab = async (tag) => { if (!window.__PERF) return; window.__DRSOFF = true; await wait(9000); const a = window.__PERF(); console.log('PERF-AB ' + tag + ' before(no DRS, pr=' + a.pr.toFixed(2) + ') fps=' + (1000 / a.ema).toFixed(1) + ' cpu=' + a.cpu.toFixed(1) + 'ms');
    window.__DRSOFF = false; await wait(12000); const b = window.__PERF(); console.log('PERF-AB ' + tag + ' after(DRS, pr=' + b.pr.toFixed(2) + ') fps=' + (1000 / b.ema).toFixed(1) + ' cpu=' + b.cpu.toFixed(1) + 'ms'); };
  const click = (g, v) => { const b = document.querySelector(`[data-g=${g}] [data-v=${v}]`); if (b) b.click(); };
  let o = null; for (let i = 0; i < 60 && !o; i++) { await wait(1000); const L = [...AC.values()].filter((x) => !x.ground && x.alt > 28000 && !x.demo); o = L.find((x) => /^(DLH|BAW|AFR|KLM|UAE|QTR|UAL|DAL|AAL|SWR|THY|SIA)/.test(x.flight || '') && /B77|A35|B78|A38|B74|A33/.test(x.t || '')) || L.find((x) => /^(DLH|BAW|AFR|KLM|UAE|QTR|UAL|DAL|AAL|SWR|THY|EZY|RYR|SWA|ASA|JBU)/.test(x.flight || '')) || (i > 40 ? L[0] : null); }
  console.log('TOUR start ' + (o ? o.flight + ' ' + o.t : 'none'));
  await snap('01-map');
  if (!o) return;
  select(o.hex); await wait(7000); await snap('02-flight-card');
  setTab('acars'); await wait(5000); await snap('03-acars-cards'); setTab('map'); select(o.hex); await wait(1500);
  try { await enter3D(); } catch (e) { console.error('TOUR enter3D threw ' + (e && e.stack || e)); }
  for (let i = 0; i < 6; i++) { await wait(5000); console.log('TOUR state body=' + document.body.className + ' c3d=' + !!window.C3D + (window.C3D ? ' ' + JSON.stringify({ ocean: C3D.debug().oceanState, tiles: C3D.debug().tiles, planes: C3D.debug().planes.length }) : '')); }
  if (!document.body.classList.contains('mode3d')) { console.log('TOUR 3D not active, re-entering'); await enter3D(); await wait(20000); }
  click('weather', 'scattered'); click('light', 'golden'); C3D._setCam('chase'); await wait(8000); await snap('04-chase-golden', true);
  C3D._setCam('wing'); await wait(8000); await snap('05-wing-golden', true);
  click('weather', 'overcast'); await wait(9000); await snap('06-wing-overcast-cloudsea', true);
  click('weather', 'scattered'); click('light', 'day'); C3D._setCam('orbit'); await wait(8000); await snap('07-orbit-day', true);
  C3D._setCam('cockpit'); await wait(9000); await snap('07b-cockpit', true); C3D._setCam('orbit');
  click('scene', 'ocean'); click('light', 'day'); C3D._setCam('top'); for (let i = 0; i < 45 && C3D.debug().oceanState === 'loading'; i++) await wait(1000); console.log('TOUR ocean state ' + C3D.debug().oceanState); await wait(8000); await snap('08-ocean-top-day', true);
  C3D._setCam('chase'); await wait(6000); await snap('09-ocean-chase-day', true);
  click('light', 'golden'); await wait(6000); await snap('10-ocean-chase-golden', true);
  C3D._setCam('wing'); await wait(5000); await snap('11-ocean-wing-golden', true);
  click('scene', 'land'); click('light', 'day'); C3D._setCam('airport'); await wait(25000); await snap('12-airport-3d', true);
  click('light', 'golden'); await wait(6000); await snap('13-airport-golden', true);
  click('light', 'day'); C3D._setCam('ground'); await wait(30000); await snap('14-ground-grass', true);
  { const [cl, cn] = C3D.center(); const L = [...AC.values()].filter((x) => !x.ground && x.alt > 300 && x.alt < 3500 && (x.vr || 0) < -300 && x.gs < 210 && hav(cl, cn, x.lat, x.lon) < 40000).sort((a, b) => a.alt - b.alt);
    console.log('TOUR lander ' + (L[0] ? L[0].flight + ' ' + L[0].alt : 'none'));
    if (L[0]) { select(L[0].hex); await C3D.setTarget(L[0]); C3D._setCam('chase'); await wait(20000); await snap('15-landing-chase', true); C3D._setCam('cockpit'); await wait(8000); await snap('16-landing-cockpit', true); } }
  for (const [id, ll, d, el] of [['eiffel', [48.85826, 2.2945], 700, 0.15], ['goldengate', [37.8197, -122.4787], 2600, 0.12], ['burj', [25.1972, 55.2744], 2200, 0.12]]) {
    try { await Promise.race([C3D.open({ target: null, airport: ['LMK', 'LMK', id, id, ll[0], ll[1]] }), wait(30000)]); await wait(20000); for (let k = 0; k < 4; k++) { console.log('TOUR lm ' + JSON.stringify(window.__LMVIEW(id, d, el, 0.6))); await wait(5000); } await snap('17-landmark-' + id, true); } catch (e) { console.log('TOUR landmark failed ' + e); } }
  console.log('TOUR done');
}
boot();
