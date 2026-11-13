// 방 서버 경우별 확인(내 컴퓨터 wrangler dev 에서만, 접속 1~3개짜리 — 부하 시험 아님).
// 서버를 시간 줄여서 켠 뒤 돌린다:  cd server && npx wrangler dev --local --port 8787 --var ROUND_SCALE:0.1
// 사용: node tools/room-cases.mjs [주소]      (전체 3~4분. 끝에 통과/실패 요약)
// 확인하는 것: ① 팀 섞기(연결 유지 + 준비 유지) ② 같은 아이디 이어받기(판 유지) ③ 혼자 끊겼다 돌아오기(자동으로 다시 시작)
//             ④ 자리 비움 → 쉬기 → 대기실 ⑤ 오래 쉬면 연결 끊기(4006)
const base = process.argv[2] || 'http://127.0.0.1:8787';
const PV = process.env.PV || 7; // shared/protocol.ts PROTOCOL_VERSION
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
  const p = { ws, name, msgs: [], welcomes: [], round: null, me: 0, team: -1, closed: null, timer: null };
  ws.onmessage = (e) => {
    if (e.data === 'q') return;
    const m = JSON.parse(e.data);
    p.msgs.push(m);
    if (m.t === 'welcome') { p.welcomes.push(m); p.me = m.me; p.team = m.team; p.round = m.round; }
    if (m.t === 'round') p.round = m.r;
  };
  ws.onclose = (e) => { p.closed = e.code; if (p.timer) clearInterval(p.timer); };
  ws.onerror = () => {};
  p.send = (o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
  p.quiet = () => { if (p.timer) { clearInterval(p.timer); p.timer = null; } };
  p.close = () => { p.quiet(); try { ws.close(1000, 'bye'); } catch { /* */ } };
  /** 조건이 참이 될 때까지 기다림(ms). 안 되면 false */
  p.until = async (pred, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (pred()) return true; await sleep(100); } return pred(); };
  if (keep) p.timer = setInterval(() => p.send({ t: 'move', x: 0, z: -22, yaw: 0, a: 0 }), 3000);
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
