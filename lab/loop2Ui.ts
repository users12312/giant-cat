// 새 한 바퀴(?loop=2) 화면: 타이밍 고리(광석 둘레 + 큰 행동 단추 둘레) · 짐·곡괭이 막대(위 HUD) · 가운데 큰 알림(완벽·진화·희귀·+N).
// 계산은 lab/loop2.ts 가 하고 여기서는 그리기만. 색·글꼴은 src/ui/theme.css 변수(--gc-*). body 표시 class 는 'gc-l2on'(다른 선택자와 안 겹치게).
import * as THREE from 'three';
import { GC_ICONS } from '../src/ui/icons';
import '../src/ui/theme';

const STYLE_ID = 'gc-l2-style';
const CSS = `
body.gc-l2on .sb-strip{display:none}
.l2-hud{display:flex;flex-direction:column;gap:4px;padding:6px var(--gc-s3) 7px var(--gc-s2);border-radius:var(--gc-r-chip);min-width:206px;box-sizing:border-box}
.l2-row{display:flex;align-items:center;gap:6px;font-size:var(--gc-fs-s);white-space:nowrap;font-variant-numeric:tabular-nums}
.l2-row i{display:block;flex:none;width:24px;height:24px}
.l2-lb{flex:none;min-width:58px}
.l2-bar{flex:1;min-width:70px;height:12px;box-sizing:border-box;border:2px solid var(--gc-ink);border-radius:var(--gc-r-chip);background:var(--gc-paper-2);overflow:hidden}
.l2-bar>span{display:block;height:100%;width:0;background:var(--gc-orange);transition:width .18s ease-out}
.l2-bar.pick>span{background:var(--gc-gold)}
.l2-n{flex:none;min-width:44px;text-align:right}
.l2-hud.full .l2-bar.bag{animation:l2-full .5s ease-in-out infinite alternate;border-color:var(--gc-red)}
.l2-hud.full .l2-bar.bag>span{background:var(--gc-red)}
@keyframes l2-full{from{transform:scale(1)}to{transform:scale(1.06)}}
.l2-ring{position:fixed;left:0;top:0;width:0;height:0;z-index:var(--gc-z-tag);pointer-events:none;display:none}
.l2-ring.on{display:block}
.l2-ring i{position:absolute;left:-36px;top:-36px;width:72px;height:72px;box-sizing:border-box;border-radius:50%}
.l2-tgt{border:5px solid rgba(255,255,255,.95);box-shadow:0 0 0 2px rgba(60,40,20,.45),inset 0 0 0 2px rgba(60,40,20,.35)}
.l2-shr{border:4px solid var(--gc-gold);box-shadow:0 0 0 2px rgba(60,40,20,.4)}
.l2-ring.flash .l2-tgt{border-color:var(--gc-gold);box-shadow:0 0 18px 6px rgba(255,210,80,.8)}
.l2-grade{position:absolute;left:0;top:-70px;transform:translate(-50%,0);font:400 26px/1 var(--gc-font);color:#fff;-webkit-text-stroke:5px var(--gc-ink);paint-order:stroke fill;white-space:nowrap;opacity:0}
.l2-grade.go{animation:l2-grade .55s ease-out forwards}
.l2-grade.perfect{color:var(--gc-gold);font-size:34px}
.l2-grade.miss{color:#d8d4cc;font-size:22px}
@keyframes l2-grade{0%{opacity:0;transform:translate(-50%,8px) scale(.6)}18%{opacity:1;transform:translate(-50%,0) scale(1.15)}70%{opacity:1}100%{opacity:0;transform:translate(-50%,-22px) scale(1)}}
#act .l2-actring{position:absolute;inset:-6px;border-radius:50%;border:4px solid #fff;pointer-events:none;opacity:0;box-shadow:0 0 0 2px rgba(60,40,20,.4)}
#act.l2-ore .l2-actring{opacity:1}
.l2-ban{position:fixed;left:50%;top:30%;z-index:var(--gc-z-toast);transform:translate(-50%,-50%);text-align:center;pointer-events:none;font-family:var(--gc-font);white-space:nowrap;display:none}
.l2-ban.go{display:block;animation:l2-ban 1.9s ease-out forwards}
.l2-ban b{display:block;font-weight:400;font-size:40px;line-height:1.1;color:var(--gc-gold);-webkit-text-stroke:7px var(--gc-ink);paint-order:stroke fill}
.l2-ban small{display:block;margin-top:6px;font-size:20px;color:#fff;-webkit-text-stroke:5px var(--gc-ink);paint-order:stroke fill}
.l2-ban.rare b{background:linear-gradient(90deg,#ff6b8b,#ffb34a,#ffe45a,#6be38a,#5ac8ff,#b47cff);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:0;filter:drop-shadow(0 3px 0 var(--gc-ink)) drop-shadow(0 -2px 0 var(--gc-ink)) drop-shadow(2px 0 0 var(--gc-ink)) drop-shadow(-2px 0 0 var(--gc-ink))}
.l2-ban.cat b{font-size:46px}
@keyframes l2-ban{0%{opacity:0;transform:translate(-50%,-50%) scale(.5)}12%{opacity:1;transform:translate(-50%,-50%) scale(1.18)}22%{transform:translate(-50%,-50%) scale(1)}78%{opacity:1}100%{opacity:0;transform:translate(-50%,-62%) scale(1)}}
.l2-big{position:fixed;left:0;top:0;z-index:var(--gc-z-toast);pointer-events:none;font:400 54px/1 var(--gc-font);color:var(--gc-gold);-webkit-text-stroke:8px var(--gc-ink);paint-order:stroke fill;white-space:nowrap;display:none}
.l2-flash{position:fixed;inset:0;z-index:var(--gc-z-tag);pointer-events:none;background:radial-gradient(circle,rgba(255,250,220,.0) 30%,rgba(255,236,170,.55));opacity:0}
.l2-flash.go{animation:l2-flash .5s ease-out}
@keyframes l2-flash{0%{opacity:1}100%{opacity:0}}
body.pc .l2-ban{top:34%}
body.pc .l2-ring i{left:-50px;top:-50px;width:100px;height:100px}
body.pc .l2-grade{top:-92px}
@media (prefers-reduced-motion:reduce){.l2-ban.go,.l2-grade.go,.l2-hud.full .l2-bar.bag{animation:none;opacity:1}}
.clean .l2-hud,.clean .l2-ring,.clean .l2-ban,.clean .l2-big{display:none!important}
`;

