// 전국 고양이·내 진행 서버 계산 시험(화면·서버 없이, 가짜 시계). server/src/progress.ts·nation.ts + shared/nationCheck.ts.
// 사용(저장소 맨 위 폴더에서): npx esbuild tools/nation-unit.ts --bundle --platform=node --format=esm --outfile=<임시>/nation-unit.mjs && node <임시>/nation-unit.mjs
// 서버를 켜고 하는 시험은 tools/nation-cases.mjs. 실패가 있으면 끝 코드 1.
import { RULES } from '../shared/rules';
import { checkMatch, climbLimits, STEAL_MAX } from '../shared/nationCheck';
import { ALL } from '../shared/climbCourse';
import { newProgress, doMatch, doFish, doClimb, doBuy, doEquip, doMigrate, grantTop, rateOk } from '../server/src/progress';
import { freshNation, addPts, pioneer } from '../server/src/nation';

const res: [string, boolean][] = [];
const ok = (name: string, c: boolean, extra = '') => { res.push([name, c]); console.log(c ? '통과' : '실패', name, extra); };
const N = RULES.nation, T0 = Date.UTC(2026, 10, 18, 3, 0, 0); // 한국 12시
const good = { steals: 5, delivers: 4, golds: 1, win: true, score: [20, 10] };

// ① 판 모양
ok('판: 맞는 값', checkMatch(good).ok);
const why = (m: object) => { const c = checkMatch(m); return c.ok ? 'ok' : c.why; };
ok('판: 이김인데 점수가 짐 → win', why({ ...good, score: [5, 10] }) === 'win');
ok('판: 비김인데 점수가 다름 → win', why({ ...good, win: null }) === 'win');
ok('판: 넘긴 꼬리가 우리 점수보다 많음 → mine', why({ ...good, delivers: 30, score: [20, 10] }) === 'mine');
ok(`판: 뺏기 ${STEAL_MAX + 1} → range`, why({ ...good, steals: STEAL_MAX + 1 }) === 'range');
ok('판: 황금 2 → range', why({ ...good, golds: 2, delivers: 4 }) === 'range');
ok('판: 소수·음수 → range', why({ ...good, steals: 1.5 }) === 'range' && why({ ...good, steals: -1 }) === 'range');
ok(`판: 팀 점수 ${N.match.teamScoreMax + 1} → score`, why({ ...good, score: [N.match.teamScoreMax + 1, 0] }) === 'score');
ok('판: 점수 없음 → score', why({ steals: 0, delivers: 0, golds: 0, win: null }) === 'score');

// ② 판 털실 = shared/reward.ts 식(참여 10 + 뺏기 5×2 + 넘김 4×3 + 황금 5 + 이김 10 + 오늘 첫 판 20 = 67), 몰아 보내기 3판, 하루 털실 상한
{
  const p = newProgress();
  const a = doMatch(p, { ...good, yarn: 99999 }, T0);
  ok('판 털실 67(폰이 보낸 yarn 무시)', a.ok && a.gained === 67 && p.st.yarn === 67, JSON.stringify(a));
  ok('판 전국 몫 = 20×1.5 + 10 = 40', a.nation === 40);
  doMatch(p, good, T0 + 1000); doMatch(p, good, T0 + 2000);
  ok('판 4번째를 바로 → fast', doMatch(p, good, T0 + 3000).why === 'fast');
  let t = T0 + 3000, sum = 67 + 47 * 2, n = 3;
  for (let i = 0; i < 30; i++) { t += 82_000; const r = doMatch(p, good, t); if (r.ok) { sum += r.gained ?? 0; n++; } }
  ok(`하루 판 털실 상한 ${N.day.matchYarn}`, p.matchYarn === N.day.matchYarn && sum === N.day.matchYarn && p.st.life.matches === n, `${p.matchYarn} ${sum} ${n}판`);
  const next = doMatch(p, good, T0 + 86_400_000);
  ok('다음 날 상한 풀림(첫 판 덤 포함 67)', next.ok && next.gained === 67);
  const q = newProgress(); let nat = 0;
  for (let i = 0; i < 40; i++) nat += doMatch(q, { ...good, score: [150, 0], delivers: 4 }, T0 + i * 82_000).nation ?? 0;
  ok(`하루 전국 몫 상한 ${N.day.nationPts}`, nat === N.day.nationPts, String(nat));
}

