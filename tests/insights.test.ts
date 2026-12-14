import assert from 'node:assert/strict';
import { test } from 'node:test';
import { input, userA, userB } from './fixtures.ts';
import { buildInsights, eligibleEnvironment, guides, worsening, type Day } from '../supabase/functions/_shared/insights.ts';
import type { DailyRecord } from '../supabase/functions/_shared/daily-record.ts';
import { createInsightsHandler, InsightsError } from '../supabase/functions/insights/handler.ts';
import { explain } from '../supabase/functions/insights/ai.ts';
import { assessToday } from '../src/features/assessment/service.ts';
import { regions } from '../src/features/environment/regions.ts';
import { shiftDate } from '../src/lib/kstDate.ts';

const end = '2026-12-15';
const now = new Date(end + 'T03:00:00Z');
const sample = (date: string, pm25 = 80, humidity = 35) => ({
  region: regions[0], fetchedAt: date + 'T03:00:00Z', source: 'OPEN_METEO_MODEL' as const,
  air: { validAt: date + 'T02:00:00Z', pm25, pm10: null },
  weather: { validAt: date + 'T02:00:00Z', humidity, temperature: null, weatherCode: null }, issues: [],
});
const record = (date: string, congestion = 4, owner = userA): DailyRecord => ({
  ...input, userId: owner, recordId: date, recordDate: date, createdAt: now.toISOString(), updatedAt: now.toISOString(),
  symptoms: { ...input.symptoms, nasalCongestion: congestion },
});
const dates = Array.from({ length: 7 }, (_, i) => shiftDate(end, i - 6));
const evidence = new Map(dates.map(date => [date, sample(date)]));

test('complete weekly report uses canonical assessment and latest peak on ties', () => {
  const result = buildInsights(userA, end, 7, dates.map(date => record(date)), evidence);
  assert.equal(result.week.recorded, 7);
  assert.equal(result.week.scored, 7);
  assert.equal(result.week.peak?.date, end);
  const score = assessToday({ userId: userA, date: end, record: record(end), region: regions[0], environment: sample(end), now });
  assert.equal(score.status, 'calculated');
  if (score.status === 'calculated') assert.equal(result.week.average, score.assessment.score);
  assert.equal(result.week.change?.delta, 0);
  assert.equal(result.week.factors[0].key, 'nasalCongestion');
  assert.equal(result.week.environment.pm25, 80);
});

test('7/14/30 dates preserve gaps, foreign records and missing model evidence', () => {
  for (const period of [7, 14, 30] as const) {
    const records = [record(dates[0]), record(dates[2], 0), record(end), record(dates[1], 5, userB)];
    const result = buildInsights(userA, end, period, records, new Map([[end, sample(end)]]));
    assert.equal(result.days.length, period);
    assert.equal(result.days[0].date, shiftDate(end, 1 - period));
    assert.equal(result.week.recorded, 3);
    assert.equal(result.week.scored, 1);
    assert.equal(result.week.change, null);
    assert.equal(result.week.average, result.days.at(-1)?.assessment?.score);
    assert.equal(result.days.find(day => day.date === dates[2])?.record?.symptoms.nasalCongestion, 0);
    assert.equal(result.days.find(day => day.date === dates[2])?.assessment, null);
    assert.equal(result.days.find(day => day.date === dates[1])?.record, null);
  }
  const foreign = buildInsights(userB, end, 7, [record(end)], new Map());
  assert.equal(foreign.week.recorded, 0);
  assert.equal(foreign.week.peak, null);
  assert.equal(foreign.week.average, null);
  assert.equal(foreign.week.environment.count, 0);
});

