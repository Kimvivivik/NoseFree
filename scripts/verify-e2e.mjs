// Opt-in hosted integration test. No admin key, account creation, or deletion.
// Records synthetic row IDs in an ignored ledger for operator cleanup without new DELETE grants.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '');
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const authOnly = process.argv.includes('--auth-only');
const names = ['E2E_TEST_EMAIL_A', 'E2E_TEST_PASSWORD_A', 'E2E_TEST_EMAIL_B', 'E2E_TEST_PASSWORD_B'];
if (!url || !key || names.some(name => !process.env[name]) || (!authOnly && process.env.NOSEFREE_E2E_ALLOW_WRITES !== 'true')) {
  console.error('실행 중단: .env.local 및 .env.e2e.local의 개발 프로젝트·전용 계정·쓰기 동의 설정이 필요합니다.');
  process.exit(2);
}
if (!(key.startsWith('sb_publishable_') || key.startsWith('eyJ'))) throw new Error('Publishable/anon key만 사용하세요.');
if (key.startsWith('eyJ')) {
  const claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString());
  assert.equal(claims.role, 'anon', 'Admin/service_role key는 사용할 수 없습니다.');
}
const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const sessions = [];
let stage = 'test-account login';
let authDiagnostic = null;
function safeAuthError(error) {
  return { status: Number.isInteger(error?.status) ? error.status : null, code: typeof error?.code === 'string' && /^[a-z0-9_]{1,64}$/.test(error.code) ? error.code : null };
}
const ledgerPath = 'supabase/.temp/e2e-run.json';
let ledger = null;
function saveLedger() {
  mkdirSync('supabase/.temp', { recursive: true });
  writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
}
function remember(record) {
  assert.match(record.recordId, /^[0-9a-f-]{36}$/i);
  assert.ok(ledger.userIds.includes(record.userId));
  assert.equal(record.recordDate, ledger.recordDate);
  if (!ledger.records.some(item => item.recordId === record.recordId)) ledger.records.push({ recordId: record.recordId, userId: record.userId });
  ledger.pendingOwnerIds = ledger.pendingOwnerIds.filter(id => id !== record.userId);
  saveLedger();
}
async function login(suffix) {
  stage = `test-account ${suffix} password login`;
  const c = client();
  const result = await c.auth.signInWithPassword({ email: process.env[`E2E_TEST_EMAIL_${suffix}`].trim(), password: process.env[`E2E_TEST_PASSWORD_${suffix}`] });
  if (result.error || !result.data.session) {
    authDiagnostic = { account: suffix, step: 'password_signin', ...safeAuthError(result.error), sessionPresent: !!result.data.session };
    throw new Error('테스트 계정 로그인 실패');
  }
  sessions.push(c);
  stage = `test-account ${suffix} server verification`;
  const verified = await c.auth.getUser(result.data.session.access_token);
  if (verified.error || !verified.data.user?.email_confirmed_at || verified.data.user.is_anonymous === true || verified.data.user.id !== result.data.session.user.id) {
    authDiagnostic = { account: suffix, step: 'get_user', ...safeAuthError(verified.error), emailConfirmed: !!verified.data.user?.email_confirmed_at, anonymous: verified.data.user?.is_anonymous === true, identityMatches: verified.data.user?.id === result.data.session.user.id };
    throw new Error('확인된 이메일 테스트 계정이 필요합니다.');
  }
  return { c, session: result.data.session };
}
async function edge(token, method, query = '', body) {
  const response = await fetch(`${url}/functions/v1/daily-records${query}`, {
    method, headers: { apikey: key, ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20000),
  });
  return { status: response.status, data: await response.json().catch(() => null) };
}
try {
  stage = 'target and prior-ledger guard';
  assert.equal(new URL(url).hostname, 'eqjtnoyrxekjfwedlbre.supabase.co');
  assert.equal(readFileSync('supabase/.temp/project-ref', 'utf8').trim(), new URL(url).hostname.split('.')[0], 'CLI/환경변수 대상이 일치해야 합니다.');
  if (!authOnly && existsSync(ledgerPath)) assert.equal(JSON.parse(readFileSync(ledgerPath, 'utf8')).state, 'cleaned', '이전 테스트 기록 정리 후 다시 실행하세요.');
  const singleAccount = authOnly && (process.argv.includes('--account=A') ? 'A' : process.argv.includes('--account=B') ? 'B' : null);
  if (singleAccount) {
    await login(singleAccount);
    console.log(JSON.stringify({ account: singleAccount, loginVerified: true, emailConfirmationVerified: true, dataWritesRun: false }));
  } else if (authOnly) {
    // A bad credential must not hide the independent status of the other account.
    const results = [];
    for (const account of ['A', 'B']) {
      authDiagnostic = null;
      try {
        const verified = await login(account);
        results.push({ account, loginVerified: true, userId: verified.session.user.id });
      } catch {
        results.push({ account, loginVerified: false, diagnostic: authDiagnostic });
      }
    }
    console.log(JSON.stringify({ accounts: results.map(({ userId, ...safe }) => safe), dataWritesRun: false }));
    stage = 'combined A/B authentication preflight';
    assert.ok(results.every(result => result.loginVerified), 'Both dedicated accounts must authenticate.');
    assert.notEqual(results[0].userId, results[1].userId);
  } else {
  const a = await login('A'), b = await login('B');
  assert.notEqual(a.session.user.id, b.session.user.id, '서로 다른 두 전용 계정이 필요합니다.');
  if (authOnly) {
    console.log(JSON.stringify({ accountALoginVerified: true, accountBLoginVerified: true, emailConfirmationVerified: true, distinctUserIds: true, dataWritesRun: false }));
  } else {
  const at = a.session.access_token, bt = b.session.access_token;
  stage = 'CORS and authentication rejection';
  const preflight = await fetch(`${url}/functions/v1/daily-records`, {
    method: 'OPTIONS', headers: { Origin: 'http://localhost:8081', 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'authorization,apikey,content-type' },
    signal: AbortSignal.timeout(20000),
  });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('access-control-allow-methods') ?? '', /PUT/);
  assert.match(preflight.headers.get('access-control-allow-methods') ?? '', /PATCH/);
  assert.match(preflight.headers.get('access-control-allow-headers') ?? '', /authorization/i);
  assert.equal((await edge(null, 'GET', '?date=2026-11-26')).status, 401);
  assert.equal((await edge('invalid-jwt', 'GET', '?date=2026-11-26')).status, 401);
  assert.equal((await edge(key, 'GET', '?date=2026-11-26')).status, 401); // Public key is not a user JWT.
  stage = 'fixed approved date is empty for both owners';
  const date = '2026-11-26';
  for (const token of [at, bt]) {
    const existing = await edge(token, 'GET', `?date=${date}`);
    assert.equal(existing.status, 200);
    assert.equal(existing.data.record, null, 'Approved date already occupied; stop without writes.');
  }
  console.log(JSON.stringify({ targetVerified: true, approvedDate: date, bothOwnersDateEmpty: true }));
  ledger = { projectRef: new URL(url).hostname.split('.')[0], recordDate: date, userIds: [a.session.user.id, b.session.user.id], records: [], pendingOwnerIds: [], state: 'running' };
  saveLedger();
  const input = { recordDate: date, symptoms: { nasalCongestion: 4, sneezing: 2, runnyNose: 3, nasalDryness: 4 }, lifestyle: { sleepHours: 7.5, wentOutside: true, tookMedication: false, gargleCount: null } };
  stage = 'validation and user-id forgery rejection';
  assert.equal((await edge(null, 'GET', `?date=${date}`)).status, 401);
  assert.equal((await edge('invalid-jwt', 'GET', `?date=${date}`)).status, 401);
  const invalid = await edge(at, 'PUT', '', { ...input, symptoms: { ...input.symptoms, sneezing: 6 } });
  assert.equal(invalid.status, 422);
  assert.equal((await edge(at, 'PUT', '', { ...input, user_id: b.session.user.id })).status, 422);
  assert.equal((await edge(at, 'PUT', '', { ...input, userId: b.session.user.id })).status, 422);
  stage = 'record save and update';
  ledger.pendingOwnerIds.push(a.session.user.id); saveLedger();
  const created = await edge(at, 'PUT', '', input);
  assert.equal(created.status, 200); remember(created.data.record); assert.equal(created.data.record.userId, a.session.user.id);
  const id = created.data.record.recordId;
  const changed = { ...input, lifestyle: { ...input.lifestyle, sleepHours: 6.25, gargleCount: 0 } };
  const updated = await edge(at, 'PATCH', '', changed);
  assert.equal(updated.status, 200); assert.equal(updated.data.record.recordId, id);
  assert.equal(updated.data.record.createdAt, created.data.record.createdAt);
  assert.equal((await edge(at, 'PUT', '', changed)).data.record.recordId, id);
  stage = 'new login and permanent DB read';
  const anew = await login('A'); // New session/client: not a frontend cache read.
  const fetched = await edge(anew.session.access_token, 'GET', `?date=${date}`);
  assert.equal(fetched.data.record.lifestyle.sleepHours, 6.25);
  assert.equal(fetched.data.record.lifestyle.gargleCount, 0);
  const ownDb = await a.c.from('daily_records').select('*').eq('record_date', date);
  assert.equal(ownDb.error, null); assert.equal(ownDb.data.length, 1);
  assert.equal(ownDb.data[0].record_id, id);
  stage = 'user A/B isolation and direct Data API RLS';
  assert.equal((await edge(bt, 'GET', `?date=${date}`)).data.record, null);
  assert.equal((await edge(bt, 'PATCH', '', changed)).status, 404);
  const hidden = await b.c.from('daily_records').select('*').eq('record_id', id);
  assert.equal(hidden.error, null); assert.deepEqual(hidden.data, []);
  const deniedUpdate = await b.c.from('daily_records').update({ sneezing: 0 }).eq('record_id', id).select();
  assert.equal(deniedUpdate.error, null); assert.deepEqual(deniedUpdate.data, []);
  const ownerForgery = await b.c.from('daily_records').insert({ user_id: a.session.user.id, record_date: date, nasal_congestion: 0, sneezing: 0, runny_nose: 0, nasal_dryness: 0, sleep_hours: 7, went_outside: false, took_medication: false });
  assert.equal(ownerForgery.error?.code, '42501');
  const anonymous = await client().from('daily_records').select('*');
  assert.ok(anonymous.error);
  ledger.pendingOwnerIds.push(b.session.user.id); saveLedger();
  const bCreated = await edge(bt, 'PUT', '', input);
  assert.equal(bCreated.status, 200); remember(bCreated.data.record); assert.notEqual(bCreated.data.record.recordId, id);
  assert.equal((await edge(at, 'GET', `?date=${date}`)).data.record.symptoms.sneezing, 2);
  const listed = await edge(at, 'GET', `?from=${date}&to=${date}`);
  assert.equal(listed.status, 200); assert.equal(listed.data.records.length, 1);
  stage = 'valid boundary values on the same tracked A record';
  for (const maximum of [false, true]) {
    const boundary = { recordDate: date, symptoms: { nasalCongestion: maximum ? 5 : 0, sneezing: maximum ? 5 : 0, runnyNose: maximum ? 5 : 0, nasalDryness: maximum ? 5 : 0 }, lifestyle: { sleepHours: maximum ? 24 : 0, wentOutside: false, tookMedication: false, gargleCount: maximum ? 0 : null } };
    const result = await edge(at, 'PATCH', '', boundary);
    assert.equal(result.status, 200); assert.equal(result.data.record.recordId, id);
    assert.deepEqual(result.data.record.symptoms, boundary.symptoms);
    assert.deepEqual(result.data.record.lifestyle, boundary.lifestyle);
  }
  assert.equal((await edge(at, 'PATCH', '', changed)).status, 200);
  const finalA = await edge(at, 'GET', `?date=${date}`);
  assert.equal(finalA.data.record.lifestyle.sleepHours, 6.25);
  assert.equal(finalA.data.record.lifestyle.gargleCount, 0);
  console.log(`PASS: 실제 Auth → Edge Function → DB 저장·재로그인 조회·수정·날짜 유일성·A/B RLS·CORS 검증. 합성 테스트 날짜: ${date}`);
  console.log('이 스크립트는 API 경로를 검증합니다. Expo 화면 조작·세션 복원·실기기 검증은 별도입니다.');
  ledger.state = 'needs-cleanup'; saveLedger();
  console.log('가상 기록 ID는 Git 제외 테스트 원장에 기록했습니다. node scripts/cleanup-e2e.mjs 로 해당 기록만 정리하세요.');
  }
  }
} catch (error) {
  if (ledger) { ledger.state = 'needs-cleanup'; saveLedger(); }
  console.error(`FAIL: ${stage} (${error instanceof Error ? error.name : 'Error'}). 계정·토큰·원시 응답·assertion actual/expected 값은 출력하지 않습니다.`);
  if (authDiagnostic) console.error(JSON.stringify({ authDiagnostic }));
  process.exitCode = 1;
} finally {
  let cleanupPassed = true;
  for (const c of sessions) {
    try {
      const result = await c.auth.signOut({ scope: 'local' });
      const remaining = await c.auth.getSession();
      if (result.error || remaining.error || remaining.data.session !== null) cleanupPassed = false;
    } catch { cleanupPassed = false; }
  }
  console.log(JSON.stringify({ testSessionsCleared: cleanupPassed }));
  if (!cleanupPassed) process.exitCode = 1;
}
