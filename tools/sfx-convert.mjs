// 효과음 변환(임시): 받은 CC0 .ogg → 짧게 자른 mono 22.05kHz 16bit .wav (public/sounds/sx/).
// ffmpeg 이 없던 때 만든 임시 변환기: Chrome 이 ogg 를 풀고 mono 22.05kHz .wav 로 씀. 그 뒤 ffmpeg 으로 바꿈:
//   for f in public/sounds/sx/*.wav; do ffmpeg -i $f -ac 1 -ar 32000 -c:a libmp3lame -b:a 80k ${f%.wav}.mp3; done; rm public/sounds/sx/*.wav
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const root = process.argv[2], listOnly = process.argv[3] === 'list';
// [출력이름, 원본(기준폴더 기준), 최대초, 피크]
const JOBS = JSON.parse(readFileSync(new URL('./sfx-jobs.json', import.meta.url), 'utf8'));
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.goto('about:blank');
const fn = async ([b64, maxSec, peak]) => {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const ac = new AudioContext();
  const src = await ac.decodeAudioData(bin.buffer);
  const rate = 22050, n = Math.ceil(src.duration * rate);
  const oc = new OfflineAudioContext(1, n, rate), s = oc.createBufferSource();
  s.buffer = src; s.connect(oc.destination); s.start();
  const d = (await oc.startRendering()).getChannelData(0);
  let a = 0; while (a < d.length && Math.abs(d[a]) < 0.01) a++;
  a = Math.max(0, a - 100);
  const len = Math.min(d.length - a, Math.floor(maxSec * rate));
  let m = 0; for (let i = 0; i < len; i++) m = Math.max(m, Math.abs(d[a + i]));
  const g = m > 0 ? peak / m : 1, out = new Int16Array(len), fade = Math.min(len, 800);
  for (let i = 0; i < len; i++) { const f = i > len - fade ? (len - i) / fade : 1; out[i] = Math.max(-1, Math.min(1, d[a + i] * g * f)) * 32767; }
  let bs = ''; const u8 = new Uint8Array(out.buffer); for (let i = 0; i < u8.length; i += 8192) bs += String.fromCharCode(...u8.subarray(i, i + 8192));
  return { dur: src.duration, len: len / rate, rawPeak: m, b64: btoa(bs) };
};
mkdirSync('public/sounds/sx', { recursive: true });
let total = 0;
for (const [name, file, maxSec, peak] of JOBS) {
  const r = await page.evaluate(`(${fn.toString()})(${JSON.stringify([readFileSync(join(root, file)).toString('base64'), listOnly ? 99 : maxSec, peak])})`);
  if (listOnly) { console.log(name, file, r.dur.toFixed(2) + 's'); continue; }
  const pcm = Buffer.from(r.b64, 'base64'), h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(22050, 24); h.writeUInt32LE(44100, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  writeFileSync(`public/sounds/sx/${name}.wav`, Buffer.concat([h, pcm])); total += 44 + pcm.length;
  console.log(name, r.len.toFixed(2) + 's', Math.round((44 + pcm.length) / 1024) + 'KB');
}
if (!listOnly) console.log('total', Math.round(total / 1024) + 'KB');
await browser.close();
