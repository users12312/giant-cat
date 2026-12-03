// 게임 숫자는 전부 shared/rules* 한 곳에만 둔다: 이 파일 + shared/rules/ 폴더(묶음마다 파일 하나, 아래 RULES 안에 그대로 끼움 → 쓰는 곳은 늘 RULES.x.y).
// 옛 팀 대결·광부·광장·오르기 숫자는 11-27 에 뺐다(git 기록에 있음).
import { HOUSE_RULES } from './rules/house';
import { HOUSE_SIZE_RULES } from './rules/houseSize';
import { HOUSE_MISSION_RULES } from './rules/houseMission';
import { HOUSE_MARKET_RULES } from './rules/houseMarket';
import { BIG_CAT_RULES } from './rules/bigCat';
import { MARKET_ENDING_RULES } from './rules/marketEnding';
import { QUICK_RULES } from './rules/quick';
import { CHAIN_RULES } from './rules/chain';
import { ROOMS_RULES } from './rules/rooms';
import { STUDY_RULES } from './rules/study';
import { BED_RULES } from './rules/bed';

export const RULES = {
  house: HOUSE_RULES, // 집고양이 말썽 고양이 조작 → shared/rules/house.ts
  houseMission: HOUSE_MISSION_RULES, // 거실 놀이 오늘의 말썽 목록 → shared/rules/houseMission.ts
  houseMarket: HOUSE_MARKET_RULES, // 시장 1차 판(실제 크기 어른 · 말썽 게이지 · 물건 점수 · 상인 · 끝 장면) → shared/rules/houseMarket.ts
  bigCat: BIG_CAT_RULES, // 빅캣 20초(시장 가득 → 거대해져 광장·큰길을 부숨 → 천창 끝) → shared/rules/bigCat.ts
  marketEnding: MARKET_ENDING_RULES, // 시장 끝(이김 꿈·이동장·낮잠 엔딩 · 등급 · 도장) → shared/rules/marketEnding.ts
  quick: QUICK_RULES, // 빠른 판(1분 부수기 + 강화) → shared/rules/quick.ts
  chain: CHAIN_RULES, // 와르르 장치(줄 도미노·탑·굴러가기·쏟아짐·쓸어내기) → shared/rules/chain.ts
  rooms: ROOMS_RULES, // 방 늘리기(복도·아이방: 받기·문·장치 E·F·G) → shared/rules/rooms.ts
  study: STUDY_RULES, // 방 늘리기 2단계(서재: 받기·문·장치 I·J·K) → shared/rules/study.ts
  bed: BED_RULES, // 방 늘리기 3단계(안방: 받기·문·장치 N·L·O) → shared/rules/bed.ts
  houseSize: HOUSE_SIZE_RULES, // 작은 고양이 배율·속도·카메라 → shared/rules/houseSize.ts (적용 shared/houseScale.ts)
} as const;
