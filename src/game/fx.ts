// 작은 반짝이·먼지·냠냠 입자. 스프라이트 묶음 하나를 돌려 쓴다.
import * as THREE from 'three';

export type FxKind = 'spark' | 'dot' | 'heart';
interface P { s: THREE.Sprite; v: THREE.Vector3; life: number; max: number; size: number; g: number; alive: boolean }

function tex(draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d')!; draw(c);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeTextures(): Record<FxKind, THREE.Texture> {
  return {
    spark: tex((c) => { c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 9 : 30, a = (i / 8) * Math.PI * 2 - Math.PI / 2; c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } c.closePath(); c.fill(); }),
    dot: tex((c) => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }),
    heart: tex((c) => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(32, 54); c.bezierCurveTo(4, 34, 10, 8, 32, 22); c.bezierCurveTo(54, 8, 60, 34, 32, 54); c.fill(); }),
  };
}

export function createFx(scene: THREE.Scene) {
  const texs = makeTextures();
  const pool: P[] = [];
  for (let i = 0; i < 90; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texs.dot, transparent: true, depthWrite: false }));
    s.visible = false; scene.add(s);
    pool.push({ s, v: new THREE.Vector3(), life: 0, max: 1, size: 0.1, g: 0, alive: false });
  }
  let next = 0;
  return {
    emit(kind: FxKind, pos: THREE.Vector3, vel: THREE.Vector3, color: number, size: number, life: number, gravity = 0) {
      const p = pool[next++ % pool.length];
      const m = p.s.material as THREE.SpriteMaterial;
      m.map = texs[kind]; m.color.setHex(color); m.opacity = 1;
      p.s.position.copy(pos); p.v.copy(vel); p.life = p.max = life; p.size = size; p.g = gravity; p.alive = true;
      p.s.visible = true; p.s.scale.setScalar(size);
    },
    /** 사방으로 튀는 폭죽 모양. up = 표면 바깥 방향 */
    burst(kind: FxKind, pos: THREE.Vector3, up: THREE.Vector3, n: number, color: number, size: number, speed = 1.5, life = 0.6) {
      for (let i = 0; i < n; i++) {
        const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random() * 0.7));
        v.addScaledVector(up, speed * 0.6);
        this.emit(kind, pos, v, color, size * (0.7 + Math.random() * 0.6), life * (0.7 + Math.random() * 0.5), -speed * 1.4);
      }
    },
    update(dt: number, up = new THREE.Vector3(0, 1, 0)) {
      for (const p of pool) {
        if (!p.alive) continue;
        p.life -= dt;
        if (p.life <= 0) { p.alive = false; p.s.visible = false; continue; }
        p.v.addScaledVector(up, p.g * dt);
        p.s.position.addScaledVector(p.v, dt);
        const k = p.life / p.max;
        (p.s.material as THREE.SpriteMaterial).opacity = Math.min(1, k * 2.2);
        p.s.scale.setScalar(p.size * (0.4 + 0.6 * Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5)));
      }
    },
  };
}
export type Fx = ReturnType<typeof createFx>;
