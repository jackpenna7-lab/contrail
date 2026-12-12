// Build vertical-strip PBR atlases: albedo (Color x AO) and nr (NormalGL.xy + Roughness in B). Usage: node atlas.mjs out_prefix size dir1 dir2 dir3 dir4
import sharp from 'sharp'; import fs from 'fs'; import path from 'path';
const [out, sz, ...dirs] = process.argv.slice(2); const S = +sz;
const f = (d, k) => { const x = fs.readdirSync(d).find((n) => n.endsWith('_' + k + '.jpg')); return x ? path.join(d, x) : null; };
const A = Buffer.alloc(S * S * 4 * 3), N = Buffer.alloc(S * S * 4 * 3);
const alb = [], nr = [];
for (const d of dirs) {
  const raw = async (p, ch) => p ? (await sharp(p).resize(S, S).removeAlpha().toColourspace(ch === 1 ? 'b-w' : 'srgb').raw().toBuffer()) : null;
  const c = await raw(f(d, 'Color'), 3), ao = await raw(f(d, 'AmbientOcclusion'), 1), n = await raw(f(d, 'NormalGL'), 3), r = await raw(f(d, 'Roughness'), 1);
  const a = Buffer.alloc(S * S * 3), q = Buffer.alloc(S * S * 3);
  for (let i = 0; i < S * S; i++) { const o = ao ? ao[i] / 255 : 1; for (let k = 0; k < 3; k++) a[i * 3 + k] = Math.round(c[i * 3 + k] * (0.35 + 0.65 * o)); q[i * 3] = n ? n[i * 3] : 128; q[i * 3 + 1] = n ? n[i * 3 + 1] : 128; q[i * 3 + 2] = r ? r[i] : 200; }
  alb.push(a); nr.push(q); console.log(path.basename(d), !!c, !!ao, !!n, !!r);
}
const cat = (L) => sharp(Buffer.concat(L), { raw: { width: S, height: S * L.length, channels: 3 } });
await cat(alb).png({ compressionLevel: 3 }).toFile(out + '_albedo.png'); await cat(nr).png({ compressionLevel: 3 }).toFile(out + '_nr.png'); await cat(alb).jpeg({ quality: 92, mozjpeg: true }).toFile(out + '_albedo.jpg'); await cat(nr).jpeg({ quality: 94 }).toFile(out + '_nr.jpg');
console.log('ok');
