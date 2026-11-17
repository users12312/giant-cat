// 미니게임 꼬리 뺏기의 판 계산(화면·서버 부품 없는 순수 계산, docs/꼬리잡기-설계.md 1장). 혼자 모드(lab/tail/)·가상 시합(tools/tail-sim.ts)이 같이 쓰고,
// 나중에 서버가 같은 식을 쓴다. 숫자는 shared/rules.ts tailTag 한 곳.
// 한 판: 두 팀이 마을 서·동쪽 끝에서 꼬리 1개 → 덮치기(예비 → 돌진, 내 손 자리와 상대 꼬리 끝 자리 거리로 판정) → 뺏은 꼬리는 엉덩이에(최대 3)
//   → 마을 가운데 고양이 한 마리(mapPoints TAIL_CAT) 얼굴 앞에 들어가면 저절로 넘김(1개 = 1점, 황금 = 5점) → 90초 뒤 점수가 높은 팀이 이김.
//   고양이는 판 안에서 안 자라고, 판이 끝나면 두 팀 점수 합(이긴 팀 winMul 배)만큼 전국 고양이가 자란다(nationalGain).
//   고양이 앞 진치기: 꼬리를 안 든 채 앞자리에 pawDwell 넘게 머물면 신호 → pawWarn 뒤 앞발 톡(구름).
// 좌표: x 동(+)·서(-), z 남(+)·북(-). 방향 yaw = atan2(dx, dz)(광부·AI 와 같은 약속), 앞 = (sin yaw, cos yaw).
import { RULES } from './rules';
import { TAIL_CAT, TEAM_POINTS } from './mapPoints';
import type { TeamId } from './round';

const R = RULES.tailTag;
/** 덮치기 단계: 0 없음 · 1 예비(웅크림) · 2 돌진 · 3 빗나간 헛디딤 */
export type LungePhase = 0 | 1 | 2 | 3;

export interface TagPlayer {
  id: number; team: TeamId; human: boolean;
  x: number; z: number; vx: number; vz: number;
  yaw: number; tailYaw: number; // 몸 방향 · 꼬리 방향(몸을 늦게 따라옴 → 급히 돌면 틈)
  ix: number; iz: number; // 이동 입력(세계 방향 × 세기 0~1). 사람은 조이스틱, AI 는 두뇌가 넣음
  tail: boolean; regrowT: number; // 내 꼬리가 달렸나 · 다시 자랄 때까지
  carried: number; gold: boolean; // 든(뺏은) 꼬리 수 · 황금 꼬리를 들었나(든 칸 하나를 씀)
  lunge: LungePhase; lungeT: number; ldx: number; ldz: number; lungeCd: number;
  jumpT: number; jumpCd: number; // 점프 뒤 지난 시간(-1 = 땅) · 다시 쓰기
  safeT: number; tumbleT: number; // 무적·보호 남은 시간 · 구르는 중
  speedMul: number; // 사람 1, AI 는 rules.tailTag.ai.speedMul
  steals: number; delivers: number; lost: number; // 기록: 뺏은 수 · 갖다 준 꼬리 수 · 뺏긴 수
  campT: number; // 꼬리를 안 든 채 고양이 앞자리에 머문 시간(진치기)
}
/** 땅에 떨어진 꼬리(구르면서 떨어뜨린 것 · 분수의 황금 꼬리). 누구나 주움 */
export interface TagDrop { x: number; z: number; vx: number; vz: number; life: number; gold: boolean; r: number; team: TeamId | -1 } // team = 꼬리 색(누구 꼬리였나, 황금 -1)
/** 가운데 고양이 앞발 톡: 신호 남은 시간(> 0 이면 곧 톡) · 다시 쓰기 */
export interface TagPaw { warn: number; cd: number }

export type TagEvent =
  | { k: 'lunge'; p: number } | { k: 'miss'; p: number } | { k: 'jump'; p: number }
  | { k: 'steal'; p: number; v: number; what: 'own' | 'carried' | 'gold' }
  | { k: 'deliver'; p: number; n: number; gold: boolean; team: TeamId }
  | { k: 'regrow'; p: number } | { k: 'pick'; p: number; gold: boolean }
  | { k: 'pawWarn' } | { k: 'paw'; hit: number[] }
  | { k: 'drop'; p: number; n: number } | { k: 'goldSpawn' };

