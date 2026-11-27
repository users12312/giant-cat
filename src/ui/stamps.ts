// 말썽 도장 30개(사장님 11-26): 게임 안에서 실제로 일어나는 사건을 처음 해 보면 도장 하나. 이 브라우저(localStorage)에만 둠 — 저장이 막혀도 게임은 그대로(try/catch).
// 찍는 곳은 stamp('id') 한 줄: 거실 lab/house/catRound·catHouse · 시장 lab/market/marketHud·marketPlay·merchants·bigcat·endWin·endFail·marketCard.
// 결과 카드(lab/market/marketCard.ts)가 이번 판에 새로 얻은 것(takeFresh)을 작게 보여 주고 [도장 n/30] → 도장판(openBoard, 둥근 도장 + 짧은 글, 못 얻은 건 흐린 물음표).
// 시험 손잡이 window.__stamps(list·got·stamp·clear).
import { RULES } from '../../shared/rules';

export interface StampDef { id: string; mark: string; name: string }
/** 도장 목록(차례 = 도장판 차례). mark = 도장 안 글(두세 글자) · name = 무엇을 하면 얻나 */
export const STAMPS: readonly StampDef[] = [
  { id: 'h_fall', mark: '첫말썽', name: '처음 물건 떨어뜨리기' },
  { id: 'h_cup', mark: '쨍그랑', name: '처음 컵 깨기' },
  { id: 'h_plant', mark: '화분', name: '화분 깨기' },
  { id: 'h_tv', mark: '티비', name: 'TV 넘어뜨리기' },
  { id: 'h_laptop', mark: '노트북', name: '노트북 넘어뜨리기' },
  { id: 'h_eat', mark: '냠냠', name: '거실에서 처음 먹기' },
  { id: 'h_chain5', mark: '연쇄', name: '연쇄 5번 잇기' },
  { id: 'h_caught', mark: '안김', name: '아빠에게 잡히기' },
  { id: 'h_free', mark: '버둥', name: '아빠 품에서 뿌리치기' },
  { id: 'h_table', mark: '식탁밑', name: '식탁 밑 숨기' },
  { id: 'h_box', mark: '상자', name: '택배 상자에 숨기' },
  { id: 'h_climb', mark: '벽타기', name: '벽이나 커튼 타기' },
  { id: 'h_adult', mark: '어른', name: '어른 고양이 되기' },
  { id: 'h_full', mark: '가득', name: '거실 말썽 게이지 채우기' },
  { id: 'h_night', mark: '저녁', name: '아빠 품에서 TV 보기' },
  { id: 'm_arrive', mark: '시장', name: '시장에 가기' },
  { id: 'm_fish', mark: '생선', name: '시장에서 생선 먹기' },
  { id: 'm_crate', mark: '와르르', name: '시장 상자 무너뜨리기' },
  { id: 'm_bowls', mark: '그릇', name: '그릇 탑이나 시루 깨기' },
  { id: 'm_wet', mark: '물벼락', name: '상인 물바가지에 놀라기' },
  { id: 'm_caught', mark: '붙잡힘', name: '상인에게 잡히기' },
  { id: 'm_free', mark: '탈출', name: '상인 품에서 뿌리치기' },
  { id: 'm_hide', mark: '틈새', name: '시장 점포 틈에 숨기' },
  { id: 'bigcat', mark: '빅캣', name: '빅캣 되기' },
  { id: 'big', mark: '쾅쾅', name: `빅캣으로 ${RULES.marketEnding.bigStamp}개 부수기` },
  { id: 'dream', mark: '꿈', name: '꿈 엔딩 보기' },
  { id: 'carrier', mark: '이동장', name: '이동장 엔딩 보기' },
  { id: 'nap', mark: '낮잠', name: '낮잠 엔딩 보기' },
  { id: 'grade_s', mark: '최고', name: 'S 등급 받기' },
  { id: 'nocatch', mark: '무사', name: '한 번도 안 잡히고 지붕 뚫기' },
];
const byId = new Map(STAMPS.map((s) => [s.id, s]));
const KEY = 'giantcat.stamps.v1';
let got: Set<string> | null = null;
const fresh: string[] = [];

function load(): Set<string> {
  if (got) return got;
  got = new Set();
  const lim = RULES.marketEnding.stampStore;
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return got; /* 저장소가 막혀도 이번 판 동안은 기억 */ }
  if (raw === null) return got;
  let ok = false;
  try {
    if (raw.length <= lim.maxChars) { // 너무 길면 읽지 않음
      const arr: unknown = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length <= lim.maxItems) {
        ok = true;
        for (const v of arr) if (typeof v === 'string' && byId.has(v)) got.add(v);
      }
    }
  } catch { /* 깨진 값 → 아래에서 지움 */ }
  if (!ok) { try { localStorage.removeItem(KEY); } catch { /* 막혀도 그대로 */ } } // 손상·너무 큼 → 빈 도장판으로
  return got;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify([...load()])); } catch { /* 막혀도 그대로 */ } }

