// 상인 손 도구(11-26 사장님 '상인에게 맞는 걸 쥐어주고 내쫓기' — 때리지 않고 쫓아냄): 생선 = 물바가지 · 떡 = 둥근 부채 · 순찰 = 수수 빗자루.
//  모델 public/models/market-tools.glb(tools/blender/market_tools.py: 원점 = 쥐는 곳, 쓰는 끝 +y, 넓은 면 +z) — 그리기 상인마다 1번(바가지 속 물 +1).
//  평소: 바가지는 좌판 위(가게 앞 일과 중) · 부채는 오른손에 늘어뜨림 · 빗자루는 왼손에 쥐고 머리를 바닥에 끔(오른손은 통화 폰).
//  쫓아내기(toolSteps, 동작은 코드로 팔 IK + 도구 방향): 바가지 = 낮게 떠서 앞 위로 휙(물방울·바닥 물 자국) · 부채 = 가슴 앞에서 세게 세 번(바람 덩이) ·
//   빗자루 = 두 손으로 바닥을 고양이 쪽으로 두 번 쓸기(먼지). hit 비율에 onHit → merchants.ts 가 고양이를 놀라 물러나게. 숫자 RULES.houseMarket.merchant.tool
//  손이 바쁠 때(안아 들기·치우기)는 도구를 잠깐 숨김(바가지는 좌판) · 빅캣 도망(사람 조작 머리) = 그 자리에 떨어뜨림(drop).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { HumanBody } from '../house/humanBody';
import { yawTo, type Steps, type Step, type Mover } from '../house/humanSteps';
import type { IconKind } from '../house/humanIcons';
import type { MerchantFx } from './merchantFx';

export type ToolKind = 'dipper' | 'fan' | 'broom';
export type ToolRule = { kind: ToolKind; secs: number; hit: number; reach: number; out: number; hop: number };
type Src = Record<'mt_dipper' | 'mt_water' | 'mt_fan' | 'mt_broom', THREE.Object3D>; // 이름 붙은 마디(gltfpack 양자화: 속 메쉬에 크기·자리 변환이 붙어 있음)
const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
/** 쥐는 곳 → 쓰는 끝(m): 바가지 입 가운데 · 부채 날 가운데 · 빗자루 끝 */
const END = { dipper: 0.245, fan: 0.235, broom: 1.1 };

let srcP: Promise<Src | null> | null = null;
export function loadMerchantTools(base = '/models/') {
  if (!srcP) srcP = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'market-tools.glb').then((g) => {
    const out: Partial<Src> = {};
    g.scene.traverse((o) => { if (o.name in { mt_dipper: 1, mt_water: 1, mt_fan: 1, mt_broom: 1 }) out[o.name as keyof Src] = o; });
    return out.mt_dipper && out.mt_fan && out.mt_broom && out.mt_water ? (out as Src) : null;
  }).catch(() => null);
  return srcP;
}

/** 지금 이 순간 도구 자세(세계): 손(또는 at)에 쥐고 axis 쪽이 쓰는 끝, face 쪽이 넓은 면 */
export interface ToolPose { axis: THREE.Vector3; face: THREE.Vector3; at?: THREE.Vector3 }

