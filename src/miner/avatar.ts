// 게임 캐릭터 고르는 곳(한 곳): 기본은 광부 고양이(cat2.ts), ?miner=blob 이면 예전 말랑이(blob.ts), ?miner=old 면 예전 사람 광부(miner.ts).
// 옛 광부 코드(몸 도형·먼 거리 모양)는 ?miner=old 일 때만 따로 내려받는다(동적 import). 게임 시작 전에 loadAvatar() 를 한 번 기다린다(광부 고양이 모델 받기).
// 키·손 높이처럼 캐릭터 모양을 전제로 한 값도 여기서 준다(이름표·말풍선·카메라·츄르 던지는 손).
import type { Miner } from './miner';
import type { LodLook } from './lod';
import { createBlob, U } from './blob';
import { blobLodLook } from './blobLod';
import { loadCat2 } from './cat2Load';
import { createCat2Miner } from './cat2';
import { cat2LodLook } from './cat2Lod';

const PICK = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('miner') : null;
export const OLD_MINER = PICK === 'old';
const BLOB = PICK === 'blob';

let oldMake: ((team: number) => Miner) | null = null;
let oldLook: (() => LodLook) | null = null;

/** 게임 시작 전에 한 번: 광부 고양이 모델(약 90KB)을 받거나, ?miner=old 면 옛 광부 코드를 받아 둔다 */
export async function loadAvatar() {
  if (OLD_MINER) {
    if (oldMake) return;
    const [m, l] = await Promise.all([import('./miner'), import('./parts/lodOld')]);
    oldMake = m.createMiner; oldLook = l.oldLodLook;
  } else if (!BLOB) await loadCat2();
}

/** 캐릭터 하나. team = 팀 색(16진, rules.duel.teamHat): 광부 고양이는 주황 털이 회색으로(파랑 팀), 말랑이는 등 털 얼룩, 옛 광부는 안전모 */
export function createAvatar(team: number): Miner {
  return oldMake ? oldMake(team) : BLOB ? createBlob(team) : createCat2Miner(team);
}

/** 먼 거리 모양(lod.ts createMinerLod 에 넘김) */
export function avatarLodLook(): LodLook {
  return oldLook ? oldLook() : BLOB ? blobLodLook() : cat2LodLook();
}

/** 게임 키(m, 발바닥 → 머리 위 끝). 옛 광부 1.4m · 광부 고양이·말랑이 몸 + 귀 ≈ U × 1.06. 말풍선·옷 연기·카메라·냥님 눈길이 이 높이를 쓴다 */
export function avatarHeight(minerScale: number) {
  return OLD_MINER ? 0.35 * minerScale : U * 1.06 * minerScale;
}
/** 츄르가 손을 떠나는 높이(m). 옛 광부는 머리 위로 던지는 높이, 말랑이는 던지기 동작에서 손이 앞으로 나오는 자리, 광부 고양이는 짧은 팔 손 높이 */
export function avatarHandY(minerScale: number) {
  return OLD_MINER ? 0.35 * minerScale : U * (BLOB ? 0.66 : 0.33) * minerScale;
}
