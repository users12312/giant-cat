// 트레일러 장면 대본(shoot.mjs 가 부름). 게임 시험 손잡이(window.__house·__chain·__market·__bigcat·__dream)로 자리를 잡고, 움직임은 진짜 키 입력.
import { wait } from './lib.mjs';
import { makeIO } from './io.mjs';

const H = (page, code, ...a) => page.evaluate(([c, a]) => new Function('h', 'u', 'a', c)(window.__house, window.__human, a), [code, a]);
const chainState = (page, part) => page.evaluate((p) => window.__chain.info().parts.find((q) => q.name === p)?.state, part);

export const BEATS = {
  /** 0~5초: 시작 장면(노트북 앞 아빠 · 올려다보는 아기 고양이) */
  async intro(c) {
    const { page } = c;
    await page.goto(`${c.base}/lab/house.html?play=1&intro=1&fs=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__intro, null, { timeout: 120000 });
    await c.rec();
    await c.line('노트북만'); await c.line('소파 밑'); await c.line('좋아');
    await page.waitForFunction(() => window.__intro.info().done, null, { timeout: 30000 });
    c.mark('done');
    await wait(1500);
  },
  /** 식탁 위 아침 그릇을 앞발로 쓸기(아빠 노트북 옆) → 아빠가 봄 */
  async dishes(c) {
    const { page } = c;
    await page.goto(`${c.base}/lab/house.html?play=1&fs=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__house && window.__human && window.__chain, null, { timeout: 120000 });
    await page.waitForFunction(() => window.__house?.rooms?.loaded, null, { timeout: 60000 }).catch(() => {});
    await wait(2500);
    const io = makeIO(page);
    // 카메라: 고양이 뒤(기본) — DISHCAM='끌기x,끌기y,줌'(세로 화면은 아빠가 들어오게 조금 돌리고 멀리)
    const [dx, dy, zk] = (process.env.DISHCAM || (c.tall ? '0,0,1.4' : '0,0,1')).split(',').map(Number);
    await H(page, 'const P = h.player; P.reset(4.5, -0.95, -13, 0.72); P.cam.reset(4.5, 0.72, -0.95, -13 * Math.PI / 180); if (a[0] || a[1]) P.cam.rotate(a[0], a[1]); if (a[2] !== 1) P.cam.zoom(a[2]);', dx, dy, zk);
    await wait(1200);
    await c.rec();
    await wait(600);
    c.mark('go');
    const t0 = Date.now();
    while (Date.now() - t0 < 6000) {
      const s = await page.evaluate(() => { const q = window.__chain.info().parts.find((p) => p.name === 'dishes'); return { st: q.state, at: q.at, p: window.__house.player.state }; });
      if (s.st !== 'armed' && !c.trig) { c.trig = 1; c.mark('trig'); }
      const yr = -13 * Math.PI / 180;
      await io.dir(Math.sin(yr), Math.cos(yr));
      if (Math.hypot(s.at[0] - s.p.x, s.at[2] - s.p.z) < 0.6) await io.paw();
      await wait(180);
    }
    await io.stop();
    await wait(5000);
    c.mark('end');
  },
  /** 서재 책장 위 앞발 → 5칸 와르르(×N 와르르! 글씨 · 흔들림) — 카메라는 방 안쪽에서 책장 앞면을 봄 */
  async books(c) {
    const { page } = c;
    await page.goto(`${c.base}/lab/house.html?play=1&fs=0&butler=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__house && window.__chain, null, { timeout: 120000 });
    await page.waitForFunction(() => window.__house?.rooms?.loaded && window.__house.rooms.open, null, { timeout: 60000 });
    await page.evaluate(async () => { await window.__house.rooms.loadStudy(); window.__house.rooms.setStudyOpen(true, true); });
    await wait(1500);
    const io = makeIO(page);
    const [yaw, dy, zk] = (process.env.BOOKCAM || '0,60,1.5').split(',').map(Number);
    await H(page, 'const P = h.player; P.reset(0.3, -3.82, 180, 2.02); P.cam.reset(0.3, 2.02, -3.82, a[0] * Math.PI / 180); P.cam.rotate(0, a[1]); P.cam.zoom(a[2]);', yaw, dy, zk);
    await wait(1800);
    await c.rec();
    await wait(800);
    for (let i = 0; i < 30 && (await chainState(page, 'case1')) === 'armed'; i++) { await io.paw(); await wait(250); }
    c.mark('trig');
    await wait(5000);
  },
  /** 현관 탈출: 아빠가 쓰레기 들고 나감 → 문이 조금 열림 → 바깥은 어떤 곳일까? */
  async escape(c) {
    const { page } = c;
    await page.goto(`${c.base}/lab/house.html?play=1&escape=1&fs=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__house, null, { timeout: 120000 });
    await c.rec();
    await c.line('한숨'); await c.line('현관문'); await c.line('바깥');
    await page.waitForFunction(() => ['out', 'done'].includes(window.__escape?.state.phase), null, { timeout: 30000 }).catch(() => {});
    c.mark('out');
    await wait(2500);
  },
  /** 시장 첫 화면: 시장은 너무 넓고, 나는 너무 작아요. */
  async market(c) {
    const { page } = c;
    await page.goto(`${c.base}/lab/market.html?fs=0&story=1&bigcat=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__market, null, { timeout: 120000 });
    await c.rec();
    await c.line('너무 넓고'); await c.line('아무도');
    await page.waitForFunction(() => !window.__market.holding, null, { timeout: 20000 }).catch(() => {});
    c.mark('free');
    await wait(1000);
  },
  /** 시장 가득 → '나도 크면…' → 빅캣 커짐 → 좌판 부수기 · 상인 도망(bigcat-test 대본 걸음) */
  async bigcat(c) {
    const { page } = c;
    await page.goto(`${c.base}/lab/market.html?fs=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__market && window.__bigcat, null, { timeout: 120000 });
    await wait(10000);
    await c.rec();
    await wait(400);
    await page.evaluate(() => window.__market.grow.add(1000));
    await c.line('크면');
    const PLAN = [
      [0, [{ mx: -0.25, mz: -1, n: 210 }]], [3.5, [{ mx: 0.35, mz: -1, n: 60 }]], [4.6, [{ paw: true, n: 45 }]],
      [5.4, { turn: 0 }, [{ mx: 0.3, mz: 1, n: 240 }]], [9.6, [{ mz: 1, jump: true, n: 60 }]],
      [10.6, [{ mx: 1, mz: 0.15, n: 120 }]], [12.6, { turn: -90 }, [{ mx: -1, mz: 0.2, n: 90 }]], [14.2, [{ mx: 0.2, mz: 1, run: true, n: 150 }]],
    ];
    await page.waitForFunction(() => window.__bigcat.phase !== 'line', null, { timeout: 20000, polling: 30 });
    c.mark('grow');
    await page.waitForFunction(() => window.__bigcat.phase === 'rage', null, { timeout: 20000, polling: 30 });
    c.mark('rage');
    const t0 = Date.now();
    for (const e of PLAN) {
      while ((Date.now() - t0) / 1000 < e[0]) await wait(30);
      const turn = e.length > 2 ? e[1].turn : null, sc = e[e.length - 1];
      await page.evaluate(([turn, sc]) => { const P = window.__market.player, s = P.state; if (turn !== null) P.reset(s.x, s.z, turn, 0); P.script(sc); }, [turn, sc]);
    }
    await wait(2500);
  },
  /** 지붕 위(모두가 나를 봐요) → 거실 꿈(작아도 괜찮아. 이제 아빠가 보고 있으니까.) */
  async ending(c) {
    const { page } = c;
    await page.goto(`${c.base}/lab/market.html?fs=0&bigcat=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__market && window.__ending, null, { timeout: 120000 });
    await wait(3500);
    await c.rec();
    await page.evaluate(() => { window.__market.grow.add(1000); setTimeout(() => window.__market.finish(), 300); });
    await c.line('모두가', 90000); await c.line('어디', 60000);
    await c.line('꿈이었을까', 90000); await c.line('덮었어요', 60000); await c.line('괜찮아', 60000);
    await page.waitForFunction(() => window.__market.round.over === 'win', null, { timeout: 30000 }).catch(() => {});
    c.mark('card');
    await wait(1200);
  },
};
