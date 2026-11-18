#!/bin/sh
# 청년냥 전체 다시 만들기: 뼈대·가중치 → 보정 키 → LOD 3개 내보내기 → 텍스처 이음새 고르기 → gltfpack 압축 → public/models
set -e
cd "$(dirname "$0")/../.."
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
W=_원본모델/work
"$B" -b --python tools/blender/rig_build.py -- _원본모델/meshy/청년냥-리깅-캐릭터.glb _원본모델/meshy/청년냥-원본.glb $W/cat_rig.blend | grep -E "SAVED|BLINK|Error"
"$B" -b --python tools/blender/corrective.py -- $W/cat_rig.blend | grep -E "CORRECTIVE|Error"
for x in "cat-adult 1" "cat-adult-lod1 0.2865" "cat-adult-lod2 0.0955"; do
  set -- $x
  "$B" -b --python tools/blender/export.py -- $W/cat_rig.blend $W/$1.glb $2 | grep -E "TRIS|EXPORTED|Error"
done
# 텍스처 이음새 고르기(같은 색 그림을 세 GLB 에 넣음, 쓰는 법은 seam_level.py 머리말)
python tools/blender/seam_level.py --color $W/cat_color.png $W/cat-adult.glb $W/cat-adult-lod1.glb $W/cat-adult-lod2.glb
for x in "cat-adult 1" "cat-adult-lod1 0.2865" "cat-adult-lod2 0.0955"; do
  set -- $x
  npx -y gltfpack@0.24.0 -i $W/$1.glb -o public/models/$1.glb -cc -kn -km -ke -ac -ar 14 -vp 16
done
ls -la public/models
