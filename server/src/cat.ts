// 고양이 서버(전국에 하나, 이름 'main').
// 하는 일: ① 방들이 3초마다 보내는 "츄르 합계"를 더해 몸무게·몸집·단계 계산 ② 시간이 지나면 소화(대사량)
//         ③ 방 배정 ④ 오늘의 집사 순위 ⑤ 한국 시각 새벽 4시 초기화 + 명예의 전당 기록
//         ⑥ 전국 고양이 시즌(꼬리 뺏기·오르기 몫 더하기, 우주에 닿으면 시즌 넘김, 오르기 개척자). 계산은 nation.ts, 저장소 'nation'.
// 성장 계산은 shared/growth.ts 를 그대로 쓴다(복사 금지). 날짜 계산은 shared/coat.ts 의 gameDayKst.
// 사람 수만큼 바빠지지 않게: 폰은 고양이 서버와 직접 이야기하지 않는다. 방만 이야기한다.
import { DurableObject } from 'cloudflare:workers';
import {
  newGrowthState, applyFood, applyTime, currentSize, burnPerHour, feedsToNextStage, massFromSize, stageOfSize, GROWTH,
  type CatGrowthState,
} from '../../shared/growth';
import { gameDayKst, coatForDay } from '../../shared/coat';
import { RULES } from '../../shared/rules';
import type { CatView, Nick, TopEntry } from '../../shared/protocol';
import type { Env } from './env';
import { writeDay, writeSeason, type DayRecord } from './db';
import { freshNation, addPts, pioneer, infoOf, thOf, freshIpDay, ipTake, type NationState, type IpDay } from './nation';
import type { NationInfo } from '../../shared/nationApi';
import { dayKey } from '../../shared/reward';

/** 방이 보내는 보고 */
export interface RoomReport {
  room: string;
  seq: number; // 보고 번호(보낸 시각 ms). 같은 보고가 두 번 와도 한 번만 더한다
  day: string; // 방이 알고 있는 날짜
  count: number; // 지금 방 인원
  churu: number; // 지난 보고 뒤로 방에서 바친 츄르
  feeders: FeederRow[]; // 지난 보고 뒤로 조공한 사람들의 "오늘 누적"(더하는 값이 아니라 지금 값)
  bestSize?: number; // 팀 대결: 지난 보고 뒤로 끝난 판에서 가장 크게 자란 냥님 크기(명예의 전당 '오늘 가장 큰 냥님')
  ids?: string[]; // 지금 방에 접속한 신분증들(신분증 하나 = 방 하나 · 주소별 동시 접속 수 세기용. 옛 방은 안 보냄)
}

/** 방 배정 결과: room = 들어갈 방(null = 구경 모드) · prev = 같은 신분증이 있던 다른 방(옛 접속을 끊어야 함) · busy = 이 주소의 동시 접속이 너무 많음 */
export interface Assigned { room: string | null; prev: string | null; busy?: boolean }
/** [아이디, 앞말, 뒷말, 오늘 누적 츄르] */
export type FeederRow = [id: string, a: number, b: number, fed: number];

interface Feeder { nick: Nick; fed: number }
interface RoomSlot { count: number; seenAt: number; holds: number[] } // holds = 배정만 하고 아직 안 들어온 자리(시각)

/** 저장소에 넣어 두는 것(서버가 잠들었다 깨도 이어지게) */
interface Saved {
  day: string;
  growth: CatGrowthState;
  tickAt: number; // 마지막으로 소화를 계산한 시각
  fedToday: number;
  maxSize: number;
  peakPlayers: number;
  top: [string, number, number, number][]; // 상위 100명만 저장 [아이디, 앞말, 뒷말, 츄르]
  pending: DayRecord[]; // 아직 D1 에 못 쓴 하루 기록(실패하면 다시 시도)
}

const SAVE_MS = 15_000; // 고양이 상태 저장 간격
const ROOM_GONE_MS = (Math.max(RULES.net.catSyncSec, RULES.net.lobbySyncSec) + 15) * 1000; // 이만큼 보고가 없으면 빈 방으로 봄(대기실 방은 보고가 뜸하다)
const KEEP_TOP = 100;

/** 다음 초기화 시각(ms). coat.ts 의 날짜 계산과 꼭 맞게, 정시마다 날짜가 바뀌는지 직접 확인한다 */
export function nextResetMs(now: number): number {
  const H = 3_600_000;
  const today = gameDayKst(new Date(now));
  let t = Math.floor(now / H) * H + H;
  for (let i = 0; i < 26; i++, t += H) if (gameDayKst(new Date(t)) !== today) return t;
  return now + 24 * H;
}

function fresh(day: string, now: number): Saved {
  return {
    day, growth: newGrowthState(), tickAt: now, fedToday: 0,
    maxSize: 1, peakPlayers: 0, top: [], pending: [],
  };
}

