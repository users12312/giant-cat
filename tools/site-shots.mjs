// 글 사이트 그림 다시 찍기: 게임 화면을 찍어 public/site/img/<이름>.webp 로 저장한다(크롬 캔버스로 webp 변환, 외부 도구 없음).
// 사용: BASE=http://localhost:5180 node tools/site-shots.mjs [이름 ...]   (이름이 없으면 전부. 먼저 npm run build + vite preview)
//       node tools/site-shots.mjs --sheet   → 모든 그림을 한 장에 모은 확인용 shots/site-sheet.png
// 폰 그림 = 390×844 를 가로 600 으로, PC 그림 = 1600×900 을 가로 1200 으로 줄여 저장(예전 그림과 같은 크기).
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';

const base = process.env.BASE || 'http://localhost:5180';
const OUT = 'public/site/img/';
const PH = { w: 390, h: 844, dpr: 2, mobile: true, out: 600 }, PC = { w: 1600, h: 900, dpr: 1, mobile: false, out: 1200 };
const OG = { w: 1200, h: 630, dpr: 1, mobile: false, out: 1200 };
const D = '&guide=0&hour=13';
/** [이름, 화면 크기, 주소 또는 이미 찍어 둔 PNG 파일, 기다릴 ms] */
const SHOTS = [
  ['start', PH, '/game.html?hour=13', 7000],
  ['plaza', PH, '/game.html?at=0,19' + D, 6500],
  ['village-pc', PC, '/game.html?cam=top&all&zoom=135' + D, 7000],
  ['battle-phone', PH, '/game.html?at=-27,-7&yaw=1.57&zoom=9&size=6&rsize=4.5' + D, 7000],
  ['battle-pc', PC, '/game.html?at=-20,0&yaw=1.2&zoom=13&size=9&rsize=7' + D, 7000],
  ['battle-lobby', PH, '/game.html?round=lobby' + D, 6500],
  ['result', PH, '/game.html?round=result&size=12&rsize=8' + D, 6500],
  ['cat-front', PH, '/game.html?at=-33.5,-10&yaw=1.57&zoom=4.2&size=2.5&npc=0' + D, 7000],
  ['mine-gate', PH, '/game.html?at=0,-28' + D, 6500],
  ['mine-gold', PH, '/game.html?at=0,-101' + D, 6500],
  ['mine-diamond', PH, '/game.html?at=0,-127' + D, 6500],
  ['mine-rooms', PC, '/game.html?at=0,-82&zoom=9' + D, 6500],
  ['shop-snack', PH, '/game.html?at=0,2.2' + D, 6500],
  ['shop-pickaxe', PH, '/game.html?at=11.5,-25.6' + D, 6500],
  ['wardrobe', PH, '/game.html?at=-15,-2.6' + D, 6500],
  ['stage-1', PH, '/game.html?at=-29,-8&yaw=1.57&zoom=7&size=1&npc=0' + D, 7000],
  ['stage-1_5', PH, '/game.html?at=-29,-8&yaw=1.57&zoom=7&size=1.5&npc=0' + D, 7000],
  ['stage-4', PH, '/game.html?at=-27,-8&yaw=1.57&zoom=9&size=4&npc=0' + D, 7000],
  ['stage-12', PH, '/game.html?at=-22,-6&yaw=1.57&zoom=14&size=12&npc=0' + D, 7500],
  ['miners', PH, '/game.html?at=-22,-2&yaw=0.9&zoom=7' + D, 7000],
  ['pond', PH, '/game.html?at=0,30&yaw=3.14' + D, 6500],
  ['fishing', PH, 'shots/fish/f-bite.png', 0],
  ['fishing-pc', PC, 'shots/fish/pc-leap.png', 0],
  ['og', OG, '/game.html?at=-19,1&yaw=1.15&zoom=12&size=8&rsize=6&clean&hour=17', 7500],
];

const args = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const tool = await (await browser.newContext()).newPage(); // 변환용 빈 쪽
/** PNG(base64) → 가로 outW 로 줄인 webp/jpeg(base64) */
const convert = (b64, outW, type, q) => tool.evaluate(async ([b64, outW, type, q]) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const s = Math.min(1, outW / img.naturalWidth), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL(type, q).split(',')[1];
}, [b64, outW, type, q]);

if (args[0] === '--sheet') {
  const files = readdirSync(OUT).filter((f) => /\.(webp|jpg)$/.test(f)).sort();
  const html = `<body style="margin:0;background:#222;display:flex;flex-wrap:wrap;gap:6px;padding:6px;font:12px sans-serif;color:#fff">${files.map((f) =>
    `<figure style="margin:0"><img style="height:300px;display:block" src="data:image/${f.endsWith('jpg') ? 'jpeg' : 'webp'};base64,${readFileSync(OUT + f).toString('base64')}"><figcaption>${f}</figcaption></figure>`).join('')}</body>`;
  await tool.setViewportSize({ width: 1900, height: 1000 });
  await tool.setContent(html); await tool.waitForTimeout(800);
  mkdirSync('shots', { recursive: true });
  await tool.screenshot({ path: 'shots/site-sheet.png', fullPage: true });
  console.log('shots/site-sheet.png', files.length);
} else {
  for (const [name, vp, src, wait] of SHOTS) {
    if (args.length && !args.includes(name)) continue;
    let png;
    if (src.endsWith('.png')) png = readFileSync(src);
    else {
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.dpr, isMobile: vp.mobile, hasTouch: vp.mobile });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', (e) => errs.push(e.message));
      await page.goto(base + src, { waitUntil: 'load' });
      await page.waitForTimeout(wait);
      png = await page.screenshot();
      await ctx.close();
      if (errs.length) console.log('  ! ' + name + ': ' + errs[0]);
    }
    const jpg = name === 'og';
    const out = await convert(png.toString('base64'), vp.out, jpg ? 'image/jpeg' : 'image/webp', jpg ? 0.86 : 0.8);
    const file = OUT + name + (jpg ? '.jpg' : '.webp');
    writeFileSync(file, Buffer.from(out, 'base64'));
    console.log(file, Math.round(Buffer.from(out, 'base64').length / 1024) + 'KB');
  }
}
await browser.close();
