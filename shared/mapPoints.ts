// 서버가 거리 검사에 쓰는 맵 자리(세계 좌표, m). 폰과 서버가 같이 쓴다.
// 지금 값은 lab/mapWorld.ts(맵 배율 K = 2.2)의 배치를 손으로 옮겨 적은 것이다.
// 맵이 바뀌면 여기만 고친다. 광산 범위(mine)는 아직 대충.
// 광석 세계 좌표(orePos)는 손으로 적지 않는다: `node tools/dump-ores.ts` 가 shared/mineOres.json 을 뽑고, 여기서 읽는다.
// 좌표: +x 동쪽, -z 북쪽(고양이 쪽). 광산은 서쪽 경계선 밖으로 이어진 굴이다(같은 좌표계).
import oreFile from './mineOres.json';

export type OreType = 'stone' | 'copper' | 'gold' | 'diamond';

/**
 * 광석 순서와 종류. src/world/mine/interior.ts 의 oreSpots() 순서와 같아야 한다(폰은 이 번호로 "몇 번 광석을 쳤다"를 보냄).
 * 벽 15개(돌4·구리4·금4·다이아3) + 바닥 6개(돌2·구리2·금2). tools/dump-ores.ts 가 순서가 같은지 확인한다.
 */
const ORE_LIST: OreType[] = [
  'stone', 'stone', 'stone', 'stone',
  'copper', 'copper', 'copper', 'copper',
  'gold', 'gold', 'gold', 'gold',
  'diamond', 'diamond', 'diamond',
  'stone', 'stone', 'copper', 'copper', 'gold', 'gold',
];

/** mineOres.json 의 좌표. 비었거나 개수·종류가 안 맞으면 null(서버는 '광산 안이면 통과'로 임시 처리) */
function loadOrePos(): [number, number][] | null {
  const file = oreFile as { ores: unknown; types?: unknown };
  const list = file.ores;
  if (!Array.isArray(list) || list.length !== ORE_LIST.length) return null;
  const types = file.types;
  if (Array.isArray(types) && types.some((t, i) => t !== ORE_LIST[i])) return null; // 옛 파일
  const out: [number, number][] = [];
  for (const p of list) {
    if (!Array.isArray(p) || typeof p[0] !== 'number' || typeof p[1] !== 'number') return null;
    out.push([p[0], p[1]]);
  }
  return out;
}

/** 네모 범위 */
export interface Box { minX: number; maxX: number; minZ: number; maxZ: number }
/** 동그란 자리 */
export interface Spot { x: number; z: number; r: number }

export const MAP_POINTS = {
  /** 마을(걸을 수 있는 곳). lab: halfW 30.8, north -74.8(+1), south 66(-0.5) */
  village: { minX: -30.8, maxX: 30.8, minZ: -73.8, maxZ: 65.5 } as Box,
  /** 광산 굴 안(대충 크게 잡음, 확인 필요). 입구는 (-30.8, 17.6), 굴은 서쪽으로 */
  mine: { minX: -120, maxX: -26, minZ: -20, maxZ: 55 } as Box,
  /** 고양이(방석 가운데). 조공 자리는 여기서 남쪽(+z)으로 크기에 따라 나온다 */
  cat: { x: 0, z: -35.2 },
  /** 고양이 앞마당 단(둥근 단)의 반지름. lab/mapWorld.ts B.daisR 9 × K 2.2. 서버가 털을 이 안쪽에만 떨어뜨림 */
  daisR: 19.8,
  /** 처음 나타나는 자리 */
  spawn: { x: 0, z: -23.1 },
  /** 진상품 가게(츄르 사기). 지금은 가게 가운데 + 넉넉한 반지름. 계산대 자리로 바꾸면 더 정확 */
  snackShop: { x: 20.9, z: 11, r: 8 } as Spot,
  /** 곡괭이 상점. 위와 같음 */
  pickaxeShop: { x: -18.7, z: 37.4, r: 8 } as Spot,
  /**
   * 집사 옷장(앞마당 계단 앞 동쪽 옆). 정장은 여기서만 입는다. lab/mapWorld.ts 가 이 값으로 옷장을 놓는다(손으로 옮겨 적지 않음).
   * x·z = 옷장 가운데, rot = 앞(+z)이 보는 방향(라디안, 서쪽 길 쪽), r = 서버가 보는 넉넉한 반지름(가운데 기준)
   */
  wardrobe: { x: 11, z: -9.5, r: 5.5, rot: -Math.PI / 2 + 0.5 } as Spot & { rot: number }, // 앞이 남서쪽(길·카메라 쪽)
  /** 광석 종류(번호 = 폰이 보내는 hit 의 i) */
  ores: ORE_LIST,
  /** 광석 세계 좌표 [x, z] (ores 와 같은 순서). null 이면 서버는 "광산 안에 있나"만 본다 */
  orePos: loadOrePos(),
};

/** 범위 안인가 */
export function inBox(b: Box, x: number, z: number): boolean {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

/** 마을인지 광산인지(둘 다 아니면 null) */
export function zoneOf(x: number, z: number): 'village' | 'mine' | null {
  if (inBox(MAP_POINTS.village, x, z)) return 'village';
  if (inBox(MAP_POINTS.mine, x, z)) return 'mine';
  return null;
}
