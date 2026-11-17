// 옷장 화면 모양(closet.ts 가 한 번 넣음). 이름 앞머리 cl-(다른 화면 선택자와 안 겹치게). 색·글꼴은 theme.css 변수만.
// 폰(세로): 위 털실·닫기 → 가운데 미리보기 → 칸 고르기 → 카드 3열 → 아래 큰 단추. PC(가로 900 이상): 왼쪽 미리보기, 오른쪽 판.
export const CLOSET_CSS = `
.cl{position:fixed;inset:0;z-index:var(--gc-z-modal);display:flex;flex-direction:column;font-family:var(--gc-font);color:var(--gc-ink);
 background:radial-gradient(ellipse at 50% 30%,#fff9ec 0%,#fbe9cc 55%,#f1d3a6 100%);user-select:none;-webkit-user-select:none;touch-action:manipulation;
 animation:cl-in .3s var(--gc-ease-pop);overflow:hidden}
.cl.out{animation:cl-out .15s ease-in forwards}
.cl::before{content:'';position:absolute;inset:0;pointer-events:none;opacity:.5;
 background-image:radial-gradient(circle,rgba(240,138,60,.16) 3px,transparent 3.5px);background-size:34px 34px}
.cl-top{position:relative;display:flex;align-items:center;gap:10px;padding:calc(12px + env(safe-area-inset-top)) 14px 6px}
.cl-title{font-size:30px;line-height:1;flex:1;letter-spacing:.5px}
.cl-yarn{display:flex;align-items:center;gap:6px;height:44px;padding:0 16px 0 8px;border-radius:999px;background:var(--gc-paper);box-shadow:var(--gc-sh-panel);font-size:24px}
.cl-yarn b{font-weight:400;min-width:1.5em;text-align:right;display:inline-block}
.cl-yarn b.bump{animation:cl-bump .35s var(--gc-ease-pop)}
.cl-x{width:48px;height:48px;border:0;border-radius:50%;background:var(--gc-paper);box-shadow:var(--gc-sh-panel);font:400 26px var(--gc-font);color:var(--gc-ink);cursor:pointer;transition:transform .16s var(--gc-ease-pop)}
.cl-x:active{transform:scale(.9);transition-duration:.05s}
.cl-body{position:relative;flex:1;display:flex;flex-direction:column;min-height:0}
.cl-stage{position:relative;flex:1 1 40%;min-height:220px}
.cl-name{z-index:1;position:absolute;left:0;right:0;bottom:6px;display:flex;justify-content:center;align-items:center;gap:6px;font-size:20px;pointer-events:none}
.cl-name>span:first-child{background:var(--gc-paper);border-radius:999px;padding:3px 12px;box-shadow:0 3px 0 rgba(74,42,20,.2)}
.cl-hint{z-index:1;position:absolute;top:6px;left:0;right:0;text-align:center;font-size:14px;color:var(--gc-ink-sub);pointer-events:none}
.cl-panel{position:relative;flex:0 0 auto;background:var(--gc-paper);border-radius:30px 30px 0 0;box-shadow:0 -6px 0 rgba(74,42,20,.12);
 padding:14px 14px calc(14px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:12px}
.cl-tabs{display:flex;gap:8px;background:var(--gc-paper-2);border-radius:999px;padding:5px}
.cl-tab{flex:1;min-width:0;height:44px;border:0;border-radius:999px;background:transparent;font:400 19px var(--gc-font);color:var(--gc-ink-sub);cursor:pointer;
 display:flex;align-items:center;justify-content:center;gap:4px;transition:background .2s,color .2s,transform .16s var(--gc-ease-pop)}
.cl-tab.on{background:var(--gc-paper);color:var(--gc-ink);box-shadow:0 3px 0 rgba(74,42,20,.2)}
.cl-tab:active{transform:scale(.94)}
.cl-tab i{font-style:normal;font-size:13px;background:var(--gc-gold);border-radius:999px;padding:0 6px;color:var(--gc-ink)}
.cl-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.cl-card{position:relative;border:0;border-radius:22px;background:#fff;padding:8px 4px 8px;display:flex;flex-direction:column;align-items:center;gap:2px;
 box-shadow:0 4px 0 var(--gc-paper-lip);font:400 15px var(--gc-font);color:var(--gc-ink);cursor:pointer;min-height:112px;
 transition:transform .22s var(--gc-ease-pop),box-shadow .2s;animation:cl-card .32s var(--gc-ease-pop) both}
.cl-card svg{width:52px;height:52px;transition:transform .25s var(--gc-ease-pop)}
.cl-card img.th{width:64px;height:64px;margin:-6px 0 -4px;object-fit:contain;transition:transform .25s var(--gc-ease-pop);filter:drop-shadow(0 3px 2px rgba(74,42,20,.18))}
.cl-card.sel img.th{transform:rotate(-6deg) scale(1.1)}
.cl-card.lock img.th{filter:grayscale(.85) opacity(.55)}
.cl-card .nm{font-size:16px;line-height:1.1;text-align:center;word-break:keep-all}
.cl-card .hw{font-size:14px;color:var(--gc-ink-sub);display:flex;align-items:center;gap:2px}
.cl-card .hw svg{width:18px;height:18px}
.cl-card:active{transform:scale(.92);transition-duration:.05s}
.cl-card.sel{transform:scale(1.06);box-shadow:0 0 0 4px var(--gc-gold),0 6px 0 var(--gc-gold-lip)}
.cl-card.sel svg{transform:rotate(-8deg) scale(1.08)}
.cl-card.lock{background:#f6eee2}
.cl-card.buy .hw{color:var(--gc-ink);background:#ffe8a8;border-radius:999px;padding:0 8px 0 3px}
.cl-card.lock svg{filter:grayscale(.85) opacity(.55)}
.cl-card.lock .hw{color:var(--gc-off-ink)}
.cl-card .tag{position:absolute;top:-7px;right:-4px;font-size:13px;padding:1px 8px;border-radius:999px;background:var(--gc-ok-fill);color:#fff;box-shadow:0 2px 0 var(--gc-ok)}
.cl-card .tag.new{background:var(--gc-danger);box-shadow:0 2px 0 #8e2a1e;animation:cl-new 1s ease-in-out infinite}
.cl-card .lk{position:absolute;top:6px;left:8px;width:20px;height:20px}
.cl-card.none svg{width:44px;height:52px}
.cl-bar{display:flex;align-items:center;gap:10px}
.cl-go{flex:1;height:64px;border:0;border-radius:22px;background:radial-gradient(circle at 50% 30%,#ffe08a,var(--gc-gold) 70%);box-shadow:0 6px 0 var(--gc-gold-lip);
 font:400 24px var(--gc-font);color:var(--gc-ink);cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;transition:transform .16s var(--gc-ease-pop),filter .2s}
.cl-go:active{transform:scale(.94);transition-duration:.05s}
.cl-go.off{background:var(--gc-off);box-shadow:0 6px 0 var(--gc-off-lip);color:var(--gc-off-ink);cursor:default}
.cl-go.on{background:var(--gc-paper-2);box-shadow:0 6px 0 var(--gc-paper-lip)}
.cl-go svg{width:30px;height:30px}
.cl-info{font-size:15px;color:var(--gc-ink-sub);min-height:20px;text-align:center;word-break:keep-all;margin-top:-4px}
.cl-info b{font-weight:400;color:var(--gc-ink)}
.cl-pop{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);font-size:44px;color:var(--gc-gold);-webkit-text-stroke:8px var(--gc-ink);paint-order:stroke fill;
 text-shadow:0 6px 0 rgba(74,42,20,.3);pointer-events:none;animation:cl-popw 1.1s var(--gc-ease-pop) forwards;white-space:nowrap}
@media (min-width:900px) and (min-aspect-ratio:1/1){
 .cl-top{padding:22px 40px 8px}
 .cl-title{font-size:40px}
 .cl-body{flex-direction:row;padding:0 40px 32px;gap:28px}
 .cl-stage{flex:1 1 55%;min-height:0}
 .cl-panel{flex:0 0 min(480px,36vw);border-radius:32px;box-shadow:var(--gc-sh-panel);padding:22px;gap:16px;align-self:center;max-height:100%;overflow:auto}
 .cl-grid{grid-template-columns:repeat(3,1fr);gap:14px}
 .cl-card{min-height:136px;font-size:17px}
 .cl-card svg{width:66px;height:66px}
 .cl-card img.th{width:80px;height:80px}
 .cl-card .nm{font-size:18px}
 .cl-tab{height:52px;font-size:21px}
 .cl-go{height:72px;font-size:27px}
 .cl-name{font-size:24px;bottom:18px}
 .cl-hint{font-size:16px;top:10px}
}
body.pc .cl-top,body.pc .cl-panel,body.pc .cl-name,body.pc .cl-hint{zoom:var(--gc-zoom,1)}
@keyframes cl-in{0%{opacity:0;transform:scale(1.04)}100%{opacity:1;transform:none}}
@keyframes cl-out{to{opacity:0;transform:scale(.98)}}
@keyframes cl-card{0%{opacity:0;transform:translateY(10px) scale(.85)}100%{opacity:1}}
@keyframes cl-bump{40%{transform:scale(1.35)}}
@keyframes cl-new{50%{transform:scale(1.12) rotate(4deg)}}
@keyframes cl-popw{0%{opacity:0;transform:translate(-50%,-30%) scale(.4)}25%{opacity:1;transform:translate(-50%,-50%) scale(1.12)}40%{transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-70%) scale(1)}}
@media (prefers-reduced-motion:reduce){.cl,.cl-card,.cl-pop{animation-duration:.01s}}
`;
