# NoseFree 환경위험도 정책 v1 · 점수 활성화

## 출처와 규칙

출처는 사용자가 이번 작업에서 명시적으로 확정한 **NoseFree 프로젝트 자체 평가 규칙**이다. 공식 대기질 등급·의료 위험등급·비염 악화의 검증된 정량 모델로 표현하지 않는다. 외부 기준을 차용했다고 주장하지 않는다.

| PM2.5 (μg/m³) | 환경위험도 |
|---|---|
| 0 ≤ x ≤ 15 | 0 |
| 15 < x ≤ 25 | 1 |
| 25 < x ≤ 35 | 2 |
| 35 < x ≤ 55 | 3 |
| 55 < x ≤ 75 | 4 |
| x > 75 | 5 |

정책 버전 `environment-risk-v1`, 모드 `PM25_ONLY`. 실외 습도는 환경 패널에 계속 표시하지만 계산·필수값·필수 유효 시각 검증에서 제외한다. 습도의 비염 위험 구간은 미확정이며 현재 PM 위험도와 합산하거나 최대값으로 결합하지 않는다. 음수·NaN·문자열·null PM2.5는 거부하며 0으로 대체하지 않는다.

공식 버전은 `nose-score-v1`을 유지한다. `6×코막힘 + 4×재채기 + 5×콧물 + 3×코 건조 + 2×환경위험도`, 입력 각 정수 등급 0~5, 합계 0~100. GOOD 0~34 / CAUTION 35~69 / HIGH 70~100. 자가관리 참고용이며 의학적으로 검증된 진단 점수가 아니다.

Open-Meteo/CAMS PM2.5는 모델값으로 표시한다. 사용자 위치를 자동 추정하지 않고 선택 지역을 사용하며, 실내 습도·센서 실측·개인 노출량으로 표현하지 않는다.

## 구현·데이터 흐름

- `src/features/assessment/riskPolicy.ts`: 승인된 불변 정책 설정, 상한 포함(inclusive) 경계 지원. 기존 MAX 테스트 정책의 상한 미포함 동작은 유지하지만 실제 앱은 PM25_ONLY를 사용한다.
- `src/features/assessment/service.ts`: 기본 정책으로 v1 사용. 사용자·KST 오늘·기록 날짜·지역·실제 출처 확인, PM2.5 및 조회 시각의 현재성 확인 후 평가. 레거시 MAX 정책을 명시 주입한 기존 회귀 테스트에서는 과거 습도 검증을 유지한다.
- `src/features/assessment/HomeAssessment.tsx`: 실제 점수·단계·기여도와 PM2.5 원값·위험도·정책 버전을 표시. 자체 규칙 및 습도 제외 안내. 기록 없음 안내의 잘못된 일본어 문구도 한국어로 수정했다.
- `src/components/ui.tsx`: 미계산 안내를 현재 필수 조건에 맞게 갱신.
- `tests/assessment-v1.test.ts`: 신규 21개. `tests/assessment.test.ts` 기존 23개 중 미확정 정책 assertion 하나는 승인 v1 존재 및 명시 null 정책 거부로 기대값을 갱신했다. 테스트를 삭제하지 않았다.

Home → assessment → records/environment 상태 조합의 기존 의존관계를 유지한다. 두 reader의 세대 번호와 blur/unmount 무효화, transport의 응답 후 사용자 확인은 그대로다. 계정/날짜 변경 시 평가 컨테이너를 재생성하고, 지역 변경·조회 시작 때 이전 환경 입력을 제거한다. 따라서 이전 사용자·지역의 지연 결과를 점수에 사용하지 않는다.

PM2.5 validAt와 environment fetchedAt은 KST 기록 날짜와 같고 현재보다 미래가 아니며 3시간 이내여야 한다. 과거 기록에 현재 환경을 적용하지 않는다. 오래되거나 날짜가 다른 **습도만** 있어도 v1 PM2.5 점수를 막지는 않는다. PM2.5가 없거나 잘못됐으면 습도가 있더라도 미계산이다. 유효 PM2.5가 있는 상태에서 weather API만 실패한 부분 응답은 계산 가능하다.

## 검증 결과

