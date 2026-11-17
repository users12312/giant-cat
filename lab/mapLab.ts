// 맵 틀 시험장: 캐기 → 진상품 사기 → 냥님께 조공(뿌리기) → 털 줍기 → 곡괭이 강화.
// PC: WASD/방향키 이동(Shift 달리기, 폰은 조이스틱 끝까지 — mapRun.ts), F·스페이스 = 행동(광석은 누르고 있으면 계속 캐기), 광석 앞 마우스 왼쪽 누르기 = 캐기, 마우스 끌기 = 시점, 휠 = 확대·축소 (PC/폰 판단은 src/ui/device.ts, ?device=pc|touch 로 고정).  폰: 왼쪽 엄지 조이스틱, 오른쪽 아래 행동 단추(광석은 꾹 누르면 계속), 두 손가락 = 확대·축소. 입력 코드는 mapInput.ts, 타격 반응은 mapFeel.ts.
// 한 맵 대결: 서쪽 주황(팀 0)·동쪽 파랑(팀 1) 냥님 둘(mapCats 슬롯 'mine'·'rival'). 혼자 모드에서 나는 팀 0, 온라인은 서버가 정한 팀. 시작 = TEAM_POINTS[팀].spawn, 시점은 북쪽(광산).
// 주소: /lab/map.html?npc=30&boost=20 (boost = 조공 효과 배율, 성장 확인용) · at=x,z (시작 자리) · spot=mine (광산 입구 앞에서 시작)
//   size=12 (처음부터 그 크기. 12 이상이면 바로 왕냥) · rsize=8 (상대 냥님 처음 크기, 없으면 size 와 같게·12배 넘으면 1) · evolve=1 (크기 11.5 에서 시작해 몇 초 뒤 자동으로 먹이를 줘서 진화 장면)
//   pick=1~10 (곡괭이 단계로 시작, 머리 색 확인용) · cam=top (예전 위에서 내려다보기) · zoom=거리 · yaw=시점
// 냥님(모델·크기·방석·그림자·동작·목소리)은 mapCats.ts 슬롯, 카메라(후퇴)는 mapCamera.ts, 털은 mapFur.ts, 깃발 밀어내기는 mapFlags.ts, 감정 표현(😊 단추·숫자키 1~8)은 mapEmote.ts. 곡괭이 숫자는 shared/rules.ts pickaxe.
// ?online=1 : 서버(src/net, 주소는 VITE_SERVER)와 연결. NPC 를 끄고 다른 사람을 광부로 보여 주며, 지갑·광석·털·냥님 크기는 서버 값이다(mapOnline.ts).
//   &room=r3 (친구 방) · &newid=1 (저장된 신분증 버리고 새로 받기). 온라인에서는 npc·size·evolve·at·spot 설정은 무시된다. ?online 이 없으면 혼자 시험 모드.
// 처음 30초 안내는 mapGuide.ts (guide=1 다시 보기 · guide=0 끄기), 🏆 명예의 전당은 mapHall.ts, 하루 무늬는 mapCoat.ts (day=2026-11-06 날짜 바꾸기 · coatKing=1 왕냥에도 입히기 시험).
// 옷(집사 옷장에서 정장 입기 · 광산에선 광부복 · 조공은 정장만)은 mapOutfit.ts.
import { veinMulOf } from '../shared/vein';
import * as THREE from 'three';
import { enableShadowLayer } from '../src/cat/catLod';
import { createQuality, type Tier } from '../src/core/quality';
import { KING_STAGE } from '../src/cat/stages';
import { loadAvatar, createAvatar, avatarLodLook, avatarHeight, avatarHandY } from '../src/miner/avatar'; // 캐릭터: 말랑이(기본) · ?miner=old 옛 광부
import { createMinerLod } from '../src/miner/lod';
import { initDevice, isPc } from '../src/ui/device';
import { newGrowthState, applyFood, currentSize, massFromSize, stageOfSize, GROWTH, type CatGrowthState } from '../shared/growth';
import { TEAM_POINTS, WALK, catSpot } from '../shared/mapPoints';
import type { TeamId } from '../shared/round';
import { RULES, pickaxeSpec, viewFov } from '../shared/rules';
import { createToasts } from '../src/ui/toast';
import { createMapShop } from './mapShop';
import { createMapPanel } from './mapPanel';
import { buildWorld, fadeSigns, MAP, oreHp, Zone } from './mapWorld';
import { createNpcs, pushOut, groundY } from './mapNpc';
import { createCameraRig, createYawAssist, CAM_ZOOM0 } from './mapCamera';
import { createFurSet } from './mapFur';
import { createMapEmotes } from './mapEmote';
import { createOnline, Online, LabStats } from './mapOnline';
import { createMapGuide } from './mapGuide';
import { createMapOutfit } from './mapOutfit';
import { createMapRun } from './mapRun';
import { createMapInput, createMover } from './mapInput';
import { createMapFeel } from './mapFeel';
import { createTributeFeel } from './mapTributeFeel';
import { createFootsteps } from './mapFootstep';
import { createMapVein } from './mapVein'; // 반짝 광맥 빛기둥·깜빡임·알림
import { createMapFever } from './mapFever'; // 신바람 막대
import { createMapFish } from './mapFish'; // 낚시(남쪽 호수 나루 끝)
import { oreGain, oreRespawnSec } from '../shared/vein';
import { claimMul, jackpotRoll, newStreak, streakClaim } from '../shared/oreClaim';
import { createTrain } from './mapTrain';
import { createMapHall } from './mapHall';
import { createDayCoat } from './mapCoat';
import { createRoundBar } from '../src/ui/roundBar';
import { demoRound } from './mapRoundDemo';
import { createCatSlot, CAT_Y, type CatSlot } from './mapCats'; // 냥님 슬롯: 모델·크기·방석·그림자·동작·먹기·목소리·거대 밥그릇
import { createGiantCam } from './mapGiantCam';
import { createSky } from './mapSky';
import { applyLook, SUN_BASE, HEMI_BASE, lookGround } from './mapLook';
import { doorHidden } from './mapMineCull'; // 굴 입구가 깡통 가게에 가렸나(굴 안쪽 그리기 끄기)
import { createLoop2, type Loop2 } from './loop2'; // ?loop=2 새 한 바퀴 시제품(혼자 모드만)
import { createTailGame, tailBoot } from './tail/tailGame'; // ?game=tail 미니게임 꼬리 뺏기(혼자 모드만)
import { buildTailStage } from './tail/tailStage'; // 꼬리 뺏기: 광장 분수 자리에 가운데 고양이 단

