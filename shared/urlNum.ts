// 주소 값(?키=숫자) 읽기: 없거나 빈 값·NaN·Infinity 면 기본값, 숫자면 [min, max] 로 자름(보안 점검 r3 — 이상한 주소로 화면·시험이 멈추지 않게)
export function urlNum(q: URLSearchParams, key: string, def: number, min: number, max: number): number {
  const raw = q.get(key);
  if (raw === null || raw.trim() === '') return def;
  const v = Number(raw);
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
}
