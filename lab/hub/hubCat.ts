// 광장 가운데 전국 고양이: mapCats 고정 자리 슬롯(꼬리 뺏기 가운데 고양이와 같은 방식)을 돌 단 방석 위에 앉히고, 모델에 있는 동작만으로 살아 있게 지휘한다.
// 평소: 앉아 있음 → 가끔 그루밍, 몇 번에 한 번 일어나 하품·기지개·몸 털고 다시 앉음. 내가 가까이 오면 나를 봄.
// 쓰다듬기: 나를 보며 느린 눈 깜빡임 + 하트(보상 없음). 반김(광장으로 돌아옴, hubGrow): 앉은 채 나를 보며 아주 느린 눈 깜빡임 + 크기 '뿅' + 반짝(화면 흔들림 없음).
// 숫자는 연출 값(게임 규칙 아님). 보이는 크기는 hubNation 이 rules.hub.catSize 사이로 정해 준다.
import * as THREE from 'three';
import { createCatSlot, type CatSlot } from '../mapCats';
import { stageOfSize } from '../../shared/growth';
import type { TailFx } from '../tail/tailFx';
import { CAT_C, CAT_DIR, catFace } from './hubPlace';

const IDLE = [6, 11] as const, GROOM = [2.5, 4.5] as const, STAND_EVERY = 3, LOOK_R = 20;
type State = 'sit' | 'groom' | 'up' | 'stand' | 'down';
const rr = (a: readonly [number, number]) => a[0] + Math.random() * (a[1] - a[0]);
const L_PER = 1.9; // rules.town.catLength(1배 몸길이 m)와 같은 값을 slot.size 로 곱해 씀

export interface HubCatOpts { scene: THREE.Scene; sun: THREE.DirectionalLight; seatY: number; size: number; full(): boolean; light: boolean; fx: TailFx }

export async function createHubCat(o: HubCatOpts) {
  const slot: CatSlot = await createCatSlot({
    scene: o.scene, team: 0, role: 'mine', size: o.size, stage: stageOfSize(o.size),
    spot: { face: catFace(o.size), dir: CAT_DIR, yaw: 0, seatY: o.seatY },
    light: o.light, lightFrac: [0.3, 0.26], full: o.full, shake: false, sun: o.sun,
  });
  let state: State = 'sit', t = 0, next = 12, idleN = 0, upAct: 'yawn' | 'shake_off' | 'stretch' = 'yawn';
  let blinkT = 0, blinkD = 0.9, petT = 0, pop = 0, shown = o.size;
  const look = new THREE.Vector3(), head = new THREE.Vector3();
  const sit = (fade = 0.45) => { slot.play('idle_sit', fade); state = 'sit'; t = 0; next = rr(IDLE); };
  sit(0); next = 12; // 처음 몇 초는 가만히 앉아 나를 봄(첫인상)
  const L = () => L_PER * slot.size;

  /** 머리 꼭대기(띠·하트 자리) */
  function headTop(out = head) {
    const p = slot.place;
    return out.set(CAT_C.x + p.fx * L() * 0.3, slot.y + L() * 0.86, CAT_C.z + p.fz * L() * 0.3);
  }

  return {
    slot, headTop,
    /** 지금 보이는 크기(배) */
    get size() { return shown; },
    /** 몸 막힘 반지름 */
    bodyR: () => slot.body().r,
    /** 쓰다듬기: 나를 보며 느린 눈 깜빡임 + 하트 */
    pet() { blinkT = blinkD = 0.9; petT = 2.5; o.fx.hearts(headTop().setY(slot.y + L() * 0.55), 3); },
    /** 반김(광장으로 돌아옴): 하던 동작을 앉기로 · 나를 보며 아주 느린 눈 깜빡임 · 크기를 to 로 '뿅'(quiet = 넘김: 반짝 없이 바로) */
    happy(to: number, quiet = false) {
      const grew = Math.abs(to - shown) > 1e-3; shown = to;
      if (quiet) { if (grew) pop = 0; return; }
      if (state !== 'sit') sit(0.35);
      next = Math.max(next, 6); blinkT = blinkD = 1.6; petT = 3.2;
      if (grew) pop = 1;
      o.fx.pop(headTop().setY(slot.y + L() * 0.62), [0xffc94a, 0xfff6e3, 0xff8fb0], 24, 3.2); // 금빛 반짝 터짐
    },
    update(dt: number, me: THREE.Vector3, minerH: number, camPos: THREE.Vector3) {
      t += dt;
      if (blinkT > 0) { // 느린 눈 깜빡임: 감기 40% · 잠깐 감은 채 · 뜨기 45%
        blinkT -= dt; const u = 1 - blinkT / blinkD, k = u < 0.4 ? u / 0.4 : u < 0.55 ? 1 : (1 - u) / 0.45;
        slot.squint(Math.max(0, Math.min(1, k)) * 0.9); if (blinkT <= 0) slot.squint(-1);
      }
      const cur = slot.current();
      if (state === 'sit' && t > next) {
        idleN++;
        if (idleN % STAND_EVERY === 0) { const r = Math.random(); upAct = r < 0.45 ? 'yawn' : r < 0.75 ? 'stretch' : 'shake_off'; slot.play('sit_to_stand', 0.3); state = 'up'; t = 0; }
        else { slot.play('groom', 0.4); state = 'groom'; t = 0; next = rr(GROOM); }
      } else if (state === 'groom' && t > next) sit();
      else if (state === 'up' && t > 1.15) { slot.play(upAct, 0.3); state = 'stand'; t = 0; }
      else if (state === 'stand' && t > (upAct === 'shake_off' ? 1.3 : 2.4)) { slot.play('stand_to_sit', 0.3); state = 'down'; t = 0; }
      else if (state === 'down' && (cur === 'idle_sit' || t > 1.7)) { if (cur !== 'idle_sit') slot.play('idle_sit', 0.3); state = 'sit'; t = 0; next = rr(IDLE); }
      pop = Math.max(0, pop - dt * 1.6);
      // 시선: 쓰다듬은 뒤 → 가까운 나
      const d = Math.hypot(me.x - CAT_C.x, me.z - CAT_C.z);
      if (petT > 0) { petT -= dt; slot.look(look.copy(me).setY(me.y + minerH), true); }
      else if (d < LOOK_R) slot.look(look.copy(me).setY(me.y + minerH), d < LOOK_R * 0.6);
      else slot.look(null);
      // 크기: 자람 순간에 살짝 넘쳤다 돌아옴(뿅)
      const k = 1 + Math.sin(pop * Math.PI) * 0.06 * pop;
      slot.update(dt, { target: shown * k, stage: stageOfSize(shown), me, minerH, camPos, skyBreaking: false });
    },
  };
}
export type HubCat = Awaited<ReturnType<typeof createHubCat>>;
