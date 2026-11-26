// 이김 엔딩 마지막(사장님 11-26 '마지막 끝나는 게 아쉽다'): 지붕 위에서 잠든 빅캣 → 어둠 → 거실 소파에서 아기 크기 고양이가 몸 말고 잠듦 →
//  아빠(집사)가 다가와 쭈그려 담요를 덮어 줌 · 바닥엔 깨진 화분 하나 → 화면 아래 '꿈이었을까?' → 결과 카드(endWin 이 부름).
// 가볍게: 이미 있는 거실 모델·빛 굽기(lab/house/houseRoom.loadRoom)·빛 탐침(houseLight)·아빠 몸(humanBody)·물건 모델(catItems — 화분 p_plant 를 catShatterCut 로 자름)을 다시 씀.
//  고양이는 시장 고양이를 그대로 옮겨 와 아기 크기로(새로 안 받음). 해(그림자) 없이 저녁 밝기 · 조작 없음 · 고정 카메라 세 컷. 숫자 shared/rules/marketEnding.ts dream.
// freeGpu = 장면의 GPU 자원(모양·재질·그림)만 놓음 — 물체·자료는 남기므로 다시 그리면 저절로 다시 올라감([한 판 더] 때 시장이 그대로 돌아옴).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RULES } from '../../shared/rules';
import { HOUSE_HUMAN } from '../../shared/rules/house';
import { loadRoom, type HouseMeta } from '../house/houseRoom';
import { captureProbe, applyEnv, contactShadow } from '../house/houseLight';
import { loadHumanBody } from '../house/humanBody';
import { loadItemModels } from '../house/catItems';
import { cutModel } from '../house/catShatterCut';
import type { Cat } from '../../src/cat/cat';
import type { createCatPoser } from './endPose';

const D = RULES.marketEnding.dream, SH = RULES.houseMission.shatter;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const D2R = Math.PI / 180;
const FILES = ['/models/house-meta.json', '/models/house-room.glb', '/models/house-props.glb', '/models/house-person.glb'];

let pre: Promise<void> | null = null;
/** 거실 꿈 파일을 미리 받아 둠(브라우저 캐시 — 거실에서 이어 왔으면 이미 있음) */
export function prefetchDream() {
  pre ??= (async () => {
    for (const f of FILES) { try { await (await fetch(f)).arrayBuffer(); } catch { /* 못 받으면 꿈 장면에서 다시 시도 */ } }
    try { const m = await (await fetch(FILES[0])).json(); await (await fetch(m.lm.file)).arrayBuffer(); } catch { /* 그대로 */ }
  })();
  return pre;
}

/** 장면의 GPU 자원만 놓음(keep 아래와 그려 만든 그림 = 렌더 타깃은 그대로) */
export function freeGpu(scene: THREE.Object3D, keep?: THREE.Object3D | null) {
  const tex = new Set<THREE.Texture>();
  const walk = (o: THREE.Object3D) => {
    if (o === keep) return;
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mt of mats) {
      for (const v of Object.values(mt)) if ((v as THREE.Texture)?.isTexture && !(v as { isRenderTargetTexture?: boolean }).isRenderTargetTexture) tex.add(v as THREE.Texture); // 빛 탐침(그려 만든 그림)은 다시 못 올리므로 둠
      mt.dispose();
    }
    for (const c of o.children) walk(c);
  };
  walk(scene);
  for (const t of tex) t.dispose();
}

