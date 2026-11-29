# 26SWE-project

## Report DB 적용 전 최종 검토

원격 카탈로그와 SQL 초안을 대조하고 서버 역할 권한·정책 정의 기반 결과 저장·FK 인덱스·안전 rollback을 보완했습니다. 기존 173개 + 신규 6개, 총 179개 테스트 통과. [검토 결과와 적용/롤백 계획](docs/architecture/report-db-final-review.md)을 참고하세요. 다중 정책 대표값 및 과거 재계산 선택은 확인 대기이며, SQL은 아직 drafts에만 있습니다. Production 적용·기존 데이터 변경·함수 배포·push는 하지 않았습니다.

## Nose Score UI 지원·Report DB 설계 초안

읽기 전용 조회 시점(2026-11-26 KST)에 설정 계정 A는 오늘 기록이 있었고 B는 없었습니다. 브라우저 로그인 계정은 별도이며 [사전조건·수동 판정표](docs/architecture/nose-score-ui-checklist.md)를 참고하세요. 새 Nose Score UI 결과는 아직 Not Tested입니다.

[Report 저장 설계](docs/architecture/report-storage-design.md)와 `supabase/drafts/202611260001_report_assessments.sql` 초안을 작성했습니다. 환경·분석 이력과 버전·소유자·날짜를 보존하고 기록 수정 시 최신 조회에서 무효화하는 제안입니다. 정식 migrations 폴더 밖의 미적용 초안이며 production·Report 기능은 변경하지 않았습니다. 기존 165개 + 로컬 초안 8개, 총 173개 테스트 통과. 아래는 이전 단계 이력입니다.

## 환경위험도 정책 v1

`environment-risk-v1`을 적용해 Home의 실제 Nose Score 계산을 활성화했습니다. PM2.5만 사용하고 습도는 표시 전용입니다. NoseFree 자체 규칙이며 공식 대기질 등급이나 의료 진단 점수가 아닙니다. 기존 144개 + 신규 21개 = 165개 테스트, TypeScript·Edge 정적 검사·Web 빌드가 통과했습니다. [정책·구현·수동 검증·DB 설계](docs/architecture/environment-risk-v1.md)를 참조하세요. 아래는 과거 구현 이력입니다.

## Nose Score 분석 모듈

공식·입력 검증·기여도·GOOD/CAUTION/HIGH 분류와 Home의 기록/환경 조합을 구현했습니다. **PM2.5·습도→환경위험도 구간과 결합 기준은 과제 문서에서 확인되지 않아 앱 정책을 미확정으로 유지합니다.** Home은 데이터가 있어도 해당 사유와 미계산을 표시하며 임의 점수나 고정 69점을 사용하지 않습니다. 테스트용 정책은 앱에 적용하지 않습니다.

기존 121개 + 분석 회귀 23개, 총 144개가 통과했고 TypeScript·Edge 정적 검사·Web 빌드가 통과했습니다. [분석 구현 결과·미확정 기준·수동 확인·향후 저장 설계](docs/architecture/assessment-implementation.md)를 참조하세요. Report·가이드·알림·주간 집계의 신규 기능이나 DB 변경은 이번에 하지 않았습니다.

## 환경정보 모듈·E2E 최종 정리

사용자 수동 브라우저 Daily Record/Home UI 통과를 반영했고, 추적 원장의 두 기록은 소유자·날짜를 확인한 뒤 정리하여 잔여 0건을 확인했습니다. Home에 Open-Meteo 기반 지역 선택 환경정보를 연결했습니다. 지역 미선택 시 조회하지 않고, PM2.5·PM10·실외 습도·기온·날씨의 모델 값과 출처·유효/조회 시각·누락/오류를 표시합니다. Nose Score는 계속 미계산입니다.

기존 102개 + 환경정보 Mock HTTP 회귀 19개, 총 121개와 TypeScript·Edge 정적 검사·Web 빌드가 통과했습니다. 신규 환경 패널의 브라우저 동작과 GitHub Actions 원격 실행은 아직 미검증입니다. [환경정보·CI·정리 결과](docs/architecture/environment-implementation.md)를 최신 상태로 참고하세요. 아래 절은 이전 단계 이력입니다.

## Home 실제 Daily Record 조회

Home은 로그인한 사용자의 KST 오늘 기록을 기존 Edge API로 조회합니다. 증상·생활정보, 로딩·기록 없음·오류를 구분하며 재진입 시 다시 조회하고 계정 전환·로그아웃 시 이전 결과를 제거합니다. Nose Score는 **미계산**, 환경·가이드·알림은 **미연동**으로 표시합니다. Report는 아직 Mock 미리보기입니다.

기존 93개 + 신규 Home/KST 회귀 9개, 총 102개 테스트와 TypeScript·Edge 정적 검사·Web 빌드가 통과했습니다. 실제 A/B의 보존 기록을 Home 조회 경로로 읽기 전용 확인했습니다. **실제 UI E2E와 기록 정리는 사용자 확인 대기**이며 테스트 기록 2건을 변경·삭제하지 않았습니다. [단계별 결과와 수동 확인 절차](docs/architecture/home-live-records.md)를 참고하세요.

## 회귀 테스트·실제 API E2E 검증

기존 82개와 신규 Mock 회귀 테스트 11개, 총 93개가 통과했습니다. TypeScript·Edge 정적 검사·Expo Web 빌드도 통과했습니다. production의 A/B 인증, 2026-11-26 고정 날짜 저장·재로그인 조회·수정·날짜 유일성·RLS 격리·위조 거부·경계값 검증이 통과했고 테스트 세션을 종료했습니다.

**Expo UI는 브라우저 자동화 도구 부재로 Not Tested이며 수동 확인 대기 중입니다. 이번 실행의 가상 기록 2건은 UI 완료 전 삭제 금지 조건에 따라 보존 중이고, 최종 정리는 아직 실행하지 않았습니다.** 다른 날짜에 기록을 만들거나 전체 E2E를 재실행하지 마세요. 현재 수동 확인 주소는 `http://localhost:8084/record`입니다.

케이스별 예상/실제 결과, 오류 수정, 수동 UI 절차, 정리·CI 상태는 [회귀 테스트 보고서](docs/architecture/regression-report.md)에 정리했습니다. Git remote가 없어 GitHub Actions 원격 실행은 Not Tested입니다. 아래 문서는 이전 단계의 이력이며 현재 결과는 이 절과 보고서를 기준으로 합니다.

## 구조·CI 우선 작업 (2026-11-26)

