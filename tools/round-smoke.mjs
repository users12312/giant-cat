// 팀 대결 서버 연기 시험(내 컴퓨터 wrangler dev 에서만): 1명이 접속해 판이 흐르는 걸 지켜보고, 판 중에 캐기→사기→정장→조공까지 한다.
// 사용: node tools/round-smoke.mjs [주소] [초]   (PV=11 기본, shared/protocol.ts PROTOCOL_VERSION)  ※ 서버에 부하를 주는 시험이 아니라 접속 1개짜리 확인이다.
const base = process.argv[2] || 'http://127.0.0.1:8787';
const secs = Number(process.argv[3] || 60);
const id = await (await fetch(base + '/id', { method: 'POST' })).json();
const tk = id.tk ?? id.token ?? Object.values(id)[0];
const ws = new WebSocket(base.replace('http', 'ws') + `/ws?v=${process.env.PV || 11}&tk=${encodeURIComponent(tk)}&nick=1-1&c=0`);
const seen = {}, t0 = Date.now(), log = (...a) => console.log(`[${String(Math.round((Date.now() - t0) / 1000)).padStart(3)}s]`, ...a);
let me = 0, wallet = null, team = 0, phase = '';
const mates = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data); seen[m.t] = (seen[m.t] || 0) + 1;
  if (m.t === 'welcome') { me = m.me; wallet = m.wallet; team = m.team; for (const x of m.miners) mates.set(x.n, x); log('welcome 팀', m.team, '방 안', m.miners.length, '명(팀별', [0, 1].map((t) => m.miners.filter((x) => x.team === t).length).join(':') + ')', 'phase', m.round?.phase, 'sizes', m.round?.sizes); }
  if (m.t === 'join') { mates.set(m.m.n, m.m); log('join', m.m.n, m.m.nick); }
  if (m.t === 'leave') { mates.delete(m.n); log('leave', m.n); }
  if (m.t === 'round') { phase = m.r.phase; log('round', m.r.phase, '#' + m.r.round, 'sizes', m.r.sizes, 'members', m.r.members, m.r.win !== undefined ? `win=${m.r.win} byTarget=${m.r.byTarget}` : ''); }
  if (m.t === 'wallet') wallet = m.w;
  if (m.t === 'cat' && seen.cat % 5 === 1) log('cat', 'size', m.c.size, 'rival', m.c.rivalSize);
  if (m.t === 'no') log('no', m.why, m.what);
  if (m.t === 'fix') log('fix', m.x, m.z);
};
const send = (o) => ws.send(JSON.stringify(o));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
ws.onopen = async () => {
  if (!process.env.NOREADY) setTimeout(() => send({ t: 'ready', v: true }), 1500); // 준비 누르기(NOREADY=1 이면 안 누름)
  setInterval(() => send({ t: 'move', x: 0, z: -22, yaw: 0, a: 0 }), 4000); // 사람이 가만히 있어도 AI 가 계속 돌도록 4초마다 제자리 움직임
  // 판이 play 가 될 때까지 기다린 뒤 한 바퀴 돈다
  while (phase !== 'play' && Date.now() - t0 < secs * 1000) await sleep(500);
  if (phase === 'play') {
    // 광산 안 광석 0번 자리로 이동(서버가 속도 검사: 한 번에 멀리 못 감 → 천천히 여러 번)
    log('광석 캐기 시도');
    for (let i = 0; i < 12; i++) { send({ t: 'hit', i: 0 }); await sleep(450); }
    send({ t: 'buy', n: 0 });
    await sleep(300);
    send({ t: 'outfit', o: 'butler' });
    await sleep(300);
    send({ t: 'tribute', n: 5 });
  }
  while (Date.now() - t0 < secs * 1000) await sleep(500);
  log('받은 메시지', seen, '지갑', wallet);
  ws.close(); process.exit(0);
};
ws.onerror = (e) => { log('ws error', e.message); process.exit(1); };
