// RULES.houseMission: 거실 놀이 '오늘의 말썽' 목록(맛보기 5개). 글은 쉬운 말로 짧게. 판정은 lab/house/catMission.ts
// 둘은 집사와 엮인 꾀 장난(재미 검증 조사: 꾀가 필요한 장난이 질림을 막음): 집사가 앉는 소파 자리를 먼저 차지 · 집사가 못 볼 때 털실 굴리기
export const HOUSE_MISSION_RULES = {
  list: [
    { id: 'mug', text: '머그컵 깨기' },
    { id: 'seat', text: '집사 자리에 먼저 앉기' },
    { id: 'sofaBack', text: '소파 등받이에 올라가기' },
    { id: 'plant', text: '화분 떨어뜨리기' },
    { id: 'yarn', text: '집사 몰래 털실 공 굴리기' },
  ] as readonly { id: string; text: string }[],
  floorY: 0.1, // 이 높이 아래면 '바닥에 떨어짐'
  backY: 0.8, // 이 높이 이상 소파 위면 '등받이'
  seatR: 0.22, // 집사 자리(소파 위 앉는 곳)에서 이 거리 안에 앉거나 엎드리면 성공
  yarnRoll: 1.0, // 털실 공이 이만큼(m) 굴러가면 성공(집사가 보는 동안 굴린 것은 안 셈)
  // 한 판(하루): 엉망 게이지가 가득 차면 승리(아빠가 소파에 드러누움), 시간이 다 되면 아빠 품에서 TV 보는 마무리
  round: {
    day: 360, full: 150, // 하루 길이(초) · 게이지 끝(선반 한 단 와르르 ≈ 1/4 · 말썽 다섯 = 1/3)
    add: { fall: 2, topple: 0.5, break: 10, mission: 10 } as const, // 바닥에 떨어짐 · 선반 위에서 넘어짐 · 깨짐 · 말썽 하나
    cleanup: 3, // 아빠가 하나 치울 때마다 내려감
    chainWindow: 1.6, chainBonus: 0.1, chainMax: 1.5, // 이 시간(초) 안에 이어지면 연쇄 · 연쇄 n 번째는 (1 + 0.1×(n-1))배, 최대 1.8배(책 한 줄 와르르 ≈ 게이지 1/3)
  },
  maxAwake: 26, // 동시에 움직이는 물체 상한(폰). 넘으면 거의 멈춘 것부터 재움(넘어지는 중인 책은 안 재움)
  danger: 0.32, // 고양이가 깨지는 물건에서 이 거리(m) 안이면 아빠가 서둘러 와서 높은 곳으로 치움(안전장치)
} as const;
