// '다음 목표' 한 줄 시험(lab/house/goalHud.ts, 12-04): 폰 390×844 · PC 1600×900 에서
//  시작 → 점수 더하기(줄의 남은 점수가 진짜 게이지 점수대로 주는가) → 서재 열림(알림·'가 보세요'·화살표) → 서재 들어감 → 안방 열림 → 안방 들어감 → 탈출 직전.
//  매 장면 사진 shots/goal/<기기>-<장면>.png + 위쪽 화면 글자끼리 안 겹치나(게이지·왼쪽 판·조이스틱·단추) · 이야기 자막 중 숨김 · 빠른 판엔 없음.
// 사용: BASE=http://localhost:5291 node tools/goal-test.mjs [phone|pc|both]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = process.env.BASE || 'http://localhost:5291';
const OUT = 'shots/goal';
const which = process.argv[2] ?? 'both';
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, info) => { console.log(`${ok ? 'OK ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(info ?? '')}`); if (!ok) fails++; };

const read = (page) => page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const q = e.getBoundingClientRect(), cs = getComputedStyle(e); return { x0: q.left, y0: q.top, x1: q.right, y1: q.bottom, vis: q.width > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 }; };
  const h = window.__house, g = h.grow;
  return { text: document.querySelector('.hg-goal')?.textContent ?? null, on: !!document.querySelector('.hg-goal.on'), toast: document.querySelector('.hg-toast.on')?.textContent ?? null,
    arrow: !!document.querySelector('.hg-arrow.on'), pts: g.pts, all: g.allPts, total: g.total,
    goal: r('.hg-goal'), top: r('.hr-top'), card: r('.hm-list'), joy: r('.joy'), btns: r('.cp-btns'), tip: r('.ht-tip') };
});
const hit = (a, b) => a && b && a.vis && b.vis && a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 1 && b.y0 < a.y1 - 1;

