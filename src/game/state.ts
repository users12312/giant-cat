// 내 게임 숫자(돌·밥·츄르·먹인 횟수). 지금은 폰 안에서만 계산 — 나중에 서버가 같은 모양으로 바꿔 끼운다.
import { RULES } from '../../shared/rules';

export interface GameState {
  stones: number;
  food: number;
  churu: number;
  feeds: number; // 내가 먹인 횟수
  hits: number; // 캔 횟수(첫 3번 보장용)
}

type Listener = (s: Readonly<GameState>) => void;

/** 날아가는 중인 밥 개수(안내용) */
export const flight = { count: 0 };
const state: GameState = { stones: 0, food: 0, churu: 0, feeds: 0, hits: 0 };
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((f) => f(state));

export const game = {
  get: (): Readonly<GameState> => state,
  subscribe(fn: Listener) { listeners.add(fn); fn(state); return () => listeners.delete(fn); },

  /** 바위 한 번 치기 → 얻은 돌 수(반짝돌이면 gemValue) */
  mine(): { stones: number; gem: boolean } {
    state.hits++;
    const guaranteed = state.hits <= RULES.mining.guaranteedFirstHits;
    const gem = !guaranteed && Math.random() < RULES.mining.gemChance;
    const gain = gem ? RULES.mining.gemValue : RULES.mining.stonesPerHit;
    state.stones += gain;
    emit();
    return { stones: gain, gem };
  },

  buy(kind: 'food' | 'churu'): boolean {
    const price = RULES.exchange[kind];
    if (state.stones < price) return false;
    state.stones -= price;
    state[kind]++;
    emit();
    return true;
  },

  /** 먹일 것 하나 꺼내기(밥 먼저, 없으면 츄르). 없으면 null */
  takeFood(): 'food' | 'churu' | null {
    const k = state.food > 0 ? 'food' : state.churu > 0 ? 'churu' : null;
    if (k) { state[k]--; emit(); }
    return k;
  },
  addFeed() { state.feeds++; emit(); },
  hasFood: () => state.food + state.churu > 0,
};

/** 튜토리얼을 이미 끝냈는지(브라우저에 기억) */
export function tutorialDone(): boolean {
  try { return localStorage.getItem('bigcat.tutorialDone') === '1'; } catch { return false; }
}
export function markTutorialDone() {
  try { localStorage.setItem('bigcat.tutorialDone', '1'); } catch { /* 기억 못 해도 괜찮음 */ }
}
