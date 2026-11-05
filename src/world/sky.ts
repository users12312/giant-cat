// 한국 시각(KST) 기준 하늘·해·달·별·빛. ?hour=21 로 시각 고정(스크린샷용).
import * as THREE from 'three';
import { R } from '../core/sphere';

export function kstHour(now: Date) {
  const q = new URLSearchParams(location.search).get('hour');
  if (q !== null && q !== '' && !isNaN(Number(q))) return ((Number(q) % 24) + 24) % 24;
  return ((now.getUTCHours() + 9) % 24) + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
}

interface Key { t: number; top: number; hor: number; sun: number; sunI: number; hs: number; hg: number; hI: number; fog: number; night: number; exp: number }
const KEYS: Key[] = [
  { t: 0, top: 0x0e1334, hor: 0x2a3166, sun: 0xa9bcff, sunI: 1.1, hs: 0x5663a8, hg: 0x1f2548, hI: 2.0, fog: 0x1c2347, night: 1, exp: 1.15 },
  { t: 5.5, top: 0x10173a, hor: 0x2e3670, sun: 0xa9bcff, sunI: 1.1, hs: 0x5663a8, hg: 0x1f2548, hI: 2.0, fog: 0x1f2650, night: 1, exp: 1.15 },
  { t: 7, top: 0x7c97dc, hor: 0xffc9a6, sun: 0xffc695, sunI: 1.5, hs: 0xc9d0f2, hg: 0x7d7d6a, hI: 0.95, fog: 0xf3cfb6, night: 0.15, exp: 1.05 },
  { t: 9, top: 0x6db7ff, hor: 0xd3ecff, sun: 0xfff3df, sunI: 2.1, hs: 0xe2f3ff, hg: 0x86a368, hI: 1.15, fog: 0xd3ecff, night: 0, exp: 1.18 },
  { t: 16, top: 0x6db7ff, hor: 0xd3ecff, sun: 0xfff3df, sunI: 2.1, hs: 0xe2f3ff, hg: 0x86a368, hI: 1.15, fog: 0xd3ecff, night: 0, exp: 1.18 },
  { t: 17.5, top: 0x6a7fcf, hor: 0xffad8c, sun: 0xff9f72, sunI: 1.5, hs: 0xe6bccd, hg: 0x76626a, hI: 0.9, fog: 0xf0ae96, night: 0.25, exp: 1.05 },
  { t: 19, top: 0x2d3676, hor: 0xbd6f8d, sun: 0x9aa8ff, sunI: 0.8, hs: 0x7077b8, hg: 0x2d2e50, hI: 1.4, fog: 0x3e3d70, night: 0.8, exp: 1.12 },
  { t: 20.5, top: 0x10173a, hor: 0x2e3670, sun: 0xa9bcff, sunI: 1.1, hs: 0x5663a8, hg: 0x1f2548, hI: 2.0, fog: 0x1f2650, night: 1, exp: 1.15 },
  { t: 24, top: 0x0e1334, hor: 0x2a3166, sun: 0xa9bcff, sunI: 1.1, hs: 0x5663a8, hg: 0x1f2548, hI: 2.0, fog: 0x1c2347, night: 1, exp: 1.15 },
];
const lc = (a: number, b: number, k: number, out: THREE.Color) => out.set(a).lerp(new THREE.Color(b), k);

function glowTex(inner: string, outer: string, core = 0.18) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(core, inner); g.addColorStop(core + 0.04, outer); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export interface SkyState { night: number; hour: number }

