#!/bin/sh
# 새 광부 고양이 전체 다시 만들기: 블렌더(자르기·뼈대·단계 3개·떼어 낸 꼬리) → gltfpack(meshopt 압축) → public/models/miner-cat*.glb
# 원본: 참고그림/캐릭터-원본.glb (바꾸지 않음). 중간 파일: _원본모델/miner-cat/ (git 에 안 올라감)
set -e
cd "$(dirname "$0")/../.."
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
W=_원본모델/miner-cat
"$B" -b --python tools/blender/miner_cat_build.py -- ${1:-all} | grep -E "CUT|BODY|EYES|TAIL|NEAR|EXPORTED|LOD|Error|rror"
for n in miner-cat miner-cat-lod1 miner-cat-lod2 miner-cat-tail; do
  npx -y gltfpack@0.24.0 -i $W/$n.glb -o public/models/$n.glb -cc -kn -km -ke -noq
done
ls -la public/models/miner-cat*