/** 담요: 둥근 천(타원 판을 고리·살로 나눔) — 고양이 둘레가 봉긋, 가장자리는 소파 면에 닿음 */
function blanketGeo(w: number, d: number) {
  const R = 9, S = 32, pos: number[] = [], idx: number[] = [];
  pos.push(0, 0, 0);
  for (let i = 1; i <= R; i++) for (let j = 0; j < S; j++) { const a = j / S * Math.PI * 2, r = i / R; pos.push(Math.cos(a) * r * w / 2, 0, Math.sin(a) * r * d / 2); }
  for (let j = 0; j < S; j++) idx.push(0, 1 + ((j + 1) % S), 1 + j);
  for (let i = 1; i < R; i++) for (let j = 0; j < S; j++) {
    const a = 1 + (i - 1) * S + j, b = 1 + (i - 1) * S + (j + 1) % S, c = 1 + i * S + j, e = 1 + i * S + (j + 1) % S;
    idx.push(a, b, c, b, e, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return { g, flat: Float32Array.from(pos) };
}

export interface Dream { scene: THREE.Scene; update(dt: number): void; finish(): void; readonly done: boolean; dispose(): void; info(): object }

/** 꿈 장면 만들기(어둠 속에서 부름). cat = 시장 고양이(부르는 쪽이 아기 크기로 맞춰 둠) · 못 받으면 throw */
export async function createDream(o: { renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; cat: Cat; poser: ReturnType<typeof createCatPoser>;
  chime(): void; onDone(): void; cancelled(): boolean }): Promise<Dream> {
  const meta: HouseMeta = await (await fetch(FILES[0])).json();
  const [room, dad, props] = await Promise.all([loadRoom(meta), loadHumanBody(), loadItemModels().catch(() => null)]);
  if (o.cancelled()) { dad.dispose(); freeGpu(room.group); if (props) freeGpu(props.scene); throw new Error('cancelled'); } // 기다림이 끝났거나 [한 판 더]: 고양이를 옮기기 전에 그만둠
  const scene = new THREE.Scene();
  scene.add(room.group);
  // 저녁 빛: 창밖 하늘은 노을빛, 바깥 아파트는 어둡게(구운 방은 그대로 — 전체 밝기는 부르는 쪽이 낮춤)
  for (const ob of room.outside) {
    const mm = (ob as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
    if (!mm?.color) continue;
    if (ob.name === 'sky') mm.color.setRGB(1.25, 0.82, 0.7); else mm.color.multiplyScalar(0.5);
  }
  const pSofa = captureProbe(o.renderer, scene, new THREE.Vector3(0.3, 0.62, 1.3));
  const pMid = captureProbe(o.renderer, scene, new THREE.Vector3(-0.2, 0.6, 0.2), 256);
  room.setEnv(pMid.cube);
  for (const m of room.dyn) applyEnv(m, pSofa.env);
  o.renderer.toneMappingExposure = Math.pow(2, meta.exposure) * D.exposure; // 거실 밝기의 저녁 몫(되돌리기는 부르는 쪽)

  // 아기 고양이: 소파 위에서 몸 말고 잠(눈 감음)
  const cat = o.cat;
  scene.add(cat.root);
  const [cx, cy, cz, cyaw] = D.cat;
  cat.root.position.set(cx, cy, cz); cat.root.rotation.set(0, cyaw * D2R, 0);
  applyEnv(cat.root, pSofa.env, 0.85);
  const catBlob = contactShadow(0.2, 0.17, 0.5); catBlob.position.set(cx, cy + 0.003, cz);
  scene.add(catBlob);

  // 아빠: 주방 쪽에서 걸어 들어옴(담요를 두 손에)
  scene.add(dad.root);
  applyEnv(dad.root, pSofa.env, 1);
  const [fx, fz] = D.dad.from, [tx, tz] = D.dad.to;
  const walkYaw = Math.atan2(tx - fx, tz - fz), walkLen = Math.hypot(tx - fx, tz - fz), walkT = walkLen / D.dad.speed;
  dad.root.position.set(fx, 0, fz); dad.root.rotation.y = walkYaw;
  dad.settle('Walk_Loop');
  const dadBlob = contactShadow(0.46, 0.32, 0.4); scene.add(dadBlob);

  // 담요(부드러운 색 하나)
  const B = D.blanket, bl = blanketGeo(B.w, B.d);
  const blanket = new THREE.Mesh(bl.g, new THREE.MeshStandardMaterial({ color: B.color, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, envMap: pSofa.env, envMapIntensity: 1 }));
  blanket.frustumCulled = false;
  scene.add(blanket);
  const bpos = bl.g.getAttribute('position') as THREE.BufferAttribute;
  const drapeAt = (x: number, z: number, out: THREE.Vector3) => { // 담요 꼭짓점(판 좌표) → 덮인 자리(세계)
    const r = Math.hypot(x / 0.075, z / 0.068), a = Math.atan2(z, x);
    const hump = 0.072 * (1 - sm((r - 0.35) / 1.0)), edge = 0.004 * Math.sin(a * 5) * sm((r - 1.2) / 1.5);
    return out.set(cx + x, cy + 0.006 + Math.max(0, hump) + edge, cz + z);
  };
  const hand = new THREE.Vector3(), tv = new THREE.Vector3(), tw = new THREE.Vector3();
  /** u = 0(접어 손에) → 1(덮음) */
  function shapeBlanket(u: number) {
    dad.held.getWorldPosition(hand);
    const e = sm(u), fold = 0.42 + 0.58 * e;
    for (let i = 0; i < bpos.count; i++) {
      const x = bl.flat[i * 3], z = bl.flat[i * 3 + 2];
      tv.set(hand.x + x * fold, hand.y - 0.02 - (x * x + z * z) * 1.2 * e, hand.z + z * fold); // 손에서 펴지며 늘어짐
      drapeAt(x, z, tw);
      tv.lerp(tw, e * e);
      bpos.setXYZ(i, tv.x, tv.y, tv.z);
    }
    bpos.needsUpdate = true;
    bl.g.computeVertexNormals();
  }

  // 깨진 화분(러그 위): 물건 모델 p_plant 를 잘라 조각을 바닥에 흩음 + 흙 자국
  const [px, py, pz] = D.pot;
  const potNode = props?.scene.getObjectByName('p_plant');
  if (potNode) {
    const cut = cutModel(potNode, SH.pieces + 1, SH.rim);
    const parts: THREE.BufferGeometry[] = [];
    const rnd = (s: number) => { const v = Math.sin(s * 91.7) * 43758.5453; return v - Math.floor(v); };
    cut.pieces.forEach((g0, i) => {
      const g = g0.clone(); g.computeBoundingBox();
      const c = g.boundingBox!.getCenter(new THREE.Vector3());
      g.translate(-c.x, -c.y, -c.z);
      g.rotateX((rnd(i) - 0.5) * 2.6); g.rotateZ((rnd(i + 7) - 0.5) * 2.6); g.rotateY(rnd(i + 3) * 6.28);
      g.computeBoundingBox();
      const a = i / cut.pieces.length * Math.PI * 2 + rnd(i + 11), r = 0.04 + rnd(i + 5) * 0.12;
      g.translate(px + c.x * 1.5 + Math.cos(a) * r, py - g.boundingBox!.min.y, pz + c.z * 1.5 + Math.sin(a) * r);
      parts.push(g);
    });
    const merged = parts.length ? mergeGeometries(parts) : null;
    if (merged) {
      const pot = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: cut.rough, metalness: 0, side: THREE.DoubleSide, envMap: pMid.env }));
      scene.add(pot);
    }
    for (const g of parts) g.dispose();
    for (const g of cut.pieces) g.dispose();
  }
  if (potNode) { // 쏟아진 흙 자국
    const soil = contactShadow(0.34, 0.26, 0.75);
    (soil.material as THREE.MeshBasicMaterial).color.set(0x4a3020);
    soil.position.set(px + 0.02, py + 0.002, pz - 0.01); soil.rotation.z = 0.5;
    scene.add(soil);
  }

  // 화면 글 '꿈이었을까?'(화면 아래 작게)
  const cap = document.createElement('div');
  cap.style.cssText = 'position:fixed;left:0;right:0;bottom:calc(14% + env(safe-area-inset-bottom));text-align:center;z-index:37;pointer-events:none;opacity:0;transition:opacity 1.2s;' +
    'font:700 18px system-ui,"Malgun Gothic",sans-serif;color:#fff3e0;text-shadow:0 2px 10px rgba(0,0,0,.6);letter-spacing:.06em';
  cap.textContent = '꿈이었을까?';
  document.body.appendChild(cap);

  // 컷 세 개(고정 카메라): 넓게(아빠가 걸어옴) → 옆(덮어 줌) → 낮게(앞 깨진 화분 · 뒤 잠든 고양이)
  const CUTS: { pos: number[]; look: number[] }[] = [
    { pos: [-1.2, 1.15, -0.2], look: [0.3, 0.45, 1.6] },
    { pos: [1.05, 0.95, 0.72], look: [0.15, 0.5, 1.62] },
    { pos: [-0.95, 0.36, 0.5], look: [0.0, 0.3, 1.5] },
  ];
  const ends = D.shots.reduce<number[]>((a, s) => { a.push((a[a.length - 1] ?? 0) + s); return a; }, []);
  const total = ends[ends.length - 1];
  const cam = o.camera;
  const fov0 = cam.fov, near0 = cam.near, far0 = cam.far;
  cam.fov = cam.aspect < 1 ? 60 : 46; cam.near = 0.03; cam.far = 80; cam.updateProjectionMatrix();
  let T = 0, shot = -1, done = false, capOn = false, sighed = false;
  const lookCat = new THREE.Vector3(cx, cy + 0.06, cz);
  const PICK = { crouch: walkT + 0.5, cover: walkT + 1.0, covered: walkT + 2.6, stand: walkT + 3.0, sigh: walkT + 3.5 };
  const wantSit = new THREE.Vector3(), side = new THREE.Vector3(), fwd = new THREE.Vector3();

  function dadStep(dt: number) {
    const r = dad.root;
    if (T < walkT) { // 걸어옴(걷기 동작 빠르기 = 실제 빠르기 / 1배속 빠르기)
      const u = T / walkT;
      r.position.set(fx + (tx - fx) * u, 0, fz + (tz - fz) * u);
      dad.play('Walk_Loop', { fade: 0.2, rate: D.dad.speed / HOUSE_HUMAN.clip.walkSpeed });
    } else if (T < PICK.crouch) {
      r.rotation.y += (0 - Math.atan2(Math.sin(r.rotation.y), Math.cos(r.rotation.y))) * (1 - Math.exp(-dt * 6)); // 소파 쪽(+z)으로 돎
      dad.play('Idle_Loop', { fade: 0.35 });
    } else if (T < PICK.stand) { dad.play('Crouch_Idle_Loop', { fade: 0.5 }); dad.lean(D.dad.lean * 0.5); }
    else { dad.play('Idle_Loop', { fade: 0.6 }); dad.lean(0); }
    // 두 손: 걸을 땐 가슴 앞(담요) → 쭈그려 고양이 위로 → 놓음
    const y = r.rotation.y;
    fwd.set(Math.sin(y), 0, Math.cos(y)); side.set(Math.cos(y), 0, -Math.sin(y));
    if (T < PICK.covered) {
      const over = sm((T - PICK.cover + 0.4) / 0.8);
      wantSit.copy(r.position).addScaledVector(fwd, 0.3).setY(1.02).lerp(tv.set(cx, cy + 0.16, cz - 0.04), over);
      for (const [sd, k] of [['L', 1], ['R', -1]] as const) {
        dad.reach(sd, tw.copy(wantSit).addScaledVector(side, 0.11 * k), tv.copy(r.position).addScaledVector(side, 0.6 * k).setY(0.6), 0.9);
      }
    } else { dad.reach('L', null); dad.reach('R', null); }
    dad.lookAt(T > walkT * 0.6 ? lookCat : null, 0.9);
    if (T > PICK.sigh && !sighed) { sighed = true; dad.sigh(); }
    dad.update(dt);
    dad.bones.pelvis.getWorldPosition(tv);
    dadBlob.position.set(tv.x, 0.004, tv.z); dadBlob.rotation.z = -r.rotation.y;
  }

  function frame(dt: number) {
    T += dt;
    const k = ends.findIndex((e) => T < e), sh = k < 0 ? CUTS.length - 1 : k;
    if (sh !== shot) { shot = sh; const c = CUTS[sh]; cam.position.set(c.pos[0], c.pos[1], c.pos[2]); cam.lookAt(c.look[0], c.look[1], c.look[2]); }
    else { // 컷 안에서 아주 천천히 다가감
      const c = CUTS[sh]; tv.set(c.look[0], c.look[1], c.look[2]);
      cam.position.lerp(tv, dt * 0.012); cam.lookAt(tv);
    }
    dadStep(dt);
    shapeBlanket(Math.min(1, Math.max(0, (T - PICK.cover) / (PICK.covered - PICK.cover))));
    o.poser.apply([['sleep', T, 1]], dt);
    o.cat.setShape('eyes_closed', 1);
    if (!capOn && T > ends[ends.length - 2] + D.caption) { capOn = true; cap.style.opacity = '1'; o.chime(); }
    if (!done && T >= total) { done = true; if (cam.aspect < 1) cap.style.opacity = '0'; o.onDone(); } // 세로 화면은 결과 카드가 아래를 덮으니 글을 거둠
  }

  return {
    scene,
    update: frame,
    get done() { return done; },
    /** 건너뛰기: 마지막 모습으로(담요 덮음·아빠 섬·마지막 컷·글) */
    finish() {
      if (done) return;
      T = total - 0.05;
      dad.root.position.set(tx, 0, tz); dad.root.rotation.y = 0; dad.settle('Idle_Loop'); sighed = true;
      frame(0.05);
    },
    dispose() {
      cap.remove();
      if (cat.root.parent === scene) scene.remove(cat.root);
      dad.dispose();
      freeGpu(scene);
      for (const t of [pSofa.env, pSofa.cube, pMid.env, pMid.cube]) t.dispose();
      scene.clear();
      cam.fov = fov0; cam.near = near0; cam.far = far0; cam.updateProjectionMatrix();
    },
    info: () => ({ T: +T.toFixed(2), shot, done, total, pot: !!potNode }),
  };
}
