// 삼각형이 어디에 쓰이는지 나눠 보기(내 컴퓨터 개발 서버 필요). 사용: node tools/tris.mjs "<주소 뒤 값>" [phone|pc]
//   예) node tools/tris.mjs "" phone      node tools/tris.mjs "&size=40&at=0,10" pc
// 화면에 보이는(visible) 메시를 최상위 물체 이름별로 묶어 삼각형 수·메시 수를 센다. 그림자 판에 한 번 더 그려지는 것(castShadow)은 따로 표시.
import { chromium } from 'playwright-core';
const [qs = '', dev = 'phone'] = process.argv.slice(2);
const base = process.env.BASE || 'http://localhost:5180';
const d = dev === 'pc'
  ? { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, q: 'device=pc' }
  : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, q: 'device=touch' };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext(d)).newPage();
await page.goto(`${base}/game.html?stats=1&guide=0&${d.q}${qs}`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__dbg, null, { timeout: 30000 });
await page.waitForTimeout(4500);
const r = await page.evaluate(() => {
  const { scene, renderer, camera } = window.__dbg;
  const rows = new Map();
  const visibleUp = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  scene.traverse((o) => {
    if (!o.isMesh || !visibleUp(o)) return;
    const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const inst = o.isInstancedMesh ? o.count : 1;
    let top = o; while (top.parent && top.parent !== scene) top = top.parent;
    const key = (top.name || top.type) + (o.layers.mask === 1 ? '' : ` [레이어 ${o.layers.mask}]`);
    const row = rows.get(key) ?? { 삼각형: 0, 메시: 0, 그림자드리움: 0, 뼈: 0 };
    row.삼각형 += Math.round(n * inst); row.메시++; if (o.castShadow) row.그림자드리움 += Math.round(n * inst); if (o.isSkinnedMesh) row.뼈++;
    rows.set(key, row);
  });
  const list = [...rows.entries()].sort((a, b) => b[1].삼각형 - a[1].삼각형);
  return { list, info: { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, px: renderer.getPixelRatio(), far: camera.far } };
});
await browser.close();
console.table(Object.fromEntries(r.list.slice(0, 28)));
console.log('장면에 있는 삼각형 합(카메라 밖 포함):', r.list.reduce((s, x) => s + x[1].삼각형, 0), '· 지난 프레임에 실제로 그린 값:', r.info);
