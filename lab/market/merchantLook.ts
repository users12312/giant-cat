// 시장 상인 겉모습(11-26): 아빠 모델(house-person.glb) 하나를 셋이 같이 씀 — 옷 색만 다르게(꼭짓점 색 바꾸기) + 앞치마(몸 앞 판) + 멀면 가벼운 몸.
//  · 옷 칸 가르기: 아빠 칠(tools/blender/house_person_paint.py)의 색 넷 = 피부(따뜻함) · 맨투맨(푸른 회색) · 바지(짙은 회색) · 양말(밝은 회색) — 색 모양으로 알아봄
//  · 앞치마: 묶는 자세(서 있는 원래 자세) 기준 몸 앞쪽(z 앞 · 가슴 아래 ~ 무릎 위 · 몸 가운데 폭) — 삼각형 가운데 자리로 판정
//  · 색 번짐 없애기(11-27): 꼭짓점을 삼각형마다 따로 둠(index 없는 몸) → 삼각형 하나 = 색 하나. 경계 삼각형의 꼭짓점 색이 섞여 생기던 줄무늬·얼룩이 없어짐.
//    삼각형 수는 그대로(꼭짓점만 늘어남). 옷 색은 칸마다 한 색(단 어두움 없음) → 옷마다 웃옷·바지·양말(+ 앞치마) 3~4색.
//  · 가벼운 몸: tools/market-person-lod.mjs 가 만든 면 목록(public/models/market-person-lod.bin, 원래 꼭짓점 번호) — 위와 같이 삼각형마다 꼭짓점을 펴서
//    원래 몸 뒤에 이어 붙이고, 그리는 범위(drawRange)만 바꿈. 카메라에서 merchant.lod m 넘게 멀면 바꿈
import * as THREE from 'three';
import type { HumanBody } from '../house/humanBody';

let lodP: Promise<Uint16Array | null> | null = null;
/** 가벼운 몸 면 목록(한 번만 받음, 없으면 null = 늘 원래 몸) */
export function loadPersonLod(base = '/models/') {
  if (!lodP) lodP = fetch(base + 'market-person-lod.bin').then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? new Uint16Array(b) : null)).catch(() => null);
  return lodP;
}

const lin = (hex: string) => new THREE.Color(hex); // three 가 sRGB 글자를 선형으로 바꿔 줌(꼭짓점 색 = 선형)
type Attr = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
type Ctor = new (n: number) => THREE.TypedArray;
/** 가벼운 몸 그리는 범위(geometry.userData 에 둠 — lodBody 가 읽음) */
interface LodRange { full: number; start: number; count: number }
const SKIN = 0, TOP = 1, PANTS = 2, SOCKS = 3;

/** 꼭짓점 번호 목록 T 차례로 꼭짓점을 펼친 새 속성(같은 자료형·정규화 그대로) */
function spread(a: Attr, T: ArrayLike<number>) {
  const n = a.itemSize, out = new THREE.BufferAttribute(new ((a.array as THREE.TypedArray).constructor as Ctor)(T.length * n), n, a.normalized);
  for (let i = 0; i < T.length; i++) {
    const j = T[i];
    out.setX(i, a.getX(j));
    if (n > 1) out.setY(i, a.getY(j));
    if (n > 2) out.setZ(i, a.getZ(j));
    if (n > 3) out.setW(i, a.getW(j));
  }
  return out;
}

