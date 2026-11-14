// 방 서버의 바탕(room.ts 500줄 제한 때문에 분리): 접속 목록 · 소켓에 글자 보내기 · 방 전체/같은 팀에게만 보내기.
// 상속 순서: RoomBase(보내기) → RoomPlay(roomPlay.ts, 행동 처리) → RoomDO(room.ts, 접속·판 시계·저장)
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';
import type { TeamId } from '../../shared/round';
import type { ClientMsg, NoReason, ServerMsg } from '../../shared/protocol';
import type { Att } from './roomAtt';

export abstract class RoomBase extends DurableObject<Env> {
  protected players = new Map<WebSocket, Att>();

  /** 한 팀 사람(준비 여부 상관없이) */
  protected humans(t: TeamId): Att[] {
    const out: Att[] = [];
    for (const a of this.players.values()) if (a.team === t) out.push(a);
    return out;
  }

  /** 소켓 attachment 에 사람 정보를 붙여 둔다(잠들었다 깨도 남음) */
  protected keep(ws: WebSocket, a: Att) {
    this.players.set(ws, a);
    ws.serializeAttachment(a);
  }

  protected no(ws: WebSocket, why: NoReason, what: ClientMsg['t']) { this.send(ws, { t: 'no', why, what }); }
  protected sendWallet(ws: WebSocket, a: Att) { this.send(ws, { t: 'wallet', w: a.w, todayFed: a.fed }); }
  protected send(ws: WebSocket, m: ServerMsg) { this.sendText(ws, JSON.stringify(m)); }
  protected sendText(ws: WebSocket, s: string) { try { ws.send(s); } catch { /* 닫히는 중 */ } }

  /** 방 전체(두 팀 모두)에게 보내기(except 는 빼고). join·leave·zone·outfit·ore·fed·emote·vein·round 는 이쪽 */
  protected bcastAll(m: ServerMsg, except?: WebSocket) {
    const s = JSON.stringify(m);
    for (const ws of this.players.keys()) if (ws !== except) this.sendText(ws, s);
  }

  /** 한 팀에게만 보내기(except 는 빼고). fur·furGone·cat 만 이쪽 */
  protected bcast(team: TeamId, m: ServerMsg, except?: WebSocket) {
    const s = JSON.stringify(m);
    for (const [ws, a] of this.players) if (a.team === team && ws !== except) this.sendText(ws, s);
  }
}
