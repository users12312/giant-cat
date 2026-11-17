// 광장 본체(game.html?hub=1, 설계 docs/광장-설계.md): 들어오면 먼저 서는 곳. 가운데 전국 고양이 · 북 놀이 문(1층 꼬리 뺏기, 2~5층 잠김) · 남 호수 낚시(털실) ·
// 동 옷장 가게(openCloset) · 서 기록판. 내 캐릭터는 cat2 + 입은 꾸미기(곡괭이 없음), 돌아다니는 AI 몇. 옛 광산·가게·정장·털 떨구기는 없음.
// 카메라는 사용자가 끌어서(위아래 = 올려다보기, rules.camera.auto 는 그대로 false). 놀이 문 → ?game=tail&from=hub, 판이 끝나면 &back 으로 돌아와 고양이가 자라는 장면.
// 시험 주소: &stats=1(삼각형·그리기) · &view=gate|fish|closet|board|look|climb(그 자리에서 시작) · &grow=40(돌아온 장면 흉내) · &fishtest=1(바로 던지기) · &at=x,z · &yaw= · &hour=
import * as THREE from 'three';
import { createQuality, type Tier } from '../../src/core/quality';
import { enableShadowLayer } from '../../src/cat/catLod';
import { loadAvatar, createAvatar, avatarLodLook, avatarHeight, avatarHandY } from '../../src/miner/avatar';
import { createMinerLod } from '../../src/miner/lod';
import type { Cat2Miner } from '../../src/miner/cat2';
import { dressCat2 } from '../../src/miner/cat2Cos';
import { initDevice, isPc } from '../../src/ui/device';
import { createToasts } from '../../src/ui/toast';
import { createActButton, type ActView } from '../../src/ui/actButton';
import { openCloset } from '../../src/ui/closet';
import { rewardStore } from '../../src/ui/rewardStore';
import { createHubHud } from '../../src/ui/hubHud';
import { openHubBoard } from '../../src/ui/hubBoard';
import { goScene } from '../../src/ui/hubGo';
import { uiSfx } from '../../src/ui/soundBtn';
import { RULES, viewFov } from '../../shared/rules';
import { itemOf, type ItemId } from '../../shared/reward';
import { PIER_DECK_Y } from '../../src/world/town/pond';
import { applyLook, SUN_BASE, HEMI_BASE, lookGround } from '../mapLook';
import { createMapInput, createMover } from '../mapInput';
import { createMapFish } from '../mapFish';
import type { MapFeel } from '../mapFeel';
import { createTailFx } from '../tail/tailFx';
import { buildHubWorld } from './hubWorld';
import { createHubLife } from './hubLife';
import { createHubCat } from './hubCat';
import { createHubNpcs } from './hubNpc';
import { nationView, addNation, takeBack } from './hubNation';
import { CAT_C, DAIS_R, GATES, CLOSET, BOARD, FISH_AT, POND, SPAWN, CLIMB_DOOR, catFace, constrain, pierAt } from './hubPlace';

const q = new URLSearchParams(location.search);
initDevice();
const H = RULES.hub, HAT = RULES.duel.teamHat, MS = 1.4 / 0.35;
await loadAvatar();
const MINER_H = avatarHeight(MS), HAND_Y = avatarHandY(MS);
{ const span = document.querySelector('#load span'), small = document.querySelector('#load small');
  if (span) span.textContent = '광장으로 가는 중…'; if (small) small.textContent = '가운데 고양이를 다 함께 키워요'; }

// ── 화면·빛(마을과 같은 시간대 빛 mapLook)
const canvas = document.getElementById('c') as HTMLCanvasElement;
const quality = createQuality({ pc: isPc(), dpr: devicePixelRatio, force: (['high', 'mid', 'low'] as Tier[]).find((t) => t === q.get('q')) ?? null });
const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true; renderer.setPixelRatio(quality.pixelRatio());
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 400);
const hemi = new THREE.HemisphereLight(0xfff6e8, 0x8a9a6a, 1.5);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true; sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
enableShadowLayer(sun);
scene.add(hemi, sun, sun.target);
applyLook(renderer, scene, hemi, sun, false);
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight;
  camera.fov = 60 * viewFov(camera.aspect) / RULES.view.fovTall; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
