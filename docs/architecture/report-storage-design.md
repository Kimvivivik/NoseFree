# Report·변화 추이용 저장 설계 및 미적용 SQL 초안

최신 검토는 [원격 대조·보완·적용/롤백 계획](report-db-final-review.md)을 따른다. 원격 service_role의 원본 SELECT 부재와 FOR SHARE 권한 문제를 발견해 SELECT grant 제안 및 한정된 definer 검증 트리거로 보완했다. 당시 정의 기반 서버 산출값을 불변 저장하고 snapshot FK 인덱스·안전 rollback·사후 검증을 추가했다. 총 179개 통과. 다중 정책의 일별 대표와 과거 재계산 snapshot/정책 선택은 답변 대기이며 자동 재계산 실행 경로는 아직 구현하지 않았다.

## 상태와 범위

초안: `supabase/drafts/202611260001_report_assessments.sql`. **migrations/ 밖에 있으므로 Supabase CLI migration push에 자동 포함되지 않는다.** 로컬 임시 PostgreSQL에서만 실행했다. 원격 스키마 적용·데이터 변경·함수 배포·Report UI/API 구현은 하지 않았다. 승인 후 원격 객체 충돌·기존 데이터·인덱스/잠금 영향을 확인하고 정식 migration으로 승격해야 한다.

과제 5 모듈뷰의 environment_info, nose_assessments, score_factors, daily_records, weekly_reports 책임과 현재 features 구조를 기준으로 설계했다. environment_info의 날짜별 불변 이력 구현을 environment_snapshots로 명명하고, 5개 ScoreFactor는 정책 정의에서 서버가 산출한 불변 컬럼으로 저장한다. 논리적 요인 책임을 유지하면서 합계 불일치를 피한다. 향후 공식이 동적 요인으로 바뀌면 별도 score_factors 정규화 migration이 필요하다.

## 엔티티·관계

```mermaid
erDiagram
  DAILY_RECORDS ||--o{ ENVIRONMENT_SNAPSHOTS : "owner + record + date"
  ENVIRONMENT_SNAPSHOTS ||--o{ NOSE_ASSESSMENTS : "same owner + record + date"
  ASSESSMENT_RULE_SETS ||--o{ NOSE_ASSESSMENTS : "immutable version"
```

| 구조 | 주요 데이터 | 제약·책임 |
|---|---|---|
| 기존 daily_records | 사용자·기록 ID·날짜·증상·생활·updated_at | 원본 유지. 초안 적용 시 복합 FK용 UNIQUE(record_id,user_id,record_date) 하나만 추가. 기존 migration/컬럼/RLS/저장 함수 변경 없음 |
| assessment_rule_sets | formulaVersion, riskPolicyVersion, 전체 정책 정의·단위·경계 포함·가중치·습도 제외 | 버전별 불변. v1 정의 seed. 업데이트 금지, 향후 버전은 새 행과 그 버전의 검증 구현 필요 |
| environment_snapshots | 소유자/record/date, 지역 ID/이름/좌표, source, PM2.5/PM10/단위, 선택 습도·기온, 양쪽 validAt·fetchedAt·createdAt, provenance | 사용자·기록·날짜 복합 FK. 과거 날짜에 현재 자료 연결 금지. PM 필수·습도 선택. 모델 원자료와 정규화/오류/요청좌표 근거는 서버가 provenance에 기록 |
| nose_assessments | 같은 소유자/record/date, record_updated_at와 전체 business content, snapshot FK, ruleset FK, 증상 입력, 위험도, 5개 기여도, score/state, mode, calculatedAt | 원본 revision·스냅샷·정책을 결합한 불변 평가. DB 트리거가 당시 정책 정의로 위험도·점수·기여도·상태를 산출하고 값으로 보관 |
| assessment_history 뷰 | 평가 이력 + is_current_revision/invalid_reason | 수정 전 결과를 남기고 유효성만 동적으로 판단. security_invoker=true |
| current_daily_assessments 뷰 | 날짜·사용자·정책별 최신 유효 평가 1건 | 중복 날짜 집계 방지. security_invoker=true. Report는 반드시 한 규칙 버전을 선택 |

environment snapshot은 사용자별 DailyRecord에 귀속한다. 다른 사용자의 환경 스냅샷을 공유하는 전역 테이블로 만들지 않는다. 사용자/기록/스냅샷 간 소유자·날짜 불일치는 복합 FK와 입력 트리거로 차단한다.

## 재현성·수정·동시성

