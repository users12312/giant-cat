# 점검: PC 사용성 · 조작감 (2026-11-10, 코드 읽기만 함)

- 사이트를 켜 보지 못하고 코드만 따라가며 찾았다. 확실하지 않은 것은 **(의심)** 이라고 적었다. 줄 번호는 오늘 파일 기준.
- **먼저 알 것**: `src/core/input.ts`·`camera.ts`·`keys.ts`, `src/miner/controller.ts`, `src/ui/hud.ts` 는 옛 v0(`src/main.ts`)용이다. `main.ts` 를 부르는 html 이 없어서(`vite.config.ts` 입력: index·game·credits·lab) **실제 게임에서는 안 쓰인다.** 진짜 입력·카메라는 `lab/mapLab.ts`·`lab/mapCamera.ts` 에 있다. 옛 파일에는 좋은 처리(창 벗어나면 키 떼기, 키 반복 무시, 오른쪽 클릭 막기, 몸 부드럽게 돌리기)가 있는데 새 코드로 안 옮겨졌다. 아래에서 "옛 코드에 있음"이라고 적은 것이 그것이다.

## 가장 효과 큰 것 12개

| 순위 | 대상 | 파일:줄 | 지금 어떻고 왜 불편한가 | 어떻게 바꿀까 | 난이도 |
|---|---|---|---|---|---|
| 1 | 공통 | lab/mapLab.ts:233-239 | 곡괭이가 광석에 닿아도 소리·진동이 없다. 광석이 0.08초 찌그러지는 것뿐이라 "캔 맛"이 없다. `sfx.pickaxeHit`·`oreBreak`·`coin` 은 만들어져 있는데 게임에서 한 번도 안 부른다 | 내려치는 순간 `pickaxeHit(종류)`, 깨질 때 `oreBreak`+`coin`, 폰은 `navigator.vibrate?.(12)` | 쉬움 |
| 2 | 공통 | lab/mapLab.ts:226-233 | 캘 때 광부가 광석 쪽으로 몸을 안 돌린다. 마지막으로 걷던 방향으로 허공을 친다 | 휘두르기 전에 `near.pos` 쪽으로 몸 돌리기 | 쉬움 |
| 3 | 공통 | lab/mapLab.ts:270-271 | 이동이 0→11m/초로 바로 붙고, 몸 방향이 한 프레임에 확 돈다(뒤로 돌면 180도가 순간에). 뚝뚝 끊겨 보인다 | 가속 0.06초·감속 0.05초, 몸 돌리기 `1-exp(-16·dt)` | 쉬움 |
| 4 | PC | lab/mapLab.ts:176-177 | 창을 벗어나면(Alt+Tab, 알림 창) 누르던 W 가 "눌린 채" 남아 혼자 계속 걷는다. `blur` 처리가 없다 | `blur`·`visibilitychange` 에 `keys.clear()` | 쉬움 |
| 5 | PC | lab/mapLab.ts:176 | F 를 누르고 있으면 운영체제 키 반복으로 `act()` 가 초당 약 30번 불린다. 캐기는 첫 타 뒤 0.5초 멈췄다 이어져 리듬이 끊기고, 가게·조공 앞에서는 '전부 사기'가 연달아 불린다. 온라인에서는 `buy` 를 계속 보내 도배 한도에 걸린다(아래 A2) | 키 반복 무시 + 루프에서 "누르고 있으면 계속 캐기"(광석만) | 쉬움 |
| 6 | 폰 | lab/mapLab.ts:217 | 큰 행동 단추는 누를 때 1번만 친다. 광석 하나에 2~3번, 계속 엄지로 톡톡 쳐야 한다 | 단추를 꾹 누르고 있는 동안 계속 캐기 | 쉬움 |
| 7 | PC | lab/mapLab.ts:212 | 마우스를 짧게 클릭하면 어디를 눌렀든 행동한다. 가게 앞에서 시점을 조금 돌리려 클릭하면 츄르를 **전부** 사고, 냥님 앞이면 **전부** 바친다 | 클릭 행동은 광석 앞에서만. 가게·조공은 카드 단추로 | 쉬움 |
| 8 | PC | lab/mapLab.ts:191-214 | 캔버스 오른쪽 클릭에 브라우저 메뉴가 뜬다. 끌다가 마우스가 아래 감정 줄·카드 위로 가면 시점 돌리기가 끊긴다(포인터 붙잡기 없음) | `contextmenu` 막기 + `setPointerCapture` | 쉬움 |
| 9 | 폰 | src/ui/actionPanel.ts:51 | 가게·조공 카드가 화면 왼쪽 아래(조이스틱 엄지 자리)를 덮는다. 카드 위에서는 조이스틱이 안 생겨서, 가게 앞에서 떠나려면 엄지를 카드 위쪽으로 옮겨야 한다 | 폰에서 카드 몸통은 터치를 통과시키고 단추만 받기 | 쉬움 |
| 10 | 공통 | shared/rules.ts:83, 90 | 걷기 11m/초인데 광석 캐기 거리는 1.6m. 0.15초면 지나쳐서 광석 앞에 딱 서기가 어렵다(PC 키는 아날로그가 아니라 더 그렇다) | `ore.reach` 2.2 로(서버도 같은 값을 씀), 또는 광석 3m 안에서 F 누르면 저절로 다가가기 | 보통 |
| 11 | 공통 | src/ui/roundBar.ts:24, 81 | 대기실(lobby)·대기(wait) 내내 큰 안내 판이 화면 가운데 위(34%)를 덮는다. 대기실은 시간 제한이 없어서 계속 가린다 | 큰 판은 3·2·1·결과에만, 대기실 글은 오른쪽 위 작은 판에 | 쉬움 |
| 12 | PC | src/ui/roundBar.ts:56, lab/mapLab.ts:176 | Ctrl 조합을 안 거른다. '준비!' 단추가 보일 때 **Ctrl+R(새로고침)이 막히고** 준비가 눌린다. Ctrl+F(찾기)도 막히고 행동이 된다 | 두 곳 모두 `ctrlKey·metaKey·altKey` 면 무시 | 쉬움 |

