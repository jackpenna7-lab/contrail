# Contrail: personal flight tracker

Everything is in one file: `index.html`. The libraries (MapLibre 5.6, three.js 0.170) and the map, imagery and model assets load from public CDNs. You only need internet access.

## How to open it

**On a Mac (best):**
1. Open Terminal in this folder.
2. Run `python3 serve.py`.
3. Open <http://localhost:8787>.

`serve.py` is a small local relay for the ADS-B feeds. It only allows these hosts: adsb.lol, adsb.fi, adsbdb, airframes. Your traffic goes straight from your Mac to those APIs. No public relay is involved.

**On an iPhone:**
- **Option 1:** Run `serve.py` on the Mac. On the iPhone, on the same Wi-Fi, open `http://<mac-ip>:8787`. Then use Share → Add to Home Screen so it opens full-screen.
- **Option 2:** AirDrop `index.html` to the iPhone and open it in Files → Safari. With no local relay, Contrail falls back to the public CORS relays cors.lol and allorigins. They only see the map area you are viewing.

**Just double-click `index.html`:** this works too, and uses the public relays.

## What's live vs demo
- **Aircraft positions:** live ADS-B and MLAT from api.adsb.lol, with opendata.adsb.fi as the fallback. If both fail twice, Contrail switches to clearly labeled **DEMO** traffic. You can also force demo in Settings. The pill at the top right always shows the current source.
- **ACARS:** real messages from airframes.io community feeders, looked up for each aircraft, plus a global live feed on the ACARS tab. Contrail never invents ACARS for a real flight. If nothing has been received, the card says so.
- **Routes, aircraft info, photos:** adsbdb.com, with photos from airport-data.com. Build year comes from adsb.fi.
- **3D surroundings:**
  - **Land:** real Esri satellite imagery on AWS Terrain Tiles elevation, at the aircraft's live position.
  - **Ocean:** a cinematic scene, not the aircraft's real surroundings.
  - **Clouds and weather:** artistic presets, not real weather.

## 3D
- **Camera views:** Chase, Wing, Top, Orbit, Airport.
- **Scene:** Land or Ocean.
- **Light:** Live sun (real solar position), Golden, Day, Night.
- **Weather:** Clear, Scattered, Overcast.
- **Quality presets:** Low (phones), High, Ultra (bloom, more clouds and traffic). If WebGL is missing, Contrail stays on the 2D map.
- **Ocean renderer:** in WebGPU browsers (Safari 26 on iOS/macOS, Chrome on Mac), it uses Noniv/web-ocean as an embedded layer behind the 3D aircraft, with the camera kept in sync. Otherwise it uses a built-in WebGL ocean shader. You can change this under Settings → Ocean renderer.

## Liveries (please read)
- d19: liveries are the FlightGear livery textures. When the operator (ICAO code from the callsign) has one for that model, it is used. Otherwise the model's house or blank paint is used.
- No shader-painted liveries remain.

## 3D models (credits)
- **FlightGear aircraft (FGMEMBERS, GPL-2.0+):** A319/320/321, 737-800/900, 747-400/-8, 757, 767, 777-300, 787-8/9, A330, A340-600, A350, A380, MD-11, ATR 72, CRJ700/900, A220, E170/175/190/195, Citation Bravo, G550, C172, with their own gear and liveries (see assets/LICENSES.md).
- **CGTrader 737 MAX 8** (free download, private use). **Flightradar24/fr24-3d-models (GPL-2.0):** helicopters.
- Other types use the closest model family. For example: 757 → 737, ATR72 → Q400, most bizjets → Citation.

## Other credits
- **Map:** OpenFreeMap / OpenMapTiles / © OpenStreetMap contributors.
- **Imagery:** © Esri, Maxar, Earthstar Geographics.
- **Elevation:** AWS Terrain Tiles (Mapzen terrarium).
- **web-ocean:** © Noniv (MIT).
- **Airline logos:** airframesio/data.

## Privacy
Nothing is published anywhere. Settings stay in your browser's localStorage.

## Mac app (Contrail.app)
`mac-app/` holds the source for a small native Swift/AppKit app: a WKWebView window, dark title bar, full screen with ⌃⌘F, and its own icon. It bundles `index.html` and `serve.py` in `Contents/Resources/web`. On launch it starts `serve.py` on a free 127.0.0.1 port using your python3, so it never needs a public relay.

**Logs:** `/tmp/contrail/app.log`, `/tmp/contrail/server.log` and `/tmp/contrail/console.log`.

**Build:**
1. Put `mac-app/*` plus `web/index.html` and `web/serve.py` in `~/Contrail-src`.
2. Run `./build.sh`. It runs swiftc and an ad-hoc codesign, then installs to `~/Applications/Contrail.app`.

**Other options:**
- `open -a ~/Applications/Contrail.app --args --tour` runs an automated camera tour and saves snapshots to `/tmp/contrail/shots`.
- View → Open in Chrome opens the same local server in Chrome's app mode.

