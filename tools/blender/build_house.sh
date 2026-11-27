#!/bin/sh
# 거실 품질 견본 다시 만들기: 질감(PIL) → 방 짓기·빛 굽기(Cycles) → 집사(Quaternius CC0) → gltfpack(meshopt) → public/models/house-*
# 받은 자산(먼저 _원본모델/house/dl/ 에 둠, git 에 안 올라감): Poly Haven 질감·화분(ph/, plant2/), Quaternius 몸·머리·동작(q/)
# 11-27: 복도·아이방(house_kids.py)도 같은 장면에서 굽고 house-kids.glb · house-kids-lm.webp · house-kids-meta.json 을 따로 냄
# 11-28: 서재(house_study.py) → house-study.glb · house-study-lm.webp · house-study-meta.json (복도·아이방·서재만 다시: kidsonly=1)
# 사용: sh tools/blender/build_house.sh [lm=3072] [samples=384] [cpu=1]  (11-23 LDK: 식탁·주방 house_kitchen.py · 그 밖 house_more.py, GTX 1660 에서 굽기 약 5분)   (THREADS=4 로 스레드 제한)   그 뒤 Cycles 참고 렌더: blender -b _원본모델/house/house.blend --python tools/blender/house_ref.py
set -e
cd "$(dirname "$0")/../.."
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
W=_원본모델/house
python tools/blender/house_tex.py
"$B" -b -t ${THREADS:-0} --python tools/blender/house_bake.py -- "$@" | grep -E "TRIS|BAKED|SAVED|EXPORTED|Error|rror"
"$B" -b -t ${THREADS:-0} --python tools/blender/house_person.py | grep -E "FACE|SEAT|TRIS|EXPORTED|Error|rror"
npx -y gltfpack@0.24.0 -i $W/house-room.glb -o public/models/house-room.glb -cc -kn -km -ke -kv -vtf
npx -y gltfpack@0.24.0 -i $W/house-kids.glb -o public/models/house-kids.glb -cc -kn -km -ke -kv -vtf  # 11-27 복도·아이방(house_kids.py, 판 시작 뒤 받음)
npx -y gltfpack@0.24.0 -i $W/house-study.glb -o public/models/house-study.glb -cc -kn -km -ke -kv -vtf  # 11-28 서재(house_study.py, 문 열 때 받음)
npx -y gltfpack@0.24.0 -i $W/house-person.glb -o public/models/house-person.glb -cc -kn -km -ke
ls -la public/models/house-*