사용자 관리 구현을 `src/features/user-management/`, 기록 API를 `src/features/records/api.ts`로 이동했습니다. 기존 auth/services 경로는 호환 export를 유지합니다. 나머지 여섯 서브시스템 폴더에는 책임과 미구현 범위만 명시했으며 신규 기능은 시작하지 않았습니다.

설계 요구사항 번호·폴더 트리·프론트/백엔드/DB 의존관계·테스트 대응은 [아키텍처 매핑](docs/architecture/README.md)에 정리했습니다. `.github/workflows/ci.yml`은 Node 24.20.0에서 push/PR 시 lockfile 설치, TypeScript, 자동 테스트, 선택적 lint, Expo Web 빌드, Edge 정적 검사를 실행합니다. production 접속·변경·배포는 포함하지 않습니다. Git remote가 없어 GitHub Actions 원격 실행은 아직 검증하지 못했습니다.

2026-11-26 실제 Auth 재검사에서 A는 `400 invalid_credentials`, B는 로그인·서버 이메일 인증 확인에 성공했습니다. A/B 사전 검사는 이제 한 계정 실패가 다른 계정 결과를 가리지 않도록 독립 검사합니다. A 설정 확인 전에는 production 쓰기·삭제를 실행하지 않습니다. 신규 DB migration·함수 배포·RLS 변경은 없습니다.

## 현재 단계 · 일일 기록 E2E (2026-11-24)

기존 홈/기록/리포트 UI를 유지하고 **이메일 인증 → 기록 화면 → Edge Function → PostgreSQL** 연결 코드를 추가했습니다.
아래 1단계 문서는 초기 UI의 이력입니다. 현재 기록 화면은 Mock 저장을 하지 않습니다.
프로젝트 환경변수가 없으면 설정 안내를 표시하고 로그인·저장을 차단합니다. 실제 프로젝트 배포·계정 검증은 별도로 필요합니다.

**현재 상태: DB 마이그레이션 1개와 승인된 daily-records Edge Function 배포 완료(ACTIVE, version 1).** 실제 함수의 CORS·미인증/위조 JWT 차단 검증이 통과했습니다. 전용 테스트 계정 B의 실제 로그인·서버 이메일 인증 확인은 통과했으나, A는 HTTP 400 / invalid_credentials로 로그인에 실패했습니다. 인증 사용자 기록 저장·A/B 차단·Expo 화면 E2E는 미검증입니다. DB 구조·다른 함수·전역 Auth/Secrets 설정은 변경하지 않았습니다.

### 전용 계정 E2E 사전 검사 (2026-11-24)

`.env.local`의 대상과 CLI 연결이 NoseFree production으로 일치하며, `.env.e2e.local`에 서로 다른 A/B 계정과 쓰기 동의가 설정되어 있음을 값 출력 없이 확인했습니다. 환경 파일과 테스트 원장은 Git 제외 대상입니다. 비밀번호는 명령 인자나 로그에 출력하지 않고 환경 파일에서만 읽으며, 실패 진단은 계정 구분·HTTP 상태·오류 코드만 표시합니다. 환경 파일은 로컬 평문이므로 공유하거나 커밋하지 않습니다.

| 항목 | 결과 |
|---|---|
| 계정 A 실제 로그인 | 실패: HTTP 400 / invalid_credentials. 이메일·비밀번호 조합 또는 대상 프로젝트의 계정 존재 여부 확인 필요 |
| 계정 B 실제 로그인·서버 사용자 확인 | 성공: 이메일 인증 완료·익명 계정 아님 확인 |
| 저장·조회·수정·날짜 유일성·A/B 격리 | 미검증: 두 계정 인증을 전제로 하므로 쓰기 전 중단 |
| 이번 테스트 데이터 | 생성 0건, 원장 생성 없음, 삭제 실행 없음 |
| 원격 DB 검증 | 기존 테이블·RLS·권한·트리거·마이그레이션 검증 통과 |
| 정리 권한 | authenticated에는 DELETE 없음. 기존 운영자 권한으로 삭제 및 RLS 통과 가능함을 읽기 전용 확인 |
| TypeScript·E2E 스크립트 문법·diff 공백 검사 | 통과 |
| Expo Web | localhost:8083 HTTP 200. Orca 명령 오류와 분리 확인 |
| 브라우저 화면 조작·모바일 실기기 | 미검증 |

기존 E2E 스크립트는 두 계정 모두 비어 있는 2000년 1~2월 날짜 하나를 찾아 가상 DailyRecord를 계정별 최대 1건씩 생성합니다. 기존 기록을 덮어쓰지 않고, 생성한 ID·소유자·날짜만 Git 제외 원장에 저장합니다. 정리 스크립트는 이 범위만 기존 운영자 권한으로 삭제하고 잔여 건수를 확인합니다. 권한 부족 또는 저장 결과 불확실 시 중단하며 RLS·권한을 변경하지 않습니다.

Dashboard의 같은 프로젝트 Authentication → Users에서 계정 A를 확인하고, 정확한 이메일·비밀번호를 `.env.e2e.local`에서 수정한 뒤 아래 순서로 재검사합니다. 비밀번호는 채팅에 전달하지 않습니다. `#`가 포함된 비밀번호는 dotenv 주석으로 잘리지 않도록 파일 안에서 따옴표로 감쌉니다.

```powershell
npm.cmd run test:e2e -- --auth-only
npm.cmd run test:e2e
node scripts/cleanup-e2e.mjs
```

전체 테스트는 두 계정 인증 검사 성공 후 실행합니다. 개별 인증만 확인하려면 `--auth-only --account=A` 또는 `--auth-only --account=B`를 사용합니다. API 스크립트의 성공은 Expo UI 조작 검증을 대신하지 않습니다.

### daily-records Edge Function 배포·검증 결과

배포 전 함수 내부에서 미인증·잘못된 JWT가 DB 메서드 호출 전에 차단됨을 소스와 인증 관련 테스트 18개로 재확인했습니다. CLI 3.3.0으로 사용자 승인 명령을 그대로 실행해 daily-records 하나만 배포했습니다. 원격 목록에서 ACTIVE/version 1/verify_jwt=false 및 올바른 entrypoint·deno.json을 확인했습니다.

