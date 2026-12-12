import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const t of process.argv.slice(2)) {
  const doc = await io.read(`/workspace/trees/ph/${t}/${t}_1k.gltf`); const r = doc.getRoot();
  console.log('==', t);
  for (const m of r.listMeshes()) for (const p of m.listPrimitives()) { const idx = p.getIndices(); console.log(m.getName(), p.getMaterial()?.getName(), 'tris', (idx ? idx.getCount() : p.getAttribute('POSITION').getCount()) / 3 | 0, 'alpha', p.getMaterial()?.getAlphaMode()); }
  const nodes = r.listNodes().filter((n) => n.getMesh()); console.log('nodes', nodes.length, nodes.slice(0, 5).map((n) => n.getName() + ' s' + n.getScale().map((v) => v.toFixed(2))));
}
