// 새 한 바퀴(?loop=2): 등에 쌓이는 '츄르 짐'. 나와 AI 모두의 짐 상자를 InstancedMesh 하나로 그린다(그리기 1번).
// 짐이 많을수록 상자가 위로 쌓이고(가득 = rules.loop2.bagBoxes 개), 걸을 때 위쪽일수록 크게 흔들린다. 상자 색은 주황·분홍·크림 번갈아.
// 자리는 캐릭터 root(자리·방향)에서 직접 계산한다(뼈 행렬은 한 프레임 늦어서 달릴 때 뒤처져 보임).
import * as THREE from 'three';
import { RULES } from '../shared/rules';

const L2 = RULES.loop2;
/** 연출 숫자(게임 숫자 아님, m) */
const BOX = { w: 0.36, h: 0.15, d: 0.26, gap: 0.012, back: 0.34, y0: 0.62, sway: 0.035, far: 55 };
const COLORS = [0xff8a1e, 0xff6fa8, 0xffd23f]; // 주황·분홍·노랑(굴 안 주황빛에서도 갈리게 진하게)

export interface BagOwner {
  root: THREE.Object3D;
  /** 짐이 찬 비율(0~1, 넘치면 1 이상 — 희귀 광석) */
  fill(): number;
  /** 이번 프레임 움직이는 빠르기(0~1+) */
  moving(): number;
}

export interface Bags {
  update(dt: number, owners: Iterable<BagOwner>, cam: THREE.Vector3): void;
}

export function createBags(scene: THREE.Scene, maxOwners: number, scale: number): Bags {
  const cap = maxOwners * (L2.bagBoxes + 2);
  const geo = new THREE.BoxGeometry(BOX.w, BOX.h, BOX.d);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (sh) => { // 굴 안에서도 보이게 바탕 밝기 조금
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.32;');
  };
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.frustumCulled = false; mesh.count = 0; mesh.name = 'loop2-bags';
  const col = new THREE.Color();
  for (let i = 0; i < cap; i++) mesh.setColorAt(i, col.setHex(COLORS[i % COLORS.length]));
  scene.add(mesh);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  let t = 0;
  const k = scale / 4; // 캐릭터 배율 MS(4) 기준
  return {
    update(dt, owners, cam) {
      t += dt;
      let n = 0;
      for (const o of owners) {
        const r = o.root;
        if (!r.visible || r.parent === null) continue;
        const f = o.fill();
        if (f <= 0) continue;
        if (cam.distanceToSquared(r.position) > BOX.far * BOX.far) continue;
        const boxes = Math.min(L2.bagBoxes + 2, Math.max(1, Math.ceil(f * L2.bagBoxes - 1e-6)));
        const yaw = r.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
        const mv = o.moving(), ph = t * (6 + mv * 5) + r.id;
        for (let b = 0; b < boxes && n < cap; b++, n++) {
          const up = b / L2.bagBoxes; // 위로 갈수록 크게 흔들림
          const sway = Math.sin(ph - b * 0.35) * BOX.sway * (0.4 + mv) * b * k;
          const lean = Math.sin(ph * 0.5 - b * 0.3) * 0.05 * up;
          const y = r.position.y + (BOX.y0 + b * (BOX.h + BOX.gap)) * k;
          const bx = -fx * BOX.back * k + fz * sway, bz = -fz * BOX.back * k - fx * sway;
          p.set(r.position.x + bx - fx * up * 0.06 * mv, y, r.position.z + bz - fz * up * 0.06 * mv);
          q.setFromEuler(e.set(lean, yaw + (b % 2 ? 0.12 : -0.08), lean * 0.6));
          s.setScalar(k * (b % 3 === 2 ? 0.92 : 1));
          mesh.setMatrixAt(n, m4.compose(p, q, s));
          mesh.setColorAt(n, col.setHex(COLORS[b % COLORS.length])); // 아래부터 주황·분홍·크림(다른 사람 짐이 바뀌어도 내 색은 그대로)
        }
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
