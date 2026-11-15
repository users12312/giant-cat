// 소리 켜기·끄기 메뉴 칸(menu.ts 안). PC 는 M 키.
// 끄기는 src/audio/sfx.ts 의 toggleMute 만 부른다(저장 키 'giant-cat-mute').
import './theme';
import { createSfx, type Sfx } from '../audio/sfx';
import { createFishSfx, type FishSfx } from '../audio/sfxFish';

const STYLE_ID = 'snd-style';
// 스피커는 금색, 끄면 물결 대신 빨간 X(빨강 = '꺼짐/위험')
const CSS = `
.snd .spk{fill:var(--gc-gold);stroke:var(--gc-ink);stroke-width:2.4;stroke-linejoin:round}
.snd .wave{fill:none;stroke:var(--gc-ink);stroke-width:2.4;stroke-linecap:round}
.snd .x{display:none;fill:none;stroke:var(--gc-danger);stroke-width:3;stroke-linecap:round}
.snd.muted .wave{display:none}
.snd.muted .x{display:inline}
.snd.muted .spk{fill:var(--gc-off)}
`;
const SVG = '<svg viewBox="0 0 32 32" width="100%" height="100%" aria-hidden="true"><path class="spk" d="M5 12h5l7-6v20l-7-6H5z"/>'
  + '<path class="wave" d="M21 12q3 4 0 8M24 9q6 7 0 14"/><path class="x" d="M21 12l7 8M28 12l-7 8"/></svg>';

let shared: Sfx | null = null;
/** 화면 단추와 같은 소리 묶음(새로 소리를 만드는 곳은 이걸 쓰면 단추를 누를 때 바로 같이 꺼진다) */
export function uiSfx(): Sfx { return (shared ??= createSfx()); }
let fish: FishSfx | null = null;
/** 낚시 소리(src/audio/sfxFish.ts): uiSfx() 의 음소거·크기를 그대로 따른다 */
export function fishSfx(): FishSfx { return (fish ??= createFishSfx(uiSfx())); }

let made = false;

/** 메뉴 칸 단추를 만들어 돌려준다(그림 + 글자). cls = 메뉴 칸 class. 한 번만 부른다 */
export function createSoundBtn(cls = ''): HTMLButtonElement {
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  const sfx = uiSfx();
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `snd ${cls}`;
  const icon = document.createElement('i');
  icon.innerHTML = SVG;
  const label = document.createElement('span');
  btn.append(icon, label);
  const paint = (muted: boolean) => {
    btn.classList.toggle('muted', muted);
    btn.setAttribute('aria-pressed', String(muted));
    label.textContent = muted ? '소리 켜기' : '소리 끄기';
    btn.setAttribute('aria-label', label.textContent);
    btn.title = `${label.textContent} (M)`;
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
