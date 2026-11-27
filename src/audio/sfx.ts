/**
 * 웹 오디오 API 효과음. 대부분 오실레이터·노이즈·필터로 실시간 합성하고,
 * 냥님 목소리(야옹·그르릉·골골)만 녹음 파일(public/sounds/*.mp3)을 쓴다.
 */
import { createSamples } from './samples';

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
  oreBreak(ore: 'stone' | 'copper' | 'gold' | 'diamond', volume?: number, pitch?: number): void; // pitch = 음 높이 배(연속 채굴일수록 조금씩 높게)
  oreCrack(stage: number, volume?: number): void;
  footstep(ground: 'grass' | 'road' | 'mine', volume?: number, pitch?: number): void;
  gulp(volume?: number, pitch?: number): void;
  tick(pitch?: number, volume?: number): void;
  coin(volume?: number): void;
  throwTreat(volume?: number): void;
  catEat(volume?: number): void;
  purr(seconds: number, volume?: number): () => void;
  meow(volume?: number): void;
  /** 냥님 목소리 녹음(게임용). 녹음이 아직 안 받아졌거나 소리가 잠겨 있으면 false */
  catVoice(kind: 'meow' | 'trill' | 'purr', volume: number, rate?: number, seconds?: number): boolean;
  furPickup(volume?: number): void;
  upgrade(volume?: number): void;
  growth(level: number, volume?: number): void;
  uiTap(volume?: number): void;
  /** 옷 갈아입기 '뿅'(바람 소리 + 위로 올라가는 짧은 음) */
  poof(volume?: number): void;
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

  const sx = createSamples(() => ctx, () => masterGain);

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
    loadSamples();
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

  // ── 실제 녹음 소리(public/sounds/*.mp3, CC0 — 출처 docs/출처.md). 첫 소리 때 받는다(약 90KB).
  // meow·purr 는 녹음이 아직 없으면 코드 합성 소리로 대신하고(시험장용), catVoice 는 녹음만 쓴다(게임용).
  const SAMPLE_NAMES: string[] = ['meow1', 'meow2', 'meow3', 'meow4', 'trill1', 'purr'];
  const samples = new Map<string, AudioBuffer | null>();
  function loadSamples() {
    for (const n of SAMPLE_NAMES) {
      if (samples.has(n)) continue;
      samples.set(n, null);
      fetch(`/sounds/${n}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((b) => (b ? getCtx().decodeAudioData(b) : null))
        .then((buf) => { if (buf) samples.set(n, buf); })
        .catch(() => {});
    }
  }
  /** prefix 로 시작하는 녹음 중 하나를 재생. 없으면 null */
  function playSample(prefix: string, volume: number, loop = false, rate = 1, gainOut?: { g: GainNode | null }): AudioBufferSourceNode | null {
    const list = SAMPLE_NAMES.filter((n) => n.startsWith(prefix)).map((n) => samples.get(n)).filter((b): b is AudioBuffer => !!b);
    if (!list.length) return null;
    const c = getCtx();
    limitVoices();
    const src = c.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.loop = loop;
    if (loop) { src.loopStart = 0.03; src.loopEnd = src.buffer.duration - 0.03; } // mp3 앞뒤 빈칸을 건너뛰어 이음매 '딸깍' 없애기
    src.playbackRate.value = rate * rnd(0.94, 1.06);
    const g = c.createGain(); g.gain.value = volume;
    if (gainOut) gainOut.g = g;
    src.connect(g); g.connect(masterGain!);
    src.start();
    activeNodes.push(src);
    src.onended = () => { const i = activeNodes.indexOf(src); if (i >= 0) activeNodes.splice(i, 1); };
    return src;
  }

  /** 냥님 목소리(녹음만). rate < 1 이면 낮고 느리게(큰 냥님). purr 는 seconds 동안 울리고 부드럽게 줄어듦. 녹음이 아직 없으면 false */
  function catVoice(kind: 'meow' | 'trill' | 'purr', volume: number, rate = 1, seconds = 3): boolean {
    if (!ctx || ctx.state !== 'running') return false; // 사용자가 아직 아무것도 안 눌렀으면 조용히(자동 재생 막힘)
    const out = { g: null as GainNode | null };
    const src = playSample(kind, volume, kind === 'purr', rate, out);
    if (!src) return false;
    if (kind === 'purr' && out.g) {
      const t = ctx.currentTime, end = t + Math.max(0.5, seconds);
      out.g.gain.setValueAtTime(0, t); out.g.gain.linearRampToValueAtTime(volume, t + 0.4); // 서서히 시작
      out.g.gain.setValueAtTime(volume, end - 0.6); out.g.gain.linearRampToValueAtTime(0, end); // 서서히 끝
      src.stop(end + 0.05);
    }
    return true;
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

  const HIT_FREQ = { stone: 800, copper: 1000, gold: 1400, diamond: 1800 };
  function pickaxeHit(ore: 'stone' | 'copper' | 'gold' | 'diamond', volume = 1) {
    unlock();
    playTone(HIT_FREQ[ore], 0.06, 'triangle', 0.2 * volume);
    playNoise(0.03, 3200, 1.1, 0.1 * volume); // 딱: 부딪히는 첫 소리
    playTone(150, 0.06, 'sine', 0.16 * volume); // 툭: 무게
  }

  /** 금이 한 단계 더 감: 짧은 바스락 세 번(2단계는 낮은 삐걱 하나 더) */
  function oreCrack(stage: number, volume = 1) {
    unlock();
    for (let k = 0; k < 3; k++) setTimeout(() => playNoise(0.025, rnd(2800, 4400), 2, 0.08 * volume), k * 18 + rnd(0, 6));
    if (stage >= 2) playTone(190, 0.08, 'triangle', 0.1 * volume);
  }

  function oreBreak(ore: 'stone' | 'copper' | 'gold' | 'diamond', volume = 1, pitch = 1) {
    unlock();
    playNoise(0.15, 400 * pitch, 0.5, 0.12 * volume);
    playNoise(0.22, 240 * pitch, 0.7, 0.14 * volume); // 와르르: 낮게 무너지는 소리
    playTone(HIT_FREQ[ore] * 1.5 * pitch, 0.12, 'triangle', 0.16 * volume); // 맞을 때보다 한 단 높게
    playTone(90 * pitch, 0.12, 'sine', 0.2 * volume);
    if (ore === 'gold') {
      setTimeout(() => playTone(1200 * pitch, 0.1, 'sine', 0.15 * volume), 50);
    } else if (ore === 'diamond') {
      setTimeout(() => playTone(2000 * pitch, 0.12, 'sine', 0.18 * volume), 50);
      setTimeout(() => playTone(2400 * pitch, 0.1, 'sine', 0.15 * volume), 100);
    }
  }

  function coin(volume = 1) {
    unlock();
    if (sx.play('coin', 0.6 * volume, 1.2)) return;
    playTone(1200, 0.08, 'sine', 0.2 * volume);
    setTimeout(() => playTone(1600, 0.08, 'sine', 0.15 * volume), 40);
  }

  /** 던지기 소리는 뺐다(사용자 결정). 부르는 쪽 코드를 위해 함수만 남겨 둔다 */
  function throwTreat(_volume = 1) {}

  function catEat(volume = 1) {
    unlock();
    if (playSample('eat', 0.6 * volume)) return;
    // 녹음이 없을 때: 바삭바삭 씹는 소리(짧은 잡음 세 번)
    for (let k = 0; k < 3; k++) setTimeout(() => playNoise(0.05, 1800 + rnd(-300, 300), 1.5, 0.35 * volume), k * 110 + rnd(0, 30));
  }

  function purr(seconds: number, volume = 1): () => void {
    unlock();
    const rec = playSample('purr', 0.7 * volume, true);
    if (rec) { const t = setTimeout(() => { try { rec.stop(); } catch { /* 이미 멈춤 */ } }, seconds * 1000); return () => { clearTimeout(t); try { rec.stop(); } catch { /* 이미 멈춤 */ } }; }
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
    if (playSample('meow', 0.8 * volume)) return;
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

  /** 발소리: 풀(사각) · 길(톡 + 낮은 쿵) · 광산(자갈 두 번). pitch 로 걸음마다 조금씩 다르게 */
  function footstep(ground: 'grass' | 'road' | 'mine', volume = 1, pitch = 1) {
    unlock();
    if (ground === 'grass') playNoise(0.06, 650 * pitch, 0.6, 0.07 * volume);
    else if (ground === 'road') { playNoise(0.035, 1500 * pitch, 1.2, 0.07 * volume); playTone(110 * pitch, 0.04, 'sine', 0.07 * volume); }
    else { playNoise(0.03, 2200 * pitch, 0.8, 0.055 * volume); setTimeout(() => playNoise(0.03, 3100 * pitch, 0.8, 0.04 * volume), 22); }
  }

  /** 아래로 미끄러지는 음 하나(꿀꺽·톡) */
  function sweep(f0: number, f1: number, dur: number, volume: number) {
    limitVoices();
    const c = getCtx();
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = 'sine';
    osc.connect(gain); gain.connect(masterGain!);
    const now = c.currentTime;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.start(now); osc.stop(now + dur);
    activeNodes.push(osc);
    setTimeout(() => { const i = activeNodes.indexOf(osc); if (i >= 0) activeNodes.splice(i, 1); }, dur * 1000 + 100);
  }

  /** 냥님이 츄르를 꿀꺽 삼킴(pitch 가 높을수록 작고 귀엽게) */
  function gulp(volume = 1, pitch = 1) {
    unlock();
    sweep(300 * pitch, 120 * pitch, 0.12, 0.26 * volume);
    setTimeout(() => sweep(900 * pitch, 1300 * pitch, 0.05, 0.08 * volume), 90); // 끝에 작은 '뽁'
  }

  /** 지갑 칸에 조각이 닿음: 짧은 톡 */
  function tick(pitch = 1, volume = 1) {
    unlock();
    sweep(1700 * pitch, 2300 * pitch, 0.045, 0.07 * volume);
  }

  function uiTap(volume = 1) {
    unlock();
    if (sx.play('ui', 0.5 * volume)) return;
    playTone(1000, 0.03, 'sine', 0.1 * volume);
  }

  function poof(volume = 1) {
    unlock();
    playNoise(0.22, 900, 0.8, 0.18 * volume);
    limitVoices();
    const c = getCtx();
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = 'sine';
    osc.connect(gain); gain.connect(masterGain!);
    const now = c.currentTime;
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.12);
    gain.gain.setValueAtTime(0.2 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.start(now); osc.stop(now + 0.18);
    activeNodes.push(osc);
    setTimeout(() => { const i = activeNodes.indexOf(osc); if (i >= 0) activeNodes.splice(i, 1); }, 300);
  }

  return {
    unlock,
    setMasterVolume,
    getMasterVolume,
    toggleMute,
    isMuted,
    step,
    pickaxeHit,
    oreCrack,
    oreBreak,
    footstep,
    gulp,
    tick,
    coin,
    throwTreat,
    catEat,
    purr,
    meow,
    catVoice,
    furPickup,
    upgrade,
    growth,
    uiTap,
    poof
  };
}

