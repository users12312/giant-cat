// 온라인 시험: 폰 화면 2개로 ?online=1 접속 → 서로 보이는지 스크린샷. A 는 앞으로 조금 걸음
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] });
const mk = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); const p = await c.newPage(); const logs = []; p.on('console', (m) => { if (m.type() !== 'log' || /net|접속|서버/.test(m.text())) logs.push(m.text()); }); p.on('pageerror', (e) => logs.push('ERR ' + e.message)); await p.goto('http://localhost:5180/lab/map.html?online=1'); return { p, logs }; };
const A = await mk(); const B = await mk();
await A.p.waitForTimeout(5000);
await A.p.keyboard.down('KeyS'); await A.p.waitForTimeout(900); await A.p.keyboard.up('KeyS');
await A.p.keyboard.press('Digit1'); await A.p.waitForTimeout(1200);
await A.p.screenshot({ path: 'shots/online-A.png' }); await B.p.screenshot({ path: 'shots/online-B.png' });
console.log('A', A.logs.slice(-5)); console.log('B', B.logs.slice(-5));
await b.close();
