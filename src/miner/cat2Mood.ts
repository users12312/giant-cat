// 새 광부 고양이(cat2) 감정·성격. 감정 6가지를 귀·꼬리·눈·자세 값으로(설계 docs/꼬리잡기-설계.md 3장, 고양이 몸짓 표는 docs/기록/조사-움직임-1117.md 6장).
// 감정이 바뀌면 rules.cat2Anim.moodSec(0.25초) 안에 부드럽게 넘어간다. 성격(차분·촐랑·겁쟁이·씩씩)은 캐릭터마다 무작위 → 40명이 똑같이 안 움직임.
import { RULES } from '../../shared/rules';

export type Cat2Mood = 'neutral' | 'happy' | 'alert' | 'scared' | 'angry' | 'sad' | 'surprised';
export const CAT2_MOODS: Cat2Mood[] = ['neutral', 'happy', 'alert', 'scared', 'angry', 'sad', 'surprised'];

/** 감정 값(모두 0 = 보통). 각도 라디안 */
export interface MoodVals {
  earP: number;    // 귀 앞(+)·뒤(-)로 젖힘
  earS: number;    // 귀 옆으로 벌림
  earTip: number; // 귀 끝 처짐(+)
  tailLift: number; // 꼬리 들기(+)·내리기(-)
  wag: number;     // 꼬리 살랑 세기 배율 더함
  wagHz: number;   // 꼬리 살랑 빠르기 배율 더함
  puff: number;    // 꼬리 부풂(크기 더함)
  shiver: number;  // 꼬리 끝·몸 떨림
  close: number;   // 눈 감김(0~1)
  big: number;     // 눈 크기 더함
  lid: number;     // 눈꺼풀 기울기: + 안쪽 아래(화) / - 안쪽 위(슬픔·겁)
  smile: number;   // ^^ 눈
  crouch: number;  // 웅크림(키 배율 더함, -)
  scale: number;   // 몸 크기 더함
  breath: number;  // 숨 빠르기 배율 더함
  headP: number;   // 고개 숙임(+)
  arms: number;    // 팔 늘어뜨림(+)·벌림(-)
  bounce: number;  // 제자리 통통
}
const Z: MoodVals = { earP: 0, earS: 0, earTip: 0, tailLift: 0, wag: 0, wagHz: 0, puff: 0, shiver: 0, close: 0, big: 0, lid: 0, smile: 0, crouch: 0, scale: 0, breath: 0, headP: 0, arms: 0, bounce: 0 };
const M = (v: Partial<MoodVals>): MoodVals => ({ ...Z, ...v });

export const MOOD_TABLE: Record<Cat2Mood, MoodVals> = {
  neutral: Z,
  // 신남: 귀 앞으로 쫑긋, 꼬리 세워 끝만 떨림·빠른 살랑, ^^ 눈, 제자리 통통
  happy: M({ earP: 0.22, tailLift: 0.55, wag: 0.6, wagHz: 1.2, shiver: 0.4, smile: 1, close: 1, bounce: 1, breath: 0.3 }),
  // 경계: 귀 옆으로, 꼬리 낮게 굳음, 눈 가늘게, 몸 낮춤
  alert: M({ earS: 0.45, earP: -0.1, tailLift: -0.35, wag: -0.7, close: 0.38, lid: 0.12, crouch: -0.05, headP: 0.06 }),
  // 겁: 귀 뒤로 납작, 꼬리 부풀어 내림, 웅크림, 눈 크게 + 떨림
  scared: M({ earP: -0.95, earS: 0.25, earTip: 0.3, tailLift: -0.55, wag: -0.8, puff: 0.4, shiver: 1, big: 0.3, lid: -0.35, crouch: -0.1, scale: -0.07, breath: 0.8, arms: -0.3 }),
  // 화: 귀 뒤 + 옆, 꼬리 부풀어 휘두름, 몸 키움, 눈꺼풀 안쪽 아래
  angry: M({ earP: -0.6, earS: 0.4, tailLift: 0.15, wag: 1.6, wagHz: 1.6, puff: 0.22, lid: 0.75, close: 0.12, scale: 0.06, crouch: -0.03, arms: -0.4 }),
  // 풀죽음: 귀 처짐, 꼬리 늘어짐, 반쯤 감음, 고개·어깨 처짐, 숨 느림
  sad: M({ earS: 0.55, earP: -0.25, earTip: 0.5, tailLift: -0.7, wag: -0.9, close: 0.5, lid: -0.45, crouch: -0.05, breath: -0.35, headP: 0.24, arms: 0.25 }),
  // 놀람: 귀 번쩍, 꼬리 1.3배, 눈 1.3배(깜빡임 멈춤), 몸 쭉
  surprised: M({ earP: 0.12, earS: -0.18, tailLift: 0.3, puff: 0.3, big: 0.3, crouch: 0.05, arms: -0.5 }),
};

/** 지금 감정 값: target 으로 부드럽게 넘어감 */
export class MoodMix {
  cur: MoodVals = { ...Z };
  name: Cat2Mood = 'neutral';
  update(dt: number, over: Cat2Mood | null) {
    const t = MOOD_TABLE[over ?? this.name], k = 1 - Math.exp(-dt * 3 / RULES.cat2Anim.moodSec);
    const c = this.cur as unknown as Record<string, number>, tt = t as unknown as Record<string, number>;
    for (const key in c) c[key] += (tt[key] - c[key]) * k;
  }
}

export type Kind = 'calm' | 'jumpy' | 'timid' | 'bold';
/** 캐릭터마다 다른 값(성격 + 위상·빠르기·크기) */
export interface Traits {
  kind: Kind;
  speed: number;   // 몸짓 빠르기 배율(±15%)
  size: number;    // 크기 배율(±6%)
  phase: number;   // 숨·살랑 위상
  fidget: number;  // 작은 짓 간격 배율(작을수록 자주)
  ear: number;     // 귀 민감도
  breath: number;  // 숨 주기 배율
  look: number;    // 두리번 간격 배율
  wag: number;     // 꼬리 살랑 배율
  tail: number;    // 꼬리 기본 높이(더함)
  earBase: number; // 귀 기본 젖힘(더함)
}
const KINDS: Record<Kind, Omit<Traits, 'kind' | 'speed' | 'size' | 'phase'>> = {
  calm: { fidget: 1.45, ear: 0.8, breath: 1.15, look: 1.5, wag: 0.8, tail: 0, earBase: 0 },
  jumpy: { fidget: 0.6, ear: 1.35, breath: 0.85, look: 0.6, wag: 1.35, tail: 0.12, earBase: 0.06 },
  timid: { fidget: 0.85, ear: 1.4, breath: 0.9, look: 0.65, wag: 0.7, tail: -0.15, earBase: -0.12 },
  bold: { fidget: 1.1, ear: 0.9, breath: 1.05, look: 1.2, wag: 1.1, tail: 0.22, earBase: 0.08 },
};
const KIND_LIST: Kind[] = ['calm', 'jumpy', 'timid', 'bold'];

export function makeTraits(kind?: Kind): Traits {
  const A = RULES.cat2Anim, r = () => Math.random() * 2 - 1;
  const k = kind ?? KIND_LIST[Math.floor(Math.random() * 4)];
  const base = KINDS[k];
  const speed = 1 + r() * A.vary + (k === 'jumpy' ? 0.08 : k === 'calm' ? -0.08 : 0);
  return { kind: k, speed, size: 1 + r() * A.sizeVary, phase: Math.random() * Math.PI * 2, ...base,
    fidget: base.fidget * (1 + r() * 0.2), breath: base.breath * (1 + r() * 0.1) };
}
