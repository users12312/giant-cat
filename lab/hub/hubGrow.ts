// 광장으로 돌아온 순간(3초 안, 누르면 바로 끝): 이번에 보탠 몫이 빛나는 털실 공이 되어 나 → 고양이 가슴으로 날아감 → 닿을 때마다 반짝 ·
// 고양이는 나를 보며 느린 눈 깜빡임 + 큰 하트 + 골골 소리 + 크기 '뿅' · 위 띠 숫자가 올라가며 '+N'·터짐.
// 보탠 몫이 0 이면(지금 오르기는 전국 고양이에 보태지 않음) 털실은 날리지 않고 고양이 반김 + 내 기록 한 줄만. 숫자를 꾸며 내지 않는다.
// 오르기에서 돌아온 값: 오르기 문으로 들어갈 때 남긴 값(markClimbLeave)과 지금 값의 차이(rewardStore·hubNation 공개 함수만 씀).
import * as THREE from 'three';
import { rewardStore } from '../../src/ui/rewardStore';
import type { HubHud } from '../../src/ui/hubHud';
import type { Sfx } from '../../src/audio/sfx';
import type { TailFx } from '../tail/tailFx';
import type { HubCat } from './hubCat';
import { nationView, type NationView } from './hubNation';

const KEY = 'gc-hub-climb-leave';
/** 오르기 문으로 들어가기 직전: 지금 값 남김(돌아오면 차이로 이번 오르기 결과를 보여 줌) */
export function markClimbLeave() {
  try { sessionStorage.setItem(KEY, JSON.stringify({ pts: nationView().pts, yarn: rewardStore.get().yarn, best: rewardStore.climbRecord().best, at: Date.now() })); } catch { /* 없음 */ }
}
export interface ClimbBack { before: NationView; gain: number; yarn: number; best: number; newBest: boolean }
/** 오르기에서 돌아왔으면 차이(한 번 읽으면 지움). 2시간 넘게 지난 값은 버림 */
export function takeClimbBack(): ClimbBack | null {
  try {
    const raw = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY);
    const o = raw ? JSON.parse(raw) as { pts?: number; yarn?: number; best?: number; at?: number } : null;
    if (!o || typeof o.pts !== 'number' || typeof o.yarn !== 'number' || Date.now() - (o.at ?? 0) > 2 * 3600e3) return null;
    const now = nationView(), best = rewardStore.climbRecord().best;
    return { before: nationView(Math.min(o.pts, now.pts)), gain: Math.max(0, now.pts - o.pts), yarn: Math.max(0, rewardStore.get().yarn - o.yarn), best, newBest: best > (o.best ?? 0) + 0.05 };
  } catch { return null; }
}

function heartTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 96; const x = cv.getContext('2d')!;
  x.translate(48, 50); x.scale(1.45, 1.45); x.beginPath(); x.moveTo(0, 20);
  x.bezierCurveTo(-30, 2, -24, -24, 0, -10); x.bezierCurveTo(24, -24, 30, 2, 0, 20); x.closePath();
  x.lineWidth = 5; x.lineJoin = 'round'; x.strokeStyle = '#4A2A14'; x.stroke(); x.fillStyle = '#ffffff'; x.fill();
  x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.ellipse(-10, -6, 5, 3.5, -0.6, 0, Math.PI * 2); x.fill();
  return new THREE.CanvasTexture(cv);
}
function glowTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,250,230,1)'); g.addColorStop(0.35, 'rgba(255,210,150,.75)'); g.addColorStop(1, 'rgba(255,170,190,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
}

const BALLS = 8, TRAIL = 5, END = 3.0;
export interface GrowPlay { before: NationView; after: NationView; gain: number; lines: string[] }

