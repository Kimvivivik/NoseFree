import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createDailyRecordsApi, RecordApiError } from '../src/features/records/transport.ts';
import { input } from './fixtures.ts';

function fixture(fetcher: typeof fetch, timeoutMs = 20000) {
  let user: string | null = 'A';
  const client = { auth: { async getSession() {
    return { data: { session: user ? { user: { id: user }, access_token: 'synthetic-jwt' } : null }, error: null };
  } } } as unknown as Pick<SupabaseClient, 'auth'>;
  return { api: createDailyRecordsApi({ client, url: 'https://test.invalid', key: 'synthetic-public', fetch: fetcher, timeoutMs }), switchUser(next: string | null) { user = next; } };
}
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

test('frontend sends session JWT, public key, correct methods, date and unchanged body', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = fixture(async (url, init) => { calls.push({ url: String(url), init: init! }); return ok({ record: input, records: [input] }); });
  await f.api.find(input.recordDate); await f.api.list(input.recordDate, input.recordDate);
  await f.api.save(input, false); await f.api.save(input, true);
  assert.deepEqual(calls.map(c => c.init.method), ['GET', 'GET', 'PUT', 'PATCH']);
  assert.ok(calls[0].url.endsWith(`?date=${input.recordDate}`));
  for (const c of calls) {
    const headers = new Headers(c.init.headers);
    assert.equal(headers.get('Authorization'), 'Bearer synthetic-jwt');
    assert.equal(headers.get('apikey'), 'synthetic-public');
  }
  assert.deepEqual(JSON.parse(String(calls[2].init.body)), input);
});

test('frontend logged-out session rejects before network access', async () => {
  let calls = 0;
  const f = fixture(async () => { calls++; return ok({ record: null }); }); f.switchUser(null);
  await assert.rejects(f.api.find(input.recordDate), (e: RecordApiError) => e.status === 401);
  assert.equal(calls, 0);
});

for (const next of ['B', null]) test(`frontend discards delayed A response after session changes to ${next}`, async () => {
  let release!: (response: Response) => void;
  const f = fixture(() => new Promise(resolve => { release = resolve; }));
  const pending = f.api.find(input.recordDate);
  await new Promise(resolve => setImmediate(resolve));
  f.switchUser(next); release(ok({ record: { private: 'A' } }));
  await assert.rejects(pending, (e: RecordApiError) => e.status === 401);
});

for (const status of [401, 422, 500]) test(`frontend reports HTTP ${status} without mutating submitted form`, async () => {
  const form = structuredClone(input), before = structuredClone(form);
  const f = fixture(async () => new Response(JSON.stringify({ error: { message: 'safe fixture error', fields: { symptoms: 'invalid' } } }), { status }));
  await assert.rejects(f.api.save(form, false), (e: RecordApiError) => e.status === status);
  assert.deepEqual(form, before);
});

test('frontend network failure preserves submitted values', async () => {
  const form = structuredClone(input), before = structuredClone(form);
  const f = fixture(async () => { throw new TypeError('fixture offline'); });
  await assert.rejects(f.api.save(form, true), (e: RecordApiError) => e.status === 0);
  assert.deepEqual(form, before);
});

test('frontend timeout aborts network and preserves submitted values', async () => {
  const form = structuredClone(input), before = structuredClone(form);
  const f = fixture((_url, init) => new Promise((_resolve, reject) => {
    init!.signal!.addEventListener('abort', () => reject(new Error('fixture abort')), { once: true });
  }), 5);
  await assert.rejects(f.api.save(form, false), (e: RecordApiError) => e.status === 0);
  assert.deepEqual(form, before);
});

test('frontend rejects malformed successful response', async () => {
  const f = fixture(async () => ok({ unexpected: true }));
  await assert.rejects(f.api.find(input.recordDate), (e: RecordApiError) => e.status === 502);
});
