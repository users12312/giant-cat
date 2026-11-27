// 시장 끝 장면(설계 9장·10장): ×5 게이지 가득 → 광장 천창 아래(빛 고리)에 서면 '쑥' ×9 로 커지며 위로 솟아 천창 유리를 뚫음 →
// 카메라가 지붕 위로 올라가 동네를 내려다봄 → 결과 카드. 조작 없음(catPlayer.setGrowing 으로 잠금 · 보이는 몸만 키우고 물리 몸은 그대로).
// 지붕 위에서 볼 것 = 끝 장면 세트(public/models/market-end.glb · market-end-lm.webp · market-end-meta.json, 만들기 ONLY=end sh tools/blender/build_market.sh):
//   시장 지붕 바깥(골함석·채광 판·환기구·물탱크·실외기) + 둘레 동네(상가주택·빌라·기와집, 옥상 살림, 거리·전봇대) 구운 면 + 전깃줄(선) + 먼 아파트(안개 속 상자) + 노을 기운 하늘.
//   처음 받는 양을 늘리지 않게 시장이 뜬 뒤 뒤에서 받음(약 1.3 MB). 끝 장면 동안 입구 밖 판(market_o)은 세트가 대신하고, 카메라가 광장 지붕 위로 오르면 시장 안 물건(인스턴싱)·북쪽 반을 숨김(삼각형·그리기 아낌).
//   세트를 아직 못 받았으면 예전 방식(시장 면 양면 · 처마 덮개 · 땅 판)으로.
// 천창 유리·틀(구운 면의 삼각형)을 숨김. [한 판 더] 면 reset() 으로 모두 되돌림. 숫자 shared/rules/houseMarket.ts end·sky.
// 11-26 엔딩 다시: 솟은 뒤(rules marketEnding.win.hopAt)부터는 endWin(setWin)이 고양이·카메라를 잡음 — 폴짝·한 바퀴·올려다봄·잠·거실 꿈 → 결과 카드. skip() = 누르면 건너뛰기.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RULES } from '../../shared/rules';
import { catScale } from '../../shared/houseScale';
import type { CatPlayer } from '../catmove/catPlayer';
import type { WinEnd } from './endWin';

const E = RULES.houseMarket.end, SK = RULES.houseMarket.sky;
/** 천창 구멍(블렌더 market_build SKY → three) */
const SKY = { x0: 9.8, x1: 16.6, z0: -12.1, z1: -7.1 };
const EAVE_UP = 4.3; // 처마(4.2) 위
const ROOF = 6.3; // 광장 천창 상자 지붕(6.0) 위 — 카메라가 이보다 높으면 시장 안은 천창 구멍으로만 보임

interface EndMeta {
  lm: { file: string; range: number; size: number }; sun: { dir: number[]; color: number[] };
  sky: { top: string; hor: string }; fog: { color: string; near: number; far: number };
  /** 전깃줄 [ax, ay, az, bx, by, bz, 처짐] · 먼 아파트 [x, z, 길이, 깊이, 높이, 돌림] (three 좌표) */
  wires: number[][]; far: number[][];
}
interface EndSet { group: THREE.Group; sky: THREE.Mesh; meta: EndMeta }

let setP: Promise<EndSet | null> | null = null;
/** 끝 장면 세트 받기(한 번만). 실패하면 null → 예전 방식 */
function loadEndSet(base = '/models/') {
  setP ??= (async () => {
    const meta: EndMeta = await (await fetch(base + 'market-end-meta.json')).json();
    const [gltf, lm] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'market-end.glb'), new THREE.TextureLoader().loadAsync(meta.lm.file)]);
    lm.colorSpace = THREE.SRGBColorSpace; lm.channel = 1; lm.flipY = false; lm.anisotropy = 4;
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const std = m.material as THREE.MeshStandardMaterial;
      if (std.map) {
        std.map.anisotropy = 8;
        if (std.name === 'pal') { std.map.magFilter = THREE.NearestFilter; std.map.minFilter = THREE.NearestFilter; std.map.generateMipmaps = false; }
        std.map.needsUpdate = true;
      }
      m.material = new THREE.MeshBasicMaterial({ map: std.map, color: std.color, lightMap: lm, lightMapIntensity: meta.lm.range * Math.PI });
      m.matrixAutoUpdate = false; m.updateMatrix();
    });
    const group = new THREE.Group();
    group.name = 'market_end';
    group.add(gltf.scene, wireLines(meta.wires), farBlocks(meta));
    group.visible = false;
    return { group, sky: endSky(meta), meta };
  })().catch((e) => { console.warn('[market] 끝 장면 세트 못 받음 — 예전 방식', e); return null; });
  return setP;
}

