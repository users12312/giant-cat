// Meshy 내려받기 폴더 지정 + 클릭 + 화면 찍기
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
const [dir, what, wait, out] = process.argv.slice(2);
const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
const p = b.contexts().flatMap((c) => c.pages()).find((x) => x.url().includes('meshy'));
const bs = await b.newBrowserCDPSession();
await bs.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir, eventsEnabled: true });
if (what.startsWith('text:')) await p.getByText(what.slice(5), { exact: true }).first().click({ timeout: 8000 });
else if (what !== 'none') { const [x, y] = what.split(',').map(Number); await p.mouse.click(x, y); }
await p.waitForTimeout(Number(wait));
const s = await p.context().newCDPSession(p);
const { data } = await s.send('Page.captureScreenshot', { format: 'png' });
writeFileSync(out, Buffer.from(data, 'base64')); process.exit(0);
