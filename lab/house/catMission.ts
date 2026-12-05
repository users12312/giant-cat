// 거실 놀이 왼쪽 위 작은 판(말썽 게이지 구간을 지나면 자람): '다음 크기가 되면 넘어뜨릴 수 있는 것'(큰 것부터 넷) + 이번 판 가장 큰 것.
// 커지면 판이 통통 튀며 다음 목록으로 바뀜. 필요 크기 = shared/rules/houseMission.ts items(need), 크기 이름 = rules/houseSize.ts stages.
// 옛 '오늘의 말썽' 5개(머그 깨기·집사 자리…)는 판정만 남김: done() 은 시험 기록용이고 게이지에는 들어가지 않음(onMark 는 부르기만).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { CatPlayer } from '../catmove/catPlayer';
import type { HousePhysics } from './catPhysics';

const MR = RULES.houseMission, ST = RULES.houseSize.stages;
const CSS = `
.hm-list{position:fixed;left:calc(10px + env(safe-area-inset-left));top:calc(54px + env(safe-area-inset-top));z-index:21;background:rgba(255,248,236,.86);
  border-radius:14px;padding:6px 10px 7px;font:600 12px/1.4 system-ui,"Malgun Gothic",sans-serif;color:#3b322b;box-shadow:0 2px 10px rgba(60,40,20,.15);pointer-events:none;
  max-width:min(46vw,210px);transition:transform .25s}
.hm-list b{display:block;font-size:12px;color:#c2611f;font-weight:800}
.hm-list p{margin:1px 0 0;font-weight:700}
.hm-list i{display:block;font-style:normal;font-size:11px;color:#8a6f58;margin-top:3px}
.hm-list i:empty{display:none}
.hm-list.pop{animation:hm-pop .5s}
.hm-list.low{top:calc(92px + env(safe-area-inset-top))}
@keyframes hm-pop{40%{transform:scale(1.1)}}
@media (min-width:900px){.hm-list{max-width:330px}} /* PC: 이름 넷이 '노트/북'처럼 잘려 접히던 것 */
@media (max-width:899px){body.hg-on .hm-list{top:calc(104px + env(safe-area-inset-top));max-width:min(64vw,250px);padding:5px 9px 6px}} /* 폰: 가운데 '다음 목표' 줄(goalHud) 밑으로 비켜나고 넓게(이름 넷이 세 줄로 접히던 것) */
body.clean .hm-list{display:none}
`;

/** seat = 집사가 앉는 소파 자리(x,z), seen = 지금 집사가 고양이를 보고 있나(집사 모듈이 붙으면) */
export function createMissions(player: CatPlayer, physics: HousePhysics, seat: { x: number; z: number }, onMark: (id: string) => void, seenFn: () => boolean = () => false) {
  let seen = seenFn;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const box = document.createElement('div'); box.className = 'hm-list';
  box.innerHTML = '<b></b><p></p><i></i>';
  document.body.appendChild(box);
  const [title, list, best] = [...box.children] as HTMLElement[];
  let stageFn: () => number = () => 0, bestFn: () => string = () => '';
  let shownStage = -1, shownBest = '';

  /** 이 단계(need)에서 넘어뜨릴 수 있게 되는 것: 무거운(큰) 것부터 이름 넷(의자 넷은 하나로) */
  function namesFor(need: number) {
    const seenL = new Set<string>();
    return physics.items().filter((i) => (MR.items[i.id] ?? MR.items['shelf:' + i.id.replace(/\d+$/, '')])?.need === need)
      .sort((a, b) => b.mass - a.mass).map((i) => i.label).filter((l) => !seenL.has(l) && seenL.add(l)).slice(0, 4);
  }
  function show() {
    const s = Math.min(ST.length - 1, stageFn()), b = bestFn();
    if (s !== shownStage) {
      const last = s >= ST.length - 1;
      title.textContent = last ? '지금 넘어뜨릴 수 있는 것' : `${ST[s + 1].name}가 되면`;
      list.textContent = namesFor(last ? s : s + 1).join(' · ');
      box.classList.toggle('low', false); // (옛 거대 고양이 알림 밑으로 내리던 자리 — 지금은 위 알림이 없음)
      if (shownStage >= 0) { box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop'); }
      shownStage = s;
    }
    if (b !== shownBest) { shownBest = b; best.textContent = b ? `가장 큰 것: ${b}` : ''; }
  }

  // ---- 옛 말썽 판정(게이지에는 안 들어감) ----
  const done = new Set<string>();
  let t = 0, yarnRolled = 0;
  const lastYarn = new THREE.Vector3(NaN, 0, 0);
  function mark(id: string) {
    if (done.has(id)) return;
    done.add(id);
    onMark(id);
  }
  function reset() {
    done.clear(); t = 0; yarnRolled = 0; lastYarn.set(NaN, 0, 0); shownStage = -1; shownBest = '';
  }

  return {
    done: () => [...done],
    reset,
    /** 크기 단계·이번 판 가장 큰 것(catGrow·catRound)을 붙임 */
    attach(stage: () => number, biggest: () => string) { stageFn = stage; bestFn = biggest; show(); },
    /** 집사가 붙으면: 지금 고양이를 보고 있나 */
    setSeen(fn: () => boolean) { seen = fn; },
    /** 매 화면: 판 고침 + 옛 말썽 판정 */
    update(dt: number) {
      t += dt;
      show();
      const items = physics.items();
      const by = (id: string) => items.find((i) => i.id === id);
      if (items.some((i) => (i.id === 'mug' || i.id === 'mug2') && i.broken)) mark('mug');
      const pl = by('succulent'); if (pl && (pl.broken || pl.y < MR.floorY)) mark('plant');
      const s = player.state;
      if (s.ground >= MR.backY && s.z > 1.43 && s.x > -0.85 && s.x < 1.55) mark('sofaBack');
      if ((s.mode === 'sit' || s.mode === 'loaf' || s.mode === 'lieDown') && s.ground > 0.3 && Math.hypot(s.x - seat.x, s.z - seat.z) < MR.seatR) mark('seat');
      const y = by('yarn');
      if (y) {
        if (!Number.isNaN(lastYarn.x) && !seen()) yarnRolled += Math.hypot(y.x - lastYarn.x, y.z - lastYarn.z);
        lastYarn.set(y.x, y.y, y.z);
        if (yarnRolled >= MR.yarnRoll) mark('yarn');
      }
    },
    elapsed: () => t,
  };
}
