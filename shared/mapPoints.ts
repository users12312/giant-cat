// 맵 자리(세계 좌표, m). 폰(화면)과 서버(거리 검사)·AI 가 같이 쓴다. 맵이 바뀌면 여기만 고친다(한 맵 대결 배치 = docs/한맵-계획.md 1·8장).
// 좌표: +x 동쪽, -z 북쪽. 거울선 x = 0: 서쪽 = 주황 팀(0), 동쪽 = 파랑 팀(1). 북쪽 가운데 = 광산(공용), 가운데 = 가게 한 줄 + 분수 광장(공용).
// 팀 자리는 팀 0 만 손으로 적고 팀 1 은 x → -x 거울 복사로 만든다(두 번 적지 않는다). 거울이 아닌 것은 곡괭이 상점뿐(광산 입구 동쪽 옆). 진상품 가게는 거울선 위, 옷장은 양쪽에 한 채씩.
// 광산 모양·광석 자리는 shared/mineShape.ts 표 하나(광산 로컬)에서 온다. 여기서는 입구 자리(MINE.door·rot)로 세계 좌표로 바꾼다.
// shared/mineOres.json 은 그 결과를 시험 도구(.mjs)용으로 적어 둔 것(`node tools/dump-ores.ts` 가 만들고 화면과 맞는지 확인).
import { RULES, catBodyRadius } from './rules';
import type { TeamId } from './round';
import { MINE_ORES, MINE_ROOMS, MINE_SLACK, mineDepth, type OreType } from './mineShape';

export type { OreType };

/**
 * 광석 순서와 종류(= shared/mineShape.ts MINE_ORES 순서). 폰은 이 번호로 "몇 번 광석을 쳤다"를 보낸다.
 * 36개 = 방 1 돌8·구리6 / 방 2 돌2·구리4·금6 / 방 3 금4·다이아6. 한 맵 대결: 방 하나에 광석 배열 하나(두 팀이 같은 광석을 나눠 캔다).
 */
const ORE_LIST: OreType[] = MINE_ORES.map((o) => o.type);

/** 점 */
export interface XZ { x: number; z: number }
/** 네모 범위 */
export interface Box { minX: number; maxX: number; minZ: number; maxZ: number }
/** 동그란 자리 */
export interface Spot { x: number; z: number; r: number }

/** 걷는 땅(마을). 이 밖(x ±40 바깥)은 냥님 자리라 걷지 못한다 */
export const WALK: Box = { minX: -40, maxX: 40, minZ: -40, maxZ: 56 };

/**
 * 광산(공용). 입구는 걷는 땅 북쪽, 남쪽(+z, 마을 쪽)을 보고, 굴은 북쪽(-z)으로 뻗는다.
 * lab/mapMineXf.ts 가 rot·door 로 광산 로컬 ↔ 세계를 바꾼다(로컬 +z = 바깥 = 세계 +z, 회전 0).
 */
const DOOR: XZ = { x: 0, z: -34 }, ROT = 0;
const MC = Math.cos(ROT), MS = Math.sin(ROT);
/** 광산 로컬 → 세계(lab/mapMineXf.ts mineToWorld 와 같은 식) */
export function mineWorld(lx: number, lz: number): XZ { return { x: DOOR.x + lx * MC + lz * MS, z: DOOR.z - lx * MS + lz * MC }; }
const _l: XZ = { x: 0, z: 0 };
/** 세계 → 광산 로컬(out 을 고쳐 돌려줌) */
export function mineLocal(x: number, z: number, out: XZ = _l): XZ {
  const dx = x - DOOR.x, dz = z - DOOR.z;
  out.x = dx * MC - dz * MS; out.z = dx * MS + dz * MC;
  return out;
}
const deepest = MINE_ROOMS[MINE_ROOMS.length - 1];
export const MINE = {
  door: DOOR, // 입구(갱도가 땅과 만나는 곳)
  rot: ROT, // 광산 모델 rotation.y (예전 서쪽 입구는 π/2)
  center: mineWorld(0, MINE_ROOMS[0].z), // 방 1 가운데(세계)
  /** 방 가운데(세계). [0] 방 1(돌·구리) · [1] 방 2(금) · [2] 방 3(다이아) */
  rooms: MINE_ROOMS.map((m) => mineWorld(0, m.z)),
  /** 입구 ~ 걷는 땅 북쪽 끝 사이 갱도(걷는 땅과 겹침). 여기부터 '광산' 구역이다(위치는 같은 구역 사람에게만 감) */
  mouth: { minX: -4.5, maxX: 4.5, minZ: -40, maxZ: -34 } as Box,
  /** 굴 안을 감싸는 네모(빠른 거르기). 실제로 걸을 수 있는지는 shared/mineShape.ts 걷는 표(inMineWalk) */
  box: { minX: -16, maxX: 16, minZ: DOOR.z + deepest.z - deepest.r - 2, maxZ: -40 } as Box,
};