export function createTool(kind: ToolKind, src: Src, body: HumanBody, scene: THREE.Scene, rest?: () => { pos: THREE.Vector3; axis: THREE.Vector3; face: THREE.Vector3 } | null) {
  const group = new THREE.Group();
  group.name = 'tool-' + kind;
  const mats: THREE.MeshStandardMaterial[] = [];
  const mk = (n: THREE.Object3D) => {
    const c = n.clone(true);
    c.position.set(0, 0, 0); c.quaternion.identity(); c.scale.set(1, 1, 1);
    c.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { m.material = (m.material as THREE.MeshStandardMaterial).clone(); mats.push(m.material as THREE.MeshStandardMaterial); m.castShadow = false; m.frustumCulled = false; } });
    return c;
  };
  const mesh = mk(src[kind === 'dipper' ? 'mt_dipper' : kind === 'fan' ? 'mt_fan' : 'mt_broom']);
  group.add(mesh);
  const water = kind === 'dipper' ? mk(src.mt_water) : null;
  if (water) { water.visible = false; group.add(water); }
  scene.add(group);
  const hand = kind === 'broom' ? 'L' : 'R';
  const palm = kind === 'broom' ? body.bones.palmL : body.bones.palmR, lower = kind === 'broom' ? body.bones.loL : body.bones.loR;
  const P = V(), A = V(), F = V(), X = V(), lo = V(), fwd = V(), side = V(), m4 = new THREE.Matrix4();
  const wantPos = V(), wantQ = new THREE.Quaternion(), fromPos = V(), fromQ = new THREE.Quaternion();
  let blend = 1, src0 = '', dropAt: { pos: THREE.Vector3; q: THREE.Quaternion } | null = null;

  /** 축·면으로 회전(면은 축에 직각으로 고침) */
  function orient(axis: THREE.Vector3, face: THREE.Vector3, q: THREE.Quaternion) {
    A.copy(axis).normalize();
    F.copy(face).addScaledVector(A, -face.dot(A));
    if (F.lengthSq() < 1e-6) F.set(A.y, -A.x, 0);
    F.normalize();
    X.crossVectors(A, F).normalize();
    return q.setFromRotationMatrix(m4.makeBasis(X, A, F));
  }

  const api = {
    kind, group, hand,
    /** 쫓아내기 동작이 매 화면 넣는 자세(끝나면 null) */
    pose: null as ToolPose | null,
    /** 바가지 속 물 */
    water(on: boolean) { if (water) water.visible = on; },
    /** 세계 좌표 쓰는 끝(바가지 입·부채 가운데·빗자루 끝) */
    tip: (out = V()) => out.set(0, END[kind], kind === 'dipper' ? 0.01 : 0).applyMatrix4(group.matrixWorld),
    /** 빅캣 도망: 그 자리 바닥에 떨어뜨림(reset 전까지 그대로) */
    drop() {
      if (dropAt) return;
      group.updateMatrixWorld();
      const ax = V().set(0, 1, 0).applyQuaternion(group.quaternion).setY(0);
      if (ax.lengthSq() < 1e-4) ax.set(1, 0, 0);
      const fl = Math.min(0, body.root.position.y), lift = kind === 'dipper' ? 0.07 : kind === 'fan' ? 0.006 : 0.03;
      const at = group.position.clone().setY(fl + lift);
      dropAt = { pos: at, q: orient(ax, UP, new THREE.Quaternion()) };
      api.water(false);
    },
    get dropped() { return !!dropAt; },
    reset() { dropAt = null; api.pose = null; api.water(false); blend = 1; src0 = ''; },
    /** 매 화면(body.update 뒤): busy = 손이 바쁨(숨김 · 바가지는 좌판) · atRest = 일과 중 가게 앞(바가지를 좌판에) · show = 몸이 그려짐 · near = 카메라 가까이(멀면 안 그림) */
    update(dt: number, o: { busy: boolean; atRest: boolean; show: boolean; near: boolean }) {
      let mode: string;
      const r = kind === 'dipper' && !api.pose && (o.atRest || o.busy) ? rest?.() ?? null : null;
      if (dropAt) { mode = 'drop'; wantPos.copy(dropAt.pos); wantQ.copy(dropAt.q); }
      else if (r) { mode = 'rest'; wantPos.copy(r.pos); orient(r.axis, r.face, wantQ); }
      else {
        palm.getWorldPosition(P);
        fwd.set(Math.sin(body.root.rotation.y), 0, Math.cos(body.root.rotation.y));
        side.set(-fwd.z, 0, fwd.x).multiplyScalar(hand === 'R' ? 1 : -1); // 쥔 손 바깥쪽
        if (api.pose) {
          mode = 'pose';
          orient(api.pose.axis, api.pose.face, wantQ);
          wantPos.copy(api.pose.at ?? P);
        } else if (kind === 'broom') { // 왼손에 쥐고 머리를 바닥에: 쥔 자리를 자루 따라 옮겨 끝이 바닥에 닿게
          mode = 'hand';
          A.set(0, -1, 0).addScaledVector(fwd, 0.16).addScaledVector(side, 0.12).normalize();
          const fl = Math.min(0, body.root.position.y) + 0.02;
          const s = THREE.MathUtils.clamp(END.broom - (P.y - fl) / -A.y, 0, 0.6);
          orient(A, fwd, wantQ);
          wantPos.copy(P).addScaledVector(A, -s);
        } else { // 아래팔 방향으로 늘어뜨림(넓은 면은 몸 앞쪽)
          mode = 'hand';
          lower.getWorldPosition(lo);
          A.copy(P).sub(lo).normalize().lerp(V().set(0, -1, 0), 0.3);
          orient(A, fwd, wantQ);
          wantPos.copy(P).addScaledVector(A, kind === 'fan' ? 0.03 : 0.01);
        }
      }
      if (mode !== src0) { // 자세 바뀜: 지금 자리에서 0.22초(떨어뜨림 0.4초) 동안 이어 붙임
        if (src0) { fromPos.copy(group.position); fromQ.copy(group.quaternion); blend = 0; }
        src0 = mode;
      }
      blend = Math.min(1, blend + dt / (mode === 'drop' ? 0.4 : 0.22));
      const k = THREE.MathUtils.smoothstep(blend, 0, 1);
      if (k >= 1) { group.position.copy(wantPos); group.quaternion.copy(wantQ); }
      else { group.position.lerpVectors(fromPos, wantPos, k); group.quaternion.slerpQuaternions(fromQ, wantQ, k); if (mode === 'drop') group.position.y += Math.sin(Math.PI * k) * 0.12; }
      group.visible = mode === 'drop' || (o.near && (mode === 'rest' || (o.show && !o.busy)));
    },
    /** 몸 재질과 같은 빛 탐침 */
    light(env: THREE.Texture) { for (const mm of mats) if (mm.envMap !== env) { mm.envMap = env; mm.envMapIntensity = 1; mm.needsUpdate = true; } },
    dispose() { scene.remove(group); for (const mm of mats) mm.dispose(); },
  };
  return api;
}
export type Tool = ReturnType<typeof createTool>;

