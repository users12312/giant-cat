// 오르기 발판 모양(InstancedMesh, 종류마다 그리기 1번): 블렌더로 만든 점토 모델(public/models/climb-props.glb, climbProps.ts) —
// 털 뭉치 방석 · 발바닥 방석 · 리본 · 털실 공 · 구름 · 방울 · 목줄 마디 · 수염 그네 · 깃발 방석(+깃발) · 귀끝 별 · 선물 털실.
// 크기 1 = 발판 반지름, 윗면 y = 0, 바깥(털 밖) = +z. 다음에 갈 발판은 둘레가 노랗게 숨 쉬듯 빛남(같은 모양을 부풀려 가장자리만 더함).
// 먼 발판(MID 밖)은 같은 모델을 아주 가볍게 줄인 단계(cp_*_far, 약 64 삼각형: 실루엣·색 그대로 — 예전 둥근 판은 육각 접시처럼 보였다),
// 카메라 코앞 발판은 숨김(화면을 가리지 않게). 내려앉으면 찌그러졌다 돌아옴.
// 깃발 방석이 털에서 뜬 곳(꼬리 뿌리)은 받침 털 기둥(cp_seat)을 털까지 세움(모양만, 충돌 그대로).
// 깃발: 막대·깃 따로(깃만 색: 안 닿음 산호 · 닿음 금빛) + 닿은 깃발과 아직 안 먹은 선물 위 반짝 빛(점 하나, 그리기 1).
import * as THREE from 'three';
import { ALL as HOLDS, restWorld, type HoldKind } from '../../shared/climbCourse';
import type { ClimbCat } from './climbCat';
import { loadClimbProps, propMat, type PropName } from './climbProps';

const NEAR = 16, HI_MAX = 4, MID = 25, FAR = 72, FLAG_FAR = 34; // 카메라에서 NEAR 안의 가까운 HI_MAX 개 = 제 모양 · MID 안 = 가벼운 모양(약 180 삼각형) · FAR 안 = 먼 단계(약 64) · 그 밖 = 안 그림
const PROP: Record<HoldKind, PropName> = {
  tuft: 'cp_tuft', paw: 'cp_paw', ribbon: 'cp_ribbon', yarn: 'cp_yarn', cloud: 'cp_cloud', bell: 'cp_bell', collar: 'cp_collar',
  whisker: 'cp_whisker', rest: 'cp_rest', star: 'cp_star', gift: 'cp_gift',
};
const GLOW: Partial<Record<HoldKind, number>> = { bell: 0.12, star: 0.3, gift: 0.22 };
// 받침 털 기둥(화면 모양만): 기둥 윗면 = 방석 윗면 아래 SEAT_TOP×반지름(방석 속) · 방석 바닥 = CUSH_BOTTOM×반지름 · 틈이 SEAT_GAP_MIN m 넘을 때만 · 털 속으로 SEAT_SINK m
const SEAT_TOP = 0.4, CUSH_BOTTOM = 0.62, SEAT_GAP_MIN = 0.15, SEAT_GAP_MAX = 1.5, SEAT_SINK = 0.35;

export interface ClimbHolds {
  /** 매 프레임: 카메라 자리 · 다음 발판 번호(-1 없음) · 닿은 깃발 번호들 · 먹은 선물 · 시각 */
  update(cam: THREE.Vector3, next: number, reached: ReadonlySet<number>, gifts: ReadonlySet<number>, t: number, dt: number): void;
  /** 발판 i 에 내려앉음: 찌그러짐 */
  bump(i: number, k?: number): void;
  readonly tris: number;
}

