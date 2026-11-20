// 집고양이 놀이 방(시험용): 실제 치수 가구 상자 몇 개 + 물건 자리. 거실 견본(lab/house)이 들어오면 이 파일 대신 그 방의 상자를 쓴다.
// 치수(사장님 11-19): 식탁 0.75 m · 소파 앉는 면 0.42 m · 등받이 0.85 m · TV장 0.45 m. 방 5 × 4.4 m, 천장 2.4 m.
import * as THREE from 'three';
import type { HouseWorld, Solid } from '../../shared/houseWorld';

const S = (name: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): Solid => ({ name, x0, x1, z0, z1, y0, y1 });

export function playWorld(): HouseWorld {
  const solids: Solid[] = [
    // 소파(서쪽 벽): 앉는 면 · 등받이 · 팔걸이 둘
    S('sofa', -2.22, -1.70, -0.95, 0.95, 0, 0.42),
    S('sofaBack', -2.50, -2.22, -0.95, 0.95, 0, 0.85),
    S('sofaArm', -2.50, -1.70, -1.13, -0.95, 0, 0.58),
    S('sofaArm', -2.50, -1.70, 0.95, 1.13, 0, 0.58),
    // 식탁: 윗판(밑은 지나다님) + 다리 넷
    S('table', 0.05, 1.15, -1.35, -0.55, 0.72, 0.75),
    ...[[0.05, -1.35], [1.10, -1.35], [0.05, -0.60], [1.10, -0.60]].map(([x, z]) => S('leg', x, x + 0.05, z, z + 0.05, 0, 0.72)),
    // TV장(동쪽 벽) + TV
    S('tvStand', 2.02, 2.48, -0.85, 0.85, 0, 0.45),
    S('tv', 2.33, 2.41, -0.55, 0.55, 0.45, 1.05),
    // 택배 상자
    S('box', -0.85, -0.42, 1.30, 1.62, 0, 0.30),
  ];
  return { solids, x0: -2.5, x1: 2.5, z0: -2.2, z1: 2.2, ceil: 2.4 };
}

/** 물건 처음 자리 [id, 종류, x, z, 방향] */
export const PLAY_PROPS: [string, 'cup' | 'remote' | 'ball', number, number, number][] = [
  ['cup1', 'cup', 0.16, -0.78, 0.4],
  ['remote1', 'remote', 0.70, -0.68, 1.2],
  ['ball1', 'ball', -0.45, 0.35, 0],
  ['remote2', 'remote', -1.92, 0.45, 0.2],
  ['ball2', 'ball', -1.98, -0.45, 0],
  ['cup2', 'cup', 2.12, -0.55, 1.0],
  ['ball3', 'ball', 2.14, 0.40, 0],
];

const COLOR: Record<string, number> = {
  sofa: 0x7f9f8c, sofaBack: 0x739380, sofaArm: 0x6f8f7c, table: 0x9a6a45, leg: 0x8a5d3b, tvStand: 0xe9dcc6, tv: 0x26282e, box: 0xc79c66,
};

function rounded(w: number, h: number, d: number, r: number) {
  // 모서리를 조금 깎은 상자(둥근 느낌, 삼각형 적게)
  const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const sx = Math.sign(v.x), sy = Math.sign(v.y), sz = Math.sign(v.z);
    const ax = Math.abs(v.x) > w / 2 - 1e-4, ay = Math.abs(v.y) > h / 2 - 1e-4, az = Math.abs(v.z) > d / 2 - 1e-4;
    if ((ax ? 1 : 0) + (ay ? 1 : 0) + (az ? 1 : 0) >= 2) {
      if (ax) v.x -= sx * r * 0.5; if (ay) v.y -= sy * r * 0.5; if (az) v.z -= sz * r * 0.5;
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function buildPlayRoom(scene: THREE.Scene, w: HouseWorld) {
  const mat = (c: number, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const W = w.x1 - w.x0, D = w.z1 - w.z0;
  // 마루: 판자 줄이 보이게(발 미끄러짐 확인용)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0xd2a679, 0.8));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xbb8f63 });
  const lines = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.006, D), lineMat, 40);
  const m4 = new THREE.Matrix4(), rx = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  for (let i = 0; i < 40; i++) lines.setMatrixAt(i, m4.makeTranslation(w.x0 + 0.06 + i * 0.125, 0.0015, 0).multiply(rx));
  scene.add(lines);
  const rug = new THREE.Mesh(new THREE.CircleGeometry(0.95, 40), mat(0xe8c9a8, 1));
  rug.rotation.x = -Math.PI / 2; rug.position.set(-0.55, 0.003, 0.2); rug.receiveShadow = true; scene.add(rug);
  // 벽 넷(안쪽 면만) + 걸레받이
  const wallMat = mat(0xf2e8d8, 1);
  const walls: [number, number, number, number, number][] = [
    [0, 1.2, w.z0, 0, W], [0, 1.2, w.z1, Math.PI, W], [w.x0, 1.2, 0, Math.PI / 2, D], [w.x1, 1.2, 0, -Math.PI / 2, D],
  ];
  for (const [x, y, z, ry, len] of walls) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.4), wallMat);
    m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m);
    const b = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.015), mat(0xffffff, 0.6));
    b.position.set(x, 0.04, z); b.rotation.y = ry; b.translateZ(0.008); scene.add(b);
  }
  for (const s of w.solids) {
    const sw = s.x1 - s.x0, sh = s.y1 - s.y0, sd = s.z1 - s.z0;
    const soft = s.name?.startsWith('sofa');
    const m = new THREE.Mesh(rounded(sw, sh, sd, soft ? 0.06 : 0.012), mat(COLOR[s.name ?? ''] ?? 0xcccccc, soft ? 0.95 : 0.6));
    m.position.set((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, (s.z0 + s.z1) / 2);
    m.castShadow = s.name !== 'tv'; m.receiveShadow = true;
    scene.add(m);
  }
  // TV 화면(살짝 빛남)
  const tv = w.solids.find((s) => s.name === 'tv');
  if (tv) {
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(tv.z1 - tv.z0 - 0.04, tv.y1 - tv.y0 - 0.06), new THREE.MeshStandardMaterial({ color: 0x1d2a38, roughness: 0.2, emissive: 0x0b1420 }));
    scr.position.set(tv.x0 - 0.002, (tv.y0 + tv.y1) / 2, (tv.z0 + tv.z1) / 2); scr.rotation.y = -Math.PI / 2; scene.add(scr);
  }
}
