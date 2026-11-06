// 한국 시각(KST) → 조명 값. 순수 함수(three 를 쓰지 않음): 색은 0xRRGGBB 숫자, 나머지는 숫자.
// 키프레임 표는 shared/rules.ts tod. 키 사이는 부드럽게(양 끝에서 변화가 0) 보간하고, 마지막 키(21시)와 첫 키(1시)는 하루를 돌아 이어진다.
import { RULES } from '../../shared/rules';

/** shared/rules.ts tod.keys 한 칸 */
interface TodKey {
  t: number; sun: number; sunI: number; elev: number; hemiSky: number; hemiGround: number; hemiI: number;
  fog: number; fogNear: number; fogFar: number; skyTop: number; skyHor: number; cloud: number; far: number; exp: number; glow: number;
}
const KEYS: readonly TodKey[] = RULES.tod.keys;
const T = RULES.tod;

export interface TodLook {
  /** 햇빛(밤엔 달빛) 색·세기·높이(도) */
  sun: number; sunI: number; elev: number;
  /** 반구빛: 하늘색·땅색·세기(하한 적용됨) */
  hemiSky: number; hemiGround: number; hemiI: number;
  /** 안개색, 안개 시작·끝 거리 배율(1 = 기본 거리) */
  fog: number; fogNear: number; fogFar: number;
  /** 하늘 위쪽·지평선색, 장면 배경색 */
  skyTop: number; skyHor: number; sky: number;
  /** 구름 색조, 먼 풍경 그림 밝기(0~1) */
  cloud: number; far: number;
  /** 톤매핑 노출 */
  exposure: number;
  /** 가로등·창문 불빛 켜짐(0~1) */
  glow: number;
}

/** 지금(Date) → 한국 시각(0~24, 소수점 = 분·초). UTC+9 */
export function kstHour(now: Date): number {
  return ((now.getTime() / 3600000 + 9) % 24 + 24) % 24;
}

/** 주소 ?hour= 값 → 시각(0~24). 비었거나 숫자가 아니면 null (18.5 같은 소수 가능, 24 이상은 하루를 돌려 맞춤) */
export function parseHour(s: string | null): number | null {
  if (s === null || s.trim() === '') return null;
  const v = Number(s);
  return Number.isFinite(v) ? ((v % 24) + 24) % 24 : null;
}

const num = (a: number, b: number, k: number) => a + (b - a) * k;
/** 색 두 개를 채널별로 섞는다(0xRRGGBB) */
function hex(a: number, b: number, k: number): number {
  const ch = (s: number) => Math.round(num((a >> s) & 255, (b >> s) & 255, k));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
const ease = (k: number) => k * k * (3 - 2 * k);

/** 시각 hour(0~24, 한국 시각) → 조명 값 */
export function timeOfDay(hour: number): TodLook {
  const h = ((hour % 24) + 24) % 24, n = KEYS.length;
  // h 가 들어 있는 구간 [a, b] 찾기. 첫 키보다 이르거나 마지막 키 이후면 마지막 → 첫(다음 날) 구간
  let i = 0;
  if (h < KEYS[0].t) i = n - 1; else while (i < n - 1 && h >= KEYS[i + 1].t) i++;
  const a = KEYS[i], b = KEYS[(i + 1) % n];
  let ta = a.t, tb = b.t;
  if (i === n - 1) { tb += 24; if (h < KEYS[0].t) { ta -= 24; tb -= 24; } }
  const k = ease(Math.min(1, Math.max(0, (h - ta) / (tb - ta))));
  const skyTop = hex(a.skyTop, b.skyTop, k), skyHor = hex(a.skyHor, b.skyHor, k);
  return {
    sun: hex(a.sun, b.sun, k), sunI: num(a.sunI, b.sunI, k), elev: num(a.elev, b.elev, k),
    hemiSky: hex(a.hemiSky, b.hemiSky, k), hemiGround: hex(a.hemiGround, b.hemiGround, k),
    hemiI: Math.max(T.hemiMin, num(a.hemiI, b.hemiI, k)),
    fog: hex(a.fog, b.fog, k), fogNear: num(a.fogNear, b.fogNear, k), fogFar: num(a.fogFar, b.fogFar, k),
    skyTop, skyHor, sky: hex(skyHor, skyTop, T.bgMix),
    cloud: hex(a.cloud, b.cloud, k), far: num(a.far, b.far, k),
    exposure: num(a.exp, b.exp, k), glow: num(a.glow, b.glow, k),
  };
}
