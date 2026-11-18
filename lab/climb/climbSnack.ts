// 간식 배달 — 간식 상태와 모양(docs/배달-설계.md 1·3장): 등에 진 간식 탑 · 발판 위 간식(판마다 같은 자리 + 떨어뜨린 것) · 날아가는 간식(줍기·떨어뜨리기·먹이기).
// 모양 = 블렌더 모델(public/models/snacks.glb, tools/blender/build_snacks.sh) 종류마다 InstancedMesh 둘(가까이 제 모양 · 멀리 가벼운 단계), 멀면 안 그림(폰 예산).
// 계산(무게·자리·굴러갈 발판)은 shared/climbSnack.ts. 숫자 RULES.climb.snack.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { SNACK_SPOTS, loadOf, type SnackKind } from '../../shared/climbSnack';
import type { ClimbWorld } from '../../shared/climbMove';
import { loadSnackModels, propMat } from './climbProps';

const S = RULES.climb.snack;
const KINDS: readonly SnackKind[] = ['basic', 'fish', 'gold'];
const NEAR = 20, FAR = 46; // 카메라에서 NEAR 안 = 제 모양, FAR 안 = 가벼운 단계, 밖 = 안 그림
const STEP = 0.27, BACK = 0.3, BASE = 0.78, SIZE = 1.05; // 등 위 탑: 한 칸 높이 · 등 뒤로 · 첫 칸 높이(m, 내 발 기준) · 간식 크기 배

interface Loose { kind: SnackKind; hold: number; born: number }
interface Fly { kind: SnackKind; a: THREE.Vector3; b: () => THREE.Vector3; t: number; dur: number; arc: number; spin: number; bounces: number; done: () => void; shrink: boolean; toStack?: boolean }

export interface ClimbSnacks {
  readonly stack: readonly SnackKind[];
  readonly load: number;
  /** 새 판: 등에 기본 간식 start 개, 발판 위 간식은 정해진 자리로 */
  reset(): void;
  /** 지나가며 줍기: 내 몸 가운데(p)가 발판 위 간식 가까이면 주움(꽉 찼으면 안 주움). 주운 종류 또는 null */
  pick(p: THREE.Vector3, world: ClimbWorld): SnackKind | null;
  /** 떨어짐: 맨 위 간식 하나가 from 에서 굴러 발판 hold 위로(통통 튀며). 떨어뜨린 게 없으면 false */
  drop(from: THREE.Vector3, hold: number, world: ClimbWorld): boolean;
  /** 먹이기: 맨 위 간식 하나를 to() 로 던짐(도착하면 onIn). 남은 게 없으면 null */
  feedOne(to: () => THREE.Vector3, onIn: (k: SnackKind) => void): SnackKind | null;
  /** 매 프레임: 내 발 자리·바라보는 각·찌그러짐(내 몸과 같이) · 카메라 자리 */
  update(dt: number, t: number, me: THREE.Vector3, facing: number, squash: number, world: ClimbWorld, cam: THREE.Vector3): void;
  /** 탑을 통 튀게(주울 때·먹일 때) */
  bounce(k?: number): void;
  readonly tris: number;
}