export interface TagWorld {
  players: TagPlayer[];
  left: number; // 남은 시간(초)
  score: [number, number];
  drops: TagDrop[];
  goldState: 0 | 1 | 2; // 0 아직 · 1 나옴(땅 또는 누가 듦) · 2 갖다 줌
  paw: TagPaw;
  events: TagEvent[]; // 이번 걸음에 일어난 일(화면·소리가 읽고 비움)
  step: number; // 걸음 수(판정 차례를 걸음마다 뒤집어 어느 팀도 먼저 판정받지 않게)
}

/** 막힘 처리(맵 경계·건물·물·고양이 몸). 화면은 실제 막힘, 가상 시합은 같은 표로 */
export type Collide = (p: { x: number; z: number }, r: number) => void;

const ang = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const hyp = Math.hypot;

/** 꼬리 끝 자리(몸 뒤 tailBack, 꼬리 방향 기준) */
export function tailTip(p: TagPlayer, out = { x: 0, z: 0 }) {
  out.x = p.x - Math.sin(p.tailYaw) * R.tailBack; out.z = p.z - Math.cos(p.tailYaw) * R.tailBack;
  return out;
}
/** 손 자리(몸 앞 handFwd, 돌진 중이면 돌진 방향) */
export function handPoint(p: TagPlayer, out = { x: 0, z: 0 }) {
  const dx = p.lunge === 2 ? p.ldx : Math.sin(p.yaw), dz = p.lunge === 2 ? p.ldz : Math.cos(p.yaw);
  out.x = p.x + dx * R.handFwd; out.z = p.z + dz * R.handFwd;
  return out;
}
/** 지금 못 뺏기는가: 무적·보호 시간 또는 점프로 뜨는 중 */
export const isSafe = (p: TagPlayer) => p.safeT > 0 || (p.jumpT >= 0 && p.jumpT < R.jumpSafe);
/** 뺏길 것이 있나(내 꼬리·든 꼬리·황금) */
export const hasLoot = (p: TagPlayer) => p.tail || p.carried > 0 || p.gold;
/** 더 들 수 있는 칸 */
export const room = (p: TagPlayer) => R.carryMax - p.carried - (p.gold ? 1 : 0);
/** 든 꼬리 칸(황금 포함) */
export const held = (p: TagPlayer) => p.carried + (p.gold ? 1 : 0);
/** 판 끝 전국 고양이 성장 몫: 두 팀 점수 합, 이긴 팀 몫은 winMul 배(비기면 둘 다 1배) */
export const nationalGain = (score: readonly [number, number]) =>
  score[0] * (score[0] > score[1] ? R.winMul : 1) + score[1] * (score[1] > score[0] ? R.winMul : 1);
/** 지금 최고 속도(m/초): 든 꼬리마다 느려짐 · 꼬리가 없으면 빨라짐 */
export function speedOf(p: TagPlayer) {
  return R.moveSpeed * p.speedMul * (1 - R.carrySlow * held(p)) * (p.tail ? 1 : 1 + R.bareFast);
}
/** 덮치기·점프를 할 수 있는 상태인가(구르기·헛디딤·덮치기 중이 아님) */
export const free = (p: TagPlayer) => p.tumbleT <= 0 && p.lunge === 0;
/** 꼬리를 넘기는 자리 가운데 = 가운데 고양이 얼굴 앞(두 팀 같은 곳. 팀 인자는 나중에 층마다 다를 수 있어 남김) */
export const homeOf = (_t: TeamId) => TAIL_CAT.face;
/** 고양이 앞자리(진치기 구역) 안인가 */
export const inFront = (p: { x: number; z: number }, pad = 0) => hyp(p.x - TAIL_CAT.face.x, p.z - TAIL_CAT.face.z) < R.pawR + pad;

