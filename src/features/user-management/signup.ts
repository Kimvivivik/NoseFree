import type { SupabaseClient } from '@supabase/supabase-js';

export const productionOrigin = 'https://nosefree.vercel.app';
export const signupPasswordMinimum = 8;

export function signupRedirect(origin = productionOrigin) {
  return new URL('/', origin).href;
}

export function validateCredentials(email: string, password?: string, confirmation?: string) {
  if (!email.trim()) return '이메일을 입력해 주세요.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return '올바른 이메일 주소를 입력해 주세요.';
  if (password === undefined) return null;
  if (!password) return '비밀번호를 입력해 주세요.';
  if (confirmation === undefined) return null;
  if (Array.from(password).length < signupPasswordMinimum) return '비밀번호를 8자 이상 입력해 주세요.';
  if (!confirmation) return '비밀번호 확인을 입력해 주세요.';
  if (password !== confirmation) return '비밀번호와 비밀번호 확인이 일치하지 않습니다.';
  return null;
}

export const confirmationInstructions = '가입 및 인증이 필요한 주소라면 인증 메일이 발송됩니다. 받은편지함과 스팸함을 확인해 주세요. 이미 인증한 계정은 로그인해 주세요.';

export function authErrorMessage(error: { code?: string; name?: string; status?: number }) {
  switch (error.code) {
    case 'email_not_confirmed': return '이메일 인증이 아직 완료되지 않았습니다. 인증 메일을 확인하거나 다시 받아 주세요.';
    case 'user_already_exists':
    case 'email_exists': return '이미 사용 중인 이메일입니다. 기존 계정으로 로그인해 주세요.';
    case 'invalid_credentials': return '이메일 또는 비밀번호를 확인해 주세요.';
    case 'weak_password': return '비밀번호가 보안 조건을 충족하지 않습니다. 더 길고 추측하기 어려운 비밀번호를 입력해 주세요.';
    case 'email_address_invalid': return '사용할 수 있는 이메일 주소를 입력해 주세요.';
    case 'signup_disabled': return '현재 회원가입을 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
    case 'otp_expired': return '인증 링크가 만료되었거나 이미 사용되었습니다. 로그인하거나 인증 메일을 다시 받아 주세요.';
  }
  if (error.name === 'AuthRetryableFetchError' || error.name === 'TypeError') {
    return '인증 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.';
  }
  return '인증 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

export async function requestSignup(auth: SupabaseClient['auth'], email: string, password: string, emailRedirectTo: string) {
  const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo } });
  if (error) {
    // Treat duplicates like Supabase's obfuscated success response.
    if (error.code === 'user_already_exists' || error.code === 'email_exists') return confirmationInstructions;
    throw error;
  }
  if (data.session) {
    await auth.signOut({ scope: 'local' });
    throw new Error('Email confirmation must be enabled');
  }
  return confirmationInstructions;
}

export const courseworkSignupUnavailable = '가입 세션이 발급되지 않았습니다. 과제용 Supabase 프로젝트의 가입 설정을 확인해 주세요.';

export async function requestCourseworkSignup(auth: SupabaseClient['auth'], email: string, password: string) {
  const { data, error } = await auth.signUp({ email, password });
  if (error) {
    // Older Auth deployments may return the duplicate message without an error code.
    if (!error.code && error.message === 'User already registered') {
      throw Object.assign(new Error(error.message), { code: 'user_already_exists' });
    }
    throw error;
  }
  // The SDK persists the returned session and notifies the existing AuthProvider.
  return data.session !== null;
}

export async function resendSignup(auth: SupabaseClient['auth'], email: string, emailRedirectTo: string) {
  const { error } = await auth.resend({ type: 'signup', email, options: { emailRedirectTo } });
  if (error && !['user_not_found', 'user_already_exists', 'email_exists', 'email_already_confirmed', 'user_already_confirmed'].includes(error.code ?? '')) throw error;
  return confirmationInstructions;
}

export function readSignupToken(hash: string) {
  const token = new URLSearchParams(hash.slice(1)).get('signup_token');
  if (token === null) return null;
  return /^[a-f0-9]{32,128}$/i.test(token) ? token : '';
}

export async function verifySignup(auth: SupabaseClient['auth'], token_hash: string) {
  const { data, error } = await auth.verifyOtp({ type: 'email', token_hash });
  if (error) throw error;
  if (!data.session || !data.user?.email_confirmed_at) throw new Error('Confirmation did not establish a verified session');
}
