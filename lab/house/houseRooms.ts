// 방 늘리기 1단계(11-27, docs/아파트-설계.md 6장): 복도 + 아이방을 판이 시작된 뒤 뒤에서 받아(house-kids.glb · house-kids-lm.webp · house-kids-meta.json)
// 거실과 같은 방식(구운 빛 MeshBasic + 라이트맵 UV 1, 마루 반사)으로 그리고, 받고 나면 거실 뒤 벽 미닫이 문이 열림(그때까지 문 구멍은 막힘 상자 DOOR_SHUT).
// 그리기 아끼기: 카메라가 있는 방 + 화면 안에 든 열린 문 너머 방만 그림(거실 구운 방 = 카메라 층 1, 복도·아이방 = 묶음 켜고 끔). 하늘·바깥 그림은 늘 그림.
// 빛 탐침 둘(아이방·복도): 그 방에 들어간 고양이·장난감이 그 방 빛을 입음(envAt). 만드는 곳 tools/blender/house_kids.py · house_bake.py.
// 11-28 서재(house-study.glb, loadStudy): 복도 북쪽 벽 여닫이 문(문짝 'study_door' 는 복도 glb 안 움직이는 물체, 닫힌 동안 STUDY_SHUT) · 카메라 층 3 · 빛 탐침.
//  그리기는 복도가 가운데: 방(거실·아이방·서재)은 문 하나 너머(복도에서)거나 문 둘 너머 — 문 둘 너머는 예산 안이면 그리고 넘으면 문틈 그림 판.
// 11-28 안방(house-bed.glb, loadBed): 거실 앞 벽 여닫이 문(문짝 'bed_door' 는 거실 glb 의 움직이는 물체 → 장면으로 옮김, 닫힌 동안 BED_SHUT) · 카메라 층 4 · 빛 탐침 · 거울.
//  그리기 = 카메라 방에서 열린 문(화면 안)을 따라 이웃 방으로 넓혀 감(화면에 크게 든 문 먼저, 예산 넘으면 문틈 그림 판).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RULES } from '../../shared/rules';
import type { HouseWorld } from '../../shared/houseWorld';
import { addGloss, type Room } from './houseRoom';
import { captureProbe, warmShaders } from './houseLight';
import { DOORS, DOOR_SHUT, zoneAt, type Zone } from './kidsWorld';
import { SDOOR, STUDY_SHUT } from './studyWorld';
import { BDOOR, BED_SHUT } from './bedWorld';
import type { Lod } from './houseLod';

const RR = RULES.rooms;
const LIVING_LAYER = 1, KIDS_LAYER = 2, STUDY_LAYER = 3, BED_LAYER = 4, SR = RULES.study, BR = RULES.bed;
type Room5 = 'living' | 'hall' | 'kids' | 'study' | 'bed';
interface KidsMeta { lm: { file: string; range: number; size: number }; shared: string[]; window: { x: number; zmin: number; zmax: number; ymin: number; ymax: number } }
interface StudyMeta { lm: { file: string; range: number; size: number }; shared: string[]; window: { z: number; xmin: number; xmax: number; ymin: number; ymax: number } }

