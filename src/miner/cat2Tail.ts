// 새 광부 고양이(cat2) 꼬리: 5마디 용수철 사슬 + 꼬리 상태(있음·뭉툭·다시 자람) + 든 꼬리(최대 3개, 그리기는 cat2Tails.ts 가 한꺼번에).
// 사슬: 마디마다 "세상 기준 방향"이 앞 마디를 용수철로 따라감(끝으로 갈수록 느리게 ×tailFall) → 몸을 틀면 꼬리가 늦게 휘고, 멈추면 흔들리다 섬.
//  옆 가속·급정지·위아래 움직임엔 관성처럼 반대로 휨. 끝이 땅 밑으로 가면 들어 올림(땅 안 뚫음).
// 꼬리 없음 = 첫 마디 크기 0(꼬리 전체가 뿌리 한 점으로 접힘) + 뭉툭 혹 크기 1. 다시 자람 = 0 → 1 로 쑥(조금 넘쳤다 돌아옴).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { spring, sp, clamp, band, backOut, type Spring } from './cat2Pose';
import type { MoodVals, Traits } from './cat2Mood';

const A = RULES.cat2Anim;
const N = 5;
export type TailState = 'on' | 'stub' | 'grow';

export interface TailIn {
  bodyYaw: number;   // 몸이 세상에서 바라보는 각(이어 붙인 값, 몸 비틀기 포함)
  bodyLift: number;  // 몸 앞 기울기(+ 앞) → 꼬리는 그만큼 들림
  accS: number; accF: number; vy: number; // 옆·앞 가속(m/초², 캐릭터 기준) · 위아래 속도(모델 단위/초)
  wagPhase: number; w: number; run: number; t: number;
  mood: MoodVals; fast: number; // 동작이 더하는 살랑 배율(성공 때 빨라짐)
  lift: number; whip: number; // 동작이 더하는 들기 · 휘두름
  near: boolean; // 뼈를 실제로 그리는 중(땅 검사)
}

// 든 꼬리 자리(모델 단위, body_low 기준): 엉덩이 왼쪽 · 오른쪽 · 가운데 조금 위. [x, y, z, 옆 각, 들림]
const SLOTS: [number, number, number, number, number][] = [
  [-0.17, 0.2, -0.2, 0.75, 0.35], [0.2, 0.16, -0.22, -0.55, 0.3], [0.0, 0.32, -0.26, 0.15, 0.85],
];

export class Tail {
  private wy: Spring[] = []; private wp: Spring[] = [];
  private prevYaw = 0; private first = true;
  private liftAxis: THREE.Vector3;
  state: TailState = 'on';
  private growT = 1;
  private stub = spring(0); private puff = spring(0);
  carried = 0; gold = false;
  private sway: Spring[][] = [[spring(), spring()], [spring(), spring()], [spring(), spring()]];
  holdT = -1; // >0 이면 맨 마지막 든 꼬리를 왼손에 번쩍 든 채(초), 0 ~ -0.2 = 엉덩이로 옮겨 가는 중
  bend = 0; lift = 0; // 먼 단계용: 꼬리 끝이 몸 기준으로 옆으로 휜 각 · 들린 각
  private floorFix = 0;
  private _q = new THREE.Quaternion(); private _qy = new THREE.Quaternion(); private _v = new THREE.Vector3(); private _up = new THREE.Vector3(0, 1, 0);

  constructor(private bones: THREE.Object3D[], private stubBone: THREE.Object3D, tipDir: THREE.Vector3, private tr: Traits) {
    for (let i = 0; i < N; i++) { this.wy.push(spring()); this.wp.push(spring()); }
    const d = tipDir.clone().setY(0).normalize();
    this.liftAxis = new THREE.Vector3(-d.z, 0, d.x); // 꼬리 방향 × 위 → 이 축으로 + 돌리면 꼬리 끝이 들림
  }

  set(s: TailState) {
    if (s === 'grow') { if (this.state !== 'on') { this.state = 'grow'; this.growT = 0; } return; }
    this.state = s; this.growT = s === 'on' ? 1 : 0;
  }
  /** 놀람: 꼬리(또는 뭉툭 혹) 순간 부풂 */
  fluff(k = 1) { this.puff.v += 6 * k; this.stub.v += 5 * k; }
  /** 숨기기(나중 그리기에서 뺌)용: 지금 꼬리 크기 0~1 */
  amount() { return this.state === 'on' ? 1 : this.state === 'stub' ? 0 : backOut(Math.min(1, this.growT), 2.2); }

