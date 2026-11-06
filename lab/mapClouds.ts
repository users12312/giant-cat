// 구름 층: 둥글둥글한 뭉게구름 덩어리(덩어리 하나 = 작은 구 5개, 아래는 푸른 회색·위는 흰색 점 색칠). 묶음 1번 그리기.
// 냥님 몸 둘레는 비워서 몸이 구름 사이를 뚫고 올라간 모습이 보이게 한다. 숫자는 shared/rules.ts giant.
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { skyColors } from './mapLook';

const G = RULES.giant;
const PER = 5; // 덩어리당 구 수
const EMISSIVE = new THREE.Color(0xa9b9cf); // 구름 스스로 밝기(그늘이 너무 어둡지 않게). 시간대 색조를 곱해 밤엔 어두워짐

export interface Clouds {
  /** show 0~1(나타남). hole = 몸 반폭(m), az·bz = 몸이 걸친 z 범위, cx = 몸 x, collar 0~1 = 몸 옆에 구름 띠를 두를 정도 */
  update(show: number, cam: THREE.PerspectiveCamera, o: { hole: number; az: number; bz: number; cx: number; collar: number }): void;
}

export function createClouds(scene: THREE.Scene): Clouds {
  // 둥근 구 + 높이에 따라 점 색(아래 푸른 회색 → 위 흰색)
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const p = geo.attributes.position, col: number[] = [], lo = new THREE.Color(0xc2d0e4), hi = new THREE.Color(0xffffff), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.copy(lo).lerp(hi, Math.pow(Math.min(1, Math.max(0, (p.getY(i) + 0.7) / 1.5)), 0.85)); col.push(c.r, c.g, c.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, emissive: 0xa9b9cf, transparent: true });
  // 덩어리 배치: 격자에서 흔들어 놓고, 덩어리마다 구 PER 개를 쌓는다
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cl: { x: number; z: number; y: number; s: number; pf: [number, number, number, number][]; side: number; t: number; off: number }[] = [];
  for (let gx = -480; gx <= 480; gx += 100) for (let gz = -620; gz <= 200; gz += 100) {
    if (rnd() > 0.78) continue;
    const s = 24 + rnd() * 16, pf: [number, number, number, number][] = [[0, 0.05, 0, 0.62]];
    for (let k = 1; k < PER; k++) { const a = rnd() * 6.283, d = 0.55 + rnd() * 0.5; pf.push([Math.cos(a) * d, (rnd() - 0.3) * 0.5, Math.sin(a) * d, 0.34 + rnd() * 0.22]); }
    cl.push({ x: gx + (rnd() - 0.5) * 80, z: gz + (rnd() - 0.5) * 80, y: G.cloudY + (rnd() - 0.5) * 14, s, pf, side: 0, t: 0, off: 0 });
  }
  // 띠 구름: 몸 양옆·뒤에 두르는 덩어리(앞 얼굴쪽은 비움). 몸 가장자리와 겹쳐 '구름을 뚫고 솟은' 모습을 만든다
  const NC = 28;
  for (let i = 0; i < NC; i++) {
    const s = 16 + rnd() * 12, pf: [number, number, number, number][] = [[0, 0.05, 0, 0.62]];
    for (let k = 1; k < PER; k++) { const a = rnd() * 6.283, d = 0.55 + rnd() * 0.5; pf.push([Math.cos(a) * d, (rnd() - 0.3) * 0.5, Math.sin(a) * d, 0.34 + rnd() * 0.22]); }
    cl.push({ x: (rnd() - 0.5) * 600, z: -100 - rnd() * 400, y: G.cloudY + (rnd() - 0.5) * 16, s, pf, side: i % 2 ? 1 : -1, t: i % 4 < 2 ? -0.3 : (i >> 1) / (NC / 2 - 1), off: i % 4 < 2 ? 0 : rnd() * 0.7 });
  }
  const mesh = new THREE.InstancedMesh(geo, mat, cl.length * PER);
  const tint = new THREE.Color();
  for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, tint.setHSL(0.58, 0.2, 0.9 + rnd() * 0.1));
  mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  let wasOpaque = false;
  return {
    update(show, cam, o) {
      const { hole, az, bz, cx, collar } = o;
      mesh.visible = show > 0.001;
      if (!mesh.visible) return;
      const opaque = show > 0.999;
      if (opaque !== wasOpaque) { wasOpaque = opaque; mat.transparent = !opaque; mat.needsUpdate = true; }
      mat.opacity = show;
      mat.color.copy(skyColors.cloud); mat.emissive.copy(EMISSIVE).multiply(skyColors.cloud); // 시간대 색조(낮 = 흰색 그대로)
      let n = 0;
      for (const c of cl) {
        const pr = c.s * 1.2;
        let x = c.x, z = c.z, y = c.y;
        if (c.side && collar > 0) { // 띠 구름은 몸 옆으로 모인다
          const tx = cx + c.side * (hole * 0.9 + c.s * c.off + 4), tz = az - c.t * (az - bz) * 0.85;
          x += (tx - x) * collar; z += (tz - z) * collar;
        } else if (hole > 0) { // 몸(z 막대 모양) 둘레를 비운다
          const zc = Math.min(Math.max(az, cam.position.z), Math.max(bz, z)); // 몸에서 카메라까지 가운데 길도 비운다
          const dx = x - cx, dz = z - zc, d = Math.hypot(dx, dz), need = hole + c.s * 0.7;
          if (d < need) { const k = need / Math.max(d, 0.001); x = cx + dx * k; z = zc + dz * k; if (d < 0.001) x = cx + need; }
        }
        if (!(c.side && collar > 0.5) && Math.abs(cam.position.y - c.y) < 60) { // 카메라 머리 위·둘레는 비워 시야를 튼다
          const ex = x - cam.position.x, ez = z - cam.position.z, ed = Math.hypot(ex, ez), en = 30 + pr;
          if (ed < en) { const k = en / Math.max(ed, 0.001); x = cam.position.x + ex * k; z = cam.position.z + ez * k; }
        }
        for (const [ox, oy, oz, r] of c.pf) {
          const rr = c.s * r;
          m4.compose(v.set(x + ox * c.s, y + oy * c.s, z + oz * c.s), q0, sc.set(rr, rr * 0.78, rr)); mesh.setMatrixAt(n++, m4);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
