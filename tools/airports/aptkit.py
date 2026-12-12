# Contrail airport kit — Blender 5.2 LTS, headless.  Builds one airport scene from an OSM aeroway extract.
#   blender -b --python aptkit.py -- <ICAO> <osm.json> <outdir>
# Output (outdir/<ICAO>/): scene.glb  — named chunk meshes  LAYER|material|cellX_cellY
#                                         OVR  = always (over Google tiles too): runway/taxiway/stand markings, jet bridges, windsocks
#                                         FINE = OVR detail only drawn near the camera (taxi centrelines, stand lines, hold bars, text)
#                                         FULL = tiles-off only: pavement (runways, taxiways, aprons), terminals/hangars/tower, apron masts
#                          layout.json — ref, bounds, hull, building footprints, stands (+ parked GSE placements), counts
#                          lights.bin  — Int16 x, Int16 z (0.5 m units, runtime frame: x east, z south), Uint8 type, Uint8 phase
# All geometry is 1:1 metres in a local east/north frame about the reference point; the runtime drapes it on the ground.
import bpy, bmesh, sys, json, math, os, struct, random, zlib
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
a = sys.argv[sys.argv.index('--') + 1:]; ICAO, SRC, OUT = a[0], a[1], os.path.join(a[2], a[0]); os.makedirs(OUT, exist_ok=True)
J = json.load(open(SRC)); lat0, lon0 = J['ref']; R = 6378137.0; D2R = math.pi / 180; CL = math.cos(lat0 * D2R)
N = {}; W = {}; RL = []
for e in J['elements']:
    if e['type'] == 'node': N[e['id']] = (e['lon'], e['lat'], e.get('tags') or (N[e['id']][2] if e['id'] in N else None))  # '>; out skel' repeats nodes without tags
for e in J['elements']:
    if e['type'] == 'way':
        if e['id'] in W and W[e['id']].get('tags') and not e.get('tags'): continue
        W[e['id']] = e
    elif e['type'] == 'relation': RL.append(e)
def P(nid): lo, la, _ = N[nid]; return Vector(((lo - lon0) * D2R * R * CL, (la - lat0) * D2R * R))
def pts(w): return [P(n) for n in w['nodes'] if n in N]
def tg(e): return e.get('tags', {})
def num(s, d):
    try: return float(str(s).replace('m', '').replace(',', '.').split(';')[0].strip())
    except Exception: return d
random.seed(zlib.crc32(ICAO.encode()))  # d17: deterministic (str hash() is salted per process)
# ---------------------------------------------------------------- buckets
B = {}
CELL = 1000.0
def bucket(layer, mat, c):
    k = (layer, mat, int(math.floor(c.x / CELL)), int(math.floor(c.y / CELL)))
    b = B.get(k)
    if b is None: b = B[k] = {'v': [], 'f': [], 'col': [], 'aw': [], 'ab': []}
    return b
def quad(b, p0, p1, p2, p3, z0=0.0, z1=None, z2=None, z3=None):
    z1 = z0 if z1 is None else z1; z2 = z0 if z2 is None else z2; z3 = z0 if z3 is None else z3
    i = len(b['v']); b['v'] += [(p0.x, p0.y, z0), (p1.x, p1.y, z1), (p2.x, p2.y, z2), (p3.x, p3.y, z3)]; b['f'].append((i, i + 1, i + 2, i + 3)); return i
def rect(layer, mat, c, d, L, Wd, z=0.0):
    n = Vector((-d.y, d.x)); b = bucket(layer, mat, c); h = d * (L / 2); w = n * (Wd / 2)
    quad(b, c - h - w, c + h - w, c + h + w, c - h + w, z)
def strip(layer, mat, P_, Wd, z=0.0, dash=None, cellsplit=400.0):
    """polyline ribbon; dash=(on, off) paints dashes; long runs are cut so each chunk cell gets its own piece"""
    s = 0.0
    for k in range(len(P_) - 1):
        a_, b_ = P_[k], P_[k + 1]; L = (b_ - a_).length
        if L < 0.05: continue
        d = (b_ - a_) / L; t = 0.0
        while t < L - 1e-3:
            if dash:
                per = dash[0] + dash[1]; ph = (s + t) % per
                if ph >= dash[0]: t += per - ph; continue
                t1 = min(L, t + dash[0] - ph)
            else: t1 = min(L, t + cellsplit)
            rect(layer, mat, a_ + d * ((t + t1) / 2), d, (t1 - t) + (0 if dash else Wd * 0.5), Wd, z); t = t1
        s += L
def disc(layer, mat, c, r, z=0.0, n=10):
    b = bucket(layer, mat, c); i = len(b['v']); b['v'].append((c.x, c.y, z))
    for k in range(n): a_ = 2 * math.pi * k / n; b['v'].append((c.x + r * math.cos(a_), c.y + r * math.sin(a_), z))
    for k in range(n): b['f'].append((i, i + 1 + k, i + 1 + (k + 1) % n))
