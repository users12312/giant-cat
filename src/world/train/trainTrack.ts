// 고리 선로(정지 모양): 자갈 띠 + 얇은 레일 띠 + 건널목 판자·기둥(십자 표지) 2곳 + 터널 입구 2곳(산에서 나오는 곳·들어가는 곳) = 그리기 1번,
// 침목은 인스턴싱 1번(잘 보이는 남·서쪽은 촘촘히, 북·동쪽은 성기게). 모양·자리는 shared/train.ts(선로 길·건널목) 하나를 따른다.
// 차단기 팔·경보등·경보 바닥빛은 움직이므로 lab/mapTrain.ts 가 따로 만든다(crossingPosts 로 자리를 받음).
import * as THREE from 'three';
import { Kit, M, rng, cyl, box, solidMat } from '../shops/kit';
import { bakeLook } from '../town/look';
import { RULES } from '../../../shared/rules';
import { pathAt, PRIMS, VISIBLE, VISIBLE_PRIMS, CROSSINGS, PORTAL_IN, PORTAL_OUT, type Crossing } from '../../../shared/train';

const R = RULES.train;
const STONE = 0xa89f92, STONE_D = 0x7d766b, WOOD = 0x8a5a34;
const SLEEPER_DENSE = 1.3, SLEEPER_SPARSE = 2.6; // 침목 간격(m)
const EXT = 1.0; // 자갈·레일을 터널 입구 안쪽으로 조금 더 깖(입구 틈이 비지 않게)

type P = { x: number; z: number; hx: number; hz: number };
const _o: P = { x: 0, z: 0, hx: 1, hz: 0 };

/** 보이는 선로를 따라 잴 거리들: 곧은 길은 양끝만, 둥근 길은 step 간격 + 양끝을 터널 안쪽으로 EXT 만큼 늘림 */
function samples(step: number): P[] {
  const out: P[] = [];
  for (let i = 0; i < VISIBLE_PRIMS; i++) {
    const p = PRIMS[i], n = p.k === 'L' ? 1 : Math.max(2, Math.ceil(p.len / step));
    for (let k = 0; k < n; k++) out.push({ ...pathAt(p.s0 + (p.len * k) / n, _o) });
  }
  out.push({ ...pathAt(VISIBLE - 1e-6, _o) });
  const a = out[0], b = out[out.length - 1];
  a.x -= a.hx * EXT; a.z -= a.hz * EXT; b.x += b.hx * EXT; b.z += b.hz * EXT;
  return out;
}

