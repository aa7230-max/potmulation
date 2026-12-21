#!/bin/bash
# 라이브 Pages가 patch-manifest.json과 같은지: 버전 일치 + 핵심 파일 해시 일치
cd "$(dirname "$0")/.."; B=https://aa7230-max.github.io/potmulation
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do LV=$(curl -s "$B/version.json?x=$RANDOM" | python3 -c "import sys,json;print(json.load(sys.stdin)['v'])" 2>/dev/null); MV=$(python3 -c "import json;print(json.load(open('patch-manifest.json'))['v'])"); [ "$LV" = "$MV" ] && break; sleep 15; done
LMV=$(curl -s "$B/patch-manifest.json?x=$RANDOM" | python3 -c "import sys,json;print(json.load(sys.stdin)['v'])" 2>/dev/null)
echo "local manifest v=$MV | live version.json v=$LV | live manifest v=$LMV"
python3 - <<'PY'
import json, hashlib, urllib.request, random
m = json.load(open('patch-manifest.json')); bad = 0
for f in ['index.html', 'game.js', 'linechar.js', 'hand_worker.js', 'lib/three/build/three.module.js']:
    b = urllib.request.urlopen(f"https://aa7230-max.github.io/potmulation/{f}?x={random.random()}").read()
    ok = hashlib.sha256(b).hexdigest()[:16] == m['files'][f]['sha256']; bad += not ok; print(("OK  " if ok else "DIFF"), f)
print("live matches manifest" if not bad else f"{bad} files differ")
PY
