// 마을 분위기: 한국 시각(KST)에 따른 낮·노을·밤 빛. 톤매핑·햇빛·하늘빛·안개·하늘 배경·불빛 세기를 한 곳에서 정한다.
// 값 계산은 src/world/timeOfDay.ts(표는 shared/rules.ts tod). 주소 ?hour=20 (소수 가능 ?hour=18.5) 이면 그 시각으로 고정, 없으면 지금 한국 시각을 초당 1번쯤 다시 읽는다.
// mapLab 은 applyLook 만 부르면 된다(그 안에서 scene.onBeforeRender 로 매 프레임 안개 거리를 맞추고, 초당 1번 빛을 갱신).
import * as THREE from 'three';
import { RULES } from '../shared/rules';
import { timeOfDay, kstHour, parseHour, type TodLook } from '../src/world/timeOfDay';
import { glowMaterial } from '../src/world/shops/kit';
import { backdropTint } from '../src/world/town/backdrop2d';
import { SOFT, softU } from '../src/world/soft';

const TOD = RULES.tod;
/** ?clean(참고 도안) 모드에서 ?hour 가 없을 때 쓰는 시각: 예전 황금빛 오후 */
const CLEAN_HOUR = 16;
const SUN_DIST = 44.4; // 햇빛이 고양이에서 떨어진 거리(예전 (26,30,20) 의 길이)
const SUN_HX = 26 / Math.hypot(26, 20), SUN_HZ = 20 / Math.hypot(26, 20); // 햇빛이 오는 가로 방향(남동쪽)은 늘 그대로, 높이만 바뀐다

/** 햇빛 방향(고양이를 따라가는 오프셋). 시간대에 따라 높이가 바뀐다 */
export const SUN_OFFSET = new THREE.Vector3(26, 30, 20);
/** 햇빛·반구빛 세기 기준값(실내·굴에서는 hemi 비율로 줄인다). 시간대에 따라 바뀌는 값이라 mapLab 은 읽기만 한다 */
export let SUN_BASE = 2.6, HEMI_BASE = 1.25;
/** 반구빛 땅색: base = 마을에서, giant = 냥님이 아주 클 때 따뜻하게 섞는 쪽 (mapLab 이 크기에 따라 둘을 섞는다) */
export const lookGround = { base: new THREE.Color(0x8a9a6a), giant: new THREE.Color(0xcdb89c) };
/** 하늘 돔(mapSky)·구름(mapClouds)이 읽는 색. rev 가 바뀌면 다시 칠한다 */
export const skyColors = { top: new THREE.Color(0x4f9fe0), hor: new THREE.Color(0xbfe3f2), cloud: new THREE.Color(0xffffff), rev: 0 };

const CREAM = new THREE.Color(0xcdb89c); // 낮에 거대 냥님 아래 반사빛(예전 mapLab 값)
const _tint = new THREE.Color(), _white = new THREE.Color(1, 1, 1);
// ?soft=1(부드러운 그림체 시험): 하늘빛·땅 반사빛을 따뜻한 크림 쪽으로, 해는 약하게·반구빛은 세게 → 그늘이 덜 어둡고 덜 칙칙
const SOFT_SKY = new THREE.Color(0xfff2de), SOFT_GROUND = new THREE.Color(0xd9c7a4), SOFT_SUN = new THREE.Color(0xfff0d6);

