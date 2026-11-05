// 닉네임 단어 목록(앞말·뒷말). 서버는 번호 2개([앞, 뒤])만 저장하고, 화면에 보일 때 여기서 글자로 바꾼다.
// 나쁜 말이 들어올 틈이 없게 쉬운 말만 직접 골랐다. 한번 정한 번호의 순서는 바꾸지 않는다(바꾸면 옛 닉네임이 달라짐). 늘릴 땐 뒤에 붙인다.
import type { Nick } from '../../shared/protocol';

export const NICK_FRONT = [
  '졸린', '배고픈', '느긋한', '용감한', '부지런한', '행복한', '씩씩한', '수줍은', '따뜻한', '포근한',
  '엉뚱한', '조용한', '똑똑한', '통통한', '상냥한', '든든한', '느린', '반짝이는', '놀란', '신나는',
] as const;

export const NICK_BACK = [
  '감자', '고구마', '두부', '호박', '도토리', '만두', '토끼', '다람쥐', '오리', '펭귄',
  '거북이', '구름', '별', '달팽이', '호떡', '붕어빵', '밤톨', '버섯', '곰돌이', '참새',
] as const;

/** 번호가 목록보다 크면 돌려서 쓴다(서버 상한이 목록보다 커도 깨지지 않게). 이상한 값은 0번 */
const pick = (list: readonly string[], i: number): string => list[Number.isInteger(i) && i >= 0 ? i % list.length : 0];

/** [앞말 번호, 뒷말 번호] → "졸린 감자" */
export function nickText(nick: Nick): string {
  return `${pick(NICK_FRONT, nick[0])} ${pick(NICK_BACK, nick[1])}`;
}
