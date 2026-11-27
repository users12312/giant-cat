// 시작 화면(두 놀이 공통, 사이트 입구 /play/): 거실 장면 그대로 배경(소파에서 조는 고양이 둘레를 카메라가 천천히 돎) + '빅캣' 큰 글자 + [빠른 판] [이야기].
// 크림·주황·갈색, 글꼴 주아 하나. 폰 세로 = 글자 위 · 단추 아래 · 고양이 가운데 / PC = 왼쪽에 글자·단추, 오른쪽에 고양이(setViewOffset 으로 그림만 옮김).
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { FONT, COIN } from './quickHud';
import { quickView } from './quickView';
import { quickSfx } from './quickSfx';
import { load } from './quickSave';
import { sizeLabel } from './quickShop';

const T = RULES.quick.title;
const CSS = `
.qt{position:fixed;inset:0;z-index:55;font-family:${FONT};color:#4a2f17;pointer-events:none;opacity:0;transition:opacity .6s;
  background:linear-gradient(180deg,rgba(255,244,222,.55) 0%,rgba(255,244,222,0) 34%,rgba(255,244,222,0) 58%,rgba(251,236,210,.9) 100%)}
.qt.on{opacity:1}
.qt-in{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(9vh + env(safe-area-inset-top)) 22px calc(5vh + env(safe-area-inset-bottom))}
.qt-logo{margin:0;font-weight:400;font-size:clamp(84px,27vw,168px);line-height:1;color:#fff4de;-webkit-text-stroke:clamp(8px,2.4vw,13px) #5a3417;paint-order:stroke fill;letter-spacing:.02em;
  text-shadow:0 clamp(6px,1.6vw,10px) 0 #f08a3c,0 clamp(10px,2.6vw,16px) 18px rgba(90,52,23,.35);animation:qt-bob 3.2s ease-in-out infinite}
@keyframes qt-bob{50%{transform:translateY(-6px) rotate(-1deg)}}
.qt-sub{margin:14px 0 0;font-size:clamp(17px,4.6vw,22px);color:#5a3417;background:rgba(255,248,236,.85);padding:5px 16px;border-radius:999px;box-shadow:0 2px 10px rgba(60,40,20,.12)}
.qt-btns{display:flex;flex-direction:column;gap:12px;width:min(100%,360px);pointer-events:auto}
.qt-btns button{font-family:${FONT};display:flex;flex-direction:column;align-items:center;gap:3px;padding:15px 0 13px;border-radius:22px;border:3px solid #4a2a14;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .08s}
.qt-btns button:active{transform:translateY(3px)}
.qt-quick{background:#f08a3c;color:#fff8ee;font-size:30px;box-shadow:0 6px 0 #4a2a14}
.qt-quick small{color:#ffe3c4}
.qt-story{background:#fff8ee;color:#4a2a14;font-size:24px;box-shadow:0 5px 0 #4a2a14}
.qt-story small{color:#8b6f55}
.qt-btns small{font-size:15px;line-height:1}
.qt-btns button.wait{animation:qt-wait 1s ease-in-out infinite}
@keyframes qt-wait{50%{filter:brightness(1.12)}}
.qt-save{display:flex;align-items:center;justify-content:center;gap:6px;font-size:15px;color:#5a3417;margin-top:2px}
.qt-save:empty{display:none}
@media (min-aspect-ratio:1/1){
  .qt{background:linear-gradient(90deg,rgba(255,244,222,.92) 0%,rgba(255,244,222,.6) 30%,rgba(255,244,222,0) 52%)}
  .qt-in{align-items:flex-start;justify-content:center;gap:5vh;padding:0 0 0 clamp(40px,7vw,130px)}
  .qt-logo{font-size:clamp(110px,11vw,190px)}
  .qt-head{display:flex;flex-direction:column;align-items:flex-start}
}
`;

/** 시작 화면: 고른 놀이 + close(놀이가 준비되면 부름 — 그동안 고른 단추에 '준비 중') */
export function showTitle(o: { camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement }): Promise<{ pick: 'quick' | 'story'; close(): void }> {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const w = document.createElement('div'); w.className = 'qt';
  const sv = load();
  w.innerHTML = `<div class="qt-in"><div class="qt-head"><h1 class="qt-logo">빅캣</h1><p class="qt-sub">부수고 · 강화하고 · 커지자</p></div>
  <div class="qt-btns"><button class="qt-quick">빠른 판<small>1분 부수기 + 강화</small></button><button class="qt-story">이야기<small>거실에서 시장까지</small></button>
  <div class="qt-save">${sv.rounds > 0 ? `${COIN(20)}${sv.coins} · 최고 ${sv.best} · ${sizeLabel(sv.lv.size)}` : ''}</div></div></div>`;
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
    for (const [cls, v] of [['.qt-quick', 'quick'], ['.qt-story', 'story']] as const) { const b = w.querySelector(cls) as HTMLButtonElement; b.onclick = () => pick(v, b); }
  });
}
