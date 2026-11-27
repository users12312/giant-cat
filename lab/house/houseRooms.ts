// 방 늘리기 1단계(11-27, docs/아파트-설계.md 6장): 복도 + 아이방을 판이 시작된 뒤 뒤에서 받아(house-kids.glb · house-kids-lm.webp · house-kids-meta.json)
// 거실과 같은 방식(구운 빛 MeshBasic + 라이트맵 UV 1, 마루 반사)으로 그리고, 받고 나면 거실 뒤 벽 미닫이 문이 열림(그때까지 문 구멍은 막힘 상자 DOOR_SHUT).
// 그리기 아끼기: 카메라가 있는 방 + 화면 안에 든 열린 문 너머 방만 그림(거실 구운 방 = 카메라 층 1, 복도·아이방 = 묶음 켜고 끔). 하늘·바깥 그림은 늘 그림.
// 빛 탐침 둘(아이방·복도): 그 방에 들어간 고양이·장난감이 그 방 빛을 입음(envAt). 만드는 곳 tools/blender/house_kids.py · house_bake.py.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RULES } from '../../shared/rules';
import type { HouseWorld } from '../../shared/houseWorld';
import { addGloss, type Room } from './houseRoom';
import { captureProbe } from './houseLight';
import { DOORS, DOOR_SHUT, zoneAt, type Zone } from './kidsWorld';
import type { Lod } from './houseLod';

const RR = RULES.rooms;
const LIVING_LAYER = 1, KIDS_LAYER = 2;
interface KidsMeta { lm: { file: string; range: number; size: number }; shared: string[]; window: { x: number; zmin: number; zmax: number; ymin: number; ymax: number } }

export interface RoomsOpts { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; room: Room; world: HouseWorld; lod?: Lod; toys?: { mesh: THREE.Object3D; showKids(on: boolean): void } } // toys = 아이방·복도 장난감 그림(그 방을 그릴 때만)

