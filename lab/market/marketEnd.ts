// 시장 끝 장면(설계 9장·10장): ×5 게이지 가득 → 광장 천창 아래(빛 고리)에 서면 '쑥' ×9 로 커지며 위로 솟아 천창 유리를 뚫음 →
// 카메라가 지붕 위로 올라가 동네를 내려다봄 → 결과 카드. 조작 없음(catPlayer.setGrowing 으로 잠금 · 보이는 몸만 키우고 물리 몸은 그대로).
// 지붕 위에서 볼 때: 시장 면을 양면으로(지붕 판이 위에서도 보이게) · 처마 높이 지붕 덮개(평지붕·점포 덩어리 위, 광장 상자 자리는 뚫림) · 시장 둘레 땅 판 ·
// 천창 유리·틀(구운 면의 삼각형)을 숨김. [한 판 더] 면 reset() 으로 모두 되돌림.
// 숫자 shared/rules/houseMarket.ts end·sky.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { catScale } from '../../shared/houseScale';
import type { CatPlayer } from '../catmove/catPlayer';

const E = RULES.houseMarket.end, SK = RULES.houseMarket.sky;
/** 천창 구멍(블렌더 market_build SKY → three) */
const SKY = { x0: 9.8, x1: 16.6, z0: -12.1, z1: -7.1 };