test('record edits recompute historical scores with original evidence, never today’s environment', () => {
  const previous = shiftDate(end, -1);
  assert.equal(eligibleEnvironment(sample(end), previous), null);
  assert.equal(eligibleEnvironment({ ...sample(end), air: { ...sample(end).air, validAt: end + 'T04:00:00Z' } }, end), null);
  const sameDay = sample(end);
  const rows = new Map([[end, sameDay], [previous, sample(end)]]);
  const old = buildInsights(userA, end, 7, [record(end, 2), record(previous)], rows);
  const next = buildInsights(userA, end, 7, [record(end, 5), record(previous)], rows);
  assert.equal(next.days.at(-2)?.assessment, null);
  assert.equal(next.days.at(-1)!.assessment!.score - old.days.at(-1)!.assessment!.score, 18);
  assert.deepEqual(next.days.at(-1)?.environment, old.days.at(-1)?.environment);
});

test('guides prioritize high scores and relevant symptoms or model conditions', () => {
  const result = buildInsights(userA, end, 7, [record(end, 5)], evidence);
  assert.deepEqual(result.guides.slice(0, 4).map(item => item.id), ['high', 'particles', 'humidity', 'congestion']);
  assert.match(result.guides.find(item => item.id === 'humidity')!.reason, /4\/5/);
  assert.match(result.guides.find(item => item.id === 'particles')!.reason, /PM2.5/);
  assert.deepEqual(buildInsights(userA, end, 7, [record(end)], new Map()).guides.map(item => item.id), ['humidity', 'congestion']);
  assert.equal(guides({ date: end, record: null, assessment: null, environment: sample(end) }).length, 0);
});

function alertDays(values: (number | null)[], calendar = dates.slice(-3)) {
  return values.map((value, i) => ({
    date: calendar[i], record: null, environment: null,
    assessment: value === null ? null : { score: value } as Day['assessment'],
  }));
}
test('deterioration requires three consecutive valid days; sustained threshold is inclusive', () => {
  assert.equal(worsening(alertDays([35, 48, 62]))?.rising, true);
  assert.equal(worsening(alertDays([70, 70, 70]))?.high, true);
  assert.equal(worsening(alertDays([71, 72, 73]))?.high, true);
  assert.equal(worsening(alertDays([69, 69, 69])), null);
  assert.equal(worsening(alertDays([50, 50, 51])), null);
  assert.equal(worsening(alertDays([50, 49, 48])), null);
  assert.equal(worsening(alertDays([40, null, 51])), null);
  assert.equal(worsening(alertDays([40, 41])), null);
  assert.equal(worsening(alertDays([40, 41, 42], [dates[0], dates[2], dates[3]])), null);
});

test('authenticated report endpoint scopes data and retries use first saved evidence', async () => {
  const stores = new Map([[userA, new Map()], [userB, new Map()]]);
  let fetches = 0;
  let reserves = 0;
  const handler = createInsightsHandler({
    now: () => now,
    async fetchEnvironment(region) { fetches++; return { ...sample(end), region }; },
    ai: { enabled: false },
    async authorize(token) {
      const id = token === 'a' ? userA : token === 'b' ? userB : null;
      if (!id) throw new InsightsError(401, 'Denied');
      const store = stores.get(id)!;
      return {
        id, async list() { return [record(end), record(end, 2, userB)]; }, // handler filters unexpected rows
        async evidence() { return new Map(store); },
        async capture(date, value) { if (!store.has(date)) store.set(date, value); },
        async reserve() { reserves++; return true; },
      };
    },
  });
  const call = (query: string, token?: string, method = 'GET') =>
    handler(new Request('https://local.invalid/insights?' + query, { method, headers: token ? { Authorization: 'Bearer ' + token } : {} }));
  assert.equal((await call('period=7')).status, 401);
  assert.equal((await call('period=7', 'wrong')).status, 401);
  assert.equal((await call('period=45', 'a')).status, 400);
  assert.equal((await call('userId=' + userB, 'a')).status, 400);
  const a = await (await call('region=seoul', 'a', 'POST')).json();
  assert.equal(a.report.days.at(-1).record.userId, userA);
  assert.equal(a.report.days.at(-1).environment.region.id, 'seoul');
  const again = await (await call('region=busan', 'a', 'POST')).json();
  assert.equal(again.report.days.at(-1).environment.region.id, 'seoul');
  assert.equal(fetches, 1);
  const b = await (await call('period=7', 'b')).json();
  assert.equal(b.report.days.at(-1).record.userId, userB);
  assert.equal(b.report.days.at(-1).assessment, null);
  const freshSession = await (await call('period=7', 'a')).json();
  assert.deepEqual(freshSession.report, a.report);
  const analysis = await (await call('explain=1', 'a', 'POST')).json();
  assert.equal(analysis.explanation.source, 'rules');
  assert.equal(reserves, 0);
});

