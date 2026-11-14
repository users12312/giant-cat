// 타격 반응: 곡괭이가 닿을 때 소리·폰 진동·화면 살짝 떨림, 광석이 깨질 때 소리 + 광석 자리에서 떠오르는 '+N'.
// 사기(동전)·곡괭이 올리기·털 줍기 소리도 여기서. 혼자 모드는 mapLab 이, 온라인은 서버 메시지('mined'·'wallet')를 받은 mapOnline 이 부른다.
// 소리는 src/audio/sfx.ts(코드 합성, 음소거 상태를 따름). 움직임 줄이기 설정이면 화면 떨림·떠오르기를 뺀다. 숫자는 shared/rules.ts feel.
import * as THREE from 'three';
import { uiSfx } from '../src/ui/soundBtn';
import { isPc } from '../src/ui/device';
import { RULES } from '../shared/rules';
import type { Zone } from './mapWorld';
import type { MineArea } from './mapMine';
import type { LabStats } from './mapOnline';

const F = RULES.feel;
const STYLE_ID = 'gc-feel-style';
const CSS = `
.gc-float{position:fixed;left:0;top:0;z-index:var(--gc-z-tag);pointer-events:none;display:none;white-space:nowrap;
  font:400 26px/1 var(--gc-font);color:var(--gc-gold);-webkit-text-stroke:2px var(--gc-wood);paint-order:stroke fill;
  text-shadow:0 2px 0 var(--gc-wood);will-change:transform,opacity}
.clean .gc-float{display:none!important}
`;

export interface MapFeel {
  /** 곡괭이가 광석에 닿은 순간 */
  hit(z: Zone): void;
  /** 광석이 깨짐: got = 받은 광석 값 */
  broke(z: Zone, got: number): void;
  coin(): void;
  upgrade(): void;
  fur(): void;
  /** 혼자 모드: 지갑이 늘면(사기·곡괭이·털) 소리. 매 프레임 */
  watch(st: LabStats): void;
  /** 카메라 자리에 더할 떨림(m). mapLab 이 camera.position 에 더한다 */
  readonly shake: THREE.Vector3;
  /** 매 프레임, 카메라가 정해진 뒤에 */
  update(dt: number, camera: THREE.Camera): void;
}

export function createMapFeel(ui: HTMLElement, area: MineArea): MapFeel {
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS; document.head.appendChild(s);
  }
  const sfx = uiSfx(); // 소리 단추와 같은 묶음(따로 만들면 단추로 꺼도 이 소리는 안 꺼짐)
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const shake = new THREE.Vector3();
  let shakeT = 0;

  // 떠오르는 '+N': DOM 하나를 다시 씀
  const el = document.createElement('div'); el.className = 'gc-float'; ui.appendChild(el);
  const at = new THREE.Vector3(), v = new THREE.Vector3();
  let floatT = -1;

  const oreY = (z: Zone) => area.groundY(z.pos.x, z.pos.z) ?? 0;
  let last: { coins: number; snacks: number; fur: number; pick: number } | null = null;

  return {
    hit(z) {
      if (z.ore) sfx.pickaxeHit(z.ore.type);
      if (!isPc()) navigator.vibrate?.(F.vibrateMs);
      if (!calm.matches) shakeT = F.shakeSec;
    },
    broke(z, got) {
      if (z.ore) sfx.oreBreak(z.ore.type);
      sfx.coin();
      at.set(z.pos.x, oreY(z) + F.floatLift, z.pos.z);
      el.textContent = `+${got}`;
      floatT = 0;
    },
    coin: () => sfx.coin(),
    upgrade: () => sfx.upgrade(),
    fur: () => sfx.furPickup(),
    watch(st) {
      if (last) {
        if (st.snacks > last.snacks) sfx.coin();
        if (st.pick > last.pick) sfx.upgrade();
        if (st.fur > last.fur) sfx.furPickup();
      }
      last = { coins: st.coins, snacks: st.snacks, fur: st.fur, pick: st.pick };
    },
    shake,
    update(dt, camera) {
      // 화면 떨림: 남은 시간만큼 줄어드는 무작위 흔들림
      if (shakeT > 0) {
        shakeT = Math.max(0, shakeT - dt);
        const a = F.shakeM * (shakeT / F.shakeSec);
        shake.set((Math.random() * 2 - 1) * a, (Math.random() * 2 - 1) * a, (Math.random() * 2 - 1) * a);
      } else shake.set(0, 0, 0);
      // '+N' 떠오르기: 광석 자리를 화면 좌표로 옮기고 위로 오르며 흐려짐
      if (floatT < 0) return;
      floatT += dt / F.floatSec;
      v.copy(at).project(camera);
      if (floatT >= 1 || v.z > 1 || v.z < -1) { el.style.display = 'none'; if (floatT >= 1) floatT = -1; return; }
      const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight - (calm.matches ? 0 : floatT * F.floatPx);
      el.style.display = 'block';
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${(1 + 0.25 * Math.max(0, 1 - floatT * 5)).toFixed(3)})`;
      el.style.opacity = String(floatT < 0.6 ? 1 : 1 - (floatT - 0.6) / 0.4);
    },
  };
}
