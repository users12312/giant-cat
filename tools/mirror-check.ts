// 거울 검사(서버·화면 없음): 한 맵 대결 자리(shared/mapPoints.ts)와 AI 길 그래프(shared/aiBrain.ts)가 좌우 거울인지,
// 두 팀의 한 바퀴(광산 → 가게 둘 → 우리 냥님 → 광산) 거리가 같은지, 12배 냥님이 걷는 땅을 덮지 않는지 출력한다.
// 사용: server/node_modules/.bin/esbuild tools/mirror-check.ts --bundle --platform=node --format=esm --outfile=<임시>/mirror-check.mjs && node <임시>/mirror-check.mjs
import { TEAM_POINTS, SHOPS, MINE, WALK, MAP_POINTS, catSpot, inBox, zoneOf, type XZ, type Box } from '../shared/mapPoints';
import { PATH_GRAPH, route, suitFirst } from '../shared/aiBrain';
import { RULES } from '../shared/rules';
import type { TeamId } from '../shared/round';

let fails = 0;
const check = (name: string, ok: boolean, info = '') => { console.log(`${ok ? '통과' : '실패'} ${name}${info ? ' · ' + info : ''}`); if (!ok) fails++; };
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const mirPt = (a: XZ, b: XZ) => near(a.x, -b.x) && near(a.z, b.z);
const mirBox = (a: Box, b: Box) => near(a.minX, -b.maxX) && near(a.maxX, -b.minX) && near(a.minZ, b.minZ) && near(a.maxZ, b.maxZ);
const f = (p: XZ) => `(${+p.x.toFixed(2)}, ${+p.z.toFixed(2)})`;

// ① 팀 자리: [1] 이 [0] 의 거울인가(직접 다시 셈)
const [o, b] = TEAM_POINTS;
check('① 얼굴(조공 자리)', mirPt(o.face, b.face), `${f(o.face)} / ${f(b.face)}`);
check('① 바라보는 방향', near(o.dir.x, -b.dir.x) && near(o.dir.z, b.dir.z), `${f(o.dir)} / ${f(b.dir)}`);
check('① 모델 yaw', near(o.yaw, -b.yaw), `${o.yaw.toFixed(3)} / ${b.yaw.toFixed(3)}`);
check('① 1배 몸 가운데', mirPt(o.body1, b.body1), `${f(o.body1)} / ${f(b.body1)}`);
check('① 단', mirPt(o.dais, b.dais) && near(o.dais.r, b.dais.r), `${f(o.dais)} r ${o.dais.r}`);
check('① 시작 자리', mirPt(o.spawn, b.spawn), `${f(o.spawn)} / ${f(b.spawn)}`);
check('① 털 범위', mirBox(o.fur, b.fur), JSON.stringify(o.fur));
check('① 뒷마당', mirBox(o.backyard, b.backyard), JSON.stringify(o.backyard));
for (const s of [1, 5, 12]) {
  const c0 = catSpot(0, s), c1 = catSpot(1, s);
  check(`① ${s}배 몸·조공 자리`, mirPt(c0.body, c1.body) && near(c0.body.r, c1.body.r) && mirPt(c0.face, c1.face) && near(c0.face.r, c1.face.r),
    `몸 ${f(c0.body)} r ${c0.body.r.toFixed(2)} · 조공 ${f(c0.face)} r ${c0.face.r.toFixed(2)}`);
}

