// 거실 품질 견본: 구운 방 불러오기(public/models/house-room.glb + house-lm.webp + house-meta.json).
// 굽힌 물체 = 빛 계산 없이 '바탕색 × 구운 빛'(MeshBasicMaterial + lightMap, UV 1). Cycles 결과를 그대로 되살린다.
// 반질한 면(마루·타일·TV)만 창·방이 비치는 반사를 얹음(프레넬: 비스듬히 볼수록 많이 비침, 거칠기만큼 흐림).
// 움직이는 물체(머그·리모컨·화분 잎)는 표준 재질 그대로 두고 houseLight 의 환경맵(빛 탐침)으로 밝힘.
// 만드는 곳: tools/blender/build_house.sh(house_room.py · house_bake.py)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface HouseMeta {
  lm: { file: string; range: number; size: number };
  exposure: number;
  sun: { dir: number[]; color: number[]; power: number };
  sky: { color: number[]; power: number; seen: number[] };
  apt: number;
  window: { x: number; x0: number; wall: number; zmin: number; zmax: number; ymin: number; ymax: number };
  room: { x0: number; x1: number; z0: number; z1: number; h: number };
  patch: number[][];
  cat: { pos: number[]; face: number[]; length: number };
  butler: { pos: number[]; face: number[] };
  views: Record<string, { pos: number[]; target: number[]; vfov: number; hfov: number }>;
}

export interface Room {
  group: THREE.Group;
  /** 빛 탐침을 찍을 때 보이는 것(방·커튼·하늘·바깥) */
  dyn: THREE.Mesh[];
  /** 반사 판들: 환경 큐브가 생기면 setEnv 로 넣음 */
  setEnv(cube: THREE.CubeTexture | THREE.Texture): void;
  /** 바깥 아파트(방 전체 시점에서는 숨김) */
  outside: THREE.Object3D[];
}

/** 반질한 면 표: 재질 이름 → 면 방향(three 좌표)·반사 세기·흐림(밉 단계) */
const GLOSS: Record<string, { n: [number, number, number]; k: number; lod: number }> = {
  floor: { n: [0, 1, 0], k: 0.55, lod: 3.2 },
  tile: { n: [0, 0, 1], k: 0.45, lod: 2.2 },
  black: { n: [0, 0, 1], k: 1.0, lod: 0.6 },
};

export async function loadRoom(meta: HouseMeta, base = '/models/'): Promise<Room> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [gltf, lm] = await Promise.all([
    loader.loadAsync(base + 'house-room.glb'),
    new THREE.TextureLoader().loadAsync(meta.lm.file),
  ]);
  lm.colorSpace = THREE.SRGBColorSpace; // 값/범위 를 sRGB 곡선으로 담았음(house_bake.py save_lightmap)
  lm.channel = 1;
  lm.flipY = false;
  lm.generateMipmaps = true;
  lm.minFilter = THREE.LinearMipmapLinearFilter;
  lm.anisotropy = 4;
  const lmK = meta.lm.range * Math.PI; // MeshBasicMaterial 은 lightMap × 세기 / π

  const group = new THREE.Group();
  group.name = 'house';
  group.add(gltf.scene);
  const dyn: THREE.Mesh[] = [];
  const outside: THREE.Object3D[] = [];
  const envUsers: { u: { value: THREE.Texture | null }; on: { value: number } }[] = [];

  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const std = m.material as THREE.MeshStandardMaterial;
    let kind: string | undefined;
    for (let p: THREE.Object3D | null = m; p && !kind; p = p.parent) kind = p.userData.house; // gltfpack 이 마디를 한 겹 더 씌울 수 있음
    if (kind === 'baked') {
      const mat = new THREE.MeshBasicMaterial({ map: std.map, color: std.color, lightMap: lm, lightMapIntensity: lmK });
      mat.name = std.name;
      const g = GLOSS[std.name];
      if (g) envUsers.push(addGloss(mat, g));
      m.material = mat;
      m.matrixAutoUpdate = false; m.updateMatrix();
    } else if (kind === 'curtain') {
      m.material = curtainMat(m);
      m.renderOrder = 2;
    } else if (kind === 'out') {
      m.material = new THREE.MeshBasicMaterial({ map: std.map, color: new THREE.Color(1, 1, 1).multiplyScalar(meta.apt), fog: false });
      outside.push(m);
    } else {
      // 움직이는 물체: 표준 재질 + 환경맵(나중에 houseLight 가 넣음)
      dyn.push(m); // 그림자는 구운 빛에 이미 있음(Cycles 장면에 함께 있었음) → 해 그림자는 안 드리움
    }
  });

  // 창 유리(아주 옅게, 비스듬히 보면 반사) + 하늘
  const w = meta.window;
  const gw = w.zmax - w.zmin, gh = w.ymax - w.ymin;
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false });
  envUsers.push(addGloss(glassMat, { n: [1, 0, 0], k: 0.7, lod: 0.3 }, true));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), glassMat);
  glass.rotation.y = Math.PI / 2;
  glass.position.set(w.x - 0.02, (w.ymin + w.ymax) / 2, (w.zmin + w.zmax) / 2);
  glass.renderOrder = 3;
  group.add(glass);
  const s = meta.sky.seen;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 24, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(s[0], s[1], s[2]), side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  sky.name = 'sky';
  group.add(sky);
  outside.push(sky);

  return {
    group, dyn, outside,
    setEnv(cube) { for (const e of envUsers) { e.u.value = cube; e.on.value = 1; } },
  };
}

/** 반사 얹기: 세계 위치를 넘겨받아 반사 방향 → 환경 큐브(밉으로 흐림) × 프레넬. glass 면 알파도 프레넬로 */
function addGloss(mat: THREE.MeshBasicMaterial, g: { n: [number, number, number]; k: number; lod: number }, glass = false) {
  const u = { value: null as THREE.Texture | null };
  const on = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uEnv = u; sh.uniforms.uOn = on;
    sh.uniforms.uN = { value: new THREE.Vector3(...g.n) };
    sh.uniforms.uK = { value: g.k }; sh.uniforms.uLod = { value: g.lod };
    sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vWPos;\nuniform samplerCube uEnv;\nuniform float uOn, uK, uLod;\nuniform vec3 uN;\n' +
      sh.fragmentShader.replace('#include <opaque_fragment>', `
        if (uOn > 0.5) {
          vec3 V = normalize(vWPos - cameraPosition);
          float c = clamp(dot(-V, uN), 0.0, 1.0);
          float F = (0.04 + 0.96 * pow(1.0 - c, 5.0)) * uK;
          vec3 env = textureLod(uEnv, reflect(V, uN), uLod).rgb;
          ${glass ? 'outgoingLight = env; diffuseColor.a = F;' : 'outgoingLight = mix(outgoingLight, env, F);'}
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'gloss' + (glass ? 'g' : '');
  return { u, on };
}

/** 얇은 커튼: 뒤(창)에서 비치는 빛으로 환한 천. 주름은 면 방향으로 밝기를 조금 바꿈(꼭짓점 색) */
function curtainMat(m: THREE.Mesh) {
  const geo = m.geometry as THREE.BufferGeometry;
  const n = geo.getAttribute('normal');
  const col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const k = 0.82 + 0.18 * Math.abs(n.getX(i)); // 창과 마주 보는 주름은 더 환함
    col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.95, 0.92, 0.87).multiplyScalar(1.25), vertexColors: true,
    transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false,
  });
}
