export interface StepScale { upperBounds: readonly number[]; levels: readonly number[]; inclusiveUpperBounds?: boolean }
export type RiskPolicy = { version: string; pm25: StepScale; humidity: StepScale; combination: 'MAX' }
  | { version: string; pm25: StepScale; combination: 'PM25_ONLY' };

// User-approved NoseFree project rule, NOT an official air-quality/medical grade.
export const approvedRiskPolicy: RiskPolicy = Object.freeze({
  version: 'environment-risk-v1', combination: 'PM25_ONLY',
  pm25: Object.freeze({ upperBounds: Object.freeze([15,25,35,55,75]), levels: Object.freeze([0,1,2,3,4,5]), inclusiveUpperBounds: true }),
});

export function scaleRisk(value: number, scale: StepScale): number {
  if (!Number.isFinite(value) || !scale || scale.levels.length !== scale.upperBounds.length + 1 ||
    !scale.levels.every(level => Number.isInteger(level) && level >= 0 && level <= 5) ||
    !scale.upperBounds.every((bound, i) => Number.isFinite(bound) && (i === 0 || bound > scale.upperBounds[i - 1]))) throw new Error('Invalid risk scale');
  const index = scale.upperBounds.findIndex(bound => scale.inclusiveUpperBounds ? value <= bound : value < bound);
  return scale.levels[index === -1 ? scale.levels.length - 1 : index];
}
export function environmentalRisk(pm25: number, humidity: number | null | undefined, policy: RiskPolicy): number {
  if (!policy?.version || !Number.isFinite(pm25) || pm25 < 0) throw new Error('Invalid risk input/policy');
  if (policy.combination === 'PM25_ONLY') return scaleRisk(pm25, policy.pm25);
  if (policy.combination !== 'MAX' || typeof humidity !== 'number' || !Number.isFinite(humidity) || humidity < 0 || humidity > 100) throw new Error('Invalid risk input/policy');
  return Math.max(scaleRisk(pm25, policy.pm25), scaleRisk(humidity, policy.humidity));
}