/** 처음 자리: 자기 팀 끝(서·동) 단 앞에 줄지어(사람은 맨 앞 가운데). 인원 n 은 두 팀 합(짝수로 맞춤) */
export function newWorld(n: number, humanTeam: TeamId | -1): TagWorld {
  const per = Math.max(1, Math.round(n / 2)), players: TagPlayer[] = [];
  for (let t = 0 as TeamId; t <= 1; t = (t + 1) as TeamId) {
    for (let i = 0; i < per; i++) {
      const p: TagPlayer = { id: players.length, team: t, human: humanTeam === t && i === 0, x: 0, z: 0, vx: 0, vz: 0, yaw: 0, tailYaw: 0, ix: 0, iz: 0,
        tail: true, regrowT: 0, carried: 0, gold: false, lunge: 0, lungeT: 0, ldx: 0, ldz: 1, lungeCd: 0, jumpT: -1, jumpCd: 0, safeT: 0, tumbleT: 0,
        speedMul: humanTeam === t && i === 0 ? 1 : R.ai.speedMul, steals: 0, delivers: 0, lost: 0, campT: 0 };
      spawnAt(p, i, per);
      players.push(p);
    }
  }
  return { players, left: R.roundSec, score: [0, 0], drops: [], goldState: 0, paw: { warn: 0, cd: 0 }, events: [], step: 0 };
}

/** 같은 선수로 새 판(한 판 더): 꼬리·기록·자리·시간을 처음으로 */
export function resetWorld(w: TagWorld) {
  const idx: [number, number] = [0, 0], per = Math.ceil(w.players.length / 2);
  for (const p of w.players) {
    Object.assign(p, { tail: true, regrowT: 0, carried: 0, gold: false, lunge: 0, lungeT: 0, lungeCd: 0, jumpT: -1, jumpCd: 0, safeT: 0, tumbleT: 0, steals: 0, delivers: 0, lost: 0, campT: 0 });
    spawnAt(p, idx[p.team]++, per);
  }
  w.left = R.roundSec; w.score = [0, 0]; w.drops.length = 0; w.goldState = 0; w.events.length = 0;
  w.paw.warn = 0; w.paw.cd = 0;
}

/** i 번째(팀 안 순서) 시작 자리: 마을 서(팀 0)·동(팀 1)쪽, 고양이와 같은 줄(z)에서 가운데를 보고 줄지어(한 줄 최대 6명, 가운데부터 좌우로) */
export function spawnAt(p: TagPlayer, i: number, per: number) {
  const side = TEAM_POINTS[p.team].side, cols = Math.min(6, Math.max(3, Math.ceil(per / 3)));
  const row = Math.floor(i / cols), c = i % cols, lane = (c % 2 === 0 ? 1 : -1) * Math.ceil(c / 2) + (cols % 2 === 0 ? 0.5 : 0);
  p.x = side * (R.startX + row * R.startGap); p.z = TAIL_CAT.body.z + lane * R.startGap;
  p.yaw = p.tailYaw = Math.atan2(-side, 0);
  p.vx = p.vz = 0; p.ix = p.iz = 0;
}

/** 덮치기 방향 도움: 앞 ±aimCone 안, 닿을 수 있는 거리의 상대 꼬리 중 가장 가까운 사람(없으면 null). 화면은 이 사람 꼬리를 빛나게 */
export function aimTarget(w: TagWorld, p: TagPlayer): TagPlayer | null {
  const reach = R.lungeDist + R.grabR + R.handFwd, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), tip = { x: 0, z: 0 };
  let best: TagPlayer | null = null, bd = Infinity;
  for (const v of w.players) {
    if (v.team === p.team || !hasLoot(v) || isSafe(v)) continue;
    tailTip(v, tip);
    const dx = tip.x - p.x, dz = tip.z - p.z, d = hyp(dx, dz);
    if (d > reach || d < 1e-3) continue;
    const cos = (dx * fx + dz * fz) / d;
    if (cos < Math.cos(R.aimCone)) continue;
    if (d < bd) { bd = d; best = v; }
  }
  return best;
}

