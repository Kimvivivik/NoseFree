import type { DailyRecord } from '../../../supabase/functions/_shared/daily-record.ts';
import type { EnvironmentSnapshot, Region } from '../environment/types.ts';
import { kstDate } from '../../lib/kstDate.ts';
import { calculateScore, classifyScore, contributions, validateInputs, validateSymptoms, type Condition, type ScoreInputs } from './score.ts';
import { approvedRiskPolicy, environmentalRisk, type RiskPolicy } from './riskPolicy.ts';

export type PendingReason = 'NO_RECORD' | 'OWNER_DATE_MISMATCH' | 'NO_REGION' | 'NO_ENVIRONMENT' | 'INVALID_ENVIRONMENT' | 'INVALID_SYMPTOMS' | 'RISK_POLICY_UNCONFIRMED';
export interface Assessment {
  userId: string; recordId: string; recordDate: string; recordUpdatedAt: string;
  score: number; condition: Condition; inputs: ScoreInputs;
  factors: Record<keyof ScoreInputs, number>;
  formulaVersion: 'nose-score-v1'; riskPolicyVersion: string;
  region: Region; environment: EnvironmentSnapshot; calculatedAt: string;
}
export type AssessmentResult = { status: 'pending'; reason: PendingReason } | { status: 'calculated'; assessment: Assessment };

// Pure orchestration. A point-in-time result, never reused as a historical score.
export function assessToday(options: {
  userId: string; date: string; record: DailyRecord | null;
  region: Region | null; environment: EnvironmentSnapshot | null;
  now: Date; policy?: RiskPolicy | null;
}): AssessmentResult {
  const pending = (reason: PendingReason): AssessmentResult => ({ status: 'pending', reason });
  const { userId, date, record, region, environment, now } = options;
  if (!record) return pending('NO_RECORD');
  if (!userId || !Number.isFinite(now.getTime()) || record.userId !== userId || record.recordDate !== date || date !== kstDate(now)) return pending('OWNER_DATE_MISMATCH');
  // Validate symptoms separately, before any environment-policy calculation.
  try { validateSymptoms(record.symptoms); } catch { return pending('INVALID_SYMPTOMS'); }
  if (!region) return pending('NO_REGION');
  if (!environment) return pending('NO_ENVIRONMENT');
  const sameRegion = environment.region.id === region.id && environment.region.latitude === region.latitude && environment.region.longitude === region.longitude;
  const fresh = (time: string) => {
    const instant = new Date(time);
    const age = now.getTime() - instant.getTime();
    return Number.isFinite(age) && age >= 0 && age <= 3 * 3600000 && kstDate(instant) === date;
  };
  const pm25 = environment.air?.pm25, humidity = environment.weather?.humidity;
  if (!sameRegion || environment.source !== 'OPEN_METEO_MODEL' || !environment.air ||
    !fresh(environment.air.validAt) || !fresh(environment.fetchedAt) ||
    typeof pm25 !== 'number' || !Number.isFinite(pm25) || pm25 < 0) return pending('INVALID_ENVIRONMENT');
  const policy = options.policy === undefined ? approvedRiskPolicy : options.policy;
  if (!policy) return pending('RISK_POLICY_UNCONFIRMED');
  // Retain explicit legacy/test policies, but v1 does not depend on weather/humidity.
  if (policy.combination === 'MAX' && (!environment.weather || !fresh(environment.weather.validAt) ||
    typeof humidity !== 'number' || !Number.isFinite(humidity) || humidity < 0 || humidity > 100)) return pending('INVALID_ENVIRONMENT');
  try {
    const risk = environmentalRisk(pm25, humidity, policy);
    const inputs = validateInputs({ ...record.symptoms, environmentalRisk: risk });
    const score = calculateScore(inputs);
    return { status: 'calculated', assessment: {
      userId, recordId: record.recordId, recordDate: date, recordUpdatedAt: record.updatedAt,
      score, condition: classifyScore(score), inputs, factors: contributions(inputs),
      formulaVersion: 'nose-score-v1', riskPolicyVersion: policy.version,
      region: { ...region }, environment: {
        ...environment, region: { ...environment.region },
        weather: environment.weather ? { ...environment.weather } : null,
        air: environment.air ? { ...environment.air } : null, issues: [...environment.issues],
      }, calculatedAt: now.toISOString(),
    } };
  } catch { return pending('INVALID_ENVIRONMENT'); }
}
