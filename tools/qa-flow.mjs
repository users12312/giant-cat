// 발표 전 전체 점검(12-04): 처음 온 사람처럼 진짜 입구 /play/ 로 들어가 끝까지 — 시작 화면 → [시작] → 시작 장면 세 컷 → 첫 안내 → 첫 말썽 →
//  목표 줄 → 서재 열림 → 서재 → 안방 → 가득 → 탈출 → 시장 첫 화면 → 시장 놀이 → 빅캣 직전 → 빅캣 → 지붕 → 꿈 → 결과 카드 → [사진 저장] → 다시 /play/(칩).
//  + 실패 엔딩 둘(이동장·낮잠) · 거실 시간 끝 카드 · 망가진 저장 값 · 창 크기 바꾸기·폰 돌리기 · [시작] 두 번 누르기 · 새로 고침.
//  미리 보기(vite preview)에는 /play/ 다시 쓰기가 없어 Playwright 가 /play/ 요청에 lab/house.html 을 줌(사이트와 같은 주소 = 같은 동작).
//  매 장면 사진 shots/qa/<기기>-<차례>-<장면>.png · 화면 글자 겹침 · 콘솔 오류·경고 전부 기록.
// 사용: BASE=http://localhost:5293 node tools/qa-flow.mjs [pc|phone|all] [first,return,fails,junk,resize|all]
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5293';
const OUT = 'shots/qa';
const kinds = (process.argv[2] ?? 'all') === 'all' ? ['phone', 'pc'] : [process.argv[2]];
const parts = (process.argv[3] ?? 'all') === 'all' ? ['first', 'return', 'fails', 'junk', 'resize'] : process.argv[3].split(',');
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, v) => { if (!ok) fails++; console.log(`${ok ? '통과' : '실패'} · ${name}${ok || v === undefined ? '' : ' → ' + (typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 400)}`); };
const note = (s) => console.log('   · ' + s);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });

// 화면 위 글자 판들끼리 겹치나(보이는 것만)
const UI = ['.hr-top', '.hg-goal', '.hg-toast', '.hm-list', '.ht-tip', '.gs-toast', '.st-line', '.st-skip', '.joy', '.cp-btns', '.hr-pop', '.hr-hint', '.mk-top', '.mk-list', '.mk-hint', '.bc-top', '.qt-logo', '.qt-start', '.qt-chips'];
const layout = (page) => page.evaluate((UI) => {
  const out = [];
  for (const sel of UI) for (const e of document.querySelectorAll(sel)) {
    const q = e.getBoundingClientRect(), cs = getComputedStyle(e);
    let vis = q.width > 2 && q.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden';
    for (let p = e; p && vis; p = p.parentElement) { const c = getComputedStyle(p); if (+c.opacity < 0.15 || c.display === 'none' || c.visibility === 'hidden') vis = false; }
    if (vis) out.push({ sel, x0: Math.round(q.left), y0: Math.round(q.top), x1: Math.round(q.right), y1: Math.round(q.bottom), text: (e.textContent || '').trim().slice(0, 30) });
  }
  return out;
}, UI);
const overlaps = (L) => {
  const bad = [];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j];
    if (a.sel === b.sel) continue;
    if (a.x0 < b.x1 - 2 && b.x0 < a.x1 - 2 && a.y0 < b.y1 - 2 && b.y0 < a.y1 - 2) bad.push(`${a.sel}「${a.text}」 × ${b.sel}「${b.text}」`);
  }
  return bad;
};