const q = new URLSearchParams(location.search);
initDevice(); // PC·폰 판단(body 에 pc/touch). ?device=pc|touch 로 고정 가능
const toast = createToasts(document.getElementById('ui')!); // 알림: 위 가운데 크림색 말풍선, 최대 3개(src/ui/toast.ts)
const ONLINE = q.get('online') === '1';
const BOOST = Number(q.get('boost') ?? 1);
const LOOP2 = !ONLINE && q.get('loop') === '2'; // 새 한 바퀴: 타이밍 캐기 → 등 짐 → 한꺼번에 먹이기 · 곡괭이 저절로 진화 · 150배(lab/loop2.ts, 숫자 rules.loop2)
const TAIL = !ONLINE && !LOOP2 && q.get('game') === 'tail'; // 꼬리 뺏기: 판·AI·화면은 lab/tail/, 여기는 연결만
if (TAIL) tailBoot();
const T = RULES.town; // 게임 숫자(값·가격·거리)는 shared/rules.ts town 에서 읽는다
const CAT_LEN = T.catLength; // 1배 = 사람만 한 고양이(몸길이 m)
const MS = 1.4 / 0.35; // 캐릭터 크기 배율(옛 광부 키 1.4m). 이동 속도는 루프에서 T.moveSpeed(달리면 × T.runMul)
await loadAvatar(); // ?miner=old 일 때만 옛 광부 코드를 받음
const MINER_H = avatarHeight(MS), HAND_Y = avatarHandY(MS); // 캐릭터 키(말풍선·연기·카메라·냥님 눈길) · 츄르가 손을 떠나는 높이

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
scene.add(sun, sun.target); // 그림자 판은 냥님 몸에 맞춘다(냥님 슬롯이 mapShadow.ts 로)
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

const { zones, blockers, area, teams } = buildWorld(scene);
// 시험(?stats=1): 삼각형 분해 측정용 · NPC 자리·기차 시계(tools/train-npc.mjs) · 냥님 슬롯 · 내 자리·지갑·행동(온라인 시험 스크립트가 걸어 다니며 캐기·조공)
if (q.has('stats')) Object.assign(window, { __dbg: { scene, renderer, sun, camera, zones, get lod() { return minerLod; }, get npcs() { return npcs.list(); }, get trainNow() { return train.now(); },
  get cats() { return { mine: myCat, rival: rivalCat, myTeam }; }, get pos() { return pos; }, get st() { return st; }, get near() { return near; }, get online() { return online; }, get l2() { return l2?.log; }, get tail() { return tail; }, act: () => act() } });
// 마을 장면(굴 깊이 들어가면 끔) · 굴 안쪽 모양(굴에서 멀면 끔): 안 보이는 것은 그리지 않아 삼각형을 아낀다
const townObjs = scene.children.filter((c) => !(c as THREE.Light).isLight && c !== sun.target && c !== area.mine.group);
const mineInner = area.mine.group.getObjectByName('mine-inner')!, mineHill = area.mine.group.getObjectByName('mine-hill')!; // 띠 나누기는 mapMineCull.ts
// 조공 구역은 우리 팀 냥님 것 하나만(상대 냥님에게는 조공 못 함 — 서버도 'far'). 자리·크기는 매 프레임 우리 냥님 슬롯이 맞춘다
for (let i = zones.length - 1; i >= 0; i--) if (zones[i].kind === 'cat') zones.splice(i, 1);
const catZone: Zone = { kind: 'cat', pos: new THREE.Vector3(), r: 2, label: '바치기' };
zones.push(catZone);

// ── 냥님 둘 (mapCats.ts). 우리 냥님은 지금 단계 모델만 먼저 불러오고(왕냥은 뒤에서), 상대 냥님(가벼운 모델)은 첫 화면이 뜬 뒤 불러온다
const evolveTest = !ONLINE && q.get('evolve') === '1';
const startSize = Number(q.get('size') ?? (q.get('sky') === '1' ? 149 : evolveTest ? 11.5 : 1)) || 1; // ?sky=1: 149배에서 시작해 몇 초 뒤 하늘 뚫기
const grown = (s: number): CatGrowthState => (s > 1 ? applyFood(newGrowthState(), massFromSize(s) - GROWTH.M0) : newGrowthState()); // 시험용: 처음부터 이 크기
let growth = ONLINE ? newGrowthState() : grown(startSize); // 팀 대결: 접속하면 우리 팀 냥님 크기로 바뀜
const rivalStart = ONLINE ? 1 : Number(q.get('rsize') ?? (startSize <= RULES.round.targetSize ? startSize : 1)) || 1;
let rivalGrowth = grown(rivalStart); // 혼자 모드 상대 냥님(파랑 NPC 가 키움)
let rivalSize = rivalStart, mySize = 1; // 온라인: 서버가 알려 준 상대·우리 냥님 크기(판 띠와 같은 값을 냥님이 따라감)
let myTeam: TeamId = 0; // 혼자 모드는 주황. 온라인은 서버가 정한 팀(welcome)
const otherTeam = (t: TeamId): TeamId => (t === 0 ? 1 : 0);
const dayCoat = createDayCoat(q.get('day'), q.get('coatKing') !== '0'); // 하루 무늬(mapCoat.ts). 온라인이면 서버 날짜를 따라감
const decor = (t: TeamId) => teams[t]; // 팀 단 방석·깃발(mapWorld). 냥님 크기에 맞춰 슬롯이 옮김
// 꼬리 뺏기: 고양이는 마을 가운데 한 마리(분수 자리, 팀 단 방석은 비움). 폰은 가벼운 쌍(lod1 + lod2 그림자)으로 삼각형 예산 안에
const myCat = await createCatSlot({ scene, team: myTeam, role: 'mine', size: TAIL ? RULES.tailTag.catSize : startSize, stage: growth.stageIndex,
  spot: TAIL ? buildTailStage(scene) : undefined, light: TAIL && !isPc(),
  full: () => quality.fullCat, shake: q.get('shake') !== '0' && !TAIL, dayCoat, decor: TAIL ? undefined : decor, sun,
  dropFur: ONLINE || LOOP2 || TAIL ? undefined : (n) => dropFur(n), toast, eatTest: q.get('eat') === '1' }); // 털은 온라인이면 서버가 정한 것만
