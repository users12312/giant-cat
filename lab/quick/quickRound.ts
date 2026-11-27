// 빠른 판 한 판(60초): 물건 사건마다 생선 동전(물건 표 점수 × coin.mul, 연쇄면 ×2·×3) · 먹기 · 빅캣 조각 · 잡히면 시간 -5초 → 시간 끝 = onEnd.
// 무대(거실·시장·빅캣)와 상관없이 같은 셈: 물건 점수는 무대가 valueOf 로 줌(거실 itemRule · 시장 marketRule). 숫자 RULES.quick
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { QuickHud } from './quickHud';

const QR = RULES.quick, CO = QR.coin;
export type QKind = 'fall' | 'topple' | 'break' | 'mission';
export interface RoundStats { coins: number; best: number; broken: number; events: number; caught: number; ate: number; pieces: number; shocks: number }

export function createQuickRound(o: { hud: QuickHud; valueOf: (kind: QKind, id: string) => number; onEnd: (s: RoundStats) => void; coinSfx?: (n: number) => void }) {
  let t = 0, left: number = QR.secs, running = false, chain = 0, chainT = -99;
  let s: RoundStats = { coins: 0, best: 1, broken: 0, events: 0, caught: 0, ate: 0, pieces: 0, shocks: 0 };
  const mult = () => 1 + CO.chain.filter((c) => chain >= c).length;
  function give(n: number, at?: THREE.Vector3 | null) {
    if (n <= 0) return;
    s.coins += n;
    o.hud.coins(s.coins); o.hud.fly(n, at);
    o.coinSfx?.(n);
  }
  return {
    get running() { return running; },
    get left() { return left; },
    get stats() { return { ...s, t: +t.toFixed(1), left: +left.toFixed(1), chain, mult: mult() }; },
    start() {
      t = 0; left = QR.secs; running = true; chain = 0; chainT = -99;
      s = { coins: 0, best: 1, broken: 0, events: 0, caught: 0, ate: 0, pieces: 0, shocks: 0 };
      o.hud.coins(0, false); o.hud.time(left); o.hud.chain(1, 0);
    },
    /** 물건이 떨어짐·쓰러짐·깨짐 */
    event(kind: QKind, id: string, at?: THREE.Vector3 | null) {
      if (!running || kind === 'mission') return;
      if (t - chainT <= CO.window) chain++; else chain = 1;
      chainT = t;
      const m = mult(); s.best = Math.max(s.best, m);
      if (kind === 'break') s.broken++;
      s.events++;
      o.hud.chain(m, chain);
      give(Math.max(CO.min, Math.round(o.valueOf(kind, id) * CO.mul)) * m, at ? at.clone().setY(at.y + 0.05) : null);
    },
    /** 떨어진 먹을 것을 먹음 */
    ate(pts: number, at?: THREE.Vector3 | null) { if (!running) return; s.ate++; give(Math.max(CO.min, Math.round(pts * CO.eat)), at); },
    /** 빅캣이 부순 조각 n 개 */
    pieces(n: number, at?: THREE.Vector3 | null) { if (!running || n <= 0) return; s.pieces += n; give(Math.round(n * CO.big * mult()), at); },
    /** 쿵 범위가 터짐(정산 줄용) */
    shock() { if (running) s.shocks++; },
    /** 잡힘: 남은 시간 -caught 초(동전은 그대로) */
    caught() { if (!running) return; s.caught++; left = Math.max(0, left - QR.caught); o.hud.minus(QR.caught); o.hud.time(left); },
    update(dt: number) {
      if (!running) return;
      t += dt; left -= dt;
      if (chain > 0 && t - chainT > CO.window) { chain = 0; o.hud.chain(1, 0); }
      o.hud.time(left);
      if (left <= 0) { running = false; o.hud.chain(1, 0); o.onEnd({ ...s }); }
    },
    /** 시험용: 남은 시간을 이 초로 */
    skipTo(sec: number) { left = sec; },
    stop() { running = false; },
  };
}
export type QuickRound = ReturnType<typeof createQuickRound>;
