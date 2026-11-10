// 감정 말풍선: 광부 머리 위에 감정 그림(public/emotes, 없으면 이모지)이 통통 튀며 나타나 RULES.emote.showSec 뒤에 사라진다.
// 풍선 하나 = 스프라이트 1개 = 그리기 1번. 감정 그림 8장은 한 번만 만들어 모든 풍선이 나눠 쓴다.
// 한 사람(owner)에게 풍선은 하나만: 새 감정이 오면 그 자리에서 바뀐다.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { EMOTE_LIST, EmoteDef, EmoteId, loadEmoteImg } from './emotes';

const TEX = 256; // 풍선 그림 한 변(px)
const TIP_V = 0.08; // 꼬리 끝의 세로 위치(0 = 그림 아래 끝). 이 점이 머리 위에 닿는다
const POP_SEC = 0.5; // 통통 튀며 나타나는 시간
const FADE_SEC = 0.3; // 사라지는 시간
const FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const NEAR_MIN = 1.3; // 풍선 최소 크기(m)
const OTHER_MAX = 4.5; // 남의 풍선 최대 크기(m): 멀리서 화면을 덮지 않게
const SIZE_PER_DIST = 0.15; // 화면에서 일정한 크기가 되도록 거리에 비례
const HIDE_DIST = 90; // 남의 풍선은 이보다 멀면 안 그림
const SCREEN_MAX = 0.16; // 풍선 높이 상한: 화면 높이의 이 비율(카메라 바로 앞 광부 풍선이 화면을 덮지 않게, 내 풍선도 같음)
const NEAR_HIDE = 1.2; // 카메라에서 이 거리(m) 안쪽이면 투명
const NEAR_SHOW = 2.4; // 이 거리(m)부터 다 보임(사이는 서서히)
const DEFAULT_FOV = 60; // 원근 카메라가 아닐 때 쓰는 세로 시야각(도)

const ICON_PX = 136; // 가운데 감정 그림 한 변(px). 풍선 안쪽 지름 200 안에 들어가게

