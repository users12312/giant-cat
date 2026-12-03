// 페르소나 시험: 실제 사용자처럼 노는 자동 시험. 순간이동·값 넣기 없음 — 입력은 진짜 키보드·마우스·터치(CDP)만 쓰고, window.__ 손잡이는 상태 읽기·기록에만 쓴다.
//  A 처음 온 초등학생(폰 3분) · B 천천히 구경하는 어른(PC 4분) · C 빨리 깨려는 게이머(PC, 시장·빅캣·엔딩 카드까지 최대 15분)
//  D 폰 한 손(폰 4분) · E 심술꾼(PC, 창 크기·탭 숨김·빠른 키·[한 판 더] 연타, 거실 시간이 끝나 카드가 뜰 때까지 최대 9분)
// 시작 주소 = realsize-flow-test 와 같게 /lab/house.html?play=1&fs=0 (폰은 &device=touch, 폰 390×844 isMobile hasTouch · PC 1600×900). START 로 바꿀 수 있음.
// 기록(페르소나마다): 콘솔 오류 · 10초마다 사진 shots/persona/<이름>-NN.png · '끼임'(움직이려는데 5초 넘게 자리가 안 바뀜: 자리·단계·밀던 방향 +
//  여덟 방향·점프로 빠져나오나 확인 → 빠져나옴 = 벽에 막힌 것 / 못 나옴 = 갇힘) · 초당 화면 최저·평균 · 어디까지 갔나(거실/골목/시장/빅캣/엔딩) · 걸린 시간.
// 끝에 표 + shots/persona/report.json(이번에 돌린 것만 덮어씀). 오류나 갇힘이 있으면 종료 코드 1.
// 사용: BASE=http://localhost:5271 node tools/persona-test.mjs [A|B|C|D|E|all]
//  환경변수: SCALE(시간 배율, 기본 1) · THROTTLE(폰 CPU 느리게 N배, 기본 1) · SEED(무작위 씨앗) · START(시작 주소)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';

