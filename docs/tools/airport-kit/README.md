# Contrail airport kit (d15)

Builds an airport overlay scene from OpenStreetMap (ODbL) in Blender, for any airport.

## Needs
- Blender 4.2+ (built with 5.2.4 LTS), headless is fine: `BLENDER=/Applications/Blender.app/Contents/MacOS/Blender`
- Node 18+ with `npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer` (for post.mjs)
- Python 3 (fetch.py, index step)

## Steps
1. Add the airport to `AP` in `fetch.py`: `'EGLL': (51.4700, -0.4543, 4500)` (lat, lon, radius in metres).
2. `mkdir -p osm && python3 fetch.py EGLL` → `osm/EGLL.json` (Overpass, public endpoints, no account; d17: aeroways and buildings are two
   smaller queries, retried across several public servers, because big hubs time out as one query).
3. `./build_all.sh EGLL` (or no arguments for every file in `osm/`) → `out/EGLL/{scene.glb,layout.json,lights.bin}` and `out/index.json`.
4. Copy `out/EGLL/` into `airports/EGLL/` and replace `airports/index.json` with `out/index.json`
   (it lists every airport built in `out/`, so keep the existing six in `out/` or merge the arrays).

## What the scene contains
`scene.glb` meshes are named `LAYER|material|cell` (1 km cells):
- `OVR` (always drawn, also over Google tiles): runway paint (piano keys, designators, centreline, aiming points, TDZ, edge stripes),
  jet bridges (rotunda, tunnel, cab, bellows, drive column), windsocks.
- `FINE` (drawn when close): taxi centrelines, hold-short markings, stand lead-in lines, stand numbers.
- `FULL` (only when tiles are off): asphalt, concrete, aprons, terminals/hangars, masts. Google's terminals and pavement are used when tiles are on.

`layout.json`: reference point, bounds, airside hull and building footprints (used to suppress duplicate OSM geometry), stands with
nose position/heading and the GSE parked at each one (`[model slug, x, z, yaw]`, slugs from `assets/gse`). d17 adds wheel chocks + cones
at every stand, a marshaller in front of remote stands, an ops pickup in the extra-vehicle mix and de-icing rigs at cold-climate hubs
(latitude > 38°). The layout is deterministic per ICAO.

`lights.bin`: per light `Int16 x, Int16 z` (0.5 m units, local ENU about `ref`), `Uint8 type`, `Uint8 phase`.
Types: 0 runway edge, 1/2 centreline white/red, 3 threshold green, 4 end red, 5 taxi centre green, 6 taxi edge blue,
7 stop bar, 8 runway-guard wig-wag, 9 approach, 10 sequenced flasher (runways ≥ 2400 m), 11 apron flood.
12 PAPI (d17: 4 units left of each runway end abeam the aiming point; `phase = unit (0 = inboard) | landing heading/360*64 << 2`;
the app shows each unit white above 3.5° − unit × 0.33° and red below, visible only from the approach side).
d17: runway edge, centreline and approach lights carry the runway axis in `phase` (`64 + heading/360*64`), so the app makes them
brighter along the runway (approach lights only toward the approach).

## Tuning
OSM quality varies; missing `holding_position` nodes mean no hold-short bars, missing `parking_position`/`gate` mean no GSE.
Heights are not baked: the app drapes the scene on the terrain (DEM, or Google tiles when on) at runtime.
