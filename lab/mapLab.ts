// 맵 틀 시험장: 캐기 → 진상품 사기 → 냥님께 조공(뿌리기) → 털 줍기 → 곡괭이 강화.
// PC: WASD/방향키 이동(Shift 달리기, 폰은 '달리기' 단추 — mapRun.ts), F·스페이스 = 행동(광석은 누르고 있으면 계속 캐기), 광석 앞 마우스 왼쪽 누르기 = 캐기, 마우스 끌기 = 시점, 휠 = 확대·축소 (PC/폰 판단은 src/ui/device.ts, ?device=pc|touch 로 고정).  폰: 왼쪽 엄지 조이스틱, 오른쪽 아래 행동 단추(광석은 꾹 누르면 계속), 두 손가락 = 확대·축소. 입력 코드는 mapInput.ts, 타격 반응은 mapFeel.ts.
// 주소: /lab/map.html?npc=30&boost=20 (boost = 조공 효과 배율, 성장 확인용) · at=x,z (시작 자리) · spot=mine (광산 입구 앞에서 시작)
//   size=12 (처음부터 그 크기. 12 이상이면 바로 왕냥) · evolve=1 (크기 11.5 에서 시작해 몇 초 뒤 자동으로 먹이를 줘서 진화 장면)
//   pick=1~10 (곡괭이 단계로 시작, 머리 색 확인용) · cam=top (예전 위에서 내려다보기) · zoom=거리 · yaw=시점
// 카메라(후퇴)는 mapCamera.ts, 털은 mapFur.ts, 깃발 밀어내기는 mapFlags.ts, 감정 표현(😊 단추·숫자키 1~8)은 mapEmote.ts. 곡괭이 숫자는 shared/rules.ts pickaxe.
// ?online=1 : 서버(src/net, 주소는 VITE_SERVER)와 연결. NPC 를 끄고 다른 사람을 광부로 보여 주며, 지갑·광석·털·냥님 크기는 서버 값이다(mapOnline.ts).
//   &room=r3 (친구 방) · &newid=1 (저장된 신분증 버리고 새로 받기). 온라인에서는 npc·size·evolve·at·spot 설정은 무시된다. ?online 이 없으면 혼자 시험 모드.
// 처음 30초 안내는 mapGuide.ts (guide=1 다시 보기 · guide=0 끄기), 🏆 명예의 전당은 mapHall.ts, 하루 무늬는 mapCoat.ts (day=2026-11-06 날짜 바꾸기 · coatKing=1 왕냥에도 입히기 시험).
// 옷(집사 옷장에서 정장 입기 · 광산에선 광부복 · 조공은 정장만)은 mapOutfit.ts.
import { veinMulOf } from '../shared/vein';
import * as THREE from 'three';
import { Cat, CatAction } from '../src/cat/cat';
import { createCatLod, CatLod, enableShadowLayer } from '../src/cat/catLod';
import { createQuality, type Tier } from '../src/core/quality';
import { lookOfSize, allowedActions, isAllowed, MODEL_URL, LOD_URL, CatModel, KING_STAGE } from '../src/cat/stages';
import { createEvolution } from './mapEvolve';
import { createMiner } from '../src/miner/miner';
import { createMinerLod } from '../src/miner/lod';
import { initDevice, isPc } from '../src/ui/device';
import { newGrowthState, applyFood, currentSize, massFromSize, GROWTH } from '../shared/growth';
import { RULES, pickaxeSpec, catBodyRadius, viewFov } from '../shared/rules';
import { createToasts } from '../src/ui/toast';
import { createMapShop } from './mapShop';
import { createMapPanel } from './mapPanel';
import { buildWorld, fadeSigns, MAP, K, oreHp, Zone } from './mapWorld';
import { createNpcs, pushOut, groundY } from './mapNpc';
import { createCameraRig, CAM_ZOOM0 } from './mapCamera';
import { createFurSet } from './mapFur';
import { updateFlags } from './mapFlags';
import { createMapEmotes } from './mapEmote';
import { createOnline, Online, LabStats } from './mapOnline';
import { createMapGuide } from './mapGuide';
import { createMapOutfit } from './mapOutfit';
import { createMapRun } from './mapRun';
import { createMapInput, createMover } from './mapInput';
import { createMapFeel } from './mapFeel';
import { createMapVein } from './mapVein'; // 반짝 광맥 빛기둥·깜빡임·알림
import { createMapFever } from './mapFever'; // 신바람 막대
import { oreGain, oreRespawnSec } from '../shared/vein';
import { createTrain } from './mapTrain';
import { createMapHall } from './mapHall';
import { createDayCoat } from './mapCoat';
import { createRoundBar } from '../src/ui/roundBar';
import { createGiant, catCenter, headZ } from './mapGiant'; // 거대 냥님: 자리·밥그릇·흔들림
import { createGiantCam } from './mapGiantCam';
import { createSky } from './mapSky';
import { createShadowFit } from './mapShadow';
import { createCatVoice } from './mapCatVoice'; // 냥님 야옹·그르릉·골골
import { applyLook, SUN_BASE, HEMI_BASE, lookGround } from './mapLook';

