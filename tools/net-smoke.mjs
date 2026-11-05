// 서버 연기 시험: 신분증 → 접속 → 움직이기·캐기·사기·조공 → 받은 메시지 종류 출력. 사용: node tools/net-smoke.mjs [주소]
const base = process.argv[2] || 'http://127.0.0.1:8787';
const V = Number(process.env.PV || 1);
const id = await (await fetch(base + '/id', { method: 'POST' })).json();
const tk = id.tk ?? id.token ?? Object.values(id)[0];
const ws = new WebSocket(base.replace('http', 'ws') + `/ws?v=${V}&tk=${encodeURIComponent(tk)}&nick=1-1&c=0`);
const seen = {};
ws.onmessage = (e) => { const m = JSON.parse(e.data); seen[m.t] = (seen[m.t] || 0) + 1; if (m.t === 'welcome') console.log('welcome room', m.room, 'ores', m.ores.length, 'cat size', m.cat?.size); if (m.t === 'no') console.log('no', m.why, m.what); };
ws.onopen = async () => {
  const send = (o) => ws.send(JSON.stringify(o));
  await new Promise((r) => setTimeout(r, 500));
  send({ t: 'move', x: 0, z: 0, yaw: 0, a: 0 });
  for (let i = 0; i < 6; i++) { send({ t: 'hit', i: 0 }); await new Promise((r) => setTimeout(r, 300)); }
  send({ t: 'buy', n: 0 }); send({ t: 'tribute', n: 1 }); send({ t: 'emote', e: 0 });
  await new Promise((r) => setTimeout(r, 4000));
  console.log('받은 메시지:', seen); ws.close(); process.exit(0);
};
ws.onerror = (e) => { console.log('ws error', e.message); process.exit(1); };
