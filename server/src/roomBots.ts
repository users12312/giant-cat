// 방 안의 AI 플레이어 무리(shared/aiBrain.ts 두뇌를 서버 방에서 돌린다). 폰에는 진짜 사람과 똑같이 보인다.
// 팀 대결: 팀마다 무리 하나. 몇 명이 나와 있을지는 방이 setTarget(n) 으로 알려 준다(사람이 늘면 줄고, 모자라면 채움).
// 한 맵 대결(프로토콜 9): 두 무리가 방의 광석 배열 하나를 같이 쓰고, 알림(join·leave·zone·outfit·ore·fed·emote)은 방 전체로 간다(방이 broadcast 를 그렇게 묶음).
//   조공은 자기 팀 냥님에게만, 사람에게 비켜 주기는 양 팀 사람 모두에게.
// 원칙: ① 들어오는 웹소켓 메시지 0개(방 안에서 혼자 계산) ② 진짜 사람의 움직임이 activeSec 넘게 없으면 모두 나가고 멈춤
//       ③ 진짜 사람과 같은 규칙 검사(가게·옷장·냥님 앞·광석 거리) ④ 명예의 전당·'전국 N명'에는 안 들어간다(여기 목록은 방의 players 와 따로)
import { RULES, pickaxeSpec } from '../../shared/rules';
import { MAP_POINTS, TEAM_POINTS, zoneOf } from '../../shared/mapPoints';
import type { TeamId } from '../../shared/round';
import type { Anim, MinerInfo, OutfitId, PosRow, ServerMsg, ZoneId } from '../../shared/protocol';
import { Brain, makeRng, rollPersona, type BotAct, type Pt } from '../../shared/aiBrain';
import { catFace, nearCatFace, nearOre, nearSpot, nearWardrobe, q10, yaw8 } from './roomCheck';
import { feverHit, feverOn, feverSwingMul, newFever, type FeverState } from '../../shared/fever';
import { veinChaser } from '../../shared/vein';
import { newStreak, type Streak } from '../../shared/oreClaim';
import { cutOre, reviveOre, type Claimant, type ClaimOre } from './roomClaim';
import { aiReelAt, fishValue, lateAfterMs, reelJudge, rollFish, type FishKind } from '../../shared/fish';
import { fishSpot } from '../../shared/mapPoints';

const A = RULES.ai, T = RULES.town;
export type OreState = ClaimOre;

/** 방이 AI 무리에게 빌려 주는 것 */
export interface CrowdApi {
  team: TeamId; // 이 무리의 팀(시작 자리·조공할 냥님·안전모 색)
  broadcast(m: ServerMsg): void; // 방 전체에 보내기
  ores: OreState[]; // 방의 공용 광석 배열(두 무리가 같은 것)
  catSize(): number; // 이 팀 냥님 크기(조공 자리 계산용)
  playing(): boolean; // 판이 진행 중일 때만 일한다(아니면 제자리)
  addChuru(n: number): void; // AI 가 바친 츄르(성장 반영 배율은 방이 곱함)
  usedNumbers(): Set<number>; // 방 안 사람 번호(두 팀 모두)
  humans(): Pt[]; // 방 안 진짜 사람 자리(두 팀 모두) — 비켜 주기·인사
  schedulePos(): void; // 위치 중계 예약
  remainSec(): number; // 판이 남은 초(판 중이 아니면 0)
  lead(): number; // 우리 냥님 크기 ÷ 상대 냥님 크기
  vein?(): number; // 지금 반짝 광맥 광석 번호(-1 = 없음). 없으면 광맥 없음(시험용 가짜 방)
  oreBroke(i: number, lastN: number, now: number): void; // i 번 광석이 lastN 번 타격에 깨짐 → 방이 받을 사람을 정하고 알림(roomClaim.settleOre)
  fished?(got: number, miss: boolean): void; // AI 낚시 결과(가상 시합 집계용. 방은 안 씀)
}

interface Bot {
  n: number; nick: [number, number]; team: TeamId; outfit: OutfitId; zone: ZoneId;
  x: number; z: number; yaw: number; a: Anim;
  w: { ore: number; churu: number; fur: number; pick: number };
  brain: Brain; on: boolean; until: number; // on 이면 접속 중, until = 접속 끝(또는 다음 접속) 시각
  hitAt: number; tribAt: number; emoteAt: number; moved: boolean;
  fv: FeverState; // 신바람(사람과 같은 식)
  st: Streak; // 연속 채굴(사람과 같은 식)
  fish: { bite: number; k: FishKind; x: number; z: number; reelAt: number } | null; // 낚시 중(사람과 같은 shared/fish.ts 식. reelAt = AI 가 당길 시각)
  fishAt: number;
}


