# GLB 안 그림(webp)만 다시 압축해 바꿔 넣기(12-04 최적화). 모양·재질·meshopt 압축 자료는 바이트 그대로 옮기고 자리(오프셋)만 다시 셈.
# 사용: python tools/glb-retex.py <in.glb> <out.glb> <품질> [그림이름 ...]   (이름을 안 주면 30KB 넘는 그림 모두, 노멀맵(_nor)은 뺌)
#  품질 = webp 손실 압축 품질(0~100). 더 커지면(이득 없으면) 원래 그림을 그대로 둠.
# 바꾼 뒤엔 같은 시점 사진으로 다른 픽셀이 1% 이하인지 확인(tools/retex-shots.mjs).
import io, json, struct, sys
from PIL import Image


def read_glb(path):
    b = open(path, 'rb').read()
    assert b[:4] == b'glTF'
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    bl, bt = struct.unpack('<II', b[20 + jl:28 + jl])
    assert bt == 0x004E4942
    return j, bytearray(b[28 + jl:28 + jl + bl])


def write_glb(path, j, bin_):
    js = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    js += b' ' * ((4 - len(js) % 4) % 4)
    bin_ = bytes(bin_) + b'\0' * ((4 - len(bin_) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(bin_)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)


def main():
    src, dst, q = sys.argv[1], sys.argv[2], int(sys.argv[3])
    names = set(sys.argv[4:])
    j, bin_ = read_glb(src)
    # buffer 0 = GLB 안 자료. meshopt 압축 자료(확장 안 buffer 0) 와 보통 bufferView(buffer 0) 를 모두 조각으로
    segs = []  # (옛 시작, 길이, 갱신 함수)
    for i, bv in enumerate(j['bufferViews']):
        if bv.get('buffer', 0) == 0:
            segs.append((bv.get('byteOffset', 0), bv['byteLength'], ('bv', i)))
        ext = bv.get('extensions', {}).get('EXT_meshopt_compression')
        if ext and ext.get('buffer', 0) == 0:
            segs.append((ext.get('byteOffset', 0), ext['byteLength'], ('mo', i)))
    segs.sort()
    for a, b in zip(segs, segs[1:]):
        assert a[0] + a[1] <= b[0], '조각이 겹침 — 이 파일은 손대지 않음'
    # 다시 압축할 그림 → bufferView 번호
    repl = {}
    for im in j.get('images', []):
        if 'bufferView' not in im: continue
        bv = j['bufferViews'][im['bufferView']]
        old = bytes(bin_[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
        nm = im.get('name', '')
        if names and nm not in names: continue
        if not names and (len(old) < 30000 or '_nor' in nm): continue
        if im.get('mimeType') != 'image/webp': continue
        img = Image.open(io.BytesIO(old)); img.load()
        mode = 'RGBA' if img.mode in ('RGBA', 'LA') else 'RGB'
        o = io.BytesIO(); img.convert(mode).save(o, 'WEBP', quality=q, method=6)
        new = o.getvalue()
        if len(new) < len(old):
            repl[im['bufferView']] = new
            print('%s %dKB -> %dKB' % (nm, len(old) // 1024, len(new) // 1024), file=sys.stderr)
    out = bytearray()
    for off, ln, (kind, i) in segs:
        out += b'\0' * ((16 - len(out) % 16) % 16)  # 16 바이트 맞춤(meshopt·접근자 정렬 넉넉히)
        bv = j['bufferViews'][i]
        if kind == 'bv':
            data = repl.get(i, bytes(bin_[off:off + ln]))
            bv['byteOffset'] = len(out); bv['byteLength'] = len(data)
        else:
            data = bytes(bin_[off:off + ln])
            bv['extensions']['EXT_meshopt_compression']['byteOffset'] = len(out)
        out += data
    j['buffers'][0]['byteLength'] = len(out)
    write_glb(dst, j, out)
    print('%s: %dKB -> %dKB' % (dst, (28 + len(bin_)) // 1024, len(open(dst, 'rb').read()) // 1024), file=sys.stderr)


main()
