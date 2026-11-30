# 환경정보 관리 구현 및 CI·E2E 마무리

## Daily Record E2E

사용자가 2026-11-26 브라우저에서 Daily Record·Home 수동 UI 검증을 완료했다고 확인했다. 이는 사용자 수동 검증이며 자동 브라우저 실행으로 표시하지 않는다. 추적 원장의 2개 ID에 대해 기존 운영자 권한으로 소유자·날짜 일치를 먼저 조회했다. 일치 2건을 ID+소유자+고정 날짜 조건으로 삭제하고 잔여 0건을 확인했다. 사용자 계정·다른 기록·RLS·DB 구조는 변경하지 않았다. 상세 결과는 regression-report.md의 최종 정리 절을 따른다.

## 설계–폴더–코드–테스트 대응 (F-21~F-25)

| 책임 | 실제 파일 | 구현·테스트 |
|---|---|---|
| 타입·출처·유효 시각 | src/features/environment/types.ts | Region, Weather, Air, EnvironmentSnapshot. 실제 API 모델 출처와 endpoint별 시각 |
| 직접 선택 지역 | src/features/environment/regions.ts | 서울·부산·대전·제주시 중심 좌표. 초기 선택 없음·위치 자동 추정 없음 |
| API·파싱 서비스 | src/features/environment/service.ts | Weather Forecast API + Air Quality API 동시 조회, 10초 timeout, 단위·범위·시간·응답 검증 |
| 요청 생명주기 | src/features/environment/reader.ts | 지역 선택/해제·로딩·오류·재시도, 최신 요청만 게시, blur/unmount 무효화 |
| UI | src/features/environment/EnvironmentPanel.tsx | 지역 버튼·값·출처 링크·KST 조회/유효 시각·결측 및 부분 오류 안내 |
| Home 통합 | src/app/(tabs)/index.tsx, src/components/ui.tsx | 기존 환경 placeholder를 실제 패널로 교체. 계정 전환 시 지역 선택 상태 초기화 |
| 단위·회귀 | tests/environment.test.ts | Mock HTTP 기반 19개. CI에서 외부 요청 없음 |

의존관계: Home → EnvironmentPanel → reader/service/types. 환경정보 모듈은 Auth·records·assessment·DB에 의존하지 않는다. 공통 Card/Button/theme만 재사용한다. 외부로 선택 지역의 중심 위경도만 보내며 사용자 ID·증상·토큰을 전송하지 않는다. 위치 권한·새 패키지·추가 환경변수는 필요 없다.

F-21/22/23/25의 현재 지역 환경 조회를 구현했다. **F-24 날짜별 기록과의 영구 연결은 미구현**이다. 이번 범위는 현재 환경 조회이며 과거 기록에 현재 환경을 붙이거나 DB 저장하지 않는다. Record 환경 탭과 Report의 기존 Mock 미리보기는 별도로 남아 있다. Home의 실제 패널과 혼합하지 않는다.

## 데이터 정책

- 앱은 지역 선택 전 요청하지 않는다. 위치를 추정하지 않고 제공된 4개 지역 중 사용자가 선택한다. GPS/임의 좌표 입력·지역 검색·선택 저장은 이번에 구현하지 않았다.
- Open-Meteo 값은 실제 API에서 받은 **모델 예보**이며 센서 실측·실내 습도·개인 노출량이 아니다. UI에 이를 표시하고 Open-Meteo 및 CAMS 출처 링크를 제공한다.
- 날씨·습도: temperature_2m, relative_humidity_2m, weather_code. 대기질: pm2_5, pm10. endpoint별 current 유효 시각과 조회 완료 시각은 KST로 표시한다.
- unixtime 응답을 요청해 UTC instant로 해석한다. 현 시각 대비 3시간 초과 과거 또는 1시간 초과 미래 응답은 현재 자료로 표시하지 않는다. 지역 선택/재진입/수동 새로고침 시 요청하며 주기 자동 갱신은 없다.
- null·숫자 문자열·음수 PM·범위 밖 습도·단위 불일치는 정보 없음 처리한다. 0은 유효값으로 보존한다. 값 임의 보간·Mock fallback·점수 계산 없음.
- 한 API 실패 시 다른 API의 유효값은 보존하고 부분 실패를 알린다. 두 API 실패 시 오류·재시도를 표시한다. 이전 지역의 늦은 결과는 폐기한다. HTTP·파싱·timeout 오류 원문은 화면에 노출하지 않는다.
- 각 endpoint의 모델 유효 시각이 다를 수 있다. 환경 위험도 산정·지역 선택의 DailyRecord 영구 연결·점수 계산은 다음 단계 정책 검토 후 구현한다.