export function applyLook(renderer: THREE.WebGLRenderer, scene: THREE.Scene, hemi: THREE.HemisphereLight, sun: THREE.DirectionalLight, clean: boolean) {
  // 뉴트럴 톤매핑: ACES 처럼 색을 허옇게 날리지 않아 채도·고양이 본래 색이 산다
  renderer.toneMapping = THREE.NeutralToneMapping;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; // 진짜 그림자는 고양이만(밤에도 그대로)
  // 먼 곳 안개(clean=참고 도안 모드는 안개 없음). 색·거리는 시간대가 바꾼다
  const fog = clean ? null : new THREE.Fog(0xdfe6d0, 170, 430);
  scene.fog = fog;
  if (!(scene.background instanceof THREE.Color)) scene.background = new THREE.Color(0xbfe3f2);
  const bg = scene.background as THREE.Color;

  const fixed = parseHour(new URLSearchParams(location.search).get('hour')) ?? (clean ? CLEAN_HOUR : null);
  let kNear = 1, kFar = 1, first = true;

  /** 시각 하나의 빛을 장면에 입힌다 */
  function paint(t: TodLook) {
    renderer.toneMappingExposure = t.exposure;
    sun.color.set(t.sun); SUN_BASE = t.sunI;
    if (SOFT) { sun.color.lerp(SOFT_SUN, 0.3); SUN_BASE = t.sunI * 0.78; }
    const el = THREE.MathUtils.degToRad(t.elev);
    SUN_OFFSET.set(Math.cos(el) * SUN_HX * SUN_DIST, Math.sin(el) * SUN_DIST, Math.cos(el) * SUN_HZ * SUN_DIST);
    hemi.color.set(t.hemiSky); HEMI_BASE = t.hemiI; // t.hemiI 는 이미 하한(tod.hemiMin) 적용됨
    lookGround.base.set(t.hemiGround);
    if (SOFT) { // 밤에는 덜 섞어 밤 분위기는 그대로
      const k = 1 - t.glow * 0.7;
      hemi.color.lerp(SOFT_SKY, 0.4 * k); lookGround.base.lerp(SOFT_GROUND, 0.55 * k); HEMI_BASE = t.hemiI * (1 + 0.2 * k);
      softU.uSoftRim.value = 1 - t.glow * 0.75; sun.shadow.intensity = 0.62;
    } lookGround.giant.copy(lookGround.base).lerp(CREAM, 1 - t.glow); // 낮엔 따뜻한 크림, 밤엔 땅색 그대로
    hemi.groundColor.copy(lookGround.base);
    if (first) { sun.intensity = SUN_BASE; hemi.intensity = HEMI_BASE; first = false; } // 그 뒤는 mapLab 이 굴 안 어둡기와 함께 따라감
    bg.set(t.sky);
    if (fog) { fog.color.set(t.fog); kNear = t.fogNear; kFar = t.fogFar; }
    skyColors.top.set(t.skyTop); skyColors.hor.set(t.skyHor); skyColors.cloud.set(t.cloud); skyColors.rev++;
    // 먼 풍경 그림: 밝기와 안개빛(아래 = 안개색, 위 = 지평선색). far 는 눈에 보이는 밝기라 선형으로 바꿔 곱한다
    // (0.15 를 그대로 곱하면 화면에선 약 45% 밝기 → 밤에도 성이 낮처럼 보였음). 어두울수록 하늘빛 색조를 입혀 푸른 실루엣으로
    const k = Math.pow(t.far, 2.2);
    _tint.set(t.hemiSky); _tint.multiplyScalar(1 / Math.max(_tint.r, _tint.g, _tint.b, 1e-3)).lerp(_white, t.far);
    backdropTint.color.setScalar(k).multiply(_tint); backdropTint.lo.set(t.fog); backdropTint.hi.set(t.skyHor);
    // 가로등·창문: 재질 하나의 곱하는 색으로 밝기만 바꾼다(그리기 수 그대로)
    glowMaterial.color.setScalar(THREE.MathUtils.lerp(TOD.glowDay, TOD.glowNight, t.glow));
  }
  paint(timeOfDay(fixed ?? kstHour(new Date())));

  // 매 프레임 그리기 직전: 안개 거리에 배율을 곱하고, 초당 1번 지금 시각의 빛을 다시 계산
  // (거대 카메라 mapGiantCam.fit 이 안개 거리를 매 프레임 새로 쓰므로, 남이 쓴 값이 보이면 그걸 기준으로 삼아 배율이 쌓이지 않게 한다)
  let baseNear = fog?.near ?? 0, baseFar = fog?.far ?? 0, wroteNear = NaN, wroteFar = NaN, nextAt = performance.now() + 1000;
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = (...a) => {
    prev.apply(scene, a);
    if (fixed === null && performance.now() >= nextAt) { nextAt = performance.now() + 1000; paint(timeOfDay(kstHour(new Date()))); }
    if (!fog) return;
    if (fog.near !== wroteNear || fog.far !== wroteFar) { baseNear = fog.near; baseFar = fog.far; }
    fog.near = baseNear * kNear; fog.far = baseFar * kFar;
    wroteNear = fog.near; wroteFar = fog.far;
  };
}
