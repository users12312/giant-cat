// 트레일러 대본용 입력(chain-test 의 PC 입력과 같음): 세상 방향(dx,dz)으로 걷기(WASD 조합 · Shift 뛰기) · 앞발(F) · 점프(스페이스)
import { wait } from './lib.mjs';
export function makeIO(page, who = '__house') {
  let held = [];
  return {
    async dir(dx, dz, run = false) {
      const yaw = await page.evaluate((w) => window[w].player.cam.heading(), who);
      const f = dx * Math.sin(yaw) + dz * Math.cos(yaw), rr = -dx * Math.cos(yaw) + dz * Math.sin(yaw), l = Math.hypot(f, rr);
      const want = l < 0.01 ? [] : [...(f / l > 0.38 ? ['KeyW'] : f / l < -0.38 ? ['KeyS'] : []), ...(rr / l > 0.38 ? ['KeyD'] : rr / l < -0.38 ? ['KeyA'] : []), ...(run ? ['ShiftLeft'] : [])];
      for (const k of held) if (!want.includes(k)) await page.keyboard.up(k);
      for (const k of want) if (!held.includes(k)) await page.keyboard.down(k);
      held = want;
    },
    async paw() { await page.keyboard.press('KeyF'); },
    async jump(hold = 380) { await page.keyboard.down('Space'); await wait(hold); await page.keyboard.up('Space'); },
    async stop() { for (const k of held) await page.keyboard.up(k); held = []; },
  };
}