export function createRooms(o: RoomsOpts) {
  const leaf = o.room.group.getObjectByName('living_door');
  const leafOpen = (leaf?.userData.open as THREE.Vector3 | undefined)?.clone() ?? leaf?.position.clone() ?? new THREE.Vector3();
  const slide = DOORS.living.x1 - DOORS.living.x0 + 0.02;
  let openK = 0, openWant = 0; // 0 = 닫힘 · 1 = 열림(문짝이 벽 속)
  const setLeaf = () => { if (leaf) { leaf.position.set(leafOpen.x + slide * (1 - openK), leafOpen.y, leafOpen.z); leaf.visible = openK < 0.999; } };
  /** 문 구멍 막힘: 반쯤 넘게 열리면 지나갈 수 있음 */
  const syncShut = () => {
    const i = o.world.solids.indexOf(DOOR_SHUT);
    if (openK > 0.6 && i >= 0) o.world.solids.splice(i, 1);
    else if (openK <= 0.6 && i < 0) o.world.solids.push(DOOR_SHUT);
  };
  setLeaf(); syncShut();
  const groups: Record<'hall' | 'kids', THREE.Object3D | null> = { hall: null, kids: null };
  type Env = ReturnType<typeof captureProbe>['env'];
  let probes: { kids: Env; hall: Env } | null = null;
  let loading: Promise<void> | null = null, loaded = false;
  const toyEnv: ((e: THREE.Texture | null) => void)[] = [];
  const box = (d: { x0: number; x1: number; z0: number; z1: number; h: number }) => new THREE.Box3(new THREE.Vector3(d.x0 - RR.portal.margin, 0, d.z0 - RR.portal.margin), new THREE.Vector3(d.x1 + RR.portal.margin, d.h, d.z1 + RR.portal.margin));
  const portal = { living: box(DOORS.living), kids: box(DOORS.kids) };
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4();
  const seen = { living: true, hall: false, kids: false, impLiving: false, impKids: false };
  const tris = { living: 0, hall: 0, kids: 0 };
  const triOf = (g: THREE.Object3D) => { let t = 0; g.traverse((m) => { const mm = m as THREE.Mesh; if (mm.isMesh && mm.name !== 'sky' && !o.room.outside.includes(mm)) { const gg = mm.geometry; t += mm.userData.fullTris ?? (gg.index ? gg.index.count : gg.getAttribute('position').count) / 3; } }); return Math.round(t); }; // houseLod 가 칸으로 나눈 것은 원래 수
  // 문틈 그림 판(설계 6장): 세상 예산을 넘을 때 문 두 개 너머 방은 문 구멍 자리에 미리 찍은 그림 한 장으로(방 하나만 그림)
  type Imp = { mesh: THREE.Mesh; rt: THREE.WebGLRenderTarget; cam: THREE.PerspectiveCamera; layer: number; made: boolean };
  function makeImp(w: number, h: number, at: THREE.Vector3, rotY: number, from: THREE.Vector3, layer: number): Imp {
    const rt = new THREE.WebGLRenderTarget(256, Math.round(256 * h / w), { type: THREE.HalfFloatType });
    const d = from.distanceTo(at);
    const cam = new THREE.PerspectiveCamera(2 * Math.atan(h / 2 / d) * 180 / Math.PI, w / h, 0.05, 30);
    cam.position.copy(from); cam.lookAt(at); cam.updateMatrixWorld(); cam.layers.set(layer);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: rt.texture }));
    mesh.position.copy(at); mesh.rotation.y = rotY; mesh.visible = false; mesh.name = 'doorImpostor';
    o.scene.add(mesh);
    return { mesh, rt, cam, layer, made: false };
  }
  function capture(im: Imp) {
    const kv = groups.kids?.visible ?? false;
    if (groups.kids) groups.kids.visible = true;
    const tv = o.toys?.mesh.visible ?? false; if (o.toys) { o.toys.mesh.visible = true; o.toys.showKids(true); }
    o.lod?.full(); // 다른 카메라로 찍음: 줄인 모양·뺀 칸 없이
    o.renderer.setRenderTarget(im.rt); o.renderer.render(o.scene, im.cam); o.renderer.setRenderTarget(null);
    if (groups.kids) groups.kids.visible = kv;
    if (o.toys) o.toys.mesh.visible = tv;
    im.made = true;
  }
  let imps: { living: Imp; kids: Imp } | null = null;
  /** 문 구멍이 화면에서 차지하는 몫(0~1) */
  const ndc = new THREE.Vector3();
  function areaOf(b: THREE.Box3) {
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
    for (let i = 0; i < 8; i++) {
      ndc.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(o.camera.matrixWorldInverse);
      if (ndc.z > -0.05) return 1; // 카메라 바로 앞·뒤에 걸침 = 크게 봄
      ndc.applyMatrix4(o.camera.projectionMatrix);
      x0 = Math.min(x0, ndc.x); x1 = Math.max(x1, ndc.x); y0 = Math.min(y0, ndc.y); y1 = Math.max(y1, ndc.y);
    }
    return Math.max(0, Math.min(1, x1) - Math.max(-1, x0)) * Math.max(0, Math.min(1, y1) - Math.max(-1, y0)) / 4;
  }

  async function load() {
    const t0 = performance.now();
    const meta: KidsMeta = await (await fetch('/models/house-kids-meta.json')).json();
    const [gltf, lm] = await Promise.all([
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/house-kids.glb'),
      new THREE.TextureLoader().loadAsync(meta.lm.file),
    ]);
    lm.colorSpace = THREE.SRGBColorSpace; lm.channel = 1; lm.flipY = false; lm.anisotropy = 4;
    lm.minFilter = THREE.LinearMipmapLinearFilter;
    const lmK = meta.lm.range * Math.PI;
    // 거실과 같은 질감(마루·벽지)은 거실 것을 다시 씀(kids glb 에는 아주 작은 그림만 들어 있음). 팔레트는 굽기마다 칸 차례가 바뀔 수 있어 아이방 것을 씀
    const shared = new Map<string, THREE.Texture>();
    o.room.group.traverse((m) => { const mt = (m as THREE.Mesh).material as THREE.MeshBasicMaterial; if (mt?.map && meta.shared.includes(mt.name)) shared.set(mt.name, mt.map); });
    const gloss: ReturnType<typeof addGloss>[] = [];
    gltf.scene.traverse((m) => {
      const mesh = m as THREE.Mesh; if (!mesh.isMesh) return;
      const std = mesh.material as THREE.MeshStandardMaterial;
      if (std.name === 'lamp') mesh.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.93, 0.82).multiplyScalar(1.6) });
      else {
        const map = shared.get(std.name) ?? std.map;
        if (std.name === 'pal' && map === std.map && map) { map.magFilter = THREE.NearestFilter; map.minFilter = THREE.NearestFilter; map.generateMipmaps = false; map.needsUpdate = true; }
        const mat = new THREE.MeshBasicMaterial({ map, color: std.color, lightMap: lm, lightMapIntensity: lmK });
        mat.name = std.name;
        if (std.name === 'floor') gloss.push(addGloss(mat, { k: 0.55, lod: 3.2 }));
        mesh.material = mat;
        if (map !== std.map) std.map?.dispose();
      }
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    });
    const hall = gltf.scene.getObjectByName('hall'), kids = gltf.scene.getObjectByName('kids');
    // 아이방 창 유리(아주 옅게, 비스듬히 보면 반사)
    const w = meta.window;
    const glassMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false });
    const gg = addGloss(glassMat, { k: 0.7, lod: 0.3 }, true);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w.zmax - w.zmin, w.ymax - w.ymin), glassMat);
    glass.rotation.y = Math.PI / 2; glass.position.set(w.x - 0.02, (w.ymin + w.ymax) / 2, (w.zmin + w.zmax) / 2); glass.renderOrder = 3;
    kids?.add(glass);
    gltf.scene.name = 'rooms';
    o.scene.add(gltf.scene);
    groups.hall = hall ?? null; groups.kids = kids ?? null;
    // 빛 탐침(방이 다 보이는 채로 찍음): 아이방 · 복도 → 마루 반사·장난감·고양이
    o.lod?.full();
    const pk = captureProbe(o.renderer, o.scene, new THREE.Vector3(...RR.probes.kids as [number, number, number]));
    const ph = captureProbe(o.renderer, o.scene, new THREE.Vector3(...RR.probes.hall as [number, number, number]));
    for (const g of gloss) { g.u.value = pk.cube; g.u2.value = pk.cube; g.on.value = 1; }
    gg.u.value = pk.cube; gg.u2.value = pk.cube; gg.on.value = 1;
    probes = { kids: pk.env, hall: ph.env };
    for (const f of toyEnv) f(pk.env);
    // 거실 구운 방은 카메라 층 1 로(방 밖에서는 그리지 않을 수 있게). 하늘·바깥 그림·유리는 늘 그림
    const keep = new Set<THREE.Object3D>(o.room.outside);
    o.room.group.traverse((m) => { if ((m as THREE.Mesh).isMesh && !keep.has(m) && m.name !== 'sky') m.layers.set(LIVING_LAYER); });
    o.camera.layers.enable(LIVING_LAYER);
    kids?.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.layers.set(KIDS_LAYER); });
    o.camera.layers.enable(KIDS_LAYER);
    tris.living = triOf(o.room.group); tris.hall = hall ? triOf(hall) : 0; tris.kids = kids ? triOf(kids) : 0;
    const L = DOORS.living, D = DOORS.kids, cx = (L.x0 + L.x1) / 2, cz = (D.z0 + D.z1) / 2;
    imps = {
      living: makeImp(L.x1 - L.x0, L.h, new THREE.Vector3(cx, L.h / 2, L.z1), Math.PI, new THREE.Vector3(cx, L.h / 2, L.z1 - RR.portal.dist), LIVING_LAYER),
      kids: makeImp(D.z1 - D.z0, D.h, new THREE.Vector3(D.x0, D.h / 2, cz), Math.PI / 2, new THREE.Vector3(D.x0 + RR.portal.dist, D.h / 2, cz), KIDS_LAYER),
    };
    capture(imps.kids);
    o.lod?.add(gltf.scene, true); // 아이방·복도 구운 덩어리도 칸으로
    loaded = true;
    console.log('[rooms] 복도·아이방', ((performance.now() - t0) / 1000).toFixed(1) + 's');
  }

  const api = {
    /** 복도·아이방 받기(한 번만). 이야기 판은 판 시작 RR.load 초 뒤, 빠른 판 아이방 단계는 판 전에 기다림 */
    load() { return (loading ??= load().catch((e) => { console.warn('[rooms] 못 받음', e); })); },
    get loaded() { return loaded; },
    get open() { return openK > 0.999; },
    /** 문 열기·닫기(now = 바로, 아니면 RR.open 초 동안 미닫이) */
    setOpen(on: boolean, now = false) {
      if (on && !loaded) return;
      openWant = on ? 1 : 0;
      if (now) { openK = openWant; setLeaf(); }
      syncShut();
    },
    /** 방 빛 탐침(아이방·복도, 받기 전이면 null — 거실 탐침을 씀) */
    envAt(x: number, z: number): Env | null {
      if (!probes || z > -2.46) return null;
      return zoneAt(x, z) === 'kids' ? probes.kids : probes.hall;
    },
    /** 장난감 그림 재질에 아이방 빛을 넣을 곳 */
    onEnv(f: (e: THREE.Texture | null) => void) { toyEnv.push(f); if (probes) f(probes.kids); },
    zoneAt,
    /** 지금 그리는 방(시험·숫자) */
    seen: () => ({ ...seen }),
    state: () => ({ openK, openWant, loaded }),
    update(dt: number) {
      if (openK !== openWant) {
        openK = THREE.MathUtils.clamp(openK + Math.sign(openWant - openK) * dt / RR.open, 0, 1);
        setLeaf(); syncShut();
      }
      if (!loaded) { if (o.toys) o.toys.mesh.visible = o.camera.position.z < -2.46; return; } // 받기 전: 거실에선 문 너머 장난감 안 그림
      // 방마다 그리기: 카메라가 있는 방 + 화면에 든 열린 문 너머
      const cam = o.camera;
      cam.updateMatrixWorld();
      fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const z: Zone = zoneAt(cam.position.x, cam.position.z);
      const lOpen = openK > 0.02, pL = lOpen && fr.intersectsBox(portal.living), pK = fr.intersectsBox(portal.kids);
      if (imps && !imps.living.made && openK > 0.999) capture(imps.living); // 문이 다 열린 뒤 한 번 찍음
      // 카메라가 있는 방은 늘 그림. 문 두 개 너머까지 보이면 세상 예산(RR.budget) 안에서 화면에 크게 든 쪽을 그리고 나머지는 문틈 그림 판
      const all = tris.living + tris.hall + tris.kids <= RR.budget;
      let L = z === 'living', K = z === 'kids', iL = false, iK = false;
      if (z === 'living') { if (pL && pK) { if (all) K = true; else iK = true; } }
      else if (z === 'kids') { if (pK && pL) { if (all) L = true; else iL = true; } }
      else if (pL && pK && !all) { if (areaOf(portal.living) >= areaOf(portal.kids)) { L = true; iK = true; } else { K = true; iL = true; } }
      else { L = pL; K = pK; }
      seen.living = L; seen.kids = K; seen.hall = z === 'hall' || (z === 'living' && pL) || (z === 'kids' && pK);
      seen.impLiving = iL && !!imps?.living.made; seen.impKids = iK && !!imps?.kids.made;
      if (L) cam.layers.enable(LIVING_LAYER); else cam.layers.disable(LIVING_LAYER);
      if (groups.hall) groups.hall.visible = seen.hall;
      if (groups.kids) groups.kids.visible = K;
      if (o.toys) { o.toys.mesh.visible = K || seen.hall; o.toys.showKids(K); } // 장난감(블록·도미노·볼링 핀)은 아이방·복도를 그릴 때만(아이방 것은 아이방을 그릴 때만)
      if (imps) { imps.living.mesh.visible = seen.impLiving; imps.kids.mesh.visible = seen.impKids; }
    },
    /** 시험 숫자: 지금 그리는 세상 삼각형(구운 방들) */
    worldTris() {
      let t = 0;
      const count = (g: THREE.Object3D) => g.traverse((m) => { const mm = m as THREE.Mesh; if (mm.isMesh && mm.visible && mm.name !== 'sky') { const gg = mm.geometry; t += (gg.index ? gg.index.count : gg.getAttribute('position').count) / 3; } });
      if (seen.living) count(o.room.group);
      if (seen.hall && groups.hall) count(groups.hall);
      if (seen.kids && groups.kids) count(groups.kids);
      return Math.round(t) + (seen.impLiving ? 2 : 0) + (seen.impKids ? 2 : 0);
    },
  };
  return api;
}
export type Rooms = ReturnType<typeof createRooms>;
