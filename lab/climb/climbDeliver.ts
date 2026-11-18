// 간식 배달 흐름(docs/배달-설계.md A 단계): 오르기 본체(climbMain)에 붙는 한 묶음 — 간식 지기·줍기(climbSnack) · 무게(Mover.load) · 떨어지면 맨 위 하나 굴러감 ·
// 다음에 갈 발판을 배달 길로 · 입 앞 발판에 서면 먹이는 장면(climbFeed + climbMouth) · 결과 카드 · 통통함(shared/climbSnack fatOf, 시작 값 = 전국 고양이 층 안 진행도).
// 입보다 높은 코스(이마·귀·귀끝)는 그대로 남아 있지만 배달 길 안내는 목줄 끝에서 입 쪽으로 간다.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { MOUTH, MOUTH_FROM, MOUTH_PATH, GOAL } from '../../shared/climbCourse';
import { dropHold, fatOf } from '../../shared/climbSnack';
import { grounded, type Mover } from '../../shared/climbMove';
import type { Run } from '../../shared/climbRun';
import type { ClimbCat } from './climbCat';
import type { ClimbCam } from './climbCam';
import type { ClimbFx } from './climbFx';
import type { ClimbHud } from '../../src/ui/climbHud';
import type { ClimbSfx } from '../../src/audio/sfxClimb';
import type { Cat2Miner } from '../../src/miner/cat2';
import { createClimbSnacks } from './climbSnack';
import { createClimbMouth } from './climbMouth';
import { createClimbFeed } from './climbFeed';
import { nationView } from '../hub/hubNation';

const S = RULES.climb.snack;

export interface DeliverDeps {
  scene: THREE.Scene; cc: ClimbCat; cam: ClimbCam; fx: ClimbFx; hud: ClimbHud; sfx: ClimbSfx; me: Cat2Miner;
  canvas: HTMLCanvasElement;
  /** 세상 자리 → 화면 자리(뒤면 null) */
  screen(p: THREE.Vector3): { x: number; y: number } | null;
  tip(text: string, sec?: number): void;
  /** 먹이는 장면 시작·끝(입력 끄고 켜기는 본체가) */
  onScene(on: boolean): void;
  /** 장면 카메라로 넘어가는·돌아오는 순간(어두울 때): 구름 띠 끄고 켜기 등 */
  onCut(on: boolean): void;
  /** 처음부터 시작한 판인가(시험 주소 &at= 면 false → 결과 카드에 걸린 시간 숨김) */
  timed: boolean;
}

