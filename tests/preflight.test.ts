import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('schema preflight is read-only and works before and after the migration', async t => {
  const db = new PGlite();
  const query = await readFile(new URL('../supabase/preflight.sql', import.meta.url), 'utf8');
  async function inspect() {
    return db.transaction(async tx => {
      await tx.exec('set transaction read only');
      return (await tx.query<{ preflight: Record<string, any> }>(query)).rows[0].preflight;
    });
  }
  try {
    await t.test('missing target objects are reported without creating anything', async () => {
      const result = await inspect();
      assert.deepEqual(result.daily_record_columns, []);
      assert.deepEqual(result.daily_record_policies, []);
      assert.equal(result.touch_function_exists, false);
      assert.equal(result.migration_history_exists, false);
    });
    await db.exec(`create role anon nologin; create role authenticated nologin;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;`);
    await db.exec(await readFile(new URL('../supabase/migrations/202611230001_daily_records.sql', import.meta.url), 'utf8'));
    await t.test('catalog report exposes target schema, policies, grants, and cascade', async () => {
      const result = await inspect();
      assert.equal(result.daily_record_columns.length, 13);
      assert.equal(result.daily_record_policies.length, 3);
      assert.equal(result.daily_record_triggers.length, 1);
      assert.equal(result.touch_function_exists, true);
      assert.ok(result.public_relations.find((row: any) => row.name === 'daily_records').rls_enabled);
      assert.ok(result.daily_record_constraints.some((row: any) => /ON DELETE CASCADE/.test(row.definition)));
      assert.ok(result.daily_record_constraints.some((row: any) => /UNIQUE \(user_id, record_date\)/.test(row.definition)));
      const updateColumns = result.daily_record_column_grants.filter((row: any) => row.grantee === 'authenticated' && row.privilege === 'UPDATE').map((row: any) => row.column);
      assert.ok(updateColumns.includes('nasal_congestion'));
      assert.ok(!updateColumns.includes('record_id'));
      assert.ok(!updateColumns.includes('created_at'));
      assert.ok(!result.daily_record_table_grants.some((row: any) => row.grantee === 'anon'));
    });
  } finally { await db.close(); }
});
