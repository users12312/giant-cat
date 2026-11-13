// 신바람 연결: 내 게이지를 shared/fever.ts 와 같은 식으로 미리 계산해 막대(src/ui/fever.ts)에 그린다.
// 혼자 모드: 이 값이 전부(값·치는 간격에 그대로 씀). 온라인: 미리 그리기만 하고, 서버가 캐기 응답('hp'·'mined')에 실어 준 g·fe 로 맞춘다.
//   온라인에서는 신바람 시작을 서버가 알려 줄 때만 켠다(폰이 먼저 켰다 꺼지는 깜빡임 방지). 숫자는 shared/rules.ts fever.
import { createFeverBar } from '../src/ui/fever';
import { uiSfx } from '../src/ui/soundBtn';
import { feverGauge, feverHit, feverOn, feverSwingMul, newFever } from '../shared/fever';

const SHOW_AFTER_MS = 3000; // 마지막으로 친 뒤 이만큼은 막대를 그대로 보임(화면 표시 값)

export interface MapFever {
  /** 내 곡괭이가 광석에 닿은 순간(내려치는 순간) */
  hit(): void;
  /** 지금 신바람인가 */
  on(): boolean;
  /** 치는 간격 배율(신바람 0.5, 아니면 1) */
  swingMul(): number;
  /** 온라인: 서버 값으로 맞춤. g = 0~100, fe = 신바람 끝(서버 ms), off = 서버 시계 - 내 시계(ms) */
  fromServer(g: number, fe: number | undefined, off: number): void;
  /** 새 판: 처음부터 */
  reset(): void;
  /** 매 프레임. nearOre = 광석 앞(막대를 보임) */
  update(nearOre: boolean): void;
}

export function createMapFever(ui: HTMLElement, online: boolean): MapFever {
  const bar = createFeverBar(ui);
  const sfx = uiSfx(); // 소리 단추와 같은 묶음
  let s = newFever(), was = false;
  return {
    hit() { feverHit(s, Date.now(), !online); },
    on: () => feverOn(s, Date.now()),
    swingMul: () => feverSwingMul(s, Date.now()),
    fromServer(g, fe, off) {
      const now = Date.now();
      s = fe ? { g: 0, at: now, until: fe - off } : { g: Math.min(0.99, Math.max(0, g / 100)), at: now, until: 0 };
    },
    reset() { s = newFever(); },
    update(nearOre) {
      const now = Date.now(), on = feverOn(s, now);
      if (on && !was) sfx.upgrade(); // 신바람 시작: 곡괭이 올리기와 같은 반짝 소리
      was = on;
      const recent = s.at > 0 && now - s.at < SHOW_AFTER_MS; // 광석이 깨져 잠깐 '광석 앞'이 아니어도 깜빡이지 않게
      bar.set({ show: nearOre || on || recent, frac: feverGauge(s, now), on });
    },
  };
}
