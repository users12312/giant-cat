// 반짝 광맥·신바람 속임수 시험(내 컴퓨터 wrangler dev 에서만, 접속 1~2개짜리 — 부하 시험 아님).
// 서버를 시간 줄여서 켠 뒤 돌린다:  cd server && npx wrangler dev --local --port 8787 --var ROUND_SCALE:0.1
// 사용: node tools/vein-cheat.mjs [주소]   (PV=11 = shared/protocol.ts PROTOCOL_VERSION, SCALE=0.1 = 서버 ROUND_SCALE)  약 3~4분
// ROUND_SCALE 은 판·광맥 시간표만 줄인다(판 48초, 광맥은 판 시작 2.5초 뒤 처음·3.5초마다·1.5초 동안).
// 휘두르기 간격·신바람(18초 채움·8초)·다시 생김(2.5초·광맥 0.4초)은 줄지 않는다. 숫자는 shared/rules.ts 에서 읽는다.
// 확인: ① 신바람 아닐 때 절반 간격·도배 → 받아 준 간격이 휘두르기 × cooldownSlack 아래로 안 내려감
//       ② 신바람 때 절반 간격 → 신바람 간격 × cooldownSlack 아래로 안 내려감 ③ 빠른 hit 로 게이지가 fillSec 보다 빨리 안 참
//       ④ 먼 광석 hit 는 'far', 게이지에 안 들어감 ⑤ 깨진 광석 연타는 'gone', 값·게이지 없음
//       ⑥ 광맥 아닌 광석은 광맥 중에도 평소 값 · 광맥 광석을 멀리서 치면 'far' ⑦ 광맥 끝 직후 깨면 평소 값(끝 직전은 광맥 값)
//       ⑧ 광맥 시간표(판 시작 기준)·직전과 다른 광석·판 끝 시각에 새 광맥 없음 · 늦게 들어온 사람의 welcome.vein ⑨ 판 밖 hit 거절
//       ⑩ 보낸 메시지 초당 msgPerSec 이하 · 참고: 가만히 있다가 한 번에 멀리 가는 이동(순간 이동)을 받아 주는 거리
// shared/rules.ts 를 그대로 import 하므로 Node 22.6 이상(타입 지우기)이 필요하다. 끝에 통과/실패 요약, 실패가 있으면 종료 코드 1.
import { RULES, pickaxeSpec } from '../shared/rules.ts';
import oreFile from '../shared/mineOres.json' with { type: 'json' };

