// 시작 장면(12-03 이야기 '아빠, 나 좀 봐 줘' — docs/이야기-설계.md, 약 12초): 시작 화면에서 [시작]을 누른 뒤 놀이 전에.
//  ① 식탁 노트북 앞 의자에 앉은 아빠(켜진 노트북 · 두 손 타자 치듯) + 아빠 발치에 앉아 올려다보는 아기 고양이 — '오늘도 아빠는 노트북만 봐요.'
//  ② 소파 밑으로 굴러간 털실 공(거실 물건 'yarn' 의 제자리를 소파 앞 밑으로 옮김 — 꿈 엔딩에서 아빠가 꺼내 줌) — '장난감은 소파 밑에 굴러간 지 오래.'
//  ③ 아빠를 올려다보는 아기 고양이 가까이 — '…좋아. 아빠가 나를 보게 만들 거야.' → 잠깐 어둠 → 놀이(고양이는 내 방석, 아빠는 노트북을 조금 더 하다 일과로).
//  자막 = src/ui/storyLine(누르면 다음 줄 = 다음 컷 · [건너뛰기] = 바로 놀이) · 두 번째 판부터 자동 건너뜀(localStorage) · 주소 ?intro=1 = 늘 보기(시험).
//  카메라 = catHouse.peek(구운 방 칸 그리기·멀리 모양 줄이기가 이 카메라를 따라감) · 고양이 = 조작 쉼(house.manual) + 엔딩 자세 도우미(endPose.createCatPoser).
// 숫자·글 shared/rules/story.ts intro.
import * as THREE from 'three';
import { HOUSE_HUMAN } from '../../shared/rules/house';
import { STORY_RULES as SR } from '../../shared/rules/story';
import { say, storyOn, introSeen, markIntroSeen } from '../../src/ui/storyLine';
import { createCatPoser } from '../market/endPose';
import { CAT_BED, CAT_START } from './catHouseWorld';
import type { CatHouse } from './catHouse';
import type { Human } from './human';
import type { Step } from './humanSteps';

const I = SR.intro, D2R = Math.PI / 180;
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const CSS = `
.hi-fade{position:fixed;inset:0;background:#1d1712;opacity:0;pointer-events:none;transition:opacity ${I.fade}s;z-index:50}
body.hi-cine .hr-top,body.hi-cine .hm-list,body.hi-cine .ht-tip,body.hi-cine .hr-pop,body.hi-cine .hr-hint,body.hi-cine .joy,body.hi-cine .cp-btns,body.hi-cine .cp-hint{visibility:hidden}
`;

/** 털실 공을 소파 앞 밑으로(제자리도 거기로 — 아빠가 '치울 물건'으로 여기지 않게) */
function stageYarn(h: CatHouse) {
  const y = h.physics.bodyOf('yarn');
  if (!y) return;
  y.home.set(I.yarn[0], y.home.y, I.yarn[1]);
  h.physics.restoreProp('yarn');
}

export interface IntroOpts { house: CatHouse; human: () => Human | null; camera: THREE.PerspectiveCamera; force?: boolean }

