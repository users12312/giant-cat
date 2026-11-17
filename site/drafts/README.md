> 11-18 사장님: 개발 일지 같은 글은 쓰지 않는다 → 아래 notes 초안 5편은 지움. 대신 게임과 이어진 고양이 상식 글·공략 글로 채울지 정하는 중.

# 사이트 글 초안 (새 구조: 광장 + 오르기 + 낚시 + 꾸미기)

이 폴더는 빌드되지 않는다(`tools/build-site.mjs` 는 `site/content/` 만 읽는다). 새 게임을 배포할 때 `site/content/` 로 옮기고 옛 글을 정리한다. 지금 `site/content/` 는 손대지 않았다.

- 각 초안 맨 아래 HTML 주석에 검수용 근거(규칙 이름·파일)와 "확인 필요"를 적었다. 게시 전에 주석은 지운다.
- 쓰지 않은 말: 냥님·집사·조공·츄르·설치 없이·웹게임·무료. 도구·AI 이름 없음(3D 모델링은 프로그램 이름 없이 씀).
- 빌드 검사: description 40~80자(통과 확인), 본문에 `#` 제목 없음. 개발 일지는 한글 공백 뺀 1,230~1,340자.
- 서버(D1 표)가 원격에 적용되고 게임이 배포된 뒤에 게시한다. 그 전에는 "서버에 남아요" 문장이 사실이 아니다.

## 초안 12편

| 칸 | 파일 | 주제 | order |
|---|---|---|---|
| guide | guide/start.md | 처음 시작: 광장에서 할 수 있는 것 | 1 |
| guide | guide/climb.md | 거대 고양이 오르기 방법 | 2 |
| guide | guide/yarn-closet.md | 털실과 꾸미기 | 3 |
| guide | guide/nation-season.md | 전국 고양이와 시즌 | 4 |
| guide | guide/fishing.md | 낚시 | 5 |
| guide | guide/tail-tag.md | 꼬리 뺏기 규칙 | 6 |
| guide | guide/faq.md | 자주 묻는 질문 | 7 |
| notes | notes/why-we-dropped-mining.md | 캐고 바치는 반복을 접은 이유 | |
| notes | notes/tail-tag-not-fun.md | 꼬리 뺏기가 재미없다고 판정한 이유 | |
| notes | notes/making-the-cat-climbable.md | 3D 고양이를 오를 수 있게 만든 방법 | |
| notes | notes/giant-cat-up-close.md | 거대 고양이를 가까이서 봐도 괜찮게 | |
| notes | notes/making-cosmetics-fewer-better.md | 꾸미기를 직접 깎은 이야기 | |

## 기존 33쪽 처리표

옛 글은 거의 전부 금지어(냥님·집사·조공·츄르)가 들어 있다. "유지"라도 그 낱말은 고쳐야 한다.