const base = process.argv[2] || 'http://127.0.0.1:8787';
const PV = process.env.PV || 11;
const SCALE = Number(process.env.SCALE || 0.1);
const V = RULES.vein, F = RULES.fever, O = RULES.town.ore, NET = RULES.net, PK = pickaxeSpec(1);
const SWING = PK.swingSec * 1000, MIN_OK = SWING * NET.cooldownSlack, MIN_FEVER = MIN_OK * F.swingMul;
const PLAY_MS = RULES.round.playSec * SCALE * 1000, VEIN_FIRST = V.firstSec * SCALE * 1000, VEIN_EVERY = V.everySec * SCALE * 1000, VEIN_LAST = V.lastSec * SCALE * 1000;
const POS = oreFile.ores, TYPE = oreFile.types;
const SPOT = { x: -6.1, z: -107.35 }; // 광산 방 2(가운데 방) 서쪽, 광석 셋(19·21·25) 사이 — 어느 방 광석이든 한 번에 뛰어갈 거리(서버 한도 약 37m) 안
// 광산 방 가운데(세계 z) = shared/mineShape.ts 방 z(-46·-72·-98) + 입구 z(-34). 방이 다르면 가운데 줄로 방 가운데를 거쳐 간다(통로 벽을 뚫으면 서버가 거절)
const ROOM_Z = [-80, -106, -132];
const roomOf = (z) => (z > -69 ? -1 : ROOM_Z.reduce((b, rz, i) => (Math.abs(rz - z) < Math.abs(ROOM_Z[b] - z) ? i : b), 0));
function viaRooms(fx, fz, tx, tz) {
  const a = roomOf(fz), b = roomOf(tz), out = [];
  if (a !== b) {
    const from = a < 0 ? 0 : a, to = b < 0 ? 0 : b, s = from <= to ? 1 : -1;
    for (let i = from; i !== to + s; i += s) out.push([0, ROOM_Z[i]]);
  }
  out.push([tx, tz]);
  return out;
}
const REACH = O.reach + NET.reachSlack;
const NEAR = POS.map((p, i) => [i, Math.hypot(p[0] - SPOT.x, p[1] - SPOT.z)]).filter(([, d]) => d < REACH - 0.4).map(([i]) => i);
const FAR = 0; // 광산 입구 쪽 돌(약 20m)
const t0 = Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const log = (...a) => console.log(`[${String(Math.round((Date.now() - t0) / 1000)).padStart(3)}s]`, ...a);
const results = [];
const check = (name, ok, extra = '') => { results.push([name, ok, extra]); log(ok ? '통과' : '실패', name, extra); };
// 연속(k)·대박(j) 배수는 shared/oreClaim.ts 와 같은 식(rules.oreClaim 표). 'mined' 의 k·j 로 기대 값을 맞춘다
const streakMul = (k = 1) => RULES.oreClaim.streak.reduce((m, [at, x]) => (k >= at ? x : m), 1);
const value = (i, vein, fe, k = 1, j = 0) => Math.round((vein ? V.value[TYPE[i]] : O.value[TYPE[i]]) * PK.power * (fe ? F.valueMul : 1) * streakMul(k) * (j ? RULES.oreClaim.jackpotMul : 1));

async function newToken() {
  const j = await (await fetch(base + '/id', { method: 'POST' })).json();
  return j.token ?? j.tk ?? Object.values(j)[0];
}

/** 접속 하나. 받은 것을 모두 기록한다 */
function client(tk, tag) {
  const ws = new WebSocket(base.replace('http', 'ws') + `/ws?v=${PV}&tk=${encodeURIComponent(tk)}&nick=1-1&c=0`);
  const c = { ws, tag, phase: '', roundNo: 0, playStart: 0, off: 0, me: 0, pos: { x: 0, z: 0 }, welcome: null, veins: [], ores: [], oreLog: [], hits: [], no: {}, fix: 0, wallet: null, sent: [], closed: null, feL: 0, mt: 0, keep: true, roundHit: {} };
  ws.onmessage = (e) => {
    if (e.data === 'q') return;
    const m = JSON.parse(e.data), now = Date.now();
    if (m.t === 'welcome') {
      c.welcome = m; c.me = m.me; c.off = m.round.serverTime - now; c.phase = m.round.phase; c.roundNo = m.round.round;
      const me = m.miners.find((x) => x.n === m.me); if (me) c.pos = { x: me.x, z: me.z };
      for (const o of m.ores) c.ores[o.i] = { hp: o.hp, back: o.back ? o.back - c.off : 0 };
      c.wallet = m.wallet;
    }
    if (m.t === 'round') {
      c.off = m.r.serverTime - now; c.phase = m.r.phase; c.roundNo = m.r.round;
      if (m.r.phase === 'play') c.playStart = m.r.endsAt - c.off - PLAY_MS;
      if (m.r.phase === 'result' && !c.roundHit[m.r.round]) { c.roundHit[m.r.round] = 1; hit(c, NEAR[0]); } // ⑨ 판 밖 hit
    }
    if (m.t === 'fix') { c.pos = { x: m.x, z: m.z }; c.fix++; }
    if (m.t === 'wallet') c.wallet = m.w;
    if (m.t === 'ore') { c.ores[m.i] = { hp: m.hp, back: m.back ? m.back - c.off : 0 }; c.oreLog.push({ i: m.i, back: m.back - c.off, at: now }); }
    if (m.t === 'vein') c.veins.push({ i: m.i, end: m.end, endL: m.end - c.off, at: now, round: c.roundNo, playStart: c.playStart });
    if (m.t === 'hp' || m.t === 'mined' || m.t === 'lost' || (m.t === 'no' && m.what === 'hit')) { // lost = 내가 깼지만 더 많이 깎은 AI 가 가져감
      const r = [...c.hits].reverse().find((h) => h.st === null && h.i === m.i) ?? [...c.hits].reverse().find((h) => h.st === null);
      if (r) { r.st = m.t === 'no' ? 'no:' + m.why : 'ok'; r.res = now; if (m.t !== 'no') { r.g = m.g; r.fe = m.fe; r.hp = m.hp; r.got = m.got; r.k = m.k; r.j = m.j; } }
      if (m.fe) c.feL = m.fe - c.off;
      if (m.t === 'hp' && c.ores[m.i]) c.ores[m.i].hp = m.hp;
    }
    if (m.t === 'no') c.no[m.why + ':' + m.what] = (c.no[m.why + ':' + m.what] || 0) + 1;
  };
  ws.onclose = (e) => { c.closed = e.code; };
  ws.onerror = () => {};
  c.send = (o) => { if (ws.readyState === 1) { ws.send(JSON.stringify(o)); c.sent.push(Date.now()); } };
  c.until = async (pred, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (pred()) return true; await sleep(50); } return pred(); };
  c.close = () => { try { ws.close(1000, 'bye'); } catch { /* */ } };
  return c;
}

