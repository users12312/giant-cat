// 내 광부 조종: 행성 표면 위를 걷고, 바위 앞에서 곡괭이질. 입력은 이 클래스의 함수로만 들어온다.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { arcDistance, flatten, moveAlong, placeOnSurface, slerpDir, R } from '../core/sphere';
import { Miner } from './miner';
import { resolve, Solid } from './collide';

export type ArriveKind = 'ground' | 'rock' | 'shop' | 'cat';
interface Goal { dir: THREE.Vector3; stop: number; kind: ArriveKind; id?: string; arrived: boolean; face?: THREE.Vector3 }

export interface ControllerEvents {
  onHit?(rockId: string): void; // 곡괭이가 바위에 닿은 순간
  onArrive?(kind: ArriveKind, id?: string): void;
}

const HIT_GAP = 1 / RULES.mining.maxHitsPerSec;

export class MinerController {
  dir: THREE.Vector3; // 표면 위 단위 방향
  fwd = new THREE.Vector3(0, 0, 1); // 표면에 붙은 앞 방향
  private goal: Goal | null = null;
  private holding = false;
  private queued = 0;
  private cooldown = 0;
  private tmp = new THREE.Vector3();
  /** 카메라가 보는 방향(표면에 붙은 접선). 화면 기준 이동에 쓴다 — game 이 매 프레임 넣어 준다 */
  camHeading = new THREE.Vector3(0, 0, 1);
  /** 바위·건물 같은 안 움직이는 장애물 / 고양이처럼 매 프레임 바뀌는 장애물 */
  solids: Solid[] = [];
  dynamicSolids: Solid[] = [];
  private mv = { x: 0, y: 0, run: false };
  private stuck = 0;
  private pendingStep = 0;
  private moving = false;
  private lastStep = new THREE.Vector3();

  constructor(public miner: Miner, startDir: THREE.Vector3, lookAt: THREE.Vector3, public events: ControllerEvents = {}) {
    this.dir = startDir.clone().normalize();
    this.faceToward(lookAt, true);
    this.apply();
  }

  get position() { return this.miner.root.position; }
  get walking() { return !!this.goal && !this.goal.arrived; }
  /** 직접 이동: x 오른쪽(+)/왼쪽(-), y 앞(+)/뒤(-), 각각 -1..1. 0,0 이면 멈춤 */
  setMove(x: number, y: number, run = false) { this.mv.x = x; this.mv.y = y; this.mv.run = run; }
  get isMoving() { return this.moving; }
  /** 가던 길·캐기 멈추기 */
  stop() { this.goal = null; this.holding = false; this.queued = 0; this.stuck = 0; }
  /** 제자리에서 바위 캐기(버튼·키). 누르고 있는 동안 계속 */
  actionMine(on: boolean, id?: string, rockCenter?: THREE.Vector3) {
    if (on && id && rockCenter) {
      if (!(this.goal && this.goal.kind === 'rock' && this.goal.id === id && this.goal.arrived))
        this.goal = { dir: this.dir.clone(), stop: 0, kind: 'rock', id, arrived: true, face: rockCenter.clone() };
      this.holding = true; this.queued = 1;
    } else this.holding = false;
  }
  /** 어떤 점 쪽으로 몸 돌리기(바로) */
  faceAt(p: THREE.Vector3) { this.faceToward(p, true); }
  get busyMining() { return !!this.goal && this.goal.kind === 'rock' && this.goal.arrived; }

  walkTo(dir: THREE.Vector3, stop = 0.05, kind: ArriveKind = 'ground', id?: string, face?: THREE.Vector3) {
    this.goal = { dir: dir.clone().normalize(), stop, kind, id, arrived: false, face: face?.clone() };
    this.holding = false; this.queued = 0;
  }

  /** 바위 한 번 두드리기(탭). 걷는 중이면 도착한 뒤 한 번 친다 */
  hitRock(dir: THREE.Vector3, id: string, stop: number, face?: THREE.Vector3) {
    if (this.goal && this.goal.kind === 'rock' && this.goal.id === id) {
      this.queued = Math.min(this.queued + 1, 2);
    } else {
      this.walkTo(dir, stop, 'rock', id, face);
      this.queued = 1;
    }
  }
  /** 꾹 누르기 시작/끝 — 누르는 동안 계속 캔다 */
  holdRock(on: boolean, dir?: THREE.Vector3, id?: string, stop = 1, face?: THREE.Vector3) {
    if (on && dir && id) {
      if (!(this.goal && this.goal.kind === 'rock' && this.goal.id === id)) this.walkTo(dir, stop, 'rock', id, face);
      this.holding = true;
    } else this.holding = false;
  }

