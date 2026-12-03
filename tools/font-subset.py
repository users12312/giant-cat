# 게임 글꼴 주아 줄이기(12-04 최적화): 게임 코드(lab·src·shared 의 .ts·.html)에 쓰인 한글·기호만 담은 작은 woff2 를 만든다.
#  → src/ui/font/jua-game.woff2 + jua-game.css(unicode-range = 담은 글자만) + jua-full.css(전체 한글 파일, 주아에 있는 글자 범위만)
#  src/ui/juaFont.ts 가 jua-full → @fontsource 라틴 → jua-game 차례로 불러, 같은 이름 @font-face 는 뒤에 온 것이 먼저 쓰이므로
#  담긴 글자는 작은 파일, 라틴 글자는 예전처럼 라틴 파일, 목록에 없는 한글(새로 쓴 글이 아직 안 담겼을 때)만 전체 파일에서 그린다 = 모양은 같음.
# 게임 글을 고친 뒤 다시 돌리면 좋음(안 돌려도 깨지지 않고 그 글자 때문에 전체 파일을 받을 뿐): python tools/font-subset.py
import os, sys
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = os.path.join(ROOT, 'node_modules', '@fontsource', 'jua', 'files')
SRC = os.path.join(FILES, 'jua-korean-400-normal.woff2')
OUT = os.path.join(ROOT, 'src', 'ui', 'font')
NL = chr(10)

chars = set()
for d in ('lab', 'src', 'shared'):
    for dp, _, fs in os.walk(os.path.join(ROOT, d)):
        for f in fs:
            if f.endswith(('.ts', '.html')):
                chars.update(c for c in open(os.path.join(dp, f), encoding='utf-8').read() if ord(c) > 0x7e)
cmap = TTFont(SRC).getBestCmap()
LATIN = TTFont(os.path.join(FILES, 'jua-latin-400-normal.woff2')).getBestCmap()  # 라틴 파일에 있는 글자는 예전처럼 라틴 파일 모양
keep = sorted(ord(c) for c in chars if ord(c) in cmap and ord(c) not in LATIN)

opt = subset.Options(); opt.flavor = 'woff2'; opt.layout_features = ['*']; opt.name_IDs = ['*']; opt.notdef_outline = True
font = TTFont(SRC)
sub = subset.Subsetter(opt); sub.populate(unicodes=keep); sub.subset(font)
os.makedirs(OUT, exist_ok=True)
font.flavor = 'woff2'; font.save(os.path.join(OUT, 'jua-game.woff2'))


def ranges(cps):  # unicode-range: 이어진 글자는 범위로
    out, i = [], 0
    while i < len(cps):
        j = i
        while j + 1 < len(cps) and cps[j + 1] == cps[j] + 1: j += 1
        out.append('U+%x' % cps[i] if i == j else 'U+%x-%x' % (cps[i], cps[j])); i = j + 1
    return ','.join(out)


def face(src, rng):
    return NL.join(['@font-face {', "  font-family: 'Jua';", '  font-style: normal;', '  font-display: swap;', '  font-weight: 400;',
                    '  src: ' + src + ';', '  unicode-range: ' + rng + ';', '}', ''])


open(os.path.join(OUT, 'jua-game.css'), 'w', encoding='utf-8', newline=NL).write(
    '/* tools/font-subset.py 가 만듦 — 손으로 고치지 않음. 게임 글에 쓰인 글자 %d 개만 담은 주아(맨 뒤에 선언돼 먼저 쓰임) */' % len(keep) + NL
    + face("url(./jua-game.woff2) format('woff2')", ranges(keep)))
# 전체 한글 파일도 범위를 붙여 다시 선언: @fontsource 파일엔 범위가 없어, 주아에 아예 없는 글자(화살표·이모지 등)가 화면에 나오면
# 그것 때문에 370KB 를 받았다가 결국 시스템 글꼴로 그렸음. 범위를 주아에 있는 글자로만 = 그런 글자는 바로 시스템 글꼴(예전과 같은 모양)
# 작은 파일·라틴 글자는 범위에서 뺌: 범위가 겹치면 크롬은 작은 파일을 받는 동안 다음 후보(전체 파일)도 같이 받아 버림
open(os.path.join(OUT, 'jua-full.css'), 'w', encoding='utf-8', newline=NL).write(
    '/* tools/font-subset.py 가 만듦 — 손으로 고치지 않음. 전체 한글 주아(@fontsource 파일 그대로), 주아에 있는 글자 범위만 */' + NL
    + face("url(@fontsource/jua/files/jua-korean-400-normal.woff2) format('woff2'), url(@fontsource/jua/files/jua-korean-400-normal.woff) format('woff')",
           ranges(sorted(c for c in cmap if c > 0x7e and c not in LATIN and c not in set(keep)))))
print('글자 %d 개 · %d KB' % (len(keep), os.path.getsize(os.path.join(OUT, 'jua-game.woff2')) // 1024), file=sys.stderr)