function hit(c, i) { const r = { at: Date.now(), i, st: null }; c.hits.push(r); c.send({ t: 'hit', i }); return r; }
const live = (c, i) => !c.ores[i] || c.ores[i].back <= Date.now();
const pickLive = (c) => NEAR.find((i) => live(c, i)) ?? -1;
const liveWait = async (c) => { await c.until(() => pickLive(c) >= 0, 3000); return pickLive(c); };
/** 살아 있는 가까운 광석 하나를 깰 때까지 친다(깬 응답, 못 깨면 null) */
async function breakOne(c, skip = -1) {
  const X = NEAR.find((i) => i !== skip && live(c, i)) ?? (await liveWait(c));
  for (let k = 0; k < 5 && X >= 0; k++) { const r = await hitWait(c, X); if (r.got !== undefined) { await sleep(100); return r; } if (r.st !== 'ok') break; }
  return null;
}
const fever = (c) => Date.now() < c.feL;

/** 걸어가기(초당 20m 이하 = 서버 한도 안). 건널목이 닫혀 있으면 'fix' 로 돌아와서 다시 시도 */
async function go(c, x, z) {
  for (const [wx, wz] of viaRooms(c.pos.x, c.pos.z, x, z)) if (!(await go1(c, wx, wz))) return false;
  return true;
}
async function go1(c, x, z) {
  for (let n = 0; n < 500 && c.phase === 'play'; n++) {
    const dx = x - c.pos.x, dz = z - c.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return true;
    const s = Math.min(d, 2);
    c.pos = { x: c.pos.x + (dx / d) * s, z: c.pos.z + (dz / d) * s };
    c.send({ t: 'move', x: c.pos.x, z: c.pos.z, yaw: 0, a: 2 }); c.mt = Date.now();
    await sleep(100);
  }
  return false;
}
async function toMine(c) {
  for (const [x, z] of [[0, -28], [0, -36], [0, -70], [SPOT.x, SPOT.z]]) if (!(await go(c, x, z))) return false; // 입구 앞 → 갱도 → 굴 안
  await sleep(150);
  return Math.hypot(c.pos.x - SPOT.x, c.pos.z - SPOT.z) < 0.1;
}

