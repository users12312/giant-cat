// 글 사이트 만들기: site/content/**/*.md → dist/ 안의 정적 HTML (게임 코드와 따로 논다. 게임 화면 /play/(lab/house.html)은 건드리지 않는다)
// 사용: `npm run build` 끝에 자동으로 돈다. 따로 돌리려면 `node tools/build-site.mjs [dist 폴더]` (vite build 뒤에).
// 만드는 것: /guide/ · /notes/ 목록과 글, /about/ 등 낱장, sitemap.xml · robots.txt · rss.xml · 404.html · (애드센스 ID 가 있으면) ads.txt
//   + 첫 화면(dist/index.html)의 <!--site:guides--> · <!--site:latest-->(게임 속 고양이 행동 최근 3편) · <!--site:footer-->(바닥) 자리에 글 목록을 채우고, 제목·설명을 설정(homeTitle · description)으로 맞추고, 설정에 있으면 애드센스·검색엔진 확인 태그를 넣는다.
// 글 형식: 맨 위 --- 사이에 title · description · date(YYYY-MM-DD) · updated(고친 날) · order(게임 방법 순서) · cover(/site/img/…) · faq(true 면 질문 구조 정보)
//   · seoTitle(있으면 <title>·og:title 에 그대로 쓴다. 뒤에 " · 나랑 놀아"를 붙이지 않는다. 화면의 h1·목록·빵부스러기는 title 그대로)
// 끝에 검사한다: 제목·설명 빠짐, 설명 길이(40~80자, 네이버 권고), 두 페이지의 <title> 겹침, 깨진 안쪽 링크·그림 → 하나라도 있으면 실패(exit 1).
// 사이트맵에는 게임 화면(/play/)을 넣지 않는다(게임 화면은 검색 결과에 올리지 않는 페이지).
import { marked } from 'marked';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, copyFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(process.argv[2] || join(ROOT, 'dist'));
const CFG = JSON.parse(readFileSync(join(ROOT, 'site/site.config.json'), 'utf8'));
const CONTENT = join(ROOT, 'site/content');
// title = 화면의 h1·메뉴 낱말(짧게) · seoTitle = 브라우저 제목(<title>) · description = 검색 결과 설명(40~80자) · lead = 화면 소개 문장
const SECTIONS = {
  guide: { title: '게임 방법', seoTitle: '나랑 놀아 게임 방법 모음 · 고양이 말썽 게임 가이드', description: '나랑 놀아 게임 방법 모음. 조작, 크기 세 단계, 현관 탈출과 시장, 빅캣 20초까지 차례로 적었어요.', lead: '나랑 놀아를 처음 하는 분을 위한 안내예요. 위에서부터 차례로 읽으면 돼요.' },
  notes: { title: '게임 속 고양이 행동', seoTitle: '게임 속 고양이 행동 · 진짜 고양이는 왜 그럴까', description: '물건 떨어뜨리기, 커튼 타기, 상자에 숨기. 게임 속 고양이도 하는 진짜 고양이 행동의 이유를 수의 기관·연구 자료로 풀었어요.', lead: '물건 떨어뜨리기, 커튼 오르기, 높은 곳 뛰어오르기는 진짜 고양이가 하는 행동이고, 나랑 놀아의 고양이도 해요. 글마다 그 이유와 참고한 자료를 적었어요.' },
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = (p) => CFG.origin + p;
const problems = [];
/** 검색용 머리 검사: 설명은 40~80자(네이버 권고), <title> 은 페이지마다 달라야 한다 */
const titles = new Map();
const len = (s) => [...String(s ?? '')].length;
function checkHead(url, fullTitle, description) {
  if (!fullTitle) problems.push(`${url}: <title> 없음`);
  else if (titles.has(fullTitle)) problems.push(`${url}: <title> 이 ${titles.get(fullTitle)} 와 같음 → "${fullTitle}"`);
  else titles.set(fullTitle, url);
  if (len(description) < 40 || len(description) > 80) problems.push(`${url}: description 은 40~80자 (지금 ${len(description)})`);
}

// ───────── 글 읽기
function readPage(file, section) {
  const raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(raw);
  const meta = {};
  if (m) for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, ''); }
  const slug = file.replace(/\\/g, '/').split('/').pop().replace(/\.md$/, '');
  const url = section === 'pages' ? `/${slug}/` : `/${section}/${slug}/`;
  // 글 안의 {{contactEmail}} · {{operator}} · {{origin}} · {{name}} 은 site.config.json 값으로 바뀐다
  const body = (m ? raw.slice(m[0].length) : raw).replace(/\{\{(\w+)\}\}/g, (_, k) => (k === 'contactEmail' && !CFG.contactEmail ? '(문의 주소 준비 중)' : CFG[k] ?? `{{${k}}}`));
  const text = body.replace(/```[\s\S]*?```/g, '').replace(/[#>*_`|\-!\[\]()]/g, '');
  return { ...meta, slug, section, url, body, chars: text.replace(/\s/g, '').length, order: Number(meta.order ?? 99) };
}
const list = (dir) => (existsSync(join(CONTENT, dir)) ? readdirSync(join(CONTENT, dir)).filter((f) => f.endsWith('.md')).map((f) => readPage(join(CONTENT, dir, f), dir)) : []);
const guide = list('guide').sort((a, b) => a.order - b.order);
const notes = list('notes').sort((a, b) => String(b.date).localeCompare(String(a.date)));
const pages = list('pages');
const all = [...guide, ...notes, ...pages];

// ───────── 본문 바꾸기(마크다운 → HTML). 표는 옆으로 밀 수 있게 싸고, 그림은 늦게 불러오고, 바깥 링크는 새 창
const renderer = new marked.Renderer();
renderer.table = function (t) { return `<div class="tbl">${marked.Renderer.prototype.table.call(this, t)}</div>`; };
renderer.image = ({ href, title, text }) => `<figure><img src="${esc(href)}" alt="${esc(text)}" loading="lazy" decoding="async" />${title ? `<figcaption>${esc(title)}</figcaption>` : ''}</figure>`;
renderer.link = function ({ href, title, tokens }) { const out = /^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ''; return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}${out}>${this.parser.parseInline(tokens)}</a>`; };
marked.use({ renderer, gfm: true });
const toHtml = (md) => marked.parse(md).replace(/<p>(<figure>[\s\S]*?<\/figure>)<\/p>/g, '$1');

// ───────── 공통 틀
const NAV = [['/guide/', '게임 방법'], ['/notes/', '게임 속 고양이 행동'], ['/updates/', '업데이트'], ['/about/', '소개']];
const FOOT = [['/about/', '소개'], ['/contact/', '문의'], ['/privacy/', '개인정보처리방침'], ['/terms/', '이용약관'], ['/credits.html', '만든 사람들']];
const headExtra = () => [
  CFG.gtmId && `<script async src="https://www.googletagmanager.com/gtm.js?id=${esc(CFG.gtmId)}"></script>
<script>window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date());</script>`, // 구글 태그(방문 통계)
  CFG.googleVerify && `<meta name="google-site-verification" content="${esc(CFG.googleVerify)}" />`,
  CFG.naverVerify && `<meta name="naver-site-verification" content="${esc(CFG.naverVerify)}" />`,
  CFG.adsenseClient && `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(CFG.adsenseClient)}" crossorigin="anonymous"></script>`,
].filter(Boolean).join('\n');
/** 광고 단위 한 칸: 승인 뒤 애드센스에서 만든 광고 단위 번호를 site.config.json adSlots 에 넣으면 그려진다(비어 있으면 빈 문자열 — 빈 상자를 남기지 않는다). 게임 화면(/play/)에는 쓰지 않는다 */
const adUnit = (k) => (CFG.adsenseClient && CFG.adSlots?.[k] ? `<div class="ad"><small>광고</small><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(CFG.adsenseClient)}" data-ad-slot="${esc(CFG.adSlots[k])}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle = window.adsbygoogle || []).push({});</script></div>` : '');
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const crumbs = (trail) => ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map(([u, n], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: abs(u) })) });

