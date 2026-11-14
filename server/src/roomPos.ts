// 위치 중계(room.ts 에서 분리): 바뀐 사람만 모아서, 초당 posHz 번, 같은 구역(마을/광산) 사람에게 보낸다.
// 한 맵 대결(프로토콜 9): 두 팀이 같은 마을·광산에 있으므로 팀 구분 없이 구역별로만 나눈다(사람 + 두 팀 AI).
import { RULES } from '../../shared/rules';
import type { PosRow, ServerMsg, ZoneId } from '../../shared/protocol';
import type { Att } from './roomAtt';
import { q10, yaw8 } from './roomCheck';
import type { TeamState } from './roomTeam';

const row = (a: Att): PosRow => [a.n, q10(a.x), q10(a.z), yaw8(a.yaw), a.a];

export class PosRelay {
  private dirty = new Set<WebSocket>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private players: Map<WebSocket, Att>,
    private teams: TeamState[],
    private sendText: (ws: WebSocket, s: string) => void,
  ) {}

  /** 이 사람 위치가 바뀜 → 다음 묶음에 넣는다 */
  mark(ws: WebSocket) { this.dirty.add(ws); this.schedule(); }

  /** 나간 사람은 묶음에서 뺀다 */
  forget(ws: WebSocket) { this.dirty.delete(ws); }

  /** 다음 묶음 보내기를 예약(이미 예약돼 있으면 그대로). AI 가 움직였을 때도 부른다 */
  schedule() {
    if (!this.timer) this.timer = setTimeout(() => this.flush(), 1000 / RULES.net.posHz);
  }

  private flush() {
    this.timer = null;
    const rows: Record<ZoneId, PosRow[]> = { village: [], mine: [] };
    let any = false;
    for (const ws of this.dirty) {
      const a = this.players.get(ws);
      if (a) { rows[a.zone].push(row(a)); any = true; }
    }
    this.dirty.clear();
    for (const t of this.teams) for (const r of t.bots.takeRows()) { rows[r.zone].push(r.row); any = true; }
    if (!any) return;
    const txt = (p: PosRow[]) => (p.length ? JSON.stringify({ t: 'pos', p } satisfies ServerMsg) : null);
    const text: Record<ZoneId, string | null> = { village: txt(rows.village), mine: txt(rows.mine) };
    for (const [ws, a] of this.players) {
      const s = text[a.zone];
      if (s) this.sendText(ws, s);
    }
  }
}

/** 구역을 막 넘은 본인에게 줄, 같은 새 구역 사람들(두 팀 모두 + 두 팀 AI)의 지금 위치 */
export function zoneRows(players: Map<WebSocket, Att>, me: WebSocket, a: Att, teams: readonly TeamState[] = []): PosRow[] {
  const rows: PosRow[] = [];
  for (const [other, o] of players) if (other !== me && o.zone === a.zone) rows.push(row(o));
  for (const t of teams) rows.push(...t.bots.rowsIn(a.zone));
  return rows;
}
