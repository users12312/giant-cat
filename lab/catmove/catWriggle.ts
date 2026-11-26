// 아빠 품에서 버둥거리기(11-26 사장님 '잡혀도 뿌리칠 수 있게'): 안겨 있는 동안 스페이스(폰 [점프]) 연타 · 방향키 좌우(조이스틱 좌우) 번갈아 → 버둥 게이지가 참.
// 잠깐(idle 초) 안 누르면 천천히 줄어듦. 가득 차면 full(빠져나오기·뛰어내리기는 lab/house/catEscape.ts 가 정함).
// 몸짓(누를수록 세짐): 몸통을 앞뒤 축으로 비틀고(가슴은 반대로) · 네 다리 번갈아 버둥 · 꼬리 좌우로 휘두름 · 고개를 젖혀 두리번.
// 뼈는 catHeld 가 안긴 자세 뒤에 돌리고, 다음 화면 동작 전에 되돌림(catHeld DANGLE). 숫자 HOUSE_HUMAN.wriggle
import * as THREE from 'three';
import { HOUSE_HUMAN } from '../../shared/rules/house';
import { rotateWorld } from './catIk';
import type { PadState } from './catInput';

const W = HOUSE_HUMAN.wriggle;
/** 버둥 몸짓이 돌리는 뼈(catHeld 가 되돌림 목록에 더함) */
export const WRIGGLE_BONES = ['spine1', 'chest', 'neck', 'head', 'forearm_L', 'forearm_R', 'shin_L', 'shin_R', 'tail2', 'tail4'];

export function createWriggle(bones: Map<string, THREE.Bone>) {
  const B = (n: string) => bones.get(n);
  const q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  const turn = (n: string, axis: THREE.Vector3, a: number) => { const b = B(n); if (b && Math.abs(a) > 1e-4) rotateWorld(b, q.setFromAxisAngle(axis, a)); };
  let gauge = 0, act = 0, ph = 0, idle = 99, lastX = 0, presses = 0;
  return {
    /** 가득 차기까지 누름 수(밖에서 단계마다 넣음) */
    need: W.need[0] as number,
    /** 지금 뿌리칠 수 있나(아빠가 안아 가는 중) — false 면 게이지 0 */
    on: false,
    get gauge() { return gauge; },
    /** 버둥 세기 0~1(누른 직후 크고 곧 가라앉음) — 아빠 팔 흔들림에도 씀 */
    get act() { return act; },
    get full() { return gauge >= 1; },
    get presses() { return presses; },
    reset() { gauge = act = 0; idle = 99; lastX = 0; presses = 0; },
    /** 이번 화면 입력: 점프 누름 한 번 = 1 · 좌우가 반대쪽으로 바뀔 때 = 1(같은 쪽을 다시 눌러선 안 셈) */
    input(p: PadState, dt: number) {
      act *= Math.exp(-dt * W.calm);
      if (!this.on) { gauge = 0; lastX = 0; return; }
      let n = p.jump ? 1 : 0;
      const sx = p.x > W.axis ? 1 : p.x < -W.axis ? -1 : 0;
      if (sx && sx !== lastX) { n++; lastX = sx; }
      if (n) { gauge = Math.min(1, gauge + n / Math.max(1, this.need)); act = Math.min(1, act + W.kick * n); idle = 0; presses += n; }
      else { idle += dt; if (idle > W.idle) gauge = Math.max(0, gauge - W.decay * dt); }
      ph += dt * W.hz * Math.PI * 2 * (0.6 + act);
    },
    /** 안긴 자세 위에 버둥 몸짓(L = 고양이 왼쪽 · F = 앞, 세계) */
    pose(L: THREE.Vector3, F: THREE.Vector3) {
      const a = act;
      if (a < 0.01) return;
      const s = Math.sin(ph), c = Math.cos(ph), s2 = Math.sin(ph * 0.7);
      turn('spine1', F, 0.32 * a * s); turn('chest', F, -0.42 * a * s); turn('spine1', UP, 0.18 * a * c); // 몸통 비틀기(엉덩이·가슴 반대로)
      turn('neck', L, -0.35 * a * (0.6 + 0.4 * c)); turn('head', UP, 0.5 * a * s2); // 고개를 젖혀 두리번
      turn('upperarm_L', L, 0.9 * a * s); turn('upperarm_R', L, -0.9 * a * s); // 앞다리 번갈아 허우적
      turn('forearm_L', L, -0.6 * a * (0.5 + 0.5 * c)); turn('forearm_R', L, -0.6 * a * (0.5 - 0.5 * c));
      turn('thigh_L', L, -0.8 * a * c); turn('thigh_R', L, 0.8 * a * c); // 뒷다리 번갈아 차기
      turn('shin_L', L, 0.5 * a * (0.5 + 0.5 * s)); turn('shin_R', L, 0.5 * a * (0.5 - 0.5 * s));
      turn('tail1', L, 0.55 * a); turn('tail1', UP, 1.1 * a * s2); turn('tail2', UP, 0.5 * a * Math.sin(ph * 0.7 - 0.7)); turn('tail4', UP, 0.4 * a * Math.sin(ph * 0.7 - 1.4)); // 꼬리 치켜 휘두름
    },
  };
}
export type Wriggle = ReturnType<typeof createWriggle>;