// ③ 낚시: 종류별 털실, 몰아 보내기, 하루 상한
{
  const p = newProgress(); let t = T0, got = 0;
  for (let i = 0; i < N.fishBurst; i++) got += doFish(p, 2, t).gained ?? 0;
  ok('낚시: 몰아 보내기 다음은 fast', doFish(p, 2, t).why === 'fast' && got === 16);
  ok('낚시: 모르는 종류 → shape', doFish(p, 7, t).why === 'shape');
  for (let i = 0; i < 40; i++) { t += 3200; got += doFish(p, 2, t).gained ?? 0; }
  ok(`낚시: 하루 상한 ${RULES.reward.fish.dayCap}`, got === RULES.reward.fish.dayCap && p.fish.yarn === got, String(got));
}

// ④ 오르기 그럴듯함(층마다 최소 초 = 코스·조종 숫자로 계산)
{
  const L = climbLimits(), p = newProgress(), run = 'run00001';
  console.log('  오르기 최소 초(층 2~5 · 귀끝):', L.minSec.slice(1).map((s) => s.toFixed(1)).join(' '), L.topSec.toFixed(1));
  let t = T0;
  doClimb(p, run, { height: 1 }, t);
  ok('오르기: 3층을 건너뜀 → layer-skip', (doClimb(p, run, { layer: 3 }, t + 100).drop ?? []).includes('layer-skip'));
  ok('오르기: 2층을 너무 빨리 → layer-fast', L.minSec[1] > 0.2 ? (doClimb(p, run, { layer: 2 }, t + 100).drop ?? []).includes('layer-fast') : true);
  ok('오르기: 높이가 지금 층보다 너무 높음 → height-high', (doClimb(p, run, { height: 40 }, t + 200).drop ?? []).includes('height-high'));
  const g = ALL.findIndex((h) => h.kind === 'gift');
  ok('오르기: 선물을 너무 빨리 → gift-fast(층도 모자람)', (doClimb(p, run, { gift: g }, t + 300).drop ?? []).includes('gift-fast'));
  ok('오르기: 선물 아닌 번호 → gift-shape', (doClimb(p, run, { gift: 0 }, t + 300).drop ?? []).includes('gift-shape'));
  let yarn = 0, pts = 0;
  for (let L2 = 2; L2 <= 5; L2++) {
    t += (L.minSec[L2 - 1] + 0.3) * 1000;
    const r = doClimb(p, run, { layer: L2, height: L.startY[L2 - 1] }, t);
    ok(`오르기: ${L2}층(최소 시간 뒤) 받음 · 꼭대기 ${L2 - 1}층`, r.ok && !(r.drop ?? []).length && r.topped === L2 - 1, JSON.stringify(r.drop));
    yarn += r.gained ?? 0; pts += r.nation ?? 0;
  }
  ok('오르기: 귀끝 너무 빨리 → top-fast', L.topSec > 0.2 ? (doClimb(p, run, { top: true }, t + 50).drop ?? []).includes('top-fast') : true);
  t += (L.topSec + 0.3) * 1000;
  const top = doClimb(p, run, { top: true, time: 1 }, t);
  yarn += top.gained ?? 0; pts += top.nation ?? 0;
  const R = RULES.climb.reward;
  ok('오르기: 귀끝 받음 · 털실 = 층 처음 + 귀끝 처음', top.topped === 5 && yarn === R.layer[1] + R.layer[2] + R.layer[3] + R.layer[4] + R.top, String(yarn));
  ok('오르기: 걸린 시간이 계산한 최소보다 짧으면 고침', p.climb.bestTime >= 5, String(p.climb.bestTime));
  ok('오르기: 같은 판 귀끝 또 → top-again', (doClimb(p, run, { top: true }, t + 9000).drop ?? []).includes('top-again'));
  ok('오르기: 전국 몫 ≈ 귀끝 높이 × perM', Math.abs(pts - (L.goalY - L.startY[0]) * N.climb.perM) < 3, String(pts));
  ok('오르기: 선물(시간 지남) 받음 → 털실', doClimb(p, run, { gift: g }, t + 20_000).gained === R.gift);
  ok('오르기: 같은 선물 같은 날 → 0', doClimb(p, run, { gift: g }, t + 21_000).gained === 0);
  ok('오르기: 판 번호 모양 틀림 → run', doClimb(p, 'X!', { height: 1 }, t).why === 'run');
  const p2 = newProgress();
  doClimb(p2, 'run00002', { height: 1 }, T0);
  ok('오르기: 새 판에서 바로 5층 → layer-skip', (doClimb(p2, 'run00002', { layer: 5 }, T0 + 60_000).drop ?? []).includes('layer-skip'));
}

