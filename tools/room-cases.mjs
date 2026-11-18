// 방 서버 경우별 확인(내 컴퓨터 wrangler dev 에서만, 접속 1~3개짜리 — 부하 시험 아님).
// 서버를 시간 줄여서 켠 뒤 돌린다:  cd server && npx wrangler dev --local --port 8787 --var ROUND_SCALE:0.1
// 사용: npm run test:room -- [주소]  (= node tools/run-ts.mjs tools/room-cases.mjs; plain node 는 shared 의 확장자 없는 import 때문에 못 돎)      (전체 약 8분. 끝에 통과/실패 요약. ONLY=fish 면 ⑨ 낚시만 약 1분, ONLY=sec 면 ⑩ 보안만 약 2분)
// 확인하는 것: ⑨ 낚시(나루 끝만 · 낚시 중 또 던지기 거절 · 물기 전 당기면 early · 시간 안이면 6·15·40 그대로 · 늦으면 late · 1.5m 움직이면 취소 · 자유 시간에도 됨) ⑧ 광석 다툼(더 많이 깎은 팀 · 같으면 마지막에 친 팀 · 팀 안에서 가장 많이 깎은 사람 · 연속 3번째 ×1.1 · 6초 쉬면 풀림 · 대박 1배/2배) ⑦ 자유 시간(준비 없이 캐기·조공 → 냥님 자람 → 목표에서 멈춤 → 대결 시작 때 초기화 → 판 뒤 대기실은 1배) ① 팀 섞기(연결 유지 + 준비 유지) ⑥ 한 맵 대결(상대 팀 위치·광석 알림이 옴 · 상대 냥님 조공은 'far' · 털은 자기 팀만)
//             ② 같은 아이디 이어받기(판 유지) ③ 혼자 끊겼다 돌아오기(자동으로 다시 시작) ④ 자리 비움 → 쉬기 → 대기실 ⑤ 오래 쉬면 연결 끊기(4006)
import oreFile from '../shared/mineOres.json' with { type: 'json' };
import { RULES } from '../shared/rules'; // tools/run-ts.mjs 가 묶어서 돌림
import { GROWTH, massFromSize } from '../shared/growth';

const base = process.argv[2] || 'http://127.0.0.1:8787';
const PV = process.env.PV || 11; // shared/protocol.ts PROTOCOL_VERSION
const ORE_POS = oreFile.ores; // 광석 세계 좌표(공용)
// 자리(shared/mapPoints.ts 에서 옮겨 적음 — 이 파일은 .mjs 라 TS 를 못 불러옴): 팀별 조공 자리(얼굴 앞) · 광산 입구 · 갱도 끝
const FACE = [{ x: -38, z: -10 }, { x: 38, z: -10 }];
const MINE_PATH = [[0, -28], [0, -36], [0, -70]];
const SPOT = { x: -6.1, z: -107.35 }; // 광산 방 2(금 방) 서쪽, 체력 3 광석 셋(구리 19 · 금 21 · 금 25) 사이(tools/vein-cheat.mjs 와 같은 자리)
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

