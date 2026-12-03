// 말썽 게이지 가득 → 현관 탈출 장면(11-26 사장님: 거대 고양이 대신 실제 크기 — '아빠가 쓰레기 버리러 현관문을 연 틈으로 빠져나감').
//  ① 잠깐 어두워짐 → 그 어둠에 아빠(쓰레기 봉투를 든)를 현관 안, 고양이를 거실 쪽 방묘문 앞에 세움(방묘문은 아빠가 열어 둠) · 한 줄 안내
//  ② 아빠가 현관문까지 걸어가 문을 엶 → 문 밖으로 나가 골목 왼쪽으로 걸어감(봉투 흔들림)
//  ③ 아빠가 문턱을 넘으면 고양이가 뛰어나감(houseOutro.playOutro: 카메라가 뒤를 따라 문턱을 넘음 → 실제 크기 골목, 아빠 반대쪽으로 비켜 뜀) → onDone(시장으로 · houseToMarket)
// 아빠 몸은 AI 머리(humanBrain.perform)에 이 장면 걸음을 넣어 움직임(길찾기 밖 = 현관·골목이라 곧은 걸음을 직접 씀). 숫자 RULES.houseMission.escape.
// 12-03 이야기 '아빠, 나 좀 봐 줘': 한 줄 안내 대신 자막 세 줄(밝아질 때 · 아빠가 문 밖으로 나가 문이 열린 채일 때 — 이 줄을 escapeHold 초 본 뒤 고양이가 뜀 · 뛰어나갈 때).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { playOutro } from './houseOutro';
import { HOUSE_SPOTS } from './catHouseWorld';
import { applyEnv } from './houseLight';
import type { HouseMeta, Room } from './houseRoom';
import type { CatHouse } from './catHouse';
import type { Human } from './human';
import type { Step } from './humanSteps';
import { say, storyOn } from '../../src/ui/storyLine';
import { STORY_RULES as SR } from '../../shared/rules/story';

const E = RULES.houseMission.escape;
const CSS = `
.he-fade{position:fixed;inset:0;background:#1d1712;opacity:0;pointer-events:none;transition:opacity ${E.fade}s;z-index:30}
.he-tip{position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:31;background:rgba(255,248,236,.94);color:#4a2f17;border-radius:999px;
  padding:8px 16px;font:800 14px system-ui,"Malgun Gothic",sans-serif;box-shadow:0 3px 14px rgba(60,40,20,.25);pointer-events:none;opacity:0;transition:opacity .4s;white-space:nowrap}
.he-tip.on{opacity:1}
body.clean .he-tip{display:none}
`;

/** 종량제 봉투(묶은 매듭이 손에, 몸통은 아래로): 둥근 몸 + 조인 목 + 매듭 귀 둘, 반투명 흰 비닐 느낌(단색) */
function makeBag() {
  const prof = [[0, -0.36], [0.1, -0.355], [0.15, -0.32], [0.165, -0.24], [0.155, -0.14], [0.12, -0.08], [0.05, -0.045], [0.022, -0.03], [0.02, 0]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(prof, 18);
  body.scale(1, 1, 0.82); // 조금 납작
  const mat = new THREE.MeshStandardMaterial({ color: 0xeef0ea, roughness: 0.42, metalness: 0, transparent: true, opacity: 0.93 });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(body, mat));
  for (const s of [-1, 1]) { // 매듭 귀
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), mat);
    ear.scale.set(1.2, 0.55, 0.6); ear.position.set(s * 0.03, 0.012, 0); ear.rotation.z = s * 0.5;
    g.add(ear);
  }
  g.name = 'trash_bag';
  return g;
}

export interface EscapeCtx {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; room: Room; meta: HouseMeta;
  house: CatHouse; human: () => Human | null;
  onDone(): void;
}

