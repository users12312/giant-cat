// 오르기 시작 풀밭(고양이 발치): 풀 무늬 땅 + 시작 자리 둥근 돌길 마당·앞발까지 이어진 돌길 + 마을 소품(덤불·꽃·울타리·가로등·안내 팻말·돌·풀).
// 소품은 블렌더 모델(climb-props.glb 의 cv_*, 단위 m) 을 종류마다 인스턴싱 1번. 내가 11m 넘게 오르면 소품·돌길은 끔(작아서 안 보임).
// 땅·돌길 무늬는 캔버스로 그린 그림(그리기 2번, 삼각형 적음). 자리는 무작위 씨앗 고정(늘 같은 마을).
import * as THREE from 'three';
import { loadClimbProps } from './climbProps';
import { propMat } from './climbProps';
import { START } from '../../shared/climbCourse';

/** update(나의 발 높이): 높이 오르면 소품을 끔 */
export interface ClimbGround { update(myY: number): void; readonly tris: number }

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** 풀 무늬: 연두 바탕 + 옅은 얼룩 + 짧은 풀잎 획 */
function grassTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!, r = rng(3);
  g.fillStyle = '#93c66a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) {
    const x = r() * 256, y = r() * 256, rr = 18 + r() * 40, gr = g.createRadialGradient(x, y, 0, x, y, rr);
    const col = r() < 0.5 ? '120,178,84' : '170,214,120';
    gr.addColorStop(0, `rgba(${col},.45)`); gr.addColorStop(1, `rgba(${col},0)`);
    for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { g.save(); g.translate(dx, dy); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); g.restore(); }
  }
  g.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const x = r() * 256, y = r() * 256, h = 3 + r() * 4;
    g.strokeStyle = r() < 0.5 ? 'rgba(96,158,70,.55)' : 'rgba(190,226,140,.6)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y - h); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/** 둥근 돌길: 따뜻한 회색·베이지 돌 + 어두운 틈 + 윗면 빛 */
function cobbleTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!, r = rng(11);
  g.fillStyle = '#b9a58a'; g.fillRect(0, 0, 256, 256);
  const N = 9, cell = 256 / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5 + (j % 2) * 0.5) * cell + (r() - 0.5) * 5, y = (j + 0.5) * cell + (r() - 0.5) * 5;
    const w = cell * (0.4 + r() * 0.07), h = cell * (0.38 + r() * 0.07), a = (r() - 0.5) * 0.5;
    const tone = ['#e9dcc6', '#ddd0bb', '#f1e6d2', '#d6c7ae', '#e4d3bf'][Math.floor(r() * 5)];
    for (const dx of [-256, 0, 256]) {
      g.save(); g.translate(x + dx, y); g.rotate(a);
      g.fillStyle = 'rgba(110,90,66,.35)'; g.beginPath(); g.ellipse(1.5, 2, w, h, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = tone; g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-w * 0.25, -h * 0.3, w * 0.45, h * 0.3, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/** 돌길 모양(땅 위 납작한 판): 시작 마당(원) + 앞발까지 둥근 끝 길. 가장자리는 조금 울퉁불퉁 */
function pathGeo(ax: number, az: number, bx: number, bz: number, w: number, plaza: number) {
  const s = new THREE.Shape(), r = rng(5), N = 40;
  // 마당 원(시작) — 길 쪽 이음은 원 둘레에서 바로 이어짐
  const ang = Math.atan2(bz - az, bx - ax);
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= N; i++) {
    const a = ang + 0.32 + (i / N) * (Math.PI * 2 - 0.64), rr = plaza * (1 + (r() - 0.5) * 0.06);
    pts.push(new THREE.Vector2(ax + Math.cos(a) * rr, -(az + Math.sin(a) * rr)));
  }
  const nx = -Math.sin(ang), nz = Math.cos(ang), L = Math.hypot(bx - ax, bz - az);
  for (let i = 0; i <= 8; i++) { const k = 1 - i / 8, d = plaza * 0.8 + (L - plaza * 0.8) * k; const ww = w * (1 + (r() - 0.5) * 0.12); pts.unshift(new THREE.Vector2(ax + Math.cos(ang) * d - nx * ww, -(az + Math.sin(ang) * d - nz * ww))); pts.push(new THREE.Vector2(ax + Math.cos(ang) * d + nx * ww, -(az + Math.sin(ang) * d + nz * ww))); }
  s.setFromPoints(pts);
  const g = new THREE.ShapeGeometry(s, 2);
  g.rotateX(-Math.PI / 2); // 모양 (x, -z) → 땅 (x, 0, z), 윗면이 위를 봄
  const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3.2, p.getZ(i) / 3.2);
  return g;
}

