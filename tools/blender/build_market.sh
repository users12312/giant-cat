#!/bin/sh
# 시장 1차 판(시장-설계 v2): 질감(market_tex.py, Poly Haven CC0 결) → 움직이는 물건 18종(market_props.py) → 짓기·빛 굽기(market_bake.py = market_build·parts·stalls·roof) → gltfpack
# 결과: public/models/market.glb · market-lm-o/s/n.webp(밖·남·북) · market-meta.json · market-props.glb(움직이는 물건 18종 + 진열 장식 market_deco)  (미리보기 lab/market.html)
# 사용: sh tools/blender/build_market.sh [lm=3072] [samples=384] [nobake=1] [margin=0.0015] [pack=AABB] [endlm=2048] [endsamples=512]   (THREADS=4 로 스레드 제한, GTX 1660 에서 lm=3072 samples=1500 전체 약 14분)
# 상인 손 도구만: ONLY=tools sh tools/blender/build_market.sh
# 끝 장면 세트(지붕 위 동네, market_end_tex·build·town·bake.py → market-end.glb · market-end-lm.webp · market-end-meta.json)만: ONLY=end sh tools/blender/build_market.sh
set -e
cd "$(dirname "$0")/../.."
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
W=_원본모델/market
if [ "$ONLY" = "tools" ]; then # 상인 손 도구 3종(market_tools.py: 물바가지·부채·빗자루) → public/models/market-tools.glb
  "$B" -b --python tools/blender/market_tools.py | grep -E "TOOL|EXPORTED|rror"
  npx -y gltfpack@0.24.0 -i $W/market-tools.glb -o public/models/market-tools.glb -cc -kn -km
  ls -la public/models/market-tools.glb; exit 0
fi
python tools/blender/house_tex.py > /dev/null
python tools/blender/market_tex.py > /dev/null
if [ "$ONLY" != "end" ]; then
"$B" -b -t ${THREADS:-0} --python tools/blender/market_props.py | grep -E "PROP|TRIS|EXPORTED|Error|rror"
"$B" -b -t ${THREADS:-0} --python tools/blender/market_bake.py -- "$@" | grep -E "PALETTE|TRIS|MATS|BAKED|SAVED|EXPORTED|META|Error|rror"
npx -y gltfpack@0.24.0 -i $W/market.glb -o public/models/market.glb -cc -kn -km -ke -kv -vtf   # -kv: 라이트맵 UV(두 번째) 지키기
npx -y gltfpack@0.24.0 -i $W/market-props.glb -o public/models/market-props.glb -cc -kn -km -ke
fi
python tools/blender/market_end_tex.py > /dev/null
"$B" -b -t ${THREADS:-0} --python tools/blender/market_end_bake.py -- "$@" | grep -E "CULL|TRIS|LMUV|BAKED|SAVED|EXPORTED|META|Error|rror"
npx -y gltfpack@0.24.0 -i $W/market-end.glb -o public/models/market-end.glb -cc -kn -km -ke -kv -vtf
ls -la public/models/market*
