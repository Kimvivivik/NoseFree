# 비염 상태 분석 · Nose Score 구현 결과

## 확정 사항과 미확정 사항

현재 사용자 지시의 공식 `6×코막힘 + 4×재채기 + 5×콧물 + 3×코 건조 + 2×환경위험도` 및 GOOD 0~34 / CAUTION 35~69 / HIGH 70~100을 구현했다. 입력은 각각 정수 0~5의 등급이며 가중치 합은 20, 최대 점수는 100이다. 수면·가글·외출·복약은 이 공식에 들어가지 않는다.

**환경위험도 구간표는 미확정이므로 실제 앱의 숫자 점수는 아직 활성화하지 않았다.** `doc/간단요구사항.md`, 단계별 프롬프트, 과제 3 PDF 5페이지와 과제 5 PDF 3페이지의 텍스트·렌더링을 검토했다. 위험도 5를 사용한 69점 예시는 있지만 PM2.5/습도→0~5의 구간표·경계 포함 여부·결합 방식은 찾지 못했다. 요구사항의 가중치를 임시안이라고 설명한 과거 문구는 최신 사용자 지시의 확정 공식으로 대체한다. 원본 PDF는 수정하지 않았다.

정책 설정 `approvedRiskPolicy=null`을 유지했다. 필수 데이터가 유효해도 정책 미확정이면 Home은 해당 사유와 미계산을 표시한다. 확정된 구간·습도의 건조/과습 위험·결합 방식·버전이 제공되면 설정을 연결할 수 있다. 현재 구현한 MAX 결합과 upper-exclusive step scale은 명시적 정책이 들어올 때만 작동하는 엔진이며 실제 승인 기준이 아니다. 다른 결합 방식이 확정되면 그 구현·테스트를 추가해야 한다. 테스트의 임의 구간표 `TEST-ONLY`는 tests 폴더에만 있고 앱에 import하지 않는다.

## 설계–폴더–코드–테스트 (F-31~F-35)

| 책임 | 경로 | 구현 |
|---|---|---|
| 입력·가중치·상태 순수 함수 | src/features/assessment/score.ts | validateSymptoms, validateInputs, contributions, calculateScore, classifyScore |
| 위험도 정책 엔진·설정 | src/features/assessment/riskPolicy.ts | StepScale, RiskPolicy, scaleRisk, environmentalRisk, 미확정 정책 null |
| 평가 서비스·결과 모델 | src/features/assessment/service.ts | assessToday, Assessment/AssessmentResult. 사용자·날짜·지역·시각·출처 검증, 미계산 사유 |
| Home 데이터 조합 | src/features/assessment/HomeAssessment.tsx | records/environment의 상태 콜백 조합, 결과·요인·출처·미계산 이유 표시 |
| 입력 상태 전달 | src/features/records/TodayRecordSummary.tsx | onStateChange. 새 조회·blur에서 이전 점수 입력 폐기, 기존 기록 UI 유지 |
| 환경 상태 전달 | src/features/environment/EnvironmentPanel.tsx | onStateChange. 지역 변경·해제·blur·재조회 시 이전 점수 입력 폐기 |
| 화면 조합 | src/app/(tabs)/index.tsx | 사용자+KST 날짜 key의 HomeAssessment. 로그아웃 시 개인 평가 제거 |
| 공통 점수 표시 | src/components/ui.tsx | result props로 실제 점수·상태·색상 표시 가능. Report Mock 모드는 기존 경로로 유지 |
| 회귀 테스트 | tests/assessment.test.ts | 신규 23개, 기존 121개와 별도 집계 |

의존관계: Home → assessment/HomeAssessment → records 조회 UI/API 및 environment 조회 UI/service. 순수 assessment 서비스는 두 모듈의 데이터 타입과 공통 KST 함수에만 의존하며 네트워크·Auth·DB를 호출하지 않는다. records/environment는 assessment를 import하지 않고 일반 상태 콜백만 제공한다. 공통 ScoreCard는 assessment의 구체 타입을 import하지 않는다.

## 계산 데이터 흐름·개인정보

