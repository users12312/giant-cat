// 거대 고양이 입: 모델에 입안이 없어 크게 벌리지 않는다(큰 입안 덮개는 얼굴에 뚫린 구멍처럼 보여 뺌 — A2).
// 대신 ① 진짜 입선(턱·머리 뼈 무게가 반반인 정점들, 브라우저에서 잼) 자리에서 아래턱 뼈만 조금 '앙'·우물우물(climbCat.setJaw)
//      → 간식은 입선 바로 안쪽 점으로 날아가 털 겉면에 가려지며 '쏙' 들어감
// ② 먹고 나서 분홍 혀(블렌더 public/models/snacks.glb 'sn_tongue')가 입선에서 살짝 나와 윗입술·코 쪽을 한 번 쓸어 핥고 들어감(실제 고양이가 맛있게 먹은 뒤 하는 행동).
// 혀 뿌리는 입선 안쪽(털 속)에 있어 들어가면 저절로 안 보임(깊이 그대로, 꼼수 없음). 머리 뼈에 붙어 고개를 들어도 같이 움직임.
// 자리 숫자(m, 46배 서 있는 자세): 입선 가운데 LIP · 혀 길이 TL · 폭 TW · 두께 TT · 내미는 방향(아래로 기운 각) DOWN.
import * as THREE from 'three';
import type { ClimbCat } from './climbCat';
import { loadSnackModels, propMat } from './climbProps';

const LIP = new THREE.Vector3(4.0, 36.95, 39.9), TL = 2.3, TW = 2.0, TT = 2.2, DOWN = 0.3;

export interface ClimbMouth {
  /** 아래턱 벌림(도). 0 = 그대로 */
  setJaw(deg: number): void;
  /** 핥기 진행 0~1(0·1 = 혀가 안에). 그 사이: 나옴 → 위로 쓸어 올리며 옆으로 → 들어감 */
  setLick(k: number): void;
  /** 간식이 들어가는 점(입선 바로 안쪽) 세상 자리 */
  center(out: THREE.Vector3): THREE.Vector3;
  readonly tris: number;
}

export async function createClimbMouth(cc: ClimbCat): Promise<ClimbMouth> {
  const geo = (await loadSnackModels()).get('sn_tongue');
  if (!geo) throw new Error('혀 모델 없음 sn_tongue');
  const mat = propMat(0.05); (mat as THREE.Material & { fog?: boolean }).fog = false;
  const tongue = new THREE.Mesh(geo, mat);
  tongue.scale.set(TW, TT, TL); tongue.visible = false; tongue.frustumCulled = false;
  // 뿌리 자리(입선 안쪽): 여기서 혀를 앞(+z, 조금 아래)으로 내밂. yaw·pitch 를 따로 돌리려고 둘로 나눔
  const root = new THREE.Group(), swing = new THREE.Group();
  root.position.copy(LIP); root.rotation.x = DOWN;
  root.add(swing); swing.add(tongue);
  cc.cat.root.parent?.add(root);
  cc.attachHead(root);
  const mouthIn = new THREE.Group(); mouthIn.position.set(LIP.x, LIP.y - 0.1, LIP.z - 0.6); // 간식이 '쏙' 사라지는 점
  cc.cat.root.parent?.add(mouthIn); cc.attachHead(mouthIn);
  const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  const ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  return {
    get tris() { return tongue.visible ? tris : 0; },
    setJaw(d) { cc.setJaw(d); },
    setLick(k) {
      if (k <= 0 || k >= 1) { tongue.visible = false; return; }
      tongue.visible = true;
      // 0~0.2 나옴 · 0.2~0.75 위로 쓸어 올림(왼 → 오른) · 0.75~1 들어감
      const out = k < 0.2 ? ease(k / 0.2) : k > 0.8 ? 1 - ease((k - 0.8) / 0.2) : 1;
      const up = k < 0.15 ? 0 : k < 0.5 ? ease((k - 0.15) / 0.35) : k < 0.8 ? 1 - ease((k - 0.5) / 0.3) * 0.7 : 0.3 * (1 - ease((k - 0.8) / 0.2));
      const side = k < 0.2 ? -1 : k < 0.75 ? -1 + 2 * ease((k - 0.2) / 0.55) : 1;
      tongue.position.set(0, 0, -TL * 0.95 * (1 - out)); // 들어가면 끝까지 털 속
      swing.rotation.set(-1.05 * up, 0.38 * side * up, 0);
    },
    center(o) { return mouthIn.getWorldPosition(o); },
  };
}
