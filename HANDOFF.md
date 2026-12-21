# 팟뮬레이션 인수인계 (뮤즈·피클·클로드코드용)

최신 상태가 맨 위예요. 작업 규칙과 명령은 `CLAUDE.md`를 먼저 읽어 주세요.

## 지금 상태 (2026-12-21, v27.1 · 뮤즈)

- 동굴 밖에서는 상승·하강으로 날아다니고, 동굴 안에서만 점프로 바뀜. 빨간 물체는 감시등(비치면 잉크 벌레 떼가 붙어 느려짐). 동굴 입구는 마법사 5명과 무관, 마법문은 편지 3장 필요.

## 지난 상태 (v27 · 뮤즈)

- 🏮 등불 버튼을 누른 채 밀면 등불 켜진 상태로 시선전환 (포인터 캡처).
- 🌍 스테이지 흐름: 보스전 끝나면 동굴 입구(보랏빛 기둥) → 동굴에서 편지 3장 모아 마법문 → 다음 세계에 떨어짐 → 다음 보스전 → 다시 동굴 통과하면 스테이지 클리어. `STAGE`, `stageBossDown`, `stageCaveClear`.
- 🛸 드론 동료가 따라다니며 편지·마법문·동굴 입구 쪽으로 길잡이 빛 점을 쏨.
- 흡수 원리만(에셋·코드 복제 없음): Dark Meadow(빛나는 길잡이·둘러보기), Courier of the Dead(편지 단서·오래 있을수록 개미 거칠어짐), Stray(드론), voxelcraft MIT(빛 느낌).
- 검증: 헤드리스 모바일 412·패드 1280 오류 0, 등불 시선·동굴·편지·다음 세계·클리어 흐름 확인. 실기기 미검증.

## 지난 상태 (v26 · 클로드)

- 기본 모드: 파괴 마법 샌드박스 + 보스전 + 스토리 1~5장 (1장 교단 → 2장 구미호 → 3장 태양 거신 → 4장 균열 → 5장 기계 거신).
- 설정 → 모드: ⚔️ 기본 / 🌙 밤 / 🐾 작아진 마법사. 모드를 바꾸면 다시 시작돼요 (`CFG.gm`, localStorage `potmul_cfg`).
- 🐾 작아진 마법사 (승룡님이 정한 방향: 스트레이 원리 흡수, 공포 탐험)
  - 몸 0.32배, 낮은 카메라, 날기 없음(점프만), 대시는 달리기 속도, 모든 스킬 약하게.
  - 지상(밤 도시): 감시등에 비치면 잉크 벌레 떼 추격 → 빛 문 통과하면 셔터가 닫혀 따돌림. ⤴ 벽 오르기. 🏮 등불.
  - 보랏빛 기둥 아래 통로 → 🕳 지하 세계: 깜깜한 동굴 미로, 등불이 시야, 거대 개미 군단(등불 켜면 멀리서 보임, 대시 소리에 몰려옴), 벌레 알 둥지(밟으면 떼), 바위 틈에 숨기, 끝의 🌀 마법문에 닿으면 클리어 후 지상 복귀.

## 다음 할 일 (승룡님 확인된 순서)

1. 실기기(패드·폰) 프레임 측정: 지상 떼 추격 중, 동굴에서 등불 켠 채로. → 피클 담당 제안.
2. 동굴 다듬기: 비밀 통로(등불로 비추면 금 간 벽이 빛나고 졸트라크로 부숨), 다른 벌레 군단 1종 더, 개미 생김새 다듬기.
3. Must 3 드론 동료 + 퍼즐 (열쇠·배터리, 환풍기 끄고 통과), 쉬는 동작·벽 그림 단서.
4. 마법문 다음: "다른 세계" 장 설계 (아직 미정 — 승룡님과 먼저 정하기).

## 알려진 문제 / 아쉬운 점

- 잉크 벌레가 어두운 바닥에서 잘 안 보임 (빨간 눈 점이 작음).
- 감시등·지하 입구는 아직 플레이어 근처에 무작위 배치 (정식 판 배치 필요).
- 🎯 스킬 휠을 열면 휠 버튼이 🎯 버튼을 일부 덮음 (4초 후 자동 닫힘).
- 잔해 더미는 충돌 없이 통과해서 들어가는 방식.
- 구미호는 정면에서 금속 고양이처럼 보일 수 있음.

