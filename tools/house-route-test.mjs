// 넓힌 집(LDK) 길 시험: 높은 길 둘(바닥 → 의자 → 식탁 → 조리대 → 냉장고 위 / 소파 등받이 → 캣타워 → 책장 꼭대기)·
// 조리대 싱크 앞 띠 걷기·빨래 바구니 들어가고 나오기·숨는 곳(식탁 밑·바구니 안·냉장고 옆 틈)이 되는지 고정 걸음(1/60초)으로.
// 점프는 사람처럼: 스페이스를 hold 걸음 누르고(32 = 끝까지 꾹), 처음 air 걸음 동안 가려는 쪽을 누름(게임이 갈 곳을 고르지 않음, 11-23).
// 사용: BASE=http://localhost:5182 node tools/house-route-test.mjs   → 줄마다 기대값과 결과, 끝에 통과 수
import { chromium } from 'playwright-core';
const base = process.env.BASE || 'http://localhost:5182';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 700, height: 500 } });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${base}/lab/house.html?play=1&butler=0&fs=0`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
const H = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'a', c)(window.__house, a), [code, a]);
await H('h.manual = true');
const deg = (d) => ({ mx: Math.sin(d * Math.PI / 180), mz: Math.cos(d * Math.PI / 180) });
const st = () => H('const s = h.player.state; return { mode: s.mode, x: +s.x.toFixed(2), z: +s.z.toFixed(2), g: +s.ground.toFixed(3), hid: h.human.catHidden() };');
const reset = (x, z, yaw, g = 0) => H('h.player.reset(a[0], a[1], a[2], a[3]);', x, z, yaw, g);
const sim = (n, inp = {}) => H('h.player.sim(a[0], a[1]);', n, inp);
// 바라보는 쪽(yaw)으로 hold 걸음 꾹 + air 걸음 그쪽 누름
const jump = async (hold = 32, air = 30) => {
  await H('const [hold, air] = a, P = h.player, y = P.state.yaw, d = { mx: Math.sin(y), mz: Math.cos(y) }; P.sim(1, { jump: true, jumpHeld: hold > 1, ...d }); for (let i = 1; i < 110; i++) P.sim(1, { jumpHeld: i < hold, ...(i < air ? d : {}) });', hold, air);
  return st();
};
let ok = 0, n = 0;
const check = (name, s, pass) => { n++; if (pass) ok++; console.log(`${pass ? '통과' : '실패'} · ${name} → ${JSON.stringify(s)}`); };

// 1) 바닥 → 의자(0.45) → 식탁(0.72) → 조리대(0.90, 35 cm 틈 건너뛰기) → 냉장고 위(1.85)
await reset(3.57, 0.15, 180); let s = await jump(); check('바닥 → 의자 앉는 면', s, Math.abs(s.g - 0.45) < 0.01);
await reset(3.57, -0.40, 90, 0.45); s = await jump(12, 15); check('의자 → 식탁', s, Math.abs(s.g - 0.72) < 0.01);
await reset(4.45, -1.25, 180, 0.72); s = await jump(); check('식탁 → 조리대(틈 건너뛰기)', s, Math.abs(s.g - 0.9) < 0.01);
await reset(6.74, -1.5, 0, 0.9); await sim(150, deg(0)); s = await st(); check('조리대 싱크 앞 띠 걷기', s, s.z > 0.3 && Math.abs(s.g - 0.9) < 0.01);
await reset(6.74, 0.42, 0, 0.9); s = await jump(); check('조리대 → 냉장고 위', s, Math.abs(s.g - 1.85) < 0.01);
// 2) 소파 등받이(0.83) → 캣타워 꼭대기(1.40) → 책장 꼭대기(1.85) · 벽 선반(1.2) → 캣타워
await reset(1.2, 2.12, 90, 0.83); s = await jump(); check('소파 등받이 → 캣타워 꼭대기', s, Math.abs(s.g - 1.4) < 0.01);
await reset(2.05, 2.12, 90, 1.40); s = await jump(); check('캣타워 → 책장 꼭대기', s, Math.abs(s.g - 1.85) < 0.01);
await reset(2.0, 2.3, 180, 1.2); s = await jump(12, 15); check('벽 선반 → 캣타워 꼭대기', s, Math.abs(s.g - 1.4) < 0.01);
await reset(1.9, 1.55, 0); s = await jump(); check('바닥 → 캣타워 낮은 판', s, Math.abs(s.g - 0.4) < 0.01);
// 3) 빨래 바구니: 들어가기(테 넘기) → 숨음 → 나오기
await reset(4.42, 1.62, 0); s = await jump(); check('바구니 들어가기', s, Math.abs(s.g - 0.15) < 0.02 && s.hid);
await reset(4.42, 2.17, 180, 0.15); await jump(); s = await H('const s = h.player.state; return { g: +s.ground.toFixed(3), z: +s.z.toFixed(2) };');
check('바구니 나오기', s, s.g < 0.02);
// 3b) 사장님 말씀(11-23): W 를 누르고 걸으며 스페이스 → 옆(왼쪽 소파)으로 꺾이지 않고 걷던 쪽으로 곧게(톡·꾹 둘 다)
for (const hold of [1, 32]) {
  await reset(-0.6, 0.8, 90); await sim(20, deg(90)); const z0 = (await st()).z;
  await sim(1, { ...deg(90), jump: true, jumpHeld: hold > 1 }); await sim(80, { ...deg(90), jumpHeld: hold > 1 }); s = await st();
  check(`W + 스페이스(${hold === 1 ? '톡' : '꾹'}) = 앞으로 곧게, 소파로 안 꺾임`, s, Math.abs(s.z - z0) < 0.02 && s.g < 0.02);
}
// 4) 숨는 곳
await reset(4.15, -0.75, 90); await sim(5); s = await st(); check('식탁 밑 = 숨음', s, s.hid);
await reset(6.2, 1.54, 90); await sim(70, deg(90)); s = await st(); check('냉장고 옆 틈 = 숨음', s, s.hid && s.x > 6.45);
await reset(2.6, 0.5, 90); await sim(5); s = await st(); check('트인 바닥 = 안 숨음', s, !s.hid);
console.log(`\n${ok}/${n} 통과`, errs.length ? '\n오류: ' + errs.join('\n') : '');
await browser.close();
