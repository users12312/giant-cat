// 하루 무늬: 한국 시각 새벽 4시마다 바뀌는 냥님 털 디자인(shared/coat.ts)을 청년냥·왕냥 모델에 입힌다.
// ?day=YYYY-MM-DD 로 날짜를 바꿔 시험한다. 온라인이면 서버가 알려 주는 날짜(CatView.day)를 따른다(?day 가 있으면 그게 우선).
// 지금 coatShader 가 하는 일은 털 색조·채도·명도뿐이다(줄무늬·점 같은 무늬 그림은 아직 없음, coatShader.ts 의 TODO).
// 왕냥에도 기본으로 입힌다(11-06 확인). ?coatKing=0 이면 청년냥만.
import { coatForDay, gameDayKst, type CoatDesign } from '../shared/coat';
import type { CatLod } from '../src/cat/catLod';

/** 무늬를 받을 것(냥님 모델 또는 팀 색을 곱해 넘기는 포장) */
export type CoatTarget = Pick<CatLod, 'setCoat'>;

// coat.ts 의 무늬 순서는 2026-01-01 부터 센다(그 전 날짜는 계산이 깨짐). 위쪽 끝은 너무 먼 날짜가 계산을 오래 붙잡지 않게 막는다
const DAY_MIN = Date.UTC(2026, 0, 1), DAY_MAX = Date.UTC(2099, 11, 31);
const CHECK_SEC = 30; // 혼자 모드: 새벽 4시가 지났는지 이만큼마다 확인

/** 'YYYY-MM-DD' 모양이고 실제 있는 날이며 2026-01-01 ~ 2099-12-31 이면 그대로, 아니면 null */
export function validDay(s: string | null | undefined): string | null {
  const m = s ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(s) : null;
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null; // 2026-02-31 같은 날
  return t >= DAY_MIN && t <= DAY_MAX ? m[0] : null;
}

export interface DayCoat {
  /** 지금 입고 있는 날짜 */
  readonly day: string;
  readonly design: CoatDesign;
  /** 냥님 모델을 등록: 지금 무늬를 바로 입히고, 날짜가 바뀌면 다시 입힌다. king = 왕냥 모델인가. 팀 색을 곱해 입히려고 setCoat 만 받는다(mapCats) */
  add(cat: CoatTarget, king: boolean): void;
  /** 서버가 알려 준 날짜(?day 로 고정했으면 무시) */
  setServerDay(day: string): void;
  /** 매 프레임: 혼자 모드에서 날이 바뀌었는지 가끔 확인 */
  update(dt: number): void;
  /** 글자판에 덧붙일 짧은 한 줄 */
  label(): string;
}

/** rawDay = ?day 값(없으면 null), kingOn = 왕냥에도 입힐지(?coatKing=1) */
export function createDayCoat(rawDay: string | null, kingOn: boolean): DayCoat {
  const forced = validDay(rawDay);
  const todayKst = () => validDay(gameDayKst(new Date())) ?? '2026-01-01'; // 컴퓨터 시계가 이상해도 무늬 계산이 깨지지 않게
  let day = forced ?? todayKst();
  let design = coatForDay(day);
  let fromServer = false, chk = CHECK_SEC;
  const list: { cat: CoatTarget; king: boolean }[] = [];

  const paint = (e: { cat: CoatTarget; king: boolean }) => { if (!e.king || kingOn) e.cat.setCoat(design); };
  function change(d: string) {
    if (d === day) return;
    day = d; design = coatForDay(d);
    for (const e of list) paint(e);
  }

  return {
    get day() { return day; },
    get design() { return design; },
    add(cat, king) { const e = { cat, king }; list.push(e); paint(e); },
    setServerDay(d) {
      const v = forced ? null : validDay(d); // 서버 값도 모양을 확인(coatForDay 가 이상한 글자에 깨지지 않게)
      if (!v) return;
      fromServer = true;
      change(v);
    },
    update(dt) {
      if (forced || fromServer) return;
      chk -= dt;
      if (chk > 0) return;
      chk = CHECK_SEC;
      change(todayKst());
    },
    label() {
      const bad = rawDay !== null && !forced ? ' · ?day 틀림' : '';
      return `무늬 ${design.nameKo} (${day.slice(5)})${forced ? ' ?day' : ''}${kingOn ? '' : ' · 청년냥만'}${bad}`;
    },
  };
}