export async function createClimbGround(scene: THREE.Scene, phone: boolean): Promise<ClimbGround> {
  let tris = 0;
  // 풀밭(시작 둘레 반지름 130m, 바깥은 climbSky 의 큰 땅)
  const gt = grassTex(); gt.repeat.set(40, 40);
  const grass = new THREE.Mesh(new THREE.CircleGeometry(130, 40).rotateX(-Math.PI / 2).translate(0, 0.02, 0), new THREE.MeshLambertMaterial({ map: gt }));
  grass.receiveShadow = !phone; scene.add(grass); tris += 40;
  // 돌길: 시작 마당 → 왼 앞발 앞(첫 발판 아래)
  const ct = cobbleTex();
  const path = new THREE.Mesh(pathGeo(START[0], START[2], 9.2, 26.5, 1.9, 4.6), new THREE.MeshLambertMaterial({ map: ct, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  path.position.y = 0.04; path.receiveShadow = !phone; scene.add(path); tris += (path.geometry.index?.count ?? 0) / 3;

  // 소품
  const geo = await loadClimbProps();
  const mat = propMat();
  const r = rng(21), Y = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const cx = START[0], cz = START[2];
  /** 고양이 발·첫 발판·돌길을 피하는 자리인가 */
  const free = (x: number, z: number, pad: number) => {
    if (Math.hypot(x - cx, z - cz) < 5.4 + pad) return false; // 시작 마당
    if (x > -12 && x < 14 && z > -30 && z < 27 + pad) return false; // 고양이 발·다리 밑
    const ax = cx, az = cz, bx = 9.2, bz = 26.5, L = Math.hypot(bx - ax, bz - az), t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (L * L)));
    return Math.hypot(x - (ax + (bx - ax) * t), z - (az + (bz - az) * t)) > 2.6 + pad; // 돌길
  };
  const place: Record<string, { x: number; z: number; a: number; k: number }[]> = { cv_bush: [], cv_flowers: [], cv_fence: [], cv_lamp: [], cv_sign: [], cv_rock: [], cv_grass: [] };
  // 울타리: 시작 마당 뒤(바깥쪽) 반원
  const back = Math.atan2(cx - 9.2, cz - 26.5); // 마당에서 고양이 반대쪽
  for (let i = -2; i <= 2; i++) { const a = back + i * 0.36, R = 8.2; place.cv_fence.push({ x: cx + Math.sin(a) * R, z: cz + Math.cos(a) * R, a: a + Math.PI / 2, k: 1 }); }
  // 가로등 둘(마당 양옆), 안내 팻말(길 옆, 화살이 고양이 쪽)
  const fwd = Math.atan2(9.2 - cx, 26.5 - cz), side = fwd + Math.PI / 2;
  place.cv_lamp.push({ x: cx + Math.sin(side) * 5.4, z: cz + Math.cos(side) * 5.4, a: 0, k: 1 }, { x: cx - Math.sin(side) * 5.4, z: cz - Math.cos(side) * 5.4, a: 0, k: 1 });
  place.cv_sign.push({ x: cx + Math.sin(fwd) * 6 + Math.sin(side) * 2.8, z: cz + Math.cos(fwd) * 6 + Math.cos(side) * 2.8, a: fwd - Math.PI / 2, k: 1.1 });
  const scatter = (name: string, n: number, rMin: number, rMax: number, kMin: number, kMax: number, pad: number) => {
    for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
      const a = r() * Math.PI * 2, d = rMin + r() * (rMax - rMin), x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
      if (!free(x, z, pad)) continue;
      place[name].push({ x, z, a: r() * Math.PI * 2, k: kMin + r() * (kMax - kMin) }); i++;
    }
  };
  scatter('cv_bush', phone ? 5 : 8, 7, 22, 0.9, 1.4, 1.2);
  scatter('cv_flowers', phone ? 7 : 12, 5.6, 16, 0.9, 1.3, 0.4);
  scatter('cv_rock', 5, 6, 20, 0.7, 1.4, 0.6);
  scatter('cv_grass', phone ? 50 : 90, 5.4, 26, 1.2, 2.2, 0.1);
  const props: THREE.InstancedMesh[] = [];
  for (const [name, list] of Object.entries(place)) {
    const g = geo.get(name); if (!g || !list.length) continue;
    const m = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((o, i) => m.setMatrixAt(i, m4.compose(p.set(o.x, 0, o.z), q.setFromAxisAngle(Y, o.a), s.setScalar(o.k))));
    m.castShadow = !phone && name !== 'cv_grass'; m.receiveShadow = false;
    scene.add(m); props.push(m); tris += list.length * (g.index ? g.index.count : g.attributes.position.count) / 3;
  }
  let shown = true;
  return {
    get tris() { return shown ? tris : 0; },
    update(myY) {
      const on = myY < 11; // 높이 오르면 발밑 소품은 작아서 안 보임 → 끔(삼각형 아끼기). 여는 장면(카메라만 높음)에서는 보임
      if (on !== shown) { shown = on; for (const m of props) m.visible = on; path.visible = on; }
    },
  };
}
