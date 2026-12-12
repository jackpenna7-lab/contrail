// usage: node modelraster.cjs in.glb cell out.f32 -> header json + float32 grid of max height (model units, above min y); row0 = model -z edge (model "north")
const {NodeIO}=require('@gltf-transform/core');const {ALL_EXTENSIONS}=require('@gltf-transform/extensions');const {MeshoptDecoder}=require('meshoptimizer');const fs=require('fs');
(async()=>{await MeshoptDecoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const [f,cellS,out]=process.argv.slice(2);const cell=+cellS;const doc=await io.read(f);const tris=[];let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
for(const n of doc.getRoot().listNodes()){const me=n.getMesh();if(!me)continue;const M=n.getWorldMatrix();
 for(const p of me.listPrimitives()){const a=p.getAttribute('POSITION');const ix=p.getIndices();const V=[];const v=[0,0,0];
  for(let i=0;i<a.getCount();i++){a.getElement(i,v);const x=M[0]*v[0]+M[4]*v[1]+M[8]*v[2]+M[12],y=M[1]*v[0]+M[5]*v[1]+M[9]*v[2]+M[13],z=M[2]*v[0]+M[6]*v[1]+M[10]*v[2]+M[14];V.push([x,y,z]);for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],[x,y,z][k]);mx[k]=Math.max(mx[k],[x,y,z][k]);}}
  const cnt=ix?ix.getCount():a.getCount();for(let t=0;t<cnt;t+=3){const A=V[ix?ix.getScalar(t):t],B=V[ix?ix.getScalar(t+1):t+1],C=V[ix?ix.getScalar(t+2):t+2];tris.push(A,B,C);}}}
const W=Math.ceil((mx[0]-mn[0])/cell)+1,H=Math.ceil((mx[2]-mn[2])/cell)+1;const G=new Float32Array(W*H);
for(let t=0;t<tris.length;t+=3){const [A,B,C]=[tris[t],tris[t+1],tris[t+2]];
 const ux=B[0]-A[0],uz=B[2]-A[2],vx=C[0]-A[0],vz=C[2]-A[2];const den=ux*vz-uz*vx;if(Math.abs(den)<1e-12)continue; // vertical faces skipped
 const h=Math.max(A[1],B[1],C[1])-mn[1];const i0=Math.floor((Math.min(A[0],B[0],C[0])-mn[0])/cell),i1=Math.floor((Math.max(A[0],B[0],C[0])-mn[0])/cell),j0=Math.floor((Math.min(A[2],B[2],C[2])-mn[2])/cell),j1=Math.floor((Math.max(A[2],B[2],C[2])-mn[2])/cell);
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const px=mn[0]+(i+0.5)*cell-A[0],pz=mn[2]+(j+0.5)*cell-A[2];const s=(px*vz-pz*vx)/den,r=(ux*pz-uz*px)/den;if(s>=-0.01&&r>=-0.01&&s+r<=1.01){const k=j*W+i;if(h>G[k])G[k]=h;}}}
fs.writeFileSync(out,Buffer.from(G.buffer));fs.writeFileSync(out+'.json',JSON.stringify({W,H,cell,mn,mx}));console.log({W,H,cell,mn,mx});})();
