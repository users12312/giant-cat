// 식탁 그릇·생수(12-04 물건 현실성, docs/기록/2026-12-04-물건-현실성.md): 코드로 만든 깔끔한 저폴리 회전체.
//  식탁 = 아빠가 노트북 자리를 만들려고 아침 그릇을 식탁 앞 끝으로 밀어 둔 모습(밥그릇·국그릇·반찬 접시·유리컵·물주전자·숟가락·젓가락)
//  생수 = 2 L 여섯 병 묶음(택배 상자 옆) — catChainProps 가 꼭짓점 색 4(a = 거칠기)로 씀.
// 모양 원점 = 물리 몸 가운데(높이 -h/2 ~ h/2). tablewareGeo 는 catMore BatchedMesh 용(색인 있음 · 위치·법선·색 3).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Dish = 'rice' | 'soup' | 'side' | 'glass' | 'jug' | 'spoon' | 'chop';
/** 물리 모양(실제 치수 m) */
export const DISH: Record<Dish, { shape: { kind: 'cyl'; r: number; h: number } | { kind: 'box'; x: number; y: number; z: number }; mass: number; label: string; breakable: boolean }> = {
  rice: { shape: { kind: 'cyl', r: 0.056, h: 0.058 }, mass: 0.25, label: '밥그릇', breakable: true },
  soup: { shape: { kind: 'cyl', r: 0.062, h: 0.05 }, mass: 0.28, label: '국그릇', breakable: true },
  side: { shape: { kind: 'cyl', r: 0.06, h: 0.018 }, mass: 0.15, label: '반찬 접시', breakable: true },
  glass: { shape: { kind: 'cyl', r: 0.033, h: 0.09 }, mass: 0.18, label: '유리컵', breakable: true },
  jug: { shape: { kind: 'cyl', r: 0.05, h: 0.2 }, mass: 0.6, label: '물주전자', breakable: true },
  spoon: { shape: { kind: 'box', x: 0.035, y: 0.012, z: 0.17 }, mass: 0.04, label: '숟가락', breakable: false },
  chop: { shape: { kind: 'box', x: 0.02, y: 0.008, z: 0.21 }, mass: 0.03, label: '젓가락', breakable: false },
};

/** 색 3 + 색인(catMore BatchedMesh 와 같은 꼴) */
function tint(g: THREE.BufferGeometry, c: number) {
  if (!g.index) g = (() => { const n = g.getAttribute('position').count; g.setIndex(Array.from({ length: n }, (_, i) => i)); return g; })();
  g.deleteAttribute('uv');
  const n = g.getAttribute('position').count, col = new Float32Array(n * 3), cc = new THREE.Color(c);
  for (let i = 0; i < n; i++) { col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/** 회전체: [반지름, 높이(바닥 0)] 점 → 원점이 몸 가운데가 되게 h/2 내림 */
const lathe = (pts: [number, number][], h: number, seg: number, c: number) => tint(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y - h / 2)), seg), c);
const join = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs, false)!;

