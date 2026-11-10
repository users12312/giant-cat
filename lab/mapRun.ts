// 달리기 입력: PC 는 Shift 를 누르는 동안, 폰은 오른쪽 '달리기' 단추(누를 때마다 켜기·끄기).
// mapLab 은 running() 만 읽어 속도(rules town.runMul)·광부 동작(town.minerAnim)을 바꾼다. 온라인이면 동작 2(달리기)로 보낸다(mapOnline).
import { isPc } from '../src/ui/device';
import '../src/ui/theme';

const STYLE_ID = 'run-style';
// 자리: 행동 단추(#act, 오른쪽 22px·아래 34px·92px) 위 😊 단추(emotePicker, 54px) 그 위 24px. 가운데 줄을 행동 단추와 맞춘다(오른쪽 68px)
// 😊 위 끝 = 34+92+14+54 = 194px → 달리기 아래 끝 218px. 노치 폰은 안전 영역만큼 더 비켜 선다(#act 와 같이)
const CSS = `
.run-btn{position:fixed;right:calc(36px + env(safe-area-inset-right));bottom:calc(218px + env(safe-area-inset-bottom));width:64px;height:64px;margin:0;padding:0;box-sizing:border-box;border-radius:50%;border:3px solid var(--gc-wood);
  background:var(--gc-cream);color:var(--gc-wood);box-shadow:var(--gc-shadow);font:400 15px/1 var(--gc-font);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
  pointer-events:auto;cursor:pointer;z-index:4;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;transition:transform .12s,background .15s,box-shadow .15s}
.run-btn small{font-size:12px;opacity:.7}
.run-btn.on{background:linear-gradient(var(--gc-orange-light),var(--gc-orange));color:var(--gc-cream);text-shadow:0 1px 0 var(--gc-orange-dark);
  box-shadow:0 0 0 4px var(--gc-gold),0 4px 0 var(--gc-orange-dark)}
.run-btn.on small{opacity:1}
.run-btn:active{transform:translateY(2px)}
body.pc .run-btn,.clean .run-btn{display:none}
`;

export interface MapRun {
  /** 지금 달리기인가(PC Shift 누르는 중 · 폰 단추 켜짐) */
  running(): boolean;
}

/** ui = 화면 덮개(#ui) */
export function createMapRun(ui: HTMLElement): MapRun {
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  let shift = false, on = false;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'run-btn';
  const label = document.createElement('span');
  label.textContent = '달리기';
  const sub = document.createElement('small');
  btn.append(label, sub);
  function set(v: boolean) {
    on = v;
    btn.classList.toggle('on', v);
    btn.setAttribute('aria-pressed', String(v));
    sub.textContent = v ? '켜짐' : '꺼짐';
  }
  set(false);
  // preventDefault: 단추에 포커스가 남아 스페이스(행동)가 이 단추를 누르지 않게
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); set(!on); });
  ui.appendChild(btn);

  addEventListener('keydown', (e) => { if (e.key === 'Shift') shift = true; });
  addEventListener('keyup', (e) => { if (e.key === 'Shift') shift = false; });
  addEventListener('blur', () => { shift = false; }); // 창을 벗어나면 Shift 뗀 걸로(계속 달리지 않게)

  return { running: () => shift || (!isPc() && on) };
}
