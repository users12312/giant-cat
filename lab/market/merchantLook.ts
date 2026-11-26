// 시장 상인 겉모습(11-26): 아빠 모델(house-person.glb) 하나를 셋이 같이 씀 — 옷 색만 다르게(꼭짓점 색 바꾸기) + 앞치마(몸 앞 판을 꼭짓점 색으로) + 멀면 가벼운 몸.
//  · 옷 칸 가르기: 아빠 칠(tools/blender/house_person_paint.py)의 색 넷 = 피부(따뜻함) · 맨투맨(푸른 회색) · 바지(짙은 회색) · 양말(밝은 회색) — 색 모양으로 알아봄(단 어두움 0.9~0.93 도 같은 칸)
//  · 앞치마: 묶는 자세(서 있는 원래 자세) 기준 몸 앞쪽(z 앞 · 가슴 아래 ~ 무릎 위 · 몸 가운데 폭) 꼭짓점 — 경계는 면 하나 폭으로 부드럽게 섞임
//  · 가벼운 몸: tools/market-person-lod.mjs 가 만든 면 목록(public/models/market-person-lod.bin, 꼭짓점은 그대로) — 카메라에서 merchant.lod m 넘게 멀면 바꿈
import * as THREE from 'three';
import type { HumanBody } from '../house/humanBody';

let lodP: Promise<Uint16Array | null> | null = null;
/** 가벼운 몸 면 목록(한 번만 받음, 없으면 null = 늘 원래 몸) */
export function loadPersonLod(base = '/models/') {
  if (!lodP) lodP = fetch(base + 'market-person-lod.bin').then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? new Uint16Array(b) : null)).catch(() => null);
  return lodP;
}

const lin = (hex: string) => new THREE.Color(hex); // three 가 sRGB 글자를 선형으로 바꿔 줌(꼭짓점 색 = 선형)

/** 옷 색 바꾸기: top 웃옷 · pants 바지 · apron 앞치마(없으면 안 칠함) */
export function dressBody(body: HumanBody, c: { top: string; pants: string; apron?: string }) {
  const top = lin(c.top), pants = lin(c.pants), apron = c.apron ? lin(c.apron) : null;
  body.root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh || !m.geometry.getAttribute('color')) return;
    const g = m.geometry, col = g.getAttribute('color') as THREE.BufferAttribute, pos = g.getAttribute('position') as THREE.BufferAttribute;
    const out = new Float32Array(col.count * 4), p = new THREE.Vector3();
    for (let i = 0; i < col.count; i++) {
      const r = col.getX(i), gg = col.getY(i), b = col.getZ(i);
      const hi = Math.max(r, gg, b);
      let k: 'skin' | 'top' | 'pants' | 'socks' = 'socks';
      if (r - b > 0.2) k = 'skin';
      else if (b - r > 0.04) k = 'top';
      else if (hi < 0.3) k = 'pants';
      // 원래 밝기에 대한 비(단 어두움 유지): 바뀐 색 × (지금 밝기 / 그 칸 기준 밝기)
      let to: THREE.Color | null = k === 'top' ? top : k === 'pants' ? pants : null;
      const ref = k === 'top' ? 0.275 : 0.06; // 원래 맨투맨(#6c7d8f)·바지(#3b3e45) 선형 파랑 성분(단은 0.9~0.93 배)
      let shade = to ? Math.min(1.1, b / ref) : 1;
      if (apron && (k === 'top' || k === 'pants')) {
        p.fromBufferAttribute(pos, i).multiply(m.scale).add(m.position); // 묶는 자세(미터): y 위 · z 앞
        if (p.z > 0.03 && p.y > 0.48 && p.y < 1.3 && Math.abs(p.x) < 0.19 + (p.y < 0.9 ? 0.03 : 0)) { to = apron; shade = 1; }
      }
      if (to) { out[i * 4] = to.r * shade; out[i * 4 + 1] = to.g * shade; out[i * 4 + 2] = to.b * shade; }
      else { out[i * 4] = r; out[i * 4 + 1] = gg; out[i * 4 + 2] = b; }
      out[i * 4 + 3] = 1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(out, 4));
  });
}

/** 멀면 가벼운 몸: set(far) 로 바꿈(바뀔 때만 면 목록을 갈아 끼움) */
export function lodBody(body: HumanBody, lod: Uint16Array | null) {
  let mesh: THREE.Mesh | null = null;
  body.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry.getAttribute('color') && !mesh) mesh = m; });
  const g = (mesh as THREE.Mesh | null)?.geometry;
  const full = g?.index ?? null, low = lod && g ? new THREE.BufferAttribute(lod, 1) : null;
  let far = false;
  return {
    set(v: boolean) { if (!g || !full || !low || v === far) return; far = v; g.setIndex(v ? low : full); },
    get far() { return far; },
    tris: () => (g?.index ? g.index.count / 3 : 0),
  };
}

/** 몸 재질에 이 자리 빛(빛 탐침)을 입힘 */
export function lightBody(body: HumanBody, env: THREE.Texture, k = 1) {
  body.root.traverse((x) => { const mm = (x as THREE.Mesh).material as THREE.MeshStandardMaterial; if (mm?.isMeshStandardMaterial && mm.envMap !== env) { mm.envMap = env; mm.envMapIntensity = k; mm.needsUpdate = true; } });
}
