import type { DailyRecord, SymptomKey } from './daily-record.ts';
import { kstDate, shiftDate } from '../../../src/lib/kstDate.ts';
import { assessToday, type Assessment } from '../../../src/features/assessment/service.ts';
import type { EnvironmentSnapshot } from '../../../src/features/environment/types.ts';

export const periods = [7, 14, 30] as const;
export type Period = typeof periods[number];
export const symptoms: Record<SymptomKey, string> = {
  nasalCongestion: '코막힘', sneezing: '재채기', runnyNose: '콧물', nasalDryness: '코 건조',
};
const symptomKeys = Object.keys(symptoms) as SymptomKey[];
export const factorLabels = { ...symptoms, environmentalRisk: '환경 위험도' };
export const HIGH_SCORE = 70;

export interface Day {
  date: string;
  record: DailyRecord | null;
  environment: EnvironmentSnapshot | null;
  assessment: Assessment | null;
}

function sampleOnDate(captured: number, time: string, date: string) {
  const instant = Date.parse(time);
  return Number.isFinite(instant) && captured >= instant && captured - instant <= 3 * 3600000 && kstDate(new Date(instant)) === date;
}

export function sameDayWeather(snapshot: EnvironmentSnapshot, date: string) {
  const captured = Date.parse(snapshot.fetchedAt);
  return snapshot.source === 'OPEN_METEO_MODEL' && snapshot.weather
    && sampleOnDate(captured, snapshot.fetchedAt, date) && sampleOnDate(captured, snapshot.weather.validAt, date)
    ? snapshot.weather : null;
}

export function eligibleEnvironment(snapshot: EnvironmentSnapshot, date: string) {
  const captured = Date.parse(snapshot.fetchedAt);
  const sameDay = (time: string) => sampleOnDate(captured, time, date);
  if (snapshot.source !== 'OPEN_METEO_MODEL' || !sameDay(snapshot.fetchedAt)
    || !snapshot.air || !sameDay(snapshot.air.validAt)
    || typeof snapshot.air.pm25 !== 'number' || !Number.isFinite(snapshot.air.pm25) || snapshot.air.pm25 < 0) return null;
  return { ...snapshot, weather: sameDayWeather(snapshot, date) };
}

export function buildDays(owner: string, end: string, period: Period, records: DailyRecord[], evidence: Map<string, EnvironmentSnapshot>): Day[] {
  const own = new Map(records.filter(r => r.userId === owner).map(r => [r.recordDate, r]));
  return Array.from({ length: period }, (_, index) => {
    const date = shiftDate(end, index - period + 1);
    const record = own.get(date) ?? null;
    const stored = evidence.get(date);
    const environment = stored ? eligibleEnvironment(stored, date) : null;
    const result = environment && assessToday({ userId: owner, date, record, region: environment.region, environment, now: new Date(environment.fetchedAt) });
    return { date, record, environment, assessment: result && result.status === 'calculated' ? result.assessment : null };
  });
}

function mean(values: number[]) {
  return values.length ? Math.round(values.reduce((sum, n) => sum + n, 0) / values.length * 10) / 10 : null;
}

export function weeklyReport(days: Day[]) {
  const scored = days.flatMap(day => day.assessment ? [day.assessment] : []);
  const recorded = days.flatMap(day => day.record ? [day.record] : []);
  const samples = days.filter(day => day.record && day.environment).map(day => day.environment!);
  // Ordered oldest to newest. A tie selects the most recent date.
  const peak = scored.reduce<Assessment | null>((best, day) => !best || day.score >= best.score ? day : best, null);
  const first = scored[0], last = scored.at(-1);
  const factors = symptomKeys.map(key => ({
    key, averageSeverity: mean(recorded.map(record => record.symptoms[key])),
    averageContribution: mean(scored.map(day => day.factors[key])),
  })).sort((a, b) => (b.averageContribution ?? -1) - (a.averageContribution ?? -1)
    || (b.averageSeverity ?? -1) - (a.averageSeverity ?? -1));
  return {
    recorded: recorded.length, scored: scored.length, average: mean(scored.map(day => day.score)),
    peak: peak && { date: peak.recordDate, score: peak.score }, factors,
    environment: {
      count: samples.length, pm25: mean(samples.flatMap(sample => sample.air?.pm25 == null ? [] : [sample.air.pm25])),
      humidity: mean(samples.flatMap(sample => sample.weather?.humidity == null ? [] : [sample.weather.humidity])),
    },
    change: first && last && scored.length >= 2 ? {
      from: first.recordDate, to: last.recordDate, before: first.score, after: last.score,
      previousCondition: first.condition, condition: last.condition, delta: last.score - first.score,
    } : null,
  };
}

