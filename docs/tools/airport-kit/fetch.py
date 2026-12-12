import json, sys, time, urllib.request, urllib.parse
# OSM aeroway layout per airport (Overpass). Real layout, 1:1. Stored in osm/<ICAO>.json
# d17: two smaller queries (aeroways, then buildings) merged, so the public Overpass servers don't time out on big hubs.
AP = {'KORD': (41.9786, -87.9048, 4500), 'KJAX': (30.4941, -81.6879, 3500), 'KSFO': (37.6188, -122.3750, 3800),
      'KATL': (33.6407, -84.4277, 4200), 'KLAX': (33.9416, -118.4085, 3800), 'KJFK': (40.6413, -73.7781, 4000),
      'KDFW': (32.8998, -97.0403, 6000), 'KDEN': (39.8561, -104.6737, 6500), 'KLAS': (36.0840, -115.1537, 3500), 'KMCO': (28.4312, -81.3081, 5000),
      'KSEA': (47.4502, -122.3088, 3500), 'KMIA': (25.7959, -80.2870, 3500), 'KCLT': (35.2140, -80.9431, 4000), 'KPHX': (33.4342, -112.0116, 3500),
      'KEWR': (40.6895, -74.1745, 3500), 'KIAH': (29.9902, -95.3368, 5000), 'KBOS': (42.3656, -71.0096, 3500), 'KMSP': (44.8848, -93.2223, 4000),
      'KDTW': (42.2162, -83.3554, 4500), 'KMDW': (41.7868, -87.7522, 2000)}
EPS = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
def run(q):
    for ep in EPS:
        for attempt in range(2):
            try:
                d = urllib.request.urlopen(urllib.request.Request(ep, data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': 'Contrail-private/1.0'}), timeout=200).read()
                return json.loads(d), ep
            except Exception as e: print('  fail', ep, e, flush=True); time.sleep(10)
    return None, None
for icao in (sys.argv[1:] or AP):
    lat, lon, r = AP[icao]
    qa = f"""[out:json][timeout:180];(
      way(around:{r},{lat},{lon})[aeroway~"runway|taxiway|apron|terminal|gate|parking_position|jet_bridge|hangar|holding_position|stopway|taxilane|blast_pad|helipad|navigationaid|windsock|control_tower|tower"];
      node(around:{r},{lat},{lon})[aeroway~"gate|parking_position|holding_position|navigationaid|windsock|control_tower"];
      relation(around:{r},{lat},{lon})[aeroway~"terminal|apron"];
    );out body;>;out skel qt;"""
    qb = f"""[out:json][timeout:180];(
      way(around:{r},{lat},{lon})[building][building~"terminal|transportation|hangar|control_tower|yes|commercial|industrial|service|office"];
    );out body;>;out skel qt;"""
    ja, ea = run(qa)
    if not ja: print(icao, 'FAILED aeroways', flush=True); continue
    jb, eb = run(qb)
    if not jb: print(icao, 'FAILED buildings', flush=True); continue
    seen = set(); el = []
    for e in ja['elements'] + jb['elements']:
        k = (e['type'], e['id'])
        if k in seen and 'tags' not in e: continue
        if k in seen: el = [x for x in el if (x['type'], x['id']) != k]
        seen.add(k); el.append(e)
    j = {'elements': el, 'ref': [lat, lon]}; open(f'osm/{icao}.json', 'w').write(json.dumps(j)); print(icao, len(el), ea, flush=True); time.sleep(5)
