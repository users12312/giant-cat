// 뿌리치기(11-26 사장님 '아빠 피하기 어려우니 잡혀도 뿌리칠 수 있게'): 아빠가 안아 가는 동안(들어 올리는 중 포함, mood 'pet') 연타하면 버둥 게이지(catWriggle)가 참 →
// 가득 = 아빠 팔에서 빠져나와 옆으로 뛰어내림(머리 쪽 먼저, 바닥 또는 가까운 가구 위 — 벽·가구 속·아빠 몸에 안 끼는 자리를 미리 골라 그리로 포물선) ·
// 아빠는 휘청 → 고개 젓기(humanBrain.escape: 경계도 조금 오름 · grace 초 동안 다시 못 잡음 · 수납장 치우기 없음).
// 화면: 위쪽 가운데 작은 띠 '연타해서 뿌리치기!' + 게이지(+ PC 스페이스·←→ / 폰 [점프]·좌우). 저녁 무릎 위·끝난 뒤·큰 고양이는 대상 아님. 숫자 HOUSE_HUMAN.wriggle
import type * as THREE from 'three';
import { HOUSE_HUMAN } from '../../shared/rules/house';
import { HR, catScale } from '../../shared/houseScale';
import { surfaceAt, ceilingAt, pushCapsule, bodyBlockers, inside, type HouseWorld } from '../../shared/houseWorld';
import type { CatPlayer } from '../catmove/catPlayer';

const W = HOUSE_HUMAN.wriggle, G = 9.81, D2R = Math.PI / 180;
const CSS = `
.hr-wr{position:fixed;left:50%;top:calc(52px + env(safe-area-inset-top));transform:translateX(-50%);z-index:22;display:none;align-items:center;gap:8px;white-space:nowrap;
  background:#ffc94a;color:#4a2a14;border-radius:999px;padding:5px 12px;font:800 13px system-ui,"Malgun Gothic",sans-serif;box-shadow:0 2px 8px rgba(60,40,20,.25);pointer-events:none}
.hr-wr.on{display:flex}
.hr-wr .bar{width:min(24vw,120px);height:10px;border-radius:999px;background:#fff1cf;overflow:hidden;position:relative}
.hr-wr .bar i{position:absolute;inset:0;width:0;border-radius:999px;background:linear-gradient(90deg,#ef8a3a,#e2553f)}
.hr-wr small{font-weight:700;font-size:11px;opacity:.8}
.hr-wr.kick{animation:hr-wr-kick .18s}
@keyframes hr-wr-kick{50%{transform:translateX(-50%) scale(1.08) rotate(-2deg)}}
.hr-wr.free{background:#8cc58a;color:#fff;animation:hr-wr-kick .3s}
.hr-wr.free small{display:none}
@media (max-width:600px){.hr-wr{top:calc(116px + env(safe-area-inset-top));gap:6px;padding:4px 10px;font-size:12px}.hr-wr .bar{width:70px}.hr-wr small{font-size:10px}}
body.clean .hr-wr{display:none}
`;

export interface EscapeHooks {
  player: CatPlayer; world: HouseWorld; camera: THREE.Camera;
  /** 지금 아빠(없으면 null): 기분 · 뿌리침 받기(true 면 손을 놓음) */
  dad(): { root: THREE.Object3D; mood(): string; brain?: { escape?(): boolean } } | null;
  stage(): number;
  over(): boolean;
  /** 빠져나옴(방석에 내려놓는 '잡힘'이 아님) */
  onFree(): void;
}

