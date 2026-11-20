// 거실 놀이 '오늘의 말썽' 5개: 화면 한쪽 작은 목록 → 해내면 띵 소리와 체크 + 엉망 게이지(catRound) 를 채움.
// 목록·숫자는 shared/rules/houseMission.ts. 집사가 붙으면 seen() 으로 '몰래' 판정(지금은 못 보면 늘 몰래).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { CatPlayer } from '../catmove/catPlayer';
import type { HousePhysics } from './catPhysics';

const MR = RULES.houseMission;
const CSS = `
.hm-list{position:fixed;left:calc(10px + env(safe-area-inset-left));top:calc(54px + env(safe-area-inset-top));z-index:21;background:rgba(255,248,236,.86);
  border-radius:14px;padding:6px 10px 7px;font:600 12px/1.45 system-ui,"Malgun Gothic",sans-serif;color:#3b322b;box-shadow:0 2px 10px rgba(60,40,20,.15);pointer-events:none;min-width:168px}
.hm-list b{display:block;font-size:12px;color:#8a6f58;margin-bottom:2px}
.hm-list li{list-style:none;display:flex;gap:7px;align-items:center;transition:color .3s}
.hm-list li i{width:15px;height:15px;border-radius:5px;border:2px solid #b49a83;box-sizing:border-box;flex:none;position:relative;transition:all .25s}
.hm-list li.ok{color:#a3907f;text-decoration:line-through}
.hm-list li.ok i{background:#f2a63b;border-color:#f2a63b;transform:scale(1.15)}
.hm-list li.ok i::after{content:"";position:absolute;left:3px;top:0;width:4px;height:8px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}
.hm-list li.pop{animation:hm-pop .5s}
@keyframes hm-pop{40%{transform:scale(1.12)}}
body.clean .hm-list{display:none}
`;

/** seat = 집사가 앉는 소파 자리(x,z), seen = 지금 집사가 고양이를 보고 있나(집사 모듈이 붙으면) */
export function createMissions(player: CatPlayer, physics: HousePhysics, seat: { x: number; z: number }, onMark: (id: string) => void, seenFn: () => boolean = () => false) {
  let seen = seenFn;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const box = document.createElement('ul'); box.className = 'hm-list';
  box.innerHTML = '<b>오늘의 말썽</b>' + MR.list.map((m) => `<li data-id="${m.id}"><i></i>${m.text}</li>`).join('');
  document.body.appendChild(box);

  const done = new Set<string>();
  let t = 0, finished = false, yarnRolled = 0;
  const lastYarn = new THREE.Vector3(NaN, 0, 0);
  function mark(id: string) {
    if (done.has(id) || finished) return;
    done.add(id);
    const li = box.querySelector(`li[data-id="${id}"]`);
    li?.classList.add('ok', 'pop');
    player.sfx.check();
    onMark(id);
    if (done.size === MR.list.length) finished = true;
  }
  function reset() {
    done.clear(); finished = false; t = 0; yarnRolled = 0; lastYarn.set(NaN, 0, 0);
    box.querySelectorAll('li').forEach((li) => li.classList.remove('ok', 'pop'));
  }

  return {
    done: () => [...done],
    reset,
    /** 집사가 붙으면: 지금 고양이를 보고 있나 */
    setSeen(fn: () => boolean) { seen = fn; },
    /** 매 화면: 판정 */
    update(dt: number) {
      if (!finished) t += dt;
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