let rivalCat: CatSlot | null = null;
if (!TAIL) createCatSlot({ scene, team: otherTeam(myTeam), role: 'rival', size: rivalStart, stage: rivalGrowth.stageIndex, full: () => false, shake: false, dayCoat, decor })
  .then((c) => { c.setTeam(otherTeam(myTeam)); rivalCat = c; }).catch((e) => console.warn('상대 냥님 불러오기 실패', e));
/** 팀 냥님 슬롯(상대 냥님이 아직 안 왔으면 null) */
const catOf = (t: TeamId): CatSlot | null => (TAIL || t === myCat.team ? myCat : rivalCat);
/** 내 팀이 바뀜(온라인 welcome): 우리 냥님 슬롯은 새 팀 자리로, 상대 슬롯은 반대편으로 */
function setMyTeam(t: TeamId) { myTeam = t; myCat.setTeam(t); rivalCat?.setTeam(otherTeam(t)); }
let evolveT = evolveTest ? 3.5 : -1; // ?evolve=1: 이 초가 지나면 자동으로 먹이를 한 번 준다
const gcam = createGiantCam(), sky = createSky(scene, startSize, q.get('sky') === '1' || LOOP2); // loop2: 하늘 뚫기를 판마다 다시
let skyT = q.get('sky') === '1' && !ONLINE ? 3 : -1;
let hideCave = false;

// ── 나
const me = createAvatar(RULES.duel.teamHat[myTeam]); // 팀 색 = 말랑이 등 털 얼룩(옛 광부는 안전모). 온라인은 welcome 에서 다시
me.root.scale.setScalar(MS);
const pos = new THREE.Vector3(TEAM_POINTS[myTeam].spawn.x, 0, TEAM_POINTS[myTeam].spawn.z);
const SPOT_MINE = q.get('spot') === 'mine'; // 광산 입구 바로 앞에서 입구를 보며 시작
if (q.get('at')) { const [ax, az] = q.get('at')!.split(',').map(Number); pos.set(ax, 0, az); }
else if (SPOT_MINE) { const w = area.toWorld(0, 5); pos.set(w.x, 0, w.z); }
scene.add(me.root);
me.root.rotation.y = Math.PI; // 처음엔 북쪽(광산 쪽)을 봄
const st: LabStats = { coins: 0, snacks: 0, fur: 0, pick: THREE.MathUtils.clamp(Math.floor(Number(q.get('pick') ?? 1)) || 1, 1, RULES.pickaxe.maxLevel) };
me.setPickTier(pickaxeSpec(st.pick).headTier);
const furs = createFurSet(scene, area);

// ── 날아가는 먹이·털
const snackGeo = new THREE.CapsuleGeometry(0.12, 0.35, 4, 8);
const snackMat = new THREE.MeshStandardMaterial({ color: 0xff9a3c, roughness: 0.5 });
interface Fly { m: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; mine: boolean; team: TeamId; food?: number }
const flies: Fly[] = [];
/** 팀 team 냥님에게 츄르 하나를 날림(기본 = 우리 팀). food 를 주면 그 양만큼 먹임(시험용). 없으면 츄르 1개 몫 */
function throwSnack(from: THREE.Vector3, mine: boolean, food?: number, team: TeamId = myTeam) {
  const m = new THREE.Mesh(snackGeo, snackMat); m.scale.setScalar(0.5); scene.add(m);
  const f = catSpot(team, 1).face;
  const to = catOf(team)?.snackTarget() ?? new THREE.Vector3(f.x, CAT_Y + 1, f.z); // 입 둘레(거대하면 큰 밥그릇 안)
  flies.push({ m, from: from.clone().setY(from.y + HAND_Y), to, t: 0, dur: 0.55 + Math.random() * 0.25, mine, team, food });
}
/** 우리 냥님 털 n 개 떨어뜨림 (덩어리 크기는 냥님 크기에 따라, 자리는 우리 단 앞) */
const dropFur = (n: number) => furs.drop(n, myCat.size, myTeam);
if (q.get("furtest")) dropFur(Number(q.get("furtest"))); // 시험: 시작할 때 털 n 개 떨어뜨리기 (?furtest=12)

// ── 감정 표현 (😊 단추·숫자키 1~8·말풍선: mapEmote.ts). 온라인이면 고른 감정을 서버에도 보낸다
let online: Online | null = null;
const emotes = createMapEmotes(scene, document.getElementById('ui')!, document.getElementById('act')!, me.root, MINER_H,
  ONLINE ? (id) => online?.emote(id) : undefined);
