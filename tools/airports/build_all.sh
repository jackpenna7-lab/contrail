#!/bin/bash
# Contrail airport kit: build every airport that has an OSM extract.   ./build_all.sh [ICAO ...]
#   1) python3 fetch.py ICAO      (Overpass → osm/ICAO.json; add the airport's lat/lon/radius to AP in fetch.py first)
#   2) Blender aptkit.py           (scene_raw.glb + layout.json + lights.bin)
#   3) post.mjs                    (weld + quantize + meshopt → scene.glb)
#   4) index.json                  (what the runtime loads at start: ref, radius, hull, footprints per airport)
set -e
B=${BLENDER:-/workspace/tools/blender/blender-5.2.4-linux-x64/blender}; OSM=${OSM:-/workspace/airports/osm}; OUT=${OUT:-/workspace/bake/ap}; H=$(cd "$(dirname "$0")" && pwd)
LIST=${@:-$(ls $OSM | sed 's/.json//')}
for I in $LIST; do
  timeout 900 $B -b --python $H/aptkit.py -- $I $OSM/$I.json $OUT 2>&1 | grep -E "AIRPORT|Traceback|Error" || true
  KEEPATTR=1 node $H/../bake/post.mjs $OUT/$I/scene_raw.glb $OUT/$I/scene.glb 1024 2>/dev/null | tail -1; rm -f $OUT/$I/scene_raw.glb
done
python3 - "$OUT" <<'PY'
import json, os, sys, math
out = sys.argv[1]; idx = []
for i in sorted(os.listdir(out)):
    f = os.path.join(out, i, 'layout.json')
    if not os.path.exists(f): continue
    L = json.load(open(f)); b = L['bounds']
    idx.append({'icao': i, 'ref': L['ref'], 'r': round(max(abs(x) for x in b)) + 500, 'hull': L['hull'], 'foot': L['foot'], 'n': L['n']})
json.dump({'airports': idx}, open(os.path.join(out, 'index.json'), 'w'), separators=(',', ':')); print('index', [a['icao'] for a in idx])
PY
