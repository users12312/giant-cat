// 이김 엔딩(사장님 11-26 '마지막 끝나는 게 아쉽다' — 발표용 감동·웃음): marketEnd 가 천창을 뚫고 솟은 뒤 이어서
//  ① 천창 옆 지붕으로 폴짝 → ② 카메라가 고양이 둘레를 천천히 한 바퀴(노을 세트 그대로) → ③ 천창 구멍으로 내려다본 시장 사람들이 고개 들어 올려다봄(머리·목 뼈)
//  → ④ 하품 → 엎드려 몸 말고 잠(GLB 동작 yawn · stand_to_lie · loaf · sleep) · 노을이 천천히 어두워짐 → ⑤ 어둠 속에서 시장 GPU 자원을 놓고 거실 꿈(endDream)
//  → 결과 카드. 꿈을 못 띄우면(못 받음·늦음) 다시 밝아지며 지붕 위에서 결과 카드. 누르면(탭·클릭·스페이스) 건너뛰기(이야기 자막이 떠 있으면 누름 = 다음 줄).
// 12-03 이야기 '아빠, 나 좀 봐 줘': ③ 올려다볼 때 '이제 모두가 나를 봐요.' → ③-2 두리번(wonder) '그런데… 아빠는 어디 있지?' → ④ 하품(자막 shared/rules/story.ts).
// 조작 고양이는 폴짝부터 쉼(ownsCat — marketPlay 가 catPlayer.update 를 안 부름) · 숫자 shared/rules/marketEnding.ts win·dream.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { catScale } from '../../shared/houseScale';
import { stamp } from '../../src/ui/stamps';
import type { CatPlayer } from '../catmove/catPlayer';
import { createCatPoser, createCrowd, napPose, cineOn, onSkip, type Pose } from './endPose';
import { createDream, freeGpu, prefetchDream, type Dream } from './endDream';
import { say, hush } from '../../src/ui/storyLine';
import { STORY_RULES as SR } from '../../shared/rules/story';

const W = RULES.marketEnding.win, CS = W.crowdShot, DR = RULES.marketEnding.dream, E = RULES.houseMarket.end, D2R = Math.PI / 180;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
type Phase = 'rise' | 'hop' | 'orbit' | 'crowd' | 'wonder' | 'nap' | 'dark' | 'dream' | 'card'; // wonder = '그런데… 아빠는 어디 있지?' 두리번(12-03 이야기)

export interface WinOpts {
  player: CatPlayer; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; scene: THREE.Scene;
  crowd: ReturnType<typeof createCrowd>;
  /** 천창 구멍으로 시장 안(북쪽 반·물건)을 다시 보임/숨김(marketEnd) */
  showInside(on: boolean): void;
  /** 그릴 장면을 바꿈(null = 시장) */
  setView(s: THREE.Scene | null): void;
  chime(): void; done(): void;
}

