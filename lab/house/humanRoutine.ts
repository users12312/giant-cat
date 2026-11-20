// 집사 일과(거실 안에서 돌기): 소파에서 폰 보기 → 창가에 서서 밖 보기(가끔 통화) → 화분 물 주기 → 소파 → 거실장 정리 → …
// 자리 = three 좌표(m). 소파 앞은 길 칸이 막혀 있어 approach 까지 길로 가고 final 로 곧장 들어감.
import * as THREE from 'three';
import { HOUSE_HUMAN as H } from '../../shared/rules/house';
import type { HumanBody } from './humanBody';
import type { Steps, Step } from './humanSteps';
import type { V2 } from './humanNav';

export const SPOTS = {
  sofa: { approach: { x: 0.78, z: 1.12 }, final: { x: 0.78, z: 1.32 }, yaw: Math.PI },
  window: { at: { x: -2.05, z: 0.35 }, yaw: -Math.PI / 2, view: new THREE.Vector3(-4.5, 1.35, 0.1) },
  plant: { at: { x: -1.74, z: -1.6 }, pot: new THREE.Vector3(-2.2, 0.38, -2.05) },
  tv: { at: { x: 0.45, z: -1.52 }, yaw: Math.PI, look: new THREE.Vector3(0.6, 0.45, -2.2) },
} as const;

const rand = (r: readonly [number, number]) => r[0] + Math.random() * (r[1] - r[0]);
const yawTo = (a: V2, b: { x: number; z: number }) => Math.atan2(b.x - a.x, b.z - a.z);

/** 소파에 앉아 폰 보기: 두 손을 가슴 앞 폰으로(팔 뻗기), 고개 숙여 봄 */
function phoneSit(S: Steps, body: HumanBody, setPhone: (v: boolean) => void): Step {
  const r = body.root, f = new THREE.Vector3(), side = new THREE.Vector3(), p = new THREE.Vector3();
  let t = 0;
  return S.anim('Sitting_Idle_Loop', {
    secs: rand(H.routine.sit), fade: 0.4, prop: 'phone',
    each: (_ct, dt) => {
      t += dt;
      setPhone(true);
      const y = r.rotation.y;
      f.set(Math.sin(y), 0, Math.cos(y)); side.set(Math.cos(y), 0, -Math.sin(y)); // side = 왼쪽
      // 폰 자리: 가슴 앞 아래(가끔 엄지로 넘기듯 살짝 움직임)
      p.copy(r.position).addScaledVector(f, 0.04).setY(0.78 + H.clip.seatDrop + Math.sin(t * 0.7) * 0.01);
      const w = Math.min(1, t / 0.6);
      body.reach('L', p.clone().addScaledVector(side, 0.045).setY(p.y - 0.02), p.clone().addScaledVector(side, 0.45).addScaledVector(f, -0.25).setY(0.45), w);
      body.reach('R', p.clone().addScaledVector(side, -0.04).setY(p.y - 0.025), p.clone().addScaledVector(side, -0.45).addScaledVector(f, -0.25).setY(0.45), w);
      body.lookAt(p, 0.95 * w);
    },
    end: () => { setPhone(false); body.reach('L', null); body.reach('R', null); body.lookAt(null); },
  });
}

/** n 번째 일과 한 묶음 */
export function routineTask(n: number, S: Steps, body: HumanBody, o: { setPhone: (v: boolean) => void; sitOnSofa: () => Step[] }): Step[] {
  const kind = ['sofa', 'window', 'plant', 'sofa', 'tv'][n % 5];
  if (kind === 'sofa') {
    // 빈 칸을 골라 앉음(앉는 면 위 물건은 피하거나 팔걸이로 치움, humanScenes.sitOnSofa)
    return [...o.sitOnSofa(), phoneSit(S, body, o.setPhone), S.standUp()];
  }
  if (kind === 'window') {
    const s = SPOTS.window;
    const talk = Math.random() < 0.4;
    return [S.go(s.at, { face: s.yaw }),
      talk ? S.anim('Idle_TalkingPhone_Loop', { secs: rand(H.routine.window) + 2, prop: 'phoneEar', fade: 0.4 })
        : S.anim('Idle_Loop', { secs: rand(H.routine.window), each: () => { body.lookAt(s.view, 0.8); }, end: () => body.lookAt(null) })];
  }
  if (kind === 'plant') {
    const s = SPOTS.plant;
    return [S.go(s.at, { face: yawTo(s.at, s.pot) }), S.anim('Farm_Watering', { prop: 'can', fade: 0.35, each: () => { body.lookAt(s.pot, 0.5); }, end: () => body.lookAt(null) })];
  }
  const s = SPOTS.tv;
  return [S.go(s.at, { face: s.yaw }), S.anim('Interact', { fade: 0.35 }),
    S.anim('Idle_Loop', { secs: 1.6, each: () => { body.lookAt(s.look, 0.6); }, end: () => body.lookAt(null) })];
}