| 검토 항목 | 확인·보완 내용 |
|---|---|
| 사용자 인증 | Bearer 헤더 필수, `auth.getUser(token)`으로 Auth 서버 검증 후에만 저장소 생성 |
| 사용자 ID 위조 | 인증된 user.id만 사용. 요청 user_id/userId/record_id 등 미허용 필드 거부 |
| RLS | 공개 키 + 요청 사용자 JWT로 DB 클라이언트 생성. 본인 ID 필터와 기존 RLS 함께 적용 |
| 관리자 키 차단 | 서버 키 분류 검증을 추가해 sb_secret 및 service_role JWT가 설정되면 503으로 중단 |
| 환경변수 | SUPABASE_URL 및 플랫폼의 SUPABASE_PUBLISHABLE_KEYS.default 우선 사용, legacy SUPABASE_ANON_KEY 지원. 선택적 APP_SUPABASE_PUBLISHABLE_KEY 명시값은 엄격히 검증 |
| 입력 검증 | 날짜·증상 정수·수면·boolean·선택 가글·8KB 제한·알 수 없는 필드 검증. prototype 이름의 필드도 오류 처리 |
| CORS/오류 | OPTIONS 204, GET/PUT/PATCH는 인증 필수. 오류에도 CORS 적용, 원시 DB 메시지·토큰 출력 없음 |
| 의존성 | 함수별 deno.json 및 lock, Supabase JS 2.119.2 고정, 공유 모듈 포함 |
| 배포 대상 | NoseFree production / daily-records 하나. 함수명 생략·prune·DB push·Secrets 변경 금지 |

서버 환경변수 선택 순서는 명시적 APP_SUPABASE_PUBLISHABLE_KEY → 플랫폼 Publishable Key JSON의 default → legacy anon key입니다. 잘못된 명시값·잘못된 JSON·관리자 키는 조용히 우회하지 않고 503으로 중단합니다. 이 검사는 서버 설정의 키 종류를 제한하는 것으로, 사용자 JWT의 서명·유효성 검증은 Auth.getUser가 담당합니다. 클라이언트의 .env.local은 Edge 런타임에 업로드하지 않습니다. 기본 서버 키는 플랫폼 주입값을 사용하므로 별도 Secret 변경을 배포 전제로 하지 않습니다.

사용자 승인 후 실행 완료한 정확한 명령(추가 재배포는 변경 범위를 검토한 뒤 진행):

```powershell
npx.cmd --yes supabase@3.3.0 functions deploy daily-records --remote=eqjtnoyrxekjfwedlbre --use-api --no-verify-jwt --yes
```

- 첫 --yes는 npx 패키지 실행 확인, 마지막 --yes는 **사용자 배포 승인 후에만** 사용할 CLI 변경 확인입니다.
- --use-api는 Docker 없이 서버에서 번들링합니다. CLI 3.3.0은 함수 대상으로 --remote를 사용합니다.
- --no-verify-jwt는 config.toml의 verify_jwt=false와 동일합니다. 플랫폼의 legacy JWT 검사 대신 함수 내부 Auth.getUser 검증을 필수 적용합니다. 공개 키만으로 개인 기록에 접근할 수 없습니다.
- config.toml의 해당 함수 설정만 적용하며, 다른 함수·DB·전역 Auth/Secrets 설정은 변경하지 않습니다.
- 서버 번들·기동과 미인증 응답 검증은 완료했습니다. 인증 사용자 API 경로 및 Expo 로그인·저장 동작은 아직 검증하지 않았습니다.

실제 배포 후 확인:

| 검증 | 결과 |
|---|---|
| 함수 상태·인증 설정 | daily-records 1개 / ACTIVE / version 1 / verify_jwt=false |
| OPTIONS 브라우저 CORS preflight | 204, Origin·PUT/PATCH·Authorization 헤더 허용 확인 |
| JWT 없는 GET·PUT | 401 UNAUTHORIZED |
| 잘못된 JWT GET | 401 UNAUTHORIZED |
| Publishable Key를 Bearer로 전달 | 401 UNAUTHORIZED |
| 위조 JWT PATCH | 401 UNAUTHORIZED |
| 기존 DB 정의·권한·이력 | 사후 읽기 전용 검증 전체 통과, 기존 migration SHA-256 변경 없음 |
| Expo 환경변수 로드·Web 번들 | 통과. 실제 Expo 화면의 로그인·저장 검증을 뜻하지 않음 |
| 실제 인증 사용자 CRUD·A/B 격리 | 미검증, .env.e2e.local 설정 완료이나 A 로그인 실패로 쓰기 전 중단 |
| Expo 화면·실기기 | 미검증. orca 명령이 CommandNotFoundException으로 실행되지 않아 자동화 중단 |

위 스모크 테스트에서는 인증 사용자 기록을 생성하지 않았으므로 생성한 테스트 기록과 정리 대상은 0건입니다. `node scripts/edge-smoke.mjs`로 자격 증명 출력 없이 재확인할 수 있습니다. 전체 Frontend → Edge → PostgreSQL E2E 완료로 표시하지 않습니다.

배포 후 검증 순서:

1. 배포된 함수 이름·상태·인증 설정 확인.
2. OPTIONS CORS, 토큰 없음/잘못된 JWT/공개 키를 Bearer로 전달한 요청의 401 확인.
3. 이메일 확인을 마친 전용 계정 A/B로 합성 기록만 저장·조회·수정. 동일 날짜 ID·생성 시각 유지와 실제 DB 재조회 확인.
4. B의 A 기록 조회·수정 차단, 요청 사용자 ID 위조 거부, 직접 Data API의 RLS 차단 확인.
5. Expo에서 실제 로그인→기록 저장→앱/페이지 재실행→조회·수정→계정 전환을 별도 확인. Node API 테스트 성공은 Expo UI E2E 성공으로 보지 않음.

현재 `.env.e2e.local`은 없으므로 A/B 실사용자 API 검증은 계정 설정을 기다립니다. 전용 계정 정보는 `.env.e2e.example`을 복사한 로컬 파일에만 작성하며 채팅·Git에 넣지 않습니다. 기존 일반 사용자 계정이나 실제 건강정보는 사용하지 않습니다. 테스트 실패 시 단계명과 오류 종류만 출력하고 계정·토큰·원시 응답은 출력하지 않습니다.

필요한 계정 설정:

1. 앱의 기록 → 회원가입 또는 Dashboard의 테스트 사용자 생성으로 이메일 확인된 전용 계정 A/B를 준비합니다. 앱 가입을 사용하면 인증 메일을 받을 수 있는 전용 주소/별칭이 필요합니다. 기존 전역 이메일 확인 설정을 해제하지 않습니다.
2. 비밀번호는 Expo UI 조건에 맞춰 8자 이상으로 설정합니다. 계정 비밀번호는 채팅에 보내지 않습니다.
3. 아래 명령으로 빈 템플릿을 복사한 뒤 E2E_TEST_EMAIL_A / E2E_TEST_PASSWORD_A / E2E_TEST_EMAIL_B / E2E_TEST_PASSWORD_B를 로컬에 입력하고 NOSEFREE_E2E_ALLOW_WRITES=true로 설정합니다.

