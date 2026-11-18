// 거대 고양이 오르기 본체(game.html?game=climb, 설계 docs/오르기-설계.md): 발끝(마을)에서 귀끝(우주)까지 뼈에 붙은 발판을 뛰어 오른다.
// 한 프레임 순서: 고양이 동작 믹서 → 뼈 → 발판·몸 캡슐 자리(climbCat) → 조종 고정 1/60초(shared/climbMove, 남는 시간은 다음 프레임) → 내 모습 → 카메라 → 하늘·발판·효과 → 그리기.
// 규칙(깃발·떨어짐·층·몸 털기) shared/climbRun.ts · 코스 shared/climbCourse.ts · 숫자 RULES.climb.
// 시험 주소: &stats=1(삼각형·그리기) · &at=N(발판 N 위에서 시작) · &shake=now(바로 몸 털기 예고) · &bot=1(로봇이 대신 오름, 영상·사진용) · &edit=1(발판 놓기 도구) · &clean · &q=
import * as THREE from 'three';
import { createQuality, type Tier } from '../../src/core/quality';
import { enableShadowLayer } from '../../src/cat/catLod';
import { loadAvatar, createAvatar } from '../../src/miner/avatar';
import type { Cat2Miner } from '../../src/miner/cat2';
import { dressCat2 } from '../../src/miner/cat2Cos';
import { initDevice, isPc } from '../../src/ui/device';
import { rewardStore } from '../../src/ui/rewardStore';
import { uiSfx } from '../../src/ui/soundBtn';
import { goScene } from '../../src/ui/hubGo';
import { createClimbHud, type MenuAct } from '../../src/ui/climbHud';
import { createClimbSfx } from '../../src/audio/sfxClimb';
import { RULES, viewFov } from '../../shared/rules';
import { newMover, stepMover, grounded, NONE, FLOOR, CAP0, type MoveInput } from '../../shared/climbMove';
import { HOLDS, ALL, START, START_FACE, GOAL, LAYERS } from '../../shared/climbCourse';
import { newRun, onLand, tick, knockable, type RunEvents } from '../../shared/climbRun';
import { createClimbCat } from './climbCat';
import { createClimbHolds } from './climbHolds';
import { createClimbSky } from './climbSky';
import { createClimbFx } from './climbFx';
import { createClimbCam } from './climbCam';
import { createClimbInput } from './climbInput';
import { createClimbBot } from './climbBot';
import { createClimbGround } from './climbGround';
import { createClimbIntro } from './climbIntro';
import { createClimbDeliver } from './climbDeliver';

const q = new URLSearchParams(location.search);
initDevice();
const C = RULES.climb, MV = C.move, MS = 1.4 / 0.35, DT = 1 / MV.hz;
const LNAME = RULES.hub.layerNames;
{ const span = document.querySelector('#load span'), small = document.querySelector('#load small');
  if (span) span.textContent = '거대 고양이에게 가는 중…'; if (small) small.textContent = '발끝에서 귀끝까지 올라가요'; }
await loadAvatar();