def box(layer, mat, c, d, L, Wd, z0, z1, col=None):
    """oriented box (no bottom). d = unit length direction in plan"""
    n = Vector((-d.y, d.x)); h = d * (L / 2); w = n * (Wd / 2); b = bucket(layer, mat, c)
    q = [c - h - w, c + h - w, c + h + w, c - h + w]
    for k in range(4): quad(b, q[k], q[(k + 1) % 4], q[(k + 1) % 4], q[k], z0, z0, z1, z1)
    quad(b, q[0], q[1], q[2], q[3], z1)
def cyl(layer, mat, c, r, z0, z1, n=8):
    b = bucket(layer, mat, c)
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        p0 = c + Vector((math.cos(a0), math.sin(a0))) * r; p1 = c + Vector((math.cos(a1), math.sin(a1))) * r
        quad(b, p0, p1, p1, p0, z0, z0, z1, z1)
    i = len(b['v']); b['v'].append((c.x, c.y, z1))
    for k in range(n): a0 = 2 * math.pi * k / n; b['v'].append((c.x + r * math.cos(a0), c.y + r * math.sin(a0), z1))
    for k in range(n): b['f'].append((i, i + 1 + k, i + 1 + (k + 1) % n))
# ---------------------------------------------------------------- glyphs (runway designators, stand numbers)
GL = {}
def glyph(ch):
    if ch in GL: return GL[ch]
    cu = bpy.data.curves.new('g', 'FONT'); cu.body = ch; cu.size = 1.0; cu.fill_mode = 'BOTH' if hasattr(cu, 'fill_mode') else None
    ob = bpy.data.objects.new('g', cu); bpy.context.scene.collection.objects.link(ob); dg = bpy.context.evaluated_depsgraph_get()
    me = ob.evaluated_get(dg).to_mesh(); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces[:])
    vs = [v.co.copy() for v in bm.verts]; fs = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free(); ob.evaluated_get(dg).to_mesh_clear()
    bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
    if not vs: GL[ch] = ([], [], 0.0, 0.0, 0.5); return GL[ch]
    x0 = min(v.x for v in vs); x1 = max(v.x for v in vs); y0 = min(v.y for v in vs); y1 = max(v.y for v in vs)
    GL[ch] = (vs, fs, x0, x1, y1 - y0); return GL[ch]
CAP = None
def text(layer, mat, s, c, up, height, z=0.0, wfac=1.0):
    """paint string s centred at c, reading with 'up' pointing away from the reader; height = cap height in metres"""
    global CAP
    if CAP is None: CAP = glyph('H')[4] or 0.7
    k = height / CAP; rt = Vector((up.y, -up.x)); gl = [glyph(ch) for ch in s]
    adv = [((g[3] - g[2]) if g[0] else 0.35) * k * wfac + height * 0.18 for g in gl]; tot = sum(adv) - height * 0.18; x = -tot / 2
    b = bucket(layer, mat, c)
    for g, ad in zip(gl, adv):
        if g[0]:
            i = len(b['v'])
            for v in g[0]: q = c + rt * (x + (v.x - g[2]) * k * wfac) + up * ((v.y) * k - height / 2); b['v'].append((q.x, q.y, z))
            b['f'] += [tuple(i + j for j in f) for f in g[1]]
        x += ad
# ---------------------------------------------------------------- lights
LT = []
def light(p, t, ph=0): LT.append((p.x, p.y, t, ph))
# ---------------------------------------------------------------- runways
RW = []
for w in W.values():
    t = tg(w)
    if t.get('aeroway') != 'runway': continue
    p = pts(w)
    if len(p) < 2 or (w['nodes'][0] == w['nodes'][-1]): continue
    A, Bp = p[0], p[-1]; L = (Bp - A).length
    if L < 300: continue
    d = (Bp - A) / L; Wd = num(t.get('width'), 45.0); Wd = 45.0 if Wd < 15 or Wd > 100 else Wd
    RW.append({'A': A, 'B': Bp, 'd': d, 'L': L, 'W': Wd, 'ref': t.get('ref', ''), 'surf': t.get('surface', 'asphalt')})
def in_rwy(q, m=0.0):
    for r in RW:
        v = q - r['A']; s = v.dot(r['d']); l = abs(v.x * -r['d'].y + v.y * r['d'].x)
        if -m <= s <= r['L'] + m and l <= r['W'] / 2 + m: return True
    return False
def rwy_dist(q):
    best = 1e9
    for r in RW:
        v = q - r['A']; s = max(0, min(r['L'], v.dot(r['d']))); best = min(best, (r['A'] + r['d'] * s - q).length)
    return best