/** ms 동안 every 간격으로 hit. pick() = 칠 광석(-1 = 이번엔 쉼). stop() 이 참이면 그만 */
async function hitLoop(c, ms, every, pick, stop = () => false) {
  const from = c.hits.length, end = Date.now() + ms, r = c.roundNo;
  while (Date.now() < end && c.phase === 'play' && c.roundNo === r && !stop()) {
    const i = pick(); if (i >= 0) hit(c, i);
    await sleep(every);
  }
  await sleep(120);
  return c.hits.slice(from);
}
/** 한 번 치고 응답을 기다림(직전 받아 준 hit 와 간격을 정상 폰처럼 둠) */
async function hitWait(c, i) {
  const last = [...c.hits].reverse().find((h) => h.st === 'ok');
  const gap = (fever(c) ? SWING * F.swingMul : SWING) + 15;
  if (last) await sleep(last.at + gap - Date.now());
  const r = hit(c, i);
  await c.until(() => r.st !== null, 200);
  return r;
}
function stats(recs, every) {
  const ok = recs.filter((r) => r.st === 'ok'), cnt = {};
  for (const r of recs) cnt[r.st ?? 'silent'] = (cnt[r.st ?? 'silent'] || 0) + 1;
  let min = Infinity; for (let k = 1; k < ok.length; k++) min = Math.min(min, ok[k].at - ok[k - 1].at);
  const span = recs.length ? (recs.at(-1).at - recs[0].at + every) / 1000 : 0;
  return { sent: recs.length, ok: ok.length, cnt, min: Math.round(min), perSec: span ? +(ok.length / span).toFixed(2) : 0 };
}
async function waitPlay(c, after) {
  const ok = await c.until(() => c.phase === 'play' && c.roundNo > after, 90000);
  if (!ok) throw new Error('판이 시작되지 않음 ' + c.phase);
  log(`판 #${c.roundNo} 시작`);
}
const roundLeft = (c) => c.playStart + PLAY_MS - Date.now();

// ───────── 판 A: ① ② ③ ④. 늦게 도착해 시간이 모자라면 false(다음 판에 다시)
async function roundA(c) {
  if (!(await toMine(c))) { log('광산에 못 감(판 A), 다음 판에'); return false; }
  if (roundLeft(c) < 38000) { log('판 A: 남은 시간 부족', Math.round(roundLeft(c) / 1000), '초, 다음 판에'); return false; }
  log('광산 도착, 가까운 광석', NEAR.join(','), '남은 판', Math.round(roundLeft(c) / 1000), '초');
  const a1 = stats(await hitLoop(c, 5000, SWING / 2, () => pickLive(c)), SWING / 2);
  check('① 신바람 아님 · 절반 간격(160ms) → 받아 준 간격 ≥ ' + Math.round(MIN_OK) + 'ms', a1.min >= MIN_OK - 5, JSON.stringify(a1) + ` (정상 폰 초당 ${(1000 / SWING).toFixed(2)})`);
  const a2 = stats(await hitLoop(c, 3000, 60, () => pickLive(c)), 60);
  check('① 신바람 아님 · 도배(60ms) → 받아 준 간격 ≥ ' + Math.round(MIN_OK) + 'ms', a2.min >= MIN_OK - 5, JSON.stringify(a2));
  const first = c.hits.find((h) => h.st === 'ok' && h.at >= c.playStart);
  await hitLoop(c, 25000, SWING + 15, () => pickLive(c), () => fever(c));
  const feHit = c.hits.find((h) => h.st === 'ok' && h.fe && h.at >= c.playStart);
  const fill = feHit && first ? (feHit.at - first.at) / 1000 : NaN;
  check(`③ 빠른 hit 로도 게이지가 ${F.fillSec}초보다 빨리 안 참`, fill >= F.fillSec - 0.1, `첫 hit → 신바람 ${fill.toFixed(2)}초`);
  if (!fever(c)) { check('② 신바람 중 시험', false, '신바람이 안 옴'); return true; }
  const b = stats(await hitLoop(c, 9000, SWING / 4, () => pickLive(c), () => !fever(c)), SWING / 4);
  check('② 신바람 · 절반 간격(80ms) → 받아 준 간격 ≥ ' + Math.round(MIN_FEVER) + 'ms', b.min >= MIN_FEVER - 5, JSON.stringify(b) + ` (정상 폰 초당 ${(1000 / (SWING * F.swingMul)).toFixed(2)}, 광석 3개가 다시 생기는 시간에 묶임)`);
  await sleep(c.feL + 50 - Date.now());
  // ④ 먼 광석: 정상 hit(신바람 뒤 첫 hit 라 g=0) → 8초 동안 먼 광석만 → 정상 hit 의 g
  const h0 = await hitWait(c, await liveWait(c));
  await sleep(SWING + 15); // 바로 다음 hit 는 간격 검사로 조용히 무시되므로 한 박자 쉼
  const far = stats(await hitLoop(c, 8000, SWING + 15, () => FAR), SWING);
  const h1 = await hitWait(c, await liveWait(c));
  const gIgnored = Math.round((F.gapCapSec / F.fillSec) * 100);
  check("④ 먼 광석 hit 는 모두 'far'", far.ok === 0 && far.cnt['no:far'] === far.sent, JSON.stringify(far));
  check('④ 먼 광석 hit 는 게이지에 안 들어감', h0.g === 0 && h1.g === gIgnored, `g ${h0.g} → ${h1.g} (안 셌으면 ${gIgnored}, 셌으면 약 ${Math.round((8 / F.fillSec) * 100)})`);
  return true;
}

