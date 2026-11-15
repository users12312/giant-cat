// 손맛 묶음: 타격(소리·진동·떨림·멈칫) · 금 감 소리 · 깨짐(큰 소리·큰 떨림·'+N') · 보상이 지갑으로 날아감 · 사기·곡괭이·털 소리.
// 광석 모양·파편·번쩍은 mapOreFx, 조공 꿀꺽은 mapTributeFeel(이 파일의 fx 를 같이 씀).
// 보상 날기: 광석이 깨지면 광석 아이콘 조각이 광석 자리에서 곡선을 그리며 위 지갑 줄의 광석 칸으로 날아가고, 닿는 순간 칸이 통 튀며 숫자가 오른다
//   (statusBar 에 'gc:wallet' 이벤트로 "닿을 때까지 기다려" 를 알림). 츄르 사기 = 광석 칸 → 츄르 칸, 바치기 = 츄르 칸 → 내 광부(짧게).
// 혼자 모드는 mapLab 이, 온라인은 서버 메시지('mined'·'wallet'·'fed')를 받은 mapOnline 이 부른다. 소리는 src/audio/sfx.ts(음소거를 따름).
// 움직임 줄이기 설정이면 화면 떨림·떠오르기·날기를 뺀다. 숫자는 shared/rules.ts feel + 아래 FEEL(연출 길이·세기).
import * as THREE from 'three';
import { uiSfx } from '../src/ui/soundBtn';
import { isPc } from '../src/ui/device';
import { GC_ICONS } from '../src/ui/icons';
import type { WalletFx, WalletKey } from '../src/ui/statusBar';
import { RULES } from '../shared/rules';
import { createOreFx, type OreFx } from './mapOreFx';
import { streakStep } from '../shared/oreClaim';
import type { Zone } from './mapWorld';
import type { MineArea } from './mapMine';
import type { LabStats } from './mapOnline';

const F = RULES.feel;
/** 연출 숫자(게임 숫자 아님) */
export const FEEL = {
  breakShakeMul: 2.2, breakShakeSec: 0.14, // 깨질 때 화면 떨림(맞을 때의 배)
  crackHearM: 10, // 금 가는 소리가 들리는 거리(m)
  streakPitch: 0.035, streakPitchMax: 10, // 연속 채굴: 깨짐 소리 음 높이 = 1 + (연속 - 1) × streakPitch (연속 streakPitchMax 까지)
  jackpotFx: 1.6, // 대박: 깨짐 연출(조각 수·번쩍 크기·멈칫) 배
  fly: { sec: 0.55, buySec: 0.38, paySec: 0.3, stagger: 0.07, lift: 120, iconPx: 30, endScale: 0.62, max: 3 },
};

const STYLE_ID = 'gc-feel-style';
const CSS = `
.gc-float{position:fixed;left:0;top:0;z-index:var(--gc-z-tag);pointer-events:none;display:none;white-space:nowrap;
  font:400 26px/1 var(--gc-font);color:var(--gc-gold);-webkit-text-stroke:2px var(--gc-wood);paint-order:stroke fill;
  text-shadow:0 2px 0 var(--gc-wood);will-change:transform,opacity}
.gc-fly{position:fixed;left:0;top:0;z-index:calc(var(--gc-z-hud) + 1);pointer-events:none;display:none;width:${FEEL.fly.iconPx}px;height:${FEEL.fly.iconPx}px;
  margin:-${FEEL.fly.iconPx / 2}px 0 0 -${FEEL.fly.iconPx / 2}px;filter:drop-shadow(0 2px 0 rgba(60,40,20,.35));will-change:transform}
.gc-fly svg{display:block;width:100%;height:100%}
.clean .gc-float,.clean .gc-fly{display:none!important}
`;

