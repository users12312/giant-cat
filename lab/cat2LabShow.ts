// 광부 고양이 시험장(cat2Lab.ts) 도우미: 동작 단추가 부르는 배우 움직이기(drive) · 사진용 여러 컷(runStrip) · 둘이 쫓고 쫓기는 시연(runChase).
import * as THREE from 'three';
import type { Cat2Miner } from '../src/miner/cat2';
import { CAT2_MOODS } from '../src/miner/cat2Mood';

export type Act = 'idle' | 'walk' | 'run' | 'stop' | 'turn' | 'jump' | 'hop' | 'swing' | 'toss' | 'cheer' | 'sad' | 'hit' | 'miss' | 'stolen' | 'tumble';
export const ACTS: [Act, string][] = [['idle', '서기'], ['walk', '걷기'], ['run', '달리기'], ['stop', '멈춤'], ['turn', '급회전'], ['jump', '점프'], ['hop', '깡충'],
  ['swing', '캐기'], ['toss', '던지기'], ['cheer', '기뻐하기'], ['sad', '풀죽기'], ['hit', '덮치기 성공'], ['miss', '덮치기 빗나감'], ['stolen', '뺏김'], ['tumble', '구르기']];
export interface Actor { m: Cat2Miner; act: Act; t: number; cd: number; team: number; goal?: THREE.Vector3; speed: number; carry: number; ang?: number }

const WALK_MPS = 1.7, RUN_MPS = 3.8; // 시험장 이동 빠르기(발이 덜 미끄러지게)
/** 단추 동작대로 한 프레임 */
export function drive(a: Actor, dt: number) {
  a.t += dt; a.cd -= dt;
  const m = a.m, r = m.root;
  const go = (v: number, walk: number) => { // 바라보는 쪽으로 이동
    r.position.x += Math.sin(r.rotation.y) * v * dt; r.position.z += Math.cos(r.rotation.y) * v * dt; m.setWalk(walk); a.speed = v;
  };
  a.speed = 0;
  switch (a.act) {
    case 'walk': r.rotation.y += dt * WALK_MPS / 2.5; go(WALK_MPS, 1); break;
    case 'run': r.rotation.y += dt * RUN_MPS / 4; go(RUN_MPS, 1.6); break;
    case 'stop': { // 달리다 멈춤 → 돌아서서 다시
      const k = a.t % 2.8;
      if (k < 1.3) go(RUN_MPS, 1.6); else { m.setWalk(0); if (k > 2.6) r.rotation.y += dt * 8; }
      break;
    }
    case 'turn': { // 달리다 홱 꺾기(120도), 좌우 번갈아
      go(RUN_MPS, 1.6);
      const k = a.t % 1.5;
      if (k > 1.3) r.rotation.y += (Math.floor(a.t / 1.5) % 2 ? -1 : 1) * 2.1 * dt / 0.2;
      break;
    }
    default: m.setWalk(0);
  }
  if (a.cd <= 0) {
    a.cd = 1.4;
    switch (a.act) {
      case 'swing': m.swing(); a.cd = 0.62; break;
      case 'jump': m.jump(); a.cd = 1.5; break;
      case 'hop': m.hop(); a.cd = 1.2; break;
      case 'toss': m.toss(); break;
      case 'cheer': m.cheer(); a.cd = 2.4; break;
      case 'sad': m.sad(); a.cd = 3; break;
      case 'hit': case 'miss': {
        m.lunge(); a.cd = 2;
        const hit = a.act === 'hit';
        setTimeout0(a, 0.3, () => { if (hit) { a.carry = a.carry % 3 + 1; m.setCarried(a.carry); m.grabHit(); } else m.grabMiss(); });
        break;
      }
      case 'stolen': m.setTail('stub'); m.stolen(); a.cd = 2.6; setTimeout0(a, 1.6, () => m.setTail('grow')); break;
      case 'tumble': { const g = Math.random() * 6.28; m.tumble(Math.sin(g), Math.cos(g)); a.cd = 2.4; break; }
      default: a.cd = 1;
    }
  }
  runTimers(a, dt);
  m.update(dt);
}
// 시험장 시간(느리게 재생과 맞게)으로 잠깐 뒤 할 일
const timers = new Map<Actor, [number, () => void][]>();
function setTimeout0(a: Actor, sec: number, f: () => void) { (timers.get(a) ?? timers.set(a, []).get(a)!).push([sec, f]); }
function runTimers(a: Actor, dt: number) {
  const l = timers.get(a); if (!l) return;
  for (let i = l.length - 1; i >= 0; i--) { l[i][0] -= dt; if (l[i][0] <= 0) { const f = l[i][1]; l.splice(i, 1); f(); } }
}

