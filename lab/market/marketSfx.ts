// 시장 소리(코드 합성, 녹음 없음 — 출처 표기 불필요 · 사람 목소리 같은 소리 없음): 거실 효과음(lab/catmove/catSfx.ts)과 같은 방식.
// 장치 D '소리 바뀜': 시장 바탕 소리 = 가끔 얼음 긁기(사각) · 물 튀김(찰방) · 저울 쇠 소리(챙) · 멀리 셔터 덜컹(우르르, 작게). 이름 카드 = 맑은 두 음.
// 끝 장면 = 유리 와장창(크게) + 위로 미끄러지는 방울. 처음 누르거나 키를 눌러야 소리가 남(브라우저 규칙).
import { createSamples } from '../../src/audio/samples';

export function createMarketSfx() {
  let ctx: AudioContext | null = null, out: GainNode | null = null, amb = 0, on = true;
  const unlock = () => {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain(); out.gain.value = 0.5;
      const comp = ctx.createDynamicsCompressor(); out.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  };
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
  const sx = createSamples(() => ctx, () => out);

  function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur: number, freq: number, q: number, vol: number, delay = 0, type: BiquadFilterType = 'bandpass', shape = 2) {
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay, n = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** shape;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
    s.connect(f).connect(g).connect(out); s.start(t);
  }
  const AMB = [
    () => { for (let i = 0; i < 3; i++) noise(0.09, 3800 + Math.random() * 1500, 1.4, 0.035, i * 0.12); }, // 얼음 긁기
    () => { noise(0.18, 1100, 0.8, 0.05); tone('sine', 900, 1500, 0.06, 0.03, 0.03); }, // 물 찰방
    () => { tone('triangle', 2600, 2550, 0.35, 0.025); tone('sine', 3900, 3850, 0.25, 0.012); }, // 저울 쇠 챙
    () => { for (let i = 0; i < 6; i++) noise(0.05, 380 + Math.random() * 120, 1.2, 0.02, i * 0.06); }, // 멀리 셔터 덜컹
  ];
  return {
    /** 장치 D 이름 카드: 맑은 두 음(아래 → 위) */
    chime() { if (sx.play('ok', 0.6, 1, 0.02)) return; tone('sine', 880, 880, 0.35, 0.14); tone('sine', 1320, 1320, 0.5, 0.12, 0.16); tone('triangle', 2640, 2640, 0.2, 0.03, 0.16); },
    /** 할 일 카드 칸이 채워짐: 짧은 반짝 */
    tick() { if (sx.play('ui', 0.6, 1.2)) return; tone('sine', 1568, 1568, 0.14, 0.1); tone('sine', 2093, 2093, 0.2, 0.08, 0.07); },
    /** 끝 장면: 유리 와장창 + 위로 미끄러지는 방울 */
    burst() {
      if (sx.play('shatter', 1, 0.9)) { setTimeout(() => sx.play('shatter', 0.7, 1.1), 90); tone('sine', 330, 1320, 0.9, 0.12, 0.1); tone('sine', 495, 1980, 0.8, 0.06, 0.16); return; }
      for (let i = 0; i < 14; i++) { const f = 2200 + Math.random() * 3200; tone('sine', f, f * 0.96, 0.25 + Math.random() * 0.3, 0.05 + Math.random() * 0.05, i * 0.02 + Math.random() * 0.03); }
      noise(0.4, 5200, 0.9, 0.16, 0, 'bandpass', 1.5);
      tone('sine', 330, 1320, 0.9, 0.12, 0.1); tone('sine', 495, 1980, 0.8, 0.06, 0.16);
    },
    /** 시장 바탕 소리(매 화면): 2~5초마다 하나 */
    update(dt: number) {
      if (!on || !ctx) return;
      amb -= dt;
      if (amb <= 0) { amb = 2 + Math.random() * 3; AMB[Math.floor(Math.random() * AMB.length)](); }
    },
    set enabled(v: boolean) { on = v; },
  };
}
export type MarketSfx = ReturnType<typeof createMarketSfx>;