/** 선로를 따라가는 띠(선로 가운데에서 d0~d1 떨어진 폭, 높이 y). sides 면 양옆 세운 면도(y0 까지) */
function ribbon(pts: P[], d0: number, d1: number, y: number, sides: boolean, y0 = 0): THREE.BufferGeometry {
  const v: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], want: number[]) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const ok = nx * want[0] + ny * want[1] + nz * want[2] >= 0;
    for (const p of ok ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) v.push(p[0], p[1], p[2]);
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1];
    const e = (s: P, d: number, h: number) => [s.x + s.hz * d, h, s.z - s.hx * d]; // 안쪽 방향 = (hz, -hx)
    quad(e(p, d0, y), e(p, d1, y), e(q, d1, y), e(q, d0, y), [0, 1, 0]);
    if (sides) {
      quad(e(p, d0, y), e(q, d0, y), e(q, d0, y0), e(p, d0, y0), [-p.hz, 0, p.hx]);
      quad(e(p, d1, y), e(q, d1, y), e(q, d1, y0), e(p, d1, y0), [p.hz, 0, -p.hx]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/** 건널목 기둥 2개(바깥쪽·안쪽): 자리, 차단기 팔이 뻗는 방향·길이, 선로 방향(경보등 두 개가 나란히 놓이는 쪽) */
export interface Post { x: number; z: number; ax: number; az: number; len: number; tx: number; tz: number; out: boolean }
export function crossingPosts(c: Crossing): Post[] {
  const nx = c.hz, nz = -c.hx, a = c.w / 2 + 0.5, b = R.barrierDz;
  return [
    { x: c.x + c.hx * a - nx * b, z: c.z + c.hz * a - nz * b, ax: -c.hx, az: -c.hz, len: c.w + 0.6, tx: c.hx, tz: c.hz, out: true },
    { x: c.x - c.hx * a + nx * b, z: c.z - c.hz * a + nz * b, ax: c.hx, az: c.hz, len: c.w + 0.6, tx: c.hx, tz: c.hz, out: false },
  ];
}
/** 경보등 높이(기둥 위) */
export const LAMP_Y = 1.6;

export function buildTrack(): THREE.Group {
  const k = new Kit(rng(41), 0.04);
  // 자갈 띠(양옆 세운 면 포함) + 레일 두 줄(얇은 띠, 윗면 + 양옆)
  const pts = samples(2.0);
  k.add(ribbon(pts, -1.75, 1.75, 0.12, true), 0x9a8f80, undefined, 0.02);
  for (const s of [-1, 1]) k.add(ribbon(pts, s * 0.72 - 0.06, s * 0.72 + 0.06, 0.365, true, 0.17), 0x55565f, undefined, 0);

  // 건널목: 판자(뚫린 폭) + 판자 줄 + 기둥(십자 표지·경보등 받침)
  for (const c of CROSSINGS) {
    const yaw = Math.atan2(-c.hz, c.hx); // 기차 방향을 x 로
    k.add(box(c.w + 0.4, 0.14, 3.0), 0xb08a5a, M([c.x, 0.22, c.z], 1, [0, yaw, 0]), 0.03);
    const nLine = Math.floor((c.w + 0.2) / 0.7);
    for (let i = 0; i <= nLine; i++) {
      const u = (i - nLine / 2) * 0.7;
      k.add(new THREE.PlaneGeometry(0.05, 3.0).rotateX(-Math.PI / 2), 0x7a5a38, M([c.x + c.hx * u, 0.295, c.z + c.hz * u], 1, [0, yaw, 0]), 0);
    }
    for (const p of crossingPosts(c)) {
      const py = Math.atan2(-p.tz, p.tx);
      k.add(cyl(0.12, 0.16, 2.75, 6), 0xf1ede2, M([p.x, 1.375, p.z]), 0);
      k.add(box(0.5, 0.5, 0.5), 0x4a3a30, M([p.x, 0.25, p.z]), 0);
      k.add(box(1.0, 0.16, 0.12), 0x3a3434, M([p.x, LAMP_Y, p.z], 1, [0, py, 0]), 0); // 경보등 받침
      for (const a of [Math.PI / 4, -Math.PI / 4]) k.add(box(1.5, 0.22, 0.06), 0xf8f4ea, M([p.x, 2.55, p.z], 1, [0, py, a]), 0); // 십자 표지
      k.add(cyl(0.16, 0.16, 0.08, 8), 0xc4554a, M([p.x - p.tz * 0.04, 2.55, p.z + p.tx * 0.04], 1, [Math.PI / 2, py, 0]), 0);
    }
  }

  // 터널 입구 둘: 돌 기둥 둘 + 보 + 위 돌 + 안쪽 어두운 면. 로컬 +x = 산 속 방향(앞면이 잘라 숨기는 면)
  for (const p of [{ x: PORTAL_OUT.x, z: PORTAL_OUT.z, ix: -PORTAL_OUT.hx, iz: -PORTAL_OUT.hz }, { x: PORTAL_IN.x, z: PORTAL_IN.z, ix: PORTAL_IN.hx, iz: PORTAL_IN.hz }]) {
    k.push(M([p.x, 0, p.z], 1, [0, Math.atan2(-p.iz, p.ix), 0]));
    for (const s of [-1, 1]) k.add(box(1.0, 4.4, 1.0), STONE, M([0.6, 2.2, s * 2.3]));
    k.add(box(1.3, 1.1, 5.6), STONE, M([0.6, 4.5, 0]));
    k.add(box(0.8, 0.5, 5.9), STONE_D, M([0.6, 5.2, 0]), 0);
    k.add(box(0.3, 4.0, 3.7), 0x1d1a1c, M([1.5, 2.0, 0]), 0);
    for (const s of [-1, 1]) k.add(box(1.1, 0.3, 1.1), WOOD, M([0.6, 4.6, s * 2.5]), 0);
    k.pop();
  }
  const g = k.build(); bakeLook(g, 1.1);
  const mesh = new THREE.Mesh(g, solidMat()); mesh.name = 'train-track-body'; mesh.receiveShadow = true;

  // 침목(인스턴싱): 윗면 + 선로 방향 앞뒤 면만(밑면·끝면 빼서 6삼각형)
  const sg = new THREE.BoxGeometry(0.3, 0.1, 2.7).toNonIndexed();
  const keep = [0, 1, 2]; // 면 순서 +x, -x, +y, -y, +z, -z 중 +x·-x·+y
  const src = sg.attributes.position.array as Float32Array, nsrc = sg.attributes.normal.array as Float32Array, pv: number[] = [], nv: number[] = [];
  for (const f of keep) for (let i = f * 18; i < f * 18 + 18; i++) { pv.push(src[i]); nv.push(nsrc[i]); }
  const sleeper = new THREE.BufferGeometry();
  sleeper.setAttribute('position', new THREE.Float32BufferAttribute(pv, 3));
  sleeper.setAttribute('normal', new THREE.Float32BufferAttribute(nv, 3));
  sleeper.setAttribute('color', new THREE.Float32BufferAttribute(new Array((pv.length / 3) * 3).fill(0).map((_, i) => [0.36, 0.22, 0.12][i % 3]), 3));
  const at: P[] = [];
  const denseFrom = PRIMS[6].s0; // 서쪽 변부터 끝까지 + 남쪽 변은 촘촘히(사람이 다니는 쪽)
  for (let s = 0.6; s < VISIBLE - 0.3;) {
    if (!CROSSINGS.some((c) => Math.abs(s - c.s) < c.w / 2 + 0.25)) at.push({ ...pathAt(s, _o) });
    s += s < PRIMS[1].s0 || s >= denseFrom ? SLEEPER_DENSE : SLEEPER_SPARSE;
  }
  const sleepers = new THREE.InstancedMesh(sleeper, solidMat(), at.length);
  sleepers.name = 'train-sleepers'; sleepers.receiveShadow = true;
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), r = rng(43);
  at.forEach((p, i) => {
    mtx.compose(new THREE.Vector3(p.x, 0.17, p.z), q.setFromAxisAngle(up, Math.atan2(-p.hz, p.hx)), new THREE.Vector3(1, 1, 1));
    sleepers.setMatrixAt(i, mtx);
    sleepers.setColorAt(i, c.setScalar(0.85 + r() * 0.3));
  });
  sleepers.computeBoundingSphere();

  const group = new THREE.Group(); group.name = 'train-track';
  group.add(mesh, sleepers);
  return group;
}
