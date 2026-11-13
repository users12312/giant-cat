// AI 플레이어 한 명의 두뇌(순수 계산, 화면·서버 부품 없음 → 서버 방에서 돌고 시험도 쉽다).
// 팀 대결용: 진짜 사람처럼 "캐기 → 사기 → 정장 → 바치기"를 돌되, 사람마다 솜씨·속도·수다가 다르다(Persona).
// 사람 같은 습관: 반응 지연·멈칫, 길을 살짝 휘게, 비싼 광석을 고르는 눈(솜씨), 사람이 캐는 자리는 비켜 주기, 초보의 첫 실수(정장 없이 냥님께),
//   가까운 사람의 감정에 답하기·인사, 앞서면 느긋하고 뒤지면 바짝, 마지막 1분엔 서두르기, 기차 기다리기.
// 숫자는 shared/rules.ts ai 표. 강화학습은 쓰지 않는다(최적 행동은 기계 같아서). 공개 뒤 실제 사람 기록으로 이 표를 다듬는다.
import { RULES } from './rules';
import { MAP_POINTS, zoneOf } from './mapPoints';
import { trainWait, trainBotPush, trackNear } from './train';
import type { Anim, OutfitId, ZoneId } from './protocol';

const A = RULES.ai, T = RULES.town, R = RULES.round;
export interface Pt { x: number; z: number }

// ───────── 길 그래프(마을 길·광산 길목). 직선으로 가면 집·분수·굴 벽을 뚫으므로 길목 점을 거친다
const N: Record<string, Pt> = {
  north: { x: 0, z: -12.5 }, dais: { x: 0, z: -24 }, ward: { x: 8.2, z: -9 },
  pn: { x: 0, z: 3 }, pw: { x: -5.4, z: 11 }, pe: { x: 5.4, z: 11 }, ps: { x: 0, z: 19 },
  d: { x: 0, z: 23 }, shop: { x: 17, z: 12.5 }, e: { x: 0, z: 31 }, f: { x: 0, z: 43 }, pick: { x: -14, z: 37.5 },
  g: { x: -19.8, z: 17.6 }, front: { x: -21.6, z: 17.6 }, door: { x: -30.8, z: 17.6 }, tend: { x: -66.8, z: 17.6 }, // front~door 사이에 광산 건널목
  gate: { x: 0, z: 57 }, bench: { x: -9, z: 13 }, bench2: { x: 9, z: 13 },
};
const EDGES: [string, string][] = [
  ['north', 'dais'], ['north', 'ward'], ['north', 'pn'], ['pn', 'pw'], ['pn', 'pe'], ['pw', 'ps'], ['pe', 'ps'], ['ps', 'd'],
  ['d', 'shop'], ['d', 'e'], ['e', 'f'], ['e', 'g'], ['g', 'front'], ['front', 'door'], ['door', 'tend'], ['f', 'pick'], ['f', 'gate'],
  ['pw', 'bench'], ['pe', 'bench2'],
];
const ADJ = new Map<string, [string, number][]>();
for (const [a, b] of EDGES) {
  const d = Math.hypot(N[a].x - N[b].x, N[a].z - N[b].z);
  (ADJ.get(a) ?? ADJ.set(a, []).get(a)!).push([b, d]);
  (ADJ.get(b) ?? ADJ.set(b, []).get(b)!).push([a, d]);
}
const nearest = (p: Pt) => Object.keys(N).reduce((best, k) => (Math.hypot(N[k].x - p.x, N[k].z - p.z) < Math.hypot(N[best].x - p.x, N[best].z - p.z) ? k : best), 'north');

