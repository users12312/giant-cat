// 앞마당 깃발 밀어내기: 단(daisR)은 그대로 두고, 냥님이 커져 깃발 자리까지 닿으면 깃발만 냥님 바깥으로 물러난다.
import { MAP, K, Flag } from './mapWorld';

const GAP = 3; // 냥님 바깥 반지름에서 깃발까지 띄울 거리(m)
/** 냥님 몸이 뻗는 바깥 반지름(m): 몸길이 L 의 0.6배(꼬리·기지개 포함) + 여유 */
export const catOuterRadius = (catLen: number) => catLen * 0.6 + 1.5;

let lastR = -1;
/** 깃발을 냥님 자리 둘레 반원에 놓는다. 처음 자리(단 둘레)보다 안쪽으로는 안 온다 */
export function updateFlags(flags: Flag[], catLen: number) {
  // 깃발은 배율(K) 그룹 안이라 좌표를 K 로 나눠 쓴다
  const r = Math.max(MAP.daisR / K + 1.5, (catOuterRadius(catLen) + GAP) / K);
  if (Math.abs(r - lastR) < 1e-4) return; // 안 변했으면 그대로
  lastR = r;
  const cx = MAP.catPos.x / K, cz = MAP.catPos.z / K;
  for (const f of flags) f.obj.position.set(cx + Math.cos(f.ang) * r, 0, cz - Math.sin(f.ang) * r);
}