/** 머리띠(나무 판)·바닥(짙은 나무). 첫 화면(index.html)도 같은 모양을 손으로 옮겨 쓴다 */
const topBar = (active = '') => `<header class="top"><div class="wrap">
  <a class="logo" href="/"><img src="/favicon-96.png" alt="" width="34" height="34" /><span class="sign">${esc(CFG.name)}</span></a>
  <nav aria-label="주 메뉴">${NAV.map(([u, n]) => `<a href="${u}"${active === u ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>
  <a class="play" href="/play/">플레이</a>
</div></header>`;
/** 바닥: 왼쪽 = 이름·바닥 메뉴·운영자·문의·만든 사람·©, 오른쪽 = FAMILY SITE(위로 펼침, <details> 라 자바스크립트 없이 열리고 링크는 접혀 있어도 HTML 에 있다).
 *  첫 화면·만든 사람들(손으로 쓴 HTML)도 <!--site:footer--> 자리에 같은 것을 넣는다. maker 가 비어 있으면 '만든 사람' 부분은 숨긴다 */
const footBar = () => {
  const made = [CFG.maker && `만든 사람 ${esc(CFG.maker)}`, CFG.classLine && esc(CFG.classLine)].filter(Boolean).join(' · ');
  const fam = (CFG.family || []).filter((f) => f.name && /^https?:/.test(f.url));
  return `<footer class="foot"><div class="wrap">
  <div class="foot-main">
    <a class="logo" href="/"><img src="/favicon-96.png" alt="" width="34" height="34" /><span class="sign">${esc(CFG.name)}</span></a>
    <nav aria-label="바닥 메뉴">${FOOT.map(([u, n]) => `<a href="${u}">${n}</a>`).join('')}</nav>
    <p>운영 ${esc(CFG.operator)}${CFG.contactEmail ? ` · 문의 <a href="mailto:${esc(CFG.contactEmail)}">${esc(CFG.contactEmail)}</a>` : ''}</p>
    ${made ? `<p>${made}</p>` : ''}
    <p class="copy">© 2026 ${esc(CFG.operator)}</p>
  </div>
  ${fam.length ? `<details class="family"><summary>FAMILY SITE</summary><ul>${fam.map((f) => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name)}</a></li>`).join('')}</ul></details>` : ''}
</div></footer>`;
};

