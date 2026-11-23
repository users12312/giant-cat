// 거실 놀이 벽 타기 시험(11-23 '스파이더맨'): 고정 걸음(1/60초)으로 붙기·오르기·옆으로·벽 점프·올라서기·놓기를 확인하고 사진(shots/houseplay/climb-<phone|pc>-N.png).
// A 커튼에 걸어 들어가 붙음 → 위로 → 옆으로 → 벽 점프(공중에서 선반 쪽) → 뒷벽에 붙음 → 아래로 → 위 선반(1.55)에 내려섬
// B 벽을 타고 오르다 머리 위 선반(1.2)에 올라섬 · C 조리대 옆면 → 윗면(0.9)에 올라섬 · D 빈 벽 → 천장에서 놓고 바닥으로 · E 바닥에서 붙었다 S → 내려섬
// 사용: BASE=http://localhost:5191 node tools/house-climb-test.mjs [phone|pc]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5182';
const kind = process.argv[2] ?? 'phone';
const desktop = kind === 'pc';
mkdirSync('shots/houseplay', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] });
const ctx = await browser.newContext({ viewport: desktop ? { width: 1600, height: 900 } : { width: 390, height: 844 }, deviceScaleFactor: desktop ? 1 : 2, isMobile: !desktop, hasTouch: !desktop });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(base + '/lab/house.html?play=1&butler=0&fs=0', { waitUntil: 'load' });
await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
const S = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'a', c)(window.__house, a), [code, a]);
const st = () => S('const s = h.player.state; return { mode: s.mode, x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), g: +s.ground.toFixed(2) };');
/** inp 로 최대 n 걸음, cond(상태 s) 가 참이면 멈춤 */
const until = (n, inp, cond) => S(`const P = h.player, f = new Function('s', a[2]); for (let i = 0; i < a[0]; i++) { P.sim(1, a[1]); if (f(P.state)) return i + 1; } return -1;`, n, inp, 'return ' + cond);
let ok = 0, n = 0, pic = 0;
const check = async (name, pass) => { n++; if (pass) ok++; console.log(`${pass ? '통과' : '실패'} · ${name} → ${JSON.stringify(await st())}`); };
const snap = async () => { await page.waitForTimeout(350); await page.screenshot({ path: `shots/houseplay/climb-${kind}-${++pic}.png` }); };
await S('h.manual = true');

// A 커튼 → 벽 점프 → 뒷벽 → 위 선반
await S('h.player.reset(-2.2, 1.6, -90, 0);');
await until(90, { mx: -1 }, "s.mode === 'climb'"); await check('A 커튼에 걸어 들어가면 붙음', (await st()).mode === 'climb');
await S('h.player.sim(150, { mx: -1 })'); await check('A 위로 오름(커튼 위 끝에서 매달림)', (await st()).y > 1.8 && (await st()).mode === 'climb'); await snap();
await S('h.player.sim(60, { mx: -1, mz: 0.6 })'); await check('A 옆으로', (await st()).z > 1.85);
await S('h.player.sim(1, { jump: true, mz: 1 }); h.player.sim(20, { mx: 1, mz: 1 })'); await check('A 벽 점프(공중)', (await st()).mode === 'air'); await snap();
await S('h.player.sim(10, { mx: 1, mz: 1 }); h.player.sim(60)'); await check('A 뒷벽에 붙음', (await st()).mode === 'climb');
await until(120, { mz: -1 }, "s.mode !== 'climb'"); await S('h.player.sim(40)'); await check('A 아래로 → 위 선반(1.55)에 내려섬', Math.abs((await st()).g - 1.55) < 0.01); await snap();
// B 벽 → 머리 위 선반(1.2)
await S('h.player.reset(1.9, 1.9, 0, 0);');
await until(300, { mz: 1 }, "s.mode !== 'climb' && s.ground > 1.1"); await S('h.player.sim(40)'); await check('B 벽을 오르다 머리 위 선반(1.2)에 올라섬', Math.abs((await st()).g - 1.2) < 0.01);
// C 조리대 옆면 → 윗면
await S('h.player.reset(5.0, -1.2, 180, 0);');
await until(300, { mz: -1 }, "s.mode !== 'climb' && s.ground > 0.8"); await S('h.player.sim(40)'); await check('C 조리대 옆면 → 윗면(0.9)에 올라섬', Math.abs((await st()).g - 0.9) < 0.03);
// D 빈 벽 → 천장에서 놓음 → 바닥
await S('h.player.reset(2.9, -1.6, 180, 0);');
await until(90, { mz: -1 }, "s.mode === 'climb'");
const dropAt = await until(400, { mz: -1 }, "s.mode === 'air'"); await S('h.player.sim(90)'); await check('D 빈 벽 꼭대기(천장)에서 놓고 바닥에 내림', dropAt > 0 && (await st()).g < 0.02);
// E 바닥에서 붙었다가 S → 내려섬
await S('h.player.reset(2.9, -1.6, 180, 0);');
await until(90, { mz: -1 }, "s.mode === 'climb'"); await S('h.player.sim(20, { mz: -1 })');
await until(90, { mz: 1 }, "s.mode !== 'climb'"); await S('h.player.sim(10)'); await check('E 바닥 가까이에서 S → 벽을 등지고 내려섬', (await st()).mode !== 'climb' && (await st()).g < 0.02);
console.log(`\n${ok}/${n} 통과`, errs.length ? '\n오류: ' + errs.join('\n') : '');
await browser.close();