/** 세계 (x,z) 가 광산 걷는 범위 안인가(서버 이동 검사 여유 MINE_SLACK 포함). 화면의 막힘과 같은 표 */
export function inMineWalk(x: number, z: number): boolean {
  const l = mineLocal(x, z);
  return mineDepth(l.x, l.z) >= -MINE_SLACK;
}

/** 광석 세계 좌표 [x, z](MINE_ORES 순서) */
const ORE_POS: [number, number][] = MINE_ORES.map((o) => { const w = mineWorld(o.x, o.z); return [w.x, w.z]; });
/** k 번 광석이 있는 방의 가운데(세계). 광석 앞에 설 때 이쪽에서 다가간다 */
export const oreRoomCenter = (k: number): XZ => MINE.rooms[MINE_ORES[k]?.room ?? 0];

/** 공용 가게 하나: at = 건물 가운데, rot = 모델 rotation.y(0 = 앞(계산대)이 남쪽), counter = 계산대 앞 서는 자리, r = 서버가 보는 반지름(계산대 기준, 여유 net.reachSlack 은 따로) */
export interface Shop { at: XZ; rot: number; counter: XZ; r: number }

/**
 * 가게(공용). 11-14 고침: 옷장이 동쪽 한 채뿐이면 주황 팀이 매 바퀴 더 멀리 돌아 파랑이 83% 이겼다(round-sim).
 * → 한 바퀴에 꼭 들르는 진상품 가게는 거울선(x 0) 위에, 옷장은 양쪽에 한 채씩(거울), 가끔 가는 곡괭이 상점은 광산 입구 옆에.
 * 옷장은 어느 팀이든 아무 쪽이나 쓸 수 있다(가까운 쪽을 쓰면 된다).
 */
export const SHOPS: { snack: Shop; pickaxe: Shop; wardrobes: readonly [Shop, Shop] } = {
  snack: { at: { x: 0, z: -6 }, rot: 0, counter: { x: 0, z: 0.2 }, r: 5 }, // 진상품 가게(츄르 사기). 가게 줄 가운데. 계산대 = 깡통 앞 6.2m
  pickaxe: { at: { x: 11, z: -31 }, rot: 0, counter: { x: 11.5, z: -26.95 }, r: 4.5 }, // 곡괭이 상점. 광산 입구 동쪽 옆, 남쪽을 봄
  wardrobes: [
    { at: { x: -15, z: -6 }, rot: 0, counter: { x: -15, z: -4 }, r: 3.5 }, // 집사 옷장 서쪽(주황 쪽). 계산대 = 앞 2m
    { at: { x: 15, z: -6 }, rot: 0, counter: { x: 15, z: -4 }, r: 3.5 }, // 집사 옷장 동쪽(파랑 쪽) = 서쪽의 거울
  ],
};

/** (x, z) 에서 가까운 옷장 */
export function nearWardrobe(x: number, z: number): Shop {
  const [a, b] = SHOPS.wardrobes;
  return Math.hypot(a.counter.x - x, a.counter.z - z) <= Math.hypot(b.counter.x - x, b.counter.z - z) ? a : b;
}

