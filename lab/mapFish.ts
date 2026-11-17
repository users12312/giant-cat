// 낚시(한 맵 계획 3단계): 남쪽 호수 나루 끝(shared/mapPoints.ts fishSpot)에서 [낚시] → 던지기 → 찌가 둥둥 → 입질(찌 쑥·'!'·소리·금색 [당기기!]) → 1초 안에 누르면
// 물고기가 튀어 올라 나에게 오고 광석 조각이 지갑으로(mapFeel.gain). 너무 일찍 = "아직이에요", 늦으면 = "놓쳤어요", 1.5m 넘게 움직이면 조용히 그만.
// 온라인: 던지기·당기기만 서버에 보내고, 무는 순간('bite')과 결과('fish')는 서버가 알려 준다(mapOnline). 혼자 모드: shared/fish.ts 로 스스로 뽑고 판정.
// 그림: 낚싯대·줄·찌·물결·튀는 물고기·물방울·반짝이를 나와 남(낚시 동작 a = 5)까지 모두 동적 메시 하나에 담는다(그리기 1번). 캐릭터 자세는 Miner.fishPose.
// 게임 숫자는 shared/rules.ts fish, 아래 LOOK 은 연출 숫자.
import * as THREE from 'three';
import type { Miner } from '../src/miner/miner';
import type { ActView } from '../src/ui/actButton';
import { fishSfx } from '../src/ui/soundBtn';
import { isPc } from '../src/ui/device';
import { RULES } from '../shared/rules';
import { FISH_SPOTS, POND, fishSpot, inWater } from '../shared/mapPoints';
import { fishMovedAway, fishValue, lateAfterMs, reelJudge, rollFish, type FishKind } from '../shared/fish';
import { FEEL, type MapFeel } from './mapFeel';
import type { LabStats } from './mapOnline';

const F = RULES.fish;
/** 연출 숫자(게임 숫자 아님) */
const LOOK = {
  rodLen: 1.7, castDist: 4.6, waterY: 0.11,
  holdPitch: 0.55, castSec: 0.34, releaseAt: 0.27, flySec: 0.55, flyH: 1.6,
  leapSec: 0.8, leapH: 1.5, missSec: 0.6, maxV: 9000,
  fishSize: [1.2, 1.8, 1.6], fishCol: [0x8fc6e8, 0x5d8fc9, 0xffcf3a],
};
type State = 'idle' | 'cast' | 'wait' | 'bite' | 'reel' | 'catch' | 'miss';

export interface FishCtx {
  scene: THREE.Scene; ui: HTMLElement; me: Miner; pos: THREE.Vector3; st: LabStats; feel: MapFeel;
  minerH: number; handY: number;
  toast(s: string): void;
  /** 몸을 이 방향(yaw)으로 돌리기(mapInput mover.face) */
  face(yaw: number): void;
  /** 광부복으로(정장으로는 낚시 못 함) */
  toMiner(): void;
  online(): { cast(): void; reel(): void; anglers(): Miner[] } | null;
  /** 광장(lab/hub): 낚시 자리(없으면 마을 나루 끝 FISH_SPOTS) · 던지는 쪽을 가르는 호수 가운데 x · 잡았을 때 받는 양(없으면 지갑 광석 fishValue) */
  spots?: readonly { x: number; z: number }[];
  pondX?: number;
  onCatch?(k: FishKind): number;
}
export interface MapFish {
  /** F·스페이스·큰 단추: 나루 끝이거나 낚시 중이면 낚시 행동을 하고 true */
  act(): boolean;
  /** 큰 단추 모양(낚시와 상관없으면 null) */
  view(): ActView | null;
  /** 시점 돌려 주기 목표(나루 끝에 서 있을 때 찌 떨어질 곳) */
  look(): { x: number; z: number } | null;
  /** 내 동작 번호 5(낚시 중)인가 */
  fishing(): boolean;
  update(dt: number, camera: THREE.Camera): void;
  /** 온라인 서버 알림: 지금 물었다 · 결과 · 던지기 거절 */
  bite(): void;
  result(k: number | undefined, got: number | undefined, miss: 'early' | 'late' | undefined): void;
  rejected(): void;
}

