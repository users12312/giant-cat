// 곡괭이 단계별 모양(새 한 바퀴 시제품 ?loop=2 — 곡괭이가 캔 양으로 저절로 진화). blob.ts setPickLevel 이 손(grip 뼈 자리)에 붙인다.
// 단계가 오를수록 크고 두껍게, 재질은 나무 → 돌 → 쇠 → 금 → 보석, 7단계부터 은은한 빛(꼭짓점마다 빛 세기 aGlow, 머리만).
// 한 단계 = 도형 하나·재질 하나(그리기 1번), 삼각형 약 60~130개. 단위는 말랑이 몸 키 1, grip 뼈 기준(자루가 +y 로 뻗고 머리 날은 ±z).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Family = 'wood' | 'stone' | 'iron' | 'gold' | 'gem';
interface Look { fam: Family; s: number; thick: number; head: number; handle: number; gem: number | null; glow: number }
/** 단계 1~10 (배열 번호 = 단계 - 1) */
export const PICK_LOOKS: readonly Look[] = [
  { fam: 'wood', s: 1.45, thick: 1, head: 0xc49a62, handle: 0xa8754a, gem: null, glow: 0 },
  { fam: 'stone', s: 1.55, thick: 1.1, head: 0xa3a39c, handle: 0xa8754a, gem: null, glow: 0 },
  { fam: 'stone', s: 1.55, thick: 1.2, head: 0x8d949a, handle: 0x96643c, gem: null, glow: 0 },
  { fam: 'iron', s: 1.65, thick: 1.3, head: 0xdfe6ec, handle: 0x7a5232, gem: null, glow: 0 },
  { fam: 'iron', s: 1.75, thick: 1.4, head: 0xcfe0f0, handle: 0x5e3d24, gem: 0x6fd0ff, glow: 0 },
  { fam: 'gold', s: 1.85, thick: 1.5, head: 0xffc93c, handle: 0x5e3d24, gem: null, glow: 0.12 },
  { fam: 'gold', s: 1.95, thick: 1.6, head: 0xffd65a, handle: 0x4a2f1c, gem: 0xff5a6e, glow: 0.25 },
  { fam: 'gem', s: 2.05, thick: 1.7, head: 0x5fdcff, handle: 0xf0c050, gem: 0xffffff, glow: 0.4 },
  { fam: 'gem', s: 2.15, thick: 1.8, head: 0xb47cff, handle: 0xf0c050, gem: 0x7ff0ff, glow: 0.5 },
  { fam: 'gem', s: 2.3, thick: 1.9, head: 0xff74c0, handle: 0xffd86a, gem: 0xfff27a, glow: 0.65 },
];

/** 손에서 몸 바깥쪽으로 눕히는 각(라디안). 원래 곡괭이는 몸 옆에 서 있어 뒤에서 보면 몸에 가렸다 */
export const PICK_TILT = 0.75;
const TILT = PICK_TILT;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
function put(g: THREE.BufferGeometry, color: number, glow: number, p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv'); n.deleteAttribute('normal');
  n.applyMatrix4(_m.compose(new THREE.Vector3(...p), _q.setFromEuler(_e.set(...r)), new THREE.Vector3(...s)));
  const c = new THREE.Color(color), cnt = n.attributes.position.count;
  const col = new Float32Array(cnt * 3), gl = new Float32Array(cnt).fill(glow);
  for (let i = 0; i < cnt; i++) col.set([c.r, c.g, c.b], i * 3);
  n.setAttribute('color', new THREE.BufferAttribute(col, 3));
  n.setAttribute('aGlow', new THREE.BufferAttribute(gl, 1));
  return n;
}