/** 덮치기 시작(되면 true). 방향 = 도움 대상 꼬리 쪽, 없으면 바라보는 쪽 */
export function startLunge(w: TagWorld, p: TagPlayer): boolean {
  if (!free(p) || p.lungeCd > 0 || w.left <= 0) return false;
  const t = aimTarget(w, p);
  if (t) { const tip = tailTip(t), dx = tip.x - p.x, dz = tip.z - p.z, d = hyp(dx, dz) || 1; p.ldx = dx / d; p.ldz = dz / d; }
  else { p.ldx = Math.sin(p.yaw); p.ldz = Math.cos(p.yaw); }
  p.lunge = 1; p.lungeT = 0; p.lungeCd = R.lungeCd + R.lungeWind + R.lungeDash;
  w.events.push({ k: 'lunge', p: p.id });
  return true;
}

/** 점프(되면 true) */
export function startJump(w: TagWorld, p: TagPlayer): boolean {
  if (!free(p) || p.jumpCd > 0 || p.jumpT >= 0 || w.left <= 0) return false;
  p.jumpT = 0; p.jumpCd = R.jumpCd;
  w.events.push({ k: 'jump', p: p.id });
  return true;
}

/** thief 가 victim 의 꼬리를 낚아챌 수 있나(돌진 중 손 ~ 꼬리 끝 거리) */
export function canGrab(thief: TagPlayer, v: TagPlayer): boolean {
  if (v.team === thief.team || thief.lunge !== 2 || !hasLoot(v) || isSafe(v) || room(thief) <= 0) return false;
  const h = handPoint(thief), t = tailTip(v);
  return hyp(h.x - t.x, h.z - t.z) < R.grabR;
}

/** 뺏기: 황금 → 든 꼬리 → 내 꼬리 순. 뺏은 사람 무적, 뺏긴 사람 보호 + 앞으로 튕김 */
export function steal(w: TagWorld, thief: TagPlayer, v: TagPlayer) {
  let what: 'own' | 'carried' | 'gold';
  if (v.gold) { v.gold = false; thief.gold = true; what = 'gold'; }
  else if (v.carried > 0) { v.carried--; thief.carried++; what = 'carried'; }
  else { v.tail = false; v.regrowT = R.regrow; thief.carried++; what = 'own'; }
  thief.steals++; v.lost++;
  thief.safeT = R.thiefSafe; thief.lunge = 0; thief.lungeT = 0; thief.vx *= 0.4; thief.vz *= 0.4;
  v.safeT = R.victimSafe;
  v.vx += Math.sin(v.yaw) * R.knock; v.vz += Math.cos(v.yaw) * R.knock;
  w.events.push({ k: 'steal', p: thief.id, v: v.id, what });
}

/** 구르기(앞발 톡에 맞음): 든 꼬리·황금을 둘레에 떨어뜨림, 고양이 반대쪽으로 밀림 */
export function tumble(w: TagWorld, p: TagPlayer, awayX: number, awayZ: number) {
  const n = p.carried + (p.gold ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(awayX, awayZ) + (i - (n - 1) / 2) * 0.9, gold = p.gold && i === n - 1;
    w.drops.push({ x: p.x, z: p.z, vx: Math.sin(a) * 5, vz: Math.cos(a) * 5, life: gold ? Infinity : R.dropLife, gold, r: R.pickR, team: gold ? -1 : p.team === 0 ? 1 : 0 });
  }
  if (n) w.events.push({ k: 'drop', p: p.id, n });
  p.carried = 0; p.gold = false; p.lunge = 0; p.tumbleT = R.tumble; p.campT = 0;
  p.vx = awayX * 7; p.vz = awayZ * 7;
}

