// 전국 고양이·내 진행 서버 경우별 확인(내 컴퓨터 wrangler dev 에서만). 계산만 따로 보는 시험은 tools/nation-unit.ts.
// 서버를 작은 시즌 문턱으로 켠 뒤 돌린다(room-cases 와 같이 켜도 됨):
//   cd server && npx wrangler d1 migrations apply bigcat --local && npx wrangler dev --local --port 8787 --var ROUND_SCALE:0.1 --var NATION_TH:40,80,120,200
// 사용: node tools/nation-cases.mjs [주소]   (약 1분 반. 끝에 통과/실패 요약, 실패면 끝 코드 1)
// 확인: 옮기기(상한·한 번만) · 판(털실 서버 계산·이상한 값 거절·몰아 보내기 상한) · 사기·입기 검사 · 낚시 · 시즌 넘김 · 오르기(차례·최소 시간·높이·개척자) · 한 사람 1분 횟수
const base = process.argv[2] || 'http://127.0.0.1:8787';
const t0 = Date.now();
const log = (...a) => console.log(`[${String(Math.round((Date.now() - t0) / 1000)).padStart(3)}s]`, ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = '') => { results.push([name, ok]); log(ok ? '통과' : '실패', name, extra); };

async function newToken() { return (await (await fetch(base + '/id', { method: 'POST' })).json()).token; }
async function me(tk, path, body = {}) {
  const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify({ tk, nick: '3-4', ...body }) });
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = { raw: text }; }
  return { s: r.status, ...j };
}
const nation = async () => (await fetch(base + '/nation')).json();
const good = { steals: 5, delivers: 4, golds: 1, win: true, score: [20, 10] };

// ── 신분증 없이 · 틀린 신분증
check('신분증 없음 → 401', (await me('', '/me')).s === 401);
check('틀린 신분증 → 401', (await me('00000000-0000-0000-0000-000000000000.AAAA', '/me')).s === 401);

// ── 옮기기: 상한으로 자르고, 한 번만
const A = await newToken();
const big = { st: { yarn: 99999, life: { matches: 99999, steals: 99999, yarnEarned: 999999 }, owned: ['ear_pioneer', 'tail_stripe'], pioneer: [1] }, climb: { best: 500, tops: 999 } };
let r = await me(A, '/me', { migrate: big });
check('옮기기: 털실 600 · 판 300 · 개척자 깃발 없음 · 줄무늬 있음', r.ok && r.me.st.yarn === 600 && r.me.st.life.matches === 300 && !r.me.st.owned.includes('ear_pioneer') && r.me.st.owned.includes('tail_stripe'), JSON.stringify(r.me?.st?.owned));
check('옮기기: 오르기 높이 62 상한', r.me.climb.best === 62);
r = await me(A, '/me', { migrate: big });
check('옮기기: 두 번째는 무시(털실 그대로 600)', r.me.st.yarn === 600);

// ── 판: 서버가 털실을 셈(폰이 보낸 yarn 무시), 이상한 값 거절, 몰아 보내기 3판
const n0 = await nation();
check('GET /nation 모양', typeof n0.pts === 'number' && n0.th.length === 5 && typeof n0.season === 'number', JSON.stringify({ season: n0.season, pts: n0.pts, th: n0.th }));
r = await me(A, '/me/match', { m: { ...good, yarn: 99999 }, yarn: 99999 });
check('판: 털실 67(서버 식) · 전국 몫 40', r.ok && r.gained === 67 && r.me.st.yarn === 667 && r.nation === 40, JSON.stringify({ g: r.gained, n: r.nation, y: r.me?.st?.yarn }));
for (const [name, m, why] of [
  ['이김인데 점수가 짐', { ...good, score: [5, 10] }, 'win'],
  ['넘긴 꼬리가 점수보다 많음', { ...good, delivers: 40 }, 'mine'],
  ['뺏기 999', { ...good, steals: 999 }, 'range'],
  ['팀 점수 999', { ...good, score: [999, 0] }, 'score'],
  ['점수 없음', { steals: 1, delivers: 0, golds: 0, win: null }, 'score'],
]) { const x = await me(A, '/me/match', { m }); check(`판 거절: ${name} → ${why}`, x.s === 409 && x.why === why && x.me.st.yarn === 667, `${x.s} ${x.why}`); }
await me(A, '/me/match', { m: good });
await me(A, '/me/match', { m: good });
r = await me(A, '/me/match', { m: good });
check('판: 몰아 보내기 3판 다음은 fast', r.s === 409 && r.why === 'fast', `${r.s} ${r.why}`);

