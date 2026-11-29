# Report 저장 DB 최종 검토 — 적용 전

## 결론

원격 카탈로그 대조와 로컬 초안 검증을 마쳤다. **Production 적용 준비 승인은 아직 요청하지 않는다.** 아래 정책 미결정과 서버 재계산 경로를 확정한 뒤 초안을 승격해야 한다. 원격 DDL/DML·권한 변경·migration repair·Edge 배포·Git push는 실행하지 않았다.

검토 초안: supabase/drafts/202611260001_report_assessments.sql. 이 파일은 migrations 밖에 유지한다. rollback 초안과 사후 검증 SQL도 로컬에만 작성했다.

## 1. 실제 원격 대조 결과

실행한 명령은 읽기 전용 allowlist의 `node scripts/cloud-review.mjs report-preflight`, `node scripts/cloud-review.mjs verify`다. 비밀 값·실제 사용자 기록은 조회/출력하지 않았다.

| 확인 | 결과 |
|---|---|
| 대상 | NoseFree production / eqjtnoyrxekjfwedlbre |
| 기존 스키마 | daily_records 13컬럼, UNIQUE(user_id,record_date), UUID PK, Auth FK ON DELETE CASCADE |
| 기존 권한·RLS | 본인 SELECT/INSERT/UPDATE 정책 3개, 일반 사용자 DELETE 없음, 메타데이터 쓰기 제한 유지 |
| 기존 트리거 | daily_record_updated → touch_daily_record, 정상 |
| 기존 migration | 적용 1개, 기존 SHA256 유지 |
| 새 테이블·뷰·인덱스 이름 | 예정 이름/관련 prefix 충돌 없음 |
| 새 함수 이름 | 예정 함수명 충돌 없음 |
| 서버 버전 | security_invoker 뷰 지원(PG15 이상) |
| service_role | 존재·BYPASSRLS, daily_records 테이블/열 SELECT와 UPDATE 모두 없음 |
| 크기·통계 | daily_records 총 관계 크기 49,152 bytes. 추정 행 수 -1로 통계 미확정이며 0건이라고 해석하지 않음 |
| 기본 ACL | 설정 24개 존재. 새 객체의 노출을 막기 위해 PUBLIC/anon/authenticated/service_role 권한을 명시적으로 재설정 |

조회 시점 결과다. 실제 적용 직전에 재조회하고 달라지면 중단·재검토한다. 새 객체가 아직 없으므로 원격 신규 RLS/트리거/사후 검증은 실행하지 않았다.

## 2. 발견 문제와 정확한 초안 보완

| 발견 | 보완 |
|---|---|
| 기존 테스트가 DB owner로만 insert하고 별도 parent SELECT를 grant해 실제 서버 권한 문제를 숨김 | 테스트 전용 grant 제거, 실제 service_role로 insert하는 회귀 테스트 추가 |
| 원격 service_role이 원본 기록을 읽지 못함 | **기존 daily_records에 service_role SELECT 추가를 제안**. 실제 적용 시 권한 변경이므로 승인 범위에 반드시 포함. anon/authenticated RLS·권한은 그대로 |
| SELECT를 추가해도 FOR SHARE에는 UPDATE ACL이 필요해 42501 실패 | 기존 기록 UPDATE를 허용하지 않고 validate_nose_assessment_draft만 제한된 SECURITY DEFINER로 변경. 직접 EXECUTE 전부 회수, search_path 비움, 스키마 명시, 사용자/기록/날짜/revision 검증. 부모 row lock만 수행하며 원본 수정 안 함 |
| 점수 생성 컬럼이 SQL의 고정 가중치에 묶여 향후 정책 변경 시 이력 보존 설계가 약함 | 점수·상태·기여도를 불변 저장 컬럼으로 전환. BEFORE INSERT가 저장된 정책 정의의 가중치·PM 경계·상태 경계를 읽어 값 산출, 전달된 출력값을 신뢰하지 않음 |
| 서버 역할이 정책 registry INSERT까지 가능 | registry는 서버도 SELECT만 허용. 정책 추가는 승인된 migration 책임 |
| snapshot FK 삭제/조회의 자식 인덱스 부족 | assessments_snapshot(snapshot_id) 추가. owner/date 최신 조회 인덱스에 assessment_id 타이브레이커 추가 |
| 긴 DDL 잠금·부분 적용 위험 | SQL transaction + lock_timeout 5초, statement_timeout 60초. 실패 rollback 로컬 검증 |
| 적용 후 구조·권한 확인 도구 부재 | verify_report_assessments.sql 및 읽기 전용 report-verify 액션 추가 |
| 사후 rollback이 저장 이력을 삭제할 위험 | rollback 초안은 환경/분석 행이 있으면 거부. 데이터 없는 경우만 새 객체/parent UNIQUE/추가 SELECT를 역순 복구, CASCADE 사용 안 함 |

