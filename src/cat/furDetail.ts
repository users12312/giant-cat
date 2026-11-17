// 털 무늬 겹치기(docs/오르기-설계.md 3장): 거대 고양이를 5m 앞에서 보면 색 그림(2048) 한 칸이 크게 늘어나 흐려진다.
// 그 위에 작은 털결 그림(코드로 그린 256 칸, 이어 붙여도 이음매 없음)을 두 겹 크기로 곱하고, 같은 그림으로 살짝 요철도 준다.
//  - 위치는 뼈로 움직이기 전(쉬는 자세)의 모델 좌표로 세 방향에서 비춤(triplanar) → 숨쉬기·움직임에 털결이 미끄러지지 않는다
//  - 카메라에서 rules.climb.fur.near~far 사이에서 서서히 사라짐 → 멀리 보이는 모습은 원래 그대로, 멀면 계산도 건너뜀
//  - 끄고 켜기: setFurOn(root, on). 재질에 onBeforeCompile 로 얹고, 털 색(coatShader)과 함께 써도 된다(둘 다 서로를 부름)
import * as THREE from 'three';
import { RULES } from '../../shared/rules';

const F = RULES.climb.fur;
const SIZE = 256;
let tex: THREE.CanvasTexture | null = null;

/** 털결 그림: 가운데 회색(0.5) 위에 밝은·어두운 가는 털 가닥(대부분 세로, v 방향 = 털이 눕는 쪽). 가장자리를 넘는 가닥은 반대편에도 그려 이어 붙여도 이음매 없음 */
function furTexture(): THREE.CanvasTexture {
  if (tex) return tex;
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, SIZE, SIZE);
  const strand = (x: number, y: number, len: number, ang: number, bend: number, w: number, v: number, a: number) => {
    for (const ox of [-SIZE, 0, SIZE]) for (const oy of [-SIZE, 0, SIZE]) {
      const sx = x + ox, sy = y + oy;
      if (sx < -len || sx > SIZE + len || sy < -len || sy > SIZE + len) continue;
      // 뿌리(굵고 어두움) → 끝(가늘고 밝음): 세 토막으로 가늘어짐
      let px = sx, py = sy;
      for (let k = 0; k < 3; k++) {
        const t = (k + 1) / 3, an = ang + bend * t;
        const nx = px + Math.sin(an) * len / 3, ny = py + Math.cos(an) * len / 3;
        const lv = Math.round(v + (k - 1) * 14);
        g.strokeStyle = `rgba(${lv},${lv},${lv},${a})`; g.lineWidth = w * (1.15 - t * 0.55);
        g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
        px = nx; py = ny;
      }
    }
  };
  g.lineCap = 'round';
  // 1) 큰 털 뭉치 그늘(넓고 흐린 결)
  g.filter = 'blur(2px)';
  for (let i = 0; i < 90; i++) strand(rnd() * SIZE, rnd() * SIZE, 50 + rnd() * 50, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.4, 7 + rnd() * 6, rnd() < 0.5 ? 92 : 165, 0.35);
  g.filter = 'none';
  // 2) 가는 털 가닥(어두운 틈 + 밝은 가닥)
  for (let i = 0; i < 900; i++) {
    const light = rnd() < 0.6;
    strand(rnd() * SIZE, rnd() * SIZE, 30 + rnd() * 45, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, 1.2 + rnd() * 1.6, light ? 170 + rnd() * 50 : 78 + rnd() * 30, 0.45 + rnd() * 0.35);
  }
  tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true;
  return tex;
}

interface FurU { uFurMap: { value: THREE.Texture }; uFurTile: { value: THREE.Vector2 }; uFurFade: { value: THREE.Vector2 }; uFurAmt: { value: THREE.Vector3 } }

