// 오르기의 거대 고양이: 서 있는 고양이(가벼운 단계 + 털 무늬 겹치기, PC 는 고화질도) + 뼈에 붙은 발판·몸 캡슐 자리를 매 프레임 계산.
// 순서: cat.update(동작 믹서 → 뼈) → 몸 털기 떨림(고양이 전체를 아주 조금 흔듦)·귀 눕히기 → 발판·캡슐 세상 자리·속도(world) → 조종(stepMover).
// 발판 자리: shared/climbCourse.ts 의 off(뼈 쉬는 자리에서 떨어진 m)를 불러올 때 그 뼈 기준(로컬)으로 바꿔 둔다 → 숨쉬기·동작에 같이 움직임.
import * as THREE from 'three';
import { createCatLod, type CatLod } from '../../src/cat/catLod';
import { LOD_URL, MODEL_URL } from '../../src/cat/stages';
import { applyFurDetail, setFurOn } from '../../src/cat/furDetail';
import { RULES } from '../../shared/rules';
import { ALL as HOLDS, CAPS, swingAt, tailAngle, type V3 } from '../../shared/climbCourse';
import type { Hold, Cap, ClimbWorld } from '../../shared/climbMove';
import { FAT_HOLD, FAT_CAP } from '../../shared/climbFat';

const C = RULES.climb;

export interface ClimbCat {
  cat: CatLod;
  world: ClimbWorld;
  /** 카메라만 막는 캡슐(귀 둘): 나는 안 밀고 카메라만 밀어냄 */
  camCaps: Cap[];
  /** 발판 i 의 뼈 회전(쉬는 자세 대비) — 발판 모양이 털과 같이 기울게 */
  holdQuat: THREE.Quaternion[];
  /** 매 프레임: dt · 시각 t · shiver 0~1(몸 털기 떨림 세기) · ears 0~1(귀 눕힘) */
  update(dt: number, t: number, shiver: number, ears: number): void;
  /** 고화질 모델 켜기(PC 가까이) */
  setDetail(full: boolean): void;
  bone(name: string): THREE.Object3D;
  /** 머리 위(귀 사이) 세상 자리 — "!" 표시용 */
  headTop(out: THREE.Vector3): THREE.Vector3;
  /** 통통함 0~1(모양 키 chubby·fluffy, 먹는 순간 잠깐 1.3 까지) — 발판·몸 캡슐도 그만큼 바깥으로(shared/climbFat.ts) */
  setFat(f: number): void;
  readonly fat: number;
  /** 아래턱을 동작 위에 더 벌림(도, 0 = 그대로). 먹이기·우물우물(climbFeed) */
  setJaw(deg: number): void;
  /** 물건을 머리 뼈에 붙임(지금 세상 자리·방향 그대로 따라 움직임). 벌린 입 덮개(climbMouth) */
  attachHead(o: THREE.Object3D): void;
}