1. 스냅샷 캡처 당시 PM 원값·단위·지역·source·유효 시각과 버전 정의를 불변 저장한다. 나중에 현재 Open-Meteo를 호출해 과거 점수로 대체하지 않는다.
2. 평가 생성 시 parent DailyRecord를 FOR SHARE로 잠그고 updated_at·증상을 재확인한다. 전체 증상·생활·날짜 content는 DB가 canonical JSON으로 캡처한다. 수정과 평가 삽입 경합에서 오래된 입력을 성공 처리하지 않는다.
3. 이력 유효성은 updated_at과 canonical content **둘 다** 비교한다. 시간 정밀도·같은 타임스탬프 문제만으로 다른 내용이 유효해지는 것을 막는다. JSONB 내용을 비교하므로 해시 충돌에 의존하지 않는다. API는 updated_at을 JS Date로 반올림하지 말고 DB 원본 문자열 정밀도로 전달해야 한다.
4. 모든 기록 수정은 보수적으로 기존 평가를 최신 통계에서 제외한다. 수면 등 점수에 없는 필드만 바뀌어도 재평가한다. 동일 값 재저장도 updated_at이 바뀌면 무효화한다. 원본 점수는 변경·삭제하지 않는다.
5. 현재 앱의 client-only LIVE 계산은 오늘만 가능하다. 향후 서버의 HISTORICAL_RECALCULATION은 **당시 정상 캡처한 같은 사용자/기록/날짜 snapshot이 이미 존재할 때만** 수정된 과거 기록을 재계산한다. 예전 snapshot이 없으면 분석 없음/재계산 불가이며 0으로 채우지 않는다.
6. 중복 방지 키는 record ID + record_updated_at + canonical content + snapshot ID + ruleset이다. 같은 요청은 같은 평가를 재조회하는 idempotent API로 처리할 계획이다. SQL은 충돌을 거부하며 자동 API 재시도·재조회 코드는 아직 없다.
7. 과거 raw snapshot·analysis 업데이트를 금지한다. 계정/원본 기록 삭제 시 기존 CASCADE 흐름을 따라 종속 이력만 삭제한다. 일반 사용자 DELETE 권한을 추가하지 않는다.

updated_at 불일치의 invalid_reason은 DAILY_RECORD_CHANGED다. 물리적 invalidated_at 컬럼을 갱신하는 daily_records 트리거를 추가하지 않아 기존 일일 기록 저장 경로와 권한에 의존성을 늘리지 않는다. 뷰는 어떤 허용된 기록 수정 경로든 즉시 무효화를 반영한다. 당시 무효화 시각까지 감사해야 한다면 별도의 revision/event 설계를 추가 승인받는다.

## 날짜·선택 지역·일별 대표값

- snapshot의 air validAt/fetchedAt/서버 createdAt은 모두 record_date의 KST 날짜와 일치해야 하고, 음의 시간차 없이 PM 유효 시각부터 3시간 이내 캡처해야 한다. 서버가 createdAt을 강제로 기록해 과거 캡처처럼 위장하지 못하게 한다.
- v1 습도는 점수 입력에서 제외한다. weather validAt가 과거이거나 null이어도 PM이 유효하면 저장 가능하며 습도는 참고 정보로만 다룬다.
- LIVE 평가는 계산 시점도 같은 KST 날짜·PM 3시간 이내여야 한다. 역사적 재계산 시 calculatedAt은 원본 날짜와 달라도 되지만 이미 검증·캡처된 snapshot만 재사용한다.
- **승인이 필요한 대표값 제안:** 같은 날짜·정책에 여러 지역/조회가 있으면 현재 원본 revision의 가장 나중 계산을 대표값으로 선택한다. 동률은 assessment_id로 결정한다. 지역 선택이 바뀌어도 모든 과거 평가는 보존한다. 별도 고정 지역/사용자 선택 대표값이 필요하면 적용 전 정책을 바꿔야 한다.
- Report는 canonical 뷰에서 원하는 정책 버전 하나만 조회하고 기간은 KST 달력 날짜로 제한한다. 평균 분모는 유효 평가가 있는 날짜 수다. 미기록/무효/환경 없음은 null·빈 날짜로 표현하고 0점으로 만들지 않는다.
- 주간은 KST 월요일 00:00~다음 월요일 00:00의 반열린 구간을 제안한다. 기간/정책 버전을 메타데이터로 남긴다. 자동 리포트 테이블·스케줄러·Cron은 이번 초안에 없다.

## 권한·서버 경계

새 개인 테이블은 authenticated의 본인 SELECT만 허용한다. 익명 접근, 일반 사용자의 INSERT/UPDATE/DELETE는 없다. 정책 정의는 로그인 사용자 모두 읽을 수 있는 비개인 메타데이터다. 뷰는 security_invoker로 underlying RLS를 존중한다.

