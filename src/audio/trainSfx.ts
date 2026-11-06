// 기차 소리(코드 합성, 외부 파일 없음): 건널목 땡땡 · 기적. 첫 터치·키 입력 뒤에 소리가 켜진다(브라우저 규칙). 음소거는 sfx.ts 와 같은 키.
const MUTE_KEY = 'giant-cat-mute';

export interface TrainSfx { bell(vol: number, high: boolean): void; horn(vol: number): void }

export function createTrainSfx(): TrainSfx {
  let ctx: AudioContext | null = null;
  const get = () => {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  };
  const muted = () => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } };
  let armed = false; // 사용자가 한 번이라도 누른 뒤에만 연다
  const arm = () => { armed = true; removeEventListener('pointerdown', arm); removeEventListener('keydown', arm); };
  addEventListener('pointerdown', arm); addEventListener('keydown', arm);
  const ok = (vol: number) => armed && vol > 0.01 && !muted();

  return {
    // 땡: 맑은 두 음이 번갈아(높은 음/낮은 음), 짧게 울리고 사라짐
    bell(vol, high) {
      if (!ok(vol)) return;
      const c = get(), t = c.currentTime, f = high ? 1318 : 1046;
      for (const [m, a] of [[1, 0.22], [2.76, 0.07]] as const) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = f * m;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);
        o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.45);
      }
    },
    // 빠앙: 두 음 톱니파를 낮은 통과 필터로 둥글게, 길게 시작해 천천히 줄어듦
    horn(vol) {
      if (!ok(vol)) return;
      const c = get(), t = c.currentTime;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * vol, t + 0.08); g.gain.setValueAtTime(0.16 * vol, t + 0.7); g.gain.exponentialRampToValueAtTime(0.0008, t + 1.5);
      for (const f of [330, 415]) {
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.15);
        o.connect(lp); o.start(t); o.stop(t + 1.55);
      }
      lp.connect(g).connect(c.destination);
    },
  };
}
