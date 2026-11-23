// 큰 물건(계획 v4 B): 의자 넷·식탁·노트북·빨래 바구니·로봇청소기·캣타워·책장·TV(거실장 위 스탠드형)·플로어 스탠드·냉장고 문.
// 자리·치수는 구운 방(tools/blender/house_kitchen.py · house_more.py)과 같고, 모델은 house-props.glb 의 p_<model>(tools/blender/house_props_big.py).
// parts = 물체 좌표(원점 = 받침 가운데 바닥, three 축) 상자: 물리 모양(cannon) + 고양이 막힘·올라설 면(HouseWorld solids, 몸을 따라 움직임).
// 필요 크기·점수·몇 번 쳐야 넘어가나 = shared/rules/houseMission.ts items·big. 물리·막힘 계산은 catBig.ts.
import type { ItemMat } from './catItems';
import type { Solid } from '../../shared/houseWorld';

export interface BigPart { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; round?: boolean; ghost?: boolean } // ghost = 고양이 막힘에서 뺌
export type BigKind = 'tip' | 'slide' | 'door' | 'robot'; // 넘어짐 · 밀려남(식탁) · 열림(냉장고 문) · 깨면 돌아다님(로봇)
export interface BigSpec {
  id: string; label: string; model: string; extra?: string[]; // 모델 마디 p_<model> + 같이 붙는 마디(질감이 다른 부분)
  fixed?: string[]; // 같은 원점이지만 움직이지 않는 마디(냉장실 속)
  inst?: number; // 같은 모델 개수만큼 인스턴싱(의자 넷)
  screen?: string; // 깨지는 화면 마디(p_<screen>) — 조각은 p_<model>_s<n>
  at: [number, number, number]; y?: number; // 바닥 가운데 x·z·방향(도), 받침 높이(없으면 바닥)
  mass: number; com: [number, number, number]; mat: ItemMat; kind: BigKind;
  parts: BigPart[];
  carry?: boolean; // 아빠가 주워 제자리에(작고 가벼운 것) — 아니면 넘어진 채 둠
  take?: { names: string[]; box: [number, number, number, number] }; // 구운 방 상자표(catHouseWorld)에서 이 물건 몫(이름 + 바닥 사각형 x0,x1,z0,z1)을 빼고 대신 움직이는 상자를 씀
  hide?: [number, number, number, number, number, number][]; // (임시) 구운 방에서 숨길 삼각형 상자 x0,x1,y0,y1,z0,z1 — 집 담당이 방에서 빼고 다시 구우면 지움
}

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, ghost = false): BigPart => ({ x0, x1, y0, y1, z0, z1, ghost });
const cyl = (cx: number, cz: number, r: number, y0: number, y1: number): BigPart => ({ x0: cx - r, x1: cx + r, y0, y1, z0: cz - r, z1: cz + r, round: true });

/** 식탁 의자(앉는 면 0.45, 바라보는 쪽 = +x, 등받이 -x) */
const CHAIR: BigPart[] = [
  box(-0.22, 0.22, 0.40, 0.45, -0.22, 0.22), box(-0.215, -0.175, 0.45, 0.82, -0.21, 0.21),
  ...[[0.19, 0.19], [0.19, -0.19], [-0.19, 0.19], [-0.19, -0.19]].map(([x, z]) => box(x - 0.016, x + 0.016, 0, 0.40, z - 0.016, z + 0.016)),
];
const chair = (n: number, x: number, z: number, yaw: number): BigSpec => ({
  id: 'chair' + n, label: '의자', model: 'chair', inst: 4, at: [x, z, yaw], mass: 5, com: [-0.03, 0.4, 0], mat: 'wood', kind: 'tip', parts: CHAIR, carry: true,
  take: { names: ['chair', 'chairBack', 'chairLeg'], box: [x - 0.25, x + 0.25, z - 0.25, z + 0.25] },
  hide: [[x - 0.26, x + 0.26, -0.001, 0.83, z - 0.26, z + 0.26]],
});