async function run(browser, kind) {
  const phone = kind === 'phone';
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${base}/lab/house.html?play=1&fs=0&butler=0${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house && document.getElementById('load')?.classList.contains('off'), null, { timeout: 120000 });
  await wait(1500);
  const shot = (n) => page.screenshot({ path: `${OUT}/${kind}-${n}.png` });
  const overlaps = (s, tag) => {
    check(`${kind} ${tag}: 목표 줄이 게이지와 안 겹침`, !hit(s.goal, s.top), [s.goal, s.top]);
    check(`${kind} ${tag}: 목표 줄이 왼쪽 판과 안 겹침`, !hit(s.goal, s.card), [s.goal, s.card]);
    check(`${kind} ${tag}: 목표 줄이 조이스틱·단추와 안 겹침`, !hit(s.goal, s.joy) && !hit(s.goal, s.btns));
    check(`${kind} ${tag}: 왼쪽 판이 시작 안내와 안 겹침`, !hit(s.card, s.tip), [s.card, s.tip]);
  };

  // 1) 시작: 서재까지 남은 점수 = ceil(0.4 × 전체 − 지금)
  let s = await read(page);
  const need0 = Math.ceil(0.4 * s.all - s.pts - 1e-6);
  await shot('1-start');
  check(`${kind} 시작: 줄이 보임`, s.on, s);
  check(`${kind} 시작: '서재' + 진짜 남은 점수 ${need0}점`, /서재/.test(s.text) && s.text.includes(`${need0}점`), s.text);
  overlaps(s, '시작');
  // 2) 점수 더하기 → 남은 점수가 줄어듦
  await page.evaluate(() => window.__house.grow.add(4));
  await wait(400);
  await page.evaluate(() => window.__house.grow.add(4)); // 머그 반 개씩 두 번(머그 깨기 = break 8 × pts 1)
  await wait(1600);
  s = await read(page);
  const need1 = Math.ceil(0.4 * s.all - s.pts - 1e-6);
  await shot('2-mid');
  check(`${kind} 중간: 남은 점수가 줄어 ${need1}점(${need0} → ${need1})`, need1 < need0 && s.text.includes(`${need1}점`), s.text);
  // 3) 이야기 자막이 떠 있는 동안 숨김
  await page.evaluate(() => document.body.classList.add('st-on')); await wait(100);
  s = await read(page);
  check(`${kind} 자막 중에는 목표 줄 숨김`, !s.goal.vis);
  await page.evaluate(() => document.body.classList.remove('st-on'));
  // 4) 서재 열림 → 알림 + '서재로 가 보세요' + 화살표
  await page.evaluate(async () => { const r = window.__house.rooms; await r.load(); r.setOpen(true, true); await r.loadStudy(); r.setStudyOpen(true); });
  await wait(1700);
  s = await read(page);
  await shot('3-study-open');
  check(`${kind} 서재 열림 알림`, /서재가 열렸어요/.test(s.toast ?? ''), s.toast);
  check(`${kind} '서재로 가 보세요' + 화살표`, /서재/.test(s.text) && /가 보세요/.test(s.text) && s.arrow, [s.text, s.arrow]);
  overlaps(s, '서재 열림');
  // 5) 복도에서(카메라가 서재 문 쪽) 화살표가 문 위에
  await page.evaluate(() => { const P = window.__house.player; P.reset(3.4, -3.0, -90, 0); P.cam.reset(3.4, 0, -3.0, -Math.PI / 2); });
  await wait(1500);
  await shot('4-hall-arrow');
  // 6) 서재 들어감 → 다음: 안방
  await page.evaluate(() => { const P = window.__house.player; P.reset(1.2, -4.5, 180, 0); });
  await wait(700);
  s = await read(page);
  const needB = Math.ceil(0.6 * s.all - s.pts - 1e-6);
  check(`${kind} 서재 들어감 → '안방 열기 — ${needB}점 더'`, /안방/.test(s.text) && s.text.includes(`${needB}점`) && !s.arrow, s.text);
  await shot('5-in-study');
  // 7) 안방 열림(서재 안에서) → 알림 뒤 '안방으로 가 보세요' + 화살표
  await page.evaluate(async () => { const r = window.__house.rooms; await r.loadBed(); r.setBedOpen(true); });
  await wait(1700);
  s = await read(page);
  check(`${kind} 안방 열림 알림`, /안방이 열렸어요/.test(s.toast ?? ''), s.toast);
  await wait(2200);
  s = await read(page);
  await shot('6-bed-hint');
  check(`${kind} '안방으로 가 보세요' + 화살표`, /안방/.test(s.text) && /가 보세요/.test(s.text) && s.arrow, [s.text, s.arrow]);
  overlaps(s, '안방 힌트');
  // 8) 안방 들어감 → 다음: 현관 탈출, 어른 구간 거의 다 참
  await page.evaluate(() => { const h = window.__house, P = h.player; P.reset(6.0, 3.6, 0, 0); P.cam.reset(6.0, 0, 3.6, Math.PI); });
  await wait(600);
  await page.evaluate(() => { const g = window.__house.grow; g.jumpTo(2); g.add(g.stats().full - 9.5); });
  await wait(2700); // 어른 도장 알림(2.2초)이 지나간 뒤
  s = await read(page);
  const needE = Math.ceil(s.all - s.pts - 1e-6);
  await shot('7-near-escape');
  check(`${kind} 탈출 직전: '현관으로 탈출 — ${needE}점 더'`, /현관/.test(s.text) && s.text.includes(`${needE}점`) && needE === 10, s.text);
  overlaps(s, '탈출 직전');
  // 9) 가득 → 줄 숨김('말썽 가득!' 과 탈출 장면)
  await page.evaluate(() => window.__house.grow.add(20));
  await wait(500);
  s = await read(page);
  check(`${kind} 가득 차면 목표 줄 숨김`, !s.on, s.text);
  check(`${kind} 오류 없음`, errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}
async function quick(browser) { // 빠른 판에는 목표 줄 없음
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${base}/lab/house.html?quick=1&fs=0&device=touch`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house, null, { timeout: 120000 }).catch(() => {});
  await wait(4000);
  check('빠른 판: 목표 줄 없음', !(await page.$('.hg-goal')));
  await ctx.close();
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
if (which !== 'pc') await run(browser, 'phone');
if (which !== 'phone') await run(browser, 'pc');
await quick(browser);
await browser.close();
console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과');
process.exit(fails ? 1 : 0);
