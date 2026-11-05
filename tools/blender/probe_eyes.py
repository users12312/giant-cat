# 눈 찾기: 얼굴 앞쪽 점의 텍스처 색으로 눈(검은 동공·노란 홍채)을 골라 눈알 구를 맞춤
import bpy, sys, os, array
sys.path.insert(0, os.path.dirname(__file__))
from mathutils import Vector


def find_eyes(mesh):
    img = next(n.image for n in mesh.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.image.colorspace_settings.name != 'Non-Color')
    W, H = img.size
    px = array.array('f', [0.0]) * (W * H * 4); img.pixels.foreach_get(px)
    uv = mesh.data.uv_layers.active.data
    col = {}
    for poly in mesh.data.polygons:
        for li in poly.loop_indices:
            vi = mesh.data.loops[li].vertex_index
            if vi in col: continue
            u, v = uv[li].uv
            x = min(W - 1, max(0, int(u * W))); y = min(H - 1, max(0, int(v * H)))
            k = (y * W + x) * 4
            col[vi] = (px[k], px[k + 1], px[k + 2])
    off = Vector(mesh.get('off'))
    eyes = {1: [], -1: []}
    for v in mesh.data.vertices:
        q = v.co - off
        if not (q.y < -0.78 and 0.955 < q.z < 1.15): continue
        r, g, b = col.get(v.index, (1, 1, 1))
        lum = 0.3 * r + 0.6 * g + 0.1 * b
        sat = max(r, g, b) - min(r, g, b)
        dark = lum < 0.12
        iris = abs(r - g) < 0.10 and g > b + 0.06 and lum > 0.12
        if dark or iris:
            s = 1 if q.x > -0.04 else -1
            eyes[s].append(v.index)
    return eyes, col


if __name__ == '__main__':
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(sys.argv[sys.argv.index('--') + 1]))
    m = bpy.data.objects['cat']
    eyes, col = find_eyes(m)
    off = Vector(m['off'])
    for s, ids in eyes.items():
        P = [m.data.vertices[i].co - off for i in ids]
        if not P: print('none', s); continue
        c = sum(P, Vector()) / len(P)
        print('EYE', s, len(P), 'center', tuple(round(x, 3) for x in c),
              'x', round(min(p.x for p in P), 3), round(max(p.x for p in P), 3),
              'z', round(min(p.z for p in P), 3), round(max(p.z for p in P), 3),
              'y', round(min(p.y for p in P), 3), round(max(p.y for p in P), 3))