```powershell
if (-not (Test-Path -LiteralPath '.env.e2e.local')) { Copy-Item -LiteralPath '.env.e2e.example' -Destination '.env.e2e.local' }
npm.cmd run web -- --clear --port 8081
# 계정·로컬 설정 준비 후 가상 데이터 API 검증:
npm.cmd run test:e2e
# 이번 실행이 반환한 가상 기록 ID만 운영자 CLI로 정리:
node scripts/cleanup-e2e.mjs
```

테스트는 기존 기록이 없는 2000년 1~2월 날짜를 선택합니다. 생성한 recordId/userId/날짜는 Git 제외 원장 `supabase/.temp/e2e-run.json`에만 저장합니다. 정리 도구는 대상 프로젝트·최대 2개 recordId·각 소유자·정확한 가상 날짜를 검사하고 해당 행만 삭제한 뒤 남은 대상 행 0건을 재조회합니다. DELETE 권한/RLS/DB 구조를 변경하지 않습니다. 응답 유실로 미확정 쓰기가 있으면 추정 삭제하지 않고 원장 대조를 요구합니다. 현재는 기록을 생성하지 않아 정리 도구도 실행하지 않았습니다. Expo에서 수동 생성하는 별도 가상 기록은 ID를 따로 기록해 범위를 확인한 후 정리해야 합니다.

배포 전 전체 로컬 테스트 82개, 최종 인증/설정 테스트 18개·Edge Deno 타입 검사·E2E/정리 스크립트 문법 검사·환경변수를 반영한 Expo Web 번들이 통과했습니다. 정리 도구의 실제 삭제 검증과 인증 사용자 E2E는 아직 미실행입니다.

