// 꼬마 광부 모양 + 움직임(통통 걷기, 착지 찌그러짐, 숨쉬기, 곡괭이질). 코드로만 만든 둥근 저폴리(약 250 삼각형).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';

export interface Miner {
  root: THREE.Group; // 표면에 세워지는 그룹: 위쪽 = 표면 바깥, 앞쪽 = +z
  setHatColor(c: number): void;
  /** 0~1: 걷는 빠르기(0이면 가만히) */
  setWalk(v: number): void;
  /** 곡괭이 휘두르기. 내려치는 순간에 onImpact */
  swing(onImpact?: () => void): void;
  /** 점프(밥 던질 때 등 작은 기쁨) */
  hop(): void;
  /** 0(낮)~1(밤): 이마 랜턴이 빛난다 */
  setNight(n: number): void;
  update(dt: number): void;
}

const S = RULES.miner.height / 0.35;

export function createMiner(hatColor = 0xffd54a): Miner {
  const root = new THREE.Group();
  const bodyG = new THREE.Group(); // 찌그러짐이 적용되는 그룹(발 아래가 기준)
  root.add(bodyG);
  root.scale.setScalar(S);

  const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
  const bodyMat = lam(0xff9f6b), hatMat = lam(hatColor), dark = lam(0x2a2f55);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff6c8 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 7), bodyMat);
  body.position.y = 0.14; body.scale.set(1, 0.95, 0.95);
  bodyG.add(body);

  const hat = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
  hat.position.y = 0.205; hat.scale.set(1, 0.85, 1);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.016, 12), hatMat);
  brim.position.y = 0.205;
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.28), hatMat);
  ridge.position.y = 0.335;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), lampMat);
  lamp.position.set(0, 0.26, 0.145);
  bodyG.add(hat, brim, ridge, lamp);
  const gc = document.createElement('canvas'); gc.width = gc.height = 64;
  const gx = gc.getContext('2d')!, gg = gx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gg.addColorStop(0, 'rgba(255,248,200,1)'); gg.addColorStop(0.3, 'rgba(255,230,140,.55)'); gg.addColorStop(1, 'rgba(255,220,120,0)');
  gx.fillStyle = gg; gx.fillRect(0, 0, 64, 64);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  glow.position.set(0, 0.26, 0.17); glow.scale.setScalar(0.34); glow.visible = false;
  bodyG.add(glow);

  const eyeGeo = new THREE.SphereGeometry(0.017, 5, 4);
  for (const x of [-0.05, 0.05]) {
    const e = new THREE.Mesh(eyeGeo, dark);
    e.position.set(x, 0.165, 0.125); e.scale.z = 0.6;
    bodyG.add(e);
  }
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.07), lam(0x9a6a45));
  bag.position.set(0, 0.14, -0.14);
  bodyG.add(bag);

  const feet: THREE.Mesh[] = [];
  for (const x of [-0.06, 0.06]) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), dark);
    f.position.set(x, 0.025, 0.02); f.scale.set(1, 0.6, 1.3);
    bodyG.add(f); feet.push(f);
  }

  // 곡괭이: 오른쪽 어깨 축에서 휘두른다
  const arm = new THREE.Group();
  arm.position.set(0.15, 0.15, 0.02);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.26, 5), lam(0x7a5233));
  handle.position.set(0, 0, 0.1); handle.rotation.x = Math.PI / 2;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.028, 0.03), lam(0xcfd6e6));
  head.position.set(0, 0, 0.22);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.03, 5, 4), bodyMat);
  hand.position.set(0, 0, 0.02);
  arm.add(handle, head, hand);
  bodyG.add(arm);

  let t = 0, phase = 0, walk = 0, walkTarget = 0, landing = 0, hopT = 1;
  let swingT = 1, impact: (() => void) | undefined, impacted = true;

  return {
    root,
    setHatColor: (c) => hatMat.color.setHex(c),
    setWalk: (v) => { walkTarget = v; },
    swing(onImpact) { swingT = 0; impact = onImpact; impacted = false; },
    hop() { hopT = 0; },
    setNight(n) {
      lampMat.color.setRGB(1 + n * 1.5, 0.96 + n * 1.2, 0.78 + n * 0.5); // 밤엔 더 밝게(톤매핑 위로)
      (glow.material as THREE.SpriteMaterial).opacity = n; glow.visible = n > 0.02;
    },
    update(dt) {
      t += dt;
      walk += (walkTarget - walk) * (1 - Math.exp(-14 * dt));
      const prev = phase;
      phase += dt * 11 * walk;
      if (walk > 0.3 && Math.floor(phase / Math.PI) !== Math.floor(prev / Math.PI)) landing = 1; // 땅에 닿는 순간
      landing = Math.max(0, landing - dt * 6);

      const bounce = Math.abs(Math.sin(phase)) * walk;
      let y = bounce * 0.055;
      let sy = 1 + (Math.cos(phase * 2) * 0.05) * walk - landing * 0.16;
      let sxz = 1 - (sy - 1) * 0.6;
      // 숨쉬기
      const breathe = Math.sin(t * 2.6) * 0.025 * (1 - walk);
      sy += breathe; sxz -= breathe * 0.5;
      // 작은 점프
      if (hopT < 1) { hopT += dt * 2.6; const h = Math.sin(Math.min(hopT, 1) * Math.PI); y += h * 0.12; sy += h * 0.1; if (hopT >= 1) landing = 1; }

      bodyG.position.y = y;
      bodyG.scale.set(sxz, sy, sxz);
      bodyG.rotation.x = 0.12 * walk; // 앞으로 살짝 기울기
      bodyG.rotation.z = Math.sin(phase) * 0.08 * walk; // 뒤뚱
      feet[0].position.z = 0.02 + Math.sin(phase) * 0.05 * walk;
      feet[1].position.z = 0.02 - Math.sin(phase) * 0.05 * walk;

      // 곡괭이: 평소엔 어깨에 걸치듯 위로, 휘두르면 내려침
      let armRot = -1.1 + Math.sin(phase) * 0.3 * walk;
      if (swingT < 1) {
        swingT += dt / 0.24;
        const k = Math.min(swingT, 1);
        armRot = k < 0.45 ? THREE.MathUtils.lerp(-1.1, -2.5, k / 0.45) : THREE.MathUtils.lerp(-2.5, 0.5, Math.min(1, (k - 0.45) / 0.2));
        if (k >= 0.65 && !impacted) { impacted = true; landing = Math.max(landing, 0.5); impact?.(); }
        if (k >= 0.65) armRot = THREE.MathUtils.lerp(0.5, -1.1, (k - 0.65) / 0.35);
      }
      arm.rotation.x = armRot;
    },
  };
}
