// 시장 미리보기: 구운 시장 불러오기(public/models/market.glb + market-lm-s/n.webp + market-meta.json, 만들기 tools/blender/build_market.sh).
// 거실(lab/house/houseRoom.ts)과 같은 방식: 굽힌 면 = MeshBasic(바탕색 × 구운 빛, UV 1). 밖(o)·남(s)·북(n) 세 덩어리가 라이트맵을 한 장씩(v2: 밖은 햇빛 범위가 커서 따로).
// 반투명 지붕 판(panel) = 빛 안 받는 밝은 면 · 천창 유리(glass) = 옅은 유리 + 반사 · 바닥·타일만 반질한 반사(환경 큐브).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface MarketMeta {
  lm: Record<Half, { file: string; range: number; size: number }>;
  split: number; exposure: number;
  sun: { dir: number[]; color: number[]; power: number };
  sky: { color: number[]; power: number };
  panel: { color: number[]; power: number; seen?: number };
  bulb: { color: number[] };
  size: { x0: number; x1: number; z0: number; z1: number; eave: number };
  sky_hole: { x0: number; x1: number; z0: number; z1: number; y: number };
  bulbs: number[][];
  props: { m: string; p: number[]; r: number; c?: string }[];
  /** 움직이지 않는 진열 장식(얼음 위 생선·소쿠리 과일·쌓은 양배추…), q = three 사원수 [x,y,z,w] */
  deco?: { m: string; p: number[]; r: number; q?: number[] }[];
  spots: Record<string, { pos: number[]; yaw: number; cam?: { dist?: number; pitch?: number } }>;
}

export type Half = 's' | 'n' | 'o';

/** 라이트맵 한 장: 그림 + 읽기용 화소(물건 밝기 재기) + 범위 */
export interface Lightmap { tex: THREE.Texture; px: Uint8ClampedArray; w: number; h: number; range: number }

export interface Market {
  group: THREE.Group;
  /** 구운 면(물건 밝기 재기 · 빛 탐침에 씀). userData.lm = 's' | 'n' | 'o' */
  baked: THREE.Mesh[];
  lms: Partial<Record<Half, Lightmap>>;
  setEnv(cube: THREE.Texture): void;
}

/** 반질한 면: 재질 이름 → 반사 세기·흐림 */
const GLOSS: Record<string, { k: number; lod: number }> = {
  mk_floor: { k: 0.32, lod: 3.0 },
  mk_tile: { k: 0.4, lod: 2.0 },
};

async function loadLm(info: { file: string; range: number }): Promise<Lightmap> {
  const tex = await new THREE.TextureLoader().loadAsync(info.file);
  tex.colorSpace = THREE.SRGBColorSpace; // 값/범위 를 sRGB 곡선으로 담았음(house_bake.py save_lightmap)
  tex.channel = 1;
  tex.flipY = false;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  const img = tex.image as HTMLImageElement;
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  return { tex, px: g.getImageData(0, 0, cv.width, cv.height).data, w: cv.width, h: cv.height, range: info.range };
}

/** 라이트맵 uv 자리의 빛(선형, 5×5 평균) — 물건을 그 자리 빛으로 밝힘 */
export function sampleLm(lm: Lightmap, uv: THREE.Vector2) {
  const cx = Math.round(uv.x * (lm.w - 1)), cy = Math.round(uv.y * (lm.h - 1));
  const c = new THREE.Color(0, 0, 0);
  let n = 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const x = Math.min(lm.w - 1, Math.max(0, cx + dx * 2)), y = Math.min(lm.h - 1, Math.max(0, cy + dy * 2));
    const i = (y * lm.w + x) * 4;
    c.r += Math.pow(lm.px[i] / 255, 2.2); c.g += Math.pow(lm.px[i + 1] / 255, 2.2); c.b += Math.pow(lm.px[i + 2] / 255, 2.2); n++;
  }
  return c.multiplyScalar(lm.range / n);
}

