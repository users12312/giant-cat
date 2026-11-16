// 한 팀이 가진 것(냥님 성장·털·AI 무리). 방(room.ts)이 팀마다 하나씩 만든다.
// 한 맵 대결(프로토콜 9): 광석은 팀 것이 아니라 방에 하나(newOres) — 두 팀 AI 무리가 같은 배열을 본다. 털은 자기 팀 단에만, 자기 팀만 줍는다.
// 성장 계산은 shared/growth.ts 를 그대로 쓴다(고양이 서버에 보내지 않고 방 안에서 계산).
import { RULES } from '../../shared/rules';
import { MAP_POINTS } from '../../shared/mapPoints';
import { applyFood, currentSize, feedsToNextStage, massFromSize, newGrowthState, sizeFromMass, stageOfSize, GROWTH, type CatGrowthState } from '../../shared/growth';
import type { CatView, FurView, OreView, ServerMsg } from '../../shared/protocol';
import type { TeamCat, TeamId } from '../../shared/round';
import { BotCrowd, type CrowdApi } from './roomBots';
import { furView } from './roomMap';
import { furSpot } from './roomCheck';
import type { ClaimOre } from './roomClaim';
import { clearTally, newTally } from '../../shared/oreClaim';

const T = RULES.town;

export type Ore = ClaimOre; // { hp, back, tl(깎인 기록) } — server/src/roomClaim.ts
export interface Fur { id: number; x: number; z: number; born: number }

// ───────── 방에 하나뿐인 광석 배열(두 팀 공용)
/** 처음 광석(모두 살아 있음) */
export function newOres(): Ore[] { return MAP_POINTS.ores.map((t) => ({ hp: T.ore.hp[t], back: 0, tl: newTally() })); }

/** 새 판: 광석을 모두 살린다. 이미 접속한 폰에 알릴 'ore' 메시지(반쯤 깎였거나 깨져 있던 것만)를 돌려준다 → 방 전체에 */
export function resetOres(ores: Ore[]): ServerMsg[] {
  const out: ServerMsg[] = [];
  ores.forEach((o, i) => {
    const full = T.ore.hp[MAP_POINTS.ores[i]];
    if (o.hp !== full || o.back !== 0) out.push({ t: 'ore', i, hp: full, back: 0 });
    o.hp = full; o.back = 0; clearTally(o.tl);
  });
  return out;
}

/** 저장본(roomRound RoundSnap.ores)의 [체력, 다시 생기는 시각]을 되살린다. 개수가 다르면(광산이 바뀜) 그대로 둔다. 깎은 기록은 저장 안 함(비어서 시작) */
export function loadOres(ores: Ore[], snap: [number, number][] | undefined): void {
  if (!Array.isArray(snap) || snap.length !== ores.length) return;
  snap.forEach(([hp, back], i) => {
    const full = T.ore.hp[MAP_POINTS.ores[i]];
    ores[i].hp = Number.isFinite(hp) ? Math.min(full, hp) : full;
    ores[i].back = Number.isFinite(back) ? back : 0;
    clearTally(ores[i].tl);
  });
}

/** welcome 에 싣는 광석 상태 */
export function oreViews(ores: Ore[], now: number): OreView[] {
  return ores.map((o, i) => ({
    i,
    hp: o.back !== 0 && o.back <= now ? T.ore.hp[MAP_POINTS.ores[i]] : o.hp,
    back: o.back > now ? o.back : 0,
  }));
}

export class TeamState {
  growth: CatGrowthState = newGrowthState();
  furs = new Map<number, Fur>();
  furSeq: number; // 털 번호: 팀 1 은 100만부터(두 팀 털 번호가 안 겹치게)
  bots: BotCrowd;

  /** api = 방이 AI 무리에게 빌려 주는 것(광석·팀 번호는 여기서 넣음). ores = 방의 공용 광석 배열 */
  constructor(readonly id: TeamId, api: Omit<CrowdApi, 'ores' | 'team'>, ores: Ore[], seed = id + 1) {
    this.furSeq = 1 + id * 1_000_000;
    this.bots = new BotCrowd({ ...api, ores, team: id }, seed, 900 + id * 50);
  }

  /** 새 판: 냥님 1배로, 바닥 털 치우기. 이미 접속해 있는 우리 팀 폰에 알릴 메시지(사라진 털)를 돌려준다 */
  reset(): ServerMsg[] {
    const out: ServerMsg[] = [];
    this.growth = newGrowthState();
    for (const id of this.furs.keys()) out.push({ t: 'furGone', id, by: 0 });
    this.furs.clear();
    return out;
  }

  get size(): number { return currentSize(this.growth); }
  get cat(): TeamCat { return { mass: this.growth.mass, size: this.size }; }

  /** 츄르 n 개를 factor 배율로 먹임(조공 한 번). cap = 이 크기(배)에서 멈춤(자유 시간. 이미 넘었으면 그대로, 줄지 않음) */
  feed(n: number, factor: number, cap = Infinity) {
    const g = applyFood(this.growth, n * factor * GROWTH.foodValue.churu * T.feedMul);
    if (currentSize(g) <= cap) { this.growth = g; return; }
    const mass = Math.max(this.growth.mass, massFromSize(cap));
    this.growth = { mass, stageIndex: Math.max(this.growth.stageIndex, stageOfSize(sizeFromMass(mass))) };
  }

  /** 폰에 보내는 우리 팀 냥님 상태. base = 고양이 서버가 준 날짜·순위·접속자 등(없으면 기본값) */
  view(base: CatView | null, rival: TeamState, now: number, day = ''): CatView {
    const toNext = feedsToNextStage(this.growth);
    const b: CatView = base ?? {
      day, mass: 0, size: 1, stage: 0, burnPerHour: 0, toNext: null, fedToday: 0, feeders: 0, players: 0, top: [], nextResetAt: now + 3_600_000, serverTime: now,
    };
    return {
      ...b,
      mass: Math.round(this.growth.mass * 10) / 10,
      size: Math.round(this.size * 1000) / 1000,
      stage: this.growth.stageIndex,
      burnPerHour: 0, // 판 안에서는 소화 안 함
      toNext: toNext === null ? null : Math.ceil(toNext),
      serverTime: now,
      team: this.id,
      rivalSize: Math.round(rival.size * 1000) / 1000,
      rivalMass: Math.round(rival.growth.mass * 10) / 10,
    };
  }

  furViews(): FurView[] { return [...this.furs.values()].map(furView); }

  /** 털 떨어뜨리기(우리 팀 단 앞에). 만든 털 목록을 돌려준다(방이 우리 팀에게만 알림) */
  dropFur(n: number, now: number): FurView[] {
    const list: FurView[] = [];
    for (let k = 0; k < n && this.furs.size < T.fur.maxOnGround; k++) {
      const p = furSpot(this.id, this.size, Math.random);
      const f: Fur = { id: this.furSeq++, x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, born: now };
      this.furs.set(f.id, f);
      list.push(furView(f));
    }
    return list;
  }

  /** 츄르 n 개를 먹을 때 떨어지는 털 수 */
  furRoll(n: number): number {
    let d = 0;
    for (let k = 0; k < n; k++) if (Math.random() < T.fur.chancePerChuru) d++;
    return d;
  }

  /** 오래된 털 지우기 */
  expireFurs(now: number) {
    for (const [id, f] of this.furs) if (now - f.born > T.fur.lifeSec * 1000) this.furs.delete(id);
  }
}
