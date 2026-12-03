// 말썽 게이지(11-26 사장님: 크기 게이지 대신) · 구간을 지나면 '쑥' 자라는 순간 · 필요 크기(못 넘기는 물건 붙박이 + 말풍선) · 가득('max').
// 게이지는 물건을 넘어뜨리고 깨고 먹은 점수만큼 참(물건 점수·필요 크기 = shared/rules/houseMission.ts items, 구간 길이 = grow.full — 단계마다 한 구간, 마지막 구간까지 차면 가득).
// 화면 막대는 구간을 이어 붙인 하나(total · marks): 거실 = 아기 → 청소년 → 어른 → 가득(현관 탈출) · 시장 = 어른 한 구간 → 가득(빅캣 신호).
// 다 차면 몸이 서 있을 때 0.6초 동안 배율을 로그로 이어 키움(조작·물리 몸·카메라·소리가 판 도중 같이 바뀜 — shared/houseScale.ts setCatScale).
//   지금 자리에 큰 몸이 안 들어가면(식탁 밑·바구니 안·선반 위) 가까운 빈자리로 미끄러지며 커지고, 너무 멀면 넓은 곳에 갈 때까지 기다림(말풍선).
// 크기 단계 이름·배율·속도·카메라 = shared/rules/houseSize.ts stages. 바깥(catRound·catHouse·집사)은 on(이벤트)·stage 로 붙는다.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { HR, setCatScale, catScale, stageOf, stages } from '../../shared/houseScale';
import { HouseWorld, standsOn, pushCapsule, bodyBlockers, surfaceAt } from '../../shared/houseWorld';
import type { CatPlayer } from '../catmove/catPlayer';
import type { HousePhysics } from './catPhysics';
import { HOUSE_SPOTS } from './catHouseWorld';

const GS = RULES.houseSize.grow, MV = HR.move;
/** max = (topFill) 마지막 구간까지 가득 = 말썽 게이지 가득(거실: 현관 탈출 · 시장: 빅캣 신호) · door = (옛 4단계) 현관문에 닿음 */
export type GrowEvent = 'start' | 'stage' | 'door' | 'wait' | 'max';
type GrowRules = { full: readonly number[]; add: Readonly<Record<'fall' | 'topple' | 'break' | 'mission', number>>; low: readonly number[]; bubble: number; door: number };
const GROUNDED = new Set(['move', 'stop', 'turn', 'sit', 'loaf', 'sitDown', 'standUp', 'lieDown', 'land']);
const CSS = `
.hg-say{position:fixed;left:0;top:0;z-index:23;transform:translate(-50%,-100%);background:#fff8ee;color:#3b322b;border-radius:14px;padding:6px 11px;
  font:700 13px system-ui,"Malgun Gothic",sans-serif;box-shadow:0 3px 12px rgba(60,40,20,.22);pointer-events:none;opacity:0;transition:opacity .2s;white-space:nowrap}
.hg-say::after{content:"";position:absolute;left:50%;bottom:-6px;margin-left:-6px;border:6px solid transparent;border-bottom:0;border-top-color:#fff8ee}
.hg-say.on{opacity:1}
body.clean .hg-say{display:none}
`;

/** 물건 id → 필요 크기·점수(표에 없으면 need 0 · pts 1). 선반 소품(book12 등)은 'shelf:종류' */
export function itemRule(id: string) {
  const T = RULES.houseMission.items;
  const base = id.replace(/\d+$/, '');
  return T[id] ?? T['shelf:' + base] ?? RULES.chain.items[base] ?? RULES.rooms.items[base] ?? RULES.study.items[base] ?? RULES.bed.items[base] ?? { need: 0, pts: 1 }; // 와르르 장치 물건(rules/chain.ts) · 아이방·복도(rules/rooms.ts) · 서재(rules/study.ts) · 안방(rules/bed.ts)
}

/** 배율 k 의 몸이 (x,z,yaw) 높이 g 에 들어가나(같은 면 · 머리 위 공간·천장 · 그 높이 가구에 안 박힘). 부르는 동안만 배율을 잠깐 바꿔 봄 */
export function fitsAt(w: HouseWorld, x: number, z: number, yaw: number, g: number, k: number) {
  const k0 = catScale();
  if (k !== k0) setCatScale(k);
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const ok = standsOn(w, x, z, fx, fz, MV.half, g, MV.stepUp, MV.height, MV.edge)
    && !pushCapsule(bodyBlockers(w, g + MV.stepUp, g + MV.height, MV.radius * 0.5), x, z, fx, fz, MV.half + 0.01, MV.radius + 0.005);
  if (k !== k0) setCatScale(k0);
  return ok;
}

