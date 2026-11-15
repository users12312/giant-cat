// 폰 ↔ 서버가 주고받는 메시지 모양. 폰(src/net)과 서버(server/src)가 같이 쓴다.
// 글자(JSON) 한 줄 = 메시지 하나. 't' 가 종류.
// 원칙: 폰은 "무엇을 하려고 했다"만 보낸다. 돌·츄르·털 개수, 성공 여부는 서버가 정해서 알려 준다.

/** 바뀌면 숫자를 올린다. 서버와 다르면 폰에 "새로고침" 안내 */
import type { Phase, TeamId } from './round';

export const PROTOCOL_VERSION = 11; // 11: 낚시(ClientMsg 'cast'·'reel' · ServerMsg 'bite'·'fish' · Anim 5 = 낚시 중, shared/fish.ts) / 10: 광석 다툼('hp'.d 두 팀 깎은 양 · 'mined'.k 연속·j 대박 · 'lost' 새 메시지 — 더 많이 깎은 팀이 가져감, shared/oreClaim.ts) / 9: 한 맵 대결(두 팀이 한 마을·광산에서 서로 보임). MinerInfo.team · 광석 배열 방 하나 · 아래 '받는 사람' 표 / 8: 반짝 광맥('vein' 메시지 · welcome.vein) + 신바람(hp·mined 의 g·fe) / 7: 기차가 마을 둘레 고리를 돎(선로 벽·건널목 판정이 바뀌어 옛 폰은 새로고침) / 6: 자리 비움(NoReason 'afk' · CLOSE.idle), 팀 옮기기는 끊지 않고 welcome 을 다시 보냄(CLOSE.team 없어짐) / 5: 준비(ClientMsg 'ready' · RoundMsg.ready/readyN · Phase 'lobby' · NoReason 'notready') / 4: 팀 대결(welcome.team·round · 'round' 메시지 · CatView.rival* · NoReason 'round' · CLOSE.team) / 2: MinerInfo.zone · 'zone' 메시지 추가 / 3: 옷(MinerInfo.outfit · 'outfit' 메시지 · 조공은 정장만)

/** 연결을 닫을 때 쓰는 번호(4000번대는 우리 것) */
export const CLOSE = {
  version: 4000, // 버전이 다름 → 새로고침
  full: 4001, // 방이 꽉 참 → 다시 배정받기
  duplicate: 4002, // 같은 아이디로 다른 곳에서 들어옴
  flood: 4003, // 메시지를 너무 많이 보냄
  auth: 4004, // 신분증(토큰)이 틀림
  // 4005 는 예전 '팀 바뀜'(지금은 끊지 않고 welcome 을 다시 보낸다). 다시 쓰지 말 것
  idle: 4006, // 오래 아무것도 안 해서 끊음 → 화면을 누르면 다시 접속
} as const;

/** 정해진 감정 표현만(자유 채팅 없음) */
export const EMOTES = ['heart', 'thumbs', 'wow', 'laugh', 'sleepy', 'clap', 'paw', 'star'] as const; // 순서 = src/ui/emotes.ts EMOTE_LIST
export type Emote = typeof EMOTES[number];

/** 0 서 있기 · 1 걷기 · 2 달리기 · 3 캐기 · 4 조공 · 5 낚시 중(낚싯대를 든 모습. 던지면 서버가 5, 끝나면 0) */
export type Anim = 0 | 1 | 2 | 3 | 4 | 5;
export const ANIM_MAX = 5;

/** 개인 지갑(매일 초기화 안 됨) */
export interface Wallet {
  ore: number; // 광석 값
  churu: number; // 들고 있는 츄르
  fur: number; // 주운 고양이 털
  pick: number; // 곡괭이 단계(1부터)
}

/** 닉네임 = [앞말 번호, 뒷말 번호]. 단어 목록은 폰에 있다(예: "졸린" + "감자") */
export type Nick = [number, number];

/** 한 방 안의 구역: 마을 · 광산. 위치(pos)는 같은 구역 사람에게만 간다 */
export type ZoneId = 'village' | 'mine';

/** 옷: 광부복 · 집사 정장(조공은 정장만). src/miner/miner.ts 의 Outfit 과 같은 글자 */
export const OUTFITS = ['miner', 'butler'] as const;
export type OutfitId = typeof OUTFITS[number];

/** 같은 방 광부 한 명(사람·AI 똑같은 모양). 팀이 바뀌면 바뀐 MinerInfo 로 'join' 이 다시 온다(같은 n 을 갈아 끼우면 됨) */
export interface MinerInfo {
  n: number; // 방 안 번호(짧게 보내려고. 방 전체에서 겹치지 않음)
  nick: Nick;
  team: TeamId; // 0 주황(서쪽) · 1 파랑(동쪽). 안전모 색 = rules.duel.teamHat[team]
  color: number; // 안전모 색 번호 = rules.duel.hatIndex[team](서버가 팀으로 정함, 폰이 보낸 색은 무시). 옛 화면 호환용 — 새 화면은 team 을 쓴다
  zone: ZoneId; // 지금 있는 구역
  outfit: OutfitId; // 지금 입은 옷
  x: number; z: number; yaw: number; a: Anim;
}