async function newPage(kind) {
  const phone = kind === 'phone';
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 3 : 1, isMobile: phone, hasTouch: phone, acceptDownloads: true });
  await ctx.route(/\/play\/(\?.*)?$/, async (r) => { const res = await r.fetch({ url: `${base}/lab/house.html` }); await r.fulfill({ response: res }); });
  await ctx.route(/googletagmanager|google-analytics/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const page = await ctx.newPage();
  const log = [];
  page.on('pageerror', (e) => log.push('오류 ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(`${m.type() === 'error' ? '오류' : '경고'} ${m.text()}`); });
  let n = 0;
  const shot = async (tag, full) => {
    const L = await layout(page).catch(() => []);
    const ov = overlaps(L);
    await page.screenshot({ path: `${OUT}/${kind}-${String(++n).padStart(2, '0')}-${tag}.png`, fullPage: !!full });
    const st = await page.evaluate(() => window.__story?.info().on ? window.__story.info().text : '').catch(() => '');
    console.log(`[${kind} ${String(n).padStart(2, '0')} ${tag}]${st ? ' 자막 「' + st.replace(/\n/g, ' ') + '」' : ''}${ov.length ? ' 겹침: ' + ov.join(' / ') : ''}`);
    if (ov.length) check(`${kind} ${tag}: 화면 글자 안 겹침`, false, ov);
  };
  const tap = async (sel) => { if (phone) await page.tap(sel, { force: true }); else await page.click(sel, { force: true }); };
  return { ctx, page, log, shot, tap, phone };
}
const lineOn = (page, re, timeout = 60000) => page.waitForFunction((re) => window.__story?.info().on && new RegExp(re).test(window.__story.info().text), re, { timeout, polling: 50 });
const H = (page, code) => page.evaluate((c) => new Function('h', c)(window.__house), code);
const M = (page, code) => page.evaluate((c) => new Function('m', c)(window.__market), code);
const flushLog = (kind, part, log) => {
  const errs = log.filter((s) => s.startsWith('오류')), warns = log.filter((s) => s.startsWith('경고'));
  if (warns.length) note(`${kind} ${part} 경고 ${warns.length}: ${[...new Set(warns)].slice(0, 6).join(' | ').slice(0, 600)}`);
  check(`${kind} ${part}: 콘솔 오류 0`, errs.length === 0, [...new Set(errs)].slice(0, 5));
};
const gotoTitle = async (page) => {
  await page.goto(`${base}/play/`, { waitUntil: 'load' });
  await page.waitForSelector('.qt.on .qt-start', { timeout: 120000 });
  await wait(900);
};
const rafSecs = (page, ms = 1500) => page.evaluate((ms) => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(Math.round(n / (ms / 1000))); }; requestAnimationFrame(f); }), ms);