## 지금 키 · 마우스 · 터치 조작 전체 표 (빈 칸 = 고칠 곳)

| 행동 | PC 키·마우스 | 폰 | 코드 |
|---|---|---|---|
| 걷기 | WASD·방향키 | 왼쪽 절반 아무 데나 대면 떠 있는 조이스틱 | mapLab.ts:258-262, 193 |
| 달리기 | Shift 누르는 동안 | '달리기' 켜기/끄기 단추 | mapRun.ts:48-57 |
| 시점 좌우 | 마우스 끌기(왼쪽·오른쪽 단추 둘 다), Q·E | 오른쪽 절반 끌기 | mapLab.ts:208, 374-375 |
| 시점 위아래 | **없음** | **없음** | mapCamera.ts:37 (높이 고정 dist×0.32) |
| 확대·축소 | 휠 | 두 손가락(조이스틱 손가락 빼고) | mapLab.ts:215, 202-205 |
| 내 뒤로 시점 되돌리기 | **없음** | **없음** | |
| 캐기 | F·Space·짧은 클릭·'F 캐기' 칩. 누르고 있기는 키 반복에 기댐 | 큰 단추 한 번에 1타. **꾹 누르기 없음** | mapLab.ts:176, 212, 217, 220 |
| 츄르 사기 | F=전부 · Z=1개 · X=5개 · 카드 클릭 | 카드 단추 · 큰 단추=전부 | mapPanel.ts:80-81, actionPanel.ts:187 |
| 바치기 | F=전부 · Z=1개 · X=10개 | 카드 단추 · 큰 단추=전부 | mapPanel.ts:136, mapLab.ts:241 |
| 옷 갈아입기 | F=정장 · Z=광부복(옷장 앞) | 카드 단추 · 큰 단추=정장 | mapPanel.ts:123 |
| 곡괭이 올리기 | F | 카드 단추 · 큰 단추 | mapLab.ts:242 |
| 털 줍기 | 저절로 | 저절로 | mapLab.ts:305 |
| 감정 | 숫자 1~8(숫자패드 포함) · 아래 가운데 줄 클릭 | 😊 단추 → 부채꼴 8개 | emotePicker.ts:123-127 |
| 준비 / 쉬기 | R · 단추 클릭 | 단추 | roundBar.ts:55-56 |
| 명예의 전당 열기 | 🏆 클릭만(**키 없음**) | 🏆 | hall.ts:209 |
| 명예의 전당 닫기 | Esc · ✕ · 닫기 · 바깥 클릭 | ✕ · 닫기 · 바깥 | hall.ts:210-218 |
| 냥님 카드 접기 | 클릭만 | 누르기 | statusBar.ts:136 |
| 안내 건너뛰기 | 클릭만 | 누르기 | mapGuide.ts:139 |
| 소리 끄기 | **없음** | **없음** | sfx.ts 에 `toggleMute` 있음, 게임에서 안 씀 |

