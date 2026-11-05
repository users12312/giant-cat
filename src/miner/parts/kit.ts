// 광부 공용 부품: 모든 광부가 도형(옷마다 한 벌)·재질(모자 색 × 머리색마다 1개)을 함께 쓴다.
// 온몸(머리·모자·랜턴·몸·팔다리·곡괭이)을 뼈가 있는 도형 하나로 합쳐서 광부 한 명 = 그리기 1번(+ 바닥 그림자 1번).
// 옷은 두 벌: 광부 옷(geo.miner) / 집사 옷(geo.butler). 뼈대가 같아서 도형만 바꿔 끼우면 같은 동작으로 움직인다.
// 색은 꼭짓점 색. 모자·머리카락·나비넥타이 자리는 재질의 색을 곱하고, 랜턴(등불) 유리는 스스로 빛난다(밤에 더 밝게).
import * as THREE from 'three';
import { merge, seg } from './shape';
import { buildHead, buildEyes, LAMP_LENS } from './head';
import { buildTorso, buildLeg, buildArm, buildPick } from './body';
import { buildButlerTorso, buildTails, buildButlerArm, buildButlerLeg, buildButlerHead, LANTERN } from './butler';
import { MC, HAIR, TIE, PICK_HEAD } from './colors';
export { MC, HAIR, TIE, PICK_HEAD };

/** 곡괭이 머리 등급 번호를 0~(PICK_HEAD 길이-1)로 맞춘다 */
export function pickTier(i: number) {
  return Math.min(PICK_HEAD.length - 1, Math.max(0, Math.floor(i) || 0));
}

/** 뼈대 위치(광부 키 0.35 기준, 발바닥 y=0, 앞 +z). 머리(모자 포함)가 키의 약 42% */
export const J = {
  hipY: 0.095, legX: 0.021,
  shoulder: new THREE.Vector3(0.038, 0.077, 0), // 몸통 기준
  neck: new THREE.Vector3(0, 0.095, 0.002), // 몸통 기준(목 관절)
  tails: new THREE.Vector3(0, 0.032, -0.031), // 몸통 기준(연미복 꼬리 관절: 허리 뒤)
  hand: -0.078, // 팔 기준 손 위치(y)
  eyeY: 0.046, // 머리 기준 눈 높이(깜빡임 축)
  headTop: 0.16, // 머리 기준 모자 꼭대기
  hairTop: 0.15, // 머리 기준 집사 머리 꼭대기(모자 없음)
  lamp: LAMP_LENS, // 머리 기준 랜턴 유리
  lantern: LANTERN, // 가슴 기준 집사 등불 유리(오른쪽 엉덩이)
};

/** 뼈 번호. 팔 0 = 빈손(+x, 몸 왼쪽), 팔 1 = 곡괭이 든 오른손(-x, 정면에서 화면 왼쪽). tails = 연미복 꼬리(광부 옷엔 도형 없음) */
export const B = { body: 0, leg0: 1, leg1: 2, torso: 3, chest: 4, arm0: 5, arm1: 6, grip: 7, head: 8, eyes: 9, tails: 10 } as const;
export const ARM_SX = [1, -1] as const;
export const LEG_SX = [-1, 1] as const;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** 묶을 때 자세(모든 관절 회전 0)에서 각 뼈의 몸 기준 위치 */
export function bindPos(): THREE.Vector3[] {
  const hip = V(0, J.hipY, 0), arm = (sx: number) => V(sx * J.shoulder.x, J.hipY + J.shoulder.y, J.shoulder.z);
  const head = V(0, J.hipY + J.neck.y, J.neck.z);
  return [V(0, 0, 0), V(LEG_SX[0] * J.legX, J.hipY, 0), V(LEG_SX[1] * J.legX, J.hipY, 0), hip, hip.clone(),
    arm(ARM_SX[0]), arm(ARM_SX[1]), arm(ARM_SX[1]).add(V(0, J.hand, 0.004)), head, head.clone().add(V(0, J.eyeY, 0)),
    V(0, J.hipY + J.tails.y, J.tails.z)];
}

