// 판이 끝나도 남는 기록: 최고 등급(S~C). 이 브라우저(localStorage)에만 둠 — 저장이 막히거나 값이 깨져도 게임은 그대로(try/catch, 깨진 값은 버림).
// 쓰는 곳: lab/market/marketCard.ts(등급이 나올 때 저장) · lab/quick/quickTitle.ts(시작 화면 칩). 숫자 shared/rules/records.ts.
import { RECORDS_RULES } from '../../shared/rules/records';

const B = RECORDS_RULES.best;

/** 저장된 최고 등급(없거나 깨졌으면 null — 깨진 값은 지움) */
export function bestGrade(): string | null {
  let raw: string | null = null;
  try { raw = localStorage.getItem(B.key); } catch { return null; }
  if (raw === null) return null;
  if (raw.length <= B.maxChars && B.order.includes(raw)) return raw;
  try { localStorage.removeItem(B.key); } catch { /* 막혀도 그대로 */ }
  return null;
}

/** 이번 등급이 더 높으면 저장 */
export function saveGrade(g: string) {
  if (!B.order.includes(g)) return;
  const cur = bestGrade();
  if (cur !== null && B.order.indexOf(cur) <= B.order.indexOf(g)) return;
  try { localStorage.setItem(B.key, g); } catch { /* 막혀도 그대로 */ }
}
