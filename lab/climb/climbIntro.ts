// 오르기 여는 장면(처음 들어올 때 한 번): 멀리서 거대 고양이 전체 + 제목 hold 초 → 내 뒤(게임 카메라)로 천천히 move 초.
// 어지럽지 않게: 도는 움직임 없이 자리·바라보는 곳만 부드럽게 섞음(느린 시작·느린 끝). 화면·키를 누르면 skip 초 만에 끝으로.
// 동안에는 글자·단추를 숨기고 입력을 끔(climbMain 이 active 를 봄). 숫자는 RULES.climb.cam.intro.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';

const I = RULES.climb.cam.intro;
const CSS = `
.cl-intro{position:fixed;left:0;right:0;top:calc(13% + env(safe-area-inset-top));z-index:60;text-align:center;pointer-events:none;font-family:var(--gc-font,'Jua',sans-serif);transition:opacity .6s}
.cl-intro b{display:block;font-weight:400;font-size:clamp(38px,11vw,64px);line-height:1.05;color:#FFF6E3;-webkit-text-stroke:9px #4A2A14;paint-order:stroke fill;text-shadow:0 6px 0 rgba(74,42,20,.3);word-break:keep-all;padding:0 16px;animation:cl-in-t .7s cubic-bezier(.3,1.6,.5,1) both}
.cl-intro span{display:inline-block;margin-top:12px;padding:6px 16px;border-radius:999px;background:#FFF6E3;border:3px solid #4A2A14;font-size:18px;color:#4A2A14;animation:cl-in-t .7s .25s cubic-bezier(.3,1.6,.5,1) both}
.cl-intro i{position:fixed;left:0;right:0;bottom:calc(38px + env(safe-area-inset-bottom));font-style:normal;font-size:16px;color:#FFF6E3;-webkit-text-stroke:4px #4A2A14;paint-order:stroke fill;animation:cl-in-p 1.4s ease-in-out infinite alternate}
.cl-intro.out{opacity:0}
@keyframes cl-in-t{from{opacity:0;transform:scale(.7)}}
@keyframes cl-in-p{from{opacity:.55}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.cl-intro b,.cl-intro span,.cl-intro i{animation:none}}
`;

export interface ClimbIntro {
  /** 아직 여는 장면 중인가(입력·글자 끔) */
  readonly active: boolean;
  /** 게임 카메라를 다 놓은 뒤 부름: 여는 장면 동안 카메라 자리·바라보는 곳을 덮어씀. gameLook = 게임 카메라가 보는 점 */
  update(dt: number, camera: THREE.PerspectiveCamera, gameLook: THREE.Vector3): void;
  skip(): void;
}

const smooth = (x: number) => { const t = THREE.MathUtils.clamp(x, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

/** hide = 여는 장면 동안 숨길 화면 칸들 */
export function createClimbIntro(hide: HTMLElement[], onEnd: () => void): ClimbIntro {
  if (!document.getElementById('cl-intro-css')) { const s = document.createElement('style'); s.id = 'cl-intro-css'; s.textContent = CSS; document.head.appendChild(s); }
  const box = document.createElement('div'); box.className = 'cl-intro';
  box.innerHTML = '<b>거대 고양이 오르기</b><span>발끝에서 귀끝까지!</span><i>화면을 누르면 바로 시작</i>';
  document.body.appendChild(box);
  for (const h of hide) { h.style.transition = 'opacity .5s'; h.style.opacity = '0'; h.style.pointerEvents = 'none'; }
  // 멀리서 보는 자리: 고양이 앞에서 왼쪽으로 yaw 만큼 돈 쪽, 눈높이 height(얼굴·몸·발이 다 보이게 가운데를 봄)
  const from = new THREE.Vector3(Math.sin(I.yaw) * I.dist, I.height, Math.cos(I.yaw) * I.dist + 8);
  const fromLook = new THREE.Vector3(3, 29, 6), pos = new THREE.Vector3(), lk = new THREE.Vector3();
  let t = 0, done = false, k = 0, skipAt = -1, k0 = 0;
  const end = () => {
    if (done) return; done = true;
    box.classList.add('out'); setTimeout(() => box.remove(), 700);
    for (const h of hide) { h.style.opacity = ''; h.style.pointerEvents = ''; }
    removeEventListener('pointerdown', skipEv, true); removeEventListener('keydown', skipEv, true);
    onEnd();
  };
  const api: ClimbIntro = {
    get active() { return !done; },
    skip() { if (done || skipAt >= 0) return; skipAt = t; k0 = k; box.classList.add('out'); },
    update(dt, camera, gameLook) {
      if (done) return;
      t += dt;
      // k: 0 = 멀리서 · 1 = 게임 카메라. 누르면 지금 k 에서 skip 초 만에 1 로
      k = skipAt >= 0 ? k0 + (1 - k0) * smooth((t - skipAt) / I.skip) : smooth((t - I.hold) / I.move);
      if (t > I.hold + 0.3) box.classList.add('out');
      const dolly = 1 - 0.03 * Math.min(1, t / I.hold); // 머무는 동안 아주 느리게 3% 다가감
      pos.copy(fromLook).addScaledVector(from.clone().sub(fromLook), dolly);
      camera.position.lerpVectors(pos, camera.position, k);
      lk.lerpVectors(fromLook, gameLook, k);
      camera.lookAt(lk);
      if (k >= 0.999 || (skipAt >= 0 && t - skipAt >= I.skip)) end();
    },
  };
  const skipEv = (e: Event) => { if (e instanceof KeyboardEvent && (e.ctrlKey || e.metaKey || e.altKey)) return; api.skip(); };
  addEventListener('pointerdown', skipEv, true); addEventListener('keydown', skipEv, true);
  return api;
}
