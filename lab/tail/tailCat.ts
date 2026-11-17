// 꼬리 뺏기 가운데 고양이 지휘(모델에 이미 있는 동작만 씀: idle_sit · groom · sit_to_stand · stand_to_sit · yawn · shake_off · paw_tap).
// 평소: 앉아 있음(idle_sit) → 가끔 그루밍, 아주 가끔 일어나 하품·몸 털고 다시 앉음.
// 시선: 꼬리를 든 사람이 다가오면 그쪽을 계속 봄(가까운 사람), 없으면 가끔 내 캐릭터를 힐끗.
// 받을 때: 갖다 준 사람 쪽으로 고개 + 느린 눈 깜빡임(고양이의 '좋아' 표시) + 하트(tailFx.hearts).
// 진치기 신호: 진치는 사람을 보며 일어나(섞기) 앞발 톡 → 잠깐 서 있다 다시 앉음(stand_to_sit). 숫자는 이 파일 맨 위(연출 값, 게임 규칙 아님).
import * as THREE from 'three';
import type { CatSlot } from '../mapCats';
import { RULES } from '../../shared/rules';
import { held, homeOf, type TagWorld } from '../../shared/tailTag';
import type { TailFx } from './tailFx';

const LOOK_R = 16; // 이 거리(고양이 얼굴에서 m) 안의 운반자를 봄
const IDLE = [7, 13] as const; // 앉아서 다음 작은 짓까지(초)
const GROOM = [2.5, 4.5] as const; // 그루밍 길이
const STAND_EVERY = 3; // 작은 짓 이 번에 한 번꼴로 일어나 하품·몸 털기
const THANK_SEC = 1.6; // 받은 뒤 갖다 준 사람을 보는 시간

type State = 'sit' | 'groom' | 'up' | 'stand' | 'down' | 'paw';

export function createTailCat(slot: CatSlot, w: TagWorld, fx: TailFx, meId: number) {
  let state: State = 'sit', t = 0, next = 4, thankT = 0, thankId = -1, blinkT = 0, scanT = 0, lookId = -1, idleN = 0, upAct: 'yawn' | 'shake_off' = 'yawn';
  const look = new THREE.Vector3(), head = new THREE.Vector3();
  const rr = (a: readonly [number, number]) => a[0] + Math.random() * (a[1] - a[0]);
  const L = () => RULES.town.catLength * slot.size;
  const sit = (fade = 0.45) => { slot.play('idle_sit', fade); state = 'sit'; t = 0; next = rr(IDLE); };
  sit(0);

  /** 고양이 머리 위(하트 자리) */
  function headTop(out = head) {
    const c = slot.center, p = slot.place;
    return out.set(c.x + p.fx * L() * 0.32, slot.y + L() * 0.62, c.z + p.fz * L() * 0.32);
  }
  function lookAtPlayer(id: number, engaged: boolean) {
    const p = w.players[id];
    slot.look(look.set(p.x, 1, p.z), engaged);
  }

  return {
    headTop,
    /** 새 판: 앉음 */
    reset() { thankT = 0; blinkT = 0; slot.squint(-1); sit(0.3); },
    /** 꼬리를 넘기러 옴(이벤트 순간): 그 사람 쪽으로 고개 */
    onDeliver(id: number) { thankId = id; thankT = THANK_SEC; },
    /** 꼬리 하나가 입에 닿음: 하트 + 느린 눈 깜빡임 */
    onFed(gold: boolean, mine: boolean) {
      fx.hearts(headTop(), gold ? 5 : mine ? 2 : 1, gold);
      if (blinkT <= 0) blinkT = 0.5;
    },
    /** 진치기 신호: 진치는 사람을 보며 일어나 앞발 톡(동작이 신호 시간 끝에 닿게 바로 시작) */
    onPawWarn(camper: number) {
      if (camper >= 0) { lookAtPlayer(camper, true); thankT = 0; }
      slot.play('paw_tap', 0.4); state = 'paw'; t = 0;
    },
    update(dt: number) {
      t += dt;
      // 느린 눈 깜빡임(감았다 천천히 뜸)
      if (blinkT > 0) { blinkT -= dt; const k = blinkT > 0.3 ? 1 - (blinkT - 0.3) / 0.2 : blinkT / 0.3; slot.squint(Math.max(0, Math.min(1, k)) * 0.9); if (blinkT <= 0) slot.squint(-1); }
      // 동작 차례
      const cur = slot.current();
      if (state === 'sit' && t > next) {
        idleN++;
        if (idleN % STAND_EVERY === 0) { upAct = Math.random() < 0.6 ? 'yawn' : 'shake_off'; slot.play('sit_to_stand', 0.3); state = 'up'; t = 0; }
        else { slot.play('groom', 0.4); state = 'groom'; t = 0; next = rr(GROOM); }
      } else if (state === 'groom' && t > next) sit();
      else if (state === 'up' && t > 1.15) { slot.play(upAct, 0.3); state = 'stand'; t = 0; }
      else if (state === 'stand' && t > (upAct === 'yawn' ? 2.4 : 1.3)) { slot.play('stand_to_sit', 0.3); state = 'down'; t = 0; }
      else if (state === 'paw' && cur !== 'paw_tap' && t > 1.6) { slot.play('stand_to_sit', 0.35); state = 'down'; t = 0; } // 톡 뒤 잠깐 섰다 앉음
      else if (state === 'down' && (cur === 'idle_sit' || t > 1.7)) { if (cur !== 'idle_sit') slot.play('idle_sit', 0.3); state = 'sit'; t = 0; next = rr(IDLE); }
      // 시선: 고맙다(갖다 준 사람) → 다가오는 운반자(가까운 사람) → 가끔 나
      if (state === 'paw') return;
      if (thankT > 0) { thankT -= dt; lookAtPlayer(thankId, true); return; }
      if ((scanT -= dt) <= 0) {
        scanT = 0.4;
        const f = homeOf(0);
        let best = LOOK_R; lookId = -1;
        for (const p of w.players) { if (held(p) === 0) continue; const d = Math.hypot(p.x - f.x, p.z - f.z); if (d < best) { best = d; lookId = p.id; } }
        if (lookId < 0) { const me = w.players[meId]; if (me && Math.hypot(me.x - f.x, me.z - f.z) < LOOK_R) lookId = -2; }
      }
      if (lookId >= 0) lookAtPlayer(lookId, true);
      else if (lookId === -2) lookAtPlayer(meId, false);
      else slot.look(null);
    },
  };
}
export type TailCat = ReturnType<typeof createTailCat>;
