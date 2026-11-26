// 엔딩 장면 도우미(endWin·endFail·endDream 이 같이 씀):
//  createCatPoser = 조작(catPlayer)을 쉬게 한 동안 고양이 동작을 직접 섞음 — GLB 동작(yawn 하품 · stand_to_lie 엎드리기 · loaf 식빵 · sleep 몸 말고 잠 ·
//   idle · walk · jump_air)을 시간·무게로 정해 cat.update. 조작이 돌아오면 release(조작 쪽 catAnim 이 다시 무게를 정함).
//  createCrowd = 시장 상인을 머리(brain) 없이 세워 두고 고개만 돌려 봄(뼈 돌리기 — humanBody.lookAt) · 끝나면 머리를 돌려줌.
import * as THREE from 'three';
import type { Cat, CatAction } from '../../src/cat/cat';
import type { Merchants } from './merchants';

export type Pose = [CatAction, number, number]; // 동작 · 시간(초, 반복 동작은 알아서 되감음) · 무게
const ONCE = new Set<CatAction>(['yawn', 'stand_to_lie', 'jump_air', 'jump_land']);

export function createCatPoser(cat: Cat) {
  const used = new Map<CatAction, THREE.AnimationAction>();
  const get = (a: CatAction) => {
    let act = used.get(a);
    if (!act) {
      act = cat.actionOf?.(a);
      if (!act) return undefined;
      act.stopFading(); act.play(); act.paused = true; act.setEffectiveWeight(0);
      used.set(a, act);
    }
    return act;
  };
  const dur = (a: CatAction) => cat.actionOf?.(a)?.getClip().duration ?? 1;
  return {
    has: (a: CatAction) => !!cat.actionOf?.(a),
    dur,
    /** 이번 화면 자세: 목록에 없는 동작은 무게 0. 없는 동작(옛 모델)은 'loaf'·'idle' 로 대신 */
    apply(list: Pose[], dt: number) {
      for (const a of cat.available) { const act = cat.actionOf?.(a); if (act) act.setEffectiveWeight(0); }
      for (const [a0, t, w] of list) {
        if (w <= 1e-4) continue;
        const a = cat.actionOf?.(a0) ? a0 : a0 === 'sleep' || a0 === 'stand_to_lie' ? 'loaf' : 'idle';
        const act = get(a); if (!act) continue;
        const d = act.getClip().duration;
        act.time = ONCE.has(a) ? Math.min(Math.max(0, t), d - 1e-4) : ((t % d) + d) % d;
        act.setEffectiveWeight(w);
      }
      cat.update(dt);
    },
    /** 조작으로 돌려줌 */
    release() { for (const act of used.values()) act.setEffectiveWeight(0); cat.setShape('eyes_closed', -1); cat.setLookTarget(null); },
  };
}

const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** 하품 → 엎드림 → 몸 말고 잠: 시작부터 t 초의 자세(yawn·lie·curl 초) + 눈 감김(0~1) */
export function napPose(t: number, yawn: number, lie: number, curl: number, rest: number): { pose: Pose[]; eyes: number } {
  const a = 0.3, y1 = yawn, l1 = y1 + lie, c1 = l1 + curl;
  const pose: Pose[] = [];
  const lieT = (t - y1) * (1.5 / lie); // 엎드리기 동작(45 프레임 = 1.5초)을 lie 초에
  if (t < y1 + a) { // 하품(서서) — 앞은 서기에서 섞여 들어가고, 끝은 엎드리기로 섞여 나감
    const ws = t > y1 ? sm((t - y1) / a) : 0, wy = sm(t / a) * (1 - ws);
    pose.push(['idle', rest + t, Math.max(0, 1 - wy - ws)], ['yawn', t, wy]);
    if (ws > 0) pose.push(['stand_to_lie', lieT, ws]);
  } else if (t < l1) pose.push(['stand_to_lie', lieT, 1]);
  else if (t < c1) { const w = sm((t - l1) / curl); pose.push(['loaf', t - l1, 1 - w], ['sleep', t - l1, w]); } // 식빵 → 몸 말기
  else pose.push(['sleep', t - l1, 1]);
  const eyes = t < y1 ? 0.6 * sm((t - y1 * 0.4) / (y1 * 0.5)) : Math.min(1, 0.4 + (t - y1) / (lie + curl) * 0.7);
  return { pose, eyes };
}

