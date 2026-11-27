// 빅캣 20초 시험(lab/market.html — lab/market/bigcat.ts · bigcatBreak.ts · bigcatFx.ts): 말썽 게이지를 억지로 채움 → 실제 시간으로 20초 날뜀(대본 걸음: 큰길·광장 지그재그·앞발·쿵) →
//  자동으로 천창 → 지붕 끝 장면 → 결과 카드. 확인: 콘솔 오류 0 · 고양이가 바닥 밑으로 안 빠짐 · 상인이 안 잡음 · 부순 수 > N · 끝 장면 + 결과 카드('빅캣' 몸길이 줄) · [한 판 더] 되돌림 ·
//  초당 화면(평균·가장 낮은 1초) · 그리기·삼각형(가장 많을 때) · 단계별(grow·rage·run·end·win) 최대와 고양이 뺀 세상(__bigcat.perf, 빅캣 동안 5만 이하·그리기 90 미만). 사진 8장 + 끝 2장 → shots/bigcat/<pc|phone>-NN.png
// 사용: (얼린 빌드) npx vite build --outDir <임시> && npx vite preview --outDir <임시> --port 5271 →  BASE=http://localhost:5271 node tools/bigcat-test.mjs [pc|phone|all]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5271';
const what = process.argv[2] ?? 'all';
const OUT = 'shots/bigcat';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (name, ok, v) => { if (!ok) fails++; console.log(`${ok ? '통과' : '실패'} · ${name}${v === undefined ? '' : ' → ' + (typeof v === 'string' ? v : JSON.stringify(v))}`); };

// 대본(빅캣이 된 뒤 초 · 걸음, 방향 = 세상 x·z: mz -1 = 북): 광장에서 북쪽을 보고 시작 — 큰길 북쪽 서쪽 가 → 동쪽 가 → 앞발 → 돌아 남쪽(동쪽 가) → 쿵(점프) →
//  광장 동쪽 → 서쪽 → 큰길 남쪽 → 앞발 → 다시 북쪽. turn = 그 자리에서 방향만 바꾸고 카메라를 등 뒤로(사람이 화면을 끌어 돌리는 대신 — 사진 사이에만)
const PLAN = [
  [0, [{ mx: -0.25, mz: -1, n: 210 }]], [3.5, [{ mx: 0.35, mz: -1, n: 60 }]], [4.6, [{ paw: true, n: 45 }]],
  [5.4, { turn: 0 }, [{ mx: 0.3, mz: 1, n: 240 }]], [9.6, [{ mz: 1, jump: true, n: 60 }]],
  [10.6, [{ mx: 1, mz: 0.15, n: 120 }]], [12.6, { turn: -90 }, [{ mx: -1, mz: 0.2, n: 90 }]], [14.2, [{ mx: 0.2, mz: 1, run: true, n: 150 }]],
  [17, [{ paw: true, n: 40 }]], [17.7, { turn: 180 }, [{ mx: -0.2, mz: -1, run: true, n: 140 }]],
];
const SHOTS = [0.25, 1.1, 3.4, 6.6, 9.3, 12.6, 16.2, 19.4]; // 커지기 시작 기준 초(커지기 ≈ 1.6초 포함)

