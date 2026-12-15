import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchEnvironment, parseAir, parseWeather, validateRegion } from '../src/features/environment/service.ts';
import { createEnvironmentReader, type EnvironmentState } from '../src/features/environment/reader.ts';
import type { EnvironmentSnapshot, Region } from '../src/features/environment/types.ts';
import { defaultRegion, getSelectedRegion, setSelectedRegion } from '../src/features/environment/regions.ts';

const region: Region = { id: 'fixture', name: 'Selected fixture', latitude: 37, longitude: 127 };
const now = new Date('2026-11-26T03:00:00Z');
const timestamp = now.getTime() / 1000;
const weather = () => ({ current: { time: timestamp, temperature_2m: 12, relative_humidity_2m: 35, weather_code: 0 }, current_units: { time: 'unixtime', temperature_2m: '°C', relative_humidity_2m: '%' } });
const air = () => ({ current: { time: timestamp, pm2_5: 15, pm10: 30 }, current_units: { time: 'unixtime', pm2_5: 'μg/m³', pm10: 'μg/m³' } });
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const mock: typeof fetch = async url => response(String(url).includes('air-quality') ? air() : weather());
const load = (fetcher = mock) => fetchEnvironment(region, { fetch: fetcher, now: () => now });

test('Seoul is the default environment and a changed region remains selected in the app session', () => {
  assert.equal(defaultRegion.id, 'seoul');
  assert.equal(getSelectedRegion().id, 'seoul');
  const busan: Region = { id: 'busan', name: 'Busan', latitude: 35.1796, longitude: 129.0756 };
  setSelectedRegion(busan);
  assert.equal(getSelectedRegion().id, 'busan');
  setSelectedRegion(defaultRegion);
});