## 3D rendering (v2)
- **Volumetric clouds on High and Ultra:** raymarched in half resolution. Shapes come from a tiling 3D Perlin-Worley noise texture, with eroded edges and a coverage map. Lighting includes sun light through the cloud, dual-lobe silver lining, a 3-octave multiple-scattering approximation, powder darkening and aerial perspective. Overcast gives a cloud sea under the wing. Over the ocean you get low scattered cumulus. Low quality keeps the light shader deck for phones.
- **Aircraft materials (d19):** downloaded models with chrome PBR gear (metalness 1, roughness 0.24), clearcoat paint and glass, all lit by the sky environment map. Three LODs per model, and far aircraft are instanced copies of their own lowest LOD.
- **Sun:** generated sun lens flare, and stronger bloom on Ultra.
- **Imagery:** one zoom level sharper satellite imagery on Ultra.
- **Ocean:** web-ocean is the default ocean whenever WebGPU exists, including the Mac app's WKWebView. The fallback WebGL ocean shader is turquoise.

## Mac verification (Nov 14, 2026)
- Contrail.app tour (in-page WKWebView/canvas snapshots only, no screen capture) confirmed WebGPU in WKWebView and web-ocean in the `ready` state, with real frames captured: screenshots/mac/08-11-*-3d.jpg.
- Removed the leftover `screencapture -l` window grab from the app. The app never asks for Screen Recording permission now.
- Fixed a hard-edged elliptical glare in the Ultra-quality sky (Sky sun disc 19000x HDR + wide bloom radius). Gave the volumetric clouds stronger self-shadowing.

## v5 (Nov 14, 2026): clouds, plane quality, ACARS headlines
- Clouds: matte, fluffy cumulus. Perlin-Worley base shape with two octaves of Worley erosion (wispy bases, billowy tops), soft translucent rims, beer-powder darkening, softer 4-octave multiple scattering with a weak forward phase (no glossy rim), more coverage.
- Planes: crease-angle smoothed normals (38°), 4x-resolution tail art and 2x titles with max anisotropy, MSAA (4x) on the Ultra post-processing path, pixel ratio 2 on Ultra.
- Card preview: rendered at 2-3x device pixels into a transparent PNG with a studio light rig (overhead softbox key, cool rim, warm fill) and a soft VSM contact shadow.
- ACARS: each message is one plain-English headline built only from its own text and label (keyword rules + label templates; short crew texts shown as their own words with abbreviations expanded; coded data labelled honestly). Tap to expand with a spring animation: type explanation, decoded fields, raw text, and "Show this flight".
- Fixed the hard-edged sky ellipse on Ultra: bloom now has an HDR threshold of 2.2 with a wide soft knee, so it only catches the sun and lights.

## d20: Google tiles = buildings + roads only
- Google Photorealistic 3D Tiles now supply only buildings, roads/paths/runways/paved areas, bridges and other raised structures.
  Their ground (grass, fields, trees, rock, water) is discarded per fragment. Contrail's own terrain shows instead: DEM, satellite imagery, PBR ground,
  slope rock and snow on mountains, grass and vegetation, and animated water.
- Classification uses an OSM mask around the camera (buildings, roads) plus a height-above-terrain test against a GPU height field of our terrain.
  Kept road vertices snap onto our terrain, so there are no altitude steps.
- Airports: the kit replaces Google's ground inside the aerodrome hull. Google's terminals stay. The tiles are only cut once the kit has loaded and is drawn.
  Aircraft taxi on the kit's pavement height, not on the tile mesh.
- Old hybrid mode (Google ground everywhere): add `#gtold` to the URL, or set localStorage `contrail.gtground` to `false`.

## d21: no Google over airports, Google re-based onto our terrain, plane position fixes
- Airports: the whole kit footprint plus a 120 m margin is cut out of Google tiles (ground and buildings). The kit's own terminals, bridges and stands show, and planes sit on the kit pavement.
- Everywhere else: Google draws only buildings and roads. A Google-ground offset field (rendered from below, compared with our terrain, min-filtered) moves Google's ground down onto our DEM so building bases sit on our terrain, with no floating and no melted skirts. Google ground, vegetation, hills and water are discarded; our terrain, rock/snow, grass, trees and water show instead.
- Landmarks (Heidi's models) are always on. Google is cut inside each footprint plus 18 m (or 1.12·r + 12 m circles). Hole districts are hidden while Google tiles are active, so the city isn't doubled.
- Planes: dead-reckoning capped (3 s on the ground, 12 s airborne; was 60 s). Big corrections snap instead of sliding. Back-drift hold is limited. Stale planes (>40 s without a fix) are hidden. Duplicate ICAOs and '~' TIS-B ghosts within 120 m of a real ICAO are merged. The perf log has `pe` (rendered vs raw feed position error, metres: n, max, median, fixMax).
- `#gtold` brings back the old hybrid ground.

## d21b
- Google-ground offset field: outlier cells (more than 25 m under their block median) are dropped, and an opening filter is used. Low outliers had lifted Google's ground above our terrain, so it stayed visible in cities.
- Stricter keep rule inside the OSM mask: vegetation/shade colour test, walls must be non-vegetation, and unmapped surfaces must be >5 m above our ground.
- Landmark views show the landmark's name and position in the info panel (not "XXXX / XXX").
- Taxiing aircraft with a fix older than 45 s are hidden as stale.

## d21c
- Plane position root cause: the feed re-sent the same position with a newer timestamp, which reset dead-reckoning every sweep, so aircraft froze between real updates and then jumped (median 407 m, up to 1.6 km at ORD). The same position no longer counts as a new fix.
- Dead-reckoning follows the turn rate (arc) and altitude follows the vertical rate. Airborne DR runs 40 s (15 s in hard turns). Smoothing uses each aircraft's real elapsed time.
- The offset field rejects implausible results (median >150 m). Autumn foliage and unmapped tall clutter near OSM buildings are dropped from Google tiles, so our terrain and grass show.
