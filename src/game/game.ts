// 게임 접착제: 광부·조작·카메라·화면·밥 던지기를 한데 묶는다. main.ts 는 setupGame 한 줄만 부른다.
import * as THREE from 'three';
import type { Gfx } from '../core/renderer';
import type { World } from '../world/index';
import type { Cat } from '../cat/cat';
import { PLACES, R } from '../core/sphere';
import { createFollowCamera } from '../core/camera';
import { createInput, PickHit } from '../core/input';
import { createMiner } from '../miner/miner';
import { MinerController } from '../miner/controller';
import { createHud } from '../ui/hud';
import { game, flight } from './state';
import { createFx } from './fx';
import { createFoodThrower } from './food';
import { createTutorial } from './tutorial';
import { kstHour } from '../world/sky';

const LOOK_RANGE = 20; // 이 안에 들어오면 고양이가 내 광부를 본다
const SAY: Record<string, string> = { hi: '안녕!', love: '좋아', sleepy: '졸려', cheer: '최고!' };

export function setupGame(gfx: Gfx, world: World, cat: Cat) {
  const { scene, camera } = gfx;
  const cam = createFollowCamera(camera);
  const fx = createFx(scene);
  const thrower = createFoodThrower(scene, cat, fx, camera);

  const miner = createMiner(0xffd54a);
  scene.add(miner.root);
  const me = new MinerController(miner, PLACES.spawn, PLACES.mine);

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
    onFeed: () => feed(),
    onCatView: () => { cam.toggleCatView(); },
    onBuy(kind) { if (game.buy(kind)) { miner.hop(); } },
    onShopClose: () => hud.closeShop(),
  });
  game.subscribe((s) => hud.setState(s));

  function feed() {
    const kind = game.takeFood();
    if (!kind) { hud.toast('밥이 없어요! 바위 캐서 교환소로'); return; }
    miner.hop();
    flight.count++;
    const from = miner.root.position.clone().addScaledVector(me.dir, 0.4);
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
  let petAcc = 0;
  const input = createInput(gfx.renderer.domElement, camera, world.pickables, {
    onTap(hit: PickHit | null) {
      hud.closeEmotes();
      if (hud.isShopOpen()) { hud.closeShop(); return; }
      if (!hit) return;
      if (hit.kind === 'cat') { feed(); return; }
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
        fx.burst('heart', hit.point, hit.point.clone().normalize(), 2, 0xff8fb1, 0.4 + camera.position.distanceTo(hit.point) * 0.02, 1.2, 1);
      }
    },
    onPinch: (ratio) => cam.pinch(ratio),
  });

  // ---------- 안내 ----------
  const tut = createTutorial(scene, camera, hud, (step) => {
    if (step === 0) {
      let best: THREE.Vector3 | null = null, bd = Infinity;
      for (const r of rocks()) { const t = info(r.object).top; const d = t.distanceTo(miner.root.position); if (d < bd) { bd = d; best = t; } }
      return best ?? PLACES.mine.clone().multiplyScalar(R + 0.5);
    }
    if (step === 1) { const s = world.pickables.find((p) => p.kind === 'shop'); return s ? info(s.object).top : PLACES.shop.clone().multiplyScalar(R + 1); }
    return PLACES.catPark.clone().multiplyScalar(R + 5);
  });

  // ---------- 매 프레임 ----------
  cam.setCatScale(1);
  world.setShadowExtent(16);
  const occl = () => [...rocks().map((r) => r.object), ...world.pickables.filter((p) => p.kind === 'shop').map((p) => p.object)]
    .map((o) => { const i = info(o); return { c: i.center, r: i.radius * 0.9 }; });
  cam.setOccluders(occl());
  const nightOf = (h: number) => { // 하늘 담당의 시각표와 같은 모양(밤 1, 낮 0)
    const k = [[0, 1], [5.5, 1], [7, 0.15], [9, 0], [16, 0], [17.5, 0.25], [19, 0.8], [20.5, 1], [24, 1]];
    for (let i = 1; i < k.length; i++) if (h <= k[i][0]) return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * ((h - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
    return 1;
  };
  function update(dt: number) {
    me.update(dt);
    miner.setNight(nightOf(kstHour(new Date())));
    cam.update(dt, miner.root.position, me.fwd);
    const near = miner.root.position.distanceTo(cat.root.position) < LOOK_RANGE;
    cat.setLookTarget(near ? miner.root.position.clone().addScaledVector(me.dir, 0.2) : null);
    thrower.update(dt);
    fx.update(dt);
    tut.update(dt, hud.isShopOpen());
    hud.setCatViewActive(cam.isCatView());
  }

  return { update, me, miner, cam, hud, input, feed, state: game };
}
