// 뿅 연기: 옷 갈아입을 때 광부 둘레에 하얀 솜 구름이 퍼졌다가 사라진다(길이는 shared/rules.ts outfit.puffSec).
// 구름 공 7개 = 그리기 7번이지만 0.5초만 있다. 도형은 모두 같이 쓰고, 재질만 연기마다 하나(투명도 따로).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';

export interface Puffs {
  /** owner = 광부 root(연기가 발 자리를 따라감), h = 광부 키(m) */
  puff(owner: THREE.Object3D, h: number): void;
  update(dt: number): void;
}

const N = 7;
const geo = new THREE.IcosahedronGeometry(1, 1); // 80 삼각형, 둥글게 보일 만큼만

interface One { g: THREE.Group; owner: THREE.Object3D; mat: THREE.MeshBasicMaterial; t: number; dirs: THREE.Vector3[]; h: number }

export function createPuffs(scene: THREE.Scene): Puffs {
  const list: One[] = [];
  return {
    puff(owner, h) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xfffaf0, transparent: true, opacity: 0.95, depthWrite: false });
      const g = new THREE.Group();
      g.position.copy(owner.position);
      const dirs: THREE.Vector3[] = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2 + Math.random() * 0.5;
        dirs.push(new THREE.Vector3(Math.cos(a), 0.25 + (i % 3) * 0.3 + Math.random() * 0.15, Math.sin(a)));
        const m = new THREE.Mesh(geo, mat);
        m.renderOrder = 5;
        m.scale.setScalar(0.001);
        g.add(m);
      }
      scene.add(g);
      list.push({ g, owner, mat, t: 0, dirs, h });
    },
    update(dt) {
      const sec = RULES.outfit.puffSec;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.t += dt / sec;
        if (p.t >= 1) { p.g.removeFromParent(); p.mat.dispose(); list.splice(i, 1); continue; }
        p.g.position.copy(p.owner.position);
        p.g.visible = p.owner.visible;
        const k = 1 - (1 - p.t) * (1 - p.t); // 빠르게 퍼졌다가 느려짐
        const s = p.h * (0.16 + 0.22 * Math.sin(Math.min(1, p.t * 1.6) * Math.PI * 0.5));
        p.g.children.forEach((m, j) => {
          const d = p.dirs[j];
          m.position.set(d.x * p.h * (0.15 + 0.45 * k), d.y * p.h * (0.4 + 0.5 * k), d.z * p.h * (0.15 + 0.45 * k));
          m.scale.setScalar(s);
        });
        p.mat.opacity = 0.95 * (1 - THREE.MathUtils.smoothstep(p.t, 0.45, 1));
      }
    },
  };
}
