// 숨을 곳·도망 길 시험(11-26 ⑤): 고정 걸음(1/60초)으로 새 숨을 곳에 실제로 갈 수 있는지 + 숨음 판정(catHide 종류)을 확인하고 사진(shots/dad/hide-N.png).
// 높은 곳(캣타워·책장·냉장고·창가 선반) = 점프·벽 타기 / 좁은 틈(소파·캣타워 사이·소파 끝 구석·냉장고 옆) / 막힌 곳(택배 상자·빨래 바구니) / 커튼 뒤.
// 사용: BASE=http://localhost:5197 node tools/house-hide-test.mjs [stage]   (stage = 0 아기 기본, 1 청소년, 2 어른)
// 어른(실제 크기, 몸 약 0.5 m)은 택배 상자·빨래 바구니·소파 끝 구석에 몸이 안 들어감(11-26 실제 크기 — 클수록 숨을 곳이 줄어 조금 더 어렵게) · 창가 선반은 벽 타기 대신 바닥에서 점프로
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5197';
const stage = Number(process.argv[2] ?? 0);
mkdirSync('shots/dad', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(`${base}/lab/house.html?play=1&butler=0&fs=0&stage=${stage}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
const S = (code, ...a) => page.evaluate(([c, a]) => new Function('h', 'a', c)(window.__house, a), [code, a]);
const st = () => S('const s = h.player.state, k = h.human.catHide?.(); return { mode: s.mode, x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), g: +s.ground.toFixed(3), hide: k ? k.kind + ":" + k.name : "" };');
const until = (n, inp, cond) => S(`const P = h.player, f = new Function('s', a[2]); for (let i = 0; i < a[0]; i++) { P.sim(1, a[1]); if (f(P.state)) return i + 1; } return -1;`, n, inp, 'return ' + cond);
const reset = (x, z, yaw, g = 0) => S('h.player.reset(a[0], a[1], a[2], a[3]); h.player.sim(2);', x, z, yaw, g);
const deg = (d) => ({ mx: Math.sin(d * Math.PI / 180), mz: Math.cos(d * Math.PI / 180) });
const jump = (hold = 32, air = 30) => S('const [hold, air] = a, P = h.player, y = P.state.yaw, d = { mx: Math.sin(y), mz: Math.cos(y) }; P.sim(1, { jump: true, jumpHeld: hold > 1, ...d }); for (let i = 1; i < 110; i++) P.sim(1, { jumpHeld: i < hold, ...(i < air ? d : {}) });', hold, air);
let ok = 0, n = 0, pic = 0;
const rows = [];
const check = async (name, pass, shot = true) => {
  const s = await st(); n++; if (pass(s)) ok++;
  console.log(`${pass(s) ? '통과' : '실패'} · ${name} → ${JSON.stringify(s)}`);
  rows.push(name);
  if (shot) { await page.waitForTimeout(250); await page.screenshot({ path: `shots/dad/hide-${stage}-${++pic}.png` }); }
};
await S('h.manual = true');

// 높은 곳
await reset(1.2, 2.12, 90, 0.83); await jump(); await check('소파 등받이 → 캣타워 꼭대기(1.40)', (s) => Math.abs(s.g - 1.4) < 0.01);
await reset(2.05, 2.12, 90, 1.40); await jump(); await check('캣타워 → 책장 꼭대기(1.85)', (s) => Math.abs(s.g - 1.85) < 0.01);
await reset(6.2, 1.0, 90); await until(400, deg(90), "s.mode !== 'climb' && s.ground > 1.5"); await S('h.player.sim(40)');
await check('냉장고 옆면 벽 타기 → 냉장고 위(1.85)', (s) => Math.abs(s.g - 1.85) < 0.01);
if (stage < 2) { await reset(-2.3, 2.2, -90); await until(400, { mx: -1 }, "s.mode !== 'climb' && s.ground > 1.2"); await S('h.player.sim(40)'); }
else { await reset(-1.8, 2.2, -90); await jump(30, 40); await S('h.player.sim(30)'); }
await check(stage < 2 ? '창가 벽 타기 → 창가 선반(1.29)' : '어른: 바닥에서 점프 → 창가 선반(1.29)', (s) => Math.abs(s.g - 1.285) < 0.01);
// 좁은 틈
await reset(1.62, 1.2, 0); await until(200, deg(0), 's.z > 1.95'); await S('h.player.sim(20)');
await check('소파·캣타워 사이 틈으로 들어감 = 숨음(narrow)', (s) => s.hide.startsWith('narrow') && s.z > 1.9);
await reset(-1.1, 1.55, 0); await S('h.player.sim(10)'); await until(300, deg(-90), 's.x < -1.0'); await until(200, deg(0), 's.z > 2.2'); await S('h.player.sim(20)');
await check(stage < 2 ? '소파 끝 구석(협탁 뒤)으로 들어감 = 숨음(narrow)' : '어른: 소파 끝 구석은 몸이 커서 안 들어감(안 숨음)', (s) => stage < 2 ? s.hide.startsWith('narrow') : !s.hide);
await reset(6.2, 1.54, 90); await S('h.player.sim(70, a[0])', deg(90)); await check('냉장고 옆 틈 = 숨음(narrow)', (s) => s.hide.startsWith('narrow'));
// 막힌 곳
await reset(1.70, -1.55, 180); await jump(stage ? 18 : 32, 30); // 청소년은 반쯤 꾹(끝까지면 벽에 붙음) await S('h.player.sim(30)');
await check(stage < 2 ? '택배 상자에 뛰어 들어감 = 숨음(box)' : '어른: 택배 상자엔 몸이 안 들어감(안 숨음)', (s) => stage < 2 ? s.hide === 'box:box' && s.g < 0.02 : !s.hide.startsWith('box'));
await reset(1.70, -2.19, 0, 0.008); await jump(); await S('h.player.sim(30)');
await check('택배 상자에서 뛰어 나옴', (s) => !s.hide && s.g < 0.02 && s.z > -2.0, false);
await reset(4.42, 1.62, 0); await jump(stage ? 14 : 32, 30); await check(stage < 2 ? '빨래 바구니 들어감 = 숨음(box)' : '어른: 빨래 바구니엔 몸이 안 들어감(안 숨음)', (s) => stage < 2 ? s.hide.startsWith('box') : !s.hide.startsWith('box'));
// 뒤
await reset(-2.3, 1.6, -90); await until(40, { mx: -1 }, 's.x < -2.5 || s.mode === "climb"'); await S('h.player.sim(30)');
await check('커튼 뒤 = 숨음(behind) 또는 커튼에 붙음', (s) => s.hide.startsWith('behind') || s.mode === 'climb', false);
await reset(4.15, -0.75, 90); await S('h.player.sim(5)'); await check('식탁 밑 = 숨음(under)', (s) => s.hide.startsWith('under'), false);
await reset(0.3, 0.5, 90); await S('h.player.sim(5)'); await check('트인 바닥 = 안 숨음', (s) => !s.hide, false);
console.log(`\n${ok}/${n} 통과 (단계 ${stage})`, errs.length ? '\n오류: ' + errs.join('\n') : '');
await browser.close();
