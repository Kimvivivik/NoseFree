# 우선 작업 검증 기록 · 2026-11-26

## 완료한 변경

- `src/features/user-management/AuthProvider.tsx`, `AuthPanel.tsx`: 기존 구현 이동. `src/auth/`는 호환 export.
- `src/features/records/api.ts`: 기존 API 이동. `src/services/dailyRecords.ts`는 호환 export.
- `src/app/_layout.tsx`, `src/features/records/DailyRecordScreen.tsx`: 기능 폴더를 직접 참조하도록 import 변경.
- `src/features/`의 8개 README: 책임·기존 시연 코드·미구현 범위 명시. 나머지 여섯 모듈의 신규 동작은 구현하지 않음.
- `scripts/verify-e2e.mjs`: 인증 전용 사전 검사에서 A/B를 독립 검사. 한 계정 실패가 다른 계정 진단을 가리지 않음. 비밀번호·JWT·사용자 ID는 결과 출력에서 제외.
- `.node-version`, `.github/workflows/ci.yml`: Node 버전 고정, push/PR CI 구현. 환경 파일 자동 로드를 끄고 배포·production 작업은 제외.
- `docs/architecture/README.md`, 루트 README: 설계–코드–테스트 매핑 및 실행 조건 기록.

## 결과

| 검사 | 결과 | 범위·한계 |
|---|---|---|
| 브랜치 / remote | initial-development / remote 없음 | Git 설정 변경·push 없음 |
| 실제 Auth A | 실패: 400 invalid_credentials | 비밀번호 오류·이메일 오류·계정 부재를 공개 응답으로 구별 불가 |
| 실제 Auth B | 성공 | 로그인 및 Auth.getUser의 이메일 인증·사용자 ID 일치 확인 |
| 배포 함수 보안 smoke | 6개 성공 | CORS 204, 미인증·잘못된 JWT·위조 JWT·공개 키 Bearer 사용 401 |
| production 기록 CRUD·날짜 유일성·A/B RLS | 미검증 | A 계정 인증 불가로 쓰기 전 중단 |
| Expo UI → 서버 → DB → UI | 미검증 | 번들 빌드가 화면 조작 검증을 대신하지 않음 |
| npm ci --no-audit --no-fund | 성공 | lockfile 기준 540개 설치. npm이 Deno install script 관련 경고를 표시했으나 이후 Edge 검사 성공 |
| npm run typecheck | 성공 | 이동 후 기존 코드 타입 검사 |
| npm test | 82개 성공, 실패 0 | 실제 임시 PostgreSQL/PGlite의 날짜 유일성·A/B RLS·DELETE 거부·CASCADE·입력 제약과 HTTP 처리 검증. 실제 Supabase Auth는 fixture |
| npm run lint --if-present | 건너뜀 | lint 스크립트 없음 |
| npm run export:web | 성공 | EXPO_NO_DOTENV=1, CI=true로 비밀 없는 CI 조건 확인. 오래된 Metro 캐시는 자동 전체 재탐색으로 복구 |
| npm run check:edge | 성공 | 네트워크 제한으로 패키지 다운로드가 차단된 첫 시도 후 허용된 재실행에서 통과 |
| 스크립트 문법 / git diff --check | 성공 | 정적 검사 |
| GitHub Actions 원격 실행 | 미검증 | remote·업로드 승인 없음. 로컬 검사 결과와 구분 |
| production 기존 SQL 보존 | 성공 | SHA256 4C5867379A73F0D126F5D14E2EF0096D59A02C5ECA0AC8BF04971236B7A38406 유지 |

의존성 설치 중 인증 재검사를 너무 일찍 시작한 한 차례는 모듈 설치가 끝나지 않아 모듈 조회 오류로 종료했다. 설치 종료 후 다시 실행해 A 실패·B 성공을 확인했다. 이를 서버 인증 장애로 분류하지 않는다.

이번 실행에서 DB 기록 생성·수정·삭제는 0건이며 E2E 원장도 생성되지 않았다. RLS·DELETE 권한·Auth 설정·migration·함수 배포는 변경하지 않았다. 로컬 환경 파일 두 개의 Git 제외도 확인했다.

## 재개 조건

1. 계정 소유자가 같은 production 프로젝트의 A 이메일·비밀번호 및 `.env.e2e.local`을 확인한다. 비밀번호는 채팅이나 Git에 전달하지 않는다. dotenv의 `#` 포함 값은 올바르게 따옴표 처리한다.
2. `npm.cmd run test:e2e -- --auth-only`가 두 계정 모두 성공하는지 확인한다.
3. production 쓰기 재개 전 대상과 두 합성 기록·정리 범위를 다시 제시하고 승인을 확인한다. 기존 계정 기록은 덮어쓰지 않으며 기존 운영자 권한으로 원장의 생성 ID만 정리한다.
4. 실제 API E2E 후 Expo UI 왕복을 별도로 검사한다. 로컬 PostgreSQL 성공을 production RLS 성공으로 표시하지 않는다.
5. GitHub 저장소 URL을 확인하고 remote 연결·코드 업로드 범위를 제시한다. 승인 후 push/PR로 CI를 실행하고 실행 URL과 결과를 기록한다. 현재 untracked 파일이 많으므로 업로드 전 문서·소스·비밀 제외 범위를 검토한다.

세 가지 우선 작업이 완료되지 않아 환경정보·분석·가이드·추이·악화·주간 리포트의 신규 기능 구현은 보류한다.
