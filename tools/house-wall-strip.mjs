// 벽 타기 사진 띠(PC 1600×900, 고정 걸음): 커튼에 붙음 → 오름 → 옆으로 → 벽 점프 → 뒷벽에 붙음 → 아래로 → 위 선반에 내려섬.
// 결과: shots/jump/wall-strip.png (칸마다 단계·상태). 사용: BASE=http://localhost:5191 node tools/house-wall-strip.mjs
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5182';
mkdirSync('shots/jump', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(`${base}/lab/house.html?play=1&butler=0&fs=0`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
const H = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'a', c)(window.__house, a), [code, a]);
await H('h.manual = true; h.player.reset(-1.9, 1.6, -90, 0); h.player.cam.reset(-1.9, 0, 1.6, -Math.PI / 2);');
const steps = [
  ['커튼에 붙음', "const P = h.player; for (let i = 0; i < 120 && P.state.mode !== 'climb'; i++) P.sim(1, { mx: -1 }); P.sim(6, { mx: -1 });"],
  ['오름', 'h.player.sim(70, { mx: -1 })'],
  ['위 끝', 'h.player.sim(80, { mx: -1 })'],
  ['옆으로', 'h.player.sim(60, { mx: -1, mz: 0.6 })'],
  ['벽 점프', 'h.player.sim(1, { jump: true, mz: 1 }); h.player.sim(14, { mx: 1, mz: 1 })'],
  ['뒷벽에 붙음', "const P = h.player; for (let i = 0; i < 90 && P.state.mode !== 'climb'; i++) P.sim(1, i < 16 ? { mx: 1, mz: 1 } : {}); P.sim(20);"],
  ['아래로', 'h.player.sim(14, { mz: -1 })'],
  ['선반에 내려섬', "const P = h.player; for (let i = 0; i < 120 && P.state.mode === 'climb'; i++) P.sim(1, { mz: -1 }); P.sim(50);"],
];
const shots = [];
for (const [tag, code] of steps) {
  await H(code);
  await page.waitForTimeout(450);
  const s = await H('const s = h.player.state; return s.mode + " y" + s.y.toFixed(2) + " g" + s.ground.toFixed(2);');
  shots.push({ tag, s, img: (await page.screenshot({ type: 'jpeg', quality: 70 })).toString('base64') });
  console.log(tag, s);
}
const sheet = await browser.newPage({ viewport: { width: 1600, height: 450 } });
await sheet.setContent(`<body style="margin:0;background:#222;color:#fff;font:18px sans-serif;display:grid;grid-template-columns:repeat(4,400px)">${shots.map((s, i) => `<div style="position:relative"><img src="data:image/jpeg;base64,${s.img}" style="width:400px;display:block"><b style="position:absolute;left:6px;top:4px;text-shadow:0 0 4px #000">${i + 1}. ${s.tag} · ${s.s}</b></div>`).join('')}</body>`);
await sheet.screenshot({ path: 'shots/jump/wall-strip.png', fullPage: true });
await browser.close();
