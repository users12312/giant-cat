// 방 ↔ 고양이 서버(전국에 하나) 다리(room.ts 에서 분리).
// 방은 조공 합계·인원·끝난 판의 가장 큰 냥님을 여기에 쌓아 두고 가끔 한 번에 보낸다. 답으로 날짜·오늘 순위·전국 접속자를 받는다.
// 냥님 성장은 방 안에서 계산하므로(팀 대결) 여기서는 하지 않는다.
import { gameDayKst } from '../../shared/coat';
import type { CatView } from '../../shared/protocol';
import type { Env } from './env';
import { catStub } from './env';
import type { FeederRow } from './cat';
import { makeReport, type Att } from './roomAtt';

const URGENT_GAP_MS = 3000; // 인원이 바뀌었을 때도 이보다 자주는 안 보낸다(여럿이 한꺼번에 들어오면 한 번으로)

export class CatLink {
  base: CatView | null = null; // 고양이 서버가 마지막으로 준 값
  day = gameDayKst(new Date());
  pending = 0; // 아직 안 보낸 사람 조공
  best = 0; // 아직 안 알린, 끝난 판의 가장 큰 냥님
  left: FeederRow[] = []; // 나간 사람 중 아직 안 알린 조공
  urgent = false; // 인원이 바뀌어 곧 알려야 함(방 배정이 최신 인원을 알도록)
  private lastAt = 0;

  /** 지금 보낼 때인가. everyMs = 평소 간격 */
  due(now: number, everyMs: number): boolean {
    return now - this.lastAt >= (this.urgent ? URGENT_GAP_MS : everyMs);
  }

  /** 다음에 보낼 시각(알람 맞추기용) */
  nextAt(now: number, everyMs: number): number {
    return this.urgent ? Math.max(this.lastAt + URGENT_GAP_MS, now + 500) : this.lastAt + everyMs;
  }

  /** 합계를 보내고 최신 값을 받는다. day = 날짜가 바뀌었으면 새 날짜. 실패하면 다음 번에 다시 보낸다 */
  async sync(env: Env, room: string, players: Iterable<Att>, count: number, now: number): Promise<{ ok: boolean; day: string | null }> {
    this.lastAt = now;
    this.urgent = false;
    const sent = this.pending, sentBest = this.best;
    const { report, marked } = makeReport(players, this.left, { room, now, day: this.day, count, churu: sent, bestSize: sentBest });
    this.left = [];
    try {
      const c = (await catStub(env).sync(report)) as CatView;
      this.pending -= sent;
      if (this.best === sentBest) this.best = 0;
      this.base = c;
      if (c.day === this.day) return { ok: true, day: null };
      this.day = c.day; // 새벽 초기화: 어제 조공 목록은 버린다
      this.left = [];
      return { ok: true, day: c.day };
    } catch (e) {
      console.error('고양이 서버 연결 실패', e);
      for (const a of marked) a.fedDirty = true;
      this.left.push(...report.feeders.filter((f) => !marked.some((a) => a.id === f[0])));
      return { ok: false, day: null };
    }
  }
}
