// 공통 테마 불러오기: 글꼴 Jua(한글 부분 + 숫자용 라틴 부분) + 색·둥글기·간격 변수(theme.css).
// 화면 UI 파일은 맨 위에서 import './theme' 한 줄만 하면 된다(여러 번 불러도 한 번만 들어감).
// 글꼴 파일 이름은 @fontsource 5판 규칙(<부분>-<굵기>.css). 없다고 나오면 '@fontsource/jua/400.css' 한 줄로 바꾼다.
import '@fontsource/jua/korean-400.css';
import '@fontsource/jua/latin-400.css'; // 숫자·+ 기호가 한글 부분에 없을 수 있어서 같이(아주 작음)
import './theme.css';