type Make = (team: number) => Actor;
type Label = (txt: string, at: THREE.Vector3) => void;
/** 사진용 여러 컷: 배우마다 처음부터 1/60초씩 돌려 정한 순간에 멈춤 */
export function runStrip(show: string, make: Make, label: Label, team: number) {
  const dt = 1 / 60;
  const cuts: { at: number; yaw: number; init?: (m: Cat2Miner) => void; step: (m: Cat2Miner, t: number, a: Actor) => void; txt: string }[] = [];
  const side = Math.PI / 2;
  if (show === 'lunge') {
    for (const [t, txt] of [[0.0, '준비'], [0.1, '웅크림'], [0.17, '튀어나감'], [0.27, '쭉 늘어남'], [0.4, '착지'], [0.52, '일어남']] as [number, string][])
      cuts.push({ at: 1 + t, yaw: side, txt, step: (m, tt) => { if (Math.abs(tt - 1) < dt / 2) m.lunge(); } });
  } else if (show === 'miss') {
    for (const [t, txt] of [[0.42, '고꾸라짐'], [0.5, '배로 미끄럼'], [0.66, '허둥지둥'], [0.86, '도리도리']] as [number, string][])
      cuts.push({ at: 1 + t, yaw: side, txt, step: (m, tt) => { if (Math.abs(tt - 1) < dt / 2) m.lunge(); if (Math.abs(tt - 1.37) < dt / 2) m.grabMiss(); } });
  } else if (show === 'stolen') {
    for (const [t, txt] of [[0.0, '뺏기기 전'], [0.12, '펄쩍'], [0.3, '뒤돌아봄'], [0.6, '뭉툭 꼬리']] as [number, string][])
      cuts.push({ at: 1 + t, yaw: -0.5, txt, step: (m, tt) => { if (Math.abs(tt - 1) < dt / 2) { m.setTail('stub'); m.stolen(); } } });
  } else if (show === 'tumble') {
    for (const [t, txt] of [[0.12, '데굴'], [0.24, '데굴'], [0.55, '대자로'], [0.95, '오뚝'], [1.2, '몸 털기']] as [number, string][])
      cuts.push({ at: 1 + t, yaw: 0.4, txt, step: (m, tt) => { if (Math.abs(tt - 1) < dt / 2) m.tumble(1, 0); } });
  } else if (show === 'turn') {
    for (const [t, txt] of [[-0.02, '달리는 중'], [0.08, '홱 꺾음(몸 먼저)'], [0.18, '귀·꼬리 늦게'], [0.36, '따라와 출렁']] as [number, string][])
      cuts.push({ at: 1.5 + t, yaw: 0, txt, init: (m) => { m.root.rotation.y = Math.PI; }, step: (m, tt, a) => {
        const r = m.root; m.setWalk(1.6);
        if (tt > 1.5 && tt < 1.6) r.rotation.y -= 2.1 * dt / 0.1; // 오른쪽으로 홱
        r.position.x += Math.sin(r.rotation.y) * 3.8 * dt; r.position.z += Math.cos(r.rotation.y) * 3.8 * dt; a.speed = 3.8;
      } });
  } else if (show === 'mood') {
    const ko: Record<string, string> = { happy: '신남', alert: '경계', scared: '겁', angry: '화', sad: '풀죽음', surprised: '놀람' };
    for (const md of CAT2_MOODS.slice(1)) cuts.push({ at: 1.2, yaw: 0, txt: ko[md], init: (m) => { m.setMood(md); m.setOutfit('butler'); }, step: () => {} });
  } else if (show === 'tail') {
    cuts.push({ at: 1, yaw: Math.PI * 0.8, txt: '꼬리 있음', step: () => {} });
    cuts.push({ at: 1, yaw: Math.PI * 0.8, txt: '뭉툭', init: (m) => m.setTail('stub'), step: () => {} });
    cuts.push({ at: 1, yaw: Math.PI * 0.8, txt: '든 꼬리 3', init: (m) => m.setCarried(3), step: () => {} });
    cuts.push({ at: 1, yaw: Math.PI * 0.8, txt: '황금 꼬리', init: (m) => m.setCarried(2, true), step: () => {} });
  } else { // look: 앞 · 옆 · 뒤
    for (const [y, txt] of [[0, '앞'], [side, '옆'], [Math.PI, '뒤']] as [number, string][]) cuts.push({ at: 1, yaw: y, txt, step: () => {} });
  }
  const gap = show === 'mood' ? 1.15 : show === 'turn' ? 2.2 : show === 'miss' ? 1.9 : 1.45, n = cuts.length;
  cuts.forEach((c, i) => {
    const a = make(team), m = a.m;
    m.setPickLevel(show === 'tail' || show === 'look' ? 1 : 0);
    c.init?.(m);
    for (let t = 0; t < c.at; t += dt) { c.step(m, t, a); m.update(dt); }
    const x = (i - (n - 1) / 2) * gap;
    m.root.position.set(x, 0, 0);
    if (show !== 'turn') m.root.rotation.y = c.yaw; // 급회전은 돈 각 그대로(위에서 봄)
    m.update(1e-4);
    label(c.txt, new THREE.Vector3(x, -0.05, 0.6));
  });
  const span = n * gap;
  const top = show === 'turn';
  const asp = innerWidth / innerHeight, d = Math.max(2.6 / 0.73, (span + 0.4) / (0.73 * asp)); // 화면 너비에 컷이 꽉 차게(세로 시야 40도)
  return { cam: new THREE.Vector3(0, top ? d * 0.62 : 0.95, top ? d * 0.8 : d), look: new THREE.Vector3(0, top ? 0 : 0.62, 0), span: Math.max(4, span) };
}