const NEAR = ORE_POS.map((p, i) => [i, Math.hypot(p[0] - SPOT.x, p[1] - SPOT.z)]).filter(([, d]) => d < RULES.town.ore.reach + RULES.net.reachSlack - 0.4).map(([i]) => i);
const R = RULES.round, TARGET = R.targetSize;
// 자유 시간에 1배 → 목표까지 필요한 츄르(+여유: 마지막 한 번에 tributeMax 개까지 넘쳐 먹으므로 tributeMax + 4). 대기실 팀 인원은 0 → teamMin 으로 셈(shared/round.ts feedFactor)
const NEED_CHURU = Math.ceil((massFromSize(TARGET) - GROWTH.M0) / (GROWTH.foodValue.churu * RULES.town.feedMul * R.feedMul * (R.baseTeam / R.teamMin))) + RULES.town.tributeMax * 2 + 4; // 여유 두 번치(마지막 묶음이 넘쳐 먹고, 다 큰 뒤 조공 시험에 몇 개 남겨야 함)
const TYPE = oreFile.types; // 광석 종류(공용 순서)
// 'mined' 의 기대 값: 광석 값 × 곡괭이 1 × 신바람(fe) × 연속(k, rules.oreClaim.streak) × 대박(j). 서버 shared/oreClaim.ts 와 같은 식
const streakMul = (k = 1) => RULES.oreClaim.streak.reduce((m, [at, x]) => (k >= at ? x : m), 1);
const oreValue = (i, m) => Math.round(RULES.town.ore.value[TYPE[i]] * (m.fe ? RULES.fever.valueMul : 1) * streakMul(m.k) * (m.j ? RULES.oreClaim.jackpotMul : 1));
const FUR_TEAM = (id) => (id >= 1_000_000 ? 1 : 0); // 털 번호: 팀 1 은 100만부터(server/src/roomTeam.ts)
const t0 = Date.now();
const log = (...a) => console.log(`[${String(Math.round((Date.now() - t0) / 1000)).padStart(3)}s]`, ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ONLY = process.env.ONLY || ''; // fish = ⑨ 만 · sec = ⑩ 보안만
const check = (name, ok, extra = '') => { results.push([name, ok]); log(ok ? '통과' : '실패', name, extra); };

async function newToken() {
  const j = await (await fetch(base + '/id', { method: 'POST' })).json();
  return j.token ?? j.tk ?? Object.values(j)[0];
}

/** 접속 하나. keep = true 면 3초마다 제자리 이동을 보내 '자리 비움'이 안 되게 한다 */
function connect(tk, name, keep = true, room = '') {
  const ws = new WebSocket(base.replace('http', 'ws') + `/ws?v=${PV}&tk=${encodeURIComponent(tk)}&nick=1-1&c=0${room ? '&room=' + room : ''}`);
  const p = { ws, name, msgs: [], welcomes: [], round: null, me: 0, team: -1, closed: null, timer: null, x: 0, z: 0, ores: [] };
  ws.onmessage = (e) => {
    if (e.data === 'q') return;
    const m = JSON.parse(e.data);
    p.msgs.push(m);
    if (m.t === 'welcome') {
      p.welcomes.push(m); p.me = m.me; p.team = m.team; p.round = m.round;
      const mine = m.miners.find((i) => i.n === m.me); if (mine) { p.x = mine.x; p.z = mine.z; } // 서버가 아는 내 자리
      for (const o of m.ores) p.ores[o.i] = o.back;
    }
    if (m.t === 'round') p.round = m.r;
    if (m.t === 'welcome') { p.w = m.wallet; p.fed = m.todayFed; p.cat = m.cat; }
    if (m.t === 'wallet') { p.w = m.w; p.fed = m.todayFed; }
    if (m.t === 'cat') p.cat = m.c;
    if (m.t === 'fix') { p.x = m.x; p.z = m.z; }
    if (m.t === 'ore') p.ores[m.i] = m.back;
  };
  ws.onclose = (e) => { p.closed = e.code; if (p.timer) clearInterval(p.timer); };
  ws.onerror = () => {};
  p.send = (o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
  p.quiet = () => { if (p.timer) { clearInterval(p.timer); p.timer = null; } };
  p.close = () => { p.quiet(); try { ws.close(1000, 'bye'); } catch { /* */ } };
  /** 조건이 참이 될 때까지 기다림(ms). 안 되면 false */
  p.until = async (pred, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (pred()) return true; await sleep(100); } return pred(); };
  /** (x, z) 까지 0.2초마다 3m 씩 걸어감(서버 속도 한도 안). 'fix' 를 받으면 그 자리에서 다시 */
  p.walk = async (x, z) => { for (const [wx, wz] of viaRooms(p.x, p.z, x, z)) if (!(await p.walk1(wx, wz))) return false; return true; };
  p.walk1 = async (x, z) => {
    for (let k = 0; k < 600; k++) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d < 0.05) return true;
      const s = Math.min(3, d);
      p.x += (dx / d) * s; p.z += (dz / d) * s;
      p.send({ t: 'move', x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, yaw: 0, a: 2 });
      await sleep(200);
    }
    return false;
  };
  if (keep) p.timer = setInterval(() => p.send({ t: 'move', x: p.x, z: p.z, yaw: 0, a: 0 }), 3000); // 제자리 이동(자리 비움 막기)
  return p;
}
const phase = (p) => p.round?.phase;

// ───────── ⑨ 낚시(자유 시간). 나루 끝 = shared/mapPoints.ts FISH_SPOTS(나루 x ±10, 끝 z 41.2). 무는 때 2.5~6초는 서버만 앎
if (!ONLY || ONLY === 'fish') {
  const FISH_Z = 35.5 + 7 - 1.3, VALUES = RULES.fish.kinds.map((k) => k.value);
  const p = connect(await newToken(), 'fish');
  await p.until(() => p.welcomes.length > 0, 5000);
  const px = p.team === 0 ? -10 : 10, last = (t, from) => p.msgs.slice(from).filter((m) => m.t === t);
  const wait = (from, pred, ms) => p.until(() => p.msgs.slice(from).some(pred), ms);
  await p.walk(px, 30);
  let k = p.msgs.length; p.send({ t: 'cast' }); await sleep(600);
  check('⑨ 나루 끝이 아니면 던지기 거절(far)', last('no', k).some((m) => m.what === 'cast' && m.why === 'far'), JSON.stringify(last('no', k)));
  await p.walk(px, 34); const okWalk = await p.walk(px, FISH_Z);
  check('⑨ 나루 끝까지 걸어감(물 위는 막힘 · 나루는 열림)', okWalk && !p.msgs.some((m) => m.t === 'fix'), `(${p.x}, ${p.z})`);
  k = p.msgs.length; p.send({ t: 'move', x: px + 4, z: FISH_Z, yaw: 0, a: 1 }); await sleep(500); // 나루 옆 물 위로
  check('⑨ 물 위로는 못 감(fix)', last('fix', k).length > 0); p.x = px; p.z = FISH_Z;
  p.send({ t: 'move', x: px, z: FISH_Z, yaw: 0, a: 0 }); await sleep(800);
  k = p.msgs.length; p.send({ t: 'cast' }); await sleep(300); p.send({ t: 'cast' }); await sleep(400);
  check('⑨ 낚시 중 또 던지면 거절(wait)', last('no', k).filter((m) => m.what === 'cast').length === 1 && last('no', k)[0].why === 'wait', JSON.stringify(last('no', k)));
  k = p.msgs.length; p.send({ t: 'reel' }); await wait(k, (m) => m.t === 'fish', 1500);
  check('⑨ 물기 전에 당기면 early', last('fish', k)[0]?.miss === 'early' && last('bite', k).length === 0, JSON.stringify(last('fish', k)));
  const gots = [];
  for (let n = 0; n < 3; n++) { // 시간 안에 당기기 × 3
    await sleep(800);
    const ore0 = p.w?.ore ?? 0;
    k = p.msgs.length; p.send({ t: 'cast' });
    const bit = await wait(k, (m) => m.t === 'bite', 7000);
    await sleep(150); p.send({ t: 'reel' });
    await wait(k, (m) => m.t === 'fish', 2000); await sleep(400);
    const f = last('fish', k)[0];
    gots.push(`${bit ? '' : '(안 묾)'}${f?.got ?? f?.miss}/지갑+${(p.w?.ore ?? 0) - ore0}`);
    if (!(bit && VALUES.includes(f?.got) && f.got === VALUES[f.k] && (p.w?.ore ?? 0) - ore0 === f.got)) { gots.push('×'); break; }
  }
  check('⑨ 시간 안에 당기면 값 6·15·40 그대로 지갑에(배수 없음) · 자유 시간', !gots.includes('×') && phase(p) === 'lobby', gots.join(' '));
  await sleep(800);
  k = p.msgs.length; p.send({ t: 'cast' });
  await wait(k, (m) => m.t === 'bite', 7000);
  const lateOk = await wait(k, (m) => m.t === 'fish', 2500);
  check('⑨ 물었는데 안 당기면 late', lateOk && last('fish', k)[0]?.miss === 'late', JSON.stringify(last('fish', k)));
  await sleep(800);
  k = p.msgs.length; p.send({ t: 'cast' }); await sleep(300);
  await p.walk(px, FISH_Z - 2); // 2m 물러남
  await sleep(6500); p.send({ t: 'reel' }); await sleep(600);
  check('⑨ 1.5m 넘게 움직이면 취소(bite·결과 없음)', last('bite', k).length === 0 && last('fish', k).length === 0 && last('no', k).length === 0, JSON.stringify(p.msgs.slice(k).filter((m) => m.t !== 'pos').map((m) => m.t)));
  p.close();
  await sleep(3000);
  if (process.env.ONLY === 'fish') { log(`끝(낚시만): ${results.filter(([, ok]) => ok).length}/${results.length} 통과`); process.exit(results.every(([, ok]) => ok) ? 0 : 1); } // ONLY=fish 면 ⑨ 만
}

