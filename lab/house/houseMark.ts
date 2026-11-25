// 지금 크기로 넘어뜨리거나 밀 수 있는 가까운 물건에 은은한 빛 테두리(물건 뒤에 깔리는 부드러운 둥근 빛, 물건이 앞을 가려 둘레만 보임).
// 앞발로 칠 물건은 더 크고 또렷하게. 깨지는 물건은 연한 파랑, 그 밖은 따뜻한 노랑. 못 넘기는 물건·이미 떨어진 물건·깨진 것은 안 보임.
// 빛 판 최대 N 개(그리기 N 번). 숫자는 shared/rules/houseMission.ts mark.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { catScale } from '../../shared/houseScale';
import type { HousePhysics } from './catPhysics';

const MK = RULES.houseMission.mark;

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,.95)'); r.addColorStop(0.75, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** focus = 지금 앞발로 칠 물건 id(없으면 null) · active = 표시해도 되는 때(안겨 가는 중·끝 장면엔 끔) */
export function createMark(scene: THREE.Scene, physics: HousePhysics, cat: () => { x: number; ground: number; z: number }, focus: () => string | null, active: () => boolean) {
  const tex = glowTex();
  const mats = { plain: new THREE.SpriteMaterial({ map: tex, color: MK.colors.plain, transparent: true, depthWrite: false, toneMapped: false }), fragile: new THREE.SpriteMaterial({ map: tex, color: MK.colors.fragile, transparent: true, depthWrite: false, toneMapped: false }) };
  const pool: THREE.Sprite[] = [];
  for (let i = 0; i < MK.max; i++) { const s = new THREE.Sprite(mats.plain); s.visible = false; s.renderOrder = 5; scene.add(s); pool.push(s); }
  let t = 0, acc = 1, f: string | null = null, list: ReturnType<HousePhysics['markables']> = [];
  return {
    update(dt: number) {
      t += dt; acc += dt;
      if (!active()) { for (const s of pool) s.visible = false; return; }
      const k = Math.max(1, catScale() / 0.4), c = cat();
      if (acc > 0.15) { acc = 0; list = physics.markables(c.x, c.z, MK.range * k, c.ground + (MK.up * k)); f = focus(); }
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
      pool.forEach((s, i) => {
        const m = list[i];
        if (!m) { s.visible = false; return; }
        const hot = m.id === f;
        s.visible = true; s.material = m.fragile ? mats.fragile : mats.plain;
        s.position.set(m.x, m.y, m.z);
        s.scale.setScalar(Math.max(MK.minSize, m.size * (hot ? MK.hotScale : MK.scale)) * (1 + 0.06 * pulse));
        s.material.opacity = hot ? MK.hotAlpha : MK.alpha * (0.8 + 0.2 * pulse);
      });
    },
  };
}
