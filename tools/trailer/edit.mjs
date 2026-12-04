// 트레일러 편집(tools/trailer/README.md): shoot.mjs 가 찍은 장면 영상을 표시 시각(marks)에 맞춰 잘라 이어 붙이고(짧은 겹침),
//  끝 카드(흐린 꿈 장면 + endcard.mjs 글자판) · 게임 효과음(public/sounds/sx, CC0)으로 만든 소리를 얹어 H.264 mp4 로 냄.
// 사용: node tools/trailer/edit.mjs <wide|tall>  → trailer/narang-nolla-30s-1080p.mp4 | trailer/narang-nolla-30s-vertical.mp4
import { readFileSync, mkdirSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { FF, OUT, KINDS } from './lib.mjs';

const kind = process.argv[2] || 'wide';
const K = KINDS[kind], W = Math.round(K.w * K.dpr), Hh = Math.round(K.h * K.dpr);
const FINAL = kind === 'wide' ? 'trailer/narang-nolla-30s-1080p.mp4' : 'trailer/narang-nolla-30s-vertical.mp4';
const SX = 'public/sounds/sx/';
const FADE = 0.2, CUT = 1 / 30 + 0.001;
const marks = (c) => JSON.parse(readFileSync(`${OUT}/${kind}-${c}.json`, 'utf8')).marks;

// 장면: 영상 · 기준 표시 · 기준에서 + 초 · 길이 · 앞 장면과 이음(fade = 겹쳐 흐림, cut = 바로) · 효과음 [파일, 장면 안 초, 크기 dB, 음높이 배]
const SEG = [
  { c: 'intro', at: 'line:노트북만', off: 0.05, dur: 2.3 },
  { c: 'intro', at: 'line:좋아', off: 0.1, dur: 2.6, join: 'fade' },
  { c: 'dishes', at: 'trig', off: -0.7, dur: 3.2, join: 'fade', sfx: [['ceramic1', 1.05, -2], ['shatter1', 1.3, 0], ['ceramic3', 1.55, -4], ['plastic2', 1.8, -6], ['shatter3', 2.1, -5]] },
  { c: 'books', at: 'trig', off: 0.1, dur: 2.6, join: 'cut', sfx: [['wood1', 0.25, -2], ['wood2', 0.5, -3], ['thud1', 0.8, -2], ['wood3', 1.05, -3], ['thud2', 1.4, -4], ['wood1', 1.75, -6]] },
  { c: 'dishes', at: 'trig', off: 3.4, dur: 2.1, join: 'cut', tall: { off: 5.5, crop: 0.8 } }, // 세로: 아빠가 늦게 들어옴 · 앞 아래 생선 접시를 잘라 냄(위쪽 80%를 키움)
  { c: 'escape', at: 'line:바깥', off: 0.05, dur: 2.1, join: 'fade' },
  { c: 'market', at: 'line:너무 넓고', off: 0.05, dur: 2.1, join: 'cut' },
  { c: 'bigcat', at: 'line:크면', off: 0.05, dur: 1.8, join: 'fade' },
  { c: 'bigcat', at: 'grow', off: 0.1, dur: 4.3, join: 'cut', sfx: [['thud3', 0.35, 2, 0.55], ['thud4', 1.5, -1, 0.7], ['wood2', 1.7, -3], ['metal1', 2.2, -5], ['thud1', 2.7, -1, 0.65], ['wood3', 3.0, -4], ['metal2', 3.5, -6], ['thud2', 3.8, -2, 0.7]] },
  { c: 'ending', at: 'line:모두가', off: 0.1, dur: 1.7, join: 'fade' },
  { c: 'ending', at: 'line:괜찮아', off: 0.05, dur: 3.3, join: 'fade', sfx: [['ok1', 0.05, -12, 0.8]] },
  { c: 'endcard', bg: ['ending', 'line:모두가', -1.6], dur: 2.9, join: 'fade', sfx: [['ui2', 0.2, -8]] },
];

mkdirSync(`${OUT}/seg`, { recursive: true });
const ff = (args) => execFileSync(FF, ['-y', '-loglevel', 'error', ...args]);
const enc = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', '30'];
const files = [];
SEG.forEach((s, i) => {
  const f = `${OUT}/seg/${kind}-${String(i).padStart(2, '0')}.mp4`;
  if (s.c === 'endcard') { // 끝 카드: 거실 장면(bg)을 흐리게 + 크림빛 + 글자판
    const [bc, ba, bo] = s.bg, t = marks(bc)[ba] + bo;
    ff(['-ss', String(t), '-i', `${OUT}/${kind}-${bc}.mp4`, '-loop', '1', '-i', `${OUT}/endcard-${kind}.png`, '-filter_complex',
      `[0:v]trim=end_frame=1,loop=loop=-1:size=1,setpts=N/30/TB,scale=${W}:${Hh},gblur=sigma=28,eq=brightness=0.05:saturation=1.05,` +
      `drawbox=c=0xfff4de@0.35:t=fill,zoompan=z='1+0.0006*on':d=1:s=${W}x${Hh}:fps=30[bg];[bg][1:v]overlay=0:0:shortest=1[v]`,
      '-map', '[v]', '-t', String(s.dur), ...enc, f]);
  } else {
    const o = kind === 'tall' && s.tall ? { ...s, ...s.tall } : s, t = marks(s.c)[s.at] + o.off;
    const crop = o.crop ? `crop=iw*${o.crop}:ih*${o.crop}:(iw-ow)/2:0,` : '';
    ff(['-ss', t.toFixed(3), '-i', `${OUT}/${kind}-${s.c}.mp4`, '-t', String(s.dur), '-vf', `${crop}scale=${W}:${Hh}:flags=lanczos,fps=30`, '-an', ...enc, f]);
  }
  files.push(f);
  // 실제 길이(프레임 맞춤으로 한 프레임 짧을 수 있음 — xfade offset 이 영상 끝을 넘으면 뒤가 끊김)
  s.len = +execFileSync(FF.replace(/ffmpeg(\.exe)?$/, 'ffprobe$1'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim();
});

// 영상 잇기: 장면마다 xfade(겹침 FADE 초, 바로 이음은 한 프레임)
let fc = '', last = '[0:v]', acc = SEG[0].len;
const starts = [0];
for (let i = 1; i < SEG.length; i++) {
  const d = SEG[i].join === 'cut' ? CUT : FADE, off = acc - d;
  starts.push(off);
  fc += `${last}[${i}:v]xfade=transition=fade:duration=${d.toFixed(3)}:offset=${off.toFixed(3)}[v${i}];`;
  last = `[v${i}]`; acc = off + SEG[i].len;
}
// 소리: 효과음을 제때(adelay) · 크기 · 음높이 → 섞음 → 두 번에 걸쳐 크기 맞춤(재어서 -16 LUFS 로 올리고 봉우리는 -1.5 dB 아래로 누름)
const cues = [];
SEG.forEach((s, i) => (s.sfx ?? []).forEach(([n, at, db, pitch]) => cues.push({ n, t: starts[i] + at, db, pitch })));
let af = '';
cues.forEach((q, j) => {
  const p = q.pitch ?? 1;
  af += `[${j}:a]aresample=48000,${p !== 1 ? `asetrate=${Math.round(48000 * p)},aresample=48000,` : ''}volume=${q.db}dB,adelay=${Math.round(q.t * 1000)}:all=1[a${j}];`;
});
af += `${cues.map((_, j) => `[a${j}]`).join('')}amix=inputs=${cues.length}:normalize=0,apad,atrim=0:${acc.toFixed(3)}[aout]`;
const mix = `${OUT}/seg/${kind}-mix.wav`, mix2 = `${OUT}/seg/${kind}-mix2.wav`;
ff([...cues.flatMap((q) => ['-i', `${SX}${q.n}.mp3`]), '-filter_complex', af, '-map', '[aout]', '-ac', '2', mix]);
function require_spawn(f) { const r = spawnSync(FF, ['-hide_banner', '-i', f, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }); const t = r.stderr.slice(r.stderr.lastIndexOf('Summary')); return { I: +/I:\s+(-?[\d.]+) LUFS/.exec(t)[1], P: +/Peak:\s+(-?[\d.]+) dBFS/.exec(t)[1] }; }
const m0 = require_spawn(mix);
ff(['-i', mix, '-af', `volume=${(-16 - m0.I + 1.3).toFixed(2)}dB,alimiter=limit=${Math.pow(10, -3.2 / 20).toFixed(4)}:attack=2:release=60:level=disabled,aresample=48000`, mix2]);
const m1 = require_spawn(mix2);
ff([...files.flatMap((f) => ['-i', f]), '-i', mix2, '-filter_complex', fc.replace(/;$/, ''), '-map', last, '-map', `${SEG.length}:a`, '-t', acc.toFixed(3),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', FINAL]);
console.log('소리 크기', JSON.stringify({ 처음: m0, 맞춘뒤: m1 }));
console.log(FINAL, '길이', acc.toFixed(2), '초 · 장면 시작', starts.map((x) => x.toFixed(2)).join(' '));