// ───────── ⑩ 보안(서버 검수 1·2·5·8·9·10번): 이동 홍수 · 정상 달리기 · 나루 사이 물 건너기 · 나간 번호의 깎은 몫 · 준비 연타 · 틀린 메시지와 자리 비움 · 신분증 하나에 방 하나
if (!ONLY || ONLY === 'sec') {
  const VMAX = RULES.town.moveSpeed * RULES.town.runMul * RULES.net.speedSlack, BANK = RULES.net.moveBankSec + RULES.net.lagSec, SCALE = Number(process.env.SCALE || 0.1);
  const fixes = (c, from) => c.msgs.slice(from).filter((m) => m.t === 'fix').length;
  const where = async (c) => { const f = c.msgs.length; c.send({ t: 'move', x: 9999, z: 9999, yaw: 0, a: 0 }); await c.until(() => fixes(c, f) > 0, 2000); }; // 맵 밖으로 보내 서버가 아는 자리를 fix 로 받음
  const awake = setInterval(() => fetch(base + '/cat').catch(() => {}), 2000); // 고양이 서버를 깨워 둠(내 컴퓨터는 10초쯤 조용하면 내려가 방·배정 기록을 잊음)
  const p = connect(await newToken(), 's', false);
  await p.until(() => p.welcomes.length > 0, 5000);
  const roomA = p.welcomes[0].room; // 이 절의 사람은 모두 친구 방(?room=)으로 같은 방에
  const dir = p.team === 0 ? 1 : -1, x0 = Math.round(p.x * 10) / 10, z0 = Math.round(p.z * 10) / 10; // 시작 자리에서 광장 쪽으로
  await sleep(2500); // 저축 가득
  let sx = x0, acc = 0; const t1 = Date.now();
  for (let k = 0; k < 80; k++) { // 50ms 마다 4m 씩 왔다 갔다(초당 80m 시도). 메시지마다 fix 가 왔는지 보고 인정된 거리를 더함
    const tx = k % 2 === 0 ? x0 + 4 * dir : x0, f = p.msgs.length;
    p.send({ t: 'move', x: tx, z: z0, yaw: 0, a: 2 });
    await sleep(50);
    if (fixes(p, f) === 0) { acc += Math.abs(tx - sx); sx = tx; }
  }
  const lim = (BANK + (Date.now() - t1) / 1000) * VMAX + 2;
  check('⑩ 50ms 이동 홍수로 빨라지지 않음(인정 거리 ≤ (저축 + 지난 시간) × 최고 속도)', acc <= lim && acc < 200, `인정 ${acc.toFixed(0)}m · 한도 ${lim.toFixed(0)}m · 시도 320m`);
  await where(p); await sleep(2000);
  let f0 = p.msgs.length, bx = p.x; const queue = [];
  for (let k = 1; k <= 50; k++) { // 정상 달리기 10초: 0.2초마다 3.7m(달리기 18.7m/s), 열 번에 한 번은 셋이 뭉쳐 도착
    const s = (k * RULES.town.moveSpeed * RULES.town.runMul * 0.2) % 60, off = s < 30 ? s : 60 - s;
    queue.push({ t: 'move', x: Math.round((bx + dir * off) * 10) / 10, z: z0, yaw: 0, a: 2 });
    if (k % 10 !== 7 && k % 10 !== 8) while (queue.length) p.send(queue.shift());
    await sleep(200);
  }
  await sleep(500);
  check('⑩ 정상 달리기(초당 5개, 가끔 3개 뭉침) 10초 동안 거절 없음', fixes(p, f0) === 0, `fix ${fixes(p, f0)}개`);
  const FISH_Z = 35.5 + 7 - 1.3, px = p.team === 0 ? -10 : 10;
  await where(p); await p.walk(px, 30); await p.walk(px, FISH_Z); await sleep(2500);
  f0 = p.msgs.length; p.send({ t: 'move', x: -px, z: FISH_Z, yaw: 0, a: 2 }); await sleep(600); // 20m = 0.8초 치(저축 안) · 도착점은 나루 판자 위
  check('⑩ 나루에서 나루로 물 건너기 거절(fix)', fixes(p, f0) > 0);
  await where(p); await p.walk(px, 30);

  // 나간 사람 번호를 받은 새 사람이 깎은 몫을 못 이어받음: X 가 체력 3 광석을 두 번 깎고 나감 → Z 가 같은 번호 → W 가 한 번 쳐서 깸 → W 가 받음
  const oi = NEAR.find((i) => RULES.town.ore.hp[TYPE[i]] === 3);
  const X = connect(await newToken(), 'X', true, roomA); await X.until(() => X.welcomes.length > 0, 5000);
  for (const [x, z] of [...MINE_PATH, [SPOT.x, SPOT.z]]) await X.walk(x, z);
  await X.until(() => !(X.ores[oi] > Date.now()), 5000);
  for (let k = 0; k < 2; k++) { X.send({ t: 'hit', i: oi }); await sleep(450); }
  const xn = X.me, cut = X.msgs.filter((m) => m.t === 'hp' && m.i === oi).length;
  X.close(); await sleep(1200);
  const Z = connect(await newToken(), 'Z', true, roomA), W = connect(await newToken(), 'W', true, roomA);
  for (const c of [Z, W]) await c.until(() => c.welcomes.length > 0, 5000);
  for (const [x, z] of [...MINE_PATH, [SPOT.x, SPOT.z]]) await W.walk(x, z);
  W.send({ t: 'hit', i: oi });
  await W.until(() => W.msgs.some((m) => (m.t === 'mined' || m.t === 'lost') && m.i === oi), 3000); await sleep(300);
  check('⑩ 나간 사람 번호를 받은 새 사람이 깎은 몫을 못 이어받음', Z.me === xn && cut === 2 && W.msgs.some((m) => m.t === 'mined' && m.i === oi) && !Z.msgs.some((m) => m.t === 'mined' && m.i === oi),
    `X ${xn}번 깎기 ${cut} · Z ${Z.me}번 · W mined ${W.msgs.some((m) => m.t === 'mined' && m.i === oi)}`);
  for (const c of [Z, W]) c.close();
  await sleep(1500);

  // 준비 연타: 켜고 바로 끄기를 세 번 → 'no wait ready' 이고 준비는 그대로
  let f1 = p.msgs.length; p.send({ t: 'ready', v: true }); await sleep(300);
  for (let k = 0; k < 3; k++) { p.send({ t: 'ready', v: false }); await sleep(300); }
  const rejected = p.msgs.slice(f1).filter((m) => m.t === 'no' && m.what === 'ready' && m.why === 'wait').length;
  check('⑩ 준비 켰다 끄기 연타가 막힘(no wait · 준비 그대로)', rejected >= 3 && p.round?.ready === true, `거절 ${rejected} · ready=${p.round?.ready}`);
  // 틀린 메시지만 보내면 자리 비움 시계가 안 늦춰짐 → afk
  f1 = p.msgs.length;
  const junk = setInterval(() => { try { p.ws.send('{"t":"zzz"}'); p.ws.send('nonsense'); } catch { /* */ } }, 1000);
  const afk = await p.until(() => p.msgs.slice(f1).some((m) => m.t === 'no' && m.why === 'afk'), (R.afkSec * SCALE + RULES.net.catSyncSec + 10) * 1000);
  clearInterval(junk);
  check('⑩ 틀린 메시지는 자리 비움 시계를 못 늦춤(afk)', afk);

  // 신분증 하나로 두 방에 동시에 못 있음: 방 A 를 친구 자리만 남기고 채움 → 같은 신분증 T1 은 방 B → T2 가 ?room=A 로 들어가면 T1 이 4002 로 끊김
  const fill = [];
  for (let k = 0; k < RULES.room.capacity - RULES.net.friendSlots - 1; k++) fill.push(connect(await newToken(), 'fill' + k, false, roomA));
  for (const c of fill) await c.until(() => c.welcomes.length > 0, 5000);
  const tk2 = await newToken();
  const T1 = connect(tk2, 'T1', false); await T1.until(() => T1.welcomes.length > 0, 5000);
  log('⑩ 방 A', roomA, '· 채운 방', [...new Set(fill.map((c) => c.welcomes[0]?.room))].join(','), '· T1 방', T1.welcomes[0]?.room, '· 자리 잡기 풀리기를 기다림(11초)');
  await sleep(11000);
  const T2 = connect(tk2, 'T2', false, roomA); await T2.until(() => T2.welcomes.length > 0, 5000);
  const shut = () => T1.closed === 4002 || (T1.closed === null && T1.ws.readyState === 2); // 2 = 서버가 닫기를 보냄(내 컴퓨터 Node 는 닫힘 번호를 늦게 주거나 안 줄 때가 있음)
  await T1.until(shut, 3000);
  check('⑩ 신분증 하나로 두 방에 동시에 못 있음(다른 방 옛 접속이 닫힘 4002)', T1.welcomes[0]?.room !== roomA && T2.welcomes[0]?.room === roomA && shut(),
    `T1 ${T1.welcomes[0]?.room} 닫힘 ${T1.closed} 상태 ${T1.ws.readyState} · T2 ${T2.welcomes[0]?.room}`);
  for (const c of [p, T2, ...fill]) c.close();
  clearInterval(awake);
  await sleep(4000);
  if (ONLY === 'sec') { log(`끝(보안만): ${results.filter(([, ok]) => ok).length}/${results.length} 통과`); process.exit(results.every(([, ok]) => ok) ? 0 : 1); }
}