function layout({ url, title, seoTitle = '', description, body, banner = '', side = '', type = 'website', image, extraLd = '', active = '', check = true }) {
  const full = seoTitle || `${title} · ${CFG.name}`; // seoTitle 이 있으면 그대로(뒤에 이름을 또 붙이지 않는다)
  if (check) checkHead(url, full, description);
  const img = abs(image || CFG.ogImage);
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${esc(full)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${abs(url)}" />
<meta property="og:type" content="${type}" /><meta property="og:site_name" content="${esc(CFG.name)}" /><meta property="og:locale" content="ko_KR" />
<meta property="og:title" content="${esc(seoTitle || title)}" /><meta property="og:description" content="${esc(description)}" /><meta property="og:url" content="${abs(url)}" /><meta property="og:image" content="${img}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="theme-color" content="#fff4de" />
<link rel="icon" href="/favicon.ico" sizes="48x48" />
<link rel="icon" type="image/png" href="/favicon-96.png" sizes="96x96" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="alternate" type="application/rss+xml" title="${esc(CFG.name)} 게임 속 고양이 행동" href="/rss.xml" />
<link rel="stylesheet" href="/site/jua.css" /><link rel="stylesheet" href="/site/pretendard.css" /><link rel="stylesheet" href="/site/site.css" />
${headExtra()}
${extraLd}
</head>
<body>
${topBar(active)}
<div class="banner"><div class="wrap">${banner}</div></div>
<main class="wrap page${side ? ' has-side' : ''}">
<div class="sheet">
${body}
</div>
${side}
</main>
${footBar()}
</body>
</html>
`;
}

const fmtDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일` : ''; };
const card = (p) => `<a class="card" href="${p.url}">${p.cover ? `<img src="${esc(p.cover)}" alt="" loading="lazy" decoding="async" />` : ''}<span class="card-b"><b>${esc(p.title)}</b><span>${esc(p.description)}</span>${p.section === 'notes' && p.date ? `<time datetime="${p.date}">${fmtDate(p.date)}</time>` : ''}</span></a>`;
const playBox = `<aside class="cta"><p><b>나랑 놀아</b>폰과 PC 브라우저에서 바로 열려요.</p><a class="play big" href="/play/">플레이</a></aside>`;
const noteBox = `<aside class="cta"><p><b>이 행동, 게임에서 해 보기</b>아기 고양이가 되어 물건을 밀고, 뛰어오르고, 커튼을 타요.</p><a class="play big" href="/play/">플레이</a></aside>`;

function writeOut(url, html) {
  const file = join(OUT, url.endsWith('/') ? `${url}index.html` : url);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

// ───────── 글 한 장
function articlePage(p) {
  const sec = SECTIONS[p.section];
  const trail = [['/', CFG.name], ...(sec ? [[`/${p.section}/`, sec.title]] : []), [p.url, p.title]];
  const html = toHtml(p.body);
  let extraLd = crumbs(trail);
  if (p.section === 'notes') extraLd += ld({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.description, datePublished: p.date, dateModified: p.updated || p.date, inLanguage: 'ko', image: p.cover ? abs(p.cover) : undefined, mainEntityOfPage: abs(p.url), author: { '@type': 'Organization', name: CFG.name }, publisher: { '@type': 'Organization', name: CFG.name } });
  if (p.faq === 'true') { // 질문 구조: ## 질문 다음의 글이 답
    const qa = [...p.body.matchAll(/^## (.+)\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)].map((m) => ({ '@type': 'Question', name: m[1].trim(), acceptedAnswer: { '@type': 'Answer', text: m[2].replace(/[#*_`>\[\]]/g, '').replace(/\(([^)]*)\)/g, '').replace(/\s+/g, ' ').trim() } }));
    if (qa.length) extraLd += ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa });
  }
  let near = '';
  if (p.section === 'guide') {
    const i = guide.indexOf(p), prev = guide[i - 1], next = guide[i + 1];
    near = `<nav class="near" aria-label="앞뒤 글">${prev ? `<a href="${prev.url}"><small>이전</small>${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a class="r" href="${next.url}"><small>다음</small>${esc(next.title)}</a>` : '<span></span>'}</nav>`;
  } else if (p.section === 'notes') {
    const others = notes.filter((n) => n !== p).slice(0, 3);
    if (others.length) near = `<section class="more"><h2>다른 글</h2><div class="cards">${others.map(card).join('')}</div></section>`;
  }
  const fixed = p.updated && p.updated !== p.date && fmtDate(p.updated) ? `고친 날 <time datetime="${p.updated}">${fmtDate(p.updated)}</time>` : '';
  const meta = p.section === 'notes' && p.date ? `<p class="meta"><time datetime="${p.date}">${fmtDate(p.date)}</time>${fixed ? ` · ${fixed}` : ''} · 읽는 데 약 ${Math.max(1, Math.round(p.chars / 500))}분</p>` : fixed ? `<p class="meta">${fixed}</p>` : '';
  const banner = `<nav class="crumb" aria-label="현재 위치">${trail.slice(0, -1).map(([u, n]) => `<a href="${u}">${esc(n)}</a>`).join(' › ')}</nav>
<h1>${esc(p.title)}</h1>
${meta}`;
  const body = `<article class="post">
${html}
</article>
${p.section === 'pages' ? '' : adUnit('article')}
${p.section === 'pages' ? '' : p.section === 'notes' ? noteBox : playBox}
${near}`;
  // 옆 메뉴(PC): 게임 방법은 전체 차례, 게임 속 고양이 행동은 최근 글
  const li = (q) => `<li><a href="${q.url}"${q === p ? ' aria-current="page"' : ''}>${esc(q.title)}</a></li>`;
  const side = p.section === 'guide' ? `<aside class="toc" aria-label="${sec.title} 목록"><h2>${sec.title}</h2><ol>${guide.map(li).join('')}</ol></aside>`
    : p.section === 'notes' ? `<aside class="toc" aria-label="${sec.title} 목록"><h2>최근 ${sec.title}</h2><ul>${notes.slice(0, 7).map(li).join('')}</ul></aside>` : '';
  writeOut(p.url, layout({ url: p.url, title: p.title, seoTitle: p.seoTitle, description: p.description, body, banner, side, type: p.section === 'notes' ? 'article' : 'website', image: p.cover, extraLd, active: sec ? `/${p.section}/` : p.url }));
  if (!p.title) problems.push(`${p.url}: title 없음`);
  if (/<h1[ >]/.test(html)) problems.push(`${p.url}: 본문에 '# 제목'을 쓰지 말 것(제목은 title 로 들어간다)`);
  return html;
}

// ───────── 목록 장
function hubPage(section, items) {
  const sec = SECTIONS[section], url = `/${section}/`;
  const banner = `<nav class="crumb" aria-label="현재 위치"><a href="/">${esc(CFG.name)}</a></nav>
<h1>${sec.title}</h1><p class="lead">${sec.lead}</p>`;
  const body = `<section class="hub"><div class="cards list${section === 'guide' ? ' num' : ''}">${items.map(card).join('')}</div></section>
${playBox}`;
  writeOut(url, layout({ url, title: sec.title, seoTitle: sec.seoTitle, description: sec.description, body, banner, extraLd: crumbs([['/', CFG.name], [url, sec.title]]), active: url }));
}

// ───────── 글꼴(주아): 글자 묶음별 작은 파일만 필요한 만큼 받게 @fontsource 것을 그대로 옮긴다
function copyFont() {
  const src = join(ROOT, 'node_modules/@fontsource/jua'), dst = join(OUT, 'site/fonts');
  mkdirSync(dst, { recursive: true });
  let css = readFileSync(join(src, '400.css'), 'utf8');
  const used = new Set();
  css = css.replace(/url\(\.\/files\/([^)]+?\.woff2)\) format\('woff2'\),\s*url\([^)]+\) format\('woff'\)/g, (_, f) => { used.add(f); return `url(/site/fonts/${f}) format('woff2')`; });
  for (const f of used) copyFileSync(join(src, 'files', f), join(dst, f));
  writeFileSync(join(OUT, 'site/jua.css'), css);
  // 긴 글 글꼴(Pretendard, OFL): 글자 묶음별 작은 파일 92개 중 페이지에 쓰인 것만 브라우저가 받는다
  const ps = join(ROOT, 'node_modules/pretendard/dist/web/variable'), pd = join(OUT, 'site/fonts/pretendard');
  mkdirSync(pd, { recursive: true });
  let pc = readFileSync(join(ps, 'pretendardvariable-dynamic-subset.css'), 'utf8');
  pc = pc.replace(/url\(\.\/woff2-dynamic-subset\/([^)]+?\.woff2)\)/g, (_, f) => { copyFileSync(join(ps, 'woff2-dynamic-subset', f), join(pd, f)); used.add(f); return `url(/site/fonts/pretendard/${f})`; });
  writeFileSync(join(OUT, 'site/pretendard.css'), pc);
  return used.size;
}