// ── 사기·입기
const Y = (await me(A, '/me')).me.st.yarn;
r = await me(A, '/me/buy', { id: 'ear_flower' });
check('사기: 꽃(60) → 털실 줄고 바로 입음', r.ok && r.me.st.yarn === Y - 60 && r.me.st.equip.ear === 'ear_flower');
check('사기: 또 → owned', (await me(A, '/me/buy', { id: 'ear_flower' })).why === 'owned');
check('사기: 누적 물건 → notsale', (await me(A, '/me/buy', { id: 'ear_crown' })).why === 'notsale');
const B = await newToken();
check('사기: 털실 없는 새 사람 → yarn', (await me(B, '/me/buy', { id: 'tail_stripe' })).why === 'yarn');
check('입기: 안 가진 것 → locked', (await me(A, '/me/equip', { slot: 'neck', id: 'neck_bell' })).why === 'locked');
check('입기: 칸이 다름 → item', (await me(A, '/me/equip', { slot: 'neck', id: 'ear_flower' })).why === 'item');
r = await me(A, '/me/equip', { slot: 'tail', id: 'tail_stripe' });
check('입기: 가진 것 → 됨', r.ok && r.me.st.equip.tail === 'tail_stripe');

// ── 낚시
r = await me(B, '/me/fish', { kind: 2 });
check('낚시: 황금 4 털실', r.ok && r.gained === 4 && r.me.fish.yarn === 4);
check('낚시: 모르는 종류 → shape', (await me(B, '/me/fish', { kind: 9 })).why === 'shape');
for (let i = 0; i < 3; i++) await me(B, '/me/fish', { kind: 0 });
check('낚시: 몰아 보내기 4마리 다음은 fast', (await me(B, '/me/fish', { kind: 0 })).why === 'fast');

// ── 시즌 넘김: 우주 문턱(작게 켠 서버 200)을 한 판으로 넘김 → 새 시즌, 지난 시즌 기록
await sleep(11_000); // GET /nation 보관 10초
const before = await nation();
const C = await newToken();
r = await me(C, '/me/match', { m: { steals: 0, delivers: 0, golds: 0, win: true, score: [150, 0] } });
check('시즌: 큰 판 받음(전국 몫 225)', r.ok && r.nation === 225, JSON.stringify({ n: r.nation, why: r.why }));
await sleep(11_000);
const after = await nation();
check('시즌: 우주에 닿아 다음 시즌 · 지난 시즌 기록', after.season === before.season + 1 && after.history[0]?.season === before.season && after.pts < 200, JSON.stringify({ b: before.season, a: after.season, pts: after.pts, h: after.history[0]?.season }));

// ── 오르기: 차례·최소 시간·높이·개척자(새 시즌이라 먼저 N명 안)
const D = await newToken(), run = 'run' + Math.random().toString(36).slice(2, 9);
const cl = (e) => me(D, '/me/climb', { run, e });
await cl({ height: 1 });
check('오르기: 3층 건너뜀 → layer-skip', (await cl({ layer: 3 })).drop?.includes('layer-skip'));
check('오르기: 높이 40(1층에서) → height-high', (await cl({ height: 40 })).drop?.includes('height-high'));
check('오르기: 선물 너무 빨리 → gift-fast', (await cl({ gift: 64 })).drop?.includes('gift-fast'));
const waits = [1.3, 3.5, 4.3, 2.5]; let y = 0, items = [];
for (let L = 2; L <= 5; L++) {
  await sleep(waits[L - 2] * 1000);
  const x = await cl({ layer: L });
  y += x.gained ?? 0; items.push(...(x.newItems ?? []));
  check(`오르기: ${L}층 받음`, x.ok && !(x.drop ?? []).length, JSON.stringify(x.drop));
}
await sleep(1100);
r = await cl({ top: true, time: 2 });
y += r.gained ?? 0; items.push(...(r.newItems ?? []));
check('오르기: 귀끝 · 털실 96(층 처음 8+12+16+20 + 귀끝 40)', r.ok && y === 96, String(y));
check('오르기: 개척자 깃발(새 시즌 먼저 10명 안)', items.includes('ear_pioneer') && r.me.st.owned.includes('ear_pioneer') && r.me.st.pioneer.includes(1), JSON.stringify(items));
check('오르기: 같은 판 귀끝 또 → top-again', (await cl({ top: true })).drop?.includes('top-again'));
check('오르기: 걸린 시간 2초 → 계산한 최소로 고침', r.me.climb.bestTime > 5, String(r.me.climb.bestTime));
await sleep(500);
const g = await cl({ gift: 64 });
check('오르기: 선물(시간 지남) → 털실 6', g.ok && g.gained === 6, JSON.stringify(g.drop));
await sleep(11_000);
const n2 = await nation();
check('기록판: 개척자 별명(3-4)이 시즌 값에', JSON.stringify(n2.pioneers?.['1'] ?? []).includes('[3,4]'), JSON.stringify(n2.pioneers));

// ── 한 사람 1분 횟수(rules.nation.rate.idPerMin = 40). 주소 횟수(90)를 넘지 않게 1분 쉬고
await sleep(61_000);
const E = await newToken(); let n = 0, last;
for (let i = 0; i < 45; i++) { last = await me(E, '/me/equip', { slot: 'tail', id: null }); if (last.s === 429) break; n++; }
check('한 사람 1분 40번 → 41번째 rate', n === 40 && last.why === 'rate', `${n} ${last.s} ${last.why ?? last.raw}`);

const bad = results.filter(([, ok]) => !ok);
console.log(`\n${results.length - bad.length}/${results.length} 통과`);
if (bad.length) { console.log('실패:', bad.map(([nm]) => nm).join(' / ')); process.exit(1); }