/** 풍선 그림 한 장 그리기: 둥근 풍선 + 아래 꼬리 + 가운데 감정(img 가 있으면 그림, 없으면 이모지). icon 이 null 이면 빈 풍선 */
function paintBubble(c: HTMLCanvasElement, icon: string | null, img: HTMLImageElement | null) {
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, TEX, TEX);
  g.shadowColor = 'rgba(42,47,69,0.3)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
  g.fillStyle = '#fffaf0';
  g.beginPath(); g.arc(128, 112, 100, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(100, 196); g.lineTo(128, 238); g.lineTo(156, 196); g.closePath(); g.fill(); // 꼬리(따로 채워 겹침 구멍 방지)
  g.shadowColor = 'transparent';
  if (img) {
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(img, 128 - ICON_PX / 2, 112 - ICON_PX / 2, ICON_PX, ICON_PX);
  } else if (icon) {
    g.font = `104px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(icon, 128, 118);
  }
}

/**
 * 풍선 텍스처 한 장. 그림 아이콘을 받는 동안은 빈 풍선, 받으면 그림으로, 못 받으면 이모지로 다시 그린다
 * (그림 파일은 작아서 첫 감정을 누르기 전에 대개 끝난다).
 */
function drawBubble(def: EmoteDef): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = TEX;
  paintBubble(c, null, null);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  void loadEmoteImg(def).then((img) => { paintBubble(c, def.icon, img); tex.needsUpdate = true; });
  return tex;
}

/** 튀며 나타나기: 0 → 약 1.2 로 넘쳤다가 1 에 자리잡음 */
const pop = (t: number) => (t >= POP_SEC ? 1 : 1 - Math.exp(-9 * t) * Math.cos(16 * t));

interface Bubble { owner: THREE.Object3D; sprite: THREE.Sprite; mat: THREE.SpriteMaterial; t: number; big: boolean }

export interface EmoteBubbles {
  /** owner(광부 root) 머리 위에 감정을 띄운다. big = 내 것: 멀리서도 항상 크게 */
  show(owner: THREE.Object3D, id: EmoteId, big?: boolean): void;
  /** 매 프레임, 카메라 위치를 정한 뒤에 부른다 */
  update(dt: number, camera: THREE.Camera): void;
}

/** headH = 발바닥에서 머리 꼭대기까지 높이(m) */
export function createEmoteBubbles(scene: THREE.Scene, headH: number): EmoteBubbles {
  const textures = new Map<EmoteId, THREE.CanvasTexture>();
  for (const e of EMOTE_LIST) textures.set(e.id, drawBubble(e));
  const active: Bubble[] = [];
  const free: Bubble[] = [];
  const byOwner = new Map<THREE.Object3D, Bubble>();
  const camPos = new THREE.Vector3(), p = new THREE.Vector3();

  function make(owner: THREE.Object3D, tex: THREE.Texture): Bubble {
    // 가려지지 않게(거대 냥님 뒤에서도 보이게) 깊이 검사 끔, 안개·톤매핑 영향 없음
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    const sprite = new THREE.Sprite(mat);
    sprite.center.set(0.5, TIP_V);
    sprite.renderOrder = 1000;
    sprite.frustumCulled = false; // 기준점이 아래쪽이라 화면 가장자리에서 일찍 잘리는 것 방지(풍선은 몇 개 안 됨)
    return { owner, sprite, mat, t: 0, big: false };
  }

  return {
    show(owner, id, big = false) {
      const tex = textures.get(id);
      if (!tex) return;
      let b = byOwner.get(owner);
      if (!b) {
        b = free.pop() ?? make(owner, tex);
        b.owner = owner;
        byOwner.set(owner, b); active.push(b); scene.add(b.sprite);
      }
      b.mat.map = tex; b.t = 0; b.big = big;
      b.sprite.visible = false; // 위치·크기는 update 에서 정한다(첫 프레임에 엉뚱한 곳에 안 보이게)
    },

    update(dt, camera) {
      if (active.length === 0) return;
      camera.getWorldPosition(camPos);
      // 거리 d 에서 화면 높이 = 2·d·tan(세로 시야각/2) (세계 m). 그 SCREEN_MAX 배가 풍선 크기 상한
      const persp = camera as THREE.PerspectiveCamera;
      const fov = persp.isPerspectiveCamera ? persp.getEffectiveFOV() : DEFAULT_FOV;
      const capPerDist = 2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2) * SCREEN_MAX;
      const show = RULES.emote.showSec;
      for (let i = active.length - 1; i >= 0; i--) {
        const b = active[i];
        b.t += dt;
        if (b.t >= show) { // 끝: 풀에 돌려놓음
          scene.remove(b.sprite); byOwner.delete(b.owner); active.splice(i, 1); free.push(b);
          continue;
        }
        b.owner.getWorldPosition(p);
        p.y += headH + 0.1;
        const d = p.distanceTo(camPos);
        if (!b.big && d > HIDE_DIST) { b.sprite.visible = false; continue; }
        const near = THREE.MathUtils.clamp((d - NEAR_HIDE) / (NEAR_SHOW - NEAR_HIDE), 0, 1); // 카메라 바로 앞이면 0
        if (near <= 0) { b.sprite.visible = false; continue; }
        const raw = d * SIZE_PER_DIST, cap = d * capPerDist;
        const size = Math.min(cap, b.big ? Math.max(NEAR_MIN, raw) : THREE.MathUtils.clamp(raw, NEAR_MIN, OTHER_MAX));
        const fade = Math.min(1, (show - b.t) / FADE_SEC); // 마지막 FADE_SEC 동안 1 → 0
        const s = Math.min(cap, size * pop(b.t) * (0.85 + 0.15 * fade)); // 튀어 오를 때(약 1.2배)도 상한을 안 넘게
        p.y += Math.sin(b.t * 7) * 0.04 * size * Math.min(1, b.t / POP_SEC); // 자리잡은 뒤 살랑살랑
        b.sprite.position.copy(p);
        b.sprite.scale.set(s, s, 1);
        b.mat.opacity = fade * near;
        b.sprite.visible = true;
      }
    },
  };
}
