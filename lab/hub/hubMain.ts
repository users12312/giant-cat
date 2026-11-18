// 광장 본체(game.html?hub=1, 설계 docs/광장-설계.md): 들어오면 먼저 서는 곳. 가운데 전국 고양이 · 앞발 앞 오르기 문(주 놀이, 빛 발자국) · 북서 놀이 문(꼬리 뺏기) ·
// 고양이 뒤 잠긴 문(2~5층) · 남 호수 낚시(털실) · 동북동 옷장 가게(openCloset) · 서 기록판. 첫 방문 안내 말풍선(hubTips) · 돌아온 순간(hubGrow). 내 캐릭터는 cat2 + 입은 꾸미기(곡괭이 없음), 돌아다니는 AI 몇. 옛 광산·가게·정장·털 떨구기는 없음.
// 카메라는 사용자가 끌어서(위아래 = 올려다보기, rules.camera.auto 는 그대로 false, 막히면 옆·위로 비켜 섬 hubCam). 놀이 문 → ?game=tail&from=hub · 오르기 문 → ?game=climb&from=hub,
// 돌아오면 이번 몫이 털실 공으로 날아가 고양이가 반김(hubGrow, 3초·누르면 넘김).
// 시험 주소: &stats=1(삼각형·그리기) · &view=gate|fish|closet|board|look|climb(그 자리에서 시작) · &grow=40(꼬리 뺏기 돌아온 장면 흉내) · &cback=1(오르기 돌아온 장면 흉내) · &tips=1(첫 안내 다시)·0(안 보임) · &fishtest=1 · &at=x,z · &yaw= · &hour=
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
import { nationView, addNation, takeBack, onNation } from './hubNation';
import { CAT_C, DAIS_R, GATES, CLOSET, BOARD, FISH_AT, POND, SPAWN, CLIMB_DOOR, constrain, pierAt } from './hubPlace';
import { createHubCam } from './hubCam';
import { createClimbGlow } from './hubGlow';
import { createHubGrow, markClimbLeave, takeClimbBack } from './hubGrow';
import { startHubTips } from './hubTips';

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
const climbBack = back ? null : takeClimbBack() ?? (q.get('cback') ? { before: nationView(), gain: 0, yarn: 0, best: rewardStore.climbRecord().best, newBest: false } : null);
const before = climbBack ? climbBack.before : nationView();
const after = back ? addNation(back.gain) : nationView();
const CAT_R = DAIS_R + 1.1; // 걷기 막힘: 돌 단 아래 칸 바깥
const cat = await createHubCat({ scene, sun, seatY: world.seatY, size: before.size, full: () => quality.fullCat, light: !isPc(), fx });

