// 소리 켜기·끄기 단추(🏆 명예의 전당 단추 옆, 같은 크기). PC 는 M 키.
// 끄기는 src/audio/sfx.ts 의 toggleMute 만 부른다(저장 키 'giant-cat-mute'). 기차 소리(trainSfx.ts)는 소리 낼 때마다 같은 키를 읽어서 함께 꺼진다.
// 자리는 부르는 쪽(hall.ts place)이 정한다. 이 파일은 단추 모양과 누르기만.
import './theme';
import { createSfx, type Sfx } from '../audio/sfx';

const STYLE_ID = 'snd-style';
// 색은 theme.css 변수만. 스피커는 금색, 끄면 물결 대신 빨간 X
const CSS = `
.snd-btn{position:fixed;left:10px;top:172px;width:44px;height:44px;margin:0;padding:7px;box-sizing:border-box;border:3px solid var(--gc-wood);border-radius:50%;background:var(--gc-cream);
  box-shadow:var(--gc-shadow);pointer-events:auto;cursor:pointer;z-index:6;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.snd-btn svg{display:block;width:100%;height:100%;pointer-events:none}
.snd-btn:active{background:var(--gc-gold)}
.snd-btn:focus-visible{outline:3px solid var(--gc-gold);outline-offset:2px}
.snd-btn .spk{fill:var(--gc-gold);stroke:var(--gc-wood);stroke-width:2;stroke-linejoin:round}
.snd-btn .wave{fill:none;stroke:var(--gc-wood);stroke-width:2;stroke-linecap:round}
.snd-btn .x{display:none;fill:none;stroke:var(--gc-red);stroke-width:2.5;stroke-linecap:round}
.snd-btn.muted .wave{display:none}
.snd-btn.muted .x{display:inline}
.snd-btn.muted .spk{fill:var(--gc-gray)}
.clean .snd-btn{display:none}
`;
const SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><path class="spk" d="M5 12h5l7-6v20l-7-6H5z"/>'
  + '<path class="wave" d="M21 12q3 4 0 8M24 9q6 7 0 14"/><path class="x" d="M21 12l7 8M28 12l-7 8"/></svg>';

let shared: Sfx | null = null;
/** 화면 단추와 같은 소리 묶음(새로 소리를 만드는 곳은 이걸 쓰면 단추를 누를 때 바로 같이 꺼진다) */
export function uiSfx(): Sfx { return (shared ??= createSfx()); }

let made = false;

/** 단추를 만들어 돌려준다(화면에 붙이기·자리 잡기는 부르는 쪽). 한 번만 부른다 */
export function createSoundBtn(): HTMLButtonElement {
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  const sfx = uiSfx();
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'snd-btn';
  btn.innerHTML = SVG;
  const paint = (muted: boolean) => {
    btn.classList.toggle('muted', muted);
    btn.setAttribute('aria-pressed', String(muted));
    btn.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
    btn.title = muted ? '소리 켜기 (M)' : '소리 끄기 (M)';
  };
  paint(sfx.isMuted());
  btn.addEventListener('click', () => { btn.blur(); paint(sfx.toggleMute()); }); // blur: 스페이스가 다시 누르지 않게

  if (!made) {
    made = true;
    // PC M 키. Ctrl·Meta·Alt 조합, 키 반복, 글 쓰는 칸이면 무시
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLElement && t.isContentEditable)) return;
      paint(sfx.toggleMute());
    });
  }
  return btn;
}