export class BotCrowd {
  private bots: Bot[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastHuman = 0;
  private last = 0;
  private target = 0; // 나와 있어야 할 AI 수
  private nextJoin = 0;
  constructor(private api: CrowdApi, private seed = 1, private base = 900) {}

  get running(): boolean { return this.timer !== null; }
  /** 채우기로 정해진 AI 수(곧 이만큼 나옴) */
  get targetCount(): number { return this.target; }
  /** 지금 나와 있는 AI 수 */
  get onCount(): number { return this.bots.filter((b) => b.on).length; }

  /** 광석을 받을 수 있는 n 번 AI(나와 있을 때만) */
  claimant(n: number): Claimant | null { return this.bots.find((b) => b.on && b.n === n) ?? null; }

  /** 접속해 있는 AI 정보(새로 들어온 사람의 welcome 에 섞는다) */
  infos(): MinerInfo[] { return this.bots.filter((b) => b.on).map(info); }

  /** 잠에서 깬 방: 폰에 남아 있을 수 있는 옛 AI 를 모두 지운다(새로 들어오면 다시 나타남) */
  clearGhosts() {
    for (let i = 0; i < RULES.round.teamMax; i++) this.api.broadcast({ t: 'leave', n: this.base + i });
  }

  /** 나와 있어야 할 AI 수(팀 인원 맞추기). 줄면 바로 나가고, 늘면 몇 초 간격으로 들어온다 */
  setTarget(n: number) { this.target = Math.max(0, Math.min(RULES.round.teamMax, Math.floor(n))); }

  /** 새 판: 지갑·옷·두뇌를 처음 상태로, 자리는 우리 팀 시작 지점 근처로 */
  newRound(now: number) {
    for (const b of this.bots) {
      b.w = { ore: 0, churu: 0, fur: 0, pick: 1 }; b.hitAt = 0; b.tribAt = 0; b.fv = newFever(); b.st = newStreak(); b.fish = null;
      if (!b.on) continue;
      const r = makeRng(b.n * 17 + (now % 9973));
      this.place(b, r);
      b.a = 0; b.moved = true;
      if (b.outfit !== 'miner') this.setOutfit(b, 'miner');
      b.brain = new Brain(b.brain.p, Math.floor(r() * 1e9), { x: b.x, z: b.z });
    }
    this.api.schedulePos();
  }

  /** 진짜 사람(어느 팀이든)이 감정을 띄웠다 → 가까운 AI 가 가끔 답한다 */
  hear(x: number, z: number, e: number) { for (const b of this.bots) if (b.on) b.brain.hear(x, z, e); }

  /** 진짜 사람이 움직였다/들어왔다: 멈춰 있었으면 깨운다 */
  touch(now: number) {
    if (!A.enabled) return;
    this.lastHuman = now;
    if (this.timer === null) this.start(now);
  }

  /** 이 구역에 있는 AI 전원의 지금 위치(구역을 막 넘어온 사람에게 줄 것 — 멈춰서 캐는 AI 는 바뀐 위치가 안 나가므로) */
  rowsIn(zone: ZoneId): PosRow[] {
    return this.bots.filter((b) => b.on && b.zone === zone).map((b) => [b.n, q10(b.x), q10(b.z), yaw8(b.yaw), b.a]);
  }

  /** 이번 중계 때 보낼 AI 위치(바뀐 사람만) */
  takeRows(): { zone: ZoneId; row: PosRow }[] {
    const out: { zone: ZoneId; row: PosRow }[] = [];
    for (const b of this.bots) if (b.on && b.moved) { b.moved = false; out.push({ zone: b.zone, row: [b.n, q10(b.x), q10(b.z), yaw8(b.yaw), b.a] }); }
    return out;
  }

  private start(now: number) {
    this.last = now;
    this.nextJoin = now;
    this.timer = setTimeout(() => this.loop(), 1000 / A.tickHz);
  }

  /** 우리 팀 시작 지점 근처에 세운다(사람처럼 처음 자리 근처에 나타남) */
  private place(b: Bot, r: () => number) {
    const sp = TEAM_POINTS[this.api.team].spawn;
    b.x = sp.x + (r() - 0.5) * 8; b.z = sp.z + (r() - 0.5) * 4; b.zone = 'village';
  }

  private make(i: number, now: number): Bot {
    const rnd = makeRng(this.seed * 7919 + (now % 1000) + i);
    const word = () => Math.floor(rnd() * A.nickPool);
    let nick: [number, number] = [word(), word()]; // 사람처럼 저마다 다른 이름(같은 무리 안에서 안 겹치게 몇 번 다시 뽑음)
    for (let k = 0; k < 8 && this.bots.some((o) => o.nick[0] === nick[0] || o.nick[1] === nick[1]); k++) nick = [word(), word()];
    const b: Bot = {
      n: this.base + i, nick, team: this.api.team, outfit: 'miner', zone: 'village',
      x: 0, z: 0, yaw: 0, a: 0, w: { ore: 0, churu: 0, fur: 0, pick: 1 },
      brain: new Brain(rollPersona(rnd), Math.floor(rnd() * 1e9), TEAM_POINTS[this.api.team].spawn), on: false, until: 0, hitAt: 0, tribAt: 0, emoteAt: 0, moved: false,
      fv: newFever(), st: newStreak(), fish: null, fishAt: 0,
    };
    this.bots.push(b);
    return b;
  }

  /** 모두 내보내고 멈춘다(사람이 없을 때). 지갑 등은 버린다 — 다음에 들어올 땐 새 손님처럼 */
  stop() {
    if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; }
    for (const b of this.bots) if (b.on) this.leave(b);
  }

