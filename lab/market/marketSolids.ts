// 시장 '고양이가 보는 모양'(HouseWorld): public/models/market-solids.json(블렌더 tools/blender/market_solids.py 가 market_build 장면에서 뽑음)을 상자 목록으로.
//  · boxes = 좌판·얼음·냉장고·상자·자루·선반·간판·셔터 통·칸막이·평상·보 … 그대로(보는 RULES.houseMarket.beamWide 로 넓힘 — 1.5 m 고양이가 0.2 m 보 위에서 버팀)
//  · awns = 기울어진 천막 → awnStrips 줄의 얇은 판(줄마다 높이를 조금씩 낮춤, 차이는 걸어 넘는 턱보다 작음). 한쪽 판(oneWay): 좌판이 천막 밑이라
//    밑에서 뛰어 천을 뚫고 올라가 위에 섬(머리·옆은 안 막음 — 천막이 좌판을 덮어 다른 길이 없음)
//  · shops = 점포 덩어리(닫힌 칸 = 바닥부터, 열린 칸 = 안 천장 2.5 m 부터 위로 막힘) · roofs = 지붕(처마 4.2 · 박공은 띠) — 머리·카메라를 막음
// 상자가 약 600개라 매 화면 고양이 둘레(near m) 것만 world.solids 에 담음(조작·카메라 계산이 가벼움). 물리(cannon)는 처음에 전체로 만듦(all()).
// 움직이는 물건이 붙박이가 되며 넣는 상자('item:…')는 그대로 둠.
import type { HouseWorld, Solid } from '../../shared/houseWorld';
import { RULES } from '../../shared/rules';

const MR = RULES.houseMarket;

interface SolidsJson {
  boxes: [string, number, number, number, number, number, number][];
  awns: [number, number, number, number, number, number][];
  shops: [number, number, number, number, number][];
  roofs: [number, number, number, number, number][];
  bounds: { x0: number; x1: number; z0: number; z1: number; ceil: number };
  sky: { x0: number; x1: number; z0: number; z1: number };
}

const TOP = 20;

export async function loadMarketWorld(base = '/models/') {
  const J: SolidsJson = await (await fetch(base + 'market-solids.json')).json();
  const stat: Solid[] = [];
  for (const [name, x0, x1, y0, y1, z0, z1] of J.boxes) {
    if (name === 'tie' && y1 > 3.95) { // 보: 짧은 쪽을 beamWide 로(가운데 그대로)
      const wx = x1 - x0, wz = z1 - z0, W = MR.beamWide;
      if (wx < wz) stat.push({ name, x0: (x0 + x1) / 2 - W / 2, x1: (x0 + x1) / 2 + W / 2, z0, z1, y0, y1 });
      else stat.push({ name, x0, x1, z0: (z0 + z1) / 2 - W / 2, z1: (z0 + z1) / 2 + W / 2, y0, y1 });
      continue;
    }
    // 얼음 판은 7° 기울어 둘레 상자 윗면(0.99)이 실제 면보다 높음 → 그 위 생선(바닥 0.919)이 상자에 박혀 안 밀림. 윗면을 생선 바닥 아래로
    stat.push({ name, x0, x1, z0, z1, y0, y1: name === 'ice' ? Math.min(y1, 0.91) : y1 });
  }
  for (const [xf, xo, z0, z1, hi, lo] of J.awns) { // 천막: 앞면(xf) → 바깥 끝(xo), 높이 hi → lo
    const n = MR.awnStrips;
    for (let i = 0; i < n; i++) {
      const a = xf + (xo - xf) * i / n, b = xf + (xo - xf) * (i + 1) / n, h = hi + (lo - hi) * (i + 0.5) / n;
      stat.push({ name: 'awning', x0: Math.min(a, b), x1: Math.max(a, b), z0, z1, y0: h - 0.04, y1: h, oneWay: true }); // 천은 밑에서 뚫고 올라가 위에 섬
    }
  }
  for (const [x0, x1, z0, z1, y0] of J.shops) stat.push({ name: 'shop', x0, x1, z0, z1, y0, y1: TOP });
  for (const [x0, x1, z0, z1, y0] of J.roofs) stat.push({ name: 'roof', x0, x1, z0, z1, y0, y1: TOP });
  const b = J.bounds;
  const world: HouseWorld = { solids: stat.slice(), x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, ceil: b.ceil };
  const statSet = new Set(stat);
  let cx = 1e9, cz = 1e9;
  return {
    world, sky: J.sky,
    /** 처음 물리(cannon) 만들 때: 전체 상자 */
    all: () => stat,
    /** 고양이 둘레만 담기(매 화면, 0.5 m 넘게 움직였을 때만 다시 고름) */
    focus(x: number, z: number, force = false) {
      if (!force && Math.hypot(x - cx, z - cz) < 0.5) return;
      cx = x; cz = z;
      const R = MR.near, keep = world.solids.filter((s) => !statSet.has(s)); // 붙박이 물건 상자 등
      world.solids.length = 0;
      for (const s of stat) if (s.x1 > x - R && s.x0 < x + R && s.z1 > z - R && s.z0 < z + R) world.solids.push(s);
      world.solids.push(...keep);
    },
    /** (x,z) 가 천창 아래 끝 자리 안인가 */
    underSky: (x: number, z: number) => x > MR.sky.x0 && x < MR.sky.x1 && z > MR.sky.z0 && z < MR.sky.z1,
    count: () => stat.length,
  };
}
export type MarketWorld = Awaited<ReturnType<typeof loadMarketWorld>>;
