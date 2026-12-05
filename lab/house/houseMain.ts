// 거실 품질 견본(lab/house.html): 한국 아파트 거실 한 구석을 실제 게임 화면으로 — 앞으로 나올 집고양이 말썽 게임의 품질 기준.
// 주소 값: ?view=eye|back|room|top|kitchen(처음 시점) · ?tm=agx|neutral(톤 매핑) · ?ui=0(단추 숨김, 사진용) · ?stats=1(삼각형·그리기·받은 양)
//          ?cat=0 · ?butler=0(빼고 보기) · ?probe=0(빛 탐침 끄기, 비교용)
//          ?play=1 = 놀이: 내가 조작하는 고양이(lab/catmove/catPlayer) + 물리 물건 13개(catPhysics) — catHouse.ts. 집사 연결 house.human(HumanWorld)
//          말썽 게이지 가득 → 현관 탈출 장면(houseEscape.ts: 아빠가 쓰레기 버리러 문을 연 틈) → 같은 화면에서 시장으로 이어짐(houseToMarket.ts, 시장 자산은 거실 하는 동안 미리 받음)
//          ?market=0 = 골목 뒤 거실 이김 카드 · ?escape=1(옛 ?outro=1) = 어른 고양이로 열어 바로 탈출 장면(시험)
//          사이트 입구 /play/(또는 ?title=1) = 시작 화면(lab/quick/quickTitle: [빠른 판] [이야기]) · ?quick=1 = 빠른 판 바로(lab/quick/quickFlow) · ?play=1 = 이야기 바로(예전 그대로)
//          이야기 '아빠, 나 좀 봐 줘'(12-03): [시작] 뒤 시작 장면(houseIntro, ?intro=1 = 늘) · 자막 끄기 ?story=0(src/ui/storyLine)
// 조립: houseRoom(구운 방) → houseActors(고양이·집사) → houseLight(빛 탐침·해·그림자) → houseView(시점·회전)
import { loadStep, loadDone } from './houseLoad'; // 맨 먼저: fetch 를 감싸 받은 양을 셈
import * as THREE from 'three';
import { loadRoom, HouseMeta } from './houseRoom';
import { captureProbe, applyEnv, makeSun, contactShadow } from './houseLight';
import { loadCat, loadButler, catUrl } from './houseActors';
import { createViews, ViewName } from './houseView';
import type { CatHouse } from './catHouse';
import type { Human } from './human';
import { HR } from '../../shared/houseScale';
import { RULES } from '../../shared/rules';
import { urlNum } from '../../shared/urlNum';
import { quickView } from '../quick/quickView';
import '../../src/ui/juaFont'; // 글꼴 규칙은 첫 화면과 같이(놀이 코드를 따로 받게 된 뒤에도 시작 화면 글자가 처음부터 주아로)
import type { QuickHooks } from './catHouse';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const info = document.getElementById('info')!;
const bar = document.getElementById('bar')!;
if (q.get('ui') === '0') document.body.classList.add('clean');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// 셰이더 오류 검사(링크 상태·로그 읽기)는 개발 때만: 켜 두면 새 셰이더마다 그 자리에서 컴파일이 끝날 때까지 기다려 시작·첫 와르르가 멈칫함(12-04 최적화, 화면은 같음). ?glcheck=1 = 늘 검사
renderer.debug.checkShaderErrors = import.meta.env.DEV || new URLSearchParams(location.search).has('glcheck');
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.localClippingEnabled = true; // 방 전체 시점의 천장 자르기(재질마다)
renderer.shadowMap.type = THREE.PCFShadowMap;
const TM = { agx: THREE.AgXToneMapping, neutral: THREE.NeutralToneMapping } as const;
let tm: keyof typeof TM = q.get('tm') === 'agx' ? 'agx' : 'neutral'; // Neutral 이 기본: AgX 는 고양이 털·마루가 희멀겋게 빠짐(shots/house/tonemap-agx-vs-neutral.png)
renderer.toneMapping = TM[tm];

