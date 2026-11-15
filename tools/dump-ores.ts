// 광석 세계 좌표 뽑기(.mjs 시험 도구용): 광산 모델의 oreSpots()(광산 로컬, = shared/mineShape.ts MINE_ORES 표) + 입구 자리(shared/mapPoints.ts MINE.door, 지금 (0,-34))
//   → 로컬을 세계로 바꾸는 식은 lab/mapMineXf.ts(맵 시험장이 쓰는 것과 같은 파일, 회전 MINE.rot) → shared/mineOres.json
// 사용(프로젝트 폴더에서): node tools/dump-ores.ts [--door=x,z]
//   Vite 가 TS 파일들을 불러 준다(브라우저·화면 필요 없음). 다른 입구 자리로 시험할 때만 --door=0,-34 처럼 직접 준다.
// 광석 순서·종류가 shared/mapPoints.ts 의 ores 와 다르거나 세계 좌표가 MAP_POINTS.orePos 와 다르면 파일을 쓰지 않고 실패한다.
import * as V from 'vite';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

interface XZ { x: number; z: number }
interface Box { minX: number; maxX: number; minZ: number; maxZ: number }
type Mod = Record<string, unknown>;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(root, 'shared/mineOres.json');
const r2 = (v: number) => Math.round(v * 100) / 100;

const server = await V.createServer({
  root, configFile: false, logLevel: 'error', appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
let runner: { import(id: string): Promise<Mod> } | null = null;
/** 루트 기준 경로('/lab/x.ts')의 모듈을 불러온다. 새 Vite 에서 ssrLoadModule 이 없으면 module runner 로 */
async function load(id: string): Promise<Mod> {
  const s = server as unknown as { ssrLoadModule?: (id: string) => Promise<Mod>; environments?: { ssr: unknown } };
  if (typeof s.ssrLoadModule === 'function') return await s.ssrLoadModule(id);
  const make = (V as unknown as { createServerModuleRunner?: (env: unknown) => { import(id: string): Promise<Mod> } }).createServerModuleRunner;
  if (!make || !s.environments) throw new Error('이 Vite 에서는 모듈을 불러오는 방법을 못 찾음');
  runner ??= make(s.environments.ssr);
  return await runner.import(id);
}

function doorFromArgs(): XZ | null {
  const a = process.argv.find((s) => s.startsWith('--door='));
  if (!a) return null;
  const [x, z] = a.slice(7).split(',').map(Number);
  if (!Number.isFinite(x) || !Number.isFinite(z)) throw new Error('--door=x,z 모양이 틀림');
  return { x, z };
}

try {
  const interior = (await load('/src/world/mine/interior.ts')) as unknown as { oreSpots(): { pos: { x: number; z: number }; type: string }[] };
  const xf = (await load('/lab/mapMineXf.ts')) as unknown as { mineToWorld(ox: number, oz: number, lx: number, lz: number): XZ };
  const pts = (await load('/shared/mapPoints.ts')) as unknown as {
    MAP_POINTS: { ores: string[]; mine: Box }; MINE: { door: XZ }; inBox(b: Box, x: number, z: number): boolean;
  };
  const door = doorFromArgs() ?? pts.MINE.door; // 입구 자리는 shared/mapPoints.ts MINE.door 한 곳(화면 lab/mapMineXf.ts MINE_DOOR 도 같은 값)

  const spots = interior.oreSpots();
  const want = pts.MAP_POINTS.ores;
  if (spots.length !== want.length || spots.some((s, i) => s.type !== want[i])) {
    throw new Error(`광석 순서·종류가 shared/mapPoints.ts 의 ores 와 다름\n  광산: ${spots.map((s) => s.type).join(',')}\n  표:   ${want.join(',')}\n  → mapPoints.ts 의 ORE_LIST 를 광산 쪽에 맞춰 고친 뒤 다시`);
  }

  const ores = spots.map((s) => { const w = xf.mineToWorld(door.x, door.z, s.pos.x, s.pos.z); return [r2(w.x), r2(w.z)]; });
  const want2 = (pts.MAP_POINTS as unknown as { orePos: [number, number][] | null }).orePos;
  if (!doorFromArgs() && (!want2 || ores.some(([x, z], i) => Math.abs(x - want2[i][0]) > 0.02 || Math.abs(z - want2[i][1]) > 0.02))) throw new Error('화면 광석 자리와 shared/mapPoints.ts orePos 가 다름(입구 자리·변환 식 확인)');
  console.log(`입구 자리 (${door.x}, ${door.z}) 기준 광석 ${ores.length}개`);
  ores.forEach(([x, z], i) => {
    const out = !pts.inBox(pts.MAP_POINTS.mine, x, z);
    console.log(`  ${String(i).padStart(2)} ${want[i].padEnd(8)} x ${String(x).padStart(8)}  z ${String(z).padStart(7)}${out ? '   ← 경고: MAP_POINTS.mine 범위 밖(서버가 이동을 거절함)' : ''}`);
  });

  const text = '{\n'
    + '  "note": "tools/dump-ores.ts 가 만든 파일(광석 세계 좌표, 순서 = shared/mapPoints.ts ores). 손으로 고치지 않는다.",\n'
    + `  "types": ${JSON.stringify(want)},\n`
    + '  "ores": [\n' + ores.map((p) => `    ${JSON.stringify(p)}`).join(',\n') + '\n  ]\n}\n';
  writeFileSync(OUT, text, 'utf8');
  console.log(`썼음: ${OUT}`);
} catch (e) {
  console.error('실패:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await server.close();
}
