// 거실 품질 견본: 움직이는 물체(고양이·집사·컵)를 구운 방과 같은 빛에 맞추기.
//  1) 빛 탐침: 그 자리에서 구운 방을 큐브로 한 번 찍어(PMREM) 환경맵으로 → 창 쪽은 밝고 방 안쪽은 어두운 빛이 그대로 몸에 묻음
//  2) 해: 방향광 하나(Cycles 해와 같은 방향·색·세기). 창 둘레 벽 모양의 '안 보이는 그림자 판'이 가려서 창으로 든 해만 닿음
//  3) 그림자: 해 그림자는 바닥의 해 자리(창을 해 방향으로 비춘 네모)에만 받음 + 몸 아래 부드러운 동그라미 그림자(접촉 그늘)
import * as THREE from 'three';
import type { HouseMeta } from './houseRoom';

// PMREM 만드는 것은 렌더러마다 하나를 계속 씀(12-04 최적화): 예전엔 탐침마다 새로 만들고 버려 셰이더 3개를 탐침 수만큼 다시 컴파일했음
// (시작 화면 4·놀이 5+방 4·시장 10곳 → 셰이더 3개 한 번). 만드는 빛 탐침은 같음
const pmrems = new WeakMap<THREE.WebGLRenderer, THREE.PMREMGenerator>();

/** 그 자리에서 본 방(구운 빛) → 환경맵(PMREM) + 반사용 밉 큐브 */
export function captureProbe(renderer: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, size = 128) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.CubeCamera(0.03, 200, rt);
  cam.position.copy(at);
  scene.add(cam);
  const tm = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping; // 큐브에는 빛 값 그대로
  cam.update(renderer, scene);
  renderer.toneMapping = tm;
  scene.remove(cam);
  let pmrem = pmrems.get(renderer);
  if (!pmrem) { pmrem = new THREE.PMREMGenerator(renderer); pmrems.set(renderer, pmrem); }
  const env = pmrem.fromCubemap(rt.texture).texture;
  return { env, cube: rt.texture };
}

let warmRT: THREE.WebGLRenderTarget | null = null;
/** 셰이더 미리 컴파일(12-04 최적화): obj 의 재질을 빛 탐침용(렌더 타깃 — 톤 매핑 없음)·화면용 둘 다 뒤에서 동시에 컴파일하고 기다림.
 *  빛 탐침(captureProbe)·첫 화면이 그 자리에서 하나씩 멈춰 가며 컴파일하던 것을 없앰. 그림은 같음(같은 셰이더를 먼저 만들 뿐) */
export async function warmShaders(renderer: THREE.WebGLRenderer, obj: THREE.Object3D, scene: THREE.Scene, camera: THREE.Camera) {
  try {
    warmRT ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(warmRT);
    const a = renderer.compileAsync(obj, camera, scene);
    renderer.setRenderTarget(prev);
    const b = renderer.compileAsync(obj, camera, scene);
    await Promise.all([a, b]);
  } catch { /* 미리 못 해도 그릴 때 컴파일됨 */ }
}

/** 물체 아래 모든 표준 재질에 환경맵 */
export function applyEnv(root: THREE.Object3D, env: THREE.Texture, k = 1) {
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[] | undefined;
    for (const mm of Array.isArray(m) ? m : m ? [m] : []) {
      if ((mm as THREE.MeshStandardMaterial).isMeshStandardMaterial) { mm.envMap = env; mm.envMapIntensity = k; mm.needsUpdate = true; }
    }
  });
}

