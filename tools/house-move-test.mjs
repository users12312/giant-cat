// 거실 놀이 땅 위 움직임 이음매 점검(사장님 11-23 "WASD·스페이스 움직임에 끊김 없이 자연스럽게"):
//  ① 서 있다가 누름 → 첫 걸음(걷기 동작 무게 0.5)까지 ② 손 뗌 → 멈춤까지 거리(걷다·뛰다) ③ 8자 달리기·급정거·제자리 돌기·다시 출발·
//  점프 착지 후 달리기·앞발 뒤 걷기·앉았다 걷기 동안 몸통 뼈 '튐'(회전 빠르기 급변) 횟수와 디딘 발 미끄러짐
// 사용: BASE=http://localhost:5182 node tools/house-move-test.mjs   (고정 걸음 1/60초, 집사 없이)
import { chromium } from 'playwright-core';
const base = process.env.BASE || 'http://localhost:5182';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 700, height: 500 } });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${base}/lab/house.html?play=1&butler=0`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
const r = await page.evaluate(() => {
  const h = window.__house, P = h.player; h.manual = true;
  const S = () => P.state, out = {};
  const deg = (d, run = false) => ({ mx: Math.sin(d * Math.PI / 180), mz: Math.cos(d * Math.PI / 180), run });
  const wWalk = () => { const m = /(?:walk|run):([\d.]+)/g; let s = 0, x; const t = P.animNames(); while ((x = m.exec(t))) s += +x[1]; return s; };
  // ① 첫 걸음
  P.reset(0.3, 0.6, 0, 0.012); P.sim(40);
  let n = 0; while (n < 60) { P.sim(1, deg(0)); n++; if (wWalk() >= 0.5) break; }
  out.firstStepMs = Math.round(n * 1000 / 60);
  // ② 멈춤 거리
  const stopDist = (run) => { P.reset(-1.2, -0.6, 90, 0); P.sim(10); P.sim(70, deg(90, run)); const x0 = S().x; let k = 0; while (k < 120) { P.sim(1); k++; if (S().mode !== 'stop' && S().speed < 0.01) break; } return { cm: +((S().x - x0) * 100).toFixed(1), s: +(k / 60).toFixed(2) }; };
  out.stopWalk = stopDist(false); out.stopRun = stopDist(true);
  // ③ 한 바퀴: 8자 → 급정거 → 제자리 돌기 → 다시 출발 → 점프 착지 후 달리기 → 앞발 → 걷기 → 앉았다 걷기
  P.meter.reset();
  P.reset(0.2, 0.2, 90, 0.012); P.meter.forget(); P.sim(20);
  for (let i = 0; i < 180; i++) P.sim(1, deg(90 + i * 2, true));      // 오른쪽으로 한 바퀴
  for (let i = 0; i < 180; i++) P.sim(1, deg(90 - i * 2, true));      // 왼쪽으로 한 바퀴
  P.sim(60);                                                             // 급정거
  P.sim(70, deg(-90 + 180));                                             // 뒤돌아(제자리 돌기) 출발
  P.sim(30, deg(90, true)); P.sim(1, { ...deg(90, true), jump: true }); P.sim(60, deg(90, true)); // 달리다 점프 → 착지 후 달리기
  P.sim(40); P.sim(1, { paw: true }); P.sim(70); P.sim(40, deg(0));    // 앞발 → 걷기
  P.sim(60 * 6); P.sim(60, deg(180));                                    // 앉았다 → 걷기
  const raw = P.meter.raw().modes;
  let jerks = 0; const per = {};
  for (const [k, v] of Object.entries(raw)) { jerks += v.jerks; per[k] = `튐 ${v.jerks}${v.jerkAt ? '(' + v.jerkAt + ')' : ''} · 미끄러짐 95% ${(v.p95 * 100).toFixed(1)} 최대 ${(v.max * 100).toFixed(1)}cm/s`; }
  out.jerksTotal = jerks; out.perMode = per; out.jerkBones = P.meter.raw().byBone;
  return out;
});
console.log(JSON.stringify(r, null, 1));
console.log(errs.join('\n') || 'no errors');
await browser.close();