## A. PC 키보드

**A1. 창을 벗어나면 키가 눌린 채 남음** (mapLab.ts:175-177)
```ts
const keys = new Set<string>();
addEventListener('keydown', (e) => { keys.add(e.code); if (e.code === 'KeyF' || e.code === 'Space') { e.preventDefault(); act(); } });
addEventListener('keyup', (e) => keys.delete(e.code));
```
- W 를 누른 채 Alt+Tab 하면 keyup 이 안 와서 돌아와도 계속 걷는다. Q·E 도 같아서 시점이 계속 돈다. Shift 는 mapRun.ts:55 가 이미 처리한다(좋음).
- 바꿀 것: `addEventListener('blur', () => keys.clear())`, `document.addEventListener('visibilitychange', () => { if (document.hidden) keys.clear(); })`. 옛 코드 keys.ts:28 에 같은 처리가 있다.

**A2. F 누르고 있기 = 키 반복 연타** (mapLab.ts:176, mapOnline.ts:306, server/src/roomCheck.ts:82, 85)
- `e.repeat` 를 안 걸러서 누르고 있으면 약 0.5초 뒤부터 초당 약 30번 `act()`. 캐기는 `swingCd` 가 막아 주지만 첫 타 뒤 0.5초 공백이 생긴다.
- 가게 앞: 혼자 모드는 '광석이 모자라요' 알림이 계속 늘어난다. 온라인은 `buy` 가 동전 확인 없이 매번 서버로 간다(`net.send({ t: 'buy', ... })`). 서버 물통은 초당 20개·최대 40개이고, 넘친 횟수(`strikes`)는 줄어들지 않고 쌓이다 60 을 넘으면 연결을 끊는다. 계산상 가게 앞에서 F 를 약 10초 누르고 있으면 끊긴다. 곡괭이 상점(`upgrade`)도 같다. 조공은 서버가 0.8초 간격으로 거절해 '잠깐만요' 알림이 반복된다.
- 바꿀 것: keydown 에서 `if (e.repeat) return;` 을 F·Space 행동에만 건다. 루프(이동 계산 근처)에 `if ((keys.has('KeyF') || keys.has('Space')) && near?.kind === 'ore') act();` 를 넣어 광석만 누르고 있으면 계속 캐게 한다. 온라인 `buy`·`upgrade` 는 0.3초에 한 번만 보내기(숫자는 rules.ts `ui` 에).
- 함께 볼 것: 서버 `strikes` 가 줄지 않는 것은 사람이 오래 접속하면 작은 넘침도 쌓인다는 뜻이다. 몇 분마다 0 으로 돌리는 것을 따로 검토(서버 쪽 결정).

**A3. Ctrl·Alt 조합을 안 거름** (roundBar.ts:56, mapLab.ts:176)
```ts
addEventListener('keydown', (e) => { if (e.code === 'KeyR' && !e.repeat && btn.classList.contains('on') && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); btn.click(); } });
```
- 준비 단추가 보이는 동안(대기실·대기·결과·다음 판) Ctrl+R 새로고침이 막히고 준비가 바뀐다. mapLab 은 Ctrl+F(찾기)를 막고 행동하며, Ctrl+D·Ctrl+S 는 D·S 를 `keys` 에 넣은 뒤 대화창이 떠서 keyup 을 놓쳐 계속 걷는다(A1 과 겹침).
- 바꿀 것: 두 곳 맨 앞에 `if (e.ctrlKey || e.metaKey || e.altKey) return;`. emotePicker.ts:124, actionPanel.ts:188 은 이미 이렇게 한다.

