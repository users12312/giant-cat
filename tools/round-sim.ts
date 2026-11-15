// 팀 대결 가상 시험(서버·네트워크 없음, 컴퓨터 안에서 시계를 빨리 돌림): 양 팀을 AI 로만 채워 한 판(최대 playSec)을 여러 번 돌려
// 판 길이·승률·최종 크기를 본다. rules.round 의 feedMul·targetSize 등을 맞출 때 쓴다.
// 한 맵 대결: 두 팀 AI 무리가 방의 광석 배열 하나를 같이 쓴다(서버 room.ts 와 같음). 길·가게·냥님 자리는 shared/mapPoints.ts.
// 끝에 "이 속도면 목표까지 몇 분" 과 "판 길이 6·7·8분이 되려면 feedMul 대략 얼마" 를 출력한다(뒤진 팀 응원·마지막 1분 배율은 빼고 셈 → 대략).
// 사용: server/node_modules/.bin/esbuild tools/round-sim.ts --bundle --platform=node --format=esm --outfile=<임시>/round-sim.mjs && node <임시>/round-sim.mjs [판수] [팀인원]
import { TeamState, newOres } from '../server/src/roomTeam';
import { settleOre } from '../server/src/roomClaim';
import { RULES } from '../shared/rules';
import { GROWTH, foodNeededForSize } from '../shared/growth';
import { feedFactor, reached, winner } from '../shared/round';

const rounds = Number(process.argv[2] ?? 10), size = Number(process.argv[3] ?? 4);
let vt = Date.UTC(2026, 10, 6, 3, 0, 0);
const queue: { at: number; fn: () => void }[] = [];
(globalThis as any).Date.now = () => vt;
(globalThis as any).setTimeout = (fn: () => void, ms: number) => { const h = { at: vt + ms, fn }; queue.push(h); return h; };
(globalThis as any).clearTimeout = (h: { at: number }) => { const i = queue.indexOf(h as never); if (i >= 0) queue.splice(i, 1); };

const R = RULES.round;
let mineOre = 0, fishOre = 0, fishTry = 0, fishMiss = 0; // 광석 값을 어디서 벌었나(캐기 · 낚시)
const res: { sec: number; byTarget: boolean; win: number; a: number; b: number; churu: [number, number] }[] = [];
for (let r = 0; r < rounds; r++) {
  queue.length = 0;
  const start = vt, end = start + R.playSec * 1000;
  let done = false;
  const teams: TeamState[] = [];
  const ores = newOres(); // 방에 하나(두 팀 공용)
  const churu: [number, number] = [0, 0];
  const mk = (t: 0 | 1) => new TeamState(t, {
    broadcast: () => {}, catSize: () => teams[t].size, playing: () => !done && vt < end,
    addChuru: (n) => feed(t, n),
    usedNumbers: () => new Set<number>(),
    humans: () => [], schedulePos: () => {},
    remainSec: () => Math.max(0, (end - vt) / 1000), lead: () => teams[t].size / teams[t === 0 ? 1 : 0].size,
    oreBroke: (i, _n, now) => { const c = settleOre(ores[i], i, now, false, (n) => teams[0].bots.claimant(n) ?? teams[1].bots.claimant(n)); if (c) mineOre += c.got; }, // 서버와 같은 광석 다툼·연속·대박
    fished: (got, miss) => { fishOre += got; fishTry++; if (miss) fishMiss++; }, // 낚시(shared/fish.ts, 서버와 같은 식)
  }, ores, r * 2 + t + 1);
  function feed(t: 0 | 1, n: number) {
    if (done) return;
    churu[t] += n;
    const mine = teams[t], rival = teams[t === 0 ? 1 : 0];
    mine.feed(n * R.aiShare, feedFactor(size, mine.cat, rival.cat, Math.max(0, (end - vt) / 1000)));
    if (reached(teams[0].cat, teams[1].cat) !== null) done = true;
  }
  teams.push(mk(0), mk(1));
  for (const t of teams) { t.bots.setTarget(size); t.bots.touch(vt); t.bots.newRound(vt); }
  let guard = 0;
  while (queue.length && vt < end && !done && guard++ < 5_000_000) {
    queue.sort((a, b) => a.at - b.at);
    const h = queue.shift()!;
    vt = h.at; h.fn();
    for (const t of teams) t.bots.touch(vt);
  }
  for (const t of teams) t.bots.stop();
  const a = teams[0].cat, b = teams[1].cat;
  const win = done ? (reached(a, b) ?? winner(a, b)) : winner(a, b);
  res.push({ sec: Math.round((Math.min(vt, end) - start) / 1000), byTarget: done, win, a: Math.round(a.size * 100) / 100, b: Math.round(b.size * 100) / 100, churu });
  vt = end + 1000;
}
const avg = (k: 'sec' | 'a' | 'b') => Math.round((res.reduce((s, x) => s + x[k], 0) / res.length) * 100) / 100;
console.log(`가상 ${rounds}판 · 팀 ${size}명(AI만, 광석 공용) · 목표 ${R.targetSize}배 · feedMul ${R.feedMul}`);
console.log({ 평균_판_길이_초: avg('sec'), 목표로_끝난_판: res.filter((x) => x.byTarget).length, 팀0_승: res.filter((x) => x.win === 0).length, 팀1_승: res.filter((x) => x.win === 1).length, 무승부: res.filter((x) => x.win === -1).length, 평균_크기: [avg('a'), avg('b')] });
console.log(`광석 값: 캐기 ${mineOre} · 낚시 ${fishOre} (낚시 비율 ${((fishOre / Math.max(1, mineOre + fishOre)) * 100).toFixed(1)}%) · 낚시 ${fishTry}번 중 놓침 ${fishMiss}`);
console.log(res.slice(0, 8).map(({ churu, ...x }) => ({ ...x, 츄르: churu })));

// ───────── feedMul 후보(대략): 한 팀이 1초에 바치는 츄르 수가 feedMul 과 상관없다고 보고 셈
const totalSec = res.reduce((s, x) => s + x.sec, 0), totalChuru = res.reduce((s, x) => s + x.churu[0] + x.churu[1], 0);
const rate = totalChuru / 2 / Math.max(1, totalSec); // 한 팀 초당 츄르
const perChuru = (fm: number) => GROWTH.foodValue.churu * RULES.town.feedMul * fm * (R.baseTeam / Math.max(R.teamMin, size)); // 츄르 1개 몸무게(응원 배율 빼고)
const need = foodNeededForSize(R.targetSize);
console.log(`한 팀 츄르 ${rate.toFixed(3)}개/초 · 목표 ${R.targetSize}배까지 몸무게 ${Math.round(need)} (츄르 ${Math.ceil(need / perChuru(R.feedMul))}개, 지금 feedMul)`);
for (const min of [6, 7, 8]) console.log(`  판 ${min}분 → feedMul 약 ${(need / (rate * min * 60 * perChuru(1))).toFixed(2)}`);
