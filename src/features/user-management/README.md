# NoseFree 이메일 회원가입

기록 탭의 기존 Supabase Auth 폼에서 이메일 회원가입, 로그인, 로그아웃을 처리합니다. 가입 요청 직후에는 메일 확인 안내를 표시합니다. 인증 링크에서 사용자가 인증 버튼을 누르면 Auth의 일회용 토큰으로 이메일을 확인하고 기존 세션 저장소에 로그인합니다. 이메일 템플릿의 토큰은 URL fragment로 전달되므로 웹 호스트에 보내는 요청 경로에는 포함되지 않습니다.

## Supabase Dashboard 설정

운영 공개 가입 전에 프로젝트 관리자가 다음 항목을 확인합니다.

1. **Authentication → Sign In / Providers**에서 신규 가입, Email Provider, Confirm email을 켭니다. 클라이언트는 비밀번호 8자 이상을 요구합니다. Dashboard의 최소 길이를 맞추고 추가 정책이 있다면 안내 문구도 맞춥니다.
2. **Authentication → URL Configuration**에서 Site URL을 `https://nosefree.vercel.app/`로 설정하고 Redirect URLs에 이 주소를 정확히 등록합니다. 로컬 웹은 실제 사용하는 주소(예 `http://localhost:8081/`)를 개발용 Supabase 프로젝트의 허용 목록에 넣습니다. Expo Web의 다른 포트나 `127.0.0.1`은 별도 주소입니다. Preview에서 이메일 인증이 필요하면 해당 주소만 따로 등록합니다.
3. **Authentication → Email Templates → Confirm signup**의 링크를 아래처럼 구성합니다. 가입과 재발송 모두 현재 웹 origin을 전달합니다. 네이티브에서 가입한 경우 메일 링크는 운영 웹에서 열립니다. 링크 템플릿은 이 클라이언트가 배포되어 인증 화면을 제공할 때 적용합니다.

   ```html
   <p>NoseFree 회원가입을 완료하려면 이메일을 인증해 주세요.</p>
   <p><a href="{{ .RedirectTo }}?confirm=signup#signup_token={{ .TokenHash }}">이메일 인증하기</a></p>
   ```

4. **Authentication → SMTP Settings**에서 사용자 지정 SMTP를 설정합니다. 발신 도메인을 SMTP 제공업체에서 검증하고 SPF/DKIM 등 업체가 요구하는 DNS 레코드를 적용한 뒤, Supabase에 SMTP 호스트, 포트, 사용자, 비밀번호, 발신 주소와 발신자 이름을 입력합니다. SMTP 비밀번호는 Supabase에만 입력합니다. SMTP 제공업체의 링크 추적을 꺼서 인증 링크가 그대로 전달되도록 하고, Auth의 이메일 전송 제한도 확인합니다. Supabase 기본 발송은 프로젝트 조직 팀원 주소로 제한됩니다. [Supabase SMTP 안내](https://supabase.com/docs/guides/auth/auth-smtp)
5. Vercel Production의 기존 `EXPO_PUBLIC_SUPABASE_URL`과 `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`가 같은 Supabase 프로젝트를 가리키는지 확인합니다. 브라우저에 필요한 키는 공개 키입니다. 관리자 키나 SMTP 자격 증명은 빌드 환경에 넣지 않습니다.

## 검증 범위

`npm test`는 Supabase SDK와 가짜 Auth 응답으로 가입·재발송·인증 및 만료 오류를 확인하고, 임시 PostgreSQL과 기존 핸들러 테스트에서 사용자별 기록 격리를 확인합니다. 로컬 이메일 수신 테스트는 별도 Supabase 개발 환경에서 이메일 인증을 활성화하고 Mailpit으로 수행할 수 있습니다.

운영에서는 설정 후 팀원 외의 테스트 이메일 두 개로 최초 가입과 메일 수신, 모바일과 다른 브라우저에서 인증 링크 열기, 만료·재사용 링크 안내, 인증 메일 재발송, 로그인·로그아웃·새로고침 시 세션 유지, 빈 기록 상태 및 본인 기록 작성·조회·수정, 다른 사용자 기록 차단을 확인합니다. 기존 테스트 계정 로그인도 확인합니다.
