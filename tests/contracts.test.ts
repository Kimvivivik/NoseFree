import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromDatabase, isRecordDate, toDatabase, validateRecord, ValidationError } from '../supabase/functions/_shared/daily-record.ts';
import { input, userA } from './fixtures.ts';

test('valid symptoms, fractional sleep, false boolean, and optional gargle survive round trip', () => {
  const valid = validateRecord(input);
  const row = { ...toDatabase(valid, userA), record_id: 'id', created_at: 'created', updated_at: 'updated' };
  const result = fromDatabase(row);
  assert.deepEqual(result.symptoms, input.symptoms);
  assert.deepEqual(result.lifestyle, input.lifestyle);
  assert.equal(result.userId, userA);
});
for (const key of ['nasalCongestion', 'sneezing', 'runnyNose', 'nasalDryness']) {
  for (const value of [-1, 6, 2.5, '3', null, undefined, NaN]) test(`${key} rejects ${String(value)}`, () => {
    assert.throws(() => validateRecord({ ...input, symptoms: { ...input.symptoms, [key]: value } }), ValidationError);
  });
}
for (const value of [-1, 24.01, 7.123, '', Infinity, null]) test(`sleep rejects ${String(value)}`, () => {
  assert.throws(() => validateRecord({ ...input, lifestyle: { ...input.lifestyle, sleepHours: value } }), ValidationError);
});
test('zero and maximum symptoms, 0/24 sleep and null/zero gargle are valid', () => {
  for (const n of [0, 5]) validateRecord({ ...input, symptoms: { nasalCongestion: n, sneezing: n, runnyNose: n, nasalDryness: n } });
  for (const n of [0, 24]) validateRecord({ ...input, lifestyle: { ...input.lifestyle, sleepHours: n, gargleCount: 0 } });
  const { gargleCount, ...lifestyle } = input.lifestyle;
  assert.equal(validateRecord({ ...input, lifestyle }).lifestyle.gargleCount, null);
});
for (const value of [-1, 1.5, '2', 2147483648]) test(`gargle rejects ${value}`, () => {
  assert.throws(() => validateRecord({ ...input, lifestyle: { ...input.lifestyle, gargleCount: value } }), ValidationError);
});
test('missing boolean is different from explicit false', () => {
  assert.throws(() => validateRecord({ ...input, lifestyle: { ...input.lifestyle, wentOutside: null } }), ValidationError);
  assert.equal(validateRecord(input).lifestyle.tookMedication, false);
});
test('reject forged owner and unexpected nested fields', () => {
  assert.throws(() => validateRecord({ ...input, user_id: userA }), ValidationError);
  assert.throws(() => validateRecord({ ...input, symptoms: { ...input.symptoms, score: 100 } }), ValidationError);
});
test('prototype-named unknown fields are rejected without changing the error prototype', () => {
  const forged = JSON.parse(JSON.stringify(input).replace('{', '{"__proto__":{"user_id":"other"},'));
  assert.throws(() => validateRecord(forged), error => error instanceof ValidationError && Object.hasOwn(error.fields, '__proto__'));
  const nested = { ...input, symptoms: JSON.parse('{"nasalCongestion":4,"sneezing":2,"runnyNose":3,"nasalDryness":4,"__proto__":{}}') };
  assert.throws(() => validateRecord(nested), ValidationError);
});
test('strict calendar validation, leap year and shape', () => {
  for (const date of ['2026-02-29', '2026-11-31', '2026-1-01', '2026-11-23T00:00:00Z', '0000-01-01']) assert.equal(isRecordDate(date), false);
  assert.equal(isRecordDate('2024-02-29'), true);
});
