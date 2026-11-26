// 실패 엔딩 2개(사장님 11-26):
//  · 이동장 = 시장에서 상인에게 catchMax 번 잡힘(merchants → marketPlay onCaught): 어둠이 걷히면 입구에서 상인이 쭈그려 고양이를 둥근 이동장에 밀어 넣고 문을 닫음 → 결과 카드
//  · 낮잠 = 시장 시간이 끝남(marketHud timeUp, 빅캣 못 감): 그 자리에서 하품하고 엎드려 몸 말고 잠 · 해가 기울어 어두워짐 · 상인들은 서서 쳐다봄 → 결과 카드
// 조작 고양이는 장면 동안 쉼(ownsCat) · 상인 머리도 쉼(createCrowd) · 누르면(탭·클릭·스페이스) 건너뛰기. 숫자 shared/rules/marketEnding.ts carrier·nap.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RULES } from '../../shared/rules';
import { stamp } from '../../src/ui/stamps';
import { applyEnv } from '../house/houseLight';
import type { CatPlayer } from '../catmove/catPlayer';
import { createCatPoser, createCrowd, napPose, cineOn, onSkip, type Merchant } from './endPose';

const CR = RULES.marketEnding.carrier, NP = RULES.marketEnding.nap;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export type FailKind = 'carrier' | 'nap';

/** 이동장: 둥근 상자(앞면 가운데를 뜯어 문 구멍) + 위 손잡이 + 쇠살 문(경첩 = 구멍 왼쪽, rotation.y 0 = 닫힘). 원점 = 바닥 가운데, 문은 +z 쪽 */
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
  // 쇠살 문: 테 + 세로 살 다섯
  const bars: THREE.BufferGeometry[] = [], tb = 0.014;
  const bar = (x: number, y: number, sx: number, sy: number) => { const b = new THREE.BoxGeometry(sx, sy, tb); b.translate(x, y, 0); bars.push(b); };
  bar(ow / 2, oh / 2 - tb / 2, ow, tb); bar(ow / 2, -oh / 2 + tb / 2, ow, tb); bar(tb / 2, 0, tb, oh); bar(ow - tb / 2, 0, tb, oh);
  for (let i = 1; i <= 5; i++) bar(ow * i / 6, 0, 0.008, oh - tb);
  const door = new THREE.Mesh(mergeGeometries(bars)!, new THREE.MeshStandardMaterial({ color: 0x8a8f93, roughness: 0.4, metalness: 0.6 }));
  for (const b of bars) b.dispose();
  const hinge = new THREE.Group();
  hinge.position.set(-ow / 2, h / 2, d / 2 + 0.004);
  hinge.add(door);
  g.add(shell, pad, hinge);
  g.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = false; m.receiveShadow = true; } });
  g.visible = false;
  return { g, hinge, d };
}

export interface FailOpts {
  player: CatPlayer; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; scene: THREE.Scene;
  crowd: ReturnType<typeof createCrowd>;
  start: { x: number; z: number; yaw: number };
  envAt(x: number, z: number): THREE.Texture;
  /** 결과 카드(실패 문구) */
  done(kind: FailKind): void;
}