const q = new URLSearchParams(location.search);
initDevice(); // PC·폰 판단(body 에 pc/touch). ?device=pc|touch 로 고정 가능
const toast = createToasts(document.getElementById('ui')!); // 알림: 위 가운데 크림색 말풍선, 최대 3개(src/ui/toast.ts)
const ONLINE = q.get('online') === '1';
const BOOST = Number(q.get('boost') ?? 1);
const T = RULES.town; // 게임 숫자(값·가격·거리)는 shared/rules.ts town 에서 읽는다
const CAT_LEN = T.catLength; // 1배 = 사람만 한 고양이(몸길이 m)
const MINER_H = 1.4, MS = MINER_H / 0.35; // 이동 속도는 루프에서 T.moveSpeed(달리면 × T.runMul)

// ── 화면
const canvas = document.getElementById('c') as HTMLCanvasElement;
// 화질 등급(src/core/quality.ts): PC high · 폰 mid 로 시작해 느리면 픽셀 비율 → 등급 순으로 내린다. ?q=high|mid|low 로 고정
const quality = createQuality({ pc: isPc(), dpr: devicePixelRatio, force: (['high', 'mid', 'low'] as Tier[]).find((t) => t === q.get('q')) ?? null });
const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.setPixelRatio(quality.pixelRatio());
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe3f2);
if (q.has('clean')) document.body.classList.add('clean'); // 참고 도안용: 글자판 빼고 안개 없이
const camera = new THREE.PerspectiveCamera(q.get('cam') === 'top' ? 45 : 60, 1, 0.5, 400);
const hemi = new THREE.HemisphereLight(0xfff6e8, 0x8a9a6a, 1.5);
scene.add(hemi);
const HEMI_G0 = lookGround.base, HEMI_G1 = lookGround.giant; // 땅 반사빛: 시간대마다 mapLook 이 값을 바꾼다
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true; sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
enableShadowLayer(sun); // 고화질 냥님이 보일 때 가벼운 냥님은 그림자 판에만 그린다(catLod.ts)
scene.add(sun, sun.target);
const shadowFit = createShadowFit(sun); // 그림자 판은 냥님 몸에 맞춘다(mapShadow.ts)
applyLook(renderer, scene, hemi, sun, q.has('clean')); // 황금빛 오후 분위기(톤매핑·빛·안개)
// 가로로 넓은 화면일수록 세로 시야각을 줄여 냥님이 작아 보이지 않게(shared/rules.ts view). 거대 카메라(mapGiantCam)가 시야각을 바꾸면 그 값을 기준으로 삼는다
let fovBase = camera.fov, fovSet = camera.fov;
function applyView() {
  if (Math.abs(camera.fov - fovSet) > 0.01) fovBase = camera.fov; // 남이 바꿨다 → 그 값이 새 기준
  const f = q.get('cam') === 'top' ? fovBase : fovBase * viewFov(camera.aspect) / RULES.view.fovTall;
  if (Math.abs(camera.fov - f) > 0.001) { camera.fov = f; camera.updateProjectionMatrix(); }
  fovSet = camera.fov;
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); applyView(); }
addEventListener('resize', resize); resize();
quality.onChange((ql) => { // 느려서 화질을 내림: 픽셀 비율 · 그림자 판 크기
  renderer.setPixelRatio(ql.pixelRatio()); resize();
  if (sun.shadow.mapSize.x !== ql.shadowMapSize) { sun.shadow.mapSize.set(ql.shadowMapSize, ql.shadowMapSize); sun.shadow.map?.dispose(); sun.shadow.map = null; }
});

const { zones, blockers, area, flags } = buildWorld(scene);
if (q.has('stats')) Object.assign(window, { __dbg: { scene, renderer, sun, camera, get lod() { return minerLod; }, get npcs() { return npcs.list(); }, get trainNow() { return train.now(); } } }); // 시험: 삼각형 분해 측정용 · NPC 자리·기차 시계(tools/train-npc.mjs)
// 마을 장면(굴 깊이 들어가면 끔) · 굴 안쪽 모양(굴에서 멀면 끔): 안 보이는 것은 그리지 않아 삼각형을 아낀다
const townObjs = scene.children.filter((c) => !(c as THREE.Light).isLight && c !== sun.target && c !== area.mine.group);
const mineInner = area.mine.group.getObjectByName('mine-inner')!;
const catZone = zones.find((z) => z.kind === 'cat')!;

