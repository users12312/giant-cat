// 실패 엔딩 2개(사장님 11-26, 11-27 화면 손질):
//  · 이동장 = 시장에서 상인에게 catchMax 번 잡힘(merchants → marketPlay onCaught): 장면은 endCarrier.ts(안고 → 넣고 → 문 닫힘 → 창살 사이 얼굴) → 결과 카드
//  · 낮잠 = 시장 시간이 끝남(marketHud timeUp, 빅캣 못 감): 그 자리에서 하품 → 엎드려 몸 말고 잠(이김 엔딩과 같은 napPose) · 카메라가 고양이 둘레를 천천히 반 바퀴
//    (고양이 = 화면 가로 1/3 쯤, 돌 방향은 막힘이 적은 쪽) · 해가 기울어 어두워짐 · 상인들은 서서 쳐다봄 → 결과 카드
// 엔딩 동안 몸 반투명 끔(catPlayer.setFadeLock) · 조작 고양이는 장면 동안 쉼(ownsCat) · 상인 머리도 쉼(createCrowd) · 누르면(탭·클릭·스페이스) 건너뛰기.
// 숫자 shared/rules/marketEnding.ts carrier·nap.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { stamp } from '../../src/ui/stamps';
import type { CatPlayer } from '../catmove/catPlayer';
import { createCatPoser, createCrowd, napPose, cineOn, onSkip } from './endPose';
import { createCarrierScene } from './endCarrier';
import { occluders, clear } from './endShot';

