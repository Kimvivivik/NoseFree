# NoseFree 회귀 테스트 및 Daily Record E2E 결과

실행 기준: 2026-11-26, initial-development 작업 트리. 정성 평가는 제외한다. 아래 결과는 이번 실행에서 확인한 기능 검증이며 과거 테스트 결과와 구분한다.

**최종 정리: 실제 Supabase API/DB E2E와 사용자 수동 브라우저 UI 확인 통과. 사용자가 2026-11-26 Daily Record·Home의 조회·수정·새로고침·계정 전환·로그아웃 검증을 완료했다고 보고했다. 자동화 UI 실행 성공으로 기록하지 않는다. 기존 자동 회귀 102개 결과는 유지하며, 이후 환경정보 19개를 추가한 총 121개도 통과했다.**

정리 실행 결과: 원장의 생성 ID 2개를 읽기 전용 사전 조회하여 소유자·날짜 2026-11-26 일치 2건 확인 → 같은 ID+소유자+날짜 조건으로 삭제 2건 → 잔여 0건 확인. cleanupCompleted=true, schemaChanged=false. 계정·다른 기록·DB/RLS 구조는 변경하지 않았다. 아래 미실행/대기 문구는 최초 API 실행 시점의 이력이며, UI/정리의 최종 상태는 이 절과 갱신된 행을 따른다.

## 1. 범위·안전 조건

- production 프로젝트는 `eqjtnoyrxekjfwedlbre`, 테스트 날짜는 KST 날짜 문자열 `2026-11-26`으로 고정했다. 시스템 시각·UTC 변환·빈 날짜 자동 탐색을 사용하지 않는다.
- A/B 로그인과 getUser, 서로 다른 사용자 ID를 확인했다. 두 계정의 해당 날짜 GET이 모두 null임을 확인한 뒤 쓰기를 시작했다.
- 실제 JWT와 공개 키로 Edge Function 및 Data API/RLS를 검증했다. 격리 검증에 관리자 권한을 사용하지 않았다.
- 기존 운영자의 DELETE·RLS 통과 권한은 쓰기 전에 읽기 전용으로 확인했다. 일반 사용자 DELETE는 여전히 금지다.
- A/B 각 1건, 총 2건만 생성했다. 생성 ID·소유자·날짜는 Git 제외 원장 `supabase/.temp/e2e-run.json`에 보관했다. 미확정 쓰기는 0건이다.
- 비밀번호·이메일 전체 주소·토큰·사용자 ID를 결과 로그/보고서에 출력하지 않았다. 계정·DB 구조·RLS·migration·함수 배포·Git remote/push는 변경하지 않았다.
- 기존 migration SHA256: `4C5867379A73F0D126F5D14E2EF0096D59A02C5ECA0AC8BF04971236B7A38406` 유지.

공통 입력 I: 날짜 2026-11-26, 증상 (코막힘 4, 재채기 2, 콧물 3, 건조 4), 수면 7.5, 외출 true, 복약 false, 가글 null. 수정 입력 U: I에서 수면 6.25, 가글 0. 경계 입력 L/H: 증상 전부 0/5, 수면 0/24, 가글 null/0. 경계값은 같은 A 기록을 PATCH하고 U로 복원했다.

## 2. 실행 명령과 결과

| 명령 | 결과 | 객관적 증거·한계 |
|---|---|---|
| npm.cmd run typecheck | Pass | 기능 폴더·기존 호환 export를 포함한 src 타입 검사 |
| npm.cmd test (추가 전) | Pass | 기존 82개, 실패 0 |
| node --test tests/frontend-regression.test.ts tests/auth-regression.test.ts | Pass | 추가 11개, 실패 0 |
| npm.cmd test (최종) | Pass | 기존 82 + 신규 11 = 93개, 실패 0 |
| npm.cmd run check:edge | Pass | Deno 정적 검사. 배포 없음 |
| npm.cmd run export:web | Pass | EXPO_NO_DOTENV=1, CI=true 조건에서 번들 852 모듈 생성. 실제 UI 동작과 구분 |
| npm.cmd run lint --if-present | Not Tested | lint 스크립트가 없어 건너뜀 |
| npm.cmd run test:e2e | Pass | 실제 Auth → Edge → PostgreSQL 저장·수정·새 로그인 조회·RLS·경계 검증. 종료 코드 0 |
| git diff --check / node --check | Pass | 변경 파일 공백 및 E2E/정리 스크립트 문법 검사 |
| Expo /record HTTP | Pass | http://localhost:8084/record HTTP 200. UI 조작 성공을 의미하지 않음 |
| GitHub Actions 원격 실행 | Not Tested | Git remote 없음, push 미실행 |
| node scripts/cleanup-e2e.mjs | Pass | 사용자 수동 UI 통과 확인 후 소유자·날짜 일치 2건 삭제, 잔여 0건 |

