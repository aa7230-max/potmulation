#!/bin/bash
# 팟뮬레이션 출시: 경로 검사 → version.json·patch-manifest.json 같은 버전으로 갱신 → 커밋·푸시 → 라이브 확인
# 사용: bash tools/release.sh "v26: 바뀐 내용 한 줄"   (저장소 맨 위 폴더에서 실행)
set -e; cd "$(dirname "$0")/.."
[ -n "$1" ] || { echo '변경 내용을 한 줄로 적어 주세요: bash tools/release.sh "v26: ..."'; exit 1; }
git pull -q --ff-only origin main || { echo "main이 앞서 있어요. 먼저 git pull로 합친 뒤 다시 실행하세요"; exit 1; }
grep -q cdn.jsdelivr index.html && { echo "index.html에 CDN 주소가 남아 있어요 (./lib/three/ 로 바꿔야 앱에서 열려요)"; exit 1; }
for f in $(grep -o '\./lib/three/[^"]*\.js' index.html); do [ -f "$f" ] || { echo "없는 파일: $f"; exit 1; }; done
for f in $(grep -ho "three/addons/[^'\"]*" game.js | sort -u); do [ -f "lib/three/jsm/${f#three/addons/}" ] || { echo "없는 애드온: $f"; exit 1; }; done
cp game.js /tmp/_chk.mjs && node --check /tmp/_chk.mjs
V=$(date +%s)
python3 - "$V" "$1" <<'PY'
import sys, os, hashlib, json
v, note = sys.argv[1], sys.argv[2]; files = {}
for root, dirs, fs in os.walk('.'):
    dirs[:] = [d for d in dirs if d != '.git']
    for f in fs:
        p = os.path.join(root, f)[2:]
        if p in ('version.json', 'patch-manifest.json'): continue
        b = open(p, 'rb').read(); files[p] = {"bytes": len(b), "sha256": hashlib.sha256(b).hexdigest()[:16]}
json.dump({"v": v, "note": note}, open('version.json', 'w'), ensure_ascii=False)
json.dump({"v": v, "note": note, "files": dict(sorted(files.items()))}, open('patch-manifest.json', 'w'), ensure_ascii=False, indent=1)
print("manifest files:", len(files))
PY
git add -A && git commit -qm "$1" && git push -q origin main && git log --oneline -1
echo "1~2분 뒤 라이브 확인: bash tools/livecheck.sh"