export async function loadMarket(meta: MarketMeta, base = '/models/'): Promise<Market> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const keys = (Object.keys(meta.lm) as Half[]);
  const [gltf, ...maps] = await Promise.all([loader.loadAsync(base + 'market.glb'), ...keys.map((k) => loadLm(meta.lm[k]))]);
  const lms: Partial<Record<Half, Lightmap>> = {};
  keys.forEach((k, i) => { lms[k] = maps[i]; });
  const group = new THREE.Group();
  group.name = 'market';
  group.add(gltf.scene);
  const baked: THREE.Mesh[] = [];
  const envUsers: { u: { value: THREE.Texture | null }; on: { value: number } }[] = [];
  const pc = meta.panel.color;

  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const std = m.material as THREE.MeshStandardMaterial;
    let kind: string | undefined, half: Half | undefined;
    for (let p: THREE.Object3D | null = m; p; p = p.parent) {
      kind ??= p.userData.house;
      if (!half && /market_s/.test(p.name)) half = 's';
      if (!half && /market_n/.test(p.name)) half = 'n';
      if (!half && /market_o/.test(p.name)) half = 'o';
    }
    if (kind === 'panel') { // 반투명 지붕 판(골진 폴리카보네이트): 하늘빛이 판을 지나 퍼진 밝기 + 골 무늬
      m.material = new THREE.MeshBasicMaterial({ map: ribTex(), color: new THREE.Color(pc[0], pc[1], pc[2]).multiplyScalar(meta.panel.seen ?? meta.panel.power * 0.42) });
    } else if (kind === 'frost') { // (v2) 광장 높은 창 띠 = 젖빛 유리: 밖 지붕 위가 비쳐 보이지 않게 불투명, 하늘빛 도는 회색(하얗게 날아가지 않게)
      m.material = new THREE.MeshBasicMaterial({ map: ribTex(), color: new THREE.Color(0.16, 0.18, 0.2) });
    } else if (kind === 'glass') {
      const g = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide });
      envUsers.push(addGloss(g, { k: 0.8, lod: 0.5 }, true));
      m.material = g; m.renderOrder = 3;
    } else if (std.name === 'lamp') { // 매단 전구: 빛 안 받는 밝은 면
      const b = meta.bulb.color;
      m.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(b[0], b[1], b[2]).multiplyScalar(2.4) });
    } else if (kind === 'baked' && half && lms[half]) {
      if (std.name === 'pal' && std.map) {
        std.map.magFilter = THREE.NearestFilter; std.map.minFilter = THREE.NearestFilter; std.map.generateMipmaps = false; std.map.needsUpdate = true;
      }
      const lm = lms[half]!;
      const mat = new THREE.MeshBasicMaterial({ map: std.map, color: std.color, lightMap: lm.tex, lightMapIntensity: lm.range * Math.PI });
      mat.name = std.name;
      const g = GLOSS[std.name];
      if (g) envUsers.push(addGloss(mat, g));
      m.material = mat;
      m.userData.lm = half;
      baked.push(m);
    }
    m.matrixAutoUpdate = false; m.updateMatrix();
  });

  // 하늘(입구·천창·하역장 너머): 위는 파랗게, 지평선 쪽은 옅게
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 16, 8), skyMat());
  sky.name = 'sky'; sky.renderOrder = -1;
  group.add(sky);

  return {
    group, baked, lms,
    setEnv(cube) { for (const e of envUsers) { e.u.value = cube; e.on.value = 1; } },
  };
}

let rib: THREE.Texture | null = null;
/** 골진 판 무늬(가로 1 m 에 골 7개): 골 마루는 밝고 골짜기는 조금 어둡게 */
function ribTex() {
  if (rib) return rib;
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 8;
  const g = cv.getContext('2d')!;
  for (let x = 0; x < 128; x++) {
    const t = (x / 128) * 7 % 1, v = 0.78 + 0.22 * Math.pow(Math.sin(t * Math.PI), 0.6);
    const c = Math.round(255 * v); g.fillStyle = `rgb(${c},${c},${Math.round(c * 0.97)})`; g.fillRect(x, 0, 1, 8);
  }
  rib = new THREE.CanvasTexture(cv);
  rib.wrapS = rib.wrapT = THREE.RepeatWrapping; rib.colorSpace = THREE.SRGBColorSpace; rib.anisotropy = 4;
  return rib;
}

function skyMat() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color('#5f95d6') }, hor: { value: new THREE.Color('#e4ecf1') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 top, hor;\nvarying vec3 vP;\nvoid main() {\n float t = clamp(vP.y * 1.6, 0.0, 1.0);\n gl_FragColor = vec4(mix(hor, top, pow(t, 0.7)) * 1.25, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
}

/** 반사 얹기(거실 houseRoom 과 같은 식, 큐브 하나): 반사 방향 → 환경 큐브(밉으로 흐림) × 프레넬 */
function addGloss(mat: THREE.MeshBasicMaterial, g: { k: number; lod: number }, glass = false) {
  const u = { value: null as THREE.Texture | null }, on = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uEnv = u; sh.uniforms.uOn = on; sh.uniforms.uK = { value: g.k }; sh.uniforms.uLod = { value: g.lod };
    sh.vertexShader = 'varying vec3 vWPos;\nvarying vec3 vWN;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vWN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = 'varying vec3 vWPos;\nvarying vec3 vWN;\nuniform samplerCube uEnv;\nuniform float uOn, uK, uLod;\n' +
      sh.fragmentShader.replace('#include <opaque_fragment>', `
        if (uOn > 0.5) {
          vec3 V = normalize(vWPos - cameraPosition);
          vec3 uN = normalize(vWN);
          float c = clamp(dot(-V, uN), 0.0, 1.0);
          float F = (0.04 + 0.96 * pow(1.0 - c, 5.0)) * uK;
          vec3 env = min(textureLod(uEnv, reflect(V, uN), uLod).rgb, vec3(1.6));
          ${glass ? 'outgoingLight = env; diffuseColor.a = F;' : 'outgoingLight = mix(outgoingLight, env, F);'}
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'mkgloss' + (glass ? 'g' : '');
  return { u, on };
}