export function createSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const top = new THREE.Color(), hor = new THREE.Color(), bot = new THREE.Color();
  const uni = { uTop: { value: top }, uHor: { value: hor }, uBot: { value: bot } };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(900, 24, 16),
    new THREE.ShaderMaterial({
      uniforms: uni, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uTop,uHor,uBot; varying vec3 vD;
        void main(){ float y=vD.y; vec3 c = y>0.0 ? mix(uHor,uTop,smoothstep(0.0,0.75,y)) : mix(uHor,uBot,smoothstep(0.0,0.5,-y));
        gl_FragColor=vec4(c,1.0); }`,
    }),
  );
  dome.renderOrder = -10;
  dome.onBeforeRender = (_r, _s, cam) => dome.position.copy(cam.position);
  // 별
  const sp: number[] = []; let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    sp.push(Math.cos(a) * r * 850, u * 850, Math.sin(a) * r * 850);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xfff6e0, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const stars = new THREE.Points(sg, starMat);
  stars.renderOrder = -9; stars.frustumCulled = false;
  stars.onBeforeRender = (_r, _s, cam) => stars.position.copy(cam.position);
  const mkSprite = (tex: THREE.Texture, size: number) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: false, transparent: true }));
    sp.scale.setScalar(size); sp.renderOrder = -8; return sp;
  };
  const sunS = mkSprite(glowTex('rgba(255,248,220,1)', 'rgba(255,225,160,0.5)'), 130);
  const moonS = mkSprite(glowTex('rgba(232,238,255,1)', 'rgba(170,190,255,0.35)', 0.3), 90);
  scene.add(dome, stars, sunS, moonS);
  scene.fog = new THREE.FogExp2(0xffffff, 0.0035);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera; const E = 16;
  sc.left = -E; sc.right = E; sc.top = E; sc.bottom = -E; sc.near = 1; sc.far = 140;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  sun.target.position.set(0, R, 0);
  scene.add(hemi, sun, sun.target);

  const A = new THREE.Vector3(1, 0, 0), B = new THREE.Vector3(0, Math.cos(0.45), Math.sin(0.45));
  const dir = new THREE.Vector3(), cam = new THREE.Color(), tmp = new THREE.Color();
  const state: SkyState = { night: 0, hour: 12 };

  function update(now: Date): SkyState {
    const h = kstHour(now);
    let i = 0; while (i < KEYS.length - 2 && h >= KEYS[i + 1].t) i++;
    const a = KEYS[i], b = KEYS[i + 1], k = THREE.MathUtils.clamp((h - a.t) / (b.t - a.t), 0, 1);
    lc(a.top, b.top, k, top); lc(a.hor, b.hor, k, hor);
    bot.copy(hor).lerp(new THREE.Color(0x1c2347), 0.5);
    hemi.color.copy(lc(a.hs, b.hs, k, cam)); hemi.groundColor.copy(lc(a.hg, b.hg, k, tmp));
    hemi.intensity = a.hI + (b.hI - a.hI) * k;
    sun.color.copy(lc(a.sun, b.sun, k, cam)); sun.intensity = a.sunI + (b.sunI - a.sunI) * k;
    scene.fog!.color.copy(lc(a.fog, b.fog, k, cam));
    const night = a.night + (b.night - a.night) * k;
    renderer.toneMappingExposure = a.exp + (b.exp - a.exp) * k;
    // 해/달 위치: 6.5~18.5 해, 나머지 달. 북극 위 하늘을 가로지르게
    const t = (((h - 6.5) % 24) + 24) % 24;
    const isDay = t < 12;
    const phase = isDay ? t / 12 : (t - 12) / 12;
    const th = (phase - 0.5) * Math.PI;
    dir.copy(A).multiplyScalar(Math.sin(th)).addScaledVector(B, Math.cos(th));
    const body = dir.clone();
    dir.y = Math.max(dir.y, 0.2); dir.normalize();
    sun.position.copy(sun.target.position).addScaledVector(dir, 60);
    sunS.position.copy(body).multiplyScalar(700).add(sun.target.position);
    moonS.position.copy(body).multiplyScalar(700).add(sun.target.position);
    sunS.visible = isDay && body.y > -0.05; moonS.visible = !isDay && body.y > -0.05;
    starMat.opacity = THREE.MathUtils.clamp((night - 0.55) * 2.2, 0, 1);
    state.night = THREE.MathUtils.clamp((night - 0.1) / 0.8, 0, 1); state.hour = h;
    return state;
  }
  return { update, sun };
}