**A4. 키 안내가 모자라고 너무 작음** (game.html:15, 41)
```html
#help { position: fixed; left: 10px; bottom: 10px; font: 400 11px var(--gc-font-small); color: var(--gc-wood-soft); }
<span class="h-pc">걷기 WASD · 달리기 Shift · 둘러보기 마우스 끌기 · 행동 클릭 또는 F · 확대 휠 · 감정 1~8</span>
```
- Q·E(시점), R(준비)이 빠졌다. 11px 연갈색 글자가 바탕 없이 3D 위에 있어 낮 장면에서 잘 안 읽힐 것이다(의심).
- 바꿀 것: 글을 "걷기 WASD · 달리기 Shift · 시점 끌기/Q·E · 확대 휠 · 행동 F · 준비 R · 감정 1~8" 로, `font-size:13px; padding:4px 10px; background: color-mix(in srgb, var(--gc-cream) 85%, transparent); border-radius: var(--gc-r-chip)`. 처음 30초 뒤 반투명(opacity .6)으로.

**A5. Esc**: 명예의 전당만 닫힌다(hall.ts:214-218). PC 에서 열고 닫는 창은 지금 이것뿐이라 문제는 작다. 행동 카드는 자리를 벗어나면 저절로 내려가는 방식이다.
**A6. 한글 입력 상태**: 모두 `e.code`(물리 키 자리)로 받아서 한글 모드에서도 WASD·F·1~8·R 이 동작할 것이다. Shift 만 `e.key`(mapRun.ts:53)인데 Shift 는 한글 모드에서도 같다. 실제 한글 모드로 한 번 눌러 확인 필요(의심).
**A7. 입력 칸**: 지금 게임 화면에 글 쓰는 칸이 없어서 문제없다. 나중에 생기면 mapLab.ts:176 에 옛 keys.ts:12 같은 "입력 칸이면 무시"를 넣어야 한다.

## B. PC 마우스

**B1. 짧은 클릭 = 그 자리 기본 행동(전부)** (mapLab.ts:211-212)
```ts
if (click && e.pointerId === click.id) { const ok = e.type === 'pointerup' && performance.now() - click.t < 350; click = null; if (ok) act(); }
```
- 6px·0.35초 안의 클릭이면 무조건 `act()`. 가게·조공·옷장 앞에서 창을 누르기만 해도 전부 사기·전부 바치기·정장 입기가 된다.
- 바꿀 것: `if (ok && near?.kind === 'ore') act();`. 가게 등은 카드 단추(마우스)와 F 로 충분하다.

**B2. 오른쪽 클릭 메뉴 · 끌기 끊김 · 커서** (mapLab.ts:191-214)
- 캔버스에 `contextmenu` 막기가 없다(옛 input.ts:132 에는 있음). 오른쪽 단추로 끌어도 시점이 돌아가는데(207줄은 `buttons === 0` 만 거름), 놓으면 메뉴가 뜬다.
- `setPointerCapture` 가 없어서(옛 input.ts:71 에는 있음) 끌다가 마우스가 감정 줄·카드·🏆 위로 지나가면 `pointermove` 가 캔버스로 안 와서 돌기가 멈춘다.
- 커서 모양 지정이 없다. 바꿀 것: `canvas.addEventListener('contextmenu', e => e.preventDefault())`, pointerdown 에서 `canvas.setPointerCapture(e.pointerId)`, CSS `body.pc #c{cursor:grab} body.pc.dragging #c{cursor:grabbing}`(끌기 시작할 때 body 에 dragging).

**B3. 휠** (mapLab.ts:215)
```ts
addEventListener('wheel', (e) => { zoom = THREE.MathUtils.clamp(zoom * (1 + e.deltaY * 0.001), ZMIN, ZMAX); }, { passive: true });
```
- 창 전체에서 들어서 명예의 전당 목록을 휠로 내릴 때 뒤 카메라도 확대된다(행동 카드는 actionPanel.ts:110 에서 막음, hall.ts 는 안 막음).
- Ctrl+휠(브라우저 확대)에도 카메라가 같이 움직인다.
- 줄 단위 휠(`deltaMode` 1, 일부 Firefox·마우스 설정)은 deltaY 가 3 정도라 한 칸에 0.3% 만 움직인다(의심). `1 + deltaY×0.001` 은 큰 값(-1000 이하)에서 음수가 된다.
- 바꿀 것: `if (e.ctrlKey) return; const d = e.deltaY * (e.deltaMode === 1 ? 33 : 1); zoom = clamp(zoom * Math.exp(d * 0.0012), ...)`. hall.ts 의 `dim` 에 `wheel` stopPropagation.