const base = process.env.BASE || 'http://localhost:5271';
const START = process.env.START || '/lab/house.html?play=1&fs=0';
const SCALE = Number(process.env.SCALE ?? 1);
const THROTTLE = Number(process.env.THROTTLE ?? 1);
const SEED = Number(process.env.SEED ?? 7);
const OUT = 'shots/persona';
const STAGES = ['거실', '골목', '시장', '빅캣', '엔딩'];
const DIRS = ['앞', '앞오른쪽', '오른쪽', '뒤오른쪽', '뒤', '뒤왼쪽', '왼쪽', '앞왼쪽'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** 세상 방향(dx,dz) → 카메라 기준 (앞, 오른쪽) 입력. 카메라가 보는 쪽 = (sin yaw, cos yaw) — catPlayer.moveInput 과 같은 식 */
const toInput = (dx, dz, yaw) => { const f = dx * Math.sin(yaw) + dz * Math.cos(yaw), r = -dx * Math.cos(yaw) + dz * Math.sin(yaw), l = Math.hypot(f, r) || 1; return [f / l, r / l]; };
const dirName = (l) => DIRS[((Math.round(Math.atan2(l.right, l.fwd) / (Math.PI / 4)) % 8) + 8) % 8];

const DEFS = {
  A: { name: 'A-초등학생', phone: true, secs: 180, play: playA },
  B: { name: 'B-어른구경', phone: false, secs: 240, play: playB },
  C: { name: 'C-게이머', phone: false, secs: 900, play: playC, untilCard: true },
  D: { name: 'D-폰한손', phone: true, secs: 240, play: playD },
  E: { name: 'E-심술꾼', phone: false, secs: 540, play: playE },
};

// ---- 페이지 안에 심는 읽기 도구(상태 읽기·기록만): 단계·위치·카드·초당 화면·물건 목록 ----
function installPt() {
  const w = window;
  const mkOn = () => !!w.__market && (!w.__toMarket || w.__toMarket.phase === 'done');
  const src = () => (mkOn() ? w.__market : w.__house);
  const stage = () => {
    if (mkOn()) {
      const bp = w.__bigcat?.phase ?? 'idle';
      if (bp === 'end' || w.__market.round?.over || w.__market.end?.active || w.__ending?.fail?.active) return '엔딩';
      return bp !== 'idle' ? '빅캣' : '시장';
    }
    if (w.__toMarket && w.__toMarket.phase !== 'idle') return '골목';
    const ep = w.__escape?.state?.phase;
    return ep === 'run' || ep === 'out' || ep === 'done' ? '골목' : '거실';
  };
  const probe = () => {
    const mk = mkOn(), s = src(), st = s?.player?.state;
    const o = { stage: stage(), bphase: w.__bigcat?.phase ?? null };
    const card = document.querySelector('.hr-card.on, .mk-card.on');
    o.card = !!card;
    if (card) { o.title = card.querySelector('h2')?.textContent ?? ''; o.grade = card.querySelector('.mk-grade')?.textContent ?? ''; }
    if (st) { o.x = st.x; o.y = st.y; o.z = st.z; o.mode = st.mode; o.held = !!s.player.held; o.yaw = s.player.cam.heading(); }
    try { o.gauge = s.grow.total; o.over = (mk ? s.round.over : s.round.stats().over) ?? null; } catch { /* 아직 준비 안 됨 */ }
    const gl = document.querySelector('.hg-goal.on'); o.goal = gl ? gl.textContent : null; // 위쪽 '다음 목표' 한 줄(lab/house/goalHud.ts) — 사람이 읽었을 글
    return o;
  };
  const r = { b: [], gaps: [], dirty: false, shot: 0, probe };
  r.items = () => (src()?.physics?.items() ?? []).filter((i) => !i.eaten && !i.broken && !i.locked).map((i) => ({ id: i.id, x: i.x, y: i.y, z: i.z, big: !!i.big, t: !!i.toppled }));
  r.canvas = () => { const c = document.getElementById('c'); return c ? { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight, iw: innerWidth, dpr: devicePixelRatio } : null; };
  r.btn = (sel) => { const e = document.querySelector(sel); if (!e) return null; const q = e.getBoundingClientRect(); return q.width ? { x: q.left + q.width / 2, y: q.top + q.height / 2 } : null; };
  // 1초 칸 초당 화면(사진 찍기·창 크기 바꿈·탭 숨김 칸은 뺌) · 200ms 넘는 긴 화면
  let n = 0, t0 = performance.now(), last = t0;
  const tick = () => {
    const now = performance.now(), dt = now - last; last = now; n++;
    if (r.shot > 0) { r.shot--; r.dirty = true; }
    if (dt > 200 && !r.dirty && !document.hidden && r.gaps.length < 60) r.gaps.push({ ms: Math.round(dt), s: stage() });
    if (now - t0 >= 1000) { if (!r.dirty && !document.hidden) r.b.push({ f: +(n * 1000 / (now - t0)).toFixed(1), s: stage() }); n = 0; t0 = now; r.dirty = false; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  for (const ev of ['resize', 'blur', 'focus']) addEventListener(ev, () => { r.dirty = true; });
  document.addEventListener('visibilitychange', () => { r.dirty = true; });
  w.__pt = r;
}

// ---- 입력: PC = 키보드·마우스 / 폰 = CDP 터치(조이스틱 끌기·단추 탭·끌어서 시점) ----
function makeIO(P) {
  const { page, phone } = P;
  const io = { want: false, last: { fwd: 0, right: 0, run: false }, held: new Set() };
  if (!phone) {
    const FAM = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft'];
    io.setDir = async (fwd, right, run) => { // 원하는 방향 키만 눌린 상태로 맞춤
      io.last = { fwd, right, run };
      const m = Math.hypot(fwd, right), want = new Set();
      io.want = m >= 0.15;
      if (io.want) { if (fwd > 0.38 * m) want.add('KeyW'); if (fwd < -0.38 * m) want.add('KeyS'); if (right > 0.38 * m) want.add('KeyD'); if (right < -0.38 * m) want.add('KeyA'); if (run) want.add('ShiftLeft'); }
      for (const c of FAM) {
        const has = io.held.has(c), need = want.has(c);
        if (has && !need) { io.held.delete(c); await page.keyboard.up(c).catch(() => {}); }
        if (!has && need) { io.held.add(c); await page.keyboard.down(c).catch(() => {}); }
      }
    };
    io.jump = async (ms = 70) => { await page.keyboard.down('Space').catch(() => {}); await wait(ms); await page.keyboard.up('Space').catch(() => {}); };
    io.paw = async () => { if (P.rand() < 0.7) { await page.keyboard.down('KeyF').catch(() => {}); await wait(50); await page.keyboard.up('KeyF').catch(() => {}); } else await page.mouse.click(P.vp.w * (0.3 + 0.4 * P.rand()), P.vp.h * (0.3 + 0.4 * P.rand())).catch(() => {}); };
    io.tapAt = (x, y) => page.mouse.click(x, y).catch(() => {});
    io.look = async (dx, dy) => {
      const x0 = P.vp.w * (0.35 + 0.3 * P.rand()), y0 = P.vp.h * (0.3 + 0.3 * P.rand());
      await page.mouse.move(x0, y0); await page.mouse.down();
      for (let i = 1; i <= 6; i++) { await page.mouse.move(x0 + dx * i / 6, y0 + dy * i / 6); await wait(16); }
      await page.mouse.up();
    };
    io.zoom = (dy) => page.mouse.wheel(0, dy).catch(() => {});
    return io;
  }
  const cdp = P.cdp, pts = new Map(); let nid = 1;
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts].map(([id, p]) => ({ x: p.x, y: p.y, id })) }).catch(() => {});
  io.down = async (x, y) => { const id = nid++; pts.set(id, { x, y }); await send('touchStart'); return id; };
  io.mv = async (id, x, y) => { const p = pts.get(id); if (p) { p.x = x; p.y = y; await send('touchMove'); } };
  io.up = async (id) => { if (pts.delete(id)) await send('touchEnd'); };
  const J = { id: null, ox: 0, oy: 0 };
  io.setDir = async (fwd, right, run) => { // 왼쪽 45% 안에 엄지를 댐 → 끌기(47px 넘게 = 달리기)
    io.last = { fwd, right, run };
    const m = Math.hypot(fwd, right);
    io.want = m >= 0.15;
    if (!io.want) { if (J.id !== null) { const id = J.id; J.id = null; await io.up(id); } return; }
    if (J.id === null) { J.ox = 40 + P.rand() * 90; J.oy = 560 + P.rand() * 160; J.id = await io.down(J.ox, J.oy); }
    const r = run ? 54 : Math.min(40, 14 + m * 26);
    await io.mv(J.id, J.ox + (right / m) * r, J.oy - (fwd / m) * r);
  };
  const tapBtn = async (sel, fb, ms) => { const p = (await P.btn(sel)) ?? fb; const id = await io.down(p.x, p.y); await wait(ms); await io.up(id); };
  io.jump = (ms = 70) => tapBtn('.cp-btn.big', { x: P.vp.w - 64, y: P.vp.h - 72 }, ms);
  io.paw = () => tapBtn('.cp-btn:not(.big)', { x: P.vp.w - 57, y: P.vp.h - 190 }, 60);
  io.tapAt = async (x, y, ms = 45) => { const id = await io.down(x, y); await wait(ms); await io.up(id); };
  io.look = async (dx, dy) => { // 오른쪽에서 끌기(조이스틱 손가락은 그대로)
    const x0 = P.vp.w * (0.55 + 0.35 * P.rand()), y0 = P.vp.h * (0.2 + 0.4 * P.rand()), id = await io.down(x0, y0);
    for (let i = 1; i <= 6; i++) { await io.mv(id, x0 + dx * i / 6, y0 + dy * i / 6); await wait(16); }
    await io.up(id);
  };
  io.zoom = async () => {};
  return io;
}