  private join(b: Bot, now: number) {
    const r = makeRng(b.n * 31 + (now % 9973));
    b.on = true; b.outfit = 'miner'; b.a = 0;
    this.place(b, r);
    b.yaw = Math.PI * r();
    b.w = { ore: 0, churu: 0, fur: 0, pick: 1 }; b.fv = newFever(); b.st = newStreak(); b.fish = null;
    b.brain = new Brain(b.brain.p, Math.floor(r() * 1e9), { x: b.x, z: b.z });
    b.moved = true;
    this.api.broadcast({ t: 'join', m: info(b) });
    this.api.schedulePos();
  }

  private leave(b: Bot) {
    b.on = false;
    this.api.broadcast({ t: 'leave', n: b.n });
  }

  private loop() {
    const now = Date.now(), dt = Math.min(0.5, (now - this.last) / 1000);
    this.last = now;
    if (now - this.lastHuman > A.activeSec * 1000) { this.stop(); return; }
    this.balance(now);
    for (const b of this.bots) if (b.on && this.api.playing()) this.step(b, now, dt); // 앞 AI 의 조공으로 판이 끝났으면 뒤 AI 는 멈춤
    this.timer = setTimeout(() => this.loop(), 1000 / A.tickHz);
  }

  /** 나와 있는 수를 target 에 맞춘다(한 번에 하나씩, 들어오는 건 몇 초 간격) */
  private balance(now: number) {
    const on = this.bots.filter((b) => b.on);
    if (on.length > this.target) { this.leave(on[on.length - 1]); return; }
    if (on.length < this.target && now >= this.nextJoin) {
      const taken = this.api.usedNumbers();
      const b = this.bots.find((x) => !x.on && !taken.has(x.n)) ?? (this.bots.length < RULES.round.teamMax ? this.make(this.bots.length, now) : null);
      if (b) { this.join(b, now); this.nextJoin = now + 1500 + Math.random() * 2500; }
    }
  }

  private step(b: Bot, now: number, dt: number) {
    const size = this.api.catSize(), face = catFace(b.team, size);
    const out = b.brain.tick({
      now, dt, x: b.x, z: b.z, zone: b.zone, outfit: b.outfit, ore: b.w.ore, churu: b.w.churu, team: b.team,
      catFace: zoneOf(face.x, face.z) === 'village' ? face : null,
      oreUp: (i) => { const o = this.api.ores[i]; return !!o && !(o.back > now); },
      humans: this.api.humans(), remainSec: this.api.remainSec(), lead: this.api.lead(),
      vein: veinChaser(b.n - this.base) ? (this.api.vein?.() ?? -1) : -1, fever: feverOn(b.fv, now), // 광맥은 정해 둔 약 1/3 만 쫓아감
      fishing: b.fish !== null,
    });
    if (out.x !== b.x || out.z !== b.z || out.yaw !== b.yaw || out.a !== b.a) b.moved = true;
    b.x = out.x; b.z = out.z; b.yaw = out.yaw; b.a = out.a;
    const zone = zoneOf(b.x, b.z) ?? b.zone;
    if (zone !== b.zone) { b.zone = zone; this.api.broadcast({ t: 'zone', n: b.n, zone, x: Math.round(b.x * 10) / 10, z: Math.round(b.z * 10) / 10 }); }
    if (b.zone === 'mine' && b.outfit !== 'miner') this.setOutfit(b, 'miner'); // 광산에 들어가면 광부복(사람과 같은 규칙)
    if (out.act) this.act(b, out.act, now, size);
    if (b.fish) this.reel(b, now);
    if (b.moved) this.api.schedulePos();
  }