export function createFailEnd(o: FailOpts) {
  const p = o.player, cam = o.camera, poser = createCatPoser(p.cat);
  const car = makeCarrier();
  o.scene.add(car.g);
  let kind: FailKind | null = null, pt = 0, wait = 0, owned = false, carded = false, e0 = 1, lastT = 0;
  let boss: Merchant | null = null, offSkip: (() => void) | null = null;
  const cat0 = new THREE.Vector3(), cam0 = new THREE.Vector3(), look0 = new THREE.Vector3(), look = new THREE.Vector3(), tv = new THREE.Vector3(), tw = new THREE.Vector3();
  let catYaw = 0;
  const C = new THREE.Vector3(); // 이동장 자리
  const inZ = () => C.z - 0.02, outZ = () => C.z + car.d / 2 + 0.45; // 고양이가 들어가 멈추는 자리 · 처음 자리(구멍 앞)

  function card() {
    if (carded || !kind) return;
    carded = true; offSkip?.(); offSkip = null;
    stamp(kind === 'carrier' ? 'carrier' : 'nap');
    o.done(kind);
  }
  /** 낮잠: 조작을 넘겨받음(땅에 섰을 때) */
  function ownNap() {
    owned = true; pt = 0;
    const s = p.state;
    cat0.set(s.x, s.ground, s.z); catYaw = s.yaw;
    cam0.copy(cam.position); cam.getWorldDirection(look0).multiplyScalar(cam0.distanceTo(cat0)).add(cam0);
    o.crowd.stand();
  }
  /** 이동장: 입구에서 어둠이 걷힐 때 바로(잡혀 옮겨진 직후) */
  function setupCarrier() {
    owned = true; pt = 0;
    const S = o.start;
    C.set(S.x, 0, S.z - 1.05);
    car.g.position.copy(C); car.g.rotation.set(0, 0, 0); car.hinge.rotation.y = -1.9; car.g.visible = true;
    applyEnv(car.g, o.envAt(C.x, C.z), 0.9);
    catYaw = Math.PI; cat0.set(S.x, 0, outZ());
    o.crowd.stand();
    boss = o.crowd.list.reduce<Merchant | null>((b, m) => (!b || m.h.root.position.distanceTo(cat0) < b.h.root.position.distanceTo(cat0) ? m : b), null);
    if (boss) { // 고양이 뒤에서 쭈그려 밀어 넣음
      const mv = boss.h.brain.mover;
      mv.pos.set(S.x, 0, cat0.z + 0.55); mv.yaw = Math.PI;
      boss.h.root.position.copy(mv.pos); boss.h.root.rotation.y = mv.yaw;
      boss.h.body.settle('Crouch_Idle_Loop'); boss.h.body.lean(22);
    }
    const tall = cam.aspect < 1;
    cam.position.set(S.x + (tall ? 2.1 : 1.65), tall ? 1.15 : 0.85, C.z + (tall ? 1.15 : 0.8));
    look.set(S.x, 0.22, C.z + 0.38); cam.lookAt(look);
  }

  function carrierStep(dt: number) {
    const [p0, p1] = CR.push, [c0, c1] = CR.close;
    const u = sm((pt - p0) / (p1 - p0)), z = cat0.z + (inZ() - cat0.z) * u;
    p.cat.root.position.set(cat0.x, 0, z); p.cat.root.rotation.set(0, catYaw, 0);
    const walked = cat0.z - z, sp = Math.max(1e-3, p.cat.speedOf('walk'));
    const go = sm((pt - p0) / 0.25) * (1 - sm((pt - p1) / 0.25)), lieW = sm((pt - p1) / 0.3);
    poser.apply([['idle', pt, (1 - go) * (1 - lieW)], ['walk', walked / sp, go * (1 - lieW)], ['stand_to_lie', Math.max(0, pt - p1) * 1.2, lieW * (1 - sm((pt - p1 - 1.25) / 0.3))], ['loaf', pt, sm((pt - p1 - 1.25) / 0.3)]], dt);
    p.cat.setLookTarget(pt > c1 ? cam.position : null, true); // 닫히고 나서 뒤돌아봄(목이 닿는 만큼)
    car.hinge.rotation.y = -1.9 * (1 - sm((pt - c0) / (c1 - c0)));
    if (lastT < c1 && pt >= c1) p.sfx.tap();
    const wob = pt > c1 ? Math.exp(-(pt - c1) * 3) : 0;
    car.g.rotation.z = 0.05 * Math.sin((pt - c1) * 22) * wob; car.g.rotation.x = 0.02 * Math.sin((pt - c1) * 17) * wob; // 안에서 버둥
    if (boss) {
      const b = boss.h.body, r = boss.h.root.position, standUp = pt > c1 + 0.3;
      r.z = boss.h.brain.mover.pos.z = cat0.z + 0.55 - 0.3 * u; // 쭈그린 채 조금 따라 들어감
      if (standUp) { b.play('Idle_Loop', { fade: 0.6 }); b.lean(0); b.reach('L', null); b.reach('R', null); }
      else { // 두 손: 고양이 엉덩이를 밂 → 문을 닫음(북쪽을 보므로 왼손 = -x)
        const shut = pt >= c0, hx = shut ? C.x + 0.12 : cat0.x, hy = shut ? 0.25 : 0.17, hz = shut ? C.z + car.d / 2 + 0.02 : z + 0.2;
        b.reach('L', tv.set(hx - 0.07, hy, hz), tw.set(r.x - 0.5, 0.5, r.z), 0.9);
        b.reach('R', tv.set(hx + 0.07, hy, hz), tw.set(r.x + 0.5, 0.5, r.z), 0.9);
      }
      b.lookAt(tv.set(C.x, 0.25, C.z), 0.9);
    }
    o.crowd.update(dt, tv.set(C.x, 0.3, C.z), 0, boss);
    if (pt >= CR.card) card();
  }
  function napStep(dt: number) {
    const u = Math.min(1, pt / NP.card);
    p.cat.root.position.copy(cat0); p.cat.root.rotation.set(0, catYaw, 0);
    const n = napPose(pt, NP.yawn, NP.lie, NP.curl, 0);
    poser.apply(n.pose, dt); p.cat.setShape('eyes_closed', n.eyes);
    tv.copy(cat0).setY(cat0.y + 0.18);
    cam.position.lerpVectors(cam0, tw.copy(cam0).lerp(tv, NP.push), sm(u)); // 고양이 쪽으로 조금 다가감
    look.lerpVectors(look0, tv, sm(pt / 1.2)); cam.lookAt(look);
    o.renderer.toneMappingExposure = e0 * (1 - (1 - NP.dusk) * sm(u)); // 해가 기울어 어두워짐
    o.crowd.update(dt, tv, 0);
    if (pt >= NP.card) card();
  }

  return {
    get active() { return kind !== null; },
    get kind() { return kind; },
    /** 조작 고양이를 이 파일이 움직임(낮잠은 땅에 선 뒤부터) */
    get ownsCat() { return kind !== null && owned; },
    begin(k: FailKind) {
      if (kind) return;
      kind = k; pt = 0; wait = 0; carded = false; owned = false; lastT = 0; boss = null;
      e0 = o.renderer.toneMappingExposure;
      cineOn(true);
      offSkip = onSkip(() => this.skip());
      if (p.held) { const s = p.state; p.hold(null); p.reset(s.x, s.z, s.yaw * 180 / Math.PI, 0); } // 안겨 있었으면 그 자리 바닥에 내려놓음
      if (k === 'carrier') setupCarrier();
    },
    update(dt: number) {
      if (!kind) return;
      if (!owned) { // 낮잠: 공중이면 내려설 때까지(조작이 계속 움직임)
        wait += dt;
        if (p.state.mode !== 'air' || wait > 1.5) ownNap(); else return;
      }
      lastT = pt; pt += dt;
      if (kind === 'carrier') carrierStep(dt); else napStep(dt);
    },
    /** 건너뛰기: 마지막 모습으로 결과 카드 */
    skip() {
      if (!kind || carded) return;
      if (!owned) ownNap();
      const end = kind === 'carrier' ? CR.card : NP.card;
      for (let i = 0; i < 3; i++) { lastT = pt; pt = end - 0.02 + i * 0.01; if (kind === 'carrier') carrierStep(1 / 60); else napStep(1 / 60); }
      card();
    },
    /** [한 판 더]: 되돌림(상인 자리는 merchants.reset · 고양이 자리는 catPlayer.reset 이 맡음) */
    reset() {
      if (!kind) return;
      offSkip?.(); offSkip = null; cineOn(false);
      o.renderer.toneMappingExposure = e0;
      poser.release(); o.crowd.release();
      car.g.visible = false; car.g.rotation.set(0, 0, 0);
      kind = null; owned = false; boss = null;
    },
    info: () => ({ kind, pt: +pt.toFixed(2), owned, carded, door: +car.hinge.rotation.y.toFixed(2), boss: boss?.def.id ?? null }),
  };
}
export type FailEnd = ReturnType<typeof createFailEnd>;
