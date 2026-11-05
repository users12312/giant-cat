// 처음 30초 안내: ① 광산에서 광석 캐기 → ② 진상품 가게에서 츄르 사기 → ③ 냥님 얼굴 앞에서 조공 → 끝.
// 말풍선(왼쪽 아래) + 가야 할 곳을 가리키는 화살표(src/ui/guideArrow.ts). 각 단계는 실제로 해야 넘어간다(지갑 값을 본다).
// 처음 온 사람(브라우저에 기억)에게만 보인다. ?guide=1 이면 항상 다시, ?guide=0 이면 안 보임. 건너뛰기 단추 있음.
import * as THREE from 'three';
import { createGuide, type GuideTarget } from '../src/ui/guideArrow';
import { RULES } from '../shared/rules';
import type { Zone } from './mapWorld';
import type { MineArea } from './mapMine';
import type { LabStats } from './mapOnline';
import { isPc } from '../src/ui/device';

const KEY = 'bigcat.guideDone'; // 옛 v0 안내(bigcat.tutorialDone)와 따로 둔다
const STYLE_ID = 'gd-style';

const CSS = `
.gd-bubble{position:fixed;left:12px;right:132px;bottom:30px;max-width:380px;box-sizing:border-box;padding:10px 12px 10px 14px;border-radius:18px;
  background:#fffaf0;color:#2a2f45;box-shadow:0 4px 0 #0002;z-index:7;pointer-events:none;font-family:system-ui,"Malgun Gothic",sans-serif;
  animation:gd-pop .25s cubic-bezier(.34,1.56,.64,1)}
.gd-bubble::after{content:"";position:absolute;right:-9px;bottom:22px;border:9px solid transparent;border-left-color:#fffaf0;border-right:0}
.gd-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.gd-step{font-size:12px;font-weight:800;color:#fff;background:#ff8c42;border-radius:10px;padding:2px 9px}
.gd-skip{pointer-events:auto;min-width:76px;min-height:40px;margin:-6px -4px -6px 0;padding:0 10px;border:0;border-radius:14px;background:#2a2f4514;color:#2a2f45;
  font-size:13px;font-weight:700;cursor:pointer;touch-action:manipulation}
.gd-text{margin-top:4px;font-size:16px;font-weight:800;line-height:1.35}
.gd-hint{margin-top:2px;font-size:12px;line-height:1.35;color:#2a2f45b0}
.gd-bubble.done{background:#fff1c9}
.gd-bubble.done::after{border-left-color:#fff1c9}
body.pc .gd-bubble{right:auto;width:340px;bottom:14px}
body.pc .gd-bubble::after{display:none}
@media (max-width:1100px){body.pc .gd-bubble{bottom:72px}}
.clean .gd-bubble{display:none}
@keyframes gd-pop{from{transform:scale(.8);opacity:0}to{transform:scale(1);opacity:1}}
`;

const seen = (): boolean => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const remember = () => { try { localStorage.setItem(KEY, '1'); } catch { /* 기억 못 해도 이번 방문은 된다 */ } };

export interface MapGuide {
  /** 매 프레임, 카메라 자리·행렬이 정해진 뒤에 부른다 */
  update(dt: number, camera: THREE.Camera): void;
}

export interface GuideCtx {
  /** 화면 덮개(#ui) */
  ui: HTMLElement;
  zones: Zone[];
  area: MineArea;
  /** 내 자리(mapLab 이 매 프레임 고치는 그 객체) */
  pos: THREE.Vector3;
  st: LabStats;
  /** ?guide 값: '1' 항상 · '0' 끔 · 그 밖(없음) 처음 온 사람만 */
  mode: string | null;
}

