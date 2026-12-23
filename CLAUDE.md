# 이 프로젝트에서 지킬 것 (팟뮬레이션 · aa7230-max/potmulation)

프리렌풍 파괴 마법 3D 모바일 게임. three.js 0.160, 빌드 없이 파일 그대로 GitHub Pages(https://aa7230-max.github.io/potmulation/)에서 돌아가고, 안드로이드 앱 「팟뮤레이션」(com.seacat.potmulation)은 이 주소를 캐시 없이 불러와서 **main에 푸시하면 앱도 바로 바뀜**.

## 자주 사용하는 명령
- 로컬 실행: `python3 -m http.server 8777` → http://localhost:8777/  (연습장: `?lab=ik`, `?lab=tiny`)
- 문법 검사: `cp game.js /tmp/c.mjs && node --check /tmp/c.mjs`
- 출시: `bash tools/release.sh "v26: 바뀐 내용"` (버전 파일·매니페스트 갱신 + 커밋 + 푸시)
- 라이브 확인: `bash tools/livecheck.sh` (라이브 버전·파일 해시가 매니페스트와 같은지)
- 디버그 훅: 브라우저 콘솔 `window.__sb` (P, boss(), summonBoss, setTiny, SW, castWarp …), 고정 카메라 `window.__camFix = {p:[x,y,z], l:[x,y,z]}`

## 폴더 구조
- `index.html` 화면 껍데기·버튼·CSS (three는 `./lib/three/`, CDN 금지 — 앱에서 안 열림)
- `game.js` 게임 전부 (지형·건물·스킬·보스·스토리·작아진 마법사 모드)
- `real.js` 실사풍 재질·연기·빛·모델 (설정에서 끄면 안 불러 쓰고 예전 만화풍)
- `city.js` 도시 · `action.js` 칼·대시 효과 · `ruins.js` 마법문·동굴 장식 · `quest.js` 퀘스트 안내 · `music.js` 배경음 · `net.js` 온라인 연결 · `disaster.js` 시민·불·폐허·버섯구름 · `reaper.js` 영역전개 해골 · `space.js` 우주·지구·초신성 (v42~44, 자세한 규칙은 HANDOFF.md)
- `linechar.js` 주인공 선 캐릭터(뮤즈) 리그·애니메이션
- `hand_worker.js` 손 인식 워커, `voice.js` 음성 시전
- `lib/` three.js, MediaPipe(Apache-2.0) — 수정 금지
- `tools/` 출시·라이브 확인 스크립트

## 작업 규칙
- 고치기 전에 계획부터 단톡방(Ai 단톡)에 담당·범위 선언. **같은 파일 동시 수정 금지** — game.js는 한 번에 한 에이전트만.
- 큰 기능은 브랜치(`feat/…`)에서, main 머지·배포는 승룡님 확인 후. 승룡님이 직접 지시한 건 바로 main 가능.
- 시작 전 꼭 `git pull` (다른 에이전트가 main을 고쳤을 수 있음).
- 고친 뒤 실행해 보고 결과·용량 증가(KB)를 보고. 새 텍스처·모델 파일은 기본 0개.
- 무료만. 설치·가입·결제는 승룡님 승인 없이 금지. 원작 에셋·코드·캐릭터 복제 금지(원리만).
- 커밋 메시지는 한국어로 짧게. 비밀값(키스토어·토큰) 커밋 금지.
- 쾌적함 우선: 패드(1280×800)에서 가볍게.

## 공유 범위
- [x] 팀 공유: 클로드, 뮤즈, 피클, 클로드코드 (이 파일·tools/ 모두)
- [ ] 나만 쓰기: 없음