// ── 화면·빛(높이에 따라 climbSky 가 색을 바꿈)
const canvas = document.getElementById('c') as HTMLCanvasElement;
const pc = isPc();
const quality = createQuality({ pc, dpr: devicePixelRatio, force: (['high', 'mid', 'low'] as Tier[]).find((t) => t === q.get('q')) ?? null });
const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping;
renderer.setPixelRatio(quality.pixelRatio());
renderer.shadowMap.enabled = pc; // 진짜 그림자는 PC 만(고양이 하나). 폰은 내 발밑 동그라미만
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2000);
const hemi = new THREE.HemisphereLight(0xfff6e8, 0xcdb89c, 1.5);
const sun = new THREE.DirectionalLight(0xffffff, 2.3);
sun.position.set(70, 110, 85); sun.target.position.set(0, 26, 0);
if (pc) {
  sun.castShadow = true; sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 20, far: 320 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; enableShadowLayer(sun);
}
scene.add(hemi, sun, sun.target);
let baseFov = 60, fovK = -1;
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight;
  baseFov = 60 * viewFov(camera.aspect) / RULES.view.fovTall; fovK = -1;
}
/** 땅 근처에서는 시야각을 조금 넓힘(올려다보는 거대 고양이가 화면에 들어오게), 오를수록 기본으로 */
function setFov(y: number) {
  const k = Math.round(THREE.MathUtils.clamp(1 - y / C.cam.lookUpTill, 0, 1) * 200) / 200;
  if (k === fovK) return;
  fovK = k; camera.fov = baseFov * (1 + C.cam.fovUp * k); camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
quality.onChange((ql) => { renderer.setPixelRatio(ql.pixelRatio()); resize(); });

// ── 세상
const cc = await createClimbCat(scene, { full: pc && quality.fullCat });
cc.setDetail(pc && quality.fullCat);
const sky = createClimbSky(scene, hemi, sun, !pc);
const holds = await createClimbHolds(scene, cc);
const ground = await createClimbGround(scene, !pc);
const fx = createClimbFx(scene);
const cam = createClimbCam(camera);
const sfx = createClimbSfx(uiSfx());

// ── 나(광부 고양이 + 입은 꾸미기)
const me = createAvatar(RULES.duel.teamHat[0]) as Cat2Miner;
me.root.scale.setScalar(MS); me.setOutfit('butler'); scene.add(me.root);
me.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = pc; });
if (me.body) { const dress = dressCat2(me, rewardStore.get().equip); rewardStore.on((s) => dress.set(s.equip)); }

// ── 판 상태
const fromHub = q.get('from') === 'hub';
let run = newRun();
let mv = newMover(START[0], START[1], START[2]);
mv.facing = START_FACE;
const prevPos = new THREE.Vector3(), curPos = new THREE.Vector3(), drawPos = new THREE.Vector3();
let bestAtStart = rewardStore.climbRecord().best, recordSaid = false, bounced = false, paused = false;
let shakeSaid = false, shiver = 0, ears = 0, acc = 0, t = 0, squash = 0, squashV = 0;
const holdY = (i: number) => cc.world.holds[i].y;
function placeAt(i: number) { // 발판 i 위(또는 -1 = 시작 풀밭)에 세움
  const h = i >= 0 ? cc.world.holds[i] : null;
  mv = newMover(h ? h.x : START[0], h ? h.y : 0, h ? h.z : START[2]);
  mv.ground = h ? i : FLOOR; mv.facing = START_FACE;
  prevPos.set(mv.x, mv.y, mv.z); curPos.copy(prevPos);
  cam.snap(curPos);
}
const atQ = Number(q.get('at') ?? -1);
if (atQ >= 0 && atQ < ALL.length) { // 시험: 발판 N 부터(옆길 번호도 됨)(그 앞 깃발·층은 닿은 것으로)
  for (let i = 0; i <= atQ; i++) onLand(run, i);
  run.steps = 0;
}
placeAt(atQ >= 0 && atQ < ALL.length ? atQ : -1);