| 항목 | 결과 |
|---|---|
| 기존 테스트 144개 | Pass. 정책 확정에 따른 기대값 1개 갱신, 삭제 없음 |
| 신규 v1 테스트 | 21개 Pass |
| 전체 npm.cmd test | 165개 Pass, 실패 0 |
| npm.cmd run typecheck | Pass |
| npm.cmd run check:edge | Pass |
| npm.cmd run export:web | Pass. CI=true, EXPO_NO_DOTENV=1 |
| git diff --check / 기존 migration SHA256 | Pass / 기존 해시 유지 |
| 실제 브라우저 점수·환경 UI | Not Tested: orca CommandNotFoundException |
| GitHub Actions 원격 실행 | Not Tested: remote 없음 |

신규 21개는 PM2.5 경계 12개, 잘못된 PM, 기본 정책 활성화·69점 기여도, 습도/날씨 API 실패, 습도·시각 변경 무영향, PM 결측, 오래됨·미래·KST 날짜 오류, 증상/지역 변경 재평가, 외부 사용자·과거·기록 없음, Mock/조회 시각 거부를 검증한다. 공식·최소/최대·상태 경계·지연 응답·Daily Record·Home·Auth·RLS 테스트는 기존 144개에 계속 포함한다. 모든 자동 테스트는 Mock/임시 DB이며 일반 CI에서 외부 API·production 쓰기를 호출하지 않는다.

## 수동 UI 절차

```powershell
npm.cmd run web -- --localhost --port 8084
```

1. 기존 계정으로 로그인하고 Home에서 KST 오늘의 저장 기록을 확인한다. 오늘 기록이 없으면 미계산이 정상이다. 이번 작업에서는 테스트용 production 기록을 새로 만들지 않는다.
2. 지역을 선택한다. 유효 PM2.5가 수신되면 PM 위험도를 위 표와 대조하고 증상별 가중 기여도 합계와 화면 점수가 일치하는지 확인한다. 상태는 35/70에서 바뀌어야 한다.
3. 지역 미선택/선택 해제, PM 조회 실패·결측·오래된 응답에서는 미계산이어야 한다. 습도만 실패하면 PM 점수는 유지되고 환경 패널에 부분 실패가 표시되어야 한다.
4. 지역을 바꾸고 느린 이전 응답이 새 지역 점수로 표시되지 않는지 확인한다. 새 지역 PM 위험도가 같다면 점수가 같은 것이 정상이다.
5. 로그아웃/계정 전환 시 이전 점수·개인 기록이 제거되는지 확인한다. 증상 수정 후 최신 점수 확인은 별도로 허용된 데이터에서만 수행한다. 이번 production 쓰기 테스트는 실행하지 않았다.

API/모델 및 순수 함수 테스트 통과를 실제 브라우저 UI Pass로 대신하지 않는다.

## 향후 Report 재현용 DB 설계 제안 (실행·SQL 없음)

현재 결과는 클라이언트 메모리에만 있고 환경 스냅샷과 formulaVersion/riskPolicyVersion, 입력·기여도·소유자·기록 revision을 포함한다. 과거 점수 재현을 위해 새 migration에서 다음을 제안한다.

1. `environment_snapshots`: user/record/date, 선택 지역 ID/위경도, source=OPEN_METEO_MODEL, PM2.5·PM10·습도·단위(선택 지표 포함), air validAt/weather validAt/fetchedAt, 원본/정규화 데이터. v1에서는 습도는 참고 정보이고 PM만 평가 입력임을 명시한다.
2. `nose_assessments`: 동일 user/record/date FK, record updatedAt 또는 내용 해시, environment snapshot FK, score/status/inputs/factors, formulaVersion, riskPolicyVersion, **정책 정의 사본**(단위·구간·상한 포함·PM25_ONLY), calculatedAt.
3. 사용자·기록·날짜 일치 제약, 사용자 소유 RLS, 동일 record revision+snapshot+정책/공식 중복 방지. 기록 수정과 정책 개정 시 기존 결과를 조용히 덮어쓰지 않고 revision/버전을 구분한다.
4. 영구 저장 시 서버가 정책·소유자·입력·점수를 재검증하도록 설계한다. 클라이언트 계산값을 무검증으로 신뢰하지 않는다. Report는 유효한 저장 평가만 집계하고 누락 날짜를 0점으로 채우지 않는다.

새 DB 구조·RLS·마이그레이션 적용과 Edge 변경·배포는 별도 승인 대상이다. 이번에는 production DB/Auth 요청·쓰기·삭제, 기존 SQL 변경, 함수 배포, GitHub push, Cron·공개 배포를 하지 않았다.