const sitePlay = location.pathname.startsWith('/play'); // 사이트 입구 /play/ = 이 페이지(vercel.json rewrite)
/** title = 시작 화면 · story = 이야기 판 · quick = 빠른 판 · null = 거실 견본(시점 단추) */
const mode: 'title' | 'story' | 'quick' | null = q.has('quick') ? 'quick' : q.has('title') || (sitePlay && !q.has('play')) ? 'title' : q.has('play') || sitePlay ? 'story' : null;
const play = mode !== null;
const escapeNow = q.has('escape') || q.has('outro');
if (play && escapeNow && !q.has('stage') && !q.has('scale')) location.replace(location.href + '&stage=2'); // 탈출 장면 시험(?escape=1): 어른 고양이로 다시 엶
if (play) { document.body.classList.add('play'); Object.assign(info.style, { top: 'auto', bottom: '4px', left: '50%', transform: 'translateX(-50%)', fontSize: '10px' }); } // 왼쪽 위는 오늘의 말썽 목록
// 사이트에서 들어온 놀이: 첫 터치·클릭에 전체 화면(브라우저가 사용자 동작 때만 허락함. 아이폰 Safari 는 기능이 없어 그냥 넘어감 · 시험 자동화는 ?fs=0)
if (play && q.get('fs') !== '0' && document.documentElement.requestFullscreen) {
  addEventListener('pointerdown', () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); }, { once: true, capture: true });
}
const scene = new THREE.Scene();
// 놀이 코드(고양이 조작·물리·집사·안내 글)는 시작 화면에 안 쓰므로 따로 받음(12-04 최적화: 시작 화면까지 받는·읽는 JS 줄임). 시작 화면에선 뜬 뒤 미리 받아 둠
// 판 도중 받는 코드 조각(탈출·시장 넘어가기): 못 받으면(망 끊김·그 사이 새로 올림) 두 번 더 해 보고, 그래도 안 되면 새로 고침(시작 화면) — 게이지 가득 뒤 멈춘 채 남지 않게(12-04)
const lateMod = <T,>(f: () => Promise<T>, n = 2): Promise<T> => f().catch((e) => {
  if (n > 0) return new Promise<T>((r) => setTimeout(() => r(lateMod(f, n - 1)), 800));
  console.warn('[조각 받기 실패 → 새로 고침]', e); location.reload(); return new Promise<T>(() => {});
});
const playMods = () => Promise.all([import('./catHouse'), import('./human'), import('./houseTip'), import('./goalHud')]);
const camera = new THREE.PerspectiveCamera(50, 1, 0.03, 300);