/** daylight = 지붕 위 밝은 빛(환경맵)을 고양이에 입힘(끝 장면 시작 때 한 번 찍음) · restoreEnv = 되돌림 */
export function createMarketEnd(o: { player: CatPlayer; camera: THREE.PerspectiveCamera; scene: THREE.Scene; market: THREE.Object3D; burst(): void; done(): void;
  daylight(at: THREE.Vector3): void; restoreEnv(): void }) {
  const { player: p, camera } = o;
  // 천창 아래 빛 고리(×5 가득일 때만)
  const cx = (SK.x0 + SK.x1) / 2, cz = (SK.z0 + SK.z1) / 2;
  const ring = new THREE.Mesh(new THREE.RingGeometry(SK.ring * 0.62, SK.ring, 48), new THREE.MeshBasicMaterial({ color: 0xffe38a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(cx, 0.012, cz); ring.visible = false; ring.renderOrder = 4;
  o.scene.add(ring);
  // 지붕 위에서 볼 땅(시장 둘레 넓은 판, 끝 장면에만)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshBasicMaterial({ color: 0x8d8a82 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(17, -0.06, -15); ground.visible = false;
  o.scene.add(ground);
  // 처마 높이 지붕 덮개(위를 봄): 시장 둘레(0~34 × -30~0)에서 광장 상자(9~20 × -14.4~-6.6)만 뚫음 — 위에서 점포 속이 들여다보이지 않게
  const capMat = new THREE.MeshBasicMaterial({ color: 0x8f8a80 });
  const cap = new THREE.Group(); cap.visible = false;
  for (const [x0, x1, z0, z1] of [[0, 34, -30, -14.4], [0, 34, -6.6, 0], [0, 9, -14.4, -6.6], [20, 34, -14.4, -6.6]]) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), capMat);
    q.rotation.x = -Math.PI / 2; q.position.set((x0 + x1) / 2, 4.215, (z0 + z1) / 2);
    cap.add(q);
  }
  o.scene.add(cap);
  // 천창 틀(구운 면 안의 쇠 살): 끝 장면 동안 그 삼각형을 접어 숨김(되돌릴 수 있게 원래 번호를 적어 둠)
  const undo: { idx: THREE.BufferAttribute; t: number; b: number; c: number }[] = [];
  function hideFrame() {
    const v = new THREE.Vector3(), m0 = -0.1; // 살은 구멍 끝에서 끝까지(가장자리 둘레 턱은 6.35 까지라 남음)
    o.market.updateMatrixWorld(true);
    o.market.traverse((m) => {
      const mesh = m as THREE.Mesh; if (!mesh.isMesh || !mesh.geometry.index || mesh.renderOrder === 3) return;
      const pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.index as THREE.BufferAttribute;
      const inside = (i: number) => { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); return v.x > SKY.x0 + m0 && v.x < SKY.x1 - m0 && v.z > SKY.z0 + m0 && v.z < SKY.z1 - m0 && v.y > 5.9 && v.y < 6.3; };
      let changed = false;
      for (let t = 0; t < idx.count; t += 3) {
        const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
        if (inside(a) && inside(b) && inside(c)) { undo.push({ idx, t, b, c }); idx.setX(t + 1, a); idx.setX(t + 2, a); changed = true; }
      }
      if (changed) idx.needsUpdate = true;
    });
  }
  const glass: THREE.Object3D[] = [];
  o.market.traverse((m) => { if ((m as THREE.Mesh).isMesh && m.renderOrder === 3) glass.push(m); });
  const sides = new Map<THREE.Material, THREE.Side>();
  let fog0: THREE.Fog | THREE.FogExp2 | null = null, yaw0 = 0;
  let on = false, t = 0, k0 = 1, clock = 0, burst = false, carded = false;
  const from = new THREE.Vector3(), fromLook = new THREE.Vector3(), start = new THREE.Vector3(), tmp = new THREE.Vector3(), look = new THREE.Vector3();
  const ease = (u: number) => u * u * (3 - 2 * u);

  function begin() {
    if (on) return;
    on = true; t = 0; burst = false; carded = false; k0 = catScale();
    const s = p.state;
    start.set(s.x, s.ground, s.z);
    from.copy(camera.position);
    camera.getWorldDirection(fromLook); fromLook.multiplyScalar(4).add(camera.position);
    ring.visible = false;
    o.market.traverse((m) => { // 위에서도 지붕이 보이게
      const mm = (m as THREE.Mesh).material as THREE.Material | undefined;
      if ((m as THREE.Mesh).isMesh && mm && !sides.has(mm)) { sides.set(mm, mm.side); mm.side = THREE.DoubleSide; mm.needsUpdate = true; }
    });
    ground.visible = true; cap.visible = true;
    o.daylight(new THREE.Vector3(cx, 9, cz + 3)); // 지붕 위에서 본 하늘·지붕 빛 → 고양이가 밖에서 밝게
    yaw0 = s.yaw;
    fog0 = o.scene.fog; o.scene.fog = new THREE.Fog(0xdfe8ee, 35, 150); // 먼 땅이 하늘로 스며들게
  }

  return {
    get active() { return on; },
    /** 매 화면(조작 뒤): 빛 고리 · 끝 장면이면 몸·카메라를 옮김 */
    update(dt: number, ready: boolean) {
      clock += dt;
      ring.visible = ready && !on;
      if (ring.visible) (ring.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.3 * Math.sin(clock * 3);
      if (!on) return;
      t += dt;
      const s = p.state;
      // 1) 천창 가운데로 미끄러지며 ×scale 로 쑥
      const ug = Math.min(1, t / E.grow), eg = ease(ug);
      s.x = start.x + (cx - start.x) * eg; s.z = start.z + (cz - start.z) * eg;
      const kv = Math.pow(E.scale / k0, eg); // 보이는 배율(지금 배율의 몇 배)
      const sq = 1 + 0.1 * Math.sin(Math.PI * 3 * ug) * (1 - ug);
      p.setGrowing(true, kv, sq);
      // 2) 위로 솟아 유리를 뚫음
      const ur = Math.max(0, Math.min(1, (t - E.grow) / E.riseSecs)), er = 1 - Math.pow(1 - ur, 3);
      if (ur > 0 && !burst) { burst = true; for (const g of glass) g.visible = false; hideFrame(); o.burst(); }
      p.cat.root.position.set(s.x, s.ground + E.rise * er, s.z);
      // 3) 카메라: 지금 자리 → 지붕 위(뒤쪽 위에서 내려다봄)
      const uc = Math.min(1, t / E.camSecs), ec = ease(uc);
      const a = yaw0 + 0.6; // 고양이 얼굴 앞 비스듬히(몸은 돌리지 않음 — 커지는 동안 돌리면 등뼈 돌림이 쌓임)
      tmp.set(cx + Math.sin(a) * E.camBack, E.camUp, cz + Math.cos(a) * E.camBack);
      camera.position.lerpVectors(from, tmp, ec);
      look.set(cx, s.ground + E.rise * er + E.look, cz);
      tmp.lerpVectors(fromLook, look, ec);
      camera.lookAt(tmp);
      if (camera.far < 300) { camera.far = 400; camera.updateProjectionMatrix(); }
      if (!carded && t >= E.card) { carded = true; o.done(); }
    },
    begin,
    /** [한 판 더]: 되돌림 */
    reset() {
      on = false; t = 0;
      for (const g of glass) g.visible = true;
      for (const [m, sd] of sides) { m.side = sd; m.needsUpdate = true; }
      sides.clear();
      ground.visible = false; ring.visible = false; cap.visible = false; o.scene.fog = fog0; o.restoreEnv();
      for (const u of undo.reverse()) { u.idx.setX(u.t + 1, u.b); u.idx.setX(u.t + 2, u.c); u.idx.needsUpdate = true; }
      undo.length = 0;
      p.setGrowing(false);
    },
    info: () => ({ on, t: +t.toFixed(2), y: +p.cat.root.position.y.toFixed(2), cam: +camera.position.y.toFixed(2), glassHidden: glass.length > 0 && !glass[0].visible, glass: glass.length }),
  };
}