// ── 냥님 (청년냥·왕냥 두 모델). 처음엔 지금 단계 모델만 불러오고, 왕냥은 첫 화면이 뜬 뒤 뒤에서 불러온다
const evolveTest = !ONLINE && q.get('evolve') === '1';
const first = null as { size: number; mass: number; stage: number; day: string } | null; // 팀 대결: 전국 냥님이 없으니 1배로 시작하고 접속하면 우리 팀 냥님 크기로 바뀜
const startSize = first ? first.size : Number(q.get('size') ?? (q.get('sky') === '1' ? 149 : evolveTest ? 11.5 : 1)) || 1; // ?sky=1: 149배에서 시작해 몇 초 뒤 하늘 뚫기
let growth = newGrowthState();
if (first) growth = { mass: first.mass, stageIndex: first.stage };
else if (startSize > 1) growth = applyFood(growth, massFromSize(startSize) - GROWTH.M0); // 시험용: 처음부터 이 크기
let shownSize = startSize;
let curModel: CatModel = lookOfSize(shownSize, growth.stageIndex).model;
const loadCat = (m: CatModel) => createCatLod({ lodUrl: LOD_URL[m], url: MODEL_URL[m], length: CAT_LEN, full: quality.fullCat }); // 느린 폰(low)은 고화질을 받지 않음
const dayCoat = createDayCoat(q.get('day'), q.get('coatKing') !== '0'); // 하루 무늬(mapCoat.ts). 온라인이면 서버 날짜를 따라감
if (first) dayCoat.setServerDay(first.day);
let cat: CatLod = await loadCat(curModel); // 가벼운 모델로 먼저 뜨고 고화질은 뒤에서(catLod.ts)
dayCoat.add(cat, curModel === 'king');
let kingCat: CatLod | null = null; // 뒤에서 불러온 왕냥 (청년냥으로 시작했을 때만)
const evo = createEvolution(scene);
let evolveT = evolveTest ? 3.5 : -1; // ?evolve=1: 이 초가 지나면 자동으로 먹이를 한 번 준다
const CAT_Y = 1.7 * K; // 방석 윗면
const giant = createGiant(scene, q.get('shake') !== '0'); giant.update(shownSize, 0, 0, 'idle');
const gcam = createGiantCam(), sky = createSky(scene, startSize, q.get('sky') === '1');
let skyT = q.get('sky') === '1' && !ONLINE ? 3 : -1;
cat.root.position.copy(catCenter).setY(CAT_Y);
scene.add(cat.root);
const cushion = scene.getObjectByName('cushion')!;
const EAT_TEST = q.get('eat') === '1';
let hideCave = false, eatTimer = 0, idleTimer = 6, fullOn = false;

// ── 나
const me = createMiner(0xf0b030);
me.root.scale.setScalar(MS);
const pos = MAP.spawn.clone();
const SPOT_MINE = q.get('spot') === 'mine'; // 광산 입구 바로 앞에서 입구를 보며 시작
if (q.get('at')) { const [ax, az] = q.get('at')!.split(',').map(Number); pos.set(ax, 0, az); }
else if (SPOT_MINE) { const w = area.toWorld(0, 5); pos.set(w.x, 0, w.z); }
scene.add(me.root);
me.root.rotation.y = SPOT_MINE ? -Math.PI / 2 : Math.PI; // 처음엔 냥님 쪽(북쪽)을 봄. 광산 시작이면 서쪽(입구)
const st: LabStats = { coins: 0, snacks: 0, fur: 0, pick: THREE.MathUtils.clamp(Math.floor(Number(q.get('pick') ?? 1)) || 1, 1, RULES.pickaxe.maxLevel) };
me.setPickTier(pickaxeSpec(st.pick).headTier);
const furs = createFurSet(scene, area);

// ── 날아가는 먹이·털
const snackGeo = new THREE.CapsuleGeometry(0.12, 0.35, 4, 8);
const snackMat = new THREE.MeshStandardMaterial({ color: 0xff9a3c, roughness: 0.5 });
interface Fly { m: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; mine: boolean; food?: number }
const flies: Fly[] = [];
function mouth() { if (giant.bowlMode) return giant.bowlPos.clone().setY(giant.bowlPos.y + 0.6 * giant.bowlR); const L = CAT_LEN * shownSize; return new THREE.Vector3(catCenter.x, CAT_Y + L * 0.42, catCenter.z + L * 0.42); }
/** food 를 주면 그 양만큼 먹임(시험용). 없으면 츄르 1개 몫 */
function throwSnack(from: THREE.Vector3, mine: boolean, food?: number) {
  const m = new THREE.Mesh(snackGeo, snackMat); scene.add(m);
  const to = mouth().add(new THREE.Vector3((Math.random() - 0.5) * (giant.bowlMode ? giant.bowlR * 0.8 : 0.6 * shownSize), 0, (Math.random() - 0.5) * (giant.bowlMode ? giant.bowlR * 0.8 : 0.4 * shownSize)));
  flies.push({ m, from: from.clone().setY(from.y + 1.4), to, t: 0, dur: 0.55 + Math.random() * 0.25, mine, food });
}
/** 털 n 개 떨어뜨림 (덩어리 크기는 냥님 크기에 따라) */
const dropFur = (n: number) => furs.drop(n, CAT_LEN * shownSize, shownSize);
if (q.get("furtest")) dropFur(Number(q.get("furtest"))); // 시험: 시작할 때 털 n 개 떨어뜨리기 (?furtest=12)

// ── 감정 표현 (😊 단추·숫자키 1~8·말풍선: mapEmote.ts). 온라인이면 고른 감정을 서버에도 보낸다
let online: Online | null = null;
const emotes = createMapEmotes(scene, document.getElementById('ui')!, document.getElementById('act')!, me.root, MINER_H,
  ONLINE ? (id) => online?.emote(id) : undefined);