/** 위치 한 줄: [번호, x×10, z×10, 방향(0~255), 동작]. 정수로 줄여서 보낸다 */
export type PosRow = [n: number, x10: number, z10: number, yaw8: number, a: Anim];

/** 광석 상태. back = 다시 생기는 시각(서버 ms, 0 이면 지금 있음) */
export interface OreView { i: number; hp: number; back: number }

/** 반짝 광맥: i 번 광석이 end(서버 ms)까지 반짝(값이 rules.vein.value 로 바뀜). 두 팀 같은 번호 */
export interface VeinView { i: number; end: number }

/** 바닥에 떨어진 털 */
export interface FurView { id: number; x: number; z: number }

/** 오늘의 집사 한 줄 */
export interface TopEntry { nick: Nick; fed: number }

/** 전국에 하나뿐인 고양이 상태(고양이 서버가 계산) */
export interface CatView {
  day: string; // 게임 날짜 'YYYY-MM-DD'(한국 시각 04:00 에 바뀜). 무늬는 shared/coat.ts coatForDay(day)
  mass: number; // 몸무게 M
  size: number; // 몸집 배율 S = (M/M0)^(1/3), 단계 하한 적용
  stage: number; // 지금 단계 번호(GROWTH.stageSizes)
  burnPerHour: number; // 시간당 소화량(대사량)
  toNext: number | null; // 다음 단계까지 남은 먹이(마지막 단계면 null)
  fedToday: number; // 오늘 전국에서 바친 츄르 수
  feeders: number; // 오늘 조공한 사람 수
  players: number; // 지금 접속한 사람 수(전국)
  top: TopEntry[]; // 오늘의 집사 순위
  nextResetAt: number; // 다음 초기화 시각(ms)
  team?: TeamId; // 팀 대결: 이 냥님이 우리 팀 냥님
  rivalSize?: number; // 팀 대결: 상대 팀 냥님 크기
  rivalMass?: number;
  serverTime: number; // 서버 시각(ms) — 폰이 시계 차이를 맞출 때
}

// ───────── 폰 → 서버
export type ClientMsg =
  | { t: 'move'; x: number; z: number; yaw: number; a: Anim } // 움직일 때만, 초당 최대 5번
  | { t: 'hit'; i: number } // i번 광석을 한 번 침
  | { t: 'buy'; n: number } // 츄르 n개 사기(0 = 살 수 있는 만큼)
  | { t: 'tribute'; n: number } // 츄르 n개 바치기
  | { t: 'pick'; id: number } // 털 줍기
  | { t: 'upgrade' } // 곡괭이 올리기
  | { t: 'emote'; e: number } // 감정 표현(EMOTES 번호)
  | { t: 'ready'; v: boolean } // 준비 누르기(true) · 쉬기(false). 준비한 사람만 판에 참여
  | { t: 'outfit'; o: OutfitId } // 옷 바꾸기(정장은 옷장 앞에서만. 광산에 들어가면 서버가 광부복으로 바꿈)
  | { t: 'cast' } // 낚싯대 던지기(나루 끝에서만. 무는 시각·종류는 서버가 뽑아 혼자 가짐)
  | { t: 'reel' }; // 당기기(서버 시각으로 판정)
// 살아 있나 확인은 JSON 이 아니라 글자 'p' 를 보내면 'q' 가 온다(서버가 깨지 않고 자동 답장).

// ───────── 서버 → 폰
// 받는 사람(버전 9, 한 맵 대결):
//   방 전체(두 팀 모두) = join · leave · zone · outfit · ore · fed · emote · vein · round
//   같은 구역(마을/광산) 사람만, 팀 구분 없이 = pos
//   자기 팀만 = fur · furGone · cat(우리 냥님 + rivalSize) · reset
//   나에게만 = welcome · fix · wallet · hp · mined · lost · no · bite · fish
//   welcome.miners = 방 안 모든 사람 + 두 팀 AI(team 으로 구분) · welcome.ores = 방에 하나뿐인 광석 배열 · welcome.furs = 우리 팀 털만
//   'fed' 의 n 으로 MinerInfo.team 을 보면 어느 냥님에게 날아가는 츄르인지 안다. 상대 냥님에게는 조공할 수 없다(서버가 'far')
export type NoReason = 'far' | 'poor' | 'gone' | 'max' | 'wait' | 'suit' | 'round' | 'notready' | 'afk'; // suit = 정장이 아니라 조공 못 함 · round = 지금은 판 진행 중이 아님 · afk = 한참 가만히 있어서 쉬기로 바뀜

