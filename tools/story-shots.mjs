// 이야기 '아빠, 나 좀 봐 줘'(docs/이야기-설계.md) 장면마다 사진: 폰 390×844 · PC 1600×900 → shots/story/<pc|phone>-<장면>.png
//  intro(시작 장면 세 컷) · tip(놀이 시작 안내) · escape(현관 탈출 세 줄) · lose(거실 시간 끝 카드) · market(시장 첫 화면) · bigcat(빅캣 직전) ·
//  roof(지붕 위 두 줄) · dream(거실 꿈 세 컷) · carrier(이동장) · nap(낮잠)
// 멈춘 판에서: npx vite build --outDir <임시> && npx vite preview --outDir <임시> --port 5288 --strictPort
// 사용: BASE=http://localhost:5288 node tools/story-shots.mjs [장면,장면…|all] [pc|phone|all]   (자막 글·콘솔 오류도 찍음)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5288';
const OUT = process.env.OUT || 'shots/story';
const ALL = ['intro', 'tip', 'escape', 'lose', 'market', 'bigcat', 'roof', 'dream', 'carrier', 'nap'];
const beats = (process.argv[2] ?? 'all') === 'all' ? ALL : process.argv[2].split(',');
const kinds = (process.argv[3] ?? 'all') === 'all' ? ['pc', 'phone'] : [process.argv[3]];
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0;

