import assert from 'node:assert/strict';
import { test } from 'node:test';
import { userA } from './fixtures.ts';
import { buildInsights, symptoms } from '../supabase/functions/_shared/insights.ts';
import { buildRuleBasedExplanation } from '../supabase/functions/_shared/rule-explanation.ts';
import type { DailyRecord } from '../supabase/functions/_shared/daily-record.ts';
import { regions } from '../src/features/environment/regions.ts';
import { shiftDate } from '../src/lib/kstDate.ts';

const end = '2026-12-15';
const now = new Date(end + 'T03:00:00Z');
const record = (date: string, congestion: number): DailyRecord => ({
  recordId: date, userId: userA, recordDate: date, createdAt: now.toISOString(), updatedAt: now.toISOString(),
  symptoms: { nasalCongestion: congestion, sneezing: 0, runnyNose: 0, nasalDryness: 0 },
  lifestyle: { sleepHours: 7, wentOutside: false, tookMedication: false, gargleCount: null },
});
const sample = (date: string, pm25 = 0) => ({
  region: regions[0], fetchedAt: date + 'T03:00:00Z', source: 'OPEN_METEO_MODEL' as const,
  air: { validAt: date + 'T02:00:00Z', pm25, pm10: null },
  weather: { validAt: date + 'T02:00:00Z', humidity: 45, temperature: null, weatherCode: null }, issues: [],
});

test('rule explanation is deterministic and uses today, weekly score, symptom contribution and environment', () => {
  const report = buildInsights(userA, end, 7, [record(end, 5)], new Map([[end, sample(end)]]));
  const explanation = buildRuleBasedExplanation(report);
  assert.deepEqual(explanation, buildRuleBasedExplanation(report));
  assert.match(explanation.join(' '), /오늘 Nose Score는 \d+점으로/);
  assert.match(explanation.join(' '), new RegExp(`${symptoms.nasalCongestion} 증상이 Nose Score에 가장 크게 반영`));
  assert.match(explanation.join(' '), /최근 7일 평균 Nose Score는 .*점입니다/);
  assert.match(explanation.join(' '), /환경정보 .*일 기준/);
});

test('missing record, score or environment is stated without inventing values', () => {
  const empty = buildInsights(userA, end, 7, [], new Map());
  assert.match(empty.summary.join(' '), /오늘 저장된 기록이 없어/);
  assert.match(empty.summary.join(' '), /유효한 Nose Score가 없어 주간 평균/);
  assert.match(empty.summary.join(' '), /환경정보가 없습니다/);

  const unscored = buildInsights(userA, end, 7, [record(end, 5)], new Map());
  assert.match(unscored.summary.join(' '), /같은 날짜의 유효한 환경정보가 없어/);
  assert.equal(unscored.week.average, null);
});

test('rule explanation describes worsening alerts only when calculated data meets the rule', () => {
  const days = [shiftDate(end, -2), shiftDate(end, -1), end];
  const report = buildInsights(userA, end, 7, days.map((date, index) => record(date, index + 1)), new Map(days.map(date => [date, sample(date)])));
  assert.equal(report.alert?.rising, true);
  assert.match(report.summary.join(' '), /최근 3일 연속 Nose Score가 상승했습니다/);

  const insufficient = buildInsights(userA, end, 7, [record(end, 5)], new Map([[end, sample(end)]]));
  assert.equal(insufficient.alert, null);
  assert.match(insufficient.summary.join(' '), /최근 3일 연속 점수가 모두 있어야 악화 여부를 판단/);
});