export type ServerMsg =
  | {
      t: 'welcome'; v: number; me: number; room: string;
      wallet: Wallet; todayFed: number;
      miners: MinerInfo[]; ores: OreView[]; furs: FurView[];
      cat: CatView | null;
      team: TeamId; round: RoundMsg | null; // 팀 대결: 내 팀 · 지금 판 상태. 판 사이에 팀이 바뀌면 같은 연결로 welcome 이 한 번 더 온다(세상을 통째로 다시 받음)
      vein: VeinView | null; // 지금 반짝이는 광맥(판 중간에 들어온 사람용. 없으면 null)
    }
  | { t: 'join'; m: MinerInfo }
  | { t: 'leave'; n: number }
  | { t: 'pos'; p: PosRow[] } // 초당 5번, 바뀐 사람만, 같은 구역(마을/광산) 사람만(두 팀 모두)
  | { t: 'zone'; n: number; zone: ZoneId; x: number; z: number } // n 번이 구역을 옮김(방 전체에 한 번, 본인 포함). x·z = 마지막 위치. 내 구역과 다르면 화면에서 숨김
  | { t: 'fix'; x: number; z: number } // 서버가 인정 못 한 이동 → 이 자리로 돌아가기
  | { t: 'wallet'; w: Wallet; todayFed: number } // 내 지갑이 바뀜
  | { t: 'hp'; i: number; hp: number; d?: [number, number]; g?: number; fe?: number } // 내가 친 광석의 남은 체력(나에게만). d = 두 팀이 지금까지 깎은 양(팀 번호 순) · g = 신바람 게이지 0~100, fe = 신바람 끝 시각(서버 ms, 신바람일 때만)
  | { t: 'ore'; i: number; hp: number; back: number } // 광석이 깨짐/다시 생김(방 전체. 광석은 두 팀이 같이 씀 — 더 많이 깎은 팀의 가장 많이 깎은 사람이 받음)
  | { t: 'mined'; i: number; got: number; k: number; j?: 1; g?: number; fe?: number } // i 번 광석을 내가 가져감(나에게만. 마지막 타격이 남이어도 내가 가장 많이 깎았으면). k = 연속 수 · j = 대박 · g·fe 는 'hp' 와 같음
  | { t: 'lost'; i: number; w: TeamId; g?: number; fe?: number } // 내가 마지막에 쳐서 깼지만 w 팀(의 다른 사람)이 가져감(나에게만). g·fe 는 'hp' 와 같음
  | { t: 'vein'; i: number; end: number } // 반짝 광맥 시작(방 전체에 한 번. 끝은 end 시각으로 폰이 셈)
  | { t: 'fed'; n: number; count: number } // 같은 방 누가 츄르를 바침(방 전체, 날아가는 연출용. n 의 팀 냥님에게)
  | { t: 'cat'; c: CatView } // 우리 팀 냥님 최신 상태(자기 팀만)
  | { t: 'fur'; f: FurView[] } // 우리 냥님 털이 떨어짐(자기 팀만. 털 번호는 방 안에서 안 겹침)
  | { t: 'furGone'; id: number; by: number } // 누가 주움(자기 팀만. by = 방 안 번호, 0 = 새 판으로 치움)
  | { t: 'emote'; n: number; e: number }
  | { t: 'outfit'; n: number; o: OutfitId } // n 번의 옷이 바뀜(방 전체, 본인 포함. 거절됐을 때는 본인에게만 지금 옷)
  | { t: 'reset'; day: string } // 새벽 초기화: 새 고양이
  | { t: 'round'; r: RoundMsg } // 판 단계가 바뀔 때(그 사이 시간은 폰이 스스로 셈)
  | { t: 'bite' } // 낚시: 지금 물었다(나에게만, 무는 순간에 보냄 — 미리 알려 주지 않는다)
  | { t: 'fish'; k?: number; got?: number; miss?: 'early' | 'late' } // 낚시 결과(나에게만): k = 종류(rules.fish.kinds 번호)·got = 받은 광석 값, 또는 miss. 지갑은 'wallet' 이 뒤따름
  | { t: 'no'; why: NoReason; what: ClientMsg['t'] }; // 안 됨(이유)

/** 판 상태. endsAt = 이 단계가 끝나는 서버 시각(ms) — 폰은 CatView.serverTime 으로 시계 차이를 맞춘다 */
export interface RoundMsg {
  phase: Phase; round: number; endsAt: number; serverTime: number;
  team: TeamId; // 받는 사람의 팀
  sizes: [number, number]; // 두 팀 냥님 크기(팀 번호 순)
  target: number; // 목표 크기
  win?: TeamId | -1; // result 단계: 이긴 팀(-1 무승부)
  byTarget?: boolean; // result 단계: 목표에 닿아 일찍 끝남
  mvp?: Nick | null; // result 단계: 이긴 팀 조공 1등(없으면 null)
  members: [number, number]; // 팀 인원(참여하는 사람+AI)
  ready: boolean; // 받는 사람이 준비했나(참여 중인가)
  readyN: number; // 준비한 사람 수(방 전체)
}