/** 빛 점(깃발·선물 위 반짝): 가운데가 밝은 둥근 그림 */
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,250,220,.9)'); gr.addColorStop(0.3, 'rgba(255,224,130,.5)'); gr.addColorStop(1, 'rgba(255,200,80,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** 다음 발판 빛 테: 같은 모양을 법선 방향으로 조금 부풀리고, 가장자리(화면에 비스듬한 면)만 밝게 더함 → 둘레가 부드럽게 빛남 */
function outlineMat() {
  const u = { uW: { value: 0.09 }, uA: { value: 0.8 }, uC: { value: new THREE.Color(0xffd84a) } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uW; varying vec3 vN; varying vec3 vV;
      void main(){ vec3 p = position + normalize(normal) * uW; vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uA; uniform vec3 uC; varying vec3 vN; varying vec3 vV;
      void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); f = smoothstep(0.25, 0.95, f);
        gl_FragColor = vec4(uC * f * uA, 1.0); }`,
  });
  return { m, u };
}

export async function createClimbHolds(scene: THREE.Scene, cc: ClimbCat): Promise<ClimbHolds> {
  const geo = await loadClimbProps();
  const g = (n: string) => { const x = geo.get(n); if (!x) throw new Error('발판 모델 없음 ' + n); return x; };
  const mats = new Map<number, THREE.Material>();
  const matFor = (k: HoldKind) => { const gl = GLOW[k] ?? 0; if (!mats.has(gl)) mats.set(gl, propMat(gl)); return mats.get(gl)!; };
  const byKind = new Map<HoldKind, number[]>();
  HOLDS.forEach((h, i) => { if (!byKind.has(h.kind)) byKind.set(h.kind, []); byKind.get(h.kind)!.push(i); });
  const inst = (geom: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
    const m = new THREE.InstancedMesh(geom, mat, n); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; scene.add(m);
    return { mesh: m, tris: (geom.index ? geom.index.count : geom.attributes.position.count) / 3 };
  };
  const meshes = [...byKind.entries()].map(([k, list]) => ({ kind: k, list, hi: inst(g(PROP[k]), matFor(k), list.length), lo: inst(g(PROP[k] + '_lo'), matFor(k), list.length), far: inst(g(PROP[k] + '_far'), matFor(k), list.length) }));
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
  // 깃발(막대 + 깃, 깃만 색)
  const rests = HOLDS.map((h, i) => (h.kind === 'rest' ? i : -1)).filter((i) => i >= 0);
  const fmat = propMat();
  const poles = new THREE.InstancedMesh(g('cp_flagpole'), fmat, rests.length);
  const cloths = new THREE.InstancedMesh(g('cp_flagcloth'), propMat(), rests.length);
  (cloths.material as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
  for (const m of [poles, cloths]) { m.frustumCulled = false; scene.add(m); }
  const flagTris = ((g('cp_flagpole').index?.count ?? 0) + (g('cp_flagcloth').index?.count ?? 0)) / 3;
  // 받침 털 기둥: 깃발 방석 밑이 털에서 떠 있는 곳(꼬리 뿌리)만, 방석 아래 → 털 속까지. 처음 몇 프레임 뒤 한 번 고양이에 광선을 쏴 틈을 잼(충돌은 그대로)
  const seats = new THREE.InstancedMesh(g('cp_seat'), propMat(), rests.length);
  seats.frustumCulled = false; seats.count = 0; seats.visible = false; scene.add(seats);
  const seatTris = (g('cp_seat').index?.count ?? 0) / 3, seatLen = new Float32Array(rests.length);
  let seatWait = 3;
  const measureSeats = () => {
    const targets: THREE.Object3D[] = [];
    cc.cat.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.visible && !o.userData.whisker) targets.push(o); });
    const ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(), qq = new THREE.Quaternion();
    rests.forEach((i, k) => {
      const h = cc.world.holds[i];
      qq.multiplyQuaternions(cc.holdQuat[i], yawQ[i]);
      d.set(0, -1, 0).applyQuaternion(qq);
      o.set(h.x, h.y, h.z).addScaledVector(d, h.r * SEAT_TOP);
      ray.set(o, d); ray.far = SEAT_GAP_MAX + h.r * (CUSH_BOTTOM - SEAT_TOP); // 틈이 이보다 크면(몸 옆으로 튀어나온 방석) 기둥 없음
      const hit = ray.intersectObjects(targets, false)[0];
      const bottom = h.r * (CUSH_BOTTOM - SEAT_TOP); // 기둥 윗면에서 방석 바닥까지
      if (hit && hit.distance - bottom > SEAT_GAP_MIN) seatLen[k] = hit.distance + SEAT_SINK; // 털 속으로 조금 묻음
    });
  };
  // 빛 점(닿은 깃발 · 안 먹은 선물)
  const gifts = HOLDS.map((h, i) => (h.kind === 'gift' ? i : -1)).filter((i) => i >= 0);
  const NG = rests.length + gifts.length, gp = new Float32Array(NG * 3);
  const glowG = new THREE.BufferGeometry();
  glowG.setAttribute('position', new THREE.BufferAttribute(gp, 3));
  const glowM = new THREE.PointsMaterial({ map: glowTex(), size: 2.6, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Points(glowG, glowM); glow.frustumCulled = false; glow.renderOrder = 3; scene.add(glow);
  // 다음 발판 테두리(그 발판의 모양을 그대로 부풀림)
  const ol = outlineMat();
  const outline = new THREE.Mesh(g('cp_tuft'), ol.m); outline.renderOrder = 1; outline.frustumCulled = false; scene.add(outline);
  let olKind: HoldKind | null = null;

  const squash = new Float32Array(HOLDS.length), sqV = new Float32Array(HOLDS.length);
  const dist = new Float32Array(HOLDS.length), order: number[] = [], hiSet = new Uint8Array(HOLDS.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), fq = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0), back = new THREE.Vector3();
  const coral = new THREE.Color(0xff8a7a), gold = new THREE.Color(0xffd34d);
  let tris = 0;
  const matOf = (i: number, out: THREE.Matrix4) => {
    const h = cc.world.holds[i]; p.set(h.x, h.y, h.z);
    q.multiplyQuaternions(cc.holdQuat[i], yawQ[i]);
    const sq = Math.max(-0.45, Math.min(0.45, squash[i]));
    s.set(h.r * (1 - sq * 0.5), h.r * (1 + sq), h.r * (1 - sq * 0.5));
    return out.compose(p, q, s);
  };
  return {
    get tris() { return tris; },
    bump(i, k = 1) { if (i >= 0 && i < HOLDS.length) sqV[i] -= 3.2 * k; },
    update(cam, next, reached, eaten, t, dt) {
      const W = cc.world.holds;
      for (let i = 0; i < HOLDS.length; i++) { // 찌그러짐 용수철
        sqV[i] += (-squash[i] * 160 - sqV[i] * 14) * dt; squash[i] += sqV[i] * dt;
      }
      tris = 0;
      // 제 모양은 가장 가까운 HI_MAX 개(+ 다음 발판)만
      for (let i = 0; i < HOLDS.length; i++) { const h = W[i]; dist[i] = Math.hypot(h.x - cam.x, h.y - cam.y, h.z - cam.z) - h.r; order[i] = i; }
      order.sort((a, b) => dist[a] - dist[b]);
      hiSet.fill(0);
      for (let k = 0, c = 0; k < HOLDS.length && c < HI_MAX; k++) { const i = order[k]; if (dist[i] >= 1.6 && dist[i] < NEAR) { hiSet[i] = 1; c++; } }
      if (next >= 0) hiSet[next] = 1;
      for (const { list, hi, lo, far } of meshes) {
        let n = 0, nl = 0, nf = 0;
        for (const i of list) {
          const dc = dist[i]; // 큰 발판은 조금 더 멀리까지 제 모양
          if (dc < 1.6 && i !== next) continue; // 카메라 코앞: 숨김
          if (dc > FAR) continue;
          matOf(i, m4);
          if (dc > MID && i !== next) { far.mesh.setMatrixAt(nf++, m4); continue; }
          if (!hiSet[i]) { lo.mesh.setMatrixAt(nl++, m4); continue; }
          hi.mesh.setMatrixAt(n++, m4);
        }
        hi.mesh.count = n; hi.mesh.instanceMatrix.needsUpdate = true; tris += n * hi.tris;
        lo.mesh.count = nl; lo.mesh.instanceMatrix.needsUpdate = true; tris += nl * lo.tris;
        far.mesh.count = nf; far.mesh.instanceMatrix.needsUpdate = true; tris += nf * far.tris;
        hi.mesh.visible = n > 0; lo.mesh.visible = nl > 0; far.mesh.visible = nf > 0; // 빈 단계는 그리기 호출도 안 함
      }
      // 깃발: 방석 안쪽(고양이 쪽) 가장자리에 꽂음, 깃은 바람에 살랑
      let ng = 0, nfl = 0;
      rests.forEach((i, k) => {
        const h = W[i];
        if (Math.hypot(h.x - cam.x, h.y - cam.y, h.z - cam.z) > FLAG_FAR) return; // 먼 깃발은 안 그림
        fq.multiplyQuaternions(cc.holdQuat[i], yawQ[i]);
        back.set(0, 0, -h.r * 0.62).applyQuaternion(fq);
        p.set(h.x, h.y - 0.12, h.z).add(back);
        const on = reached.has(i);
        q.setFromAxisAngle(Y, Math.sin(t * 2.2 + k) * 0.22 + 0.6).premultiply(fq);
        const sc = Math.max(1, h.r * 0.55);
        m4.compose(p, q, s.set(sc, sc, sc));
        poles.setMatrixAt(nfl, m4); cloths.setMatrixAt(nfl, m4); cloths.setColorAt(nfl++, on ? gold : coral);
        if (on) gp.set([p.x, p.y + 3 * sc, p.z], ng++ * 3);
      });
      poles.count = cloths.count = nfl;
      if (seatWait > 0 && --seatWait === 0) measureSeats();
      let ns = 0;
      rests.forEach((i, k) => {
        if (!seatLen[k]) return;
        const h = W[i];
        if (Math.hypot(h.x - cam.x, h.y - cam.y, h.z - cam.z) > FAR) return;
        fq.multiplyQuaternions(cc.holdQuat[i], yawQ[i]);
        p.set(0, -h.r * SEAT_TOP, 0).applyQuaternion(fq).add(back.set(h.x, h.y, h.z));
        m4.compose(p, fq, s.set(h.r * 0.62, seatLen[k], h.r * 0.62));
        seats.setMatrixAt(ns++, m4);
      });
      seats.count = ns; seats.visible = ns > 0; seats.instanceMatrix.needsUpdate = true; tris += ns * seatTris;
      poles.instanceMatrix.needsUpdate = true; cloths.instanceMatrix.needsUpdate = true; if (cloths.instanceColor) cloths.instanceColor.needsUpdate = true;
      tris += flagTris * nfl;
      for (const i of gifts) {
        if (eaten.has(i)) continue;
        const h = W[i]; gp.set([h.x, h.y + h.r * 0.9 + Math.sin(t * 2.5) * 0.2, h.z], ng++ * 3);
      }
      glowG.setDrawRange(0, ng); glowG.attributes.position.needsUpdate = true; glowM.size = 2.6 + Math.sin(t * 3) * 0.3; // 숨 쉬듯 반짝
      glow.visible = ng > 0;
      // 다음 발판 테두리
      outline.visible = next >= 0;
      if (next >= 0) {
        const k = HOLDS[next].kind;
        if (k !== olKind) { olKind = k; outline.geometry = g(PROP[k]); }
        matOf(next, outline.matrix); outline.matrixAutoUpdate = false; outline.matrixWorldNeedsUpdate = true;
        ol.u.uW.value = (0.16 + Math.sin(t * 4) * 0.04) / Math.max(0.6, W[next].r);
        ol.u.uA.value = 0.75 + Math.sin(t * 4) * 0.25;
        tris += (outline.geometry.index?.count ?? 0) / 3;
      }
    },
  };
}