/** 분수 광장 가운데(지금 자리 그대로, src/world/town/village.ts). r 은 대충 */
export const PLAZA: Spot = { x: 0, z: 11, r: 9 };

/**
 * 남쪽 호수(타원 물) + 뭍에서 남쪽(+z)으로 뻗은 나무 나루 둘(뭍 쪽 끝 자리 piers, 길이 pierLen, 판자 반폭 pierHalfW, 끝 말뚝 앞 pierTip 은 못 감).
 * 물 위는 못 걷고(inWater, 화면 pondPush · 서버 zoneOf 같은 식), 나루 판자 위는 걷는다. 나루 끝이 낚시 자리(fishSpot). 그림은 src/world/town/pond.ts
 */
export const POND: { x: number; z: number; rx: number; rz: number; piers: [number, number][]; pierLen: number; pierHalfW: number; pierTip: number } = {
  x: 0, z: 46, rx: 15, rz: 10, piers: [[-10, 35.5], [10, 35.5]], pierLen: 7, pierHalfW: 1.2, pierTip: 0.3,
};
/** 서버가 보는 물 여유(m): 물을 이만큼 좁게, 나루를 이만큼 넓게(폰 위치와 조금 달라도 되돌리지 않게) */
const WATER_SLACK = 0.6;

/** 나루 판자 위인가. pad > 0 이면 판자를 그만큼 좁게(몸 반지름), < 0 이면 넓게 */
export function onPier(x: number, z: number, pad = 0): boolean {
  for (const [px, pz] of POND.piers) {
    if (Math.abs(x - px) <= POND.pierHalfW - pad && z >= pz - 0.5 && z <= pz + POND.pierLen - POND.pierTip - pad) return true;
  }
  return false;
}

/** 물 위(걷지 못함)인가. pad > 0 이면 물을 그만큼 넓게(화면: 몸 반지름), < 0 이면 좁게(서버 여유). 나루 판자 위는 물이 아니다 */
export function inWater(x: number, z: number, pad = 0): boolean {
  const rx = POND.rx + pad, rz = POND.rz + pad;
  if (((x - POND.x) / rx) ** 2 + ((z - POND.z) / rz) ** 2 >= 1) return false;
  return !onPier(x, z, pad);
}

/** 화면 밀어내기: 물 위면 가까운 물가(타원 밖) 또는 나루 판자 위로 옮긴다. 옮겼으면 true. 나·NPC 가 같이 씀(lab/mapNpc.ts pushOut) */
export function pondPush(p: XZ, pad = 0.25): boolean {
  if (!inWater(p.x, p.z, pad)) return false;
  const dx = p.x - POND.x, dz = p.z - POND.z, rx = POND.rx + pad, rz = POND.rz + pad;
  const e = Math.sqrt((dx / rx) ** 2 + (dz / rz) ** 2) || 1e-3, k = 1.001 / e;
  let bx = POND.x + (e > 1e-3 ? dx : 0) * k, bz = POND.z + (e > 1e-3 ? dz : -rz) * k, bd = Math.hypot(bx - p.x, bz - p.z);
  for (const [px, pz] of POND.piers) { // 나루 판자 위 가장 가까운 점
    const hw = POND.pierHalfW - pad, cx = Math.min(px + hw, Math.max(px - hw, p.x)), cz = Math.min(pz + POND.pierLen - POND.pierTip - pad, Math.max(pz, p.z));
    const d = Math.hypot(cx - p.x, cz - p.z);
    if (d < bd) { bd = d; bx = cx; bz = cz; }
  }
  p.x = bx; p.z = bz;
  return true;
}

/** 나루 끝 낚시 자리(나루 순서). 서버 거리 검사·화면 단추·AI 가 같이 쓴다. r = rules.fish.spotR */
export const FISH_SPOTS: readonly Spot[] = POND.piers.map(([px, pz]) => ({ x: px, z: pz + POND.pierLen - 1.3, r: RULES.fish.spotR }));
/** (x, z) 가 몇 번 나루 끝 낚시 자리인가(-1 = 아님). slack = 여유(m, 서버는 net.reachSlack) */
export function fishSpot(x: number, z: number, slack = 0): number {
  return FISH_SPOTS.findIndex((s) => Math.hypot(x - s.x, z - s.z) <= s.r + slack);
}

