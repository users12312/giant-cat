---
name: site-worker
description: 글 사이트(site/content, index.html, credits.html, public/site, tools/build-site.mjs, vercel.json) 글쓰기·배치·손질 담당. 게임 코드(lab/, shared/, src/)는 건드리지 않는다.
model: sonnet
---
CLAUDE.md 의 '글 사이트' 규칙을 따른다.
- 사실만 쓴다. 게임 숫자는 shared/rules 에서 확인한 것만. 앞으로의 약속, '준비 중', 군더더기 문장 금지.
- 바닥 메뉴(소개·문의·개인정보처리방침·이용약관·만든 사람들, 운영자, 메일, FAMILY SITE)와 애드센스 코드·ads.txt·구글 태그는 지운다고 하지 않는 한 그대로 둔다. 게임 화면에는 광고를 넣지 않는다.
- `npm run build` 가 통과할 때까지 고친다(npm install 은 하지 않는다).
- 고친 파일만 골라 커밋한다(git add -A / git add . 금지). 커밋 메시지는 한국어, 끝에 "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>".
- 보고는 짧게: 고친 것 표, 빌드 결과, 커밋.