function moveOne(w: TagWorld, p: TagPlayer, dt: number) {
  const k = 1 - Math.exp(-dt / R.accelSec);
  if (p.tumbleT > 0) { p.vx *= Math.exp(-dt * 3); p.vz *= Math.exp(-dt * 3); }
  else if (p.lunge === 1) { // 예비: 웅크리며 조금 느려짐, 방향은 돌진 쪽
    p.vx *= Math.exp(-dt * 6); p.vz *= Math.exp(-dt * 6); p.lungeT += dt;
    if (p.lungeT >= R.lungeWind) { p.lunge = 2; p.lungeT = 0; }
  } else if (p.lunge === 2) {
    const s = R.lungeDist / R.lungeDash; p.vx = p.ldx * s; p.vz = p.ldz * s; p.lungeT += dt;
    if (p.lungeT >= R.lungeDash) { p.lunge = 3; p.lungeT = 0; p.vx *= 0.35; p.vz *= 0.35; w.events.push({ k: 'miss', p: p.id }); }
  } else if (p.lunge === 3) {
    p.vx *= Math.exp(-dt * 8); p.vz *= Math.exp(-dt * 8); p.lungeT += dt;
    if (p.lungeT >= R.missStun) p.lunge = 0;
  } else {
    const il = hyp(p.ix, p.iz), s = speedOf(p) * Math.min(1, il) / (il || 1);
    p.vx += (p.ix * s - p.vx) * k; p.vz += (p.iz * s - p.vz) * k;
  }
  // 몸 방향: 덮치기 중엔 돌진 쪽, 아니면 움직이는 쪽으로 부드럽게. 꼬리는 몸을 늦게 따라옴
  if (p.tumbleT <= 0) {
    const aim = p.lunge === 1 || p.lunge === 2 ? Math.atan2(p.ldx, p.ldz) : hyp(p.ix, p.iz) > 0.05 ? Math.atan2(p.ix, p.iz) : p.yaw;
    const turn = p.lunge === 1 || p.lunge === 2 ? 30 : R.turnK;
    p.yaw += ang(aim, p.yaw) * (1 - Math.exp(-turn * dt));
  }
  p.tailYaw += ang(p.yaw, p.tailYaw) * (1 - Math.exp(-R.tailLag * dt));
  p.x += p.vx * dt; p.z += p.vz * dt;
}