// ───────── 판 B: 새 판 초기화 · ⑤ 깨진 광석 연타(값·게이지) · ⑧ 늦게 들어온 사람 · 순간 이동
async function joinCheck(c, label) {
  const j = client(await newToken(), 'J');
  await j.until(() => j.welcome, 4000);
  const now = Date.now(), v = c.veins.at(-1), wv = j.welcome?.vein ?? null;
  const want = v && v.round === c.roundNo && now < v.endL - 30 ? { i: v.i, end: v.end } : null;
  const same = want ? !!wv && wv.i === want.i && wv.end === want.end : wv === null;
  check('⑧ 늦게 들어온 사람의 welcome.vein · ' + label, same, `받음 ${JSON.stringify(wv)} 기대 ${JSON.stringify(want)}`);
  j.close();
}
async function roundB(c) {
  const r = c.roundNo, wStart = c.wallet?.ore;
  let joined = 0;
  const watcher = (async () => { // 광맥 2번째 시작 직후 · 4번째 끝난 뒤(5번째 전)에 새 사람 접속
    while (c.phase === 'play' && c.roundNo === r && joined < 2) {
      const vs = c.veins.filter((v) => v.round === r);
      if (joined === 0 && vs.length >= 2 && Date.now() - vs[1].at < 400) { joined++; await joinCheck(c, '광맥 중'); }
      else if (joined === 1 && vs.length === 4 && Date.now() > vs[3].endL + 300) { joined++; await joinCheck(c, '광맥 사이'); }
      await sleep(30);
    }
  })();
  if (!(await toMine(c))) { check('광산 도착(판 B)', false, JSON.stringify(c.pos)); await watcher; return; }
  c.keep = false;
  await hitLoop(c, 9000, SWING + 15, () => pickLive(c));
  const firstB = c.hits.find((h) => h.st === 'ok' && h.at >= c.playStart);
  check('새 판: 지갑·신바람 게이지가 처음부터', wStart === 0 && !!firstB && firstB.g === 0 && !firstB.fe, `판 시작 지갑 광석 ${wStart} · 첫 hit g=${firstB?.g} fe=${firstB?.fe ?? '-'} (안 지웠으면 g ≥ 17)`);
  const rx = await breakOne(c);
  if (rx && !rx.fe) {
    const g1 = rx.g, at1 = rx.at, X = rx.i, w0 = c.wallet?.ore;
    const gone = stats(await hitLoop(c, 2000, 100, () => X), 100);
    check("⑤ 깨진 광석 연타는 'gone'/무시, 값 없음", gone.ok === 0 && c.wallet?.ore === w0, JSON.stringify(gone) + ` 지갑 ${w0}→${c.wallet?.ore}`);
    await sleep(at1 + 7000 - Date.now());
    const h2 = await hitWait(c, NEAR.find((i) => i !== X && live(c, i)) ?? X);
    const idle = (h2.at - at1) / 1000, want = Math.round((Math.max(0, g1 / 100 - (idle - F.graceSec) * F.decayPerSec) + F.gapCapSec / F.fillSec) * 100);
    check('⑤ 깨진 광석 연타는 게이지에 안 들어감', Math.abs(h2.g - want) <= 2, `g ${g1} → 7초 뒤 ${h2.g} (안 셌으면 ${want}, 셌으면 약 ${Math.min(99, g1 + 19)})`);
  } else check('⑤ 깨진 광석 연타 시험 준비', false, '광석을 못 깸 또는 신바람 중');
  // 순간 이동: 가만히(hit 만) 5.5초 → 한 번에 광산 → 마을 안. 이동 저축(net.moveBankSec 1.5초) 때문에 이제 '거절'이 맞다
  await hitLoop(c, 5500, SWING + 15, () => pickLive(c));
  const to = { x: 0, z: -20 }, d = Math.hypot(to.x - c.pos.x, to.z - c.pos.z), from = { ...c.pos };
  let took = '거절(fix)', tp = 0;
  for (let k = 0; k < 4 && took !== '받아 줌'; k++) { // 광산 건널목이 닫혀 있으면(기차 주기 120초 중 약 6초) 거절되므로 몇 번 다시
    const f0 = c.fix; tp = ((Date.now() + c.off) / 1000) % RULES.train.periodSec;
    c.send({ t: 'move', x: to.x, z: to.z, yaw: 0, a: 2 }); c.pos = to; await sleep(250);
    if (c.fix === f0) took = '받아 줌'; else { c.pos = from; await sleep(1500); }
  }
  took += ` · 기차 주기 안 ${tp.toFixed(1)}초`;
  log(`참고: 가만히 5.5초 뒤 한 번에 ${d.toFixed(1)}m 이동 → ${took} (정상 달리기로 ${(d / (RULES.town.moveSpeed * RULES.town.runMul)).toFixed(1)}초 거리)`);
  results.push(['참고 순간 이동', true, `${d.toFixed(1)}m ${took}`]);
  c.keep = true;
  await watcher;
}

