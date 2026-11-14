// 먼 풍경 2D 그림 띠: 맵 둘레를 감싼 큰 원호(원기둥 조각) 여러 겹. 겹마다 거리가 달라 카메라가 움직이면 다르게 밀린다.
// 북 = 고양이 왕국(가까운 겹 + 중간 겹 둘), 동 = 호수, 남 = 호수 좌우 뒤집기, 서·네 면 뒤 = 먼 산맥 고리(6조각, 번갈아 뒤집어 이음매 숨김).
// 그림은 첫 화면이 그려진 뒤에 받는다(약 1.7MB). 다 받으면 onReady → 3D 먼 산을 숨긴다. ?bd=3d 이면 아예 안 받는다.
// 방위: 0° = 북(-z), 90° = 동(+x). 같은 방위에서 바라보면 방위가 커질수록 오른쪽(그림 u 가 커지는 쪽).
import * as THREE from 'three';

const DEG = Math.PI / 180;
const CENTER = { x: 0, z: 8 }; // 걷는 땅 가운데(한 맵 대결: x ±40, z -40~56)
const HAZE_LO = 0xdfe6d0; // 아래쪽 안개빛(땅 안개 mapLook 과 같은 색)
const HAZE_HI = 0xbfe3f2; // 위쪽 안개빛(하늘 지평선색)
const FADE = 0.1; // 이어지지 않는 끝은 이 비율만큼 서서히 투명하게
const START_DELAY_MS = 800; // 첫 화면 뒤 잠깐 기다렸다가 받기(고양이 고화질과 다투지 않게)
/** 시간대에 따라 lab/mapLook.ts 가 바꾸는 값(모든 겹이 같은 객체를 본다): color = 그림 밝기, lo·hi = 아래·위 안개빛 */
export const backdropTint = { color: new THREE.Color(0xffffff), lo: new THREE.Color(HAZE_LO), hi: new THREE.Color(HAZE_HI) };
const ASSETS = ['mountains-far', 'kingdom-near', 'kingdom-midA', 'kingdom-midB', 'east-lake'] as const;
type Asset = typeof ASSETS[number];

interface Arc { a0: number; span: number; flip?: boolean; fadeL?: boolean; fadeR?: boolean } // 방위 시작·폭(도)
interface Strip {
  img: Asset;
  r: number; // 중심에서 거리(m)
  follow: number; // 카메라를 따라오는 정도 0~1(0 = 땅에 고정, 클수록 멀리 있는 듯 덜 밀림). 먼 겹이 카메라 far·하늘 돔 안에 머물게 함
  order: number; // renderOrder: 하늘 돔(-10) 다음, 먼 겹이 먼저
  haze: number; // 안개빛 섞는 정도(먼 겹일수록 큼)
  sink: number; // 그림 높이 중 땅 밑으로 묻는 비율(그림 맨 아래 띠가 땅에 붙게)
  top: number; // 그림 위쪽 빈 투명 부분을 잘라내는 높이(0~1, 눈대중). 화소 낭비를 줄임
  arcs: Arc[];
}

const STRIPS: Strip[] = [
  // 가장 먼 겹: 산맥·구름 고리. 땅 끝(260m) 너머라 아래를 넉넉히 묻어 틈이 안 보이게
  { img: 'mountains-far', r: 310, follow: 0.6, order: -9, haze: 0.3, sink: 0.12, top: 0.76,
    arcs: [0, 1, 2, 3, 4, 5].map((k) => ({ a0: k * 60, span: 60, flip: k % 2 === 1 })) },
  // 동쪽 호수 + 남쪽(좌우 뒤집은 호수)
  { img: 'east-lake', r: 210, follow: 0, order: -8, haze: 0.2, sink: 0.03, top: 0.78,
    arcs: [{ a0: 50, span: 80, fadeL: true, fadeR: true }, { a0: 140, span: 80, flip: true, fadeL: true, fadeR: true }] },
  // 북쪽 왕국 중간 겹: 왼쪽 A, 오른쪽 B (같은 화소 크기로 이어 붙임)
  // (11-06 Claude: 폰에서 성이 하늘을 꽉 채워 → 조각을 좁게 여러 번 이어 붙여 낮고 멀게)
  { img: 'kingdom-midA', r: 260, follow: 0, order: -8, haze: 0.3, sink: 0.06, top: 0.9, arcs: [{ a0: -54, span: 27, fadeL: true }, { a0: 0, span: 27 }] },
  { img: 'kingdom-midB', r: 260, follow: 0, order: -8, haze: 0.3, sink: 0.02, top: 0.92, arcs: [{ a0: -27, span: 27 }, { a0: 27, span: 27, fadeR: true }] },
  // 북쪽 왕국 가까운 겹
  { img: 'kingdom-near', r: 200, follow: 0, order: -7, haze: 0.14, sink: 0.04, top: 0.9, arcs: [{ a0: -34, span: 34, fadeL: true }, { a0: 0, span: 34, flip: true, fadeR: true }] },
];

