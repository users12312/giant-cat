// 시험 도구 실행기: TS 를 불러오는 시험 파일(.ts·.mjs)을 하나로 묶은 뒤 node 로 돌린다.
// 왜: shared/rules/ 나누기 뒤로 shared 파일이 확장자 없는 import 를 써서 plain node 로는 못 돈다.
// 묶기는 vite 에 딸린 rolldown(따로 설치 없음). 묶은 파일은 node_modules/.cache/run-ts/ 에 둔다.
// 사용: node tools/run-ts.mjs tools/room-cases.mjs [그 도구의 인자…]   (끝 코드는 도구의 끝 코드 그대로)
import { build } from 'rolldown';
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';

const [entry, ...args] = process.argv.slice(2);
if (!entry) { console.error('사용: node tools/run-ts.mjs <시험 파일> [인자…]'); process.exit(2); }
const outDir = resolve('node_modules/.cache/run-ts');
mkdirSync(outDir, { recursive: true });
const out = resolve(outDir, basename(entry, extname(entry)) + '.mjs');
await build({
  input: resolve(entry),
  platform: 'node',
  logLevel: 'warn',
  output: { file: out, format: 'esm' },
});
const r = spawnSync(process.execPath, [out, ...args], { stdio: 'inherit' });
process.exit(r.status ?? 1);