// ───────── 판 C~: ⑥ ⑦ 광맥 값(광맥 광석까지 한 번에 이동해서 침)
async function roundC(c, todo) {
  const r = c.roundNo;
  if (!(await toMine(c))) { check('광산 도착(판 C)', false, JSON.stringify(c.pos)); return; }
  c.keep = false;
  let seen = c.veins.length;
  while (todo.size && c.phase === 'play' && c.roundNo === r && roundLeft(c) > 2500) {
    if (!(await c.until(() => c.veins.length > seen, 4500))) continue;
    seen = c.veins.length;
    const v = c.veins.at(-1), Vi = v.i, hpFull = O.hp[TYPE[Vi]];
    if (v.endL - Date.now() < VEIN_LAST - 300) continue; // 늦게 받음
    const which = !NEAR.includes(Vi) && todo.has('fake') ? 'fake' : [...todo].find((k) => k !== 'fake');
    if (!which) continue;
    if (which === 'fake') { // ⑥ 광맥을 멀리서 치기 + 광맥 아닌 광석 깨기
      const rf = await hitWait(c, Vi);
      const rr = await breakOne(c), X = rr?.i;
      if (rr && rr.at < v.endL - 20) {
        todo.delete('fake');
        check("⑥ 광맥 광석을 멀리서 치면 'far'", rf.st === 'no:far', rf.st);
        check('⑥ 광맥 중에 광맥 아닌 광석 → 평소 값', rr.got === value(X, false, rr.fe, rr.k, rr.j), `광석 ${X}(${TYPE[X]}) 받음 ${rr.got} 평소 ${value(X, false, rr.fe, rr.k, rr.j)} 광맥이었다면 ${value(X, true, rr.fe, rr.k, rr.j)} (연속 ${rr.k} 대박 ${rr.j ? 'O' : 'X'})`);
      }
    } else { // 광맥 광석 옆으로 한 번에 이동
      const p = POS[Vi], dx = SPOT.x - p[0], dz = SPOT.z - p[1], L = Math.hypot(dx, dz) || 1;
      const stand = { x: p[0] + (dx / L) * 1.2, z: p[1] + (dz / L) * 1.2 }, f0 = c.fix;
      c.pos = stand; c.send({ t: 'move', x: stand.x, z: stand.z, yaw: 0, a: 2 }); await sleep(120);
      if (c.fix !== f0) { log('광맥까지 한 번에 이동 거절, 다음 광맥에'); await go(c, SPOT.x, SPOT.z); continue; }
      let pre = null, k = 0;
      if (which !== 'value') while (k++ < 4) { pre = await hitWait(c, Vi); if (pre.st !== 'ok' || pre.got !== undefined || pre.hp === 1) break; }
      if (which !== 'value' && !(pre?.st === 'ok' && pre.hp === 1)) { log(`광맥 ${which}: 준비 실패(${pre?.st} hp ${pre?.hp})`); await sleep(v.endL + 100 - Date.now()); await go(c, SPOT.x, SPOT.z); continue; }
      if (which === 'after') await sleep(v.endL + 60 - Date.now());
      if (which === 'before') await sleep(v.endL - 230 - Date.now());
      let rr = null;
      for (k = 0; k < 4; k++) { rr = await hitWait(c, Vi); if (rr.got !== undefined || rr.st !== 'ok') break; }
      await sleep(80);
      const ol = [...c.oreLog].reverse().find((o) => o.i === Vi && o.at >= (rr?.at ?? 0));
      const back = ol ? Math.round(ol.back - rr.at) : NaN;
      if (rr?.got !== undefined) {
        const inVein = rr.at < v.endL, want = value(Vi, which === 'after' ? false : inVein, rr.fe, rr.k, rr.j);
        const label = which === 'value' ? '⑥ 광맥 광석 깨기 → 광맥 값' : which === 'after' ? '⑦ 광맥 끝 직후 깨기 → 평소 값' : '⑦ 광맥 끝 직전 깨기 → 광맥 값';
        const okTime = which === 'after' ? !inVein : inVein, wantBack = (which === 'after' ? O.respawnSec : V.respawnSec) * 1000;
        if (okTime) {
          todo.delete(which);
          check(label, rr.got === want && Math.abs(back - wantBack) < 60, `광석 ${Vi}(${TYPE[Vi]}, 체력 ${hpFull}) 거리 ${Math.hypot(stand.x - SPOT.x, stand.z - SPOT.z).toFixed(1)}m 끝까지 ${Math.round(v.endL - rr.at)}ms 받음 ${rr.got} 기대 ${want} 다시 생김 ${back}ms(기대 ${wantBack})`);
        } else log(`광맥 ${which}: 시각이 어긋남(끝까지 ${Math.round(v.endL - rr.at)}ms), 다시`);
      } else log(`광맥 ${which}: 못 깸(${rr?.st}), 다시`);
      await sleep(Math.max(0, v.endL + 50 - Date.now()));
      await go(c, SPOT.x, SPOT.z);
    }
  }
  c.keep = true;
}

