// 꼬리 뺏기 AI(순수 계산, THREE 없음 → 가상 시합 tools/tail-sim.ts 도 같은 두뇌). 설계 docs/꼬리잡기-설계.md 1장 AI.
// 상태: 사냥(등을 보인 가까운 상대) · 운반(꼬리를 들면 가운데 고양이로, 상대를 피해 돌아감) · 도망(쫓기면 꺾고 가끔 점프) · 지키기(고양이 앞 우리 쪽 옆) · 줍기(떨어진·황금 꼬리).
// 진치기 금지: 빈손으로 고양이 앞자리에 오래 있거나 앞발 신호가 뜨면 먼저 빠져나온다.
// 사람처럼: 생각은 반응 지연(rules.tailTag.ai.react)마다, 노리는 자리에 오차, 성격(사냥꾼·운반꾼·겁쟁이)은 팀마다 같은 수. 사람보다 조금 느림(ai.speedMul).
import { RULES } from '../../shared/rules';
import { TAIL_CAT, TEAM_POINTS } from '../../shared/mapPoints';
import { route, type Pt } from '../../shared/aiBrain';
import { aimTarget, free, hasLoot, held, homeOf, inFront, isSafe, room, startJump, startLunge, tailTip, type TagPlayer, type TagWorld } from '../../shared/tailTag';
import { steerAround, type Circle } from './tailMap';

const R = RULES.tailTag, A = R.ai;
type Mode = 'hunt' | 'carry' | 'flee' | 'guard' | 'fetch';
/** 0 사냥꾼 · 1 운반꾼 · 2 겁쟁이 */
type Persona = 0 | 1 | 2;

interface Mind {
  persona: Persona; guard: boolean;
  mode: Mode; target: number; gx: number; gz: number; // 노리는 사람(-1 없음) · 가는 자리
  path: Pt[]; think: number; errX: number; errZ: number; // 길목 점 · 다음 생각까지 · 노리는 자리 오차
  threat: number; fleeT: number; dodge: number; // 쫓아오는 상대 · 도망 이어 갈 시간 · 점프 피하기 예약(초, -1 없음)
  stall: number; sideT: number; side: number; lx: number; lz: number; // 막힘: 못 나아간 시간 · 옆걸음 시간·쪽 · 지난 자리
}

export interface TailAi {
  /** 매 프레임: 사람이 아닌 모든 선수의 입력·덮치기·점프 */
  update(dt: number): void;
  /** 판을 새로 시작(생각 초기화) */
  reset(): void;
}

