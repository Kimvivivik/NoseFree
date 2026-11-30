import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPublicApiKey, readServerConfig } from '../supabase/functions/_shared/server-config.ts';

// Synthetic tokens: configuration-classification fixtures, not valid credentials/JWT signatures.
const publishable = 'sb_publishable_synthetic_fixture';
const jwt = (role: string) => `eyJ0eXAiOiJKV1QifQ.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.synthetic_signature`;
const url = 'https://synthetic-fixture.supabase.co';
test('explicit publishable key and platform default map work', () => {
  assert.deepEqual(readServerConfig({ url: url + '/', appKey: publishable }), { url, key: publishable });
  assert.deepEqual(readServerConfig({ url, publishableKeys: JSON.stringify({ default: publishable }) }), { url, key: publishable });
});
test('legacy anon fallback works without using any admin key', () => {
  assert.ok(readServerConfig({ url, anonKey: jwt('anon') }));
  assert.ok(readServerConfig({ url, publishableKeys: '{}', anonKey: jwt('anon') }));
});
for (const key of ['sb_secret_synthetic_fixture', jwt('service_role'), jwt('authenticated'), 'sb_publishable_', 'invalid', '']) test(`reject unsafe/malformed configuration ${key.slice(0, 12)}`, () => {
  assert.equal(isPublicApiKey(key), false);
  assert.equal(readServerConfig({ url, appKey: key, anonKey: jwt('anon') }), null);
});
test('invalid named-key configuration fails closed', () => {
  for (const publishableKeys of ['{', 'null', '[]', '{"default":null}', '{"default":"sb_secret_fake"}']) {
    assert.equal(readServerConfig({ url, publishableKeys, anonKey: jwt('anon') }), null);
  }
});
test('valid explicit key overrides a broken map, and invalid URL/missing key is rejected', () => {
  assert.ok(readServerConfig({ url, appKey: publishable, publishableKeys: '{' }));
  for (const invalid of ['', 'not-a-url', 'file:///tmp/key', 'https://name:password@example.test']) assert.equal(readServerConfig({ url: invalid, appKey: publishable }), null);
  assert.equal(readServerConfig({ url }), null);
});
