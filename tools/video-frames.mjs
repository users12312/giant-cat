// 참고 영상에서 장면을 뽑아 한 장짜리 모음 그림으로 저장. 사용: node tools/video-frames.mjs <영상> <출력png> [장수=12]
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
const [src, out, nStr = '12'] = process.argv.slice(2);
const n = Number(nStr);
const b64 = readFileSync(src).toString('base64');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent('<body style="margin:0"></body>');
const dataUrl = await page.evaluate(async ({ b64, n }) => {
  const bin = atob(b64); const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const v = document.createElement('video');
  v.muted = true; v.src = URL.createObjectURL(new Blob([u8], { type: 'video/mp4' }));
  await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error('video load fail')); });
  const cols = 4, rows = Math.ceil(n / cols), w = 360, h = Math.round(w * v.videoHeight / v.videoWidth);
  const c = document.createElement('canvas'); c.width = w * cols; c.height = h * rows;
  const g = c.getContext('2d'); g.font = '20px sans-serif'; g.fillStyle = '#ff0';
  for (let i = 0; i < n; i++) {
    const t = (v.duration * (i + 0.5)) / n;
    v.currentTime = t; await new Promise((r) => (v.onseeked = r));
    const x = (i % cols) * w, y = Math.floor(i / cols) * h;
    g.drawImage(v, x, y, w, h); g.fillText(t.toFixed(1) + 's', x + 8, y + 26);
  }
  return JSON.stringify({ url: c.toDataURL('image/jpeg', 0.85), dur: v.duration, vw: v.videoWidth, vh: v.videoHeight });
}, { b64, n });
const r = JSON.parse(dataUrl);
writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64'));
console.log(out, 'duration', r.dur, r.vw + 'x' + r.vh);
await browser.close();
