// 집고양이 동작 시험장: 단순한 방(바닥·벽·식탁)과 컵 하나. 컵은 물리 엔진 없이 간단한 계산으로 밀리고 떨어진다.
import * as THREE from 'three';

export interface Box { x0: number; x1: number; z0: number; z1: number; h: number }

export function buildRoom(scene: THREE.Scene, table: Box) {
  const mat = (c: number, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), mat(0xd9b48a, 0.9));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // 마루 줄(바닥 미끄러짐이 눈에 보이게)
  const lines = new THREE.Group();
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xc49e74 });
  for (let i = -20; i <= 20; i++) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.006, 8), lineMat);
    l.rotation.x = -Math.PI / 2; l.position.set(i * 0.18, 0.001, 0); lines.add(l);
  }
  scene.add(lines);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 3), mat(0xf1e6d3, 1));
  wall.position.set(0, 1.5, 1.6); wall.rotation.y = Math.PI; wall.receiveShadow = true; scene.add(wall);
  const wall2 = new THREE.Mesh(new THREE.PlaneGeometry(8, 3), mat(0xe9dcc6, 1));
  wall2.position.set(-1.6, 1.5, 0); wall2.rotation.y = Math.PI / 2; wall2.receiveShadow = true; scene.add(wall2);

  const wood = mat(0x9a6a45, 0.7);
  const top = 0.03;
  const w = table.x1 - table.x0, d = table.z1 - table.z0;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, top, d), wood);
  slab.position.set((table.x0 + table.x1) / 2, table.h - top / 2, (table.z0 + table.z1) / 2);
  slab.castShadow = slab.receiveShadow = true; scene.add(slab);
  for (const [lx, lz] of [[table.x0 + 0.05, table.z0 + 0.05], [table.x1 - 0.05, table.z0 + 0.05], [table.x0 + 0.05, table.z1 - 0.05], [table.x1 - 0.05, table.z1 - 0.05]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, table.h - top, 0.045), wood);
    leg.position.set(lx, (table.h - top) / 2, lz); leg.castShadow = leg.receiveShadow = true; scene.add(leg);
  }
}

/** 컵: 놓인 자리에서 앞발 공에 밀리고(위치 제약), 가장자리를 넘으면 기울며 떨어져 바닥에서 통통 튀고 눕는다 */
export function createCup(scene: THREE.Scene, table: Box) {
  const R = 0.034, HGT = 0.095;
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.86, HGT, 28, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x5aa6d8, roughness: 0.35, side: THREE.DoubleSide }));
  body.position.y = HGT / 2; body.castShadow = true; g.add(body);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(R * 0.86, 28), body.material);
  bottom.rotation.x = -Math.PI / 2; bottom.position.y = 0.002; g.add(bottom);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 16, Math.PI), body.material);
  handle.rotation.z = -Math.PI / 2; handle.position.set(0, HGT * 0.55, -R); handle.rotation.y = Math.PI / 2; handle.castShadow = true; g.add(handle);
  scene.add(g);

  const home = new THREE.Vector3();
  const pos = new THREE.Vector3(), vel = new THREE.Vector3();
  let tilt = 0, tiltV = 0, wobble = 0, wobbleV = 0, state: 'rest' | 'fall' | 'floor' = 'rest', touched = 0;
  const dir = new THREE.Vector3();

  function reset(p: THREE.Vector3) {
    home.copy(p); pos.copy(p); vel.set(0, 0, 0); tilt = tiltV = wobble = wobbleV = 0; state = 'rest'; touched = 0; apply();
  }
  function apply() {
    g.position.copy(pos);
    // 기울기는 밀린 방향(+x, 고양이 왼쪽)으로, 바닥 모서리를 축으로
    g.rotation.set(0, 0, -(tilt + wobble));
  }
  /** paw: 앞발 끝 공(세계 좌표), r: 공 반지름. 반환 = 이번에 닿았나 */
  function push(paw: THREE.Vector3, r: number, dt: number) {
    if (state !== 'rest') return false;
    if (paw.y < pos.y - 0.005 || paw.y > pos.y + HGT + r) return false;
    dir.set(pos.x - paw.x, 0, pos.z - paw.z);
    const d = dir.length(), need = R + r;
    if (d >= need || d < 1e-5) return false;
    dir.multiplyScalar(1 / d);
    const before = pos.clone();
    pos.addScaledVector(dir, need - d);
    vel.copy(pos).sub(before).multiplyScalar(1 / Math.max(dt, 1e-4));
    if (!touched) wobbleV += 2.2; // 처음 닿으면 살짝 흔들
    touched++;
    return true;
  }
  function update(dt: number) {
    if (dt <= 0) return;
    // 흔들림 스프링
    wobbleV += (-160 * wobble - 9 * wobbleV) * dt; wobble += wobbleV * dt;
    if (state === 'rest') {
      if (pos.x > table.x1) { state = 'fall'; vel.y = 0; vel.x = Math.max(vel.x, 0.15); tiltV = 7; }
      else vel.multiplyScalar(Math.exp(-dt * 30));
    } else if (state === 'fall') {
      vel.y -= 9.81 * dt; pos.addScaledVector(vel, dt);
      tiltV += 14 * dt; tilt += tiltV * dt;
      if (pos.y <= 0) {
        pos.y = 0;
        if (Math.abs(vel.y) > 0.6) { vel.y = -vel.y * 0.28; vel.x *= 0.5; tiltV *= -0.4; }
        else { state = 'floor'; vel.y = 0; }
      }
    } else {
      vel.x *= Math.exp(-dt * 4); pos.x += vel.x * dt;
      // 옆으로 눕기(반지름 높이)
      const want = Math.PI / 2;
      tiltV += ((want - tilt) * 60 - tiltV * 9) * dt; tilt += tiltV * dt;
      pos.y = Math.max(0, Math.sin(Math.min(tilt, want)) * R * 0.9 - 0.0);
    }
    apply();
  }
  return { group: g, reset, push, update, state: () => state, pos, R, HGT };
}