// ---------- 첫 방문: 처음부터 끝까지 ----------
async function first(kind) {
  const { ctx, page, log, shot, tap, phone } = await newPage(kind);
  await page.goto(`${base}/play/`, { waitUntil: 'commit' });
  await page.waitForSelector('#load h1', { timeout: 30000 });
  await wait(250);
  const ldTitle = await page.evaluate(() => document.querySelector('#load h1')?.textContent);
  await shot('loading');
  check(`${kind} 로딩 화면 이름 = 나랑 놀아`, /나랑 ?놀아/.test(ldTitle ?? ''), ldTitle);
  await page.waitForSelector('.qt.on .qt-start', { timeout: 120000 });
  await wait(1200);
  const tTitle = await page.evaluate(() => ({ title: document.title, logo: document.querySelector('.qt-logo')?.textContent, chips: document.querySelector('.qt-chips')?.textContent, ls: Object.keys(localStorage) }));
  note(`시작 화면 ${JSON.stringify(tTitle)} · fps ${await rafSecs(page)}`);
  await shot('title');
  // [시작] 두 번 빨리 누르기
  await tap('.qt-start'); await wait(60); await tap('.qt-start').catch(() => {});
  await shot('start-pressed');
  await page.waitForFunction(() => window.__intro, null, { timeout: 120000 });
  note('[시작] 뒤 주소: ' + page.url());
  const tIntro = Date.now();
  const lines = [];
  for (const [i, re] of [[1, '노트북만'], [2, '소파 밑'], [3, '좋아']]) { await lineOn(page, re); const t = Date.now(); await wait(800); await shot(`intro-${i}`); lines.push(t); }
  await page.waitForFunction(() => window.__intro.info().done, null, { timeout: 30000 });
  note(`시작 장면 줄 사이 초: ${lines.map((t, i) => i ? ((t - lines[i - 1]) / 1000).toFixed(1) : '').filter(Boolean).join(', ')} · 끝까지 ${((Date.now() - tIntro) / 1000).toFixed(1)}초`);
  await wait(1500);
  await shot('tip');
  const tip = await page.evaluate(() => document.querySelector('.ht-tip.on')?.textContent ?? null);
  check(`${kind} 시작 장면 뒤 안내 한 줄`, !!tip, tip);
  const goal0 = await page.evaluate(() => document.querySelector('.hg-goal')?.textContent);
  note('목표 줄: ' + goal0);
  // 첫 말썽: 진짜 조작으로 몇 초(PC 키·폰 조이스틱) → 안 되면 점수 직접
  const fps0 = await rafSecs(page);
  if (!phone) {
    await page.mouse.click(800, 450);
    await page.keyboard.down('KeyW'); await wait(1200); await page.keyboard.down('ShiftLeft'); await wait(900); await page.keyboard.up('ShiftLeft');
    await page.keyboard.press('Space'); await wait(700); await page.keyboard.press('Space'); await wait(600); await page.keyboard.up('KeyW');
    for (let i = 0; i < 4; i++) { await page.mouse.click(800, 450); await wait(350); }
  } else {
    const joy = await page.evaluate(() => { const e = document.querySelector('.joy'); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
    note('조이스틱 자리 ' + JSON.stringify(joy));
    if (joy) {
      const cdp = await ctx.newCDPSession(page);
      const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
      await tp('touchStart', joy[0], joy[1]);
      for (let i = 1; i <= 8; i++) { await tp('touchMove', joy[0], joy[1] - i * 7); await wait(30); }
      await wait(2200); await tp('touchEnd');
    }
    const bs = await page.$$('.cp-btns button');
    for (const b of bs) { await b.tap().catch(() => {}); await wait(400); }
  }
  await wait(800);
  const moved = await H(page, 'const s = h.player.state; return { x: +s.x.toFixed(2), z: +s.z.toFixed(2), total: +h.grow.total.toFixed(3), tip: !!document.querySelector(".ht-tip.on") }');
  note(`${kind} 진짜 조작 몇 초 뒤 ${JSON.stringify(moved)} · fps ${fps0}`);
  await shot('after-real-input');
  if (moved.total === 0) { await H(page, 'h.round.add("break", undefined, "mug3")'); await wait(900); }
  await shot('first-mess');
  const tipGone = await page.evaluate(() => !document.querySelector('.ht-tip.on'));
  note(`첫 말썽(시험 경로 round.add — 물리 사건이 아니라 안내는 안 사라짐) 뒤 안내 ${tipGone ? '사라짐' : '그대로'}`);
  await page.evaluate(() => document.querySelector('.ht-tip')?.classList.remove('on')); // 진짜 놀이에선 첫 물리 말썽에 사라짐
  const goal1 = await page.evaluate(() => document.querySelector('.hg-goal')?.textContent);
  note('목표 줄(첫 말썽 뒤): ' + goal1);
  // 서재 열림: 진짜 점수로 40% 까지
  // 방 문은 그 방 모델을 다 받은 뒤에만 열림(시작 뒤 십몇 초, 컴퓨터가 바쁘면 더) → 받기 전엔 점수를 안 넣고 기다림.
  //  안 기다리면 문이 열리기 전에 게이지가 가득 → 탈출 자막이 먼저 지나가 '가득' 뒤 60초 기다림 실패(12-04 트레일러 담당이 본 실패)
  for (const t0 = Date.now(); Date.now() - t0 < 120000 && !(await H(page, 'return h.rooms?.studyOpen')) && !(await page.evaluate(() => /가 보세요|서재가/.test(document.querySelector('.hg-goal')?.textContent + (document.querySelector('.hg-toast.on')?.textContent ?? ''))));) {
    await H(page, 'if (!h.grow.pending && h.rooms?.state().studyLoaded) h.round.add("break", undefined, "mug3")'); await wait(90);
  }
  await page.waitForSelector('.hg-toast.on', { timeout: 15000 }).catch(() => {});
  await wait(300);
  await shot('study-open-toast');
  await wait(2600);
  await shot('study-go-arrow');
  await H(page, 'const P = h.player; P.reset(3.4, -3.0, -90, 0); P.cam.reset(3.4, 0, -3.0, -Math.PI / 2);');
  await wait(1500); await shot('hall-arrow');
  await H(page, 'const P = h.player; P.reset(1.2, -4.5, 180, 0); P.cam.reset(1.2, 0, -4.5, 0);');
  await wait(1500); await shot('in-study');
  note('목표 줄(서재 안): ' + await page.evaluate(() => document.querySelector('.hg-goal')?.textContent));
  note('안방 모델 받음(서재 안에 들어선 때): ' + await H(page, 'return h.rooms?.bedLoaded'));
  for (const t0 = Date.now(); Date.now() - t0 < 120000 && !(await H(page, 'return h.rooms?.state().bedK > 0')) && !(await page.evaluate(() => /안방이 열렸|안방으로/.test((document.querySelector('.hg-toast.on')?.textContent ?? '') + (document.querySelector('.hg-goal')?.textContent ?? ''))));) {
    await H(page, 'if (!h.grow.pending && h.rooms?.bedLoaded) h.round.add("break", undefined, "mug3")'); await wait(90);
  }
  check(`${kind} 안방이 가득 전에 열림`, !(await H(page, 'return h.grow.maxed')) && await H(page, 'return h.rooms?.state().bedK > 0'));
  await wait(400); await shot('bed-open');
  await H(page, 'const P = h.player; P.reset(6.0, 3.6, 0, 0); P.cam.reset(6.0, 0, 3.6, Math.PI);');
  await wait(1800); await shot('in-bedroom');
  note('목표 줄(안방): ' + await page.evaluate(() => document.querySelector('.hg-goal')?.textContent));
  // 가득 → 탈출
  for (let i = 0; i < 200 && !(await H(page, 'return h.grow.maxed')); i++) { await H(page, 'if (!h.grow.pending) h.round.add("break", undefined, "mug3")'); await wait(70); }
  await wait(300); await shot('full');
  for (const [i, re] of [[1, '한숨'], [2, '현관문'], [3, '바깥']]) { await lineOn(page, re); await wait(900); await shot(`escape-${i}`); }
  await page.waitForFunction(() => window.__toMarket?.phase === 'done' && window.__market, null, { timeout: 120000 });
  for (const [i, re] of [[1, '너무 넓고'], [2, '아무도']]) { await lineOn(page, re, 30000).catch(() => {}); await wait(900); await shot(`market-first-${i}`); }
  await page.waitForFunction(() => !window.__market.holding, null, { timeout: 30000 });
  await wait(1200); await shot('market-play');
  const mtip = await page.evaluate(() => document.querySelector('.mk-tip.on')?.textContent ?? null);
  check(`${kind} 시장 자막 뒤 할 일 안내`, !!mtip, mtip);
  note(`시장 fps ${await rafSecs(page)} · HUD ${await page.evaluate(() => document.querySelector('.mk-top')?.textContent)}`);
  // 시장 진짜 조작 조금
  if (!phone) { await page.keyboard.down('KeyW'); await wait(1500); await page.keyboard.up('KeyW'); await page.mouse.click(800, 450); }
  await wait(500); await shot('market-moved');
  for (let i = 0; i < 160 && !(await M(page, 'return m.grow.maxed')); i++) { await M(page, 'm.round.add("break", undefined, "bowls1")'); await wait(50); }
  await lineOn(page, '크면', 20000).catch(() => {}); await wait(800); await shot('pre-bigcat');
  await page.waitForFunction(() => window.__bigcat && ['grow', 'play', 'on', 'run'].some((p) => String(window.__bigcat.phase).includes(p)), null, { timeout: 20000 }).catch(() => {});
  await wait(2500); await shot('bigcat-1');
  if (!phone) { await page.keyboard.down('KeyW'); await wait(2500); await page.keyboard.up('KeyW'); } else await wait(2500);
  await shot('bigcat-2');
  note(`빅캣 fps ${await rafSecs(page)} · phase ${await page.evaluate(() => window.__bigcat?.phase)}`);
  for (const [i, re] of [[1, '모두가'], [2, '어디']]) { await lineOn(page, re, 60000).catch(() => {}); await wait(1000); await shot(`roof-${i}`); }
  for (const [i, re] of [[1, '꿈이었을까'], [2, '덮었어요'], [3, '괜찮아']]) { await lineOn(page, re, 60000).catch(() => {}); await wait(1300); await shot(`dream-${i}`); }
  await page.waitForFunction(() => window.__market.round.over === 'win', null, { timeout: 60000 });
  await wait(1500); await shot('card');
  const card = await page.evaluate(() => ({ h: document.querySelector('.mk-card h2')?.textContent, grade: document.querySelector('.mk-card .mk-grade, .mk-card [class*=grade]')?.textContent, btns: [...document.querySelectorAll('.mk-card button')].map((b) => b.textContent) }));
  note('결과 카드 ' + JSON.stringify(card));
  if (phone) { // 폰 = 공유 창(navigator.share). 시험 브라우저는 공유 창이 안 떠 답이 안 옴 → 공유를 받아 적는 가짜로 바꿔 PNG 를 확인(12-04)
    await page.evaluate(() => { navigator.share = async (d) => { const f = d.files?.[0]; window.__shared = f ? { name: f.name, type: f.type, size: f.size, url: await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); }) } : null; }; navigator.canShare = () => true; });
    await tap('.mk-photo');
    const sh = await page.waitForFunction(() => window.__shared, null, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => null);
    if (sh?.url) { writeFileSync(`${OUT}/${kind}-photo.png`, Buffer.from(sh.url.split(',')[1], 'base64')); note(`사진 공유 → ${OUT}/${kind}-photo.png (${sh.name} ${sh.type} ${Math.round(sh.size / 1024)}KB)`); }
    await wait(800);
    const txt = await page.evaluate(() => document.querySelector('.mk-photo')?.textContent);
    check(`${kind} [사진 저장] → PNG 공유 창 · 단추 되살아남`, !!sh && sh.type === 'image/png' && sh.size > 50000 && txt === '사진 저장', { sh: sh && { ...sh, url: undefined }, txt });
  } else {
    const dl = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
    await tap('.mk-photo');
    const d = await dl;
    if (d) { await d.saveAs(`${OUT}/${kind}-photo.png`); note('사진 저장 → ' + `${OUT}/${kind}-photo.png`); }
    await wait(800);
    check(`${kind} [사진 저장] → PNG 내려받기`, !!d, await page.evaluate(() => document.querySelector('.mk-photo')?.textContent));
  }
  await shot('after-photo');
  // 새로 고침(발표 때 다시 하려면): 지금 주소 그대로
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.qt.on', { timeout: 60000 }).catch(() => {}); await wait(800);
  const rel = await page.evaluate(() => ({ url: location.href, title: !!document.querySelector('.qt.on'), house: !!window.__house, intro: window.__intro?.info?.().phase ?? null }));
  note('새로 고침 뒤 ' + JSON.stringify(rel));
  check(`${kind} 새로 고침 = 시작 화면`, rel.title, rel);
  await shot('reload');
  // 다시 입구로: 칩
  await gotoTitle(page);
  const chips = await page.evaluate(() => document.querySelector('.qt-chips')?.textContent);
  await shot('title-again');
  check(`${kind} 다시 시작 화면: 도장·최고 등급 칩`, /도장/.test(chips) && /최고 등급/.test(chips), chips);
  await tap('.qt-stamps'); await wait(700); await shot('stamp-board');
  flushLog(kind, '첫 방문', log);
  return ctx;
}

