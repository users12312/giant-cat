// 이김 엔딩 마지막(사장님 11-26 '마지막 끝나는 게 아쉽다'): 지붕 위에서 잠든 빅캣 → 어둠 → 거실 소파에서 아기 크기 고양이가 몸 말고 잠듦 →
//  아빠(집사)가 옆에서 들어와 쭈그려 담요를 덮어 줌 · 바닥엔 깨진 화분 하나 → 화면 아래 '꿈이었을까?' → 결과 카드(endWin 이 부름).
// 가볍게: 이미 있는 거실 모델·빛 굽기(lab/house/houseRoom.loadRoom)·빛 탐침(houseLight)·아빠 몸(humanBody)·물건 모델(catItems — 화분 p_plant 를 catShatterCut 로 자름)을 다시 씀.
//  고양이는 시장 고양이를 그대로 옮겨 와 아기 크기로(새로 안 받음). 해(그림자) 없이 저녁 밝기 · 조작 없음 · 고정 카메라 세 컷. 숫자 shared/rules/marketEnding.ts dream.
// 3차(11-27): 컷 1 = 고양이 옆 조금 위(4차: 아빠는 고양이 너머라 못 가림) · 컷 2 = 머리 쪽 3/4 가까이 내려다봄(고양이 몸 = 화면 가로 몫) · 컷 3 = 서서 내려다본 넓은 컷(고양이 가로 15% 넘게 · 앞쪽 화분, 아빠는 나감).
//  카메라 = endDreamCam(가로·세로 화면 숫자 따로) · 담요 = 고양이보다 큰 하늘색 둥근 천, 머리·귀는 밖(endBlanket) · 덮는 손은 담요 아빠 쪽 가장자리로(얼굴 위로 안 감)
//  잠든 숨 = 몸·담요가 살짝 부풀었다 줆 · 결과 카드가 뜨면 글은 카드와 안 겹치는 자리로 · 시험 손잡이 window.__dream(info·cut·play).
// freeGpu = 장면의 GPU 자원(모양·재질·그림)만 놓음 — 물체·자료는 남기므로 다시 그리면 저절로 다시 올라감([한 판 더] 때 시장이 그대로 돌아옴).
//  시장은 재질(셰이더)을 남기고 그림·모양만 놓음 → 꿈이 끝나 결과 카드가 뜬 동안 그림을 한 장씩 다시 올림(endWin) — [한 판 더] 첫 화면 멈춤 줄임.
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
import { makeBlanket } from './endBlanket';
import { createDreamCam } from './endDreamCam';

const D = RULES.marketEnding.dream, SH = RULES.houseMission.shatter;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const D2R = Math.PI / 180;
const FILES = ['/models/house-meta.json', '/models/house-room.glb', '/models/house-props.glb', '/models/house-person.glb'];
/** 결과 카드가 오른쪽에 뜨는 화면(marketHud .mk-card 와 같은 조건) */
const SIDE_CARD = '(min-width:900px) and (orientation:landscape)';

let pre: Promise<void> | null = null;
/** 거실 꿈 파일을 미리 받아 둠(브라우저 캐시 — 거실에서 이어 왔으면 이미 있음) */
export function prefetchDream() {
  pre ??= (async () => {
    for (const f of FILES) { try { await (await fetch(f)).arrayBuffer(); } catch { /* 못 받으면 꿈 장면에서 다시 시도 */ } }
    try { const m = await (await fetch(FILES[0])).json(); await (await fetch(m.lm.file)).arrayBuffer(); } catch { /* 그대로 */ }
  })();
  return pre;
}

/** 장면의 GPU 자원만 놓음(keep 아래와 그려 만든 그림 = 렌더 타깃은 그대로). 놓은 그림 목록을 돌려줌(나중에 나눠 다시 올리기용).
 *  keepMats = 재질(셰이더)은 둠: 다시 쓸 장면(시장)은 [한 판 더] 때 셰이더를 다시 짜느라 멈추지 않게 — 셰이더는 작고, 큰 것(그림·모양)만 놓음 */
