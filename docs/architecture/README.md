# NoseFree 설계–코드–테스트 대응

원격 DB와 초안을 최종 대조해 서비스 역할 권한·제한된 definer 잠금·정책 정의 기반 불변 결과 저장을 보완했다. 추가 6개를 포함한 총 179개 테스트 통과. [최종 검토·미결정 정책·정확한 적용/롤백 명령](report-db-final-review.md)을 최신 상태로 참조한다. 초안은 여전히 drafts에 있고 production 변경·자동 재계산·Report 구현은 미실행이다.

Report용 [저장 설계](report-storage-design.md)와 `supabase/drafts/202611260001_report_assessments.sql` 미적용 초안을 추가했다. 환경→snapshot, 분석→버전/평가/생성 기여도, 추이→RLS 조회 뷰, 주간→향후 집계로 책임을 분리한다. 로컬 draft 8개를 포함해 총 173개 테스트 통과. [Nose Score UI 사전조건·읽기 전용 결과·수동 판정](nose-score-ui-checklist.md)을 별도로 기록했다. production 적용·Report 구현은 아직 승인 전이다.

환경위험도 `environment-risk-v1`을 적용해 Home의 실제 점수 표시를 활성화했다. PM2.5 전용 상한 포함 구간이고 습도는 표시만 한다. 신규 21개를 더한 총 165개 테스트가 통과했다. [정책 출처·규칙·코드·수동 절차·DB 제안](environment-risk-v1.md)이 최신 상태이며 아래 미확정/미계산 설명은 이전 단계 이력이다.

비염 상태 분석 F-31~F-35는 `features/assessment/{score,riskPolicy,service,HomeAssessment}`에 구현했다. 기록/환경은 상태 콜백을 제공하고 assessment가 조합한다. 신규 23개를 더해 총 144개 테스트가 통과했다. **환경위험도 구간·결합 기준이 문서에서 확인되지 않아 실제 앱은 정책 미확정 사유와 미계산을 표시한다.** [분석 구현·날짜/출처·저장 설계](assessment-implementation.md)를 최신 상태로 참조한다.

최신 환경정보 모듈은 `features/environment/{types,regions,service,reader,EnvironmentPanel}`에 구현됐다. tests/environment.test.ts 19개를 더해 총 121개 통과. 사용자 수동 Daily Record/Home UI 확인 후 추적 기록 2건을 정리하고 잔여 0건을 확인했다. [환경정보·CI·최종 정리 결과](environment-implementation.md)를 최신 상태로 참조한다. F-24의 과거 날짜/기록 영구 연결과 점수 계산은 아직 미구현이다.

Home 실제 기록 조회는 `features/records/TodayRecordSummary.tsx`와 `todayReader.ts`가 담당한다. Home은 사용자 관리 세션과 공통 `lib/kstDate.ts`를 사용하고, 기존 기록 API를 재사용한다. KST는 Record에서도 사용한다. 신규 Home 회귀 테스트 9개를 포함해 총 102개 통과. [Home 연동 결과](home-live-records.md)에 현재 구현·UI 확인 대기·테스트 기록 보존 상태를 기록했다. 아래 모듈별 과거 상태 표의 Home Mock 설명은 최신 문서로 대체한다.

최신 검증 결과는 [회귀 테스트 보고서](regression-report.md)를 참조한다. 기록 API는 `api.ts`의 플랫폼 연결과 `transport.ts`의 전송 함수로 분리했으며 `frontend-regression.test.ts` 10개와 `auth-regression.test.ts` 1개를 추가했다. 기존 호환 export와 화면 구조는 유지한다. 실제 API E2E는 통과했지만 UI 확인·기록 정리는 대기 중이다.

기준: `doc/간단요구사항.md`의 과제 5 기능군·요구사항 번호. 개별 F-ID는 해당 문서에 명시된 구현용 세부안이며 PDF 원문과 동일하다고 주장하지 않는다. 기존 과제 자료와 production 마이그레이션은 보존한다.

## 폴더와 책임

