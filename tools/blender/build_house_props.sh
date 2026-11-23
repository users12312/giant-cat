#!/bin/sh
# 거실 놀이 물건(작은 것 + 큰 것 house_props_big.py) + 깨진 조각 → public/models/house-props.glb (참고 사진은 참고그림/물건/, git 에 안 올림)
set -e
cd "$(dirname "$0")/../.."
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
"$B" -b -t ${THREADS:-0} --python tools/blender/house_props.py | grep -E "PROP|TRIS|EXPORTED|Error|rror"
npx -y gltfpack@0.24.0 -i _원본모델/house/house-props.glb -o public/models/house-props.glb -cc -kn -km -ke
ls -la public/models/house-props.glb