/** 안내를 보일 사람이 아니면 null */
export function createMapGuide(c: GuideCtx): MapGuide | null {
  if (c.mode === '0' || (c.mode !== '1' && seen())) return null;
  const shop = c.zones.find((z) => z.kind === 'snack');
  const cat = c.zones.find((z) => z.kind === 'cat');
  if (!shop || !cat) return null;
  const ores = c.zones.filter((z) => z.kind === 'ore' && z.ore);

  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  const price = RULES.town.churuPrice;
  const arrow = createGuide(c.ui);
  // 화살표 목표: 광산은 입구 → (굴에 들어가면) 가장 가까운 광석, 가게, 냥님 앞. 자리는 매 프레임 고쳐 쓴다
  const tMine: GuideTarget = { id: 'mine', label: '광산', pos: new THREE.Vector3() };
  const tShop: GuideTarget = { id: 'shop', label: '진상품 가게', pos: new THREE.Vector3() };
  const tCat: GuideTarget = { id: 'cat', label: '냥님 앞', pos: new THREE.Vector3() };
  arrow.setTargets([tMine, tShop, tCat]);
  const gate = c.area.toWorld(0, 5); // 광산 입구 바로 앞

  // 말풍선
  const bubble = document.createElement('div');
  bubble.className = 'gd-bubble';
  const bar = document.createElement('div');
  bar.className = 'gd-top';
  const stepEl = document.createElement('span');
  stepEl.className = 'gd-step';
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'gd-skip';
  skip.textContent = '건너뛰기';
  bar.append(stepEl, skip);
  const textEl = document.createElement('div');
  textEl.className = 'gd-text';
  const hintEl = document.createElement('div');
  hintEl.className = 'gd-hint';
  bubble.append(bar, textEl, hintEl);
  c.ui.appendChild(bubble);

  let idx = 0; // 0 광석 캐기 · 1 츄르 사기 · 2 조공 · 3 끝(마무리 말풍선)
  let prevSnacks = c.st.snacks;
  let doneT = 0;
  let finished = false;
  let shown = ''; // 마지막으로 그린 글(같으면 다시 안 그림)

  function say(step: string, text: string, hint: string) {
    const key = step + text + hint;
    if (key === shown) return;
    shown = key;
    stepEl.textContent = step;
    textEl.textContent = text;
    hintEl.textContent = hint;
  }

  function finish() {
    if (finished) return;
    finished = true;
    remember();
    arrow.setActive(null);
    arrow.dispose();
    bubble.remove();
  }
  skip.addEventListener('click', finish);

  return {
    update(dt, camera) {
      if (finished) return;
      const st = c.st;
      const pc = isPc(); // PC 면 키·클릭, 폰이면 단추로 안내
      // 지갑 값으로 단계를 정한다. 앞 단계를 이미 했으면(광석이 충분하거나 츄르가 있으면) 건너뛴다. 뒤로는 안 간다
      if (idx === 0 && (st.coins >= price || st.snacks > 0)) idx = 1;
      if (idx === 1 && st.snacks > 0) idx = 2;
      if (idx === 2 && st.snacks < prevSnacks) { idx = 3; doneT = RULES.guide.doneSec; bubble.classList.add('done'); } // 츄르가 줄었다 = 조공함
      prevSnacks = st.snacks;

      if (idx === 3) {
        arrow.setActive(null);
        arrow.update(camera, c.pos);
        say('끝!', '냥님이 맛있게 먹었어요!', '내일 새벽 4시에 새 냥님이 와요');
        doneT -= dt;
        if (doneT <= 0) finish();
        return;
      }

      if (idx === 0) {
        // 굴 안·문턱이면 가장 가까운(안 깨진) 광석, 밖이면 입구
        let best: Zone | null = null, bd = Infinity;
        if (c.area.open(c.pos.x, c.pos.z)) {
          for (const z of ores) {
            if (!z.ore || z.ore.respawn > 0) continue;
            const d = Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z);
            if (d < bd) { bd = d; best = z; }
          }
        }
        if (best) {
          tMine.label = '광석';
          tMine.pos.set(best.pos.x, (c.area.groundY(best.pos.x, best.pos.z) ?? 0) + 2, best.pos.z);
        } else {
          tMine.label = '광산';
          tMine.pos.set(gate.x, 3, gate.z);
        }
        say('1/3', `광산에서 광석을 캐요 (${Math.min(st.coins, price)}/${price})`, pc ? '가까이 가서 F 키(또는 클릭)로 캐요' : "가까이 가면 오른쪽 아래 '캐기' 단추가 켜져요");
        arrow.setActive('mine');
      } else if (idx === 1) {
        tShop.pos.set(shop.pos.x, 4, shop.pos.z);
        say('2/3', '진상품 가게에서 츄르를 사요', pc ? '가게 앞에서 F 키(또는 클릭)로 사요' : "가게 앞에서 '진상품' 단추를 눌러요");
        arrow.setActive('shop');
      } else {
        tCat.pos.set(cat.pos.x, 1.5, cat.pos.z); // 조공 자리는 mapLab 이 냥님 크기에 맞춰 매 프레임 옮긴다
        say('3/3', '냥님 얼굴 앞에서 츄르를 바쳐요', pc ? 'F 키(또는 클릭)로 바쳐요' : "'조공' 단추를 눌러요");
        arrow.setActive('cat');
      }
      arrow.update(camera, c.pos);
    },
  };
}
