// 작은 조각 풀: 광석 파편·츄르 부스러기(mapOreFx)·발밑 먼지(mapFootstep). InstancedMesh 하나 = 그리기 1번.
// 칸은 처음에 다 만들어 두고 돌려 쓴다(매 프레임 새로 만들지 않음). 다 쓰면 가장 오래된 칸을 덮어쓴다. 살아 있는 칸이 없으면 안 그림.
import * as THREE from 'three';

export interface BitOpts {
  size: number;
  /** 초. Infinity = 멈춰 있는 조각(나중에 kick 으로 날림) */
  life: number;
  color: THREE.ColorRepresentation;
  /** 0 파편(끝 35% 동안 작아짐) · 1 먼지(빨리 커졌다가 천천히 작아짐) */
  mode?: 0 | 1;
  /** 중력(m/s²) */
  g?: number;
  /** 바닥 높이(여기서 튕김). 없으면 바닥 없음 */
  floor?: number;
  /** 공기 저항(1/s) */
  drag?: number;
  /** 도는 빠르기(rad/s) */
  spin?: number;
}

export interface Bits {
  readonly mesh: THREE.InstancedMesh;
  /** 조각 하나. 돌려준 값은 alive·kick 에 쓰는 표(칸 번호 + 세대) */
  spawn(p: THREE.Vector3, v: THREE.Vector3, o: BitOpts): number;
  alive(id: number): boolean;
  /** 멈춰 있던 조각을 날린다 */
  kick(id: number, v: THREE.Vector3, life: number, g: number): void;
  /** 바로 없앰 */
  kill(id: number): void;
  update(dt: number): void;
}

interface Bit { on: boolean; gen: number; p: THREE.Vector3; v: THREE.Vector3; s: number; life: number; age: number; mode: number; g: number; floor: number; drag: number; spin: number; rx: number; ry: number }

const GEN = 1024; // 표 = 세대 × GEN + 칸

export function createBits(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material, max: number, name = 'fx-bits'): Bits {
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.frustumCulled = false; // 조각이 흩어져 묶음 구가 맞지 않음(수가 적어 그냥 그림)
  mesh.count = 0; mesh.visible = false; mesh.name = name;
  const white = new THREE.Color(1, 1, 1);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < max; i++) { mesh.setColorAt(i, white); mesh.setMatrixAt(i, zero); } // 색은 첫 그리기 전에 넣어 재질을 한 번만 만든다
  scene.add(mesh);
  const list: Bit[] = Array.from({ length: max }, () => ({ on: false, gen: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0, life: 1, age: 0, mode: 0, g: 0, floor: -Infinity, drag: 0, spin: 0, rx: 0, ry: 0 }));
  let next = 0, live = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), col = new THREE.Color();
  const get = (id: number) => { const b = list[id % GEN]; return b && b.on && b.gen === Math.floor(id / GEN) ? b : null; };

  return {
    mesh,
    spawn(p, v, o) {
      let k = -1;
      for (let j = 0; j < max; j++) { const c = (next + j) % max; if (!list[c].on) { k = c; break; } }
      if (k < 0) k = next;
      next = (k + 1) % max;
      const b = list[k];
      if (!b.on) live++;
      b.on = true; b.gen = (b.gen + 1) % 1000; b.p.copy(p); b.v.copy(v); b.s = o.size; b.life = o.life; b.age = 0;
      b.mode = o.mode ?? 0; b.g = o.g ?? 0; b.floor = o.floor ?? -Infinity; b.drag = o.drag ?? 0; b.spin = o.spin ?? 0;
      b.rx = Math.random() * 6.28; b.ry = Math.random() * 6.28;
      mesh.setColorAt(k, col.set(o.color)); mesh.instanceColor!.needsUpdate = true;
      if (k + 1 > mesh.count) mesh.count = k + 1;
      mesh.visible = true;
      return b.gen * GEN + k;
    },
    alive: (id) => !!get(id),
    kick(id, v, life, g) { const b = get(id); if (b) { b.v.copy(v); b.life = life; b.age = 0; b.g = g; b.spin = 8 + Math.random() * 8; } },
    kill(id) { const b = get(id); if (b) b.age = b.life; },
    update(dt) {
      if (live === 0) return;
      let top = 0;
      for (let k = 0; k < mesh.count; k++) {
        const b = list[k];
        if (!b.on) { mesh.setMatrixAt(k, zero); continue; }
        b.age += dt;
        if (b.age >= b.life) { b.on = false; live--; mesh.setMatrixAt(k, zero); continue; }
        top = k + 1;
        if (b.drag) b.v.multiplyScalar(Math.exp(-b.drag * dt));
        b.v.y -= b.g * dt;
        b.p.addScaledVector(b.v, dt);
        if (b.p.y < b.floor) { b.p.y = b.floor; b.v.y = Math.abs(b.v.y) * 0.3; b.v.x *= 0.55; b.v.z *= 0.55; b.spin *= 0.5; }
        b.rx += b.spin * dt; b.ry += b.spin * 0.7 * dt;
        const t = Number.isFinite(b.life) ? b.age / b.life : 0;
        const k01 = b.mode === 1
          ? (t < 0.2 ? Math.sqrt(t / 0.2) : 1 - ((t - 0.2) / 0.8) ** 2) // 먼지: 퍼지며 커졌다 사라짐
          : (t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35); // 파편: 끝에 작아짐
        const s = b.s * Math.max(0, k01) * (b.mode === 1 ? 1 + t * 0.6 : 1);
        m4.compose(b.p, q.setFromEuler(e.set(b.rx, b.ry, 0)), sc.setScalar(s));
        mesh.setMatrixAt(k, m4);
      }
      mesh.count = top;
      mesh.visible = top > 0;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** 면마다 밝기를 구운 각진 조각 모양(빛 없이도 입체로 보임) */
export function facetGeo(detail = 0, sy = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail).scale(1, sy, 1); // 원래 면마다 따로인 점(평평한 면 법선)
  g.computeVertexNormals();
  const n = g.attributes.normal, c = new Float32Array(n.count * 3), key = new THREE.Vector3(0.4, 0.85, 0.35).normalize(), v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i);
    const k = 0.62 + 0.45 * Math.max(0, v.dot(key)) + 0.08 * v.y;
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
