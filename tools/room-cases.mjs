// 방 서버 경우별 확인(내 컴퓨터 wrangler dev 에서만, 접속 1~3개짜리 — 부하 시험 아님).
// 서버를 시간 줄여서 켠 뒤 돌린다:  cd server && npx wrangler dev --local --port 8787 --var ROUND_SCALE:0.1
// 사용: node tools/room-cases.mjs [주소]      (전체 3~4분. 끝에 통과/실패 요약)
// 확인하는 것: ① 팀 섞기(연결 유지 + 준비 유지) ⑥ 한 맵 대결(상대 팀 위치·광석 알림이 옴 · 상대 냥님 조공은 'far' · 털은 자기 팀만)
//             ② 같은 아이디 이어받기(판 유지) ③ 혼자 끊겼다 돌아오기(자동으로 다시 시작) ④ 자리 비움 → 쉬기 → 대기실 ⑤ 오래 쉬면 연결 끊기(4006)
import oreFile from '../shared/mineOres.json' with { type: 'json' };

const base = process.argv[2] || 'http://127.0.0.1:8787';
const PV = process.env.PV || 9; // shared/protocol.ts PROTOCOL_VERSION
const ORE_POS = oreFile.ores; // 광석 세계 좌표(공용)
// 자리(shared/mapPoints.ts 에서 옮겨 적음 — 이 파일은 .mjs 라 TS 를 못 불러옴): 팀별 조공 자리(얼굴 앞) · 광산 입구 · 갱도 끝
const FACE = [{ x: -38, z: -10 }, { x: 38, z: -10 }];
const MINE_PATH = [[0, -28], [0, -36], [0, -70]];
const FUR_TEAM = (id) => (id >= 1_000_000 ? 1 : 0); // 털 번호: 팀 1 은 100만부터(server/src/roomTeam.ts)
const t0 = Date.now();
const log = (...a) => console.log(`[${String(Math.round((Date.now() - t0) / 1000)).padStart(3)}s]`, ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = '') => { results.push([name, ok]); log(ok ? '통과' : '실패', name, extra); };

async function newToken() {
  const j = await (await fetch(base + '/id', { method: 'POST' })).json();
  return j.token ?? j.tk ?? Object.values(j)[0];
}

/** 접속 하나. keep = true 면 3초마다 제자리 이동을 보내 '자리 비움'이 안 되게 한다 */
function connect(tk, name, keep = true) {
  const ws = new WebSocket(base.replace('http', 'ws') + `/ws?v=${PV}&tk=${encodeURIComponent(tk)}&nick=1-1&c=0`);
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
  p.walk = async (x, z) => {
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