/** from → to 길목 점들(끝 to 포함). 휘게 보이도록 중간 점에 옆으로 살짝 어긋남(off m)을 준다 */
export function route(from: Pt, to: Pt, rand: () => number, off = 0.7): Pt[] {
  const s = nearest(from), t = nearest(to);
  const dist = new Map<string, number>([[s, 0]]), prev = new Map<string, string>(), todo = new Set(Object.keys(N));
  while (todo.size) {
    let u: string | null = null;
    for (const k of todo) if (dist.has(k) && (u === null || dist.get(k)! < dist.get(u)!)) u = k;
    if (u === null || u === t) break;
    todo.delete(u);
    for (const [v, w] of ADJ.get(u) ?? []) if (!dist.has(v) || dist.get(v)! > dist.get(u)! + w) { dist.set(v, dist.get(u)! + w); prev.set(v, u); }
  }
  const names: string[] = [];
  for (let k: string | undefined = t; k !== undefined; k = prev.get(k)) names.unshift(k);
  const out: Pt[] = [];
  for (const k of names) {
    const p = N[k];
    if (Math.hypot(p.x - from.x, p.z - from.z) < 1.2 && out.length === 0) continue; // 이미 그 점에 거의 와 있으면 건너뜀
    out.push({ x: p.x + (rand() - 0.5) * 2 * off, z: p.z + (rand() - 0.5) * 2 * off });
  }
  out.push(to);
  return out;
}

export function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rr = (r: () => number, [a, b]: readonly [number, number]) => a + r() * (b - a);
const pickOf = <V>(r: () => number, list: readonly V[]): V => list[Math.floor(r() * list.length)];
const MINE_C = { x: -30.8 - 49.5, z: 17.6 }; // 동굴 가운데(세계)
const _face: Pt = { x: 0, z: 0 }; // 건널목 앞에서 기다릴 때 볼 곳
/** 감정 번호(shared/protocol.ts EMOTES 순서) */
const EM = { heart: 0, thumbs: 1, wow: 2, laugh: 3, sleepy: 4, clap: 5, paw: 6, star: 7 } as const;

// ───────── 성격
/** 한 명의 성격(들어올 때 한 번 뽑는다). 표는 rules.ai.personas */
export interface Persona {
  id: string;
  skill: number; // 0~1. 높을수록 비싼 광석을 고르고 손이 빠르고 덜 헤맨다
  run: number; // 구간마다 달릴 확률
  react: readonly [number, number]; // 새 일을 시작하기 전 멈칫(초)
  idle: number; // 한 바퀴마다 딴짓할 확률
  social: number; // 감정에 답하거나 인사할 확률
  carry: number; // 츄르 이만큼어치 광석이 모이면 사러 간다
}

export function rollPersona(rand: () => number): Persona {
  const list = A.personas;
  let x = rand() * list.reduce((s, p) => s + p.w, 0);
  const p = list.find((q) => (x -= q.w) < 0) ?? list[0];
  return { id: p.id, skill: rr(rand, p.skill), run: p.run, react: p.react, idle: p.idle, social: p.social, carry: Math.round(rr(rand, p.carry)) };
}

// ───────── 입출력
export type BotAct = { t: 'hit'; i: number } | { t: 'buy' } | { t: 'tribute'; n: number } | { t: 'outfit'; o: OutfitId } | { t: 'emote'; e: number };
export interface BotIn {
  now: number; dt: number; x: number; z: number; zone: ZoneId; outfit: OutfitId;
  ore: number; churu: number;
  catFace: { x: number; z: number; r: number } | null; // 조공 자리(null = 계산 불가)
  oreUp: (i: number) => boolean; // 광석이 지금 살아 있나
  humans: Pt[]; // 같은 팀 진짜 사람들의 자리
  remainSec: number; // 판이 남은 초
  lead: number; // 우리 냥님 크기 ÷ 상대 냥님 크기(1 보다 크면 앞섬)
  vein?: number; // 쫓아갈 반짝 광맥 광석 번호(-1·없음 = 안 쫓음. 쫓는 AI 는 무리가 정해 넘김)
  fever?: boolean; // 신바람 중(곡괭이를 더 빨리 휘두름)
}
export interface BotOut { x: number; z: number; yaw: number; a: Anim; act?: BotAct }

type Step =
  | { k: 'wait'; sec: number; look?: boolean }
  | { k: 'go'; pts: Pt[]; run: boolean }
  | { k: 'mine'; ore: number; left: number; cd: number; ox: number; oz: number } // left = 앞으로 칠 횟수 상한
  | { k: 'act'; act: BotAct; sec: number }
  | { k: 'face'; x: number; z: number };

