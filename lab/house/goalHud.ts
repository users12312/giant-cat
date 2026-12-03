// '다음 목표' 한 줄(12-04 멘토·사장님: '다음 스테이지에 가려면 몇 점 더?' — 목표가 안 보임 · 페르소나 봇 5명 모두 거실을 못 벗어남).
// 이야기 판 거실 위쪽 말썽 게이지 바로 밑에 작은 크림 띠 하나:
//   서재가 안 열렸으면 '다음: 아빠 서재 열기 — 말썽 N점 더!' → (서재 열림) 가운데 알림 '아빠 서재가 열렸어요!' + '복도 안쪽 서재로 가 보세요' + 가장자리 화살표
//   → 서재에 들어가면 '다음: 안방 열기 — N점 더' → (안방 열림) 알림 + '식탁 옆 안방으로…' → 들어가면 '다음: 현관으로 탈출 — N점 더'(가득 = 탈출 장면).
// N = 진짜 게이지 점수(catGrow pts·allPts, 문 여는 몫 = rules study·bed open.gauge). 남은 점수가 줄면 통 튐.
// 숨김: 빠른 판(부르지 않음) · 시작 장면(hi-cine) · 이야기 자막(st-on) · 도장 알림이 떠 있는 동안(오른쪽 위와 겹침) · 게이지 가득·판 끝 · ?ui=0.
// 세상 안 글자 없음(화면 위 HTML 만). 글·숫자 shared/rules/goal.ts.
import * as THREE from 'three';
import { RULES } from '../../shared/rules';
import { GOAL_RULES as GL } from '../../shared/rules/goal';
import type { CatHouse } from './catHouse';
import { DOORS, zoneAt, type Zone } from './kidsWorld';
import { SDOOR } from './studyWorld';
import { BDOOR } from './bedWorld';

const CSS = `
.hg-goal{position:fixed;left:50%;top:calc(52px + env(safe-area-inset-top));transform:translateX(-50%);z-index:21;width:max-content;max-width:min(92vw,520px);box-sizing:border-box;
  background:rgba(255,248,236,.9);color:#4a2f17;border-radius:16px;padding:5px 14px 6px;text-align:center;word-break:keep-all;
  font:700 13px/1.35 system-ui,"Malgun Gothic",sans-serif;box-shadow:0 2px 10px rgba(60,40,20,.15);pointer-events:none;opacity:0;transition:opacity .35s}
.hg-goal.on{opacity:1}
.hg-goal b{color:#d0621f;font-weight:900}
.hg-goal small{display:block;font:600 11px/1.3 system-ui,"Malgun Gothic",sans-serif;color:#8a6f58}
.hg-goal small:empty{display:none}
.hg-goal.go{background:#ffe7a8;box-shadow:0 2px 10px rgba(60,40,20,.15),inset 0 0 0 2px rgba(239,138,58,.45)}
.hg-goal.bump{animation:hg-bump .55s}
@keyframes hg-bump{35%{transform:translateX(-50%) scale(1.1)}}
.hg-goal.tuck{opacity:0}
.hg-toast{position:fixed;left:50%;top:26%;transform:translate(-50%,10px) scale(.8);z-index:22;display:flex;align-items:center;gap:8px;white-space:nowrap;
  background:#fff8ee;color:#4a2f17;border-radius:999px;padding:8px 18px 8px 9px;font:900 18px system-ui,"Malgun Gothic",sans-serif;
  box-shadow:0 6px 22px rgba(60,40,20,.28),inset 0 0 0 3px #ffc94a;pointer-events:none;opacity:0;transition:opacity .3s,transform .35s cubic-bezier(.3,1.5,.6,1)}
.hg-toast.on{opacity:1;transform:translate(-50%,0) scale(1)}
.hg-toast svg{width:28px;height:28px;flex:none}
.hg-arrow{position:fixed;left:0;top:0;z-index:21;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(255,248,236,.92);
  box-shadow:0 2px 8px rgba(60,40,20,.25),inset 0 0 0 2px #ef8a3a;pointer-events:none;display:none}
.hg-arrow.on{display:block}
.hg-arrow svg{width:34px;height:34px;display:block}
body.clean .hg-goal,body.clean .hg-toast,body.clean .hg-arrow,body.st-on .hg-goal,body.st-on .hg-arrow,body.hi-cine .hg-goal,body.hi-cine .hg-arrow{visibility:hidden}
@media (min-width:900px){.hg-goal{top:calc(56px + env(safe-area-inset-top));font-size:15px;padding:6px 18px 7px}.hg-goal small{font-size:12px}.hg-toast{font-size:22px}}
`;
const CHECK = '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="14" fill="#8cc58a"/><path d="M8 14.5l4 4 8-9" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ARROW = '<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M11 13l6 9 6-9" stroke="#ef8a3a" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'; // 아래를 가리킴(돌려서 씀)