test('environment normal HTTP responses have source, region, values and separate valid/query times', async () => {
  const urls: URL[] = [];
  const result = await load(async (url, init) => { urls.push(new URL(String(url))); assert.ok(init?.signal); return mock(url, init); });
  assert.equal(result.source, 'OPEN_METEO_MODEL'); assert.deepEqual(result.region, region);
  assert.equal(result.weather?.humidity, 35); assert.equal(result.air?.pm25, 15);
  assert.equal(result.fetchedAt, now.toISOString()); assert.equal(result.weather?.validAt, now.toISOString());
  assert.deepEqual(result.issues, []);
  assert.equal(urls.length, 2);
  for (const url of urls) { assert.equal(url.searchParams.get('latitude'), '37'); assert.equal(url.searchParams.get('longitude'), '127'); assert.equal(url.searchParams.get('timeformat'), 'unixtime'); assert.equal(url.searchParams.get('timezone'), 'Asia/Seoul'); }
});
test('environment zero humidity and zero pollution remain zero', () => {
  const w = weather(); w.current.relative_humidity_2m = 0;
  const a = air(); a.current.pm2_5 = 0;
  assert.equal(parseWeather(w, now).humidity, 0); assert.equal(parseAir(a, now).pm25, 0);
});
test('environment null, string and out of range values are not filled', () => {
  assert.equal(parseWeather({ ...weather(), current: { ...weather().current, relative_humidity_2m: 101 } }, now).humidity, null);
  for (const value of [null, '15', -1, NaN]) assert.equal(parseAir({ ...air(), current: { ...air().current, pm2_5: value } }, now).pm25, null);
});
test('environment units mismatch is missing rather than silently converted', () => {
  assert.equal(parseWeather({ ...weather(), current_units: { ...weather().current_units, relative_humidity_2m: 'fraction' } }, now).humidity, null);
  assert.equal(parseAir({ ...air(), current_units: { ...air().current_units, pm2_5: 'mg/m3' } }, now).pm25, null);
});
for (const time of [timestamp - 4 * 3600, timestamp + 2 * 3600, null, 'invalid']) test(`environment rejects invalid/stale timestamp ${time}`, () => {
  assert.throws(() => parseWeather({ ...weather(), current: { ...weather().current, time } }, now));
});
test('environment partial API failure retains valid other source with explicit issue', async () => {
  const value = await load(async url => String(url).includes('air-quality') ? response({ error: true }, 503) : response(weather()));
  assert.ok(value.weather); assert.equal(value.air, null); assert.ok(value.issues.includes('AIR_UNAVAILABLE'));
});
test('environment missing metric is null and reported', async () => {
  const value = await load(async url => String(url).includes('air-quality') ? response({ ...air(), current: { time: timestamp } }) : response(weather()));
  assert.equal(value.air?.pm25, null); assert.ok(value.issues.includes('MISSING_VALUES'));
});
test('environment API error payload on HTTP 200 is rejected', async () => {
  await assert.rejects(load(async () => response({ error: true, reason: 'fixture' })));
});
test('environment malformed JSON and missing current object are rejected', async () => {
  await assert.rejects(load(async () => new Response('not json')));
  await assert.rejects(load(async () => response({})));
});
test('environment network and HTTP failures never fallback to Mock', async () => {
  await assert.rejects(load(async () => { throw new TypeError('offline'); }));
  await assert.rejects(load(async () => response({}, 429)));
});
test('environment timeout aborts both endpoint requests', async () => {
  let aborted = 0;
  await assert.rejects(fetchEnvironment(region, { timeoutMs: 5, fetch: async (_url, init) => new Promise((_resolve, reject) => {
    init!.signal!.addEventListener('abort', () => { aborted++; reject(new Error('fixture abort')); }, { once: true });
  }) }));
  assert.equal(aborted, 2);
});
test('environment invalid coordinates are rejected before network access', async () => {
  let calls = 0;
  await assert.rejects(fetchEnvironment({ ...region, latitude: 91 }, { fetch: async () => { calls++; return response({}); } }));
  assert.equal(calls, 0);
  assert.throws(() => validateRegion({ ...region, longitude: NaN }));
});
test('environment no selected region makes no HTTP request', async () => {
  let calls = 0;
  const states: EnvironmentState[] = [];
  const reader = createEnvironmentReader(async () => { calls++; return load(); }, state => states.push(state));
  await reader.select(null); assert.equal(calls, 0); assert.deepEqual(states, [{ status: 'idle' }]);
});
test('environment late region A response cannot replace selected region B', async () => {
  const sample = await load();
  const next = { ...region, id: 'B', latitude: 35 };
  const states: EnvironmentState[] = [];
  const finishes: ((value: EnvironmentSnapshot) => void)[] = [];
  const reader = createEnvironmentReader(() => new Promise(resolve => finishes.push(resolve)), s => states.push(s));
  const a = reader.select(region), b = reader.select(next);
  finishes[1]({ ...sample, region: next }); await b;
  finishes[0](sample); await a;
  assert.deepEqual(states.at(-1), { status: 'ready', snapshot: { ...sample, region: next } });
});
test('environment unmount/blur and clearing selection discard pending response', async () => {
  const sample = await load(); let finish!: (value: EnvironmentSnapshot) => void;
  const states: EnvironmentState[] = [];
  const reader = createEnvironmentReader(() => new Promise(resolve => { finish = resolve; }), s => states.push(s));
  const request = reader.select(region); reader.invalidate(); await reader.select(null); finish(sample); await request;
  assert.deepEqual(states.at(-1), { status: 'idle' });
});
test('environment reader reports mismatched region and allows retry', async () => {
  const sample = await load(); const states: EnvironmentState[] = []; let good = false;
  const reader = createEnvironmentReader(async () => good ? sample : { ...sample, region: { ...region, id: 'wrong' } }, s => states.push(s));
  await reader.select(region); assert.equal(states.at(-1)?.status, 'error');
  good = true; await reader.select(region); assert.equal(states.at(-1)?.status, 'ready');
});
