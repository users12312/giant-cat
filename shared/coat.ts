// 날마다 공유 고양이의 무늬가 바뀐다. (한국 시각 04:00에 날이 바뀜)

export const COAT_PATTERNS = [
  'tabby',
  'mackerel',
  'calico',
  'tuxedo',
  'bicolor',
  'spotted',
  'pointed',
  'solid',
] as const;
export type CoatPattern = typeof COAT_PATTERNS[number];

export interface CoatDesign {
  day: string;
  pattern: CoatPattern;
  /** 색조 이동(도). 현실적인 털색 톤에서만 고르므로 보통 -12~+12 */
  hueShiftDeg: number;
  /** 채도 배율(회색 계열은 0.1 이하) */
  saturation: number;
  /** 명도 배율 */
  brightness: number;
  eyeColor: string;
  noseColor: string;
  padColor: string;
  earTipColor: string;
  nameKo: string;
}

/** 한국 시각(UTC+9)으로 게임 날짜('YYYY-MM-DD')를 계산. 날은 04:00에 바뀐다. */
export function gameDayKst(now: Date): string {
  const utcMs = now.getTime();
  // KST = UTC+9 = +9*3600*1000 = +32400000
  const kstMs = utcMs + 32400000;
  // 04:00 기준으로 날을 매김 → 4시간(14400000ms)을 빼면 00:00 기준이 됨
  const dayMs = kstMs - 14400000;
  const d = new Date(dayMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** 문자열 해시(간단한 FNV-1a 변형) */
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Mulberry32 PRNG */
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 2026-01-01 이후 며칠째인지 계산 */
function daysSince20260101(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 1);
  return Math.floor(ms / 86400000);
}

/** 시드 하나로 8개 무늬를 섞은 순서 */
function shufflePatterns(seed: number): CoatPattern[] {
  const rng = mulberry32(seed);
  const arr = [...COAT_PATTERNS];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 주기(8일)별 무늬 순서. 어느 7일 구간에도 같은 무늬가 없도록 이전 주기와의 경계를 맞춘다.
 * 새 주기의 j번째(j≤5)는 이전 주기의 앞쪽 0..j+1번째 안에서만 고를 수 있다.
 * 조건을 만족할 때까지 같은 주기 번호로 시드를 바꿔 다시 섞는다(결정적).
 * 앞 주기부터 이어서 계산하고 결과를 저장해 두므로 호출 비용은 거의 없다.
 */
const cycleCache: CoatPattern[][] = [];
function cyclePerm(cycle: number): CoatPattern[] {
  while (cycleCache.length <= cycle) {
    const c = cycleCache.length;
    if (c === 0) { cycleCache.push(shufflePatterns(hashStr('cycle0'))); continue; }
    const prev = cycleCache[c - 1];
    let perm: CoatPattern[] = [];
    for (let attempt = 0; attempt < 100000; attempt++) {
      perm = shufflePatterns(hashStr(`cycle${c}#${attempt}`));
      let ok = true;
      for (let j = 0; j <= 5 && ok; j++) ok = prev.indexOf(perm[j]) <= j + 1;
      if (ok) break;
    }
    cycleCache.push(perm);
  }
  return cycleCache[cycle];
}

/**
 * 실제 고양이 털색 톤(주황 털 기준 텍스처에 곱하는 값). 색조를 자유롭게 돌리면 분홍·연두처럼
 * 고양이에게 없는 색이 나오므로, 현실적인 톤 목록에서만 고른다(각 값에 작은 무작위 흔들림을 더함).
 * hue: 색조 이동(도), sat: 채도 배율, val: 명도 배율.
 */
const COAT_TONES = [
  { word: '치즈', hue: 0, sat: 1.0, val: 1.0 },
  { word: '크림', hue: 8, sat: 0.45, val: 1.12 },
  { word: '적갈', hue: -6, sat: 1.2, val: 0.88 },
  { word: '황금', hue: 9, sat: 1.1, val: 1.05 },
  { word: '브라운', hue: -4, sat: 0.7, val: 0.55 },
  { word: '초코', hue: -8, sat: 0.6, val: 0.4 },
  { word: '블루그레이', hue: 0, sat: 0.08, val: 0.78 },
  { word: '실버', hue: 0, sat: 0.04, val: 0.97 },
  { word: '차콜', hue: 0, sat: 0.05, val: 0.42 },
] as const;

const PATTERN_WORDS: Record<CoatPattern, string> = {
  tabby: '고등어냥',
  mackerel: '줄무늬냥',
  calico: '삼색냥',
  tuxedo: '턱시도냥',
  bicolor: '투톤냥',
  spotted: '점박이냥',
  pointed: '포인트냥',
  solid: '단색냥',
};

/** 주어진 날의 코트 디자인(결정적) */
export function coatForDay(day: string): CoatDesign {
  const dayNum = daysSince20260101(day);
  const cycle = Math.floor(dayNum / 8);
  const inCycle = dayNum % 8;

  // 패턴 선택(어느 7일 구간에도 반복 없음)
  const pattern = cyclePerm(cycle)[inCycle];

  // 나머지 필드는 날짜 해시로 무작위
  const seed = hashStr(day);
  const rng = mulberry32(seed);

  const tone = COAT_TONES[Math.floor(rng() * COAT_TONES.length)];
  const jitter = (v: number, amount: number) => v * (1 + (rng() * 2 - 1) * amount);
  const hueShiftDeg = tone.hue + (rng() * 2 - 1) * 3; // 색조는 ±3°만 흔든다
  const saturation = Math.max(0, jitter(tone.sat, 0.08));
  const brightness = jitter(tone.val, 0.08);

  const eyeColors = ['#6FAF3A', '#D9A21B', '#4F8FD6', '#7A4B2A', '#8E5BC9'];
  const eyeColor = eyeColors[Math.floor(rng() * eyeColors.length)];

  const noseColors = ['#E9A0A8', '#B86A6A', '#5A4A4A'];
  const noseColor = noseColors[Math.floor(rng() * noseColors.length)];

  const padColors = ['#F2B8B8', '#E9A0A8', '#6B5555'];
  const padColor = padColors[Math.floor(rng() * padColors.length)];

  const earTipColors = ['#F4C7B0', '#3A2E2E', '#FFFFFF'];
  const earTipColor = earTipColors[Math.floor(rng() * earTipColors.length)];

  const colorWord = tone.word;
  const patternWord = PATTERN_WORDS[pattern];
  const nameKo = `${colorWord} ${patternWord}`;

  return {
    day,
    pattern,
    hueShiftDeg,
    saturation,
    brightness,
    eyeColor,
    noseColor,
    padColor,
    earTipColor,
    nameKo,
  };
}

/** 현재 시각의 게임 날짜 코트 디자인 */
export function coatForNow(now: Date): CoatDesign {
  return coatForDay(gameDayKst(now));
}
