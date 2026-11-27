// 거실 품질 견본: 구운 방 불러오기(public/models/house-room.glb + house-lm.webp + house-meta.json).
// 굽힌 물체 = 빛 계산 없이 '바탕색 × 구운 빛'(MeshBasicMaterial + lightMap, UV 1). Cycles 결과를 그대로 되살린다.
// 반질한 면(마루·타일·TV·인덕션)만 창·방이 비치는 반사를 얹음(프레넬: 비스듬히 볼수록 많이 비침, 거칠기만큼 흐림, 면 방향 = 꼭짓점 법선).
// 11-23 LDK: 단색 가구는 팔레트 그림 한 장(pal, 가까운 칸 읽기) · 켜진 등 면(lamp)은 빛 안 받는 밝은 색 · 노트북 화면(laptop_screen)은 켜진 문서 그림.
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
  window2?: { x: number; zmin: number; zmax: number; ymin: number; ymax: number };
  /** 현관(11-24): 바닥 사각형(three)·높이 · 현관문(경첩·폭·높이·문 면 z) · 방묘문 경첩 — 끝 장면 houseOutro.ts */
  entry?: { x0: number; x1: number; z0: number; z1: number; floor: number; zIn: number; door: { hinge: number[]; x0: number; x1: number; h: number; z: number; out: number; open: number }; gate: { hinge: number[]; x0: number; open: number } };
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
  /** 반사 판들: 환경 큐브가 생기면 setEnv 로 넣음. cube2 = 식탁·주방 쪽(x > 2.7)에서 찍은 큐브(없으면 cube 하나로) */
  setEnv(cube: THREE.CubeTexture | THREE.Texture, cube2?: THREE.CubeTexture | THREE.Texture): void;
  /** 바깥 아파트(방 전체 시점에서는 숨김) */
  outside: THREE.Object3D[];
}

/** 반질한 면 표: 재질 이름 → 반사 세기·흐림(밉 단계). 면 방향은 꼭짓점 법선(벽·바닥·인덕션 어디든) */
const GLOSS: Record<string, { k: number; lod: number }> = {
  floor: { k: 0.55, lod: 3.2 },
  tile: { k: 0.45, lod: 2.2 },
  black: { k: 1.0, lod: 0.6 },
  quartz: { k: 0.35, lod: 2.6 },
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
  const envUsers: { u: { value: THREE.Texture | null }; u2: { value: THREE.Texture | null }; on: { value: number } }[] = [];

  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const std = m.material as THREE.MeshStandardMaterial;
    let kind: string | undefined;
    for (let p: THREE.Object3D | null = m; p && !kind; p = p.parent) kind = p.userData.house; // gltfpack 이 마디를 한 겹 더 씌울 수 있음
    if (kind === 'baked' && std.name === 'lamp') { // 켜진 주방등·식탁등 면: 구운 빛 없이 밝게
      m.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.93, 0.82).multiplyScalar(1.6) });
      m.matrixAutoUpdate = false; m.updateMatrix();
    } else if (kind === 'baked') {
      if (std.name === 'pal' && std.map) { // 팔레트: 칸 경계가 섞이지 않게 가까운 칸만 읽음
        std.map.magFilter = THREE.NearestFilter; std.map.minFilter = THREE.NearestFilter; std.map.generateMipmaps = false; std.map.needsUpdate = true;
      }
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
    } else if (m.name === 'laptop_screen') { // 아빠 노트북 화면: 켜진 문서(빛 안 받음)
      m.material = new THREE.MeshBasicMaterial({ map: screenTex(), toneMapped: true });
      dyn.push(m);
    } else {
      // 움직이는 물체: 표준 재질 + 환경맵(나중에 houseLight 가 넣음)
      dyn.push(m); // 그림자는 구운 빛에 이미 있음(Cycles 장면에 함께 있었음) → 해 그림자는 안 드리움
    }
  });

  // 11-27 복도 미닫이 문짝(구울 때는 벽 속 = 열림): 처음엔 닫아 둠. 여는 것은 houseRooms(열린 자리 = userData.open)
  const door = gltf.scene.getObjectByName('living_door');
  if (door) { door.userData.open = door.position.clone(); door.position.x += 0.92; }

  // 창 유리(아주 옅게, 비스듬히 보면 반사) + 하늘
  const w = meta.window;
  const gw = w.zmax - w.zmin, gh = w.ymax - w.ymin;
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false });
  envUsers.push(addGloss(glassMat, { k: 0.7, lod: 0.3 }, true));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), glassMat);
  glass.rotation.y = Math.PI / 2;
  glass.position.set(w.x - 0.02, (w.ymin + w.ymax) / 2, (w.zmin + w.zmax) / 2);
  glass.renderOrder = 3;
  group.add(glass);
  const w2 = meta.window2; // 주방 창(끝 벽, 방 쪽 = -x)
  if (w2) {
    const g2 = new THREE.Mesh(new THREE.PlaneGeometry(w2.zmax - w2.zmin, w2.ymax - w2.ymin), glassMat);
    g2.rotation.y = -Math.PI / 2;
    g2.position.set(w2.x - 0.04, (w2.ymin + w2.ymax) / 2, (w2.zmin + w2.zmax) / 2);
    g2.renderOrder = 3;
    group.add(g2);
  }
  const s = meta.sky.seen;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 24, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(s[0], s[1], s[2]), side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  sky.name = 'sky';
  group.add(sky);
  outside.push(sky);

  return {
    group, dyn, outside,
    setEnv(cube, cube2) { for (const e of envUsers) { e.u.value = cube; e.u2.value = cube2 ?? cube; e.on.value = 1; } },
  };
}