quality.onChange((ql) => {
  renderer.setPixelRatio(ql.pixelRatio()); resize();
  if (sun.shadow.mapSize.x !== ql.shadowMapSize) { sun.shadow.mapSize.set(ql.shadowMapSize, ql.shadowMapSize); sun.shadow.map?.dispose(); sun.shadow.map = null; }
});

// ── 세상·생기·효과
const world = buildHubWorld(scene);
const life = createHubLife(scene, { banners: world.deco.banners, bunts: world.deco.bunts, water: world.water, portal: world.portal });
const fx = createTailFx(scene); // 하트·반짝(꼬리 뺏기 효과 묶음에서 하트만 씀)
document.documentElement.style.setProperty('--gc-hud-b', '58px'); // 알림은 털실 칩 바로 아래(고양이 띠 위쪽에 잠깐 겹침)
const ui = document.getElementById('ui')!, toast = createToasts(ui);
const sfx = uiSfx();

// ── 전국 고양이(TODO server: hubNation 흉내 값). 판 끝나고 돌아왔으면 자라기 전 크기로 앉았다가 자람
const back = takeBack() ?? (q.get('grow') ? { gain: Number(q.get('grow')) || 40, win: true } : null);
const before = nationView();
const after = back ? addNation(back.gain) : before;
const CAT_R = DAIS_R + 1.1; // 걷기 막힘: 돌 단 아래 칸 바깥
const cat = await createHubCat({ scene, sun, seatY: world.seatY, size: before.size, full: () => quality.fullCat, light: !isPc(), fx });

// ── 나(cat2 + 입은 꾸미기, 곡괭이 없음) · 옷장 가게 마네킹 · AI
const me = createAvatar(HAT[0]) as Cat2Miner;
me.root.scale.setScalar(MS); me.setOutfit('butler'); scene.add(me.root);
if (me.body) { const dress = dressCat2(me, rewardStore.get().equip); rewardStore.on((s) => dress.set(s.equip)); }
const pos = new THREE.Vector3(SPAWN.x, 0, SPAWN.z);
let startYaw = Number(q.get('yaw') ?? 0) || 0, startPitch = isPc() ? 0.06 : 0.12;
if (isPc()) pos.z = SPAWN.z - 3; // PC 가로 화면: 조금 더 가까이·낮게 서서 고양이가 크게 보이게
const VIEW: Record<string, [number, number, number, number]> = { // x, z, 카메라 방향, 올려다봄
  gate: [0, -15.5, 0, 0.2], climb: [CLIMB_DOOR.x + 2.6, CLIMB_DOOR.z + 9, 0.14, 0.3], fish: [FISH_AT[0].x, FISH_AT[0].z, Math.PI, 0.3], closet: [15, 3.2, -Math.PI / 2, 0.22], board: [-15, 3.2, Math.PI / 2, 0.22], look: [0, 17, 0, -0.14],
};
const vw = VIEW[q.get('view') ?? ''];
if (vw) { pos.set(vw[0], 0, vw[1]); startYaw = vw[2]; startPitch = vw[3]; }
if (q.get('at')) { const [ax, az] = q.get('at')!.split(',').map(Number); pos.set(ax || 0, 0, az || 0); }
me.root.rotation.y = startYaw + Math.PI;
const LB = H.lod, phone = !isPc();
const lod = createMinerLod(scene, avatarLodLook(), q.get('lod') !== '0', { near: 22, nearOut: 25, far: 45, farOut: 41, nearMax: phone ? LB.nearMax : LB.pcNearMax, midMax: 8, hold: 1.5 });
let budT = 0;
const npcs = createHubNpcs(scene, lod, MS, () => CAT_R);
const showcase = createAvatar(HAT[0]) as Cat2Miner; // 옷장 가게 받침 위: 꾸미기 입은 고양이(천천히 돎)
showcase.root.scale.setScalar(MS); showcase.setOutfit('butler'); scene.add(showcase.root); lod.track(showcase, HAT[0]);
showcase.root.position.set(world.mannequin.x, 0.36, world.mannequin.z);
if (showcase.body) { const ok = (id: string) => (itemOf(id) ? (id as ItemId) : null); dressCat2(showcase, { tail: ok('tail_ribbon'), ear: ok('ear_crown'), neck: ok('neck_bell') }); }