type Room = 'study' | 'bed';
const mid = (d: { x0: number; x1: number; z0: number; z1: number }) => new THREE.Vector3((d.x0 + d.x1) / 2, GL.doorY, (d.z0 + d.z1) / 2);
const AT = { living: mid(DOORS.living), kids: mid(DOORS.kids), study: mid(SDOOR), bed: mid(BDOOR) };
/** 지금 있는 방(zone)에서 그 방(room)으로 가려면 먼저 지나갈 문 */
function doorToward(zone: Zone, room: Room) {
  if (zone === 'kids') return AT.kids; // 아이방 → 복도
  if (room === 'study') return zone === 'hall' ? AT.study : zone === 'bed' ? AT.bed : AT.living; // 거실 → 복도 문 → 서재 문
  return zone === 'living' ? AT.bed : zone === 'study' ? AT.study : AT.living; // 안방: 거실의 식탁 옆 문(복도·서재에서는 거실로 먼저)
}

/** 이야기 판에서만 부름(houseMain startStory). 거실 화면이 치워지면(시장으로 넘어감) 저절로 멈춤 */
export function createGoalHud(house: CatHouse) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const line = document.createElement('div'); line.className = 'hg-goal';
  line.innerHTML = '<span></span><small></small>';
  const toast = document.createElement('div'); toast.className = 'hg-toast';
  const arrow = document.createElement('div'); arrow.className = 'hg-arrow'; arrow.innerHTML = ARROW;
  document.body.append(line, toast, arrow);
  const main = line.firstElementChild as HTMLElement, sub = line.lastElementChild as HTMLElement;
  document.body.classList.add('hg-on'); // 왼쪽 위 '다음 크기' 판이 목표 줄 밑으로 비켜남(catMission CSS)
  const rooms = house.rooms, g = house.grow, touch = document.body.classList.contains('cp-touch');
  const roomsOn = new URLSearchParams(location.search).get('rooms') !== '0';
  const visited = new Set<Zone>();
  let was = { study: !!rooms?.studyOpen, bed: !!rooms?.bedOpen }, hintT = 0, html = '', left = -1, toastT = 0, bumpT = 0, last = performance.now();
  const v = new THREE.Vector3();

  function opened(room: Room) {
    toast.innerHTML = CHECK + (room === 'study' ? GL.text.studyOpen : GL.text.bedOpen);
    toast.classList.add('on'); toastT = GL.toast;
    house.player.sfx.check();
    line.classList.remove('bump'); void line.offsetWidth; line.classList.add('bump');
  }
  /** 지금 보여 줄 것: 글(main · sub) · 가야 할 방(화살표) · 남은 점수 */
  function goal(): { main: string; sub: string; go: Room | null; left: number } {
    const all = g.allPts, pts = g.pts;
    const need = (k: number) => Math.max(1, Math.ceil(k * all - pts - 1e-6));
    /** k = 문이 열리는(탈출은 1 = 가득) 게이지 몫. 이미 넘었는데 아직 안 열렸으면(방 받는 중) '곧 열려요' */
    const more = (label: string, k: number, alt: string) => {
      const n = pts >= k * all - 1e-6 ? 0 : need(k);
      return { main: `${label} — ${n ? GL.text.more(n) : GL.text.soon}`, sub: alt, go: null, left: n };
    };
    if (roomsOn && rooms) {
      if (!rooms.studyOpen) return more(GL.text.study, RULES.study.open.gauge, GL.text.studyAlt);
      const esc = GL.text.escapeLeft(need(1));
      if (!visited.has('study')) return { main: GL.text.goStudy, sub: esc, go: 'study', left: -1 };
      if (!rooms.bedOpen) return more(GL.text.bed, RULES.bed.open.gauge, GL.text.bedAlt);
      if (!visited.has('bed')) return { main: GL.text.goBed, sub: esc, go: 'bed', left: -1 };
    }
    return more(GL.text.escape, 1, GL.text.escapeAlt);
  }
  function placeArrow(room: Room | null) {
    if (!room) { arrow.classList.remove('on'); return; }
    const s = house.player.state, cam = house.camera;
    v.copy(doorToward(zoneAt(s.x, s.z), room)).project(cam);
    const W = innerWidth, H = innerHeight, A = GL.arrow, y0 = A.top, y1 = H - (touch ? A.bottomTouch : A.bottom), x0 = A.edge, x1 = W - A.edge;
    const behind = v.z > 1;
    let x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
    if (behind) { x = W - x; y = H - y; } // 카메라 뒤: 거꾸로 맺힌 자리를 뒤집어 가장자리로
    const inside = !behind && x > x0 && x < x1 && y > y0 && y < y1;
    let rot = 0; // 0 = 아래를 가리킴(문 위에 떠 있음)
    if (inside) { y -= 26 + Math.sin(performance.now() / 180) * 4; } else {
      const cx = W / 2, cy = (y0 + y1) / 2, dx = x - cx, dy = y - cy || 1e-3;
      const k = Math.min(Math.abs((dx > 0 ? x1 - cx : x0 - cx) / (dx || 1e-3)), Math.abs((dy > 0 ? y1 - cy : y0 - cy) / dy));
      x = cx + dx * k; y = cy + dy * k;
      rot = Math.atan2(dy, dx) * 180 / Math.PI - 90; // 가장자리에서 문 쪽을 가리킴
    }
    arrow.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${rot.toFixed(0)}deg)`;
    arrow.classList.add('on');
  }

  function frame() {
    if (!line.isConnected) { arrow.remove(); toast.remove(); document.body.classList.remove('hg-on'); return; } // 시장으로 넘어가며 거실 화면이 치워짐
    requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    const s = house.player.state;
    visited.add(zoneAt(s.x, s.z));
    if (rooms) {
      if (rooms.studyOpen && !was.study) { visited.delete('study'); opened('study'); hintT = 0; }
      if (rooms.bedOpen && !was.bed) { visited.delete('bed'); opened('bed'); hintT = 0; }
      const go = rooms.bedOpen ? 'bed' : rooms.studyOpen ? 'study' : null; // '가 보세요' 를 hint 초 넘게 보이면 그만(다음 목표 줄로)
      if (go && !visited.has(go) && (hintT += dt) > GL.hint) visited.add(go);
      was = { study: rooms.studyOpen, bed: rooms.bedOpen };
    }
    if (toastT > 0 && (toastT -= dt) <= 0) toast.classList.remove('on');
    const off = !!house.round.over || g.maxed || house.cine || !!house.peek;
    const gl = goal();
    const h = gl.main + '|' + gl.sub;
    if (h !== html) { html = h; main.innerHTML = gl.main; sub.textContent = gl.sub; line.classList.toggle('go', !!gl.go); }
    if (gl.left >= 0 && left >= 0 && gl.left < left && bumpT <= 0) { line.classList.remove('bump'); void line.offsetWidth; line.classList.add('bump'); bumpT = GL.pulse; }
    left = gl.left; bumpT -= dt;
    line.classList.toggle('on', !off);
    const st = document.querySelector('.gs-toast.on'); // 도장 알림(오른쪽 위, 2.2초)과 겹칠 때만(폰) 잠깐 비킴
    let tuck = false;
    if (st) { const a = st.getBoundingClientRect(), b = line.getBoundingClientRect(); tuck = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }
    line.classList.toggle('tuck', tuck);
    placeArrow(off || house.player.held ? null : gl.go);
  }
  requestAnimationFrame(frame);
  return { goal, get visited() { return [...visited]; } };
}