export const BIG: BigSpec[] = [
  chair(1, 3.57, -0.40, 0), chair(2, 3.57, -1.10, 0), chair(3, 4.88, -0.40, 172), chair(4, 4.73, -1.10, 180),
  { id: 'table', label: '식탁', model: 'table', at: [4.15, -0.75, 0], mass: 30, com: [0, 0.55, 0], mat: 'plastic', kind: 'slide',
    parts: [box(-0.4, 0.4, 0.69, 0.72, -0.7, 0.7), ...[[-0.34, -0.64], [0.34, -0.64], [-0.34, 0.64], [0.34, 0.64]].map(([x, z]) => box(x - 0.025, x + 0.025, 0, 0.69, z - 0.025, z + 0.025))],
    take: { names: ['table', 'tableLeg'], box: [3.7, 4.6, -1.5, 0] }, hide: [[3.74, 4.56, -0.001, 0.73, -1.46, -0.04]] },
  { id: 'laptop', label: '노트북', model: 'laptop', screen: 'laptop_screen', at: [4.27, -0.40, 0], y: 0.72, mass: 1.4, com: [-0.03, 0.03, 0], mat: 'plastic', kind: 'tip',
    parts: [box(-0.1075, 0.1075, 0, 0.015, -0.155, 0.155), box(-0.15, -0.13, 0.015, 0.22, -0.155, 0.155)], carry: true,
    take: { names: ['laptop', 'laptopLid', 'mouse'], box: [4.0, 4.5, -0.75, -0.2] } },
  { id: 'basket', label: '빨래 바구니', model: 'basket', extra: ['basket_cloth'], at: [4.425, 2.17, 0], mass: 3, com: [0, 0.09, 0], mat: 'soft', kind: 'tip', carry: true,
    parts: [box(-0.275, 0.275, 0, 0.33, 0.17, 0.19), box(-0.275, 0.275, 0, 0.33, -0.19, -0.17), box(-0.275, -0.255, 0, 0.33, -0.17, 0.17), box(0.255, 0.275, 0, 0.33, -0.17, 0.17),
      box(-0.255, 0.255, 0, 0.15, -0.17, 0.17)],
    take: { names: ['basketWall', 'laundry'], box: [4.1, 4.75, 1.9, 2.4] }, hide: [[4.13, 4.72, -0.001, 0.36, 1.96, 2.38]] },
  { id: 'robot', label: '로봇청소기', model: 'robot', at: [5.30, 2.13, 0], mass: 3.5, com: [0, 0.045, 0], mat: 'plastic', kind: 'robot', carry: true,
    parts: [cyl(0, 0, 0.175, 0, 0.095), cyl(0, 0.06, 0.042, 0.095, 0.117)], take: { names: ['robot', 'robotLidar'], box: [5.1, 5.5, 1.9, 2.4] } },
  { id: 'catTower', label: '캣타워', model: 'tower', extra: ['tower_toy'], at: [2.0, 2.0, 0], mass: 14, com: [0, 0.45, 0], mat: 'soft', kind: 'tip',
    parts: [box(-0.3, 0.3, 0, 0.035, -0.3, 0.3), box(-0.28, 0.12, 0.37, 0.40, -0.26, 0.12), box(-0.04, 0.28, 0.82, 0.85, -0.28, 0.10), box(-0.3, 0.14, 1.37, 1.40, -0.24, 0.18),
      cyl(-0.08, -0.05, 0.05, 0.035, 1.37), cyl(0.15, -0.10, 0.05, 0.035, 0.82)],
    take: { names: ['towerBase', 'towerA', 'towerB', 'towerC', 'towerPost'], box: [1.65, 2.35, 1.65, 2.35] }, hide: [[1.68, 2.33, -0.001, 1.41, 1.68, 2.31]] },
  { id: 'bookcase', label: '책장', model: 'bookcase', at: [2.5, 2.245, 0], mass: 40, com: [0, 0.8, 0.02], mat: 'wood', kind: 'tip',
    parts: [box(-0.2, 0.2, 0, 1.85, -0.15, 0.15)], take: { names: ['bookcase'], box: [2.28, 2.72, 2.08, 2.42] }, hide: [[2.29, 2.71, -0.001, 1.86, 2.09, 2.41]] }, // 벽에서 5 mm 띄움(벽에 닿은 채면 마찰에 붙잡힘)
  // TV: 원래 아트월 벽걸이(구운 방) → 거실장 위 스탠드형으로 바꿈(사운드바 뒤, 화면 아래 끝 0.505). 받침 깊이 16 cm 라 쉽게 앞뒤로 넘어감
  { id: 'tv', label: 'TV', model: 'tv', screen: 'tv_screen', at: [0.2, -2.29, 0], y: 0.40, mass: 18, com: [0, 0.43, -0.015], mat: 'plastic', kind: 'tip',
    parts: [box(-0.725, 0.725, 0.105, 0.94, -0.053, 0.016), box(-0.21, 0.21, 0, 0.012, -0.08, 0.08), box(-0.045, 0.045, 0.012, 0.18, -0.027, 0.003)],
    hide: [[-0.53, 0.93, 0.78, 1.62, -2.365, -2.325]] },
  // 플로어 스탠드(새로 놓음: 소파 왼쪽 협탁 옆, 꺼짐) — 구운 방에 없음
  { id: 'lamp', label: '스탠드', model: 'lamp', extra: ['lamp_shade'], at: [-1.75, 2.0, 0], mass: 4, com: [0, 0.23, 0], mat: 'plastic', kind: 'tip',
    parts: [cyl(0, 0, 0.16, 0, 0.03), box(-0.012, 0.012, 0.03, 1.13, -0.012, 0.012), cyl(0, 0, 0.19, 1.13, 1.42)] },
  // 냉장고 오른쪽 위 문(경첩 = 바깥 모서리 x 6.38·z 0.57, 문 밑 0.86): 넘어지지 않고 '열림'. 속 = p_fridge_in(밝은 냉장실)
  { id: 'fridgeDoor', label: '냉장고 문', model: 'fdoor', fixed: ['fridge_in'], at: [6.38, 0.57, 0], y: 0.86, mass: 6, com: [0, 0, 0], mat: 'plastic', kind: 'door', // 원점 = 경첩(문은 그 축으로 돎)
    parts: [box(0, 0.13, 0, 0.985, 0.001, 0.451, true)],
    hide: [[6.37, 6.43, 0.85, 1.85, 0.565, 1.025], [6.415, 6.425, 0.045, 1.845, 0.58, 1.47]] }, // 구운 문짝·손잡이 + 몸통 앞면(냉장실이 보이게)
];

/** 구운 방 상자표에서 큰 물건 몫을 뺌(그 자리는 catBig 이 움직이는 상자로 채움) */
export function takeOver(solids: Solid[]) {
  const out: Solid[] = [];
  for (let i = solids.length - 1; i >= 0; i--) {
    const s = solids[i], cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
    if (BIG.some((b) => b.take && b.take.names.includes(s.name ?? '') && cx > b.take.box[0] && cx < b.take.box[1] && cz > b.take.box[2] && cz < b.take.box[3])) out.push(...solids.splice(i, 1));
  }
  return out;
}
