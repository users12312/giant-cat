// 혼자 모드 NPC 캐릭터(사람이 몰린 느낌·성능 확인용, 모양은 src/miner/avatar.ts 가 고름). 한 맵 대결: 반은 주황(팀 0), 반은 파랑(팀 1) — 팀 색 털 얼룩, 자기 팀 냥님에게 츄르를 던진다.
// 한 바퀴: 광산(굴 길목을 따라) → 진상품 가게(가운데) → 우리 쪽 집사 옷장(정장) → 우리 냥님 얼굴 앞(던지기) → (반복).
// 마을 안 길은 서버 AI 와 같은 길 그래프(shared/aiBrain.ts route: 가게 사이 샛길 x ±7.5 등)를 따라간다.
// 광산은 직선으로 가면 벽을 뚫으므로: 입구 바깥 앞 → 입구 → 갱도 끝 → 광석 옆. 돌아올 때는 거꾸로.
import * as THREE from 'three';
import type { Miner } from '../src/miner/miner';
import { createAvatar } from '../src/miner/avatar';
import type { MinerLod } from '../src/miner/lod';
import { MINE } from '../src/world/mine/index';
import { RULES } from '../shared/rules';
import { TEAM_POINTS, SHOPS, nearWardrobe, onPier, pondPush, POND } from '../shared/mapPoints';
import { PIER_DECK_Y } from '../src/world/town/pond';
import { route } from '../shared/aiBrain';
import type { TeamId } from '../shared/round';
import { trainWait } from '../shared/train';
import { veinChaser } from '../shared/vein';
import { EMOTE_LIST, EmoteId } from '../src/ui/emotes';
import { daisGroundY, type Blocker } from './mapWorld';
import type { MineArea } from './mapMine';
import { l2BagMax, l2Level, type L2Npc } from './loop2';
import type { BagOwner } from './loop2Bags';

type Step = 'toMine' | 'mine' | 'toShop' | 'shop' | 'toWard' | 'ward' | 'toCat' | 'throw';
const STEPS: Step[] = ['toMine', 'mine', 'toShop', 'shop', 'toWard', 'ward', 'toCat', 'throw'];
const STEPS_L2: Step[] = ['toMine', 'mine', 'toCat', 'throw']; // 새 한 바퀴(?loop=2): 광산 → 우리 냥님(짐 쏟기) → 광산
const MOVING = new Set<Step>(['toMine', 'toShop', 'toWard', 'toCat']);
const L2R = RULES.loop2;
interface Npc {
  m: Miner; pos: THREE.Vector3; target: THREE.Vector3; team: TeamId;
  route: THREE.Vector3[]; // 목표 가기 전에 차례로 거칠 길목 점(세계)
  step: Step; wait: number; speed: number;
  ore: number; face: number; inMine: boolean; // 캐는 광석 번호·그쪽 보는 방향·굴 안에 있나
  held: boolean; // 닫힌 건널목 앞에서 기다리는 중(기차가 꺼져 있으면 늘 false)
  vein: boolean; // 반짝 광맥으로 가는(캐는) 중: 더 오래·더 빨리 캔다
  stall: number; // 막혀서 거의 못 나아간 시간(초). 길게 막히면 그 점에 온 것으로 친다
  tossCd: number; // 던지기 동작 사이 쉬는 시간(츄르는 더 자주 날아가도 팔은 이 간격으로만 휘두름)
  // 새 한 바퀴(?loop=2)만: 등 짐 · 이번 판 캔 양 · 곡괭이 단계 · 짐이 이 비율이면 돌아감 · 광산에 있은 시간 · 다음 치기까지
  bag: number; mined: number; lvl: number; carry: number; mineT: number; swingT: number;
}

/** NPC 가 츄르를 던질 냥님(mapCats 슬롯): 조공 자리·몸 가운데 */
export interface NpcCat { face(): { x: number; z: number; r: number }; readonly center: THREE.Vector3 }

const _d = new THREE.Vector3();
const _l = { x: 0, z: 0 }, _f = { x: 0, z: 0 };