// ── 나(cat2 + 입은 꾸미기, 곡괭이 없음) · 옷장 가게 마네킹 · AI
const me = createAvatar(HAT[0]) as Cat2Miner;
me.root.scale.setScalar(MS); me.setOutfit('butler'); scene.add(me.root);
if (me.body) { const dress = dressCat2(me, rewardStore.get().equip); rewardStore.on((s) => dress.set(s.equip)); }
const pos = new THREE.Vector3(SPAWN.x, 0, SPAWN.z);
let startYaw = Number(q.get('yaw') ?? 0) || 0, startPitch = isPc() ? 0.06 : 0.12;
if (isPc()) pos.z = SPAWN.z - 1; // PC 가로 화면: 조금 더 가까이(오르기 문 단추가 바로 뜨지 않을 만큼)
const G0 = GATES[0], gFront = (d: number): [number, number] => [G0.x + Math.sin(G0.yaw) * d, G0.z + Math.cos(G0.yaw) * d];
const VIEW: Record<string, [number, number, number, number]> = { // x, z, 카메라 방향, 올려다봄
  gate: [...gFront(7), G0.yaw, 0.2], climb: [CLIMB_DOOR.x, CLIMB_DOOR.z + 2.4, 0, 0.3], fish: [FISH_AT[0].x, FISH_AT[0].z, Math.PI, 0.3], closet: [15, 3.2, -Math.PI / 2, 0.22], board: [-15, 3.2, Math.PI / 2, 0.22], look: [0, 17, 0, -0.14],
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
  { key: 'gate', x: gFront(2.6)[0], z: gFront(2.6)[1], r: R.gate, view: () => ({ label: '들어가기', sub: '꼬리 뺏기' }),
    act() { if (going) return; going = true; sfx.unlock(); sfx.uiTap(0.8); goScene(`/game.html?game=tail&from=hub${q.get('hour') ? `&hour=${encodeURIComponent(q.get('hour')!)}` : ''}`, '꼬리 뺏기', '고양이를 데려오는 중…'); } },
  ...GATES.slice(1).map((g): Spot => ({ key: 'lock' + g.layer, x: g.x + Math.sin(g.yaw) * 2.6, z: g.z + Math.cos(g.yaw) * 2.6, r: R.gate - 0.6,
    view: () => ({ label: '잠김', sub: `${g.layer}층 ${H.layerNames[g.layer - 1]}`, off: true }),
    act: () => toast(`전국 고양이가 ${g.layer}층 ${H.layerNames[g.layer - 1]} 높이까지 자라면 열려요`) })),
  { key: 'closet', x: CLOSET.front.x, z: CLOSET.front.z, r: R.closet, view: () => ({ label: '옷장', sub: '꾸미기' }), act: () => { sfx.unlock(); void openCloset(); } },
  { key: 'board', x: BOARD.front.x, z: BOARD.front.z, r: R.board, view: () => ({ label: '기록판', sub: '보기' }), act: () => { void openHubBoard(nationView()); } },
  { key: 'climb', x: CLIMB_DOOR.x + Math.sin(CLIMB_DOOR.yaw) * 0.4, z: CLIMB_DOOR.z + Math.cos(CLIMB_DOOR.yaw) * 0.4, r: R.climb, view: () => ({ label: '오르기', sub: '거대 고양이', hot: true }),
    act() { if (going) return; going = true; sfx.unlock(); sfx.uiTap(0.8); markClimbLeave(); goScene(`/game.html?game=climb&from=hub${q.get('hour') ? `&hour=${encodeURIComponent(q.get('hour')!)}` : ''}`, '오르기', '고양이 발끝으로 가는 중…'); } },
  ...[-1, 1].map((sd): Spot => ({ key: 'pet' + sd, x: CAT_C.x + Math.sin(sd * 0.62) * (CAT_R + 0.9), z: CAT_C.z + Math.cos(sd * 0.62) * (CAT_R + 0.9), r: R.pet, // 앞발 양옆(앞 가운데는 오르기 문)
    view: () => ({ label: '쓰다듬기', off: petCd > 0 }),
    act() { if (petCd > 0) return; petCd = H.petCd; cat.pet(); me.cheer(); sfx.unlock(); sfx.uiTap(0.5); } })),
];
let near: Spot | null = null;
function act() { if (near) near.act(); else fish.act(); }
const btn = document.getElementById('act') as HTMLButtonElement, chip = document.getElementById('keychip')!, chipT = document.getElementById('keychip-t')!;
const actBtn = createActButton(btn);
const input = createMapInput({ canvas, ui, actBtn: btn, chip, zoom: Number(q.get('zoom') ?? 8), zMin: 3.5, zMax: 40, yaw: startYaw, pitch: startPitch, act, isOre: () => false });

// ── 판이 열렸어요(TODO server: 사람 모으기가 붙기 전까지 흉내 시계. 혼자 판은 문으로 언제든 들어감)
let readyT = (H.matchEvery[0] + Math.random() * (H.matchEvery[1] - H.matchEvery[0])) * 0.5, pingT = 0;

// ── 돌아온 순간(hubGrow): 띠는 자라기 전 값에서 시작 → 털실 공이 나 → 고양이로 → 반김 + 숫자 올라감(3초, 누르면 넘김)
hud.setBand(before);
const tmp2 = new THREE.Vector3();
let growing = !!(back || climbBack); // 돌아온 순간 동안은 서버 값으로 띠를 덮지 않음(끝나면 최신 값으로)
const grow = createHubGrow({ scene, cat, hud, sfx, fx, me: () => tmp2.copy(me.root.position).setY(me.root.position.y + MINER_H * 0.8), screen,
  onEnd: () => { growing = false; hud.setBand(nationView()); } });
