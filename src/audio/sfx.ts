/**
 * 웹 오디오 API로 실시간 합성된 효과음 시스템
 * 모든 소리는 오실레이터, 노이즈, 필터로 생성 (외부 파일 없음)
 */

const MUTE_KEY = 'giant-cat-mute';
const MAX_VOICES = 16;

/** 공간 감쇠 계산 (거리 기반 볼륨) */
export function spatialGain(
  listener: { x: number; z: number },
  source: { x: number; z: number },
  maxDist = 30
): number {
  const dx = source.x - listener.x;
  const dz = source.z - listener.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  return Math.max(0, 1 - dist / maxDist);
}

export interface Sfx {
  unlock(): void;
  setMasterVolume(v: number): void;
  getMasterVolume(): number;
  toggleMute(): boolean;
  isMuted(): boolean;
  step(surface: 'dirt' | 'stone' | 'wood', volume?: number): void;
  pickaxeHit(ore: 'stone' | 'copper' | 'gold' | 'diamond', volume?: number): void;
  oreBreak(ore: 'stone' | 'copper' | 'gold' | 'diamond', volume?: number): void;
  coin(volume?: number): void;
  throwTreat(volume?: number): void;
  catEat(volume?: number): void;
  purr(seconds: number, volume?: number): () => void;
  meow(volume?: number): void;
  furPickup(volume?: number): void;
  upgrade(volume?: number): void;
  growth(level: number, volume?: number): void;
  uiTap(volume?: number): void;
}