**B4. 위아래 시점 없음** (mapCamera.ts:37): 높이가 `dist*0.32` 로 고정이라 세로 끌기는 무시된다. 냥님이 커지면 올려다보고 싶어도 못 한다(거대 단계는 mapGiantCam 이 맡음). 바꿀 것: 세로 끌기로 높이 비율 0.15~0.6 사이 조절(`k -= dy*0.002`), 숫자는 rules.ts `camera` 에.
**B5. 단추 hover·포커스**: `.gc-btn` 은 `:active` 만 있고 hover 가 없다(theme.css:69). PC 감정 줄만 hover 가 있다(emotePicker.ts:42). 바꿀 것: `@media (hover:hover){.gc-btn:hover:not(.off){filter:brightness(1.06)}}`, `.gc-btn:focus-visible{outline:3px solid var(--gc-gold);outline-offset:2px}`.
**B6. 포인터 잠금**: 안 쓴다. 이 게임은 카드·감정 줄을 마우스로 누르므로 안 쓰는 게 맞다.
**B7. 클릭 영역**: 감정 38×42, 카드 단추 높이 46, 🏆 44, ✕ 44 로 PC 에 충분하다.

## C. PC 화면 배치

**C1. 대기실 큰 판이 가운데를 가림** (roundBar.ts:24, 81)
```ts
.rb-big{position:fixed;left:50%;top:34%;transform:translate(-50%,-50%);z-index:6; ...}
const showBig = ph === 'count' || ph === 'result' || ph === 'next' || ph === 'wait' || ph === 'lobby';
```
- 대기실은 시간 제한이 없어서, 혼자 들어오면 준비를 누를 때까지 판이 화면 한가운데에 있다. 준비 단추(31줄, top 62%)까지 더해 가운데 3D 가 위아래로 막힌다(폰도 같음).
- 바꿀 것: `showBig` 에서 `lobby`·`wait` 를 빼고, 그 글은 오른쪽 위 `.rb` 판 `sub` 한 줄로("준비한 사람 N명 · R 로 준비"). 준비 단추는 PC 에서 `top:auto; bottom:140px`(감정 줄·카드 위).

**C2. 고정 px 라 큰 화면에서 작음** (theme.css 전체, statusBar.ts:69 등): 1600×900 에서는 알맞지만 2560×1440 이면 정보 상자 240px·카드 420px·글자 13~18px 그대로라 작아진다(의심, 화면 확인 필요). 바꿀 것: PC 일 때 `s = clamp(1, innerHeight/900, 1.4)` 를 CSS 변수로 두고 주요 글자·폭에 곱하기. `zoom` 으로 한 번에 키우는 방법은 emotePicker·hall 의 `getBoundingClientRect` 자리 계산과 어긋날 수 있어 화면 확인이 꼭 필요하다(보통).
**C3. 창 크기 바꾸기**: 캔버스·시야각(mapLab.ts:79)·감정·🏆 자리는 따라간다(좋음). 다른 모니터로 창을 옮기면 픽셀 비율이 안 바뀐다(58줄은 처음 한 번만). `resize()` 안에서 `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))` 도 부르기(의심, 작음).
**C4. 폰 위쪽 줄 겹침(의심)**: 폰 칩 줄(statusBar.ts:40, 화면 폭 거의 다)과 온라인 판 표시(roundBar.ts `.rb` 오른쪽 위 124px)가 같은 높이다. 광석 숫자가 세 자리 넘으면 겹칠 수 있다. 390×844 온라인 화면으로 확인.
**C5. 아주 넓은 화면·좁은 창**: 카드 폭 `min(420px, 100% - 24px)`, 안내 말풍선 1100px 이하 처리(mapGuide.ts:37)가 있어 큰 문제는 못 찾았다.

## D. 조작감 (폰·PC 공통)

**D1. 가속·감속 없음, 몸 방향 순간 회전** (mapLab.ts:270-271)
```ts
pos.x += wx * k * SPEED * dt; pos.z += wz * k * SPEED * dt;
me.root.rotation.y = Math.atan2(wx, wz);
```
- 다리 동작은 miner.ts:152 에서 부드럽게 바뀌는데 몸 위치·방향은 바로 바뀐다. 옛 controller.ts:122 는 `1 - Math.exp(-14 * dt)` 로 돌렸다.
- 바꿀 것: 속도 `v` 를 따로 두고 `v += (목표 - v) * (1 - Math.exp(-dt / (누를 때 0.06 : 뗄 때 0.05)))`, 방향 `rot += angleDiff(목표, rot) * (1 - Math.exp(-16 * dt))`. 숫자는 rules.ts `town` 에 `accelSec·stopSec·turnK`. 서버 이동 검사는 더 느려지는 쪽이라 영향 없음.

