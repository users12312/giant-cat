// 와르르 손맛(11-27, 이야기·빠른 판 둘 다 — 책 도미노·장치·낱개 모두): 물건 사건(떨어짐·쓰러짐·깨짐)이 짧은 사이에 이어진 덩어리의 물건 수 N 으로
//  ① 카메라 흔들기(N 에 비례, 끝 장면·안긴 동안·사진 시점·'움직임 줄이기' 설정이면 안 함) ② '×N 와르르!' 글씨(덩어리 가운데 화면 자리)
//  ③ 부딪힘 소리 음·크기가 덩어리를 따라 올라감(catHouse onImpact 가 tone() 을 봄) ④ 큰 덩어리(N ≥ slowN)는 한 번 잠깐 느리게 + 쿵
//  ⑤ 바닥에 세게 닿으면 둥근 먼지(깨짐 먼지와 같은 것). 숫자 RULES.chain.juice
import * as THREE from 'three';
import { RULES } from '../../shared/rules';

const J = RULES.chain.juice;
const CSS = `
.cw-pop{position:fixed;left:0;top:0;z-index:22;pointer-events:none;white-space:nowrap;opacity:0;transform:translate(-50%,-50%) scale(.5);
  font:900 30px/1 system-ui,"Malgun Gothic",sans-serif;color:#ef8a3a;-webkit-text-stroke:6px #fff8ee;paint-order:stroke fill;transition:opacity .35s,transform .35s}
body.quick .cw-pop{font:400 34px/1 'Jua','Malgun Gothic','Apple SD Gothic Neo',sans-serif;color:#f08a3c}
.cw-pop b{font-weight:inherit;font-size:1.25em;color:#e2553f;margin-right:6px}
.cw-pop.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.cw-pop.bump{animation:cw-bump .22s cubic-bezier(.3,1.8,.5,1)}
.cw-pop.big{font-size:42px}.cw-pop.big b{color:#d8402f}
.cw-pop.out{opacity:0;transform:translate(-50%,-110%) scale(1)}
@keyframes cw-bump{0%{transform:translate(-50%,-50%) scale(1.35)}100%{transform:translate(-50%,-50%) scale(1)}}
@media (max-width:600px){.cw-pop{font-size:24px;-webkit-text-stroke:5px #fff8ee}body.quick .cw-pop{font-size:27px}.cw-pop.big{font-size:32px}}
body.clean .cw-pop{display:none}
`;

