// 빠른 판(1분 부수기 + 강화) 통째 시험: 시작 화면 → ?quick=1 → 거실 한 판(진짜 키·터치 입력) → 정산 → 강화소(도전·안전·실패·떨어짐) → [바로 한 판]
//  (능력이 놀이에 들어감: 크기·앞발 힘·쿵 범위) → 잡힘 -5초 → 저장한 단계로 시장(+5) → 빅캣(+8, 조각마다 동전) · 저장 망가짐 → 처음부터 · 콘솔 오류 0.
// 사진(PC 1600×900 · 폰 390×844) → shots/quick/<pc|phone>-NN-*.png
// 사용: BASE=http://localhost:5274 node tools/quick-test.mjs [pc|phone|all]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5274';
const which = process.argv[2] ?? 'all';
const OUT = 'shots/quick';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let fails = 0;
const check = (name, ok, v) => { if (!ok) fails++; console.log(`${ok ? '통과' : '실패'} · ${name}${v === undefined ? '' : ' → ' + (typeof v === 'string' ? v : JSON.stringify(v))}`); };

for (const kind of which === 'all' ? ['pc', 'phone'] : [which]) {
  const phone = kind === 'phone';
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  const cdp = phone ? await ctx.newCDPSession(page) : null;
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  let n = 0;
  const shot = (tag) => page.screenshot({ path: `${OUT}/${kind}-${String(++n).padStart(2, '0')}-${tag}.png` });
  const Q = (code) => page.evaluate((c) => new Function('q', 'h', c)(window.__quick, window.__quick?.host?.raw), code);
  const tapSel = async (sel) => { const b = await page.locator(sel).first().boundingBox(); if (phone) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
  /** 진짜 입력으로 몇 초 놀기: PC = W 누른 채 A/D 돌기 + F 앞발 + 스페이스 · 폰 = 왼쪽 조이스틱 끌기(터치) + [앞발]·[점프] 단추 */
  async function playFor(ms) {
    const t0 = Date.now();
    if (!phone) {
      await page.keyboard.press('KeyF'); await page.waitForTimeout(700); // 시작 자리 바로 앞 물건
      await page.keyboard.down('KeyW');
      for (let i = 0; Date.now() - t0 < ms; i++) {
        await page.keyboard.press('KeyF'); await page.waitForTimeout(260);
        if (i % 4 === 1) { const k = i % 8 === 1 ? 'KeyA' : 'KeyD'; await page.keyboard.down(k); await page.waitForTimeout(240); await page.keyboard.up(k); }
        if (i % 6 === 3) await page.keyboard.press('Space');
      }
      await page.keyboard.up('KeyW');
    } else {
      const jx = 90, jy = 640;
      { const b = await page.locator('.cp-btn', { hasText: '앞발' }).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(700); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: jx, y: jy, id: 1 }] });
      for (let i = 0; Date.now() - t0 < ms; i++) {
        const a = Math.sin(i * 0.7) * 0.6;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: jx + Math.sin(a) * 40, y: jy - Math.cos(a) * 40, id: 1 }] });
        await page.waitForTimeout(120);
        if (i % 2 === 0) { const b = await page.locator('.cp-btn', { hasText: '앞발' }).boundingBox(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: jx + Math.sin(a) * 40, y: jy - Math.cos(a) * 40, id: 1 }, { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 2 }] }); await page.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: jx + Math.sin(a) * 40, y: jy - Math.cos(a) * 40, id: 1 }] }); }
        await page.waitForTimeout(140);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
  }
  /** 판을 끝까지(남은 시간을 줄여) → 정산 사진 → [강화하러 가기] → 강화소 */
  async function toShop(tag) {
    await Q('q.round.skipTo(0.4)');
    await page.waitForSelector('.qs-wrap.on', { timeout: 8000 });
    await page.waitForTimeout(1500);
    if (tag) await shot(`settle-${tag}`);
    await tapSel('.qs-go');
    await page.waitForSelector('.qp.on', { timeout: 30000 });
    await page.waitForTimeout(900);
  }

  // ---- 0) 저장 망가짐 → 처음부터 ----
  await page.goto(`${base}/lab/house.html?title=1&fs=0${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.setItem('bigcat-quick-v1', '{"v":1,"coins":"많이"'));
  await page.reload({ waitUntil: 'load' });
  // ---- 1) 시작 화면 ----
  await page.waitForSelector('.qt.on', { timeout: 120000 });
  await page.waitForTimeout(2500);
  const title = await page.evaluate(() => ({ logo: document.querySelector('.qt-logo')?.textContent, btns: [...document.querySelectorAll('.qt-btns button')].map((b) => b.textContent), sub: document.querySelector('.qt-sub')?.textContent, font: getComputedStyle(document.querySelector('.qt-logo')).fontFamily, jua: document.fonts.check('40px Jua', '나랑놀아') }));
  check(`${kind} 시작 화면: '나랑놀아' · [시작] 하나 + 도장 칩 · 빠른 판 단추 없음 · 주아 글꼴`, title.logo === '나랑놀아' && /^시작/.test(title.btns[0]) && /도장 0\/30/.test(title.btns[1]) && title.btns.length === 2 && /숨고/.test(title.sub) && title.jua, title);
  await shot('title');
  // ---- 2) ?quick=1 → 거실 첫 판(망가진 저장은 처음부터) ----
  // 빠른 판은 숨김 — 주소 ?quick=1 로만(저장은 그대로 남아 있음)
  await page.goto(`${base}/lab/house.html?quick=1&fs=0${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__quick?.phase === 'play' && window.__house, null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  const s0 = await Q('return { save: q.save(), host: q.host.kind, k: h.grow.stats().k, left: q.round.left, tip: document.querySelector(".qk-tip.on")?.textContent ?? "" }');
  check(`${kind} 망가진 저장 → 처음부터(동전 0·단계 0) · 거실 아기 0.4 · 60초 · 첫 판 안내`, s0.save.coins === 0 && s0.save.lv.size === 0 && s0.host === 'house' && s0.k === 0.4 && s0.left > 55 && /톡/.test(s0.tip), s0);
  await shot('round-start');
  await playFor(9000);
  await shot('round-play');
  await playFor(7000);
  const r1 = await Q('return q.round.stats');
  check(`${kind} 진짜 입력으로 부숨 → 동전(+N) 생김`, r1.coins > 0 && r1.events > 0, r1);
  // 잡힘 = 판 시간 -5초(동전은 그대로)
  const c0 = await Q('const a = q.round.left, c = q.round.stats.coins; h.human.holdCat(null); h.human.onCaught(); return { a, c, b: q.round.left, c2: q.round.stats.coins }');
  check(`${kind} 잡히면 시간 -5초 · 동전 그대로`, c0.a - c0.b > 4.9 && c0.a - c0.b < 5.3 && c0.c2 === c0.c, c0);
  await page.waitForTimeout(300);
  await shot('caught-minus5');
  // ---- 3) 정산 → 강화소 ----
  await toShop('first');
  const sv1 = await Q('return q.save()');
  check(`${kind} 정산 뒤 동전이 저장됨 · 판 수 1`, sv1.coins === r1.coins && sv1.rounds === 1 && sv1.best === r1.coins, { sv1, r1 });
  await shot('shop');
  // 시험용 동전 · 도전(+0 → +1 = 100%)
  await Q('const s = q.save(); s.coins = 2000;');
  await tapSel('.qp-tab[data-a="paw"]'); await tapSel('.qp-tab[data-a="size"]');
  const big0 = await Q('return q.stage.info().scale');
  await tapSel('.qp-up.chal');
  await page.waitForTimeout(1350);
  await shot('shop-size-success');
  await page.waitForTimeout(1500);
  const up1 = await Q('return { lv: q.save().lv.size, scale: q.stage.info().scale, coins: q.save().coins }');
  check(`${kind} 몸 크기 도전 +0 → +1(100%) · 받침대 고양이가 커짐`, up1.lv === 1 && up1.scale > big0, { big0, ...up1 });
  for (const a of ['paw', 'shock', 'shock']) { await tapSel(`.qp-tab[data-a="${a}"]`); await tapSel('.qp-up.chal'); await page.waitForTimeout(2500); }
  // 실패 + 떨어짐(+12 → +11) · 집중 게이지 +5
  await Q('const s = q.save(); s.lv.paw = 12; s.pity.paw = 0;');
  await tapSel('.qp-tab[data-a="size"]'); await tapSel('.qp-tab[data-a="paw"]');
  const odds = await page.evaluate(() => ({ pc: document.querySelector('.qp .pc').textContent, warn: document.querySelector('.qp-warn').textContent }));
  await page.evaluate(() => { window.__rnd = Math.random; Math.random = () => 0.999; });
  await tapSel('.qp-up.chal');
  await page.waitForTimeout(1450);
  await shot('shop-fail-sneeze');
  await page.evaluate(() => { Math.random = window.__rnd; });
  await page.waitForTimeout(1600);
  const f1 = await Q('return { lv: q.save().lv.paw, pity: q.save().pity.paw }');
  check(`${kind} 확률 숫자 보임 · +11부터 실패면 한 단계 떨어짐 · 집중 +5%p`, odds.pc === '45%' && /떨어져/.test(odds.warn) && f1.lv === 11 && f1.pity === 5, { odds, f1 });
  await tapSel('.qp-up.safe');
  await page.waitForTimeout(2600);
  const f2 = await Q('return { lv: q.save().lv.paw, pity: q.save().pity.paw }');
  check(`${kind} 안전 강화(2배 값) = 100% · 집중 0`, f2.lv === 12 && f2.pity === 0, f2);
  await Q('const s = q.save(); s.lv.paw = 3;');
  await tapSel('.qp-tab[data-a="size"]');
  await shot('shop-after');
  // ---- 4) [바로 한 판]: 능력이 놀이에 들어감 ----
  await tapSel('.qp-play');
  await page.waitForFunction(() => window.__quick?.phase === 'play', null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const ab = await Q('const sv = q.save(); return { k: h.grow.stats().k, size: sv.lv.size, shock: sv.lv.shock, paw: sv.lv.paw, left: q.round.left, coins: q.round.stats.coins }');
  check(`${kind} 다음 판: 몸 크기 +1 = 배율 0.5 · 시간 60초로 · 동전 0부터`, ab.k === 0.5 && ab.left > 56 && ab.coins === 0, ab);
  await playFor(6000);
  const sh = await Q('return q.round.stats');
  check(`${kind} 쿵 범위 +2: 앞발·착지 때 쿵(둘레 밀기)이 터짐`, sh.shocks > 0, sh);
  await shot('round2-shock');
  // ---- 5) 시장(+5) ----
  await toShop(null);
  await Q('const s = q.save(); s.lv.size = 5;');
  await tapSel('.qp-play');
  await page.waitForFunction(() => window.__quick?.phase === 'play' && window.__quick.host?.kind === 'market' && window.__market, null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  const mk = await Q('const m = window.__market; return { k: m.grow.stats().k, npc: m.npc?.list.length, left: q.round.left, story: document.querySelectorAll(".hr-top,.hm-list").length, mkTop: getComputedStyle(document.querySelector(".mk-top")).display }');
  check(`${kind} 몸 크기 +5 → 시장 어른(1.0) · 상인 · 거실 글자 치움 · 시장 이야기 글자 숨김`, mk.k === 1 && mk.npc === 3 && mk.story === 0 && mk.mkTop === 'none' && mk.left > 55, mk);
  await shot('market-start');
  await playFor(9000);
  const mr = await Q('return q.round.stats');
  await shot('market-play');
  check(`${kind} 시장에서도 진짜 입력으로 동전`, mr.coins > 0, mr);
  // ---- 6) 빅캣(+8) ----
  await toShop('market');
  await Q('const s = q.save(); s.lv.size = 8;');
  await tapSel('.qp-tab[data-a="size"]');
  await page.waitForTimeout(1200);
  await shot('shop-bigcat-level');
  await tapSel('.qp-play');
  await page.waitForFunction(() => window.__quick?.phase === 'play' && window.__quick.host?.kind === 'bigcat' && window.__bigcat?.phase === 'rage', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  await playFor(8000);
  await shot('bigcat-play');
  const bg = await Q('const b = window.__bigcat; return { phase: b.phase, k: b.info().k, coins: q.round.stats.coins, pieces: q.round.stats.pieces, left: q.round.left, bcTop: getComputedStyle(document.querySelector(".bc-top")).display }');
  check(`${kind} 몸 크기 +8 → 빅캣으로 시작 · 조각마다 동전 · 빅캣 20초 글자 숨김`, bg.phase === 'rage' && bg.k > 8 && bg.pieces > 0 && bg.coins >= bg.pieces && bg.bcTop === 'none', bg);
  await toShop('bigcat');
  await shot('shop-from-bigcat');
  await tapSel('.qp-play');
  await page.waitForFunction(() => window.__quick?.phase === 'play', null, { timeout: 30000 });
  const again = await Q('return { left: q.round.left, coins: q.round.stats.coins, phase: window.__bigcat.phase }');
  await page.waitForFunction(() => window.__bigcat?.phase === 'rage', null, { timeout: 30000 });
  check(`${kind} 빅캣 판 다시: 되돌리고 바로 빅캣`, again.left > 57 && again.coins === 0 && again.phase !== 'idle', again);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bigcat-quick-v1')));
  check(`${kind} 저장(localStorage) = 판 수·단계`, saved.rounds >= 4 && saved.lv.size === 8, saved);
  check(`${kind} 콘솔 오류 0`, errs.length === 0, errs.slice(0, 5));
  await ctx.close();
}
await browser.close();
console.log(fails ? `${fails}개 실패` : '모두 통과');
process.exit(fails ? 1 : 0);
