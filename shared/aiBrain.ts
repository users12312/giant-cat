// AI 플레이어 한 명의 두뇌(순수 계산, 화면·서버 부품 없음 → 서버 방에서 돌고 시험도 쉽다).
// 강화학습 대신 '성격 + 사람 같은 습관 규칙': 같은 씨앗(seed)이면 같은 행동. 숫자는 shared/rules.ts ai 표.
// 하는 일: 광산에서 캐기 → 가게에서 츄르 사기 → 옷장에서 정장 → 냥님께 조공, 사이사이 구경·쉬기·돌아다니기·감정 표현.
// 습관: 반응 지연·멈칫·두리번, 길을 살짝 휘게, 덜렁이의 헛걸음, 광석 덜 캐고 떠남, 기차 기다리기, 진짜 사람 곁에 가 보기.
import { RULES } from './rules';
import { MAP_POINTS, zoneOf } from './mapPoints';
import { trainAt, trainBlocked } from './train';
import type { Anim, OutfitId, ZoneId } from './protocol';

const A = RULES.ai, T = RULES.town;
export type AiType = typeof A.types[number];
export interface Pt { x: number; z: number }

// ───────── 길 그래프(마을 길·광산 길목). 직선으로 가면 집·분수·굴 벽을 뚫으므로 길목 점을 거친다
const N: Record<string, Pt> = {
  north: { x: 0, z: -12.5 }, dais: { x: 0, z: -24 }, ward: { x: 8.2, z: -9 },
  pn: { x: 0, z: 3 }, pw: { x: -5.4, z: 11 }, pe: { x: 5.4, z: 11 }, ps: { x: 0, z: 19 },
  d: { x: 0, z: 23 }, shop: { x: 17, z: 12.5 }, e: { x: 0, z: 31 }, f: { x: 0, z: 43 }, pick: { x: -14, z: 37.5 },
  g: { x: -19.8, z: 17.6 }, front: { x: -26, z: 17.6 }, door: { x: -30.8, z: 17.6 }, tend: { x: -66.8, z: 17.6 },
  gate: { x: 0, z: 57 }, gateS: { x: 0, z: 64.4 }, bench: { x: -9, z: 13 }, bench2: { x: 9, z: 13 },
};
const E: [string, string][] = [
  ['north', 'dais'], ['north', 'ward'], ['north', 'pn'], ['pn', 'pw'], ['pn', 'pe'], ['pw', 'ps'], ['pe', 'ps'], ['ps', 'd'],
  ['d', 'shop'], ['d', 'e'], ['e', 'f'], ['e', 'g'], ['g', 'front'], ['front', 'door'], ['door', 'tend'], ['f', 'pick'], ['f', 'gate'], ['gate', 'gateS'],
  ['pw', 'bench'], ['pe', 'bench2'],
];
const ADJ = new Map<string, [string, number][]>();
for (const [a, b] of E) {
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
    // 이미 그 점에 거의 와 있으면 건너뜀
    if (Math.hypot(p.x - from.x, p.z - from.z) < 1.2 && out.length === 0) continue;
    out.push({ x: p.x + (rand() - 0.5) * 2 * off, z: p.z + (rand() - 0.5) * 2 * off });
  }
  out.push(to);
  return out;
}

// ───────── 입출력
export type BotAct = { t: 'hit'; i: number } | { t: 'buy' } | { t: 'tribute'; n: number } | { t: 'outfit'; o: OutfitId } | { t: 'emote'; e: number };
export interface BotIn {
  now: number; dt: number; x: number; z: number; zone: ZoneId; outfit: OutfitId;
  ore: number; churu: number; catFace: { x: number; z: number; r: number } | null; // null = 조공 자리 계산 불가
  oreUp: (i: number) => boolean; // 광석이 지금 살아 있나
  humans: Pt[]; // 진짜 사람들의 자리(구경꾼이 가 보는 용)
}
export interface BotOut { x: number; z: number; yaw: number; a: Anim; act?: BotAct }