## 파일·코드 지도 (game.js 안은 함수 이름으로 검색하세요)

| 무엇 | 어디 |
|---|---|
| 지형 높이, 섬·바다 | `heightAt`, `heightIn`, `seaH`, `buildIsles`, `buildApron`, `crater` |
| 건물·파괴 3단계 | `buildings[]`, `shatter`, `crackStart`, `updateCracks`, `makeRubble`(잔해 숨기) |
| 주인공 이동·물리 | 메인 루프의 `MV`, `P` (pos·vel·dash·grounded), `collideBuildings`, `supportH` |
| 주인공 모양·발 IK | `linechar.js` `createLineHero`, `heroIK` |
| 스킬 | `SKILLS`(맨 위 표), `CASTERS`, `cast`, `zoltraak`, `zoltCharged` |
| 낙하 가속·하늘 고정·광속 | `fallBoost`/`fallK`, `held.sky`, `castWarp`/`updateWarp` |
| 보스 공통·추적 | `summonBoss`, `updateBoss`, `bossHit`, `bossSense`(BT = 보스가 "있다고 생각하는" 내 위치) |
| 2장 구미호 | `summonFox`, `updateFox`, `foxMirror`(분신), `foxPounce` |
| 거울복사(반사) | `castMirror`, `reflectAttack`, `makeDecoy` |
| 스토리 | `STORY` 배열, `storyBegin` |
| 작아진 마법사·밤 | `TINY`, `setTiny`, `setNight` |
| 오르기 | `climbFind`, `climbGo`, `updateClimb` |
| 지상 추격 | `SW`, `swarmAlarm`, `updateSwarm`, `updateLamp`(등불) |
| 지하 세계 | `CAVE`, `caveBuild`(미로·개미·둥지·바위 틈·마법문), `caveEnter`/`caveExit`, `updateCave`, `collideCave` — 동굴은 x=4000(`CAVE_OX`)에 지어 지상 물체가 안 보이게 함 |
| 손 인식 | `hand_worker.js` + game.js `handProcess` 주변 (MediaPipe, 제스처: 다섯·하나·셋·넷·주먹·핀치·🤟·브이·엄지) |
| 설정·버튼 | `index.html` (#sk, #ud, #skp, #skyh, #climb, #lamp, #setp), game.js `syncSet` |
| 온라인 | PeerJS, `pres`, `ghosts` |

## 테스트 방법

- 로컬: `python3 -m http.server 8777` → `http://localhost:8777/?lab=tiny` (작아진 마법사 바로), `?lab=ik` (발 IK 연습장).
- 콘솔 `window.__sb`로 상태를 직접 만들 수 있어요. 예:
  - `__sb.summonBoss(1,'fox')` 구미호, `__sb.caveEnter()` 바로 동굴, `__sb.swarmAlarm(new __sb.THREE.Vector3(0,0,40))` 떼 추격
  - `window.__camFix = {p:[x,y,z], l:[x,y,z]}` 카메라 고정 (스크린샷 비교용)
- 헤드리스(Playwright + swiftshader)는 아주 느려서 게임 시간이 실제보다 늦게 흘러요. 기다릴 땐 시간이 아니라 상태(`wait_for_function`)로 기다리세요.
- 출시 전: 문법 검사, 오류 0건 확인, 용량 증가(KB) 보고.

## 지난 기록

- v25.1: 오른쪽 버튼 52px 위로, CLAUDE.md·tools/ 추가.
- v25: 작아진 마법사 지상 추격(감시등·벌레 떼·빛 문·등불·약한 졸트라크).
- v24: 광속 상승·하강(위/아래 두 번), 설정 모드 선택, 오르기.
- v23: 🎯스킬 버튼, ☁️하늘 고정, 낙하 가속, 물속 공격 절반·공격 시 위치 노출, 잔해 숨기, 거울복사 반사. v23.1 적 마법사 모자·망토 빨강/보라.
- v22: 보스 추적 지연·숨기, 바다·섬·물속, 2장 구미호, 베기 1.2초.
