// 새 광부 고양이(cat2) 놀이 동작: 덮치기(예비 → 돌진 → 착지) · 성공 · 빗나감 · 뺏김 · 구르기 · 기뻐하기 · 풀죽기 · 점프·깡충.
// 길이는 rules.cat2Anim(설계 docs/꼬리잡기-설계.md 3장 둘째 표). 동작마다 매 프레임 Out 값(몸·팔·귀·눈·꼬리에 더할 것)을 채운다.
// 동작이 바뀌는 순간엔 앞 동작의 마지막 값에서 0.08초 동안 이어 붙여 튀지 않게 한다.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { ease, band, backOut, clamp01 } from './cat2Pose';

const A = RULES.cat2Anim;
const { sin, PI, min, max } = Math;

export type ActName = 'lunge' | 'hit' | 'miss' | 'stolen' | 'tumble' | 'cheer' | 'sad' | 'jump' | 'hop';
export interface Out {
  y: number; sy: number; pitch: number; roll: number; fwd: number; twist: number; // 몸: 뜸 · 늘어남 · 앞 기울기 · 옆 · 앞으로 밀림 · 비틀기
  armW: number; aLx: number; aLz: number; aRx: number; aRz: number; // 팔 덮어쓰기(armW 0~1)
  ear: number; earUp: number; earFlap: number; // 귀 뒤로 젖힘 · 곧추세움 · 파닥(용수철에 주는 힘)
  shape: number; close: number; big: number; smile: number; noBlink: boolean; // 눈 모양(0 점, 1 ><, 2 빙글) · 감김 · 크기 · ^^
  tailLift: number; tailWhip: number; tailFast: number; fluff: number;
  headYaw: number; headP: number; // 고개 더함(뒤돌아보기·숙임)
  rot: THREE.Quaternion | null; center: number; // 구르기: 몸 가운데 기준 회전 · 가운데 높이(모델 단위)
  feetOut: number; kick: number; // 발 벌림 · 버둥(빗나감)
  squashKick: number; // 이 프레임 찌그러짐 용수철에 줄 속도
  mood: 'happy' | 'sad' | 'surprised' | 'scared' | null;
}
const BLEND = 0.08;
const KEYS: (keyof Out)[] = ['y', 'sy', 'pitch', 'roll', 'fwd', 'twist', 'aLx', 'aLz', 'aRx', 'aRz', 'ear', 'earUp', 'tailLift', 'headYaw', 'headP'];

export function emptyOut(): Out {
  return { y: 0, sy: 0, pitch: 0, roll: 0, fwd: 0, twist: 0, armW: 0, aLx: 0, aLz: 0, aRx: 0, aRz: 0, ear: 0, earUp: 0, earFlap: 0,
    shape: 0, close: 0, big: 0, smile: 0, noBlink: false, tailLift: 0, tailWhip: 0, tailFast: 0, fluff: 0, headYaw: 0, headP: 0,
    rot: null, center: 0.45, feetOut: 0, kick: 0, squashKick: 0, mood: null };
}

export class Acts {
  name: ActName | null = null;
  t = 0;
  private sec = 1;
  private from = emptyOut(); private fromW = 0;
  private side = 1; private axis = new THREE.Vector3(1, 0, 0); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion();
  private kicked = 0;
  o = emptyOut();
  /** 덮치기 결과가 왔는지(안 오면 돌진 끝에 그냥 착지) */
  private result = false;
  /** 동작이 끝날 때(덮치기 착지 등) */
  onLand: (() => void) | null = null;

  busy() { return this.name !== null; }
  /** 땅에 붙어 있지 않은 큰 동작(걷기 흔들기를 줄임) */
  big() { return this.name === 'lunge' || this.name === 'miss' || this.name === 'tumble' || this.name === 'stolen'; }

  start(n: ActName, sec: number) {
    // 앞 동작의 마지막 값에서 이어 붙임
    for (const k of KEYS) (this.from as unknown as Record<string, number>)[k] = (this.o as unknown as Record<string, number>)[k];
    this.fromW = this.name ? 1 : 0;
    this.name = n; this.t = 0; this.sec = sec; this.kicked = 0; this.result = false;
    if (n === 'stolen') this.side = Math.random() < 0.5 ? 1 : -1;
  }
  lunge() { this.start('lunge', A.lungeWind + A.lungeDash + 0.2); }
  hit() { this.start('hit', A.hitSec); }
  miss() { this.start('miss', A.missSec + A.missGetUp); }
  stolen() { this.start('stolen', A.stolenDelay + A.stolenSec + 0.5); }
  /** 구르기: 캐릭터 기준 밀린 방향(lx 오른쪽+x, lz 앞+z) */
  tumble(lx: number, lz: number) {
    const l = Math.hypot(lx, lz) || 1;
    this.axis.set(lz / l, 0, -lx / l); // 위 × 밀린 방향 → 머리가 밀린 쪽으로 넘어감
    this.start('tumble', A.tumbleRoll + A.tumbleLie + A.tumbleUp);
  }
  cheer() { this.start('cheer', A.cheerSec); }
  sad() { this.start('sad', A.sadSec); }
  jump(small: boolean) { this.start(small ? 'hop' : 'jump', small ? A.hopSec : A.jumpSec); }
  /** 덮치기 성공·빗나감이 왔다 */
  resolve(hit: boolean) { this.result = true; if (hit) this.hit(); else this.miss(); }

