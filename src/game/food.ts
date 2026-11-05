// 밥 던지기: 광부 손에서 고양이 입 쪽으로 포물선 + 꼬리 반짝 + 냠냠.
import * as THREE from 'three';
import { Cat } from '../cat/cat';
import { Fx } from './fx';

const EAT_SECONDS = 3;
interface Flight { mesh: THREE.Mesh; from: THREE.Vector3; t: number; dur: number; h: number; churu: boolean; onLand: () => void }

export function createFoodThrower(scene: THREE.Scene, cat: Cat, fx: Fx, camera: THREE.Camera) {
  const flights: Flight[] = [];
  let eatLeft = 0;
  const head = (() => { let b: THREE.Object3D | null = null; cat.root.traverse((o) => { if (!b && (o as THREE.Bone).isBone && /head/i.test(o.name) && !/end/i.test(o.name)) b = o; }); return b as THREE.Object3D | null; })();
  const tmp = new THREE.Vector3(), up = new THREE.Vector3();

  /** 고양이 입 근처(머리뼈 위치, 없으면 몸 위쪽) */
  function mouth(out: THREE.Vector3) {
    if (head) { head.updateWorldMatrix(true, false); return head.getWorldPosition(out); }
    return out.copy(cat.root.position).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(cat.root.quaternion), 0.9 * cat.root.scale.y);
  }

  const kibbleGeo = new THREE.IcosahedronGeometry(0.5, 0);
  return {
    throwFood(from: THREE.Vector3, churu: boolean, onLand: () => void) {
      const mat = new THREE.MeshBasicMaterial({ color: churu ? 0xff7fb0 : 0xffa94a });
      const mesh = new THREE.Mesh(kibbleGeo, mat);
      mesh.position.copy(from);
      scene.add(mesh);
      const to = mouth(new THREE.Vector3());
      const d = from.distanceTo(to);
      flights.push({ mesh, from: from.clone(), t: 0, dur: 0.5 + d * 0.15, h: 0.25 + d * 0.3, churu, onLand });
    },
    update(dt: number) {
      for (let i = flights.length - 1; i >= 0; i--) {
        const f = flights[i];
        f.t += dt;
        const k = Math.min(f.t / f.dur, 1);
        const to = mouth(tmp);
        up.copy(f.from).add(to).normalize();
        f.mesh.position.lerpVectors(f.from, to, k).addScaledVector(up, 4 * f.h * k * (1 - k));
        const camD = camera.position.distanceTo(f.mesh.position);
        f.mesh.scale.setScalar(Math.max(0.14, camD * 0.016) * (1 + Math.sin(k * Math.PI) * 0.25));
        f.mesh.rotation.x += dt * 9; f.mesh.rotation.y += dt * 7;
        fx.emit('dot', f.mesh.position, new THREE.Vector3(0, 0, 0), f.churu ? 0xff9cc5 : 0xffc977, f.mesh.scale.x * 2.2, 0.35);
        if (k >= 1) {
          flights.splice(i, 1);
          scene.remove(f.mesh); (f.mesh.material as THREE.Material).dispose();
          eatLeft = EAT_SECONDS;
          cat.play('eat');
          const s = Math.max(0.08, camD * 0.012);
          fx.burst('heart', to, up, 5, 0xff8fb1, s * 1.4, 2, 0.9);
          fx.burst('spark', to, up, 8, 0xffe27a, s, 2.4, 0.6);
          f.onLand();
        }
      }
      if (eatLeft > 0) { eatLeft -= dt; if (eatLeft <= 0 && cat.current() === 'eat') cat.play('idle'); }
    },
    mouthPosition: (out: THREE.Vector3) => mouth(out),
  };
}
