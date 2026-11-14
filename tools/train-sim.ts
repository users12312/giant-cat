// 기차 고리 선로 시험(서버·화면 없음, 가짜 시계): 선로 벽·건널목 닫힘을 서버 검사(trainMoveOk)·폰 밀어내기(trainPush)·AI(BotCrowd)로 확인한다.
// 사용: server/node_modules/.bin/esbuild tools/train-sim.ts --bundle --platform=node --format=esm --outfile=<임시>/train-sim.mjs && node <임시>/train-sim.mjs [분]
// 확인: ① 닫힌 건널목은 선분 이동으로 못 뚫음 ② 선로 벽은 어디서도 못 넘음 ③ 닫힐 때 건널목 위 사람은 빠져나옴(넘어가지는 않음)
//       ④ 정상 폰(시계 오차·지연 있음)은 거절당하지 않음 ⑤ AI 는 닫힌 건널목 앞에서 기다렸다가 건넘(선로를 뚫지 않음)
import { RULES } from '../shared/rules';
import { CROSSINGS, LOOP, VISIBLE, RUN_SEC, pathAt, trackNear, trainMoveOk, trainPush, periodT } from '../shared/train';

if (!RULES.train.on) { console.log('기차 꺼짐(rules.train.on = false) — 시험할 것 없음'); process.exit(0); } // 한 맵 대결에서는 기차를 끈다

const R = RULES.train, P = R.periodSec * 1000;
const rand = (() => { let a = 12345; return () => { a = (a * 1103515245 + 12345) >>> 0; return a / 4294967296; }; })();
let fails = 0;
const check = (name: string, ok: boolean, info = '') => { console.log(`${ok ? '통과' : '실패'} ${name}${info ? ' · ' + info : ''}`); if (!ok) fails++; };
const at = (s: number, d: number) => { const p = pathAt(s); return { x: p.x + p.hz * d, z: p.z - p.hx * d }; }; // 선로 s 자리에서 안쪽으로 d
const T0 = Date.UTC(2026, 10, 13, 3, 0, 0) - (Date.UTC(2026, 10, 13, 3, 0, 0) % P); // 주기 시작 시각
const ms = (t: number) => T0 + t * 1000;
const serverShut = (c: (typeof CROSSINGS)[number], t: number) => t >= c.wallFrom + R.serverSlackSec && t <= c.wallTo - R.serverSlackSec;

console.log(`고리 ${LOOP.toFixed(1)}m(보이는 곳 ${VISIBLE.toFixed(1)}m) · 한 바퀴 ${RUN_SEC.toFixed(1)}초 / 주기 ${R.periodSec}초`);
CROSSINGS.forEach((c, i) => console.log(`건널목 ${i ? '광산' : '남쪽'}: 경보 ${c.from.toFixed(2)}~${c.to.toFixed(2)}초(${(c.to - c.from).toFixed(2)}초) · 벽 ${c.wallFrom.toFixed(2)}~${c.wallTo.toFixed(2)}초 · 서버 거절 ${(c.wallFrom + R.serverSlackSec).toFixed(2)}~${(c.wallTo - R.serverSlackSec).toFixed(2)}초`));

// ① 닫힌 건널목: 0.05초마다, 건널목 폭 안 여러 자리에서 안쪽(+4) ↔ 바깥쪽(-4) 선분 이동
{
  let wrong = 0, n = 0, shutRej = 0;
  for (const c of CROSSINGS) for (let t = 0; t < R.periodSec; t += 0.05) for (const u of [-0.45, 0, 0.45]) {
    const s = c.s + u * c.w, a = at(s, 4), b = at(s, -4), shut = serverShut(c, t);
    for (const [p, q] of [[a, b], [b, a]]) {
      const ok = trainMoveOk(p.x, p.z, q.x, q.z, ms(t)); n++;
      if (ok === shut) wrong++;
      if (shut && !ok) shutRej++;
    }
  }
  check('① 닫힌 건널목은 선분 이동으로 못 지나감 · 열리면 지나감', wrong === 0, `${n}번 중 틀림 ${wrong}, 닫힌 때 거절 ${shutRej}`);
  // 빨리 달려 한 번에 멀리(5초 치) 건너뛰기: 마을 안 깊숙이 → 굴 속
  const c = CROSSINGS[1];
  let jump = 0;
  for (let t = c.wallFrom + R.serverSlackSec; t <= c.wallTo - R.serverSlackSec; t += 0.1) if (trainMoveOk(-5, 17.6, -60, 17.6, ms(t))) jump++;
  check('① 닫힌 광산 건널목을 멀리 뛰어 넘기', jump === 0, `통과 ${jump}`);
}

// ② 선로 벽: 건널목 밖 아무 자리(보이는 선로 전체, 0.5m 간격)에서 안 ↔ 바깥 선분 이동 → 늘 거절. 산 밑단(닫는 선)도
{
  let pass = 0, n = 0;
  for (let s = 1; s < VISIBLE - 1; s += 0.5) {
    if (CROSSINGS.some((c) => Math.abs(s - c.s) < c.w / 2 + 0.5)) continue;
    const a = at(s, 3 + rand() * 6), b = at(s, -3 - rand() * 2), t = rand() * R.periodSec;
    for (const [p, q] of [[a, b], [b, a]]) { n++; if (trainMoveOk(p.x, p.z, q.x, q.z, ms(t))) pass++; }
  }
  for (let z = 53.5; z < 62; z += 0.5) { n++; if (trainMoveOk(-29, z, -36, z, ms(rand() * 120))) pass++; } // 남서쪽 마을 구석 → 산 속
  check('② 선로 벽은 건널목 밖 어디서도 못 넘음', pass === 0, `${n}번 중 통과 ${pass}`);
  // 선로와 나란히 걷기·안쪽 이동은 막지 않음
  let block = 0;
  for (let i = 0; i < 2000; i++) { const x = -20 + rand() * 42, z = -55 + rand() * 110, x2 = x + (rand() - 0.5) * 6, z2 = z + (rand() - 0.5) * 6; if (!trainMoveOk(x, z, Math.max(-22, Math.min(23, x2)), Math.max(-58, Math.min(56, z2)), ms(rand() * 120))) block++; }
  check('② 고리 안쪽 이동은 막지 않음', block === 0, `2000번 중 막힘 ${block}`);
}

