// 광부 색(참고그림 광부-T자세.png 에서 뽑음). 모자 노랑은 사람마다 바뀌므로 여기 없다(흰색 자리 = 모자 색).
export const MC = {
  skin: 0xf6c7a2,
  skinDeep: 0xe7a98a,
  blush: 0xf5ab9c,
  nose: 0xefb08e,
  mouth: 0x6b3a2c,
  eye: 0x2a1c18,
  hair: 0x55372a, // 머리색을 고르기 전 기본 머리색(머리카락 자리는 흰색으로 칠하고 이 색을 곱한다)
  white: 0xffffff,
  hatShade: 0xe6e0d6, // 모자 꼭대기 줄·챙 아래(모자 색에 곱해져 살짝 어둡게)
  band: 0x524f4c,
  lampRim: 0x5e5a56,
  lens: 0xffdf96,
  shirt: 0xcdc1ab,
  shirtLight: 0xddd3c1,
  denim: 0x56679a,
  denimDeep: 0x4a5a8a,
  denimLight: 0x6879aa,
  gold: 0xc99a3a,
  belt: 0x7a4a2c,
  buckle: 0xb9b6ad,
  pouch: 0xd8c4a0,
  pouchDeep: 0xc4ae88,
  patch: 0x9a6a44,
  sock: 0xcdb08c,
  boot: 0x8b5734,
  bootDeep: 0x6f4227,
  sole: 0x5a3b2a,
  wood: 0x7a4a2c,
  metal: 0x6d717d,
  metalDark: 0x45474f,
} as const;

/** 곡괭이 머리 색 등급: 돌 · 구리 · 금 · 다이아 (어느 단계가 어느 등급인지는 shared/rules.ts pickaxe.headTier) */
export const PICK_HEAD = [0x6d717d, 0xc2764a, 0xe8b84a, 0x7fe6f2] as const;

/** 머리색(사람마다 고른다, 0~4): 검정·갈색·금발·은발·분홍 */
export const HAIR = [0x2b2420, 0x6b3f26, 0xd9b26a, 0xc9c9cf, 0xf2a2b8] as const;
/** 집사 나비넥타이 색(머리색 번호에 맞춘다): 빨강·갈색·주황·남색·분홍 */
export const TIE = [0xc0392b, 0x7a4a2e, 0xe39a2d, 0x2c3e70, 0xe98aa6] as const;

/** 집사 옷 색(승인된 컨셉 시트 기준) */
export const BC = {
  hairShade: 0xdcdcdc, // 머리카락 덩어리 사이 그늘·넥타이 매듭(곱해지는 색을 살짝 어둡게)
  tongue: 0xe27d7d,
  shirt: 0xf6f3ee,
  collar: 0xffffff,
  vest: 0x6e6e73,
  coat: 0x26232a,
  lapel: 0x3a3640,
  gold: 0xd4a640,
  belt: 0x6b4a33,
  lanternMetal: 0x3b3631,
  glove: 0xf4f1ea,
  gloveDust: 0xd6d1c7,
  trousers: 0x2a2629,
  trouserDust: 0x4d474a,
  shoe: 0x1d1b1e,
  shoeShine: 0x67636d,
  sole: 0x141215,
} as const;
