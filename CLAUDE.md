# Contrail: brief for Claude Code

Contrail is a private, FlightDeck-style live flight tracker and 3D flight viewer that runs as a native Mac app (a Swift WKWebView wrapper) at /Applications/Contrail.app. The owner runs it on an Apple M1 Pro (16-core GPU, 16 GB, 3456x2234 Retina, DPR 2).

This package is a size-reduced snapshot for chat upload (under 25 MB). Full-quality models (all three LODs, 2048 px textures, the 787 cockpit, and original CGTrader sources) are available on request.

## Layout
- `src/` is the web app. `main.js` is the 2D map, list and HUD (MapLibre). `view3d.js` is the 3D view (three.js plus 3d-tiles-renderer with Google Photorealistic 3D Tiles via Cesium ion asset 2275207). `data.js` and `acars.js` are the live traffic feeds, `geoid.js` is the vertical datum, and `gltf1.js` is a legacy glTF 1 loader.
- `build.mjs` runs `node build.mjs` and bundles everything into one `index.html`, which goes into the app's `web/` folder.
- `serve.py` is the local server inside the app. It proxies the Cesium ion token (never hard-code it; it reads env `CESIUM_ION_TOKEN`, `cesium-token.txt` next to `serve.py`, or `~/Contrail-src/cesium-token.txt`) and has a `/perf` endpoint that appends one JSON line per second to `~/Library/Logs/Contrail/perf.log` (fps, ms, p95, draws, tris, texMB, per-section ms, tiles, governor level, qEff).
- `mac-app/` holds `main.swift`, `Info.plist`, `build.sh` and the icon. On the Mac the source lives at `~/Contrail-src` (`web/` plus `build.sh`).
- `tools/` holds the Blender airport kit (`airports/aptkit.py` for headless Blender, `fetch.py` for OSM/Overpass layouts, `build_all.sh`), the tree and raster tools, and the PBR bake scripts.
- `models/` holds the aircraft GLBs. Ground-crew and the 757 cockpit are under `assets/` so the existing loader paths still map.

## Models (reduced for this package)
Every aircraft type is included; no type was dropped. What was reduced:

- `models/aircraft/` — 30 types, **lod1 only** (`{type}_lod1.glb`). `lod0` (highest detail) and `lod2` (far impostor) were dropped. Types: `a319`, `a320`, `a321`, `a333`, `a346`, `a359`, `a388`, `at75`, `b38m`, `b738`, `b739`, `b744`, `b748`, `b74s`, `b752`, `b763`, `b77w`, `b788`, `b789`, `bcs3`, `c172`, `c25b`, `crj7`, `crj9`, `e170`, `e175`, `e190`, `e195`, `glf5`, `md11`. The in-app loader asks for `_lod0.glb`; if you need to load these as-is, point it at `_lod1.glb`. `models.txt` and `*_meta.json` describe the bake.
- `assets/gse/{slug}/lod1.glb` or `model.glb` — all 29 ground-support and crew types, one LOD each (tevy vehicles use lod1; the rest ship as `model.glb`). Their lod0/lod2 files were dropped.
- `assets/cockpit-757/` — the default 757 cockpit only. The 787 cockpit was omitted from this small package.
- CGTrader source files (737 MAX 8 FBX and Korean Air 747SP OBJ) were omitted because the baked fleet already covers those types (`b38m` is the 737 MAX 8; `b744`, `b748` and `b74s` cover the 747 family).

### Compression in this package
The app's `GLTFLoader` has both a meshopt decoder and a `KTX2Loader`. For this upload, models were recompressed more tightly than the full set:

- aircraft textures resized to at most 1024 px, GSE and the 757 cockpit to at most 512 px
- all textures encoded as KTX2 ETC1S (with mipmaps)
- geometry welded, quantized more aggressively (12-bit positions, 8-bit normals, 10-bit UVs) and meshopt-compressed at level `high` (`EXT_meshopt_compression` + `KHR_mesh_quantization` + `KHR_texture_basisu`)

Ask the owner for the full-quality set if you need lod0, 2048 px textures, the 787 cockpit, or the original CGTrader sources.

## Cesium token
`cesium-token.txt` in the package root holds the Cesium ion access token. It must never be committed or published (a `.gitignore` entry is already here). Do not paste it into chat, tickets or a public repo. `serve.py` reads it from this file, from `CESIUM_ION_TOKEN`, or from `~/Contrail-src/cesium-token.txt`.

## Owner's requirements
- Real live traffic only. Tracking data must match the screen (correct origin and destination, landing phase only near the real destination).
- Native resolution, 1:1 scale, steady 60 fps on the M1 Pro.
- Google 3D tiles are used only for buildings and roads. Her own models are used for everything else. Airports are built in Blender.
- Every aircraft uses downloaded free models (CGTrader, Sketchfab and so on), not procedural or self-built ones, with high-quality PBR: shiny metal landing gear, glossy clearcoat paint and real glass. Keep every downloaded model.
- The 757 cockpit is the default view. Clouds must never appear inside the cockpit.
- Realistic grass on all ground that isn't road, sidewalk, building, runway, taxiway or aircraft, visible from 500 ft, never covering planes.
- Ground and sea level must match aircraft altitude at landing, with no jumps, no gray unrendered squares and no see-through ground.
- Large, easy-to-read text.
- Night mode: dark sky after local sunset with city and airport lights.
- Privacy: never push this to GitHub or any public host. Never commit the token. Don't cache or export Google tiles offline.

## Known open issues (as of Nov 17 2026)
1. Clouds render through the cockpit interior.
2. The 3D airport kit (terminals, gates, jet bridges, lights, crew) doesn't visibly appear for the owner. Since d17, kit pavement is hidden over tiles and objects are draped on the tile surface, so check draping height, layer loading (OVR/FINE/FULL), the quality governor and the dynamic near plane.
3. Plane models and landing gear look poor. Replace them as described above.
4. Performance is still below 60 fps on her Mac. Use perf.log to find the slow section before changing anything.

## Build and install
`npm install`, then `node build.mjs`, then copy the resulting `index.html` (and assets) into `~/Contrail-src/web` and run `./build.sh` on the Mac to rebuild `/Applications/Contrail.app`.