// ---------- 두 번째 방문: 시작 장면 자동 건너뜀 · 자막 손잡이(스페이스·탭·ESC·건너뛰기) ----------
async function again(kind, ctx0) {
  const ctx = ctx0; const page = await ctx.newPage(); const log = [];
  page.on('pageerror', (e) => log.push('오류 ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') log.push('오류 ' + m.text()); });
  let n = 50; const shot = async (tag) => { await page.screenshot({ path: `${OUT}/${kind}-${++n}-${tag}.png` }); console.log(`[${kind} ${n} ${tag}]`); };
  await gotoTitle(page);
  await shot('return-title');
  await page.click('.qt-start', { force: true });
  await page.waitForFunction(() => window.__house && window.__intro, null, { timeout: 120000 });
  await wait(2500);
  const st = await page.evaluate(() => ({ intro: window.__intro.info(), line: window.__story.info() }));
  check(`${kind} 두 번째 판: 시작 장면 자동 건너뜀`, st.intro.phase === 'off' && !st.line.on, st);
  await shot('return-play');
  // 자막 손잡이: 탈출 자막에서 스페이스·ESC
  for (let i = 0; i < 300 && !(await H(page, 'return h.grow.maxed')); i++) { await H(page, 'if (!h.grow.pending) h.round.add("break", undefined, "mug3")'); await wait(40); }
  await lineOn(page, '한숨', 30000);
  await wait(700);
  const a = await page.evaluate(() => window.__story.info().text);
  if (kind === 'pc') await page.keyboard.press('Space'); else await page.touchscreen.tap(195, 300);
  await wait(500);
  const b = await page.evaluate(() => window.__story.info().text);
  check(`${kind} 자막: ${kind === 'pc' ? '스페이스' : '탭'} = 이 줄 넘김`, b !== a, [a, b]);
  if (kind === 'pc') await page.keyboard.press('Escape'); else await page.tap('.st-skip', { force: true });
  await wait(500);
  const c = await page.evaluate(() => window.__story.info());
  check(`${kind} 자막: ${kind === 'pc' ? 'ESC' : '[건너뛰기]'} = 끝`, !c.on, c);
  await shot('return-skipped');
  await page.waitForFunction(() => window.__toMarket?.phase === 'done' && window.__market, null, { timeout: 120000 });
  await wait(1500); await shot('return-market');
  flushLog(kind, '두 번째 방문', log);
  await page.close();
}

