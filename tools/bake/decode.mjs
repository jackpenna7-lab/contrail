// meshopt/quantized runtime GLB → plain GLB Blender can import (geometry and textures unchanged)
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { dequantize } from '@gltf-transform/functions'; import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const [i, o] = process.argv.slice(2); const d = await io.read(i);
for (const e of d.getRoot().listExtensionsUsed()) if (/meshopt|quantization/.test(e.extensionName)) e.dispose();
await d.transform(dequantize()); await io.write(o, d); console.log('decoded', o);
