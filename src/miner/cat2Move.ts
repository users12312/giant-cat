// 새 광부 고양이(cat2) 움직임 층: 걷기 박자 · 가속도 기울기 · 출발 웅크림 · 급정지 쏠림 · 통통·뒤뚱 · 숨 · 무게 옮기기 · 작은 짓(가만히 있을 때).
// 몸은 "속도"가 아니라 "가속도·회전"에 반응한다(atan2(가속, 9.8) × 0.5, 상한 22도). 가속도는 setMotion 이 준 속도에서 재고,
// 안 주면 setWalk 값(걷기 1 = walkMps m/초)과 root 의 바라보는 각(rotation.y) 변화로 잰다 → 게임 코드를 안 고쳐도 돈다.
// 숫자는 rules.cat2Anim(근거 docs/기록/조사-움직임-1117.md 1·5·8장).
import { RULES } from '../../shared/rules';
import { spring, sp, clamp, clamp01, wrap, rnd, follow } from './cat2Pose';
import type { Traits, MoodVals } from './cat2Mood';

const A = RULES.cat2Anim;
const { sin, cos, abs, max, min, atan2, PI } = Math;
export type Fidget = 'look' | 'earFlick' | 'tailFlick' | 'tap' | 'stretch' | null;

export class Move {
  walk = 0; walkT = 0; phase = 0; w = 0; run = 0;
  private prevSin = 0; private moving = 0;
  // 운동(캐릭터 기준)
  speed = 0; private prevSpeed = 0; accF = 0; accS = 0; yawRate = 0;
  yaw = 0; private prevFace = 0; private firstYaw = true; // 이어 붙인 바라보는 각
  private motion = { vx: 0, vz: 0, face: 0, age: 9 };
  // 용수철
  lean = spring(); lurch = spring(); bank = spring(); squash = spring(); wobX = spring(); wobZ = spring(); flop = spring();
  // 숨·무게
  private weightSide = 1; private weightIn = rnd(2, 8); weight = spring();
  // 작은 짓
  fidget: Fidget = null; fidT = 0; fidSec = 1; fidSide = 1;
  private fidIn: number; private stretchIn: number;
  stepped = false; s = 0; c = 0;
  y = 0; vy = 0; private prevY = 0;
  breathe = 0;

  constructor(private tr: Traits) {
    this.fidIn = rnd(A.fidgetMin, A.fidgetMax) * tr.fidget * Math.random();
    this.stretchIn = rnd(A.stretchMin, A.stretchMax) * (0.3 + Math.random());
  }
  setMotion(vx: number, vz: number, face: number) { this.motion.vx = vx; this.motion.vz = vz; this.motion.face = face; this.motion.age = 0; }

