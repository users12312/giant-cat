// 걸어 들어가는 광산(코드로 만든 것, 외부 모델 없음).
// 로컬 좌표: 입구 = 원점(+z 를 바라봄), 갱도는 -z 로 약 35m 내려가 깊이 7m 의 둥근 방 3개(반지름 11m, 통로로 한 줄)로 이어진다.
// 방 1 돌·구리(주황 등불빛) · 방 2 금(금빛) · 방 3 다이아(하늘빛). 자리·걷는 범위는 shared/mineShape.ts(서버와 같은 표).
// 그리기: 바깥(조명 받음) 1 + 굴 안(빛 구움) 1 + 빛무리 1 + 광석 4종 인스턴스 4 = 7번.
//
// 쓰는 법:
//   const mine = buildMine(); scene.add(mine.group);   // 위치·회전은 group 에
//   mine.groundY(x, z)      → 굴 안 바닥 높이, 밖이면 null(로컬 좌표)
//   mine.clampInside(pos)   → 벽·산을 뚫지 않게 밀어냄(로컬). 매 프레임 이동 뒤에
//   mine.fitCamera(head, cam) → 굴 안에서 카메라가 벽 밖·천장 위로 못 나가게(로컬)
//   mine.ores.setVisible(i, false) / setScale(i, 0.85) → oreSpots[i] 캐면 숨기기, 맞을 때 찌그러짐
import * as THREE from 'three';
import { SOFT, softSolid } from '../soft';
import { Bag, bake, bakedMat, haloMat, Glow } from './kit';
import { MINE, ROOMS, FOOTPRINT, floorAt, inside, groundY, clampInside, fitCamera, ceilingY, inRock } from './layout';
import { buildShell } from './shell';
import { buildTunnel, buildRooms, oreSpots, Blocker, OreSpot } from './interior';
import { buildEntrance } from './entrance';
import { rails, Bags } from './props';
import { createOreField, oreAssets, ORE_TYPES, ORE_RADIUS, OreType } from './ores';

export { MINE, ROOMS, FOOTPRINT, ORE_TYPES, ORE_RADIUS, oreAssets, createOreField };
export { nearRoom } from './layout';
export type { OreType, OreSpot, Blocker };

export interface Mine {
  group: THREE.Group;
  groundY(x: number, z: number): number | null;
  ceilingY(x: number, z: number): number;
  inside(x: number, z: number): boolean;
  inRock(x: number, z: number): boolean;
  clampInside(pos: THREE.Vector3, r?: number): boolean;
  fitCamera(head: THREE.Vector3, cam: THREE.Vector3, margin?: number): void;
  blockers: Blocker[];
  oreSpots: OreSpot[];
  ores: ReturnType<typeof createOreField>;
  entrance: THREE.Vector3;
  entranceDir: THREE.Vector3;
  /** 굴 안 점 조명(광부처럼 장면 조명을 받는 것을 따뜻하게). 필요 없으면 지워도 된다 */
  lights: THREE.PointLight[];
  stats: { tris: number; drawCalls: number };
}

