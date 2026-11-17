#!/bin/sh
# 오르기 발판·시작 풀밭 소품 3D 모델 다시 만들기: 블렌더(climb_props_build.py + climb_village.py, 메타볼 → 메시 → 꼭짓점 색·AO) → gltfpack(meshopt 압축) → public/models/climb-props.glb
# 중간 파일: _원본모델/climb/ (git 에 안 올라감). 게임 쪽: lab/climb/climbProps.ts
set -e
cd "$(dirname "$0")/../.."
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
W=_원본모델/climb
"$B" -b --python tools/blender/climb_props_build.py | grep -E "ITEM|EXPORTED|Error|rror"
npx -y gltfpack@0.24.0 -i $W/climb-props.glb -o public/models/climb-props.glb -cc -kn -km
ls -la public/models/climb-props.glb