// 옷(mapOutfit.ts): 집사 옷장에서 정장 입기, 광산에 가면 광부복. 조공은 정장만
const outfit = createMapOutfit({ scene, ui: document.getElementById('ui')!, me, minerH: MINER_H, pos, area, zones, online: () => online, toast,
  guideTarget: () => guide?.target ?? null });
// 사기·조공·곡괭이(mapShop.ts): 기본 행동과 행동 카드 단추가 같이 쓴다. 온라인이면 서버에 보내기만
const shop = createMapShop({ st, me, pos, online: () => online, toast, throwSnack, paid: (n) => feel.paid(n), suit: () => outfit.wear() === 'butler', needSuit: () => outfit.needSuit() });

// 기차(mapTrain.ts): 시계로만 움직임. 온라인은 서버 시각에 맞춘 시계. 혼자 시험: ?train=now 는 곧 출발, ?train=33 은 주기 안 33초부터(시계를 당김)
const trainQ = q.get('train'), trainT = trainQ === 'now' ? 0 : Number(trainQ);
const trainShift = !ONLINE && trainQ !== null && Number.isFinite(trainT) ? trainT * 1000 - (Date.now() % (RULES.train.periodSec * 1000)) : 0;
const train = createTrain(scene, renderer, () => Date.now() + trainShift + (online?.clockOffset() ?? 0));
const minerLod = createMinerLod(scene, avatarLodLook(), q.get('lod') !== '0', TAIL ? RULES.tailTag.lod : undefined); // 남의 광부는 거리별로 단순하게(그림자는 모두 한꺼번에). 꼬리 뺏기는 더 좁게
// ── NPC (온라인에서는 끄고, 진짜 사람들이 대신한다)
// 반은 주황·반은 파랑, 자기 팀 냥님에게 던진다. 상대 냥님이 아직 안 왔으면 1배 자리로 던짐
const npcCat = (t: TeamId) => catOf(t) ?? { face: () => catSpot(t, 1).face, center: new THREE.Vector3(TEAM_POINTS[t].body1.x, 0, TEAM_POINTS[t].body1.z) };
const L2R = RULES.loop2, NPC_N = ONLINE || TAIL ? 0 : LOOP2 ? THREE.MathUtils.clamp(Math.round(Number(q.get('npc') ?? L2R.npcDefault)) || L2R.npcDefault, L2R.npcMin, L2R.npcMax) : Number(q.get('npc') ?? 24);
let l2: Loop2 | null = null; // NPC 가 먼저 만들어져서 연결은 늦게 채움
const npcs = createNpcs(scene, NPC_N, MS, (p, t) => throwSnack(p, false, undefined, t), area, npcCat, emotes.say, minerLod,
  LOOP2 ? { alive: (i) => l2?.npc.alive(i) ?? true, hit: (i, lv, f) => l2?.npc.hit(i, lv, f) ?? -1, feed: (f, t, a) => l2?.npc.feed(f, t, a) } : undefined);
const tail = TAIL ? createTailGame({ scene, me, ms: MS, lod: minerLod, area, blockers, catOf, renderer, q }) : null;
if (tail) zones.length = 0; // 광석·가게·조공 자리 없음

// ── 타격 반응(mapFeel.ts): 소리·진동·화면 떨림·떠오르는 '+N'. 온라인은 서버 메시지로 같은 함수를 부른다
const feel = createMapFeel(document.getElementById('ui')!, scene, zones, area, me.root, toast, HAND_Y);
const tribFx = createTributeFeel(feel.fx); // 조공: 츄르 뿅 · 입에 닿으면 부스러기·꿀꺽·몸 꿀렁(mapTributeFeel.ts)
const steps = createFootsteps(scene, area, me); // 내 발소리·발밑 먼지(mapFootstep.ts)
let myMove = 0;
if (LOOP2) {
  l2 = createLoop2({ scene, ui: document.getElementById('ui')!, hud: document.getElementById('hud')!, act: document.getElementById('act')!, me, pos, area, zones, feel, toast,
    myTeam: () => myTeam, catOf, throwSnack: (from, mine, food, team) => throwSnack(from, mine, food, team),
    teamSize: (t) => (t === myTeam ? 1 : 0) + (t === 0 ? Math.ceil(NPC_N / 2) : Math.floor(NPC_N / 2)),
    face: (y) => mover.face(y), moving: () => myMove, npcBags: () => npcs.bagOwners(), npcMax: NPC_N, minerScale: MS,
    guide: !q.has('clean') && q.get('guide') !== '0', startSize, rivalStart, startPick: st.pick });
  for (let i = zones.length - 1; i >= 0; i--) if (['snack', 'pickaxe', 'wardrobe'].includes(zones[i].kind)) zones.splice(i, 1); // 가게·곡괭이 상점·옷장 카드 없음(건물은 그대로)
  catZone.label = '먹이기';
}
const fish = createMapFish({ scene, ui: document.getElementById('ui')!, me, pos, st, feel, minerH: MINER_H, handY: HAND_Y, toast, // 낚시(mapFish.ts): 나루 끝에서 던지기·당기기
  face: (y) => mover.face(y), toMiner: () => outfit.change('miner'), online: () => online });
