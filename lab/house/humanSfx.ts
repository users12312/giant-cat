// 집사 발소리 '쿵쿵': 쥐만 한 고양이에게 거인이 다가오는 걸 알림. 사람 목소리 아님 — 낮은 북 같은 둥근 소리(코드로 합성, 파일 없음).
// 낮은 음(약 62→38 Hz, 0.22초) + 조금 높은 '퐁'(약 150 Hz, 짧게) + 아주 작은 바닥 스침. 가까울수록 크고 낮은 음이 또렷.
// 브라우저 규칙상 처음 누르기/키 입력 뒤에 소리가 남.
import { HOUSE_HUMAN as H } from '../../shared/rules/house';

export function createSteps() {
  let ctx: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
  const wake = () => {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain(); out.gain.value = H.step.vol; out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  };
  addEventListener('pointerdown', wake);
  addEventListener('keydown', wake);

  /** 한 걸음. k = 0~1 세기(거리·빠르기 반영) */
  function thump(k: number) {
    if (!ctx || !out || ctx.state !== 'running' || k < 0.02) return;
    const t = ctx.currentTime + 0.005;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(62 + Math.random() * 6, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.2);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.9 * k, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.26);
    const p = ctx.createOscillator(), pg = ctx.createGain();
    p.type = 'triangle';
    p.frequency.setValueAtTime(150 + Math.random() * 20, t);
    p.frequency.exponentialRampToValueAtTime(90, t + 0.07);
    pg.gain.setValueAtTime(0.22 * k, t);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    p.connect(pg); pg.connect(out); p.start(t); p.stop(t + 0.1);
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain();
    n.buffer = noise; f.type = 'lowpass'; f.frequency.value = 420;
    ng.gain.value = 0.12 * k;
    n.connect(f); f.connect(ng); ng.connect(out); n.start(t);
  }
  return {
    /** 발이 닿음. dist = 듣는 쪽(고양이)까지 거리, speed = 집사 빠르기(m/s) */
    step(dist: number, speed: number) {
      const near = Math.max(0, 1 - dist / H.step.far);
      thump(near * near * Math.min(1, 0.45 + speed * 0.5));
    },
    dispose() { removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); void ctx?.close(); },
  };
}