1. 로그인 사용자와 KST 오늘 날짜로 Home 평가 컨테이너를 마운트한다. 사용자/날짜 변경 시 전체 상태를 분리한다.
2. 기존 records API의 본인 오늘 기록과 사용자가 선택한 지역의 실제 Open-Meteo 환경정보를 각각 조회한다. 중복 조회용 새 기록 API는 만들지 않았다.
3. 로딩·오류·지역 변경·blur에서는 이전 데이터로 계속 점수를 계산하지 않는다. 기존 reader generation과 transport의 계정 재확인도 유지한다.
4. 동일 사용자/날짜/지역·출처·필수값·시각·승인 정책이 유효할 때만 평가한다. Home 재진입 시 기록·환경 재조회, 지역 변경 시 새로운 응답으로 재평가한다.
5. 계산 가능하면 score/condition/가중 기여도/모델 출처를 표시한다. 정책 미확정이면 실제 숫자·단계·기여도 합계를 만들지 않는다. 고정 69점을 Home에 사용하지 않는다.

현재 실제 앱의 마지막 단계는 `RISK_POLICY_UNCONFIRMED`다. 가상 정책을 주입한 단위 테스트의 숫자 계산 성공과 실제 사용자 환경 기반 숫자 표시 성공을 구분한다. 실제 브라우저 숫자 표시를 Pass로 주장하지 않는다.

## 날짜·출처·결측 정책

- `record.userId`는 현재 사용자, `record.recordDate`는 선택된 Home 날짜와 일치해야 한다. Home 날짜는 KST 오늘이어야 한다. 현재 환경을 과거 기록에 적용하지 않는다.
- 환경 region ID와 위경도가 선택 지역과 일치하고 source가 OPEN_METEO_MODEL이어야 한다. Mock·다른 지역·필수 PM2.5/실외 습도 누락은 미계산이다.
- 날씨/대기질 validAt 및 fetchedAt 모두 유효한 timestamp, 같은 KST 날짜, 현재보다 미래가 아니고 3시간 이내여야 한다. 3시간은 기존 환경 모듈의 현재성 기준을 계승하며 위험도 임계값이 아니다. 환경 표시 모듈은 최대 1시간 미래 모델 자료를 표시할 수 있지만 평가에서는 더 엄격히 거부한다.
- PM2.5는 유한한 0 이상, 실외 습도는 0~100이어야 한다. PM10·기온만 누락된 경우 필수 PM2.5/습도가 유효하면 평가 입력으로 사용할 수 있다. 환경 두 API 중 하나가 실패해 필수값이 사라지면 미계산이다.
- 전날 KST 정보는 15분밖에 지나지 않았어도 오늘 점수에 사용하지 않는다. 앱은 자정 전환/현재성 검사를 30초 단위 및 재진입/응답 시 수행한다.
- 원시 필수 증상 null/누락/범위 밖·소수·문자열은 거부한다. 환경 위험도나 증상을 0으로 채우지 않는다. 0은 실제 유효값일 때만 쓴다.
- 결과에는 사용자·record ID/date/updatedAt, inputs/factors, formulaVersion, riskPolicyVersion, region, 환경 스냅샷 사본과 calculatedAt을 보관한다. 이는 클라이언트 메모리의 순간 평가이며 앱 재시작 후 역사적 결과가 아니다.

Open-Meteo/CAMS 모델 자료이며 센서 실측·실내 측정·개인 노출량이 아니다. Nose Score는 자가관리 참고용이고 의료적으로 검증된 진단 점수가 아니다.

## 검증 결과

| 검사 | 결과·한계 |
|---|---|
| 기존 자동 회귀 | 121개 재실행 Pass |
| 분석 회귀 | 23개 Pass |
| npm.cmd test | 총 144개 Pass, 실패 0 |
| npm.cmd run typecheck | Pass |
| npm.cmd run check:edge | Pass, 배포 없음 |
| npm.cmd run export:web | Pass, CI=true/EXPO_NO_DOTENV=1 |
| 환경 UI 소스 연결 | 서울·부산·대전·제주시 직접 선택·표시·미선택 무요청·지연 폐기 경로 확인. 기존 Mock HTTP 19개 유지 |
| 네 지역 실제 API 재확인 | Pass: 네 개의 명시적 테스트 좌표에서 API 응답·습도·PM2.5 유효, issues=[] 확인. 사용자 실제 위치 추정·production DB 요청 없음 |
| 환경/분석 실제 브라우저 | Not Tested: orca CommandNotFoundException. 환경 API 테스트와 소스·빌드는 브라우저 클릭 증거가 아님 |
| 실제 위험도 임계값·숫자 점수 | Not Tested: 확정표 없음. 임의 기준은 적용하지 않음 |
| GitHub Actions 원격 실행 | Not Tested: remote 없음. 기존 npm test에 신규 파일 자동 포함 |