async function main() {
  const t0 = performance.now();
  const meta: HouseMeta = await (await fetch('/models/house-meta.json')).json();
  renderer.toneMappingExposure = Math.pow(2, meta.exposure);
  const [room, cat, butler] = await Promise.all([
    loadRoom(meta),
    q.get('cat') === '0' || (play && mode !== 'title') ? null : loadCat(meta, catUrl(q)), // 시작 화면: 소파에서 조는 고양이
    q.get('butler') === '0' || play ? null : loadButler(meta), // 놀이에서는 움직이는 집사(human.ts)
  ]);
  scene.add(room.group);
  loadStep(0.5);

  // 빛 탐침: 고양이 자리·집사 자리에서 방을 찍어 환경맵으로(고양이·집사는 아직 안 넣은 상태)
  const catAt = new THREE.Vector3(meta.cat.pos[0], 0.22, meta.cat.pos[2]);
  const butAt = new THREE.Vector3(meta.butler.pos[0], 0.85, meta.butler.pos[2]);
  const mid = new THREE.Vector3(-0.2, 0.6, 0.2); // 반사용(방 가운데)
  const pCat = captureProbe(renderer, scene, catAt);
  const pBut = captureProbe(renderer, scene, butAt);
  const pMid = captureProbe(renderer, scene, mid, 256);
  const pMid2 = captureProbe(renderer, scene, new THREE.Vector3(4.6, 0.6, -0.3), 256); // 식탁·주방 쪽 반사(11-23 LDK)
  room.setEnv(pMid.cube, pMid2.cube);
  if (q.get('probe') !== '0') {
    for (const m of room.dyn) applyEnv(m, pCat.env);
  }
  loadStep(0.6);
  const sun = makeSun(meta, scene);
  if (q.get('dbg') === 'nocatch') sun.catcher.visible = false;
  if (q.get('dbg') === 'lm') room.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial; if (m?.lightMap) { m.map = null; m.color.set(0xffffff); m.needsUpdate = true; } });

  if (cat && mode === 'title') { // 시작 화면: 소파 위 식빵 자세로 눈 감고 졺(빛은 소파 쪽 탐침)
    const T = RULES.quick.title;
    cat.root.position.set(T.cat[0], T.cat[1], T.cat[2]); cat.root.rotation.y = T.catYaw * Math.PI / 180;
    cat.setShape('eyes_closed', 1);
    scene.add(cat.root);
    applyEnv(cat.root, pBut.env, 0.85);
  } else if (cat) {
    scene.add(cat.root);
    if (q.get('probe') !== '0') applyEnv(cat.root, pCat.env, urlNum(q, 'catenv', 0.85, 0, 3)); // Cycles 참고 렌더와 견줘 맞춘 값(더 세면 털이 희멀게짐)
    const blob = contactShadow(0.42, 0.3, 0.5);
    blob.position.set(meta.cat.pos[0], meta.cat.pos[1] + 0.002, meta.cat.pos[2]);
    blob.rotation.z = Math.atan2(meta.cat.face[0], meta.cat.face[1]) + Math.PI / 2;
    scene.add(blob);
  }
  if (butler) {
    scene.add(butler.root);
    if (q.get('probe') !== '0') applyEnv(butler.root, pBut.env);
    for (const dx of [-0.12, 0.12]) {
      const f = contactShadow(0.16, 0.26, 0.45);
      f.position.set(meta.butler.pos[0] + dx, 0.002, meta.butler.pos[2] - 0.45);
      scene.add(f);
    }
  }

  // 놀이: 고양이 조작·물리 물건(카메라는 고양이 조작이 맡음). 이야기 판·빠른 판 같이 씀(quick = 빠른 판 고리)
  let house: CatHouse | null = null;
  let human: Human | null = null;
  const buildHouse = async (quick?: QuickHooks) => {
    const [{ createCatHouse }, { createHuman }] = await playMods();
    const h = house = await createCatHouse({
      renderer, scene, camera, canvas, meta, room, catUrl: catUrl(q), withButler: !!butler, quick,
      touchUi: matchMedia('(pointer: coarse)').matches || q.get('device') === 'touch',
    });
    (window as unknown as { __house: unknown }).__house = h;
    if (quick && q.get('rooms') !== '0') { // 빠른 판 아이방 단계(rules quick.stage.kids): 판 전에 복도·아이방을 받아 둠(거실 단계는 판 시작 뒤 뒤에서)
      const { load } = await import('../quick/quickSave');
      if (load().lv.size >= RULES.quick.stage.kids) await h.rooms.load();
      if (load().lv.size >= RULES.quick.stage.study) await h.rooms.loadStudy(); // 11-28 서재 단계(+3)
      if (load().lv.size >= RULES.quick.stage.bed) await h.rooms.loadBed(); // 11-28 안방 단계(+4)
    }
    loadStep(0.8);
    if (q.get('butler') !== '0') { // 움직이는 집사: 일과 → 소리 듣고 옴 → 보면 쫓음 → 잡으면 방석으로 → 물건 치움
      human = await createHuman(scene, room, h.human, { env: pBut.env });
      h.attachHuman(human);
      h.setOnRestart(() => { // 항복·저녁 장면 뒤에는 집사를 새로 만듦
        human?.dispose(); human = null;
        void createHuman(scene, room, h.human, { env: pBut.env }).then((nh) => { human = nh; h.attachHuman(nh); (window as unknown as { __human: unknown }).__human = nh; });
      });
      (window as unknown as { __human: unknown }).__human = human;
    }
    // 놀이 장면의 셰이더를 한꺼번에 뒤에서 컴파일하고 기다림(12-04 최적화): 첫 화면들에서 하나씩 멈춰 가며 컴파일하던 것을 여러 개 동시에(그림은 같음)
    await renderer.compileAsync(scene, camera).catch(() => {});
    resize();
    return h;
  };
  const stopHouse = () => { renderer.setAnimationLoop(null); human?.dispose(); human = null; };
  const startStory = async (intro = q.has('intro')) => {
    const house0 = await buildHouse();
    // 시작 장면(12-03 이야기 '아빠, 나 좀 봐 줘' — houseIntro): 시작 화면 [시작] 뒤(두 번째 판부터 자동 건너뜀) · ?intro=1 = 늘 보기(시험)
    const introP = intro ? import('./houseIntro').then((m) => m.playIntro({ house: house0, human: () => human, camera, force: q.has('intro') })) : undefined;
    const [, , { createTip }, { createGoalHud }] = await playMods();
    createTip(house0, introP); // 시작 뒤 한 줄 안내(시작 장면 뒤 · 첫 말썽에 사라짐)
    createGoalHud(house0); // 게이지 밑 '다음 목표' 한 줄(서재 → 안방 → 현관 탈출까지 말썽 N점 더 · 방이 열리면 알림·화살표)
    // 말썽 게이지 가득(또는 ?escape=1 이면 바로): 판 시계 멈춤 → 현관 탈출 장면(아빠가 쓰레기 버리러 문을 엶 → 고양이가 뛰어나감 → 골목) → 시장 · [한 판 더] = 되돌림
    let escH: { stop(): void; release(): void } | null = null;
    const toMarketOn = q.get('market') !== '0';
    const goMarket = () => { // 골목 뒤 → 시장(이김 표시만, 카드는 시장 끝에 한꺼번에)
      house0.round.winQuiet(false);
      void lateMod(() => import('./houseToMarket')).then((t) => t.toMarket({ renderer, scene, camera, canvas, meta, house: house0, outro: escH!, q, info, catUrl: catUrl(q), stopHouse }));
    };
    const escape = () => {
      if (escH) return;
      house0.round.freeze(true);
      void lateMod(() => import('./houseEscape')).then((o) => {
        escH = o.playEscape({ renderer, scene, camera, room, meta, house: house0, human: () => human,
          onDone: () => { dispatchEvent(new Event('house-outro-done')); if (toMarketOn) goMarket(); else house0.round.winQuiet(); } });
        (window as unknown as { __outro: unknown }).__outro = escH;
      });
    };
    if (toMarketOn) setTimeout(() => void import('./houseToMarket').then((t) => t.prefetchMarket()), RULES.houseMarket.fromHouse.prefetch * 1000); // 시장 자산 미리 받기(처음 받는 양에 안 들어감)
    house0.round.onAgain(() => { escH?.stop(); escH = null; });
    house0.onFull(escape); if (escapeNow) setTimeout(escape, 600);
  };
  const startQuick = async () => {
    const { startQuick: sq } = await import('../quick/quickFlow');
    await sq({ renderer, scene, camera, canvas, q, info, catUrl: catUrl(q), buildHouse: (h) => buildHouse(h), stopHouse });
  };
  if (mode === 'story') await startStory();
  if (mode === 'quick') await startQuick();
  if (mode === 'title') { // 시작 화면: 고른 뒤 조는 고양이를 치우고 놀이를 만듦(받는 동안 장면은 그대로) · 사이트 /play/ 는 주소를 그대로 둠(새로 고침 = 시작 화면, 12-04 점검)
    void import('../quick/quickTitle').then((t) => t.showTitle({ camera, canvas })).then(async ({ pick, close }) => {
      if (pick === 'story') { const st = q.get('story') === '0' ? '&story=0' : ''; if (!location.pathname.startsWith('/play')) history.replaceState(null, '', `${location.pathname}?play=1${q.get('fs') ? '&fs=' + q.get('fs') : ''}${q.get('device') ? '&device=' + q.get('device') : ''}${st}`); await startStory(true); }
      else await startQuick();
      if (cat) scene.remove(cat.root);
      close();
    });
  }
  const views = play ? null : createViews(meta, camera, canvas);
  const first = (q.get('view') as ViewName) || 'back';
  resize();
  views?.go(first in meta.views ? first : 'back', true);
  loadStep(0.95);

  // 단추: 시점 3개 + 톤 매핑
  const names: [ViewName, string][] = ([['eye', '고양이 눈높이'], ['back', '고양이 뒤'], ['kitchen', '주방'], ['room', '집 전체'], ['top', '위에서']] as [ViewName, string][]).filter(([n]) => n in meta.views);
  const btns: HTMLButtonElement[] = [];
  for (const [n, label] of names) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => { views?.go(n); mark(); };
    bar.appendChild(b); btns.push(b);
  }
  const tmBtn = document.createElement('button');
  tmBtn.className = 'tm';
  tmBtn.onclick = () => { tm = tm === 'agx' ? 'neutral' : 'agx'; renderer.toneMapping = TM[tm]; scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material; if (m) m.needsUpdate = true; }); mark(); };
  bar.appendChild(tmBtn);
  function mark() {
    names.forEach(([n], i) => btns[i].classList.toggle('on', views?.current() === n));
    tmBtn.textContent = tm === 'agx' ? '색: AgX' : '색: Neutral';
  }
  mark();

  const ceilingCut = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6)];
  room.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && o.name !== 'sky') m.clippingPlanes = ceilingCut; });
  const clock = new THREE.Timer();
  let frames = 0;
  renderer.setAnimationLoop(() => {
    clock.update();
    const dt = Math.min(clock.getDelta(), 0.05);
    quickView.tick?.(dt); // 빠른 판·시작 화면(카메라·판 시계)
    if (quickView.scene && quickView.camera) { renderer.render(quickView.scene, quickView.camera); return; } // 강화소 받침대 장면
    if (quickView.pause) { renderer.render(scene, camera); return; } // 정산: 멈춘 장면
    views?.update(dt);
    house?.update(dt);
    human?.update(dt);
    const outsideOn = views?.current() !== 'room' && views?.current() !== 'top';
    for (const o of room.outside) if (o.name !== 'sky') o.visible = outsideOn; // 방 전체: 바깥 아파트만 숨김(하늘은 둠)
    // 방 전체(위에서 내려다봄): 천장 높이 근처를 잘라 천장 매입등·커튼 박스가 허공에 떠 보이지 않게
    ceilingCut[0].constant = outsideOn ? 1e6 : meta.room.h - 0.02;
    cat?.update(dt);
    butler?.update(dt);
    renderer.render(scene, camera);
    if (frames === 2) { loadDone(); if (mode === 'title') void playMods(); } // 두 화면을 그린 뒤 로딩 화면을 치움 · 시작 화면이면 놀이 코드를 뒤에서 미리 받음
    if (++frames === 30) report(t0, { 방: room.group, 고양이: cat?.root ?? house?.player.cat.root, 집사: butler?.root });
    if (play && q.get('stats') === '1' && house && frames % 15 === 0) {
      const r = renderer.info.render, s = house.player.state;
      info.textContent = `${s.mode} · ${s.speed.toFixed(2)}m/s · 삼각형 ${r.triangles} · 그리기 ${r.calls} · 깨어 있는 물건 ${house.physics.awakeCount()}`;
    }
  });
  window.addEventListener('resize', () => { resize(); views?.resize(); });
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  if (play) { camera.fov = camera.aspect < 1 ? HR.cam.fovTall : HR.cam.fov; camera.near = HR.cam.near; }
  camera.updateProjectionMatrix();
}