  update(dt: number, p: TailIn, tipY: () => number) {
    const m = p.mood, tr = this.tr;
    // ── 몸이 돈 만큼(사슬이 세상 기준이라 저절로 늦게 따라옴). 한 번에 크게 홱 돌면(순간 이동) 0.5 까지만
    let dy = p.bodyYaw - this.prevYaw; this.prevYaw = p.bodyYaw;
    if (this.first) { dy = 0; this.first = false; for (const s of this.wy) s.x = p.bodyYaw; }
    if (Math.abs(dy) > 0.5) { const over = dy - Math.sign(dy) * 0.5; for (const s of this.wy) s.x += over; }
    // ── 살랑: 걸을 땐 걸음 반 박자, 가만히 있으면 느리게. 감정이 세기·빠르기를 바꿈
    const wagA = Math.max(0, (A.tailWag + A.tailWagRun * p.run) * p.w + A.tailIdle * (1 - p.w)) * Math.max(0, 1 + m.wag) * tr.wag * (1 + p.fast);
    const hz = (1 + m.wagHz + p.fast * 2) * tr.speed;
    const idleP = p.t * (Math.PI * 2 / A.tailIdleSec) * hz + tr.phase;
    const wagBase = p.w > 0.2 ? p.wagPhase * 0.5 : idleP;
    const side = -p.accS * A.tailAcc; // 옆 가속 반대로(관성)
    const lift0 = 0.05 + tr.tail + m.tailLift + p.lift - p.accF * A.tailAcc * 0.5 - p.vy * A.tailLiftV + 0.04 * p.run + this.floorFix;
    let hzN = A.tailHz * tr.speed, prevY = p.bodyYaw, prevP = p.bodyLift * 0.3; // 몸이 앞으로 기울어도 꼬리는 세상 기준으로 거의 수평(70% 되돌림)
    const shiver = m.shiver * Math.sin(p.t * 47) * 0.06;
    for (let i = 0; i < N; i++) {
      const f = i / (N - 1);
      const wag = Math.sin(wagBase - i * 0.55) * wagA * (0.35 + f * 0.45) + Math.sin(p.t * 19 - i) * p.whip * 0.25 + (i === N - 1 ? shiver : 0);
      const ty = prevY + wag + side * (0.4 + f);
      const tp = prevP + lift0 * (i === 0 ? 0.55 : 0.18) + (i >= 3 ? shiver * 0.6 : 0);
      sp(this.wy[i], ty, hzN, A.tailZ, dt);
      sp(this.wp[i], tp, hzN * 1.1, A.tailZ + 0.05, dt);
      // 마디 사이 각 제한(꺾이지 않게)
      const ry = this.wy[i].x - prevY, rp = this.wp[i].x - prevP, lim = i === 0 ? 0.3 : A.tailMaxJ; // 뿌리는 조금만
      if (Math.abs(ry) > lim) { this.wy[i].x = prevY + Math.sign(ry) * lim; this.wy[i].v *= 0.5; }
      if (Math.abs(rp) > lim) { this.wp[i].x = prevP + Math.sign(rp) * lim; this.wp[i].v *= 0.5; }
      prevY = this.wy[i].x; prevP = this.wp[i].x; hzN *= A.tailFall;
    }
    // ── 뼈에 넣기(마디마다 앞 마디 기준 각)
    let py = p.bodyYaw, pp = p.bodyLift;
    for (let i = 0; i < N; i++) {
      const ry = this.wy[i].x - py, rp = this.wp[i].x - pp;
      py = this.wy[i].x; pp = this.wp[i].x;
      this._qy.setFromAxisAngle(this._up, ry);
      this.bones[i].quaternion.setFromAxisAngle(this.liftAxis, rp).premultiply(this._qy);
    }
    // ── 상태: 크기
    if (this.state === 'grow') { this.growT += dt / A.growSec; if (this.growT >= 1) { this.state = 'on'; this.growT = 1; } }
    sp(this.puff, m.puff, 5, 0.35, dt);
    const g = this.amount();
    sp(this.stub, this.state === 'stub' ? 1 : this.state === 'grow' ? 1 - band(this.growT, 0, 0.5) : 0, 7, 0.4, dt);
    const s = Math.max(1e-3, g * (1 + Math.max(-0.2, this.puff.x)));
    this.bones[0].scale.setScalar(s);
    this.stubBone.scale.setScalar(Math.max(1e-3, this.stub.x * (1 + Math.max(0, this.puff.x) * 1.2)));
    // ── 땅 검사(가까이 그릴 때만): 끝이 땅에 닿으면 다음 프레임에 들어 올림
    if (p.near && g > 0.5) {
      const y = tipY();
      this.floorFix = clamp(this.floorFix + (y < A.tailFloor ? (A.tailFloor - y) * 4 : -dt * 0.6), 0, 0.9);
    } else this.floorFix = Math.max(0, this.floorFix - dt);
    // ── 든 꼬리 출렁(몸 가속·위아래에 반응)
    for (let i = 0; i < 3; i++) {
      const k = A.carrySway * (1 + i * 0.15);
      sp(this.sway[i][0], clamp(-p.accS * 0.04 * k + Math.sin(p.wagPhase * 0.5 + i) * 0.12 * p.w, -0.7, 0.7), 3.2 - i * 0.3, 0.35, dt);
      sp(this.sway[i][1], clamp(-p.vy * 0.25 * k - p.accF * 0.02 * k, -0.6, 0.6), 3.5 - i * 0.3, 0.3, dt);
    }
    if (this.holdT > -0.2) this.holdT = Math.max(-0.2, this.holdT - dt);
    this.bend = this.wy[N - 2].x - p.bodyYaw; this.lift = this.wp[N - 2].x - p.bodyLift;
  }

  /** 든 꼬리 i 의 자리(body_low 뼈 기준 모델 단위 변환)를 out 에 */
  slotMatrix(i: number, out: THREE.Matrix4) {
    const s = SLOTS[i], sw = this.sway[i];
    this._qy.setFromAxisAngle(this._up, s[3] + sw[0].x);
    this._q.setFromAxisAngle(this.liftAxis, s[4] + sw[1].x).premultiply(this._qy);
    return out.compose(this._v.set(s[0], s[1], s[2]), this._q, ONE);
  }
}
const ONE = new THREE.Vector3(1.05, 1.05, 1.05); // 든 꼬리 크기(11-18: 0.85 → 1.05, 누가 몇 개 들었는지 잘 보이게)
