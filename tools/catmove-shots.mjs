// 집고양이 동작 시험장(lab/catmove.html) 멈춘 화면 여러 장 + 자동 점검 표.
// 사용: node tools/catmove-shots.mjs <이름> <보기> <시각,시각,...|단계이름+초,...> [주소 추가 쿼리]
//   예: node tools/catmove-shots.mjs jump side 도약+0.3,도약+1.0,공중+0.1  (BASE=http://localhost:5181 로 개발 서버)
//   결과: shots/catmove/<이름>_<번호>.png, 콘솔에 단계별 '뚫음·미끄러짐' 표
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [name = 'cm', view = 'side', times = '도약+0.5', extra = ''] = process.argv.slice(2);
const [VW, VH] = (process.env.VP || '1280x720').split('x').map(Number);
const base = process.env.BASE || 'http://localhost:5180';
mkdirSync('shots/catmove', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: VW, height: VH } });
const logs = [];
page.on('pageerror', (e) => logs.push(e.message));
await page.goto(`${base}/lab/catmove.html?view=${view}&ui=0&speed=1${extra ? '&' + extra : ''}`, { waitUntil: 'load' });
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
await page.waitForFunction(() => window.__lab, null, { timeout: 30000, polling: 500 }).catch((e) => { console.log(logs.join('\n')); throw e; });
const segs = await page.evaluate(() => window.__lab.timeline);
const startOf = (n) => segs.find((s) => s.name === n)?.start ?? 0;
let i = 0;
for (const tk of times.split(',')) {
  const m = tk.match(/^(.+?)\+([\d.]+)$/);
  const t = m ? startOf(m[1]) + Number(m[2]) : Number(tk);
  await page.evaluate((x) => window.__lab.set(x), t);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `shots/catmove/${name}_${String(i).padStart(2, '0')}.png` });
  i++;
}
// 한 바퀴 끝까지 돌려 점검 표
const total = segs[segs.length - 1].start + segs[segs.length - 1].dur;
await page.evaluate((x) => window.__lab.set(x), total - 0.02);
console.log(JSON.stringify(await page.evaluate(() => ({ probe: window.__lab.probe(), fly: window.__lab.fly })), null, 1));
await browser.close();
for (const l of logs) console.log('[pageerror]', l);
