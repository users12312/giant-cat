// 전국 고양이 값(광장 띠·기록판·자람 순간). 숫자는 rules.hub.nation(층 문턱)·catSize(보이는 크기).
// TODO server: 지금은 이 브라우저에 쌓는 흉내 값이다(처음 startPts 에서 시작, 꼬리 뺏기 결과의 성장 몫을 더함).
//   서버를 붙이면 이 파일의 load·add 만 바꾼다: 서버 CatDO(전국 합계)가 알려 준 값을 그대로 쓰고, 폰은 더하지 않는다(CLAUDE.md "숫자는 서버가 계산").
import { RULES } from '../../shared/rules';

const N = RULES.hub.nation, KEY = 'gc-nation-v0', BACK = 'gc-hub-back';

export interface NationView {
  pts: number; // 쌓인 성장 몫
  layer: number; // 지금 층(1~5)
  name: string; nextName: string | null; // 지금 층 이름 · 다음 층 이름(마지막이면 null)
  have: number; need: number; frac: number; // 이 층 안에서 쌓인 양 · 다음 층까지 필요한 양 · 비율
  size: number; // 보이는 크기(배)
  season: number;
}

let pts: number = N.startPts;
try { const v = Number(localStorage.getItem(KEY)); if (Number.isFinite(v) && v > 0) pts = Math.floor(v); } catch { /* 처음 값 */ }

export function nationView(p = pts): NationView {
  const L = N.layers, names = RULES.hub.layerNames;
  let i = 0; while (i + 1 < L.length && p >= L[i + 1]) i++;
  const last = i + 1 >= L.length, lo = L[i], hi = last ? lo : L[i + 1];
  const frac = last ? 1 : (p - lo) / (hi - lo);
  const [s0, s1] = RULES.hub.catSize;
  return { pts: p, layer: i + 1, name: names[i], nextName: last ? null : names[i + 1], have: p - lo, need: hi - lo, frac,
    size: s0 + (s1 - s0) * Math.min(1, (i + frac) / (L.length - 1)), season: 1 };
}

/** 판 하나만큼 자람(꼬리 뺏기 결과 nationalGain). TODO server: 서버 값으로 바꿈 */
export function addNation(gain: number): NationView {
  pts += Math.max(0, Math.round(gain));
  try { localStorage.setItem(KEY, String(pts)); } catch { /* 이번 접속만 */ }
  return nationView();
}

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