export function createTailAi(w: TagWorld, mapBlockers: readonly Circle[], rand: () => number = Math.random): TailAi {
  const blockers = [...mapBlockers, TAIL_CAT.body]; // 비켜 가기에 가운데 고양이 몸도
  const minds = new Map<number, Mind>();
  const rr = (a: number, b: number) => a + rand() * (b - a);

  function assign() {
    minds.clear();
    for (const t of [0, 1] as const) {
      const team = w.players.filter((p) => p.team === t && !p.human);
      const n = team.length + (w.players.some((p) => p.team === t && p.human) ? 1 : 0);
      const hunters = Math.round(n * A.mix[0]), carriers = Math.round(n * A.mix[1]);
      const guards = Math.max(1, Math.round(n / 7));
      // 사람이 있는 팀은 사람 몫을 사냥꾼 하나로 친다(두 팀 성격 수가 같게)
      const human = n > team.length ? 1 : 0;
      team.forEach((p, i) => {
        const k = i + human, persona: Persona = k < hunters ? 0 : k < hunters + carriers ? 1 : 2;
        minds.set(p.id, { persona, guard: persona === 0 && k >= hunters - guards, mode: 'hunt', target: -1, gx: p.x, gz: p.z, path: [], think: rr(0, 0.4),
          errX: 0, errZ: 0, threat: -1, fleeT: 0, dodge: -1, stall: 0, sideT: 0, side: 1, lx: p.x, lz: p.z });
      });
    }
  }
  assign();

  const byId = (id: number) => w.players[id];
  const d2 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  // 지키기 자리: 고양이 앞자리(진치기 구역) 바로 바깥, 우리 팀 쪽 옆(팀 0 서쪽 · 팀 1 동쪽 = 거울)
  const guardPt = (p: TagPlayer) => { const h = homeOf(p.team); return { x: h.x + TEAM_POINTS[p.team].side * (R.pawR + 3), z: h.z }; };

  /** 나를 노리는 상대(가까이서 나를 보고 있거나 덮치는 중) */
  function threatOf(p: TagPlayer): TagPlayer | null {
    let best: TagPlayer | null = null, bd = 6;
    for (const e of w.players) {
      if (e.team === p.team || e.tumbleT > 0 || room(e) <= 0) continue;
      const d = d2(e, p);
      if (d > bd) continue;
      const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), cos = ((p.x - e.x) * fx + (p.z - e.z) * fz) / (d || 1);
      if (cos > 0.5 || e.lunge === 1 || e.lunge === 2) { bd = d; best = e; }
    }
    return best;
  }

  /** 사냥 대상: 가진 것이 많을수록·가까울수록·등을 보일수록. 앞발 신호가 뜬 동안 고양이 앞자리 사람은 황금이 아니면 피함 */
  function pickPrey(p: TagPlayer, cx: number, cz: number, range: number): TagPlayer | null {
    let best: TagPlayer | null = null, bs = 0;
    for (const v of w.players) {
      if (v.team === p.team || !hasLoot(v) || v.safeT > 0.5) continue;
      const d = Math.hypot(v.x - cx, v.z - cz);
      if (d > range) continue;
      if (!v.gold && w.paw.warn > 0 && inFront(v, 1)) continue;
      const val = (v.gold ? 6 : 0) + v.carried * 1.6 + (v.tail ? 1 : 0);
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), dd = d2(v, p) || 1;
      const back = ((v.x - p.x) * fx + (v.z - p.z) * fz) / dd; // + = 등을 보임
      const s = val * (1.2 + back * 0.5) / (dd + 4) * (v.tumbleT > 0 ? 1.5 : 1);
      if (s > bs) { bs = s; best = v; }
    }
    return best;
  }

  function goTo(m: Mind, p: TagPlayer, x: number, z: number) {
    m.gx = x; m.gz = z;
    m.path = d2(p, { x, z }) > 14 ? route(p, { x, z }, rand, 0.6).slice(0, -1) : [];
  }

  function think(p: TagPlayer, m: Mind) {
    m.think = rr(A.react[0], A.react[1]);
    if (p.tumbleT > 0) return;
    const r = rand();
    m.errX = (r - 0.5) * 2 * A.aimErr; m.errZ = (rand() - 0.5) * 2 * A.aimErr;
    const n = held(p), home = homeOf(p.team);
    // 빈손으로 고양이 앞자리: 앞발 신호가 떴거나 오래 있었으면 먼저 빠져나옴(진치기 금지)
    if (n === 0 && inFront(p, 1) && (w.paw.warn > 0 || p.campT > R.pawDwell * 0.3)) { m.mode = 'flee'; m.threat = -1; m.fleeT = 0.8; return; }
    // 쫓김: 잃을 것이 있으면 도망(겁쟁이는 멀리서도, 사냥꾼은 든 것이 있거나 아주 가까울 때만)
    const th = threatOf(p);
    const scared = th && hasLoot(p) && (m.persona === 2 || n > 0 || d2(th, p) < 3.2) && !(m.mode === 'carry' && d2(p, home) < 9);
    if (scared && th) { m.mode = 'flee'; m.threat = th.id; m.fleeT = rr(0.7, 1.3); return; }
    if (m.mode === 'flee' && m.fleeT > 0) return;
    // 운반: 황금이면 바로, 남은 시간이 적으면 하나라도, 아니면 성격마다 몇 개 모이면
    const want = m.persona === 0 && !m.guard ? 2 : 1;
    if (n > 0 && (p.gold || n >= want || w.left < 14 || room(p) <= 0)) {
      if (m.mode !== 'carry' || !m.path.length) goTo(m, p, home.x, home.z);
      m.mode = 'carry'; return;
    }
    // 줍기: 황금은 가까운 절반이, 떨어진 꼬리는 가까우면
    if (room(p) > 0) {
      let best: { x: number; z: number } | null = null, bd = Infinity;
      for (const d of w.drops) {
        const dd = d2(p, d), lim = d.gold ? (p.id % 2 === 0 || m.persona === 0 ? 60 : 22) : 13;
        if (dd < lim && dd < bd) { bd = dd; best = d; }
      }
      if (best) { if (m.mode !== 'fetch' || d2(best, { x: m.gx, z: m.gz }) > 2) goTo(m, p, best.x, best.z); m.mode = 'fetch'; return; }
    }
    // 사냥 / 지키기
    const gp = guardPt(p);
    const prey = m.guard ? pickPrey(p, gp.x, gp.z, 17) : pickPrey(p, p.x, p.z, A.sight + (p.tail ? 0 : 8));
    if (prey) { m.mode = 'hunt'; m.target = prey.id; m.path = []; return; }
    m.target = -1;
    if (m.guard) { m.mode = 'guard'; if (d2(p, gp) > 3 || rand() < 0.2) goTo(m, p, gp.x + rr(-4, 4), gp.z + rr(-6, 6)); return; }
    // 아무도 안 보이면 가운데 쪽으로 돌아다님
    if (m.mode !== 'hunt' || d2(p, { x: m.gx, z: m.gz }) < 3 || rand() < 0.1) goTo(m, p, rr(-18, 18), rr(-22, 30));
    m.mode = 'hunt';
  }

  /** 지금 가야 할 점(길목이 있으면 첫 길목) */
  function waypoint(p: TagPlayer, m: Mind) {
    while (m.path.length && d2(p, m.path[0]) < 1.6) m.path.shift();
    return m.path[0] ?? { x: m.gx, z: m.gz };
  }

  function steer(p: TagPlayer, m: Mind, dt: number) {
    let dx = 0, dz = 0;
    if (m.mode === 'flee') {
      m.fleeT -= dt;
      const th = m.threat >= 0 ? byId(m.threat) : null;
      const from = th ?? TAIL_CAT.body; // 쫓는 사람이 없으면(진치기 빠져나오기) 고양이에게서 멀어짐
      dx = p.x - from.x; dz = p.z - from.z;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      if (held(p) > 0) { const h = homeOf(p.team), hx = h.x - p.x, hz = h.z - p.z, hl = Math.hypot(hx, hz) || 1; dx += hx / hl * 0.8; dz += hz / hl * 0.8; }
      dx += -p.x / 60; dz += (8 - p.z) / 70; // 맵 가장자리에 몰리지 않게 가운데로 조금
      // 덮치기가 보이면 반응 지연 뒤 점프로 피함(실력 확률)
      if (th && (th.lunge === 1) && m.dodge < 0 && d2(th, p) < 4 && rand() < A.jumpDodge) m.dodge = rr(0.02, 0.12);
      if (m.fleeT <= 0 && !th) m.mode = 'hunt';
    } else if (m.mode === 'hunt' && m.target >= 0) {
      const v = byId(m.target);
      if (!hasLoot(v) || v.safeT > 0.6 || room(p) <= 0) { m.target = -1; m.think = Math.min(m.think, 0.1); }
      const tip = tailTip(v), fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const lead = 0.25, px = tip.x + v.vx * lead + m.errX, pz = tip.z + v.vz * lead + m.errZ;
      const front = (p.x - v.x) * fx + (p.z - v.z) * fz; // + = 내가 상대 앞에 있음 → 옆으로 돌아 뒤로
      let ax = px, az = pz;
      if (front > -0.3 && d2(p, v) < 7) { const sx = fz, sz = -fx, s = ((p.x - v.x) * sx + (p.z - v.z) * sz) >= 0 ? 1 : -1; ax = v.x + sx * s * 2.4 - fx * 1.6; az = v.z + sz * s * 2.4 - fz * 1.6; }
      dx = ax - p.x; dz = az - p.z;
      // 닿을 거리 · 앞에 꼬리가 있으면 덮침
      const dist = Math.hypot(px - p.x, pz - p.z);
      if (free(p) && p.lungeCd <= 0 && dist < R.lungeDist * 0.8 + R.grabR + R.handFwd - 0.2 && !isSafe(v)) {
        const t = aimTarget(w, p);
        if (t && (t.id === v.id || hasLoot(t))) startLunge(w, p);
      }
    } else {
      const wp = waypoint(p, m);
      dx = wp.x - p.x; dz = wp.z - p.z;
      const l = Math.hypot(dx, dz);
      if (m.mode === 'guard' && l < 1.5) { dx = 0; dz = 0; }
      if (m.mode === 'carry') { // 운반: 가까운 상대를 피해 휘어 감
        for (const e of w.players) {
          if (e.team === p.team || e.tumbleT > 0) continue;
          const ex = p.x - e.x, ez = p.z - e.z, el = Math.hypot(ex, ez);
          if (el < 5 && el > 0.01) { dx += (ex / el) * (5 - el) * 0.5 * (l || 1) / 5; dz += (ez / el) * (5 - el) * 0.5 * (l || 1) / 5; }
        }
      }
      // 지나가다 닿는 꼬리는 덮침(운반꾼·겁쟁이도)
      if (free(p) && p.lungeCd <= 0 && room(p) > 0 && rand() < dt * 3) { const t = aimTarget(w, p); if (t && d2(t, p) < 2.6) startLunge(w, p); }
    }
    if (m.dodge >= 0) { m.dodge -= dt; if (m.dodge < 0) startJump(w, p); }
    // 막힘 피하기 + 오래 막히면 옆걸음
    let l = Math.hypot(dx, dz);
    if (l > 1e-3) {
      const s = steerAround(blockers, p.x, p.z, dx, dz, 3.5, p.team === 0 ? 1 : -1);
      dx = s.x; dz = s.z; l = Math.hypot(dx, dz) || 1;
      if (m.sideT > 0) { m.sideT -= dt; const sx = dz / l * m.side, sz = -dx / l * m.side; dx = dx / l * 0.3 + sx; dz = dz / l * 0.3 + sz; l = Math.hypot(dx, dz) || 1; }
      p.ix = dx / l; p.iz = dz / l;
      const moved = Math.hypot(p.x - m.lx, p.z - m.lz);
      m.stall = moved < R.moveSpeed * 0.25 * dt ? m.stall + dt : Math.max(0, m.stall - dt);
      if (m.stall > 0.5) { m.stall = 0; m.sideT = rr(0.35, 0.7); m.side = rand() < 0.5 ? 1 : -1; m.path = []; }
    } else { p.ix = p.iz = 0; }
    m.lx = p.x; m.lz = p.z;
  }

  return {
    update(dt) {
      if (w.left <= 0) return;
      const list = w.step % 2 ? w.players : [...w.players].reverse(); // 생각 차례도 걸음마다 뒤집음(공평)
      for (const p of list) {
        if (p.human) continue;
        const m = minds.get(p.id);
        if (!m) continue;
        m.think -= dt;
        if (m.think <= 0) think(p, m);
        steer(p, m, dt);
      }
    },
    reset: assign,
  };
}