// ───────── ⑦ 자유 시간(lobby): 준비 없이 캐기·사기·조공 → 냥님이 자람 → 목표 배수에서 멈춤(승패 없음)
//            → 대결 시작(count) 때 냥님·지갑 처음부터 → 판이 끝나 대기실로 오면 1배
{
  const p = connect(await newToken(), 'f');
  await p.until(() => p.welcomes.length > 0, 5000);
  check('⑦ 빈 방은 자유 시간(lobby)부터', phase(p) === 'lobby', phase(p));
  for (const [x, z] of [...MINE_PATH, [SPOT.x, SPOT.z]]) await p.walk(x, z);
  const from = p.msgs.length, wantOre = Math.ceil(NEED_CHURU * RULES.town.churuPrice);
  const end = Date.now() + 150000;
  while (Date.now() < end && (p.w?.ore ?? 0) < wantOre) { // 가까운 광석(다이아 둘·금 하나)을 돌아가며 친다
    const i = NEAR.find((k) => !p.ores[k] || p.ores[k] <= Date.now());
    if (i === undefined) { await sleep(100); continue; }
    p.send({ t: 'hit', i }); await sleep(345);
  }
  const lobbyNo = p.msgs.slice(from).filter((m) => m.t === 'no' && m.what === 'hit' && (m.why === 'round' || m.why === 'notready')).length;
  check('⑦ 자유 시간에 캐기 성공(준비 없이)', p.msgs.slice(from).some((m) => m.t === 'mined') && lobbyNo === 0, `광석 ${p.w?.ore}/${wantOre} · 판 거절 ${lobbyNo}`);
  for (const [x, z] of [[0, -70], [0, -36], [0, -28], [0, 0]]) await p.walk(x, z);
  p.send({ t: 'buy', n: 0 }); await sleep(400);
  await p.walk(-15, -4); p.send({ t: 'outfit', o: 'butler' }); await sleep(300);
  await p.walk(FACE[p.team].x + (p.team === 0 ? 2 : -2), FACE[p.team].z);
  log('츄르', p.w?.churu, '냥님', p.cat?.size);
  p.send({ t: 'tribute', n: 1 }); await sleep(1300);
  check('⑦ 자유 시간 조공으로 냥님이 자람', (p.cat?.size ?? 1) > 1, `크기 ${p.cat?.size}`);
  for (let k = 0; k < 40 && (p.cat?.size ?? 1) < TARGET - 1e-3 && (p.w?.churu ?? 0) > 0; k++) { p.send({ t: 'tribute', n: RULES.town.tributeMax }); await sleep(900); }
  await sleep(1300);
  const s1 = p.cat?.size, c1 = p.w?.churu, f1 = p.fed;
  p.send({ t: 'tribute', n: 1 }); await sleep(1300);
  check('⑦ 목표 배수에서 멈춤(넘지 않음 · 승패 없음 · 계속 lobby)', Math.abs(s1 - TARGET) < 1e-3 && Math.abs(p.cat.size - TARGET) < 1e-3 && phase(p) === 'lobby' && !p.msgs.some((m) => m.t === 'round' && m.r.win !== undefined), `크기 ${s1} → ${p.cat?.size} · ${phase(p)}`);
  check('⑦ 다 큰 뒤에도 조공은 받음(츄르 줄고 오늘 바친 수 늚)', c1 - p.w.churu === 1 && p.fed === f1 + 1, `츄르 ${c1}→${p.w?.churu} 오늘 ${f1}→${p.fed}`);
  p.send({ t: 'ready', v: true });
  const counted = await p.until(() => ['count', 'play'].includes(phase(p)), 8000);
  await sleep(600);
  const w = p.w ?? {};
  check('⑦ 대결 시작 때 냥님 1배 · 지갑 처음부터', counted && p.round.sizes[0] === 1 && p.round.sizes[1] === 1 && p.cat.size === 1 && w.ore === 0 && w.churu === 0 && w.fur === 0 && w.pick === 1,
    `${phase(p)} 크기 ${p.round?.sizes} 우리 ${p.cat?.size} 지갑 ${JSON.stringify(w)}`);
  const ended = await p.until(() => phase(p) === 'result', 80000);
  const big = p.round?.sizes;
  p.send({ t: 'ready', v: false });
  const back = await p.until(() => phase(p) === 'lobby', 3000);
  await sleep(600);
  check('⑦ 대결이 끝나 대기실로 오면 두 냥님 1배', ended && back && p.round.sizes[0] === 1 && p.round.sizes[1] === 1 && p.cat.size === 1, `판 끝 크기 ${big} → ${p.round?.sizes} · 우리 ${p.cat?.size}`);
  p.close();
  await sleep(4000);
}