23개 내용: 공식/기여도, 최저·최고, 6^5 전체 조합 범위, 상태 경계 6개, 잘못된 점수, 필수 입력 검증, 가상 위험도 경계, 잘못된 정책, 앱 정책 미확정, 버전/스냅샷 독립성, 기록 없음, 사용자/날짜 불일치, 지역·환경·필수값 누락, 비필수 결측, 오래됨/미래/잘못된 출처, KST 자정, 기록·지역 변경 재평가, 지연 응답 폐기.

개발 중 같은 지역 버튼을 재선택할 때 부모 평가 상태만 로딩으로 바뀌고 새 요청이 시작되지 않을 수 있는 경로를 발견해 명시적 재조회를 추가했다. 이는 소스 검토 수정이며 실제 브라우저 재현·재검증으로 기록하지 않는다.

## 수동 기능 확인

```powershell
npm.cmd run web -- --localhost --port 8084
```

기존 보유 계정과 기록만 사용한다. 이번 검증을 위해 새 production 기록을 생성·수정하지 않는다.

1. 지역 미선택: 안내 표시·네트워크 요청 없음이 Pass.
2. 네 지역 선택: 선택한 중심 좌표의 PM2.5/PM10/습도/기온/날씨, 모델 출처·KST 유효/조회 시각이 표시되는지 확인. 요청 실패/결측은 오류 또는 정보 없음으로 표시되어야 한다.
3. 브라우저 네트워크 지연 상태에서 A지역→B지역 전환: A 응답이 B 값·점수로 노출되면 Fail.
4. 오늘 기록과 환경이 있어도 현재는 정책 미확정 사유·미계산 표시가 Pass. 69점 등 임의 숫자가 표시되면 Fail.
5. 로그아웃/계정 전환: 이전 기록·평가 제거가 Pass. KST 날짜 변경 시 다른 날 환경이 점수 입력으로 남으면 Fail.
6. 현재는 숫자 점수의 브라우저 기능 검증을 할 수 없다. 확정 정책을 연결한 뒤 실제 계산/수정/지역 변경 UI를 별도로 검증해야 한다.

## 향후 저장 구조 제안 — 이번에는 SQL 생성·적용 없음

Report의 날짜별 점수를 재현하려면 환경 스냅샷과 분석 결과를 영구 보관하는 것이 필요하다. 현재 클라이언트 점수만으로 과거 날짜를 새 환경과 다시 계산하면 결과가 달라진다.

새 migration 후보:

- environment_snapshots: user_id, daily_record 참조, record_date, 지역 ID/좌표, PM2.5/습도 및 단위, source, 양쪽 valid_at, fetched_at, 원본/정규화 provenance.
- nose_assessments: 같은 user/record/date 참조, record revision(updated_at 또는 해시), snapshot 참조, 공식/정책 버전, 입력·기여도·점수·단계·calculated_at.
- 사용자/기록/날짜 일치 FK·제약, 사용자 소유 RLS, 필요한 CASCADE, 동일 revision/snapshot/규칙의 중복 방지. 기존 migration은 불변 유지.
- 저장 시 서버 재검증·재계산을 제안한다. 클라이언트가 전달한 점수를 검증 없이 신뢰하지 않는다. Edge 변경·배포와 production migration은 별도 검토/승인 대상이다.

확정 정책·스냅샷 선택 시점·기록 수정 시 재평가/이력 보존 정책을 먼저 결정한다. 승인 후 새 SQL을 작성하고 원격 적용 전 다시 승인을 받는다. Report는 유효한 저장 평가가 있는 날짜만 통계에 포함하고 결측일을 0으로 채우지 않는 방향으로 후속 구현한다.

이번에는 production Auth/DB 요청·쓰기, schema/RLS/migration 변경, 함수 배포, 테스트 계정 조작, Cron, GitHub push, 공개 배포를 실행하지 않았다. PDF 렌더링 결과는 ignored .expo/assessment-review에만 보관했다.