// ---------- 쫓아내기 동작 ----------
type K = { u: number; h: [number, number, number]; a: [number, number, number]; f: [number, number, number]; lean: number };
/** 물바가지: 낮게 뜸(입 위) → 앞 위로 휘두름(입이 고양이 쪽) → 물이 날아감 → 앞으로 기울여 마저 쏟음 → 내림. (앞 f · 오른쪽 r · 높이 y) */
const DIPPER: K[] = [
  { u: 0.0, h: [0.2, 0.26, 0.9], a: [0.2, 0.1, -1], f: [1, 0, 0.2], lean: 0 },
  { u: 0.24, h: [-0.04, 0.36, 0.6], a: [0.6, 0.15, -0.8], f: [0.3, 0, 1], lean: -5 },
  { u: 0.36, h: [0.06, 0.34, 0.78], a: [0.8, 0.1, -0.3], f: [0.2, 0, 1], lean: -3 },
  { u: 0.42, h: [0.3, 0.24, 1.0], a: [1, 0, 0.1], f: [0, 0, 1], lean: 6 },
  { u: 0.47, h: [0.46, 0.16, 1.2], a: [0.4, 0, 1], f: [1, 0, -0.3], lean: 12 },
  { u: 0.64, h: [0.5, 0.14, 1.24], a: [0.7, 0, 0.75], f: [0.75, 0, -0.65], lean: 10 },
  { u: 1.0, h: [0.2, 0.26, 0.9], a: [0.2, 0.1, -1], f: [1, 0, 0.2], lean: 0 },
];
const sm = (x: number) => x * x * (3 - 2 * x);
function keyAt(ks: K[], u: number) {
  let i = 0;
  while (i < ks.length - 2 && u > ks[i + 1].u) i++;
  const a = ks[i], b = ks[i + 1], t = sm(THREE.MathUtils.clamp((u - a.u) / (b.u - a.u), 0, 1));
  const L = (x: number[], y: number[]) => x.map((v, j) => v + (y[j] - v) * t) as [number, number, number];
  return { h: L(a.h, b.h), a: L(a.a, b.a), f: L(a.f, b.f), lean: a.lean + (b.lean - a.lean) * t };
}

export interface ToolCtx { body: HumanBody; S: Steps; m: Mover; cat: THREE.Vector3; icon(k: IconKind, secs?: number): void }

