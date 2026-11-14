// 방(room.ts)이 쓰는 작은 변환 함수들(500줄 제한 때문에 분리)
import { RULES } from '../../shared/rules';
import type { FurView, MinerInfo, Wallet } from '../../shared/protocol';
import type { PlayerSave } from './db';

type Pose = Omit<MinerInfo, 'outfit' | 'color'> & { outfit?: MinerInfo['outfit'] };
/** 폰에 보내는 광부 한 명 정보(사람·AI 같이). 안전모 색은 팀 색 번호(본인이 고른 색은 D1 에만 남김) */
export function info(a: Pose): MinerInfo {
  return { n: a.n, nick: a.nick, team: a.team, color: RULES.duel.hatIndex[a.team], zone: a.zone, outfit: a.outfit ?? 'miner', x: a.x, z: a.z, yaw: a.yaw, a: a.a };
}

export function furView(f: { id: number; x: number; z: number }): FurView {
  return { id: f.id, x: f.x, z: f.z };
}

/** D1 에 저장할 모습 */
export function toSave(a: PlayerSave): PlayerSave {
  const w: Wallet = { ...a.w };
  return { id: a.id, nick: a.nick, color: a.color, w, day: a.day, fed: a.fed, total: a.total };
}
