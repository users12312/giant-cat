// 포장길: 큰길·샛길 가운데에 깔리는 돌판 무늬(그림 한 장을 길 모양 띠에 입힘)와 광장 둥근 포장.
// 삼각형은 띠 하나당 2개뿐이라 거의 공짜. 그리기 호출 2번(띠 / 광장 포장).
import * as THREE from 'three';
import { rng } from '../shops/kit';
import type { Seg } from './ground';

const STONES = ['#d2c7b0', '#c4b8a0', '#ddd2ba', '#b7ab94', '#c9c2b2', '#d6c3a4'];

/** 돌판 무늬 그림. gaps = 가장자리 돌을 군데군데 빼서(흙이 보이게) 길 가장자리를 자연스럽게 */
function cobbleCanvas(gaps: boolean, seed: number) {
  const N = 7, S = 336, c = S / N, r = rng(seed);
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#a89877'; g.fillRect(0, 0, S, S); // 줄눈
  for (let j = 0; j < N; j++) {
    const off = (j % 2) * c * 0.5;
    for (let i = -1; i < N + 1; i++) {
      const edge = i === 0 || i === N - 1; // 가장자리 줄
      if (gaps && edge && r() < 0.35) continue;
      const w = c - 7 - r() * 4, h = c - 7 - r() * 4;
      const x = i * c + off + 3 + r() * 3, y = j * c + 3 + r() * 3;
      g.fillStyle = STONES[Math.floor(r() * STONES.length)];
      g.beginPath(); g.roundRect(x, y, w, h, 9); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.roundRect(x + 3, y + 3, w - 14, 7, 4); g.fill(); // 위쪽 빛
      g.fillStyle = 'rgba(70,55,35,0.18)'; g.beginPath(); g.roundRect(x + 6, y + h - 9, w - 8, 7, 4); g.fill(); // 아래쪽 그늘
    }
  }
  if (gaps) { // 띠 양끝 세로 가장자리는 투명(줄눈 색이 길 밖으로 번지지 않게)
    g.clearRect(0, 0, 4, S); g.clearRect(S - 4, 0, 4, S);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = gaps ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const mat = (map: THREE.Texture) => new THREE.MeshStandardMaterial({
  map, roughness: 1, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
});

export interface Band { seg: Seg; width: number; z0?: number; z1?: number }

/** 길 띠 모음(메시 1개). cell = 그림 한 장이 덮는 길이(m) */
export function buildCobbleBands(bands: Band[], cell = 5.2) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  bands.forEach((b, n) => {
    let { x1, z1, x2, z2 } = b.seg;
    if (b.z0 !== undefined) { const t = (b.z0 - z1) / (z2 - z1); x1 += (x2 - x1) * t; z1 = b.z0; }
    if (b.z1 !== undefined) { const t = (b.z1 - z1) / (z2 - z1); x2 = x1 + (x2 - x1) * t; z2 = b.z1; }
    const L = Math.hypot(x2 - x1, z2 - z1), nx = -(z2 - z1) / L * b.width / 2, nz = (x2 - x1) / L * b.width / 2;
    const y = 0.06 + n * 0.004, v = L / cell, k = pos.length / 3;
    pos.push(x1 - nx, y, z1 - nz, x1 + nx, y, z1 + nz, x2 + nx, y, z2 + nz, x2 - nx, y, z2 - nz);
    uv.push(0, 0, 1, 0, 1, v, 0, v);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, mat(cobbleCanvas(true, 7)));
  m.receiveShadow = true; m.name = 'town-cobble-bands';
  return { mesh: m, tris: bands.length * 2 };
}

/** 광장 둥근 포장(메시 1개). 가운데 (x, z), 반지름 r. 자리에 따라 무늬가 이어지게 위치 기준 좌표로 입힘 */
export function buildPlazaPaving(x: number, z: number, r: number, cell = 5.2) {
  const g = new THREE.CircleGeometry(r, 36).rotateX(-Math.PI / 2).translate(x, 0.075, z);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / cell, p.getZ(i) / cell);
  const m = new THREE.Mesh(g, mat(cobbleCanvas(false, 9)));
  m.receiveShadow = true; m.name = 'town-plaza-paving';
  return { mesh: m, tris: 36 };
}
