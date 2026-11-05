// 게임 접착제: 광부·조작·카메라·화면·밥 던지기를 한데 묶는다. main.ts 는 setupGame 한 줄만 부른다.
import * as THREE from 'three';
import type { Gfx } from '../core/renderer';
import type { World } from '../world/index';
import type { Cat } from '../cat/cat';
import { PLACES, R } from '../core/sphere';
import { createFollowCamera } from '../core/camera';
import { createInput, PickHit } from '../core/input';
import { createKeys } from '../core/keys';
import { toSolids } from '../miner/collide';
import { RULES } from '../../shared/rules';
import { createMiner } from '../miner/miner';
import { MinerController } from '../miner/controller';
import { createHud } from '../ui/hud';
import { game, flight } from './state';
import { createFx } from './fx';
import { createFoodThrower } from './food';
import { createTutorial } from './tutorial';
import { kstHour } from '../world/sky';

const SAY: Record<string, string> = { hi: '안녕!', love: '좋아', sleepy: '졸려', cheer: '최고!' };

export function setupGame(gfx: Gfx, world: World, cat: Cat) {
  const { scene, camera } = gfx;
  const cam = createFollowCamera(camera);
  const fx = createFx(scene);
  const thrower = createFoodThrower(scene, cat, fx, camera);

  const miner = createMiner(0xffd54a);
  scene.add(miner.root);
  const me = new MinerController(miner, PLACES.spawn, PLACES.mine);
  me.solids = toSolids(world.colliders);
  // 고양이 몸(발자국) = 몸 앞뒤 원 두 개. 크기는 늘 baseLength x 몸집 배율에서 나온다
  const catSize = () => RULES.cat.baseLength * cat.root.scale.x;
  const catSolids = [{ dir: new THREE.Vector3(), radius: 0 }, { dir: new THREE.Vector3(), radius: 0 }];
  me.dynamicSolids = catSolids;
  const updateCatSolids = () => {
    const sz = catSize();
    [-1, 1].forEach((sgn, i) => {
      catSolids[i].dir.set(0, 0, sgn * 0.22 * sz).applyQuaternion(cat.root.quaternion).add(cat.root.position).normalize();
      catSolids[i].radius = 0.27 * sz;
    });
  };
  /** 고양이 몸 가장자리까지 남은 거리(광부 몸 반지름 뺌) */
  const catGap = () => {
    updateCatSolids();
    const d = me.dir;
    return Math.min(...catSolids.map((s) => Math.acos(Math.min(1, d.dot(s.dir))) * R - s.radius)) - RULES.miner.bodyRadius;
  };
  const feedReady = () => catGap() <= RULES.cat.feedReach + catSize() * 0.5;
  let pendingFeed = false, engaged = 0;

  const box = new THREE.Box3(), size = new THREE.Vector3(), c = new THREE.Vector3(), tmp = new THREE.Vector3();
  const rocks = () => world.pickables.filter((p) => p.kind === 'rock');
  const info = (o: THREE.Object3D) => {
    box.setFromObject(o); box.getCenter(c); box.getSize(size);
    const radius = THREE.MathUtils.clamp(Math.max(size.x, size.z) / 2, 0.3, 3);
    const center = c.clone();
    return { center, top: center.clone().addScaledVector(center.clone().normalize(), size.y / 2), radius };
  };
  /** 서는 자리: 바위·교환소 앞쪽(+z)에 서서 그쪽을 본다 */
  const standAt = (frame: THREE.Group, o: THREE.Object3D, gap: number) => {
    const i = info(o);
    const lc = frame.worldToLocal(i.center.clone());
    return { stand: frame.localToWorld(new THREE.Vector3(lc.x, 0, lc.z + i.radius + gap)), face: i.center, radius: i.radius };
  };
  
  const toScreen = (p: THREE.Vector3) => {
    tmp.copy(p).project(camera);
    return { x: (tmp.x * 0.5 + 0.5) * window.innerWidth, y: (-tmp.y * 0.5 + 0.5) * window.innerHeight };
  };

  // ---------- 화면 ----------
  const hud = createHud(document.getElementById('ui')!, {
    onEmote(id) {
      const s = toScreen(miner.root.position.clone().addScaledVector(me.dir, 0.7));
      hud.floatText(s.x, s.y, SAY[id] ?? '', 'say'); miner.hop();
    },
    onFeed: () => tryFeed(true),
    onCatView: () => { cam.toggleCatView(); },
    onBuy(kind) { if (game.buy(kind)) { miner.hop(); } },
    onShopClose: () => hud.closeShop(),
    onAction: (down) => doAction(down, true),
  });
  game.subscribe((s) => hud.setState(s));

  /** 밥 주기: 고양이 바로 앞에서만. 멀면 (walk=true 일 때) 고양이 앞으로 걸어가서 자동으로 준다 */
  function tryFeed(walk: boolean) {
    if (!game.hasFood()) { pendingFeed = false; hud.toast('밥이 없어요! 바위 캐서 교환소로'); return; }
    if (feedReady()) { pendingFeed = false; feed(); return; }
    hud.toast('고양이 앞으로 가요');
    if (!walk) return;
    cam.setCatView(false);
    const m = thrower.mouthPosition(new THREE.Vector3());
    me.walkTo(m.normalize(), 0.05);
    pendingFeed = true;
  }
  function feed() {
    const kind = game.takeFood();
    if (!kind) return;
    me.stop(); me.faceAt(cat.root.position);
    engaged = 4;
    miner.hop();
    flight.count++;
    const from = miner.root.position.clone().addScaledVector(me.dir, 0.3);
    thrower.throwFood(from, kind === 'churu', () => {
      game.addFeed(); flight.count--;
      const m = thrower.mouthPosition(new THREE.Vector3());
      const s = toScreen(m);
      hud.floatText(s.x, s.y - 20, '냠냠!', 'say');
    });
  }

  // ---------- 광부 이벤트 ----------
  me.events.onHit = (id) => {
    const rock = rocks().find((r) => r.id === id);
    const r = game.mine();
    const idx = Number((id ?? '').replace('rock-', ''));
    if (!Number.isNaN(idx)) world.hitRock(idx);
    const pos = rock ? info(rock.object).top : miner.root.position.clone();
    const up = pos.clone().normalize();
    fx.burst('spark', pos, up, r.gem ? 10 : 4, r.gem ? 0xffd54a : 0xdfe6f5, r.gem ? 0.22 : 0.14, 1.4, 0.5);
    fx.burst('dot', pos, up, 3, 0xb9a98a, 0.18, 0.8, 0.5);
    const s = toScreen(pos);
    hud.floatText(s.x, s.y - 10, r.gem ? `+${r.stones}` : '+1', r.gem ? 'gem' : '');
  };
  me.events.onArrive = (kind) => { if (kind === 'shop') hud.openShop(); };


  // ---------- 조작 ----------
  let petAcc = 0, lastLook = 0;
  const joyVec = { x: 0, y: 0 };
  const input = createInput(gfx.renderer.domElement, camera, world.pickables, {
    onTap(hit: PickHit | null) {
      hud.closeEmotes();
      if (hud.isShopOpen()) { hud.closeShop(); return; }
      if (!hit) return;
      if (hit.kind === 'cat') { tryFeed(true); return; }
      pendingFeed = false;
      cam.setCatView(false);
      if (hit.kind === 'ground') me.walkTo(hit.point);
      else if (hit.kind === 'rock') { const t = standAt(world.frames.mine, hit.object, 0.55); me.hitRock(t.stand, hit.id ?? '', 0.05, t.face); }
      else if (hit.kind === 'shop') { const t = standAt(world.frames.shop, hit.object, 0.9); me.walkTo(t.stand, 0.05, 'shop', undefined, t.face); }
    },
    onHoldStart(hit) { if (hit.kind === 'rock') { cam.setCatView(false); const t = standAt(world.frames.mine, hit.object, 0.55); me.holdRock(true, t.stand, hit.id ?? '', 0.05, t.face); } },
    onHoldEnd: () => me.holdRock(false),
    onPet(hit, dx, dy) {
      petAcc += Math.hypot(dx, dy);
      if (petAcc > 70) {
        petAcc = 0;
        fx.burst('heart', hit.point, hit.point.clone().normalize(), 2, 0xff8fb1, 0.12 + camera.position.distanceTo(hit.point) * 0.01, 0.8, 1);
        engaged = 2;
      }
    },
    onPinch: (ratio) => cam.pinch(ratio),
    onLook(dx, dy) { cam.rotate(dx * 0.006, dy * 0.004); lastLook = performance.now(); },
    onMove(x, y) { joyVec.x = x; joyVec.y = y; },
  }, document.getElementById('ui')!);
  const keys = createKeys({
    blocked: () => hud.isShopOpen(),
    onAction: (down) => doAction(down, false),
    onEscape: () => hud.closeShop(),
  });

  // ---------- 상황 행동: 가까운 바위 캐기 / 교환소 열기 / 고양이 앞이면 밥 주기 ----------
  type Near = { kind: 'rock'; id: string; center: THREE.Vector3 } | { kind: 'shop' } | null;
  function nearAction(): Near {
    const p = miner.root.position;
    let best: Near = null, bd: number = RULES.miner.reach;
    for (const r of rocks()) {
      const wp = r.object.getWorldPosition(new THREE.Vector3());
      const d = wp.distanceTo(p);
      if (d < bd) { bd = d; best = { kind: 'rock', id: r.id ?? '', center: wp }; }
    }
    if (world.shopCounter.distanceTo(p) < bd) best = { kind: 'shop' };
    return best;
  }
  function doAction(down: boolean, fromButton: boolean) {
    if (!down) { me.actionMine(false); return; }
    if (hud.isShopOpen()) return;
    const n = nearAction();
    if (n?.kind === 'rock') { pendingFeed = false; cam.setCatView(false); me.actionMine(true, n.id, n.center); }
    else if (n?.kind === 'shop') { me.stop(); hud.openShop(); }
    else if (!fromButton) tryFeed(false);
  }

  // ---------- 안내 ----------
  const tut = createTutorial(scene, camera, hud, (step) => {
    if (step === 0) {
      let best: THREE.Vector3 | null = null, bd = Infinity;
      for (const r of rocks()) { const t = info(r.object).top; const d = t.distanceTo(miner.root.position); if (d < bd) { bd = d; best = t; } }
      return best ?? PLACES.mine.clone().multiplyScalar(R + 0.5);
    }
    if (step === 1) { const s = world.pickables.find((p) => p.kind === 'shop'); return s ? info(s.object).top : PLACES.shop.clone().multiplyScalar(R + 1); }
    return PLACES.catPark.clone().multiplyScalar(R + catSize() * 0.9);
  });

  // ---------- 매 프레임 ----------
  cam.setCatScale(catSize());
  world.setShadowExtent(Math.max(3, catSize() * 1.8));
  const occl = () => [...rocks().map((r) => r.object), ...world.pickables.filter((p) => p.kind === 'shop').map((p) => p.object)]
    .map((o) => { const i = info(o); return { c: i.center, r: i.radius * 0.9 }; });
  cam.setOccluders(occl());
  const nightOf = (h: number) => { // 하늘 담당의 시각표와 같은 모양(밤 1, 낮 0)
    const k = [[0, 1], [5.5, 1], [7, 0.15], [9, 0], [16, 0], [17.5, 0.25], [19, 0.8], [20.5, 1], [24, 1]];
    for (let i = 1; i < k.length; i++) if (h <= k[i][0]) return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * ((h - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
    return 1;
  };
  function update(dt: number) {
    // 이동 입력: 키보드가 있으면 키보드, 아니면 조이스틱
    const k = keys.move();
    const useKey = keys.any() && (k.x !== 0 || k.y !== 0);
    const mvx = useKey ? k.x : joyVec.x, mvy = useKey ? k.y : joyVec.y;
    me.camHeading.copy(cam.heading);
    me.setMove(mvx, mvy, useKey && k.run);
    if (keys.turn()) cam.rotate(keys.turn() * 1.8 * dt, 0);
    const manual = Math.hypot(mvx, mvy) > 0.05;
    if (manual) { pendingFeed = false; if (cam.isCatView()) cam.setCatView(false); }
    const dragging = performance.now() - lastLook < 800;
    me.update(dt);
    const feedNow = feedReady();
    if (pendingFeed) { if (feedNow) { pendingFeed = false; feed(); } else if (!me.walking) { pendingFeed = false; hud.toast('고양이 앞까지 못 갔어요. 다시 눌러요'); } }
    hud.setFeedReach(feedNow);
    const na = nearAction();
    hud.setAction(hud.isShopOpen() ? null : na?.kind === 'rock' ? '캐기' : na?.kind === 'shop' ? '교환' : null);
    miner.setNight(nightOf(kstHour(new Date())));
    cam.update(dt, miner.root.position, me.fwd, !manual && !dragging && me.walking ? 1.8 : 0);
    const near = miner.root.position.distanceTo(cat.root.position) < 6 + catSize() * 2;
    engaged = Math.max(0, engaged - dt);
    cat.setLookTarget(near ? miner.root.position.clone().addScaledVector(me.dir, 0.2) : null, engaged > 0);
    thrower.update(dt);
    fx.update(dt);
    tut.update(dt, hud.isShopOpen());
    hud.setCatViewActive(cam.isCatView());
  }

  return { update, me, miner, cam, hud, input, feed, keys, feedReady, catGap, nearAction, state: game };
}