| 기존 글 | 처리 | 이유·대체 |
|---|---|---|
| guide/start | 다시 쓰기 | guide/start 초안으로 덮어씀(주소 유지) |
| guide/faq | 다시 쓰기 | guide/faq 초안으로 덮어씀 |
| guide/fishing | 다시 쓰기 | guide/fishing 초안으로 덮어씀(광석 → 털실, 하루 60 상한) |
| guide/team-battle | 없앰 | tail-tag 초안으로 대체(옛 주소는 /guide/tail-tag/ 로 이동) |
| guide/pc-keys | 없앰 | 오르기 PC 키는 guide/climb 표에 합침 |
| guide/stages | 없앰 | 성장 단계(아기냥~하늘냥)가 없어짐. nation-season 으로 대체 |
| guide/mining, pickaxe, tribute, one-round | 없앰 | 광산·곡괭이·간식 먹이기·8분 한 바퀴가 새 게임에 없음 |
| guide/names-emotes | 확인 후 결정 | 광장에 감정 표현·이름이 남아 있는지 확인되면 짧게 다시 쓰기, 아니면 없앰 |
| notes/mining-fun, growth-curve, one-map, team-battle, ai-friends, empty-center | 없앰 | 옛 팀 대결·광산·옛 화면 이야기. 일부 내용은 새 일지 ①②에 흡수 |
| notes/why-giant-cat | 다시 쓰기 | 첫날 결정은 사실이지만 구조가 바뀜. 현재 구조로 고쳐 쓰기 |
| notes/real-cat, cat-miner, many-miners, phone-speed, lighter-world | 유지(낱말만 고침) | 고양이·광부·성능 이야기는 지금도 맞음. 광부 한 번에 그리기는 꼬리 뺏기에서 계속 씀 |
| notes/one-rules-file, server-guard, free-tier-server | 유지(낱말만 고침) | 숫자 한 파일·서버가 계산하는 구조·서버 한도는 지금도 맞음. rules 가 `shared/rules/` 로 나뉜 것은 한 줄 보탬 |
| notes/day-night, clock-train | 유지 보류 | 광장에 낮밤·기차가 있는지 확인(광장은 `&hour=` 있음, 기차는 미확인). 없으면 없앰 |
| pages/about, terms | 다시 쓰기 | 새 게임 설명, '무료' 문구 정리 |
| pages/privacy | 다시 쓰기 | 서버에 털실·꾸미기·기록이 저장되는 새 방식(/me 등)으로 고침 |
| pages/updates | 다시 쓰기 | 11-18 항목 추가, 옛 항목에서 금지어 제거 |
| pages/contact | 유지 | 바꿀 것 없음 |

개수(33쪽): 유지 9 / 다시 쓰기 8 / 없앰 13 / 확인 후 결정 3(names-emotes, day-night, clock-train). 새 글이 들어오면 guide 7편, notes 새 5 + 유지 8 + 다시 쓴 1(+보류 2) 안팎이 된다. 분량 채우기용 글은 만들지 않는다.

## 필요한 그림 (지금 게임 화면이 없음, 옛 그림은 옛 게임)

기존 `public/site/img/` 에는 광장·오르기·옷장 새 화면이 없다. `cover:` 는 기존 그림을 임시로 썼다(mascot, wardrobe, pond, cat-front). 새 그림이 나오면 바꾼다. 후보 원본은 `shots/`(변환은 나중).

| 용도 | 후보 그림(shots/) |
|---|---|
| 처음 시작 | hub2/1-first-phone.png, 2-first-pc.png, 3-climb-door.png |
| 오르기 | climb0~climb2 폴더, climb_far46.png (시작 마당·깃발·몸 털기 장면은 새로 찍기) |
| 털실과 꾸미기 | cos2/4-closet-phone.png, 5-closet-pc.png, 7-before-after.png, 8-icons.png |
| 전국 고양이 | hub2/4-grow-phone-1000.png, 4-grow-phone-2100.png, 5-grow-pc-1100.png |
| 낚시 | fish/f-spot.png, f-wait.png, f-bite.png, pc-leap.png |
| 꼬리 뺏기 | 꼬리 뺏기 화면(shots 에서 b2-* 중 확인 필요) |
| 일지 ④ 가까이 | climb3/1-whisker-before.png, 1-whisker-after.png, w-fill.png |
| 일지 ⑤ 꾸미기 | cos2/1-ear.png, 2-tail.png, 3-neck-back.png, 6-reveal-phone.png |
| og.jpg, 첫 화면 | 새 광장 대표 그림 1장(첫 화면 설명도 `site.config.json` 의 소개 문구가 옛 광산 설명이라 함께 고쳐야 함) |

## 사실 확인이 남은 곳

- 광장에서 걷는 조작 키(조이스틱·WASD), 낚시 단추 문구('당기기!'), 이름·신분증 저장 방식은 코드로 한 번 더 본 뒤 게시.
- 꼬리 뺏기 문 위치(북서)와 "지금 열린 놀이는 1층뿐"은 게시 시점 코드 기준으로 재확인.
- `docs/꼬리잡기-설계.md` 의 덮치기 거리(2.2)는 옛 값이고 `shared/rules/tailTag.ts` 는 3.0 이다. 초안은 3.0 을 썼다.
- 일지 ①~⑤ 의 "해석" 문장(주석에 표시)은 만든 사람이 실제와 맞는지 읽어 보고 고칠 것.
