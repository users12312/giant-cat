// 성능 예산 재기(12-04 최적화): 멈춘 빌드(dist)를 Vercel 처럼 brotli 로 주는 작은 서버를 띄우고
//  load  = 폰(390×844, DPR 3, 손가락) + CPU N배 느리게 + 4G 로 /play/ 시작 화면까지 · [시작] 뒤 놀 수 있을 때까지 시간 · 받은 양(압축 뒤)·파일 목록
//  frame = 같은 폰으로 이야기 판(?story=0)을 15초 걸어 다니고 식탁 그릇 와르르 한 번 → 화면 한 장 JS 시간(rAF 콜백 = 게임 갱신 + 물리 + 그리기 명령) 평균·p95·최대, 화면 간격
// 사용: node tools/perf-budget.mjs <dist 폴더> [load|frame|all] [cpu배수=4] [net=fast4g|slow4g|none]
//  예: node tools/perf-budget.mjs "$LOCALAPPDATA/Temp/claude/op" all 4 fast4g
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

const [DIST, MODE = 'all', CPU = '4', NET = 'fast4g'] = process.argv.slice(2);
if (!DIST || !existsSync(DIST)) { console.log('사용: node tools/perf-budget.mjs <dist> [load|frame|all] [cpu] [fast4g|slow4g|none]'); process.exit(2); }
const PORT = Number(process.env.PORT || 5296);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.bin': 'application/octet-stream', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const SQUEEZE = new Set(['.html', '.js', '.css', '.json', '.glb', '.bin', '.svg']); // Vercel 이 brotli 로 주는 것(라이브 사이트 머리글로 확인: glb·json = br, webp = 그대로)
const cache = new Map();
const server = createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/play/' || p === '/play') p = '/lab/house.html';
  let f = join(DIST, p);
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!existsSync(f)) { res.writeHead(404); res.end(); return; }
  const ext = extname(f), br = SQUEEZE.has(ext) && /br/.test(req.headers['accept-encoding'] || '');
  let body = cache.get(f + br);
  if (!body) { body = readFileSync(f); if (br) body = brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }); cache.set(f + br, body); }
  res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream', 'content-length': body.length, 'cache-control': p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=604800', ...(br ? { 'content-encoding': 'br' } : {}) });
  res.end(body);
});
await new Promise((r) => server.listen(PORT, r));
const base = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const NETS = { fast4g: { latency: 170, down: 9000, up: 1500 }, slow4g: { latency: 562.5, down: 1600, up: 750 } }; // Chrome 개발자 도구 'Fast 4G' · 'Slow 4G'(예전 Fast 3G)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function phonePage() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
  if (NETS[NET]) { const n = NETS[NET]; await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: n.latency, downloadThroughput: n.down * 1000 / 8, uploadThroughput: n.up * 1000 / 8 }); }
  if (+CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +CPU });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  return { ctx, page, cdp, errs };
}

