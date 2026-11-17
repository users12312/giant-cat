// 발판 놓는 도구(game.html?game=climb&edit=1): 고양이 털을 누르면 그 자리 바깥에 발판 후보를 놓고, 가장 가까운 뼈 기준 off 를 계산해
// shared/climbCourse.ts HOLDS 에 붙일 줄(H('tuft', 층, '뼈', [x,y,z], 반지름))을 콘솔과 옆 칸에 찍는다. 몸 캡슐은 반투명 선으로 보인다.
// 단추: 종류 · 반지름 · 층 · 마지막 지우기 · 뼈 쉬는 자리(BONE_REST) 찍기. 사람이 찍은 줄을 코스 파일에 붙이고 tools/climb-sim.ts 로 확인한다.
import * as THREE from 'three';
import type { ClimbCat } from './climbCat';
import type { HoldKind } from '../../shared/climbCourse';

const KINDS: HoldKind[] = ['tuft', 'paw', 'ribbon', 'yarn', 'cloud', 'bell', 'collar', 'whisker', 'rest', 'star', 'gift'];

export function startEdit(o: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement; cc: ClimbCat; renderer: THREE.WebGLRenderer }) {
  const { scene, camera, canvas, cc } = o;
  // 몸 캡슐 보이기
  const capMat = new THREE.MeshBasicMaterial({ color: 0x3aa0ff, wireframe: true, transparent: true, opacity: 0.25 });
  const capMeshes = cc.world.caps.map(() => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(1, 1, 4, 10), capMat); scene.add(m); return m; });
  const up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3();
  const syncCaps = () => cc.world.caps.forEach((c, i) => {
    a.set(c.ax, c.ay, c.az); b.set(c.bx, c.by, c.bz);
    const L = a.distanceTo(b), m = capMeshes[i];
    if (!m.userData.made) { m.userData.made = true; m.geometry.dispose(); m.geometry = new THREE.CapsuleGeometry(c.r, Math.max(0.01, L), 4, 12); } // 길이는 처음 값 그대로
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, L > 1e-3 ? b.clone().sub(a).normalize() : up);
  });
  syncCaps();
  // 칸
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:8px;top:70px;z-index:99;width:300px;background:rgba(255,255,255,.92);border-radius:10px;padding:8px;font:12px monospace;color:#333;pointer-events:auto';
  box.innerHTML = `<b>발판 놓기</b> 털을 누르면 후보<br>종류 <select id="ce-k">${KINDS.map((k) => `<option>${k}</option>`).join('')}</select>
    반지름 <input id="ce-r" value="1.2" size="3"> 층 <input id="ce-l" value="1" size="2"><br>
    <button id="ce-undo">마지막 지우기</button> <button id="ce-bones">BONE_REST 찍기</button> <button id="ce-cap">캡슐 숨김</button>
    <textarea id="ce-out" style="width:100%;height:160px;margin-top:6px;font:11px monospace"></textarea>`;
  document.body.appendChild(box);
  const out = box.querySelector('#ce-out') as HTMLTextAreaElement;
  const lines: string[] = [], marks: THREE.Mesh[] = [];
  const meshes: THREE.Object3D[] = []; cc.cat.root.traverse((x) => { if ((x as THREE.Mesh).isMesh && !x.userData.whisker) meshes.push(x); });
  const bones: THREE.Object3D[] = []; cc.cat.root.traverse((x) => { if ((x as THREE.Bone).isBone && !bones.some((y) => y.name === x.name)) bones.push(x); });
  const f = (v: number) => String(Math.round(v * 100) / 100);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let downAt: [number, number] | null = null;
  canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return; // 끌기는 시점
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (!hit) return;
    const kind = (box.querySelector('#ce-k') as HTMLSelectElement).value as HoldKind, r = Number((box.querySelector('#ce-r') as HTMLInputElement).value) || 1.2;
    const layer = Number((box.querySelector('#ce-l') as HTMLInputElement).value) || 1;
    const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : up.clone();
    const flat = new THREE.Vector3(n.x, 0, n.z); if (flat.lengthSq() < 0.05) flat.set(0, 0, 0); else flat.normalize();
    const p = hit.point.clone().addScaledVector(n.y > 0.8 ? up : flat, n.y > 0.8 ? 0.3 : r * 0.5);
    let best: THREE.Object3D = bones[0], bd = 1e9;
    for (const bo of bones) { const d = bo.getWorldPosition(a).distanceTo(p); if (d < bd) { bd = d; best = bo; } }
    const bp = best.getWorldPosition(a);
    const line = `  H('${kind}', ${layer}, '${best.name}', [${f(p.x - bp.x)}, ${f(p.y - bp.y)}, ${f(p.z - bp.z)}], ${r}), // [${f(p.x)}, ${f(p.y)}, ${f(p.z)}]`;
    lines.push(line); out.value = lines.join('\n'); console.log(line);
    const mk = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.2, 16), new THREE.MeshBasicMaterial({ color: 0xff5ca8, transparent: true, opacity: 0.7 }));
    mk.position.copy(p).setY(p.y - 0.1); scene.add(mk); marks.push(mk);
  });
  (box.querySelector('#ce-undo') as HTMLButtonElement).onclick = () => { lines.pop(); out.value = lines.join('\n'); const m = marks.pop(); if (m) scene.remove(m); };
  (box.querySelector('#ce-cap') as HTMLButtonElement).onclick = () => { for (const m of capMeshes) m.visible = !m.visible; };
  (box.querySelector('#ce-bones') as HTMLButtonElement).onclick = () => {
    const t = bones.map((bo) => { bo.getWorldPosition(a); return `${bo.name}: [${f(a.x)}, ${f(a.y)}, ${f(a.z)}]`; }).join(', ');
    out.value = `export const BONE_REST: Record<string, V3> = { ${t} };`; console.log(out.value);
  };
  const tick = () => { syncCaps(); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
