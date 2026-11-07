// 지나가는 기차(lasttrain.kr): 남쪽 철길을 약 3분마다 한 번. 위치는 시계로만(shared/train.ts) → 서버 부하 0, 모두 같은 기차.
// 건널목: 오기 5초 전 차단기 내려오고 경보등 깜빡 + 땡땡, 기차가 들어올 때 기적. 기차 몸체·내려온 차단기는 막힘(서버 이동 검사도 같은 시계).
// 시험: ?train=now (곧 기차 옴).
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { trainAt, inTrain, inBarrier } from '../shared/train';
import { buildTrain } from '../src/world/train/trainModel';
import { buildTrack } from '../src/world/train/trainTrack';
import { solidMat, Kit, M, rng, box } from '../src/world/shops/kit';
import { createTrainSfx } from '../src/audio/trainSfx';

const R = RULES.train;

export interface TrainView {
  /** 매 프레임: 기차·차단기·경보등·연기·소리. listener = 내 자리 */
  update(dt: number, listener: THREE.Vector3): void;
  /** 기차 몸체·내려온 차단기 안이면 가까운 쪽(남/북)으로 밀어냄. 바뀌었으면 true */
  push(pos: THREE.Vector3): boolean;
}

export function createTrain(scene: THREE.Scene, renderer: THREE.WebGLRenderer, now: () => number): TrainView {
  renderer.localClippingEnabled = true;
  const planes = [new THREE.Plane(new THREE.Vector3(1, 0, 0), -R.xMin), new THREE.Plane(new THREE.Vector3(-1, 0, 0), R.xMax)]; // 터널 입구 밖은 잘라서 숨김
  const sfx = createTrainSfx();

  // 정지: 철길·건널목·터널 입구
  const track = new THREE.Mesh(buildTrack(), solidMat()); track.name = 'train-track'; track.receiveShadow = true;
  scene.add(track);

  // 기차(옮기는 묶음)
  const m = buildTrain();
  const bodyMat = solidMat(); bodyMat.clippingPlanes = planes;
  const winMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); winMat.clippingPlanes = planes;
  const rig = new THREE.Group(); rig.name = 'train'; rig.visible = false; rig.position.z = R.z;
  rig.add(new THREE.Mesh(m.solid, bodyMat), new THREE.Mesh(m.glow, winMat));
  scene.add(rig);

  // 차단기 팔 2개: 기둥 위(높이 0.95)에서 위아래로 도는 줄무늬 막대. 남쪽 팔은 동쪽 기둥에서 서쪽으로, 북쪽 팔은 서쪽 기둥에서 동쪽으로
  const armLen = R.roadHalfW * 2 + 0.6;
  const ak = new Kit(rng(51), 0);
  const nSeg = Math.round(armLen / 0.65), segL = armLen / nSeg; // 빨강·하양 토막을 이어 줄무늬(한 덩어리 상자는 색이 번짐)
  for (let i = 0; i < nSeg; i++) ak.add(box(segL, 0.4, 0.32), i % 2 ? 0xd9473b : 0xfffaf0, M([segL * (i + 0.5), 0, 0]), 0);
  const armGeo = ak.build();
  const armMat = solidMat();
  const arms: { g: THREE.Group; s: number }[] = [];
  for (const s of [1, -1]) {
    const g = new THREE.Group();
    g.position.set(s * (R.roadHalfW + 0.5), 0.95, R.z + s * R.barrierDz);
    const mesh = new THREE.Mesh(armGeo, armMat);
    if (s > 0) mesh.rotation.y = Math.PI; // 남쪽 팔은 기둥에서 서쪽(-x)으로 뻗음
    g.add(mesh); scene.add(g); arms.push({ g, s });
  }
  // 경보등 2개(번갈아 깜빡). 켜진 빨강 / 꺼진 짙은 빨강
  const lampGeo = new THREE.SphereGeometry(0.34, 10, 8);
  const lamps = [1, -1].map((s) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0x3a1010, toneMapped: false });
    const mesh = new THREE.Mesh(lampGeo, mat);
    mesh.position.set(s * (R.roadHalfW + 0.5), 1.3, R.z + s * R.barrierDz);
    scene.add(mesh); return mat;
  });

  // 연기: 작은 공 10개를 돌려 씀. 굴뚝에서 나와 위로·뒤로 퍼지며 사라짐
  const NS = 10, smokeMat = new THREE.MeshBasicMaterial({ color: 0xf4f0ea, transparent: true, opacity: 0.85, depthWrite: false });
  smokeMat.clippingPlanes = planes;
  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), smokeMat, NS); smoke.frustumCulled = false;
  const puffs = Array.from({ length: NS }, () => ({ t: 9, x: 0, y: 0, z: 0 }));
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
  scene.add(smoke);
  let puffAt = 0, puffI = 0, lastBell = -1, hornDone = false, lastPass = false;

  return {
    update(dt, listener) {
      const s = trainAt(now());
      rig.visible = s.passing;
      if (s.passing) rig.position.x = s.head;
      // 차단기: 올림 각도 약 83도 → 0도(수평)
      const ang = (1 - s.barrier) * 1.45;
      for (const a of arms) a.g.rotation.z = a.s > 0 ? -ang : ang; // 두 팔이 서로 반대로 뻗어 있어 회전도 반대
      // 경보등
      const tt = performance.now() / 1000;
      lamps.forEach((mat, i) => mat.color.setHex(s.alarm && s.barrier > 0.05 && Math.floor(tt * 2.2 + i) % 2 === 0 ? 0xff3b2e : 0x3a1010));
      // 소리: 땡땡(경보 중 0.45초마다 높은·낮은 번갈아), 기적(머리가 들어오는 순간 한 번)
      const d = Math.hypot(listener.x, listener.z - R.z), vol = Math.max(0, 1 - d / R.bellFar);
      if (s.alarm && s.barrier > 0.05) {
        const tick = Math.floor(tt / 0.45);
        if (tick !== lastBell) { lastBell = tick; sfx.bell(vol, tick % 2 === 0); }
      }
      if (s.passing && !lastPass && !hornDone) { sfx.horn(vol); hornDone = true; }
      if (!s.alarm) hornDone = false;
      lastPass = s.passing;
      // 연기
      if (s.passing) { puffAt -= dt; if (puffAt <= 0) { puffAt = 0.22; const p = puffs[puffI++ % NS]; p.t = 0; p.x = s.head + m.chimneyX; p.y = m.chimneyY; p.z = R.z; } }
      puffs.forEach((p, i) => {
        p.t += dt;
        const k = p.t / 2.4;
        if (k >= 1) { mtx.makeScale(0.0001, 0.0001, 0.0001); smoke.setMatrixAt(i, mtx); return; }
        const sc = (0.22 + k * 0.5) * (1 - k * k * 0.6); // 작게 피어나 둥글게 퍼지다 줄어듦
        mtx.compose(pv.set(p.x - p.t * 1.6, p.y + p.t * 0.9, p.z), q, sv.set(sc, sc, sc));
        smoke.setMatrixAt(i, mtx);
      });
      smoke.instanceMatrix.needsUpdate = true;
    },
    push(pos) {
      const s = trainAt(now()), c = R.marginClient;
      let moved = false;
      for (let n = 0; n < 2; n++) { // 기차 몸체 → 건널목 순서로 확인(겹칠 때가 있어 두 번)
        if (inTrain(s, pos.x, pos.z, c)) { pos.z = pos.z < R.z ? R.z - R.halfD - c - 0.02 : R.z + R.halfD + c + 0.02; moved = true; }
        else if (inBarrier(s, pos.x, pos.z, c)) { pos.z = pos.z < R.z ? R.z - R.barrierDz - c - 0.02 : R.z + R.barrierDz + c + 0.02; moved = true; }
      }
      return moved;
    },
  };
}
