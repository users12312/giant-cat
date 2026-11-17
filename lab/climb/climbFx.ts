// 오르기 효과(InstancedMesh, 각 그리기 1번): 착지 먼지(크림 솜) · 몸 털 때 날리는 털 · 귀끝 색종이 · 내 발밑 동그라미 그림자(착지 자리 읽기용).
import * as THREE from 'three';
import type { ClimbWorld } from '../../shared/climbMove';

const DUST = 48, CONF = 140;

export interface ClimbFx {
  dust(p: THREE.Vector3, k: number, color?: number): void;
  confetti(p: THREE.Vector3): void;
  /** 발 자리 아래 밟을 곳을 찾아 그림자를 놓는다(없으면 숨김) */
  shadow(me: THREE.Vector3, w: ClimbWorld): void;
  update(dt: number): void;
}

export function createClimbFx(scene: THREE.Scene): ClimbFx {
  // ── 먼지·털 날림: 작은 공, 커졌다 사라짐
  const dMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }), DUST); // 빛 안 받는 흰 솜(그늘에서 회색 돌처럼 안 보이게)
  dMesh.frustumCulled = false; dMesh.count = 0; scene.add(dMesh);
  const dp = Array.from({ length: DUST }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, s: 1, c: new THREE.Color() }));
  let dHead = 0;
  // ── 색종이: 작은 네모, 빙글빙글 떨어짐
  const cMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.34), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
  cMesh.frustumCulled = false; cMesh.count = 0; scene.add(cMesh);
  const COLS = [0xffc94a, 0xff8fb1, 0x9cc4ff, 0x9be37a, 0xffffff, 0xff7a59].map((h) => new THREE.Color(h));
  const cp = Array.from({ length: CONF }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), life: 0, c: COLS[0] }));
  let cAlive = 0;
  // ── 발밑 그림자: 부드러운 동그라미 그림 하나
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d')!, gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(60,30,20,0.55)'); gr.addColorStop(0.6, 'rgba(60,30,20,0.3)'); gr.addColorStop(1, 'rgba(60,30,20,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.75, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  shadow.renderOrder = 3; scene.add(shadow);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler();
  const inside = (x: number, y: number, z: number, w: ClimbWorld) => {
    for (const c of w.caps) {
      const dx = c.bx - c.ax, dy = c.by - c.ay, dz = c.bz - c.az, L = dx * dx + dy * dy + dz * dz;
      const t = L > 0 ? Math.max(0, Math.min(1, ((x - c.ax) * dx + (y - c.ay) * dy + (z - c.az) * dz) / L)) : 0;
      if (Math.hypot(x - c.ax - dx * t, y - c.ay - dy * t, z - c.az - dz * t) < c.r) return true;
    }
    return false;
  };
  return {
    dust(p, k, color = 0xfff6e3) {
      const n = Math.round(3 + k * 5);
      for (let i = 0; i < n; i++) {
        const d = dp[dHead]; dHead = (dHead + 1) % DUST;
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, sp = 1.2 + k * 2.2 + Math.random();
        d.p.copy(p).add(new THREE.Vector3(Math.cos(a) * 0.3, 0.1, Math.sin(a) * 0.3));
        d.v.set(Math.cos(a) * sp, 0.6 + Math.random() * 1.2 * (0.5 + k), Math.sin(a) * sp);
        d.life = d.max = 0.35 + Math.random() * 0.25; d.s = 0.07 + k * 0.06 + Math.random() * 0.04; d.c.setHex(color);
      }
    },
    confetti(p) {
      cAlive = CONF;
      cp.forEach((c, i) => {
        const a = Math.random() * Math.PI * 2, up = 5 + Math.random() * 7, out = 1.5 + Math.random() * 4;
        c.p.copy(p).add(new THREE.Vector3(0, 0.6, 0)); c.v.set(Math.cos(a) * out, up, Math.sin(a) * out);
        c.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); c.w.set(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4);
        c.life = 3.2 + Math.random() * 1.5; c.c = COLS[i % COLS.length];
      });
    },
    shadow(me, w) {
      // 발 아래로 0.4m 씩 내려가며: 발판 윗면(반지름 안) · 몸 캡슐 · 땅 중 처음 닿는 곳
      let y = -1;
      for (let k = 0; k < 90 && y < 0; k++) {
        const yy = me.y - k * 0.4;
        if (yy <= 0) { y = 0; break; }
        for (const h of w.holds) if (h.y <= me.y + 0.05 && h.y > yy - 0.4 && Math.hypot(me.x - h.x, me.z - h.z) <= h.r) { y = Math.max(y, h.y); }
        if (y < 0 && inside(me.x, yy, me.z, w)) y = yy + 0.2;
      }
      shadow.visible = y >= 0;
      if (y < 0) return;
      const gap = me.y - y, k = Math.max(0.35, 1 - gap * 0.06);
      shadow.position.set(me.x, y + 0.05, me.z); shadow.scale.setScalar(k);
      (shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.25, 1 - gap * 0.05);
    },
    update(dt) {
      let n = 0;
      for (const d of dp) {
        if (d.life <= 0) continue;
        d.life -= dt; if (d.life <= 0) continue;
        d.v.multiplyScalar(Math.exp(-dt * 4)); d.v.y -= 1.5 * dt; d.p.addScaledVector(d.v, dt);
        const k = 1 - d.life / d.max, sc = d.s * (1 + k * 1.8) * (1 - k * k);
        dMesh.setMatrixAt(n, m4.compose(d.p, q.identity(), s.setScalar(Math.max(0.001, sc)))); dMesh.setColorAt(n, d.c); n++;
      }
      dMesh.count = n; dMesh.instanceMatrix.needsUpdate = true; if (dMesh.instanceColor) dMesh.instanceColor.needsUpdate = true;
      if (cAlive > 0) {
        let m = 0;
        for (const c of cp) {
          if (c.life <= 0) continue;
          c.life -= dt; if (c.life <= 0) continue;
          c.v.y -= 7 * dt; c.v.multiplyScalar(Math.exp(-dt * 1.6)); if (c.v.y < -2.2) c.v.y = -2.2; // 종이처럼 천천히
          c.p.addScaledVector(c.v, dt); c.r.addScaledVector(c.w, dt);
          cMesh.setMatrixAt(m, m4.compose(c.p, q.setFromEuler(e.set(c.r.x, c.r.y, c.r.z)), s.setScalar(Math.min(1, c.life)))); cMesh.setColorAt(m, c.c); m++;
        }
        cAlive = m; cMesh.count = m; cMesh.instanceMatrix.needsUpdate = true; if (cMesh.instanceColor) cMesh.instanceColor.needsUpdate = true;
      }
    },
  };
}
