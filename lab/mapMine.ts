// 맵 속 광산: 광산 모델을 맵에 놓고, 세계 ↔ 광산 로컬 좌표·바닥 높이·이동 막기·카메라를 맡는다.
// 광산 로컬: 입구 = 원점, +z = 바깥, 굴은 -z. 맵에서는 y축으로 90도 돌려 놓아 로컬 +z 가 세계 +x(동쪽, 광장 쪽)가 된다.
// 광산은 이미 실제 m 단위라 맵 배율(K) 그룹이 아니라 scene 에 바로 넣는다.
import * as THREE from 'three';
import { buildMine, FOOTPRINT, MINE } from '../src/world/mine/index';
import type { Mine } from '../src/world/mine/index';
import { hash } from '../src/world/mine/kit';
import { getKit } from '../src/miner/parts/kit';
import { MINE_ROT, mineToLocal, mineToWorld } from './mapMineXf';
import type { XZ } from './mapMineXf';

export type { XZ };
export interface MineArea {
  mine: Mine;
  /** 산이 땅을 덮는 둘레(세계 x,z). 맵 땅에 이 모양 구멍을 낸다 */
  footprint: [number, number][];
  toLocal(x: number, z: number, out?: XZ): XZ;
  toWorld(lx: number, lz: number, out?: XZ): XZ;
  /** 굴 안 바닥 높이(세계 좌표를 넣는다). 굴 밖이면 null */
  groundY(x: number, z: number): number | null;
  /** 굴 안이거나 입구 문턱이면 true (서쪽 경계선을 넘어도 되는 곳) */
  open(x: number, z: number): boolean;
  /** 굴 깊은 곳(조명을 줄일 곳) */
  deep(x: number, z: number): boolean;
  /** 입구 근처·굴 안이면 로컬에서 벽·산·소품 막기를 적용하고 true. 멀면 건드리지 않고 false */
  constrain(pos: THREE.Vector3, r?: number): boolean;
  /** 굴 안에서 카메라가 벽·천장 밖으로 안 나가게(세계 좌표 그대로 넣는다) */
  fitCamera(head: THREE.Vector3, cam: THREE.Vector3): void;
  /** 매 프레임 내 자리(x,z)로 부른다: 굴 깊은 곳이면 광부 스스로 밝기(kit.amb)를 올려 점 조명 대신 밝힌다 */
  caveLight(x: number, z: number, dt: number): void;
}

// 굴 안 점 조명 3개를 끈 대신 광부 스스로 밝기에 더하는 양(굴 깊은 곳에서). 화면 보고 맞출 값
const CAVE_AMB_ADD = 0.3;
const CAVE_AMB_RATE = 3; // 바뀌는 빠르기(mapLab 의 굴 안 hemi 줄이기와 같게)

