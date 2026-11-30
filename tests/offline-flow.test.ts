import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createHandler, RequestError } from '../supabase/functions/daily-records/handler.ts';
import { fromDatabase, toDatabase } from '../supabase/functions/_shared/daily-record.ts';
import type { RecordRow } from '../supabase/functions/_shared/daily-record.ts';
import { input, userA, userB } from './fixtures.ts';

// No Supabase project, network, keys, or real JWTs. Production HTTP handler and
// migration are real; Auth verification and the DB transport are test adapters.
test('offline HTTP → handler → PostgreSQL/RLS flow (Auth fixture only)', async t => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon nologin; create role authenticated nologin;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema public, auth to anon, authenticated;
      grant execute on function auth.uid() to anon, authenticated;
      insert into auth.users values ('${userA}'), ('${userB}');`);
    await db.exec(await readFile(new URL('../supabase/migrations/202611230001_daily_records.sql', import.meta.url), 'utf8'));
    const create = () => createHandler({ async authorize(token) {
      const owner = token === 'test-user-a' ? userA : token === 'test-user-b' ? userB : null;
      if (!owner) throw new RequestError(401, 'UNAUTHORIZED', '테스트 인증 실패');
      async function query(sql: string, params: unknown[]) {
        return db.transaction(async tx => {
          await tx.exec('set local role authenticated');
          await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [owner]);
          return (await tx.query<RecordRow>(sql, params)).rows.map(fromDatabase);
        });
      }
      return {
        // Intentionally omit owner filters in these test queries to exercise RLS.
        async find(date) { return (await query('select * from public.daily_records where record_date=$1', [date]))[0] ?? null; },
        async list(from, to) { return query('select * from public.daily_records where record_date between $1 and $2 order by record_date desc', [from, to]); },
        async save(data, updateOnly) {
          const row = toDatabase(data, owner);
          const columns = Object.keys(row);
          const values = Object.values(row);
          if (updateOnly) {
            const mutable = columns.filter(column => !['user_id', 'record_date'].includes(column));
            const assignments = mutable.map(column => `${column}=$${columns.indexOf(column) + 1}`);
            return (await query(`update public.daily_records set ${assignments.join(',')} where record_date=$2 and user_id=$1 returning *`, values))[0] ?? null;
          }
          const updates = columns.map(column => `${column}=excluded.${column}`).join(',');
          return (await query(`insert into public.daily_records(${columns.join(',')}) values(${values.map((_, i) => `$${i + 1}`).join(',')}) on conflict(user_id,record_date) do update set ${updates} returning *`, values))[0] ?? null;
        },
      };
    } });
    const call = async (token: string | null, method: string, query = '', body?: unknown) => {
      const request = new Request(`http://offline.test/daily-records${query}`, { method,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const response = await create()(request); // Fresh handler; no in-memory record cache.
      return { status: response.status, data: await response.json() };
    };
    let id: string;
    await t.test('no-token/invalid-token calls cannot create rows', async () => {
      for (const token of [null, 'invalid']) assert.equal((await call(token, 'PUT', '', input)).status, 401);
      assert.equal((await db.query('select * from public.daily_records')).rows.length, 0);
    });
    await t.test('PUT writes a real row and fresh GET reloads it', async () => {
      const created = await call('test-user-a', 'PUT', '', input);
      assert.equal(created.status, 200); id = created.data.record.recordId;
      const fetched = await call('test-user-a', 'GET', `?date=${input.recordDate}`);
      assert.equal(fetched.data.record.recordId, id);
      assert.deepEqual(fetched.data.record.lifestyle, input.lifestyle);
      assert.equal((await db.query('select * from public.daily_records')).rows.length, 1);
    });
    await t.test('same-day PUT and PATCH keep identity and persist edits', async () => {
      const changed = { ...input, lifestyle: { ...input.lifestyle, sleepHours: 6.25, gargleCount: 0 } };
      for (const method of ['PUT', 'PATCH']) {
        const saved = await call('test-user-a', method, '', changed);
        assert.equal(saved.status, 200); assert.equal(saved.data.record.recordId, id);
      }
      const fetched = await call('test-user-a', 'GET', `?date=${input.recordDate}`);
      assert.equal(fetched.data.record.lifestyle.gargleCount, 0);
      assert.equal(fetched.data.record.lifestyle.sleepHours, 6.25);
      assert.equal((await db.query('select * from public.daily_records')).rows.length, 1);
    });
    await t.test('B cannot read/update A; B may own a different row on the same date', async () => {
      assert.equal((await call('test-user-b', 'GET', `?date=${input.recordDate}`)).data.record, null);
      assert.equal((await call('test-user-b', 'PATCH', '', input)).status, 404);
      const saved = await call('test-user-b', 'PUT', '', input);
      assert.equal(saved.status, 200); assert.notEqual(saved.data.record.recordId, id);
      const listed = await call('test-user-a', 'GET', '?from=2026-11-01&to=2026-11-30');
      assert.equal(listed.data.records.length, 1); assert.equal(listed.data.records[0].userId, userA);
    });
    await t.test('invalid input cannot overwrite previously saved rows', async () => {
      const response = await call('test-user-a', 'PUT', '', { ...input, symptoms: { ...input.symptoms, nasalCongestion: 6 } });
      assert.equal(response.status, 422);
      const fetched = await call('test-user-a', 'GET', `?date=${input.recordDate}`);
      assert.equal(fetched.data.record.symptoms.nasalCongestion, 4);
      assert.equal((await db.query('select * from public.daily_records')).rows.length, 2);
    });
  } finally { await db.close(); }
});
