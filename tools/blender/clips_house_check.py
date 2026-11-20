# 집고양이 동작 점검(굽기 전에 숫자로): 프레임마다 발끝·앞발끝 위치, 바닥 뚫음, 디딘 발 미끄러짐, IK 못 닿음.
# 사용: blender -b --python tools/blender/clips_house_check.py -- <rig.blend> <clip,clip> [every=2]
#   rest 만 주면 쉼 자세 뼈 위치를 찍음. 출력 단위 = 모델 단위(청년냥 약 0.3 m).
import bpy, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from mathutils import Vector
import anim_core as A, clips

argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(argv[0]))
names = argv[1].split(',')
every = int(argv[2]) if len(argv) > 2 else 2
rig = A.Rig(bpy.data.objects['CatRig'])
TIPS = {'HL': 'toe_L', 'HR': 'toe_R', 'FL': 'ftoe_L', 'FR': 'ftoe_R'}


def tip(b):
    w = rig.world(b)
    return w.translation + w.to_3x3() @ Vector((0, rig.len[b], 0))


def low_points():
    """몸에서 가장 낮을 법한 점들(가슴·배·엉덩이 아래, 팔꿈치·무릎)의 z"""
    out = {}
    for b in ('chest', 'spine2', 'spine1', 'forearm_L', 'forearm_R', 'shin_L', 'shin_R', 'head', 'tail5'):
        out[b] = rig.world(b).translation.z
    return out


if names == ['rest']:
    rig.reset()
    for b in rig.order:
        h = rig.world(b).translation; t = tip(b)
        print('%-12s head (%6.3f %6.3f %6.3f)  tail (%6.3f %6.3f %6.3f)' % (b, *h, *t))
    sys.exit(0)

def to_world(nm, f, v):
    """뿌리가 움직이는 동작(멈추기·돌기)은 게임이 옮길 뿌리만큼 되돌려 '세상 좌표'로 미끄러짐을 잼"""
    import clips_house_gen as G, math
    if nm.startswith('walk_stop'):
        return Vector((v.x, v.y - G.stop_dist(f), v.z))
    if nm.startswith('turn_'):
        a = G.turn_angle(f, math.radians(90 if nm == 'turn_l' else -90))
        c, s = math.cos(a), math.sin(a)
        return Vector((v.x * c - v.y * s, v.x * s + v.y * c, v.z))
    return v


for nm in names:
    clip = clips.ALL[nm]
    n = clip['frames']
    prev = {}
    print('== %s (%d frames)' % (nm, n))
    for f in range(0, n + (0 if clip.get('loop') else 1)):
        miss = A.pose_frame(rig, clip, f)
        p = {k: to_world(nm, f, tip(b)) for k, b in TIPS.items()}
        slide = {k: ((p[k] - prev[k]).xy.length if k in prev and p[k].z < 0.03 and prev[k].z < 0.03 else 0) for k in p}
        hock = {k: rig.world(b).translation.z for k, b in (('hockL', 'foot_L'), ('hockR', 'foot_R'), ('elbL', 'forearm_L'), ('elbR', 'forearm_R'))}
        bad = [k for k in p if p[k].z < -0.01] + [k for k, z in hock.items() if z < 0.03] + ['slide:' + k for k in p if slide[k] > 0.004] + \
              ['miss:' + k for k in miss if miss[k] > 0.005]
        prev = p
        if f % every == 0 or bad:
            hz = rig.world('hips').translation
            ch = rig.world('chest').translation
            print('%3d hips(%5.2f %5.2f) chest(%5.2f %5.2f) ' % (f, hz.y, hz.z, ch.y, ch.z) +
                  ' '.join('%s(%5.2f %5.2f %5.2f)' % (k, v.x, v.y, v.z) for k, v in p.items()) +
                  ('  !! ' + ' '.join(bad) if bad else ''))