/** 그릇 모양 하나(c = 겉 유약 색, 안쪽은 크림) */
export function dishGeo(k: Dish, c: number): THREE.BufferGeometry {
  const IN = 0xf5efe3;
  if (k === 'rice') { // 굽 · 둥근 몸 · 얇은 전
    const h = 0.058;
    return join([lathe([[0, 0.001], [0.024, 0], [0.026, 0.008], [0.031, 0.009], [0.045, 0.02], [0.053, 0.038], [0.056, h]], h, 16, c),
      lathe([[0.056, h], [0.052, h], [0.049, 0.04], [0.039, 0.022], [0.02, 0.015], [0, 0.014]], h, 16, IN)]);
  }
  if (k === 'soup') { // 국그릇: 낮고 넓게
    const h = 0.05;
    return join([lathe([[0, 0.001], [0.03, 0], [0.032, 0.007], [0.037, 0.008], [0.054, 0.022], [0.06, 0.038], [0.062, h]], h, 16, c),
      lathe([[0.062, h], [0.058, h], [0.055, 0.037], [0.046, 0.02], [0.02, 0.012], [0, 0.011]], h, 16, IN)]);
  }
  if (k === 'side') { // 반찬 접시: 낮은 굽 + 살짝 올라온 전
    const h = 0.018;
    return join([lathe([[0, 0.001], [0.034, 0], [0.036, 0.004], [0.052, 0.012], [0.06, h]], h, 16, c),
      lathe([[0.06, h], [0.056, h], [0.046, 0.01], [0, 0.008]], h, 16, c)]);
  }
  if (k === 'glass') { // 유리컵(옅은 물빛, 아래가 살짝 좁음 · 두꺼운 바닥)
    const h = 0.09;
    return join([lathe([[0, 0], [0.028, 0], [0.033, h]], h, 12, c), lathe([[0.033, h], [0.03, h], [0.026, 0.012], [0, 0.012]], h, 12, 0xe3eef0)]);
  }
  if (k === 'jug') { // 물주전자: 통통한 몸 · 좁아지는 목 · 벌어진 입 + 손잡이
    const h = 0.2;
    const body = lathe([[0, 0.001], [0.042, 0], [0.048, 0.01], [0.05, 0.1], [0.045, 0.145], [0.036, 0.172], [0.037, 0.19], [0.042, h]], h, 16, c);
    const lip = lathe([[0.042, h], [0.038, h], [0.033, 0.19], [0, 0.18]], h, 16, IN);
    const handle = tint(new THREE.TorusGeometry(0.042, 0.007, 6, 12, Math.PI), c).rotateZ(-Math.PI / 2).translate(0.043, 0.12 - h / 2, 0);
    return join([body, lip, handle]);
  }
  if (k === 'spoon') { // 숟가락(스테인리스): 둥근 머리 + 긴 자루(몸 z 축 쪽)
    const head = tint(new THREE.SphereGeometry(0.02, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), c).scale(0.85, 0.3, 1.25).translate(0, 0.003, 0.058);
    const stem = tint(new THREE.BoxGeometry(0.009, 0.0035, 0.13), c).rotateX(-0.06).translate(0, 0.001, -0.022);
    return join([head, stem]);
  }
  // 젓가락 한 벌(스테인리스, 끝이 가늘어짐)
  const stick = (dx: number) => tint(new THREE.CylinderGeometry(0.0018, 0.0028, 0.21, 6), c).rotateX(Math.PI / 2).translate(dx, 0, 0);
  return join([stick(-0.005), stick(0.005)]);
}

/** 깨지는 그릇은 원래 모양을 잘라 조각(catShatter) — 모델로 쓸 메시 */
export function dishModel(geo: THREE.BufferGeometry) {
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22 }));
}

/** 2 L 생수병(꼭짓점 색 4, a = 거칠기 · 원점 = 몸 가운데): 맑은 물빛 몸 · 손잡이 홈 · 글자 없는 연두 띠 · 파란 뚜껑 */
export const BIG_BOTTLE = { r: 0.048, h: 0.31 };
export function bigBottleGeo() {
  const r = BIG_BOTTLE.r, h = BIG_BOTTLE.h;
  const ring = (pts: [number, number][], c: number, rough: number) => {
    const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y - h / 2)), 10).toNonIndexed();
    const n = g.getAttribute('position').count, col = new Float32Array(n * 4), cc = new THREE.Color(c);
    for (let i = 0; i < n; i++) { col[i * 4] = cc.r; col[i * 4 + 1] = cc.g; col[i * 4 + 2] = cc.b; col[i * 4 + 3] = rough; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.deleteAttribute('uv');
    return g;
  };
  const W = 0xbcdde8; // 맑은 물빛(불투명 — 우유병처럼 하얗지 않게 조금 푸르게)
  return join([
    ring([[0, 0], [r * 0.8, 0], [r, 0.014], [r, 0.1], [r * 0.9, 0.115], [r, 0.13]], W, 0.1), // 몸 아래 + 손잡이 홈
    ring([[r * 1.01, 0.13], [r * 1.01, 0.19]], 0x8fc39a, 0.5), // 띠(글자 없음)
    ring([[r, 0.19], [r, 0.215], [r * 0.55, 0.27], [0.015, 0.282]], W, 0.1), // 어깨
    ring([[0.016, 0.282], [0.016, h], [0, h]], 0x3f7fc0, 0.5), // 뚜껑
  ]);
}