// ───────── ⑧ 광석 다툼(자유 시간이라 AI·반짝 광맥이 쉼 → 정해진 대로 나옴). 세 사람이 방 2 서쪽(금 21 · 구리 19 · 금 25)과 돌 15 에서 친다
{
  const ps = [connect(await newToken(), 'x'), connect(await newToken(), 'y'), connect(await newToken(), 'z')];
  for (const c of ps) await c.until(() => c.welcomes.length > 0, 5000);
  log('⑧ 세 사람 팀', ps.map((c) => c.team).join(','), ps.map(phase).join(','));
  const diff = [[0, 1], [0, 2], [1, 2]].find(([a, b]) => ps[a].team !== ps[b].team);
  const same = [[0, 1], [0, 2], [1, 2]].find(([a, b]) => ps[a].team === ps[b].team);
  check('⑧ 자유 시간 · 두 팀이 섞임', ps.every((c) => phase(c) === 'lobby') && !!diff && !!same, ps.map((c) => c.team).join(','));
  if (diff && same) {
    await Promise.all(ps.map(async (c) => { for (const [x, z] of [...MINE_PATH, [SPOT.x, SPOT.z]]) await c.walk(x, z); }));
    const live = (c, i) => !c.ores[i] || c.ores[i] <= Date.now();
    /** 한 번 치고 내 응답(hp·mined·lost·no)을 기다림. 같은 사람 다음 타격까지 휘두르기 간격을 둠 */
    const strike = async (c, i) => {
      const from = c.msgs.length;
      c.send({ t: 'hit', i });
      await c.until(() => c.msgs.slice(from).some((m) => (['hp', 'mined', 'lost'].includes(m.t) && m.i === i) || (m.t === 'no' && m.what === 'hit')), 1500);
      await sleep(370);
      return c.msgs.slice(from);
    };
    const since = (c, from, t, i) => c.msgs.slice(from).filter((m) => m.t === t && m.i === i);
    const mark = () => ps.map((c) => c.msgs.length);
    const [X, Y] = diff.map((k) => ps[k]), [S1, S2] = same.map((k) => ps[k]), O = ps.find((c) => c.team !== S1.team);
    const G = 21, D1 = 19, D2 = 25, ST = 15; // 모두 방 2 서쪽(shared/mineShape.ts 순서). G·D1·D2 = 체력 3, ST = 돌(체력 2)
    // A. 금(체력 3): X 2번 → Y 1번(깸). X 팀 2 : Y 팀 1 → X 가 받고 Y 는 'lost'(w = X 팀)
    await X.until(() => live(X, G), 4000);
    let f = mark();
    await strike(X, G); const h2 = (await strike(X, G)).find((m) => m.t === 'hp');
    await strike(Y, G); await sleep(300);
    const lostY = since(Y, f[ps.indexOf(Y)], 'lost', G)[0];
    check('⑧ 더 많이 깎은 팀이 가져감(마지막에 친 상대 팀은 lost)', since(X, f[ps.indexOf(X)], 'mined', G).length === 1 && !!lostY && lostY.w === X.team && since(Y, f[ps.indexOf(Y)], 'mined', G).length === 0,
      `X 받음 ${since(X, f[ps.indexOf(X)], 'mined', G).length} · Y lost ${JSON.stringify(lostY)}`);
    check('⑧ hp 에 두 팀 깎은 양(d)', !!h2?.d && h2.d[X.team] === 2 && h2.d[1 - X.team] === 0, JSON.stringify(h2));
    // B. 다이아 14(체력 3): O 1번 → S1 2번(깸). 고리용 d 에 두 팀이 다 보이고, S1 팀(2)이 가져감
    await S1.until(() => live(S1, D2), 4000);
    f = mark();
    await strike(O, D2); const hb = (await strike(S1, D2)).find((m) => m.t === 'hp'); await strike(S1, D2); await sleep(300);
    check('⑧ 두 팀이 같이 깎으면 d 에 둘 다', !!hb?.d && hb.d[0] === 1 && hb.d[1] === 1 && since(S1, f[ps.indexOf(S1)], 'mined', D2).length === 1, JSON.stringify(hb));
    // C. 다이아 13(체력 3): S1 2번 → S2 1번(깸). 같은 팀 안에서 더 많이 깎은 S1 이 받고, S2 는 lost(w = 우리 팀 → 화면은 조용히)
    await S1.until(() => live(S1, D1), 4000);
    f = mark();
    await strike(S1, D1); await strike(S1, D1); await strike(S2, D1); await sleep(300);
    const lostS2 = since(S2, f[ps.indexOf(S2)], 'lost', D1)[0];
    check('⑧ 이긴 팀 안에서 가장 많이 깎은 사람이 받음', since(S1, f[ps.indexOf(S1)], 'mined', D1).length === 1 && since(S2, f[ps.indexOf(S2)], 'mined', D1).length === 0 && lostS2?.w === S2.team,
      `S1 받음 ${since(S1, f[ps.indexOf(S1)], 'mined', D1).length} · S2 lost ${JSON.stringify(lostS2)}`);
    // D. 돌 16(체력 2): X 1번 → Y 1번(깸). 1:1 같음 → 마지막에 친 Y 팀
    await Promise.all([X.walk(...ORE_POS[ST]), Y.walk(...ORE_POS[ST])]);
    await X.until(() => live(X, ST), 4000);
    f = mark();
    await strike(X, ST); await strike(Y, ST); await sleep(300);
    check('⑧ 같은 양이면 마지막에 친 팀이 가져감', since(Y, f[ps.indexOf(Y)], 'mined', ST).length === 1 && since(X, f[ps.indexOf(X)], 'mined', ST).length === 0 && since(X, f[ps.indexOf(X)], 'lost', ST).length === 0,
      `Y 받음 ${since(Y, f[ps.indexOf(Y)], 'mined', ST).length} · X 받음 ${since(X, f[ps.indexOf(X)], 'mined', ST).length}`);
    await Promise.all([X.walk(SPOT.x, SPOT.z), Y.walk(SPOT.x, SPOT.z)]); // 돌 16 에서 안쪽 자리로 돌아옴(S1 이 X·Y 중 하나일 수 있음)
    // E. 연속: S1 이 (6초 넘게 쉰 뒤) 광석 셋을 연달아 → k = 1·2·3, 셋째에 ×1.1 · 다시 6초 넘게 쉬면 k = 1
    await sleep(RULES.oreClaim.streakSec * 1000 + 500);
    const breakOne = async (c) => {
      for (let t = 0; t < 30; t++) {
        const i = [D1, D2, G].find((k) => live(c, k));
        if (i === undefined) { await sleep(150); continue; }
        const from = c.msgs.length;
        for (let h = 0; h < 4; h++) { const r = await strike(c, i); if (r.some((m) => m.t === 'mined' || m.t === 'lost' || m.t === 'no')) break; }
        const m = since(c, from, 'mined', i)[0];
        if (m) return { ...m, i };
      }
      return null;
    };
    const ks = [];
    for (let n = 0; n < 3; n++) ks.push(await breakOne(S1));
    const k3 = ks[2];
    check('⑧ 연속 1·2·3 · 셋째에 ×' + streakMul(3) + ' 이 붙음', ks.map((m) => m?.k).join() === '1,2,3' && !!k3 && k3.got === oreValue(k3.i, k3),
      `k ${ks.map((m) => m?.k).join()} · 셋째 광석 ${k3?.i}(${TYPE[k3?.i]}) 받음 ${k3?.got} 기대 ${k3 ? oreValue(k3.i, k3) : '-'} (평소 ${k3 ? oreValue(k3.i, { fe: k3.fe, k: 1, j: k3.j }) : '-'} · 대박 ${k3?.j ? 'O' : 'X'})`);
    await sleep(RULES.oreClaim.streakSec * 1000 + 500);
    const k1 = await breakOne(S1);
    check(`⑧ ${RULES.oreClaim.streakSec}초 넘게 쉬면 연속이 풀림(k = 1)`, k1?.k === 1 && k1.got === oreValue(k1.i, k1), `k ${k1?.k} 받음 ${k1?.got}`);
    // F. 대박: 받은 값이 모두 (연속·신바람 포함) 1배 또는 2배(j) 식과 맞음
    const all = ps.flatMap((c) => c.msgs.filter((m) => m.t === 'mined'));
    const bad = all.filter((m) => m.got !== oreValue(m.i, m));
    check('⑧ 받은 값이 모두 1배 또는 대박 2배 식과 맞음', all.length >= 6 && bad.length === 0, `받음 ${all.length}번 · 대박 ${all.filter((m) => m.j).length}번 · 어긋남 ${JSON.stringify(bad.slice(0, 3))}`);
  }
  for (const c of ps) c.close();
  await sleep(4000);
}

