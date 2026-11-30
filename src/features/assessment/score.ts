export const weights = Object.freeze({ nasalCongestion: 6, sneezing: 4, runnyNose: 5, nasalDryness: 3, environmentalRisk: 2 });
export type ScoreInputs = Record<keyof typeof weights, number>;
export type Condition = 'GOOD' | 'CAUTION' | 'HIGH';
export function validateSymptoms(value: unknown): void {
  if (!value || typeof value !== 'object') throw new Error('Missing symptoms');
  for (const key of ['nasalCongestion', 'sneezing', 'runnyNose', 'nasalDryness']) {
    const item = (value as Record<string, unknown>)[key];
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 0 || item > 5) throw new Error('Invalid symptom');
  }
}
export function validateInputs(value: unknown): ScoreInputs {
  if (!value || typeof value !== 'object') throw new Error('Missing assessment inputs');
  const input = value as Record<string, unknown>;
  for (const key of Object.keys(weights)) {
    const item = input[key];
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 0 || item > 5) throw new Error('Invalid assessment input');
  }
  return Object.fromEntries(Object.keys(weights).map(key => [key, input[key]])) as ScoreInputs;
}
export function contributions(input: ScoreInputs): Record<keyof ScoreInputs, number> {
  const valid = validateInputs(input);
  return Object.fromEntries(Object.entries(weights).map(([key, weight]) => [key, valid[key as keyof ScoreInputs] * weight])) as Record<keyof ScoreInputs, number>;
}
export function calculateScore(input: ScoreInputs): number {
  return Object.values(contributions(input)).reduce((sum, value) => sum + value, 0);
}
export function classifyScore(score: number): Condition {
  if (!Number.isInteger(score) || score < 0 || score > 100) throw new Error('Invalid score');
  return score < 35 ? 'GOOD' : score < 70 ? 'CAUTION' : 'HIGH';
}