/** 부위별 삼각형 수(확인용, 시험장 ?parts=1). 집사 옷 부위는 'b.' 로 시작 */
export const segTris: Record<string, number> = {};
function finish(parts: THREE.BufferGeometry[], names: string[], prefix: string) {
  names.forEach((n, i) => { segTris[prefix + n] = parts[i].index!.count / 3; });
  const g = merge(parts);
  g.boundingSphere = new THREE.Sphere(V(0, 0.17, 0), 0.32); // 곡괭이를 휘둘러도 잘리지 않게 넉넉히
  return g;
}
function buildMiner() {
  const P = bindPos();
  const parts = [
    seg(B.leg0, P[B.leg0], buildLeg(LEG_SX[0])),
    seg(B.leg1, P[B.leg1], buildLeg(LEG_SX[1])),
    seg(B.chest, P[B.chest], buildTorso()),
    seg(B.arm0, P[B.arm0], buildArm(J.hand)),
    seg(B.arm1, P[B.arm1], buildArm(J.hand)),
    seg(B.grip, P[B.grip], buildPick()),
    seg(B.head, P[B.head], buildHead()),
    seg(B.eyes, P[B.eyes], buildEyes(J.eyeY)),
  ];
  return finish(parts, ['leg0', 'leg1', 'torso', 'arm0', 'arm1', 'pick', 'head', 'eyes'], '');
}
/** 집사 옷: 같은 뼈대, 곡괭이 없음, 연미복 꼬리는 꼬리 뼈에 */
function buildButler() {
  const P = bindPos();
  const parts = [
    seg(B.leg0, P[B.leg0], buildButlerLeg(LEG_SX[0])),
    seg(B.leg1, P[B.leg1], buildButlerLeg(LEG_SX[1])),
    seg(B.chest, P[B.chest], buildButlerTorso()),
    seg(B.tails, P[B.tails], buildTails()),
    seg(B.arm0, P[B.arm0], buildButlerArm(J.hand)),
    seg(B.arm1, P[B.arm1], buildButlerArm(J.hand)),
    seg(B.head, P[B.head], buildButlerHead()),
    seg(B.eyes, P[B.eyes], buildEyes(J.eyeY)),
  ];
  return finish(parts, ['leg0', 'leg1', 'torso', 'tails', 'arm0', 'arm1', 'head', 'eyes'], 'b.');
}

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.55, 'rgba(0,0,0,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,248,200,1)'); g.addColorStop(0.3, 'rgba(255,230,140,.55)'); g.addColorStop(1, 'rgba(255,220,120,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeKit() {
  return {
    geo: {
      miner: buildMiner(),
      butler: buildButler(),
      shadow: new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    },
    /** 랜턴 유리 빛(모든 광부 공통, setNight 가 바꾼다) */
    lamp: { value: new THREE.Color(0.6, 0.5, 0.25) },
    /** 스스로 밝기(부드러운 장난감 느낌, 밤엔 줄인다) */
    amb: { value: 0.22 },
    mat: {
      glow: new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }),
      shadow: new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x2c4a34, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    },
    hats: new Map<string, THREE.MeshStandardMaterial>(),
  };
}
export type Kit = ReturnType<typeof makeKit>;
let kit: Kit | null = null;
export function getKit(): Kit { return (kit ??= makeKit()); }

/** 머리색 번호를 0~4 로 맞춘다(범위 밖은 돌려서). 숫자가 아니면 -1(기본 머리색) */
export function hairIndex(i: number) {
  if (!Number.isFinite(i)) return -1;
  const n = HAIR.length;
  return ((Math.floor(i) % n) + n) % n;
}

/** 광부 몸 재질은 모자 색 × 머리색마다 하나(같은 사람끼리 공유, 셰이더 프로그램은 모두 하나).
 *  hair = 머리색 번호(0~4, 집사 나비넥타이 색도 같이 정해진다). -1 이면 기본 머리색
 *  pick = 곡괭이 머리 등급 번호(PICK_HEAD 0~3). 범위 밖이면 0(돌) */
export function hatMaterial(color: number, hair = -1, pick = 0) {
  const k = getKit(), h = hair < 0 ? -1 : hairIndex(hair), pk = pickTier(pick), key = `${color}/${h}/${pk}`;
  let m = k.hats.get(key);
  if (m) return m;
  const uHat = { value: new THREE.Color(color) };
  const uPick = { value: new THREE.Color(PICK_HEAD[pk]) };
  const uHair = { value: new THREE.Color(h < 0 ? MC.hair : HAIR[h]) };
  const uTie = { value: new THREE.Color(h < 0 ? TIE[1] : TIE[h]) };
  m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHat = uHat; sh.uniforms.uHair = uHair; sh.uniforms.uTie = uTie; sh.uniforms.uPick = uPick;
    sh.uniforms.uLamp = k.lamp; sh.uniforms.uAmb = k.amb;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aKind;\nvarying float vKind;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvKind = aKind;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHat;\nuniform vec3 uHair;\nuniform vec3 uTie;\nuniform vec3 uPick;\nuniform vec3 uLamp;\nuniform float uAmb;\nvarying float vKind;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vKind > 0.5 && vKind < 1.5) diffuseColor.rgb *= uHat;\nelse if (vKind > 2.5 && vKind < 3.5) diffuseColor.rgb *= uHair;\nelse if (vKind > 3.5 && vKind < 4.5) diffuseColor.rgb *= uTie;\nelse if (vKind > 4.5) diffuseColor.rgb *= uPick;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uAmb;\nif (vKind > 1.5 && vKind < 2.5) totalEmissiveRadiance += uLamp;');
  };
  m.customProgramCacheKey = () => 'miner-v4';
  k.hats.set(key, m);
  return m;
}

/** 삼각형 수(확인용) */
export function triCount(o: THREE.Object3D) {
  let n = 0;
  o.traverse((x) => { const g = (x as THREE.Mesh).geometry; if ((x as THREE.Mesh).isMesh && g) n += (g.index ? g.index.count : g.attributes.position.count) / 3; });
  return n;
}
