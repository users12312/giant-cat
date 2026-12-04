# 나랑놀아 30초 트레일러

발표 첫머리 · 고양이 커뮤니티 올리기용. 게임 화면을 진짜로 찍어(창 띄운 크롬 + 이 PC 그래픽 카드) 잘라 붙임. 사람 목소리·음악 없음, 자막은 게임 속 이야기 자막 그대로, 끝 카드만 따로.

| 파일 | 크기 |
|---|---|
| `narang-nolla-30s-1080p.mp4` | 1920×1080 · 30fps · H.264(yuv420p, faststart) + AAC |
| `narang-nolla-30s-vertical.mp4` | 1080×1920(세로 화면 540×960 을 2배로 찍음 — 가로를 자른 것 아님) |

영상·작업 파일은 git 에 안 넣음(.gitignore). 아래로 언제든 다시 만듦.

## 다시 만들기 (약 15분)
```sh
npx vite build --outDir "$LOCALAPPDATA/Temp/claude/tr"
npx vite preview --outDir "$LOCALAPPDATA/Temp/claude/tr" --port 5294 --strictPort   # 따로 켜 둠
node tools/trailer/shoot.mjs wide all     # 장면 7개를 찍음 → trailer/work/wide-<장면>.mp4 + .json(자막 뜬 때 등 표시 시각)
node tools/trailer/shoot.mjs tall all     # 세로
node tools/trailer/endcard.mjs            # 끝 카드 글자판(투명 PNG, 시작 화면 로고와 같은 모양·주아)
node tools/trailer/edit.mjs wide          # → trailer/narang-nolla-30s-1080p.mp4
node tools/trailer/edit.mjs tall          # → trailer/narang-nolla-30s-vertical.mp4
```
- 찍는 동안 크롬 창이 화면에 뜸(진짜 GPU 로 그려야 매끄러움). 창을 가리거나 다른 무거운 일을 하면 끊길 수 있음.
- 녹화 = CDP `Page.startScreencast`(jpeg 95, 초당 80~100장) → 프레임마다 시각 → ffmpeg 로 일정한 30fps.
- ffmpeg 위치가 다르면 `FFMPEG=<ffmpeg.exe 경로>`, 서버 주소는 `BASE=`.
- 숨기는 화면 글자(성능 줄·건너뛰기·도장 알림·조작 안내·왼쪽 할 일 판·시작 안내): `tools/trailer/lib.mjs` HIDE_CSS.

## 장면 (tools/trailer/edit.mjs SEG)
| 초 | 장면 | 자막(게임 것) |
|---|---|---|
| 0~4.4 | 시작 장면: 노트북 앞 아빠 · 올려다보는 아기 고양이 | 오늘도 아빠는 노트북만 봐요. → …좋아. 아빠가 나를 보게 만들 거야. |
| 4.4~12 | 식탁 아침 그릇 앞발 쓸기 ×10 와르르 · 서재 책장 와르르 · '!' 아빠 다가옴 (위 '다음: … 말썽 N점 더!' 줄) | — |
| 12~16 | 현관 → 골목 · 시장 첫 화면 | 바깥은 어떤 곳일까? · 시장은 너무 넓고, 나는 너무 작아요. |
| 16~23 | '나도 크면…' → 빅캣! 커짐 → 좌판 부수기 | 나도 크면… 다들 나를 봐 줄까? |
| 23~26.4 | 천창으로 내려다본 상인 · 거실 꿈(담요 속 고양이 · 털실 공 · 아빠 손) | 이제 모두가 나를 봐요. · 작아도 괜찮아. 이제 아빠가 보고 있으니까. |
| 26.4~29.3 | 끝 카드: 나랑놀아 · lasttrain.kr/play · 브라우저에서 바로 | — |

## 소리
게임 효과음(`public/sounds/sx/*.mp3`, 전부 CC0 — docs/출처.md '효과음 녹음')만: 그릇 와르르(도자기·깨짐·플라스틱) · 책장(나무·쿵) · 빅캣(낮게 내린 쿵·나무·쇠) · 꿈 자막 때 작은 '띵' · 끝 카드 '톡'.
두 번에 걸쳐 크기를 맞춤(재서 약 -16 LUFS 로 올리고 봉우리 -2 dBTP 아래로 누름). 거실 아빠 발소리·시장 바탕 소리 같은 코드 합성 소리는 들어 있지 않음.
