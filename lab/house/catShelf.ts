// 긴 벽 선반 와르르: 소파 뒤 벽에 선반 2단(Blender 모델 p_shelf1·2) + 소품 60개쯤(11-26 늘림, 세운 책 30권·액자·초·나무 새·작은 꽃병).
// 책은 한 줄로 촘촘히 세워 두어 하나를 밀면 도미노처럼 줄줄이 넘어지고 끝에서 떨어진다. 그림은 종류마다 인스턴싱 한 번(그리기 호출 몇 개).
// 물리·소리·게이지는 catPhysics 의 같은 물건 흐름(extra 로 넘김). 자리·치수는 실제 크기(책 높이 17~24 cm, 두께 2.2~4 cm).
import * as THREE from 'three';
import { SHELVES, SHELF_Z } from './catHouseWorld';
import { itemMesh, ItemModel, ItemSpec, bakedGeometry } from './catItems';
import { contactShadow } from './houseLight';

const COVERS = [0x9aa58c, 0xd9cbb1, 0xb8714e, 0x3f5a78, 0xd6a45c, 0xc98f8f, 0xe8dcc4, 0x7c8a5a, 0x5f7f9e, 0xa45b4c];
type Kind = 'book' | 'frame' | 'candle' | 'bird' | 'vase';
// 선반마다 왼쪽부터 놓을 것: [종류, 개수]
const LAYOUT: [Kind, number][][] = [
  [['book', 9], ['frame', 1], ['candle', 1], ['book', 7], ['bird', 1], ['vase', 1], ['candle', 1], ['book', 6], ['bird', 1], ['frame', 1], ['candle', 1]], // 끝(x 2.05)엔 화분(catMore)
  [['book', 8], ['frame', 1], ['candle', 1], ['bird', 1], ['book', 6], ['frame', 1], ['candle', 1], ['bird', 1], ['book', 5], ['candle', 1]], // 끝(x 0.75)엔 컵(catMore)
];

