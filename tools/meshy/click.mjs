// Meshy 창: (x,y) 클릭 또는 글자 클릭 → 기다림 → 화면 찍기. 사용: node tools/meshy/click.mjs <x,y | text:글자 | none> <대기ms> <출력.png>
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
const [what, wait, out] = process.argv.slice(2);
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = b.contexts().flatMap((c) => c.pages()).find((x) => x.url().includes('meshy'));
if (what.startsWith('text:')) await p.getByText(what.slice(5), { exact: true }).first().click({ timeout: 8000 });
else if (what !== 'none') { const [x, y] = what.split(',').map(Number); await p.mouse.click(x, y); }
await p.waitForTimeout(Number(wait));
const s = await p.context().newCDPSession(p);
const { data } = await s.send('Page.captureScreenshot', { format: 'png' });
writeFileSync(out, Buffer.from(data, 'base64'));
console.log('url', p.url());
process.exit(0);