// ── 화면 글자·입력
const ui = document.getElementById('ui')!;
const LAYERS_UI = Array.from({ length: LAYERS }, (_, i) => ({ name: LNAME[i], from: firstY(i + 1) }));
function firstY(layer: number) { const i = HOLDS.findIndex((h) => h.layer === layer); return i <= 0 ? 0 : Math.max(0, cc.world.holds[i].y - 1); }
const TOP_Y = cc.world.holds[GOAL].y;
const hud = createClimbHud(document.getElementById('hud')!, ui, { top: TOP_Y, layers: LAYERS_UI, onMenu: menu, fromHub });
hud.setYarn(rewardStore.get().yarn);
rewardStore.on((s) => hud.setYarn(s.yarn));
const startYaw = Math.atan2(START[0] - 9.8, START[2] - 25.5), START_PITCH = 0.16, START_ZOOM = 10;
const input = createClimbInput(canvas, ui, () => menu(hud.isOpen() ? 'resume' : 'pause'), startYaw);
const bot = q.get('bot') === '1' ? createClimbBot() : null;
/** 몸 바깥에서 나를 보는 방향(카메라 yaw). 시작·깃발로 돌아갈 때만 쓴다(그 밖엔 카메라가 스스로 안 돎) */
const outYaw = (p: { x: number; y: number; z: number }) => {
  const o = outward(p.x, p.y, p.z), n = cc.world.holds[Math.min(GOAL, run.progress + 1)];
  let dx = n.x - p.x, dz = n.z - p.z; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
  return Math.atan2(o.x - dx * 0.7, o.z - dz * 0.7); // 몸 바깥 + 다음 발판 반대쪽 뒤에서(다음 발판이 화면에 들어오게)
};
if (atQ >= 0 && atQ < ALL.length) input.setYaw(outYaw(curPos) + Number(q.get('yaw') ?? 0));
else input.setView(START_PITCH, START_ZOOM); // 시작: 조금 물러나 낮게(카메라가 땅 근처에서 올려다봄 → 거대 고양이 얼굴까지)
let tipT = 0, tipStep = 0;
function tip(text: string, sec = 4.5) { hud.tip(text); tipT = sec; }
const TIPS = pc
  ? ['스페이스를 꾹 누르면 더 높이 뛰어요', '마우스로 끌어 둘러보고, 휠로 멀리 봐요', '깃발 발판에서는 떨어져도 여기서 다시 시작해요']
  : ['점프 단추를 꾹 = 높이', '오른쪽을 끌어 둘러보기 · 두 손가락 = 멀리', '깃발 발판 = 떨어져도 여기서 다시'];
// 여는 장면(처음 들어올 때만, 시험 주소 &at·&bot·&nointro 면 없음): 멀리서 고양이 전체 → 내 뒤로
const intro = atQ < 0 && !bot && !q.has('nointro') ? createClimbIntro([document.getElementById('hud')!, ui], () => { input.setEnabled(true); setTimeout(() => tip(TIPS[0], 6), 500); }) : null;
if (intro) input.setEnabled(false); else setTimeout(() => tip(TIPS[0], 6), 900);

function menu(a: MenuAct) {
  sfx.tap();
  if (a === 'pause') { paused = true; input.setEnabled(false); hud.openPause(run.rest >= 0); sfx.stop(); return; }
  hud.close(); paused = false; input.setEnabled(!deliver.feeding); // 먹이는 장면 중이면 조종은 계속 꺼 둠
  deliver.release();
  if (a === 'flag') rescue(run.rest, false);
  else if (a === 'restart' || a === 'again') { // 처음부터 · [한 번 더 배달]: 등에 간식 다시, 시작 풀밭에서
    run = newRun(); recordSaid = false; bestAtStart = rewardStore.climbRecord().best; deliver.reset(); placeAt(-1); input.setYaw(startYaw); input.setView(START_PITCH, START_ZOOM); tip(TIPS[0]);
    if (a === 'again') deliver.again();
  }
  else if (a === 'hub') { paused = true; input.setEnabled(false); goScene(`/game.html?hub=1${q.get('hour') ? `&hour=${encodeURIComponent(q.get('hour')!)}` : ''}`, '광장', '광장으로 돌아가는 중…'); }
}

