// 냥님 목소리: 녹음 야옹·그르릉·골골(public/sounds, src/audio/sfx.ts catVoice)을 냥님 일에 맞춰 울린다.
// 먹이를 받으면 가끔 그르릉·야옹, 꾹꾹이는 골골, 하품·기지개 뒤엔 가끔 야옹, 단계가 오르면 크게 야옹.
// 냥님이 클수록 낮고 느리게(크기감), 내 광부가 멀수록 작게(큰 냥님은 더 멀리까지 들림). 너무 자주 울지 않게 간격을 둔다.
// 소리 단추와 같은 묶음(uiSfx)이라 끄면 같이 꺼진다. 숫자는 shared/rules.ts catVoice.
import { uiSfx } from '../src/ui/soundBtn';
import { RULES } from '../shared/rules';

export interface CatVoice {
  /** 먹이 하나가 냥님 입에 닿음(mine = 내가 던진 것) */
  fed(mine: boolean): void;
  /** 쉬는 동작 하나를 시작함 */
  action(a: string): void;
  /** 매 프레임: 내 광부와 냥님 거리(m), 냥님 크기 배율, 성장 단계 번호 */
  update(dt: number, dist: number, size: number, stage: number): void;
}

export function createCatVoice(): CatVoice {
  const sfx = uiSfx(), V = RULES.catVoice;
  let gap = 1, dist = 0, size = 1, lastStage = -1;
  const loud = () => Math.max(0, 1 - dist / (V.hearM * Math.sqrt(Math.max(1, size))));
  const rate = () => Math.max(V.rateMin, Math.pow(Math.max(1, size), -V.rateK));
  function say(kind: 'meow' | 'trill' | 'purr', k = 1, seconds?: number) {
    if (gap > 0) return;
    const v = loud() * k * V.volume;
    if (v < 0.04) return;
    if (sfx.catVoice(kind, v, rate(), seconds)) gap = kind === 'purr' ? (seconds ?? V.purrSec) + V.gapSec : V.gapSec;
  }
  return {
    fed(mine) {
      if (Math.random() < (mine ? V.fedMine : V.fedOther)) say(Math.random() < V.fedTrill ? 'trill' : 'meow', mine ? 1 : 0.7);
    },
    action(a) {
      if (a === 'kneading') say('purr', 0.9, V.purrSec);
      else if ((a === 'yawn' || a === 'stretch' || a === 'idle_sit') && Math.random() < V.idleMeow) say(Math.random() < 0.5 ? 'meow' : 'trill', 0.75);
    },
    update(dt, d, s, stage) {
      gap -= dt; dist = d; size = s;
      if (lastStage >= 0 && stage > lastStage) { gap = 0; say('meow', 1.2); } // 단계가 오름: 크게 한 번
      lastStage = stage;
    },
  };
}
