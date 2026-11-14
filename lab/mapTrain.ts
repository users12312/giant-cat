// 마을 둘레 고리를 한 바퀴 도는 기차(lasttrain.kr): 2분마다 서쪽 산 속 터널에서 나와 약 47초에 한 바퀴 돌고 다시 산으로 들어간다.
// 위치는 시계로만(shared/train.ts) → 서버 부하 0, 모두 같은 기차. 칸 5개는 뼈 하나씩이라 곡선을 따라 꺾인다(그리기 2번 그대로).
// 건널목 2곳(남쪽 큰길·광산 입구 앞): 오기 3초 전부터 경보등 깜빡 + 바닥 경보빛 + 차단기 내려옴. 소리는 없다(눈으로만 알림).
// 막힘: 선로 띠는 늘 벽, 닫힌 건널목도 벽(shared/train.ts trainPush). 서버도 같은 시계로 이동을 검사한다(trainMoveOk).
// 시험: ?train=now (곧 출발) · ?train=33 (주기 안 33초 = 광산 건널목 경보 직전). 혼자 모드에서만.
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { trainAt, trainPush, pathAt, crossingAt, CROSSINGS, PORTAL_IN } from '../shared/train';
import { buildTrain, CARS } from '../src/world/train/trainModel';
import { buildTrack, crossingPosts, LAMP_Y } from '../src/world/train/trainTrack';
import { solidMat, Kit, M, rng, box } from '../src/world/shops/kit';

const R = RULES.train;

export interface TrainView {
  /** 매 프레임: 기차 칸·차단기·경보등·바닥 경보빛·연기. hide = 이 원(거대 냥님 몸) 안에 든 칸은 숨김 */
  update(dt: number, hide?: { x: number; z: number; r: number }): void;
  /** 선로 띠·닫힌 건널목 안이면 지금 쪽으로 밀어냄, 선로 너머는 건널목 앞에서만. 바뀌었으면 true */
  push(pos: THREE.Vector3): boolean;
  /** 기차 시계(ms). 혼자 모드 NPC 가 건널목에서 기다릴 때 쓴다 */
  now(): number;
}

/** 기차가 꺼졌을 때(RULES.train.on = false, 한 맵 대결): 선로·기차·건널목·차단기를 만들지도 그리지도 않고, 막힘도 없다 */
const trainOff = (now: () => number): TrainView => ({ now, update() { /* 없음 */ }, push: () => false });

