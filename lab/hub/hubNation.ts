// 전국 고양이 값(광장 띠·기록판·자람 순간). 숫자는 rules.hub.nation(층 문턱)·catSize(보이는 크기)·rules.nation(서버).
// 두 가지 길:
//   ① 혼자(VITE_ONLINE 이 아님): 이 브라우저에 쌓는 흉내 값(처음 startPts 에서 시작, 꼬리 뺏기 결과의 성장 몫을 더함) — 예전 그대로.
//   ② 온라인: 서버 GET /nation(고양이 서버 CatDO 시즌 값)을 처음에 읽고 30~60초(무작위)마다 다시 읽는다. 폰은 더하지 않는다
//      (꼬리 뺏기·오르기 몫은 서버가 판 결과를 받아 상한을 자른 뒤 더함). addNation 은 돌아온 장면용으로 잠깐 먼저 보여 줄 뿐, 다음 읽기에서 서버 값으로.
import { RULES } from '../../shared/rules';
import { layerOf, type NationInfo } from '../../shared/nationApi';
import type { Nick } from '../../shared/protocol';
import { ONLINE, fetchNation } from '../../src/net/progressApi';

const N = RULES.hub.nation, KEY = 'gc-nation-v0', SRV = 'gc-nation-srv-v1', BACK = 'gc-hub-back';

export interface NationView {
  pts: number; // 쌓인 성장 몫
  layer: number; // 지금 층(1~5)
  name: string; nextName: string | null; // 지금 층 이름 · 다음 층 이름(마지막이면 null)
  have: number; need: number; frac: number; // 이 층 안에서 쌓인 양 · 다음 층까지 필요한 양 · 비율
  size: number; // 보이는 크기(배)
  season: number;
  /** 온라인: 이번 시즌 층(1~5) 꼭대기 개척자 별명 · 지난 시즌(최근 것부터) */
  pioneers?: Record<string, Nick[]>;
  history?: NationInfo['history'];
}

let pts: number = N.startPts, info: NationInfo | null = null;
if (ONLINE) {
  try { const o = JSON.parse(localStorage.getItem(SRV) ?? 'null') as NationInfo | null; if (o && typeof o.pts === 'number' && Array.isArray(o.th)) info = o; } catch { /* 없음 */ }
  pts = info ? info.pts : RULES.nation.seasonStart;
} else {
  try { const v = Number(localStorage.getItem(KEY)); if (Number.isFinite(v) && v > 0) pts = Math.floor(v); } catch { /* 처음 값 */ }
}

export function nationView(p = pts): NationView {
  const th = info?.th ?? N.layers, names = RULES.hub.layerNames;
  const l = layerOf(p, th), i = l.layer - 1;
  const [s0, s1] = RULES.hub.catSize;
  return { pts: p, layer: l.layer, name: names[i], nextName: l.last ? null : names[i + 1], have: l.have, need: l.need, frac: l.frac,
    size: s0 + (s1 - s0) * Math.min(1, (i + l.frac) / (th.length - 1)), season: info?.season ?? 1,
    pioneers: info?.pioneers, history: info?.history };
}

/** 판 하나만큼 자람(꼬리 뺏기 결과 nationalGain). 온라인은 먼저 보여 주기만(서버가 이미 더함, 다음 읽기에서 맞춤) */
export function addNation(gain: number): NationView {
  pts += Math.max(0, Math.round(gain));
  if (!ONLINE) try { localStorage.setItem(KEY, String(pts)); } catch { /* 이번 접속만 */ }
  return nationView();
}

const subs = new Set<(v: NationView) => void>();
/** 온라인: 서버 값이 새로 올 때마다(시즌 넘김 포함). 돌려준 함수로 끊음. 혼자 모드는 부르지 않음 */
export function onNation(f: (v: NationView) => void): () => void { subs.add(f); return () => subs.delete(f); }

async function poll() {
  const got = await fetchNation();
  if (got) {
    info = got; pts = got.pts;
    try { localStorage.setItem(SRV, JSON.stringify(got)); } catch { /* 이번 접속만 */ }
    const v = nationView(); for (const f of subs) f(v);
  }
  const [a, b] = RULES.nation.poll;
  setTimeout(() => void poll(), (a + Math.random() * (b - a)) * 1000);
}
if (ONLINE) void poll();

/** 꼬리 뺏기가 끝나고 광장으로 돌아올 때 남긴 값(한 번 읽으면 지움): 이번 판 성장 몫·이김 */
export function takeBack(): { gain: number; win: boolean | null } | null {
  try {
    const raw = sessionStorage.getItem(BACK); sessionStorage.removeItem(BACK);
    const o = raw ? (JSON.parse(raw) as { gain?: unknown; win?: unknown }) : null;
    if (!o || typeof o.gain !== 'number' || !Number.isFinite(o.gain)) return null;
    return { gain: Math.max(0, Math.min(5000, o.gain)), win: typeof o.win === 'boolean' ? o.win : null };
  } catch { return null; }
}
/** 꼬리 뺏기 쪽에서: 광장으로 돌아가기 전에 이번 판 값을 남김 */
export function leaveBack(gain: number, win: boolean | null) {
  try { sessionStorage.setItem(BACK, JSON.stringify({ gain, win })); } catch { /* 없음 */ }
}