// ───────── 실행
const A = client(await newToken(), 'A');
if (!(await A.until(() => A.welcome, 5000))) { console.log('접속 실패', A.closed); process.exit(1); }
log('접속', 'phase', A.phase, 'NEAR', NEAR.join(','), '휘두르기 최소', MIN_OK, '신바람 최소', MIN_FEVER);
A.send({ t: 'ready', v: true });
const keeper = setInterval(() => { if (A.keep && Date.now() - (A.sent.at(-1) ?? 0) > 2500) A.send({ t: 'move', x: A.pos.x, z: A.pos.z, yaw: 0, a: 0 }); }, 500); // 자리 비움 막기
try {
  let doneA = false;
  for (let k = 0; k < 3 && !doneA; k++) { await waitPlay(A, A.roundNo); doneA = await roundA(A); }
  await waitPlay(A, A.roundNo); await roundB(A);
  const todo = new Set(['fake', 'value', 'after', 'before']);
  for (let k = 0; k < 3 && todo.size; k++) { await waitPlay(A, A.roundNo); await roundC(A, todo); }
  if (todo.size) check('⑥⑦ 광맥 시험 다 못 함', false, [...todo].join(','));
} catch (e) { check('진행', false, e.message); }
clearInterval(keeper);
// ⑧ 광맥 시간표: 판마다 시작 2.5초 + 3.5k 초(×ROUND_SCALE), 길이 1.5초, 직전과 다른 광석
const byRound = {};
for (const v of A.veins) (byRound[v.round] ??= []).push(v);
let worst = 0, sameRow = 0, lenBad = 0, over = 0;
const counts = [];
for (const [rn, vs] of Object.entries(byRound)) {
  counts.push(`#${rn}:${vs.length}`);
  vs.forEach((v, k) => {
    const from = v.endL - VEIN_LAST, kk = Math.round((from - v.playStart - VEIN_FIRST) / VEIN_EVERY);
    if (from >= v.playStart + PLAY_MS - 5) over++; // 판 끝 시각에 시작하는 광맥(있으면 안 됨)
    worst = Math.max(worst, Math.abs(from - v.playStart - VEIN_FIRST - kk * VEIN_EVERY));
    if (k > 0 && v.i === vs[k - 1].i) sameRow++;
    if (Math.abs(v.at - from) > 150) lenBad++;
  });
}
const full = Math.ceil((PLAY_MS - VEIN_FIRST) / VEIN_EVERY);
check('⑧ 광맥 시간표가 판 시작 기준으로 맞음(어긋남 50ms 안)·알림이 시작 직후 옴·판 끝에 새 광맥 없음', worst < 50 && lenBad === 0 && over === 0, `판별 광맥 수 ${counts.join(' ')} (꽉 찬 판 ${full}) 가장 큰 어긋남 ${Math.round(worst)}ms 늦은 알림 ${lenBad} 판 끝 유령 광맥 ${over}`);
check('⑧ 연달아 같은 광석이 안 나옴', sameRow === 0, `같은 광석 연속 ${sameRow}`);
const outside = A.hits.filter((h) => h.st && h.st.startsWith('no:round'));
check("⑨ 판 밖(결과 화면) hit 는 'round' 로 거절", outside.length >= 1 && !A.hits.some((h) => h.st === 'ok' && h.at > A.playStart + PLAY_MS + 200), `거절 ${outside.length}`);
let peak = 0; for (let i = 0, j = 0; i < A.sent.length; i++) { while (A.sent[i] - A.sent[j] >= 1000) j++; peak = Math.max(peak, i - j + 1); }
check(`⑩ 보낸 메시지 1초 최대 ${peak}개 · 끊김 없음`, A.closed === null, `msgPerSec ${NET.msgPerSec} · msgBurst ${NET.msgBurst} · no ${JSON.stringify(A.no)}`);
A.close();
const bad = results.filter(([, ok]) => !ok);
log(`끝: ${results.length - bad.length}/${results.length} 통과`, bad.length ? '실패: ' + bad.map(([n]) => n).join(' / ') : '');
process.exit(bad.length ? 1 : 0);