export function createWinEnd(o: WinOpts) {
  const p = o.player, cam = o.camera, poser = createCatPoser(p.cat);
  const fade = document.createElement('div');
  fade.style.cssText = 'position:fixed;inset:0;background:radial-gradient(circle at 50% 45%,#3a2418,#120c08);opacity:0;pointer-events:none;z-index:36';
  document.body.appendChild(fade);
  const blank = new THREE.Scene(); blank.background = new THREE.Color(0x120c08);
  const spot = new THREE.Vector3(W.spot[0], W.roofY, W.spot[1]), spotYaw = W.spot[2] * D2R;
  const C = new THREE.Vector3(), from = new THREE.Vector3(), look = new THREE.Vector3(), look0 = new THREE.Vector3(), tv = new THREE.Vector3();
  const napLen = W.yawn + W.lie + W.curl, fadeAt = napLen + W.rest * 0.3, napEnd = fadeAt + W.fade + 0.1;
  let on = false, phase: Phase = 'rise', pt = 0, yaw0 = 0, e0 = 1, a0 = 0, r0 = 0, h0 = 0, faded = false, run = 0;
  let dream: Dream | null = null, offSkip: (() => void) | null = null, crowdFov = 0;
  let said = 0; // 이야기 자막(rules story lines.roof) 띄운 줄 수
  let skipMe = () => {}; // 꿈 자막의 [건너뛰기] → 이 엔딩 건너뛰기(begin 에서 붙임)
  const wonderAt = new THREE.Vector3();
  let freed: THREE.Texture[] = []; // 꿈 동안 놓은 시장 그림: 결과 카드 동안 한 장씩 다시 올림([한 판 더] 첫 화면 멈춤 줄임)
  let perf: Record<string, { tris: number; calls: number }> = {};
  let catTris = 0;
  p.cat.root.traverse((m) => { const g = (m as THREE.Mesh).isMesh ? (m as THREE.Mesh).geometry : null; if (g) catTris += (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3; });
  const kv = () => E.scale / catScale(); // 보이는 배율(지금 배율의 몇 배) — marketEnd 솟기 끝과 같게

  function go(ph: Phase) { phase = ph; pt = 0; }
  /** 결과 카드: 건너뛰기 입력을 그만 받고 카드 */
  function card() { offSkip?.(); offSkip = null; go('card'); o.done(); }
  function pose(list: Pose[], dt: number) { poser.apply(list, dt); }
  function place(x: number, y: number, z: number, yaw: number) { p.cat.root.position.set(x, y, z); p.cat.root.rotation.set(0, yaw, 0); }
  /** 내려다보기 카메라: 가까운 상인(crowdShot.hero) 얼굴 앞 위, 구멍 속 유리 밑에서 그 상인을 겨눔 · 시야를 좁힘(끝나면 되돌림) */
  function crowdCam(u: number) {
    const h = W.crowdAt[CS.hero] ?? W.crowdAt[0], a = h[2] * D2R;
    cam.position.set(h[0] + Math.sin(a) * CS.front, CS.up - CS.drop * sm(u / W.crowd), h[1] + Math.cos(a) * CS.front);
    look.set(h[0], CS.head, h[1]); cam.lookAt(look);
    if (!crowdFov) crowdFov = cam.fov;
    const f = cam.aspect < 1 ? CS.fov[1] : CS.fov[0];
    if (cam.fov !== f) { cam.fov = f; cam.updateProjectionMatrix(); }
  }
  function endCrowd() {
    o.showInside(false); p.cat.setLookTarget(null);
    if (crowdFov) { cam.fov = crowdFov; cam.updateProjectionMatrix(); crowdFov = 0; }
  }
  /** 시험용: 단계마다 가장 많은 삼각형·그리기(지난 화면 값) */
  function measurePerf() {
    const r = o.renderer.info.render, m = perf[phase] ??= { tris: 0, calls: 0 };
    m.tris = Math.max(m.tris, r.triangles); m.calls = Math.max(m.calls, r.calls);
  }
  function perfInfo() {
    const out: Record<string, { tris: number; world: number; calls: number }> = {};
    for (const [k, v] of Object.entries(perf)) out[k] = { tris: v.tris, world: Math.max(0, Math.round(v.tris - (k === 'dark' ? 0 : catTris))), calls: v.calls };
    return { catTris: Math.round(catTris), phases: out };
  }
  /** 두리번 동안 카메라(u = 0~1): 고양이 등 뒤 조금 옆 위에서 어깨 너머로 동네(아주 천천히 옆으로 돎) */
  function wonderCam(u: number) {
    const C2 = SR.roof.cam, k = cam.aspect < 1 ? 1 : 0, a = spotYaw + Math.PI + (C2.side[k] + 6 * u) * D2R, d = C2.back[k];
    cam.position.set(spot.x + Math.sin(a) * d, spot.y + C2.up, spot.z + Math.cos(a) * d);
    look.set(spot.x + Math.sin(spotYaw) * C2.ahead[k], spot.y + C2.lookUp, spot.z + Math.cos(spotYaw) * C2.ahead[k]);
    cam.lookAt(look);
  }
  /** 하품·눕기 동안 옆 카메라(u = 0~1) */
  function sideCam(u: number) {
    const a = spotYaw + W.side.yaw * D2R, d = W.side.dist[0] + (W.side.dist[1] - W.side.dist[0]) * sm(u);
    cam.position.set(spot.x + Math.sin(a) * d, spot.y + W.side.up + 0.8 * (1 - sm(u)), spot.z + Math.cos(a) * d);
    look.set(spot.x, spot.y + 1.3 - 0.6 * sm(u), spot.z);
    cam.lookAt(look);
  }

  /** 어둠 속: 시장 그리기 멈춤 → 시장 GPU 자원 놓기 → 아기 크기 고양이로 거실 꿈 */
  async function toDream() {
    const my = run;
    o.setView(blank);
    freed = freeGpu(o.scene, p.cat.root, true); // 재질(셰이더)은 둠 — 다시 짜느라 멈추지 않게
    p.setGrowing(true, RULES.houseSize.stages[0].scale / catScale(), 1); // 처음(아기) 크기
    let timer = 0;
    try {
      const d = await Promise.race([
        createDream({ renderer: o.renderer, camera: cam, cat: p.cat, poser, chime: o.chime, onDone: () => { if (run === my) card(); }, cancelled: () => run !== my || phase !== 'dark', skip: () => skipMe() }),
        new Promise<never>((_, no) => { timer = window.setTimeout(() => no(new Error('늦음')), DR.wait * 1000); }),
      ]);
      clearTimeout(timer);
      if (run !== my || phase !== 'dark') { d.dispose(); o.scene.add(p.cat.root); return; }
      dream = d; o.setView(d.scene); go('dream');
      stamp('dream');
      fade.style.transition = `opacity ${DR.fadeIn}s`; fade.style.opacity = '0';
    } catch (e) {
      clearTimeout(timer);
      if (run === my && phase === 'dark') { console.warn('[market] 꿈 장면 못 띄움 — 지붕 위에서 결과 카드', e); backToRoof(); }
    }
  }
  /** 꿈 없이: 지붕 위 잠든 고양이로 밝아지며 결과 카드(시장 자원은 다시 그릴 때 저절로 올라감) */
  function backToRoof() {
    o.setView(null);
    p.setGrowing(true, kv(), 1);
    place(spot.x, spot.y, spot.z, spotYaw); sideCam(1);
    fade.style.transition = 'opacity .8s'; fade.style.opacity = '0';
    card();
  }

  return {
    get phase() { return phase; },
    /** 폴짝부터 고양이를 이 파일이 움직임(조작 쉼) */
    get ownsCat() { return on && phase !== 'rise'; },
    begin() {
      run++; on = true; go('rise'); faded = false; dream = null; perf = {}; said = 0;
      e0 = o.renderer.toneMappingExposure;
      fade.style.transition = 'none'; fade.style.opacity = '0';
      void prefetchDream(); // 꿈 파일을 미리 받음(브라우저 캐시 — 거실에서 왔으면 이미 있음)
      cineOn(true);
      offSkip = onSkip(() => this.skip()); skipMe = () => this.skip();
    },
    /** 매 화면(marketEnd 가 부름): t = 끝 장면 시작부터 초. true = 카메라를 이 파일이 잡음 */
    update(dt: number, t: number) {
      if (!on) return false;
      measurePerf();
      if (phase === 'rise') { if (t < W.hopAt) return false; from.copy(p.cat.root.position); yaw0 = p.cat.root.rotation.y; cam.getWorldDirection(look0).multiplyScalar(6).add(cam.position); go('hop'); }
      pt += dt;
      const k = kv();
      if (phase === 'hop') { // 천창 옆 지붕으로 폴짝(포물선)
        const u = Math.min(1, pt / W.hop), e = sm(u);
        place(from.x + (spot.x - from.x) * e, from.y + (spot.y - from.y) * e + W.hopUp * 4 * u * (1 - u), from.z + (spot.z - from.z) * e, yaw0 + wrap(spotYaw - yaw0) * e);
        p.setGrowing(true, k, 1);
        pose([['jump_air', u * poser.dur('jump_air'), 1]], dt);
        look.lerpVectors(look0, tv.copy(p.cat.root.position).setY(p.cat.root.position.y + W.look), sm(pt / 0.5)); cam.lookAt(look);
        if (u >= 1) {
          p.sfx.land(1.4);
          C.copy(spot).setY(spot.y + W.look);
          a0 = Math.atan2(cam.position.x - C.x, cam.position.z - C.z); r0 = Math.hypot(cam.position.x - C.x, cam.position.z - C.z); h0 = cam.position.y - C.y;
          look0.copy(look); go('orbit');
        }
      } else if (phase === 'orbit') { // 카메라가 둘레를 천천히 한 바퀴 · 고양이는 카메라를 따라봄
        const u = Math.min(1, pt / W.orbit), w = sm(pt / 1.2), a = a0 + Math.PI * 2 * sm(u);
        const r = r0 + (W.orbitR - r0) * w, h = h0 + (W.orbitUp - h0) * w;
        cam.position.set(C.x + Math.sin(a) * r, C.y + h, C.z + Math.cos(a) * r);
        look.lerpVectors(look0, C, sm(pt / 0.8)); cam.lookAt(look);
        p.setGrowing(true, k, 1 - 0.12 * Math.sin(Math.PI * Math.min(1, pt / 0.35)) * (pt < 0.35 ? 1 : 0)); // 착지 찌그러짐
        const wl = sm((pt - 0.25) / 0.45);
        pose([['jump_land', Math.min(pt, poser.dur('jump_land') - 0.01), 1 - wl], ['idle', pt, wl]], dt);
        p.cat.setLookTarget(cam.position, true);
        if (u >= 1) { o.showInside(true); o.crowd.stand(W.crowdAt); go('crowd'); }
      } else if (phase === 'crowd') { // 천창 구멍 속에서 가까운 상인 하나를 겨눠 내려다봄: 상인들이 고개 들어 렌즈(지붕 위 고양이 쪽)를 올려다봄
        crowdCam(pt);
        tv.copy(cam.position).setY(cam.position.y + 0.3);
        o.crowd.update(dt, tv, CS.lean * sm(pt / 0.8));
        pose([['idle', pt + W.orbit, 1]], dt);
        p.cat.setLookTarget(look, true); // 고양이도 구멍 아래를 내려다봄
        if (said < 1 && pt >= SR.roof.crowdAt) { said = 1; void say([SR.lines.roof[0]], { onSkip: () => this.skip() }); }
        if (pt >= W.crowd) { endCrowd(); go('wonder'); }
      } else if (phase === 'wonder') { // '그런데… 아빠는 어디 있지?': 등 뒤 어깨 너머로 동네를 보며 고개를 좌우로 돌려 두리번
        wonderCam(pt / SR.roof.wonder);
        if (said < 2) { said = 2; void say([SR.lines.roof[1]], { onSkip: () => this.skip() }); }
        const u = pt / SR.roof.wonder, a = spotYaw + Math.sin(u * Math.PI * 2) * SR.roof.turn * D2R * sm(u * 3);
        wonderAt.set(spot.x + Math.sin(a) * 12, spot.y + SR.roof.eye, spot.z + Math.cos(a) * 12);
        p.cat.setLookTarget(wonderAt, true);
        pose([['idle', pt + W.orbit + W.crowd, 1]], dt);
        if (pt >= SR.roof.wonder) { p.cat.setLookTarget(null); go('nap'); }
      } else if (phase === 'nap') { // 하품 → 엎드려 몸 말고 잠 · 노을이 어두워짐
        sideCam(Math.min(1, pt / napEnd));
        const n = napPose(pt, W.yawn, W.lie, W.curl, W.orbit);
        pose(n.pose, dt); p.cat.setShape('eyes_closed', n.eyes);
        o.renderer.toneMappingExposure = e0 * (1 - (1 - W.dusk) * sm(pt / napEnd));
        if (!faded && pt >= fadeAt) { faded = true; fade.style.transition = `opacity ${W.fade}s ease-in`; fade.style.opacity = '1'; }
        if (pt >= napEnd) { go('dark'); void toDream(); }
      } else if (phase === 'dream') dream?.update(dt);
      else if (phase === 'card') {
        if (dream) dream.update(dt); else { pose([['sleep', pt, 1]], dt); p.cat.setShape('eyes_closed', 1); }
        if (freed.length && dream?.done) o.renderer.initTexture(freed.pop()!); // 꿈이 끝난 뒤(받기·탐침 다 끝남) 한 화면에 한 장씩
      }
      return true;
    },
    /** 건너뛰기: 마지막 모습으로 바로 결과 카드(꿈 중이면 꿈 마지막 컷) */
    skip() {
      if (!on || phase === 'card') return;
      if (phase !== 'dream') hush();
      if (phase === 'dream') { dream?.finish(); return; }
      if (phase === 'dark') { run++; backToRoof(); return; } // 꿈 띄우는 중: 그만두고 지붕 위로
      endCrowd(); o.crowd.release();
      p.setGrowing(true, kv(), 1); place(spot.x, spot.y, spot.z, spotYaw); sideCam(1);
      pose([['sleep', 0, 1]], 0); p.cat.setShape('eyes_closed', 1);
      o.renderer.toneMappingExposure = e0 * W.dusk;
      fade.style.transition = 'none'; fade.style.opacity = '0';
      card();
    },
    /** 거실 꿈을 띄우는 중·띄움(카메라 먼 면을 꿈이 정함) */
    get dreaming() { return on && (phase === 'dark' || !!dream); },
    /** [한 판 더]: 꿈 치우고 시장으로(시장 자원은 다시 그릴 때 저절로 올라감) */
    reset() {
      run++;
      offSkip?.(); offSkip = null; cineOn(false); hush();
      if (dream) { o.setView(null); dream.dispose(); dream = null; }
      o.setView(null);
      if (p.cat.root.parent !== o.scene) o.scene.add(p.cat.root);
      if (on) o.renderer.toneMappingExposure = e0;
      poser.release(); o.crowd.release();
      if (crowdFov) { cam.fov = crowdFov; cam.updateProjectionMatrix(); crowdFov = 0; }
      fade.style.transition = 'none'; fade.style.opacity = '0';
      freed = []; // 남은 그림은 시장을 그릴 때 저절로 올라감
      on = false; go('rise');
    },
    info: () => ({ on, phase, pt: +pt.toFixed(2), dream: dream?.info() ?? null, exposure: +o.renderer.toneMappingExposure.toFixed(3), perf: perfInfo() }),
    /** 시험 손잡이(__ending.perf): 단계마다 가장 많은 삼각형·그리기 + 고양이 삼각형(세상 = 삼각형 − 고양이) */
    perf: perfInfo,
  };
}
export type WinEnd = ReturnType<typeof createWinEnd>;