def hdg(d): return (math.degrees(math.atan2(d.x, d.y)) + 360) % 360
def adiff(a_, b_): return abs((a_ - b_ + 180) % 360 - 180)
for r in RW:
    A, Bp, d, L, Wd = r['A'], r['B'], r['d'], r['L'], r['W']; n = Vector((-d.y, d.x)); c = (A + Bp) / 2
    # FULL: pavement + shoulders
    strip('FULL', 'asphalt', [A - d * 30, Bp + d * 30], Wd + 15, 0.0, cellsplit=500)
    parts = [x.strip() for x in r['ref'].split('/') if x.strip()]
    def des(h):
        if not parts: return ''
        sc = []
        for x in parts:
            dg_ = ''.join(ch for ch in x if ch.isdigit()); sc.append((adiff(int(dg_) * 10 if dg_ else 0, h) if dg_ else 999, x))
        return min(sc)[1]
    ends = [(A, d, des(hdg(d))), (Bp, -d, des(hdg(-d)))]
    sw = 0.9 if Wd >= 30 else 0.45
    # side stripes + centreline
    for sgn in (-1, 1): strip('OVR', 'paint_w', [A + n * sgn * (Wd / 2 - 1.0), Bp + n * sgn * (Wd / 2 - 1.0)], sw, cellsplit=400)
    s0 = 6 + 30 + 12 + 18 + 6 + 18 + 12
    if L > 2 * s0 + 60: strip('OVR', 'paint_w', [A + d * s0, Bp - d * s0], sw, dash=(30, 20))
    for T, u, ds in ends:
        nn = Vector((-u.y, u.x))
        nk = 8 if Wd >= 60 else 6 if Wd >= 45 else 4 if Wd >= 30 else 3 if Wd >= 23 else 2
        for sg in (-1, 1):
            for k in range(nk): rect('OVR', 'paint_w', T + u * 21 + nn * sg * (1.8 + 0.9 + k * 3.6), u, 30, 1.8)
        if ds:
            num_ = ''.join(ch for ch in ds if ch.isdigit()); let = ''.join(ch for ch in ds if ch.isalpha())[:1]
            num_ = num_.zfill(2) if num_ else ''
            if let: text('OVR', 'paint_w', let, T + u * (6 + 30 + 12 + 9), u, 18, wfac=0.55)
            if num_: text('OVR', 'paint_w', num_, T + u * (6 + 30 + 12 + (24 if let else 0) + 9), u, 18, wfac=0.55)
        ap = 400 if L >= 2400 else 300 if L >= 1500 else 250; apL = 60 if L >= 2400 else 45; apW = 9 if Wd >= 45 else 6; inner = 9 if Wd >= 45 else 6
        if L > 1200:
            for sg in (-1, 1): rect('OVR', 'paint_w', T + u * (ap + apL / 2) + nn * sg * (inner + apW / 2), u, apL, apW)
        if L >= 2400:
            for s_, cnt in ((150, 3), (300, 3), (550, 2), (700, 2), (850, 1), (1000, 1)):
                for sg in (-1, 1):
                    for k in range(cnt): rect('OVR', 'paint_w', T + u * (s_ + 11.25) + nn * sg * (inner + 0.9 + k * 3.3), u, 22.5, 1.8)
        # lights: threshold green / end red rows, approach system on long runways (sequenced flashers)
        for k in range(int(Wd / 3) + 1): q = T + nn * (-Wd / 2 + k * 3.0); light(q + u * 1.0, 3); light(q - u * 1.0, 4)
        hq = int(round(hdg(u) / 360 * 64)) % 64
        # d17 PAPI: 4 boxes left of the runway abeam the aiming point; phase = unit (0 = inboard) | landing heading << 2
        if L > 1200:
            for k in range(4): light(T + u * (ap + apL / 2) + nn * (Wd / 2 + 15 + k * 9), 12, k | (hq << 2))
        if L >= 2400:
            for k in range(1, 31):
                q = T - u * (k * 30)
                for j in range(-2, 3): light(q + nn * (j * 1.0), 9, 64 + hq)
                if k == 10:
                    for j in range(-7, 8): light(q + nn * (j * 1.5), 9, 64 + hq)
                if k >= 10: light(q - u * 2.0, 10, 30 - k)
    hr = 64 + int(round(hdg(d) / 360 * 64)) % 64  # runway axis on bidirectional edge/centreline lights (d17: brighter along the axis)
    for s_ in range(0, int(L) + 1, 60):
        for sg in (-1, 1): light(A + d * s_ + n * sg * (Wd / 2 + 1.5), 0, hr)
    if Wd >= 45:
        for k in range(int(L / 15) + 1):
            s_ = k * 15; rem = min(s_, L - s_); t_ = 2 if rem < 300 else (2 if (rem < 900 and k % 2) else 1); light(A + d * s_, t_, hr)
# ---------------------------------------------------------------- taxiways
NODE_WAYS = {}
TW = []
for w in W.values():
    t = tg(w); aw = t.get('aeroway')
    if aw not in ('taxiway', 'taxilane'): continue
    p = pts(w)
    if len(p) < 2: continue
    Wd = num(t.get('width'), 23.0 if aw == 'taxiway' else 15.0); Wd = min(max(Wd, 8), 60)
    TW.append((w, p, Wd, aw))
    for i_, nid in enumerate(w['nodes']): NODE_WAYS.setdefault(nid, []).append((w, i_))
