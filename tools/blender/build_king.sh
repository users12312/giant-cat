#!/bin/sh
# 왕냥 전체 다시 만들기 (CAT=king → rig_def_king): 뼈대·가중치 → 보정 키 → LOD 3개 → gltfpack → public/models/cat-king*
set -e
cd "$(dirname "$0")/../.."
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
W=_원본모델/work-king; K=_원본모델/meshy/왕냥-리깅-캐릭터.glb
export CAT=king
mkdir -p $W
"$B" -b --python tools/blender/rig_build.py -- $K $K $W/king_rig.blend | grep -E "SAVED|BLINK|Error"
"$B" -b --python tools/blender/corrective.py -- $W/king_rig.blend | grep -E "CORRECTIVE|Error"
for x in "cat-king 0.93" "cat-king-lod1 0.2865" "cat-king-lod2 0.0955"; do
  set -- $x
  "$B" -b --python tools/blender/export.py -- $W/king_rig.blend $W/$1.glb $2 | grep -E "TRIS|EXPORTED|Error"
  npx -y gltfpack@0.24.0 -i $W/$1.glb -o public/models/$1.glb -cc -kn -km -ke -ac -ar 14 -vp 16
done
ls -la public/models
