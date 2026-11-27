// 실패 엔딩 1 = 이동장(사장님 11-26, 11-27 화면 손질): 상인에게 catchMax 번 잡힘 → 입구 앞에서
//  ① 상인이 고양이를 품에 안고 서 있음 → ② 쭈그려 이동장 문 앞에 내려놓음 → ③ 고양이가 걸어 들어감(상인이 엉덩이를 밂) → ④ 문 닫힘(버둥)
//  → ⑤ 창살 사이로 고양이 얼굴이 보이는 가까운 컷 → 결과 카드(endFail 이 부름).
// 넓은 컷 = 1.3~1.45 m 높이 3/4 각도, 상인 머리까지 다 담는 거리 · 후보 각 중 상인 머리·이동장까지 광선이 안 막힌 첫 자리(endShot).
// 안긴 동안은 catPlayer 안긴 자세(다리 늘어짐)를 그대로 씀(p.hold + p.update), 내려놓은 뒤는 동작을 직접 섞음(poser). 숫자 shared/rules/marketEnding.ts carrier.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RULES } from '../../shared/rules';
import { HOUSE_HUMAN } from '../../shared/rules/house';
import { catScale } from '../../shared/houseScale';
import { applyEnv } from '../house/houseLight';
import type { CatPlayer } from '../catmove/catPlayer';
import { occluders, pickShot, fitDist, type Shot } from './endShot';
import type { createCatPoser, createCrowd, Merchant } from './endPose';

const CR = RULES.marketEnding.carrier, T = CR.t, PK = HOUSE_HUMAN.pickup;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** 이동장: 둥근 상자(앞면 가운데를 뜯어 문 구멍) + 위 손잡이 + 창살 문(경첩 = 구멍 왼쪽, rotation.y 0 = 닫힘). 원점 = 바닥 가운데, 문은 +z 쪽 */
function makeCarrier() {
  const [w, h, d] = CR.size, r = 0.07, ow = w - 2 * r, oh = h - 2 * r;
  const src = new RoundedBoxGeometry(w, h, d, 3, r);
  const P = src.getAttribute('position'), N = src.getAttribute('normal');
  const pos: number[] = [], nor: number[] = [];
  for (let i = 0; i < P.count; i += 3) {
    if (N.getZ(i) > 0.99 && N.getZ(i + 1) > 0.99 && N.getZ(i + 2) > 0.99) continue; // 앞면 가운데 판 = 문 구멍
    for (let k = 0; k < 3; k++) { pos.push(P.getX(i + k), P.getY(i + k) + h / 2, P.getZ(i + k)); nor.push(N.getX(i + k), N.getY(i + k), N.getZ(i + k)); }
  }
  src.dispose();
  const shellG = new THREE.BufferGeometry();
  shellG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shellG.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const handle = new THREE.TorusGeometry(0.09, 0.016, 8, 18, Math.PI).toNonIndexed();
  handle.deleteAttribute('uv'); handle.rotateY(Math.PI / 2); handle.translate(0, h - 0.01, 0);
  const g = new THREE.Group(); g.name = 'carrier';
  const shell = new THREE.Mesh(mergeGeometries([shellG, handle]) ?? shellG, new THREE.MeshStandardMaterial({ color: CR.color, roughness: 0.55, metalness: 0, side: THREE.DoubleSide }));
  const pad = new THREE.Mesh(new RoundedBoxGeometry(w - 0.06, 0.03, d - 0.06, 2, 0.012), new THREE.MeshStandardMaterial({ color: 0xeee2cf, roughness: 1 }));
  pad.position.y = 0.02;
  // 창살 문: 테 + 가운데 가로살 하나 + 세로 창살 bars 줄
  const bars: THREE.BufferGeometry[] = [], tb = 0.016, tz = 0.014;
  const bar = (x: number, y: number, sx: number, sy: number) => { const b = new THREE.BoxGeometry(sx, sy, tz); b.translate(x, y, 0); bars.push(b); };
  bar(ow / 2, oh / 2 - tb / 2, ow, tb); bar(ow / 2, -oh / 2 + tb / 2, ow, tb); bar(tb / 2, 0, tb, oh); bar(ow - tb / 2, 0, tb, oh);
  bar(ow / 2, -oh * 0.18, ow - tb, CR.bar * 0.8);
  for (let i = 1; i <= CR.bars; i++) bar(ow * i / (CR.bars + 1), 0, CR.bar, oh - tb);
  const door = new THREE.Mesh(mergeGeometries(bars)!, new THREE.MeshStandardMaterial({ color: 0x8a8f93, roughness: 0.4, metalness: 0.6 }));
  for (const b of bars) b.dispose();
  const hinge = new THREE.Group();
  hinge.position.set(-ow / 2, h / 2, d / 2 + 0.004);
  hinge.add(door);
  g.add(shell, pad, hinge);
  g.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = false; m.receiveShadow = true; } });
  g.visible = false;
  return { g, hinge, d, h };
}

