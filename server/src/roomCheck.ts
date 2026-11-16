// 방 서버의 검사 모음: 메시지 모양 확인, 도배 막기, 속도·거리 확인.
// 폰에서 온 값은 믿지 않는다. 여기서 통과한 것만 방이 처리한다.
import { RULES } from '../../shared/rules';
import { MAP_POINTS, SHOPS, TEAM_POINTS, catSpot, inBox, zoneOf, type Spot, type XZ } from '../../shared/mapPoints';
import { trainMoveOk } from '../../shared/train';
import type { TeamId } from '../../shared/round';
import { ANIM_MAX, EMOTES, OUTFITS, type Anim, type ClientMsg, type Nick, type OutfitId } from '../../shared/protocol';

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
    case 'cast':
      return { t: 'cast' };
    case 'reel':
      return { t: 'reel' };
    case 'emote': {
      const e = m.e;
      return isInt(e, 0, EMOTES.length - 1) ? { t: 'emote', e } : null;
    }
    case 'ready':
      return typeof m.v === 'boolean' ? { t: 'ready', v: m.v } : null;
    case 'outfit': {
      const o = m.o;
      return (OUTFITS as readonly unknown[]).includes(o) ? { t: 'outfit', o: o as OutfitId } : null;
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
  const sec = Math.max(0, (now - b.tokAt) / 1000);
  b.tok = Math.min(N.msgBurst, b.tok + sec * N.msgPerSec);
  b.strikes = Math.max(0, b.strikes - sec * N.strikeForgivePerSec); // 벌점은 시간이 지나면 줄어든다
  b.tokAt = now;
  if (b.tok >= 1) { b.tok -= 1; return true; }
  b.strikes++;
  return false;
}
export const tooManyStrikes = (b: Bucket) => b.strikes > N.strikeMax;

// ───────── 위치·거리

export const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

/** 이동 저축 상한(초). 지연 여유(lagSec)는 여기에 한 번만 */
export const MOVE_BANK_MAX = N.moveBankSec + N.lagSec;
/** 서버가 인정하는 최고 속도(m/초) = 달리기 속도 × 여유 */
export const MOVE_VMAX = T.moveSpeed * T.runMul * N.speedSlack;

/** 이동을 검사받는 사람(Att 의 일부). mb = 이동 저축(초, 옛 attachment 에는 없을 수 있음 → 가득으로 봄) · mt = 저축을 마지막으로 채운 시각 */
export interface Mover { x: number; z: number; mt: number; mb?: number }

/**
 * 이동 확인: 걸을 수 있는 곳이고, 가는 길(선분)이 물·벽을 건너지 않고, 이동 저축 안에서 갔나.
 * 저축: 지난 시간만큼 채우고(상한 MOVE_BANK_MAX) 움직인 만큼(거리 ÷ MOVE_VMAX) 뺀다. 메시지를 잘게 쪼개 보내도 평균 속도는 MOVE_VMAX 를 못 넘는다.
 * 속도 한도는 달리기 속도(moveSpeed × runMul) 기준. 걷다 달리기를 켜는 순간도 있어서 동작 값(a)과 상관없이 같은 한도.
 * 기차 선로: 지난 위치 → 새 위치 선분이 선로를 넘으면 열린 건널목이어야 한다(선분으로 봐서 빨리 달려도 못 뚫음, shared/train.ts. 기차가 꺼져 있으면 늘 통과).
 * 결과와 상관없이 저축(mb·mt)은 지금 시각으로 고친다. 통과면 true(부른 쪽이 위치를 바꿈)
 */
export function moveOk(a: Mover, x: number, z: number, now: number): boolean {
  const have = Math.min(MOVE_BANK_MAX, (a.mb ?? MOVE_BANK_MAX) + Math.max(0, (now - a.mt) / 1000));
  a.mb = have; a.mt = now;
  if (!zoneOf(x, z)) return false;
  if (!trainMoveOk(a.x, a.z, x, z, now)) return false; // 선로 벽·닫힌 건널목(시계 오차 여유는 서버가 닫힌 시간을 줄여서 봄)
  const cost = dist(a.x, a.z, x, z) / MOVE_VMAX;
  if (cost > have) return false;
  if (!pathOk(a.x, a.z, x, z)) return false;
  a.mb = have - cost;
  return true;
}

/**
 * 지난 위치 → 새 위치 선분 중간을 pathStepM 간격으로 걸어 보며, 못 가는 곳(zoneOf = null: 물 위·광산 벽 속)이
 * pathGapM 넘게 이어지면 거절(나루에서 나루로 물 건너기·벽 통과). 짧은 것은 모퉁이를 살짝 가로지른 정상 이동으로 본다.
 */
export function pathOk(px: number, pz: number, x: number, z: number): boolean {
  const d = dist(px, pz, x, z), n = Math.min(400, Math.ceil(d / N.pathStepM));
  let run = 0;
  for (let k = 1; k < n; k++) {
    const t = k / n;
    if (zoneOf(px + (x - px) * t, pz + (z - pz) * t)) { run = 0; continue; }
    run += d / n;
    if (run > N.pathGapM) return false;
  }
  return true;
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

/** 팀 team 냥님의 조공 자리(얼굴 앞) 가운데와 반지름. 가운데는 판 내내 고정, 반지름만 크기에 따라 넓어진다(shared/mapPoints.ts catSpot) */
export function catFace(team: TeamId, size: number): Spot {
  return catSpot(team, size).face;
}

/** 집사 옷장 계산대 앞인가(정장은 여기서만 입는다). 마을 안이어야 함. 옷장은 두 팀 공용 */
export function nearWardrobe(x: number, z: number): boolean {
  return zoneOf(x, z) === 'village' && SHOPS.wardrobes.some((w) => nearSpot(x, z, { ...w.counter, r: w.r }));
}

/** 우리 팀 냥님 얼굴 앞에서만 조공(상대 냥님 얼굴은 76m 밖이라 늘 'far') */
export function nearCatFace(team: TeamId, x: number, z: number, size: number): boolean {
  return nearSpot(x, z, catFace(team, size));
}

/**
 * 팀 team 냥님 털이 떨어질 자리: 그 팀 단 앞부분 네모(TEAM_POINTS.fur, 걷는 땅 안) 안에서
 * 단 원(반지름 - edgeGap) 안쪽이고 몸 막힘 원(+ ringGap) 바깥인 곳. 몸 안이나 걷는 땅 밖에 떨어지면 아무도 못 줍는다. rnd 는 0~1 난수 함수.
 */
export function furSpot(team: TeamId, size: number, rnd: () => number): XZ {
  const p = TEAM_POINTS[team], b = p.fur, F = T.fur, body = catSpot(team, size).body;
  const inner = body.r + F.ringGap, outer = p.dais.r - F.edgeGap;
  for (let k = 0; k < 24; k++) {
    const x = b.minX + rnd() * (b.maxX - b.minX), z = b.minZ + rnd() * (b.maxZ - b.minZ);
    if (dist(x, z, p.dais.x, p.dais.z) <= outer && dist(x, z, body.x, body.z) >= inner) return { x, z };
  }
  // 못 찾으면(거의 없음) 조공 자리 바로 앞, 걷는 땅 쪽으로 2m
  return { x: p.face.x + p.dir.x * 2, z: p.face.z + p.dir.z * 2 };
}

/** 위치를 0.1m 정수로(보내는 글자 수를 줄임) */
export const q10 = (v: number) => Math.round(v * 10);
/** 방향(라디안) → 0~255 */
export const yaw8 = (r: number) => ((Math.round((r / (Math.PI * 2)) * 256) % 256) + 256) % 256;
