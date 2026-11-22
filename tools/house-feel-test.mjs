// 거실 놀이 손맛 점검(사장님 11-22 "누르면 바로 뜨고, 떨어지는 것도 자연스럽게, 막히는 느낌 없이"):
//  ① 입력 → 몸이 뜨기까지(ms, 서서·달리며) ② 누르고 있는데 조작이 안 먹는 시간 최대(웅크림·착지, 목표 0.15초 이하)
//  ③ 가구 둘레를 달릴 때 걸려 멈춘 프레임 수(목표 0) ④ 가장자리에서 걸어 나가면 떨어지나 ⑤ 코요테 점프 ⑥ 톡/꾹 높이 차
// 사용: BASE=http://localhost:5182 node tools/house-feel-test.mjs   (고정 걸음 1/60초)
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
  const deg = (d, m = 1) => ({ mx: Math.sin(d * Math.PI / 180) * m, mz: Math.cos(d * Math.PI / 180) * m });
  const lift = (inp) => { let n = 0; const g = S().ground; P.sim(1, { ...inp, jump: true }); n++; while (S().y <= g + 0.002 && n < 60) { P.sim(1, inp); n++; } return Math.round((n - 1) * 1000 / 60); };
  // ① 서서 / 달리며 뜨기
  P.reset(0.6, 0.6, 0, 0.012); P.sim(30);
  out.liftStandMs = lift({});
  P.sim(90);
  P.reset(-0.8, 0.9, 90, 0.012); P.sim(40, { ...deg(90), run: true });
  out.liftRunMs = lift({ ...deg(90), run: true });
  // ② 누르고 있는데 안 먹는 시간: 점프→착지 동안 입력을 계속 줌, 웅크림·착지(움직이지 않는) 걸음 수
  let locked = 0, worst = 0;
  P.reset(0.6, 0.6, 0, 0.012); P.sim(20);
  P.sim(1, { ...deg(0), jump: true });
  for (let i = 0; i < 120; i++) { P.sim(1, deg(0)); const m = S().mode; if (m === 'takeoff' || m === 'land') { locked++; worst = Math.max(worst, locked); } else locked = 0; }
  out.lockMaxS = +(worst / 60).toFixed(3);
  // 높은 데서 떨어진 뒤(선반 1.2 m → 바닥)
  P.reset(1.9, 2.3, 180, 1.2); locked = 0; worst = 0;
  for (let i = 0; i < 150; i++) { P.sim(1, deg(180)); const m = S().mode; if (m === 'land') { locked++; worst = Math.max(worst, locked); } else locked = 0; }
  out.lockAfterHighDropS = +(worst / 60).toFixed(3);
  // ③ 가구 둘레 달리기: 소파 팔걸이·거실장·협탁을 비스듬히 들이받으며 달림 → 걸려 멈춘 걸음
  const stuckRun = (x, z, yaw, dirs, n) => { P.reset(x, z, yaw, 0); P.sim(10); let st = 0; for (const d of dirs) for (let i = 0; i < n; i++) { P.sim(1, { ...deg(d), run: true }); if (S().mode === 'move' && S().speed < 0.05) st++; } return st; };
  out.stuck = {
    sofaArm: stuckRun(-1.0, 0.9, 30, [40, 60], 70),           // 소파 왼 팔걸이 모서리로 비스듬히 → 소파 앞을 따라
    standFront: stuckRun(-0.8, -1.6, 160, [160, 120], 70),    // 거실장 앞을 비스듬히 스치며
    sideTable: stuckRun(-1.6, 1.3, 40, [40, 80, 120], 50),    // 협탁 기둥 둘레
    wallSlide: stuckRun(2.3, 0.5, 60, [70], 120),             // 오른쪽 벽에 비스듬히 대고 달림
  };
  // ④ 가장자리에서 걸어 나가기(거실장 위 → 앞으로)
  P.reset(-0.45, -2.2, 0, 0.4); P.sim(5);
  let fell = false, landedY = -1;
  for (let i = 0; i < 120; i++) { P.sim(1, deg(0)); if (S().mode === 'air') fell = true; if (fell && S().mode !== 'air') { landedY = S().ground; break; } }
  out.edgeFall = { fell, landedY };
  // ⑤ 코요테: 떨어지기 시작하고 3걸음(0.05초) 뒤 누름 → 뜸
  P.reset(-0.45, -2.2, 0, 0.4); P.sim(5);
  let coy = 'no';
  for (let i = 0; i < 80; i++) { P.sim(1, deg(0)); if (S().mode === 'air') { P.sim(3, deg(0)); const vy0 = S().air?.vy ?? 0; P.sim(1, { ...deg(0), jump: true }); coy = (S().air?.vy ?? 0) > vy0 + 0.5 ? 'yes' : 'no'; break; } }
  out.coyote = coy;
  // ⑥ 톡 / 꾹 높이(갈 곳 없는 빈 바닥)
  const peak = (held) => { P.reset(0.2, 0.0, 90, 0.012); P.sim(30); const g = S().ground; let top = g; P.sim(1, { jump: true, jumpHeld: held }); for (let i = 0; i < 70; i++) { P.sim(1, { jumpHeld: held && i < 40 }); top = Math.max(top, S().y); } return +(top - g).toFixed(3); };
  out.hopTap = peak(false); out.hopHold = peak(true);
  return out;
});
console.log(JSON.stringify(r, null, 1));
console.log(errs.join('\n') || 'no errors');
await browser.close();