```text
src/
  app/                       Expo Router 진입점·탭·화면 조합
  features/
    user-management/         AuthProvider, AuthPanel
    records/                 DailyRecordScreen, api
    environment/             환경정보 책임 정의 (실행 서비스 미구현)
    assessment/              비염 분석 책임 정의 (미구현)
    guidance/                맞춤 가이드 책임 정의 (미구현)
    trends/                  변화 추이 책임 정의 (미구현)
    weekly-reports/          주간 리포트 책임 정의 (미구현)
    worsening-alerts/        악화 알림 책임 정의 (미구현)
  lib/supabase.ts             플랫폼별 Supabase 클라이언트
  components/ui.tsx           공통 UI·기존 시연 카드
  data/mock.ts               명시적인 시연 데이터
  theme.ts                   공통 디자인 토큰
  auth/                      이전 import 경로 호환 export
  services/dailyRecords.ts   이전 import 경로 호환 export
supabase/
  functions/daily-records/   일일 기록 HTTP 처리·인증·저장소
  functions/_shared/        입력/DB 계약·서버 설정 검증
  migrations/               이력 불변 SQL
tests/                      계약·HTTP·PostgreSQL/RLS 자동 테스트
scripts/                    명시적 운영 검증·E2E·범위 제한 정리
.github/workflows/ci.yml    비밀 없는 CI; 배포·DB 변경 없음
```

폴더만 생성된 여섯 모듈은 구현 완료가 아니다. 기존 홈·리포트 화면과 공통 카드를 유지해 UI 변경을 피했다. 실제 서비스 구현 시 각 책임 폴더로 이동하며, 현재 Mock을 실제 결과로 표시하지 않는다.

## 설계 ↔ 코드 ↔ 테스트

| 설계 모듈 / 요구사항 | 코드·DB | 검증 및 미구현 |
|---|---|---|
| 사용자 관리 F-01~04 | features/user-management/{AuthProvider,AuthPanel}.tsx → lib/supabase.ts → Supabase Auth | scripts/verify-e2e.mjs 실제 로그인/getUser; 세션 UI·프로필/설정 미검증·미구현 |
| 증상·생활기록 F-11~19 | features/records/{DailyRecordScreen.tsx,api.ts} → functions/daily-records/{index.ts,handler.ts} → public.daily_records | contracts.test.ts, handler.test.ts, database.test.ts, offline-flow.test.ts; hosted CRUD는 계정 A 인증 차단으로 미검증 |
| 환경정보 F-21~25 | features/environment/; 기존 EnvironmentCard + data/mock.ts | Mock UI만 존재; API·권한·결측 테스트는 후속 |
| 비염 분석 F-31~35 | features/assessment/; 기존 ScoreCard | 실제 계산·단위 테스트 미구현 |
| 맞춤 가이드 F-41~47 | features/guidance/; 기존 GuideCards | 개인화 규칙·조건 테스트 미구현 |
| 기록·변화 추이 F-51~55 | features/trends/; records/api.ts의 본인 기록 목록, app/(tabs)/report.tsx 시연 | 기록 목록 HTTP는 handler.test.ts; 실제 추이 집계 미구현 |
| 주간 리포트 F-61~65 | features/weekly-reports/; report.tsx 시연 요약 | KST 집계·중복 방지·Cron 미구현 |
| 악화 감지·알림 F-71~74 | features/worsening-alerts/; 홈의 시연 알림 영역 | 자동 판정·저장·재평가 테스트 미구현 |
| 공통 보안·운영 | _shared/server-config.ts, preflight.sql, verify_daily_records.sql | server-config.test.ts, preflight.test.ts; 관리자 키 금지·RLS·권한 검사 |

과제 4의 DailyRecord를 날짜별 기록의 집계 루트로 사용한다. 증상과 생활정보는 TypeScript 중첩 계약을 유지하고 DB의 제약된 컬럼으로 매핑한다. 사용자 참조는 auth.users FK이며 사용자·날짜 유일성, 계정 삭제 CASCADE를 기존 SQL이 보장한다. 다른 엔티티의 테이블을 이번 단계에서 임의 생성하지 않는다.

## 의존관계와 왕복

