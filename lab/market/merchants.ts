// 시장 상인 3명(11-26, 설계 docs/시장-설계.md v2 7·8·10장): 거실 아빠(lab/house/human*.ts)를 복사하지 않고 그대로 씀 — 장소만 cfg 로 바꿈
//  (길 = 시장 고정 상자로 0.3 m 칸 A* · 눈 가림 = 같은 상자 · 일과 = merchantPlan · 숨을 곳 = 점포 틈·하역장 · 숫자 = rules houseMarket.merchant).
//  · 생선(좌판 앞, 눈이 가장 좋음) · 떡(북쪽 가게 앞, 소리에 예민) · 순찰(처음 몇 초 통화 → 큰길·광장·북벽·가로길·옆길 돌기)
//  · 아빠와 같은 흐름: 말썽 직후에 본 고양이만 쫓음 → 숨으면 찾기·들여다보기 → 포기 · 높은 곳(천막 2.2 m 위)은 올려다보고 포기(사다리 없음)
//  · 시장 단계 → 아빠 단계 칸(stageMap): 실제 크기 어른 고양이 = 2(무거워 허리 젖히며 안아 듦 — 끝까지 잡을 수 있음, 11-26 사장님) · 한 사람이 안음(pair 0)
//    (pair > 0 이면 옛 ×3 처럼 다른 상인이 곁에 와야 안음, 혼자면 쫓아내는 손짓 — 가까우면 고양이가 놀라 튐 · 못 잡는 칸이면 들어 보다 포기·뒷걸음: 빅캣용으로 남김)
//  · 잡히면: 안고 입구 쪽으로 걸어가(carry m 까지) 내려놓음 → 어두워졌다 입구에서 + 말썽 게이지 lose 만큼 깎임 · 안겨 가는 동안 연타 = 뿌리치기(catEscape 그대로)
//  · 한 상인이 쫓기 시작하면 가까운 상인을 부름(alarm) · 장치 C: 시작 몇 초 뒤 생선 상인이 고양이를 보고 손짓 한 번(잡지 않음) + 한 줄 안내
//  · 몸 = 아빠 모델 + 옷 색(merchantLook) · 멀면 가벼운 몸 · 화면 밖이면 안 그림 · 몸 둘레 막힘 상자('human')
//  · 손 도구(11-26, merchantTools): 생선 물바가지 · 떡 부채 · 순찰 빗자루 — 쫓아내는 손짓 = 도구 동작(때리지 않음, 고양이는 놀라 물러남).
//    쫓지 않을 때도 가게 둘레에서 서성이는 고양이를 보면 도구로 쫓아냄(calm). 빅캣 도망(사람 조작 머리)이면 도구를 그 자리에 떨어뜨림
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { HOUSE_HUMAN } from '../../shared/rules/house';
import { surfaceAt, type HouseWorld, type Solid } from '../../shared/houseWorld';
import { catScale } from '../../shared/houseScale';
import { createHuman, type Human, type HumanWorld } from '../house/human';
import { createEscape } from '../house/catEscape';
import { fitsAt, type Grow } from '../house/catGrow';
import type { HousePhysics } from '../house/catPhysics';
import type { CatPlayer } from '../catmove/catPlayer';
import { yawTo } from '../house/humanSteps';
import { merchantSolids, merchantRoutine, swingSteps, hideAt, type MerchantDef } from './merchantPlan';
import { dressBody, lodBody, lightBody, loadPersonLod } from './merchantLook';
import { loadMerchantTools, createTool, toolSteps, type Tool, type ToolRule } from './merchantTools';
import { createMerchantFx } from './merchantFx';
import { stamp } from '../../src/ui/stamps';

const MC = RULES.houseMarket.merchant, D2R = Math.PI / 180, G = 9.81, CALM = MC.calm;
const BUSY = new Set(['grab', 'pet', 'stow', 'cleanup', 'peek', 'chair', 'escaped']); // 손이 바쁜 때(도구 숨김 · 바가지는 좌판)
const CSS = `
.mk-npc{position:fixed;left:50%;top:calc(50px + env(safe-area-inset-top));transform:translateX(-50%);z-index:21;background:#fff8ee;color:#3b322b;border-radius:999px;padding:5px 14px;
  font:800 13px system-ui,"Malgun Gothic",sans-serif;box-shadow:0 2px 10px rgba(60,40,20,.22);pointer-events:none;opacity:0;transition:opacity .3s;white-space:nowrap}
.mk-npc.on{opacity:1}
@media (max-width:600px){.mk-npc{top:calc(104px + env(safe-area-inset-top));font-size:12px}}
.mk-fade{position:fixed;inset:0;background:#1d1712;opacity:0;pointer-events:none;transition:opacity .35s;z-index:30}
body.clean .mk-npc{display:none}
`;