**D2. 캐기 때 광석을 안 봄** (mapLab.ts:228-233): `act()` 에 몸 돌리기가 없다. 옛 controller.ts:149 는 바위를 바라봤다. 바꿀 것: 휘두르기 전에 `me.root.rotation.y = Math.atan2(near.pos.x - pos.x, near.pos.z - pos.z)`(D1 을 하면 그 부드러운 회전의 목표로).

**D3. 타격 반응이 약함** (mapLab.ts:233-238)
```ts
me.swing(() => {
  if (online) online.hit(ore.index); else ore.hp -= power;
  ores.setScale(ore.index, 0.85);
  setTimeout(() => { if (ore.respawn <= 0) ores.setScale(ore.index, 1); }, 80);
```
- 누름 → 내려치기까지 0.162초(miner.ts:57 `HIT_K 0.6 × SWING_SEC 0.27`)는 예비 동작이라 괜찮다. 닿는 순간 반응이 찌그러짐 하나뿐이다. 소리(`createSfx` 는 mapOutfit 만 씀), 진동, 돌 조각, 화면 떨림이 없다. 깨질 때 '+N 광석'은 화면 위 가운데 알림이라 눈이 광석에서 떠나야 한다.
- 바꿀 것(새 파일 `lab/mapFeel.ts` 추천, mapLab 은 연결 몇 줄): 닿을 때 `sfx.pickaxeHit(type)` + 폰 `navigator.vibrate?.(12)` + 카메라 0.03m·0.08초 떨림(움직임 줄이기 설정이면 빼기). 깨질 때 `sfx.oreBreak(type)`·`sfx.coin()` + 광석 자리에 '+N' 떠오르기. 온라인은 깨짐을 `mined` 메시지(mapOnline.ts:221)에서 같은 함수로. 사기 `coin`, 곡괭이 `upgrade`, 털 `furPickup`.
- 온라인 고리 숫자: 광석 체력(`hp`)은 서버 답(mapOnline.ts:219)이 와야 줄어서 숫자가 한 박자 늦게 바뀐다(의심, 지연 크기에 따라). 닿는 순간 화면용으로만 미리 줄이고 서버 값이 오면 덮어쓰기.

**D4. 캐기 거리 vs 이동 속도** (rules.ts:83 `moveSpeed: 11`, :90 `reach: 1.6`): 광석 구역 지름 3.2m 를 0.3초면 지나친다. 바꿀 것: `reach` 2.2(서버 roomCheck.ts:109 가 같은 값 + 여유 1.5 를 쓰므로 함께 바뀜). 더 좋게는 F·캐기 단추를 누를 때 3m 안의 가장 가까운 광석으로 저절로 몇 걸음 다가가기(보통).

**D5. 행동 구역 경계에서 깜빡임** (mapLab.ts:297): 구역 안/밖을 반지름 하나로만 본다. 경계에 서 있으면 카드·큰 단추가 올라왔다 내려갔다 할 수 있고, 붙어 있는 광석 둘 사이에서 대상이 바뀐다. 바꿀 것: 지금 대상이면 `z.r + 0.6` 까지 유지.

**D6. 광산 안 카메라가 계단식으로 당겨짐** (src/world/mine/layout.ts:137-141)
```ts
for (let s = 1; s <= steps; s++) {
  ...
  if (inRock(x, z) || nearest(ROCK, x, z).d < margin) { ok = (s - 1) / steps; break; }
}
if (ok < 1) cam.lerpVectors(head, cam, Math.max(ok, 0.12));
```
- 18칸으로 나눠 재고 매 프레임 바로 적용해서, 벽을 따라 걸으면 카메라 거리가 1/18씩 툭툭 바뀐다(의심, 굴 안에서 걸어 보며 확인). 바꿀 것: mapLab 쪽에서 당긴 비율을 기억해 가까워질 때는 바로, 멀어질 때는 `1 - exp(-4·dt)` 로 천천히.

