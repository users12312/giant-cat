#!/bin/sh
# 간식 배달 모델 다시 만들기: 블렌더(snacks_build.py: 메타볼 → 메시 → 꼭짓점 색·AO) → gltfpack(meshopt 압축) → public/models/snacks.glb
# 중간 파일: _원본모델/snacks/ (git 에 안 올라감). 게임 쪽: lab/climb/climbSnackView.ts · climbMouth.ts
set -e
cd "$(dirname "$0")/../.."
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
W=_원본모델/snacks
"$B" -b --python tools/blender/snacks_build.py | grep -E "ITEM|EXPORTED|Error|rror"
npx -y gltfpack@0.24.0 -i $W/snacks.glb -o public/models/snacks.glb -cc -kn -km
ls -la public/models/snacks.glb
