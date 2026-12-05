// 거실 → 시장 넘어가기(11-26, 설계 docs/시장-설계.md 13장): 현관 탈출 장면(houseEscape → houseOutro, 실제 크기 골목) 뒤에 이어서
//  ① 고양이는 골목 앞쪽으로 계속 뛰어감(아빠 반대쪽) · 카메라는 그 자리에 멈춰 천천히 위로 올라 멀어지는 고양이를 봄(실제 크기 그대로 — 줄이기·키우기 없음)
//  ② 어두워짐 한 번 → 그 어둠 속에서 거실을 치우고(그리기 멈춤·집사·화면 글자·GPU 자원) 같은 화면(renderer·canvas·카메라)에 시장을 띄움(marketBoot)
//  ③ 밝아지며 시장 입구 — 시장 이름 카드·할 일 카드(marketHud) · 거실 결과는 시장 끝 결과 카드에 같이(from).
// 시장 자산은 거실 하는 동안 미리 받음(prefetchMarket: 시장 코드 조각 + 파일을 브라우저 캐시에, 처음 받는 양에 안 들어감).
// 거실만 하고 끝내는 흐름(시간 끝·아빠 항복)은 그대로. `?market=0` 이면 골목 뒤 거실 이김 카드. 숫자 RULES.houseMarket.fromHouse
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { preloadOutro } from './houseOutro';
import type { HouseMeta } from './houseRoom';

const FH = RULES.houseMarket.fromHouse;
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

let pre: Promise<void> | null = null;
/** 시장 자산 미리 받기(한 번만): 시장 코드 조각 → meta → 파일 하나씩(거실 화면과 다투지 않게 차례로).
 *  상한(rules fromHouse.pre): 같은 출처 /models/ 만 · 파일 하나 mb · 합 totalMb · 전체 secs 초 — 넘으면 그만 받음(시장에서 다시 받음) */
export function prefetchMarket() {
  if (!pre) pre = (async () => {
    const P = FH.pre, MB = 1048576;
    const st = { files: 0, bytes: 0, skipped: 0, done: false }; // 시험 손잡이 window.__prefetch
    (window as unknown as { __prefetch: unknown }).__prefetch = st;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), P.secs * 1000);
    try {
      const boot = await import('../market/marketBoot');
      const r = await fetch('/models/market-meta.json', { signal: stop.signal });
      if (!r.ok) return;
      const meta = await r.json();
      let left = P.totalMb * MB;
      for (const f of boot.marketFiles(meta)) {
        if (left <= 0 || stop.signal.aborted) break;
        if (!sameOrigin(f)) { st.skipped++; continue; }
        try { const n = await readCapped(f, Math.min(P.mb * MB, left), stop.signal); left -= n; st.bytes += n; if (n > 0) st.files++; else st.skipped++; } catch { st.skipped++; /* 못 받아도 시장에서 다시 받음 */ }
      }
    } finally { clearTimeout(timer); st.done = true; }
  })().catch(() => {});
  return pre;
}

/** 같은 출처 /models/ 아래 주소만 */
function sameOrigin(f: string) {
  try { const u = new URL(f, location.href); return u.origin === location.origin && u.pathname.startsWith('/models/'); } catch { return false; }
}

/** 파일 하나를 끝까지 읽어 브라우저 캐시에 둠(max 바이트를 넘으면 끊음) → 읽은 바이트 수 */
async function readCapped(url: string, max: number, signal: AbortSignal): Promise<number> {
  const r = await fetch(url, { signal });
  if (!r.ok || !r.body) { await r.body?.cancel(); return 0; }
  const len = Number(r.headers.get('content-length'));
  if (Number.isFinite(len) && len > max) { await r.body.cancel(); return 0; }
  const rd = r.body.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) { await rd.cancel(); break; }
  }
  return n;
}

export interface ToMarketCtx {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement; meta: HouseMeta;
  house: { player: { state: { x: number; z: number }; sim(n: number, inp?: { mx?: number; mz?: number; run?: boolean }): void; cat: { root: THREE.Object3D } }; manual: boolean; peek: { x: number; y: number; z: number; d: number; yaw: number; pitch: number } | null;
    round: { stats(): { t: number; broken: number; best: number; biggest: string } } };
  /** 탈출·골목 장면(houseEscape → houseOutro): 매 화면 움직임을 멈춤 */
  outro: { release(): void };
  /** 거실 그리기 멈춤·집사 치우기(houseMain) */
  stopHouse(): void;
  q: URLSearchParams; info: HTMLElement; catUrl: string;
}

/** 시험용 진행 상태(window.__toMarket) */
const state = { phase: 'idle' as 'idle' | 'pull' | 'dark' | 'boot' | 'done', ms: 0 };

