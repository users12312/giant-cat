// 거실 꿈의 아빠(endDream 이 씀, 12-03 이야기 '아빠, 나 좀 봐 줘' — docs/이야기-설계.md):
//  컷 1 = 오른쪽에서 걸어와 쭈그려 두 손으로 담요를 덮음 → 컷 2 = 소파 밑으로 굴러간 털실 공(거실 시작 장면의 그 공)을 꺼내 잠든 고양이 얼굴 옆에 놓음 →
//  컷 3 = 고양이 옆 소파에 앉아 내려다봄(왼손은 잠든 고양이 머리 옆 소파 위 · 작은 한숨) · 덮은 노트북은 아빠 오른쪽 소파 위.
// 사람은 단순하게: 있는 동작(Walk·Crouch·Sitting)에 팔 IK·고개·숙임만 얹음(새 동작 없음). 컷 3 으로 넘어갈 때 앉은 자리로 옮김(컷이 바뀌는 순간이라 안 보임).
// 털실 공 = 거실 물건 모델 p_yarn(house-props.glb, 못 받으면 분홍 공) · 노트북 = 둥근 판 두 장(몸 + 덮개, 글자·상표 없음). 숫자 shared/rules/marketEnding.ts dream.dad·yarn·laptop.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RULES } from '../../shared/rules';
import { HOUSE_HUMAN } from '../../shared/rules/house';
import { applyEnv, contactShadow } from '../house/houseLight';
import type { loadHumanBody } from '../house/humanBody';

type Body = Awaited<ReturnType<typeof loadHumanBody>>;
const D = RULES.marketEnding.dream, A = D.dad, Y = D.yarn, L = D.laptop, D2R = Math.PI / 180;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** 털실 공: 거실 물건 모델(원점 = 공 가운데)을 복제 · 없으면 분홍 공 */
function makeYarn(props: THREE.Object3D | null, env: THREE.Texture) {
  const src = props?.getObjectByName('p_yarn');
  let ob: THREE.Object3D;
  if (src) { ob = src.clone(true); ob.position.set(0, 0, 0); ob.rotation.set(0, 0, 0); ob.scale.setScalar(1); }
  else ob = new THREE.Mesh(new THREE.SphereGeometry(0.037, 20, 14), new THREE.MeshStandardMaterial({ color: 0xe59bb0, roughness: 0.95 }));
  const g = new THREE.Group(); g.name = 'dream_yarn'; g.add(ob);
  applyEnv(g, env, 1);
  return g;
}
/** 덮은 노트북: 짙은 몸 + 옅은 덮개(두 둥근 판 사이가 이음 줄로 보임) + 바닥 그늘 */
function makeLaptop(env: THREE.Texture) {
  const [w, dp, tb, tl] = L.size, g = new THREE.Group(); g.name = 'dream_laptop';
  const base = new THREE.Mesh(new RoundedBoxGeometry(w, tb, dp, 2, 0.0045), new THREE.MeshStandardMaterial({ color: L.base, roughness: 0.42, metalness: 0.35 }));
  base.position.y = tb / 2;
  const lid = new THREE.Mesh(new RoundedBoxGeometry(w - 0.002, tl, dp - 0.002, 2, 0.0035), new THREE.MeshStandardMaterial({ color: L.lid, roughness: 0.32, metalness: 0.4 }));
  lid.position.y = tb + tl / 2 + 0.0008;
  g.add(base, lid);
  applyEnv(g, env, 1);
  const sh = contactShadow(w * 1.25, dp * 1.3, 0.35); sh.position.y = 0.002; g.add(sh);
  g.position.set(L.at[0], L.at[1], L.at[2]); g.rotation.y = L.yaw * D2R;
  return g;
}

export interface DreamDadOpts {
  scene: THREE.Scene; dad: Body; env: THREE.Texture; props: THREE.Object3D | null;
  /** 고양이 얼굴(아빠가 보는 곳) · 덮는 손이 갈 담요 아빠 쪽 가장자리 */
  lookCat: THREE.Vector3; handAt: THREE.Vector3;
  /** 컷 3 이 시작하는 때(초): 이때 앉은 자리로 옮김 */
  sitAt: number;
}

