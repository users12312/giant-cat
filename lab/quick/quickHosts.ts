// 빠른 판 무대(거실 · 시장 · 빅캣): 같은 판(quickRound)에 물건 점수·새 판 되돌리기·능력 적용을 대 줌.
// 거실 = 이야기 판 거실 놀이(catHouse, quick 고리) 그대로 · 시장 = 시장 놀이(marketBoot quick) 그대로 · 빅캣 = 시장에서 판 시작과 함께 빅캣(lab/market/bigcat.ts).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { HR, setCatScale, stageOf } from '../../shared/houseScale';
import { itemRule } from '../house/catGrow';
import { TRAY } from '../house/catHouseWorld';
import { marketRule } from '../market/marketItems';
import type { CatHouse } from '../house/catHouse';
import type { MarketPlay } from '../market/marketPlay';
import type { Bigcat } from '../market/bigcat';
import { BOOST } from './quickBoost';
import { createShock } from './quickShock';
import { load, houseScaleOf, pawPushOf, pawBumpOf, heavierOf, shockOf, type QuickStage } from './quickSave';
import type { QuickRound, QKind } from './quickRound';

export interface QuickHost {
  kind: QuickStage;
  /** 크기 이름(위 글자) */
  name(): string;
  /** 새 판: 물건·자리를 처음으로 + 지금 능력 단계를 적용 */
  reset(): void;
  /** 매 화면(놀이 걸음 중일 때) */
  update(dt: number): void;
  /** 시험 손잡이 */
  raw: unknown;
}

/** 능력 단계 → 배수(앞발 힘) — 무대와 상관없이 */
function applyBoost() { const lv = load().lv; BOOST.paw = pawPushOf(lv.paw); BOOST.bump = pawBumpOf(lv.paw); }

export function houseHost(house: CatHouse, round: QuickRound): QuickHost {
  const shock = createShock({ scene: house.scene, player: house.player, physics: house.physics, radius: () => shockOf(load().lv.shock), onShock: () => round.shock() });
  return {
    kind: 'house', raw: house,
    name: () => house.grow.name(),
    reset() {
      applyBoost();
      const lv = load().lv, k = houseScaleOf(lv.size), st = stageOf(k);
      house.restart(); // 물건·고양이·집사를 처음으로(이야기 [한 판 더] 와 같음)
      house.grow.jumpTo(st);
      setCatScale(k); house.physics.resizeCat(); house.player.setGrowing(false);
      house.physics.setStage(st + heavierOf(lv.paw)); // 앞발 힘이 세면 한 단계 큰 물건도 밀림
      house.round.freeze(true); house.round.skipTo(0); // 이야기 판 하루 시계는 쉼(빠른 판이 60초를 셈)
      const S = RULES.quick.start, K = RULES.quick.kidsStart, SS = RULES.quick.studyStart, BS = RULES.quick.bedStart; // 상 위 머그를 바라보고 시작(첫 앞발이 바로 닿음) · 아이방·서재·안방 단계면 그 방(방을 다 받았을 때)
      const kids = lv.size >= RULES.quick.stage.kids && !!house.rooms?.loaded;
      const study = lv.size >= RULES.quick.stage.study && !!house.rooms?.studyLoaded;
      const bed = lv.size >= RULES.quick.stage.bed && !!house.rooms?.bedLoaded;
      house.rooms?.setOpen(kids, true);
      house.rooms?.setStudyOpen(study, true);
      house.rooms?.setBedOpen(bed, true);
      if (bed) house.player.reset(BS.x, BS.z, BS.yaw, 0);
      else if (study) house.player.reset(SS.x, SS.z, SS.yaw, 0);
      else if (kids) house.player.reset(K.x, K.z, K.yaw, 0);
      else house.player.reset(TRAY.x0 - S.gap * k / 0.4 - HR.move.half - HR.move.radius, S.z, S.yaw, 0);
    },
    update(dt) { shock.update(dt); },
  };
}
/** 거실 물건 점수(일 종류 × 물건 pts) */
export const houseValue = (kind: QKind, id: string) => (RULES.houseMission.grow.add[kind] ?? 1) * itemRule(id).pts;

export function marketHost(api: MarketPlay, scene: THREE.Scene, big: Bigcat, round: QuickRound, bigcat: boolean): QuickHost {
  const shock = createShock({ scene, player: api.player, physics: api.physics, radius: () => (bigcat ? 0 : shockOf(load().lv.shock)), onShock: () => round.shock() });
  api.round.setQuick(true);
  const me = new THREE.Vector3();
  api.round.listen({ // 시장 사건 → 빠른 판 동전 · 상인에게 잡힘 → 시간 -5초
    add: (k, id, p) => round.event(k, id ?? '', p ?? null),
    ate: (pts) => { const s = api.player.state; round.ate(pts, me.set(s.x, s.y + 0.3, s.z)); },
    caught: () => round.caught(),
  });
  let first = true, pieces = 0, acc = 0, accT = 0;
  const at = new THREE.Vector3();
  return {
    kind: bigcat ? 'bigcat' : 'market', raw: { api, big },
    name: () => (bigcat ? '빅캣' : api.grow.name()),
    reset() {
      applyBoost();
      if (!first) api.round.again(); // 물건·고양이·상인·빅캣을 처음으로(시장 [한 판 더] 와 같음)
      first = false;
      api.round.setQuick(true);
      api.physics.setStage(api.grow.stage + heavierOf(load().lv.paw));
      pieces = 0; acc = 0;
      if (!bigcat) { const M = RULES.quick.marketStart; api.player.reset(M.x, M.z, M.yaw, M.y); api.mw.focus(M.x, M.z, true); } // 과일 좌판 위에서
      if (bigcat) { // 빅캣 판: 시작하자마자 커짐 · 날뛰는 시간을 빠른 판 길이에 맞춤
        (RULES.bigCat as unknown as { secs: number }).secs = RULES.quick.bigSecs;
        big.start();
      }
    },
    update(dt) {
      shock.update(dt);
      if (!bigcat) return;
      const n = big.count() ?? 0; // 빅캣이 부순 조각 → 동전(자주 튀지 않게 0.25초씩 모아서)
      if (n > pieces) { acc += n - pieces; pieces = n; }
      accT += dt;
      if (acc > 0 && accT > 0.25) { accT = 0; const s = api.player.state; round.pieces(acc, at.set(s.x, s.ground + 2.2, s.z)); acc = 0; }
    },
  };
}
export const marketValue = (kind: QKind, id: string) => (RULES.houseMarket.grow.add[kind] ?? 1) * marketRule(id).pts;