// ── 도형 틀(꼭짓점 색 · 흰색 부분은 tint 를 곱함)
function tpl(g: THREE.BufferGeometry, color: number | ((y: number) => number)) {
  const n = g.index ? g.toNonIndexed() : g;
  n.computeVertexNormals();
  const p = n.getAttribute('position'), c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { col.set(typeof color === 'number' ? color : color(p.getY(i))); c.set([col.r, col.g, col.b], i * 3); }
  return { pos: p.array as Float32Array, nor: n.getAttribute('normal').array as Float32Array, col: c, n: p.count };
}
type Tpl = ReturnType<typeof tpl>;
function merge(...ts: Tpl[]): Tpl {
  const n = ts.reduce((s, t) => s + t.n, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const t of ts) { pos.set(t.pos, o); nor.set(t.nor, o); col.set(t.col, o); o += t.n * 3; }
  return { pos, nor, col, n };
}
const ROD = merge(tpl(new THREE.CylinderGeometry(0.02, 0.042, 1, 6, 1).translate(0, 0.5, 0), 0x8a5a34), tpl(new THREE.CylinderGeometry(0.042, 0.042, 0.24, 7, 1).translate(0, 0.1, 0), 0xd9a066),
  tpl(new THREE.TorusGeometry(0.05, 0.015, 4, 8).rotateY(Math.PI / 2).translate(0.05, 0.24, 0), 0x4a4a55));
const LINE = tpl(new THREE.CylinderGeometry(0.011, 0.011, 1, 3, 1, true).translate(0, 0.5, 0), 0xf6f6f2);
const BOB = merge(tpl(new THREE.SphereGeometry(0.16, 10, 7), (y) => (y > 0.01 ? 0xe8584a : 0xfdf8f0)), tpl(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 4).translate(0, 0.22, 0), 0xe8584a));
const RING = tpl(new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2), 0xe9f7fb); // 흰 물결(퍼지며 물색으로)
const FISH = merge(tpl(new THREE.SphereGeometry(0.2, 10, 7).scale(0.55, 0.8, 1.25), (y) => (y < -0.06 ? 0xf4e8d4 : 0xffffff)),
  tpl(new THREE.ConeGeometry(0.15, 0.24, 4).rotateX(-Math.PI / 2).scale(0.35, 1, 1).translate(0, 0, -0.33), 0xffffff),
  tpl(new THREE.SphereGeometry(0.03, 5, 4).translate(0.09, 0.05, 0.13), 0x2a2230), tpl(new THREE.SphereGeometry(0.03, 5, 4).translate(-0.09, 0.05, 0.13), 0x2a2230));
const DROP = tpl(new THREE.OctahedronGeometry(0.06, 0), 0xffffff);

const _m = new THREE.Matrix4(), _nm = new THREE.Matrix3(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);
const nowMs = () => performance.now();