새 스키마: 3테이블(environment_snapshots, nose_assessments, assessment_rule_sets), 2 invoker 뷰, 4함수, 5트리거, SELECT 정책 3개, 명시 인덱스 3개 및 PK/UNIQUE/FK 제약. 부모 변경은 복합 UNIQUE 1개와 서버 SELECT grant 제안뿐이다. 기존 함수·트리거·컬럼·RLS·health 행은 수정하지 않는다.

SECURITY DEFINER는 새 분석 INSERT 트리거에만 한정된다. 생성자는 daily_records ALTER가 가능한 신뢰된 migration owner여야 한다. 서비스에는 기존 테이블 UPDATE/DELETE를 추가하지 않는다. 클라이언트에는 관리자 키를 배포하지 않는다. 기존 daily-records Edge Function은 JWT/RLS 방식 그대로 유지하며 새 생성 API는 별도 승인 대상이다.

## 3. 분석 이력 정책 대조와 미결정

| 사용자 정책 | 현재 설계·상태 |
|---|---|
| 날짜별 최신 유효 결과 1개 | 현재 v1에서는 만족. **초안은 날짜+정책별 1개**이므로 미래 다중 정책 때는 날짜당 여러 행 가능. 버전 무관 최신 1개인지, 명시 버전을 선택한 뒤 1개인지 확정 필요. 답변 전 partition을 임의 변경하지 않음 |
| 과거 이력 보존·현재 통계 제외 | immutable history + 현재 parent updated_at/전체 canonical content 비교. 원본 수정 즉시 뷰에서 제외, 이전 점수는 남김 |
| 수정 후 무효화·재계산 | 무효화는 SQL 뷰가 즉시 처리. **자동 재계산 실행 경로는 아직 없음.** 새 서버 API/내구성 outbox·worker가 필요하며 DB 적용만으로 자동 재계산 완료라고 할 수 없음 |
| 당시 snapshot 없으면 현재 환경 대체 금지 | 캡처 당시 KST 날짜·시각 검증, snapshot 없는 과거 기록은 미계산. snapshot을 나중에 과거 캡처처럼 위조 못함 |
| 서버 검증·정책 계산 | 기록 잠금/revision/증상 확인 + 저장된 정의로 위험도·점수·기여도 계산. 외부 Open-Meteo 원자료 진위는 향후 서버 fetch 검증 책임 |
| KST 날짜와 유효 시각 구분 | record_date는 KST 달력 날짜, air/weather validAt·fetchedAt·createdAt·calculatedAt은 timestamptz. 습도는 v1 계산에서 제외 |

추가 미결정: 과거 기록 재계산 시 여러 당시 snapshot 중 어느 것을 쓰는지, 당시 정책을 유지할지 최신 정책으로 새 분석을 남길지. 기존 대표의 snapshot+정책 유지가 가능한 제안이지만 사용자 답변 전 기본값으로 확정하지 않는다. 재현(옛 입력+옛 정책으로 결과 대조)과 재계산(수정된 입력+선택한 옛 snapshot으로 새 revision 생성)을 구분한다.

재계산 자동화 후보: 모든 허용된 기록 수정 경로를 포착하는 DB outbox → 서버 worker. Edge 저장 후 호출만으로는 직접 Data API 수정 경로를 놓칠 수 있다. 큐·재시도·중복·복구·snapshot 선택 정책을 다음 승인 범위에서 설계해야 하며 현재 초안에 Cron/outbox 트리거를 임의 추가하지 않았다. 완료 전 통계는 오래된 값을 계속 보여주는 대신 미계산/재계산 대기로 둔다.

## 4. 로컬 검증과 한계

기존 173개를 보존하고 6개 추가, 전체 **179개 Pass**. TypeScript·스크립트 문법·git diff 검사 Pass. SQL 관련 증분 검증은 임시 PGlite에서만 실행했다. 외부 API/production 쓰기 테스트·권한 적용은 없다.