const geoCache = new Map<number, THREE.BufferGeometry>();
/** 단계 lv(1~10) 곡괭이 도형(꼭짓점 색 + 빛 세기) */
export function pickGeometry(lv: number): THREE.BufferGeometry {
  const i = Math.min(10, Math.max(1, Math.floor(lv))) - 1;
  const hit = geoCache.get(i);
  if (hit) return hit;
  const L = PICK_LOOKS[i], t = L.thick, len = 0.56, hy = 0.44; // 자루 길이·머리 높이(배율 전)
  const parts: THREE.BufferGeometry[] = [];
  // 자루: 6각 기둥(끝 닫음), 손잡이 끝에 작은 마개
  parts.push(put(new THREE.CylinderGeometry(0.02 * t, 0.025 * t, len, 6), L.handle, 0, [0, len / 2 - 0.09, 0]));
  parts.push(put(new THREE.CylinderGeometry(0.032 * t, 0.032 * t, 0.04, 6), L.fam === 'wood' ? 0x7a5232 : L.fam === 'gem' || L.fam === 'gold' ? 0xffd86a : 0x5a5f66, 0, [0, -0.07, 0]));
  if (i >= 2) parts.push(put(new THREE.CylinderGeometry(0.03 * t, 0.03 * t, 0.05, 6), 0x5a3a22, 0, [0, 0.02, 0])); // 손잡이 감은 띠
  // 머리: 양쪽 날(가운데는 굵고 끝은 뾰족). 금·보석은 길고 살짝 휨
  const bladeL = L.fam === 'wood' ? 0.15 : L.fam === 'stone' ? 0.17 : L.fam === 'iron' ? 0.19 : 0.21;
  const bladeR = (L.fam === 'wood' ? 0.04 : 0.045) * Math.sqrt(t);
  const tilt = L.fam === 'gold' || L.fam === 'gem' ? 0.42 : 0.28;
  for (const sgn of [-1, 1]) {
    const cone = L.fam === 'gem' ? new THREE.OctahedronGeometry(1, 0) : new THREE.ConeGeometry(1, 1, 6, 1);
    const sc: [number, number, number] = L.fam === 'gem' ? [bladeR * 1.2, bladeL * 0.75, bladeR * 1.2] : [bladeR, bladeL, bladeR];
    parts.push(put(cone, L.head, L.glow, [0, hy - 0.025, sgn * (bladeL * 0.5 + 0.03)], [sgn * (Math.PI / 2 + tilt), 0, 0], sc));
  }
  // 머리 가운데 덩이: 나무·돌 = 둥근 매듭, 쇠 이상 = 각진 쇠붙이
  if (L.fam === 'wood' || L.fam === 'stone') parts.push(put(new THREE.IcosahedronGeometry(1, 0), L.head, L.glow * 0.5, [0, hy, 0], [0, 0, 0], [0.05 * t, 0.05 * t, 0.06 * t]));
  else parts.push(put(new THREE.BoxGeometry(1, 1, 1), L.fam === 'gem' ? 0xffd86a : L.head, L.glow * 0.5, [0, hy, 0], [0, 0, 0], [0.075 * t, 0.07 * t, 0.09 * t]));
  if (L.gem !== null) parts.push(put(new THREE.OctahedronGeometry(1, 0), L.gem, Math.max(0.35, L.glow), [0.045 * t, hy, 0], [0, 0, Math.PI / 4], [0.03 * t, 0.03 * t, 0.03 * t]));
  const g = mergeGeometries(parts)!;
  g.scale(L.s * 0.8, L.s * 0.8, L.s * 0.8); // 원래 곡괭이(blobShape S = 0.8) 기준 배율
  g.rotateZ(TILT); g.translate(-0.03, 0, 0); // 몸 바깥쪽(-x)으로 눕혀 뒤에서도 머리가 보이게
  g.computeVertexNormals(); // 꼭짓점이 안 나뉘어 있어 면마다 각진 툰 느낌
  g.computeBoundingSphere();
  geoCache.set(i, g);
  return g;
}

let mat: THREE.MeshLambertMaterial | null = null;
/** 모든 곡괭이가 같이 쓰는 재질: 꼭짓점 색 + 머리 빛(aGlow) + 굴 안에서도 보이게 바탕 밝기 조금 */
export function pickMaterial(): THREE.MeshLambertMaterial {
  if (mat) return mat;
  mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvGlow = aGlow;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.12 + vGlow);');
  };
  mat.customProgramCacheKey = () => 'pick-look-v1';
  return mat;
}

let haloMat: THREE.SpriteMaterial | null = null;
/** 높은 단계 곡괭이 머리 둘레 은은한 빛(덧그리기 스프라이트) */
export function pickHalo(): THREE.Sprite {
  if (!haloMat) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.35, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    haloMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  }
  const s = new THREE.Sprite(haloMat.clone());
  s.renderOrder = 2;
  return s;
}
