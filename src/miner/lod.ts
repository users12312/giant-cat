// 캐릭터 거리별 단계(LOD): 가까이 = 진짜 캐릭터(뼈 있는 도형) / 중간·멀리 = 단순 모양(LodLook).
// 모양은 고르는 곳(avatar.ts)이 넘긴다: 기본 말랑이 blobLod.ts(가까이 약 960 · 중간 약 300 · 멀리 약 130) / ?miner=old 옛 광부 parts/lodOld.ts.
// 중간·멀리는 인스턴싱(그리기 1번에 모두), 바닥 동그라미 그림자도 모든 캐릭터를 1번에 그린다.
// 단순 모양은 진짜 캐릭터의 지금 동작(Miner.lodPose)을 따라 하고, 팀 색(옛 광부는 모자 색)은 사람마다 따로 준다(iHat).
import * as THREE from 'three';
import type { Miner } from './miner';

/** 중간·먼 거리 모양 한 벌. 재질은 인스턴스 속성 iA(leg,a0,a1,y)·iB(gx,gy,z0,z1)·iHat(팀 색)을 읽는다 */
export interface LodLook {
  mid: THREE.BufferGeometry; far: THREE.BufferGeometry; mat: THREE.Material;
  shadowGeo: THREE.BufferGeometry; shadowMat: THREE.Material;
  /** 바닥 그림자 크기(캐릭터 root 기준) [x, z] 를 s 에 넣음. y = lodPose.y(뛰어오른 높이) */
  shadow(y: number, s: number[]): void;
  /** 넘겨받은 팀 색(16진)을 이 모양이 쓸 색으로 바꿈(말랑이: 털빛). 없으면 그대로 */
  tint?(c: THREE.Color): void;
  /** 단계와 상관없이 한꺼번에 더 그릴 것(cat2: 든 꼬리). 장면에 한 번 만들고, 돌려준 함수를 매 update 끝에 부름 */
  extra?(scene: THREE.Scene): () => void;
}

const CAP = 128; // 한 방 정원(rules.room.capacity)보다 넉넉히
/** 단계 거리(카메라에서 미터, 들어갈 때·나올 때 선을 달리해 깜빡임 방지) · 가까운 진짜 광부 최대 수(나머지는 중간 단계) */
export interface LodDist { near: number; nearOut: number; far: number; farOut: number; nearMax: number; midMax?: number; hold?: number } // hold = 지금 단계를 지키는 덤(m): 가까운 순위를 셀 때 이미 가까이·중간인 사람은 이만큼 더 가깝게 쳐서 순위가 엇갈려도 깜빡이지 않음
const DEFAULT_DIST: LodDist = { near: 12, nearOut: 14, far: 45, farOut: 41, nearMax: 6 }; // 평소 마을·광산

const T_NEAR = 0, T_MID = 1, T_FAR = 2;

