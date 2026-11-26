// 지금 크기로 넘어뜨리거나 밀 수 있는 가까운 물건 위에 작은 반짝임(네 갈래 별, 물건 윗면 바로 위에 떠서 천천히 반짝).
// 11-26 다듬기: 예전 '물건 뒤 둥근 빛 판'은 큰 상자·의자에서 화면을 덮는 흐린 노란 덩어리가 됐음 → 화면에서 늘 같은 작은 크기(화면 높이의 몇 %)로.
// 앞발로 칠 물건(pawFocus)은 조금 크고 또렷하게. 깨지는 물건은 연한 파랑, 그 밖은 따뜻한 노랑. 못 넘기는 물건·이미 떨어진 물건·깨진 것은 안 보임.
// 반짝임 최대 N 개(그리기 N 번). 숫자는 shared/rules/houseMission.ts mark.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { catScale } from '../../shared/houseScale';
import type { HousePhysics } from './catPhysics';

const MK = RULES.houseMission.mark;

/** 네 갈래 별(가는 빛줄기 둘 + 작은 둥근 가운데) — 흰색, 재질 색으로 물들임 */
function sparkTex() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, m = S / 2;
  const core = g.createRadialGradient(m, m, 0, m, m, S * 0.26);
  core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(0.3, 'rgba(255,255,255,.7)'); core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core; g.fillRect(0, 0, S, S);
  const ray = (len: number, w: number, a: number) => { // 끝이 뾰족한 빛줄기(가운데 굵고 끝으로 가늘게)
    g.save(); g.translate(m, m); g.rotate(a);
    const gr = g.createLinearGradient(0, -len, 0, len);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, -len); g.quadraticCurveTo(w * 0.25, -w * 0.25, w, 0); g.quadraticCurveTo(w * 0.25, w * 0.25, 0, len);
    g.quadraticCurveTo(-w * 0.25, w * 0.25, -w, 0); g.quadraticCurveTo(-w * 0.25, -w * 0.25, 0, -len); g.fill(); g.restore();
  };
  ray(S * 0.48, S * 0.09, 0); ray(S * 0.48, S * 0.09, Math.PI / 2); // 위아래·옆
  ray(S * 0.24, S * 0.05, Math.PI / 4); ray(S * 0.24, S * 0.05, -Math.PI / 4); // 짧은 대각
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** focus = 지금 앞발로 칠 물건 id(없으면 null) · active = 표시해도 되는 때(안겨 가는 중·끝 장면엔 끔) · camera = 화면 크기 맞춤(없으면 고양이 크기로) */
export function createMark(scene: THREE.Scene, physics: HousePhysics, cat: () => { x: number; ground: number; z: number }, focus: () => string | null, active: () => boolean,
  camera?: THREE.PerspectiveCamera) {
  const tex = sparkTex();
  const pool: { s: THREE.Sprite; m: THREE.SpriteMaterial; ph: number }[] = [];
  for (let i = 0; i < MK.max; i++) {
    const m = new THREE.SpriteMaterial({ map: tex, color: MK.colors.plain, transparent: true, depthWrite: false, toneMapped: false });
    const s = new THREE.Sprite(m); s.visible = false; s.renderOrder = 5; s.name = 'mark'; scene.add(s);
    pool.push({ s, m, ph: i * 1.9 });
  }
  let t = 0, acc = 1, f: string | null = null, list: ReturnType<HousePhysics['markables']> = [];
  const v = new THREE.Vector3(), fwd = new THREE.Vector3();
  return {
    update(dt: number) {
      t += dt; acc += dt;
      if (!active()) { for (const p of pool) p.s.visible = false; return; }
      const k = Math.max(1, catScale() / 0.4), c = cat();
      if (acc > 0.15) {
        acc = 0; f = focus();
        list = physics.markables(c.x, c.z, MK.range * k, c.ground + (MK.up * k));
        if (camera) { // 카메라 뒤(화면 밖) 물건이 자리를 차지하지 않게
          camera.getWorldDirection(fwd);
          list = list.filter((it) => it.id === f || v.set(it.x - camera.position.x, it.top - camera.position.y, it.z - camera.position.z).dot(fwd) > 0.3 * v.length());
        }
        list = list.slice(0, MK.max);
      }
      // 화면 높이 1 당 세상 길이(그 거리에서) — 반짝임을 늘 같은 화면 크기로
      const perPx = (d: number) => camera ? 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) : 0.6 * catScale();
      pool.forEach((p, i) => {
        const it = list[i];
        if (!it) { p.s.visible = false; return; }
        const hot = it.id === f;
        const tw = 0.5 + 0.5 * Math.sin(t * (hot ? MK.hotSpeed : MK.speed) + p.ph); // 반짝(물건마다 박자 다르게)
        p.s.visible = true;
        p.m.color.setHex(it.fragile ? MK.colors.fragile : MK.colors.plain);
        p.s.position.set(it.x, it.top + MK.lift * Math.min(k, 2.5), it.z);
        const d = camera ? v.copy(p.s.position).sub(camera.position).length() : 1;
        p.s.scale.setScalar(perPx(d) * (hot ? MK.hotPx : MK.px) * (0.8 + 0.3 * tw));
        p.m.rotation = 0.25 * Math.sin(t * 0.9 + p.ph);
        p.m.opacity = (hot ? MK.hotAlpha : MK.alpha) * (0.65 + 0.35 * tw);
      });
    },
  };
}