추가 검증: 실제 서비스 역할 권한, 날짜별 최신 결과와 이력 보존(v1), PM 12경계 SQL/TypeScript 동등성, DDL 충돌 후 전체 transaction rollback, 저장 데이터 존재 시 down 거부, 데이터 없는 down의 부모 제약·ACL 복원. 사후 검증 SQL도 로컬에서 모든 flag=true 확인했다.

발견 실패: 서버 insert에서 FOR SHARE 권한 42501. UPDATE grant 확대 없이 제한된 definer로 보완한 뒤 재검사 Pass. 정책 원문 기반 저장으로 변경한 후 기존 계산·RLS 회귀도 Pass.

Not Tested: 실제 동시 두 connection의 수정/계산 race, 원격 apply와 PostgREST/RLS 쓰기 E2E, production 부하/잠금 실측, 실제 migration CLI 실패와 이력 원자성, 정책 v2 전환, 자정을 지난 역사적 worker 재계산. PGlite 결과를 Cloud 검증으로 대체하지 않는다. 프론트·Edge 소스를 바꾸지 않아 이 단계에서 Web build/Edge 정적 검사를 반복하지 않았다.

## 5. 승인 후 사용할 적용 명령 — 이번에는 실행하지 않음

정책 미결정·서버 경계를 먼저 확정하고 보완 후 승인된 **한 파일만** 정식 migration으로 승격한다. rollback 파일을 migrations에 넣지 않는다. 기존 대상 파일이 있으면 복사하지 말고 중단한다.

```powershell
if (Test-Path -LiteralPath 'supabase/migrations/202611260001_report_assessments.sql') { throw 'Target migration already exists; stop and review.' }
Copy-Item -LiteralPath supabase/drafts/202611260001_report_assessments.sql -Destination supabase/migrations/202611260001_report_assessments.sql -ErrorAction Stop
node scripts/cloud-review.mjs report-preflight
node scripts/cloud-review.mjs verify
npx.cmd --yes supabase@3.3.0 migration list --remote=eqjtnoyrxekjfwedlbre
npx.cmd --yes supabase@3.3.0 db push --remote=eqjtnoyrxekjfwedlbre --dry-run --skip-vault
```

dry-run에서 신규 1개 이외 변경이 보이거나 원격 baseline/이름/권한이 달라지면 중단한다. 그 결과와 최종 SQL 해시·기존 ACL을 보고하고 **production 적용 승인 후에만**:

```powershell
npx.cmd --yes supabase@3.3.0 db push --remote=eqjtnoyrxekjfwedlbre --skip-vault --yes
node scripts/cloud-review.mjs report-verify
node scripts/cloud-review.mjs verify
npx.cmd --yes supabase@3.3.0 migration list --remote=eqjtnoyrxekjfwedlbre
```

마지막 --yes는 승인 후 CLI 확인이다. 비밀번호/연결 문자열은 명령에 넣지 않는다. 기존 IPv4 Session Pooler/로그인 설정을 사용하고 인증이 필요하면 로컬에서 처리한다. 이번에는 파일 승격·원격 dry-run·db push를 실행하지 않았다. draft가 migrations 밖이므로 기존 dry-run만으로 새 SQL을 검증했다고 주장하지 않는다.

사후 기준: 새 3테이블 RLS, 본인 조회 정책, invoker 뷰 2개, definer trigger의 빈 search_path/직접 호출 불가, FK/인덱스/불변성, v1 정의 seed, 기존 DailyRecord 13컬럼·3정책·트리거 그대로, migration 이력 신규 1개 추가. 이후 실제 A/B 쓰기·조회 검증은 별도 가상 데이터 범위 승인 후 수행한다.

## 6. 위험과 rollback

