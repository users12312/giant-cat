#!/bin/sh
# 꾸미기 보상 3D 모델 다시 만들기: 블렌더(cosmetics_build.py, 메타볼 → 메시 → 꼭짓점 색·AO) → gltfpack(meshopt 압축) → public/models/cosmetics.glb
# 중간 파일: _원본모델/cosmetics/ (git 에 안 올라감). 게임 쪽: src/miner/cat2Cos.ts
set -e
cd "$(dirname "$0")/../.."
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
W=_원본모델/cosmetics
"$B" -b --python tools/blender/cosmetics_build.py | grep -E "ITEM|EXPORTED|Error|rror"
npx -y gltfpack@0.24.0 -i $W/cosmetics.glb -o public/models/cosmetics.glb -cc -kn -km
ls -la public/models/cosmetics.glb
