// 내 광부 조종: 행성 표면 위를 걷고, 바위 앞에서 곡괭이질. 입력은 이 클래스의 함수로만 들어온다.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { arcDistance, placeOnSurface, slerpDir, R } from '../core/sphere';
import { Miner } from './miner';

export type ArriveKind = 'ground' | 'rock' | 'shop';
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

  constructor(public miner: Miner, startDir: THREE.Vector3, lookAt: THREE.Vector3, public events: ControllerEvents = {}) {
    this.dir = startDir.clone().normalize();
    this.faceToward(lookAt, true);
    this.apply();
  }

  get position() { return this.miner.root.position; }
  get walking() { return !!this.goal && !this.goal.arrived; }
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
    const g = this.goal;
    let walk = 0;
    if (g && !g.arrived) {
      const total = arcDistance(this.dir, g.dir);
      const remain = total - g.stop;
      if (remain <= 0.03) {
        g.arrived = true;
        if (g.kind !== 'rock') { this.goal = null; if (g.face) this.faceToward(g.face.clone().normalize().multiplyScalar(R), true); }
        this.events.onArrive?.(g.kind, g.id);
      } else {
        const step = Math.min(RULES.miner.walkSpeed * dt, remain);
        const next = slerpDir(this.dir, g.dir, step / total);
        const heading = next.clone().sub(this.dir);
        if (heading.lengthSq() > 1e-12) {
          heading.addScaledVector(this.dir, -heading.dot(this.dir)).normalize();
          this.fwd.lerp(heading, 1 - Math.exp(-14 * dt)).normalize();
        }
        this.dir.copy(next).normalize();
        walk = 1;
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
    this.cooldown = Math.max(this.cooldown, -1);
    this.miner.setWalk(walk);
    this.apply();
    this.miner.update(dt);
  }
}
