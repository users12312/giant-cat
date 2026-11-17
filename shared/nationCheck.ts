// 서버가 폰 값을 믿지 않고 자르는 식(순수, 서버·시험이 같이 씀): 꼬리 뺏기 판 하나 · 오르기 그럴듯함. (층 계산 layerOf 는 shared/nationApi.ts)
// 숫자는 RULES.nation(shared/rules/nation.ts) + 판 길이·조종·코스는 RULES.tailTag·RULES.climb·shared/climbCourse.ts 에서 계산.
import { RULES } from './rules';
import { HOLDS, ALL, GOAL, restOf } from './climbCourse';
import { nationalGain } from './tailTag';

const N = RULES.nation;

// ───────── 꼬리 뺏기 판 하나

export interface MatchClaim { steals: number; delivers: number; golds: number; win: boolean | null; score: [number, number] }
const T = RULES.tailTag;
/** 한 사람이 한 판에 할 수 있는 뺏기 최대(덮치기 간격으로 계산) */
export const STEAL_MAX = Math.floor(T.roundSec / T.lungeCd) + 1;
/** 판과 판 사이 최소 초 */
export const MATCH_GAP_SEC = T.roundSec * N.match.gapMul;

const intIn = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/** 판 결과 모양·그럴듯함 검사. 틀리면 이유 글, 맞으면 정리된 값 + 전국 고양이 몫 */
export function checkMatch(raw: unknown): { ok: true; m: MatchClaim; gain: number } | { ok: false; why: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, why: 'shape' };
  const o = raw as Record<string, unknown>;
  const steals = intIn(o.steals, 0, STEAL_MAX), delivers = intIn(o.delivers, 0, STEAL_MAX), golds = intIn(o.golds ?? 0, 0, 1);
  if (steals === null || delivers === null || golds === null) return { ok: false, why: 'range' };
  if (golds > delivers) return { ok: false, why: 'gold' };
  const win = o.win === true ? true : o.win === false ? false : o.win === null ? null : undefined;
  if (win === undefined) return { ok: false, why: 'shape' };
  const sc = Array.isArray(o.score) ? o.score : null;
  const a = sc ? intIn(sc[0], 0, N.match.teamScoreMax) : null, b = sc ? intIn(sc[1], 0, N.match.teamScoreMax) : null;
  if (a === null || b === null) return { ok: false, why: 'score' };
  // 이김·비김이 점수와 맞아야 하고, 내가 넘긴 꼬리(황금은 goldScore 점)는 우리 팀 점수 안이어야 한다
  if ((win === true) !== a > b || (win === null) !== (a === b)) return { ok: false, why: 'win' };
  if (delivers - golds + golds * T.goldScore > a) return { ok: false, why: 'mine' };
  return { ok: true, m: { steals, delivers, golds, win, score: [a, b] }, gain: Math.round(nationalGain([a, b])) };
}

// ───────── 통(버킷): 몰아 보내기 cap 개까지, 다 쓰면 gapSec 마다 1개씩 다시 참

export type Bucket = [tokens: number, at: number];
/** 하나 꺼냄. 없으면 null(너무 잦음) */
export function takeToken(b: Bucket | undefined, now: number, gapSec: number, cap: number): Bucket | null {
  const [t0, at] = b ?? [cap, now];
  const t = Math.min(cap, t0 + Math.max(0, now - at) / (gapSec * 1000));
  return t >= 1 ? [t - 1, now] : null;
}
/** 낚시 한 마리 최소 간격(초) */
export const FISH_GAP_SEC = RULES.fish.waitSec[0] + RULES.fish.castGapSec;

// ───────── 오르기

const M = RULES.climb.move, C = N.climb;
/** 조종으로 낼 수 있는 최고 속도(봐주기 포함): 위로(점프 최고 높이 ÷ 오르는 시간, 점프로 안 닿는 높이) · 옆으로 */
const JUMP_H = (M.jumpV * M.jumpV) / (2 * M.gravity);
const RISE = (JUMP_H / (M.jumpV / M.gravity)) * C.speedSlack, RUN = M.speed * C.speedSlack;

