// 위치 중계 만들기(room.ts 500줄 제한 때문에 분리): 바뀐 사람만 모아서, 같은 팀·같은 구역 사람에게만 보낼 글자를 만든다.
import type { PosRow, ServerMsg, ZoneId } from '../../shared/protocol';
import type { Att } from './roomAtt';
import { q10, yaw8 } from './roomCheck';
import type { TeamState } from './roomTeam';

export type PosTexts = { village: string | null; mine: string | null }[];

/** 이번에 보낼 위치 글자(팀 번호 → 구역별). 보낼 게 없으면 null */
export function posTexts(players: Map<WebSocket, Att>, dirty: Set<WebSocket>, teams: TeamState[]): PosTexts | null {
  const rows: Record<ZoneId, PosRow[]>[] = [{ village: [], mine: [] }, { village: [], mine: [] }];
  let any = false;
  for (const ws of dirty) {
    const a = players.get(ws);
    if (a) { rows[a.team][a.zone].push([a.n, q10(a.x), q10(a.z), yaw8(a.yaw), a.a]); any = true; }
  }
  for (const t of teams) for (const r of t.bots.takeRows()) { rows[t.id][r.zone].push(r.row); any = true; }
  if (!any) return null;
  const txt = (p: PosRow[]) => (p.length ? JSON.stringify({ t: 'pos', p } satisfies ServerMsg) : null);
  return rows.map((r) => ({ village: txt(r.village), mine: txt(r.mine) }));
}

/** 구역을 막 넘은 본인에게 줄, 같은 팀·같은 새 구역 사람들의 지금 위치 */
export function zoneRows(players: Map<WebSocket, Att>, me: WebSocket, a: Att): PosRow[] {
  const rows: PosRow[] = [];
  for (const [other, o] of players) {
    if (other !== me && o.team === a.team && o.zone === a.zone) rows.push([o.n, q10(o.x), q10(o.z), yaw8(o.yaw), o.a]);
  }
  return rows;
}
