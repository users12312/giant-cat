// 새 광부 고양이(cat2) 눈·시선. 숫자는 rules.cat2Anim(근거 docs/기록/조사-움직임-1117.md 4장).
// 눈: 깜빡임(2~6초, 감기 80ms·뜨기 140ms), 가끔 두 번, 시선을 크게 옮길 때 20% 깜빡, 아주 작은 떨림(점 눈이라 눈 전체를 0.5~2% 흔듦).
// 시선: 눈이 먼저 목표로 → 20도 넘으면 고개가 늦게 따라감(최대 50도) → 그 넘으면 몸을 비틂. 목표가 없으면 가끔 두리번(성격 따라 간격),
//  움직일 때는 도는 쪽을 미리 봄.
import { RULES } from '../../shared/rules';
import { spring, sp, clamp, rnd, type Spring } from './cat2Pose';
import type { Traits } from './cat2Mood';

const A = RULES.cat2Anim;

export class Face {
  // 깜빡임
  private blinkIn = rnd(0.5, 3);
  private blinkT = -1; // <0 = 안 깜빡임, 0~1 진행
  private dbl = false;
  blink = 0;
  // 작은 떨림
  private jitIn = 0; private jx = 0; private jy = 0;
  // 시선(몸 기준 각도): 목표·눈·고개·몸
  gazeYaw = 0; gazePitch = 0;
  private eyeY: Spring = spring(); private eyeP: Spring = spring();
  head: Spring = spring(); headP: Spring = spring(); body: Spring = spring();
  private headGoal = 0;
  private idleIn = rnd(1, 4); private idleYaw = 0; private idlePitch = 0;
  /** 눈동자 옮김(눈 반지름 비율): x 오른쪽(+모델 x), y 위 */
  eyeX = 0; eyeYv = 0;
  constructor(private tr: Traits) {}

  /** 눈 깜빡 한 번(시선 옮김·놀람 끝 등) */
  blinkNow() { if (this.blinkT < 0) this.blinkT = 0; }

  /**
   * target: 몸 기준 [yaw, pitch](라디안) 또는 null(스스로 두리번), idle = 가만히, turn = 도는 빠르기(라디안/초),
   * noBlink = 깜빡임 멈춤(놀람), headAdd = 동작이 더하는 고개 각도
   */
  update(dt: number, target: [number, number] | null, idle: boolean, turn: number, noBlink: boolean) {
    // ── 시선 목표
    let gy: number, gp: number;
    if (target) { gy = target[0]; gp = target[1]; }
    else {
      this.idleIn -= dt;
      if (this.idleIn <= 0) {
        const far = Math.random() < 0.35;
        this.idleYaw = idle && !far ? rnd(-1.25, 1.25) : rnd(-0.25, 0.25);
        this.idlePitch = rnd(-0.12, 0.18);
        this.idleIn = rnd(A.lookSec[0], A.lookSec[1]) * this.tr.look * (idle ? 1 : 0.6);
      }
      gy = idle ? this.idleYaw : clamp(turn * 0.28, -0.7, 0.7) + this.idleYaw * 0.3;
      gp = this.idlePitch * (idle ? 1 : 0.4);
    }
    gy = clamp(gy, -2.6, 2.6);
    if (Math.abs(gy - this.gazeYaw) > 0.5 && Math.random() < A.gazeBlink) this.blinkNow(); // 큰 시선 이동 → 가끔 깜빡
    this.gazeYaw = gy; this.gazePitch = gp;
    // 고개: 눈이 다 못 닿는 만큼(20도 넘으면) 따라감, 50도까지. 그 넘는 건 몸 비틀기
    if (Math.abs(gy - this.headGoal) > A.headStart) this.headGoal = clamp(gy, -A.headMax, A.headMax) * 0.9;
    if (Math.abs(gy) < 0.12) this.headGoal = 0;
    const bodyGoal = clamp(gy - this.headGoal, -A.bodyMax, A.bodyMax) * (Math.abs(gy) > A.headMax ? 1 : 0);
    sp(this.head, this.headGoal, A.headHz * this.tr.speed, 1, dt);
    sp(this.headP, clamp(gp * 0.6, -0.3, 0.3), A.headHz, 1, dt);
    sp(this.body, bodyGoal, A.bodyHz, 1, dt);
    // 눈: 고개·몸이 못 채운 나머지(빠르게)
    sp(this.eyeY, clamp(gy - this.head.x - this.body.x, -0.6, 0.6), 12, 1, dt);
    sp(this.eyeP, clamp(gp - this.headP.x, -0.4, 0.4), 12, 1, dt);
    // ── 작은 떨림(초당 1~2번 튐)
    this.jitIn -= dt;
    if (this.jitIn <= 0) { this.jitIn = rnd(0.4, 1.0) / A.jitterHz; this.jx = rnd(-1, 1) * A.jitter; this.jy = rnd(-1, 1) * A.jitter; }
    this.eyeX = clamp(this.eyeY.x / 0.6, -1, 1) * A.eyeShift + this.jx;
    this.eyeYv = clamp(this.eyeP.x / 0.4, -1, 1) * A.eyeShift * 0.7 + this.jy;
    // ── 깜빡임: 감기 80ms → 뜨기 140ms, 가끔 두 번
    if (!noBlink) this.blinkIn -= dt;
    if (this.blinkIn <= 0 && this.blinkT < 0) { this.blinkT = 0; this.blinkIn = rnd(A.blinkMin, A.blinkMax) * (0.85 + 0.3 * Math.random()); this.dbl = Math.random() < A.doubleBlink; }
    const tot = A.blinkClose + A.blinkOpen;
    if (this.blinkT >= 0) {
      this.blinkT += dt / tot;
      const s = this.blinkT * tot;
      this.blink = s < A.blinkClose ? s / A.blinkClose : Math.max(0, 1 - (s - A.blinkClose) / A.blinkOpen);
      if (this.blinkT >= 1) { this.blink = 0; this.blinkT = -1; if (this.dbl) { this.dbl = false; this.blinkIn = 0.07; } }
    } else this.blink = 0;
  }
}
