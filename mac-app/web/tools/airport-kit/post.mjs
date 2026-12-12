// Blender GLB → Contrail runtime GLB: textures to KTX2 (toktx: ETC1S for colour, UASTC for normal maps), weld, quantize, meshopt.
// usage: node post.mjs in.glb out.glb [maxTex=2048]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process';
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, weld, prune, meshopt, quantize, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'; import sharp from 'sharp';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [inp, out, mx = '2048'] = process.argv.slice(2); const K = process.env.KTX || '/usr/local'; // KTX-Software 4.x install prefix (only needed for textured models; airport scenes are untextured)
const doc = await io.read(inp);
if (process.env.NONORMAL) for (const m of doc.getRoot().listMaterials()) { const t = m.getNormalTexture(); if (t) { m.setNormalTexture(null); } } // far LODs: drop normal maps
await doc.transform(dedup(), prune({ keepAttributes: !!process.env.KEEPATTR }), weld(), textureCompress({ encoder: sharp, targetFormat: 'png', resize: [+mx, +mx] }));
const normals = new Set(); for (const m of doc.getRoot().listMaterials()) { const t = m.getNormalTexture(); if (t) normals.add(t); }
const srgb = new Set(); for (const m of doc.getRoot().listMaterials()) for (const t of [m.getBaseColorTexture(), m.getEmissiveTexture()]) if (t) srgb.add(t);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ktx')); let i = 0;
for (const t of doc.getRoot().listTextures()) { const f = path.join(tmp, `t${i}.png`), o = path.join(tmp, `t${i++}.ktx2`); fs.writeFileSync(f, Buffer.from(t.getImage()));
  // round dimensions to multiples of 4 for block compression
  const meta = await sharp(f).metadata(); const w = Math.max(4, Math.round(meta.width / 4) * 4), h = Math.max(4, Math.round(meta.height / 4) * 4); if (w !== meta.width || h !== meta.height) { await sharp(f).resize(w, h).png().toFile(f + '.r.png'); fs.renameSync(f + '.r.png', f); }
  const isN = normals.has(t), lin = isN || !srgb.has(t);
  const args = ['--t2', '--genmipmap', ...(isN ? ['--encode', 'uastc', '--uastc_quality', '2', '--uastc_rdo_l', '1.5', '--zcmp', '19'] : ['--encode', 'etc1s', '--clevel', '2', '--qlevel', '220']), ...(lin ? ['--assign_oetf', 'linear', '--assign_primaries', 'none'] : []), o, f];
  execFileSync(K + '/bin/toktx', args, { env: { ...process.env, LD_LIBRARY_PATH: K + '/lib' } }); t.setImage(fs.readFileSync(o)).setMimeType('image/ktx2'); t.setURI(t.getURI().replace(/\.\w+$/, '.ktx2')); }
if (i) doc.createExtension(KHRTextureBasisu).setRequired(true);
await doc.transform(quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, doc); fs.rmSync(tmp, { recursive: true });
let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
console.log(path.basename(out), 'tris', tris, 'textures', i, 'KB', Math.round(fs.statSync(out).size / 1024));