export function createMapFish(c: FishCtx): MapFish {
  const sfx = fishSfx();
  // ── 동적 메시 하나
  const geo = new THREE.BufferGeometry();
  const P = new Float32Array(LOOK.maxV * 3), N = new Float32Array(LOOK.maxV * 3), C = new Float32Array(LOOK.maxV * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'fishing'; mesh.frustumCulled = false; mesh.visible = false;
  c.scene.add(mesh);
  let nv = 0;
  function put(t: Tpl, m: THREE.Matrix4, tint = 0xffffff, mix = 0) {
    if (nv + t.n > LOOK.maxV) return;
    _nm.getNormalMatrix(m); _c.set(tint);
    const e = m.elements, ne = _nm.elements;
    for (let i = 0; i < t.n; i++) {
      const k = i * 3, o = (nv + i) * 3, x = t.pos[k], y = t.pos[k + 1], z = t.pos[k + 2], a = t.nor[k], b = t.nor[k + 1], d = t.nor[k + 2];
      P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const nx = ne[0] * a + ne[3] * b + ne[6] * d, ny = ne[1] * a + ne[4] * b + ne[7] * d, nz = ne[2] * a + ne[5] * b + ne[8] * d, l = Math.hypot(nx, ny, nz) || 1;
      N[o] = nx / l; N[o + 1] = ny / l; N[o + 2] = nz / l;
      for (let j = 0; j < 3; j++) { const tc = t.col[k + j], cc = j === 0 ? _c.r : j === 1 ? _c.g : _c.b; C[o + j] = tc >= 0.99 ? cc : tc * (1 - mix) + cc * mix; }
    }
    nv += t.n;
  }
  /** 막대(아래 끝 a → 위 끝 b) */
  function stick(t: Tpl, a: THREE.Vector3, b: THREE.Vector3, tint?: number) {
    _v.subVectors(b, a); const len = _v.length();
    if (len < 1e-3) return;
    _q.setFromUnitVectors(UP, _v.divideScalar(len));
    put(t, _m.compose(a, _q, _s.set(1, len, 1)), tint);
  }

  // ── '!' 머리 위 표시
  const bang = document.createElement('div');
  bang.textContent = '!';
  bang.style.cssText = 'position:fixed;left:0;top:0;z-index:var(--gc-z-tag);pointer-events:none;display:none;font:400 54px/1 var(--gc-font);color:var(--gc-gold);-webkit-text-stroke:3px var(--gc-wood);paint-order:stroke fill;text-shadow:0 3px 0 var(--gc-wood)';
  c.ui.appendChild(bang);

  // ── 내 낚시 상태
  let st: State = 'idle', t = 0, cd = 0, yaw0 = 0;
  const castAt = new THREE.Vector3(), target = new THREE.Vector3(), lookV = new THREE.Vector3(); // 던진 자리 · 찌 떨어질 곳 · 시점 목표
  let solo: { k: FishKind; bite: number } | null = null, bitePending = false, waitT = 0;
  let catchK: FishKind = 0, catchGot = 0;
  let pitch = LOOK.holdPitch;
  const hand = new THREE.Vector3(), tip = new THREE.Vector3(), bob = new THREE.Vector3(), fishP = new THREE.Vector3();
  const drops: { p: THREE.Vector3; v: THREE.Vector3; life: number; col: number; star: boolean }[] = [];
  let ripple = 1, rippleBig = false; // 물결 나이(0~1)

  const spotOf = (x: number, z: number) => (c.spots ? c.spots.findIndex((s) => Math.hypot(x - s.x, z - s.z) <= F.spotR) : fishSpot(x, z));
  const SPOTS = c.spots ?? FISH_SPOTS;
  const atSpot = () => spotOf(c.pos.x, c.pos.z) >= 0;
  /** 찌가 떨어질 곳: 나루 끝에서 호수 쪽(남쪽, 가운데로 살짝) */
  function aimFrom(x: number, z: number, out: THREE.Vector3) {
    yaw0 = Math.atan2(-Math.sign(x - (c.pondX ?? POND.x)) * 0.35, 1);
    return out.set(x + Math.sin(yaw0) * LOOK.castDist, LOOK.waterY, z + Math.cos(yaw0) * LOOK.castDist);
  }
  function splash(p: THREE.Vector3, n: number, col = 0xd8f1fb, star = false) {
    for (let i = 0; i < n && drops.length < 24; i++) {
      const a = Math.random() * Math.PI * 2, s = star ? 1.6 + Math.random() * 1.6 : 0.8 + Math.random() * 1.2;
      drops.push({ p: p.clone(), v: new THREE.Vector3(Math.cos(a) * s, (star ? 1.5 : 2.4) + Math.random() * 1.5, Math.sin(a) * s), life: star ? 0.7 : 0.55, col, star });
    }
  }
  function reset(gap: number = F.castGapSec) {
    st = 'idle'; t = 0; cd = gap; solo = null; bitePending = false;
    c.me.fishPose?.(false);
  }
  function startBite() {
    st = 'bite'; t = 0; ripple = 0; rippleBig = true;
    sfx.bite(); splash(bob, 4);
    if (!isPc()) navigator.vibrate?.([30, 40, 30]);
  }
  function miss(why: 'early' | 'late') {
    st = 'miss'; t = 0;
    c.toast(why === 'early' ? '아직이에요 · 물고기가 달아났어요' : '놓쳤어요');
    sfx.miss(); splash(bob, 5); ripple = 0; rippleBig = false;
  }
  function caught(k: FishKind, got: number) {
    st = 'catch'; t = 0; catchK = k; catchGot = got;
    fishP.copy(bob);
    sfx.catch(k); splash(bob, k === 2 ? 10 : 7);
    if (k === 2) splash(bob, 8, 0xfff3a0, true);
    ripple = 0; rippleBig = true;
    dispatchEvent(new CustomEvent('gc:wallet', { detail: { k: 'ore', hold: LOOK.leapSec * 1000 + FEEL.fly.sec * 1000 + 120 } })); // 숫자는 조각이 지갑에 닿을 때
  }

  function cast() {
    if (cd > 0) { c.toast('잠깐만요'); return; }
    st = 'cast'; t = 0; castAt.copy(c.pos); aimFrom(c.pos.x, c.pos.z, target);
    c.face(yaw0); c.toMiner(); c.me.fishPose?.(true);
    c.me.toss(undefined, 0.9); sfx.cast();
    const on = c.online();
    if (on) on.cast();
    else { const r = rollFish(Math.random); solo = { k: r.k, bite: nowMs() + r.waitMs }; }
  }
  function reel() {
    c.me.swing(undefined, 0.85);
    const on = c.online();
    if (on) { on.reel(); st = 'reel'; t = 0; return; }
    if (!solo) return;
    const r = reelJudge(nowMs(), solo.bite, false);
    if (r === 'ok') {
      const got = c.onCatch ? c.onCatch(solo.k) : fishValue(solo.k);
      if (!c.onCatch) c.st.coins = Math.min(RULES.town.walletMax.ore, c.st.coins + got);
      caught(solo.k, got);
    }
    else miss(r);
  }

  /** 낚시꾼 한 명 그리기: 낚싯대(손 → 끝) + 줄 + 찌(있으면) */
  function drawAngler(m: Miner, p: number, b: THREE.Vector3 | null) {
    const r = m.root;
    if (m.slots.hand) m.slots.hand.getWorldPosition(hand);
    else hand.set(Math.sin(r.rotation.y) * 0.35, c.handY, Math.cos(r.rotation.y) * 0.35).add(r.position);
    const y = r.rotation.y, cp = Math.cos(p);
    tip.set(Math.sin(y) * cp, Math.sin(p), Math.cos(y) * cp).multiplyScalar(LOOK.rodLen).add(hand);
    stick(ROD, hand, tip);
    if (b) { stick(LINE, b, tip); put(BOB, _m.makeTranslation(b.x, b.y, b.z)); }
    else { _v.copy(tip).setY(tip.y - 0.45); stick(LINE, _v, tip); }
  }

  return {
    act() {
      if (st === 'idle') { if (!atSpot()) return false; cast(); return true; }
      if (st === 'cast' || st === 'wait' || st === 'bite') { reel(); return true; }
      return true; // 결과 연출 중에는 눌러도 아무것도 안 함
    },
    view() {
      if (st === 'bite') return { label: '당기기!', hot: true };
      if (st === 'cast' || st === 'wait') return { label: '기다려요', sub: '찌를 봐요', off: true };
      if (st !== 'idle') return { label: '낚시', off: true };
      if (!atSpot()) return null;
      return cd > 0 ? { label: '낚시', sub: '잠깐만요', off: true } : { label: '낚시', sub: '던지기' };
    },
    look() {
      if (st !== 'idle') return target;
      const i = spotOf(c.pos.x, c.pos.z);
      return i >= 0 ? aimFrom(SPOTS[i].x, SPOTS[i].z, lookV) : null;
    },
    fishing: () => st !== 'idle',
    bite() {
      if (st === 'wait') startBite();
      else if (st === 'cast') bitePending = true; // 찌가 아직 날아가는 중이면 내려앉자마자
    },
    result(k, got, why) {
      if (st === 'idle') return;
      if (got !== undefined && k !== undefined) caught(Math.max(0, Math.min(2, k)) as FishKind, got);
      else miss(why ?? 'late');
    },
    rejected() { if (st !== 'idle') reset(0.3); },
    update(dt, camera) {
      cd = Math.max(0, cd - dt); t += dt;
      // 낚시 중 너무 멀리 가면 조용히 그만(서버도 같은 거리로 취소)
      if ((st === 'cast' || st === 'wait' || st === 'bite' || st === 'reel') && fishMovedAway(castAt.x, castAt.z, c.pos.x, c.pos.z)) reset(0.2);
      // 상태 진행
      let p = LOOK.holdPitch, bobOn = false;
      if (st === 'cast') {
        const k = t / LOOK.castSec;
        p = k < 0.65 ? LOOK.holdPitch + (1.85 - LOOK.holdPitch) * Math.sin((k / 0.65) * Math.PI / 2) : k < 1 ? 1.85 - (1.85 - 0.2) * ((k - 0.65) / 0.35) : 0.2 + (LOOK.holdPitch - 0.2) * Math.min(1, (k - 1) * 3);
        const u = (t - LOOK.releaseAt) / LOOK.flySec;
        if (u >= 0) {
          bobOn = true;
          if (u >= 1) { st = 'wait'; t = 0; waitT = 0; ripple = 0; rippleBig = false; sfx.plop(); splash(target, 4); bob.copy(target); if (bitePending) { bitePending = false; startBite(); } }
          else bob.lerpVectors(tip, target, u).setY(THREE.MathUtils.lerp(tip.y, target.y, u) + Math.sin(u * Math.PI) * LOOK.flyH);
        }
      }
      if (st === 'wait') {
        waitT += dt; bobOn = true;
        bob.copy(target); bob.y += Math.sin(waitT * 2.4) * 0.022 + (Math.sin(waitT * 7.3) > 0.97 ? -0.02 : 0); // 잔잔히 + 가끔 톡(살짝)
        if (solo && nowMs() >= solo.bite) startBite();
      } else if (st === 'bite') {
        bobOn = true; p = LOOK.holdPitch - 0.08;
        bob.copy(target); bob.y -= 0.13 + Math.abs(Math.sin(t * 22)) * 0.05; bob.x += Math.sin(t * 31) * 0.03; // 쑥 잠기며 바르르
        if (solo && nowMs() > solo.bite + lateAfterMs(false)) miss('late');
        if (!solo && t > lateAfterMs(true) / 1000 + 3) reset(); // 서버 답이 끝내 없으면
      } else if (st === 'reel') {
        bobOn = true; p = 1.25; bob.copy(target); bob.y -= 0.08;
        if (t > 3) reset(); // 서버 답이 없음
      } else if (st === 'catch') {
        const u = Math.min(1, t / LOOK.leapSec);
        p = 1.25 - 0.5 * u;
        _v.set(c.pos.x, c.me.root.position.y + c.minerH * 0.75, c.pos.z);
        fishP.lerpVectors(bob, _v, u).y += Math.sin(u * Math.PI) * LOOK.leapH;
        if (u >= 1) {
          c.feel.gain(_v.setY(_v.y + 0.9), catchGot);
          if (catchK === 2) { c.toast(`황금 물고기!${catchGot > 0 ? ` +${catchGot}` : ''}`); c.me.hop(); splash(fishP, 10, 0xfff3a0, true); }
          else if (catchK === 1) c.toast(`큰 물고기!${catchGot > 0 ? ` +${catchGot}` : ''}`);
          reset();
        }
      } else if (st === 'miss') {
        p = LOOK.holdPitch + 0.4 * Math.max(0, 1 - t / LOOK.missSec);
        if (t >= LOOK.missSec) reset();
      }
      pitch += (p - pitch) * (1 - Math.exp(-18 * dt));

      // 그리기
      nv = 0;
      const mine = st !== 'idle';
      if (mine) drawAngler(c.me, pitch, bobOn ? bob : null);
      if (st === 'catch') {
        const s = LOOK.fishSize[catchK], u = t / LOOK.leapSec, flash = catchK === 2 && Math.sin(t * 40) > 0;
        _q.setFromEuler(new THREE.Euler(-0.9 + u * 1.6, Math.atan2(_v.x - bob.x, _v.z - bob.z), Math.sin(t * 30) * 0.35));
        put(FISH, _m.compose(fishP, _q, _s.setScalar(s)), flash ? 0xfff8d8 : LOOK.fishCol[catchK], 0);
        if (u < 0.85) stick(LINE, fishP, tip); // 줄에 매달려 끌려옴
      }
      const on = c.online();
      if (on) for (const m of on.anglers()) { // 남: 낚싯대 + 앞 물 위 찌(둥둥)
        const r = m.root, y = r.rotation.y;
        _v.set(r.position.x + Math.sin(y) * LOOK.castDist, LOOK.waterY + Math.sin(nowMs() / 400 + r.id) * 0.02, r.position.z + Math.cos(y) * LOOK.castDist);
        drawAngler(m, LOOK.holdPitch, inWater(_v.x, _v.z) ? _v : null);
      }
      if (ripple < 1 && (mine || ripple > 0)) { // 물결: 퍼지며 물색으로 옅어짐
        ripple = Math.min(1, ripple + dt / (rippleBig ? 0.9 : 1.3));
        const sc = (rippleBig ? 0.35 : 0.2) + ripple * (rippleBig ? 1.1 : 0.7), at = st === 'catch' || st === 'miss' ? bob : target;
        put(RING, _m.compose(_v.set(at.x, LOOK.waterY + 0.005, at.z), _q.identity(), _s.set(sc, 1, sc)), 0x5fb8d2, 0.1 + ripple * 0.9);
      } else if (st === 'wait' && Math.sin(waitT * 2.4) > 0.995) { ripple = 0; rippleBig = false; }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.life -= dt; d.v.y -= 9 * dt; d.p.addScaledVector(d.v, dt);
        if (d.life <= 0 || (!d.star && d.p.y < LOOK.waterY - 0.05)) { drops.splice(i, 1); continue; }
        put(DROP, _m.compose(d.p, _q.identity(), _s.setScalar(d.star ? 1.4 * Math.min(1, d.life * 3) : 0.8)), d.col);
      }
      mesh.visible = nv > 0;
      if (nv > 0) {
        geo.setDrawRange(0, nv);
        for (const k of ['position', 'normal', 'color'] as const) { const a = geo.getAttribute(k) as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, nv * 3); a.needsUpdate = true; }
      }
      // '!' 머리 위
      if (st === 'bite') {
        _v.set(c.pos.x, c.me.root.position.y + c.minerH * 1.35, c.pos.z).project(camera);
        const s = 1 + 0.25 * Math.max(0, 1 - t * 6);
        bang.style.display = _v.z < 1 ? 'block' : 'none';
        bang.style.transform = `translate(${((_v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((-_v.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px) translate(-50%,-100%) scale(${s.toFixed(2)})`;
      } else bang.style.display = 'none';
    },
  };
}
