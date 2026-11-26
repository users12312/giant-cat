// 시장 상인 몸짓·일과·숨을 곳(11-26, 설계 docs/시장-설계.md v2 7·8·10장). 아빠 걸음 조각(lab/house/humanSteps)으로만 짬 — 새 동작·모델 없음.
//  일과: 생선 = 좌판 앞에서 생선 다듬기(탁자 높이 손짓) · 떡 = 가게 앞에서 반죽 만지기·팔짱 · 순찰 = 처음 몇 초 통화(몰두) 뒤 큰길 → 광장 → 북벽 → 가로길 → 옆길 → 광장 돌기
//  쫓아내는 손짓(빗자루 모델이 없어 손으로): 오른팔을 위 옆에서 앞 아래로 크게 휘두름 두 번 — 가운데쯤 한 번 onSwing(가까우면 고양이가 놀라 튐)
//  숨을 곳: 점포 틈 셋(상인은 못 들어감 = 길에서 막음) · 하역장. 숫자 RULES.houseMarket.merchant
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import type { Solid } from '../../shared/houseWorld';
import type { HumanBody } from '../house/humanBody';
import { yawTo, type Steps, type Step, type Mover } from '../house/humanSteps';
import type { IconKind } from '../house/humanIcons';

const MC = RULES.houseMarket.merchant;
export type MerchantDef = (typeof MC.list)[number];
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const D2R = Math.PI / 180;

/** 상인 길·눈 가림 상자: 시장 고정 상자 전체 + 점포 틈 안쪽(상인 몸은 못 들어감) */
export function merchantSolids(stat: Solid[]): Solid[] {
  return [...stat, ...MC.block.map(([x0, x1, z0, z1]) => ({ name: 'block', x0, x1, z0, z1, y0: 0, y1: 1.5 }))];
}
/** 고양이가 숨은 곳(바닥 가까이, 사각형 안) */
export function hideAt(x: number, z: number, ground: number) {
  if (ground > 0.4) return null;
  return MC.hides.find((h) => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1) ?? null;
}

/** 일과 n 번째 묶음(상인마다) */
export function merchantRoutine(def: MerchantDef) {
  const home = { x: def.at[0], z: def.at[1] }, face = def.yaw * D2R;
  const counter = new THREE.Vector3(def.at[0] + Math.sin(face) * 0.7, 0.85, def.at[1] + Math.cos(face) * 0.7); // 좌판 위(손짓·눈길)
  return (n: number, S: Steps, body: HumanBody, o: { setPhone(v: boolean): void }): Step[] => {
    const look = (p: THREE.Vector3, w = 0.8) => () => { body.lookAt(p, w); };
    const offLook = () => body.lookAt(null);
    if (def.route) {
      if (n === 0 && def.phone) { // 처음: 그 자리에서 통화(몰두 — 보는 부채꼴 좁음·덜 들림)
        return [S.turn(face), S.anim('Idle_TalkingPhone_Loop', { secs: def.phone, prop: 'phoneEar', fade: 0.4, each: () => { o.setPhone(true); }, end: () => o.setPhone(false) })];
      }
      const r = def.route[(n - (def.phone ? 1 : 0)) % def.route.length];
      const street = new THREE.Vector3(r[0], 0.6, r[1] - 3);
      return [S.go({ x: r[0], z: r[1] }, { speed: 'walk' }), S.anim('Idle_Loop', { secs: rand(1.0, 2.2), fade: 0.35, each: look(street, 0.6), end: offLook })];
    }
    const k = n % 3;
    const steps: Step[] = [S.go(home, { face, stop: 0.05 })];
    if (def.id === 'fish') { // 생선 다듬기: 좌판에 두 손을 뻗었다 거둠(탁자 높이 동작 느리게) 두세 번 → 둘러봄
      for (let i = 0; i < 2 + (k === 0 ? 1 : 0); i++) steps.push(S.anim('PickUp_Table', { rate: 0.75, fade: 0.3, each: look(counter, 0.9), end: offLook }));
      steps.push(S.anim('Idle_Loop', { secs: rand(2.5, 4.5), fade: 0.4, each: look(new THREE.Vector3(home.x + 3, 1.0, home.z + Math.sin(n) * 2), 0.5), end: offLook }));
    } else { // 떡: 반죽 만지기 → 팔짱 끼고 손님 기다림
      steps.push(S.anim('Interact', { rate: 0.8, fade: 0.3, each: look(counter, 0.9), end: offLook }));
      steps.push(S.anim(k === 1 ? 'Idle_FoldArms_Loop' : 'Idle_Loop', { secs: rand(3, 5.5), fade: 0.4 }));
    }
    return steps;
  };
}

/** 쫓아내는 손짓(빗자루 대신 오른팔): 고양이 쪽으로 돌며 두 번 크게 휘두름 · onSwing = 휘두름 가운데(한 번) */
export function swingSteps(c: { body: HumanBody; S: Steps; m: Mover; cat: THREE.Vector3; icon(k: IconKind, secs?: number): void }, onSwing?: (at: THREE.Vector3) => void, secs: number = MC.shoo.secs): Step[] {
  const { body, S, m, cat } = c;
  const sh = new THREE.Vector3(), to = new THREE.Vector3(), sd = new THREE.Vector3(), tg = new THREE.Vector3();
  let fired = false;
  c.icon('angry', secs);
  return [S.anim('Idle_Loop', {
    secs, fade: 0.15,
    each: (ct, dt) => {
      S.turnStep(yawTo(m.pos, { x: cat.x, z: cat.z }), dt, 300);
      body.bones.upR.getWorldPosition(sh);
      to.copy(cat).sub(sh).setY(0).normalize();
      sd.set(-to.z, 0, to.x); // 고양이 쪽에서 오른쪽
      const u = (ct / secs) * 2 % 1, w = Math.sin(Math.min(1, ct / 0.15) * Math.PI / 2) * Math.min(1, (secs - ct) / 0.2);
      const a = Math.sin(u * Math.PI); // 0 → 1 → 0: 위 옆 → 앞 아래 → 위 옆
      tg.copy(sh).addScaledVector(to, 0.25 + 0.4 * a).addScaledVector(sd, -0.35 * (1 - a) + 0.05).setY(sh.y + 0.25 - 0.85 * a);
      body.reach('R', tg, sh.clone().addScaledVector(sd, -0.4).setY(sh.y - 0.2), 0.95 * w);
      body.lean(10 * a);
      body.lookAt(cat, 1);
      if (!fired && ct > secs * 0.3) { fired = true; onSwing?.(m.pos); }
    },
    end: () => { body.reach('R', null); body.lean(0); },
  })];
}