export function createDreamDad(o: DreamDadOpts) {
  const dad = o.dad, r = dad.root;
  const [fx, fz] = A.from, [tx, tz] = A.to, [sx, sz, sYaw] = A.sit;
  const walkYaw = Math.atan2(tx - fx, tz - fz), walkT = Math.hypot(tx - fx, tz - fz) / A.speed;
  /** 장면 시작부터 초: 쭈그림 · 덮기 · 다 덮음 · 공 쪽 손 · 쥠 · 놓음 · 손 거둠 · 앉음 · 한숨 */
  const P = { crouch: walkT + A.crouch, cover: walkT + A.cover, covered: walkT + A.covered, reach: walkT + A.reach, grab: walkT + A.grab, place: walkT + A.place,
    back: walkT + A.back, sit: o.sitAt, sigh: o.sitAt + A.sigh };
  const faceYaw = A.face * D2R;
  r.position.set(fx, 0, fz); r.rotation.y = walkYaw;
  dad.settle('Walk_Loop');
  const blob = contactShadow(0.46, 0.32, 0.4); o.scene.add(blob);
  const yarn = makeYarn(o.props, o.env), laptop = makeLaptop(o.env);
  const yarnBlob = contactShadow(0.1, 0.1, 0.5);
  o.scene.add(yarn, yarnBlob, laptop);
  const yFrom = new THREE.Vector3(Y.from[0], Y.from[1], Y.from[2]), yTo = new THREE.Vector3(Y.to[0], Y.to[1], Y.to[2]);
  const pat = new THREE.Vector3(A.pat.at[0], A.pat.at[1], A.pat.at[2]);
  const want = new THREE.Vector3(), side = new THREE.Vector3(), fwd = new THREE.Vector3(), tv = new THREE.Vector3(), tw = new THREE.Vector3(), palm = new THREE.Vector3();
  let sat = false, sighed = false, grabFrom = yFrom.clone();
  const sitLook = o.lookCat.clone().setY(o.lookCat.y + A.sitLook.up); // 컷 3 에서 보는 점

  /** 털실 공 자리: 소파 밑 → (쥔 뒤) 오른손 밑 → 고양이 얼굴 옆 */
  function placeYarn(T: number) {
    if (T < P.grab) yarn.position.copy(yFrom);
    else if (T < P.place) {
      dad.bones.palmR.getWorldPosition(palm); palm.y -= Y.hang;
      yarn.position.lerpVectors(grabFrom, palm, sm((T - P.grab) / 0.25)); // 손이 덜 닿았어도 공이 튀지 않게 잠깐 따라붙음
      yarn.rotation.x = (T - P.grab) * 1.5;
    } else { yarn.position.copy(yTo); yarn.rotation.x = (P.place - P.grab) * 1.5; }
    if (T < P.grab) grabFrom.copy(yarn.position);
    yarnBlob.position.set(yarn.position.x, Math.max(0.003, yarn.position.y - Y.from[1] + 0.003), yarn.position.z);
    yarnBlob.visible = T < P.grab || T >= P.place;
  }
  /** 쭈그린 동안 두 손: 담요(덮기) → 오른손 털실 공(뻗기 → 쥐고 들어 → 놓기) */
  function crouchHands(T: number) {
    const y = r.rotation.y;
    fwd.set(Math.sin(y), 0, Math.cos(y)); side.set(Math.cos(y), 0, -Math.sin(y)); // side = 왼쪽
    if (T < P.covered) { // 담요: 걸을 땐 가슴 앞 → 쭈그려 고양이 위로(담요 아빠 쪽 가장자리)
      const over = sm((T - P.cover + 0.4) / 0.8);
      want.copy(r.position).addScaledVector(fwd, 0.3).setY(1.02).lerp(o.handAt, over);
      for (const [sd, k] of [['L', 1], ['R', -1]] as const) dad.reach(sd, tw.copy(want).addScaledVector(side, 0.11 * k), tv.copy(r.position).addScaledVector(side, 0.6 * k).setY(0.6), 0.9);
      return;
    }
    dad.reach('L', null);
    const pole = tv.copy(r.position).addScaledVector(side, -0.55).addScaledVector(fwd, -0.15).setY(0.7); // 오른 팔꿈치는 바깥 뒤
    if (T < P.reach) { dad.reach('R', null); return; }
    if (T < P.grab) { dad.reach('R', tw.copy(yFrom).setY(yFrom.y + 0.03), pole, sm((T - P.reach) / 0.45)); return; }
    if (T < P.place) {
      const u = sm((T - P.grab) / (P.place - P.grab));
      want.lerpVectors(yFrom, yTo, u); want.y += 0.03 + 0.16 * Math.sin(Math.PI * u);
      dad.reach('R', want, pole, 1); return;
    }
    if (T < P.back) { dad.reach('R', tw.copy(yTo).setY(yTo.y + 0.05), pole, 1 - sm((T - P.place) / (P.back - P.place))); return; }
    dad.reach('R', null);
  }

  /** 매 화면(T = 장면 시작부터 초) */
  function step(T: number, dt: number) {
    const turn = (to: number, k: number) => { r.rotation.y += wrap(to - r.rotation.y) * (dt > 0 ? 1 - Math.exp(-dt * k) : 1); }; // dt 0 = 시험 손잡이로 건너뜀: 바로
    if (T < P.sit && sat) { sat = false; r.position.set(tx, 0, tz); r.rotation.y = faceYaw; dad.settle('Crouch_Idle_Loop'); } // 시험 손잡이로 뒤 컷에 감
    if (T < walkT) { // 걸어옴(걷기 동작 빠르기 = 실제 빠르기 / 1배속 빠르기)
      const u = T / walkT;
      r.position.set(fx + (tx - fx) * u, 0, fz + (tz - fz) * u);
      dad.play('Walk_Loop', { fade: 0.2, rate: A.speed / HOUSE_HUMAN.clip.walkSpeed });
      crouchHands(T);
      dad.lookAt(T > walkT * 0.6 ? o.lookCat : null, 0.9);
    } else if (T < P.sit) { // 쭈그려 덮고 → 털실 공
      r.position.set(tx, 0, tz); turn(faceYaw, 6); // (시험 손잡이로 건너뛰어 와도 그 자리)
      if (T < P.crouch) dad.play('Idle_Loop', { fade: 0.35 });
      else { dad.play('Crouch_Idle_Loop', { fade: 0.5 }); dad.lean(T > P.reach && T < P.place ? A.lean : A.lean * 0.5); } // 공을 꺼낼 땐 더 숙임
      crouchHands(T);
      dad.lookAt(T > P.reach - 0.3 && T < P.grab + 0.2 ? yFrom : o.lookCat, 0.9);
    } else { // 컷 3: 고양이 옆 소파에 앉아 내려다봄
      if (!sat) {
        sat = true; sighed = false;
        r.position.set(sx, 0, sz); r.rotation.y = sYaw * D2R;
        dad.settle('Sitting_Idle_Loop'); dad.lift(HOUSE_HUMAN.clip.seatDrop); dad.reach('R', null);
        dad.lookAt(sitLook, A.sitLook.w); dad.update(1.2); // 앉은 높이·고개를 바로 맞춤(컷이 바뀌는 순간)
      }
      const y = r.rotation.y, u = (T - P.sit) * A.pat.hz * Math.PI * 2;
      side.set(Math.cos(y), 0, -Math.sin(y)); fwd.set(Math.sin(y), 0, Math.cos(y));
      want.copy(pat).addScaledVector(fwd, Math.sin(u) * A.pat.amp).setY(pat.y + Math.max(0, Math.cos(u)) * 0.004); // 고양이 곁 소파 위에서 살살
      dad.reach('L', want, tv.copy(r.position).addScaledVector(side, 0.55).addScaledVector(fwd, -0.25).setY(0.75), sm((T - P.sit) / 0.6) * 0.95);
      dad.lookAt(sitLook, A.sitLook.w); // 고개만 살짝 숙여 내려다봄(세게 따라보면 목이 꺾임)
      if (!sighed && T >= P.sigh) { sighed = true; dad.sigh(); }
    }
    placeYarn(T);
    dad.update(dt);
    dad.bones.pelvis.getWorldPosition(tv);
    blob.position.set(tv.x, 0.004, tv.z); blob.rotation.z = -r.rotation.y;
    blob.visible = !sat; // 앉으면 소파가 그늘
  }

  return {
    P, walkT, step,
    /** 시험용: 털실 공 · 노트북 · 앉음 */
    info: () => {
      const r3 = (b: THREE.Object3D) => b.getWorldPosition(tv).toArray().map((v) => +v.toFixed(3));
      return { sat, yarn: yarn.position.toArray().map((v) => +v.toFixed(3)), placed: yarn.position.distanceTo(yTo) < 0.01, laptop: !!laptop.parent, head: r3(dad.bones.head), handL: r3(dad.bones.handL), handR: r3(dad.bones.handR) };
    },
    /** 화면 맞춤 시험용 아빠 점(머리·두 손) */
    parts: () => [dad.bones.head, dad.bones.handL, dad.bones.handR].map((b) => b.getWorldPosition(new THREE.Vector3())),
  };
}
export type DreamDad = ReturnType<typeof createDreamDad>;
