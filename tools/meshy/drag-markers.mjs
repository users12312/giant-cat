// Meshy 리깅 마커 끌기: node tools/meshy/drag-markers.mjs out.png x1,y1>x2,y2 ...
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
const [out, ...moves] = process.argv.slice(2);
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = b.contexts().flatMap((c) => c.pages()).find((x) => x.url().includes('meshy'));
for (const m of moves) {
  const [a, c] = m.split('>'); const [x1, y1] = a.split(',').map(Number); const [x2, y2] = c.split(',').map(Number);
  await p.mouse.move(x1, y1); await p.mouse.down(); await p.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 5 }); await p.mouse.move(x2, y2, { steps: 5 }); await p.mouse.up();
  await p.waitForTimeout(250);
}
await p.waitForTimeout(500);
const s = await p.context().newCDPSession(p);
const { data } = await s.send('Page.captureScreenshot', { format: 'png' });
writeFileSync(out, Buffer.from(data, 'base64')); process.exit(0);
