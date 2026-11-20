// 거실 놀이: 고양이가 떨어뜨릴 물건 모양(three 로 직접, 방과 같은 결: 둥근 모서리·크림·오크·도자기, 색 몇 개만).
// 물건마다 물리 모양(원기둥·상자·공)·무게·재질(소리)·깨짐 여부. 가운데(무게 중심) = 모델 원점.
import * as THREE from 'three';

export type ItemMat = 'ceramic' | 'plastic' | 'paper' | 'soft' | 'fruit' | 'wood' | 'yarn';
export interface ItemSpec {
  id: string; label: string;
  shape: { kind: 'cyl'; r: number; h: number } | { kind: 'box'; x: number; y: number; z: number } | { kind: 'ball'; r: number };
  mass: number; mat: ItemMat; breakable?: boolean;
  at: [number, number, number?]; // x, z, 방향(도)
}

const std = (c: number, rough = 0.5, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: rough, ...extra });

function lathe(pts: [number, number][], seg = 28) {
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}
function roundBox(x: number, y: number, z: number, r: number) {
  const g = new THREE.BoxGeometry(x, y, z, 3, 3, 3);
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  const hx = x / 2 - r, hy = y / 2 - r, hz = z / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const c = new THREE.Vector3(THREE.MathUtils.clamp(v.x, -hx, hx), THREE.MathUtils.clamp(v.y, -hy, hy), THREE.MathUtils.clamp(v.z, -hz, hz));
    const d = v.clone().sub(c);
    if (d.lengthSq() > 1e-12) v.copy(c).add(d.setLength(r));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** 물건 목록(자리는 three 좌표, 바닥 가운데 x·z). 방의 가구 자리는 catHouseWorld.ts */
export const ITEMS: ItemSpec[] = [
  { id: 'mug', label: '머그컵', shape: { kind: 'cyl', r: 0.041, h: 0.09 }, mass: 0.32, mat: 'ceramic', breakable: true, at: [-1.13, 1.91, 0] },
  { id: 'remote', label: '리모컨', shape: { kind: 'box', x: 0.048, y: 0.018, z: 0.175 }, mass: 0.15, mat: 'plastic', at: [-1.28, 2.01, -25] },
  { id: 'coaster', label: '컵받침', shape: { kind: 'cyl', r: 0.045, h: 0.008 }, mass: 0.03, mat: 'wood', at: [-1.24, 1.80, 0] },
  { id: 'tissue', label: '휴지 상자', shape: { kind: 'box', x: 0.24, y: 0.085, z: 0.12 }, mass: 0.25, mat: 'paper', at: [-0.38, -2.19, 0] },
  { id: 'succulent', label: '작은 화분', shape: { kind: 'cyl', r: 0.045, h: 0.07 }, mass: 0.35, mat: 'ceramic', breakable: true, at: [0.76, -2.15, 0] },
  { id: 'mug2', label: '머그컵', shape: { kind: 'cyl', r: 0.041, h: 0.09 }, mass: 0.32, mat: 'ceramic', breakable: true, at: [1.24, -2.09, 140] },
  { id: 'tangerine', label: '귤', shape: { kind: 'ball', r: 0.031 }, mass: 0.1, mat: 'fruit', at: [0.12, -2.045, 0] },
  { id: 'budvase', label: '꽃병', shape: { kind: 'cyl', r: 0.034, h: 0.15 }, mass: 0.28, mat: 'ceramic', breakable: true, at: [-0.82, -2.18, 0] },
  { id: 'apple', label: '사과', shape: { kind: 'ball', r: 0.037 }, mass: 0.2, mat: 'fruit', at: [0.32, 1.6, 0] },
  { id: 'book', label: '책', shape: { kind: 'box', x: 0.2, y: 0.026, z: 0.145 }, mass: 0.35, mat: 'paper', at: [-0.12, 1.62, 18] },
  { id: 'cushion', label: '방석 쿠션', shape: { kind: 'box', x: 0.3, y: 0.09, z: 0.27 }, mass: 0.4, mat: 'soft', at: [-0.45, 1.585, -8] },
  { id: 'phone', label: '휴대폰', shape: { kind: 'box', x: 0.072, y: 0.009, z: 0.15 }, mass: 0.18, mat: 'plastic', at: [-0.75, 1.72, 6] },
  { id: 'yarn', label: '털실 공', shape: { kind: 'ball', r: 0.042 }, mass: 0.05, mat: 'yarn', at: [0.62, 0.95, 0] },
];

/** 물건 모양. mug·remote 는 방 GLB 의 것을 넘겨받으면 그것을 씀(구운 방과 같은 모델) */
export function itemMesh(spec: ItemSpec, reuse?: THREE.Mesh): THREE.Object3D {
  const g = new THREE.Group();
  const s = spec.shape;
  if (reuse) {
    const m = reuse.clone();
    m.geometry = reuse.geometry.clone();
    reuse.updateWorldMatrix(true, false);
    m.geometry.applyMatrix4(reuse.matrixWorld);
    m.geometry.computeBoundingBox();
    const c = m.geometry.boundingBox!.getCenter(new THREE.Vector3());
    m.geometry.translate(-c.x, -c.y, -c.z);
    m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
    g.add(m);
  } else switch (spec.id) {
    case 'mug': case 'mug2': {
      const mat = std(spec.id === 'mug2' ? 0xd88e6a : 0xe9e1d2, 0.35);
      const body = new THREE.Mesh(lathe([[0, 0], [0.036, 0], [0.04, 0.006], [0.041, 0.09], [0.037, 0.09], [0.036, 0.012], [0, 0.012]]), mat);
      body.position.y = -0.045;
      const hd = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0065, 8, 20), mat);
      hd.position.set(0.046, 0.003, 0); hd.scale.set(0.85, 1.15, 1);
      g.add(body, hd); break;
    }
    case 'coaster': g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.008, 28), std(0xb88b5d, 0.8))); break;
    case 'tissue': {
      const box = new THREE.Mesh(roundBox(0.24, 0.085, 0.12, 0.01), std(0xf3efe6, 0.7));
      const band = new THREE.Mesh(roundBox(0.242, 0.03, 0.122, 0.008), std(0x9fc3b5, 0.7));
      band.position.y = -0.018;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), std(0xffffff, 0.95));
      puff.scale.set(1.3, 0.55, 0.7); puff.position.y = 0.05;
      g.add(box, band, puff); break;
    }
    case 'succulent': {
      const pot = new THREE.Mesh(lathe([[0, 0], [0.036, 0], [0.045, 0.06], [0.046, 0.07], [0, 0.07]]), std(0xc9775a, 0.75));
      pot.position.y = -0.035;
      g.add(pot);
      const leaf = std(0x7fa877, 0.6);
      for (let i = 0; i < 7; i++) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), leaf);
        const a = i * 2.4, rr = i ? 0.02 : 0;
        l.position.set(Math.cos(a) * rr, 0.045 + (i ? 0 : 0.012), Math.sin(a) * rr); l.scale.set(0.8, 1.4, 0.8);
        l.rotation.set(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5);
        g.add(l);
      }
      break;
    }
    case 'tangerine': case 'apple': {
      const r = (s as { r: number }).r;
      const f = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), std(spec.id === 'apple' ? 0xc7473b : 0xf09a2e, 0.55));
      f.scale.y = spec.id === 'apple' ? 0.92 : 0.86;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.014, 6), std(0x6b4a2b, 0.8));
      stem.position.y = r * 0.9;
      const leafM = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), std(0x6f9d5a, 0.6));
      leafM.scale.set(1.6, 0.35, 0.8); leafM.position.set(0.008, r * 0.92, 0);
      g.add(f, stem, leafM); break;
    }
    case 'budvase': {
      const v = new THREE.Mesh(lathe([[0, 0], [0.026, 0], [0.034, 0.04], [0.03, 0.09], [0.012, 0.125], [0.014, 0.15], [0, 0.15]]), std(0x8fb4c9, 0.3));
      v.position.y = -0.075;
      const stemM = std(0x6f9d5a, 0.7);
      for (const [dx, h] of [[0.004, 0.12], [-0.006, 0.1]]) {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, h, 5), stemM);
        st.position.set(dx, 0.075 + h / 2 - 0.02, 0); st.rotation.z = dx * 6; g.add(st);
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), std(dx > 0 ? 0xf1c2c9 : 0xfff1d6, 0.6));
        fl.position.set(dx * 3, 0.075 + h - 0.02, 0); g.add(fl);
      }
      g.add(v); break;
    }
    case 'book': {
      const b = s as { x: number; y: number; z: number };
      const cover = new THREE.Mesh(roundBox(b.x, b.y, b.z, 0.003), std(0x5f7f9e, 0.7));
      const pages = new THREE.Mesh(new THREE.BoxGeometry(b.x - 0.008, b.y - 0.006, b.z - 0.004), std(0xf4eedf, 0.9));
      pages.position.x = 0.004;
      g.add(cover, pages); break;
    }
    case 'cushion': {
      const b = s as { x: number; y: number; z: number };
      g.add(new THREE.Mesh(roundBox(b.x, b.y, b.z, 0.04), std(0xe7b98a, 0.95)));
      break;
    }
    case 'phone': {
      const b = s as { x: number; y: number; z: number };
      const body = new THREE.Mesh(roundBox(b.x, b.y, b.z, 0.004), std(0x2b2e35, 0.35));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(b.x - 0.008, b.z - 0.012), std(0x10141c, 0.15));
      scr.rotation.x = -Math.PI / 2; scr.position.y = b.y / 2 + 0.0004;
      g.add(body, scr); break;
    }
    case 'yarn': {
      const r = (s as { r: number }).r;
      g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), std(0xd9849a, 0.95)));
      const wrapM = std(0xe79bb0, 0.95);
      for (let i = 0; i < 3; i++) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(r * 1.0, 0.004, 5, 28), wrapM);
        t.rotation.set(i * 1.1, i * 0.7, 0); g.add(t);
      }
      break;
    }
    default: {
      const b = s as { x: number; y: number; z: number };
      g.add(new THREE.Mesh(roundBox(b.x, b.y, b.z, 0.006), std(0x30343c, 0.6)));
    }
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/** 깨지는 물건의 미리 만든 조각: 같은 재질의 둥근 껍데기 조각 6개(높이 2칸 × 둘레 3칸) */
export function shardMeshes(spec: ItemSpec, mat: THREE.Material): THREE.Mesh[] {
  const s = spec.shape as { r: number; h: number };
  const out: THREE.Mesh[] = [];
  for (let band = 0; band < 2; band++) for (let k = 0; k < 3; k++) {
    const y0 = band * s.h / 2 - s.h / 2, y1 = y0 + s.h / 2;
    const a0 = k * Math.PI * 2 / 3 + band * 0.6 + (Math.random() - 0.5) * 0.3, len = Math.PI * 2 / 3 * (0.85 + Math.random() * 0.2);
    const g = new THREE.CylinderGeometry(s.r, s.r * 0.95, y1 - y0, 6, 1, true, a0, len);
    g.translate(0, (y0 + y1) / 2, 0);
    g.computeBoundingBox();
    const c = g.boundingBox!.getCenter(new THREE.Vector3());
    g.translate(-c.x, -c.y, -c.z);
    const m = new THREE.Mesh(g, mat);
    (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    m.position.copy(c); m.castShadow = true;
    out.push(m);
  }
  return out;
}