// ② 자리가 갈 수 있는 곳인가
for (const t of [0, 1] as TeamId[]) {
  const p = TEAM_POINTS[t];
  check(`② 팀${t} 시작·조공 자리가 마을`, zoneOf(p.spawn.x, p.spawn.z) === 'village' && zoneOf(p.face.x, p.face.z) === 'village');
  const c12 = catSpot(t, RULES.round.targetSize);
  const edge = c12.body.x - p.side * c12.body.r; // 몸 막힘 원의 걷는 땅 쪽 끝 x
  check(`② 팀${t} ${RULES.round.targetSize}배 몸 막힘 원이 걷는 땅 밖`, p.side < 0 ? edge <= WALK.minX + 2 : edge >= WALK.maxX - 2, `몸 가운데 ${f(c12.body)} r ${c12.body.r.toFixed(2)} → 안쪽 끝 x ${edge.toFixed(2)}`);
  check(`② 팀${t} 몸 가운데가 뒷마당 안`, inBox(p.backyard, c12.body.x, c12.body.z));
}
for (const [k, s] of [['snack', SHOPS.snack], ['pickaxe', SHOPS.pickaxe], ['wardrobeW', SHOPS.wardrobes[0]], ['wardrobeE', SHOPS.wardrobes[1]]] as const) check(`② ${k} 계산대가 마을`, zoneOf(s.counter.x, s.counter.z) === 'village', f(s.counter));
check('② 광산 입구는 광산 구역', zoneOf(MINE.door.x, MINE.door.z) === 'mine');
const ores = MAP_POINTS.orePos ?? [];
check('② 광석이 모두 굴 안', ores.length === MAP_POINTS.ores.length && ores.every(([x, z]) => zoneOf(x, z) === 'mine'), `${ores.length}개`);
check('① 광석이 좌우 거울(같은 종류가 x → -x 자리에)', ores.every(([x, z], i) => ores.some(([x2, z2], j) => MAP_POINTS.ores[j] === MAP_POINTS.ores[i] && Math.abs(x2 + x) < 0.01 && Math.abs(z2 - z) < 0.01)));
{ // 광석끼리 너무 붙지 않게(서서 칠 자리가 남게)
  let min = 1e9;
  ores.forEach(([x, z], i) => ores.forEach(([x2, z2], j) => { if (j > i) min = Math.min(min, Math.hypot(x - x2, z - z2)); }));
  check('② 광석끼리 2.4m 넘게 떨어짐', min > 2.4, `가장 가까운 두 광석 ${min.toFixed(2)}m`);
}

// ③ 길 그래프 거울(가게 계산대 3곳은 예외)
{
  const N = PATH_GRAPH.nodes, shops = new Set(['snack', 'pick', 'ward']);
  let bad = 0;
  for (const [k, p] of Object.entries(N)) {
    if (shops.has(k)) continue;
    const m = k.endsWith('W') ? k.slice(0, -1) + 'E' : k.endsWith('E') ? k.slice(0, -1) + 'W' : k;
    const q = N[m];
    if (!q || !(m === k ? near(p.x, 0) : mirPt(p, q))) { bad++; console.log('  거울 아님:', k, f(p)); }
  }
  check('③ 길목 점이 거울', bad === 0, `점 ${Object.keys(N).length}개 · 선 ${PATH_GRAPH.edges.length}개`);
}

// ④ 한 바퀴 거리(마을 부분, 광산 입구에서 시작해 입구로). 순서 = AI 가 쓰는 suitFirst
const flat = () => 0.5; // 길 휘기 없음
function tripLen(pts: XZ[]): number {
  let len = 0, at = pts[0];
  for (let i = 1; i < pts.length; i++) {
    for (const q of route(at, pts[i], flat, 0)) { len += Math.hypot(q.x - at.x, q.z - at.z); at = q; }
  }
  return len;
}
const lens: number[] = [];
for (const t of [0, 1] as TeamId[]) {
  const door = { x: MINE.door.x, z: MINE.door.z - 2 }, face = TEAM_POINTS[t].face, W = SHOPS.wardrobes[t].counter, S = SHOPS.snack.counter;
  const good = suitFirst(t) ? [door, W, S, face, door] : [door, S, W, face, door];
  const other = suitFirst(t) ? [door, S, W, face, door] : [door, W, S, face, door];
  const g = tripLen(good), x = tripLen(other);
  lens.push(g);
  console.log(`  팀${t}(${t ? '파랑' : '주황'}) ${suitFirst(t) ? '광산→옷장→진상품→냥님' : '광산→진상품→옷장→냥님'} ${g.toFixed(1)}m · 반대 순서 ${x.toFixed(1)}m`);
}
check('④ 두 팀 한 바퀴 거리가 같음(차이 3% 이하)', Math.abs(lens[0] - lens[1]) <= 0.03 * Math.max(lens[0], lens[1]), `${lens.map((v) => v.toFixed(1)).join(' / ')} m`);

console.log(fails ? `실패 ${fails}개` : '모두 통과');
process.exit(fails ? 1 : 0);