export async function toMarket(c: ToMarketCtx) {
  if (state.phase !== 'idle') return;
  (window as unknown as { __toMarket: unknown }).__toMarket = state;
  const t0 = performance.now();
  state.phase = 'pull';
  const from = (({ t, broken, best, biggest }) => ({ t, broken, best, biggest }))(c.house.round.stats());
  c.outro.release();
  const bootP = import('../market/marketBoot'); // 미리 받았으면 바로
  void prefetchMarket();
  const alley = await preloadOutro();
  const P = c.house.player, fl = c.meta.entry?.floor ?? 0;
  const O = alley.meta.origin, F = Math.sign(P.state.z - O[2]) || 1; // 골목 쪽(밖) z 부호
  // 처음 시점 = 골목 장면이 마지막으로 정한 고정 시점(peek: 보는 점·거리·방향 → 카메라 자리, catHouse.update 와 같은 식)
  const pk = c.house.peek, tgt0 = pk ? new THREE.Vector3(pk.x, pk.y, pk.z) : P.cat.root.position.clone();
  const cam0 = pk ? new THREE.Vector3(pk.x - Math.sin(pk.yaw) * Math.cos(pk.pitch) * pk.d, pk.y + Math.sin(pk.pitch) * pk.d, pk.z - Math.cos(pk.yaw) * Math.cos(pk.pitch) * pk.d) : c.camera.position.clone();
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), cat = new THREE.Vector3();
  const side = RULES.houseMission.escape.side, z0 = P.state.z;
  const fade = document.createElement('div');
  fade.style.cssText = `position:fixed;inset:0;background:#1d1712;opacity:0;pointer-events:none;transition:opacity ${FH.fade}s;z-index:70`;
  document.body.appendChild(fade);
  for (const el of [...document.body.children]) if (el !== c.canvas && el !== fade && el.tagName !== 'SCRIPT' && !el.classList.contains('st-line')) (el as HTMLElement).style.visibility = 'hidden'; // 거실 게이지·안내는 장면 동안 숨김(이야기 자막은 그대로)
  await new Promise<void>((done) => {
    let last = performance.now(), t = 0;
    const frame = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      // 고양이: 골목 앞쪽으로 계속 뜀(아빠 반대쪽 줄)
      P.sim(Math.max(1, Math.min(3, Math.round(dt * 60))), { mx: THREE.MathUtils.clamp((side - P.state.x) * 2, -0.5, 0.5), mz: F * FH.run, run: true });
      P.cat.root.position.y += fl; // 한 단 낮은 골목(houseOutro 와 같게)
      const u = ease(t / FH.secs);
      // 카메라: 고양이를 반쯤만 따라가며(follow 몫) 천천히 up m 위로 · 보는 점은 멀어지는 고양이(조금 위)
      pos.copy(cam0).setY(cam0.y + (FH.up - cam0.y) * u); pos.z += (P.state.z - z0) * FH.follow;
      cat.copy(P.cat.root.position).setY(P.cat.root.position.y + FH.look);
      tgt.lerpVectors(tgt0, cat, ease(Math.min(1, t / 0.8)));
      const d = pos.distanceTo(tgt);
      c.house.peek = { x: tgt.x, y: tgt.y, z: tgt.z, d, yaw: Math.atan2(tgt.x - pos.x, tgt.z - pos.z), pitch: Math.asin((pos.y - tgt.y) / d) };
      alley.sky.position.copy(c.camera.position);
      if (t > FH.secs + FH.hold && fade.style.opacity !== '1') { fade.style.opacity = '1'; setTimeout(done, FH.fade * 1000 + 60); }
      if (state.phase === 'pull') requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  // 어둠 속: 거실 치우기 → 시장 띄우기
  state.phase = 'dark';
  c.stopHouse();
  const keep = new Set<Element>([c.canvas, c.info, fade, document.getElementById('bar')!].filter(Boolean));
  for (const el of [...document.body.children]) if (!keep.has(el) && el.tagName !== 'SCRIPT') el.remove(); // 거실 화면 글자·단추·카드
  disposeAll(c.scene);
  state.phase = 'boot';
  const boot = await bootP;
  const mk = await boot.bootMarket({ renderer: c.renderer, camera: c.camera, canvas: c.canvas, q: c.q, info: c.info, from, catUrl: c.catUrl });
  fade.style.opacity = '0';
  mk.api.round.intro(); // 밝아질 때 이름 카드('시장')·할 일 카드를 다시(어둠 속에서 지나가지 않게)
  void mk.api.story(); // 이야기 자막 '시장은 너무 넓고, 나는 너무 작아요.'(자막 동안 고양이·상인·시계 멈춤)
  setTimeout(() => fade.remove(), FH.fade * 1000 + 100);
  state.phase = 'done'; state.ms = Math.round(performance.now() - t0);
}

/** 거실 장면의 GPU 자원(모양·재질·그림)을 놓음 */
export function disposeAll(scene: THREE.Scene) {
  const tex = new Set<THREE.Texture>();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mt of mats) {
      for (const v of Object.values(mt)) if ((v as THREE.Texture)?.isTexture) tex.add(v as THREE.Texture);
      mt.dispose();
    }
  });
  for (const t of tex) t.dispose();
  scene.clear();
}