// ---- 공통: 안겨 있으면 뿌리치기 · 카드 처리 · 장면 중 기다림 ----
async function wriggle(P) {
  if (P.key === 'D') { for (let i = 0; i < 6; i++) { await P.io.setDir(0, i % 2 ? 1 : -1, false); await P.sleep(120); } await P.io.setDir(0, 0, false); } // 조이스틱만
  else for (let i = 0; i < 8; i++) { await P.io.jump(40); await P.sleep(70); }
}
/** true 를 돌려주면 이번 바퀴는 공통 처리로 끝난 것 */
async function common(P) {
  const s = P.s, io = P.io;
  if (s.x === undefined) { await P.sleep(300); return true; }
  if (s.card && P.key !== 'E') {
    if (P.def.untilCard && s.stage !== '거실') { P.stopNow = true; return true; } // 시장 이후 카드 = 끝까지 간 것
    await io.setDir(0, 0, false); await P.sleep(600);
    const p = await P.btn('.hr-card.on button, .mk-card.on button'); if (p) await io.tapAt(p.x, p.y, 60);
    await P.sleep(1500); return true;
  }
  if (s.held) { await wriggle(P); return true; }
  if (s.stage === '골목' || s.stage === '엔딩' || s.bphase === 'grow' || (s.stage === '거실' && s.gauge >= 0.999)) { await io.setDir(0, 0, false); await P.sleep(400); return true; }
  return false;
}
/** 물건 쪽으로 걸음. 막히면 옆으로 한 걸음(1.5초 동안 0.12 m 도 못 가까워지면). stop 이면 그 거리에서 멈춤 · watch 면 물건이 움직이면 끝 */
async function approach(P, it, o) {
  const t1 = P.now() + o.secs; let lastPaw = 0, lastJ = 0, sideUntil = 0, sgn = 1, mk = { t: P.now(), d: 99 };
  while (P.now() < t1 && !P.over() && !P.s.card && !P.s.held) {
    const s = P.s, t = P.now(), dx = it.x - s.x, dz = it.z - s.z, d = Math.hypot(dx, dz);
    if (o.stop && d < o.stop) { await P.io.setDir(0, 0, false); return 'near'; }
    if (o.watch) { const cur = (await P.items()).find((x) => x.id === it.id); if (!cur || cur.t || Math.hypot(cur.x - it.x, cur.z - it.z) > 0.15) return 'moved'; }
    if (t - mk.t > 1.5) { if (d > mk.d - 0.12) { sideUntil = t + 0.8; sgn = P.rand() < 0.5 ? 1 : -1; } mk = { t, d }; }
    let [f, r] = toInput(dx, dz, s.yaw);
    if (t < sideUntil) [f, r] = [-r * sgn, f * sgn];
    await P.io.setDir(f, r, !!o.run && (d > 0.9 || t < sideUntil));
    if (o.paw && d < 0.7 && t - lastPaw > 0.3) { lastPaw = t; await P.io.paw(); }
    if (o.jump && (d < 1.2 || t < sideUntil) && t - lastJ > 0.8) { lastJ = t; await P.io.jump(100); }
    await P.sleep(110);
  }
  return 'timeout';
}

