import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import {
  authErrorMessage, confirmationInstructions, readSignupToken, requestSignup, resendSignup,
  signupRedirect, validateCredentials, verifySignup,
} from '../src/features/user-management/signup.ts';

const email = 'new-user@example.invalid';
const password = 'fixture password';
const tokenHash = 'a'.repeat(56);

test('signup checks required fields, email syntax, password length and confirmation without trimming passwords', () => {
  assert.equal(validateCredentials('', '', ''), '이메일을 입력해 주세요.');
  assert.match(validateCredentials('invalid', password, password) ?? '', /이메일 주소/);
  assert.equal(validateCredentials(email, '', ''), '비밀번호를 입력해 주세요.');
  assert.match(validateCredentials(email, 'short', 'short') ?? '', /8자/);
  assert.equal(validateCredentials(email, password, ''), '비밀번호 확인을 입력해 주세요.');
  assert.match(validateCredentials(email, password, password + ' ') ?? '', /일치하지/);
  assert.equal(validateCredentials(' ' + email + ' ', password, password), null);
  assert.equal(validateCredentials(email, 'legacy'), null);
  assert.equal(validateCredentials(email), null);
});

test('confirmation links target the current deployment origin and use a dedicated fragment', () => {
  assert.equal(signupRedirect(), 'https://nosefree.vercel.app/');
  assert.equal(signupRedirect('http://localhost:8081'), 'http://localhost:8081/');
  assert.equal(readSignupToken('#signup_token=' + tokenHash), tokenHash);
  assert.equal(readSignupToken('#signup_token=invalid'), '');
  assert.equal(readSignupToken('#access_token=unrelated'), null);
});

const user = { id: '33333333-3333-4333-8333-333333333333', email, email_confirmed_at: '2026-01-01T00:00:00Z' };
function mockAuth(responses: Array<{ payload: object; status?: number }>) {
  const requests: Array<{ url: URL; body: Record<string, string> }> = [];
  const client = createClient('https://auth.invalid', 'synthetic-public', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (input, init) => {
      requests.push({ url: new URL(String(input)), body: JSON.parse(String(init?.body ?? '{}')) });
      const next = responses.shift();
      assert.ok(next, 'Unexpected auth request');
      return Response.json(next.payload, { status: next.status ?? 200, headers: { 'x-supabase-api-version': '2024-01-01' } });
    } },
  });
  return { auth: client.auth, requests };
}

test('signup and resend send the same redirect and do not establish a session before confirmation', async () => {
  const { auth, requests } = mockAuth([{ payload: { ...user, email_confirmed_at: null } }, { payload: {} }]);
  const redirect = signupRedirect();
  assert.equal(await requestSignup(auth, email, password, redirect), 'confirmation-required');
  assert.equal((await auth.getSession()).data.session, null);
  assert.equal(await resendSignup(auth, email, redirect), confirmationInstructions);
  assert.deepEqual(requests.map(r => [r.url.pathname, r.url.searchParams.get('redirect_to')]),
    [['/auth/v1/signup', redirect], ['/auth/v1/resend', redirect]]);
  assert.equal(requests[0].body.email, email);
  assert.equal(requests[1].body.type, 'signup');
  assert.equal(requests[1].body.password, undefined);
});

test('obfuscated signup and resend of an unknown address keep account existence private', async () => {
  const { auth } = mockAuth([
    { payload: { ...user, identities: [] } },
    { payload: { code: 'user_not_found' }, status: 404 },
  ]);
  assert.equal(await requestSignup(auth, email, password, signupRedirect()), 'confirmation-required');
  assert.equal(await resendSignup(auth, email, signupRedirect()), confirmationInstructions);
});

test('email token verification creates a session for the verified user', async () => {
  const { auth, requests } = mockAuth([{ payload: {
    access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600, user,
  } }]);
  await verifySignup(auth, tokenHash);
  assert.deepEqual(requests[0].body, { type: 'email', token_hash: tokenHash, gotrue_meta_security: {} });
  assert.equal((await auth.getSession()).data.session?.user.id, user.id);
});

test('expired verification does not create a session and maps recovery, login and network errors', async () => {
  const { auth } = mockAuth([{ payload: { code: 'otp_expired' }, status: 403 }]);
  await assert.rejects(verifySignup(auth, tokenHash), { code: 'otp_expired' });
  assert.equal((await auth.getSession()).data.session, null);
  assert.match(authErrorMessage({ code: 'otp_expired' }), /만료/);
  assert.match(authErrorMessage({ code: 'email_not_confirmed' }), /아직 완료되지/);
  assert.match(authErrorMessage({ code: 'weak_password' }), /보안 조건/);
  assert.match(authErrorMessage({ code: 'over_email_send_rate_limit' }), /너무 많습니다/);
  assert.match(authErrorMessage({ name: 'AuthRetryableFetchError' }), /인터넷 연결/);
});

test('signup without a session uses confirmation and reports explicit or legacy duplicate errors', async () => {
  const { auth, requests } = mockAuth([
    { payload: { ...user, email_confirmed_at: null } },
    { payload: { code: 'user_already_exists' }, status: 422 },
    { payload: { msg: 'User already registered' }, status: 400 },
  ]);
  assert.equal(await requestSignup(auth, email, password, signupRedirect()), 'confirmation-required');
  assert.equal(requests[0].url.searchParams.get('redirect_to'), signupRedirect());
  assert.equal((await auth.getSession()).data.session, null);
  await assert.rejects(requestSignup(auth, email, password, signupRedirect()), { code: 'user_already_exists' });
  await assert.rejects(requestSignup(auth, email, password, signupRedirect()), { code: 'user_already_exists' });
  assert.match(authErrorMessage({ code: 'user_already_exists' }), /기존 계정/);
});

test('signup accepts and retains the issued session when Confirm email is off', async () => {
  const { auth, requests } = mockAuth([{ payload: {
    access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600, user,
  } }]);
  const events: string[] = [];
  const { data: { subscription } } = auth.onAuthStateChange(event => events.push(event));
  try {
    assert.equal(await requestSignup(auth, email, password, signupRedirect()), 'signed-in');
    assert.equal((await auth.getSession()).data.session?.user.id, user.id);
    assert.ok(events.includes('SIGNED_IN'));
    assert.deepEqual(requests.map(r => r.url.pathname), ['/auth/v1/signup']);
  } finally {
    subscription.unsubscribe();
  }
});
