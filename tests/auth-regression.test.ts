import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

test('mock Auth login, getUser, new-client session restoration and logout without production', async () => {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'synthetic'].join('.');
  const requests: string[] = [];
  const mockFetch: typeof fetch = async (url) => {
    const path = new URL(String(url)).pathname; requests.push(path);
    if (path.endsWith('/token')) return new Response(JSON.stringify({ access_token: token, refresh_token: 'synthetic-refresh', expires_in: 3600, token_type: 'bearer', user }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (path.endsWith('/user')) return new Response(JSON.stringify(user), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (path.endsWith('/logout')) return new Response(null, { status: 204 });
    throw new Error('Unexpected fixture request');
  };
  const make = () => createClient('https://auth.invalid', 'synthetic-public', { auth: { storage, storageKey: 'fixture-session', persistSession: true, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: mockFetch } });
  const first = make();
  const login = await first.auth.signInWithPassword({ email: 'fixture@example.invalid', password: 'synthetic-only' });
  assert.equal(login.error, null);
  assert.equal((await first.auth.getUser()).data.user?.id, user.id);
  const restored = make(); // New client using persisted storage models a Web reload.
  assert.equal((await restored.auth.getSession()).data.session?.user.id, user.id);
  assert.equal((await restored.auth.getUser()).data.user?.id, user.id);
  assert.equal(requests.filter(path => path.endsWith('/token')).length, 1);
  assert.equal((await restored.auth.signOut({ scope: 'local' })).error, null);
  assert.equal((await restored.auth.getSession()).data.session, null);
  const afterReload = make();
  assert.equal((await afterReload.auth.getSession()).data.session, null);
  await first.auth.signOut({ scope: 'local' });
});