- 복합 UNIQUE 생성은 기존 테이블 lock/스캔과 인덱스 저장·쓰기 비용을 추가한다. PK가 record_id를 유일하게 하므로 논리 중복 위험은 낮지만 잠금·공간·운영 부하는 별개다. 현재 크기가 작아도 행 수 통계가 -1이므로 빈 테이블로 가정하지 않는다.
- definer와 service_role SELECT는 신규 권한/신뢰 경계다. 함수 owner·ACL·빈 search_path를 별도 검토한다. 최소 권한과 사용자 JWT 선검증은 이후 서버 구현에서도 유지한다.
- JSONB business content가 UNIQUE 키에 들어가므로 큰 임의 payload를 넣지 않고 정해진 10필드만 캡처한다. 장기 이력량·대표 조회 EXPLAIN·보관 정책은 후속 부하 검증 대상이다.
- 기존 기록의 cascade 계정 삭제 정책은 새 history에도 적용된다. 이는 통상 수정의 이력 보존과 다르며, 계정 삭제 후까지 감사 데이터를 보존하는 정책은 별도 요청 없이는 만들지 않는다.

1. SQL 도중 실패: transaction rollback, 신규 객체와 history 여부를 조회. 로컬 원자 rollback을 확인했지만 Cloud CLI 동작·history는 사후 확인한다. 불확실하면 자동 재실행/repair하지 않는다.
2. 적용 후 데이터 없고 원복 승인됨: 새 읽기/쓰기 기능을 먼저 중단하고 아래 down 사용. SELECT grant가 이 migration에서 추가된 baseline이며 다른 기능이 의존하지 않는지도 재확인한다.

```powershell
npx.cmd --yes supabase@3.3.0 db query --remote=eqjtnoyrxekjfwedlbre --file supabase/drafts/rollback_report_assessments.sql --yes --output json
node scripts/cloud-review.mjs verify
node scripts/cloud-review.mjs report-preflight
```

3. 환경/분석 행이 있으면 down은 거부한다. export/backup·forward-fix를 별도 승인받고, 무단 DELETE나 DROP CASCADE로 우회하지 않는다.
4. 원복 SQL 성공과 실제 이력을 확인한 뒤에만 별도 승인으로 history 정합성을 복구한다. CLI 3.3.0 help에서 확인한 형식:

```powershell
npx.cmd --yes supabase@3.3.0 migration repair 202611260001 --status reverted --remote=eqjtnoyrxekjfwedlbre --yes
```

repair는 스키마를 되돌리는 명령이 아니다. SQL down 없이 먼저 실행하지 않는다. 기존 202611230001 이력은 건드리지 않는다. 재적용 전 reverted 파일이 자동 재실행되지 않도록 migration 파일·이력을 함께 검토한다.

## 7. 다음 Report 구현 계획·모듈 책임

| 모듈 | 책임 | 다음 코드/검증 |
|---|---|---|
| environment F-21~25 | 실제 모델 자료 획득·검증·불변 snapshot 캡처 | 현 service/reader 유지, 서버 캡처 API·출처/유효 시각 검증 |
| assessment F-31~35 | 정책/공식 정의·계산·검증·revision 저장/재계산 | 현 순수 함수 유지. 서버 검증 API, idempotency, 재계산 큐/오류 처리 |
| records F-11~19 | 기록 입력·수정과 원본 revision | 현 JWT/RLS 유지. 저장 성공 시 무효화/재계산 통지. 직접 Data API 경로도 놓치지 않도록 outbox 검토 |
| trends F-51~55 | 7/30일 본인 기록·대표 평가 조회와 증상 그래프 | records는 원본 조회, trends는 series 조합. 달력 날짜를 생성해 unrecorded/not_calculated/recalculation_pending/valid 분리 |
| weekly-reports F-61~65 | 동일 대표 데이터의 주간 집계·근거 | 유효 점수 날짜만 평균 분모, 최고점 동률 날짜 처리·기여도 평균. 자동 저장/Cron은 별도 승인 |

Home는 현재 클라이언트 평가를 표시하며 DB 적용만으로 영구 분석 저장이 연결되지 않는다. 이후 저장 API·조회 모듈을 연결한 다음 Record→Home/Report focus 재조회·revision별 cache 무효화·계정/날짜 변경 초기화·지연 응답 폐기를 통합한다. Report UI의 Mock을 제거하는 작업도 아직 하지 않았다.

7/30일은 KST 오늘 포함 연속 달력 날짜로 구성하고, 점수는 canonical valid만 표시한다. 증상 그래프는 DailyRecord가 있으면 평가 없어도 표시한다. PM/습도/기여도는 해당 평가의 당시 snapshot/정책으로 표시하며 현재 환경과 섞지 않는다. 최고점·평균·기간·관측일 수·미계산 사유를 함께 노출한다. 버전 혼합 집계와 주간 경계/동률 정책은 확정 후 구현한다.