export function createChainFx(o: {
  camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement;
  /** 지금 흔들면 안 됨(끝 장면·안긴 동안·사진 시점 등) */
  blocked: () => boolean;
  dust: (x: number, y: number, z: number, r: number) => void;
  boom: (k: number) => void;
  /** 흔들 폭 배율(큰 몸 = 카메라가 멀어 더 크게) */
  scale: () => number;
}) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const pop = document.createElement('div'); pop.className = 'cw-pop'; document.body.appendChild(pop);
  const q = new URLSearchParams(location.search);
  let calm = q.get('shake') === '0';
  try { calm ||= matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* 없음 */ }
  let clock = 0, trauma = 0, slowT = 0, dustT = 0, dustN = 0, shown = 0, outT = -1;
  let cur: { t1: number; ids: Set<string>; c: THREE.Vector3; slowed: boolean } | null = null;
  const log: { t: number; n: number; slow: boolean }[] = [];
  const v = new THREE.Vector3(), off = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const n = () => (cur ? cur.ids.size : 0);

  function place() {
    if (!cur) return;
    const r = o.canvas.getBoundingClientRect();
    v.copy(cur.c).project(o.camera);
    let x = r.width / 2, y = r.height * 0.36;
    if (v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2) { x = (v.x + 1) / 2 * r.width; y = (1 - v.y) / 2 * r.height - Math.min(120, r.height * 0.12); } // 덩어리 조금 위
    const hw = Math.min(r.width / 2 - 8, pop.offsetWidth * 0.6 + 12); // 글씨가 화면 밖으로 잘리지 않게(살짝 커지는 것까지)
    pop.style.left = `${THREE.MathUtils.clamp(x, hw, r.width - hw)}px`;
    pop.style.top = `${THREE.MathUtils.clamp(y, r.height * 0.4, r.height * 0.66)}px`; // 위 가운데 '+N'·말풍선 자리(32%)는 피함
  }
  function show(k: number) {
    pop.innerHTML = `<b>×${k}</b>와르르!`;
    pop.classList.toggle('big', k >= J.big);
    pop.classList.remove('out', 'bump'); void pop.offsetWidth; pop.classList.add('on', 'bump');
    shown = k; outT = -1;
  }
  function close() {
    if (cur && shown) { log.push({ t: +clock.toFixed(2), n: cur.ids.size, slow: cur.slowed }); if (log.length > 40) log.shift(); }
    cur = null;
    if (shown) { pop.classList.add('out'); pop.classList.remove('on'); outT = 0.4; }
    shown = 0;
  }

  const api = {
    /** 물건 사건(catHouse onEvent) */
    event(_kind: string, id: string, at: THREE.Vector3) {
      if (cur && clock - cur.t1 > J.gap) close();
      cur ??= { t1: clock, ids: new Set(), c: new THREE.Vector3(), slowed: false };
      cur.t1 = clock;
      if (cur.ids.has(id)) return;
      cur.ids.add(id);
      const k = cur.ids.size;
      cur.c.lerp(at, 1 / k); // 덩어리 가운데(평균)
      if (k >= 2) trauma = Math.min(J.max, trauma + J.hit + J.perItem * Math.min(k, 12) * 0.25);
      if (k >= J.text) { show(k); place(); }
      if (k === J.slowN && !cur.slowed && !o.blocked()) { cur.slowed = true; slowT = J.slow; trauma = Math.min(J.max, trauma + 0.2); o.boom(1); }
    },
    /** 부딪힘 소리 배율(덩어리를 따라 음·크기가 오름) */
    tone() {
      const k = cur && clock - cur.t1 <= J.gap ? cur.ids.size : 0;
      return { rate: 1 + Math.min(J.pitchMax, k * J.pitch), vol: 1 + Math.min(J.volMax, k * J.vol) };
    },
    /** 부딪힘(catHouse onImpact): 덩어리 중 바닥에 세게 닿으면 둥근 먼지 */
    impact(v0: number, at: THREE.Vector3) {
      if (!cur || n() < 3 || v0 < J.dustV || at.y > J.dustY || clock - cur.t1 > J.gap) return;
      if (clock - dustT > 1) { dustT = clock; dustN = 0; }
      if (dustN >= J.dustMax) return;
      dustN++;
      o.dust(at.x, 0.006, at.z, THREE.MathUtils.clamp(v0 * 0.03, 0.04, 0.09));
    },
    /** 시간 배율(멈칫 = 잠깐 느리게) — 진짜 dt 로 부르고 돌려준 배율을 곱함 */
    timeScale(dt: number) {
      clock += dt;
      if (cur && clock - cur.t1 > J.gap) close();
      if (outT > 0 && (outT -= dt) <= 0) pop.classList.remove('out');
      if (slowT > 0) { slowT -= dt; if (o.blocked()) slowT = 0; return slowT > 0 ? J.slowK : 1; }
      return 1;
    },
    /** 카메라 흔들기: 카메라 자리가 정해진 뒤(매 화면) */
    shake(dt: number) {
      trauma = Math.max(0, trauma - J.decay * dt);
      if (calm || trauma <= 0 || o.blocked()) return;
      const s = trauma * trauma, t = clock * J.hz;
      const nx = Math.sin(t * 1.0) * 0.6 + Math.sin(t * 2.3 + 1.7) * 0.4, ny = Math.sin(t * 1.3 + 4.1) * 0.6 + Math.sin(t * 2.9 + 0.3) * 0.4;
      right.setFromMatrixColumn(o.camera.matrixWorld, 0); up.setFromMatrixColumn(o.camera.matrixWorld, 1);
      const a = J.amp * s * o.scale();
      off.copy(right).multiplyScalar(nx * a).addScaledVector(up, ny * a);
      o.camera.position.add(off);
      o.camera.rotateZ(Math.sin(t * 1.7 + 2.2) * J.roll * s);
      o.camera.updateMatrixWorld();
    },
    /** 새 판 · 끝 장면 */
    reset() { cur = null; trauma = 0; slowT = 0; shown = 0; pop.classList.remove('on', 'bump', 'out'); },
    /** 시험 손잡이 */
    info: () => ({ n: n(), trauma: +trauma.toFixed(3), slow: slowT > 0, calm, log: [...log] }),
  };
  (globalThis as { __chainFx?: unknown }).__chainFx = api;
  return api;
}
export type ChainFx = ReturnType<typeof createChainFx>;
