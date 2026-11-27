// 집사 시험장의 가짜 세상: 키보드로 움직이는 가짜 고양이(주황 둥근 몸) + 쓰러뜨릴 가짜 물건 3개 + 소리 알림.
// 고양이(쥐만 함, 0.4배): WASD/화살표(카메라 기준), Shift = 뛰기(3 m/s), H = 숨기(반투명), U = 높은 곳(소파 위 높이) 오르내리기.
// 물건 6개: P = 3개 바닥으로 쏟기 · O = 전부(제자리 = 협탁·거실장 위). 집사가 주워 나르면 carryProp 으로 손에 붙음.
import * as THREE from 'three';
import { blockers, pushCapsule } from '../../shared/houseWorld';
import { SOLIDS, ROOM } from './humanNav';
import { HOUSE_HUMAN } from '../../shared/rules/house';
import { urlNum } from '../../shared/urlNum';
import type { HumanWorld } from './humanBrain';

export function createTestWorld(scene: THREE.Scene) {
  // ---- 가짜 고양이 ----
  const cat = new THREE.Group();
  const furM = new THREE.MeshStandardMaterial({ color: '#e59a4f', roughness: 0.8, transparent: true });
  const bodyM = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), furM);
  bodyM.scale.set(0.85, 0.9, 1.6); bodyM.position.y = 0.15;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 12), furM);
  head.position.set(0, 0.24, 0.2);
  const earG = new THREE.ConeGeometry(0.03, 0.06, 8);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(earG, furM); e.position.set(0.04 * s, 0.31, 0.2); cat.add(e); }
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.22, 4, 8), furM);
  tail.position.set(0, 0.24, -0.22); tail.rotation.x = -0.6;
  cat.add(bodyM, head, tail);
  const CAT_RUN = 3.0, CAT_WALK = 0.9; // 뛰기 약 3 m/s
  // 고양이 단계(?stage=0..3, [ ] 키): 0 아기 0.4배(어깨 약 10 cm) · 1 고양이 0.8 · 2 큰 고양이 1.6 · 3 거대 3.0
  let stage = Math.round(urlNum(new URLSearchParams(location.search), 'stage', 0, 0, 3)); // NaN·Infinity 면 0
  const shape = new THREE.Group(); shape.add(...cat.children); cat.add(shape);
  const setStage = (n: number) => { stage = Math.max(0, Math.min(3, n)); shape.scale.setScalar(HOUSE_HUMAN.stage.size[stage]); };
  setStage(stage);
  cat.position.set(2.25, 0, 1.95); // 처음엔 숨은 채로 방석 자리(H 로 나옴)
  scene.add(cat);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.135, 32), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.6, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.006;
  cat.add(ring);
  let hidden = false, high = false, yaw = Math.PI;
  queueMicrotask(() => setHidden(true));
  const keys = new Set<string>();
  addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'KeyH') setHidden(!hidden);
    if (e.code === 'KeyU') high = !high;
    if (e.code === 'BracketLeft') setStage(stage - 1);
    if (e.code === 'BracketRight') setStage(stage + 1);
    if (e.code === 'KeyP') spill();
    if (e.code === 'KeyO') spill(99);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  function setHidden(v: boolean) { hidden = v; furM.opacity = v ? 0.3 : 1; ring.visible = !v; }

  // ---- 가짜 물건 ----
  type Prop = { id: string; mesh: THREE.Mesh; home: THREE.Vector3; down: boolean; carried: boolean };
  const mk = (id: string, g: THREE.BufferGeometry, col: string, home: [number, number, number]): Prop => {
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }));
    const h = new THREE.Vector3(...home);
    mesh.position.copy(h); scene.add(mesh);
    return { id, mesh, home: h, down: false, carried: false };
  };
  const props: Prop[] = [
    mk('cup', new THREE.CylinderGeometry(0.04, 0.036, 0.09, 18).translate(0, 0.045, 0), '#e8b07a', [-0.5, 0.40, -2.17]),
    mk('ball', new THREE.SphereGeometry(0.045, 16, 12).translate(0, 0.045, 0), '#c9a0d0', [-1.3, 0.505, 1.82]),
    mk('book', new THREE.BoxGeometry(0.2, 0.03, 0.26).translate(0, 0.015, 0), '#b8584a', [0.2, 0.40, -2.17]),
    mk('tissue', new THREE.BoxGeometry(0.22, 0.09, 0.12).translate(0, 0.045, 0), '#f2efe8', [0.75, 0.40, -2.2]),
    mk('toy', new THREE.TorusGeometry(0.05, 0.018, 8, 18).rotateX(Math.PI / 2).translate(0, 0.018, 0), '#7fb0c9', [-0.85, 0.40, -2.15]),
    mk('pen', new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8).rotateZ(Math.PI / 2).translate(0, 0.008, 0), '#2f4f7f', [-1.1, 0.505, 2.05]),
    // 소파 앉는 면 위 사과(집사가 그 칸을 피해 앉는지 시험)
    mk('apple', new THREE.SphereGeometry(0.04, 16, 12).translate(0, 0.04, 0), '#c8443a', [0.8, 0.42, 1.75]),
  ];
  function drop(p: Prop) {
    p.down = true;
    const dir = p.home.z > 0 ? -1 : 1;
    p.mesh.position.set(p.home.x + (Math.random() - 0.5) * 0.5, 0, p.home.z + dir * (0.45 + Math.random() * 0.35));
    p.mesh.rotation.set(Math.PI / 2 * (p.id === 'cup' ? 1 : 0), Math.random() * 6, 0);
  }
  /** P: 서 있는 것 중 3개를 쏟음 · O: 전부(엉망 → 지친 한숨 시험) */
  function spill(n = 3) {
    const up = props.filter((p) => !p.down && !p.carried && p.id !== 'apple').sort(() => Math.random() - 0.5);
    for (const p of up.slice(0, n)) drop(p);
  }
  function dropAt(id: string, x: number, z: number) {
    const p = props.find((q) => q.id === id)!;
    p.down = true; p.mesh.position.set(x, 0, z);
  }

  // ---- 소리 ----
  const noiseCbs: ((pos: THREE.Vector3, loud: number) => void)[] = [];
  const rings: { m: THREE.Mesh; t: number }[] = [];
  function noise(pos: THREE.Vector3, loud: number) {
    for (const cb of noiseCbs) cb(pos, loud);
    const m = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.08, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(pos.x, 0.01, pos.z);
    scene.add(m); rings.push({ m, t: 0 });
  }

  let caught = 0, held = false, gaveUp = 0, safeN = 0;
  const BED = new THREE.Vector3(2.2, 0, 1.9);
  const world: HumanWorld = {
    catPos: () => cat.position,
    catStage: () => stage,
    catHidden: () => hidden,
    propsDown: () => props.filter((p) => p.down && !p.carried).map((p) => ({ id: p.id, pos: p.mesh.getWorldPosition(new THREE.Vector3()), home: p.home })),
    restoreProp(id) {
      const p = props.find((q) => q.id === id)!;
      p.down = false; p.carried = false;
      scene.attach(p.mesh); p.mesh.position.copy(p.home); p.mesh.rotation.set(0, 0, 0);
    },
    onNoise: (cb) => { noiseCbs.push(cb); },
    onPet() { held = true; },
    holdCat(hand) {
      if (hand) { held = true; hand.add(cat); cat.position.set(0, -0.03, 0.08); cat.rotation.set(0, Math.PI / 2, 0); }
      else { scene.attach(cat); cat.position.copy(BED); cat.rotation.set(0, 0, 0); }
    },
    bed: () => BED,
    // 모든 물건: 컵·고리 장난감은 깨지는 것(안전장치 대상)
    props: () => props.map((p) => ({ id: p.id, pos: p.mesh.getWorldPosition(new THREE.Vector3()), fragile: p.id === 'cup' || p.id === 'toy', down: p.down })),
    moveProp(id, pos) {
      const p = props.find((q) => q.id === id)!;
      p.down = false; p.carried = false; scene.attach(p.mesh);
      p.home.copy(pos).add(new THREE.Vector3((safeN++ % 3) * 0.08, 0, 0)); p.mesh.position.copy(p.home); p.mesh.rotation.set(0, 0, 0);
    },
    onGiveUp() { gaveUp++; },
    onCaught() {
      caught++; held = false;
      // 잡히면 고양이 방석(방 오른쪽 앞 구석)으로(안겨 왔으면 이미 거기)
      if (cat.parent === scene) cat.position.copy(BED);
      high = false; setHidden(false);
    },
    carryProp(id, hand) {
      const p = props.find((q) => q.id === id)!;
      if (hand) { p.carried = true; hand.add(p.mesh); p.mesh.position.set(0, -0.02, 0.06); p.mesh.rotation.set(0, 0, 0); }
      else { p.carried = false; scene.attach(p.mesh); }
    },
  };

  const walls = blockers({ solids: SOLIDS, x0: ROOM.x0, x1: ROOM.x1, z0: ROOM.z0, z1: ROOM.z1, ceil: 2.35 }, 0.05, 0.3);
  const mv = new THREE.Vector3();
  /** 키 입력으로 고양이 움직임(cam 기준 앞·옆). bot 이 있으면 그것이 정한 방향 */
  function update(dt: number, camera: THREE.Camera, bot?: (out: THREE.Vector3) => number) {
    let spd = 0;
    mv.set(0, 0, 0);
    if (held) spd = 0;
    else if (bot) spd = bot(mv);
    else {
      const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
      const r = new THREE.Vector3(-f.z, 0, f.x);
      if (keys.has('KeyW') || keys.has('ArrowUp')) mv.add(f);
      if (keys.has('KeyS') || keys.has('ArrowDown')) mv.sub(f);
      if (keys.has('KeyD') || keys.has('ArrowRight')) mv.add(r);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mv.sub(r);
      spd = keys.has('ShiftLeft') || keys.has('ShiftRight') ? CAT_RUN : CAT_WALK;
    }
    if (mv.lengthSq() > 1e-6 && spd > 0) {
      mv.normalize();
      const want = Math.atan2(mv.x, mv.z);
      yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 10);
      cat.position.addScaledVector(mv, spd * dt);
      if (!high) {
        const p = pushCapsule(walls, cat.position.x, cat.position.z, Math.sin(yaw), Math.cos(yaw), 0.05, 0.04);
        if (p) cat.position.set(p.x, 0, p.z);
      }
      cat.position.x = THREE.MathUtils.clamp(cat.position.x, ROOM.x0 + 0.15, ROOM.x1 - 0.15);
      cat.position.z = THREE.MathUtils.clamp(cat.position.z, ROOM.z0 + 0.15, ROOM.z1 - 0.15);
    }
    if (cat.parent === scene) { cat.position.y += ((high ? 0.42 : 0) - cat.position.y) * Math.min(1, dt * 10); cat.rotation.y = yaw; }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.t += dt;
      r.m.scale.setScalar(1 + r.t * 14); (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - r.t / 0.7);
      if (r.t > 0.7) { scene.remove(r.m); r.m.geometry.dispose(); rings.splice(i, 1); }
    }
  }
  return { world, cat, update, noise, spill, setHidden, isHidden: () => hidden, setHigh: (v: boolean) => { high = v; }, spill2: () => spill(99), dropAt, setStage, stage: () => stage, caught: () => caught, gaveUp: () => gaveUp, props };
}