// ── 낚시(마을 낚시 mapFish 를 그대로, 자리는 광장 나루 끝 · 보상은 털실 rewardStore.recordFish)
const hud = createHubHud(document.getElementById('hud')!, ui);
const screen = (p: THREE.Vector3) => { const v = p.clone().project(camera); return v.z > 1 ? null : { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; };
let capSaid = false;
const feel = { gain(p: THREE.Vector3, got: number) { const s = screen(p); if (s && got > 0) hud.float(`+${got} 털실`, s); } } as unknown as MapFeel;
const mover = createMover(me.root);
const fish = createMapFish({ scene, ui, me, pos, st: { coins: 0, snacks: 0, fur: 0, pick: 1 }, feel, minerH: MINER_H, handY: HAND_Y, toast,
  face: (y) => mover.face(y), toMiner: () => {}, online: () => null, spots: FISH_AT, pondX: POND.x,
  onCatch: (k) => { const r = rewardStore.recordFish(k); if (r.gained === 0 && !capSaid) { capSaid = true; toast(`오늘 낚시 털실은 다 받았어요(${r.cap})`); } return r.gained; } });

// ── 행동 자리(가까우면 큰 단추·PC 칩): 놀이 문 · 잠긴 문 · 옷장 · 기록판 · 고양이 쓰다듬기 · (낚시는 mapFish 가)
interface Spot { key: string; x: number; z: number; r: number; view(): ActView; act(): void }
let petCd = 0, going = false;
const R = H.reach;
const spots: Spot[] = [
  { key: 'gate', x: GATES[0].x, z: GATES[0].z + 2.6, r: R.gate, view: () => ({ label: '들어가기', sub: '꼬리 뺏기' }),
    act() { if (going) return; going = true; sfx.unlock(); sfx.uiTap(0.8); goScene(`/game.html?game=tail&from=hub${q.get('hour') ? `&hour=${encodeURIComponent(q.get('hour')!)}` : ''}`, '꼬리 뺏기', '고양이를 데려오는 중…'); } },
  ...GATES.slice(1).map((g): Spot => ({ key: 'lock' + g.layer, x: g.x + Math.sin(g.yaw) * 2.6, z: g.z + Math.cos(g.yaw) * 2.6, r: R.gate - 0.6,
    view: () => ({ label: '잠김', sub: `${g.layer}층 ${H.layerNames[g.layer - 1]}`, off: true }),
    act: () => toast(`전국 고양이가 ${g.layer}층 ${H.layerNames[g.layer - 1]} 높이까지 자라면 열려요`) })),
  { key: 'closet', x: CLOSET.front.x, z: CLOSET.front.z, r: R.closet, view: () => ({ label: '옷장', sub: '꾸미기' }), act: () => { sfx.unlock(); void openCloset(); } },
  { key: 'board', x: BOARD.front.x, z: BOARD.front.z, r: R.board, view: () => ({ label: '기록판', sub: '보기' }), act: () => { void openHubBoard(nationView()); } },
  { key: 'climb', x: CLIMB_DOOR.x + Math.sin(CLIMB_DOOR.yaw) * 1.8, z: CLIMB_DOOR.z + Math.cos(CLIMB_DOOR.yaw) * 1.8, r: R.gate - 0.8, view: () => ({ label: '오르기', sub: '거대 고양이' }),
    act() { if (going) return; going = true; sfx.unlock(); sfx.uiTap(0.8); goScene(`/game.html?game=climb&from=hub${q.get('hour') ? `&hour=${encodeURIComponent(q.get('hour')!)}` : ''}`, '오르기', '고양이 발끝으로 가는 중…'); } },
  { key: 'pet', x: 0, z: 0, r: R.pet, view: () => ({ label: '쓰다듬기', off: petCd > 0 }),
    act() { if (petCd > 0) return; petCd = H.petCd; cat.pet(); me.cheer(); sfx.unlock(); sfx.uiTap(0.5); } },
];
let near: Spot | null = null;
function act() { if (near) near.act(); else fish.act(); }
const btn = document.getElementById('act') as HTMLButtonElement, chip = document.getElementById('keychip')!, chipT = document.getElementById('keychip-t')!;
const actBtn = createActButton(btn);
const input = createMapInput({ canvas, ui, actBtn: btn, chip, zoom: Number(q.get('zoom') ?? 8), zMin: 3.5, zMax: 40, yaw: startYaw, pitch: startPitch, act, isOre: () => false });

// ── 판이 열렸어요(TODO server: 사람 모으기가 붙기 전까지 흉내 시계. 혼자 판은 문으로 언제든 들어감)
let readyT = (H.matchEvery[0] + Math.random() * (H.matchEvery[1] - H.matchEvery[0])) * 0.5, pingT = 0;

// ── 돌아온 장면: 띠는 자라기 전 값에서 시작 → 잠깐 뒤 고양이 자람 + 숫자 올라감
hud.setBand(before);
if (back) setTimeout(() => {
  cat.grow(after.size);
  setTimeout(() => {
    hud.growBand(before, after); toast(`전국 고양이가 +${Math.round(back.gain)} 자랐어요!`, 'hot');
    const s = screen(cat.headTop(new THREE.Vector3())); if (s) hud.float(`+${Math.round(back.gain)}`, { x: s.x, y: Math.max(260, s.y) }, true);
  }, 1500);
}, 1200);
if (q.get('fishtest') === '1') setTimeout(() => fish.act(), 900);

// ── 시험·측정
const dbg = q.has('stats') ? Object.assign(document.createElement('div'), { className: 'hb-dbg' }) : null;
if (dbg) { dbg.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;font:12px monospace;background:rgba(255,255,255,.8);padding:4px 6px;border-radius:6px;white-space:pre;pointer-events:none'; document.body.appendChild(dbg); Object.assign(window, { __hub: { scene, renderer, camera, cat, pos } }); }

// ── 카메라(사용자 시점: 나 뒤 zoom 만큼, 끌어서 위아래 = 올려다보기). 고양이 몸·숲 밖으로는 안 나감
const P0 = Math.atan(0.32), LOOK_UP = 14;
const camPos = new THREE.Vector3(), head = new THREE.Vector3(), tmp = new THREE.Vector3();
function placeCamera() {
  const yaw = input.yaw, ax = -Math.sin(yaw), az = -Math.cos(yaw), dist = input.zoom, pitch = input.pitch;
  const back = dist * Math.cos(pitch) / Math.cos(P0), up = dist * Math.sin(pitch) / Math.cos(P0);
  head.copy(me.root.position).setY(me.root.position.y + MINER_H * 0.9);
  camPos.set(head.x - ax * back, Math.max(head.y - 0.7, head.y + 0.9 + up), head.z - az * back);
  // 고양이 몸 안으로 안 들어감: 나 → 카메라 선이 몸 원기둥에 닿으면 그 앞(나 쪽)으로 당김(나는 늘 몸 밖에 있음)
  const cr = cat.bodyR() + 1.0, hx = head.x - CAT_C.x, hz = head.z - CAT_C.z, vx = camPos.x - head.x, vz = camPos.z - head.z;
  const a2 = vx * vx + vz * vz, b2 = 2 * (hx * vx + hz * vz), c2 = hx * hx + hz * hz - cr * cr, disc = b2 * b2 - 4 * a2 * c2;
  if (a2 > 1e-6 && disc > 0 && camPos.y < world.seatY + 1.9 * cat.size * 0.95) {
    const t0 = (-b2 - Math.sqrt(disc)) / (2 * a2);
    if (t0 > 0 && t0 < 1) {
      const t = Math.max(0.3, t0 - 0.05); // 나에게 당김(높이도 같은 비율 → 내려다보는 각은 그대로)
      camPos.x = head.x + vx * t; camPos.z = head.z + vz * t; camPos.y = head.y + (camPos.y - head.y) * Math.max(t, 0.55);
    }
  }
  const L = Math.hypot(camPos.x, camPos.z); if (L > 33) { camPos.x *= 33 / L; camPos.z *= 33 / L; }
  camera.position.copy(camPos).addScaledVector(fx.shake, RULES.camera.shakeMul);
  camera.lookAt(head.x + ax * 4, head.y + 0.6 + Math.max(0, P0 - pitch) * LOOK_UP, head.z + az * 4);
}

// ── 루프
const clock = new THREE.Clock();
let catTopY = 12;
renderer.setAnimationLoop(() => {
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05);
  quality.adapt(raw);
  // 이동(카메라 방향 기준)
  const { x: mx, z: mz } = input.stick(), ml = Math.hypot(mx, mz), run = input.stickRun();
  const k = ml > 0.01 ? Math.min(ml, 1) / ml : 0, c = Math.cos(input.yaw), s = Math.sin(input.yaw);
  const busy = fish.fishing();
  mover.step(dt, pos, busy ? 0 : (mx * c + mz * s) * k, busy ? 0 : (-mx * s + mz * c) * k, H.moveSpeed * (run ? H.runMul : 1));
  constrain(pos, 0.45, CAT_R);
  me.root.position.set(pos.x, pierAt(pos.x, pos.z) ? PIER_DECK_Y : 0, pos.z);
  me.setWalk(ml > 0.01 && !busy ? (run ? 2.0 : 1.4) * Math.min(ml, 1) : 0);
  me.update(dt);
  // 가까운 행동 자리(고양이 쓰다듬기는 지금 얼굴 앞)
  const f = catFace(cat.size); spots[spots.length - 1].x = f.x; spots[spots.length - 1].z = f.z + 1.2;
  const prev = near; near = null; let best = 1e9;
  for (const sp of spots) { const d = Math.hypot(pos.x - sp.x, pos.z - sp.z) - (sp === prev ? 0.6 : 0); if (d < sp.r && d < best) { best = d; near = sp; } }
  if (fish.fishing()) near = null;
  const v = near ? near.view() : fish.view();
  actBtn.set(v);
  const lb = v?.label ?? ''; if (chipT.textContent !== lb) { chipT.textContent = lb; chip.classList.toggle('on', lb !== ''); } chip.classList.toggle('hot', !!v?.hot);
  petCd = Math.max(0, petCd - dt);
  // 고양이·AI·마네킹
  cat.update(dt, me.root.position, MINER_H, camera.position);
  npcs.update(dt, me.root.position);
  showcase.root.rotation.y += dt * 0.5; showcase.update(dt);
  input.update(dt);
  placeCamera();
  // 빛(마을과 같은 값): 해·하늘빛 세기는 시간대 기준값 그대로
  hemi.intensity = HEMI_BASE; sun.intensity = SUN_BASE; hemi.groundColor.copy(lookGround.giant);
  cat.slot.afterCamera(camera);
  if (phone && (budT -= dt) <= 0) { // 폰: 지난 프레임 삼각형을 보고 가까이 인원 조절
    budT = LB.step; const tri = renderer.info.render.triangles, n = lod.nearMax;
    if (tri > LB.hi && n > 0) lod.setNearMax(n - 1); else if (tri < LB.lo && n < LB.nearMax) lod.setNearMax(n + 1);
  }
  lod.update(camera.position, camera);
  catTopY = cat.headTop(tmp).y;
  const dg = Math.hypot(pos.x - GATES[0].x, pos.z - GATES[0].z);
  life.update(dt, catTopY, THREE.MathUtils.clamp(1 - (dg - 3) / 8, 0, 1));
  fx.update(dt, null, [], camera.position);
  fish.update(dt, camera);
  // 판 알림
  if ((readyT -= dt) <= 0) {
    readyT = H.matchEvery[0] + Math.random() * (H.matchEvery[1] - H.matchEvery[0]); pingT = 7;
    if (dg > 9) toast('꼬리 뺏기 판이 열렸어요 · 북쪽 놀이 문으로!', 'hot');
  }
  pingT -= dt;
  // 화면 글자: 고양이 띠 · 이름표(가까울수록 또렷)
  const bp = screen(cat.headTop(tmp).setY(catTopY + 1.2)), cp = screen(tmp.set(CAT_C.x, world.seatY + catTopY * 0.4, CAT_C.z));
  const catOn = !!cp && cp.x > -40 && cp.x < innerWidth + 40 && cp.y > -40 && cp.y < innerHeight + 40;
  hud.placeBand(catOn ? bp : null);
  // 놀이 문이 고양이 몸에 가려졌나(화면에서 고양이 몸 폭 안 + 고양이보다 멂) → 이름표 대신 띠 아래 한 줄
  const gp = screen(tmp.set(GATES[0].x, 4, GATES[0].z));
  const camGate = camera.position.distanceTo(tmp), camCat = Math.hypot(camera.position.x - CAT_C.x, camera.position.z - CAT_C.z);
  const halfPx = cp ? (cat.bodyR() * 0.75 / Math.max(1, camCat)) * (innerHeight / 2) / Math.tan((camera.fov * Math.PI) / 360) : 0;
  const hidden = !!gp && !!cp && catOn && camGate > camCat && Math.abs(gp.x - cp.x) < halfPx;
  hud.hint(hidden ? '고양이 뒤 놀이 문 · 꼬리 뺏기' : null, pingT > 0);
  const tagAt = (x: number, y: number, z: number) => screen(tmp.set(x, y, z));
  const fade = (x: number, z: number, a = 9, b = 30) => THREE.MathUtils.clamp(1 - (Math.hypot(pos.x - x, pos.z - z) - a) / (b - a), 0, 1);
  hud.tag('gate', '놀이 문 · 꼬리 뺏기', 'go' + (pingT > 0 ? ' ping' : ''), hidden ? null : tagAt(GATES[0].x, 8.4, GATES[0].z), Math.max(0.55, fade(GATES[0].x, GATES[0].z, 10, 40)));
  for (const g of GATES.slice(1)) hud.tag('g' + g.layer, `${g.layer}층 ${H.layerNames[g.layer - 1]}<small>잠김</small>`, 'lock', tagAt(g.x, g.lift + 7.1, g.z), fade(g.x, g.z, 6, 18));
  hud.tag('closet', '옷장', '', tagAt(CLOSET.at.x, 6.4, CLOSET.at.z), fade(CLOSET.at.x, CLOSET.at.z, 8, 24));
  hud.tag('climb', '오르기 문', 'go', tagAt(CLIMB_DOOR.x, 4.6, CLIMB_DOOR.z), fade(CLIMB_DOOR.x, CLIMB_DOOR.z, 6, 22));
  hud.tag('board', '기록판', '', tagAt(BOARD.at.x, 4.8, BOARD.at.z), fade(BOARD.at.x, BOARD.at.z, 8, 24));
  FISH_AT.forEach((fa, i) => hud.tag('fish' + i, '낚시', '', tagAt(fa.x, 2.6, fa.z), busy || Math.hypot(pos.x - fa.x, pos.z - fa.z) < 2 ? 0 : fade(fa.x, fa.z, 5, 18)));
  if (dbg) dbg.textContent = `삼각형 ${renderer.info.render.triangles} · 그리기 ${renderer.info.render.calls}\n세상 ${world.tris} · ${world.draws}`;
  renderer.render(scene, camera);
});