/** 받은 파일 기록(압축 뒤 바이트 = encodedDataLength) */
function netLog(cdp) {
  const reqs = new Map(), done = [];
  cdp.on('Network.requestWillBeSent', (e) => reqs.set(e.requestId, { url: e.request.url, t: e.timestamp }));
  cdp.on('Network.loadingFinished', (e) => { const r = reqs.get(e.requestId); if (r) done.push({ ...r, bytes: e.encodedDataLength, end: e.timestamp }); });
  return { done, mark: () => done.length };
}
const kb = (b) => (b / 1024).toFixed(0);
const sumOf = (a) => a.reduce((s, r) => s + r.bytes, 0);
const short = (u) => u.replace(base, '').replace(/^\/assets\//, 'a/').replace(/-[\w-]{8}\./, '.');

async function runLoad() {
  const { ctx, page, cdp, errs } = await phonePage();
  const net = netLog(cdp);
  const PT = process.env.PROF === 'title'; // PROF=title = 시작 화면까지 · PROF=1 = [시작] 뒤 놀 수 있을 때까지 JS 표본
  if (PT) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  const t0 = Date.now();
  await page.goto(`${base}/play/?fs=0`, { waitUntil: 'commit' });
  await page.waitForSelector('.qt.on .qt-start', { timeout: 180000 });
  const tTitle = (Date.now() - t0) / 1000;
  const n0 = net.mark(), titleFiles = net.done.slice(0, n0);
  const fontAtTitle = await page.evaluate(() => document.fonts.check('40px Jua', '나랑놀아')); // 시작 화면이 뜬 순간 제목 글꼴이 이미 왔나(늦으면 글꼴이 바뀌어 보임)
  if (PT) await profDump(cdp);
  await wait(3000); // 시작 화면에 머무는 동안 뒤에서 받는 것(놀이 코드 미리 받기)
  const n1 = net.mark(), idleFiles = net.done.slice(n0, n1);
  if (process.env.PROF === '1') { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  const t1 = Date.now();
  await page.evaluate(() => document.querySelector('.qt-start').click());
  await page.waitForFunction(() => window.__house && document.querySelector('.qt') == null, null, { timeout: 180000 });
  await page.waitForFunction(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
  const tPlay = (Date.now() - t1) / 1000;
  if (process.env.PROF === '1') await profDump(cdp);
  await wait(4000);
  const afterFiles = net.done.slice(n1);
  const out = { cpu: +CPU, net: NET, tTitle, tPlay, fontAtTitle, titleKB: +kb(sumOf(titleFiles)), idleKB: +kb(sumOf(idleFiles)), afterStartKB: +kb(sumOf(afterFiles)), errs };
  console.log(`[load] CPU ${CPU}배 · ${NET} · 시작 화면까지 ${tTitle.toFixed(1)}초 (그때까지 ${kb(sumOf(titleFiles))}KB) · 그때 제목 글꼴 ${fontAtTitle ? '있음' : '아직 없음'} · [시작] 뒤 놀 수 있을 때까지 ${tPlay.toFixed(1)}초 · 그 뒤 4초까지 받은 양 ${kb(sumOf(afterFiles))}KB`);
  const big = (a) => [...a].sort((x, y) => y.bytes - x.bytes).filter((r) => r.bytes > 8000).map((r) => `${short(r.url)} ${kb(r.bytes)}`).join(' · ');
  console.log('  시작 화면 전:', big(titleFiles));
  console.log(`  시작 화면에 있는 3초 동안(${kb(sumOf(idleFiles))}KB):`, big(idleFiles));
  console.log('  [시작] 뒤:', big(afterFiles));
  if (errs.length) console.log('  오류:', errs.slice(0, 3));
  await ctx.close();
  return out;
}

/** rAF 콜백 시간 재기(three 의 setAnimationLoop 도 window.requestAnimationFrame 을 씀) */
function installFrameRec() {
  const raf = window.requestAnimationFrame.bind(window);
  // 한 화면(같은 rAF 시각 t)에 불린 콜백 시간을 모두 더함 = 그 화면의 JS 시간
  const R = { cb: [], gap: [], on: false, t: -1, sum: 0, lastT: 0 };
  const flush = () => { if (R.t >= 0 && R.on) { R.cb.push(R.sum); if (R.lastT) R.gap.push(R.t - R.lastT); } if (R.t >= 0) R.lastT = R.t; };
  window.requestAnimationFrame = (fn) => raf((t) => {
    if (t !== R.t) { flush(); R.t = t; R.sum = 0; }
    const a = performance.now();
    fn(t);
    R.sum += performance.now() - a;
  });
  R.reset = () => { R.cb.length = 0; R.gap.length = 0; R.lastT = 0; R.t = -1; R.on = true; };
  window.__frameRec = R;
}
/** 표본 재기 결과 → 파일별·함수별 자기 시간 상위 */
async function profDump(cdp) {
    const { profile } = await cdp.send('Profiler.stop');
    const self = new Map(), byFile = new Map(); const dt = new Map();
    for (let i = 0; i < profile.samples.length; i++) dt.set(profile.samples[i], (dt.get(profile.samples[i]) || 0) + (profile.timeDeltas[i] || 0));
    let total = 0;
    for (const n of profile.nodes) {
      const t = (dt.get(n.id) || 0) / 1000; total += t;
      const f = n.callFrame, file = (f.url.split('/').pop() || '(' + f.functionName + ')').replace(/-[\w-]{8}\.js/, '.js');
      const key = `${f.functionName || '(익명)'} @${file}:${f.lineNumber + 1}`;
      self.set(key, (self.get(key) || 0) + t); byFile.set(file, (byFile.get(file) || 0) + t);
    }
    const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${(v / total * 100).toFixed(1)}% ${k}`);
    const NL = String.fromCharCode(10) + '  ';
    if (process.env.PROF_FN) { // 이 함수를 부른 길(위로 6칸) 별 시간
      const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n);
      const byId = new Map(profile.nodes.map((n) => [n.id, n])); const paths = new Map();
      for (const n of profile.nodes) {
        if (n.callFrame.functionName !== process.env.PROF_FN) continue;
        const t = (dt.get(n.id) || 0) / 1000; if (!t) continue;
        const chain = []; let q = parent.get(n.id); while (q && chain.length < 14) { chain.push(q.callFrame.functionName || '(익명)'); q = parent.get(q.id); }
        const k = chain.join(' < '); paths.set(k, (paths.get(k) || 0) + t);
      }
      console.log('[prof] ' + process.env.PROF_FN + ' 부른 길:' + NL + top(paths, 12).join(NL));
    }
    console.log('[prof] 파일별:' + NL + top(byFile, 18).join(NL));
    console.log('[prof] 함수별 자기 시간:' + NL + top(self, 45).join(NL));
  }
const stat = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const avg = s.reduce((p, v) => p + v, 0) / s.length; return { n: s.length, avg: +avg.toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), max: +s[s.length - 1].toFixed(1) }; };

async function runFrame() {
  const { ctx, page, cdp, errs } = await phonePage();
  if (NETS[NET]) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); // 화면 시간 잴 땐 망 제한 없음
  await page.addInitScript(installFrameRec);
  await page.goto(`${base}/lab/house.html?play=1&fs=0&story=0&device=touch`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__house, null, { timeout: 180000 });
  await wait(+(process.env.WARMUP || 6) * 1000); // 처음 셰이더·방 받기(rooms.load) 가라앉힘 · WARMUP=35 = 방 셋을 다 받은 뒤(가만한 상태만 잼)
  // 걷기: 거실을 여러 방향으로(조이스틱 손가락), 15초
  const JX = 90, JY = 640;
  await page.evaluate(() => { window.__house.player.reset(1.2, 0.6, 90, 0); });
  await wait(500);
  await page.evaluate(() => { const R = window.__frameRec; R.reset(); });
  const PROF = process.env.PROF === '1'; // PROF=1 = 걷기·와르르 동안 JS 표본 재기(함수별 자기 시간 상위) — 줄이지 않은 빌드(--minify false)에서
  if (PROF) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: JX, y: JY, id: 1 }] });
  const t0 = Date.now(); let k = 0;
  while (Date.now() - t0 < 15000) {
    const a = k++ * 0.9;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: JX + Math.sin(a) * 55, y: JY - Math.cos(a) * 55, id: 1 }] });
    await wait(500);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const walk = await page.evaluate(() => { const R = window.__frameRec; R.on = false; return { cb: R.cb.slice(), gap: R.gap.slice() }; });
  // 와르르: 식탁 그릇(시험 손잡이로 앞에 세우고 장치를 바로 쓰러뜨림 = chain-test 의 방아쇠와 같은 결과)
  await page.evaluate(() => { const R = window.__frameRec; R.reset(); window.__house.player.reset(4.5, -0.95, -13, 0.72); });
  await wait(300);
  const io = { k: 0 };
  const tw = Date.now(); let trig = false;
  while (Date.now() - tw < 7000 && !trig) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: JX, y: JY, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: JX, y: JY - 40, id: 1 }] });
    await wait(250);
    const b = await page.locator('.cp-btn', { hasText: '앞발' }).boundingBox();
    if (b) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: JX, y: JY - 40, id: 1 }, { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 2 }] });
    await wait(80);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    trig = await page.evaluate(() => window.__chain.info().parts.some((p) => p.name === 'dishes' && p.state !== 'armed'));
    io.k++;
  }
  await wait(5000);
  const crash = await page.evaluate(() => { const R = window.__frameRec; R.on = false; return { cb: R.cb.slice(), gap: R.gap.slice(), awake: window.__house.physics.awakeCount() }; });
  if (PROF) await profDump(cdp);
  const out = { cpu: +CPU, walk: { js: stat(walk.cb), gap: stat(walk.gap) }, crash: { trig, js: stat(crash.cb), gap: stat(crash.gap) }, errs };
  console.log(`[frame] CPU ${CPU}배 · 걷기 15초: JS ${JSON.stringify(out.walk.js)} 간격 ${JSON.stringify(out.walk.gap)}`);
  console.log(`[frame] 와르르(${trig ? '터짐' : '안 터짐'}) 뒤 5초: JS ${JSON.stringify(out.crash.js)} 간격 ${JSON.stringify(out.crash.gap)}`);
  if (errs.length) console.log('  오류:', errs.slice(0, 3));
  await ctx.close();
  return out;
}

const res = {};
try {
  if (MODE === 'load' || MODE === 'all') res.load = await runLoad();
  if (MODE === 'frame' || MODE === 'all') res.frame = await runFrame();
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(res));