/** 원호 조각들을 한 덩어리 지오메트리로. 중심 = 원점, H = 그림 전체 높이(m) */
function buildArcs(s: Strip, H: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const y0 = -s.sink * H, y1 = (s.top - s.sink) * H;
  for (const a of s.arcs) {
    const n = Math.max(2, Math.ceil(a.span / 10)); // 곡면이 각져 보이지 않게 약 10°마다 나눔
    const ts = new Set<number>();
    for (let i = 0; i <= n; i++) ts.add(i / n);
    if (a.fadeL) ts.add(FADE);
    if (a.fadeR) ts.add(1 - FADE);
    const list = [...ts].sort((p, q) => p - q);
    const base = pos.length / 3;
    for (const t of list) {
      const az = (a.a0 + t * a.span) * DEG, x = Math.sin(az) * s.r, z = -Math.cos(az) * s.r;
      const u = a.flip ? 1 - t : t;
      const al = Math.min(a.fadeL ? t / FADE : 1, a.fadeR ? (1 - t) / FADE : 1); // 끝 흐림(정점 색 알파)
      pos.push(x, y0, z, x, y1, z);
      uv.push(u, 0, u, s.top);
      col.push(1, 1, 1, al, 1, 1, 1, al);
    }
    for (let i = 0; i < list.length - 1; i++) { const b = base + i * 2; idx.push(b, b + 2, b + 3, b, b + 3, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); // 4칸 = 알파까지
  g.setIndex(idx);
  return g;
}

/** 안개 없이(fog 끔) 겹마다 직접 안개빛을 섞는다: 아래는 땅 안개색, 위는 하늘색 쪽으로 */
function makeMat(tex: THREE.Texture, haze: number, top: number): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({
    map: tex, vertexColors: true, transparent: true, depthWrite: false, alphaTest: 0.02, side: THREE.DoubleSide, fog: false,
    forceSinglePass: true, // 안쪽·바깥쪽 어디서 봐도 보이게 양면, 그리기는 한 번만
  });
  m.color = backdropTint.color; // 같은 Color 를 함께 씀(그림 밝기를 한 번에 바꾸려고)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHazeLo = { value: backdropTint.lo };
    sh.uniforms.uHazeHi = { value: backdropTint.hi };
    sh.uniforms.uHaze = { value: haze };
    sh.uniforms.uTop = { value: top };
    sh.fragmentShader = 'uniform vec3 uHazeLo;\nuniform vec3 uHazeHi;\nuniform float uHaze;\nuniform float uTop;\n'
      + sh.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\n#ifdef USE_MAP\n diffuseColor.rgb = mix(diffuseColor.rgb, mix(uHazeLo, uHazeHi, smoothstep(0.0, uTop, vMapUv.y)), uHaze);\n#endif');
  };
  return m;
}

function makeStrip(s: Strip, tex: THREE.Texture): THREE.Mesh {
  const im = tex.image as HTMLImageElement; // 그림 비율대로 높이를 정한다
  const H = s.r * s.arcs[0].span * DEG * (im.height / im.width);
  const mesh = new THREE.Mesh(buildArcs(s, H), makeMat(tex, s.haze, s.top));
  mesh.name = `bd2d-${s.img}`;
  mesh.renderOrder = s.order;
  mesh.position.set(CENTER.x, 0, CENTER.z);
  if (s.follow > 0) { // 카메라를 일부 따라오게: 먼 겹은 덜 밀려 보이고, 카메라가 멀리 가도 겹 안에 머문다
    mesh.frustumCulled = false; // 위치를 그리기 직전에 바꾸므로 시야 검사는 건너뜀(몇 장 안 됨)
    mesh.onBeforeRender = (_r, _s, cam) => {
      mesh.position.set(CENTER.x + (cam.position.x - CENTER.x) * s.follow, 0, CENTER.z + (cam.position.z - CENTER.z) * s.follow);
      mesh.updateMatrixWorld();
    };
  }
  return mesh;
}

const sleep = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));

/** 그림 5장을 받아 group 에 겹들을 채운다. 하나라도 실패하면 아무것도 보이지 않고 false */
async function load(renderer: THREE.WebGLRenderer, group: THREE.Group): Promise<boolean> {
  const loader = new THREE.TextureLoader();
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  let list: THREE.Texture[] = [];
  try {
    list = await Promise.all(ASSETS.map((n) => loader.loadAsync(`/backdrop/${n}.webp`)));
    const tex = {} as Record<Asset, THREE.Texture>;
    ASSETS.forEach((n, i) => {
      const t = list[i];
      t.colorSpace = THREE.SRGBColorSpace;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = aniso;
      tex[n] = t;
    });
    for (const t of list) { renderer.initTexture(t); await sleep(70); } // 한 장씩 GPU 에 올려 한 프레임에 몰리지 않게
    for (const s of STRIPS) group.add(makeStrip(s, tex[s.img]));
    return true;
  } catch (e) {
    console.warn('[backdrop2d] 그림을 못 받아 3D 먼 산을 그대로 둠', e);
    for (const t of list) t.dispose();
    group.clear();
    return false;
  }
}

/**
 * 빈 group 을 scene 에 바로 붙여 돌려준다(mapLab 이 마을 묶음으로 끄고 켤 수 있게). 첫 화면이 그려진 뒤 그림을 받아 채우고,
 * 모두 성공하면 onReady 를 부른다(부른 쪽이 3D 먼 산을 숨김).
 */
export function createBackdrop2d(scene: THREE.Scene, onReady: () => void): THREE.Group {
  const group = new THREE.Group();
  group.name = 'town-backdrop2d';
  scene.add(group);
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('bd') === '3d') return group;
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = (...a) => { // 처음 그리는 순간 한 번만
    scene.onBeforeRender = prev;
    prev.apply(scene, a);
    const renderer = a[0];
    setTimeout(() => { void load(renderer, group).then((ok) => { if (ok) onReady(); }); }, START_DELAY_MS);
  };
  return group;
}