/** 옷 색 바꾸기: top 웃옷 · pants 바지 · apron 앞치마(없으면 안 칠함) · lod = 가벼운 몸 면 목록(첫 몸 덩어리에 같이 펼침) */
export function dressBody(body: HumanBody, c: { top: string; pants: string; apron?: string }, lod: Uint16Array | null = null) {
  const top = lin(c.top), pants = lin(c.pants), apron = c.apron ? lin(c.apron) : null;
  let first = true;
  body.root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh || !m.geometry.getAttribute('color') || m.geometry.userData.dressed) return;
    const g = m.geometry, col = g.getAttribute('color') as Attr, pos = g.getAttribute('position') as Attr, nV = pos.count;
    // 꼭짓점마다 원래 칸
    const kind = new Uint8Array(nV);
    for (let i = 0; i < nV; i++) {
      const r = col.getX(i), gg = col.getY(i), b = col.getZ(i);
      kind[i] = r - b > 0.2 ? SKIN : b - r > 0.04 ? TOP : Math.max(r, gg, b) < 0.3 ? PANTS : SOCKS;
    }
    // 삼각형 목록: 원래 면 + (첫 덩어리면) 가벼운 몸 면 — 번호가 꼭짓점 수를 넘으면 가벼운 몸은 안 씀
    const full: ArrayLike<number> = g.index ? g.index.array : Uint32Array.from({ length: nV }, (_, i) => i);
    const nF = g.index ? g.index.count : nV;
    let low: Uint16Array | null = null;
    if (first && lod && lod.length % 3 === 0 && lod.every((x) => x < nV)) low = lod;
    first = false;
    const T = new Uint32Array(nF + (low?.length ?? 0));
    for (let i = 0; i < nF; i++) T[i] = full[i];
    if (low) T.set(low, nF);
    // 삼각형마다 한 색
    const C = new Float32Array(T.length * 4), p = new THREE.Vector3(), q = new THREE.Vector3();
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], d = T[t + 2];
      const ka = kind[a], kb = kind[b], kd = kind[d];
      const k = ka === kb || ka === kd ? ka : kb === kd ? kb : ka; // 셋 중 둘 이상인 칸
      let to: THREE.Color | null = k === TOP ? top : k === PANTS ? pants : null;
      if (apron && to) {
        p.set(0, 0, 0);
        for (const v of [a, b, d]) p.add(q.fromBufferAttribute(pos, v));
        p.multiplyScalar(1 / 3).multiply(m.scale).add(m.position); // 삼각형 가운데(묶는 자세, 미터): y 위 · z 앞
        if (p.z > 0.03 && p.y > 0.48 && p.y < 1.3 && Math.abs(p.x) < 0.19 + (p.y < 0.9 ? 0.03 : 0)) to = apron;
      }
      let cr: number, cg: number, cb: number;
      if (to) { cr = to.r; cg = to.g; cb = to.b; }
      else { // 피부·양말: 그 칸 꼭짓점 중 가장 밝은 원래 색 하나
        let best = -1; cr = cg = cb = 0;
        for (const v of [a, b, d]) {
          if (kind[v] !== k) continue;
          const r = col.getX(v), gg = col.getY(v), bb = col.getZ(v), s = r + gg + bb;
          if (s > best) { best = s; cr = r; cg = gg; cb = bb; }
        }
      }
      for (let j = 0; j < 3; j++) { const o4 = (t + j) * 4; C[o4] = cr; C[o4 + 1] = cg; C[o4 + 2] = cb; C[o4 + 3] = 1; }
    }
    // 꼭짓점 펼치기(위치·노멀·뼈 번호·뼈 무게·UV …) → index 없는 몸
    for (const name of Object.keys(g.attributes)) if (name !== 'color') g.setAttribute(name, spread(g.getAttribute(name) as Attr, T));
    const MA = g.morphAttributes as Record<string, Attr[]>;
    for (const name of Object.keys(MA)) MA[name] = MA[name].map((a: Attr) => spread(a, T));
    g.setAttribute('color', new THREE.BufferAttribute(C, 4));
    g.setIndex(null);
    g.clearGroups();
    g.setDrawRange(0, nF);
    g.userData.dressed = true;
    g.userData.personLod = low ? ({ full: nF, start: nF, count: low.length } as LodRange) : null;
  });
}

/** 멀면 가벼운 몸: set(far) 로 바꿈(바뀔 때만 그리는 범위를 바꿈). dressBody(…, lod) 뒤에 부름 */
export function lodBody(body: HumanBody, lod: Uint16Array | null) {
  let mesh: THREE.Mesh | null = null;
  body.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry.getAttribute('color') && !mesh) mesh = m; });
  const g = (mesh as THREE.Mesh | null)?.geometry;
  const range = (g?.userData.personLod ?? null) as LodRange | null;
  // 옛 방식(옷을 안 입힌 몸): 면 목록 갈아 끼우기
  const full = g?.index ?? null, low = !range && lod && g && full ? new THREE.BufferAttribute(lod, 1) : null;
  let far = false;
  return {
    set(v: boolean) {
      if (!g || v === far) return;
      if (range) { far = v; if (v) g.setDrawRange(range.start, range.count); else g.setDrawRange(0, range.full); }
      else if (full && low) { far = v; g.setIndex(v ? low : full); }
    },
    get far() { return far; },
    tris: () => (!g ? 0 : g.index ? g.index.count / 3 : Math.min(g.drawRange.count, g.getAttribute('position').count) / 3),
  };
}

/** 몸 재질에 이 자리 빛(빛 탐침)을 입힘 */
export function lightBody(body: HumanBody, env: THREE.Texture, k = 1) {
  body.root.traverse((x) => { const mm = (x as THREE.Mesh).material as THREE.MeshStandardMaterial; if (mm?.isMeshStandardMaterial && mm.envMap !== env) { mm.envMap = env; mm.envMapIntensity = k; mm.needsUpdate = true; } });
}
