// 단 옆 깃발: 나무 기둥 + 가로대에 걸린 제비꼬리 천(살짝 물결, 양면 고양이 얼굴 무늬). 색 한 벌마다 인스턴싱 1번(한 맵 대결은 팀 색 한 벌)
import * as THREE from 'three';
import { Kit, M, rng, box, cyl, ball } from '../shops/kit';
import { AC } from './altarProps';

const W = 1.6, H = 2.3, NX = 6, NY = 5, TOP = 5.85, POLE = 6.3;

/** 깃발 한 개 모양(기둥 원점 기준, 천은 +x 쪽) */
function flagGeo(cloth: number, trim: number, emblem: number) {
  const k = new Kit(rng(5), 0);
  k.add(cyl(0.06, 0.11, POLE, 6), AC.wood, M([0, POLE / 2, 0]), 0);
  k.add(box(0.5, 0.3, 0.5), AC.stone, M([0, 0.15, 0]), 0);
  k.add(ball(0.17, 5, 3), AC.gold, M([0, POLE + 0.08, 0]), 0);
  k.add(box(W + 0.4, 0.1, 0.1), AC.woodDark, M([W / 2 + 0.1, TOP + 0.05, 0]), 0);
  for (const x of [-0.12, W + 0.32]) k.add(ball(0.09, 5, 3), AC.gold, M([x, TOP + 0.05, 0]), 0);
  // 천: 칸마다 색을 달리 칠한 격자. 아래로 갈수록 물결이 커지고, 아래는 V 자로 판 제비꼬리
  const notch = 0.5, x0 = 0.15;
  const P = (i: number, j: number): [number, number, number] => {
    const u = i / NX, v = j / NY;
    const yb = TOP - H + notch * (1 - Math.abs(2 * u - 1));
    return [x0 + u * W + Math.sin(v * 2.2 + u * 5) * 0.05 * v, TOP - v * (TOP - yb), Math.sin(u * Math.PI * 2.2 + v * 1.6) * 0.07 * (0.3 + v)];
  };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...d, ...c, ...a, ...c, ...b], 3));
    k.add(g, j === 0 || i === 0 || i === NX - 1 ? trim : cloth, undefined, 0);
  }
  // 고양이 얼굴 무늬(앞·뒤 양면)
  const cx = x0 + W / 2, cy = TOP - 1.0;
  for (const side of [1, -1]) {
    k.push(M([cx, cy, 0.09 * side], 1, [0, side > 0 ? 0 : Math.PI, 0]));
    k.add(new THREE.CircleGeometry(0.36, 8), emblem, M([0, 0, 0], [1, 0.88, 1]), 0);
    for (const sx of [-1, 1]) k.add(new THREE.CircleGeometry(0.2, 3).rotateZ(Math.PI / 2 - 0.05), emblem, M([sx * 0.24, 0.3, 0], [1, 1, 1], [0, 0, -sx * 0.5]), 0);
    for (const sx of [-1, 1]) k.add(new THREE.CircleGeometry(0.055, 5), 0x4a3a30, M([sx * 0.15, 0.03, 0.004]), 0);
    k.add(new THREE.CircleGeometry(0.05, 3).rotateZ(-Math.PI / 2), 0xe08a8a, M([0, -0.08, 0.004]), 0);
    k.pop();
    // 아래 발바닥 점
    k.push(M([cx, cy - 0.78, 0.09 * side], 1, [0, side > 0 ? 0 : Math.PI, 0]));
    k.add(new THREE.CircleGeometry(0.1, 5), trim, M([0, 0, 0]), 0);
    k.pop();
  }
  return k.build();
}

/**
 * 깃발 묶음(Group) 위치를 따라 가는 인스턴스 메시(색 한 벌마다 하나, 깃발은 번갈아 나눔). 위치가 바뀌었을 때만 행렬을 새로 쓴다.
 * variants = [천, 테두리, 무늬] 색 묶음들, yaw = 천이 보는 방향 돌림(0 = 천이 ±z 를 봄)
 */
export function createFlagMeshes(objs: THREE.Group[], variants: [number, number, number][] = [[AC.red, AC.gold, AC.cream], [AC.teal, AC.gold, AC.cream]], yaw = 0) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const meshes: THREE.InstancedMesh[] = [];
  const rot = new THREE.Matrix4().makeRotationY(yaw);
  let tris = 0;
  variants.forEach((v, vi) => {
    const mine = objs.filter((_, i) => i % variants.length === vi);
    if (!mine.length) return;
    const geo = flagGeo(...v);
    const mesh = new THREE.InstancedMesh(geo, mat, mine.length);
    mesh.receiveShadow = true; mesh.name = 'altarFlags' + vi;
    const last = new Float32Array(mine.length * 2).fill(NaN), m4 = new THREE.Matrix4();
    const sync = () => {
      let dirty = false;
      mine.forEach((o, i) => {
        if (last[i * 2] === o.position.x && last[i * 2 + 1] === o.position.z) return;
        last[i * 2] = o.position.x; last[i * 2 + 1] = o.position.z; dirty = true;
        mesh.setMatrixAt(i, m4.makeTranslation(o.position.x, 0, o.position.z).multiply(rot));
      });
      if (dirty) { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); } // 시야 검사용 공도 새 자리로(화면 밖이면 안 그림)
    };
    // 매 프레임 따라가기: 시야 검사 전에 모든 물체가 지나는 updateMatrixWorld 에서(화면 밖이라 안 그려질 때도 자리를 맞춤)
    const umw = mesh.updateMatrixWorld.bind(mesh);
    mesh.updateMatrixWorld = (force?: boolean) => { sync(); umw(force); };
    sync();
    tris += (geo.attributes.position.count / 3) * mine.length;
    meshes.push(mesh);
  });
  return { meshes, tris: Math.round(tris) };
}