/** 한 걸음(dt 초). 판이 끝났으면(left ≤ 0) 움직이기만 한다 */
export function stepWorld(w: TagWorld, dt: number, collide: Collide) {
  w.step++;
  const P = w.step % 2 ? w.players : [...w.players].reverse(), live = w.left > 0; // 판정 차례: 걸음마다 앞뒤를 바꿈(두 팀 공평)
  if (live) w.left = Math.max(0, w.left - dt);
  for (const p of P) {
    p.lungeCd = Math.max(0, p.lungeCd - dt); p.jumpCd = Math.max(0, p.jumpCd - dt); p.safeT = Math.max(0, p.safeT - dt);
    if (p.tumbleT > 0) p.tumbleT = Math.max(0, p.tumbleT - dt);
    if (p.jumpT >= 0) { p.jumpT += dt; if (p.jumpT >= R.jumpSec) p.jumpT = -1; }
    if (!p.tail) { p.regrowT -= dt; if (p.regrowT <= 0) { p.tail = true; w.events.push({ k: 'regrow', p: p.id }); } }
    if (!live) { p.ix = p.iz = 0; if (p.lunge) p.lunge = 0; }
    moveOne(w, p, dt);
  }
  // 몸끼리 못 뚫음(반씩 밀어냄)
  const min = R.bodyR * 2;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const a = P[i], b = P[j], dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz);
    if (d < min && d > 1e-4) { const m = (min - d) / 2 / d; a.x -= dx * m; a.z -= dz * m; b.x += dx * m; b.z += dz * m; }
  }
  for (const p of P) collide(p, R.bodyR);
  if (!live) return;

  // 덮치기 판정(돌진 중, 한 번에 하나)
  for (const p of P) if (p.lunge === 2) for (const v of P) if (canGrab(p, v)) { steal(w, p, v); break; }

  // 고양이 앞이면 저절로 넘김
  for (const p of P) {
    if (!p.carried && !p.gold) continue;
    const h = homeOf(p.team);
    if (p.tumbleT > 0 || hyp(p.x - h.x, p.z - h.z) > R.deliverR) continue;
    const n = p.carried + (p.gold ? 1 : 0);
    w.score[p.team] += p.carried + (p.gold ? R.goldScore : 0); p.delivers += n;
    w.events.push({ k: 'deliver', p: p.id, n, gold: p.gold, team: p.team });
    if (p.gold) w.goldState = 2;
    p.carried = 0; p.gold = false;
  }

  // 떨어진 꼬리: 미끄러지다 섬 · 가까운 사람이 주움 · 오래되면 사라짐(황금은 안 사라짐)
  for (let i = w.drops.length - 1; i >= 0; i--) {
    const d = w.drops[i];
    d.x += d.vx * dt; d.z += d.vz * dt; d.vx *= Math.exp(-dt * 4); d.vz *= Math.exp(-dt * 4);
    if (d.vx * d.vx + d.vz * d.vz > 0.01) collide(d, 0.2);
    d.life -= dt;
    let who: TagPlayer | null = null, bd = d.r;
    for (const p of P) { const dd = hyp(p.x - d.x, p.z - d.z); if (dd < bd && p.tumbleT <= 0 && room(p) > 0) { bd = dd; who = p; } }
    if (who) { if (d.gold) who.gold = true; else who.carried++; w.events.push({ k: 'pick', p: who.id, gold: d.gold }); w.drops.splice(i, 1); }
    else if (d.life <= 0) w.drops.splice(i, 1);
  }

  // 황금 꼬리: 남은 시간이 goldAt 이 되면 분수에
  if (w.goldState === 0 && w.left <= R.goldAt) {
    w.goldState = 1; w.drops.push({ x: R.goldSpot.x, z: R.goldSpot.z, vx: 0, vz: 0, life: Infinity, gold: true, r: R.goldPickR, team: -1 });
    w.events.push({ k: 'goldSpawn' });
  }

  // 고양이 앞 진치기: 꼬리를 안 든 채(내 꼬리는 못 넘기므로 안 침) 앞자리에 pawDwell 넘게 머물면 신호 → pawWarn 뒤 톡.
  // 톡은 그때 구역 안에서 pawDwell 넘게 머문 사람만 맞음(신호 뒤에 막 들어온 사람·뜬 사람은 안 맞음). 맞으면 고양이 몸 반대쪽으로 구름
  const c = w.paw, B = TAIL_CAT.body;
  // 진치기 = 빈손으로 앞자리에 '서서'(느리게) 머묾 + 상대 운반자가 다가오는 중(campNear 안). 지나가거나 쫓는 중이면 안 셈 → 판마다 몇 번만
  const camping = (p: TagPlayer) => p.tumbleT <= 0 && held(p) === 0 && inFront(p) && hyp(p.vx, p.vz) < R.campSpeed;
  const F = TAIL_CAT.face, coming = [false, false];
  for (const p of P) if (held(p) > 0 && hyp(p.x - F.x, p.z - F.z) < R.campNear) coming[p.team] = true;
  for (const p of P) p.campT = camping(p) && coming[p.team === 0 ? 1 : 0] ? p.campT + dt : Math.max(0, p.campT - dt * 2);
  if (c.warn > 0) {
    c.warn -= dt;
    if (c.warn <= 0) {
      const hit: number[] = [];
      for (const p of P) if (camping(p) && p.jumpT < 0 && p.campT >= R.pawDwell) {
        const dx = p.x - B.x, dz = p.z - B.z, d = hyp(dx, dz) || 1;
        tumble(w, p, dx / d, dz / d); hit.push(p.id);
      }
      c.cd = R.pawCd;
      w.events.push({ k: 'paw', hit });
    }
  } else {
    c.cd = Math.max(0, c.cd - dt);
    if (c.cd <= 0 && P.some((p) => p.campT >= R.pawDwell)) { c.warn = R.pawWarn; w.events.push({ k: 'pawWarn' }); }
  }
}

/** 결과: 이긴 팀(-1 = 비김) · 가장 많이 뺏은 사람 · 가장 많이 갖다 준 사람(같으면 먼저 나온 사람, 0 이면 -1) */
export function tagResult(w: TagWorld) {
  const win: TeamId | -1 = w.score[0] > w.score[1] ? 0 : w.score[1] > w.score[0] ? 1 : -1;
  const top = (f: (p: TagPlayer) => number) => w.players.reduce((b, p) => (f(p) > (b < 0 ? 0 : f(w.players[b])) ? p.id : b), -1);
  return { win, topSteal: top((p) => p.steals), topDeliver: top((p) => p.delivers) };
}