interface Entry { m: Miner; hat: THREE.Color; tier: number; d2: number; key: number }

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material) {
  geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('iHat', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const im = new THREE.InstancedMesh(geo, mat, CAP);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0; im.frustumCulled = false; // 흩어져 있어서 한 덩어리로 자르지 않는다
  return im;
}

/** on=false 면 전부 진짜 광부로 그림(성능 비교용 ?lod=0). dist = 단계 거리(꼬리 뺏기는 rules.tailTag.lod 로 더 좁게) */
export function createMinerLod(scene: THREE.Scene, look: LodLook, on = true, dist: LodDist = DEFAULT_DIST) {
  const mat = look.mat, sc = [0, 0];
  const { near: NEAR, nearOut: NEAR_OUT, far: FAR, farOut: FAR_OUT } = dist, MID_MAX = dist.midMax ?? Infinity, HOLD = dist.hold ?? 0; // 중간 단계도 가까운 순으로 이만큼만(나머지는 멀리)
  let NEAR_MAX = dist.nearMax; // 가까이 최대 수(setNearMax 로 판 중에 바꿈: 꼬리 뺏기는 삼각형 예산을 보고 늘이고 줄임)
  const color = (hex: number) => { const c = new THREE.Color(hex); look.tint?.(c); return c; };
  const mid = instanced(look.mid, mat), far = instanced(look.far, mat);
  mid.name = 'miner-lod-mid'; far.name = 'miner-lod-far';
  const shadow = new THREE.InstancedMesh(look.shadowGeo, look.shadowMat, CAP);
  shadow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shadow.count = 0; shadow.frustumCulled = false; shadow.renderOrder = -1;
  scene.add(mid, far, shadow);
  const extra = look.extra?.(scene);
  const list = new Map<Miner, Entry>();
  const _m = new THREE.Matrix4(), _s = new THREE.Matrix4(), _pv = new THREE.Matrix4();
  const frustum = new THREE.Frustum(), _sp = new THREE.Sphere(new THREE.Vector3(), 1.6); // 화면 밖 판별(몸 + 바닥 그림자를 넉넉히 감싸는 공)
  const cand: Entry[] = [];

  // 모자 색 칸은 값이 바뀐 칸만 GPU 로 올린다(바뀐 칸의 처음·끝)
  const hatLo = new Map<THREE.InstancedMesh, number>(), hatHi = new Map<THREE.InstancedMesh, number>();
  function put(im: THREE.InstancedMesh, i: number, e: Entry) {
    const p = e.m.lodPose, a = im.geometry.attributes;
    im.setMatrixAt(i, e.m.root.matrixWorld);
    (a.iA as THREE.BufferAttribute).setXYZW(i, p.leg, p.a0, p.a1, p.y);
    (a.iB as THREE.BufferAttribute).setXYZW(i, p.gx, p.gy, p.z0, p.z1);
    const h = a.iHat as THREE.BufferAttribute, arr = h.array as Float32Array, o = i * 3;
    const r = Math.fround(e.hat.r), g = Math.fround(e.hat.g), b = Math.fround(e.hat.b);
    if (arr[o] !== r || arr[o + 1] !== g || arr[o + 2] !== b) {
      h.setXYZ(i, r, g, b);
      hatLo.set(im, Math.min(hatLo.get(im) ?? i, i)); hatHi.set(im, Math.max(hatHi.get(im) ?? i, i));
    }
  }
  // 올릴 범위 표시. 범위는 렌더러가 올린 뒤 비운다. 오래 안 그려져 범위가 쌓이면 비우고 전체를 올린다(올라갈 때까지)
  const fullUp = new WeakSet<THREE.BufferAttribute>();
  function range(attr: THREE.BufferAttribute, start: number, count: number) {
    if (!fullUp.has(attr)) {
      if (attr.updateRanges.length < 32) attr.addUpdateRange(start, count);
      else { attr.clearUpdateRanges(); fullUp.add(attr); attr.onUpload(() => fullUp.delete(attr)); }
    }
    attr.needsUpdate = true;
  }
  /** 쓴 칸(0 ~ n)만 올리라고 표시 */
  function mark(attr: THREE.BufferAttribute, n: number) {
    if (n > 0) range(attr, 0, n * attr.itemSize);
  }
  let lastAny = true; // 지난번에 그린 단순 광부·그림자가 있었나
  function upload(im: THREE.InstancedMesh, n: number) {
    const a = im.geometry.attributes;
    mark(im.instanceMatrix, n);
    mark(a.iA as THREE.BufferAttribute, n);
    mark(a.iB as THREE.BufferAttribute, n);
    const lo = hatLo.get(im), hi = hatHi.get(im);
    if (lo !== undefined && hi !== undefined) {
      range(a.iHat as THREE.BufferAttribute, lo * 3, (hi - lo + 1) * 3);
      hatLo.delete(im); hatHi.delete(im);
    }
  }

  return {
    /** 광부를 단계 관리에 올린다(그림자·몸 그리기는 이제 여기서 정한다). 장면에 이미 add 된 상태여야 한다 */
    track(m: Miner, hat: number) { if (!on) return; m.ownShadow(false); list.set(m, { m, hat: color(hat), tier: T_NEAR, d2: 0, key: 0 }); },
    untrack(m: Miner) { if (list.delete(m)) { m.showFull(true); m.ownShadow(true); } },
    setHat(m: Miner, hat: number) { const e = list.get(m); if (e) e.hat.copy(color(hat)); },
    /** 매 프레임, 광부들 update 뒤에. 안 보이는 광부(root.visible = false)는 건너뛴다.
     *  view(카메라)를 주면 화면 밖 광부는 그리지 않는다(인스턴싱은 한 덩어리라 렌더러가 못 자름). 가까이·중간 자리 수도 화면 안 사람끼리만 나눔 */
    update(cam: THREE.Vector3, view?: THREE.Camera) {
      extra?.();
      cand.length = 0;
      if (view) frustum.setFromProjectionMatrix(_pv.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
      for (const e of list.values()) {
        if (!e.m.root.visible) continue;
        e.m.root.updateWorldMatrix(true, false); // 몸통 자리만(뼈·자식은 렌더러가 갱신)
        if (view) {
          const me = e.m.root.matrixWorld.elements;
          _sp.center.set(me[12], me[13] + 0.7, me[14]);
          if (!frustum.intersectsSphere(_sp)) { if (e.tier !== T_FAR) { e.tier = T_FAR; e.m.showFull(false); } continue; } // 화면 밖: 그리지 않음(다시 들어오면 거리로 단계를 정함)
        }
        cand.push(e);
      }
      if (cand.length === 0) { // 그릴 광부가 없으면 올릴 것도 없다
        if (lastAny) { mid.count = far.count = shadow.count = 0; lastAny = false; }
        return;
      }
      lastAny = true;
      for (const e of cand) { // 카메라까지 거리
        const me = e.m.root.matrixWorld.elements;
        const dx = me[12] - cam.x, dy = me[13] - cam.y, dz = me[14] - cam.z;
        e.d2 = dx * dx + dy * dy + dz * dz;
        e.key = HOLD ? Math.sqrt(e.d2) - (e.tier === T_NEAR ? HOLD : e.tier === T_MID ? HOLD * 0.5 : 0) : e.d2;
      }
      cand.sort((a, b) => a.key - b.key);
      let near = 0, mids = 0, nm = 0, nf = 0, ns = 0;
      for (const e of cand) {
        const d = Math.sqrt(e.d2);
        let t = e.tier;
        if (t === T_NEAR) t = d > NEAR_OUT ? (d > FAR ? T_FAR : T_MID) : T_NEAR;
        else if (t === T_MID) t = d < NEAR ? T_NEAR : d > FAR ? T_FAR : T_MID;
        else t = d < FAR_OUT ? (d < NEAR ? T_NEAR : T_MID) : T_FAR;
        if (t === T_NEAR && ++near > NEAR_MAX) t = T_MID;
        if (t === T_MID && ++mids > MID_MAX) t = T_FAR;
        if (t !== e.tier) { e.tier = t; e.m.showFull(t === T_NEAR); }
        if (t === T_MID && nm < CAP) put(mid, nm++, e);
        else if (t === T_FAR && nf < CAP) put(far, nf++, e);
        if (ns < CAP) {
          // 그림자(모든 단계 공통): 진짜 캐릭터 안의 그림자와 같은 자리·크기
          look.shadow(e.m.lodPose.y, sc);
          _s.makeScale(sc[0], 1, sc[1]).setPosition(0, 0.004, 0);
          shadow.setMatrixAt(ns++, _m.multiplyMatrices(e.m.root.matrixWorld, _s));
        }
      }
      mid.count = nm; far.count = nf; shadow.count = ns;
      upload(mid, nm); upload(far, nf);
      mark(shadow.instanceMatrix, ns);
    },
    /** 가까이 단계 최대 수를 바꿈(다음 update 부터) */
    setNearMax(n: number) { NEAR_MAX = Math.max(0, Math.round(n)); },
    get nearMax() { return NEAR_MAX; },
    /** 지금 단계별 인원(확인용) */
    counts: () => ({ mid: mid.count, far: far.count }),
  };
}
export type MinerLod = ReturnType<typeof createMinerLod>;
