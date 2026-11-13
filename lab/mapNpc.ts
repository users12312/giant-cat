// 맵 시험용 NPC 광부: 광산(굴 길목을 따라) → 진상품 가게 → 냥님 앞 → (반복). 사람이 몰린 느낌·성능 확인용.
// 광산 갈 때는 직선으로 가면 벽을 뚫으므로: 입구 바깥 앞 → 입구 → 갱도 끝 → 광석 옆. 돌아올 때는 거꾸로.
import * as THREE from 'three';
import { createMiner, Miner } from '../src/miner/miner';
import type { MinerLod } from '../src/miner/lod';
import { MINE } from '../src/world/mine/index';
import { RULES } from '../shared/rules';
import { trainWait } from '../shared/train';
import { veinChaser } from '../shared/vein';
import { EMOTE_LIST, EmoteId } from '../src/ui/emotes';
import { MAP, Zone, Blocker } from './mapWorld';
import type { MineArea } from './mapMine';

type Step = 'toMine' | 'mine' | 'toShop' | 'shop' | 'toCat' | 'throw';
interface Npc {
  m: Miner; pos: THREE.Vector3; target: THREE.Vector3;
  route: THREE.Vector3[]; // 목표 가기 전에 차례로 거칠 길목 점(세계)
  step: Step; wait: number; speed: number;
  ore: number; face: number; inMine: boolean; // 캐는 광석 번호·그쪽 보는 방향·굴 안에 있나
  held: boolean; // 닫힌 건널목 앞에서 기다리는 중
  vein: boolean; // 반짝 광맥으로 가는(캐는) 중: 더 오래·더 빨리 캔다
}

const HATS = [0xf0b030, 0x7fc4ff, 0xff8fa3, 0x9be08a, 0xffa85c, 0xc9a2ff];
const _d = new THREE.Vector3();
const _l = { x: 0, z: 0 }, _f = { x: 0, z: 0 };

