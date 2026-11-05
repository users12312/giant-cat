# 참고 사진과 우리 화면을 같은 높이로 나란히 붙임: -- <out.png> <img1> <img2> ...
import bpy, sys, array
a = sys.argv[sys.argv.index('--') + 1:]
H = 900
imgs = []
for p in a[1:]:
    im = bpy.data.images.load(p)
    w, h = im.size
    im.scale(max(1, int(w * H / h)), H)
    imgs.append(im)
W = sum(i.size[0] for i in imgs)
buf = array.array('f', [1.0]) * (W * H * 4)
x0 = 0
for im in imgs:
    w = im.size[0]
    px = array.array('f', [0.0]) * (w * H * 4); im.pixels.foreach_get(px)
    for y in range(H):
        buf[(y * W + x0) * 4:(y * W + x0 + w) * 4] = px[y * w * 4:(y + 1) * w * 4]
    x0 += w
out = bpy.data.images.new('cmp', W, H); out.pixels.foreach_set(buf)
out.filepath_raw = a[0]; out.file_format = 'PNG'; out.save()
