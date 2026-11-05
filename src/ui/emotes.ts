// 정해진 감정 표현 8개 (자유 채팅 없음). 숫자키 1~8 이 이 순서.
// 이모지는 여기 icon 한 곳에서만 정의한다. 나중에 그림 아이콘(docs/이미지-필요.md 4번)으로 바꿀 때 이 값과
// 그리는 곳(emoteBubble.ts 의 drawBubble, emotePicker.ts 의 버튼)만 고치면 된다.
export const EMOTE_LIST = [
  { id: 'heart', icon: '❤️', name: '좋아' },
  { id: 'thumbs', icon: '👍', name: '최고' },
  { id: 'wow', icon: '😮', name: '우와' },
  { id: 'laugh', icon: '😆', name: '하하' },
  { id: 'sleepy', icon: '😴', name: '졸려' },
  { id: 'clap', icon: '👏', name: '짝짝' },
  { id: 'paw', icon: '🐾', name: '냥냥' },
  { id: 'star', icon: '⭐', name: '반짝' },
] as const;

export type EmoteDef = typeof EMOTE_LIST[number];
export type EmoteId = EmoteDef['id'];

/** 감정 단추를 여는 작은 단추의 아이콘 */
export const EMOTE_TOGGLE_ICON = '😊';
