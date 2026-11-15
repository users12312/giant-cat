// 낚시 서버 처리(roomPlay.ts 가 부름): 던지기 검사 · 무는 순간 'bite' · 당기기 판정 · 늦으면 'late' · 1.5m 넘게 움직이면 조용히 취소.
// 무는 시각·종류는 던질 때 서버가 뽑아 여기만 갖고 있다가 그 시각에 타이머로 'bite' 한 번(미리 알려 주지 않아 자동 당기기를 줄임).
// 타이머가 걸려 있는 동안은 방이 잠들지 않는다(몇 초뿐). 계산은 shared/fish.ts, 숫자는 rules.fish.
import { RULES } from '../../shared/rules';
import { fishSpot } from '../../shared/mapPoints';
import { fishMovedAway, fishValue, lateAfterMs, reelJudge, rollFish, type FishKind } from '../../shared/fish';
import type { NoReason, OutfitId, ServerMsg } from '../../shared/protocol';
import type { Att } from './roomAtt';

const F = RULES.fish;

/** 낚시 한 번(Att.fish). id = 던진 시각(타이머가 같은 낚시인지 확인), (x, z) = 던진 자리, bite = 무는 시각(서버 ms) */
export interface FishCast { id: number; x: number; z: number; bite: number; k: FishKind }

/** 방이 빌려 주는 것 */
export interface FishHost {
  att(ws: WebSocket): Att | undefined;
  send(ws: WebSocket, m: ServerMsg): void;
  sendWallet(ws: WebSocket, a: Att): void;
  keep(ws: WebSocket, a: Att): void;
  mark(ws: WebSocket): void; // 위치·동작 중계(낚시 모습 a = 5 를 남에게)
  setOutfit(a: Att, o: OutfitId): void;
}

export class RoomFish {
  private timers = new Map<WebSocket, ReturnType<typeof setTimeout>>();
  constructor(private h: FishHost) {}

  /** 던지기. 안 되면 이유 */
  cast(ws: WebSocket, a: Att, now: number): NoReason | null {
    if (a.fish) return 'wait'; // 이미 낚시 중
    if (now - (a.fishAt ?? 0) < F.castGapSec * 1000 * RULES.net.cooldownSlack) return 'wait';
    if (fishSpot(a.x, a.z, RULES.net.reachSlack) < 0) return 'far';
    const r = rollFish(Math.random);
    const c: FishCast = { id: now, x: a.x, z: a.z, bite: now + r.waitMs, k: r.k };
    a.fish = c; a.a = 5;
    if (a.outfit !== 'miner') this.h.setOutfit(a, 'miner'); // 정장으로는 낚시 못 함
    this.h.mark(ws);
    this.arm(ws, c, r.waitMs, () => { // 무는 순간
      this.h.send(ws, { t: 'bite' });
      this.arm(ws, c, lateAfterMs(true) + 60, (b) => this.end(ws, b, { t: 'fish', miss: 'late' })); // 끝내 안 당김
    });
    return null;
  }

  /** 당기기(서버 시각으로 판정). 낚시 중이 아니면 조용히 무시(이미 'late' 를 보냈을 수 있음) */
  reel(ws: WebSocket, a: Att, now: number): void {
    const c = a.fish;
    if (!c) return;
    const r = reelJudge(now, c.bite, true);
    if (r !== 'ok') { this.end(ws, a, { t: 'fish', miss: r }); return; }
    const got = fishValue(c.k); // 곡괭이·신바람·광맥·연속·대박 배수 없음
    a.w.ore = Math.min(RULES.town.walletMax.ore, a.w.ore + got);
    a.dirty = true;
    this.end(ws, a, { t: 'fish', k: c.k, got });
    this.h.sendWallet(ws, a);
  }

  /** 움직임을 인정한 뒤: 던진 자리에서 cancelM 넘게 가면 조용히 그만 */
  moved(ws: WebSocket, a: Att, now: number): void {
    const c = a.fish;
    if (!c || !fishMovedAway(c.x, c.z, a.x, a.z)) return;
    a.fish = null; a.fishAt = now;
    this.clear(ws);
  }

  private end(ws: WebSocket, a: Att, m: ServerMsg) {
    a.fish = null; a.fishAt = Date.now();
    if (a.a === 5) a.a = 0;
    this.clear(ws);
    this.h.send(ws, m);
    this.h.mark(ws);
    this.h.keep(ws, a);
  }

  /** c 낚시가 아직 그대로면 ms 뒤 fn */
  private arm(ws: WebSocket, c: FishCast, ms: number, fn: (a: Att) => void) {
    this.clear(ws);
    this.timers.set(ws, setTimeout(() => {
      this.timers.delete(ws);
      const a = this.h.att(ws);
      if (a && a.fish && a.fish.id === c.id) fn(a);
    }, Math.max(0, ms)));
  }

  private clear(ws: WebSocket) {
    const t = this.timers.get(ws);
    if (t !== undefined) { clearTimeout(t); this.timers.delete(ws); }
  }
}
