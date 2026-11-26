// 상인 달리기(빅캣 도망 — lab/market/bigcatFlee.ts 가 부름). 뛰기 동작이 없는 모델이라 걷기 동작(Walk_Loop)을 빠르게 틀고 그 위에 코드로 얹음:
//  · 허벅지 앞뒤 흔들림·무릎 굽힘을 키움(몸 옆 축, 세계 각) → 보폭 크게 · 뒤꿈치 높이 · 발 방향은 동작 그대로(디딜 때 평평)
//  · 다리가 짧아진 만큼 몸을 내려 디딘 발이 늘 바닥에 + 두 발 높이가 비슷할 때(걷기의 두 발 디딤 = 달리기의 뜬 때) 몸이 뜸 = 출렁임
//  · 팔: pump 일 때 흔들기를 키우고 팔꿈치를 굽힘(머리 감쌀 땐 팔 IK 가 이김)
//  · 미끄럼: 디딘 발이 몸 기준 뒤로 가는 빠르기를 재서 재생 배속을 맞춤(빠르기 = 배속 × perRate)
//  믹서는 값이 바뀔 때만 뼈에 쓰므로, 지난번 쓴 값이 그대로면 원래 값으로 되돌린 뒤 얹음(돌림이 쌓이지 않게).
//  부르는 때: 몸 update(믹서) 뒤 · 뿌리 자리·방향을 정한 뒤 · 그리기 전. 숫자 RULES.houseMarket.merchant.run
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { HOUSE_HUMAN } from '../../shared/rules/house';
import type { HumanBody } from '../house/humanBody';

const R = RULES.houseMarket.merchant.run, D2R = Math.PI / 180, WALK = HOUSE_HUMAN.clip.walkSpeed;
const clamp = THREE.MathUtils.clamp;