export function createTrain(scene: THREE.Scene, renderer: THREE.WebGLRenderer, now: () => number): TrainView {
  if (!R.on) return trainOff(now);
  renderer.localClippingEnabled = true;
  // 산 속(서쪽 산 밑단 너머 이면서 들어가는 입구 면 너머)만 잘라서 숨김. 두 면을 다 넘은 곳만 자른다(clipIntersection)
  const P = PORTAL_IN;
  const planes = [new THREE.Plane(new THREE.Vector3(1, 0, 0), -R.ridgeX), new THREE.Plane(new THREE.Vector3(-P.hx, 0, -P.hz), P.hx * P.x + P.hz * P.z)];
  const clip = <T extends THREE.Material>(m: T) => { m.clippingPlanes = planes; m.clipIntersection = true; return m; };

  // 정지: 고리 선로·건널목 판자·기둥·터널 입구 + 침목
  scene.add(buildTrack());

  // 기차: 칸마다 뼈 하나(뼈 자리 = 앞뒤 바퀴 가운데). 몸체·창문 두 메시가 같은 뼈대를 쓴다
  const m = buildTrain();
  const rig = new THREE.Group(); rig.name = 'train'; rig.visible = false;
  const bones = CARS.map(() => new THREE.Bone());
  rig.add(...bones);
  const mids = CARS.map((c) => (c.a + c.b) / 2);
  const skel = new THREE.Skeleton(bones, mids.map((x) => new THREE.Matrix4().makeTranslation(-x, 0, 0)));
  // 화면 밖이면 안 그림: 공(trainBall)을 매 프레임 칸 자리로 옮겨 둔다(뼈 모델은 스스로 공을 못 맞춤)
  const trainBall = new THREE.Sphere(new THREE.Vector3(), 22);
  for (const mesh of [new THREE.SkinnedMesh(m.solid, clip(solidMat())), new THREE.SkinnedMesh(m.glow, clip(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })))]) {
    mesh.boundingSphere = trainBall; rig.add(mesh); mesh.bind(skel, new THREE.Matrix4());
  }
  scene.add(rig);

  // 차단기 팔(인스턴싱 1번): 기둥 위(높이 0.95)에서 위아래로 도는 빨강·하양 줄무늬 막대. 길이는 건널목 폭에 맞춰 늘림
  const posts = CROSSINGS.flatMap((c, ci) => crossingPosts(c).map((p) => ({ ...p, ci })));
  const ARM = R.roadHalfW * 2 + 0.6, ak = new Kit(rng(51), 0);
  const nSeg = Math.round(ARM / 0.65), segL = ARM / nSeg; // 토막을 이어 줄무늬(한 덩어리 상자는 색이 번짐)
  for (let i = 0; i < nSeg; i++) ak.add(box(segL, 0.4, 0.32), i % 2 ? 0xd9473b : 0xfffaf0, M([segL * (i + 0.5), 0, 0]), 0);
  const arms = new THREE.InstancedMesh(ak.build(), solidMat(), posts.length); arms.name = 'train-arms';
  scene.add(arms);
  // 경보등(인스턴싱 1번, 기둥마다 둘이 번갈아): 켜진 빨강 / 꺼진 짙은 빨강
  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 7, 5), new THREE.MeshBasicMaterial({ toneMapped: false }), posts.length * 2);
  lamps.name = 'train-lamps';
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), zAx = new THREE.Vector3(0, 0, 1);
  const ON = new THREE.Color(0xff3b2e), OFF = new THREE.Color(0x3a1010), col = new THREE.Color();
  posts.forEach((p, i) => {
    for (const s of [0, 1]) {
      const o = s ? 0.34 : -0.34;
      lamps.setMatrixAt(i * 2 + s, mtx.makeTranslation(p.x + p.tx * o, LAMP_Y, p.z + p.tz * o));
      lamps.setColorAt(i * 2 + s, OFF);
    }
  });
  scene.add(lamps);
  // 바닥 경보빛(인스턴싱 1번, 건널목마다 하나): 닫히는 동안 차단기 사이 바닥이 붉게 깜빡(더하기 섞기, 꺼지면 검정 = 안 보임)
  const alarmMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const alarm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), alarmMat, CROSSINGS.length);
  alarm.name = 'train-alarm'; alarm.renderOrder = 2;
  CROSSINGS.forEach((c, i) => {
    alarm.setMatrixAt(i, mtx.compose(pv.set(c.x, 0.32, c.z), q.setFromAxisAngle(up, Math.atan2(-c.hz, c.hx)), sv.set(c.w + 0.4, 1, R.barrierDz * 2)));
    alarm.setColorAt(i, col.setRGB(0, 0, 0));
  });
  scene.add(alarm);
  // 화면 밖이면 안 그림: 팔·등·바닥빛은 건널목 두 곳을 다 덮는 공 하나로 판단(팔이 내려와도 들어가게 넉넉히)
  const cs = new THREE.Box3().setFromPoints(CROSSINGS.map((c) => new THREE.Vector3(c.x, 0, c.z))).getBoundingSphere(new THREE.Sphere());
  cs.radius += 12;
  for (const o of [arms, lamps, alarm]) o.boundingSphere = cs.clone();

  // 연기: 작은 공 10개를 돌려 씀. 굴뚝에서 나와 위로·뒤로 퍼지며 사라짐(산 속은 같이 잘림)
  const NS = 10, smokeMat = clip(new THREE.MeshBasicMaterial({ color: 0xf4f0ea, transparent: true, opacity: 0.85, depthWrite: false }));
  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), smokeMat, NS); smoke.name = 'train-smoke';
  const smokeBall = new THREE.Sphere(new THREE.Vector3(), 34); smoke.boundingSphere = smokeBall; // 기차 공보다 넉넉히(뒤로 흘러간 연기)
  const puffs = Array.from({ length: NS }, () => ({ t: 9, x: 0, y: 0, z: 0, vx: 0, vz: 0 }));
  scene.add(smoke);
  let puffAt = 0, puffI = 0;
  const pa = { x: 0, z: 0, hx: 1, hz: 0 }, pb = { x: 0, z: 0, hx: 1, hz: 0 };
  const chim = m.chimneyX - mids[0]; // 굴뚝: 기관차 뼈 기준 앞쪽 거리

  return {
    now,
    update(dt, hide) {
      const s = trainAt(now()), tt = performance.now() / 1000;
      rig.visible = s.running;
      let dirX = 1, dirZ = 0;
      if (s.running) {
        CARS.forEach((c, i) => {
          pathAt(s.head + c.a, pa); pathAt(s.head + c.b, pb);
          const dx = pa.x - pb.x, dz = pa.z - pb.z, l = Math.hypot(dx, dz) || 1, b = bones[i];
          b.position.set((pa.x + pb.x) / 2, 0, (pa.z + pb.z) / 2);
          b.rotation.set(0, Math.atan2(-dz, dx), 0);
          b.scale.setScalar(hide && Math.hypot(b.position.x - hide.x, b.position.z - hide.z) < hide.r + 3 ? 1e-4 : 1); // 거대 냥님 몸을 뚫고 지나가 보이면 그 칸만 숨김
          if (i === 0) { dirX = dx / l; dirZ = dz / l; }
        });
        trainBall.center.copy(bones[2].position); smokeBall.center.copy(bones[2].position); // 가운데 칸
      }
      // 건널목: 차단기(올림 약 83도 → 수평) · 경보등(번갈아 깜빡) · 바닥 경보빛
      CROSSINGS.forEach((c, ci) => {
        const st = crossingAt(s.t, c), blink = Math.floor(tt * 2.2) % 2;
        alarm.setColorAt(ci, st.alarm ? col.setRGB(0.55 + 0.35 * blink, 0.05, 0.03).multiplyScalar(0.55) : col.setRGB(0, 0, 0));
        posts.forEach((p, i) => {
          if (p.ci !== ci) return;
          q.setFromAxisAngle(up, Math.atan2(-p.az, p.ax)).multiply(q2.setFromAxisAngle(zAx, (1 - st.barrier) * 1.45));
          arms.setMatrixAt(i, mtx.compose(pv.set(p.x, 0.95, p.z), q, sv.set(p.len / ARM, 1, 1)));
          for (const k of [0, 1]) lamps.setColorAt(i * 2 + k, st.alarm && st.barrier > 0.05 && (blink + k) % 2 === 0 ? ON : OFF);
        });
      });
      arms.instanceMatrix.needsUpdate = true;
      lamps.instanceColor!.needsUpdate = true; alarm.instanceColor!.needsUpdate = true;
      // 연기(굴뚝 = 기관차 뼈 자리 + 앞 방향 × chim)
      if (s.running && bones[0].scale.x > 0.5) { // 기관차가 숨었으면(거대 냥님 몸 속) 연기도 안 냄
        puffAt -= dt;
        if (puffAt <= 0) {
          puffAt = 0.22;
          const b = bones[0].position, p = puffs[puffI++ % NS];
          p.t = 0; p.x = b.x + dirX * chim; p.y = m.chimneyY; p.z = b.z + dirZ * chim; p.vx = -dirX * 1.6; p.vz = -dirZ * 1.6;
        }
      }
      puffs.forEach((p, i) => {
        p.t += dt;
        const k = p.t / 2.4;
        if (k >= 1) { mtx.makeScale(0.0001, 0.0001, 0.0001); smoke.setMatrixAt(i, mtx); return; }
        const sc = (0.22 + k * 0.5) * (1 - k * k * 0.6); // 작게 피어나 둥글게 퍼지다 줄어듦
        mtx.compose(pv.set(p.x + p.vx * p.t, p.y + p.t * 0.9, p.z + p.vz * p.t), q.identity(), sv.set(sc, sc, sc));
        smoke.setMatrixAt(i, mtx);
      });
      smoke.instanceMatrix.needsUpdate = true;
      smoke.visible = s.running || puffs.some((p) => p.t < 2.4); // 쉬는 동안은 안 그림
    },
    push(pos) { return trainPush(now(), pos); },
  };
}