export interface ClimbLimits {
  /** 층 L(1~5)의 첫 발판 높이 · 그 층 가장 높은 발판 높이 · 귀끝 높이 */
  startY: number[]; topY: number[]; goalY: number;
  /** 층 L 에 처음 닿기까지(앞 층 첫 발판에서) 최소 초 · 귀끝(5층 첫 발판에서) 최소 초 */
  minSec: number[]; topSec: number;
  /** 시작에서 발판 i 까지 최소 초(옆길 선물용) */
  reachSec: (i: number) => number;
}
let lim: ClimbLimits | null = null;
/** 코스(쉬는 자세 발판 자리)와 조종 숫자로 층마다 최소 시간을 계산(한 번만). 발판 사이 = max(점프 한 번 나는 시간 ÷ 봐주기, 옆 거리 ÷ 옆 속도) */
export function climbLimits(): ClimbLimits {
  if (lim) return lim;
  const P = ALL.map((d) => restOf(d.bone, d.off));
  const seg = (a: readonly number[] | null, b: readonly number[], ra: number, rb: number) => {
    const ax = a ? a[0] : 16, ay = a ? a[1] : 0, az = a ? a[2] : 45; // 시작 풀밭(climbCourse START)
    const dy = b[1] - ay, dh = Math.max(0, Math.hypot(b[0] - ax, b[2] - az) - ra - rb - M.ledge);
    if (dy <= M.stepUp) return dh / RUN; // 걸어서(턱 오르기)
    if (dy >= JUMP_H) return Math.max(dy / RISE, dh / RUN); // 점프로 안 닿음(움직이는 발판을 탐)
    // 한쪽 발판은 내려오면서만 닿음: 꼭대기까지 오르는 시간 + 꼭대기에서 dy 까지 떨어지는 시간(내려올 때 중력 × fallMul)
    const fly = M.jumpV / M.gravity + Math.sqrt((2 * (JUMP_H - dy)) / (M.gravity * M.fallMul));
    return Math.max(fly / C.speedSlack, dh / RUN);
  };
  const t: number[] = []; // 시작에서 본길 발판 i 까지
  HOLDS.forEach((h, i) => { t[i] = (i ? t[i - 1] : 0) + seg(i ? P[i - 1] : null, P[i], i ? HOLDS[i - 1].r : 0, h.r); });
  const first = [1, 2, 3, 4, 5].map((L) => HOLDS.findIndex((h) => h.layer === L));
  const startY = first.map((i) => P[i][1]);
  const topY = [1, 2, 3, 4, 5].map((L) => Math.max(...HOLDS.map((h, i) => (h.layer === L ? P[i][1] : -1))));
  const minSec = first.map((i, k) => (k === 0 ? 0 : Math.max(0, t[i] - t[first[k - 1]] - C.lagSec)));
  const topSec = Math.max(0, t[GOAL] - t[first[4]] - C.lagSec);
  const reachSec = (i: number) => {
    if (i < HOLDS.length) return t[i];
    let s = 0, j = i; // 옆길: from 을 따라 본길까지 거슬러 감
    for (let n = 0; n < 20 && j >= HOLDS.length; n++) {
      const d = ALL[j], k = ALL.findIndex((h) => h.id === d.from);
      if (k < 0) break;
      s += seg(P[k], P[j], ALL[k].r, d.r); j = k;
    }
    return (j < HOLDS.length ? t[j] : 0) + s;
  };
  return (lim = { startY, topY, goalY: P[GOAL][1], minSec, topSec, reachSec });
}