export interface RoomsOpts { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; room: Room; world: HouseWorld; lod?: Lod; toys?: { mesh: THREE.Object3D; showKids(on: boolean): void }; study?: { show(on: boolean): void }; bed?: { show(on: boolean): void } } // toys = 아이방·복도 장난감 그림(그 방을 그릴 때만) · study·bed = 서재·안방 물건 그림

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
  const groups: Record<'hall' | 'kids' | 'study' | 'bed', THREE.Object3D | null> = { hall: null, kids: null, study: null, bed: null };
  type Env = ReturnType<typeof captureProbe>['env'];
  let probes: { kids: Env; hall: Env } | null = null, studyEnv: Env | null = null, bedEnv: Env | null = null;
  // 서재 문(여닫이): 0 = 닫힘 · 1 = 열림(서재 안으로 90°)
  let leafS: THREE.Object3D | null = null, sK = 0, sWant = 0, sLoading: Promise<void> | null = null, sLoaded = false;
  const studyEnvCbs: ((e: THREE.Texture | null) => void)[] = [];
  const syncStudy = () => {
    if (leafS) leafS.rotation.y = -Math.PI / 2 * sK;
    const i = o.world.solids.indexOf(STUDY_SHUT);
    if (sK > 0.6 && i >= 0) o.world.solids.splice(i, 1);
    else if (sK <= 0.6 && i < 0) o.world.solids.push(STUDY_SHUT);
  };
  syncStudy();
  // 안방 문(여닫이, 거실 glb 의 'bed_door' → 장면으로 옮김: 거실 층에서 빠져 안방에서도 보임): 0 = 닫힘 · 1 = 열림(방 안으로 90°)
  const leafB = o.room.group.getObjectByName('bed_door') ?? null;
  if (leafB) {
    leafB.updateWorldMatrix(true, false); const wp = new THREE.Vector3(), wq = new THREE.Quaternion(); leafB.matrixWorld.decompose(wp, wq, new THREE.Vector3());
    leafB.removeFromParent(); leafB.position.copy(wp); leafB.quaternion.copy(wq); o.scene.add(leafB);
  }
  let bK = 0, bWant = 0, bLoading: Promise<void> | null = null, bLoaded = false;
  const bedEnvCbs: ((e: THREE.Texture | null) => void)[] = [];
  const syncBed = () => {
    if (leafB) leafB.rotation.y = -Math.PI / 2 * bK;
    const i = o.world.solids.indexOf(BED_SHUT);
    if (bK > 0.6 && i >= 0) o.world.solids.splice(i, 1);
    else if (bK <= 0.6 && i < 0) o.world.solids.push(BED_SHUT);
  };
  syncBed();
  let loading: Promise<void> | null = null, loaded = false;
  const toyEnv: ((e: THREE.Texture | null) => void)[] = [];
  const box = (d: { x0: number; x1: number; z0: number; z1: number; h: number }) => new THREE.Box3(new THREE.Vector3(d.x0 - RR.portal.margin, 0, d.z0 - RR.portal.margin), new THREE.Vector3(d.x1 + RR.portal.margin, d.h, d.z1 + RR.portal.margin));
  const portal = { living: box(DOORS.living), kids: box(DOORS.kids), study: box(SDOOR), bed: box(BDOOR) };
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4();
  const seen = { living: true, hall: false, kids: false, study: false, bed: false, impLiving: false, impKids: false, impStudy: false, impBed: false, impLivingB: false };
  const tris: Record<Room5, number> = { living: 0, hall: 0, kids: 0, study: 0, bed: 0 };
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
    const kv = groups.kids?.visible ?? false, sv = groups.study?.visible ?? false, bv = groups.bed?.visible ?? false;
    if (groups.kids) groups.kids.visible = true;
    if (groups.study) groups.study.visible = true;
    if (groups.bed) groups.bed.visible = true;
    const tv = o.toys?.mesh.visible ?? false; if (o.toys) { o.toys.mesh.visible = true; o.toys.showKids(true); }
    o.lod?.full(); // 다른 카메라로 찍음: 줄인 모양·뺀 칸 없이
    o.renderer.setRenderTarget(im.rt); o.renderer.render(o.scene, im.cam); o.renderer.setRenderTarget(null);
    if (groups.kids) groups.kids.visible = kv;
    if (groups.study) groups.study.visible = sv;
    if (groups.bed) groups.bed.visible = bv;
    if (o.toys) o.toys.mesh.visible = tv;
    im.made = true;
  }
  let imps: { living: Imp; kids: Imp; study?: Imp; bed?: Imp; livingB?: Imp } | null = null; // livingB = 안방에서 본 거실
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

  /** 구운 덩어리 재질: 구운 빛 MeshBasic + 라이트맵(UV 1) · 마루 반사 · 켜진 등은 밝게. 돌려줌 = 마루 반사 손잡이 */
  function convert(root: THREE.Object3D, lmMeta: { range: number }, lm: THREE.Texture, shared: Map<string, THREE.Texture>) {
    const gloss: ReturnType<typeof addGloss>[] = [];
    const lmK = lmMeta.range * Math.PI;
    root.traverse((m) => {
      const mesh = m as THREE.Mesh; if (!mesh.isMesh) return;
      const std = mesh.material as THREE.MeshStandardMaterial;
      if (std.name === 'lamp') mesh.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.93, 0.82).multiplyScalar(1.6) });
      else {
        const map = shared.get(std.name) ?? std.map;
        if (std.name === 'pal' && map === std.map && map) { map.magFilter = THREE.NearestFilter; map.minFilter = THREE.NearestFilter; map.generateMipmaps = false; map.needsUpdate = true; }
        const mat = new THREE.MeshBasicMaterial({ map, color: std.color, lightMap: lm, lightMapIntensity: lmK });
        mat.name = std.name;
        if (std.name === 'floor') gloss.push(addGloss(mat, { k: 0.55, lod: 3.2 }));
        if (std.name === 'mirror') gloss.push(addGloss(mat, { k: 0.92, lod: 0.0 })); // 11-28 안방 화장대 거울(방 빛 탐침을 비춤)
        mesh.material = mat;
        if (map !== std.map) std.map?.dispose();
      }
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    });
    return gloss;
  }
  const loadLm = async (file: string) => {
    const lm = await new THREE.TextureLoader().loadAsync(file);
    lm.colorSpace = THREE.SRGBColorSpace; lm.channel = 1; lm.flipY = false; lm.anisotropy = 4; lm.minFilter = THREE.LinearMipmapLinearFilter;
    return lm;
  };
  const sharedMaps = (names: string[]) => { const m = new Map<string, THREE.Texture>(); o.room.group.traverse((x) => { const mt = (x as THREE.Mesh).material as THREE.MeshBasicMaterial; if (mt?.map && names.includes(mt.name)) m.set(mt.name, mt.map); }); return m; };

  /** 서재 받기(복도·아이방 다음): 구운 덩어리 · 창 유리 · 빛 탐침 · 카메라 층 3 · 문틈 그림 판 */
  async function loadStudy() {
    await api.load();
    if (!loaded) return;
    const t0 = performance.now();
    const meta: StudyMeta = await (await fetch('/models/house-study-meta.json')).json();
    const [gltf, lm] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/house-study.glb'), loadLm(meta.lm.file)]);
    const gloss = convert(gltf.scene, meta.lm, lm, sharedMaps(meta.shared));
    const study = gltf.scene.getObjectByName('study') ?? gltf.scene;
    const w = meta.window;
    const glassMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false });
    const gg = addGloss(glassMat, { k: 0.7, lod: 0.3 }, true);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w.xmax - w.xmin, w.ymax - w.ymin), glassMat);
    glass.position.set((w.xmin + w.xmax) / 2, (w.ymin + w.ymax) / 2, w.z + 0.02); glass.renderOrder = 3;
    gltf.scene.add(glass);
    gltf.scene.name = 'study';
    await Promise.all([warmShaders(o.renderer, gltf.scene, o.scene, o.camera), warmShaders(o.renderer, o.scene, o.scene, o.camera)]); // 넣기 전에 이 방·이미 있는 물건의 셰이더를 뒤에서(빛 탐침·첫 화면 멈칫 없앰)
    o.scene.add(gltf.scene);
    groups.study = gltf.scene;
    // 빛 탐침(서재 가운데, 층 바꾸기 전 — 큐브 카메라는 층 0 만 봄)
    o.lod?.full();
    const ps = captureProbe(o.renderer, o.scene, new THREE.Vector3(...SR.probe as [number, number, number]));
    for (const g of [...gloss, gg]) { g.u.value = ps.cube; g.u2.value = ps.cube; g.on.value = 1; }
    studyEnv = ps.env;
    for (const f of studyEnvCbs) f(ps.env);
    gltf.scene.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.layers.set(STUDY_LAYER); });
    o.camera.layers.enable(STUDY_LAYER);
    tris.study = triOf(study);
    const S = SDOOR, cx = (S.x0 + S.x1) / 2;
    if (imps) { imps.study = makeImp(S.x1 - S.x0, S.h, new THREE.Vector3(cx, S.h / 2, S.z0), 0, new THREE.Vector3(cx, S.h / 2, S.z0 + RR.portal.dist), STUDY_LAYER); capture(imps.study); }
    o.lod?.add(gltf.scene, true);
    sLoaded = true;
    console.log('[rooms] 서재', ((performance.now() - t0) / 1000).toFixed(1) + 's', 'tris', tris.study);
  }

  /** 안방 받기(복도·아이방 다음, 거실 문 하나 너머): 구운 덩어리 · 창 유리 · 빛 탐침 · 카메라 층 4 · 문틈 그림 판 둘(안방 · 안방에서 본 거실) */
  async function loadBed() {
    await api.load();
    if (!loaded) return;
    const t0 = performance.now();
    const meta: KidsMeta = await (await fetch('/models/house-bed-meta.json')).json();
    const [gltf, lm] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/house-bed.glb'), loadLm(meta.lm.file)]);
    const gloss = convert(gltf.scene, meta.lm, lm, sharedMaps(meta.shared));
    const bed = gltf.scene.getObjectByName('bedroom') ?? gltf.scene;
    const w = meta.window;
    const glassMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false });
    const gg = addGloss(glassMat, { k: 0.7, lod: 0.3 }, true);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w.zmax - w.zmin, w.ymax - w.ymin), glassMat);
    glass.rotation.y = -Math.PI / 2; glass.position.set(w.x - 0.02, (w.ymin + w.ymax) / 2, (w.zmin + w.zmax) / 2); glass.renderOrder = 3;
    gltf.scene.add(glass);
    gltf.scene.name = 'bed';
    await Promise.all([warmShaders(o.renderer, gltf.scene, o.scene, o.camera), warmShaders(o.renderer, o.scene, o.scene, o.camera)]); // 넣기 전에 이 방·이미 있는 물건의 셰이더를 뒤에서(빛 탐침·첫 화면 멈칫 없앰)
    o.scene.add(gltf.scene);
    groups.bed = gltf.scene;
    o.lod?.full();
    const pb = captureProbe(o.renderer, o.scene, new THREE.Vector3(...BR.probe as [number, number, number]));
    for (const g of [...gloss, gg]) { g.u.value = pb.cube; g.u2.value = pb.cube; g.on.value = 1; }
    bedEnv = pb.env;
    for (const f of bedEnvCbs) f(pb.env);
    gltf.scene.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.layers.set(BED_LAYER); });
    o.camera.layers.enable(BED_LAYER);
    tris.bed = triOf(bed);
    const D = BDOOR, cx = (D.x0 + D.x1) / 2;
    if (imps) {
      imps.bed = makeImp(D.x1 - D.x0, D.h, new THREE.Vector3(cx, D.h / 2, D.z1), Math.PI, new THREE.Vector3(cx, D.h / 2, D.z1 - RR.portal.dist), BED_LAYER);
      imps.livingB = makeImp(D.x1 - D.x0, D.h, new THREE.Vector3(cx, D.h / 2, D.z0), 0, new THREE.Vector3(cx, D.h / 2, D.z0 + RR.portal.dist), LIVING_LAYER);
      capture(imps.bed);
    }
    o.lod?.add(gltf.scene, true);
    bLoaded = true;
    console.log('[rooms] 안방', ((performance.now() - t0) / 1000).toFixed(1) + 's', 'tris', tris.bed);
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
    // 거실과 같은 질감(마루·벽지)은 거실 것을 다시 씀(kids glb 에는 아주 작은 그림만 들어 있음). 팔레트는 굽기마다 칸 차례가 바뀔 수 있어 아이방 것을 씀
    const shared = new Map<string, THREE.Texture>();
    o.room.group.traverse((m) => { const mt = (m as THREE.Mesh).material as THREE.MeshBasicMaterial; if (mt?.map && meta.shared.includes(mt.name)) shared.set(mt.name, mt.map); });
    // 서재 문짝(움직이는 물체, 꼭짓점 색): 표준 재질 + 복도 빛 탐침 · 줄이기(houseLod)·층 바꾸기에서 빼려고 장면에 따로
    const leaf = gltf.scene.getObjectByName('study_door');
    if (leaf) {
      leaf.updateWorldMatrix(true, false); const wp = new THREE.Vector3(), wq = new THREE.Quaternion(); leaf.matrixWorld.decompose(wp, wq, new THREE.Vector3());
      leaf.removeFromParent(); leaf.position.copy(wp); leaf.quaternion.copy(wq);
      leaf.traverse((m) => { const mm = m as THREE.Mesh; if (mm.isMesh) mm.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }); });
      o.scene.add(leaf); leafS = leaf; syncStudy();
    }
    const gloss = convert(gltf.scene, meta.lm, lm, shared);
    const hall = gltf.scene.getObjectByName('hall'), kids = gltf.scene.getObjectByName('kids');
    // 아이방 창 유리(아주 옅게, 비스듬히 보면 반사)
    const w = meta.window;
    const glassMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false });
    const gg = addGloss(glassMat, { k: 0.7, lod: 0.3 }, true);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w.zmax - w.zmin, w.ymax - w.ymin), glassMat);
    glass.rotation.y = Math.PI / 2; glass.position.set(w.x - 0.02, (w.ymin + w.ymax) / 2, (w.zmin + w.zmax) / 2); glass.renderOrder = 3;
    kids?.add(glass);
    gltf.scene.name = 'rooms';
    await Promise.all([warmShaders(o.renderer, gltf.scene, o.scene, o.camera), warmShaders(o.renderer, o.scene, o.scene, o.camera)]); // 넣기 전에 이 방·이미 있는 물건의 셰이더를 뒤에서(빛 탐침·첫 화면 멈칫 없앰)
    o.scene.add(gltf.scene);
    groups.hall = hall ?? null; groups.kids = kids ?? null;
    // 빛 탐침(방이 다 보이는 채로 찍음): 아이방 · 복도 → 마루 반사·장난감·고양이
    o.lod?.full();
    const pk = captureProbe(o.renderer, o.scene, new THREE.Vector3(...RR.probes.kids as [number, number, number]));
    const ph = captureProbe(o.renderer, o.scene, new THREE.Vector3(...RR.probes.hall as [number, number, number]));
    for (const g of gloss) { g.u.value = pk.cube; g.u2.value = pk.cube; g.on.value = 1; }
    gg.u.value = pk.cube; gg.u2.value = pk.cube; gg.on.value = 1;
    probes = { kids: pk.env, hall: ph.env };
    leafS?.traverse((m) => { const mm = (m as THREE.Mesh).material as THREE.MeshStandardMaterial; if (mm?.isMeshStandardMaterial) { mm.envMap = ph.env; mm.needsUpdate = true; } });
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

  /** 지금 그리는 삼각형(보이는 메시 색인 수) */
  const visTris = (g: THREE.Object3D) => { let t = 0; g.traverse((m) => { const mm = m as THREE.Mesh; if (mm.isMesh && mm.visible && mm.name !== 'sky') { const gg = mm.geometry; t += (gg.index ? gg.index.count : gg.getAttribute('position').count) / 3; } }); return t; };
  let lastZone = '';
  const lastAct: Partial<Record<Room5, number>> = {};
  const api = {
    /** 복도·아이방 받기(한 번만). 이야기 판은 판 시작 RR.load 초 뒤, 빠른 판 아이방 단계는 판 전에 기다림 */
    load() { return (loading ??= load().catch((e) => { console.warn('[rooms] 못 받음', e); })); },
    /** 서재 받기(한 번만, 복도·아이방 먼저) */
    loadStudy() { return (sLoading ??= loadStudy().catch((e) => { console.warn('[rooms] 서재 못 받음', e); })); },
    /** 안방 받기(한 번만, 복도·아이방 먼저) */
    loadBed() { return (bLoading ??= loadBed().catch((e) => { console.warn('[rooms] 안방 못 받음', e); })); },
    get loaded() { return loaded; },
    get studyLoaded() { return sLoaded; },
    get bedLoaded() { return bLoaded; },
    get open() { return openK > 0.999; },
    get studyOpen() { return sK > 0.999; },
    get bedOpen() { return bK > 0.999; },
    /** 문 열기·닫기(now = 바로, 아니면 RR.open 초 동안 미닫이) */
    setOpen(on: boolean, now = false) {
      if (on && !loaded) return;
      openWant = on ? 1 : 0;
      if (now) { openK = openWant; setLeaf(); }
      syncShut();
    },
    /** 서재 문(여닫이, SR.swing 초) — 받기 전엔 안 열림 */
    setStudyOpen(on: boolean, now = false) {
      if (on && !sLoaded) return;
      sWant = on ? 1 : 0;
      if (now) sK = sWant;
      syncStudy();
    },
    /** 안방 문(여닫이, BR.swing 초) — 받기 전엔 안 열림 */
    setBedOpen(on: boolean, now = false) {
      if (on && !bLoaded) return;
      bWant = on ? 1 : 0;
      if (now) bK = bWant;
      syncBed();
    },
    /** 방 빛 탐침(아이방·복도·서재·안방, 받기 전이면 null — 거실 탐침을 씀) */
    envAt(x: number, z: number): Env | null {
      const zn = zoneAt(x, z);
      if (zn === 'bed') return bedEnv;
      if (!probes || zn === 'living') return null;
      return zn === 'kids' ? probes.kids : zn === 'study' && studyEnv ? studyEnv : probes.hall;
    },
    /** 장난감 그림 재질에 아이방 빛을 넣을 곳 */
    onEnv(f: (e: THREE.Texture | null) => void) { toyEnv.push(f); if (probes) f(probes.kids); },
    /** 서재 물건 그림 재질에 서재 빛을 넣을 곳 */
    onStudyEnv(f: (e: THREE.Texture | null) => void) { studyEnvCbs.push(f); if (studyEnv) f(studyEnv); },
    /** 안방 물건 그림 재질에 안방 빛을 넣을 곳 */
    onBedEnv(f: (e: THREE.Texture | null) => void) { bedEnvCbs.push(f); if (bedEnv) f(bedEnv); },
    zoneAt,
    /** 지금 그리는 방(시험·숫자) */
    seen: () => ({ ...seen }),
    state: () => ({ openK, openWant, loaded, studyK: sK, studyLoaded: sLoaded, bedK: bK, bedLoaded: bLoaded }),
    update(dt: number) {
      if (openK !== openWant) {
        openK = THREE.MathUtils.clamp(openK + Math.sign(openWant - openK) * dt / RR.open, 0, 1);
        setLeaf(); syncShut();
      }
      if (sK !== sWant) { sK = THREE.MathUtils.clamp(sK + Math.sign(sWant - sK) * dt / SR.swing, 0, 1); syncStudy(); }
      if (bK !== bWant) { bK = THREE.MathUtils.clamp(bK + Math.sign(bWant - bK) * dt / BR.swing, 0, 1); syncBed(); }
      if (!loaded) { if (o.toys) o.toys.mesh.visible = o.camera.position.z < -2.46; o.study?.show(false); o.bed?.show(false); return; } // 받기 전: 거실에선 문 너머 장난감 안 그림
      // 방마다 그리기: 카메라가 있는 방에서 시작해 화면 안에 든 열린 문을 따라 이웃 방으로(화면에 크게 든 문 먼저).
      //  복도는 늘 그림(작음) · 다른 방은 예산(RR.budget) 안이면 그리고 넘으면 그 문의 문틈 그림 판(복도에 있으면 가장 크게 든 방 하나는 늘 그림)
      const cam = o.camera;
      cam.updateMatrixWorld();
      fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const z = zoneAt(cam.position.x, cam.position.z) as Room5;
      if (imps && !imps.living.made && openK > 0.999) capture(imps.living); // 문이 다 열린 뒤 한 번 찍음
      if (imps?.livingB && !imps.livingB.made && bK > 0.999) capture(imps.livingB);
      type Link = { a: Room5; b: Room5; door: keyof typeof portal; open: boolean; imp?: Partial<Record<Room5, Imp | undefined>> };
      const links: Link[] = [
        { a: 'living', b: 'hall', door: 'living', open: openK > 0.02 && z !== 'bed', imp: { living: imps?.living } }, // 안방에서는 거실까지만(그리기 100)
        { a: 'hall', b: 'kids', door: 'kids', open: true, imp: { kids: imps?.kids } },
        { a: 'hall', b: 'study', door: 'study', open: sLoaded && sK > 0.02, imp: { study: imps?.study } },
        { a: 'living', b: 'bed', door: 'bed', open: bLoaded && bK > 0.02 && (z === 'living' || z === 'bed'), imp: { bed: imps?.bed, living: imps?.livingB } },
      ];
      const has = (r: Room5) => r === 'bed' ? bLoaded : r === 'study' ? sLoaded : true;
      // 방 값 = 원래 삼각형, 단 구운 덩어리는 화면 안 칸만(houseLod 칸 — 문 너머로 보이는 몫에 가깝게)
      const gOf = (r: Room5) => (r === 'living' ? o.room.group : groups[r]);
      // 지난 화면에 그린 방은 실제로 그린 삼각형도 기억(어림이 모자랄 때 — 같은 방 안에서만, 방을 옮기면 지움)
      if (z !== lastZone) { lastZone = z; for (const k in lastAct) delete lastAct[k as Room5]; }
      for (const r of ['living', 'hall', 'kids', 'study', 'bed'] as Room5[]) { const g = gOf(r); if (g && seen[r]) lastAct[r] = Math.max(lastAct[r] ?? 0, visTris(g)); }
      const cost = (r: Room5) => {
        const g = gOf(r);
        const all = g && o.lod ? o.lod.trisIn(g) : -1;
        const est = all < 0 || !g || !o.lod ? tris[r] : tris[r] - all + o.lod.trisIn(g, fr);
        return Math.max(est, lastAct[r] ?? 0);
      };
      const draw = new Set<Room5>(has(z) ? [z] : []), impOn = new Set<Imp>(), done = new Set<Link>();
      let sum = cost(z), first = true;
      for (;;) {
        const l = links.filter((x) => !done.has(x) && x.open && draw.has(x.a) !== draw.has(x.b) && has(draw.has(x.a) ? x.b : x.a) && fr.intersectsBox(portal[x.door]))
          .sort((p, q) => areaOf(portal[q.door]) - areaOf(portal[p.door]))[0];
        if (!l) break;
        done.add(l);
        const r = draw.has(l.a) ? l.b : l.a;
        const c = cost(r);
        if (r === 'hall' || sum + c <= RR.budget || (z === 'hall' && first)) { draw.add(r); sum += c; if (r !== 'hall') first = false; }
        else { const im = l.imp?.[r]; if (im) impOn.add(im); }
      }
      seen.living = draw.has('living'); seen.kids = draw.has('kids'); seen.study = draw.has('study'); seen.bed = draw.has('bed'); seen.hall = draw.has('hall');
      const shown = (im?: Imp) => !!im && impOn.has(im) && im.made;
      seen.impLiving = shown(imps?.living); seen.impKids = shown(imps?.kids); seen.impStudy = shown(imps?.study); seen.impBed = shown(imps?.bed); seen.impLivingB = shown(imps?.livingB);
      if (seen.living) cam.layers.enable(LIVING_LAYER); else cam.layers.disable(LIVING_LAYER);
      if (groups.hall) groups.hall.visible = seen.hall;
      if (groups.kids) groups.kids.visible = seen.kids;
      if (groups.study) groups.study.visible = seen.study;
      if (groups.bed) groups.bed.visible = seen.bed;
      if (leafS) leafS.visible = seen.hall || seen.study;
      if (leafB) leafB.visible = seen.living || seen.bed;
      if (o.toys) { o.toys.mesh.visible = seen.kids || seen.hall; o.toys.showKids(seen.kids); } // 장난감(블록·도미노·볼링 핀)은 아이방·복도를 그릴 때만(아이방 것은 아이방을 그릴 때만)
      o.study?.show(seen.study); // 서재 책·책상 물건은 서재를 그릴 때만
      o.bed?.show(seen.bed); // 안방 화분·병·쿠션은 안방을 그릴 때만
      if (imps) {
        imps.living.mesh.visible = seen.impLiving; imps.kids.mesh.visible = seen.impKids;
        if (imps.study) imps.study.mesh.visible = seen.impStudy;
        if (imps.bed) imps.bed.mesh.visible = seen.impBed;
        if (imps.livingB) imps.livingB.mesh.visible = seen.impLivingB;
      }
    },
    /** 시험 숫자: 지금 그리는 세상 삼각형(구운 방들) */
    worldTris() {
      let t = 0;
      const count = (g: THREE.Object3D) => g.traverse((m) => { const mm = m as THREE.Mesh; if (mm.isMesh && mm.visible && mm.name !== 'sky') { const gg = mm.geometry; t += (gg.index ? gg.index.count : gg.getAttribute('position').count) / 3; } });
      if (seen.living) count(o.room.group);
      if (seen.hall && groups.hall) count(groups.hall);
      if (seen.kids && groups.kids) count(groups.kids);
      if (seen.study && groups.study) count(groups.study);
      if (seen.bed && groups.bed) count(groups.bed);
      return Math.round(t) + 2 * [seen.impLiving, seen.impKids, seen.impStudy, seen.impBed, seen.impLivingB].filter(Boolean).length;
    },
  };
  return api;
}
export type Rooms = ReturnType<typeof createRooms>;
