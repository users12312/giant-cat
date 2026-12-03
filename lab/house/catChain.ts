// 와르르 장치 5종(docs/아파트-설계.md 2장): ① 줄 도미노 · ② 탑 무너짐 · ③ 굴러가기 · ④ 쏟아짐 · ⑤ 쓸어내기.
// 장치 = 물리 물건 id 몇 개 + 종류별 '연쇄 돕기'(물리만으로는 잘 안 이어지는 것을 살짝 밀어 줌). 물건 자체는 catPhysics 의 같은 물건 흐름(떨어짐·깨짐·소리·게이지).
// 한 장치는 여러 조각(part)일 수 있음: 같은 group(예: 상자 탑 → 공 → 생수병 줄)이 이어지면 '연쇄 ×2·×3'.
// 숫자 shared/rules/chain.ts. 물리 몸은 physics.bodyOf 가 돌려주는 물건(몸 body·제자리 home)을 그대로 씀.
// 아빠가 장치 물건 하나를 치우면(restored) 그 장치 전체를 다시 세움 = 재장전. 빠른 판은 끝난 뒤 고양이가 멀리 있으면 저절로 다시 세움(통 튀어나옴).
// 탑은 맞기 전까지 굳힘(고양이가 가까이 오면 풀림). 시험 손잡이 window.__chain(기록: 장치 한 번마다 · 와르르 덩어리마다).
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RULES } from '../../shared/rules';
import type { HousePhysics, ItemBody } from './catPhysics';

const C = RULES.chain;
type V2 = [number, number];
type It = ItemBody;
export type PartDef = { name: string; group: string } & (
  | { kind: 'domino'; ids: string[]; dir: V2; wave?: boolean; waveK?: number } // wave = 촘촘히 붙은 묶음(생수): 기울기를 기다리지 않고 맞은 것부터 ids 차례로 dir 쪽 윗부분을 밂(rules chain.domino.wave 초 간격)
  | { kind: 'tower'; ids: string[]; dir: V2; alt?: V2 } // 아래 → 위 · alt = 고양이가 dir 쪽에 서서 밀 때 넘어질 쪽
  | { kind: 'roll'; ids: [string]; target: string[]; from?: string } // 굴러가 닿을 것(먼저 선 것) · from = 이 조각이 시작되면 같이 돎
  | { kind: 'spill'; ids: string[]; dir: V2; slots: { p: [number, number, number]; q: [number, number, number, number] }[] } // ids[0] = 받침, 나머지 = 속(받침 좌표 slots)
  | { kind: 'sweep'; ids: string[]; dir: V2; out: V2 });
interface Part { def: PartDef; its: It[]; state: 'armed' | 'run' | 'done'; t0: number; t1: number; still: number; due: Map<It, number>; pushed: Set<It>; locked: Set<It>; tip: number; awakeMax: number; i0: number; dir: V2; again: boolean; grace: number }
export interface ChainRun { group: string; t0: number; dur: number; moved: number; total: number; parts: string[]; awakeMax: number }

const upOf = (q: CANNON.Quaternion) => 1 - 2 * (q.x * q.x + q.z * q.z);
const G_ITEM = 1, G_CAT = 4, G_ALL = 15; // catPhysics 의 충돌 무리(물건 · 고양이 · 막힘·물건·고양이·조각)

