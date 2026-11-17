// 오르기 발판 모양(InstancedMesh, 종류마다 그리기 1번): 털 뭉치 · 리본 · 털실 공 · 방울 · 목줄 마디 · 수염 그네 · 쉬는 방석(+깃발) · 귀끝 별.
// 모두 윗면이 평평한 둥근 모양(밟는 곳이 한눈에 보이게), 꼭짓점 색 + 부드러운 재질. 크기 1 = 발판 반지름, 윗면 y = 0, 바깥(털 밖) = +z.
// 다음에 갈 발판은 노란 고리가 숨 쉬듯 빛남. 먼 발판은 단순한 둥근 판 하나로(폰 삼각형 아끼기), 카메라 코앞 발판은 숨김(화면을 가리지 않게). 내려앉으면 찌그러졌다 돌아옴.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HOLDS, restWorld, type HoldKind } from '../../shared/climbCourse';
import type { ClimbCat } from './climbCat';

const NEAR = 19, FAR = 72; // 카메라에서 NEAR 안 = 제 모양 · FAR 안 = 단순한 둥근 판(색만) · 그 밖 = 안 그림
const KINDS: HoldKind[] = ['tuft', 'ribbon', 'yarn', 'bell', 'collar', 'whisker', 'rest', 'star'];
const PAL = { cream: 0xfff1da, cream2: 0xf3d2a6, pink: 0xff8fb1, pink2: 0xe0607f, blue: 0x9cc4ff, blue2: 0x6f93e0, gold: 0xffc94a, gold2: 0xd99a2b, red: 0xe85a52, white: 0xffffff, ink: 0x4a2a14 };

/** 도형에 색 하나 칠하기 */
function paint(g: THREE.BufferGeometry, hex: number | ((p: THREE.Vector3) => number)) {
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color(), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); c.setHex(typeof hex === 'number' ? hex : hex(p)); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const ball = (r: number, seg = 10) => new THREE.SphereGeometry(r, seg, Math.max(5, Math.round(seg * 0.6)));
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => g.scale(sx, sy, sz).translate(x, y, z);
/** 윗면 평평하게: y > top 인 점은 top 으로 */
const flatTop = (g: THREE.BufferGeometry, top: number) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > top) p.setY(i, top); g.computeVertexNormals(); return g; };
const merge = (gs: THREE.BufferGeometry[]) => {
  // 부분마다 매끈한 법선을 그대로 지닌 채 합친다(합친 뒤 다시 계산하면 면마다 각져 보임)
  return mergeGeometries(gs.map((g) => {
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'color' && k !== 'normal') n.deleteAttribute(k);
    return n;
  }))!;
};

function shape(kind: HoldKind): THREE.BufferGeometry {
  switch (kind) {
    case 'tuft': { // 털 뭉치: 가운데 납작한 솜 + 둘레 솜 다섯(구름처럼 몽실), 아래로 갈수록 살구빛
      const shade = (p: THREE.Vector3) => (p.y < -0.5 ? PAL.cream2 : p.y < -0.3 ? 0xffe9cf : PAL.cream);
      const gs = [flatTop(at(ball(1, 12), 0, -0.34, 0, 0.9, 0.4, 0.9), -0.02)];
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.3; gs.push(at(ball(0.3, 8), Math.cos(a) * 0.8, -0.24, Math.sin(a) * 0.8, 1, 0.78, 1)); }
      return merge(gs.map((g) => paint(g, shade)));
    }
    case 'ribbon': { // 분홍 리본 판 + 바깥쪽 나비 매듭
      const plate = paint(flatTop(at(new THREE.CylinderGeometry(0.95, 0.88, 0.3, 18), 0, -0.15, 0), 0), PAL.pink);
      const loopL = paint(at(ball(0.38, 8), -0.42, -0.2, 0.95, 1.1, 0.7, 0.45), PAL.pink2), loopR = paint(at(ball(0.38, 8), 0.42, -0.2, 0.95, 1.1, 0.7, 0.45), PAL.pink2);
      const knot = paint(at(ball(0.18, 8), 0, -0.2, 0.98), PAL.pink);
      return merge([plate, loopL, loopR, knot]);
    }
    case 'yarn': { // 털실 공: 납작한 공 + 감긴 실 무늬(그림, yarnMap)
      const g = flatTop(at(ball(1, 14), 0, -0.6, 0, 0.95, 0.62, 0.95), -0.04);
      return paint(g, PAL.white);
    }
    case 'bell': { // 금 방울: 둥근 몸 + 가운데 띠 + 아래 틈
      const g = flatTop(at(ball(1, 14), 0, -0.72, 0, 0.92, 0.78, 0.92), -0.02);
      return paint(g, (p) => (Math.abs(p.y + 0.72) < 0.07 ? PAL.gold2 : p.y < -1.3 && Math.abs(p.x) < 0.12 ? PAL.ink : PAL.gold));
    }
    case 'collar': { // 빨간 목줄 마디 + 금 단추 둘 + 아래 작은 방울
      const band = paint(flatTop(at(ball(1, 12), 0, -0.24, 0, 1.0, 0.3, 0.62), 0), PAL.red);
      const s1 = paint(at(ball(0.13, 6), -0.5, -0.18, 0.6), PAL.gold), s2 = paint(at(ball(0.13, 6), 0.5, -0.18, 0.6), PAL.gold);
      const bell = paint(at(ball(0.26, 8), 0, -0.62, 0.55), PAL.gold);
      return merge([band, s1, s2, bell]);
    }
    case 'whisker': { // 수염 그네: 흰 솜 받침 + 고양이 쪽으로 뻗은 가는 수염 한 가닥
      const pad = paint(flatTop(at(ball(1, 12), 0, -0.26, 0, 0.9, 0.32, 0.9), -0.02), PAL.white);
      const rod = paint(at(new THREE.CylinderGeometry(0.06, 0.1, 3.4, 6).rotateX(Math.PI / 2), 0, -0.22, -2.4), 0xf4efe6);
      return merge([pad, rod]);
    }
    case 'rest': { // 쉬는 방석: 크림 방석 + 분홍 테
      const pad = paint(flatTop(at(ball(1, 16), 0, -0.3, 0, 1, 0.36, 1), -0.03), (p) => (Math.hypot(p.x, p.z) > 0.82 ? PAL.pink : PAL.cream));
      return pad;
    }
    case 'star': { // 귀끝 별: 금 별 판
      const s = new THREE.Shape();
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, r = k % 2 ? 0.48 : 1.15; if (k) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 });
      g.rotateX(-Math.PI / 2).translate(0, -0.36, 0);
      return paint(g, PAL.gold);
    }
  }
}