export class Brain {
  x: number; z: number; yaw = 0;
  private rand: () => number;
  private steps: Step[] = [];
  private cur: Step | null = null;
  private t = 0; // 지금 단계에서 지난 초
  private fresh = true; // 지금 단계의 첫 틱인가(행동을 한 번만 내려고)
  private clock = 0; // 이 두뇌가 살아온 초
  private pauseT = 0;
  private speedK: number; // 걸음 빠르기 개인차
  private chatAt: number; // 다음에 혼자 감정을 띄울 때(clock 기준)
  private greetAt = 0;
  private reply: { at: number; e: number } | null = null;
  private suitKnown: boolean; // 조공은 정장이어야 한다는 걸 아는가(초보는 처음에 모를 수 있다)
  private rush = false;
  private veinSeen = -1; // 마지막으로 본 반짝 광맥 번호(새로 뜨면 하던 일을 접고 달려감)

  constructor(readonly p: Persona, seed: number, start: Pt) {
    this.rand = makeRng(seed);
    this.x = start.x; this.z = start.z;
    this.speedK = rr(this.rand, A.speedK);
    this.chatAt = rr(this.rand, A.chatSec) / (0.4 + p.social);
    this.suitKnown = this.rand() < A.suitKnow + p.skill;
    this.steps.push({ k: 'wait', sec: rr(this.rand, p.react) * (1 + this.rand() * 2), look: true }); // 판이 시작되면 저마다 다른 때에 움직이기 시작
  }

  tick(i: BotIn): BotOut {
    this.x = i.x; this.z = i.z; // 서버가 정한 자리를 따름
    const p = { x: this.x, z: this.z };
    if (trainBotPush(i.now, p)) { this.x = p.x; this.z = p.z; } // 닫힌 건널목 위에 서 있었으면 가까운 쪽으로(만일을 위해)
    this.clock += i.dt;
    this.rush = i.remainSec <= R.finalSec;
    const v = i.vein ?? -1;
    if (v !== this.veinSeen) { // 광맥이 새로 떴다: 바치는 중이 아니면 하던 일을 접는다(다음 계획이 광맥)
      this.veinSeen = v;
      if (this.chase(i) >= 0 && this.cur?.k !== 'act') { this.steps = []; this.cur = null; }
    }
    if (!this.cur) {
      if (this.steps.length === 0) this.plan(i);
      this.cur = this.steps.shift() ?? { k: 'wait', sec: 0.5 };
      this.t = 0; this.fresh = true;
    }
    const out = this.run(i, this.cur);
    this.fresh = false;
    if (out.done) this.cur = null;
    return { x: this.x, z: this.z, yaw: this.yaw, a: out.a, act: out.act ?? this.chatter(i) };
  }

  /** 가까운 진짜 사람이 감정을 띄웠다 → 가끔 조금 뒤에 답한다(같은 감정이거나 반가운 감정) */
  hear(x: number, z: number, e: number) {
    if (Math.hypot(x - this.x, z - this.z) > A.hearM || this.rand() > this.p.social) return;
    this.reply = { at: this.clock + rr(this.rand, A.replySec), e: this.rand() < 0.6 ? e : pickOf(this.rand, [EM.heart, EM.thumbs, EM.laugh]) };
  }

  /** 하던 일이 없을 때 띄우는 감정: 답하기 > 가까운 사람에게 인사 > 가끔 혼자 */
  private chatter(i: BotIn): BotAct | undefined {
    if (this.reply && this.clock >= this.reply.at) { const e = this.reply.e; this.reply = null; return { t: 'emote', e }; }
    if (this.clock >= this.greetAt && i.humans.some((h) => Math.hypot(h.x - this.x, h.z - this.z) < A.greetM)) {
      this.greetAt = this.clock + rr(this.rand, A.greetGapSec);
      if (this.rand() < this.p.social) return { t: 'emote', e: pickOf(this.rand, [EM.thumbs, EM.paw, EM.heart]) };
    }
    if (this.clock >= this.chatAt) {
      this.chatAt = this.clock + rr(this.rand, A.chatSec) / (0.4 + this.p.social);
      return { t: 'emote', e: pickOf(this.rand, [EM.heart, EM.thumbs, EM.laugh, EM.paw, EM.star]) };
    }
    return undefined;
  }