/** 둘이 쫓고 쫓기기: 도망(급회전·가끔 점프) · 쫓기(따라가 등 뒤에서 덮치기, 성공·빗나감 번갈아) */
export function runChase(run: Actor, chase: Actor) {
  const R = run.m, C = chase.m;
  R.root.position.set(0, 0, 0); C.root.position.set(0, 0, -4);
  let turnIn = 1, turnT = 0, turnTo = 0, lungeT = -1, cool = 1, hitNext = true, stun = 0, msg = '', carry = 0, regrow = -1;
  const vr = new THREE.Vector3(), vc = new THREE.Vector3(), center = new THREE.Vector3(), camP = new THREE.Vector3(0, 9, 12);
  R.lookAt(null); C.lookAt(R.root.position);
  return {
    center,
    step(dt: number) {
      // 도망: 앞으로 달리다 1~2초마다 홱 꺾음(경기장 밖이면 안쪽으로)
      const rr = R.root;
      turnIn -= dt;
      if (turnIn <= 0) {
        const out = rr.position.length() > 9;
        turnTo = out ? Math.atan2(-rr.position.x, -rr.position.z) : rr.rotation.y + (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 0.9);
        turnT = 0.18; turnIn = 1 + Math.random(); if (Math.random() < 0.15) R.jump();
      }
      if (turnT > 0) { turnT -= dt; rr.rotation.y += Math.atan2(Math.sin(turnTo - rr.rotation.y), Math.cos(turnTo - rr.rotation.y)) * Math.min(1, dt / Math.max(0.02, turnT)); }
      const sr = 4.0;
      vr.set(Math.sin(rr.rotation.y) * sr, 0, Math.cos(rr.rotation.y) * sr);
      rr.position.addScaledVector(vr, dt);
      R.setWalk(1.6); R.setMotion({ vx: vr.x / 0.3 * 0.6, vz: vr.z / 0.3 * 0.6, facing: rr.rotation.y });
      // 뒤에 붙으면 가끔 뒤돌아봄
      const cr = C.root, toC = cr.position.clone().sub(rr.position);
      R.lookAt(toC.length() < 3.5 && Math.sin(performance.now() / 300) > 0.3 ? cr.position : null);
      if (regrow > 0 && (regrow -= dt) <= 0) R.setTail('grow');
      // 쫓기: 상대 쪽으로 몸을 돌리며(빠르기 제한) 달림, 가까우면 덮치기
      cool -= dt; stun -= dt;
      const to = rr.position.clone().sub(cr.position), dist = to.length();
      const want = Math.atan2(to.x, to.z), dyaw = Math.atan2(Math.sin(want - cr.rotation.y), Math.cos(want - cr.rotation.y));
      let sc = 0;
      if (lungeT >= 0) {
        lungeT += dt;
        if (lungeT > 0.12 && lungeT < 0.37) sc = 2.2 / 0.25 * 0.8; // 돌진
        if (lungeT >= 0.3 && lungeT - dt < 0.3) {
          if (hitNext) {
            C.grabHit(); carry = carry % 3 + 1; C.setCarried(carry, carry === 3); R.setTail('stub'); R.stolen(); regrow = 2.5; msg = '성공!';
          } else { C.grabMiss(); stun = 0.65; msg = '빗나감'; }
          hitNext = !hitNext;
        }
        if (lungeT > 0.6) { lungeT = -1; cool = 1.4; }
      } else if (stun <= 0) {
        cr.rotation.y += Math.max(-1, Math.min(1, dyaw)) * Math.min(1, dt * 7);
        sc = dist > 1.4 ? 4.3 : 3.6;
        if (cool <= 0 && dist < 2.6 && Math.abs(dyaw) < 0.5) { C.lunge(); lungeT = 0; msg = '덮치기'; }
      }
      vc.set(Math.sin(cr.rotation.y) * sc, 0, Math.cos(cr.rotation.y) * sc);
      cr.position.addScaledVector(vc, dt);
      C.setWalk(sc > 0 ? 1.6 : 0); C.setMotion({ vx: vc.x * 2, vz: vc.z * 2, facing: cr.rotation.y });
      C.lookAt(rr.position);
      R.update(dt); C.update(dt);
      center.copy(rr.position).add(cr.position).multiplyScalar(0.5);
    },
    camera(cam: THREE.PerspectiveCamera) {
      const want = new THREE.Vector3(center.x, 3.6, center.z + 6);
      camP.lerp(want, 0.05); cam.position.copy(camP); cam.lookAt(center.x, 0.5, center.z);
    },
    text: () => `둘이 쫓고 쫓기기 · 쫓는 쪽 든 꼬리 ${carry}\n${msg}`,
  };
}
