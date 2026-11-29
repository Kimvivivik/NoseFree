// Shared boundary contract: FG-01 (F-11..19), FG-05 (F-51..52).
// Pure TypeScript; imported by Expo, Edge Functions, and Node tests.
export const symptomKeys = ['nasalCongestion', 'sneezing', 'runnyNose', 'nasalDryness'] as const;
export type SymptomKey = (typeof symptomKeys)[number];
export type SymptomRecord = Record<SymptomKey, number>;
export interface LifestyleRecord {
  sleepHours: number;
  wentOutside: boolean;
  tookMedication: boolean;
  gargleCount: number | null;
}
export interface DailyRecordInput {
  recordDate: string;
  symptoms: SymptomRecord;
  lifestyle: LifestyleRecord;
}
export interface DailyRecord extends DailyRecordInput {
  recordId: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
}
export type FieldErrors = Record<string, string>;
export class ValidationError extends Error {
  fields: FieldErrors;
  constructor(fields: FieldErrors) { super('입력값을 확인해 주세요.'); this.fields = fields; }
}

export function isRecordDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.slice(0, 4) < '1900') return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function unknownFields(value: Record<string, unknown>, allowed: string[], prefix: string, errors: FieldErrors) {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) errors[prefix + key] = '허용되지 않은 항목입니다.';
}

export function validateRecord(input: unknown): DailyRecordInput {
  const data = object(input);
  const symptoms = object(data.symptoms);
  const lifestyle = object(data.lifestyle);
  const errors: FieldErrors = Object.create(null);
  unknownFields(data, ['recordDate', 'symptoms', 'lifestyle'], '', errors);
  unknownFields(symptoms, [...symptomKeys], 'symptoms.', errors);
  unknownFields(lifestyle, ['sleepHours', 'wentOutside', 'tookMedication', 'gargleCount'], 'lifestyle.', errors);
  if (!isRecordDate(data.recordDate)) errors.recordDate = '날짜를 YYYY-MM-DD 형식의 실제 날짜로 입력해 주세요.';
  for (const key of symptomKeys) {
    const n = symptoms[key];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 5) errors[`symptoms.${key}`] = '0~5 사이의 정수를 선택해 주세요.';
  }
  const hours = lifestyle.sleepHours;
  if (typeof hours !== 'number' || !Number.isFinite(hours) || hours < 0 || hours > 24 || Math.abs(hours * 100 - Math.round(hours * 100)) > 1e-8) {
    errors['lifestyle.sleepHours'] = '수면시간은 0~24시간, 소수 둘째 자리까지 입력해 주세요.';
  }
  for (const key of ['wentOutside', 'tookMedication']) {
    if (typeof lifestyle[key] !== 'boolean') errors[`lifestyle.${key}`] = '예 또는 아니요를 선택해 주세요.';
  }
  const count = lifestyle.gargleCount ?? null;
  if (count !== null && (typeof count !== 'number' || !Number.isInteger(count) || count < 0 || count > 2147483647)) errors['lifestyle.gargleCount'] = '가글 횟수는 0 이상의 정수로 입력하거나 비워 주세요.';
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return {
    recordDate: data.recordDate as string,
    symptoms: Object.fromEntries(symptomKeys.map(key => [key, symptoms[key]])) as SymptomRecord,
    lifestyle: { sleepHours: hours as number, wentOutside: lifestyle.wentOutside as boolean, tookMedication: lifestyle.tookMedication as boolean, gargleCount: count as number | null },
  };
}

export function toDatabase(input: DailyRecordInput, userId: string) {
  return {
    user_id: userId, record_date: input.recordDate,
    nasal_congestion: input.symptoms.nasalCongestion, sneezing: input.symptoms.sneezing,
    runny_nose: input.symptoms.runnyNose, nasal_dryness: input.symptoms.nasalDryness,
    sleep_hours: input.lifestyle.sleepHours, went_outside: input.lifestyle.wentOutside,
    took_medication: input.lifestyle.tookMedication, gargle_count: input.lifestyle.gargleCount,
  };
}
export interface RecordRow extends ReturnType<typeof toDatabase> {
  record_id: string; created_at: string; updated_at: string;
}
export function fromDatabase(row: RecordRow): DailyRecord {
  return {
    recordId: row.record_id, userId: row.user_id, recordDate: row.record_date,
    createdAt: row.created_at, updatedAt: row.updated_at,
    symptoms: { nasalCongestion: Number(row.nasal_congestion), sneezing: Number(row.sneezing), runnyNose: Number(row.runny_nose), nasalDryness: Number(row.nasal_dryness) },
    lifestyle: { sleepHours: Number(row.sleep_hours), wentOutside: row.went_outside, tookMedication: row.took_medication, gargleCount: row.gargle_count === null ? null : Number(row.gargle_count) },
  };
}