// ---------- 실패 엔딩 둘 · 거실 시간 끝 ----------
async function failsRun(kind) {
  for (const which of ['timeout', 'carrier', 'nap']) {
    const { ctx, page, log, shot } = await newPage(kind);
    await page.addInitScript(() => { try { localStorage.setItem('bigcat-story-v1', '1'); } catch { /* */ } });
    await gotoTitle(page);
    await page.click('.qt-start', { force: true });
    await page.waitForFunction(() => window.__house && window.__human, null, { timeout: 120000 });
    await wait(2000);
    if (which === 'timeout') {
      await H(page, 'h.round.skipTo?.(360)');
      await wait(2500); await shot('timeout-scene');
      await page.waitForSelector('.hr-card.on', { timeout: 60000 });
      await wait(1000); await shot('timeout-card');
      note('시간 끝 카드: ' + await page.evaluate(() => document.querySelector('.hr-card')?.textContent));
      await page.click('.hr-card button', { force: true }); await wait(2500); await shot('timeout-again');
      note('[한 판 더] 뒤 ' + JSON.stringify(await H(page, 'return { over: h.round.stats?.().over ?? null, t: h.round.stats?.().t, total: h.grow.total }')));
    } else {
      for (let i = 0; i < 300 && !(await H(page, 'return h.grow.maxed')); i++) { await H(page, 'if (!h.grow.pending) h.round.add("break", undefined, "mug3")'); await wait(40); }
      await page.waitForFunction(() => window.__toMarket?.phase === 'done' && window.__market, null, { timeout: 120000 });
      await page.waitForFunction(() => !window.__market.holding, null, { timeout: 30000 });
      await wait(800);
      await page.evaluate((w) => window.__ending[w](), which);
      const res = which === 'carrier' ? [[1, '이동장'], [2, '데리러']] : [[1, '지쳐'], [2, '꿈에서는']];
      for (const [i, re] of res) { await lineOn(page, re).catch(() => {}); await wait(900); await shot(`${which}-${i}`); }
      await page.waitForFunction(() => window.__market.round.over, null, { timeout: 40000 });
      await wait(1200); await shot(`${which}-card`);
      note(`${which} 카드: ` + await page.evaluate(() => document.querySelector('.mk-card')?.textContent?.slice(0, 200)));
    }
    flushLog(kind, which, log);
    await ctx.close();
  }
}