export interface CarrierOpts {
  player: CatPlayer; camera: THREE.PerspectiveCamera; scene: THREE.Scene;
  crowd: ReturnType<typeof createCrowd>; poser: ReturnType<typeof createCatPoser>;
  /** 입구(잡히면 옮겨지는 곳) */
  start: { x: number; z: number };
  envAt(x: number, z: number): THREE.Texture;
}

export function createCarrierScene(o: CarrierOpts) {
  const p = o.player, cam = o.camera, poser = o.poser;
  const car = makeCarrier();
  o.scene.add(car.g);
  const C = V(), B = V(), cat0 = V(), hold = V(), from = V(), look = V(), face = V();
  const tv = V(), tw = V(), h1 = V(), h2 = V(), inv = new THREE.Matrix4();
  const FWD = V(0, 0, -1); // 상인은 북쪽(-z, 이동장 쪽)을 봄 · 왼손 = -x
  let boss: Merchant | null = null, lowering = false, put = false, cut = false, stood = false, fov0 = 0;
  let wide: Shot | null = null, close: Shot | null = null;
  const tall = () => cam.aspect < 1;
  const inZ = () => C.z - 0.02;

  /** 안는 자리(세계): 가슴 뼈 앞 조금 아래(거실 아빠 humanPickup.cradle 과 같은 식) */
  function cradle(out: THREE.Vector3, t: number) {
    boss!.h.body.bones.spine3.getWorldPosition(out);
    return out.addScaledVector(FWD, PK.front + PK.frontK * catScale()).setY(out.y - PK.below + Math.sin(t * 3) * 0.012);
  }
  /** 고양이를 붙이는 자리(body.held)를 이 세계 점으로 */
  function setHold(w: THREE.Vector3) {
    const b = boss!.h.body;
    b.root.updateWorldMatrix(true, false); inv.copy(b.root.matrixWorld).invert();
    b.holdAt(tv.copy(w).applyMatrix4(inv));
  }
  /** 두 손을 고양이 배 밑 받침점으로(-x 쪽 점 = 왼손) */
  function hands(w: number) {
    const b = boss!.h.body, r = boss!.h.root.position, pts = p.holdPoints();
    const [l, q] = pts[0].x < pts[1].x ? [pts[0], pts[1]] : [pts[1], pts[0]];
    b.reach('L', h1.set(l.x, l.y - PK.palm, l.z), h2.set(r.x - 0.55, r.y + 0.55, r.z - 0.1), w);
    b.reach('R', h1.set(q.x, q.y - PK.palm, q.z), h2.set(r.x + 0.55, r.y + 0.55, r.z - 0.1), w);
  }
  /** 넓은 컷 자리: 문 쪽에서 돈 후보 각마다, 상인 머리·이동장이 다 들어오는 거리 → 막힘 없는 첫 자리 */
  function pickWide(list: THREE.Object3D[]) {
    const [w, h, d] = CR.size, W = CR.wide;
    look.set((C.x + B.x) / 2, W.look, (C.z + B.z) / 2);
    const pts = [V(B.x, 1.85, B.z), V(B.x, 0, B.z)];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pts.push(V(C.x + sx * w / 2, h, C.z + sz * d / 2), V(C.x + sx * w / 2, 0, C.z + sz * d / 2));
    wide = pickShot(list, look, 0, W.yaws, (dir) => THREE.MathUtils.clamp(fitDist(cam, look, dir, pts, W.margin), W.min, W.max), W.y[tall() ? 1 : 0],
      [V(B.x, 1.6, B.z), V(B.x, 0.9, B.z), V(C.x, 0.3, C.z), V(C.x, 0.22, C.z + d / 2 + 0.06)]);
  }
  /** 가까운 컷 자리: 문 앞, 고양이 얼굴 높이 */
  function pickClose(list: THREE.Object3D[]) {
    const K = CR.close, d = CR.size[2];
    face.set(C.x, K.look, C.z + d / 2 - 0.05);
    close = pickShot(list, face, 0, K.yaws, () => K.dist[tall() ? 1 : 0], K.y, [face.clone()]);
  }
  const blockers = () => occluders(o.scene, [p.cat.root, car.g, ...o.crowd.list.map((m) => m.h.root)]);

  /** 놓음: 품에서 내려 문 앞 바닥에 섬(이제 동작은 poser 가) */
  function doPut() {
    put = true;
    if (p.held) p.hold(null);
    boss?.h.body.holdAt(null);
    p.cat.root.position.copy(cat0); p.cat.root.rotation.set(0, Math.PI, 0);
  }
  /** 가까운 컷으로 바꿈: 고양이는 안에서 문을 보고 식빵 · 상인은 화면 밖에 섬 */
  function doCut() {
    cut = true;
    car.hinge.rotation.y = 0; car.g.rotation.set(0, 0, 0);
    p.cat.root.position.set(C.x, 0.02, C.z + car.d / 2 - CR.face); p.cat.root.rotation.set(0, 0, 0);
    pickClose(blockers());
    if (boss) { // 상인은 카메라 반대쪽 옆으로 비켜 섬(문 앞을 가리지 않게) · 이동장을 봄
      const b = boss.h.body, mv = boss.h.brain.mover, sd = close && close.pos.x >= C.x ? -1 : 1;
      mv.pos.set(C.x + sd * CR.aside[0], 0, C.z + car.d / 2 + CR.aside[1]); mv.yaw = Math.atan2(C.x - mv.pos.x, C.z - mv.pos.z);
      boss.h.root.position.copy(mv.pos); boss.h.root.rotation.y = mv.yaw;
      b.reach('L', null); b.reach('R', null); b.lean(0); stood = true; b.settle('Idle_Loop');
    }
    const K = CR.close, dist = close ? close.pos.distanceTo(face) : K.dist[0];
    if (!fov0) fov0 = cam.fov;
    cam.fov = 2 * Math.atan(K.span[tall() ? 1 : 0] / 2 / dist) * 180 / Math.PI; cam.updateProjectionMatrix();
  }

  /** 안음 → 쭈그려 내려놓음(고양이는 catPlayer 안긴 자세) */
  function holdStep(dt: number, pt: number) {
    const b = boss!.h.body, mv = boss!.h.brain.mover, r = boss!.h.root.position;
    if (pt < T.lower) { cradle(tw, pt); hold.lerp(tw, 1 - Math.exp(-8 * dt)); b.lean(-4 + Math.sin(pt * 3) * 3); }
    else {
      if (!lowering) { lowering = true; from.copy(hold); b.play('Crouch_Idle_Loop', { fade: (T.put - T.lower) * 0.7 }); }
      const u = sm((pt - T.lower) / (T.put - T.lower - 0.1)), pts = p.holdPoints();
      const lift = THREE.MathUtils.clamp((pts[0].y + pts[1].y) / 2 - p.state.y, 0.05, 0.25); // 배 밑 높이
      hold.lerpVectors(from, tw.set(cat0.x, lift + 0.01, cat0.z), u);
      r.z = mv.pos.z = B.z - 0.2 * u; // 한 걸음 다가가며 앉음
      b.lean(PK.bend * u);
    }
    setHold(hold); hands(1); b.lookAt(hold, 0.9);
    o.crowd.update(dt, tw.set(C.x, 0.3, C.z), 0, boss);
    p.update(dt); // 안긴 고양이를 손 자리에(카메라는 아래 camera() 가 다시 잡음)
  }
  /** 걸어 들어감 → 문 닫힘 */
  function walkStep(dt: number, pt: number, lastT: number) {
    const [p0, p1] = T.push, [c0, c1] = T.close;
    const u = sm((pt - p0) / (p1 - p0)), z = cat0.z + (inZ() - cat0.z) * u;
    p.cat.root.position.set(cat0.x, 0.02 * u, z); p.cat.root.rotation.set(0, Math.PI, 0);
    const walked = cat0.z - z, sp = Math.max(1e-3, p.cat.speedOf('walk'));
    const go = sm((pt - p0) / 0.25) * (1 - sm((pt - p1) / 0.25)), lieW = sm((pt - p1) / 0.3);
    poser.apply([['idle', pt, (1 - go) * (1 - lieW)], ['walk', walked / sp, go * (1 - lieW)], ['stand_to_lie', Math.max(0, pt - p1) * 1.2, lieW * (1 - sm((pt - p1 - 1.25) / 0.3))], ['loaf', pt, sm((pt - p1 - 1.25) / 0.3)]], dt);
    p.cat.setLookTarget(null);
    car.hinge.rotation.y = -1.9 * (1 - sm((pt - c0) / (c1 - c0)));
    if (lastT < c1 && pt >= c1) p.sfx.tap();
    const wob = pt > c1 ? Math.exp(-(pt - c1) * 3) : 0;
    car.g.rotation.z = 0.05 * Math.sin((pt - c1) * 22) * wob; car.g.rotation.x = 0.02 * Math.sin((pt - c1) * 17) * wob; // 안에서 버둥
    if (boss) {
      const b = boss.h.body, r = boss.h.root.position;
      r.z = boss.h.brain.mover.pos.z = B.z - 0.2 - 0.25 * u; // 쭈그린 채 조금 따라 들어감
      if (pt > c1 + 0.3) { if (!stood) { stood = true; b.play('Idle_Loop', { fade: 0.6 }); b.lean(0); b.reach('L', null); b.reach('R', null); } }
      else { // 두 손: 고양이 엉덩이를 밂 → 문을 닫음
        const shut = pt >= c0, hx = shut ? C.x + 0.12 : cat0.x, hy = shut ? 0.25 : 0.17, hz = shut ? C.z + car.d / 2 + 0.02 : z + 0.2;
        b.reach('L', h1.set(hx - 0.07, hy, hz), h2.set(r.x - 0.5, 0.5, r.z), 0.9);
        b.reach('R', h1.set(hx + 0.07, hy, hz), h2.set(r.x + 0.5, 0.5, r.z), 0.9);
        b.lean(CR.pushLean + (PK.bend - CR.pushLean) * (1 - sm((pt - T.put) / 0.4))); // 내려놓던 숙임 → 미는 숙임
      }
      b.lookAt(tw.set(C.x, 0.25, C.z), 0.9);
    }
    o.crowd.update(dt, tw.set(C.x, 0.3, C.z), 0, boss);
  }
  /** 가까운 컷: 창살 뒤 식빵 고양이가 렌즈를 봄 · 한 번 느리게 깜빡 */
  function closeStep(dt: number, pt: number) {
    const t = pt - T.cut, bk = CR.close.blink;
    poser.apply([['loaf', t + 3, 1]], dt);
    p.cat.setShape('eyes_closed', t > bk && t < bk + 0.5 ? Math.sin((t - bk) / 0.5 * Math.PI) : 0);
    p.cat.setLookTarget(cam.position, true);
    o.crowd.update(dt, tw.set(C.x, 0.3, C.z), 0, null);
  }
  function camera(pt: number) {
    if (cut && close) {
      const u = sm((pt - T.cut) / (T.card - T.cut + 2));
      cam.position.lerpVectors(close.pos, face, CR.close.push * u); cam.lookAt(face);
    } else if (wide) {
      cam.position.lerpVectors(wide.pos, look, CR.wide.push * sm(pt / T.cut)); cam.lookAt(look);
    }
  }

  return {
    /** 어둠이 걷힐 때(잡혀 입구로 옮겨진 직후): 이동장·상인·카메라 자리 */
    setup() {
      const S = o.start;
      C.set(S.x, 0, S.z - CR.back);
      car.g.position.copy(C); car.g.rotation.set(0, 0, 0); car.hinge.rotation.y = -1.9; car.g.visible = true;
      applyEnv(car.g, o.envAt(C.x, C.z), 0.9);
      lowering = put = cut = stood = false; close = null;
      cat0.set(C.x, 0, C.z + car.d / 2 + CR.mouth);
      B.set(C.x, 0, C.z + car.d / 2 + CR.boss);
      o.crowd.stand();
      boss = o.crowd.list.reduce<Merchant | null>((b, m) => (!b || m.h.root.position.distanceTo(B) < b.h.root.position.distanceTo(B) ? m : b), null);
      if (boss) { // 문 앞에서 고양이를 안고 섬
        const mv = boss.h.brain.mover, b = boss.h.body;
        mv.pos.copy(B); mv.yaw = Math.PI; mv.v = 0;
        boss.h.root.position.copy(B); boss.h.root.rotation.y = Math.PI;
        b.settle('Walk_Carry_Loop'); b.setRate(0.0001);
        cradle(hold, 0); setHold(hold);
        p.hold(b.held, 'carry');
      } else doPut(); // 상인 없음(?npc=0): 문 앞에서 바로 걸어 들어감
      pickWide(blockers());
      camera(0);
    },
    /** 매 화면(pt = 장면 시작부터 초) */
    step(dt: number, pt: number, lastT: number) {
      if (!put && pt >= T.put) doPut();
      if (!cut && pt >= T.cut) doCut();
      if (!put && boss) holdStep(dt, pt);
      else if (!cut) walkStep(dt, pt, lastT);
      else closeStep(dt, pt);
      camera(pt);
    },
    reset() {
      if (fov0) { cam.fov = fov0; cam.updateProjectionMatrix(); fov0 = 0; }
      boss?.h.body.holdAt(null);
      car.g.visible = false; car.g.rotation.set(0, 0, 0);
      boss = null; wide = close = null;
    },
    info: (pt: number) => ({
      phase: cut ? 'close' : put ? 'walk' : pt < T.lower ? 'hug' : 'lower',
      door: +car.hinge.rotation.y.toFixed(2), boss: boss?.def.id ?? null,
      wide: wide ? { i: wide.index, clear: wide.clear, dist: +wide.pos.distanceTo(look).toFixed(2), y: +wide.pos.y.toFixed(2) } : null,
      close: close ? { i: close.index, clear: close.clear } : null,
    }),
  };
}
export type CarrierScene = ReturnType<typeof createCarrierScene>;
