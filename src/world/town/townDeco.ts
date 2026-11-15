// 마을 장식 배치(한 맵 대결): 집·소품·울타리·나무를 서쪽 반만 적고 동쪽은 x → -x 거울로 놓는다(곡괭이 상점 맞은편 숙소만 서쪽 하나).
// 숫자는 화면 장식 자리(세계 m). 가게·광산·단·광장·호수 자리는 shared/mapPoints.ts 에서 오고, 여기서는 그 둘레를 피해서 꾸민다.
// 피하는 곳: 길(village.ts roadSegs)·AI 길목(shared/aiBrain.ts)·돌 단과 계단·냥님 뒷마당(x ±40 너머)·광장↔단 사이(큰 나무 금지).
import { Kit } from '../shops/kit';
import { SHOPS, PLAZA, WALK } from '../../../shared/mapPoints';
import { cottage, roundCottage } from './houses';
import { fenceRun, lampPost, crate, cart, well, rocks, bench, logs, signpost } from './props';
import { roundTree, bush } from './trees';
import { bunkhouse, bakeryStall, watchtower } from './houses2';
import { railStub, pickRack, orePile, mineLamp } from './mining';
import { fountain, plazaCurb, noticeBoard } from './plaza';
import { flowerBarrel, flowerBush } from './dense';

export interface DecoBlocker { x: number; z: number; r: number }
export interface DecoCtx {
  R: (x: number, z: number) => Kit; // 자리에 맞는 구역 Kit(구역마다 따로 그려 화면 밖이면 안 그림)
  g: Kit; // 불빛
  rand: () => number;
  blockers: DecoBlocker[];
  statue?: Kit; // the whole plaza fountain goes here when given (its own mesh, so the camera can fade it)
}

const face = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);