export function createHubGrow(o: { scene: THREE.Scene; cat: HubCat; hud: HubHud; sfx: Sfx; fx: TailFx; me: () => THREE.Vector3; screen(p: THREE.Vector3): { x: number; y: number } | null; onEnd?: () => void }) {
  // 털실 공(실 감긴 공 색 둘, 인스턴싱 1번) + 빛 꼬리(점 1번, 더하기 섞기) + 큰 하트 6개
  const ball = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), BALLS);
  ball.frustumCulled = false; ball.count = 0; ball.renderOrder = 9; ball.visible = false;
  const cols = [0xff8fb1, 0xffc94a, 0xff9fc0, 0xffd36a];
  for (let i = 0; i < BALLS; i++) ball.setColorAt(i, new THREE.Color(cols[i % cols.length]));
  const tPos = new Float32Array(BALLS * TRAIL * 3), tGeo = new THREE.BufferGeometry(); tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
  const trail = new THREE.Points(tGeo, new THREE.PointsMaterial({ map: glowTex(), size: 0.75, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  trail.frustumCulled = false; trail.visible = false; trail.renderOrder = 9;
  const hTex = heartTex();
  const hearts = Array.from({ length: 6 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: hTex, transparent: true, depthWrite: false, depthTest: false })); s.visible = false; s.renderOrder = 10; o.scene.add(s); return { s, t: 9, x: 0, z: 0, y0: 0, ph: 0 }; });
  o.scene.add(ball, trail);
  const from = new THREE.Vector3(), to = new THREE.Vector3(), mid = new THREE.Vector3(), p = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  let t = -1, play: GrowPlay | null = null, n = 0, landed = 0, blinked = false, skipEl: HTMLElement | null = null;
  const side = new THREE.Vector3();
  const at = (k: number, out: THREE.Vector3, i = 0) => { // 나 → 고양이 가슴 포물선(위로 볼록) + 공마다 옆으로 부채꼴(가운데서 가장 벌어짐)
    const u = 1 - k, w = 2 * u * k, sp = ((i % 2 ? 1 : -1) * (0.6 + (i >> 1) * 0.7)) * w * 2;
    return out.set(u * u * from.x + w * mid.x + k * k * to.x + side.x * sp, u * u * from.y + w * mid.y + k * k * to.y, u * u * from.z + w * mid.z + k * k * to.z + side.z * sp);
  };
  const start = (i: number) => 0.25 + i * 0.09, FLY = 0.95;
  function bigHearts() {
    const h0 = o.cat.headTop(new THREE.Vector3());
    hearts.forEach((h, i) => { h.t = -i * 0.12; h.x = h0.x + (i - 2.5) * 1.6; h.z = h0.z + 2.5; h.y0 = h0.y * 0.62 + (i % 2) * 1.2; h.ph = i * 1.7; // 얼굴 양옆에서 떠오름(위 띠에 안 가리게)
 (h.s.material as THREE.SpriteMaterial).color.set(i % 3 === 1 ? 0xffc94a : i % 2 ? 0xff8fb0 : 0xff6f91); });
  }
  function finish() {
    if (!play) return;
    const pl = play; play = null; t = -1;
    ball.visible = trail.visible = false; ball.count = 0;
    o.hud.setBand(pl.after); o.cat.happy(pl.after.size, true);
    skipEl?.remove(); skipEl = null;
    removeEventListener('pointerdown', skip, true); removeEventListener('keydown', skip, true);
    o.onEnd?.();
  }
  function skip(e: Event) { if (t > 0.25) { e.stopPropagation(); finish(); } }
  return {
    get playing() { return !!play; },
    /** 돌아온 순간 시작. lines = 띠 아래 짧은 글(내 기록·털실 등, 사실만) */
    play(g: GrowPlay) {
      play = g; t = 0; landed = 0; blinked = false;
      n = g.gain > 0 ? Math.max(3, Math.min(BALLS, Math.round(3 + g.gain / 25))) : 0;
      o.hud.setBand(g.before);
      skipEl = document.createElement('div'); skipEl.className = 'hb-skip'; skipEl.textContent = '누르면 넘어가요';
      document.getElementById('ui')?.append(skipEl);
      addEventListener('pointerdown', skip, true); addEventListener('keydown', skip, true);
      if (g.lines.length) o.hud.note(g.lines);
    },
    update(dt: number) {
      for (const h of hearts) { // 큰 하트: 통 커졌다가 흔들리며 떠오름(1.6초)
        if (h.t > 1.6) { h.s.visible = false; continue; }
        h.t += dt; if (h.t < 0) continue;
        const u = h.t / 1.6, pop = u < 0.12 ? (u / 0.12) * 1.2 : u < 0.22 ? 1.2 - (u - 0.12) * 2 : 1;
        h.s.visible = true; h.s.scale.setScalar(2.3 * pop);
        h.s.position.set(h.x + Math.sin(h.t * 4 + h.ph) * 0.5, h.y0 + h.t * 3.2, h.z);
        (h.s.material as THREE.SpriteMaterial).opacity = u > 0.7 ? (1 - u) / 0.3 : 1;
      }
      if (!play) return;
      t += dt;
      from.copy(o.me()); o.cat.headTop(to); to.y = to.y * 0.5; // 가슴 높이
      mid.copy(from).lerp(to, 0.5); mid.y = Math.max(from.y, to.y) + 1.5;
      side.set(to.z - from.z, 0, from.x - to.x).normalize();
      if (n > 0) {
        ball.visible = trail.visible = true; ball.count = n;
        for (let i = 0; i < n; i++) {
          const k = THREE.MathUtils.clamp((t - start(i)) / FLY, 0, 1), e = k * k * (3 - 2 * k);
          const live = t >= start(i) && k < 1;
          at(e, p, i); sc.setScalar(live ? 1 + Math.sin(k * Math.PI) * 0.35 : 0.0001);
          ball.setMatrixAt(i, m.compose(p, q, sc));
          for (let j = 0; j < TRAIL; j++) { const kk = Math.max(0, e - j * 0.04); at(kk, p, i); if (!live) p.set(0, -50, 0); tPos.set([p.x, p.y, p.z], (i * TRAIL + j) * 3); }
          if (k >= 1 && i >= landed) { // 닿음: 반짝 + 띠 숫자 한 칸
            landed = i + 1; o.fx.pop(to.clone(), [0xffc94a, 0xfff6e3, 0xff8fb0], 10, 2.2); o.sfx.uiTap(0.35 + landed * 0.04);
            if (landed === 1) o.hud.growBand(play.before, play.after, (n - 1) * 0.09 + 0.6); // 마지막 공이 닿을 때쯤 다 올라감
          }
        }
        for (let j = n * TRAIL; j < BALLS * TRAIL; j++) tPos.set([0, -50, 0], j * 3);
        ball.instanceMatrix.needsUpdate = true; tGeo.attributes.position.needsUpdate = true;
      }
      const hitT = n > 0 ? start(n - 1) + FLY : 0.5; // 마지막 공이 닿는 때 = 고양이 반김
      if (!blinked && t >= hitT) {
        blinked = true; ball.visible = trail.visible = false;
        o.cat.happy(play.after.size); bigHearts(); o.sfx.purr(2.2, 0.8);
        if (play.gain > 0) o.hud.bandGain(`+${Math.round(play.gain).toLocaleString('ko-KR')}`);
      }
      if (t >= END) finish();
    },
  };
}
export type HubGrow = ReturnType<typeof createHubGrow>;
