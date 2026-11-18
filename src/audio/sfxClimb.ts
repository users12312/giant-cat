// 오르기 효과음: 깃발 방울 '딩'(climb-bell.mp3)·바람 루프(climb/wind-loop.ogg)·점프·착지·발판·층·기록·귀끝·단추 녹음 7개가 CC0(docs/출처.md, 오르기에서만 받음), 나머지는 코드 합성.
// 점프 · 착지(세기) · 발판마다 한 칸씩 올라가는 음(층마다 음계를 이어 감) · 깃발 딩 · 떨어질 때 휘익 · 푹신 방석 퐁 · 높이 따라 커지는 바람(반복) ·
// 몸 털기 예고·우르릉 · 꼭 잡기 · 신기록 · 층 도착 · 귀끝 도착. uiSfx() 의 음소거·크기를 그대로 따른다(소리 단추로 같이 꺼짐).
import type { Sfx } from './sfx';

export interface ClimbSfx {
  jump(high: boolean): void;
  land(k: number): void;
  /** n = 이번 오르기에서 밟은 새 발판 수(음이 한 칸씩 올라감) */
  step(n: number): void;
  chime(): void; whoosh(): void; bounce(): void;
  /** 바람 세기 0~1(높이). 매 프레임 불러도 됨 */
  wind(k: number): void;
  warn(): void; rumble(): void; grip(): void; record(): void; layer(): void; top(): void; tap(): void;
  /** 간식 배달: 줍기 '뽁'(n = 이제 등에 진 수, 음이 올라감) · 떨어뜨림(굴러감) · 고양이가 입 벌림 '아~' · 냠(i 번째, 한 칸씩 올라감) · 다묾 · 골골(초, 0 = 멈춤) · 혀로 핥기 '할짝' */
  pick(n: number): void; drop(): void; ahh(): void; nom(i: number): void; gulp(): void; purr(sec: number): void; lick(): void;
  stop(): void;
}

const SAMPLES = ['jump', 'pop', 'thump', 'layer', 'record', 'top', 'tap']; // 오르기에서만 받는 CC0 녹음(public/sounds/climb/, 못 받으면 합성음)
const SCALE = [0, 2, 4, 7, 9]; // 5음 음계(어느 칸이 이어져도 듣기 좋게)