/** (ox, oz) = 입구의 세계 자리 */
export function createMineArea(scene: THREE.Scene, ox: number, oz: number): MineArea {
  // 점 조명은 끈다: 빛 받는 모든 재질이 화소마다 3개를 더 계산해서(굴 안쪽은 빛을 구워 둠). 광부는 caveLight 로 보정
  const mine = buildMine({ pointLights: false });
  mine.group.position.set(ox, 0, oz);
  mine.group.rotation.y = MINE_ROT;
  scene.add(mine.group);
  const kit = getKit();
  let ambAdd = 0; // 지금 kit.amb 에 더해 둔 양(빼고 다시 더해 다른 곳이 정한 값을 지킨다)

  // 변환 식은 mapMineXf.ts 한 곳(tools/dump-ores.ts 도 같은 식으로 광석 좌표를 뽑는다)
  const toLocal = (x: number, z: number, out: XZ = { x: 0, z: 0 }): XZ => mineToLocal(ox, oz, x, z, out);
  const toWorld = (lx: number, lz: number, out: XZ = { x: 0, z: 0 }): XZ => mineToWorld(ox, oz, lx, lz, out);

  const _a: XZ = { x: 0, z: 0 };
  const _p = new THREE.Vector3(), _h = new THREE.Vector3(), _c = new THREE.Vector3();

  const footprint = FOOTPRINT.map(([x, z]) => { const w = toWorld(x, z); return [w.x, w.z] as [number, number]; });

  return {
    mine, footprint, toLocal, toWorld,
    groundY(x, z) { const l = toLocal(x, z, _a); return mine.groundY(l.x, l.z); },
    open(x, z) {
      const l = toLocal(x, z, _a);
      return mine.inside(l.x, l.z) || (Math.abs(l.x) < 4 && l.z < 3 && l.z > -1);
    },
    deep(x, z) { const l = toLocal(x, z, _a); return l.z < -4 && mine.inside(l.x, l.z); },
    constrain(pos, r = 0.5) {
      const l = toLocal(pos.x, pos.z, _a);
      if (Math.abs(l.x) > 30 || l.z > 12 || l.z < -80) return false;
      _p.set(l.x, pos.y, l.z);
      mine.clampInside(_p, r);
      for (const b of mine.blockers) {
        const dx = _p.x - b.x, dz = _p.z - b.z, d = Math.hypot(dx, dz), m = b.r + r;
        if (d < m && d > 1e-4) { _p.x = b.x + (dx / d) * m; _p.z = b.z + (dz / d) * m; }
      }
      const w = toWorld(_p.x, _p.z, _a);
      pos.x = w.x; pos.z = w.z;
      return true;
    },
    fitCamera(head, cam) {
      const lh = toLocal(head.x, head.z, _a); _h.set(lh.x, head.y, lh.z);
      const lc = toLocal(cam.x, cam.z, _a); _c.set(lc.x, cam.y, lc.z);
      mine.fitCamera(_h, _c);
      const w = toWorld(_c.x, _c.z, _a);
      cam.set(w.x, _c.y, w.z);
    },
    caveLight(x, z, dt) {
      const l = toLocal(x, z, _a);
      const want = l.z < -4 && mine.inside(l.x, l.z) ? CAVE_AMB_ADD : 0; // deep() 와 같은 기준
      const next = THREE.MathUtils.damp(ambAdd, want, CAVE_AMB_RATE, dt);
      kit.amb.value += next - ambAdd;
      ambAdd = next;
    },
  };
}

// ── 서쪽 바위 능선: 광산 산(entrance.ts 의 hill)과 같은 분홍빛 저폴리 바위 + 윗면 이끼·풀.
// 높이 격자 한 장을 한 덩어리로 만든다(그리기 1번, 삼각형 약 1천).
// 안쪽 밑단이 맵 경계선(xIn)에 닿고, 바깥으로 RIDGE_L(m) 두껍게 이어진다. 광산 산·입구 앞 바위 더미 쪽에서는 높이가 0으로 줄어 산에 겹친다.
const PINK = [0xc9a497, 0xbe988a, 0xd2b0a2, 0xb48f82, 0xc7a08f];
const MOSS = [0x93b04e, 0x7fa243, 0xa5bd5a];
const GRASS = 0x8fbf63, GRASS_D = 0x79ad57;
const RIDGE_L = 32; // 경계선에서 바깥으로 두께(m)
const PILE_HW = 12.4; // 입구 앞 바위 더미의 반폭(광산 layout 의 FRONT 끝 x)
/** 경계선에서 t m 바깥의 능선 높이: 가파른 안쪽 면 → 평평한 마루 → 바깥으로 내려감 */
const PROFILE: [number, number][] = [[0, 0], [3.2, 8], [6.4, 14.5], [12, 18.5], [20, 18], [26, 12], [32, 0]];
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function profileAt(t: number) {
  for (let k = 1; k < PROFILE.length; k++) {
    if (t <= PROFILE[k][0]) { const [t0, y0] = PROFILE[k - 1], [t1, y1] = PROFILE[k]; return y0 + ((y1 - y0) * (t - t0)) / (t1 - t0); }
  }
  return 0;
}