for w, p, Wd, aw in TW:
    strip('FULL', 'concrete', p, Wd, 0.0, cellsplit=300)
    for q in p[1:-1]: disc('FULL', 'concrete', q, Wd / 2, 0.0)
    # centreline paint & lights, clipped off runway surfaces
    run = []; acc = 0.0; nextG = 15.0; nextB = 30.0
    def flush():
        if len(run) >= 2: strip('FINE', 'paint_y', run, 0.3)
    for k in range(len(p) - 1):
        a_, b_ = p[k], p[k + 1]; L = (b_ - a_).length
        if L < 0.05: continue
        d = (b_ - a_) / L; nseg = max(1, int(L / 8)); nn = Vector((-d.y, d.x))
        for j in range(nseg):
            q0 = a_ + d * (L * j / nseg); q1 = a_ + d * (L * (j + 1) / nseg); mid = (q0 + q1) / 2
            if in_rwy(mid, 1.0): flush(); run = []; continue
            if not run: run = [q0]
            run.append(q1)
        while nextG <= acc + L:
            q = a_ + d * (nextG - acc)
            if not in_rwy(q, 2): light(q, 5)
            nextG += 30.0
        if aw == 'taxiway':
            while nextB <= acc + L:
                q = a_ + d * (nextB - acc)
                if not in_rwy(q, 8):
                    for sg in (-1, 1): light(q + nn * sg * (Wd / 2 + 1.0), 6)
                nextB += 60.0
        acc += L
    flush()
# ---------------------------------------------------------------- holding positions
nh = 0
for nid, (lo, la, t) in N.items():
    if not t or t.get('aeroway') != 'holding_position': continue
    ws = [x for x in NODE_WAYS.get(nid, []) if tg(x[0]).get('aeroway') == 'taxiway'] or NODE_WAYS.get(nid, [])
    c = P(nid)
    if ws:
        w, i_ = ws[0]; nd = w['nodes']; a_ = P(nd[max(0, i_ - 1)]); b_ = P(nd[min(len(nd) - 1, i_ + 1)]); Wd = num(tg(w).get('width'), 23.0)
    else:  # hold node drawn beside the way: snap to the nearest taxiway segment within 30 m
        best = None
        for w, p, Wd_, aw in TW:
            for k in range(len(p) - 1):
                a2, b2 = p[k], p[k + 1]; L = (b2 - a2).length
                if L < 0.5: continue
                s_ = max(0, min(L, (c - a2).dot((b2 - a2) / L))); dd = (a2 + (b2 - a2) / L * s_ - c).length
                if best is None or dd < best[0]: best = (dd, a2, b2, Wd_, a2 + (b2 - a2) / L * s_)
        if not best or best[0] > 30: continue
        _, a_, b_, Wd, c = best
    if (b_ - a_).length < 0.5: continue
    d = (b_ - a_).normalized(); Wd = min(max(Wd, 8), 60)
    rd = d if rwy_dist(c + d * 25) < rwy_dist(c - d * 25) else -d   # points toward the runway
    ht = t.get('holding_position:type', 'runway')
    if ht == 'ILS':
        for o in (0.0, 1.2): rect('FINE', 'paint_y', c + rd * o, rd, 0.3, Wd)
        nn = Vector((-rd.y, rd.x))
        for k in range(int(Wd / 1.5) + 1): rect('FINE', 'paint_y', c + rd * 0.6 + nn * (-Wd / 2 + k * 1.5), rd, 1.2, 0.3)
    else:
        nn = Vector((-rd.y, rd.x))
        for o in (0.0, 0.6): rect('FINE', 'paint_y', c + rd * o, rd, 0.3, Wd)
        for o in (1.2, 1.8):
            k = -Wd / 2 + 0.5
            while k < Wd / 2: rect('FINE', 'paint_y', c + rd * o + nn * k, rd, 0.3, 1.0); k += 2.0
        for k in range(int(Wd / 3) + 1): light(c - rd * 1.0 + nn * (-Wd / 2 + k * 3.0), 7)
        for sg in (-1, 1): light(c - rd * 1.5 + nn * sg * (Wd / 2 + 3), 8, 0 if sg < 0 else 1)
    nh += 1
# ---------------------------------------------------------------- aprons (FULL pavement) + flood masts
def ring_from_rel(rel, role):
    segs = [pts(W[m['ref']]) for m in rel.get('members', []) if m['type'] == 'way' and m.get('role', 'outer') == role and m['ref'] in W]
    rings = []
    segs = [s for s in segs if len(s) >= 2]
    while segs:
        cur = segs.pop(0)
        changed = True
        while changed and (cur[0] - cur[-1]).length > 0.5:
            changed = False
            for i_, s in enumerate(segs):
                if (s[0] - cur[-1]).length < 0.5: cur += s[1:]; segs.pop(i_); changed = True; break
                if (s[-1] - cur[-1]).length < 0.5: cur += s[::-1][1:]; segs.pop(i_); changed = True; break
        rings.append(cur)
    return rings