## 3. 케이스별 결과

전제 P: 승인된 A/B, 배포된 daily-records, 기존 RLS. 전제 M: 네트워크 없는 Mock/PGlite. 전제 W: 실제 브라우저. 오류란 별도 결함 표에 명시하지 않은 Pass 항목에는 관찰된 오류가 없다. Not Tested는 실행하지 않은 항목이며 성공으로 간주하지 않는다.

| ID | 대상·목적 | 사전조건 / 입력 | 예상 결과 | 실제 결과 | 판정 |
|---|---|---|---|---|---|
| RG-01 | 로그인·사용자 확인 | P / A,B 계정 | signInWithPassword·getUser 성공, 인증 이메일·서로 다른 ID | 두 계정 검증 및 ID 불일치 assert 통과 | Pass |
| RG-02 | 테스트 세션 종료 | P / 생성한 모든 세션 | signOut 오류 없음, getSession null | testSessionsCleared=true | Pass |
| RG-03-M | 저장된 세션 복원 | M / Mock 로그인 후 같은 저장소의 새 클라이언트 | 재로그인 없이 동일 사용자, 로그아웃 후 복원 불가 | token 로그인 요청 1회, getUser/복원/종료 assert 통과 | Pass |
| RG-03-W | Web 새로고침 세션 | W / A 로그인 후 새로고침 | 동일 사용자 유지 | 사용자 직접 브라우저 수동 확인 통과 보고. 자동화 아님 | Pass |
| RG-04-M | 이전 사용자 지연 응답 차단 | M / A 요청 중 B 전환 또는 로그아웃 | A 응답을 반환하지 않고 401 오류 | 실제 프론트 전송 함수의 두 조건 assert 통과 | Pass |
| RG-04-W | 계정 전환 UI 상태 | W / A→B 전환 | A 폼·기록이 B 화면에 남지 않음 | 사용자 직접 수동 검증 통과 보고 | Pass |
| RG-05 | 기록 생성 | P / 빈 고정 날짜 + I | 본인 기록 1건 | A/B 모두 PUT 200, 서로 다른 ID·소유자 확인 | Pass |
| RG-06 | 영구 저장 조회 | P / A 새 로그인 + 날짜 GET | 저장한 U와 일치 | Edge 조회 6.25/0 및 직접 본인 DB 행 확인 | Pass |
| RG-07 | 기록 수정 | P / I→U PATCH | 값 변경, ID·createdAt 불변 | HTTP 200, 값·ID·createdAt assert 통과 | Pass |
| RG-08 | 날짜 유일성 | P / 같은 날짜 반복 PUT | ID 유지, 본인 날짜 행 1건 | upsert ID 및 실제 본인 DB count=1 확인 | Pass |
| RG-09 | 사용자별 날짜 | P / 같은 날짜 A/B 생성 | 사용자마다 독립 1건 | 서로 다른 ID, A 값 불변, 본인 목록 1건 | Pass |
| RG-10 | A/B 격리 | P / B가 A 알려진 ID SELECT·UPDATE, B의 빈 날짜 PATCH | 조회·수정 0건, PATCH 404, A 불변 | 실제 사용자 JWT·RLS로 모두 통과 | Pass |
| RG-11 | 소유자 위조 거부 | P / user_id,userId 위조 / 직접 위조 INSERT | API 422, DB 42501 | 모두 일치 | Pass |
| RG-12 | 미인증·잘못된 JWT 차단 | P / 무토큰·invalid-jwt·공개키 Bearer | 401, CORS OPTIONS 204 | 모두 일치. M 테스트는 저장소 접근 전 차단도 검증 | Pass |
| RG-13 | 잘못된 입력 거부 | P / 재채기 6; M / 음수·소수·누락·날짜·수면·boolean 오류 | 422/검증 오류, 기존 데이터 불변 | 실제 6 입력 거부, 나머지 계약·DB·HTTP 자동 테스트 통과 | Pass |
| RG-14 | 유효 경계 보존 | P / L,H를 기존 A 행에 PATCH | 0/5·0/24·null/0 보존, ID 유지 | 실제 HTTP 200 및 값 일치, U 복원 확인 | Pass |
| RG-15-M | API 오류·입력 보존 | M / 401·422·500·네트워크·5ms timeout·잘못된 응답 | 상태별 오류, AbortSignal 취소, 전달 입력 객체 불변 | 추가 테스트 통과 | Pass |
| RG-15-W | 실패 후 화면 입력 보존 | W / 저장 실패 | 오류 표시·편집 입력 유지 | 실제 React 화면 검증 미실행. 입력 객체 불변만으로 UI 보존을 주장하지 않음 | Not Tested |
| RG-16 | Expo UI 왕복 | W / 보존한 기록 조회·수정·새로고침·재조회·Home·B 전환 | 화면과 저장값 일치, 개인 기록 제거 | 사용자 직접 브라우저 수동 검증 통과 보고. 신규 생성은 별도 API 증거이며 자동 UI 테스트는 아님 | Pass |
| RG-17 | 모듈 이동 후 연결 | src 신규/기존 import / 타입·빌드, 실제 전송 함수 Mock | 경로 해결·번들 생성·JWT/메서드/본문 일치 | 타입·Web 빌드 및 GET/GET/PUT/PATCH 전송 assert 통과. 모든 호환 export의 브라우저 런타임 동등성은 별도 미실행 | Pass |
| RG-18 | 범위 제한 정리 | 원장 2개 ID·소유자·날짜 / 기존 운영자 | 이번 생성 행만 삭제 후 잔여 0 | precheck 2건 소유자·날짜 일치, 삭제 2건, 잔여 0건 | Pass |