생성은 미래의 신뢰된 서버 경로에 한정해 service_role에 환경/분석 SELECT·INSERT, 정책 정의 SELECT만 제안했다. 원격 검토에서 기존 daily_records SELECT도 없어 이를 별도 grant 항목으로 제안했다. 행 잠금은 직접 호출 불가한 한정 definer 트리거에서 수행해 원본 UPDATE 권한을 추가하지 않는다. **클라이언트에 관리자 키를 넣지 않는다.** 향후 Edge는 먼저 사용자 JWT를 Auth.getUser로 검증하고 소유자·날짜·증상·Open-Meteo 응답을 서버에서 다시 확인해야 한다. 현재 daily-records 함수는 기존 일반 사용자 JWT/RLS 방식을 유지한다. 새 Edge 구현/키 설정/배포는 이번 범위가 아니다.

DB가 점수·위험도를 재계산해도 외부 모델 원자료의 진위를 SQL만으로 증명할 수 없다. provenance 입력은 서버가 획득·검증해야 한다. 서버 role은 신뢰 경계이며 관리자에 의한 악의적 DB 조작까지 방어한다고 주장하지 않는다.

## 과제 모듈–코드–DB–테스트 매핑

| 모듈·요구사항 | 현재 코드 | DB 설계·향후 코드 | 검증 |
|---|---|---|---|
| 환경정보 관리 F-21~25 | features/environment/{types,regions,service,reader,EnvironmentPanel} | environment_snapshots. 향후 서버 캡처 API는 이 책임에 배치 | environment.test.ts + report-draft.test.ts의 날짜/소유자/불변성 |
| 비염 상태 분석 F-31~35 | features/assessment/{score,riskPolicy,service,HomeAssessment} | assessment_rule_sets, nose_assessments, 논리 score_factors 생성 컬럼. 향후 서버 계산 저장 | assessment*.test.ts + draft의 server-derived score/revision |
| 기록·변화 추이 F-51~55 | features/records 실제 API; features/trends 책임 폴더, Report Mock | assessment_history/current_daily_assessments의 조회만 담당. 점수 생성·정책 변경을 하지 않음 | 기존 Home/records 테스트. 미래 조회·결측/중복 집계 추가 필요 |
| 주간 리포트 F-61~65 | features/weekly-reports 책임 폴더, 미구현 | 추후 canonical 평가 집계·근거 ID 고정. weekly_reports/자동 생성은 별도 설계 | 미래 KST 주 경계·평균 분모·재평가·중복 생성 테스트 |

스냅샷 생성/분석 저장 기능과 Report UI는 아직 연결하지 않았다. draft 파일의 존재를 실제 기능 완료로 표시하지 않는다.

## 검증 및 추가 테스트 제안

기존 165개를 포함한 npm test 전체 173개가 통과했다. 새 8개(상위 1 + 하위 7)는 임시 PGlite에서만 수행하며 외부 API·production DB에 접근하지 않는다. 최종 초안의 canonical content 비교 추가 후 draft 8개도 재검사 통과했다. typecheck·diff 공백 검사 통과, 기존 migration SHA256 유지. 프론트 코드를 바꾸지 않아 이번에 Web/Edge 검사를 반복하지 않았으며 이전 통과 결과와 구분한다.

로컬 초안 테스트: SQL 적용/서버 산출 위험도·점수·기여도, ID/소유자/날짜/revision 위조·중복 거부, 두 invoker 뷰 RLS·일반 사용자 쓰기 거부, 수정 후 즉시 무효화·기존 snapshot 재계산, 불변성, 과거 날짜/오래된 캡처 거부, 로컬 auth.users CASCADE.

승격 전 추가 필요: 두 실제 동시 connection의 수정/계산 경합, server_role 경로/최소 권한, PostgREST timestamp 정밀도, 모든 PM 경계의 SQL/TS 동등성, canonical content 동시간 변경, 실제 날짜가 지난 후 역사적 재계산, 다중 지역 대표값·동률·정책 버전 혼합 방지, KST 자정/월·주/연도 경계, 대량 데이터 인덱스/잠금/쿼리 계획, 서버 Open-Meteo 진위·실패·idempotency, 새 API의 실제 A/B E2E. 이들은 현재 Not Tested이며 설계 승인 이후 구현할 기능의 테스트다.

## 승인 체크포인트

1. 이력 보존·보수적 무효화·일별 대표값·KST 주 경계·서버 전용 생성 정책 확정.
2. 로컬 draft 추가 검토 후 공식 migration으로 승격. 기존 202611230001 파일은 불변 유지.
3. 원격 스키마 충돌·기존 데이터·dry-run·권한·복합 UNIQUE 인덱스 잠금 영향 보고 후 **production 적용 별도 승인**.
4. 서버 캡처·평가 API와 Report 구현 승인. Edge 배포·실제 쓰기 E2E·Git push·Cron은 각각 별도 승인 범위다.
