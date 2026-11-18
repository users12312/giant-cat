// 간식 배달 — 입에 먹이는 장면(docs/배달-설계.md 1장 3·4, A2 다듬기): 입 앞 발판에 서면
//  ① 하품(yawn)처럼 고개를 들며 진짜 입선에서 아래턱만 조금 '앙'(climbMouth) → ② 등 탑 맨 위부터 간식이 하나씩 퐁퐁 입선으로 쏙(냠, 한 칸씩 올라가는 음)
//  → ③ 다물고 우물우물(아래턱) + 느린 눈 깜빡임(eyes_closed) + 골골 + 몸이 통! 부풀었다 조금 통통·복슬한 채로(chubby·fluffy) + "자람 +N"
//  → ④ 분홍 혀가 입선에서 나와 윗입술을 한 번 핥고 들어감 → ⑤ 결과 카드.
// 카메라: 조금 아래·옆(3/4)에서 머리부터 가슴·배까지 + 입 앞 발판의 나까지 넓게, 고정한 채 아주 천천히 물러나기만(돌지 않음, 흔들림 0). 누르면 ③~④ 건너뜀.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { growOf, type SnackKind } from '../../shared/climbSnack';
import type { ClimbCat } from './climbCat';
import type { ClimbMouth } from './climbMouth';
import type { ClimbSnacks } from './climbSnack';
import type { ClimbSfx } from '../../src/audio/sfxClimb';

const S = RULES.climb.snack;
// 장면 카메라(m, 46배 서 있는 자세): 바라볼 곳(턱 아래 가슴 앞) · 거기서 카메라 쪽(왼 앞·조금 아래) · 거리(폰 세로는 더 멀리).
// 입 앞 발판 위의 나도 보이게 발판보다 조금 위·얼굴보다 조금 아래. 구름 띠(58m 밖)는 장면 동안 끔(climbSky.setClouds)
const LOOK = new THREE.Vector3(2.5, 35.5, 32), DIR = new THREE.Vector3(14, 1.2, 22).normalize(), DIST = 35, DRIFT = 0.05;
const OPEN_T = 0.3, GAP = 0.27, CHEW_HZ = 2.6, PUFF = 0.6, JAW_OPEN = 9, LICK_AT = 1.6, LICK_T = 1.2;

export interface FeedHooks {
  /** 냠: i = 몇 번째(0~), 그 간식 · 입 자리 */
  nom(i: number, kind: SnackKind, at: THREE.Vector3): void;
  /** 다 먹고 통통해지는 순간(자람 합) */
  grow(total: number): void;
  /** 장면 끝(결과 카드) */
  end(total: number, count: number): void;
}

export interface ClimbFeed {
  readonly active: boolean;
  /** 시작: 끝 통통함(fatOf 로 계산한 값) */
  start(fatTo: number): void;
  /** 누르면: 먹는 중이면 끝으로 */
  skip(): void;
  /** 그만(처음부터 다시 등): 결과 카드 없이 장면만 정리 */
  cancel(): void;
  /** 매 프레임. 카메라 자리·바라볼 곳을 넣고 true(장면 중) */
  update(dt: number, camPos: THREE.Vector3, camLook: THREE.Vector3): boolean;
}

