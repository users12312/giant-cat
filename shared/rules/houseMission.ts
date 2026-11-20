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
} as const;