export function createNpcs(scene: THREE.Scene, count: number, zones: Zone[], minerScale: number,
  onThrow: (from: THREE.Vector3) => void, area: MineArea,
  onEmote?: (owner: THREE.Object3D, id: EmoteId) => void, // 있으면 NPC 가 가끔 무작위 감정을 띄움
  lod?: MinerLod) { // 있으면 거리별 단계(멀수록 단순 광부)로 그린다
  const mine = area.mine;
  const shop = zones.find((z) => z.kind === 'snack')!;
  const cat = zones.find((z) => z.kind === 'cat')!;
  const npcs: Npc[] = [];
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const jitter = (p: THREE.Vector3, r: number) => p.clone().add(new THREE.Vector3(rnd(-r, r), 0, rnd(-r, r)));
  const steps: Step[] = ['toMine', 'mine', 'toShop', 'shop', 'toCat', 'throw'];

  /** 광산 로컬 점 → 세계 점 */
  const wp = (lx: number, lz: number) => { const w = area.toWorld(lx, lz); return new THREE.Vector3(w.x, 0, w.z); };
  const front = () => wp(rnd(0, 1.5), 9.5); // 입구 바깥 앞, 광산 건널목 마을 쪽(레일 쪽 광차를 피해 오른쪽)
  const door = () => wp(0, 0); // 입구
  const tunnelEnd = () => wp(0, -36); // 갱도 끝(큰 동굴 어귀)

  /** 광석 하나를 골라 목표(광석 옆 1.3m, 동굴 가운데 쪽)와 바라볼 방향을 정한다 */
  function chooseOre(n: Npc, want = -1) {
    n.ore = want >= 0 ? want : Math.floor(Math.random() * mine.oreSpots.length);
    const p = mine.oreSpots[n.ore].pos;
    const dx = -p.x, dz = MINE.CZ - p.z, len = Math.hypot(dx, dz) || 1;
    n.target = wp(p.x + (dx / len) * 1.3, p.z + (dz / len) * 1.3);
    const o = wp(p.x, p.z);
    n.face = Math.atan2(o.x - n.target.x, o.z - n.target.z);
  }

  for (let i = 0; i < count; i++) {
    const m = createMiner(HATS[i % HATS.length]);
    m.root.scale.setScalar(minerScale);
    const pos = new THREE.Vector3(rnd(RULES.train.west + 5, RULES.train.east - 5), 0, rnd(-4 * 1.6, RULES.train.south - 5)); // 고리 선로 안쪽에서 시작
    scene.add(m.root);
    lod?.track(m, HATS[i % HATS.length]);
    const n: Npc = { m, pos, target: pos.clone(), route: [], step: steps[Math.floor(Math.random() * 6)], wait: rnd(0, 2), speed: rnd(7, 10), ore: 0, face: 0, inMine: false, held: false, vein: false };
    if (n.step === 'mine') { chooseOre(n); n.pos.copy(n.target); n.inMine = true; n.m.root.rotation.y = n.face; } // 처음부터 굴 안에서 캐는 중
    else pick(n);
    npcs.push(n);
  }

  function pick(n: Npc) {
    n.route = []; n.vein = false;
    // 옷: 냥님께 갈 때는 집사 정장, 광산 갈 때는 광부복(사람과 같은 규칙. 시험용이라 옷장은 안 들름)
    n.m.setOutfit(n.step === 'toCat' || n.step === 'throw' ? 'butler' : 'miner');
    if (n.step === 'toMine') { chooseOre(n); n.route = [front(), door(), tunnelEnd()]; }
    else if (n.step === 'toShop') {
      n.target = jitter(shop.pos, 2);
      if (n.inMine) { n.route = [tunnelEnd(), door(), front()]; n.inMine = false; } // 굴에서 나오는 길
    }
    else if (n.step === 'toCat') n.target = jitter(cat.pos, cat.r * 0.8);
  }

  return {
    /** hide: 굴 안쪽을 안 그릴 때 굴 속 광부도 숨김 · far: lod 가 없을 때만, 이 거리보다 먼 광부는 안 그림(0 = 끔) */
    /** 시험용: NPC 자리와 건널목 앞에서 기다리는 중인지(tools/train-npc.mjs) */
    list: () => npcs.map((n) => ({ x: n.pos.x, z: n.pos.z, held: n.held })),
    /** 반짝 광맥이 떴다(i = 광석 번호, -1 = 끝남): 번호로 정해 둔 약 1/3 만 하던 일을 접고 그 광석으로(서버 AI 와 같은 규칙) */
    setVein(i: number) {
      if (i < 0) return; // 끝나면 하던 대로 마저 캐고 떠남
      npcs.forEach((n, k) => {
        if (!veinChaser(k)) return;
        const inside = n.inMine && (n.step === 'mine' || n.step === 'toMine');
        n.step = 'toMine'; n.m.setOutfit('miner'); n.held = false;
        chooseOre(n, i);
        n.route = inside ? [] : [front(), door(), tunnelEnd()];
        n.vein = true;
      });
    },
    /** trainNow = 기차 시계(ms). 주면 닫힌 건널목 앞에서 기다린다 */
    update(dt: number, blockers: Blocker[], hide?: { cave: boolean; far: number; cam: THREE.Vector3 }, trainNow?: number) {
      for (const n of npcs) {
        const moving = n.step === 'toMine' || n.step === 'toShop' || n.step === 'toCat';
        if (moving) {
          n.held = false;
          const last = n.route.length === 0;
          const goal = last ? n.target : n.route[0];
          _d.copy(goal).sub(n.pos); _d.y = 0;
          const dist = _d.length();
          const arrived = dist < (last ? 0.4 : 0.8);
          if (arrived) {
            if (!last) n.route.shift();
            else {
              n.step = steps[(steps.indexOf(n.step) + 1) % 6]; n.wait = n.step === 'mine' ? (n.vein ? rnd(6, 9) : rnd(2, 4)) : rnd(0.6, 1.5);
              if (n.step === 'mine') { n.inMine = true; n.m.root.rotation.y = n.face; }
            }
          } else {
            _d.multiplyScalar(Math.min(dist, n.speed * dt) / dist);
            n.held = trainNow !== undefined && trainWait(trainNow, n.pos.x, n.pos.z, n.pos.x + _d.x, n.pos.z + _d.z, _f);
            if (n.held) n.m.root.rotation.y = Math.atan2(_f.x - n.pos.x, _f.z - n.pos.z); // 닫힌 건널목 앞에서 철길 쪽을 보며 기다림
            else {
              n.pos.add(_d);
              n.m.root.rotation.y = Math.atan2(_d.x, _d.z);
              pushOut(n.pos, blockers, 0.5);
              area.constrain(n.pos, 0.5); // 굴 벽·산·입구 소품(광산 로컬)
            }
          }
          n.m.setWalk((arrived && last) || n.held ? 0 : 1.4);
        } else {
          n.m.setWalk(0);
          n.wait -= dt;
          if (n.step === 'mine' && Math.random() < dt * (n.vein ? 3.2 : 1.6)) n.m.swing(undefined, n.vein ? 2 : 1); // 광맥에선 신바람처럼 빠르게
          if (n.step === 'throw' && Math.random() < dt * 5) { onThrow(n.pos); n.m.root.rotation.y = Math.atan2(MAP.catPos.x - n.pos.x, MAP.catPos.z - n.pos.z); }
          if (n.wait <= 0) { n.step = steps[(steps.indexOf(n.step) + 1) % 6]; pick(n); }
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

/** 원 모양 막힘에서 밀어내기 */
export function pushOut(p: THREE.Vector3, blockers: Blocker[], r: number) {
  for (const b of blockers) {
    const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), min = b.r + r;
    if (d < min && d > 1e-4) { p.x = b.x + (dx / d) * min; p.z = b.z + (dz / d) * min; }
  }
}

/** 맵 바닥 높이: 굴 안이면 굴 바닥(내리막), 아니면 앞마당 단 위 1.2, 그 밖 0 */
export function groundY(p: THREE.Vector3, area: MineArea) {
  const g = area.groundY(p.x, p.z);
  if (g !== null) return g;
  return Math.hypot(p.x - MAP.catPos.x, p.z - MAP.catPos.z) < MAP.daisR ? MAP.daisH : 0;
}