// ───────── ① 세 사람: 둘째 판 시작 때 팀 섞기 — 끊기지 않고 welcome 을 한 번 더 받고, 준비는 그대로
{
  const tks = [await newToken(), await newToken(), await newToken()];
  const ps = [];
  for (let i = 0; i < 3; i++) { ps.push(connect(tks[i], 'p' + (i + 1))); await ps[i].until(() => ps[i].welcomes.length > 0, 5000); }
  log('세 사람 팀', ps.map((p) => p.team).join(','));
  for (const p of ps) p.send({ t: 'ready', v: true });
  const played = await ps[0].until(() => phase(ps[0]) === 'play', 20000);
  check('① 준비 뒤 판이 시작됨', played);
  const r1 = ps[0].round?.round;
  const second = await ps[0].until(() => phase(ps[0]) === 'play' && ps[0].round.round === r1 + 1, 90000);
  check('① 둘째 판이 이어짐', second, `판 번호 ${ps[0].round?.round}`);
  const moved = ps.filter((p) => p.welcomes.length > 1);
  check('① 팀이 바뀐 사람이 welcome 을 다시 받음(연결 유지)', moved.length >= 1 && moved.every((p) => p.closed === null), `바뀐 사람 ${moved.map((p) => p.name)} 팀 ${ps.map((p) => p.team)}`);
  check('① 팀이 바뀐 뒤에도 준비 그대로', moved.every((p) => p.round?.ready === true));
  const cnt = [0, 0]; for (const p of ps) cnt[p.team]++;
  check('① 팀 인원 차이 1 이하', Math.abs(cnt[0] - cnt[1]) <= 1, cnt.join(':'));
  for (const p of ps) p.close();
  await sleep(4000);
}

