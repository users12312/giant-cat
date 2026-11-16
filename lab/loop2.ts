// 새 한 바퀴 시제품(혼자 모드 ?loop=2). 온라인·서버는 안 건드린다. 숫자는 shared/rules.ts loop2 한 곳.
// ① 타이밍 캐기: 박자(beatSec)마다 고리가 과녁에 닿는 순간 누르면 '완벽'(크게 깎임·연속이면 점점 세짐), 빗나가도 약하게 캐짐, 꾹 누르면 박자마다 저절로(완벽보다 약함)
// ② 광석이 깨지면 값이 바로 '츄르 짐'으로 등에 쌓임(lab/loop2Bags.ts). 가득 차면 안내 + 화살표
// ③ 냥님 얼굴 앞 [먹이기] 한 번에 짐을 다 쏟음 → 츄르 줄지어 날아감 → 많을수록 꿀렁 크게·'+N' 크게
// ④ 곡괭이는 이번 판에 캔 양으로 저절로 진화(1~10단계, 모양 src/miner/pickLook.ts) ⑤ 성장 shared/growth.ts expGrowSize(150배까지)
// ⑥ 희귀(무지개) 광석 ⑦ AI 도 같은 흐름(lab/mapNpc.ts 의 l2 연결 = 아래 npc)
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { GROWTH, expGrowSize, expGrowFed, massFromSize, stageOfSize, type CatGrowthState } from '../shared/growth';
import type { TeamId } from '../shared/round';
import { STAGE_NAMES } from '../src/cat/stages';
import { uiSfx } from '../src/ui/soundBtn';
import { isPc } from '../src/ui/device';
import type { Miner } from '../src/miner/miner';
import type { ActView } from '../src/ui/actButton';
import { oreHp, type Zone } from './mapWorld';
import type { MineArea } from './mapMine';
import type { MapFeel } from './mapFeel';
import type { CatSlot } from './mapCats';
import { createL2Ui, toScreen, type Grade } from './loop2Ui';
import { createBags, type BagOwner } from './loop2Bags';
import { createL2Guide } from './loop2Guide';

const L2 = RULES.loop2;
const PICK_NAME = ['나무', '돌', '돌', '쇠', '쇠', '금', '금', '보석', '보석', '무지개'];
const SHAKE_SEC = 0.12; // 완벽 타격 흔들림 길이(연출 숫자)
const RAINBOW = [0xff6b8b, 0xffb34a, 0xffe45a, 0x6be38a, 0x5ac8ff, 0xb47cff];

/** 캔 양(누적) → 곡괭이 단계 1~10 */
export function l2Level(mined: number): number {
  let lv = 1;
  for (let i = 0; i < L2.pickAt.length; i++) if (mined >= L2.pickAt[i]) lv = i + 1;
  return lv;
}
export const l2Power = (lv: number) => L2.pickPower[Math.min(10, Math.max(1, lv)) - 1];
export const l2BagMax = (lv: number) => L2.bagMax[Math.min(10, Math.max(1, lv)) - 1];

/** mapNpc 가 AI 를 새 흐름으로 움직일 때 쓰는 연결 */
export interface L2Npc {
  /** i 번 광석이 지금 캘 수 있나 */
  alive(i: number): boolean;
  /** AI 가 i 번 광석을 침(단계 lv). 깨지면 짐에 들어갈 값, 아니면 0, 이미 없으면 -1 */
  hit(i: number, lv: number, from: THREE.Vector3): number;
  /** AI 가 팀 냥님에게 짐 amount 를 쏟음 */
  feed(from: THREE.Vector3, team: TeamId, amount: number): void;
}

export interface L2Ctx {
  scene: THREE.Scene; ui: HTMLElement; hud: HTMLElement; act: HTMLElement;
  me: Miner; pos: THREE.Vector3; area: MineArea; zones: Zone[];
  feel: MapFeel; toast(s: string): void;
  myTeam(): TeamId;
  catOf(t: TeamId): CatSlot | null;
  /** 팀 t 냥님에게 츄르 하나를 날림(food = 몸무게에 줄 양) */
  throwSnack(from: THREE.Vector3, mine: boolean, food: number, team: TeamId): void;
  /** 팀 인원(나 포함) */
  teamSize(t: TeamId): number;
  /** 몸을 이 방향(라디안)으로 */
  face(yaw: number): void;
  /** 내가 지금 움직이는 정도(0~1+) */
  moving(): number;
  /** NPC 짐(등에 쌓기용) */
  npcBags(): Iterable<BagOwner>;
  npcMax: number;
  minerScale: number;
  guide: boolean;
  /** 시험 주소: 처음 크기(우리·상대) · 곡괭이 단계(?size= · ?rsize= · ?pick=) */
  startSize: number; rivalStart: number; startPick: number;
}