**D7. 카메라가 내 뒤로 안 돌아옴(선택)**: 시점은 손으로만 돈다(mapLab.ts:208, 374). 키보드만 쓰는 사람은 Q·E 를 계속 눌러야 한다. 바꿀 것(켜고 끌 수 있게): 앞으로 걷는 중이고 1.5초 넘게 끌기가 없으면 시점을 걷는 방향으로 초당 1.2 정도로 천천히 맞추기. 마을이 좁으면 안 하는 게 나을 수도 있어 사장님 확인 후.

**D8. 한 바퀴 단계 수(결정 필요)**: 캐기 → 가게 F → 옷장 F → 냥님 F. 그런데 광산에 들어가면 저절로 광부복이 되어(mapOutfit.ts:100) **매 바퀴 옷장을 다시 들러야 한다.** 8분 판에서 매번 한 정거장이 더 붙는다. 정장 규칙이 재미라면 그대로, 귀찮음이 크면 "옷장에서 한 번 입으면 광산 밖으로 나올 때 저절로 다시 정장"을 검토.

**D9. 실패 알림**: 잘 되어 있다. 회색 단추는 빨간 글로 이유("광석 3개 더")를 보이고 누르면 알림, 정장 없으면 알림 + 옷장 화살표. 온라인 거절도 쉬운 말(mapOnline.ts `NO_TEXT`). 단 A2 의 연타 알림만 고치면 된다.

## E. 폰 터치

**E1. 캐기 단추 꾹 누르기 없음** (mapLab.ts:217) `btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); act(); });`. 바꿀 것: pointerdown 에 `holdAct = true`, pointerup·pointercancel·pointerleave 에 false, 루프에서 `if (holdAct && near?.kind === 'ore') act();`(A2 와 같은 줄 공유). 가게·조공은 지금처럼 한 번.
**E2. 카드가 조이스틱 자리를 덮음** (actionPanel.ts:51) `.ap{... left:var(--gc-s3);right:128px;bottom:calc(34px + ...); pointer-events:auto;touch-action:none ...}`. 바꿀 것: `body.touch .ap{pointer-events:none} body.touch .ap-btn{pointer-events:auto}` → 카드 빈 곳을 누르면 아래 캔버스로 가서 조이스틱이 생긴다.
**E3. 큰 단추 글자가 명사** (mapWorld.ts:94, 112-116, mapLab.ts:298): 단추에 '진상품'·'곡괭이'·'옷장'·'조공'이 뜨는데 누르면 전부 사기·올리기·정장 입기·전부 바치기가 된다. 바꿀 것: 라벨을 '사기'·'올리기'·'정장'·'바치기' 로(구역 `label` 은 큰 단추에만 쓰임).
**E4. 안전 영역(노치)** (game.html:5): `viewport-fit=cover` 가 없어서 statusBar·actionPanel·hall 의 `env(safe-area-inset-*)` 가 늘 0 이다. 지금은 브라우저가 알아서 비켜 주므로 크게 깨지진 않는다(의심). 꽉 채우려면 viewport 에 `viewport-fit=cover` 를 넣고 `#act` 를 `right:calc(22px + env(safe-area-inset-right)); bottom:calc(34px + env(safe-area-inset-bottom))`, `.run-btn` 도 같이(보통, 아이폰 가로로 확인).
**E5. 오른쪽 단추 셋 간격(의심)**: 큰 단추 위 14px 에 😊(emotePicker.ts GAP 14), 그 위 12px 에 달리기(mapRun.ts:9 `bottom:206px`). 엄지로 달리기를 누르려다 감정이 열릴 수 있다. `bottom:218px` 로 간격 24px.
**E6. 폰 조작 글자** (game.html:29): map.html 은 폰에서 조작 글자를 숨기는데 game.html 은 카드가 없을 때 11px 글자를 왼쪽 아래(조이스틱 자리)에 보인다. map.html 처럼 `body.touch #help{display:none}`.
**E7. 조이스틱**: 왼쪽 절반 어디든 엄지 자리에 뜨고(mapLab.ts:193), 반지름 55px·죽은 구간 12%를 빼고 다시 0~1 로 펴서(joystick.ts:2-3, 20-22) 아날로그로 잘 동작한다. 두 손가락 돌리기는 없고 확대만 된다.