  update(dt: number, time: number) {
    const o = this.o, e = emptyOut();
    Object.assign(o, e);
    if (!this.name) return o;
    this.t += dt;
    const t = this.t;
    switch (this.name) {
      case 'lunge': this.lungeOut(o, t); break;
      case 'hit': this.hitOut(o, t, time); break;
      case 'miss': this.missOut(o, t, time); break;
      case 'stolen': this.stolenOut(o, t); break;
      case 'tumble': this.tumbleOut(o, t, time); break;
      case 'cheer': this.cheerOut(o, t, time); break;
      case 'sad': this.sadOut(o, t); break;
      case 'jump': case 'hop': this.jumpOut(o, t, this.name === 'jump'); break;
    }
    // 앞 동작 값에서 이어 붙이기
    if (this.fromW > 0 && t < BLEND) {
      const k = 1 - ease(t / BLEND), f = this.from as unknown as Record<string, number>, oo = o as unknown as Record<string, number>;
      for (const key of KEYS) oo[key] += (f[key] - oo[key]) * k;
      o.armW = max(o.armW, k);
    }
    if (t >= this.sec) {
      const was = this.name; this.name = null;
      if (was === 'lunge' && !this.result) this.onLand?.();
    }
    return o;
  }

  // 덮치기: 웅크림(귀 뒤로) → 두 팔 뻗고 몸이 길게 늘어나며 돌진 → (결과가 없으면) 착지 미끄러짐
  private lungeOut(o: Out, t: number) {
    const W = A.lungeWind, D = A.lungeDash;
    o.armW = 1; o.ear = -0.75; o.close = 0.25;
    if (t < W) {
      const k = ease(t / W);
      o.sy = -0.15 * k; o.pitch = -0.1 * k + 0.12 * k; o.y = 0;
      o.aLx = 0.55 * k; o.aRx = 0.55 * k; o.aLz = 0.25; o.aRz = 0.25; o.tailLift = 0.35 * k; o.headP = -0.1 * k;
    } else if (t < W + D) {
      const u = (t - W) / D, up = sin(u * PI);
      if (!this.kicked) { this.kicked = 1; o.squashKick = 4; }
      o.sy = A.lungeStretch * min(1, u * 3) * (1 - u * 0.35); o.pitch = A.lungeLean * ease(min(1, u * 2.2));
      o.y = 0.09 * up; o.fwd = 0.12 * u;
      o.aLx = -2.05; o.aRx = -2.05; o.aLz = -0.12; o.aRz = -0.12; o.ear = -1.05; o.close = 0; o.big = 0.15;
      o.tailLift = 0.5 - u * 0.3; o.headP = -0.35;
    } else {
      // 착지: 배를 살짝 끌며 미끄러졌다 일어남
      const u = clamp01((t - W - D) / 0.2);
      if (this.kicked < 2) { this.kicked = 2; o.squashKick = -3.5; }
      o.pitch = A.lungeLean * (1 - ease(u)) * 0.85; o.sy = -0.06 * (1 - u); o.fwd = 0.12 * (1 - u);
      o.aLx = -2.05 * (1 - u); o.aRx = -2.05 * (1 - u); o.armW = 1 - u; o.ear = -0.8 * (1 - u);
    }
  }
  // 성공: 꼬리를 낚아채 왼손으로 번쩍 들고 깡충, ^^, 꼬리 살랑 빨라짐(움직이면서)
  private hitOut(o: Out, t: number, time: number) {
    const u = clamp01(t / A.hitSec), up = sin(min(1, u * 1.6) * PI);
    if (!this.kicked) { this.kicked = 1; o.squashKick = -4; }
    o.armW = 1 - band(u, 0.8, 1);
    o.aLx = -2.9; o.aLz = 0.25 + sin(time * 24) * 0.08; o.aRx = -0.9; o.aRz = 0.5;
    o.y = 0.14 * up; o.sy = 0.12 * up - 0.08 * band(u, 0.85, 1); o.pitch = -0.12 * up;
    o.smile = 1; o.close = 1; o.tailFast = 1.4; o.earUp = 0.25; o.mood = 'happy';
  }
  // 빗나감: 앞으로 고꾸라져 배로 미끄러짐 → 허둥지둥 버둥 → 일어나 머리 털기, ><
  private missOut(o: Out, t: number, time: number) {
    const F = 0.12, S = A.missSec, G = A.missGetUp;
    o.shape = 1; o.armW = 1; o.noBlink = true;
    if (t < F) {
      const k = ease(t / F);
      if (!this.kicked) { this.kicked = 1; o.squashKick = -2; }
      o.pitch = A.lungeLean + (1.42 - A.lungeLean) * k; o.y = 0.1 * k; o.fwd = 0.12 + 0.18 * k;
      o.aLx = -2.6; o.aRx = -2.6; o.aLz = 0.5 * k; o.aRz = 0.5 * k; o.ear = -0.3; o.earFlap = k > 0.9 && this.kicked < 2 ? 6 : 0;
      if (k > 0.9) this.kicked = 2;
      o.tailLift = 0.7 * k; o.feetOut = 0.3 * k;
    } else if (t < S) {
      const u = (t - F) / (S - F), w = sin(time * 32);
      o.pitch = 1.42 - 0.12 * u + w * 0.03; o.y = 0.1; o.fwd = 0.3 + 0.04 * u; o.sy = -0.05 + w * 0.02;
      o.aLx = -2.2 + w * 0.9; o.aRx = -2.2 - w * 0.9; o.aLz = 0.6; o.aRz = 0.6; o.kick = 1;
      o.tailLift = 0.6; o.tailWhip = 1; o.ear = -0.2 + w * 0.2; o.feetOut = 0.3;
    } else {
      // 일어남: 오뚝이처럼 넘쳤다 돌아오며, 머리를 도리도리
      const u = clamp01((t - S) / G), b = backOut(u, 2.4);
      if (this.kicked < 3) { this.kicked = 3; o.squashKick = 3; }
      o.pitch = 1.3 * (1 - b); o.y = 0.1 * (1 - u); o.fwd = 0.34 * (1 - ease(u));
      o.armW = 1 - u; o.aLx = -1.2 * (1 - u); o.aRx = -1.2 * (1 - u); o.aLz = 0.9 * (1 - u); o.aRz = 0.9 * (1 - u);
      o.headYaw = sin(u * PI * 5) * 0.45 * (1 - u); o.twist = sin(u * PI * 5) * 0.12 * (1 - u);
      o.shape = u < 0.75 ? 1 : 0; o.tailWhip = 1 - u;
    }
  }
  // 뺏김: 2~4프레임 늦게 펄쩍(1.15배 펴짐) → 뒤돌아봄, 뭉툭 꼬리 부풂, 눈 크게
  private stolenOut(o: Out, t: number) {
    const D = A.stolenDelay, S = A.stolenSec;
    if (t < D) return;
    const u = clamp01((t - D) / S), j = sin(min(1, u * 1.3) * PI);
    if (!this.kicked) { this.kicked = 1; o.squashKick = 5; o.fluff = 1; }
    o.y = 0.16 * j; o.sy = 0.15 * j; o.big = 0.3; o.noBlink = true; o.earUp = 0.5; o.mood = 'surprised';
    o.armW = max(0, 1 - max(0, (t - D - S) / 0.3)); o.aLx = -1.2; o.aRx = -1.2; o.aLz = 1.1; o.aRz = 1.1;
    // 뒤돌아보기(펄쩍 다음, 고개 + 몸)
    const look = band(t, D + S * 0.4, D + S + 0.1) * (1 - band(t, D + S + 0.35, D + S + 0.5));
    o.headYaw = this.side * 1.0 * look; o.twist = this.side * 0.45 * look;
  }
  // 구르기: 밀린 쪽으로 데굴(0.3) → 대자로 누움, 빙글 눈(0.5) → 오뚝이처럼 일어나 몸 털기(0.5)
  private tumbleOut(o: Out, t: number, time: number) {
    const R = A.tumbleRoll, L = A.tumbleLie, U = A.tumbleUp;
    const lie = this.q2.setFromAxisAngle(X_AXIS, -PI / 2);
    o.armW = 1; o.noBlink = true;
    if (t < R) {
      const u = t / R, a = PI * 2 * (1 - (1 - u) * (1 - u));
      if (!this.kicked) { this.kicked = 1; o.squashKick = -3; }
      this.q.setFromAxisAngle(this.axis, a).premultiply(TMP.copy(lie).slerp(ID, 1 - band(u, 0.55, 1)));
      o.rot = this.q; o.center = 0.45 + 0.25 * sin(u * PI) - 0.22 * band(u, 0.6, 1);
      o.aLx = -2.6; o.aRx = -2.6; o.aLz = 0.6; o.aRz = 0.6; o.shape = 1; o.ear = -0.6; o.tailLift = 0.4;
    } else if (t < R + L) {
      const u = (t - R) / L;
      if (this.kicked < 2) { this.kicked = 2; o.squashKick = -4; o.earFlap = 5; }
      this.q.copy(lie).multiply(TMP.setFromAxisAngle(Z_AXIS, sin(time * 9) * 0.06));
      o.rot = this.q; o.center = 0.23;
      o.aLx = -0.4; o.aRx = -0.4; o.aLz = 1.5; o.aRz = 1.5; o.feetOut = 0.7; o.shape = 2; o.ear = -0.15 + sin(u * 20) * 0.05; o.tailLift = -0.4;
    } else {
      const u = clamp01((t - R - L) / U), b = backOut(min(1, u / 0.6), 2.8);
      if (this.kicked < 3) { this.kicked = 3; o.squashKick = 2.5; }
      this.q.copy(lie).slerp(ID, b);
      o.rot = this.q; o.center = 0.23 + 0.22 * min(1, b);
      const sh = band(u, 0.55, 0.62) * (1 - band(u, 0.9, 1));
      o.twist = sin(time * 38) * 0.22 * sh; o.headYaw = sin(time * 38 + 1) * 0.25 * sh;
      o.armW = 1 - band(u, 0.5, 1); o.aLz = 1.5 * (1 - b); o.aRz = 1.5 * (1 - b); o.feetOut = 0.7 * (1 - min(1, b));
      o.shape = u < 0.5 ? 1 : 0; o.tailWhip = sh;
    }
  }
  // 기뻐하기: 만세하며 통통 세 번, ^^
  private cheerOut(o: Out, t: number, time: number) {
    const u = clamp01(t / A.cheerSec), w = min(1, u * 8, (1 - u) * 6);
    const b = (u * A.cheerHops) % 1, k = Math.floor(u * A.cheerHops);
    if (k !== this.kicked) { this.kicked = k; o.squashKick = -3; o.earFlap = 3; }
    o.y = sin(b * PI) * A.cheerHeight * (1 - u * 0.4) * w; o.twist = sin(u * PI * 2) * 0.25 * w;
    o.armW = w; o.aLx = -0.2; o.aRx = -0.2; o.aLz = 2.3 + sin(time * 16) * 0.35; o.aRz = 2.3 + sin(time * 16 + 1) * 0.35;
    o.smile = w; o.close = w; o.tailFast = w; o.mood = 'happy';
  }
  // 풀죽기: 한숨(몸이 살짝 올랐다 푹) + 감정 '풀죽음'
  private sadOut(o: Out, t: number) {
    const u = clamp01(t / A.sadSec), w = min(1, u * 6, (1 - u) * 4);
    const sigh = band(u, 0.05, 0.2) * (1 - band(u, 0.25, 0.45));
    o.y = 0.03 * sigh; o.sy = 0.05 * sigh - 0.06 * w * (1 - sigh); o.headP = 0.18 * w; o.mood = 'sad';
    o.armW = w * 0.6; o.aLx = 0.15; o.aRx = 0.15; o.aLz = -0.05; o.aRz = -0.05;
  }
  // 점프·깡충: 웅크림 → 쭉 늘어나며 뜀(팔 만세) → 착지 납작 + 귀 파닥
  private jumpOut(o: Out, t: number, big: boolean) {
    const u = clamp01(t / this.sec), c = 0.2, l = 0.82, h = big ? A.jumpHeight : A.hopHeight;
    if (u < c) { o.sy = -A.crouch * ease(u / c); o.ear = -0.2 * ease(u / c); }
    else if (u < l) {
      const v = (u - c) / (l - c), up = sin(v * PI);
      if (!this.kicked) { this.kicked = 1; o.earFlap = -4; }
      o.y = up * h; o.sy = 0.14 * (1 - v) * (1 - v) + 0.05 * v * v;
      o.armW = up; o.aLz = 1.6 * up + A.armOut; o.aRz = (big ? 1.6 : 0.6) * up + A.armOut; o.aLx = -0.4 * up; o.aRx = -0.3 * up;
      o.tailLift = -0.3 * (1 - v) + 0.3 * v; o.pitch = -0.08 * up;
    } else if (this.kicked < 2) { this.kicked = 2; o.squashKick = -A.landSquash * (0.6 + h); o.earFlap = 7; }
  }
}
const X_AXIS = new THREE.Vector3(1, 0, 0), Z_AXIS = new THREE.Vector3(0, 0, 1);
const ID = new THREE.Quaternion(), TMP = new THREE.Quaternion();
