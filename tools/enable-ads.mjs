// 애드센스 승인이 난 뒤(또는 사이트 확인용) 한 번 실행: node tools/enable-ads.mjs ca-pub-0000000000000000
// 소개·안내 글 페이지의 <head> 에 애드센스 코드를 넣고 public/ads.txt 를 만든다.
// 게임 화면(game.html)과 연구용(lab/) 페이지, 글이 거의 없는 페이지(privacy·terms·contact·credits)에는 넣지 않는다.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const pub = process.argv[2];
if (!/^ca-pub-\d{16}$/.test(pub || '')) { console.error('사용법: node tools/enable-ads.mjs ca-pub-0000000000000000'); process.exit(1); }

const pages = ['index.html', 'guide.html', 'cats.html', 'tips.html', 'news.html', 'about.html'];
const tag = `  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${pub}" crossorigin="anonymous"></script>\n`;
for (const f of pages) {
  if (!existsSync(f)) { console.warn('없음, 건너뜀:', f); continue; }
  let t = readFileSync(f, 'utf8');
  t = t.replace(/ *<script async src="https:\/\/pagead2\.googlesyndication\.com[^\n]*\n/g, '');
  t = t.replace('</head>', tag + '</head>');
  writeFileSync(f, t);
  console.log('광고 코드 넣음:', f);
}
writeFileSync('public/ads.txt', `google.com, ${pub.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`);
console.log('public/ads.txt 만듦');