// 옷(mapOutfit.ts): 집사 옷장에서 정장 입기, 광산에 가면 광부복. 조공은 정장만
const outfit = createMapOutfit({ scene, ui: document.getElementById('ui')!, me, minerH: MINER_H, pos, area, zones, online: () => online, toast,
  guideTarget: () => guide?.target ?? null });
// 사기·조공·곡괭이(mapShop.ts): 기본 행동과 행동 카드 단추가 같이 쓴다. 온라인이면 서버에 보내기만
const shop = createMapShop({ st, me, pos, online: () => online, toast, throwSnack, suit: () => outfit.wear() === 'butler', needSuit: () => outfit.needSuit() });

// 기차(mapTrain.ts): 시계로만 움직임. 온라인은 서버 시각에 맞춘 시계. 혼자 시험: ?train=now 는 곧 출발, ?train=33 은 주기 안 33초부터(시계를 당김)
const trainQ = q.get('train'), trainT = trainQ === 'now' ? 0 : Number(trainQ);
const trainShift = !ONLINE && trainQ !== null && Number.isFinite(trainT) ? trainT * 1000 - (Date.now() % (RULES.train.periodSec * 1000)) : 0;
const train = createTrain(scene, renderer, () => Date.now() + trainShift + (online?.clockOffset() ?? 0));
const minerLod = createMinerLod(scene, q.get('lod') !== '0'); // 남의 광부는 거리별로 단순하게(그림자는 모두 한꺼번에)
// ── NPC (온라인에서는 끄고, 진짜 사람들이 대신한다)
const npcs = createNpcs(scene, ONLINE ? 0 : Number(q.get('npc') ?? 24), zones, MS, (p) => throwSnack(p, false), area, emotes.say, minerLod);

// ── 타격 반응(mapFeel.ts): 소리·진동·화면 떨림·떠오르는 '+N'. 온라인은 서버 메시지로 같은 함수를 부른다
const feel = createMapFeel(document.getElementById('ui')!, area);
const voice = createCatVoice();
const vein = createMapVein({ scene, zones, area, toast, online: ONLINE, onChange: (i) => npcs.setVein(i) }); // 온라인은 서버가 알린 광석
const fever = createMapFever(document.getElementById('ui')!, ONLINE);
// ── 온라인 연결 (?online=1)
const roundBar = createRoundBar(document.body, (v) => online?.ready(v));
let myFed = 0;
if (ONLINE) {
  online = createOnline({
    scene, zones, area, furs, me, pos, st, minerScale: MS, lod: minerLod,
    room: q.get('room') ?? undefined, newId: q.has('newid'),
    say: emotes.say, toast, throwSnack, catSize: () => shownSize, outfit, feel, vein, fever,
    onCat: (v) => { growth = { mass: v.mass, stageIndex: v.stage }; if (v.day) dayCoat.setServerDay(v.day); roundBar.setSizes(v.size, v.rivalSize ?? v.size); }, // 냥님 크기는 서버 값(아래 루프가 currentSize(growth) 로 따라감), 무늬는 서버 날짜
    onRound: (r, off) => { roundBar.setRound(r, off); if (r.phase !== 'play') vein.clear(); if (r.phase === 'count') { shownSize = currentSize(growth); myFed = 0; fever.reset(); } }, // 새 판 시작이면 냥님이 바로 1배로, 신바람도 처음부터
    onMyFed: (n) => roundBar.setMyFed(myFed += n), // 이번 판에 내가 바친 츄르(결과 카드)
  });
}

// ── 입력(mapInput.ts): 키보드·마우스·터치·휠. 카메라 기본은 캐릭터 뒤 가까이, ?cam=top 이면 예전 위에서 내려다보기
const runIn = createMapRun(document.getElementById('ui')!); // 달리기: PC Shift · 폰 '달리기' 단추(mapRun.ts)
const TOP = q.get('cam') === 'top';
const camRig = createCameraRig();
const btn = document.getElementById('act') as HTMLButtonElement; // 폰 큰 행동 단추
const chip = document.getElementById('keychip')!, chipText = document.getElementById('keychip-t')!; // PC 'F 캐기' 칩(광석 앞에서만)
let chipLabel = '';
// zoom = 사용자가 바꾼 확대 값(냥님 곁에서는 mapCamera 후퇴 배율이 곱해짐), yaw = 카메라 방향(0 = 북쪽 냥님 쪽, π/2 = 서쪽 광산 쪽)
const input = createMapInput({ canvas, ui: document.getElementById('ui')!, actBtn: btn, chip,
  zoom: Number(q.get('zoom') ?? (TOP ? 46 : CAM_ZOOM0)), zMin: TOP ? 12 : 3.5, zMax: TOP ? 400 : 40,
  yaw: Number(q.get('yaw') ?? (SPOT_MINE ? Math.PI / 2 : 0)), act: () => act(), isOre: () => near?.kind === 'ore' });
const mover = createMover(me.root); // 이동 가속·감속 · 몸 부드럽게 돌리기

