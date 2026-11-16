// 처음 30초 안내: ① 광산에서 광석 캐기 → ② 진상품 가게에서 츄르 사기 → ③ 집사 옷장에서 정장 입기 → ④ 냥님 얼굴 앞에서 조공 → 끝.
// 말풍선(왼쪽 아래) + 가야 할 곳을 가리키는 화살표(src/ui/guideArrow.ts). 각 단계는 실제로 해야 넘어간다(지갑 값·입은 옷을 본다).
// ④ 에서 정장을 벗으면(광산에 들어가는 등) ③ 으로 돌아간다(조공은 정장만 되므로).
// 한 맵 대결: 옷장은 가게 줄 양쪽에 두 채 — 화살표는 지금 내 자리에서 가까운 쪽. 냥님 앞 = 우리 팀 조공 자리('cat' 구역, mapLab 이 우리 냥님에 맞춰 옮김).
// 처음 온 사람(브라우저에 기억)에게만 보인다. ?guide=1 이면 항상 다시, ?guide=0 이면 안 보임. 건너뛰기 단추 있음.
import * as THREE from 'three';
import { createGuide, type GuideTarget } from '../src/ui/guideArrow';
import { RULES } from '../shared/rules';
import type { Zone } from './mapWorld';
import type { MineArea } from './mapMine';
import type { LabStats } from './mapOnline';
import type { Outfit } from '../src/miner/miner';
import { isPc } from '../src/ui/device';
import '../src/ui/theme';

const KEY = 'bigcat.guideDone'; // 옛 v0 안내(bigcat.tutorialDone)와 따로 둔다
export const GUIDE_STYLE_ID = 'gd-style'; // 새 한 바퀴 안내(loop2Guide.ts)도 같은 말풍선 모양을 씀
const STYLE_ID = GUIDE_STYLE_ID;

// 색·글꼴은 src/ui/theme.css 변수(--gc-*). 행동 시트(body.ap-open, 높이 --gc-ap-h)나 판 시트(body.rs-open, --gc-rs-h)가 떠 있으면 그 위로 비켜 선다.
// 폰: 시트가 떠 있는 동안은 한 줄(단계 번호 + 짧은 제목)로 접힌다. 단계 표시는 금색(주황·파랑은 팀 색이라 안 씀)
export const GUIDE_CSS = `
.gd-bubble{position:fixed;left:12px;right:132px;bottom:calc(34px + env(safe-area-inset-bottom));max-width:360px;box-sizing:border-box;padding:var(--gc-s2) var(--gc-s2) var(--gc-s3) var(--gc-s3);border-radius:var(--gc-r-panel);
  background:var(--gc-paper);color:var(--gc-ink);border:3px solid var(--gc-ink);box-shadow:var(--gc-sh-panel);z-index:var(--gc-z-hud);pointer-events:none;font-family:var(--gc-font);font-weight:400;
  word-break:keep-all;overflow-wrap:break-word;animation:gc-up var(--gc-t-up) ease-out}
.gd-top{display:flex;align-items:center;justify-content:space-between;gap:var(--gc-s2)}
.gd-step{font-size:var(--gc-fs-s);line-height:20px;color:var(--gc-ink);background:var(--gc-gold);border:2px solid var(--gc-ink);border-radius:var(--gc-r-chip);padding:0 10px;font-variant-numeric:tabular-nums}
.gd-skip{position:relative;flex:none;pointer-events:auto;height:36px;padding:0 var(--gc-s3);border:2px solid var(--gc-ink);border-radius:var(--gc-r-chip);background:var(--gc-paper);color:var(--gc-ink-sub);
  box-shadow:0 3px 0 var(--gc-paper-lip);font:400 var(--gc-fs-s) var(--gc-font);cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.gd-skip::after{content:"";position:absolute;inset:-6px -4px}
.gd-skip:active{transform:translateY(2px);box-shadow:0 1px 0 var(--gc-paper-lip)}
.gd-text{margin-top:6px;font-size:var(--gc-fs-b);line-height:1.3;font-variant-numeric:tabular-nums}
.gd-hint{margin-top:2px;font-size:var(--gc-fs-s);line-height:1.35;color:var(--gc-ink-sub)}
.gd-run{margin-top:2px;font-size:var(--gc-fs-s);line-height:1.35;color:var(--gc-ink-sub)}
.gd-run:empty{display:none}
.gd-bubble.done{background:var(--gc-gold)}
.gd-short{display:none;flex:1;min-width:0;font-size:var(--gc-fs-b);font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
body.touch.ap-open .gd-bubble{bottom:calc(34px + var(--gc-ap-h, 150px) + 12px + env(safe-area-inset-bottom))}
body.touch.rs-open .gd-bubble{bottom:calc(34px + var(--gc-rs-h, 150px) + 12px + env(safe-area-inset-bottom))}
body.touch.rf-open:not(.ap-open) .gd-bubble{bottom:calc(6px + var(--gc-rs-h, 46px) + 10px + env(safe-area-inset-bottom))}
body.touch:is(.ap-open,.rs-open) .gd-short{display:block}
body.touch:is(.ap-open,.rs-open) :is(.gd-text,.gd-hint,.gd-run){display:none}
body.pc .gd-bubble{right:auto;width:340px;bottom:14px}
@media (max-width:1100px){body.pc .gd-bubble{bottom:84px}body.pc.ap-open .gd-bubble{bottom:calc(90px + var(--gc-ap-h, 150px) + 12px)}}
.clean .gd-bubble{display:none}
`;