export interface MapFeel {
  /** 곡괭이가 광석에 닿은 순간 */
  hit(z: Zone): void;
  /** 광석이 깨짐: got = 받은 광석 값(0 이면 깨짐 소리·연출만, '+N' 없음) · o = 연속 수(k)·대박(shared/oreClaim.ts) */
  broke(z: Zone, got: number, o?: ClaimFeel): void;
  /** 광석 말고 다른 데서 번 광석 값(낚시): p 자리에 '+N' 이 뜨고 광석 조각이 지갑으로 날아간다(숫자는 닿을 때 오름) */
  gain(p: THREE.Vector3, got: number): void;
  /** 연속(3·6·10 에 닿을 때)·대박 알림만(광석 자리를 모를 때) */
  claimNote(o: ClaimFeel): void;
  coin(): void;
  /** 츄르 n 개를 샀다(광석 칸 → 츄르 칸) */
  bought(n: number): void;
  /** 츄르 n 개를 바친다(츄르 칸 → 내 광부) */
  paid(n: number): void;
  upgrade(): void;
  fur(): void;
  /** 혼자 모드: 지갑이 늘면(사기·곡괭이·털) 소리. 매 프레임 */
  watch(st: LabStats): void;
  /** 카메라 자리에 더할 떨림(m). mapLab 이 camera.position 에 더한다 */
  readonly shake: THREE.Vector3;
  /** 맞는 순간 멈칫(광부 동작을 멈춘다) */
  readonly frozen: boolean;
  /** 광석·조각 연출(조공 부스러기도 같이 씀) */
  readonly fx: OreFx;
  /** 매 프레임, 카메라가 정해진 뒤에 */
  update(dt: number, camera: THREE.Camera): void;
}

/** 광석을 가져간 결과: k = 연속 수 · jackpot = 대박 */
export interface ClaimFeel { k?: number; jackpot?: boolean }

interface Fly { el: HTMLElement; on: boolean; t: number; dur: number; x0: number; y0: number; cx: number; cy: number; x1: number; y1: number; land: () => void }
type Pt = { x: number; y: number };

