// 광부 거리별 단계(LOD): 가까이 = 진짜 광부(뼈 있는 도형, 약 2500 삼각형) / 중간 = 단순 광부(약 500) / 멀리 = 아주 단순(약 150).
// 중간·멀리는 인스턴싱(그리기 1번에 모두), 바닥 동그라미 그림자도 모든 광부를 1번에 그린다.
// 단순 광부는 진짜 광부의 지금 동작(Miner.lodPose)을 따라 다리·팔·곡괭이를 흔들고, 모자 색은 사람마다 따로 준다.
import * as THREE from 'three';
import { Miner } from './miner';
import { getKit, MC, PICK_HEAD, bindPos, B } from './parts/kit';
import { buildMinerMid, buildMinerFar } from './parts/lodShape';

const CAP = 128; // 한 방 최대 50명이지만 넉넉히
const NEAR = 12, NEAR_OUT = 14, FAR = 45, FAR_OUT = 41; // 카메라에서 미터(들어갈 때·나올 때 선을 달리해 깜빡임 방지)
const NEAR_MAX = 6; // 가까운 진짜 광부는 많아야 이만큼(나머지는 중간 단계)
const T_NEAR = 0, T_MID = 1, T_FAR = 2;

interface Entry { m: Miner; hat: THREE.Color; tier: number; d2: number }

/** 단순 광부 재질: 진짜 광부 재질과 같은 색 규칙 + 다리·팔·곡괭이 흔들기(꼭짓점 부위 번호 aPart) */
function lodMaterial() {
  const k = getKit(), P = bindPos();
  const u = {
    uLeg0: { value: P[B.leg0] }, uLeg1: { value: P[B.leg1] }, uArm0: { value: P[B.arm0] }, uArm1: { value: P[B.arm1] }, uGrip: { value: P[B.grip] },
    uPick: { value: new THREE.Color(PICK_HEAD[0]) }, uHair: { value: new THREE.Color(MC.hair) }, uLamp: k.lamp, uAmb: k.amb,
  };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aKind; attribute float aPart; attribute vec4 iA; attribute vec4 iB; attribute vec3 iHat;
uniform vec3 uLeg0; uniform vec3 uLeg1; uniform vec3 uArm0; uniform vec3 uArm1; uniform vec3 uGrip;
varying float vKind; varying vec3 vHatC;
mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0., 0.,c,s, 0.,-s,c);}
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s, 0.,1.,0., s,0.,c);}
mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0., -s,c,0., 0.,0.,1.);}`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvKind = aKind; vHatC = iHat;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vec3 lp = position;
if (aPart > 0.5) {
  if (aPart < 2.5) { vec3 pv = aPart < 1.5 ? uLeg0 : uLeg1; mat3 R = rx(aPart < 1.5 ? iA.x : -iA.x); lp = R * (lp - pv) + pv; objectNormal = R * objectNormal; }
  else if (aPart < 3.5) { mat3 R = rx(iA.y) * rz(iB.z); lp = R * (lp - uArm0) + uArm0; objectNormal = R * objectNormal; }
  else {
    if (aPart > 4.5) { mat3 G = rx(iB.x) * ry(iB.y); lp = G * (lp - uGrip) + uGrip; objectNormal = G * objectNormal; }
    mat3 R = rx(iA.z) * rz(iB.w); lp = R * (lp - uArm1) + uArm1; objectNormal = R * objectNormal;
  }
}
lp.y += iA.w;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = lp;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPick;\nuniform vec3 uHair;\nuniform vec3 uLamp;\nuniform float uAmb;\nvarying float vKind;\nvarying vec3 vHatC;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vKind > 0.5 && vKind < 1.5) diffuseColor.rgb *= vHatC;\nelse if (vKind > 2.5 && vKind < 3.5) diffuseColor.rgb *= uHair;\nelse if (vKind > 4.5) diffuseColor.rgb *= uPick;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uAmb;\nif (vKind > 1.5 && vKind < 2.5) totalEmissiveRadiance += uLamp;');
  };
  m.customProgramCacheKey = () => 'miner-lod-v1';
  return m;
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material) {
  geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('iHat', new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const im = new THREE.InstancedMesh(geo, mat, CAP);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0; im.frustumCulled = false; // 흩어져 있어서 한 덩어리로 자르지 않는다
  return im;
}

/** on=false 면 전부 진짜 광부로 그림(성능 비교용 ?lod=0) */
export function createMinerLod(scene: THREE.Scene, on = true) {
  const k = getKit(), mat = lodMaterial();
  const mid = instanced(buildMinerMid(), mat), far = instanced(buildMinerFar(), mat);
  const shadow = new THREE.InstancedMesh(k.geo.shadow, k.mat.shadow, CAP);
  shadow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shadow.count = 0; shadow.frustumCulled = false; shadow.renderOrder = -1;
  scene.add(mid, far, shadow);
  const list = new Map<Miner, Entry>();
  const _m = new THREE.Matrix4(), _s = new THREE.Matrix4();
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
    track(m: Miner, hat: number) { if (!on) return; m.ownShadow(false); list.set(m, { m, hat: new THREE.Color(hat), tier: T_NEAR, d2: 0 }); },
    untrack(m: Miner) { if (list.delete(m)) { m.showFull(true); m.ownShadow(true); } },
    setHat(m: Miner, hat: number) { list.get(m)?.hat.set(hat); },
    /** 매 프레임, 광부들 update 뒤에. 안 보이는 광부(root.visible = false)는 건너뛴다 */
    update(cam: THREE.Vector3) {
      cand.length = 0;
      for (const e of list.values()) {
        if (!e.m.root.visible) continue;
        e.m.root.updateWorldMatrix(true, false); // 몸통 자리만(뼈·자식은 렌더러가 갱신)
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
      }
      cand.sort((a, b) => a.d2 - b.d2);
      let near = 0, nm = 0, nf = 0, ns = 0;
      for (const e of cand) {
        const d = Math.sqrt(e.d2);
        let t = e.tier;
        if (t === T_NEAR) t = d > NEAR_OUT ? (d > FAR ? T_FAR : T_MID) : T_NEAR;
        else if (t === T_MID) t = d < NEAR ? T_NEAR : d > FAR ? T_FAR : T_MID;
        else t = d < FAR_OUT ? (d < NEAR ? T_NEAR : T_MID) : T_FAR;
        if (t === T_NEAR && ++near > NEAR_MAX) t = T_MID;
        if (t !== e.tier) { e.tier = t; e.m.showFull(t === T_NEAR); }
        if (t === T_MID && nm < CAP) put(mid, nm++, e);
        else if (t === T_FAR && nf < CAP) put(far, nf++, e);
        if (ns < CAP) {
          // 그림자(모든 단계 공통): 진짜 광부 안의 그림자와 같은 자리·크기
          const y = e.m.lodPose.y;
          _s.makeScale(0.105 * (1 - y * 3), 1, 0.09 * (1 - y * 3)).setPosition(0, 0.004, 0);
          shadow.setMatrixAt(ns++, _m.multiplyMatrices(e.m.root.matrixWorld, _s));
        }
      }
      mid.count = nm; far.count = nf; shadow.count = ns;
      upload(mid, nm); upload(far, nf);
      mark(shadow.instanceMatrix, ns);
    },
    /** 지금 단계별 인원(확인용) */
    counts: () => ({ mid: mid.count, far: far.count }),
  };
}
export type MinerLod = ReturnType<typeof createMinerLod>;