## 4. 추가 자동 테스트 11개

`tests/frontend-regression.test.ts` 10개:

1. 실제 프론트 전송 함수의 JWT·공개 키·GET/GET/PUT/PATCH·본문 검증.
2. 로그아웃 상태에서 네트워크 호출 전 거부.
3. A 요청 중 B 전환 시 지연 결과 폐기.
4. A 요청 중 로그아웃 시 지연 결과 폐기.
5. HTTP 401 및 입력 객체 보존.
6. HTTP 422 및 입력 객체 보존.
7. HTTP 500 및 입력 객체 보존.
8. 네트워크 실패 및 입력 객체 보존.
9. 실제 AbortSignal 타임아웃 및 입력 객체 보존.
10. 잘못된 성공 응답 502 처리.

`tests/auth-regression.test.ts` 1개: Mock Auth 서버·실제 Supabase SDK로 로그인, getUser, 저장소 기반 새 클라이언트 복원, 로그아웃, 재생성 클라이언트의 잔여 세션 없음 검증. production 미접속이며 React AuthProvider의 렌더링·브라우저 저장소 이벤트·실제 토큰 자동 갱신 검증은 아니다.

## 5. 발견 사항·수정·재검사

| 발견 사항 | 원인 | 수정 파일·내용 | 재검사 |
|---|---|---|---|
| 프론트 API 직접 테스트가 Node strip-only 모드에서 실패 | 기존 RecordApiError의 TypeScript parameter property를 Node가 지원하지 않음 | records/transport.ts에 같은 동작의 명시적 필드·대입 사용 | 추가 11개·최종 93개·typecheck·Web 빌드 Pass |
| 프론트 API가 플랫폼 singleton에 결합되어 Mock 검증 어려움 | api.ts가 lib/supabase를 직접 사용 | api.ts는 기존 공개 API 유지, transport.ts의 createDailyRecordsApi에 client/fetch/timeout 주입. production timeout 20초 유지 | 전송·오류·지연 응답 테스트 Pass |
| 기존 E2E가 2000년 빈 날짜를 자동 탐색 | 과거 테스트 범위 | verify-e2e.mjs를 승인 프로젝트·2026-11-26으로 고정, 양쪽 기존 기록 존재 시 중단 | 실제 empty 확인 후 고정 날짜 2건만 생성 |
| 기존 정리 스크립트 날짜 제한이 2000년 | 과거 cleanup 범위 | cleanup-e2e.mjs를 같은 production ref·2026-11-26으로 고정. ID·소유자 조건 유지 | 문법 Pass, 삭제는 UI 완료 후 대기 |
| 세션 signOut 오류가 무시될 수 있음 | allSettled 결과 미검사 | verify-e2e.mjs에서 signOut 오류 및 getSession null 확인, 실패 시 비정상 종료 | 실제 testSessionsCleared=true |
| 브라우저 자동화 불가 | orca 실행 파일 CommandNotFoundException | 설치·GUI 대체 우회 없이 수동 절차 제공 | UI Not Tested |

