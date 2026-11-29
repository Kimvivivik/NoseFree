import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Card, ScoreCard } from '../../components/ui';
import { ui } from '../../theme';
import { TodayRecordSummary } from '../records/TodayRecordSummary';
import type { TodayState } from '../records/todayReader';
import { EnvironmentPanel } from '../environment/EnvironmentPanel';
import type { EnvironmentState } from '../environment/reader';
import { assessToday, type PendingReason } from './service';

const messages: Record<PendingReason, string> = {
  NO_RECORD: '오늘 저장한 기록이 없습니다.',
  OWNER_DATE_MISMATCH: '사용자·기록 날짜·KST 오늘 날짜가 일치하지 않습니다.',
  NO_REGION: '환경정보 지역을 선택해 주세요.',
  NO_ENVIRONMENT: '선택 지역의 환경정보를 기다리고 있습니다.',
  INVALID_ENVIRONMENT: '동일 날짜의 유효한 PM2.5 정보가 부족하거나 오래됐습니다.',
  INVALID_SYMPTOMS: '증상 필수값 또는 범위를 확인해 주세요.',
  RISK_POLICY_UNCONFIRMED: '환경위험도 정책이 설정되지 않았습니다.',
};
const labels = { nasalCongestion: '코막힘', sneezing: '재채기', runnyNose: '콧물', nasalDryness: '코 건조', environmentalRisk: '환경 위험도' };

export function HomeAssessment({ owner, date }: { owner: string; date: string }) {
  const [record, setRecord] = useState<TodayState>({ status: 'loading' });
  const [environment, setEnvironment] = useState<EnvironmentState>({ status: 'idle' });
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  const snapshot = environment.status === 'ready' ? environment.snapshot : null;
  const region = snapshot?.region ?? (environment.status === 'loading' || environment.status === 'error' ? environment.region : null);
  const result = assessToday({ userId: owner, date, record: record.status === 'ready' ? record.record : null, region, environment: snapshot, now: new Date(Math.max(now.getTime(), Date.now())) });
  return <>
    {result.status === 'calculated' ? <>
      <ScoreCard compact result={result.assessment} />
      <Card title="점수 계산 근거">
        {Object.entries(result.assessment.factors).map(([key, value]) => <Text key={key} style={ui.body}>{labels[key as keyof typeof labels]}: +{value}점</Text>)}
        <Text style={ui.small}>{date} · {result.assessment.region.name} · Open-Meteo/CAMS 모델 정보</Text>
        <Text style={ui.body}>계산에 사용한 PM2.5: {result.assessment.environment.air?.pm25} μg/m³ · 위험도 {result.assessment.inputs.environmentalRisk}/5</Text>
        <Text style={ui.small}>정책 {result.assessment.riskPolicyVersion} · PM2.5 유효 시각: {result.assessment.environment.air?.validAt} (UTC)</Text>
        <Text style={ui.small}>NoseFree 자체 평가 규칙이며 공식 대기질 등급이 아닙니다. 실외 습도는 표시만 하며 v1 점수에서 제외합니다.</Text>
        <Text style={ui.small}>자가관리 참고용이며 의학적으로 검증된 진단 점수가 아닙니다.</Text>
      </Card>
    </> : <Card title="오늘의 Nose Score">
      <Text style={ui.sectionTitle}>미계산</Text>
      <Text style={ui.muted}>{record.status === 'loading' ? '오늘 기록을 불러오는 중입니다.' : record.status === 'error' ? '오늘 기록 조회에 실패했습니다.' : environment.status === 'error' ? '환경정보 조회에 실패했습니다.' : messages[result.reason]}</Text>
      <Text style={ui.small}>누락값·Mock 값으로 점수를 만들지 않습니다. 자가관리 참고용이며 의료 진단이 아닙니다.</Text>
    </Card>}
    <TodayRecordSummary owner={owner} date={date} onStateChange={setRecord} />
    <EnvironmentPanel onStateChange={setEnvironment} />
  </>;
}
