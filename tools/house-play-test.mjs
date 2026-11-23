// 거실 놀이(lab/house.html?play=1) 자동 점검: 고양이를 고정 걸음으로 움직여 거실장·소파·협탁에 오르고 물건을 쳐서 떨어뜨림.
// 상태마다 디딘 발 미끄러짐·뚫음, 착지 앞발 오차, 물건(떨어짐·깨짐·깨어 있는 수), 집사 연결(잡힘 → 방석, 치우기)을 표로.
// 사용: BASE=http://localhost:5182 node tools/house-play-test.mjs [사진 앞글자]   (PC: DESKTOP=1 VP=1600x900, 영상: VIDEO=1)
// 점프는 사람처럼(11-23): 바라보는 쪽으로 pre 걸음 걸어가서 스페이스를 hold 걸음 누르고, 처음 air 걸음 동안 그쪽을 누름(게임이 갈 곳을 고르지 않음)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const shot = process.argv[2] ?? '';
const [VW, VH] = (process.env.VP || '390x844').split('x').map(Number);
const desktop = process.env.DESKTOP === '1';
const base = process.env.BASE || 'http://localhost:5182';
mkdirSync('shots/houseplay', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({
  viewport: { width: VW, height: VH }, deviceScaleFactor: desktop ? 1 : 2, isMobile: !desktop, hasTouch: !desktop,
  ...(process.env.VIDEO ? { recordVideo: { dir: 'shots/houseplay/video', size: { width: VW, height: VH } } } : {}),
});
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(`${base}/lab/house.html?play=1&stats=1&fs=0`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house, null, { timeout: 90000, polling: 300 }).catch((e) => { console.log(logs.join('\n')); throw e; });

const H = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'a', c)(window.__house, a), [code, a]);
const deg = (d) => ({ mx: Math.sin(d * Math.PI / 180), mz: Math.cos(d * Math.PI / 180) });
const sim = (n, inp = {}) => H(`h.player.sim(a[0], a[1]); const s = h.player.state; return { mode: s.mode, x: +s.x.toFixed(3), y: +s.y.toFixed(3), z: +s.z.toFixed(3), yaw: Math.round(s.yaw * 57.3), ground: s.ground, ground: +s.ground.toFixed(3) };`, n, inp);
const jumpGo = (pre, hold, air = 30) => H(`const [pre, hold, air] = a, P = h.player, y = P.state.yaw, d = { mx: Math.sin(y), mz: Math.cos(y) };
  if (pre) P.sim(pre, d); P.sim(1, { jump: true, jumpHeld: hold > 1, ...d }); for (let i = 1; i < air; i++) P.sim(1, { jumpHeld: i < hold, ...d });`, pre, hold, air);