const vein = createMapVein({ scene, zones, area, toast, online: ONLINE, onChange: (i) => npcs.setVein(i) }); // 온라인은 서버가 알린 광석
const fever = createMapFever(document.getElementById('ui')!, ONLINE);
// ── 온라인 연결 (?online=1)
const roundBar = createRoundBar(document.body, (v) => online?.ready(v), toast); // 맨 위 대결 띠 + 판 시트·3·2·1·결과(혼자 모드도 띠는 보임)
if (!ONLINE && q.get('round')) demoRound(roundBar, q.get('round')!); // 시험: ?round=lobby|wait|count|play|result|lose 화면만 흉내
let myFed = 0;
if (ONLINE) {
  online = createOnline({
    scene, zones, area, furs, me, pos, st, minerScale: MS, lod: minerLod,
    room: q.get('room') ?? undefined, newId: q.has('newid'),
    say: emotes.say, toast, throwSnack: (from, mine, team) => throwSnack(from, mine, undefined, team), catSize: () => myCat.size, outfit, feel, vein, fever, fish,
    onTeam: (t) => { setMyTeam(t); me.setHatColor(RULES.duel.teamHat[t]); },
    onCat: (v) => { growth = { mass: v.mass, stageIndex: v.stage }; mySize = v.size; if (v.rivalSize !== undefined) rivalSize = v.rivalSize; if (v.day) dayCoat.setServerDay(v.day); roundBar.setSizes(v.size, v.rivalSize ?? v.size); }, // 냥님 크기는 서버 값(아래 루프가 따라감), 무늬는 서버 날짜
    onRound: (r, off) => {
      roundBar.setRound(r, off); mySize = r.sizes[r.team]; rivalSize = r.sizes[otherTeam(r.team)];
      if (r.phase !== 'play') vein.clear();
      if (r.phase === 'count') { myCat.snapSize(mySize); rivalCat?.snapSize(rivalSize); myFed = 0; fever.reset(); } // 새 판 시작이면 냥님이 바로 1배로, 신바람도 처음부터
    },
    onMyFed: (n) => roundBar.setMyFed(myFed += n), // 이번 판에 내가 바친 츄르(결과 카드)
  });
}

// ── 입력(mapInput.ts): 키보드·마우스·터치·휠. 카메라 기본은 캐릭터 뒤 가까이, ?cam=top 이면 예전 위에서 내려다보기
const runIn = createMapRun(); // 달리기: PC Shift(mapRun.ts) · 폰은 조이스틱을 끝까지 밀기(input.stickRun)
const TOP = q.get('cam') === 'top';
const camRig = createCameraRig();
const btn = document.getElementById('act') as HTMLButtonElement; // 폰 큰 행동 단추
const chip = document.getElementById('keychip')!, chipText = document.getElementById('keychip-t')!; // PC 'F 캐기' 칩(광석 앞에서만)
let chipLabel = '';
// zoom = 사용자가 바꾼 확대 값(냥님 곁에서는 mapCamera 후퇴 배율이 곱해짐), yaw = 카메라 방향(0 = 북쪽 광산 쪽, 두 팀 모두. π/2 = 서쪽 주황 냥님 쪽)
const input = createMapInput({ canvas, ui: document.getElementById('ui')!, actBtn: btn, chip,
  zoom: Number(q.get('zoom') ?? (TOP ? 46 : CAM_ZOOM0)), zMin: TOP ? 12 : 3.5, zMax: TOP ? 400 : RULES.camera.zoomMax,
  yaw: Number(q.get('yaw') ?? (TAIL ? -Math.PI / 2 : 0)), act: () => act(), isOre: () => TAIL || near?.kind === 'ore', jump: tail ? () => tail.jump() : undefined });
const assist = createYawAssist(); // 조공 자리에 멈춰 서면 시점을 우리 냥님 쪽으로(냥님이 서·동쪽이라)
const mover = createMover(me.root); // 이동 가속·감속 · 몸 부드럽게 돌리기

