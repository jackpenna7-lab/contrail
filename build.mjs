import fs from 'node:fs';
import { createHash } from 'node:crypto';

const read = (path) => fs.readFileSync(path, 'utf8');
const ocean = read('src/ocean.html');
const oceanJs = 'const WEB_OCEAN_HTML = ' + JSON.stringify(ocean)
  .replace(/<\/script/gi, '<\\/script')
  .replace(/<!--/g, '<\\!--') + ';';

const appData = `${read('src/data.js')}\n${read('src/acars.js')}`;
const runtimeData = `${read('src/geoid.js')}\n${read('src/logos.js')}\n${read('src/gltf1.js')}\n${oceanJs}`;
const appCss = read('src/app.css');
const appJsSource = read('src/main.js');
const runtime3d = read('src/view3d.js');
const buildId = createHash('sha256').update([appCss, appData, appJsSource, runtimeData, runtime3d].join('\0')).digest('hex').slice(0, 12);
const appJs = appJsSource.replaceAll('__CONTRAIL_BUILD_ID__', buildId);
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#000000">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="referrer" content="no-referrer">
<title>Contrail</title>
<link rel="preconnect" href="https://tiles.openfreemap.org"><link rel="preconnect" href="https://cdn.jsdelivr.net"><link rel="preconnect" href="https://proxy.cors.dev" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@5.6.0/dist/maplibre-gl.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap">
<link rel="stylesheet" href="app.css?v=${buildId}">
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>
<script defer crossorigin="anonymous" src="https://cdn.jsdelivr.net/npm/maplibre-gl@5.6.0/dist/maplibre-gl.js"></script>
<script defer src="app-data.js?v=${buildId}"></script>
<script defer src="main.js?v=${buildId}"></script>
</head>
<body>
${read('src/body.html')}
<!-- Contrail: personal flight tracker. Data: adsb.lol/adsb.fi (ODbL), adsbdb, hexdb, airframes.io. Map: OpenFreeMap/OpenMapTiles/OSM. Imagery: Esri. Models: amvlab (CC BY 4.0), Flightradar24/FlightGear (GPL-2.0). Ocean: web-ocean (MIT, (c) 2026 Maksymilian Dendura). -->
</body>
</html>
`;

for (const out of ['docs', 'mac-app/web']) {
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(`${out}/index.html`, html);
  fs.writeFileSync(`${out}/app.css`, appCss);
  fs.writeFileSync(`${out}/app-data.js`, appData);
  fs.writeFileSync(`${out}/main.js`, appJs);
  fs.writeFileSync(`${out}/runtime3d-data.js`, runtimeData);
  fs.writeFileSync(`${out}/view3d.js`, runtime3d);
  console.log(`${out}/index.html`, (Buffer.byteLength(html) / 1024).toFixed(0), 'KB');
}
