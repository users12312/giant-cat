// 조공 손맛: 던질 때 츄르가 '뿅' 커지며 손을 떠남 → 호를 그리며 날아감(mapLab) → 냥님 입에 닿으면
// 부스러기가 톡 튀고 '꿀꺽' 소리 + 냥님 몸이 한 번 꿀렁 부풀었다 돌아옴(mapCats gulp 스프링).
// 내가 바친 것만 진하게(소리·부스러기·큰 꿀렁). 같은 팀 다른 사람(AI)은 작은 꿀렁만, 상대 팀은 더 작게(쉬고 있을 때만 → 계속 흔들리지 않게).
// 한 번에 여러 개를 바치면 꿀꺽 소리가 조금씩 높아진다(연달아 먹는 맛).
import type * as THREE from 'three';
import { uiSfx } from '../src/ui/soundBtn';
import type { OreFx } from './mapOreFx';
import type { CatSlot } from './mapCats';

/** 연출 숫자(게임 숫자 아님). gulp* 는 mapCats 가 몸 스프링에 쓴다 */
export const TRIBUTE_FX = {
  popSec: 0.12, popScale: 1.2, // 손을 떠날 때 커졌다 돌아옴(날아가는 시간 중 앞쪽 몫)
  gulpMine: 0.55, gulpTeam: 0.22, gulpRival: 0.14, // 몸 스프링에 주는 힘
  gulpMax: 0.07, // 몸이 부푸는 최대 몫
  gulpK: 160, gulpC: 7, // 스프링(약 0.5초 주기로 두어 번 꿀렁이다 멎음)
  crumbN: 3, crumbSize: 0.08,
  soundGap: 0.06, // 꿀꺽 소리 사이 최소 간격(초)
  pitchStep: 0.035, pitchMax: 8, comboSec: 0.6, // 연달아 먹으면 음이 한 칸씩(최대 8칸) 올라감
};

export interface TributeFeel {
  /** 날아가는 동안 츄르 크기 배율(t = 0~1) */
  snackScale(t: number): number;
  /** 츄르가 냥님 입에 닿음. mine = 내가 바친 것, ours = 우리 팀 냥님 */
  land(at: THREE.Vector3, cat: CatSlot | null, mine: boolean, ours: boolean): void;
  update(dt: number): void;
}

export function createTributeFeel(fx: OreFx): TributeFeel {
  const F = TRIBUTE_FX, sfx = uiSfx();
  let gap = 0, combo = 0, comboT = 0;
  return {
    snackScale(t) {
      const k = t / (F.popSec / 0.6); // 날아가는 시간 약 0.55~0.8초 → 앞 0.12초쯤
      if (k >= 1) return 1;
      return k < 0.5 ? 0.5 + (k / 0.5) * (F.popScale - 0.5) :F.popScale + (1 - F.popScale) * ((k - 0.5) / 0.5);
    },
    land(at, cat, mine, ours) {
      if (!cat) return;
      if (mine) {
        cat.gulp(F.gulpMine, true);
        fx.burst(at, Math.random() < 0.5 ? 0xff9a3c : 0xffd08a, F.crumbN, 2.2, F.crumbSize * Math.min(3, Math.sqrt(cat.size)));
        if (gap <= 0) {
          gap = F.soundGap;
          combo = comboT > 0 ? Math.min(F.pitchMax, combo + 1) : 0;
          comboT = F.comboSec;
          sfx.gulp(1, (1 + combo * F.pitchStep) * Math.max(0.75, Math.pow(Math.max(1, cat.size), -0.08))); // 큰 냥님은 조금 낮게
        }
      } else cat.gulp(ours ? F.gulpTeam : F.gulpRival, false);
    },
    update(dt) { gap -= dt; comboT -= dt; },
  };
}