  // ───────── 한 단계 진행
  private run(i: BotIn, s: Step): { done: boolean; a: Anim; act?: BotAct } {
    this.t += i.dt;
    switch (s.k) {
      case 'wait':
        if (s.look && this.rand() < i.dt * 0.7) this.yaw += (this.rand() - 0.5) * 2.2; // 두리번
        return { done: this.t >= s.sec, a: 0 };
      case 'face': this.yaw = Math.atan2(s.x - this.x, s.z - this.z); return { done: true, a: 0 };
      case 'act': return { done: this.t >= s.sec, a: s.act.t === 'tribute' ? 4 : 0, act: this.fresh ? s.act : undefined };
      case 'mine': {
        if (!i.oreUp(s.ore) || s.left <= 0) return { done: true, a: 0 }; // 깨졌다(내가 깼든 남이 깼든) · 그만 치기로 함
        this.yaw = Math.atan2(s.ox - this.x, s.oz - this.z);
        s.cd -= i.dt;
        if (s.cd > 0) return { done: false, a: 3 };
        s.cd = (A.swingSec + rr(this.rand, A.swingJitter) * (1.4 - 0.6 * this.p.skill)) * (i.fever ? RULES.fever.swingMul : 1); // 사람 손은 일정하지 않다 · 신바람이면 빠르게
        s.left--;
        return { done: false, a: 3, act: { t: 'hit', i: s.ore } };
      }
      case 'go': return this.walk(i, s);
    }
  }

  private walk(i: BotIn, s: { pts: Pt[]; run: boolean }): { done: boolean; a: Anim } {
    const p = s.pts[0];
    if (!p) return { done: true, a: 0 };
    const onTrack = Math.abs(trackNear(this.x, this.z)?.d ?? 99) < RULES.train.barrierDz + 1; // 선로 위에서는 멈칫하지 않고 건너간다
    if (this.pauseT > 0 && !onTrack) { this.pauseT -= i.dt; if (this.rand() < i.dt * 0.8) this.yaw += (this.rand() - 0.5) * 1.6; return { done: false, a: 0 }; }
    if (!this.rush && !onTrack && this.rand() < A.pauseChance * (1.3 - this.p.skill) * i.dt) { this.pauseT = rr(this.rand, A.pauseSec); return { done: false, a: 0 }; } // 멈칫
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
    const v = (s.run ? T.moveSpeed * T.runMul * A.runShare : T.moveSpeed) * this.speedK;
    const step = Math.min(d, v * i.dt);
    const nx = this.x + (dx / (d || 1)) * step, nz = this.z + (dz / (d || 1)) * step;
    if (trainWait(i.now, this.x, this.z, nx, nz, _face)) { // 닫혔거나 곧 닫힐 건널목 앞에서 기다림
      this.yaw = Math.atan2(_face.x - this.x, _face.z - this.z); return { done: false, a: 0 }; // 건널목 쪽을 봄(yaw = atan2(dx, dz))
    }
    if (zoneOf(nx, nz) === null) { s.pts.shift(); return { done: s.pts.length === 0, a: 0 }; } // 맵 밖이면 그 점은 포기
    this.x = nx; this.z = nz;
    if (d > 0.01) this.yaw = Math.atan2(dx, dz);
    if (d - step < 0.35) s.pts.shift();
    return { done: s.pts.length === 0, a: s.run ? 2 : 1 };
  }

  // ───────── 다음에 뭘 할지
  private go(to: Pt, off = 0.7): Step { return { k: 'go', pts: route({ x: this.x, z: this.z }, to, this.rand, off), run: this.rush || this.rand() < this.p.run }; }
  private react(): Step { return { k: 'wait', sec: rr(this.rand, this.p.react) * (this.rush ? 0.5 : 1), look: true }; }
  private jit(p: Pt, r: number): Pt { return { x: p.x + (this.rand() - 0.5) * 2 * r, z: p.z + (this.rand() - 0.5) * 2 * r }; }
  private say(e: number, sec: readonly [number, number]): Step { return { k: 'act', act: { t: 'emote', e }, sec: rr(this.rand, sec) }; }