  private reel(b: Bot, now: number) {
    const r = reelBot(b, now);
    if (r) this.api.fished?.(r.got, r.miss);
  }

  setOutfit(b: Bot, o: OutfitId) { b.outfit = o; this.api.broadcast({ t: 'outfit', n: b.n, o }); }

  /** 진짜 사람과 같은 검사를 거쳐 행동을 처리한다(안 되면 조용히 무시) */
  private act(b: Bot, a: BotAct, now: number, size: number) {
    switch (a.t) {
      case 'emote': // 사람과 같은 간격 제한(여럿이 한꺼번에 답해도 한 명이 도배하지 않게)
        if (now - b.emoteAt < RULES.net.emoteSec * 1000) return;
        b.emoteAt = now; this.api.broadcast({ t: 'emote', n: b.n, e: a.e });
        break;
      case 'outfit':
        if (a.o === 'butler' && !nearWardrobe(b.x, b.z)) return;
        if (a.o !== b.outfit) this.setOutfit(b, a.o);
        break;
      case 'buy': {
        if (!nearSpot(b.x, b.z, MAP_POINTS.snackShop)) return;
        const n = Math.min(Math.floor(b.w.ore / T.churuPrice), T.walletMax.churu - b.w.churu);
        if (n > 0) { b.w.ore -= n * T.churuPrice; b.w.churu += n; }
        break;
      }
      case 'tribute': { // 우리 팀 냥님 얼굴 앞에서만(사람과 같은 검사)
        if (!this.api.playing() || now - b.tribAt < T.tributeSec * 1000 || b.outfit !== 'butler' || !nearCatFace(b.team, b.x, b.z, size)) return;
        const n = Math.min(a.n, b.w.churu);
        if (n <= 0) return;
        b.tribAt = now; b.w.churu -= n;
        this.api.addChuru(n); // 성장 반영 배율(aiShare)은 방이 곱함. 명예의 전당·집사 순위에는 안 들어감
        this.api.broadcast({ t: 'fed', n: b.n, count: n });
        break;
      }
      case 'cast': { // 낚시: 사람 roomFish.cast 와 같은 검사(나루 끝 · 낚시 중 아님 · 쉬는 시간). 무는 시각·종류도 같은 식
        if (b.fish || now - b.fishAt < RULES.fish.castGapSec * 1000 || fishSpot(b.x, b.z, RULES.net.reachSlack) < 0) return;
        const r = rollFish(Math.random), bite = now + r.waitMs;
        b.fish = { bite, k: r.k, x: b.x, z: b.z, reelAt: aiReelAt(bite, b.brain.p.skill, Math.random) };
        if (b.outfit !== 'miner') this.setOutfit(b, 'miner');
        break;
      }
      case 'hit': { // 공용 광석: 사람 roomActs.mineHit 와 같은 검사·깎기. 깨지면 방이 더 많이 깎은 팀에게 준다(roomClaim)
        const o = this.api.ores[a.i];
        if (!o || o.back > now || !nearOre(b.x, b.z, a.i)) return;
        const pk = pickaxeSpec(b.w.pick);
        if (now - b.hitAt < pk.swingSec * feverSwingMul(b.fv, now) * RULES.net.cooldownSlack * 1000) return; // 사람과 같은 검사(신바람이면 절반)
        if (o.back !== 0) reviveOre(o, a.i); // 다시 생김
        b.hitAt = now;
        feverHit(b.fv, now);
        if (cutOre(o, b.n, b.team, pk.power)) this.api.oreBroke(a.i, b.n, now);
        break;
      }
    }
  }
}

/** AI 낚시: 정해 둔 시각에 당기거나, 끝내 안 당기면 늦음(사람과 같은 판정, 통신 여유 없이) */
function reelBot(b: Bot, now: number): { got: number; miss: boolean } | null {
  const f = b.fish!;
  if (now < f.reelAt && now <= f.bite + lateAfterMs(false)) return null;
  const at = Math.min(now, f.reelAt), r = reelJudge(at, f.bite, false), got = r === 'ok' ? fishValue(f.k) : 0;
  b.fish = null; b.fishAt = now;
  if (got > 0) b.w.ore = Math.min(T.walletMax.ore, b.w.ore + got);
  return { got, miss: r !== 'ok' };
}

export function info(b: Bot): MinerInfo {
  return { n: b.n, nick: b.nick, team: b.team, color: RULES.duel.hatIndex[b.team], zone: b.zone, outfit: b.outfit, x: b.x, z: b.z, yaw: b.yaw, a: b.a };
}
