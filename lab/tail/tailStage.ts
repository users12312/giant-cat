// 꼬리 뺏기(?game=tail) 가운데 고양이 자리: 광장 분수(석상)를 치우고 그 자리에 낮은 둥근 돌 단 + 보라 방석(두 팀 어느 쪽 색도 아님)을 놓는다.
// 고양이 한 마리가 그 위에 앉아 남쪽을 본다(자리 shared/mapPoints TAIL_CAT). 단은 몸 막힘 원 안쪽이라 사람이 올라서지 않는다.
// 그리기 1번, 삼각형 약 1천. 평소 모드에는 부르지 않는다(분수 그대로).
import * as THREE from 'three';
import { Kit, M, rng, cyl, solidMat } from '../../src/world/shops/kit';
import { cushionMesh } from '../../src/world/town/altar';
import { AC } from '../../src/world/town/altarProps';
import { STONE, STONE_D } from '../../src/world/town/props';
import { plazaStatue } from '../../src/world/town/village';
import { TAIL_CAT } from '../../shared/mapPoints';

/** 방석 색(아래·가운데·위): 왕실 보라 — 주황·파랑 어느 팀 색도 아니게 */
const CUSH = [0x5e3f7a, 0x7c58a0, 0x9c7cc0] as const;
const BASE_H = 0.22, TOP_H = 0.18, CUSH_TOP = 0.52; // 아래 고리·윗단 높이 · 방석 모델 윗면(altar.ts 단면 가운데 둘레)

/** 가운데 고양이 자리(mapCats createCatSlot 의 spot) */
export interface TailSpot { face: { x: number; z: number }; dir: { x: number; z: number }; yaw: number; seatY: number }

/** 분수를 치우고 단·방석을 놓는다. 돌려준 값을 가운데 고양이 슬롯에 넘긴다 */
export function buildTailStage(scene: THREE.Scene): TailSpot {
  const st = plazaStatue.mesh; // 마을 켜고 끄기가 visible 을 되돌리므로 장면에서 아예 뺀다
  st?.parent?.remove(st);
  // 두 팀 단의 빈 방석(고양이가 가운데로 와서 비었음)·술도 뺀다: 빈자리처럼 안 보이게 + 삼각형 아낌
  const empty: THREE.Object3D[] = [];
  scene.traverse((o) => { if (o.name === 'cushion' || o.name === 'cushion1' || o.name === 'cushionTassels') empty.push(o); });
  for (const o of empty) o.parent?.remove(o);
  const { body: b } = TAIL_CAT, R = b.r + 0.1;
  const k = new Kit(rng(7), 0.03);
  k.push(M([b.x, 0, b.z]));
  k.add(cyl(R + 0.35, R + 0.45, BASE_H, 28), STONE_D, M([0, BASE_H / 2, 0]), 0);
  k.add(cyl(R, R + 0.08, TOP_H, 28), STONE, M([0, BASE_H + TOP_H / 2, 0]), 0.02);
  k.add(new THREE.TorusGeometry(R + 0.04, 0.06, 4, 40).rotateX(Math.PI / 2), AC.gold, M([0, BASE_H + TOP_H, 0]), 0); // 금테
  k.pop();
  const stone = new THREE.Mesh(k.build(), solidMat());
  stone.name = 'tail-stage'; stone.receiveShadow = true; stone.castShadow = false;
  // 방석: 단 윗면을 거의 덮는 둥근 호박 방석(로컬 반지름 1.74 → R - 0.25), 높이는 조금 납작하게
  const cs = (R - 0.25) / 1.74, ch = 0.85;
  const cush = new THREE.Mesh(cushionMesh(CUSH), solidMat());
  cush.name = 'tail-cushion'; cush.receiveShadow = true; cush.castShadow = false;
  cush.position.set(b.x, BASE_H + TOP_H, b.z); cush.scale.set(cs, ch, cs);
  scene.add(stone, cush);
  return { face: TAIL_CAT.face, dir: TAIL_CAT.dir, yaw: TAIL_CAT.yaw, seatY: BASE_H + TOP_H + CUSH_TOP * ch };
}