  /** rootYaw = root.rotation.y. 돌려줌 없음(값은 필드에) */
  update(dt: number, t: number, rootYaw: number, mood: MoodVals, busy: boolean, extraY: number) {
    const tr = this.tr, m = this.motion;
    this.walk += (this.walkT - this.walk) * (1 - Math.exp(-A.walkEase * dt));
    const w = this.w = min(1, this.walk), run = this.run = clamp01((this.walk - 1) / 0.6);
    this.phase += dt * (A.stepRate * w + A.stepRateRun * run + A.stepRateSprint * max(0, this.walk - 1.6)) * (0.92 + 0.08 * tr.speed);
    const s = this.s = sin(this.phase); this.c = cos(this.phase);
    this.stepped = false;
    if (w > 0.25 && (s > 0) !== (this.prevSin > 0)) { // 발이 땅에 닿음: 꾹 + 귀꼬리 톡 + 윗몸 살짝 흔들
      this.squash.v -= (A.stepSquash + run * A.stepSquashRun) * w; this.flop.v -= 0.8 * w; this.wobZ.v += (s > 0 ? 1 : -1) * 0.6 * w;
      this.stepped = true;
    }
    this.prevSin = s;

    // ── 속도·바라보는 각 → 가속도(캐릭터 기준 앞·옆)
    m.age += dt;
    const useM = m.age < 0.25;
    const face = useM ? m.face : rootYaw;
    if (this.firstYaw) { this.prevFace = face; this.yaw = face; this.firstYaw = false; }
    const dy = wrap(face - this.prevFace); this.prevFace = face; this.yaw += dy;
    const fwd = useM ? (m.vx * sin(face) + m.vz * cos(face)) * A.motionMps : this.walk * A.walkMps;
    this.speed = follow(this.speed, fwd, 0.05, dt);
    const rawAcc = (this.speed - this.prevSpeed) / max(dt, 1e-3); this.prevSpeed = this.speed;
    this.accF = follow(this.accF, clamp(rawAcc, -40, 40), 0.05, dt);
    this.yawRate = follow(this.yawRate, clamp(dy / max(dt, 1e-3), -12, 12), 0.06, dt);
    this.accS = follow(this.accS, clamp(this.speed * this.yawRate, -30, 30), 0.05, dt);

    // ── 출발 웅크림 · 급정지 쏠림
    if (this.walkT > 0.3 && this.moving === 0) this.squash.v -= A.startCrouch;
    this.moving = this.walkT < 0.05 ? 0 : 1;

    // ── 기울기: 가속 쪽으로(달리는 사람처럼), 감속은 덜. 관성 쏠림은 따로(급정지 때 앞으로)
    const accLean = atan2(max(this.accF, -3), 9.8) * A.accLean;
    sp(this.lean, clamp(accLean + A.leanWalk * w + A.leanRun * run, -A.leanMax, A.leanMax), A.leanHz, A.leanZ, dt);
    sp(this.lurch, clamp(-this.accF * A.lurchGain, -A.lurchMax * 0.5, A.lurchMax), A.lurchHz, A.lurchZ, dt);
    sp(this.bank, clamp(-atan2(this.accS, 9.8) * A.accLean, -A.leanMax, A.leanMax), A.leanHz, A.leanZ, dt);

    // ── 숨·무게 옮기기(가만히 있을 때)
    const idle = w < 0.05 && !busy;
    const per = A.breatheSec * tr.breath / max(0.4, 1 + mood.breath);
    this.breathe = sin(t * PI * 2 / per + tr.phase) * (1 - w);
    if (idle) { this.weightIn -= dt; if (this.weightIn <= 0) { this.weightSide = -this.weightSide; this.weightIn = rnd(A.weightMin, A.weightMax); } }
    sp(this.weight, idle ? this.weightSide : 0, 0.7, 1, dt);
    sp(this.squash, A.breathe * this.breathe + mood.crouch, A.squashHz * 2.4, A.squashZ, dt);
    sp(this.wobX, this.lean.x + this.lurch.x, A.wobHz * 2.5, A.wobZ, dt);
    const waddle = s * A.waddle * w * (1 - run * 0.4);
    sp(this.wobZ, this.bank.x + waddle, A.wobHz * 2.5, A.wobZ, dt);
    const y = abs(s) * (A.bob + run * A.bobRun) * w + extraY;
    this.vy = (y - this.prevY) / max(dt, 1e-3); this.prevY = y; this.y = y;
    sp(this.flop, -0.3 * run - 0.05 * w + this.vy * -0.08, 1.6, 0.3, dt);

    // ── 작은 짓: 가만히 있을 때 5~15초마다 무작위(성격 따라), 기지개는 30~60초에 한 번
    if (this.fidget) {
      this.fidT += dt / this.fidSec;
      if (this.fidT >= 1 || !idle) { this.fidget = null; this.fidT = 0; }
    } else if (idle) {
      this.fidIn -= dt; this.stretchIn -= dt;
      if (this.stretchIn <= 0) { this.begin('stretch', A.stretchSec); this.stretchIn = rnd(A.stretchMin, A.stretchMax); this.fidIn = max(this.fidIn, 3); }
      else if (this.fidIn <= 0) {
        const r = Math.random();
        this.begin(r < 0.3 ? 'earFlick' : r < 0.58 ? 'tailFlick' : r < 0.8 ? 'tap' : 'look', r < 0.3 ? 0.55 : r < 0.58 ? 0.7 : r < 0.8 ? 0.9 : 1.6);
        this.fidIn = rnd(A.fidgetMin, A.fidgetMax) * tr.fidget;
      }
    }
    return idle;
  }
  private begin(f: Fidget, sec: number) { this.fidget = f; this.fidT = 0; this.fidSec = sec / this.tr.speed; this.fidSide = Math.random() < 0.5 ? 1 : -1; }
  /** 몸 좌우 기울기 합(뒤뚱 + 무게) */
  roll() { return this.wobZ.x + this.weight.x * A.weightRoll; }
}