// ---- 페르소나 ----
async function playA(P) { // 안내 안 읽고 아무 데나 연타 · 조이스틱 크게 휘젓기 · 단추 마구 누름
  const { io } = P;
  while (!P.over()) {
    if (await common(P)) continue;
    const q = P.rand();
    if (q < 0.35) for (let i = 0, n = 2 + Math.floor(P.rand() * 5); i < n; i++) { await io.tapAt(P.r(5, 385), P.r(5, 840)); await P.sleep(P.r(60, 200)); }
    else if (q < 0.65) {
      const t1 = P.now() + P.r(1, 2.5), w = P.r(-9, 9); let a = P.r(0, 6.28);
      while (P.now() < t1 && !P.over()) { a += w * 0.07; await io.setDir(Math.cos(a), Math.sin(a), true); await P.sleep(70); }
      await io.setDir(0, 0, false);
    } else if (q < 0.8) for (let i = 0, n = 3 + Math.floor(P.rand() * 6); i < n; i++) { await io.jump(40); await P.sleep(60); }
    else if (q < 0.9) for (let i = 0; i < 3; i++) { await io.paw(); await P.sleep(120); }
    else await io.look(P.r(-200, 200), P.r(-60, 60));
  }
}
async function playB(P) { // 걷기만 · 카메라 자주 돌림 · 물건 앞에서 멈춰 구경
  const seen = new Set();
  while (!P.over()) {
    if (await common(P)) continue;
    if (P.rand() < 0.6) await P.io.look(P.r(-320, 320), P.r(-50, 50));
    const s = P.s, items = await P.items();
    const near = items.filter((i) => !seen.has(i.id) && i.y < 1.4).map((i) => ({ i, d: Math.hypot(i.x - s.x, i.z - s.z) })).filter((c) => c.d < 6).sort((a, b) => a.d - b.d)[0]?.i;
    if (near) {
      seen.add(near.id);
      await approach(P, near, { stop: 0.7, secs: 10 });
      await P.io.setDir(0, 0, false); await P.sleep(P.r(2500, 4500)); // 멈춰서 봄
      if (P.rand() < 0.7) await P.io.look(P.r(-250, 250), P.r(-30, 30));
    } else {
      const a = P.r(-1.6, 1.6);
      for (let i = 0; i < 14 && !P.over() && !P.s.held; i++) { await P.io.setDir(Math.cos(a), Math.sin(a), false); await P.sleep(200); }
      await P.io.setDir(0, 0, false);
    }
  }
}
async function playC(P) { // 달리기·점프·앞발로 가까운 물건부터 덤빔 → 가득 → 탈출 → 시장 → 빅캣 → 엔딩
  const tried = new Map(), home = new Map();
  while (!P.over()) {
    if (await common(P)) continue;
    const s = P.s;
    if (s.stage === '빅캣') { // 날뜀: 달리며 앞발·점프
      const a = P.r(0, 6.28);
      for (let i = 0; i < 6 && !P.over() && !P.s.card; i++) { await P.io.setDir(Math.cos(a), Math.sin(a), true); if (i % 2 === 0) await P.io.paw(); if (i % 3 === 1) await P.io.jump(120); await P.sleep(200); }
      continue;
    }
    const items = await P.items(), t = P.now();
    for (const it of items) if (!home.has(it.id)) home.set(it.id, it);
    const cand = items.filter((i) => !i.t && i.y < 1.2 && (tried.get(i.id) ?? 0) < t && Math.hypot(i.x - home.get(i.id).x, i.z - home.get(i.id).z) < 0.15)
      .map((i) => ({ i, d: Math.hypot(i.x - s.x, i.z - s.z) + (i.big ? 1.5 : 0) })).sort((a, b) => a.d - b.d)[0]?.i;
    if (cand) { tried.set(cand.id, t + 30); await approach(P, cand, { secs: 7, run: true, paw: true, jump: true, watch: true }); }
    else { const a = P.r(0, 6.28); for (let i = 0; i < 6 && !P.over(); i++) { await P.io.setDir(Math.cos(a), Math.sin(a), true); if (i % 3 === 2) await P.io.jump(100); await P.sleep(180); } }
  }
}
async function playD(P) { // 조이스틱만 · 점프 거의 안 함 · 막혀도 같은 방향으로 계속 밂
  while (!P.over()) {
    if (await common(P)) continue;
    const a = Math.floor(P.rand() * 8) * Math.PI / 4, run = P.rand() < 0.4, t1 = P.now() + P.r(6, 11);
    while (P.now() < t1 && !P.over() && !P.s.card && !P.s.held) { await P.io.setDir(Math.cos(a), Math.sin(a), run); await P.sleep(200); }
    if (P.rand() < 0.12) await P.io.jump(80);
  }
}
async function resizeChain(P) { // 창 크기 연달아 바꿈 → 그리는 칸 크기가 맞게 따라오나
  await P.io.setDir(1, 0, false);
  for (const [w, h] of [[800, 600], [390, 844], [1024, 420], [1920, 1080], [500, 500], [1600, 900]]) {
    await P.page.setViewportSize({ width: w, height: h }).catch(() => {}); P.vp = { w, h };
    await wait(650);
    const c = await P.page.evaluate(() => window.__pt.canvas()).catch(() => null);
    const bad = !c || Math.abs(c.w - c.cw * Math.min(c.dpr, 2)) > 3 || Math.abs(c.h - c.ch * Math.min(c.dpr, 2)) > 3;
    P.resizes.push({ w, h, bad, buffer: c ? `${c.w}×${c.h}` : null, css: c ? `${c.cw}×${c.ch}` : null });
    if (bad) P.notes.push(`창 ${w}×${h}: 그리는 칸 ${c ? `${c.w}×${c.h} ≠ 화면 ${c.cw}×${c.ch}` : '없음'}`);
  }
  await P.io.setDir(0, 0, false);
}
async function hideTab(P) { // 새 탭을 앞으로 → (안 숨겨지면 visibilitychange·blur 를 흉내) → W 누른 채 숨기고 숨은 동안 뗌 → 돌아와 혼자 움직이나
  const { page } = P, setVis = (hidden) => page.evaluate((h) => {
    const d = (k, v) => Object.defineProperty(document, k, { get: () => v, configurable: true });
    d('hidden', h); d('visibilityState', h ? 'hidden' : 'visible'); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event(h ? 'blur' : 'focus'));
  }, hidden);
  P.noShot = true;
  await P.io.setDir(1, 0, false);
  const other = await P.ctx.newPage(); await other.bringToFront(); await wait(400);
  const real = await page.evaluate(() => document.hidden).catch(() => false);
  if (!real) await setVis(true);
  await P.io.setDir(0, 0, false);
  await wait(P.r(1500, 4000));
  await page.bringToFront(); await other.close().catch(() => {});
  if (!real) await setVis(false);
  P.noShot = false; await wait(300);
  const a = await page.evaluate(() => window.__pt.probe()).catch(() => null); await wait(1200);
  const b = await page.evaluate(() => window.__pt.probe()).catch(() => null);
  const d = a && b && a.x !== undefined ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
  P.hides.push({ 방식: real ? '진짜 숨김' : '흉내', 혼자_움직인_거리: +d.toFixed(2) });
  if (b && !b.held && b.mode !== 'air' && d > 0.3) P.notes.push(`탭 숨김 뒤 키를 안 눌렀는데 ${d.toFixed(2)} m 움직임(키가 눌린 채로 남았나 확인)`);
}
async function mash(P, ms) { // 빠른 연속 키·클릭(가끔 안 떼고 이어 누름)
  const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyF', 'KeyE', 'ShiftLeft', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'], t1 = Date.now() + ms;
  while (Date.now() < t1) {
    const k = P.pick(KEYS);
    await P.page.keyboard.down(k).catch(() => {});
    if (P.rand() < 0.5) await wait(P.r(5, 25));
    if (P.rand() < 0.8) await P.page.keyboard.up(k).catch(() => {});
    if (P.rand() < 0.15) await P.page.mouse.click(P.r(50, P.vp.w - 50), P.r(50, P.vp.h - 50)).catch(() => {});
    await wait(P.r(3, 20));
  }
  for (const k of KEYS) await P.page.keyboard.up(k).catch(() => {});
  P.io.held.clear();
}
async function restartMash(P) { // 결과 카드의 [한 판 더] 를 빠르게 여러 번 + 더블클릭 → 한 번만 되돌아가고 다시 놀 수 있나
  const p = await P.btn('.hr-card.on button, .mk-card.on button'); if (!p) return;
  await P.io.setDir(0, 0, false);
  for (let i = 0; i < 10; i++) { await P.page.mouse.click(p.x + P.r(-3, 3), p.y + P.r(-3, 3)).catch(() => {}); await wait(P.r(30, 80)); }
  await P.page.mouse.dblclick(p.x, p.y).catch(() => {});
  await wait(1500);
  const a = await P.page.evaluate(() => window.__pt.probe()).catch(() => ({}));
  await P.io.setDir(1, 0, false); await wait(1200);
  const b = await P.page.evaluate(() => window.__pt.probe()).catch(() => ({}));
  await P.io.setDir(0, 0, false);
  const moved = a.x !== undefined && b.x !== undefined ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
  const ok = !a.card && a.stage === '거실' && (a.gauge ?? 0) < 0.2 && (a.over ?? null) === null && moved > 0.1;
  P.restart = { ok, 카드: a.card ? '남음' : '사라짐', 단계: a.stage, 게이지: a.gauge, 끝상태: a.over ?? null, 되돌린_뒤_걸은_거리: +moved.toFixed(2) };
  if (!ok) P.notes.push(`[한 판 더] 연타 뒤 이상: ${JSON.stringify(P.restart)}`);
}
async function playE(P) { // 심술: 창 크기 · 탭 숨김 · 빠른 키 · 마우스 연타를 돌아가며 → 카드가 뜨면 [한 판 더] 연타
  let k = 0, doneAt = 0;
  while (!P.over()) {
    if (P.s.card) { await restartMash(P); doneAt = P.now(); }
    if (doneAt && P.now() - doneAt > 8) break; // 되돌린 뒤 8초 더 놀아 봄
    if (await common(P)) continue;
    const act = ['걷기', '창크기', '탭숨김', '빠른키', '마우스'][k++ % 5];
    if (act === '걷기') { const a = P.r(-1.2, 1.2); for (let i = 0; i < 12 && !P.over() && !P.s.card; i++) { await P.io.setDir(Math.cos(a), Math.sin(a), P.rand() < 0.5); await P.sleep(200); } await P.io.setDir(0, 0, false); }
    else if (act === '창크기') await resizeChain(P);
    else if (act === '탭숨김') await hideTab(P);
    else if (act === '빠른키') await mash(P, 3000);
    else { for (let i = 0; i < 12; i++) { await P.page.mouse.click(P.r(50, P.vp.w - 50), P.r(50, P.vp.h - 50)).catch(() => {}); await wait(P.r(20, 70)); } await P.io.look(P.r(-400, 400), P.r(-100, 100)); await P.io.zoom(P.r(-600, 600)); }
  }
}

