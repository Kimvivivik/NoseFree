import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, RequestError } from '../supabase/functions/daily-records/handler.ts';
import type { DailyRecord } from '../supabase/functions/_shared/daily-record.ts';
import { input, userA, userB } from './fixtures.ts';

function fixture() {
  const rows = new Map<string, DailyRecord>();
  let authorizations = 0;
  const handler = createHandler({ async authorize(token) {
    authorizations++;
    if (!['a', 'b'].includes(token)) throw new RequestError(401, 'UNAUTHORIZED', '로그인 확인');
    const owner = token === 'a' ? userA : userB;
    return {
      async find(date) { return rows.get(owner + date) ?? null; },
      async list(from, to) { return [...rows.values()].filter(row => row.userId === owner && row.recordDate >= from && row.recordDate <= to); },
      async save(data, updateOnly) {
        const key = owner + data.recordDate, previous = rows.get(key);
        if (updateOnly && !previous) return null;
        const record = { ...data, userId: owner, recordId: previous?.recordId ?? crypto.randomUUID(), createdAt: previous?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString() };
        rows.set(key, record); return record;
      },
    };
  } });
  return { rows, handler, count: () => authorizations };
}
function req(method = 'GET', query = '?date=2026-11-23', token: string | null = 'a', body?: unknown) {
  return new Request(`http://localhost/functions/v1/daily-records${query}`, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}
test('CORS preflight succeeds without authentication', async () => {
  const f = fixture(), response = await f.handler(req('OPTIONS', '', null));
  assert.equal(response.status, 204); assert.equal(f.count(), 0);
  assert.match(response.headers.get('Access-Control-Allow-Methods')!, /PATCH/);
});
test('missing and invalid token denied before repository use', async () => {
  const f = fixture();
  assert.equal((await f.handler(req('GET', '', null))).status, 401);
  assert.equal(f.count(), 0);
  assert.equal((await f.handler(req('GET', '?date=2026-11-23', 'expired'))).status, 401);
});
test('PUT stores, same-day PUT updates identity, GET and PATCH work, user B isolated', async () => {
  const f = fixture();
  const a = await (await f.handler(req('PUT', '', 'a', input))).json();
  const changed = { ...input, lifestyle: { ...input.lifestyle, gargleCount: 0 } };
  const b = await (await f.handler(req('PUT', '', 'a', changed))).json();
  assert.equal(a.record.recordId, b.record.recordId); assert.equal(f.rows.size, 1);
  assert.equal(b.record.lifestyle.gargleCount, 0);
  assert.equal((await (await f.handler(req())).json()).record.userId, userA);
  assert.equal((await (await f.handler(req('GET', '?date=2026-11-23', 'b'))).json()).record, null);
  assert.equal((await f.handler(req('PATCH', '', 'b', changed))).status, 404);
  assert.equal((await f.handler(req('PATCH', '', 'a', changed))).status, 200);
});
test('list is scoped and empty date is not fabricated', async () => {
  const f = fixture(); await f.handler(req('PUT', '', 'a', input));
  const response = await f.handler(req('GET', '?from=2026-11-01&to=2026-11-30', 'b'));
  assert.deepEqual((await response.json()).records, []);
});
test('invalid values and owner forgery return field errors', async () => {
  const f = fixture();
  const response = await f.handler(req('PUT', '', 'a', { ...input, user_id: userB, symptoms: {} }));
  assert.equal(response.status, 422); const json = await response.json();
  assert.ok(json.error.fields.user_id); assert.ok(json.error.fields['symptoms.sneezing']); assert.equal(f.rows.size, 0);
});
test('invalid date, duplicate query, mixed query, long range, unsupported method', async () => {
  const f = fixture();
  for (const query of ['?date=2026-02-29', '?date=2026-11-23&date=2026-11-24', '?date=2026-11-23&from=2026-11-01', '?from=2020-01-01&to=2026-01-01', '?user_id=other']) assert.equal((await f.handler(req('GET', query))).status, 400);
  assert.equal((await f.handler(req('DELETE', ''))).status, 405);
});
test('malformed JSON, content type, oversized body', async () => {
  const f = fixture();
  const raw = (body: string, type: string) => new Request('http://localhost/daily-records', { method: 'PUT', headers: { Authorization: 'Bearer a', 'Content-Type': type }, body });
  assert.equal((await f.handler(raw('{', 'application/json'))).status, 400);
  assert.equal((await f.handler(raw('{}', 'text/plain'))).status, 415);
  assert.equal((await f.handler(raw('x'.repeat(8193), 'application/json'))).status, 413);
});
test('unexpected repository errors are sanitized and carry CORS headers', async () => {
  const handler = createHandler({ async authorize() { throw new Error('secret database connection detail'); } });
  const response = await handler(req());
  assert.equal(response.status, 500); assert.ok(response.headers.get('Access-Control-Allow-Origin'));
  assert.doesNotMatch(await response.text(), /secret database/);
});
