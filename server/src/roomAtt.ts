// 방(room.ts)이 소켓마다 붙여 두는 광부 정보와 그걸 만드는 도구(500줄 제한 때문에 분리).
import { RULES } from '../../shared/rules';
import { TEAM_POINTS } from '../../shared/mapPoints';
import type { TeamId } from '../../shared/round';
import type { Anim, Nick, OutfitId, Wallet, ZoneId } from '../../shared/protocol';
import { toSave } from './roomMap';
import { savePlayers, type PlayerSave } from './db';
import { MOVE_BANK_MAX, type Bucket } from './roomCheck';
import type { FeederRow, RoomReport } from './cat';
import { newFever, type FeverState } from '../../shared/fever';
import { newStreak, type Streak } from '../../shared/oreClaim';
import type { FishCast } from './roomFish';

const N = RULES.net;
export const STARTER = (): Wallet => ({ ore: 0, churu: 0, fur: 0, pick: 1 });

/** 소켓마다 붙여 두는 광부 정보. 잠들어도 남는다(2KB 이하로 작게) */
export interface Att extends PlayerSave, Bucket {
  n: number; // 방 안 번호
  team: TeamId;
  readyAt?: number; // 마지막으로 준비를 바꾼 시각
  ready: boolean; // 준비한 사람만 판에 참여(캐기·사기·조공). 한 번 준비하면 다음 판도 자동, 쉬기로 해제
  x: number; z: number; yaw: number; a: Anim;
  zone: ZoneId;
  outfit: OutfitId;
  mt: number; // 이동 저축을 마지막으로 채운 시각(roomCheck.moveOk)
  mb?: number; // 이동 저축(초). 옛 attachment 에는 없음 → 가득으로 봄
  actAt?: number; // 마지막으로 받아들인(모양이 맞는) 메시지 시각 — 자리 비움은 이것으로 판단(틀린 메시지로는 못 늦춤). 옛 attachment 에는 없음 → tokAt
  soft?: boolean; // 닉네임·색만 바뀜(또는 처음 온 사람): 나갈 때 바로 저장하지 않고, 오래 있으면 정기 저장 때 같이
  hitAt: number; tribAt: number; emoteAt: number;
  furMin: number; furCnt: number; // 털 줍기 1분 창(시작 시각, 개수)
  rfed: number; // 이번 판에 바친 츄르(MVP·팀 섞기용. 저장 안 함)
  fv: FeverState; // 신바람 게이지(shared/fever.ts. 판마다 처음부터, 저장 안 함)
  st?: Streak; // 연속 채굴(shared/oreClaim.ts. 판마다 처음부터, 저장 안 함. 옛 attachment 에는 없을 수 있어 방이 채움)
  fish?: FishCast | null; // 낚시 중(던진 자리·무는 시각·종류는 서버만 앎, roomFish.ts). 없으면 낚시 안 함
  fishAt?: number; // 마지막 낚시가 끝난 시각(다시 던지기 쉬는 시간)
  saveAt: number; dirty: boolean; // D1 저장이 필요한가
  fedDirty: boolean; // 고양이 서버에 아직 안 알린 조공이 있나
}

/**
 * 새로 들어온(또는 이어받은) 사람. 지갑은 판마다 처음부터라 이어받아도 같은 지갑(carry)만 쓴다.
 * color = 그 사람이 고른 색(D1 에 저장만). 화면에 보내는 안전모 색은 팀 색(roomMap.info)
 */