const CR = RULES.marketEnding.carrier, NP = RULES.marketEnding.nap, D2R = Math.PI / 180;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export type FailKind = 'carrier' | 'nap';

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
  const carrier = createCarrierScene({ player: p, camera: cam, scene: o.scene, crowd: o.crowd, poser, start: o.start, envAt: o.envAt });
  let kind: FailKind | null = null, pt = 0, wait = 0, owned = false, carded = false, e0 = 1, lastT = 0;
  let offSkip: (() => void) | null = null;
  const cat0 = new THREE.Vector3(), cam0 = new THREE.Vector3(), look0 = new THREE.Vector3(), look = new THREE.Vector3(), tv = new THREE.Vector3();
  let catYaw = 0;
  // 낮잠 카메라: 도는 가운데 · 처음 각 · 방향(+1/-1) · 거리 · 막힌 곳 수(시험용)
  const napC = new THREE.Vector3();
  let a0 = 0, sgn = 1, napD = 1, napBad = 0;

  function card() {
    if (carded || !kind) return;
    carded = true; offSkip?.(); offSkip = null;
    stamp(kind === 'carrier' ? 'carrier' : 'nap');
    o.done(kind);
  }
  /** 낮잠 카메라 자리: 각 a(라디안)에서 napC 를 내려다봄 */
  function orbitAt(a: number, out: THREE.Vector3) {
    const e = NP.elev * D2R, r = napD * Math.cos(e);
    return out.set(napC.x + Math.sin(a) * r, napC.y + napD * Math.sin(e), napC.z + Math.cos(a) * r);
  }
  /** 낮잠: 조작을 넘겨받음(땅에 섰을 때) · 도는 거리 = 고양이 몸이 화면 가로의 frac 몫 · 방향 = 막힘 적은 쪽 */
  function ownNap() {
    owned = true; pt = 0;
    const s = p.state;
    cat0.set(s.x, s.ground, s.z); catYaw = s.yaw;
    cam0.copy(cam.position); cam.getWorldDirection(look0).multiplyScalar(cam0.distanceTo(cat0)).add(cam0);
    o.crowd.stand();
    napC.set(cat0.x, cat0.y + NP.look, cat0.z);
    const th = Math.tan(cam.fov * D2R / 2) * cam.aspect;
    napD = NP.span / (2 * th * NP.frac[cam.aspect < 1 ? 1 : 0]);
    a0 = Math.atan2(cam0.x - napC.x, cam0.z - napC.z);
    const list = occluders(o.scene, [p.cat.root, ...o.crowd.list.map((m) => m.h.root)]);
    const bad = (sg: number) => {
      let n = 0;
      for (let i = 1; i <= NP.samples; i++) if (!clear(list, napC, orbitAt(a0 + sg * NP.sweep * D2R * i / NP.samples, tv))) n++;
      return n;
    };
    const bp = bad(1), bm = bad(-1);
    sgn = bm < bp ? -1 : 1; napBad = Math.min(bp, bm);
  }

  function napStep(dt: number) {
    p.cat.root.position.copy(cat0); p.cat.root.rotation.set(0, catYaw, 0);
    const n = napPose(pt, NP.yawn, NP.lie, NP.curl, 0);
    poser.apply(n.pose, dt); p.cat.setShape('eyes_closed', n.eyes);
    orbitAt(a0 + sgn * NP.sweep * D2R * sm(pt / NP.orbit), tv); // 천천히 반 바퀴
    const w = sm(pt / NP.blend); // 놀이 카메라에서 이어짐
    cam.position.lerpVectors(cam0, tv, w);
    look.lerpVectors(look0, napC, w); cam.lookAt(look);
    o.renderer.toneMappingExposure = e0 * (1 - (1 - NP.dusk) * sm(pt / NP.card)); // 해가 기울어 어두워짐
    o.crowd.update(dt, napC, 0);
    if (pt >= NP.card) card();
  }

  return {
    get active() { return kind !== null; },
    get kind() { return kind; },
    /** 조작 고양이를 이 파일이 움직임(낮잠은 땅에 선 뒤부터) */
    get ownsCat() { return kind !== null && owned; },
    begin(k: FailKind) {
      if (kind) return;
      kind = k; pt = 0; wait = 0; carded = false; owned = false; lastT = 0;
      e0 = o.renderer.toneMappingExposure;
      cineOn(true);
      p.setFadeLock(true); // 카메라가 가까워도 몸을 흐리게 하지 않음
      offSkip = onSkip(() => this.skip());
      if (p.held) { const s = p.state; p.hold(null); p.reset(s.x, s.z, s.yaw * 180 / Math.PI, 0); } // 안겨 있었으면 그 자리 바닥에 내려놓음
      if (k === 'carrier') { owned = true; carrier.setup(); }
    },
    update(dt: number) {
      if (!kind) return;
      if (!owned) { // 낮잠: 공중이면 내려설 때까지(조작이 계속 움직임)
        wait += dt;
        if (p.state.mode !== 'air' || wait > 1.5) ownNap(); else return;
      }
      lastT = pt; pt += dt;
      if (kind === 'carrier') { carrier.step(dt, pt, lastT); if (pt >= CR.t.card) card(); }
      else napStep(dt);
    },
    /** 건너뛰기: 마지막 모습으로 결과 카드 */
    skip() {
      if (!kind || carded) return;
      if (!owned) ownNap();
      const end = kind === 'carrier' ? CR.t.card : NP.card;
      for (let i = 0; i < 3; i++) {
        lastT = pt; pt = end - 0.02 + i * 0.01;
        if (kind === 'carrier') carrier.step(1 / 60, pt, lastT); else napStep(1 / 60);
      }
      card();
    },
    /** [한 판 더]: 되돌림(상인 자리는 merchants.reset · 고양이 자리는 catPlayer.reset 이 맡음) */
    reset() {
      if (!kind) return;
      offSkip?.(); offSkip = null; cineOn(false);
      o.renderer.toneMappingExposure = e0;
      p.setFadeLock(false);
      if (p.held) p.hold(null);
      poser.release(); o.crowd.release(); carrier.reset();
      kind = null; owned = false;
    },
    /** 시험 손잡이(__ending.info().fail): 장면 단계 · 카메라 자리 고른 결과 · 몸 반투명(1 = 그대로) */
    info: () => ({
      kind, pt: +pt.toFixed(2), owned, carded, alpha: p.fadeAlpha,
      carrier: kind === 'carrier' ? carrier.info(pt) : null,
      nap: kind === 'nap' && owned ? { dist: +napD.toFixed(2), dir: sgn, blocked: napBad, sweep: NP.sweep } : null,
    }),
  };
}
export type FailEnd = ReturnType<typeof createFailEnd>;
