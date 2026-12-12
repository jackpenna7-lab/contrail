import { NodeIO } from '@gltf-transform/core'; import sharp from 'sharp';
const d = await new NodeIO().read('/tmp/fbx/plane14.glb'); const p = d.getRoot().listMeshes()[0].listPrimitives()[0]; const po = p.getAttribute('POSITION'); const n = po.getCount();
const N = 256, img = new Float32Array(N*N).fill(NaN); const v=[0,0,0]; let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
for (let i=0;i<n;i++){po.getElement(i,v);for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k]);}}
console.log(lo,hi,n, p.listAttributes().map(a=>a.getElementSize()), p.getMaterial()?.getBaseColorFactor());
for (let i=0;i<n;i++){po.getElement(i,v);const x=((v[0]-lo[0])/(hi[0]-lo[0])*(N-1))|0, z=((v[2]-lo[2])/(hi[2]-lo[2])*(N-1))|0; const h=(v[1]-lo[1])/(hi[1]-lo[1]); if(!(img[z*N+x]>=h)) img[z*N+x]=h;}
const b = Buffer.alloc(N*N); for (let i=0;i<N*N;i++) b[i]=isNaN(img[i])?0:20+img[i]*235; await sharp(b,{raw:{width:N,height:N,channels:1}}).resize(512).png().toFile('/tmp/hm.png');