export function makeAtt(o: { pid: string; team: TeamId; n: number; nick: Nick; color: number; day: string; saved: PlayerSave | null; carry: Att | null; now: number }): Att {
  const { pid, team, n, nick, color, day, saved, carry, now } = o, sp = TEAM_POINTS[team].spawn;
  const base: PlayerSave = saved ?? { id: pid, nick, color, w: STARTER(), day, fed: 0, total: 0 };
  return {
    id: pid, nick, color, w: carry ? { ...carry.w } : STARTER(),
    day, fed: base.day === day ? base.fed : 0, total: base.total,
    tok: N.msgBurst, tokAt: now, strikes: 0,
    n, team, ready: carry?.ready ?? false, rfed: carry?.rfed ?? 0, fv: carry?.fv ? { ...carry.fv } : newFever(), st: carry?.st ? { ...carry.st } : newStreak(),
    x: carry ? carry.x : sp.x, z: carry ? carry.z : sp.z, yaw: 0, a: 0,
    zone: carry ? carry.zone : 'village', outfit: carry?.outfit ?? 'miner', mt: now, mb: MOVE_BANK_MAX, actAt: now,
    hitAt: 0, tribAt: 0, emoteAt: 0, furMin: now, furCnt: 0,
    saveAt: carry?.saveAt ?? now,
    dirty: carry?.dirty ?? false, // 지갑·조공이 바뀌어야 저장(닉네임·색만 바뀐 것은 soft)
    soft: (carry?.soft ?? false) || !saved || nick[0] !== base.nick[0] || nick[1] !== base.nick[1] || color !== base.color,
    fedDirty: false,
  };
}

/** 저장할 때가 된 사람(all 이면 바뀐 사람 전부)과 이미 나간 사람 것을 D1 에 한 번에 저장. 못 쓴 나간 사람 것을 돌려준다 */
export async function saveRows(db: D1Database, players: Iterable<Att>, gone: PlayerSave[], now: number, all: boolean): Promise<PlayerSave[]> {
  const list: Att[] = [];
  for (const a of players) if ((a.dirty || a.soft) && (all || now - a.saveAt > N.saveSec * 1000)) list.push(a);
  const rows = [...list.map(toSave), ...gone];
  if (rows.length === 0) return [];
  try {
    await savePlayers(db, rows);
    for (const a of list) { a.dirty = false; a.soft = false; a.saveAt = now; }
    return [];
  } catch (e) {
    console.error('지갑 저장 실패, 다음에 다시', e); // 남은 사람은 dirty 그대로, 나간 사람 것은 돌려줘서 다시
    return gone;
  }
}

/** 고양이 서버에 보낼 방 보고를 만든다(조공한 사람 목록 포함). marked = 이번에 알린 사람(보고가 실패하면 되돌려야 함) */
export function makeReport(players: Iterable<Att>, left: FeederRow[], o: { room: string; now: number; day: string; count: number; churu: number; bestSize: number }): { report: RoomReport; marked: Att[] } {
  const feeders: FeederRow[] = [...left], marked: Att[] = [], ids: string[] = [];
  for (const a of players) {
    ids.push(a.id);
    if (a.fedDirty) { feeders.push([a.id, a.nick[0], a.nick[1], a.fed]); a.fedDirty = false; marked.push(a); }
  }
  return { report: { room: o.room, seq: o.now, day: o.day, count: o.count, churu: o.churu, feeders, bestSize: o.bestSize, ids }, marked };
}

/** 방 안에서 안 쓰는 가장 작은 번호 */
export function freeNumber(players: Iterable<Att>): number {
  const used = new Set([...players].map((a) => a.n));
  for (let n = 1; n < 1000; n++) if (!used.has(n)) return n;
  return 1000 + Math.floor(Math.random() * 1000);
}

/** 새 판 시작: 지갑·옷·자리를 처음으로(위치는 자기 팀 시작 지점 근처) */
export function resetForRound(a: Att, now: number): void {
  a.w = STARTER(); a.rfed = 0; a.hitAt = 0; a.tribAt = 0; a.furCnt = 0; a.fv = newFever(); a.st = newStreak(); a.fish = null; a.fishAt = 0;
  toSpawn(a, now);
}

/** 자기 팀(a.team) 시작 지점 근처로 옮긴다(새 판·팀 바꾸기) */
export function toSpawn(a: Att, now: number): void {
  const sp = TEAM_POINTS[a.team].spawn;
  a.x = sp.x + (Math.random() - 0.5) * 6; a.z = sp.z + (Math.random() - 0.5) * 3; a.zone = 'village'; a.mt = now; a.mb = MOVE_BANK_MAX;
}

/** 나간 사람 저장 줄을 모음에 넣는다(같은 사람은 마지막 것 하나로 합침) */
export function queueSave(list: PlayerSave[], row: PlayerSave): void {
  const i = list.findIndex((r) => r.id === row.id);
  if (i >= 0) list.splice(i, 1);
  list.push(row);
}