for (const kind of kinds) for (const beat of beats) {
  const phone = kind === 'phone';
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const dev = phone ? '&device=touch' : '';
  const shot = async (tag) => { const s = await page.evaluate(() => ({ ...(window.__story?.info() ?? {}), intro: window.__intro?.info() })); await page.screenshot({ path: `${OUT}/${kind}-${beat}${tag ? '-' + tag : ''}.png` }); console.log(`${kind} ${beat}${tag ? ' ' + tag : ''} · 자막 ${s?.on ? JSON.stringify(s.text) : '없음'}${s.intro ? ' · 시작 장면 ' + JSON.stringify(s.intro) : ''}`); };
  const lineOn = (re) => page.waitForFunction((re) => window.__story?.info().on && new RegExp(re).test(window.__story.info().text), re, { timeout: 60000, polling: 50 });
  const market = async (q = '', wait = 3500) => {
    await page.goto(`${base}/lab/market.html?fs=0${dev}${q}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__market && window.__ending, null, { timeout: 120000 });
    await page.waitForTimeout(wait);
  };
  try {
    if (beat === 'intro') { // 실제 흐름: 시작 화면 [시작] → 시작 장면 → 놀이 · 같은 브라우저로 다시 들어오면 시작 장면 자동 건너뜀(localStorage)
      const fromTitle = async () => {
        await page.goto(`${base}/lab/house.html?title=1&fs=0${dev}`, { waitUntil: 'load' });
        await page.waitForSelector('.qt.on .qt-start', { timeout: 120000 });
        await page.click('.qt-start', { force: true }); // 단추가 늘 콩닥거려(애니메이션) 기다리지 않고 누름
        await page.waitForFunction(() => window.__intro, null, { timeout: 120000 });
      };
      await fromTitle();
      for (const [i, re] of [[1, '노트북만'], [2, '소파 밑'], [3, '좋아']]) { await lineOn(re); await page.waitForTimeout(700); await shot(String(i)); }
      await page.waitForFunction(() => window.__intro.info().done, null, { timeout: 30000 });
      await page.waitForTimeout(1200);
      const play = await page.evaluate(() => ({ manual: window.__house.manual, peek: !!window.__house.peek, frozen: window.__house.round.stats?.().t, seen: window.__story.info().seen, cat: [+window.__house.player.state.x.toFixed(2), +window.__house.player.state.z.toFixed(2)] }));
      console.log('   시작 장면 뒤 놀이:', JSON.stringify(play));
      if (play.manual || play.peek || !play.seen) { bad++; console.log('   실패: 시작 장면 뒤 조작이 안 돌아옴'); }
      await fromTitle();
      await page.waitForTimeout(2500);
      const again = await page.evaluate(() => ({ intro: window.__intro.info(), line: window.__story?.info().on ?? false }));
      console.log('   두 번째 판:', JSON.stringify(again));
      if (again.intro.phase !== 'off' || again.line) { bad++; console.log('   실패: 두 번째 판에 시작 장면이 또 나옴'); }
    } else if (beat === 'tip') {
      await page.goto(`${base}/lab/house.html?play=1&intro=1&fs=0${dev}`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__intro, null, { timeout: 120000 });
      {
        await page.waitForFunction(() => window.__intro.info().done, null, { timeout: 60000 });
        await page.waitForTimeout(1500); await shot('');
      }
    } else if (beat === 'escape') {
      await page.goto(`${base}/lab/house.html?play=1&escape=1&fs=0${dev}`, { waitUntil: 'load' });
      for (const [i, re] of [[1, '한숨'], [2, '현관문'], [3, '바깥']]) { await lineOn(re); await page.waitForTimeout(900); await shot(String(i)); }
    } else if (beat === 'lose') {
      await page.goto(`${base}/lab/house.html?play=1&fs=0${dev}`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__house && window.__human, null, { timeout: 120000 });
      await page.waitForTimeout(1500);
      await page.evaluate(() => window.__house.round.skipTo?.(360)); // 하루 6분 끝
      await page.waitForFunction(() => document.querySelector('.hr-card.on'), null, { timeout: 60000 });
      await page.waitForTimeout(1200); await shot('');
      console.log('   카드 글:', await page.evaluate(() => document.querySelector('.hr-card .sub')?.textContent));
    } else if (beat === 'market') {
      await market('&story=1&bigcat=0', 0);
      for (const [i, re] of [[1, '너무 넓고'], [2, '아무도']]) { await lineOn(re); await page.waitForTimeout(900); await shot(String(i)); }
    } else if (beat === 'bigcat') {
      await market();
      await page.evaluate(() => window.__market.grow.add(1000));
      await lineOn('크면'); await page.waitForTimeout(900); await shot('');
    } else if (beat === 'roof' || beat === 'dream') {
      await market('&bigcat=0');
      await page.evaluate(() => { window.__market.grow.add(1000); setTimeout(() => window.__market.finish(), 300); });
      if (beat === 'roof') {
        for (const [i, re] of [[1, '모두가'], [2, '어디']]) { await lineOn(re); await page.waitForTimeout(1000); await shot(String(i)); }
      } else {
        for (const [i, re] of [[1, '꿈이었을까'], [2, '덮었어요'], [3, '괜찮아']]) { await lineOn(re); await page.waitForTimeout(1300); await shot(String(i)); }
        await page.waitForFunction(() => window.__market.round.over === 'win', null, { timeout: 30000 });
        await page.waitForTimeout(900); await shot('card');
      }
    } else if (beat === 'carrier' || beat === 'nap') {
      await market('&bigcat=0');
      await page.evaluate((w) => window.__ending[w](), beat);
      const res = beat === 'carrier' ? [[1, '이동장'], [2, '데리러']] : [[1, '지쳐'], [2, '꿈에서는']];
      for (const [i, re] of res) { await lineOn(re); await page.waitForTimeout(900); await shot(String(i)); }
      await page.waitForFunction(() => window.__market.round.over, null, { timeout: 30000 });
      await page.waitForTimeout(900); await shot('card');
    } else if (beat === 'dreamcut') { // 꿈 컷 고정 보기(구도 맞추기): CUTS=1:0.5,2:0.5,3:0.5
      await market('&bigcat=0&story=0');
      await page.evaluate(() => { window.__market.grow.add(1000); setTimeout(() => window.__market.finish(), 300); });
      await page.waitForFunction(() => window.__dream && window.__dream.info().T > 0.05, null, { timeout: 90000, polling: 30 });
      for (const [c, at] of (process.env.CUTS || '1:0.3,1:0.9,2:0.5,3:0.5').split(',').map((s) => s.split(':').map(Number))) {
        await page.evaluate(([c, at]) => { window.__dream.cut(c, Math.max(0, at - 0.12)); window.__dream.play(); }, [c, at]); // 조금 앞에서 흘려(동작이 섞이게) 약 0.5초 뒤 찍음
        await page.waitForTimeout(500);
        await shot(`c${c}-${String(at).replace('.', '_')}`);
        const inf = await page.evaluate(() => window.__dream.info());
        console.log('   ', JSON.stringify(inf.frame), JSON.stringify(inf.dad));
      }
    }
  } catch (e) { bad++; console.log(`${kind} ${beat} 실패:`, String(e).split('\n')[0]); await page.screenshot({ path: `${OUT}/${kind}-${beat}-FAIL.png` }).catch(() => {}); }
  if (errs.length) { bad++; console.log(`${kind} ${beat} 콘솔 오류 ${errs.length}:`, errs.slice(0, 3).join(' | ').slice(0, 300)); }
  await ctx.close();
}
await browser.close();
console.log(bad ? `${bad}개 문제` : '모두 찍음');
process.exit(bad ? 1 : 0);