  private faceToward(p: THREE.Vector3, snap = false) {
    const n = this.dir;
    const d = this.tmp.copy(p).normalize().sub(n.clone().multiplyScalar(p.clone().normalize().dot(n)));
    if (d.lengthSq() < 1e-8) return;
    d.normalize();
    if (snap) this.fwd.copy(d);
    else this.fwd.lerp(d, 0.35).normalize();
  }

  private apply() {
    const n = this.dir;
    this.fwd.addScaledVector(n, -this.fwd.dot(n));
    if (this.fwd.lengthSq() < 1e-8) this.fwd.set(1, 0, 0).addScaledVector(n, -n.x);
    this.fwd.normalize();
    placeOnSurface(this.miner.root, n, 0, this.fwd);
  }

  update(dt: number) {
    const mv = this.mv, mag = Math.min(1, Math.hypot(mv.x, mv.y));
    const before = this.dir.clone();
    const speedMax = RULES.miner.walkSpeed * (mv.run ? RULES.miner.runMultiplier : 1);
    let walk = 0;
    let hint: THREE.Vector3 | null = null;
    this.moving = false;
    if (mag > 0.05) {
      // 직접 이동: 카메라 기준(위 = 카메라에서 멀어지는 쪽)
      if (this.goal) this.stop();
      const n = this.dir, f = this.camHeading;
      if (flatten(f, n)) {
        const right = new THREE.Vector3().crossVectors(f, n);
        const d = f.clone().multiplyScalar(mv.y).addScaledVector(right, mv.x).normalize();
        const step = speedMax * mag * dt;
        moveAlong(this.dir, d, step);
        hint = d;
        // 부드럽게 이동 방향 보기(위쪽 방향이 달라도 뒤집히지 않게 각도로 돌린다)
        const fw = this.fwd;
        flatten(fw, n);
        const ang = Math.atan2(n.dot(this.tmp.crossVectors(fw, d)), fw.dot(d));
        fw.applyAxisAngle(n, ang * (1 - Math.exp(-14 * dt)));
        walk = Math.min(1, mag * (mv.run ? 1.5 : 1));
        this.moving = true;
      }
    } else {
      const g = this.goal;
      if (g && !g.arrived) {
        const total = arcDistance(this.dir, g.dir);
        const remain = total - g.stop;
        if (remain <= 0.03) {
          g.arrived = true; this.stuck = 0;
          if (g.kind !== 'rock') { this.goal = null; if (g.face) this.faceToward(g.face.clone().normalize().multiplyScalar(R), true); }
          this.events.onArrive?.(g.kind, g.id);
        } else {
          const step = Math.min(RULES.miner.walkSpeed * dt, remain);
          const next = slerpDir(this.dir, g.dir, step / total);
          hint = next.clone().sub(this.dir);
          if (flatten(hint, this.dir)) {
            // 장애물에 걸려 못 가면 1.5초 뒤 포기
            this.dir.copy(next).normalize();
          } else hint = null;
          walk = 1;
          this.moving = true;
          this.pendingStep = step;
        }
      } else if (g && g.arrived && g.kind === 'rock') {
        // 바위 쪽 바라보기 + 캐기
        this.faceToward((g.face ?? g.dir).clone().normalize().multiplyScalar(R));
        this.cooldown -= dt;
        if (this.cooldown <= 0 && (this.queued > 0 || this.holding)) {
          if (this.queued > 0) this.queued--;
          this.cooldown = HIT_GAP;
          const id = g.id!;
          this.miner.swing(() => this.events.onHit?.(id));
        }
      }
    }
    // 부딪힘: 장애물 밖으로 밀어내기
    resolve(this.dir, this.solids, RULES.miner.bodyRadius, hint);
    resolve(this.dir, this.dynamicSolids, RULES.miner.bodyRadius, hint);
    const moved = arcDistance(before, this.dir);
    if (this.moving && this.goal && !this.goal.arrived) {
      // 탭 걷기: 따라 걸은 실제 방향으로 몸을 돌리고, 계속 막히면 멈춘다
      const hd = this.lastStep.copy(this.dir).sub(before);
      if (flatten(hd, this.dir)) this.fwd.lerp(hd, 1 - Math.exp(-14 * dt)).normalize();
      this.stuck = moved < this.pendingStep * 0.3 ? this.stuck + dt : Math.max(0, this.stuck - dt);
      if (this.stuck > 1.5) { this.goal = null; this.stuck = 0; walk = 0; }
    }
    this.cooldown = Math.max(this.cooldown, -1);
    this.miner.setWalk(walk);
    this.apply();
    this.miner.update(dt);
  }
}