async function run(kind) {
  const phone = kind === 'phone';
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  const thr = Number(process.env.THROTTLE ?? (phone ? 4 : 1)); // 폰: CPU 4배 느리게(보통 폰 흉내 — GPU 는 이 PC 그대로)
  if (thr > 1) await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: thr });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${base}/lab/market.html?fs=0${phone ? '&device=touch' : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__market && window.__bigcat, null, { timeout: 120000 });
  await page.waitForTimeout(Number(process.env.WAIT ?? 10000)); // 끝 장면 세트 받기(2.5초 뒤) · 카드 지나감 · 처음 깨짐 준비(실제 놀이에선 몇 분 뒤에 가득 참)
  // 재기: 초당 화면(1초 칸) · 그리기·삼각형 가장 많을 때 · 고양이 가장 낮은 높이 · 잡힘
  await page.evaluate(() => {
    const m = window.__market, R = window.__marketR, B = window.__bigcat;
    const w = window.__bcw = { fr: [], cur: 0, t0: performance.now(), last: performance.now(), maxDt: 0, calls: 0, tris: 0, minY: 9, held: 0, caught0: m.npc?.caughtCount ?? 0, phases: [] };
    const tick = () => {
      w.cur++;
      const now = performance.now();
      if (B.active && B.phase !== 'end' && !w.shot) w.maxDt = Math.max(w.maxDt, now - w.last); // 사진 찍는 화면은 뺌(찍기가 화면을 멈춤)
      if (w.shot > 0) { w.shot--; w.dirty = true; }
      w.last = now;
      if (now - w.t0 >= 1000) { if (B.active && B.phase !== 'end' && !w.dirty) { w.fr.push(w.cur * 1000 / (now - w.t0)); w.frp = (w.frp ?? '') + B.phase[0] + Math.round(w.cur * 1000 / (now - w.t0)) + ' '; } w.cur = 0; w.t0 = now; w.dirty = false; }
      if (B.active && B.phase !== 'end') { const r = R.info.render; w.calls = Math.max(w.calls, r.calls); w.tris = Math.max(w.tris, r.triangles); w.minY = Math.min(w.minY, m.player.state.y, m.player.state.ground); if (m.player.held) w.held++; }
      if (w.phases[w.phases.length - 1] !== B.phase) w.phases.push(B.phase);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    m.grow.add(1000); // 말썽 가득 → 빅캣
  });
  const t0 = Date.now();
  let si = 0, pi = 0, rageT = null;
  while (si < SHOTS.length || pi < PLAN.length) {
    const el = (Date.now() - t0) / 1000;
    if (si < SHOTS.length && el >= SHOTS[si] && process.env.SHOTS === '0') { si++; continue; }
    if (si < SHOTS.length && el >= SHOTS[si]) { await page.evaluate(() => { window.__bcw.shot = 6; }); await page.screenshot({ path: `${OUT}/${kind}-${String(si).padStart(2, '0')}.png` }); si++; continue; }
    if (rageT === null && (await page.evaluate(() => window.__bigcat.phase)) === 'rage') rageT = el;
    if (rageT !== null && pi < PLAN.length && el - rageT >= PLAN[pi][0]) {
      const e = PLAN[pi], turn = e.length > 2 ? e[1].turn : null, sc = e[e.length - 1];
      await page.evaluate(([turn, sc]) => {
        const P = window.__market.player, s = P.state;
        if (turn !== null) P.reset(s.x, s.z, turn, 0);
        P.script(sc);
      }, [turn, sc]);
      pi++; continue;
    }
    await page.waitForTimeout(40);
    if (el > 40) break;
  }
  const mid = await page.evaluate(() => window.__bigcat.info());
  await page.waitForFunction(() => window.__market.end.active, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${OUT}/${kind}-08-roof.png` });
  for (let i = 0; i < 14; i++) { // 11-26 엔딩: 한 바퀴·올려다봄·잠·거실 꿈(약 30초) — 4초마다 한 장
    if (await page.evaluate(() => window.__market.round.over)) break;
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${OUT}/${kind}-end-${String(i).padStart(2, '0')}.png` });
  }
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${kind}-09-card.png` });
  const end = await page.evaluate(() => ({ over: window.__market.round.over, card: window.__market.round.cards().card, len: document.querySelector('.mk-len')?.textContent ?? '', info: window.__bigcat.info(), w: window.__bcw, caught: window.__market.npc?.caughtCount ?? 0,
    perf: window.__bigcat.perf?.() ?? null, ending: window.__ending?.perf?.() ?? null }));
  const fr = end.w.fr, avg = fr.reduce((a, b) => a + b, 0) / Math.max(1, fr.length), low = Math.min(...fr);
  console.log(`[${kind}] 흐름 ${end.w.phases.join(' → ')} · 부순 조각 ${end.info.broken}/${end.info.pieces} · 무너진 구역 ${end.info.brokenRegions}/${end.info.regions}`);
  console.log(`[${kind}] 1초 칸: ${end.w.frp}`);
  console.log(`[${kind}] CPU ${thr}배 느리게 · 초당 화면 평균 ${avg.toFixed(1)} · 가장 낮은 1초 ${low.toFixed(1)} · 가장 긴 화면 ${end.w.maxDt.toFixed(0)}ms · 그리기 최대 ${end.w.calls} · 삼각형 최대 ${end.w.tris} · 상인 ${JSON.stringify(mid.flee)}`);
  // 단계별 성능(window.__bigcat.perf — lab/market/bigcatPerf.ts): world = 그 화면 삼각형 − 그려진 고양이 삼각형 · worst = 세상이 가장 많던 화면의 덩어리별 '삼각형/물체'
  const bp = end.perf ?? { phases: {} };
  console.log(`[${kind}] 단계별 최대(빅캣) · 뺀 뒷면 삼각형 ${bp.backCut ?? '-'}`);
  for (const k of ['grow', 'rage', 'run', 'end', 'win']) {
    const v = bp.phases[k];
    if (!v) { console.log(`  ${k}: 기록 없음`); continue; }
    console.log(`  ${k}: 삼각형 ${v.tris} · 세상(고양이 뺌) ${v.world} · 고양이 ${v.cat} · 그리기 ${v.calls} · 화면 ${v.frames}`);
    if (v.worst) console.log(`     세상 최대 화면: ${Object.entries(v.worst).slice(0, 12).map(([n, s]) => `${n} ${s}`).join(' · ')}`);
  }
  for (const [k, v] of Object.entries(end.ending?.phases ?? {})) console.log(`  엔딩 ${k}: 삼각형 ${v.tris} · 세상 ${v.world} · 그리기 ${v.calls}`);
  const bigPh = ['grow', 'rage', 'run'].map((k) => bp.phases[k]).filter(Boolean);
  check(`[${kind}] 빅캣 동안 세상 삼각형(고양이 뺌) 5만 이하`, bigPh.length > 0 && bigPh.every((v) => v.world <= 50000), bigPh.map((v) => v.world));
  check(`[${kind}] 빅캣 동안 그리기 90 미만`, bigPh.length > 0 && bigPh.every((v) => v.calls < 90), bigPh.map((v) => v.calls));
  check(`[${kind}] 콘솔 오류 0`, errs.length === 0, errs.slice(0, 3));
  check(`[${kind}] 커짐 → 날뜀 → 천창 → 끝`, ['grow', 'rage', 'run', 'end'].every((p) => end.w.phases.includes(p)), end.w.phases);
  check(`[${kind}] 고양이가 바닥 밑으로 안 빠짐(가장 낮은 높이 ≥ -0.05)`, end.w.minY >= -0.05, end.w.minY);
  check(`[${kind}] 상인이 안 잡음(안긴 화면 0 · 잡힌 수 그대로)`, end.w.held === 0 && end.caught === end.w.caught0, { held: end.w.held, caught: end.caught });
  check(`[${kind}] 부순 것 > 150조각 · 구역 > 25`, end.info.broken > 150 && end.info.brokenRegions > 25, { broken: end.info.broken, regions: end.info.brokenRegions });
  check(`[${kind}] 조각이 바닥 밑으로 안 빠짐`, end.info.minY > -0.05, end.info.minY);
  check(`[${kind}] 끝 장면 → 결과 카드(이김) · 몸길이 줄에 빅캣`, end.over === 'win' && end.card && /빅캣/.test(end.len), { over: end.over, card: end.card, len: end.len });
  // [한 판 더]: 되돌림(조각 덩어리 없음 · 배율 1 · 상인 AI)
  await page.click('.mk-card button');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${kind}-10-again.png` });
  const back = await page.evaluate(() => ({ phase: window.__bigcat.phase, k: window.__bigcat.info().k, debris: window.__market.player.cat.root.parent.children.filter((c) => c.name === 'bigcat_debris' && c.visible).length, npc: (window.__market.npc?.list ?? []).map((x) => x.h.driver()) }));
  check(`[${kind}] [한 판 더] 되돌림`, back.phase === 'idle' && Math.abs(back.k - 1) < 0.01 && back.debris === 0 && back.npc.every((d) => d === 'ai'), back);
  check(`[${kind}] 되돌린 뒤 오류 0`, errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

if (what === 'pc' || what === 'all') await run('pc');
if (what === 'phone' || what === 'all') await run('phone');
await browser.close();
console.log(fails ? `실패 ${fails}개` : '모두 통과');
process.exit(fails ? 1 : 0);