const seen = (): boolean => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const remember = () => { try { localStorage.setItem(KEY, '1'); } catch { /* 기억 못 해도 이번 방문은 된다 */ } };

export interface MapGuide {
  /** 매 프레임, 카메라 자리·행렬이 정해진 뒤에 부른다 */
  update(dt: number, camera: THREE.Camera): void;
  /** 화살표가 지금 가리키는 곳('mine'·'shop'·'wardrobe'·'cat', 없으면 null) */
  readonly target: string | null;
}

export interface GuideCtx {
  /** 화면 덮개(#ui) */
  ui: HTMLElement;
  zones: Zone[];
  area: MineArea;
  /** 내 자리(mapLab 이 매 프레임 고치는 그 객체) */
  pos: THREE.Vector3;
  st: LabStats;
  /** 지금 입은 옷(mapOutfit) */
  wear(): Outfit;
  /** ?guide 값: '1' 항상 · '0' 끔 · 그 밖(없음) 처음 온 사람만 */
  mode: string | null;
}

/** 안내를 보일 사람이 아니면 null */
export function createMapGuide(c: GuideCtx): MapGuide | null {
  if (c.mode === '0' || (c.mode !== '1' && seen())) return null;
  const shop = c.zones.find((z) => z.kind === 'snack');
  const cat = c.zones.find((z) => z.kind === 'cat');
  const wards = c.zones.filter((z) => z.kind === 'wardrobe');
  if (!shop || !cat || wards.length === 0) return null;
  /** 내 자리에서 가까운 옷장 */
  const nearWard = () => wards.reduce((a, b) => (Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z) < Math.hypot(a.pos.x - c.pos.x, a.pos.z - c.pos.z) ? b : a));
  const ores = c.zones.filter((z) => z.kind === 'ore' && z.ore);

  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = GUIDE_CSS;
    document.head.appendChild(style);
  }

  const price = RULES.town.churuPrice;
  const arrow = createGuide(c.ui);
  // 화살표 목표: 광산은 입구 → (굴에 들어가면) 가장 가까운 광석, 가게, 냥님 앞. 자리는 매 프레임 고쳐 쓴다
  const tMine: GuideTarget = { id: 'mine', label: '광산', pos: new THREE.Vector3() };
  const tShop: GuideTarget = { id: 'shop', label: '진상품 가게', pos: new THREE.Vector3() };
  const tCat: GuideTarget = { id: 'cat', label: '냥님 앞', pos: new THREE.Vector3() };
  const tWard: GuideTarget = { id: 'wardrobe', label: '집사 옷장', pos: new THREE.Vector3() };
  arrow.setTargets([tMine, tShop, tWard, tCat]);
  let target: string | null = null;
  const point = (id: string | null) => { target = id; arrow.setActive(id); };
  const gate = c.area.toWorld(0, 5); // 광산 입구 바로 앞

  // 말풍선
  const bubble = document.createElement('div');
  bubble.className = 'gd-bubble';
  const bar = document.createElement('div');
  bar.className = 'gd-top';
  const stepEl = document.createElement('span');
  stepEl.className = 'gd-step';
  const shortEl = document.createElement('b'); // 접혔을 때만 보이는 짧은 제목
  shortEl.className = 'gd-short';
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'gd-skip';
  skip.textContent = '건너뛰기';
  bar.append(stepEl, shortEl, skip);
  const textEl = document.createElement('div');
  textEl.className = 'gd-text';
  const hintEl = document.createElement('div');
  hintEl.className = 'gd-hint';
  const runEl = document.createElement('div'); // 달리기 한 줄: PC Shift · 폰 조이스틱 끝까지
  runEl.className = 'gd-run';
  bubble.append(bar, textEl, hintEl, runEl);
  let runText = '';
  function sayRun(s: string) { if (s !== runText) { runText = s; runEl.textContent = s; } }
  c.ui.appendChild(bubble);

  let idx = 0; // 0 광석 캐기 · 1 츄르 사기 · 2 정장 입기 · 3 조공 · 4 끝(마무리 말풍선)
  let prevSnacks = c.st.snacks;
  let doneT = 0;
  let finished = false;
  let shown = ''; // 마지막으로 그린 글(같으면 다시 안 그림)

  function say(step: string, short: string, text: string, hint: string) {
    const key = step + short + text + hint;
    if (key === shown) return;
    shown = key;
    stepEl.textContent = step;
    shortEl.textContent = short;
    textEl.textContent = text;
    hintEl.textContent = hint;
  }

  function finish() {
    if (finished) return;
    finished = true;
    remember();
    point(null);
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
      const suit = c.wear() === 'butler';
      if (idx === 2 && suit) idx = 3;
      else if (idx === 3 && !suit) idx = 2; // 정장을 벗었으면 다시 옷장으로(조공은 정장만)
      if (idx === 3 && st.snacks < prevSnacks) { idx = 4; doneT = RULES.guide.doneSec; bubble.classList.add('done'); } // 츄르가 줄었다 = 조공함
      prevSnacks = st.snacks;
      sayRun(idx === 4 ? '' : pc ? 'Shift 를 누르고 있으면 달려요' : '조이스틱을 끝까지 밀면 달려요');

      if (idx === 4) {
        point(null);
        arrow.update(camera, c.pos);
        say('끝!', '잘했어요!', '냥님이 맛있게 먹었어요!', '우리 팀 냥님을 더 크게 키워요');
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
        say('1/4', '광석 캐기', `광산에서 광석을 캐요 (${Math.min(st.coins, price)}/${price})`, pc ? '가까이 가서 F 키나 클릭으로 캐요' : '가까이 가서 큰 단추로 캐요');
        point(best && bd < best.r + 1 ? null : 'mine'); // 광석 바로 앞이면 표지를 숨김(광석 머리 위 고리와 겹치지 않게)
      } else if (idx === 1) {
        tShop.pos.set(shop.pos.x, 4, shop.pos.z);
        say('2/4', '츄르 사기', '진상품 가게에서 츄르를 사요', pc ? '가게 앞에서 F 키를 눌러요' : '가게 앞에서 큰 단추를 눌러요');
        point('shop');
      } else if (idx === 2) {
        const w = nearWard(); tWard.pos.set(w.pos.x, 3, w.pos.z);
        say('3/4', '정장 입기', '집사 옷장에서 정장을 입어요', pc ? '냥님께는 정장을 입고 가요 · F 키' : '냥님께는 정장을 입고 가요');
        point('wardrobe');
      } else {
        tCat.pos.set(cat.pos.x, 1.5, cat.pos.z); // 조공 자리는 mapLab 이 냥님 크기에 맞춰 매 프레임 옮긴다
        say('4/4', '츄르 바치기', '냥님 얼굴 앞에서 츄르를 바쳐요', pc ? 'F 키로 한 번에 바쳐요' : '큰 단추로 한 번에 바쳐요');
        point('cat');
      }
      arrow.update(camera, c.pos);
    },
    get target() { return target; },
  };
}