export interface ChainOpts {
  physics: HousePhysics; defs: PartDef[];
  /** 고양이 발 자리 · 몸 배율(탑 풀기 · 저절로 다시 세우기 거리) */
  cat?: () => { x: number; z: number; k: number };
  /** true = 빠른 판(끝난 장치를 저절로 다시 세움) */
  quick?: () => boolean;
  onPayoff?(group: string, at: THREE.Vector3, moved: number): void;
  /** 저절로 다시 세움(빠른 판) */
  onRearm?(group: string, at: THREE.Vector3): void;
}
export function createChains(o: ChainOpts) {
  let clock = 0;
  const find = (id: string) => { const it = o.physics.bodyOf(id); return it && !it.broken ? it : undefined; };
  const parts: Part[] = o.defs.map((def) => ({ def, its: def.ids.map(find).filter((x): x is It => !!x), state: 'armed', t0: 0, t1: 0, still: 0, due: new Map(), pushed: new Set(), locked: new Set(), tip: -1, awakeMax: 0, i0: 0, dir: [1, 0], again: false, grace: 0 }));
  const pops: { mesh: THREE.Object3D; t: number }[] = [];
  const runs: ChainRun[] = [], bursts: { t: number; n: number; items: number; dur: number; groups: string[] }[] = [];
  const live = new Map<string, { t0: number; parts: Set<string>; awakeMax: number }>();
  const tmpQ = new CANNON.Quaternion(), tmpV = new CANNON.Vec3();

  // ---- ④ 쏟아짐: 속 내용물을 받침에 붙여 둠(몸은 잠깐 움직이지 않는 몸 + 아무것과도 안 부딪힘) ----
  function slotPose(p: Part, i: number, out: { p: CANNON.Vec3; q: CANNON.Quaternion }) {
    const h = p.its[0].body, s = (p.def as Extract<PartDef, { kind: 'spill' }>).slots[i];
    h.quaternion.vmult(tmpV.set(s.p[0], s.p[1], s.p[2]), out.p); out.p.vadd(h.position, out.p);
    h.quaternion.mult(tmpQ.set(s.q[0], s.q[1], s.q[2], s.q[3]), out.q);
  }
  function lock(it: It) {
    const b = it.body;
    b.type = CANNON.Body.STATIC; b.mass = 0; b.updateMassProperties();
    b.collisionFilterGroup = 0; b.collisionFilterMask = 0; b.sleep(); // 잠든 몸: 물리 쪽 '쓰러짐' 판정에 안 걸림
  }
  function unlock(it: It) {
    const b = it.body;
    b.type = CANNON.Body.DYNAMIC; b.mass = it.spec.mass; b.updateMassProperties();
    b.collisionFilterGroup = G_ITEM; b.collisionFilterMask = G_ALL; b.wakeUp();
  }
  // ---- ② 탑: 맞기 전엔 굳힘(움직이지 않는 몸, 부딪힘은 그대로) ----
  function freeze(it: It) { const b = it.body; b.velocity.setZero(); b.angularVelocity.setZero(); b.type = CANNON.Body.STATIC; b.mass = 0; b.updateMassProperties(); b.aabbNeedsUpdate = true; }
  function thaw(it: It) { const b = it.body; b.type = CANNON.Body.DYNAMIC; b.mass = it.spec.mass; b.updateMassProperties(); b.sleep(); }
  const catFar = (p: Part) => { const c = o.cat?.(), h = p.its[0]?.home; return c && h ? Math.hypot(c.x - h.x, c.z - h.z) - c.k * 0.5 : 99; };
  function armSpill(p: Part) {
    const pose = { p: new CANNON.Vec3(), q: new CANNON.Quaternion() };
    const h = p.its[0].body; h.position.copy(p.its[0].home); h.quaternion.copy(p.its[0].homeQ);
    p.locked.clear();
    p.its.slice(1).forEach((it, i) => {
      if (it.broken || it.hand) return;
      slotPose(p, i, pose);
      it.home.copy(pose.p); it.homeQ.copy(pose.q); // 제자리 = 건조대 칸(아빠가 치우면 여기로)
      lock(it); it.body.position.copy(pose.p); it.body.quaternion.copy(pose.q);
      p.locked.add(it);
    });
  }
  function spillOut(p: Part) {
    const h = p.its[0].body;
    for (const it of p.locked) {
      unlock(it);
      const r = it.body.position.vsub(h.position);
      const v = h.velocity.vadd(h.angularVelocity.cross(r));
      it.body.velocity.set(v.x + (Math.random() - 0.5) * C.spill.spread, v.y + Math.random() * C.spill.spread * 0.5, v.z + (Math.random() - 0.5) * C.spill.spread);
      it.body.angularVelocity.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8);
    }
    p.locked.clear();
  }

  function arm(p: Part) {
    p.state = 'armed'; p.due.clear(); p.pushed.clear(); p.tip = -1; p.still = 0; p.awakeMax = 0; p.again = false;
    if (p.def.kind === 'spill') { armSpill(p); p.its[0].body.collisionFilterMask = G_ALL; }
    if (p.def.kind === 'tower') { for (const it of p.locked) thaw(it); p.locked.clear(); }
  }
  parts.forEach(arm);

  const moving = (it: It) => !it.broken && !it.hand && it.body.type === CANNON.Body.DYNAMIC && it.body.sleepState === CANNON.Body.AWAKE &&
    (it.body.velocity.length() > C.trigger.v || it.body.angularVelocity.length() > C.trigger.w);
  const away = (it: It) => it.broken || it.toppled || it.body.position.distanceTo(it.home) > 0.1;
  /** 줄 방향으로 윗부분을 밂(넘어지게) */
  function topPush(it: It, dx: number, dz: number, v: number, at: number = C.domino.at) {
    const b = it.body; if (it.broken || it.hand) return;
    b.wakeUp();
    b.updateAABB(); const hh = (b.aabb.upperBound.y - b.aabb.lowerBound.y) / 2;
    b.applyImpulse(new CANNON.Vec3(dx * v * it.spec.mass, 0, dz * v * it.spec.mass), new CANNON.Vec3(0, hh * at, 0));
  }
  /** 받침을 넘어질 쪽으로 툭(미끄러지며 들려 가장자리 밖으로) */
  function kickHolder(p: Part) {
    const d = p.def as Extract<PartDef, { kind: 'spill' }>, h = p.its[0].body, [dx, dz] = d.dir;
    h.wakeUp();
    h.velocity.set(dx * C.spill.kick, C.spill.up, dz * C.spill.kick);
    h.angularVelocity.set(dz * C.spill.spin, 0, -dx * C.spill.spin); // 넘어질 쪽으로 기울며 굴러떨어짐(축 = 위 × 방향)
  }
  /** 탑 한 칸을 넘어질 쪽으로 기울이며 밂(층마다 더 세게 — 위 칸이 멀리 날고 아래 칸은 그 자리에 쓰러짐) */
  function tip(it: It, dx: number, dz: number, i: number, bottom: boolean, k = 1) {
    if (it.broken || it.hand) return;
    const b = it.body, f = (1 + 0.3 * i) * k, w = C.tower.spin * f * (bottom ? 0.8 : 1);
    b.wakeUp();
    const v = bottom ? C.tower.slide * k : C.tower.push * f;
    b.velocity.x += dx * v; b.velocity.z += dz * v; b.velocity.y += bottom ? 0 : C.tower.up;
    b.angularVelocity.set(b.angularVelocity.x + dz * w, b.angularVelocity.y + (Math.random() - 0.5) * 1.5, b.angularVelocity.z - dx * w); // 축 = 위 × 방향
  }
  function start(p: Part) {
    if (p.state !== 'armed') return;
    p.state = 'run'; p.t0 = clock; p.still = 0;
    const g = live.get(p.def.group) ?? { t0: clock, parts: new Set<string>(), awakeMax: 0 };
    g.parts.add(p.def.name); live.set(p.def.group, g);
    const d = p.def;
    if (d.kind === 'tower') { // 아래부터 위로 차례로(위로 갈수록 세게)
      for (const it of p.locked) thaw(it); p.locked.clear();
      p.its.forEach((it, i) => p.due.set(it, clock + i * C.tower.stagger));
      // 넘어질 쪽: 기본(줄 쪽) — 고양이가 그쪽에 서서 밀면 방 쪽으로(벽·고양이 몸에 막혀 아래 칸이 서 있던 흠)
      const c = o.cat?.(), h = p.its[0].home;
      const dir: V2 = c && (c.x - h.x) * d.dir[0] + (c.z - h.z) * d.dir[1] > 0.12 ? d.alt ?? [-d.dir[0] * 0.3, 1] : d.dir, l = Math.hypot(dir[0], dir[1]);
      p.dir = [dir[0] / l, dir[1] / l];
    }
    if (d.kind === 'spill') {
      kickHolder(p); p.tip = clock;
    }
    if (d.kind === 'domino' && d.wave) { // 촘촘한 줄: 맞은 것부터 양쪽으로 차례로(붙어 서 있어 혼자서는 기울 틈이 없음)
      const i0 = p.i0 = Math.max(0, p.its.findIndex((it) => moving(it)));
      p.its.forEach((it, i) => p.due.set(it, clock + Math.abs(i - i0) * C.domino.wave));
    }
    if (d.kind === 'sweep') { // 움직인 것부터 줄 양쪽 끝까지 차례로(먼 쪽 먼저 퍼지는 게 아니라 이웃부터)
      const i0 = p.i0 = Math.max(0, p.its.findIndex((it) => moving(it))), a0 = along(p.its[i0], d.dir);
      p.its.forEach((it, i) => { if (i !== i0) p.due.set(it, clock + Math.abs(along(it, d.dir) - a0) * C.sweep.gap); }); // 줄 1 m 당 gap 초(두 줄이면 가까운 것부터)
    }
    for (const q of parts) if (q !== p && q.state === 'armed' && q.def.kind === 'roll' && q.def.from === d.name) start(q); // 탑이 무너지면 위의 공도 굴러감
  }

  const along = (it: It, dir: V2) => it.home.x * dir[0] + it.home.z * dir[1];
  function stepPart(p: Part) {
    const d = p.def;
    if (p.state === 'armed') {
      if (d.kind === 'tower') { // 고양이가 가까우면 풀어 둠(밀면 무너짐) · 멀면 굳힘
        const near = catFar(p) < C.tower.wake;
        if (near && p.locked.size) { for (const it of p.locked) thaw(it); p.locked.clear(); }
        else if (!near && !p.locked.size && p.its.every((it) => !it.hand && !it.broken && it.body.position.distanceTo(it.home) < 0.03 && it.body.velocity.lengthSquared() < 1e-3)) {
          for (const it of p.its) { it.body.position.copy(it.home); it.body.quaternion.copy(it.homeQ); freeze(it); p.locked.add(it); }
        }
      }
      if (clock < p.grace) return; // 다시 세운 직후: 옆 물건에 살짝 밀려도 저절로 시작하지 않음
      if (d.kind === 'spill') {
        const pose = { p: new CANNON.Vec3(), q: new CANNON.Quaternion() };
        let hit = moving(p.its[0]);
        p.its.slice(1).forEach((it, i) => {
          if (!p.locked.has(it)) return;
          if (it.hand || it.broken) { p.locked.delete(it); return; }
          if (it.body.velocity.lengthSquared() > 1e-6) hit = true; // 고양이가 속 접시를 침(밀린 빠르기가 붙음)
          slotPose(p, i, pose);
          if (it.home.distanceTo(pose.p) > 0.02 && it.body.position.distanceTo(pose.p) > 0.02) { p.locked.delete(it); unlock(it); return; } // 아빠가 딴 데로 옮김
          it.body.position.copy(pose.p); it.body.quaternion.copy(pose.q); it.body.velocity.setZero(); it.body.angularVelocity.setZero(); it.body.aabbNeedsUpdate = true;
          it.mesh.position.set(pose.p.x, pose.p.y, pose.p.z); it.mesh.quaternion.set(pose.q.x, pose.q.y, pose.q.z, pose.q.w);
        });
        if (hit) start(p);
      } else if (d.kind !== 'roll' && p.its.some(moving)) start(p);
      else if (d.kind === 'roll' && moving(p.its[0]) && p.its[0].body.position.y < C.roll.floor) start(p);
      return;
    }
    if (p.state !== 'run') return;
    const t = clock - p.t0;
    if (d.kind === 'tower' || d.kind === 'sweep') for (const [it, at] of p.due) { // 차례 밀기(탑·쓸기)
      if (clock < at) continue;
      p.due.delete(it);
      if (d.kind === 'tower') {
        const [dx, dz] = p.dir, bottom = it === p.its[0];
        tip(it, dx, dz, bottom ? 0 : p.its.indexOf(it), bottom);
      } else if (d.kind === 'sweep' && !it.broken && !it.hand && !away(it)) {
        const s = p.its.indexOf(it) >= p.i0 ? 1 : -1;
        it.body.wakeUp();
        it.body.velocity.set(d.dir[0] * C.sweep.along * s + d.out[0] * C.sweep.out, C.sweep.up, d.dir[1] * C.sweep.along * s + d.out[1] * C.sweep.out);
        it.body.angularVelocity.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 6);
      }
    }
    if (d.kind === 'tower' && !p.again && t > C.tower.again) { // 아직 제자리에 선 칸: 한 번 더 세게
      p.again = true;
      for (const it of p.its) if (!it.broken && !it.hand && upOf(it.body.quaternion) > 0.85) { // 미끄러졌어도 서 있으면
        tip(it, p.dir[0], p.dir[1], 1 + p.its.indexOf(it), false, C.tower.againK);
      }
    }
    if (d.kind === 'domino' && d.wave) for (const [it, at] of p.due) { // 촘촘한 줄: 차례 밀기(맞은 쪽에서 먼 쪽으로)
      if (clock < at) continue;
      p.due.delete(it); p.pushed.add(it);
      topPush(it, d.dir[0], d.dir[1], C.domino.push * (d.waveK ?? C.domino.waveK)); // 늘 dir 쪽(탑이 뒤에서 덮치는 묶음 — 뒤로 밀면 상자에 막혀 선 채 남음)
    }
    if (d.kind === 'domino' && d.wave && !p.again && !p.due.size && t > C.domino.againT) { // 아직 선 병: 한 번 더 세게
      p.again = true;
      for (const it of p.its) if (!it.broken && !it.hand && upOf(it.body.quaternion) > 0.85) topPush(it, d.dir[0], d.dir[1], C.domino.push * (d.waveK ?? C.domino.waveK) * C.tower.againK);
    }
    else if (d.kind === 'domino') { // 기운 것 옆(양쪽)의 선 것을 넘어지는 쪽으로(굽은 줄이면 그다음 것 쪽으로)
      p.its.forEach((a, i) => {
        if (a.broken || upOf(a.body.quaternion) > C.domino.upY) return;
        for (const j of [i - 1, i + 1]) {
          const b = p.its[j]; if (!b || p.pushed.has(b) || b.broken || upOf(b.body.quaternion) < C.domino.upY) continue;
          const nx = p.its[j + (j > i ? 1 : -1)]; // 밀 쪽 = 이 병 → 그다음 병(줄 끝이면 앞 병 → 이 병)
          const dx = nx ? nx.home.x - b.home.x : b.home.x - a.home.x, dz = nx ? nx.home.z - b.home.z : b.home.z - a.home.z, l = Math.hypot(dx, dz) || 1;
          if (!p.due.has(b)) p.due.set(b, clock + C.domino.gap);
          if (clock >= p.due.get(b)!) { p.pushed.add(b); p.due.delete(b); topPush(b, dx / l, dz / l, C.domino.push); }
        }
      });
    }
    const hb = p.its[0]?.body, hh = p.its[0]?.home;
    if (d.kind === 'spill' && t < C.spill.drive && Math.hypot(hb.position.x - hh.x, hb.position.z - hh.z) < C.spill.reach) { // 받침을 가장자리 밖까지 밀어 줌
      hb.collisionFilterMask = 0; // 잠깐 아무것과도 안 부딪힘(조리대 판 모서리·고양이 몸·속 물건이 받침을 붙들어 제자리에서 통 튀던 흠) — 높이는 lift 로 붙듦
      const v = hb.velocity; hb.wakeUp(); v.x = d.dir[0] * C.spill.kick; v.z = d.dir[1] * C.spill.kick; v.y = THREE.MathUtils.clamp((hh.y + C.spill.lift - hb.position.y) * 25, -0.5, C.spill.up);
    }
    else if (d.kind === 'spill' && hb.collisionFilterMask !== G_ALL) hb.collisionFilterMask = G_ALL;
    if (d.kind === 'spill' && p.locked.size) {
      const h = p.its[0];
      const tilt = Math.acos(Math.min(1, Math.max(-1, upOf(h.body.quaternion)))) * 180 / Math.PI;
      if (tilt > C.spill.tilt || h.body.position.y < h.home.y - C.spill.drop || t > C.spill.late) spillOut(p);
      else { // 아직 덩어리: 속은 받침을 따라감
        const pose = { p: new CANNON.Vec3(), q: new CANNON.Quaternion() };
        p.its.slice(1).forEach((it, i) => { if (!p.locked.has(it)) return; slotPose(p, i, pose); it.body.position.copy(pose.p); it.body.quaternion.copy(pose.q); it.body.aabbNeedsUpdate = true; it.mesh.position.set(pose.p.x, pose.p.y, pose.p.z); it.mesh.quaternion.set(pose.q.x, pose.q.y, pose.q.z, pose.q.w); });
      }
    }
    if (d.kind === 'roll' && t < C.roll.secs && !p.pushed.size) { // 바닥에서 구르는 동안 목표(아직 선 것) 쪽으로 방향을 틈
      const b = p.its[0].body;
      const tg = d.target.map(find).filter((x): x is It => !!x && !x.broken && !x.toppled)
        .sort((a, c) => a.body.position.distanceTo(b.position) - c.body.position.distanceTo(b.position))[0]; // 가장 가까운 선 것
      if (tg && b.position.y < C.roll.floor && !p.its[0].broken && !p.its[0].hand) {
        const dx = tg.body.position.x - b.position.x, dz = tg.body.position.z - b.position.z, l = Math.hypot(dx, dz);
        if (tg.body.sleepState === CANNON.Body.AWAKE && tg.body.velocity.length() > 0.2) p.pushed.add(tg); // 닿았음 → 그만 이끎
        else if (l > C.roll.near) {
          b.wakeUp();
          const v = b.velocity, sp = THREE.MathUtils.clamp(Math.hypot(v.x, v.z), C.roll.min, C.roll.max), k = Math.min(1, C.roll.turn / 60);
          const nx = THREE.MathUtils.lerp(v.x / (sp || 1), dx / l, k), nz = THREE.MathUtils.lerp(v.z / (sp || 1), dz / l, k), nl = Math.hypot(nx, nz) || 1;
          v.x = nx / nl * sp; v.z = nz / nl * sp;
        }
      }
    }
    // 끝: 다 멈춤(또는 너무 오래)
    const awake = p.its.filter((it) => !it.broken && it.body.type === CANNON.Body.DYNAMIC && it.body.sleepState === CANNON.Body.AWAKE);
    p.awakeMax = Math.max(p.awakeMax, awake.length);
    const g = live.get(d.group); if (g) g.awakeMax = Math.max(g.awakeMax, parts.filter((q) => q.def.group === d.group).reduce((a, q) => a + q.its.filter((it) => !it.broken && it.body.sleepState === CANNON.Body.AWAKE && it.body.type === CANNON.Body.DYNAMIC).length, 0));
    const busy = awake.filter((it) => it.body.velocity.length() > C.done.stillV).length; 
    const calm = (busy === 0 || (t > 2.5 && busy <= 2) || (t > 5 && busy <= 4)) && !p.due.size && !p.locked.size; // 바닥에서 구르는 병 몇 개는 끝을 막지 않음
    p.still = calm ? p.still + 1 / 60 : 0;
    if (p.still > C.done.still || t > C.done.max) { p.state = 'done'; p.t1 = clock; }
  }

  function closeGroups() {
    for (const [group, g] of live) {
      const mine = parts.filter((q) => q.def.group === group);
      if (mine.some((q) => q.state === 'run')) continue;
      live.delete(group);
      const its = mine.flatMap((q) => q.its), moved = new Set(its.filter(away)).size;
      const run: ChainRun = { group, t0: +g.t0.toFixed(2), dur: +(clock - g.t0 - C.done.still).toFixed(2), moved, total: new Set(its).size, parts: [...g.parts], awakeMax: g.awakeMax };
      runs.push(run);
      if (moved >= C.done.payoff) {
        const c = new THREE.Vector3(); let n = 0;
        for (const it of its) if (away(it) && !it.broken) { c.add(it.mesh.position); n++; }
        o.onPayoff?.(group, n ? c.divideScalar(n) : new THREE.Vector3(), moved);
      }
    }
  }

  // ---- 와르르 덩어리(장치와 상관없이 모든 물건 사건) ----
  let cur: { t0: number; t1: number; n: number; ids: Set<string> } | null = null;
  function flushBurst(force = false) {
    if (!cur || (!force && clock - cur.t1 <= C.burst.gap)) return;
    if (cur.n >= C.burst.events && cur.ids.size >= C.burst.items) {
      const groups = [...new Set(parts.filter((p) => p.its.some((it) => cur!.ids.has(it.id))).map((p) => p.def.group))];
      bursts.push({ t: +cur.t0.toFixed(2), n: cur.n, items: cur.ids.size, dur: +(cur.t1 - cur.t0).toFixed(2), groups });
    }
    cur = null;
  }

  /** 장치 무리 전체를 제자리로 + 다시 세움(들고 가는 중·먹은 것·except 는 빼고) · pop = 통 튀어나옴(빠른 판 저절로) */
  function rebuild(group: string, except?: string, pop = false) {
    for (const p of parts.filter((q) => q.def.group === group)) {
      for (const it of p.its) if (it.id !== except && !it.hand && !it.eaten) {
        if (p.def.kind === 'spill' && it !== p.its[0]) unlock(it);
        o.physics.restoreProp(it.id);
        if (pop) { it.mesh.scale.setScalar(0.01); pops.push({ mesh: it.mesh, t: -Math.random() * 0.12 }); }
      }
      arm(p); p.grace = clock + C.done.grace;
    }
    clearHomes(group);
    live.delete(group);
  }
  /** 다시 세운 자리에 굴러와 있는 다른 물건(사과·귤·볼펜 등)은 제자리로: 겹친 채 두면 그 물건이 깨어날 때 다시 세운 컵이 밀려 저절로 무너짐 */
  function clearHomes(group: string) {
    const mine = parts.filter((q) => q.def.group === group).flatMap((q) => q.its).filter((it) => !it.broken && !it.hand);
    const ids = new Set(parts.flatMap((q) => q.its.map((it) => it.id)));
    for (const it of mine) it.body.updateAABB();
    for (const x of o.physics.items()) {
      if (ids.has(x.id) || x.big || x.broken) continue;
      const b = o.physics.bodyOf(x.id); if (!b || b.hand) continue;
      b.body.updateAABB();
      const B = b.body.aabb, gap = 0.002;
      if (mine.some((it) => { const A = it.body.aabb; return A.lowerBound.x < B.upperBound.x - gap && A.upperBound.x > B.lowerBound.x + gap && A.lowerBound.y < B.upperBound.y - gap && A.upperBound.y > B.lowerBound.y + gap && A.lowerBound.z < B.upperBound.z - gap && A.upperBound.z > B.lowerBound.z + gap; })) o.physics.restoreProp(x.id);
    }
  }
  /** 빠른 판: 끝나고 after 초 · 고양이가 멀면 저절로 다시 세움 */
  function autoReset() {
    if (!o.quick?.()) return;
    for (const g of new Set(parts.map((p) => p.def.group))) {
      const mine = parts.filter((q) => q.def.group === g);
      if (mine.some((q) => q.state === 'run') || !mine.some((q) => q.state === 'done')) continue;
      if (clock - Math.max(...mine.map((q) => q.t1)) < C.autoReset.after) continue;
      if (Math.min(...mine.map(catFar)) < C.autoReset.far || mine.some((q) => q.its.some((it) => it.hand))) continue;
      const h = mine[0].its[0].home;
      rebuild(g, undefined, true);
      rearms++;
      o.onRearm?.(g, new THREE.Vector3(h.x, h.y, h.z));
    }
  }
  let rearms = 0, steps = 0;
  const backOut = (u: number) => 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2;

  const api = {
    /** 물리 한 걸음마다(catHouse afterSync) */
    step(dt = 1 / 60) {
      clock += dt;
      for (const p of parts) stepPart(p);
      closeGroups();
      flushBurst();
      if (++steps % 30 === 0) autoReset();
      for (let i = pops.length - 1; i >= 0; i--) { // 통 튀어나옴(살짝 넘쳤다 제 크기)
        const q = pops[i]; q.t += dt;
        const u = Math.min(1, Math.max(0, q.t) / C.autoReset.pop);
        q.mesh.scale.setScalar(Math.max(0.01, backOut(u)));
        if (u >= 1) { q.mesh.scale.setScalar(1); pops.splice(i, 1); }
      }
    },
    /** 물건 사건(떨어짐·쓰러짐·깨짐) — 와르르 덩어리 기록 */
    event(_kind: string, id: string) {
      if (cur && clock - cur.t1 > C.burst.gap) flushBurst(true);
      cur ??= { t0: clock, t1: clock, n: 0, ids: new Set() };
      cur.t1 = clock; cur.n++; cur.ids.add(id);
    },
    /** 아빠가 물건 하나를 제자리에 둠 → 그 장치 물건을 다 제자리로(들고 가는 중·치워 넣은 것은 빼고) + 다시 세움 */
    restored(id: string) {
      const mine = parts.filter((p) => p.its.some((it) => it.id === id));
      if (!mine.length || mine.every((p) => p.state === 'armed')) { if (mine.some((p) => p.def.kind === 'spill')) mine.forEach(arm); return; }
      rebuild(mine[0].def.group, id);
    },
    /** 한 판 새로(physics.restoreAll 뒤) */
    reset() {
      for (const q of pops) q.mesh.scale.setScalar(1); pops.length = 0;
      for (const p of parts) for (const it of p.its) if (p.def.kind === 'spill' && it !== p.its[0] && it.body.type !== CANNON.Body.DYNAMIC) { unlock(it); it.body.sleep(); }
      parts.forEach(arm); live.clear(); cur = null;
    },
    /** 장치 물건 id 전부(시험·표시) */
    ids: () => parts.flatMap((p) => p.its.map((it) => it.id)),
    /** 시험 손잡이: 장치 상태·기록 */
    info: () => ({
      clock: +clock.toFixed(2), runs: [...runs], bursts: [...bursts], rearms,
      parts: parts.map((p) => ({ name: p.def.name, group: p.def.group, kind: p.def.kind, state: p.state, n: p.its.length, moved: p.its.filter(away).length, awakeMax: p.awakeMax, frozen: p.def.kind === 'tower' ? p.locked.size : 0,
        at: p.its[0] ? [+p.its[0].home.x.toFixed(2), +p.its[0].home.y.toFixed(2), +p.its[0].home.z.toFixed(2)] : null })),
    }),
  };
  (globalThis as { __chain?: unknown }).__chain = api;
  return api;
}
export type Chains = ReturnType<typeof createChains>;