export interface MerchantsOpts {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; world: HouseWorld; stat: Solid[];
  player: CatPlayer; physics: HousePhysics; grow: Grow;
  envAt(x: number, z: number): THREE.Texture;
  start: { x: number; z: number; yaw: number };
  /** 끝 장면·결과 카드 동안 true(상인 멈춤) */
  paused(): boolean;
  /** 잡혀 입구로 옮겨짐(위 화면에 알림) */
  onCaught?(): void;
}
type One = { def: MerchantDef; h: Human; box: Solid; look: ReturnType<typeof lodBody>; env: THREE.Texture | null; home: THREE.Vector3;
  tool: Tool | null; rule: ToolRule | null; shooT: number; notice: number; shoos: number };

export async function createMerchants(o: MerchantsOpts) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const tip = document.createElement('div'); tip.className = 'mk-npc';
  const fade = document.createElement('div'); fade.className = 'mk-fade';
  document.body.append(tip, fade);
  const p = o.player, w = o.world; // 고양이 상태는 늘 p.state 로(reset 하면 새 객체)
  const [lod, toolSrc] = await Promise.all([loadPersonLod(), loadMerchantTools()]);
  const statW = { ...w, solids: o.stat };
  const floorAt = (x: number, z: number, y: number) => Math.max(0, surfaceAt(statW, x, z, y));
  const fx = createMerchantFx(o.scene, o.envAt, floorAt);
  const solids = merchantSolids(o.stat);
  const area = { x0: w.x0, x1: w.x1, z0: w.z0, z1: w.z1, cell: MC.cell, radius: MC.radius };
  const cat = new THREE.Vector3();
  const list: One[] = [];
  let startled = 0, lastJump: unknown = null;
  let held: One | null = null, claim: One | null = null, claimT = -99, freeT = -99, t = 0, introDone = false, tipT = 0, caughtN = 0, busy = false, glanceT = 99;
  const head = new THREE.Vector3();
  const noise: ((pos: THREE.Vector3, loud: number) => void)[][] = [];
  p.onNoise((pos, loud) => { for (const fs of noise) for (const f of fs) f(pos, loud); });

  /** 안고 갈 곳: 입구(시작 자리) 쪽으로 길을 따라 carry m 까지 */
  function carryTo(me: One) {
    const from = me.h.root.position, to = { x: o.start.x, z: o.start.z };
    const path = me.h.nav.path({ x: from.x, z: from.z }, to) ?? [to];
    let left: number = MC.carry, at = { x: from.x, z: from.z };
    for (const q of path) {
      const d = Math.hypot(q.x - at.x, q.z - at.z);
      if (d >= left) { at = { x: at.x + (q.x - at.x) * left / d, z: at.z + (q.z - at.z) * left / d }; left = 0; break; }
      left -= d; at = q;
    }
    return new THREE.Vector3(at.x, 0, at.z);
  }
  /** 다른 상인이 고양이 곁에 있나(×3: 둘이 모여야 안아 듦) */
  const pairNear = (me: One) => list.some((x) => x !== me && x.h.mood() !== 'pet' && Math.hypot(x.h.root.position.x - cat.x, x.h.root.position.z - cat.z) < MC.pair);
  /** 쫓아내는 손짓·도구 가운데: 가까우면 고양이가 놀라 상인 반대쪽(막히면 옆)으로 튐. 좌판 위 고양이는 바닥으로 뛰어내림.
   *  r = 도구 숫자(없으면 옛 손짓 MC.shoo, 옛 ×3 기준 배율) · 놀랐으면 true */
  function startle(from: THREE.Vector3, r?: ToolRule) {
    const s = p.state;
    if (p.held || s.mode === 'air' || o.grow.stage > 0) return false;
    const dx = s.x - from.x, dz = s.z - from.z, d = Math.hypot(dx, dz);
    const q = r ?? MC.shoo, k = r ? Math.sqrt(catScale()) : Math.sqrt(catScale() / 3);
    if (d > q.reach || d < 1e-3) return false;
    for (const down of r ? [false, true] : [false]) for (const f of [1, 0.7, 0.45]) for (const turn of [0, 30, -30, 60, -60, 90, -90]) { // 같은 높이 먼저(좌판 위면 좌판 따라) → 아래로 뛰어내림
      const a = Math.atan2(dx, dz) + turn * D2R, out = q.out * k * f;
      const x = s.x + Math.sin(a) * out, z = s.z + Math.cos(a) * out, y = surfaceAt(w, x, z, s.ground + 0.05);
      if (y < 0 || y > s.ground + 0.05 || s.ground - y > (down ? 1.3 : 0.05) || !fitsAt(w, x, z, s.yaw, y, catScale())) continue;
      const vy = q.hop * k, T = (vy + Math.sqrt(vy * vy + 2 * G * (s.ground - y))) / G;
      if (r && !arcClear(s.x, s.z, s.ground, (x - s.x) / T, vy, (z - s.z) / T, T)) continue; // 뛰는 길에 선반·기둥이 있으면 다른 쪽
      p.breakFree((x - s.x) / T, vy, (z - s.z) / T, r ? 0.25 : 0.2);
      p.sfx.nope();
      if (r?.kind === 'dipper') stamp('m_wet'); // 말썽 도장: 물바가지에 놀람
      startled++; lastJump = { from: [+s.x.toFixed(2), +s.z.toFixed(2), +s.ground.toFixed(2)], to: [+x.toFixed(2), +z.toFixed(2), +y.toFixed(2)], turn };
      return true;
    }
    return false;
  }
  /** 놀라 뛰는 포물선(가운데 세 점)에 고양이 몸(반지름 0.14 · 키 0.3)이 들어갈 자리가 있나 */
  function arcClear(x0: number, z0: number, y0: number, vx: number, vy: number, vz: number, T: number) {
    for (const u of [0.25, 0.5, 0.75]) {
      const tt = T * u, x = x0 + vx * tt, z = z0 + vz * tt, y = y0 + vy * tt - G * tt * tt / 2 + 0.04;
      for (const b of w.solids) if (b.name !== 'human' && x > b.x0 - 0.14 && x < b.x1 + 0.14 && z > b.z0 - 0.14 && z < b.z1 + 0.14 && y < b.y1 && y + 0.3 > b.y0) return false;
    }
    return true;
  }
  /** 잡혀서 내려놓임 → 어두워졌다 입구에서 + 게이지 깎임. 그 0.42초 사이 엔딩이 시작되거나 [한 판 더]면 취소(gen·caughtTimer) */
  let caughtTimer = 0, gen = 0;
  function caught() {
    if (busy || o.paused()) return;
    busy = true; held = null; claim = null; caughtN++;
    fade.style.opacity = '1';
    const g0 = gen;
    caughtTimer = window.setTimeout(() => {
      caughtTimer = 0;
      if (g0 !== gen) return;
      fade.style.opacity = '0'; busy = false;
      if (o.paused()) { caughtN--; return; } // 그 사이 엔딩(낮잠 등)이 시작됨: 고양이는 엔딩이 맡음 — 옮기지도 깎지도 않음
      p.hold(null); p.reset(o.start.x, o.start.z, o.start.yaw, 0);
      o.grow.lose(MC.lose); o.onCaught?.();
    }, 420);
  }
  /** 잡힘 뒤 어둠·옮기기를 취소(엔딩 시작·[한 판 더]) */
  function cancelCaught() {
    gen++;
    if (caughtTimer) { clearTimeout(caughtTimer); caughtN = Math.max(0, caughtN - 1); } // 셈하지 않음(결과 카드 횟수는 marketHud 가 셈)
    caughtTimer = 0; busy = false; fade.style.opacity = '0';
  }

  for (const def of MC.list) {
    const home = new THREE.Vector3(def.at[0], 0, def.at[1]);
    const box: Solid = { name: 'human', x0: 0, x1: 0, z0: 0, z1: 0, y0: 0, y1: 1.85 };
    const fsN: ((pos: THREE.Vector3, loud: number) => void)[] = [];
    noise.push(fsN);
    let me: One | null = null;
    const hw: HumanWorld = {
      catPos: () => p.catPos(),
      catHidden: () => !p.held && !!hideAt(p.state.x, p.state.z, p.state.ground),
      catHide: () => { const s = p.state, h = p.held ? null : hideAt(s.x, s.z, s.ground); return h ? { name: h.name, kind: h.kind } : null; },
      catStage: () => MC.stageMap[Math.min(o.grow.stage, MC.stageMap.length - 1)],
      propsDown: () => o.physics.propsDown().filter((q) => q.pos.distanceTo(home) < MC.home), // 자기 가게 둘레만 치움
      restoreProp: (id) => o.physics.restoreProp(id),
      carryProp: (id, hand) => o.physics.carryProp(id, hand),
      onNoise: (cb) => { fsN.push(cb); },
      onCaught: () => caught(),
      holdCat: (hand, pose) => { if (hand && o.grow.stage === 0) { held = me; p.hold(hand, pose); } else if (!hand) p.hold(null); },
      catHoldPoints: () => p.holdPoints(),
      catWriggle: () => (p.held ? p.wriggle.act : 0),
      bed: () => carryTo(me!),
      canGrab: () => { // 다른 상인이 이미 안았거나 막 잡으러 숙였으면(claim, 3초) 안 됨 → 손짓
        if ((held && held !== me) || (claim && claim !== me && t - claimT < 3) || t - freeT < HOUSE_HUMAN.wriggle.grace) return false; // 뿌리치고 나온 직후엔 다른 상인도 못 잡음(손짓만)
        const ok = MC.pair <= 0 || pairNear(me!);
        if (ok) { claim = me; claimT = t; }
        return ok;
      },
      onSpot: () => { for (const x of list) if (x !== me && x.h.root.position.distanceTo(cat) < 18) x.h.brain.alarm(cat); },
    };
    const h = await createHuman(o.scene, null, hw, {
      start: { x: def.at[0], z: def.at[1], yaw: def.yaw * D2R }, env: o.envAt(def.at[0], def.at[1]), sound: def.id === 'patrol', feet: false,
      cfg: {
        solids, area, hides: MC.hides, routine: merchantRoutine(def),
        shoo: (c) => (me?.tool && me.rule ? toolSteps(c, me.tool, me.rule, fx, (at) => startle(at, me!.rule!)) : swingSteps(c, (at) => startle(at))),
        tune: { sight: MC.sight * def.see, hearHalf: MC.hearHalf * def.hear, grab: MC.grab, lift: MC.lift, backoff: MC.backoff, backStep: MC.backStep, under: MC.under, pickReach: MC.pickReach },
      },
    });
    dressBody(h.body, def, lod); // 삼각형마다 한 색(꼭짓점을 펼침) + 가벼운 몸 면도 같이 펼침 → lodBody 는 그리는 범위만 바꿈
    const rule = MC.tool[def.id] ?? null, face = def.yaw * D2R;
    const stall = new THREE.Vector3(def.at[0] + Math.sin(face) * 0.55 + Math.cos(face) * 0.38, 0, def.at[1] + Math.cos(face) * 0.55 - Math.sin(face) * 0.38);
    stall.y = floorAt(stall.x, stall.z, 1.3) + 0.004;
    const rest = () => ({ pos: stall, axis: new THREE.Vector3(Math.cos(face), 0.28, -Math.sin(face)), face: new THREE.Vector3(0, 1, 0) }); // 바가지: 좌판 위에 입을 위로(손잡이 쪽이 살짝 낮게)
    const tool = toolSrc && rule ? createTool(rule.kind, toolSrc, h.body, o.scene, rest) : null;
    me = { def, h, box, look: lodBody(h.body, lod), env: null, home, tool, rule, shooT: -99, notice: 0, shoos: 0 };
    w.solids.push(box); // 몸 둘레 막힘(고양이가 사람을 뚫지 않게 · 위로 못 뜀) — marketSolids.focus 가 고정 상자 밖 것은 그대로 둠
    list.push(me);
  }

  // 뿌리치기(거실 catEscape 그대로): 안겨 가는 동안 연타 → 옆으로 뛰어내림
  const escape = createEscape({ player: p, world: w, camera: o.camera, dad: () => held?.h ?? null, stage: () => MC.wriggle, over: o.paused, onFree: () => { held = null; claim = null; freeT = t; stamp('m_free'); } });
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 1.1);

  /** 카메라 → 고양이 사이(카메라 쪽 9할)를 가리거나 카메라에 너무 가까운 상인 */
  function blocks(r: THREE.Vector3) {
    const c = o.camera.position, ax = cat.x - c.x, az = cat.z - c.z, l2 = ax * ax + az * az || 1;
    const u = Math.max(0, Math.min(0.9, ((r.x - c.x) * ax + (r.z - c.z) * az) / l2));
    return Math.hypot(c.x + ax * u - r.x, c.z + az * u - r.z) < 0.42 || Math.hypot(c.x - r.x, c.z - r.z) < 0.7;
  }
  /** 쫓지 않을 때(말썽 없음): 가게 둘레에서 서성이는 고양이를 notice 초 보면 도구로 쫓아냄(같은 상인 cool 초에 한 번) */
  function calmShoo(me: One, dt: number, md: string) {
    const s = p.state, r = me.h.root.position, b = me.h.brain;
    const near = Math.hypot(cat.x - r.x, cat.z - r.z), face = me.def.yaw * D2R;
    const stallD = me.def.route ? near : Math.hypot(cat.x - (me.home.x + Math.sin(face) * 0.7), cat.z - (me.home.z + Math.cos(face) * 0.7));
    const ok = md === 'routine' && !p.held && !busy && (introDone || me.def.id !== 'fish') && b.seen() && near < CALM.near && stallD < CALM.stall &&
      s.ground < CALM.up && t - me.shooT > CALM.cool && !hideAt(s.x, s.z, s.ground);
    me.notice = ok ? me.notice + dt : 0;
    if (me.notice < CALM.notice || s.mode === 'air') return;
    me.notice = 0; me.shooT = t; me.shoos++;
    const m = b.mover;
    b.perform([...toolSteps({ body: me.h.body, S: b.steps, m, cat, icon: me.h.icon }, me.tool!, me.rule!, fx, (at) => startle(at, me.rule!))], 'shoo');
  }
  function intro() { // 장치 C: 생선 상인이 고양이를 보고 손짓 한 번(잡지 않음)
    const f = list.find((x) => x.def.id === 'fish');
    if (!f) return;
    introDone = true;
    const b = f.h.brain, m = b.mover;
    f.h.icon('see', 1.4);
    const c = { body: f.h.body, S: b.steps, m, cat, icon: f.h.icon };
    b.perform([b.steps.turn(() => yawTo(m.pos, { x: cat.x, z: cat.z })), ...(f.tool && f.rule ? toolSteps(c, f.tool, f.rule, fx) : swingSteps(c)), b.steps.anim('Idle_No_Loop', { secs: 0.9, fade: 0.3 })]);
    tip.textContent = '상인에게 들키면 쫓아와요'; tip.classList.add('on'); tipT = 2.6; glanceT = 0;
  }

  const api = {
    list,
    escape,
    /** 시험·끝 장면: 지금 고양이를 안고 있는 상인 id */
    holder: () => held?.def.id ?? null,
    get caughtCount() { return caughtN; },
    /** 잡힘 뒤 어둠(0.42초) 중: 빅캣 시작을 미룸(bigcat.ts) */
    get busy() { return busy; },
    get introDone() { return introDone; },
    byId: (id: string) => list.find((x) => x.def.id === id)!,
    /** 장치 C 동안 카메라가 잠깐 생선 상인 쪽을 봄: 볼 곳 · 무게(0~1), 아니면 null */
    glance() {
      const S = MC.intro.secs + 0.6;
      if (glanceT >= S) return null;
      const f = list.find((x) => x.def.id === 'fish')!;
      f.h.body.headPos(head);
      return { at: head, w: 0.75 * Math.sin(Math.PI * Math.min(1, glanceT / S)) };
    },
    /** 매 화면(또는 시험 고정 걸음) */
    update(dt: number) {
      if (o.paused()) { if (busy) cancelCaught(); return; } // 엔딩이 시작되면 잡힘 어둠·옮기기 취소
      t += dt;
      cat.copy(p.catPos());
      o.camera.updateMatrixWorld(); pm.multiplyMatrices(o.camera.projectionMatrix, o.camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
      for (const me of list) {
        me.h.update(dt);
        const r = me.h.root.position, b = me.box;
        b.x0 = r.x - 0.2; b.x1 = r.x + 0.2; b.z0 = r.z - 0.2; b.z1 = r.z + 0.2;
        me.look.set(r.distanceTo(o.camera.position) > MC.lod);
        sph.center.set(r.x, 0.9, r.z);
        me.h.root.visible = fr.intersectsSphere(sph) && (me === held || !blocks(r)) && r.distanceTo(o.camera.position) < MC.hide; // 화면 밖 · 카메라와 고양이 사이를 가리는 · 아주 먼(hide m) 상인은 안 그림(뼈 계산은 그대로)
        const e = o.envAt(r.x, r.z);
        if (e !== me.env) { me.env = e; lightBody(me.h.body, e); me.tool?.light(e); }
        if (me.tool) {
          if (me.h.driver() === 'player') me.tool.drop(); // 빅캣 도망: 도구를 떨어뜨리고 뜀
          const md = me.h.mood();
          me.tool.update(dt, { busy: BUSY.has(md) || me === held, atRest: md === 'routine' && r.distanceTo(me.home) < 0.6, show: me.h.root.visible, near: r.distanceTo(o.camera.position) < MC.toolFar });
          calmShoo(me, dt, md);
        }
      }
      fx.update(dt);
      escape.update();
      glanceT += dt;
      if (!introDone && t > MC.intro.at) {
        const f = list.find((x) => x.def.id === 'fish');
        const free = !!f && !held && !p.held && ['routine', 'hear', 'investigate', 'search'].includes(f.h.mood()); // 쫓거나 안고 있는 중엔 소개 장면으로 끊지 않음
        if (f && free && ((f.h.root.position.distanceTo(cat) < MC.intro.near && f.h.brain.seen()) || t > MC.intro.latest)) intro();
        else if (t > MC.intro.latest && !free) introDone = true; // 이미 쫓기고 있으면 소개는 건너뜀
      }
      if (tipT > 0 && (tipT -= dt) <= 0) tip.classList.remove('on');
    },
    /** [한 판 더]: 제자리·일과 처음부터 */
    reset() {
      cancelCaught();
      held = null; claim = null; freeT = -99; t = 0; introDone = false; caughtN = 0; tip.classList.remove('on');
      fx.clear();
      for (const me of list) {
        me.tool?.reset(); me.shooT = -99; me.notice = 0; me.shoos = 0;
        const m = me.h.brain.mover;
        m.pos.set(me.def.at[0], 0, me.def.at[1]); m.yaw = me.def.yaw * D2R; m.v = 0;
        me.h.brain.forceRoutine(0);
      }
    },
    /** 빅캣 등: 상인 도구를 그 자리에 떨어뜨림(도망하는 머리로 바뀌면 저절로 떨어뜨림 · reset 에 되돌림) */
    dropTools() { for (const me of list) me.tool?.drop(); },
    /** 시험용: 상인 id 가 지금 도구로 쫓아냄(쫓지 않는 중일 때) */
    testShoo(id: string) { const me = list.find((x) => x.def.id === id); if (!me?.tool) return false; me.notice = CALM.notice; me.shooT = -99; const b = me.h.brain;
      me.shooT = t; me.shoos++; b.perform([b.steps.turn(() => yawTo(b.mover.pos, { x: cat.x, z: cat.z })), ...toolSteps({ body: me.h.body, S: b.steps, m: b.mover, cat, icon: me.h.icon }, me.tool, me.rule!, fx, (at) => startle(at, me.rule!))], 'shoo'); return true; },
    /** 시험용: 도구 상태 · 놀라 물러난 횟수 · 효과 */
    toolInfo: () => ({ startled, lastJump, fx: fx.info(), list: list.map((x) => ({ id: x.def.id, kind: x.rule?.kind, shoos: x.shoos, vis: !!x.tool?.group.visible, dropped: !!x.tool?.dropped, at: x.tool ? x.tool.group.position.toArray().map((v) => +v.toFixed(2)) : null })) }),
    /** 시험용: 상인 상태 */
    info: () => list.map((x) => ({ id: x.def.id, mood: x.h.mood(), x: +x.h.root.position.x.toFixed(2), z: +x.h.root.position.z.toFixed(2), far: x.look.far, tris: x.look.tris(), seen: x.h.brain.seen() })),
  };
  return api;
}
export type Merchants = Awaited<ReturnType<typeof createMerchants>>;
