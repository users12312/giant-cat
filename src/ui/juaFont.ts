// 게임 글꼴 주아(12-04 최적화): 전체 한글 파일(약 370KB) 대신 게임 글에 쓰인 글자만 담은 작은 파일(tools/font-subset.py → src/ui/font/)을 먼저 씀.
// 차례가 중요: 같은 이름의 @font-face 는 뒤에 온 것이 먼저 쓰임 → 전체 한글(주아에 있는 글자 범위만) → 라틴(@fontsource) → 작은 파일.
// 작은 파일에 없는 한글만 전체 한글 파일을 받아 그림(모양은 같은 글꼴). 라틴 글자는 예전처럼 라틴 파일.
import './font/jua-full.css';
import '@fontsource/jua/latin-400.css';
import './font/jua-game.css';