// ───────── ⑥ 한 맵 대결: 두 사람(다른 팀). p = 조공·털 시험, q = 광산에서 광석 깨기 → p 가 받는지
{
  const p = connect(await newToken(), 'p'), q = connect(await newToken(), 'q');
  for (const c of [p, q]) await c.until(() => c.welcomes.length > 0, 5000);
  check('⑥ 두 사람이 다른 팀', p.team !== q.team && p.team >= 0 && q.team >= 0, `${p.team}/${q.team}`);
  const w = q.welcomes.at(-1);
  check('⑥ welcome 에 상대 팀 사람이 team 과 함께 옴', w.miners.some((m) => m.n === p.me && m.team === p.team) && w.miners.every((m) => m.team === 0 || m.team === 1));
  for (const c of [p, q]) c.send({ t: 'ready', v: true });
  const played = await p.until(() => phase(p) === 'play', 20000);
  check('⑥ 판 시작', played);
  if (played) {
    const joins = p.msgs.filter((m) => m.t === 'join' && m.m.team !== p.team).length;
    check('⑥ 상대 팀 AI 의 join 이 옴', await p.until(() => p.msgs.some((m) => m.t === 'join' && m.m.team !== p.team && m.m.n >= 900), 8000), `처음 ${joins}개`);
    const mine = (async () => { // q: (p 가 마을에서 움직이는 걸 잠깐 본 뒤) 광산으로 걸어가 살아 있는 광석 하나를 깸
      await sleep(1500);
      for (const [x, z] of MINE_PATH) await q.walk(x, z);
      for (let k = 0; k < 6; k++) {
        const now = Date.now(), cand = ORE_POS.map((_, i) => i).filter((i) => !q.ores[i] || q.ores[i] <= now);
        const i = cand[Math.floor(Math.random() * cand.length)] ?? 0;
        const [ox, oz] = ORE_POS[i];
        await q.walk(ox, oz);
        const from = q.msgs.length;
        for (let h = 0; h < 4; h++) { q.send({ t: 'hit', i }); await sleep(400); }
        const got = q.msgs.slice(from).find((m) => m.t === 'mined' && m.i === i);
        if (got) return { i, at: Date.now() };
      }
      return null;
    })();
    // p: 우리 냥님 앞 → 'suit'(조공 자리 검사는 통과), 상대 냥님 앞 → 'far'
    const tri = async (face) => {
      await p.walk(face.x + (face.x < 0 ? 2 : -2), face.z);
      const from = p.msgs.length;
      p.send({ t: 'tribute', n: 1 });
      await p.until(() => p.msgs.slice(from).some((m) => m.t === 'no' && m.what === 'tribute'), 2000);
      return p.msgs.slice(from).find((m) => m.t === 'no' && m.what === 'tribute')?.why;
    };
    const own = await tri(FACE[p.team]);
    check('⑥ 우리 냥님 앞 조공은 자리 검사 통과(정장이 아니라 suit)', own === 'suit', String(own));
    const rival = await tri(FACE[1 - p.team]);
    check('⑥ 상대 냥님 앞 조공은 거절(far)', rival === 'far', String(rival));
    const posFromP = q.msgs.some((m) => m.t === 'pos' && m.p.some((r) => r[0] === p.me));
    check('⑥ 상대 팀(p)의 위치가 q 에게 옴(같은 구역일 때)', posFromP);
    const broke = await mine;
    check('⑥ q 가 광석을 깸', !!broke, broke ? `광석 ${broke.i}` : '');
    if (broke) check('⑥ 상대 팀(q)이 깬 광석 알림이 p 에게 옴', await p.until(() => p.msgs.some((m) => m.t === 'ore' && m.i === broke.i && m.hp === 0), 2000));
    // 털: 받은 털은 모두 우리 팀 번호대 · 상대 팀 번호대 털 줍기는 'gone'(우리 목록에 없음)
    const furIds = [...p.welcomes.flatMap((x) => x.furs), ...p.msgs.filter((m) => m.t === 'fur').flatMap((m) => m.f)].map((f) => f.id);
    check('⑥ 받은 털은 모두 우리 팀 것', furIds.every((id) => FUR_TEAM(id) === p.team), `${furIds.length}개`);
    const from = p.msgs.length;
    p.send({ t: 'pick', id: p.team === 0 ? 1_000_001 : 1 });
    await p.until(() => p.msgs.slice(from).some((m) => m.t === 'no' && m.what === 'pick'), 2000);
    const pk = p.msgs.slice(from).find((m) => m.t === 'no' && m.what === 'pick')?.why;
    check('⑥ 상대 팀 털 번호는 못 주움(gone)', pk === 'gone', String(pk));
    check('⑥ 털 알림이 상대 팀에게 안 감', q.msgs.filter((m) => m.t === 'fur').flatMap((m) => m.f).every((f) => FUR_TEAM(f.id) === q.team));
  }
  for (const c of [p, q]) c.close();
  await sleep(4000);
}