export function freeGpu(scene: THREE.Object3D, keep?: THREE.Object3D | null, keepMats = false) {
  const tex = new Set<THREE.Texture>();
  const walk = (o: THREE.Object3D) => {
    if (o === keep) return;
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mt of mats) {
      for (const v of Object.values(mt)) if ((v as THREE.Texture)?.isTexture && !(v as { isRenderTargetTexture?: boolean }).isRenderTargetTexture) tex.add(v as THREE.Texture); // 빛 탐침(그려 만든 그림)은 다시 못 올리므로 둠
      if (!keepMats) mt.dispose();
    }
    for (const c of o.children) walk(c);
  };
  walk(scene);
  for (const t of tex) t.dispose();
  return [...tex];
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
  for (const ob of room.outside) ob.visible = false; // 창(서쪽 벽)은 세 컷 모두 화면 밖 → 바깥 아파트·하늘은 안 그림(빛 탐침엔 이미 찍힘)
  o.renderer.toneMappingExposure = Math.pow(2, meta.exposure) * D.exposure; // 거실 밝기의 저녁 몫(되돌리기는 부르는 쪽)

  // 아기 고양이: 소파 위에서 몸 말고 잠(눈 감음) — 잠든 자세를 먼저 잡아 담요 모양을 잼
  const cat = o.cat;
  scene.add(cat.root);
  const [cx, cy, cz, cyaw] = D.cat;
  cat.root.position.set(cx, cy, cz); cat.root.rotation.set(0, cyaw * D2R, 0);
  applyEnv(cat.root, pSofa.env, 0.85);
  o.poser.apply([['sleep', 0, 1]], 0);
  o.cat.setShape('eyes_closed', 1);
  const B = D.blanket, bl = makeBlanket(cat.root, D.seat, B), body = bl.shape;
  const catBlob = contactShadow(body.r * 2.25, body.r * 2.05, 0.45); catBlob.position.set(body.bc.x, D.seat + 0.003, body.bc.z);
  scene.add(catBlob);

  // 아빠: 컷 1 화면 오른쪽 밖에서 걸어 들어옴(담요를 두 손에)
  scene.add(dad.root);
  applyEnv(dad.root, pSofa.env, 1);
  const A = D.dad, [fx, fz] = A.from, [tx, tz] = A.to, [ex, ez] = A.exit;
  const walkYaw = Math.atan2(tx - fx, tz - fz), walkT = Math.hypot(tx - fx, tz - fz) / A.speed;
  const exitYaw = Math.atan2(ex - tx, ez - tz), exitT = Math.hypot(ex - tx, ez - tz) / A.speed;
  dad.root.position.set(fx, 0, fz); dad.root.rotation.y = walkYaw;
  dad.settle('Walk_Loop');
  const dadBlob = contactShadow(0.46, 0.32, 0.4); scene.add(dadBlob);

  // 담요(색은 꼭짓점 색 = 본색 + 가장자리 진한 줄)
  const blanket = new THREE.Mesh(bl.geo, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, envMap: pSofa.env, envMapIntensity: 1 }));
  blanket.frustumCulled = false;
  scene.add(blanket);
  const bpos = bl.geo.getAttribute('position') as THREE.BufferAttribute;
  const hand = new THREE.Vector3(), tv = new THREE.Vector3(), tw = new THREE.Vector3();
  let bDone = false;
  /** u = 0(접어 손에) → 1(덮음) */
  function shapeBlanket(u: number) {
    if (u >= 1 && bDone) return; // 다 덮은 뒤엔 그대로
    bDone = u >= 1;
    dad.held.getWorldPosition(hand);
    const e = sm(u), fold = 0.42 + 0.58 * e, k = e * e;
    for (let i = 0; i < bpos.count; i++) {
      const x = bl.flat[i * 3], z = bl.flat[i * 3 + 2];
      tv.set(hand.x + x * fold, hand.y - 0.02 - (x * x + z * z) * 1.2 * e, hand.z + z * fold); // 손에서 펴지며 늘어짐
      tw.set(bl.target[i * 3], bl.target[i * 3 + 1], bl.target[i * 3 + 2]);
      tv.lerp(tw, k);
      bpos.setXYZ(i, tv.x, tv.y, tv.z);
    }
    bpos.needsUpdate = true;
    bl.geo.computeVertexNormals();
  }

  // 깨진 화분(러그 위, 소파 앞 왼쪽): 물건 모델 p_plant 를 잘라 조각을 바닥에 흩음 + 흙 자국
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
    if (merged) scene.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: cut.rough, metalness: 0, side: THREE.DoubleSide, envMap: pMid.env })));
    for (const g of parts) g.dispose();
    for (const g of cut.pieces) g.dispose();
    const soil = contactShadow(0.34, 0.26, 0.75); // 쏟아진 흙 자국
    (soil.material as THREE.MeshBasicMaterial).color.set(0x4a3020);
    soil.position.set(px + 0.02, py + 0.002, pz - 0.01); soil.rotation.z = 0.5;
    scene.add(soil);
  }

  // 화면 글 '꿈이었을까?'(화면 아래 작게 → 결과 카드가 뜨면 카드와 안 겹치는 자리로)
  const cap = document.createElement('div');
  cap.style.cssText = 'position:fixed;left:0;right:0;bottom:calc(14% + env(safe-area-inset-bottom));text-align:center;z-index:37;pointer-events:none;opacity:0;transition:opacity 1.2s;' +
    'font:700 18px system-ui,"Malgun Gothic",sans-serif;color:#fff3e0;text-shadow:0 2px 10px rgba(0,0,0,.6);letter-spacing:.06em';
  cap.textContent = '꿈이었을까?';
  document.body.appendChild(cap);
  let capTimer = 0;
  function dockCaption() {
    const side = matchMedia(SIDE_CARD).matches;
    cap.style.transition = 'opacity .35s'; cap.style.opacity = '0';
    capTimer = window.setTimeout(() => {
      if (side) cap.style.right = '420px'; // 카드(오른쪽 28 px + 폭 360 px 이하) 왼쪽 남은 곳 가운데
      else { cap.style.bottom = 'auto'; cap.style.top = 'calc(10% + env(safe-area-inset-top))'; } // 카드가 아래 → 글은 위로
      cap.style.transition = 'opacity .6s'; cap.style.opacity = '1';
    }, 380);
  }

  // 컷 세 개(고정 카메라, 숫자 dream.cams — 가로·세로 화면 따로)
  const cam = o.camera;
  const fov0 = cam.fov, near0 = cam.near, far0 = cam.far;
  const dcam = createDreamCam(cam, body, new THREE.Vector3(cx, cy, cz), A.to, D.seat);
  const ends = D.shots.reduce<number[]>((a, s) => { a.push((a[a.length - 1] ?? 0) + s); return a; }, []);
  const total = ends[ends.length - 1];

  // 잠든 숨: 몸(뿌리 크기)·담요가 같이 살짝 부풂(소파 면 기준) · 모양 키 breath 도 같은 박자로
  const BR = D.breath, s0 = cat.root.scale.clone(), pivot = cat.root.position.clone();
  function breathe(cover: number) {
    const b = 0.5 - 0.5 * Math.cos(T / BR.period * Math.PI * 2), sy = 1 + BR.amp * b, sx = 1 + BR.amp * 0.6 * b;
    cat.root.scale.set(s0.x * sx, s0.y * sy, s0.z * sx);
    o.cat.setShape('breath', b * BR.morph); // cat.update(poser 안) 뒤에 덮어씀
    const kb = sm(cover), bx = 1 + (sx - 1) * kb, by = 1 + (sy - 1) * kb; // 덮는 동안엔 담요는 손을 따라감
    blanket.scale.set(bx, by, bx);
    blanket.position.set(pivot.x * (1 - bx), pivot.y * (1 - by), pivot.z * (1 - bx)); // 담요 꼭짓점은 세계 좌표 → 고양이 발밑 기준으로 키움
  }

  let T = 0, shot = 0, done = false, capOn = false, sighed = false, gone = false, hold = false;
  const lookCat = new THREE.Vector3(body.c.x, D.seat + 0.06, body.c.z);
  // 덮는 손: 담요 아빠 쪽 가장자리 위(고양이 얼굴·몸 위로 안 감) → 다 덮으면 놓고 빠짐
  const toDad = new THREE.Vector3(tx - body.bc.x, 0, tz - body.bc.z);
  if (toDad.lengthSq() < 1e-6) toDad.set(0, 0, -1);
  const handAt = body.bc.clone().addScaledVector(toDad.normalize(), body.r * 0.5).setY(body.c.y + 0.05);
  const P = { crouch: walkT + A.crouch, cover: walkT + A.cover, covered: walkT + A.covered, stand: walkT + A.stand, sigh: walkT + A.sigh, leave: walkT + A.leave };
  const faceYaw = A.face * D2R;
  const wantSit = new THREE.Vector3(), side = new THREE.Vector3(), fwd = new THREE.Vector3();

  function dadStep(dt: number) {
    if (gone) return;
    const r = dad.root, turn = (to: number, k: number) => { r.rotation.y += wrap(to - r.rotation.y) * (1 - Math.exp(-dt * k)); };
    if (T < walkT) { // 걸어옴(걷기 동작 빠르기 = 실제 빠르기 / 1배속 빠르기)
      const u = T / walkT;
      r.position.set(fx + (tx - fx) * u, 0, fz + (tz - fz) * u);
      dad.play('Walk_Loop', { fade: 0.2, rate: A.speed / HOUSE_HUMAN.clip.walkSpeed });
    } else if (T < P.leave) {
      turn(faceYaw, 6); // 고양이 쪽으로 돎
      if (T < P.crouch) dad.play('Idle_Loop', { fade: 0.35 });
      else if (T < P.stand) { dad.play('Crouch_Idle_Loop', { fade: 0.5 }); dad.lean(A.lean * 0.5); }
      else { dad.play('Idle_Loop', { fade: 0.6 }); dad.lean(0); }
    } else { // 오른쪽(주방 쪽)으로 걸어 나감 → 화면 밖에서 안 그림
      const u = Math.min(1, (T - P.leave) / exitT);
      turn(exitYaw, 5);
      r.position.set(tx + (ex - tx) * u, 0, tz + (ez - tz) * u);
      dad.play('Walk_Loop', { fade: 0.35, rate: A.speed / HOUSE_HUMAN.clip.walkSpeed });
      if (u >= 1) { gone = true; r.visible = false; dadBlob.visible = false; return; }
    }
    // 두 손: 걸을 땐 가슴 앞(담요) → 쭈그려 고양이 위로 → 놓음
    const y = r.rotation.y;
    fwd.set(Math.sin(y), 0, Math.cos(y)); side.set(Math.cos(y), 0, -Math.sin(y));
    if (T < P.covered) {
      const over = sm((T - P.cover + 0.4) / 0.8);
      wantSit.copy(r.position).addScaledVector(fwd, 0.3).setY(1.02).lerp(handAt, over);
      for (const [sd, k] of [['L', 1], ['R', -1]] as const) {
        dad.reach(sd, tw.copy(wantSit).addScaledVector(side, 0.11 * k), tv.copy(r.position).addScaledVector(side, 0.6 * k).setY(0.6), 0.9);
      }
    } else { dad.reach('L', null); dad.reach('R', null); }
    dad.lookAt(T > walkT * 0.6 && T < P.leave ? lookCat : null, 0.9);
    if (T > P.sigh && !sighed) { sighed = true; dad.sigh(); }
    dad.update(dt);
    dad.bones.pelvis.getWorldPosition(tv);
    dadBlob.position.set(tv.x, 0.004, tv.z); dadBlob.rotation.z = -r.rotation.y;
  }

  function frame(dt: number) {
    if (!hold) T += dt; // hold = 시험 손잡이로 한 컷에 멈춤
    const k = ends.findIndex((e) => T < e), sh = k < 0 ? ends.length - 1 : k;
    shot = sh;
    dcam.aim(sh, (T - (sh ? ends[sh - 1] : 0)) / D.shots[sh]);
    dadStep(dt);
    const cover = Math.min(1, Math.max(0, (T - P.cover) / (P.covered - P.cover)));
    shapeBlanket(cover);
    o.poser.apply([['sleep', T, 1]], dt);
    o.cat.setShape('eyes_closed', 1);
    breathe(cover);
    if (!capOn && T > ends[ends.length - 2] + D.caption) { capOn = true; cap.style.opacity = '1'; o.chime(); }
    if (!done && T >= total) { done = true; dockCaption(); o.onDone(); } // 결과 카드는 컷 3 이 끝난 뒤에만
  }
  dcam.aim(0, 0);

  const dadParts = () => (dad.root.visible ? [dad.bones.head, dad.bones.handL, dad.bones.handR].map((b) => b.getWorldPosition(new THREE.Vector3())) : []);
  const info = () => ({ T: +T.toFixed(2), shot, done, total, pot: !!potNode, dadGone: gone, fov: +cam.fov.toFixed(1), hold,
    // 화면 맞춤: catX = 고양이 가운데(-1 왼쪽 ~ 1 오른쪽) · catW = 고양이가 화면 가로에서 차지하는 몫 · inView = 아빠 머리·두 손 중 화면 안에 든 수
    frame: dcam.framing(dadParts()),
    blanket: { r: +body.r.toFixed(3), top: +body.c.y.toFixed(3), head: !!body.head } });
  // 시험 손잡이: window.__dream.info() · cut(1~3, 컷 안 몫 0~1) = 그 컷 그 순간에 멈춤 · play() = 다시 흐름
  const handle = {
    info,
    cut(n: number, at = 0.6) {
      const i = Math.min(ends.length, Math.max(1, Math.round(n))) - 1;
      T = (i ? ends[i - 1] : 0) + D.shots[i] * Math.min(0.99, Math.max(0, at));
      if (T < P.leave + exitT) { gone = false; dad.root.visible = true; dadBlob.visible = true; } // 뒤로 돌린 때 아빠 다시 보임
      hold = true; frame(0);
      return info();
    },
    play() { hold = false; },
  };
  (window as unknown as Record<string, unknown>).__dream = handle;

  return {
    scene,
    update: frame,
    get done() { return done; },
    /** 건너뛰기: 마지막 모습으로(담요 덮음·아빠 나감·마지막 컷·글) */
    finish() {
      if (done) return;
      hold = false; T = total - 0.05;
      gone = true; dad.root.visible = false; dadBlob.visible = false; sighed = true;
      dad.root.position.set(ex, 0, ez); dad.settle('Idle_Loop');
      frame(0.05);
    },
    dispose() {
      clearTimeout(capTimer);
      cap.remove();
      const w = window as unknown as Record<string, unknown>;
      if (w.__dream === handle) delete w.__dream;
      cat.root.scale.copy(s0); // 숨 크기 되돌림
      if (cat.root.parent === scene) scene.remove(cat.root);
      dad.dispose();
      freeGpu(scene);
      for (const t of [pSofa.env, pSofa.cube, pMid.env, pMid.cube]) t.dispose();
      scene.clear();
      cam.fov = fov0; cam.near = near0; cam.far = far0; cam.updateProjectionMatrix();
    },
    info,
  };
}