/** 서버가 기억하는 이번 오르기 판(폰이 페이지를 열 때마다 새 번호) */
export interface ClimbRun { id: string; t0: number; layer: number; at: number; topped: boolean; got: number[] }
export interface ClimbVerdict {
  /** 받아들인 것만 남긴 사건(빈 칸 = 버림) */
  e: { height?: number; layer?: number; top?: boolean; time?: number; gift?: number };
  run: ClimbRun;
  /** 이번에 꼭대기에 닿은 층(1~5, 개척자 판정) · 전국 고양이 몫 · 버린 이유 */
  topped: number | null; pts: number; why: string[];
}

/**
 * 오르기 사건 하나를 이번 판 기록(run)과 서버 시각(now ms)으로 검사. 층은 차례대로만(1 → 2 → … → 5 → 귀끝), 층 사이는 최소 시간 이상,
 * 같은 판에서 낮은 층이 다시 오면 다시 오르기(처음 층부터 시간이 다시 걸려야 함). 높이는 지금 층 위로 점프 한 번 + 여유까지만.
 */
export function checkClimb(runIn: ClimbRun, raw: Record<string, unknown>, now: number): ClimbVerdict {
  const L = climbLimits(), run: ClimbRun = { ...runIn, got: [...runIn.got] }, why: string[] = [], e: ClimbVerdict['e'] = {};
  let topped: number | null = null, pts = 0;
  const sec = (from: number) => (now - from) / 1000;
  const layer = intIn(raw.layer, 2, 5);
  if (raw.layer !== undefined) {
    if (layer === null) why.push('layer-shape');
    else if (layer === run.layer + 1 && sec(run.at) >= L.minSec[layer - 1]) {
      run.layer = layer; run.at = now; run.topped = false; e.layer = layer; topped = layer - 1;
      if (!run.got.includes(layer)) { run.got.push(layer); pts += (L.startY[layer - 1] - L.startY[layer - 2]) * C.perM; }
    } else if (layer === 2 && run.layer >= 2 && sec(run.at) >= L.minSec[1]) { // 같은 판에서 다시 오르기
      run.layer = 2; run.at = now; run.topped = false; e.layer = 2; topped = 1;
    } else why.push(layer > run.layer + 1 ? 'layer-skip' : 'layer-fast');
  }
  if (raw.top === true) {
    if (run.layer === 5 && !run.topped && sec(run.at) >= L.topSec) {
      run.topped = true; e.top = true; topped = 5;
      if (!run.got.includes(6)) { run.got.push(6); pts += (L.goalY - L.startY[4]) * C.perM; }
      const tm = raw.time;
      const serverSec = sec(run.t0);
      if (typeof tm === 'number' && Number.isFinite(tm) && tm > 0) e.time = Math.max(tm, Math.min(serverSec, L.minSec.reduce((a, b) => a + b, 0) + L.topSec)); // 걸린 시간: 폰 값이 계산한 최소보다 짧으면 최소로
    } else why.push(run.layer < 5 ? 'top-early' : run.topped ? 'top-again' : 'top-fast');
  }
  if (raw.gift !== undefined) {
    const g = intIn(raw.gift, 0, ALL.length - 1);
    if (g === null || ALL[g].kind !== 'gift') why.push('gift-shape');
    else if (run.layer < ALL[g].layer || sec(run.t0) < L.reachSec(g) - C.lagSec) why.push('gift-fast');
    else e.gift = g;
  }
  if (raw.height !== undefined) {
    const h = raw.height;
    const cap = Math.min(L.goalY + C.heightSlack, L.topY[run.layer - 1] + JUMP_H + C.heightSlack);
    if (typeof h !== 'number' || !Number.isFinite(h) || h < 0) why.push('height-shape');
    else if (h > cap) why.push('height-high');
    else e.height = h;
  }
  return { e, run, topped, pts: Math.round(pts), why };
}

/** 새 오르기 판 */
export const newClimbRun = (id: string, now: number): ClimbRun => ({ id, t0: now, layer: 1, at: now, topped: false, got: [] });
