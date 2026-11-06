# Meshy 창 조작 도구 (11-06)
별도 크롬(포트 9222, 프로필 `_도구/meshy-profile`)에 사용자가 직접 로그인해 둔 뒤, Playwright(connectOverCDP)로 클릭·끌기·내려받기.
- `click.mjs <x,y | text:글자 | none> <대기ms> <출력.png>` — 클릭 후 화면 저장
- `drag-markers.mjs <출력.png> x1,y1>x2,y2 ...` — 리깅 마커 끌기
- `download.mjs <폴더> <x,y> <대기ms> <출력.png>` — 내려받기 폴더 지정 + 클릭
좌표는 1264×715 창 기준(아기냥 작업 때 값). 흐름: 이미지 올리기 → 생성(10) → 텍스처(10) → 리깅(사족 개과, 마커 11개) → 다운로드(glb·조작된 캐릭터·모두 추가됨).