/** 숫자 재기: 화면 한 장의 삼각형·그리기 횟수, 처음 받은 양(모델·텍스처·json) */
function report(t0: number, parts: Record<string, THREE.Object3D | undefined>) {
  const r = renderer.info.render;
  const each = Object.entries(parts).filter(([, o]) => o).map(([k, o]) => {
    let tri = 0, n = 0;
    o!.traverse((m) => {
      const g = (m as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      if (!(m as THREE.Mesh).isMesh || !g || !m.visible) return;
      tri += (g.index ? g.index.count : g.getAttribute('position').count) / 3; n++;
    });
    return `${k} ${Math.round(tri)}삼각형/${n}개`;
  }).join(' · ');
  let bytes = 0;
  const files: string[] = [];
  for (const e of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) {
    if (/\/models\//.test(e.name)) { const b = e.transferSize || e.encodedBodySize; bytes += b; files.push(`${e.name.split('/').pop()} ${(b / 1024).toFixed(0)}KB`); }
  }
  const msg = `삼각형 ${r.triangles} · 그리기 ${r.calls} · 받은 양 ${(bytes / 1048576).toFixed(2)}MB · 준비 ${((performance.now() - t0) / 1000).toFixed(1)}s`;
  console.log('[house]', msg, '|', each, '|', files.join(', '));
  if (q.get('stats') === '1') info.textContent = msg;
}

main().catch((e) => { info.textContent = '불러오기 실패: ' + e.message; console.error(e); });
