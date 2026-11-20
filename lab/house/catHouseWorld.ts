// 거실 견본의 '고양이가 보는 방 모양': 가구 윗면·막힘 상자 목록(HouseWorld). three 좌표(x 같음, z = -블렌더 y, 위 = y).
// 치수는 tools/blender/house_room.py 와 같게 옮겨 적음(방을 고치면 여기도). 둥근 것(협탁·화분)은 round.
import type { HouseWorld, Solid } from '../../shared/houseWorld';

const B = (name: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, round = false): Solid => ({ name, x0, x1, z0, z1, y0, y1, round });
const R = (name: string, cx: number, cz: number, r: number, y0: number, y1: number) => B(name, cx - r, cx + r, cz - r, cz + r, y0, y1, true);

/** 긴 벽 선반 2단(소파 뒤 벽, 깊이 0.2 m, 두께 3 cm): 아래 단은 소파 등받이에서 뛰어오르고, 위 단은 아래 단 오른쪽 끝에서·커튼에서 건너감.
 *  모델 tools/blender/house_props.py SHELVES 와 같게 */
export const SHELVES = [{ x0: -0.4, x1: 2.2, top: 1.2 }, { x0: -1.8, x1: 0.9, top: 1.55 }];
export const SHELF_Z = [2.2, 2.4];

/** 고양이 방석(잡히면 여기서 다시 시작) */
export const CAT_BED = { x: -1.9, z: 0.15, r: 0.26, h: 0.07 };

export function houseWorld(withButler: boolean): HouseWorld {
  const solids: Solid[] = [
    B('artwall', -1.6, 2.0, -2.4, -2.375, 0, 2.35),
    // 낮은 거실장(높이 0.40) + 위의 책 더미·꽃병·사운드바(구운 것이라 움직이지 않음)
    B('stand', -0.95, 1.35, -2.385, -1.975, 0, 0.40),
    B('books', 0.86, 1.14, -2.32, -2.11, 0.40, 0.493),
    R('vase', 1.02, -2.215, 0.062, 0.493, 0.678),
    R('vase2', -0.6, -2.215, 0.07, 0.40, 0.55),
    B('soundbar', -0.25, 0.65, -2.205, -2.115, 0.40, 0.465),
    B('aircon', 2.12, 2.48, -2.35, -2.05, 0, 1.79),
    // 구석 화분(잎은 못 올라감)
    R('pot', -2.2, -2.05, 0.212, 0, 0.38),
    R('leaves', -2.2, -2.05, 0.3, 0.40, 1.4),
    // 소파(앉는 면 0.42 · 팔걸이 0.63 · 등받이 0.83) + 기대 놓인 쿠션 둘
    B('sofaArm', -0.85, -0.65, 1.43, 2.33, 0, 0.63),
    B('sofaArm', 1.35, 1.55, 1.43, 2.33, 0, 0.63),
    B('sofaSeat', -0.65, 1.35, 1.43, 2.03, 0, 0.42),
    B('sofaBack', -0.65, 1.35, 2.03, 2.33, 0, 0.83),
    B('pillow', -0.71, -0.27, 1.74, 1.88, 0.42, 0.84),
    B('pillow', 0.97, 1.35, 1.74, 1.88, 0.42, 0.84),
    // 원형 협탁(윗면 0.505)
    R('sideTop', -1.2, 1.95, 0.23, 0.48, 0.505),
    R('sidePost', -1.2, 1.95, 0.03, 0, 0.48),
    R('sideFoot', -1.2, 1.95, 0.165, 0, 0.016),
    // 러그(1.2 cm 턱) · 고양이 방석
    B('rug', -0.95, 1.45, 0.15, 1.75, 0, 0.012),
    R('catBed', CAT_BED.x, CAT_BED.z, CAT_BED.r, 0, CAT_BED.h),
    ...SHELVES.map((s) => B('shelf', s.x0, s.x1, SHELF_Z[0], SHELF_Z[1], s.top - 0.03, s.top)),
  ];
  // 견본의 앉은 집사(소파 오른쪽): 사람 몸 자리는 못 올라감. 집사 담당이 움직이는 집사로 바꾸면 이 줄은 뺀다
  if (withButler) solids.push(B('butler', 0.52, 1.04, 1.45, 2.1, 0.42, 1.35));
  // 커튼 두 폭(창가, 걷힌 가운데 칸 빼고): 발톱으로 오름. house_room.py curtains 와 같은 자리(주름 앞면)
  const climbs = [{ x: -2.56, z0: -1.93, z1: -0.55, top: 2.3 }, { x: -2.56, z0: 1.2, z1: 1.98, top: 2.3 }];
  return { solids, x0: -2.7, x1: 2.7, z0: -2.4, z1: 2.4, ceil: 2.35, climbs };
}