/** 전깃줄: 처진 선(포물선 10 마디)을 선 한 덩어리로(그리기 1번, 삼각형 0) */
function wireLines(ws: number[][]) {
  const p: number[] = [], N = 10;
  for (const [ax, ay, az, bx, by, bz, sag] of ws) {
    for (let i = 0; i < N; i++) {
      for (const t of [i / N, (i + 1) / N]) p.push(ax + (bx - ax) * t, ay + (by - ay) * t - sag * 4 * t * (1 - t), az + (bz - az) * t);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2a2b2f }));
  l.name = 'market_end_wires'; l.frustumCulled = false;
  return l;
}

/** 먼 아파트 단지: 상자(+ 옥상 기계실) — 해 받는 면은 따뜻하게, 그늘 면은 푸르게, 층마다 창 줄(작은 그림 반복), 나머지는 안개가 덮음 */
function farBlocks(meta: EndMeta) {
  const sun = new THREE.Vector3(meta.sun.dir[0], 0, meta.sun.dir[2]).normalize().negate();
  const lit = new THREE.Color('#d8c3ad'), sh = new THREE.Color('#8e9aab'), top = new THREE.Color('#c9c4bd');
  const parts: THREE.BufferGeometry[] = [];
  const add = (x: number, y: number, z: number, l: number, h: number, d: number, yaw: number, win: boolean) => {
    const g = new THREE.BoxGeometry(l, h, d).toNonIndexed();
    const n = g.getAttribute('normal'), uv = g.getAttribute('uv'), col: number[] = [], c = new THREE.Color(), v = new THREE.Vector3();
    for (let i = 0; i < n.count; i++) { // 옆면 uv: 가로 = 창 칸(3.2 m), 세로 = 층(2.8 m) · 윗면은 창 없는 칸(0.9)
      v.fromBufferAttribute(n, i);
      const side = Math.abs(v.y) < 0.5, w = Math.abs(v.x) > 0.5 ? d : l;
      uv.setXY(i, side && win ? uv.getX(i) * w / 3.2 : 0.9, side && win ? uv.getY(i) * h / 2.8 : 0.9);
    }
    g.rotateY(yaw); g.translate(x, y + h / 2, z);
    for (let i = 0; i < n.count; i++) {
      v.fromBufferAttribute(n, i);
      if (v.y > 0.5) c.copy(top); else c.copy(sh).lerp(lit, Math.max(0, v.dot(sun)));
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    parts.push(g);
  };
  for (const [x, z, l, d, h, yaw] of meta.far) {
    add(x, 0, z, l, h, d, yaw, true);
    add(x + Math.cos(yaw) * l * 0.3, h, z - Math.sin(yaw) * l * 0.3, 6, 3.2, 6, yaw, false); // 옥상 기계실
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = 16; // 창 한 칸: 벽 바탕 + 짙은 창(가운데 아래쪽)
  const g = cv.getContext('2d')!;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#9ea3ab'; g.fillRect(2, 4, 12, 7);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true, map: tex }));
  m.name = 'market_end_far';
  return m;
}

/** 노을 기운 오후 하늘(위 파랑 → 지평선 살구빛) + 해 쪽이 더 따뜻한 옅은 구름. 카메라를 따라다님(먼 면에 안 잘리게) */
function endSky(meta: EndMeta) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256;
  const g = cv.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, meta.sky.top); gr.addColorStop(0.3, '#86a9d6'); gr.addColorStop(0.44, '#c9cdd3'); gr.addColorStop(0.5, meta.sky.hor); gr.addColorStop(1, meta.sky.hor); // 가운데(0.5) = 지평선
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 256);
  const sunU = ((Math.atan2(-meta.sun.dir[2], meta.sun.dir[0]) / (Math.PI * 2)) + 1) % 1; // 해가 있는 쪽(구 UV 의 u: x = -cos 2πu, z = sin 2πu)
  for (const off of [-1024, 0, 1024]) { // 해 둘레 따뜻한 빛(그림 양 끝 이음에서 끊기지 않게 셋)
    g.save(); g.translate(sunU * 1024 + off, 112); g.scale(1, 0.12); // 납작한 띠(위로 번지면 하늘 꼭대기에서 세로 줄이 됨)
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 240);
    glow.addColorStop(0, 'rgba(255,214,160,0.55)'); glow.addColorStop(1, 'rgba(255,214,160,0)');
    g.fillStyle = glow; g.fillRect(-240, -240, 480, 480); g.restore();
  }
  const rnd = (s: number) => { const x = Math.sin(s * 127.1) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < 30; i++) { // 옅은 가로 구름(구 그림은 세로가 두 배로 늘어나 보이므로 납작하게 그림)
    const x = rnd(i) * 1024, y = 50 + rnd(i + 50) * 66, r = 26 + rnd(i + 90) * 60;
    const du = Math.min(Math.abs(x / 1024 - sunU), 1 - Math.abs(x / 1024 - sunU));
    const warm = Math.max(0, 1 - du * 4);
    for (const off of [-1024, 0, 1024]) {
      g.save(); g.translate(x + off, y); g.scale(1, 0.16);
      const c = g.createRadialGradient(0, 0, 0, 0, 0, r);
      c.addColorStop(0, `rgba(255,${Math.round(246 - 40 * warm)},${Math.round(238 - 70 * warm)},0.42)`); c.addColorStop(1, 'rgba(255,240,230,0)');
      g.fillStyle = c; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -2; sky.name = 'market_end_sky'; sky.frustumCulled = false; sky.visible = false;
  return sky;
}

/** daylight = 지붕 위 밝은 빛(환경맵)을 고양이에 입힘(끝 장면 시작 때 한 번 찍음) · restoreEnv = 되돌림 */
export function createMarketEnd(o: { player: CatPlayer; camera: THREE.PerspectiveCamera; scene: THREE.Scene; market: THREE.Object3D; burst(): void; done(): void;
  daylight(at: THREE.Vector3): void; restoreEnv(): void }) {
  const { player: p, camera } = o;
  // 천창 아래 빛 고리(×5 가득일 때만)
  const cx = (SK.x0 + SK.x1) / 2, cz = (SK.z0 + SK.z1) / 2;
  const ring = new THREE.Mesh(new THREE.RingGeometry(SK.ring * 0.62, SK.ring, 48), new THREE.MeshBasicMaterial({ color: 0xffe38a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(cx, 0.012, cz); ring.visible = false; ring.renderOrder = 4;
  o.scene.add(ring);
  // 끝 장면 세트: 시장이 뜨고 조금 뒤에 뒤에서 받음(처음 화면을 늦추지 않게)
  let set: EndSet | null = null, outside = false;
  setTimeout(() => void loadEndSet().then((r) => {
    set = r; if (!r) return;
    o.scene.add(r.group, r.sky);
    // 받자마자 두 화면만 켜서 그림 준비(셰이더 만들기)를 미리 끝냄 — 끝 장면 첫 화면이 멈칫하면 연출 시간이 밀림. 시장 안에선 지붕·벽에 가려 안 보임
    r.group.traverse((m) => { m.frustumCulled = false; });
    r.group.visible = true;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      r.group.traverse((m) => { if (m.name !== 'market_end_wires') m.frustumCulled = true; }); // 준비 끝: 화면 밖 동네는 다시 안 그림(엔딩 2차 — 끄고 두면 동네 전체를 늘 그림)
      if (!on) r.group.visible = false;
    }));
  }), 2500);
  // insideObs = 지붕 위로 오르며 숨긴 광장 물건(꿈 엔딩 '내려다보기' 컷에서 잠깐 다시 보임 — 북쪽 반·지붕 판은 그 컷에도 안 보여 계속 숨김)
  // junk = 빅캣 부서진 조각(늘 그리는 덩어리): 지붕 위에선 숨기고 내려다보기 컷에서만 보임 · 되돌리기는 빅캣 reset 이 함(여기선 안 켬)
  const hidden: THREE.Object3D[] = [], insideObs: THREE.Object3D[] = [], junk: THREE.Object3D[] = [];
  const hide = (ob: THREE.Object3D | undefined, keep?: THREE.Object3D[]) => { if (ob && ob.visible) { ob.visible = false; hidden.push(ob); keep?.push(ob); } };
  let win: WinEnd | null = null; // 이김 엔딩 뒷부분(endWin: 폴짝·한 바퀴·올려다봄·잠·꿈) — 없으면 예전처럼 card 초 뒤 결과 카드
  // (세트가 없을 때) 지붕 위에서 볼 땅(시장 둘레 넓은 판, 끝 장면에만)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshBasicMaterial({ color: 0x8d8a82 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(17, -0.06, -15); ground.visible = false;
  o.scene.add(ground);
  // 처마 높이 지붕 덮개(위를 봄): 시장 둘레(0~34 × -30~0)에서 광장 상자(9~20 × -14.4~-6.6)만 뚫음 — 위에서 점포 속이 들여다보이지 않게
  const capMat = new THREE.MeshBasicMaterial({ color: 0x8f8a80 });
  const cap = new THREE.Group(); cap.visible = false;
  for (const [x0, x1, z0, z1] of [[0, 34, -30, -14.4], [0, 34, -6.6, 0], [0, 9, -14.4, -6.6], [20, 34, -14.4, -6.6]]) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), capMat);
    q.rotation.x = -Math.PI / 2; q.position.set((x0 + x1) / 2, 4.215, (z0 + z1) / 2);
    cap.add(q);
  }
  o.scene.add(cap);
  // 천창 틀(구운 면 안의 쇠 살): 끝 장면 동안 그 삼각형을 접어 숨김(되돌릴 수 있게 원래 번호를 적어 둠)
  const undo: { idx: THREE.BufferAttribute; t: number; b: number; c: number }[] = [];
  function hideFrame() {
    const v = new THREE.Vector3(), m0 = -0.1; // 살은 구멍 끝에서 끝까지(가장자리 둘레 턱은 6.35 까지라 남음)
    o.market.updateMatrixWorld(true);
    o.market.traverse((m) => {
      const mesh = m as THREE.Mesh; if (!mesh.isMesh || !mesh.geometry.index || mesh.renderOrder === 3) return;
      const pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.index as THREE.BufferAttribute;
      const inside = (i: number) => { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); return v.x > SKY.x0 + m0 && v.x < SKY.x1 - m0 && v.z > SKY.z0 + m0 && v.z < SKY.z1 - m0 && v.y > 5.9 && v.y < 6.3; };
      let changed = false;
      for (let t = 0; t < idx.count; t += 3) {
        const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
        if (inside(a) && inside(b) && inside(c)) { undo.push({ idx, t, b, c }); idx.setX(t + 1, a); idx.setX(t + 2, a); changed = true; }
      }
      if (changed) idx.needsUpdate = true;
    });
  }
  const glass: THREE.Object3D[] = [];
  o.market.traverse((m) => { if ((m as THREE.Mesh).isMesh && m.renderOrder === 3) glass.push(m); });
  const sides = new Map<THREE.Material, THREE.Side>();
  let fog0: THREE.Fog | THREE.FogExp2 | null = null, yaw0 = 0;
  let on = false, t = 0, k0 = 1, clock = 0, burst = false, carded = false;
  const from = new THREE.Vector3(), fromLook = new THREE.Vector3(), start = new THREE.Vector3(), tmp = new THREE.Vector3(), look = new THREE.Vector3();
  const ease = (u: number) => u * u * (3 - 2 * u);

  function begin() {
    if (on) return;
    on = true; t = 0; burst = false; carded = false; k0 = catScale();
    const s = p.state;
    start.set(s.x, s.ground, s.z);
    from.copy(camera.position);
    camera.getWorldDirection(fromLook); fromLook.multiplyScalar(4).add(camera.position);
    ring.visible = false; outside = false;
    fog0 = o.scene.fog;
    if (set) { // 세트: 지붕 바깥·동네·하늘. 입구 밖 판(market_o)과 시장 하늘은 세트가 대신함
      set.group.visible = true; set.sky.visible = true; set.sky.position.copy(camera.position); // (빛 탐침을 찍는 동안만 켬 — 카메라가 처마 위로 오르면 다시 켬)
      o.market.traverse((m) => { if (m.name === 'sky') hide(m); });
      o.scene.fog = new THREE.Fog(set.meta.fog.color, set.meta.fog.near, set.meta.fog.far); // 먼 동네·아파트가 노을빛 안개에 묻히게
    } else { // 예전 방식: 시장 면 양면 · 처마 덮개 · 땅 판
      o.market.traverse((m) => {
        const mm = (m as THREE.Mesh).material as THREE.Material | undefined;
        if ((m as THREE.Mesh).isMesh && mm && !sides.has(mm)) { sides.set(mm, mm.side); mm.side = THREE.DoubleSide; mm.needsUpdate = true; }
      });
      ground.visible = true; cap.visible = true;
      o.scene.fog = new THREE.Fog(0xdfe8ee, 35, 150);
    }
    o.daylight(new THREE.Vector3(cx, 9, cz + 3)); // 지붕 위에서 본 하늘·지붕 빛 → 고양이가 밖에서 밝게
    if (set) set.group.visible = false; // 시장 안에 있는 동안은 안 그림(삼각형 아낌)
    yaw0 = s.yaw;
    p.setFadeLock(true); // 엔딩(솟기·지붕·꿈) 동안 몸은 늘 불투명(카메라가 가까웠던 채로 시작해도 — 11-27 반투명 엔딩)
    win?.begin();
  }
  function breakGlass() { if (burst) return; burst = true; for (const g of glass) g.visible = false; hideFrame(); }

  return {
    get active() { return on; },
    /** 매 화면(조작 뒤): 빛 고리 · 끝 장면이면 몸·카메라를 옮김 */
    update(dt: number, ready: boolean) {
      clock += dt;
      ring.visible = ready && !on;
      if (ring.visible) (ring.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.3 * Math.sin(clock * 3);
      if (!on) return;
      t += dt;
      const s = p.state;
      if (!win?.update(dt, t)) { // 솟기(이김 엔딩 뒷부분이 카메라·고양이를 잡기 전까지)
        // 1) 천창 가운데로 미끄러지며 ×scale 로 쑥
        const ug = Math.min(1, t / E.grow), eg = ease(ug);
        s.x = start.x + (cx - start.x) * eg; s.z = start.z + (cz - start.z) * eg;
        const kv = Math.pow(E.scale / k0, eg); // 보이는 배율(지금 배율의 몇 배)
        const sq = 1 + 0.1 * Math.sin(Math.PI * 3 * ug) * (1 - ug);
        p.setGrowing(true, kv, sq);
        // 2) 위로 솟아 유리를 뚫음
        const ur = Math.max(0, Math.min(1, (t - E.grow) / E.riseSecs)), er = 1 - Math.pow(1 - ur, 3);
        if (ur > 0 && !burst) { breakGlass(); o.burst(); }
        p.cat.root.position.set(s.x, s.ground + E.rise * er, s.z);
        // 3) 카메라: 지금 자리 → 지붕 위(뒤쪽 위에서 내려다봄)
        const uc = Math.min(1, t / E.camSecs), ec = ease(uc);
        const a = yaw0 + 0.6; // 고양이 얼굴 앞 비스듬히(몸은 돌리지 않음 — 커지는 동안 돌리면 등뼈 돌림이 쌓임)
        const tall = camera.aspect < 1, back = E.camBack * (tall ? 1.55 : 1); // 세로 화면: 가로가 좁아 얼굴이 잘림 → 더 멀리·조금 위에서, 보는 점을 머리 쪽으로
        tmp.set(cx + Math.sin(a) * back, E.camUp + (tall ? 1.6 : 0), cz + Math.cos(a) * back);
        camera.position.lerpVectors(from, tmp, ec);
        look.set(cx + (tall ? Math.sin(yaw0) * 1.1 : 0), s.ground + E.rise * er + E.look - (tall ? 1.3 : 0), cz + (tall ? Math.cos(yaw0) * 1.1 : 0));
        tmp.lerpVectors(fromLook, look, ec);
        camera.lookAt(tmp);
      }
      if (camera.far < 300 && !win?.dreaming) { camera.far = 400; camera.updateProjectionMatrix(); }
      if (set) {
        set.sky.position.copy(camera.position);
        if (!outside && !set.group.visible && camera.position.y > EAVE_UP) { // (지붕 위로 나간 뒤엔 showInside 가 켜고 끔) // 처마 위로 오름: 세트를 켜고 입구 밖 판(market_o)은 세트가 대신함
          set.group.visible = true;
          o.market.traverse((m) => { if (/market_o/.test(m.name)) hide(m); });
        }
        if (!outside && camera.position.y > ROOF) { // 지붕 위로 오름: 시장 안 물건(인스턴싱)·북쪽 반(천창으로 안 보임)은 숨김(삼각형 약 3.3만·그리기 약 30 아낌)
          outside = true;
          for (const c of o.scene.children) if (/^mi_/.test(c.name) || c.name === 'market_props') hide(c, insideObs);
          o.market.traverse((m) => { if (/market_n|market_panels/.test(m.name)) hide(m); });
          for (const c of o.scene.children) if (c.name === 'bigcat_debris' && c.visible) { c.visible = false; junk.push(c); }
        }
      }
      if (!win && !carded && t >= E.card) { carded = true; o.done(); }
    },
    begin,
    /** 이김 엔딩 뒷부분을 붙임(marketPlay — 상인이 만들어진 뒤) */
    setWin(w: WinEnd) { win = w; },
    /** 폴짝부터 고양이를 엔딩이 움직임(marketPlay 가 조작 걸음을 쉼) */
    get ownsCat() { return on && !!win?.ownsCat; },
    /** 천창 구멍 아래 시장 안을 다시 보임/숨김(내려다보기 컷) */
    showInside(show: boolean) {
      for (const ob of insideObs) ob.visible = show;
      for (const ob of junk) ob.visible = show;
      if (set && outside) set.group.visible = !show; // 구멍 속에서 내려다보는 동안 동네는 화면 밖 → 안 그림
    },
    /** 건너뛰기(누르면): 유리는 깬 채로 엔딩 마지막 모습 → 결과 카드 */
    skip() {
      if (!on) return;
      if (!win) { if (!carded) { carded = true; o.done(); } return; }
      breakGlass(); t = Math.max(t, RULES.marketEnding.win.hopAt);
      win.skip();
    },
    /** [한 판 더]: 되돌림 */
    reset() {
      win?.reset();
      on = false; t = 0; insideObs.length = 0; junk.length = 0;
      for (const g of glass) g.visible = true;
      for (const [m, sd] of sides) { m.side = sd; m.needsUpdate = true; }
      sides.clear();
      ground.visible = false; ring.visible = false; cap.visible = false; o.scene.fog = fog0; o.restoreEnv();
      for (const ob of hidden) ob.visible = true;
      hidden.length = 0; outside = false;
      if (set) { set.group.visible = false; set.sky.visible = false; }
      for (const u of undo.reverse()) { u.idx.setX(u.t + 1, u.b); u.idx.setX(u.t + 2, u.c); u.idx.needsUpdate = true; }
      undo.length = 0;
      p.setGrowing(false); p.setFadeLock(false);
    },
    info: () => ({ on, t: +t.toFixed(2), y: +p.cat.root.position.y.toFixed(2), cam: +camera.position.y.toFixed(2), glassHidden: glass.length > 0 && !glass[0].visible, glass: glass.length, set: !!set, outside }),
  };
}