// ---------- 망가진 저장 값 ----------
async function junk(kind) {
  const { ctx, page, log, shot } = await newPage(kind);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('qa-junk')) return; sessionStorage.setItem('qa-junk', '1');
    const J = { 'giantcat.stamps.v1': '{"a":', 'bigcat-best-v1': 'ZZZZZZZZZZZZZZZZZZZZZZZZZZ<script>', 'bigcat-story-v1': '{{{', 'bigcat-quick-v1': 'x'.repeat(9000), 'bigcat.joyUsed': 'NaN' };
    for (const [k, v] of Object.entries(J)) localStorage.setItem(k, v);
  });
  await gotoTitle(page);
  await shot('junk-title');
  const chips = await page.evaluate(() => document.querySelector('.qt-chips')?.textContent);
  note('망가진 값 시작 화면 칩: ' + chips);
  await page.click('.qt-start', { force: true });
  await page.waitForFunction(() => window.__house && window.__intro, null, { timeout: 120000 });
  await wait(3000); await shot('junk-play');
  const ls = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k).slice(0, 40)])));
  note('망가진 값 뒤 저장소: ' + JSON.stringify(ls));
  check(`${kind} 망가진 저장 값이어도 시작됨`, true);
  flushLog(kind, '망가진 값', log);
  await ctx.close();
}

