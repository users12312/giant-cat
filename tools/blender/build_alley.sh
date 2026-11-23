#!/bin/sh
# 끝 장면 골목 세트장: 질감(house_tex.py 13~16) → 짓기·빛 굽기(alley_bake.py) → gltfpack → public/models/alley.glb · alley-lm.webp · alley-meta.json
# 받은 질감(Poly Haven CC0, _원본모델/house/dl/ph/): brick_wall_02 · asphalt_02 · concrete_floor_01 · beige_wall_001
# 사용: sh tools/blender/build_alley.sh [lm=2048] [samples=256]   (THREADS=4 로 스레드 제한)
set -e
cd "$(dirname "$0")/../.."
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
python tools/blender/house_tex.py > /dev/null
"$B" -b -t ${THREADS:-0} --python tools/blender/alley_bake.py -- "$@" | grep -E "TRIS|BAKED|SAVED|EXPORTED|META|Error|rror"
npx -y gltfpack@0.24.0 -i _원본모델/house/alley.glb -o public/models/alley.glb -cc -kn -km -ke -kv -vtf  # -kv: 라이트맵 UV(두 번째) 지키기
ls -la public/models/alley*