// ---- 끼임: 움직이려는데 5초 넘게 자리가 안 바뀜 → 여덟 방향(달리기)·점프로 빠져나오나 ----
async function unstick(P, s) {
  const { io, page } = P; P.paused = true;
  await io.setDir(0, 0, false); await wait(80);
  const moved = async () => { const q = await page.evaluate(() => window.__pt.probe()).catch(() => null); return !!q && q.x !== undefined && (Math.hypot(q.x - s.x, q.z - s.z) > 0.2 || Math.abs(q.y - s.y) > 0.2); };
  let free = null;
  for (let a = 0; a < 8 && !free; a++) { await io.setDir(Math.cos(a * Math.PI / 4), Math.sin(a * Math.PI / 4), true); await wait(600); if (await moved()) free = DIRS[a]; }
  for (let a = 0; a < 8 && !free; a += 2) { await io.setDir(Math.cos(a * Math.PI / 4), Math.sin(a * Math.PI / 4), true); await io.jump(250); await wait(500); if (await moved()) free = DIRS[a] + '+점프'; }
  await io.setDir(0, 0, false); P.paused = false;
  return free;
}
async function monitor(P) {
  let anchor = null, anchorT = 0, armed = true, lastShot = -99, prevCard = false, prevStage = null;
  while (!P.end) {
    const t = P.now();
    const s = await P.page.evaluate(() => window.__pt?.probe()).catch(() => null);
    if (s) {
      P.s = s;
      if (s.stage !== prevStage) { P.reach[s.stage] ??= +t.toFixed(1); prevStage = s.stage; }
      if (s.stage === '거실' && typeof s.gauge === 'number') P.gaugeMax = Math.max(P.gaugeMax, s.gauge);
      if (s.goal && s.goal !== P.goals[P.goals.length - 1]?.글 && P.goals.length < 40) P.goals.push({ t: +t.toFixed(1), 글: s.goal });
      if (s.card && !prevCard) P.cards.push({ t: +t.toFixed(1), 단계: s.stage, 제목: s.title, 등급: s.grade || null, 끝상태: s.over ?? null });
      prevCard = s.card;
      const ok = s.x !== undefined && P.io.want && !s.held && !s.card && !P.paused && ['거실', '시장', '빅캣'].includes(s.stage) && s.bphase !== 'grow' && !(s.stage === '거실' && s.gauge >= 0.999);
      const moved = anchor && (Math.hypot(s.x - anchor.x, s.z - anchor.z) > 0.08 || Math.abs(s.y - anchor.y) > 0.15);
      if (!ok || !anchor || moved) { anchor = ok ? { x: s.x, y: s.y, z: s.z } : null; anchorT = t; armed = true; }
      else if (armed && t - anchorT > 5) {
        armed = false;
        const ev = { t: +t.toFixed(1), 단계: s.stage, x: +s.x.toFixed(2), z: +s.z.toFixed(2), y: +s.y.toFixed(2), 상태: s.mode, 밀던_방향: dirName(P.io.last) };
        if (P.stucks.length < 8) await P.shot(`끼임${P.stucks.length + 1}`);
        ev.빠져나옴 = await unstick(P, s); // null = 갇힘
        ev.종류 = ev.빠져나옴 ? '벽에 막힘' : '갇힘';
        P.stucks.push(ev); anchor = null;
        console.log(`  [${P.def.name}] ${ev.종류} ${ev.단계} (${ev.x}, ${ev.z}) ${ev.밀던_방향}으로 밀다 · 빠져나옴 ${ev.빠져나옴 ?? '못 함'}`);
      }
    }
    if (t - lastShot >= 10 && !P.noShot) { lastShot = t; await P.shot(String(P.shots++).padStart(2, '0')); }
    await wait(150);
  }
}

