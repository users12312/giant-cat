// RULES.houseMission: 거실 놀이 한 판(하루) · 말썽 게이지(11-26 사장님: 크기 게이지 대신 — 구간을 지나면 자라고, 가득 차면 현관 틈으로 탈출) · 물건 필요 크기·점수 · 큰 물건 쓰러짐. 글은 쉬운 말로 짧게.
// 판정은 lab/house/catRound.ts(하루·말썽 게이지·결과 카드) · catGrow.ts(게이지 구간·커지는 순간·필요 크기) · catBig.ts(큰 물건) · catMission.ts(왼쪽 위 '다음 크기가 되면' 판) · houseEscape.ts(가득 → 현관 탈출)
// list = 옛 '오늘의 말썽'(맛보기 v2) — 지금은 판정만 남고 화면·게이지에는 안 나옴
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
  // 한 판(하루): 시간 안에 말썽 게이지가 가득 = 아빠가 쓰레기 버리러 현관문을 연 틈으로 탈출(→ 시장). 시간이 다 되면 아빠 품에서 TV 보는 마무리
  round: {
    day: 360, // 하루 길이(초)
    chainWindow: 1.6, chainBonus: 0.1, chainMax: 1.5, // 이 시간(초) 안에 이어지면 연쇄(+N) · 연쇄 n 번째는 (1 + 0.1×(n-1))배, 최대 1.5배
  },
  // 말썽 게이지(하나로 이어진 막대): 넘어뜨리고(fall·topple) 깨고(break) 먹으면(eat) 물건 점수만큼 참. 구간(full)을 하나 지날 때마다 '쑥' 자람(아기 → 청소년 → 어른),
  //  어른 구간까지 다 차면 가득(catGrow 'max'). 크기 단계 이름·배율은 shared/rules/houseSize.ts stages. 넘친 몫은 다음 구간으로 이어 감. 아빠가 치워도 줄지 않음
  grow: {
    full: [12, 50, 85] as readonly number[], // 구간 길이(아기→청소년 ≈ 머그 하나 깨고 몇 개 떨어뜨리면 = 1분 안 · 청소년→어른 ≈ 의자·노트북·바구니 · 어른 구간 ≈ TV·스탠드·캣타워) — 옛 4단계 표(12·58·95, 11-24 house-break-test pace)를 3구간으로 줄인 추정
    add: { fall: 2, topple: 1, break: 8, mission: 8 } as const, // 바닥에 떨어짐 · 넘어짐 · 깨짐 × 물건 점수(아래 items.pts) · 말썽 하나(물건 점수 없음)
    low: [1, 0.8, 0.6, 0.45] as readonly number[], // 내 단계보다 0·1·2·3 단계 낮은 물건은 점수를 이만큼만(큰 것을 노리게)
    bubble: 6, // 못 넘기는 물건 말풍선 '조금만 더 커지면…' 사이 최소 시간(초). 물건마다 한 판에 한 번(어른보다 큰 몸이 필요한 것은 말풍선 없음)
    door: 0.35, // (옛 4단계 현관문, 지금 놀이엔 안 씀) 몸 앞끝이 현관문에 이 거리(m) 안이면 닿음
    lose: 0.1, // 아빠에게 잡혀 방석으로 옮겨지면 지금 구간의 이 몫만큼 게이지가 깎임(단계는 안 내려감 · 시장 상인과 같은 손해)
  },
  // 가득 → 현관 탈출 장면(lab/house/houseEscape.ts): fade = 어두워졌다 밝아지는 시간(초) · dad = 아빠 시작 자리(x, z) · walk = 아빠 걷기(m/s) ·
  //  door = 현관문을 여는 데 걸리는 시간(초) · out = 문 밖에서 아빠가 걸어갈 곳(골목, x, z) · cat = 고양이 시작 자리(x, z, 방향 도) · go = 문이 이만큼 열린 뒤(초) 고양이가 뜀 ·
  //  run = 고양이 뛰는 입력 세기(0~1) · side = 문 밖에서 아빠 반대쪽으로 비켜 뛰는 x · tip = 아래 한 줄 안내
  escape: { fade: 0.35, dad: [3.59, 1.95] as readonly number[], walk: 0.85, door: 0.8, out: [2.55, 9.0] as readonly number[], cat: [3.05, 0.85, 20] as readonly number[], go: 0.5, run: 1, side: 4.35,
    tip: '아빠가 쓰레기 버리러 나가요 — 지금이야!',
    outLight: { sun: 2.2, env: 0.6 } }, // 골목(밖)에서 고양이 빛: 집 해 6.5 → 2.2 · 골목 탐침 0.6(그대로면 털이 하얗게 타 줄무늬가 안 보임)
  // 물건마다 필요 크기(need: 0 아기 · 1 청소년 · 2 어른 · 3 빅캣(놀이에선 못 넘김, 빅캣 20초용) — 이 단계부터 넘어뜨리고 깰 수 있음, 그 전엔 밀어도 꿈쩍 않음)와 점수(pts: 클수록 많이).
  // 이름 = 물건 id(lab/house/catItems.ts ITEMS · 큰 물건 catBigItems.ts BIG), 선반 소품은 'shelf:종류'(catShelf.ts). 표에 없으면 need 0 · pts 1.
  // 큰 물건은 넘어짐·떨어짐을 한 번(topple)으로만 셈(+ 화면이 깨지면 break) → pts = 한 번 넘어뜨리면 차는 양. hits = 몇 번 쳐야 넘어가나(그 전엔 흔들리고 제자리)
  items: {
    mug: { need: 0, pts: 1 }, mug2: { need: 0, pts: 0.4 }, // mug2 = 방석 앞 스툴의 첫 머그(처음 5초 안에 깨도 단계가 바로 넘어가지 않게 게이지 1/3쯤)
    mug3: { need: 0, pts: 1.2 }, // 머그(식탁 아빠 머그는 조금 더)
    remote: { need: 0, pts: 0.6 }, coaster: { need: 0, pts: 0.3 }, phone: { need: 0, pts: 0.8 }, pen: { need: 0, pts: 0.3 }, mouse: { need: 0, pts: 0.6 },
    tangerine: { need: 0, pts: 0.5, eat: 1.5 }, apple: { need: 0, pts: 0.5, eat: 1.5 }, yarn: { need: 0, pts: 0.5 },
    succulent: { need: 0, pts: 1 }, budvase: { need: 0, pts: 1 }, book: { need: 0, pts: 0.8 }, tissue: { need: 0, pts: 0.8 },
    cushion: { need: 1, pts: 2 }, // 방석 쿠션(30 cm): 아기에겐 너무 큼
    'shelf:book': { need: 0, pts: 0.4 }, 'shelf:candle': { need: 0, pts: 0.5 }, 'shelf:bird': { need: 0, pts: 0.5 }, 'shelf:vase': { need: 0, pts: 1 },
    'shelf:frame': { need: 1, pts: 1.5 }, // 액자
    // ---- 11-26 더 많은 물건(lab/house/catMore.ts MORE): 주방 조리대 · 식탁 · 거실 · 선반. eat = 떨어진 걸 먹으면 크기 게이지에 바로 더하는 양(아래 eat) ----
    plate1: { need: 0, pts: 0.8 }, plate2: { need: 0, pts: 0.8 }, plate3: { need: 0, pts: 0.8 }, // 접시(깨짐)
    cup1: { need: 0, pts: 0.7 }, cup2: { need: 0, pts: 0.7 }, cup3: { need: 0, pts: 0.7 }, cup4: { need: 0, pts: 0.9 }, // 컵(깨짐, cup4 = 높은 선반)
    fish1: { need: 0, pts: 0.4, eat: 3 }, fish2: { need: 0, pts: 0.4, eat: 3 }, snack1: { need: 0, pts: 0.5, eat: 2.5 }, snack2: { need: 0, pts: 0.5, eat: 2.5 },
    apple2: { need: 0, pts: 0.5, eat: 1.5 }, tangerine2: { need: 0, pts: 0.5, eat: 1.5 }, remote2: { need: 0, pts: 0.6 }, magazine1: { need: 0, pts: 0.5 }, magazine2: { need: 0, pts: 0.5 },
    cereal: { need: 1, pts: 2 }, bowl: { need: 1, pts: 2 }, cushion2: { need: 1, pts: 2 }, plant: { need: 1, pts: 2.5 }, // 청소년부터(시리얼 상자·과일 그릇·쿠션·선반 화분)
    pot: { need: 2, pts: 3 }, // 냄비(무거움): 어른부터
    // ---- 큰 물건(catBigItems.ts): 청소년 = 의자·노트북·바구니·로봇 / 어른 = TV·스탠드·캣타워 / 빅캣(놀이 밖) = 식탁·책장·냉장고 문 ----
    chair1: { need: 1, pts: 8, hits: 1 }, chair2: { need: 1, pts: 8, hits: 1 }, chair3: { need: 1, pts: 8, hits: 1 }, chair4: { need: 1, pts: 8, hits: 1 },
    laptop: { need: 1, pts: 1.6, hits: 1 }, // 떨어지면 1.6 + 화면 깨지면 8 × 1.6
    basket: { need: 1, pts: 7, hits: 1 }, robot: { need: 1, pts: 6, hits: 1 }, // 로봇청소기는 넘어뜨리는 대신 '깨우기'(한동안 돌아다님, 올라타면 같이 감)
    tv: { need: 2, pts: 3.3, hits: 1 }, // 넘어지면 3.3 + 화면 깨지면 8 × 3.3
    lamp: { need: 2, pts: 15, hits: 1 }, catTower: { need: 2, pts: 20, hits: 2 },
    table: { need: 3, pts: 30, hits: 1 }, bookcase: { need: 3, pts: 40, hits: 2 }, fridgeDoor: { need: 3, pts: 25, hits: 1 }, // 빅캣 전용(실제 크기 고양이는 못 넘김)
  } as Readonly<Record<string, { need: number; pts: number; hits?: number; eat?: number }>>,
  // 먹기(lab/house/catEat.ts): 떨어진(제자리보다 drop m 아래) 먹을 것(items eat) 옆에서 F·클릭·[앞발] → 앞발 대신 고개 숙여 먹음.
  //  몸 앞끝에서 reach(아기 기준 m, 배율 비례) 안 · 발 높이 ±dy · 앞쪽 ±cone 도 · secs 초 동안 멈춰 먹고 bite 초에 물건이 사라짐 · 게이지 += eat × (1 + stage × perStage)
  eat: { reach: 0.16, dy: 0.08, cone: 70, secs: 0.9, bite: 0.5, drop: 0.1, perStage: 0.5 },
  // 큰 물건 쓰러짐(lab/house/catBig.ts): 칠 때 넘어지는 데 꼭 필요한 돌림 빠르기의 몇 배(흔들림 = 1 아래라 제자리로, 넘어감 = 1 넘음) · 같이 미는 빠르기(m/s) ·
  // 깨질 때 떨어져 나가는 화면 조각 수 · 로봇청소기(깨어 있는 시간 초·빠르기 m/s·막히면 도는 각 도) · 냉장고 문(열리는 각 도·용수철 세기·감쇠) ·
  // 아빠가 다시 세우러 오는 거리(m, 들고 갈 수 있는 것만) · 쓰러진 상자를 고양이가 지나가게 나누는 길이(m)
  // slide·slideT = 식탁을 칠 때 미는 빠르기(m/s)·시간(초, 점점 줄어듦) · screenV = 화면이 깨지는 부딪힘 빠르기(m/s, 물건은 2.4) · moved = 이만큼(m) 밀려나도 '넘어뜨림'으로 셈
  // fric = 큰 물건이 바닥·벽에 미끄러지는 마찰(몸 전체, 닿는 점 수로 나눠 씀)
  big: { rock: 0.6, tip: 1.35, shove: 0.25, slide: 2.0, slideT: 0.45, slideFric: 0.03, screenV: 1.5, moved: 0.35, fric: 0.5, shards: { tv: 6, laptop: 3 } as Readonly<Record<string, number>>, robot: { secs: 14, speed: 0.24, turn: 110 },
    door: { open: -96, k: 30, damp: 5 }, carry: 0.25, chunk: 0.35 },
  // 넘어뜨리기 손맛(11-23 사장님 '물건이 안 떨어져'): 길이는 1단계 아기(배율 0.4) 기준 m → 지금 배율에 비례(catScale/0.4), 빠르기는 √비례.
  // 앞발 돕기(lab/house/catHouse.ts): F·클릭·[앞발] 때 겨눈 것이 없으면 ±turn 도 안의 가장 가까운 물건 쪽으로 몸을 돌림 · 동작이 이 프레임(at)까지 진짜로 못 맞혔으면 그것(없으면 앞쪽 ±cone 도 안의
  //  가장 가까운 것)을 대신 침 — 몸 앞끝에서 reach 안 · 발보다 down 아래 ~ up 위까지(낮은 스툴 위는 바닥에서도 닿음) · 고양이에서 먼 쪽으로 push m/s + 위로 lift
  // 몸으로 밀기: 걷거나 뛰다 몸 앞이 작은 물건에 닿아 있는 동안 물건을 가는 쪽으로 bump × 내 빠르기(최소 bumpMin m/s)까지 밀어 냄(bumpGap 초마다 다시 봄)
  // 못 넘기는 물건: 닿거나 치면 wobble 초 동안 wobbleDeg 도 흔들림(같은 물건은 1초에 한 번)
  // 뛰면서 앞발(11-27 사장님 '뛰어다니면서도 앞발로 쳐서 날아가게'): 방향을 누른 채 움직이는 중(빠르기 moveFrom m/s 넘음) 앞발 = 멈추지 않고 한쪽 앞발을 휘두름(걸음 위에 얹음, 공중에서도).
  //  길이는 아기(0.4) 기준 m → 배율 비례, 빠르기는 √비례 × 빠른 판 앞발 힘(BOOST.paw) · dur = 휘두름(초) · hit = 맞는 순간(dur 의 몫) ·
  //  reach = 몸 앞끝에서 닿는 거리 · lead = 달리는 빠르기 × 이 초만큼 앞에서 고름(지나치기 전에) · cone = 앞쪽 ±도(넉넉히 = 폰에서 잘 맞음) · up·down = 발 기준 위·아래 ·
  //  push = 날리는 빠르기(m/s) · side·fwd = 방향 섞기(앞발이 오는 쪽 바깥 · 앞) · pop = 위로 톡(m/s) · carry = 고양이 빠르기를 이 몫만큼 더함 ·
  //  mass = 기준 무게(kg): 빠르기 × √(mass/무게) 를 heavy~light 로 자름(가벼운 건 멀리 날고 무거운 건 미끄러지거나 기울기만) · spin = 도는 빠르기(rad/s, 가벼운 것)
  swat: { moveFrom: 0.05, dur: 0.26, hit: 0.45, reach: 0.15, lead: 0.1, cone: 70, up: 0.2, down: 0.05, push: 2.1, side: 1, fwd: 0.55, pop: 1.3, carry: 0.55, mass: 0.25, light: 1.5, heavy: 0.3, spin: 14 },
  topple: { cone: 45, turn: 80, reach: 0.14, up: 0.17, down: 0.04, push: 1.9, lift: 0.55, at: 66, bump: 1.1, bumpMin: 0.35, bumpGap: 0.03, wobble: 0.5, wobbleDeg: 5 },
  // 넘어뜨릴 수 있는 물건 표시(lab/house/houseMark.ts): 가까이(range m, 아기 기준 · 고양이 배율에 비례) · 밑이 발보다 up m 이하(배율 비례)인 움직일 수 있는 물건에 빛 판(최대 max 개 = 그리기 max 번) ·
  //  scale·hotScale = 물건 크기의 몇 배 · minSize = 가장 작은 지름 m · alpha·hotAlpha = 짙기(앞발로 칠 물건이 hot) · colors = 깨지는 것(fragile) / 그 밖(plain)
  // 넘어뜨릴 수 있는 물건 표시(lab/house/houseMark.ts — 물건 위 작은 반짝임): range·up = 고양이 둘레 거리·높이(m, 아기 0.4 기준, 커지면 늘림) · max = 한꺼번에 개수 ·
  //  px·hotPx = 크기(화면 높이에 대한 몫, 앞발로 칠 물건은 hot) · lift = 윗면 위로 띄움(m) · speed = 반짝 빠르기 · alpha = 진하기
  mark: { range: 1.6, up: 1.1, max: 6, px: 0.05, hotPx: 0.072, lift: 0.02, speed: 3.2, hotSpeed: 5.5, alpha: 0.95, hotAlpha: 1, colors: { plain: 0xffd36b, fragile: 0x8fd3ff } },
  maxAwake: 26, // 동시에 움직이는 물체 상한(폰). 넘으면 거의 멈춘 것부터 재움(넘어지는 중인 책은 안 재움)
  // 깨지는 모습(⑥, lab/house/catShatter·catShatterFx.ts): 작은 깨지는 물건이 세게 부딪히면 미리 나눈 조각(물건마다 pieces 개, 와르르 때는 min 개까지 합침)으로 바뀌어 튐.
  //  조각 물리는 잠깐만: 다 멈추거나 life 초가 지나면 한 덩어리로 굳힘(그리기 1번) · 동시에 튀는 조각 전체 상한 maxLive(넘으면 오래된 것부터 굳힘) ·
  //  깨진 면 두께 rim(m, 유약 바른 것은 안쪽 흙색 크림) · 튀는 빠르기: 바깥으로 kick m/s · 위로 up[0]~up[1] m/s · 돌기 spin rad/s ·
  //  닿는 순간 둥근 먼지 puffs 개(puffLife 초) · 물·흙 자국(spill: 물건 id → 'water'·'soil', 바닥에서 깨질 때만, 집 전체 maxStains 개까지, 아빠가 치우면 사라짐)
  shatter: { pieces: 6, min: 3, maxLive: 24, life: 2.4, rim: 0.0045, kick: 0.6, up: [0.45, 1.0] as readonly number[], spin: 11, puffs: 8, puffLife: 0.5, maxStains: 6,
    spill: { succulent: 'soil', plant: 'soil', budvase: 'water', bpot: 'soil', bsucc: 'soil' } as Readonly<Record<string, 'water' | 'soil'>> },
  danger: 0.32, // 고양이가 깨지는 물건에서 이 거리(m) 안이면 아빠가 서둘러 와서 높은 곳으로 치움(안전장치)
} as const;