export function buildShelves(scene: THREE.Scene, props: THREE.Object3D, models: Record<string, ItemModel>, envAt: (x: number, z: number) => THREE.Texture | null) {
  const env = envAt(0, 2.3);
  const withEnv = (o: THREE.Object3D) => o.traverse((m) => {
    const mm = (m as THREE.Mesh).material as THREE.MeshStandardMaterial;
    if (mm?.isMeshStandardMaterial && env) { mm.envMap = env; mm.needsUpdate = true; }
    if ((m as THREE.Mesh).isMesh) { m.castShadow = false; m.receiveShadow = true; } // 해 그림자는 고양이만
  });
  // 선반 판(움직이지 않음) + 아래 벽에 옅은 그늘
  SHELVES.forEach((s, i) => {
    const src = props.getObjectByName(`p_shelf${i + 1}`);
    if (!src) return;
    const b = src.clone(true);
    b.position.set((s.x0 + s.x1) / 2, s.top - 0.015, (SHELF_Z[0] + SHELF_Z[1]) / 2);
    withEnv(b); scene.add(b);
    const sh = contactShadow(s.x1 - s.x0 + 0.1, 0.22, 0.28);
    sh.rotation.set(0, Math.PI, 0); sh.position.set((s.x0 + s.x1) / 2, s.top - 0.12, SHELF_Z[1] - 0.004);
    scene.add(sh);
  });

  // 책: 표지(권마다 색) + 책장(크림) 인스턴싱 둘, 대리 물체(물리가 자리를 씀) 권마다 하나
  const meshIn = (name: string) => { let m: THREE.Mesh | undefined; props.getObjectByName(name)?.traverse((o) => { if (!m && (o as THREE.Mesh).isMesh) m = o as THREE.Mesh; }); return m; };
  const coverSrc = meshIn('p_sbook_cover'), pageSrc = meshIn('p_sbook_pages');
  const items: ItemSpec[] = [];
  const books: { proxy: THREE.Object3D; size: THREE.Vector3 }[] = [];
  const views: THREE.Object3D[] = [];
  const smalls: { kind: Kind; proxy: THREE.Object3D }[] = [];
  let seed = 3;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  SHELVES.forEach((s, si) => {
    let x = s.x0 + 0.06;
    for (const [kind, n] of LAYOUT[si]) {
      for (let k = 0; k < n; k++) {
        const id = `${kind}${items.length}`;
        if (kind === 'book') {
          const t = 0.022 + rnd() * 0.018, h = 0.17 + rnd() * 0.07, d = 0.13 + rnd() * 0.03;
          x += t / 2;
          const proxy = new THREE.Object3D();
          books.push({ proxy, size: new THREE.Vector3(t, h, d) });
          items.push({ id, label: '책', shape: { kind: 'box', x: t, y: h, z: d }, mass: 0.25 + h * 0.8, mat: 'paper', at: [x, SHELF_Z[1] - 0.012 - d / 2, 0], y: s.top, view: proxy });
          x += t / 2 + 0.006;
        } else {
          x += 0.05;
          const spec: ItemSpec = kind === 'frame' ? { id, label: '액자', shape: { kind: 'box', x: 0.13, y: 0.18, z: 0.06 }, mass: 0.3, mat: 'wood', at: [x + 0.02, SHELF_Z[1] - 0.06, 180 + 8 - rnd() * 16], y: s.top } // 그림이 방 쪽을 봄
            : kind === 'candle' ? { id, label: '초', shape: { kind: 'cyl', r: 0.03, h: 0.08 }, mass: 0.2, mat: 'soft', at: [x, SHELF_Z[0] + 0.07, 0], y: s.top }
            : kind === 'bird' ? { id, label: '나무 새', shape: { kind: 'box', x: 0.05, y: 0.075, z: 0.07 }, mass: 0.1, mat: 'wood', at: [x, SHELF_Z[0] + 0.09, 160 + rnd() * 40], y: s.top }
            : { id, label: '꽃병', shape: { kind: 'cyl', r: 0.035, h: 0.15 }, mass: 0.28, mat: 'ceramic', breakable: true, at: [x, SHELF_Z[0] + 0.1, 0], y: s.top };
          const model = kind === 'vase' ? models.budvase : undefined;
          let v: THREE.Object3D;
          if (model) { v = itemMesh(model); withEnv(v); scene.add(v); views.push(v); }
          else { v = new THREE.Object3D(); smalls.push({ kind, proxy: v }); } // 액자·초·나무 새는 종류마다 인스턴싱(그리기 호출 줄임)
          spec.view = v;
          if (model) models[id] = model; // 깨질 조각도 같은 모델
          items.push(spec);
          x += kind === 'frame' ? 0.16 : 0.1;
        }
      }
    }
  });

  function instanced(src: THREE.Mesh | undefined, tint: boolean) {
    if (!src) return null;
    const mat = (src.material as THREE.MeshStandardMaterial).clone();
    if (env) mat.envMap = env;
    const im = new THREE.InstancedMesh(bakedGeometry(src), mat, books.length);
    im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false;
    if (tint) books.forEach((_, i) => im.setColorAt(i, new THREE.Color(COVERS[i % COVERS.length]).offsetHSL(0, 0, (i % 3 - 1) * 0.04)));
    scene.add(im);
    return im;
  }
  const covers = instanced(coverSrc, true), pages = instanced(pageSrc, false);
  // 액자·초·나무 새: 모델 안 물체(재질)마다 인스턴싱 하나. 모양은 모델 원점 기준으로 구워 둠
  const smallSets = (['frame', 'candle', 'bird'] as Kind[]).map((kind) => {
    const list = smalls.filter((x) => x.kind === kind);
    const root = props.getObjectByName(kind === 'frame' ? 'p_frame' : kind === 'candle' ? 'p_candle' : 'p_bird');
    const parts: THREE.InstancedMesh[] = [];
    if (root && list.length) {
      root.updateWorldMatrix(true, true);
      const inv = root.matrixWorld.clone().invert();
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const geo = bakedGeometry(m).applyMatrix4(inv);
        for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
          const mat = (mt as THREE.MeshStandardMaterial).clone();
          if (env) mat.envMap = env;
          const im = new THREE.InstancedMesh(geo, mat, list.length);
          im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false;
          scene.add(im); parts.push(im);
        }
      });
    }
    return { list, parts };
  });
  const m4 = new THREE.Matrix4(), zero = new THREE.Vector3(0, 0, 0), one = new THREE.Vector3(1, 1, 1);
  function flush() {
    books.forEach((b, i) => {
      m4.compose(b.proxy.position, b.proxy.quaternion, b.proxy.visible ? b.size : zero);
      covers?.setMatrixAt(i, m4); pages?.setMatrixAt(i, m4);
    });
    if (covers) covers.instanceMatrix.needsUpdate = true;
    if (pages) pages.instanceMatrix.needsUpdate = true;
    for (const set of smallSets) {
      set.list.forEach((x, i) => {
        m4.compose(x.proxy.position, x.proxy.quaternion, x.proxy.visible ? one : zero);
        for (const p of set.parts) p.setMatrixAt(i, m4);
      });
      for (const p of set.parts) p.instanceMatrix.needsUpdate = true;
    }
  }
  return { items, flush, count: items.length };
}