// ───────── 돌리기
if (!existsSync(OUT)) { console.error(`${OUT} 가 없습니다. 먼저 vite build 를 돌리세요.`); process.exit(1); }
const fonts = copyFont();
const htmlOf = new Map();
for (const p of all) htmlOf.set(p, articlePage(p));
if (guide.length) hubPage('guide', guide);
if (notes.length) hubPage('notes', notes);

writeOut('/404.html', layout({ url: '/404.html', title: '길을 잃었어요', description: '찾는 페이지가 없어요. 처음 화면이나 게임 방법에서 다시 골라 주세요.', check: false, banner: '<h1>길을 잃었어요</h1><p class="lead">찾는 페이지가 없어요. 주소가 바뀌었거나 사라졌을 수 있어요.</p>', body: `<section class="lost"><p>아래에서 다시 골라 주세요.</p><p><a class="play big" href="/">처음 화면</a> <a class="btn-line" href="/guide/">게임 방법</a> <a class="btn-line" href="/notes/">게임 속 고양이 행동</a></p></section>` }).replace('<link rel="canonical"', '<meta name="robots" content="noindex" />\n<link rel="canonical"'));

const HOME_NOTES = 3; // 첫 화면 "게임 속 고양이 행동" 최근 글 수(글이 늘면 저절로 새 글로 바뀐다)
// 첫 화면·만든 사람들: 글 목록 채우기 + 확인 태그 (게임 화면 /play/ 에는 광고 코드를 넣지 않는다)
for (const f of ['index.html', 'credits.html']) {
  const file = join(OUT, f);
  if (!existsSync(file)) continue;
  let h = readFileSync(file, 'utf8');
  h = h.replace('<!--site:guides-->', guide.map(card).join('')).replace('<!--site:footer-->', footBar()).replace('<!--site:latest-->', notes.slice(0, HOME_NOTES).map(card).join('')).replace('<!--site:notecount-->', notes.length ? `${notes.length}편 ` : '').replace('<!--ad:home-->', adUnit('home')).replaceAll('{{origin}}', CFG.origin);
  if (f === 'index.html') { // 첫 화면 제목·설명은 설정 값이 기준(index.html 에 적힌 글자를 덮어쓴다)
    const set = (re, v) => { if (!re.test(h)) problems.push(`/: 첫 화면에서 ${re} 자리를 못 찾음`); h = h.replace(re, (_, a, b) => a + esc(v) + b); };
    set(/(<title>)[^<]*(<\/title>)/, CFG.homeTitle);
    set(/(<meta name="description" content=")[^"]*(")/, CFG.description);
    set(/(<meta property="og:title" content=")[^"]*(")/, CFG.homeTitle);
    set(/(<meta property="og:description" content=")[^"]*(")/, CFG.description);
    const h1 = (h.match(/<h1[ >]/g) || []).length;
    if (h1 !== 1) problems.push(`/: h1 은 하나여야 함 (지금 ${h1})`);
  }
  if (headExtra() && !h.includes('adsbygoogle.js') && !h.includes('site-verification')) h = h.replace('</head>', `${headExtra()}\n</head>`);
  writeFileSync(file, h);
  const pick = (re) => (re.exec(h)?.[1] ?? '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  checkHead(f === 'index.html' ? '/' : `/${f}`, pick(/<title>([^<]*)<\/title>/), pick(/<meta name="description" content="([^"]*)"/));
}

// 검색엔진용 파일
const today = new Date().toISOString().slice(0, 10);
const lastOf = (list) => list.map((p) => p.updated || p.date || '').sort().pop() || today;
// 게임 화면(/play/)은 넣지 않는다(검색에 올리지 않는 게임 화면). 404 도 넣지 않는다
const urls = [['/', today], ['/credits.html', today], ...(guide.length ? [['/guide/', today]] : []), ...(notes.length ? [['/notes/', lastOf(notes)]] : []), ...all.map((p) => [p.url, p.updated || p.date || today])];
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, d]) => `<url><loc>${abs(u)}</loc><lastmod>${d}</lastmod></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /lab/\n\nSitemap: ${abs('/sitemap.xml')}\n`);
writeFileSync(join(OUT, 'rss.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${esc(CFG.name)} 게임 속 고양이 행동</title><link>${abs('/notes/')}</link><description>${esc(SECTIONS.notes.lead)}</description><language>ko</language>\n${notes.map((n) => `<item><title>${esc(n.title)}</title><link>${abs(n.url)}</link><guid>${abs(n.url)}</guid><pubDate>${new Date(`${n.date}T09:00:00+09:00`).toUTCString()}</pubDate><description>${esc(n.description)}</description></item>`).join('\n')}\n</channel></rss>\n`);
if (CFG.adsenseClient) writeFileSync(join(OUT, 'ads.txt'), `google.com, ${CFG.adsenseClient.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n`);

// ───────── 검사: 안쪽 링크·그림이 실제로 있는가
// vercel.json 의 rewrites(예: /play/ → /lab/house.html)는 파일이 없어도 있는 주소로 본다
const REWRITE = new Map((JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8')).rewrites || []).map((r) => [r.source, r.destination]));
const exists = (u) => { let p = u.split('#')[0].split('?')[0]; p = REWRITE.get(p) || p; const f = join(OUT, p.endsWith('/') ? `${p}index.html` : p); return existsSync(f) && statSync(f).isFile(); };
for (const [p, html] of htmlOf) {
  for (const m of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) if (!exists(m[1])) problems.push(`${p.url}: 없는 주소 ${m[1]}`);
  for (const m of html.matchAll(/href="((?!https?:|\/|#|mailto:)[^"]*)"/g)) problems.push(`${p.url}: 안쪽 링크는 /로 시작해야 함 → ${m[1]}`);
}
console.table(all.map((p) => ({ 주소: p.url, 제목: (p.title || '').slice(0, 22), 글자수: p.chars })));
console.log(`글 ${all.length}장(게임 방법 ${guide.length} · 게임 속 고양이 행동 ${notes.length} · 낱장 ${pages.length}) · 글꼴 조각 ${fonts}개 · ${OUT}`);
for (const w of [!CFG.adsenseClient && '애드센스 ID(adsenseClient)가 비어 있음 → 광고 코드·ads.txt 를 넣지 않았음', !CFG.contactEmail && '문의 메일(contactEmail)이 비어 있음'].filter(Boolean)) console.log('알림:', w);
if (problems.length) { console.error(`\n고칠 것 ${problems.length}개:\n- ${problems.join('\n- ')}`); process.exit(1); }