export type Grade = 'perfect' | 'good' | 'miss' | 'hold';
const GRADE_TEXT: Record<Grade, string> = { perfect: '완벽!', good: '좋아', miss: '빗나감', hold: '' };

export interface L2Ui {
  /** 박자 고리: k = 0(막 시작, 큼) → 1(과녁에 닿음). at = 광석 화면 자리(없으면 숨김) */
  ring(k: number, at: { x: number; y: number } | null, onAct: boolean): void;
  grade(g: Grade, combo: number): void;
  hud(bag: number, bagMax: number, pick: number, pickFrac: number, toNext: number | null): void;
  banner(text: string, sub?: string, tone?: 'rare' | 'cat' | ''): void;
  /** 먹일 때 큰 '+N' (화면 자리 x,y 에서 위로) */
  big(text: string, x: number, y: number): void;
  flash(): void;
  update(dt: number): void;
}

export function createL2Ui(ui: HTMLElement, hud: HTMLElement, act: HTMLElement): L2Ui {
  if (!document.getElementById(STYLE_ID)) { const s = document.createElement('style'); s.id = STYLE_ID; s.textContent = CSS; document.head.appendChild(s); }
  document.body.classList.add('gc-l2on');
  const mk = (tag: string, cls: string, parent: HTMLElement, html = '') => { const e = document.createElement(tag); e.className = cls; if (html) e.innerHTML = html; parent.appendChild(e); return e; };
  // 위 HUD: 짐·곡괭이 두 줄(지갑 줄 자리)
  const box = mk('div', 'l2-hud gc-panel', hud);
  const row = (icon: string, cls: string) => {
    const r = mk('div', 'l2-row', box, `<i>${icon}</i>`);
    const lb = mk('span', 'l2-lb', r), bar = mk('div', `l2-bar ${cls}`, r), fill = mk('span', '', bar), n = mk('b', 'l2-n', r);
    return { lb, fill, n };
  };
  const rBag = row(GC_ICONS.churu, 'bag'), rPick = row(GC_ICONS.pickaxe, 'pick');
  rBag.lb.textContent = '츄르 짐';
  // 고리(광석 둘레)
  const ringEl = mk('div', 'l2-ring', ui), tgt = mk('i', 'l2-tgt', ringEl), shr = mk('i', 'l2-shr', ringEl), gradeEl = mk('b', 'l2-grade', ringEl);
  void tgt;
  const actRing = mk('i', 'l2-actring', act);
  const ban = mk('div', 'l2-ban', ui), banB = mk('b', '', ban), banS = mk('small', '', ban);
  const bigEl = mk('div', 'l2-big', ui);
  const flashEl = mk('div', 'l2-flash', ui);
  let last = '', bigT = -1, bigX = 0, bigY = 0, flashOn = 0;
  const restart = (e: HTMLElement, cls: string) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };
  return {
    ring(k, at, onAct) {
      const s = 1 + (1 - k) * 1.5, s2 = 1 + (1 - k) * 0.9;
      if (!actRing.isConnected) act.appendChild(actRing); // 큰 단추(actButton)가 안을 새로 그린 뒤에 붙인다
      ringEl.classList.toggle('on', !!at);
      act.classList.toggle('l2-ore', onAct);
      ringEl.classList.toggle('flash', k > 0.93 || k < 0.04);
      if (at) { ringEl.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px)`; shr.style.transform = `scale(${s.toFixed(3)})`; shr.style.opacity = String(0.35 + 0.65 * k); }
      if (onAct) { actRing.style.transform = `scale(${s2.toFixed(3)})`; actRing.style.borderColor = k > 0.9 || k < 0.04 ? 'var(--gc-gold)' : '#fff'; }
    },
    grade(g, combo) {
      if (g === 'hold') return;
      gradeEl.textContent = GRADE_TEXT[g] + (g === 'perfect' && combo > 1.001 ? ` ×${combo.toFixed(2).replace(/0$/, '')}` : '');
      gradeEl.className = `l2-grade ${g}`;
      restart(gradeEl, 'go');
    },
    hud(bag, bagMax, pick, pickFrac, toNext) {
      const key = `${bag}|${bagMax}|${pick}|${pickFrac.toFixed(3)}|${toNext}`;
      if (!box.isConnected) hud.appendChild(box); // 정보 상자(statusBar)가 #hud 를 새로 그린 뒤에 붙인다
      if (key === last) return;
      last = key;
      rBag.fill.style.width = `${Math.min(100, (bag / Math.max(1, bagMax)) * 100).toFixed(1)}%`;
      rBag.n.textContent = `${bag}/${bagMax}`;
      box.classList.toggle('full', bag >= bagMax);
      rPick.lb.textContent = `곡괭이 ${pick}`;
      rPick.fill.style.width = `${(Math.min(1, pickFrac) * 100).toFixed(1)}%`;
      rPick.n.textContent = toNext === null ? '최고' : `${toNext}`;
      rPick.n.title = toNext === null ? '' : `다음 단계까지 ${toNext}`;
    },
    banner(text, sub = '', tone = '') {
      banB.textContent = text; banS.textContent = sub; banS.style.display = sub ? '' : 'none';
      ban.className = `l2-ban ${tone}`;
      restart(ban, 'go');
    },
    big(text, x, y) { bigEl.textContent = text; bigT = 0; bigX = x; bigY = y; },
    flash() { restart(flashEl, 'go'); flashOn = 1; },
    update(dt) {
      if (flashOn) flashOn = 0;
      if (bigT < 0) return;
      bigT += dt / 1.3;
      if (bigT >= 1) { bigT = -1; bigEl.style.display = 'none'; return; }
      const pop = bigT < 0.12 ? 0.5 + (bigT / 0.12) * 0.8 : bigT < 0.22 ? 1.3 - ((bigT - 0.12) / 0.1) * 0.3 : 1;
      bigEl.style.display = 'block';
      bigEl.style.opacity = String(bigT < 0.7 ? 1 : 1 - (bigT - 0.7) / 0.3);
      bigEl.style.transform = `translate(${bigX.toFixed(1)}px,${(bigY - bigT * 60).toFixed(1)}px) translate(-50%,-100%) scale(${pop.toFixed(3)})`;
    },
  };
}

/** 세계 자리 → 화면 자리(카메라 뒤면 null) */
const _v = new THREE.Vector3();
export function toScreen(p: THREE.Vector3, camera: THREE.Camera): { x: number; y: number } | null {
  _v.copy(p).project(camera);
  if (_v.z > 1 || _v.z < -1) return null;
  return { x: (_v.x * 0.5 + 0.5) * innerWidth, y: (-_v.y * 0.5 + 0.5) * innerHeight };
}