// ③ 끼인 사람: 닫힌 때 건널목 위(선로 가운데 ±1.5m)에 있으면 폰은 가까운 쪽으로 밀고, 서버는 빠져나가는 이동을 허락하고 넘어가는 이동만 거절
{
  let bad = 0, n = 0;
  for (const c of CROSSINGS) for (let t = c.wallFrom + 0.01; t < c.wallTo; t += 0.25) for (const d0 of [-1.5, -0.6, -0.05, 0.05, 0.6, 1.5]) {
    const s = c.s + (rand() - 0.5) * (c.w - 0.5), p = at(s, d0), q = { ...p };
    trainPush(ms(t), q); n++;
    const d1 = trackNear(q.x, q.z)!.d;
    if (Math.sign(d1) !== Math.sign(d0) || Math.abs(d1) < R.barrierDz) bad++; // 같은 쪽 차단기 밖으로 나와야
    if (!trainMoveOk(p.x, p.z, q.x, q.z, ms(t))) bad++; // 빠져나가는 이동은 서버도 허락
    const o = at(s, -Math.sign(d0) * 3.5); // 반대쪽으로 넘어가기
    if (serverShut(c, t) && trainMoveOk(p.x, p.z, o.x, o.z, ms(t))) bad++;
  }
  check('③ 건널목 위에 끼인 사람은 가까운 쪽으로 빠져나오고, 넘어가지는 못함', bad === 0, `${n}번 중 틀림 ${bad}`);
}

// ④ 정상 폰: 마을 → 광산 → 마을을 오가며 매 프레임 trainPush, 초당 5번 서버에 보냄(폰 시계 오차 ±0.15초, 도착 지연 0.05~0.3초) → 서버 거절 0 이어야
{
  let sent = 0, rejected = 0, crossings = 0, crossWhileWall = 0;
  const c = CROSSINGS[1];
  for (let trip = 0; trip < 400; trip++) {
    const skew = (rand() - 0.5) * 0.3, run = rand() < 0.5;
    let t = rand() * R.periodSec, x = -12, z = 17.6 + (rand() - 0.5) * 5;
    const goal = trip % 2 ? { x: -12, z: 17.6 } : { x: -31.5, z: 17.6 + (rand() - 0.5) * 4 };
    let lastX = x, lastZ = z, sendAt = 0, side = x > R.west;
    for (let f = 0; f < 60 * 6; f++) {
      const dt = 1 / 60, v = RULES.town.moveSpeed * (run ? RULES.town.runMul : 1), dx = goal.x - x, dz = goal.z - z, l = Math.hypot(dx, dz);
      if (l > 0.05) { const k = Math.min(l, v * dt) / l; x += dx * k; z += dz * k; }
      const p = { x, z }; trainPush(ms(t + skew), p); x = p.x; z = p.z;
      const sNow = x > R.west;
      if (sNow !== side && Math.abs(z - c.z) < c.w / 2) { crossings++; const tt = periodT(ms(t + skew)); if (tt > c.wallFrom && tt < c.wallTo) crossWhileWall++; side = sNow; }
      t += dt; sendAt += dt;
      if (sendAt >= 1 / RULES.net.moveHz) {
        sendAt = 0; sent++;
        if (!trainMoveOk(lastX, lastZ, x, z, ms(t + 0.05 + rand() * 0.25))) rejected++; else { lastX = x; lastZ = z; }
      }
    }
  }
  check('④ 정상 폰은 서버에 거절당하지 않음(시계 오차·지연 포함)', rejected === 0, `보냄 ${sent}, 거절 ${rejected}, 광산 건널목 건넘 ${crossings}, 벽일 때 건넘 ${crossWhileWall}`);
  check('④ 폰은 닫힌 건널목을 못 건넘', crossWhileWall === 0);
}

// ⑤ AI: 실제 BotCrowd 를 가짜 방에 붙여 돌리고, 0.2초 간격 자리로 선로를 뚫는지·기다리는지·건너는지 센다
{
  const { runBots } = await import('./train-sim-bots');
  const r = await runBots(Number(process.argv[2] ?? 8));
  check('⑤ AI 는 선로를 뚫지 않음(사람과 같은 서버 검사로 봄)', r.violations === 0, `뚫음 ${r.violations}`);
  check('⑤ AI 는 닫힌 광산 건널목 앞에서 기다림', r.waits > 0, `기다린 AI·주기 ${r.waits}`);
  check('⑤ AI 는 광산 건널목을 건너 다님', r.crossings > 10, `건넘 ${r.crossings} · 광석 알림 ${r.ore} · 츄르 ${r.churu}`);
}

console.log(fails ? `실패 ${fails}개` : '모두 통과');
process.exit(fails ? 1 : 0);