// ── 행동
let near: Zone | null = null;
let swingCd = 0;
function act() {
  if (!near) return;
  if (near.kind === 'ore' && near.ore && near.ore.respawn <= 0 && swingCd <= 0) {
    const { power, swingSec } = pickaxeSpec(st.pick); // 단계별 캐기 힘·치는 간격 (shared/rules.ts)
    const fm = fever.swingMul(); // 신바람이면 간격·동작 모두 절반
    swingCd = swingSec * fm;
    const zone = near, ore = near.ore, ores = area.mine.ores;
    mover.face(Math.atan2(zone.pos.x - pos.x, zone.pos.z - pos.z)); // 광석 쪽으로 몸 돌리기
    online?.noteSwing();
    me.swing(() => {
      // 온라인: 내려치는 순간 서버에 "쳤다"만 보낸다. 체력·광석 값·깨짐·신바람은 서버가 정해 알려 준다(mapOnline 'mined' → feel.broke)
      if (online) online.hit(ore.index); else ore.hp -= power;
      fever.hit(); // 게이지(온라인은 미리 그리기만)
      feel.hit(zone);
      ores.setScale(ore.index, 0.85);
      setTimeout(() => { if (ore.respawn <= 0) ores.setScale(ore.index, 1); }, 80); // 다 캐서 숨은 광석은 다시 키우지 않는다
      if (!online && ore.hp <= 0) { // 혼자 모드: 서버와 같은 식(shared/vein.ts)
        const v = vein.isOn(ore.index), got = oreGain(ore.type, power, v, fever.on());
        st.coins += got; ore.respawn = oreRespawnSec(v); ores.setVisible(ore.index, false); feel.broke(zone, got);
      }
    }, 1 / fm);
  } else if (near.kind === 'snack') shop.buy(0); // 기본 = [전부] 사기
  else if (near.kind === 'cat') shop.tribute(0); // 기본 = [전부] 바치기(한 번에 town.tributeMax 개까지)
  else if (near.kind === 'pickaxe') shop.upgrade();
  else if (near.kind === 'wardrobe') outfit.wearSuit(); // 기본 = [정장 입기]
}