export function worsening(days: Day[]) {
  const latest = days.slice(-3);
  const scores = latest.map(day => day.assessment?.score);
  if (latest.length !== 3 || scores.some(score => score === undefined)
    || latest.some((day, i) => i > 0 && shiftDate(latest[i - 1].date, 1) !== day.date)) return null;
  const [first, second, third] = scores as [number, number, number];
  const rising = first < second && second < third;
  const high = scores.every(score => score! >= HIGH_SCORE);
  return rising || high ? { rising, high, scores: [first, second, third], dates: latest.map(day => day.date) } : null;
}

export function guides(day: Day) {
  const { record, assessment, environment } = day;
  if (!record) return [];
  const { nasalCongestion, nasalDryness, sneezing, runnyNose } = record.symptoms;
  const pm25 = environment?.air?.pm25, humidity = environment?.weather?.humidity;
  const risk = assessment?.inputs.environmentalRisk;
  const out = [];
  if (risk != null && risk >= 4 && pm25 != null) out.push({
    id: 'particles', priority: record.lifestyle.wentOutside ? 95 : 82, title: '미세먼지 노출 줄이기',
    reason: `선택 지역의 실외 PM2.5 모델값이 ${pm25} μg/m³로, NoseFree 위험도 ${risk}/5에 해당합니다.`,
    detail: '외출 전 지역 대기질 안내를 확인하고 농도가 높은 시간대에는 가능하면 오래 머무는 실외 활동을 줄여 보세요.',
  });
  if (nasalDryness >= 4 || (humidity != null && humidity < 40)) out.push({
    id: 'humidity', priority: nasalDryness >= 4 ? 90 : 55, title: '실내 습도 확인',
    reason: nasalDryness >= 4 ? `코 건조가 ${nasalDryness}/5로 기록됐습니다.` : `선택 지역의 실외 습도 모델값이 ${humidity}%입니다.`,
    detail: '실외 습도와 실내 습도는 다릅니다. 실내 습도를 직접 확인하고, 가습 기구를 사용한다면 제품 안내에 따라 청결하게 관리하세요.',
  });
  if (nasalCongestion >= 4) out.push({
    id: 'congestion', priority: 85, title: '코막힘이 심해지는 상황 확인',
    reason: `코막힘이 ${nasalCongestion}/5로 기록됐습니다.`,
    detail: '불편했던 시간대와 주변 환경을 함께 적어 보세요. 일상이나 수면에 지장이 계속되면 의료진과 상담하세요.',
  });
  if (sneezing >= 4 || runnyNose >= 4) out.push({
    id: 'symptoms', priority: 70, title: '재채기·콧물 패턴 기록',
    reason: `재채기 ${sneezing}/5, 콧물 ${runnyNose}/5로 기록됐습니다.`,
    detail: '증상이 나타난 시간대와 활동을 기록해 반복되는 상황이 있는지 살펴보세요.',
  });
  if (assessment?.condition === 'HIGH') out.push({
    id: 'high', priority: 100, title: '지속되는 불편 확인',
    reason: `오늘 Nose Score가 ${assessment.score}점으로 높음 구간입니다.`,
    detail: '현재 불편을 기록해 두고 증상이 계속되거나 더 심해지면 의료기관에 상담하세요.',
  });
  return out.sort((a, b) => b.priority - a.priority);
}

export function reportSummary(week: ReturnType<typeof weeklyReport>) {
  const parts: string[] = [];
  const leading = week.factors.find(factor => (factor.averageContribution ?? 0) > 0);
  if (leading) parts.push(`유효 점수가 있는 날짜에는 ${symptoms[leading.key]}의 평균 점수 기여가 가장 높았습니다.`);
  else {
    const severe = week.factors.find(factor => (factor.averageSeverity ?? 0) > 0);
    if (severe) parts.push(`기록된 날에는 ${symptoms[severe.key]}의 평균 증상 강도가 가장 높았습니다.`);
  }
  if (week.change) {
    const { delta } = week.change;
    parts.push(delta === 0 ? '첫 유효 점수와 마지막 유효 점수가 같습니다.' : `첫 유효 점수 대비 마지막 유효 점수가 ${Math.abs(delta)}점 ${delta > 0 ? '상승' : '하락'}했습니다.`);
  } else parts.push('변화를 비교하려면 유효 점수가 있는 날짜가 두 번 이상 필요합니다.');
  if (week.environment.count) parts.push('환경 수치는 선택 지역의 모델값이며 증상의 원인을 판단할 수 없습니다.');
  return parts;
}

export function buildInsights(owner: string, end: string, period: Period, records: DailyRecord[], evidence: Map<string, EnvironmentSnapshot>) {
  const days = buildDays(owner, end, period, records, evidence);
  const week = weeklyReport(days.slice(-7));
  return { days, week, guides: guides(days.at(-1)!), alert: worsening(days), summary: reportSummary(week) };
}
export type Insights = ReturnType<typeof buildInsights>;
