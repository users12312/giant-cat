// 팀 대결에서 한 팀이 가진 것(냥님 성장·광석·털·AI 무리). 방(room.ts)이 팀마다 하나씩 만든다.
// 성장 계산은 shared/growth.ts 를 그대로 쓴다(고양이 서버에 보내지 않고 방 안에서 계산).
import { RULES } from '../../shared/rules';
import { MAP_POINTS } from '../../shared/mapPoints';
import { applyFood, currentSize, feedsToNextStage, newGrowthState, GROWTH, type CatGrowthState } from '../../shared/growth';
import type { CatView, FurView, OreView, ServerMsg } from '../../shared/protocol';
import type { TeamCat, TeamId } from '../../shared/round';
import { BotCrowd, type CrowdApi } from './roomBots';
import { furView } from './roomMap';
import { furSpot } from './roomCheck';

const T = RULES.town;

export interface Ore { hp: number; back: number }
export interface Fur { id: number; x: number; z: number; born: number }

export class TeamState {
  growth: CatGrowthState = newGrowthState();
  ores: Ore[] = MAP_POINTS.ores.map((t) => ({ hp: T.ore.hp[t], back: 0 }));
  furs = new Map<number, Fur>();
  furSeq = 1;
  bots: BotCrowd;

  constructor(readonly id: TeamId, api: Omit<CrowdApi, 'ores'>, seed = id + 1) {
    this.bots = new BotCrowd({ ...api, ores: this.ores }, seed, 900 + id * 50);
  }

  /** 새 판: 냥님 1배로, 광석 모두 살리고, 바닥 털 치우기. 이미 접속해 있는 폰에 알릴 메시지(달라진 광석·사라진 털)를 돌려준다 */
  reset(): ServerMsg[] {
    const out: ServerMsg[] = [];
    this.growth = newGrowthState();
    this.ores.forEach((o, i) => {
      const full = T.ore.hp[MAP_POINTS.ores[i]];
      if (o.hp !== full || o.back !== 0) out.push({ t: 'ore', i, hp: full, back: 0 }); // 반쯤 깎였거나 깨져 있던 것만
      o.hp = full; o.back = 0;
    });
    for (const id of this.furs.keys()) out.push({ t: 'furGone', id, by: 0 });
    this.furs.clear();
    return out;
  }

  get size(): number { return currentSize(this.growth); }
  get cat(): TeamCat { return { mass: this.growth.mass, size: this.size }; }

  /** 츄르 n 개를 factor 배율로 먹임(조공 한 번) */
  feed(n: number, factor: number) {
    this.growth = applyFood(this.growth, n * factor * GROWTH.foodValue.churu * T.feedMul);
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

  oreViews(now: number): OreView[] {
    return this.ores.map((o, i) => ({
      i,
      hp: o.back !== 0 && o.back <= now ? T.ore.hp[MAP_POINTS.ores[i]] : o.hp,
      back: o.back > now ? o.back : 0,
    }));
  }

  furViews(): FurView[] { return [...this.furs.values()].map(furView); }

  /** 털 떨어뜨리기. 만든 털 목록을 돌려준다(방이 팀에게 알림) */
  dropFur(n: number, now: number): FurView[] {
    const list: FurView[] = [];
    for (let k = 0; k < n && this.furs.size < T.fur.maxOnGround; k++) {
      const p = furSpot(this.size, Math.random);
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
