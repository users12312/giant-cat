# 거실 품질 견본: Cycles 참고 렌더(굽지 않은 진짜 빛 계산) — 게임 화면 사진과 나란히 놓고 얼마나 가까운지 본다.
# 사용: blender -b _원본모델/house/house.blend --python tools/blender/house_ref.py -- [views=eye,back,room] [w=1600] [h=900] [samples=256] [cat=1] [butler=1] [tag=]
# 고양이: _원본모델/work/cat-adult.glb(압축 전, 읽기만) 를 식빵 자세로, three 의 createCat 과 같은 크기 규칙(쉬는 자세 가장 긴 수평 길이 = length).
# 집사: public/models/house-person.glb(house_person.py 결과)를 앉은 자세로.
import bpy, sys, os, math, json
from mathutils import Vector
sys.path.insert(0, os.path.dirname(__file__))
import house_lib as H

args = dict(a.split('=') for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
META = json.load(open(os.path.join(H.ROOT, 'public', 'models', 'house-meta.json'), encoding='utf-8'))
OUT = os.path.join(H.ROOT, 'shots', 'house')
os.makedirs(OUT, exist_ok=True)


def B(v):
    """three 좌표 → 블렌더 좌표"""
    return Vector((v[0], -v[2], v[1]))


def place_glb(path, pos, face, action_hint, frame, length=None):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    roots = [o for o in new if o.parent is None]
    arm = next((o for o in new if o.type == 'ARMATURE'), None)
    meshes = [o for o in new if o.type == 'MESH' and any(md.type == 'ARMATURE' for md in o.modifiers)]
    for o in new:  # 가져오기가 만든 뼈 모양 공(Icosphere) 등은 숨김
        if o.type == 'MESH' and o not in meshes:
            o.hide_render = True
    holder = bpy.data.objects.new('holder', None); H.link(holder)
    for r in roots:
        r.parent = holder
    sc = bpy.context.scene

    def pose(hint):
        if arm and arm.animation_data is not None:
            act = next((a for a in bpy.data.actions if a.name.lower().startswith(hint)), None) or \
                next((a for a in bpy.data.actions if hint in a.name.lower()), None)
            if act:
                for t in arm.animation_data.nla_tracks:  # 가져오기가 만든 NLA 줄이 모두 섞이므로 끔
                    t.mute = True
                arm.animation_data.action = act
                if hasattr(arm.animation_data, 'action_slot') and act.slots:
                    arm.animation_data.action_slot = act.slots[0]
                return act
        return None

    k = 1.0
    if length:
        pose('idle_stand') or pose('idle')
        sc.frame_set(0); bpy.context.view_layer.update()
        lo, hi = bbox(meshes)
        k = length / max(hi.x - lo.x, hi.y - lo.y)
    act = pose(action_hint)
    print('POSE', path.split(os.sep)[-1], act.name if act else None)
    sc.frame_set(frame)
    holder.scale = (k, k, k)
    holder.rotation_euler = (0, 0, math.atan2(face[0], face[1]))  # three 앞(+z) = 블렌더 -y. face = three (dx, dz)
    bpy.context.view_layer.update()
    lo, hi = bbox(meshes)
    print('BBOX', [round(x, 3) for x in (hi - lo)], 'k', round(k, 4), 'act', arm.animation_data.action.name if arm else None, 'frame', sc.frame_current)
    holder.location = B(pos) - Vector((0, 0, lo.z - holder.location.z)) if length else B(pos)
    for o in meshes:
        o.visible_shadow = True
    return holder


def bbox(meshes):
    dg = bpy.context.evaluated_depsgraph_get()
    lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for o in meshes:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        mw = o.matrix_world
        for v in me.vertices:
            p = mw @ v.co
            lo = Vector(map(min, lo, p)); hi = Vector(map(max, hi, p))
        ev.to_mesh_clear()
    return lo, hi


def camera(v, w, h):
    cd = bpy.data.cameras.new('cam')
    cam = H.link(bpy.data.objects.new('cam', cd))
    pos, tgt = B(v['pos']), B(v['target'])
    cam.location = pos
    cam.rotation_mode = 'QUATERNION'
    cam.rotation_quaternion = (tgt - pos).to_track_quat('-Z', 'Y')
    asp = w / h
    vf = math.radians(v['vfov'])
    vf = min(max(vf, 2 * math.atan(math.tan(math.radians(v['hfov']) / 2) / asp)), math.radians(72))  # three 쪽 lab/house/houseView.ts 와 같은 규칙
    cd.sensor_fit = 'VERTICAL'
    cd.angle_y = vf
    cd.clip_start = 0.02
    bpy.context.scene.camera = cam
    return cam


def cull_backfaces():
    """three 처럼 뒷면은 카메라에 안 보이게(방 재질만): 카메라 광선 × 뒷면 → 투명. 빛 계산에는 그대로 남음"""
    room = bpy.data.objects.get('room')
    for m in room.data.materials:
        nt = m.node_tree
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        src = out.inputs['Surface'].links[0].from_socket
        geo = nt.nodes.new('ShaderNodeNewGeometry'); lp = nt.nodes.new('ShaderNodeLightPath')
        mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
        nt.links.new(geo.outputs['Backfacing'], mul.inputs[0]); nt.links.new(lp.outputs['Is Camera Ray'], mul.inputs[1])
        tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mx = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(mul.outputs[0], mx.inputs['Fac']); nt.links.new(src, mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], out.inputs['Surface'])


def main():
    sc = bpy.context.scene
    cull_backfaces()
    w, h = int(args.get('w', 1600)), int(args.get('h', 900))
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.cycles.samples = int(args.get('samples', 256))
    if args.get('cpu'):
        sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(args.get('threads', 4))
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.render.image_settings.file_format = 'PNG'
    tm = args.get('tm', 'Khronos PBR Neutral')  # three 기본(NeutralToneMapping)과 같은 색 변환
    sc.view_settings.view_transform = tm
    sc.view_settings.exposure = META['exposure']
    if args.get('cat', '1') == '1':
        c = META['cat']
        place_glb(os.path.join(H.ROOT, '_원본모델', 'work', 'cat-adult.glb'), c['pos'], c['face'], 'loaf', 30, c['length'])
    bp = os.path.join(H.ROOT, 'public', 'models', 'house-person.glb')
    if args.get('butler', '1') == '1' and os.path.exists(bp):
        b = META['butler']
        place_glb(bp, b['pos'], b['face'], 'sitting_idle', 20)
    apt = bpy.data.objects.get('apt_far')
    for name in args.get('views', 'eye,back,room').split(','):
        v = META['views'][name] if name != 'top' else dict(pos=[0, 9, 0.001], target=[0, 0, 0], vfov=32, hfov=32)
        if apt:
            apt.hide_render = name in ('room', 'top')
        cam = camera(v, w, h)
        sc.render.filepath = os.path.join(OUT, f"cycles-{name}{args.get('tag', '')}.png")
        bpy.ops.render.render(write_still=True)
        print('RENDERED', sc.render.filepath)
        bpy.data.objects.remove(cam, do_unlink=True)


if __name__ == '__main__':
    main()
