# 리깅 GLB 원본 모습 렌더(투명 X): 옆·앞·위 + 와이어 없음
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import lib
a = sys.argv[sys.argv.index('--') + 1:]
lib.reset(); arm, mesh = lib.import_glb(a[0])
lib.setup_render((480, 400))
ps = lib.render_views([mesh], os.path.abspath(a[1]), ('side', 'front', 'top', 'q34'))
lib.montage(ps, os.path.abspath(a[1]) + '.png', cols=4)
