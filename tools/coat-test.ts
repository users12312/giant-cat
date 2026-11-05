// 코트 디자인 테스트(node tools/coat-test.ts로 실행)
import {
  gameDayKst,
  coatForDay,
  COAT_PATTERNS,
} from '../shared/coat.ts';

/** 두 디자인이 같은지 깊은 비교 */
function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  if (a === null || b === null) return false;
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    const va = (a as Record<string, unknown>)[k];
    const vb = (b as Record<string, unknown>)[k];
    if (!deepEqual(va, vb)) return false;
  }
  return true;
}

/** 날짜 문자열에 n일을 더한 날짜 */
function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d) + n * 86400000;
  const date = new Date(ms);
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

// ────────────────────────────────────────────────────────────────────
// 1. 결정성 테스트(같은 날짜는 항상 같은 결과)
const testDay = '2026-11-05';
const design1 = coatForDay(testDay);
const design2 = coatForDay(testDay);
if (!deepEqual(design1, design2)) {
  throw new Error('결정성 실패: 같은 날짜가 다른 디자인을 냄');
}

// ────────────────────────────────────────────────────────────────────
// 2. 7일 연속 무늬 겹침 없음 테스트(400일간)
const start = '2026-01-01';
const designs = [];
for (let i = 0; i < 400; i++) {
  designs.push(coatForDay(addDays(start, i)));
}
for (let i = 0; i < designs.length; i++) {
  const window = designs.slice(Math.max(0, i - 6), i + 1);
  const patterns = window.map((d) => d.pattern);
  const unique = new Set(patterns);
  if (unique.size !== patterns.length) {
    throw new Error(
      `7일 연속 무늬 겹침 발견: day ${addDays(start, i)}, window=${patterns.join(',')}`
    );
  }
}

// ────────────────────────────────────────────────────────────────────
// 3. gameDayKst 경계 테스트
// 2026-11-05T18:59:00Z = 2026-11-06 03:59 KST → 게임날 11-05(아직 04:00 전)
const test1 = gameDayKst(new Date('2026-11-05T18:59:00Z'));
if (test1 !== '2026-11-05') {
  throw new Error(
    `gameDayKst(2026-11-05T18:59:00Z) expected 2026-11-05, got ${test1}`
  );
}

// 2026-11-05T19:00:00Z = 2026-11-06 04:00 KST → 게임날 11-06
const test2 = gameDayKst(new Date('2026-11-05T19:00:00Z'));
if (test2 !== '2026-11-06') {
  throw new Error(
    `gameDayKst(2026-11-05T19:00:00Z) expected 2026-11-06, got ${test2}`
  );
}

// ────────────────────────────────────────────────────────────────────
// 4. 30일 출력(2026-11-05부터)
console.log('# 코트 디자인 30일\n');
console.log(
  '| 날짜 | 무늬 | 이름 | 색조 | 채도 | 명도 | 눈 |'
);
console.log(
  '|------|------|------|------|------|------|------|'
);

const printStart = '2026-11-05';
for (let i = 0; i < 30; i++) {
  const day = addDays(printStart, i);
  const d = coatForDay(day);
  const hue = d.hueShiftDeg.toFixed(1);
  const sat = d.saturation.toFixed(2);
  const bri = d.brightness.toFixed(2);
  console.log(
    `| ${day} | ${d.pattern} | ${d.nameKo} | ${hue} | ${sat} | ${bri} | ${d.eyeColor} |`
  );
}

console.log('\n✓ OK');
