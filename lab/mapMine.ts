// 맵 속 광산: 광산 모델을 맵에 놓고, 세계 ↔ 광산 로컬 좌표·바닥 높이·이동 막기·카메라를 맡는다.
// 광산 로컬: 입구 = 원점, +z = 바깥, 굴은 -z. 한 맵 대결: 입구는 걷는 땅 북쪽 (0,-34), 돌림 0 → 로컬 +z = 세계 +z(남쪽, 마을 쪽), 굴은 북쪽.
// 자리·돌림은 shared/mapPoints.ts MINE(mapMineXf.ts 가 읽음). 광산은 이미 실제 m 단위라 맵 배율(K) 그룹이 아니라 scene 에 바로 넣는다.
import * as THREE from 'three';
import { buildMine, FOOTPRINT, MINE, ROOMS, nearRoom } from '../src/world/mine/index';
import type { Mine } from '../src/world/mine/index';
import { getKit } from '../src/miner/parts/kit';
import { MINE_ROT, mineToLocal, mineToWorld } from './mapMineXf';
import type { XZ } from './mapMineXf';
import { chunkMine } from './mapMineCull';

export type { XZ };
export interface MineArea {
  mine: Mine;
  /** 산이 땅을 덮는 둘레(세계 x,z). 맵 땅에 이 모양 구멍을 낸다 */
  footprint: [number, number][];
  toLocal(x: number, z: number, out?: XZ): XZ;
  toWorld(lx: number, lz: number, out?: XZ): XZ;
  /** 굴 안 바닥 높이(세계 좌표를 넣는다). 굴 밖이면 null */
  groundY(x: number, z: number): number | null;
  /** 굴 안이거나 입구 문턱이면 true (걷는 땅 북쪽 끝을 넘어도 되는 곳) */
  open(x: number, z: number): boolean;
  /** 굴 깊은 곳(조명을 줄일 곳) */
  deep(x: number, z: number): boolean;
  /** 입구 근처·굴 안이면 로컬에서 벽·산·소품 막기를 적용하고 true. 멀면 건드리지 않고 false */
  constrain(pos: THREE.Vector3, r?: number): boolean;
  /** 굴 안에서 카메라가 벽·천장 밖으로 안 나가게(세계 좌표 그대로 넣는다) */
  fitCamera(head: THREE.Vector3, cam: THREE.Vector3): void;
  /** 굴 안 from → to 사이에 거쳐 갈 방 가운데들(세계, 끝 to 는 뺌). 방이 같거나 둘 다 갱도면 빈 배열. 통로 벽에 끼지 않게(혼자 모드 NPC) */
  path(from: XZ, to: XZ): THREE.Vector3[];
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
  chunkMine(mine); // 그리기만 z 띠로 나눔(화면 밖 띠는 안 그림, 굴 안쪽·산 몸통은 mapLab 이 켜고 끔)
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
      return mine.inside(l.x, l.z) || (Math.abs(l.x) < MINE.HW + 1 && l.z < 3 && l.z > -1);
    },
    deep(x, z) { const l = toLocal(x, z, _a); return l.z < -4 && mine.inside(l.x, l.z); },
    constrain(pos, r = 0.5) {
      const l = toLocal(pos.x, pos.z, _a);
      if (Math.abs(l.x) > 32 || l.z > 12 || l.z < -126) return false; // 방 3 뒷벽(로컬 z 약 -110)까지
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
    path(from, to) {
      const room = (p: XZ) => { const l = toLocal(p.x, p.z, _a); return l.z > ROOMS[0].z + ROOMS[0].r ? -1 : nearRoom(l.z); };
      const a = room(from), b = room(to), out: THREE.Vector3[] = [];
      if (a === b) return out;
      const s0 = Math.max(a, 0), s1 = Math.max(b, 0), st = s0 <= s1 ? 1 : -1;
      for (let i = s0; i !== s1 + st; i += st) { const w = toWorld(0, ROOMS[i].z); out.push(new THREE.Vector3(w.x, 0, w.z)); }
      return out;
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