```mermaid
flowchart LR
  Router[Expo Router] --> UI[records/DailyRecordScreen]
  UI --> Auth[user-management]
  Auth --> Client[lib/supabase]
  UI --> API[records/api]
  API --> Client
  API --> Edge[daily-records Edge Function]
  Edge --> Verify[Auth.getUser JWT 검증]
  Verify --> Repo[요청 사용자 JWT 저장소]
  Repo --> DB[(PostgreSQL + 소유자 RLS)]
  DB --> Edge
  Edge --> API
  API --> UI
```

서버는 프론트엔드 모듈을 import하지 않는다. 양쪽은 `_shared/daily-record.ts`의 순수 계약·검증을 공유한다. 기록 UI만 사용자 관리에 의존하며 반대 방향 의존은 없다. 다른 여섯 모듈 간 의존은 아직 구현하지 않았다. 평가 결과를 추이·추천·악화·리포트에서 소비하는 경계는 후속 작업으로 분리한다.

기록 API는 프론트에서 DB에 직접 쓰지 않는다. 현재 사용자 세션으로 Edge Function을 호출하고, 응답 후에도 계정 전환 여부를 검사한다. 화면은 계정 전환 시 상태를 비우며 저장 뒤 서버 기록을 반영한다. 이 소스 경로의 존재와 브라우저에서 실제 왕복 성공은 별개의 검증 항목이다.

## CI와 운영 검증 분리

Node 24.20.0 (`.node-version`)과 package-lock을 기준으로 Ubuntu에서 npm ci → typecheck → test → 선택적 lint → Expo Web export → Deno check를 실행한다. Deno는 기존 devDependency가 제공하며 추가 전역 설치가 필요 없다. lint 스크립트가 현재 없어 명시적으로 건너뛴다. 테스트는 PGlite의 임시 PostgreSQL을 사용하며 production 자격 증명이 필요 없다.

워크플로는 push/PR로 실행되지만 현재 remote가 없어 GitHub 실행 기록은 없다. 저장소 소유자가 remote를 제공하고 push를 승인한 뒤 브랜치를 업로드하여 Actions의 CI 결과를 확인해야 한다. 로컬 검사 통과를 GitHub Actions 실행 성공으로 표시하지 않는다.

production migration 적용·함수 배포·Cron·Git push·공개 배포는 자동 실행하지 않는다. 새 DB 변경은 새 migration으로 작성하고 기존 `202611230001_daily_records.sql`은 수정하지 않는다.

## E2E 실행 전제와 정리

`.env.local`은 앱의 공개 URL/키만, `.env.e2e.local`은 전용 계정 A/B와 쓰기 동의만 보관한다. 비밀 값은 Git·명령 인자·로그에 남기지 않는다. Expo에 E2E 비밀번호를 공개 환경변수로 전달하지 않는다.

1. CLI 프로젝트와 앱 URL 대상 일치, 서로 다른 인증 완료 A/B 로그인 확인.
2. production 가상 쓰기는 별도 승인 후 실행. 기존 승인 범위는 두 계정의 빈 2000년 1~2월 날짜 하나, 최대 두 기록이다. 기존 기록은 덮어쓰지 않는다.
3. 생성 ID·소유자·날짜를 ignored 원장에 저장하며 정리 스크립트는 그 범위만 삭제한다.
4. authenticated DELETE를 추가하지 않는다. 기존 운영자 권한이 없거나 저장 결과가 불확실하면 중단·보고한다.
5. 새 로그인 후 영구 저장 조회·수정·날짜 유일성·A/B 격리·입력/미인증 오류를 검사하고 정리 뒤 잔여 건수를 확인한다.
6. 브라우저/모바일의 Expo UI 왕복은 API 테스트와 별도로 검증한다.

2026-11-26 재검사: A는 HTTP 400 invalid_credentials, B는 로그인·이메일 인증 성공. 동일 경로로 B는 성공하므로 공통 인증 기능 장애라고 단정할 근거가 없다. A의 이메일/비밀번호 불일치·계정 부재를 공개 키 응답만으로 구분할 수 없다. 비밀번호 재설정·인증 완화로 우회하지 않으며 계정 소유자의 로컬 설정 확인이 필요하다. 쓰기와 데이터 삭제는 실행하지 않았다.
