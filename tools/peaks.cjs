const {NodeIO}=require('@gltf-transform/core');const {ALL_EXTENSIONS}=require('@gltf-transform/extensions');const {MeshoptDecoder}=require('meshoptimizer');
(async()=>{await MeshoptDecoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const f=process.argv[2], cellFrac=+(process.argv[3]||0.004); const doc=await io.read(f); const pts=[]; let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
for(const n of doc.getRoot().listNodes()){const me=n.getMesh(); if(!me) continue; const M=n.getWorldMatrix();
 for(const p of me.listPrimitives()){const a=p.getAttribute('POSITION'); const v=[0,0,0]; for(let i=0;i<a.getCount();i++){a.getElement(i,v); const x=M[0]*v[0]+M[4]*v[1]+M[8]*v[2]+M[12], y=M[1]*v[0]+M[5]*v[1]+M[9]*v[2]+M[13], z=M[2]*v[0]+M[6]*v[1]+M[10]*v[2]+M[14]; pts.push(x,y,z); mn=[Math.min(mn[0],x),Math.min(mn[1],y),Math.min(mn[2],z)]; mx=[Math.max(mx[0],x),Math.max(mx[1],y),Math.max(mx[2],z)];}}}
const ext=Math.max(mx[0]-mn[0],mx[2]-mn[2]); const c=ext*cellFrac; const G=new Map();
for(let i=0;i<pts.length;i+=3){const k=Math.floor(pts[i]/c)+','+Math.floor(pts[i+2]/c); const g=G.get(k); if(!g||pts[i+1]>g[1]) G.set(k,[pts[i],pts[i+1],pts[i+2]]);}
const cells=[...G.values()].sort((a,b)=>b[1]-a[1]); const out=[]; const sep=ext*0.012;
for(const q of cells){ if(out.every(o=>Math.hypot(o[0]-q[0],o[2]-q[2])>sep)) out.push(q); if(out.length>=25) break;}
console.log('bbox',mn.map(v=>+v.toFixed(3)),mx.map(v=>+v.toFixed(3)),'ground y',mn[1]);
out.forEach((o,i)=>console.log(i,o.map(v=>+v.toFixed(4)).join(' '), 'h', +(o[1]-mn[1]).toFixed(4)));})();