const reset = (x, z, yaw, g = 0) => H('h.player.reset(a[0], a[1], a[2], a[3]);', x, z, yaw, g); // 점검 표는 모든 장면을 모아서
const items = () => H('return h.physics.items().filter((i) => i.broken || i.y < 0.2).map((i) => i.id + (i.broken ? "(깨짐)" : "") + "@" + i.y.toFixed(2)).join(" ");');
let pic = 0;
async function snap(tag) {
  if (!shot) return;
  await page.waitForTimeout(300);
  const f = `shots/houseplay/${shot}-${String(++pic).padStart(2, '0')}-${tag}.png`;
  await page.screenshot({ path: f });
  console.log('사진', f);
}
const out = [];
const log = (k, v) => { out.push(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`); };

if (process.env.VIDEO) {
  await H('h.player.reset(0.1, -1.25, 180, 0)');
  await page.waitForTimeout(800);
  await H(`h.player.script(a[0])`, [
    { n: 30 }, { n: 30, ...deg(180) }, { n: 1, jump: true, ...deg(180) }, { n: 29, ...deg(180) }, { n: 80 }, { n: 70, ...deg(90) }, { n: 30 }, { n: 1, paw: true }, { n: 150 },
    { n: 50, ...deg(0) }, { n: 20 }, { n: 20, ...deg(0) }, { n: 1, jump: true, ...deg(0) }, { n: 29, ...deg(0), jumpHeld: false }, { n: 70 }, { n: 45, ...deg(0), run: true }, { n: 1, jump: true, ...deg(0) }, { n: 110 },
    { n: 1, paw: true }, { n: 160 }, { n: 30, ...deg(-90) }, { n: 1, paw: true }, { n: 160 },
  ]);
  while (await H('return h.player.scriptLeft()') > 0) await page.waitForTimeout(300);
  await page.waitForTimeout(1200);
  log('영상 뒤 떨어진 물건', await items());
} else {
  await H('h.manual = true');
  await snap('start');
  // 1. 거실장 오르기 → 앞발 → 옆으로 → 앞발
  await reset(0.1, -1.3, 180);
  await jumpGo(30, 18, 20); await snap('stand-air'); await sim(90); // 끝까지 꾹이면 TV 화면까지 날아가 붙음(벽 타기) → 0.3초만
  log('거실장 점프(30걸음 걸어 0.3초)', await sim(1)); await snap('on-stand');
  await sim(1, { paw: true }); await sim(30); await snap('stand-swipe'); await sim(150);
  await sim(70, deg(90)); await sim(30); await sim(1, { paw: true }); await sim(200);
  log('거실장에서 친 뒤', await items());
  // 2. 내려와서 소파 앉는 면 → 사과·책 치기
  await reset(0.05, 0.85, 0);
  await jumpGo(20, 12); await sim(80);
  log('소파 점프(20걸음 걸어 0.2초)', await sim(1)); await snap('on-sofa');
  await sim(1, { paw: true }); await sim(200); await sim(30, deg(90)); await sim(1, { paw: true }); await sim(200);
  // 2b. 소파 앉는 면 → 등받이(오늘의 말썽: 등받이에 올라가기)
  await reset(0.1, 1.6, 0, 0.42);
  await jumpGo(0, 24); await sim(80);
  log('등받이 점프(0.4초)', await sim(1)); await snap('on-back');
  // 2c. 등받이 → 긴 선반 아래 단 → 오른쪽 끝에서 위 단(와르르)
  await reset(0.3, 2.1, 0, 0.83);
  await jumpGo(0, 12, 15); await sim(85);
  log('선반 1단 점프(0.2초)', await sim(1)); await snap('on-shelf1');
  await sim(90, deg(90)); await sim(20);
  await reset(1.9, 2.3, -90, 1.2);
  await jumpGo(50, 24); await sim(80);
  log('선반 2단 점프(50걸음 걸어 0.4초)', await sim(1)); await snap('on-shelf2');
  log('선반 뒤 한 판', await H('return h.round.stats()'));
  // 3. 협탁 위로(머그·리모컨이 있는 곳) — 올라서며 밀어 떨어뜨림
  await reset(-1.2, 1.15, 0);
  await jumpGo(20, 18); await snap('side-air'); await sim(150);
  log('협탁 점프(20걸음 걸어 0.3초)', await sim(1)); await snap('on-side');
  await sim(1, { paw: true }); await sim(200);
  log('떨어진 물건', await items());
  log('깨어 있는 물건(≤20)', await H('return h.physics.awakeCount()'));
  // 4. 높은 데서 내려오기
  await sim(40, deg(180)); await jumpGo(0, 1); await sim(90);
  log('협탁에서 내려옴(톡)', await sim(1));
  // 5. 집사 연결: 떨어진 물건 목록 → 하나 치우기 → 잡힘
  const down = await H('return h.human.propsDown().map((p) => p.id)');
  log('propsDown', down);
  if (down.length) { await H('h.human.restoreProp(a[0])', down[0]); log('치운 뒤', await H('return h.human.propsDown().map((p) => p.id)')); }
  await H('h.human.onCaught()'); await page.waitForTimeout(800);
  log('잡힌 뒤 고양이', await sim(1));
  await snap('caught-bed');
  log('소리 신호', await H('let n = 0; h.human.onNoise(() => n++); h.player.reset(0.1, -1.3, 180, 0); h.player.sim(1, { jump: true }); h.player.sim(100); return n + "번(점프 착지)";'));
  log('오늘의 말썽', await H('return h.missions.done()'));
  log('한 판', await H('return h.round.stats()'));
  log('meter', await H('return h.player.meter.report()'));
}
for (const l of out) console.log(l);
if (logs.length) console.log('콘솔:\n' + logs.slice(0, 15).join('\n'));
const v = page.video();
await ctx.close();
if (v) console.log('영상', await v.path());
await browser.close();