export async function createClimbDeliver(d: DeliverDeps) {
  const { cc, hud, sfx, me, fx } = d;
  const snacks = await createClimbSnacks(d.scene);
  const mouth = await createClimbMouth(cc);
  // 통통함: 시작 = 전국 고양이 층 안 진행도(없으면 0) + 이번 접속에서 먹인 자람. TODO(D 단계): 서버가 정한 값으로
  const frac = (() => { try { return nationView().frac; } catch { return 0; } })();
  let fed = 0;
  cc.setFat(fatOf(frac, fed));
  const said = { pick: false, drop: false, empty: -99 };
  let cutT = -1, startT = 0, runYarn = 0, fat0 = 0, endInfo: { grow: number; count: number } | null = null;
  const camP = new THREE.Vector3(), camL = new THREE.Vector3(), tmp = new THREE.Vector3(), body = new THREE.Vector3();
  const feed = createClimbFeed(cc, mouth, snacks, sfx, {
    nom(i, _k, at) {
      sfx.nom(i); fx.dust(at, 1, 0xffe6c4);
      const s = d.screen(at); if (s) hud.float(`+${S.kinds[_k].grow}`, { x: s.x + (i % 2 ? 26 : -26), y: s.y - 10 }, 'plus');
      hud.setSnacks(snacks.stack.length, S.max, true);
    },
    grow(total) {
      const s = d.screen(tmp.set(3.5, 52, 30)); if (s) hud.float(`자람 +${total}`, { x: s.x, y: Math.max(130, s.y) }, 'big'); // 머리 위(눈을 안 가리게)
      sfx.record(); me.cheer();
    },
    end(total, count) { endInfo = { grow: total, count }; hud.showSkip(false); showCard(); },
  });
  let lastRunTime = 0, routeK = -1, elapsed = 0; // elapsed = 이번 판 걸린 시간(멈춤·장면 빼고)
  function showCard() {
    if (!endInfo) return;
    hud.openFeed({ count: endInfo.count, grow: endInfo.grow, yarn: runYarn, fat0, fat1: cc.fat, time: d.timed ? lastRunTime : 0 });
  }
  // 먹는 장면 중 화면을 누르면 건너뜀
  d.canvas.addEventListener('pointerdown', () => { if (feed.active) feed.skip(); });
  addEventListener('keydown', (e) => { if (feed.active && (e.code === 'Space' || e.code === 'Enter')) feed.skip(); });

  return {
    snacks, mouth,
    get feeding() { return feed.active || cutT >= 0; },
    get load() { return snacks.load; },
    /** 새 판(처음부터·한 번 더): 간식 다시, 장면 카메라 풀기 */
    reset() { feed.cancel(); cutT = -1; d.onCut(false); elapsed = 0; hud.showSkip(false); snacks.reset(); hud.setSnacks(snacks.stack.length, S.max); d.cam.frame(null); endInfo = null; runYarn = 0; said.empty = -99; routeK = -1; me.lookAt(null); },
    /** 이번 판에 받은 털실(층·선물 등) — 결과 카드에 보임 */
    addYarn(n: number) { runYarn += Math.max(0, n); },
    /** 다음에 빛낼 발판: 목줄 끝을 지났으면 배달 길로 */
    next(run: Run, ground: number): number {
      if (run.done) return -1;
      const k = MOUTH_PATH.indexOf(ground);
      if (k >= 0) return k + 1 < MOUTH_PATH.length ? MOUTH_PATH[k + 1] : -1;
      if (run.progress >= MOUTH_FROM) return MOUTH_PATH[Math.min(MOUTH_PATH.length - 1, routeK + 1)]; // 배달 길 위 가장 앞에 밟은 곳 다음(없으면 첫 칸)
      return Math.min(GOAL, run.progress + 1);
    },
    /** 조종 한 단계 뒤: 줍기 · 입 앞 도착 */
    step(mv: Mover, run: Run) {
      if (feed.active || cutT >= 0) return;
      const rk = MOUTH_PATH.indexOf(mv.ground); if (rk > routeK) routeK = rk;
      body.set(mv.x, mv.y + 0.7, mv.z);
      const k = snacks.pick(body, cc.world);
      if (k) {
        sfx.pick(snacks.stack.length); hud.setSnacks(snacks.stack.length, S.max, true);
        const s = d.screen(tmp.set(mv.x, mv.y + 2.4, mv.z)); if (s) hud.float(`간식 ${snacks.stack.length}/${S.max}`, s);
        if (!said.pick) { said.pick = true; d.tip('간식을 주웠어요! 고양이 입까지 배달해요', 4.5); }
      }
      if (mv.ground === MOUTH && grounded(mv) && !endInfo) {
        if (snacks.stack.length === 0) { if (run.time - said.empty > 6) { said.empty = run.time; d.tip('등에 간식이 없어요 · 떨어진 간식을 주워 와요', 4); } return; }
        // 도착: 흰 번쩍 → 얼굴 앞 장면 카메라로 → 하품하며 입 벌림
        lastRunTime = elapsed; fat0 = cc.fat;
        cutT = 0.25; hud.dip(); hud.tip(null); d.onScene(true); // 짧게 어둡게 → 밝게, 가장 어두울 때 장면 카메라로
        mv.vx = mv.vz = 0;
      }
    },
    /** 떨어져 깃발 rest 로 돌아감(본체가 자리를 옮긴 뒤): 맨 위 간식 하나가 아래 발판으로 굴러감 */
    dropped(rest: number, at: THREE.Vector3) {
      const h = dropHold(rest);
      if (!snacks.drop(at, h, cc.world)) return;
      sfx.drop(); hud.setSnacks(snacks.stack.length, S.max, true);
      if (!said.drop) { said.drop = true; d.tip('간식 하나가 아래로 굴러갔어요 · 다시 주우면 돼요', 4.5); }
    },
    /** 카드를 닫고 계속할 때(장면이 끝났으면): 사용자 카메라로 돌림 */
    release() { if (!feed.active && cutT < 0) { d.cam.frame(null); me.lookAt(null); d.onCut(false); } },
    /** 결과 카드에서 [한 번 더 배달]을 누름 — 본체가 판을 새로 시작한 뒤 부름 */
    again() { d.onScene(false); },
    /** 매 프레임(그리기 전): 간식 모양·장면 카메라·먹이기 */
    update(dt: number, t: number, drawPos: THREE.Vector3, facing: number, squash: number, camPos: THREE.Vector3) {
      if (!feed.active && cutT < 0 && !endInfo) elapsed += dt;
      if (cutT >= 0) {
        cutT -= dt;
        if (cutT < 0) {
          fed += snacks.stack.reduce((a, k) => a + S.kinds[k].grow, 0);
          // TODO(D 단계): 배달 결과(간식 수·종류·걸린 시간)를 서버 /me/climb 에 보내고, 서버가 정한 통통함·털실을 받아 씀
          feed.start(fatOf(frac, fed));
          feed.update(0, camP, camL); d.cam.frame(camP, camL, true); d.onCut(true);
          hud.showSkip(false); setTimeout(() => { if (feed.active) hud.showSkip(true); }, 1600);
          me.lookAt(mouth.center(tmp).clone());
        }
      } else if (feed.active && feed.update(dt, camP, camL)) d.cam.frame(camP, camL);
      snacks.update(dt, t, drawPos, facing, squash, cc.world, camPos);
    },
    get tris() { return snacks.tris + mouth.tris; },
  };
}
export type ClimbDeliver = Awaited<ReturnType<typeof createClimbDeliver>>;
