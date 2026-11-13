// 반짝 광맥(방마다 하나, 두 팀 같은 번호): 판 시계(RoundCtl)만 보고 시간표를 셈(shared/vein.ts), 어느 광석인지만 여기서 고른다.
// 메시지는 광맥이 시작할 때 방 전체에 'vein' 한 번. 끝은 end 시각으로 폰이 센다. 판 중간에 온 사람은 welcome.vein 으로 받는다.
// 시작 시각에 맞춰 setTimeout 하나만 걸어 둔다(판 중에는 AI 시계도 돌아 방이 깨어 있음). 판이 아니면 타이머를 지우고 처음으로.
import { veinNextAt, veinSlot, pickVeinOre } from '../../shared/vein';
import type { ServerMsg, VeinView } from '../../shared/protocol';
import type { RoundCtl } from './roomRound';

export class RoomVein {
  private k = -1; // 이번 판에서 이미 고른 마지막 광맥 칸(-1 = 아직)
  private i = -1; // 지금(또는 마지막) 광맥 광석 번호
  private end = 0; // 지금 광맥 끝 시각(ms)
  private timer: ReturnType<typeof setTimeout> | null = null;
  private armedAt = 0; // 타이머가 깨울 시각

  constructor(private ctl: RoundCtl, private send: (m: ServerMsg) => void) {
    ctl.onChange = () => this.sync(Date.now());
  }

  /** 판 시계에 맞춘다: 새 광맥 칸이 시작됐으면 광석을 고르고 알림. 판이 아니면 끄고 처음으로 */
  sync(now: number) {
    const c = this.ctl;
    if (!c.playing || !c.startedAt) { this.stop(); this.k = -1; this.i = -1; this.end = 0; return; }
    const s = veinSlot(c.startedAt, now, c.scale);
    if (s && s.k > this.k) {
      this.k = s.k;
      // 늦게 깨어나 이미 지난 칸, 판 끝 시각에(이후에) 시작하는 칸은 건너뜀 — 마지막 칸은 판 끝(480초)과 같은 시각에 시작해서,
      // 판 끝 알람보다 AI 틱이 먼저 오면 판이 끝나는 순간 '유령 광맥'이 알려지던 것. 끝도 판 끝을 넘지 않게
      if (now < s.end && c.endsAt - s.from > 1) { // 1ms = 소수 오차 여유
        this.i = pickVeinOre(this.i, Math.random); // 직전과 다른 것
        this.end = Math.min(s.end, c.endsAt);
        this.send({ t: 'vein', i: this.i, end: this.end });
      }
    }
    this.arm(now, veinNextAt(c.startedAt, this.k, c.scale));
  }

  /** i 번 광석이 지금 반짝 광맥인가 */
  on(i: number, now: number): boolean {
    this.sync(now);
    return i === this.i && now < this.end;
  }

  /** 지금 광맥 번호(-1 = 없음). AI 가 매 틱 묻는다 */
  current(now: number): number {
    this.sync(now);
    return now < this.end ? this.i : -1;
  }

  /** welcome 에 싣는 값 */
  view(now: number): VeinView | null {
    const i = this.current(now);
    return i >= 0 ? { i, end: this.end } : null;
  }

  /** 다음 광맥 시작에 맞춰 깨운다(판이 그 전에 끝나면 안 걸음). 같은 시각이면 다시 걸지 않음 */
  private arm(now: number, at: number) {
    if (at >= this.ctl.endsAt) { this.stop(); return; }
    if (this.timer && this.armedAt === at) return;
    this.stop();
    this.armedAt = at;
    this.timer = setTimeout(() => { this.timer = null; this.sync(Date.now()); }, Math.max(0, at - now) + 20);
  }

  private stop() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.armedAt = 0;
  }
}
