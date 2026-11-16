// 새 한 바퀴(?loop=2) 안내: ① 광석 캐기(박자 맞춰 톡!) → ② 등에 짐이 쌓이면 냥님께 → ③ [먹이기] → 끝. 첫 보상이 30초 안에 오게 짧게.
// 말풍선 모양은 lab/mapGuide.ts 와 같다(GUIDE_CSS). 안내가 끝난 뒤에도 짐이 가득 차면 냥님 쪽 화살표를 다시 띄운다.
import * as THREE from 'three';
import { createGuide, type GuideTarget } from '../src/ui/guideArrow';
import { RULES } from '../shared/rules';
import { isPc } from '../src/ui/device';
import { GUIDE_CSS, GUIDE_STYLE_ID } from './mapGuide';
import type { Zone } from './mapWorld';
import type { MineArea } from './mapMine';
import type { CatSlot } from './mapCats';

export interface L2Guide {
  update(dt: number, camera: THREE.Camera, bag: number, bagMax: number, cat: CatSlot | null): void;
  /** 먹였다 */
  fed(): void;
  /** 짐이 가득(true) — 냥님 쪽 화살표 */
  full(on: boolean): void;
}

export function createL2Guide(c: { ui: HTMLElement; zones: Zone[]; area: MineArea; pos: THREE.Vector3; show: boolean }): L2Guide {
  if (!document.getElementById(GUIDE_STYLE_ID)) { const s = document.createElement('style'); s.id = GUIDE_STYLE_ID; s.textContent = GUIDE_CSS; document.head.appendChild(s); }
  const arrow = createGuide(c.ui);
  const tMine: GuideTarget = { id: 'mine', label: '광산', pos: new THREE.Vector3() };
  const tCat: GuideTarget = { id: 'cat', label: '냥님께!', pos: new THREE.Vector3() };
  arrow.setTargets([tMine, tCat]);
  const ores = c.zones.filter((z) => z.kind === 'ore' && z.ore);
  const catZone = c.zones.find((z) => z.kind === 'cat');
  const gate = c.area.toWorld(0, 5);
  let step = c.show ? 0 : 3, doneT = 0, fullOn = false, active: string | null = null;
  const point = (id: string | null) => { if (id !== active) { active = id; arrow.setActive(id); } };

  const bubble = document.createElement('div'); bubble.className = 'gd-bubble';
  const top = document.createElement('div'); top.className = 'gd-top';
  const stepEl = document.createElement('span'); stepEl.className = 'gd-step';
  const skip = document.createElement('button'); skip.type = 'button'; skip.className = 'gd-skip'; skip.textContent = '건너뛰기';
  top.append(stepEl, skip);
  const textEl = document.createElement('div'); textEl.className = 'gd-text';
  const hintEl = document.createElement('div'); hintEl.className = 'gd-hint';
  bubble.append(top, textEl, hintEl);
  if (step < 3) c.ui.appendChild(bubble);
  skip.addEventListener('click', () => { step = 3; bubble.remove(); });
  let shown = '';
  const say = (s: string, t: string, h: string) => { const k = s + t + h; if (k === shown) return; shown = k; stepEl.textContent = s; textEl.textContent = t; hintEl.textContent = h; };

  return {
    fed() { if (step < 2) { step = 2; doneT = RULES.guide.doneSec; bubble.classList.add('done'); } },
    full(on) { fullOn = on; },
    update(dt, camera, bag, bagMax, cat) {
      if (catZone) tCat.pos.set(catZone.pos.x, 1.5 + (cat ? Math.min(6, cat.size * 0.6) : 0), catZone.pos.z);
      if (bag >= bagMax) fullOn = true; else if (bag === 0) fullOn = false;
      const pc = isPc();
      if (step === 0 && bag >= RULES.loop2.guideBag) step = 1;
      if (step === 0) {
        let best: Zone | null = null, bd = Infinity;
        if (c.area.open(c.pos.x, c.pos.z)) for (const z of ores) {
          if (!z.ore || z.ore.respawn > 0) continue;
          const d = Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z);
          if (d < bd) { bd = d; best = z; }
        }
        if (best) { tMine.label = '광석'; tMine.pos.set(best.pos.x, (c.area.groundY(best.pos.x, best.pos.z) ?? 0) + 2, best.pos.z); }
        else { tMine.label = '광산'; tMine.pos.set(gate.x, 3, gate.z); }
        say('1/2', '광석을 캐요 · 등에 츄르 짐이 쌓여요', pc ? '고리가 작은 원에 닿을 때 F! (꾹 눌러도 캐져요)' : '고리가 작은 원에 닿을 때 톡! (꾹 눌러도 캐져요)');
        point(best && bd < best.r + 1 ? null : 'mine');
      } else if (step === 1) {
        say('2/2', '냥님께 먹여요!', pc ? '냥님 얼굴 앞에서 F 로 짐을 한꺼번에' : '냥님 얼굴 앞에서 [먹이기]로 짐을 한꺼번에');
        point('cat');
      } else if (step === 2) {
        say('끝!', '냥님이 커졌어요!', '캐고 → 쌓고 → 먹이기. 곡괭이는 캘수록 저절로 진화해요');
        point(fullOn ? 'cat' : null);
        doneT -= dt;
        if (doneT <= 0) { step = 3; bubble.remove(); }
      } else point(fullOn ? 'cat' : null);
      arrow.update(camera, c.pos);
    },
  };
}
