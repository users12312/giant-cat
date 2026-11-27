// 집고양이 놀이 소리(모두 코드 합성, 녹음 없음 → 출처 표기 불필요). 사람 목소리 같은 소리 금지 · 낮고 굵은 '아저씨' 소리 금지:
// 뽁(점프 뜸) · 통(착지, 높을수록 조금 크게) · 톡(앞발 닿음) · 물건마다 떨어지는 소리(컵 땡그랑 · 공 통통 · 리모컨 탁).

import { createSamples } from '../../src/audio/samples';

export function createCatSfx() {
  let ctx: AudioContext | null = null, out: GainNode | null = null;
  const unlock = () => {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain(); out.gain.value = 0.55;
      const comp = ctx.createDynamicsCompressor(); out.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  };
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
  const sx = createSamples(() => ctx, () => out);

  function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur: number, freq: number, q: number, vol: number, delay = 0) {
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay;
    const n = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
    s.connect(f).connect(g).connect(out); s.start(t);
  }
  const jitter0 = (k = 0.06) => 1 + (Math.random() * 2 - 1) * k;
  // 몸 크기(배율): 큰 몸은 발소리가 조금 낮고 크게(그래도 아저씨처럼 굵지 않게: 3배에서 음 0.75배·소리 1.35배까지)
  let pk = 1, vk = 1;
  const jitter = (k = 0.06) => jitter0(k) * pk;

  return {
    /** 뽁: 높고 짧게 올라가는 방울 */
    takeoff() { const j = jitter(); tone('sine', 520 * j, 1150 * j, 0.09, 0.22 * vk); noise(0.03, 3200 * pk, 1.5, 0.05 * vk); },
    /** 통: 말랑한 발바닥 착지(높은 데서 내려오면 조금 크게, 그래도 가볍게) */
    land(drop: number) {
      const k = Math.min(1, 0.45 + Math.max(0, drop) * 0.7) * vk, j = jitter();
      if (sx.play('thud', 0.45 * k, 1.6 * pk)) return;
      tone('sine', 330 * j, 190 * j, 0.11, 0.2 * k); noise(0.05, 900, 0.9, 0.08 * k);
    },
    /** 톡: 앞발이 물건에 닿음 */
    tap() { if (sx.play('wood', 0.35, 1.5)) return; const j = jitter0(); tone('triangle', 1250 * j, 900 * j, 0.06, 0.18); noise(0.02, 4200, 2, 0.05); },
    /** 말썽 하나 해냄: 맑은 띵-띵(위로) */
    check() { if (sx.play('ok', 0.55, 1.1, 0.02)) return; tone('sine', 1320, 1320, 0.16, 0.16); tone('sine', 1760, 1760, 0.22, 0.14, 0.09); tone('triangle', 2640, 2640, 0.12, 0.04, 0.09); },
    /** 오늘의 말썽 끝: 짧은 오르는 가락 */
    done() { if (sx.play('ok', 0.7, 0.95, 0.02)) return; [784, 988, 1175, 1568].forEach((f, i) => { tone('sine', f, f, 0.22, 0.13, i * 0.1); tone('triangle', f * 2, f * 2, 0.1, 0.03, i * 0.1); }); },
    /** 몸 크기(배율 k, 1단계 0.4 기준)에 맞춰 발소리 음·크기를 바꿈(커질 때 매 화면) */
    size(k: number) { const r = Math.max(1, k / 0.4); pk = Math.max(0.75, r ** -0.14); vk = Math.min(1.35, r ** 0.15); },
    /** 쑥 커짐: 부드럽게 위로 미끄러지는 방울 두 겹 + 반짝(짧고 작게, 사람 소리 같지 않게) */
    grow() {
      tone('sine', 330, 990, 0.42, 0.16); tone('sine', 495, 1485, 0.38, 0.07, 0.04);
      [1760, 2350, 2640].forEach((f, i) => tone('triangle', f, f, 0.1, 0.035, 0.28 + i * 0.06));
    },
    /** 꿈쩍 않음: 무거운 물건에 막힘(낮고 짧은 '툭', 작게) */
    nope() { tone('sine', 260, 200, 0.08, 0.1); noise(0.03, 600, 1, 0.04); },
    /** 쿵: 큰 와르르(멈칫 순간) — 낮은 통 + 짧은 바람(사람 소리 아님) */
    boom(k = 1) { if (!sx.play('thud', Math.min(1, 0.7 * k), 0.78, 0.03)) { tone('sine', 150, 70, 0.32, 0.26 * k); } noise(0.22, 520, 0.6, 0.07 * k, 0.01); },
    /** 뽁: 장치가 저절로 다시 세워짐(빠른 판) — 작고 높은 방울 둘 */
    pop() { tone('sine', 700, 1300, 0.08, 0.1); tone('sine', 900, 1700, 0.07, 0.06, 0.07); },
    /** 휙: 앞발을 허공에 */
    swish() { noise(0.12, 2400, 0.7, 0.05); },
    /** 물건이 부딪힘(세기 = 속도 m/s). 종류: cup·ceramic 땡그랑 · ball·yarn 통통 · fruit 퐁 · remote·plastic 탁 · paper 퍽 · soft 폭 · wood 톡 · shatter 와장창(작게) */
    impact(kind: string, v: number, rate = 1, volK = 1) { // rate·volK = 와르르 덩어리를 따라 음·크기가 오름(catChainFx tone)
      const k = Math.min(1, v / 3), j = jitter0(0.08) * rate, vol = (0.25 + 0.75 * k) * volK; // 세게 부딪힐수록 크게
      const real: Record<string, [string, number, number]> = {
        cup: ['ceramic', 0.8, 1], ceramic: ['ceramic', 0.8, 1], wood: ['wood', 0.85, 1], shatter: ['shatter', 0.9, 1], metal: ['metal', 0.8, 1],
        remote: ['plastic', 0.8, 1], plastic: ['plastic', 0.8, 1], paper: ['thud', 0.6, 1.3], book: ['thud', 0.75, 1.15],
      };
      const r = real[kind];
      if (r && sx.play(r[0], Math.min(1, r[1] * vol), r[2] * rate)) return;
      switch (kind) {
        case 'cup': case 'ceramic':
          tone('sine', 2150 * j, 2050 * j, 0.32, 0.12 * k + 0.02); tone('sine', 3380 * j, 3300 * j, 0.22, 0.06 * k + 0.01); noise(0.03, 5000, 2, 0.06 * k); break;
        case 'ball': tone('sine', 420 * j, 680 * j, 0.14, 0.16 * k + 0.03); break;
        case 'yarn': tone('sine', 300 * j, 420 * j, 0.1, 0.08 * k + 0.02); noise(0.04, 700, 0.8, 0.05 * k); break;
        case 'fruit': tone('sine', 520 * j, 300 * j, 0.09, 0.14 * k + 0.03); noise(0.03, 1200, 1, 0.04 * k); break;
        case 'paper': noise(0.07, 650 * j, 0.7, 0.16 * k + 0.03); tone('sine', 240 * j, 180 * j, 0.06, 0.05 * k); break;
        case 'soft': noise(0.1, 420 * j, 0.6, 0.08 * k + 0.02); break;
        case 'wood': tone('triangle', 900 * j, 760 * j, 0.05, 0.1 * k + 0.02); noise(0.025, 2600, 1.5, 0.05 * k); break;
        case 'shatter':
          for (let i = 0; i < 7; i++) { const f = 2400 + Math.random() * 2600; tone('sine', f, f * 0.97, 0.18 + Math.random() * 0.15, 0.05 + Math.random() * 0.04, i * 0.018 + Math.random() * 0.02); }
          noise(0.12, 5200, 1.2, 0.09); break;
        default: noise(0.045, 1900 * j, 1.6, 0.16 * k + 0.03); tone('square', 700 * j, 520 * j, 0.03, 0.03 * k);
      }
    },
  };
}
export type CatSfx = ReturnType<typeof createCatSfx>;
