// 낚시 효과음(코드 합성): 휙 던지기 · 찌 퐁당 · 입질 알림 '띠링!' · 낚음(물 튐 + 오르는 음) · 황금(반짝이는 음 줄) · 놓침.
// src/audio/sfx.ts 가 꽉 차서 따로 둔다. 게임에서는 src/ui/soundBtn.ts fishSfx() 한 묶음만 쓴다 — 소리 단추(음소거)·크기는 uiSfx() 값을 그대로 따른다.
import type { Sfx } from './sfx';

export interface FishSfx {
  cast(): void;
  plop(): void;
  bite(): void;
  catch(kind: number): void; // 0 작은 · 1 큰 · 2 황금
  miss(): void;
}

export function createFishSfx(base: Sfx): FishSfx {
  let ctx: AudioContext | null = null, out: GainNode | null = null;
  /** 소리를 낼 수 있으면 [ctx, 출력](음소거면 null). 출력 크기 = uiSfx 의 전체 크기 */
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
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  /** 잡음(물 튐·바람): 띠 통과 필터 가운데 freq, dur 초 */
  function noise(dur: number, freq: number, q: number, v: number, delay = 0, sweep = 1) {
    const g0 = get(); if (!g0) return;
    const [c, o] = g0, t = c.currentTime + delay, n = Math.ceil(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    g.gain.value = v;
    src.connect(f); f.connect(g); g.connect(o);
    src.start(t);
  }
  return {
    cast() { noise(0.28, 700, 1.2, 0.22, 0, 3); },
    plop() { tone(620, 180, 0.16, 0.22); noise(0.18, 1500, 0.9, 0.18, 0.02, 0.5); },
    bite() { tone(880, 900, 0.09, 0.2, 'triangle'); tone(1320, 1360, 0.14, 0.2, 'triangle', 0.09); noise(0.12, 1100, 1, 0.16); },
    catch(kind) {
      noise(0.35, 1300, 0.7, 0.28, 0, 0.6); // 물에서 튀어나옴
      const notes = kind >= 2 ? [784, 988, 1175, 1568, 1976] : kind === 1 ? [659, 880, 1175] : [784, 1047];
      notes.forEach((f, i) => tone(f, f * 1.01, 0.16, 0.16, 'sine', 0.12 + i * 0.07));
      if (kind >= 2) for (let i = 0; i < 6; i++) tone(2400 + i * 260, 2600 + i * 260, 0.08, 0.06, 'sine', 0.5 + i * 0.05); // 반짝반짝
    },
    miss() { tone(420, 260, 0.22, 0.14, 'triangle'); noise(0.2, 900, 0.8, 0.1, 0.05, 0.6); },
  };
}
