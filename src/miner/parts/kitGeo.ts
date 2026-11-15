// 옛 꼬마 광부(사람) 몸 도형 두 벌: 광부 옷(miner) / 집사 옷(butler). 뼈대가 같아서 도형만 바꿔 끼우면 같은 동작으로 움직인다.
// kit.ts(가벼운 공용 값·재질)와 나눈 까닭: 게임 기본 캐릭터는 말랑이(blob.ts)라서, 이 무거운 모양 코드는 ?miner=old 일 때만 내려받는다(src/miner/avatar.ts).
import * as THREE from 'three';
import { merge, seg } from './shape';
import { buildHead, buildEyes, LAMP_LENS } from './head';
import { buildTorso, buildLeg, buildArm, buildPick } from './body';
import { buildButlerTorso, buildTails, buildButlerArm, buildButlerLeg, buildButlerHead, LANTERN } from './butler';
import { J, B, LEG_SX, bindPos } from './kit';

/** 머리 기준 랜턴 유리 · 가슴 기준 집사 등불 유리(오른쪽 엉덩이) */
export { LAMP_LENS, LANTERN };

/** 부위별 삼각형 수(확인용, 시험장 ?parts=1). 집사 옷 부위는 'b.' 로 시작 */
export const segTris: Record<string, number> = {};
function finish(parts: THREE.BufferGeometry[], names: string[], prefix: string) {
  names.forEach((n, i) => { segTris[prefix + n] = parts[i].index!.count / 3; });
  const g = merge(parts);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.17, 0), 0.32); // 곡괭이를 휘둘러도 잘리지 않게 넉넉히
  return g;
}
function buildMiner() {
  const P = bindPos();
  const parts = [
    seg(B.leg0, P[B.leg0], buildLeg(LEG_SX[0])),
    seg(B.leg1, P[B.leg1], buildLeg(LEG_SX[1])),
    seg(B.chest, P[B.chest], buildTorso()),
    seg(B.arm0, P[B.arm0], buildArm(J.hand)),
    seg(B.arm1, P[B.arm1], buildArm(J.hand)),
    seg(B.grip, P[B.grip], buildPick()),
    seg(B.head, P[B.head], buildHead()),
    seg(B.eyes, P[B.eyes], buildEyes(J.eyeY)),
  ];
  return finish(parts, ['leg0', 'leg1', 'torso', 'arm0', 'arm1', 'pick', 'head', 'eyes'], '');
}
/** 집사 옷: 같은 뼈대, 곡괭이 없음, 연미복 꼬리는 꼬리 뼈에 */
function buildButler() {
  const P = bindPos();
  const parts = [
    seg(B.leg0, P[B.leg0], buildButlerLeg(LEG_SX[0])),
    seg(B.leg1, P[B.leg1], buildButlerLeg(LEG_SX[1])),
    seg(B.chest, P[B.chest], buildButlerTorso()),
    seg(B.tails, P[B.tails], buildTails()),
    seg(B.arm0, P[B.arm0], buildButlerArm(J.hand)),
    seg(B.arm1, P[B.arm1], buildButlerArm(J.hand)),
    seg(B.head, P[B.head], buildButlerHead()),
    seg(B.eyes, P[B.eyes], buildEyes(J.eyeY)),
  ];
  return finish(parts, ['leg0', 'leg1', 'torso', 'tails', 'arm0', 'arm1', 'head', 'eyes'], 'b.');
}

let geos: { miner: THREE.BufferGeometry; butler: THREE.BufferGeometry } | null = null;
/** 옷 두 벌 도형(모든 옛 광부가 함께 씀, 처음 부를 때 한 번 만든다) */
export function minerGeos() { return (geos ??= { miner: buildMiner(), butler: buildButler() }); }
