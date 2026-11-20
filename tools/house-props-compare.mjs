// 거실 물건 '우리 모델 | 실제 사진' 비교 한 장: 물건마다 놀이 화면에서 가까이 찍고 참고그림/물건/<id>.jpg 와 나란히.
// 사용: BASE=http://localhost:5182 node tools/house-props-compare.mjs → shots/houseplay/props-compare.png (참고 사진은 git 에 없음)
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const base = process.env.BASE || 'http://localhost:5182';
mkdirSync('shots/houseplay/props', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 520, height: 520 }, deviceScaleFactor: 1 });
await page.goto(`${base}/lab/house.html?play=1&ui=0`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__house, null, { timeout: 90000 });
await page.evaluate(() => { const h = window.__house; h.manual = true; h.player.reset(2.0, 0.9, 0, 0); document.querySelectorAll('.cp-btns,.cp-hint,.gc-joyhint,#info').forEach((e) => (e.style.display = 'none')); });
const items = await page.evaluate(() => window.__house.physics.items());
const ids = ['mug', 'mug2', 'remote', 'coaster', 'tissue', 'succulent', 'budvase', 'tangerine', 'apple', 'book', 'cushion', 'phone', 'yarn'];
for (const id of ids) {
  const it = items.find((i) => i.id === id);
  const d = { tissue: 0.42, cushion: 0.6, book: 0.42, budvase: 0.42, remote: 0.32 }[id] ?? 0.24;
  await page.evaluate(([x, y, z, d]) => { window.__house.peek = { x, y: y + 0.01, z, d, yaw: z < 0 ? Math.PI - 0.6 : 0.6, pitch: 0.45 }; }, [it.x, it.y, it.z, d]);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `shots/houseplay/props/${id}.png` });
}
await browser.close();
execFileSync('python', ['-c', `
from PIL import Image, ImageDraw
import os
ids=${JSON.stringify(ids)}
ref={'mug2':'mug'}
W=260
rows=[]
for i in ids:
  a=Image.open(f'shots/houseplay/props/{i}.png').convert('RGB').resize((W,W))
  rp=f'참고그림/물건/{ref.get(i,i)}.jpg'
  b=Image.new('RGB',(W,W),'white')
  if os.path.exists(rp):
    r=Image.open(rp).convert('RGB'); r.thumbnail((W,W)); b.paste(r,((W-r.width)//2,(W-r.height)//2))
  rows.append((i,a,b))
cols=2
sheet=Image.new('RGB',(cols*(2*W+30),((len(rows)+cols-1)//cols)*(W+24)),'white')
d=ImageDraw.Draw(sheet)
for k,(i,a,b) in enumerate(rows):
  x=(k%cols)*(2*W+30); y=(k//cols)*(W+24)
  sheet.paste(a,(x,y+20)); sheet.paste(b,(x+W+4,y+20)); d.text((x+4,y+4),i+'   model | photo',fill='black')
sheet.save('shots/houseplay/props-compare.png')
print('shots/houseplay/props-compare.png')
`], { stdio: 'inherit' });
