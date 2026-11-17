// 옷장 카드 아이콘: 손그림이 아니라 실제 3D 꾸미기를 받은 뒤 한 번 찍어 둔 그림(아이콘 = 입었을 때 모습).
// 작은 그림판 하나(WebGL)를 잠깐 만들어 물건마다 찍고 바로 버린다. 꼬리 물건은 떼어 낸 꼬리(cat2 의 든 꼬리 모양) 위에 실제 자리 그대로 붙여 찍음.
// 줄무늬는 같은 줄 셰이더(STRIPE_GLSL)를 꼬리에 입혀 찍음. 배지는 3D 가 아니라 rewardArt 그림을 그대로 씀.
import * as THREE from 'three';
import { loadCat2, cat2Assets } from '../miner/cat2Load';
import { loadCosmetics, measureCat2, placeOf, cosMesh, type CosMeasure } from '../miner/cat2Cos';
import { STRIPE_GLSL, STRIPE_MUL, tailParam } from '../miner/cat2CosStripe';
import { soften } from '../world/soft';
import { ITEMS, type ItemId } from '../../shared/reward';

let done: Promise<Map<ItemId, string>> | null = null;

/** 3D 꾸미기 아이콘들(data URL). 실패하면 빈 표(카드는 손그림 그대로) */
export function cosThumbs(size = 160): Promise<Map<ItemId, string>> {
  return (done ??= make(size).catch(() => new Map()));
}

function stripedTail(a: ReturnType<typeof cat2Assets>, M: CosMeasure, striped: boolean) {
  const g = a.tail.clone(), pos = g.getAttribute('position'), n = pos.count;
  const aT = new Float32Array(n), aU = new Float32Array(n), v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).add(a.tailRoot);
    aT[i] = tailParam(M.line, v, c); aU[i] = v.sub(c).normalize().dot(M.line.up);
  }
  g.setAttribute('aT', new THREE.BufferAttribute(aT, 1)); g.setAttribute('aU', new THREE.BufferAttribute(aU, 1));
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (striped) m.onBeforeCompile = (sh) => {
    sh.uniforms.uMul = { value: STRIPE_MUL };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aT; attribute float aU; varying float vT; varying float vU;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vU = aU;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uMul; varying float vT; varying float vU;${STRIPE_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), uMul, cosStripe(vT, vU));');
  };
  m.customProgramCacheKey = () => 'cos-thumb-tail-' + striped;
  const mesh = new THREE.Mesh(g, soften(m, { wrap: 0.65, rim: 0.2, pastel: 0 }));
  mesh.position.copy(a.tailRoot);
  return mesh;
}

async function make(size: number) {
  await Promise.all([loadCat2(), loadCosmetics()]);
  const a = cat2Assets();
  let body: THREE.SkinnedMesh | null = null;
  a.scene.traverse((o) => { if (!body && (o as THREE.SkinnedMesh).isSkinnedMesh) body = o as THREE.SkinnedMesh; });
  if (!body) return new Map<ItemId, string>();
  const M = measureCat2(body);
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.outputColorSpace = THREE.SRGBColorSpace; r.setPixelRatio(1); r.setSize(size, size, false); r.setClearColor(0, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff3e2, 0xa88c6a, 1.0));
  const key = new THREE.DirectionalLight(0xffe2b8, 2.0); key.position.set(2, 3.5, 4);
  const rim = new THREE.DirectionalLight(0xfff0d6, 1.3); rim.position.set(-2.5, 2, -3);
  scene.add(key, rim);
  const cam = new THREE.PerspectiveCamera(26, 1, 0.001, 50);
  const out = new Map<ItemId, string>();
  for (const it of ITEMS) {
    if (it.slot === 'badge') continue;
    const g = new THREE.Group(); scene.add(g);
    let view = new THREE.Vector3(0.35, 0.25, 1); // 보는 방향(물건 쪽에서 카메라 쪽)
    if (it.slot === 'tail') {
      g.add(stripedTail(a, M, it.id === 'tail_stripe'));
      view = new THREE.Vector3(1, 0.55, 0.15);
    }
    const pl = placeOf(it.id, M);
    if (pl) {
      const m = cosMesh(it.id, pl.m, false, pl.glow, false, M);
      if (m) g.add(m);
      if (it.id === 'back_pack') view.set(-0.45, 0.3, -1);
    } else if (it.slot !== 'tail') { scene.remove(g); continue; }
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(it.slot === 'tail' && g.children[1] ? g.children[1] : g), sph = box.getBoundingSphere(new THREE.Sphere());
    if (it.slot === 'tail' && g.children[1]) sph.radius *= it.id === 'tail_ribbon' ? 1.6 : 1.25; // 꼬리 물건은 물건 둘레 + 꼬리 조금
    const dist = sph.radius / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2)) * 1.02;
    cam.position.copy(sph.center).addScaledVector(view.normalize(), dist); cam.lookAt(sph.center);
    cam.near = dist * 0.05; cam.far = dist * 4; cam.updateProjectionMatrix();
    r.render(scene, cam);
    out.set(it.id, canvas.toDataURL('image/png'));
    scene.remove(g);
  }
  r.dispose(); r.forceContextLoss();
  return out;
}
