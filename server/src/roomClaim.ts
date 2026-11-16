// 공용 광석 치기·깨짐 정산(사람 roomActs.mineHit · AI roomBots · 가상 시합 tools/*-sim.ts 가 같이 씀). 계산 규칙은 shared/oreClaim.ts.
// 치기: 깎은 양을 팀·사람별로 센다. 깨짐: 더 많이 깎은 팀의 가장 많이 깎은 사람이 받는다(연속 채굴·대박 배수 포함). 메시지 보내기는 방(roomPlay)이 한다.
import { RULES, pickaxeSpec } from '../../shared/rules';
import { MAP_POINTS } from '../../shared/mapPoints';
import { claimMul, claimPick, clearTally, jackpotRoll, streakClaim, tallyHit, type OreTally, type Streak } from '../../shared/oreClaim';
import { feverOn, type FeverState } from '../../shared/fever';
import { oreGain, oreRespawnSec } from '../../shared/vein';
import type { TeamId } from '../../shared/round';

/** 방의 광석 하나(두 팀 공용). back = 다시 생기는 시각(0 = 있음) · tl = 깎인 기록 */
export interface ClaimOre { hp: number; back: number; tl: OreTally }

/** 광석을 받을 수 있는 사람(방의 사람 Att · AI Bot 둘 다 이 모양) */
export interface Claimant { n: number; team: TeamId; w: { ore: number; pick: number }; fv: FeverState; st: Streak; dirty?: boolean }

/** 깨짐 결과: who = 받은 사람 · team = 이긴 팀 · got = 받은 값 · k = 연속 수 · jp = 대박 */
export interface Claim { who: Claimant; team: TeamId; got: number; k: number; jp: boolean }

/** 다시 생긴 광석: 체력을 채우고 깎인 기록을 비운다 */
export function reviveOre(ore: ClaimOre, i: number): void {
  ore.back = 0; ore.hp = RULES.town.ore.hp[MAP_POINTS.ores[i]];
  clearTally(ore.tl);
}

/** n 번이 방을 나감: 모든 광석에서 그 사람이 깎은 몫을 지운다(같은 번호를 새로 받은 사람이 이어받지 못하게) */
export function forgetCuts(ores: ClaimOre[], n: number): void {
  for (const o of ores) {
    const t = o.tl, i = t.cuts.findIndex((c) => c.n === n);
    if (i < 0) continue;
    const c = t.cuts[i];
    t.team[c.team] = Math.max(0, t.team[c.team] - c.cut);
    t.cuts.splice(i, 1);
    if (t.last === n) t.last = -1;
  }
}

/** n 번(팀 team)이 power 만큼 침. 깎은 양은 남은 체력까지만 센다. 깨졌으면 true */
export function cutOre(ore: ClaimOre, n: number, team: TeamId, power: number): boolean {
  const cut = Math.min(power, Math.max(0, ore.hp));
  tallyHit(ore.tl, n, team, cut);
  ore.hp -= power;
  return ore.hp <= 0;
}

/**
 * i 번 광석이 막 깨짐: 받을 사람을 골라 값을 지갑에 넣고 광석을 깨진 상태로 바꾼다. find(n) = 방에 있는 사람/AI(없으면 null).
 * vein = 지금 반짝 광맥인가. 받을 사람이 없으면 null(광석은 그래도 깨짐)
 */
export function settleOre(ore: ClaimOre, i: number, now: number, vein: boolean, find: (n: number) => Claimant | null, rnd: () => number = Math.random): Claim | null {
  const pick = claimPick(ore.tl, (n) => find(n) !== null);
  clearTally(ore.tl);
  ore.hp = 0; ore.back = now + oreRespawnSec(vein) * 1000;
  const who = pick ? find(pick.n) : null;
  if (!pick || !who) return null;
  const k = streakClaim(who.st, now), jp = jackpotRoll(rnd);
  const got = oreGain(MAP_POINTS.ores[i], pickaxeSpec(who.w.pick).power, vein, feverOn(who.fv, now), claimMul(k, jp));
  who.w.ore = Math.min(RULES.town.walletMax.ore, who.w.ore + got);
  who.dirty = true;
  return { who, team: pick.team, got, k, jp };
}
