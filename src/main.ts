// v0 예시 — index.html 은 src/start 사용
// 시작점: 화면·세상·고양이·광부·조작을 연결하는 접착제.
// (조작·광부·카메라 담당이 이 파일의 '게임 연결' 부분을 채운다)
import * as THREE from 'three';
import { createGfx } from './core/renderer';
import { createWorld } from './world/index';
import { createCat } from './cat/cat';
import { R, placeOnSurface, PLACES } from './core/sphere';
import { RULES } from '../shared/rules';
import { setupGame } from './game/game';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const gfx = createGfx(canvas);
const world = createWorld(gfx.scene, gfx.renderer);

const cat = await createCat({ length: RULES.cat.baseLength });
placeOnSurface(cat.root, PLACES.catPark, 0, new THREE.Vector3(0, 0, 1));
gfx.scene.add(cat.root);
world.pickables.push({ object: cat.root, kind: 'cat' });


// ---- 게임 연결 시작 ----
const g = setupGame(gfx, world, cat);
// 고양이 갱신 직후 게임(광부·카메라·화면) 갱신: 프레임 루프를 건드리지 않고 끼워 넣는다
const catUpdate = cat.update.bind(cat);
cat.update = (dt: number) => { catUpdate(dt); g.update(dt); };
// ---- 게임 연결 끝 ----

let last = performance.now();
function frame(now: number) {
  const dtMs = now - last; last = now;
  const dt = Math.min(dtMs / 1000, 0.1);
  world.update(dt, new Date());
  cat.update(dt);
  gfx.renderer.render(gfx.scene, gfx.camera);
  gfx.adapt(dtMs);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
(window as any).__bigcat = { gfx, world, cat, game: g };
