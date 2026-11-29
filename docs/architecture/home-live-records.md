# Home 실제 기록 연동 · 1/2단계 결과

## 1단계: Daily Record UI E2E

상태: **Not Tested, 사용자 수동 결과 대기**. 브라우저 자동화 진입 시 `orca`가 CommandNotFoundException으로 실패했다. orca-cli SKILL.md의 “If the selected executable cannot run, report its exact error and stop” 지침에 따라 다른 실행 파일로 우회하지 않았다. CLI 오류를 API/로컬 빌드 실패로 분류하지 않는다.

2026-11-26의 기존 테스트 기록 A/B 각 1건은 그대로 보존했다. 이번 작업에서는 production DB의 생성·수정·삭제를 하지 않았다. 수동 통과 확인 후 기존 cleanup-e2e.mjs를 사용하고 잔여 0건 확인 전에는 정리 완료로 표시하지 않는다.

수동 절차:

1. `npm.cmd run web -- --localhost --port 8084`, http://localhost:8084/record 접속. 현재 서버는 같은 주소로 재시작해 새 코드를 제공한다.
2. A 로그인 → 날짜 2026-11-26 입력 → 이 날짜 기록 조회. 현재 서버 값이 폼에 표시되면 Pass.
3. 같은 날짜에서 수면·가글 값을 수정 저장 → 새로고침 → 같은 날짜 조회. 수정값이 유지되고 같은 계정이면 Pass. 다른 날짜에는 저장하지 않는다.
4. Home으로 이동. KST 오늘이 2026-11-26일 때 저장한 증상·생활정보와 일치하면 Pass. 다른 날 실행하면 Home은 실제 KST 오늘을 조회하므로 과거 테스트 기록이 없는 것이 정상이다. 앱 시계를 테스트 날짜로 고정하지 않는다.
5. A 로그아웃 → Home에서 개인 기록이 사라지는지 확인. B 로그인 → 같은 날짜 Record 조회, B의 독립 기록인지 확인. A에서 바꾼 값이 B에 적용되지 않아야 Pass.
6. B 로그아웃 → 인증 안내·개인 기록 제거 확인. 비밀번호·토큰·이메일 전체 주소 대신 각 단계 성공/실패만 보고한다.

Home은 오늘 전용이며 Record에서 임의로 선택한 과거 날짜를 공유하지 않는다. 이 차이는 의도적이다. 수동 UI 결과가 없으므로 실제 새로고침·렌더링·계정 전환 UI·Home 반영을 자동 테스트 결과로 대체하지 않는다.

## 2단계: 구현 완료

| 책임 / 요구사항 | 파일 | 구현 |
|---|---|---|
| 화면 조합 | src/app/(tabs)/index.tsx | KST 오늘, 인증 준비/로그아웃 상태, 사용자·날짜별 Summary 마운트. 기존 카드·하단 탭 유지 |
| 일일 기록 관리 F-11~19 / 조회 F-51~55 | src/features/records/TodayRecordSummary.tsx | 기존 dailyRecords.find 재사용. Home focus마다 재조회, 증상 4개·수면·외출·복약·가글·저장 시각 표시 |
| 조회 생명주기 | src/features/records/todayReader.ts | 로딩·없음·오류 구분. 재시도, 최신 요청 우선, blur/unmount 무효화, 응답 소유자·날짜 검증 |
| 공통 한국 날짜 | src/lib/kstDate.ts | 기기 timezone 독립 KST 달력 날짜와 날짜 가감. Home/Record 기본 날짜·Record 최근 30일 범위에서 재사용 |
| 기록 UI | src/features/records/DailyRecordScreen.tsx | 기기 현지 날짜 대신 KST 사용. 기존 입력·저장·수정 API 유지 |
| 공통 표시 | src/components/ui.tsx | Home용 실제 조회 안내, ScoreCard 미계산 상태. Report의 기존 Mock 경로 유지 |

의존 방향: Home → records Summary → records/api → records/transport → 기존 Edge Function → PostgreSQL/RLS. Home → user-management의 읽기 전용 세션. 공통 날짜 유틸은 기능 모듈에 의존하지 않는다. backend·SQL 변경은 없다.

개인정보 보호: 사용자/날짜 React key로 이전 상태를 즉시 분리하고 로그아웃 시 Summary를 제거한다. reader는 blur/unmount 후 지연 응답을 폐기하고 기존 API도 응답 후 계정 일치 여부를 검사한다. Home 재진입 시 기존 결과를 재사용하지 않고 GET한다. KST 자정 전환은 focus 및 30초 간격 검사로 반영하며 최대 30초 지연이 가능하다.

기록 없음을 0으로 채우지 않는다. 증상 0·외출 false·복약 false·가글 0은 실제 값으로 표시하고 가글 null은 미입력으로 표시한다. 오류 메시지에는 서버의 원시 응답이나 사용자 정보를 노출하지 않는다.

Home의 고정 69점·Mock 날짜·Mock 환경·개인화된 것처럼 보이는 가이드·알림 예시는 제거했다. 점수는 **미계산**, 환경·가이드·알림은 **미연동**이다. 환경 API·점수 계산·Report 실제 집계는 이번에 구현하지 않았으며 Report는 기존 Mock 미리보기다.

## 검증

| 검사 | 결과 | 한계 |
|---|---|---|
| npm.cmd run typecheck | Pass | src 기존·신규 경로 타입 검사 |
| npm.cmd test | Pass: 102개 | 기존 93 + 신규 9, 실패 0 |
| npm.cmd run check:edge | Pass | 배포 없음 |
| npm.cmd run export:web | Pass | 비밀 없는 CI 조건 EXPO_NO_DOTENV=1, CI=true에서 빌드 |
| A/B 실제 Home 조회 경로 | Pass | 실제 로그인 → 신규 reader → 기존 transport → 배포 API → 본인 2026-11-26 기록 확인. 쓰기 없음, 종료 세션 null 확인 |
| 실제 Expo UI 왕복·Home 표시 | Not Tested | orca 실행 불가. 사용자 수동 결과 대기 |
| 테스트 기록 정리 | Not Tested | UI 확인 전 삭제 금지 조건으로 보류 |
| GitHub Actions 원격 실행 | Not Tested | remote 없음. workflow의 npm test에 신규 파일 자동 포함 |

신규 tests/home-regression.test.ts의 9개: KST 자정 경계, 월/연도/윤년 날짜 가감, 실제 기록 값(0/false/null) 유지, 기록 없음/오류 구분, 재진입 최신 조회, blur/로그아웃 무효화, 요청 역순 완료, 타 사용자 응답 거부, 다른 날짜 응답 거부. source 문자열 검사는 추가하지 않았다. pure reader 검증이며 React 렌더링 검증과 구분한다.

실제 조회는 A/B의 사용자 JWT와 기존 RLS를 사용했다. 데이터·계정·RLS·마이그레이션·함수·Cron·Git remote/push·공개 배포는 변경하지 않았다. 기존 migration 해시도 유지된다.

다음: 수동 UI 결과 확인 및 승인된 범위 정리 → 별도 개발 요청 후 환경정보·Nose Score → 실제 Report 순서로 진행. 추가 클라우드 변경은 사전 검토·승인 대상이다.