// ---------- 창 크기·폰 돌리기 ----------
async function resizeRun(kind) {
  const { ctx, page, log, shot } = await newPage(kind);
  await page.addInitScript(() => { try { localStorage.setItem('bigcat-story-v1', '1'); } catch { /* */ } });
  await gotoTitle(page);
  const vs = kind === 'phone' ? [{ width: 844, height: 390 }, { width: 390, height: 844 }] : [{ width: 1100, height: 700 }, { width: 1600, height: 900 }];
  await page.setViewportSize(vs[0]); await wait(900); await shot('resize-title-a');
  await page.setViewportSize(vs[1]); await wait(900); await shot('resize-title-b');
  await page.click('.qt-start', { force: true });
  await page.waitForFunction(() => window.__house, null, { timeout: 120000 });
  await wait(2500);
  await page.setViewportSize(vs[0]); await wait(1200); await shot('resize-play-a');
  await page.setViewportSize(vs[1]); await wait(1200); await shot('resize-play-b');
  const sz = await page.evaluate(() => { const c = document.getElementById('c'); return [c.width, c.height, innerWidth, innerHeight, devicePixelRatio]; });
  note('캔버스 ' + JSON.stringify(sz));
  // 뒤로 가기: /play/?play=1 → 뒤로 → ?
  await page.goBack({ waitUntil: 'load' }).catch(() => {}); await wait(2500);
  note('뒤로 가기 뒤 주소: ' + page.url());
  await shot('back');
  flushLog(kind, '창 크기', log);
  await ctx.close();
}

for (const kind of kinds) {
  let keep = null;
  if (parts.includes('first')) keep = await first(kind).catch(async (e) => { check(`${kind} 첫 방문 흐름`, false, String(e).split('\n')[0]); return null; });
  if (parts.includes('return') && keep) await again(kind, keep).catch((e) => check(`${kind} 두 번째 방문`, false, String(e).split('\n')[0]));
  await keep?.close();
  if (parts.includes('fails')) await failsRun(kind).catch((e) => check(`${kind} 실패 엔딩`, false, String(e).split('\n')[0]));
  if (parts.includes('junk')) await junk(kind).catch((e) => check(`${kind} 망가진 값`, false, String(e).split('\n')[0]));
  if (parts.includes('resize')) await resizeRun(kind).catch((e) => check(`${kind} 창 크기`, false, String(e).split('\n')[0]));
}
await browser.close();
console.log(fails ? `\n${fails}개 문제` : '\n모두 통과');
process.exit(fails ? 1 : 0);