export function createClimbSfx(base: Sfx): ClimbSfx {
  let ctx: AudioContext | null = null, out: GainNode | null = null, bell: AudioBuffer | null = null, bellLoading = false;
  let windBuf: AudioBuffer | null = null, windLoading = false; // 바람 루프(CC0 녹음, 없으면 합성 잡음)
  let windSrc: AudioBufferSourceNode | null = null, windGain: GainNode | null = null, windF: BiquadFilterNode | null = null;
  let windReal = false, samplesLoading = false;
  const samples: Record<string, AudioBuffer | undefined> = {};
  let armed = false; // 브라우저는 누르기 전에는 소리를 못 켬 → 처음 누를 때까지 아무것도 만들지 않음
  const arm = () => { armed = true; removeEventListener('pointerdown', arm, true); removeEventListener('keydown', arm, true); };
  addEventListener('pointerdown', arm, true); addEventListener('keydown', arm, true);
  function get(): [AudioContext, GainNode] | null {
    if (!armed) return null;
    try {
      if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.connect(ctx.destination); }
      if (ctx.state === 'suspended') void ctx.resume();
      out!.gain.value = base.isMuted() ? 0 : base.getMasterVolume();
      if (!bell && !bellLoading) {
        bellLoading = true;
        fetch('/sounds/climb-bell.mp3').then((r) => r.arrayBuffer()).then((a) => ctx!.decodeAudioData(a)).then((b) => { bell = b; }).catch(() => { /* 없으면 합성 딩 */ });
      }
      if (!samplesLoading) {
        samplesLoading = true;
        for (const n of SAMPLES) fetch(`/sounds/climb/${n}.mp3`).then((r) => r.arrayBuffer()).then((a) => ctx!.decodeAudioData(a)).then((b) => { samples[n] = b; }).catch(() => { /* 없으면 합성음 */ });
      }
      if (!windBuf && !windLoading) {
        windLoading = true;
        fetch('/sounds/climb/wind-loop.ogg').then((r) => r.arrayBuffer()).then((a) => ctx!.decodeAudioData(a)).then((b) => { windBuf = b; }).catch(() => { /* 없으면 합성 바람 */ });
      }
      return base.isMuted() ? null : [ctx, out!];
    } catch { return null; }
  }
  function tone(f0: number, f1: number, dur: number, v: number, type: OscillatorType = 'sine', delay = 0) {
    const g0 = get(); if (!g0) return;
    const [c, o] = g0, t = c.currentTime + delay, osc = c.createOscillator(), g = c.createGain();
    osc.type = type; osc.connect(g); g.connect(o);
    osc.frequency.setValueAtTime(f0, t); osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.start(t); osc.stop(t + dur + 0.03);
  }
  let noiseBuf: AudioBuffer | null = null, purrStop: (() => void) | null = null;
  function noiseBuffer(c: AudioContext) {
    if (noiseBuf) return noiseBuf;
    const n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 + w * 0.15; } // 갈색 잡음(부드러운 바람)
    return (noiseBuf = b);
  }
  function noise(dur: number, f0: number, f1: number, q: number, v: number, delay = 0, type: BiquadFilterType = 'bandpass') {
    const g0 = get(); if (!g0) return;
    const [c, o] = g0, t = c.currentTime + delay, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = noiseBuffer(c); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.08, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(o); src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  const notes = (fs: number[], gap: number, dur: number, v: number, type: OscillatorType = 'triangle', delay = 0) => fs.forEach((f, i) => tone(f, f * 1.004, dur, v, type, delay + i * gap));
  /** 녹음이 이미 받아져 있으면 재생하고 true, 아니면 false(그때는 합성음) */
  function sample(name: string, rate = 1, v = 0.5): boolean {
    const b = samples[name], g0 = b && get(); if (!b || !g0) return false;
    const [c, o] = g0, s = c.createBufferSource(), g = c.createGain();
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = v; s.connect(g); g.connect(o); s.start(); return true;
  }
  function ding(rate = 1, v = 0.55) {
    const g0 = get(); if (!g0) return;
    if (!bell) { notes([1568 * rate, 2093 * rate], 0.05, 0.6, 0.16, 'sine'); return; }
    const [c, o] = g0, s = c.createBufferSource(), g = c.createGain();
    s.buffer = bell; s.playbackRate.value = rate; g.gain.value = v; s.connect(g); g.connect(o); s.start();
  }
  return {
    jump(high) { if (sample('jump', high ? 1.25 : 1, 0.6)) return; tone(280, high ? 760 : 560, 0.15, 0.13, 'sine'); noise(0.12, 900, 2200, 0.8, 0.05); },
    land(k) { const v = Math.min(1, k); if (sample('thump', 0.9 - v * 0.35, 0.35 + v * 0.45)) return; tone(150, 70, 0.12 + v * 0.08, 0.12 + v * 0.18, 'sine'); noise(0.1 + v * 0.1, 500, 160, 0.7, 0.06 + v * 0.12); },
    step(n) {
      const i = Math.max(0, n), oct = Math.floor(i / SCALE.length), f = 392 * Math.pow(2, (SCALE[i % SCALE.length] + 12 * Math.min(2, oct)) / 12);
      if (sample('pop', f / 392, 0.45)) return;
      tone(f, f * 1.003, 0.22, 0.12, 'triangle', 0.02); tone(f * 2, f * 2, 0.12, 0.04, 'sine', 0.02);
    },
    chime() { ding(1, 0.6); notes([1047, 1319, 1568], 0.08, 0.35, 0.07, 'sine', 0.05); },
    whoosh() { noise(0.55, 1800, 380, 0.9, 0.22); },
    bounce() { tone(220, 520, 0.22, 0.2, 'sine'); tone(330, 780, 0.2, 0.08, 'triangle', 0.05); },
    wind(k) {
      const g0 = get(); if (!g0) { if (windGain) windGain.gain.value = 0; return; }
      const [c, o] = g0;
      if (!windSrc || (windBuf && !windReal)) {
        if (windSrc) { try { windSrc.stop(); } catch { /* 이미 멈춤 */ } }
        windReal = !!windBuf;
        windSrc = c.createBufferSource(); windSrc.buffer = windBuf ?? noiseBuffer(c); windSrc.loop = true;
        windF = c.createBiquadFilter(); windF.type = 'lowpass'; windF.Q.value = 0.6;
        windGain = c.createGain(); windGain.gain.value = 0;
        windSrc.connect(windF); windF.connect(windGain); windGain.connect(o); windSrc.start();
      }
      const t = c.currentTime, gust = 0.75 + 0.25 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1);
      windGain!.gain.setTargetAtTime(Math.max(0, Math.min(1, k)) * (windReal ? 0.5 : 0.16) * gust, t, 0.3);
      windF!.frequency.setTargetAtTime(windReal ? 1200 + k * 9000 : 260 + k * 900 * gust, t, 0.3);
    },
    warn() { notes([880, 660, 880, 660], 0.13, 0.12, 0.12, 'square'); tone(196, 180, 0.5, 0.12, 'sawtooth'); },
    rumble() { tone(70, 48, 1.5, 0.3, 'sine'); noise(1.5, 300, 120, 0.6, 0.25, 0, 'lowpass'); noise(1.2, 2600, 1800, 1.5, 0.05, 0.1); },
    grip() { tone(520, 420, 0.08, 0.12, 'triangle'); },
    record() { if (sample('record', 1, 0.5)) { ding(1.5, 0.3); return; } notes([784, 988, 1175, 1568], 0.07, 0.28, 0.12, 'triangle'); ding(1.5, 0.35); },
    layer() { if (sample('layer', 1, 0.5)) { ding(1.26, 0.3); return; } notes([523, 659, 784, 1047], 0.1, 0.35, 0.14, 'triangle'); ding(1.26, 0.45); },
    top() { if (sample('top', 1, 0.55)) { ding(1.5, 0.3); return; } notes([523, 659, 784, 1047, 1319, 1568], 0.1, 0.45, 0.14, 'triangle'); ding(1, 0.6); ding(1.5, 0.4); },
    tap() { if (sample('tap', 1, 0.4)) return; tone(660, 520, 0.06, 0.1, 'triangle'); },
    pick(n) { const f = 523 * Math.pow(2, (SCALE[Math.min(4, Math.max(0, n - 1))] + 12) / 12); if (sample('pop', f / 392, 0.5)) { tone(f * 2, f * 2.2, 0.08, 0.05, 'sine', 0.03); return; } tone(f, f * 1.6, 0.09, 0.16, 'sine'); tone(f * 2, f * 2, 0.1, 0.05, 'triangle', 0.04); },
    drop() { tone(620, 260, 0.32, 0.12, 'triangle'); tone(300, 240, 0.1, 0.08, 'sine', 0.45); tone(280, 230, 0.08, 0.05, 'sine', 0.66); },
    ahh() { noise(0.7, 500, 900, 1.2, 0.05); tone(180, 230, 0.7, 0.07, 'sine'); },
    nom(i) { const f = 330 * Math.pow(2, SCALE[i % SCALE.length] / 12); tone(f * 1.5, f * 0.75, 0.11, 0.2, 'sine'); noise(0.07, 1400, 700, 1.2, 0.05); if (!sample('pop', (f * 2) / 392, 0.3)) tone(f * 2, f * 2, 0.08, 0.05, 'triangle', 0.03); },
    gulp() { tone(260, 120, 0.16, 0.22, 'sine'); noise(0.1, 600, 300, 1, 0.06); },
    lick() { noise(0.16, 2600, 1300, 2.5, 0.07); noise(0.12, 2200, 1100, 2.5, 0.05, 0.2); },
    purr(sec) {
      if (purrStop) { purrStop(); purrStop = null; }
      const g0 = sec > 0 ? get() : null; if (!g0) return;
      const [c, o] = g0, t0 = c.currentTime, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), am = c.createGain(), lfo = c.createOscillator(), depth = c.createGain();
      src.buffer = noiseBuffer(c); src.loop = true; f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 2;
      lfo.type = 'sine'; lfo.frequency.value = 24; depth.gain.value = 0.5; am.gain.value = 0.5; // 숨 들이쉬고 내쉬며 '그르르' 떨림(초당 24번)
      lfo.connect(depth); depth.connect(am.gain);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.55, t0 + 0.35); g.gain.setValueAtTime(0.55, t0 + Math.max(0.4, sec - 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + sec);
      src.connect(f); f.connect(am); am.connect(g); g.connect(o);
      src.start(t0, Math.random()); lfo.start(t0); src.stop(t0 + sec + 0.05); lfo.stop(t0 + sec + 0.05);
      purrStop = () => { try { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0.0001, c.currentTime, 0.08); src.stop(c.currentTime + 0.3); lfo.stop(c.currentTime + 0.3); } catch { /* 이미 멈춤 */ } };
    },
    stop() { if (windGain) windGain.gain.value = 0; },
  };
}
