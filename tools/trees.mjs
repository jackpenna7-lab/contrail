// Poly Haven CC0 trees -> Contrail LOD0/LOD1 GLBs (wood simplified with meshoptimizer, leaves thinned by whole-leaf sampling)
import { NodeIO, Document } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs';
await MeshoptSimplifier.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const OUT = '/workspace/flight-tracker/models/trees'; fs.mkdirSync(OUT, { recursive: true });
const CFG = [ { id: 'island_tree_02', nodes: null, lods: [{ wood: 9000, leaf: 95000 }, { wood: 1500, leaf: 9000 }] },
  { id: 'tree_small_02', nodes: null, lods: [{ wood: 9000, leaf: 95000 }, { wood: 1500, leaf: 9000 }] },
  { id: 'fir_tree_01', nodes: ['fir_tree_01_c_LOD0'], lods: [{ wood: 7000, leaf: 100000 }, { wood: 1200, leaf: 14000 }] } ];
function gather(doc, names) { const wood = [], leaf = [];
  for (const n of doc.getRoot().listNodes()) { const m = n.getMesh(); if (!m || (names && !names.includes(n.getName()))) continue; const W = n.getWorldMatrix();
    for (const p of m.listPrimitives()) { const mat = p.getMaterial(); const isLeaf = /leaves|twig/.test(mat.getName()); const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0'); const n3 = pos.getCount();
      const P = new Float32Array(n3 * 3), N = new Float32Array(n3 * 3), U = new Float32Array(n3 * 2); const a = [], b = [], c = [];
      for (let i = 0; i < n3; i++) { pos.getElement(i, a); nor.getElement(i, b); if (uv) uv.getElement(i, c); else c[0] = c[1] = 0; const x = a[0], y = a[1], z = a[2];
        P[i * 3] = W[0] * x + W[4] * y + W[8] * z + W[12]; P[i * 3 + 1] = W[1] * x + W[5] * y + W[9] * z + W[13]; P[i * 3 + 2] = W[2] * x + W[6] * y + W[10] * z + W[14];
        N[i * 3] = W[0] * b[0] + W[4] * b[1] + W[8] * b[2]; N[i * 3 + 1] = W[1] * b[0] + W[5] * b[1] + W[9] * b[2]; N[i * 3 + 2] = W[2] * b[0] + W[6] * b[1] + W[10] * b[2]; U[i * 2] = c[0]; U[i * 2 + 1] = c[1]; }
      const I = p.getIndices() ? Uint32Array.from(p.getIndices().getArray()) : Uint32Array.from({ length: n3 }, (_, i) => i);
      (isLeaf ? leaf : wood).push({ P, N, U, I, mat }); } }
  return { wood, leaf }; }
function merge(list) { let nv = 0, ni = 0; for (const g of list) { nv += g.P.length / 3; ni += g.I.length; } const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of list) { P.set(g.P, ov * 3); N.set(g.N, ov * 3); U.set(g.U, ov * 2); for (let k = 0; k < g.I.length; k++) I[oi + k] = g.I[k] + ov; ov += g.P.length / 3; oi += g.I.length; } return { P, N, U, I }; }
function compact(g, I) { const map = new Int32Array(g.P.length / 3).fill(-1); let n = 0; const P = [], N = [], U = [], J = new Uint32Array(I.length);
  for (let k = 0; k < I.length; k++) { const v = I[k]; if (map[v] < 0) { map[v] = n++; P.push(g.P[v * 3], g.P[v * 3 + 1], g.P[v * 3 + 2]); N.push(g.N[v * 3], g.N[v * 3 + 1], g.N[v * 3 + 2]); U.push(g.U[v * 2], g.U[v * 2 + 1]); } J[k] = map[v]; }
  return { P: new Float32Array(P), N: new Float32Array(N), U: new Float32Array(U), I: J }; }
function simplifyWood(g, target) { const r = MeshoptSimplifier.simplify(g.I, g.P, 3, Math.min(g.I.length, target * 3), 0.05, ['LockBorder']); let I = r[0]; if (I.length > target * 3 * 1.6) I = MeshoptSimplifier.simplifySloppy(g.I, g.P, 3, null, Math.min(g.I.length, target * 3), 0.2)[0]; return compact(g, I); }
function leafComponents(g) { const nv = g.P.length / 3, par = Int32Array.from({ length: nv }, (_, i) => i); const f = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let k = 0; k < g.I.length; k += 3) { const a = f(g.I[k]), b = f(g.I[k + 1]), c = f(g.I[k + 2]); par[b] = a; par[f(c)] = a; }
  const comp = new Map(); for (let k = 0; k < g.I.length; k += 3) { const r = f(g.I[k]); let L = comp.get(r); if (!L) comp.set(r, (L = [])); L.push(k); } return [...comp.values()]; }
