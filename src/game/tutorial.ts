// 30초 첫 밥 안내: 바위 → 교환소 → 고양이. 통통 튀는 화살표 + 위쪽 한 줄 안내. 첫 밥 뒤에는 영영 사라진다.
import * as THREE from 'three';
import { flight, game, markTutorialDone, tutorialDone } from './state';
import { RULES } from '../../shared/rules';
import { Hud } from '../ui/hud';

export type TutorialStep = 0 | 1 | 2 | 3; // 3 = 끝

export function createTutorial(scene: THREE.Scene, camera: THREE.PerspectiveCamera, hud: Hud, targetOf: (step: 0 | 1 | 2) => THREE.Vector3 | null) {
  let done = tutorialDone();
  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.5, 1, 8).rotateX(Math.PI), // 뾰족한 끝이 아래
    new THREE.MeshBasicMaterial({ color: 0xffd54a, depthTest: false, transparent: true }),
  );
  arrow.renderOrder = 999;
  arrow.visible = false;
  scene.add(arrow);
  const rim = new THREE.Mesh(arrow.geometry, new THREE.MeshBasicMaterial({ color: 0x26305a, depthTest: false, side: THREE.BackSide }));
  rim.scale.setScalar(1.18); rim.renderOrder = 998;
  arrow.add(rim);

  const v = new THREE.Vector3(), p = new THREE.Vector3();
  let t = 0;

  function step(): TutorialStep {
    const s = game.get();
    if (s.feeds >= 1) return 3;
    if (s.food + s.churu >= 1 || flight.count > 0) return 2;
    if (s.stones >= RULES.exchange.food) return 1;
    return 0;
  }

  return {
    get step() { return done ? 3 : step(); },
    update(dt: number, shopOpen: boolean) {
      t += dt;
      const st = done ? 3 : step();
      if (st === 3) {
        if (!done) { done = true; markTutorialDone(); }
        arrow.visible = false; hud.setHint(null); hud.setEdge(null);
        return;
      }
      const target = targetOf(st as 0 | 1 | 2);
      hud.setHint(st === 0 ? '<b>바위</b>를 톡톡! 돌 모으기' : st === 1 ? (shopOpen ? '<b>+1</b>을 눌러 밥 만들기' : '<b>교환소</b>를 톡!') : '<b>고양이 앞</b>으로 가서 <b>밥 주기</b>!');
      if (!target || (st === 1 && shopOpen) || (st === 2 && false)) { arrow.visible = false; hud.setEdge(null); return; }

      // 3D 화살표 (거리에 맞춰 크기 조절)
      const up = v.copy(target).normalize();
      const d = camera.position.distanceTo(target);
      const k = Math.max(0.25, d * 0.03);
      arrow.visible = true;
      arrow.scale.setScalar(k);
      arrow.position.copy(target).addScaledVector(up, k * (1.2 + Math.abs(Math.sin(t * 5)) * 0.8));

      // 화면 밖이면 가장자리 화살표
      p.copy(target).project(camera);
      camera.updateMatrixWorld();
      const behind = v.copy(target).applyMatrix4(camera.matrixWorldInverse).z > 0; // 카메라 뒤쪽
      const W = window.innerWidth, H = window.innerHeight;
      let sx = (p.x * 0.5 + 0.5) * W, sy = (-p.y * 0.5 + 0.5) * H;
      if (behind) { sx = W - sx; sy = H - sy; }
      const m = 34;
      const out = behind || sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40;
      if (!out) { hud.setEdge(null); return; }
      const dx = sx - W / 2, dy = sy - H / 2;
      const sc = Math.min((W / 2 - m) / Math.abs(dx || 1e-3), (H / 2 - 130) / Math.abs(dy || 1e-3));
      hud.setEdge({ x: W / 2 + dx * sc, y: H / 2 + dy * sc, rot: Math.atan2(-dx, dy) });
    },
  };
}