type Step =
  | { k: 'wait'; sec: number; look?: boolean }
  | { k: 'go'; pts: Pt[]; run: boolean }
  | { k: 'mine'; ore: number; hits: number; cd: number; ox: number; oz: number }
  | { k: 'act'; act: BotAct; sec: number }
  | { k: 'face'; x: number; z: number };

const rr = (r: () => number, [a, b]: readonly [number, number]) => a + r() * (b - a);
const MINE_C = { x: -30.8 - 49.5, z: 17.6 }; // 동굴 가운데(세계)

export function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Brain {
  x: number; z: number; yaw = 0;
  private rand: () => number;
  private steps: Step[] = [];
  private cur: Step | null = null;
  private t = 0; // 지금 단계에서 지난 초
  private emoteIn: number;
  private buyAt: number; private tribAt: number;
  private oresLeft = 0; // 이번에 더 캐고 싶은 광석 수
  private speed: number; private pauseT = 0; private runNow = false;

  constructor(readonly type: AiType, seed: number, start: Pt) {
    this.rand = makeRng(seed);
    this.x = start.x; this.z = start.z;
    this.emoteIn = rr(this.rand, type.emote);
    this.buyAt = Math.round(rr(this.rand, A.buyAt)); this.tribAt = Math.round(rr(this.rand, A.tributeAt));
    this.speed = rr(this.rand, A.walk);
    this.steps.push({ k: 'wait', sec: rr(this.rand, [0.5, 4]), look: true });
  }

  tick(i: BotIn): BotOut {
    this.x = i.x; this.z = i.z; // 서버가 정한 자리를 따름(서버가 되돌렸어도 이어서)
    this.emoteIn -= i.dt;
    let act: BotAct | undefined;
    if (this.emoteIn <= 0) { this.emoteIn = rr(this.rand, this.type.emote); act = { t: 'emote', e: Math.floor(this.rand() * 8) }; }
    if (!this.cur) { this.cur = this.steps.shift() ?? this.plan(i); this.t = 0; }
    const out = this.run(i, this.cur);
    if (out.done) this.cur = null;
    return { x: this.x, z: this.z, yaw: this.yaw, a: out.a, act: out.act ?? act };
  }

  // ───────── 한 단계 진행
  private run(i: BotIn, s: Step): { done: boolean; a: Anim; act?: BotAct } {
    this.t += i.dt;
    switch (s.k) {
      case 'wait': {
        if (s.look && this.rand() < i.dt * 0.7) this.yaw += (this.rand() - 0.5) * 2.2; // 두리번
        return { done: this.t >= s.sec, a: 0 };
      }
      case 'face': { this.yaw = Math.atan2(s.x - this.x, s.z - this.z); return { done: true, a: 0 }; }
      case 'act': return { done: this.t >= s.sec, a: s.act.t === 'tribute' ? 4 : 0, act: this.t === i.dt ? s.act : undefined }; // 첫 틱에 한 번만
      case 'mine': {
        if (!i.oreUp(s.ore) || s.hits <= 0) return { done: true, a: 0 };
        this.yaw = Math.atan2(s.ox - this.x, s.oz - this.z);
        s.cd -= i.dt;
        if (s.cd > 0) return { done: false, a: 3 };
        s.cd = 0.55 + this.rand() * 0.25; s.hits--;
        return { done: false, a: 3, act: { t: 'hit', i: s.ore } };
      }
      case 'go': return this.walk(i, s);
    }
  }

  private walk(i: BotIn, s: { pts: Pt[]; run: boolean }): { done: boolean; a: Anim } {
    const p = s.pts[0];
    if (!p) return { done: true, a: 0 };
    if (this.pauseT > 0) { this.pauseT -= i.dt; if (this.rand() < i.dt * 0.8) this.yaw += (this.rand() - 0.5) * 1.6; return { done: false, a: 0 }; }
    if (this.rand() < A.pauseChance * i.dt) { this.pauseT = rr(this.rand, A.pauseSec); return { done: false, a: 0 }; } // 멈칫
    const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
    const v = s.run ? T.moveSpeed * T.runMul * (this.type.runShare > 0 ? A.runShare : 0.8) : this.speed;
    const step = Math.min(d, v * i.dt);
    const nx = this.x + (dx / (d || 1)) * step, nz = this.z + (dz / (d || 1)) * step;
    if (trainBlocked(i.now, nx, nz, 2.2) || (trainAt(i.now).alarm && Math.abs(nz - RULES.train.z) < 3.2 && Math.abs(nx) < 3.4)) { // 기차·차단기 앞에서 기다림
      this.yaw = Math.atan2(RULES.train.z - this.z, 0); return { done: false, a: 0 };
    }
    if (zoneOf(nx, nz) === null) { s.pts.shift(); return { done: s.pts.length === 0, a: 0 }; } // 맵 밖이면 그 점은 포기
    this.x = nx; this.z = nz;
    if (d > 0.01) this.yaw = Math.atan2(dx, dz);
    if (d - step < 0.35) s.pts.shift();
    return { done: s.pts.length === 0, a: s.run ? 2 : 1 };
  }

  // ───────── 다음에 뭘 할지
  private go(to: Pt, run = this.rand() < this.type.runShare, off = 0.7): Step { return { k: 'go', pts: route({ x: this.x, z: this.z }, to, this.rand, off), run }; }
  private react(): Step { return { k: 'wait', sec: rr(this.rand, A.reactSec), look: true }; }
  private jit = (p: Pt, r: number): Pt => ({ x: p.x + (this.rand() - 0.5) * 2 * r, z: p.z + (this.rand() - 0.5) * 2 * r });

  private plan(i: BotIn): Step {
    const r = this.rand();
    this.steps.length = 0;
    if (i.churu >= this.tribAt && i.catFace && r < 0.9) this.planTribute(i);
    else if (i.ore >= this.buyAt && r < 0.85) this.planBuy();
    else if (this.oresLeft > 0 && i.zone === 'mine') this.planMine(i);
    else {
      const w = this.type.w, tr = trainAt(i.now);
      const train = tr.untilSec < 30 && tr.untilSec > 4 ? 5 : 0; // 기차가 곧 오면 구경하러
      const total = w.mine + w.wander + w.rest + w.watch + train;
      let x = this.rand() * total;
      if ((x -= w.mine) < 0) this.planMine(i);
      else if ((x -= w.wander) < 0) this.planWander(i);
      else if ((x -= w.rest) < 0) this.planRest();
      else if ((x -= w.watch) < 0) this.planWatch(i);
      else this.planTrain();
    }
    this.steps.push({ k: 'wait', sec: rr(this.rand, this.type.rest) * (0.4 + this.rand() * 0.6), look: true });
    return this.steps.shift() ?? { k: 'wait', sec: 1 };
  }

  private planMine(i: BotIn) {
    const alive = MAP_POINTS.ores.map((_, k) => k).filter((k) => i.oreUp(k));
    if (!MAP_POINTS.orePos || alive.length <= A.keepOres) return this.planWander(i); // 사람 몫으로 광석을 남겨 둠
    if (this.oresLeft <= 0) this.oresLeft = 2 + Math.floor(this.rand() * 5);
    // 덜렁이는 가끔 엉뚱한 곳(가게 쪽)으로 갔다가 되돌아옴
    if (this.rand() < this.type.klutz && i.zone === 'village') this.steps.push(this.go(this.jit(N.pick, 3)), this.react());
    const k = alive[Math.floor(this.rand() * alive.length)], p = MAP_POINTS.orePos[k];
    const dx = MINE_C.x - p[0], dz = MINE_C.z - p[1], len = Math.hypot(dx, dz) || 1;
    const stand = { x: p[0] + (dx / len) * 1.3, z: p[1] + (dz / len) * 1.3 };
    this.steps.push(this.react(), this.go(stand, false), { k: 'mine', ore: k, hits: this.rand() < A.mineMistake ? 1 : 6, cd: 0.3, ox: p[0], oz: p[1] });
    this.oresLeft--;
    if (this.oresLeft > 0) this.steps.push({ k: 'wait', sec: rr(this.rand, [0.4, 1.5]), look: true }); // 다음 plan 에서 이어서 캠
  }

  private planBuy() {
    this.steps.push(this.react(), this.go(this.jit(N.shop, 1.2)), { k: 'wait', sec: rr(this.rand, [0.4, 1]) }, { k: 'act', act: { t: 'buy' }, sec: rr(this.rand, [0.8, 1.8]) });
  }

  private planTribute(i: BotIn) {
    const f = i.catFace!;
    this.steps.push(this.react());
    if (i.outfit !== 'butler') this.steps.push(this.go(this.jit(N.ward, 0.8)), { k: 'wait', sec: 0.5 }, { k: 'act', act: { t: 'outfit', o: 'butler' }, sec: 1.2 });
    const spot = this.jit({ x: f.x, z: f.z }, Math.min(1.2, f.r * 0.4));
    this.steps.push(this.go(spot, false, 0.4), { k: 'face', x: MAP_POINTS.cat.x, z: MAP_POINTS.cat.z });
    let left = i.churu;
    for (let k = 0; k < 6 && left > 0; k++) {
      const n = Math.min(left, T.tributeMax, 1 + Math.floor(this.rand() * T.tributeMax));
      left -= n;
      this.steps.push({ k: 'act', act: { t: 'tribute', n }, sec: rr(this.rand, [1, 2.4]) });
    }
    this.steps.push({ k: 'act', act: { t: 'emote', e: this.rand() < 0.5 ? 0 : 7 }, sec: rr(this.rand, [1, 3]) });
  }

  private planWander(i: BotIn) {
    const spots = [N.pw, N.pe, N.bench, N.bench2, N.ps, N.pn, N.pick, N.f, N.ward];
    const to = this.jit(spots[Math.floor(this.rand() * spots.length)], 2);
    this.steps.push(this.react(), this.go(to));
    void i;
  }

  private planRest() {
    const b = this.rand() < 0.5 ? N.bench : N.bench2;
    this.steps.push(this.react(), this.go(this.jit(b, 0.6), false), { k: 'wait', sec: rr(this.rand, [8, 30]), look: true });
  }

  /** 앞마당에서 냥님 구경(덕후는 오래, 이모티콘). 진짜 사람이 가까이 있으면 가끔 그 곁으로 */
  private planWatch(i: BotIn) {
    const human = i.humans.find((h) => Math.hypot(h.x - this.x, h.z - this.z) < 30);
    if (human && this.rand() < A.followChance) {
      this.steps.push(this.react(), this.go(this.jit(human, 3.5), false), { k: 'act', act: { t: 'emote', e: this.rand() < 0.5 ? 1 : 5 }, sec: rr(this.rand, [3, 8]) });
      return;
    }
    const spot = this.jit({ x: 0, z: -15.5 }, 4);
    const sec = this.type.id === 'fan' ? rr(this.rand, [20, 70]) : rr(this.rand, [6, 22]);
    this.steps.push(this.react(), this.go(spot, false), { k: 'face', x: MAP_POINTS.cat.x, z: MAP_POINTS.cat.z }, { k: 'wait', sec });
  }

  /** 철길 가까이에서 기차 구경 */
  private planTrain() {
    this.steps.push(this.react(), this.go(this.jit({ x: this.rand() < 0.5 ? 5.5 : -5.5, z: 57.5 }, 1), false), { k: 'wait', sec: rr(this.rand, [10, 30]), look: true });
  }
}