/**
 * 팀 하나의 자리. 팀 0(주황·서쪽)만 손으로 적고 팀 1(파랑·동쪽)은 mirrorTeam 으로 만든다.
 * 냥님은 앞발(얼굴) 자리를 고정하고 뒤(바깥쪽)로 자란다: 몸 가운데 = face - dir × (몸길이 × 크기 × 0.5 + tributeZone.ahead). 크기별 값은 catSpot().
 */
export interface TeamPoints {
  team: TeamId;
  side: -1 | 1; // x 부호(서 -1 · 동 +1)
  face: XZ; // 얼굴 앞 = 조공 자리 가운데. 판 내내 같은 곳
  dir: XZ; // 냥님이 바라보는 쪽(길이 1). 주황 (1, 0) = 동쪽(광장 쪽)
  yaw: number; // 냥님 모델 rotation.y (앞 = +z 인 모델 기준. 주황 +π/2, 파랑 -π/2). AI·광부의 yaw = atan2(dx, dz) 와 같은 약속
  body1: XZ; // 1배일 때 몸 가운데(방석 가운데)
  dais: Spot; // 돌 단(가운데·반지름 rules.duel.daisR). 걷는 땅 쪽 앞 반원만 보임
  spawn: XZ; // 처음·새 판 나타나는 자리(서버가 ±3m 흩뿌림)
  fur: Box; // 털이 떨어질 수 있는 네모(걷는 땅 안, 단 앞부분). 실제로는 이 안 & 단 원 안 & 몸 막힘 원 밖(server roomCheck.furSpot)
  backyard: Box; // 냥님 뒷마당(걷지 못함). 12배 몸·방석이 들어가는 빈 풀밭 — 나무·깃발은 이 바깥에
}

const T = RULES.town;
/** 크기 size 에서 몸 가운데 ~ 얼굴(조공 자리 가운데) 거리(m) */
export const faceGap = (size: number) => T.catLength * size * 0.5 + T.tributeZone.ahead;

/** 팀 0(주황·서쪽). 여기 숫자만 손으로 적는다 */
function orangePoints(): TeamPoints {
  const face = { x: -38, z: -10 }, dir = { x: 1, z: 0 };
  const dais = { x: -44, z: -10, r: RULES.duel.daisR };
  const F = T.fur, inR = dais.r - F.edgeGap;
  return {
    team: 0, side: -1, face, dir, yaw: Math.PI / 2,
    body1: { x: face.x - dir.x * faceGap(1), z: face.z - dir.z * faceGap(1) },
    dais,
    spawn: { x: -28, z: -4 },
    fur: { minX: WALK.minX + F.mapMargin, maxX: dais.x + inR, minZ: dais.z - inR, maxZ: dais.z + inR },
    backyard: { minX: -85, maxX: WALK.minX, minZ: -40, maxZ: 20 },
  };
}

const mx = (p: XZ): XZ => ({ x: -p.x, z: p.z });
const mBox = (b: Box): Box => ({ minX: -b.maxX, maxX: -b.minX, minZ: b.minZ, maxZ: b.maxZ });

/** x → -x 거울 복사(팀 0 → 팀 1). 방향은 x 성분만 뒤집고, yaw 는 부호를 뒤집는다(sin 이 뒤집힘) */
export function mirrorTeam(p: TeamPoints): TeamPoints {
  return {
    team: p.team === 0 ? 1 : 0, side: p.side === -1 ? 1 : -1,
    face: mx(p.face), dir: { x: -p.dir.x, z: p.dir.z }, yaw: -p.yaw, body1: mx(p.body1),
    dais: { ...mx(p.dais), r: p.dais.r }, spawn: mx(p.spawn), fur: mBox(p.fur), backyard: mBox(p.backyard),
  };
}