const CSS = `
.gs-st{--r:-6deg;flex:none;width:58px;height:58px;border-radius:50%;display:flex;align-items:center;justify-content:center;transform:rotate(var(--r));
  border:3px solid #c8453a;box-shadow:inset 0 0 0 2px #fff8ee,inset 0 0 0 4px rgba(200,69,58,.75);background:rgba(200,69,58,.07);color:#c8453a;
  font:900 15px/1 system-ui,"Malgun Gothic",sans-serif;letter-spacing:-.04em;white-space:nowrap}
.gs-st.l3{font-size:13px}.gs-st.l1{font-size:22px}
.gs-st.off{border:2px dashed #d4c6b4;box-shadow:none;background:#f3ebdf;color:#cbbba7;transform:none}
.gs-st.sm{width:34px;height:34px;border-width:2px;font-size:9px;box-shadow:inset 0 0 0 1px #fff8ee,inset 0 0 0 2px rgba(200,69,58,.7)}
.gs-st.sm.l1{font-size:13px}.gs-st.sm.l3{font-size:8px}
.gs-board{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;background:rgba(30,20,12,.45);padding:16px}
.gs-board.on{display:flex}
.gs-board>div{background:#fff8ee;border-radius:22px;padding:16px 16px 14px;max-width:440px;width:100%;max-height:calc(100% - 20px);overflow:auto;box-shadow:0 10px 36px rgba(30,15,5,.35);
  font:600 13px/1.35 system-ui,"Malgun Gothic",sans-serif;color:#3b322b;text-align:center}
.gs-board h3{margin:0 0 10px;font-size:18px}
.gs-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:12px 6px;justify-items:center}
@media (max-width:420px){.gs-grid{grid-template-columns:repeat(4,1fr)}}
.gs-cell{display:flex;flex-direction:column;align-items:center;gap:5px;font-size:11px;line-height:1.25;color:#5a4c40;max-width:76px}
.gs-cell.off span{color:#b9aa98}
.gs-board button{margin-top:14px;font:700 15px system-ui,"Malgun Gothic",sans-serif;padding:9px 22px;border-radius:999px;border:3px solid #4A2A14;background:#FFC94A;color:#4A2A14;box-shadow:0 3px 0 #4A2A14}
.gs-toast{position:fixed;right:12px;top:calc(56px + env(safe-area-inset-top));z-index:50;display:flex;align-items:center;gap:8px;padding:6px 12px 6px 6px;border-radius:999px;
  background:rgba(255,248,236,.95);box-shadow:0 3px 12px rgba(60,40,20,.22);font:800 12px system-ui,"Malgun Gothic",sans-serif;color:#3b322b;pointer-events:none;
  opacity:0;transform:translateY(-8px);transition:opacity .3s,transform .3s}
.gs-toast.on{opacity:1;transform:none}
`;
let styled = false;
function style() { if (styled) return; styled = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }

/** 도장 하나 그림(HTML): on = 얻음(빨간 둥근 도장 + 글), 아니면 흐린 물음표 · small = 결과 카드용 작은 것 */
export function stampHtml(d: StampDef, on: boolean, small = false) {
  const n = on ? [...d.mark].length : 1;
  const r = ((d.id.length * 37) % 15) - 9; // 도장마다 조금씩 다른 기울기(늘 같게)
  return `<i class="gs-st${on ? '' : ' off'}${small ? ' sm' : ''}${n >= 3 ? ' l3' : n === 1 ? ' l1' : ''}" style="--r:${r}deg">${on ? d.mark : '?'}</i>`;
}

let toastEl: HTMLElement | null = null, toastT = 0;
function toast(d: StampDef) {
  if (typeof document === 'undefined') return;
  style();
  if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'gs-toast'; document.body.appendChild(toastEl); }
  if (!toastEl.isConnected) document.body.appendChild(toastEl); // 거실 → 시장 넘어갈 때 화면 글자를 치우므로 다시 붙임
  toastEl.innerHTML = stampHtml(d, true, true) + `<span>도장! ${d.name}</span>`;
  toastEl.classList.add('on');
  clearTimeout(toastT);
  toastT = window.setTimeout(() => toastEl?.classList.remove('on'), 2200);
}

/** 사건이 일어남: 처음이면 도장을 찍고 저장(이번 판 새 도장 목록에도) */
export function stamp(id: string) {
  try {
    if (!byId.has(id)) return;
    const s = load();
    if (s.has(id)) return;
    s.add(id); fresh.push(id); save();
    toast(byId.get(id)!);
  } catch { /* 도장이 안 돼도 게임은 그대로 */ }
}
export const hasStamp = (id: string) => load().has(id);
export const stampCount = () => load().size;
/** 지난번 뒤로 새로 얻은 도장(결과 카드가 보여 주고 비움) */
export function takeFresh(): StampDef[] { const out = fresh.map((id) => byId.get(id)!).filter(Boolean); fresh.length = 0; return out; }

let board: HTMLElement | null = null;
/** 도장판(4~5열 둥근 도장, 못 얻은 건 흐린 물음표 + 하는 법) */
export function openBoard() {
  style();
  if (!board) {
    board = document.createElement('div'); board.className = 'gs-board';
    board.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target === board) board!.classList.remove('on'); });
  }
  if (!board.isConnected) document.body.appendChild(board);
  const s = load();
  board.innerHTML = `<div><h3>말썽 도장 ${s.size}/${STAMPS.length}</h3><div class="gs-grid">${STAMPS.map((d) =>
    `<div class="gs-cell${s.has(d.id) ? '' : ' off'}">${stampHtml(d, s.has(d.id))}<span>${d.name}</span></div>`).join('')}</div><button>닫기</button></div>`;
  (board.querySelector('button') as HTMLButtonElement).onclick = () => board!.classList.remove('on');
  board.classList.add('on');
}

if (typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, {
    __stamps: { list: STAMPS, got: () => [...load()], stamp, clear: () => { load().clear(); fresh.length = 0; save(); }, board: openBoard },
  });
}
