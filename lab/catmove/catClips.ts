// 집고양이 동작 시험장: 한 바퀴 시간표(순수 계산). 시각 t 를 주면 뿌리 위치·동작별 (시간, 무게)·단계 이름을 돌려준다.
// 동작 박자(프레임)는 tools/blender/clips_house.py 와 같아야 한다(30fps).
//   jump_takeoff 0~32(32 = 뒷발끝이 땅을 떠남) → jump_air 0~24(체공 시간에 맞춰 늘임) → jump_land 0~31(0 = 앞발 닿음)
import * as THREE from 'three';
import type { CatAction } from '../../src/cat/cat';

export const FPS = 30;
export const LEN = { takeoff: 32 / FPS, air: 24 / FPS, land: 31 / FPS, swipe: 129 / FPS };
export const G = 9.81;

/** 모든 길이는 m. 고양이는 +z 를 봄(왼쪽 = +x) */
export interface Layout {
  H: number;          // 올라갈 높이(식탁 0.75, 소파 등받이 0.9)
  clear: number;      // 꼭대기에서 앞발이 윗면보다 얼마나 위로 지나가나
  x: number;          // 고양이가 다니는 x
  startZ: number; takeoffZ: number; landZ: number;
  walkSpeed: number;  // 걷기 동작이 발 안 미끄러지는 속도
}

export interface Pose { a: CatAction; t: number; w: number }
export interface Frame { root: THREE.Vector3; poses: Pose[]; phase: string; seg: number; local: number }

interface Seg { name: string; dur: number; fade: number; clip: (u: number) => Pose; root: (u: number, out: THREE.Vector3) => void }

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export function ballistic(L: Layout) {
  const apex = L.H + L.clear;
  const vy = Math.sqrt(2 * G * apex);
  const tUp = vy / G, tDown = Math.sqrt(2 * L.clear / G);
  const T = tUp + tDown;
  const vz = (L.landZ - L.takeoffZ) / T;
  return { vy, vz, T, tUp };
}

export function makeTimeline(L: Layout) {
  const fly = ballistic(L);
  const settle = 0.5, settleFade = 0.35;
  const stopZ = L.takeoffZ - 0.5 * L.walkSpeed * settleFade;
  const walkDur = (stopZ - L.startZ) / L.walkSpeed;
  const fixed = (z: number, y = 0) => (_u: number, o: THREE.Vector3) => o.set(L.x, y, z);
  const segs: Seg[] = [
    { name: '걷기', dur: walkDur, fade: 0, clip: (u) => ({ a: 'walk', t: u, w: 1 }), root: (u, o) => o.set(L.x, 0, L.startZ + L.walkSpeed * u) },
    { name: '멈춤', dur: settle, fade: settleFade, clip: (u) => ({ a: 'idle', t: u, w: 1 }),
      root: (u, o) => { const f = Math.min(u, settleFade); o.set(L.x, 0, stopZ + L.walkSpeed * (f - f * f / (2 * settleFade))); } },
    { name: '도약', dur: LEN.takeoff, fade: 0.2, clip: (u) => ({ a: 'jump_takeoff', t: u, w: 1 }), root: fixed(L.takeoffZ) },
    { name: '공중', dur: fly.T, fade: 0, clip: (u) => ({ a: 'jump_air', t: (u / fly.T) * LEN.air, w: 1 }),
      root: (u, o) => o.set(L.x, fly.vy * u - 0.5 * G * u * u, L.takeoffZ + fly.vz * u) },
    { name: '착지', dur: LEN.land, fade: 0, clip: (u) => ({ a: 'jump_land', t: u, w: 1 }), root: fixed(L.landZ, L.H) },
    { name: '살핌', dur: 0.8, fade: 0.3, clip: (u) => ({ a: 'idle', t: u, w: 1 }), root: fixed(L.landZ, L.H) },
    { name: '쳐내기', dur: LEN.swipe, fade: 0.3, clip: (u) => ({ a: 'paw_swipe', t: u, w: 1 }), root: fixed(L.landZ, L.H) },
    { name: '구경', dur: 2.0, fade: 0.4, clip: (u) => ({ a: 'idle', t: u, w: 1 }), root: fixed(L.landZ, L.H) },
  ];
  const starts: number[] = [];
  let acc = 0;
  for (const s of segs) { starts.push(acc); acc += s.dur; }
  const total = acc;

  function at(t: number): Frame {
    t = Math.min(Math.max(0, t), total - 1e-6);
    let i = segs.length - 1;
    while (i > 0 && starts[i] > t) i--;
    const s = segs[i], u = t - starts[i];
    const root = new THREE.Vector3();
    s.root(u, root);
    const cur = s.clip(u);
    const poses: Pose[] = [];
    if (s.fade > 0 && u < s.fade && i > 0) {
      // 앞 단계 동작은 끝 자세(반복 동작은 계속 흐름)에서 무게만 줄어듦
      const p = segs[i - 1];
      const prev = p.clip(p.dur + (p.clip(0).a === 'walk' || p.clip(0).a === 'idle' ? u : 0));
      const w = smooth(u / s.fade);
      poses.push({ ...prev, w: 1 - w }, { ...cur, w });
    } else poses.push(cur);
    return { root, poses, phase: s.name, seg: i, local: u };
  }
  /** 단계 이름 → 시작 시각(구간 반복용) */
  const startOf = (name: string) => starts[segs.findIndex((s) => s.name === name)] ?? 0;
  return { at, total, startOf, fly, segs: segs.map((s, i) => ({ name: s.name, start: starts[i], dur: s.dur })) };
}
