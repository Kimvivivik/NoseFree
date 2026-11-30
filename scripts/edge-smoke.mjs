// Post-deploy checks with no real account and no authenticated record writes.
import { loadEnvFile } from 'node:process';
import { readFileSync } from 'node:fs';
loadEnvFile('.env.local');
const url = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL);
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const linked = readFileSync('supabase/.temp/project-ref', 'utf8').trim();
if (url.protocol !== 'https:' || url.hostname !== `${linked}.supabase.co` || !key?.startsWith('sb_publishable_')) {
  console.error('Target/key configuration mismatch; values not printed.'); process.exit(2);
}
const endpoint = `${url.origin}/functions/v1/daily-records`;
const input = { recordDate: '2000-01-01', symptoms: { nasalCongestion: 0, sneezing: 0, runnyNose: 0, nasalDryness: 0 }, lifestyle: { sleepHours: 7, wentOutside: false, tookMedication: false, gargleCount: null } };
const forged = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${Buffer.from(JSON.stringify({ sub: '00000000-0000-4000-8000-000000000001', role: 'authenticated', exp: 4102444800 })).toString('base64url')}.synthetic_invalid_signature`;
const checks = [];
try {
  const options = await fetch(endpoint, { method: 'OPTIONS', headers: { Origin: 'http://localhost:8081', 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'authorization,apikey,content-type' }, signal: AbortSignal.timeout(20000) });
  checks.push({ name: 'browser-CORS-preflight', status: options.status, passed: options.status === 204 && /PUT/.test(options.headers.get('access-control-allow-methods') ?? '') && /PATCH/.test(options.headers.get('access-control-allow-methods') ?? '') && /authorization/i.test(options.headers.get('access-control-allow-headers') ?? '') && options.headers.get('access-control-allow-origin') === '*' });
  if (!checks[0].passed) throw new Error('CORS preflight failed');
  const cases = [
    { name: 'GET-no-user-JWT', method: 'GET', token: null },
    { name: 'GET-malformed-JWT', method: 'GET', token: 'invalid-jwt' },
    { name: 'GET-publishable-key-is-not-user-JWT', method: 'GET', token: key },
    { name: 'PUT-no-user-JWT', method: 'PUT', token: null },
    { name: 'PATCH-forged-JWT', method: 'PATCH', token: forged },
  ];
  for (const item of cases) {
    const response = await fetch(endpoint + (item.method === 'GET' ? '?date=2000-01-01' : ''), {
      method: item.method, signal: AbortSignal.timeout(20000),
      headers: { apikey: key, 'Content-Type': 'application/json', ...(item.token ? { Authorization: `Bearer ${item.token}` } : {}) },
      ...(item.method !== 'GET' ? { body: JSON.stringify(input) } : {}),
    });
    // Never print raw responses, keys, or any supplied JWT.
    const payload = await response.json().catch(() => null);
    const passed = response.status === 401 && payload?.error?.code === 'UNAUTHORIZED';
    checks.push({ name: item.name, status: response.status, passed });
    if (!passed) throw new Error('Authentication rejection check failed');
  }
  console.log(JSON.stringify({ checks, allPassed: true, authenticatedDataTestsRun: false }, null, 2));
} catch {
  console.error(JSON.stringify({ checks, allPassed: false, message: 'Runtime/network/auth check failed; no credential or raw-response output.' }, null, 2));
  process.exitCode = 1;
}