// ── 사건
const screen = (p: THREE.Vector3) => { const v = p.clone().project(camera); return v.z > 1 ? null : { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; };
const tmp = new THREE.Vector3();
function rescue(to: number, fall = true) {
  if (fall) { sfx.whoosh(); hud.flash(); }
  placeAt(to);
  if (to >= 0) { holds.bump(to, 0.8); input.setYaw(outYaw(curPos)); }
  if (fall) deliver.dropped(to, curPos); // 떨어지면 맨 위 간식 하나가 아래 발판으로 굴러감
  if (fall && run.falls === 1) tip('괜찮아요! 마지막 깃발 발판에서 다시 시작해요', 4);
}
function handle(ev: RunEvents) {
  if (ev.step !== undefined) sfx.step(ev.step);
  if (ev.rest !== undefined) {
    sfx.chime();
    const s = screen(tmp.copy(curPos).setY(curPos.y + 2.2)); if (s) hud.float('깃발!', s);
    if (run.reached.size === 1) tip(TIPS[2]);
  }
  if (ev.layer !== undefined) {
    const r = rewardStore.recordClimb({ layer: ev.layer, height: curPos.y });
    sfx.layer();
    hud.banner(`${ev.layer}층 ${LNAME[ev.layer - 1]} 도착!`, r.gained > 0 ? `털실 +${r.gained}` : ''); deliver.addYarn(r.gained);
    if (ev.layer === 3) setTimeout(() => tip('등 위는 걸어갈 수 있어요 · 구름이 발밑으로 지나가요'), 2800);
    if (ev.layer === 4) setTimeout(() => tip('수염 그네는 가까이 올 때 뛰어요'), 2800);
  }
  if (ev.top) {
    const r = rewardStore.recordClimb({ top: true, height: curPos.y, time: run.time }); deliver.addYarn(r.gained);
    sfx.top(); fx.confetti(curPos);
    hud.banner('귀끝 도착!', r.gained > 0 ? `털실 +${r.gained}` : '');
    setTimeout(() => { paused = true; input.setEnabled(false); hud.openTop({ time: run.time, first: r.first, yarn: r.gained, items: r.newItems, best: r.rec.best }); }, 2600);
  }
  if (ev.rescue !== undefined) rescue(ev.rescue);
  if (ev.gift !== undefined) { // 옆길 끝 선물 털실
    const r = rewardStore.recordClimb({ gift: ev.gift }); deliver.addYarn(r.gained);
    sfx.record(); fx.confetti(curPos);
    const s = screen(tmp.copy(curPos).setY(curPos.y + 2.2)); if (s) hud.float(r.gained > 0 ? `털실 +${r.gained}` : '오늘은 받았어요', s);
  }
  if (ev.warn) {
    sfx.warn(); input.showGrip(true);
    if (!shakeSaid) { shakeSaid = true; tip(pc ? '몸을 털면 Shift 를 꾹 = 꼭 잡기' : '몸을 털면 [꼭 잡기]를 꾹', 5); }
  }
  if (ev.shake) sfx.rumble();
  if (ev.shakeEnd) input.showGrip(false);
}

/** 가장 가까운 몸 캡슐 축에서 나 쪽(가로) — 몸 털기에 튕겨 나가는 방향 */
function outward(x: number, y: number, z: number) {
  let best = 1e9, ox = 1, oz = 0;
  for (const c of cc.world.caps) {
    const dx = c.bx - c.ax, dy = c.by - c.ay, dz = c.bz - c.az, L = dx * dx + dy * dy + dz * dz;
    const k = L > 0 ? Math.max(0, Math.min(1, ((x - c.ax) * dx + (y - c.ay) * dy + (z - c.az) * dz) / L)) : 0;
    const px = c.ax + dx * k, py = c.ay + dy * k, pz = c.az + dz * k, d = Math.hypot(x - px, y - py, z - pz) - c.r;
    if (d < best) { best = d; ox = x - px; oz = z - pz; }
  }
  const l = Math.hypot(ox, oz) || 1;
  return { x: ox / l, z: oz / l };
}

// ── 간식 배달(climbDeliver): 간식 지기·줍기·무게·떨어뜨리기·입에 먹이는 장면
const deliver = await createClimbDeliver({ scene, cc, cam, fx, hud, sfx, me, canvas, screen, tip, onScene: (on) => input.setEnabled(!on), onCut: (on) => sky.setClouds(!on), timed: atQ < 0 });
deliver.reset();

// ── 시험·측정
const stats = q.has('stats');
const dbg = stats ? Object.assign(document.createElement('div'), { className: 'cl-dbg' }) : null;
if (dbg) { dbg.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;font:12px monospace;background:rgba(255,255,255,.85);padding:4px 6px;border-radius:6px;white-space:pre;pointer-events:none'; document.body.appendChild(dbg); }
if (q.get('shake') === 'now') { run.zone = 0; run.nextShake = 0.6; run.progress = Math.max(run.progress, 19); }
Object.assign(window, { __climb: { scene, renderer, camera, cc, deliver, get mv() { return mv; }, get run() { return run; }, placeAt } });
if (q.get('edit') === '1') void import('./climbEdit').then((m) => m.startEdit({ scene, camera, canvas, cc, renderer }));

// ── 루프
const clock = new THREE.Timer();
const inp: MoveInput = { x: 0, z: 0, jump: false, grip: false };
let gripWas = false, smoothH = 0, heightSent = 0;
const nextPos = new THREE.Vector3();
renderer.setAnimationLoop((now) => {
  clock.update(now);
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05);
  quality.adapt(raw);
  if (!paused) t += dt;
  // 1) 고양이 동작 → 뼈 → 발판 자리(몸 털기 떨림·귀 눕힘)
  const shaking = run.phase === 'shake', warning = run.phase === 'warn';
  shiver += ((shaking ? 1 : 0) - shiver) * Math.min(1, dt * 8);
  ears += ((warning || shaking ? 1 : 0) - ears) * Math.min(1, dt * 5);
  cc.update(paused ? 0 : dt, t, shiver, ears);
  // 2) 입력 → 조종(고정 단계)
  input.update(dt);
  const s = input.stick(), c = Math.cos(input.yaw), sn = Math.sin(input.yaw);
  inp.x = s.x * c + s.z * sn; inp.z = -s.x * sn + s.z * c; inp.jump = input.jumpHeld(); inp.grip = input.gripHeld();
  if (inp.grip && !gripWas && run.phase !== 'off') sfx.grip();
  gripWas = inp.grip;
  if (!paused) {
    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      prevPos.set(mv.x, mv.y, mv.z);
      if (bot) { const b = bot.input(mv, cc.world, run.progress, DT); inp.x = b.x; inp.z = b.z; inp.jump = b.jump; inp.grip = run.phase !== 'off'; } // 로봇은 조종 단계마다 판단
      mv.load = deliver.load; // 진 간식 무게만큼 점프가 낮아짐
      const e = stepMover(mv, inp, cc.world, DT);
      if (e.jumped) { sfx.jump(inp.jump); squashV += 6; }
      if (e.landed) {
        const k = Math.min(1, e.landSpeed / 16);
        if (e.fell > 0.4 || e.landSpeed > 4) { sfx.land(k); fx.dust(tmp.set(mv.x, mv.y, mv.z), k, e.landOn <= CAP0 ? 0xf6c38a : 0xfff6e3); squashV -= 4 + k * 8; }
        if (e.landOn >= 0) { holds.bump(e.landOn, 0.4 + k); handle(onLand(run, e.landOn)); }
        if (!bounced && e.fell > 3.2 && run.progress >= 1) { // 처음 크게 떨어지면 한 번: 털 방석처럼 퐁
          bounced = true; mv.vy = C.course.firstBounce; mv.ground = NONE; sfx.bounce(); fx.dust(tmp.set(mv.x, mv.y, mv.z), 1, 0xff8fb1);
          tip('떨어져도 괜찮아요 · 털이 푹신해요', 3.5);
        }
      }
      // 몸 털기: 털기 중 발판·몸 위에 있고 꼭 잡기를 안 했으면 튕겨 나감(깃발 방석은 안전)
      if (run.phase === 'shake' && grounded(mv) && mv.ground !== FLOOR && knockable(mv.ground) && !inp.grip) {
        const o = outward(mv.x, mv.y, mv.z);
        mv.vx = o.x * C.shake.knock; mv.vz = o.z * C.shake.knock; mv.vy = C.shake.knockUp; mv.ground = NONE; mv.peak = mv.y;
        sfx.whoosh(); fx.dust(tmp.set(mv.x, mv.y, mv.z), 1, 0xf6c38a);
      }
      handle(tick(run, DT, mv.y, !grounded(mv), holdY, Math.random));
      deliver.step(mv, run);
      curPos.set(mv.x, mv.y, mv.z);
    }
  }
  drawPos.copy(prevPos).lerp(curPos, paused ? 1 : acc / DT);
  // 3) 내 모습: 자리·방향·걷기·찌그러짐(착지 납작, 뛸 때 늘어남)
  me.root.position.copy(drawPos);
  const turn = mv.facing - me.root.rotation.y, d = Math.atan2(Math.sin(turn), Math.cos(turn));
  me.root.rotation.y += d * Math.min(1, dt * 14);
  const hs = Math.hypot(mv.vx, mv.vz);
  me.setWalk(grounded(mv) ? Math.min(2, hs / MV.speed * 1.6) : 0);
  me.setMotion({ vx: mv.vx, vz: mv.vz, facing: me.root.rotation.y });
  squashV += (-squash * 180 - squashV * 13) * dt; squash += squashV * dt;
  const sq = THREE.MathUtils.clamp(squash, -0.3, 0.25);
  me.root.scale.set(MS * (1 - sq * 0.6), MS * (1 + sq), MS * (1 - sq * 0.6));
  me.update(dt);
  if (bot) { const o = outward(drawPos.x, drawPos.y, drawPos.z); input.setYaw(input.yaw + Math.atan2(Math.sin(Math.atan2(o.x, o.z) - input.yaw), Math.cos(Math.atan2(o.x, o.z) - input.yaw)) * Math.min(1, dt * 1.2)); } // 로봇 영상만: 바깥에서 보게
  // 4) 카메라(4~5층은 얼굴에서 멀리)
  setFov(drawPos.y);
  const nextI = deliver.next(run, mv.ground), nh = nextI >= 0 ? cc.world.holds[nextI] : null;
  cam.update(dt, drawPos, input.yaw, input.pitch, input.zoom, cc.world.caps, cc.camCaps, run.layer >= 4 && drawPos.y > 38, nh ? nextPos.set(nh.x, nh.y, nh.z) : null);
  if (intro?.active) intro.update(dt, camera, cam.look);
  // 5) 하늘·발판·효과
  smoothH += (drawPos.y - smoothH) * Math.min(1, dt * 1.5);
  sky.update(camera.position, smoothH, t);
  holds.update(camera.position, nextI, run.reached, run.gifts, t, dt);
  ground.update(drawPos.y);
  deliver.update(paused ? 0 : dt, t, drawPos, me.root.rotation.y, sq, camera.position);
  fx.shadow(drawPos, cc.world);
  if (shaking && Math.random() < dt * 14) { const h = cc.world.holds[Math.min(GOAL, Math.max(0, run.progress + Math.floor(Math.random() * 3) - 1))]; fx.dust(tmp.set(h.x, h.y + 0.3, h.z), 0.6, 0xf6c38a); }
  fx.update(dt);
  sfx.wind(paused ? 0 : Math.min(1, smoothH / TOP_Y) * 0.9 + 0.1);
  // 6) 글자
  const best = Math.max(bestAtStart, curPos.y);
  hud.setHeight(drawPos.y, best, run.layer);
  if (!recordSaid && bestAtStart > 4 && curPos.y > bestAtStart + 0.5 && grounded(mv)) { recordSaid = true; sfx.record(); hud.banner('새 기록!', `${Math.floor(curPos.y)}m`, true); }
  if (grounded(mv) && curPos.y > heightSent + 1) { heightSent = curPos.y; rewardStore.recordClimb({ height: curPos.y }); }
  hud.warn(warning || shaking, shaking ? (inp.grip ? '꼭 잡는 중!' : pc ? 'Shift 꼭 잡기!' : '꼭 잡기!') : pc ? '몸을 털어요 · Shift 꼭 잡기' : '몸을 털어요 · 꼭 잡기!');
  if (tipT > 0) { tipT -= dt; if (tipT <= 0) hud.tip(null); }
  if (tipStep === 0 && run.progress >= 1) { tipStep = 1; setTimeout(() => tip(TIPS[1]), 600); }
  if (dbg) dbg.textContent = `삼각형 ${renderer.info.render.triangles} · 그리기 ${renderer.info.render.calls}\n높이 ${drawPos.y.toFixed(1)} · 발판 ${run.progress} · ${run.layer}층 · 서 있는 곳 ${mv.ground}\n발판 ${holds.tris} · 하늘 ${sky.tris} · 풀밭 ${ground.tris}`;
  renderer.render(scene, camera);
});
