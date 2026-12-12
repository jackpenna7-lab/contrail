# Contrail assets: sources and licences (private personal build, never published)

## Procedural landmark stand-ins (built in code, view3d.js "landmarks")
19 landmarks are modelled by hand from public dimensions: Eiffel Tower, Louvre Pyramid, Burj Khalifa, Burj Al Arab,
30 St Mary Axe, The Shard, Elizabeth Tower, London Eye, St Peter's Basilica, Empire State, One WTC, Golden Gate Bridge,
CN Tower, Space Needle, Gateway Arch, Sydney Opera House, Petronas Towers, Taipei 101 and Marina Bay Sands.
They contain no third-party files. They are approximations, not survey models.

## Imported CGTrader models (assets/<slug>/lod*.glb)
These are produced by tools/assets/import-assets.mjs from files Heidi downloads into /workspace/assets-src/cgtrader/<slug>/.
Each item keeps the licence of its CGTrader page (URL recorded in index.json -> "url"); the "Royalty Free" and "Editorial"
licences allow private use. Check the page before any redistribution. Nothing here is uploaded anywhere.

## Other
- Ground PBR: see ../textures/LICENSES.md (ambientCG, CC0).
- Trees: see ../models/trees/LICENSES.md (Poly Haven, CC0).

## cockpit-757/
This work is based on "Boeing 757-200 Icelandair Cockpit" (https://sketchfab.com/3d-models/boeing-757-200-icelandair-cockpit-1cb8f8109cb145849282ad703a652859) by VTX (https://sketchfab.com/VTX_car), licensed under CC-BY-NC-SA-4.0 (http://creativecommons.org/licenses/by-nc-sa/4.0/). Modified: textures recompressed to KTX2/ETC1S, geometry meshopt-compressed, skin baked to static meshes, glass materials adjusted, screen atlas replaced at runtime by live displays. Non-commercial, private use; derivatives under the same licence.

## desert-dunes/
CGTrader free model "untitled plane" (14 m sand dune patch, file untitled-plane-14m.fbx), decimated to 17k tris + meshopt; used under CGTrader's Royalty Free licence for private, personal use. (Its normal map was not included in the download.)

## Real landmarks and city districts (round d11)
Imported from CGTrader downloads with tools/assets/import-assets.mjs (WebP textures, meshopt; untextured city meshes are
position-welded and decimated). Each keeps its CGTrader page licence (URL in index.json); private personal use only.
- 30-st-mary-axe-gherkin-london, eiffel-tower-413ae06a..., burj-khalifa-model: replace the
  procedural Gherkin, Eiffel Tower and Burj Khalifa at their real positions (scaled to real height).
- vatican-city-3d-model: photogrammetry tile (Google 3D Tiles capture, per its page), native metres, north-up; calibrated to
  OSM footprints and placed 1:1, replacing St Peter's. Google map-data attribution applies to that capture.
- london-d5870a46... and new-york-city-08ac2075... (Midtown): blender-osm (Blosm) scenes built from OpenStreetMap
  (© OpenStreetMap contributors, ODbL). Georeferenced from the scene's own lat/lon origin, 1:1 metres; buildings only.
- lower-manhattan-city-of-new-york: Web-Mercator export (horizontal scale cos(lat) = 0.7585), anchored on One WTC and
  checked against OSM footprints; buildings only (its untextured ground sheet is dropped).

## Round d12: every downloaded model in use (Heidi: keep them all)
- louvre-museum-pyramid-...: pyramid only (oversized slab and label removed), real position, 35 m base.
- herons-quays-canary-wharf-london (native metres, OSM-correlated position), skyline-miami-day-and-night-textures (generic
  blocks over downtown Miami): OSM buildings under each footprint are suppressed; London's far skyline is cut out around Heron Quays.
- paris-3-building-pack: three instances (Rue de Rivoli, Bd Haussmann, Bd de Sebastopol), ~20 m Haussmann height, OSM suppressed.
- concept-design-for-dubai-creek-harbour: UNBUILT concept masterplan shown at the real Creek Harbour site (~1.1 km).
- blender-3d-dubai-hotel-building-good-quality: generic hotel, not a real building; Jumeirah Beach Road (Jumeirah 1). Labelled in About.
- sanfrancisco-city-skyline: rotated 90 deg, scaled from Salesforce/Transamerica/555 California, baked terrain stripped at load.
- new-york-city-ee0c2159... (model A): Financial District detail, FFT-calibrated to OSM; shown only near the ground where live
  OSM is loaded (Lower Manhattan skyline takes over beyond).
- sanfransisco-alley (unpacked with RARLAB unrar on the box): building row on Maiden Lane, SF.
- thiruvannamalai-hill-3d: repaired (a stray cube 8,800 km away broke the bounds); Web-Mercator relief anchored on Arunachala's summit.
- cloud-3d-vdb-and-model-guide, clouds-3d-model-blender, procedural-cloud: extra 3D cloud shapes (decimated to ~0.9k / 2.3k tris;
  procedural-cloud's FBX is only its volume box, so its bounds drive a displaced blob), 3 instanced draws.
The 787 cockpit stays unused: the 757 is the cockpit for every plane.

## Round d13: Google Photorealistic 3D Tiles (Cesium ion)
- Streamed at runtime (nothing stored in the app): Google Photorealistic 3D Tiles, Cesium ion asset 2275207, under the Google Maps
  Platform / Cesium ion terms. The 3D view shows the Google logo, the per-tile data-provider copyright string and the Cesium ion
  credit whenever tiles are on screen. The Cesium ion token is read by serve.py from $CESIUM_ION_TOKEN or
  ~/Contrail-src/cesium-token.txt (or ~/Library/Application Support/Contrail/cesium-token.txt) and never sent to the page.
- vendor/3d-tiles.mjs: 3DTilesRendererJS 0.5.4 (NASA-AMMOS), Apache-2.0, bundled ESM (three.js external). License: vendor/3d-tiles-renderer-LICENSE.txt

## Round d14
- gse/*: 29 CC0 1.0 ground-crew and GSE models (tevy.dev, 3DAssets.dev, Quaternius via Poly Pizza). Each folder carries its LICENSE.txt with source URL and author. Used unmodified (tevy LOD0-2 as published).
- untitled-plane-14m/lod0-2.glb: CGTrader download (_unassigned/untitled-plane-14m.fbx), FBX2glTF + gltf-transform/meshoptimizer LODs.
- ../models/aircraft/b38m_lod0-2.glb: CGTrader "Boeing 737 MAX 8" (FBX), baked in Blender 5.2.4 LTS (gear removed; Contrail animates its own), KTX2 + meshopt.
- ../models/aircraft/b74s_lod0-2.glb: CGTrader "Korean Air Boeing 747SP" — EDITORIAL licence: private, non-commercial use only. Baked the same way; Korean Air paint kept for KAL flights.
- ../models/trees/*_lod2.glb: far LOD of the Poly Haven CC0 trees (meshoptimizer simplify of LOD1).

## Round d15
- airports/K{ATL,JAX,JFK,LAX,ORD,SFO}: generated in Blender from OpenStreetMap data, © OpenStreetMap contributors, ODbL 1.0
  (https://www.openstreetmap.org/copyright). Credit shown in the 3D view's About / credits. Kit: tools/airport-kit.
- cockpit-787/cockpit.glb: CGTrader "Boeing 787 Dreamliner cockpit" (.blend, personal use), converted in Blender 5.2.4 LTS:
  hidden/out-of-range parts removed, missing textures replaced by flat colours, display panes re-UV'd for Contrail's live
  PFD/ND/EICAS canvases. Optional variant only (Settings → Cockpit view); the 757 stays the default for every plane.
- cloud-card/clouds.ktx2: 4 views of CGTrader "cloud-alpha-maskesd" (.blend) rendered in Cycles with alpha, packed into a KTX2 atlas,
  used as billboard cloud cards next to the 3D cloud models.
- Landmarks/districts (Vatican, Paris pack, London districts, NYC, SF, Dubai, etc.): re-baked in Blender (material atlas → KTX2,
  collapse decimation for LOD1/LOD2). Same sources and licences as listed above; originals kept in the backups.

## Round d17
- airports/K{DFW,DEN,LAS,MCO,SEA,MIA,CLT,PHX,EWR,IAH,BOS,MSP,DTW,MDW} (those whose OSM download succeeded) and rebuilt
  K{ATL,JAX,JFK,LAX,ORD,SFO}: generated in Blender from OpenStreetMap data, © OpenStreetMap contributors, ODbL 1.0. Kit: tools/airport-kit.
- Parked apron equipment now also uses the CC0 3DAssets.dev wheel-chock/cone set, ground-crew marshaller, ops pickup and de-icing rig
  (same files and licences as d14's assets/gse).

## Aircraft models (d19): FlightGear aircraft, GPL-2.0 or later
../models/aircraft/<key>_lod0-2.glb (except b38m/b74s) and ../models/aircraft/liv/*.ktx2 are converted from the FlightGear
aircraft in the FGMEMBERS GitHub mirrors (https://github.com/FGMEMBERS/<repo>), GPL-2.0-or-later, (c) their FlightGear authors.
Contrail's converter (tools/planes/fgbake.py, Blender 5.2.4 headless) reads each model XML + AC3D files, drops cockpit,
interior, lights and ground-service props, keeps the real landing gear, assigns PBR materials (chrome gear metalness 1 /
roughness 0.24, clearcoat paint, glass), exports 3 LODs; tools/bake/post.mjs adds KTX2 + meshopt. Liveries are the
FlightGear livery textures. Source: the GPL source is the FGMEMBERS repos listed below (unchanged, public).
a319/a320/a321: A320-family | b738: 737-800 | b739: 737-900ER | b744: 747-400 | b748: 747-8i | b752: 757-200 |
b763: 767-300 | b77w: 777-300 | b788: 787-8 | b789: 787-9 | a333: A330-300 | a346: A340-600 | a359: A350XWB | a388: A380 |
md11: MD-11 | at75: ATR-72-500 | crj7/crj9: CRJ700-family | bcs3: CSeries | e170/e175/e190/e195: E-jet-family |
c25b: Citation-Bravo | glf5: GulfstreamG550 | c172: c172p.
b38m (CGTrader 737 MAX 8) wears the FlightGear 737-800 gear (GPL) at runtime. Helicopters: Flightradar24/fr24-3d-models (GPL-2.0).
amvlab models and Contrail's procedural paint, gear and impostor are no longer used.