이번 검증에서 기존 기능의 사용자 관점 동작 회귀가 재현되지는 않았다. 테스트 실행 호환성과 검증 스크립트의 범위·정리 확인을 보완했다. 화면을 실행하지 않은 항목까지 회귀 없음으로 결론내리지 않는다.

## 6. Expo Web 수동 검증 절차

서버는 `http://localhost:8084/record`에 HTTP 200으로 응답한다. 재실행이 필요하면 Windows PowerShell에서:

```powershell
npm.cmd run web -- --localhost --port 8084
```

로그인은 본인 로컬 환경 파일에 설정한 전용 계정으로 직접 한다. 비밀번호를 채팅에 보내지 않는다. API가 이미 만든 동일 기록을 사용하므로 UI에서 별도 날짜를 생성하지 않는다. 다른 날짜에 저장하지 않는다.

| 단계 | 화면 동작 | Pass 기준 |
|---|---|---|
| 1 | 기록 탭에서 A 로그인 | 인증 성공 후 기록 폼 표시 |
| 2 | 기록 날짜에 2026-11-26 입력, 이 날짜 기록 조회 | 해당 날짜·증상 4/2/3/4·수면 6.25·외출 true·복약 false·가글 0 |
| 3 | 수면을 7.5로 바꾸고 기록 수정 저장 | 성공 안내. 새로고침 후 로그인 유지·같은 날짜 재조회 시 7.5 |
| 4 | 수면을 다시 6.25로 수정 저장·재조회 | 6.25·가글 0 유지 |
| 5 | 로그아웃 후 B 로그인, 같은 날짜 조회 | B는 증상 4/2/3/4·수면 7.5·가글 빈 값(null). A의 6.25/0이 보이지 않음 |
| 6 | B 기록을 독립적으로 확인하고 로그아웃 | 개인 폼이 사라지고 인증 안내 표시 |

각 단계의 일치 여부·오류를 기록한다. 첫 생성 동작은 API에서 검증했으며, 기존 기록 보존 중의 수동 UI 절차는 조회·수정 왕복을 검증한다. UI의 완전한 신규 생성 흐름은 이번 기록의 삭제·재생성 없이 Pass 처리할 수 없으므로 별도 Not Tested로 남긴다.

API 값만 확인했다고 사용자의 브라우저 화면이나 PostgreSQL과의 화면 왕복을 Pass 처리하지 않는다. 수동 완료 결과를 받은 뒤 필요하면 실제 사용자 JWT로 저장값을 재조회하고 정리한다.

## 7. 정리 및 CI 후속

**사용자 수동 UI 통과 확인 후 정리 완료.** 추적 기록 A 1건, B 1건을 사전 확인하고 삭제했다. 미확정 소유자 0, 정리 잔여 0이며 원장 상태는 cleaned다. 동일 날짜로 다시 production E2E를 실행하려면 새로운 실행 승인을 확인해야 한다.

실행 완료한 명령은 아래와 같다. 관리자 키를 앱에 추가하지 않았고 삭제 조건은 원장의 record_id + user_id + 고정 record_date였다. CLI는 cleanupPrecheckPassed=true, trackedIdsFound=2, ownerDateMatches=2, deletedSyntheticRecords=2, remainingTrackedRecords=0, schemaChanged=false를 반환했다.

```powershell
node scripts/cleanup-e2e.mjs
```

CI는 `npm test`의 `tests/*.test.ts`를 통해 추가 11개까지 자동 포함한다. 기존 workflow는 Node 24.20.0, npm ci, 타입 검사, 테스트, 선택적 lint, Web 빌드, Edge 정적 검사로 구성돼 있어 수정할 필요가 없었다. production E2E와 cleanup은 workflow에 포함하지 않는다. Git remote가 없어 원격 실행은 Not Tested이며 push·remote 연결은 별도 승인 대상이다.

다음 단계: 저장소 URL/업로드 범위 승인 → GitHub Actions 원격 실행 결과 확인. 사용자 요청에 따라 이후 환경정보 모듈을 구현했고 세부 결과는 environment-implementation.md에 기록했다. Nose Score·Report의 실제 계산/집계는 별도 후속 단계다.
