// 꼬리 뺏기 효과음(모두 코드 합성, 외부 음원 없음): 누름 · 덮치기 휙 · 뺏기 '뽁' · 뺏김 · 갖다 줌 딩 · 3·2·1 · 시작 · 끝 호루라기 · 이김/짐 가락 ·
// 점프 · 꼬리 다시 자람 · 앞발 신호·톡 · 황금 꼬리 · 줍기. 게임에서는 src/ui/soundBtn.ts 의 uiSfx() 음소거·크기를 그대로 따른다(소리 단추로 같이 꺼짐).
import type { Sfx } from './sfx';

export interface TailSfx {
  tap(): void; whoosh(): void; pop(): void; stolen(): void; ding(n: number): void;
  tick(n: number): void; go(): void; whistle(): void; win(): void; lose(): void;
  jump(): void; regrow(): void; pawWarn(): void; pawHit(): void; gold(): void; pick(): void; miss(): void;
  /** 마지막 10초 째깍(n = 남은 초, 3초부터 더 높고 크게) · 판 중 알림(뒤로 돌아가요 등) */
  count(n: number): void; hint(): void;
}

export function createTailSfx(base: Sfx): TailSfx {
  let ctx: AudioContext | null = null, out: GainNode | null = null;
  function get(): [AudioContext, GainNode] | null {
    if (base.isMuted()) return null;
    try {
      if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.connect(ctx.destination); }
      if (ctx.state === 'suspended') void ctx.resume();
      out!.gain.value = base.getMasterVolume();
      return [ctx, out!];
    } catch { return null; }
  }
  /** 음 하나: f0 → f1 로 미끄러지며 dur 초, 크기 v */
  function tone(f0: number, f1: number, dur: number, v: number, type: OscillatorType = 'sine', delay = 0) {
    const g0 = get(); if (!g0) return;
    const [c, o] = g0, t = c.currentTime + delay;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = type; osc.connect(g); g.connect(o);
    osc.frequency.setValueAtTime(f0, t); osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  /** 잡음: 띠 통과 필터 가운데 freq(→ freq × sweep), dur 초 */
  function noise(dur: number, freq: number, q: number, v: number, delay = 0, sweep = 1) {
    const g0 = get(); if (!g0) return;
    const [c, o] = g0, t = c.currentTime + delay, n = Math.ceil(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    g.gain.value = v; src.connect(f); f.connect(g); g.connect(o); src.start(t);
  }
  const notes = (fs: number[], gap: number, dur: number, v: number, type: OscillatorType = 'triangle', delay = 0) => fs.forEach((f, i) => tone(f, f * 1.005, dur, v, type, delay + i * gap));
  return {
    tap() { tone(660, 520, 0.06, 0.12, 'triangle'); },
    whoosh() { noise(0.22, 900, 1.4, 0.28, 0, 2.6); },
    pop() { tone(1500, 260, 0.09, 0.32, 'sine'); tone(520, 900, 0.07, 0.18, 'square', 0.005); notes([1047, 1568], 0.06, 0.12, 0.13, 'sine', 0.07); },
    stolen() { tone(780, 300, 0.28, 0.2, 'triangle'); noise(0.12, 1800, 1, 0.08); },
    ding(n) { const f = 1046 * Math.pow(1.06, Math.min(n, 6)); tone(f, f, 0.5, 0.22, 'sine'); tone(f * 2, f * 2, 0.3, 0.08, 'sine'); },
    tick(n) { const f = n === 3 ? 523 : n === 2 ? 587 : 659; tone(f, f, 0.16, 0.22, 'triangle'); },
    go() { notes([784, 1047], 0.07, 0.25, 0.2, 'triangle'); },
    whistle() { const g0 = get(); if (!g0) return; tone(2200, 2300, 0.55, 0.16, 'sine'); tone(2350, 2250, 0.55, 0.06, 'square'); noise(0.5, 2400, 4, 0.05); },
    win() { notes([523, 659, 784, 1047], 0.11, 0.3, 0.2); notes([1319, 1568], 0.12, 0.35, 0.14, 'sine', 0.5); },
    lose() { notes([523, 494, 440, 392], 0.16, 0.32, 0.17); },
    jump() { tone(300, 720, 0.16, 0.16, 'sine'); },
    regrow() { tone(420, 980, 0.2, 0.13, 'sine'); },
    pawWarn() { tone(330, 660, 0.9, 0.08, 'sawtooth'); tone(331, 662, 0.9, 0.05, 'triangle'); },
    pawHit() { tone(140, 50, 0.3, 0.42, 'sine'); noise(0.25, 300, 0.8, 0.25, 0, 0.5); },
    gold() { notes([1175, 1568, 1976, 2349, 2637], 0.07, 0.25, 0.1, 'sine'); },
    pick() { tone(880, 1320, 0.1, 0.13, 'triangle'); },
    miss() { tone(260, 160, 0.16, 0.14, 'triangle'); noise(0.14, 500, 0.8, 0.1); },
    count(n) { const f = n <= 3 ? 1175 : 880; tone(f, f * 0.98, n <= 3 ? 0.12 : 0.06, n <= 3 ? 0.16 : 0.08, 'triangle'); noise(0.03, 3000, 2, n <= 3 ? 0.06 : 0.03); },
    hint() { notes([659, 880], 0.08, 0.14, 0.09, 'sine'); },
  };
}