/** 부드러운 가장자리 빛(솜·천처럼 보송하게): 화면 쪽으로 기운 면일수록 살짝 밝게 */
function rim(m: THREE.MeshStandardMaterial, k: number) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
      `outgoingLight += vec3(1.0, 0.95, 0.88) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6) * ${k.toFixed(2)};
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'climbRim' + k;
  return m;
}
/** 털실 공 무늬: 분홍 바탕에 감긴 실 결(가는 밝은 줄 + 어두운 틈) */
function yarnMap() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ff9fc2'; g.fillRect(0, 0, 128, 64);
  for (let i = -8; i < 24; i++) {
    const x = i * 7;
    g.strokeStyle = 'rgba(160,40,90,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 40, 64); g.stroke();
    g.strokeStyle = 'rgba(255,230,240,.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 3, 0); g.lineTo(x + 43, 64); g.stroke();
  }
  for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(255,240,246,.9)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 6 + i * 11); g.bezierCurveTo(40, i * 11 - 4, 88, 14 + i * 11, 128, 6 + i * 11); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1);
  return t;
}

/** 깃발(쉬는 발판마다): 막대 + 세모 천. 천 색은 닿은 깃발만 금색 */
function flagGeo() {
  const pole = paint(at(new THREE.CylinderGeometry(0.07, 0.08, 3.2, 6), 0, 1.6, 0), 0x8a5a33);
  const knob = paint(at(ball(0.14, 6), 0, 3.25, 0), PAL.gold);
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute([0, 3.1, 0, 0, 2.2, 0, 1.4, 2.65, 0, 0, 3.1, 0, 1.4, 2.65, 0, 0, 2.2, 0], 3));
  paint(cloth, PAL.white);
  return merge([pole, knob, cloth]);
}

export interface ClimbHolds {
  /** 매 프레임: 카메라 자리 · 다음 발판 번호(-1 없음) · 닿은 깃발 번호들 · 시각 */
  update(cam: THREE.Vector3, next: number, reached: ReadonlySet<number>, t: number, dt: number): void;
  /** 발판 i 에 내려앉음: 찌그러짐 */
  bump(i: number, k?: number): void;
  readonly tris: number;
}

export function createClimbHolds(scene: THREE.Scene, cc: ClimbCat): ClimbHolds {
  const mat = rim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, emissive: 0x3a2c22 }), 0.55); // 그늘에서도 칙칙한 돌처럼 안 보이게 살짝 스스로 밝게
  const metal = rim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.35 }), 0.25);
  const yarnMat = rim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, map: yarnMap() }), 0.45);
  const byKind = new Map<HoldKind, number[]>();
  HOLDS.forEach((h, i) => { if (!byKind.has(h.kind)) byKind.set(h.kind, []); byKind.get(h.kind)!.push(i); });
  const meshes = KINDS.filter((k) => byKind.has(k)).map((k) => {
    const g = shape(k);
    const m = new THREE.InstancedMesh(g, k === 'bell' || k === 'star' ? metal : k === 'yarn' ? yarnMat : mat, byKind.get(k)!.length);
    m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false;
    scene.add(m);
    return { kind: k, mesh: m, list: byKind.get(k)!, tris: (g.index ? g.index.count : g.attributes.position.count) / 3 };
  });
  // 바깥 방향(쉬는 자세): 가장 가까운 몸 캡슐 축에서 발판 쪽(가로)
  const rw = restWorld();
  const yawQ = rw.holds.map((h) => {
    let best = 1e9, ox = 0, oz = 1;
    for (const c of rw.caps) {
      const dx = c.bx - c.ax, dy = c.by - c.ay, dz = c.bz - c.az, L = dx * dx + dy * dy + dz * dz;
      const t = L > 0 ? Math.max(0, Math.min(1, ((h.x - c.ax) * dx + (h.y - c.ay) * dy + (h.z - c.az) * dz) / L)) : 0;
      const px = c.ax + dx * t, py = c.ay + dy * t, pz = c.az + dz * t, d = Math.hypot(h.x - px, h.y - py, h.z - pz) - c.r;
      if (d < best) { best = d; ox = h.x - px; oz = h.z - pz; }
    }
    if (Math.hypot(ox, oz) < 1e-3) oz = 1;
    return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(ox, oz));
  });
  // 먼 발판: 납작한 공 하나(종류 색)
  const KCOL: Record<HoldKind, number> = { tuft: PAL.cream, ribbon: PAL.pink, yarn: 0xff9fc2, bell: PAL.gold, collar: PAL.red, whisker: PAL.white, rest: PAL.cream, star: PAL.gold };
  const farGeo = flatTop(at(ball(1, 8), 0, -0.34, 0, 0.88, 0.4, 0.88), -0.02);
  const far = new THREE.InstancedMesh(farGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), HOLDS.length);
  far.frustumCulled = false; scene.add(far);
  const farTris = farGeo.index!.count / 3, kcol = HOLDS.map((h) => new THREE.Color(KCOL[h.kind]));
  // 깃발
  const rests = HOLDS.map((h, i) => (h.kind === 'rest' ? i : -1)).filter((i) => i >= 0);
  const flags = new THREE.InstancedMesh(flagGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), rests.length);
  flags.frustumCulled = false; scene.add(flags);
  const flagTris = (flags.geometry.attributes.position.count / 3) * rests.length;
  // 다음 발판 고리
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 6, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.renderOrder = 2; scene.add(ring);

  const squash = new Float32Array(HOLDS.length), sqV = new Float32Array(HOLDS.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), fq = new THREE.Quaternion();
  const gold = new THREE.Color(PAL.gold), white = new THREE.Color(0xf6f1e8);
  let tris = 0;
  return {
    get tris() { return tris; },
    bump(i, k = 1) { if (i >= 0 && i < HOLDS.length) sqV[i] -= 3.2 * k; },
    update(cam, next, reached, t, dt) {
      const W = cc.world.holds;
      for (let i = 0; i < HOLDS.length; i++) { // 찌그러짐 용수철
        sqV[i] += (-squash[i] * 160 - sqV[i] * 14) * dt; squash[i] += sqV[i] * dt;
      }
      tris = 0;
      let nf = 0;
      for (const { mesh, list, tris: tr } of meshes) {
        let n = 0;
        for (const i of list) {
          const h = W[i]; p.set(h.x, h.y, h.z);
          const dc = p.distanceTo(cam);
          if (dc < h.r + 1.6 && i !== next) continue; // 카메라 코앞: 숨김
          if (dc > FAR) continue;
          q.multiplyQuaternions(cc.holdQuat[i], yawQ[i]);
          const sq = Math.max(-0.45, Math.min(0.45, squash[i]));
          s.set(h.r * (1 - sq * 0.5), h.r * (1 + sq), h.r * (1 - sq * 0.5));
          m4.compose(p, q, s);
          if (dc > NEAR && i !== next) { far.setMatrixAt(nf, m4); far.setColorAt(nf++, kcol[i]); continue; }
          mesh.setMatrixAt(n++, m4);
        }
        mesh.count = n; mesh.instanceMatrix.needsUpdate = true; tris += n * tr;
      }
      far.count = nf; far.instanceMatrix.needsUpdate = true; if (far.instanceColor) far.instanceColor.needsUpdate = true; tris += nf * farTris;
      rests.forEach((i, k) => {
        const h = W[i];
        fq.multiplyQuaternions(cc.holdQuat[i], yawQ[i]);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(t * 2.2 + k) * 0.25 + 0.6); // 천이 바람에 살랑
        m4.compose(p.set(h.x, h.y - 0.1, h.z).addScaledVector(new THREE.Vector3(0, 0, -h.r * 0.55).applyQuaternion(fq), 1), q.multiply(fq), s.set(1, 1, 1));
        flags.setMatrixAt(k, m4); flags.setColorAt(k, reached.has(i) ? gold : white);
      });
      flags.instanceMatrix.needsUpdate = true; if (flags.instanceColor) flags.instanceColor.needsUpdate = true;
      tris += flagTris;
      ring.visible = next >= 0;
      if (next >= 0) {
        const h = W[next], k = 1.12 + Math.sin(t * 4) * 0.06;
        ring.position.set(h.x, h.y + 0.08, h.z); ring.scale.setScalar(h.r * k);
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(t * 4) * 0.25;
        tris += 192;
      }
    },
  };
}