/** 해(방향광) + 창 둘레 그림자 판 + 해 자리 그림자 받는 판 */
export function makeSun(meta: HouseMeta, scene: THREE.Scene, opacity = 0.55) {
  const d = new THREE.Vector3(...meta.sun.dir).normalize();
  const light = new THREE.DirectionalLight(new THREE.Color(...meta.sun.color), meta.sun.power);
  // 그림자 상자가 방 전체를 덮어야 함(상자 밖은 '그림자 없음 = 해 받음' → 주방에서 고양이·아빠가 햇빛을 받아 버림). 11-23 LDK 10 m
  const rm = { ...meta.room, z0: Math.min(meta.room.z0, meta.entry?.z0 ?? meta.room.z0), z1: Math.max(meta.room.z1, meta.entry?.z1 ?? meta.room.z1) }; // 현관(앞으로 튀어나옴)까지
  const c = new THREE.Vector3((rm.x0 + rm.x1) / 2, rm.h / 2, (rm.z0 + rm.z1) / 2);
  light.position.copy(c).addScaledVector(d, -12);
  light.target.position.copy(c);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 1024); // 방 전체를 덮어도 고양이 그림자 약 5 mm/칸
  const sc = light.shadow.camera;
  light.position.copy(c).addScaledVector(d, -12); light.lookAt(c); light.updateMatrixWorld();
  const inv = light.matrixWorld.clone().invert(), q = new THREE.Vector3();
  let lo = 1e9, hi = -1e9, top = -1e9, bot = 1e9, far = 0;
  for (const x of [rm.x0 - 0.3, rm.x1 + 0.3]) for (const y of [0, rm.h + 0.2]) for (const z of [rm.z0 - 0.3, rm.z1 + 0.3]) {
    q.set(x, y, z).applyMatrix4(inv);
    lo = Math.min(lo, q.x); hi = Math.max(hi, q.x); bot = Math.min(bot, q.y); top = Math.max(top, q.y); far = Math.max(far, -q.z);
  }
  sc.left = lo; sc.right = hi; sc.top = top; sc.bottom = bot; sc.near = 0.5; sc.far = far + 1;
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.012;
  scene.add(light, light.target);

  // 창 둘레 벽(색·깊이 안 씀, 그림자만): 창 구멍 바깥을 막는 네 판
  const w = meta.window, r = rm; // 천장 그림자 판도 현관까지
  const hide = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const x = w.x0 - w.wall / 2;
  const slab = (z0: number, z1: number, y0: number, y1: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w.wall, y1 - y0, z1 - z0), hide);
    m.position.set(x, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = true;
    scene.add(m);
  };
  slab(r.z0 - 1, w.zmin, -0.5, r.h + 1);       // 창 한쪽
  slab(w.zmax, r.z1 + 1, -0.5, r.h + 1);       // 창 다른 쪽
  slab(w.zmin, w.zmax, w.ymax, r.h + 1);       // 창 위
  // 천장(창으로 높이 든 해가 방 안쪽 높은 곳을 비추는 것 막기)
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(r.x1 - r.x0, 0.1, r.z1 - r.z0), hide);
  ceil.position.set((r.x0 + r.x1) / 2, r.h + 0.06, (r.z0 + r.z1) / 2);
  ceil.castShadow = true;
  scene.add(ceil);

  // 해 자리 그림자 받는 판(바닥 높이, 창 모양 네모)
  // 가장자리는 6 cm 안으로(창 둘레 그림자 판의 그림자와 겹쳐 검은 띠가 생기지 않게)
  const cx = meta.patch.reduce((a, v) => a + v[0], 0) / 4, cz = meta.patch.reduce((a, v) => a + v[2], 0) / 4;
  const p = meta.patch.map((v) => {
    const dx = v[0] - cx, dz = v[2] - cz, l = Math.hypot(dx, dz);
    return [v[0] - (dx / l) * 0.08, v[1], v[2] - (dz / l) * 0.08];
  });
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const catcher = new THREE.Mesh(g, new THREE.ShadowMaterial({ color: 0x4a2c18, opacity, side: THREE.DoubleSide, depthWrite: false }));
  catcher.receiveShadow = true;
  catcher.renderOrder = 1;
  scene.add(catcher);
  return { light, catcher };
}

let blobTex: THREE.Texture | null = null;
/** 접촉 그늘(바닥 동그라미): 가운데 진하고 가장자리로 사라짐. 크기 = 가로 sx · 세로 sz(미터) */
export function contactShadow(sx: number, sz: number, opacity = 0.55) {
  if (!blobTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d')!;
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    blobTex = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), new THREE.MeshBasicMaterial({
    color: 0x1a120c, alphaMap: blobTex, transparent: true, opacity, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  m.userData.blob = opacity; // houseBatch.mergeBlobs: 움직이지 않는 것은 한 번에 그림
  return m;
}