// ---- 한 페르소나 돌리기 ----
async function runPersona(browser, key) {
  const def = DEFS[key], T0 = Date.now(), phone = def.phone;
  const rand = mulberry(SEED + key.charCodeAt(0));
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1600, height: 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  const page = await ctx.newPage();
  const P = { key, def, ctx, page, phone, rand, vp: phone ? { w: 390, h: 844 } : { w: 1600, h: 900 }, errs: [], notes: [], stucks: [], cards: [], gaugeMax: 0, goals: [], reach: {}, resizes: [], hides: [], restart: null,
    s: { stage: '거실', card: false }, paused: false, stopNow: false, end: false, noShot: false, shots: 0, now: () => (Date.now() - T0) / 1000 };
  P.over = () => P.stopNow || P.now() >= def.secs * SCALE;
  P.sleep = async (ms) => { await wait(ms); while (P.paused) await wait(40); };
  P.r = (a, b) => a + rand() * (b - a);
  P.pick = (arr) => arr[Math.floor(rand() * arr.length)];
  P.btn = (sel) => page.evaluate((q) => window.__pt?.btn(q) ?? null, sel).catch(() => null);
  let items = [], itemsT = -9;
  P.items = async () => { if (P.now() - itemsT > 0.7) { items = await page.evaluate(() => window.__pt.items()).catch(() => []); itemsT = P.now(); } return items; };
  P.shot = async (tag) => {
    await page.evaluate(() => { if (window.__pt) window.__pt.shot = 8; }).catch(() => {});
    await page.screenshot({ path: `${OUT}/${def.name}-${tag}.png`, timeout: 15000 }).catch(() => P.notes.push(`사진 실패 ${tag}`));
  };
  page.on('pageerror', (e) => P.errs.push({ t: +P.now().toFixed(1), 글: 'pageerror: ' + e.message.slice(0, 200) }));
  page.on('console', (m) => { if (m.type() === 'error') P.errs.push({ t: +P.now().toFixed(1), 글: m.text().slice(0, 200) }); });
  page.on('crash', () => P.errs.push({ t: +P.now().toFixed(1), 글: '탭이 죽음(crash)' }));
  if (phone) { // 폰 터치 입력은 CDP 로 보냄 · THROTTLE 이면 CPU 를 N배 느리게(보통 폰 흉내)
    P.cdp = await ctx.newCDPSession(page);
    if (THROTTLE > 1) await P.cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  }
  P.io = makeIO(P);
  console.log(`\n▶ ${def.name} 시작 (${phone ? '폰 390×844' : 'PC 1600×900'}, 계획 ${Math.round(def.secs * SCALE)}초)`);
  await page.goto(`${base}${START}${phone && !/device=/.test(START) ? '&device=touch' : ''}`, { waitUntil: 'load' });
  try { await page.waitForFunction(() => window.__house, null, { timeout: 120000 }); } catch { P.notes.push('window.__house 가 안 생김(시작 주소 확인)'); }
  await wait(2500); // 로딩 화면 지나감
  await page.evaluate(installPt);
  const mon = monitor(P);
  try { await def.play(P); } catch (e) { P.notes.push('시험 도중 예외: ' + e.message); }
  await P.io.setDir(0, 0, false).catch(() => {});
  P.stopNow = true; await wait(1200);
  await P.shot('끝');
  P.end = true; await mon;
  const rec = await page.evaluate(() => ({ b: window.__pt.b, gaps: window.__pt.gaps })).catch(() => ({ b: [], gaps: [] }));
  // 와르르(lab/house/catChain.ts 기록: 물건 사건이 이어진 덩어리) — 거실에서 몇 번 · 사이 초(시작 → 첫 와르르 포함) 가운데값
  const wr = await page.evaluate(() => window.__chain?.info().bursts ?? []).catch(() => []);
  const wGaps = wr.map((x, i) => +(x.t - (i ? wr[i - 1].t : 0)).toFixed(1)), wSorted = [...wGaps].sort((a, b) => a - b);
  const wMed = wSorted.length ? wSorted[wSorted.length >> 1] : null;
  const secs = +P.now().toFixed(1);
  await ctx.close().catch(() => {});
  const f = rec.b.map((x) => x.f), min = f.length ? Math.min(...f) : null, minRow = rec.b.find((x) => x.f === min);
  const byStage = {}; for (const x of rec.b) byStage[x.s] = Math.min(byStage[x.s] ?? 999, x.f);
  const best = STAGES.filter((s) => P.reach[s] !== undefined).pop() ?? '거실';
  const last = P.cards[P.cards.length - 1];
  return {
    이름: def.name, 기기: phone ? '폰' : 'PC', 계획초: Math.round(def.secs * SCALE), 걸린초: secs, 진행: best, 단계_처음_본_초: P.reach, 카드: P.cards, 거실_게이지_최고: +P.gaugeMax.toFixed(3), 목표줄: P.goals,
    오류: P.errs, 끼임: P.stucks, 갇힘: P.stucks.filter((s) => !s.빠져나옴).length, 사진: P.shots + 1,
    fps: { 최저: min, 최저_단계: minRow?.s ?? null, 평균: f.length ? +(f.reduce((a, b) => a + b, 0) / f.length).toFixed(1) : null, 단계별_최저: byStage, 칸수: f.length, 느린_칸_30미만: f.filter((x) => x < 30).length, 긴_화면_200ms_넘는: rec.gaps.length, 가장_긴_화면_ms: rec.gaps.reduce((a, g) => Math.max(a, g.ms), 0) },
    와르르: { 횟수: wr.length, 간격: wGaps, 가운데값: wMed, 장치: wr.map((x) => x.groups.join('+') || '낱개') },
    창크기: P.resizes, 탭숨김: P.hides, 한판더연타: P.restart, 메모: P.notes, 마지막카드: last ?? null, 실행시각: new Date().toISOString(),
  };
}

