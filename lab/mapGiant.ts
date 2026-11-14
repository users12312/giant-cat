// 거대 냥님(12배~): 큰 밥그릇(조공 자리) · 고개 숙여 먹기 · 땅 흔들림. 숫자는 shared/rules.ts giant.
// 몸 가운데·입 자리(앞발 고정, 뒤로 자람)는 lab/mapCats.ts(bodyCenter·headPoint)가 계산해 넘겨준다.
// 판 목표가 12배라 온라인에서는 밥그릇(25배~)이 안 나온다. 상대 냥님 슬롯은 bowlOn = false(밥그릇·그림자 없음).
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { MAP } from './mapWorld';

const G = RULES.giant;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 냥님 슬롯이 넘겨주는 자리: 입 앞끝(세계)과 앞 방향 단위 벡터 */
export interface GiantAt { head: THREE.Vector3; fx: number; fz: number }

export interface Giant {
  update(size: number, dt: number, t: number, action: string, at: GiantAt): void;
  /** 밥그릇 모드(조공이 그릇으로 감) */
  readonly bowlMode: boolean;
  bowlPos: THREE.Vector3;
  bowlR: number;
  /** 거대할 때 가끔 고개 숙여 먹으라고 신호(true 면 먹기 시작) */
  wantEat(dt: number): boolean;
  /** 땅 흔들림 값(m, 카메라에 더함) */
  shake: THREE.Vector3;
}

export function createGiant(scene: THREE.Scene, shakeOn: boolean, bowlOn = true): Giant {
  const grp = new THREE.Group(); grp.visible = false; scene.add(grp);
  const pts = [[0.0, 0], [0.7, 0.02], [0.92, 0.25], [1.0, 0.55], [0.96, 0.58], [0.86, 0.34], [0.0, 0.3]].map(([r, y]) => new THREE.Vector2(r, y));
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), new THREE.MeshStandardMaterial({ color: 0xb8434f, roughness: 0.8, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.05, 6, 28).rotateX(Math.PI / 2).translate(0, 0.56, 0), new THREE.MeshStandardMaterial({ color: 0xe8b84a, roughness: 0.6 }));
  const fill = new THREE.Mesh(new THREE.CircleGeometry(0.88, 20).rotateX(-Math.PI / 2).translate(0, 0.44, 0), new THREE.MeshStandardMaterial({ color: 0xff9a3c, roughness: 0.5 }));
  bowl.castShadow = bowlOn; bowl.receiveShadow = true;
  grp.add(bowl, rim, fill);
  const g: Giant = {
    bowlMode: false, bowlPos: new THREE.Vector3(), bowlR: 1, shake: new THREE.Vector3(),
    update(size, dt, t, action, at) {
      const b = G.bowl;
      (g as { bowlMode: boolean }).bowlMode = bowlOn && size >= b.startSize;
      grp.visible = g.bowlMode;
      g.bowlR = b.minR + (b.maxR - b.minR) * sm(b.startSize, b.fullSize, size);
      const k = b.ahead + g.bowlR; // 입 앞으로 이만큼
      g.bowlPos.set(at.head.x + at.fx * k, MAP.daisH, at.head.z + at.fz * k);
      grp.position.copy(g.bowlPos); grp.scale.setScalar(g.bowlR * Math.min(1, (size - b.startSize + 2) / 4));
      // 땅 흔들림: 거대냥 이상이 움직일 때만, 아주 약하게
      const s = RULES.giant.shake, moving = action !== 'idle' && action !== 'idle_sit' && action !== 'sit';
      const amp = shakeOn && size >= s.startSize && moving ? (s.amp + s.ampPerSize * size) * sm(s.startSize, s.startSize + 20, size) : 0;
      g.shake.set(Math.sin(t * 31) * amp, Math.sin(t * 47) * amp * 0.7, 0);
    },
    wantEat(dt) {
      if (!g.bowlMode) { eatIn = 10; return false; }
      eatIn -= dt;
      if (eatIn > 0) return false;
      eatIn = G.eatEverySec[0] + Math.random() * (G.eatEverySec[1] - G.eatEverySec[0]);
      return true;
    },
  };
  let eatIn = 10;
  return g;
}