참고: [서버 환경변수](https://supabase.com/docs/guides/functions/secrets), [새 키와 JWT 검증](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys), [함수별 의존성](https://supabase.com/docs/guides/functions/dependencies).

### 클라우드 최종 검토·적용 결과

- 프로젝트 루트 `.env.local`의 `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` 설정·형식을 확인했습니다. 실제 값은 출력하거나 코드에 복사하지 않습니다.
- 기존 `src/lib/supabase.ts`가 위 값을 읽습니다. 네이티브 세션 유지·자동 갱신, Web 지원, 잘못된 키 차단 설정을 유지합니다. 중복 SDK 설치·클라이언트 생성은 하지 않았습니다.
- 적용 대상 SQL: `supabase/migrations/202611230001_daily_records.sql`. `daily_records` 테이블 1개, `touch_daily_record()` 함수 1개와 수정 트리거 1개, RLS 정책 3개 및 컬럼별 접근 권한을 생성합니다.
- 사용자/날짜 유일성, 4개 증상의 정수·범위, 수면·가글 입력 제약, 생성/수정 시각을 DB에서 보장합니다.
- 인증 사용자는 본인 행만 조회·입력·수정할 수 있습니다. 익명 접근·행 삭제·UUID/감사 시각 직접 쓰기를 허용하지 않습니다.
- 이 SQL은 기존 테이블을 삭제하거나 데이터를 이관하지 않습니다. 같은 테이블·함수가 이미 있으면 충돌하므로 원격 적용 전에 대상 프로젝트와 기존 스키마·마이그레이션 이력을 확인해야 합니다.
- `auth.users`의 사용자 삭제 시 해당 기록도 삭제되는 `ON DELETE CASCADE`가 포함됩니다. SQL 적용 자체가 사용자를 삭제하지는 않습니다.
- 최신 전체 로컬 테스트는 82개 통과입니다. 실제 Cloud의 Auth 설정 조회는 HTTP 200으로 성공했고 이메일 가입 활성화·이메일 확인 필수를 확인했습니다. 원격 RLS 정의·유효 권한은 검증했으며 사용자 A/B 로그인·기록 저장을 통한 E2E는 미검증입니다.
- CLI 3.3.0으로 사용자 로그인 상태를 확인하고 올바른 프로젝트에 link를 완료했습니다. 이전 access token 부재·IPv6 오류는 연결 후 재시도로 해결됐습니다.
- 로컬 연결 대상과 `.env.local`의 프로젝트가 일치하며, CLI가 저장한 Session Pooler 포트 5432와 IPv4 주소 사용 가능 여부를 확인했습니다. 연결 문자열·사용자명·비밀번호·IP 주소는 출력하지 않았습니다. CLI 연결 캐시는 `supabase/.temp/`에 있으며 Git 제외 대상입니다.
- 적용 직전 원격 public 사용자 테이블·뷰, daily_records 및 동명 함수가 없음을 다시 확인해 객체 충돌이 없었습니다. 이는 auth/storage 시스템 스키마가 비어 있다는 의미는 아닙니다.
- 승인된 해시·프로젝트·로컬 SQL 1개만 존재하는지 검사하고, dry-run의 pending 항목이 정확히 해당 SQL 1개이며 seed/별도 roles.sql이 0개인 것을 재확인했습니다.
- 사용자 승인에 따라 `db push --remote=<승인 대상> --skip-vault --yes`를 실행해 마이그레이션 1개만 적용했습니다. 적용 SQL을 수정하거나 다른 마이그레이션·Vault·seed·Edge 배포를 포함하지 않았습니다.
- 적용 후 public.daily_records의 13개 컬럼·CHECK/PK/UNIQUE/FK 제약, RLS 활성화·본인 데이터 조건의 정책 3개, 활성화된 BEFORE UPDATE 트리거·invoker 함수, 유효한 PK/UNIQUE 인덱스를 원격 조회로 확인했습니다.
- 유효 권한 검사에서 authenticated SELECT 및 입력 컬럼 10개의 INSERT/UPDATE는 허용되고, anon 테이블 접근·authenticated DELETE/관리 권한·UUID/감사 시각 컬럼 쓰기는 차단됨을 확인했습니다. 정보 스키마의 grant 목록은 조회 역할에 따라 비어 있을 수 있어 명시적 has_table_privilege/has_column_privilege로 검증했습니다.
- `daily_records.user_id → auth.users.id` 외래키의 ON DELETE CASCADE와 유효성을 확인했습니다. 계정 삭제·CASCADE 실행 시험·실사용자 레코드 쓰기는 하지 않았습니다.
- 원격 앱 마이그레이션 이력은 정확히 1개이고 로컬/원격 버전 모두 `202611230001`로 일치합니다. 실제 사용자 A/B E2E는 Edge Function 배포 등 후속 승인 이후 진행합니다.
- CLI 3.3.0의 DB 명령은 로컬이 기본 대상입니다. 원격에는 반드시 `--remote`를 지정합니다. dry-run에는 `--skip-vault`를 지정하고 seed/roles 포함 옵션은 사용하지 않습니다. 이번 실제 적용의 CLI 자동 확인은 해당 SQL에 대한 명시적 사용자 승인 범위에만 사용했습니다.
- 승인·적용한 마이그레이션 SHA-256: `4C5867379A73F0D126F5D14E2EF0096D59A02C5ECA0AC8BF04971236B7A38406`. 적용 전후 동일합니다.

읽기 전용 사전 점검 도구:

```powershell
# 키를 출력하지 않는 환경변수·Auth 설정 확인. --offline을 붙이면 네트워크 조회도 생략.
node scripts/cloud-preflight.mjs
# 아래 로그인은 본인 PowerShell에서 수행. 브라우저 인증 코드는 그 터미널에만 입력.
npx.cmd --yes supabase@3.3.0 login --agent no --output-format text
npx.cmd --yes supabase@3.3.0 link --project-ref YOUR_PROJECT_REF
npx.cmd --yes supabase@3.3.0 db query --remote --read-only --file supabase/preflight.sql --output json
npx.cmd --yes supabase@3.3.0 migration list --remote
npx.cmd --yes supabase@3.3.0 db push --remote --dry-run --skip-vault
# 프로젝트 일치 검사와 CLI 출력의 비밀값 마스킹을 포함한 읽기 전용 도구:
node scripts/cloud-review.mjs connection
node scripts/cloud-review.mjs schema
node scripts/cloud-review.mjs verify
node scripts/cloud-review.mjs history
node scripts/cloud-review.mjs dry-run
```

`supabase/preflight.sql`은 public 관계 목록과 daily_records의 컬럼·제약·RLS·컬럼/테이블 권한·트리거, 충돌할 함수 및 마이그레이션 이력 테이블 존재 여부만 조회합니다. 사용자 기록이나 auth.users 내용은 조회하지 않습니다. 빈 스키마·마이그레이션 적용 후 모두 read-only 트랜잭션에서 로컬 테스트를 통과했습니다. dry-run 성공은 기존 스키마 충돌이 없다는 증명이 아니므로 카탈로그 비교를 별도로 수행합니다.

DB 적용은 완료됐습니다. `supabase/verify_daily_records.sql`과 `cloud-review.mjs verify`는 원격 카탈로그·명시적 역할 권한·이력을 읽기 전용으로 확인합니다. Edge Function은 이후 별도 승인을 받아 daily-records 하나만 배포했고, 계정 생성/쓰기 E2E는 설정 대기 상태입니다.

### 구현 범위와 모듈

| 과제 5 | 이번 구현 |
|---|---|
| FG-00 사용자 관리 / F-01~03 | 이메일 회원가입·로그인·로그아웃·세션 복원, 모바일 AppState 자동 갱신 |
| FG-01 증상·생활기록 / F-11~19 | 입력 검증·날짜별 조회·생성·수정·선택 가글 입력 |
| FG-05 기록 조회 / F-51~52 | 날짜별 상세·최근 30일 목록·수정 진입 |
| FG-02/03/04/06/07 | 환경·점수·가이드·리포트·악화는 기존 Mock UI 유지, 아직 실제 기록에 연결하지 않음 |

F-04 프로필·지역 설정과 전체 추이 기능은 이번 E2E 범위에 포함하지 않습니다.
도메인의 User는 `auth.users`에 대응하고 DailyRecord는 SymptomRecord와 LifestyleRecord를 하나의 저장 단위로 묶습니다.
환경·평가 객체는 선택 관계이므로 환경·점수 없이 일일 기록을 저장할 수 있습니다.

```text
src/auth/                         # 인증 UI·세션 컨텍스트
src/lib/supabase.ts                # 공개 환경설정·SDK 초기화
src/features/records/              # 기존 탭 안의 실제 기록 UI
src/services/dailyRecords.ts       # Frontend → Edge HTTP 클라이언트
supabase/functions/_shared/        # 프론트/백엔드 공통 타입·검증·DB 매핑
supabase/functions/daily-records/  # JWT 검증·GET/PUT/PATCH·사용자 권한 DB 접근
supabase/migrations/              # 날짜 유일성·필드 제약·RLS·수정 시각 트리거
tests/                            # 계약·HTTP 처리·실제 로컬 PostgreSQL/RLS 검사
scripts/verify-e2e.mjs             # 배포 후 실제 Auth/Edge/DB 검증
```

### 데이터·보안 계약

- `UNIQUE(user_id, record_date)`: 같은 날짜의 PUT은 원자적 UPSERT, PATCH는 기존 기록만 수정합니다.
- 증상은 각 0~5 정수, 수면은 0~24시간/소수 둘째 자리까지, 외출·복약은 필수 boolean입니다.
- 가글은 `null`(미입력) 또는 0~2,147,483,647 정수입니다. 0과 미입력을 구분합니다.
- SQL은 소수 입력을 정수형 캐스팅으로 반올림하지 않도록 무스케일 numeric + 정수 CHECK를 사용합니다.
- record_id/user_id/record_date/created_at은 수정 시 불변이며 updated_at은 DB가 갱신합니다.
- RLS는 본인 행 SELECT/INSERT/UPDATE만 허용합니다. 익명 접근·행 삭제는 허용하지 않습니다.
- 요청의 user_id는 거부하고, 서버가 `auth.getUser(token)`으로 검증한 ID만 사용합니다.
- Edge Function도 publishable/anon key + 사용자 JWT를 사용합니다. service_role/secret key로 RLS를 우회하지 않습니다.
- `verify_jwt=false`는 새 키/서명 방식 호환 설정이며 인증 생략이 아닙니다. handler 내부 Auth 검증을 통과해야 저장소에 접근합니다.
- 네이티브 세션은 공식 React Native 예제의 AsyncStorage에, Web 세션은 SDK의 브라우저 저장소에 유지합니다. 기록 본문은 로컬 저장하지 않습니다.
- CORS는 bearer-token 방식의 모바일·Web 지원을 위해 허용합니다. CORS를 접근 제어로 사용하지 않으며 모든 데이터 접근은 JWT/RLS로 제한합니다.
- 날짜는 기기 현지 날짜의 YYYY-MM-DD, 생성·수정 시각은 UTC timestamptz입니다. 실제 달력 날짜를 검증합니다.
- 같은 기록을 여러 기기에서 동시에 수정하면 마지막으로 성공한 요청이 반영됩니다. 충돌 병합·오프라인 큐는 이번 범위가 아닙니다.
- 통신 실패 시 입력을 유지합니다. 로컬 Mock으로 저장 성공을 대신 표시하지 않습니다.

### 사용자가 준비할 Supabase 설정

#### A. Dashboard에서 나중에 할 일

메뉴 이름은 Dashboard 업데이트에 따라 조금 달라질 수 있습니다. 지금은 아래 값을 만들거나 제공하지 않아도 로컬 코드 검증이 가능합니다.

1. **프로젝트 생성**: Dashboard에서 New project를 선택하고 조직·개발용 프로젝트 이름·리전을 정합니다. DB 비밀번호는 비밀번호 관리자에 보관합니다. 앱 코드나 EXPO_PUBLIC 변수에는 넣지 않습니다. 프로젝트 준비 완료를 기다립니다.
2. **공개 연결 정보 확인**: 프로젝트의 Connect 대화상자에서 Project URL을, Settings → API Keys에서 publishable key를 확인합니다. 기존 코드에는 값을 넣지 않고, 나중에 `.env.local`에만 설정합니다. secret/service_role key는 이 구현에 필요하지 않습니다.
3. **이메일 인증 설정**: Authentication의 Sign In / Providers(또는 Providers)에서 Email 가입·이메일/비밀번호 로그인을 활성화하고 Confirm email을 켭니다. 비밀번호 최소 길이는 8자 이상으로 설정합니다. 첫 테스트에서는 두 개의 서로 다른 전용 이메일 계정을 사용합니다.
4. **인증 URL 설정**: Authentication → URL Configuration에서 Web 개발용 Site URL을 `http://localhost:8081`로 설정합니다. 다른 포트를 사용할 경우 같은 실제 주소로 맞춥니다. 현재 앱은 메일 링크로 이메일 확인 후 돌아와 수동 로그인하는 방식입니다. OAuth나 모바일 자동 로그인 콜백은 설정하지 않아도 됩니다. 실기기에서는 localhost가 PC 주소가 아니므로, 메일 확인에 필요한 접근 가능한 Web 주소를 별도로 사용합니다.
5. **DB 적용 후 확인**: 아래 B의 CLI로 마이그레이션을 한 번 적용한 뒤 Table Editor에서 `public.daily_records`와 RLS 활성 상태, Policies에서 본인 SELECT/INSERT/UPDATE 정책 3개를 확인합니다. 테이블을 Table Editor에서 먼저 수동 생성하거나 RLS를 해제하지 않습니다. SQL Editor의 관리자 조회 성공은 사용자 권한 검증을 의미하지 않습니다.
6. **Edge Function 설정**: Edge Functions의 Secrets에서 `APP_SUPABASE_PUBLISHABLE_KEY`에 같은 프로젝트의 publishable key를 설정합니다. SUPABASE_URL은 서버 기본 환경변수를 사용합니다. 이후 아래 B의 CLI로 다중 파일 함수 `daily-records`를 배포합니다. Dashboard에 index.ts 하나만 복사하면 handler와 공통 계약 파일이 누락됩니다.
7. **배포 후 확인**: Edge Functions 목록에서 `daily-records`를 확인합니다. 인증 처리는 config의 `verify_jwt=false`와 함수 내부 `auth.getUser` 조합을 유지합니다. 토큰 없는 요청은 401이어야 합니다. Authentication → Users에서 이메일 확인 상태를 확인하고 앱에서 저장·재조회한 뒤 Table Editor에서 행을 확인합니다.
8. **계정 간 검증**: 계정 A로 저장한 기록이 계정 B에게 보이지 않는지 앱과 아래 원격 E2E 스크립트로 확인합니다. 테스트 계정 비밀번호는 `.env.e2e.local`에만 두고 공유하거나 커밋하지 않습니다.

공식 안내: [Project URL/Connect](https://supabase.com/docs/guides/api/creating-routes), [API Keys](https://supabase.com/docs/guides/getting-started/api-keys), [Auth 설정](https://supabase.com/docs/guides/auth/general-configuration), [Function Secrets](https://supabase.com/docs/guides/functions/secrets).

#### B. 실제 연결을 시작할 때의 로컬 작업

1. Supabase에서 **개발용 프로젝트**를 생성하거나 기존 프로젝트의 적용 대상과 접근 권한을 확인합니다. 기존 프로젝트에 daily_records가 있다면 마이그레이션 충돌부터 검토합니다.
2. 프로젝트 URL과 publishable key를 확인합니다. `.env.example`을 `.env.local`로 복사해 두 값만 입력합니다. 비밀번호·access token·service_role/secret key는 EXPO_PUBLIC 변수나 Git에 넣지 않습니다.
3. Authentication에서 Email/Password 가입을 활성화하고 비밀번호 최소 길이를 8자 이상으로 설정합니다. 이메일 확인을 사용할 경우 인증 메일 링크 확인 후 앱으로 돌아와 비밀번호로 로그인합니다. 자동 딥링크 로그인은 이번 범위가 아닙니다.
4. 개발 Web의 Site URL을 `http://localhost:8081`로 설정합니다. 실기기에서 메일 링크를 열 때는 해당 기기에서 접근할 수 있는 허용 URL을 준비합니다. 이메일 확인 후 수동 로그인하므로 URL에서 세션을 자동 가져오지 않습니다.
5. 아래 CLI 로그인·프로젝트 연결을 본인 계정에서 수행합니다. DB 비밀번호나 access token은 CLI의 로컬 입력에만 사용하고 채팅으로 전달하지 않습니다.

```powershell
Set-Location 'C:\Users\codes\orca\workspaces\26SWE-project\initial-development'
if (-not (Test-Path -LiteralPath '.env.local')) { Copy-Item -LiteralPath '.env.example' -Destination '.env.local' }
# .env.local을 편집한 후:
npx.cmd --yes supabase@3.3.0 login --agent no --output-format text
npx.cmd --yes supabase@3.3.0 link --project-ref YOUR_PROJECT_REF
npx.cmd --yes supabase@3.3.0 db push --remote --dry-run --skip-vault
# DB 명령은 이번 프로젝트에서 이미 실행 완료. 새 변경은 별도 검토·승인 후에만 적용:
npx.cmd --yes supabase@3.3.0 db push --remote --skip-vault
# daily-records는 별도 승인을 받아 1회 배포 완료. 다음은 새 환경용 참고 명령:
npx.cmd --yes supabase@3.3.0 functions deploy daily-records --remote=YOUR_PROJECT_REF --use-api --no-verify-jwt
npm.cmd run web -- --clear --port 8081
```

기존 `supabase/config.toml`이 있으므로 `supabase init --force`로 덮어쓰지 않습니다. 원격 DB reset도 실행하지 않습니다.
서버 기본 SUPABASE_URL과 SUPABASE_PUBLISHABLE_KEYS.default(또는 legacy SUPABASE_ANON_KEY)를 사용합니다. APP_SUPABASE_PUBLISHABLE_KEY는 선택적 명시 설정입니다. 모든 경로에서 관리자 키는 차단하며 별도 Secret 변경은 기본 배포 전제가 아닙니다.
프로젝트는 사용자가 생성했고 CLI 연결·승인된 DB 마이그레이션 1개 적용 및 daily-records 함수 1개 배포를 완료했습니다.

### Edge API

기본 경로: `/functions/v1/daily-records`. `Authorization: Bearer <user access token>`과 `apikey` 헤더가 필요합니다.

| 요청 | 동작 |
|---|---|
| GET `?date=YYYY-MM-DD` | 본인 날짜별 기록, 미기록이면 `{record:null}` |
| GET `?from=YYYY-MM-DD&to=YYYY-MM-DD` | 본인 기간 기록, 최대 366일, 최신순 |
| PUT | 사용자/날짜 기준 생성 또는 수정 |
| PATCH | 기존 본인 날짜 기록 수정, 없으면 404 |
| OPTIONS | 인증 없는 CORS preflight |

PUT/PATCH는 다음 완전한 입력 객체를 사용합니다. 부분 PATCH가 아니라 전체 기록 교체입니다.

```json
{
  "recordDate": "2026-11-23",
  "symptoms": { "nasalCongestion": 4, "sneezing": 2, "runnyNose": 3, "nasalDryness": 4 },
  "lifestyle": { "sleepHours": 7.5, "wentOutside": true, "tookMedication": false, "gargleCount": null }
}
```

잘못된 입력은 422와 필드별 오류, 인증 실패는 401, 권한 실패는 403, 서버 연결 문제는 503 등으로 반환합니다. 서버의 원시 DB 오류·토큰·기록 내용을 로그나 응답에 노출하지 않습니다.

### 검증 방법과 현재 결과

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd test
npm.cmd run check:edge
npm.cmd run export:web
```

- 로컬 테스트는 PGlite의 실제 PostgreSQL 엔진에 SQL 마이그레이션을 적용하고 anon/authenticated 역할로 RLS와 제약을 검사합니다. auth.users/auth.uid는 테스트용 fixture이며 Supabase Auth 자체 검증이 아닙니다.
- HTTP 처리 테스트는 주입된 테스트 저장소를 사용합니다. 이 테스트만으로 배포된 Edge Function 동작을 검증했다고 보지 않습니다.
- 오프라인 통합 테스트는 실제 handler에 HTTP 요청을 보내고 로컬 PostgreSQL에 저장·재조회·수정합니다. Auth 검증과 DB 전송 계층만 테스트 어댑터로 대체합니다. 원격 네트워크 요청·실제 키·Supabase 프로젝트는 사용하지 않습니다.
- 이번 실행 결과는 아래 검증 표에 기록합니다. 1단계의 과거 검사 결과와 구분합니다.

| 2026-11-23 검사 | 결과 |
|---|---|
| 프론트엔드 TypeScript | 통과 |
| 공통 계약·HTTP 처리·PostgreSQL/RLS·오프라인 통합·스키마 조회·서버 키 검증 테스트 | 82개 통과 |
| Deno Edge Function 타입 검사 | 통과 |
| Web 번들 생성 | 통과 |
| Android/iOS Hermes 번들 생성 | 통과 (APK/IPA 빌드·실기기 실행 아님) |
| 원격 검증 스크립트 문법·미설정 차단 | 확인 |
| 실제 Auth 설정 읽기 | HTTP 200 · 이메일 가입 가능·이메일 확인 필수 |
| 실제 CLI 프로젝트 연결·IPv4 Session Pooler | 성공, 환경변수의 대상과 일치 |
| 원격 스키마·권한 | daily_records 13컬럼·유일성·RLS 3개·권한 제한·트리거·CASCADE 정의 검증 |
| 원격 마이그레이션 | 승인 SQL 1개 적용 성공, 로컬/원격 버전 202611230001 일치 |
| Edge Function 배포 | 승인 명령 실행 성공, daily-records ACTIVE/version 1 |
| 실제 함수 미인증·잘못된/위조 JWT·CORS | 6개 스모크 검사 통과, 401/204 확인 |
| 실제 Auth 이메일·영구 저장·원격 사용자 격리 | 미검증 |
| 브라우저 클릭·실기기 로그인/재실행 | 미검증 |

Orca 브라우저 자동화에 필요한 `orca` 명령이 이 세션에서 `CommandNotFoundException`으로 실행되지 않아 UI 자동 검증은 진행하지 않았습니다.
`.env.local`의 실제 연결값은 출력 없이 확인했습니다. 승인된 DB 마이그레이션 1개 및 daily-records 함수 1개만 적용/배포했습니다. 실제 사용자 레코드 조회/쓰기·계정 삭제 시험은 하지 않았습니다.

배포 후에는 이메일 인증을 마친 **서로 다른 전용 테스트 계정 2개**를 준비합니다. `.env.e2e.example`을 `.env.e2e.local`로 복사해 계정 정보와 `NOSEFREE_E2E_ALLOW_WRITES=true`를 로컬에 설정한 뒤 실행합니다.

```powershell
npm.cmd run test:e2e
```

검증 스크립트는 Auth 로그인 → Edge 저장/조회/수정 → 새 세션 재조회 → DB 행 확인 → A/B 직접 Data API RLS 차단을 검사합니다.
2000년 1~2월 중 양쪽 계정에 기록이 없는 날짜를 선택해 합성 기록을 각 1개 생성합니다. 기존 기록을 덮어쓰거나 삭제하지 않습니다. 합성 기록 ID는 Git 제외 원장에 남기며, 검증 후 `node scripts/cleanup-e2e.mjs`로 그 행만 정리합니다.
이 스크립트의 성공 전에는 원격 E2E 완료로 표시하지 않습니다. UI에서 로그인→저장→앱 재실행→지난 기록 수정→다른 계정 전환까지 수동 검증도 별도로 필요합니다.

참고: [React Native Auth](https://supabase.com/docs/guides/auth/quickstarts/react-native), [Edge 인증 헤더](https://supabase.com/docs/guides/functions/auth-headers), [Edge 배포](https://supabase.com/docs/guides/functions/deploy).

---

아래는 보존한 1단계 초기 UI 기록입니다. 현재 E2E 범위는 위 설명을 기준으로 합니다.

## NoseFree · 1단계 기본 UI

비염 증상·생활·환경 기록을 위한 React Native + Expo + TypeScript 모바일앱입니다.
Expo Router로 홈 / 기록 / 리포트 하단 내비게이션을 구성하고 Expo Web 미리보기를 지원합니다.

현재 모든 기록·환경·점수·추천은 **고정 Mock 데이터**입니다. Supabase와 외부 API는 연결하지 않았습니다.
Nose Score는 의료적으로 검증된 진단·치료 지표가 아닌 시연용 자가관리 참고 정보입니다.

### 이번 단계의 범위

- 홈: 상태 요약, 환경정보, 관리 가이드 상세 모달, 악화 알림 영역
- 기록: 오늘 / 지난 / 환경 상단 탭, 증상 단계·생활정보 입력 미리보기, 날짜별 점수 예시
- 리포트: 69점 예시, 기여도 합계, 3일/7일 점수 막대 그래프, 주간 요약 예시
- 기존 과제 3의 화면 구조와 민트·화이트 색상 체계 적용

입력은 화면 내 상태만 바꾸며 저장·검증·점수 재계산을 하지 않습니다. 재실행하거나 화면이 새로 마운트되면 초기화됩니다.
실제 과거 기록 상세·수정, 증상별 그래프, 점수 계산 서비스, 악화 판정·알림 저장, 자동 주간 리포트는 후속 단계입니다.
홈 알림은 시연 기준일의 표시 예시이며 자동 감지 결과가 아닙니다.
리포트의 최근 7일 요약은 스케줄러가 생성한 확정 주간 리포트가 아닙니다.

### Windows PowerShell 실행

Node.js 24 LTS 환경에서 초기화했습니다. PowerShell 실행 정책으로 `npm.ps1`이 차단되는 경우에도 사용할 수 있도록 `.cmd` 명령을 사용합니다.

```powershell
Set-Location 'C:\Users\codes\orca\workspaces\26SWE-project\initial-development'
npm.cmd ci
npm.cmd run web -- --port 8081
```

브라우저에서 `http://localhost:8081`을 엽니다. 8081 포트를 사용 중이면 `--port 8082`로 실행하고 같은 포트로 접속합니다.
캐시 초기화가 필요하면 `npm.cmd run web -- --clear --port 8081`을 사용합니다.

```powershell
npm.cmd run typecheck
npm.cmd run export:web
npm.cmd start
```

`npm.cmd start`는 모바일용 QR 코드를 표시합니다. 프로젝트 SDK에 호환되는 Expo Go 또는 개발 빌드가 필요합니다.
Android 에뮬레이터가 준비된 경우 `npm.cmd run android`를 사용할 수 있습니다.
Windows에서는 iOS Simulator를 실행할 수 없습니다. iPhone의 호환 Expo Go 또는 macOS 환경에서 별도 확인해야 합니다.

### 프로젝트 구조

```text
src/
  app/
    _layout.tsx           # 최상위 Stack·Safe Area·상태바
    (tabs)/
      _layout.tsx         # 홈 / 기록 / 리포트 하단 탭
      index.tsx           # 홈
      record.tsx          # 기록 내부 상단 탭·입력 미리보기
      report.tsx          # 분석·그래프·주간 요약
  components/ui.tsx       # 공통 페이지·카드·버튼·모달
  data/mock.ts            # 명시적인 시연 데이터
  theme.ts                # 색상·공통 스타일
app.json                  # Android / iOS / Web·Router 설정
tsconfig.json             # 엄격한 TypeScript 검사
doc/                      # 기존 요구사항·설계 자료 보존
```

필수 Expo Router·웹 실행 의존성만 사용하며 UI 라이브러리·차트 패키지·DB SDK는 추가하지 않습니다.
초기화는 공식 blank-typescript 템플릿을 임시 폴더에서 생성한 후 필요한 설정만 루트에 반영했습니다.
참고 자료는 현재 `doc/references/`가 아닌 `doc/` 바로 아래에 있습니다.

### 다음 단계의 규칙 계약

- 점수: 코막힘×6 + 재채기×4 + 콧물×5 + 코 건조×3 + 환경 위험도×2
- 상태: 양호 0–34 / 주의 35–69 / 높음 70–100
- 악화: 연속 3일에서 두 증가량이 각각 5점 이상이며 전체 상승폭이 15점 이상
- 높은 상태 지속: 연속 3일 모두 70점 이상
- 환경 필수값 부족 시 기록 저장 유지, 점수 산출 보류
- 실제 서비스 구현 시 계산·악화 감지 분리, 설정·버전 관리, 과거 수정 재평가

위 규칙은 이번 단계에 실행 서비스로 구현하지 않았습니다.

### 실행·검사 결과 (2026-11-19)

| 항목 | 결과 |
|---|---|
| `npm.cmd run typecheck` | 통과 |
| `npx.cmd expo install --check` | 통과, 의존성 호환 확인 |
| `npm.cmd run export:web` | 통과, `dist/` 생성 |
| `npx.cmd expo config --type public` | 통과, Android/iOS/Web·Router 설정 확인 |
| `npx.cmd expo export --platform android --output-dir .expo/android-check` | 통과, Hermes 번들 생성 |
| `npx.cmd expo export --platform ios --output-dir .expo/ios-check` | 통과, Hermes 번들 생성 |
| Expo Web 개발 서버 | `http://localhost:8081` HTTP 200 확인 |
| `git diff --check` | 통과 |
| 브라우저 실제 화면·클릭·스크롤 | 미확인, computer-use 세션 중단 |
| Android/iOS 실기기·에뮬레이터 실행 | 미확인 |

개발 서버 검사는 `$env:EXPO_OFFLINE='1'` 설정 후 `npm.cmd run web -- --localhost --port 8081`로 실행했습니다.
서버 실행 중 최신 React Native DevTools의 캐시 경로 접근이 제한되어 fallback 버전이 사용되었습니다. Metro 서버 응답은 정상이며 최신 DevTools는 미검증입니다.
Android/iOS 번들은 샌드박스의 Hermes 실행 제한 때문에 권한 허용 후 재실행하여 통과했습니다. 이는 APK/IPA 네이티브 빌드 또는 실제 단말 실행 검증을 의미하지 않습니다.

기존 `doc/`와 Git 설정은 수정하지 않았고 README의 원래 프로젝트 제목을 유지한 채 설명을 추가했습니다.