export class CatDO extends DurableObject<Env> {
  private s: Saved = fresh(gameDayKst(new Date()), Date.now());
  private feeders = new Map<string, Feeder>();
  private rooms = new Map<string, RoomSlot>();
  private lastSeq = new Map<string, number>();
  /**
   * 신분증 → 배정한 방·주소(IP)·시각. 메모리에만(저장 안 함). 고양이 서버가 한동안 조용해 내려갔다 다시 켜지면 비고,
   * 방 보고(ids)가 오면 방은 되살아나지만 주소는 모른다 → 그동안 주소별 접속 수는 느슨해진다(막는 쪽이 아니라 봐주는 쪽으로 틀림)
   */
  private ids = new Map<string, { room: string; ip: string; at: number }>();
  private nextRoom = 1;
  private savedAt = 0;
  private topCache: { at: number; list: TopEntry[] } = { at: 0, list: [] };
  private nation: NationState = freshNation(1, Date.now(), thOf(this.env));
  private nip: IpDay = freshIpDay(); // 주소별 오늘 보탠 전국 몫(저장소 'nip')

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // 깨어날 때 저장해 둔 상태를 먼저 읽는다(다 읽기 전엔 다른 요청을 받지 않음)
    ctx.blockConcurrencyWhile(async () => {
      const got = await ctx.storage.get<Saved>('state');
      if (got) {
        this.s = got;
        for (const [id, a, b, fed] of got.top) this.feeders.set(id, { nick: [a, b], fed });
      }
      const nat = await ctx.storage.get<NationState>('nation');
      if (nat) this.nation = nat;
      const nip = await ctx.storage.get<IpDay>('nip');
      if (nip && nip.m instanceof Map) this.nip = nip;
      if ((await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(nextResetMs(Date.now()) + 1000);
    });
  }

  // ───────── 방이 부르는 것(RPC)

  /** 방 보고를 받아 더하고, 최신 고양이를 돌려준다 */
  async sync(r: RoomReport): Promise<CatView> {
    const now = Date.now();
    await this.tick(now);

    const slot = this.rooms.get(r.room);
    this.rooms.set(r.room, { count: Math.max(0, r.count | 0), seenAt: now, holds: slot ? slot.holds : [] });
    if (r.count <= 0) this.rooms.delete(r.room);
    if (Array.isArray(r.ids) || r.count <= 0) { // 이 방에서 나간 신분증 지우기(배정 직후 아직 안 들어온 것은 holdSec 동안 둠)
      const here = new Set(Array.isArray(r.ids) ? r.ids : []), holdMs = RULES.net.holdSec * 1000;
      for (const [pid, e] of this.ids) if (e.room === r.room && !here.has(pid) && now - e.at > holdMs) this.ids.delete(pid);
      for (const pid of here) if (typeof pid === 'string' && !this.ids.has(pid)) this.ids.set(pid, { room: r.room, ip: '', at: now }); // 고양이 서버가 다시 켜져 잊었으면 방 보고로 되살림(주소는 모름 → 접속 수에는 안 셈)
    }

    const last = this.lastSeq.get(r.room) ?? 0;
    if (r.seq > last) {
      this.lastSeq.set(r.room, r.seq);
      const churu = Number.isFinite(r.churu) ? Math.max(0, Math.floor(r.churu)) : 0;
      if (churu > 0) {
        this.s.growth = applyFood(this.s.growth, churu * GROWTH.foodValue.churu * RULES.town.feedMul);
        this.s.fedToday += churu;
      }
      if (r.day === this.s.day) {
        for (const [id, a, b, fed] of r.feeders) {
          const cur = this.feeders.get(id);
          if (!cur || fed > cur.fed) this.feeders.set(id, { nick: [a, b], fed });
        }
      }
    }

    const bs = Number.isFinite(r.bestSize) ? Math.min(150, Math.max(0, r.bestSize ?? 0)) : 0; // 팀 대결 판에서 자란 가장 큰 크기
    if (bs > this.s.maxSize) this.s.maxSize = bs;
    const players = this.playerCount(now);
    if (players > this.s.peakPlayers) this.s.peakPlayers = players;

    if (now - this.savedAt > SAVE_MS) await this.persist(now);
    return this.view(now);
  }

  /**
   * 방 배정: 사람이 있는 방부터 채운다(북적여야 재미있다). 친구 방(friend)은 자리가 있으면 그 방.
   * 방 개수 상한을 넘으면 room = null → 입구가 "구경 모드"로 안내.
   * 신분증 하나는 한 번에 방 하나: 다른 방에 있던 신분증이면 prev 로 알려 입구가 옛 접속을 끊게 한다(새 접속이 이김 — 새로고침한 사람이 막히지 않게).
   * 주소(ip) 하나의 동시 접속은 net.ipConnMax 까지(같은 신분증 다시 접속은 세지 않음). 넘으면 busy.
   */
  async assign(friend: string | null, pid = '', ip = ''): Promise<Assigned> {
    const now = Date.now();
    const holdMs = RULES.net.holdSec * 1000;
    // 오래 소식 없는 방 지우기, 오래된 자리 잡기 지우기, 없어진 방의 신분증 지우기
    for (const [name, r] of this.rooms) {
      r.holds = r.holds.filter((t) => now - t < holdMs);
      if (now - r.seenAt > ROOM_GONE_MS && r.holds.length === 0) this.rooms.delete(name);
    }
    for (const [k, e] of this.ids) if (!this.rooms.has(e.room) && now - e.at > holdMs) this.ids.delete(k);
    if (ip) {
      let n = 0;
      for (const [k, e] of this.ids) if (e.ip === ip && k !== pid) n++;
      if (n >= RULES.net.ipConnMax) return { room: null, prev: null, busy: true };
    }
    const room = this.pick(friend, now);
    const old = pid ? this.ids.get(pid) : undefined;
    if (pid && room) this.ids.set(pid, { room, ip, at: now });
    return { room, prev: old && room && old.room !== room ? old.room : null };
  }

  /** 들어갈 방 고르기(자리 잡기 포함). 없으면 null */
  private pick(friend: string | null, now: number): string | null {
    const cap = RULES.room.capacity;
    const used = (r: RoomSlot) => r.count + r.holds.length;

    if (friend && /^r\d{1,4}$/.test(friend)) {
      const r = this.rooms.get(friend);
      if (r && used(r) < cap) return this.hold(friend, r, now);
    }
    // 친구 자리를 남기고, 가장 붐비는 방
    let best: [string, RoomSlot] | null = null;
    for (const e of this.rooms) {
      if (used(e[1]) < cap - RULES.net.friendSlots && (!best || used(e[1]) > used(best[1]))) best = e;
    }
    if (best) return this.hold(best[0], best[1], now);
    // 새 방
    if (this.rooms.size < RULES.net.maxRooms) {
      let name = `r${this.nextRoom++}`;
      while (this.rooms.has(name)) name = `r${this.nextRoom++}`;
      const r: RoomSlot = { count: 0, seenAt: now, holds: [] };
      this.rooms.set(name, r);
      return this.hold(name, r, now);
    }
    // 방이 다 찼으면 친구 자리라도
    for (const [name, r] of this.rooms) if (used(r) < cap) return this.hold(name, r, now);
    return null;
  }

  /** 구경 모드·첫 화면용 고양이 상태 */
  async look(): Promise<CatView> {
    const now = Date.now();
    await this.tick(now);
    return this.view(now);
  }

  // ───────── 전국 고양이(입구 me.ts 가 부름)

  /** 지금 시즌(GET /nation) */
  async nationLook(): Promise<NationInfo> {
    this.nation.th = thOf(this.env);
    return infoOf(this.nation, Date.now());
  }

  /**
   * 몫 더하기(입구가 한 사람 하루 상한을 이미 자름). tag = 주소 꼬리표 → 주소 하루 상한(ipNationPts)까지만.
   * 우주에 닿으면 시즌을 넘기고 지난 시즌을 D1 에. 실제로 더한 양을 돌려줌
   */
  async nationAdd(pts: number, tag = ''): Promise<number> {
    const now = Date.now();
    const add = ipTake(this.nip, tag || 'none', pts, dayKey(new Date(now)));
    if (add <= 0) return 0;
    const rolled = addPts(this.nation, add, now, thOf(this.env));
    await this.ctx.storage.put({ nation: this.nation, nip: this.nip });
    if (rolled) await this.flushSeasons();
    return add;
  }

  /** 오르기 층 꼭대기: 이번 시즌 이 층의 먼저 N명 안인가 */
  async nationPioneer(pid: string, nick: Nick, layer: number): Promise<boolean> {
    const yes = pioneer(this.nation, pid, nick, layer);
    if (yes) await this.ctx.storage.put('nation', this.nation);
    return yes;
  }

  /** 못 쓴 지난 시즌을 D1 에. 실패하면 남겨 두고 알람이 다시 */
  private async flushSeasons(): Promise<void> {
    while (this.nation.pending.length > 0) {
      try { await writeSeason(this.env.DB, this.nation.pending[0]); this.nation.pending.shift(); }
      catch (e) { console.error('시즌 기록 쓰기 실패, 나중에 다시', e); break; }
    }
    await this.ctx.storage.put('nation', this.nation);
  }

  // ───────── 알람: 새벽 4시 초기화, 못 쓴 기록 다시 쓰기
  async alarm(): Promise<void> {
    const now = Date.now();
    await this.tick(now);
    await this.flushPending();
    if (this.nation.pending.length > 0) await this.flushSeasons();
    await this.persist(now);
    let next = nextResetMs(now) + 1000;
    if (this.s.pending.length > 0 || this.nation.pending.length > 0) next = Math.min(next, now + 60_000); // D1 이 실패했으면 1분 뒤 다시
    await this.ctx.storage.setAlarm(next);
  }

  // ───────── 안쪽

  private hold(name: string, r: RoomSlot, now: number): string {
    r.holds.push(now);
    return name;
  }

  private playerCount(now: number): number {
    let n = 0;
    for (const r of this.rooms.values()) if (now - r.seenAt <= ROOM_GONE_MS) n += r.count;
    return n;
  }

  /** 날짜가 바뀌었으면 초기화, 아니면 지난 시간만큼 소화 */
  private async tick(now: number): Promise<void> {
    const today = gameDayKst(new Date(now));
    if (today !== this.s.day) await this.rollover(today, now);
    const sec = (now - this.s.tickAt) / 1000;
    if (sec > 0) {
      this.s.growth = applyTime(this.s.growth, sec); // 단계 하한 아래로는 안 내려감(growth.ts)
      this.s.tickAt = now;
    }
  }

  /**
   * 하루 초기화. 순서가 중요하다:
   * 1) 어제 기록을 만들고 2) 오늘 새 고양이로 바꾸고 3) 저장소에 먼저 저장 4) 그다음 D1 에 쓴다.
   * D1 을 기다리는 동안 다른 요청이 끼어들어도 이미 날짜가 바뀌어 있어서 두 번 초기화되지 않는다.
   */
  private async rollover(today: string, now: number): Promise<void> {
    const old = this.s;
    // 밤사이 소화를 마저 계산(초기화 시각까지만)
    const resetAt = nextResetMs(old.tickAt);
    const g = applyTime(old.growth, Math.max(0, (Math.min(now, resetAt) - old.tickAt) / 1000));
    const pending = [...old.pending];
    if (old.fedToday > 0) {
      const coat = coatForDay(old.day);
      pending.push({
        day: old.day, pattern: coat.pattern, nameKo: coat.nameKo,
        maxSize: old.maxSize, finalSize: old.maxSize, finalMass: massFromSize(old.maxSize), stage: stageOfSize(old.maxSize), // 팀 대결: 그날 가장 큰 냥님이 곧 기록
        fedTotal: old.fedToday, feeders: this.feeders.size, peakPlayers: old.peakPlayers,
        top: this.topRows(RULES.net.topN).map(([id, a, b, fed]) => ({ id, nick: [a, b] as Nick, fed })),
      });
    }
    this.s = fresh(today, now);
    this.s.pending = pending;
    this.feeders.clear();
    this.topCache = { at: 0, list: [] };
    await this.persist(now);
    await this.flushPending();
    await this.ctx.storage.setAlarm(nextResetMs(now) + 1000);
  }

  /** 못 쓴 하루 기록을 D1 에 쓴다. 실패하면 남겨 두고 알람이 다시 시도 */
  private async flushPending(): Promise<void> {
    while (this.s.pending.length > 0) {
      try {
        await writeDay(this.env.DB, this.s.pending[0]);
        this.s.pending.shift();
      } catch (e) {
        console.error('명예의 전당 쓰기 실패, 나중에 다시', e);
        return;
      }
    }
  }

  private async persist(now: number): Promise<void> {
    this.s.top = this.topRows(KEEP_TOP);
    await this.ctx.storage.put('state', this.s);
    this.savedAt = now;
  }

  private topRows(n: number): [string, number, number, number][] {
    return [...this.feeders.entries()]
      .sort((x, y) => y[1].fed - x[1].fed)
      .slice(0, n)
      .map(([id, f]): [string, number, number, number] => [id, f.nick[0], f.nick[1], f.fed]);
  }

  private view(now: number): CatView {
    if (now - this.topCache.at > 2000) {
      const list = this.topRows(RULES.net.topN).map(([, a, b, fed]): TopEntry => ({ nick: [a, b], fed }));
      this.topCache = { at: now, list };
    }
    const g = this.s.growth;
    const toNext = feedsToNextStage(g);
    return {
      day: this.s.day,
      mass: Math.round(g.mass * 10) / 10,
      size: Math.round(currentSize(g) * 1000) / 1000,
      stage: g.stageIndex,
      burnPerHour: Math.round(burnPerHour(g.mass) * 10) / 10,
      toNext: toNext === null ? null : Math.ceil(toNext),
      fedToday: this.s.fedToday,
      feeders: this.feeders.size,
      players: this.playerCount(now),
      top: this.topCache.list,
      nextResetAt: nextResetMs(now),
      serverTime: now,
    };
  }
}