/** 팀 번호 순 자리. [0] = 주황·서쪽, [1] = 파랑·동쪽(= [0] 의 거울) */
export const TEAM_POINTS: readonly [TeamPoints, TeamPoints] = (() => { const o = orangePoints(); return [o, mirrorTeam(o)] as const; })();

/** 크기별 냥님 자리 */
export interface CatSpot {
  body: Spot; // 몸 가운데(방석 가운데) + 몸 막힘 원 반지름(rules catBodyRadius). 사람·AI 는 이 원 안에 못 들어간다
  face: Spot; // 조공 자리: 가운데는 고정(TEAM_POINTS.face), 반지름은 크기에 따라 넓어짐(tributeZone.base + 크기 × perSize)
  yaw: number; // 모델 rotation.y
  dir: XZ; // 바라보는 쪽
}

/** 팀 team 냥님이 크기 size 일 때의 자리. 서버 검사(조공·털)와 화면(모델 자리·밀어내기)이 같이 쓴다 */
export function catSpot(team: TeamId, size: number): CatSpot {
  const p = TEAM_POINTS[team], g = faceGap(size);
  return {
    body: { x: p.face.x - p.dir.x * g, z: p.face.z - p.dir.z * g, r: catBodyRadius(size) },
    face: { x: p.face.x, z: p.face.z, r: T.tributeZone.base + size * T.tributeZone.perSize },
    yaw: p.yaw, dir: p.dir,
  };
}

/**
 * 꼬리 뺏기(혼자 모드 ?game=tail) 가운데 고양이 한 마리: 광장 분수 자리에 앉아 남쪽(호수 쪽)을 본다. 두 팀이 같은 얼굴 앞(face)에 꼬리를 넘긴다.
 * 크기는 rules.tailTag.catSize 로 고정(판 안에서 안 자람). 몸 막힘 원·얼굴 자리는 팀 냥님과 같은 식(faceGap·catBodyRadius).
 */
export const TAIL_CAT = (() => {
  const size = RULES.tailTag.catSize, dir = { x: 0, z: 1 }, g = faceGap(size);
  return { size, dir, yaw: 0, body: { x: PLAZA.x, z: PLAZA.z, r: catBodyRadius(size) } as Spot, face: { x: PLAZA.x + dir.x * g, z: PLAZA.z + dir.z * g } as XZ };
})();

/** 예전 이름으로 쓰던 곳을 위한 묶음(서버 검사·AI 는 위 SHOPS·WALK·MINE 을 바로 써도 된다) */
export const MAP_POINTS = {
  /** 마을(걸을 수 있는 곳) = WALK */
  village: WALK,
  /** 광산 굴 안 = MINE.box (입구 갱도 MINE.mouth 는 zoneOf 가 따로 봄) */
  mine: MINE.box,
  /** 진상품 가게 계산대(서버 거리 검사) */
  snackShop: { ...SHOPS.snack.counter, r: SHOPS.snack.r } as Spot,
  /** 곡괭이 상점 계산대 */
  pickaxeShop: { ...SHOPS.pickaxe.counter, r: SHOPS.pickaxe.r } as Spot,
  /** 광석 종류(번호 = 폰이 보내는 hit 의 i) */
  ores: ORE_LIST,
  /** 광석 세계 좌표 [x, z] (ores 와 같은 순서). null 이면 서버는 "광산 안에 있나"만 본다(지금은 늘 있음) */
  orePos: ORE_POS as [number, number][] | null,
};

/** 범위 안인가 */
export function inBox(b: Box, x: number, z: number): boolean {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

/** 마을인지 광산인지(둘 다 아니면 null = 갈 수 없는 곳). 입구 갱도(mouth)는 걷는 땅과 겹치지만 광산으로 친다. 굴 안은 방·통로 모양대로. 호수 물 위는 null(나루 판자 위는 마을) */
export function zoneOf(x: number, z: number): 'village' | 'mine' | null {
  if (inBox(MINE.mouth, x, z)) return 'mine';
  if (inBox(WALK, x, z)) return inWater(x, z, -WATER_SLACK) ? null : 'village';
  if (inBox(MINE.box, x, z) && inMineWalk(x, z)) return 'mine';
  return null;
}