// ───────── ② 같은 아이디로 한 번 더 접속(새로고침): 옛 연결은 4002 로 닫히고, 판은 그대로
const tk = await newToken();
let a = connect(tk, 'a');
await a.until(() => a.welcomes.length > 0, 5000);
check('② 빈 방은 대기실부터', phase(a) === 'lobby', phase(a));
a.send({ t: 'ready', v: true });
await a.until(() => phase(a) === 'play', 20000);
const roundNo = a.round?.round;
const b = connect(tk, 'b');
await b.until(() => b.welcomes.length > 0, 5000);
await a.until(() => a.closed !== null, 3000);
check('② 옛 연결이 4002 로 닫힘', a.closed === 4002, String(a.closed));
check('② 이어받은 뒤에도 판이 그대로(play, 같은 판, 준비됨)', phase(b) === 'play' && b.round.round === roundNo && b.round.ready === true, `${phase(b)} #${b.round?.round} ready=${b.round?.ready}`);

// ───────── ③ 혼자 끊겼다 돌아오기: 방이 비었다가 다시 열려도 준비가 이어져 스스로 다시 시작
b.close();
await sleep(1500);
const c = connect(tk, 'c', false); // 이번엔 가만히 있는다(④ 를 이어서 봄)
await c.until(() => c.welcomes.length > 0, 5000);
const again = await c.until(() => ['wait', 'count', 'play'].includes(phase(c)) && c.round.ready === true, 5000);
check('③ 돌아오면 준비가 이어져 카운트다운이 다시 시작', again, `${phase(c)} ready=${c.round?.ready}`);

// ───────── ④ 가만히 있으면: 쉬기로 바뀌고('no afk') 방은 대기실로
const afk = await c.until(() => c.msgs.some((m) => m.t === 'no' && m.why === 'afk'), 60000);
check('④ 자리 비움 알림(afk)', afk);
check('④ 준비한 사람이 없어 대기실로', await c.until(() => phase(c) === 'lobby' && c.round.ready === false, 3000), `${phase(c)} ready=${c.round?.ready}`);

// ───────── ⑤ 계속 가만히 있으면 연결을 끊음(4006)
log('오래 쉬기 기다리는 중(최대 3분)…');
const kicked = await c.until(() => c.closed !== null, 180000);
check('⑤ 오래 쉬면 4006 으로 끊김', kicked && c.closed === 4006, String(c.closed));

const bad = results.filter(([, ok]) => !ok);
log(`끝: ${results.length - bad.length}/${results.length} 통과`, bad.length ? '실패: ' + bad.map(([n]) => n).join(' / ') : '');
process.exit(bad.length ? 1 : 0);