/** 반사 얹기: 세계 위치를 넘겨받아 반사 방향 → 환경 큐브(밉으로 흐림) × 프레넬. glass 면 알파도 프레넬로 */
export function addGloss(mat: THREE.MeshBasicMaterial, g: { k: number; lod: number }, glass = false) {
  const u = { value: null as THREE.Texture | null }, u2 = { value: null as THREE.Texture | null };
  const on = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uEnv = u; sh.uniforms.uEnv2 = u2; sh.uniforms.uOn = on;
    sh.uniforms.uK = { value: g.k }; sh.uniforms.uLod = { value: g.lod };
    sh.vertexShader = 'varying vec3 vWPos;\nvarying vec3 vWN;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vWN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = 'varying vec3 vWPos;\nvarying vec3 vWN;\nuniform samplerCube uEnv, uEnv2;\nuniform float uOn, uK, uLod;\n' +
      sh.fragmentShader.replace('#include <opaque_fragment>', `
        if (uOn > 0.5) {
          vec3 V = normalize(vWPos - cameraPosition);
          vec3 uN = normalize(vWN);
          float c = clamp(dot(-V, uN), 0.0, 1.0);
          float F = (0.04 + 0.96 * pow(1.0 - c, 5.0)) * uK;
          vec3 R = reflect(V, uN);
          // 거실 큐브 ↔ 식탁·주방 큐브(트인 경계 x 2.2~3.4 에서 섞음) · 켜진 등이 반사로 번쩍 타지 않게 밝기 상한
          vec3 env = min(mix(textureLod(uEnv, R, uLod).rgb, textureLod(uEnv2, R, uLod).rgb, smoothstep(2.2, 3.4, vWPos.x)), vec3(1.6));
          ${glass ? 'outgoingLight = env; diffuseColor.a = F;' : 'outgoingLight = mix(outgoingLight, env, F);'}
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'gloss2' + (glass ? 'g' : '');
  return { u, u2, on };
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

/** 노트북 화면 그림(켜진 문서: 흰 쪽·회색 글줄·파란 머리줄). 코드로 그림 — 상표·글자 없음 */
function screenTex() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#dfe5ec'; g.fillRect(0, 0, 256, 160);
  g.fillStyle = '#4f7fb8'; g.fillRect(0, 0, 256, 14);
  g.fillStyle = '#f7f8fa'; g.fillRect(46, 22, 164, 138);
  g.fillStyle = '#9aa3ad';
  for (let y = 34, i = 0; y < 150; y += 9, i++) g.fillRect(58, y, i % 5 === 4 ? 70 : 128 - (i * 13) % 40, 3);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
