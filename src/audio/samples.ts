// 녹음 효과음(CC0, public/sounds/sx/<이름><번호>.mp3). 이름마다 변형 몇 개 중 하나를 랜덤으로 + 음높이·크기 살짝 흔들기.
// 파일이 없거나 못 읽으면 조용히 건너뜀(play 가 false → 부르는 쪽이 합성 소리로 대신). 출처: docs/출처.md
export const SX_COUNT: Record<string, number> = {
  wood: 3, plastic: 3, ceramic: 3, shatter: 3, metal: 3, thud: 4, ui: 3, ok: 2, coin: 1,
};
export function createSamples(getCtx: () => AudioContext | null, dest: () => AudioNode | null) {
  const bufs = new Map<string, AudioBuffer>();
  let started: AudioContext | null = null;
  /** 소리를 처음 켠 뒤 한 번만 뒤에서 받아 둠(가볍게: 전체 약 320KB) */
  function load() {
    const ctx = getCtx();
    if (!ctx || started === ctx) return;
    started = ctx;
    for (const [k, n] of Object.entries(SX_COUNT)) {
      for (let i = 1; i <= n; i++) {
        const key = k + i;
        fetch(`/sounds/sx/${key}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((b) => (b ? ctx.decodeAudioData(b) : null))
          .then((a) => { if (a) bufs.set(key, a); }).catch(() => {});
      }
    }
  }
  /** name 의 변형 하나를 재생. 못 틀면 false. vol 0~1, rate = 기본 음높이 배율(±spread 로 흔듦) */
  function play(name: string, vol = 1, rate = 1, spread = 0.06): boolean {
    const ctx = getCtx(), out = dest();
    if (!ctx || !out) return false;
    load();
    const n = SX_COUNT[name] ?? 1;
    const b = bufs.get(name + (1 + Math.floor(Math.random() * n))) ?? bufs.get(name + 1);
    if (!b) return false;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * spread);
    g.gain.value = vol * (0.9 + Math.random() * 0.2);
    s.connect(g).connect(out); s.start();
    return true;
  }
  return { load, play };
}