export function playEscape(c: EscapeCtx) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const fade = document.createElement('div'); fade.className = 'he-fade';
  const tip = document.createElement('div'); tip.className = 'he-tip'; tip.textContent = E.tip;
  document.body.append(fade, tip);
  const h = c.house, P = h.player, e = c.meta.entry!, D = HOUSE_SPOTS.door;
  const xLine = (D.frame.x0 + D.frame.x1) / 2;
  h.round.freeze(true);
  h.manual = true;
  document.querySelectorAll<HTMLElement>('.ht-tip, .hm-list').forEach((el) => { el.style.display = 'none'; }); // 시작 안내·왼쪽 위 판은 장면 동안 숨김
  P.hold(null);
  const bag = makeBag();
  bag.visible = false;
  c.scene.add(bag);
  let doorA = 0, dadOut = false, outro: ReturnType<typeof playOutro> | null = null, alive = true;
  const doorMax = THREE.MathUtils.degToRad(100);
  const palm = new THREE.Vector3();
  const state = { phase: 'fade' as 'fade' | 'dad' | 'run' | 'out' | 'done' };
  // 이야기 자막(src/ui/storyLine): [건너뛰기] = 남은 줄 안 보임(장면은 그대로 흐름)
  const story = storyOn();
  let quiet = false, line2At = -1;
  const line = (i: number) => { if (story && !quiet) void say([SR.lines.escape[i]], { onSkip: () => { quiet = true; } }); };
  (window as unknown as { __escape: unknown }).__escape = { state, info: () => ({ ...state, doorA: +doorA.toFixed(2), dadOut, outro: outro?.info() ?? null }) };

  /** 아빠 걸음: 곧게 pts 를 차례로(길찾기 밖) · 현관 한 단(e.floor) 아래로 발 높이도 · 봉투는 왼손 아래 */
  function walkPts(pts: [number, number][], speed: number, each?: () => void): Step {
    let i = 0;
    return {
      name: 'escapeWalk',
      tick(dt) {
        const human = c.human(); if (!human) return true;
        const b = human.brain, m = b.mover, S = b.steps;
        const [tx, tz] = pts[i];
        const dx = tx - m.pos.x, dz = tz - m.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.06) { i++; if (i >= pts.length) { m.v = 0; S.gait('walk', 0); return true; } return false; }
        const turning = S.turnStep(Math.atan2(dx, dz), dt);
        m.v = Math.min(speed, m.v + 1.8 * dt) * (turning > 0.9 ? 0.4 : 1);
        const step = Math.min(d, m.v * dt);
        m.pos.x += Math.sin(m.yaw) * step; m.pos.z += Math.cos(m.yaw) * step;
        m.pos.y = e.floor * THREE.MathUtils.smoothstep(m.pos.z, e.zIn - 0.05, e.zIn + 0.25); // 방 → 한 단 낮은 현관·골목
        S.gait('walk', turning);
        human.body.lookAt(null);
        each?.();
        return false;
      },
    };
  }
  /** 문 열기: 오른손을 문손잡이로 뻗으며 문이 밖으로 열림 */
  function openDoor(): Step {
    let t = 0;
    return {
      name: 'escapeDoor',
      start() { c.human()?.body.play('Idle_Loop', { fade: 0.25 }); },
      tick(dt) {
        t += dt;
        const human = c.human(); if (!human) return true;
        const u = Math.min(1, t / E.door), w = Math.sin(Math.PI * Math.min(1, t / (E.door * 0.9)));
        doorA = doorMax * u * u * (3 - 2 * u);
        const hx = D.frame.x0 + 0.12, hz = e.door.z + Math.sin(doorA) * 0.3; // 손잡이(문 끝 쪽)가 밖으로 나감
        human.body.reach('R', new THREE.Vector3(hx, 1.0 + e.floor, hz), new THREE.Vector3(hx - 0.4, 0.6, hz - 0.5), w * 0.9); // 손잡이는 아빠 오른쪽(문 끝 x0 쪽)
        return t >= E.door;
      },
      end() { c.human()?.body.reach('R', null); },
    };
  }

  // ① 어두워짐
  requestAnimationFrame(() => { fade.style.opacity = '1'; });
  setTimeout(() => {
    if (!alive) return;
    // ② 어둠 속에서 세움: 고양이(방묘문 앞 거실) · 아빠(현관 안, 봉투)
    P.reset(E.cat[0], E.cat[1], E.cat[2], 0);
    const human = c.human();
    if (human) {
      human.setDriver('ai');
      const b = human.brain, m = b.mover;
      m.pos.set(E.dad[0], 0, E.dad[1]); m.yaw = 0; m.v = 0; m.pose = 'stand'; // 앉아 있었어도 일어서는 동작(허리 숙임) 없이 바로 선 자세로
      bag.visible = true;
      let env: THREE.Texture | null = null;
      human.root.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (!env && mm?.isMeshStandardMaterial && mm.envMap) env = mm.envMap; });
      if (env) applyEnv(bag, env);
      const hang = () => {}; // 봉투는 아래 매 화면 따라감
      const follow = () => { if (!alive) return; const hm = c.human(); if (hm) { hm.body.bones.palmL.getWorldPosition(palm); bag.position.copy(palm); bag.position.y -= 0.02; bag.rotation.y = hm.brain.mover.yaw; } requestAnimationFrame(follow); };
      requestAnimationFrame(follow);
      b.perform([
        walkPts([[xLine, e.door.z - 0.55]], E.walk, hang),
        openDoor(),
        walkPts([[xLine - 0.1, e.door.out + 0.55], [E.out[0], e.door.out + 1.8], [E.out[0], E.out[1]], [E.out[0], E.out[1] + 12]], E.walk, () => { hang(); if (m.pos.z > e.door.out + 0.5) dadOut = true; }),
        b.steps.wait(60, () => { hang(); }),
      ]);
      human.body.settle(); // 하던 일(쭈그려 줍기·숙여 치우기·의자 위…)의 자세를 어둠 속에서 다 풂 → 밝아질 때 똑바로 선 아빠(11-26: 처음 0.8초 숙인 자세)
    } else { doorA = 0; }
    state.phase = 'dad';
    outro = playOutro({
      renderer: c.renderer, scene: c.scene, camera: c.camera, room: c.room, meta: c.meta, house: h,
      door: () => (human ? doorA : Math.min(doorMax, doorA += 1 / 60 * 1.6)), gateOpen: true, side: E.side, run: E.run, outSecs: 1.6, outLight: E.outLight,
      go: () => {
        const out = human ? dadOut : doorA > 1.2;
        if (out && line2At < 0) { line2At = performance.now(); line(1); } // '현관문이 조금 열려 있어요…' — 이 줄을 잠깐 본 뒤 뜀
        const ok = out && (!story || quiet || performance.now() - line2At > SR.escapeHold * 1000);
        if (ok && state.phase === 'dad') { state.phase = 'run'; tip.classList.remove('on'); line(2); }
        return ok;
      },
      keep: () => { const hm = c.human(); return hm ? [hm.root, ...hm.extras, bag] : [bag]; },
      onOutside: (env) => { state.phase = 'out'; const hm = c.human(); if (hm) { hm.root.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (mm?.isMeshStandardMaterial) { mm.envMap = env; mm.needsUpdate = true; } }); } applyEnv(bag, env); },
      onDone: () => { state.phase = 'done'; c.onDone(); },
    });
    fade.style.opacity = '0';
    if (story) { human?.body.sigh(); setTimeout(() => line(0), E.fade * 1000); } // '아빠가 한숨을 쉬며 쓰레기를 들고 나가요.'
    else setTimeout(() => tip.classList.add('on'), E.fade * 1000);
  }, E.fade * 1000 + 40);

  return {
    /** 골목 장면의 매 화면 움직임만 멈춤(houseToMarket 이 이어받음) */
    release() { outro?.release(); },
    /** [한 판 더]: 되돌림 */
    stop() {
      alive = false; outro?.stop(); outro = null;
      c.scene.remove(bag); fade.remove(); tip.remove(); st.remove();
      document.querySelectorAll<HTMLElement>('.hm-list').forEach((el) => { el.style.display = ''; });
    },
  };
}
