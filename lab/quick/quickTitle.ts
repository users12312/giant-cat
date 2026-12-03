// 시작 화면(두 놀이 공통, 사이트 입구 /play/): 거실 장면 그대로 배경(소파에서 조는 고양이 둘레를 카메라가 천천히 돎) + '나랑놀아' 큰 글자 + [시작] 한 개(이야기 판. 빠른 판은 ?quick=1 로만) + 남은 기록 칩(도장·최고 등급).
// 크림·주황·갈색, 글꼴 주아 하나. 폰 세로 = 글자 위 · 단추 아래 · 고양이 가운데 / PC = 왼쪽에 글자·단추, 오른쪽에 고양이(setViewOffset 으로 그림만 옮김).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { FONT } from './quickHud';
import { quickView } from './quickView';
import { quickSfx } from './quickSfx';
import { stampCount, STAMPS, openBoard } from '../../src/ui/stamps';
import { bestGrade } from '../../src/ui/records';

const T = RULES.quick.title;
const CSS = `
.qt{position:fixed;inset:0;z-index:55;font-family:${FONT};color:#4a2f17;pointer-events:none;opacity:0;transition:opacity .6s;
  background:linear-gradient(180deg,rgba(255,244,222,.55) 0%,rgba(255,244,222,0) 34%,rgba(255,244,222,0) 58%,rgba(251,236,210,.9) 100%)}
.qt.on{opacity:1}
.qt-in{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(9vh + env(safe-area-inset-top)) 22px calc(5vh + env(safe-area-inset-bottom))}
.qt-logo{margin:0;font-weight:400;font-size:clamp(64px,23vw,150px);line-height:1;color:#fff4de;-webkit-text-stroke:clamp(7px,2.1vw,12px) #5a3417;paint-order:stroke fill;letter-spacing:-.01em;white-space:nowrap;
  text-shadow:0 clamp(6px,1.6vw,10px) 0 #f08a3c,0 clamp(10px,2.6vw,16px) 18px rgba(90,52,23,.35);animation:qt-bob 3.2s ease-in-out infinite}
@keyframes qt-bob{50%{transform:translateY(-6px) rotate(-1deg)}}
.qt-sub{margin:14px 0 0;font-size:clamp(17px,4.6vw,22px);color:#5a3417;background:rgba(255,248,236,.85);padding:5px 16px;border-radius:999px;box-shadow:0 2px 10px rgba(60,40,20,.12)}
.qt-btns{display:flex;flex-direction:column;gap:12px;width:min(100%,360px);pointer-events:auto}
.qt-start{font-family:${FONT};display:flex;flex-direction:column;align-items:center;gap:3px;padding:20px 0 17px;border-radius:22px;border:3px solid #4a2a14;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .08s}
.qt-start:active{transform:translateY(3px)}
.qt-start{background:#f08a3c;color:#fff8ee;font-size:40px;box-shadow:0 7px 0 #4a2a14;animation:qt-pulse 2.2s ease-in-out infinite}
.qt-start small{color:#ffe3c4}
@keyframes qt-pulse{50%{transform:scale(1.035)}}
.qt-chips{display:flex;justify-content:center;gap:8px;margin-top:6px}
.qt-chips button{font-family:${FONT};font-size:15px;padding:6px 14px;border-radius:999px;border:2px solid #8b6f55;background:rgba(255,248,236,.9);color:#5a3417;cursor:pointer;box-shadow:0 2px 0 rgba(74,42,20,.35);-webkit-tap-highlight-color:transparent}

.qt-chips span.qt-chip{font-size:15px;padding:6px 14px;border-radius:999px;border:2px solid #8b6f55;background:rgba(255,248,236,.9);color:#5a3417}
.qt-chips b{font-weight:400;color:#f08a3c}
.qt-btns small{font-size:15px;line-height:1}
.qt-start.wait{animation:qt-wait 1s ease-in-out infinite}
@keyframes qt-wait{50%{filter:brightness(1.12)}}
@media (min-aspect-ratio:1/1){
  .qt{background:linear-gradient(90deg,rgba(255,244,222,.92) 0%,rgba(255,244,222,.6) 30%,rgba(255,244,222,0) 52%)}
  .qt-in{align-items:flex-start;justify-content:center;gap:5vh;padding:0 0 0 clamp(40px,7vw,130px)}
  .qt-logo{font-size:clamp(100px,9vw,160px)}
  .qt-head{display:flex;flex-direction:column;align-items:flex-start}
}
`;

/** 시작 화면: 고른 놀이 + close(놀이가 준비되면 부름 — 그동안 고른 단추에 '준비 중') */
export function showTitle(o: { camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement }): Promise<{ pick: 'quick' | 'story'; close(): void }> {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const w = document.createElement('div'); w.className = 'qt';
  const best = bestGrade();
  const chips = `<button class="qt-stamps">도장 <b>${stampCount()}/${STAMPS.length}</b></button>${best ? `<span class="qt-chip">최고 등급 <b>${best}</b></span>` : ''}`; // 등급은 한 판을 끝낸 뒤에만
  w.innerHTML = `<div class="qt-in"><div class="qt-head"><h1 class="qt-logo">나랑놀아</h1><p class="qt-sub">어지럽히고 · 숨고 · 커지자</p></div>
  <div class="qt-btns"><button class="qt-start">시작<small>거실에서 시장까지</small></button><div class="qt-chips">${chips}</div></div></div>`;
  document.body.appendChild(w);
  const ld = document.getElementById('load');
  const wait = setInterval(() => { if (!ld || !document.body.contains(ld) || ld.classList.contains('off')) { clearInterval(wait); w.classList.add('on'); } }, 120);
  const cam = o.camera, look = new THREE.Vector3(...(T.look as [number, number, number]));
  let a = T.yaw0;
  const tick = (dt: number) => { // 카메라: 고양이 둘레 천천히 · PC 는 고양이를 오른쪽에
    a += dt * T.speed;
    cam.position.set(look.x + Math.sin(a) * T.r, T.h, look.z + Math.cos(a) * T.r);
    cam.lookAt(look);
    const wd = o.canvas.clientWidth, ht = o.canvas.clientHeight, wide = wd > ht;
    cam.fov = wide ? T.fov : T.fovTall;
    if (wide) cam.setViewOffset(wd, ht, -wd * 0.17, 0, wd, ht); else cam.setViewOffset(wd, ht, 0, ht * 0.04, wd, ht);
    cam.updateProjectionMatrix();
  };
  quickView.tick = tick;
  return new Promise((done) => {
    let picked = false;
    const pick = (v: 'quick' | 'story', b: HTMLButtonElement) => {
      if (picked) return;
      picked = true; quickSfx.tap();
      b.innerHTML = '준비 중…'; b.classList.add('wait');
      done({ pick: v, close: () => {
        if (quickView.tick === tick) quickView.tick = null; // 빠른 판이 이미 자기 것을 걸었으면 그대로
        cam.clearViewOffset(); cam.updateProjectionMatrix();
        w.classList.remove('on'); setTimeout(() => w.remove(), 600);
      } });
    };
    const b = w.querySelector('.qt-start') as HTMLButtonElement; b.onclick = () => pick('story', b);
    (w.querySelector('.qt-stamps') as HTMLButtonElement).onclick = () => { quickSfx.tap(); openBoard(); };
  });
}