export function createMapFeel(ui: HTMLElement, scene: THREE.Scene, zones: Zone[], area: MineArea, miner: THREE.Object3D, toast?: (s: string) => void,
  handY = 1.1): MapFeel { // handY = 지갑에서 빠져나간 츄르가 날아갈 내 손 높이(m, avatar.ts avatarHandY)
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS; document.head.appendChild(s);
  }
  const sfx = uiSfx(); // 소리 단추와 같은 묶음(따로 만들면 단추로 꺼도 이 소리는 안 꺼짐)
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const fx = createOreFx(scene, zones, area);
  const shake = new THREE.Vector3();
  let shakeT = 0, shakeDur: number = F.shakeSec, shakeAmp: number = F.shakeM;

  // 떠오르는 '+N': DOM 하나를 다시 씀
  const el = document.createElement('div'); el.className = 'gc-float'; ui.appendChild(el);
  const at = new THREE.Vector3(), v = new THREE.Vector3();
  let floatT = -1;

  // 지갑으로 날아가는 조각: 미리 만든 DOM 8개를 돌려 씀
  const flies: Fly[] = Array.from({ length: 8 }, () => {
    const e = document.createElement('div'); e.className = 'gc-fly'; ui.appendChild(e);
    return { el: e, on: false, t: 0, dur: 1, x0: 0, y0: 0, cx: 0, cy: 0, x1: 0, y1: 0, land: () => {} };
  });
  const send = (d: WalletFx) => dispatchEvent(new CustomEvent<WalletFx>('gc:wallet', { detail: d }));
  const chipAt = (k: WalletKey): Pt | null => {
    const i = document.querySelector(`.sb-chip[data-k="${k}"] .sb-i`);
    if (!i || document.body.classList.contains('clean')) return null;
    const r = i.getBoundingClientRect();
    return r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  };
  /** 조각 n 개를 a → b 로(곡선). 닿을 때마다 land(몇 번째) */
  function launch(icon: string, a: Pt, b: Pt, n: number, sec: number, lift: number, land: (i: number) => void): number {
    let k = 0;
    for (let i = 0; i < flies.length && k < n; i++) {
      const f = flies[i];
      if (f.on) continue;
      const j = k++;
      f.on = true; f.dur = sec; f.t = -(j * FEEL.fly.stagger) / sec; // 음수 = 출발 전
      f.x0 = a.x + (Math.random() - 0.5) * 26; f.y0 = a.y + (Math.random() - 0.5) * 14;
      f.x1 = b.x; f.y1 = b.y;
      f.cx = f.x0 + (b.x - f.x0) * 0.2 + (Math.random() - 0.5) * 50; f.cy = Math.min(f.y0, b.y) - lift; // 먼저 위로 솟았다가 칸으로 빨려 듦
      f.el.innerHTML = icon; f.land = () => land(j);
    }
    return k;
  }
  // 광석 깨짐 → 날기는 카메라가 필요해 update 에서 띄운다
  let pendOre: { n: number } | null = null, pendPay = 0;
  const pieces = (n: number) => Math.min(FEEL.fly.max, n >= 10 ? 3 : n >= 3 ? 2 : 1);

  const oreY = (z: Zone) => area.groundY(z.pos.x, z.pos.z) ?? 0;
  let last: { coins: number; snacks: number; fur: number; pick: number } | null = null;
  const canFly = () => !calm.matches;

  function bought(n: number) {
    sfx.coin();
    const a = chipAt('ore'), b = chipAt('churu');
    if (!canFly() || !a || !b || n <= 0) return;
    send({ k: 'ore', pop: true });
    send({ k: 'churu', hold: FEEL.fly.buySec * 1000 });
    launch(GC_ICONS.churu, a, b, pieces(n), FEEL.fly.buySec, 46, (i) => { sfx.tick(1.1 + i * 0.12); send({ k: 'churu', pop: true }); });
  }

  /** "대박!" · "3연속!" 짧은 알림(둘 다면 한 줄로) */
  function claimNote(o: ClaimFeel) {
    const s = [o.jackpot ? '대박! 값 ×' + RULES.oreClaim.jackpotMul : '', o.k && streakStep(o.k) ? `${o.k}연속!` : ''].filter(Boolean).join(' · ');
    if (s) toast?.(s);
  }

  /** '+N' 을 at 자리에서 띄우고 광석 조각을 지갑으로(숫자는 조각이 닿을 때 오른다) */
  function reward(got: number) {
    el.textContent = `+${got}`;
    floatT = 0;
    if (canFly() && chipAt('ore')) { pendOre = { n: got }; send({ k: 'ore', hold: FEEL.fly.sec * 1000 + 40 }); }
    else sfx.coin();
  }

  return {
    hit(z) {
      if (z.ore) sfx.pickaxeHit(z.ore.type);
      if (!isPc()) navigator.vibrate?.(F.vibrateMs);
      if (!calm.matches) { shakeT = shakeDur = F.shakeSec; shakeAmp = F.shakeM; }
      fx.hit(z, miner.position);
    },
    broke(z, got, o = {}) {
      const k = Math.min(FEEL.streakPitchMax, Math.max(1, o.k ?? 1)), big = o.jackpot ? FEEL.jackpotFx : 1;
      if (z.ore) sfx.oreBreak(z.ore.type, 1, 1 + (k - 1) * FEEL.streakPitch);
      if (!isPc()) navigator.vibrate?.(F.vibrateMs * 2 * big);
      if (!calm.matches) { shakeT = shakeDur = FEEL.breakShakeSec; shakeAmp = F.shakeM * FEEL.breakShakeMul * big; }
      fx.broke(z, big);
      claimNote(o);
      if (got > 0) { at.set(z.pos.x, oreY(z) + F.floatLift, z.pos.z); reward(got); }
    },
    gain(p, got) { if (got > 0) { at.copy(p); reward(got); } },
    claimNote,
    coin: () => sfx.coin(),
    bought,
    paid(n) {
      if (n <= 0 || !canFly()) return;
      send({ k: 'churu', pop: true });
      pendPay = n;
    },
    upgrade: () => sfx.upgrade(),
    fur: () => sfx.furPickup(),
    watch(st) {
      if (last) {
        if (st.snacks > last.snacks) bought(st.snacks - last.snacks);
        if (st.pick > last.pick) sfx.upgrade();
        if (st.fur > last.fur) sfx.furPickup();
      }
      last = { coins: st.coins, snacks: st.snacks, fur: st.fur, pick: st.pick };
    },
    shake,
    get frozen() { return fx.frozen; },
    fx,
    update(dt, camera) {
      fx.update(dt, (z, stage) => {
        const d = Math.hypot(z.pos.x - miner.position.x, z.pos.z - miner.position.z);
        if (d < FEEL.crackHearM) sfx.oreCrack(stage, 1 - d / FEEL.crackHearM);
      });
      // 화면 떨림: 남은 시간만큼 줄어드는 무작위 흔들림
      if (shakeT > 0) {
        shakeT = Math.max(0, shakeT - dt);
        const a = shakeAmp * (shakeT / shakeDur);
        shake.set((Math.random() * 2 - 1) * a, (Math.random() * 2 - 1) * a, (Math.random() * 2 - 1) * a);
      } else shake.set(0, 0, 0);
      // 날기 출발(화면 자리가 필요한 것)
      if (pendOre) {
        const b = chipAt('ore');
        v.copy(at).setY(at.y - F.floatLift + 0.7).project(camera);
        const n = b && v.z < 1 ? launch(GC_ICONS.ore, { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }, b, pieces(pendOre.n), FEEL.fly.sec, FEEL.fly.lift, (i) => {
          if (i === 0) sfx.coin(); else sfx.tick(1 + i * 0.12);
          send({ k: 'ore', pop: true });
        }) : 0;
        if (n === 0) sfx.coin();
        pendOre = null;
      }
      if (pendPay > 0) {
        const a = chipAt('churu');
        v.copy(miner.position).setY(miner.position.y + handY).project(camera);
        if (a && v.z < 1) launch(GC_ICONS.churu, a, { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }, pieces(pendPay), FEEL.fly.paySec, 30, () => {});
        pendPay = 0;
      }
      for (const f of flies) {
        if (!f.on) continue;
        f.t += dt / f.dur;
        if (f.t < 0) continue;
        if (f.t >= 1) { f.on = false; f.el.style.display = 'none'; f.land(); continue; }
        const t = f.t * (0.55 + 0.45 * f.t), u = 1 - t; // 갈수록 빨라짐(빨려 듦)
        const x = u * u * f.x0 + 2 * u * t * f.cx + t * t * f.x1, y = u * u * f.y0 + 2 * u * t * f.cy + t * t * f.y1;
        const s = f.t < 0.15 ? 0.6 + (f.t / 0.15) * 0.65 : 1.25 + (FEEL.fly.endScale - 1.25) * ((f.t - 0.15) / 0.85);
        f.el.style.display = 'block';
        f.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${s.toFixed(3)}) rotate(${((f.t - 0.5) * 40).toFixed(1)}deg)`;
      }
      // '+N' 떠오르기: 광석 자리를 화면 좌표로 옮기고 위로 오르며 흐려짐
      if (floatT < 0) return;
      floatT += dt / F.floatSec;
      v.copy(at).project(camera);
      if (floatT >= 1 || v.z > 1 || v.z < -1) { el.style.display = 'none'; if (floatT >= 1) floatT = -1; return; }
      const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight - (calm.matches ? 0 : floatT * F.floatPx);
      el.style.display = 'block';
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${(1 + 0.25 * Math.max(0, 1 - floatT * 5)).toFixed(3)})`;
      el.style.opacity = String(floatT < 0.6 ? 1 : 1 - (floatT - 0.6) / 0.4);
    },
  };
}