export type Merchant = Merchants['list'][number];
/** 상인 무리: 머리를 쉬게 하고(이동·잡기 없음) 세워서 볼 곳을 봄 */
export function createCrowd(npc: Merchants | null) {
  const list: Merchant[] = npc ? [...npc.list] : [];
  let on = false;
  return {
    list,
    get on() { return on; },
    /** 시작: 서서 쉼(at 이 있으면 그 자리로 — 어두울 때·화면이 바뀔 때만) */
    stand(at?: readonly (readonly [number, number, number])[]) {
      on = true;
      list.forEach((m, i) => {
        const h = m.h, b = h.body, mv = h.brain.mover;
        h.brain.paused = true;
        if (at?.[i]) { mv.pos.set(at[i][0], 0, at[i][1]); mv.yaw = at[i][2] * Math.PI / 180; b.settle('Idle_Loop'); }
        else { b.lean(0); b.reach('L', null); b.reach('R', null); b.play('Idle_Loop', { fade: 0.5 }); }
        mv.v = 0;
        h.root.position.copy(mv.pos); h.root.rotation.y = mv.yaw;
        m.look.set(false); h.root.visible = true;
      });
    },
    /** 매 화면: 볼 곳(세계) · 뒤로 젖힘(도, 올려다볼 때) · own = 몸짓을 부르는 쪽이 직접 정하는 한 사람(몸 계산만 여기서) */
    update(dt: number, target: THREE.Vector3 | null, leanBack = 0, own: Merchant | null = null) {
      if (!on) return;
      for (const m of list) {
        if (m !== own) { const b = m.h.body; b.lookAt(target, 1); b.lean(-leanBack); }
        m.h.update(dt); // 머리가 쉬므로 몸(동작·고개)·발 그림자만
      }
    },
    /** [한 판 더]: 머리를 돌려줌(자리·일과는 merchants.reset 이 되돌림) */
    release() {
      if (!on) return;
      on = false;
      for (const m of list) { const b = m.h.body; b.lookAt(null); b.lean(0); b.reach('L', null); b.reach('R', null); m.h.brain.paused = false; }
    },
  };
}

const CINE_CSS = `body.mk-cine .mk-top,body.mk-cine .mk-hint,body.mk-cine .mk-todo,body.mk-cine .mk-name,body.mk-cine .mk-pop,body.mk-cine .mk-npc,
body.mk-cine .cp-btns,body.mk-cine .cp-hint,body.mk-cine .joy,body.mk-cine .gc-joyhint,body.mk-cine .bc-top,body.mk-cine .bc-go{visibility:hidden}`;
let cineStyled = false;
/** 엔딩 장면 동안 놀이 화면 글자·단추를 숨김(body.mk-cine) */
export function cineOn(on: boolean) {
  if (!cineStyled) { cineStyled = true; const st = document.createElement('style'); st.textContent = CINE_CSS; document.head.appendChild(st); }
  document.body.classList.toggle('mk-cine', on);
}
/** 건너뛰기 입력(탭·클릭·스페이스·엔터): 0.5초 뒤부터 받음(장면을 연 입력이 바로 건너뛰지 않게) · 돌려주는 함수로 끔 */
export function onSkip(fn: () => void) {
  const t0 = performance.now();
  const go = () => { if (performance.now() - t0 > 500) fn(); };
  const key = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'Enter') go(); };
  addEventListener('pointerdown', go); addEventListener('keydown', key);
  return () => { removeEventListener('pointerdown', go); removeEventListener('keydown', key); };
}