  private plan(i: BotIn) {
    const mood = i.lead > A.leadEase ? A.easeMul : i.lead < A.leadPush ? A.pushMul : 1; // 앞서면 느긋 · 뒤지면 바짝
    const vein = this.chase(i);
    if (vein >= 0) return this.planVein(i, vein); // 반짝 광맥이 먼저
    if (i.churu > 0 && (i.churu >= this.p.carry || this.rush)) return this.planTribute(i);
    if (i.ore >= this.p.carry * T.churuPrice || (this.rush && i.ore >= T.churuPrice)) return this.planBuy();
    if (i.remainSec < A.lastTripSec) return this.planWatch(i); // 이제 캐러 가도 못 바친다 → 냥님 곁에서 응원
    if (!this.rush && this.rand() < this.p.idle * mood) this.planIdle(i);
    this.planMine(i);
  }

  /** 캘 광석 고르기: 값이 비쌀수록(솜씨만큼), 가까울수록. 진짜 사람이 캐고 있는 자리는 비켜 준다 */
  private planMine(i: BotIn) {
    const pos = MAP_POINTS.orePos;
    const from = i.zone === 'mine' ? { x: this.x, z: this.z } : N.door;
    const greed = A.greed[0] + this.p.skill * (A.greed[1] - A.greed[0]);
    const cand: [number, number][] = [];
    let total = 0;
    for (let k = 0; pos && k < pos.length; k++) {
      const [ox, oz] = pos[k];
      if (!i.oreUp(k) || i.humans.some((h) => Math.hypot(h.x - ox, h.z - oz) < A.yieldM)) continue;
      const w = Math.pow(T.ore.value[MAP_POINTS.ores[k]], greed) / (1 + Math.hypot(ox - from.x, oz - from.z) / A.nearM);
      cand.push([k, w]); total += w;
    }
    if (!pos || cand.length === 0) { this.steps.push({ k: 'wait', sec: rr(this.rand, [0.8, 2]), look: true }); return; } // 다 깨져 있으면 잠깐 기다림
    let x = this.rand() * total;
    const k = (cand.find((c) => (x -= c[1]) < 0) ?? cand[0])[0], [ox, oz] = pos[k];
    const dx = MINE_C.x - ox, dz = MINE_C.z - oz, len = Math.hypot(dx, dz) || 1;
    const stand = this.jit({ x: ox + (dx / len) * 1.3, z: oz + (dz / len) * 1.3 }, 0.3);
    if (i.zone === 'village' && this.rand() < (1 - this.p.skill) * A.lostChance) this.steps.push(this.go(this.jit(N.pick, 3)), this.react()); // 초보는 가끔 엉뚱한 데(곡괭이 상점 쪽)를 들른다
    const giveUp = this.rand() < (1 - this.p.skill) * A.quitChance; // 가끔 덜 캐고 떠남
    this.steps.push(this.react(), this.go(stand), { k: 'mine', ore: k, left: giveUp ? 1 : 12, cd: rr(this.rand, [0.15, 0.5]), ox, oz });
  }

  /** 쫓아갈 반짝 광맥 번호(-1 = 안 쫓음): 마지막 1분·막판 응원 때는 안 감, 진짜 사람이 그 광석 곁에 있으면 비켜 줌 */
  private chase(i: BotIn): number {
    const k = i.vein ?? -1, p = k >= 0 ? MAP_POINTS.orePos?.[k] : undefined;
    if (!p || this.rush || i.remainSec < A.lastTripSec) return -1;
    return i.humans.some((h) => Math.hypot(h.x - p[0], h.z - p[1]) < A.yieldM) ? -1 : k;
  }

  /** 반짝 광맥으로 달려가 캐기. 깨져 있으면(금방 다시 생김) 곁에서 잠깐 기다렸다 다시 */
  private planVein(i: BotIn, k: number) {
    const [ox, oz] = MAP_POINTS.orePos![k];
    const dx = MINE_C.x - ox, dz = MINE_C.z - oz, len = Math.hypot(dx, dz) || 1;
    const stand = { x: ox + (dx / len) * 1.3, z: oz + (dz / len) * 1.3 };
    if (Math.hypot(stand.x - this.x, stand.z - this.z) > 1.5) {
      this.steps.push({ k: 'wait', sec: rr(this.rand, this.p.react) * 0.5 }, { k: 'go', pts: route({ x: this.x, z: this.z }, this.jit(stand, 0.3), this.rand, 0.5), run: true });
    }
    if (!i.oreUp(k)) { this.steps.push({ k: 'wait', sec: 0.25 }); return; }
    this.steps.push({ k: 'mine', ore: k, left: 40, cd: rr(this.rand, [0.1, 0.3]), ox, oz });
  }

