// 정해진 감정 표현 8개 (자유 채팅 없음). 숫자키 1~8 이 이 순서.
// img = 그림 아이콘(public/emotes/<id>.webp, 128×128 투명). 그림이 없거나 못 받으면 icon(이모지)을 대신 쓴다.
// 그리는 곳: emoteBubble.ts(말풍선), emotePicker.ts(고르기 단추).
export const EMOTE_LIST = [
  { id: 'heart', icon: '❤️', name: '좋아', img: '/emotes/heart.webp' },
  { id: 'thumbs', icon: '👍', name: '최고', img: '/emotes/thumbs.webp' },
  { id: 'wow', icon: '😮', name: '우와', img: '/emotes/wow.webp' },
  { id: 'laugh', icon: '😆', name: '하하', img: '/emotes/laugh.webp' },
  { id: 'sleepy', icon: '😴', name: '졸려', img: '/emotes/sleepy.webp' },
  { id: 'clap', icon: '👏', name: '짝짝', img: '/emotes/clap.webp' },
  { id: 'paw', icon: '🐾', name: '냥냥', img: '/emotes/paw.webp' },
  { id: 'star', icon: '⭐', name: '반짝', img: '/emotes/star.webp' },
] as const;

export type EmoteDef = typeof EMOTE_LIST[number];
export type EmoteId = EmoteDef['id'];

/** 감정 단추를 여는 작은 단추의 아이콘 */
export const EMOTE_TOGGLE_ICON = '😊';

const imgCache = new Map<EmoteId, Promise<HTMLImageElement | null>>();

/** 감정 그림을 한 번만 받아 나눠 쓴다. 못 받으면 null (부른 쪽이 이모지로 대신) */
export function loadEmoteImg(def: EmoteDef): Promise<HTMLImageElement | null> {
  let p = imgCache.get(def.id);
  if (!p) {
    p = new Promise<HTMLImageElement | null>((resolve) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = def.img;
    });
    imgCache.set(def.id, p);
  }
  return p;
}
