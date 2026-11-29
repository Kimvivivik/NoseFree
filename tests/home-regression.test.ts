import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kstDate, shiftDate } from '../src/lib/kstDate.ts';
import { createTodayReader, type TodayState } from '../src/features/records/todayReader.ts';
import type { DailyRecord } from '../supabase/functions/_shared/daily-record.ts';
import { input, userA, userB } from './fixtures.ts';

const date = '2026-11-26';
const record: DailyRecord = { ...input, recordDate: date, userId: userA, recordId: 'fixture', createdAt: '2026-11-26T00:00:00Z', updatedAt: '2026-11-26T01:00:00Z' };

test('KST date changes at 15:00 UTC regardless of device timezone', () => {
  assert.equal(kstDate(new Date('2026-11-25T14:59:59Z')), '2026-11-25');
  assert.equal(kstDate(new Date('2026-11-25T15:00:00Z')), date);
  assert.equal(kstDate(new Date('2026-11-26T23:00:00-08:00')), '2026-11-27');
});
test('KST calendar range crosses month/year/leap boundaries', () => {
  assert.equal(shiftDate('2026-01-01', -1), '2025-12-31');
  assert.equal(shiftDate('2024-03-01', -1), '2024-02-29');
  assert.equal(shiftDate(date, -29), '2026-10-28');
});
test('Home reader loads own record, including zero/false/null values without filling them', async () => {
  const states: TodayState[] = [];
  const value = { ...record, lifestyle: { ...record.lifestyle, sleepHours: 0, wentOutside: false, gargleCount: null } };
  const reader = createTodayReader(userA, date, async queried => { assert.equal(queried, date); return value; }, s => states.push(s));
  await reader.load();
  assert.deepEqual(states, [{ status: 'loading' }, { status: 'ready', record: value }]);
});
test('Home distinguishes absent record from loading and failure', async () => {
  const states: TodayState[] = [];
  await createTodayReader(userA, date, async () => null, s => states.push(s)).load();
  assert.deepEqual(states, [{ status: 'loading' }, { status: 'ready', record: null }]);
  await createTodayReader(userA, date, async () => { throw new Error('fixture'); }, s => states.push(s)).load();
  assert.equal(states.at(-1)?.status, 'error');
});
test('Home reentry and retry reread latest server values rather than retained record', async () => {
  const states: TodayState[] = [];
  let value = record;
  const reader = createTodayReader(userA, date, async () => value, s => states.push(s));
  await reader.load(); reader.invalidate();
  value = { ...record, lifestyle: { ...record.lifestyle, sleepHours: 6.25, gargleCount: 0 } };
  await reader.load();
  assert.deepEqual(states.at(-1), { status: 'ready', record: value });
});
test('Home discards delayed response after blur, logout or account unmount', async () => {
  const states: TodayState[] = [];
  let finish!: (value: DailyRecord) => void;
  const reader = createTodayReader(userA, date, () => new Promise(resolve => { finish = resolve; }), s => states.push(s));
  const pending = reader.load(); reader.invalidate(); finish(record); await pending;
  assert.deepEqual(states, [{ status: 'loading' }]);
});
test('Home newer request wins when earlier request resolves last', async () => {
  const states: TodayState[] = [];
  const finishes: ((value: DailyRecord | null) => void)[] = [];
  const reader = createTodayReader(userA, date, () => new Promise(resolve => finishes.push(resolve)), s => states.push(s));
  const first = reader.load(), second = reader.load();
  finishes[1](null); await second; finishes[0](record); await first;
  assert.deepEqual(states.at(-1), { status: 'ready', record: null });
});
for (const wrong of [{ ...record, userId: userB }, { ...record, recordDate: '2026-11-25' }]) {
  test(`Home rejects mismatched ${wrong.userId === userB ? 'owner' : 'date'}`, async () => {
    const states: TodayState[] = [];
    await createTodayReader(userA, date, async () => wrong, s => states.push(s)).load();
    assert.deepEqual(states, [{ status: 'loading' }, { status: 'error' }]);
  });
}