/** 거실 기본. 시장(lab/market)은 rules·rule(물건 점수 표) · door: false(현관문 없음) · topFill(마지막 단계도 게이지를 채움 → 'max')를 넘김.
 *  단계 표는 shared/houseScale.ts 의 지금 표(stages(): 시장은 useStages 로 바꾼 뒤 부름) */
export function createGrow(o: { player: CatPlayer; physics: HousePhysics; world: HouseWorld; camera: THREE.PerspectiveCamera; scene: THREE.Scene; canvas: HTMLCanvasElement; paused?: () => boolean;
  rules?: GrowRules; rule?: (id: string) => { need: number; pts: number }; door?: boolean; topFill?: boolean }) {
  const { player: p, physics, world, camera } = o;
  const GR: GrowRules = o.rules ?? RULES.houseMission.grow, ruleOf = o.rule ?? itemRule, ST = stages(), useDoor = o.door !== false;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const say = document.createElement('div'); say.className = 'hg-say';
  document.body.appendChild(say);
  // 현관문 앞 바닥에 옅은 빛 고리(4단계에만)
  const D = HOUSE_SPOTS.door; // 현관 방묘문 줄(집 담당 house_entry.py)
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.5, 40), new THREE.MeshBasicMaterial({ color: 0xffe38a, transparent: true, opacity: 0, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set((D.x0 + D.x1) / 2, 0.006, D.z - 0.45); ring.visible = false;
  o.scene.add(ring);

  const base = stageOf(catScale()); // ?stage=·?scale= 로 시작 단계를 바꿔 봄
  let maxed = false; // (topFill) 마지막 단계 게이지가 찼음
  let stage = base, fill = 0, pending = false, doorHit = false, clock = 0, sayT = 0, sayAt: THREE.Vector3 | null = null, lastSay = -99, waitSay = -99;
  let anim: { t: number; e: number; k0: number; k1: number; x1: number; z1: number; yaw1: number } | null = null;
  const told = new Set<string>();
  const fns: ((e: GrowEvent, stage: number) => void)[] = [];
  const emit = (e: GrowEvent) => { for (const f of fns) f(e, stage); };
  const full = () => GR.full[Math.min(stage, GR.full.length - 1)];
  physics.setStage(stage);

  function bubble(text: string, at: THREE.Vector3 | null, secs = 1.8) {
    say.textContent = text; say.classList.add('on'); sayT = secs; sayAt = at ? at.clone() : null;
  }
  const tmp = new THREE.Vector3();
  function placeBubble() {
    const s = p.state;
    if (sayAt) tmp.copy(sayAt); else tmp.set(s.x, s.y + MV.height * 1.35, s.z);
    tmp.project(camera);
    if (tmp.z > 1) { say.style.opacity = '0'; return; }
    say.style.opacity = '';
    const r = o.canvas.getBoundingClientRect();
    say.style.left = `${r.left + Math.min(r.width - 70, Math.max(70, (tmp.x + 1) / 2 * r.width))}px`;
    say.style.top = `${r.top + Math.max(40, (1 - tmp.y) / 2 * r.height - 8)}px`;
  }

  /** 다음 크기 몸이 들어갈 자리: 지금 자리 → 같은 높이 slide m 안(가까운 곳부터) */
  function spotFor(k1: number) {
    const s = p.state, g = s.ground;
    const yaws = [0, 0.5, -0.5, 1.0, -1.0, 1.57, -1.57, 3.14].map((a) => s.yaw + a);
    for (let d = 0; d <= GS.slide + 1e-6; d += 0.05) {
      const n = d === 0 ? 1 : 16;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d;
        const h = surfaceAt(world, x, z, g + 0.02);
        if (h < 0 || Math.abs(h - g) > 0.01) continue;
        for (const y of yaws) if (fitsAt(world, x, z, y, g, k1)) return { x, z, yaw: y };
      }
    }
    return null;
  }

  function tryStart() {
    const s = p.state;
    if (!GROUNDED.has(s.mode) || p.held || stage >= ST.length - 1 || o.paused?.()) return; // 끝 장면 중에는 안 커짐
    const k1 = ST[stage + 1].scale, spot = spotFor(k1);
    if (!spot) { // 큰 몸이 안 들어감: 넓은 곳으로 갈 때까지 기다림
      if (clock - waitSay > 5) { waitSay = clock; bubble('넓은 곳에서 커질래!', null, 2.2); emit('wait'); }
      return;
    }
    anim = { t: 0, e: 0, k0: catScale(), k1, x1: spot.x, z1: spot.z, yaw1: spot.yaw };
    p.sfx.grow();
    p.emitNoise(new THREE.Vector3(s.x, s.y, s.z), 0.45, 'grow'); // 집사가 듣고 보러 옴(단계별 반응은 catStage())
    emit('start');
  }

  function finish() {
    const a = anim!;
    anim = null;
    setCatScale(a.k1);
    p.setGrowing(false);
    fill = Math.max(0, fill - full());
    stage++;
    physics.setStage(stage);
    pending = stage < ST.length - 1 && fill >= full();
    if (stage >= ST.length - 1) { fill = 0; maxed = false; }
    emit('stage');
  }

  const ease = (u: number) => u * u * (3 - 2 * u);
  function totalOf() {
    const n = o.topFill ? ST.length : ST.length - 1, all = GR.full.slice(0, n).reduce((a, b) => a + b, 0);
    if (!o.topFill && stage >= ST.length - 1) return 1;
    const done = GR.full.slice(0, stage).reduce((a, b) => a + b, 0);
    return Math.min(1, (done + (maxed ? full() : Math.min(fill, full()))) / all);
  }
  return {
    get stage() { return stage; },
    get growing() { return !!anim; },
    get pending() { return pending; },
    /** 지금 구간의 비율 0~1(마지막 단계는 1, topFill 이면 마지막 구간도 참) */
    get ratio() { return stage >= ST.length - 1 && !o.topFill ? 1 : Math.min(1, fill / full()); },
    /** 말썽 게이지 전체 비율 0~1(구간을 이어 붙임 — 화면 막대) */
    get total() { return totalOf(); },
    /** 게이지 전체 점수(구간 길이 합) · 지금 찬 점수 — '다음 목표' 줄(goalHud)의 '말썽 N점 더' */
    get allPts() { return GR.full.slice(0, o.topFill ? ST.length : ST.length - 1).reduce((a, b) => a + b, 0); },
    get pts() { return totalOf() * this.allPts; },
    /** 막대 위 구간 경계(0~1, 자라는 자리) */
    marks() {
      const n = o.topFill ? ST.length : ST.length - 1, all = GR.full.slice(0, n).reduce((a, b) => a + b, 0), out: number[] = [];
      let acc = 0; for (let i = 0; i < n - 1; i++) { acc += GR.full[i]; out.push(acc / all); }
      return out;
    },
    /** (topFill) 마지막 단계 게이지가 가득 */
    get maxed() { return maxed; },
    name: (i = stage) => ST[i].name,
    on(fn: (e: GrowEvent, stage: number) => void) { fns.push(fn); },
    /** 이 일(넘어짐·깨짐·말썽)로 얻는 점수(연쇄 배수 빼고) */
    points(kind: 'fall' | 'topple' | 'break' | 'mission', id?: string) {
      if (kind === 'mission') return GR.add.mission;
      const r = ruleOf(id ?? '');
      return GR.add[kind] * r.pts * GR.low[Math.min(GR.low.length - 1, Math.max(0, stage - r.need))];
    },
    add(pts: number) {
      if (stage >= ST.length - 1) {
        if (!o.topFill || maxed) return;
        fill = Math.min(full(), fill + pts);
        if (fill >= full()) { maxed = true; emit('max'); }
        return;
      }
      fill += pts;
      if (fill >= full()) pending = true;
    },
    /** 게이지를 비율만큼 깎음(시장: 상인에게 잡힘 — 단계는 안 내려감, 마지막 단계 가득은 그대로). 깎인 양 */
    lose(frac: number) { if (maxed || anim || pending) return 0; const d = Math.min(fill, full() * frac); fill -= d; return d; },
    /** 매 화면(조작 걸음 전에): 커지는 중이면 배율·자리·모델을 옮기고, 아니면 커질 때인지·말풍선·현관문을 봄 */
    update(dt: number) {
      clock += dt;
      if (anim) {
        const a = anim;
        a.t += dt;
        const u = Math.min(1, a.t / GS.secs), e = ease(u);
        setCatScale(a.k0 * Math.pow(a.k1 / a.k0, e));
        physics.resizeCat();
        // 들어갈 자리·방향으로 미끄러짐(가까울 때만 고름, 지금 자리에서 남은 만큼 나눠 감 → 벽 밀어내기와 다투지 않음). 안겨 있으면 손을 따라감
        const s = p.state, f = (e - a.e) / Math.max(1e-6, 1 - a.e);
        a.e = e;
        if (!p.held) { s.x += (a.x1 - s.x) * f; s.z += (a.z1 - s.z) * f; s.yaw += Math.atan2(Math.sin(a.yaw1 - s.yaw), Math.cos(a.yaw1 - s.yaw)) * f; }
        // 통통: 늘어남이 조금 넘쳤다 돌아옴 + 위아래 찌그러짐(부피 그대로)
        const vis = 1 + GS.over * Math.sin(Math.PI * u) * (1 - u) * 2, sy = 1 + GS.squash * Math.sin(Math.PI * GS.wobble * u) * (1 - u);
        p.setGrowing(true, vis, sy);
        if (u >= 1) finish();
      } else if (pending) tryStart();
      // 못 넘기는 물건에 닿음 → 처음 한 번 말풍선
      const s = p.state;
      if (!anim && GROUNDED.has(s.mode) && clock - lastSay > GR.bubble) {
        const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
        const hit = physics.lockedNear(s.x + fx * MV.half, s.ground, s.z + fz * MV.half, MV.radius + 0.02);
        if (hit && !told.has(hit.id)) this.locked(hit.id, hit.pos);
      }
      // 4단계: 현관문
      ring.visible = useDoor && stage >= ST.length - 1 && !doorHit;
      if (ring.visible) (ring.material as THREE.MeshBasicMaterial).opacity = 0.62 + 0.28 * Math.sin(clock * 3);
      if (ring.visible && !anim) {
        const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), hx = s.x + fx * (MV.half + MV.radius), hz = s.z + fz * (MV.half + MV.radius);
        if (s.ground < 0.05 && hx > D.x0 - 0.1 && hx < D.x1 + 0.1 && hz > D.z - GR.door) { doorHit = true; emit('door'); }
      }
      if (sayT > 0) { sayT -= dt; placeBubble(); if (sayT <= 0) say.classList.remove('on'); }
    },
    /** 못 넘기는 물건을 쳤거나 닿음(물리 onLocked 도 이리로): 처음 한 번 '조금만 더 커지면…' */
    locked(id: string, at: THREE.Vector3) {
      if (told.has(id) || clock - lastSay < GR.bubble || ruleOf(id).need > ST.length - 1) { p.sfx.nope(); return; } // 놀이에선 못 자랄 만큼 큰 것(빅캣용)은 말풍선 없이
      told.add(id); lastSay = clock;
      p.sfx.nope();
      bubble('조금만 더 커지면…', new THREE.Vector3(at.x, at.y + 0.08 + MV.height * 0.5, at.z));
    },
    /** 새 판: 처음 크기로 */
    reset() {
      anim = null; stage = base; fill = 0; pending = false; doorHit = false; maxed = false; told.clear(); sayT = 0; say.classList.remove('on');
      setCatScale(ST[base].scale);
      physics.setStage(stage);
      p.setGrowing(false);
    },
    /** 시험용: 게이지를 채움(다음 화면부터 커짐) · 바로 이 단계로(애니메이션 없이) */
    fillUp() { if (stage < ST.length - 1) { fill = full(); pending = true; } else if (o.topFill) this.add(full()); },
    jumpTo(i: number) {
      anim = null; stage = Math.max(0, Math.min(ST.length - 1, i)); fill = 0; pending = false; doorHit = false; maxed = false;
      setCatScale(ST[stage].scale); physics.setStage(stage); p.setGrowing(false);
      emit('stage');
    },
    stats: () => ({ stage, name: ST[stage].name, fill: +fill.toFixed(2), full: full(), pending, growing: !!anim, k: +catScale().toFixed(3), doorHit, maxed, total: +totalOf().toFixed(3) }),
    /** 시험용: 지금 크기 숫자(속도·점프·카메라) */
    info: () => ({ k: +catScale().toFixed(3), walk: +MV.walk.toFixed(2), run: +MV.run.toFixed(2), maxUp: HR.jump.maxUp, reach: HR.jump.reach, jump: +HR.air.jump.toFixed(2),
      camDist: +HR.cam.dist.toFixed(2), camH: +HR.cam.height.toFixed(2), camY: +camera.position.y.toFixed(3), fov: +camera.fov.toFixed(1), height: +MV.height.toFixed(3) }),
    /** 시험용: 지금 몸이 가구에 박힌 깊이(m, 0 = 안 박힘 · 끼임 점검) */
    overlap() {
      const s = p.state, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      if (s.mode === 'air' || s.mode === 'climb' || p.held) return 0;
      const q = pushCapsule(bodyBlockers(world, s.ground + MV.stepUp, s.ground + MV.height, MV.radius * 0.5), s.x, s.z, fx, fz, MV.half, MV.radius - 0.004);
      return q ? Math.hypot(q.x - s.x, q.z - s.z) : 0;
    },
  };
}
export type Grow = ReturnType<typeof createGrow>;
