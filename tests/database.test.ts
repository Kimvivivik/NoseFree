import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { requestSignup } from '../src/features/user-management/signup.ts';
import { PGlite } from '@electric-sql/pglite';
import { userA, userB } from './fixtures.ts';

test('migration and RLS on real embedded PostgreSQL (Auth fixture, not hosted Supabase)', async t => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon nologin; create role authenticated nologin;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema public, auth to anon, authenticated;
      grant execute on function auth.uid() to anon, authenticated;
      insert into auth.users values ('${userA}'), ('${userB}');`);
    await db.exec(await readFile(new URL('../supabase/migrations/202611230001_daily_records.sql', import.meta.url), 'utf8'));
    async function asUser(user: string | null, sql: string, params: unknown[] = []) {
      return db.transaction(async tx => {
        await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
        await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? '']);
        return tx.query(sql, params);
      });
    }
    const values = [userA, '2026-11-23', 4, 2, 3, 4, 7.5, true, false, null];
    const insert = 'insert into public.daily_records(user_id,record_date,nasal_congestion,sneezing,runny_nose,nasal_dryness,sleep_hours,went_outside,took_medication,gargle_count) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)';
    let id: string;
    await t.test('A inserts a complete record without environment or assessment', async () => {
      const result = await asUser(userA, insert + ' returning record_id', values);
      id = (result.rows[0] as { record_id: string }).record_id;
      assert.ok(id);
    });
    await t.test('same owner/date unique, different owner same date allowed', async () => {
      await assert.rejects(asUser(userA, insert, values), /unique/i);
      await asUser(userB, insert, [userB, ...values.slice(1)]);
    });
    await t.test('A reads only A, B cannot select or update A by known ID', async () => {
      assert.equal((await asUser(userA, 'select * from public.daily_records')).rows.length, 1);
      assert.equal((await asUser(userB, 'select * from public.daily_records where record_id=$1', [id])).rows.length, 0);
      assert.equal((await asUser(userB, 'update public.daily_records set sneezing=0 where record_id=$1 returning *', [id])).rows.length, 0);
    });
    await t.test('atomic UPSERT keeps identity and created timestamp', async () => {
      const before = (await asUser(userA, 'select record_id,created_at from public.daily_records')).rows[0];
      const result = await asUser(userA, insert + ' on conflict(user_id,record_date) do update set nasal_congestion=excluded.nasal_congestion returning record_id,created_at', [userA, '2026-11-23', 5, ...values.slice(3)]);
      assert.deepEqual(result.rows[0], before);
      assert.equal((await asUser(userA, 'select * from public.daily_records')).rows.length, 1);
    });
    await t.test('own update persists 0 gargles and fractional sleep', async () => {
      await asUser(userA, 'update public.daily_records set gargle_count=0,sleep_hours=6.25 where record_id=$1', [id]);
      const row = (await asUser(userA, 'select gargle_count,sleep_hours,updated_at>=created_at as touched from public.daily_records')).rows[0] as Record<string, unknown>;
      assert.equal(Number(row.gargle_count), 0); assert.equal(Number(row.sleep_hours), 6.25); assert.equal(row.touched, true);
    });
    await t.test('cannot forge owner on insert or transfer ownership', async () => {
      await assert.rejects(asUser(userB, insert, [userA, '2026-11-22', ...values.slice(2)]), /row.level security/i);
      await assert.rejects(asUser(userA, 'update public.daily_records set user_id=$1 where record_id=$2', [userB, id]));
    });
    await t.test('anonymous read/write and authenticated deletion denied', async () => {
      await assert.rejects(asUser(null, 'select * from public.daily_records'), /permission denied/i);
      await assert.rejects(asUser(null, insert, values), /permission denied/i);
      await assert.rejects(asUser(userA, 'delete from public.daily_records where record_id=$1', [id]), /permission denied/i);
    });
    await t.test('all symptom DB checks reject out of range, fraction, and missing', async () => {
      for (const column of ['nasal_congestion', 'sneezing', 'runny_nose', 'nasal_dryness']) for (const value of [-1, 6, 1.5, null]) {
        await assert.rejects(asUser(userA, `update public.daily_records set ${column}=$1 where record_id=$2`, [value, id]));
      }
    });
    await t.test('DB rejects invalid sleep, gargles, and identity edits', async () => {
      for (const [column, values] of [['sleep_hours', [-1, 24.1, 7.123, null]], ['gargle_count', [-1, 1.5, 2147483648]]] as const) for (const value of values) {
        await assert.rejects(asUser(userA, `update public.daily_records set ${column}=$1 where record_id=$2`, [value, id]));
      }
      await assert.rejects(asUser(userA, "update public.daily_records set record_date='2026-11-22' where record_id=$1", [id]), /identity/i);
      await assert.rejects(asUser(userA, "update public.daily_records set created_at=now()+interval '1 day' where record_id=$1", [id]), /permission denied/i);
    });
    await t.test('clients cannot forge insert/update audit metadata or record UUID', async () => {
      await assert.rejects(asUser(userA, insert.replace('gargle_count)', 'gargle_count,created_at)').replace('$10)', '$10,now())'), [userA, '2026-11-22', ...values.slice(2)]), /permission denied/i);
      for (const column of ['updated_at', 'record_id']) {
        await assert.rejects(asUser(userA, `update public.daily_records set ${column}=${column} where record_id=$1`, [id]), /permission denied/i);
      }
    });
    await t.test('coursework signup session owns its record across logout and a fresh client login', async () => {
      const id = '33333333-3333-4333-8333-333333333333';
      const email = 'coursework@example.invalid';
      const password = 'synthetic-coursework';
      const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({
        sub: id, exp: Math.floor(Date.now() / 1000) + 3600,
      })).toString('base64url'), 'synthetic'].join('.');
      const response = { access_token: token, refresh_token: 'fixture-refresh', expires_in: 3600, user: { id, email } };
      let registered = false;
      const makeClient = () => createClient('https://auth.invalid', 'fixture-public-key', {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { fetch: async (input, init) => {
          const path = new URL(String(input)).pathname;
          if (path.endsWith('/logout')) return new Response(null, { status: 204 });
          const credentials = JSON.parse(String(init?.body));
          assert.equal(credentials.email, email);
          assert.equal(credentials.password, password);
          if (path.endsWith('/signup')) {
            assert.equal(registered, false);
            await db.query('insert into auth.users (id) values ($1)', [id]);
            registered = true;
          } else {
            assert.equal(path, '/auth/v1/token');
            assert.equal(registered, true);
          }
          return Response.json(response);
        } },
      });
      const first = makeClient();
      assert.equal(await requestSignup(first.auth, email, password, 'https://nosefree.vercel.app/'), 'signed-in');
      const owner = (await first.auth.getSession()).data.session?.user.id;
      assert.equal(owner, id);
      const list = 'select user_id, sneezing::integer as sneezing from public.daily_records';
      assert.deepEqual((await asUser(id, list)).rows, []);
      await asUser(id, insert, [id, ...values.slice(1)]);
      await asUser(id, 'update public.daily_records set sneezing=5');
      assert.equal((await first.auth.signOut({ scope: 'local' })).error, null);
      assert.equal((await first.auth.getSession()).data.session, null);

      const second = makeClient();
      assert.equal((await second.auth.getSession()).data.session, null);
      const login = await second.auth.signInWithPassword({ email, password });
      assert.equal(login.error, null);
      assert.equal(login.data.session?.user.id, owner);
      assert.deepEqual((await asUser(login.data.session!.user.id, list)).rows, [{ user_id: id, sneezing: 5 }]);
      assert.deepEqual((await asUser(userB, list + ' where user_id=$1', [id])).rows, []);
      assert.deepEqual((await asUser(id, list + ' where user_id=$1', [userA])).rows, []);
      assert.deepEqual((await asUser(userB, 'update public.daily_records set sneezing=0 where user_id=$1 returning user_id', [id])).rows, []);
    });
  } finally { await db.close(); }
});