공식 근거: [Weather Forecast API](https://open-meteo.com/en/docs), [Air Quality API](https://open-meteo.com/en/docs/air-quality-api). 모델 자료를 실측값으로 표현하지 않는다. 공개/상업 배포 전 해당 서비스 이용 조건·호출 한도도 검토한다.

## 검증 결과

| 항목 | 결과 |
|---|---|
| npm.cmd run typecheck | Pass |
| npm.cmd test | Pass: 기존 102 + 환경 19 = 121, 실패 0 |
| npm.cmd run check:edge | Pass, 배포 없음 |
| npm.cmd run export:web | Pass, CI=true/EXPO_NO_DOTENV=1 |
| npm.cmd run lint --if-present | 스크립트 없어 건너뜀 |
| Open-Meteo 실제 응답 smoke | Pass: 사용자 위치가 아닌 명시적 서울 테스트 좌표, 습도·PM2.5 유효, issues=[] |
| 환경 패널 실제 브라우저·실기기 동작 | Not Tested: API/빌드 증거와 구분. 사용자의 기존 UI 확인은 신규 환경 패널 확인이 아님 |
| 기존 Daily Record·Auth·RLS | 기존 자동 회귀 포함 전부 Pass. production 쓰기 E2E는 다시 실행하지 않음 |
| 추적 기록 정리 | Pass: 2건 사전 일치, 2건 삭제, 잔여 0 |
| GitHub Actions 실제 원격 실행 | Not Tested: remote 없음 |

신규 19개는 정상 HTTP/쿼리·출처·유효 시각, 0값, null/문자열/범위, 단위, 오래됨/미래/누락/잘못된 시각 4조건, 부분 실패, 일부 누락, HTTP 200 오류 payload, 잘못된 JSON/형식, 네트워크/429, timeout, 좌표, 미선택, 지역 전환 지연 응답, unmount/선택 해제, 잘못된 지역 응답과 재시도를 검증한다. source 문자열 존재 검사는 추가하지 않았다.

## GitHub 준비

현재 initial-development 브랜치, 작업 트리 C:/Users/codes/orca/workspaces/26SWE-project/initial-development. 별도 main 작업 트리를 유지하며 이동·삭제하지 않았다. remote는 없다. 대부분 구현 파일은 아직 untracked 상태로, 자동 commit·stage·push하지 않았다.

업로드 후보는 github-upload-files.txt에 전체 상대 경로를 기록했다. 소스·테스트·scripts·SQL·workflow·package/lock·기존 doc 및 docs·설정·공개 예제 환경 파일이 대상이다. `.env.local`, `.env.e2e.local`, `.env`, supabase/.temp, node_modules, dist는 제외한다. 두 실제 환경 파일은 git check-ignore에 포함되고 git ls-files에는 없다.

ci.yml은 push/PR, read-only contents, Node 24.20.0, npm ci, TypeScript, npm test, 선택적 lint, Web build, Deno 정적 검사로 구성돼 있다. 신규 환경 테스트는 tests/*.test.ts로 자동 포함된다. 환경 파일 로드 비활성화, production E2E·cleanup·배포 명령과 secrets 주입은 없다. 구성과 각 검사 명령은 로컬 확인했으며 GitHub runner 실행 성공으로 주장하지 않는다.

저장소가 준비된 후 사용할 명령(이번에는 실행하지 않음):

```powershell
git remote add origin "https://github.com/OWNER/REPOSITORY.git"
git remote -v
git status --short
```

실제 저장소 URL을 받은 뒤 업로드 후보를 검토하고 명시적인 push 승인을 받아 커밋·push한다. 승인 후 사용할 push 명령은 `git push -u origin initial-development`다. 광범위한 git add나 기존 문서 제외 없이 자동 업로드하지 않는다.

## 다음 단계

현재 Nose Score는 미계산 상태를 유지한다. 다음에는 기존 가중치·임계값과 환경 위험도 기준의 문서 원문을 재확인하고, 실제 습도/PM2.5의 유효 시각·출처·결측·기록 날짜와 지역 연결 정책을 확정한다. 점수 서비스를 assessment에 분리하고 경계·결측 단위 테스트를 추가한다. 위험도 기준이 확정되지 않았다면 임의 계산하지 않는다. 이후 실제 Report 집계로 진행한다.