onNation((v) => { if (!growing) hud.setBand(v); });
if (back || climbBack) setTimeout(() => {
  const lines: string[] = [];
  if (climbBack) {
    if (climbBack.best > 0) lines.push(`오르기 최고 ${climbBack.best.toFixed(1)}m${climbBack.newBest ? ' · 새 기록!' : ''}`);
    if (climbBack.yarn > 0) lines.push(`털실 +${climbBack.yarn}`);
  }
  grow.play({ before, after, gain: back ? back.gain : climbBack!.gain, lines });
}, 700);
// 첫 방문 안내(한 번만): 오르기 문 · 옷장 · 낚시
let tips: ReturnType<typeof startHubTips> = null;
if (!back && !climbBack && q.get('tips') !== '0' && (!vw || q.get('tips') === '1')) setTimeout(() => {
  const pt = (x: number, y: number, z: number) => { const s = screen(new THREE.Vector3(x, y, z)); return s && s.x > 0 && s.x < innerWidth && s.y > 0 && s.y < innerHeight ? s : null; };
  tips = startHubTips([
    { title: '고양이 발밑 분홍 문으로 가면 거대 고양이를 올라갈 수 있어요', sub: '빛나는 발자국을 따라가요', at: () => pt(CLIMB_DOOR.x, 0.1, CLIMB_DOOR.z + 0.3), lift: 74, side: true }, // '오르기' 팻말 위를 가리킴
    { title: '옷장 가게에서 꾸미기를 골라 입어요', sub: '털실로 사요 · 광장 오른쪽', at: () => pt(CLOSET.at.x, 4.2, CLOSET.at.z) },
    { title: '호수 나루에서 낚시를 하면 털실이 조금 생겨요', sub: '처음 선 곳 뒤쪽(남쪽) 호수', at: () => pt(FISH_AT[0].x, 1.5, FISH_AT[0].z) },
  ], q.get('tips') === '1');
}, 900);
if (q.get('fishtest') === '1') setTimeout(() => fish.act(), 900);