## F. 접근성 · 기본기

**F1. 12px 미만 글자**
- game.html:15 `#help` 11px(PC 키 안내)
- actionPanel.ts:71 `.ap-sub` 11px: 가격·"광석 3개 더" 같은 중요한 이유가 여기 있다 → 13px
- mapRun.ts:12 달리기 '켜짐/꺼짐' 11px, emotePicker.ts:31 폰 감정 이름 10px, :33·:45 숫자 10px → 12px
- 12px 딱 맞음(괜찮음): theme.css:88 글쇠, guideArrow.ts:54, mapGuide.ts:30, hall.ts:62·69

**F2. 움직임 줄이기 설정**: 지켜지는 곳은 theme.css:99-101(통통), roundBar.ts:37, start.css 시작 단추뿐이다. 안 지켜지는 곳: statusBar 의 '+3' 떠오름(45-46줄), 알림·말풍선 올라오기(`gc-up`), 거대 냥님 땅 흔들림(mapLab.ts:107 은 주소 `?shake=0` 만 봄). 바꿀 것: `createGiant(scene, q.get('shake') !== '0' && !matchMedia('(prefers-reduced-motion: reduce)').matches)`, theme.css 의 같은 @media 안에 `.sb-float, .gc-toast, .gd-bubble { animation: none !important; }`.
**F3. 색만으로 구분**: 거의 없다. 팀 막대는 '우리·상대' 글자, 못 누르는 단추는 회색 + 이유 글, 모자란 값은 빨강 + 숫자 같이 보인다.
**F4. 소리 끄기 단추 없음**: 효과음을 넣으면(D3) 꼭 필요하다. sfx.ts `toggleMute()` 가 이미 있고 기차 소리도 같은 저장 키를 쓴다. 🏆 옆 44px 단추 + PC `M` 키.
**F5. 안내 화살표 통통이 안 보임** (guideArrow.ts:38, 133): 매 프레임 `container.innerHTML = ''` 로 다시 만들어서 1초 통통 애니메이션이 늘 첫 장면에 머문다(의심, 눈으로 확인). 매 프레임 DOM 을 새로 만드는 것도 폰에 부담. 한 번 만들고 위치만 바꾸기.

## 잘 되어 있는 것
- PC/폰 판단(device.ts): 마지막으로 쓴 입력(키보드·마우스·터치)으로 바로 바뀌고 `?device=` 로 고정 가능.
- 키를 모두 `e.code` 로 받아 한글 입력 상태에도 강함. 감정·카드 키는 반복·Ctrl 조합을 거름.
- 단추를 누른 뒤 `blur()` 로 Space 가 그 단추를 다시 누르지 않게 함. 카드 위 휠·오른쪽 클릭을 막음.
- 행동 카드: PC 에는 글쇠(F·Z·X) 표시, 못 누르면 이유 글, 줄·단추가 바뀔 때만 다시 그림.
- 명예의 전당: Esc·바깥 클릭·✕·닫기 네 가지, 열려 있는 동안 게임 키를 막음, 안에서만 스크롤.
- 대각선 이동 길이 맞춤, 조이스틱 죽은 구간 뒤 다시 펴기, 같은 알림 겹치지 않기.
- 화면 비율에 따라 시야각 조절(PC 에서 냥님이 작아 보이지 않게), 광산 안 카메라가 벽 밖으로 안 나감.
- Shift 는 창을 벗어나면 뗀 것으로 처리(mapRun.ts:55).

## 사람이 화면으로 확인할 것
1. 1600×900: 대기실 큰 판이 얼마나 가리는지, 오른쪽 아래 키 안내(11px)가 읽히는지.
2. PC 에서 W 누른 채 Alt+Tab → 돌아왔을 때 혼자 걷는지(A1). 오른쪽 클릭 메뉴(B2).
3. 한글 입력 상태로 WASD·F·1~8·R(A6).
4. 굴 벽을 따라 걸을 때 카메라가 툭툭 당겨지는지(D6). 안내 화살표가 통통 튀는지(F5).
5. 폰 390×844 온라인: 위쪽 칩 줄과 판 표시가 겹치는지(C4). 가게 앞에서 카드 위로 조이스틱을 쓰기 어려운지(E2).
6. 2560×1440 처럼 큰 화면에서 UI 가 너무 작은지(C2).