/** 도구로 쫓아내기(고양이 쪽으로 돌며) · onHit = rule.hit 비율에 한 번(놀라 물러나게, 상인 발 자리) */
export function toolSteps(c: ToolCtx, tool: Tool, rule: ToolRule, fx: MerchantFx | null, onHit?: (at: THREE.Vector3) => void): Step[] {
  const { body, S, m, cat } = c, secs = rule.secs, kind = rule.kind;
  const Fw = V(), R = V(), sh = V(), shL = V(), tg = V(), tg2 = V(), pole = V(), ax = V(), fc = V(), P = V(), G = V(), tmp = V();
  const at = (out: THREE.Vector3, f: number, r: number, y: number) => out.copy(m.pos).addScaledVector(Fw, f).addScaledVector(R, r).setY(m.pos.y + y);
  const dirOf = (out: THREE.Vector3, v: [number, number, number]) => out.set(0, 0, 0).addScaledVector(Fw, v[0]).addScaledVector(R, v[1]).setY(v[2]);
  let fired = false, pushed = false, lastPhase = -1, dustT = 0, stroke = -1;
  c.icon('angry', secs);
  const steps: Step[] = [S.anim('Idle_Loop', {
    secs, fade: 0.15,
    each: (ct, dt) => {
      S.turnStep(yawTo(m.pos, { x: cat.x, z: cat.z }), dt, 420);
      Fw.set(Math.sin(m.yaw), 0, Math.cos(m.yaw)); R.set(-Fw.z, 0, Fw.x);
      const u = Math.min(1, ct / secs);
      body.bones.upR.getWorldPosition(sh); body.bones.upL.getWorldPosition(shL);
      body.lookAt(cat, 1);
      if (kind === 'dipper') {
        const k = keyAt(DIPPER, u);
        at(tg, ...k.h);
        pole.copy(sh).addScaledVector(R, 0.4).addScaledVector(Fw, -0.15).setY(sh.y - 0.35);
        body.reach('R', tg, pole, 1);
        body.lean(k.lean);
        tool.pose = { axis: dirOf(ax, k.a), face: dirOf(fc, k.f) };
        tool.water(u > 0.22 && u < rule.hit);
      } else if (kind === 'fan') { // 가슴 앞에서 세 번 세게(손목을 좌우로 크게 꺾음)
        const w = THREE.MathUtils.clamp((u - 0.1) / 0.78, 0, 1), ph = w * Math.PI * 2 * 3, on = u > 0.1 && u < 0.88;
        const sw = on ? Math.sin(ph) : 0, th = on ? 0.75 * Math.sin(ph) + 0.15 : 0.15; // 고양이 쪽으로 앞뒤로 세게 부침(손목 꺾기) + 손도 앞뒤로
        at(tg, 0.42 + 0.12 * sw, 0.12 + 0.05 * Math.cos(ph), 1.0);
        pole.copy(sh).addScaledVector(R, 0.45).setY(sh.y - 0.3);
        body.reach('R', tg, pole, 1);
        body.lean(7 + 4 * Math.max(0, sw));
        tool.pose = { axis: dirOf(ax, [Math.sin(th), 0.12, Math.cos(th)]), face: dirOf(fc, [Math.cos(th), 0, -Math.sin(th)]) };
        const half = Math.floor(ph / Math.PI);
        if (on && half !== lastPhase) { lastPhase = half; if (half % 2 === 0) { tool.tip(tmp); if (fx) fx.gust(tmp, tg2.set(cat.x, fx.floor(cat.x, cat.z, cat.y + 0.3), cat.z)); } } // 앞으로 부칠 때마다
      } else { // 빗자루: 두 손(왼손 위 · 오른손 아래)으로 바닥을 오른쪽 앞 → 왼쪽 먼 앞(고양이 쪽)으로 두 번 쓸기
        const w = THREE.MathUtils.clamp((u - 0.08) / 0.84, 0, 0.9999), sN = Math.floor(w * 2), s = w * 2 - sN;
        let f: number, r: number, y = 0;
        if (s < 0.62) { const e = sm(s / 0.62); f = 0.55 + 0.55 * e; r = 0.42 - 0.75 * e; }
        else { const e = sm((s - 0.62) / 0.38); f = 1.1 - 0.55 * e; r = -0.33 + 0.75 * e; y = 0.07 * Math.sin(Math.PI * e); }
        at(P, f, r, y);
        at(G, 0.2, 0.1 + r * 0.22, 1.0);
        ax.copy(P).sub(G).normalize();
        const top = tmp.copy(P).addScaledVector(ax, -END.broom);
        tg.copy(top); tg2.copy(top).addScaledVector(ax, 0.42);
        body.reach('L', tg, pole.copy(shL).addScaledVector(R, -0.4).setY(shL.y - 0.3), 1);
        body.reach('R', tg2, pole.copy(sh).addScaledVector(R, 0.45).setY(sh.y - 0.4), 1);
        body.lean(17);
        tool.pose = { axis: ax, face: fc.copy(Fw).addScaledVector(R, -0.4), at: top.clone() };
        if (sN !== stroke) { stroke = sN; fx?.sound.swish(); }
        if (s < 0.62 && s > 0.08 && (dustT -= dt) <= 0) { dustT = 0.07; if (fx) fx.sweepDust(P, tmp.copy(Fw).addScaledVector(R, -0.8).normalize()); }
      }
      if (!pushed && u >= rule.hit + (kind === 'dipper' ? 0.16 : 0)) { pushed = true; onHit?.(m.pos); if (kind === 'fan' && fx) fx.blowAt(tg2.set(cat.x, fx.floor(cat.x, cat.z, cat.y + 0.3), cat.z), tmp.set(cat.x - m.pos.x, 0, cat.z - m.pos.z).normalize()); } // 물이 닿을 때·바람이 닿을 때 놀람
      if (!fired && u >= rule.hit) {
        fired = true;
        if (kind === 'dipper' && fx) { // 고양이 쪽(닿는 거리까지) 바닥으로 물
          const d = Math.min(rule.reach * 0.95, Math.hypot(cat.x - m.pos.x, cat.z - m.pos.z));
          const to = V().copy(m.pos).addScaledVector(tmp.set(cat.x - m.pos.x, 0, cat.z - m.pos.z).normalize(), d);
          to.y = fx.floor(to.x, to.z, cat.y + 0.3);
          fx.splash(tool.tip(V()), to);
          tool.water(false);
        }
      }
    },
    end: () => { body.reach('R', null); body.reach('L', null); body.lean(0); tool.pose = null; tool.water(false); },
  })];
  return steps;
}