export async function createClimbCat(scene: THREE.Scene, opts: { full: boolean }): Promise<ClimbCat> {
  const cat = await createCatLod({ lodUrl: LOD_URL.adult, url: MODEL_URL.adult, length: RULES.town.catLength, full: opts.full });
  cat.setScale(C.catSize); cat.play('idle', 0); cat.update(0);
  scene.add(cat.root);
  const furLen = RULES.town.catLength * C.catSize;
  applyFurDetail(cat.root, furLen); setFurOn(cat.root, true);
  let furFull = false;
  cat.root.updateMatrixWorld(true);

  // 뼈: 가벼운 모델 뼈를 기준으로(고화질도 같은 뼈대, 같은 시각으로 움직임). 귀는 두 모델 다 눕힘
  const bones = new Map<string, THREE.Object3D>();
  const ears: THREE.Object3D[] = [];
  cat.root.traverse((o) => {
    if (!(o as THREE.Bone).isBone) return;
    if (!bones.has(o.name)) bones.set(o.name, o);
  });
  const tails: THREE.Object3D[] = [];
  const findEars = () => {
    ears.length = 0; tails.length = 0;
    cat.root.traverse((o) => { if (!(o as THREE.Bone).isBone) return; if (o.name === 'ear_L' || o.name === 'ear_R') ears.push(o); if (/^tail\d$/.test(o.name)) tails.push(o); });
  };
  findEars();
  // 꼬리: 동작(idle)의 꼬리 흔들림은 끄고 쉬는 자세(0초)로 고정한 뒤, 뿌리(tail1)를 세로축으로 tailAngle(t) 만큼 돌린다
  // → 꼬리 발판이 가상 시험(shared/climbCourse simHolds)과 같은 길로 움직임
  const tailRest = new Map<string, THREE.Quaternion>();
  for (const b of tails) if (!tailRest.has(b.name)) tailRest.set(b.name, b.quaternion.clone());
  const bone = (n: string) => { const b = bones.get(n); if (!b) throw new Error('뼈 없음 ' + n); return b; };

  // off → 뼈 로컬
  const inv = new THREE.Matrix4(), wp = new THREE.Vector3(), wq = new THREE.Quaternion();
  const toLocal = (name: string, off: V3) => {
    const b = bone(name); b.getWorldPosition(wp);
    inv.copy(b.matrixWorld).invert();
    return new THREE.Vector3(wp.x + off[0], wp.y + off[1], wp.z + off[2]).applyMatrix4(inv);
  };
  const holdLocal = HOLDS.map((d) => toLocal(d.bone, d.off));
  const holdBone = HOLDS.map((d) => bone(d.bone));
  const restQ = HOLDS.map((d) => bone(d.bone).getWorldQuaternion(new THREE.Quaternion()).invert());
  const holdQuat = HOLDS.map(() => new THREE.Quaternion());
  const capLocal = CAPS.map((c) => [toLocal(c.a[0], c.a[1]), toLocal(c.b[0], c.b[1])] as const);
  const capBone = CAPS.map((c) => [bone(c.a[0]), bone(c.b[0])] as const);

  const holds: Hold[] = HOLDS.map((d) => ({ x: 0, y: 0, z: 0, r: d.r, vx: 0, vy: 0, vz: 0 }));
  const fatOk = FAT_HOLD.length === HOLDS.length && FAT_CAP.length === CAPS.length;
  if (!fatOk) console.warn('[climb] 통통함 표(shared/climbFat.ts)가 코스와 안 맞음 — 발판을 밀지 않음. 다시 재기');
  let fat = 0;
  const caps: Cap[] = CAPS.map((c) => ({ ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, r: c.r, walk: !!c.walk, vx: 0, vy: 0, vz: 0 }));
  const world: ClimbWorld = { holds, caps, floorY: 0 };
  const v = new THREE.Vector3(), sw: [number, number, number] = [0, 0, 0];
  let first = true;

  function place(dt: number, t: number, shiver: number) {
    const k = first || dt <= 0 ? 0 : 1 / dt;
    HOLDS.forEach((d, i) => {
      v.copy(holdLocal[i]).applyMatrix4(holdBone[i].matrixWorld);
      swingAt(d, t, sw);
      v.x += sw[0]; v.y += sw[1]; v.z += sw[2];
      if (fat > 0 && fatOk) { const f = FAT_HOLD[i]; v.x += f[0] * fat; v.y += f[1] * fat; v.z += f[2] * fat; }
      if (shiver > 0) { const a = C.shake.wobble * shiver; v.x += Math.sin(t * 47 + i * 1.7) * a; v.y += Math.sin(t * 53 + i) * a * 0.5; v.z += Math.cos(t * 41 + i * 2.3) * a; }
      const h = holds[i];
      h.vx = (v.x - h.x) * k; h.vy = (v.y - h.y) * k; h.vz = (v.z - h.z) * k;
      h.x = v.x; h.y = v.y; h.z = v.z;
      holdBone[i].getWorldQuaternion(wq); holdQuat[i].multiplyQuaternions(wq, restQ[i]);
    });
    CAPS.forEach((_, i) => {
      const c = caps[i];
      const a = v.copy(capLocal[i][0]).applyMatrix4(capBone[i][0].matrixWorld);
      const ax = a.x, ay = a.y, az = a.z;
      const b = v.copy(capLocal[i][1]).applyMatrix4(capBone[i][1].matrixWorld);
      c.vx = ((ax + b.x) / 2 - (c.ax + c.bx) / 2) * k; c.vy = ((ay + b.y) / 2 - (c.ay + c.by) / 2) * k; c.vz = ((az + b.z) / 2 - (c.az + c.bz) / 2) * k;
      c.ax = ax; c.ay = ay; c.az = az; c.bx = b.x; c.by = b.y; c.bz = b.z;
      c.r = CAPS[i].r + (fatOk ? FAT_CAP[i] * fat : 0);
    });
    first = false;
  }
  place(0, 0, 0);

  // 카메라만 막는 캡슐: 귀 둘(귀 뼈 자리에서 귀 끝 쪽 = 뼈 +y) + 꼬리 끝 쪽 두 마디(몸 캡슐은 꼬리 뿌리~가운데만)
  const earBones = [bone('ear_L'), bone('ear_R')], tailSeg = [[bone('tail3'), bone('tail4')], [bone('tail4'), bone('tail5')]] as const;
  const camCaps: Cap[] = [...earBones, ...tailSeg].map((_, i) => ({ ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, r: i < 2 ? C.cam.earR : C.cam.tailR, walk: false, vx: 0, vy: 0, vz: 0 }));
  const ey = new THREE.Vector3(), w2 = new THREE.Vector3();
  const placeEars = () => {
    earBones.forEach((b, i) => {
      b.getWorldPosition(v); ey.set(0, 1, 0).transformDirection(b.matrixWorld);
      const c = camCaps[i]; c.ax = v.x + ey.x * C.cam.earR * 0.6; c.ay = v.y + ey.y * C.cam.earR * 0.6; c.az = v.z + ey.z * C.cam.earR * 0.6;
      c.bx = v.x + ey.x * C.cam.earLen; c.by = v.y + ey.y * C.cam.earLen; c.bz = v.z + ey.z * C.cam.earLen;
    });
    tailSeg.forEach(([a, b], i) => {
      a.getWorldPosition(v); b.getWorldPosition(w2);
      const c = camCaps[2 + i]; c.ax = v.x; c.ay = v.y; c.az = v.z; c.bx = w2.x; c.by = w2.y; c.bz = w2.z;
    });
  };
  placeEars();
  const yawQ = new THREE.Quaternion(), pq = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const swayTail = (t: number) => {
    yawQ.setFromAxisAngle(Y, tailAngle(t));
    for (const b of tails) {
      const r = tailRest.get(b.name); if (!r) continue;
      if (b.name !== 'tail1' || !b.parent) { b.quaternion.copy(r); continue; }
      b.parent.getWorldQuaternion(pq); // 세상 세로축 회전을 부모 기준으로: P⁻¹ · Q · P · 쉬는 자리
      b.quaternion.copy(pq).invert().multiply(yawQ).multiply(pq).multiply(r);
    }
  };
  const earQ = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
  const earMem = new Map<THREE.Object3D, { base: THREE.Quaternion; set: THREE.Quaternion }>();
  // 아래턱: 귀와 같은 방식(동작이 준 자세 위에 더 벌림). 고화질이 늦게 와도 찾음
  const jaws: THREE.Object3D[] = [];
  const findJaws = () => { jaws.length = 0; cat.root.traverse((o) => { if ((o as THREE.Bone).isBone && o.name === 'jaw') jaws.push(o); }); };
  findJaws();
  let jawDeg = 0, jawFull = false;
  const jawQ = new THREE.Quaternion();
  const head = bone('head');
  return {
    cat, world, holdQuat, camCaps,
    update(dt, t, shiver, earsK) {
      cat.update(dt);
      if (!furFull && cat.fullReady) { furFull = true; applyFurDetail(cat.root, furLen); setFurOn(cat.root, true); findEars(); }
      if (!jawFull && cat.fullReady) { jawFull = true; findJaws(); }
      cat.root.updateMatrixWorld(true);
      swayTail(t);
      // 몸 털기: 고양이 전체를 아주 조금(꼭대기에서 약 ±0.25m) 떨게. 화면(카메라)은 안 흔든다
      cat.root.rotation.set(Math.sin(t * 38) * 0.0042 * shiver, 0, Math.sin(t * 31 + 1) * 0.005 * shiver);
      // 귀 눕힘: 믹서가 귀를 안 건드리는 모델이면 곱한 값이 쌓이지 않게, 지난번에 넣은 값이면 그때의 바탕에서 다시
      earQ.setFromAxisAngle(X, -0.75 * earsK);
      for (const e of ears) {
        const m = earMem.get(e);
        const base = m && m.set.equals(e.quaternion) ? m.base : e.quaternion.clone();
        e.quaternion.copy(base).multiply(earQ);
        earMem.set(e, { base, set: e.quaternion.clone() });
      }
      jawQ.setFromAxisAngle(X, THREE.MathUtils.degToRad(jawDeg));
      for (const j of jaws) {
        const m = earMem.get(j);
        const base = m && m.set.equals(j.quaternion) ? m.base : j.quaternion.clone();
        j.quaternion.copy(base).multiply(jawQ);
        earMem.set(j, { base, set: j.quaternion.clone() });
      }
      cat.root.updateMatrixWorld(true);
      place(dt, t, shiver);
      placeEars();
    },
    setDetail(full) { cat.setDetail(full); },
    bone,
    headTop(out) { return bone('head').getWorldPosition(out).setY(out.y + 13); },
    get fat() { return fat; },
    setFat(f) {
      fat = Math.max(0, Math.min(1.3, f)); // 1 넘는 값은 먹는 순간 잠깐 부푸는 연출만
      cat.setShape('chubby', fat); cat.setShape('fluffy', fat);
    },
    setJaw(d) { jawDeg = d; },
    attachHead(o) {
      cat.root.updateMatrixWorld(true);
      o.updateMatrixWorld(true);
      const m = new THREE.Matrix4().copy(head.matrixWorld).invert().multiply(o.matrixWorld);
      m.decompose(o.position, o.quaternion, o.scale);
      head.add(o);
    },
  };
}