// ⑤ 사기·입기
{
  const p = newProgress(); p.st.yarn = 100;
  ok('사기: 줄무늬 40', doBuy(p, 'tail_stripe').ok && p.st.yarn === 60 && p.st.equip.tail === 'tail_stripe');
  ok('사기: 또 사기 → owned', doBuy(p, 'tail_stripe').why === 'owned');
  ok('사기: 누적 물건 → notsale', doBuy(p, 'ear_crown').why === 'notsale');
  ok('사기: 털실 모자람 → yarn', doBuy(p, 'back_pack').why === 'yarn');
  ok('사기: 없는 물건 → item', doBuy(p, 'nope').why === 'item');
  ok('입기: 안 가진 것 → locked', doEquip(p, 'ear', 'ear_bow').why === 'locked');
  ok('입기: 칸이 다름 → item', doEquip(p, 'ear', 'tail_stripe').why === 'item');
  ok('입기: 없는 칸 → slot', doEquip(p, 'hat', null).why === 'slot');
  ok('벗기 → 됨', doEquip(p, 'tail', null).ok && p.st.equip.tail === null);
}

// ⑥ 옮기기(한 번만, 상한으로 자름, 개척자는 안 옮김)
{
  const p = newProgress();
  const big = { st: { yarn: 99999, life: { matches: 99999, wins: 99999, steals: 99999, delivers: 99999, golds: 99999, yarnEarned: 999999, bestSteals: 999 }, owned: ['ear_pioneer', 'tail_stripe'], equip: { ear: 'ear_pioneer' }, pioneer: [1, 2] }, climb: { best: 500, tops: 999, layers: [2, 3] } };
  doMigrate(p, big);
  ok('옮기기: 털실·누적 상한', p.st.yarn === N.migrate.yarn && p.st.life.matches === N.migrate.matches && p.st.life.yarnEarned === N.migrate.yarnEarned);
  ok('옮기기: 개척자 깃발은 안 옮김', !p.st.owned.includes('ear_pioneer') && p.st.pioneer.length === 0 && p.st.owned.includes('tail_stripe'));
  ok('옮기기: 오르기 높이·귀끝 상한', p.climb.best === N.migrate.climbBest && p.climb.tops === N.migrate.tops);
  doMigrate(p, big);
  ok('옮기기: 두 번째는 무시', p.st.yarn === N.migrate.yarn);
}

// ⑦ 시즌 넘김 · 개척자 먼저 N명
{
  const th = [0, 40, 80, 120, 200], s = freshNation(1, T0, th);
  ok('시즌: 문턱 전에는 안 넘김', addPts(s, 150, T0, th) === null && s.season === 1);
  for (let i = 0; i < N.pioneerN; i++) pioneer(s, 'id' + i, [i % 20, 0], 3);
  ok(`개척자: ${N.pioneerN}명까지 · 다음 사람 false · 같은 사람 다시 true`, !pioneer(s, 'late', [0, 0], 3) && pioneer(s, 'id0', [0, 0], 3));
  const rec = addPts(s, 60, T0 + 5000, th);
  ok('시즌: 우주 문턱(200)에 닿으면 넘김 · 기록 남김', !!rec && rec.total === 210 && s.season === 2 && s.pts === 0 && s.history[0].season === 1 && s.pending.length === 1);
  ok('시즌: 넘긴 기록에 개척자 별명', rec !== null && rec.pioneers['3'].length === N.pioneerN);
  ok('시즌: 새 시즌 개척자 비움', pioneer(s, 'late', [0, 0], 3));
  const p = newProgress();
  ok('개척자 기념품: 깃발 한 번', grantTop(p, 5).includes('ear_pioneer') && grantTop(p, 3).length === 0 && p.st.pioneer.includes(3));
}

// ⑧ 한 사람 1분 횟수
{
  const p = newProgress(); let n = 0;
  while (rateOk(p, T0) && n < 999) n++;
  ok(`1분 횟수 ${N.rate.idPerMin}`, n === N.rate.idPerMin && rateOk(p, T0 + 61_000));
}

const bad = res.filter(([, c]) => !c);
console.log(`\n${res.length - bad.length}/${res.length} 통과`);
if (bad.length) { console.log('실패:', bad.map(([n]) => n).join(' / ')); process.exit(1); }
