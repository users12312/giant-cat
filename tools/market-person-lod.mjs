// 시장 상인 가벼운 몸(11-26): 아빠 모델 house-person.glb 몸 덩어리의 삼각형을 meshoptimizer 로 줄인 '면 목록(index)'만 따로 저장.
// 꼭짓점(위치·색·뼈 무게)은 원래 모델 그대로 쓰므로 면 목록만 바꾸면 됨 → public/models/market-person-lod.bin (Uint16, 약 12KB).
// 쓰는 곳 lab/market/merchantLook.ts(멀리 있는 상인은 이 면 목록으로). 숫자 = RULES.houseMarket.merchant.lodTris.
// 사용: node tools/market-person-lod.mjs [삼각형 수, 기본 2200]
import fs from 'node:fs';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const want = Number(process.argv[2] ?? 2200);
await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const b = fs.readFileSync('public/models/house-person.glb');
const jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString());
const binOff = 20 + jl + 8, bin = b.subarray(binOff, binOff + b.readUInt32LE(20 + jl));
/** bufferView 하나 풀기(EXT_meshopt_compression) */
function view(i) {
  const v = j.bufferViews[i], c = v.extensions?.EXT_meshopt_compression;
  if (!c) return new Uint8Array(bin.buffer, bin.byteOffset + (v.byteOffset ?? 0), v.byteLength);
  const out = new Uint8Array(c.count * c.byteStride);
  MeshoptDecoder.decodeGltfBuffer(out, c.count, c.byteStride, new Uint8Array(bin.buffer, bin.byteOffset + c.byteOffset, c.byteLength), c.mode, c.filter);
  return out;
}
const prim = j.meshes[0].primitives[0];
const pa = j.accessors[prim.attributes.POSITION], pv = j.bufferViews[pa.bufferView];
const raw = view(pa.bufferView), stride = pv.byteStride ?? 6, n = pa.count;
const pos = new Float32Array(n * 3), dv = new DataView(raw.buffer, raw.byteOffset);
for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) pos[k * 3 + c] = dv.getUint16(k * stride + (pa.byteOffset ?? 0) + c * 2, true);
const ia = j.accessors[prim.indices], iraw = view(ia.bufferView);
const idx = new Uint32Array(ia.count), idv = new DataView(iraw.buffer, iraw.byteOffset);
for (let k = 0; k < ia.count; k++) idx[k] = ia.componentType === 5125 ? idv.getUint32((ia.byteOffset ?? 0) + k * 4, true) : idv.getUint16((ia.byteOffset ?? 0) + k * 2, true);
const [lod, err] = MeshoptSimplifier.simplify(idx, pos, 3, want * 3, 0.05, ['LockBorder']);
fs.writeFileSync('public/models/market-person-lod.bin', Buffer.from(new Uint16Array(lod).buffer));
console.log(`몸 삼각형 ${ia.count / 3} → ${lod.length / 3} (오차 ${(err * 100).toFixed(2)}%) · 꼭짓점 ${n} → public/models/market-person-lod.bin ${lod.length * 2} B`);
