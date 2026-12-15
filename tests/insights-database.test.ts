import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { userA, userB } from './fixtures.ts';

test('disposable PostgreSQL enforces evidence ownership and immutability', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema public, auth to anon, authenticated, service_role;
      insert into auth.users values ('${userA}'), ('${userB}');`);
    await db.exec(await readFile(new URL('../supabase/migrations/202612150001_insights_evidence.sql', import.meta.url), 'utf8'));
    const use = (role: string, user: string, sql: string, values: string[] = []) => db.transaction(async tx => {
      await tx.exec('set local role ' + role);
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user]);
      return tx.query(sql, values);
    });
    const insert = "insert into public.insight_environment values ($1,'2026-12-15','2026-12-15T03:00Z','{}')";
    await assert.rejects(use('authenticated', userA, insert, [userA]), /permission denied/i);
    await use('service_role', '', insert, [userA]);
    await assert.rejects(use('service_role', '', insert, [userA]), /duplicate/i);
    await assert.rejects(use('service_role', '', "update public.insight_environment set snapshot='{}'"), /permission denied/i);
    await assert.rejects(use('service_role', '', insert.replace('03:00Z', '15:00Z'), [userB]), /check constraint/i);
    const read = 'select user_id from public.insight_environment';
    assert.deepEqual((await use('authenticated', userA, read)).rows, [{ user_id: userA }]);
    assert.deepEqual((await use('authenticated', userB, read)).rows, []);
    await assert.rejects(use('anon', '', read), /permission denied/i);

  } finally { await db.close(); }
});
