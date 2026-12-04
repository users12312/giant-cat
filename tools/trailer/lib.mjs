// 트레일러 찍기 공통(tools/trailer/README.md): 진짜 GPU 를 쓰는 창 띄운 크롬(Playwright headed) + CDP 화면 녹화(Page.startScreencast)
//  → 프레임마다 시각을 적어 두고 ffmpeg 로 일정한 30fps 영상(clip)으로 묶음. 게임 화면 밖 글자(성능 줄·건너뛰기 등)는 CSS 로 숨김.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export const FF = process.env.FFMPEG || 'C:/Users/lyc06/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.1-full_build/bin/ffmpeg.exe';
export const BASE = process.env.BASE || 'http://localhost:5294';
export const OUT = process.env.TR_OUT || 'trailer/work';
/** 가로 = 1280×720 화면을 1.5배(→ 1920×1080) · 세로 = 540×960 을 2배(→ 1080×1920) */
export const KINDS = {
  wide: { w: 1280, h: 720, dpr: 1.5 },
  tall: { w: 540, h: 960, dpr: 2 },
};
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 트레일러에 안 보일 것: 아래 성능 줄 · 이야기 [건너뛰기] · 도장 알림 · 조작 안내 줄 · 터치 조이스틱·단추
export const HIDE_CSS = `#info,.st-skip,.gs-toast,.cp-hint,.hm-list,.ht-tip,.qt-chips{display:none!important}`;

export async function launch(kind) {
  const K = KINDS[kind];
  const browser = await chromium.launch({
    channel: 'chrome', headless: false,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${K.w + 40},${K.h + 160}`, '--window-position=0,0',
      '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'],
  });
  const ctx = await browser.newContext({ viewport: { width: K.w, height: K.h }, deviceScaleFactor: K.dpr });
  await ctx.addInitScript((css) => {
    try { localStorage.removeItem('bigcat-story-v1'); } catch {}
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); });
  }, HIDE_CSS);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const cdp = await ctx.newCDPSession(page);
  return { browser, ctx, page, cdp, errs, K };
}

/** 녹화 시작: 끝낼 때 stop() → { dir, frames } */
export async function startRec(cdp, K, name) {
  const dir = join(OUT, 'raw', name);
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const frames = [];
  let n = 0;
  const on = async (f) => {
    const file = `f${String(n++).padStart(5, '0')}.jpg`;
    writeFileSync(join(dir, file), Buffer.from(f.data, 'base64'));
    frames.push({ file, t: f.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  };
  cdp.on('Page.screencastFrame', on);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: Math.round(K.w * K.dpr), maxHeight: Math.round(K.h * K.dpr), everyNthFrame: 1 });
  const t0 = Date.now();
  return {
    t0,
    async stop() {
      await cdp.send('Page.stopScreencast');
      cdp.off('Page.screencastFrame', on);
      writeFileSync(join(dir, 'frames.json'), JSON.stringify(frames));
      return { dir, frames };
    },
  };
}

/** 시각 붙은 프레임 → 일정한 30fps 영상(가장 가까운 앞 프레임을 이어 씀). from·to = 녹화 시작부터 초(자르기) */
export function assemble(rec, outFile, { fps = 30, from = 0, to = Infinity, w, h } = {}) {
  const { dir, frames } = rec;
  if (!frames.length) throw new Error('프레임 없음 ' + dir);
  const T0 = frames[0].t;
  const end = Math.min(to, frames[frames.length - 1].t - T0);
  const lines = [];
  let k = 0;
  const n = Math.max(1, Math.round((end - from) * fps));
  for (let i = 0; i < n; i++) {
    const t = from + i / fps;
    while (k + 1 < frames.length && frames[k + 1].t - T0 <= t) k++;
    lines.push(`file '${frames[k].file}'`, `duration ${1 / fps}`);
  }
  lines.push(`file '${frames[k].file}'`);
  writeFileSync(join(dir, 'list.txt'), lines.join('\n'));
  const vf = [`fps=${fps}`, w ? `scale=${w}:${h}:flags=lanczos` : null, 'format=yuv420p'].filter(Boolean).join(',');
  execFileSync(FF, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list.txt'), '-vf', vf, '-r', String(fps), '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', outFile]);
  const gaps = frames.slice(1).map((f, i) => f.t - frames[i].t);
  const big = gaps.filter((g) => g > 0.06).length;
  return { n, sec: +(end - from).toFixed(2), srcFps: +(frames.length / (frames[frames.length - 1].t - T0)).toFixed(1), gapsOver60ms: big, maxGap: +Math.max(...gaps).toFixed(3) };
}