APRONS = []
for w in W.values():
    if tg(w).get('aeroway') == 'apron' and w['nodes'][0] == w['nodes'][-1]: APRONS.append(([pts(w)], []))
for rel in RL:
    if tg(rel).get('aeroway') == 'apron': APRONS.append((ring_from_rel(rel, 'outer'), ring_from_rel(rel, 'inner')))
nm = 0
for outers, inners in APRONS:
    for o in outers:
        if len(o) < 4: continue
        rings = [[Vector((q.x, q.y, 0)) for q in o[:-1]]] + [[Vector((q.x, q.y, 0)) for q in i_[:-1]] for i_ in inners if len(i_) >= 4]
        try: tris = tessellate_polygon(rings)
        except Exception: continue
        flat = [q for r_ in rings for q in r_]
        for tri in tris:
            p0, p1, p2 = (flat[i_] for i_ in tri); c = (p0 + p1 + p2) / 3; b = bucket('FULL', 'apron', Vector((c.x, c.y)))
            i0 = len(b['v']); b['v'] += [tuple(p0), tuple(p1), tuple(p2)]
            b['f'].append((i0, i0 + 1, i0 + 2) if ((p1 - p0).cross(p2 - p0)).z > 0 else (i0, i0 + 2, i0 + 1))
        # masts every ~140 m along the outline, 8 m inside
        sa = sum(o[k].x * o[k + 1].y - o[k + 1].x * o[k].y for k in range(len(o) - 1)); sg = 1 if sa > 0 else -1; acc = 70.0
        for k in range(len(o) - 1):
            a_, b_ = o[k], o[k + 1]; L = (b_ - a_).length
            if L < 1: continue
            d = (b_ - a_) / L; inn = Vector((-d.y, d.x)) * sg
            while acc < L:
                q = a_ + d * acc + inn * 8
                if not in_rwy(q, 60):
                    cyl('FULL', 'mast', q, 0.35, 0, 30, 6); box('FULL', 'mast', q, d, 3.2, 1.0, 29.0, 31.0)
                    for j in (-1, 0, 1): light(q + d * j * 1.0 + inn * 0.4, 11)
                    nm += 1
                acc += 140.0
            acc -= L
# ---------------------------------------------------------------- buildings near the airside (FULL)
SAMP = []
for w, p, Wd, aw in TW: SAMP += p
for o, _ in APRONS:
    for r_ in o: SAMP += r_[::3]