export function buildMine(opts: { pointLights?: boolean } = {}): Mine {
  const group = new THREE.Group();
  group.name = 'mine';
  const inner = new Bag(), out = new Bag();
  const B: Bags = { s: inner, g: inner, h: new Bag(), lights: [] as Glow[] };
  const blockers: Blocker[] = [];

  buildShell(inner);
  buildTunnel(B, blockers);
  buildRooms(B, blockers);
  rails((z) => (z > 0.3 ? out : inner), MINE.RAIL_X, 9, -41.2);
  buildEntrance(out, B, blockers);

  // 굴 안 빛 굽기: 기본 밝기 = 입구 햇빛 + 위쪽 어둡게 + 은은한 윗빛. 색은 방마다(통로 가운데에서 다음 방 색으로 넘어감)
  const key = new THREE.Vector3(0.3, 0.8, 0.5).normalize();
  const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const caveZ = MINE.ZEND;
  const innerGeo = bake(inner.merge(), B.lights, (p, n) => {
    const h = p.y - floorAt(p.z);
    const cave = p.z < caveZ;
    let a = 0.33 + 0.15 * Math.max(0, n.dot(key)) + 0.05 * n.y;
    a *= 1 - (cave ? 0.5 * sm(2.5, 10, h) : 0.3 * sm(2, 5.2, h));
    a += 0.4 * sm(-7, 0.5, p.z) * (0.6 + 0.4 * Math.max(0, n.z + n.y * 0.5));
    if (cave) a *= 0.8;
    return a;
  }, roomTint);
  const innerMesh = new THREE.Mesh(innerGeo, bakedMat());
  innerMesh.name = 'mine-inner';
  const outMesh = new THREE.Mesh(out.merge(), SOFT ? softSolid() : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); // ?soft=1 시험
  outMesh.geometry.deleteAttribute('glow');
  outMesh.name = 'mine-outside';
  outMesh.receiveShadow = true;
  const haloMesh = new THREE.Mesh(B.h.merge(), haloMat());
  haloMesh.geometry.deleteAttribute('glow');
  haloMesh.name = 'mine-halo';
  haloMesh.renderOrder = 2;
  group.add(innerMesh, outMesh, haloMesh);

  const spots = oreSpots();
  const ores = createOreField(spots);
  group.add(ores.group);
  for (const s of spots) blockers.push({ x: s.pos.x, z: s.pos.z, r: ORE_RADIUS * 0.8 });

  const lights: THREE.PointLight[] = [];
  if (opts.pointLights !== false) {
    // 방마다 하나씩(예전과 같은 3개). 맵에서는 끈다(createMineArea → pointLights: false)
    for (const [x, y, z, c, i] of [[0, -MINE.D + 6, ROOMS[0].z, 0xffb070, 55], [0, -MINE.D + 6, ROOMS[1].z, 0xffd27a, 45], [0, -MINE.D + 5, ROOMS[2].z, 0x9fe8ff, 45]] as const) {
      const l = new THREE.PointLight(c, i, 20, 1.6);
      l.position.set(x, y, z);
      lights.push(l); group.add(l);
    }
  }

  const tris = [innerMesh, outMesh, haloMesh].reduce((s, m) => s + m.geometry.attributes.position.count / 3, 0);
  const oreTris = spots.reduce((s, sp) => s + oreAssets().geo[sp.type].attributes.position.count / 3, 0);
  return {
    group,
    groundY: (x, z) => groundY(x, z),
    ceilingY, inside, inRock, clampInside, fitCamera,
    blockers, oreSpots: spots, ores,
    entrance: new THREE.Vector3(0, 0, 0),
    entranceDir: new THREE.Vector3(0, 0, 1),
    lights,
    stats: { tris: Math.round(tris + oreTris), drawCalls: 3 + ORE_TYPES.length },
  };
}

/** 방마다 굽는 기본 빛 색: 갱도 = 살짝 푸른 흰색, 방 1 주황 등불빛 · 방 2 금빛 · 방 3 하늘빛 */
const TUNNEL_TINT = new THREE.Color(0.94, 0.92, 1.0);
const ROOM_TINT = [new THREE.Color(1.1, 0.86, 0.66), new THREE.Color(1.14, 1.06, 0.5), new THREE.Color(0.6, 0.86, 1.26)];
function roomTint(p: THREE.Vector3, out: THREE.Color) {
  const z = p.z, sm = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  const e0 = ROOMS[0].z + ROOMS[0].r;
  if (z > e0 - 3) { out.copy(TUNNEL_TINT).lerp(ROOM_TINT[0], sm((e0 + 5 - z) / 8)); return; }
  for (let i = 0; i + 1 < ROOMS.length; i++) {
    const a = ROOMS[i].z, b = ROOMS[i + 1].z;
    if (z > b) { const u = (a - z) / (a - b); out.copy(ROOM_TINT[i]).lerp(ROOM_TINT[i + 1], sm((u - 0.38) / 0.24)); return; }
  }
  out.copy(ROOM_TINT[ROOMS.length - 1]);
}