export interface RidgeOpt { xIn: number; zFrom: number; zTo: number; ox: number; oz: number }
/** xIn = 안쪽 밑단 x(= -MAP.halfW), zFrom~zTo = 북쪽 끝~남쪽 끝, (ox, oz) = 광산 입구 세계 자리 */
export function buildWestRidge(scene: THREE.Scene, o: RidgeOpt) {
  const { xIn, zFrom, zTo, ox, oz } = o;
  const NJ = 10, DX = RIDGE_L / NJ; // 바깥 방향 칸
  const NI = Math.ceil((zTo - zFrom) / 3.6), DZ = (zTo - zFrom) / NI; // 남북 방향 칸
  const { cz, rx, rz } = MINE.HILL;
  /** 광산 산이 x 에서 남북으로 퍼진 반폭(입구 앞은 바위 더미 폭 이상) */
  const keep = (x: number) => { const u = (x - (ox + cz)) / rz; return Math.max(rx * Math.sqrt(Math.max(0, 1 - u * u)), PILE_HW); };

  // 꼭짓점 격자 [i][j] = [x, y, z]
  const P: [number, number, number][][] = [];
  for (let i = 0; i <= NI; i++) {
    const row: [number, number, number][] = [];
    for (let j = 0; j <= NJ; j++) {
      const t = j * DX, inner = j > 0 && j < NJ;
      const x = xIn - t + (inner ? (hash(i, j, 11) - 0.5) * 1.6 : 0);
      const z = zFrom + i * DZ + (i > 0 && i < NI ? (hash(i, j, 12) - 0.5) * 1.4 : 0);
      const d = z < oz ? oz - keep(x) - z : z - (oz + keep(x)); // 산 둘레에서 바깥으로 얼마나 떨어졌나
      const nearMine = smooth(-8, 6, d); // 산 쪽으로 갈수록 0
      const ends = smooth(zFrom, zFrom + 18, z) * (1 - smooth(zTo - 18, zTo, z)); // 양끝도 0으로
      const amp = 1 + 0.14 * Math.sin(z * 0.09 + 0.5) + 0.07 * Math.sin(z * 0.23);
      const y = (profileAt(t) * amp + (hash(i, j, 13) - 0.5) * 3.2 * Math.sin((Math.PI * t) / RIDGE_L)) * nearMine * ends;
      row.push([x, Math.max(0, y), z]);
    }
    P.push(row);
  }

  const pos: number[] = [], col: number[] = [];
  const c = new THREE.Color();
  type V3 = [number, number, number];
  const tri = (a: V3, b: V3, d: V3) => {
    let e1: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2: V3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    if (e1[2] * e2[0] - e1[0] * e2[2] < 0) { [b, d] = [d, b]; [e1, e2] = [e2, e1]; } // 위를 보게 감기
    const n: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const ny = n[1] / (Math.hypot(...n) || 1);
    const cx = (a[0] + b[0] + d[0]) / 3, cz2 = (a[2] + b[2] + d[2]) / 3;
    const r = hash(Math.round(cx), Math.round(cz2), 4);
    // 광산 산과 같은 규칙: 완만한 면 = 풀, 조금 가파르면 이끼, 나머지 = 분홍 바위
    c.set(ny > 0.9 - r * 0.08 ? (r > 0.5 ? GRASS : GRASS_D) : ny > 0.8 ? MOSS[Math.floor(r * 3)] : PINK[Math.floor(r * PINK.length)]);
    for (const v of [a, b, d]) { pos.push(v[0], v[1], v[2]); col.push(c.r, c.g, c.b); }
  };
  for (let i = 0; i < NI; i++) {
    for (let j = 0; j < NJ; j++) {
      const a = P[i][j], b = P[i + 1][j], cc = P[i + 1][j + 1], d = P[i][j + 1];
      if (Math.max(a[1], b[1], cc[1], d[1]) < 0.05) continue; // 땅과 같은 높이(광산 산 앞)는 그리지 않음
      if (hash(i, j, 14) > 0.5) { tri(a, b, cc); tri(a, cc, d); } else { tri(a, b, d); tri(b, cc, d); }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals(); // 이어 붙이지 않은 삼각형이라 면마다 평평하게 보임
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  mesh.name = 'west-ridge';
  mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, tris: pos.length / 9, thickness: RIDGE_L };
}