// ── 시험·측정
const dbg = q.has('stats') ? Object.assign(document.createElement('div'), { className: 'hb-dbg' }) : null;
if (dbg) { dbg.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;font:12px monospace;background:rgba(255,255,255,.8);padding:4px 6px;border-radius:6px;white-space:pre;pointer-events:none'; document.body.appendChild(dbg); Object.assign(window, { __hub: { scene, renderer, camera, cat, pos } }); }

// ── 카메라(사용자 시점: 나 뒤 zoom 만큼, 끌어서 위아래 = 올려다보기). 고양이 몸에 막히면 옆·위로 비켜 섬(hubCam)
const cam = createHubCam(camera), glow = createClimbGlow(scene);
const head = new THREE.Vector3(), tmp = new THREE.Vector3();
function placeCamera(dt: number) {
  head.copy(me.root.position).setY(me.root.position.y + MINER_H * 0.9);
  cam.update(dt, head, input.yaw, input.pitch, input.zoom, { x: CAT_C.x, z: CAT_C.z, r: cat.bodyR() * 1.3 + 1.2, top: world.seatY + 1.9 * cat.size * 0.95 } /* 앉은 엉덩이·꼬리가 걷기 막힘 원보다 넓어 카메라는 더 넉넉히 */, null);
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
  placeCamera(dt);
  // 빛(마을과 같은 값): 해·하늘빛 세기는 시간대 기준값 그대로
  hemi.intensity = HEMI_BASE; sun.intensity = SUN_BASE; hemi.groundColor.copy(lookGround.giant);
  cat.slot.afterCamera(camera);
  if (phone && (budT -= dt) <= 0) { // 폰: 지난 프레임 삼각형을 보고 가까이 인원 조절
    budT = LB.step; const tri = renderer.info.render.triangles, n = lod.nearMax;
    if (tri > LB.hi && n > 0) lod.setNearMax(n - 1); else if (tri < LB.lo && n < LB.nearMax) lod.setNearMax(n + 1);
  }
  lod.update(camera.position, camera);
  catTopY = cat.headTop(tmp).y;
  const dg = Math.hypot(pos.x - GATES[0].x, pos.z - GATES[0].z), dc = Math.hypot(pos.x - CLIMB_DOOR.x, pos.z - CLIMB_DOOR.z);
  life.update(dt, catTopY, THREE.MathUtils.clamp(1 - (dg - 3) / 8, 0, 1));
  glow.update(dt, THREE.MathUtils.clamp(1 - (dc - 2) / 8, 0, 1));
  grow.update(dt); tips?.update();
  fx.update(dt, null, [], camera.position);
  fish.update(dt, camera);
  // 판 알림
  if ((readyT -= dt) <= 0) {
    readyT = H.matchEvery[0] + Math.random() * (H.matchEvery[1] - H.matchEvery[0]); pingT = 7;
    if (dg > 9 && !grow.playing && !tips?.open) toast('꼬리 뺏기 판이 열렸어요 · 북서쪽 놀이 문으로!');
  }
  pingT -= dt;
  // 화면 글자: 고양이 띠 · 이름표(가까울수록 또렷)
  const bp = screen(cat.headTop(tmp).setY(catTopY + 1.2)), cp = screen(tmp.set(CAT_C.x, world.seatY + catTopY * 0.4, CAT_C.z));
  const catOn = !!cp && cp.x > -40 && cp.x < innerWidth + 40 && cp.y > -40 && cp.y < innerHeight + 40;
  hud.placeBand(catOn ? bp : null);
  const tagAt = (x: number, y: number, z: number) => screen(tmp.set(x, y, z));
  const fade = (x: number, z: number, a = 9, b = 30) => THREE.MathUtils.clamp(1 - (Math.hypot(pos.x - x, pos.z - z) - a) / (b - a), 0, 1);
  hud.tag('climb', '오르기<small>거대 고양이를 올라가요</small>', 'main', grow.playing ? null : tagAt(CLIMB_DOOR.x, 0.1, CLIMB_DOOR.z + 0.3), THREE.MathUtils.clamp((dc - (R.climb - 1)) / 2, 0, 1)); // 문 앞에 서면 큰 단추가 대신 // 문 밑에 선 팻말처럼(고양이 얼굴을 안 가림)
  hud.tag('gate', '꼬리 뺏기', 'side' + (pingT > 0 ? ' ping' : ''), tagAt(G0.x, 6.6 * G0.s + 1.2, G0.z), Math.max(0.6, fade(G0.x, G0.z, 10, 40)));
  for (const g of GATES.slice(1)) hud.tag('g' + g.layer, `${g.layer}층 ${H.layerNames[g.layer - 1]}<small>잠김</small>`, 'lock', tagAt(g.x, g.lift + 7.1, g.z), fade(g.x, g.z, 6, 18));
  hud.tag('closet', '옷장', '', tagAt(CLOSET.at.x, 6.4, CLOSET.at.z), fade(CLOSET.at.x, CLOSET.at.z, 8, 24));
  hud.tag('board', '기록판', '', tagAt(BOARD.at.x, 4.8, BOARD.at.z), fade(BOARD.at.x, BOARD.at.z, 8, 24));
  FISH_AT.forEach((fa, i) => hud.tag('fish' + i, '낚시', '', tagAt(fa.x, 2.6, fa.z), busy || Math.hypot(pos.x - fa.x, pos.z - fa.z) < 2 ? 0 : fade(fa.x, fa.z, 5, 18)));
  if (dbg) dbg.textContent = `삼각형 ${renderer.info.render.triangles} · 그리기 ${renderer.info.render.calls}\n세상 ${world.tris} · ${world.draws}`;
  renderer.render(scene, camera);
});
