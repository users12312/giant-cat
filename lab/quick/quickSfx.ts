// 빠른 판 소리(만든 소리, 사람 목소리 없음): 동전 딸깍 · 두근 · 성공 반짝 · 실패 뿅 · 재채기 바람(짧은 숨소리 같은 잡음, 목소리 아님) · 단추 톡.
let ac: AudioContext | null = null;
function ctx() {
  try {
    ac ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ac.state === 'suspended') void ac.resume();
  } catch { ac = null; }
  return ac;
}
function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
  const a = ctx(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur: number, freq: number, q: number, vol: number, delay = 0) {
  const a = ctx(); if (!a) return;
  const t = a.currentTime + delay, n = Math.ceil(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination); src.start(t);
}
let coinT = 0;
export const quickSfx = {
  coin(n: number) { // 잦으면 거름(초당 약 12번)
    const now = performance.now(); if (now - coinT < 80) return; coinT = now;
    const up = Math.min(1.5, 1 + n / 40);
    tone('sine', 1320 * up, 1320 * up, 0.07, 0.07); tone('sine', 1980 * up, 1980 * up, 0.12, 0.06, 0.05);
  },
  tap() { tone('triangle', 880, 660, 0.06, 0.08); },
  beat(i: number) { tone('sine', 90, 55, 0.18, 0.35, i * 0.32); tone('sine', 80, 50, 0.16, 0.25, i * 0.32 + 0.14); },
  success() { [784, 988, 1175, 1568, 2093].forEach((f, i) => { tone('sine', f, f, 0.24, 0.1, i * 0.07); tone('triangle', f * 2, f * 2, 0.1, 0.025, i * 0.07); }); },
  fail() { tone('sine', 520, 260, 0.35, 0.12); tone('triangle', 390, 200, 0.4, 0.05, 0.08); },
  sneeze() { noise(0.05, 2600, 1.2, 0.18, 0); noise(0.18, 1500, 0.8, 0.22, 0.09); },
  drop() { tone('sine', 300, 140, 0.4, 0.12, 0.1); },
  end() { [988, 784, 1175].forEach((f, i) => tone('sine', f, f, 0.2, 0.09, i * 0.09)); },
  count() { tone('sine', 1500, 1500, 0.04, 0.04); },
};
