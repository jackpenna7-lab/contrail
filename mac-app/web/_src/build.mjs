import fs from 'node:fs';
const r = (p) => fs.readFileSync(p, 'utf8');
// (Heidi's Claude Code pass) OUT / WEB_OCEAN env; default OUT keeps the box pipeline (/workspace/flight-tracker) and falls back to ./web elsewhere
const OUT = process.env.OUT || (fs.existsSync('/workspace/flight-tracker') ? '/workspace/flight-tracker' : 'web');
const OCEAN = process.env.WEB_OCEAN || 'web-ocean/ocean.min.html';
if (!fs.existsSync(OCEAN)) { console.error('ERROR: ' + OCEAN + ' not found. Contrail needs your real web-ocean build (github.com/Noniv/web-ocean). Put ocean.min.html there or set WEB_OCEAN=/path/to/ocean.min.html. Not substituting a fallback ocean.'); process.exit(1); }
const ocean = r(OCEAN);
const oceanJs = 'const WEB_OCEAN_HTML = ' + JSON.stringify(ocean).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--') + ';';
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
<link rel="preconnect" href="https://tiles.openfreemap.org"><link rel="preconnect" href="https://cdn.jsdelivr.net">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@5.6.0/dist/maplibre-gl.css">
<script crossorigin="anonymous" src="https://cdn.jsdelivr.net/npm/maplibre-gl@5.6.0/dist/maplibre-gl.js"></script>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap">
<style>
${r('src/app.css')}
</style>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>
</head>
<body>
${r('src/body.html')}
<!-- Contrail: personal flight tracker. Data: adsb.lol/adsb.fi (ODbL), adsbdb, hexdb, airframes.io. Map: OpenFreeMap/OpenMapTiles/OSM. Imagery: Esri. Models: amvlab (CC BY 4.0), Flightradar24/FlightGear (GPL-2.0). Ocean: web-ocean (MIT, (c) 2026 Maksymilian Dendura). -->
<script>
${r('src/geoid.js')}
${r('src/logos.js')}
${r('src/data.js')}
${r('src/acars.js')}
${r('src/gltf1.js')}
${oceanJs}
</script>
<script>
${r('src/view3d.js')}
</script>
<script>
${r('src/main.js')}
</script>
</body>
</html>
`;
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(OUT + '/index.html', html);
console.log('index.html', (html.length / 1024).toFixed(0), 'KB');