/** 시작 장면을 돌림(안 보여 줄 판이면 털실 공만 옮기고 바로 끝남). 끝나면(어둠이 걷힌 뒤) resolve */
export async function playIntro(o: IntroOpts): Promise<void> {
  const h = o.house, P = h.player;
  stageYarn(h);
  const info = { phase: 'wait', shot: -1, done: false, skipped: false };
  (window as unknown as Record<string, unknown>).__intro = { info: () => ({ ...info }) };
  if (!storyOn() || (introSeen() && !o.force)) { info.done = true; info.phase = 'off'; return; }
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const fade = document.createElement('div'); fade.className = 'hi-fade'; document.body.appendChild(fade);
  document.body.classList.add('hi-cine');
  h.round.freeze(true);
  h.manual = true; h.cine = true; // 조작 걸음 쉼(카메라는 peek) · 물건 반짝임 끔
  P.hold(null); P.setFadeLock(true);
  const [cx, cz, cyaw] = I.cat;
  P.reset(cx, cz, cyaw, 0);
  const poser = createCatPoser(P.cat);
  // 아빠: 의자에 앉아 노트북(타자) — 머리(humanBrain)에 이 걸음을 넣음 → 끝나면 일과(일어나기부터)
  const [dx, dz, dyaw] = I.dad, T = I.type;
  const head = new THREE.Vector3(dx, 1.12, dz), screen = new THREE.Vector3(T.at[0] - 0.12, T.at[1] + 0.14, T.at[2]);
  let stopAt = 1e9, workT = () => 0; // 놀이가 시작된 뒤 after 초 더 타자 → 일과(일어나기부터)
  const human = o.human();
  if (human) {
    human.setDriver('ai');
    const b = human.brain, m = b.mover, body = human.body;
    m.pos.set(dx, 0, dz); m.yaw = dyaw * D2R; m.v = 0; m.pose = 'stand'; // 서 있다고 해 둬야 perform 이 일어서기부터 하지 않음
    const kL = new THREE.Vector3(), kR = new THREE.Vector3(), pole = new THREE.Vector3(), fwd = new THREE.Vector3(), side = new THREE.Vector3();
    let t = 0;
    workT = () => t;
    const work: Step = {
      name: 'laptop',
      start() { m.pose = 'sit'; body.settle('Sitting_Idle_Loop'); body.lift(HOUSE_HUMAN.clip.seatDrop + I.seat); },
      tick(dt) {
        t += dt;
        const y = m.yaw; fwd.set(Math.sin(y), 0, Math.cos(y)); side.set(Math.cos(y), 0, -Math.sin(y)); // side = 왼쪽
        for (const [sd, k, hz] of [['L', 1, T.hz[0]], ['R', -1, T.hz[1]]] as const) {
          const tap = Math.max(0, Math.sin(t * hz * Math.PI * 2 + (k > 0 ? 0 : 1.7))) * T.amp; // 두 손 엇갈려 톡톡
          const at = (sd === 'L' ? kL : kR).set(T.at[0], T.at[1] + tap, T.at[2]).addScaledVector(side, T.gap / 2 * k);
          pole.copy(m.pos).addScaledVector(side, 0.45 * k).addScaledVector(fwd, -0.1).setY(0.55);
          body.reach(sd, at, pole, 0.95 * sm(t / 0.5));
        }
        body.lookAt(screen, 0.9);
        return t >= stopAt;
      },
      end() { body.reach('L', null); body.reach('R', null); body.lookAt(null); },
    };
    b.perform([work], 'routine'); // 놀이가 시작된 뒤에도 노트북을 조금 더(일과 기분 — 소리·말썽엔 평소처럼 반응)
    stopAt = 60;
    body.settle('Sitting_Idle_Loop');
    human.root.position.set(dx, 0, dz); human.root.rotation.y = dyaw * D2R;
    head.copy(body.headPos());
  }
  // 카메라 컷(가로·세로 화면 따로): pos·look → catHouse.peek(보는 점·거리·방향)
  const look = new THREE.Vector3(), pos = new THREE.Vector3(), tmp = new THREE.Vector3();
  let shot = 0, shotT = 0;
  function aim() {
    const cams = o.camera.aspect < 1 ? I.cams.tall : I.cams.pc, c = cams[Math.min(cams.length - 1, shot)];
    look.set(c.look[0], c.look[1], c.look[2]); pos.set(c.pos[0], c.pos[1], c.pos[2]);
    pos.lerp(look, I.drift * sm(shotT / 4)); // 컷 동안 아주 천천히 다가감
    const d = pos.distanceTo(look);
    h.peek = { x: look.x, y: look.y, z: look.z, d, yaw: Math.atan2(look.x - pos.x, look.z - pos.z), pitch: Math.asin((pos.y - look.y) / d) };
  }
  aim();
  // 매 화면: 고양이 앉아 올려다봄 · 카메라
  let alive = true, last = performance.now();
  const frame = () => {
    if (!alive) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    shotT += dt;
    const hm = o.human(); if (hm) hm.body.headPos(head);
    P.cat.setLookTarget(tmp.copy(head), true);
    poser.apply([['idle_sit', shotT + shot * 3, 1]], dt);
    aim();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // 시작 화면·로딩 화면이 걷힌 뒤 자막
  await new Promise<void>((ok) => { const w = setInterval(() => { const ld = document.getElementById('load'); if ((!ld || ld.classList.contains('off')) && !document.querySelector('.qt')) { clearInterval(w); ok(); } }, 100); });
  info.phase = 'lines';
  const end = await say(SR.lines.intro, { onLine: (i) => { shot = i; shotT = 0; info.shot = i; } });
  info.skipped = end === 'skip';
  markIntroSeen();
  // 잠깐 어둠 → 놀이 시작(고양이는 내 방석)
  info.phase = 'fade';
  fade.style.opacity = '1';
  await new Promise((r) => setTimeout(r, I.fade * 1000 + 60));
  alive = false;
  if (o.human()) stopAt = Math.min(stopAt, workT() + I.after);
  poser.release(); P.setFadeLock(false);
  P.reset(CAT_BED.x, CAT_BED.z, CAT_START.yaw, CAT_BED.h);
  h.peek = null; h.manual = false; h.cine = false; h.round.freeze(false);
  document.body.classList.remove('hi-cine');
  fade.style.opacity = '0';
  setTimeout(() => { fade.remove(); st.remove(); }, I.fade * 1000 + 100);
  info.phase = 'play'; info.done = true;
}