  private planBuy() {
    this.steps.push(this.react(), this.go(this.jit(N.shop, 1.2)), { k: 'wait', sec: rr(this.rand, [0.3, 1]) }, { k: 'act', act: { t: 'buy' }, sec: rr(this.rand, [0.4, 1]) });
  }

  private planTribute(i: BotIn) {
    const f = i.catFace;
    if (!f) { this.steps.push({ k: 'wait', sec: 2, look: true }); return; }
    const spot = () => this.jit({ x: f.x, z: f.z }, Math.min(1.2, f.r * 0.4));
    const cat = { k: 'face', x: MAP_POINTS.cat.x, z: MAP_POINTS.cat.z } as const;
    this.steps.push(this.react());
    if (i.outfit !== 'butler') {
      if (!this.suitKnown) { // 초보의 첫 실수: 정장 없이 냥님께 갔다가(서버가 거절) 어리둥절한 뒤 옷장으로
        this.suitKnown = true;
        this.steps.push(this.go(spot(), 0.4), cat, { k: 'act', act: { t: 'tribute', n: Math.min(i.churu, T.tributeMax) }, sec: rr(this.rand, [1, 1.8]) },
          { k: 'wait', sec: rr(this.rand, [0.8, 2]), look: true }, this.say(EM.wow, [0.6, 1.2]));
      }
      this.steps.push(this.go(this.jit(N.ward, 0.8)), { k: 'wait', sec: rr(this.rand, [0.3, 0.9]) }, { k: 'act', act: { t: 'outfit', o: 'butler' }, sec: rr(this.rand, [0.7, 1.2]) });
    }
    this.steps.push(this.go(spot(), 0.4), cat);
    for (let left = i.churu, k = 0; left > 0 && k < 10; k++) {
      const n = Math.min(left, T.tributeMax); // 사람은 보통 '전부'를 누른다
      left -= n;
      this.steps.push({ k: 'act', act: { t: 'tribute', n }, sec: rr(this.rand, [0.95, 1.5]) });
    }
    if (this.rand() < 0.2 + this.p.social * 0.4) this.steps.push(this.say(pickOf(this.rand, [EM.heart, EM.paw, EM.star]), [0.6, 1.5]));
    if (!this.rush && this.rand() < this.p.idle * 2) this.steps.push({ k: 'wait', sec: rr(this.rand, [2, 5]) }); // 냥님이 먹는 걸 잠깐 구경
  }

  /** 딴짓: 제자리에서 두리번 · 냥님 구경 · 가까운 사람 곁에 가서 인사 */
  private planIdle(i: BotIn) {
    const r = this.rand();
    const human = i.humans.find((h) => Math.hypot(h.x - this.x, h.z - this.z) < 30);
    if (r < 0.6) this.steps.push({ k: 'wait', sec: rr(this.rand, [2, 6]), look: true });
    else if (r < 0.85 && i.zone === 'village') this.planWatch(i);
    else if (human && this.rand() < this.p.social) this.steps.push(this.react(), this.go(this.jit(human, 3)), this.say(pickOf(this.rand, [EM.thumbs, EM.clap, EM.heart]), [1.5, 4]));
    else this.steps.push({ k: 'wait', sec: rr(this.rand, [1.5, 4]), look: true });
  }

  /** 앞마당에서 냥님 구경(판 끝 무렵엔 응원) */
  private planWatch(i: BotIn) {
    const z = i.catFace ? i.catFace.z + 3 + this.rand() * 4 : -15.5;
    this.steps.push(this.react(), this.go(this.jit({ x: 0, z }, 4)), { k: 'face', x: MAP_POINTS.cat.x, z: MAP_POINTS.cat.z }, { k: 'wait', sec: rr(this.rand, [3, 8]) });
    if (this.rand() < this.p.social) this.steps.push(this.say(pickOf(this.rand, [EM.clap, EM.star, EM.heart, EM.wow]), [1, 3]));
  }
}