// ── 행동
let near: Zone | null = null;
let swingCd = 0;
const soloStreak = newStreak(); // 혼자 모드 연속 채굴
const DEMO_SHARE = !ONLINE && q.get('share') ? (q.get('share')!.split(',').map(Number).slice(0, 2) as [number, number]) : null; // 시험: ?share=2,1 광석 고리 두 팀 비율만 흉내
function act() {
  if (tail) { tail.lunge(); return; } // 꼬리 뺏기: F·마우스 왼쪽 = 덮치기
  if (!near) { if (!l2) fish.act(); return; } // 나루 끝이면 낚시(던지기·당기기). loop2 시제품은 낚시 끔(보상이 짐 흐름에 없어서)
  if (l2) { if (near.kind === 'ore') l2.tap(near); else if (near.kind === 'cat') l2.feed(); return; } // 새 한 바퀴: 박자 캐기 · 한꺼번에 먹이기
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
      feel.hit(zone); // 소리·떨림·멈칫·광석 찌그러짐·파편(금 간 모양은 체력을 보고 mapOreFx 가)
      if (!online && ore.hp <= 0) { // 혼자 모드: 서버와 같은 식(shared/vein.ts · 연속·대박 shared/oreClaim.ts). 광석은 나 혼자 캐서 다툼 없음
        const v = vein.isOn(ore.index), k = streakClaim(soloStreak, performance.now()), jackpot = jackpotRoll();
        const got = oreGain(ore.type, power, v, fever.on(), claimMul(k, jackpot));
        st.coins += got; ore.respawn = oreRespawnSec(v); ores.setVisible(ore.index, false); feel.broke(zone, got, { k, jackpot });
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
const panel = createMapPanel({ ui: document.getElementById('ui')!, hud, act: btn, st, shop, outfit, area, online: () => online, toast }); // 큰 행동 단추 글자·상태도 여기서
createMapHall(document.getElementById('ui')!, hud, { online: ONLINE, day: () => dayCoat.day }); // 🏆 명예의 전당(mapHall.ts)
const guide = createMapGuide({ ui: document.getElementById('ui')!, zones, area, pos, st, wear: () => outfit.wear(), mode: q.has('clean') || LOOP2 || TAIL ? '0' : q.get('guide') }); // 처음 30초 안내(mapGuide.ts)
const camOff = new THREE.Vector3(0, Math.sin(0.73), Math.cos(0.73)); // 약 42도 내려다봄
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const rawDt = clock.getDelta(), dt = tail ? tail.slow(Math.min(rawDt, 0.05)) : Math.min(rawDt, 0.05); // 꼬리 뺏기: 뺏는 순간 아주 짧게 멈춤
  quality.adapt(rawDt); // 느리면 화질 내리기(자른 dt 가 아니라 실제 프레임 시간으로 잰다)
  // 이동
  const { x: mx, z: mz } = input.stick();
  const ml = Math.hypot(mx, mz), run = runIn.running() || input.stickRun(); // PC Shift · 폰 조이스틱 끝까지
  myMove = Math.min(1, ml) * (run ? 1.5 : 1);
  const SPEED = T.moveSpeed * (run ? T.runMul : 1);
  // 시점 = 사용자 시점 + 냥님 쪽으로 돌려 준 만큼(mapCamera createYawAssist). 조공 자리에 멈춰 서 있을 때만 돈다
  assist.update(dt, input.yaw, ml > 0.01, pos, near?.kind === 'cat' ? myCat.center : fish.look()); // 나루 끝에서는 호수 쪽
  const yaw = input.yaw + (RULES.camera.auto ? assist.off : 0);
  { // 카메라 방향 기준으로 돌려서 움직인다(위로 밀면 화면 안쪽으로). 속도·몸 방향은 mover 가 부드럽게 따라감
    const k = ml > 0.01 ? Math.min(ml, 1) / ml : 0;
    const cy = TOP ? 0 : yaw, c = Math.cos(cy), sn = Math.sin(cy);
    if (tail) tail.stepMe(dt, pos, (mx * c + mz * sn) * k, (-mx * sn + mz * c) * k); // 꼬리 뺏기 판이 움직임·덮치기를 계산
    else mover.step(dt, pos, (mx * c + mz * sn) * k, (-mx * sn + mz * c) * k, SPEED);
  }
  if (!tail) me.setWalk(ml > 0.01 ? (run ? T.minerAnim.run : T.minerAnim.walk) * Math.min(ml, 1) : 0);
  // 걷는 땅(shared/mapPoints WALK) 안. 굴 안·입구 문턱에서는 북쪽 경계선을 넘어도 된다. 굴 벽·산·입구 소품은 광산 로컬에서 막는다
  const open = !TAIL && area.open(pos.x, pos.z); // 꼬리 뺏기: 광산 닫음
  pos.x = THREE.MathUtils.clamp(pos.x, WALK.minX + 0.5, WALK.maxX - 0.5);
  pos.z = THREE.MathUtils.clamp(pos.z, open ? -Infinity : WALK.minZ + 0.5, WALK.maxZ - 0.5);
  area.constrain(pos, 0.5);
  pushOut(pos, blockers, 0.5);
  const bodies = rivalCat ? [myCat.body(), rivalCat.body()] : [myCat.body()];
  pushOut(pos, bodies, 0.5); // 두 냥님 몸 막힘 원(서버와 같은 식 catSpot)
  train.push(pos); // 기차 몸체·내려온 차단기는 막힘(안이면 밀려남)
  me.root.position.copy(pos).setY(groundY(pos, area) + (tail?.meY() ?? 0));
  me.update(feel.frozen ? 0 : dt); swingCd -= dt; // 맞는 순간 아주 짧게 멈칫
  steps.update(dt, pos, T.moveSpeed);
  online?.update(dt, ml > 0.01 ? Math.min(ml, 1) : 0, me.root.rotation.y, run); // 내 이동 보내기(초당 5번 이하) + 남의 광부 움직이기

  // 굴 그리기 정리: 입구 구멍이 안 보이면(멀고 깡통 가게에 가림) 굴 안쪽(광석 포함)을 끄고, 굴 깊이(입구에서 12m↑) 들어가면 마을·바깥 산 몸통을 끈다(위에서 보기는 전부 켬)
  { const l = area.toLocal(pos.x, pos.z), inCave = area.mine.inside(l.x, l.z) && l.z < -12;
    mineInner.visible = TOP || (Math.abs(l.x) < 30 && l.z < 16) || !doorHidden(camera, area.toWorld); // 입구 구멍이 보이면 켬(화면 밖 띠는 three 가 뺌)
    mineHill.visible = TOP || !inCave;
    for (const o of townObjs) o.visible = TOP || !inCave;
    hideCave = !mineInner.visible; }

  // 가까운 곳
  const prevNear = near; near = null; let best = 1e9;
  myCat.fitTributeZone(catZone); // 조공 자리: 냥님 얼굴 바로 앞(거대하면 큰 밥그릇 앞)
  for (const z of zones) { // 지금 대상은 반지름·거리에 zoneKeep 여유를 줘서 경계에서 깜빡이지 않게
    const keep = z === prevNear ? T.zoneKeep : 0, d = Math.hypot(pos.x - z.pos.x, pos.z - z.pos.z) - keep;
    if (d < z.r && d < best && !(z.ore && z.ore.respawn > 0)) { best = d; near = z; }
  }
  if (!l2 && input.holding() && near?.kind === 'ore') act(); // (loop2 는 꾹 누르기를 l2.frame 이 박자마다) // F·스페이스·마우스·큰 단추를 누르고 있으면 광석만 계속 캐기(간격은 swingCd)
  const fishV = near || l2 || tail ? null : fish.view(); // 낚시 단추(나루 끝·낚시 중)
  { const lb = near && near.kind === 'ore' ? near.label : fishV?.label ?? ''; if (lb !== chipLabel) { chipLabel = lb; chipText.textContent = lb; chip.classList.toggle('on', lb !== ''); chip.classList.toggle('hot', !!fishV?.hot); } } // PC 'F 캐기' 칩: 광석·낚시만(가게·조공은 행동 카드에 글쇠 표시)
  if (!l2 && !tail) { vein.update(dt); fever.update(near?.kind === 'ore'); } // 반짝 광맥 빛기둥·깜빡임 · 신바람 막대(광석 앞에서만). loop2 는 희귀 광석이 대신
  for (const z of zones) if (z.ore && z.ore.respawn > 0) { z.ore.respawn -= dt; if (z.ore.respawn <= 0) { z.ore.hp = oreHp(z.ore.type); area.mine.ores.setVisible(z.ore.index, true); } }

  // 털 줍기
  // 온라인: 털은 서버가 정하고, 가까이 가면 서버에 줍겠다고 물어본다(개수는 서버 지갑이 알려 줌)
  const gotFur = furs.update(dt, pos, online ? online.askPick : undefined);
  if (gotFur > 0) { st.fur += gotFur; toast(`냥님 털 +${gotFur}`); }
  if (!online && !l2) feel.watch(st); // 혼자 모드: 사기·곡괭이·털 소리(온라인은 서버 지갑을 받을 때 mapOnline 이 부름)

  // 시험용 ?evolve=1: 몇 초 뒤 마지막 단계(왕냥)까지 모자란 만큼 한 번에 먹임
  if (evolveT >= 0) {
    evolveT -= dt;
    if (evolveT < 0) throwSnack(pos, true, massFromSize(GROWTH.stageSizes[KING_STAGE]) - growth.mass + 1);
  }

  // 날아가는 먹이 → 도착하면 성장
  tribFx.update(dt);
  for (let i = flies.length - 1; i >= 0; i--) {
    const f = flies[i]; f.t += dt / f.dur;
    const t = Math.min(f.t, 1);
    f.m.position.lerpVectors(f.from, f.to, t); f.m.position.y += Math.sin(t * Math.PI) * (myCat.giant.bowlMode ? 5 : 2.5 + myCat.size);
    f.m.rotation.x += dt * 12; f.m.scale.setScalar(tribFx.snackScale(t)); // 손을 떠날 때 '뿅'
    if (f.t >= 1) {
      scene.remove(f.m); flies.splice(i, 1);
      const ours = f.team === myTeam;
      tribFx.land(f.to, catOf(f.team), f.mine, ours); // 부스러기·꿀꺽·몸 꿀렁(내 것만 진하게)
      if (l2) { l2.landed(f.team, f.food ?? 0, f.mine); growth = l2.growth(myTeam); rivalGrowth = l2.growth(otherTeam(myTeam)); } // 새 한 바퀴 성장식(shared/growth expGrowSize)
      else if (!ONLINE) { // 온라인에서는 먹는 연출만. 크기는 서버가 계산한 값(cat 메시지), 털도 서버가 떨어뜨린다
        const food = f.food ?? GROWTH.foodValue.churu * T.feedMul * BOOST * (f.mine ? 1 : 0.3);
        if (ours) growth = applyFood(growth, food); else rivalGrowth = applyFood(rivalGrowth, food);
        if (ours && Math.random() < T.fur.chancePerChuru) dropFur(1);
      }
      catOf(f.team)?.fed(f.mine); // 먹는 동작 + 가끔 야옹(우리 냥님만)
    }
  }

  // 냥님 행동(mapCats.ts): 크기 따라가기·깃발·왕냥 교체·방석·밥그릇·먹기·쉬는 동작·따라보기·고화질·목소리
  myCat.update(dt, { target: tail ? tail.catSize() : ONLINE ? mySize : currentSize(growth), stage: growth.stageIndex, me: me.root.position, minerH: MINER_H, camPos: camera.position, skyBreaking: sky.breaking });
  const rTarget = ONLINE ? rivalSize : currentSize(rivalGrowth);
  rivalCat?.update(dt, { target: rTarget, stage: ONLINE ? stageOfSize(rivalSize) : rivalGrowth.stageIndex, me: me.root.position, minerH: MINER_H, camPos: camera.position, skyBreaking: false });
  const size = myCat.size;
  if (!ONLINE && !q.has('round') && !tail) roundBar.setSizes(currentSize(growth), currentSize(rivalGrowth)); // 혼자 모드 대결 띠(온라인은 서버 'cat' 값)
  if (l2) { const s = Math.floor(performance.now() / 1000 - l2.log.t0); roundBar.setSolo?.(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, `${L2R.topSize}배`); }
  npcs.update(dt, blockers, { cave: hideCave, far: TOP ? 0 : size > 25 ? 45 : 75, cam: camera.position }, train.now(), bodies); // NPC 도 닫힌 건널목 앞에서 기다림

  // 카메라: 고정 각도로 나를 따라감
  input.update(dt); // Q·E 시점
  const zoom = input.zoom;
  // 카메라 후퇴·거대 카메라는 가까운 쪽 냥님 기준(서쪽·동쪽 어느 냥님 앞이든)
  const cc = rivalCat && Math.hypot(pos.x - rivalCat.place.x, pos.z - rivalCat.place.z) < Math.hypot(pos.x - myCat.place.x, pos.z - myCat.place.z) ? rivalCat : myCat;
  const catLen = CAT_LEN * size;
  if (!TOP) {
    const head = me.root.position.clone().setY(me.root.position.y + MINER_H * 0.9);
    camRig.update(dt, camera, {
      head, yaw, zoom, pitch: input.pitch, catLen: CAT_LEN * cc.size, catY: cc.y, cat: cc.place, center: cc.center, faceR: cc.face().r,
      inMine: area.open(pos.x, pos.z), // 광산 안·문턱에서는 후퇴 안 함
      fit: (h, c) => area.fitCamera(h, c), // 굴 안에서는 벽·천장 밖으로 안 나가게
    });
    gcam.fit(camera, scene.fog as THREE.Fog | null, Math.max(size, rivalCat?.size ?? 0));
    if (RULES.camera.auto) gcam.apply(dt, camera, { size: cc.size, head, yaw, zoomRatio: zoom / CAM_ZOOM0, catY: CAT_Y, inMine: area.open(pos.x, pos.z), tilt: sky.tilt, cat: cc.place, catHead: cc.head });
    const sk = RULES.camera.shakeMul; // 흔들림은 약하게만(멀미)
    camera.position.addScaledVector(myCat.giant.shake, sk).addScaledVector(feel.shake, sk); // 거대 냥님 땅 흔들림 + 곡괭이 타격 떨림
    if (l2) camera.position.addScaledVector(l2.shake, sk); // loop2 완벽 타격 흔들림
    if (tail) camera.position.addScaledVector(tail.shake, sk); // 꼬리 뺏기 뽁·앞발 톡
    applyView(); // 거대 카메라가 바꾼 시야각에 화면 비율 보정을 다시 입힘
  } else {
  const look = q.has('all') ? new THREE.Vector3(0, 0, -2) : new THREE.Vector3(THREE.MathUtils.clamp(pos.x, WALK.minX + 4, WALK.maxX - 4), 0, pos.z - 3);
  camera.position.copy(look).addScaledVector(camOff, zoom);
  camera.lookAt(look);
  }
  // 굴 안(입구에서 4m 이상 들어간 곳)에서는 해·하늘빛을 줄여 광부도 굴빛에 맞춘다
  const dim = THREE.MathUtils.damp(hemi.intensity, area.deep(pos.x, pos.z) ? 0.45 : HEMI_BASE, 3, dt);
  hemi.intensity = dim; sun.intensity = (dim / HEMI_BASE) * SUN_BASE;
  area.caveLight(pos.x, pos.z, dt); // 굴 안 점 조명을 끈 대신 광부 밝기를 올림(mapMine.ts)
  hemi.groundColor.copy(HEMI_G0).lerp(HEMI_G1, THREE.MathUtils.smoothstep(size, 8, 45)); // 거대할 땐 아래 빛을 따뜻하게(올리브빛이 냥님 얼굴 밑에 끼는 것 방지)
  myCat.afterCamera(camera); // 그림자 판을 냥님 몸에 맞추기 · 화면 밖이면 안 그림
  rivalCat?.afterCamera(camera); // 상대: 동그라미 그림자 · 화면 밖이면 안 그림
  if (skyT >= 0) { skyT -= dt; if (skyT < 0) throwSnack(pos, true, massFromSize(GROWTH.stageSizes[GROWTH.stageSizes.length - 1]) - growth.mass + 1); } // ?sky=1
  if (sky.maybeBreak(growth.stageIndex, size)) myCat.stopEat(); // 하늘 뚫기 연출(글씨는 mapSky 가 큼직하게)
  if (!TOP) sky.update(dt, camera, size, catLen, myCat.head.z, myCat.center.x, CAT_Y);
  train.update(dt, myCat.body()); // 거대 냥님 몸 속 칸은 숨김
  guide?.update(dt, camera); // 카메라 행렬이 정해진 뒤에(화살표를 화면 자리로 옮기므로)
  l2?.frame(dt, near, input.holding(), camera); // 박자 고리·꾹 누르기·짐 HUD·등 짐·안내
  tail?.update(dt, camera); // 꼬리 뺏기: 모습·효과·화면(카메라가 정해진 뒤)
  feel.update(dt, camera); // 떨림 값(다음 프레임에 더함)·떠오르는 '+N' 자리
  fish.update(dt, camera); // 낚싯대·찌·물고기(그리기 1번)·'!'
  outfit.update(dt, l2 && near?.kind === 'cat' ? null : near, camera); // loop2 는 정장 없이 먹임(옷장 안내 안 띄움) // 연기·옷 바꾸기·광산 자동 광부복·옷장 화살표
  dayCoat.update(dt);
  if (growth.stageIndex >= KING_STAGE - 1 && (!ONLINE || GROWTH.stageSizes[KING_STAGE] <= RULES.round.targetSize)) myCat.askKing(); // 목표가 왕냥 크기 이상일 때만 미리 받음

  if (!tail) fadeSigns(camera); // (꼬리 뺏기는 글자판을 숨김) 카메라가 가까운 글자판은 투명하게(혼자·온라인 같이)
  minerLod.update(camera.position, camera); // 카메라 자리가 정해진 뒤에 광부 단계 나누기(화면 밖 광부는 안 그림)
  emotes.update(dt, camera); // 카메라 자리가 정해진 뒤에 말풍선 크기·위치
  panel.update({ near, camera, size, growth, goal: ONLINE ? RULES.round.targetSize : l2 ? L2R.topSize : undefined, l2: l2 ? { feed: l2.feedView(), tag: (z) => l2!.tag(z) } : undefined, roundFed: ONLINE ? myFed : undefined, eating: myCat.eating,
    oreMul: (i) => (vein.isOn(i) ? veinMulOf(i) : 1) * (fever.on() ? RULES.fever.valueMul : 1), // 광석 고리의 값 = 받을 값
    oreShare: (i) => online?.oreShare(i) ?? DEMO_SHARE, fish: fishV, // 두 팀이 깎은 양(온라인) · 낚시 단추
    debug: q.has('stats') ? `먹은 양 ${Math.round(growth.mass - GROWTH.M0)} · ${dayCoat.label()}\n삼각형 ${renderer.info.render.triangles} · 그리기 ${renderer.info.render.calls}` : null }); // ?stats=1: 지난 프레임 값
  renderer.render(scene, camera);
});