export function placeDeco(c: DecoCtx) {
  const { R, g, rand, blockers } = c;
  const block = (x: number, z: number, r: number) => blockers.push({ x, z, r });
  const fence = WALK.maxX - 0.6; // 울타리 |x|

  // ── 광장(가운데): 고양이 석상 분수 + 남쪽 반 둥근 돌 테두리(북쪽은 큰길과 이어짐)
  fountain(c.statue ?? R(PLAZA.x, PLAZA.z), g, PLAZA.x, PLAZA.z); block(PLAZA.x, PLAZA.z, 2.9);
  plazaCurb(R(PLAZA.x, PLAZA.z + 5), PLAZA.x, PLAZA.z, PLAZA.r - 0.3, (x, z) => z < PLAZA.z + 1.5 || Math.abs(x - PLAZA.x) < 3.2);
  noticeBoard(R(7.6, 21.6), 7.6, 21.6, face(7.6, 21.6, 0, 11)); block(7.6, 21.6, 1.3);
  signpost(R(-7.4, 21.8), -7.4, 21.8, 0.4);

  // ── 곡괭이 상점 맞은편(광산 입구 서쪽 옆): 광부 숙소. 거울이 아닌 하나뿐인 건물
  bunkhouse(R(-12.5, -31.5), g, { x: -12.5, z: -31.5, rot: 0, w: 6.4 });
  for (const x of [-14.9, -12.5, -10.1]) block(x, -31.5, 2.3);

  for (const s of [1, -1] as const) {
    const X = (x: number) => s * x, Y = (yaw: number) => s * yaw; // 서쪽 값 → 이쪽 값
    const wd = SHOPS.wardrobes[s > 0 ? 0 : 1].at;

    // ── 집: 옷장 뒤 작은 오두막(옷장이 그 앞 가판처럼 보임) · 북쪽 구석 큰 오두막 · 남쪽 둥근 집 · 호숫가 집 · 광장 옆 생선빵 가판 · 호숫가 망루
    cottage(R(wd.x, wd.z - 6), g, { x: wd.x, z: wd.z - 6, rot: 0, w: 5.2, d: 4.2, h: 2.6, rh: 1.4, wall: 0xf3e3c3, roof: 0xcf6b45, accent: 0x8a5a34, ears: true, lamp: true });
    block(wd.x, wd.z - 6, 2.7);
    const A = { x: X(-31), z: -32 };
    cottage(R(A.x, A.z), g, { ...A, rot: Y(face(-31, -32, -26, -22)), w: 6.8, d: 5.4, h: 3.0, rh: 2.0, wall: 0xf5e9cf, roof: 0xc9633f, accent: 0x8a5a34, ears: true, lamp: true });
    block(A.x, A.z, 3.6);
    const Bh = { x: X(-30.5), z: 23 };
    roundCottage(R(Bh.x, Bh.z), g, { ...Bh, rot: Y(face(-30.5, 23, -20, 8)), r: 3.1, h: 2.9, wall: 0xf3dfba, roof: 0xd0704a, accent: 0x8a5a34 });
    block(Bh.x, Bh.z, 3.4);
    const D = { x: X(-32), z: 40 };
    cottage(R(D.x, D.z), g, { ...D, rot: Y(Math.PI / 2), w: 6.6, d: 5.2, h: 2.9, rh: 1.9, wall: 0xf6ebd2, roof: 0xbf5a3a, accent: 0x8a5a34, ears: true, lamp: true, flowers: [0xffc27a, 0xfff1a8, 0xf4a3b5] });
    block(D.x, D.z, 3.4);
    bakeryStall(R(X(-15), 15), g, { x: X(-15), z: 15, rot: Y(Math.PI / 2) }); block(X(-15), 15, 2.2);
    watchtower(R(X(-36), 50), g, { x: X(-36), z: 50, rot: Y(face(-36, 50, 0, 46)) }); block(X(-36), 50, 1.9);
    well(R(X(-23), 31), X(-23), 31); block(X(-23), 31, 1.4);

    // ── 가로등: 샛길 · 큰길 남쪽 · 단으로 가는 길 양옆 · 광장 · 남쪽 호수 길
    for (const [x, z] of [[-10, -11.5], [-12, 5.7], [-19.5, 5.9], [-9.5, 17.6], [-3.5, 25], [-3.5, 32.5], [-23.5, -19.5]] as const) {
      lampPost(R(X(x), z), g, X(x), z); block(X(x), z, 0.35);
    }
    mineLamp(R(X(-4.8), -22.5), g, X(-4.8), -22.5, Y(Math.PI / 2)); block(X(-4.8), -22.5, 0.4);

    // ── 광산 쪽 마당 소품: 광석 더미 · 레일 위 광차 · 곡괭이 걸이
    orePile(R(X(-20), -27), g, X(-20), -27, Y(0.3), rand); block(X(-20), -27, 1.2);
    cart(R(X(-25.5), -27.5), rand, X(-25.5), -27.5, Y(0.5), g); railStub(R(X(-25.5), -27.5), X(-25.5), -27.5, Y(0.5) + Math.PI / 2, 3.4); block(X(-25.5), -27.5, 1.1);
    pickRack(R(X(-19), -35.5), X(-19), -35.5, Y(0.2)); block(X(-19), -35.5, 1.0);
    crate(R(A.x, A.z), X(-26.6), 0, -34.2, 0.85, 0.3); crate(R(A.x, A.z), X(-26.3), 0, -35.2, 0.7, -0.2); block(X(-26.5), -34.7, 0.9);
    logs(R(Bh.x, Bh.z), X(-35.5), 28, Y(0.3)); block(X(-35.5), 28, 0.9);

    // ── 벤치·꽃: 광장 둘레(분수를 봄) · 가게 앞 꽃 통
    bench(R(X(-10.4), 13.6), X(-10.4), 13.6, Y(Math.PI / 2));
    bench(R(X(-5.6), 19.9), X(-5.6), 19.9, Y(face(-5.6, 19.9, 0, 11)));
    for (const [x, z, ci] of [[-11.4, -3.6, 0], [-18.6, -3.6, 2], [-21.5, 6.8, 3]] as const) { flowerBarrel(R(X(x), z), X(x), z, ci); block(X(x), z, 0.5); }
    for (const [x, z] of [[-8.2, 20.4], [-11.6, 10.2]] as const) flowerBush(R(X(x), z), rand, X(x), z, 0.85); // 광장 둘레 꽃 덤불

    // ── 울타리: 서쪽 끝(언덕 남쪽 ~ 남쪽 끝) · 남쪽 끝(호수 옆까지) · 북쪽 끝(광산 산 옆까지)
    fenceRun(R(X(-39), 40), rand, X(-fence), 23.5, X(-fence), WALK.maxZ - 0.6, 3.6);
    fenceRun(R(X(-30), 50), rand, X(-fence), WALK.maxZ - 0.6, X(-16.5), WALK.maxZ - 0.6, 3.6);
    fenceRun(R(X(-30), -38), rand, X(-fence), WALK.minZ + 0.6, X(-15), WALK.minZ + 0.6, 3.6);

    // ── 나무(걷는 땅 안은 띄엄띄엄, 광장↔단 사이는 비움) · 언덕 옹벽 아래 덤불 · 구석 바위
    for (const [x, z, sc] of [[-36.6, -36.4, 1.1], [-23, -36.2, 1.0], [-36.4, 31, 1.15], [-23.5, 43, 1.0], [-35.6, 55, 1.1], [-17, 53.2, 0.9], [-21, 17, 0.95]] as const) {
      roundTree(R(X(x), z), rand, X(x), z, sc, 6); block(X(x), z, 0.9 * sc);
    }
    for (const z of [-37.4, -34.2, 15.2, 18.6, 21.6]) bush(R(X(-38.4), z), rand, X(-38.4), z, 0.95 + rand() * 0.3);
    for (const [x, z] of [[-14, -24.5], [-31, 10.5], [-27, 13.5], [-13.6, 26.5]] as const) bush(R(X(x), z), rand, X(x), z, 0.9 + rand() * 0.3);
    for (const [x, z, k] of [[-38, 46, 1.2], [-11.5, -38.2, 1.1]] as const) rocks(R(X(x), z), rand, X(x), z, k);
  }
}