export interface Loop2 {
  /** 광석 앞에서 누름(단추·F·클릭) */
  tap(z: Zone): void;
  /** 냥님 앞 [먹이기] */
  feed(): void;
  /** 날아간 츄르가 냥님 입에 닿음 */
  landed(team: TeamId, food: number, mine: boolean): void;
  /** 팀 냥님 성장 상태(옛 식 모양으로: currentSize 가 그대로 통함) */
  growth(team: TeamId): CatGrowthState;
  /** 행동 단추(냥님 앞) */
  feedView(): ActView;
  /** 광석 머리 위 고리 값 */
  tag(z: Zone): { hits: number; maxHits: number; value: number };
  readonly npc: L2Npc;
  /** 매 프레임(카메라가 정해진 뒤) */
  frame(dt: number, near: Zone | null, holding: boolean, camera: THREE.Camera): void;
  /** 완벽 타격 화면 흔들림(m). mapLab 이 카메라에 더한다 */
  readonly shake: THREE.Vector3;
  /** 시험 기록(?stats=1) */
  readonly log: { t0: number; stages: [TeamId, number, number][]; fed: [number, number]; lvl: number; mined: number };
}

export function createLoop2(c: L2Ctx): Loop2 {
  const sfx = uiSfx();
  let camRef: THREE.Camera | null = null; // 마지막 프레임 카메라('+N' 자리)
  const ui = createL2Ui(c.ui, c.hud, c.act);
  const ores = c.area.mine.ores;
  const zoneOf = new Map<number, Zone>();
  for (const z of c.zones) if (z.ore) zoneOf.set(z.ore.index, z);
  let bag = 0, mined: number = L2.pickAt[Math.min(10, Math.max(1, c.startPick)) - 1], lvl = l2Level(mined), streak = 0, comboMul = 1, usedBeat = -1, holdStart = -1, fullShown = false;
  const f0 = (s: number) => expGrowFed(s, L2.topSize, L2.fullFood, L2.gamma), my0 = c.myTeam();
  const fed: [number, number] = my0 === 0 ? [f0(c.startSize), f0(c.rivalStart)] : [f0(c.rivalStart), f0(c.startSize)];
  const g0 = (t: TeamId): CatGrowthState => { const s = expGrowSize(fed[t], L2.topSize, L2.fullFood, L2.gamma); return { mass: massFromSize(s), stageIndex: stageOfSize(s) }; };
  const growths: [CatGrowthState, CatGrowthState] = [g0(0), g0(1)];
  const log = { t0: performance.now() / 1000, stages: [] as [TeamId, number, number][], fed, lvl, mined };
  let pend = 0, pendN = 0; // 내가 먹인 츄르 중 아직 안 닿은 수 · 이번에 먹인 짐
  c.me.setPickLevel?.(lvl);
  const myBag: BagOwner = { root: c.me.root, fill: () => bag / l2BagMax(lvl), moving: c.moving };
  const bags = createBags(c.scene, c.npcMax + 1, c.minerScale);
  const owners = function* () { yield myBag; yield* c.npcBags(); };
  const guide = createL2Guide({ ui: c.ui, zones: c.zones, area: c.area, pos: c.pos, show: c.guide });
  const now = () => performance.now() / 1000;
  const oreY = (z: Zone) => c.area.groundY(z.pos.x, z.pos.z) ?? 0;
  const teamScale = (t: TeamId) => L2.baseTeam / Math.max(1, c.teamSize(t));
  const _p = new THREE.Vector3(), shake = new THREE.Vector3();
  let shakeT = 0, shakeAmp = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const kick = (amp: number) => { if (!calm) { shakeT = SHAKE_SEC; shakeAmp = amp; } };

  function rainbow(at: THREE.Vector3, n: number, size: number) { for (const col of RAINBOW) c.feel.fx.burst(at, col, n, 3.4, size); }

  function levelUp() {
    const nl = l2Level(mined);
    if (nl <= lvl) return;
    lvl = nl; log.lvl = lvl;
    c.me.setPickLevel?.(lvl);
    ui.banner('곡괭이 진화!', `${lvl}단계 · ${PICK_NAME[lvl - 1]} 곡괭이`);
    sfx.upgrade(); setTimeout(() => sfx.growth(Math.min(6, Math.ceil(lvl / 2))), 160);
    _p.copy(c.pos).setY(c.me.root.position.y + 1.1);
    c.feel.fx.burst(_p, 0xffe27a, 14, 3, 0.1); c.feel.fx.burst(_p, 0xffffff, 8, 2.2, 0.07);
    ui.flash();
  }

  function breakOre(z: Zone) {
    const ore = z.ore!;
    const rare = Math.random() < L2.rareChance;
    const raw = Math.round(L2.oreValue[ore.type] * l2Power(lvl) * (rare ? L2.rareMul : 1));
    const max = l2BagMax(lvl), add = rare ? raw : Math.max(0, Math.min(raw, max - bag)); // 희귀는 넘쳐도 들어감
    bag += add; mined += add; log.mined = mined;
    ore.respawn = RULES.town.ore.respawnSec; ores.setVisible(ore.index, false);
    c.feel.broke(z, add);
    if (rare) {
      _p.set(z.pos.x, oreY(z) + 0.8, z.pos.z); rainbow(_p, 5, 0.12);
      ui.banner('무지개 광석!', `츄르 ×${L2.rareMul} · +${add}`, 'rare');
      sfx.growth(5); setTimeout(() => sfx.upgrade(), 120);
    }
    levelUp();
    if (bag >= l2BagMax(lvl) && !fullShown) { fullShown = true; ui.banner('가득!', '냥님께 먹이러 가요'); sfx.tick(0.8); }
  }

  function strike(z: Zone, g: Grade) {
    if (g === 'perfect') { streak++; comboMul = Math.min(L2.comboMax, 1 + (streak - 1) * L2.comboStep); }
    else if (g !== 'good') { streak = 0; comboMul = 1; }
    const dmg = l2Power(lvl) * L2.hitMul[g] * (g === 'perfect' ? comboMul : 1);
    c.face(Math.atan2(z.pos.x - c.pos.x, z.pos.z - c.pos.z));
    ui.grade(g, comboMul);
    c.me.swing(() => {
      const ore = z.ore;
      if (!ore || ore.respawn > 0) return; // 그사이 AI 가 깼다
      ore.hp -= dmg / L2.oreHpMul;
      c.feel.hit(z);
      if (g === 'perfect') { // 완벽: 금빛 불꽃 + 높은 '딩'(연속일수록 높게)
        _p.set(z.pos.x, oreY(z) + 0.7, z.pos.z);
        c.feel.fx.burst(_p, 0xffd34a, 6 + Math.round(comboMul * 3), 3.2, 0.09);
        sfx.tick(1.5 + (comboMul - 1) * 0.5, 1.4); kick(0.07 + 0.03 * comboMul);
        if (!isPc()) navigator.vibrate?.(22);
      }
      if (ore.hp <= 0) breakOre(z);
    }, L2.swingRate);
  }

  function tap(z: Zone) {
    if (!z.ore || z.ore.respawn > 0) return;
    if (bag >= l2BagMax(lvl)) { c.toast('짐이 가득! 냥님께 먹이러 가요'); guide.full(true); return; }
    const t = now(), k = Math.round(t / L2.beatSec), off = Math.abs(t - k * L2.beatSec);
    if (k === usedBeat) return; // 박자 하나에 한 번
    usedBeat = k;
    strike(z, off <= L2.perfectSec ? 'perfect' : off <= L2.goodSec ? 'good' : 'miss');
  }

  function stageNote(team: TeamId, st: number) {
    const s = GROWTH.stageSizes[st];
    log.stages.push([team, s, Math.round(now() - log.t0)]);
    if (team !== c.myTeam()) { if (s >= 3) c.toast(`상대 냥님 ${s}배!`); return; }
    const big = s === 3 || s >= 12;
    ui.banner(`냥님 ${s}배!`, STAGE_NAMES[st], 'cat');
    sfx.growth(Math.min(6, st));
    if (big) { ui.flash(); c.catOf(team)?.gulp(1.2, true); }
  }

  function grow(team: TeamId) {
    const size = expGrowSize(fed[team], L2.topSize, L2.fullFood, L2.gamma);
    const g = growths[team], st = Math.max(g.stageIndex, stageOfSize(size));
    for (let i = g.stageIndex + 1; i <= st; i++) stageNote(team, i);
    growths[team] = { mass: massFromSize(size), stageIndex: st };
  }

  const npc: L2Npc = {
    alive: (i) => { const z = zoneOf.get(i); return !!z?.ore && z.ore.respawn <= 0; },
    hit(i, lv, from) {
      const z = zoneOf.get(i), ore = z?.ore;
      if (!z || !ore || ore.respawn > 0) return -1;
      ore.hp -= (l2Power(lv) * L2.aiHitMul) / L2.oreHpMul;
      const near = from.distanceToSquared(c.pos) < 196; // 14m 안이면 조각만(소리·떨림은 내 것만)
      if (ore.hp > 0) return 0;
      const rare = Math.random() < L2.rareChance;
      ore.respawn = RULES.town.ore.respawnSec; ores.setVisible(i, false);
      if (near) { c.feel.fx.broke(z, 1); if (rare) { _p.set(z.pos.x, oreY(z) + 0.8, z.pos.z); rainbow(_p, 2, 0.08); } }
      return Math.round(L2.oreValue[ore.type] * l2Power(lv) * (rare ? L2.rareMul : 1));
    },
    feed(from, team, amount) {
      if (amount <= 0) return;
      const k = Math.min(8, Math.max(2, Math.round(2 + amount / 10))), food = (amount * teamScale(team)) / k;
      for (let i = 0; i < k; i++) setTimeout(() => c.throwSnack(from, false, food, team), i * 70);
    },
  };

  return {
    tap,
    feed() {
      if (bag <= 0) { c.toast('짐이 비었어요 · 광산에서 캐 와요'); return; }
      const n = bag, team = c.myTeam(), k = Math.min(L2.feedSnacksMax, Math.max(3, Math.round(n / 6)));
      const food = (n * teamScale(team)) / k;
      bag = 0; fullShown = false; pend += k; pendN = n;
      guide.fed(); guide.full(false);
      const from = c.pos.clone();
      c.me.toss(() => { for (let i = 0; i < k; i++) setTimeout(() => c.throwSnack(from, true, food, team), i * 55); });
      const cat = c.catOf(team);
      const at = cat && camRef ? toScreen(cat.head.clone().setY(cat.head.y + 0.4), camRef) : null;
      ui.big(`+${n}`, Math.min(innerWidth - 70, Math.max(70, at?.x ?? innerWidth / 2)), Math.min(innerHeight * 0.6, Math.max(170, at?.y ?? innerHeight * 0.35)));
      sfx.throwTreat();
    },
    landed(team, food, mine) {
      fed[team] += food;
      grow(team);
      if (mine && team === c.myTeam() && pend > 0 && --pend === 0) { // 마지막 츄르가 닿음: 많이 가져올수록 크게 꿀렁 + 기분 좋은 소리
        const cat = c.catOf(team), p = Math.min(1, pendN / 60);
        cat?.gulp(0.6 + p * 1.4, true);
        sfx.gulp(1, 0.9 - p * 0.2); setTimeout(() => sfx.catVoice('trill', 0.9, 1) || sfx.meow(0.6), 180);
        if (cat) { _p.copy(cat.head).setY(cat.head.y + 0.3); c.feel.fx.burst(_p, 0xff9ab8, 6 + Math.round(p * 14), 2.6, 0.12 * Math.min(3, Math.sqrt(cat.size))); }
      }
    },
    growth: (t) => growths[t],
    feedView: () => (bag > 0 ? { label: '먹이기', sub: `츄르 ${bag}` } : { label: '먹이기', sub: '짐이 비었어요', off: true }),
    tag(z) {
      const o = z.ore!, p = l2Power(lvl) * L2.hitMul.good;
      return { hits: Math.ceil((Math.max(0, o.hp) * L2.oreHpMul) / p), maxHits: Math.ceil((oreHp(o.type) * L2.oreHpMul) / p), value: Math.round(L2.oreValue[o.type] * l2Power(lvl)) };
    },
    npc,
    shake,
    frame(dt, near, holding, camera) {
      camRef = camera;
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); const a = shakeAmp * (shakeT / SHAKE_SEC); shake.set((Math.random() * 2 - 1) * a, (Math.random() * 2 - 1) * a, (Math.random() * 2 - 1) * a); } else shake.set(0, 0, 0);
      const t = now(), onOre = near?.kind === 'ore' && !!near.ore && near.ore.respawn <= 0;
      // 꾹 누르기: holdAfterSec 넘게 누르고 있으면 박자를 넘을 때마다 저절로 한 번(완벽보다 약하게)
      if (holding && onOre) {
        if (holdStart < 0) holdStart = t;
        const k = Math.floor(t / L2.beatSec);
        if (k * L2.beatSec > holdStart + L2.holdAfterSec && k !== usedBeat && t - k * L2.beatSec < 0.12 && bag < l2BagMax(lvl)) { usedBeat = k; strike(near!, 'hold'); }
      } else holdStart = -1;
      // 고리: 박자 안 위치(0 → 1 에서 과녁)
      const k = (t / L2.beatSec) % 1;
      let at: { x: number; y: number } | null = null;
      if (onOre && bag < l2BagMax(lvl)) { _p.set(near!.pos.x, oreY(near!) + 0.55, near!.pos.z); at = toScreen(_p, camera); }
      ui.ring(k, at, !!at && !isPc());
      const nx = lvl < 10 ? L2.pickAt[lvl] : null, pv = L2.pickAt[lvl - 1];
      ui.hud(bag, l2BagMax(lvl), lvl, nx === null ? 1 : (mined - pv) / (nx - pv), nx === null ? null : Math.max(0, nx - mined));
      ui.update(dt);
      bags.update(dt, owners(), camera.position);
      guide.update(dt, camera, bag, l2BagMax(lvl), c.catOf(c.myTeam()));
    },
    log,
  };
}