export function createClimbFeed(cc: ClimbCat, mouth: ClimbMouth, snacks: ClimbSnacks, sfx: ClimbSfx, hooks: FeedHooks): ClimbFeed {
  let phase: 'off' | 'open' | 'feed' | 'close' | 'eat' = 'off';
  let t = 0, pt = 0, next = 0, sent = 0, arrived = 0, total = 0, count = 0, fat0 = 0, fat1 = 0, gulp = 0, grown = false, licked = false;
  const mc = new THREE.Vector3();
  const mouthAt = () => mouth.center(mc);
  const ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  const to = (p: typeof phase) => { phase = p; pt = 0; };
  const tidy = () => { mouth.setJaw(0); mouth.setLick(0); cc.cat.setShape('eyes_closed', -1); cc.setFat(fat1); sfx.purr(0); };
  function finishEat() {
    tidy();
    if (!grown) { grown = true; hooks.grow(total); }
    to('off');
    hooks.end(total, count);
  }
  return {
    get active() { return phase !== 'off'; },
    start(fatTo) {
      t = 0; sent = arrived = 0; count = snacks.stack.length; total = growOf(snacks.stack); fat0 = cc.fat; fat1 = Math.max(fat0, fatTo); gulp = 0; grown = false; licked = false;
      cc.cat.play('yawn', 0.35);
      sfx.ahh();
      to('open');
    },
    skip() { if (phase === 'eat' || phase === 'close') finishEat(); },
    cancel() { if (phase === 'off') return; tidy(); to('off'); },
    update(dt, camPos, camLook) {
      if (phase === 'off') return false;
      t += dt; pt += dt;
      const tall = innerWidth < innerHeight ? THREE.MathUtils.clamp(innerHeight / innerWidth / 1.7, 1, 1.25) : 1; // 폰 세로: 옆이 좁아 더 물러남
      camLook.copy(LOOK); camPos.copy(LOOK).addScaledVector(DIR, DIST * tall * (1 + DRIFT * Math.min(1, t / 6)));
      if (phase === 'open') { // 앙: 입선에서 아래턱만 조금
        mouth.setJaw(JAW_OPEN * ease(pt / OPEN_T));
        if (pt >= OPEN_T + 0.25) { to('feed'); next = 0; }
      } else if (phase === 'feed') {
        gulp = Math.max(0, gulp - dt * 5);
        mouth.setJaw(JAW_OPEN * (1 - 0.6 * Math.sin(gulp * Math.PI)));
        next -= dt;
        if (next <= 0 && snacks.stack.length > 0) {
          next = GAP;
          const i = sent++;
          snacks.feedOne(mouthAt, (kind) => { arrived++; gulp = 1; hooks.nom(i, kind, mouthAt().clone()); });
        }
        if (arrived >= count && pt > 0.1) to('close');
      } else if (phase === 'close') { // 다묾
        mouth.setJaw(JAW_OPEN * Math.max(0, 1 - pt / 0.14));
        if (pt >= 0.14) { mouth.setJaw(0); sfx.gulp(); sfx.purr(S.feedT); cc.cat.setShape('eyes_closed', 0); to('eat'); }
      } else if (phase === 'eat') {
        // 우물우물: 처음 1.6초만, 점점 느리고 작게
        mouth.setJaw(pt < 1.6 ? Math.max(0, Math.sin(pt * CHEW_HZ * Math.PI * 2)) * (1 - pt / 1.9) * 6 : 0);
        // 느린 눈 깜빡임: 스르르 감고 잠깐 → 핥을 때 반쯤 뜸(흐뭇)
        cc.cat.setShape('eyes_closed', pt < 0.5 ? ease(pt / 0.5) : pt < 1.4 ? 1 : 1 - 0.6 * ease((pt - 1.4) / 0.6));
        // 통!: 0.6초쯤 몸이 눈에 띄게 부풀었다(PUFF, 장면 동안만) 조금 커진 채 자리 잡음
        const k = Math.min(1, Math.max(0, (pt - 0.6) / 0.9));
        cc.setFat(fat0 + (fat1 - fat0) * ease(k) + PUFF * Math.sin(k * Math.PI) * (1 - k * 0.4));
        if (!grown && pt >= 0.6) { grown = true; hooks.grow(total); }
        // 혀로 입가 한 번 핥기(아래턱도 살짝)
        const lk = (pt - LICK_AT) / LICK_T;
        mouth.setLick(lk);
        if (lk > 0 && lk < 1) mouth.setJaw(4 * Math.sin(Math.min(1, lk) * Math.PI));
        if (!licked && lk > 0.15) { licked = true; sfx.lick(); }
        if (pt >= Math.max(S.feedT, LICK_AT + LICK_T + 0.25)) finishEat();
      }
      return true;
    },
  };
}