// ---- 시작 ----
const which = (process.argv[2] ?? 'all').toUpperCase();
const keys = which === 'ALL' ? Object.keys(DEFS) : which.split('').filter((c) => DEFS[c]);
if (!keys.length) { console.log('사용: BASE=http://localhost:5271 node tools/persona-test.mjs [A|B|C|D|E|all]'); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = {};
try { for (const k of keys) results[k] = await runPersona(browser, k); } finally { await browser.close(); }

const rows = keys.map((k) => { const r = results[k]; return {
  이름: r.이름, 기기: r.기기, '걸린 초': `${r.걸린초}/${r.계획초}`, 진행: r.진행 + (r.마지막카드 ? `(카드 ${r.마지막카드.끝상태 ?? '-'}${r.마지막카드.등급 ? ' ' + r.마지막카드.등급 : ''})` : ''),
  '콘솔 오류': r.오류.length, '끼임(갇힘)': `${r.끼임.length}(${r.갇힘})`, 'fps 최저': r.fps.최저 === null ? '-' : `${r.fps.최저}${r.fps.최저_단계 ? ' ' + r.fps.최저_단계 : ''}`, 'fps 평균': r.fps.평균 ?? '-', '와르르(간격 가운데)': `${r.와르르.횟수}(${r.와르르.가운데값 ?? '-'}초)`,
}; });
console.log('\n=== 페르소나 시험 요약 ==='); console.table(rows);
for (const k of keys) {
  const r = results[k];
  if (r.끼임.length) console.log(`[${r.이름}] 끼임 자리: ` + r.끼임.map((s) => `${s.단계}(${s.x},${s.z}) ${s.종류}`).join(' · '));
  if (r.오류.length) console.log(`[${r.이름}] 오류: ` + [...new Set(r.오류.map((e) => e.글))].slice(0, 5).join(' | '));
  if (r.메모.length) console.log(`[${r.이름}] 메모: ` + r.메모.slice(0, 6).join(' | '));
  if (r.한판더연타) console.log(`[${r.이름}] [한 판 더] 연타: ${r.한판더연타.ok ? '통과' : '이상'} ${JSON.stringify(r.한판더연타)}`);
}
const file = `${OUT}/report.json`;
let all = {}; try { if (existsSync(file)) all = JSON.parse(readFileSync(file, 'utf8')); } catch { /* 옛 기록이 깨졌으면 새로 씀 */ }
writeFileSync(file, JSON.stringify({ ...all, ...results }, null, 2));
console.log(`\n기록 → ${file} · 사진 → ${OUT}/<이름>-NN.png`);
process.exit(keys.some((k) => results[k].오류.length || results[k].갇힘) ? 1 : 0);