export function createEscape(o: EscapeHooks) {
  const p = o.player, w = o.world;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const hud = document.createElement('div'); hud.className = 'hr-wr';
  const touch = document.body.classList.contains('cp-touch');
  hud.innerHTML = `<b>연타해서 뿌리치기!</b><span class="bar"><i></i></span><small>${touch ? '[점프] 연타 · 좌우로 흔들기' : '스페이스 연타 · ←→ 번갈아'}</small>`;
  document.body.appendChild(hud);
  const fill = hud.querySelector('i') as HTMLElement, label = hud.querySelector('b') as HTMLElement;
  let freeT = -1, lastPress = 0, frees = 0;

  /** 옆으로 뛰어내릴 자리: 고양이 머리 쪽부터 돌려 보며, 바닥 또는 더 낮은 가구 윗면 중 몸이 들어가고 가는 길이 안 막힌 곳.
   *  먼저 카메라에서 보이는 쪽(카메라 → 착지 자리 사이에 아빠 몸이 없는 곳), 없으면 아무 데나 */
  function spot() {
    const s = p.state, MV = HR.move, k = Math.sqrt(catScale() / 0.4);
    const vy = W.hop * k, y0 = s.y, cam = o.camera.position, dad = o.dad()?.root.position;
    const hidden = (x: number, z: number) => { // 카메라 → (x, z) 선분이 아빠 몸(반지름 W.see) 가까이 지나감
      if (!dad) return false;
      const ax = x - cam.x, az = z - cam.z, l2 = ax * ax + az * az || 1, u = Math.max(0, Math.min(1, ((dad.x - cam.x) * ax + (dad.z - cam.z) * az) / l2));
      return Math.hypot(cam.x + ax * u - dad.x, cam.z + az * u - dad.z) < W.see;
    };
    for (const pass of [0, 1]) for (const dist of W.out) for (const deg of W.turn) {
      const a = s.yaw + deg * D2R, fx = Math.sin(a), fz = Math.cos(a), d = dist * k;
      const x = s.x + fx * d, z = s.z + fz * d;
      if (!pass && hidden(x, z)) continue;
      if (x < w.x0 + MV.half || x > w.x1 - MV.half || z < w.z0 + MV.half || z > w.z1 - MV.half) continue;
      const y = surfaceAt(w, x, z, y0 - 0.02);
      if (y < 0 || ceilingAt(w, x, z, y) - y < MV.height * 1.1) continue;
      if (Math.abs(surfaceAt(w, x + fx * MV.half, z + fz * MV.half, y + MV.stepUp) - y) > MV.stepUp || Math.abs(surfaceAt(w, x - fx * MV.half, z - fz * MV.half, y + MV.stepUp) - y) > MV.stepUp) continue; // 몸 앞뒤가 같은 면(끝에 걸치지 않게)
      if (pushCapsule(bodyBlockers(w, y + MV.stepUp, y + MV.height, MV.radius * 0.5), x, z, fx, fz, MV.half, MV.radius * 1.15)) continue; // 벽·가구·아빠 몸에 끼임
      const T = (vy + Math.sqrt(vy * vy + 2 * G * (y0 - y))) / G;
      let clear = true;
      for (let u = 0.15; u < 0.95 && clear; u += 0.15) { // 가는 길(포물선)이 가구·벽을 지나지 않게(아빠 몸은 빼고: 품에서 바로 나가므로)
        const t = u * T, px = s.x + fx * d * u, pz = s.z + fz * d * u, py = y0 + vy * t - G * t * t / 2;
        clear = !w.solids.some((b) => b.name !== 'human' && b.y0 < py + MV.height && b.y1 > py + 0.01 && inside(b, px, pz, MV.radius));
      }
      if (clear) return { vx: fx * d / T, vy, vz: fz * d / T, x, y, z, T };
    }
    return null;
  }

  function free() {
    const j = spot();
    if (!j) return false; // 둘레가 다 막힘: 게이지는 가득인 채로 다음 화면에 다시(아빠가 걸어가면 곧 자리가 남)
    if (!o.dad()?.brain?.escape?.()) return false;
    p.breakFree(j.vx, j.vy, j.vz, W.lock);
    p.sfx.takeoff();
    o.onFree();
    freeT = performance.now(); frees++;
    return true;
  }

  return {
    /** 시험용: 빠져나온 횟수 · 지금 게이지 */
    get frees() { return frees; },
    get gauge() { return p.wriggle.gauge; },
    /** 시험용: 지금 자리에서 뛰어내릴 곳 */
    spot,
    update() {
      const dad = o.dad(), stg = Math.round(o.stage());
      const on = p.held && p.heldPose === 'carry' && dad?.mood() === 'pet' && !o.over() && stg < W.need.length;
      p.wriggle.on = on;
      p.wriggle.need = W.need[Math.min(stg, W.need.length - 1)];
      if (on && p.wriggle.full) free();
      const showFree = freeT > 0 && performance.now() - freeT < 900;
      hud.classList.toggle('on', on || showFree);
      hud.classList.toggle('free', showFree && !on);
      label.textContent = showFree && !on ? '뿌리쳤다!' : '연타해서 뿌리치기!';
      fill.style.width = `${Math.round((showFree && !on ? 1 : p.wriggle.gauge) * 100)}%`;
      if (on && p.wriggle.presses !== lastPress) { hud.classList.remove('kick'); void hud.offsetWidth; hud.classList.add('kick'); }
      lastPress = p.wriggle.presses;
    },
  };
}
export type Escape = ReturnType<typeof createEscape>;
