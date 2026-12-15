import type { Day } from './insights.ts';
import { symptoms } from './insights.ts';

type WeeklySummary = {
  recorded: number;
  scored: number;
  average: number | null;
  factors: { key: keyof typeof symptoms; averageContribution: number | null }[];
  environment: { count: number; pm25: number | null; humidity: number | null };
  change: null | { from: string; to: string; before: number; after: number; delta: number };
};
type WorseningSummary = null | { rising: boolean; high: boolean; scores: number[]; dates: string[] };
export type RuleExplanationInput = { days: Day[]; week: WeeklySummary; alert: WorseningSummary };

const conditionLabels = { GOOD: '양호', CAUTION: '주의', HIGH: '높음' } as const;

function usableConsecutiveScores(days: Day[]) {
  const recent = days.slice(-3);
  return recent.length === 3 && recent.every(day => day.assessment !== null)
    && recent[1].date === new Date(new Date(`${recent[0].date}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10)
    && recent[2].date === new Date(new Date(`${recent[1].date}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);
}

/** Deterministic, data-grounded Korean explanation for the current report. */
export function buildRuleBasedExplanation(report: RuleExplanationInput): string[] {
  const lines: string[] = [];
  const today = report.days.at(-1);

  if (!today?.record) {
    lines.push('오늘 저장된 기록이 없어 오늘의 Nose Score를 설명할 수 없습니다.');
  } else if (!today.assessment) {
    lines.push('오늘 기록은 있지만 같은 날짜의 유효한 환경정보가 없어 Nose Score를 계산하지 못했습니다.');
  } else {
    const { score, condition, factors } = today.assessment;
    lines.push(`오늘 Nose Score는 ${score}점으로 ${conditionLabels[condition]} 단계입니다.`);
    const leading = (Object.entries(factors) as [keyof typeof factors, number][])
      .filter(([key, value]) => key in symptoms && value > 0)
      .sort((a, b) => b[1] - a[1])[0];
    if (leading) lines.push(`오늘은 ${symptoms[leading[0] as keyof typeof symptoms]} 증상이 Nose Score에 가장 크게 반영되었습니다.`);
    else lines.push('오늘 점수에 크게 기여한 증상은 확인되지 않았습니다.');
  }

  const { week } = report;
  if (week.average === null) {
    lines.push(`최근 7일은 ${week.recorded}일 기록되었지만 유효한 Nose Score가 없어 주간 평균을 계산할 수 없습니다.`);
  } else {
    lines.push(`최근 7일 평균 Nose Score는 ${week.average}점입니다. 유효한 점수 ${week.scored}일만 평균에 반영했습니다.`);
    const leading = week.factors.find(factor => (factor.averageContribution ?? 0) > 0);
    if (leading) lines.push(`최근 7일에는 ${symptoms[leading.key]} 증상이 Nose Score에 가장 크게 기여했습니다.`);
  }

  if (week.change) {
    const { from, to, before, after, delta } = week.change;
    if (delta > 0) lines.push(`유효한 첫 점수(${from}, ${before}점)보다 마지막 점수(${to}, ${after}점)가 ${delta}점 높습니다.`);
    else if (delta < 0) lines.push(`유효한 첫 점수(${from}, ${before}점)보다 마지막 점수(${to}, ${after}점)가 ${Math.abs(delta)}점 낮습니다.`);
    else lines.push(`유효한 첫 점수(${from})와 마지막 점수(${to})는 모두 ${after}점으로 같습니다.`);
  } else if (week.scored < 2) {
    lines.push('점수 변화를 비교하려면 최근 7일에 유효한 점수가 2일 이상 필요합니다.');
  }

  if (week.environment.count === 0) {
    lines.push('최근 7일은 분석에 사용할 환경정보가 없습니다.');
  } else {
    const values = [
      week.environment.pm25 === null ? null : `PM2.5 평균 ${week.environment.pm25} μg/m³`,
      week.environment.humidity === null ? null : `실외 습도 평균 ${week.environment.humidity}%`,
    ].filter((value): value is string => value !== null);
    if (values.length) lines.push(`최근 7일 환경정보 ${week.environment.count}일 기준: ${values.join(', ')}. 환경정보는 증상의 원인을 뜻하지 않습니다.`);
    else lines.push('최근 7일 환경정보에서 요약할 수 있는 항목이 부족합니다.');
  }

  if (report.alert?.rising) lines.push(`최근 3일 연속 Nose Score가 상승했습니다: ${report.alert.scores.join(' → ')}점.`);
  if (report.alert?.high) lines.push(`최근 3일 모두 Nose Score가 높음 기준(70점 이상)이었습니다: ${report.alert.scores.join(' → ')}점.`);
  if (!report.alert) lines.push(usableConsecutiveScores(report.days)
    ? '최근 3일 점수는 악화 알림 기준에 해당하지 않습니다.'
    : '최근 3일 연속 점수가 모두 있어야 악화 여부를 판단할 수 있습니다.');

  return lines;
}