export function createRun(body: HumanBody) {
  const md = body.model, root = body.root, B = body.bones;
  const get = (n: string) => md.getObjectByName(n) ?? null;
  const legs = (['l', 'r'] as const).map((s) => ({ thigh: get('thigh_' + s), calf: get('calf_' + s), foot: get('foot_' + s), ball: s === 'l' ? B.ballL : B.ballR, fq: new THREE.Quaternion() }));
  const ok = legs.every((l) => l.thigh && l.calf && l.foot);
  const bones = ok ? legs.flatMap((l) => [l.thigh!, l.calf!, l.foot!]) : [];
  const base = bones.map((b) => b.quaternion.clone()), wrote = bones.map((b) => b.quaternion.clone());
  const X = new THREE.Vector3(), F = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  let live = false, w = 0, armW = 0, yBase = 0, yWrote = NaN, perRate: number = R.perRate, rateUsed = 1, bob = 0;
  const prev = { i: -1, z: 0, ok: false };

  /** 몸 옆에서 본 앞뒤 각(라디안): 아래 = 0, 앞 = +, 뒤 = - */
  const sag = (d: THREE.Vector3) => Math.atan2(d.dot(F), -d.dot(UP));
  /** 몸 옆 축(세계)으로 돌림: + = 아래로 늘어진 뼈가 뒤로 */
  function rot(bn: THREE.Object3D, ang: number) {
    if (Math.abs(ang) < 1e-5) return;
    bn.getWorldQuaternion(q); q2.setFromAxisAngle(X, ang); q.premultiply(q2);
    bn.parent!.getWorldQuaternion(q2).invert(); bn.quaternion.copy(q2.multiply(q)); bn.updateMatrixWorld(true);
  }
  function setWorld(bn: THREE.Object3D, qw: THREE.Quaternion) {
    bn.parent!.getWorldQuaternion(q2).invert(); bn.quaternion.copy(q2.multiply(qw)); bn.updateMatrixWorld(true);
  }
  const ballY = (i: number) => legs[i].ball.getWorldPosition(a).y;

  /** 얹은 것을 원래 동작 값으로(믹서가 그 뒤 안 썼으면) */
  function undo() {
    if (!live) { bones.forEach((bn, i) => base[i].copy(bn.quaternion)); yBase = md.position.y; return; }
    bones.forEach((bn, i) => { if (bn.quaternion.equals(wrote[i])) bn.quaternion.copy(base[i]); else base[i].copy(bn.quaternion); });
    if (md.position.y === yWrote) md.position.y = yBase; else yBase = md.position.y;
  }

  return {
    /** 매 화면: v 지금 빠르기 · on 달리는 중 · pump 팔 흔들기(아니면 머리 감싸기). 돌려줌 = 다음 화면 걷기 동작 배속 */
    update(dt: number, v: number, on: boolean, pump: boolean) {
      w = on ? Math.min(1, w + dt / R.blend) : Math.max(0, w - dt / R.blend);
      armW += ((on && pump ? 1 : 0) - armW) * (1 - Math.exp(-dt * 8)); // 팔 IK 와 같은 빠르기로 섞임
      const rate = clamp(v / THREE.MathUtils.lerp(WALK, perRate, w), R.rate[0], R.rate[1]);
      const used = rateUsed; // 이번 화면 자세를 만든 배속(지난 화면에 정한 값)
      rateUsed = rate;
      if (!ok) return rate;
      undo();
      if (w <= 0.001) { if (live) { live = false; md.updateMatrixWorld(true); } bob = 0; prev.ok = false; return rate; }
      root.updateMatrixWorld(true);
      root.getWorldQuaternion(q);
      X.set(1, 0, 0).applyQuaternion(q); F.set(0, 0, 1).applyQuaternion(q);
      const ry = root.getWorldPosition(c).y;
      const pre = Math.min(ballY(0), ballY(1)) - ry;
      // 다리: 허벅지 흔들림 키움 → 무릎 굽힘 키움 → 발 방향은 동작 그대로
      for (const l of legs) {
        l.foot!.getWorldQuaternion(l.fq);
        const t = sag(b2.copy(l.calf!.getWorldPosition(b2)).sub(l.thigh!.getWorldPosition(a)));
        const t2 = t * (t > 0 ? R.hipF : R.hipB);
        rot(l.thigh!, -(t2 - t) * w);
        const hip = l.thigh!.getWorldPosition(a), knee = l.calf!.getWorldPosition(b2), ank = l.foot!.getWorldPosition(c);
        const k = sag(d.subVectors(knee, hip)) - sag(ank.sub(knee)); // d = 임시(매 화면 clone 안 함)
        const k2 = clamp(k * R.knee, Math.min(k, R.kneeMax * D2R), R.kneeMax * D2R);
        rot(l.calf!, (k2 - k) * w);
        setWorld(l.foot!, l.fq);
      }
      // 팔: 흔들기 키움 + 팔꿈치 굽힘(앞 위로)
      if (armW > 0.01) {
        for (const [up, lo, hd] of [[B.upL, B.loL, B.handL], [B.upR, B.loR, B.handR]] as const) {
          const al = sag(b2.copy(lo.getWorldPosition(b2)).sub(up.getWorldPosition(a)));
          const a2 = al * R.arm;
          rot(up, -(a2 - al) * armW);
          const el = lo.getWorldPosition(b2), f = sag(hd.getWorldPosition(a).sub(el));
          rot(lo, -(a2 + R.elbow * D2R - f) * armW);
        }
      }
      // 몸 높이: 디딘 발을 바닥에 + 두 발이 비슷한 높이면 뜸
      const y0 = ballY(0), y1 = ballY(1), post = Math.min(y0, y1) - ry;
      const s = clamp(1 - Math.abs(y0 - y1) / R.bobFeet, 0, 1);
      bob = R.bob * w * s * s * (3 - 2 * s);
      const y = yBase + (pre - post) + bob;
      md.position.y = y; yWrote = y; md.updateMatrixWorld(true);
      bones.forEach((bn, i) => wrote[i].copy(bn.quaternion));
      live = true;
      // 미끄럼 재기: 디딘 발(낮은 발볼)이 몸 기준 뒤로 가는 빠르기 / 배속 → perRate
      if (w > 0.99 && bob < 0.01 && v > 1 && dt > 0) {
        const i = ballY(0) <= ballY(1) ? 0 : 1;
        const z = root.worldToLocal(legs[i].ball.getWorldPosition(a)).z;
        if (prev.ok && prev.i === i) {
          const smp = -(z - prev.z) / dt / used;
          if (smp > perRate * 0.5 && smp < perRate * 2) perRate = clamp(perRate + (smp - perRate) * (1 - Math.exp(-dt * 2)), R.perRate * 0.6, R.perRate * 1.6);
        }
        prev.i = i; prev.z = z; prev.ok = true;
      } else prev.ok = false;
      return rate;
    },
    /** 멈춤: 얹은 것을 풀고 다음부터 동작 그대로 */
    stop() { if (ok && live) { undo(); md.updateMatrixWorld(true); } live = false; w = 0; armW = 0; bob = 0; prev.ok = false; },
    info: () => ({ w: +w.toFixed(2), arm: +armW.toFixed(2), rate: +rateUsed.toFixed(2), perRate: +perRate.toFixed(2), bob: +bob.toFixed(3), ok }),
  };
}
export type MerchantRun = ReturnType<typeof createRun>;