for r in RW: SAMP += [r['A'] + r['d'] * s for s in range(0, int(r['L']), 200)]
GRID = {}
for q in SAMP: GRID.setdefault((int(q.x // 300), int(q.y // 300)), []).append(q)
def near_air(c, m=320):
    gx, gy = int(c.x // 300), int(c.y // 300)
    for i_ in (-1, 0, 1):
        for j in (-1, 0, 1):
            for q in GRID.get((gx + i_, gy + j), []):
                if (q - c).length < m: return True
    return False
BLD = []
def add_building(rings, t, kind):
    o = rings[0]
    if len(o) < 4: return
    c = sum(o[:-1], Vector((0, 0))) / (len(o) - 1)
    if kind != 'terminal' and not near_air(c): return
    lv = num(t.get('building:levels'), 0)
    Hh = num(t.get('height'), 0) or (lv * 4.2 if lv else {'terminal': 20, 'hangar': 18, 'tower': 45}.get(kind, 9))
    Hh = min(max(Hh, 4), 120); seed = random.random()
    # shader params (Contrail facade shader): terminals -> glass curtain wall, hangars -> metal cladding
    col = {'terminal': (0.62, 0.66, 0.70), 'hangar': (0.70, 0.72, 0.74), 'tower': (0.75, 0.75, 0.73)}.get(kind, (0.68, 0.66, 0.62))
    HB = 46.0 if kind in ('terminal', 'tower') else Hh; sd = seed * 0.6 if kind in ('terminal', 'tower') else 0.62 + seed * 0.2 if kind == 'hangar' else seed
    b = bucket('FULL', 'bld', c); BLD.append([[(round(q.x, 1), round(-q.y, 1)) for q in o[:: max(1, len(o) // 24)]], Hh])
    for r_ in rings:
        sa = sum(r_[k].x * r_[k + 1].y - r_[k + 1].x * r_[k].y for k in range(len(r_) - 1)); acc = 0.0
        for k in range(len(r_) - 1):
            p0, p1 = r_[k], r_[k + 1]; L = (p1 - p0).length
            if L < 0.3: continue
            if (sa > 0) == (r_ is rings[0]): i_ = quad(b, p0, p1, p1, p0, 0, 0, Hh, Hh)
            else: i_ = quad(b, p1, p0, p0, p1, 0, 0, Hh, Hh)
            b['aw'] += [(acc, 0), (acc + L, 0), (acc + L, Hh), (acc, Hh)] if (sa > 0) == (r_ is rings[0]) else [(acc + L, 0), (acc, 0), (acc, Hh), (acc + L, Hh)]
            b['col'] += [col] * 4; b['ab'] += [(HB, sd, 2.0)] * 4; acc += L
    rr = [[Vector((q.x, q.y, Hh)) for q in r_[:-1]] for r_ in rings if len(r_) >= 4]
    try: tris = tessellate_polygon(rr)
    except Exception: tris = []
    flat = [q for r_ in rr for q in r_]; rc = (0.42, 0.43, 0.44)
    for tri in tris:
        p0, p1, p2 = (flat[i_] for i_ in tri); i0 = len(b['v']); b['v'] += [tuple(p0), tuple(p1), tuple(p2)]
        b['f'].append((i0, i0 + 1, i0 + 2) if ((p1 - p0).cross(p2 - p0)).z > 0 else (i0, i0 + 2, i0 + 1))
        b['aw'] += [(0, -1)] * 3; b['col'] += [rc] * 3; b['ab'] += [(HB, sd, 2.0)] * 3
seen = set()
for w in W.values():
    t = tg(w)
    if w['nodes'][0] != w['nodes'][-1]: continue
    aw = t.get('aeroway'); bd = t.get('building')
    kind = 'terminal' if aw == 'terminal' or bd == 'terminal' else 'hangar' if aw == 'hangar' or bd == 'hangar' else 'tower' if aw in ('tower', 'control_tower') or bd == 'control_tower' else ('other' if bd else None)
    if not kind: continue
    add_building([pts(w)], t, kind); seen.add(w['id'])
for rel in RL:
    t = tg(rel)
    if t.get('aeroway') == 'terminal' or t.get('building') == 'terminal':
        outs = ring_from_rel(rel, 'outer'); ins = ring_from_rel(rel, 'inner')
        for o in outs:
            if all(m['ref'] in seen for m in rel.get('members', []) if m['type'] == 'way'): continue
            add_building([o] + ins, t, 'terminal')
# ---------------------------------------------------------------- jet bridges
BLDV = [Vector(q) for f in BLD for q in [(x, -z) for x, z in f[0]]]
def near_bld(q):
    return min(((v - q).length for v in BLDV), default=1e9)
nb = 0; BRIDGE_ENDS = []
for w in W.values():
    if tg(w).get('aeroway') != 'jet_bridge': continue
    p = pts(w)
    if len(p) < 2 or sum((p[k + 1] - p[k]).length for k in range(len(p) - 1)) < 6: continue
    if near_bld(p[-1]) < near_bld(p[0]): p = p[::-1]
    T = p[0]; C = p[-1]; Ltot = sum((p[k + 1] - p[k]).length for k in range(len(p) - 1))
    zT, zC = 4.6, 3.6
    cyl('OVR', 'bridge', T, 2.3, zT - 0.3, zT + 3.1, 10); cyl('OVR', 'bridge_dark', T, 0.55, 0, zT - 0.3, 6)
    acc = 0.0
    for k in range(len(p) - 1):
        a_, b_ = p[k], p[k + 1]; L = (b_ - a_).length
        if L < 0.2: continue
        d = (b_ - a_) / L; nn = Vector((-d.y, d.x))
        s0 = acc + (2.0 if k == 0 else 0); s1 = acc + L - (2.0 if k == len(p) - 2 else 0)
        a2 = a_ + d * (s0 - acc); b2 = a_ + d * (s1 - acc); z0 = zT + (zC - zT) * s0 / Ltot; z1 = zT + (zC - zT) * s1 / Ltot
        bk = bucket('OVR', 'bridge', (a2 + b2) / 2); w2 = nn * 1.45
        quad(bk, a2 - w2, b2 - w2, b2 - w2, a2 - w2, z0, z1, z1 + 2.9, z0 + 2.9); quad(bk, b2 + w2, a2 + w2, a2 + w2, b2 + w2, z1, z0, z0 + 2.9, z1 + 2.9)
        quad(bk, a2 - w2, b2 - w2, b2 + w2, a2 + w2, z0 + 2.9, z1 + 2.9, z1 + 2.9, z0 + 2.9); quad(bk, a2 + w2, b2 + w2, b2 - w2, a2 - w2, z0, z1, z1, z0)
        bg = bucket('OVR', 'bridge_glass', (a2 + b2) / 2); w3 = nn * 1.47
        quad(bg, a2 - w3, b2 - w3, b2 - w3, a2 - w3, z0 + 1.0, z1 + 1.0, z1 + 2.1, z0 + 2.1); quad(bg, b2 + w3, a2 + w3, a2 + w3, b2 + w3, z1 + 1.0, z0 + 1.0, z0 + 2.1, z1 + 2.1)
        acc += L
    dC = (p[-1] - p[-2]).normalized(); nn = Vector((-dC.y, dC.x))
    box('OVR', 'bridge', C - dC * 0.6, dC, 3.4, 3.8, zC - 0.3, zC + 2.8); box('OVR', 'bridge_dark', C + dC * 1.4, dC, 0.8, 3.4, zC - 0.1, zC + 2.6)
    # drive column (bogie) ~1/3 back from the cab
    q = C - dC * min(Ltot * 0.3, 9.0); zq = zC + (zT - zC) * min(Ltot * 0.3, 9.0) / Ltot
    for sg in (-1, 1): box('OVR', 'bridge_dark', q + nn * sg * 1.1, dC, 0.35, 0.35, 0.5, zq - 0.2)
    box('OVR', 'bridge_dark', q, dC, 1.0, 3.0, 0.25, 0.9)
    for sg in (-1, 1): cyl('OVR', 'tyre', q + nn * sg * 1.2, 0.45, 0, 0.5, 8)
    BRIDGE_ENDS.append(C); nb += 1
# ---------------------------------------------------------------- windsocks
for nid, (lo, la, t) in N.items():
    if t and t.get('aeroway') == 'windsock':
        c = P(nid); cyl('OVR', 'mast', c, 0.08, 0, 6.5, 6); box('OVR', 'windsock', c + Vector((1.8, 0)), Vector((1, 0)), 3.6, 0.7, 5.9, 6.6)
# ---------------------------------------------------------------- stands: lead-in lines, stop bars, numbers, parked GSE
GATES = [(P(nid), t.get('ref', '')) for nid, (lo, la, t) in N.items() if t and t.get('aeroway') == 'gate']
STANDS = []
for w in W.values():
    t = tg(w)
    if t.get('aeroway') != 'parking_position': continue
    p = pts(w)
    if len(p) < 2: continue
    def score(q): return min([(q - c).length for c in BRIDGE_ENDS] + [near_bld(q)] + [(q - g[0]).length for g in GATES])
    if score(p[0]) < score(p[-1]): p = p[::-1]
    S = p[-1]; u = (p[-1] - p[-2]).normalized(); ref = t.get('ref', '')
    if not ref and GATES:
        g = min(GATES, key=lambda g_: (g_[0] - S).length)
        if (g[0] - S).length < 60: ref = g[1]
    STANDS.append({'S': S, 'u': u, 'p': p, 'ref': ref, 'bridge': any((c - S).length < 25 for c in BRIDGE_ENDS)})
for s in STANDS:
    strip('FINE', 'paint_y', s['p'], 0.3)
    rect('FINE', 'paint_y', s['S'], Vector((-s['u'].y, s['u'].x)), 4.0, 0.45)
    if s['ref']: text('FINE', 'paint_y', s['ref'][:5], s['p'][0] + s['u'] * 4 if len(s['p']) else s['S'], s['u'], 2.2)
GSE_SETS = {
    'narrow': [('tevy-pushback-tug', 6.5), ('tevy-baggage-tractor', 14.0), ('3dassets-ground-power-unit-cart', 3.2), ('3dassets-belt-loader', 9.0)],
    'wide': [('tevy-pushback-tug', 7.0), ('3dassets-container-dolly', 6.0), ('3dassets-uld-container', 2.2), ('3dassets-belt-loader', 9.0), ('3dassets-ground-power-unit', 3.5)],
}
EXTRA = [('3dassets-catering-truck', 9.0), ('tevy-fuel-truck', 11.0), ('3dassets-lavatory-service-truck', 7.5), ('3dassets-potable-water-truck', 7.5), ('3dassets-air-start-unit', 4.0), ('3dassets-course-ops-pickup', 5.5)]
for s in STANDS:
    S, u = s['S'], s['u']; rt = Vector((u.y, -u.x))
    others = [(o['S'] - S).length for o in STANDS if o is not s]; sp = min(others) if others else 60.0
    kind = 'wide' if sp > 62 else 'narrow'; rnd = random.random()
    items = list(GSE_SETS[kind]) + ([EXTRA[int(rnd * 97) % len(EXTRA)]] if rnd < 0.45 else [])
    if not s['bridge']: items.append(('tevy-airstair-truck', 8.0))
    side = 1 if (hash(s['ref']) & 1) or not s['bridge'] else 1
    lim = max(10.0, min(sp / 2 - 2.0, 30.0)); out = []
    row, lat = 0, 6.0
    for slug, ln in items:
        if lat + ln > lim and row < 2: row, lat = row + 1, 6.0
        if lat + ln > lim: break
        c = S + rt * side * (lat + ln / 2) - u * (row * 7.0 + 1.5)
        yaw = math.atan2(-rt.x * side, rt.y * side)  # long axis (model -z) along the row
        out.append([slug, round(c.x, 2), round(-c.y, 2), round(yaw, 3)]); lat += ln + 1.5
    # d17 apron detail: chocks + cones at every stand, a marshaller in front of remote (no-bridge) stands, de-icing rigs at cold-climate hubs
    def put(slug, c, yaw): out.append([slug, round(c.x, 2), round(-c.y, 2), round(yaw, 3)])
    put('3dassets-wheel-chock-and-cone-set', S - u * 1.5 + rt * 1.6, math.atan2(-rt.x, rt.y))
    if not s['bridge']: put('3dassets-ground-crew-marshaller', S + u * 14, math.atan2(-u.x, u.y))
    if lat0 > 38 and not s['bridge'] and random.random() < 0.35: put('3dassets-de-icing-rig', S - rt * side * 32 - u * 8, math.atan2(-u.x, u.y))
    s['gse'] = out
# ---------------------------------------------------------------- build meshes + export
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
MATC = {'paint_w': (0.92, 0.92, 0.9), 'paint_y': (0.95, 0.72, 0.1), 'asphalt': (0.16, 0.16, 0.17), 'concrete': (0.42, 0.42, 0.41), 'apron': (0.5, 0.5, 0.48),
        'bridge': (0.78, 0.79, 0.8), 'bridge_glass': (0.1, 0.13, 0.16), 'bridge_dark': (0.2, 0.2, 0.21), 'tyre': (0.05, 0.05, 0.05), 'mast': (0.6, 0.61, 0.62), 'windsock': (0.95, 0.35, 0.05), 'bld': (1, 1, 1)}
mats = {}
for k, c in MATC.items():
    m = bpy.data.materials.new(k); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*c, 1); mats[k] = m
tris = 0
for (layer, mat, cx, cy), b in B.items():
    if not b['f']: continue
    me = bpy.data.meshes.new(f'{layer}|{mat}|{cx}_{cy}'); me.from_pydata(b['v'], [], b['f']); me.update()
    if mat == 'bld':
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', [x for c in b['col'] for x in (*c, 1.0)])
        aw = me.attributes.new('_awall', 'FLOAT2', 'POINT'); aw.data.foreach_set('vector', [x for v in b['aw'] for x in v])
        ab = me.attributes.new('_ab', 'FLOAT_VECTOR', 'POINT'); ab.data.foreach_set('vector', [x for v in b['ab'] for x in v])
    me.materials.append(mats[mat]); ob = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(ob)
    tris += sum(len(f) - 2 for f in b['f'])
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'scene_raw.glb'), export_format='GLB', export_yup=True, export_apply=False, export_normals=True, export_texcoords=False,
                          export_attributes=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_cameras=False, export_lights=False, export_animations=False)
xs = [v[0] for b in B.values() for v in b['v']]; ys = [v[1] for b in B.values() for v in b['v']]
def hull(ps):
    ps = sorted(set(ps));
    if len(ps) < 3: return ps
    def cr(o, a_, b_): return (a_[0] - o[0]) * (b_[1] - o[1]) - (a_[1] - o[1]) * (b_[0] - o[0])
    lo, up = [], []
    for p_ in ps:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p_) <= 0: lo.pop()
        lo.append(p_)
    for p_ in reversed(ps):
        while len(up) >= 2 and cr(up[-2], up[-1], p_) <= 0: up.pop()
        up.append(p_)
    return lo[:-1] + up[:-1]
HP = [(round(q.x), round(q.y)) for r in RW for q in (r['A'] - r['d'] * 200, r['B'] + r['d'] * 200)] + [(round(q.x), round(q.y)) for o, _ in APRONS for r_ in o for q in r_[::4]]
H = [(x, -y) for x, y in hull(HP)]
with open(os.path.join(OUT, 'lights.bin'), 'wb') as f:
    for x, y, t_, ph in LT: f.write(struct.pack('<hhBB', max(-32767, min(32767, round(x * 2))), max(-32767, min(32767, round(-y * 2))), t_, ph & 255))
lay = {'icao': ICAO, 'ref': [lat0, lon0], 'bounds': [min(xs), -max(ys), max(xs), -min(ys)] if xs else [0, 0, 0, 0], 'hull': H, 'foot': BLD, 'apron': [[[[round(q.x, 1), round(-q.y, 1)] for q in r_] for r_ in o + ih] for o, ih in APRONS],  # d19: apron rings (outer rings, then holes) for carving the photogrammetry
       'stands': [{'p': [round(s['S'].x, 2), round(-s['S'].y, 2)], 'u': [round(s['u'].x, 4), round(-s['u'].y, 4)], 'ref': s['ref'], 'gse': s['gse']} for s in STANDS],
       'n': {'runways': len(RW), 'taxiways': len(TW), 'aprons': len(APRONS), 'buildings': len(BLD), 'bridges': nb, 'stands': len(STANDS), 'holds': nh, 'masts': nm, 'lights': len(LT), 'tris': tris, 'chunks': len(B),
             'gse': sum(len(s['gse']) for s in STANDS)}}
json.dump(lay, open(os.path.join(OUT, 'layout.json'), 'w'), separators=(',', ':'))
print('AIRPORT', ICAO, json.dumps(lay['n']), flush=True)