export function createNpcs(scene: THREE.Scene, count: number, minerScale: number,
  onThrow: (from: THREE.Vector3, team: TeamId) => void, area: MineArea,
  catOf: (t: TeamId) => NpcCat, // 팀 냥님(던질 자리·바라볼 곳)
  onEmote?: (owner: THREE.Object3D, id: EmoteId) => void, // 있으면 NPC 가 가끔 무작위 감정을 띄움
  lod?: MinerLod, // 있으면 거리별 단계(멀수록 단순 광부)로 그린다
  l2?: L2Npc) { // 있으면 새 한 바퀴(?loop=2): 진짜로 광석을 깎아 짐을 채우고 우리 냥님에게 한꺼번에 쏟는다(lab/loop2.ts)
  const mine = area.mine;
  const npcs: Npc[] = [];
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const v3 = (p: { x: number; z: number }) => new THREE.Vector3(p.x, 0, p.z);
  const SEQ = l2 ? STEPS_L2 : STEPS;
  const next = (s: Step) => SEQ[(SEQ.indexOf(s) + 1) % SEQ.length];

  /** 광산 로컬 점 → 세계 점 */
  const wp = (lx: number, lz: number) => { const w = area.toWorld(lx, lz); return new THREE.Vector3(w.x, 0, w.z); };
  const front = () => wp(rnd(-1.5, 1.5), 4); // 입구 바깥 앞 마당(AI 길 그래프 'front' 자리)
  const door = () => wp(0, 0); // 입구
  const tunnelEnd = () => wp(0, -36); // 갱도 끝(큰 동굴 어귀)
  /** 마을 안 from → to 길목 점들(끝 to 빼고) */
  const townRoute = (from: THREE.Vector3, to: THREE.Vector3) => route({ x: from.x, z: from.z }, { x: to.x, z: to.z }, Math.random, 0.8).slice(0, -1).map(v3);

  /** 광석 하나를 골라 목표(광석 옆 1.3m, 동굴 가운데 쪽)와 바라볼 방향을 정한다 */
  function chooseOre(n: Npc, want = -1) {
    n.ore = want >= 0 ? want : Math.floor(Math.random() * mine.oreSpots.length);
    if (l2 && want < 0) for (let k = 0; k < 6 && !l2.alive(n.ore); k++) n.ore = Math.floor(Math.random() * mine.oreSpots.length); // 살아 있는 광석을 먼저
    const p = mine.oreSpots[n.ore].pos;
    const dx = -p.x, dz = MINE.CZ - p.z, len = Math.hypot(dx, dz) || 1;
    n.target = wp(p.x + (dx / len) * 1.3, p.z + (dz / len) * 1.3);
    const o = wp(p.x, p.z);
    n.face = Math.atan2(o.x - n.target.x, o.z - n.target.z);
  }

  /** 마을 목표로 가는 길: 굴 안이면 먼저 굴을 나온다 */
  function goTown(n: Npc, to: THREE.Vector3) {
    n.target = to;
    const out = n.inMine ? [...area.path(n.pos, tunnelEnd()), tunnelEnd(), door(), front()] : []; // 깊은 방이면 방 가운데를 거쳐 나옴
    n.inMine = false;
    n.route = [...out, ...townRoute(out.length ? out[out.length - 1] : n.pos, to)];
  }

  function pick(n: Npc) {
    n.route = []; n.vein = false;
    const cat = catOf(n.team);
    if (n.step === 'toMine') { // 광산 갈 때는 광부복
      n.m.setOutfit('miner'); chooseOre(n);
      const f = front();
      n.route = [...townRoute(n.pos, f), f, door(), tunnelEnd(), ...area.path(tunnelEnd(), n.target)]; // 깊은 방이면 방 가운데를 거쳐 감
    } else if (n.step === 'toShop') {
      const c = SHOPS.snack.counter;
      goTown(n, new THREE.Vector3(c.x + rnd(-2, 2), 0, c.z + rnd(0, 2)));
    } else if (n.step === 'toWard') { // 우리 냥님 쪽(가까운) 옷장
      const f = cat.face(), c = nearWardrobe(f.x, f.z).counter;
      goTown(n, new THREE.Vector3(c.x + rnd(-1, 1), 0, c.z + rnd(0, 1)));
    } else if (n.step === 'ward') n.m.setOutfit('butler'); // 옷장에서 정장으로
    else if (n.step === 'toCat') {
      // 조공 자리 중 걷는 땅 쪽(냥님 몸 반대쪽) 반원: 앞으로 0~0.8r, 옆으로 ±0.7r
      const f = cat.face(), d = TEAM_POINTS[n.team].dir, a = rnd(0.1, 0.8) * f.r, b = rnd(-0.7, 0.7) * f.r;
      goTown(n, new THREE.Vector3(f.x + d.x * a + d.z * b, 0, f.z + d.z * a - d.x * b));
    }
  }

  /** 새 한 바퀴: 지금 광석이 깨졌으면 가까운(살아 있는) 광석으로 옮김. 없으면 false */
  function nearOre(n: Npc): boolean {
    let best = -1, bd = Infinity;
    for (let i = 0; i < mine.oreSpots.length; i++) {
      if (!l2!.alive(i)) continue;
      const w = area.toWorld(mine.oreSpots[i].pos.x, mine.oreSpots[i].pos.z), d = Math.hypot(w.x - n.pos.x, w.z - n.pos.z) * (0.7 + Math.random() * 0.6);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0 || bd > 30) return false;
    chooseOre(n, best); n.step = 'toMine'; n.route = area.path(n.pos, n.target);
    return true;
  }

  for (let i = 0; i < count; i++) {
    const team: TeamId = i % 2 === 0 ? 0 : 1, hat = RULES.duel.teamHat[team];
    const m = createAvatar(hat);
    m.root.scale.setScalar(minerScale);
    const sp = TEAM_POINTS[team].spawn;
    const pos = new THREE.Vector3(sp.x + rnd(-6, 6), 0, sp.z + rnd(-6, 10)); // 우리 팀 시작 자리 둘레
    scene.add(m.root);
    lod?.track(m, hat);
    const first = l2 ? 'toMine' : STEPS[Math.floor(Math.random() * STEPS.length)]; // 새 한 바퀴는 모두 광산부터(첫 짐)
    const n: Npc = { m, pos, target: pos.clone(), team, route: [], step: first, wait: rnd(0, 2), speed: rnd(7, 10), ore: 0, face: 0, inMine: false, held: false, vein: false, stall: 0, tossCd: 0,
      bag: 0, mined: 0, lvl: 1, carry: rnd(L2R.aiCarry[0], L2R.aiCarry[1]), mineT: 0, swingT: 0 };
    if (l2) m.setPickLevel?.(1);
    if (first === 'mine') { chooseOre(n); n.pos.copy(n.target); n.inMine = true; n.m.root.rotation.y = n.face; } // 처음부터 굴 안에서 캐는 중
    else { if (!MOVING.has(first)) n.step = STEPS[STEPS.indexOf(first) - 1]; pick(n); } // 서 있는 단계로 시작하면 그 자리로 가는 길부터
    if (!l2 && (first === 'ward' || first === 'toCat' || first === 'throw')) n.m.setOutfit('butler');
    npcs.push(n);
  }

  return {
    /** 시험용: NPC 자리와 건널목 앞에서 기다리는 중인지(tools/train-npc.mjs) */
    list: () => npcs.map((n) => ({ x: n.pos.x, z: n.pos.z, held: n.held, team: n.team, step: n.step, bag: n.bag, lvl: n.lvl })),
    /** 새 한 바퀴: 등 짐 그리기용(lab/loop2Bags.ts) */
    bagOwners: (): BagOwner[] => npcs.map((n) => ({ root: n.m.root, fill: () => n.bag / l2BagMax(n.lvl), moving: () => (MOVING.has(n.step) && !n.held ? 1 : 0) })),
    /** 반짝 광맥이 떴다(i = 광석 번호, -1 = 끝남): 번호로 정해 둔 약 1/3 만 하던 일을 접고 그 광석으로(서버 AI 와 같은 규칙) */
    setVein(i: number) {
      if (i < 0) return; // 끝나면 하던 대로 마저 캐고 떠남
      npcs.forEach((n, k) => {
        if (!veinChaser(k)) return;
        const inside = n.inMine && (n.step === 'mine' || n.step === 'toMine');
        n.step = 'toMine'; n.m.setOutfit('miner'); n.held = false;
        chooseOre(n, i);
        if (!inside) { const f = front(); n.route = [...townRoute(n.pos, f), f, door(), tunnelEnd(), ...area.path(tunnelEnd(), n.target)]; } else n.route = area.path(n.pos, n.target);
        n.vein = true;
      });
    },
    /** hide: 굴 안쪽을 안 그릴 때 굴 속 광부도 숨김 · far: lod 가 없을 때만, 이 거리보다 먼 광부는 안 그림(0 = 끔).
     *  trainNow = 기차 시계(ms). 주면 닫힌 건널목 앞에서 기다린다. more = 더 피할 막힘(냥님 몸 등) */
    update(dt: number, blockers: Blocker[], hide?: { cave: boolean; far: number; cam: THREE.Vector3 }, trainNow?: number, more?: Blocker[]) {
      for (const n of npcs) {
        if (MOVING.has(n.step)) {
          n.held = false;
          const last = n.route.length === 0;
          const goal = last ? n.target : n.route[0];
          _d.copy(goal).sub(n.pos); _d.y = 0;
          const dist = _d.length();
          const arrived = dist < (last ? 0.4 : 0.9) || n.stall > 1.2; // 막힘에 걸려 1.2초 넘게 못 가면 온 것으로
          if (arrived) n.stall = 0;
          if (arrived) {
            if (!last) n.route.shift();
            else {
              n.step = next(n.step); n.wait = n.step === 'mine' ? (n.vein ? rnd(6, 9) : rnd(2, 4)) : rnd(0.6, 1.5);
              if (n.step === 'mine') { n.inMine = true; n.m.root.rotation.y = n.face; n.swingT = rnd(0.1, 0.4); }
              if (n.step === 'ward') pick(n);
            }
          } else {
            _d.multiplyScalar(Math.min(dist, n.speed * dt) / dist);
            n.held = trainNow !== undefined && trainWait(trainNow, n.pos.x, n.pos.z, n.pos.x + _d.x, n.pos.z + _d.z, _f);
            if (n.held) n.m.root.rotation.y = Math.atan2(_f.x - n.pos.x, _f.z - n.pos.z); // 닫힌 건널목 앞에서 철길 쪽을 보며 기다림
            else {
              const want = _d.length(), ox = n.pos.x, oz = n.pos.z;
              n.pos.add(_d);
              n.m.root.rotation.y = Math.atan2(_d.x, _d.z);
              pushOut(n.pos, blockers, 0.5);
              if (more) pushOut(n.pos, more, 0.5);
              area.constrain(n.pos, 0.5); // 굴 벽·산·입구 소품(광산 로컬)
              n.stall = Math.hypot(n.pos.x - ox, n.pos.z - oz) < want * 0.3 ? n.stall + dt : 0;
            }
          }
          n.m.setWalk((arrived && last) || n.held ? 0 : 1.4);
        } else {
          n.m.setWalk(0);
          n.wait -= dt;
          if (l2) { // 새 한 바퀴: 진짜로 깎고 짐을 채움 → 짐이 차면(또는 오래 있으면) 냥님께, 냥님 앞에서는 한꺼번에 쏟음
            if (n.step === 'mine') {
              n.mineT += dt; n.swingT -= dt;
              const max = l2BagMax(n.lvl), done = n.bag >= n.carry * max || n.mineT > L2R.aiMineMaxSec;
              if (done) { n.step = 'toCat'; n.mineT = 0; pick(n); }
              else if (n.swingT <= 0) {
                if (!l2.alive(n.ore)) { if (!nearOre(n)) { n.step = 'toCat'; n.mineT = 0; pick(n); } }
                else {
                  n.swingT = rnd(L2R.aiSwingSec[0], L2R.aiSwingSec[1]);
                  const ore = n.ore, from = n.pos;
                  n.m.swing(() => {
                    const g = l2.hit(ore, n.lvl, from);
                    if (g <= 0) return;
                    n.bag += g; n.mined += g;
                    const lv = l2Level(n.mined);
                    if (lv !== n.lvl) { n.lvl = lv; n.m.setPickLevel?.(lv); }
                  }, 1.4);
                }
              }
            } else if (n.step === 'throw') {
              if (n.bag > 0) {
                const c = catOf(n.team).center, amount = n.bag;
                n.bag = 0; n.m.root.rotation.y = Math.atan2(c.x - n.pos.x, c.z - n.pos.z);
                n.m.toss(() => l2.feed(n.pos.clone(), n.team, amount), 1.2);
              }
              if (n.wait <= 0) { n.step = next(n.step); pick(n); }
            }
          } else {
          if (n.step === 'mine' && Math.random() < dt * (n.vein ? 3.2 : 1.6)) n.m.swing(undefined, n.vein ? 2 : 1); // 광맥에선 신바람처럼 빠르게
          n.tossCd -= dt;
          if (n.step === 'throw' && Math.random() < dt * 5) {
            const c = catOf(n.team).center;
            onThrow(n.pos, n.team); n.m.root.rotation.y = Math.atan2(c.x - n.pos.x, c.z - n.pos.z);
            if (n.tossCd <= 0) { n.m.toss(undefined, 1.3); n.tossCd = 0.5; }
          }
          if (n.wait <= 0) { n.step = STEPS[(STEPS.indexOf(n.step) + 1) % STEPS.length]; pick(n); }
          }
        }
        n.m.root.position.copy(n.pos);
        n.m.root.position.y = groundY(n.pos, area);
        if (hide) { // 안 보이는 광부는 그리지 않는다(굴 속 광부는 굴 안쪽을 끄면 같이 끔)
          const l = area.toLocal(n.pos.x, n.pos.z, _l);
          n.m.root.visible = !(hide.cave && area.mine.inside(l.x, l.z)) && !(!lod && hide.far > 0 && hide.cam.distanceToSquared(n.pos) > hide.far * hide.far);
        }
        if (n.m.root.visible) n.m.update(dt); // 안 보이면 뼈 동작 계산을 건너뜀(다시 보이면 이어서)
        // 감정: 매 프레임 dt/평균초 확률 → 한 명이 평균 npcAvgSec 초에 한 번
        if (onEmote && Math.random() < dt / RULES.emote.npcAvgSec) onEmote(n.m.root, EMOTE_LIST[Math.floor(Math.random() * EMOTE_LIST.length)].id);
      }
    },
  };
}

/** 원 모양 막힘에서 밀어내기 + 호수 물 위면 물가·나루 판자로(shared/mapPoints.ts pondPush, 서버 zoneOf 와 같은 물 모양) */
export function pushOut(p: THREE.Vector3, blockers: Blocker[], r: number) {
  for (const b of blockers) {
    const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), min = b.r + r;
    if (d < min && d > 1e-4) { p.x = b.x + (dx / d) * min; p.z = b.z + (dz / d) * min; }
  }
  pondPush(p, r * 0.5);
}

/** 맵 바닥 높이: 굴 안이면 굴 바닥(내리막), 나루 위면 판자 높이(뭍 쪽 끝 0.6m 는 비탈), 아니면 두 팀 냥님 돌 단·둘레 계단 높이(mapWorld daisGroundY), 그 밖 0 */
export function groundY(p: THREE.Vector3, area: MineArea) {
  const g = area.groundY(p.x, p.z);
  if (g !== null) return g;
  if (p.z > POND.z - POND.rz - 4 && onPier(p.x, p.z, -0.2)) return PIER_DECK_Y * THREE.MathUtils.clamp((p.z - POND.piers[0][1] + 0.5) / 0.9, 0, 1);
  return daisGroundY(p.x, p.z);
}
