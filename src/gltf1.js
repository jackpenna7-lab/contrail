// Minimal glTF 1.0 binary (KHR_binary_glTF) loader -> three.js Group.
// Enough for the Flightradar24 / FlightGear-derived aircraft (meshes, node matrices, diffuse textures/colours).
async function loadGLTF1(THREE, url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('model http ' + res.status);
  const buf = await res.arrayBuffer();
  const dv = new DataView(buf);
  const magic = dv.getUint32(0, true);
  if (magic !== 0x46546c67) throw new Error('not glb');
  const ver = dv.getUint32(4, true);
  if (ver !== 1) throw new Error('glb v' + ver);
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const bodyOff = 20 + jsonLen;
  const views = json.bufferViews;
  const viewBytes = (id) => { const v = views[id]; return { off: bodyOff + (v.byteOffset || 0), len: v.byteLength }; };
  const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const accCache = {};
  function accessor(id) {
    if (accCache[id]) return accCache[id];
    const a = json.accessors[id];
    const vb = viewBytes(a.bufferView);
    const T = CT[a.componentType], n = NC[a.type];
    const stride = a.byteStride || 0;
    let arr;
    if (!stride || stride === n * T.BYTES_PER_ELEMENT) {
      const start = vb.off + (a.byteOffset || 0);
      arr = new T(buf.slice(start, start + a.count * n * T.BYTES_PER_ELEMENT));
    } else {
      arr = new T(a.count * n);
      const src = new DataView(buf, vb.off + (a.byteOffset || 0));
      for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) {
        const o = i * stride + k * T.BYTES_PER_ELEMENT;
        arr[i * n + k] = T === Float32Array ? src.getFloat32(o, true) : T === Uint16Array ? src.getUint16(o, true) : src.getUint8(o);
      }
    }
    return (accCache[id] = { arr, n });
  }
  const texCache = {};
  async function texture(id) {
    if (texCache[id]) return texCache[id];
    const t = json.textures[id];
    const img = json.images[t.source];
    const ext = img.extensions && img.extensions.KHR_binary_glTF;
    let blobUrl;
    if (ext) {
      const vb = viewBytes(ext.bufferView);
      blobUrl = URL.createObjectURL(new Blob([new Uint8Array(buf, vb.off, vb.len)], { type: ext.mimeType }));
    } else blobUrl = img.uri;
    const bmp = await new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = bad; im.src = blobUrl; });
    const tex = new THREE.Texture(bmp);
    tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4; tex.needsUpdate = true;
    return (texCache[id] = tex);
  }
  const matCache = {};
  async function material(id) {
    if (matCache[id]) return matCache[id];
    const m = json.materials[id] || {};
    const v = m.values || {};
    const p = { roughness: 0.45, metalness: 0.1 };
    if (typeof v.diffuse === 'string') p.map = await texture(v.diffuse);
    else if (Array.isArray(v.diffuse)) p.color = new THREE.Color().setRGB(v.diffuse[0], v.diffuse[1], v.diffuse[2], THREE.SRGBColorSpace);
    if (v.transparency !== undefined && v.transparency < 1) { p.transparent = true; p.opacity = v.transparency; }
    if (Array.isArray(v.diffuse) && v.diffuse[3] < 1) { p.transparent = true; p.opacity = v.diffuse[3]; }
    const mat = new THREE.MeshStandardMaterial(p);
    mat.name = m.name || id;
    if (/glass|window|canopy/i.test(mat.name)) { mat.transparent = true; mat.opacity = Math.min(mat.opacity, 0.55); mat.roughness = 0.05; mat.metalness = 0.6; }
    return (matCache[id] = mat);
  }
  const meshCache = {};
  async function mesh(id) {
    const m = json.meshes[id];
    const g = new THREE.Group(); g.name = m.name || id;
    for (const pr of m.primitives) {
      if (pr.mode !== undefined && pr.mode !== 4) continue;
      const geo = new THREE.BufferGeometry();
      const at = pr.attributes;
      if (!at.POSITION) continue;
      const P = accessor(at.POSITION); geo.setAttribute('position', new THREE.BufferAttribute(P.arr, 3));
      if (at.NORMAL) { const N = accessor(at.NORMAL); geo.setAttribute('normal', new THREE.BufferAttribute(N.arr, 3)); }
      if (at.TEXCOORD_0) { const U = accessor(at.TEXCOORD_0); geo.setAttribute('uv', new THREE.BufferAttribute(U.arr, 2)); }
      if (pr.indices) { const I = accessor(pr.indices); geo.setIndex(new THREE.BufferAttribute(I.arr, 1)); }
      if (!at.NORMAL) geo.computeVertexNormals();
      const mm = new THREE.Mesh(geo, await material(pr.material));
      g.add(mm);
    }
    return g;
  }
  async function node(id) {
    const n = json.nodes[id];
    const o = new THREE.Group(); o.name = n.name || id;
    if (n.matrix) { o.matrix.fromArray(n.matrix); o.matrix.decompose(o.position, o.quaternion, o.scale); }
    else {
      if (n.translation) o.position.fromArray(n.translation);
      if (n.rotation) o.quaternion.fromArray(n.rotation);
      if (n.scale) o.scale.fromArray(n.scale);
    }
    for (const mid of n.meshes || []) o.add(await mesh(mid));
    for (const c of n.children || []) o.add(await node(c));
    return o;
  }
  const root = new THREE.Group();
  const sc = json.scenes[json.scene] || Object.values(json.scenes)[0];
  for (const nid of sc.nodes) root.add(await node(nid));
  return root;
}