test('AI opt-in sends summary only and accepts a validated selection', async () => {
  const report = buildInsights(userA, end, 7, [record(end)], evidence);
  let called = false;
  const result = await explain(report, async () => true, {
    enabled: true, key: 'synthetic', model: 'fixture', fetch: async (_url, init) => {
      called = true;
      const payload = JSON.parse(String(init?.body));
      assert.equal(payload.store, false);
      assert.ok(!payload.input.includes(userA) && !payload.input.includes(end) && !payload.input.includes('lifestyle'));
      return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: '{"index":1}' }] }] });
    },
  });
  assert.equal(called, true);
  assert.equal(result.source, 'ai-assisted');
  assert.equal(result.text, [...report.summary].reverse().join(' '));
});

test('missing key, quota denial, transport failure and invented diagnosis all use rules', async () => {
  const report = buildInsights(userA, end, 7, [record(end)], evidence);
  const config = { enabled: true, key: 'synthetic', model: 'fixture' };
  const mustNotCall: typeof fetch = async () => { throw new Error('Not called'); };
  for (const result of [
    await explain(report, async () => { assert.fail(); }, { ...config, key: undefined, fetch: mustNotCall }),
    await explain(report, async () => false, { ...config, fetch: mustNotCall }),
    await explain(report, async () => true, { ...config, fetch: async () => { throw new Error('Offline'); } }),
    await explain(report, async () => true, { ...config, fetch: async () => Response.json({ status: 'completed', output: [] }) }),
    await explain(report, async () => true, { ...config, fetch: async () => Response.json({ status: 'completed',
      output: [{ type: 'message', content: [{ type: 'output_text', text: '{"index":1,"text":"diagnosed, 100 points"}' }] }],
    }) }),
  ]) assert.deepEqual(result, { source: 'rules', text: report.summary.join(' ') });
});

test('three valid dates define the weekly average and change independently of missing days', () => {
  const tracked = [dates[1], dates[3], dates[6]];
  const result = buildInsights(userA, end, 14, tracked.map((day, i) => record(day, 1 + i)), evidence);
  const week = result.week;
  assert.equal(week.recorded, 3);
  assert.equal(week.scored, 3);
  assert.equal(week.average, 57);
  assert.equal(week.change?.delta, 12);
  assert.equal(week.change?.from, tracked[0]);
  assert.equal(week.change?.to, tracked[2]);
  assert.equal(result.alert, null);
});

test('valid same-day weather can guide humidity without producing a score', async () => {
  const { sameDayWeather } = await import('../supabase/functions/_shared/insights.ts');
  const weatherOnly = { ...sample(end), air: null };
  assert.equal(sameDayWeather(weatherOnly, end)?.humidity, 35);
  assert.equal(sameDayWeather(weatherOnly, shiftDate(end, -1)), null);
  assert.equal(eligibleEnvironment(weatherOnly, end), null);
  const lowSymptoms = record(end, 0);
  lowSymptoms.symptoms.nasalDryness = 0;
  assert.deepEqual(guides({ date: end, record: lowSymptoms, assessment: null, environment: weatherOnly }).map(item => item.id), ['humidity']);
});