function thinLeaves(g, comps, target, cap, H) { const total = g.I.length / 3; const frac = Math.min(1, target / total), sc = Math.min(cap, 1 / Math.sqrt(frac)); const N = g.N.slice(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const P = g.P.slice(); const keep = []; const touched = new Uint8Array(g.P.length / 3);
  for (const tris of comps) { if (rnd() > frac) continue; let cx = 0, cy = 0, cz = 0, n = 0; for (const k of tris) for (let j = 0; j < 3; j++) { const v = g.I[k + j]; cx += g.P[v * 3]; cy += g.P[v * 3 + 1]; cz += g.P[v * 3 + 2]; n++; } cx /= n; cy /= n; cz /= n;
    for (const k of tris) { for (let j = 0; j < 3; j++) { const v = g.I[k + j]; if (!touched[v]) { touched[v] = 1; P[v * 3] = cx + (g.P[v * 3] - cx) * sc; P[v * 3 + 1] = cy + (g.P[v * 3 + 1] - cy) * sc; P[v * 3 + 2] = cz + (g.P[v * 3 + 2] - cz) * sc; let ox = cx, oy = cy - H * 0.55, oz = cz; const ol = Math.hypot(ox, oy, oz) || 1; let nx = 0.25 * g.N[v * 3] + 0.75 * ox / ol, ny = 0.25 * g.N[v * 3 + 1] + 0.75 * oy / ol + 0.15, nz = 0.25 * g.N[v * 3 + 2] + 0.75 * oz / ol; const nl = Math.hypot(nx, ny, nz) || 1; N[v * 3] = nx / nl; N[v * 3 + 1] = ny / nl; N[v * 3 + 2] = nz / nl; } } keep.push(g.I[k], g.I[k + 1], g.I[k + 2]); } }
  return compact({ ...g, P, N }, Uint32Array.from(keep)); }
async function tex(doc, srcDoc, t, size, name) { if (!t) return null; const img = Buffer.from(t.getImage()); const out = await sharp(img).resize(size, size, { fit: 'fill' }).jpeg({ quality: 82 }).toBuffer(); return doc.createTexture(name).setImage(out).setMimeType('image/jpeg'); }
const notes = [];
for (const C of CFG) {
  const src = await io.read(`/workspace/trees/ph/${C.id}/${C.id}_1k.gltf`); const { wood, leaf } = gather(src, C.nodes);
  const W = merge(wood), L = merge(leaf); const comps = leafComponents(L); const woodMat = wood.sort((a, b) => b.I.length - a.I.length)[0].mat, leafMat = leaf[0].mat;
  // bounds -> put the trunk base at the origin
  let minY = 1e9, maxY = -1e9, cx = 0, cz = 0, n = 0; for (let i = 0; i < W.P.length; i += 3) { minY = Math.min(minY, W.P[i + 1]); maxY = Math.max(maxY, W.P[i + 1]); } for (let i = 0; i < L.P.length; i += 3) maxY = Math.max(maxY, L.P[i + 1]);
  for (let i = 0; i < W.P.length; i += 3) if (W.P[i + 1] < minY + 0.5) { cx += W.P[i]; cz += W.P[i + 2]; n++; } cx /= n || 1; cz /= n || 1;
  for (const G of [W, L]) for (let i = 0; i < G.P.length; i += 3) { G.P[i] -= cx; G.P[i + 1] -= minY; G.P[i + 2] -= cz; }
  for (let li = 0; li < C.lods.length; li++) {
    const lod = C.lods[li]; const doc = new Document(); const buf = doc.createBuffer(); const sz = li ? 256 : 512;
    const mk = async (m, name) => { const pb = doc.createMaterial(name).setDoubleSided(true).setMetallicFactor(0).setRoughnessFactor(1); const bc = await tex(doc, src, m.getBaseColorTexture(), sz, name + '_d'); if (bc) pb.setBaseColorTexture(bc); const nt = await tex(doc, src, m.getNormalTexture(), sz, name + '_n'); if (nt && !li) pb.setNormalTexture(nt); const mr = await tex(doc, src, m.getMetallicRoughnessTexture(), sz, name + '_mr'); if (mr) pb.setMetallicRoughnessTexture(mr); return pb; };
    const wm = await mk(woodMat, 'wood'), lm = await mk(leafMat, 'leaves');
    const prim = (g, mat) => { const p = doc.createPrimitive().setMaterial(mat); p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(g.P).setBuffer(buf)); p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(g.N).setBuffer(buf)); p.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(g.U).setBuffer(buf)); p.setIndices(doc.createAccessor().setType('SCALAR').setArray(g.P.length / 3 > 65535 ? g.I : Uint16Array.from(g.I)).setBuffer(buf)); return p; };
    const w2 = simplifyWood(W, lod.wood), l2 = thinLeaves(L, comps, lod.leaf, li ? 6 : 3.0, maxY - minY);
    const mesh = doc.createMesh(C.id).addPrimitive(prim(w2, wm)).addPrimitive(prim(l2, lm)); doc.createScene().addChild(doc.createNode(C.id).setMesh(mesh));
    const file = `${OUT}/${C.id}_lod${li}.glb`; await io.write(file, doc); const st = fs.statSync(file).size;
    const line = `${C.id} LOD${li}: wood ${w2.I.length / 3 | 0} tris, leaves ${l2.I.length / 3 | 0} tris (from ${W.I.length / 3 | 0}/${L.I.length / 3 | 0}), height ${(maxY - minY).toFixed(1)} m, ${(st / 1024 / 1024).toFixed(2)} MB`; console.log(line); notes.push(line); }
}
fs.writeFileSync(OUT + '/BUILD.txt', notes.join('\n') + '\n');
