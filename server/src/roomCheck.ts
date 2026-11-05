// 방 서버의 검사 모음: 메시지 모양 확인, 도배 막기, 속도·거리 확인.
// 폰에서 온 값은 믿지 않는다. 여기서 통과한 것만 방이 처리한다.
import { RULES } from '../../shared/rules';
import { MAP_POINTS, inBox, zoneOf } from '../../shared/mapPoints';
import { ANIM_MAX, EMOTES, type Anim, type ClientMsg, type Nick } from '../../shared/protocol';

const T = RULES.town;
const N = RULES.net;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInt = (v: unknown, lo: number, hi: number): v is number => isNum(v) && Number.isInteger(v) && v >= lo && v <= hi;

/** 글자 한 줄 → 메시지. 모양이 이상하면 null(그냥 버림) */
export function parseClientMsg(text: string): ClientMsg | null {
  if (text.length > 256) return null;
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return null; }
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  const t = m.t;
  switch (t) {
    case 'move': {
      const x = m.x, z = m.z, yaw = m.yaw, a = m.a;
      if (!isNum(x) || !isNum(z) || !isNum(yaw) || !isInt(a, 0, ANIM_MAX)) return null;
      return { t: 'move', x, z, yaw, a: a as Anim };
    }
    case 'hit': {
      const i = m.i;
      return isInt(i, 0, MAP_POINTS.ores.length - 1) ? { t: 'hit', i } : null;
    }
    case 'buy': {
      const n = m.n;
      return isInt(n, 0, T.walletMax.churu) ? { t: 'buy', n } : null;
    }
    case 'tribute': {
      const n = m.n;
      return isInt(n, 1, T.tributeMax) ? { t: 'tribute', n } : null;
    }
    case 'pick': {
      const id = m.id;
      return isInt(id, 0, 2 ** 31) ? { t: 'pick', id } : null;
    }
    case 'upgrade':
      return { t: 'upgrade' };
    case 'emote': {
      const e = m.e;
      return isInt(e, 0, EMOTES.length - 1) ? { t: 'emote', e } : null;
    }
    default:
      return null;
  }
}

/** 닉네임 'a-b' → [a, b]. 틀리면 [0, 0] */
export function parseNick(s: string | null): Nick {
  const m = s ? /^(\d{1,3})-(\d{1,3})$/.exec(s) : null;
  if (!m) return [0, 0];
  const a = Number(m[1]), b = Number(m[2]);
  return a < N.nickWords && b < N.nickWords ? [a, b] : [0, 0];
}

export function parseColor(s: string | null): number {
  const c = Number(s);
  return Number.isInteger(c) && c >= 0 && c < N.colors ? c : 0;
}

// ───────── 도배 막기(물통 방식: 초당 msgPerSec 개씩 차오르고, 최대 msgBurst 개까지 모임)
export interface Bucket { tok: number; tokAt: number; strikes: number }

/** 메시지 하나를 써도 되면 true. 넘치면 strikes 가 쌓이고, strikeMax 를 넘으면 끊어야 함 */
export function takeToken(b: Bucket, now: number): boolean {
  b.tok = Math.min(N.msgBurst, b.tok + ((now - b.tokAt) / 1000) * N.msgPerSec);
  b.tokAt = now;
  if (b.tok >= 1) { b.tok -= 1; return true; }
  b.strikes++;
  return false;
}
export const tooManyStrikes = (b: Bucket) => b.strikes > N.strikeMax;

// ───────── 위치·거리

export const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

/**
 * 이동 확인: 걸을 수 있는 곳이고, 지난 위치에서 너무 멀리 가지 않았나.
 * 오래 서 있다 움직여도 한 번에 5초 치 이상은 못 간다(순간 이동 막기).
 */
export function moveOk(px: number, pz: number, lastAt: number, x: number, z: number, now: number): boolean {
  if (!zoneOf(x, z)) return false;
  const sec = Math.min(5, Math.max(0, (now - lastAt) / 1000) + N.lagSec);
  return dist(px, pz, x, z) <= T.moveSpeed * N.speedSlack * sec + 0.5;
}

/**
 * i번 광석 앞인가. 좌표(MAP_POINTS.orePos)는 shared/mineOres.json 에서 온다(tools/dump-ores.ts 가 뽑음).
 * 그 파일이 비어 있으면(아직 안 뽑음) "광산 안"이면 통과(임시).
 */
export function nearOre(x: number, z: number, i: number): boolean {
  const p = MAP_POINTS.orePos?.[i];
  if (p) return dist(x, z, p[0], p[1]) <= T.ore.reach + N.reachSlack;
  return inBox(MAP_POINTS.mine, x, z);
}

/** 가게·상점 앞인가 */
export function nearSpot(x: number, z: number, s: { x: number; z: number; r: number }): boolean {
  return dist(x, z, s.x, s.z) <= s.r + N.reachSlack;
}

/** 조공 자리(고양이 얼굴 앞) 가운데와 반지름. 몸집 size 에 따라 앞으로 나오고 넓어진다(lab/mapLab.ts 와 같은 식) */
export function catFace(size: number): { x: number; z: number; r: number } {
  const c = MAP_POINTS.cat;
  return {
    x: c.x,
    z: c.z + T.catLength * size * 0.5 + T.tributeZone.ahead,
    r: T.tributeZone.base + size * T.tributeZone.perSize,
  };
}

/** 얼굴 앞에서만 조공 */
export function nearCatFace(x: number, z: number, size: number): boolean {
  return nearSpot(x, z, catFace(size));
}

/** 털이 떨어질 자리: 고양이 둘레 남쪽 반원(광장 쪽). rnd 는 0~1 난수 함수 */
export function furSpot(size: number, rnd: () => number): { x: number; z: number } {
  const c = MAP_POINTS.cat;
  const a = rnd() * Math.PI * 2;
  const r = 3 + rnd() * (T.catLength * size * 0.6 + 2);
  return { x: c.x + Math.cos(a) * r, z: c.z + Math.abs(Math.sin(a)) * r * 0.9 + 2 };
}

/** 위치를 0.1m 정수로(보내는 글자 수를 줄임) */
export const q10 = (v: number) => Math.round(v * 10);
/** 방향(라디안) → 0~255 */
export const yaw8 = (r: number) => ((Math.round((r / (Math.PI * 2)) * 256) % 256) + 256) % 256;