export async function createClimbSnacks(scene: THREE.Scene): Promise<ClimbSnacks> {
  const geo = await loadSnackModels();
  const g = (n: string) => { const x = geo.get(n); if (!x) throw new Error('간식 모델 없음 ' + n); return x; };
  const mat = propMat(0.06);
  const MAXN = 16;
  const mk = (geom: THREE.BufferGeometry) => { const m = new THREE.InstancedMesh(geom, mat, MAXN); m.frustumCulled = false; m.count = 0; m.visible = false; scene.add(m); return { m, tris: (geom.index ? geom.index.count : geom.attributes.position.count) / 3, n: 0 }; };
  const view = new Map(KINDS.map((k) => [k, { hi: mk(g('sn_' + k)), lo: mk(g('sn_' + k + '_lo')) }] as const));

  const stack: SnackKind[] = [];
  let loose: Loose[] = [];
  const flies: Fly[] = [];
  let tris = 0, sq = 0, sqV = 0, sway = 0, swayV = 0, lastFacing = 0, clock = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), camAt = new THREE.Vector3();
  const topPos = new THREE.Vector3(), meAt = new THREE.Vector3();
  let meFacing = 0;
  /** 등 탑 칸 i 의 세상 자리(내 발 기준) */
  const slot = (i: number, out: THREE.Vector3) => out.set(meAt.x - Math.sin(meFacing) * BACK, meAt.y + BASE + i * STEP * (1 + sq * 0.6), meAt.z - Math.cos(meFacing) * BACK);
  const holdTop = (h: number, w: ClimbWorld, out: THREE.Vector3) => { const H = w.holds[h]; return out.set(H.x, H.y + 0.02, H.z); };

  const put = (kind: SnackKind, pos: THREE.Vector3, yaw: number, scale: number, tilt = 0, roll = 0) => {
    const d = pos.distanceTo(camAt);
    if (d > FAR) return;
    const v = view.get(kind)!, lod = d < NEAR ? v.hi : v.lo;
    if (lod.n >= MAXN) return;
    q.setFromEuler(e.set(tilt, yaw, roll));
    lod.m.setMatrixAt(lod.n++, m4.compose(pos, q, s.setScalar(scale)));
  };

  return {
    get stack() { return stack; },
    get load() { return loadOf(stack); },
    get tris() { return tris; },
    reset() {
      stack.length = 0; for (let i = 0; i < S.start; i++) stack.push('basic');
      loose = SNACK_SPOTS.filter((h) => h >= 0).map((hold) => ({ kind: 'basic' as SnackKind, hold, born: -9 }));
      flies.length = 0;
    },
    pick(me, w) {
      if (stack.length >= S.max) return null;
      for (let i = 0; i < loose.length; i++) {
        const L = loose[i]; holdTop(L.hold, w, p).y += 0.25;
        if (p.distanceTo(me) > S.pickR) continue;
        loose.splice(i, 1);
        const kind = L.kind, from = p.clone(), n = stack.length;
        stack.push(kind); // 바로 등 탑에 셈(무게도 바로), 모양은 날아와 앉음
        flies.push({ kind, a: from, b: () => slot(n, topPos), t: 0, dur: 0.28, arc: 0.9, spin: 1, bounces: 0, shrink: false, toStack: true, done: () => { sqV -= 5; } });
        return kind;
      }
      return null;
    },
    drop(from, hold, w) {
      const kind = stack.pop();
      if (!kind || hold < 0) return false;
      const rec: Loose = { kind, hold, born: clock };
      // 돌아온 깃발에서 흰 번쩍임이 걷힌 뒤(0.4초) 맨 위에서 통 떨어져 굴러감
      flies.push({ kind, a: from.clone().setY(from.y + BASE + stack.length * STEP), b: () => holdTop(hold, w, topPos), t: -0.4, dur: 1.0, arc: 2.4, spin: 3, bounces: 2, shrink: false,
        done: () => { loose.push(rec); } });
      return true;
    },
    feedOne(to, onIn) {
      const kind = stack.pop();
      if (!kind) return null;
      slot(stack.length, p);
      flies.push({ kind, a: p.clone(), b: to, t: 0, dur: 0.5, arc: 2.2, spin: 2, bounces: 0, shrink: true, done: () => onIn(kind) });
      sqV -= 7;
      return kind;
    },
    bounce(k = 1) { sqV -= 6 * k; },
    update(dt, t, me, facing, squash, w, cam) {
      clock = t; camAt.copy(cam); meAt.copy(me);
      // 탑 흔들림: 돌 때 반대로 살짝 기울었다 돌아옴(용수철) · 찌그러짐은 내 몸 + 자기 용수철
      let df = facing - lastFacing; df = Math.atan2(Math.sin(df), Math.cos(df)); lastFacing = facing; meFacing = facing;
      swayV += (-sway * 90 - swayV * 9) * dt - df * 6; sway += swayV * dt;
      sqV += (-sq * 220 - sqV * 12) * dt; sq += sqV * dt;
      const sqAll = THREE.MathUtils.clamp(sq + squash * 0.8, -0.35, 0.3);
      for (const v of view.values()) { v.hi.n = 0; v.lo.n = 0; }
      // 등 탑(날아오는 중인 칸은 빼고)
      let arriving = 0; for (const f of flies) if (f.toStack) arriving++;
      for (let i = 0; i < stack.length - arriving; i++) {
        slot(i, p); p.y = me.y + BASE + i * STEP * (1 + sqAll);
        const lean = sway * (0.25 + i * 0.12);
        p.x += Math.cos(meFacing) * lean * 0.6; p.z -= Math.sin(meFacing) * lean * 0.6;
        put(stack[i], p, meFacing + i * 0.9, SIZE * (1 - sqAll * 0.3), 0, lean * 0.6);
      }
      // 발판 위 간식: 살짝 떠서 천천히 돌고 오르내림(새로 굴러온 건 0.4초 동안 통 튀며 나타남)
      for (const L of loose) {
        holdTop(L.hold, w, p);
        const age = t - L.born, pop = age < 0.4 ? 1 + Math.sin(age / 0.4 * Math.PI) * 0.35 : 1;
        p.y += 0.18 + Math.sin(t * 2.2 + L.hold) * 0.08;
        put(L.kind, p, t * 0.8 + L.hold, SIZE * 1.15 * pop);
      }
      // 날아가는 간식
      for (let i = flies.length - 1; i >= 0; i--) {
        const f = flies[i]; f.t += dt;
        const k = Math.max(0, Math.min(1, f.t / f.dur)), b = f.b();
        let y: number;
        if (f.bounces > 0) { // 굴러떨어짐: 큰 포물선 뒤 제자리 근처에서 작게 두 번 통통
          const segs = [0.62, 0.24, 0.14]; let acc = 0, si = 0;
          while (si < segs.length - 1 && k > acc + segs[si]) acc += segs[si++];
          const u = Math.min(1, (k - acc) / segs[si]), h = f.arc * [1, 0.22, 0.08][si];
          p.lerpVectors(f.a, b, si === 0 ? u * 0.85 : si === 1 ? 0.85 + 0.09 * u : 0.94 + 0.06 * u);
          y = (si === 0 ? THREE.MathUtils.lerp(f.a.y, b.y, u) : b.y) + 4 * h * u * (1 - u);
        } else {
          p.lerpVectors(f.a, b, k);
          y = THREE.MathUtils.lerp(f.a.y, b.y, k) + 4 * f.arc * k * (1 - k);
        }
        p.y = y + (f.bounces > 0 ? 0.15 : 0);
        const sc = f.shrink ? SIZE * (1 + 2.6 * Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.5)) * (k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1) : SIZE * (f.bounces > 0 ? 1.15 : 1);
        if (sc > 0.02) put(f.kind, p, f.t * 6 * f.spin, sc, Math.sin(f.t * 9 * f.spin) * 0.6, f.t * 4 * f.spin);
        if (k >= 1) { flies.splice(i, 1); f.done(); }
      }
      tris = 0;
      for (const v of view.values()) for (const lod of [v.hi, v.lo]) {
        lod.m.count = lod.n; lod.m.visible = lod.n > 0; lod.m.instanceMatrix.needsUpdate = true; tris += lod.n * lod.tris;
      }
    },
  };
}