const VERT_PARS = /* glsl */ `varying vec3 vFurP; varying vec3 vFurN;`;
const FRAG_PARS = /* glsl */ `
varying vec3 vFurP; varying vec3 vFurN;
uniform sampler2D uFurMap; uniform vec2 uFurTile; uniform vec2 uFurFade; uniform vec3 uFurAmt;
float furTri(vec3 p, vec3 w) { // 그림의 v 쪽 = 털이 눕는 쪽. 옆구리는 꼬리 쪽으로 조금 아래로, 등은 몸길이 쪽, 가슴·얼굴은 아래로
  return texture2D(uFurMap, vec2(p.y - p.z * 0.35, p.z)).r * w.x + texture2D(uFurMap, p.xz).r * w.y + texture2D(uFurMap, p.xy).r * w.z;
}
vec3 furPerturb(vec3 sp, vec3 sn, vec2 dh, float fd) { // 높이 기울기로 법선 비틀기(three 의 bumpmap 식과 같음)
  vec3 sx = normalize(dFdx(sp)), sy = normalize(dFdy(sp));
  vec3 r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd;
  return normalize(abs(det) * sn - sign(det) * (dh.x * r1 + dh.y * r2));
}`;

function inject(sh: THREE.WebGLProgramParametersWithUniforms, u: FurU) {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n  vFurP = position; vFurN = normal;`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
    .replace('#include <map_fragment>', `#include <map_fragment>
  float furK = uFurAmt.x * (1.0 - smoothstep(uFurFade.x, uFurFade.y, length(vViewPosition)));
  float furH = 0.5;
  if (furK > 0.002) {
    vec3 fw = pow(abs(normalize(vFurN)), vec3(4.0)); fw /= (fw.x + fw.y + fw.z);
    furH = furTri(vFurP / uFurTile.x, fw) * 0.55 + furTri(vFurP / uFurTile.y + 0.37, fw) * 0.45;
  }
  diffuseColor.rgb *= 1.0 + (furH - 0.5) * 2.0 * uFurAmt.y * furK;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = furPerturb(-vViewPosition, normal, vec2(dFdx(furH), dFdy(furH)) * uFurAmt.z * furK, faceDirection);`);
}

/**
 * 고양이 모델(root 아래 모든 재질)에 털 무늬 겹치기를 얹는다. bodyLen = 지금 몸길이(m, 그림 크기를 m 로 맞추는 데 씀).
 * 이미 얹은 재질은 크기만 다시 맞춘다(고화질 모델이 나중에 와도 다시 부르면 됨).
 */
export function applyFurDetail(root: THREE.Object3D, bodyLen: number): void {
  const map = furTexture();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.whisker) return;
    const geo = mesh.geometry; if (!geo.boundingBox) geo.computeBoundingBox();
    const s = geo.boundingBox!.getSize(new THREE.Vector3());
    const perM = Math.max(s.x, s.y, s.z) / bodyLen; // 모델 좌표 1m 에 해당하는 값
    for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) {
      if (!m.isMeshStandardMaterial) continue;
      let u = m.userData.furU as FurU | undefined;
      if (!u) {
        u = { uFurMap: { value: map }, uFurTile: { value: new THREE.Vector2() }, uFurFade: { value: new THREE.Vector2(F.near, F.far) }, uFurAmt: { value: new THREE.Vector3(1, F.color, F.bump) } };
        m.userData.furU = u;
        const uu = u;
        m.userData.furInject = (sh: THREE.WebGLProgramParametersWithUniforms) => inject(sh, uu);
        const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
        m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); if (!m.userData.coatApplied) inject(sh, uu); }; // 털 색이 있으면 그쪽이 불러 줌
        m.customProgramCacheKey = () => prevKey.call(m) + '+fur1';
        m.needsUpdate = true;
      }
      u.uFurTile.value.set(F.tile[0] * perM, F.tile[1] * perM);
    }
  });
}

/** 털 무늬 켜기·끄기(다시 컴파일 없음) */
export function setFurOn(root: THREE.Object3D, on: boolean): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) { const u = m.userData.furU as FurU | undefined; if (u) u.uFurAmt.value.x = on ? 1 : 0; }
  });
}

/** 시험용: 세기·크기 바꾸기(?furc= ?furb= ?furt=) */
export function tuneFur(root: THREE.Object3D, color: number, bump: number): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) { const u = m.userData.furU as FurU | undefined; if (u) { u.uFurAmt.value.y = color; u.uFurAmt.value.z = bump; } }
  });
}