export function createSfx(): Sfx {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let masterVolume = 0.7;
  let muted = false;
  const activeNodes: AudioNode[] = [];

  // localStorage에서 음소거 상태 복원
  try {
    const stored = localStorage.getItem(MUTE_KEY);
    if (stored) muted = stored === '1';
  } catch {}

  function getCtx(): AudioContext {
    if (!ctx) {
      ctx = new AudioContext();
      masterGain = ctx.createGain();
      masterGain.connect(ctx.destination);
      updateMasterGain();
    }
    return ctx;
  }

  function updateMasterGain() {
    if (masterGain) {
      masterGain.gain.value = muted ? 0 : masterVolume;
    }
  }

  function unlock() {
    const c = getCtx();
    if (c.state === 'suspended') {
      c.resume();
    }
  }

  function setMasterVolume(v: number) {
    masterVolume = Math.max(0, Math.min(1, v));
    updateMasterGain();
  }

  function getMasterVolume() {
    return masterVolume;
  }

  function toggleMute(): boolean {
    muted = !muted;
    updateMasterGain();
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {}
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function limitVoices() {
    while (activeNodes.length >= MAX_VOICES) {
      const old = activeNodes.shift();
      if (old) old.disconnect();
    }
  }

  function rnd(min: number, max: number) {
    return min + Math.random() * (max - min);
  }

  function playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 1
  ) {
    limitVoices();
    const c = getCtx();
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.value = freq * rnd(0.98, 1.02);
    osc.connect(gain);
    gain.connect(masterGain!);
    gain.gain.value = volume;
    const now = c.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.start(now);
    osc.stop(now + duration);
    activeNodes.push(osc);
    setTimeout(() => {
      const idx = activeNodes.indexOf(osc);
      if (idx >= 0) activeNodes.splice(idx, 1);
    }, duration * 1000 + 100);
  }

  function playNoise(
    duration: number,
    filterFreq: number,
    filterQ: number,
    volume = 1
  ) {
    limitVoices();
    const c = getCtx();
    const bufferSize = c.sampleRate * duration;
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = filterQ;
    const gain = c.createGain();
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain!);
    const now = c.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.start(now);
    activeNodes.push(src);
    setTimeout(() => {
      const idx = activeNodes.indexOf(src);
      if (idx >= 0) activeNodes.splice(idx, 1);
    }, duration * 1000 + 100);
  }

  function step(surface: 'dirt' | 'stone' | 'wood', volume = 1) {
    unlock();
    const freq = surface === 'dirt' ? 150 : surface === 'stone' ? 300 : 200;
    playNoise(0.08, freq, 1, 0.15 * volume);
  }

  function pickaxeHit(ore: 'stone' | 'copper' | 'gold' | 'diamond', volume = 1) {
    unlock();
    const freqs = { stone: 800, copper: 1000, gold: 1400, diamond: 1800 };
    const freq = freqs[ore];
    playTone(freq, 0.06, 'triangle', 0.2 * volume);
  }

  function oreBreak(ore: 'stone' | 'copper' | 'gold' | 'diamond', volume = 1) {
    unlock();
    playNoise(0.15, 400, 0.5, 0.12 * volume);
    if (ore === 'gold') {
      setTimeout(() => playTone(1200, 0.1, 'sine', 0.15 * volume), 50);
    } else if (ore === 'diamond') {
      setTimeout(() => playTone(2000, 0.12, 'sine', 0.18 * volume), 50);
      setTimeout(() => playTone(2400, 0.1, 'sine', 0.15 * volume), 100);
    }
  }

  function coin(volume = 1) {
    unlock();
    playTone(1200, 0.08, 'sine', 0.2 * volume);
    setTimeout(() => playTone(1600, 0.08, 'sine', 0.15 * volume), 40);
  }

  function throwTreat(volume = 1) {
    unlock();
    const c = getCtx();
    limitVoices();
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.connect(gain);
    gain.connect(masterGain!);
    const now = c.currentTime;
    const dur = 0.15;
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + dur);
    gain.gain.setValueAtTime(0.15 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.start(now);
    osc.stop(now + dur);
    activeNodes.push(osc);
    setTimeout(() => {
      const idx = activeNodes.indexOf(osc);
      if (idx >= 0) activeNodes.splice(idx, 1);
    }, dur * 1000 + 100);
  }

  function catEat(volume = 1) {
    unlock();
    playTone(250, 0.08, 'sine', 0.2 * volume);
    setTimeout(() => playTone(230, 0.08, 'sine', 0.2 * volume), 120);
  }

  function purr(seconds: number, volume = 1): () => void {
    unlock();
    limitVoices();
    const c = getCtx();
    const bufferSize = c.sampleRate * seconds;
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 150;
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    lfo.frequency.value = 25;
    lfoGain.gain.value = 0.3;
    lfo.connect(lfoGain);
    const gain = c.createGain();
    lfoGain.connect(gain.gain);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain!);
    const now = c.currentTime;
    gain.gain.setValueAtTime(0.12 * volume, now);
    lfo.start(now);
    src.start(now);
    activeNodes.push(src);
    const tid = setTimeout(() => {
      const idx = activeNodes.indexOf(src);
      if (idx >= 0) activeNodes.splice(idx, 1);
    }, seconds * 1000 + 100);
    return () => {
      clearTimeout(tid);
      src.stop();
      lfo.stop();
      const idx = activeNodes.indexOf(src);
      if (idx >= 0) activeNodes.splice(idx, 1);
    };
  }

  function meow(volume = 1) {
    unlock();
    const c = getCtx();
    limitVoices();
    const osc = c.createOscillator();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    osc.type = 'sawtooth';
    filter.type = 'bandpass';
    filter.Q.value = 5;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain!);
    const now = c.currentTime;
    const dur = 0.25;
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(400, now + dur * 0.5);
    osc.frequency.exponentialRampToValueAtTime(500, now + dur);
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(900, now + dur);
    gain.gain.setValueAtTime(0.25 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.start(now);
    osc.stop(now + dur);
    activeNodes.push(osc);
    setTimeout(() => {
      const idx = activeNodes.indexOf(osc);
      if (idx >= 0) activeNodes.splice(idx, 1);
    }, dur * 1000 + 100);
  }

  function furPickup(volume = 1) {
    unlock();
    playTone(800, 0.05, 'sine', 0.18 * volume);
  }

  function upgrade(volume = 1) {
    unlock();
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
    notes.forEach((freq, i) => {
      setTimeout(() => {
        playTone(freq, 0.15, 'sine', 0.2 * volume);
      }, i * 80);
    });
    setTimeout(() => playTone(1046.5, 0.2, 'sine', 0.15 * volume), 240);
  }

  function growth(level: number, volume = 1) {
    unlock();
    // 독창적인 레벨업 선율 (유명 게임 모방 금지)
    const base = level > 5 ? 1.2 : 1.0;
    const notes = [
      { freq: 440 * base, dur: 0.12 },
      { freq: 554.37 * base, dur: 0.12 },
      { freq: 659.25 * base, dur: 0.15 },
      { freq: 880 * base, dur: 0.25 }
    ];
    let t = 0;
    notes.forEach((n) => {
      setTimeout(() => playTone(n.freq, n.dur, 'sine', 0.22 * volume), t);
      t += n.dur * 500;
    });
    // 반짝이는 끝맺음
    setTimeout(() => {
      playTone(1320 * base, 0.3, 'sine', 0.15 * volume);
    }, t);
  }

  function uiTap(volume = 1) {
    unlock();
    playTone(1000, 0.03, 'sine', 0.1 * volume);
  }

  return {
    unlock,
    setMasterVolume,
    getMasterVolume,
    toggleMute,
    isMuted,
    step,
    pickaxeHit,
    oreBreak,
    coin,
    throwTreat,
    catEat,
    purr,
    meow,
    furPickup,
    upgrade,
    growth,
    uiTap
  };
}