// ── 루프
const hud = document.getElementById('hud')!;
// 정보 상자·행동 카드·광석 고리(mapPanel.ts). 명예의 전당 단추가 정보 상자를 따라 놓이므로 그보다 먼저
const panel = createMapPanel({ ui: document.getElementById('ui')!, hud, st, shop, outfit, area, online: () => online, toast });
createMapHall(document.getElementById('ui')!, hud, { online: ONLINE, day: () => dayCoat.day }); // 🏆 명예의 전당(mapHall.ts)
const guide = createMapGuide({ ui: document.getElementById('ui')!, zones, area, pos, st, wear: () => outfit.wear(), mode: q.has('clean') ? '0' : q.get('guide') }); // 처음 30초 안내(mapGuide.ts)
const camOff = new THREE.Vector3(0, Math.sin(0.73), Math.cos(0.73)); // 약 42도 내려다봄
const clock = new THREE.Clock();
const frustum = new THREE.Frustum(), _pv = new THREE.Matrix4(), catSphere = new THREE.Sphere();
renderer.setAnimationLoop(() => {
  const rawDt = clock.getDelta(), dt = Math.min(rawDt, 0.05);
  quality.adapt(rawDt); // 느리면 화질 내리기(자른 dt 가 아니라 실제 프레임 시간으로 잰다)
  // 이동
  const { x: mx, z: mz } = input.stick();
  const ml = Math.hypot(mx, mz), run = runIn.running();
  const SPEED = T.moveSpeed * (run ? T.runMul : 1);
  { // 카메라 방향 기준으로 돌려서 움직인다(위로 밀면 화면 안쪽으로). 속도·몸 방향은 mover 가 부드럽게 따라감
    const k = ml > 0.01 ? Math.min(ml, 1) / ml : 0;
    const cy = TOP ? 0 : input.yaw, c = Math.cos(cy), sn = Math.sin(cy);
    mover.step(dt, pos, (mx * c + mz * sn) * k, (-mx * sn + mz * c) * k, SPEED);
  }
  me.setWalk(ml > 0.01 ? (run ? T.minerAnim.run : T.minerAnim.walk) * Math.min(ml, 1) : 0);
  // 굴 안·입구 문턱에서는 서쪽 경계선을 넘어도 된다. 굴 벽·산·입구 소품은 광산 로컬에서 막는다
  const open = area.open(pos.x, pos.z);
  pos.x = THREE.MathUtils.clamp(pos.x, open ? -Infinity : -MAP.halfW + 0.5, MAP.halfW - 0.5);
  pos.z = THREE.MathUtils.clamp(pos.z, MAP.north + 1, MAP.south - 0.5);
  area.constrain(pos, 0.5);
  pushOut(pos, blockers, 0.5);
  pushOut(pos, [{ x: catCenter.x, z: catCenter.z, r: catBodyRadius(shownSize) }], 0.5); // 몸 막힘 원(서버 털 자리와 같은 식)
  train.push(pos); // 기차 몸체·내려온 차단기는 막힘(안이면 밀려남)
  me.root.position.copy(pos).setY(groundY(pos, area));
  me.update(dt); swingCd -= dt;
  online?.update(dt, ml > 0.01 ? Math.min(ml, 1) : 0, me.root.rotation.y, run); // 내 이동 보내기(초당 5번 이하) + 남의 광부 움직이기

  // 굴 그리기 정리: 입구에서 멀면 굴 안쪽을 끄고, 굴 깊이(입구에서 12m↑) 들어가면 마을을 끈다(위에서 보기는 전부 켬)
  { const l = area.toLocal(pos.x, pos.z), inCave = area.mine.inside(l.x, l.z) && l.z < -12;
    mineInner.visible = TOP || ONLINE || (Math.abs(l.x) < 30 && l.z < 16);
    for (const o of townObjs) o.visible = TOP || !inCave;
    hideCave = !mineInner.visible; }

  // 가까운 곳
  const prevNear = near; near = null; let best = 1e9;
  // 조공 자리: 냥님 얼굴 바로 앞. 커질수록 앞으로 나오고 넓어짐
  if (giant.bowlMode) { catZone.pos.set(giant.bowlPos.x, 0, giant.bowlPos.z + giant.bowlR * 0.6); catZone.r = giant.bowlR + 4; } // 거대: 큰 밥그릇 앞
  else { catZone.pos.set(catCenter.x, 0, catCenter.z + CAT_LEN * shownSize * 0.5 + T.tributeZone.ahead); catZone.r = T.tributeZone.base + shownSize * T.tributeZone.perSize; }
  for (const z of zones) { // 지금 대상은 반지름·거리에 zoneKeep 여유를 줘서 경계에서 깜빡이지 않게
    const keep = z === prevNear ? T.zoneKeep : 0, d = Math.hypot(pos.x - z.pos.x, pos.z - z.pos.z) - keep;
    if (d < z.r && d < best && !(z.ore && z.ore.respawn > 0)) { best = d; near = z; }
  }
  if (input.holding() && near?.kind === 'ore') act(); // F·스페이스·마우스·큰 단추를 누르고 있으면 광석만 계속 캐기(간격은 swingCd)
  btn.textContent = near ? near.label : '·';
  btn.classList.toggle('on', !!near);
  { const lb = near && near.kind === 'ore' ? near.label : ''; if (lb !== chipLabel) { chipLabel = lb; chipText.textContent = lb; chip.classList.toggle('on', lb !== ''); } } // PC 'F 캐기' 칩: 광석만(가게·조공은 행동 카드에 글쇠 표시)
  vein.update(dt); fever.update(near?.kind === 'ore'); // 반짝 광맥 빛기둥·깜빡임 · 신바람 막대(광석 앞에서만)
  for (const z of zones) if (z.ore && z.ore.respawn > 0) { z.ore.respawn -= dt; if (z.ore.respawn <= 0) { z.ore.hp = oreHp(z.ore.type); area.mine.ores.setVisible(z.ore.index, true); } }

  // 털 줍기
  // 온라인: 털은 서버가 정하고, 가까이 가면 서버에 줍겠다고 물어본다(개수는 서버 지갑이 알려 줌)
  const gotFur = furs.update(dt, pos, online ? online.askPick : undefined);
  if (gotFur > 0) { st.fur += gotFur; toast(`냥님 털 +${gotFur}`); }
  if (!online) feel.watch(st); // 혼자 모드: 사기·곡괭이·털 소리(온라인은 서버 지갑을 받을 때 mapOnline 이 부름)

  // 시험용 ?evolve=1: 몇 초 뒤 마지막 단계(왕냥)까지 모자란 만큼 한 번에 먹임
  if (evolveT >= 0) {
    evolveT -= dt;
    if (evolveT < 0) throwSnack(pos, true, massFromSize(GROWTH.stageSizes[KING_STAGE]) - growth.mass + 1);
  }

  // 날아가는 먹이 → 도착하면 성장
  for (let i = flies.length - 1; i >= 0; i--) {
    const f = flies[i]; f.t += dt / f.dur;
    const t = Math.min(f.t, 1);
    f.m.position.lerpVectors(f.from, f.to, t); f.m.position.y += Math.sin(t * Math.PI) * (giant.bowlMode ? 5 : 2.5 + shownSize);
    f.m.rotation.x += dt * 12;
    if (f.t >= 1) {
      scene.remove(f.m); flies.splice(i, 1);
      if (!ONLINE) { // 온라인에서는 먹는 연출만. 크기는 서버가 계산한 값(cat 메시지), 털도 서버가 떨어뜨린다
        growth = applyFood(growth, f.food ?? GROWTH.foodValue.churu * T.feedMul * BOOST * (f.mine ? 1 : 0.3));
        if (Math.random() < T.fur.chancePerChuru) dropFur(1);
      }
      eatTimer = 1.5; voice.fed(f.mine);
    }
  }

  // 냥님 행동
  const target = currentSize(growth);
  shownSize += (target - shownSize) * Math.min(1, dt * 1.5);
  updateFlags(flags, CAT_LEN * shownSize); // 냥님이 단보다 커지면 깃발만 바깥으로 물러남
  // 왕냥 단계가 되면(한번 올라간 단계는 안 내려감) 진화 연출로 모델 교체. 왕냥 모델이 아직 안 왔으면 올 때까지 기다림
  const want = lookOfSize(shownSize, growth.stageIndex);
  if (kingCat && !evo.active && curModel === 'adult' && want.model === 'king') {
    const L = CAT_LEN * shownSize;
    toast('냥님이 왕냥으로 자랐다!');
    evo.start(cat, kingCat, new THREE.Vector3(catCenter.x, CAT_Y + L * 0.3, catCenter.z), L * 0.6, (now) => {
      cat = now as CatLod; curModel = 'king'; // 지금 동작·크기·따라보기는 그대로 이어짐(따라보기는 아래에서 매 프레임 지정)
      if (!isAllowed('king', cat.current())) cat.play('idle', 0);
    });
  }
  const mul = evo.update(dt); // 연출 중 크기 배율(아니면 1)
  if (curModel === 'adult') { cat.setShape('thin', want.thin); cat.setShape('chubby', want.chubby); cat.setShape('fluffy', want.fluffy); }
  cat.setScale(shownSize * Math.max(mul, 0.001));
  // 방석: 냥님 크기를 따라 커지되 단 윗면의 maxFrac 까지만(돌 테두리가 보이게). 너비에 맞춰 높이도 조금 키움
  const cu = RULES.town.cushion, cx = Math.min(shownSize / K, (cu.maxFrac * MAP.daisR / K) / cu.baseR);
  cushion.scale.set(cx, Math.min(cu.maxHeight, Math.max(1, 1 + (cx - 1) * cu.heightGrow)), cx * cu.depthRatio);
  cat.root.position.set(catCenter.x, CAT_Y, catCenter.z);
  giant.update(shownSize, dt, performance.now() / 1000, cat.current());
  if (giant.wantEat(dt) && eatTimer <= 0 && !sky.breaking) eatTimer = RULES.giant.eatSec; // 거대: 가끔 고개 숙여 그릇 먹기
  eatTimer -= dt; idleTimer -= dt;
  const cur = cat.current();
  if (EAT_TEST && giant.bowlMode && !sky.breaking && eatTimer < 1) eatTimer = 5; // ?eat=1: 시험용 계속 먹기
  if (eatTimer > 0) { if (cur !== 'eat') cat.play('eat'); }
  else if (cur === 'eat') cat.play('idle');
  else if (idleTimer <= 0) {
    const pool: CatAction[] = allowedActions(curModel, ['groom', 'shake_off', 'yawn', 'paw_tap', 'stretch', 'idle_sit', 'kneading']); // 왕냥은 금지 동작 뺌
    const a = pool[Math.floor(Math.random() * pool.length)];
    if (cat.available.includes(a)) { cat.play(a); voice.action(a); }
    if (a === 'shake_off' && !ONLINE) setTimeout(() => dropFur(3 + Math.floor(Math.random() * 3)), 600); // 온라인은 서버가 정한 털만
    idleTimer = 5 + Math.random() * 6;
  }
  if (giant.bowlMode && eatTimer > 0) cat.setLookTarget(giant.bowlPos.clone().setY(giant.bowlPos.y + 0.3), true); // 그릇 쪽으로 고개
  else cat.setLookTarget(me.root.position.clone().setY(me.root.position.y + MINER_H), Math.hypot(pos.x - catCenter.x, pos.z - catCenter.z) < 12 + shownSize * 2);
  // 고화질 고양이는 화면에서 클 때만(카메라 거리 대비 몸길이, 켜고 끄는 선을 달리해 깜빡임 방지)
  const catFrac = CAT_LEN * shownSize / Math.max(1, camera.position.distanceTo(cat.root.position));
  cat.setDetail(fullOn = quality.fullCat && catFrac > (fullOn ? 0.1 : 0.14));
  cat.update(dt);
  voice.update(dt, Math.max(0, Math.hypot(pos.x - catCenter.x, pos.z - catCenter.z) - CAT_LEN * shownSize * 0.5), shownSize, growth.stageIndex);
  npcs.update(dt, blockers, { cave: hideCave, far: TOP ? 0 : shownSize > 25 ? 45 : 75, cam: camera.position }, train.now()); // NPC 도 닫힌 건널목 앞에서 기다림

  // 카메라: 고정 각도로 나를 따라감
  input.update(dt); // Q·E 시점
  const yaw = input.yaw, zoom = input.zoom;
  if (!TOP) {
    const head = me.root.position.clone().setY(me.root.position.y + MINER_H * 0.9);
    camRig.update(dt, camera, {
      head, yaw, zoom, catLen: CAT_LEN * shownSize, catY: CAT_Y,
      inMine: area.open(pos.x, pos.z), // 광산 안·문턱에서는 후퇴 안 함
      fit: (h, c) => area.fitCamera(h, c), // 굴 안에서는 벽·천장 밖으로 안 나가게
    });
    gcam.fit(camera, scene.fog as THREE.Fog | null, shownSize);
    gcam.apply(dt, camera, { size: shownSize, head, yaw, zoomRatio: zoom / CAM_ZOOM0, catY: CAT_Y, inMine: area.open(pos.x, pos.z), tilt: sky.tilt });
    camera.position.add(giant.shake).add(feel.shake); // 거대 냥님 땅 흔들림 + 곡괭이 타격 떨림
    applyView(); // 거대 카메라가 바꾼 시야각에 화면 비율 보정을 다시 입힘
  } else {
  const look = q.has('all') ? new THREE.Vector3(0, 0, -2) : new THREE.Vector3(THREE.MathUtils.clamp(pos.x, -MAP.halfW + 4, MAP.halfW - 4), 0, pos.z - 3);
  camera.position.copy(look).addScaledVector(camOff, zoom);
  camera.lookAt(look);
  }
  shadowFit.update(catCenter, CAT_LEN * shownSize, CAT_Y, giant.bowlMode ? Math.hypot(giant.bowlPos.x - catCenter.x, giant.bowlPos.z - catCenter.z) + giant.bowlR + 2 : 0);
  // 굴 안(입구에서 4m 이상 들어간 곳)에서는 해·하늘빛을 줄여 광부도 굴빛에 맞춘다
  const dim = THREE.MathUtils.damp(hemi.intensity, area.deep(pos.x, pos.z) ? 0.45 : HEMI_BASE, 3, dt);
  hemi.intensity = dim; sun.intensity = (dim / HEMI_BASE) * SUN_BASE;
  area.caveLight(pos.x, pos.z, dt); // 굴 안 점 조명을 끈 대신 광부 밝기를 올림(mapMine.ts)
  hemi.groundColor.copy(HEMI_G0).lerp(HEMI_G1, THREE.MathUtils.smoothstep(shownSize, 8, 45)); // 거대할 땐 아래 빛을 따뜻하게(올리브빛이 냥님 얼굴 밑에 끼는 것 방지)

  // 냥님이 화면 밖(그림자 판 밖도)이면 아예 그리지 않는다 (뼈 모델은 자동 판별이 꺼져 있음)
  camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  catSphere.center.copy(catCenter).setY(CAT_Y + CAT_LEN * shownSize * 0.3); catSphere.radius = CAT_LEN * shownSize * 1.1;
  cat.root.visible = frustum.intersectsSphere(catSphere) || evo.active;
  if (skyT >= 0) { skyT -= dt; if (skyT < 0) throwSnack(pos, true, massFromSize(GROWTH.stageSizes[GROWTH.stageSizes.length - 1]) - growth.mass + 1); } // ?sky=1
  if (sky.maybeBreak(growth.stageIndex, shownSize)) eatTimer = 0; // 하늘 뚫기 연출(글씨는 mapSky 가 큼직하게)
  if (!TOP) sky.update(dt, camera, shownSize, CAT_LEN * shownSize, headZ(shownSize), catCenter.x, CAT_Y);
  train.update(dt, { x: catCenter.x, z: catCenter.z, r: catBodyRadius(shownSize) }); // 거대 냥님 몸 속 칸은 숨김
  guide?.update(dt, camera); // 카메라 행렬이 정해진 뒤에(화살표를 화면 자리로 옮기므로)
  feel.update(dt, camera); // 떨림 값(다음 프레임에 더함)·떠오르는 '+N' 자리
  outfit.update(dt, near, camera); // 연기·옷 바꾸기·광산 자동 광부복·옷장 화살표
  dayCoat.update(dt);
  if (growth.stageIndex >= KING_STAGE - 1 && (!ONLINE || GROWTH.stageSizes[KING_STAGE] <= RULES.round.targetSize)) askKing(); // 목표가 왕냥 크기 이상일 때만 미리 받음

  fadeSigns(camera); // 카메라가 가까운 글자판은 투명하게(혼자·온라인 같이)
  minerLod.update(camera.position); // 카메라 자리가 정해진 뒤에 광부 단계 나누기
  emotes.update(dt, camera); // 카메라 자리가 정해진 뒤에 말풍선 크기·위치
  panel.update({ near, camera, size: shownSize, growth, goal: ONLINE ? RULES.round.targetSize : undefined, roundFed: ONLINE ? myFed : undefined, eating: eatTimer > 0,
    oreMul: (i) => (vein.isOn(i) ? veinMulOf(i) : 1) * (fever.on() ? RULES.fever.valueMul : 1), // 광석 고리의 값 = 받을 값
    debug: q.has('stats') ? `먹은 양 ${Math.round(growth.mass - GROWTH.M0)} · ${dayCoat.label()}\n삼각형 ${renderer.info.render.triangles} · 그리기 ${renderer.info.render.calls}` : null }); // ?stats=1: 지난 프레임 값
  renderer.render(scene, camera);
});

// 왕냥 모델(약 2MB)은 왕냥 한 단계 전(통통냥)부터 뒤에서 받는다: 폰 데이터를 아끼고, 진화는 다 오기 전엔 미룸
let kingAsked = false;
export function askKing() {
  if (kingAsked || curModel !== 'adult') return;
  kingAsked = true;
  loadCat('king')
    .then((c) => { kingCat = c; dayCoat.add(c, true); })
    .catch((e) => { console.warn('왕냥 모델 불러오기 실패', e); setTimeout(() => { kingAsked = false; }, 15000); });
}
