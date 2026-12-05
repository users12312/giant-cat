// 트레일러 장면 찍기(tools/trailer/README.md): node tools/trailer/shoot.mjs <wide|tall> <장면,장면…|all>
//  장면마다 trailer/work/<kind>-<장면>.mp4(30fps, 녹화 전체) + <kind>-<장면>.json(표시 시각 marks: 녹화 시작부터 초) → edit.mjs 가 잘라 붙임
import { writeFileSync } from 'node:fs';
import { launch, startRec, assemble, wait, BASE, OUT } from './lib.mjs';
import { BEATS } from './beats.mjs';

const kind = process.argv[2] || 'wide';
const names = (process.argv[3] || 'all') === 'all' ? Object.keys(BEATS) : process.argv[3].split(',');
for (const name of names) {
  const { browser, page, cdp, errs, K } = await launch(kind);
  const marks = {};
  let rec = null;
  const ctl = {
    page, kind, tall: kind === 'tall', base: BASE,
    /** 녹화 시작 */
    async rec() { rec = await startRec(cdp, K, `${kind}-${name}`); this.t0 = Date.now(); },
    /** 지금 시각에 표시(녹화 시작부터 초) */
    mark(k) { marks[k] = rec ? +((Date.now() - this.t0) / 1000).toFixed(2) : 0; console.log(`   ${k} @ ${marks[k]}`); },
    async line(re, timeout = 60000) { await page.waitForFunction((re) => window.__story?.info().on && new RegExp(re).test(window.__story.info().text), re, { timeout, polling: 30 }); this.mark('line:' + re); },
  };
  try {
    console.log(`[${kind} ${name}]`);
    await BEATS[name](ctl);
    const r = await rec.stop();
    const st = assemble(r, `${OUT}/${kind}-${name}.mp4`);
    writeFileSync(`${OUT}/${kind}-${name}.json`, JSON.stringify({ marks, st }, null, 1));
    console.log('  ', JSON.stringify(st));
  } catch (e) {
    console.log(`  실패: ${String(e).split('\n')[0]}`);
    await page.screenshot({ path: `${OUT}/${kind}-${name}-FAIL.png` }).catch(() => {});
    if (rec) await rec.stop().catch(() => {});
  }
  if (errs.length) console.log('   콘솔 오류:', errs.slice(0, 3).join(' | ').slice(0, 300));
  await browser.close();
}
