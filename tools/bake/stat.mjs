import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(2)) { const d = await io.read(f); let v = 0, t = 0, p = 0; const at = new Set();
  for (const m of d.getRoot().listMeshes()) for (const q of m.listPrimitives()) { p++; v += q.getAttribute('POSITION').getCount(); t += (q.getIndices() ? q.getIndices().getCount() : q.getAttribute('POSITION').getCount()) / 3; q.listSemantics().forEach((s) => at.add(s + ':' + q.getAttribute(s).getComponentType())); }
  console.log(f.split('/').slice(-2).join('/'), 'prims', p, 'verts', v, 'tris', t, [...at].join(','), 'mats', d.getRoot().listMaterials().length, 'tex', d.getRoot().listTextures().length); }
