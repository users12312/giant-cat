// 간식 배달 — 입에 먹이는 장면(docs/배달-설계.md 1장 3·4): 입 앞 발판에 서면
//  ① 고양이가 하품(yawn)처럼 고개를 들며 입을 벌림(입안 덮개 climbMouth + 아래턱) → ② 등 탑 맨 위부터 간식이 하나씩 퐁퐁 입으로(냠 소리가 한 칸씩 올라감)
//  → ③ 앙 다물고 우물우물(아래턱) + 느린 눈 깜빡임(eyes_closed) + 골골 + 몸이 통! 하고 조금 통통·복슬(chubby·fluffy) + "+N" → ④ 결과 카드.
// 카메라: 장면 동안 얼굴 앞 고정 자리에서 아주 천천히 물러나기만 함(돌지 않음, 흔들림 0). 화면을 누르면 ③ 을 건너뜀.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { growOf, type SnackKind } from '../../shared/climbSnack';
import type { ClimbCat } from './climbCat';
import type { ClimbMouth } from './climbMouth';
import type { ClimbSnacks } from './climbSnack';
import type { ClimbSfx } from '../../src/audio/sfxClimb';

const S = RULES.climb.snack;
// 장면 카메라(m, 46배 서 있는 자세): 바라볼 곳 = 입 앞 발판과 입 사이 · 얼굴 앞으로 물러난 방향 · 거리(처음 → 끝)
const LOOK = new THREE.Vector3(4.2, 37.4, 38.6), DIR = new THREE.Vector3(0.2, 0.22, 1).normalize(), DIST0 = 22, DIST1 = 24;
const OPEN_T = 0.5, GAP = 0.27, CHEW_HZ = 2.6, PUFF = 0.28;

export interface FeedHooks {
  /** 냠: i = 몇 번째(0~), 화면에 "+자람" 띄울 자리 */
  nom(i: number, kind: SnackKind, at: THREE.Vector3): void;
  /** 다 먹고 통통해지는 순간(자람 합) */
  grow(total: number): void;
  /** 장면 끝(결과 카드) */
  end(total: number, count: number): void;
}

export interface ClimbFeed {
  readonly active: boolean;
  /** 시작: 지금 통통함 → 끝 통통함(fatOf 로 계산한 값) */
  start(fatTo: number): void;
  /** 누르면: 먹는 중이면 끝으로 */
  skip(): void;
  /** 그만(처음부터 다시 등): 결과 카드 없이 장면만 정리 */
  cancel(): void;
  /** 매 프레임. 카메라 자리·바라볼 곳을 out 에 넣고 true(장면 중) */
  update(dt: number, camPos: THREE.Vector3, camLook: THREE.Vector3): boolean;
}

export function createClimbFeed(cc: ClimbCat, mouth: ClimbMouth, snacks: ClimbSnacks, sfx: ClimbSfx, hooks: FeedHooks): ClimbFeed {
  let phase: 'off' | 'open' | 'feed' | 'close' | 'eat' = 'off';
  let t = 0, pt = 0, next = 0, sent = 0, arrived = 0, total = 0, count = 0, fat0 = 0, fat1 = 0, gulp = 0, grown = false;
  const mc = new THREE.Vector3();
  const mouthAt = () => mouth.center(mc);
  const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const to = (p: typeof phase) => { phase = p; pt = 0; };
  function finishEat() {
    cc.setJaw(0); mouth.setOpen(0);
    cc.cat.setShape('eyes_closed', -1);
    cc.setFat(fat1);
    if (!grown) { grown = true; hooks.grow(total); }
    sfx.purr(0);
    to('off');
    hooks.end(total, count);
  }
  return {
    get active() { return phase !== 'off'; },
    start(fatTo) {
      t = 0; sent = arrived = 0; count = snacks.stack.length; total = growOf(snacks.stack); fat0 = cc.fat; fat1 = Math.max(fat0, fatTo); gulp = 0; grown = false;
      cc.cat.play('yawn', 0.35);
      sfx.ahh();
      to('open');
    },
    skip() {
      if (phase === 'eat' || phase === 'close') finishEat();
    },
    cancel() {
      if (phase === 'off') return;
      cc.setJaw(0); mouth.setOpen(0); cc.cat.setShape('eyes_closed', -1); cc.setFat(fat1); sfx.purr(0);
      to('off');
    },
    update(dt, camPos, camLook) {
      if (phase === 'off') return false;
      t += dt; pt += dt;
      // 카메라: 얼굴 앞 고정 + 아주 천천히 물러남
      const tall = innerWidth < innerHeight ? THREE.MathUtils.clamp(innerHeight / innerWidth / 1.2, 1, 1.6) : 1; // 폰 세로: 옆이 좁아 더 물러남
      const d = (DIST0 + (DIST1 - DIST0) * Math.min(1, t / 6)) * tall;
      camLook.copy(LOOK); camPos.copy(LOOK).addScaledVector(DIR, d);
      if (phase === 'open') {
        mouth.setOpen(ease(pt / OPEN_T) * (1 + 0.06 * Math.sin(pt * 9)));
        if (pt >= OPEN_T + 0.05) { to('feed'); next = 0; }
      } else if (phase === 'feed') {
        gulp = Math.max(0, gulp - dt * 5);
        mouth.setOpen(1 - 0.22 * Math.sin(gulp * Math.PI));
        next -= dt;
        if (next <= 0 && snacks.stack.length > 0) {
          next = GAP;
          const i = sent++;
          snacks.feedOne(mouthAt, (kind) => { arrived++; gulp = 1; hooks.nom(i, kind, mouthAt().clone()); });
        }
        if (arrived >= count && pt > 0.1) to('close');
      } else if (phase === 'close') { // 앙 다묾
        mouth.setOpen(Math.max(0, 1 - pt / 0.16));
        if (pt >= 0.16) { mouth.setOpen(0); sfx.gulp(); sfx.purr(S.feedT); cc.cat.setShape('eyes_closed', 0); to('eat'); }
      } else if (phase === 'eat') {
        const T = S.feedT;
        // 우물우물: 아래턱을 살짝씩(처음 2초만, 점점 느리게)
        const chew = pt < 2 ? Math.max(0, Math.sin(pt * CHEW_HZ * Math.PI * 2)) * (1 - pt / 2.4) * 7 : 0;
        cc.setJaw(chew);
        // 느린 눈 깜빡임: 스르르 감고(0.5초) 잠깐 감은 채 → 반쯤 뜸(흐뭇)
        const e = pt < 0.5 ? ease(pt / 0.5) : pt < 1.3 ? 1 : 1 - 0.65 * ease((pt - 1.3) / 0.7);
        cc.cat.setShape('eyes_closed', e);
        // 통!: 0.7초쯤 몸이 한 번 눈에 띄게 부풀었다(PUFF) 조금 커진 채 자리 잡음
        const k = Math.min(1, Math.max(0, (pt - 0.7) / 0.8));
        cc.setFat(fat0 + (fat1 - fat0) * ease(k) + PUFF * Math.sin(k * Math.PI) * (1 - k * 0.5));
        if (!grown && pt >= 0.7) { grown = true; hooks.grow(total); }
        if (pt >= T) finishEat();
      }
      return true;
    },
  };
}
